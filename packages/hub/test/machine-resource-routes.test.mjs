import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import test from "node:test";
import { Hono } from "hono";
import { decodeJwt, SignJWT } from "jose";
import { adoptLegacyMachineIds, RuntimeControlError } from "@xmatrix/db";
import { HUB_ROUTES, stableMachineDaemonId } from "@xmatrix/protocol";
import { signAgentRunToken, verifyAuthToken } from "../src/auth.ts";
import {
  machineDaemonCommandPrincipal,
  signMachineDaemonCredential,
  verifyMachineDaemonCredential,
} from "../src/connections/machine-daemon/auth.ts";
import { diagnosticsAccountId } from "../src/diagnostics-consent.ts";
import { registerMachineNameRoutes } from "../src/index-routes-machine-name.ts";
import {
  maintainMachineResourceHistoryOnSchedule,
  registerMachineResourceRoutes,
} from "../src/index-routes-machine-resources.ts";
import { registerMachineRetirementRoutes } from "../src/index-routes-machine-retirement.ts";
import { agentRunHttpRouteAllowed } from "../src/index-shared.ts";
import { LIVE_RUN_ROUTED_FIELDS, liveRunIsAdmitted } from "../src/live-run-admission.ts";
import { executionReportCommand } from "../src/machine-execution-report-command.ts";
import { machineHostnameObservation } from "../src/machine-hostname-observation.ts";
import {
  machineRunFailureNoticeCommand,
  machineStopCauseText,
  machineStopResultNoticeCommand,
  repositoryBaselineNoticeCommand,
  signedOutStartNoticeCommand,
  startupFallbackNoticeCommand,
} from "../src/machine-run-failure-notice.ts";
import {
  humanizeMachineRunFailureDetail,
  machineRunStartupFailureDetail,
} from "../src/machine-run-failure.ts";
import { answerStartupFailure, machineRunLifecycleReport } from "../src/machine-run-lifecycle-report.ts";
import { finalizeMachineRunTerminalReportsWith } from "../src/machine-run-terminal-finalizer.ts";
import { machineDaemonCommand } from "../src/machines.ts";
import { sessionAuthorityDatabase } from "./support/postgres-database.mjs";

const ENV = { RELAY_POSTGRES: { connectionString: "postgres://unused" }, RELAY_POSTGRES_SHARD_ID: "shard" };
const NOW = Date.parse("2026-10-07T12:30:00Z");
const mockDb = (rows = {}, queries = []) => ({
  cacheMode: "disabled",
  openSession() { return this; },
  async close() {},
  transaction: async (_c, cb) => cb({ query: async (q) => (queries.push(q), rows[q.name] ?? []) }),
});

