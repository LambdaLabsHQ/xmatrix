import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { Client } from "pg";
import { defaultMessagePosition, MAX_MESSAGE_POSITION_LENGTH } from "@xmatrix/protocol";
import {
  createAuthorityDatabase,
  MessageAuthorityError,
  PostgresMessageRepository,
  PostgresSpaceControlRepository,
  PostgresSpacePlacementDirectory,
  readBatchChannelHistoryTails,
  readChannelEditedMessagesSince,
  readRunLaunchContextWatermark,
  recordRunLaunchContextWatermark,
} from "../dist/index.js";
import { readChannelDocumentWindows } from "../dist/message-document-window.js";
import { hydrateTombstoneSenders } from "../dist/message-history-tombstone-senders.js";
import {
  appendTestBlock,
  preparedTestMessage,
  seedTestMessageChannel,
  TEST_MESSAGE_HASH,
} from "./message-postgres-channel.fixture.mjs";
import { assertControlError, seedSpaceGraph, withIsolatedDb, withTestSchema } from "./pg-seed.fixture.mjs";
import {
  boundedPostgresTransaction,
  connectedAuthority,
  connectionString as url,
  integration,
} from "./postgres-database.fixture.mjs";
import { planNodes, recordedStatements } from "./recording-database.fixture.mjs";

const HASH_B = "b".repeat(64);
const REDACTED_HASH = "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855";

// ── Tombstone sender hydration ────────────────────────────────────────────────

integration("recalled rows are named by their Space author; live rows and other Spaces are untouched", async () => {
  await withTestSchema("tombstone_senders", async ({ client, schema }) => {
    await client.query(`CREATE TABLE ${schema}.space_members (space_id text,user_id text,display_name text,avatar_url text)`);
    await client.query(`CREATE TABLE ${schema}.auth_users (id text PRIMARY KEY,image text)`);
    await client.query(`CREATE TABLE ${schema}.instances (instance_id text,run_id text,channel_instance_id bigint)`);
    await client.query(`CREATE TABLE ${schema}.run_agent_registrations (run_id text PRIMARY KEY,space_id text,owner_user_id text,machine_id text,harness text)`);
    await client.query(`CREATE TABLE ${schema}.space_agent_registrations (space_id text,owner_user_id text,machine_id text,harness text,display_name text)`);
    await client.query(`INSERT INTO ${schema}.space_members VALUES ('space','human','Yiming Hu','/old-copy.png'),('other','outsider','Elsewhere',NULL)`);
    await client.query(`INSERT INTO ${schema}.auth_users VALUES ('human','/a.png')`);
    await client.query(`INSERT INTO ${schema}.instances VALUES ('birth:8','run-8',8),('far:2','run-far',2)`);
    await client.query(`INSERT INTO ${schema}.run_agent_registrations VALUES ('run-8','space','human','m','claude'),('run-far','other','outsider','m','codex')`);
    await client.query(`INSERT INTO ${schema}.space_agent_registrations VALUES ('space','human','m','claude','claude'),('other','outsider','m','codex','codex')`);

    const tx = boundedPostgresTransaction(client, (text) => text.replace(/\b(?:data|control)\./gu, `${schema}.`));
    const rows = [
      { author_kind: "user", author_id: "human", payload_bundle_base64: null },
      { author_kind: "agent", author_id: "birth:8", payload_bundle_base64: null },
      { author_kind: "agent", author_id: "birth:8", payload_bundle_base64: null },
      { author_kind: "user", author_id: "human", payload_bundle_base64: "live" },
      { author_kind: "user", author_id: "outsider", payload_bundle_base64: null },
      { author_kind: "agent", author_id: "far:2", payload_bundle_base64: null },
      { author_kind: "app", author_id: "github", payload_bundle_base64: null },
    ];
    await hydrateTombstoneSenders(tx, "space", rows);
    assert.deepEqual(rows[0].tombstone_sender, { label: "Yiming Hu", name: "Yiming Hu", userId: "human", avatarUrl: "/a.png" });
    assert.deepEqual(rows[1].tombstone_sender, { label: "claude:8", name: "claude", agentName: "claude", instanceId: "birth:8", channelInstanceId: "8", instanceLabel: "claude:8" });
    assert.deepEqual(rows[2].tombstone_sender, rows[1].tombstone_sender);
    for (const row of rows.slice(3)) assert.equal(row.tombstone_sender, undefined, row.author_id);
  });
});

// ── History, search candidates, search EXPLAIN plan, and live recipients ──────

async function withHistorySpace(prefix, body) {
  const setup = new Client({ connectionString: url });
  await setup.connect();
  const sql = (text, values) => setup.query(text, values);
  const id = `${prefix}-${process.pid}-${Date.now()}-${randomUUID().slice(0, 6)}`;
  const space = `space-${id}`, channel = `channel-${id}`, thread = `thread-${id}`;
  const closedThread = `closed-thread-${id}`, legacy = `legacy-${id}`;
  const reader = `reader-${id}`, author = `author-${id}`;
  const database = createAuthorityDatabase({ connectionString: url, shardId: "shard-0", connectTimeoutMs: 60_000 });
  try {
    await seedSpaceGraph(setup, {
      spaceId: space, ownerUserId: author, spaceName: "History",
      members: [{ userId: reader, role: "member", displayName: "Reader" }],
      channels: [
        { channelId: channel, mode: "open" },
        { channelId: thread, mode: "open", metadata: { kind: "thread", threadRootChannelId: channel, threadRootMessageId: `${channel}-1`, threadRootCopyMessageId: `${thread}-copy` } },
        { channelId: closedThread, mode: "closed", metadata: { kind: "thread", threadRootChannelId: channel, threadRootMessageId: `${channel}-2` } },
      ],
    });
    await sql(`UPDATE data.space_members SET display_name='Ada Author' WHERE space_id=$1 AND user_id=$2`, [space, author]);
    await sql(`INSERT INTO control.channel_space_routes (channel_id,space_id,shard_id,placement_epoch,entity_version,state,updated_at) VALUES ($1,$2,'shard-0',1,1,'active',now())`, [channel, space]);
    await sql(`INSERT INTO control.channel_space_directory (channel_id,space_id,updated_at) VALUES ($1,$2,now())`, [legacy, space]);

    const insertMsg = (cid, mid, seq, o = {}) => sql(`INSERT INTO data.messages (space_id,channel_id,message_id,timeline_sequence,entity_version,author_kind,author_id,message_kind,content_hash,payload_kind,payload_ref,sent_at,updated_at,search_rank_sequence,created_at,payload_bundle_base64,attachments_json,recalled_at)
      VALUES ($1,$2,$3,$4,1,'user',$5,'message','hash','inline','inline',timestamptz '2026-09-01T00:00:00Z' + $4::bigint * interval '1 minute',now(),$3,now(),$6,$7::jsonb,$8)`,
    [space, cid, mid, seq, author, o.bundle === undefined ? "bundle" : o.bundle, JSON.stringify(o.attachments ?? []), o.recalledAt ?? null]);
    await insertMsg(channel, `${channel}-1`, 1);
    await insertMsg(channel, `${channel}-2`, 2);
    await insertMsg(channel, `${channel}-3`, 3, { attachments: [{ id: "legacy-image", contentHash: "c".repeat(64) }] });
    await insertMsg(channel, `${channel}-4`, 4, { bundle: null, recalledAt: "2026-09-02T00:00:00Z" });
    await insertMsg(thread, `${thread}-copy`, 1);
    for (const seq of [2, 3, 4]) await insertMsg(thread, `${thread}-${seq}`, seq);
    await sql(`INSERT INTO data.message_attachment_refs (space_id,attachment_id,message_id,channel_id,object_key,content_hash,encoded_bytes,mime_type,name,version,created_at,updated_at) VALUES ($1,'legacy-image',$2,$3,'objects/legacy',$4,4,'image/png','a.png',3,now(),now())`, [space, `${channel}-3`, channel, "c".repeat(64)]);
    await sql(`INSERT INTO data.delivery_cursors (space_id,subject_id,channel_id,acknowledged_sequence,version,updated_at) VALUES ($1,$2,$3,2,1,now())`, [space, `user:${reader}`, channel]);
    await sql(`INSERT INTO data.channel_content_counters (space_id,channel_id,content_revision,updated_at) VALUES ($1,$2,7,now())`, [space, channel]);

    return await body({ sql, id, database, seeded: { space, channel, thread, closedThread, legacy, reader, author }, space });
  } finally {
    await database.close?.();
    for (const t of ["message_attachment_refs", "delivery_cursors", "channel_content_counters", "messages", "channels", "space_members", "spaces"]) {
      await sql(`DELETE FROM data.${t} WHERE space_id=$1`, [space]).catch(() => {});
    }
    for (const t of ["channel_space_routes", "channel_space_directory", "space_placement"]) {
      await sql(`DELETE FROM control.${t} WHERE space_id=$1`, [space]).catch(() => {});
    }
    await setup.end();
  }
}

