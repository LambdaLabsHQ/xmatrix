import assert from "node:assert/strict";
import test from "node:test";
import { Hono } from "hono";
import { Pool } from "pg";
import { DatabaseCircuitOpenError } from "@xmatrix/db";
import { HUB_ROUTES } from "@xmatrix/protocol";
import { registerMachineExecutionRoutes } from "../src/index-routes-machine-executions.ts";
import { SignJWT } from "jose";
import { sendErrorReports } from "@xmatrix/protocol/error-reporting";
import { signMachineDaemonCredential, verifyMachineDaemonCredential } from "../src/connections/machine-daemon/auth.ts";
import { RuntimeSocketState } from "../src/runtime-transport/ordered-socket-dispatch.ts";
import { sentryEventMetadata } from "../src/connectors/actions/sentry-event-metadata.ts";
import { captureErrorReports, exceptionEvents } from "./support/error-reports.mjs";

const env = { BETTER_AUTH_SECRET: "PRIVATE_SENTINEL_signing_key" };
const principal = { ownerUserId: "PRIVATE_SENTINEL_owner", ownerEmail: "PRIVATE_SENTINEL@example.test", machineId: "PRIVATE_SENTINEL_machine" };

function credential({ key = env.BETTER_AUTH_SECRET, claims = principal, issuer = "xmatrix-hub-machine-control",
  audience = "xmatrix-machine-daemon", expiration = "30m", notBefore = 0, algorithm = "HS256" } = {}) {
  return new SignJWT({ xmatrixMachineDaemon: claims }).setProtectedHeader({ alg: algorithm, typ: "JWT" })
    .setIssuer(issuer).setAudience(audience).setExpirationTime(expiration).setNotBefore(notBefore)
    .sign(new TextEncoder().encode(`xmatrix-machine-daemon\0${key}`));
}

// Existing identity tests prove accept/reject, but not why a rejected refresh
// reaches Sentry. This covers the real verifier and the actual report envelope.
test("daemon credential failures retain a finite reason through socket reporting (XMATRIX-HUB-A7/7H)", async (t) => {
  const envelopes = captureErrorReports(t);
  const sockets = new RuntimeSocketState("test", (_id, message, failure) => ({ message, failure }), () => {});
  const cases = [
    ["expired", await credential({ expiration: 1 })],
    ["not_yet_valid", await credential({ notBefore: "1h" })],
    ["signature_invalid", await credential({ key: "PRIVATE_SENTINEL_other_key" })],
    ["claims_invalid", await credential({ audience: "PRIVATE_SENTINEL_audience" })],
    ["claims_invalid", await credential({ issuer: "PRIVATE_SENTINEL_issuer" })],
    ["algorithm_rejected", await credential({ algorithm: "HS384" })],
    ["malformed", "PRIVATE_SENTINEL_not_a_jwt"],
    ["principal_missing", await credential({ claims: null })],
    ["principal_incomplete", await credential({ claims: { ownerUserId: principal.ownerUserId } })],
    ["signing_unconfigured", await credential(), {}],
  ];
  const reasons = new Set();
  for (const [reason, token, verificationEnv = env] of cases) {
    const replies = [];
    await sockets.answerOperation({ send: raw => replies.push(JSON.parse(raw)) }, "refresh", "Credential refresh failed",
      () => verifyMachineDaemonCredential(token, verificationEnv));
    await sendErrorReports();
    assert.equal(replies.length, 1);
    assert.equal(replies[0].failure.code, "runtime.session_failed");
    assert.equal(replies[0].failure.retryable, false);
    assert.equal(replies[0].message, "Credential refresh failed");
    assert.doesNotMatch(JSON.stringify(replies), /PRIVATE_SENTINEL|machine_credential_reason/u);
    const events = exceptionEvents(envelopes);
    // Sentry may deduplicate adjacent failures with the same fixed reason.
    if (!reasons.has(reason)) assert.equal(events.length, reasons.size + 1);
    const latest = events.at(-1);
    assert.match(latest.exception.values[0].value, new RegExp(`\\(${reason}\\)$`, "u"));
    assert.equal(latest.extra.machine_credential_reason, reason);
    assert.deepEqual(latest.fingerprint, ["machine-daemon-credential", reason]);
    if (!reasons.has(reason)) assert.equal(latest.extra.diagnosticId, replies[0].failure.diagnosticId);
    const metadata = sentryEventMetadata({ tags: [{ key: "operation", value: latest.tags.operation }], context: latest.extra });
    assert.ok(metadata.includes(`Machine credential reason: ${reason}`));
    assert.ok(metadata.includes("Capture operation: runtime.machine-credential"));
    assert.doesNotMatch(JSON.stringify(events), /PRIVATE_SENTINEL|eyJ/u);
    reasons.add(reason);
  }
  const valid = await signMachineDaemonCredential(env, principal);
  assert.equal((await verifyMachineDaemonCredential(valid, env)).machineId, principal.machineId);
  const mockEnv = { XMATRIX_MOCK_AUTH_TOKEN: "mock-signing-key" };
  const mockToken = await signMachineDaemonCredential(mockEnv, principal);
  assert.equal((await verifyMachineDaemonCredential(mockToken, mockEnv)).ownerUserId, principal.ownerUserId);
  await sendErrorReports();
  assert.equal(exceptionEvents(envelopes).length, reasons.size, "valid credentials add no failure reports");
  assert.deepEqual(sentryEventMetadata({ context: { machine_credential_reason: "PRIVATE_SENTINEL" } }), []);
});

