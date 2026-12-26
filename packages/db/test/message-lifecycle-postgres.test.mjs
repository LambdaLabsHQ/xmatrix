import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { setTimeout as delay } from "node:timers/promises";
import { Client } from "pg";
import { CHANNEL_QUIET_MESSAGE_KIND, digestCanonicalCloneCborV1, XMATRIX_AI_REPLY_MESSAGE_KIND } from "@xmatrix/protocol";
import { requireAgentChannelAccess } from "../dist/agent-channel-access.js";
import { PostgresRegistrationRevocationRepository } from "../dist/agent-registration-revocation.js";
import { requireChannelCapability } from "../dist/channel-capability-policy.js";
import { fenceChannelRunsForStop, releaseDeclaredWaits } from "../dist/channel-stop-fence.js";
import {
  createAuthorityDatabase,
  DatabaseCommitUnknownError,
  databaseFailureEvidence,
  MessageAuthorityError,
  PostgresAgentInboxRepository,
  PostgresAppRepository,
  PostgresFirstMessageLaunchChoiceRepository,
  PostgresMessageAskRepository,
  PostgresMessageRepository,
  readDueFirstMessageSummons,
  readMessageAsks,
  resolveMessageWorkTarget,
} from "../dist/index.js";
import { recordMessageAskAtAppend } from "../dist/message-asks.js";
import { messageAuthoredForActor } from "../dist/message-invocation-selections.js";
import { PostgresRuntimeRepository } from "../dist/runtime-control.js";
import { initialMessageSource } from "../dist/runtime-initial-input.js";
import { PostgresSpaceControlRepository } from "../dist/space-control.js";
import { convergeRuntimeAccess } from "../scripts/migrate.mjs";
import { preparedTestMessage, seedTestMessageChannel, TEST_MESSAGE_HASH } from "./message-postgres-channel.fixture.mjs";
import { seedSpaceGraph, withIsolatedDb, withTestSchema } from "./pg-seed.fixture.mjs";
import { checkReadBudget } from "./postgres-read-cost.fixture.mjs";
import {
  boundedPostgresTransaction,
  connectionString,
  deleteSpaceRows,
  integration,
  integrationAuthority,
  postgresDatabase,
  seedMessageSpace,
  seedTestSpacePlacement,
} from "./postgres-database.fixture.mjs";
import { recoveringDatabase } from "./response-fault-postgres.fixture.mjs";
import { failingCommitDatabase, spaceSecretFixture } from "./space-secret-postgres.fixture.mjs";

// ── Human profile resolution, declared wait speech release, concurrent append replay ──

integration("Human message senders use current account profile while membership still authorizes them", async () => {
  await withIsolatedDb("message_human_profile", async ({ client, run, session }) => {
    await seedTestSpacePlacement(client, "space", new Date().toISOString());
    await run(`INSERT INTO control.auth_users(id,name,email,email_verified,image,created_at,updated_at) VALUES ('owner','QA Named Person','qa@example.test',true,NULL,now(),now())`);
    await run(`INSERT INTO data.spaces(space_id,owner_user_id,name,search_rank_sequence,version,created_at,updated_at) VALUES ('space','owner','QA','space',1,now(),now())`);
    await run(`INSERT INTO data.space_members(space_id,user_id,role,display_name,avatar_url,version,created_at,updated_at) VALUES ('space','owner','owner',NULL,'https://example.test/old-avatar.png',1,now(),now())`);
    await run(`INSERT INTO data.channels(channel_id,space_id,name,name_key,mode,search_rank_sequence,version,created_at,updated_at) VALUES ('channel','space','QA','qa','open','channel',1,now(),now())`);
    const repo = new PostgresMessageRepository(session);
    const input = () => ({ requestId: randomUUID(), spaceId: "space", channelId: "channel", principal: { kind: "user", id: "owner" } });
    const readers = [() => repo.senderIdentity(input()), async () => (await repo.prepareAppend({ ...input(), senderPrincipal: { kind: "user", id: "owner" } })).senderIdentity];
    for (const read of readers) {
      const id = await read();
      assert.deepEqual([id.displayName, id.avatarUrl], ["QA Named Person", null]);
    }
    await run("UPDATE control.auth_users SET name='QA Renamed Person',image='https://example.test/current.png' WHERE id='owner'");
    for (const read of readers) {
      const id = await read();
      assert.deepEqual([id.displayName, id.avatarUrl], ["QA Renamed Person", "https://example.test/current.png"]);
    }
    await run("DELETE FROM control.auth_users WHERE id='owner'");
    await run("UPDATE data.space_members SET display_name='Historical member' WHERE user_id='owner'");
    for (const read of readers) {
      const id = await read();
      assert.deepEqual([id.displayName, id.avatarUrl], ["Historical member", null]);
    }
    await run("INSERT INTO control.auth_users(id,name,email,email_verified,created_at,updated_at) VALUES ('outsider','Named outsider','outsider@example.test',true,now(),now())");
    await assert.rejects(repo.senderIdentity({ ...input(), principal: { kind: "user", id: "outsider" } }), (e) => e.code === "channel_not_found");
  }, { shard: true, authority: false });
});

integration("only someone else's live speech lets an asker move on from a declared wait", async () => {
  await withTestSchema("wait_speech", async ({ client, schema, rewrite }) => {
    await client.query(`CREATE TABLE ${schema}.messages (space_id text,channel_id text,message_id text,author_kind text,author_id text,timeline_sequence bigint,message_kind text,deleted_at timestamptz)`);
    await client.query(`CREATE TABLE ${schema}.message_attention (space_id text,channel_id text,message_id text,subject_id text,timeline_sequence bigint,awaiting_response boolean)`);
    await client.query(`CREATE TABLE ${schema}.message_attention_revisions (space_id text,subject_id text,channel_id text,revision bigint,updated_at timestamptz,PRIMARY KEY (space_id,subject_id,channel_id))`);
    await client.query(`INSERT INTO ${schema}.messages VALUES ('space','channel','question','agent','asker',1,'xmatrix.message.text',NULL),('space','channel','intervening','user','other',2,'xmatrix.system.secret-request',NULL)`);
    await client.query(`INSERT INTO ${schema}.message_attention VALUES ('space','channel','question','user:target',1,TRUE),('space','elsewhere','question-elsewhere','user:target',1,TRUE)`);
    const tx = boundedPostgresTransaction(client, rewrite);
    for (const [authorKind, authorId, messageKind, deleted, answered] of [
      ["user", "other", "xmatrix.system.secret-request", false, false],
      ["user", "other", "xmatrix.system.cross-space-read", false, false],
      ["agent", "other", "xmatrix.activity", false, false],
      ["system", "other", "xmatrix.message.text", false, false],
      ["agent", "asker", "xmatrix.message.text", false, false],
      ["user", "other", "xmatrix.message.text", true, false],
      ["user", "other", "xmatrix.message.text", false, true],
      ["agent", "other", "xmatrix.message.text", false, true],
    ]) {
      await client.query(`UPDATE ${schema}.message_attention SET awaiting_response=TRUE`);
      await client.query(`UPDATE ${schema}.messages SET author_kind=$1,author_id=$2,message_kind=$3,deleted_at=CASE WHEN $4 THEN now() ELSE NULL END WHERE message_id='intervening'`, [authorKind, authorId, messageKind, deleted]);
      await releaseDeclaredWaits(tx, { spaceId: "space", channelId: "channel", authorKind: "agent", authorIds: ["asker"], movedOnAt: 3, at: "2026-10-10T20:00:00Z" });
      const rows = (await client.query(`SELECT channel_id,awaiting_response FROM ${schema}.message_attention`)).rows;
      assert.equal(rows.find((r) => r.channel_id === "channel").awaiting_response, !answered);
      assert.equal(rows.find((r) => r.channel_id === "elsewhere").awaiting_response, true);
    }
    assert.equal((await client.query(`SELECT revision FROM ${schema}.message_attention_revisions`)).rows[0].revision, "2");
  });
});

integration("overlapping append retries return one receipt and mark only the quiet replay as reused", async () => {
  await withIsolatedDb("append_replay", async ({ client, db }) => {
    const { space, channel, user } = await seedTestMessageChannel(client, { prefix: "replay", id: "1", spaceName: "Concurrent append" });
    const repo = new PostgresMessageRepository(db);
    const scope = { spaceId: space, channelId: channel, commandId: "first", requestId: "original" };
    const { sequence } = await repo.reserveAppendSequence({ ...scope, observedPostgresHead: 0 });
    const input = {
      ...scope, sequence, messageId: "first-message", requestDigest: TEST_MESSAGE_HASH,
      principal: { kind: "user", id: user }, senderKind: "user", senderId: user,
      messageKind: CHANNEL_QUIET_MESSAGE_KIND, sentAt: new Date().toISOString(), prepared: preparedTestMessage(),
    };
    await client.query("BEGIN");
    await client.query("SELECT 1 FROM data.channels WHERE channel_id=$1 FOR UPDATE", [channel]);
    const attempts = [repo.append(input), repo.append({ ...input, requestId: "retry" })];
    const settled = Promise.allSettled(attempts);
    try {
      const deadline = Date.now() + 3_000;
      for (;;) {
        await client.query("SELECT pg_stat_clear_snapshot()");
        const { rows } = await client.query(`SELECT count(*)::int AS waiting FROM pg_stat_activity WHERE datname=current_database() AND cardinality(pg_blocking_pids(pid))>0`);
        if (rows[0].waiting === 2) break;
        assert.ok(Date.now() < deadline);
        await delay(10);
      }
    } finally {
      await client.query("ROLLBACK");
      await settled;
    }
    const results = await Promise.all(attempts);
    const receipt = await repo.append(input);
    assert.deepEqual([receipt.reused, receipt.messageId, receipt.sequence], [true, input.messageId, sequence]);
    assert.deepEqual(results.filter((r) => r.reused), [receipt]);
    for (const r of results) assert.deepEqual([r.messageId, r.sequence], [input.messageId, sequence]);
    assert.equal((await client.query("SELECT count(*)::int AS n FROM data.messages")).rows[0].n, 1);
    await assert.rejects(repo.append({ ...input, commandId: "different" }), { code: "message_exists" });
    await assert.rejects(repo.append({ ...input, requestDigest: "b".repeat(64) }), { code: "idempotency_conflict" });
  });
});

