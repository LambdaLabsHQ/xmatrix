import assert from "node:assert/strict";
import { test } from "node:test";
import { Hono } from "hono";
import { SignJWT } from "jose";
import { Pool } from "pg";
import { ControlError, DatabaseCircuitOpenError } from "@xmatrix/db";
import { HUB_ROUTES } from "@xmatrix/protocol";
import { sendErrorReports } from "@xmatrix/protocol/error-reporting";
import { signMachineDaemonCredential, verifyMachineDaemonCredential } from "../src/connections/machine-daemon/auth.ts";
import { sentryEventMetadata } from "../src/connectors/actions/sentry-event-metadata.ts";
import { registerMachineExecutionRoutes } from "../src/index-routes-machine-executions.ts";
import { machineSpawnRegistryEvidenceMatches } from "../src/machine-daemon-result-causality.ts";
import { MachineDaemonWakeSignals } from "../src/machine-daemon-wake-signals.ts";
import { machineDaemonCommand } from "../src/machines.ts";
import {
  deliverPreparedMachineDaemonCommands,
  emptyMachineDaemonWakeResult,
  machineDaemonWakeFanOut,
  wakeCommittedPostgresMachineDaemonIssue,
} from "../src/relay-authority-machine-daemon-wake.ts";
import {
  machineDaemonDeliverable,
  machineDaemonReachable,
} from "../src/runtime-transport/machine-daemon-deliverable.ts";
import {
  MACHINE_DAEMON_ROUTE_CLOSE,
  MachineDaemonRuntimeTransport,
  shouldPersistMachineDaemonOfflineAfterEvict,
} from "../src/runtime-transport/machine-daemon-port.ts";
import { RuntimeSocketState } from "../src/runtime-transport/ordered-socket-dispatch.ts";
import { capturingConsole } from "./support/capturing-console.mjs";
import { captureErrorReports, exceptionEvents } from "./support/error-reports.mjs";
import {
  assertDeliveredCountContract,
  authorityPort,
  recordingCommands,
} from "./support/machine-daemon-port.mjs";
import { sessionAuthorityDatabase } from "./support/postgres-database.mjs";
import {
  FakeSocket,
  machineDaemonConnectFrame,
  machineDaemonTransport,
  socketFrame as frame,
} from "./support/runtime-transport.mjs";

const PRINCIPAL = Object.freeze({ ownerUserId: "user-1", ownerEmail: "owner@example.test", machineId: "machine-1", hostId: "host-1" });
const DAEMON = { id: "daemon-1", userId: PRINCIPAL.ownerUserId, email: PRINCIPAL.ownerEmail, machineId: PRINCIPAL.machineId, hostId: PRINCIPAL.hostId, name: "Workstation", status: "online", capabilities: [], metadata: {}, createdAt: "2026-08-30T00:00:00.000Z", updatedAt: "2026-08-30T00:00:00.000Z", lastSeenAt: "2026-08-30T00:00:00.000Z" };
const connectJson = (requestId, activation) => JSON.stringify({
  type: "machine_daemon_connect", requestId, token: "test-token", displayName: "Workstation",
  machineId: PRINCIPAL.machineId, hostId: PRINCIPAL.hostId, clientVersion: "0.16.698", protocolVersion: 2,
  ...(activation ? { activation } : {}),
});

