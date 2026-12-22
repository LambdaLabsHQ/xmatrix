import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { Client } from "pg";

import {
  PostgresChannelCatalogRepository,
  PostgresMessageRepository,
  PostgresSpaceControlRepository,
  readBatchChannelHistoryTails,
} from "../dist/index.js";
import { PostgresChannelSharingRepository } from "../dist/channel-sharing-control.js";
import { fenceChannelRunsForStop } from "../dist/channel-stop-fence.js";
import { PostgresRuntimeRepository } from "../dist/runtime-control.js";
import { seedSpaceGraph, withIsolatedDb } from "./pg-seed.fixture.mjs";
import {
  assertMigrationTooLarge,
  captureQuery,
  connectedAuthority,
  connectionString,
  deleteSpaceRows,
  explainPlanNodes,
  integration,
  integrationAuthority,
  postgresConnections,
  seedOwnedTestSpace,
} from "./postgres-database.fixture.mjs";

integration("channel activity backfill ranks old Channels by latest kept message, idempotently and bounded", () =>
  withIsolatedDb("channel_activity_backfill", async ({ client }) => {
    const migration = await readFile(new URL("../migrations/0162_contract_backfill_channel_activity.sql", import.meta.url), "utf8");
    await client.query(`CREATE SCHEMA data;
      CREATE TABLE data.channels (space_id text,channel_id text,updated_at timestamptz,activity_at timestamptz,PRIMARY KEY (space_id,channel_id));
      CREATE TABLE data.messages (space_id text,channel_id text,sent_at timestamptz,deleted_at timestamptz);
      INSERT INTO data.channels VALUES ('s','quiet','2026-01-01T00:00Z',NULL),('s','talked','2026-01-01T00:00Z',NULL),
        ('s','deleted-latest','2026-01-01T00:00Z',NULL),('s','renamed-after','2026-03-01T00:00Z',NULL),('s','kept','2026-01-01T00:00Z','2026-05-05T00:00Z');
      INSERT INTO data.messages VALUES ('s','talked','2026-02-01T00:00Z',NULL),('s','talked','2026-02-02T00:00Z',NULL),
        ('s','deleted-latest','2026-02-01T00:00Z',NULL),('s','deleted-latest','2026-02-09T00:00Z','2026-02-10T00:00Z'),
        ('s','renamed-after','2026-02-01T00:00Z',NULL),('s','kept','2026-06-01T00:00Z',NULL);`);
    for (let i = 0; i < 2; i++) {
      await client.query("BEGIN"); await client.query(migration); await client.query("COMMIT");
    }
    assert.deepEqual((await client.query(`SELECT channel_id,to_char(activity_at AT TIME ZONE 'UTC','YYYY-MM-DD') AS day FROM data.channels ORDER BY channel_id`)).rows, [
      { channel_id: "deleted-latest", day: "2026-02-01" }, { channel_id: "kept", day: "2026-05-05" },
      { channel_id: "quiet", day: "2026-01-01" }, { channel_id: "renamed-after", day: "2026-03-01" }, { channel_id: "talked", day: "2026-02-02" },
    ]);
    await client.query(`INSERT INTO data.channels SELECT 's','large:'||n,now(),NULL FROM generate_series(1,100001) n`);
    await assertMigrationTooLarge(client, migration, "SELECT count(*)::int AS n FROM data.channels WHERE activity_at IS NULL");
  }, { migrate: false, runtimeRole: false, authority: false }));

