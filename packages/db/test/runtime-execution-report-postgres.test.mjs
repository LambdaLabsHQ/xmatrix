import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";

import { createAuthorityDatabase } from "../dist/index.js";
import { acknowledgeMachineExecution, messageExecutionsSelectSql, serializeMessageExecutionRows } from "../dist/runtime-message-executions.js";
import { integration, isolatedPostgres, seedTestSpacePlacement } from "./postgres-database.fixture.mjs";

async function seedExecutionRun(client, { harness = "codex", launchPadding = 0 } = {}) {
  const sql = (text, values) => client.query(text, values);
  await seedTestSpacePlacement(client, "space", new Date().toISOString());
  await sql(`INSERT INTO data.spaces(space_id,owner_user_id,name,search_rank_sequence,version,created_at,updated_at)
    VALUES ('space','owner','Test','space',1,now(),now())`);
  await sql(`INSERT INTO data.channels(channel_id,space_id,name,name_key,mode,search_rank_sequence,version,created_at,updated_at)
    VALUES ('channel','space','Channel','channel','open','channel',1,now(),now())`);
  await sql(`INSERT INTO data.agent_registrations VALUES ('owner','machine',$1,1,now(),now())`, [harness]);
  await sql(`INSERT INTO data.space_agent_registrations
    VALUES ('space','owner','machine',$1,$1,'{}',1,now(),now())`, [harness]);
  const metadata = launchPadding > 0
    ? { executionKey: "execution-key", machineId: "machine", launch: "x".repeat(launchPadding) }
    : { executionKey: "execution-key", machineId: "machine" };
  await sql(`INSERT INTO data.runs(run_id,owner_user_id,channel_id,status,version,metadata_json,created_at,updated_at)
    VALUES ('channel:1#1','owner','channel','running',1,$1::jsonb,now(),now())`, [JSON.stringify(metadata)]);
  await sql(`INSERT INTO data.instances(instance_id,run_id,channel_id,channel_instance_id,status,version,created_at,updated_at)
    VALUES ('channel:1','channel:1#1','channel',1,'online',1,now(),now())`);
  await sql(`INSERT INTO data.run_agent_registrations(run_id,space_id,owner_user_id,machine_id,harness,
    actor_user_id,allocation_id,authorization_digest,grant_revision,grant_execution_revision,
    policy_revision,policy_execution_revision,requested_json)
    VALUES ('channel:1#1','space','owner','machine',$1,'owner','allocation',repeat('a',64),1,1,1,1,
      '{"workspaces":[],"models":[],"capabilities":[]}')`, [harness]);
  return sql;
}

// Every daemon execution report authorizes against its Run. The owner read
// returned the Run's whole metadata, kilobytes, to check one key, and it is
// among the most frequent statements: its result bytes are what PlanetScale
// bills as egress.
integration("an execution report reads its Run's execution key, not the Run's metadata", async () => {
  const fixture = await isolatedPostgres("execution_report_bytes");
  const observations = [];
  const database = createAuthorityDatabase({ connectionString: fixture.url.toString(), shardId: "shard-0",
    observer: (point) => observations.push(point) });
  const placement = { spaceId: "space", shardId: "shard-0", placementEpoch: 1 };
  try {
    // A Run's metadata carries its launch and presentation; 64 KB stands for a large one.
    await seedExecutionRun(fixture.client, { harness: "codex", launchPadding: 65536 });
    const now = Date.now();
    const payload = { schemaVersion: 1, requestId: randomUUID(), scope: { channelId: "channel", runId: "channel:1#1",
      instanceId: "channel:1", agentId: "channel:1",
      executionFingerprint: createHash("sha256").update("execution-key").digest("hex") },
      report: { executionId: randomUUID(), revision: 1, sourceCount: 1,
        sources: [{ channelId: "channel", messageId: "source", sequence: 1, entityVersion: 1, bodyHash: "a".repeat(64) }],
        state: "running", startedAtMillis: now, updatedAtMillis: now } };
    const receipt = await database.transaction({ requestId: "execution-report", operation: "runtime.execution-report",
      placement }, (tx) => acknowledgeMachineExecution(tx, { spaceId: "space", channelId: "channel",
      ownerUserId: "owner", machineId: "machine", hostId: "host", payload, at: new Date(now).toISOString() }));
    assert.equal(receipt.runId, "channel:1#1", "the report is authorized against its Run");
    const owner = observations.find((point) => point.queryName.startsWith("runtime_execution_report_owner_"));
    assert.ok(owner, "the owner read is observed");
    assert.ok(owner.resultBytes > 0 && owner.resultBytes < 1024,
      `the owner read returned ${owner.resultBytes} bytes for a Run with 64 KB of metadata`);
  } finally {
    await fixture.close();
  }
});