test("activation transport fencing, partial vs full snapshots, catch-up lease recovery, and superseded epochs", async () => {
  // Recovering daemon stays fenced until stable_granted, then replaces old socket.
  const epochs = [];
  const actTransport = new MachineDaemonRuntimeTransport({
    async authenticate(m) {
      const activation = m.activation ? { type: "machine_activation_receipt", requestId: m.requestId, transactionId: m.activation.transactionId, artifactSha256: m.activation.artifactSha256, connectionEpoch: 8, phase: "recovering", receiptId: `r:${m.activation.transactionId}` } : undefined;
      return { principal: PRINCIPAL, connected: { type: "machine_daemon_connected", daemon: DAEMON, connectionEpoch: activation ? 8 : 7, ...(activation ? { activation } : {}) } };
    },
    async refresh() { return PRINCIPAL; },
    async execute(_s, m) {
      if (m.type === "machine_activation_prepare") return { type: "machine_activation_receipt", requestId: m.requestId, transactionId: m.transactionId, artifactSha256: m.artifactSha256, connectionEpoch: m.connectionEpoch, phase: "activation_prepared", receiptId: "p", runSetDigest: m.runSetDigest };
      if (m.type === "machine_activation_advance") return { type: "machine_activation_receipt", requestId: m.requestId, transactionId: m.transactionId, artifactSha256: m.artifactSha256, connectionEpoch: m.connectionEpoch, phase: m.phase, receiptId: `a:${m.phase}` };
      throw new Error("fenced reached execute");
    },
    async connected(s) { epochs.push(s.connectionEpoch); },
    async disconnected() {},
  });
  const oldS = new FakeSocket(); const candS = new FakeSocket();
  actTransport.accept(oldS); await actTransport.handleFrame(oldS, connectJson("old"));
  actTransport.accept(candS); await actTransport.handleFrame(candS, connectJson("cand", { mode: "recovering", transactionId: "tx-1", transactionNonce: "n1", artifactSha256: "a".repeat(64), sourceConnectionEpoch: 7 }));
  assert.deepEqual([epochs, oldS.closed, actTransport.hibernationAttachment(candS)], [[7], [], undefined]);
  await actTransport.deliver(PRINCIPAL, { type: "shutdown_requested", reason: "old-owner" });
  assert.equal(oldS.sent.at(-1).reason, "old-owner");
  await actTransport.handleFrame(candS, frame("machine_run_snapshot", { runs: [], snapshotComplete: true }));
  assert.equal(candS.sent.at(-1).failure.code, "machine_activation_fenced");

  const id = { transactionId: "tx-1", artifactSha256: "a".repeat(64), connectionEpoch: 8 };
  await actTransport.handleFrame(candS, frame("machine_activation_prepare", { requestId: "p1", ...id, runSetDigest: "b".repeat(64), expectedRunIds: [], adoptedRunIds: [], naturalTerminalRunIds: [] }));
  for (const phase of ["active_fenced", "active", "stable_granted"]) await actTransport.handleFrame(candS, frame("machine_activation_advance", { requestId: phase, ...id, phase }));
  assert.deepEqual([epochs, oldS.closed[0].code], [[7, 8], 4001]);

  // Only snapshotComplete:true triggers pending claim; partial snapshot does not.
  let snapClaims = 0;
  const snapT = machineDaemonTransport(PRINCIPAL, { async connected() { snapClaims += 1; } }, 7);
  const snapS = new FakeSocket(); snapT.accept(snapS);
  await snapT.handleFrame(snapS, connectJson("c"));
  const baseClaims = snapClaims;
  await snapT.handleFrame(snapS, frame("machine_run_snapshot", { snapshotComplete: false, runs: [{ runId: "r1" }] }));
  assert.equal(snapClaims, baseClaims);
  await snapT.handleFrame(snapS, frame("machine_run_snapshot", { snapshotComplete: true, runs: [] }));
  assert.equal(snapClaims, baseClaims + 1);

  // HUB-8M: catch-up closed/replaced during claim releases all unsent leases without writing old socket; partial batch send releases remainder.
  const lease = { leaseOwner: "lo", leaseGeneration: 1, entityVersion: 2, daemonEpoch: 7 };
  const cmds = ["stop-1", "stop-2", "stop-3"].map((requestId) => ({ ...lease, payload: { type: "machine_stop_agent", requestId, runId: "r1" } }));
  for (const loss of ["closed", "replaced"]) {
    const entered = Promise.withResolvers(); const finish = Promise.withResolvers();
    let n = 0; let epoch = 6; const calls = []; const offline = [];
    const port = authorityPort({
      authenticate: async () => PRINCIPAL,
      commands: recordingCommands(calls, async (_name, i) => {
        if (i.action === "connect") return { connectionEpoch: ++epoch, daemon: DAEMON };
        if (i.action === "claim") { if (++n !== 1) return { commands: [] }; entered.resolve(); return finish.promise; }
        if (i.action === "retry" && loss === "replaced") throw new ControlError("machine_daemon_stale_epoch", 409, "Replaced");
        if (i.action === "unregister") offline.push(i.connectionEpoch);
        return {};
      }),
    });
    const rt = new MachineDaemonRuntimeTransport(port);
    const s1 = new FakeSocket(); rt.accept(s1);
    const logged = await capturingConsole(async () => {
      const conn = rt.handleFrame(s1, machineDaemonConnectFrame(PRINCIPAL));
      await entered.promise;
      if (loss === "closed") s1.readyState = 3;
      else { const s2 = new FakeSocket(); rt.accept(s2); await rt.handleFrame(s2, machineDaemonConnectFrame(PRINCIPAL)); }
      finish.resolve({ commands: cmds });
      await conn;
    });
    assert.deepEqual([calls.filter((c) => c.input.action === "retry").map((c) => c.input.controlId), logged.error.length, rt.isRouteReachable(PRINCIPAL), offline], [["stop-1", "stop-2", "stop-3"], 0, loss === "replaced", loss === "closed" ? [7] : []]);
  }
  const batchCalls = [];
  const batchPort = authorityPort({ commands: recordingCommands(batchCalls, (_n, i) => (i.action === "claim" ? { commands: cmds } : {})) });
  await assert.rejects(batchPort.deliverPendingOnce({ principal: PRINCIPAL, connectionEpoch: 7, capabilities: [] }, async (c) => { if (c.requestId === "stop-2") throw new Error("send failed"); }), /send failed/);
  assert.deepEqual(batchCalls.filter((c) => c.input.action === "retry").map((c) => c.input.controlId), ["stop-2", "stop-3"]);

  // HUB-7S: stale epoch closes connection without offline write; other rejections stay open & log error.
  const runReport = async (exec, disc) => {
    const rt = machineDaemonTransport(PRINCIPAL, { execute: exec, ...(disc ? { disconnected: disc } : {}) }, 7);
    const s = new FakeSocket(); rt.accept(s);
    await rt.handleFrame(s, machineDaemonConnectFrame(PRINCIPAL));
    const logged = await capturingConsole(() => rt.handleFrame(s, frame("machine_run_snapshot", { requestId: "r", runs: [] })));
    return { rt, s, logged };
  };
  const off = [];
  const stale = await runReport(async () => { throw new ControlError("machine_daemon_stale_epoch", 409, "Replaced"); }, async (_s, d) => off.push(d));
  assert.deepEqual([stale.logged.error.length, stale.s.sent.at(-1).failure.code, stale.s.closed, off, stale.rt.isRouteReachable(PRINCIPAL)], [0, "machine_daemon_stale_epoch", [MACHINE_DAEMON_ROUTE_CLOSE.replacedByConnect], [], false]);
  const other = await runReport(async () => { throw new ControlError("machine_daemon_not_registered", 409, "No"); });
  assert.deepEqual([other.logged.error.length, other.s.closed, other.rt.isRouteReachable(PRINCIPAL)], [1, [], true]);
});

