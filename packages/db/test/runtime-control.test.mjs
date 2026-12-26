import assert from "node:assert/strict";
import test from "node:test";
import { parse } from "libpg-query";

import { REGISTRATION_PREPARATION_REJECTION_CODES, digestCanonicalCloneCborV1 } from "@xmatrix/protocol";
import {
  DatabaseCommitUnknownError,
  PostgresRegistrationLaunchRepository,
  REUSABLE_CHANNEL_INSTANCES_SQL,
  chunkCutoverBackfillBlocks,
  confirmChannelDocumentCutoverInTx,
  createAuthorityDatabase,
  parseReusableInstanceRow,
  pruneMachineTurnTimings,
  readHarnessReleaseTargets,
  recordMachineTurnTiming,
  selectReusableChannelInstance,
} from "../dist/index.js";
import { harnessTooOldOn } from "../dist/agent-registration-launch.js";
import { resumableChannelRun, runEndRestState } from "../dist/instance-rest-state.js";
import { watchPostgresLockWait } from "../dist/postgres-lock-wait.js";
import { createAuthorityDatabaseRouter } from "../dist/router.js";
import { readContinuationMachineConstraint, readContinuationSource } from "../dist/runtime-continuation-source.js";
import { PostgresRuntimeRepository } from "../dist/runtime-control.js";
import { RuntimeControlError } from "../dist/runtime-control-shared.js";
import { decodeInvocationPageCursor, encodeInvocationPageCursor } from "../dist/runtime-invocation-cursor.js";
import { invocationProgress, readInvocationProgress } from "../dist/runtime-invocation-progress.js";
import { PostgresMachineLifecycleRepository } from "../dist/runtime-lifecycle-control.js";
import { publicLaunchFailureCode, publicLaunchFailureMessage, publicRuntimeErrorCode } from "../dist/runtime-public-failure.js";
import { advanceReborn, prepareReborn } from "../dist/runtime-reborn.js";
import { assertControlError, makeRoutedDb } from "./unit-helpers.fixture.mjs";
import { activePlacementRow, placedChannel, recordingDatabase as database, routedEntityDirectory } from "./recording-database.fixture.mjs";
import { registeredRunRows } from "./registered-run.fixture.mjs";
import { originLostError, placedSingleReadRow, wireRecoveryDatabase } from "./wire-recovery.fixture.mjs";

const channel = { channel_id: "channel-1", space_id: "space-1", mode: "open", metadata_json: {}, version: 4 };
const placedDb = (routes = {}, opts) => makeRoutedDb(routes, (q) => placedChannel(q, opts) ?? []);
const hasCall = (db, name) => db.calls.some((c) => c.name === name);
const findCall = (db, name) => db.calls.find((c) => c.name === name);
const launchEnvelope = (o = {}) => [{ authorized: true, launches: [], outcomes: [], continuations: [], executions: [], targets: [], launch_choices: [], asks: [], stops: [], ...o }];
const connectedLaunch = () => ({
  launch_id: "launch-1", channel_id: "channel-1", trigger_id: "message-1", target_name: "Alpha", target_runtime: "node",
  target_metadata_json: {}, launch_kind: "agent_mention_spawn", run_id: "run-1", instance_id: "instance-1",
  state: "connected", attempt: 0, retryable: false,
  created_at: "2026-09-04T00:00:00.000Z", updated_at: "2026-09-04T00:00:01.000Z",
  connected_at: "2026-09-04T00:00:01.000Z", spawned_at: null,
});
const instanceTransitionDb = ({ status, runId, runStatus, at }) => makeRoutedDb({
  runtime_entity_space_legacy_v1: [{ space_id: "space-1" }],
  space_placement_resolve_v1: [activePlacementRow()],
  runtime_instance_transition_lock_v1: [{ owner_user_id: "user-1", version: 7, status, run_id: runId, run_status: runStatus, run_version: 9, run_metadata_json: {} }],
  runtime_control_head_advance_v1: [{ commit_sequence: 10 }],
  runtime_instance_route_source_v1: [{ entity_version: 8, route_version: 10, updated_at: at }],
  entity_space_route_placement_fence_v1: [{ shard_id: "shard-0", placement_epoch: 1 }],
});
const connectDb = (lockOverrides = {}, routeVersion = 2) => makeRoutedDb({
  runtime_instance_connect_channel_v1: [{ channel_id: "channel-1", owner_user_id: "user-1" }],
  entity_space_route_resolve_v1: [{ entity_kind: "instance", entity_id: "instance-1", space_id: "space-1", shard_id: "shard-0", placement_epoch: 1, entity_version: routeVersion, route_version: 8 }],
  space_placement_resolve_v1: [activePlacementRow()],
  runtime_instance_connect_lock_v2: [{ instance_status: "online", instance_version: 2, run_id: "run-1", channel_id: "channel-1", owner_user_id: "user-1", run_status: "running", run_version: 2, metadata_json: {}, launch_id: "launch-1", launch_state: "connected", ...lockOverrides }],
  runtime_control_head_advance_v1: [{ commit_sequence: 9 }],
  runtime_run_route_source_v1: [{ entity_version: routeVersion + 1, route_version: 9, updated_at: "2026-09-13T00:59:00.000Z" }],
  runtime_instance_route_source_v1: [{ entity_version: routeVersion + 1, route_version: 9, updated_at: "2026-09-13T00:59:00.000Z" }],
  entity_space_route_placement_fence_v1: [{ shard_id: "shard-0", placement_epoch: 1 }],
}, (q) => registeredRunRows(q) ?? []);
const lifecycleDb = (run, routes = {}) => placedDb({
  machine_lifecycle_channel_v3: [{ channel_id: "channel-1", space_id: "space-1" }],
  ...(run ? { machine_lifecycle_run_lock_v2: [{ run_id: "run-1", owner_user_id: "user-1", channel_id: "channel-1", ...run }] } : {}),
  ...routes,
}, { dedicated: true });
const machineReport = (commandId, eventType, payload, extra = {}) => ({
  commandId, ownerUserId: "user-1", machineId: "machine-1", hostId: "host-1", channelId: "channel-1",
  eventType, principal: { kind: "machine", ownerUserId: "user-1", machineId: "machine-1", hostId: "host-1" },
  payload, ...extra,
});
const spawnedPayload = { type: "machine_spawn_result", requestId: "spawn-1", runId: "run-1", channelId: "channel-1", executionKey: "execution-1", ok: true };
const assertLockFreeNoTx = (queries) => assert.ok(queries.every((s) => !/^(BEGIN|COMMIT)/u.test(s) && !/FOR UPDATE/u.test(s) && !/FROM data\.channels[\s\S]*?LIMIT 1\s+FOR (UPDATE|SHARE)/u.test(s)));

// --- Runtime Repository core ---

