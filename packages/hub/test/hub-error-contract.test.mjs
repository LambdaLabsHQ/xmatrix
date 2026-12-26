import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { access, readFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { Hono } from "hono";
import { SignJWT, exportJWK, generateKeyPair } from "jose";
import {
  personalSpaceCreateDecision,
  platformAdminAccessAllowed,
  readThroughSequenceValid,
  runAttributionIdentityMatches,
  spaceMemberCreationDecision,
} from "@xmatrix/core-mbt";
import {
  ContentControlError,
  ControlError,
  SpaceControlError,
  SpaceSecretError,
} from "@xmatrix/db";
import { humanHandleShortCode, neutralHumanIdentity } from "@xmatrix/protocol";
import { sendErrorReports } from "@xmatrix/protocol/error-reporting";
import {
  isPlatformAdminEmail,
  platformAdminEmails,
  resolvePlatformAdmin,
} from "../src/admin-platform-access.ts";
import { AuthVerificationUnavailable, InvalidAuthTokenError, verifyAuthToken } from "../src/auth.ts";
import { registerAgentRegistrationRoutes } from "../src/index-routes-agent-registration.ts";
import { personalSpaceName } from "../src/index-routes-auth-space-instances.ts";
import { relayR2PrivateErrorResponse, requestErrorResponse } from "../src/index-shared.ts";
import { postgresControlErrorResponse } from "../src/postgres-authority-http.ts";
import { postgresMessageErrorResponse } from "../src/postgres-message-authority.ts";
import { privateRouteResponse } from "../src/private-route-response.ts";
import { RelayR2PrivateApiError } from "../src/relay-r2-private-api.ts";
import { safeReplyRecoveryResult } from "../src/reply-recovery-result.ts";
import { writeRestrictedRecord } from "../src/restricted-record-content.ts";
import {
  captureServerErrorDiagnostic,
  safeServerDiagnosticId,
} from "../src/server-error-diagnostic.ts";
import { runAdaptivePool } from "./hub-test-pool.mjs";
import {
  HUB_TEST_ADAPTIVE_IDLE_CPUS,
  HUB_TEST_ADAPTIVE_MAX_CPU_PRESSURE,
  HUB_TEST_ADAPTIVE_MIN_AVAILABLE_BYTES,
  HUB_TEST_ADAPTIVE_SETTLE_MS,
  HUB_TEST_DEFAULT_HOST_SLOTS,
  HUB_TEST_MEMORY_PER_SLOT,
  createIdleCpuSampler,
  planHubTestResources,
  readHostPressure,
  shouldRunHubBatchProcessCleanup,
  shouldStartAnotherHubFile,
} from "./hub-test-resources.mjs";
import {
  HUB_TEST_BATCH_ENV,
  batchProcesses,
  describeHubSlots,
  hubSlotsSupported,
  tryAcquireHubSlot,
} from "./hub-test-slots.mjs";
import { loadCommonJsSourceModule } from "./support/commonjs-source-module.mjs";
import { captureErrorReports, exceptionEvents } from "./support/error-reports.mjs";
import { withFetch } from "./support/fetch-responses.mjs";
import { forAll } from "./support/property.mjs";

const GIB = 1024 ** 3;
const HUB_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const SLOTS_MODULE_URL = pathToFileURL(path.join(path.dirname(fileURLToPath(import.meta.url)), "hub-test-slots.mjs")).href;
const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function jsonAnswer(response) {
  const value = await response;
  return { status: value.status, retryAfter: value.headers.get("retry-after"), body: await value.json() };
}

function assertTransient(result, code) {
  assert.equal(result.status, 503);
  assert.equal(result.body.retryable, true);
  assert.equal(result.body.code, code);
  assert.match(result.retryAfter ?? "", /^[1-9][0-9]*$/u);
}

test("Hub error contract maps transient outages to retryable 503s, preserves domain statuses, and correlates error reports", async (t) => {
  const route = { req: { method: "GET", routePath: "/api/spaces/:spaceId/things", param: () => ({ spaceId: "space-1" }) } };
  const outage = () => new Error("Connection terminated unexpectedly");
  const defect = () => Object.assign(new Error('relation "secret_table" does not exist'), { code: "42P01" });
  const moving = () => new ControlError("space_placement_unavailable", 503, "Space placement is unavailable", true);
  const noDriverText = (res) => assert.doesNotMatch(JSON.stringify(res.body), /Connection terminated|secret_table/u);

  const privTransient = await jsonAnswer(privateRouteResponse(route, async () => { throw outage(); }));
  assertTransient(privTransient, "postgres_unavailable");
  noDriverText(privTransient);
  assert.deepEqual(await jsonAnswer(privateRouteResponse(route, async () => { throw defect(); })), { status: 500, retryAfter: null, body: { error: "Internal error", code: "internal_error", retryable: false } });
  const privNotFound = await jsonAnswer(privateRouteResponse(route, async () => { throw new ControlError("machine_not_found", 404, "Machine not found"); }));
  assert.equal(privNotFound.status, 404);
  assert.deepEqual(privNotFound.body, { error: "Machine not found", code: "machine_not_found", retryable: false });

  assert.deepEqual(await jsonAnswer(relayR2PrivateErrorResponse(new ControlError("blob_ref_not_found", 404, "Not found"))), { status: 404, retryAfter: null, body: { error: "Not found", code: "blob_ref_not_found", retryable: false } });
  assertTransient(await jsonAnswer(relayR2PrivateErrorResponse(moving())), "space_placement_unavailable");
  const r2Outage = await jsonAnswer(relayR2PrivateErrorResponse(outage()));
  assertTransient(r2Outage, "private_storage_unavailable");
  noDriverText(r2Outage);
  const r2Defect = await jsonAnswer(relayR2PrivateErrorResponse(defect()));
  assert.deepEqual([r2Defect.status, r2Defect.body.retryable], [500, false]);
  noDriverText(r2Defect);
  assertTransient(await jsonAnswer(relayR2PrivateErrorResponse(new RelayR2PrivateApiError("private_storage_unavailable", 503, "verification failed", true))), "private_storage_unavailable");

  assertTransient(await jsonAnswer(postgresMessageErrorResponse(new SpaceControlError("space_placement_unavailable", 503, "unavailable", true))), "space_placement_unavailable");
  const brokenMsg = await jsonAnswer(postgresMessageErrorResponse(new SpaceControlError("space_broken", 500, "broken")));
  assert.deepEqual([brokenMsg.status, brokenMsg.body.retryable], [500, false]);

  assert.deepEqual(await jsonAnswer(postgresControlErrorResponse(new SpaceSecretError("secret_not_found", 404, "No such secret"))), { status: 404, retryAfter: null, body: { error: "No such secret", code: "secret_not_found", retryable: false } });
  assertTransient(await jsonAnswer(postgresControlErrorResponse(new SpaceSecretError("secret_request_failed", 503, "unavailable", true))), "secret_request_failed");

  const regApp = new Hono();
  registerAgentRegistrationRoutes(regApp, { authenticate: async () => ({ id: "owner" }), get: async () => { throw moving(); } });
  assertTransient(await jsonAnswer(regApp.request("/api/spaces/space/agent-registrations/query", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ spaceId: "space", ownerUserId: "owner", machineId: "machine", harness: "codex" }) }, {})), "space_placement_unavailable");

  // JWKS outage -> retryable 503; wrong signing key -> definite 401
  const verifyAgainstJwks = async (respond) => {
    const { privateKey } = await generateKeyPair("ES256");
    const env = { HUB_URL: "https://hub.example.test", BETTER_AUTH_JWKS_URL: `https://hub.example.test/jwks/${crypto.randomUUID()}` };
    const token = await new SignJWT({ email: "person@example.test" }).setProtectedHeader({ alg: "ES256" }).setSubject("user-1").setIssuer(env.HUB_URL).setAudience(env.HUB_URL).setExpirationTime("5m").sign(privateKey);
    return withFetch(async () => respond(), () => verifyAuthToken(token, env).then(() => null, (err) => err));
  };
  for (const respond of [() => { throw new TypeError("fetch failed"); }, () => new Response("upstream", { status: 502 })]) {
    const err = await verifyAgainstJwks(respond);
    assert.ok(err instanceof AuthVerificationUnavailable);
    const jwksApp = new Hono();
    jwksApp.get("/", (c) => requestErrorResponse(c, err));
    assertTransient(await jsonAnswer(jwksApp.request("/")), "auth_verification_unavailable");
  }
  const { publicKey } = await generateKeyPair("ES256");
  const otherJwk = { ...(await exportJWK(publicKey)), alg: "ES256", use: "sig" };
  assert.ok((await verifyAgainstJwks(() => Response.json({ keys: [otherJwk] }))) instanceof InvalidAuthTokenError);

  // Error report references & server error diagnostics (cause-chain bounding & Sentry normalization)
  const envelopes = captureErrorReports(t);
  const warnWrites = [];
  t.mock.method(console, "warn", (...args) => warnWrites.push(args));

  const errApp = new Hono();
  errApp.get("/api/spaces/:spaceId/channels/:channelId", (c) => requestErrorResponse(c, new Error("relation missing")));
  const errRes = await errApp.request("/api/spaces/space-1/channels/channel-1?body=secret");
  const errBody = await errRes.json();
  await sendErrorReports();
  assert.equal(errRes.status, 500);
  assert.match(errBody.reference, /^[0-9a-f]{32}$/u);
  const reportText = envelopes.splice(0).join("\n");
  assert.match(reportText, new RegExp(`"event_id":"${errBody.reference}"`));
  assert.match(reportText, /"operation":"GET \/api\/spaces\/:spaceId\/channels\/:channelId"/u);
  assert.match(reportText, /"spaceId":"space-1"/u);
  assert.doesNotMatch(reportText, /secret/u);

  const root = Object.assign(new Error(`root\u0000${"x".repeat(1_200)}`), { code: "SQLITE_CONSTRAINT" });
  const diag = captureServerErrorDiagnostic("machine_daemon_issue", new Error("outer", { cause: root }), { phase: "idempotency commit" });
  assert.match(diag.diagnosticId, /^diag_[0-9a-f-]{36}$/u);
  assert.deepEqual([diag.causes.length, diag.causes[1].code, diag.causes[1].message.includes("\u0000"), diag.causes[1].message.length], [2, "SQLITE_CONSTRAINT", false, 1_000]);
  assert.equal(warnWrites.at(-1)[1].phase, "idempotency commit");
  const validDiagId = "diag_12345678-1234-1234-1234-123456789abc";
  assert.equal(safeServerDiagnosticId(validDiagId), validDiagId);
  assert.equal(safeServerDiagnosticId("diag_private SQL failure"), undefined);
  assert.equal(safeServerDiagnosticId("12345678-1234-1234-1234-123456789abc"), undefined);

  const cyclic = Array.from({ length: 6 }, (_, i) => new Error(`error-${i}`));
  for (let i = 0; i < 5; i += 1) cyclic[i].cause = cyclic[i + 1];
  cyclic[5].cause = cyclic[0];
  assert.deepEqual(captureServerErrorDiagnostic("bounded", cyclic[0]).causes.map((c) => c.message), ["error-0", "error-1", "error-2", "error-3"]);

  envelopes.splice(0);
  const launchRoot = Object.assign(new Error("launch root failure"), { code: "40P01", stack: "Error: launch root failure\n    at registrationLaunch (index.js:123:4)" });
  const launchDiag = captureServerErrorDiagnostic("launch.dispatch.registration", new Error("launch wrapper", { cause: launchRoot }));
  await sendErrorReports();
  const events = exceptionEvents(envelopes);
  assert.equal(events.length, 1);
  assert.equal(events[0].tags.operation, "launch.dispatch.registration");
  assert.equal(events[0].extra.diagnosticId, launchDiag.diagnosticId);
  const cause = events[0].exception.values.find((v) => v.value === "launch root failure");
  assert.equal(cause?.stacktrace.frames[0].function, "registrationLaunch");
});

