import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { allocateBalancedPagePositions, reassemblePageMarkdownFromBlocks } from "@xmatrix/protocol";
import { createAuthorityDatabase } from "../dist/client.js";
import { queryBundlePagesEnvelopeInTx } from "../dist/page-block-storage.js";
import { readBundlePagesInTx } from "../dist/page-bundle-batch-read.js";
import { PostgresPageRepository } from "../dist/page-control.js";
import { boundedPostgresTransaction, integration, isolatedPostgres } from "./postgres-database.fixture.mjs";
import { checkReadBudget } from "./postgres-read-cost.fixture.mjs";

async function registerSharedBlocksFixture(client, spaceId, ownerId) {
  await client.query(
    `WITH shard AS (
       INSERT INTO control.postgres_shards (shard_id, state, capacity_class, created_at, updated_at)
       VALUES ('shard-0', 'active', 'shard-0', now(), now())
       ON CONFLICT DO NOTHING
     ),
     placed AS (
       INSERT INTO control.space_placement (space_id, shard_id, placement_epoch, state, plan_class, created_at, updated_at)
       VALUES ($1, 'shard-0', 1, 'active', 'standard', now(), now())
     ),
     sp AS (
       INSERT INTO data.spaces (space_id, owner_user_id, name, search_rank_sequence, version, metadata_json, created_at, updated_at)
       VALUES ($1, $2, 'BundleSharedBlocks', $1, 1, '{}'::jsonb, now(), now())
     )
     INSERT INTO data.space_members (space_id, user_id, role, display_name, email, version, created_at, updated_at)
     VALUES ($1, $2, 'owner', 'Ada', 'ada@example.com', 1, now(), now())`,
    [spaceId, ownerId],
  );
}

