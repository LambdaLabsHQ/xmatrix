import { connectionString as url, integration, postgresDatabase } from "./postgres-database.fixture.mjs";
import assert from "node:assert/strict";
import { Client } from "pg";
import { COMMAND_RESULT_ANNOTATION_NAMESPACE } from "@xmatrix/protocol";
import { PostgresMessageRepository } from "../dist/message-control.js";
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
      },
    });
    await repo.recordActiveRunPendingChoice({
      commandId: `${id}:q2`,
      channelId: channel,
      instanceId,
      kind: "effort",
      selected: "high",
      sourceMessageId: "msg-cmd-1",
      receipt: {
        switchRequestId: "sw-req-2",
        sourceMessageId: "msg-cmd-1",
        target: "claude:1",
        previousValue: "medium",
      },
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

    // Consuming a superseded effort switch deletes its receipt entry AND clears wakeRuntimeEffort.
    const consumedEffort = await repo.consumeActiveRunPendingSwitchReceipt({
      commandId: `${id}:consume-effort`,
      channelId: channel,
      instanceId,
      switchRequestId: "sw-req-2",
      kind: "effort",
      selected: "high",
    });
    assert.equal(consumedEffort?.sourceMessageId, "msg-cmd-1");
    assert.equal(consumedEffort?.previousValue, "medium");
    const [afterEffortConsume] = (await sql(`SELECT metadata_json FROM data.runs WHERE run_id = $1`, [runId])).rows;
    assert.equal(afterEffortConsume.metadata_json.wakeRuntimeEffort, undefined);
    assert.equal(afterEffortConsume.metadata_json.pendingControlSwitches["sw-req-2"], undefined);

    // Atomic patchSystemAnnotation on a message with two queued switches preserves both settlements.
    const msgId = `msg-cmd-1`;
    await sql(
      `INSERT INTO data.messages (space_id,channel_id,message_id,timeline_sequence,entity_version,author_kind,author_id,message_kind,content_hash,payload_kind,payload_ref,sent_at,updated_at,created_at,search_rank_sequence,payload_bundle_base64,body_hash,sender_snapshot_digest,record_digest,annotations_json,reactions_json,attachments_json)
       VALUES ($1,$2,$3,1,1,'user',$4,'message','hash','inline','inline',now(),now(),now(),$3,'e30=','h','s','r','[]'::jsonb,'[]'::jsonb,'[]'::jsonb)`,
      [space, channel, msgId, owner],
    );
    const msgRepo = new PostgresMessageRepository(database, {
      resolveSpacePlacement: async () => ({ spaceId: space, shardId: "shard-0", placementEpoch: 1 }),
    });
    const annotationId = `${COMMAND_RESULT_ANNOTATION_NAMESPACE}:${msgId}:controls`;
    const patchMsg = (suffix, transform) => msgRepo.patchSystemAnnotation({
      requestId: `${id}:${suffix}`,
      spaceId: space,
      channelId: channel,
      messageId: msgId,
      namespace: COMMAND_RESULT_ANNOTATION_NAMESPACE,
      annotationId,
      transform,
    });
    await patchMsg("ann-init", () => ({
      controls: [
        { kind: "model", target: "claude:1", status: "switched", selected: "claude-opus-4-6", nextTurn: true },
        { kind: "effort", target: "claude:1", status: "switched", selected: "high", nextTurn: true },
      ],
    }));
    await patchMsg("ann-model", (prev) => ({
      controls: prev.controls.map((c) => c.kind === "model" ? { kind: "model", target: c.target, status: "switched", selected: "claude-opus-4-6", summary: "已切到 claude-opus-4-6" } : c),
    }));
    await patchMsg("ann-effort", (prev) => ({
      controls: prev.controls.map((c) => c.kind === "effort" ? { kind: "effort", target: c.target, status: "switched", selected: "high", summary: "已切到 high" } : c),
    }));
    const [msgRow] = (await sql(`SELECT annotations_json FROM data.messages WHERE message_id = $1`, [msgId])).rows;
    const settledControls = msgRow.annotations_json[0].payload.controls;
    assert.equal(settledControls[0].summary, "已切到 claude-opus-4-6");
    assert.equal(settledControls[0].nextTurn, undefined);
    assert.equal(settledControls[1].summary, "已切到 high");
    assert.equal(settledControls[1].nextTurn, undefined);
  } finally {
    await setup.end();
  }
});
