import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { Client } from "pg";
import { createAuthorityDatabase, DatabaseCommitUnknownError, PostgresMessageRepository } from "../dist/index.js";
import { integration } from "./postgres-database.fixture.mjs";
import { connectionString, spaceSecretFixture } from "./space-secret-postgres.fixture.mjs";

const DIGEST = "3".repeat(64);

function loss() {
  return Object.assign(new Error("connection lost during COMMIT"), { code: "08006" });
}

function failingCommitDatabase() {
  const state = { commits: 0, writes: 0, rollback: false };
  const database = createAuthorityDatabase({
    connectionString, shardId: "shard-0", applicationName: "xmatrix-ack-commit-recovery-test",
    clientFactory(config) {
      const client = new Client(config);
      const query = client.query.bind(client);
      client.query = async (sql, ...args) => {
        const text = typeof sql === "string" ? sql : sql?.text;
        if (text === "COMMIT") {
          state.commits += 1;
          const first = state.commits === 1;
          await query(first && state.rollback ? "ROLLBACK" : "COMMIT");
          if (first) throw loss();
          return;
        }
        if (typeof text === "string" && /INSERT INTO data\.idempotency_keys/u.test(text)) state.writes += 1;
        return query(sql, ...args);
      };
      return client;
    },
  });
  return { database, state };
}

// XMATRIX-HUB-HK: prove a lost COMMIT reply on message.acknowledge reconciles
// via the exact idempotency_keys row version (xmin) on real PostgreSQL without
// replaying delivery cursor or idempotency writes.
integration("lost message.acknowledge COMMIT reconciles exact idempotency xmin on PostgreSQL (HUB-HK)", async () => {
  const f = await spaceSecretFixture();
  try {
    await f.client.query(`INSERT INTO data.messages
      (space_id,channel_id,message_id,timeline_sequence,entity_version,author_kind,author_id,
       message_kind,content_hash,payload_kind,payload_ref,sent_at,updated_at,created_at,
       search_rank_sequence,body_hash,payload_bundle_base64)
      VALUES ($1,$2,'msg-1',1,1,'user',$3,'xmatrix.message.text','h1','inline','ref-1',now(),now(),now(),'1','b1','AA'),
        ($1,$2,'msg-2',2,1,'user',$3,'xmatrix.message.text','h2','inline','ref-2',now(),now(),now(),'2','b2','AA')`,
    [f.ids.space, f.ids.channel, f.ids.owner]);

    const { database, state } = failingCommitDatabase();
    const repo = new PostgresMessageRepository(database);
    const acked = await repo.acknowledge({
      requestId: randomUUID(),
      commandId: `ack-commit:${randomUUID()}`,
      requestDigest: DIGEST,
      spaceId: f.ids.space,
      channelId: f.ids.channel,
      principal: { kind: "user", id: f.ids.owner },
      sequence: 1,
    });
    assert.equal(acked.ackedSequence, 1);
    assert.equal(acked.advanced, true);
    assert.equal(acked.committedSequence, 2);
    assert.equal(state.commits, 1, "lost COMMIT is reconciled, never replayed");
    assert.equal(state.writes, 1, "idempotency INSERT runs once");
    const { rows } = await f.client.query(
      "SELECT read_sequence::int AS seq FROM data.delivery_cursors WHERE space_id=$1 AND channel_id=$2 AND subject_id=$3",
      [f.ids.space, f.ids.channel, `user:${f.ids.owner}`],
    );
    assert.deepEqual(rows, [{ seq: 1 }]);

    // If the origin rolled back before COMMIT, confirmation must find no row
    // and preserve DatabaseCommitUnknownError without blindly replaying.
    state.commits = 0;
    state.rollback = true;
    state.writes = 0;
    await assert.rejects(() => repo.acknowledge({
      requestId: randomUUID(),
      commandId: `ack-rollback:${randomUUID()}`,
      requestDigest: DIGEST,
      spaceId: f.ids.space,
      channelId: f.ids.channel,
      principal: { kind: "user", id: f.ids.owner },
      sequence: 2,
    }), DatabaseCommitUnknownError);
    assert.equal(state.commits, 1);
    assert.equal(state.writes, 1);
    const afterRollback = await f.client.query(
      "SELECT read_sequence::int AS seq FROM data.delivery_cursors WHERE space_id=$1 AND channel_id=$2 AND subject_id=$3",
      [f.ids.space, f.ids.channel, `user:${f.ids.owner}`],
    );
    assert.deepEqual(afterRollback.rows, [{ seq: 1 }]);
  } finally {
    await f.client.query("DELETE FROM data.message_attention_revisions WHERE space_id=$1", [f.ids.space]);
    await f.client.query("DELETE FROM data.delivery_cursors WHERE space_id=$1", [f.ids.space]);
    await f.client.query("DELETE FROM data.messages WHERE space_id=$1", [f.ids.space]);
    await f.close();
  }
});