test("heartbeat fast path, HUB-F2 fallback claim without deadlock, hibernation confirmOnline, and deliverable/wake contracts", async () => {
  // Heartbeat answers during connect catchup and slow authority work; unauthenticated/closed rejected; confirmOnline cached across hibernation.
  const started = Promise.withResolvers(); const release = Promise.withResolvers();
  const executed = [];
  const rt = machineDaemonTransport(PRINCIPAL, {
    async execute(_s, m) { executed.push(m.type); if (m.type === "machine_run_snapshot") { started.resolve(); await release.promise; } },
  });
  const unauth = new FakeSocket(); rt.accept(unauth);
  await rt.handleFrame(unauth, frame("ping", { requestId: "p0" }));
  assert.equal(unauth.sent.at(-1).type, "error");

  const s = new FakeSocket(); rt.accept(s);
  await rt.handleFrame(s, machineDaemonConnectFrame(PRINCIPAL));
  const snap = rt.handleFrame(s, frame("machine_run_snapshot", { runs: [] }));
  await started.promise;
  const ctrl = rt.handleFrame(s, frame("machine_command_admitted", { requestId: "a1" }));
  const ping = rt.handleFrame(s, frame("ping", { requestId: "p1" }));
  assert.deepEqual([s.sent.at(-1).type, s.sent.at(-1).requestId, executed], ["pong", "p1", ["machine_run_snapshot"]]);
  release.resolve();
  await Promise.all([snap, ctrl, ping]);
  assert.deepEqual(executed, ["machine_run_snapshot", "machine_command_admitted"]);

  // HUB-F2: textTaskAnswered fallback claim on same socket completes without blocking socket ordering.
  const applying = Promise.withResolvers(); const allow = Promise.withResolvers();
  const bg = []; let apps = 0; let claims = 0;
  let fbRt;
  const fbPort = authorityPort({
    commands: { async command() { return {}; } },
    keepAlive: (p) => bg.push(p),
    async textTaskAnswered() { apps += 1; applying.resolve(); await allow.promise; await fbRt.claimPending(PRINCIPAL); },
  });
  fbRt = machineDaemonTransport(PRINCIPAL, {
    execute: fbPort.execute.bind(fbPort),
    async claimPending(_s, deliver) { claims += 1; await deliver({ type: "machine_text_task", requestId: "fb" }); return 1; },
  });
  const fs = new FakeSocket(); fbRt.accept(fs);
  await fbRt.handleFrame(fs, JSON.stringify({ ...JSON.parse(machineDaemonConnectFrame(PRINCIPAL)), capabilities: ["machine_text_task_v1"] }));
  const rid = "channel-about:channel:0:1:summary:123e4567-e89b-12d3-a456-426614174000";
  const rep = frame("machine_text_task_result", { requestId: rid, result: { presetId: "codex", status: "failed", reason: "exit 1" } });
  const first = fbRt.handleFrame(fs, rep);
  await applying.promise;
  await first;
  await fbRt.handleFrame(fs, rep);
  allow.resolve();
  await Promise.all(bg);
  assert.deepEqual([apps, claims, fs.sent.slice(1).map((m) => m.type)], [1, 1, ["machine_text_task", "machine_command_completion_acked", "machine_command_completion_acked"]]);

  // confirmOnline throttles across hibernation.
  const confirmed = [];
  const awake = machineDaemonTransport(PRINCIPAL, { async confirmOnline(sess) { confirmed.push(sess.connectionEpoch); } });
  const ps = new FakeSocket(); awake.accept(ps);
  await awake.handleFrame(ps, machineDaemonConnectFrame(PRINCIPAL));
  await awake.handleFrame(ps, frame("ping", { requestId: "p1" }));
  await awake.handleFrame(ps, frame("ping", { requestId: "p2" }));
  const woken = machineDaemonTransport(PRINCIPAL, { async confirmOnline(sess) { confirmed.push(sess.connectionEpoch); } });
  assert.equal(woken.rehydrate(ps, awake.hibernationAttachment(ps)), true);
  await woken.handleFrame(ps, frame("ping", { requestId: "p3" }));
  assert.deepEqual(confirmed, [1]);

  // Deliverable, wake signals, reverse wake, fanout, and issue_batch wake/epoch/offline.
  assertDeliveredCountContract(machineDaemonDeliverable);
  assert.deepEqual([machineDaemonReachable({ owners: 0 }), machineDaemonReachable({ owners: 1 }), shouldPersistMachineDaemonOfflineAfterEvict(MACHINE_DAEMON_ROUTE_CLOSE.failedDeliver, 0), shouldPersistMachineDaemonOfflineAfterEvict(MACHINE_DAEMON_ROUTE_CLOSE.replacedByConnect, 0)], [false, true, true, false]);

  let now = 1_000;
  const sig = new MachineDaemonWakeSignals(() => now, 30, 2);
  sig.wake("u1", "m1", "h1");
  assert.deepEqual([await sig.wait("u1", "m1", "h1", 20), await sig.wait("u1", "m1", "h1", 2)], [true, false]);
  const w1 = sig.wait("u1", "m1", "h1", 50); const w2 = sig.wait("u1", "m2", "h1", 5);
  sig.wake("u1", "m1", "h1");
  assert.deepEqual(await Promise.all([w1, w2]), [true, false]);
  sig.wake("u1", "m1", "h1"); sig.wake("u1", "m2", "h1"); sig.wake("u1", "m3", "h1");
  assert.equal(sig.snapshot().pending, 2);
  now += 31; sig.wake("u1", "m4", "h1");
  assert.equal(sig.snapshot().pending, 1);

  const issueIn = { action: "issue", ownerUserId: "u1", machineId: "m1", hostId: "h1" };
  const mkFetch = (reply) => { const reqs = []; return { reqs, fetcher: { async fetch(r) { reqs.push(r); return Response.json(reply); } } }; };
  const f1 = mkFetch({ matched: 1, delivered: 2, owners: 1, healed: false });
  assert.equal((await wakeCommittedPostgresMachineDaemonIssue(() => f1.fetcher, issueIn, {})).deliverable, true);
  assert.equal(f1.reqs[0].url, "https://relay-runtime/internal/product-control/machine-daemon-claim");
  assert.equal(await wakeCommittedPostgresMachineDaemonIssue(() => f1.fetcher, { ...issueIn, skipWake: true }, {}), undefined);
  const f2 = mkFetch({ matched: 1, delivered: 0, owners: 1, healed: false, epochMismatch: true });
  assert.equal((await deliverPreparedMachineDaemonCommands(f2.fetcher, { ownerUserId: "u1", machineId: "m1", hostId: "h1" }, { connectionEpoch: 7, commands: [] })).epochMismatch, true);
  const warnLog = await capturingConsole(() => wakeCommittedPostgresMachineDaemonIssue(() => ({ async fetch() { return new Response(null, { status: 503 }); } }), issueIn, {}));
  assert.equal(warnLog.warn.length, 1);
  assert.deepEqual(await wakeCommittedPostgresMachineDaemonIssue(() => ({ async fetch() { throw new Error("down"); } }), issueIn, {}), emptyMachineDaemonWakeResult());
  const fan = machineDaemonWakeFanOut([{ async fetch() { return Response.json({ matched: 0, delivered: 0, owners: 0 }); } }, { async fetch() { return Response.json({ matched: 1, delivered: 1, owners: 1, healed: true }); } }, { async fetch() { return new Response("down", { status: 503 }); } }]);
  assert.equal((await wakeCommittedPostgresMachineDaemonIssue(() => fan, issueIn, {})).healed, true);

  // machineDaemonCommand issue_batch: wakes once, unavailable keeps online, newer epoch keeps online, no-owner marks offline.
  const mkBatchDb = (epochFn = () => 1) => {
    const updates = []; const locks = [];
    const rows = [1, 2].map((i) => ({ command_id: `c-${i}`, owner_user_id: "u1", machine_id: "m1", hostname: "h1", command_type: "spawn", status: "pending", result_json: null, created_at: new Date(), payload_json: { type: "machine_spawn_agent", requestId: `c-${i}`, spaceId: "s1", runId: `r-${i}`, instanceId: `i-${i}`, executionKey: `e-${i}`, channelId: "ch1" } }));
    const database = sessionAuthorityDatabase(async (q) => {
      if (q.name === "machine_control_daemon_update_v3") updates.push(q);
      if (q.name.startsWith("machine_control_daemon_lock_")) locks.push(q);
      if (q.name.startsWith("machine_control_daemon_lock_") || q.name === "machine_control_daemon_update_v3") return [{ daemon_id: "d", owner_user_id: "u1", owner_email: "o@t", machine_id: "m1", hostname: "h1", status: "online", capabilities_json: [], metadata_json: {}, connection_epoch: q.name.startsWith("machine_control_daemon_lock_") ? epochFn() : 1, version: 2, created_at: new Date(), updated_at: new Date() }];
      if (q.name === "machine_control_issue_batch_channels_v3") return [{ channel_id: "ch1", archived_at: null }];
      if (q.name === "machine_control_issue_batch_v2") return rows.map((r) => ({ command_id: r.command_id }));
      if (q.name === "machine_control_issue_batch_read_v1") return rows;
      if (q.name === "machine_control_run_routes_batch_v2") return rows.map((r) => ({ run_id: r.payload_json.runId }));
      return [];
    });
    const body = { commandId: "b1", action: "issue_batch", ownerUserId: "u1", ownerEmail: "o@t", machineId: "m1", hostId: "h1", daemonId: "d", payload: {}, metadata: {}, capabilities: [], principal: { kind: "user", id: "u1" }, commands: rows.map((r) => ({ controlId: r.command_id, commandType: "spawn", payload: r.payload_json })) };
    return { database, updates, locks, body };
  };
  const bEnv = { RELAY_POSTGRES: { connectionString: "postgres://unused" }, RELAY_POSTGRES_SHARD_ID: "s1" };
  const b1 = mkBatchDb();
  assert.equal((await machineDaemonCommand(bEnv, b1.body, { database: b1.database, wake: async () => ({ matched: 0, delivered: 0, owners: 0, healed: false, deliverable: false, unavailable: true }) })).daemon.status, "online");
  let ep = 0; const b2 = mkBatchDb(() => (++ep === 1 ? 1 : 2));
  assert.equal((await machineDaemonCommand(bEnv, b2.body, { database: b2.database, wake: async () => ({ matched: 0, delivered: 0, owners: 0, healed: false, deliverable: false }) })).daemon.status, "online");
  const b3 = mkBatchDb();
  assert.equal((await machineDaemonCommand(bEnv, b3.body, { database: b3.database, wake: async () => ({ matched: 0, delivered: 0, owners: 0, healed: false, deliverable: false }) })).daemon.status, "offline");
  assert.equal(b3.updates[0].values[3], "offline");
});

