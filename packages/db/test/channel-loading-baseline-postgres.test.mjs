import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

import {
  PostgresMessageRepository,
  readBatchChannelHistoryTails,
} from "../dist/index.js";
import {
  captureQuery,
  connectedAuthority,
  deleteSpaceRows,
  explainPlanNodes,
  integration,
  seedOwnedTestSpace,
} from "./postgres-database.fixture.mjs";

const BASELINE_TABLES = ["channel_content_counters", "messages", "channels", "space_members", "spaces"];

async function insertChannelMessages(client, space, author, channelId, specs) {
  for (const spec of specs) {
    await client.query(`INSERT INTO data.messages
      (space_id,channel_id,message_id,timeline_sequence,position,entity_version,author_kind,author_id,message_kind,
       content_hash,payload_kind,payload_ref,sent_at,updated_at,search_rank_sequence,created_at,
       payload_bundle_base64,preview_json,record_encoded_bytes)
      VALUES ($1,$2,$3,$4,NULL,1,$5,$6,'xmatrix.message.text','hash','inline','inline',
        timestamptz '2026-12-01T00:00:00Z' + $4::bigint * interval '1 second',now(),$3,now(),$7,$8::jsonb,$9)`,
    [
      space, channelId, spec.messageId, spec.seq, spec.authorKind, author, spec.bundle,
      JSON.stringify({ bodyPreview: spec.preview, senderSnapshot: { label: "Agent" } }),
      spec.encodedBytes,
    ]);
  }
}

async function seedBaselineSpace(client, id) {
  const space = `space-perf-${id}`;
  const reader = `reader-perf-${id}`;
  const author = `author-perf-${id}`;
  await seedOwnedTestSpace(client, space, author);
  await client.query(`INSERT INTO data.space_members (space_id,user_id,role,display_name,version,created_at,updated_at)
    VALUES ($1,$2,'member','Reader',1,now(),now())`, [space, reader]);

  const channelIds = Array.from({ length: 32 }, (_, idx) => `ch-perf-${id}-${String(idx).padStart(2, "0")}`);
  for (const channelId of channelIds) {
    await client.query(`INSERT INTO data.channels
      (channel_id,space_id,name,name_key,mode,search_rank_sequence,version,metadata_json,created_at,updated_at)
      VALUES ($1,$2,$1,$1,'open',$1,1,'{}'::jsonb,now(),now())`, [channelId, space]);
    await client.query(`INSERT INTO data.channel_content_counters (space_id,channel_id,content_revision,updated_at)
      VALUES ($1,$2,3,now())`, [space, channelId]);
  }

  const largePayload = "A".repeat(20_000);
  for (let c = 0; c < 4; c += 1) {
    const cid = channelIds[c];
    await insertChannelMessages(client, space, author, cid, Array.from({ length: 20 }, (_, i) => ({
      messageId: `${cid}-m${i + 1}`, seq: i + 1, authorKind: "agent",
      bundle: largePayload, preview: `Large digest ${i + 1}`, encodedBytes: 20_480,
    })));
  }

  for (let c = 4; c < 8; c += 1) {
    const cid = channelIds[c];
    const prose = Array.from({ length: 25 }, (_, i) => ({
      messageId: `${cid}-prose-${i + 1}`, seq: i + 1, authorKind: "agent",
      bundle: "prose-bundle", preview: `Status summary ${i + 1}`, encodedBytes: 1_024,
    }));
    const calls = Array.from({ length: 35 }, (_, i) => ({
      messageId: `${cid}-call-${i + 1}`, seq: 26 + i, authorKind: "agent",
      bundle: "call-bundle", preview: `@cloudflare:query_database:acct/db SELECT ${i + 1}`, encodedBytes: 1_024,
    }));
    await insertChannelMessages(client, space, author, cid, [...prose, ...calls]);
  }

  for (let c = 8; c < 32; c += 1) {
    const cid = channelIds[c];
    await insertChannelMessages(client, space, author, cid, Array.from({ length: 20 }, (_, i) => ({
      messageId: `${cid}-p${i + 1}`, seq: i + 1, authorKind: i % 2 === 0 ? "agent" : "user",
      bundle: "ordinary-bundle",
      preview: i === 19 ? `@codex:1 please check update ${i + 1}` : `Ordinary message ${i + 1}`,
      encodedBytes: 1_024,
    })));
  }

  return { space, reader, channelIds };
}