integration("mid-turn steered sources append to an active execution and terminalize every source", async () => {
  const fixture = await isolatedPostgres("exec_steered");
  const database = createAuthorityDatabase({ connectionString: fixture.url.toString(), shardId: "shard-0" });
  const placement = { spaceId: "space", shardId: "shard-0", placementEpoch: 1 };
  try {
    const sql = await seedExecutionRun(fixture.client, { harness: "antigravity" });
    const bodyHash1 = "1".repeat(64);
    const bodyHash2 = "2".repeat(64);
    const bodyHash3 = "3".repeat(64);
    await sql(`INSERT INTO data.messages(
        space_id,channel_id,message_id,timeline_sequence,entity_version,author_kind,author_id,
        message_kind,content_hash,body_hash,payload_kind,payload_ref,sent_at,updated_at,created_at,search_rank_sequence
      ) VALUES
        ('space','channel','msg-1',1,1,'user','owner','xmatrix.message.text',$1,$1,'inline','fixture',now(),now(),now(),'msg-1'),
        ('space','channel','msg-2',2,1,'user','owner','xmatrix.message.text',$2,$2,'inline','fixture',now(),now(),now(),'msg-2'),
        ('space','channel','msg-3',3,1,'user','owner','xmatrix.message.text',$3,$3,'inline','fixture',now(),now(),now(),'msg-3')`,
      [bodyHash1, bodyHash2, bodyHash3]);

    const startedAt = Date.now();
    const executionId = randomUUID();
    const scope = {
      channelId: "channel",
      runId: "channel:1#1",
      instanceId: "channel:1",
      agentId: "channel:1",
      executionFingerprint: createHash("sha256").update("execution-key").digest("hex"),
    };
    const src1 = { channelId: "channel", messageId: "msg-1", sequence: 1, entityVersion: 1, bodyHash: bodyHash1 };
    const src2 = { channelId: "channel", messageId: "msg-2", sequence: 2, entityVersion: 1, bodyHash: bodyHash2 };
    const src3 = { channelId: "channel", messageId: "msg-3", sequence: 3, entityVersion: 1, bodyHash: bodyHash3 };
    const submit = (report) => database.transaction({
      requestId: randomUUID(), operation: "runtime.execution-report", placement,
    }, (tx) => acknowledgeMachineExecution(tx, {
      spaceId: "space", channelId: "channel", ownerUserId: "owner", machineId: "machine", hostId: "host",
      payload: { schemaVersion: 1, requestId: randomUUID(), scope, report },
      at: new Date(report.updatedAtMillis).toISOString(),
    }));

    const r1 = await submit({
      executionId, revision: 1, sourceCount: 1, sources: [src1],
      state: "accepted", startedAtMillis: startedAt, updatedAtMillis: startedAt,
    });
    assert.equal(r1.status, "recorded");

    const r2 = await submit({
      executionId, revision: 2, sourceCount: 2, sources: [src1, src2],
      state: "accepted", startedAtMillis: startedAt, updatedAtMillis: startedAt + 500,
    });
    assert.equal(r2.status, "recorded", "appending a steered source to an active execution must record");

    // Dropping an already-bound source must still be rejected as conflicting evidence.
    const dropped = await submit({
      executionId, revision: 3, sourceCount: 1, sources: [src2],
      state: "accepted", startedAtMillis: startedAt, updatedAtMillis: startedAt + 700,
    });
    assert.equal(dropped.status, "superseded");
    assert.equal(dropped.reason, "conflicting_evidence");

    // Completing the turn must terminalize both the initial and steered sources.
    const r3 = await submit({
      executionId, revision: 3, sourceCount: 2, sources: [src1, src2],
      state: "completed", startedAtMillis: startedAt, updatedAtMillis: startedAt + 1000,
      finishedAtMillis: startedAt + 1000,
    });
    assert.equal(r3.status, "recorded");

    // Appending a source after terminalization must be rejected.
    const afterTerminal = await submit({
      executionId, revision: 4, sourceCount: 3, sources: [src1, src2, src3],
      state: "completed", startedAtMillis: startedAt, updatedAtMillis: startedAt + 1500,
      finishedAtMillis: startedAt + 1500,
    });
    assert.equal(afterTerminal.status, "superseded");
    assert.equal(afterTerminal.reason, "conflicting_evidence");

    const rows = (await sql(
      `SELECT source_message_id,revision,state,source_count,finished_at_millis
       FROM data.agent_message_executions WHERE run_id=$1 AND execution_id=$2 ORDER BY source_sequence`,
      ["channel:1#1", executionId],
    )).rows;
    assert.deepEqual(rows.map(r => ({
      message: r.source_message_id, revision: Number(r.revision), state: r.state,
      sourceCount: Number(r.source_count), finished: r.finished_at_millis !== null,
    })), [
      { message: "msg-1", revision: 3, state: "completed", sourceCount: 2, finished: true },
      { message: "msg-2", revision: 3, state: "completed", sourceCount: 2, finished: true },
    ]);
  } finally {
    await fixture.close();
  }
});