test("Hub access policy enforces admin allowlists/pinned Spaces, personal Space naming, creation rules, and attribution checks", async () => {
  assert.deepEqual(platformAdminEmails({}), []);
  assert.deepEqual(platformAdminEmails({ PLATFORM_ADMIN_EMAILS: " Alice@Example.com, bad-entry; bob@example.com " }), ["alice@example.com", "bob@example.com"]);
  assert.equal(await resolvePlatformAdmin({ id: "u1", email: "alice@example.com" }, {}, async () => true), false);

  const allowEnv = { PLATFORM_ADMIN_EMAILS: "alice@example.com" };
  assert.equal(isPlatformAdminEmail({ email: "ALICE@example.com" }, allowEnv), true);
  assert.equal(isPlatformAdminEmail({ email: "other@example.com" }, allowEnv), false);
  assert.equal(isPlatformAdminEmail({ email: "alice@example.com", agentRun: { runId: "r1" } }, allowEnv), false);

  const spaceEnv = { PLATFORM_ADMIN_SPACE_ID: "space-admin" };
  const isMember = async (s, u) => s === "space-admin" && u === "member-1";
  assert.equal(await resolvePlatformAdmin({ id: "member-1", email: "m@example.com" }, spaceEnv, isMember), true);
  assert.equal(await resolvePlatformAdmin({ id: "outsider-1", email: "o@example.com" }, spaceEnv, isMember), false);
  assert.equal(await resolvePlatformAdmin({ id: "member-1", email: "m@example.com", agentRun: { runId: "r1" } }, spaceEnv, async () => true), false);
  assert.equal(platformAdminAccessAllowed({ isAgentRun: true, emailInAllowlist: true, hasPinnedSpace: true, isPinnedSpaceMember: true }), false);

  assert.equal(personalSpaceCreateDecision({ isAgentRun: true, existingSpaceCount: 0 }), "deny_agent");
  assert.equal(personalSpaceCreateDecision({ isAgentRun: false, existingSpaceCount: 1 }), "noop_has_space");
  assert.equal(personalSpaceCreateDecision({ isAgentRun: false, existingSpaceCount: 0 }), "create_personal");
  assert.equal(personalSpaceName({ id: "u1", name: "Ada Lovelace" }), "Ada Lovelace's Space");
  assert.equal(personalSpaceName({ id: "u1", name: "owner@example.com" }), "My Space");
  assert.equal(personalSpaceName({ id: "user-abc", name: neutralHumanIdentity(humanHandleShortCode("user-abc")).displayName }), "My Space");

  await forAll(4201, 80, (rng) => {
    const isMachineOwner = rng.bool();
    const role = rng.pick(["owner", "admin", "member"]);
    const byAgent = rng.bool();
    const policyAdminsOnly = rng.bool();
    const expected = !isMachineOwner
      ? "deny_owner_required"
      : policyAdminsOnly && (byAgent || role === "member")
        ? "deny_creation_restricted"
        : "allow";
    assert.equal(spaceMemberCreationDecision({ isMachineOwner, role, byAgent, policyAdminsOnly }), expected);
  });

  assert.equal(runAttributionIdentityMatches({ hasPrincipal: false, agentMatch: false, runMatch: false, execKeyMatch: false, instanceMatch: false }), true);
  assert.equal(runAttributionIdentityMatches({ hasPrincipal: true, agentMatch: true, runMatch: true, execKeyMatch: true, instanceMatch: true }), true);
  assert.equal(runAttributionIdentityMatches({ hasPrincipal: true, agentMatch: true, runMatch: true, execKeyMatch: false, instanceMatch: true }), false);
  for (const [val, ok] of [[undefined, true], [0, true], [42, true], [-1, false], [1.5, false], ["10", false]]) {
    assert.equal(readThroughSequenceValid(val), ok);
  }
});