integration("channel loading DB baseline: bounded SQL bytes, 32-channel fairness, 1-query fold expansion, and index scans", async () => {
  const { client, session, close } = await connectedAuthority({ shard: true });
  const id = randomUUID().slice(0, 8);
  let space;
  try {
    const seeded = await seedBaselineSpace(client, id);
    space = seeded.space;
    const principal = { kind: "user", id: seeded.reader };

    let batchQueryCount = 0;
    let rawBatchTailsSqlBytes = 0;
    const capturedBatch = captureQuery(session, "message_history_batch_tails_v5");
    const countedBatchDb = {
      ...capturedBatch.database,
      transaction: (ctx, cb) => capturedBatch.database.transaction(ctx, (tx) => cb({
        query: async (q) => {
          if (q.name === "message_history_batch_tails_v5") batchQueryCount += 1;
          const rows = await tx.query(q);
          if (q.name === "message_history_batch_tails_v5" && rows[0]?.tails !== undefined) {
            rawBatchTailsSqlBytes = Buffer.byteLength(JSON.stringify(rows[0].tails), "utf8");
          }
          return rows;
        },
      })),
    };

    const batchStart = performance.now();
    const batch = await readBatchChannelHistoryTails(countedBatchDb, {
      requestId: `perf-batch-${id}`,
      spaceId: space,
      channelIds: seeded.channelIds,
      limit: 10,
      expandFoldedTo: 100,
      perChannelMaxBytes: 128 * 1024,
      principal,
    });
    const batchMs = performance.now() - batchStart;

    assert.equal(batchQueryCount, 1, "batch tails must execute in exactly 1 SQL query");
    assert.equal(batch.tails.length, 32, "all 32 channels must be returned with zero starvation");
    for (const tail of batch.tails) {
      assert.ok(tail.messages.length >= 1, `channel ${tail.channelId} must retain at least its newest row`);
    }

    const fatTail = batch.tails.find((t) => t.channelId === seeded.channelIds[0]);
    const lastProseTail = batch.tails.find((t) => t.channelId === seeded.channelIds[31]);
    assert.equal(fatTail?.byteTrimmed, true, "fat channel should be byte-trimmed in SQL");
    assert.equal(fatTail?.hasMore, true, "byte-trimmed channel must report hasMore=true");
    assert.equal(fatTail?.messages.at(-1)?.messageId, `${seeded.channelIds[0]}-m20`, "newest row retained");
    assert.equal(lastProseTail?.messages.length, 10, "channel 31 must receive its full tail without starvation");

    const foldedTail = batch.tails.find((t) => t.channelId === seeded.channelIds[4]);
    const proseTail = batch.tails.find((t) => t.channelId === seeded.channelIds[8]);
    assert.equal(foldedTail?.foldExpanded, true, "folded channel expands in single batch query");
    assert.equal(foldedTail?.messages.length, 60, "folded channel returns all 60 rows in one query");
    assert.equal(foldedTail?.hasMore, false);
    assert.equal(proseTail?.foldExpanded, undefined, "prose channel with @codex:1 mention must not fold-expand");
    assert.equal(proseTail?.messages.length, 10);

    const wireBytes = Buffer.byteLength(JSON.stringify(batch), "utf8");
    assert.ok(rawBatchTailsSqlBytes <= 1024 * 1024, `raw SQL tails bytes ${rawBatchTailsSqlBytes} exceeded 1 MiB budget`);
    assert.ok(wireBytes <= 1024 * 1024, `batch wire payload ${wireBytes} bytes exceeded 1 MiB budget`);
    assert.ok(batchMs < 2_500, `batch tails query took ${batchMs.toFixed(1)} ms (budget 2500 ms)`);

    assert.ok(capturedBatch.captured, "captured batch SQL");
    const batchPlan = await explainPlanNodes(client, capturedBatch.captured.text, capturedBatch.captured.values);
    assert.equal(
      batchPlan.nodes.some((node) => node["Node Type"] === "Seq Scan" && node["Relation Name"] === "messages"),
      false,
      "message_history_batch_tails_v5 must not Seq Scan data.messages",
    );

    const capturedOpen = captureQuery(session, "message_history_position_tail_v3_fold_v4");
    const openRepo = new PostgresMessageRepository(capturedOpen.database, true);
    const foldedOpen = await openRepo.history({
      requestId: `perf-open-fold-${id}`,
      spaceId: space,
      channelId: seeded.channelIds[4],
      principal,
      order: "position",
      limit: 10,
      expandFoldedTo: 100,
    });
    assert.equal(foldedOpen.foldExpanded, true);
    assert.equal(foldedOpen.messages.length, 60);
    assert.equal(foldedOpen.hasMore, false);

    assert.ok(capturedOpen.captured, "captured single-channel fold SQL");
    const openPlan = await explainPlanNodes(client, capturedOpen.captured.text, capturedOpen.captured.values);
    assert.equal(
      openPlan.nodes.some((node) => node["Node Type"] === "Seq Scan" && node["Relation Name"] === "messages"),
      false,
      "message_history_position_tail_v3_fold_v4 must not Seq Scan data.messages",
    );

    const proseOpen = await new PostgresMessageRepository(session, true).history({
      requestId: `perf-open-prose-${id}`,
      spaceId: space,
      channelId: seeded.channelIds[8],
      principal,
      order: "position",
      limit: 10,
      expandFoldedTo: 100,
    });
    assert.equal(proseOpen.foldExpanded, undefined, "prose channel with @codex:1 must not expand");
    assert.equal(proseOpen.messages.length, 10);
    assert.equal(proseOpen.hasMore, true);
  } finally {
    if (space) await deleteSpaceRows(client, space, BASELINE_TABLES);
    await close();
  }
});