async function createExecutionFixture(name) {
  const fixture = await isolatedPostgres(name);
  const sql = await seedExecutionRun(fixture.client);
  const database = createAuthorityDatabase({ connectionString: fixture.url.toString(), shardId: "shard-0" });
  const placement = { spaceId: "space", shardId: "shard-0", placementEpoch: 1 };
  const scope = {
    channelId: "channel", runId: "channel:1#1", instanceId: "channel:1", agentId: "channel:1",
    executionFingerprint: createHash("sha256").update("execution-key").digest("hex"),
  };
  const submit = (report) => database.transaction({
    requestId: randomUUID(), operation: "runtime.execution-report", placement,
  }, tx => acknowledgeMachineExecution(tx, {
    spaceId: "space", channelId: "channel", ownerUserId: "owner",
    machineId: "machine", hostId: "host",
    payload: { schemaVersion: 1, requestId: randomUUID(), scope, report },
    at: new Date(report.updatedAtMillis).toISOString(),
  }));
  const query = messageExecutionsSelectSql({ spaceId: "'space'", channelId: "'channel'", messageIds: "$1",
    cursorAt: "NULL", cursorId: "NULL", limit: "10", runId: "NULL" });
  const readMap = async (ids) => new Map(
    serializeMessageExecutionRows((await sql(query, [ids])).rows, 10).records
      .map(row => [row.sourceMessageId, row]),
  );
  return { fixture, sql, scope, submit, readMap };
}

