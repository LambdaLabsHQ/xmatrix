import assert from "node:assert/strict";
import test from "node:test";

import { watchPostgresLockWait } from "../dist/postgres-lock-wait.js";
import { createAuthorityDatabaseRouter } from "../dist/router.js";
import { PostgresRuntimeRepository } from "../dist/runtime-control.js";
import { RuntimeControlError } from "../dist/runtime-control-shared.js";
import { PostgresMachineLifecycleRepository } from "../dist/runtime-lifecycle-control.js";
import { REGISTRATION_PREPARATION_REJECTION_CODES } from "@xmatrix/protocol";
import { registeredRunRows } from "./registered-run.fixture.mjs";
import { activePlacementRow, routedEntityDirectory, placedChannel, recordingDatabase as database } from "./recording-database.fixture.mjs";

const channel = {
  channel_id: "channel-1", space_id: "space-1", mode: "open",
  metadata_json: {}, version: 4,
};

test("execution token reads require current registration admission while historical Run reads remain available", async () => {
  const db = database(query => query.name === "runtime_get_run_v1" ? [{
    run_id: "run-1", owner_user_id: "owner", channel_id: "channel-1",
    status: "running", version: 1, metadata_json: {}, created_at: "2026-09-20T00:00:00.000Z",
    updated_at: "2026-09-20T00:00:00.000Z",
  }] : []);
  const repository = new PostgresRuntimeRepository(db);
  const input = { requestId: "token", runId: "run-1", actorUserId: "owner" };
  assert.equal((await repository.getRun(input)).run.runId, "run-1");
  await assert.rejects(() => repository.getRun({ ...input, requireExecutionAccess: true }),
    error => error.code === "registration_run_admission_missing");
  assert.equal((await repository.getRun(input)).run.runId, "run-1");
});

/** user-1's Instance `instance-1` at version 7, `status` in `runId`; its transition commits at sequence 10. */
function instanceTransitionDatabase({ status, runId, runStatus, at }) {
  return database(query => {
    if (query.name === "runtime_entity_space_legacy_v1") return [{ space_id: "space-1" }];
    if (query.name === "space_placement_resolve_v1") return [activePlacementRow()];
    if (query.name === "runtime_instance_transition_lock_v1") return [{ owner_user_id: "user-1", version: 7,
      status, run_id: runId, run_status: runStatus, run_version: 9, run_metadata_json: {} }];
    if (query.name === "runtime_control_head_advance_v1") return [{ commit_sequence: 10 }];
    if (query.name === "runtime_instance_route_source_v1") return [{ entity_version: 8,
      route_version: 10, updated_at: at }];
    if (query.name === "entity_space_route_placement_fence_v1") return [{ shard_id: "shard-0", placement_epoch: 1 }];
    return [];
  });
}

test("confirmed terminal transitions fence the exact Run without invoking deletion", async () => {
  const input = { commandId: "confirmed-stop", actorUserId: "user-1", at: "2026-09-20T12:00:00.000Z",
    kind: "instance_transition", instanceId: "instance-1", expectedVersion: 7,
    expectedRunId: "predecessor", status: "offline", terminal: true };
  const make = (runId = "predecessor") =>
    instanceTransitionDatabase({ status: "online", runId, runStatus: "stopped", at: input.at });
  const exact = make();
  await new PostgresRuntimeRepository(exact).mutate(input);
  assert.ok(exact.calls.some(query => query.name === "runtime_instance_transition_v2"));
  assert.equal(exact.calls.some(query => query.name?.includes("delete_")), false);
  const rebound = make("successor");
  await assert.rejects(() => new PostgresRuntimeRepository(rebound).mutate(input),
    error => error.code === "conflict" && /expected Run/u.test(error.message));
  assert.equal(rebound.calls.some(query => query.name === "runtime_instance_transition_v2"), false);
  await assert.rejects(() => new PostgresRuntimeRepository(make()).mutate({ ...input, expectedRunId: 7 }),
    error => error.code === "invalid_runtime_request");
  await assert.rejects(() => new PostgresRuntimeRepository(make()).mutate({ ...input, terminal: undefined }),
    error => error.code === "invalid_runtime_request");
});

test("an Instance's live status is written with its presentation, and never revives or retires it", async () => {
  const db = database(query => {
    if (query.name === "space_placement_resolve_v1") return [activePlacementRow()];
    if (query.name === "runtime_instance_presentation_v6") return [{ instance_id: "instance-1" }];
    return [];
  });
  const repository = new PostgresRuntimeRepository(db);
  const input = { actorUserId: "owner", requestId: "presentation", spaceId: "space-1", instanceId: "instance-1",
    presentation: { model: "m" }, at: "2026-10-03T15:34:00.000Z" };
  await repository.recordInstancePresentation({ ...input, status: "busy" });
  await repository.recordInstancePresentation(input);
  const writes = db.calls.filter(query => query.name === "runtime_instance_presentation_v6");
  assert.deepEqual(writes.map(query => query.values[3]), ["busy", null]);
  assert.equal(JSON.parse(writes[0].values[1]).status, undefined, "status stays out of the header snapshot");
  await assert.rejects(() => repository.recordInstancePresentation({ ...input, status: "offline" }),
    error => error.code === "invalid_runtime_request");
});

test("delete fencing tolerates a live Instance's turn moving it between online, busy and idle", async () => {
  const input = { commandId: "delete-prepare", actorUserId: "user-1", at: "2026-10-03T15:34:00.000Z",
    kind: "instance_transition", instanceId: "instance-1", expectedVersion: 7, status: "online",
    deletePhase: "prepare", expectedRunId: "run-1", deleteControlId: "control-1" };
  const make = (status) => instanceTransitionDatabase({ status, runId: "run-1", runStatus: "running", at: input.at });
  const busy = make("busy");
  await new PostgresRuntimeRepository(busy).mutate(input);
  assert.ok(busy.calls.some(query => query.name === "runtime_instance_delete_prepare_v1"));
  await assert.rejects(() => new PostgresRuntimeRepository(make("offline")).mutate(input),
    error => error.code === "conflict" && /delete fencing/u.test(error.message));
});

test("terminal Run transitions expire exact-instance Trace grants", async () => {
  const db = database((query) => query.name === "entity_space_route_resolve_v1"
    ? [{ entity_kind: "run", entity_id: "run-1", space_id: "space-1",
        shard_id: "shard-0", placement_epoch: 1, entity_version: 1, route_version: 10 }]
    : query.name === "space_placement_resolve_v1"
      ? [activePlacementRow()]
      : query.name === "entity_space_route_placement_fence_v1"
        ? [{ shard_id: "shard-0", placement_epoch: 1 }]
        : query.name === "runtime_run_route_source_v1"
          ? [{ entity_version: 2, route_version: 11, updated_at: "2026-08-30T00:00:02.000Z" }]
    : query.name === "runtime_run_transition_lock_v1"
      ? [{ owner_user_id: "user-1", status: "running", version: 1, instance_id: "instance-1" }]
      : query.name === "runtime_control_head_advance_v1" ? [{ commit_sequence: 11 }] : []);
  const value = await new PostgresRuntimeRepository(db).mutate({
    commandId: "command-terminal", actorUserId: "user-1", at: "2026-08-30T00:00:02.000Z",
    kind: "run_transition", runId: "run-1", expectedVersion: 1,
    status: "completed", metadata: {},
  });
  assert.equal(value.entityVersion, 2);
  const expiry = db.calls.find((call) => call.name === "runtime_trace_expire_instance_v1");
  assert.ok(expiry);
  assert.deepEqual(expiry.values, ["instance-1", "2026-08-30T00:00:02.000Z"]);
});

test("runtime authority rejects cached databases", () => {
  assert.throws(() => new PostgresRuntimeRepository({ cacheMode: "cached" }),
    (error) => error instanceof RuntimeControlError && error.code === "cached_authority_forbidden");
});

function connectingInstanceRows(query) {
  if (query.name === "runtime_instance_connect_channel_v1") return [{ channel_id: "channel-1", owner_user_id: "user-1" }];
  return registeredRunRows(query);
}

/** Rows for a connect whose Instance is already online at version 2. */
function connectedInstanceRows(query) {
  return connectingInstanceRows(query) ?? (query.name === "entity_space_route_resolve_v1"
    ? [{ entity_kind: "instance", entity_id: "instance-1", space_id: "space-1",
        shard_id: "shard-0", placement_epoch: 1, entity_version: 2, route_version: 8 }]
    : query.name === "space_placement_resolve_v1"
      ? [activePlacementRow()]
      : query.name === "runtime_instance_connect_lock_v2"
        ? [{ instance_status: "online", instance_version: 2, run_id: "run-1", channel_id: "channel-1",
            owner_user_id: "user-1", run_status: "running", run_version: 2,
            metadata_json: {}, launch_id: "launch-1", launch_state: "connected" }]
        : query.name === "runtime_control_head_advance_v1" ? [{ commit_sequence: 9 }]
          : query.name === "runtime_run_route_source_v1" ||
              query.name === "runtime_instance_route_source_v1"
            ? [{ entity_version: 3, route_version: 9, updated_at: "2026-09-13T00:59:00.000Z" }]
            : query.name === "entity_space_route_placement_fence_v1"
              ? [{ shard_id: "shard-0", placement_epoch: 1 }] : []);
}

test("instance_connect retries a stale version after a timed-out predecessor claim", async () => {
  const db = database(connectedInstanceRows);
  const value = await new PostgresRuntimeRepository(db).mutate({
    commandId: "connect-retry", actorUserId: "user-1", at: "2026-09-13T00:59:00.000Z",
    kind: "instance_connect", instanceId: "instance-1", expectedVersion: 1,
  });
  assert.equal(value.entityVersion, 3);
  assert.equal(value.launchState, "connected");
  assert.equal(db.calls.some((call) => call.name === "runtime_instance_connect_online_v2"), true);
});

