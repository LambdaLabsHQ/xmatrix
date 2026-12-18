import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createAuthorityDatabase } from "../dist/client.js";
import { accessibleTree, PostgresPageRepository } from "../dist/page-control.js";
import { readBundlePagesInTx } from "../dist/page-bundle-batch-read.js";
import { assemblePageHeadBodies, readBlockPageTitlesAtRevisions } from "../dist/page-block-storage.js";
import { boundedPostgresTransaction, integration, isolatedPostgres } from "./postgres-database.fixture.mjs";

async function seedPageSpace(client, spaceId, userId) {
  await client.query(
    `INSERT INTO control.postgres_shards VALUES ('shard-0','active','shard-0',now(),now()) ON CONFLICT DO NOTHING`,
  );
  await client.query(
    `INSERT INTO control.space_placement (space_id,shard_id,placement_epoch,state,plan_class,created_at,updated_at)
     VALUES ($1,'shard-0',1,'active','standard',now(),now())`,
    [spaceId],
  );
  await client.query(
    `INSERT INTO data.spaces (space_id,owner_user_id,name,search_rank_sequence,version,metadata_json,created_at,updated_at)
     VALUES ($1,$2,'Phase3b',$1,1,'{}',now(),now())`,
    [spaceId, userId],
  );
  await client.query(
    `INSERT INTO data.space_members (space_id,user_id,role,display_name,email,version,created_at,updated_at)
     VALUES ($1,$2,'owner','Ada','ada@example.com',1,now(),now())`,
    [spaceId, userId],
  );
}