integration("fenced message history, search candidates/plan bounds, and live recipients", async () => {
  await withHistorySpace("history", async ({ sql, id, database, seeded, space }) => {
    const control = new PostgresSpaceControlRepository(database, "shard-0");
    const resolved = await control.resolveChannelSpacePlacement({ requestId: `${id}-route`, channelId: seeded.channel });
    assert.equal(resolved.spaceId, await control.resolveChannelSpaceId({ requestId: `${id}-id`, channelId: seeded.channel }));
    assert.deepEqual(resolved.placement, await new PostgresSpacePlacementDirectory(database).resolve({ requestId: `${id}-pl`, operation: "test" }, space));
    assert.equal((await control.resolveChannelSpacePlacement({ requestId: `${id}-leg`, channelId: seeded.legacy })).spaceId, space);
    await assert.rejects(control.resolveChannelSpacePlacement({ requestId: `${id}-miss`, channelId: `missing-${id}` }), (e) => e.code === "channel_not_found");

    const names = [];
    const wrap = (t) => ({ cacheMode: "disabled", openSession: () => wrap(t.openSession()), close: () => t.close(), health: (c) => t.health(c), transaction: (c, cb) => t.transaction(c, (tx) => cb({ query: (q) => { names.push(q.name); return tx.query(q); } })) });
    const repo = new PostgresMessageRepository(wrap(database));
    const scope = { requestId: `${id}-h`, spaceId: space, channelId: seeded.channel, principal: { kind: "user", id: seeded.reader }, resolvedPlacement: resolved.placement };

    const newest = await repo.history({ ...scope, limit: 3 });
    assert.deepEqual(newest.messages.map((m) => m.messageId), [`${seeded.channel}-2`, `${seeded.channel}-3`, `${seeded.channel}-4`]);
    assert.deepEqual([newest.hasMore, newest.historyHeadSequence, newest.principalAckedSequence, newest.contentRevision], [true, 4, 2, 7]);
    assert.deepEqual([newest.messages[0].threadSummary, newest.messages[1].attachments[0].version, newest.messages[2].tombstoneSender.label], [undefined, 3, "Ada Author"]);
    assert.deepEqual(names, ["message_history_sequence_tail_v7", "message_history_attachment_versions_v1", "message_history_tombstone_senders_v2"]);

    names.length = 0;
    const oldest = await repo.history({ ...scope, afterSequence: 0, limit: 1 });
    assert.deepEqual([oldest.messages.map((m) => m.messageId), oldest.hasMore, oldest.messages[0].threadSummary.channelId, oldest.messages[0].threadSummary.replyCount], [[`${seeded.channel}-1`], true, seeded.thread, 3]);
    assert.deepEqual(oldest.messages[0].threadSummary.replies.map((r) => r.messageId), [`${seeded.thread}-3`, `${seeded.thread}-4`]);
    assert.deepEqual(names, ["message_history_sequence_after_v7"]);

    assert.deepEqual((await repo.history({ ...scope, beforeSequence: 2 })).messages.map((m) => m.messageId), [`${seeded.channel}-1`]);
    assert.deepEqual((await repo.history({ ...scope, before: "2026-09-01T00:02:30Z" })).messages.map((m) => m.sequence), [1, 2]);
    await sql("UPDATE data.messages SET author_kind='agent' WHERE space_id=$1 AND channel_id=$2 AND timeline_sequence=3", [space, seeded.channel]);
    assert.deepEqual((await repo.history({ ...scope, beforeSequence: 4, authorKind: "user", limit: 1 })).messages.map((m) => m.messageId), [`${seeded.channel}-2`]);
    await assert.rejects(repo.history({ ...scope, authorKind: "robot" }), (e) => e.code === "invalid_request");
    for (const p of [{ kind: "user", id: `stranger-${id}` }, { kind: "agent", id: `inst-${id}` }]) {
      await assert.rejects(repo.history({ ...scope, principal: p }), (e) => e.code === "channel_not_found");
    }
    await assert.rejects(repo.history({ ...scope, resolvedPlacement: { ...resolved.placement, placementEpoch: 2 } }), /local Space placement fence is stale/u);

    // Search candidates filtering & rank cursor
    await sql(`INSERT INTO data.messages (space_id,channel_id,message_id,timeline_sequence,entity_version,author_kind,author_id,message_kind,content_hash,payload_kind,payload_ref,sent_at,updated_at,search_rank_sequence,created_at,payload_bundle_base64) VALUES ($1,$2,$3,1,1,'user',$4,'message','hash','inline','inline',now(),now(),$3,now(),'bundle')`, [space, seeded.closedThread, `${seeded.closedThread}-1`, seeded.author]);
    const plainRepo = new PostgresMessageRepository(database);
    const search = (extra = {}) => plainRepo.searchCandidates({ requestId: `${id}-s`, spaceId: space, principal: { kind: "user", id: seeded.reader }, limit: 50, ...extra });
    const allIds = (await search()).map((c) => c.messageId);
    assert.deepEqual(allIds, [...allIds].sort().reverse());
    assert.equal(allIds.length, 7);
    assert.ok(!allIds.includes(`${seeded.channel}-4`) && !allIds.includes(`${seeded.closedThread}-1`));
    const first = await search({ limit: 3 });
    const next = await search({ beforeRank: first.at(-1).searchRankSequence });
    assert.deepEqual([...first, ...next].map((c) => c.messageId), allIds);
    assert.deepEqual(await search({ principal: { kind: "user", id: `outsider-${id}` } }), []);
    assert.deepEqual((await search({ channelId: seeded.channel })).map((c) => c.messageId), allIds);
    assert.equal((await search({ channelId: seeded.thread })).length, 4);
    assert.deepEqual(await search({ channelId: seeded.closedThread }), []);
    assert.equal((await search({ authorKind: "user", authorId: seeded.author })).every((c) => c.authorId === seeded.author), true);
    assert.deepEqual(await search({ authorKind: "user", authorId: `nobody-${id}` }), []);

    // Live recipients membership + blocked placement fence
    assert.deepEqual(await plainRepo.liveRecipientUserIds({ requestId: id, spaceId: space, channelId: seeded.channel }), [seeded.author, seeded.reader]);
    assert.equal((await plainRepo.liveRecipientUserIds({ requestId: id, spaceId: space, channelId: seeded.closedThread })).includes(seeded.reader), false);
    assert.deepEqual(await plainRepo.liveRecipientUserIds({ requestId: id, spaceId: space, channelId: "absent" }), []);

    // Space-wide search walk plan bound across 300 channels x 20 messages
    await sql(`INSERT INTO data.channels (channel_id,space_id,name,name_key,mode,search_rank_sequence,version,metadata_json,created_at,updated_at) SELECT $2||'-'||c,$1,$2||'-'||c,$2||'-'||c,'open',$2||'-'||c,1,'{}',now(),now() FROM generate_series(1,300) c`, [space, `walk-${id}`]);
    await sql(`INSERT INTO data.messages (space_id,channel_id,message_id,timeline_sequence,entity_version,author_kind,author_id,message_kind,content_hash,payload_kind,payload_ref,sent_at,updated_at,search_rank_sequence,created_at,payload_bundle_base64) SELECT $1,$2||'-'||c,$2||'-'||c||'-'||s,s,1,'user',$3,'message','hash','inline','inline',now(),now(),'walk:'||lpad((s*1000+c)::text,10,'0'),now(),'bundle' FROM generate_series(1,300) c, generate_series(1,20) s ORDER BY random()`, [space, `walk-${id}`, seeded.author]);
    await sql("ANALYZE data.channels"); await sql("ANALYZE data.messages");
    const rec = recordedStatements(database);
    const page = await new PostgresMessageRepository(rec).searchCandidates({ requestId: `${id}-w`, spaceId: space, principal: { kind: "user", id: seeded.reader }, limit: 50 });
    assert.deepEqual(page.map((c) => c.searchRankSequence), Array.from({ length: 50 }, (_, i) => `walk:${String(20_300 - i).padStart(10, "0")}`));
    const searchStmt = rec.statements.find((q) => q.name.startsWith("message_search"));
    for (const planner of ["RESET enable_nestloop", "SET enable_nestloop = off"]) {
      await sql(planner);
      const plan = (await sql(`EXPLAIN (ANALYZE, FORMAT JSON) ${searchStmt.text}`, searchStmt.values)).rows[0]["QUERY PLAN"][0].Plan;
      assert.ok([...planNodes(plan)].filter((n) => n["Relation Name"] === "messages").reduce((s, n) => s + n["Actual Rows"] * n["Actual Loops"], 0) <= 60);
      assert.ok([...planNodes(plan)].filter((n) => n["Relation Name"] === "space_members").reduce((s, n) => s + (n["Actual Loops"] ?? 0), 0) <= 1);
    }
    await sql("RESET enable_nestloop");

    await sql("DELETE FROM data.space_members WHERE space_id=$1 AND user_id=$2", [space, seeded.reader]);
    assert.deepEqual(await plainRepo.liveRecipientUserIds({ requestId: id, spaceId: space, channelId: seeded.channel }), [seeded.author]);
    await sql("UPDATE control.space_placement SET state='blocked' WHERE space_id=$1", [space]);
    await assert.rejects(repo.history(scope), /local Space placement fence is stale/u);
  });
});