integration("activity, instructions, norn asks, and quiet entries after cursor never mark a conversation unread", async () => {
  const now = "2026-09-27T00:00:00.000Z";
  const SPACE = `space-activity-unread-${randomUUID().slice(0, 8)}`;
  const channels = ["read-then-activity", "unread-speech", "activity-only", "read-then-instruction", "read-then-ask", "read-then-quiet"];
  const client = new Client({ connectionString });
  await client.connect();
  const session = integrationAuthority().openSession();
  try {
    await seedSpaceGraph(client, { spaceId: SPACE, ownerUserId: "reader", at: now, controlHead: true, channels });
    await client.query(`UPDATE data.channels SET activity_at=$2 WHERE space_id=$1`, [SPACE, now]);
    const msgs = [
      ["read-then-activity", 1, "xmatrix.message.text"], ["read-then-activity", 2, "xmatrix.activity"], ["read-then-activity", 3, "xmatrix.activity"],
      ["unread-speech", 1, "xmatrix.message.text"], ["unread-speech", 2, "xmatrix.activity"], ["unread-speech", 3, "xmatrix.message.text"],
      ["activity-only", 1, "xmatrix.activity"],
      ["read-then-instruction", 1, "xmatrix.message.text"], ["read-then-instruction", 2, "xmatrix.switch-continuation"], ["read-then-instruction", 3, "xmatrix.capacity-retry"],
      ["read-then-ask", 1, "xmatrix.message.text"], ["read-then-ask", 2, "xmatrix.message.text", "norn-ask:0b5e"], ["read-then-ask", 3, "xmatrix.message.text", "norn-end:norn-ask:0b5e"],
      ["read-then-quiet", 1, "xmatrix.message.text"], ["read-then-quiet", 2, "xmatrix.quiet", "app:xmatrix:source:space-flows:read-then-quiet"],
    ];
    for (const [cid, seq, kind, mid = `${cid}-${seq}`] of msgs) {
      await client.query(`INSERT INTO data.messages (space_id,channel_id,message_id,timeline_sequence,entity_version,author_kind,author_id,
        message_kind,content_hash,payload_kind,payload_ref,sent_at,updated_at,search_rank_sequence,legacy_body,created_at)
        VALUES ($1,$2,$3,$4,1,'agent','agent-1',$5,'hash','inline','inline',$6,$6,$3,'body',$6)`, [SPACE, cid, mid, seq, kind, now]);
    }
    for (const cid of channels.filter((c) => c !== "activity-only")) {
      await client.query(`INSERT INTO data.delivery_cursors (space_id,subject_id,channel_id,acknowledged_sequence,version,updated_at) VALUES ($1,'user:reader',$2,1,1,$3)`, [SPACE, cid, now]);
    }
    const repository = new PostgresChannelCatalogRepository(session, true);
    const base = { spaceId: SPACE, principal: { kind: "user", id: "reader" } };
    const unread = await repository.page({ ...base, requestId: "unread", view: "flat", filter: "unread" });
    assert.deepEqual([unread.rows.map((r) => r.channel.id), unread.counts.unread], [["unread-speech"], 1]);

    const resolved = new Map((await repository.resolve({ ...base, requestId: "resolve", channelIds: channels })).channels.map((c) => [c.id, c]));
    assert.deepEqual([resolved.get("read-then-activity").historyHeadSequence, resolved.get("read-then-activity").readSequence], [3, 3]);
    assert.equal(resolved.get("unread-speech").readSequence, 2);
    assert.equal(resolved.get("activity-only").readSequence, 1);
    assert.deepEqual([resolved.get("read-then-instruction").historyHeadSequence, resolved.get("read-then-instruction").readSequence, resolved.get("read-then-instruction").headMessage?.messageId], [3, 3, "read-then-instruction-1"]);
    assert.deepEqual([resolved.get("read-then-ask").readSequence, resolved.get("read-then-ask").headMessage?.messageId], [3, "read-then-ask-1"]);
    assert.deepEqual([resolved.get("read-then-quiet").historyHeadSequence, resolved.get("read-then-quiet").readSequence, resolved.get("read-then-quiet").headMessage?.messageId], [2, 2, "read-then-quiet-1"]);

    const flat = new Map((await repository.page({ ...base, requestId: "flat", view: "flat", filter: "all" })).rows.map((r) => [r.channel.id, r.channel]));
    assert.deepEqual([flat.get("read-then-activity").readSequence, flat.get("unread-speech").readSequence], [3, 2]);
  } finally {
    await deleteSpaceRows(client, SPACE, ["delivery_cursors", "messages", "channels", "space_control_heads", "space_members", "spaces"]);
    await session.close();
    await client.end();
  }
});