test("Hub test pool, resource planner, and Linux host slot locks honor concurrency, memory/CPU pressure, and residue guards", async () => {
  const fdLarge = { soft: 1 << 20, hard: 1 << 20 };
  const fdSmall = { soft: 4096, hard: 4096 };
  for (const [cpu, floor, ceiling] of [[1, 1, 1], [3, 1, 3], [4, 2, 4], [8, 4, 8], [32, 16, HUB_TEST_DEFAULT_HOST_SLOTS], [64, 32, 32]]) {
    const plan = planHubTestResources({ cpuConcurrency: cpu, memoryBytes: 64 * GIB, fdLimits: fdLarge });
    assert.deepEqual([plan.concurrency, plan.halfCpuConcurrency, plan.maxConcurrency, plan.constrainedBy], [floor, floor, ceiling, "half-cpu"]);
  }
  const reqFd = 256 + HUB_TEST_DEFAULT_HOST_SLOTS * 256;
  assert.equal(planHubTestResources({ cpuConcurrency: 32, memoryBytes: 64 * GIB, fdLimits: fdLarge }).requiredFdLimit, reqFd);
  assert.throws(() => planHubTestResources({ cpuConcurrency: 32, memoryBytes: 64 * GIB, fdLimits: fdSmall }), new RegExp(`hard limit of at least ${reqFd}`, "u"));

  const explicit = planHubTestResources({ requestedConcurrency: 3, cpuConcurrency: 32, memoryBytes: 64 * GIB, fdLimits: fdSmall });
  assert.deepEqual([explicit.concurrency, explicit.maxConcurrency, explicit.constrainedBy, explicit.hostSlots], [3, 3, "explicit", HUB_TEST_DEFAULT_HOST_SLOTS]);
  assert.equal(planHubTestResources({ hostSlotSetting: 30, cpuConcurrency: 32, memoryBytes: 64 * GIB, fdLimits: fdLarge }).hostSlots, 30);
  assert.equal(planHubTestResources({ hostSlotSetting: 30, cpuConcurrency: 8, memoryBytes: 64 * GIB, fdLimits: fdSmall }).hostSlots, 8);
  assert.throws(() => planHubTestResources({ hostSlotSetting: 0, cpuConcurrency: 8, memoryBytes: 64 * GIB, fdLimits: fdSmall }), /positive integer/u);

  const memPlan = planHubTestResources({ cpuConcurrency: 32, memoryBytes: 4 * GIB, fdLimits: fdSmall });
  assert.equal(memPlan.concurrency, Math.floor((4 * GIB - GIB) / HUB_TEST_MEMORY_PER_SLOT));
  assert.equal(memPlan.constrainedBy, "memory");

  const dedicated = planHubTestResources({ dedicated: true, cpuConcurrency: 2, memoryBytes: 8 * GIB, fdLimits: fdLarge });
  assert.deepEqual([dedicated.concurrency, dedicated.constrainedBy, dedicated.dedicated], [2, "dedicated-cpu", true]);
  assert.equal(planHubTestResources({ cpuConcurrency: 2, memoryBytes: 8 * GIB, fdLimits: fdLarge }).concurrency, 1);

  const snapshots = ["cpu  100 0 100 800 0 0 0 0 0 0\ncpu0 1 2 3", "cpu  300 0 300 1300 100 0 0 0 0 0\ncpu0 1 2 3", "bad"];
  const sample = createIdleCpuSampler({ cpuCount: 32, readStat: () => snapshots.shift() });
  assert.equal(sample(), null);
  assert.equal(Math.round(sample() * 10) / 10, 19.2);
  assert.equal(sample(), null);
  assert.equal(createIdleCpuSampler({ readStat: () => { throw new Error("no /proc"); } })(), null);

  const baseGate = { floor: 8, max: 20, idleCpus: 10, msSinceLastStart: HUB_TEST_ADAPTIVE_SETTLE_MS };
  assert.equal(shouldStartAnotherHubFile({ ...baseGate, running: 7, idleCpus: 0 }), true);
  assert.equal(shouldStartAnotherHubFile({ ...baseGate, running: 8 }), true);
  assert.equal(shouldStartAnotherHubFile({ ...baseGate, running: 20 }), false);
  assert.equal(shouldStartAnotherHubFile({ ...baseGate, running: 8, idleCpus: HUB_TEST_ADAPTIVE_IDLE_CPUS - 0.1 }), false);
  assert.equal(shouldStartAnotherHubFile({ ...baseGate, running: 8, msSinceLastStart: HUB_TEST_ADAPTIVE_SETTLE_MS - 1 }), false);
  assert.equal(shouldStartAnotherHubFile({ ...baseGate, running: 8, cpuPressure: HUB_TEST_ADAPTIVE_MAX_CPU_PRESSURE }), false);
  assert.equal(shouldStartAnotherHubFile({ ...baseGate, running: 8, availableBytes: HUB_TEST_ADAPTIVE_MIN_AVAILABLE_BYTES - 1 }), false);
  assert.equal(shouldStartAnotherHubFile({ ...baseGate, running: 7, cpuPressure: 90, availableBytes: 1 }), true);
  assert.deepEqual([shouldRunHubBatchProcessCleanup("linux"), shouldRunHubBatchProcessCleanup("darwin"), shouldRunHubBatchProcessCleanup("win32")], [true, false, false]);
  assert.deepEqual(readHostPressure({ readPressure: () => "some avg10=25.40 avg60=12.22\n", readMeminfo: () => "MemAvailable:   5242880 kB\n" }), { cpuPressure: 25.4, availableBytes: 5 * GIB });
  assert.deepEqual(readHostPressure({ readPressure: () => { throw new Error("no"); }, readMeminfo: () => "bad" }), { cpuPressure: null, availableBytes: null });

  // Adaptive pool behavior
  const files = (n) => Array.from({ length: n }, (_, i) => `test/f${i}.test.mjs`);
  const makePool = ({ taskMs = 20, idleCpus = 0, slots = Infinity } = {}) => {
    const state = { running: 0, peak: 0, started: [], heldSlots: 0, peakSlots: 0, acquireCalls: 0 };
    return {
      state,
      options: {
        tickMs: 5,
        log: () => {},
        sampleIdleCpus: () => idleCpus,
        samplePressure: () => ({ cpuPressure: null, availableBytes: null }),
        acquireSlot: () => {
          state.acquireCalls += 1;
          if (state.heldSlots >= slots) return null;
          state.heldSlots += 1;
          state.peakSlots = Math.max(state.peakSlots, state.heldSlots);
          let released = false;
          return { release: () => { assert.equal(released, false); released = true; state.heldSlots -= 1; } };
        },
        runTask: async (file) => {
          state.started.push(file);
          state.running += 1;
          state.peak = Math.max(state.peak, state.running);
          await delay(taskMs);
          state.running -= 1;
          return { file, status: 0 };
        },
      },
    };
  };

  const pFloor = makePool();
  assert.equal((await runAdaptivePool(files(9), { ...pFloor.options, floor: 3, max: 3 })).length, 9);
  assert.equal(pFloor.state.peak, 3);
  const pIdle = makePool({ taskMs: 40, idleCpus: 32 });
  await runAdaptivePool(files(8), { ...pIdle.options, floor: 2, max: 4, settleMs: 10 });
  assert.equal(pIdle.state.peak, 4);
  const pSlotted = makePool({ slots: 2 });
  await runAdaptivePool(files(6), { ...pSlotted.options, floor: 4, max: 4 });
  assert.deepEqual([pSlotted.state.peakSlots, pSlotted.state.peak, pSlotted.state.heldSlots], [2, 2, 0]);
  const pStuck = makePool({ slots: 0 });
  await assert.rejects(runAdaptivePool(files(3), { ...pStuck.options, floor: 2, max: 2, stallMs: 40, describeSlots: () => "  slot-0: locked, batch=stuck" }), /No Hub host slot could be admitted[\s\S]*batch=stuck/u);
  assert.deepEqual(pStuck.state.started, []);
  const pFail = makePool();
  await assert.rejects(runAdaptivePool(files(2), { ...pFail.options, floor: 1, max: 1, runTask: async () => { throw new Error("cleanup failed"); } }), /cleanup failed/u);
  await delay(15);
  assert.equal(pFail.state.heldSlots, 0);

  let availableBytes = GIB, cpuPressure = 25;
  const pMem = makePool();
  const pendingMem = runAdaptivePool(files(2), { ...pMem.options, floor: 2, max: 2, samplePressure: () => ({ cpuPressure: null, availableBytes }) });
  await delay(30);
  assert.deepEqual(pMem.state.started, []);
  availableBytes = 16 * GIB;
  assert.equal((await pendingMem).length, 2);

  const pCpu = makePool();
  const pendingCpu = runAdaptivePool(files(2), { ...pCpu.options, floor: 2, max: 2, samplePressure: () => ({ cpuPressure, availableBytes: 16 * GIB }) });
  await delay(30);
  assert.deepEqual([pCpu.state.started, pCpu.state.acquireCalls], [[], 0]);
  cpuPressure = 4;
  assert.equal((await pendingCpu).length, 2);

  // Readiness gating (`isTaskReady`, `effectiveFloor`, `readySignals`): non-ready
  // Workerd tasks wait while ready tasks start immediately under the reduced floor,
  // then wake as soon as the signal resolves; a signal rejection fails fast.
  const pGated = makePool({ taskMs: 25 });
  let workerdReady = false;
  let resolveSignal;
  const readySignal = new Promise((resolve) => { resolveSignal = resolve; });
  const gatedTasks = [
    { id: "workerd-1", requiresWorkerd: true },
    { id: "pure-1", requiresWorkerd: false },
    { id: "pure-2", requiresWorkerd: false },
    { id: "workerd-2", requiresWorkerd: true },
  ];
  const gatedRun = runAdaptivePool(gatedTasks, {
    ...pGated.options,
    floor: 3,
    max: 3,
    isTaskReady: (task) => !task.requiresWorkerd || workerdReady,
    effectiveFloor: () => (workerdReady ? 3 : 2),
    readySignals: [readySignal],
  });
  await delay(10);
  assert.deepEqual(pGated.state.started.map((task) => task.id), ["pure-1", "pure-2"]);
  workerdReady = true;
  resolveSignal();
  assert.equal((await gatedRun).length, 4);
  assert.equal(pGated.state.peak, 3);

  const pSignalFail = makePool();
  await assert.rejects(
    runAdaptivePool([{ id: "blocked", requiresWorkerd: true }], {
      ...pSignalFail.options,
      floor: 2,
      max: 2,
      isTaskReady: () => false,
      readySignals: [Promise.reject(new Error("workerd prebundle failed"))],
    }),
    /workerd prebundle failed/u,
  );

  // Host slots (Linux flock + /proc)
  const tempDir = () => mkdtempSync(path.join(os.tmpdir(), "xmatrix-hub-slots-"));
  assert.throws(() => tryAcquireHubSlot({ batchId: "../escape", count: 1, directory: tempDir() }), /Invalid Hub task batch id/u);
  if (hubSlotsSupported()) {
    const dir = tempDir();
    const s1 = tryAcquireHubSlot({ batchId: "batch-a", count: 2, directory: dir });
    const s2 = tryAcquireHubSlot({ batchId: "batch-b", count: 2, directory: dir });
    assert.ok(s1 && s2 && s1.index !== s2.index);
    assert.equal(tryAcquireHubSlot({ batchId: "batch-c", count: 2, directory: dir }), null);
    s1.release();
    const s3 = tryAcquireHubSlot({ batchId: "batch-c", count: 2, directory: dir });
    assert.equal(s3?.index, s1.index);
    assert.equal(readFileSync(path.join(dir, `slot-${s1.index}.lock`), "utf8"), "batch-c");
    assert.match(describeHubSlots({ count: 3, directory: dir }), /slot-0: locked, batch=/u);
    s2.release();
    s3.release();

    const dirUnreadable = tempDir();
    tryAcquireHubSlot({ batchId: "earlier-task", count: 1, directory: dirUnreadable }).release();
    assert.equal(batchProcesses("earlier-task", { procDirectory: path.join(dirUnreadable, "missing-proc") }), null);
    assert.equal(tryAcquireHubSlot({ batchId: "next-task", count: 1, directory: dirUnreadable, scan: () => null }), null);

    // Killed holder with surviving descendant blocks re-admission until descendant exits
    const alive = (pid) => { try { process.kill(pid, 0); return true; } catch { return false; } };
    for (const batchEnv of [HUB_TEST_BATCH_ENV, "XMATRIX_CI_HOST_BATCH"]) {
      const scan = (batchId) => batchProcesses(batchId, { batchEnv });
      const d = tempDir();
      const script = path.join(d, "holder.mjs");
      writeFileSync(script, [
        'import { spawn } from "node:child_process";',
        `import { tryAcquireHubSlot } from ${JSON.stringify(SLOTS_MODULE_URL)};`,
        `const slot = tryAcquireHubSlot({ batchId: "killed-task", count: 1, directory: ${JSON.stringify(d)} });`,
        "if (!slot) process.exit(3);",
        `const child = spawn(process.execPath, ["-e", "setTimeout(() => {}, 30000)"], { detached: true, stdio: "ignore", env: { ...process.env, ${batchEnv}: "killed-task" } });`,
        "child.unref(); console.log(child.pid); setInterval(() => {}, 1000);",
      ].join("\n"));
      const holder = spawn(process.execPath, [script], { stdio: ["ignore", "pipe", "inherit"] });
      const [line] = await once(holder.stdout, "data");
      const childPid = Number(String(line).trim());
      try {
        assert.equal(tryAcquireHubSlot({ batchId: "next-task", count: 1, directory: d, scan }), null);
        holder.kill("SIGKILL");
        await once(holder, "exit");
        assert.ok(alive(childPid));
        assert.deepEqual(scan("killed-task"), [childPid]);
        assert.equal(tryAcquireHubSlot({ batchId: "next-task", count: 1, directory: d, scan }), null);
        process.kill(childPid, "SIGKILL");
        const deadline = Date.now() + 5_000;
        while (scan("killed-task")?.length !== 0 && Date.now() < deadline) await delay(20);
        const reopened = tryAcquireHubSlot({ batchId: "next-task", count: 1, directory: d, scan });
        assert.ok(reopened);
        reopened.release();
      } finally {
        if (alive(childPid)) process.kill(childPid, "SIGKILL");
        if (holder.exitCode === null) holder.kill("SIGKILL");
      }
    }
  }
});