// ── Acknowledge COMMIT recovery, questionnaire settlement, system annotations ──

integration("lost message.acknowledge COMMIT reconciles exact idempotency xmin on PostgreSQL (HUB-HK)", async () => {
  const f = await spaceSecretFixture();
  try {
    await f.client.query(`INSERT INTO data.messages (space_id,channel_id,message_id,timeline_sequence,entity_version,author_kind,author_id,message_kind,content_hash,payload_kind,payload_ref,sent_at,updated_at,created_at,search_rank_sequence,body_hash,payload_bundle_base64)
      VALUES ($1,$2,'msg-1',1,1,'user',$3,'xmatrix.message.text','h1','inline','ref-1',now(),now(),now(),'1','b1','AA'),
             ($1,$2,'msg-2',2,1,'user',$3,'xmatrix.message.text','h2','inline','ref-2',now(),now(),now(),'2','b2','AA')`,
    [f.ids.space, f.ids.channel, f.ids.owner]);
    const { database, state } = failingCommitDatabase({ applicationName: "xmatrix-ack-commit-recovery-test", writePattern: /INSERT INTO data\.idempotency_keys/u });
    const repo = new PostgresMessageRepository(database);
    const ack = (prefix, sequence) => repo.acknowledge({ requestId: randomUUID(), commandId: `${prefix}:${randomUUID()}`, requestDigest: "3".repeat(64), spaceId: f.ids.space, channelId: f.ids.channel, principal: { kind: "user", id: f.ids.owner }, sequence });
    const cursorRows = async () => (await f.client.query("SELECT acknowledged_sequence::int AS seq FROM data.delivery_cursors WHERE space_id=$1 AND channel_id=$2 AND subject_id=$3", [f.ids.space, f.ids.channel, `user:${f.ids.owner}`])).rows;

    const acked = await ack("ack-commit", 1);
    assert.deepEqual([acked.ackedSequence, acked.advanced, acked.committedSequence, state.commits, state.writes], [1, true, 2, 1, 1]);
    assert.deepEqual(await cursorRows(), [{ seq: 1 }]);

    state.commits = 0; state.rollback = true; state.writes = 0;
    await assert.rejects(() => ack("ack-rollback", 2), DatabaseCommitUnknownError);
    assert.deepEqual([state.commits, state.writes], [1, 1]);
    assert.deepEqual(await cursorRows(), [{ seq: 1 }]);
  } finally {
    for (const t of ["message_attention_revisions", "delivery_cursors", "messages"]) {
      await f.client.query(`DELETE FROM data.${t} WHERE space_id=$1`, [f.ids.space]);
    }
    await f.close();
  }
});

integration("questionnaire card settles once, only asker withdraws, wait ends, and system judgments recover pre-COMMIT loss (HUB-BV)", async () => {
  const client = new Client({ connectionString });
  await client.connect();
  const now = "2026-10-14T00:00:00.000Z";
  const Q_SPACE = "space-questionnaire-settle";
  const S_SPACE = "space-system-annotation";
  const seedSys = async () => {
    await seedMessageSpace(client, { space: S_SPACE, channel: "conversation", at: now, tables: ["data.outbox", "data.message_mutations", "data.idempotency_keys", "data.message_annotations", "data.messages", "data.channels", "data.spaces"] });
    for (const [messageId, seq, recalled] of [["status", 1, false], ["recalled", 2, true]]) {
      await client.query(`INSERT INTO data.messages (space_id,channel_id,message_id,timeline_sequence,entity_version,author_kind,author_id,message_kind,content_hash,payload_kind,payload_ref,sent_at,updated_at,search_rank_sequence,legacy_body,created_at,recalled_at,invocation_input_version)
        VALUES ($1,'conversation',$2,$3,1,'agent','agent-1','xmatrix.message.text','hash','inline','inline',$4,$4,$2,'Progress: running tests',$4,$5,1)`, [S_SPACE, messageId, seq, now, recalled ? now : null]);
    }
  };
  try {
    // 1. Questionnaire settlement
    await seedMessageSpace(client, { space: Q_SPACE, channel: "questionnaire-conversation", at: now, members: [{ id: "owner", role: "owner" }], tables: ["data.agent_inbox", "data.outbox", "data.message_mutations", "data.idempotency_keys", "data.message_attention", "data.message_attention_revisions", "data.message_annotations", "data.messages", "data.channels", "data.space_members", "data.spaces"] });
    for (const [mid, seq] of [["card", 1], ["other-card", 2]]) {
      await client.query(`INSERT INTO data.messages (space_id,channel_id,message_id,timeline_sequence,entity_version,author_kind,author_id,message_kind,content_hash,payload_kind,payload_ref,sent_at,updated_at,search_rank_sequence,legacy_body,created_at,invocation_input_version)
        VALUES ($1,'questionnaire-conversation',$2,$3,1,'agent','instance-1','xmatrix.message.text','hash','inline','inline',$4,$4,$2,'Codex asks: Which branch?',$4,1)`, [Q_SPACE, mid, seq, now]);
    }
    await client.query(`INSERT INTO data.message_attention (space_id,subject_id,channel_id,message_id,timeline_sequence,kind,created_at,awaiting_response)
      VALUES ($1,'user:owner','questionnaire-conversation','card',1,'mention',$2,TRUE),($1,'user:owner','questionnaire-conversation','card',1,'reply',$2,TRUE)`, [Q_SPACE, now]);
    const authDb = integrationAuthority();
    const repo = new PostgresMessageRepository(authDb);
    const inbox = new PostgresAgentInboxRepository(authDb);
    const settle = (input) => repo.settleQuestionnaire({ requestId: "settle", spaceId: Q_SPACE, channelId: "questionnaire-conversation", requestDigest: "b".repeat(64), ...input });

    assert.equal(await settle({ messageId: "card", settlement: { state: "cancelled" }, askedByInstanceId: "instance-2" }), null);
    assert.deepEqual(await settle({ messageId: "card", settlement: { state: "cancelled" }, askedByInstanceId: "instance-1" }), { state: { state: "cancelled" }, changed: true });
    assert.deepEqual(await settle({ messageId: "card", settlement: { state: "answered", answers: { q: ["main"] } } }), { state: { state: "cancelled" }, changed: false });

    const scope = { requestId: "check", spaceId: Q_SPACE, channelId: "questionnaire-conversation" };
    const answer = { messageId: "other-card", settlement: { state: "answered", answers: { q: ["main"] } }, participant: { kind: "user", id: "owner" }, answerRoute: () => ({ targetInstanceId: "instance-1", requestKey: "rq-1" }) };
    const inboxId = "questionnaire-answer:other-card";
    await inbox.enqueue({ ...scope, inboxId, wakeKind: "switch-continuation", body: "" });
    await assert.rejects(settle(answer), { code: "questionnaire_wake_conflict" });
    assert.deepEqual((await client.query(`SELECT annotations_json FROM data.messages WHERE space_id=$1 AND message_id='other-card'`, [Q_SPACE])).rows, [{ annotations_json: [] }]);
    await client.query("DELETE FROM data.agent_inbox WHERE space_id=$1 AND inbox_id=$2", [Q_SPACE, inboxId]);
    assert.equal(await settle({ ...answer, answerRoute: () => undefined }), null);
    await assert.rejects(settle({ ...answer, participant: { kind: "user", id: "other" } }));
    await inbox.enqueue({ ...scope, inboxId: "mirror", wakeKind: "switch-continuation", body: "", targetInstanceId: "instance-1" });
    const results = await Promise.all([settle(answer), settle({ ...answer, settlement: { state: "answered", answers: { q: ["beta"] } } })]);
    const winners = results.filter((r) => r.changed);
    assert.equal(winners.length, 1);
    assert.deepEqual(results[0].state, results[1].state);
    const { wake } = winners[0];
    assert.deepEqual([wake.inboxId, wake.targetInstanceId], [inboxId, "instance-1"]);
    assert.deepEqual(wake.payload, { kind: "xmatrix.questionnaire_answer.v1", requestKey: "rq-1", questionnaireMessageId: "other-card", xmatrixQuestionnaireInstanceId: "instance-1", answers: winners[0].state.answers });
    const pending = (inst) => inbox.listPendingForInstance({ ...scope, instanceId: inst, limit: 1, wakeKind: "questionnaire-answer" });
    const ack = (inst) => inbox.acknowledge({ ...scope, instanceId: inst, inboxId, wakeKind: "questionnaire-answer" });
    assert.deepEqual(await pending("instance-2"), []);
    assert.equal(await ack("instance-2"), false);
    assert.deepEqual((await pending("instance-1")).map((e) => e.payload), [wake.payload]);
    assert.deepEqual([await ack("instance-1"), await ack("instance-1")], [true, false]);
    assert.deepEqual(await pending("instance-1"), []);
    assert.equal(await settle({ messageId: "missing", settlement: { state: "cancelled" } }), null);
    const [card] = (await client.query(`SELECT entity_version,invocation_input_version,annotations_json FROM data.messages WHERE space_id=$1 AND message_id='card'`, [Q_SPACE])).rows;
    assert.deepEqual([Number(card.entity_version), Number(card.invocation_input_version), card.annotations_json[0].namespace, card.annotations_json[0].authorUserId], [2, 1, "xmatrix.questionnaire", "system:xmatrix"]);
    assert.deepEqual((await client.query(`SELECT awaiting_response FROM data.message_attention WHERE space_id=$1 AND message_id='card'`, [Q_SPACE])).rows.map((w) => w.awaiting_response), [false, false]);
    assert.equal(Number((await client.query(`SELECT revision FROM data.message_attention_revisions WHERE space_id=$1 AND subject_id='user:owner'`, [Q_SPACE])).rows[0].revision), 1);

    // 2. System annotation idempotency & HUB-BV fault recovery
    await seedSys();
    const judgment = { requestId: "judge", spaceId: S_SPACE, channelId: "conversation", messageId: "status", namespace: "xmatrix.command-result", annotationId: "xmatrix.command-result:status", payload: { note: "later" }, requestDigest: "a".repeat(64) };
    const ann = await repo.annotateAsSystem(judgment);
    assert.deepEqual([ann.authorUserId, ann.payload], ["system:xmatrix", { note: "later" }]);
    assert.equal(await repo.annotateAsSystem({ ...judgment, requestId: "again" }), null);
    assert.equal(await repo.annotateAsSystem({ ...judgment, messageId: "recalled", annotationId: "xmatrix.command-result:recalled" }), null);
    await assert.rejects(repo.annotateAsSystem({ ...judgment, namespace: "memory" }), /reserved namespace/u);
    assert.deepEqual((await client.query(`SELECT actor_kind,actor_id,mutation_kind FROM data.message_mutations WHERE space_id=$1 AND message_id='status'`, [S_SPACE])).rows, [{ actor_kind: "system", actor_id: "xmatrix", mutation_kind: "annotation" }]);

    for (const scenario of ["recover", "recall", "twice", "answered", "commit"]) {
      await seedSys();
      const failure = scenario === "answered" ? Object.assign(new Error("database rejection"), { code: "57014" }) : new Error("Query read timeout");
      const fault = {
        matches: scenario === "commit" ? /^COMMIT$/u : /INSERT INTO data\.outbox/u,
        remaining: scenario === "twice" ? 2 : 1, error: failure, checkouts: [],
        ...(scenario === "twice" ? { errors: [new Error("Query read timeout"), failure] } : {}),
        ...(scenario === "recall" ? { afterClose: () => client.query("UPDATE data.messages SET recalled_at=now() WHERE space_id=$1 AND message_id='status'", [S_SPACE]) } : {}),
      };
      const { database, clients } = recoveringDatabase(() => fault);
      const session = database.openSession();
      const sRepo = new PostgresMessageRepository(session, true);
      const sInput = { ...judgment, requestId: scenario, payload: { note: "Machine stopped" } };
      try {
        if (scenario === "recover" || scenario === "recall") {
          const res = await sRepo.annotateAsSystem(sInput);
          assert.equal(res?.authorUserId ?? null, scenario === "recall" ? null : "system:xmatrix");
          assert.equal(await sRepo.annotateAsSystem(sInput), null);
        } else {
          await assert.rejects(sRepo.annotateAsSystem(sInput), (e) => {
            if (scenario === "commit") assert.ok(e instanceof DatabaseCommitUnknownError);
            else assert.equal(e, failure);
            if (scenario === "twice") assert.equal(databaseFailureEvidence(e).length, 2);
            return true;
          });
        }
      } finally {
        await session.close();
      }
      assert.equal(fault.checkouts.length, scenario === "twice" ? 2 : 1);
      assert.ok(clients.every((e) => e.ended));
      for (const ab of fault.checkouts) {
        assert.equal(ab.queries.includes("COMMIT"), scenario === "commit");
        assert.equal(ab.queries.includes("ROLLBACK"), scenario === "answered");
      }
      const mutations = Number(scenario === "recover" || scenario === "commit");
      const [row] = (await client.query(`SELECT entity_version,invocation_input_version,annotations_json FROM data.messages WHERE space_id=$1 AND message_id='status'`, [S_SPACE])).rows;
      assert.deepEqual([Number(row.entity_version), Number(row.invocation_input_version), row.annotations_json.length], [1 + mutations, 1, mutations]);
      for (const table of ["message_annotations", "message_mutations", "outbox", "idempotency_keys"]) {
        assert.equal(Number((await client.query(`SELECT count(*) FROM data.${table} WHERE space_id=$1`, [S_SPACE])).rows[0].count), mutations, `${scenario}:${table}`);
      }
    }
    await authDb.close?.();
  } finally {
    await client.end();
  }
});