integration("channel loading DB baseline: bounded SQL bytes, 32-channel fairness, 1-query fold expansion, and index scans", async () => {
  const { client, session, close } = await connectedAuthority({ shard: true });
  const id = randomUUID().slice(0, 8);
  const space = `space-perf-${id}`, reader = `reader-perf-${id}`, author = `author-perf-${id}`;
  try {
    await seedOwnedTestSpace(client, space, author);
    await client.query(`INSERT INTO data.space_members (space_id,user_id,role,display_name,version,created_at,updated_at) VALUES ($1,$2,'member','Reader',1,now(),now())`, [space, reader]);
    const channelIds = Array.from({ length: 32 }, (_, idx) => `ch-perf-${id}-${String(idx).padStart(2, "0")}`);
    for (const cid of channelIds) {
      await client.query(`INSERT INTO data.channels (channel_id,space_id,name,name_key,mode,search_rank_sequence,version,metadata_json,created_at,updated_at) VALUES ($1,$2,$1,$1,'open',$1,1,'{}'::jsonb,now(),now())`, [cid, space]);
      await client.query(`INSERT INTO data.channel_content_counters (space_id,channel_id,content_revision,updated_at) VALUES ($1,$2,3,now())`, [space, cid]);
    }
    const insertMsgs = async (cid, specs) => {
      for (const s of specs) {
        await client.query(`INSERT INTO data.messages (space_id,channel_id,message_id,timeline_sequence,position,entity_version,author_kind,author_id,message_kind,
          content_hash,payload_kind,payload_ref,sent_at,updated_at,search_rank_sequence,created_at,payload_bundle_base64,preview_json,record_encoded_bytes)
          VALUES ($1,$2,$3,$4,NULL,1,$5,$6,'xmatrix.message.text','hash','inline','inline',
            timestamptz '2026-12-01T00:00:00Z' + $4::bigint * interval '1 second',now(),$3,now(),$7,$8::jsonb,$9)`,
        [space, cid, s.id, s.seq, s.authorKind, author, s.bundle, JSON.stringify({ bodyPreview: s.preview, senderSnapshot: { label: "Agent" } }), s.bytes]);
      }
    };
    const largePayload = "A".repeat(20_000);
    for (let c = 0; c < 4; c++) {
      await insertMsgs(channelIds[c], Array.from({ length: 20 }, (_, i) => ({ id: `${channelIds[c]}-m${i + 1}`, seq: i + 1, authorKind: "agent", bundle: largePayload, preview: `Large digest ${i + 1}`, bytes: 20_480 })));
    }
    for (let c = 4; c < 8; c++) {
      await insertMsgs(channelIds[c], [
        ...Array.from({ length: 25 }, (_, i) => ({ id: `${channelIds[c]}-prose-${i + 1}`, seq: i + 1, authorKind: "agent", bundle: "prose-bundle", preview: `Status summary ${i + 1}`, bytes: 1_024 })),
        ...Array.from({ length: 35 }, (_, i) => ({ id: `${channelIds[c]}-call-${i + 1}`, seq: 26 + i, authorKind: "agent", bundle: "call-bundle", preview: `@cloudflare:query_database:acct/db SELECT ${i + 1}`, bytes: 1_024 })),
      ]);
    }
    for (let c = 8; c < 32; c++) {
      await insertMsgs(channelIds[c], Array.from({ length: 20 }, (_, i) => ({
        id: `${channelIds[c]}-p${i + 1}`, seq: i + 1, authorKind: i % 2 === 0 ? "agent" : "user", bundle: "ordinary-bundle",
        preview: i === 19 ? `@codex:1 please check update ${i + 1}` : `Ordinary message ${i + 1}`, bytes: 1_024,
      })));
    }

    const principal = { kind: "user", id: reader };
    let batchQueryCount = 0, rawBatchTailsSqlBytes = 0;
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

    const start = performance.now();
    const batch = await readBatchChannelHistoryTails(countedBatchDb, {
      requestId: `perf-batch-${id}`, spaceId: space, channelIds, limit: 10, expandFoldedTo: 100, perChannelMaxBytes: 128 * 1024, principal,
    });
    assert.equal(batchQueryCount, 1);
    assert.equal(batch.tails.length, 32);
    assert.ok(batch.tails.every((t) => t.messages.length >= 1));
    const fat = batch.tails.find((t) => t.channelId === channelIds[0]);
    const lastProse = batch.tails.find((t) => t.channelId === channelIds[31]);
    const folded = batch.tails.find((t) => t.channelId === channelIds[4]);
    const prose = batch.tails.find((t) => t.channelId === channelIds[8]);
    assert.deepEqual([fat?.byteTrimmed, fat?.hasMore, fat?.messages.at(-1)?.messageId, lastProse?.messages.length], [true, true, `${channelIds[0]}-m20`, 10]);
    assert.deepEqual([folded?.foldExpanded, folded?.messages.length, folded?.hasMore, prose?.foldExpanded, prose?.messages.length], [true, 60, false, undefined, 10]);
    assert.ok(rawBatchTailsSqlBytes <= 1024 * 1024 && Buffer.byteLength(JSON.stringify(batch), "utf8") <= 1024 * 1024 && performance.now() - start < 2_500);
    const batchPlan = await explainPlanNodes(client, capturedBatch.captured.text, capturedBatch.captured.values);
    assert.equal(batchPlan.nodes.some((n) => n["Node Type"] === "Seq Scan" && n["Relation Name"] === "messages"), false);

    const capturedOpen = captureQuery(session, "message_history_position_tail_v3_fold_v4");
    const foldedOpen = await new PostgresMessageRepository(capturedOpen.database, true).history({
      requestId: `perf-open-fold-${id}`, spaceId: space, channelId: channelIds[4], principal, order: "position", limit: 10, expandFoldedTo: 100,
    });
    assert.deepEqual([foldedOpen.foldExpanded, foldedOpen.messages.length, foldedOpen.hasMore], [true, 60, false]);
    const openPlan = await explainPlanNodes(client, capturedOpen.captured.text, capturedOpen.captured.values);
    assert.equal(openPlan.nodes.some((n) => n["Node Type"] === "Seq Scan" && n["Relation Name"] === "messages"), false);

    const proseOpen = await new PostgresMessageRepository(session, true).history({
      requestId: `perf-open-prose-${id}`, spaceId: space, channelId: channelIds[8], principal, order: "position", limit: 10, expandFoldedTo: 100,
    });
    assert.deepEqual([proseOpen.foldExpanded, proseOpen.messages.length, proseOpen.hasMore], [undefined, 10, true]);
  } finally {
    await deleteSpaceRows(client, space, ["channel_content_counters", "messages", "channels", "space_members", "spaces"]);
    await close();
  }
});

