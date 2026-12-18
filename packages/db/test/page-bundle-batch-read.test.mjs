import assert from "node:assert/strict";
import test from "node:test";
import {
  executeHumanMemoryContextInTx,
  executeOpenBundleEditsAndPagesInTx,
  planOpenBundlePageBatchTargets,
  readBundlePagesInTx,
  readHumanOpenBundleGateAndEditsInTx,
  readHumanOpenBundleGateInTx,
} from "../dist/page-bundle-batch-read.js";
import { listConversationCursorTrailCandidatePageIdsInTx } from "../dist/page-cursor-trail.js";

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
      if (q.name === "page_bundle_pages_batch_read_v1") {
        const [, ids, revs, isBlocks, isHead, isExplicit, isAlwaysPrev, autoDiffConv] = q.values;
        const headInFlow = new Map();
        for (let i = 0; i < ids.length; i += 1) {
          if (!isHead[i]) continue;
          const r = revTable.get(`${ids[i]}:${revs[i]}`);
          if (r && autoDiffConv && r.conversation_ids.includes(autoDiffConv)) headInFlow.set(ids[i], true);
        }
        const revisions_json = [];
        const blocks_json = [];
        const blockIdxByKey = new Map();
        const ensureBlock = (key, body) => {
          let idx = blockIdxByKey.get(key);
          if (idx === undefined) {
            idx = blocks_json.length;
            blocks_json.push(body);
            blockIdxByKey.set(key, idx);
          }
          return idx;
        };
        const block_layouts_json = [];
        for (let i = 0; i < ids.length; i += 1) {
          const keep = isHead[i] || isExplicit[i] || isAlwaysPrev[i] || Boolean(headInFlow.get(ids[i]));
          if (!keep) continue;
          const key = `${ids[i]}:${revs[i]}`;
          const r = revTable.get(key);
          if (!r) continue;
          const manifest = isBlocks[i] && !isHead[i] && r.kind !== "suggestion" ? manifests.get(key) : undefined;
          revisions_json.push({ ...r, body: (!isBlocks[i] || r.kind === "suggestion" || (!isHead[i] && !manifest)) ? r.body : null });
          if (isBlocks[i] && isHead[i] && r.kind !== "suggestion") {
            block_layouts_json.push({
              page_id: ids[i],
              revision: String(revs[i]),
              indices: [
                ensureBlock("b-shared:1", "# Release Handbook"),
                ensureBlock("b-status:3", "Status v3"),
              ],
            });
          }
          if (manifest) {
            const indices = [];
            for (const bid of manifest.order_checkpoint_json) {
              const brev = manifest.block_revisions_json[bid];
              const bkey = `${bid}:${brev}`;
              indices.push(ensureBlock(bkey, blockBodies.get(bkey)));
            }
            block_layouts_json.push({
              page_id: manifest.container_id,
              revision: String(manifest.revision),
              indices,
            });
          }
        }
        return [{ revisions_json, blocks_json, block_layouts_json }];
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

  // Exactly 1 SQL query total (revisions + active head blocks + manifests + deduplicated block bodies).
  assert.deepEqual(queries.map((q) => q.name), ["page_bundle_pages_batch_read_v1"]);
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

test("planOpenBundlePageBatchTargets prioritizes newest tail edits over UUID order", () => {
  const messageOrderIds = [];
  const edits = [];
  for (let i = 0; i < 16; i += 1) {
    const id = i === 15 ? "ffff-newest-msg" : `${String(i).padStart(4, "0")}-older-msg`;
    messageOrderIds.push(id);
    const rev = 400 + i * 2;
    edits.push({
      messageId: id,
      pageId: "pg-handbook",
      title: "Release Handbook",
      revisions: [{ revision: rev, basedOnRevision: rev - 1 }],
    });
  }
  edits.sort((a, b) => a.messageId.localeCompare(b.messageId));
  const planned = planOpenBundlePageBatchTargets({
    edits,
    messageOrderIds,
    inlineEmbedPageIds: [],
    inlineChipOnlyPageIds: ["pg-chip", "pg-handbook"],
    trailBlockPageIds: [],
    trailEditedPageIds: [],
    linkedCandidates: [],
    maxDocuments: 16,
    maxRevisions: 24,
    maxSummaries: 24,
    maxLinkedPages: 12,
  });
  assert.deepEqual(planned.documentPageIds, ["pg-handbook"]);
  assert.deepEqual(planned.summaryPageIds, ["pg-chip"]);
  assert.deepEqual(planned.revisions.slice(0, 2), [
    { pageId: "pg-handbook", revision: 429 },
    { pageId: "pg-handbook", revision: 430 },
  ]);
});

test("executeOpenBundleEditsAndPagesInTx reuses preloaded tree from readEdits and fails closed on revision mismatch", async () => {
  let loadTreeCalls = 0;
  const treeById = new Map([
    ["pg-embed", { page_id: "pg-embed", title: "Embedded", head_revision: 2, storage_mode: "legacy" }],
    ["pg-edited", { page_id: "pg-edited", title: "Edited", head_revision: 4, storage_mode: "legacy" }],
  ]);
  const tx = {
    query: async (q) => {
      if (q.name === "page_bundle_pages_batch_read_v1") {
        return [{
          revisions_json: q.values[1].map((pageId, idx) => ({
            page_id: pageId,
            revision: Number(q.values[2][idx]),
            kind: "edit",
            body: `Body ${pageId}@${q.values[2][idx]}`,
            authors_json: [],
            conversation_ids: ["ch-1"],
            based_on_revision: Number(q.values[2][idx]) - 1 || null,
            created_at: "2026-12-15T00:00:00.000Z",
          })),
          blocks_json: [],
          block_layouts_json: [],
        }];
      }
      throw new Error(`unexpected query: ${q.name}`);
    },
  };

  const runCombined = (expectedContentRevision) => executeOpenBundleEditsAndPagesInTx({
    tx,
    spaceId: "sp-1",
    conversationId: "ch-1",
    agentMessageIds: ["m-1"],
    expectedContentRevision,
    staticCandidateIds: ["pg-embed"],
    messageOrderIds: ["m-1"],
    inlineEmbedPageIds: ["pg-embed"],
    inlineChipOnlyPageIds: [],
    trailBlockPageIds: [],
    trailEditedPageIds: [],
    linkedCandidates: [],
    maxDocuments: 16,
    maxRevisions: 24,
    maxSummaries: 24,
    maxLinkedPages: 12,
    readEdits: async () => ({
      spaceId: "sp-1",
      edits: [{ messageId: "m-1", pageId: "pg-edited", title: "Edited", revisions: [{ revision: 4, basedOnRevision: 3 }] }],
      contentAuthority: { protocolVersion: 1, contentRevision: 9 },
      treeById,
    }),
    loadTree: async () => {
      loadTreeCalls += 1;
      return treeById;
    },
    summaryOf: makeSummary,
    revisionInfoOf: makeRevInfo,
  });

  // Matching contentRevision: returns edits + edited doc + embed doc with ZERO extra loadTree calls.
  const matched = await runCombined(9);
  assert.equal(loadTreeCalls, 0);
  assert.equal(matched.pageEdits?.edits.length, 1);
  assert.equal(matched.pageDocuments["pg-edited"]?.body, "Body pg-edited@4");
  assert.equal(matched.pageRevisions["pg-edited:3"]?.body, "Body pg-edited@3");
  assert.equal(matched.pageDocuments["pg-embed"]?.body, "Body pg-embed@2");

  // Mismatched contentRevision: omits pageEdits and edit-derived docs while still returning inline embeds.
  const mismatched = await runCombined(8);
  assert.equal(loadTreeCalls, 0);
  assert.equal(mismatched.pageEdits, undefined);
  assert.equal(mismatched.pageDocuments["pg-edited"], undefined);
  assert.equal(mismatched.pageDocuments["pg-embed"]?.body, "Body pg-embed@2");
  // Inaccessible staticCandidateIds already checked by readEdits must NOT trigger a second loadTree call.
  const withMissing = await executeOpenBundleEditsAndPagesInTx({
    tx, spaceId: "sp-1", conversationId: "ch-1", agentMessageIds: ["m-1"], expectedContentRevision: 9,
    staticCandidateIds: ["pg-embed", "pg-missing"], messageOrderIds: ["m-1"],
    inlineEmbedPageIds: ["pg-embed", "pg-missing"], inlineChipOnlyPageIds: [], trailBlockPageIds: [],
    trailEditedPageIds: [], linkedCandidates: [], maxDocuments: 16, maxRevisions: 24, maxSummaries: 24, maxLinkedPages: 12,
    readEdits: async () => ({
      spaceId: "sp-1", edits: [], contentAuthority: { protocolVersion: 1, contentRevision: 9 },
      treeById, checkedIds: new Set(["pg-embed", "pg-missing"]),
    }),
    loadTree: async () => { loadTreeCalls += 1; return treeById; },
    summaryOf: makeSummary, revisionInfoOf: makeRevInfo,
  });
  assert.equal(loadTreeCalls, 0);
  assert.equal(withMissing.pageDocuments["pg-missing"], undefined);
});

test("listConversationCursorTrailCandidatePageIdsInTx queries distinct non-unlinked page IDs", async () => {
  const seen = [];
  const ids = await listConversationCursorTrailCandidatePageIdsInTx({
    query: async (q) => {
      seen.push(q);
      return [{ page_id: "pg-1" }, { page_id: "pg-2" }];
    },
  }, { spaceId: "sp-1", conversationId: "ch-1" });
  assert.deepEqual(ids, ["pg-1", "pg-2"]);
  assert.equal(seen.length, 1);
  assert.equal(seen[0].name, "page_cursor_trail_candidate_pages_v1");
});

test("executeHumanMemoryContextInTx resolves empty channels in 1 SQL query with zero tree/trail queries", async () => {
  const seen = [];
  let loadTreeCalls = 0;
  let loadTrailCalls = 0;
  const emptyResult = await executeHumanMemoryContextInTx({
    tx: {
      query: async (q) => {
        seen.push(q.name);
        return [{ role: "member", channel_authorized: true, links_json: [], trail_page_ids: [] }];
      },
    },
    spaceId: "sp-1",
    conversationId: "ch-plain",
    userId: "u1",
    maxLinks: 200,
    maxTrailCandidatePages: 500,
    onRole: (role, ok) => {
      assert.equal(role, "member");
      assert.equal(ok, true);
    },
    loadTree: async () => { loadTreeCalls += 1; return []; },
    pageMetaOf: () => ({ title: "", headRevision: 1 }),
    loadTrail: async () => { loadTrailCalls += 1; return []; },
    mapLink: (row) => row,
  });
  assert.deepEqual(seen, ["page_conversation_memory_context_seed_v1"]);
  assert.equal(loadTreeCalls, 0);
  assert.equal(loadTrailCalls, 0);
  assert.deepEqual(emptyResult, { spaceId: "sp-1", entries: [], links: [] });
});

test("readHumanOpenBundleGateInTx returns role, channel capability, contentRevision, and editedIds in 1 SQL query", async () => {
  const seen = [];
  const gate = await readHumanOpenBundleGateInTx({
    query: async (q) => {
      seen.push(q.name);
      return [{ role: "owner", channel_authorized: true, content_revision: "12", edited_ids: ["pg-1"] }];
    },
  }, { spaceId: "sp-1", conversationId: "ch-1", userId: "u1", maxLinks: 200 });
  assert.deepEqual(seen, ["page_open_bundle_human_gate_v2"]);
  assert.deepEqual(gate, { role: "owner", channelAuthorized: true, contentRevision: 12, editedIds: ["pg-1"], treeRows: [] });
});

test("readHumanOpenBundleGateAndEditsInTx combines gate, tree rows, and message edit attribution into 1 SQL query", async () => {
  const seen = [];
  let capturedValues = null;
  const gate = await readHumanOpenBundleGateAndEditsInTx({
    query: async (q) => {
      seen.push(q.name);
      capturedValues = q.values;
      return [{
        role: "owner",
        channel_authorized: true,
        content_revision: "15",
        edited_ids: ["pg-1"],
        tree_rows_json: [],
        edit_rows_json: [{
          message_id: "m-1",
          page_id: "pg-1",
          revision: "2",
          based_on_revision: "1",
          result_kind: null,
          result_text: null,
          cursor_anchor_json: null,
        }],
      }];
    },
  }, {
    spaceId: "sp-1",
    conversationId: "ch-1",
    userId: "u1",
    maxLinks: 200,
    staticCandidateIds: ["pg-2"],
    agentMessageIds: ["m-1"],
    maxEditRevisions: 500,
  });
  assert.deepEqual(seen, ["page_open_bundle_human_gate_edits_v1"]);
  assert.deepEqual(capturedValues, ["sp-1", "ch-1", "u1", 200, ["pg-2"], 5001, ["m-1"], 501]);
  assert.equal(gate.contentRevision, 15);
  assert.deepEqual(gate.editedIds, ["pg-1"]);
  assert.equal(gate.editRows.length, 1);
  assert.equal(gate.editRows[0].message_id, "m-1");
});