// ── Batch channel history tails (single-query, closed isolation, 1 MiB byte cap) ──

integration("readBatchChannelHistoryTails reads multiple channel tails in 1 query, fails closed on closed channels, and caps raw wire bytes <= 1 MiB", async () => {
  await withIsolatedDb("batch_tails", async ({ client, db }) => {
    const id = randomUUID().slice(0, 8);
    const space = `space-${id}`, openA = `open-a-${id}`, openB = `open-b-${id}`, closed = `closed-${id}`;
    const reader = `reader-${id}`, author = `author-${id}`;
    await seedSpaceGraph(client, {
      spaceId: space, ownerUserId: author, spaceName: "BatchTails",
      members: [{ userId: reader, role: "member", displayName: "Reader" }],
      channels: [{ channelId: openA, mode: "open" }, { channelId: openB, mode: "open" }, { channelId: closed, mode: "closed" }],
    });
    const insMsg = (cid, mid, seq, pos = null) => client.query(
      `INSERT INTO data.messages (space_id,channel_id,message_id,timeline_sequence,position,entity_version,author_kind,author_id,message_kind,content_hash,payload_kind,payload_ref,sent_at,updated_at,search_rank_sequence,created_at,payload_bundle_base64) VALUES ($1,$2,$3,$4,$5,1,'user',$6,'message','hash','inline','inline',timestamptz '2026-10-01T00:00:00Z' + $4::bigint * interval '1 minute',now(),$3,now(),'bundle')`,
      [space, cid, mid, seq, pos, author],
    );
    await insMsg(openA, `${openA}-1`, 1, "0000000000000000001");
    await insMsg(openA, `${openA}-2`, 2, "0000000000000000002");
    await insMsg(openA, `${openA}-3`, 3, "0000000000000000003");
    await insMsg(openA, `${openA}-4`, 4, "0000000000000000001M");
    await insMsg(openB, `${openB}-1`, 1);
    await insMsg(openB, `${openB}-2`, 2);
    await insMsg(closed, `${closed}-1`, 1);
    await client.query(`INSERT INTO data.channel_content_counters (space_id,channel_id,content_revision,updated_at) VALUES ($1,$2,11,now()),($1,$3,5,now())`, [space, openA, openB]);

    const captureTails = async (input) => {
      const names = [];
      let capturedQuery = null;
      const wrapped = { ...db, transaction: (ctx, cb) => db.transaction(ctx, (tx) => cb({ query: (q) => { names.push(q.name); if (q.name === "message_history_batch_tails_v5") capturedQuery = q; return tx.query(q); } })) };
      const res = await readBatchChannelHistoryTails(wrapped, input);
      assert.ok(capturedQuery);
      const rawBytes = Number((await client.query(`SELECT octet_length(tails::text) AS b FROM (${capturedQuery.text}) sub`, capturedQuery.values)).rows[0].b);
      return { res, names, rawBytes };
    };

    const basic = await captureTails({ requestId: `bt-${id}`, spaceId: space, channelIds: [openA, openB, closed, `missing-${id}`], limit: 2, principal: { kind: "user", id: reader } });
    assert.equal(basic.names.filter((n) => n === "message_history_batch_tails_v5").length, 1);
    const byCh = new Map(basic.res.tails.map((t) => [t.channelId, t]));
    assert.deepEqual([byCh.has(closed), byCh.has(`missing-${id}`)], [false, false]);
    const tA = byCh.get(openA);
    assert.deepEqual([tA.hasMore, tA.emptyMemoryContext, tA.contentRevision, tA.historyHeadSequence], [true, true, 11, 4]);
    assert.deepEqual(tA.messages.map((m) => m.messageId), [`${openA}-2`, `${openA}-3`]);
    const tB = byCh.get(openB);
    assert.deepEqual([tB.hasMore, tB.contentRevision, tB.historyHeadSequence, tB.messages.map((m) => m.messageId)], [false, 5, 2, [`${openB}-1`, `${openB}-2`]]);

    // 8x100 foldable rows stay <= 1 MiB raw tails::text
    const foldChannels = Array.from({ length: 8 }, (_, i) => `fold-${id}-${i}`);
    const previewJson = JSON.stringify({ bodyPreview: "@gmail:read:1a22e067b22ece", senderSnapshot: { label: "Gmail", name: "Gmail" } });
    for (const cid of foldChannels) {
      await client.query(`INSERT INTO data.channels (channel_id,space_id,name,name_key,mode,search_rank_sequence,version,metadata_json,created_at,updated_at) VALUES ($1,$2,$1,$1,'open',$1,1,'{}'::jsonb,now(),now())`, [cid, space]);
      await client.query(`INSERT INTO data.messages (space_id,channel_id,message_id,timeline_sequence,position,entity_version,author_kind,author_id,message_kind,content_hash,payload_kind,payload_ref,sent_at,updated_at,search_rank_sequence,created_at,payload_bundle_base64,preview_json,body_hash,sender_snapshot_digest,record_digest,record_encoded_bytes)
        SELECT $1,$2,$2||'-m-'||gs::text,gs,NULL,1,'agent',$3,'xmatrix.message.text',$6,'inline','inline',timestamptz '2026-12-01T00:00:00Z'+gs*interval '1 second',now(),$2||'-'||gs::text,now(),$4,$5::jsonb,$6,$6,$6,822 FROM generate_series(1,100) gs`,
      [space, cid, author, "B".repeat(448), previewJson, TEST_MESSAGE_HASH]);
    }
    const foldRun = await captureTails({ requestId: `fold-${id}`, spaceId: space, channelIds: foldChannels, limit: 25, expandFoldedTo: 100, principal: { kind: "user", id: reader } });
    assert.ok(foldRun.rawBytes <= 1024 * 1024);
    assert.equal(foldRun.res.tails.length, 8);
    assert.ok(foldRun.res.tails.some((t) => t.byteTrimmed === true));

    // >1 MiB newest row channel omitted while normal & empty channels survive
    const [giantCh, normalCh, emptyCh] = [`giant-${id}`, `normal-${id}`, `empty-${id}`];
    for (const cid of [giantCh, normalCh, emptyCh]) {
      await client.query(`INSERT INTO data.channels (channel_id,space_id,name,name_key,mode,search_rank_sequence,version,metadata_json,created_at,updated_at) VALUES ($1,$2,$1,$1,'open',$1,1,'{}'::jsonb,now(),now())`, [cid, space]);
    }
    await client.query(`INSERT INTO data.messages (space_id,channel_id,message_id,timeline_sequence,position,entity_version,author_kind,author_id,message_kind,content_hash,payload_kind,payload_ref,sent_at,updated_at,search_rank_sequence,created_at,payload_bundle_base64,annotations_json,record_encoded_bytes) VALUES ($1,$2,$3,1,NULL,1,'user',$4,'message','hash','inline','inline',now(),now(),$3,now(),'bundle',$5::jsonb,128)`, [space, giantCh, `${giantCh}-1`, author, JSON.stringify([{ note: "X".repeat(1_080_000) }])]);
    await insMsg(normalCh, `${normalCh}-1`, 1);
    const giantRun = await captureTails({ requestId: `giant-${id}`, spaceId: space, channelIds: [giantCh, normalCh, emptyCh], limit: 25, principal: { kind: "user", id: reader } });
    assert.ok(giantRun.rawBytes <= 1024 * 1024);
    const gMap = new Map(giantRun.res.tails.map((t) => [t.channelId, t]));
    assert.equal(gMap.has(giantCh), false);
    assert.equal(gMap.get(normalCh)?.messages.length, 1);
    assert.deepEqual([gMap.get(emptyCh)?.messages, gMap.get(emptyCh)?.hasMore], [[], false]);
  });
});