test("a lock timeout in instance_connect replays once on a fresh session", async () => {
  const locked = Object.assign(new Error("canceling statement due to lock timeout"), { code: "55P03" });
  const base = database(connectedInstanceRows);
  let attempts = 0;
  const flaky = {
    ...base,
    async transaction(context, callback) {
      if (context.operation === "runtime.instance_connect" && attempts++ === 0) {
        return callback({ async query() { throw locked; } });
      }
      return base.transaction(context, callback);
    },
  };
  const value = await new PostgresRuntimeRepository(flaky).mutate({
    commandId: "connect-lock-timeout", actorUserId: "user-1", at: "2026-09-13T00:59:00.000Z",
    kind: "instance_connect", instanceId: "instance-1", expectedVersion: 1,
  });
  assert.equal(attempts, 2, "the transaction runs a second time");
  assert.equal(value.launchState, "connected");
});

test("instance_connect atomically promotes Instance, Run, and Launch", async () => {
  const db = database((query) => connectingInstanceRows(query) ?? (query.name === "entity_space_route_resolve_v1"
    ? [{ entity_kind: "instance", entity_id: "instance-1", space_id: "space-1",
        shard_id: "shard-0", placement_epoch: 1, entity_version: 1, route_version: 8 }]
    : query.name === "space_placement_resolve_v1"
      ? [activePlacementRow()]
      : query.name === "runtime_instance_connect_lock_v2"
        ? [{ instance_status: "offline", instance_version: 1, run_id: "run-1", channel_id: "channel-1",
            owner_user_id: "user-1", run_status: "starting", run_version: 1,
            metadata_json: {}, launch_id: "launch-1", launch_state: "spawned" }]
        : query.name === "runtime_control_head_advance_v1" ? [{ commit_sequence: 9 }]
          : query.name === "runtime_run_route_source_v1" ||
              query.name === "runtime_instance_route_source_v1"
            ? [{ entity_version: 2, route_version: 9, updated_at: "2026-09-04T00:00:00.000Z" }]
            : query.name === "entity_space_route_placement_fence_v1"
              ? [{ shard_id: "shard-0", placement_epoch: 1 }] : []));
  const value = await new PostgresRuntimeRepository(db).mutate({
    commandId: "connect-1", actorUserId: "user-1", at: "2026-09-04T00:00:00.000Z",
    kind: "instance_connect", instanceId: "instance-1",
  });
  assert.equal(value.launchState, "connected");
  for (const name of ["runtime_instance_connect_online_v2", "runtime_instance_connect_run_v1",
    "runtime_instance_connect_launch_v1"]) {
    assert.equal(db.calls.some((call) => call.name === name), true, name);
  }
});

test("XMATRIX-HUB-HR/HS: instance_connect rejects stopping/terminal Runs and non-connectable Instances with typed codes", async () => {
  const connectDb = (lockRow) => database((query) => connectingInstanceRows(query) ?? (
    query.name === "entity_space_route_resolve_v1"
      ? [{ entity_kind: "instance", entity_id: "instance-1", space_id: "space-1",
          shard_id: "shard-0", placement_epoch: 1, entity_version: 2, route_version: 8 }]
      : query.name === "space_placement_resolve_v1" ? [activePlacementRow()]
        : query.name === "runtime_instance_connect_lock_v2"
          ? [{ instance_status: "online", instance_version: 2, run_id: "run-1", channel_id: "channel-1",
              owner_user_id: "user-1", run_status: "running", run_version: 7,
              metadata_json: {}, launch_id: "launch-1", launch_state: "connected", ...lockRow }]
          : []));
  for (const runStatus of ["stopping", "stopped", "failed", "cancelled"]) {
    for (const expectedVersion of [2, 1]) {
      await assert.rejects(
        new PostgresRuntimeRepository(connectDb({ run_status: runStatus })).mutate({
          commandId: `connect-${runStatus}-${expectedVersion}`, actorUserId: "user-1",
          at: "2026-12-18T07:43:01.000Z", kind: "instance_connect",
          instanceId: "instance-1", expectedVersion,
        }),
        (error) => error instanceof RuntimeControlError && error.code === "agent_run_not_live" && error.status === 409,
        `run_status=${runStatus} expectedVersion=${expectedVersion} must throw typed agent_run_not_live`,
      );
    }
  }
  await assert.rejects(
    new PostgresRuntimeRepository(connectDb({ instance_status: "deleted" })).mutate({
      commandId: "connect-bad-instance", actorUserId: "user-1",
      at: "2026-12-18T07:43:01.000Z", kind: "instance_connect",
      instanceId: "instance-1", expectedVersion: 2,
    }),
    (error) => error instanceof RuntimeControlError && error.code === "agent_instance_not_live" && error.status === 409,
  );
});

test("the first Agent reply is recorded once against its exact Launch", async () => {
  const db = database((query) => placedChannel(query) ?? (
    query.name === "channel_capability_runtime_check_v3" ? [channel]
        : query.name === "runtime_agent_launch_first_reply_v1" ? [{ launch_age_ms: "1250" }] : []));
  const value = await new PostgresRuntimeRepository(db).recordAgentLaunchFirstReply({
    requestId: "first-reply-1", channelId: "channel-1", runId: "run-1",
    actorUserId: "user-1", at: "2026-09-04T00:00:01.250Z",
  });
  assert.deepEqual(value, { recorded: true, launchAgeMs: 1250 });
  assert.deepEqual(db.calls.find((call) => call.name === "runtime_agent_launch_first_reply_v1").values,
    ["channel-1", "run-1", "2026-09-04T00:00:01.250Z"]);
});

function launchEnvelope(overrides = {}) {
  return [{
    authorized: true,
    launches: [],
    outcomes: [],
    continuations: [],
    executions: [],
    targets: [],
    launch_choices: [],
    asks: [],
    stops: [],
    ...overrides,
  }];
}

test("Agent Launch history remains readable after its Channel is archived", async () => {
  const launch = {
    launch_id: "launch-archived", channel_id: "channel-1", trigger_id: "message-1", target_name: "Alpha", target_runtime: "codex",
    target_metadata_json: {}, launch_kind: "agent_mention_spawn", run_id: "run-1",
    instance_id: "instance-1", state: "connected", attempt: 0, retryable: false,
    created_at: "2026-09-13T08:35:24.705Z", updated_at: "2026-09-13T08:35:25.705Z",
  };
  const db = database((query) => placedChannel(query) ?? (
    query.name === "runtime_agent_launches_envelope_v1" ? launchEnvelope({ launches: [launch] }) : []));

  const value = await new PostgresRuntimeRepository(db).queryAgentLaunches({
    requestId: "archived-launch-history", channelId: "channel-1",
    sourceMessageIds: ["message-1"], actorUserId: "user-1",
  });

  assert.equal(value.launches[0].launchId, "launch-archived");
  const envelopeQuery = db.calls.find((call) =>
    call.name === "runtime_agent_launches_envelope_v1");
  assert.ok(envelopeQuery);
  assert.doesNotMatch(envelopeQuery.text, /archived_at IS NULL/u);
});

function connectedLaunch() {
  return {
    launch_id: "launch-1", channel_id: "channel-1", trigger_id: "message-1", target_name: "Alpha", target_runtime: "node",
    target_metadata_json: {}, launch_kind: "agent_mention_spawn", run_id: "run-1",
    instance_id: "instance-1", state: "connected", attempt: 0, retryable: false,
    created_at: "2026-09-04T00:00:00.000Z", updated_at: "2026-09-04T00:00:01.000Z",
    connected_at: "2026-09-04T00:00:01.000Z", spawned_at: null,
  };
}

test("late daemon spawn evidence stamps a connected Launch without regressing state", async () => {
  const connected = connectedLaunch();
  const spawnedAt = "2026-09-04T00:00:00.750Z";
  const db = database((query) => placedChannel(query) ?? (
    query.name === "channel_capability_runtime_terminalize_v3" ? [channel]
        : query.name === "runtime_agent_launch_update_lock_v3" ? [connected]
          : query.name === "runtime_agent_launch_late_evidence_v1"
            ? [{ ...connected, spawned_at: spawnedAt }] : []));

  const value = await new PostgresRuntimeRepository(db).updateAgentLaunch({
    requestId: "spawn-late", launchId: "launch-1", channelId: "channel-1",
    actorUserId: "user-1", state: "spawned", at: spawnedAt,
  });

  assert.equal(value.launch.state, "connected");
  assert.equal(value.launch.spawnedAt, spawnedAt);
  assert.deepEqual(db.calls.find((call) => call.name === "runtime_agent_launch_late_evidence_v1").values,
    ["launch-1", "spawned", spawnedAt]);
});

test("an illegal Agent Launch transition names its states and not the sentence", async () => {
  const connected = connectedLaunch();
  const db = database((query) => placedChannel(query) ?? (
    query.name === "channel_capability_runtime_terminalize_v3" ? [channel]
        : query.name === "runtime_agent_launch_update_lock_v3" ? [connected] : []));

  await assert.rejects(() => new PostgresRuntimeRepository(db).updateAgentLaunch({
    requestId: "launch-conflict", launchId: "launch-1", channelId: "channel-1",
    actorUserId: "user-1", state: "prepared", at: "2026-09-04T00:00:02.000Z",
  }), (error) => {
    assert.equal(error.code, "launch_transition_conflict");
    assert.equal(error.status, 409);
    assert.equal(error.reason, "connected_to_prepared");
    assert.equal(error instanceof RuntimeControlError, true);
    return true;
  });
});