// ── Channel capability locking, channel_configure (HUB-7N), outbox entity-version recovery ──

integration("Channel capability locks serialize access changes and concurrent appends without deadlocks", async () => {
  assert.ok(connectionString, "XMATRIX_TEST_POSTGRES_URL is required");
  const id = `message-lifecycle-${randomUUID()}`;
  const first = new Client({ connectionString, application_name: `${id}-first` });
  const second = new Client({ connectionString, application_name: `${id}-second` });
  await Promise.all([first.connect(), second.connect()]);
  const scope = { spaceId: id, channelId: id, principal: { kind: "user", id }, error: (f) => new MessageAuthorityError(f.code, f.status, f.message) };
  try {
    await first.query(`INSERT INTO data.spaces (space_id,owner_user_id,name,search_rank_sequence,version,metadata_json,created_at,updated_at) VALUES ($1,$1,'Lock test',$1,1,'{}',now(),now())`, [id]);
    await first.query(`INSERT INTO data.space_members (space_id,user_id,role,version,created_at,updated_at) VALUES ($1,$1,'owner',1,now(),now())`, [id]);
    await first.query(`INSERT INTO data.channels (channel_id,space_id,name,name_key,mode,search_rank_sequence,version,metadata_json,created_at,updated_at) VALUES ($1,$1,'Lock test',$1,'open',$1,1,'{}',now(),now())`, [id]);

    // 1. message_active_command blocks mode change until COMMIT
    await first.query("BEGIN");
    await requireChannelCapability(boundedPostgresTransaction(first), { ...scope, capability: "message_active_command" });
    await second.query("SET lock_timeout = '250ms'");
    await assert.rejects(second.query("UPDATE data.channels SET mode='closed' WHERE space_id=$1 AND channel_id=$1", [id]), (e) => e?.code === "55P03");
    await first.query("COMMIT");
    assert.equal((await second.query("UPDATE data.channels SET mode='closed' WHERE space_id=$1 AND channel_id=$1 RETURNING mode", [id])).rows[0]?.mode, "closed");

    // 2. Concurrent message_append queues on Channel row instead of lock-upgrade deadlock
    await first.query("UPDATE data.channels SET mode='open' WHERE space_id=$1 AND channel_id=$1", [id]);
    await first.query("BEGIN");
    await requireChannelCapability(boundedPostgresTransaction(first), { ...scope, capability: "message_append" });
    await second.query("BEGIN");
    await second.query("SET LOCAL lock_timeout = '250ms'");
    await assert.rejects(requireChannelCapability(boundedPostgresTransaction(second), { ...scope, capability: "message_append" }), (e) => e?.code === "55P03");
    await second.query("ROLLBACK");
    await first.query("SET LOCAL lock_timeout = '250ms'");
    await first.query("UPDATE data.channels SET activity_at=now() WHERE space_id=$1 AND channel_id=$1", [id]);
    await first.query("COMMIT");
    await second.query("BEGIN");
    await requireChannelCapability(boundedPostgresTransaction(second), { ...scope, capability: "message_append" });
    await second.query("COMMIT");
  } finally {
    await Promise.all([first.query("ROLLBACK").catch(() => {}), second.query("ROLLBACK").catch(() => {}), second.query("RESET lock_timeout").catch(() => {})]);
    for (const t of ["channels", "space_members", "spaces"]) await first.query(`DELETE FROM data.${t} WHERE space_id=$1`, [id]).catch(() => {});
    await Promise.all([first.end(), second.end()]);
  }
});

integration("same-Space channel_configure serializes space_control_heads without 40001 and Space Flow reads skip deleted Channels (HUB-7N)", async () => {
  await withIsolatedDb("channel_configure_7n", async ({ client, db }) => {
    const spaceId = `space-${randomUUID()}`, channelId = `ch-${randomUUID()}`, now = "2026-12-15T19:42:00.000Z";
    await seedSpaceGraph(client, { spaceId, ownerUserId: "owner", spaceName: "Space 7N", at: now, controlHead: true, channels: [{ channelId, name: "General" }] });
    await client.query(`UPDATE data.space_control_heads SET commit_sequence=1 WHERE space_id=$1`, [spaceId]);
    await client.query(`INSERT INTO control.channel_space_directory (channel_id, space_id, updated_at) VALUES ($1,$2,$3)`, [channelId, spaceId, now]);

    await client.query("BEGIN");
    await client.query("UPDATE data.space_control_heads SET commit_sequence = commit_sequence + 1, updated_at = $2 WHERE space_id = $1", [spaceId, now]);
    const repo = new PostgresSpaceControlRepository(db, "shard-0");
    const p = repo.mutateChannel({ kind: "channel_configure", requestId: randomUUID(), commandId: `cmd-${randomUUID()}`, channelId, actorUserId: "owner", expectedVersion: 1, at: "2026-12-15T19:42:24.000Z", summary: "Updated under head contention" }, undefined, spaceId);
    await delay(150);
    await client.query("COMMIT");
    assert.equal((await p).entityVersion, 2);
    assert.equal(Number((await client.query("SELECT commit_sequence FROM data.space_control_heads WHERE space_id=$1", [spaceId])).rows[0].commit_sequence), 3);

    const dupInput = { kind: "channel_configure", requestId: randomUUID(), commandId: `dup-${randomUUID()}`, channelId, actorUserId: "owner", at: "2026-12-15T19:42:25.000Z", summary: "Idempotent concurrent update" };
    const [first, second] = await Promise.all([repo.mutateChannel(dupInput, undefined, spaceId), repo.mutateChannel({ ...dupInput }, undefined, spaceId)]);
    assert.deepEqual([first.entityVersion, second.entityVersion], [3, 3]);

    const apps = new PostgresAppRepository(db);
    await client.query(`INSERT INTO data.channels (channel_id,space_id,name,name_key,mode,search_rank_sequence,version,created_at,updated_at) VALUES ('ch-sub',$1,'Feed','feed','open','pg:feed',1,$2,$2),('ch-other',$1,'Other','other','open','pg:other',1,$2,$2)`, [spaceId, now]);
    const connectionId = await apps.ensureSpaceConnection({ requestId: randomUUID(), channelId, spaceId, actorUserId: "owner" });
    for (const cid of ["ch-sub", "ch-other"]) {
      await apps.command({ commandId: randomUUID(), principal: { kind: "user", id: "owner" }, connectionId, channelId: cid, sourceKind: "repository", sourceRef: "space:flows", features: ["updates"] }, "put-relation");
    }
    const routes = (originChannelId) => apps.connectorEventRoutes({ requestId: randomUUID(), connectionId, sourceRef: "space:flows", originChannelId, limit: 1 });
    assert.deepEqual(await routes("ch-sub"), []);
    await client.query("UPDATE data.channels SET mode='deleted' WHERE channel_id='ch-other'");
    assert.deepEqual((await routes(channelId)).map((r) => r.channelId), ["ch-sub"]);
    assert.deepEqual((await repo.listRecentOpenSpaceFlows({ requestId: randomUUID(), spaceId, excludeChannelId: "ch-sub", limit: 10 })).map((f) => f.channelId), [channelId]);
  }, { shard: true });
});

