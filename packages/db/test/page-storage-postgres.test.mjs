import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { describe } from "node:test";
import { allocateBalancedPagePositions, reassemblePageMarkdownFromBlocks } from "@xmatrix/protocol";
import { createAuthorityDatabase, DatabaseCommitUnknownError } from "../dist/index.js";
import { keepBlames, walkBlame } from "../dist/page-blame.js";
import {
  assemblePageHeadBodies,
  queryBundlePagesEnvelopeInTx,
  readActivePageBlocks,
  readBlockPageTitlesAtRevisions,
  seedPageBlocks,
} from "../dist/page-block-storage.js";
import { readBundlePagesInTx } from "../dist/page-bundle-batch-read.js";
import { accessibleTree, PostgresPageRepository } from "../dist/page-control.js";
import { describePageConversations } from "../dist/page-conversations.js";
import { keepSectionChanges, walkSectionChanges } from "../dist/page-section-changes.js";
import { expectErrorCode as code, seedSpaceGraph, withIsolatedDb } from "./pg-seed.fixture.mjs";
import { withPageFixture as withSharedPageFixture } from "./page-fixture.fixture.mjs";
import { boundedPostgresTransaction, connectionString, integration, postgresDatabase as database } from "./postgres-database.fixture.mjs";
import { checkReadBudget } from "./postgres-read-cost.fixture.mjs";
import { recoveringPageRepository } from "./response-fault-postgres.fixture.mjs";

const r = () => crypto.randomUUID();

// ── Page read cost & recovery ─────────────────────────────────────────────────

