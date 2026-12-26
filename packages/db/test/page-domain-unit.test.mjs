import assert from "node:assert/strict";
import test from "node:test";
import { PAGE_BODY_SAFETY_MAX_BYTES } from "@xmatrix/protocol";
import {
  assemblePageHeadBodies,
  planPageBlockDiff,
  splitAndVerifyPageBlocks,
} from "../dist/page-block-storage.js";
import {
  executeHumanMemoryContextInTx,
  executeOpenBundleEditsAndPagesInTx,
  planOpenBundlePageBatchTargets,
  readBundlePagesInTx,
  readHumanOpenBundleGateAndEditsInTx,
  readHumanOpenBundleGateInTx,
} from "../dist/page-bundle-batch-read.js";
import {
  namedPageBody,
  pageBody,
  PageControlError,
  pagePositionBetween,
  pageTitle,
  PostgresPageRepository,
  renamedPageBody,
} from "../dist/page-control.js";
import {
  formatCursorTrailActorName,
  listConversationCursorTrailCandidatePageIdsInTx,
} from "../dist/page-cursor-trail.js";
import { migratedPageId, revisedDraft, validDraft } from "../dist/page-migration.js";
import {
  baseRevisionForChange,
  buildPageRecentChangeEntries,
  clampRecentChangesLimit,
} from "../dist/page-recent-changes.js";
import { passageBasis } from "@xmatrix/protocol/page-document";
import { openDocumentCrdt } from "../dist/document-crdt.js";
import { bindPageComment } from "../dist/page-comments.js";
import { assertControlError, makeRoutedDb } from "./unit-helpers.fixture.mjs";
import { activePlacementRow, recordingDatabase } from "./recording-database.fixture.mjs";

// ── Page title, body size, and fractional positions ───────────────────────────

test("pageTitle, namedPageBody, renamedPageBody, pageBody, and pagePositionBetween enforce invariants", () => {
  assert.throws(
    () => pageTitle("![image.png](xmatrix:page-media/7e8316e96f600ffaa6624f95ffb3cae2ae566c289906bf5bc7c7156b17f23378.png)"),
    /invalid_page_title|must contain text/u,
  );
  assert.equal(pageTitle("![icon.png](xmatrix:page-media/a.png) Mobile Head Paper"), "Mobile Head Paper");

  const imageHeading = "# ![image.png](xmatrix:page-media/7e8316e9.png)\n\n## 现状\n已修复。\n";
  assert.equal(namedPageBody(imageHeading, "移动端顶栏纸面"), `# 移动端顶栏纸面\n\n${imageHeading}`);
  assert.equal(renamedPageBody(imageHeading, "移动端顶栏纸面"), `# 移动端顶栏纸面\n\n${imageHeading}`);
  assert.equal(renamedPageBody("# Old Title\n\nBody\n", "New Title"), "# New Title\n\nBody\n");

  const over256KiB = `# Big Page\n\n${"页".repeat(100_000)}\n`;
  assert.ok(Buffer.byteLength(over256KiB, "utf8") > 256 * 1024);
  assert.equal(pageBody(over256KiB), over256KiB);
  const overSafety = "页".repeat(Math.floor(PAGE_BODY_SAFETY_MAX_BYTES / 3) + 1);
  assert.ok(overSafety.length < PAGE_BODY_SAFETY_MAX_BYTES && Buffer.byteLength(overSafety, "utf8") > PAGE_BODY_SAFETY_MAX_BYTES);
  assert.throws(
    () => pageBody(overSafety),
    (e) => e instanceof PageControlError && e.code === "page_body_too_large" && e.status === 413,
  );

  let before = null;
  const keys = Array.from({ length: 50 }, () => (before = pagePositionBetween(before, null)));
  assert.deepEqual([...keys].sort(), keys);
  const middle = pagePositionBetween(keys[3], keys[4]);
  assert.ok(middle > keys[3] && middle < keys[4]);
  assert.ok(keys.every((k) => !k.endsWith("0")));
  assert.ok(pagePositionBetween(null, keys[0]) < keys[0]);
});

// ── Page migration draft validation ───────────────────────────────────────────