// ── Document patch batch atomicity & mid-tx fault rollback ────────────────────

integration("applyDocumentPatchBatch commits cross-chunk merge atomically, rolls back on mid-tx failure, and paginates order=position", async () => {
  await withIsolatedDb("message_doc_patch", async ({ client, db }) => {
    const repo = new PostgresMessageRepository(db);
    const ctx = await seedTestMessageChannel(client, { prefix: "docpatch", id: randomUUID().slice(0, 8), spaceName: "DocPatch" });
    const principal = { kind: "user", id: ctx.user };
    for (const [mid, body] of [["m-1", "Alpha chunk."], ["m-2", "Beta chunk."], ["m-3", "Gamma chunk."], ["m-4", "Delta chunk."]]) {
      await appendTestBlock(repo, { ...ctx, messageId: mid, body });
    }
    const contentRev = async () => Number((await client.query("SELECT COALESCE((SELECT content_revision FROM data.channel_content_counters WHERE space_id=$1 AND channel_id=$2), 0) AS rev", [ctx.space, ctx.channel])).rows[0].rev);
    const initRev = await contentRev();

    // 1. Version conflict rejects before op #1 commits
    await assertControlError(() => repo.applyDocumentPatchBatch({
      requestId: "req-conflict", commandId: "cmd-conflict", requestDigest: TEST_MESSAGE_HASH, spaceId: ctx.space, channelId: ctx.channel, principal,
      operations: [
        { kind: "edit", messageId: "m-1", expectedEntityVersion: 1, editedAt: "2026-12-06T12:00:00.000Z", prepared: preparedTestMessage("No", HASH_B), recordBlockRevision: true, previousBody: "Alpha chunk.", nextBody: "No" },
        { kind: "recall", messageId: "m-2", expectedEntityVersion: 99, redactedContentHash: REDACTED_HASH, recordBlockRevision: true, previousBody: "Beta chunk." },
      ],
    }), { ErrorClass: MessageAuthorityError, code: "message_version_conflict" });
    assert.deepEqual((await client.query("SELECT message_id, entity_version::int, edited_at, recalled_at FROM data.messages WHERE space_id=$1 AND channel_id=$2 AND message_id IN ('m-1','m-2') ORDER BY message_id", [ctx.space, ctx.channel])).rows, [
      { message_id: "m-1", entity_version: 1, edited_at: null, recalled_at: null },
      { message_id: "m-2", entity_version: 1, edited_at: null, recalled_at: null },
    ]);

    // 2. Mid-tx trigger failure rolls back op #1 completely
    await client.query(`CREATE OR REPLACE FUNCTION fail_on_m2_update() RETURNS trigger AS $$ BEGIN IF NEW.message_id = 'm-2' THEN RAISE EXCEPTION 'injected_mid_tx_failure'; END IF; RETURN NEW; END; $$ LANGUAGE plpgsql;
      CREATE TRIGGER trg_fail_m2 BEFORE UPDATE ON data.messages FOR EACH ROW EXECUTE FUNCTION fail_on_m2_update();`);
    const m1Before = (await client.query("SELECT payload_bundle_base64 FROM data.messages WHERE space_id=$1 AND channel_id=$2 AND message_id='m-1'", [ctx.space, ctx.channel])).rows[0].payload_bundle_base64;
    await assert.rejects(() => repo.applyDocumentPatchBatch({
      requestId: "req-fault", commandId: "cmd-fault", requestDigest: HASH_B, spaceId: ctx.space, channelId: ctx.channel, principal,
      operations: [
        { kind: "edit", messageId: "m-1", expectedEntityVersion: 1, editedAt: "2026-12-06T12:01:00.000Z", prepared: preparedTestMessage("Partial", HASH_B), recordBlockRevision: true, previousBody: "Alpha chunk.", nextBody: "Partial" },
        { kind: "recall", messageId: "m-2", expectedEntityVersion: 1, redactedContentHash: REDACTED_HASH, recordBlockRevision: true, previousBody: "Beta chunk." },
      ],
    }), /injected_mid_tx_failure/u);
    const m1After = (await client.query("SELECT entity_version::int, edited_at, payload_bundle_base64 FROM data.messages WHERE space_id=$1 AND channel_id=$2 AND message_id='m-1'", [ctx.space, ctx.channel])).rows[0];
    assert.deepEqual(m1After, { entity_version: 1, edited_at: null, payload_bundle_base64: m1Before });
    assert.equal(Number((await client.query("SELECT COUNT(*)::int AS c FROM data.block_revisions WHERE space_id=$1", [ctx.space])).rows[0].c), 0);
    assert.equal(Number((await client.query("SELECT COUNT(*)::int AS c FROM data.message_mutations WHERE space_id=$1 AND channel_id=$2 AND entity_version > 1", [ctx.space, ctx.channel])).rows[0].c), 0);
    assert.equal(Number((await client.query("SELECT COUNT(*)::int AS c FROM data.outbox WHERE space_id=$1 AND outbox_id=$2", [ctx.space, `message:${ctx.space}:m-1:2`])).rows[0].c), 0);
    assert.equal(await contentRev(), initRev);
    await client.query("DROP TRIGGER trg_fail_m2 ON data.messages; DROP FUNCTION fail_on_m2_update();");

    // 3. Atomic 3-chunk merge, idempotent replay, digest conflict, and order=position pagination
    const batchIn = {
      requestId: "req-merge", commandId: "cmd-merge-1", requestDigest: HASH_B, spaceId: ctx.space, channelId: ctx.channel, principal,
      operations: [
        { kind: "edit", messageId: "m-1", expectedEntityVersion: 1, editedAt: "2026-12-06T12:02:00.000Z", prepared: preparedTestMessage("Merged Alpha + Beta + Gamma.", HASH_B), recordBlockRevision: true, previousBody: "Alpha chunk.", nextBody: "Merged Alpha + Beta + Gamma.", wakeMentionScope: "" },
        { kind: "recall", messageId: "m-2", expectedEntityVersion: 1, redactedContentHash: REDACTED_HASH, recordBlockRevision: true, previousBody: "Beta chunk." },
        { kind: "recall", messageId: "m-3", expectedEntityVersion: 1, redactedContentHash: REDACTED_HASH, recordBlockRevision: true, previousBody: "Gamma chunk." },
      ],
    };
    const committed = await repo.applyDocumentPatchBatch(batchIn);
    assert.deepEqual([committed.operations.length, committed.contentRevision], [3, initRev + 1]);
    assert.deepEqual((await client.query("SELECT mutation_json FROM data.message_mutations WHERE space_id=$1 AND channel_id=$2 AND mutation_kind='edit'", [ctx.space, ctx.channel])).rows.map(({ mutation_json: e }) => [e.wakeMentionScope, e.wakeBody]), [["", "Merged Alpha + Beta + Gamma."]]);
    assert.deepEqual((await repo.applyDocumentPatchBatch(batchIn)).contentRevision, committed.contentRevision);
    await assertControlError(() => repo.applyDocumentPatchBatch({ ...batchIn, requestDigest: TEST_MESSAGE_HASH }), { ErrorClass: MessageAuthorityError, code: "idempotency_conflict" });

    await appendTestBlock(repo, { ...ctx, messageId: "m-under-1", body: "Under m-1 reply", underMessageId: "m-1" });
    const visited = [];
    let beforePosition, beforeMessageId;
    for (let i = 0; i < 5; i += 1) {
      const p = await repo.history({ requestId: `p-${i}`, spaceId: ctx.space, channelId: ctx.channel, principal, order: "position", limit: 2, ...(beforePosition ? { beforePosition, beforeMessageId } : {}) });
      visited.unshift(...p.messages.map((m) => m.messageId));
      if (!p.hasMore) break;
      beforePosition = p.messages[0].position ?? defaultMessagePosition(p.messages[0].sequence);
      beforeMessageId = p.messages[0].messageId;
    }
    assert.deepEqual(visited, ["m-1", "m-under-1", "m-2", "m-3", "m-4"]);
  });
});

// ── Edited-since queries, keyset pagination, watermarks, and cross-Space outbox promotion ──