test("execution token admission, cached db refusal, router shard routing, instance/run transitions, and connect fences", async () => {
  const runRow = { run_id: "run-1", owner_user_id: "owner", channel_id: "channel-1", status: "running", version: 1, metadata_json: {}, created_at: "2026-09-20T00:00:00.000Z", updated_at: "2026-09-20T00:00:00.000Z" };
  const r = new PostgresRuntimeRepository(makeRoutedDb({ runtime_get_run_v1: [runRow] }));
  const inRun = { requestId: "token", runId: "run-1", actorUserId: "owner" };
  assert.equal((await r.getRun(inRun)).run.runId, "run-1");
  await assertControlError(() => r.getRun({ ...inRun, requireExecutionAccess: true }), { code: "registration_run_admission_missing" });
  assert.throws(() => new PostgresRuntimeRepository({ cacheMode: "cached" }), (e) => e instanceof RuntimeControlError && e.code === "cached_authority_forbidden");

  const shard0 = database(() => []), shard1 = makeRoutedDb({ runtime_get_run_v1: [{ ...runRow, run_id: "run-routed", owner_user_id: "user-1", version: 2 }] });
  const router = createAuthorityDatabaseRouter({
    directory: routedEntityDirectory({ entity_kind: "run", entity_id: "run-routed", space_id: "space-1", shard_id: "shard-1", placement_epoch: 7, entity_version: 2, route_version: 11 }),
    shards: { "shard-0": shard0, "shard-1": shard1 },
  });
  assert.equal((await new PostgresRuntimeRepository(router).getRun({ requestId: "r", runId: "run-routed", actorUserId: "user-1" })).run.runId, "run-routed");
  assert.deepEqual([hasCall(shard1, "runtime_get_run_v1"), hasCall(shard0, "runtime_get_run_v1")], [true, false]);

  // instance_transition confirmed stop, rebound conflict, delete-prepare, and run_transition trace expiry
  const stopIn = { commandId: "confirmed-stop", actorUserId: "user-1", at: "2026-09-20T12:00:00.000Z", kind: "instance_transition", instanceId: "instance-1", expectedVersion: 7, expectedRunId: "predecessor", status: "offline", terminal: true };
  const exact = instanceTransitionDb({ status: "online", runId: "predecessor", runStatus: "stopped", at: stopIn.at });
  await new PostgresRuntimeRepository(exact).mutate(stopIn);
  assert.ok(hasCall(exact, "runtime_instance_transition_v2") && !exact.calls.some((q) => q.name?.includes("delete_")));
  await assertControlError(() => new PostgresRuntimeRepository(instanceTransitionDb({ status: "online", runId: "successor", runStatus: "stopped", at: stopIn.at })).mutate(stopIn), { code: "conflict", message: /expected Run/u });
  for (const patch of [{ expectedRunId: 7 }, { terminal: undefined }]) {
    await assertControlError(() => new PostgresRuntimeRepository(instanceTransitionDb({ status: "online", runId: "predecessor", runStatus: "stopped", at: stopIn.at })).mutate({ ...stopIn, ...patch }), { code: "invalid_runtime_request" });
  }
  const delIn = { commandId: "delete-prepare", actorUserId: "user-1", at: "2026-10-03T15:34:00.000Z", kind: "instance_transition", instanceId: "instance-1", expectedVersion: 7, status: "online", deletePhase: "prepare", expectedRunId: "run-1", deleteControlId: "control-1" };
  const busy = instanceTransitionDb({ status: "busy", runId: "run-1", runStatus: "running", at: delIn.at });
  await new PostgresRuntimeRepository(busy).mutate(delIn);
  assert.ok(hasCall(busy, "runtime_instance_delete_prepare_v1"));
  await assertControlError(() => new PostgresRuntimeRepository(instanceTransitionDb({ status: "offline", runId: "run-1", runStatus: "running", at: delIn.at })).mutate(delIn), { code: "conflict", message: /delete fencing/u });

  const runDb = makeRoutedDb({
    entity_space_route_resolve_v1: [{ entity_kind: "run", entity_id: "run-1", space_id: "space-1", shard_id: "shard-0", placement_epoch: 1, entity_version: 1, route_version: 10 }],
    space_placement_resolve_v1: [activePlacementRow()],
    entity_space_route_placement_fence_v1: [{ shard_id: "shard-0", placement_epoch: 1 }],
    runtime_run_route_source_v1: [{ entity_version: 2, route_version: 11, updated_at: "2026-08-30T00:00:02.000Z" }],
    runtime_run_transition_lock_v1: [{ owner_user_id: "user-1", status: "running", version: 1, instance_id: "instance-1" }],
    runtime_control_head_advance_v1: [{ commit_sequence: 11 }],
  });
  assert.equal((await new PostgresRuntimeRepository(runDb).mutate({ commandId: "cmd-term", actorUserId: "user-1", at: "2026-08-30T00:00:02.000Z", kind: "run_transition", runId: "run-1", expectedVersion: 1, status: "completed", metadata: {} })).entityVersion, 2);
  assert.deepEqual(findCall(runDb, "runtime_trace_expire_instance_v1").values, ["instance-1", "2026-08-30T00:00:02.000Z"]);

  // instance_connect: stale version retry, 55P03 replay, atomic promotion, non-live rejections (HUB-HR/HS)
  const retryDb = connectDb();
  const retried = await new PostgresRuntimeRepository(retryDb).mutate({ commandId: "connect-retry", actorUserId: "user-1", at: "2026-09-13T00:59:00.000Z", kind: "instance_connect", instanceId: "instance-1", expectedVersion: 1 });
  assert.deepEqual([retried.entityVersion, retried.launchState, hasCall(retryDb, "runtime_instance_connect_online_v2")], [3, "connected", true]);

  const base = connectDb(); let attempts = 0;
  const flaky = { ...base, async transaction(ctx, cb) { if (ctx.operation === "runtime.instance_connect" && attempts++ === 0) return cb({ async query() { throw Object.assign(new Error("lock"), { code: "55P03" }); } }); return base.transaction(ctx, cb); } };
  assert.equal((await new PostgresRuntimeRepository(flaky).mutate({ commandId: "connect-55p03", actorUserId: "user-1", at: "2026-09-13T00:59:00.000Z", kind: "instance_connect", instanceId: "instance-1", expectedVersion: 1 })).launchState, "connected");
  assert.equal(attempts, 2);

  const promoDb = connectDb({ instance_status: "offline", instance_version: 1, run_status: "starting", run_version: 1, launch_state: "spawned" }, 1);
  assert.equal((await new PostgresRuntimeRepository(promoDb).mutate({ commandId: "connect-1", actorUserId: "user-1", at: "2026-09-04T00:00:00.000Z", kind: "instance_connect", instanceId: "instance-1" })).launchState, "connected");
  for (const n of ["runtime_instance_connect_online_v2", "runtime_instance_connect_run_v1", "runtime_instance_connect_reborn_v1", "runtime_instance_connect_launch_v1"]) assert.ok(hasCall(promoDb, n), n);
  assert.deepEqual(findCall(promoDb, "runtime_instance_connect_reborn_v1").values, ["run-1", "2026-09-04T00:00:00.000Z"]);

  for (const runStatus of ["stopping", "stopped", "failed", "cancelled"]) {
    for (const expectedVersion of [2, 1]) {
      await assertControlError(() => new PostgresRuntimeRepository(connectDb({ run_status: runStatus, run_version: 7 })).mutate({ commandId: `c-${runStatus}-${expectedVersion}`, actorUserId: "user-1", at: "2026-12-18T07:43:01.000Z", kind: "instance_connect", instanceId: "instance-1", expectedVersion }), { ErrorClass: RuntimeControlError, code: "agent_run_not_live", status: 409 });
    }
  }
  await assertControlError(() => new PostgresRuntimeRepository(connectDb({ instance_status: "deleted", run_version: 7 })).mutate({ commandId: "c-del", actorUserId: "user-1", at: "2026-12-18T07:43:01.000Z", kind: "instance_connect", instanceId: "instance-1", expectedVersion: 2 }), { ErrorClass: RuntimeControlError, code: "agent_instance_not_live", status: 409 });
});

test("Agent Launch first reply, archived reads, late evidence, read replay, presentation, and markRunResting (HUB-FD/FP/CE/G6)", async () => {
  const frDb = placedDb({ channel_capability_runtime_check_v3: [channel], runtime_agent_launch_first_reply_v1: [{ launch_age_ms: "1250" }] });
  assert.deepEqual(await new PostgresRuntimeRepository(frDb).recordAgentLaunchFirstReply({ requestId: "fr-1", channelId: "channel-1", runId: "run-1", actorUserId: "user-1", at: "2026-09-04T00:00:01.250Z" }), { recorded: true, launchAgeMs: 1250 });

  const launch = { ...connectedLaunch(), launch_id: "launch-archived", instance_id: "channel-1:2", run_metadata_json: { handoffSourceInstanceId: "channel-1:1" } };
  const source = { schemaVersion: 1, kind: "reborn", sourceMessageId: "message-1", sourceMessageVersion: 1, sourceMention: "@Alpha:2", sourceInstanceId: launch.instance_id, sourceRunId: launch.run_id, sourceName: "Alpha", sourceOrdinal: 2, targetInstanceId: launch.instance_id };
  const qDb = placedDb({ runtime_agent_launches_envelope_v3: launchEnvelope({ launches: [launch, { ...launch, launch_id: "other", run_metadata_json: { handoffSourceInstanceId: "another-channel:1" } }], continuations: [{ ...launch, run_id: "run-2", invocation_source_json: source, run_status: "running", run_metadata_json: { preferredRuntimeModel: "resumed" } }] }) });
  const page = await new PostgresRuntimeRepository(qDb).queryAgentLaunches({ requestId: "arch", channelId: "channel-1", sourceMessageIds: ["message-1"], actorUserId: "user-1" });
  assert.deepEqual([page.launches[0].launchId, page.launches.map((i) => i.handoffSourceInstanceId), page.continuations[0].targetModel], ["launch-archived", ["channel-1:1", undefined], "resumed"]);
  assert.doesNotMatch(findCall(qDb, "runtime_agent_launches_envelope_v3").text, /archived_at IS NULL/u);

  const connected = connectedLaunch(), spawnedAt = "2026-09-04T00:00:00.750Z";
  const lateDb = placedDb({ channel_capability_runtime_terminalize_v3: [channel], runtime_agent_launch_update_lock_v3: [connected], runtime_agent_launch_late_evidence_v1: [{ ...connected, spawned_at: spawnedAt }] });
  const lateVal = await new PostgresRuntimeRepository(lateDb).updateAgentLaunch({ requestId: "late", launchId: "launch-1", channelId: "channel-1", actorUserId: "user-1", state: "spawned", at: spawnedAt });
  assert.deepEqual([lateVal.launch.state, lateVal.launch.spawnedAt], ["connected", spawnedAt]);
  await assert.rejects(() => new PostgresRuntimeRepository(lateDb).updateAgentLaunch({ requestId: "c", launchId: "launch-1", channelId: "channel-1", actorUserId: "user-1", state: "prepared", at: "2026-09-04T00:00:02.000Z" }), (e) => e instanceof RuntimeControlError && e.code === "launch_transition_conflict" && e.reason === "connected_to_prepared");

  const routeRows = (t) => (t.includes("channel_space_directory")
    ? [{ channel_id: "channel-1", space_id: "space-1", shard_id: "shard-0", placement_epoch: 1, entity_version: 1 }]
    : t.includes("space_placement") && !t.includes("__xmatrix_fence_shard_id")
      ? [{ space_id: "space-1", shard_id: "shard-0", placement_epoch: 1, state: "active", target_shard_id: null, plan_class: "single" }] : undefined);
  const queryEnvelopeRows = (t) => routeRows(t) ?? (t.includes("WITH launch_input AS") ? placedSingleReadRow(launchEnvelope()[0]) : []);
  const lost = wireRecoveryDatabase("query", [undefined, undefined, originLostError()], {
    shardId: "shard-0", phaseForQuery: (t) => (t.includes("WITH launch_input AS") ? "query" : "other"), rowsForQuery: queryEnvelopeRows,
  });
  assert.deepEqual((await new PostgresRuntimeRepository(lost.database, "shard-0").queryAgentLaunches({ requestId: "r1", channelId: "channel-1", sourceMessageIds: ["message-1"], actorUserId: "user-1" })).launches, []);
  const lostQueries = lost.pools.flatMap((p) => p.queries);
  assert.equal(lostQueries.filter((s) => s.includes("WITH launch_input AS")).length, 2);
  assertLockFreeNoTx(lostQueries);

  const answeredErr = Object.assign(new Error("canceling statement due to statement timeout"), { code: "57014" });
  const answered = wireRecoveryDatabase("query", [undefined, undefined, answeredErr, answeredErr], {
    shardId: "shard-0", phaseForQuery: (t) => (t.includes("WITH launch_input AS") ? "query" : "other"), rowsForQuery: queryEnvelopeRows,
  });
  await assert.rejects(() => new PostgresRuntimeRepository(answered.database, "shard-0").queryAgentLaunches({ requestId: "r2", channelId: "channel-1", sourceMessageIds: ["message-1"], actorUserId: "user-1" }), (e) => e === answeredErr);
  assert.equal(answered.pools.flatMap((p) => p.queries).filter((s) => s.includes("WITH launch_input AS")).length, 1);

  // recordInstancePresentation + HUB-FD/FP + markRunResting HUB-G6
  const baseIn = { actorUserId: "owner", requestId: "pres", spaceId: "space-1", instanceId: "instance-1", presentation: { model: "m", usage: { totalTokens: 7, contextUsedTokens: 3, quotaSource: "provider_api", quotaUsages: [{ percent: 100 }] } }, at: "2026-10-03T15:34:00.000Z" };
  const presDb = (onWrite, onBinding) => makeRoutedDb({
    space_placement_resolve_v1: [activePlacementRow()],
    runtime_instance_presentation_v6: () => (onWrite ? onWrite() : [{ instance_id: "instance-1", run_id: "bound-run" }]),
    runtime_instance_quota_binding_v1: () => (onBinding ? onBinding() : [{ owner_user_id: "owner", machine_id: "bound-machine", harness: "claude" }]),
  });
  const pDb = presDb();
  const pRepo = new PostgresRuntimeRepository(pDb);
  assert.deepEqual((await pRepo.recordInstancePresentation({ ...baseIn, status: "busy" })).registration, { ownerUserId: "owner", machineId: "bound-machine", harness: "claude" });
  await pRepo.recordInstancePresentation(baseIn);
  const pWrites = pDb.calls.filter((q) => q.name === "runtime_instance_presentation_v6");
  assert.deepEqual([pWrites.map((q) => q.values[3]), JSON.parse(pWrites[0].values[1])], [["busy", null], { model: "m", usage: { totalTokens: 7, contextUsedTokens: 3 } }]);
  await assertControlError(() => pRepo.recordInstancePresentation({ ...baseIn, status: "offline" }), { code: "invalid_runtime_request" });
  const skipDb = presDb();
  const skipOut = await new PostgresRuntimeRepository(skipDb).recordInstancePresentation({ ...baseIn, observeQuota: false });
  assert.deepEqual([skipOut.recorded, skipOut.registration, hasCall(skipDb, "runtime_instance_quota_binding_v1")], [true, undefined, false]);

  for (const err of [new Error("Connection terminated unexpectedly"), Object.assign(new Error("too many connections"), { code: "53300" })]) {
    const softOut = await new PostgresRuntimeRepository(presDb(undefined, () => { throw err; })).recordInstancePresentation(baseIn);
    assert.deepEqual([softOut.recorded, softOut.registration], [true, undefined]);
  }
  await assertControlError(() => new PostgresRuntimeRepository(presDb(undefined, () => { throw Object.assign(new Error("check"), { code: "23514" }); })).recordInstancePresentation(baseIn), { code: "23514" });

  // Bounded 2-attempt recovery matrix for both recordInstancePresentation & markRunResting
  const dueAt = new Date("2026-12-15T12:00:00.000Z");
  const restIn = { requestId: "rest", actorUserId: "owner", runId: "channel-1:1#1", channelId: "channel-1", resting: true, windowMs: 30 * 60 * 1000 };
  const resRow = [{ status: "running", metadata_json: { machineId: "m1", executionKey: "e1", resumeSessionKey: "s1" }, idle_sleep_at: null }];
  for (const [label, runWithFault] of [
    ["presentation", (fn) => new PostgresRuntimeRepository(presDb(fn)).recordInstancePresentation(baseIn)],
    ["markRunResting", (fn) => new PostgresRuntimeRepository(placedDb({ runtime_idle_sleep_run_lock_v1: fn, runtime_idle_sleep_mark_v2: [{ idle_sleep_at: dueAt }] })).markRunResting(restIn)],
  ]) {
    for (const err of [Object.assign(new Error("lock"), { code: "55P03" }), new Error("Connection terminated unexpectedly")]) {
      let n = 0;
      const out = await runWithFault(() => (++n === 1 ? (() => { throw err; })() : (label === "presentation" ? [{ instance_id: "instance-1", run_id: "bound-run" }] : resRow)));
      assert.ok(label === "presentation" ? out.recorded : out.started, label);
      assert.equal(n, 2, label);
    }
    let exh = 0, rej = 0;
    await assertControlError(() => runWithFault(() => { exh++; throw Object.assign(new Error("lock"), { code: "55P03" }); }), { code: "55P03" });
    await assertControlError(() => runWithFault(() => { rej++; throw Object.assign(new Error("check"), { code: "23514" }); }), { code: "23514" });
    assert.deepEqual([exh, rej], [2, 1], label);
  }
  const opts = { connectionString: "postgres://fixture", lockTimeoutMs: 2_000, clientFactory() { throw new Error("must not open"); } };
  assert.equal(await watchPostgresLockWait("runtime_idle_sleep_run_lock_v1", 42, opts)(), undefined);
  assert.equal(watchPostgresLockWait("runtime_idle_sleep_run_lock_v1", undefined, opts), undefined);
});