integration("Phase 3b PostgreSQL page block storage: create, diff edit, unmirrored reads, upgrade, rollback, purge, remove", async (t) => {
  const suffix = randomUUID().slice(0, 8);
  const pg = await isolatedPostgres("page_blocks_3b");
  t.after(() => pg.close());
  const db = createAuthorityDatabase({ shardId: "shard-0", connectionString: pg.url.toString() });

  const spaceId = `space-p3b-${suffix}`;
  const userId = `user-p3b-${suffix}`;
  const principal = { kind: "user", id: userId, label: "Ada" };
  await seedPageSpace(pg.client, spaceId, userId);

  // 1. Create a new page with block storage ON and revision body mirror OFF so
  //    every read path is proven directly from block tables.
  const unmirroredRepo = new PostgresPageRepository(db, {
    creditsWaivedSpaceId: spaceId,
    isBlockStorageEnabled: (sid) => sid === spaceId,
    mirrorPageRevisions: false,
  });

  const bodyR1 = [
    "# Unified Architecture",
    "Initial overview paragraph with SECRET_TOKEN_123.",
    "| Component | Mode |\n| --- | --- |\n| Pages | blocks |",
    "```norn 1 lib\nexport const greet = (x: string) => x\n```",
  ].join("\n\n") + "\n";

  const created = await unmirroredRepo.create({
    requestId: "p3b-create",
    spaceId,
    principal,
    body: bodyR1,
  });
  const pageId = created.page.pageId;
  assert.equal(created.page.title, "Unified Architecture");

  const pageRow1 = (await pg.client.query(
    `SELECT storage_mode FROM data.pages WHERE space_id=$1 AND page_id=$2`,
    [spaceId, pageId],
  )).rows[0];
  assert.equal(pageRow1.storage_mode, "blocks");

  const revRow1 = (await pg.client.query(
    `SELECT body FROM data.page_revisions WHERE space_id=$1 AND page_id=$2 AND revision=1`,
    [spaceId, pageId],
  )).rows[0];
  assert.equal(revRow1.body, "", "mirrorPageRevisions=false leaves page_revisions.body empty");

  const initialBlocks = (await pg.client.query(
    `SELECT cb.block_id, m.container_kind, m.block_kind, m.entity_version
     FROM data.container_blocks cb
     JOIN data.messages m ON m.space_id=cb.space_id AND m.message_id=cb.block_id
     WHERE cb.space_id=$1 AND cb.container_id=$2 AND cb.removed_at IS NULL
     ORDER BY cb.position COLLATE "C" ASC`,
    [spaceId, pageId],
  )).rows;
  assert.equal(initialBlocks.length, 4);
  assert.deepEqual(initialBlocks.map((r) => r.container_kind), ["page", "page", "page", "page"]);
  assert.deepEqual(initialBlocks.map((r) => r.block_kind), ["heading", "prose", "prose", "program"]);

  // Verify transparent reads (read, tree, search, libraryPages, publicRead, gitView) with mirror OFF.
  const readR1 = await unmirroredRepo.read({ requestId: "p3b-read-1", spaceId, pageId, principal });
  assert.equal(readR1.page.body, bodyR1);
  assert.equal(readR1.page.title, "Unified Architecture");

  const searchHit = await unmirroredRepo.search({ requestId: "p3b-search", spaceId, principal, query: "SECRET_TOKEN_123" });
  assert.equal(searchHit.results.length, 1);
  assert.equal(searchHit.results[0].pageId, pageId);

  const libs = await unmirroredRepo.libraryPages({ requestId: "p3b-libs", spaceId, principal });
  assert.equal(libs.pages.length, 1);
  assert.equal(libs.pages[0].body, bodyR1);

  await unmirroredRepo.publish({ requestId: "p3b-pub", spaceId, pageId, principal, published: true });
  const pubRead = await unmirroredRepo.publicRead({ requestId: "p3b-pub-read", spaceId, pageId });
  assert.equal(pubRead.page.body, bodyR1);
  assert.equal(pubRead.page.title, "Unified Architecture");

  // 2. Edit only paragraph 2 -> untouched blocks keep identical block_id and entity_version=1.
  const bodyR2 = [
    "# Unified Architecture",
    "Edited overview paragraph with SECRET_TOKEN_123.",
    "| Component | Mode |\n| --- | --- |\n| Pages | blocks |",
    "```norn 1 lib\nexport const greet = (x: string) => x\n```",
  ].join("\n\n") + "\n";

  const commitR2 = await unmirroredRepo.edit({
    requestId: "p3b-edit-2",
    spaceId,
    pageId,
    principal,
    baseRevision: 1,
    body: bodyR2,
  });
  assert.equal(commitR2.revision.revision, 2);

  // A channel open can select r1 in its page tree, then read bodies after r2 commits.
  // Pin both the document path and the explicit-revision path to the selected snapshot.
  const bundle = (headRevision, asDocument) => readBundlePagesInTx({
    tx: boundedPostgresTransaction(pg.client), spaceId,
    treeById: new Map([[pageId, { page_id: pageId, storage_mode: "blocks", head_revision: headRevision }]]),
    documentPageIds: asDocument ? [pageId] : [], summaryPageIds: [],
    revisions: [{ pageId, revision: headRevision }], maxRevisions: 1,
    alwaysPrevRevisionPageIds: new Set(),
    summaryOf: row => ({ pageId: row.page_id, headRevision: row.head_revision }),
    revisionInfoOf: rev => ({ revision: Number(rev.revision) }),
  });
  for (const [revision, body] of [[1, bodyR1], [2, bodyR2]]) {
    const { pageDocuments, pageRevisions } = await bundle(revision, true);
    assert.equal(pageDocuments[pageId].headRevision, revision);
    assert.equal(pageDocuments[pageId].revisionInfo.revision, revision);
    assert.equal(pageDocuments[pageId].body, body);
    assert.deepEqual(pageRevisions, {});
    const explicit = await bundle(revision, false);
    assert.equal(explicit.pageRevisions[`${pageId}:${revision}`].body, body);
  }

  const blocksAfterR2 = (await pg.client.query(
    `SELECT cb.block_id, m.entity_version
     FROM data.container_blocks cb
     JOIN data.messages m ON m.space_id=cb.space_id AND m.message_id=cb.block_id
     WHERE cb.space_id=$1 AND cb.container_id=$2 AND cb.removed_at IS NULL
     ORDER BY cb.position COLLATE "C" ASC`,
    [spaceId, pageId],
  )).rows;
  assert.deepEqual(
    blocksAfterR2.map((r) => r.block_id),
    initialBlocks.map((r) => r.block_id),
    "editing one paragraph must preserve all block IDs",
  );
  assert.deepEqual(
    blocksAfterR2.map((r) => Number(r.entity_version)),
    [1, 2, 1, 1],
    "untouched blocks must stay at entity_version 1",
  );

  // Historical read r1 & head read r2 & Git view & restore r1 as r3.
  assert.equal((await unmirroredRepo.read({ requestId: "p3b-read-r1", spaceId, pageId, principal, revision: 1 })).page.body, bodyR1);
  assert.equal((await unmirroredRepo.read({ requestId: "p3b-read-r2", spaceId, pageId, principal, revision: 2 })).page.body, bodyR2);
  const git = await unmirroredRepo.gitView({ requestId: "p3b-git", spaceId, principal });
  assert.deepEqual(git.revisions.map((r) => r.body), [bodyR1, bodyR2]);

  const restored = await unmirroredRepo.promote({
    requestId: "p3b-restore",
    spaceId,
    pageId,
    principal,
    revision: 1,
    baseRevision: 2,
  });
  assert.equal(restored.revision.revision, 3);
  assert.equal((await unmirroredRepo.read({ requestId: "p3b-read-r3", spaceId, pageId, principal })).page.body, bodyR1);

  // Purge redacts across block_revisions even with mirror OFF.
  const purged = await unmirroredRepo.purge({
    requestId: "p3b-purge",
    spaceId,
    pageId,
    principal,
    needle: "SECRET_TOKEN_123",
    replacement: "[REDACTED]",
  });
  assert.ok(purged.redactedRevisions >= 1);
  const afterPurge = await unmirroredRepo.read({ requestId: "p3b-read-purge", spaceId, pageId, principal });
  assert.equal(afterPurge.page.body.includes("SECRET_TOKEN_123"), false);
  assert.equal(afterPurge.page.body.includes("[REDACTED]"), true);

  // Remove cleans up all page block rows.
  await unmirroredRepo.remove({ requestId: "p3b-rm", spaceId, pageId, principal });
  const leftoverBlocks = (await pg.client.query(
    `SELECT 1 FROM data.container_blocks WHERE space_id=$1 AND container_id=$2`,
    [spaceId, pageId],
  )).rows;
  assert.equal(leftoverBlocks.length, 0);
  const leftoverMsgs = (await pg.client.query(
    `SELECT 1 FROM data.messages WHERE space_id=$1 AND channel_id=$2 AND container_kind='page'`,
    [spaceId, pageId],
  )).rows;
  assert.equal(leftoverMsgs.length, 0);

  // 3. Legacy page created while flag OFF -> upgrades atomically on first edit
  //    when flag ON (with default mirror ON) -> rolls back cleanly when flag OFF.
  const legacyRepo = new PostgresPageRepository(db, {
    creditsWaivedSpaceId: spaceId,
    isBlockStorageEnabled: () => false,
  });
  const legacyR1 = "# Legacy Doc\n\nOriginal paragraph.\n";
  const legacyR2 = "# Legacy Doc\n\nSecond legacy revision.\n";
  const legacyCreated = await legacyRepo.create({ requestId: "leg-create", spaceId, principal, body: legacyR1 });
  const legacyPageId = legacyCreated.page.pageId;
  await legacyRepo.edit({ requestId: "leg-edit2", spaceId, pageId: legacyPageId, principal, baseRevision: 1, body: legacyR2 });

  const beforeUpgrade = (await pg.client.query(
    `SELECT storage_mode FROM data.pages WHERE space_id=$1 AND page_id=$2`,
    [spaceId, legacyPageId],
  )).rows[0];
  assert.equal(beforeUpgrade.storage_mode, "legacy");

  const mirroredBlocksRepo = new PostgresPageRepository(db, {
    creditsWaivedSpaceId: spaceId,
    isBlockStorageEnabled: (sid) => sid === spaceId,
    mirrorPageRevisions: true,
  });
  const upgradedR3 = "# Legacy Doc\n\nUpgraded to unified blocks.\n";
  await mirroredBlocksRepo.edit({
    requestId: "leg-upgrade",
    spaceId,
    pageId: legacyPageId,
    principal,
    baseRevision: 2,
    body: upgradedR3,
  });
  const afterUpgrade = (await pg.client.query(
    `SELECT storage_mode FROM data.pages WHERE space_id=$1 AND page_id=$2`,
    [spaceId, legacyPageId],
  )).rows[0];
  assert.equal(afterUpgrade.storage_mode, "blocks");
  assert.equal((await mirroredBlocksRepo.read({ requestId: "leg-r1", spaceId, pageId: legacyPageId, principal, revision: 1 })).page.body, legacyR1);
  assert.equal((await mirroredBlocksRepo.read({ requestId: "leg-r2", spaceId, pageId: legacyPageId, principal, revision: 2 })).page.body, legacyR2);
  assert.equal((await mirroredBlocksRepo.read({ requestId: "leg-r3", spaceId, pageId: legacyPageId, principal, revision: 3 })).page.body, upgradedR3);

  // Kill-switch rollback: editing with flag OFF returns storage_mode to legacy seamlessly.
  const rolledBackR4 = "# Legacy Doc\n\nRolled back to legacy revisions.\n";
  await legacyRepo.edit({
    requestId: "leg-rollback",
    spaceId,
    pageId: legacyPageId,
    principal,
    baseRevision: 3,
    body: rolledBackR4,
  });
  const afterRollback = (await pg.client.query(
    `SELECT storage_mode FROM data.pages WHERE space_id=$1 AND page_id=$2`,
    [spaceId, legacyPageId],
  )).rows[0];
  assert.equal(afterRollback.storage_mode, "legacy");
  assert.equal((await legacyRepo.read({ requestId: "leg-r4", spaceId, pageId: legacyPageId, principal })).page.body, rolledBackR4);

  // 4. Failed block verification on edit/upgrade triggers fallback callback,
  //    stays in `storage_mode = 'legacy'`, and NEVER blocks the user's save.
  const fallbacks = [];
  const fallbackRepo = new PostgresPageRepository(db, {
    creditsWaivedSpaceId: spaceId,
    isBlockStorageEnabled: (sid) => sid === spaceId,
    onBlockUpgradeFallback: (event) => fallbacks.push(event),
  });
  const tooManyBlocksBody = `# Huge\n\n${Array.from({ length: 2_005 }, (_, i) => `p${i}`).join("\n\n")}\n`;
  const saved = await fallbackRepo.edit({
    requestId: "leg-fallback",
    spaceId,
    pageId: legacyPageId,
    principal,
    baseRevision: 4,
    body: tooManyBlocksBody,
  });
  assert.equal(saved.revision.revision, 5);
  assert.equal(fallbacks.length, 1);
  assert.match(fallbacks[0].reason, /page_block_count_exceeds_2000/u);
  const afterFallback = (await pg.client.query(
    `SELECT storage_mode FROM data.pages WHERE space_id=$1 AND page_id=$2`,
    [spaceId, legacyPageId],
  )).rows[0];
  assert.equal(afterFallback.storage_mode, "legacy");
  assert.equal((await fallbackRepo.read({ requestId: "leg-r5", spaceId, pageId: legacyPageId, principal })).page.body, tooManyBlocksBody);

  // The largest accepted block page must survive creation and a mixed-size batch read.
  const largeBody = ["# Large", ...Array.from({ length: 1_999 }, (_, i) => `line ${i}`)].join("\n\n") + "\n";
  const large = await unmirroredRepo.create({ requestId: "large", spaceId, principal, body: largeBody });
  const smallBody = "# Small\n\nLast paragraph.\n";
  const small = await unmirroredRepo.create({ requestId: "small", spaceId, principal, body: smallBody });
  const ids = [large.page.pageId, small.page.pageId];
  const tx = boundedPostgresTransaction(pg.client);
  const titles = await readBlockPageTitlesAtRevisions(tx, spaceId,
    ids.map(page_id => ({ page_id, head_revision: 1 })));
  assert.deepEqual(ids.map(id => titles.get(id)), ["Large", "Small"]);
  const bodies = await assemblePageHeadBodies(tx, spaceId, ids);
  assert.deepEqual(ids.map(id => bodies.get(id)), [largeBody, smallBody]);
});