integration("readChannelEditedMessagesSince, launch watermarks, and Space-isolated legacy outbox promotion", async () => {
  const { client, session: database, close } = await connectedAuthority();
  const repo = new PostgresMessageRepository(database);
  const spaces = [];
  const seedLegacyPromotion = async (spaceId, messageId, entityVersion) => {
    await client.query(`UPDATE data.message_mutations SET mutation_json = mutation_json || '{"notifyAgents":false,"wakeMentionScope":""}'::jsonb WHERE space_id=$1 AND message_id=$2 AND entity_version=$3`, [spaceId, messageId, entityVersion]);
    await client.query(`INSERT INTO data.outbox (outbox_id,space_id,topic,aggregate_kind,aggregate_id,aggregate_sequence,payload_json,status,attempts,available_at,created_at,updated_at)
      VALUES ('edit-notify:' || encode(sha256(convert_to($1 || chr(31) || $2 || chr(31) || $3::bigint::text, 'UTF8')), 'hex'), $1, 'message.edit_notify_promote', 'message', $2, $3, '{}', 'delivered', 0, now(), now(), now())`, [spaceId, messageId, entityVersion]);
  };
  try {
    const id = randomUUID().slice(0, 8);
    const seeded = await seedTestMessageChannel(client, { prefix: "edit-since", id, spaceName: "EditedSince" });
    spaces.push(seeded.space);
    const closedCh = `closed-edit-${id}`, memberId = `member-edit-${id}`;
    await client.query(`INSERT INTO data.space_members (space_id,user_id,role,display_name,email,version,created_at,updated_at) VALUES ($1,$2,'member','Reader','reader@example.com',1,now(),now())`, [seeded.space, memberId]);
    await client.query(`INSERT INTO data.channels (channel_id,space_id,name,name_key,mode,search_rank_sequence,version,metadata_json,created_at,updated_at) VALUES ($1,$2,$1,$1,'closed',$1,1,'{}',now(),now())`, [closedCh, seeded.space]);

    const editBlock = (messageId, ver, body, editedAt, wake, scope = "") => repo.updatePrepared({
      requestId: `edit:${messageId}:v${ver + 1}`, commandId: `cmd:edit:${messageId}:v${ver + 1}`,
      spaceId: seeded.space, channelId: seeded.channel, messageId, expectedEntityVersion: ver,
      principal: { kind: "user", id: seeded.user }, requestDigest: TEST_MESSAGE_HASH,
      prepared: preparedTestMessage(body), editedAt, nextBody: body, wakeMentionScope: wake ? scope : null,
    });

    await appendTestBlock(repo, { ...seeded, messageId: "m1-waking", body: "@antigravity:1 OpenNext" });
    await editBlock("m1-waking", 1, "@antigravity:1 OpenNext @codex:2 review", "2026-12-14T15:00:36.112Z", true, "@codex:2");
    await appendTestBlock(repo, { ...seeded, messageId: "m2-silent", body: "draft" });
    await editBlock("m2-silent", 1, "draft still typing", "2026-12-14T15:00:36.500Z", false);
    await appendTestBlock(repo, { ...seeded, messageId: "m3-mixed", body: "v1" });
    await editBlock("m3-mixed", 1, "v2 waking", "2026-12-14T15:00:35.500Z", true);
    await editBlock("m3-mixed", 2, "v3 silent", "2026-12-14T15:00:37.000Z", false);
    for (const [mid, wake, ms] of [["m4-promoted", true, 200], ["m5-suppressed", false, 400]]) {
      await appendTestBlock(repo, { ...seeded, messageId: mid, body: "typo" });
      await editBlock(mid, 1, "typo fixed?", `2026-12-14T15:00:37.${ms}Z`, !wake);
      await client.query(`UPDATE data.message_mutations SET mutation_json = mutation_json || jsonb_build_object('notifyAgents', $3::boolean) WHERE space_id=$1 AND message_id=$2 AND entity_version=2`, [seeded.space, mid, wake]);
    }
    await appendTestBlock(repo, { ...seeded, messageId: "m6-old", body: "old" });
    await editBlock("m6-old", 1, "old revised", "2026-12-14T14:55:00.000Z", true);
    await appendTestBlock(repo, { ...seeded, messageId: "m7-newer-seq", body: "new" });
    await editBlock("m7-newer-seq", 1, "new revised", "2026-12-14T15:00:38.000Z", true);

    const r1 = await readChannelEditedMessagesSince(database, { requestId: `es-${id}`, spaceId: seeded.space, channelId: seeded.channel, principal: { kind: "user", id: memberId }, editedAfter: "2026-12-14T15:00:35.000Z", maxSequence: 6 });
    assert.deepEqual(r1.entries.map((e) => [e.message.messageId, e.message.entityVersion, e.notifyAgentsMaxVersion, e.notifyMentionScope]), [
      ["m1-waking", 2, 2, "@codex:2"], ["m2-silent", 2, null, null], ["m3-mixed", 3, 2, ""], ["m4-promoted", 2, 2, null], ["m5-suppressed", 2, null, null],
    ]);

    // 21 already-seen blocks filtered before LIMIT 20
    const seenVersions = {};
    for (let i = 1; i <= 21; i += 1) {
      await appendTestBlock(repo, { ...seeded, messageId: `m-seen-${i}`, body: `seen ${i}` });
      await editBlock(`m-seen-${i}`, 1, `seen ${i} v2`, `2026-12-14T15:01:${String(i).padStart(2, "0")}.000Z`, true);
      seenVersions[`m-seen-${i}`] = 2;
    }
    await appendTestBlock(repo, { ...seeded, messageId: "m-22nd-new", body: "draft 22" });
    await editBlock("m-22nd-new", 1, "OpenNext complete 22", "2026-12-14T15:01:30.000Z", true);
    const filtered = await readChannelEditedMessagesSince(database, { requestId: `es-f-${id}`, spaceId: seeded.space, channelId: seeded.channel, principal: { kind: "user", id: memberId }, editedAfter: "2026-12-14T15:01:00.000Z", maxSequence: 100, limit: 20, snapshotFromSequence: 8, editedVersions: seenVersions });
    assert.deepEqual(filtered.entries.map((e) => [e.message.messageId, e.message.entityVersion, e.notifyAgentsMaxVersion]), [["m-22nd-new", 2, 2]]);
    assert.equal(filtered.hasMore, false);

    // Keyset pagination drains 21 edits across 2 pages
    await appendTestBlock(repo, { ...seeded, messageId: "m-page-wake", body: "draft wake" });
    await editBlock("m-page-wake", 1, "complete question wake", "2026-12-14T15:02:01.000Z", true, "");
    for (let i = 1; i <= 20; i += 1) {
      await appendTestBlock(repo, { ...seeded, messageId: `m-page-silent-${i}`, body: `s ${i}` });
      await editBlock(`m-page-silent-${i}`, 1, `s ${i} v2`, `2026-12-14T15:02:${String(i + 1).padStart(2, "0")}.000Z`, false);
    }
    const p1 = await readChannelEditedMessagesSince(database, { requestId: `es-p1-${id}`, spaceId: seeded.space, channelId: seeded.channel, principal: { kind: "user", id: memberId }, editedAfter: "2026-12-14T15:02:00.000Z", maxSequence: 200, limit: 20 });
    assert.deepEqual([p1.entries.length, p1.hasMore, p1.entries[0].message.messageId, p1.entries[0].notifyMentionScope], [20, true, "m-page-wake", ""]);
    const p2 = await readChannelEditedMessagesSince(database, { requestId: `es-p2-${id}`, spaceId: seeded.space, channelId: seeded.channel, principal: { kind: "user", id: memberId }, editedAfter: "2026-12-14T15:02:00.000Z", maxSequence: 200, limit: 20, afterEditedAt: p1.nextCursor.editedAt, afterSequence: p1.nextCursor.sequence });
    assert.deepEqual([p2.entries.length, p2.hasMore, p2.entries[0].message.messageId], [1, false, "m-page-silent-20"]);

    // Legacy outbox fallback, launch watermark, multi-recipient notifyingEdits, closed channel 403
    await appendTestBlock(repo, { ...seeded, messageId: "m-outbox-promote", body: "draft outbox" });
    await editBlock("m-outbox-promote", 1, "typo fixed?", "2026-12-14T15:03:05.000Z", false, "");
    await seedLegacyPromotion(seeded.space, "m-outbox-promote", 2);
    const obRec = await readChannelEditedMessagesSince(database, { requestId: `es-ob-${id}`, spaceId: seeded.space, channelId: seeded.channel, principal: { kind: "user", id: memberId }, editedAfter: "2026-12-14T15:03:00.000Z", maxSequence: 250 });
    assert.deepEqual(obRec.entries.map((e) => [e.message.messageId, e.notifyAgentsMaxVersion, e.notifyMentionScope]), [["m-outbox-promote", 2, ""]]);

    const runId = `run-wm-${id}`, wm = { snapshotAt: "2026-12-14T15:00:35.358Z", contentRevision: 2, snapshotFromSequence: 1, editedVersions: { "m-outbox-promote": 2 } };
    await recordRunLaunchContextWatermark(database, { requestId: `wmw-${id}`, spaceId: seeded.space, runId, watermark: wm });
    assert.deepEqual(await readRunLaunchContextWatermark(database, { requestId: `wmr-${id}`, spaceId: seeded.space, runId }), wm);

    const multiId = `m-multi-${id}`;
    await appendTestBlock(repo, { ...seeded, messageId: multiId, body: "draft" });
    await editBlock(multiId, 1, "@codex:1 review db", "2026-12-14T15:00:39.000Z", true, "@codex:1");
    await editBlock(multiId, 2, "@codex:1 review db @other:8 review ui", "2026-12-14T15:00:40.000Z", true, "@other:8");
    const multiEntry = (await readChannelEditedMessagesSince(database, { requestId: `mr-${id}`, spaceId: seeded.space, channelId: seeded.channel, principal: { kind: "user", id: seeded.user }, editedAfter: "2026-12-14T15:00:38.500Z", maxSequence: 100 })).entries.find((e) => e.message.messageId === multiId);
    assert.deepEqual(multiEntry.notifyingEdits.map((n) => [n.version, n.mentionScope, n.body, typeof n.bodyHash === "string" && n.bodyHash.length > 0]), [
      [2, "@codex:1", "@codex:1 review db", true], [3, "@other:8", "@codex:1 review db @other:8 review ui", true],
    ]);
    await assert.rejects(() => readChannelEditedMessagesSince(database, { requestId: `esc-${id}`, spaceId: seeded.space, channelId: closedCh, principal: { kind: "user", id: memberId }, editedAfter: "2026-12-14T15:00:35.000Z", maxSequence: 4 }), (e) => e?.status === 403);

    // Cross-Space equal messageId isolation & long-ID hash key non-truncation
    const sharedMid = randomUUID();
    for (const idx of [1, 2]) {
      const s = await seedTestMessageChannel(client, { prefix: "edit-iso", id: randomUUID(), spaceName: `Iso ${idx}` });
      spaces.push(s.space);
      const sc = { spaceId: s.space, channelId: s.channel, principal: { kind: "user", id: s.user } };
      await appendTestBlock(repo, { ...s, messageId: sharedMid });
      await repo.updatePrepared({ ...sc, messageId: sharedMid, expectedEntityVersion: 1, requestId: randomUUID(), commandId: randomUUID(), requestDigest: TEST_MESSAGE_HASH, prepared: preparedTestMessage("complete"), editedAt: "2026-12-14T15:00:36.000Z", nextBody: "complete", wakeMentionScope: null });
      await seedLegacyPromotion(s.space, sharedMid, 2);
      assert.equal((await readChannelEditedMessagesSince(database, { ...sc, requestId: randomUUID(), maxSequence: 1, editedAfter: "2026-12-14T15:00:36.000Z" })).entries[0]?.notifyAgentsMaxVersion, 2);
    }
    const longS = await seedTestMessageChannel(client, { prefix: "edit-long", id: randomUUID().padEnd(84, "x"), spaceName: "LongId" });
    spaces.push(longS.space);
    const longMid = "m".repeat(Math.max(32, 300 - `edit-notify:${longS.space}:`.length));
    await appendTestBlock(repo, { ...longS, messageId: longMid });
    for (const ver of [1, 2]) {
      const body = ver === 1 ? "approved" : "silent";
      await repo.updatePrepared({ spaceId: longS.space, channelId: longS.channel, principal: { kind: "user", id: longS.user }, messageId: longMid, expectedEntityVersion: ver, requestId: randomUUID(), commandId: randomUUID(), requestDigest: TEST_MESSAGE_HASH, prepared: preparedTestMessage(body), nextBody: body, editedAt: `2026-12-14T15:00:3${ver}.000Z`, wakeMentionScope: null });
      if (ver === 1) await seedLegacyPromotion(longS.space, longMid, 2);
    }
    assert.deepEqual((await readChannelEditedMessagesSince(database, { spaceId: longS.space, channelId: longS.channel, principal: { kind: "user", id: longS.user }, requestId: randomUUID(), maxSequence: 1, editedAfter: "2026-12-14T15:00:30.000Z" })).entries[0]?.notifyingEdits?.map((e) => e.version), [2]);
  } finally {
    for (const t of ["outbox", "idempotency_keys", "channel_content_counters", "message_mutations", "messages", "channels", "space_members", "spaces"]) {
      await client.query(`DELETE FROM data.${t} WHERE space_id = ANY($1::text[])`, [spaces]).catch(() => {});
    }
    await client.query("DELETE FROM control.space_placement WHERE space_id = ANY($1::text[])", [spaces]).catch(() => {});
    await close();
  }
});