integration("steered voice handoffs only bind matching voiceAction replies and never settle early on prior or plain replies", async () => {
  const { fixture, sql, scope, submit, readMap } = await createExecutionFixture("voice_final");
  try {
    const [h1, h2, h3] = [randomUUID(), randomUUID(), randomUUID()];
    const callId = randomUUID();
    const now = Date.now(), executionId = randomUUID(), bodyHash = "1".repeat(64);
    const sources = [h1, h2, h3].map((messageId, i) => ({
      channelId: "channel", messageId, sequence: i + 1, entityVersion: 1, bodyHash,
    }));
    await sql(`INSERT INTO data.messages(
      space_id,channel_id,message_id,timeline_sequence,entity_version,author_kind,author_id,
      message_kind,content_hash,body_hash,payload_kind,payload_ref,sent_at,updated_at,created_at,search_rank_sequence,agent_final_reply_json
    ) VALUES
      ('space','channel',$1,1,1,'user','owner','xmatrix.quiet',$4,$4,'inline','fixture',now(),now(),now(),$1,NULL),
      ('space','channel',$2,2,1,'user','owner','xmatrix.quiet',$4,$4,'inline','fixture',now(),now(),now(),$2,NULL),
      ('space','channel',$3,3,1,'user','owner','xmatrix.quiet',$4,$4,'inline','fixture',now(),now(),now(),$3,NULL)`,
    [h1, h2, h3, bodyHash]);

    const insertFinal = (messageId, sequence, voiceAction) => sql(`INSERT INTO data.messages(
      space_id,channel_id,message_id,timeline_sequence,entity_version,author_kind,author_id,
      message_kind,content_hash,body_hash,payload_kind,payload_ref,sent_at,updated_at,created_at,search_rank_sequence,agent_final_reply_json
    ) VALUES (
      'space','channel',$1,$2,1,'agent','channel:1','xmatrix.message.text',$3,$3,'inline','fixture',now(),now(),now(),$1,$4
    )`, [messageId, sequence, bodyHash, JSON.stringify({
      executionId, runId: scope.runId, instanceId: scope.instanceId, bodyHash,
      ...(voiceAction ? { voiceAction } : {}),
    })]);
    const readById = () => readMap([h1, h2, h3]);

    // Three voice handoffs join one running execution.
    assert.equal((await submit({
      executionId, revision: 1, sourceCount: 3, sources,
      state: "running", startedAtMillis: now, updatedAtMillis: now,
    })).status, "recorded");

    // 1. An earlier handoff's end_call lands while execution is still running -> must NOT settle h2 or h3.
    const actionH1 = { kind: "end_call", handoffId: h1, callId };
    await insertFinal("reply-h1-end", 4, actionH1);
    let byId = await readById();
    assert.equal(byId.get(h1)?.finalReply?.messageId, "reply-h1-end");
    assert.deepEqual(byId.get(h1)?.finalReply?.voiceAction, actionH1);
    assert.equal(byId.get(h2)?.finalReply, undefined, "h1 voiceAction must not settle h2");
    assert.equal(byId.get(h3)?.finalReply, undefined, "h1 voiceAction must not settle h3");

    // 2. A plain final reply (no voiceAction) also lands while multi-source execution is still running -> must NOT prematurely settle h3.
    await insertFinal("reply-plain-early", 5, undefined);
    byId = await readById();
    assert.equal(byId.get(h3)?.finalReply, undefined, "plain final reply must not settle steered h3 while running");

    // 3. h3's matching end_call lands -> immediately settles h3 with its exact voiceAction, never h1/h2.
    const actionH3 = { kind: "end_call", handoffId: h3, callId };
    await insertFinal("reply-h3-end", 6, actionH3);
    byId = await readById();
    assert.equal(byId.get(h3)?.finalReply?.messageId, "reply-h3-end");
    assert.deepEqual(byId.get(h3)?.finalReply?.voiceAction, actionH3);
    assert.equal(byId.get(h2)?.finalReply, undefined);

    // 4. A late old voiceAction for h1 arriving AFTER reply-h3-end must NOT overwrite h3's matched action.
    await insertFinal("reply-h1-late", 7, actionH1);
    byId = await readById();
    assert.equal(byId.get(h3)?.finalReply?.messageId, "reply-h3-end");
    assert.deepEqual(byId.get(h3)?.finalReply?.voiceAction, actionH3);
    assert.equal(byId.get(h1)?.finalReply?.messageId, "reply-h1-late");

    // 5. A 4th ordinary text message (seq 8) joins the same execution and produces a later plain final reply (seq 9)
    //    while still running: the ordinary text message sees its plain reply immediately (not delayed), and even
    //    if the caller missed intermediate events and reads for the first time at `completed`, h3 still prefers
    //    its exact matched `end_call` (seq 6) over the later plain reply (seq 9).
    const textMsgId = randomUUID();
    await sql(`INSERT INTO data.messages(
      space_id,channel_id,message_id,timeline_sequence,entity_version,author_kind,author_id,
      message_kind,content_hash,body_hash,payload_kind,payload_ref,sent_at,updated_at,created_at,search_rank_sequence,agent_final_reply_json
    ) VALUES (
      'space','channel',$1,8,1,'user','owner','xmatrix.message.text',$2,$2,'inline','fixture',now(),now(),now(),$1,NULL
    )`, [textMsgId, bodyHash]);
    const allSources = [...sources, { channelId: "channel", messageId: textMsgId, sequence: 8, entityVersion: 1, bodyHash }];
    assert.equal((await submit({
      executionId, revision: 2, sourceCount: 4, sources: allSources,
      state: "running", startedAtMillis: now, updatedAtMillis: now + 200,
    })).status, "recorded");
    await insertFinal("reply-plain-for-text", 9, undefined);
    const readAllById = () => readMap([h1, h2, h3, textMsgId]);
    byId = await readAllById();
    assert.equal(byId.get(textMsgId)?.finalReply?.messageId, "reply-plain-for-text", "ordinary multi-source text settles immediately while running");
    assert.equal(byId.get(h2)?.finalReply, undefined, "quiet voice handoff still waits while running");

    // First read only after terminal `completed`: h3 MUST still bind `reply-h3-end` with `actionH3`, never `reply-plain-for-text`.
    assert.equal((await submit({
      executionId, revision: 3, sourceCount: 4, sources: allSources,
      state: "completed", startedAtMillis: now, updatedAtMillis: now + 500, finishedAtMillis: now + 500,
    })).status, "recorded");
    byId = await readAllById();
    assert.equal(byId.get(h2)?.finalReply?.messageId, "reply-plain-for-text");
    assert.equal(byId.get(h2)?.finalReply?.voiceAction, undefined);
    assert.equal(byId.get(h3)?.finalReply?.messageId, "reply-h3-end");
    assert.deepEqual(byId.get(h3)?.finalReply?.voiceAction, actionH3);
    assert.equal(byId.get(textMsgId)?.finalReply?.messageId, "reply-plain-for-text");
    assert.equal(byId.get(textMsgId)?.finalReply?.voiceAction, undefined);

    // 6. Mutated body_hash invalidates finalReply.
    await sql("UPDATE data.messages SET body_hash=repeat('2',64) WHERE message_id IN ('reply-h1-end','reply-plain-early','reply-h3-end','reply-h1-late','reply-plain-for-text')");
    byId = await readAllById();
    assert.ok([...byId.values()].every(row => !row.finalReply));
  } finally { await fixture.close(); }
});