test("Runtime reads route Run IDs into the placed physical shard", async () => {
  const directory = routedEntityDirectory({ entity_kind: "run", entity_id: "run-routed", space_id: "space-1",
        shard_id: "shard-1", placement_epoch: 7, entity_version: 2, route_version: 11 });
  const shard0 = database(() => []);
  const shard1 = database((query) => query.name === "runtime_get_run_v1" ? [{
    run_id: "run-routed", owner_user_id: "user-1",
    channel_id: "channel-1", status: "running", version: 2, metadata_json: {},
    created_at: "2026-08-30T00:00:00.000Z", updated_at: "2026-08-30T00:00:01.000Z",
  }] : []);
  const router = createAuthorityDatabaseRouter({ directory, shards: { "shard-0": shard0,
    "shard-1": shard1 } });

  const value = await new PostgresRuntimeRepository(router).getRun({
    requestId: "runtime-read-routed", runId: "run-routed", actorUserId: "user-1",
  });

  assert.equal(value.run.runId, "run-routed");
  assert.equal(shard1.calls.some((call) => call.name === "runtime_get_run_v1"), true);
  assert.equal(shard0.calls.some((call) => call.name === "runtime_get_run_v1"), false);
});

/** Answers the reads Agent Launch history makes for channel-1 of space-1. */
function agentLaunchReads(query) {
  return placedChannel(query) ?? (query.name === "runtime_agent_launches_envelope_v1" ? launchEnvelope() : []);
}

test("a lost connection reading Agent Launch history replays the read once on a fresh session", async () => {
  const lost = Object.assign(new Error("Connection to the origin database was lost."), { code: "08006" });
  const base = database(agentLaunchReads);
  let attempts = 0;
  const flaky = {
    ...base,
    openSession() { base.sessionOpens += 1; return flaky; },
    async transaction(context, callback) {
      if (context.operation === "runtime.agent-launches.query" && attempts++ === 0) {
        return callback({ async query() { throw lost; } });
      }
      return base.transaction(context, callback);
    },
  };

  const page = await new PostgresRuntimeRepository(flaky).queryAgentLaunches({
    requestId: "agent-launches-replay", channelId: "channel-1", sourceMessageIds: ["message-1"],
    actorUserId: "user-1",
  });

  assert.deepEqual(page.launches, []);
  assert.equal(attempts, 2, "the read runs a second time");
  assert.equal(base.sessionOpens, 2, "each attempt checks out its own session");
});

test("an answered reader failure does not replay Agent Launch history", async () => {
  const answered = Object.assign(new Error("canceling statement due to statement timeout"), { code: "57014" });
  const base = database(agentLaunchReads);
  let attempts = 0;
  const failing = {
    ...base,
    openSession() { base.sessionOpens += 1; return failing; },
    async transaction(context, callback) {
      if (context.operation === "runtime.agent-launches.query") {
        attempts += 1;
        return callback({ async query() { throw answered; } });
      }
      return base.transaction(context, callback);
    },
  };

  await assert.rejects(() => new PostgresRuntimeRepository(failing).queryAgentLaunches({
    requestId: "agent-launches-no-replay", channelId: "channel-1", sourceMessageIds: ["message-1"],
    actorUserId: "user-1",
  }), error => error === answered);

  assert.equal(attempts, 1);
});

/**
 * Machine lifecycle reads for channel-1 on its dedicated shard: `run` is the
 * Run row of user-1's `run-1` that the lifecycle locks, if any, and `rows`
 * answers further statements by name.
 */
function lifecycleDatabase(run, rows = {}) {
  return database((query) => placedChannel(query, { dedicated: true })
    ?? (query.name === "machine_lifecycle_channel_v3" ? [{ channel_id: "channel-1", space_id: "space-1" }]
      : query.name === "machine_lifecycle_run_lock_v2" && run
        ? [{ run_id: "run-1", owner_user_id: "user-1", channel_id: "channel-1", ...run }]
        : rows[query.name] ?? []));
}

/** A `eventType` report machine-1 on host-1 makes about user-1's channel-1. */
function machineReport(commandId, eventType, payload, extra = {}) {
  return { commandId, ownerUserId: "user-1", machineId: "machine-1", hostId: "host-1", channelId: "channel-1",
    eventType, principal: { kind: "machine", ownerUserId: "user-1", machineId: "machine-1", hostId: "host-1" },
    payload, ...extra };
}

const spawnedPayload = { type: "machine_spawn_result", requestId: "spawn-1", runId: "run-1",
  channelId: "channel-1", executionKey: "execution-1", ok: true };

test("a pre-spawn failure still owes a notice when launch update already failed its Run", async () => {
  const run = { status: "failed", version: 3, metadata_json: {
    machineId: "machine-1", hostId: "host-1", executionKey: "execution-1" } };
  const context = { run_id: "run-1", channel_id: "channel-1", owner_user_id: "user-1",
    agent_name: "Codex", harness: "codex", status: "failed", startup_failed: true, metadata_json: run.metadata_json };
  const db = lifecycleDatabase(run, { machine_lifecycle_notice_context_v11: [context],
    machine_lifecycle_head_advance_v1: [{ commit_sequence: 15 }] });
  const value = await new PostgresMachineLifecycleRepository(db).apply(machineReport("spawn-failed", "machine_spawn_result",
    { ...spawnedPayload, ok: false, error: "base_ref_unresolved" }));
  assert.deepEqual(value.changedRunIds, [], "an already failed Run requires no new status transition");
  assert.equal(value.startupFailureNoticeContext?.runId, "run-1");
  assert.equal(value.startupFailureNoticeContext?.harness, "codex", "the notice carries its Agent's face");
  const commitWrite = db.calls.find(q => q.name === "machine_lifecycle_commit_write_v1");
  assert.ok(JSON.stringify(commitWrite.values).includes("startupFailureNoticeContext"), "notice delivery survives report replay");
  assert.equal(Date.parse(commitWrite.values[8]) - Date.parse(commitWrite.values[5]), 30 * 24 * 60 * 60 * 1_000,
    "a terminal lifecycle event keeps its month-long replay");
});

for (const [status, recoverableLaunchFailure, executionCancellation] of [["stopped", false], ["completed", false],
  ["starting", true], ["failed", false, { reason: "timeout" }]]) {
  test(`late spawn failure does not announce ${executionCancellation ? "cancelled" : status} as a new startup failure`, async () => {
    const body = { machineId: "machine-1", hostId: "host-1", executionKey: "execution-1", executionCancellation };
    const db = lifecycleDatabase({ status, version: 3, metadata_json: body }, {
      machine_lifecycle_notice_context_v11: [{ run_id: "run-1", channel_id: "channel-1", owner_user_id: "user-1",
        agent_name: "Codex", status, metadata_json: body }],
      machine_lifecycle_head_advance_v1: [{ commit_sequence: 15 }],
    });
    const value = await new PostgresMachineLifecycleRepository(db).apply(machineReport("spawn-failed", "machine_spawn_result",
      { ...spawnedPayload, ok: false, error: "base_ref_unresolved" }, { recoverableLaunchFailure }));
    assert.equal(value.startupFailureNoticeContext, undefined);
  });
}

for (const cancelled of [false, true]) {
  test(`cleanup preserves ${cancelled ? "cancellation despite a late failed spawn" : "the failed-startup outcome"}`, async () => {
    const body = { machineId: "machine-1", hostId: "host-1", executionKey: "execution-1",
      ...(cancelled ? { executionCancellation: { reason: "timeout", processCleanup: { status: "pending" } } } : {}) };
    const db = lifecycleDatabase({ status: "failed", version: 3, metadata_json: body }, {
      machine_lifecycle_notice_context_v11: [{ run_id: "run-1", channel_id: "channel-1", owner_user_id: "user-1",
        agent_name: "Codex", status: "failed", startup_failed: true, metadata_json: body }],
      machine_lifecycle_head_advance_v1: [{ commit_sequence: 15 }],
    });
    const value = await new PostgresMachineLifecycleRepository(db).apply(machineReport("cleanup", "machine_stop_result",
      { runId: "run-1", executionKey: "execution-1", requestId: "stop-1", ok: true }));
    if (cancelled) assert.equal(value.stopResultNoticeContext, undefined);
    else assert.equal(value.stopResultNoticeContext.startupFailed, true);
    const update = db.calls.find(q => q.name === "machine_lifecycle_run_update_v1");
    assert.equal(update.values[0], "failed");
    if (cancelled) assert.equal(JSON.parse(update.values[1]).executionCancellation.processCleanup.status, "confirmed");
  });
}

for (const channelCommand of [false, true]) {
  test(`a confirmed ${channelCommand ? "channel" : "UI"} stop updates state without a redundant notice`, async () => {
    const body = { machineId: "machine-1", hostId: "host-1", executionKey: "execution-1",
      ...(channelCommand ? { stopRequest: { sourceMessageId: "message-1", requestedAt: "2026-10-06T08:46:35.000Z" } } : {}) };
    const db = lifecycleDatabase({ status: "stopping", version: 4, metadata_json: body, finished_at: null, instance_id: null }, {
      machine_lifecycle_notice_context_v11: [{ run_id: "run-1", channel_id: "channel-1", owner_user_id: "user-1",
        agent_name: "Codex", status: "stopping", metadata_json: body }],
      machine_lifecycle_run_update_v1: [{ run_id: "run-1" }],
      machine_lifecycle_head_advance_v1: [{ commit_sequence: 16 }],
    });
    const value = await new PostgresMachineLifecycleRepository(db).apply(machineReport("confirmed-stop", "machine_stop_result",
      { runId: "run-1", executionKey: "execution-1", requestId: "stop-1", ok: true }));
    assert.equal(value.stopResultNoticeContext, undefined);
    assert.equal(db.calls.find(query => query.name === "machine_lifecycle_run_update_v1").values[0], "stopped");
  });
}