integration("Flow sharing: Channel access, suggest-only contributors, bare-ID public_slug locking, guest minting, and public history resets", () =>
  withIsolatedDb("channel_sharing", async ({ client, session }) => {
    await seedSpaceGraph(client, {
      spaceId: "sharing-test", ownerUserId: "owner", spaceName: "Sharing test", controlHead: true,
      members: [{ userId: "member", role: "member" }, { userId: "participant", role: "participant" }, { userId: "viewer", role: "viewer" }],
      channels: [
        { channelId: "private", name: "Private", mode: "closed" },
        { channelId: "intake", name: "Intake", mode: "open", metadata: { intakeOf: "participant" } },
        { channelId: "zh-flow", name: "发布计划", mode: "open" },
        { channelId: "legacy-zh-flow", name: "旧计划", mode: "open" },
        { channelId: "guest-flow", name: "Guest Flow", mode: "open" },
        { channelId: "legacy-cat-page", name: "Legacy Page Flow", mode: "open" },
        { channelId: "legacy-cat-resolve", name: "Legacy Resolve Flow", mode: "open" },
      ],
      channelAccess: [{ channelId: "private", subjectId: "viewer" }],
    });
    await client.query(`INSERT INTO control.channel_space_directory (channel_id,space_id,updated_at)
      SELECT channel_id,space_id,now() FROM data.channels WHERE space_id='sharing-test' ON CONFLICT DO NOTHING`);

    const repo = new PostgresChannelSharingRepository(session);
    const spaces = new PostgresSpaceControlRepository(session, "shard-0");
    const catalog = new PostgresChannelCatalogRepository(session);
    const input = (actorUserId, channelId = "private") => ({ requestId: randomUUID(), spaceId: "sharing-test", channelId, actorUserId });
    const missing = { code: "channel_not_found", status: 404 };
    const set = (actor, ch, agentSuggestOnly) => repo.setAgentSuggestOnly({ ...input(actor, ch), agentSuggestOnly });

    await assert.rejects(repo.sharing(input("member")), missing);
    assert.equal((await repo.sharing(input("viewer"))).mode, "closed");
    assert.equal((await repo.sharing(input("owner"))).mode, "closed");
    await assert.rejects(set("member", "private", true), missing);
    await assert.rejects(set("viewer", "private", true), missing);
    assert.equal((await repo.sharing(input("participant", "intake"))).mode, "open");
    await assert.rejects(set("participant", "intake", true), missing);
    assert.equal((await repo.sharing(input("owner"))).agentSuggestOnly, false);
    assert.equal((await set("owner", "private", true)).agentSuggestOnly, true);
    await client.query(`INSERT INTO data.channel_access (space_id,channel_id,subject_kind,subject_id,grant_version,created_at,updated_at) VALUES ('sharing-test','private','user','member',1,now(),now())`);
    assert.equal((await set("member", "private", false)).agentSuggestOnly, false);

    // CJK bare-ID locking, custom slug set/clear, legacy NULL lock, and guest/catalog minting.
    const pubZh = await repo.setPublication({ ...input("owner", "zh-flow"), published: true });
    assert.equal(pubZh.publicSlug, "");
    await spaces.mutateChannel({ kind: "channel_configure", requestId: randomUUID(), commandId: randomUUID(), channelId: "zh-flow", actorUserId: "owner", expectedVersion: 2, at: new Date().toISOString(), name: "Launch Guide" });
    assert.equal((await repo.readPublicHeadByPublicId({ requestId: randomUUID(), publicId: pubZh.publicId }))?.canonicalSegment, pubZh.publicId);
    assert.equal((await repo.setPublication({ ...input("owner", "zh-flow"), publicSlug: "launch-2026" })).publicSlug, "launch-2026");
    assert.equal((await repo.setPublication({ ...input("owner", "zh-flow"), publicSlug: null })).publicSlug, "");
    assert.equal((await repo.readPublicHeadByPublicId({ requestId: randomUUID(), publicId: pubZh.publicId }))?.canonicalSegment, pubZh.publicId);

    const pubLegacy = await repo.setPublication({ ...input("owner", "legacy-zh-flow"), published: true });
    await client.query("UPDATE data.channels SET public_slug = NULL WHERE channel_id = 'legacy-zh-flow'");
    await spaces.mutateChannel({ kind: "channel_configure", requestId: randomUUID(), commandId: randomUUID(), channelId: "legacy-zh-flow", actorUserId: "owner", expectedVersion: 2, at: new Date().toISOString(), name: "Renamed Flow" });
    assert.equal((await repo.readPublicHeadByPublicId({ requestId: randomUUID(), publicId: pubLegacy.publicId }))?.canonicalSegment, pubLegacy.publicId);

    const invited = await repo.addGuests({ ...input("owner", "guest-flow"), emails: ["reader@example.com"] });
    assert.match(invited.sharing.publicId, /^[a-z0-9]{12}$/u);
    const pagedLegacy = (await catalog.page({ requestId: randomUUID(), spaceId: "sharing-test", principal: { kind: "user", id: "owner" }, view: "flat", filter: "all", limit: 50, includeCounts: false })).rows.find((r) => r.channel.id === "legacy-cat-page")?.channel;
    assert.match(pagedLegacy?.publicId ?? "", /^[a-z0-9]{12}$/u);
    await client.query("DELETE FROM control.public_share_routes WHERE kind='channel' AND space_id='sharing-test' AND target_id='legacy-cat-resolve'");
    await client.query("UPDATE data.channels SET public_id = NULL WHERE space_id='sharing-test' AND channel_id='legacy-cat-resolve'");
    const resolvedLegacy = (await catalog.resolve({ requestId: randomUUID(), spaceId: "sharing-test", principal: { kind: "user", id: "owner" }, channelIds: ["legacy-cat-resolve"] })).channels.find((c) => c.id === "legacy-cat-resolve");
    assert.match(resolvedLegacy?.publicId ?? "", /^[a-z0-9]{12}$/u);

    // Public history opt-in, ETag bust, and reset on unpublish or mode=closed.
    await assert.rejects(repo.setPublication({ ...input("owner", "guest-flow"), publicHistoryEnabled: true }), /Publish the flow before making its version history public/);
    const pubFlow = await repo.setPublication({ ...input("owner", "zh-flow"), published: true });
    assert.equal(pubFlow.publicHistoryEnabled, false);
    assert.equal(await repo.readPublicHistoryDataByPublicId({ requestId: randomUUID(), publicId: pubFlow.publicId }), null);
    const metaBefore = await repo.readPublicMetaByPublicId({ requestId: randomUUID(), publicId: pubFlow.publicId });
    assert.equal(metaBefore?.publicHistoryEnabled, false);
    assert.equal((await repo.setPublication({ ...input("owner", "zh-flow"), publicHistoryEnabled: true })).publicHistoryEnabled, true);
    const metaAfter = await repo.readPublicMetaByPublicId({ requestId: randomUUID(), publicId: pubFlow.publicId });
    const headAfter = await repo.readPublicHeadByPublicId({ requestId: randomUUID(), publicId: pubFlow.publicId });
    assert.ok(metaAfter?.publicHistoryEnabled && metaAfter.etag !== metaBefore?.etag && metaAfter.etag === headAfter?.etag);
    assert.equal((await repo.readPublicHistoryDataByPublicId({ requestId: randomUUID(), publicId: pubFlow.publicId }))?.channelId, "zh-flow");

    await repo.setPublication({ ...input("owner", "zh-flow"), published: false });
    assert.equal(await repo.readPublicHistoryDataByPublicId({ requestId: randomUUID(), publicId: pubFlow.publicId }), null);
    assert.equal((await repo.setPublication({ ...input("owner", "zh-flow"), published: true })).publicHistoryEnabled, false);

    await repo.setPublication({ ...input("owner", "zh-flow"), publicHistoryEnabled: true });
    const ver = Number((await client.query("SELECT version FROM data.channels WHERE channel_id = 'zh-flow'")).rows[0].version);
    await spaces.mutateChannel({ kind: "channel_configure", requestId: randomUUID(), commandId: randomUUID(), channelId: "zh-flow", actorUserId: "owner", expectedVersion: ver, at: new Date().toISOString(), mode: "closed" });
    assert.equal(await repo.readPublicHistoryDataByPublicId({ requestId: randomUUID(), publicId: pubFlow.publicId }), null);
    await spaces.mutateChannel({ kind: "channel_configure", requestId: randomUUID(), commandId: randomUUID(), channelId: "zh-flow", actorUserId: "owner", expectedVersion: ver + 1, at: new Date().toISOString(), mode: "open" });
    const reopened = await repo.sharing(input("owner", "zh-flow"));
    assert.deepEqual([reopened.published, reopened.publicHistoryEnabled], [true, false]);
    assert.equal(await repo.readPublicHistoryDataByPublicId({ requestId: randomUUID(), publicId: pubFlow.publicId }), null);
  }, { shard: true, authority: false }));