integration("Message outbox uses entity versions for non-first messages and recovers legacy append events", async () => {
  assert.ok(connectionString, "XMATRIX_TEST_POSTGRES_URL is required");
  const id = `message-outbox-${randomUUID()}`;
  const client = new Client({ connectionString });
  await client.connect();
  const role = `message_outbox_${randomUUID().replaceAll("-", "")}`;
  await client.query(`CREATE ROLE ${role} NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT`);
  await client.query("BEGIN");
  await convergeRuntimeAccess(client, role);
  await client.query("COMMIT");
  const runtimeUrl = new URL(connectionString);
  runtimeUrl.searchParams.set("options", `-c role=${role}`);
  const db = createAuthorityDatabase({ connectionString: runtimeUrl.toString(), shardId: id, applicationName: "message-outbox-regression", statementTimeoutMs: 5000 });
  const repo = new PostgresMessageRepository(db);
  const prepared = preparedTestMessage("outbox", "4".repeat(64));
  const scope = { spaceId: id, channelId: id, principal: { kind: "user", id } };
  const append = async (seq) => {
    const input = { ...scope, requestId: `${id}:a:${seq}`, commandId: `${id}:a:${seq}`, messageId: `${id}:${seq}`, sequence: seq, requestDigest: "1".repeat(64), senderKind: "user", senderId: id, messageKind: "xmatrix.message.text", sentAt: new Date().toISOString(), prepared, senderSnapshot: { userId: id } };
    assert.equal((await repo.reserveAppendSequence({ ...input, observedPostgresHead: seq - 1 })).sequence, seq);
    const res = await repo.append(input);
    assert.deepEqual([res.sequence, res.entityVersion], [seq, 1]);
    const { liveRouting: _, ...receipt } = res;
    assert.deepEqual(await repo.append(input), receipt);
    return input.messageId;
  };
  const recall = (messageId, expectedEntityVersion = 1, o = {}) => repo.tombstone({ ...scope, requestId: `${messageId}:r`, commandId: `${messageId}:r`, messageId, expectedEntityVersion, requestDigest: "5".repeat(64), kind: "recall", redactedContentHash: "6".repeat(64), ...o });
  try {
    await client.query(`INSERT INTO control.postgres_shards (shard_id,state,capacity_class,created_at,updated_at) VALUES ($1,'active','test',now(),now())`, [id]);
    await client.query(`INSERT INTO control.space_placement (space_id,shard_id,placement_epoch,state,target_shard_id,plan_class,created_at,updated_at) VALUES ($1,$1,1,'active',NULL,'test',now(),now())`, [id]);
    await client.query(`INSERT INTO data.spaces (space_id,owner_user_id,name,search_rank_sequence,version,metadata_json,created_at,updated_at) VALUES ($1,$1,'Outbox',$1,1,'{}',now(),now())`, [id]);
    await client.query(`INSERT INTO data.space_members (space_id,user_id,role,version,created_at,updated_at) VALUES ($1,$1,'owner',1,now(),now())`, [id]);
    await client.query(`INSERT INTO data.channels (channel_id,space_id,name,name_key,mode,search_rank_sequence,version,metadata_json,created_at,updated_at) VALUES ($1,$1,'Outbox',$1,'closed',$1,1,'{}',now(),now())`, [id]);
    await client.query(`INSERT INTO data.space_billing_usage (space_id,created_at,updated_at) VALUES ($1,now(),now())`, [id]);

    await append(1);
    const second = await append(2);
    const recalled = await recall(second);
    assert.equal(recalled.entityVersion, 2);
    assert.ok(recalled.recalledAt);
    assert.deepEqual(await recall(second), recalled);
    const ev2 = (await client.query(`SELECT aggregate_sequence,payload_json FROM data.outbox WHERE space_id=$1 AND aggregate_id=$2 ORDER BY aggregate_sequence`, [id, second])).rows;
    assert.deepEqual(ev2.map((r) => [Number(r.aggregate_sequence), r.payload_json.sequence]), [[1, 2], [2, 2]]);

    const third = await append(3);
    const createId = `message:${id}:${third}:1`;
    await client.query(`UPDATE data.outbox SET aggregate_sequence=3,status='leased',attempts=2,lease_until=now()+interval '1 minute' WHERE outbox_id=$1`, [createId]);
    const original = (await client.query("SELECT * FROM data.outbox WHERE outbox_id=$1", [createId])).rows[0];
    await assert.rejects(recall(third, 1, { principal: { kind: "user", id: `${id}:outsider` } }), (e) => e.code === "channel_not_found");
    await assert.rejects(recall(third, 99), (e) => e.code === "message_version_conflict");
    assert.deepEqual((await client.query("SELECT * FROM data.outbox WHERE outbox_id=$1", [createId])).rows[0], original);

    await client.query(`INSERT INTO data.outbox (outbox_id,space_id,topic,aggregate_kind,aggregate_id,aggregate_sequence,payload_json,status,attempts,available_at,created_at,updated_at) VALUES ($1,$2,'message','message',$3,2,'{}','pending',0,now(),now(),now())`, [`${id}:conflict`, id, third]);
    await assert.rejects(recall(third), (e) => e.code === "23505");
    assert.deepEqual((await client.query("SELECT * FROM data.outbox WHERE outbox_id=$1", [createId])).rows[0], original);
    await client.query("DELETE FROM data.outbox WHERE outbox_id=$1", [`${id}:conflict`]);
    assert.equal((await repo.updatePrepared({ ...scope, requestId: `${third}:edit`, commandId: `${third}:edit`, messageId: third, expectedEntityVersion: 1, requestDigest: "7".repeat(64), editedAt: new Date().toISOString(), prepared })).entityVersion, 2);
    assert.equal((await recall(third, 2)).entityVersion, 3);
    assert.deepEqual((await client.query("SELECT * FROM data.outbox WHERE outbox_id=$1", [createId])).rows[0], { ...original, aggregate_sequence: "1" });
    assert.deepEqual((await client.query(`SELECT aggregate_sequence FROM data.outbox WHERE space_id=$1 AND aggregate_id=$2 ORDER BY aggregate_sequence`, [id, third])).rows.map((r) => Number(r.aggregate_sequence)), [1, 2, 3]);

    const fourth = await append(4);
    await client.query("UPDATE data.outbox SET aggregate_sequence=4 WHERE outbox_id=$1", [`message:${id}:${fourth}:1`]);
    const dec = await Promise.allSettled(["a", "b"].map((s) => recall(fourth, 1, { kind: "delete", commandId: `${fourth}:d:${s}` })));
    assert.deepEqual([dec.filter((x) => x.status === "fulfilled").length, dec.filter((x) => x.status === "rejected").length], [1, 1]);
    const delRow = (await client.query(`SELECT entity_version,payload_bundle_base64,deleted_at FROM data.messages WHERE space_id=$1 AND message_id=$2`, [id, fourth])).rows[0];
    assert.deepEqual([Number(delRow.entity_version), delRow.payload_bundle_base64, Boolean(delRow.deleted_at)], [2, null, true]);

    const fifth = await append(5);
    await client.query("UPDATE data.outbox SET aggregate_sequence=2 WHERE outbox_id=$1", [`message:${id}:${fifth}:1`]);
    await assert.rejects(recall(fifth), (e) => e.code === "23505");
    assert.equal(Number((await client.query("SELECT entity_version FROM data.messages WHERE space_id=$1 AND message_id=$2", [id, fifth])).rows[0].entity_version), 1);
  } finally {
    await db.close?.();
    await deleteSpaceRows(client, id, ["idempotency_keys", "outbox", "message_mutations", "messages", "message_sequence_reservations", "channel_message_sequences", "channel_content_counters", "space_billing_usage", "space_storage_usage", "space_members", "channels", "spaces"], { shard: true });
    await client.query(`DROP OWNED BY ${role}`);
    await client.query(`DROP ROLE ${role}`);
    await client.end();
  }
});

// ── Work target, message asks, and Run/message lock ordering ──────────────────