test("a stop from a withdrawn registration carries why and who withdrew it", async () => {
  const body = { machineId: "machine-1", hostId: "host-1", executionKey: "execution-1" };
  const db = lifecycleDatabase({ status: "stopping", version: 4, metadata_json: body, finished_at: null, instance_id: null }, {
    machine_lifecycle_notice_context_v11: [{ run_id: "run-1", channel_id: "channel-1", owner_user_id: "user-1",
      agent_name: "claude", status: "stopping", metadata_json: body, stop_reason_code: "registration_disabled",
      access_actor_name: "Daniel", owner_name: "Daniel", launcher_name: null }],
    machine_lifecycle_run_update_v1: [{ run_id: "run-1" }],
    machine_lifecycle_head_advance_v1: [{ commit_sequence: 16 }],
  });
  const value = await new PostgresMachineLifecycleRepository(db).apply(machineReport("registration-stop", "machine_stop_result",
    { runId: "run-1", executionKey: "execution-1", requestId: "registration-stop:1", ok: true }));
  assert.deepEqual(value.stopResultNoticeContext.stopCause,
    { code: "registration_disabled", actorName: "Daniel", ownerName: "Daniel" });
});

test("a stop from a deleted Instance says the Instance was deleted", async () => {
  const body = { machineId: "machine-1", hostId: "host-1", executionKey: "execution-1",
    instanceDeletion: { schemaVersion: 1, state: "pending" } };
  const db = lifecycleDatabase({ status: "running", version: 4, metadata_json: body, finished_at: null, instance_id: null }, {
    machine_lifecycle_notice_context_v11: [{ run_id: "run-1", channel_id: "channel-1", owner_user_id: "user-1",
      agent_name: "claude", status: "running", metadata_json: body, owner_name: "Ada" }],
    machine_lifecycle_run_update_v1: [{ run_id: "run-1" }],
    machine_lifecycle_head_advance_v1: [{ commit_sequence: 16 }],
  });
  const value = await new PostgresMachineLifecycleRepository(db).apply(machineReport("delete-stop", "machine_stop_result",
    { runId: "run-1", executionKey: "execution-1", requestId: "delete-1", ok: true }));
  assert.deepEqual(value.stopResultNoticeContext.stopCause, { code: "instance_deleted", ownerName: "Ada" });
});

test("a failed channel stop still posts because acceptance is not termination", async () => {
  const body = { machineId: "machine-1", hostId: "host-1", executionKey: "execution-1",
    stopRequest: { sourceMessageId: "message-1" } };
  const db = lifecycleDatabase({ status: "stopping", version: 4, metadata_json: body, finished_at: null, instance_id: null }, {
    machine_lifecycle_notice_context_v11: [{ run_id: "run-1", channel_id: "channel-1", owner_user_id: "user-1",
      agent_name: "Codex", status: "stopping", metadata_json: body }],
    machine_lifecycle_head_advance_v1: [{ commit_sequence: 16 }],
  });
  const value = await new PostgresMachineLifecycleRepository(db).apply(machineReport("channel-stop-failed", "machine_stop_result",
    { runId: "run-1", executionKey: "execution-1", requestId: "stop-3", ok: false, error: "process still running" }));
  assert.equal(value.stopResultNoticeContext.ok, false);
  assert.match(value.stopResultNoticeContext.detail, /process still running/);
});

test("authenticated Machine lifecycle advances the PostgreSQL Run and control ledger", async () => {
  const db = lifecycleDatabase({ status: "starting", version: 1, metadata_json: {
    machineId: "machine-1", hostId: "host-1", executionKey: "execution-1",
  }, finished_at: null, instance_id: null }, {
    entity_space_route_placement_fence_v1: [{ shard_id: "shard-1", placement_epoch: 7 }],
    machine_lifecycle_route_source_v1: [{ run_id: "run-1", run_version: 2, instance_id: null, instance_version: null,
      route_version: 11, updated_at: "2026-08-30T00:00:03.000Z" }],
    machine_lifecycle_run_update_v1: [{ run_id: "run-1" }],
    machine_lifecycle_head_advance_v1: [{ commit_sequence: 11 }],
  });
  const value = await new PostgresMachineLifecycleRepository(db).apply(
    machineReport("command-3", "machine_spawn_result", spawnedPayload));

  assert.deepEqual(value.changedRunIds, ["run-1"]);
  assert.doesNotMatch(db.calls.find((call) => call.name === "machine_lifecycle_channel_v3").text,
    /archived_at/u, "archiving must not strand authenticated terminal Machine evidence");
  for (const name of ["machine_lifecycle_run_update_v1", "machine_lifecycle_commit_write_v1",
    "entity_space_route_publish_v1"]) {
    assert.equal(db.calls.some((call) => call.name === name), true, name);
  }
  assert.deepEqual(db.calls.find((call) =>
    call.context?.operation === "runtime.machine-lifecycle.machine_spawn_result").context.placement,
  { spaceId: "space-1", shardId: "shard-1", placementEpoch: 7 });
});

test("an unanswered start does not fail a launch that already connected and then ended", async () => {
  const body = { machineId: "machine-1", hostId: "host-1", executionKey: "execution-1" };
  const ended = async (status) => {
    const db = lifecycleDatabase({ status, version: 4, metadata_json: body, finished_at: "2026-11-21T09:00:00.000Z" }, {
      machine_lifecycle_connected_launch_v1: [{ launch_id: "launch-1" }],
      machine_lifecycle_notice_context_v11: [{ run_id: "run-1", channel_id: "channel-1", owner_user_id: "user-1",
        agent_name: "Codex", status, start_connected: true, metadata_json: body }],
      machine_lifecycle_head_advance_v1: [{ commit_sequence: 15 }],
    });
    const value = await new PostgresMachineLifecycleRepository(db).apply(machineReport("spawn-silent", "machine_spawn_result",
      { ...spawnedPayload, ok: false, unanswered: true, error: "machine_not_answering" }));
    assert.equal(db.calls.some(query => query.name === "machine_lifecycle_run_update_v1"), false, status);
    assert.equal(db.calls.some(query => query.name === "machine_lifecycle_launch_update_v2"), false, status);
    assert.equal(value.startupFailureNoticeContext, undefined, status);
    assert.deepEqual(value.changedRunIds, [], status);
  };
  await ended("exited");
  await ended("failed");
});

test("an unanswered start still fails a Run that never connected", async () => {
  const body = { machineId: "machine-1", hostId: "host-1", executionKey: "execution-1" };
  const db = lifecycleDatabase({ status: "starting", version: 2, metadata_json: body, finished_at: null }, {
    machine_lifecycle_run_update_v1: [{ run_id: "run-1" }],
    machine_lifecycle_notice_context_v11: [{ run_id: "run-1", channel_id: "channel-1", owner_user_id: "user-1",
      agent_name: "Codex", status: "failed", startup_failed: true, metadata_json: body }],
    machine_lifecycle_head_advance_v1: [{ commit_sequence: 15 }],
  });
  const value = await new PostgresMachineLifecycleRepository(db).apply(machineReport("spawn-silent", "machine_spawn_result",
    { ...spawnedPayload, ok: false, unanswered: true, error: "machine_not_answering" }));
  const update = db.calls.find(query => query.name === "machine_lifecycle_run_update_v1");
  assert.equal(update.values[0], "failed");
  assert.equal(JSON.parse(update.values[1]).spawnResult.ok, false);
  assert.equal(db.calls.some(query => query.name === "machine_lifecycle_connected_launch_v1"), true);
  assert.ok(value.startupFailureNoticeContext);
});

test("a late spawn success leaves a Run a stop fenced mid-spawn stopping", async () => {
  const lifecycle = async (status) => {
    const db = lifecycleDatabase({ status, version: 2,
      metadata_json: { machineId: "machine-1", hostId: "host-1", executionKey: "execution-1",
        stopRequest: { sourceMessageId: "message-1" } }, finished_at: null, instance_id: null }, {
      entity_space_route_placement_fence_v1: [{ shard_id: "shard-1", placement_epoch: 7 }],
      machine_lifecycle_run_update_v1: [{ run_id: "run-1" }],
      machine_lifecycle_head_advance_v1: [{ commit_sequence: 11 }],
    });
    await new PostgresMachineLifecycleRepository(db).apply(
      machineReport(`command-${status}`, "machine_spawn_result", spawnedPayload));
    return db.calls.find((call) => call.name === "machine_lifecycle_run_update_v1")?.values[0];
  };
  assert.equal(await lifecycle("starting"), "running");
  // The Run still records the applied spawn result, with no status change.
  assert.equal(await lifecycle("stopping"), null,
    "the spawn result must not hand a fenced Run back its authority");
});

