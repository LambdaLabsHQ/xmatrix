import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createAuthorityDatabase } from "../dist/client.js";
import { PostgresPageRepository } from "../dist/page-control.js";
import { integration, isolatedPostgres } from "./postgres-database.fixture.mjs";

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
});