// --- Machine Lifecycle & Snapshots ---

test("Machine lifecycle handles spawn failures, cleanup, stop causes, unanswered starts, wrapper failures, signed-out, cancellations, and snapshots", async () => {
  const baseMeta = { machineId: "machine-1", hostId: "host-1", executionKey: "execution-1" };
  const head = { machine_lifecycle_head_advance_v1: [{ commit_sequence: 15 }] };
  const apply = async (run, eventType, payload, extra = {}, routes = {}) => {
    const db = lifecycleDb(run, { ...head, ...routes });
    return { db, val: await new PostgresMachineLifecycleRepository(db).apply(machineReport(`${eventType}-${Math.random()}`, eventType, payload, extra)) };
  };

  // Pre-spawn failure owes notice + 30d replay
  const pre = await apply({ status: "failed", version: 3, metadata_json: baseMeta }, "machine_spawn_result", { ...spawnedPayload, ok: false, error: "base_ref_unresolved" }, {}, {
    machine_lifecycle_notice_context_v11: [{ run_id: "run-1", channel_id: "channel-1", owner_user_id: "user-1", agent_name: "Codex", harness: "codex", status: "failed", startup_failed: true, metadata_json: baseMeta }],
  });
  assert.deepEqual([pre.val.changedRunIds, pre.val.startupFailureNoticeContext?.harness], [[], "codex"]);
  const cw = findCall(pre.db, "machine_lifecycle_commit_write_v1");
  assert.equal(Date.parse(cw.values[8]) - Date.parse(cw.values[5]), 30 * 86_400_000);

  // Late spawn failure suppression matrix
  for (const [status, recoverableLaunchFailure, executionCancellation] of [["stopped", false], ["completed", false], ["starting", true], ["failed", false, { reason: "timeout" }]]) {
    const body = { ...baseMeta, executionCancellation };
    const { val } = await apply({ status, version: 3, metadata_json: body }, "machine_spawn_result", { ...spawnedPayload, ok: false, error: "base_ref_unresolved" }, { recoverableLaunchFailure }, {
      machine_lifecycle_notice_context_v11: [{ run_id: "run-1", channel_id: "channel-1", owner_user_id: "user-1", agent_name: "Codex", status, metadata_json: body }],
    });
    assert.equal(val.startupFailureNoticeContext, undefined);
  }

  // Stop result matrix (cleanup, UI, channel, registration disabled, instance deleted, failed stop)
  for (const [run, noticeExtra, payload, check] of [
    [{ status: "failed", version: 3, metadata_json: baseMeta }, { startup_failed: true }, { runId: "run-1", executionKey: "execution-1", requestId: "stop-1", ok: true },
      ({ val, db }) => assert.deepEqual([val.stopResultNoticeContext.startupFailed, findCall(db, "machine_lifecycle_run_update_v1").values[0]], [true, "failed"])],
    [{ status: "failed", version: 3, metadata_json: { ...baseMeta, executionCancellation: { reason: "timeout", processCleanup: { status: "pending" } } } }, { startup_failed: true }, { runId: "run-1", executionKey: "execution-1", requestId: "stop-1", ok: true },
      ({ val, db }) => assert.deepEqual([val.stopResultNoticeContext, JSON.parse(findCall(db, "machine_lifecycle_run_update_v1").values[1]).executionCancellation.processCleanup.status], [undefined, "confirmed"])],
    [{ status: "stopping", version: 4, metadata_json: baseMeta, finished_at: null, instance_id: null }, {}, { runId: "run-1", executionKey: "execution-1", requestId: "stop-1", ok: true },
      ({ val, db }) => assert.deepEqual([val.stopResultNoticeContext, findCall(db, "machine_lifecycle_run_update_v1").values[0]], [undefined, "stopped"])],
    [{ status: "stopping", version: 4, metadata_json: baseMeta, finished_at: null, instance_id: null }, { agent_name: "claude", stop_reason_code: "registration_disabled", access_actor_name: "Daniel", owner_name: "Daniel" }, { runId: "run-1", executionKey: "execution-1", requestId: "registration-stop:1", ok: true },
      ({ val }) => assert.deepEqual(val.stopResultNoticeContext.stopCause, { code: "registration_disabled", actorName: "Daniel", ownerName: "Daniel" })],
    [{ status: "running", version: 4, metadata_json: { ...baseMeta, instanceDeletion: { schemaVersion: 1, state: "pending" } }, finished_at: null, instance_id: null }, { agent_name: "claude", status: "running", owner_name: "Ada" }, { runId: "run-1", executionKey: "execution-1", requestId: "delete-1", ok: true },
      ({ val }) => assert.deepEqual(val.stopResultNoticeContext.stopCause, { code: "instance_deleted", ownerName: "Ada" })],
    [{ status: "stopping", version: 4, metadata_json: { ...baseMeta, stopRequest: { sourceMessageId: "message-1" } }, finished_at: null, instance_id: null }, {}, { runId: "run-1", executionKey: "execution-1", requestId: "stop-3", ok: false, error: "process still running" },
      ({ val }) => { assert.equal(val.stopResultNoticeContext.ok, false); assert.match(val.stopResultNoticeContext.detail, /process still running/); }],
  ]) {
    check(await apply(run, "machine_stop_result", payload, {}, {
      machine_lifecycle_run_update_v1: [{ run_id: "run-1" }],
      machine_lifecycle_notice_context_v11: [{ run_id: "run-1", channel_id: "channel-1", owner_user_id: "user-1", agent_name: "Codex", status: run.status, metadata_json: run.metadata_json, ...noticeExtra }],
    }));
  }

  // Authenticated spawn result + unanswered start + late spawn on stopping + wrapper startup failure + signed-out notice
  const auth = await apply({ status: "starting", version: 1, metadata_json: baseMeta, finished_at: null, instance_id: null }, "machine_spawn_result", spawnedPayload, {}, {
    entity_space_route_placement_fence_v1: [{ shard_id: "shard-1", placement_epoch: 7 }],
    machine_lifecycle_route_source_v1: [{ run_id: "run-1", run_version: 2, instance_id: null, instance_version: null, route_version: 11, updated_at: "2026-08-30T00:00:03.000Z" }],
    machine_lifecycle_run_update_v1: [{ run_id: "run-1" }],
  });
  assert.deepEqual(auth.val.changedRunIds, ["run-1"]);
  assert.ok(hasCall(auth.db, "entity_space_route_publish_v1"));

  for (const status of ["exited", "failed"]) {
    const r = await apply({ status, version: 4, metadata_json: baseMeta, finished_at: "2026-11-21T09:00:00.000Z" }, "machine_spawn_result", { ...spawnedPayload, ok: false, unanswered: true, error: "machine_not_answering" }, {}, {
      machine_lifecycle_connected_launch_v1: [{ launch_id: "launch-1" }],
      machine_lifecycle_notice_context_v11: [{ run_id: "run-1", channel_id: "channel-1", owner_user_id: "user-1", agent_name: "Codex", status, start_connected: true, metadata_json: baseMeta }],
    });
    assert.deepEqual([hasCall(r.db, "machine_lifecycle_run_update_v1"), r.val.startupFailureNoticeContext, r.val.changedRunIds], [false, undefined, []]);
  }
  const nc = await apply({ status: "starting", version: 2, metadata_json: baseMeta, finished_at: null }, "machine_spawn_result", { ...spawnedPayload, ok: false, unanswered: true, error: "machine_not_answering" }, {}, {
    machine_lifecycle_run_update_v1: [{ run_id: "run-1" }],
    machine_lifecycle_notice_context_v11: [{ run_id: "run-1", channel_id: "channel-1", owner_user_id: "user-1", agent_name: "Codex", status: "failed", startup_failed: true, metadata_json: baseMeta }],
  });
  assert.equal(findCall(nc.db, "machine_lifecycle_run_update_v1").values[0], "failed");
  assert.ok(nc.val.startupFailureNoticeContext);

  for (const [status, exp] of [["starting", "running"], ["stopping", null]]) {
    const r = await apply({ status, version: 2, metadata_json: { ...baseMeta, stopRequest: { sourceMessageId: "message-1" } }, finished_at: null, instance_id: null }, "machine_spawn_result", spawnedPayload, {}, { entity_space_route_placement_fence_v1: [{ shard_id: "shard-1", placement_epoch: 7 }], machine_lifecycle_run_update_v1: [{ run_id: "run-1" }] });
    assert.equal(findCall(r.db, "machine_lifecycle_run_update_v1")?.values[0], exp);
  }

  const wrap = await apply({ status: "running", version: 2, metadata_json: baseMeta, finished_at: null, instance_id: "instance-1", instance_status: "online", instance_version: 7 }, "machine_run_exited", { type: "machine_run_exited", runId: "run-1", executionKey: "execution-1", status: "exit code: 1", statusPhase: "wrapper_startup_failed", completed: true, delivered: false }, {}, {
    entity_space_route_placement_fence_v1: [{ shard_id: "shard-1", placement_epoch: 7 }],
    machine_lifecycle_route_source_v1: [{ run_id: "run-1", run_version: 3, instance_id: "instance-1", instance_version: 8, route_version: 12, updated_at: "2026-09-06T00:00:00.000Z" }],
    machine_lifecycle_run_update_v1: [{ run_id: "run-1" }],
    machine_lifecycle_instance_offline_v1: [{ instance_id: "instance-1" }],
  });
  assert.deepEqual(findCall(wrap.db, "machine_lifecycle_instance_offline_v1").values.slice(1), ["instance-1", "run-1", 7]);

  const refused = { invocationProgress: { operationFailure: { code: "harness_signed_out" } }, sourceMention: "@codex fix it" };
  for (const [meta, summoned, expSigned, expMention] of [[refused, true, true, "@codex fix it"], [refused, false, true, undefined], [{ sourceMention: "@codex fix it" }, true, undefined, undefined]]) {
    const { val } = await apply({ status: "running", version: 2, metadata_json: baseMeta, finished_at: null }, "machine_run_exited", { type: "machine_run_exited", runId: "run-1", executionKey: "execution-1", status: "exit code: 1", statusPhase: "codex_app_starting", completed: true, delivered: false }, {}, {
      machine_lifecycle_run_update_v1: [{ run_id: "run-1" }],
      machine_lifecycle_notice_context_v11: [{ run_id: "run-1", channel_id: "channel-1", owner_user_id: "user-1", agent_name: "Codex", harness: "codex", status: "exited", summon_message_id: "message-1", summoned, metadata_json: meta }],
    });
    assert.equal(val.startupFailureNoticeContext?.signedOut, expSigned);
    if (expSigned) assert.equal(val.startupFailureNoticeContext.sourceMention, expMention);
  }

  // Cancelled execution immunity + exit execution record + spawnControlId stamp
  const cancelledAt = "2026-09-13T08:00:00.000Z";
  for (const eventType of ["machine_spawn_result", "machine_run_exited", "machine_stop_result"]) {
    const body = { ...baseMeta, automationId: "task-1", automationOccurrenceId: "occ-1", executionCancellation: { reason: "timeout", requestedAt: cancelledAt, processCleanup: { status: "pending", attempts: 1 } } };
    const db = lifecycleDb({ status: "failed", version: 3, metadata_json: body, finished_at: cancelledAt }, head);
    const repo = new PostgresMachineLifecycleRepository(db);
    const inp = machineReport(`late-${eventType}`, eventType, { runId: "run-1", executionKey: "execution-1", ok: true, completed: true, delivered: true, statusPhase: "turn_completed" });
    await repo.apply(inp);
    const upd = findCall(db, "machine_lifecycle_run_update_v1");
    if (eventType === "machine_spawn_result") assert.equal(upd, undefined);
    else assert.equal(JSON.parse(upd.values[1]).executionCancellation.processCleanup.status, "confirmed");
    if (eventType !== "machine_spawn_result") await assert.rejects(repo.apply({ ...inp, payload: { ...inp.payload, executionKey: "wrong" } }), /execution key/);
  }
  const now = Date.now();
  const exitExec = await apply({ status: "running", version: 3, metadata_json: baseMeta, instance_id: "instance-1", instance_status: "online", instance_version: 2, channel_instance_id: 4, agent_name: "Codex" }, "machine_run_exited", {
    runId: "run-1", executionKey: "execution-1",
    taskExecution: { execution: { executionId: "execution:1", revision: 1, sourceCount: 1, sources: [{ channelId: "channel-1", messageId: "message-1", sequence: 1, entityVersion: 1, bodyHash: "a".repeat(64) }], state: "completed", startedAtMillis: now - 1000, updatedAtMillis: now, finishedAtMillis: now } },
  });
  assert.deepEqual(JSON.parse(findCall(exitExec.db, "runtime_message_execution_upsert_v5").values[0]).map((e) => [e.instance_id, e.agent_name]), [["instance-1", "Codex"]]);

  // Snapshots: full vs partial + 12-RT budget + replay
  const old = "2026-09-01T00:00:00.000Z";
  for (const snapshotComplete of [false, true]) {
    const r = await apply(undefined, "machine_run_snapshot", { type: "machine_run_snapshot", snapshotComplete, registryConnectionEpoch: 4, registrySequence: 9, capturedAt: new Date().toISOString(), runs: [{ runId: "run-1", executionKey: "execution-1", statusPhase: "turn_running" }] }, { connectionEpoch: 4 }, {
      machine_lifecycle_snapshot_head_v2: [{ registry_sequence: 9 }],
      machine_lifecycle_snapshot_runs_v5: ["run-1", "run-2"].map((run_id, i) => ({ run_id, status: "running", version: 3, updated_at: old, instance_id: `instance-${i + 1}`, instance_version: 2, instance_status: "online", channel_instance_id: `channel-1:${i + 1}`, metadata_json: { ...baseMeta, executionKey: `execution-${i + 1}` } })),
    });
    assert.deepEqual(r.val.changedRunIds, snapshotComplete ? ["run-2"] : []);
    assert.equal(hasCall(r.db, "machine_lifecycle_snapshot_head_v2"), snapshotComplete);
  }

  const mkRep = (executionId, state, revision = 1) => ({ executionId, revision, sourceCount: 1, sources: [{ channelId: "channel-1", messageId: `msg-${executionId}`, sequence: 1, entityVersion: 1, bodyHash: "a".repeat(64) }], state, startedAtMillis: now - 5_000, updatedAtMillis: now - 1_000, ...(state === "running" ? {} : { finishedAtMillis: now - 1_000 }) });
  const recent = (p) => Array.from({ length: 6 }, (_, i) => mkRep(`${p}-done-${i}`, "completed", 2));
  const prior = ["run-1", "run-2"].flatMap((run_id, ri) => recent(`r${ri + 1}`).map((rep) => ({ run_id, execution_id: rep.executionId, binding_id: `b-${run_id}-${rep.executionId}`, instance_id: `instance-${ri + 1}`, binding_digest: "b".repeat(64), report_digest: "c".repeat(64), revision: 2, state: "completed", source_message_id: rep.sources[0].messageId, source_entity_version: 1, source_body_hash: "a".repeat(64), source_sequence: 1, source_count: 1, started_at_millis: rep.startedAtMillis })));
  const mkRun = (i, status, extraMeta = {}, extra = {}) => ({ run_id: `run-${i}`, status, version: i + 2, updated_at: old, instance_id: `instance-${i}`, instance_version: 2, instance_status: "online", channel_instance_id: `channel-1:${i}`, metadata_json: { ...baseMeta, executionKey: `execution-${i}`, ...extraMeta }, ...extra });
  const snapDb = lifecycleDb(undefined, {
    machine_lifecycle_snapshot_head_v2: [{ registry_sequence: 12 }],
    machine_lifecycle_snapshot_runs_v5: [mkRun(1, "running", {}, { agent_name: "Codex" }), mkRun(2, "running", {}, { agent_name: "Claude" }), mkRun(3, "running", { resumeSessionKey: "resume:1" }), mkRun(4, "running"), mkRun(5, "completed")],
    runtime_message_execution_prior_v3: prior,
    machine_lifecycle_snapshot_apply_v1: [{ run_id: "run-5" }],
    machine_lifecycle_head_advance_v1: [{ commit_sequence: 20 }],
  });
  let snapQueries = 0;
  const origTx = snapDb.transaction;
  snapDb.transaction = (ctx, cb) => origTx(ctx, (tx) => cb({ query: (q) => { if (ctx.operation === "runtime.machine-lifecycle.machine_run_snapshot") snapQueries++; return tx.query(q); } }));
  const snapCmd = machineReport("snapshot-batched", "machine_run_snapshot", {
    type: "machine_run_snapshot", snapshotComplete: true, registryConnectionEpoch: 4, registrySequence: 12, capturedAt: new Date(now).toISOString(),
    runs: [
      { runId: "run-1", executionKey: "execution-1", statusPhase: "turn_running", taskExecution: { recentExecutions: recent("r1"), execution: mkRep("r1-live", "running") } },
      { runId: "run-2", executionKey: "execution-2", statusPhase: "turn_running", taskExecution: { recentExecutions: recent("r2"), execution: mkRep("r2-live", "running") } },
    ],
  }, { connectionEpoch: 4 });
  assert.deepEqual((await new PostgresMachineLifecycleRepository(snapDb).apply(snapCmd)).changedRunIds, ["run-3", "run-4", "run-5"]);
  assert.ok(snapQueries + 2 <= 12);
  assert.deepEqual(JSON.parse(findCall(snapDb, "runtime_message_execution_upsert_v5").values[0]).map((e) => e.execution_id), ["r1-live", "r2-live"]);
  assert.deepEqual(findCall(snapDb, "message_attention_release_waits_v2").values[3], ["instance-4"]);
  const scw = findCall(snapDb, "machine_lifecycle_commit_write_v1");
  const replayDb = placedDb({ machine_lifecycle_channel_v3: [{ channel_id: "channel-1", space_id: "space-1", replay_request_digest: scw.values[7], replay_result_json: JSON.parse(scw.values[4]) }] }, { dedicated: true });
  assert.equal((await new PostgresMachineLifecycleRepository(replayDb).apply(snapCmd)).reused, true);
  await assertControlError(() => new PostgresMachineLifecycleRepository(replayDb).apply(machineReport("snapshot-batched", "machine_run_snapshot", { type: "machine_run_snapshot", snapshotComplete: false, runs: [] }, { connectionEpoch: 4 })), { code: "idempotency_mismatch" });
});