// ── Block positions, moves, reverts, concurrency, document windows, and B-tree Index Cond ──

integration("message positions, 1-level hierarchy, moves/reverts/races, document windows, and generic-plan Index Cond", async () => {
  await withIsolatedDb("message_position", async ({ client, db }) => {
    const repo = new PostgresMessageRepository(db);
    const id = randomUUID().slice(0, 8);
    const ctx = await seedTestMessageChannel(client, { prefix: "pos", id, spaceName: "Positions", includeOtherChannel: true });
    const peerUser = `peer-move-${id}`;
    await client.query(`INSERT INTO data.space_members (space_id,user_id,role,display_name,email,version,created_at,updated_at) VALUES ($1,$2,'member','Bob','bob@example.com',1,now(),now())`, [ctx.space, peerUser]);
    const owner = { kind: "user", id: ctx.user }, peer = { kind: "user", id: peerUser };

    // 1. Tail NULL position invariant, after/under 1-level hierarchy, pagination, concurrency, 512 saturation
    const m1 = await appendTestBlock(repo, { ...ctx, messageId: "m-1", body: "one" });
    const m2 = await appendTestBlock(repo, { ...ctx, messageId: "m-2", body: "two" });
    assert.deepEqual([m1.position, m2.position, m1.parentMessageId], [defaultMessagePosition(1), defaultMessagePosition(2), undefined]);
    assert.deepEqual((await client.query("SELECT message_id, position, parent_message_id FROM data.messages WHERE space_id=$1 AND channel_id=$2 ORDER BY timeline_sequence", [ctx.space, ctx.channel])).rows, [
      { message_id: "m-1", position: null, parent_message_id: null }, { message_id: "m-2", position: null, parent_message_id: null },
    ]);
    const m3 = await appendTestBlock(repo, { ...ctx, messageId: "m-3", body: "three", afterMessageId: "m-2" });
    assert.equal(m3.position, defaultMessagePosition(3));
    assert.deepEqual((await client.query("SELECT position, parent_message_id FROM data.messages WHERE space_id=$1 AND message_id='m-3'", [ctx.space])).rows[0], { position: null, parent_message_id: null });

    const mMid = await appendTestBlock(repo, { ...ctx, messageId: "m-mid", body: "mid", afterMessageId: "m-1" });
    assert.ok(mMid.position > defaultMessagePosition(1) && mMid.position < defaultMessagePosition(2));
    assert.deepEqual((await repo.history({ requestId: "h-seq", spaceId: ctx.space, channelId: ctx.channel, principal: owner, limit: 20 })).messages.map((m) => m.messageId), ["m-1", "m-2", "m-3", "m-mid"]);
    assert.deepEqual((await repo.history({ requestId: "h-pos", spaceId: ctx.space, channelId: ctx.channel, principal: owner, limit: 20, order: "position" })).messages.map((m) => m.messageId), ["m-1", "m-mid", "m-2", "m-3"]);

    const c1 = await appendTestBlock(repo, { ...ctx, messageId: "c-1", body: "c1", underMessageId: "m-1" });
    const c2 = await appendTestBlock(repo, { ...ctx, messageId: "c-2", body: "c2", underMessageId: "m-1" });
    const c3 = await appendTestBlock(repo, { ...ctx, messageId: "c-3", body: "c3", underMessageId: "c-1" });
    const c1b = await appendTestBlock(repo, { ...ctx, messageId: "c-1b", body: "c1b", afterMessageId: "c-1" });
    const sib1 = await appendTestBlock(repo, { ...ctx, messageId: "sib-1", body: "sib", afterMessageId: "m-1" });
    assert.deepEqual([c1.parentMessageId, c2.parentMessageId, c3.parentMessageId, c1b.parentMessageId, sib1.parentMessageId], ["m-1", "m-1", "m-1", "m-1", undefined]);
    assert.deepEqual((await repo.history({ requestId: "h-doc", spaceId: ctx.space, channelId: ctx.channel, principal: owner, limit: 20, order: "position" })).messages.map((m) => m.messageId), ["m-1", "c-1", "c-1b", "c-2", "c-3", "sib-1", "m-mid", "m-2", "m-3"]);
    const single = await repo.history({ requestId: "h-single", spaceId: ctx.space, channelId: ctx.channel, principal: owner, messageId: "c-1", limit: 1 });
    assert.deepEqual([single.messages.map((m) => m.messageId), single.hasMore], [["c-1"], false]);

    const tailP = await repo.history({ requestId: "hp1", spaceId: ctx.space, channelId: ctx.channel, principal: owner, limit: 4, order: "position" });
    assert.deepEqual([tailP.hasMore, tailP.messages.map((m) => m.messageId)], [true, ["sib-1", "m-mid", "m-2", "m-3"]]);
    const prevP = await repo.history({ requestId: "hp2", spaceId: ctx.space, channelId: ctx.channel, principal: owner, limit: 4, order: "position", beforePosition: tailP.messages[0].position, beforeMessageId: tailP.messages[0].messageId });
    assert.deepEqual([prevP.hasMore, prevP.messages.map((m) => m.messageId)], [true, ["c-1", "c-1b", "c-2", "c-3"]]);
    assert.deepEqual((await repo.history({ requestId: "hp3", spaceId: ctx.space, channelId: ctx.channel, principal: owner, limit: 3, order: "position", afterPosition: prevP.messages[0].position, afterMessageId: prevP.messages[0].messageId })).messages.map((m) => m.messageId), ["c-1b", "c-2", "c-3"]);

    const [concA, concB] = await Promise.all([
      appendTestBlock(repo, { ...ctx, messageId: "conc-a", body: "A", afterMessageId: "m-2" }),
      appendTestBlock(repo, { ...ctx, messageId: "conc-b", body: "B", afterMessageId: "m-2" }),
    ]);
    assert.ok(concA.position > defaultMessagePosition(2) && concB.position < defaultMessagePosition(3));
    const maxKey = `${defaultMessagePosition(2)}${"z".repeat(MAX_MESSAGE_POSITION_LENGTH - 19)}`;
    await client.query("UPDATE data.messages SET position=$3 WHERE space_id=$1 AND message_id=$2", [ctx.space, "conc-b", maxKey]);
    assert.equal((await appendTestBlock(repo, { ...ctx, messageId: "sat-1", body: "sat", afterMessageId: "conc-b" })).position, maxKey);
    await client.query("UPDATE data.messages SET deleted_at=now() WHERE space_id=$1 AND message_id='m-mid'", [ctx.space]);
    const afterDel = await appendTestBlock(repo, { ...ctx, messageId: "after-del", body: "after del", afterMessageId: "m-mid" });
    assert.ok(afterDel.position > mMid.position && afterDel.position < defaultMessagePosition(2));
    await assertControlError(appendTestBlock(repo, { ...ctx, messageId: "bad-t", afterMessageId: "nope" }), { code: "invalid_position_target", status: 400 });
    await assertControlError(appendTestBlock(repo, { ...ctx, messageId: "bad-b", afterMessageId: "m-1", underMessageId: "m-1" }), { code: "invalid_command", status: 400 });

    // 2. Moves, subtree revert, document windows, concurrent races, and revert guards on a fresh channel
    const moveCh = `ch-move-${id}`;
    await client.query(`INSERT INTO data.channels (channel_id,space_id,name,name_key,mode,search_rank_sequence,version,metadata_json,created_at,updated_at) VALUES ($1,$2,$1,$1,'open',$1,1,'{}',now(),now())`, [moveCh, ctx.space]);
    const mCtx = { ...ctx, channel: moveCh };
    const docOrder = async () => (await repo.history({ requestId: `h:${randomUUID()}`, spaceId: ctx.space, channelId: moveCh, principal: owner, order: "position", limit: 50 })).messages.map((m) => m.messageId);
    const move = (tag, mid, principal, extra) => repo.moveMessage({ requestId: tag, commandId: `cmd:${tag}`, requestDigest: TEST_MESSAGE_HASH, spaceId: ctx.space, channelId: moveCh, messageId: mid, principal, ...extra });
    const revert = (tag, mid, principal = owner) => repo.revertMessageMove({ requestId: tag, commandId: `cmd:${tag}`, requestDigest: TEST_MESSAGE_HASH, spaceId: ctx.space, channelId: moveCh, messageId: mid, principal });

    await appendTestBlock(repo, { ...mCtx, messageId: "b-1", body: "s1" });
    await appendTestBlock(repo, { ...mCtx, messageId: "b-2", body: "s2" });
    await appendTestBlock(repo, { ...mCtx, messageId: "b-3", body: "s3" });
    await appendTestBlock(repo, { ...mCtx, messageId: "b-1-c1", body: "c1", underMessageId: "b-1" });
    await appendTestBlock(repo, { ...mCtx, messageId: "b-1-c2", body: "c2", underMessageId: "b-1" });
    await appendTestBlock(repo, { ...ctx, channel: ctx.otherChannel, messageId: "other-1", body: "other" });

    const snapBefore = (await client.query("SELECT body_hash,author_kind,author_id,sent_at,edited_at,payload_bundle_base64 FROM data.messages WHERE space_id=$1 AND message_id='b-1'", [ctx.space])).rows[0];
    const mvSub = await move("move-1", "b-1", peer, { actorSnapshot: { kind: "user", userId: peerUser, label: "Bob" }, afterMessageId: "b-2" });
    assert.deepEqual([mvSub.entityVersion, mvSub.move.movedChildren.length, mvSub.move.actorId], [2, 2, peerUser]);
    assert.deepEqual(await docOrder(), ["b-2", "b-1", "b-1-c1", "b-1-c2", "b-3"]);

    const windowsFor = (p) => readChannelDocumentWindows(db, { requestId: "win", spaceId: ctx.space, channelId: moveCh, principal: p, messageIds: ["b-1", "b-1-c2", "missing"], resolvedPlacement: { shardId: "shard-0", placementEpoch: 1 } });
    const wins = await windowsFor(peer);
    for (const k of ["b-1", "b-1-c2"]) assert.deepEqual([wins.get(k).map((r) => r.messageId), wins.get(k)[2].parentMessageId], [["b-2", "b-1", "b-1-c1", "b-1-c2", "b-3"], "b-1"]);
    assert.equal(wins.has("missing"), false);
    await assert.rejects(windowsFor({ kind: "user", id: "outside" }), (e) => e.status === 403);
    assert.deepEqual((await client.query("SELECT body_hash,author_kind,author_id,sent_at,edited_at,payload_bundle_base64 FROM data.messages WHERE space_id=$1 AND message_id='b-1'", [ctx.space])).rows[0], snapBefore);
    assert.deepEqual((await client.query("SELECT message_id,entity_version::int,invocation_input_version::int FROM data.messages WHERE space_id=$1 AND message_id IN ('b-1','b-1-c1','b-1-c2') ORDER BY message_id", [ctx.space])).rows, [
      { message_id: "b-1", entity_version: 2, invocation_input_version: 1 }, { message_id: "b-1-c1", entity_version: 2, invocation_input_version: 1 }, { message_id: "b-1-c2", entity_version: 2, invocation_input_version: 1 },
    ]);

    const rev1 = await revert("rev-1", "b-1");
    assert.deepEqual([rev1.entityVersion, rev1.move.targetKind, rev1.move.revertedMoveId], [3, "revert", mvSub.move.moveId]);
    assert.deepEqual(await docOrder(), ["b-1", "b-1-c1", "b-1-c2", "b-2", "b-3"]);
    await assertControlError(revert("rev-2", "b-1"), { code: "move_already_reverted", status: 409 });
    await assertControlError(move("nest", "b-1", owner, { underMessageId: "b-2" }), { code: "cannot_nest_parent_block", status: 400, message: /after:/u });

    await move("tail", "b-2", owner, { afterMessageId: "b-3" });
    await appendTestBlock(repo, { ...mCtx, messageId: "b-4", body: "new tail" });
    assert.deepEqual(await docOrder(), ["b-1", "b-1-c1", "b-1-c2", "b-3", "b-2", "b-4"]);

    const [cm1, cm2] = await Promise.all([move("cm1", "b-3", owner, { underMessageId: "b-1" }), move("cm2", "b-3", peer, { afterMessageId: "b-4" })]);
    assert.ok(cm1.entityVersion >= 2 && cm2.entityVersion >= 2 && cm1.entityVersion !== cm2.entityVersion);
    assert.equal((await repo.listMessageMoves({ requestId: "lm", spaceId: ctx.space, channelId: moveCh, messageId: "b-3", principal: owner })).length, 2);
    await assertControlError(move("cross", "b-2", owner, { afterMessageId: "other-1" }), { code: "invalid_position_target", status: 400 });
    await assertControlError(move("out", "b-2", { kind: "user", id: "stranger" }, { afterMessageId: "b-1" }), { status: 404 });

    // Revert guards: acquired children, concurrent append/move 2-level prevention, independently moved child, moved original parent
    await appendTestBlock(repo, { ...mCtx, messageId: "p-root", body: "P" });
    await appendTestBlock(repo, { ...mCtx, messageId: "x-child", body: "X", underMessageId: "p-root" });
    await move("x-top", "x-child", owner, { afterMessageId: "p-root" });
    await appendTestBlock(repo, { ...mCtx, messageId: "x-grand", body: "GX", underMessageId: "x-child" });
    await assertControlError(revert("x-rev", "x-child"), { code: "cannot_nest_parent_block", status: 409, message: /after:/u });

    for (let r = 0; r < 5; r += 1) {
      await appendTestBlock(repo, { ...mCtx, messageId: `race-p-${r}`, body: `P${r}` });
      await appendTestBlock(repo, { ...mCtx, messageId: `race-x-${r}`, body: `X${r}` });
      await Promise.allSettled([appendTestBlock(repo, { ...mCtx, messageId: `race-a-${r}`, body: `A${r}`, underMessageId: `race-x-${r}` }), move(`rm-${r}`, `race-x-${r}`, peer, { underMessageId: `race-p-${r}` })]);
    }
    assert.equal((await client.query(`SELECT COUNT(*)::int AS count FROM data.messages c JOIN data.messages p ON p.space_id=c.space_id AND p.channel_id=c.channel_id AND p.message_id=c.parent_message_id WHERE c.space_id=$1 AND c.channel_id=$2 AND c.deleted_at IS NULL AND p.parent_message_id IS NOT NULL`, [ctx.space, moveCh])).rows[0].count, 0);

    await appendTestBlock(repo, { ...mCtx, messageId: "sub-p", body: "P" });
    await appendTestBlock(repo, { ...mCtx, messageId: "sub-c1", body: "c1", underMessageId: "sub-p" });
    await appendTestBlock(repo, { ...mCtx, messageId: "sub-c2", body: "c2", underMessageId: "sub-p" });
    await appendTestBlock(repo, { ...mCtx, messageId: "sub-a", body: "A" });
    await move("sub-mv", "sub-p", owner, { afterMessageId: "sub-a" });
    const indMv = await move("sub-c1-ind", "sub-c1", peer, { afterMessageId: "sub-c2" });
    const revSub = await revert("sub-rev", "sub-p");
    assert.deepEqual(revSub.move.movedChildren.map((c) => c.messageId), ["sub-c2"]);
    assert.deepEqual((await client.query("SELECT position, invocation_input_version::int FROM data.messages WHERE space_id=$1 AND message_id='sub-c1'", [ctx.space])).rows[0], { position: indMv.position, invocation_input_version: 1 });

    await appendTestBlock(repo, { ...mCtx, messageId: "rm-q", body: "Q" });
    for (const [pId, cId, targetExtra] of [["rm-p", "rm-x", { afterMessageId: "rm-x" }], ["rm-p2", "rm-y", { underMessageId: "rm-q" }]]) {
      await appendTestBlock(repo, { ...mCtx, messageId: pId, body: pId });
      await appendTestBlock(repo, { ...mCtx, messageId: cId, body: cId, underMessageId: pId });
      const away = await move(`${cId}-away`, cId, owner, { afterMessageId: "rm-q" });
      await move(`${pId}-mv`, pId, peer, targetExtra);
      await assertControlError(revert(`${cId}-rev`, cId), { code: "move_revert_target_moved", status: 409, message: new RegExp(`under:${pId}`) });
      assert.deepEqual((await client.query("SELECT position, parent_message_id FROM data.messages WHERE space_id=$1 AND message_id=$2", [ctx.space, cId])).rows[0], { position: away.position, parent_message_id: null });
    }

    // 3. Distinct prepared statements per cursor shape & generic-plan B-tree Index Cond
    const planCh = `ch-plan-${id}`;
    await client.query(`INSERT INTO data.channels (channel_id,space_id,name,name_key,mode,search_rank_sequence,version,metadata_json,created_at,updated_at) VALUES ($1,$2,$1,$1,'open',$1,1,'{}',now(),now())`, [planCh, ctx.space]);
    const nowIso = new Date().toISOString();
    await client.query(`INSERT INTO data.messages (space_id,channel_id,message_id,timeline_sequence,position,entity_version,author_kind,author_id,message_kind,content_hash,payload_kind,payload_ref,reactions_json,annotations_json,attachments_json,sent_at,updated_at,created_at,search_rank_sequence)
      SELECT $1,$2,'bulk-'||lpad(g::text,4,'0'),g,lpad(g::text,19,'0'),1,'user',$3,'xmatrix.message.text',$4,'inline','inline','[]'::jsonb,'[]'::jsonb,'[]'::jsonb,$5::timestamptz,$5::timestamptz,$5::timestamptz,g FROM generate_series(1,180) g`, [ctx.space, planCh, ctx.user, TEST_MESSAGE_HASH, nowIso]);
    await client.query("ANALYZE data.messages");

    const session = db.openSession();
    try {
      const sRepo = new PostgresMessageRepository(session, true);
      const tail = await sRepo.history({ requestId: "pt", spaceId: ctx.space, channelId: planCh, principal: owner, limit: 10, order: "position" });
      assert.deepEqual([tail.messages[0].messageId, tail.messages.at(-1).messageId], ["bulk-0171", "bulk-0180"]);
      const bp = await sRepo.history({ requestId: "pbp", spaceId: ctx.space, channelId: planCh, principal: owner, limit: 10, order: "position", beforePosition: tail.messages[0].position, beforeMessageId: tail.messages[0].messageId });
      assert.deepEqual([bp.messages[0].messageId, bp.messages.at(-1).messageId], ["bulk-0161", "bulk-0170"]);
      assert.deepEqual((await sRepo.history({ requestId: "pap", spaceId: ctx.space, channelId: planCh, principal: owner, limit: 5, order: "position", afterPosition: bp.messages[0].position, afterMessageId: bp.messages[0].messageId })).messages.map((m) => m.messageId), ["bulk-0162", "bulk-0163", "bulk-0164", "bulk-0165", "bulk-0166"]);
      assert.equal((await sRepo.history({ requestId: "pb", spaceId: ctx.space, channelId: planCh, principal: owner, limit: 5, order: "position", beforePosition: bp.messages[0].position })).messages.at(-1).messageId, "bulk-0160");
      assert.equal((await sRepo.history({ requestId: "psb", spaceId: ctx.space, channelId: planCh, principal: owner, limit: 5, order: "sequence", beforeSequence: 50 })).messages.at(-1).messageId, "bulk-0049");
      assert.equal((await sRepo.history({ requestId: "psa", spaceId: ctx.space, channelId: planCh, principal: owner, limit: 5, order: "sequence", afterSequence: 50 })).messages[0].messageId, "bulk-0051");
    } finally {
      await session.close();
    }

    await client.query("SET plan_cache_mode = force_generic_plan");
    try {
      await client.query(`PREPARE pos_before_pair_plan (text, text, text, text, integer) AS SELECT message_id FROM data.messages WHERE space_id=$1 AND channel_id=$2 AND deleted_at IS NULL AND ((COALESCE(position, lpad(timeline_sequence::text, 19, '0')) COLLATE "C"), message_id COLLATE "C") < ($3::text COLLATE "C", $4::text COLLATE "C") ORDER BY (COALESCE(position, lpad(timeline_sequence::text, 19, '0')) COLLATE "C") DESC, (message_id COLLATE "C") DESC LIMIT $5`);
      const planJson = JSON.stringify((await client.query(`EXPLAIN (FORMAT JSON) EXECUTE pos_before_pair_plan('${ctx.space}','${planCh}','${defaultMessagePosition(50)}','bulk-0050',10)`)).rows[0]["QUERY PLAN"]);
      assert.match(planJson, /messages_channel_position_idx/);
      assert.match(planJson, /Index Cond/);
      assert.doesNotMatch(planJson, /"Filter":/);
    } finally {
      await client.query("DEALLOCATE ALL");
      await client.query("RESET plan_cache_mode");
    }
  });
});