test("persistent wrapper startup failure retires PostgreSQL Instance presence", async () => {
  const db = lifecycleDatabase({ status: "running", version: 2, metadata_json: {
    machineId: "machine-1", hostId: "host-1", executionKey: "execution-1",
  }, finished_at: null, instance_id: "instance-1", instance_status: "online", instance_version: 7 }, {
    entity_space_route_placement_fence_v1: [{ shard_id: "shard-1", placement_epoch: 7 }],
    machine_lifecycle_route_source_v1: [{ run_id: "run-1", run_version: 3, instance_id: "instance-1",
      instance_version: 8, route_version: 12, updated_at: "2026-09-06T00:00:00.000Z" }],
    machine_lifecycle_run_update_v1: [{ run_id: "run-1" }],
    machine_lifecycle_instance_offline_v1: [{ instance_id: "instance-1" }],
    machine_lifecycle_head_advance_v1: [{ commit_sequence: 12 }],
  });
  const value = await new PostgresMachineLifecycleRepository(db).apply(
    machineReport("wrapper-startup-failed", "machine_run_exited", { type: "machine_run_exited", runId: "run-1",
      executionKey: "execution-1", status: "exit code: 1", statusPhase: "wrapper_startup_failed", completed: true,
      delivered: false }));

  assert.deepEqual(value.changedRunIds, ["run-1"]);
  assert.equal(db.calls.find((call) => call.name === "machine_lifecycle_run_update_v1").values[0],
    "exited");
  const offline = db.calls.find((call) => call.name === "machine_lifecycle_instance_offline_v1");
  assert.ok(offline, "host terminal evidence must repair stale persistent Instance presence");
  assert.deepEqual(offline.values.slice(1), ["instance-1", "run-1", 7]);
});

test("a start its program refused as signed out is noticed as that, with its summon only when a summon started it", async () => {
  const refused = { invocationProgress: { operationFailure: { code: "harness_signed_out" } }, sourceMention: "@codex fix it" };
  const context = async (metadata, summoned) => {
    const db = lifecycleDatabase({ status: "running", version: 2, metadata_json: {
      machineId: "machine-1", hostId: "host-1", executionKey: "execution-1" }, finished_at: null }, {
      machine_lifecycle_run_update_v1: [{ run_id: "run-1" }],
      machine_lifecycle_notice_context_v11: [{ run_id: "run-1", channel_id: "channel-1", owner_user_id: "user-1",
        agent_name: "Codex", harness: "codex", status: "exited", summon_message_id: "message-1", summoned,
        metadata_json: metadata }],
      machine_lifecycle_head_advance_v1: [{ commit_sequence: 12 }] });
    const value = await new PostgresMachineLifecycleRepository(db).apply(machineReport("signed-out-start", "machine_run_exited",
      { type: "machine_run_exited", runId: "run-1", executionKey: "execution-1", status: "exit code: 1",
        statusPhase: "codex_app_starting", completed: true, delivered: false }));
    return value.startupFailureNoticeContext;
  };
  const summoned = await context(refused, true);
  assert.equal(summoned.signedOut, true);
  assert.equal(summoned.sourceMention, "@codex fix it");
  assert.equal(summoned.sourceMessageId, "message-1");
  // "Start" pressed again, a handoff's successor or a fallback: the sign-in, and nothing to send again.
  const other = await context(refused, false);
  assert.equal(other.signedOut, true);
  assert.equal(other.sourceMention, undefined);
  // Any other failed start is not a sign-in.
  assert.equal((await context({ sourceMention: "@codex fix it" }, true)).signedOut, undefined);
});

for (const eventType of ["machine_spawn_result", "machine_run_exited", "machine_stop_result"]) {
  test(`cancelled execution cannot be revived by late ${eventType}`, async () => {
    const cancelledAt = "2026-09-13T08:00:00.000Z";
    const body = { machineId: "machine-1", hostId: "host-1", executionKey: "execution-1",
      automationId: "task-1", automationOccurrenceId: "occurrence-1",
      executionCancellation: { reason: "timeout", requestedAt: cancelledAt,
        processCleanup: { status: "pending", attempts: 1 } } };
    const db = lifecycleDatabase({ status: "failed", version: 3, metadata_json: body, finished_at: cancelledAt },
      { machine_lifecycle_head_advance_v1: [{ commit_sequence: 15 }] });
    const repo = new PostgresMachineLifecycleRepository(db);
    const input = machineReport(`late-${eventType}`, eventType, { runId: "run-1", executionKey: "execution-1",
      ok: true, completed: true, delivered: true, statusPhase: "turn_completed" });
    await repo.apply(input);
    const update = db.calls.find(q => q.name === "machine_lifecycle_run_update_v1");
    if (eventType === "machine_spawn_result") assert.equal(update, undefined);
    else {
      assert.ok(update);
      assert.ok([null, "failed"].includes(update.values[0]));
      const next = JSON.parse(update.values[1]);
      assert.equal(next.executionCancellation.reason, "timeout");
      assert.equal(next.executionCancellation.requestedAt, cancelledAt);
      assert.equal(next.executionCancellation.processCleanup.status, "confirmed");
    }
    for (const name of ["machine_lifecycle_launch_update_v2", "machine_lifecycle_occurrence_finish_v2",
      "machine_lifecycle_task_finish_v2"]) assert.equal(db.calls.some(q => q.name === name), false);
    if (eventType !== "machine_spawn_result") await assert.rejects(repo.apply({ ...input,
      payload: { ...input.payload, executionKey: "wrong-execution" } }), /execution key/);
  });
}

test("a registered Run's exit report records its message execution under its Instance", async () => {
  const body = { machineId: "machine-1", hostId: "host-1", executionKey: "execution-1" };
  // A registered Run has no Profile: its name comes from the registration.
  const db = lifecycleDatabase({ status: "running", version: 3, metadata_json: body,
    instance_id: "instance-1", instance_status: "online", instance_version: 2, channel_instance_id: 4,
    agent_name: "Codex" }, { machine_lifecycle_head_advance_v1: [{ commit_sequence: 15 }] });
  // One clock read: a later finishedAt than updatedAt is an invalid report.
  const now = Date.now();
  const taskExecution = { execution: { executionId: "execution:1", revision: 1, sourceCount: 1,
    sources: [{ channelId: "channel-1", messageId: "message-1", sequence: 1, entityVersion: 1, bodyHash: "a".repeat(64) }],
    state: "completed", startedAtMillis: now - 1000, updatedAtMillis: now, finishedAtMillis: now } };
  await new PostgresMachineLifecycleRepository(db).apply(machineReport("exit-1", "machine_run_exited",
    { runId: "run-1", executionKey: "execution-1", taskExecution }));
  const upsert = db.calls.find(q => q.name === "runtime_message_execution_upsert_v5");
  assert.ok(upsert, "the execution is recorded");
  const [entry] = JSON.parse(upsert.values[0]);
  assert.deepEqual([entry.instance_id, entry.agent_name], ["instance-1", "Codex"]);
});

for (const ok of [true, false]) test(`an applied ${ok ? "successful" : "recoverable failed"} spawn result marks its Run with the exact spawn command`, async () => {
  const body = { machineId: "machine-1", hostId: "host-1", executionKey: "execution-1", spawnControlId: "control-1" };
  const db = lifecycleDatabase({ status: "starting", version: 3, metadata_json: body,
    instance_id: "instance-1", instance_status: "offline", instance_version: 1, channel_instance_id: 1 }, {
    machine_lifecycle_run_update_v1: [{ run_id: "run-1" }],
    machine_lifecycle_head_advance_v1: [{ commit_sequence: 15 }],
  });
  await new PostgresMachineLifecycleRepository(db).apply(machineReport(`spawn-${ok}`, "machine_spawn_result",
    { requestId: "control-1", runId: "run-1", executionKey: "execution-1", instanceId: "instance-1", ok,
      ...(ok ? { pid: 1 } : { error: "spawn failed" }) }, { recoverableLaunchFailure: !ok }));
  // Owner delete waits for this marker: the spawn command completes before it.
  const update = db.calls.find(q => q.name === "machine_lifecycle_run_update_v1");
  assert.ok(update, "the Run records the applied spawn result even when its status is unchanged");
  assert.deepEqual({ ...JSON.parse(update.values[1]).spawnResult, at: undefined },
    { controlId: "control-1", ok, at: undefined });
});

for (const rejectionCode of ['routing_no_eligible', 'routing_selection_failed', 'routing_parameter_selection_failed',
  'routing_parameter_constraints_invalid', 'routing_parameter_models_empty', 'routing_parameter_workspaces_empty',
  'routing_parameter_catalog_invalid', 'routing_parameter_catalog_unavailable', 'routing_parameter_invalid_answer',
  'routing_parameter_jev_aborted', 'routing_parameter_jev_invalid_input', 'routing_parameter_jev_customer_verification_required',
  'routing_parameter_jev_auth_failed', 'routing_parameter_jev_permission_denied', 'routing_parameter_jev_rate_limited',
  'routing_parameter_jev_evaluation_failed', 'routing_evidence_unavailable', ...REGISTRATION_PREPARATION_REJECTION_CODES,
  // A typed domain code without a public explanation is still recorded by name.
  'allocation_environment_mismatch'])