async function seedStopFence(client, id) {
  const space = `space-${id}`, channel = `channel-${id}`, other = `other-${id}`;
  await seedSpaceGraph(client, {
    spaceId: space, ownerUserId: `human-${id}`, controlHead: true,
    members: [{ userId: `viewer-${id}`, role: "viewer" }], channels: [channel, other],
  });
  await client.query(`UPDATE data.space_members SET role='member' WHERE space_id=$1 AND user_id=$2`, [space, `human-${id}`]);
  await client.query(`INSERT INTO control.channel_space_directory (channel_id,space_id,updated_at) VALUES ($1,$3,now()),($2,$3,now())`, [channel, other, space]);
  await client.query(`INSERT INTO data.agent_registrations VALUES ($1,'machine-1','codex',1,now(),now())`, [`human-${id}`]);
  await client.query(`INSERT INTO data.space_agent_registrations VALUES ($1,$2,'machine-1','codex','codex','{}',1,now(),now())`, [space, `human-${id}`]);
  const ids = {};
  for (const [idx, [name, cid, status, instStatus]] of [
    ["live", channel, "running", "online"], ["spawning", channel, "starting", "offline"],
    ["done", channel, "stopped", "offline"], ["elsewhere", other, "running", "online"],
  ].entries()) {
    const instanceId = `${cid}:${idx + 1}`, runId = `${instanceId}#1`;
    ids[name] = { runId, instanceId };
    await client.query(`INSERT INTO data.runs (run_id,owner_user_id,channel_id,status,version,metadata_json,created_at,updated_at) VALUES ($1,$2,$3,$4,1,$5::jsonb,now(),now())`,
      [runId, `human-${id}`, cid, status, JSON.stringify({ machineId: "machine-1", hostId: "host-1", executionKey: `execution-${name}-${id}` })]);
    await client.query(`INSERT INTO data.instances (instance_id,run_id,channel_id,channel_instance_id,status,version,created_at,updated_at) VALUES ($1,$2,$3,$4,$5,1,now(),now())`,
      [instanceId, runId, cid, idx + 1, instStatus]);
    await client.query(`INSERT INTO data.run_agent_registrations (run_id,space_id,owner_user_id,machine_id,harness,actor_user_id,allocation_id,authorization_digest,
      grant_revision,grant_execution_revision,policy_revision,policy_execution_revision,requested_json) VALUES ($1,$2,$3,'machine-1','codex',$3,$4,repeat('a',64),1,1,1,1,'{}')`,
    [runId, space, `human-${id}`, `allocation:${runId}`]);
  }
  await client.query(`INSERT INTO data.agent_launches (launch_id,space_id,channel_id,trigger_id,launch_kind,owner_user_id,run_id,instance_id,execution_key,control_id,machine_id,hostname,state,spawn_payload_json,next_attempt_at,created_at,updated_at)
    VALUES ($1,$2,$3,'trigger','mention',$4,$5,$6,$7,$8,'machine-1','host-1','admitted','{}',now(),now(),now())`,
  [`launch-${id}`, space, channel, `human-${id}`, ids.spawning.runId, ids.spawning.instanceId, `execution-spawning-${id}`, `control-${id}`]);
  return { space, channel, ids };
}