test("page migration draft validation, revision dropping, and stable UUID-v5 page IDs", async () => {
  const mkPage = (key, parentKey, sources = []) => ({ key, parentKey, title: `Title ${key}`, body: `# ${key}\n`, sources });
  for (const bad of [[mkPage("b", "a"), mkPage("a", null)], [mkPage("a", null), mkPage("a", null)], []]) {
    assert.throws(() => validDraft({ pages: bad }), (e) => e.code === "invalid_page_migration_draft");
  }
  assert.deepEqual(validDraft({ pages: [mkPage("a", null, ["c", "c"])] }).pages[0].sources, ["c"]);

  const draft = validDraft({ pages: [mkPage("a", null), mkPage("b", "a"), mkPage("c", "b"), mkPage("d", null)] });
  const revised = revisedDraft(draft, new Set(["b"]), { d: "Renamed" });
  assert.deepEqual(
    revised.pages.map((p) => [p.key, p.parentKey, p.title]),
    [["a", null, "Title a"], ["c", "a", "Title c"], ["d", null, "Renamed"]],
  );

  const id = await migratedPageId("space-1", "relay");
  assert.match(id, /^[0-9a-f]{8}-[0-9a-f]{4}-5[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/u);
  assert.equal(id, await migratedPageId("space-1", "relay"));
  assert.notEqual(id, await migratedPageId("space-2", "relay"));
});

// ── Recent changes ────────────────────────────────────────────────────────────

test("page recent changes clamping, base revision, and per-revision glimpse computation", () => {
  for (const [input, expected] of [[undefined, 12], [Number.NaN, 12], [0, 1], [-5, 1], [7.8, 7], [200, 25]]) {
    assert.equal(clampRecentChangesLimit(input), expected);
  }
  assert.equal(baseRevisionForChange({ revision: 1, basedOnRevision: null }), null);
  assert.equal(baseRevisionForChange({ revision: 4, basedOnRevision: null }), 3);
  assert.equal(baseRevisionForChange({ revision: 5, basedOnRevision: 2 }), 2);

  const bodies = new Map([
    [1, "# Design\n\n## Lists\n\nOld bullet.\n\n## Mobile\n\nKeep steady.\n"],
    [2, "# Design\n\n## Lists\n\nNew bullet with Recent view.\n\n## Mobile\n\nKeep steady.\n"],
    [3, "# Design\n\n## Lists\n\nNew bullet with Recent view.\n\n## Mobile\n\nKeep steady.\nExtra mobile rule.\n"],
  ]);
  const revisions = [
    {
      revision: 3, kind: "edit", authors: [{ kind: "agent", id: "antigravity:1", label: "antigravity" }],
      conversationIds: ["ch-1"], basedOnRevision: 2, createdAt: "2026-12-11T00:30:00.000Z",
      result: { kind: "shipped", text: "Added mobile rule" },
    },
    {
      revision: 2, kind: "edit", authors: [{ kind: "user", id: "u-1", label: "Daniel" }],
      conversationIds: [], basedOnRevision: 1, createdAt: "2026-12-11T00:20:00.000Z",
    },
  ];
  const entries = buildPageRecentChangeEntries(revisions, bodies);
  assert.equal(entries.length, 2);
  assert.equal(entries[0].revision, 3);
  assert.equal(entries[0].basedOnRevision, 2);
  assert.deepEqual(entries[0].result, { kind: "shipped", text: "Added mobile rule" });
  assert.deepEqual([entries[0].addedLines, entries[0].removedLines], [1, 0]);
  assert.deepEqual([entries[0].glimpses[0].blockId, entries[0].glimpses[0].section, entries[0].glimpses[0].kind], ["mobile", "Mobile", "added"]);
  assert.deepEqual([entries[1].revision, entries[1].addedLines, entries[1].removedLines], [2, 1, 1]);
  assert.deepEqual([entries[1].glimpses[0].blockId, entries[1].glimpses[0].kind], ["lists", "changed"]);

  const capped = buildPageRecentChangeEntries(revisions, bodies, 0);
  assert.deepEqual([capped[0].glimpses.length, capped[0].truncatedGlimpses, capped[0].addedLines], [0, 1, 1]);
});

// ── Cursor trail formatting and nested Memory context ─────────────────────────

test("formatCursorTrailActorName and nested Memory cursor trail access inheritance", async () => {
  const cases = [
    [{ actorKind: "agent", actorId: "f1cc47d9-344c-7d46-ad7d-49bb23804093:2", actorName: "antigravity" }, "antigravity:2"],
    [{ actorKind: "agent", actorId: "f1cc47d9-344c-7d46-ad7d-49bb23804093:2", actorName: "antigravity:2" }, "antigravity:2"],
    [{ actorKind: "agent", actorId: "legacy-agent-id", actorName: "claude" }, "claude"],
    [{ actorKind: "agent", actorId: "f1cc47d9-344c-7d46-ad7d-49bb23804093:3", actorName: "" }, "f1cc47d9-344c-7d46-ad7d-49bb23804093:3"],
    [{ actorKind: "user", actorId: "user-123", actorName: "Daniel" }, "Daniel"],
  ];
  for (const [arg, expected] of cases) assert.equal(formatCursorTrailActorName(arg), expected);

  const now = "2026-12-15T00:00:00.000Z";
  const input = { requestId: "req-trail", spaceId: "space-1", conversationId: "flow-1", principal: { kind: "user", id: "reader" } };
  const sampleTrailRow = { event_id: "read", conversation_id: "flow-1", page_id: "child", actor_kind: "user", actor_id: "reader", actor_name: "Reader", verb: "read", revision: "3", base_revision: null, created_at: now };
  const nestedPages = ({ trail = true, restricted = false } = {}) => new PostgresPageRepository(makeRoutedDb({
    space_placement_resolve_v1: [activePlacementRow()],
    page_actor_member_v1: [{ role: "member" }],
    channel_capability_message_content_read_v3: [{ ok: true, allowed: true, channel_id: "flow-1", space_id: "space-1", mode: "open" }],
    page_conversation_memory_context_seed_v6: [{
      role: "member", channel_authorized: true,
      links_json: [{ page_id: "child", conversation_id: "flow-1", link_id: "link", source: "explicit", created_at: now, last_seen_at: now, resolved_at: null }],
      trail_rows_json: trail ? [sampleTrailRow] : [],
      tree_rows_json: [
        { page_id: "parent", parent_page_id: null, access_mode: restricted ? "restricted" : "open", actor_access: null, is_governance: false, title: null, has_mirrored_body: false, updated_at: null, head_revision: "1" },
        { page_id: "child", parent_page_id: "parent", access_mode: "open", actor_access: null, is_governance: false, title: "Child", has_mirrored_body: true, updated_at: now, published_at: null, head_revision: "4" },
      ],
    }],
    page_cursor_trail_candidate_pages_v1: trail ? [{ page_id: "child" }] : [],
    page_chain_access_v6: ({ values }) => {
      assert.deepEqual(values.slice(2), [["child"], ["child"]]);
      return [
        { page_id: "parent", parent_page_id: null, access_mode: restricted ? "restricted" : "open", actor_access: null, title: null, updated_at: null, head_revision: "1" },
        { page_id: "child", parent_page_id: "parent", access_mode: "open", actor_access: null, title: "Child", updated_at: now, published_at: null, head_revision: "4" },
      ];
    },
    page_cursor_trail_list_by_conversation_v1: ({ values }) => {
      assert.deepEqual(values[2], ["child"]);
      return [sampleTrailRow];
    },
  }, (q) => { throw new Error(`Unexpected query ${q.name}`); }));

  const pages = nestedPages();
  const { entries } = await pages.conversationCursorTrail(input);
  assert.deepEqual(entries.map(({ pageId, pageTitle, headRevision }) => [pageId, pageTitle, headRevision]), [["child", "Child", 4]]);
  assert.deepEqual((await pages.readConversationMemoryContext(input)).entries, entries);

  const noTrail = await nestedPages({ trail: false }).readConversationMemoryContext(input);
  assert.deepEqual(noTrail.entries, []);
  assert.deepEqual(noTrail.links.map((l) => l.pageId), ["child"]);

  const hidden = await nestedPages({ restricted: true }).readConversationMemoryContext(input);
  assert.deepEqual({ entries: hidden.entries, links: hidden.links }, { entries: [], links: [] });
});

// ── Conversation page edits authority ─────────────────────────────────────────

test("conversationPageEdits reads content_revision before edits, handles concurrent window races, and rejects invalid windows", async () => {
  const PAGE_ROW = {
    page_id: "page-1", parent_page_id: null, access_mode: "open", head_revision: 2,
    agent_suggest_only: false, has_mirrored_body: true, title: "Spec", position: "a",
    updated_at: "2026-12-14T00:00:00.000Z", version: 1, published_at: null, public_id: null,
    public_slug: null, public_history_enabled: false, summary: null, summary_revision: null,
    summary_at: null, actor_access: null, is_governance: false,
  };
  const editRow = (rev = "2") => ({
    message_id: "msg-1", page_id: "page-1", revision: rev, based_on_revision: "1",
    result_kind: null, result_text: null, cursor_anchor_json: null,
  });

  for (const [label, messageIds, withEdits, contentRevision] of [
    ["empty messageIds", [], false, 4],
    ["no linked edits", ["msg-1"], false, 5],
    ["matched edits", ["msg-1"], true, 7],
  ]) {
    const queryOrder = [];
    const repo = new PostgresPageRepository(recordingDatabase((q) => {
      queryOrder.push(q.name);
      if (q.name === "space_placement_resolve_v1") return [activePlacementRow()];
      if (q.name === "page_open_bundle_human_gate_v2") {
        return [{ role: "owner", channel_authorized: true, content_revision: String(contentRevision), edited_ids: withEdits ? ["page-1"] : [], tree_rows_json: withEdits ? [PAGE_ROW] : [] }];
      }
      if (q.name === "page_tree_access_v7" || q.name === "page_chain_access_v6") return [PAGE_ROW];
      if (q.name === "page_message_edits_v7") return [{ content_revision: String(contentRevision), edited_ids: withEdits ? ["page-1"] : [], rows_json: [editRow()] }];
      return [];
    }));
    const result = await repo.conversationPageEdits({
      requestId: `req-${label}`, spaceId: "space-1", conversationId: "channel-1", messageIds, principal: { kind: "user", id: "user-1" },
    });
    assert.deepEqual(result.contentAuthority, { protocolVersion: 1, contentRevision }, label);
    const gateIdx = queryOrder.indexOf("page_open_bundle_human_gate_v2");
    const editsIdx = queryOrder.indexOf("page_message_edits_v7");
    assert.ok(gateIdx >= 0);
    if (withEdits) {
      assert.equal(result.edits.length, 1);
      assert.ok(editsIdx > gateIdx);
      assert.equal(queryOrder.filter((n) => n === "page_open_bundle_human_gate_v2" || n === "page_message_edits_v7").length, 2);
    } else {
      assert.deepEqual(result.edits, []);
      assert.equal(editsIdx, -1);
    }
  }

  const readAcrossCommits = (snapshots) => {
    let reads = 0;
    return new PostgresPageRepository(makeRoutedDb({
      space_placement_resolve_v1: [activePlacementRow()],
      page_tree_access_v7: [PAGE_ROW],
      page_chain_access_v6: [PAGE_ROW],
      page_open_bundle_human_gate_v2: () => {
        const [revision, ids = ["page-1"]] = snapshots.shift();
        return [{ role: "owner", channel_authorized: true, content_revision: revision, edited_ids: ids, tree_rows_json: ids.length ? [PAGE_ROW] : [] }];
      },
      page_message_edits_v7: () => {
        const [revision, ids = ["page-1"]] = snapshots.shift();
        return [{ content_revision: revision, edited_ids: ids, rows_json: [editRow(String(++reads + 1))] }];
      },
    })).conversationPageEdits({
      requestId: "req-race", spaceId: "space-1", conversationId: "channel-1", messageIds: ["msg-1"], principal: { kind: "user", id: "user-1" },
    });
  };

  const rechecked = await readAcrossCommits([[4], [5], [5]]);
  assert.equal(rechecked.contentAuthority.contentRevision, 5);
  assert.deepEqual(rechecked.edits[0].revisions, [{ revision: 3, basedOnRevision: 1 }]);
  assert.deepEqual((await readAcrossCommits([[4], [4, []]])).edits, []);
  await assertControlError(() => readAcrossCommits([[4], [5], [6]]), { message: /page_edit_window_changed/ });
  await assertControlError(() => readAcrossCommits([["9007199254740993"]]), { message: /invalid_content_revision/ });
});

// ── Page block storage diffing and batch assembly ─────────────────────────────

async function makeStoredBlocks(markdown) {
  const verified = await splitAndVerifyPageBlocks(markdown);
  assert.equal(verified.ok, true);
  return verified.blocks.map((block, index) => ({
    blockId: `blk-${index + 1}`, position: `a${index}`, localSequence: index + 1,
    headingSlug: block.headingSlug, entityVersion: 1, blockKind: block.blockKind,
    contentHash: block.contentHash, body: block.body,
  }));
}

test("planPageBlockDiff preserves untouched blocks, inserts fractionally, rebalances large batches, and handles renames/deletes", async () => {
  // 1. In-place edit preserves untouched IDs
  const before = ["# Design", "Paragraph one stays untouched.", "| Key | Value |\n| --- | --- |\n| a | 1 |", "Paragraph two will change.", "Paragraph three stays untouched."].join("\n\n") + "\n";
  const after = before.replace("Paragraph two will change.", "Paragraph two was edited in place.");
  let nextId = 100;
  const editPlan = planPageBlockDiff(await makeStoredBlocks(before), (await splitAndVerifyPageBlocks(after)).blocks, () => `new-${++nextId}`);
  assert.deepEqual([editPlan.created.length, editPlan.removedBlockIds.length, editPlan.placementUpdates.length, editPlan.edited.length], [0, 0, 0, 1]);
  assert.deepEqual([editPlan.edited[0].blockId, editPlan.edited[0].nextVersion], ["blk-4", 2]);
  assert.deepEqual(editPlan.orderedBlocks, [
    { blockId: "blk-1", revision: 1 }, { blockId: "blk-2", revision: 1 }, { blockId: "blk-3", revision: 1 },
    { blockId: "blk-4", revision: 2 }, { blockId: "blk-5", revision: 1 },
  ]);

  // 2. Fractional insert
  const existingIns = await makeStoredBlocks("# Title\n\nFirst block.\n\nLast block.\n");
  let insId = 0;
  const insPlan = planPageBlockDiff(existingIns, (await splitAndVerifyPageBlocks("# Title\n\nFirst block.\n\nInserted middle block.\n\nLast block.\n")).blocks, () => `ins-${++insId}`);
  assert.deepEqual([insPlan.edited.length, insPlan.removedBlockIds.length, insPlan.placementUpdates.length, insPlan.created.length], [0, 0, 0, 1]);
  assert.equal(insPlan.created[0].blockId, "ins-1");
  assert.ok(insPlan.created[0].position > existingIns[1].position && insPlan.created[0].position < existingIns[2].position);

  // 3. Large batch insert + exhausted key rebalance
  const anchors = await makeStoredBlocks("First\n\nLast\n");
  const middle = Array.from({ length: 1_998 }, (_, i) => `line ${i}`);
  const largeIncoming = await splitAndVerifyPageBlocks(["First", ...middle, "Last"].join("\n\n") + "\n");
  for (const exhausted of [false, true]) {
    const existing = exhausted
      ? [{ ...anchors[0], position: "z".repeat(98) + "A" }, { ...anchors[1], position: "z".repeat(98) + "B" }]
      : anchors;
    const plan = planPageBlockDiff(existing, largeIncoming.blocks);
    assert.equal(plan.placementUpdates.length, exhausted ? 2 : 0);
    assert.equal(plan.created.length, middle.length);
    assert.equal(plan.edited.length, 0);
    assert.deepEqual([plan.orderedBlocks[0], plan.orderedBlocks.at(-1)], [{ blockId: "blk-1", revision: 1 }, { blockId: "blk-2", revision: 1 }]);
    const positions = new Map([...existing, ...plan.created, ...plan.placementUpdates].map((b) => [b.blockId, b.position]));
    const keys = plan.orderedBlocks.map((b) => positions.get(b.blockId));
    assert.ok(keys.every((k, i) => k.length <= 99 && (i === 0 || k > keys[i - 1])));
  }

  // 4. Delete + heading rename
  const delPlan = planPageBlockDiff(
    await makeStoredBlocks("# Title\n\n## Alpha\n\nKeep me.\n\nDelete me.\n"),
    (await splitAndVerifyPageBlocks("# Title\n\n## Alpha Renamed\n\nKeep me.\n")).blocks,
    () => "unused",
  );
  assert.deepEqual([delPlan.created.length, delPlan.edited.length, delPlan.edited[0].blockId, delPlan.edited[0].headingSlug, delPlan.edited[0].placementChanged], [0, 1, "blk-2", "alpha-renamed", true]);
  assert.deepEqual(delPlan.removedBlockIds, ["blk-4"]);
});

test("assemblePageHeadBodies bounds batches by pages and preserves empty pages", async () => {
  const pageIds = Array.from({ length: 51 }, (_, i) => `page-${i + 1}`);
  const calls = [];
  const bodies = await assemblePageHeadBodies({
    async query(q) {
      calls.push(q);
      const batch = q.values[1];
      assert.equal(q.maxRows, batch.length);
      assert.ok(batch.length <= 20);
      return batch.filter((id) => id !== "page-2").map((container_id) => ({ container_id, bodies: [`# ${container_id}`] }));
    },
  }, "space-1", pageIds);
  assert.deepEqual(calls.flatMap((c) => c.values[1]), pageIds);
  assert.equal(calls.length, 3);
  assert.equal(bodies.size, 51);
  assert.deepEqual([bodies.get("page-1"), bodies.get("page-2"), bodies.get("page-51")], ["# page-1\n", "", "# page-51\n"]);
});

// ── Page bundle batch read & gates ────────────────────────────────────────────

const makeSummary = (row) => ({
  pageId: row.page_id, spaceId: "sp-1", parentPageId: null, title: row.title,
  position: "a0", accessMode: "open", headRevision: Number(row.head_revision), version: 1,
  createdAt: "2026-12-15T00:00:00.000Z", updatedAt: "2026-12-15T00:00:00.000Z",
});
const makeRevInfo = (rev) => ({
  revision: Number(rev.revision), kind: rev.kind, authors: rev.authors_json ?? [],
  conversationIds: rev.conversation_ids ?? [],
  basedOnRevision: rev.based_on_revision === null ? null : Number(rev.based_on_revision),
  createdAt: String(rev.created_at),
});

test("readBundlePagesInTx batches head docs, historical block revisions, auto-diff baselines, and summaries in 1 query", async () => {
  const queries = [];
  const blockBodies = new Map([["b-shared:1", "# Release Handbook"], ["b-status:1", "Status v1"], ["b-status:2", "Status v2"], ["b-status:3", "Status v3"]]);
  const manifests = new Map([
    ["pg-blocks:1", { container_id: "pg-blocks", revision: 1, order_checkpoint_json: ["b-shared", "b-status"], block_revisions_json: { "b-shared": 1, "b-status": 1 } }],
    ["pg-blocks:2", { container_id: "pg-blocks", revision: 2, order_checkpoint_json: ["b-shared", "b-status"], block_revisions_json: { "b-shared": 1, "b-status": 2 } }],
  ]);
  const revRow = (page_id, revision, body, conversation_ids, based_on_revision) => ({
    page_id, revision, kind: "edit", body, authors_json: [], conversation_ids, based_on_revision, created_at: `2026-12-15T00:0${revision - 1}:00.000Z`,
  });
  const revTable = new Map([
    ["pg-blocks:1", revRow("pg-blocks", 1, null, ["ch-1"], null)],
    ["pg-blocks:2", revRow("pg-blocks", 2, null, ["ch-1"], 1)],
    ["pg-blocks:3", revRow("pg-blocks", 3, null, ["ch-1"], 2)],
    ["pg-legacy:1", revRow("pg-legacy", 1, "# Spec\n\nOld", ["ch-other"], null)],
    ["pg-legacy:2", revRow("pg-legacy", 2, "# Spec\n\nCurrent", ["ch-other"], 1)],
  ]);
  const tx = {
    async query(q) {
      queries.push(q);
      assert.equal(q.name, "page_bundle_pages_batch_read_v2");
      const [, ids, revs, isBlocks, isHead, isExplicit, isAlwaysPrev, autoDiffConv] = q.values;
      const headInFlow = new Map();
      ids.forEach((id, i) => {
        if (isHead[i] && autoDiffConv && revTable.get(`${id}:${revs[i]}`)?.conversation_ids.includes(autoDiffConv)) headInFlow.set(id, true);
      });
      const revisions_json = [], blocks_json = [], block_layouts_json = [], idxByKey = new Map();
      const ensureBlock = (key, body) => {
        if (!idxByKey.has(key)) { idxByKey.set(key, blocks_json.length); blocks_json.push(body); }
        return idxByKey.get(key);
      };
      for (let i = 0; i < ids.length; i += 1) {
        if (!(isHead[i] || isExplicit[i] || isAlwaysPrev[i] || headInFlow.get(ids[i]))) continue;
        const key = `${ids[i]}:${revs[i]}`;
        const r = revTable.get(key);
        if (!r) continue;
        const manifest = isBlocks[i] && !isHead[i] && r.kind !== "suggestion" ? manifests.get(key) : undefined;
        revisions_json.push({ ...r, body: (!isBlocks[i] || r.kind === "suggestion" || (!isHead[i] && !manifest)) ? r.body : null });
        if (isBlocks[i] && isHead[i] && r.kind !== "suggestion") {
          block_layouts_json.push({ page_id: ids[i], revision: String(revs[i]), indices: [ensureBlock("b-shared:1", "# Release Handbook"), ensureBlock("b-status:3", "Status v3")] });
        }
        if (manifest) {
          block_layouts_json.push({
            page_id: manifest.container_id, revision: String(manifest.revision),
            indices: manifest.order_checkpoint_json.map((bid) => ensureBlock(`${bid}:${manifest.block_revisions_json[bid]}`, blockBodies.get(`${bid}:${manifest.block_revisions_json[bid]}`))),
          });
        }
      }
      return [{ revisions_json, blocks_json, block_layouts_json }];
    },
  };
  const treeById = new Map([
    ["pg-blocks", { page_id: "pg-blocks", title: "Release Handbook", head_revision: 3, storage_mode: "blocks" }],
    ["pg-legacy", { page_id: "pg-legacy", title: "Spec", head_revision: 2, storage_mode: "legacy" }],
    ["pg-chip", { page_id: "pg-chip", title: "Chip Only", head_revision: 5, storage_mode: "blocks" }],
  ]);

  const result = await readBundlePagesInTx({
    tx, spaceId: "sp-1", treeById, documentPageIds: ["pg-blocks", "pg-legacy", "pg-restricted"],
    summaryPageIds: ["pg-chip", "pg-restricted"],
    revisions: [{ pageId: "pg-blocks", revision: 1 }, { pageId: "pg-blocks", revision: 3 }, { pageId: "pg-restricted", revision: 1 }],
    alwaysPrevRevisionPageIds: new Set(["pg-blocks"]), autoDiffConversationId: "ch-1", maxRevisions: 24,
    summaryOf: makeSummary, revisionInfoOf: makeRevInfo,
  });
  assert.deepEqual(queries.map((q) => q.name), ["page_bundle_pages_batch_read_v2"]);
  assert.equal(result.pageDocuments["pg-blocks"]?.body, "# Release Handbook\n\nStatus v3\n");
  assert.equal(result.pageDocuments["pg-legacy"]?.body, "# Spec\n\nCurrent");
  assert.equal(result.pageDocuments["pg-restricted"], undefined);
  assert.deepEqual(Object.keys(result.pageRevisions).sort(), ["pg-blocks:1", "pg-blocks:2"]);
  assert.equal(result.pageRevisions["pg-blocks:1"]?.body, "# Release Handbook\n\nStatus v1\n");
  assert.equal(result.pageRevisions["pg-blocks:2"]?.body, "# Release Handbook\n\nStatus v2\n");
  assert.deepEqual(result.summaries, [{ pageId: "pg-chip", title: "Chip Only", headRevision: 5 }]);
});

test("open bundle target planning, edits+pages execution, cursor trail candidates, and human gates", async () => {
  const messageOrderIds = [];
  const edits = [];
  for (let i = 0; i < 16; i += 1) {
    const id = i === 15 ? "ffff-newest-msg" : `${String(i).padStart(4, "0")}-older-msg`;
    messageOrderIds.push(id);
    const rev = 400 + i * 2;
    edits.push({ messageId: id, pageId: "pg-handbook", title: "Release Handbook", revisions: [{ revision: rev, basedOnRevision: rev - 1 }] });
  }
  edits.sort((a, b) => a.messageId.localeCompare(b.messageId));
  const planned = planOpenBundlePageBatchTargets({
    edits, messageOrderIds, inlineEmbedPageIds: [], inlineChipOnlyPageIds: ["pg-chip", "pg-handbook"],
    trailBlockPageIds: [], trailEditedPageIds: [], linkedCandidates: [],
    maxDocuments: 16, maxRevisions: 24, maxSummaries: 24, maxLinkedPages: 12,
  });
  assert.deepEqual(planned.documentPageIds, ["pg-handbook"]);
  assert.deepEqual(planned.summaryPageIds, ["pg-chip"]);
  assert.deepEqual(planned.revisions.slice(0, 2), [{ pageId: "pg-handbook", revision: 429 }, { pageId: "pg-handbook", revision: 430 }]);

  // Z3-proved doc budget priority conservation: edited > inline embeds > inline linked/trail docs
  const budgeted = planOpenBundlePageBatchTargets({
    edits: [
      { messageId: "m-2", pageId: "pg-ed-2", title: "Ed2", revisions: [{ revision: 2, basedOnRevision: 1 }] },
      { messageId: "m-1", pageId: "pg-ed-1", title: "Ed1", revisions: [{ revision: 2, basedOnRevision: 1 }] },
    ],
    messageOrderIds: ["m-1", "m-2"],
    inlineEmbedPageIds: ["pg-emb-1"],
    inlineChipOnlyPageIds: ["pg-chip-only"],
    trailBlockPageIds: ["pg-tr-1"],
    trailEditedPageIds: ["pg-tr-1"],
    linkedCandidates: [
      { pageId: "pg-lnk-1", alwaysInclude: true },
      { pageId: "pg-lnk-2", alwaysInclude: true },
    ],
    maxDocuments: 4,
    maxRevisions: 8,
    maxSummaries: 8,
    maxLinkedPages: 12,
  });
  assert.deepEqual(budgeted.documentPageIds, ["pg-ed-2", "pg-ed-1", "pg-emb-1", "pg-tr-1"]);

  let loadTreeCalls = 0;
  const treeById = new Map([
    ["pg-embed", { page_id: "pg-embed", title: "Embedded", head_revision: 2, storage_mode: "legacy" }],
    ["pg-edited", { page_id: "pg-edited", title: "Edited", head_revision: 4, storage_mode: "legacy" }],
  ]);
  const batchTx = {
    async query(q) {
      assert.equal(q.name, "page_bundle_pages_batch_read_v2");
      return [{
        revisions_json: q.values[1].map((pageId, idx) => ({
          page_id: pageId, revision: Number(q.values[2][idx]), kind: "edit", body: `Body ${pageId}@${q.values[2][idx]}`,
          authors_json: [], conversation_ids: ["ch-1"], based_on_revision: Number(q.values[2][idx]) - 1 || null, created_at: "2026-12-15T00:00:00.000Z",
        })),
        blocks_json: [], block_layouts_json: [],
      }];
    },
  };
  const baseArgs = {
    tx: batchTx, spaceId: "sp-1", conversationId: "ch-1", agentMessageIds: ["m-1"], staticCandidateIds: ["pg-embed"],
    messageOrderIds: ["m-1"], inlineEmbedPageIds: ["pg-embed"], inlineChipOnlyPageIds: [], trailBlockPageIds: [],
    trailEditedPageIds: [], linkedCandidates: [], maxDocuments: 16, maxRevisions: 24, maxSummaries: 24, maxLinkedPages: 12,
    loadTree: async () => { loadTreeCalls += 1; return treeById; }, summaryOf: makeSummary, revisionInfoOf: makeRevInfo,
  };
  const readEditsMatch = async () => ({
    spaceId: "sp-1", edits: [{ messageId: "m-1", pageId: "pg-edited", title: "Edited", revisions: [{ revision: 4, basedOnRevision: 3 }] }],
    contentAuthority: { protocolVersion: 1, contentRevision: 9 }, treeById,
  });

  const matched = await executeOpenBundleEditsAndPagesInTx({ ...baseArgs, expectedContentRevision: 9, readEdits: readEditsMatch });
  assert.equal(loadTreeCalls, 0);
  assert.equal(matched.pageEdits?.edits.length, 1);
  assert.equal(matched.pageDocuments["pg-edited"]?.body, "Body pg-edited@4");
  assert.equal(matched.pageRevisions["pg-edited:3"]?.body, "Body pg-edited@3");
  assert.equal(matched.pageDocuments["pg-embed"]?.body, "Body pg-embed@2");

  const mismatched = await executeOpenBundleEditsAndPagesInTx({ ...baseArgs, expectedContentRevision: 8, readEdits: readEditsMatch });
  assert.equal(loadTreeCalls, 0);
  assert.equal(mismatched.pageEdits, undefined);
  assert.equal(mismatched.pageDocuments["pg-edited"], undefined);
  assert.equal(mismatched.pageDocuments["pg-embed"]?.body, "Body pg-embed@2");

  const withMissing = await executeOpenBundleEditsAndPagesInTx({
    ...baseArgs, expectedContentRevision: 9, staticCandidateIds: ["pg-embed", "pg-missing"], inlineEmbedPageIds: ["pg-embed", "pg-missing"],
    readEdits: async () => ({ spaceId: "sp-1", edits: [], contentAuthority: { protocolVersion: 1, contentRevision: 9 }, treeById, checkedIds: new Set(["pg-embed", "pg-missing"]) }),
  });
  assert.equal(loadTreeCalls, 0);
  assert.equal(withMissing.pageDocuments["pg-missing"], undefined);

  // Cursor trail candidate query, empty human memory context, and open-bundle human gates
  const candSeen = [];
  assert.deepEqual(
    await listConversationCursorTrailCandidatePageIdsInTx({ query: async (q) => { candSeen.push(q.name); return [{ page_id: "pg-1" }, { page_id: "pg-2" }]; } }, { spaceId: "sp-1", conversationId: "ch-1" }),
    ["pg-1", "pg-2"],
  );
  assert.deepEqual(candSeen, ["page_cursor_trail_candidate_pages_v1"]);

  const memSeen = [];
  let memTree = 0, memTrail = 0;
  assert.deepEqual(await executeHumanMemoryContextInTx({
    tx: { query: async (q) => { memSeen.push(q.name); return [{ role: "member", channel_authorized: true, links_json: [], trail_rows_json: [], tree_rows_json: [] }]; } },
    spaceId: "sp-1", conversationId: "ch-plain", userId: "u1", maxLinks: 200, maxPages: 5001,
    onRole: (role, ok) => { assert.equal(role, "member"); assert.equal(ok, true); },
    resolveTree: async () => { memTree += 1; return []; }, pageMetaOf: () => ({ title: "", headRevision: 1 }),
    loadFullTrailFallback: async () => { memTrail += 1; return []; }, mapLink: (r) => r,
  }), { spaceId: "sp-1", entries: [], links: [] });
  assert.deepEqual(memSeen, ["page_conversation_memory_context_seed_v6"]);
  assert.deepEqual([memTree, memTrail], [0, 0]);

  const gateSeen = [];
  assert.deepEqual(
    await readHumanOpenBundleGateInTx({ query: async (q) => { gateSeen.push(q.name); return [{ role: "owner", channel_authorized: true, content_revision: "12", edited_ids: ["pg-1"] }]; } }, { spaceId: "sp-1", conversationId: "ch-1", userId: "u1", maxLinks: 200 }),
    { role: "owner", channelAuthorized: true, contentRevision: 12, editedIds: ["pg-1"], treeRows: [] },
  );
  assert.deepEqual(gateSeen, ["page_open_bundle_human_gate_v2"]);

  const combinedSeen = [];
  let capturedValues = null;
  const combined = await readHumanOpenBundleGateAndEditsInTx({
    query: async (q) => {
      combinedSeen.push(q.name);
      capturedValues = q.values;
      return [{
        role: "owner", channel_authorized: true, content_revision: "15", edited_ids: ["pg-1"], tree_rows_json: [],
        edit_rows_json: [{ message_id: "m-1", page_id: "pg-1", revision: "2", based_on_revision: "1", result_kind: null, result_text: null, cursor_anchor_json: null }],
      }];
    },
  }, { spaceId: "sp-1", conversationId: "ch-1", userId: "u1", maxLinks: 200, staticCandidateIds: ["pg-2"], agentMessageIds: ["m-1"], maxEditRevisions: 500 });
  assert.deepEqual(combinedSeen, ["page_open_bundle_human_gate_edits_v2"]);
  assert.deepEqual(capturedValues, ["sp-1", "ch-1", "u1", 200, ["pg-2"], 5001, ["m-1"], 501]);
  assert.equal(combined.contentRevision, 15);
  assert.deepEqual(combined.editedIds, ["pg-1"]);
  assert.equal(combined.editRows.length, 1);
  assert.equal(combined.editRows[0].message_id, "m-1");
  let capturedNornSql = "";
  await readHumanOpenBundleGateAndEditsInTx({
    query: async (q) => {
      capturedNornSql = q.text;
      return [{ role: "owner", channel_authorized: true, content_revision: "16", edited_ids: ["pg-1"], tree_rows_json: [], edit_rows_json: [] }];
    },
  }, { spaceId: "sp-1", conversationId: "ch-1", userId: "u1", maxLinks: 200, staticCandidateIds: [], agentMessageIds: ["norn:r1:0"], maxEditRevisions: 500 });
  assert.match(capturedNornSql, /norn_spans AS MATERIALIZED/u);
  assert.match(capturedNornSql, /data\.norn_requests nr/u);
  assert.match(capturedNornSql, /nornResolution/u);
});

test("bindPageComment allows submission when selected text changed or detached without teleporting", async () => {
  const body = "# Spec\n\nalpha cat\n\nbeta dog\n";
  const doc = openDocumentCrdt(body);
  const basis = await passageBasis(doc.source.doc);

  // Detached selection from editor is preserved directly.
  const detachedIn = { quote: "deleted words", from: {}, to: {}, passage: { kind: "detached" } };
  const boundDetached = await bindPageComment(body, { quote: "deleted words", from: {}, to: {} }, detachedIn, doc);
  assert.equal(boundDetached.passage?.kind, "detached");
  assert.equal(boundDetached.quote, "deleted words");

  // Matching tree basis binds live even if quote text changed while composing.
  const dogStart = body.indexOf("dog");
  const dogPassage = doc.pin({ start: dogStart, end: dogStart + 3 });
  assert.ok(dogPassage);
  const boundLive = await bindPageComment(
    body,
    { quote: "cat", from: {}, to: {} },
    { quote: "cat", from: {}, to: {}, basis, passage: { kind: "tree", from: dogPassage.from, to: dogPassage.to } },
    doc,
  );
  assert.equal(boundLive.passage?.kind, "tree");
  assert.deepEqual(boundLive.range, { start: dogStart, end: dogStart + 3 });

  // Stale basis (e.g. concurrent edit deleted the second "cat") detaches cleanly without jumping to the first "cat".
  const staleTree = await bindPageComment(
    body,
    { quote: "cat", from: {}, to: {}, range: { start: body.indexOf("dog"), end: body.indexOf("dog") + 3 } },
    { quote: "cat", from: {}, to: {}, basis: "stale-basis", passage: { kind: "tree", from: 1, to: 4 } },
    doc,
  );
  assert.equal(staleTree.passage?.kind, "detached");
  assert.equal(staleTree.quote, "cat");
  assert.equal(staleTree.range, undefined);

  // Stale legacy range (out of bounds or changed excerpt) detaches cleanly instead of throwing 409.
  const staleRange = await bindPageComment(
    body,
    { quote: "old text", from: {}, to: {}, range: { start: 0, end: body.length + 50 } },
    { quote: "old text", from: {}, to: {}, range: { start: 0, end: body.length + 50 } },
    doc,
  );
  assert.equal(staleRange.passage?.kind, "detached");
  assert.equal(staleRange.quote, "old text");
});