test("an expired daemon credential reports how long ago it expired (XMATRIX-HUB-A9)", async (t) => {
  const envelopes = captureErrorReports(t);
  const sockets = new RuntimeSocketState("test", (_id, message, failure) => ({ message, failure }), () => {});
  const expiredAt = Math.floor(Date.now() / 1000) - 5400;
  await sockets.answerOperation({ send() {} }, "refresh", "Credential refresh failed",
    async () => verifyMachineDaemonCredential(await credential({ expiration: expiredAt }), env));
  await sendErrorReports();
  const [event] = exceptionEvents(envelopes);
  const seconds = Number(event.extra.machine_credential_expired_for_s);
  assert.ok(seconds >= 5400 && seconds < 5460, `expired ${seconds} s ago`);
  const metadata = sentryEventMetadata({ context: event.extra });
  assert.ok(metadata.includes(`Machine credential expired for: ${seconds} s`));
  for (const forged of ["PRIVATE_SENTINEL", "-1", "99999999"]) {
    assert.ok(!sentryEventMetadata({ context: { machine_credential_reason: "expired",
      machine_credential_expired_for_s: forged } }).some(line => line.includes("expired for")));
  }
  assert.doesNotMatch(JSON.stringify(event), /PRIVATE_SENTINEL|eyJ/u);
});

// A socket verifies the credential directly. Exercise HTTP too, where a
// failed account lookup used to turn into a permanent credential rejection.
test("daemon HTTP keeps a revocation outage retryable and refuses an expired or revoked principal", async t => {
  const app = new Hono();
  registerMachineExecutionRoutes(app);
  const settings = { ...env, AUTH_AUTHORITY: "postgres", RELAY_POSTGRES_SHARD_ID: "daemon-check",
    RELAY_POSTGRES: { connectionString: "postgres://fixture" } };
  const report = token => app.request(HUB_ROUTES.daemon_execution_report, {
    method: "POST", headers: { authorization: `Bearer ${token}` }, body: "{}",
  }, settings);
  const valid = await signMachineDaemonCredential(env, principal);
  let revoked = true;
  let outage = true;
  const checkouts = t.mock.method(Pool.prototype, "connect", async () => {
    if (outage) throw new DatabaseCircuitOpenError("daemon-check", 4200);
    return { query: async () => ({ rows: [{ revoked }] }), release() {} };
  });
  assert.equal((await report(await credential({ expiration: 1 }))).status, 401);
  assert.equal(checkouts.mock.callCount(), 0);
  const unavailable = await report(valid);
  assert.equal(unavailable.status, 503);
  assert.equal(unavailable.headers.get("retry-after"), "5");
  assert.deepEqual(await unavailable.json(), { error: "Sign-in could not be checked right now. Try again.",
    code: "auth_verification_unavailable", retryable: true });
  outage = false;
  assert.equal((await report(valid)).status, 401, "revocation still wins after recovery");
  revoked = false;
  assert.equal((await report(valid)).status, 400, "the same signed credential now reaches report validation");
});
