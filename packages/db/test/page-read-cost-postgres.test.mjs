import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import {
  assemblePageHeadBodies, readActivePageBlocks, readBlockPageTitlesAtRevisions, seedPageBlocks,
} from "../dist/page-block-storage.js";
import { boundedPostgresTransaction, integration, isolatedPostgres } from "./postgres-database.fixture.mjs";
import { checkReadBudget } from "./postgres-read-cost.fixture.mjs";

const tables = ["data.container_blocks", "data.messages", "data.block_revisions", "data.container_revisions"];
const analyze = "ANALYZE " + tables.join(", ");

async function seed(client, spaceId, counts) {
  const tx = boundedPostgresTransaction(client);
  const pages = [];
  for (const count of counts) {
    const pageId = randomUUID();
    const title = `Example ${pages.length}`;
    const bodies = Array.from({ length: count }, (_, i) => i === 0 ? `# ${title}` : `Paragraph ${i}`);
    await seedPageBlocks(tx, {
      spaceId, pageId, revision: 1, kind: "edit", basedOnRevision: null,
      authors: [{ kind: "user", id: "reader", label: "Reader" }], now: new Date().toISOString(),
      blocks: bodies.map((body, i) => ({ body, contentHash: "a".repeat(64), blockKind: i ? "prose" : "heading", headingSlug: null })),
    });
    pages.push({ pageId, title, bodies });
  }
  return pages;
}

integration("page reads keep linear work and bounded response costs across statistics changes", async t => {
  const pg = await isolatedPostgres("page_read_cost");
  t.after(() => pg.close());
  const { client } = pg;
  // This database belongs to this test. Control when the planner learns the
  // new space exists, independent of background autovacuum timing.
  for (const table of tables) await client.query(`ALTER TABLE ${table} SET (autovacuum_enabled=false)`);
  await client.query("SET statement_timeout='10s'");
  await seed(client, randomUUID(), [2_000]);
  await client.query(analyze);
  const spaceId = randomUUID();
  const pages = await seed(client, spaceId, [595, 2_000, ...Array(19).fill(32)]);

  for (const statistics of ["stale", "fresh"]) {
    if (statistics === "fresh") await client.query(analyze);
    for (const count of [1, 2, 20, 21]) {
      const batch = pages.slice(0, count);
      const blocks = batch.reduce((total, page) => total + page.bodies.length, 0);
      const ids = batch.map(p => p.pageId);
      // Charge one round trip per 20 pages, with a fixed allowance per page
      // and linear work per block. Bytes reflect this fixture's short prose.
      const budget = (query, rows, receivedBytes) => ({
        queries: Array(Math.ceil(count / 20)).fill(query), rows, receivedBytes,
        rowWork: 256 * count + 24 * blocks,
        bufferAccesses: 128 * count + 20 * blocks,
      });
      const check = async (limits, read) => {
        const { result, cost, wallUs } = await checkReadBudget(client, limits, read);
        t.diagnostic(JSON.stringify({ statistics, count, blocks, query: limits.queries[0], ...cost, wallUs }));
        return result;
      };
      if (count === 1) {
        const actual = await check(budget("page_blocks_active_read_v2", blocks, 512 + 256 * blocks),
          tx => readActivePageBlocks(tx, spaceId, ids[0]));
        assert.deepEqual(actual.map(row => row.body), batch[0].bodies);
      }
      const bodies = await check(budget("page_blocks_active_batch_read_v3", count, 512 * count + 24 * blocks),
        tx => assemblePageHeadBodies(tx, spaceId, ids));
      const titles = await check(budget("page_block_titles_at_revision_v1", count, 512 * count),
        tx => readBlockPageTitlesAtRevisions(tx, spaceId, ids.map(page_id => ({ page_id, head_revision: 1 }))));
      for (const page of batch) {
        assert.equal(bodies.get(page.pageId), page.bodies.join("\n\n") + "\n");
        assert.equal(titles.get(page.pageId), page.title);
      }
    }
  }
});