integration("resolveMessageWorkTarget broadcasts to Channel peers regardless of sleep while respecting bare mentions", async () => {
  await withIsolatedDb("message_work_target", async ({ client, run, db }) => {
    const at = "2026-12-01T08:00:00Z", H = "a".repeat(64), DB = "b".repeat(64), DC = "c".repeat(64);
    const placement = { spaceId: "sp-1", shardId: "shard-0", placementEpoch: 1 };
    await seedMessageSpace(client, { space: "sp-1", channel: "ch-1", at, tables: [], members: [{ id: "owner-1", role: "owner" }, { id: "owner-2", role: "member" }] });
    await run(`UPDATE data.space_members SET display_name = CASE user_id WHEN 'owner-1' THEN 'Daniel' ELSE 'Alice' END WHERE space_id='sp-1' AND user_id IN ('owner-1','owner-2')`);
    await run(`INSERT INTO control.auth_users (id,name,email,email_verified,handle,created_at,updated_at) VALUES ('owner-1','Daniel','daniel@example.test',true,'daniel',$1,$1),('owner-2','Alice','alice@example.test',true,'alice',$1,$1)`, [at]);
    await run(`INSERT INTO data.space_members (space_id,user_id,role,display_name,version,created_at,updated_at) SELECT 'sp-1','member-'||g,'member','Member '||g,1,$1,$1 FROM generate_series(1,2500) g`, [at]);
    await run(`INSERT INTO control.auth_users (id,name,email,email_verified,handle,created_at,updated_at) SELECT 'member-'||g,'Member '||g,'member-'||g||'@example.test',true,'member_'||g,$1,$1 FROM generate_series(1,2500) g`, [at]);
    await run(`INSERT INTO data.agent_registrations VALUES ('owner-1','m-1','claude',1,$1,$1),('owner-2','m-2','codex',1,$1,$1)`, [at]);
    await run(`INSERT INTO data.space_agent_registrations (space_id,owner_user_id,machine_id,harness,display_name,configuration_json,version,created_at,updated_at) VALUES ('sp-1','owner-1','m-1','claude','reviewer','{}',1,$1,$1),('sp-1','owner-2','m-2','codex','codex','{}',1,$1,$1)`, [at]);
    await run(`INSERT INTO data.runs (run_id,owner_user_id,channel_id,status,version,metadata_json,created_at,updated_at) VALUES
      ('ch-1:1#1','owner-1','ch-1','running',1,'{}',$1,'2026-12-01T10:00:00Z'),('ch-1:2#1','owner-2','ch-1','running',1,'{}',$1,'2026-12-01T10:01:00Z'),
      ('ch-1:3#1','owner-1','ch-1','stopping',1,'{}',$1,'2026-12-01T10:09:00Z'),('ch-1:4#1','owner-1','ch-1','running',1,'{"stopRequest":{"sourceMessageId":"stop-1"}}',$1,'2026-12-01T10:09:00Z'),
      ('ch-1:5#1','owner-1','ch-1','running',1,'{}',$1,'2026-12-01T10:09:00Z'),('ch-1:6#1','owner-1','ch-1','running',1,'{}',$1,'2026-12-01T10:09:00Z'),
      ('ch-1:7#1','owner-2','ch-1','stopped',1,'{}',$1,'2026-12-01T10:09:00Z'),('ch-1:8#1','owner-1','ch-1','exited',1,'{}',$1,'2026-12-01T09:00:00Z'),
      ('ch-1:9#1','owner-2','ch-1','exited',1,'{}',$1,'2026-12-01T09:30:00Z'),('ch-1:10#1','owner-1','ch-1','starting',1,'{}',$1,'2026-12-01T10:10:00Z')`, [at]);
    await run(`INSERT INTO data.registration_stop_intents (run_id,space_id,owner_user_id,machine_id,harness,instance_id,channel_id,hostname,execution_key,allocation_id,reason_code,control_id,state) VALUES ('ch-1:5#1','sp-1','owner-1','m-1','claude','ch-1:5','ch-1','host-1','ek-5','alloc-5','revoked','ctrl-stop-5','pending')`);
    await run(`INSERT INTO data.instances (instance_id,run_id,channel_id,channel_instance_id,status,rest_state,presentation_json,version,created_at,updated_at) VALUES
      ('ch-1:1','ch-1:1#1','ch-1',1,'idle',NULL,NULL,1,$1,'2026-12-01T10:00:00Z'),('ch-1:2','ch-1:2#1','ch-1',2,'idle',NULL,NULL,1,$1,'2026-12-01T10:01:00Z'),
      ('ch-1:3','ch-1:3#1','ch-1',3,'idle',NULL,NULL,1,$1,'2026-12-01T10:09:00Z'),('ch-1:4','ch-1:4#1','ch-1',4,'idle',NULL,NULL,1,$1,'2026-12-01T10:09:00Z'),
      ('ch-1:5','ch-1:5#1','ch-1',5,'idle',NULL,NULL,1,$1,'2026-12-01T10:09:00Z'),('ch-1:6','ch-1:6#1','ch-1',6,'idle',NULL,'{"offlineReason":"machine_offline"}',1,$1,'2026-12-01T10:09:00Z'),
      ('ch-1:7','ch-1:7#1','ch-1',7,'offline',NULL,NULL,1,$1,'2026-12-01T10:09:00Z'),('ch-1:8','ch-1:8#1','ch-1',8,'offline','sleeping',NULL,1,$1,'2026-12-01T09:00:00Z'),
      ('ch-1:9','ch-1:9#1','ch-1',9,'offline','interrupted',NULL,1,$1,'2026-12-01T09:30:00Z'),('ch-1:10','ch-1:10#1','ch-1',10,'offline',NULL,NULL,1,$1,'2026-12-01T10:10:00Z')`, [at]);
    await run(`INSERT INTO data.agent_message_executions (binding_id,space_id,channel_id,run_id,instance_id,execution_id,revision,binding_digest,report_digest,source_message_id,source_entity_version,source_body_hash,source_sequence,source_count,state,started_at_millis,updated_at_millis,finished_at_millis,created_at,observed_at,expires_at)
      SELECT 'hist-'||g,'sp-1','ch-1','ch-1:'||(100+(g%20))||'#1','ch-1:'||(100+(g%20)),'exec-'||g,1,$1,$2,'hist-msg-'||g,1,$3,g,1,'completed',100,500+g,500+g,now()-interval '1 day',now()-interval '1 day',now()+interval '7 days' FROM generate_series(1,5000) g`, [DB, DC, H]);
    await run(`INSERT INTO data.messages (space_id,channel_id,message_id,timeline_sequence,entity_version,author_kind,author_id,message_kind,content_hash,payload_kind,payload_ref,preview_json,sent_at,updated_at,created_at,search_rank_sequence,body_hash) VALUES
      ('sp-1','ch-1','msg-a',1,1,'agent','ch-1:1','xmatrix.message.text','h1','inline','r1','{"senderSnapshot":{"instanceId":"ch-1:1"}}',now(),now(),now(),'seq-1',$1),
      ('sp-1','ch-1','msg-sleep',2,1,'agent','ch-1:8','xmatrix.message.text','h2','inline','r2','{"senderSnapshot":{"instanceId":"ch-1:8"}}',now(),now(),now(),'seq-2',$1),
      ('sp-1','ch-1','msg-term',3,1,'agent','ch-1:7','xmatrix.message.text','h3','inline','r3','{"senderSnapshot":{"instanceId":"ch-1:7"}}',now(),now(),now(),'seq-3',$1)`, [H]);
    await run("ANALYZE data.agent_message_executions, data.instances, data.runs");

    const resolve = (opts) => db.transaction({ requestId: randomUUID(), operation: "message.work-target.test", placement }, (tx) => resolveMessageWorkTarget(tx, { spaceId: "sp-1", channelId: "ch-1", ...opts }));
    for (const opts of [
      { body: "please check this", senderKind: "user" },
      { body: "follow up on A", senderKind: "user", replyToMessageId: "msg-a" },
      { body: "resume your draft", senderKind: "user", replyToMessageId: "msg-sleep" },
      { body: "checking old block", senderKind: "user", replyToMessageId: "msg-term" },
      { body: "checking old block", senderKind: "agent", senderInstanceId: "ch-1:2", replyToMessageId: "msg-term" },
      { body: "my status update", senderKind: "agent", senderInstanceId: "ch-1:2" },
      { body: "replying to A", senderKind: "agent", senderInstanceId: "ch-1:2", replyToMessageId: "msg-a" },
    ]) assert.deepEqual(await resolve(opts), { mode: "all_live", targetInstanceId: null });

    assert.deepEqual(await resolve({ body: "@daniel what do you think", senderKind: "user" }), { mode: "none", targetInstanceId: null });
    assert.deepEqual(await resolve({ body: "@claude check this", senderKind: "user" }), { mode: "bypass" });
    assert.deepEqual(await resolve({ body: "@reviewer look at this", senderKind: "user" }), { mode: "bypass" });

    await run("UPDATE data.runs SET status='stopped' WHERE run_id='ch-1:1#1'");
    await run("UPDATE data.instances SET status='offline' WHERE instance_id='ch-1:1'");
    assert.deepEqual(await resolve({ body: "solo agent post", senderKind: "agent", senderInstanceId: "ch-1:2" }), { mode: "all_live", targetInstanceId: null });

    await run(`INSERT INTO data.registration_stop_intents (run_id,space_id,owner_user_id,machine_id,harness,instance_id,channel_id,hostname,execution_key,allocation_id,reason_code,control_id,state) VALUES ('ch-1:9#1','sp-1','owner-2','m-2','codex','ch-1:9','ch-1','host-2','ek-9','alloc-9','snapshot_cleanup','ctrl-stop-9','pending')`);
    await run("UPDATE data.runs SET status='stopped' WHERE run_id='ch-1:2#1'");
    await run("UPDATE data.instances SET status='offline' WHERE instance_id='ch-1:2'");
    assert.deepEqual(await resolve({ body: "Continue interrupted", senderKind: "user" }), { mode: "all_live", targetInstanceId: null });
    await run("UPDATE data.instances SET rest_state='stopped' WHERE rest_state IN ('sleeping','interrupted')");
    assert.deepEqual(await resolve({ body: "No peers", senderKind: "user" }), { mode: "none", targetInstanceId: null });
  }, { shard: true });
});

integration("Channel open bounds Ask and AI reply lookups by the requested window before and after ANALYZE", async (t) => {
  await withIsolatedDb("open_asks", async ({ client, run }) => {
    await seedMessageSpace(client, { space: "space", channel: "flow", at: new Date().toISOString(),
      tables: [], members: [{ id: "owner", role: "owner" }] });
    await run("ALTER TABLE data.messages SET (autovacuum_enabled=false)");
    const ids = Array.from({ length: 40 }, (_, i) => `m${14961 + i}`);
    const hash = await digestCanonicalCloneCborV1("help");
    const insert = `INSERT INTO data.messages(space_id,channel_id,message_id,timeline_sequence,entity_version,
      author_kind,author_id,message_kind,content_hash,payload_kind,payload_ref,sent_at,updated_at,created_at,search_rank_sequence,body_hash)`;
    await run(`${insert} SELECT 'space','flow','m'||i,i,1,'user','owner','xmatrix.message.text','hash','inline',
      'ref',now(),now(),now(),'rank'||i,$1 FROM generate_series(1,15000) i`, [hash]);
    await run(`INSERT INTO data.message_asks(space_id,channel_id,message_id,author_user_id,input_version,body_hash,commit_certified)
      SELECT 'space','flow',id,'owner',1,$2,true FROM unnest($1::text[]) id`, [ids, hash]);
    await run(`${insert} SELECT 'space','flow','xmatrix-ai:'||id,15000+i,1,'system','xmatrix',$2,'hash','inline',
      'ref',now(),now(),now(),'reply'||i,'reply' FROM unnest($1::text[]) WITH ORDINALITY r(id,i)`, [ids.slice(0, 2), XMATRIX_AI_REPLY_MESSAGE_KIND]);
    await run("UPDATE data.messages SET recalled_at=now() WHERE message_id=$1", [`xmatrix-ai:${ids[1]}`]);

    for (const statistics of ["initial", "analyzed"]) {
      if (statistics === "analyzed") await run("ANALYZE data.messages, data.message_asks, data.channels, data.space_members");
      const { result, cost, wallUs } = await checkReadBudget(client, {
        queries: ["runtime_agent_launches_envelope_v3"], rows: 1, receivedBytes: 4096,
        rowWork: 100 * ids.length, bufferAccesses: 50 * ids.length,
      }, (tx) => {
        const db = { cacheMode: "disabled", transaction: (_ctx, read) => read(tx) };
        return new PostgresRuntimeRepository(db, "shard-0").queryAgentLaunches({
          requestId: randomUUID(), channelId: "flow", actorUserId: "owner", sourceMessageIds: ids,
          resolvedPlacement: { spaceId: "space", shardId: "shard-0", placementEpoch: 1 },
        });
      });
      t.diagnostic(JSON.stringify({ statistics, ...cost, wallUs }));
      assert.deepEqual(result.asks.map(a => a.messageId), ids);
      assert.deepEqual(result.asks.filter(a => !a.canAsk).map(a => a.messageId), [ids[0]]);
    }
  }, { authority: false });
});

