import assert from "node:assert/strict";
import test from "node:test";
import { readBundlePagesInTx } from "../dist/page-bundle-batch-read.js";

function makeSummary(row) {
  return {
    pageId: row.page_id,
    spaceId: "sp-1",
    parentPageId: null,
    title: row.title,
    position: "a0",
    accessMode: "open",
    headRevision: Number(row.head_revision),
    version: 1,
    createdAt: "2026-12-15T00:00:00.000Z",
    updatedAt: "2026-12-15T00:00:00.000Z",
  };
}

function makeRevInfo(rev) {
  return {
    revision: Number(rev.revision),
    kind: rev.kind,
    authors: rev.authors_json ?? [],
    conversationIds: rev.conversation_ids ?? [],
    basedOnRevision: rev.based_on_revision === null ? null : Number(rev.based_on_revision),
    createdAt: String(rev.created_at),
  };
}

test("readBundlePagesInTx batches head docs, historical blocks revisions, auto-diff baselines, and summaries in minimal queries", async () => {
  const queries = [];
  const blockBodies = new Map([
    ["b-shared:1", "# Release Handbook"],
    ["b-status:1", "Status v1"],
    ["b-status:2", "Status v2"],
    ["b-status:3", "Status v3"],
  ]);
  const manifests = new Map([
    ["pg-blocks:1", { container_id: "pg-blocks", revision: 1, order_checkpoint_json: ["b-shared", "b-status"], block_revisions_json: { "b-shared": 1, "b-status": 1 } }],
    ["pg-blocks:2", { container_id: "pg-blocks", revision: 2, order_checkpoint_json: ["b-shared", "b-status"], block_revisions_json: { "b-shared": 1, "b-status": 2 } }],
  ]);
  const revTable = new Map([
    ["pg-blocks:1", { page_id: "pg-blocks", revision: 1, kind: "edit", body: null, authors_json: [], conversation_ids: ["ch-1"], based_on_revision: null, created_at: "2026-12-15T00:00:00.000Z" }],
    ["pg-blocks:2", { page_id: "pg-blocks", revision: 2, kind: "edit", body: null, authors_json: [], conversation_ids: ["ch-1"], based_on_revision: 1, created_at: "2026-12-15T00:01:00.000Z" }],
    ["pg-blocks:3", { page_id: "pg-blocks", revision: 3, kind: "edit", body: null, authors_json: [], conversation_ids: ["ch-1"], based_on_revision: 2, created_at: "2026-12-15T00:02:00.000Z" }],
    ["pg-legacy:1", { page_id: "pg-legacy", revision: 1, kind: "edit", body: "# Spec\n\nOld", authors_json: [], conversation_ids: ["ch-other"], based_on_revision: null, created_at: "2026-12-15T00:00:00.000Z" }],
    ["pg-legacy:2", { page_id: "pg-legacy", revision: 2, kind: "edit", body: "# Spec\n\nCurrent", authors_json: [], conversation_ids: ["ch-other"], based_on_revision: 1, created_at: "2026-12-15T00:01:00.000Z" }],
  ]);
  const tx = {
    query: async (q) => {
      queries.push(q);
      if (q.name === "page_revisions_bundle_batch_read_v1") {
        const [, ids, revs] = q.values;
        return ids.map((id, idx) => revTable.get(`${id}:${revs[idx]}`)).filter(Boolean);
      }
      if (q.name === "page_blocks_active_batch_read_v2") {
        return [
          { container_id: "pg-blocks", body: "# Release Handbook" },
          { container_id: "pg-blocks", body: "Status v3" },
        ];
      }
      if (q.name === "page_container_revision_targets_batch_read_v1") {
        const [, ids, revs] = q.values;
        return ids.map((id, idx) => manifests.get(`${id}:${revs[idx]}`)).filter(Boolean);
      }
      if (q.name === "page_block_revisions_lookup_v1") {
        const [, blockIds, blockRevs] = q.values;
        // Shared block `b-shared:1` must only be requested ONCE across revisions 1 and 2.
        assert.equal(blockIds.filter((id) => id === "b-shared").length, 1);
        return blockIds.map((id, idx) => ({
          block_id: id,
          revision: Number(blockRevs[idx]),
          body: blockBodies.get(`${id}:${blockRevs[idx]}`),
        }));
      }
      throw new Error(`Unexpected query: ${q.name}`);
    },
  };

  const treeById = new Map([
    ["pg-blocks", { page_id: "pg-blocks", title: "Release Handbook", head_revision: 3, storage_mode: "blocks" }],
    ["pg-legacy", { page_id: "pg-legacy", title: "Spec", head_revision: 2, storage_mode: "legacy" }],
    ["pg-chip", { page_id: "pg-chip", title: "Chip Only", head_revision: 5, storage_mode: "blocks" }],
  ]);

  const result = await readBundlePagesInTx({
    tx,
    spaceId: "sp-1",
    treeById,
    documentPageIds: ["pg-blocks", "pg-legacy", "pg-restricted"],
    summaryPageIds: ["pg-chip", "pg-restricted"],
    revisions: [
      { pageId: "pg-blocks", revision: 1 },
      { pageId: "pg-blocks", revision: 3 }, // Head already in pageDocuments -> must not duplicate in pageRevisions
      { pageId: "pg-restricted", revision: 1 }, // Inaccessible -> fail closed
    ],
    alwaysPrevRevisionPageIds: new Set(["pg-blocks"]),
    autoDiffConversationId: "ch-1",
    maxRevisions: 24,
    summaryOf: makeSummary,
    revisionInfoOf: makeRevInfo,
  });

  // Exactly 4 SQL queries total (batch revisions + active head blocks + batch manifests + deduplicated block bodies).
  assert.deepEqual(queries.map((q) => q.name), [
    "page_revisions_bundle_batch_read_v1",
    "page_blocks_active_batch_read_v2",
    "page_container_revision_targets_batch_read_v1",
    "page_block_revisions_lookup_v1",
  ]);
  assert.equal(result.pageDocuments["pg-blocks"]?.body, "# Release Handbook\n\nStatus v3\n");
  assert.equal(result.pageDocuments["pg-legacy"]?.body, "# Spec\n\nCurrent");
  assert.equal(result.pageDocuments["pg-restricted"], undefined);
  // Explicit rev 1 + auto-diff head-1 rev 2 assembled; head rev 3 omitted; pg-legacy rev 1 omitted (different conversation & not alwaysPrev).
  assert.deepEqual(Object.keys(result.pageRevisions).sort(), ["pg-blocks:1", "pg-blocks:2"]);
  assert.equal(result.pageRevisions["pg-blocks:1"]?.body, "# Release Handbook\n\nStatus v1\n");
  assert.equal(result.pageRevisions["pg-blocks:2"]?.body, "# Release Handbook\n\nStatus v2\n");
  // Chip summary returned for accessible page only.
  assert.deepEqual(result.summaries, [{ pageId: "pg-chip", title: "Chip Only", headRevision: 5 }]);
});