integration("a final reply committed before a steered source never settles the later source, while single-source replies settle immediately", async () => {
  const { fixture, sql, scope, submit, readMap } = await createExecutionFixture("voice_seq_order");
  try {
    const [singleId, firstId, steeredId] = [randomUUID(), randomUUID(), randomUUID()];
    const now = Date.now(), singleExec = randomUUID(), steeredExec = randomUUID(), bodyHash = "1".repeat(64);
    await sql(`INSERT INTO data.messages(
      space_id,channel_id,message_id,timeline_sequence,entity_version,author_kind,author_id,
      message_kind,content_hash,body_hash,payload_kind,payload_ref,sent_at,updated_at,created_at,search_rank_sequence,agent_final_reply_json
    ) VALUES
      ('space','channel',$1,1,1,'user','owner','xmatrix.quiet',$4,$4,'inline','fixture',now(),now(),now(),$1,NULL),
      ('space','channel','single-reply',2,1,'agent','channel:1','xmatrix.message.text',$4,$4,'inline','fixture',now(),now(),now(),'single-reply',$5),
      ('space','channel',$2,3,1,'user','owner','xmatrix.quiet',$4,$4,'inline','fixture',now(),now(),now(),$2,NULL),
      ('space','channel','before-steered',4,1,'agent','channel:1','xmatrix.message.text',$4,$4,'inline','fixture',now(),now(),now(),'before-steered',$6),
      ('space','channel',$3,5,1,'user','owner','xmatrix.quiet',$4,$4,'inline','fixture',now(),now(),now(),$3,NULL)`,
    [
      singleId, firstId, steeredId, bodyHash,
      JSON.stringify({ executionId: singleExec, runId: scope.runId, instanceId: scope.instanceId, bodyHash }),
      JSON.stringify({ executionId: steeredExec, runId: scope.runId, instanceId: scope.instanceId, bodyHash }),
    ]);

    assert.equal((await submit({
      executionId: singleExec, revision: 1, sourceCount: 1,
      sources: [{ channelId: "channel", messageId: singleId, sequence: 1, entityVersion: 1, bodyHash }],
      state: "running", startedAtMillis: now, updatedAtMillis: now,
    })).status, "recorded");
    assert.equal((await submit({
      executionId: steeredExec, revision: 1, sourceCount: 2,
      sources: [
        { channelId: "channel", messageId: firstId, sequence: 3, entityVersion: 1, bodyHash },
        { channelId: "channel", messageId: steeredId, sequence: 5, entityVersion: 1, bodyHash },
      ],
      state: "completed", startedAtMillis: now, updatedAtMillis: now + 100, finishedAtMillis: now + 100,
    })).status, "recorded");

    const byId = await readMap([singleId, firstId, steeredId]);
    assert.equal(byId.get(singleId)?.finalReply?.messageId, "single-reply", "single-source execution still settles immediately while running");
    assert.equal(byId.get(firstId)?.finalReply?.messageId, "before-steered");
    assert.equal(byId.get(steeredId)?.finalReply, undefined, "a reply committed before steeredId existed cannot settle steeredId");
  } finally { await fixture.close(); }
});
