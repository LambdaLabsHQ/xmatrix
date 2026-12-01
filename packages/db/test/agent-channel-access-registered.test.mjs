import assert from "node:assert/strict";
import test from "node:test";
import { PostgresAgentChannelAccessRepository, requireAgentChannelAccess } from "../dist/index.js";
import { placedChannel, recordingDatabase } from "./recording-database.fixture.mjs";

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

test("XMATRIX-HUB-EN: agent.channel.access replays a connection dropped during SQL on a fresh session", async () => {
  let dropped = false;
  const db = recordingDatabase(query => {
    const routed = placedChannel(query);
    if (routed) return routed;
    if (query.name === "agent_channel_registered_run_access_v2") {
      if (!dropped) {
        dropped = true;
        throw Object.assign(new Error("Connection to the origin database was lost."), { code: "08006" });
      }
      return [{ ...liveRun, channel_id: "channel-1", instance_channel_id: "channel-1" }];
    }
    return [];
  });
  await assert.rejects(() => new PostgresAgentChannelAccessRepository(db).check({
    requestId: "req-1", channelId: "channel-1", agentId: "instance", runProof: input.runProof,
  }), error => error.code === "registration_run_admission_missing");
  assert.equal(db.sessionOpens, 2, "the dropped read replayed once on a fresh session and stopped on the answered 403");
  assert.equal(db.sessionCloses, 2);
});