test("safeReplyRecoveryResult, writeRestrictedRecord retries, and retained fact namespace shells enforce isolation", async () => {
  // Reply recovery redaction
  assert.deepEqual(safeReplyRecoveryResult({ status: "committed", messageId: "message", executionKey: "PRIVATE", body: "PRIVATE" }), { status: "committed", messageId: "message" });
  assert.deepEqual(safeReplyRecoveryResult({ status: "selection_required", candidates: [{ messageId: "one", createdAt: 123, body: "PRIVATE" }, { messageId: "two", createdAt: 124, token: "PRIVATE" }] }), { status: "selection_required", candidates: [{ messageId: "one", createdAt: 123 }, { messageId: "two", createdAt: 124 }] });
  for (const invalid of [null, [], { status: "committed" }, { status: "unavailable", code: "PRIVATE" }, { status: "selection_required", candidates: [{ messageId: "one", createdAt: -1 }] }]) {
    assert.deepEqual(safeReplyRecoveryResult(invalid), { status: "unavailable", code: "reply_recovery_failed" });
  }

  // Restricted record content writes & conflict handling
  const makeRecordFixture = (commitError) => {
    const intents = [], commits = [];
    const content = {
      async createIntent(inp) { intents.push(inp); return inp; },
      async commitRef(inp) { commits.push(inp); if (commitError) throw commitError; return inp; },
    };
    const bucket = {
      async head() { return null; },
      async put(_k, body, opts) {
        const bytes = await new Response(body).arrayBuffer();
        return { size: bytes.byteLength, etag: "verified", checksums: { sha256: await crypto.subtle.digest("SHA-256", bytes) }, customMetadata: opts.customMetadata };
      },
    };
    return {
      intents,
      commits,
      write: (kind, payload) => writeRestrictedRecord({ content, bucket, actorUserId: "owner", channelId: "channel", refId: "connector-result:app:gmail:route:1a1d171d81c04a5b:channel", ownerId: "message", kind, payload, maximumBytes: 4096 }),
    };
  };
  const rf = makeRecordFixture();
  await rf.write("connector_result", { version: 1, detail: "body" });
  await rf.write("connector_result", { version: 1, detail: "body" });
  assert.notEqual(rf.intents[0].commandId, rf.intents[1].commandId);
  assert.notEqual(rf.commits[0].commandId, rf.commits[1].commandId);
  assert.equal(rf.commits[0].refId, rf.commits[1].refId);
  assert.ok(rf.intents.every((i) => i.intentId.length <= 160));
  const conflict = new ContentControlError("blob_ref_conflict", 409, "refId reused");
  await makeRecordFixture(conflict).write("connector_result", { version: 1, detail: "re-read" });
  await assert.rejects(makeRecordFixture(conflict).write("summon_decision", { version: 1 }), (e) => e.stage === "commit");
  await assert.rejects(makeRecordFixture(new Error("unavailable")).write("connector_result", { version: 1, detail: "x" }), (e) => e.stage === "commit");

  // Retained fact namespaces
  const retiredClasses = {
    RelaySpaceRootAuthority: "relay-space-root",
    RelaySpaceMembershipAuthority: "relay-space-membership",
    RelayChannelCatalogAuthority: "relay-channel-catalog",
    RelayAgentAppPolicyAuthority: "relay-agent-app-policy",
    RelayTraceAccessAuthority: "relay-trace-access",
    RelayTraceAccessLocator: "relay-trace-access-locator",
    RelayTraceAccessUserIndex: "relay-trace-access-user-index",
    RelayUserPreferenceAuthority: "relay-user-preference",
    RelaySchedulerAuthority: "relay-scheduler-authority",
    RelayProjectionAuthorizationAuthority: "relay-projection-authorization",
  };
  const boundShells = [
    "RelayScopedControlAuthority", "RelayGlobalDirectoryAuthority", "RelaySpaceCapacityAuthority",
    "RelayControlPlaneDirectory", "RelayChannelFamilyDirectory", "RelayChannelFamilyData",
    "RelayRankAuthorityDirectory", "RelayAgentAppPolicyLocator", "RelaySpaceProjection",
  ];
  const namespaces = await loadCommonJsSourceModule(path.join(HUB_DIR, "src/retained-fact-namespaces.ts"), (name) => {
    assert.equal(name, "cloudflare:workers");
    return { DurableObject: class { constructor(ctx, env) { this.ctx = ctx; this.env = env; } } };
  });
  const forbidden = new Proxy({}, { get(_t, k) { assert.fail(`retired authority touched ${String(k)}`); } });
  for (const name of [...Object.keys(retiredClasses), ...boundShells]) {
    const obj = new namespaces[name](forbidden, forbidden);
    for (let i = 0; i < 2; i += 1) {
      const res = await obj.fetch(new Request("https://retired.invalid/", { method: "POST", body: "data" }));
      assert.equal(res.status, 410, name);
      assert.equal(await res.text(), "Durable Object fact authority is retired");
      await obj.alarm();
    }
    for (const rpc of ["exportClonePage", "importClonePage", "resetClone", "cloneSchema", "prepare", "activate", "beginShadow", "readMember", "readCreationPolicy", "listConnections", "getConnection", "readChannel", "requestAuthoritativeGrant", "authorizeAuthoritativeScopes", "applySnapshot", "listSnapshots"]) {
      assert.equal(obj[rpc], undefined, `${name}.${rpc}`);
    }
  }
  const wrangler = await readFile(path.join(HUB_DIR, "wrangler.toml"), "utf8");
  for (const [name, prefix] of Object.entries(retiredClasses)) {
    if (name !== "RelayTraceAccessLocator") await assert.rejects(access(path.join(HUB_DIR, `src/${prefix}-schema.ts`)));
    assert.ok(!wrangler.includes(`class_name = "${name}"`), name);
    assert.ok(!wrangler.includes(`deleted_classes = ["${name}"]`), name);
  }
});