test("machine resource history, scheduled maintenance, diagnostics consent, and Run turn timing routes", async () => {
  const mkResRoute = (user, rows) => {
    const app = new Hono(); const queries = [];
    registerMachineResourceRoutes(app, { now: () => NOW, database: mockDb(rows, queries), authenticate: async () => user });
    return { queries, req: (q = "") => app.request(`/api/machines/machine%3Aa/resource-history${q}`, {}, ENV) };
  };
  const ok = mkResRoute({ id: "owner" }, {
    machine_resource_history_minutes_v2: [{ machine_found: true, at: "2026-10-07T12:20:00Z", cpu: 42.04, load: null, memory: 61.25, disk: 40 }],
  });
  const r1h = await ok.req("?range=1h");
  assert.deepEqual([r1h.status, r1h.headers.get("cache-control"), (await r1h.json()).points[0].memoryPercent], [200, "private, no-store", 61.3]);
  const r30d = mkResRoute({ id: "owner" }, { machine_resource_history_hours_v2: [{ machine_found: true, at: null }] });
  assert.equal((await (await r30d.req("?range=30d")).json()).resolution, "hour");
  assert.equal((await mkResRoute({ id: "owner", agentRun: { ownerUserId: "owner" } }, {}).req()).status, 403);
  assert.equal((await mkResRoute({ id: "stranger" }, {}).req("?range=24h")).status, 404);
  assert.equal((await mkResRoute({ id: "owner" }, { machine_resource_history_hours_v2: [{ machine_found: true, at: null }] }).req("?range=1y")).status, 400);

  // Hourly scheduled maintenance runs only at minute 07.
  const mQ = [];
  await maintainMachineResourceHistoryOnSchedule(ENV, Date.parse("2026-10-07T12:06:00Z"), mockDb({}, mQ));
  assert.equal(mQ.length, 0);
  await maintainMachineResourceHistoryOnSchedule(ENV, Date.parse("2026-10-07T12:07:00Z"), mockDb({}, mQ));
  assert.deepEqual(mQ.map((q) => q.name), ["machine_resource_history_rollup_v2", "machine_resource_history_prune_samples_v2", "machine_resource_history_prune_hours_v2", "machine_turn_timing_prune_v1"]);

  // Run diagnostics consent & turn timing route.
  const run = { ownerUserId: "owner", agentId: "a", agentName: "grok", runId: "r", executionKey: "k", instanceId: "i", spaceId: "s", channelId: "c", machineId: "m", hostId: "h", permissions: [] };
  const allow = (m, p) => agentRunHttpRouteAllowed(new Request(`https://hub.test${p}`, { method: m }), run);
  assert.deepEqual([allow("GET", HUB_ROUTES.me_diagnostics), allow("PUT", HUB_ROUTES.me_diagnostics), allow("POST", HUB_ROUTES.agent_run_turn_timing), allow("GET", HUB_ROUTES.agent_run_turn_timing)], [true, false, true, false]);
  assert.deepEqual([diagnosticsAccountId({ id: "agent-run:r", agentRun: { ownerUserId: "owner" } }), diagnosticsAccountId({ id: "owner" })], ["owner", "owner"]);

  const reportTiming = (user, body, reg = { ownerUserId: "owner", machineId: "machine:a", harness: "claude" }) => {
    const app = new Hono(); const queries = [];
    registerMachineResourceRoutes(app, { now: () => NOW, database: mockDb({ machine_turn_timing_record_v1: [{ recorded: 1 }] }, queries), authenticate: async () => user, registration: async () => reg });
    return { queries, res: app.request("/api/agent-runs/turn-timing", { method: "POST", body: typeof body === "string" ? body : JSON.stringify(body) }, ENV) };
  };
  const timing = { startedAtMillis: NOW - 60_000, turnMs: 40_000, firstOutputMs: 1_800, toolMs: 9_000, modelRequests: 7, outputTokens: 3_100, model: "model-a", effort: "high" };
  const rec = reportTiming({ id: "owner", agentRun: { ownerUserId: "owner", channelId: "c", runId: "c:1#1", machineId: "claimed" } }, { ...timing, machineId: "other", harness: "codex" });
  assert.equal((await rec.res).status, 200);
  assert.deepEqual(rec.queries[0].values.slice(0, 3), ["owner", "machine:a", "claude"]);
  assert.equal((await reportTiming({ id: "owner" }, timing).res).status, 403);
  assert.equal((await reportTiming({ id: "owner", agentRun: run }, timing, null).res).status, 404);
  for (const bad of [{ ...timing, turnMs: -1 }, { ...timing, startedAtMillis: NOW - 86_400_001 }, { ...timing, startedAtMillis: NOW + 300_000 }, "{"]) {
    assert.equal((await reportTiming({ id: "owner", agentRun: run }, bad).res).status, 400);
  }
});

