import assert from "node:assert/strict";
import { connectionString, integration, seedMessageSpace, integrationAuthority } from "./postgres-database.fixture.mjs";

import { Client } from "pg";

import { PostgresMessageRepository, PostgresAgentInboxRepository } from "../dist/index.js";

/**
 * A questionnaire card settles once, as answered or withdrawn: the Hub's own
 * annotation records it and the card's wait on its person ends with it. Only
 * the asking Instance withdraws its card; the first settlement stands.
 */

const now = "2026-10-14T00:00:00.000Z";
const SPACE = "space-questionnaire-settle";
const DIGEST = "b".repeat(64);

integration("a card settles once, only its asker withdraws it, and its wait ends", async () => {
  const client = new Client({ connectionString });
  await client.connect();
  try {
    await seedMessageSpace(client, { space: SPACE, channel: "questionnaire-conversation", at: now,
      members: [{ id: "owner", role: "owner" }],
      tables: ["data.agent_inbox", "data.outbox", "data.message_mutations", "data.idempotency_keys", "data.message_attention",
      "data.message_attention_revisions", "data.message_annotations", "data.messages", "data.channels", "data.space_members", "data.spaces"] });
    for (const [messageId, sequence] of [["card", 1], ["other-card", 2]]) {
      await client.query(`INSERT INTO data.messages
        (space_id,channel_id,message_id,timeline_sequence,entity_version,author_kind,author_id,
         message_kind,content_hash,payload_kind,payload_ref,sent_at,updated_at,search_rank_sequence,
         legacy_body,created_at,invocation_input_version)
        VALUES ($1,'questionnaire-conversation',$2,$3,1,'agent','instance-1','xmatrix.message.text','hash','inline',
          'inline',$4,$4,$2,'Codex asks: Which branch?',$4,1)`,
        [SPACE, messageId, sequence, now]);
    }
    await client.query(`INSERT INTO data.message_attention
      (space_id,subject_id,channel_id,message_id,timeline_sequence,kind,created_at,awaiting_response)
      VALUES ($1,'user:owner','questionnaire-conversation','card',1,'mention',$2,TRUE),
        ($1,'user:owner','questionnaire-conversation','card',1,'reply',$2,TRUE)`, [SPACE, now]);
    const repository = new PostgresMessageRepository(integrationAuthority());
    const settle = (input) => repository.settleQuestionnaire({
      requestId: "settle", spaceId: SPACE, channelId: "questionnaire-conversation", requestDigest: DIGEST, ...input });

    assert.equal(await settle({ messageId: "card", settlement: { state: "cancelled" }, askedByInstanceId: "instance-2" }),
      null, "another Instance cannot withdraw this card");
    assert.deepEqual(await settle({ messageId: "card", settlement: { state: "cancelled" }, askedByInstanceId: "instance-1" }),
      { state: { state: "cancelled" }, changed: true });
    assert.deepEqual(await settle({ messageId: "card", settlement: { state: "answered", answers: { q: ["main"] } } }),
      { state: { state: "cancelled" }, changed: false }, "the first settlement stands");
    const inbox = new PostgresAgentInboxRepository(integrationAuthority());
    const scope = { requestId: "check", spaceId: SPACE, channelId: "questionnaire-conversation" };
    const answer = {
      messageId: "other-card",
      settlement: { state: "answered", answers: { q: ["main"] } },
      participant: { kind: "user", id: "owner" },
      answerRoute: () => ({ targetInstanceId: "instance-1", requestKey: "rq-1" }),
    };
    const inboxId = "questionnaire-answer:other-card";
    // A conflicting inbox id must roll back the entire edit, including the annotation.
    await inbox.enqueue({ ...scope, inboxId, wakeKind: "switch-continuation", body: "" });
    await assert.rejects(settle(answer), { code: "questionnaire_wake_conflict" });
    assert.deepEqual((await client.query(`SELECT annotations_json FROM data.messages
      WHERE space_id=$1 AND message_id='other-card'`, [SPACE])).rows, [{ annotations_json: [] }]);
    await client.query("DELETE FROM data.agent_inbox WHERE space_id=$1 AND inbox_id=$2", [SPACE, inboxId]);
    assert.equal(await settle({ ...answer, answerRoute: () => undefined }), null, "no broadcast without a route");
    await assert.rejects(settle({ ...answer, participant: { kind: "user", id: "other" } }));
    // More unrelated pending mirrors than the replay window cannot crowd out the answer.
    await inbox.enqueue({ ...scope, inboxId: "mirror", wakeKind: "switch-continuation", body: "", targetInstanceId: "instance-1" });
    const results = await Promise.all([settle(answer), settle({ ...answer,
      settlement: { state: "answered", answers: { q: ["beta"] } } })]);
    const winners = results.filter(r => r.changed);
    assert.equal(winners.length, 1);
    assert.deepEqual(results[0].state, results[1].state);
    const { wake } = winners[0];
    assert.equal(wake.inboxId, inboxId);
    assert.equal(wake.targetInstanceId, "instance-1");
    assert.deepEqual(wake.payload, { kind: "xmatrix.questionnaire_answer.v1", requestKey: "rq-1",
      questionnaireMessageId: "other-card", xmatrixQuestionnaireInstanceId: "instance-1", answers: winners[0].state.answers });
    const pending = instanceId => inbox.listPendingForInstance({ ...scope, instanceId, limit: 1, wakeKind: "questionnaire-answer" });
    assert.deepEqual(await pending("instance-2"), []);
    const ack = instanceId => inbox.acknowledge({ ...scope, instanceId, inboxId, wakeKind: "questionnaire-answer" });
    assert.equal(await ack("instance-2"), false);
    assert.deepEqual((await pending("instance-1")).map(entry => entry.payload), [wake.payload]);
    assert.equal(await ack("instance-1"), true);
    assert.equal(await ack("instance-1"), false);
    assert.deepEqual(await pending("instance-1"), []);
    assert.equal((await client.query("SELECT * FROM data.messages WHERE space_id=$1", [SPACE])).rowCount, 2);
    assert.equal(await settle({ messageId: "missing", settlement: { state: "cancelled" } }), null);

    const [card] = (await client.query(`SELECT entity_version,invocation_input_version,annotations_json
      FROM data.messages WHERE space_id=$1 AND message_id='card'`, [SPACE])).rows;
    assert.equal(Number(card.entity_version), 2);
    assert.equal(Number(card.invocation_input_version), 1, "settling a card is not new input to its run");
    assert.equal(card.annotations_json[0].namespace, "xmatrix.questionnaire");
    assert.equal(card.annotations_json[0].authorUserId, "system:xmatrix");
    const waits = (await client.query(`SELECT awaiting_response FROM data.message_attention
      WHERE space_id=$1 AND message_id='card'`, [SPACE])).rows;
    assert.deepEqual(waits.map((wait) => wait.awaiting_response), [false, false],
      "a settled card no longer waits on its person, however it addressed them");
    const [revision] = (await client.query(`SELECT revision FROM data.message_attention_revisions
      WHERE space_id=$1 AND subject_id='user:owner'`, [SPACE])).rows;
    assert.equal(Number(revision.revision), 1);
  } finally {
    await client.end();
  }
});