describe("page storage postgres", { concurrency: 2 }, () => {
integration("page reads keep linear work and bounded response costs across statistics changes", async (t) => {
  await withIsolatedDb("page_read_cost", async ({ client }) => {
    const tables = ["data.container_blocks", "data.messages", "data.block_revisions", "data.container_revisions"];
    const analyze = "ANALYZE " + tables.join(", ");
    const seed = async (spaceId, counts) => {
      const tx = boundedPostgresTransaction(client);
      const out = [];
      for (const count of counts) {
        const pageId = randomUUID(), title = `Example ${out.length}`;
        const bodies = Array.from({ length: count }, (_, i) => (i === 0 ? `# ${title}` : `Paragraph ${i}`));
        await seedPageBlocks(tx, {
          spaceId, pageId, revision: 1, kind: "edit", basedOnRevision: null,
          authors: [{ kind: "user", id: "reader", label: "Reader" }], now: new Date().toISOString(),
          blocks: bodies.map((body, i) => ({ body, contentHash: "a".repeat(64), blockKind: i ? "prose" : "heading", headingSlug: null })),
        });
        out.push({ pageId, title, bodies });
      }
      return out;
    };
    for (const table of tables) await client.query(`ALTER TABLE ${table} SET (autovacuum_enabled=false)`);
    await client.query("SET statement_timeout='10s'");
    await seed(randomUUID(), [2_000]);
    await client.query(analyze);
    const spaceId = randomUUID();
    const pages = await seed(spaceId, [595, 2_000, ...Array(19).fill(32)]);

    for (const statistics of ["stale", "fresh"]) {
      if (statistics === "fresh") await client.query(analyze);
      for (const count of [1, 2, 20, 21]) {
        const batch = pages.slice(0, count);
        const blocks = batch.reduce((n, p) => n + p.bodies.length, 0);
        const ids = batch.map((p) => p.pageId);
        const budget = (query, rows, receivedBytes) => ({
          queries: Array(Math.ceil(count / 20)).fill(query), rows, receivedBytes,
          rowWork: 256 * count + 24 * blocks, bufferAccesses: 128 * count + 20 * blocks,
        });
        const check = async (limits, read) => {
          const { result, cost, wallUs } = await checkReadBudget(client, limits, read);
          t.diagnostic(JSON.stringify({ statistics, count, blocks, query: limits.queries[0], ...cost, wallUs }));
          return result;
        };
        if (count === 1) {
          const actual = await check(budget("page_blocks_active_read_v2", blocks, 512 + 256 * blocks), (tx) => readActivePageBlocks(tx, spaceId, ids[0]));
          assert.deepEqual(actual.map((row) => row.body), batch[0].bodies);
        }
        const bodies = await check(budget("page_blocks_active_batch_read_v3", count, 512 * count + 24 * blocks), (tx) => assemblePageHeadBodies(tx, spaceId, ids));
        const titles = await check(budget("page_block_titles_at_revision_v1", count, 512 * count), (tx) => readBlockPageTitlesAtRevisions(tx, spaceId, ids.map((page_id) => ({ page_id, head_revision: 1 }))));
        for (const p of batch) {
          assert.equal(bodies.get(p.pageId), p.bodies.join("\n\n") + "\n");
          assert.equal(titles.get(p.pageId), p.title);
        }
      }
    }
  }, { authority: false });
});

integration("page.read recovers a lost BEGIN without replaying a commit (XMATRIX-HUB-CX)", async () => {
  let fault;
  const { f, clients, pages, input } = await recoveringPageRepository(() => fault);
  let page;
  const countSql = (pattern) => clients.reduce((n, c) => n + c.queries.filter((s) => pattern.test(s)).length, 0);
  const countTable = (table) => f.client.query(`SELECT count(*)::int AS n FROM data.${table} WHERE space_id=$1 AND page_id=$2`, [f.ids.space, page.pageId]).then((x) => x.rows[0].n);
  try {
    ({ page } = await pages.create({ ...input, body: "Recovered body" }));
    const read = () => pages.read({ ...input, pageId: page.pageId });
    assert.equal((await read()).page.body, "Recovered body");
    assert.deepEqual([await countTable("page_links"), await countTable("page_cursor_trail")], [0, 0]);

    const revisionReadSql = /FROM data\.page_revisions\b[\s\S]*WHERE (?:r\.)?space_id=\$1 AND (?:r\.)?page_id=\$2 AND (?:r\.)?revision=\$3/u;
    for (const matches of [/SELECT role FROM data\.space_members/u, revisionReadSql]) {
      const before = clients.length;
      fault = { matches, remaining: 1, error: new Error("Query read timeout"), checkouts: [] };
      assert.equal((await read()).page.body, "Recovered body");
      assert.equal(fault.checkouts.length, 1);
      assert.equal(fault.checkouts[0].ended, true);
      assert.ok(clients.indexOf(fault.checkouts[0]) < clients.length - 1);
      assert.ok(clients.slice(before).every((e) => e.ended && !e.queries.some((s) => /^(BEGIN|COMMIT)/u.test(s))));
    }
    fault = { matches: revisionReadSql, remaining: 3, error: new Error("Query read timeout"), checkouts: [] };
    await assert.rejects(read(), /Query read timeout/u);
    assert.equal(fault.checkouts.length, 2);
    fault = { matches: revisionReadSql, remaining: 3, error: Object.assign(new Error("statement timeout"), { code: "57014" }), checkouts: [] };
    await assert.rejects(read(), /statement timeout/u);
    assert.equal(fault.checkouts.length, 1);

    const traced = () => pages.read({ ...input, pageId: page.pageId, conversationId: f.ids.channel });
    fault = undefined;
    assert.equal((await traced()).page.pageId, page.pageId);
    assert.deepEqual([await countTable("page_links"), await countTable("page_cursor_trail")], [0, 1]);
    const beforeBegin = countSql(/^BEGIN/u), beforeCommit = countSql(/^COMMIT$/u);
    fault = { matches: /^BEGIN/u, remaining: 1, error: new Error("Query read timeout"), checkouts: [] };
    assert.equal((await traced()).page.body, "Recovered body");
    assert.equal(fault.checkouts.length, 1);
    assert.equal(fault.checkouts[0].ended, true);
    assert.ok(fault.checkouts[0].queries.some((s) => s.startsWith("BEGIN")));
    assert.ok(!fault.checkouts[0].queries.some((s) => s.includes("page_cursor_trail")));
    assert.ok(clients.at(-1).queries.some((s) => s.includes("INSERT INTO data.page_cursor_trail")));
    assert.equal(clients.at(-1).queries.at(-1), "COMMIT");
    assert.deepEqual([countSql(/^BEGIN/u), countSql(/^COMMIT$/u), await countTable("page_cursor_trail")], [beforeBegin + 2, beforeCommit + 1, 2]);

    fault = { matches: /^BEGIN/u, remaining: 3, error: new Error("Query read timeout"), checkouts: [] };
    await assert.rejects(traced(), /Query read timeout/u);
    assert.equal(fault.checkouts.length, 2);
    fault = { matches: /INSERT INTO data\.page_cursor_trail/u, remaining: 3, error: Object.assign(new Error("deadlock detected"), { code: "40P01" }), checkouts: [] };
    await assert.rejects(traced(), /deadlock detected/u);
    assert.deepEqual([fault.checkouts.length, await countTable("page_cursor_trail")], [1, 2]);

    const commits = countSql(/^COMMIT$/u);
    fault = { matches: /^COMMIT$/u, remaining: 1, error: new Error("Query read timeout"), checkouts: [] };
    await assert.rejects(traced(), (e) => e instanceof DatabaseCommitUnknownError);
    assert.deepEqual([fault.checkouts.length, countSql(/^COMMIT$/u), await countTable("page_cursor_trail")], [1, commits + 1, 3]);
  } finally {
    fault = undefined;
    await f.client.query("DELETE FROM data.page_cursor_trail WHERE space_id=$1", [f.ids.space]);
    await f.client.query("DELETE FROM data.page_links WHERE space_id=$1", [f.ids.space]);
    await f.close();
  }
});

// ── Page block storage, mirroring, and shared-blocks batch read ───────────────

integration("Phase 3b PostgreSQL page block storage: create, diff edit, unmirrored reads, upgrade, rollback, purge, remove", async () => {
  await withIsolatedDb("page_blocks_3b", async ({ client, db }) => {
    const suffix = randomUUID().slice(0, 8);
    const spaceId = `space-p3b-${suffix}`, userId = `user-p3b-${suffix}`;
    const principal = { kind: "user", id: userId, label: "Ada" };
    await seedSpaceGraph(client, { spaceId, ownerUserId: userId, spaceName: "Phase3b" });

    const unmirroredRepo = new PostgresPageRepository(db, { creditsWaivedSpaceId: spaceId, isBlockStorageEnabled: (s) => s === spaceId, mirrorPageRevisions: false });
    const bodyR1 = ["# Unified Architecture", "Initial overview paragraph with SECRET_TOKEN_123.", "| Component | Mode |\n| --- | --- |\n| Pages | blocks |", "```norn 1 lib\nexport const greet = (x: string) => x\n```"].join("\n\n") + "\n";
    const created = await unmirroredRepo.create({ requestId: "p3b-create", spaceId, principal, body: bodyR1 });
    const pageId = created.page.pageId;
    assert.equal(created.page.title, "Unified Architecture");
    assert.equal((await client.query(`SELECT storage_mode FROM data.pages WHERE space_id=$1 AND page_id=$2`, [spaceId, pageId])).rows[0].storage_mode, "blocks");
    assert.equal((await client.query(`SELECT body FROM data.page_revisions WHERE space_id=$1 AND page_id=$2 AND revision=1`, [spaceId, pageId])).rows[0].body, "");

    const initialBlocks = (await client.query(
      `SELECT cb.block_id, m.container_kind, m.block_kind, m.entity_version FROM data.container_blocks cb
       JOIN data.messages m ON m.space_id=cb.space_id AND m.message_id=cb.block_id
       WHERE cb.space_id=$1 AND cb.container_id=$2 AND cb.removed_at IS NULL ORDER BY cb.position COLLATE "C" ASC`,
      [spaceId, pageId],
    )).rows;
    assert.deepEqual(initialBlocks.map((x) => x.container_kind), ["page", "page", "page", "page"]);
    assert.deepEqual(initialBlocks.map((x) => x.block_kind), ["heading", "prose", "prose", "program"]);

    assert.equal((await unmirroredRepo.read({ requestId: "p3b-read-1", spaceId, pageId, principal })).page.body, bodyR1);
    assert.equal((await unmirroredRepo.search({ requestId: "p3b-search", spaceId, principal, query: "SECRET_TOKEN_123" })).results[0].pageId, pageId);
    assert.equal((await unmirroredRepo.libraryPages({ requestId: "p3b-libs", spaceId, principal })).pages[0].body, bodyR1);
    await unmirroredRepo.publish({ requestId: "p3b-pub", spaceId, pageId, principal, published: true });
    assert.equal((await unmirroredRepo.publicRead({ requestId: "p3b-pub-read", spaceId, pageId })).page.body, bodyR1);

    const bodyR2 = bodyR1.replace("Initial overview", "Edited overview");
    assert.equal((await unmirroredRepo.edit({ requestId: "p3b-edit-2", spaceId, pageId, principal, baseRevision: 1, body: bodyR2 })).revision.revision, 2);

    const bundle = (headRevision, asDocument) => readBundlePagesInTx({
      tx: boundedPostgresTransaction(client), spaceId,
      treeById: new Map([[pageId, { page_id: pageId, storage_mode: "blocks", head_revision: headRevision }]]),
      documentPageIds: asDocument ? [pageId] : [], summaryPageIds: [], revisions: [{ pageId, revision: headRevision }],
      maxRevisions: 1, alwaysPrevRevisionPageIds: new Set(),
      summaryOf: (row) => ({ pageId: row.page_id, headRevision: row.head_revision }),
      revisionInfoOf: (rev) => ({ revision: Number(rev.revision) }),
    });
    for (const [rev, body] of [[1, bodyR1], [2, bodyR2]]) {
      const { pageDocuments, pageRevisions } = await bundle(rev, true);
      assert.deepEqual([pageDocuments[pageId].headRevision, pageDocuments[pageId].revisionInfo.revision, pageDocuments[pageId].body], [rev, rev, body]);
      assert.deepEqual(pageRevisions, {});
      assert.equal((await bundle(rev, false)).pageRevisions[`${pageId}:${rev}`].body, body);
    }

    const blocksAfterR2 = (await client.query(
      `SELECT cb.block_id, m.entity_version FROM data.container_blocks cb JOIN data.messages m ON m.space_id=cb.space_id AND m.message_id=cb.block_id
       WHERE cb.space_id=$1 AND cb.container_id=$2 AND cb.removed_at IS NULL ORDER BY cb.position COLLATE "C" ASC`,
      [spaceId, pageId],
    )).rows;
    assert.deepEqual(blocksAfterR2.map((x) => x.block_id), initialBlocks.map((x) => x.block_id));
    assert.deepEqual(blocksAfterR2.map((x) => Number(x.entity_version)), [1, 2, 1, 1]);

    assert.equal((await unmirroredRepo.read({ requestId: "p3b-r1", spaceId, pageId, principal, revision: 1 })).page.body, bodyR1);
    assert.equal((await unmirroredRepo.read({ requestId: "p3b-r2", spaceId, pageId, principal, revision: 2 })).page.body, bodyR2);
    assert.deepEqual((await unmirroredRepo.gitView({ requestId: "p3b-git", spaceId, principal })).revisions.map((x) => x.body), [bodyR1, bodyR2]);
    assert.equal((await unmirroredRepo.promote({ requestId: "p3b-restore", spaceId, pageId, principal, revision: 1, baseRevision: 2 })).revision.revision, 3);
    assert.equal((await unmirroredRepo.read({ requestId: "p3b-r3", spaceId, pageId, principal })).page.body, bodyR1);

    assert.ok((await unmirroredRepo.purge({ requestId: "p3b-purge", spaceId, pageId, principal, needle: "SECRET_TOKEN_123", replacement: "[REDACTED]" })).redactedRevisions >= 1);
    const afterPurge = (await unmirroredRepo.read({ requestId: "p3b-read-purge", spaceId, pageId, principal })).page.body;
    assert.equal(afterPurge.includes("SECRET_TOKEN_123"), false);
    assert.equal(afterPurge.includes("[REDACTED]"), true);

    await unmirroredRepo.remove({ requestId: "p3b-rm", spaceId, pageId, principal });
    assert.equal((await client.query(`SELECT 1 FROM data.container_blocks WHERE space_id=$1 AND container_id=$2`, [spaceId, pageId])).rows.length, 0);
    assert.equal((await client.query(`SELECT 1 FROM data.messages WHERE space_id=$1 AND channel_id=$2 AND container_kind='page'`, [spaceId, pageId])).rows.length, 0);

    // Legacy -> blocks upgrade -> rollback -> verification fallback
    const legacyRepo = new PostgresPageRepository(db, { creditsWaivedSpaceId: spaceId, isBlockStorageEnabled: () => false });
    const mirroredRepo = new PostgresPageRepository(db, { creditsWaivedSpaceId: spaceId, isBlockStorageEnabled: (s) => s === spaceId, mirrorPageRevisions: true });
    const legacyR1 = "# Legacy Doc\n\nOriginal paragraph.\n", legacyR2 = "# Legacy Doc\n\nSecond legacy revision.\n";
    const legacyPageId = (await legacyRepo.create({ requestId: "leg-create", spaceId, principal, body: legacyR1 })).page.pageId;
    await legacyRepo.edit({ requestId: "leg-edit2", spaceId, pageId: legacyPageId, principal, baseRevision: 1, body: legacyR2 });
    const modeOf = async (pid) => (await client.query(`SELECT storage_mode FROM data.pages WHERE space_id=$1 AND page_id=$2`, [spaceId, pid])).rows[0].storage_mode;
    assert.equal(await modeOf(legacyPageId), "legacy");

    const upgradedR3 = "# Legacy Doc\n\nUpgraded to unified blocks.\n";
    await mirroredRepo.edit({ requestId: "leg-upgrade", spaceId, pageId: legacyPageId, principal, baseRevision: 2, body: upgradedR3 });
    assert.equal(await modeOf(legacyPageId), "blocks");
    for (const [rev, body] of [[1, legacyR1], [2, legacyR2], [3, upgradedR3]]) {
      assert.equal((await mirroredRepo.read({ requestId: `leg-r${rev}`, spaceId, pageId: legacyPageId, principal, revision: rev })).page.body, body);
    }
    const rolledBackR4 = "# Legacy Doc\n\nRolled back to legacy revisions.\n";
    await legacyRepo.edit({ requestId: "leg-rollback", spaceId, pageId: legacyPageId, principal, baseRevision: 3, body: rolledBackR4 });
    assert.equal(await modeOf(legacyPageId), "legacy");
    assert.equal((await legacyRepo.read({ requestId: "leg-r4", spaceId, pageId: legacyPageId, principal })).page.body, rolledBackR4);

    const fallbacks = [];
    const fallbackRepo = new PostgresPageRepository(db, { creditsWaivedSpaceId: spaceId, isBlockStorageEnabled: (s) => s === spaceId, onBlockUpgradeFallback: (e) => fallbacks.push(e) });
    const tooManyBlocks = `# Huge\n\n${Array.from({ length: 2_005 }, (_, i) => `p${i}`).join("\n\n")}\n`;
    assert.equal((await fallbackRepo.edit({ requestId: "leg-fallback", spaceId, pageId: legacyPageId, principal, baseRevision: 4, body: tooManyBlocks })).revision.revision, 5);
    assert.equal(fallbacks.length, 1);
    assert.match(fallbacks[0].reason, /page_block_count_exceeds_2000/u);
    assert.equal(await modeOf(legacyPageId), "legacy");
    assert.equal((await fallbackRepo.read({ requestId: "leg-r5", spaceId, pageId: legacyPageId, principal })).page.body, tooManyBlocks);

    const largeBody = ["# Large", ...Array.from({ length: 1_999 }, (_, i) => `line ${i}`)].join("\n\n") + "\n";
    const smallBody = "# Small\n\nLast paragraph.\n";
    const large = await unmirroredRepo.create({ requestId: "large", spaceId, principal, body: largeBody });
    const small = await unmirroredRepo.create({ requestId: "small", spaceId, principal, body: smallBody });
    const ids = [large.page.pageId, small.page.pageId];
    const tx = boundedPostgresTransaction(client);
    const titles = await readBlockPageTitlesAtRevisions(tx, spaceId, ids.map((page_id) => ({ page_id, head_revision: 1 })));
    assert.deepEqual(ids.map((id) => titles.get(id)), ["Large", "Small"]);
    const bodies = await assemblePageHeadBodies(tx, spaceId, ids);
    assert.deepEqual(ids.map((id) => bodies.get(id)), [largeBody, smallBody]);
  });
});

integration("mirrored block pages skip redundant batch block assembly while unmirrored block pages still assemble", async () => {
  await withIsolatedDb("page_blocks_mirror_skip", async ({ client, url }) => {
    const suffix = randomUUID().slice(0, 8);
    const observed = [];
    const db = createAuthorityDatabase({ shardId: "shard-0", connectionString: url.toString(), observer: (e) => observed.push({ queryName: e.queryName, rowCount: e.rowCount }) });
    try {
      const spaceId = `space-p3b-skip-${suffix}`, userId = `user-p3b-skip-${suffix}`, channelId = `chan-p3b-skip-${suffix}`;
      const principal = { kind: "user", id: userId, label: "Ada" };
      await seedSpaceGraph(client, { spaceId, ownerUserId: userId, spaceName: "Phase3b", channels: [channelId], channelRoutes: true });

      const mirroredRepo = new PostgresPageRepository(db, { creditsWaivedSpaceId: spaceId, isBlockStorageEnabled: (s) => s === spaceId, mirrorPageRevisions: true });
      const unmirroredRepo = new PostgresPageRepository(db, { creditsWaivedSpaceId: spaceId, isBlockStorageEnabled: (s) => s === spaceId, mirrorPageRevisions: false });
      const libBody = "# Mirrored Lib\n\nContains NEEDLE_MIRRORED.\n\n```norn 1 lib\npub let one = 1\n```\n";
      const plainBody = "# Plain Mirrored Doc\n\nRegular notes paragraph one.\n\nRegular notes paragraph two.\n";
      const headinglessBody = "Mirrored body without a markdown heading.\n\nSecond paragraph.\n";

      const libPage = await mirroredRepo.create({ requestId: "ms-lib", spaceId, principal, body: libBody, conversationId: channelId });
      const plainPage = await mirroredRepo.create({ requestId: "ms-plain", spaceId, principal, body: plainBody, conversationId: channelId });
      for (const pid of [libPage.page.pageId, plainPage.page.pageId]) {
        await mirroredRepo.link({ requestId: `ms-link-${pid}`, spaceId, pageId: pid, conversationId: channelId, source: "manual", principal });
      }
      const headingless = await mirroredRepo.create({ requestId: "ms-headless", spaceId, principal, body: headinglessBody });
      await mirroredRepo.publish({ requestId: "ms-pub", spaceId, pageId: headingless.page.pageId, principal, published: true });

      observed.length = 0;
      const tree = await mirroredRepo.tree({ requestId: "ms-tree", spaceId, principal });
      assert.equal(tree.pages.length, 3);
      assert.equal(tree.pages.find((p) => p.pageId === libPage.page.pageId)?.title, "Mirrored Lib");
      assert.equal(tree.pages.find((p) => p.pageId === headingless.page.pageId)?.title, "Untitled");
      assert.deepEqual((await mirroredRepo.libraryPages({ requestId: "ms-libs", spaceId, principal })).pages.map((p) => p.pageId), [libPage.page.pageId]);
      assert.deepEqual((await mirroredRepo.factPages({ requestId: "ms-facts", spaceId, principal })).pages, []);
      assert.deepEqual((await mirroredRepo.search({ requestId: "ms-search", spaceId, principal, query: "NEEDLE_MIRRORED" })).results.map((x) => x.pageId), [libPage.page.pageId]);
      assert.equal((await mirroredRepo.conversationPages({ requestId: "ms-conv", conversationId: channelId, principal })).pages.find((p) => p.pageId === plainPage.page.pageId)?.body, plainBody);
      assert.deepEqual([(await mirroredRepo.publicRead({ requestId: "ms-pubr", spaceId, pageId: headingless.page.pageId })).page.body, (await mirroredRepo.publicRead({ requestId: "ms-pubr2", spaceId, pageId: headingless.page.pageId })).page.title], [headinglessBody, "Untitled"]);
      assert.equal((await mirroredRepo.dreamSnapshot({ requestId: "ms-dream", spaceId, principal })).pages.find((p) => p.pageId === plainPage.page.pageId)?.charLength, plainBody.length);
      assert.equal(observed.filter((e) => e.queryName === "page_blocks_active_batch_read_v3").length, 0);
      assert.equal(observed.filter((e) => e.queryName === "page_blocks_active_read_v2").length, 0);

      const unmirroredBody = "# Unmirrored Lib\n\nContains NEEDLE_UNMIRRORED.\n\n```norn 1 lib\npub let two = 2\n```\n";
      const unmirroredPage = await unmirroredRepo.create({ requestId: "ms-unm", spaceId, principal, body: unmirroredBody, conversationId: channelId });
      await unmirroredRepo.link({ requestId: "ms-link-u", spaceId, pageId: unmirroredPage.page.pageId, conversationId: channelId, source: "manual", principal });
      await unmirroredRepo.publish({ requestId: "ms-pub-u", spaceId, pageId: unmirroredPage.page.pageId, principal, published: true });

      observed.length = 0;
      assert.deepEqual((await mirroredRepo.libraryPages({ requestId: "ms-mlibs", spaceId, principal })).pages.map((p) => p.pageId).sort(), [libPage.page.pageId, unmirroredPage.page.pageId].sort());
      const batchCalls = observed.filter((e) => e.queryName === "page_blocks_active_batch_read_v3");
      assert.ok(batchCalls.length >= 1 && batchCalls.every((c) => c.rowCount === 1));
      assert.deepEqual((await mirroredRepo.search({ requestId: "ms-ms", spaceId, principal, query: "NEEDLE_UNMIRRORED" })).results.map((x) => x.pageId), [unmirroredPage.page.pageId]);
      assert.equal((await mirroredRepo.conversationPages({ requestId: "ms-mc", conversationId: channelId, principal })).pages.find((p) => p.pageId === unmirroredPage.page.pageId)?.body, unmirroredBody);
      assert.equal((await mirroredRepo.publicRead({ requestId: "ms-mp", spaceId, pageId: unmirroredPage.page.pageId })).page.title, "Unmirrored Lib");
      assert.equal((await mirroredRepo.dreamSnapshot({ requestId: "ms-md", spaceId, principal })).pages.find((p) => p.pageId === unmirroredPage.page.pageId)?.charLength, unmirroredBody.length);

      const pageId = unmirroredPage.page.pageId;
      const tx = boundedPostgresTransaction(client);
      let renamed = false;
      const treeAtRename = await accessibleTree({
        async query(stmt) {
          const rows = await tx.query(stmt);
          if (!renamed) {
            renamed = true;
            await unmirroredRepo.edit({ requestId: "ms-rename", spaceId, principal, pageId, baseRevision: 1, body: "Intro.\n\n```text\n# Not the title\n```\n\n# Renamed\n" });
          }
          return rows;
        },
      }, spaceId, { role: "owner", userId }, [pageId], [pageId]);
      assert.deepEqual([Number(treeAtRename[0].head_revision), treeAtRename[0].title], [1, "Unmirrored Lib"]);
      const fresh = await accessibleTree(tx, spaceId, { role: "owner", userId }, [pageId], [pageId]);
      assert.deepEqual([Number(fresh[0].head_revision), fresh[0].title], [2, "Renamed"]);
    } finally {
      await db.close?.();
    }
  }, { authority: false });
});

integration("page_bundle_pages_batch_read_v2 deduplicates block bodies across 16 revisions and reads 16x2000 active blocks", async (t) => {
  await withIsolatedDb("bundle_shared_blocks", async ({ client, db }) => {
    const suffix = randomUUID().slice(0, 8);
    const spaceId = `sp-shared-${suffix}`, userId = `u-shared-${suffix}`;
    const principal = { kind: "user", id: userId, label: "Ada" };
    await seedSpaceGraph(client, { spaceId, ownerUserId: userId, spaceName: "BundleSharedBlocks" });

    const repo = new PostgresPageRepository(db, { creditsWaivedSpaceId: spaceId, isBlockStorageEnabled: (s) => s === spaceId, mirrorPageRevisions: false });
    const staticBlocks = Array.from({ length: 159 }, (_, i) => `Section paragraph ${String(i + 2).padStart(3, "0")} ${"x".repeat(72)}.`);
    const build161 = (rev) => reassemblePageMarkdownFromBlocks([{ body: "# Shared Block Benchmark" }, { body: `Lead status revision ${rev} ${"y".repeat(72)}.` }, ...staticBlocks.map((body) => ({ body }))]);
    const expectedByRev = new Map([[1, build161(1)]]);
    const pageId = (await repo.create({ requestId: "sb-create", spaceId, principal, body: expectedByRev.get(1) })).page.pageId;
    for (let rev = 2; rev <= 16; rev += 1) {
      expectedByRev.set(rev, build161(rev));
      await repo.edit({ requestId: `sb-edit-${rev}`, spaceId, pageId, principal, baseRevision: rev - 1, body: expectedByRev.get(rev) });
    }

    const tx = boundedPostgresTransaction(client);
    const pairs = Array.from({ length: 16 }, (_, i) => ({ pageId, revision: i + 1, isBlocks: true, isHead: i + 1 === 16, isExplicit: i + 1 < 16, isAlwaysPrev: i + 1 === 15 }));
    let envelope;
    for (const statsMode of ["stale", "fresh"]) {
      if (statsMode === "fresh") await client.query("ANALYZE data.pages, data.page_revisions, data.container_blocks, data.container_revisions, data.messages, data.block_revisions");
      envelope = (await checkReadBudget(client, { queries: ["page_bundle_pages_batch_read_v2"], rows: 1, receivedBytes: 45_000, rowWork: 256 * 16 + 24 * (16 * 161), bufferAccesses: 6_000 }, (btx) => queryBundlePagesEnvelopeInTx(btx, { spaceId, pairs }))).result;
    }
    assert.deepEqual([envelope.blocks_json?.length, envelope.block_layouts_json?.length], [176, 16]);
    assert.ok(Buffer.byteLength(JSON.stringify(envelope), "utf8") < 45_000);

    const treeById = new Map([[pageId, { page_id: pageId, title: "Shared Block Benchmark", head_revision: 16, storage_mode: "blocks" }]]);
    const readBatch = (documentPageIds, revisions, alwaysPrevRevisionPageIds) => readBundlePagesInTx({
      tx, spaceId, treeById, documentPageIds, summaryPageIds: [], revisions, alwaysPrevRevisionPageIds, maxRevisions: 24,
      summaryOf: (row) => ({ pageId: row.page_id, title: row.title ?? "Untitled", headRevision: Number(row.head_revision) }),
      revisionInfoOf: (rev) => ({ revision: Number(rev.revision), kind: rev.kind, authors: [], conversationIds: [], basedOnRevision: null, createdAt: String(rev.created_at) }),
    });
    const assembled = await readBatch([pageId], Array.from({ length: 15 }, (_, i) => ({ pageId, revision: i + 1 })), new Set([pageId]));
    assert.equal(assembled.pageDocuments[pageId]?.body, expectedByRev.get(16));
    for (let rev = 1; rev <= 15; rev += 1) assert.equal(assembled.pageRevisions[`${pageId}:${rev}`]?.body, expectedByRev.get(rev));

    const positions2000 = allocateBalancedPagePositions(2_000, null, null);
    const nowIso = new Date().toISOString();
    const largePageIds = [], expectedLarge = new Map();
    for (let p = 0; p < 16; p += 1) {
      const pid = `pg-2000-${p}-${suffix}`;
      largePageIds.push(pid);
      await client.query(`INSERT INTO data.pages (space_id,page_id,parent_page_id,position,access_mode,head_revision,agent_suggest_only,storage_mode,version,created_by_user_id,created_at,updated_at) VALUES ($1,$2,NULL,$3,'open',1,false,'blocks',1,$5,$4::timestamptz,$4::timestamptz)`, [spaceId, pid, positions2000[p], nowIso, userId]);
      await client.query(`INSERT INTO data.page_revisions (space_id,page_id,revision,kind,body,based_on_revision,authors_json,conversation_ids,created_at) VALUES ($1,$2,1,'edit','',NULL,'[]'::jsonb,'{}'::text[],$3::timestamptz)`, [spaceId, pid, nowIso]);
      const blockIds = Array.from({ length: 2_000 }, (_, k) => `blk-${p}-${k}-${suffix}`);
      const bodies = Array.from({ length: 2_000 }, (_, k) => (k === 0 ? `# Large Page ${p}` : `P${p}B${k}`));
      const seqs = Array.from({ length: 2_000 }, (_, k) => k + 1);
      const kinds = Array.from({ length: 2_000 }, (_, k) => (k === 0 ? "heading" : "prose"));
      expectedLarge.set(pid, reassemblePageMarkdownFromBlocks(bodies.map((body) => ({ body }))));
      await client.query(`INSERT INTO data.messages (space_id,channel_id,message_id,timeline_sequence,entity_version,author_kind,author_id,message_kind,content_hash,payload_kind,payload_ref,body_hash,preview_json,sent_at,created_at,updated_at,search_rank_sequence,container_kind,block_kind,home_container_id)
        SELECT $1,$2,u.b,u.s,1,'user',$3,'xmatrix.page.block','h','hot-inline','inline:h','h','{}'::jsonb,$4::timestamptz,$4::timestamptz,$4::timestamptz,u.b,'page',u.k,$2 FROM unnest($5::text[],$6::bigint[],$7::text[]) AS u(b,s,k)`, [spaceId, pid, userId, nowIso, blockIds, seqs, kinds]);
      await client.query(`INSERT INTO data.block_revisions (space_id,block_id,revision,kind,body,content_hash,authors_json,source_container_id,created_at,updated_at)
        SELECT $1,u.b,1,'create',u.body,'h','[]'::jsonb,$2,$3::timestamptz,$3::timestamptz FROM unnest($4::text[],$5::text[]) AS u(b,body)`, [spaceId, pid, nowIso, blockIds, bodies]);
      await client.query(`INSERT INTO data.container_blocks (space_id,container_id,block_id,container_kind,home_container_id,position,parent_block_id,role,local_sequence,heading_slug,placed_at,updated_at,removed_at)
        SELECT $1,$2,u.b,'page',$2,u.pos,NULL,'body',u.s,NULL,$3::timestamptz,$3::timestamptz,NULL FROM unnest($4::text[],$5::text[],$6::bigint[]) AS u(b,pos,s)`, [spaceId, pid, nowIso, blockIds, positions2000, seqs]);
      treeById.set(pid, { page_id: pid, title: `Large Page ${p}`, head_revision: 1, storage_mode: "blocks" });
    }
    const before = client.connection.stream.bytesRead;
    const largeBatch = await readBatch(largePageIds, [], new Set());
    const fullBytes = client.connection.stream.bytesRead - before;
    for (const pid of largePageIds) assert.equal(largeBatch.pageDocuments[pid]?.body, expectedLarge.get(pid));

    // Compare actual PG traffic. Discarding prose after the query must fail the budget.
    const { result: chips, cost } = await checkReadBudget(client, {
      queries: ["page_bundle_pages_batch_read_v2"], rows: 1, receivedBytes: 12_000,
      rowWork: 16 * 2_000 * 12, bufferAccesses: 16 * 2_000 * 6,
    }, (btx) => readBundlePagesInTx({
      tx: btx, spaceId, treeById, documentPageIds: [], summaryPageIds: largePageIds,
      sectionSummaryPageIds: largePageIds, revisions: [], alwaysPrevRevisionPageIds: new Set(),
      maxRevisions: 0,
    }));
    t.diagnostic(`16 × 2000 blocks, full PG bytes=${fullBytes}, section chips=${cost.receivedBytes}`);
    assert.deepEqual(chips.pageDocuments, {});
    assert.deepEqual(chips.pageRevisions, {});
    assert.equal(chips.summaries.length, 16);
    for (const [i, chip] of chips.summaries.entries()) {
      assert.deepEqual(chip.sections, { [`large-page-${i}`]: `Large Page ${i}` });
    }
  });
});

// ── Awareness, section changes, blame, and race guards ────────────────────────

integration("page awareness, section changes, blame derivations, purge invalidation, and race safety", async () => {
  await withSharedPageFixture("awareness-blame", async ({ client, ids, call, writeRevisions, owner, agent }) => {
    // 1. Large document awareness deadline (XMATRIX-HUB-82)
    const tightDb = createAuthorityDatabase({ connectionString, shardId: "shard-0", statementTimeoutMs: 250, transactionTimeoutMs: 250 });
    try {
      const bigBody = `# Status\n\n## Inventory\n\n| Item | State |\n| --- | --- |\n${Array.from({ length: 800 }, (_, i) => `| item ${i} | waiting for delivery |\n`).join("")}`;
      const { page: big } = await call("create", { principal: owner, title: "Status", body: bigBody });
      await call("edit", { principal: owner, pageId: big.pageId, baseRevision: 1, body: bigBody.replace("item 0", "arrived 0") });
      const aware = await new PostgresPageRepository(tightDb).blockUpdates({ requestId: r(), spaceId: ids.space, pageId: big.pageId, principal: owner });
      assert.deepEqual([aware.headRevision, aware.order, aware.updates.get("inventory").revision, aware.updates.get("status").revision], [2, ["status", "inventory"], 2, 1]);
    } finally {
      await tightDb.close?.();
    }

    // 2. Section changes precomputation, purge invalidation, and concurrent-rewrite race
    const secPage = await writeRevisions([
      "# Launch\n\n## Secret plan\n\nShip in May.\n\n## Notes\n\n* none\n",
      "# Launch\n\n## Secret plan\n\nShip in June.\n\n## Notes\n\n* none\n",
      "# Launch\n\n## Secret plan\n\nShip in June.\n\n## Notes\n\n- none\n",
      "# Launch\n\n## Secret plan\n\nShip in June.\n\n## Notes\n\n- none\n- more\n",
    ]);
    const readSec = async () => {
      const res = await call("blockUpdates", { principal: owner, pageId: secPage.pageId });
      return { order: res.order, updated: Object.fromEntries([...res.updates].map(([id, u]) => [id, u.revision])) };
    };
    const keptSec = async () => (await client.query(`SELECT revision, changed_blocks FROM data.page_revisions WHERE space_id=$1 AND page_id=$2 ORDER BY revision`, [ids.space, secPage.pageId])).rows.map((row) => [Number(row.revision), row.changed_blocks]);
    const expectedSec = { order: ["launch", "secret-plan", "notes"], updated: { notes: 4, "secret-plan": 2, launch: 1 } };
    assert.deepEqual(await keptSec(), [[1, null], [2, ["secret-plan"]], [3, []], [4, ["notes"]]]);
    assert.deepEqual(await readSec(), expectedSec);
    assert.deepEqual(await readSec(), expectedSec);
    await call("purge", { principal: owner, pageId: secPage.pageId, needle: "Secret plan", replacement: "Plan" });
    assert.deepEqual(await keptSec(), [[1, null], [2, null], [3, null], [4, null]]);
    assert.deepEqual(await readSec(), { order: ["launch", "plan", "notes"], updated: { notes: 4, plan: 2, launch: 1 } });
    assert.ok((await keptSec()).every(([, c]) => !c?.includes("secret-plan")));

    const raceSec = await writeRevisions(["# Launch\n\n## Plan\n\nShip in May.\n", "# Launch\n\n## Plan\n\nShip in June.\n"]);
    await client.query(`UPDATE data.page_revisions SET changed_blocks=NULL WHERE space_id=$1 AND page_id=$2`, [ids.space, raceSec.pageId]);
    const secBodies = new Map();
    const { derived } = await walkSectionChanges([{ revision: 2, changed_blocks: null }, { revision: 1, changed_blocks: null }], ["launch", "plan"], async (revs) => {
      for (const row of (await client.query(`SELECT revision, body FROM data.page_revisions WHERE space_id=$1 AND page_id=$2 AND revision = ANY($3::bigint[])`, [ids.space, raceSec.pageId, revs])).rows) secBodies.set(Number(row.revision), row.body);
      return secBodies;
    });
    assert.deepEqual(derived, [{ revision: 2, previous: 1, changed: ["plan"] }]);
    await client.query(`UPDATE data.page_revisions SET body=replace(body, 'May', '[redacted]') WHERE space_id=$1 AND page_id=$2 AND revision=1`, [ids.space, raceSec.pageId]);
    const db = database(client);
    const keepSec = () => db.transaction({ requestId: r(), operation: "test.keep" }, (tx) => keepSectionChanges(tx, ids.space, raceSec.pageId, derived, secBodies));
    assert.equal(await keepSec(), 0);
    secBodies.set(1, (await client.query(`SELECT body FROM data.page_revisions WHERE space_id=$1 AND page_id=$2 AND revision=1`, [ids.space, raceSec.pageId])).rows[0].body);
    assert.equal(await keepSec(), 1);
    assert.equal(await keepSec(), 0);

    // 3. Blame derivation, heap-order independence, purge, race guard, and revisionMoment
    const blamed = ({ body, runs }) => {
      let s = 0;
      return Array.from({ length: runs.length / 2 }, (_, i) => [body.slice(s, s += runs[2 * i]), runs[2 * i + 1]]);
    };
    const blamePage = await writeRevisions([
      "# Launch\n\nShip in May with Secret plan.\n",
      "# Launch\n\nShip in June with Secret plan.\n",
      "# Launch\n\nShip in June with Secret plan.\n\nThen measure.\n",
    ]);
    const readBlame = async () => blamed(await call("blame", { principal: owner, pageId: blamePage.pageId }));
    const keptBlame = async () => (await client.query(`SELECT revision, blame FROM data.page_revisions WHERE space_id=$1 AND page_id=$2 ORDER BY revision`, [ids.space, blamePage.pageId])).rows.map((row) => [Number(row.revision), row.blame !== null]);
    const expBlame = [["# Launch\n\nShip in ", 1], ["June", 2], [" with Secret plan.\n", 1], ["\nThen measure.\n", 3]];
    assert.deepEqual(await readBlame(), expBlame);
    assert.deepEqual(await keptBlame(), [[1, true], [2, true], [3, true]]);
    await client.query(`UPDATE data.page_revisions SET blame=blame WHERE space_id=$1 AND page_id=$2 AND revision=1`, [ids.space, blamePage.pageId]);
    assert.deepEqual((await call("blame", { principal: owner, pageId: blamePage.pageId })).revisions.map((x) => [x.revision, x.authors[0].id]), [[1, ids.owner], [2, ids.owner], [3, ids.owner]]);
    assert.deepEqual(await readBlame(), expBlame);
    await call("edit", { principal: owner, pageId: blamePage.pageId, baseRevision: 3, body: "# Launch\n\nShip in June with Secret plan.\n\nThen measure twice.\n" });
    assert.deepEqual((await readBlame()).at(-2), [" twice", 4]);
    await call("purge", { principal: owner, pageId: blamePage.pageId, needle: "Secret plan", replacement: "the plan" });
    assert.deepEqual(await keptBlame(), [[1, false], [2, false], [3, false], [4, false]]);
    assert.deepEqual(await readBlame(), [["# Launch\n\nShip in ", 1], ["June", 2], [" with the plan.\n", 1], ["\nThen measure", 3], [" twice", 4], [".\n", 3]]);

    const raceBlame = await writeRevisions(["# Plan\n\nShip in May.\n", "# Plan\n\nShip in June.\n"]);
    const readBodies = async (revs) => new Map((await client.query(`SELECT revision, body FROM data.page_revisions WHERE space_id=$1 AND page_id=$2 AND revision = ANY($3::bigint[])`, [ids.space, raceBlame.pageId, revs])).rows.map((row) => [Number(row.revision), row.body]));
    const batches = [];
    await walkBlame([{ revision: 1, blame: null }, { revision: 2, blame: null }], readBodies, async (d) => { batches.push(d); });
    assert.equal(batches.length, 1);
    await client.query(`UPDATE data.page_revisions SET body=replace(body, 'Plan', 'Goal') WHERE space_id=$1 AND page_id=$2 AND revision=1`, [ids.space, raceBlame.pageId]);
    const keepB = (item) => db.transaction({ requestId: r(), operation: "test.keep" }, (tx) => keepBlames(tx, ids.space, raceBlame.pageId, item));
    assert.equal(await keepB(batches[0]), 0);
    const freshBodies = await readBodies([1, 2]);
    assert.equal(await keepB({ ...batches[0], bodies: freshBodies }), 2);
    await client.query(`UPDATE data.page_revisions SET blame=NULL WHERE space_id=$1 AND page_id=$2 AND revision=2`, [ids.space, raceBlame.pageId]);
    assert.equal(await keepB({ base: { revision: 1, runs: [999, 1] }, blames: [{ revision: 2, runs: [1, 2] }], bodies: freshBodies }), 0);

    const { page: momentPage } = await call("create", { principal: owner, title: "Goals", body: "# Goals\n\nNext.\n" });
    const insertMsg = (id, seq, sentAt) => client.query(`INSERT INTO data.messages (space_id,channel_id,message_id,timeline_sequence,entity_version,author_kind,author_id,message_kind,content_hash,payload_kind,payload_ref,sent_at,updated_at,search_rank_sequence,legacy_body,created_at) VALUES ($1,$2,$3,$4,1,'user',$5,'message','hash','inline','inline',$6,$6,$3,'hello',$6)`, [ids.space, ids.open, id, seq, ids.member, sentAt]);
    await insertMsg("asked", 1, new Date(Date.now() - 60_000));
    await call("edit", { principal: agent, pageId: momentPage.pageId, baseRevision: 1, conversationIds: [ids.open], body: "# Goals\n\nShipped.\n" });
    await insertMsg("later", 2, new Date(Date.now() + 60_000));
    assert.deepEqual(await call("revisionMoment", { principal: owner, pageId: momentPage.pageId, revision: 2, conversationId: ids.open }), { conversationId: ids.open, messageId: "asked", sequence: 1 });
    assert.equal(await call("revisionMoment", { principal: owner, pageId: momentPage.pageId, revision: 1, conversationId: ids.open }), null);
    assert.equal(await call("revisionMoment", { principal: owner, pageId: momentPage.pageId, revision: 2, conversationId: ids.closed }), null);
    assert.deepEqual((await call("blame", { principal: owner, pageId: momentPage.pageId })).conversations, [{ conversationId: ids.open, name: ids.open }]);
  });
});

// ── Message edits, page conversations, agents on pages, tree bytes, >256KiB, recent-changes feed, open-bundle ──

integration("page message edits, cursor anchors, EXPLAIN plan, and open-bundle 2-query budget", async () => {
  await withSharedPageFixture("message-edits-bundle", async ({ client, ids, pages, call, owner, agent, viewer }) => {
    const { page } = await call("create", { principal: owner, title: "Plan", body: "# Plan\n\nDraft.\n" });
    const at = (s) => new Date(Date.now() + s * 1000);
    const msg = (id, seq, sentAt, authorKind = "agent", authorId = ids.instance, editedAt = null, body = "hello") => client.query(
      `INSERT INTO data.messages (space_id,channel_id,message_id,timeline_sequence,entity_version,author_kind,author_id,message_kind,content_hash,payload_kind,payload_ref,sent_at,edited_at,updated_at,search_rank_sequence,legacy_body,created_at)
       VALUES ($1,$2,$3,$4,1,$5,$6,'xmatrix.message.text','hash','inline','inline',$7::timestamptz,$8::timestamptz,COALESCE($8::timestamptz,$7::timestamptz),$3,$9,$7::timestamptz)`,
      [ids.space, ids.open, id, seq, authorKind, authorId, sentAt, editedAt, body],
    );
    const edit = (baseRevision, body, cursorAnchor) => call("edit", { principal: agent, pageId: page.pageId, baseRevision, conversationIds: [ids.open], body, ...(cursorAnchor !== undefined ? { cursorAnchor } : {}) });
    const edits = (principal, messageIds) => pages.conversationPageEdits({ requestId: r(), conversationId: ids.open, messageIds, principal });

    await msg("asked", 1, at(-120), "user", ids.member);
    await edit(1, "# Plan\n\nBudget.\n");
    await edit(2, "# Plan\n\nBudget 2.\n");
    await msg("first-reply", 2, at(60));
    assert.deepEqual((await edits(owner, ["first-reply"])).edits, [{ messageId: "first-reply", pageId: page.pageId, title: "Plan", revisions: [{ revision: 2, basedOnRevision: 1 }, { revision: 3, basedOnRevision: 2 }] }]);
    await call("recordSummary", { pageId: page.pageId, revision: 3, summary: "Budget raised to 2", result: { kind: "decided", text: "Budget raised to 2" } });
    await call("edit", { principal: owner, pageId: page.pageId, baseRevision: 3, conversationIds: [ids.open], body: "# Plan\n\nBudget 3.\n" });
    await msg("second-reply", 3, at(120));
    const found = await edits(owner, ["asked", "first-reply", "second-reply"]);
    assert.equal(found.spaceId, ids.space);
    assert.deepEqual(found.edits, [{ messageId: "first-reply", pageId: page.pageId, title: "Plan", revisions: [{ revision: 2, basedOnRevision: 1 }, { revision: 3, basedOnRevision: 2 }], result: { kind: "decided", text: "Budget raised to 2" } }]);

    await msg("live-reply", 4, at(150), "agent", ids.instance, at(210));
    await edit(4, "# Plan\n\nBudget 4.\n");
    await client.query(`UPDATE data.page_revisions SET created_at=$4 WHERE space_id=$1 AND page_id=$2 AND revision=$3`, [ids.space, page.pageId, 5, at(180)]);
    await edit(5, "# Plan\n\nBudget 5.\n");
    await client.query(`UPDATE data.page_revisions SET created_at=$4 WHERE space_id=$1 AND page_id=$2 AND revision=$3`, [ids.space, page.pageId, 6, at(240)]);
    await msg("third-reply", 5, at(270));
    assert.deepEqual((await edits(owner, ["live-reply", "third-reply"])).edits, [
      { messageId: "live-reply", pageId: page.pageId, title: "Plan", revisions: [{ revision: 5, basedOnRevision: 4 }] },
      { messageId: "third-reply", pageId: page.pageId, title: "Plan", revisions: [{ revision: 6, basedOnRevision: 5 }] },
    ]);

    const anchoredBody = "First summary line.\n\nSecond paragraph where cursor rested.\n\nTrailing CI line.";
    await msg("anchored-reply", 6, at(300), "agent", ids.instance, at(360), anchoredBody);
    await msg("later-reply", 7, at(330), "agent", ids.instance, at(420), "Later follow-up block.");
    const cursorPos = anchoredBody.indexOf("Second paragraph") + 5;
    await edit(6, "# Plan\n\nBudget 6.\n", { blockId: "anchored-reply", charOffset: cursorPos });
    await client.query(`UPDATE data.page_revisions SET created_at=$4 WHERE space_id=$1 AND page_id=$2 AND revision=$3`, [ids.space, page.pageId, 7, at(390)]);
    await edit(7, "# Plan\n\nBudget 7.\n", { blockId: "asked", charOffset: 3 });
    await client.query(`UPDATE data.page_revisions SET created_at=$4 WHERE space_id=$1 AND page_id=$2 AND revision=$3`, [ids.space, page.pageId, 8, at(400)]);
    assert.deepEqual((await edits(owner, ["anchored-reply", "later-reply"])).edits, [
      { messageId: "anchored-reply", pageId: page.pageId, title: "Plan", revisions: [{ revision: 7, basedOnRevision: 6 }], cursorAnchor: { blockId: "anchored-reply", charOffset: cursorPos, paragraphExcerpt: "Second paragraph where cursor rested." } },
      { messageId: "later-reply", pageId: page.pageId, title: "Plan", revisions: [{ revision: 8, basedOnRevision: 7 }] },
    ]);
    assert.deepEqual((await edits(viewer, ["first-reply"])).edits.map((x) => x.pageId), [page.pageId]);

    await client.query("BEGIN READ ONLY");
    let planText;
    try {
      await client.query("SET LOCAL enable_seqscan = off");
      planText = JSON.stringify((await client.query(`EXPLAIN (FORMAT JSON)
        WITH sent AS (SELECT message_id, author_id, sent_at, edited_at FROM data.messages WHERE space_id=$1 AND channel_id=$2 AND message_id = ANY($3::text[]) AND author_kind='agent' AND message_kind='xmatrix.message.text' AND deleted_at IS NULL AND recalled_at IS NULL),
        spans AS MATERIALIZED (SELECT sent.message_id, sent.author_id,
          (SELECT LEAST(GREATEST(b.sent_at, COALESCE(b.edited_at, b.sent_at)), sent.sent_at) FROM data.messages b WHERE b.space_id=$1 AND b.author_kind='agent' AND b.author_id=sent.author_id AND b.sent_at < sent.sent_at AND b.channel_id=$2 AND b.message_kind='xmatrix.message.text' AND b.deleted_at IS NULL ORDER BY b.sent_at DESC LIMIT 1) AS since,
          COALESCE((SELECT LEAST(GREATEST(sent.sent_at, COALESCE(sent.edited_at, sent.sent_at)), a.sent_at) FROM data.messages a WHERE a.space_id=$1 AND a.author_kind='agent' AND a.author_id=sent.author_id AND a.sent_at > sent.sent_at AND a.channel_id=$2 AND a.message_kind='xmatrix.message.text' AND a.deleted_at IS NULL ORDER BY a.sent_at ASC LIMIT 1), GREATEST(sent.sent_at, COALESCE(sent.edited_at, sent.sent_at))) AS until FROM sent),
        revs AS MATERIALIZED (SELECT r.space_id, r.page_id, r.revision, r.based_on_revision, r.created_at, r.authors_json, r.cursor_anchor_json FROM data.page_revisions r WHERE r.space_id=$1 AND r.page_id = ANY($4::text[]) AND r.conversation_ids @> ARRAY[$2::text] AND r.kind IN ('edit','accepted','restore'))
        SELECT spans.message_id, r.page_id, r.revision::text, r.based_on_revision::text, pr.kind AS result_kind, pr.text AS result_text, r.cursor_anchor_json FROM spans JOIN revs r ON r.authors_json @> jsonb_build_array(jsonb_build_object('kind','agent','id',spans.author_id)) LEFT JOIN data.page_results pr ON pr.space_id=r.space_id AND pr.page_id=r.page_id AND pr.revision=r.revision ORDER BY spans.message_id, r.page_id, r.revision LIMIT 64`,
      [ids.space, ids.open, ["first-reply", "live-reply"], [page.pageId]])).rows[0]["QUERY PLAN"]);
    } finally {
      await client.query("ROLLBACK");
    }
    assert.match(planText, /page_revisions_conversation_idx|page_revisions_pkey|page_revisions_space_created_idx/u);
    assert.match(planText, /"Subplan Name":"CTE spans"/u);
    assert.match(planText, /"Subplan Name":"CTE revs"/u);

    await call("update", { principal: owner, pageId: page.pageId, accessMode: "restricted" });
    assert.deepEqual((await edits(viewer, ["first-reply"])).edits, []);
    await assert.rejects(pages.conversationPageEdits({ requestId: r(), conversationId: ids.closed, messageIds: [], principal: viewer }), (e) => e.status === 403 || e.status === 404);
  });

  await withSharedPageFixture("bundle-display", async ({ client, ids, pages, owner, agent, viewer }) => {
    const req = () => ({ requestId: r(), spaceId: ids.space, principal: owner });
    const make = async (title) => (await pages.create({ ...req(), title, body: `# ${title}\n\nDraft.\n` })).page;
    const pair = [await make("North"), await make("South")].sort((a, b) => a.pageId.localeCompare(b.pageId));
    const inline = await make("Inline");
    const messageIds = ["first", "last"];
    const time = Date.now();
    for (const [i, { pageId, title }] of pair.entries()) {
      await pages.edit({ ...req(), pageId, principal: agent, baseRevision: 1, conversationIds: [ids.open], body: `# ${title}\n\nDone.\n` });
      await client.query("UPDATE data.page_revisions SET created_at=$3 WHERE space_id=$1 AND page_id=$2 AND revision=2", [ids.space, pageId, new Date(time + 60_000 * i + 30_000)]);
      await client.query(`INSERT INTO data.messages (space_id,channel_id,message_id,timeline_sequence,entity_version,author_kind,author_id,message_kind,content_hash,payload_kind,payload_ref,sent_at,updated_at,search_rank_sequence,legacy_body,created_at) VALUES ($1,$2,$3,$4,1,'agent',$5,'xmatrix.message.text','hash','inline','inline',$6,$6,$3,'Done',$6)`, [ids.space, ids.open, messageIds[i], i + 1, ids.instance, new Date(time + 60_000 * (i + 1))]);
    }
    const reference = await pages.conversationPageEdits({ requestId: r(), principal: owner, conversationId: ids.open, messageIds });
    assert.equal(reference.edits.length, 2);
    const revision = reference.contentAuthority.contentRevision;
    const context = () => pages.readConversationMemoryContext({
      ...req(), conversationId: ids.open, includeChannelSidecars: true, includePrimaryActionRequestProbe: true,
    });
    assert.equal((await context()).liveOverview, false);
    await client.query("UPDATE data.spaces SET metadata_json = COALESCE(metadata_json, '{}'::jsonb) || jsonb_build_object('liveOverviewChannelId', $2::text) WHERE space_id = $1", [ids.space, ids.open]);
    const bound = await context();
    assert.equal(bound.liveOverview, true);
    assert.equal(bound.hasPageEdits, true);
    assert.equal(bound.contentRevision, revision);
    await client.query("UPDATE data.spaces SET metadata_json = metadata_json - 'liveOverviewChannelId' WHERE space_id = $1", [ids.space]);
    const read = (overrides = {}) => pages.readOpenBundleEditsAndPages({
      ...req(), conversationId: ids.open, agentMessageIds: messageIds, expectedContentRevision: revision,
      messageOrderIds: messageIds, inlineEmbedPageIds: [inline.pageId], inlineChipOnlyPageIds: pair.map((p) => p.pageId),
      trailBlockPageIds: [], trailEditedPageIds: [], linkedCandidates: [], maxDocuments: 1, maxRevisions: 1, maxSummaries: 2, maxLinkedPages: 1, ...overrides,
    });
    const chipsOnly = { agentMessageIds: [], inlineEmbedPageIds: [], inlineChipOnlyPageIds: [],
      sectionSummaryPageIds: [inline.pageId], maxDocuments: 0, maxRevisions: 0 };
    const citation = await read(chipsOnly);
    assert.deepEqual(citation.summaries, [{ pageId: inline.pageId, title: "Inline", headRevision: 1, sections: { inline: "Inline" } }]);
    assert.deepEqual(citation.pageDocuments, {});
    assert.equal(citation.pageEdits, undefined);
    await assert.rejects(read({ ...chipsOnly, principal: viewer, conversationId: ids.closed }), code("channel_not_found"));
    for (const i of [1, 0]) {
      const { pageId, title } = pair[i];
      const queries = [];
      const origQuery = client.query.bind(client);
      client.query = async (q, ...rest) => {
        const sql = typeof q === "string" ? q : (q && typeof q === "object" && "text" in q ? String(q.text) : "");
        if (sql.includes("edit_rows_json")) queries.push("gate_and_edits");
        else if (sql.includes(" AS rows_json")) queries.push("edits_only");
        else if (sql.includes("tree_rows_json")) queries.push("gate_only");
        else if (sql.includes("block_layouts_json")) queries.push("pages");
        return origQuery(q, ...rest);
      };
      let result;
      try {
        result = await read({ messageOrderIds: [messageIds[1 - i], messageIds[i]] });
      } finally {
        client.query = origQuery;
      }
      assert.deepEqual(queries, ["gate_and_edits", "pages"]);
      assert.deepEqual(result.pageEdits, reference);
      assert.deepEqual(Object.keys(result.pageDocuments), [pageId]);
      assert.equal(result.pageDocuments[pageId].body, `# ${title}\n\nDone.\n`);
      assert.deepEqual(Object.keys(result.pageRevisions), [`${pageId}:1`]);
      assert.equal(result.pageRevisions[`${pageId}:1`].body, `# ${title}\n\nDraft.\n`);
      assert.deepEqual(result.summaries.map((s) => s.pageId), [pair[1 - i].pageId]);
    }
    for (const expectedContentRevision of [revision + 1, null]) {
      const res = await read({ expectedContentRevision });
      assert.equal(Object.hasOwn(res, "pageEdits"), false);
      assert.deepEqual(Object.keys(res.pageDocuments), [inline.pageId]);
      assert.deepEqual(res.pageRevisions, {});
    }
    await assert.rejects(read({ principal: viewer, conversationId: ids.closed }), code("channel_not_found"));
    for (const { pageId } of pair) assert.ok((await pages.unlinkPage({ ...req(), conversationId: ids.open, pageId })).removed > 0);
    const unlinked = await read();
    assert.deepEqual(unlinked.pageEdits, { ...reference, edits: [] });
    assert.deepEqual(Object.keys(unlinked.pageDocuments), [inline.pageId]);
    assert.deepEqual(unlinked.pageRevisions, {});
  });
});

integration("page conversations, agentsOnPages, ancestor chain bytes, >256 KiB bodies, and paginated pageRecentChanges", async () => {
  const obs1 = [];
  await withSharedPageFixture("page-conv-agents", async ({ client, ids, pages, call, addSleepingInstance, owner, member, agent }) => {
    const { page: margin } = await call("create", { principal: owner, title: "Margin" });
    const desc = async (userId, conversationIds) => (await call("links", {
      principal: { kind: "user", id: userId }, pageId: margin.pageId,
      describe: (tx, reader) => describePageConversations(tx, ids.space, reader, conversationIds),
    })).described;
    for (const [seq, body] of [[1, "First"], [2, "Ship it"]]) {
      await client.query(`INSERT INTO data.messages (space_id,channel_id,message_id,timeline_sequence,entity_version,author_kind,author_id,message_kind,content_hash,payload_kind,payload_ref,sent_at,updated_at,search_rank_sequence,legacy_body,created_at) VALUES ($1,$2,$3,$4,1,'user',$5,'message','hash','inline','inline',now() + $7::int * interval '1 second',now() + $7::int * interval '1 second',$3,$6,now())`, [ids.space, ids.open, `${ids.open}-m${seq}`, seq, ids.owner, body, seq]);
    }
    await client.query(`INSERT INTO data.delivery_cursors (space_id,channel_id,subject_id,acknowledged_sequence,version,updated_at) VALUES ($1,$2,$3,1,1,now())`, [ids.space, ids.open, `user:${ids.member}`]);
    await addSleepingInstance();
    await client.query("UPDATE data.instances SET presentation_json=$2 WHERE channel_id=$1", [ids.open, { models: Array.from({ length: 120 }, (_, i) => `model-${i}-${"x".repeat(76)}`) }]);

    obs1.length = 0;
    const [open, ...others] = await desc(ids.member, [ids.open, ids.closed]);
    assert.ok(obs1.filter((p) => p.queryName).reduce((n, p) => n + p.resultBytes, 0) < 4_096);
    assert.deepEqual(others, []);
    assert.deepEqual([open.conversationId, open.name, open.headSequence, open.readSequence], [ids.open, ids.open, 2, 1]);
    assert.deepEqual({ ...open.head, sentAt: undefined }, { messageId: `${ids.open}-m2`, sequence: 2, authorKind: "user", authorId: ids.owner, sentAt: undefined, recalledAt: null, preview: null, payloadBundleBase64: null, legacyBody: "Ship it" });
    assert.deepEqual(open.agents, [{ instanceId: ids.instance, name: "claude:1", status: "online", harness: "claude" }]);
    assert.ok(Date.parse(open.activityAt) >= Date.parse(open.head.sentAt));
    const asOwner = await desc(ids.owner, [ids.open, ids.closed]);
    assert.deepEqual(asOwner.map((c) => c.conversationId).sort(), [ids.closed, ids.open].sort());
    assert.equal(asOwner.find((c) => c.conversationId === ids.closed).head, null);
    assert.deepEqual(await desc(ids.owner, []), []);
    await assert.rejects(desc(ids.owner, Array.from({ length: 101 }, (_, i) => `c-${i}`)), code("invalid_request"));
    await assert.rejects(desc(`${ids.space}-stranger`, [ids.open]), code("space_not_found"));

    // agentsOnPages & open discussions
    const onPages = async (principal) => Object.fromEntries((await call("agentsOnPages", { principal })).pages.filter(({ agents }) => agents.length > 0).map(({ pageId, agents }) => [pageId, agents.map(({ instanceId, name, status, conversationId, activity, blockId, section }) => ({ instanceId, name, status, conversationId, activity, blockId, ...(section ? { section } : {}) }))]));
    const { page: company } = await call("create", { principal: owner, title: "Company" });
    const { page: project } = await call("create", { principal: owner, parentPageId: company.pageId, title: "Project" });
    const { page: quiet } = await call("create", { principal: owner, parentPageId: company.pageId, title: "Quiet" });
    assert.deepEqual(await onPages(member), {});
    await call("read", { principal: agent, pageId: company.pageId, conversationId: ids.open });
    await call("edit", { principal: agent, pageId: project.pageId, baseRevision: 1, body: "# Project\n\n## Status\n\nShipped\n", conversationIds: [ids.open], blockIds: ["status"] });
    await call("read", { principal: owner, pageId: quiet.pageId, conversationId: ids.closed });
    const live = { instanceId: ids.instance, name: "claude:1", status: "online", conversationId: ids.open };
    assert.deepEqual(await onPages(member), { [company.pageId]: [{ ...live, activity: "viewing", blockId: "" }], [project.pageId]: [{ ...live, activity: "editing", blockId: "status", section: "Status" }] });

    const discussions = async (principal) => Object.fromEntries((await call("agentsOnPages", { principal })).pages.filter((p) => p.discussions.length > 0).map(({ pageId, discussions: d }) => [pageId, d]));
    assert.deepEqual(await discussions(member), {});
    const anchor = { quote: "Shipped", from: { assoc: 0 }, to: { assoc: 0 } };
    await call("link", { principal: owner, pageId: project.pageId, conversationId: ids.open, blockId: "status", source: "manual", anchor });
    const { link: closed } = await call("link", { principal: owner, pageId: quiet.pageId, conversationId: ids.closed, source: "manual", anchor });
    assert.deepEqual(await discussions(member), { [project.pageId]: [ids.open] });
    assert.deepEqual(await discussions(owner), { [project.pageId]: [ids.open], [quiet.pageId]: [ids.closed] });
    await call("resolveLink", { principal: owner, linkId: closed.linkId, resolved: true });
    assert.deepEqual(await discussions(owner), { [project.pageId]: [ids.open] });

    await client.query("UPDATE data.instances SET status='busy' WHERE instance_id=$1", [ids.instance]);
    assert.equal((await onPages(member))[project.pageId][0].status, "busy");
    await client.query("UPDATE data.instances SET created_at=now() + interval '1 minute', updated_at=now() + interval '1 minute' WHERE instance_id=$1", [ids.instance]);
    assert.deepEqual(await onPages(member), {});
    await client.query("UPDATE data.instances SET created_at=now() - interval '1 minute', updated_at=now() WHERE instance_id=$1", [ids.instance]);
    await client.query("UPDATE data.runs SET status='stopped' WHERE run_id=$1", [ids.run]);
    assert.deepEqual(await onPages(member), {});
    await assert.rejects(onPages({ kind: "user", id: `${ids.space}-stranger` }), code("space_not_found"));

    // >256 KiB bodies in legacy and blocks modes
    const body1 = `# Large Memory\n\n## Big Block\n\n${"页".repeat(100_000)}\n`;
    const body2 = `${body1}\n## Appendix\n\nAdded after 256 KiB.\n`;
    for (const [repo, title, expectedMode] of [
      [pages, "Large Memory", "legacy"],
      [new PostgresPageRepository(database(client), { isBlockStorageEnabled: () => true, mirrorPageRevisions: true }), "Large Blocks", "blocks"],
    ]) {
      const { page: big } = await repo.create({ requestId: r(), spaceId: ids.space, principal: owner, title, body: body1 });
      await repo.edit({ requestId: r(), spaceId: ids.space, principal: owner, pageId: big.pageId, baseRevision: 1, body: body2 });
      const read = await repo.read({ requestId: r(), spaceId: ids.space, principal: owner, pageId: big.pageId });
      assert.deepEqual([read.storageMode, read.page.body], [expectedMode, body2]);
    }

    // Paginated pageRecentChanges feed
    const { page: feed } = await call("create", { principal: owner, title: "Design", body: "# Design\n\n## Lists\n\nInitial list rule.\n\n## Mobile\n\nKeep clean.\n" });
    await call("edit", { principal: owner, pageId: feed.pageId, baseRevision: 1, body: "# Design\n\n## Lists\n\nDefault to Recent flat list.\n\n## Mobile\n\nKeep clean.\n" });
    await call("recordSummary", { pageId: feed.pageId, revision: 2, summary: "Switched to Recent flat list.", result: { kind: "decided", text: "Default Memory to Recent" } });
    await call("edit", { principal: owner, pageId: feed.pageId, baseRevision: 2, body: "# Design\n\n## Lists\n\nDefault to Recent flat list.\n\n## Mobile\n\nKeep clean.\nOpen Recent in vertical change feed.\n" });
    const first = await call("pageRecentChanges", { principal: owner, pageId: feed.pageId, limit: 2 });
    assert.deepEqual([first.headRevision, first.hasMore, first.nextBeforeRevision], [3, true, 2]);
    assert.deepEqual(first.entries.map((e) => e.revision), [3, 2]);
    assert.deepEqual([first.entries[0].addedLines, first.entries[0].removedLines, first.entries[0].glimpses[0].blockId], [1, 0, "mobile"]);
    assert.deepEqual(first.entries[1].result, { kind: "decided", text: "Default Memory to Recent" });
    assert.equal(first.entries[1].glimpses[0].blockId, "lists");
    const second = await call("pageRecentChanges", { principal: owner, pageId: feed.pageId, limit: 2, before: first.nextBeforeRevision });
    assert.deepEqual([second.hasMore, second.nextBeforeRevision, second.entries.map((e) => e.revision)], [false, null, [1]]);
  }, { observer: (p) => obs1.push(p) });

  // Ancestor-chain access egress bound in a 42-page Space
  const obs2 = [];
  await withSharedPageFixture("page-tree-bytes", async ({ ids, call, owner, member }) => {
    const created = [];
    for (let i = 0; i < 40; i += 1) {
      const { page } = await call("create", { principal: owner, title: `Page ${i}`, body: `# Page ${i}\n\n${"x".repeat(4_000)}\n` });
      await call("setSummary", { principal: owner, pageId: page.pageId, baseRevision: 1, summary: "s".repeat(240) });
      created.push(page);
    }
    const { page: child } = await call("create", { principal: owner, title: "Child", body: "# Child\n", parentPageId: created[17].pageId });
    const { page: leaf } = await call("create", { principal: owner, title: "Leaf", body: "# Leaf\n", parentPageId: child.pageId });
    obs2.length = 0;
    const { page } = await call("read", { principal: owner, pageId: created[17].pageId });
    assert.deepEqual([page.title, page.summary.text], ["Page 17", "s".repeat(240)]);
    assert.equal(obs2.some((p) => p.queryName.startsWith("page_tree_access_")), false);
    const chain = obs2.find((p) => p.queryName.startsWith("page_chain_access_"));
    assert.equal(chain.rowCount, 1);
    assert.ok(chain.resultBytes < 700);
    obs2.length = 0;
    assert.equal((await call("read", { principal: owner, pageId: leaf.pageId })).page.title, "Leaf");
    assert.equal(obs2.find((p) => p.queryName.startsWith("page_chain_access_")).rowCount, 3);
    await call("link", { principal: owner, conversationId: ids.open, pageId: leaf.pageId, source: "manual" });
    obs2.length = 0;
    assert.deepEqual((await call("links", { principal: owner, conversationId: ids.open })).links.map((l) => l.pageId), [leaf.pageId]);
    assert.equal(obs2.find((p) => p.queryName.startsWith("page_chain_access_")).rowCount, 3);
    await call("update", { principal: owner, pageId: created[17].pageId, accessMode: "restricted" });
    await assert.rejects(call("links", { principal: member, pageId: leaf.pageId }), code("page_not_found"));
    assert.deepEqual((await call("links", { principal: member, conversationId: ids.open })).links, []);
    const listed = (await call("tree", { principal: owner })).pages;
    assert.equal(listed.length, 42);
    assert.equal(listed.filter((i) => /^Page \d+$/u.test(i.title) && i.summary?.text === "s".repeat(240)).length, 40);
  }, { observer: (p) => obs2.push(p) });
});
});