test("machine name, adoption, retirement routes, hostname observation, and hostname-free credentials", async () => {
  const derived = `machine:${"b".repeat(64)}`;
  const mkName = (user, rows) => {
    const app = new Hono(); const queries = [];
    registerMachineNameRoutes(app, { authenticate: async () => user, database: mockDb(rows, queries) });
    return { queries, req: (body, method = "PUT", id = "machine%3Aa") => app.request(`/api/machines/${id}/name`, { method, headers: { "content-type": "application/json" }, body }, ENV) };
  };
  const owner = mkName({ id: "owner" }, { machine_name_set_v1: [{ name: "Studio" }], machine_rename_v1: [{ name: "Studio" }] });
  assert.deepEqual([await (await owner.req(JSON.stringify({ name: " Studio " }), "POST", encodeURIComponent(derived))).json(), await (await owner.req(undefined, "GET", encodeURIComponent(derived))).json()], [{ machineId: derived, name: "Studio" }, { machineId: derived, name: null }]);
  assert.equal((await owner.req(JSON.stringify({ name: "Studio" }), "POST")).status, 400);
  assert.equal((await owner.req(JSON.stringify({ name: " Studio " }))).status, 200);
  assert.equal((await mkName({ id: "owner" }, { machine_rename_taken_v1: [{ machine_id: "m2" }] }).req(JSON.stringify({ name: "Laptop" }))).status, 409);
  assert.equal((await mkName({ id: "owner", agentRun: { runId: "r" } }).req(JSON.stringify({ name: "S" }))).status, 403);

  const legacy = "machine:11111111-1111-4111-8111-111111111111";
  assert.deepEqual(await adoptLegacyMachineIds(mockDb(), { requestId: "a", ownerUserId: "owner", machineId: derived, legacyMachineIds: [legacy], daemonId: stableMachineDaemonId }), { machineId: derived, adopted: [], reused: [] });
  await assert.rejects(adoptLegacyMachineIds(mockDb(), { requestId: "a", ownerUserId: "owner", machineId: legacy, legacyMachineIds: [legacy], daemonId: stableMachineDaemonId }), { code: "invalid_machine_identity", status: 400 });
  await assert.rejects(machineDaemonCommand({ ...ENV, MACHINE_NAME_REQUIRED: "true" }, { action: "enroll", commandId: "e", ownerUserId: "owner", ownerEmail: "o@t", machineId: derived, hostId: "h", principal: { kind: "user", id: "owner" }, payload: {}, requireMachineName: false }, { database: mockDb() }), { status: 409, code: "machine_name_required" });

  // Retirement & rejoin routes.
  const mkRetire = (user, rows = {}, wake = async () => 2) => {
    const app = new Hono(); const woken = [];
    registerMachineRetirementRoutes(app, { authenticate: async () => user, database: mockDb(rows), wakeRegistrationChannels: async (_e, _d, s) => { woken.push(s); return wake(); } });
    return { woken, req: (m, p) => app.request(p, { method: m }, ENV) };
  };
  const ret = mkRetire({ id: "owner" }, { machine_retire_v1: [{ retired_at: new Date("2026-10-02T07:00:00.000Z") }], machine_rejoin_v1: [{ machine_id: "machine:a" }] });
  assert.equal((await (await ret.req("DELETE", "/api/machines/machine%3Aa")).json()).stoppingChannels, 2);
  assert.deepEqual(ret.woken, [{ ownerUserId: "owner", machineId: "machine:a" }]);
  assert.equal((await (await ret.req("POST", "/api/machines/machine%3Aa/rejoin")).json()).rejoined, true);
  assert.equal((await mkRetire({ id: "intruder" }).req("DELETE", "/api/machines/machine%3Aa")).status, 404);
  assert.equal((await mkRetire({ id: "owner", agentRun: { runId: "r" } }).req("DELETE", "/api/machines/machine%3Aa")).status, 403);
  assert.equal((await mkRetire({ id: "owner" }, { machine_retire_v1: [{ retired_at: new Date() }] }, async () => { throw new Error("unwoken"); }).req("DELETE", "/api/machines/machine%3Aa")).status, 500);

  // Hostname observation & hostname-free credentials.
  assert.deepEqual(machineHostnameObservation({ hostname: " Current " }), { hostname: "Current", hostId: "Current", hostName: "Current" });
  assert.deepEqual(machineHostnameObservation({ hostId: "old", hostName: null }), { hostname: "old", hostId: "old", hostName: "old" });
  for (const bad of [null, "", "\u0000x", "a".repeat(161)]) assert.throws(() => machineHostnameObservation({ hostname: bad }), /bounded observation/);

  const authEnv = { BETTER_AUTH_SECRET: "test-secret" };
  const mPrin = { ownerUserId: "owner", ownerEmail: "o@t", machineId: "machine:one", hostId: "old-host" };
  const mTok = await signMachineDaemonCredential(authEnv, mPrin);
  assert.deepEqual(decodeJwt(mTok).xmatrixMachineDaemon, { ownerUserId: "owner", ownerEmail: "o@t", machineId: "machine:one" });
  assert.equal(machineDaemonCommandPrincipal(await verifyMachineDaemonCredential(mTok, authEnv)).id, "machine-daemon:owner:machine:one");
  const legTok = await new SignJWT({ xmatrixMachineDaemon: mPrin }).setProtectedHeader({ alg: "HS256", typ: "JWT" }).setIssuer("xmatrix-hub-machine-control").setAudience("xmatrix-machine-daemon").setIssuedAt().setExpirationTime("30m").sign(new TextEncoder().encode(`xmatrix-machine-daemon\0${authEnv.BETTER_AUTH_SECRET}`));
  assert.equal((await verifyMachineDaemonCredential(legTok, authEnv)).machineId, "machine:one");

  const rTok = await signAgentRunToken(authEnv, { id: "owner", email: "o@t" }, { agentId: "i1", agentName: "codex", runId: "r1", executionKey: "e1", instanceId: "i1", spaceId: "s1", channelId: "c1", machineId: "m1", hostId: "old", permissions: [] });
  assert.equal(Object.hasOwn(decodeJwt(rTok).xmatrixAgentRun, "hostId"), false);
  assert.equal((await verifyAuthToken(rTok, authEnv)).agentRun.hostId, "");
  const snap = { agentId: "i", channelId: "c", executionKey: "e", status: "running", machineId: "m1", hostId: "old" };
  assert.deepEqual([liveRunIsAdmitted(snap, { ...snap, hostId: "new" }, LIVE_RUN_ROUTED_FIELDS), liveRunIsAdmitted(snap, { ...snap, machineId: "m2" }, LIVE_RUN_ROUTED_FIELDS)], [true, false]);
});