test("routing rejections bind publication, replay once, reject untyped codes, and support resting-wake targetRef", async () => {
  const bodyHash = await digestCanonicalCloneCborV1("@auto machine:missing inspect");
  const codes = [
    "routing_no_eligible", "routing_selection_failed", "routing_parameter_selection_failed",
    "routing_parameter_constraints_invalid", "routing_parameter_models_empty", "routing_parameter_workspaces_empty",
    "routing_parameter_catalog_invalid", "routing_parameter_catalog_unavailable", "routing_parameter_invalid_answer",
    "routing_parameter_jev_aborted", "routing_parameter_jev_invalid_input", "routing_parameter_jev_customer_verification_required",
    "routing_parameter_jev_auth_failed", "routing_parameter_jev_permission_denied", "routing_parameter_jev_rate_limited",
    "routing_parameter_jev_evaluation_failed", "routing_evidence_unavailable",
    ...REGISTRATION_PREPARATION_REJECTION_CODES, "allocation_environment_mismatch",
  ];
  for (const code of codes) {
    let saved, allowed = true, published = true;
    const db = placedDb({
      channel_capability_runtime_new_work_v3: () => (allowed ? [channel] : []),
      channel_capability_runtime_history_read_v3: () => (allowed ? [channel] : []),
      runtime_initial_message_source_v9: () => (published ? [{ entity_version: 1, body_hash: bodyHash, timeline_sequence: 1, effective_author_kind: "user" }] : []),
      runtime_agent_launches_envelope_v3: () => launchEnvelope({ authorized: allowed, outcomes: saved ? [{ ...saved, command_id: "routing-preflight:message", created_at: "2026-09-22T18:00:00Z", expires_at: "2026-09-23T18:00:00Z" }] : [] }),
      runtime_replay_read_v1: () => (saved ? [saved] : []),
      runtime_replay_upsert_v1: (q) => { saved = { command_kind: q.values[3], request_digest: q.values[4], result_json: JSON.parse(q.values[5]) }; return []; },
    });
    const r = new PostgresRuntimeRepository(db);
    const input = {
      channelId: "channel-1", sourceMessageId: "message", actorUserId: "user-1",
      rejected: [{
        sourceMention: "@auto machine:missing", code,
        ...(code === "routing_parameter_invalid_answer" ? { answerFailure: { questionKey: "workspace", issue: "choice_not_offered", private: "must-not-store" } } : {}),
        ...(code === "registration_harness_outdated" ? { tooOld: { program: "Cursor CLI", version: "2025.09.12-4852336", minimumVersion: "2026.01.01", machineName: "Laptop", update: "cursor-agent update", private: "must-not-store" } } : {}),
        routingDecision: { source: "deterministic", evaluatedAt: "2026-09-22T18:00:00Z", candidateCount: 1, secret: "must-not-store", rows: [{ harness: "codex", machineId: "machine-a", activeRuns: 1, maxConcurrent: 1, selected: false, excluded: ["machine_mismatch"], quotaObservation: { status: "stale", observedAt: "2026-09-22T17:00:00Z", expiresAt: "2026-09-22T17:10:00Z", source: "provider", token: "must-not-store" } }] },
      }],
    };
    const val = await r.recordRoutingRejections(input);
    const view = await r.queryAgentLaunches({ requestId: "view", actorUserId: "user-1", channelId: "channel-1", sourceMessageIds: ["message"] });
    assert.equal(view.rejections[0].code, code);
    if (code === "routing_parameter_invalid_answer") assert.match(view.rejections[0].message, /"workspace" answer selected an option that was not offered/);
    if (code === "registration_harness_outdated") assert.equal(view.rejections[0].message, 'Cursor CLI on Laptop is 2025.09.12, too old for xMatrix, which needs 2026.01.01 or later. Run "cursor-agent update" there, then try again. No launch was allocated.');
    assert.doesNotMatch(JSON.stringify(view.rejections) + JSON.stringify(saved), /must-not-store/);
    assert.equal(val.rejected[0].routingDecision.rows[0].quotaObservation.status, "stale");
    assert.equal((await r.recordRoutingRejections(input)).reused, true);
    published = false;
    await assertControlError(() => r.recordRoutingRejections(input), { code: "invocation_source_unavailable" });
    published = true; allowed = false;
    await assert.rejects(() => r.recordRoutingRejections(input));
  }
  await assert.rejects(() => new PostgresRuntimeRepository(database(() => [])).recordRoutingRejections({ channelId: "channel-1", sourceMessageId: "message", actorUserId: "user-1", rejected: [{ sourceMention: "@auto x", code: "Provider said: token abc" }] }), /Invalid rejection code/);

  let saved = null, queriedIds = [];
  const wakeDb = placedDb({
    channel_capability_runtime_new_work_v3: [channel], channel_capability_runtime_history_read_v3: [channel],
    runtime_initial_message_source_v9: [{ entity_version: 1, body_hash: "a".repeat(64), timeline_sequence: 7, effective_author_kind: "system" }],
    runtime_replay_read_v1: () => (saved ? [saved] : []),
    runtime_replay_upsert_v1: (q) => { saved = { command_id: q.values[2], command_kind: q.values[3], request_digest: q.values[4], result_json: JSON.parse(q.values[5]) }; return []; },
    runtime_agent_launches_envelope_v3: (q) => { queriedIds = q.values[10]; return launchEnvelope({ outcomes: saved && queriedIds.includes(saved.command_id) ? [{ ...saved, created_at: "2026-12-03T12:00:02Z", expires_at: "2026-12-04T12:00:02Z" }] : [] }); },
  });
  const wr = new PostgresRuntimeRepository(wakeDb);
  await wr.recordRoutingRejections({ commandPrefix: "resting-wake-rejections", channelId: "channel-1", sourceMessageId: "norn:rtest123456:0", actorUserId: "user-1", rejected: [{ sourceMention: "@claude:8", targetRef: "claude", code: "registration_disabled" }] });
  const wView = await wr.queryAgentLaunches({ requestId: "v", actorUserId: "user-1", channelId: "channel-1", sourceMessageIds: ["norn:rtest123456:0"] });
  assert.deepEqual([saved.command_id, wView.rejections[0].targetRef, wView.rejections[0].code], ["resting-wake-rejections:norn:rtest123456:0", "claude", "registration_disabled"]);
});