integration("unaddressed message asks require one current author choice and serialize against edits, stops, and Jev", async (t) => {
  await withIsolatedDb("message_asks", async ({ client, run, db }) => {
    const placement = { spaceId: "space", shardId: "shard-0", placementEpoch: 1 };
    const asks = new PostgresMessageAskRepository(db, placement);
    const choices = new PostgresFirstMessageLaunchChoiceRepository(db, placement);
    const body = "Find why the login test flakes";
    const req = (id, extra = {}) => ({ requestId: randomUUID(), channelId: id, messageId: id, actorUserId: "owner", body, ...extra });
    const tx = (cb) => db.transaction({ requestId: randomUUID(), operation: "ask.test", placement }, cb);
    const read = (id) => tx((x) => readMessageAsks(x, id, [id], "owner"));
    const observe = (id, extra = {}) => tx((x) => recordMessageAskAtAppend(x, { spaceId: "space", ...req(id, extra) }));
    const pick = (id, harness = "codex", extra = {}) => asks.claim(req(id, { harness, ...extra }));
    const authored = (id) => tx((x) => messageAuthoredForActor(x, { spaceId: "space", channelId: id, messageId: `xmatrix-summon:${id}`, authorKind: "system", authorId: "xmatrix", actorUserId: "owner" }));
    const channel = async (id, { metadata = {}, sequence = 2, age = 0, text = body, author = "owner", kind = "xmatrix.message.text" } = {}) => {
      await run(`INSERT INTO data.channels(channel_id,space_id,name,name_key,mode,search_rank_sequence,version,metadata_json,created_at,updated_at) VALUES($1,'space',$1,$1,'open',$1,1,$2::jsonb,now(),now())`, [id, JSON.stringify(metadata)]);
      await run(`INSERT INTO data.messages(space_id,channel_id,message_id,timeline_sequence,entity_version,author_kind,author_id,message_kind,content_hash,payload_kind,payload_ref,sent_at,updated_at,created_at,search_rank_sequence,body_hash) VALUES('space',$1,$1,$2,1,'user',$3,$4,'hash','inline','ref',now()-make_interval(secs => $5),now(),now(),$1,$6)`, [id, sequence, author, kind, age, await digestCanonicalCloneCborV1(text)]);
    };
    const cloneMsg = (src, id, seq) => run(`INSERT INTO data.messages SELECT (jsonb_populate_record(NULL::data.messages, to_jsonb(m) || $2::jsonb)).* FROM data.messages m WHERE m.message_id=$1`, [src, JSON.stringify({ message_id: id, timeline_sequence: seq, search_rank_sequence: id })]);

    await seedMessageSpace(client, { space: "space", channel: "seed", at: new Date().toISOString(), tables: [], members: [{ id: "owner", role: "owner" }, { id: "other", role: "member" }] });
    for (const harness of ["codex", "claude"]) {
      await run(`INSERT INTO data.agent_registrations VALUES('owner','machine',$1,1,now(),now())`, [harness]);
      await run(`INSERT INTO data.space_agent_registrations VALUES('space','owner','machine',$1,$1,'{}',1,now(),now())`, [harness]);
      await run(`INSERT INTO data.space_agent_registration_access(space_id,owner_user_id,machine_id,harness,grant_state,grant_revision,grant_limits,policy_state,policy_revision,policy_limits,updated_at) VALUES('space','owner','machine',$1,'active',1,'{}','enabled',1,'{}',now())`, [harness]);
    }

    await t.test("named, later, welcome, untracked, controls, cards, and uncertified rows", async () => {
      for (const [id, settings] of [["named", { sequence: 1 }], ["later", {}], ["welcome", { metadata: { welcome: true } }]]) {
        await channel(id, settings); await observe(id); await observe(id);
        assert.deepEqual(await read(id), [{ channelId: id, messageId: id, state: "unaddressed", canAsk: true }]);
        assert.equal((await run("SELECT count(*)::int AS n FROM data.first_message_launch_choices WHERE channel_id=$1", [id]))[0].n, 0);
      }
      const res = await Promise.allSettled([pick("named"), pick("named", "claude")]);
      assert.equal(res.filter((r) => r.status === "fulfilled").length, 1);
      const [choice] = await run("SELECT chosen_harness FROM data.first_message_launch_choices WHERE channel_id='named'");
      await pick("named", choice.chosen_harness);
      assert.equal((await read("named"))[0].canAsk, false);
      assert.equal(await authored("named"), true);
      await assert.rejects(pick("later", "codex", { actorUserId: "other" }), (e) => e.code === "message_ask_unavailable");

      for (const [id, settings] of [["old", { age: 120 }], ["untracked", {}], ["control", { text: "/stop all" }], ["connector", { text: "@github:comment:LambdaLabsHQ/xmatrix#1 hello" }], ["card", { kind: "xmatrix.onboarding" }], ["first", { sequence: 1, metadata: { autoName: true } }]]) {
        await channel(id, settings);
        if (id !== "untracked") await observe(id, { body: settings.text ?? body });
        assert.ok((await read(id)).every((a) => !a.canAsk));
      }
      await choices.open({ requestId: "open", channelId: "first", messageId: "first", authorUserId: "owner" });
      await observe("first"); assert.equal((await read("first"))[0].canAsk, false);
      await choices.claim({ ...req("first"), by: "author" });
      await observe("first"); assert.equal((await read("first"))[0].canAsk, false);
      await assert.rejects(pick("untracked"), (e) => e.code === "message_ask_unavailable");

      await channel("uncertified"); await observe("uncertified");
      await run("UPDATE data.message_asks SET commit_certified=NULL WHERE message_id='uncertified'");
      assert.deepEqual(await read("uncertified"), []);
      await assert.rejects(pick("uncertified"), (e) => e.code === "message_ask_unavailable");
    });

    await t.test("follow-up recovery, concurrent asks, Jev race, attachments, failed reading, and mutations", async () => {
      await channel("followup", { sequence: 1, metadata: { autoName: true } });
      await cloneMsg("followup", "supplement", 2);
      await observe("followup", { messageId: "supplement" });
      const readF = () => tx((x) => readMessageAsks(x, "followup", ["supplement"], "owner"));
      assert.equal((await readF())[0].canAsk, false);
      await choices.open({ requestId: "f-open", channelId: "followup", messageId: "followup", authorUserId: "owner" });
      await choices.claim({ ...req("followup"), by: "author", harness: "codex" });
      assert.equal((await readF())[0].canAsk, false);
      await assert.rejects(pick("followup", "claude", { messageId: "supplement" }), (e) => e.code === "message_ask_unavailable");
      await choices.summoned({ requestId: "f-sum", channelId: "followup", messageId: "followup" });
      assert.equal((await readF())[0].canAsk, true);
      await pick("followup", "claude", { messageId: "supplement" });

      for (const state of ["none", "failed", "stale", "expired"]) {
        const id = `recover-${state}`, mid = `${id}-followup`;
        await channel(id, { sequence: 1, metadata: { autoName: true } });
        await choices.open({ requestId: `${id}-o`, channelId: id, messageId: id, authorUserId: "owner" });
        await cloneMsg(id, mid, 2);
        await observe(id, { messageId: mid });
        if (state === "none") await choices.claim({ ...req(id), by: "author" });
        if (state === "failed") await choices.fail({ requestId: `${id}-f`, channelId: id, messageId: id, failureCode: "registration_not_found" });
        if (state === "stale") await run("UPDATE data.messages SET recalled_at=now() WHERE message_id=$1", [id]);
        if (state === "expired") await run("UPDATE data.first_message_launch_choices SET created_at=now()-interval '16 minutes' WHERE message_id=$1", [id]);
        assert.equal((await tx((x) => readMessageAsks(x, id, [mid], "owner")))[0].canAsk, true, state);
        await pick(id, "codex", { messageId: mid });
      }

      await channel("two-asks"); await observe("two-asks"); await cloneMsg("two-asks", "other-ask", 3); await observe("two-asks", { messageId: "other-ask" });
      const two = await Promise.allSettled([pick("two-asks"), pick("two-asks", "claude", { messageId: "other-ask" })]);
      assert.equal(two.filter((r) => r.status === "fulfilled").length, 1);
      const [win] = await run("SELECT message_id,chosen_harness FROM data.first_message_launch_choices WHERE channel_id='two-asks'");
      await pick("two-asks", win.chosen_harness, { messageId: win.message_id });
      const other = win.message_id === "two-asks" ? "other-ask" : "two-asks";
      assert.equal((await tx((x) => readMessageAsks(x, "two-asks", [other], "owner")))[0].canAsk, false);
      await tx((x) => fenceChannelRunsForStop(x, { spaceId: "space", channelId: "two-asks", actorUserId: "owner", sourceMessageId: "stop", at: new Date().toISOString(), scope: { kind: "channel" } }));
      assert.equal((await tx((x) => readMessageAsks(x, "two-asks", [other], "owner")))[0].canAsk, true);

      await channel("race", { sequence: 1 }); await observe("race");
      await choices.open({ requestId: "late-open", channelId: "race", messageId: "race", authorUserId: "owner" });
      await run("UPDATE data.first_message_launch_choices SET deadline_at=now()-interval '1 second' WHERE channel_id='race'");
      const [author, jev] = await Promise.allSettled([pick("race"), choices.claim({ ...req("race"), by: "jev", harness: "claude" })]);
      const [dec] = await run("SELECT choice,chosen_harness,chosen_by FROM data.first_message_launch_choices WHERE channel_id='race'");
      assert.equal(dec.choice, "start");
      assert.equal(Number(author.status === "fulfilled") + Number(jev.status === "fulfilled" && jev.value.claimed), 1);
      assert.equal(dec.chosen_harness, dec.chosen_by === "author" ? "codex" : "claude");

      for (const id of ["attachment", "empty"]) await channel(id, { text: "" });
      await run(`UPDATE data.messages SET attachments_json='[{"attachmentId":"photo"}]' WHERE message_id='attachment'`);
      await observe("attachment", { body: "" }); await observe("empty", { body: "" });
      assert.equal((await read("attachment"))[0].canAsk, true);
      assert.deepEqual(await read("empty"), []);
      await pick("attachment", "codex", { body: "" });
      assert.equal(await authored("attachment"), true);

      await channel("failed", { sequence: 1, metadata: { autoName: true } });
      await choices.open({ requestId: "fl-o", channelId: "failed", messageId: "failed", authorUserId: "owner" });
      await choices.fail({ requestId: "fl-f", channelId: "failed", messageId: "failed", failureCode: "registration_not_found" });
      await observe("failed"); assert.equal((await read("failed"))[0].canAsk, true);
      await run("UPDATE data.first_message_launch_choices SET created_at=now()-interval '1 day' WHERE channel_id='failed'");
      await pick("failed");
      await run("UPDATE data.first_message_launch_choices SET chosen_at=now()-interval '30 seconds' WHERE channel_id='failed'");
      assert.deepEqual(await tx((x) => readDueFirstMessageSummons(x, "failed")), [{ messageId: "failed", authorUserId: "owner", harness: "codex" }]);

      // Pre-append vs post-append: before xmatrix-summon:<id> is appended, any edit/undo/recall/delete/stop
      // fences the pending choice (and a newer edit can supersede an unsummoned un-materialized automatic start);
      // once xmatrix-summon:<id> is committed, live-typing edits/undo on #1 keep it active while recall/delete/stop
      // on #1 or deleting the summon itself still fence it.
      for (const committed of [false, true]) for (const mode of ["manual", "automatic"]) {
        const events = committed ? ["unchanged", "edit", "undo", "recall", "delete", "stop", "delete-summon"] : ["unchanged", "edit", "undo", "recall", "delete", "stop"];
        for (const event of events) {
          const id = `${committed ? "" : "pre-"}${mode}-${event}`, mid = `xmatrix-summon:${id}`;
          await channel(id, { sequence: 1 }); await observe(id);
          if (mode === "manual") await pick(id);
          else assert.equal((await choices.claimChannelAutoSummon(req(id, { harness: "codex" }))).claimed, true);
          const src = { spaceId: "space", channelId: id, messageId: mid, actorUserId: "owner" };
          if (committed) {
            await cloneMsg(id, mid, 2);
            assert.ok(await tx((x) => initialMessageSource(x, src)), id);
          }
          if (event === "stop") await tx((x) => fenceChannelRunsForStop(x, { ...src, sourceMessageId: "stop", at: new Date().toISOString(), scope: { kind: "channel" } }));
          if (event === "edit" || event === "undo") {
            for (const text of event === "undo" ? ["changed", body] : ["changed"]) {
              await run(`UPDATE data.messages SET entity_version=entity_version+1,invocation_input_version=entity_version+1,body_hash=$2,edited_at=now() WHERE message_id=$1`, [id, await digestCanonicalCloneCborV1(text)]);
            }
          }
          if (event === "recall") await run("UPDATE data.messages SET recalled_at=now() WHERE message_id=$1", [id]);
          if (event === "delete") await run("UPDATE data.messages SET deleted_at=now() WHERE message_id=$1", [id]);
          if (event === "delete-summon") await run("UPDATE data.messages SET deleted_at=now() WHERE message_id=$1", [mid]);
          const ok = event === "unchanged" || (committed && (event === "edit" || event === "undo"));
          const checks = [await authored(id), await tx((x) => messageAuthoredForActor(x, { ...src, authorKind: "user", authorId: "owner" }))];
          if (committed) checks.push(Boolean(await tx((x) => initialMessageSource(x, src))));
          assert.deepEqual(checks, checks.map(() => ok), id);
          await run(`UPDATE data.first_message_launch_choices SET chosen_at=now()-interval '30 seconds',created_at=now()-interval '30 seconds' WHERE channel_id=$1`, [id]);
          assert.equal((await tx((x) => readDueFirstMessageSummons(x, id))).length, ok ? 1 : 0, id);
          if (!committed && mode === "automatic" && event === "edit") {
            assert.equal(await choices.isChannelEligibleForAutoSummon({ requestId: randomUUID(), channelId: id }), true, id);
            assert.equal((await choices.claimChannelAutoSummon(req(id, { harness: "claude", body: "changed", inputVersion: 2 }))).claimed, true, id);
          }
        }
      }

      await channel("revoked"); await observe("revoked");
      await run("UPDATE data.space_members SET role='viewer' WHERE user_id='owner'");
      assert.equal((await read("revoked"))[0].canAsk, false);
      await assert.rejects(choices.claimChannelAutoSummon(req("revoked", { harness: "codex" })), (e) => e.code === "channel_not_found");
      await assert.rejects(pick("revoked"), (e) => e.code === "channel_not_found");
      await run("UPDATE data.space_members SET role='owner' WHERE user_id='owner'");

      await channel("undo-before", { sequence: 1 });
      await run("UPDATE data.messages SET invocation_input_version=3,entity_version=3,edited_at=now() WHERE message_id='undo-before'");
      assert.equal((await choices.claimChannelAutoSummon(req("undo-before", { harness: "codex", inputVersion: 1 }))).claimed, false);
      assert.equal((await choices.claimChannelAutoSummon(req("undo-before", { harness: "codex", inputVersion: 3 }))).claimed, true);
      await run("UPDATE data.messages SET entity_version=4 WHERE message_id='undo-before'");
      assert.equal(await authored("undo-before"), true);
      await channel("decline", { sequence: 1 });
      assert.equal((await choices.claim({ ...req("decline"), by: "author" })).claimed, true);
      assert.equal((await choices.claimChannelAutoSummon(req("decline", { harness: "codex", inputVersion: 1 }))).claimed, false);
      await channel("sleeping");
      await run(`INSERT INTO data.instances(instance_id,run_id,channel_id,channel_instance_id,status,version,created_at,updated_at,rest_state) VALUES('sleeping:1','sleeping:1#1','sleeping',1,'offline',1,now(),now(),'sleeping')`);
      await observe("sleeping"); assert.deepEqual(await read("sleeping"), []);
    });
  }, { shard: true });
});