integration("mirrored block pages skip redundant batch block assembly while unmirrored block pages still assemble", async (t) => {
  const suffix = randomUUID().slice(0, 8);
  const pg = await isolatedPostgres("page_blocks_mirror_skip");
  t.after(() => pg.close());

  const observed = [];
  const db = createAuthorityDatabase({
    shardId: "shard-0",
    connectionString: pg.url.toString(),
    observer: (event) => { observed.push({ queryName: event.queryName, rowCount: event.rowCount }); },
  });

  const spaceId = `space-p3b-skip-${suffix}`;
  const userId = `user-p3b-skip-${suffix}`;
  const channelId = `chan-p3b-skip-${suffix}`;
  const principal = { kind: "user", id: userId, label: "Ada" };
  await seedPageSpace(pg.client, spaceId, userId);
  await pg.client.query(
    `INSERT INTO data.channels (channel_id,space_id,name,name_key,mode,search_rank_sequence,version,metadata_json,created_at,updated_at)
     VALUES ($1,$2,'general','general','open',$1,1,'{}'::jsonb,now(),now())`,
    [channelId, spaceId],
  );
  await pg.client.query(
    `INSERT INTO control.channel_space_routes (channel_id,space_id,shard_id,placement_epoch,entity_version,state,updated_at)
     VALUES ($1,$2,'shard-0',1,1,'active',now())`,
    [channelId, spaceId],
  );

  const mirroredRepo = new PostgresPageRepository(db, {
    creditsWaivedSpaceId: spaceId,
    isBlockStorageEnabled: (sid) => sid === spaceId,
    mirrorPageRevisions: true,
  });
  const unmirroredRepo = new PostgresPageRepository(db, {
    creditsWaivedSpaceId: spaceId,
    isBlockStorageEnabled: (sid) => sid === spaceId,
    mirrorPageRevisions: false,
  });

  // Create three mirrored block pages:
  // 1) matches norn+lib and search token
  // 2) non-matching prose page (previously re-assembled on every libraryPages/search call)
  // 3) headingless mirrored page (title IS NULL; previously re-assembled on every accessibleTree/readerTree call)
  const libBody = "# Mirrored Lib\n\nContains NEEDLE_MIRRORED.\n\n```norn 1 lib\npub let one = 1\n```\n";
  const plainBody = "# Plain Mirrored Doc\n\nRegular notes paragraph one.\n\nRegular notes paragraph two.\n";
  const headinglessBody = "Mirrored body without a markdown heading.\n\nSecond paragraph.\n";

  const libPage = await mirroredRepo.create({
    requestId: "ms-create-lib", spaceId, principal, body: libBody, conversationId: channelId,
  });
  const plainPage = await mirroredRepo.create({
    requestId: "ms-create-plain", spaceId, principal, body: plainBody, conversationId: channelId,
  });
  await mirroredRepo.link({
    requestId: "ms-link-lib", spaceId, pageId: libPage.page.pageId, conversationId: channelId, source: "manual", principal,
  });
  await mirroredRepo.link({
    requestId: "ms-link-plain", spaceId, pageId: plainPage.page.pageId, conversationId: channelId, source: "manual", principal,
  });
  const headinglessPage = await mirroredRepo.create({
    requestId: "ms-create-headless", spaceId, principal, body: headinglessBody,
  });
  await mirroredRepo.publish({
    requestId: "ms-pub-headless", spaceId, pageId: headinglessPage.page.pageId, principal, published: true,
  });

  // Verify every read path executes ZERO batch/head block assembly queries when all block pages are mirrored.
  observed.length = 0;

  const tree = await mirroredRepo.tree({ requestId: "ms-tree", spaceId, principal });
  assert.equal(tree.pages.length, 3);
  assert.equal(tree.pages.find((p) => p.pageId === libPage.page.pageId)?.title, "Mirrored Lib");
  assert.equal(tree.pages.find((p) => p.pageId === headinglessPage.page.pageId)?.title, "Untitled");

  const libs = await mirroredRepo.libraryPages({ requestId: "ms-libs", spaceId, principal });
  assert.deepEqual(libs.pages.map((p) => p.pageId), [libPage.page.pageId]);

  const facts = await mirroredRepo.factPages({ requestId: "ms-facts", spaceId, principal });
  assert.deepEqual(facts.pages, []);

  const search = await mirroredRepo.search({
    requestId: "ms-search", spaceId, principal, query: "NEEDLE_MIRRORED",
  });
  assert.deepEqual(search.results.map((r) => r.pageId), [libPage.page.pageId]);

  const convPages = await mirroredRepo.conversationPages({
    requestId: "ms-conv-pages", conversationId: channelId, principal,
  });
  assert.equal(convPages.pages.length, 2);
  assert.equal(convPages.pages.find((p) => p.pageId === plainPage.page.pageId)?.body, plainBody);

  const pubRead = await mirroredRepo.publicRead({
    requestId: "ms-pub-read", spaceId, pageId: headinglessPage.page.pageId,
  });
  assert.equal(pubRead.page.body, headinglessBody);
  assert.equal(pubRead.page.title, "Untitled");

  const dream = await mirroredRepo.dreamSnapshot({ requestId: "ms-dream", spaceId, principal });
  assert.equal(dream.pages.length, 3);
  assert.equal(dream.pages.find((p) => p.pageId === plainPage.page.pageId)?.charLength, plainBody.length);

  const batchReadsWhileMirrored = observed.filter((e) => e.queryName === "page_blocks_active_batch_read_v3");
  const singleBlockReadsWhileMirrored = observed.filter((e) => e.queryName === "page_blocks_active_read_v2");
  assert.equal(
    batchReadsWhileMirrored.length,
    0,
    `mirrored block pages must not trigger page_blocks_active_batch_read_v3 (saw ${batchReadsWhileMirrored.length})`,
  );
  assert.equal(
    singleBlockReadsWhileMirrored.length,
    0,
    `mirrored publicRead must not trigger page_blocks_active_read_v2 (saw ${singleBlockReadsWhileMirrored.length})`,
  );

  // Now add one genuinely unmirrored block page (2 blocks) and prove only that page is assembled.
  const unmirroredBody = "# Unmirrored Lib\n\nContains NEEDLE_UNMIRRORED.\n\n```norn 1 lib\npub let two = 2\n```\n";
  const unmirroredPage = await unmirroredRepo.create({
    requestId: "ms-create-unmirrored", spaceId, principal, body: unmirroredBody, conversationId: channelId,
  });
  await unmirroredRepo.link({
    requestId: "ms-link-unmirrored", spaceId, pageId: unmirroredPage.page.pageId, conversationId: channelId, source: "manual", principal,
  });
  await unmirroredRepo.publish({
    requestId: "ms-pub-unmirrored", spaceId, pageId: unmirroredPage.page.pageId, principal, published: true,
  });

  observed.length = 0;
  const mixedLibs = await mirroredRepo.libraryPages({ requestId: "ms-mixed-libs", spaceId, principal });
  assert.deepEqual(
    mixedLibs.pages.map((p) => p.pageId).sort(),
    [libPage.page.pageId, unmirroredPage.page.pageId].sort(),
  );
  // Only the single unmirrored page (3 blocks) should be assembled, never the mirrored pages.
  const batchReadsMixed = observed.filter((e) => e.queryName === "page_blocks_active_batch_read_v3");
  assert.ok(batchReadsMixed.length >= 1, "unmirrored page must still assemble from blocks");
  for (const call of batchReadsMixed) {
    assert.equal(call.rowCount, 1, "batch read must include only the unmirrored page");
  }

  const mixedSearch = await mirroredRepo.search({
    requestId: "ms-mixed-search", spaceId, principal, query: "NEEDLE_UNMIRRORED",
  });
  assert.deepEqual(mixedSearch.results.map((r) => r.pageId), [unmirroredPage.page.pageId]);

  const mixedConv = await mirroredRepo.conversationPages({
    requestId: "ms-mixed-conv", conversationId: channelId, principal,
  });
  assert.equal(mixedConv.pages.find((p) => p.pageId === unmirroredPage.page.pageId)?.body, unmirroredBody);

  const mixedPub = await mirroredRepo.publicRead({
    requestId: "ms-mixed-pub", spaceId, pageId: unmirroredPage.page.pageId,
  });
  assert.equal(mixedPub.page.body, unmirroredBody);
  assert.equal(mixedPub.page.title, "Unmirrored Lib");

  const mixedDream = await mirroredRepo.dreamSnapshot({ requestId: "ms-mixed-dream", spaceId, principal });
  assert.equal(
    mixedDream.pages.find((p) => p.pageId === unmirroredPage.page.pageId)?.charLength,
    unmirroredBody.length,
  );

  // The page tree and its unmirrored title can be read in different snapshots.
  const pageId = unmirroredPage.page.pageId;
  const tx = boundedPostgresTransaction(pg.client);
  let renamed = false;
  const treeAtRename = await accessibleTree({
    async query(statement) {
      const rows = await tx.query(statement);
      if (!renamed) {
        renamed = true;
        await unmirroredRepo.edit({ requestId: "ms-rename", spaceId, principal, pageId,
          baseRevision: 1, body: "Intro.\n\n```text\n# Not the title\n```\n\n# Renamed\n" });
      }
      return rows;
    },
  }, spaceId, { role: "owner", userId }, [pageId], [pageId]);
  assert.equal(Number(treeAtRename[0].head_revision), 1);
  assert.equal(treeAtRename[0].title, "Unmirrored Lib");
  const fresh = await accessibleTree(tx, spaceId, { role: "owner", userId }, [pageId], [pageId]);
  assert.equal(Number(fresh[0].head_revision), 2);
  assert.equal(fresh[0].title, "Renamed");
});