test("daemon credential failure reasons/expiry, HTTP revocation outage, and registry causality diagnostics", async (t) => {
  const secretEnv = { BETTER_AUTH_SECRET: "PRIVATE_signing_key" };
  const privPrin = { ownerUserId: "PRIVATE_owner", ownerEmail: "PRIVATE@example.test", machineId: "PRIVATE_machine" };
  const mkCred = ({ key = secretEnv.BETTER_AUTH_SECRET, claims = privPrin, issuer = "xmatrix-hub-machine-control", audience = "xmatrix-machine-daemon", expiration = "30m", notBefore = 0, alg = "HS256" } = {}) =>
    new SignJWT({ xmatrixMachineDaemon: claims }).setProtectedHeader({ alg, typ: "JWT" }).setIssuer(issuer).setAudience(audience).setExpirationTime(expiration).setNotBefore(notBefore).sign(new TextEncoder().encode(`xmatrix-machine-daemon\0${key}`));

  const envelopes = captureErrorReports(t);
  const sockets = new RuntimeSocketState("test", (_id, message, failure) => ({ message, failure }), () => {});
  const credCases = [
    ["expired", await mkCred({ expiration: Math.floor(Date.now() / 1000) - 5400 })],
    ["not_yet_valid", await mkCred({ notBefore: "1h" })],
    ["signature_invalid", await mkCred({ key: "PRIVATE_other" })],
    ["claims_invalid", await mkCred({ audience: "PRIVATE_aud" })],
    ["algorithm_rejected", await mkCred({ alg: "HS384" })],
    ["malformed", "PRIVATE_not_jwt"],
    ["principal_missing", await mkCred({ claims: null })],
    ["principal_incomplete", await mkCred({ claims: { ownerUserId: privPrin.ownerUserId } })],
    ["signing_unconfigured", await mkCred(), {}],
  ];
  for (const [reason, token, e = secretEnv] of credCases) {
    const out = [];
    await sockets.answerOperation({ send: (r) => out.push(JSON.parse(r)) }, "ref", "Credential refresh failed", () => verifyMachineDaemonCredential(token, e));
    await sendErrorReports();
    const ev = exceptionEvents(envelopes).at(-1);
    assert.deepEqual([out[0].failure.code, ev.extra.machine_credential_reason, ev.fingerprint], ["runtime.session_failed", reason, ["machine-daemon-credential", reason]]);
    assert.ok(sentryEventMetadata({ tags: [{ key: "operation", value: ev.tags.operation }], context: ev.extra }).includes(`Machine credential reason: ${reason}`));
    if (reason === "expired") assert.ok(Number(ev.extra.machine_credential_expired_for_s) >= 5400);
    assert.doesNotMatch(JSON.stringify(ev), /PRIVATE|eyJ/u);
  }
  assert.equal((await verifyMachineDaemonCredential(await signMachineDaemonCredential(secretEnv, privPrin), secretEnv)).machineId, privPrin.machineId);

  // HTTP daemon report: revocation outage returns 503 retryable, revoked returns 401, active reaches 400 validation.
  const app = new Hono();
  registerMachineExecutionRoutes(app);
  const httpEnv = { ...secretEnv, AUTH_AUTHORITY: "postgres", RELAY_POSTGRES_SHARD_ID: "dc", RELAY_POSTGRES: { connectionString: "postgres://fixture" } };
  const validTok = await signMachineDaemonCredential(secretEnv, privPrin);
  let outage = true; let revoked = true;
  t.mock.method(Pool.prototype, "connect", async () => {
    if (outage) throw new DatabaseCircuitOpenError("dc", 4200);
    return { query: async () => ({ rows: [{ revoked }] }), release() {} };
  });
  const post = (tok) => app.request(HUB_ROUTES.daemon_execution_report, { method: "POST", headers: { authorization: `Bearer ${tok}` }, body: "{}" }, httpEnv);
  assert.equal((await post(await mkCred({ expiration: 1 }))).status, 401);
  const s503 = await post(validTok);
  assert.deepEqual([s503.status, s503.headers.get("retry-after"), (await s503.json()).code], [503, "5", "auth_verification_unavailable"]);
  outage = false; assert.equal((await post(validTok)).status, 401);
  revoked = false; assert.equal((await post(validTok)).status, 400);

  // Registry causality rejections (HUB-AX) & accepted causal/legacy reports + spawn evidence match.
  assert.deepEqual([
    machineSpawnRegistryEvidenceMatches({ type: "machine_spawn_result", ok: true, registryConnectionEpoch: 7, registrySequence: 1 }, 7),
    machineSpawnRegistryEvidenceMatches({ type: "machine_spawn_result", ok: true, registryConnectionEpoch: 8, registrySequence: 1 }, 7),
    machineSpawnRegistryEvidenceMatches({ type: "machine_spawn_result", ok: true }, 7),
  ], [true, false, true]);

  const calls = [];
  const port = authorityPort({ commands: recordingCommands(calls) });
  const regSess = { principal: { ownerUserId: "PRIVATE_o", machineId: "PRIVATE_m" }, connectionEpoch: 7, capabilities: ["machine_run_snapshot_causal_v1"], clientVersion: "1.12.3-beta.1" };
  const snap = { type: "machine_run_snapshot", snapshotComplete: true, registryConnectionEpoch: 7, registrySequence: 2, capturedAt: new Date().toISOString(), runs: [] };
  for (const [reason, report, ov] of [
    ["epoch_missing", { ...snap, registryConnectionEpoch: undefined }],
    ["epoch_invalid", { ...snap, registryConnectionEpoch: "PRIVATE_e" }],
    ["snapshot_epoch_stale", { ...snap, registryConnectionEpoch: 6 }],
    ["epoch_future", { ...snap, registryConnectionEpoch: 8, snapshotComplete: false }],
    ["sequence_missing", { ...snap, registrySequence: undefined, snapshotComplete: undefined }],
    ["sequence_invalid", { ...snap, registrySequence: "PRIVATE_s" }],
    ["epoch_future", { type: "machine_spawn_result", ok: true, requestId: "PRIVATE_r", registryConnectionEpoch: 8, registrySequence: 1 }],
    ["epoch_invalid", { ...snap, registryConnectionEpoch: 0 }, { capabilities: [], clientVersion: "PRIVATE_c" }],
  ]) {
    await sockets.answerOperation({ send() {} }, "rep", "Failed", () => port.execute({ ...regSess, ...ov }, report));
    await sendErrorReports();
    const ev = exceptionEvents(envelopes).at(-1);
    assert.equal(ev.extra.machine_registry_reason, reason);
    assert.doesNotMatch(JSON.stringify(ev), /PRIVATE/u);
  }
  assert.equal(calls.length, 0);
  await port.execute(regSess, snap);
  await port.execute(regSess, { type: "machine_spawn_result", ok: true, requestId: "sp", registryConnectionEpoch: 6, registrySequence: 1 });
  await port.execute({ ...regSess, capabilities: [] }, { type: "machine_run_snapshot", runs: [] });
  assert.equal(calls.length, 3);
});