test("execution reports, run failure humanize/notices, and terminal report finalizer", async () => {
  // Execution report command authority stripping & PG receipt/superseded outcomes.
  const prin = { ownerUserId: "owner", machineId: "machine", hostId: "host" };
  const t = Date.now();
  const body = { schemaVersion: 1, requestId: randomUUID(), scope: { hubOrigin: "https://hub.test", channelId: "channel", runId: "run", instanceId: "instance", agentId: "agent", executionFingerprint: createHash("sha256").update("execution-key").digest("hex") }, report: { executionId: randomUUID(), revision: 2, sourceCount: 1, sources: [{ channelId: "channel", messageId: "src", sequence: 1, entityVersion: 1, bodyHash: "a".repeat(64) }], state: "completed", startedAtMillis: t, updatedAtMillis: t, finishedAtMillis: t } };
  assert.equal(executionReportCommand(prin, body).eventType, "machine_execution_report");
  assert.equal(executionReportCommand(prin, { ...body, principal: "forged" }), null);

  const mkExecDb = (ownerRows, priorRows = []) => sessionAuthorityDatabase(async (q) => {
    if (q.name === "channel_space_directory_resolve_v2") return [{ channel_id: "channel", space_id: "space", shard_id: "s1", placement_epoch: 1, entity_version: 1 }];
    if (q.name === "space_placement_resolve_v1") return [{ space_id: "space", shard_id: "s1", placement_epoch: 1, state: "active", target_shard_id: null, plan_class: "single" }];
    if (q.name === "runtime_execution_report_owner_v5") return ownerRows;
    if (["runtime_message_execution_prior_v3", "runtime_execution_report_receipt_v1"].includes(q.name)) return priorRows;
    if (q.name === "runtime_message_execution_upsert_v5") return [];
    throw new Error(`unexpected ${q.name}`);
  });
  const okRow = [{ run_id: "run", instance_id: "instance", execution_key: "execution-key", channel_instance_id: 1 }];
  assert.equal((await machineRunLifecycleReport({}, executionReportCommand(prin, body), { database: mkExecDb(okRow) })).status, "source_unavailable");
  assert.equal((await machineRunLifecycleReport({}, executionReportCommand(prin, { ...body, requestId: randomUUID() }), { database: mkExecDb([]) })).reason, "run_binding_unavailable");
  assert.equal((await machineRunLifecycleReport({}, executionReportCommand(prin, { ...body, requestId: randomUUID() }), { database: mkExecDb(okRow, [{ run_id: "run", execution_id: body.report.executionId, binding_digest: "o", report_digest: "o", revision: 5, state: "completed" }]) })).status, "superseded");

  // Humanize, startup failure detection, and run failure/stop/baseline/signed-out notices.
  assert.equal(humanizeMachineRunFailureDetail("daemon_relay_v2_overlay_root_invalid").code, "startup_failed");
  assert.equal(humanizeMachineRunFailureDetail("Machine Daemon control connection is offline").code, "machine_unavailable");
  assert.equal(humanizeMachineRunFailureDetail("Codex WebSocket transport: message too large (20184530 bytes; limit 16777216 bytes)").code, "startup_failed");
  assert.match(machineRunStartupFailureDetail("machine_run_exited", { statusPhase: "relay_registered", status: "process no longer exists", runStatusDetail: "antigravity", completed: false }).detail, /gone before it was ready/u);
  assert.equal(machineRunStartupFailureDetail("machine_run_exited", { statusPhase: "runtime_ready", status: "exit code: 1" }), undefined);

  const nb = { runId: "run-1", channelId: "c1", agentName: "grok", ownerUserId: "owner", ownerEmail: "o@t", machineId: "machine:a", hostId: "cursor" };
  const baseLine = { baseRef: "origin/main", baseOid: "a".repeat(40), noticeKey: "b".repeat(64), relationship: "diverged", remote: { baseRef: "origin/trunk", baseOid: "c".repeat(40), confirmedAt: "2026-10-08T10:00:00Z" } };
  assert.deepEqual(await repositoryBaselineNoticeCommand({ ...nb, runId: "run-2", baseline: baseLine }), await repositoryBaselineNoticeCommand({ ...nb, baseline: baseLine }));

  const failN = await machineRunFailureNoticeCommand({ ...nb, machineName: "Build Box", harness: "grok", detail: "repo pool lease unavailable (base_ref_unresolved: could not resolve) /private/SECRET" });
  assert.match(failN.body, /^Couldn't start @grok on Build Box\./u);
  assert.deepEqual([failN.residual.appMetadata.failureCode, failN.residual.appMetadata.harness, failN.body.includes("cursor"), JSON.stringify(failN).includes("SECRET")], ["repository_base_unresolved", "grok", false, false]);
  const stopErr = await machineStopResultNoticeCommand({ ...nb, controlKey: "k", ok: false, detail: "process tree still alive after SIGKILL: /home/a/.config/r.pid token=SECRET", cause: { code: "instance_deleted", ownerName: "Ada" } });
  assert.match(stopErr.body, /Ada deleted this Instance.*\[local path\] token=\[REDACTED\]/su);
  assert.equal(machineStopCauseText({ code: "registration_membership" }), "This Agent's owner is no longer a member of this Space, so it can't run here.");
  assert.equal(machineStopCauseText({ code: "unknown_x" }), undefined);
  assert.match((await machineStopResultNoticeCommand({ ...nb, controlKey: "c", ok: true, startupFailed: true })).body, /^Startup failed for @grok\./u);
  assert.equal((await startupFallbackNoticeCommand({ ...nb, agentName: "claude" })).body, "@claude is taking this request instead.");

  const soInfo = { harness: "codex", program: "Codex", machineId: "machine:a", machineName: "Box" };
  assert.equal((await signedOutStartNoticeCommand({ ...nb, agentName: "codex", machineName: "Box", signedOut: soInfo, sourceMessageId: "m1", sourceMention: "@codex" })).residual.appMetadata.kind, "xmatrix.harness-signed-out.v1");
  const ansCalls = [];
  await answerStartupFailure({}, { ...nb, harness: "codex", machineName: "Box", sourceMessageId: "m1", sourceMention: "@auto", signedOut: true }, { detail: "Not logged in", phase: "runtime_starting" }, "o@t", {
    failed: async () => ansCalls.push("failed"),
    startupFallback: async () => { ansCalls.push("fallback"); return { agentName: "grok" }; },
    handedOn: async () => ansCalls.push("handed"),
    signedOutStart: async (_e, i) => ansCalls.push(`sign-in:${i.sourceMention}`),
  });
  assert.deepEqual(ansCalls, ["fallback", "handed", "sign-in:undefined"]);

  // #2050: harness_session_in_use deduplicates across Runs of the same Instance.
  const inUse = { ...nb, agentName: "codex", phase: "wrapper_startup_failed", detail: "harness_session_in_use: Codex conversation x is still open in Codex process 4242" };
  assert.deepEqual(await machineRunFailureNoticeCommand({ ...inUse, runId: "i1#8" }), await machineRunFailureNoticeCommand({ ...inUse, runId: "i1#7" }));

  // Terminal report finalizer: commits + terminates, isolates failures, validates list, settles permanent 4xx vs defers transient 5xx/409.
  const mkRep = (runId) => ({ runId, eventType: "machine_stop_result", ownerUserId: "o", ownerEmail: "o@t", machineId: "m", hostId: "h", channelId: "c", connectionEpoch: 7, requestId: `r-${runId}`, payload: { runId, executionKey: `e-${runId}` }, attempts: 1, leaseOwner: "w" });
  const settlements = []; const events = [];
  const runFin = (claimed, commitLifecycle) => finalizeMachineRunTerminalReportsWith(
    { pruneFinalized: async () => 0, claim: async () => claimed, settle: async (i) => settlements.push({ runId: i.report.runId, finalized: i.finalized, errorCode: i.errorCode }) },
    { commitLifecycle, terminateInstance: async (id) => events.push(id) },
    "c1",
  );
  assert.equal(await runFin([mkRep("ok"), mkRep("bad-list"), mkRep("perm"), mkRep("trans")], async (r) => {
    if (r.runId === "ok") return { terminalInstanceIds: ["inst-1"] };
    if (r.runId === "bad-list") return { terminalInstanceIds: ["valid", null] };
    if (r.runId === "perm") throw new RuntimeControlError("not_found", 404, "Machine lifecycle Run is not owned by this principal");
    throw new RuntimeControlError("space_placement_unavailable", 503, "moving", true);
  }), 1);
  assert.deepEqual(events, ["inst-1"]);
  const byId = new Map(settlements.map((s) => [s.runId, s.finalized]));
  assert.deepEqual([byId.get("ok"), byId.get("bad-list"), byId.get("perm"), byId.get("trans")], [true, false, true, false]);
});
