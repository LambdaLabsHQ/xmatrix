import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import { describe } from "node:test";
import { Client } from "pg";

import { COMMAND_RESULT_ANNOTATION_NAMESPACE } from "@xmatrix/protocol";
import {
  DatabaseCommitUnknownError,
  PostgresBlockEvaluationTraceRepository,
  createAuthorityDatabase,
  databaseFailureEvidence,
  recordMachineTurnTiming,
} from "../dist/index.js";
import { PostgresRegistrationLaunchRepository } from "../dist/agent-registration-launch.js";
import { PostgresMessageRepository } from "../dist/message-control.js";
import { PostgresRegistrationRebornRepository } from "../dist/registration-reborn.js";
import { PostgresRuntimeRepository, continuationInvocationsSelectSql } from "../dist/runtime-control.js";
import { commitRuntime } from "../dist/runtime-control-shared.js";
import { acknowledgeMachineExecution, messageExecutionsSelectSql, serializeMessageExecutionRows } from "../dist/runtime-message-executions.js";
import { seedSpaceGraph, withDropSchema, withIsolatedDb } from "./pg-seed.fixture.mjs";
import { applyTestMigrations } from "./postgres-migration.fixture.mjs";
import {
  connectionString as url,
  integration,
  isolatedPostgres,
  postgresConnections,
  postgresDatabase,
  postgresDiagnosticClients,
  seedOwnedTestSpace,
} from "./postgres-database.fixture.mjs";

async function seedExecutionFixture(prefix, { harness = "codex", launchPadding = 0, observer } = {}) {
  const fixture = await isolatedPostgres(prefix);
  const sql = (text, values) => fixture.client.query(text, values);
  const database = createAuthorityDatabase({ connectionString: fixture.url.toString(), shardId: "shard-0", ...(observer ? { observer } : {}) });
  const placement = { spaceId: "space", shardId: "shard-0", placementEpoch: 1 };
  await seedSpaceGraph(fixture.client, { spaceId: "space", ownerUserId: "owner", channels: ["channel"] });
  await sql("INSERT INTO data.agent_registrations VALUES ('owner','machine',$1,1,now(),now())", [harness]);
  await sql("INSERT INTO data.space_agent_registrations VALUES ('space','owner','machine',$1,$1,'{}',1,now(),now())", [harness]);
  const metadata = { executionKey: "execution-key", machineId: "machine", ...(launchPadding > 0 ? { launch: "x".repeat(launchPadding) } : {}) };
  await sql("INSERT INTO data.runs(run_id,owner_user_id,channel_id,status,version,metadata_json,created_at,updated_at) VALUES ('channel:1#1','owner','channel','running',1,$1::jsonb,now(),now())", [JSON.stringify(metadata)]);
  await sql("INSERT INTO data.instances(instance_id,run_id,channel_id,channel_instance_id,status,version,created_at,updated_at) VALUES ('channel:1','channel:1#1','channel',1,'online',1,now(),now())");
  await sql(`INSERT INTO data.run_agent_registrations(run_id,space_id,owner_user_id,machine_id,harness,actor_user_id,allocation_id,authorization_digest,grant_revision,grant_execution_revision,policy_revision,policy_execution_revision,requested_json)
    VALUES ('channel:1#1','space','owner','machine',$1,'owner','allocation',repeat('a',64),1,1,1,1,'{"workspaces":[],"models":[],"capabilities":[]}')`, [harness]);
  const scope = { channelId: "channel", runId: "channel:1#1", instanceId: "channel:1", agentId: "channel:1",
    executionFingerprint: createHash("sha256").update("execution-key").digest("hex") };
  const submit = (report) => database.transaction(
    { requestId: randomUUID(), operation: "runtime.execution-report", placement },
    (tx) => acknowledgeMachineExecution(tx, {
      spaceId: "space", channelId: "channel", ownerUserId: "owner", machineId: "machine", hostId: "host",
      payload: { schemaVersion: 1, requestId: randomUUID(), scope, report },
      at: new Date(report.updatedAtMillis).toISOString(),
    }),
  );
  const query = messageExecutionsSelectSql({ spaceId: "'space'", channelId: "'channel'", messageIds: "$1", cursorAt: "NULL", cursorId: "NULL", limit: "10", runId: "NULL" });
  const readMap = async (ids) => new Map(serializeMessageExecutionRows((await sql(query, [ids])).rows, 10).records.map((r) => [r.sourceMessageId, r]));
  const insertMsg = (id, seq, { kind = "xmatrix.message.text", authorKind = "user", authorId = "owner", hash = "1".repeat(64), finalReply = null } = {}) => sql(
    `INSERT INTO data.messages(space_id,channel_id,message_id,timeline_sequence,entity_version,author_kind,author_id,message_kind,content_hash,body_hash,payload_kind,payload_ref,sent_at,updated_at,created_at,search_rank_sequence,agent_final_reply_json)
     VALUES ('space','channel',$1,$2,1,$3,$4,$5,$6,$6,'inline','fixture',now(),now(),now(),$1,$7)`,
    [id, seq, authorKind, authorId, kind, hash, finalReply ? JSON.stringify(finalReply) : null],
  );
  return { fixture, sql, database, placement, scope, submit, readMap, insertMsg };
}