// --- Continuation Source, Cursors, Progress, Public Failure ---

test("continuation source, invocation cursors, progress projection, and public failure classification", () => {
  const key = { machineId: "machine:stable" };
  assert.equal(readContinuationMachineConstraint({ key, sourceMessageId: "m", selectionIndex: 0 }, '@codex machine:"Old Laptop Name" task'), "machine:stable");
  assert.equal(readContinuationMachineConstraint({ key, sourceMessageId: "m", selectionIndex: 0 }, "@codex task"), undefined);
  assert.equal(readContinuationMachineConstraint({ key, launchConditions: { machine: "Old Laptop Name" } }), "machine:stable");
  assert.equal(readContinuationMachineConstraint({ key, runMetadata: { launchMachineId: "machine:stable" } }), undefined);

  const src = { schemaVersion: 1, kind: "reborn", sourceMessageId: "message", sourceMessageVersion: 1, sourceMention: "＠Alpha:1:reborn", sourceInstanceId: "instance-a", sourceRunId: "run-a", sourceName: "Alpha", sourceOrdinal: 1, targetInstanceId: "instance-a" };
  assert.deepEqual(readContinuationSource({ ...src, token: "private", cwd: "/private/path" }), src);
  for (const patch of [{ sourceMessageVersion: 0 }, { sourceMention: "@Other:1:reborn" }, { sourceOrdinal: 2 }, { targetInstanceId: "other" }]) assert.equal(readContinuationSource({ ...src, ...patch }), undefined);
  const handoff = { ...src, kind: "handoff", sourceMention: "@Alpha:1:handoff:@Beta", targetInstanceId: "instance-b" };
  assert.deepEqual(readContinuationSource(handoff), handoff);
  assert.equal(readContinuationSource({ ...handoff, sourceMention: "@Alpha:1:handoff:@Beta:2" }), undefined);
  assert.equal(readContinuationSource({ ...handoff, targetInstanceId: src.sourceInstanceId }), undefined);
  const uuid = "c42915d6-d025-4446-b7a9-02b5ad5d0ffd";
  const stable = { ...src, sourceInstanceId: uuid, targetInstanceId: uuid, sourceName: "cursor", sourceOrdinal: 8016265100379358, sourceMention: `@${uuid}:8016265100379358:reborn` };
  assert.deepEqual(readContinuationSource(stable), stable);
  assert.equal(readContinuationSource({ ...stable, sourceMention: "@another:8016265100379358:reborn" }), undefined);

  const emptyPos = { launch: null, rejection: null, continuation: null, execution: null, target: null };
  for (const [lane, val] of [["launch", ["2026-09-13 00:00:00.123456+00", "launch:one"]], ["continuation", ["2026-09-13T00:00:00.123456Z", "run:one"]], ["execution", ["2026-09-13T00:00:00.123456Z", "binding:1"]], ["target", ["2026-09-13T00:00:00.123456Z", "target-id"]]]) {
    const pos = { ...emptyPos, [lane]: val };
    const cur = encodeInvocationPageCursor(pos, "scope");
    assert.deepEqual(decodeInvocationPageCursor(cur, "scope"), pos);
    assert.throws(() => decodeInvocationPageCursor(cur, "other-scope"));
  }
  assert.equal(encodeInvocationPageCursor({ launch: null, rejection: null }, "scope"), null);
  for (const bad of ["null", "{}", "[]", '{"version":1,"scope":"scope","launch":null,"rejection":null}', JSON.stringify({ version: 1, scope: "scope", launch: null, rejection: ["invalid-date", "id", 1] }), JSON.stringify({ version: 1, scope: "scope", launch: null, rejection: ["2026-09-13", "id", 51] })]) assert.throws(() => decodeInvocationPageCursor(bad, "scope"));

  const at = "2026-09-12T15:00:00Z", ts = Date.parse(at);
  const taskExecution = { execution: { executionId: "execution:1", revision: 1, sourceCount: 1, sources: [{ channelId: "channel", messageId: "message", sequence: 1, entityVersion: 1, bodyHash: "a".repeat(64) }], state: "accepted", startedAtMillis: 100, updatedAtMillis: 100 } };
  const proj = invocationProgress({ statusPhase: "turn_running", taskExecution, prompt: "PRIVATE", taskSecret: "PRIVATE" }, at);
  assert.deepEqual(readInvocationProgress(proj).taskExecution, taskExecution);
  assert.equal(JSON.stringify(proj).includes("PRIVATE"), false);
  for (const v of ["0.16.224", "0.16.224-rc.1+build.2"]) assert.equal(readInvocationProgress(invocationProgress({ statusPhase: "turn_running", wrapperVersion: v }, at)).wrapperVersion, v);
  for (const v of ["/private/path", "Bearer secret", "1.2.3\nsecret", `1.2.3-${"a".repeat(80)}`]) assert.equal(invocationProgress({ statusPhase: "turn_running", wrapperVersion: v }, at).wrapperVersion, undefined);
  assert.deepEqual(invocationProgress({ statusPhase: "relay_register_retrying", runStatusDetail: "secret-token", wrapperReadyAtMillis: ts }, at), { phase: "relay_register_retrying", observedAt: at, wrapperReadyAt: new Date(at).toISOString(), errorCode: "relay.registration_retrying" });
  assert.equal(invocationProgress({ statusPhase: "Bearer secret" }, at), undefined);
  assert.equal(invocationProgress({ wrapperReadyAtMillis: ts + 900_000 }, at), undefined);
  const stepsP = invocationProgress({ statusPhase: "codex_app_ready", startupSteps: [{ phase: "relay_registered", atMillis: ts - 3000 }, { phase: "codex_app_ready", atMillis: ts - 1000 }, { phase: "runtime_ready", atMillis: ts }, { phase: "secret-token", atMillis: ts }, { phase: "cwd_ready", atMillis: ts + 900_000 }] }, at);
  assert.deepEqual(readInvocationProgress(stepsP).startupSteps, [{ phase: "relay_registered", at: new Date(ts - 3000).toISOString() }, { phase: "runtime_ready", at: new Date(ts - 1000).toISOString() }]);
  const failure = { code: "agent_run_binding_mismatch", stage: "relay.authenticate", originStage: "authority.request", diagnosticId: "diag_11111111-1111-4111-8111-111111111111", retryable: false };
  const fRep = invocationProgress({ statusPhase: "wrapper_startup_failed", operationFailure: { ...failure, token: "PRIVATE" } }, at);
  assert.deepEqual([readInvocationProgress(fRep).operationFailure, fRep.errorCode, JSON.stringify(fRep).includes("PRIVATE")], [failure, failure.code, false]);
  assert.deepEqual(invocationProgress({ statusPhase: "channel_join_retrying", connectionRetry: { attempt: 2, kind: "channel_join" } }, at).errorCode, "relay.channel_join_retrying");

  assert.match(publicLaunchFailureMessage("daemon_spawn_failed"), /machine could not start/);
  assert.match(publicLaunchFailureMessage("directory_publish_unavailable"), /may already exist/);
  for (const val of ["password=PRIVATE_SENTINEL", "https://private.example/token", "C:\\private\\credentials", "toString", {}]) {
    assert.equal(publicRuntimeErrorCode(val), undefined);
    assert.equal(publicLaunchFailureMessage(val), "Startup failed. Inspect the recorded steps and diagnostic reference before retrying.");
  }
  const detail = "repo pool lease unavailable (base_ref_unresolved: could not resolve origin default branch after fetch) /private/token=PRIVATE_SENTINEL";
  for (const code of ["daemon_spawn_failed", "machine_spawn_failed"]) {
    assert.equal(publicLaunchFailureCode(code, detail), "repository_base_unresolved");
    assert.doesNotMatch(publicLaunchFailureMessage(code, detail), /initial commit|PRIVATE_SENTINEL|\/private/u);
  }
  const gitErr = "fetch_required_failed: required origin fetch failed (\n ! [rejected] main -> origin/main (non-fast-forward))";
  assert.equal(publicLaunchFailureMessage("daemon_spawn_failed", gitErr), gitErr);
  assert.doesNotMatch(publicLaunchFailureMessage("runtime_sql_contract_error", "password=SECRET select * from private"), /SECRET|select/u);
});