integration("Run and message operations order behind Channel stops and recheck current authority", async (t) => {
  await withIsolatedDb("message_run_locks", async ({ client, url }) => {
    const writer = new Client({ connectionString: url.toString() });
    const reader = new Client({ connectionString: url.toString() });
    await Promise.all([writer.connect(), reader.connect()]);
    const sql = (text, values) => client.query(text, values);
    const placement = { spaceId: "space", shardId: "shard-0", placementEpoch: 1 };
    const input = { requestId: "msg-read", spaceId: "space", channelId: "a", principal: { kind: "agent", id: "a:1" }, placement, runProof: { runId: "a:1#1", instanceId: "a:1", executionKey: "execution" } };
    const appendInput = { ...input, commandId: "append", messageId: "message", sequence: 1, requestDigest: "1".repeat(64), senderKind: "agent", senderId: "a:1", messageKind: "xmatrix.message.text", sentAt: new Date().toISOString(), prepared: preparedTestMessage("Test"), senderSnapshot: { kind: "agent", id: "a:1" } };
    let afterProof;
    const db = postgresDatabase(reader);
    const observed = (target) => ({ ...target, openSession: () => observed(target.openSession()), transaction: (ctx, cb) => target.transaction(ctx, (tx) => cb({ async query(q) { const res = await tx.query(q); if (q.name === "message_append_run_proof_v3" || q.name === "message_append_agent_probe_v1") await afterProof?.(); return res; } })) });
    const repo = new PostgresMessageRepository(observed(db));
    try {
      await seedSpaceGraph(client, { spaceId: "space", ownerUserId: "owner", spaceName: "Test", channels: ["a", "b"] });
      await sql(`INSERT INTO control.channel_space_directory(channel_id,space_id,updated_at) VALUES ('a','space',now())`);
      const resJson = JSON.stringify({ workspaces: [], models: [], capabilities: [] });
      await sql(`INSERT INTO data.agent_registrations VALUES ('owner','machine','codex',1,now(),now())`);
      await sql(`INSERT INTO data.space_agent_registrations VALUES ('space','owner','machine','codex','codex','{}',1,now(),now())`);
      await sql(`INSERT INTO data.space_agent_registration_access(space_id,owner_user_id,machine_id,harness,grant_state,grant_revision,grant_execution_revision,grant_limits,policy_state,policy_revision,policy_execution_revision,policy_limits,updated_at) VALUES ('space','owner','machine','codex','active',1,1,$1,'enabled',1,1,$1,now())`, [resJson]);
      await sql(`INSERT INTO data.runs(run_id,owner_user_id,channel_id,status,version,metadata_json,created_at,updated_at) VALUES ('a:1#1','owner','a','running',1,'{"executionKey":"execution"}',now(),now()),('b:1#1','owner','b','running',1,'{"executionKey":"execution"}',now(),now())`);
      await sql(`INSERT INTO data.instances(instance_id,run_id,channel_id,channel_instance_id,status,version,created_at,updated_at) VALUES ('a:1','a:1#1','a',1,'online',1,now(),now()),('b:1','b:1#1','b',1,'online',1,now(),now())`);
      await sql(`INSERT INTO data.run_agent_registrations(run_id,space_id,owner_user_id,machine_id,harness,actor_user_id,allocation_id,authorization_digest,grant_revision,grant_execution_revision,policy_revision,policy_execution_revision,requested_json) VALUES ('a:1#1','space','owner','machine','codex','owner','alloc-a',repeat('a',64),1,1,1,1,$1),('b:1#1','space','owner','machine','codex','owner','alloc-b',repeat('a',64),1,1,1,1,$1)`, [resJson]);
      await Promise.all([reader.query("SET lock_timeout = '250ms'"), writer.query("SET lock_timeout = '250ms'")]);

      await t.test("preflight reads past locks, stops preempt append, and reciprocal writers serialize", async () => {
        try {
          for (const status of ["running", "starting"]) {
            await writer.query("ROLLBACK");
            await sql("UPDATE data.runs SET status=$1 WHERE run_id='a:1#1'", [status]);
            await writer.query("BEGIN");
            for (const tb of ["channels", "runs", "instances", "run_agent_registrations", "space_members", "space_agent_registration_access"]) await writer.query(`SELECT 1 FROM data.${tb} FOR UPDATE`);
            assert.equal((await repo.prepareAppend(input)).agentRunIdentity.runId, "a:1#1");
            assert.equal((await repo.prepareAppend({ ...input, channelId: "b" })).agentRunIdentity.origin.channelId, "a");
            assert.equal((await repo.observedHead(input)).sequence, 0);
            assert.equal((await repo.httpAppendReceipt({ ...input, messageId: "absent" })).status, "not_found");
            await db.transaction({}, (tx) => requireAgentChannelAccess(tx, { spaceId: "space", channelId: "b", agentId: "a:1", runProof: input.runProof, capability: "content_history_read" }));
          }
        } finally { await writer.query("ROLLBACK"); }

        for (const isAppend of [false, true]) {
          await sql("UPDATE data.runs SET status='running' WHERE run_id='a:1#1'");
          await writer.query("BEGIN");
          await writer.query("SELECT 1 FROM data.channels WHERE channel_id='a' FOR UPDATE");
          afterProof = async () => { afterProof = undefined; await writer.query("UPDATE data.runs SET status='stopping' WHERE run_id='a:1#1'"); await writer.query("COMMIT"); };
          try {
            if (isAppend) await assert.rejects(repo.append(appendInput), (e) => e.code === "agent_run_forbidden");
            else { await repo.prepareAppend(input); await assert.rejects(repo.prepareAppend(input), (e) => e.code === "agent_run_forbidden"); }
          } finally { afterProof = undefined; await writer.query("ROLLBACK"); }
        }
        assert.equal((await sql("SELECT count(*) AS n FROM data.messages")).rows[0].n, "0");

        await sql("UPDATE data.runs SET status='running'");
        const access = (c, src, tgt) => requireAgentChannelAccess(boundedPostgresTransaction(c), { spaceId: "space", channelId: tgt, agentId: `${src}:1`, capability: "message_append", runProof: { runId: `${src}:1#1`, instanceId: `${src}:1`, executionKey: "execution" } });
        await Promise.all([writer.query("BEGIN"), reader.query("BEGIN")]);
        try {
          await access(writer, "a", "b");
          await assert.rejects(access(reader, "b", "a"), (e) => e.code === "55P03");
          await reader.query("ROLLBACK");
          await writer.query("UPDATE data.runs SET version=version+1 WHERE run_id='b:1#1'");
          await writer.query("UPDATE data.channels SET activity_at=now() WHERE channel_id='b'");
          await writer.query("COMMIT");
          await reader.query("BEGIN");
          await access(reader, "b", "a");
          await reader.query("UPDATE data.channels SET activity_at=now() WHERE channel_id='a'");
          await reader.query("COMMIT");
        } finally { await Promise.all([reader.query("ROLLBACK"), writer.query("ROLLBACK")]); }
      });

      const runtime = new PostgresRuntimeRepository(db);
      const waitForChannel = async () => {
        const deadline = Date.now() + 2_000;
        while (!(await sql("SELECT $1::int=ANY(pg_blocking_pids($2)) AS w", [writer.processID, reader.processID])).rows[0].w) {
          assert.ok(Date.now() < deadline);
          await delay(10);
        }
      };
      const connect = (cid) => runtime.mutate({ kind: "instance_connect", instanceId: "a:1", actorUserId: "owner", commandId: cid, at: new Date().toISOString() });
      const retry = (cid) => runtime.capacityRetryTransaction({ requestId: cid, runId: "a:1#1", channelId: "a", actorUserId: "owner" }, async (_tx, _r, ok) => ok);
      await reader.query("SET lock_timeout = '3s'");

      await t.test("stops, revocations, withdrawal, collaborative patches, and post-prepare revocation", async () => {
        for (const status of ["starting", "running"]) for (const op of ["connect", "retry"]) {
          await sql("UPDATE data.runs SET status=$1 WHERE run_id='a:1#1'", [status]);
          await writer.query("BEGIN"); await writer.query("SELECT 1 FROM data.channels WHERE channel_id='a' FOR UPDATE");
          const pending = (op === "connect" ? connect(`s-${status}`) : retry(`s-${status}`)).then((v) => ({ v }), (e) => ({ e }));
          let out;
          try { await waitForChannel(); await writer.query("UPDATE data.runs SET status='stopping' WHERE run_id='a:1#1'"); await writer.query("UPDATE data.instances SET status='offline' WHERE instance_id='a:1'"); await writer.query("COMMIT"); }
          finally { await writer.query("ROLLBACK"); out = await pending; }
          if (op === "connect") assert.equal(out.e?.code, "agent_run_not_live");
          else { assert.ifError(out.e); assert.equal(out.v, false); }
        }
        for (const op of ["connect", "retry"]) {
          await sql("UPDATE data.runs SET status='running' WHERE run_id='a:1#1'");
          await sql("UPDATE data.instances SET status='offline' WHERE instance_id='a:1'");
          await sql("UPDATE data.space_agent_registration_access SET grant_state='active'");
          await writer.query("BEGIN"); await writer.query("SELECT 1 FROM data.channels WHERE channel_id='a' FOR UPDATE");
          const pending = op === "connect" ? assert.rejects(connect("rev"), (e) => e.code === "registration_revoked") : retry("rev").then((ok) => assert.equal(ok, false));
          try { await waitForChannel(); await writer.query("UPDATE data.space_agent_registration_access SET grant_state='revoked'"); await writer.query("COMMIT"); }
          finally { await writer.query("ROLLBACK"); await pending; }
        }
        await sql("UPDATE data.runs SET status='running' WHERE run_id='a:1#1'");
        await writer.query("BEGIN"); await writer.query("SELECT 1 FROM data.channels WHERE channel_id='a' FOR UPDATE");
        const wPending = new PostgresRegistrationRevocationRepository(db).prepare("a").then((v) => ({ v }), (e) => ({ e }));
        let wOut;
        try { await waitForChannel(); await writer.query("UPDATE data.runs SET status='stopped' WHERE run_id='a:1#1'"); await writer.query("COMMIT"); }
        finally { await writer.query("ROLLBACK"); wOut = await wPending; await sql("UPDATE data.space_agent_registration_access SET grant_state='active'"); }
        assert.ifError(wOut.e); assert.equal(wOut.v, 1);

        await sql("UPDATE data.runs SET status='running',metadata_json='{\"executionKey\":\"execution\"}' WHERE run_id='a:1#1'");
        await sql(`INSERT INTO data.messages (space_id,channel_id,message_id,timeline_sequence,entity_version,author_kind,author_id,message_kind,content_hash,payload_kind,payload_ref,sent_at,updated_at,created_at,search_rank_sequence,body_hash,payload_bundle_base64) VALUES ('space','a','revision',1,1,'user','owner','xmatrix.message.text','hash','inline','ref',now(),now(),now(),'x','body','AA')`);
        const change = (proof, cid = "write-after-admission") => repo.applyDocumentPatchBatch({ ...input, principal: { ...input.principal, writeProof: proof }, commandId: cid, requestDigest: "d".repeat(64), operations: [{ kind: "edit", messageId: "revision", expectedEntityVersion: 1, editedAt: new Date().toISOString(), prepared: appendInput.prepared }] });
        await assert.rejects(change({ ...input.runProof, executionKey: "old" }), (e) => e.code === "agent_run_forbidden");
        await assert.rejects(change(undefined), (e) => e.code === "agent_run_proof_required");
        await sql("UPDATE data.space_agent_registration_access SET grant_state='revoked'");
        await assert.rejects(change(input.runProof), (e) => e.code === "registration_revoked");
        await sql("UPDATE data.space_agent_registration_access SET grant_state='active'");
        await sql("UPDATE data.runs SET metadata_json=metadata_json || '{\"executionCancellation\":true}' WHERE run_id='a:1#1'");
        await assert.rejects(change(input.runProof), (e) => e.code === "agent_run_forbidden");
        await sql("UPDATE data.runs SET metadata_json=metadata_json - 'executionCancellation' WHERE run_id='a:1#1'");
        const committed = await change(input.runProof);
        assert.deepEqual(await change(input.runProof), committed);
        await assert.rejects(change(input.runProof, "concurrent-patch"), (e) => e.code === "message_version_conflict");
        await sql("DELETE FROM data.messages WHERE message_id='revision'");

        await repo.prepareAppend(input);
        await sql("UPDATE data.space_agent_registration_access SET grant_state='revoked',grant_revision=2,grant_execution_revision=2");
        await assert.rejects(repo.append(appendInput), (e) => e.code === "registration_revoked");
        await assert.rejects(repo.prepareAppend({ ...input, channelId: "b" }), (e) => e.code === "registration_revoked");
        assert.equal((await sql("SELECT count(*) AS n FROM data.messages")).rows[0].n, "0");
      });
    } finally {
      await writer.query("ROLLBACK").catch(() => {});
      await Promise.all([writer.end(), reader.end()]);
    }
  }, { authority: false });
});