test(`routing rejection ${rejectionCode} binds publication, replays once, and never creates a Run`, async () => {
  const { digestCanonicalCloneCborV1 } = await import('@xmatrix/protocol');
  const body = '@auto machine:missing inspect';
  const bodyHash = await digestCanonicalCloneCborV1(body);
  let saved;
  let allowed = true;
  let published = true;
  const db = database(query => {
    if (query.name === 'channel_space_directory_resolve_v2') return [{ channel_id: 'channel-1', space_id: 'space-1', shard_id: 'shard-0', placement_epoch: 1, entity_version: 4 }];
    if (query.name === 'space_placement_resolve_v1') return [activePlacementRow()];
    if (['channel_capability_runtime_new_work_v3', 'channel_capability_runtime_history_read_v3'].includes(query.name)) return allowed ? [channel] : [];
    if (query.name === 'runtime_initial_message_source_v7') return published ? [{ entity_version: 1, body_hash: bodyHash, timeline_sequence: 1 }] : [];
    if (query.name === 'runtime_agent_launches_envelope_v1') {
      return launchEnvelope({
        authorized: allowed,
        outcomes: saved ? [{ ...saved, command_id: 'routing-preflight:message', created_at: '2026-09-22T18:00:00Z', expires_at: '2026-09-23T18:00:00Z' }] : [],
      });
    }
    if (query.name === 'runtime_replay_read_v1') return saved ? [saved] : [];
    if (query.name === 'runtime_replay_upsert_v1') saved = { command_kind: query.values[3], request_digest: query.values[4], result_json: JSON.parse(query.values[5]) };
    return [];
  });
  const repository = new PostgresRuntimeRepository(db);
  const input = { channelId: 'channel-1', sourceMessageId: 'message', actorUserId: 'user-1',
    rejected: [{ sourceMention: '@auto machine:missing', code: rejectionCode,
      ...(rejectionCode === 'routing_parameter_invalid_answer' ? { answerFailure: {
        questionKey: 'workspace', issue: 'choice_not_offered', private: 'must-not-store' } } : {}),
      ...(rejectionCode === 'registration_harness_outdated' ? { tooOld: { program: 'Cursor CLI', version: '2025.09.12-4852336',
        minimumVersion: '2026.01.01', machineName: 'Laptop', update: 'cursor-agent update', private: 'must-not-store' } } : {}),
      routingDecision: {
      source: 'deterministic', evaluatedAt: '2026-09-22T18:00:00Z', candidateCount: 1, secret: 'must-not-store',
      rows: [{ harness: 'codex', machineId: 'machine-a', activeRuns: 1,
        maxConcurrent: 1, selected: false, excluded: ['machine_mismatch'],
        quotaObservation: { status: 'stale', observedAt: '2026-09-22T17:00:00Z', expiresAt: '2026-09-22T17:10:00Z', source: 'provider', token: 'must-not-store' } }] } }] };
  const value = await repository.recordRoutingRejections(input);
  const view = await repository.queryAgentLaunches({ requestId: 'view', actorUserId: 'user-1', channelId: 'channel-1', sourceMessageIds: ['message'] });
  assert.equal(view.rejections[0].code, rejectionCode);
  if (rejectionCode === 'routing_parameter_invalid_answer') assert.match(view.rejections[0].message,
    /"workspace" answer selected an option that was not offered/);
  if (rejectionCode === 'registration_harness_outdated') assert.equal(view.rejections[0].message,
    'Cursor CLI on Laptop is 2025.09.12, too old for xMatrix, which needs 2026.01.01 or later. ' +
    'Run "cursor-agent update" there, then try again. No launch was allocated.');
  assert.doesNotMatch(JSON.stringify(view.rejections), /must-not-store/);
  assert.equal(value.rejected[0].routingDecision.rows[0].quotaObservation.status, 'stale');
  assert.doesNotMatch(JSON.stringify(saved), /must-not-store/);
  assert.equal((await repository.recordRoutingRejections(input)).reused, true);
  assert.equal(db.calls.filter(call => call.name === 'runtime_replay_upsert_v1').length, 1);
  assert.equal(db.calls.some(call => call.name?.includes('run_create')), false);
  published = false;
  await assert.rejects(
    () => repository.recordRoutingRejections(input),
    error => error.code === 'invocation_source_unavailable' && /Source message changed/.test(error.message),
  );
  published = true; allowed = false;
  await assert.rejects(() => repository.recordRoutingRejections(input));
  assert.equal(db.calls.filter(call => call.name === 'runtime_replay_upsert_v1').length, 1);
});

test('an untyped rejection value is refused rather than stored', async () => {
  const repository = new PostgresRuntimeRepository(database(() => []));
  await assert.rejects(() => repository.recordRoutingRejections({ channelId: 'channel-1', sourceMessageId: 'message',
    actorUserId: 'user-1', rejected: [{ sourceMention: '@auto x', code: 'Provider said: token abc' }] }), /Invalid rejection code/);
});

test('resting-wake rejections store targetRef and commandPrefix separately and query back for the source message', async () => {
  let saved = null;
  let queriedCommandIds = [];
  const bodyHash = 'a'.repeat(64);
  const channel = { space_id: 'space-1', channel_id: 'channel-1', owner_user_id: 'user-1', visibility: 'private', archived_at: null };
  const db = database(query => {
    if (query.name === 'channel_space_directory_resolve_v2') return [{ channel_id: 'channel-1', space_id: 'space-1', shard_id: 'shard-0', placement_epoch: 1, entity_version: 4 }];
    if (query.name === 'space_placement_resolve_v1') return [activePlacementRow()];
    if (['channel_capability_runtime_new_work_v3', 'channel_capability_runtime_history_read_v3'].includes(query.name)) return [channel];
    if (query.name === 'runtime_initial_message_source_v7') return [{ entity_version: 1, body_hash: bodyHash, timeline_sequence: 7 }];
    if (query.name === 'runtime_replay_read_v1') return saved ? [saved] : [];
    if (query.name === 'runtime_replay_upsert_v1') {
      saved = { command_id: query.values[2], command_kind: query.values[3], request_digest: query.values[4], result_json: JSON.parse(query.values[5]) };
    }
    if (query.name === 'runtime_agent_launches_envelope_v1') {
      queriedCommandIds = query.values[10];
      return launchEnvelope({
        outcomes: saved && queriedCommandIds.includes(saved.command_id)
          ? [{ ...saved, created_at: '2026-12-03T12:00:02Z', expires_at: '2026-12-04T12:00:02Z' }]
          : [],
      });
    }
    return [];
  });
  const repository = new PostgresRuntimeRepository(db);
  await repository.recordRoutingRejections({
    commandPrefix: 'resting-wake-rejections',
    channelId: 'channel-1',
    sourceMessageId: 'norn:rtest123456:0',
    actorUserId: 'user-1',
    rejected: [{ sourceMention: '@claude:8', targetRef: 'claude', code: 'registration_disabled' }],
  });
  assert.equal(saved.command_id, 'resting-wake-rejections:norn:rtest123456:0');
  const view = await repository.queryAgentLaunches({
    requestId: 'view-wake',
    actorUserId: 'user-1',
    channelId: 'channel-1',
    sourceMessageIds: ['norn:rtest123456:0'],
  });
  assert.ok(queriedCommandIds.includes('resting-wake-rejections:norn:rtest123456:0'));
  assert.equal(view.rejections.length, 1);
  assert.equal(view.rejections[0].sourceMention, '@claude:8');
  assert.equal(view.rejections[0].targetRef, 'claude');
  assert.equal(view.rejections[0].code, 'registration_disabled');
  assert.match(view.rejections[0].message, /disabled in this Space/u);
});

for (const snapshotComplete of [false, true]) {
  test(`a ${snapshotComplete ? "full" : "partial"} snapshot ${snapshotComplete ? "retires" : "never retires"} an unreported Run`, async () => {
    const old = "2026-09-01T00:00:00.000Z";
    const db = lifecycleDatabase(undefined, {
      machine_lifecycle_snapshot_head_v2: [{ registry_sequence: 9 }],
      machine_lifecycle_snapshot_runs_v5: ["run-1", "run-2"].map((runId, index) => ({
        run_id: runId, status: "running", version: 3, updated_at: old, instance_id: `instance-${index + 1}`,
        instance_version: 2, instance_status: "online", channel_instance_id: `channel-1:${index + 1}`,
        metadata_json: { machineId: "machine-1", hostId: "host-1", executionKey: `execution-${index + 1}` } })),
      machine_lifecycle_head_advance_v1: [{ commit_sequence: 15 }],
    });
    const value = await new PostgresMachineLifecycleRepository(db).apply(machineReport(
      `snapshot-${snapshotComplete}`, "machine_run_snapshot", { type: "machine_run_snapshot", snapshotComplete,
        registryConnectionEpoch: 4, registrySequence: 9, capturedAt: new Date().toISOString(),
        runs: [{ runId: "run-1", executionKey: "execution-1", statusPhase: "turn_running" }] },
      { connectionEpoch: 4 }));
    const apply = db.calls.find(q => q.name === "machine_lifecycle_snapshot_apply_v1");
    assert.ok(apply);
    const progressUpdates = JSON.parse(apply.values[2]);
    const exitingRuns = JSON.parse(apply.values[3]);
    assert.deepEqual(exitingRuns.map(entry => entry.run_id), snapshotComplete ? ["run-2"] : []);
    assert.deepEqual(value.changedRunIds, snapshotComplete ? ["run-2"] : []);
    assert.equal(db.calls.some(q => q.name === "machine_lifecycle_snapshot_head_v2"), snapshotComplete);
    assert.deepEqual(progressUpdates.map(entry => entry.run_id), ["run-1"]);
    const commitWrite = db.calls.find(q => q.name === "machine_lifecycle_commit_write_v1");
    assert.equal(Date.parse(commitWrite.values[8]) - Date.parse(commitWrite.values[5]), 24 * 60 * 60 * 1_000,
      "a snapshot's replay keeps a day");
  });
}