describe("runtime operations postgres", { concurrency: 4 }, () => {
  integration("execution reports read minimal owner bytes, support steered sources, and bind voiceAction/sequence order accurately", async () => {
    // 1. Minimal egress bytes on owner read
    const observations = [];
    const f1 = await seedExecutionFixture("exec_bytes", { launchPadding: 65536, observer: (p) => observations.push(p) });
    try {
      const now = Date.now();
      const receipt = await f1.submit({
        executionId: randomUUID(), revision: 1, sourceCount: 1,
        sources: [{ channelId: "channel", messageId: "source", sequence: 1, entityVersion: 1, bodyHash: "a".repeat(64) }],
        state: "running", startedAtMillis: now, updatedAtMillis: now,
      });
      assert.equal(receipt.runId, "channel:1#1");
      const owner = observations.find((p) => p.queryName.startsWith("runtime_execution_report_owner_"));
      assert.ok(owner && owner.resultBytes > 0 && owner.resultBytes < 1024);
    } finally { await f1.fixture.close(); }

    // 2. Steered sources append & terminalize
    const f2 = await seedExecutionFixture("exec_steered", { harness: "antigravity" });
    try {
      const [h1, h2, h3] = ["1".repeat(64), "2".repeat(64), "3".repeat(64)];
      await f2.insertMsg("msg-1", 1, { hash: h1 });
      await f2.insertMsg("msg-2", 2, { hash: h2 });
      await f2.insertMsg("msg-3", 3, { hash: h3 });
      const now = Date.now(), executionId = randomUUID();
      const [s1, s2, s3] = [["msg-1", 1, h1], ["msg-2", 2, h2], ["msg-3", 3, h3]].map(([messageId, sequence, bodyHash]) => ({ channelId: "channel", messageId, sequence, entityVersion: 1, bodyHash }));
      assert.equal((await f2.submit({ executionId, revision: 1, sourceCount: 1, sources: [s1], state: "accepted", startedAtMillis: now, updatedAtMillis: now })).status, "recorded");
      assert.equal((await f2.submit({ executionId, revision: 2, sourceCount: 2, sources: [s1, s2], state: "accepted", startedAtMillis: now, updatedAtMillis: now + 500 })).status, "recorded");
      const dropped = await f2.submit({ executionId, revision: 3, sourceCount: 1, sources: [s2], state: "accepted", startedAtMillis: now, updatedAtMillis: now + 700 });
      assert.deepEqual([dropped.status, dropped.reason], ["superseded", "conflicting_evidence"]);
      assert.equal((await f2.submit({ executionId, revision: 3, sourceCount: 2, sources: [s1, s2], state: "completed", startedAtMillis: now, updatedAtMillis: now + 1000, finishedAtMillis: now + 1000 })).status, "recorded");
      const afterTerm = await f2.submit({ executionId, revision: 4, sourceCount: 3, sources: [s1, s2, s3], state: "completed", startedAtMillis: now, updatedAtMillis: now + 1500, finishedAtMillis: now + 1500 });
      assert.deepEqual([afterTerm.status, afterTerm.reason], ["superseded", "conflicting_evidence"]);
      assert.deepEqual((await f2.sql("SELECT source_message_id,revision,state,source_count,finished_at_millis FROM data.agent_message_executions WHERE run_id=$1 AND execution_id=$2 ORDER BY source_sequence", ["channel:1#1", executionId])).rows
        .map((r) => ({ message: r.source_message_id, revision: Number(r.revision), state: r.state, sourceCount: Number(r.source_count), finished: r.finished_at_millis !== null })), [
        { message: "msg-1", revision: 3, state: "completed", sourceCount: 2, finished: true },
        { message: "msg-2", revision: 3, state: "completed", sourceCount: 2, finished: true },
      ]);
    } finally { await f2.fixture.close(); }

    // 3. Steered voice handoffs & sequence-order settlement
    const f3 = await seedExecutionFixture("voice_final");
    try {
      const [h1, h2, h3] = [randomUUID(), randomUUID(), randomUUID()], callId = randomUUID();
      const now = Date.now(), executionId = randomUUID(), bodyHash = "1".repeat(64);
      const sources = [h1, h2, h3].map((messageId, i) => ({ channelId: "channel", messageId, sequence: i + 1, entityVersion: 1, bodyHash }));
      for (const [i, id] of [h1, h2, h3].entries()) await f3.insertMsg(id, i + 1, { kind: "xmatrix.quiet", hash: bodyHash });
      const insertFinal = (id, seq, voiceAction, execId = executionId) => f3.insertMsg(id, seq, {
        authorKind: "agent", authorId: "channel:1", hash: bodyHash,
        finalReply: { executionId: execId, runId: f3.scope.runId, instanceId: f3.scope.instanceId, bodyHash, ...(voiceAction ? { voiceAction } : {}) },
      });

      assert.equal((await f3.submit({ executionId, revision: 1, sourceCount: 3, sources, state: "running", startedAtMillis: now, updatedAtMillis: now })).status, "recorded");
      const actionH1 = { kind: "end_call", handoffId: h1, callId }, actionH3 = { kind: "end_call", handoffId: h3, callId };
      await insertFinal("reply-h1-end", 4, actionH1);
      let byId = await f3.readMap([h1, h2, h3]);
      assert.equal(byId.get(h1)?.finalReply?.messageId, "reply-h1-end");
      assert.deepEqual(byId.get(h1)?.finalReply?.voiceAction, actionH1);
      assert.equal(byId.get(h2)?.finalReply, undefined);
      assert.equal(byId.get(h3)?.finalReply, undefined);

      await insertFinal("reply-plain-early", 5);
      assert.equal((await f3.readMap([h1, h2, h3])).get(h3)?.finalReply, undefined);

      await insertFinal("reply-h3-end", 6, actionH3);
      byId = await f3.readMap([h1, h2, h3]);
      assert.equal(byId.get(h3)?.finalReply?.messageId, "reply-h3-end");
      assert.deepEqual(byId.get(h3)?.finalReply?.voiceAction, actionH3);
      assert.equal(byId.get(h2)?.finalReply, undefined);

      await insertFinal("reply-h1-late", 7, actionH1);
      byId = await f3.readMap([h1, h2, h3]);
      assert.equal(byId.get(h3)?.finalReply?.messageId, "reply-h3-end");
      assert.equal(byId.get(h1)?.finalReply?.messageId, "reply-h1-late");

      const textMsgId = randomUUID();
      await f3.insertMsg(textMsgId, 8, { hash: bodyHash });
      const allSources = [...sources, { channelId: "channel", messageId: textMsgId, sequence: 8, entityVersion: 1, bodyHash }];
      assert.equal((await f3.submit({ executionId, revision: 2, sourceCount: 4, sources: allSources, state: "running", startedAtMillis: now, updatedAtMillis: now + 200 })).status, "recorded");
      await insertFinal("reply-plain-for-text", 9);
      byId = await f3.readMap([h1, h2, h3, textMsgId]);
      assert.equal(byId.get(textMsgId)?.finalReply?.messageId, "reply-plain-for-text");
      assert.equal(byId.get(h2)?.finalReply, undefined);

      assert.equal((await f3.submit({ executionId, revision: 3, sourceCount: 4, sources: allSources, state: "completed", startedAtMillis: now, updatedAtMillis: now + 500, finishedAtMillis: now + 500 })).status, "recorded");
      byId = await f3.readMap([h1, h2, h3, textMsgId]);
      assert.equal(byId.get(h2)?.finalReply?.messageId, "reply-plain-for-text");
      assert.equal(byId.get(h2)?.finalReply?.voiceAction, undefined);
      assert.equal(byId.get(h3)?.finalReply?.messageId, "reply-h3-end");
      assert.deepEqual(byId.get(h3)?.finalReply?.voiceAction, actionH3);
      assert.equal(byId.get(textMsgId)?.finalReply?.messageId, "reply-plain-for-text");

      await f3.sql("UPDATE data.messages SET body_hash=repeat('2',64) WHERE message_id IN ('reply-h1-end','reply-plain-early','reply-h3-end','reply-h1-late','reply-plain-for-text')");
      assert.ok([...(await f3.readMap([h1, h2, h3, textMsgId])).values()].every((r) => !r.finalReply));

      // Sequence-order check: reply before steered source cannot settle later source; single-source settles immediately
      const [singleId, firstId, steeredId] = [randomUUID(), randomUUID(), randomUUID()];
      const singleExec = randomUUID(), steeredExec = randomUUID();
      await f3.insertMsg(singleId, 11, { kind: "xmatrix.quiet", hash: bodyHash });
      await insertFinal("single-reply", 12, undefined, singleExec);
      await f3.insertMsg(firstId, 13, { kind: "xmatrix.quiet", hash: bodyHash });
      await insertFinal("before-steered", 14, undefined, steeredExec);
      await f3.insertMsg(steeredId, 15, { kind: "xmatrix.quiet", hash: bodyHash });
      assert.equal((await f3.submit({ executionId: singleExec, revision: 1, sourceCount: 1, sources: [{ channelId: "channel", messageId: singleId, sequence: 11, entityVersion: 1, bodyHash }], state: "running", startedAtMillis: now, updatedAtMillis: now })).status, "recorded");
      assert.equal((await f3.submit({ executionId: steeredExec, revision: 1, sourceCount: 2, sources: [{ channelId: "channel", messageId: firstId, sequence: 13, entityVersion: 1, bodyHash }, { channelId: "channel", messageId: steeredId, sequence: 15, entityVersion: 1, bodyHash }], state: "completed", startedAtMillis: now, updatedAtMillis: now + 100, finishedAtMillis: now + 100 })).status, "recorded");
      const seqMap = await f3.readMap([singleId, firstId, steeredId]);
      assert.equal(seqMap.get(singleId)?.finalReply?.messageId, "single-reply");
      assert.equal(seqMap.get(firstId)?.finalReply?.messageId, "before-steered");
      assert.equal(seqMap.get(steeredId)?.finalReply, undefined);
    } finally { await f3.fixture.close(); }
  });

  integration("continuation invocations show handoff successor and keep reborn on its own registration", () =>
    withDropSchema("continuation_chip", async ({ sql }) => {
      const at = "2026-10-05T08:46:00.000Z";
      await sql(`CREATE TABLE data.agent_reborn_intents (successor_run_id text PRIMARY KEY, channel_id text NOT NULL, space_id text NOT NULL, source_run_id text NOT NULL, created_at timestamptz NOT NULL, updated_at timestamptz NOT NULL, state text NOT NULL, stop_required boolean NOT NULL, error_code text, run_input_json jsonb NOT NULL);
        CREATE TABLE data.runs (run_id text PRIMARY KEY, channel_id text NOT NULL, created_at timestamptz NOT NULL, status text NOT NULL, updated_at timestamptz NOT NULL, finished_at timestamptz, metadata_json jsonb, invocation_source_json jsonb);
        CREATE TABLE data.run_agent_registrations (run_id text PRIMARY KEY, space_id text NOT NULL, owner_user_id text NOT NULL, machine_id text NOT NULL, harness text NOT NULL);
        CREATE TABLE data.space_agent_registrations (space_id text NOT NULL, owner_user_id text NOT NULL, machine_id text NOT NULL, harness text NOT NULL, display_name text NOT NULL, PRIMARY KEY (space_id, owner_user_id, machine_id, harness));
        CREATE TABLE data.messages (space_id text NOT NULL, channel_id text NOT NULL, message_id text NOT NULL, entity_version bigint NOT NULL, invocation_input_version bigint, body_hash text, author_kind text, author_id text, deleted_at timestamptz, recalled_at timestamptz);
        CREATE TABLE data.instances (instance_id text PRIMARY KEY, run_id text NOT NULL UNIQUE, status text NOT NULL);
        CREATE TABLE data.agent_launches (run_id text PRIMARY KEY);`);
      await sql("INSERT INTO data.space_agent_registrations VALUES ('space-1','owner-1','machine-1','cursor','cursor'),('space-1','owner-1','machine-1','grok','grok')");
      await sql("INSERT INTO data.messages (space_id,channel_id,message_id,entity_version,invocation_input_version) VALUES ('space-1','channel-1','message-handoff',1,1),('space-1','channel-1','message-reborn',1,1)");
      await sql(`INSERT INTO data.runs (run_id,channel_id,created_at,status,updated_at,metadata_json) VALUES
        ('run-cursor','channel-1',$1,'stopped',$1,'{"instanceHandoff":{"schemaVersion":1}}'::jsonb),
        ('run-grok','channel-1',$1,'running',$1,'{}'::jsonb),
        ('run-reborn-source','channel-1',$1,'stopped',$1,'{}'::jsonb),
        ('run-reborn','channel-1',$1,'running',$1,'{}'::jsonb)`, [at]);
      await sql("INSERT INTO data.run_agent_registrations VALUES ('run-cursor','space-1','owner-1','machine-1','cursor'),('run-reborn-source','space-1','owner-1','machine-1','cursor')");
      await sql("INSERT INTO data.instances VALUES ('instance-cursor','run-cursor','offline'),('instance-grok','run-grok','online'),('instance-reborn','run-reborn','idle')");
      const handoff = { registration: { key: { spaceId: "space-1", ownerUserId: "owner-1", machineId: "machine-1", harness: "grok" } }, metadata: { agentName: "old-grok" },
        invocationSource: { kind: "handoff", sourceMessageId: "message-handoff", sourceMessageVersion: 1, sourceName: "cursor", sourceInstanceId: "instance-cursor", targetInstanceId: "instance-grok" } };
      const reborn = { registration: { key: { spaceId: "space-1", ownerUserId: "owner-1", machineId: "machine-1", harness: "cursor" } }, metadata: { agentName: "cursor" },
        invocationSource: { kind: "reborn", sourceMessageId: "message-reborn", sourceMessageVersion: 1, sourceName: "cursor", sourceInstanceId: "instance-reborn", targetInstanceId: "instance-reborn" } };
      await sql(`INSERT INTO data.agent_reborn_intents (successor_run_id,channel_id,space_id,source_run_id,created_at,updated_at,state,stop_required,run_input_json)
        VALUES ('run-grok','channel-1','space-1','run-cursor',$1,$1,'prepared',false,$2::jsonb),('run-reborn','channel-1','space-1','run-reborn-source',$1,$1,'prepared',false,$3::jsonb)`,
      [at, JSON.stringify(handoff), JSON.stringify(reborn)]);
      const query = continuationInvocationsSelectSql({ channelId: "$1", messageIds: "$2", cursorAt: "$3", cursorId: "$4", runId: "$5", limit: "$6", spaceId: "$7" });
      const byRun = Object.fromEntries((await sql(query, ["channel-1", ["message-handoff", "message-reborn"], null, null, null, 10, "space-1"])).rows.map((r) => [r.run_id, r]));
      assert.deepEqual([byRun["run-grok"].target_name, byRun["run-grok"].target_runtime, byRun["run-grok"].instance_status], ["grok", "grok", "online"]);
      assert.deepEqual([byRun["run-reborn"].target_name, byRun["run-reborn"].target_runtime, byRun["run-reborn"].instance_status], ["cursor", "cursor", "idle"]);
    }));

  integration("runtime head deadlocks retain their blocker and roll back without replay", async () => {
    const fixture = await isolatedPostgres("runtime_head_deadlock");
    const holder = fixture.client;
    const diagnostics = postgresDiagnosticClients();
    const database = createAuthorityDatabase({ connectionString: fixture.url.toString(), shardId: "shard-0",
      applicationName: "xmatrix-hub-runtime", lockTimeoutMs: 4000, clientFactory: diagnostics.clientFactory });
    const at = new Date().toISOString(), value = { entityId: "private-run", status: "starting" };
    try {
      await holder.query("INSERT INTO data.space_control_heads VALUES ('private-space',0,now()); CREATE TABLE private_run_lock (id int PRIMARY KEY, version int); INSERT INTO private_run_lock VALUES (1,0);");
      for (const [operation, names, missingDiag] of [
        ["registration.launch.commit", undefined, false],
        ["runtime.machine-lifecycle", { head: "machine_lifecycle_head_advance_v1", outbox: "machine_lifecycle_outbox_v1" }, false],
        ["registration.launch.commit", undefined, true],
      ]) {
        diagnostics.unavailable = missingDiag;
        await holder.query("BEGIN; SET LOCAL application_name='xmatrix-hub-runtime runtime.instance_transition'; SET LOCAL deadlock_timeout='5s'; SET LOCAL statement_timeout='8s'");
        await holder.query("SELECT 1 FROM data.space_control_heads WHERE space_id='private-space' FOR UPDATE");
        let ready, release, attempts = 0;
        const locked = new Promise((r) => { ready = r; }), proceed = new Promise((r) => { release = r; });
        const failed = assert.rejects(database.transaction({ requestId: "private-request", operation }, async (tx) => {
          attempts++;
          await tx.query({ name: "test_run_write_v1", text: "UPDATE private_run_lock SET version=version+1 WHERE id=1", maxRows: 0 });
          ready(); await proceed;
          await commitRuntime(tx, "private-space", value, at, names);
        }), (err) => {
          assert.equal(err.code, "40P01");
          const [ev] = databaseFailureEvidence(err);
          assert.equal(ev.queryName, names?.head ?? "runtime_control_head_advance_v1");
          assert.equal(ev.lockWait?.status, diagnostics.unavailable ? "unavailable" : "sampled");
          if (!diagnostics.unavailable) {
            assert.equal(ev.lockWait.waiter.owner, `op:${operation}`);
            assert.equal(ev.lockWait.waiter.wait, "Lock");
            assert.equal(ev.lockWait.blockers.length, 1);
            assert.equal(ev.lockWait.blockers[0].owner, "op:runtime.instance_transition");
            assert.equal(ev.lockWait.blockers[0].state, "active");
            assert.equal(ev.lockWait.blockers[0].wait, "Lock");
            assert.ok(ev.lockWait.blockers[0].ageMs > 0);
          }
          assert.doesNotMatch(JSON.stringify(ev), /private-|SELECT|UPDATE|postgres:\/\//u);
          return true;
        });
        await locked;
        const otherEnd = holder.query("SELECT 1 FROM private_run_lock WHERE id=1 FOR UPDATE");
        release();
        await Promise.all([failed, otherEnd]);
        await holder.query("ROLLBACK");
        assert.equal(attempts, 1);
        assert.equal((await holder.query("SELECT version FROM private_run_lock")).rows[0].version, 0);
        assert.equal((await holder.query("SELECT commit_sequence FROM data.space_control_heads")).rows[0].commit_sequence, "0");
        assert.equal((await holder.query("SELECT count(*) FROM data.outbox")).rows[0].count, "0");
      }
      assert.equal(diagnostics.attempts, 3);
      diagnostics.unavailable = false;
      await database.transaction({ requestId: "fast", operation: "registration.launch.commit" }, (tx) => commitRuntime(tx, "private-space", value, at));
      assert.equal(diagnostics.attempts, 3);
      assert.equal((await holder.query("SELECT commit_sequence FROM data.space_control_heads")).rows[0].commit_sequence, "1");
      assert.equal((await holder.query("SELECT count(*) FROM data.outbox")).rows[0].count, "1");
    } finally { await holder.query("ROLLBACK").catch(() => {}); await fixture.close(); }
  });

  integration("a resting Run's sleep falls due once, holds while resting, and is withdrawn when working", async () => {
    const setup = new Client({ connectionString: url });
    await setup.connect();
    const id = `idle-sleep-${process.pid}-${Date.now()}`, space = `space-${id}`, channel = `channel-${id}`, owner = `human-${id}`;
    try {
      await seedSpaceGraph(setup, { spaceId: space, ownerUserId: owner, channels: [channel], controlHead: true });
      await setup.query("INSERT INTO control.channel_space_directory (channel_id,space_id,updated_at) VALUES ($1,$2,now())", [channel, space]);
      const resumable = { machineId: "machine-1", executionKey: "execution-1", resumeSessionKey: "session-1" };
      for (const [runId, metadata] of [
        [`${channel}:1#1`, resumable],
        [`${channel}:2#1`, { machineId: "machine-1", executionKey: "execution-2" }],
        [`${channel}:3#1`, { ...resumable, automationId: "automation-1", automationOccurrenceId: "occurrence-1" }],
      ]) {
        await setup.query("INSERT INTO data.runs (run_id,owner_user_id,channel_id,status,version,metadata_json,created_at,updated_at) VALUES ($1,$2,$3,'running',1,$4::jsonb,now(),now())", [runId, owner, channel, JSON.stringify(metadata)]);
      }
      const r = new PostgresRuntimeRepository(postgresConnections(10_000));
      const mark = (runId, resting) => r.markRunResting({ requestId: `${id}-${Math.random()}`, actorUserId: owner, runId, channelId: channel, resting, windowMs: 30 * 60 * 1000 });
      const first = await mark(`${channel}:1#1`, true);
      assert.equal(first.started, true);
      const dueIn = Date.parse(first.idleSleepAt) - Date.now();
      assert.ok(dueIn > 29 * 60 * 1000 && dueIn <= 30 * 60 * 1000);
      assert.deepEqual(await mark(`${channel}:1#1`, true), { idleSleepAt: first.idleSleepAt, started: false });
      assert.deepEqual(await mark(`${channel}:1#1`, false), { idleSleepAt: null, started: false });
      assert.equal((await setup.query("SELECT idle_sleep_at FROM data.runs WHERE run_id=$1", [`${channel}:1#1`])).rows[0].idle_sleep_at, null);
      for (const rid of [`${channel}:2#1`, `${channel}:3#1`]) assert.deepEqual(await mark(rid, true), { idleSleepAt: null, started: false });
      await setup.query("UPDATE data.runs SET status='exited' WHERE run_id=$1", [`${channel}:1#1`]);
      assert.deepEqual(await mark(`${channel}:1#1`, true), { idleSleepAt: null, started: false });
    } finally { await setup.end(); }
  });

  integration("findReusableInstance enforces Space membership, caller authority, channel access, binding scope, and fences", () =>
    withDropSchema("reusable_authz", async ({ client, rewrite, sql, database }) => {
      await applyTestMigrations(client, [
        "0009_expand_remaining_control_facts.sql", "0014_expand_current_control_fact_shapes.sql",
        "0036_expand_agent_launches.sql", "0047_expand_agent_message_executions.sql",
        "0058_expand_reborn_intents.sql", "0059_expand_agent_registration_keys.sql",
        "0060_expand_registration_access.sql", "0062_expand_registration_execution_revision.sql",
        "0067_expand_registration_grant_execution_revision.sql", "0068_expand_registration_run_bindings.sql",
        "0069_expand_registration_stop_intents.sql", "0076_expand_nullable_profile_references.sql",
        "0117_expand_instance_rest_state.sql",
      ], rewrite);
      await sql(`ALTER TABLE data.instances ADD COLUMN IF NOT EXISTS presentation_json jsonb NOT NULL DEFAULT '{}'::jsonb;
        CREATE TABLE data.space_members (space_id text, user_id text, role text);
        CREATE TABLE data.channels (channel_id text, space_id text, mode text, metadata_json jsonb, version bigint);
        CREATE TABLE data.channel_access (channel_id text, space_id text, subject_kind text, subject_id text);
        CREATE TABLE data.machines (owner_user_id text, machine_id text, name text, retired_at timestamptz);
        CREATE TABLE data.machine_daemons (daemon_id text primary key, owner_user_id text not null, owner_email text not null, machine_id text not null, host_id text not null, status text not null, capabilities_json jsonb not null, metadata_json jsonb not null, connection_epoch bigint not null, version bigint not null, created_at timestamptz not null, updated_at timestamptz not null);`);
      const limits = JSON.stringify({ workspaces: [], models: [], secrets: [], capabilities: [], maxConcurrent: 4 });
      const reqJson = JSON.stringify({ workspaces: [], models: [], capabilities: [] });
      await sql(`INSERT INTO data.space_members VALUES ('space-1','owner-1','owner'),('space-1','member-1','member'),('space-1','participant-1','participant'),('space-1','viewer-1','viewer');
        INSERT INTO data.channels VALUES ('ch-intake','space-1','open','{"intakeOf":"participant-1"}'::jsonb,1),('ch-closed','space-1','closed','{}'::jsonb,1);
        INSERT INTO data.channel_access VALUES ('ch-closed','space-1','user','owner-1');
        INSERT INTO data.agent_registrations VALUES ('owner-1','machine:m1','codex',1,now(),now()),('participant-1','machine:m2','codex',1,now(),now());
        INSERT INTO data.space_agent_registrations VALUES ('space-1','owner-1','machine:m1','codex','OwnerCodex','{}'::jsonb,1,now(),now()),('space-1','participant-1','machine:m2','codex','PartCodex','{}'::jsonb,1,now(),now());
        INSERT INTO data.machine_daemons VALUES ('daemon-m1','owner-1','owner@example.com','machine:m1','host-1','offline','[]'::jsonb,'{}'::jsonb,1,1,now(),now());`);
      await sql(`INSERT INTO data.space_agent_registration_access (space_id,owner_user_id,machine_id,harness,grant_state,grant_revision,grant_execution_revision,grant_limits,policy_state,policy_revision,policy_execution_revision,policy_limits,updated_at)
        VALUES ('space-1','owner-1','machine:m1','codex','active',1,1,$1::jsonb,'enabled',1,1,$1::jsonb,now()),('space-1','participant-1','machine:m2','codex','active',1,1,$1::jsonb,'enabled',1,1,$1::jsonb,now())`, [limits]);
      await sql(`INSERT INTO data.runs (run_id,channel_id,owner_user_id,status,metadata_json,version,created_at,updated_at) VALUES
        ('run-owner-live','ch-intake','owner-1','running','{"harness":"codex"}'::jsonb,1,now(),now()),
        ('run-owner-resting','ch-intake','owner-1','completed','{"harness":"codex"}'::jsonb,1,now(),now()),
        ('run-owner-closed','ch-closed','owner-1','running','{"harness":"codex"}'::jsonb,1,now(),now()),
        ('run-unbound','ch-intake','owner-1','running','{"harness":"codex"}'::jsonb,1,now(),now());
        INSERT INTO data.instances (instance_id,run_id,channel_id,channel_instance_id,status,rest_state,presentation_json,version,created_at,updated_at) VALUES
        ('ch-intake:1','run-owner-live','ch-intake',1,'idle',NULL,'{}'::jsonb,1,now(),now()),
        ('ch-intake:3','run-owner-resting','ch-intake',3,'offline','sleeping','{}'::jsonb,1,now(),now()),
        ('ch-closed:1','run-owner-closed','ch-closed',1,'idle',NULL,'{}'::jsonb,1,now(),now()),
        ('ch-intake:99','run-unbound','ch-intake',99,'idle',NULL,'{}'::jsonb,1,now(),now());`);
      await sql(`INSERT INTO data.run_agent_registrations (run_id,space_id,owner_user_id,machine_id,harness,actor_user_id,allocation_id,authorization_digest,grant_revision,grant_execution_revision,policy_revision,policy_execution_revision,requested_json,created_at) VALUES
        ('run-owner-live','space-1','owner-1','machine:m1','codex','owner-1','alloc-1',repeat('1',64),1,1,1,1,$1::jsonb,now()),
        ('run-owner-resting','space-1','owner-1','machine:m1','codex','owner-1','alloc-4',repeat('4',64),1,1,1,1,$1::jsonb,now()),
        ('run-owner-closed','space-1','owner-1','machine:m1','codex','owner-1','alloc-2',repeat('2',64),1,1,1,1,$1::jsonb,now())`, [reqJson]);

      const repo = new PostgresRegistrationLaunchRepository(database, database, { spaceId: "space-1", shardId: "test", placementEpoch: 1 });
      const find = (id, actor, ch = "ch-intake", extra = {}) => repo.findReusableInstance({ commandId: id, channelId: ch, actorUserId: actor, policy: "idle", ...extra });
      assert.equal((await find("m1", "member-1"))?.instanceId, "ch-intake:1");
      assert.equal(await find("r-off", "member-1", "ch-intake", { excludeInstanceIds: new Set(["ch-intake:1"]) }), undefined);
      await sql("UPDATE data.machine_daemons SET status='online' WHERE daemon_id='daemon-m1'");
      const rOn = await find("r-on", "member-1", "ch-intake", { excludeInstanceIds: new Set(["ch-intake:1"]) });
      assert.deepEqual([rOn?.instanceId, rOn?.mode], ["ch-intake:3", "resting"]);
      for (const actor of ["participant-1", "viewer-1", "outsider-1"]) assert.equal(await find(`blk-${actor}`, actor), undefined);
      assert.equal(await find("cl-m", "member-1", "ch-closed"), undefined);
      assert.equal((await find("cl-o", "owner-1", "ch-closed"))?.instanceId, "ch-closed:1");

      await sql(`INSERT INTO data.runs (run_id,channel_id,owner_user_id,status,metadata_json,version,created_at,updated_at) VALUES ('run-part-own','ch-intake','participant-1','running','{"harness":"codex"}'::jsonb,1,now(),now());
        INSERT INTO data.instances (instance_id,run_id,channel_id,channel_instance_id,status,rest_state,presentation_json,version,created_at,updated_at) VALUES ('ch-intake:2','run-part-own','ch-intake',2,'idle',NULL,'{}'::jsonb,1,now(),now());`);
      await sql("INSERT INTO data.run_agent_registrations (run_id,space_id,owner_user_id,machine_id,harness,actor_user_id,allocation_id,authorization_digest,grant_revision,grant_execution_revision,policy_revision,policy_execution_revision,requested_json,created_at) VALUES ('run-part-own','space-1','participant-1','machine:m2','codex','participant-1','alloc-3',repeat('3',64),1,1,1,1,$1::jsonb,now())", [reqJson]);
      assert.equal((await find("p-own", "participant-1"))?.instanceId, "ch-intake:2");

      await sql("UPDATE data.space_agent_registration_access SET grant_revision=3, grant_execution_revision=3 WHERE space_id='space-1' AND owner_user_id='owner-1' AND machine_id='machine:m1' AND harness='codex'");
      assert.equal(await find("fenced", "member-1", "ch-intake", { target: { ownerUserId: "owner-1" } }), undefined);
      await sql("UPDATE data.space_agent_registration_access SET grant_revision=1, grant_execution_revision=1 WHERE space_id='space-1' AND owner_user_id='owner-1' AND machine_id='machine:m1' AND harness='codex'; DELETE FROM data.space_members WHERE space_id='space-1' AND user_id='owner-1';");
      assert.equal(await find("rem-owner", "member-1", "ch-intake", { target: { ownerUserId: "owner-1" } }), undefined);
      assert.equal(await find("unbound", "member-1", "ch-intake", { excludeInstanceIds: new Set(["ch-intake:2"]) }), undefined);
    }));

  integration("busy-queued model/effort switches persist across sleep and settle receipts + system annotations atomically", async () => {
    const setup = new Client({ connectionString: url });
    await setup.connect();
    const id = `pending-switch-${process.pid}-${Date.now()}`, space = `space-${id}`, channel = `channel-${id}`, owner = `human-${id}`;
    const instanceId = `${channel}:1`, runId = `${instanceId}#1`;
    try {
      await seedSpaceGraph(setup, { spaceId: space, ownerUserId: owner, channels: [channel], controlHead: true });
      await setup.query("INSERT INTO control.channel_space_directory (channel_id,space_id,updated_at) VALUES ($1,$2,now())", [channel, space]);
      await setup.query("INSERT INTO data.runs (run_id,owner_user_id,channel_id,status,version,metadata_json,created_at,updated_at) VALUES ($1,$2,$3,'running',1,$4::jsonb,now(),now())",
        [runId, owner, channel, JSON.stringify({ agentName: "claude", machineId: "mach-1", executionKey: "ek-1" })]);
      await setup.query("INSERT INTO data.instances (instance_id,run_id,channel_id,channel_instance_id,status,rest_state,version,created_at,updated_at) VALUES ($1,$2,$3,1,'busy',NULL,1,now(),now())", [instanceId, runId, channel]);

      const db = postgresDatabase(setup);
      const repo = new PostgresRegistrationRebornRepository(db, db, { spaceId: space, shardId: "shard-0", placementEpoch: 1 });
      await repo.recordActiveRunPendingChoice({ commandId: `${id}:q1`, channelId: channel, instanceId, kind: "model", selected: "claude-opus-4-6", sourceMessageId: "msg-cmd-1",
        receipt: { switchRequestId: "sw-req-1", sourceMessageId: "msg-cmd-1", target: "claude:1", previousValue: "claude-sonnet-4-6" } });
      await repo.recordActiveRunPendingChoice({ commandId: `${id}:q2`, channelId: channel, instanceId, kind: "effort", selected: "high", sourceMessageId: "msg-cmd-1",
        receipt: { switchRequestId: "sw-req-2", sourceMessageId: "msg-cmd-1", target: "claude:1", previousValue: "medium" } });
      const meta1 = (await setup.query("SELECT metadata_json FROM data.runs WHERE run_id=$1", [runId])).rows[0].metadata_json;
      assert.deepEqual([meta1.wakeRuntimeModel, meta1.wakeRuntimeModelSource, meta1.wakeRuntimeEffort, meta1.pendingControlSwitches["sw-req-1"].sourceMessageId],
        ["claude-opus-4-6", "msg-cmd-1", "high", "msg-cmd-1"]);

      await setup.query("UPDATE data.runs SET status='exited' WHERE run_id=$1", [runId]);
      await setup.query("UPDATE data.instances SET rest_state='sleeping' WHERE instance_id=$1", [instanceId]);
      const facts = await repo.switchTargetFacts({ commandId: `${id}:facts`, channelId: channel, ordinal: 1 });
      assert.deepEqual([facts?.state, facts?.wakeModel, facts?.currentEffort], ["asleep", "claude-opus-4-6", "high"]);

      await setup.query("UPDATE data.runs SET status='running' WHERE run_id=$1", [runId]);
      await setup.query("UPDATE data.instances SET rest_state=NULL WHERE instance_id=$1", [instanceId]);
      const cModel = await repo.consumeActiveRunPendingSwitchReceipt({ commandId: `${id}:cm`, channelId: channel, instanceId, switchRequestId: "sw-req-1", kind: "model", selected: "claude-opus-4-6" });
      assert.deepEqual([cModel?.sourceMessageId, cModel?.previousValue, cModel?.target], ["msg-cmd-1", "claude-sonnet-4-6", "claude:1"]);
      const meta2 = (await setup.query("SELECT metadata_json FROM data.runs WHERE run_id=$1", [runId])).rows[0].metadata_json;
      assert.deepEqual([meta2.wakeRuntimeModel, meta2.pendingControlSwitches["sw-req-1"], meta2.wakeRuntimeEffort], [undefined, undefined, "high"]);

      const cEffort = await repo.consumeActiveRunPendingSwitchReceipt({ commandId: `${id}:ce`, channelId: channel, instanceId, switchRequestId: "sw-req-2", kind: "effort", selected: "high" });
      assert.deepEqual([cEffort?.sourceMessageId, cEffort?.previousValue], ["msg-cmd-1", "medium"]);
      const meta3 = (await setup.query("SELECT metadata_json FROM data.runs WHERE run_id=$1", [runId])).rows[0].metadata_json;
      assert.deepEqual([meta3.wakeRuntimeEffort, meta3.pendingControlSwitches["sw-req-2"]], [undefined, undefined]);

      const msgId = "msg-cmd-1";
      await setup.query(`INSERT INTO data.messages (space_id,channel_id,message_id,timeline_sequence,entity_version,author_kind,author_id,message_kind,content_hash,payload_kind,payload_ref,sent_at,updated_at,created_at,search_rank_sequence,payload_bundle_base64,body_hash,sender_snapshot_digest,record_digest,annotations_json,reactions_json,attachments_json)
        VALUES ($1,$2,$3,1,1,'user',$4,'message','hash','inline','inline',now(),now(),now(),$3,'e30=','h','s','r','[]'::jsonb,'[]'::jsonb,'[]'::jsonb)`, [space, channel, msgId, owner]);
      const msgRepo = new PostgresMessageRepository(db, { resolveSpacePlacement: async () => ({ spaceId: space, shardId: "shard-0", placementEpoch: 1 }) });
      const annId = `${COMMAND_RESULT_ANNOTATION_NAMESPACE}:${msgId}:controls`;
      const patchMsg = (s, transform) => msgRepo.patchSystemAnnotation({ requestId: `${id}:${s}`, spaceId: space, channelId: channel, messageId: msgId, namespace: COMMAND_RESULT_ANNOTATION_NAMESPACE, annotationId: annId, transform });
      await patchMsg("init", () => ({ controls: [
        { kind: "model", target: "claude:1", status: "switched", selected: "claude-opus-4-6", nextTurn: true },
        { kind: "effort", target: "claude:1", status: "switched", selected: "high", nextTurn: true },
      ] }));
      await patchMsg("m", (p) => ({ controls: p.controls.map((c) => (c.kind === "model" ? { kind: "model", target: c.target, status: "switched", selected: "claude-opus-4-6", summary: "已切到 claude-opus-4-6" } : c)) }));
      await patchMsg("e", (p) => ({ controls: p.controls.map((c) => (c.kind === "effort" ? { kind: "effort", target: c.target, status: "switched", selected: "high", summary: "已切到 high" } : c)) }));
      const settled = (await setup.query("SELECT annotations_json FROM data.messages WHERE message_id=$1", [msgId])).rows[0].annotations_json[0].payload.controls;
      assert.deepEqual([settled[0].summary, settled[0].nextTurn, settled[1].summary, settled[1].nextTurn], ["已切到 claude-opus-4-6", undefined, "已切到 high", undefined]);
    } finally { await setup.end(); }
  });

  integration("lost turn COMMIT replies reconcile on PostgreSQL without another write (HUB-HK/HJ)", () =>
    withIsolatedDb("turn_receipts", async ({ client, url: dbUrl, role }) => {
      await seedOwnedTestSpace(client, "space", "owner");
      await client.query("INSERT INTO data.channels(channel_id,space_id,name,name_key,mode,search_rank_sequence,version,created_at,updated_at) VALUES ('channel','space','Room','room','open','channel',1,now(),now())");
      let commits = 0, writes = 0, rollback = false;
      const db = createAuthorityDatabase({
        connectionString: dbUrl.toString(), shardId: "shard-0",
        clientFactory(config) {
          const c = new Client({ ...config, options: `-c role=${role}` });
          const query = c.query.bind(c);
          c.query = async (sql, ...args) => {
            if (sql === "COMMIT") { commits++; await query(rollback ? "ROLLBACK" : "COMMIT"); throw Object.assign(new Error("connection lost"), { code: "08006" }); }
            if (/INSERT INTO data\.(?:block_evaluation_traces|machine_turn_timings)/u.test(sql.text ?? sql)) writes++;
            return query(sql, ...args);
          };
          return c;
        },
      });
      const traces = new PostgresBlockEvaluationTraceRepository(db);
      const input = { requestId: "req", channelId: "channel", spaceId: "space", evaluationId: "eval",
        placement: { spaceId: "space", shardId: "shard-0", placementEpoch: 1 }, principal: { kind: "user", id: "owner" },
        actorInstanceId: "instance", actorName: "agent",
        turn: { turnId: "turn", startedAt: "2026-12-17T18:00:00Z", endedAt: "2026-12-17T18:01:00Z", steps: [], inProgress: true } };
      const timing = { requestId: "t", ownerUserId: "owner", machineId: "machine", harness: "codex", timing: { startedAtMillis: Date.now(), turnMs: 10 } };
      assert.deepEqual(await recordMachineTurnTiming(db, timing), { recorded: true });
      const { trace } = await traces.upsert(input);
      assert.deepEqual([trace.evaluationId, trace.status, "written_version" in trace], ["eval", "running", false]);
      assert.equal((await traces.upsert({ ...input, evaluationId: "next" })).settledStale[0].evaluationId, "eval");
      assert.equal((await traces.settleRunningForInstance(input))[0].evaluationId, "next");
      assert.deepEqual(await traces.settleRunningForInstance(input), []);
      rollback = true;
      await assert.rejects(traces.upsert(input), DatabaseCommitUnknownError);
      await assert.rejects(recordMachineTurnTiming(db, { ...timing, machineId: "other" }), DatabaseCommitUnknownError);
      assert.deepEqual([writes, commits], [5, 6]);
    }, { authority: false }));
});