integration("page_bundle_pages_batch_read_v1 shares deduplicated block bodies across 16 revisions and reads 16x2000 active blocks without truncation", async (t) => {
  const suffix = randomUUID().slice(0, 8);
  const pg = await isolatedPostgres("bundle_shared_blocks");
  t.after(() => pg.close());
  const db = createAuthorityDatabase({ shardId: "shard-0", connectionString: pg.url.toString() });

  const spaceId = `sp-shared-${suffix}`;
  const userId = `u-shared-${suffix}`;
  const principal = { kind: "user", id: userId, label: "Ada" };
  await registerSharedBlocksFixture(pg.client, spaceId, userId);

  const repo = new PostgresPageRepository(db, {
    creditsWaivedSpaceId: spaceId,
    isBlockStorageEnabled: (sid) => sid === spaceId,
    mirrorPageRevisions: false,
  });

  // 1. 161-block (~16 KiB) page edited 15 times on its first body block -> 16 revisions total.
  const staticBlocks = Array.from(
    { length: 159 },
    (_, i) => `Section paragraph ${String(i + 2).padStart(3, "0")} ${"x".repeat(72)}.`,
  );
  const build161Body = (rev) => reassemblePageMarkdownFromBlocks([
    { body: "# Shared Block Benchmark" },
    { body: `Lead status revision ${rev} ${"y".repeat(72)}.` },
    ...staticBlocks.map((body) => ({ body })),
  ]);

  const expectedByRev = new Map();
  expectedByRev.set(1, build161Body(1));
  const created = await repo.create({
    requestId: "sb-create",
    spaceId,
    principal,
    body: expectedByRev.get(1),
  });
  const pageId = created.page.pageId;
  for (let rev = 2; rev <= 16; rev += 1) {
    const nextBody = build161Body(rev);
    expectedByRev.set(rev, nextBody);
    await repo.edit({
      requestId: `sb-edit-${rev}`,
      spaceId,
      pageId,
      principal,
      baseRevision: rev - 1,
      body: nextBody,
    });
  }

  const tx = boundedPostgresTransaction(pg.client);
  const pairs = Array.from({ length: 16 }, (_, idx) => {
    const revision = idx + 1;
    return {
      pageId,
      revision,
      isBlocks: true,
      isHead: revision === 16,
      isExplicit: revision < 16,
      isAlwaysPrev: revision === 15,
    };
  });
  let envelope;
  for (const statsMode of ["stale", "fresh"]) {
    if (statsMode === "fresh") {
      await pg.client.query(
        "ANALYZE data.pages, data.page_revisions, data.container_blocks, data.container_revisions, data.messages, data.block_revisions",
      );
    }
    const checked = await checkReadBudget(
      pg.client,
      {
        queries: ["page_bundle_pages_batch_read_v1"],
        rows: 1,
        receivedBytes: 45_000,
        rowWork: 256 * 16 + 24 * (16 * 161),
        bufferAccesses: 6_000,
      },
      (budgetTx) => queryBundlePagesEnvelopeInTx(budgetTx, { spaceId, pairs }),
    );
    envelope = checked.result;
  }
  assert.ok(envelope);
  // 161 active head blocks + 15 historical versions of block #1 = 176 unique blocks (not 161 * 16 = 2576).
  assert.equal(envelope.blocks_json?.length, 176);
  assert.equal(envelope.block_layouts_json?.length, 16);
  const serializedBytes = Buffer.byteLength(JSON.stringify(envelope), "utf8");
  assert.ok(serializedBytes < 45_000, `expected compact envelope < 45 KiB, got ${serializedBytes} B`);

  const treeById = new Map([[pageId, { page_id: pageId, title: "Shared Block Benchmark", head_revision: 16, storage_mode: "blocks" }]]);
  const readBatch = (documentPageIds, revisions, alwaysPrevRevisionPageIds) => readBundlePagesInTx({
    tx,
    spaceId,
    treeById,
    documentPageIds,
    summaryPageIds: [],
    revisions,
    alwaysPrevRevisionPageIds,
    maxRevisions: 24,
    summaryOf: (row) => ({ pageId: row.page_id, title: row.title ?? "Untitled", headRevision: Number(row.head_revision) }),
    revisionInfoOf: (rev) => ({ revision: Number(rev.revision), kind: rev.kind, authors: [], conversationIds: [], basedOnRevision: null, createdAt: String(rev.created_at) }),
  });

  const assembled = await readBatch(
    [pageId],
    Array.from({ length: 15 }, (_, idx) => ({ pageId, revision: idx + 1 })),
    new Set([pageId]),
  );
  assert.equal(assembled.pageDocuments[pageId]?.body, expectedByRev.get(16));
  for (let rev = 1; rev <= 15; rev += 1) {
    assert.equal(assembled.pageRevisions[`${pageId}:${rev}`]?.body, expectedByRev.get(rev));
  }

  // 2. 16 pages x 2,000 active blocks (32,000 blocks total) must not truncate under a shared 10,000-row limit.
  const positions2000 = allocateBalancedPagePositions(2_000, null, null);
  const nowIso = new Date().toISOString();
  const largePageIds = [];
  const expectedLargeBodies = new Map();
  for (let p = 0; p < 16; p += 1) {
    const pid = `pg-2000-${p}-${suffix}`;
    largePageIds.push(pid);
    await pg.client.query(
      `INSERT INTO data.pages (
         space_id, page_id, parent_page_id, position, access_mode, head_revision,
         agent_suggest_only, storage_mode, version, created_by_user_id, created_at, updated_at
       ) VALUES ($1, $2, NULL, $3, 'open', 1, false, 'blocks', 1, $5, $4::timestamptz, $4::timestamptz)`,
      [spaceId, pid, positions2000[p], nowIso, userId],
    );
    await pg.client.query(
      `INSERT INTO data.page_revisions (
         space_id, page_id, revision, kind, body, based_on_revision,
         authors_json, conversation_ids, created_at
       ) VALUES ($1, $2, 1, 'edit', '', NULL, '[]'::jsonb, '{}'::text[], $3::timestamptz)`,
      [spaceId, pid, nowIso],
    );
    const blockIds = Array.from({ length: 2_000 }, (_, k) => `blk-${p}-${k}-${suffix}`);
    const bodies = Array.from({ length: 2_000 }, (_, k) => (k === 0 ? `# Large Page ${p}` : `P${p}B${k}`));
    const seqs = Array.from({ length: 2_000 }, (_, k) => k + 1);
    const kinds = Array.from({ length: 2_000 }, (_, k) => (k === 0 ? "heading" : "prose"));
    expectedLargeBodies.set(pid, reassemblePageMarkdownFromBlocks(bodies.map((body) => ({ body }))));

    await pg.client.query(
      `INSERT INTO data.messages (
         space_id, channel_id, message_id, timeline_sequence, entity_version,
         author_kind, author_id, message_kind, content_hash, payload_kind, payload_ref,
         body_hash, preview_json, sent_at, created_at, updated_at, search_rank_sequence,
         container_kind, block_kind, home_container_id
       )
       SELECT $1, $2, u.block_id, u.seq, 1,
         'user', $3, 'xmatrix.page.block', 'h', 'hot-inline', 'inline:h',
         'h', '{}'::jsonb, $4::timestamptz, $4::timestamptz, $4::timestamptz, u.block_id,
         'page', u.kind, $2
       FROM unnest($5::text[], $6::bigint[], $7::text[]) AS u(block_id, seq, kind)`,
      [spaceId, pid, userId, nowIso, blockIds, seqs, kinds],
    );
    await pg.client.query(
      `INSERT INTO data.block_revisions (
         space_id, block_id, revision, kind, body, content_hash,
         authors_json, source_container_id, created_at, updated_at
       )
       SELECT $1, u.block_id, 1, 'create', u.body, 'h',
         '[]'::jsonb, $2, $3::timestamptz, $3::timestamptz
       FROM unnest($4::text[], $5::text[]) AS u(block_id, body)`,
      [spaceId, pid, nowIso, blockIds, bodies],
    );
    await pg.client.query(
      `INSERT INTO data.container_blocks (
         space_id, container_id, block_id, container_kind, home_container_id,
         position, parent_block_id, role, local_sequence, heading_slug,
         placed_at, updated_at, removed_at
       )
       SELECT $1, $2, u.block_id, 'page', $2,
         u.pos, NULL, 'body', u.seq, NULL,
         $3::timestamptz, $3::timestamptz, NULL
       FROM unnest($4::text[], $5::text[], $6::bigint[]) AS u(block_id, pos, seq)`,
      [spaceId, pid, nowIso, blockIds, positions2000, seqs],
    );
    treeById.set(pid, { page_id: pid, title: `Large Page ${p}`, head_revision: 1, storage_mode: "blocks" });
  }

  const largeBatch = await readBatch(largePageIds, [], new Set());
  for (const pid of largePageIds) {
    assert.equal(largeBatch.pageDocuments[pid]?.body, expectedLargeBodies.get(pid));
  }
});
