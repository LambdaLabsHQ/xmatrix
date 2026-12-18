import assert from "node:assert/strict";
import { Client } from "pg";

import { createAuthorityDatabase, readBatchChannelHistoryTails } from "../dist/index.js";
import { connectionString as url, integration } from "./postgres-database.fixture.mjs";

async function seed(sql, id) {
  const space = `space-${id}`;
  const openA = `open-a-${id}`;
  const openB = `open-b-${id}`;
  const closedSecret = `closed-secret-${id}`;
  const reader = `reader-${id}`;
  const author = `author-${id}`;

  await sql(`INSERT INTO control.postgres_shards VALUES ('shard-0','active','shard-0',now(),now())
    ON CONFLICT DO NOTHING`);
  await sql(`INSERT INTO control.space_placement (space_id,shard_id,placement_epoch,state,plan_class,created_at,updated_at)
    VALUES ($1,'shard-0',1,'active','standard',now(),now())`, [space]);
  await sql(`INSERT INTO data.spaces
    (space_id,owner_user_id,name,search_rank_sequence,version,metadata_json,created_at,updated_at)
    VALUES ($1,$2,'BatchTails',$1,1,'{}',now(),now())`, [space, author]);
  await sql(`INSERT INTO data.space_members (space_id,user_id,role,display_name,version,created_at,updated_at)
    VALUES ($1,$2,'member','Reader',1,now(),now()),($1,$3,'owner','Author',1,now(),now())`,
  [space, reader, author]);

  const insertChannel = (channelId, mode) => sql(`INSERT INTO data.channels
    (channel_id,space_id,name,name_key,mode,search_rank_sequence,version,metadata_json,created_at,updated_at)
    VALUES ($1,$2,$1,$1,$3,$1,1,'{}'::jsonb,now(),now())`, [channelId, space, mode]);
  await insertChannel(openA, "open");
  await insertChannel(openB, "open");
  await insertChannel(closedSecret, "closed");

  const insertMessage = (channelId, messageId, seq, position = null) => sql(`INSERT INTO data.messages
    (space_id,channel_id,message_id,timeline_sequence,position,entity_version,author_kind,author_id,message_kind,
     content_hash,payload_kind,payload_ref,sent_at,updated_at,search_rank_sequence,created_at,payload_bundle_base64)
    VALUES ($1,$2,$3,$4,$5,1,'user',$6,'message','hash','inline','inline',
      timestamptz '2026-10-01T00:00:00Z' + $4::bigint * interval '1 minute',now(),$3,now(),'bundle')`,
  [space, channelId, messageId, seq, position, author]);

  // openA has 4 messages with a custom position placing seq 4 between seq 1 and seq 2.
  await insertMessage(openA, `${openA}-1`, 1, "0000000000000000001");
  await insertMessage(openA, `${openA}-2`, 2, "0000000000000000002");
  await insertMessage(openA, `${openA}-3`, 3, "0000000000000000003");
  await insertMessage(openA, `${openA}-4`, 4, "0000000000000000001M");

  // openB has 2 messages.
  await insertMessage(openB, `${openB}-1`, 1, null);
  await insertMessage(openB, `${openB}-2`, 2, null);

  // closedSecret has a message the member must NEVER receive.
  await insertMessage(closedSecret, `${closedSecret}-1`, 1, null);

  await sql(`INSERT INTO data.channel_content_counters (space_id,channel_id,content_revision,updated_at)
    VALUES ($1,$2,11,now()),($1,$3,5,now())`, [space, openA, openB]);

  return { space, openA, openB, closedSecret, reader, author };
}

async function cleanup(sql, space) {
  for (const table of ["channel_content_counters", "messages", "channels", "space_members", "spaces"]) {
    await sql(`DELETE FROM data.${table} WHERE space_id=$1`, [space]).catch(() => {});
  }
  await sql("DELETE FROM control.space_placement WHERE space_id=$1", [space]).catch(() => {});
}

integration("readBatchChannelHistoryTails reads multiple channel tails in 1 query and fails closed on closed channels", async () => {
  const admin = new Client({ connectionString: url });
  await admin.connect();
  const id = crypto.randomUUID().slice(0, 8);
  const database = createAuthorityDatabase({ connectionString: url, shardId: "shard-0" });
  const statementNames = [];
  const counted = {
    cacheMode: database.cacheMode,
    placementHints: database.placementHints,
    openSession: () => database.openSession(),
    close: () => database.close(),
    health: (ctx) => database.health(ctx),
    transaction: (ctx, cb) => database.transaction(ctx, (tx) => cb({
      query: (q) => {
        statementNames.push(q.name);
        return tx.query(q);
      },
    })),
  };

  let space;
  try {
    const seeded = await seed((text, values) => admin.query(text, values), id);
    space = seeded.space;
    const result = await readBatchChannelHistoryTails(counted, {
      requestId: `batch-tails-${id}`,
      spaceId: seeded.space,
      channelIds: [seeded.openA, seeded.openB, seeded.closedSecret, `missing-${id}`],
      limit: 2,
      principal: { kind: "user", id: seeded.reader },
    });

    assert.equal(statementNames.filter((n) => n === "message_history_batch_tails_v5").length, 1);

    const byChannel = new Map(result.tails.map((tail) => [tail.channelId, tail]));
    assert.equal(byChannel.has(seeded.closedSecret), false, "unauthorized closed channel must be omitted fail-closed");
    assert.equal(byChannel.has(`missing-${id}`), false, "missing channel must be omitted");

    const tailA = byChannel.get(seeded.openA);
    assert.ok(tailA, "openA tail returned");
    assert.equal(tailA.hasMore, true, "openA has 4 messages with limit 2");
    assert.equal(tailA.emptyMemoryContext, true, "no linked pages or cursor trail in the same batch snapshot");
    assert.equal(tailA.contentRevision, 11);
    assert.equal(tailA.historyHeadSequence, 4);
    assert.deepEqual(
      tailA.messages.map((m) => m.messageId),
      [`${seeded.openA}-2`, `${seeded.openA}-3`],
      "tail respects order=position (seq 4 inserted at 1M is older than seq 2 and 3)",
    );

    const tailB = byChannel.get(seeded.openB);
    assert.ok(tailB, "openB tail returned");
    assert.equal(tailB.hasMore, false, "openB has 2 messages with limit 2");
    assert.equal(tailB.contentRevision, 5);
    assert.equal(tailB.historyHeadSequence, 2);
    assert.deepEqual(
      tailB.messages.map((m) => m.messageId),
      [`${seeded.openB}-1`, `${seeded.openB}-2`],
    );
  } finally {
    if (space) await cleanup((text, values) => admin.query(text, values), space);
    await admin.end();
  }
});