integration("channel stop fence: handoff resting targets, /kill all + spawning, lock ordering, exact scope, and self-stop", async () => {
  const setup = new Client({ connectionString });
  await setup.connect();
  const db = postgresConnections(10_000);
  try {
    // 1. Handoff resolves exited source and stops only its rest.
    const id1 = `handoff-${randomUUID().slice(0, 8)}`;
    const s1 = await seedStopFence(setup, id1);
    const runtime = new PostgresRuntimeRepository(db);
    const input = { requestId: `handoff-${id1}`, channelId: s1.channel, actorUserId: `human-${id1}` };
    for (const t of [s1.ids.done, s1.ids.spawning]) {
      await setup.query("UPDATE data.runs SET status='exited' WHERE run_id=$1", [t.runId]);
      await setup.query("UPDATE data.instances SET status='offline',rest_state='sleeping' WHERE instance_id=$1", [t.instanceId]);
    }
    assert.equal((await runtime.listChannelAgentKillTargets(input)).targets.some((t) => t.instanceId === s1.ids.done.instanceId), false);
    assert.deepEqual((await runtime.listChannelAgentKillTargets({ ...input, handoffSource: s1.ids.done })).targets.map((t) => ({ instanceId: t.instanceId, runId: t.runId })), [s1.ids.done]);
    assert.deepEqual((await runtime.listChannelAgentKillTargets({ ...input, handoffSource: s1.ids.elsewhere })).targets, []);
    await assert.rejects(runtime.listChannelAgentKillTargets({ ...input, actorUserId: `viewer-${id1}`, handoffSource: s1.ids.done }), (e) => e.status === 403 || e.status === 404);
    await assert.rejects(runtime.stopRestingInstances({ ...input, handoffSource: { ...s1.ids.done, runId: s1.ids.live.runId } }), (e) => e.code === "reborn_source_changed");
    assert.deepEqual((await runtime.stopRestingInstances({ ...input, handoffSource: s1.ids.done })).stopped.map((t) => t.instanceId), [s1.ids.done.instanceId]);
    const states = (await setup.query("SELECT instance_id,rest_state FROM data.instances WHERE instance_id=ANY($1::text[])", [[s1.ids.done.instanceId, s1.ids.spawning.instanceId]])).rows;
    assert.equal(states.find((r) => r.instance_id === s1.ids.done.instanceId).rest_state, "stopped");
    assert.equal(states.find((r) => r.instance_id === s1.ids.spawning.instanceId).rest_state, "sleeping");
    assert.deepEqual((await runtime.stopRestingInstances({ ...input, handoffSource: s1.ids.done })).stopped, []);
    assert.equal((await runtime.listChannelAgentKillTargets({ ...input, handoffSource: s1.ids.done })).targets.length, 1);

    // 2. /kill all fences live + spawning, cancels launch, emits outbox, ignores viewer, idempotent on replay.
    const id2 = `fence-${randomUUID().slice(0, 8)}`;
    const s2 = await seedStopFence(setup, id2);
    const at = new Date().toISOString();
    assert.equal(await db.transaction({}, (tx) => fenceChannelRunsForStop(tx, { spaceId: s2.space, channelId: s2.channel, actorUserId: `viewer-${id2}`, sourceMessageId: `mv-${id2}`, at, scope: { kind: "channel" } })), 0);
    assert.equal(await db.transaction({}, (tx) => fenceChannelRunsForStop(tx, { spaceId: s2.space, channelId: s2.channel, actorUserId: `human-${id2}`, sourceMessageId: `m-${id2}`, at, scope: { kind: "channel" } })), 2);
    const runRows = (await setup.query(`SELECT run_id,status,version,metadata_json->'stopRequest' AS stop FROM data.runs WHERE run_id=ANY($1::text[])`, [Object.values(s2.ids).map((v) => v.runId)])).rows;
    const byName = Object.fromEntries(Object.entries(s2.ids).map(([n, v]) => [n, runRows.find((r) => r.run_id === v.runId)]));
    for (const n of ["live", "spawning"]) {
      assert.deepEqual([byName[n].status, Number(byName[n].version), byName[n].stop], ["stopping", 2, { sourceMessageId: `m-${id2}`, actorUserId: `human-${id2}`, requestedAt: at }]);
    }
    assert.deepEqual([byName.done.status, byName.elsewhere.status], ["stopped", "running"]);
    assert.deepEqual((await setup.query(`SELECT state,retryable FROM data.agent_launches WHERE launch_id=$1`, [`launch-${id2}`])).rows[0], { state: "cancelled", retryable: false });
    assert.deepEqual((await setup.query(`SELECT aggregate_id,payload_json FROM data.outbox WHERE space_id=$1 ORDER BY aggregate_sequence`, [s2.space])).rows.map((r) => [r.aggregate_id, r.payload_json.status, r.payload_json.entityVersion]),
      [[s2.ids.live.runId, "stopping", 2], [s2.ids.spawning.runId, "stopping", 2]]);
    assert.deepEqual((await runtime.listChannelAgentKillTargets({ requestId: `t-${id2}`, channelId: s2.channel, actorUserId: `human-${id2}` })).targets.map((t) => [t.runId, t.stopRequestSourceMessageId]).sort(),
      [[s2.ids.live.runId, `m-${id2}`], [s2.ids.spawning.runId, `m-${id2}`]]);
    assert.equal(await db.transaction({}, (tx) => fenceChannelRunsForStop(tx, { spaceId: s2.space, channelId: s2.channel, actorUserId: `human-${id2}`, sourceMessageId: `m2-${id2}`, at, scope: { kind: "channel" } })), 0);

    // 3. Waits for in-flight Agent append's FOR SHARE Run lock.
    const id3 = `race-${randomUUID().slice(0, 8)}`;
    const s3 = await seedStopFence(setup, id3);
    const agent = new Client({ connectionString });
    await agent.connect();
    try {
      await agent.query("BEGIN");
      await agent.query(`SELECT r.status FROM data.runs r JOIN data.instances i ON i.run_id=r.run_id WHERE r.run_id=$1 LIMIT 1 FOR SHARE OF r`, [s3.ids.live.runId]);
      let fenced = false;
      const pending = db.transaction({}, (tx) => fenceChannelRunsForStop(tx, { spaceId: s3.space, channelId: s3.channel, actorUserId: `human-${id3}`, sourceMessageId: `m-${id3}`, at, scope: { kind: "channel" } })).then((n) => { fenced = true; return n; });
      await new Promise((r) => setTimeout(r, 300));
      assert.equal(fenced, false);
      await agent.query("COMMIT");
      assert.equal(await pending, 2);
      assert.equal((await setup.query(`SELECT status FROM data.runs WHERE run_id=$1`, [s3.ids.live.runId])).rows[0].status, "stopping");
    } finally { await agent.end().catch(() => {}); }

    // 4. Exact run stop fences only its Run; Channel stop takes the rest; self-stop succeeds inside same tx holding FOR SHARE.
    const id4 = `exact-${randomUUID().slice(0, 8)}`;
    const s4 = await seedStopFence(setup, id4);
    const fence4 = (scope, msg) => db.transaction({}, (tx) => fenceChannelRunsForStop(tx, { spaceId: s4.space, channelId: s4.channel, actorUserId: `human-${id4}`, sourceMessageId: msg, at, scope }));
    const status4 = async () => Object.fromEntries((await setup.query(`SELECT run_id,status FROM data.runs WHERE run_id=ANY($1::text[])`, [Object.values(s4.ids).map((v) => v.runId)])).rows.map((r) => [r.run_id, r.status]));
    assert.equal(await fence4({ kind: "run", runId: s4.ids.elsewhere.runId }, `mo-${id4}`), 0);
    assert.equal(await fence4({ kind: "run", runId: s4.ids.live.runId }, `me-${id4}`), 1);
    let cur = await status4();
    assert.deepEqual([cur[s4.ids.live.runId], cur[s4.ids.spawning.runId], cur[s4.ids.elsewhere.runId]], ["stopping", "starting", "running"]);
    assert.equal(await fence4({ kind: "channel" }, `ma-${id4}`), 1);
    cur = await status4();
    assert.deepEqual([cur[s4.ids.spawning.runId], cur[s4.ids.elsewhere.runId]], ["stopping", "running"]);

    const id5 = `self-${randomUUID().slice(0, 8)}`;
    const s5 = await seedStopFence(setup, id5);
    assert.equal(await db.transaction({}, async (tx) => {
      await tx.query({ name: "proof", text: `SELECT r.status FROM data.runs r WHERE r.run_id=$1 FOR SHARE OF r`, values: [s5.ids.live.runId], maxRows: 1 });
      return fenceChannelRunsForStop(tx, { spaceId: s5.space, channelId: s5.channel, actorUserId: `human-${id5}`, sourceMessageId: `ms-${id5}`, at, scope: { kind: "channel" } });
    }), 2);
    assert.equal((await setup.query(`SELECT status FROM data.runs WHERE run_id=$1`, [s5.ids.live.runId])).rows[0].status, "stopping");
  } finally {
    await setup.end();
  }
});