// --- Read Recovery, Cutover, Reborn Binding, Reusable Instance, Rest State, Turn Recovery, Harness ---

test("read recovery (HUB-J5/J6), cutover backfill, and reborn binding fences", async () => {
  const routeRows = (t) => (t.includes("channel_space_directory") ? [{ channel_id: "channel-1", space_id: "space-1", shard_id: "shard-0", placement_epoch: 1, entity_version: 1 }]
    : t.includes("space_placement") && !t.includes("__xmatrix_fence_shard_id") ? [{ space_id: "space-1", shard_id: "shard-0", placement_epoch: 1, state: "active", target_shard_id: null, plan_class: "single" }] : undefined);

  const { database: db1, pools: p1 } = wireRecoveryDatabase("reborn_target", [undefined, undefined, originLostError()], {
    shardId: "shard-0", phaseForQuery: (t) => (t.includes("FROM data.instances i") ? "reborn_target" : "other"),
    rowsForQuery: (t) => routeRows(t) ?? (t.includes("FROM data.instances i") ? placedSingleReadRow({ __runtime_authorized: true, instance_id: "inst-1", instance_status: "online", channel_instance_id: 20, run_id: "run-20", owner_user_id: "user-1", workspace_machine_id: "machine-1", workspace_canonical_cwd: "/srv/repo", metadata_json: {}, run_status: "running", agent_name: "codex", harness: "codex", launch_request_json: null, launch_prompt: null }) : []),
  });
  const res1 = await new PostgresRuntimeRepository(db1, "shard-0").getChannelAgentRebornTarget({ requestId: "j5", channelId: "channel-1", agentName: "codex", channelInstanceId: 20, actorUserId: "user-1" });
  assert.deepEqual([res1.target.instanceId, res1.target.channelInstanceId], ["inst-1", 20]);
  assertLockFreeNoTx(p1.flatMap((p) => p.queries));

  for (const [rows, code, status] of [
    [[{ __runtime_authorized: false, instance_id: null }], "channel_not_found", 404],
    [[{ __runtime_authorized: true, instance_id: null }], "instance_not_found", 404],
    [[{ __runtime_authorized: true, instance_id: "inst-1" }, { __runtime_authorized: true, instance_id: "inst-2" }], "ambiguous_agent_name", 409],
  ]) {
    const { database: errDb } = wireRecoveryDatabase("none", [], { shardId: "shard-0", rowsForQuery: (t) => routeRows(t) ?? rows.flatMap((r) => placedSingleReadRow(r)) });
    await assertControlError(() => new PostgresRuntimeRepository(errDb, "shard-0").getChannelAgentRebornTarget({ requestId: "a", channelId: "channel-1", agentName: "codex", channelInstanceId: 1, actorUserId: "user-1" }), { code, status });
  }

  const { database: db2, pools: p2 } = wireRecoveryDatabase("kill_targets", [originLostError()], {
    shardId: "shard-0", phaseForQuery: (t) => (t.includes("machine_owner_user_id") ? "kill_targets" : "other"),
    rowsForQuery: (t) => routeRows(t) ?? (t.includes("machine_owner_user_id") ? placedSingleReadRow({ __runtime_authorized: true, instance_id: null }) : t.includes("FROM data.instances i") ? placedSingleReadRow({ instance_id: "inst-1", channel_instance_id: 1, source_message_id: "msg-1", selection_index: 0, agent_name: "codex" }) : []),
  });
  const r2 = new PostgresRuntimeRepository(db2, "shard-0");
  assert.deepEqual(await r2.listChannelAgentKillTargets({ requestId: "k", channelId: "channel-1", actorUserId: "user-1" }), { targets: [], cursor: null });
  assert.equal((await r2.findInstanceBirthplace({ requestId: "b", channelId: "channel-1", instanceId: "inst-1" }))?.sourceMessageId, "msg-1");
  assertLockFreeNoTx(p2.flatMap((p) => p.queries));

  assert.deepEqual(chunkCutoverBackfillBlocks(Array.from({ length: 250 }, (_, i) => ({ blockId: `b-${i}`, body: "x" }))).map((c) => c.length), [100, 100, 50]);
  assert.deepEqual(chunkCutoverBackfillBlocks(Array.from({ length: 5 }, (_, i) => ({ blockId: `big-${i}`, body: "a".repeat(120 * 1024) }))).map((c) => c.length), [2, 2, 1]);
  for (const [row, expected] of [
    [{ storage_mode: "document", content_revision: 7, cutover_revision: 7, current_xmin: "999" }, { state: "confirmed", contentRevision: 7 }],
    [{ storage_mode: "hybrid", content_revision: 7, cutover_revision: null, current_xmin: "111" }, { state: "rolled_back" }],
  ]) {
    const { database: cDb } = wireRecoveryDatabase("none", [], { shardId: "shard-0", rowsForQuery: () => placedSingleReadRow(row) });
    assert.deepEqual(await cDb.transaction({ requestId: "c", operation: "document.storage.cutover.reconcile", statement: "single_read", placement: { spaceId: "space-1", shardId: "shard-0", placementEpoch: 1 } }, (tx) => confirmChannelDocumentCutoverInTx(tx, { spaceId: "space-1", channelId: "channel-1", expectedXmin: "999", expectedRevision: 7 })), expected);
  }

  // Reborn prepare & advance fences
  const makeReborn = () => {
    const runId = `run:reborn:${"a".repeat(64)}`, metadata = { executionKey: "successor", machineId: "machine", hostId: "host", resumeSessionKey: "session", resumeInstanceId: "instance" };
    const run = { runId, channelId: "channel", spaceId: "space", status: "starting", metadata, registration: { key: { spaceId: "space", ownerUserId: "owner", machineId: "machine", harness: "codex" } }, workspace: { machineId: "machine", canonicalCwd: "/original" } };
    const instance = { instanceId: "instance", runId, channelId: "channel", spaceId: "space", channelInstanceId: 2, status: "offline" };
    const spawn = { type: "machine_spawn_agent", requestId: `reborn:1-spawn:${"a".repeat(64)}`, runId, instanceId: "instance", channelId: "channel", spaceId: "space", executionKey: "successor", identityId: "instance", resume: true, resumeInstanceId: "instance", resumeSessionKey: "session", workspace: { ownerUserId: "owner", machineId: "machine", hostId: "host", canonicalCwd: "/original" } };
    const previous = { run_id: "source", channel_id: "channel", channel_instance_id: "2", owner_user_id: "owner", run_status: "exited", instance_status: "offline", workspace_machine_id: "machine", workspace_canonical_cwd: "/original", metadata_json: { ...metadata, executionKey: "original" } };
    const intent = { state: "waiting", unexpired: true, actor_user_id: "owner", channel_id: "channel", source_run_id: "source", source_instance_id: "instance", owner_user_id: "owner", machine_id: "machine", hostname: "host", run_input_json: run, instance_input_json: instance, spawn_payload_json: spawn, stop_payload_json: { executionKey: "original" }, source_cancellation_json: null, stop_required: false };
    const writes = [];
    const tx = { async query(q) { if (q.name === "reborn_source_lock_v2") return [previous]; if (q.name === "reborn_intent_lock_v1") return [intent]; if (q.name.endsWith("insert_v1") || q.name.endsWith("prepared_v1")) writes.push(q); return []; } };
    return { tx, previous, intent, writes, input: { run, instance, spawnPayload: spawn, sourceInstanceId: "instance", sourceRunId: "source", channelId: "channel" }, advance: { intentId: runId, channelId: "channel" } };
  };
  const good = makeReborn();
  await prepareReborn(good.tx, good.input, "owner", "space", "2026-09-22T00:00:00Z");
  assert.equal(good.writes.length, 1);
  for (const field of ["canonicalCwd", "machineId"]) {
    const f = makeReborn(); f.input.spawnPayload.workspace[field] = "different";
    await assertControlError(() => prepareReborn(f.tx, f.input, "owner", "space", "2026-09-22T00:00:00Z"), { code: "reborn_source_changed" });
  }
  for (const rest of ["sleeping", "interrupted", "stopped", "wake_failed", null]) {
    const f = makeReborn(); f.input.kind = "wake"; f.previous.rest_state = rest;
    if (["sleeping", "interrupted"].includes(rest)) { await prepareReborn(f.tx, f.input, "owner", "space", "2026-10-07T00:00:00Z"); assert.equal(f.writes.length, 1); }
    else await assertControlError(() => prepareReborn(f.tx, f.input, "owner", "space", "2026-10-07T00:00:00Z"), { code: "instance_not_resting" });
  }
  for (const mutate of [(p) => { p.workspace_canonical_cwd = "/diff"; }, (p) => { p.workspace_machine_id = "diff"; }, (p) => { p.metadata_json.resumeSessionKey = "diff"; }, (p) => { p.channel_instance_id = "3"; }]) {
    const f = makeReborn(); mutate(f.previous);
    await assertControlError(() => advanceReborn(f.tx, f.advance, "owner", "space", "2026-09-22T00:00:00Z", async () => { assert.fail(); }), { code: "reborn_source_changed" });
  }
  const mg = makeReborn();
  mg.previous.workspace_machine_id = null; mg.previous.workspace_canonical_cwd = null; mg.previous.metadata_json.managedWorkspaceKey = "orig";
  delete mg.input.run.workspace; mg.input.run.metadata.managedWorkspaceKey = "orig"; mg.input.spawnPayload.workspace.managedKey = "orig";
  await prepareReborn(mg.tx, mg.input, "owner", "space", "2026-09-22T00:00:00Z");
  mg.input.spawnPayload.workspace.managedKey = "other";
  await assertControlError(() => prepareReborn(mg.tx, mg.input, "owner", "space", "2026-09-22T00:00:00Z"), { code: "reborn_source_changed" });

  for (const [kind, ack, exp] of [["reborn", 15, [["space", "agent:instance", "channel", 24, "2026-09-22T00:00:00Z"]]], ["reborn", 24, []], ["wake", 15, []]]) {
    const f = makeReborn(); f.intent.kind = kind;
    const cw = [], baseQ = f.tx.query;
    f.tx.query = async (s) => (s.name === "reborn_backlog_head_v1" ? [{ sequence: "24" }] : s.name === "reborn_backlog_cursor_lock_v1" ? [{ acknowledged_sequence: String(ack) }] : s.name === "reborn_backlog_cursor_write_v1" ? (cw.push(s.values), []) : baseQ(s));
    await advanceReborn(f.tx, f.advance, "owner", "space", "2026-09-22T00:00:00Z", async () => {});
    assert.deepEqual(cw, exp);
  }
});