test("machine_run_snapshot batches recent executions and multi-Run updates within the 12-round-trip budget", async () => {
  const old = "2026-09-01T00:00:00.000Z";
  const now = Date.now();
  const makeReport = (executionId, state, revision = 1) => ({
    executionId, revision, sourceCount: 1,
    sources: [{ channelId: "channel-1", messageId: `msg-${executionId}`, sequence: 1, entityVersion: 1, bodyHash: "a".repeat(64) }],
    state, startedAtMillis: now - 5_000, updatedAtMillis: now - 1_000,
    ...(state === "running" ? {} : { finishedAtMillis: now - 1_000 }),
  });
  const recent = (prefix) => Array.from({ length: 6 }, (_, index) => makeReport(`${prefix}-done-${index}`, "completed", 2));
  const priorTerminal = ["run-1", "run-2"].flatMap((runId, runIndex) =>
    recent(`r${runIndex + 1}`).map(report => ({
      run_id: runId, execution_id: report.executionId, binding_id: `bind-${runId}-${report.executionId}`,
      instance_id: `instance-${runIndex + 1}`, binding_digest: "b".repeat(64), report_digest: "c".repeat(64),
      revision: 2, state: "completed", source_message_id: report.sources[0].messageId,
      source_entity_version: 1, source_body_hash: "a".repeat(64), source_sequence: 1,
      source_count: 1, started_at_millis: report.startedAtMillis,
    })));
  const db = lifecycleDatabase(undefined, {
    machine_lifecycle_snapshot_head_v2: [{ registry_sequence: 12 }],
    machine_lifecycle_snapshot_runs_v5: [
      { run_id: "run-1", status: "running", version: 3, updated_at: old, instance_id: "instance-1",
        instance_version: 2, instance_status: "online", channel_instance_id: "channel-1:1", agent_name: "Codex",
        metadata_json: { machineId: "machine-1", hostId: "host-1", executionKey: "execution-1" } },
      { run_id: "run-2", status: "running", version: 4, updated_at: old, instance_id: "instance-2",
        instance_version: 2, instance_status: "online", channel_instance_id: "channel-1:2", agent_name: "Claude",
        metadata_json: { machineId: "machine-1", hostId: "host-1", executionKey: "execution-2" } },
      // Unreported resumable Run (interrupted -> keeps waits) and non-resumable Run (releases waits).
      { run_id: "run-3", status: "running", version: 5, updated_at: old, instance_id: "instance-3",
        instance_version: 2, instance_status: "online", channel_instance_id: "channel-1:3",
        metadata_json: { machineId: "machine-1", hostId: "host-1", executionKey: "execution-3", resumeSessionKey: "resume:1" } },
      { run_id: "run-4", status: "running", version: 6, updated_at: old, instance_id: "instance-4",
        instance_version: 2, instance_status: "online", channel_instance_id: "channel-1:4",
        metadata_json: { machineId: "machine-1", hostId: "host-1", executionKey: "execution-4" } },
      // Already terminal Run with stale online Instance.
      { run_id: "run-5", status: "completed", version: 7, updated_at: old, instance_id: "instance-5",
        instance_version: 2, instance_status: "online", channel_instance_id: "channel-1:5",
        metadata_json: { machineId: "machine-1", hostId: "host-1", executionKey: "execution-5" } },
    ],
    runtime_message_execution_prior_v3: priorTerminal,
    machine_lifecycle_snapshot_apply_v1: [{ run_id: "run-5" }],
    machine_lifecycle_head_advance_v1: [{ commit_sequence: 20 }],
  });
  let snapshotTxQueries = 0;
  const origTransaction = db.transaction;
  db.transaction = (context, callback) => origTransaction(context, (tx) => callback({
    async query(query) {
      if (context.operation === "runtime.machine-lifecycle.machine_run_snapshot") snapshotTxQueries += 1;
      return tx.query(query);
    },
  }));
  const snapshotCommand = machineReport(
    "snapshot-batched", "machine_run_snapshot", {
      type: "machine_run_snapshot", snapshotComplete: true,
      registryConnectionEpoch: 4, registrySequence: 12, capturedAt: new Date(now).toISOString(),
      runs: [
        { runId: "run-1", executionKey: "execution-1", statusPhase: "turn_running",
          taskExecution: { recentExecutions: recent("r1"), execution: makeReport("r1-live", "running") } },
        { runId: "run-2", executionKey: "execution-2", statusPhase: "turn_running",
          taskExecution: { recentExecutions: recent("r2"), execution: makeReport("r2-live", "running") } },
      ],
    }, { connectionEpoch: 4 });
  const value = await new PostgresMachineLifecycleRepository(db).apply(snapshotCommand);
  assert.deepEqual(value.changedRunIds, ["run-3", "run-4", "run-5"]);
  // One batched prior read for all 14 executions across both Runs, and one batched upsert for only the 2 active ones.
  const priorCalls = db.calls.filter(q => q.name === "runtime_message_execution_prior_v3");
  assert.equal(priorCalls.length, 1);
  assert.equal(priorCalls[0].values[0].length, 14);
  const upsertCalls = db.calls.filter(q => q.name === "runtime_message_execution_upsert_v5");
  assert.equal(upsertCalls.length, 1);
  assert.deepEqual(JSON.parse(upsertCalls[0].values[0]).map(entry => entry.execution_id), ["r1-live", "r2-live"]);
  // One batched Run/Instance update and one batched wait release.
  assert.equal(db.calls.filter(q => q.name === "machine_lifecycle_snapshot_apply_v1").length, 1);
  const waitCalls = db.calls.filter(q => q.name === "message_attention_release_waits_v2");
  assert.equal(waitCalls.length, 1);
  assert.deepEqual(waitCalls[0].values[3], ["instance-4"]);
  // BEGIN + SQL queries + COMMIT for the entire machine_run_snapshot transaction must stay within 12 round trips.
  assert.ok(snapshotTxQueries + 2 <= 12,
    `runtime.machine-lifecycle.machine_run_snapshot used ${snapshotTxQueries + 2} round trips (budget 12)`);

  // Replaying the same commandId returns the stored result via the combined channel+replay read without re-applying;
  // reusing the commandId for a different payload fails with idempotency_mismatch.
  const commitWrite = db.calls.find(q => q.name === "machine_lifecycle_commit_write_v1");
  const replayDb = database(query => placedChannel(query, { dedicated: true })
    ?? (query.name === "machine_lifecycle_channel_v3" ? [{
      channel_id: "channel-1", space_id: "space-1",
      replay_request_digest: commitWrite.values[7],
      replay_result_json: JSON.parse(commitWrite.values[4]),
    }] : []));
  const replayed = await new PostgresMachineLifecycleRepository(replayDb).apply(snapshotCommand);
  assert.equal(replayed.reused, true);
  assert.deepEqual(replayed.changedRunIds, ["run-3", "run-4", "run-5"]);
  assert.equal(replayDb.calls.some(q => q.name === "machine_lifecycle_snapshot_runs_v5"), false);
  await assert.rejects(() => new PostgresMachineLifecycleRepository(replayDb).apply(machineReport(
    "snapshot-batched", "machine_run_snapshot", { type: "machine_run_snapshot", snapshotComplete: false, runs: [] },
    { connectionEpoch: 4 })), error => error.code === "idempotency_mismatch");
});

test("Instance quota persistence uses its Run binding and leaves no per-Instance quota copy", async () => {
  const db = database(query => {
    if (query.name === "space_placement_resolve_v1") return [{ space_id: "space-1", shard_id: "shard-0",
      placement_epoch: 1, state: "active", target_shard_id: null, plan_class: "shared" }];
    if (query.name === "runtime_instance_presentation_v6") return [{ instance_id: "instance-1", run_id: "bound-run" }];
    if (query.name === "runtime_instance_quota_binding_v1") {
      assert.deepEqual(query.values, ["bound-run", "space-1"]);
      return [{ owner_user_id: "owner", machine_id: "bound-machine", harness: "claude" }];
    }
    return [];
  });
  const result = await new PostgresRuntimeRepository(db).recordInstancePresentation({ requestId: "observe",
    actorUserId: "owner", spaceId: "space-1", instanceId: "instance-1", at: new Date().toISOString(),
    presentation: { model: "m", usage: { totalTokens: 7, contextUsedTokens: 3, quotaSource: "provider_api", quotaUsages: [{ percent: 100 }] } } });
  assert.deepEqual(result.registration, { ownerUserId: "owner", machineId: "bound-machine", harness: "claude" });
  const write = db.calls.find(query => query.name === "runtime_instance_presentation_v6");
  assert.deepEqual(JSON.parse(write.values[1]), { model: "m", usage: { totalTokens: 7, contextUsedTokens: 3 } });
  assert.equal(write.values[4], "owner");
});

/** Shared presentation write fixture for HUB-FD / HUB-FP recovery cases. */
function presentationWriteInput(requestId) {
  return {
    requestId, actorUserId: "owner", spaceId: "space-1", instanceId: "instance-1",
    at: new Date().toISOString(), presentation: { model: "m", usage: { totalTokens: 7 } },
  };
}

/** Placement + presentation write, with optional write/binding hooks for recovery cases. */
function presentationWriteDatabase({ onWrite, onBinding } = {}) {
  return database(query => {
    if (query.name === "space_placement_resolve_v1") return [activePlacementRow()];
    if (query.name === "runtime_instance_presentation_v6") {
      if (onWrite) return onWrite();
      return [{ instance_id: "instance-1", run_id: "bound-run" }];
    }
    if (query.name === "runtime_instance_quota_binding_v1") {
      if (onBinding) return onBinding();
      return [{ owner_user_id: "owner", machine_id: "bound-machine", harness: "claude" }];
    }
    return [];
  });
}

