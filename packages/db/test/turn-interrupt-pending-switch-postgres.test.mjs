import { connectionString as url, integration, postgresDatabase } from "./postgres-database.fixture.mjs";
import assert from "node:assert/strict";
import { Client } from "pg";
import { PostgresRegistrationRebornRepository } from "../dist/registration-reborn.js";

integration("active busy-queued model/effort choice persists across sleep/crash and settles receipt on consumption", async () => {
  const setup = new Client({ connectionString: url });
  await setup.connect();
  const sql = (text, values) => setup.query(text, values);
  const id = `pending-switch-${process.pid}-${Date.now()}`;
  const space = `space-${id}`;
  const channel = `channel-${id}`;
  const owner = `human-${id}`;
  const instanceId = `${channel}:1`;
  const runId = `${instanceId}#1`;
  try {
    await sql(`INSERT INTO control.postgres_shards VALUES ('shard-0','active','shard-0',now(),now()) ON CONFLICT DO NOTHING`);
    await sql(
      `INSERT INTO control.space_placement (space_id,shard_id,placement_epoch,state,plan_class,created_at,updated_at)
       VALUES ($1,'shard-0',1,'active','standard',now(),now())`,
      [space],
    );
    await sql(
      `INSERT INTO control.channel_space_directory (channel_id,space_id,updated_at) VALUES ($1,$2,now())`,
      [channel, space],
    );
    await sql(
      `INSERT INTO data.space_control_heads (space_id,commit_sequence,updated_at) VALUES ($1,0,now())`,
      [space],
    );
    await sql(
      `INSERT INTO data.channels (channel_id,space_id,name,name_key,mode,search_rank_sequence,version,created_at,updated_at,metadata_json)
       VALUES ($1,$2,$1,$1,'open',$1,1,now(),now(),'{}')`,
      [channel, space],
    );
    await sql(
      `INSERT INTO data.runs (run_id,owner_user_id,channel_id,status,version,metadata_json,created_at,updated_at)
       VALUES ($1,$2,$3,'running',1,$4::jsonb,now(),now())`,
      [runId, owner, channel, JSON.stringify({ agentName: "claude", machineId: "mach-1", executionKey: "ek-1" })],
    );
    await sql(
      `INSERT INTO data.instances (instance_id,run_id,channel_id,channel_instance_id,status,rest_state,version,created_at,updated_at)
       VALUES ($1,$2,$3,1,'busy',NULL,1,now(),now())`,
      [instanceId, runId, channel],
    );

    const database = postgresDatabase(setup);
    const repo = new PostgresRegistrationRebornRepository(database, database, {
      spaceId: space,
      shardId: "shard-0",
      placementEpoch: 1,
    });
    await repo.recordActiveRunPendingChoice({
      commandId: `${id}:q1`,
      channelId: channel,
      instanceId,
      kind: "model",
      selected: "claude-opus-4-6",
      sourceMessageId: "msg-cmd-1",
      receipt: {
        switchRequestId: "sw-req-1",
        sourceMessageId: "msg-cmd-1",
        target: "claude:1",
        previousValue: "claude-sonnet-4-6",
        outcomes: [{ kind: "model", target: "claude:1", status: "switched", selected: "claude-opus-4-6", nextTurn: true }],
      },
    });
    await repo.recordActiveRunPendingChoice({
      commandId: `${id}:q2`,
      channelId: channel,
      instanceId,
      kind: "effort",
      selected: "high",
    });

    const [afterRecord] = (await sql(`SELECT metadata_json FROM data.runs WHERE run_id = $1`, [runId])).rows;
    assert.equal(afterRecord.metadata_json.wakeRuntimeModel, "claude-opus-4-6");
    assert.equal(afterRecord.metadata_json.wakeRuntimeModelSource, "msg-cmd-1");
    assert.equal(afterRecord.metadata_json.wakeRuntimeEffort, "high");
    assert.equal(afterRecord.metadata_json.pendingControlSwitches["sw-req-1"].sourceMessageId, "msg-cmd-1");

    // If the Instance sleeps before the turn boundary, switchTargetFacts reads the persisted wakeModel & wakeRuntimeEffort.
    await sql(`UPDATE data.runs SET status = 'exited' WHERE run_id = $1`, [runId]);
    await sql(`UPDATE data.instances SET rest_state = 'sleeping' WHERE instance_id = $1`, [instanceId]);
    const factsWhileAsleep = await repo.switchTargetFacts({
      commandId: `${id}:facts`,
      channelId: channel,
      ordinal: 1,
    });
    assert.equal(factsWhileAsleep?.state, "asleep");
    assert.equal(factsWhileAsleep?.wakeModel, "claude-opus-4-6");
    assert.equal(factsWhileAsleep?.currentEffort, "high");

    // Restore active run and verify consumption at turn boundary returns receipt and clears wakeRuntimeModel.
    await sql(`UPDATE data.runs SET status = 'running' WHERE run_id = $1`, [runId]);
    await sql(`UPDATE data.instances SET rest_state = NULL WHERE instance_id = $1`, [instanceId]);
    const consumed = await repo.consumeActiveRunPendingSwitchReceipt({
      commandId: `${id}:consume`,
      channelId: channel,
      instanceId,
      switchRequestId: "sw-req-1",
      kind: "model",
      selected: "claude-opus-4-6",
    });
    assert.equal(consumed?.sourceMessageId, "msg-cmd-1");
    assert.equal(consumed?.previousValue, "claude-sonnet-4-6");
    assert.equal(consumed?.target, "claude:1");

    const [afterConsume] = (await sql(`SELECT metadata_json FROM data.runs WHERE run_id = $1`, [runId])).rows;
    assert.equal(afterConsume.metadata_json.wakeRuntimeModel, undefined);
    assert.equal(afterConsume.metadata_json.pendingControlSwitches["sw-req-1"], undefined);
    assert.equal(afterConsume.metadata_json.wakeRuntimeEffort, "high");

    // Clearing effort removes wakeRuntimeEffort.
    await repo.clearActiveRunPendingChoice({
      commandId: `${id}:clear-effort`,
      channelId: channel,
      instanceId,
      kind: "effort",
    });
    const [afterClear] = (await sql(`SELECT metadata_json FROM data.runs WHERE run_id = $1`, [runId])).rows;
    assert.equal(afterClear.metadata_json.wakeRuntimeEffort, undefined);
  } finally {
    await setup.end();
  }
});