test("reusable channel instance, instance rest state, turn timing recovery, and harness release targets", async () => {
  const cand = (o = {}) => ({ instanceId: "ch-1:1", runId: "run-1", channelInstanceId: 1, instanceStatus: "idle", restState: null, updatedAtMs: 1_000, ownerUserId: "u-1", machineId: "machine:m-1", harness: "antigravity", agentName: "antigravity", workspaceCanonicalCwd: "/work/xmatrix", repo: "LambdaLabsHQ/xmatrix", model: "gemini-pro", effort: "high", bindingSpaceId: "space-1", grantState: "active", policyState: "enabled", ownerIsMember: true, callerMayLaunch: true, executionFenceValid: true, hasActiveExec: false, lastCompletedMs: 900, isLiveEligible: true, isRestingEligible: false, ...o });
  const busy = cand({ instanceId: "ch-1:3", channelInstanceId: 3, instanceStatus: "busy", hasActiveExec: true, updatedAtMs: 3_000 });
  const resting = cand({ instanceId: "ch-1:2", channelInstanceId: 2, instanceStatus: "offline", restState: "sleeping", isLiveEligible: false, isRestingEligible: true, updatedAtMs: 2_000 });
  assert.equal(selectReusableChannelInstance([busy, resting, cand()], { policy: "idle" })?.instanceId, "ch-1:1");
  assert.equal(selectReusableChannelInstance([busy, resting], { policy: "idle" })?.mode, "resting");
  assert.equal(selectReusableChannelInstance([busy], { policy: "any" })?.instanceId, "ch-1:3");
  for (const [p, opts, id] of [
    [{}, { target: { harness: "claude" } }, undefined], [{}, { target: { harness: "antigravity" } }, "ch-1:1"],
    [{}, { tags: { repo: "other/repo" } }, undefined], [{}, { tags: { repo: "lambdalabshq/xmatrix" } }, "ch-1:1"],
    [{}, { tags: { pwd: "/other" } }, undefined], [{}, { tags: { model: "GEMINI-PRO", effort: "high" } }, "ch-1:1"],
    [{}, { tags: { machine: "Laptop" }, machineMatches: () => false }, undefined],
    [{ grantState: "revoked" }, {}, undefined], [{ policyState: "disabled" }, {}, undefined],
    [{ bindingSpaceId: null }, {}, undefined], [{}, { spaceId: "other" }, undefined],
    [{ ownerIsMember: false }, {}, undefined], [{ callerMayLaunch: false }, {}, undefined],
    [{ executionFenceValid: false }, {}, undefined], [{}, { excludeInstanceIds: new Set(["ch-1:1"]) }, undefined],
  ]) assert.equal(selectReusableChannelInstance([cand(p)], { policy: "idle", ...opts })?.instanceId, id);

  assert.doesNotMatch(REUSABLE_CHANNEL_INSTANCES_SQL, /\barchived_at\b/u);
  assert.equal((await parse(REUSABLE_CHANNEL_INSTANCES_SQL)).stmts?.length, 1);

  const rawRow = { instance_id: "ch-1:3", run_id: "ch-1:3#1", channel_instance_id: 3, instance_status: "offline", rest_state: "sleeping", updated_at_ms: 5_000, owner_user_id: "u-1", machine_id: "machine:m-offline", harness: "claude_code", display_name: "claude", workspace_canonical_cwd: "/work/managed", presentation_json: { repository: "LambdaLabsHQ/xmatrix" }, metadata_json: { preferredRuntimeModel: "claude-opus-4-6", wakeRuntimeEffort: "high", checkedOutRepos: ["LambdaLabsHQ/xmatrix", "LambdaLabsHQ/other-repo"] }, requested_json: { models: ["fallback-model"], workspaces: ["repo:LambdaLabsHQ/xmatrix"] }, binding_space_id: "space-1", grant_state: "active", policy_state: "enabled", owner_is_member: true, caller_may_launch: true, execution_fence_valid: true, has_active_exec: false, last_completed_ms: 4_500, is_live_eligible: false, is_resting_eligible: true };
  assert.equal(selectReusableChannelInstance([parseReusableInstanceRow(rawRow)], { policy: "idle", target: { harness: "claude" }, tags: { model: "claude-opus-4-6", effort: "high", repo: "LambdaLabsHQ/other-repo" } })?.instanceId, "ch-1:3");
  let onlineRows = [];
  const repo = new PostgresRegistrationLaunchRepository(
    { cacheMode: "disabled", transaction: async (_c, cb) => cb({ query: async () => [rawRow] }) },
    { cacheMode: "disabled", transaction: async (ctx, cb) => { assert.equal(ctx.statement, "single_read"); return cb({ query: async () => onlineRows }); } },
    { spaceId: "space-1", shardId: "shard-0", placementEpoch: 1 },
  );
  assert.equal(await repo.findReusableInstance({ commandId: "r1", channelId: "ch-1", actorUserId: "u-1", policy: "idle" }), undefined);
  onlineRows = [{ owner_user_id: "u-1", machine_id: "machine:m-offline" }];
  assert.deepEqual((await repo.findReusableInstance({ commandId: "r2", channelId: "ch-1", actorUserId: "u-1", policy: "idle" }))?.mode, "resting");

  // Instance rest state
  const resumable = { machineId: "machine-1", hostId: "host-1", executionKey: "execution-1", resumeSessionKey: "resume:owner:channel-1:instance-1" };
  assert.equal(resumableChannelRun(resumable), true);
  for (const patch of [{ resumeSessionKey: undefined }, { routedAs: "management_channel_about" }, { automationId: "a-1" }, { instanceDeletion: { state: "pending" } }, { instanceHandoff: { successorInstanceId: "i-2" } }]) assert.equal(resumableChannelRun({ ...resumable, ...patch }), false);
  for (const [o, exp] of [[{ restReason: "sleeping" }, "sleeping"], [{}, "interrupted"], [{ previousRunStatus: "stopping", restReason: "sleeping" }, "stopped"], [{ nextRunStatus: "stopped" }, "stopped"], [{ previousRunStatus: "starting" }, null], [{ runId: "channel:7#1", statusPhase: "acp_app_starting" }, null], [{ runId: "channel:7#2", statusPhase: "acp_app_starting" }, "interrupted"]]) {
    assert.equal(runEndRestState({ metadata: resumable, previousRunStatus: "running", nextRunStatus: "exited", ...o }), exp);
  }
  const applyRest = async (run, eventType, payload, extra = {}) => {
    const db = lifecycleDb({ version: 3, metadata_json: resumable, instance_id: "instance-1", instance_status: "online", instance_version: 2, channel_instance_id: 4, agent_name: "Codex", ...run }, { machine_lifecycle_instance_rest_v2: [{ instance_id: "instance-1" }], machine_lifecycle_head_advance_v1: [{ commit_sequence: 15 }] });
    await new PostgresMachineLifecycleRepository(db).apply(machineReport("rest", eventType, { runId: "run-1", executionKey: "execution-1", ...payload }, extra));
    return findCall(db, "machine_lifecycle_instance_rest_v2");
  };
  assert.deepEqual([(await applyRest({ status: "running" }, "machine_run_exited", { restReason: "sleeping" })).values[0], (await applyRest({ status: "exited", instance_status: "offline" }, "machine_run_exited", { statusPhase: "wrapper_startup_failed", runStatusDetail: "Protocol input closed" })).values[0], (await applyRest({ status: "running" }, "machine_stop_result", { ok: true })).values[0], await applyRest({ status: "running" }, "machine_stop_result", { ok: true }, { preserveInstanceForReborn: true })], ["sleeping", "wake_failed", "stopped", undefined]);

  // Turn timing recovery & COMMIT readback (HUB-HJ)
  const turn = { requestId: "r", ownerUserId: "owner", machineId: "machine", harness: "codex", timing: { startedAtMillis: Date.now(), turnMs: 1234 } };
  const loss = (code = "08006") => Object.assign(new Error("lost"), { code });
  for (const fn of [recordMachineTurnTiming, pruneMachineTurnTimings]) {
    for (const code of ["08006", "55P03"]) {
      const { database: db, pools } = wireRecoveryDatabase("sql", [loss(code)], { rowsForQuery: () => [{ recorded: 1, n: 3 }] });
      assert.deepEqual(await fn(db, turn), fn === recordMachineTurnTiming ? { recorded: true } : { pruned: 3 });
      assert.equal(pools.length, 2);
    }
    await assert.rejects(fn(wireRecoveryDatabase("sql", [loss(), loss()]).database, turn), { code: "08006" });
  }
  for (const present of [true, false]) {
    const { database: db, pools } = wireRecoveryDatabase("commit", [loss()], { rowsForQuery: (t) => (t.includes("INSERT INTO data.machine_turn_timings") ? [{ recorded: 1, written_version: "123" }] : present ? [{ confirmed: true }] : []) });
    const res = recordMachineTurnTiming(db, turn);
    if (present) assert.deepEqual(await res, { recorded: true });
    else await assert.rejects(res, DatabaseCommitUnknownError);
    assert.match(pools[1].queries[0], /xmin::text/u);
  }

  // Harness outdated + release targets bounds & recovery
  const rep = (v, platform = "macos") => ({ machine_name: "Laptop", metadata_json: { platform, harnesses: { schemaVersion: 1, capturedAt: "2026-10-17T09:00:00Z", items: [{ id: "cursor", installed: true, version: v, probeStatus: "ok" }] } } });
  assert.deepEqual(harnessTooOldOn(rep("2025.09.12-4852336"), "cursor"), { program: "Cursor CLI", version: "2025.09.12-4852336", minimumVersion: "2026.01.01", machineName: "Laptop", update: "cursor-agent update" });
  assert.deepEqual([harnessTooOldOn(rep("2025.09.12-4852336", null), "cursor").update, harnessTooOldOn(rep("2026.09.26-dd393fe"), "cursor"), harnessTooOldOn(rep("2025.09.12-4852336"), "codex")], [undefined, undefined, undefined]);

  const queries = [];
  const bDb = { transaction: async (_c, cb) => cb({ query: async (q) => { assert.ok(q.maxRows <= 10_000); queries.push(q); return []; } }) };
  assert.deepEqual(await readHarnessReleaseTargets(bDb, { requestId: "r1", releases: Array.from({ length: 40 }, (_, i) => ({ presetId: `p-${i}`, version: "1.0.0" })) }), []);
  assert.equal(queries.length, 1);
  assert.deepEqual(await readHarnessReleaseTargets(bDb, { requestId: "r2", releases: [] }), []);
  assert.equal(queries.length, 1);

  const clients = [];
  const row = { preset_id: "claude", owner_user_id: "owner", owner_email: "owner@example.test", machine_id: "machine", hostname: "host", daemon_id: "daemon" };
  const session = createAuthorityDatabase({
    connectionString: "postgres://fixture", shardId: "shard-0",
    poolFactory: () => ({ async connect() {
      const attempt = clients.length;
      const client = { releases: [], async query(i) { const t = typeof i === "string" ? i : i.text; if (!t.includes("FROM unnest")) return { rows: [], rowCount: 0 }; if (attempt === 0) throw new Error("Query read timeout"); return { rows: [row], rowCount: 1 }; }, release(d) { this.releases.push(d); } };
      clients.push(client); return client;
    }, async end() {} }),
  }).openSession();
  try {
    assert.deepEqual(await readHarnessReleaseTargets(session, { requestId: "rr", releases: [{ presetId: "claude", version: "2.0.0" }] }),
      [{ presetId: "claude", ownerUserId: "owner", ownerEmail: "owner@example.test", machineId: "machine", hostId: "host", daemonId: "daemon" }]);
    assert.deepEqual([clients.length, clients[0].releases], [2, [true]]);
  } finally { await session.close(); }
  assert.deepEqual(clients[1].releases, [false]);
});