// HUB-FD: recordInstancePresentation hit 55P03 lock timeout on runtime_instance_presentation_v6
// with no lock-timeout replay; its database-only write must replay once on 55P03 (and bound at 2
// attempts), never replay non-55P03 answered errors, and run its quota-binding read as single_read.
test("recordInstancePresentation replays once on 55P03 lock timeout and uses single_read for quota binding (HUB-FD)", async () => {
  const input = presentationWriteInput("pres-retry");
  let attempts = 0;
  const recovering = presentationWriteDatabase({
    onWrite: () => {
      attempts += 1;
      if (attempts === 1) throw Object.assign(new Error("canceling statement due to lock timeout"), { code: "55P03" });
      return [{ instance_id: "instance-1", run_id: "bound-run" }];
    },
  });
  const ok = await new PostgresRuntimeRepository(recovering).recordInstancePresentation(input);
  assert.equal(ok.recorded, true);
  assert.equal(attempts, 2);
  const quotaContext = recovering.calls.find(entry => entry.context?.operation === "runtime.instance.quota-binding")?.context;
  assert.equal(quotaContext?.statement, "single_read");

  let exhaustedAttempts = 0;
  const exhausted = presentationWriteDatabase({
    onWrite: () => {
      exhaustedAttempts += 1;
      throw Object.assign(new Error("canceling statement due to lock timeout"), { code: "55P03" });
    },
  });
  await assert.rejects(() => new PostgresRuntimeRepository(exhausted).recordInstancePresentation(input),
    error => error.code === "55P03");
  assert.equal(exhaustedAttempts, 2, "55P03 replay is bounded to one retry");

  let rejectedAttempts = 0;
  const answered = presentationWriteDatabase({
    onWrite: () => {
      rejectedAttempts += 1;
      throw Object.assign(new Error("check violation"), { code: "23514" });
    },
  });
  await assert.rejects(() => new PostgresRuntimeRepository(answered).recordInstancePresentation(input),
    error => error.code === "23514");
  assert.equal(rejectedAttempts, 1, "answered non-55P03 errors are never replayed");
});

// HUB-FP / HUB-CE: presentation write already committed; a lost wire or answered
// 53300 on the lock-free quota-binding single_read must still answer recorded,
// without a registration — never undo the write. SQL defects still surface.
test("recordInstancePresentation keeps a committed write when quota-binding meets an outage (HUB-FP)", async () => {
  const input = presentationWriteInput("pres-quota-outage");
  const terminated = presentationWriteDatabase({
    onBinding: () => { throw new Error("Connection terminated unexpectedly"); },
  });
  const soft = await new PostgresRuntimeRepository(terminated).recordInstancePresentation(input);
  assert.equal(soft.recorded, true);
  assert.equal(soft.registration, undefined);
  assert.ok(terminated.calls.some(entry => entry.name === "runtime_instance_presentation_v6"));
  assert.ok(terminated.calls.some(entry => entry.context?.operation === "runtime.instance.quota-binding"));

  const capacity = presentationWriteDatabase({
    onBinding: () => {
      throw Object.assign(new Error("remaining connection slots are reserved for roles with the SUPERUSER attribute"),
        { code: "53300" });
    },
  });
  const softCapacity = await new PostgresRuntimeRepository(capacity).recordInstancePresentation(input);
  assert.equal(softCapacity.recorded, true);
  assert.equal(softCapacity.registration, undefined);

  const defect = presentationWriteDatabase({
    onBinding: () => { throw Object.assign(new Error("check violation"), { code: "23514" }); },
  });
  await assert.rejects(() => new PostgresRuntimeRepository(defect).recordInstancePresentation(input),
    error => error.code === "23514");
});

// HUB-C9 / HUB-CE / HUB-FN: machine reachability reprojection and non-quota presence
// writes pass observeQuota: false so cached usage never fires redundant quota-binding
// reads or registration quota pool locks.
test("recordInstancePresentation skips quota-binding read when observeQuota is false (HUB-CE)", async () => {
  const db = presentationWriteDatabase();
  const result = await new PostgresRuntimeRepository(db).recordInstancePresentation({
    ...presentationWriteInput("pres-skip-quota"),
    observeQuota: false,
  });
  assert.equal(result.recorded, true);
  assert.equal(result.registration, undefined);
  assert.ok(db.calls.some(entry => entry.name === "runtime_instance_presentation_v6"));
  assert.equal(db.calls.some(entry => entry.name === "runtime_instance_quota_binding_v1"), false);
});

// XMATRIX-HUB-G6: markRunResting is database-only and locks data.runs FOR UPDATE.
// A 55P03 lock timeout or pre-COMMIT connection loss aborts cleanly before COMMIT,
// so it must replay once on a fresh checkout (bounded to 2 attempts), never replay
// answered non-55P03 errors, and sample lock waits on runtime_idle_sleep_run_lock_v1.
test("markRunResting replays once on 55P03 and pre-COMMIT loss, never replays answered errors, and samples lock waits (XMATRIX-HUB-G6)", async () => {
  const dueAt = new Date("2026-12-15T12:00:00.000Z");
  const input = {
    requestId: "rest-retry",
    actorUserId: "owner",
    runId: "channel-1:1#1",
    channelId: "channel-1",
    resting: true,
    windowMs: 30 * 60 * 1000,
  };
  const makeDb = (onLock) => database((query) => placedChannel(query) ?? (
    query.name === "runtime_idle_sleep_run_lock_v1" ? onLock()
      : query.name === "runtime_idle_sleep_mark_v2" ? [{ idle_sleep_at: dueAt }]
        : []
  ));
  const resumableRow = [{
    status: "running",
    metadata_json: { machineId: "m1", executionKey: "e1", resumeSessionKey: "s1" },
    idle_sleep_at: null,
  }];

  let lockAttempts = 0;
  const recoveringLock = makeDb(() => {
    lockAttempts += 1;
    if (lockAttempts === 1) throw Object.assign(new Error("canceling statement due to lock timeout"), { code: "55P03" });
    return resumableRow;
  });
  const recovered = await new PostgresRuntimeRepository(recoveringLock).markRunResting(input);
  assert.deepEqual(recovered, { idleSleepAt: dueAt.toISOString(), started: true });
  assert.equal(lockAttempts, 2);

  let wireAttempts = 0;
  const recoveringWire = makeDb(() => {
    wireAttempts += 1;
    if (wireAttempts === 1) throw new Error("Connection terminated unexpectedly");
    return resumableRow;
  });
  const recoveredWire = await new PostgresRuntimeRepository(recoveringWire).markRunResting(input);
  assert.deepEqual(recoveredWire, { idleSleepAt: dueAt.toISOString(), started: true });
  assert.equal(wireAttempts, 2);

  let exhaustedAttempts = 0;
  const exhausted = makeDb(() => {
    exhaustedAttempts += 1;
    throw Object.assign(new Error("canceling statement due to lock timeout"), { code: "55P03" });
  });
  await assert.rejects(() => new PostgresRuntimeRepository(exhausted).markRunResting(input),
    error => error.code === "55P03");
  assert.equal(exhaustedAttempts, 2, "55P03 replay is bounded to one retry");

  let rejectedAttempts = 0;
  const answered = makeDb(() => {
    rejectedAttempts += 1;
    throw Object.assign(new Error("check violation"), { code: "23514" });
  });
  await assert.rejects(() => new PostgresRuntimeRepository(answered).markRunResting(input),
    error => error.code === "23514");
  assert.equal(rejectedAttempts, 1, "answered non-55P03 errors are never replayed");

  const options = {
    connectionString: "postgres://fixture",
    lockTimeoutMs: 2_000,
    clientFactory() { throw new Error("sample must not open before the wait"); },
  };
  const finish = watchPostgresLockWait("runtime_idle_sleep_run_lock_v1", 42, options);
  assert.equal(typeof finish, "function");
  assert.equal(await finish(), undefined);
  assert.equal(watchPostgresLockWait("runtime_idle_sleep_run_lock_v1", undefined, options), undefined);

  let sampledConfig;
  const finishSampled = watchPostgresLockWait("runtime_idle_sleep_run_lock_v1", 42, {
    connectionString: "postgres://fixture:6432/xmatrix_prod",
    lockTimeoutMs: 2,
    clientFactory(config) {
      sampledConfig = config;
      return {
        on() {},
        async connect() {},
        async query() { return { rows: [] }; },
        async end() {},
      };
    },
  });
  assert.equal(typeof finishSampled, "function");
  await new Promise((resolve) => setTimeout(resolve, 20));
  const result = await finishSampled();
  assert.deepEqual(result, { status: "missing", blockers: [] });
  assert.equal(sampledConfig?.application_name, "xmatrix-lock-diagnostic");
  assert.equal(sampledConfig?.connectionTimeoutMillis, 250);
  assert.equal(sampledConfig?.query_timeout, 250);
  assert.equal(sampledConfig?.statement_timeout, undefined,
    "PgBouncer :6432 rejects libpq startup statement_timeout (08P01)");
});

test("invocation history exposes the same-channel handoff edge and the resumed model", async () => {
  const launch = { ...connectedLaunch(), instance_id: "channel-1:2",
    run_metadata_json: { handoffSourceInstanceId: "channel-1:1" } };
  const source = { schemaVersion: 1, kind: "reborn", sourceMessageId: "message-1", sourceMessageVersion: 1,
    sourceMention: "@Alpha:2", sourceInstanceId: launch.instance_id, sourceRunId: launch.run_id,
    sourceName: "Alpha", sourceOrdinal: 2, targetInstanceId: launch.instance_id };
  const continuation = { ...launch, run_id: "run-2", invocation_source_json: source, run_status: "running",
    run_metadata_json: { preferredRuntimeModel: "resumed" } };
  const db = database(query => placedChannel(query) ?? (query.name === "runtime_agent_launches_envelope_v1"
    ? launchEnvelope({ launches: [launch, { ...launch, launch_id: "other",
      run_metadata_json: { handoffSourceInstanceId: "another-channel:1" } }], continuations: [continuation] }) : []));
  const page = await new PostgresRuntimeRepository(db).queryAgentLaunches({
    requestId: "handoff-history", channelId: "channel-1", sourceMessageIds: ["message-1"], actorUserId: "user-1",
  });
  assert.deepEqual(page.launches.map(item => item.handoffSourceInstanceId), ["channel-1:1", undefined]);
  assert.equal(page.continuations[0].targetModel, "resumed");
});
