import assert from "node:assert/strict";
import test from "node:test";
import { PostgresAgentChannelAccessRepository, requireAgentChannelAccess } from "../dist/index.js";
import { activePlacementRow, placedChannel, recordingDatabase } from "./recording-database.fixture.mjs";
import { wireRecoveryDatabase } from "./wire-recovery.fixture.mjs";

const reached = new Error("reached registration admission");

function fakeTx(rows) {
  const calls = [];
  return { calls, query: async query => {
    calls.push(query);
    if (query.name === "run_registration_access_binding_check_v1") throw reached;
    return rows[query.name] ?? [];
  } };
}

const input = { spaceId: "space", channelId: "channel", agentId: "instance", capability: "content_history_read",
  runProof: { runId: "run", instanceId: "instance", executionKey: "execution" } };
const liveRun = { owner_user_id: "owner", channel_id: "channel", instance_channel_id: "channel", status: "running",
  metadata_json: { executionKey: "execution", identityKind: "instance" } };

test("a Run reaches its registration admission as its Instance", async () => {
  const tx = fakeTx({ agent_channel_registered_run_access_v2: [liveRun] });
  await assert.rejects(() => requireAgentChannelAccess(tx, input), error => error === reached);
  const registered = tx.calls.find(call => call.name === "agent_channel_registered_run_access_v2");
  assert.deepEqual(registered.values, ["run", "instance", "space", "instance"]);
});

test("a Run without a registration binding is forbidden", async () => {
  await assert.rejects(() => requireAgentChannelAccess(fakeTx({}), input),
    error => error.code === "agent_run_forbidden" && error.reason === "run_missing");
});

test("XMATRIX-HUB-F0: agent channel access names the refusing Run fence", async () => {
  for (const [row, expected] of [
    [{ ...liveRun, status: "stopped" }, "run_not_live"],
    [{ ...liveRun, metadata_json: { ...liveRun.metadata_json, instanceDeletion: { at: "2026-12-01T00:00:00Z" } } }, "instance_deleted"],
    [{ ...liveRun, metadata_json: { ...liveRun.metadata_json, instanceHandoff: { to: "instance-2" } } }, "instance_handed_off"],
    [{ ...liveRun, metadata_json: { ...liveRun.metadata_json, executionCancellation: { at: "2026-12-01T00:00:00Z" } } }, "execution_cancelled"],
    [{ ...liveRun, metadata_json: { executionKey: "other" } }, "execution_key_mismatch"],
  ]) {
    await assert.rejects(() => requireAgentChannelAccess(fakeTx({ agent_channel_registered_run_access_v2: [row] }), input),
      error => error.code === "agent_run_forbidden" && error.reason === expected, expected);
  }
});

const placedFence = {
  __xmatrix_fence_shard_id: "shard-0",
  __xmatrix_fence_placement_epoch: 1,
  __xmatrix_fence_state: "active",
  __xmatrix_fence_target_shard_id: null,
};

function placedRow(row) {
  return [{ ...placedFence, __xmatrix_read_row: true, ...row }];
}

test("XMATRIX-HUB-J2: agent.channel.access runs lock-free placed single_read on one session without BEGIN/COMMIT", async () => {
  const db = recordingDatabase(query => {
    const routed = placedChannel(query);
    if (routed) return routed;
    if (query.name === "agent_channel_registered_run_access_v2") {
      return [{ ...liveRun, channel_id: "channel-1", instance_channel_id: "channel-1" }];
    }
    return [];
  });
  await assert.rejects(() => new PostgresAgentChannelAccessRepository(db).check({
    requestId: "req-1", channelId: "channel-1", agentId: "instance", runProof: input.runProof,
  }), error => error.code === "registration_run_admission_missing");
  const contexts = db.calls.filter(entry => entry.context).map(entry => entry.context);
  assert.ok(contexts.length >= 4);
  assert.ok(contexts.every(context => context.statement === "single_read"), "every preflight read skips BEGIN/COMMIT");
  const placedContexts = contexts.filter(context => context.placement);
  assert.ok(placedContexts.length >= 2);
  assert.ok(placedContexts.every(context => context.operation === "agent.channel.access" && context.placement.shardId === "shard-0"));
  assert.equal(db.sessionOpens, 1);
  assert.equal(db.sessionCloses, 1);
});

test("XMATRIX-HUB-EN/J2: agent.channel.access replays an origin disconnect per single_read without COMMIT", async () => {
  const lost = Object.assign(new Error("Connection to the origin database was lost."), { code: "08006" });
  const { database, pools } = wireRecoveryDatabase("run_access", [lost], {
    shardId: "shard-0",
    phaseForQuery: text => (text.includes("FROM data.runs r JOIN data.instances i") ? "run_access" : "other"),
    rowsForQuery: text => {
      if (text.includes("FROM control.channel_space_routes")) {
        return [{ channel_id: "channel-1", space_id: "space-1", shard_id: "shard-0", placement_epoch: 1, entity_version: 4 }];
      }
      if (text.includes("FROM control.space_placement WHERE space_id = $1")) return [activePlacementRow()];
      if (text.includes("FROM data.runs r JOIN data.instances i")) {
        return placedRow({ ...liveRun, channel_id: "channel-1", instance_channel_id: "channel-1" });
      }
      if (text.includes("FROM data.run_agent_registrations b JOIN data.runs r")) {
        return placedRow({
          space_id: "space-1", owner_user_id: "owner", machine_id: "machine-1", harness: "codex",
          actor_user_id: "owner", requested_json: { workspaces: [], models: [], capabilities: [] },
          grant_revision: 1, grant_execution_revision: 1, policy_revision: 1, policy_execution_revision: 1,
          allocation_id: "alloc-1", authorization_digest: "digest-1",
        });
      }
      if (text.includes("FROM data.channels c")) {
        return placedRow({ channel_id: "channel-1", space_id: "space-1", mode: "open", metadata_json: {}, version: 1 });
      }
      if (text.includes("FROM data.space_members")) {
        return placedRow({ user_id: "owner", role: "owner" });
      }
      if (text.includes("FROM data.space_agent_registration_access")) {
        return placedRow({
          grant_state: "active", grant_revision: 1, grant_execution_revision: 1,
          grant_limits: { workspaces: [], models: [], capabilities: [] },
          policy_state: "enabled", policy_revision: 1, policy_execution_revision: 1,
          policy_limits: { workspaces: [], models: [], capabilities: [] },
        });
      }
      return [];
    },
  });
  await new PostgresAgentChannelAccessRepository(database).check({
    requestId: "req-2", channelId: "channel-1", agentId: "instance", runProof: input.runProof,
  });
  assert.equal(pools.length, 1);
  assert.equal(pools[0].ended, true);
  assert.deepEqual(pools[0].releases, [true, false], "dropped connection is destroyed and replaced on a fresh checkout");
  assert.ok(pools[0].queries.every(sql => !/^(BEGIN|COMMIT)/u.test(sql)), "lock-free preflight never emits BEGIN or COMMIT");
  assert.equal(
    pools[0].queries.filter(sql => sql.includes("FROM data.runs r JOIN data.instances i")).length,
    2,
    "the dropped read replayed once on the fresh checkout",
  );
});
