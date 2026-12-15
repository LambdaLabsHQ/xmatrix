"use strict";

const assert = require("node:assert/strict");
const test = require("node:test");
require("./typescript-require.cjs").installTypeScriptRequire();

const {
  memorySliceFocusWindow,
  memoryTransclusionEditAuthority,
  memoryTransclusionRenderMode,
  memoryTransclusionSliceMode,
  memoryTransclusionUnplaceEffect,
} = require("@xmatrix/core-mbt");
const {
  advanceMemorySliceAfterSave,
  buildMemorySliceSavePayload,
  compactMemoryPreviewText,
  createMemorySliceSaveQueue,
  extractEditedMemorySlices,
  extractMemorySectionSlice,
  findMemoryProseBlockRange,
  formatMemorySectionForSave,
  reconcileMemorySliceAgainstServerBody,
  resolveMemoryDiffFocusTexts,
  stripRedundantLeadingHeading,
} = require("./memory-slice-model.ts");
const {
  resolveDiffCaretOffsetInMarkdown,
} = require("./live-block-dom-helpers.ts");

test("Z3-proved memory transclusion render and slice modes enforce Depth = 1, no self-ref, and NO whole-page dump", () => {
  assert.equal(memoryTransclusionRenderMode({ depth: 0, isSameContainer: false, canReadHome: true }), "live_window");
  assert.equal(memoryTransclusionRenderMode({ depth: 1, isSameContainer: false, canReadHome: true }), "chip_only");
  assert.equal(memoryTransclusionRenderMode({ depth: 0, isSameContainer: true, canReadHome: true }), "chip_only");
  assert.equal(memoryTransclusionRenderMode({ depth: 0, isSameContainer: false, canReadHome: false }), "unavailable");

  // Scoped slice mode refuses to open a live window when no scoped slice exists.
  assert.equal(memoryTransclusionSliceMode({ depth: 0, isSameContainer: false, canReadHome: true, hasScopedSlice: true }), "live_slice");
  assert.equal(memoryTransclusionSliceMode({ depth: 0, isSameContainer: false, canReadHome: true, hasScopedSlice: false }), "chip_only");
  assert.equal(memoryTransclusionSliceMode({ depth: 1, isSameContainer: false, canReadHome: true, hasScopedSlice: true }), "chip_only");
  assert.equal(memoryTransclusionSliceMode({ depth: 0, isSameContainer: true, canReadHome: true, hasScopedSlice: true }), "chip_only");
  assert.equal(memoryTransclusionSliceMode({ depth: 0, isSameContainer: false, canReadHome: false, hasScopedSlice: true }), "unavailable");
});

test("Z3-proved memory transclusion edit authority and unplace follow home Memory page rules", () => {
  assert.equal(memoryTransclusionEditAuthority({ canEditHome: false, isAgent: false, agentSuggestOnly: false }), "read_only");
  assert.equal(memoryTransclusionEditAuthority({ canEditHome: true, isAgent: true, agentSuggestOnly: true }), "suggest_only");
  assert.equal(memoryTransclusionEditAuthority({ canEditHome: true, isAgent: false, agentSuggestOnly: true }), "direct_edit");
  assert.equal(memoryTransclusionEditAuthority({ canEditHome: true, isAgent: true, agentSuggestOnly: false }), "direct_edit");

  assert.equal(memoryTransclusionUnplaceEffect({ isHomeContainer: true, canWriteHost: true }), "deny");
  assert.equal(memoryTransclusionUnplaceEffect({ isHomeContainer: false, canWriteHost: false }), "deny");
  assert.equal(memoryTransclusionUnplaceEffect({ isHomeContainer: false, canWriteHost: true }), "remove_window_only");
});

test("Z3-proved memorySliceFocusWindow bounds long sections and conserves exact partition counts", () => {
  const small = memorySliceFocusWindow({ blockCount: 4, focusStart: 1, focusEnd: 2, contextBlocks: 1, maxBlocks: 6 });
  assert.deepEqual(small, { startBlock: 0, endBlock: 3, omittedBefore: 0, omittedAfter: 0 });

  const mid = memorySliceFocusWindow({ blockCount: 20, focusStart: 12, focusEnd: 13, contextBlocks: 1, maxBlocks: 6 });
  assert.deepEqual(mid, { startBlock: 11, endBlock: 14, omittedBefore: 11, omittedAfter: 5 });

  const lead = memorySliceFocusWindow({ blockCount: 20, focusStart: 0, focusEnd: 0, contextBlocks: 6, maxBlocks: 6 });
  assert.deepEqual(lead, { startBlock: 0, endBlock: 5, omittedBefore: 0, omittedAfter: 14 });
});

test("extractMemorySectionSlice strictly scopes to target section and NEVER falls back to whole page", () => {
  const body = "# Architecture\n\nIntro line.\n\n## Status\n\nPlanned for Friday.\n\n## Risks\n\nLatency spikes.\n";

  // Null, empty without allowPreamble, or missing section MUST return null (never dump entire document).
  assert.equal(extractMemorySectionSlice(body, null), null);
  assert.equal(extractMemorySectionSlice(body, ""), null);
  assert.equal(extractMemorySectionSlice(body, "nonexistent"), null);

  const statusSlice = extractMemorySectionSlice(body, "status");
  assert.ok(statusSlice);
  assert.equal(statusSlice.sectionId, "status");
  assert.equal(statusSlice.sectionTitle, "Status");
  assert.equal(statusSlice.headingLine, "## Status");
  assert.equal(statusSlice.markdown, "## Status\n\nPlanned for Friday.");
  assert.equal(statusSlice.omittedBefore, 0);
  assert.equal(statusSlice.omittedAfter, 0);
  assert.equal(statusSlice.isPartialPage, true);

  assert.equal(
    formatMemorySectionForSave("## Status", "Shipped on Thursday."),
    "## Status\n\nShipped on Thursday.\n",
  );
  assert.equal(
    formatMemorySectionForSave("## Status", "## Status\n\nShipped on Thursday."),
    "## Status\n\nShipped on Thursday.\n",
  );
});

test("buildMemorySliceSavePayload preserves child ### subsections when editing parent ## intro", () => {
  const body = [
    "# System Design",
    "",
    "## Storage",
    "",
    "Postgres is authoritative.",
    "",
    "### Sharding",
    "",
    "Partitioned by space_id.",
    "",
    "## Security",
    "",
    "Fail-closed.",
    "",
  ].join("\n");

  const slice = extractMemorySectionSlice(body, "storage");
  assert.ok(slice);
  // Slice only exposes the ## Storage intro — NOT the ### Sharding child subsection.
  assert.equal(slice.markdown, "## Storage\n\nPostgres is authoritative.");

  const payload = buildMemorySliceSavePayload(body, slice, "Postgres + RelayPageSession are authoritative.");
  assert.equal(payload.sectionId, "storage");
  assert.equal(
    payload.body,
    "## Storage\n\nPostgres + RelayPageSession are authoritative.\n\n### Sharding\n\nPartitioned by space_id.\n",
  );
});

test("extractMemorySectionSlice focuses around changed bullets in a long section and saves losslessly", () => {
  const bullets = Array.from({ length: 12 }, (_, idx) => `- Item ${idx + 1}: detail for step ${idx + 1}.`);
  const body = `# Plan\n\n## Rollout\n\n${bullets.join("\n")}\n\n## Appendix\n\nDone.\n`;

  const slice = extractMemorySectionSlice(body, "rollout", {
    focusTexts: ["Item 9: detail for step 9."],
  });
  assert.ok(slice);
  assert.equal(slice.sectionId, "rollout");
  assert.equal(slice.headingIncludedInEdit, false);
  assert.equal(slice.omittedBefore, 7); // items 1..7 omitted
  assert.equal(slice.omittedAfter, 2);  // items 11..12 omitted
  assert.equal(
    slice.markdown,
    "- Item 8: detail for step 8.\n- Item 9: detail for step 9.\n- Item 10: detail for step 10.",
  );

  // Saving an edit to the focused slice preserves items 1..7, heading, and items 11..12 byte-for-byte.
  const payload = buildMemorySliceSavePayload(
    body,
    slice,
    "- Item 8: detail for step 8.\n- Item 9: UPDATED step 9.\n- Item 10: detail for step 10.",
  );
  assert.equal(payload.sectionId, "rollout");
  assert.match(payload.body, /^## Rollout\n\n- Item 1: detail for step 1\./u);
  assert.match(payload.body, /- Item 9: UPDATED step 9\./u);
  assert.match(payload.body, /- Item 12: detail for step 12\.\n$/u);
  assert.doesNotMatch(payload.body, /## Appendix/u);

  // Consecutive auto-saves inside one open WYSIWYG edit session advance offsets cleanly without drift.
  const firstSave = advanceMemorySliceAfterSave(
    body,
    slice,
    "- Item 8: detail for step 8.\n- Item 9: FIRST auto-save.\n- Item 10: detail for step 10.",
  );
  const secondSave = advanceMemorySliceAfterSave(
    firstSave.nextPageBody,
    firstSave.nextSlice,
    "- Item 8: detail for step 8.\n- Item 9: SECOND auto-save after pause.\n- Item 10: detail for step 10.",
  );
  assert.equal(secondSave.payload.sectionId, "rollout");
  assert.match(secondSave.payload.body, /- Item 1: detail for step 1\./u);
  assert.match(secondSave.payload.body, /- Item 9: SECOND auto-save after pause\./u);
  assert.match(secondSave.payload.body, /- Item 12: detail for step 12\.\n$/u);
  assert.match(secondSave.nextPageBody, /## Appendix\n\nDone\./u);
});

test("extractEditedMemorySlices groups multi-section page edits in page order with focus texts", () => {
  const slices = extractEditedMemorySlices([
    { blockId: "itinerary", section: "Itinerary", kind: "changed", segments: [{ text: "Leave on 3 Nov", change: undefined }, { text: " on GA 859", change: "added" }] },
    { blockId: "budget", section: "Budget", kind: "removed", segments: [{ text: "TBD", change: "removed" }] },
    { blockId: "stay", section: "Stay", kind: "added", segments: [{ text: "Two weeks in Ubud.", change: "added" }] },
    { blockId: "itinerary", section: "Itinerary", kind: "added", segments: [{ text: "Arrive 18:00.", change: "added" }] },
  ]);

  assert.deepEqual(slices, [
    {
      blockId: "itinerary",
      sectionTitle: "Itinerary",
      focusTexts: ["Leave on 3 Nov on GA 859", "Arrive 18:00."],
      hasNonRemoval: true,
    },
    {
      blockId: "budget",
      sectionTitle: "Budget",
      focusTexts: [],
      hasNonRemoval: false,
    },
    {
      blockId: "stay",
      sectionTitle: "Stay",
      focusTexts: ["Two weeks in Ubud."],
      hasNonRemoval: true,
    },
  ]);
});

test("stripRedundantLeadingHeading removes duplicate header titles while keeping distinct or heading-only bodies", () => {
  assert.equal(
    stripRedundantLeadingHeading("# 公司与账号\n\n公司主体与对外资料。", "公司与账号", null),
    "公司主体与对外资料。",
  );
  assert.equal(
    stripRedundantLeadingHeading("## Itinerary\n\nLeave on 3 November.", "Bali plan", "Itinerary"),
    "Leave on 3 November.",
  );
  assert.equal(
    stripRedundantLeadingHeading("## Overview\n\nStill kept for full page.", "Bali plan", null),
    "## Overview\n\nStill kept for full page.",
  );
  assert.equal(
    stripRedundantLeadingHeading("## Itinerary", "Bali plan", "Itinerary"),
    "## Itinerary",
  );
});

test("createMemorySliceSaveQueue serializes concurrent saves, coalesces intermediate drafts, and continues after earlier error", async () => {
  const started = [];
  const resolvers = [];
  let inFlight = 0;
  let maxConcurrent = 0;
  const queue = createMemorySliceSaveQueue((draft) => {
    inFlight += 1;
    maxConcurrent = Math.max(maxConcurrent, inFlight);
    started.push(draft);
    return new Promise((resolve, reject) => {
      resolvers.push({
        resolve: () => { inFlight -= 1; resolve(); },
        reject: (err) => { inFlight -= 1; reject(err); },
      });
    });
  });

  const p1 = queue.enqueue("draft-1");
  const p2 = queue.enqueue("draft-2");
  const p3 = queue.enqueue("draft-3");
  assert.equal(queue.busy, true);
  assert.equal(queue.hasPending, true);
  assert.deepEqual(started, ["draft-1"], "second and third saves must wait behind the in-flight save");

  // Even if save #1 fails transiently, the latest coalesced draft ("draft-3") still executes next.
  resolvers[0].reject(new Error("transient save 1 failure"));
  await assert.rejects(p1, /transient save 1 failure/u);
  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.deepEqual(started, ["draft-1", "draft-3"], "intermediate draft-2 is coalesced into latest draft-3");
  assert.equal(queue.hasPending, false);

  resolvers[1].resolve();
  await Promise.all([p2, p3]);
  assert.equal(maxConcurrent, 1, "saves must never overlap");
  assert.equal(queue.busy, false);
});

test("page revision React Query keys never collide between PageDocument objects and markdown string bodies (XMATRIX-WEB-1G)", () => {
  const fs = require("node:fs");
  const path = require("node:path");
  const webRoot = path.resolve(__dirname, "..", "..");

  const bodyCallers = [
    path.join(webRoot, "components/pages/page-recent-changes.tsx"),
    path.join(webRoot, "components/pages/page-history.tsx"),
    path.join(webRoot, "components/dashboard/memory-live-block-window.tsx"),
  ];
  for (const file of bodyCallers) {
    const src = fs.readFileSync(file, "utf8");
    assert.doesNotMatch(
      src,
      /xmatrixQueryKeys\.domain\([^;]*["']page-document-revision["']/u,
      `${path.relative(webRoot, file)} must not share the "page-document-revision" PageDocument key with string bodies`,
    );
  }

  const recentChangesSrc = fs.readFileSync(path.join(webRoot, "components/pages/page-recent-changes.tsx"), "utf8");
  const historySrc = fs.readFileSync(path.join(webRoot, "components/pages/page-history.tsx"), "utf8");
  const windowSrc = fs.readFileSync(path.join(webRoot, "components/dashboard/memory-live-block-window.tsx"), "utf8");

  assert.match(recentChangesSrc, /"page-document-revision-body"/u);
  assert.match(historySrc, /"page-document-revision-body"/u);
  assert.match(windowSrc, /pageRecentDiffBaselinePrefetchOptions\(/u);
  assert.match(windowSrc, /typeof previousPageQuery\.data === "string"/u);
});

test("findMemoryProseBlockRange and resolveMemoryDiffFocusTexts isolate clicked diff blocks inside multi-block slices", () => {
  const sliceMarkdown = [
    "- **前期流失**：首屏命令复制率约三成。",
    "- **CLI 授权后仍未连机**：用 `xmatrix daemon profile-status` 查阶段，见 [日报](channel:abc)。",
    "- **后续观察**：继续跟踪 Windows 真机验收。",
  ].join("\n");

  const range = findMemoryProseBlockRange(
    sliceMarkdown,
    "CLI 授权后仍未连机：用 xmatrix daemon profile-status 查阶段，见 日报。",
  );
  assert.ok(range);
  assert.equal(
    sliceMarkdown.slice(range.start, range.end),
    "- **CLI 授权后仍未连机**：用 `xmatrix daemon profile-status` 查阶段，见 [日报](channel:abc)。",
  );

  const entries = [
    { blockId: "已知流失点", section: "已知流失点", kind: "removed", plainText: "已删除旧条目", doc: { type: "doc" } },
    { blockId: "已知流失点", section: "已知流失点", kind: "changed", plainText: "第一条改动", doc: { type: "doc" } },
    { blockId: "已知流失点", section: "已知流失点", kind: "added", plainText: "第二条改动", doc: { type: "doc" } },
    { blockId: "其他节", section: "其他节", kind: "added", plainText: "其他节改动", doc: { type: "doc" } },
  ];
  assert.deepEqual(resolveMemoryDiffFocusTexts(entries, "已知流失点"), ["第一条改动", "第二条改动"]);
  assert.deepEqual(resolveMemoryDiffFocusTexts(entries, "已知流失点", 2), ["第二条改动"]);
  // Clicking a removed entry falls back to the section's live changed entries.
  assert.deepEqual(resolveMemoryDiffFocusTexts(entries, "已知流失点", 0), ["第一条改动", "第二条改动"]);
});

test("resolveDiffCaretOffsetInMarkdown maps clicks inside formatted, elided, and table diff blocks accurately", () => {
  const longPara = "- **长段说明**：" + "之前确认的安排保持不变。".repeat(30) + "出发地为上海，航班 GA 859。";
  const elidedOffset = resolveDiffCaretOffsetInMarkdown(
    longPara,
    0,
    longPara.length,
    "保持不变。出发地为上",
    "海，航班 GA 859。",
    { elidedBefore: true },
  );
  assert.equal(longPara.slice(elidedOffset, elidedOffset + 2), "海，");

  const tableMd = "| Surface | Status |\n| --- | --- |\n| Flow | Ready |\n| Memory | **Shipped** |";
  const tableOffset = resolveDiffCaretOffsetInMarkdown(
    tableMd,
    0,
    tableMd.length,
    "Ship",
    "ped",
    { elidedBefore: true },
  );
  assert.equal(tableMd.slice(tableOffset, tableOffset + 3), "ped");
});

test("reconcileMemorySliceAgainstServerBody re-anchors offsets after concurrent edits before the slice and fails closed if slice was rewritten", () => {
  const initialPage = [
    "# Project",
    "",
    "## Alpha",
    "",
    "Initial alpha line.",
    "",
    "## Beta",
    "",
    "First beta paragraph.",
    "",
    "Second beta paragraph.",
    "",
  ].join("\n");
  const slice = extractMemorySectionSlice(initialPage, "beta", { focusTexts: ["Second beta paragraph."] });
  assert.ok(slice);
  const { nextPageBody, nextSlice } = advanceMemorySliceAfterSave(
    initialPage,
    slice,
    "Second beta paragraph updated.",
  );

  // Concurrent collaborator inserted extra lines in `## Alpha` before `## Beta`, shifting offsets forward.
  const serverMerged = nextPageBody.replace(
    "Initial alpha line.",
    "Initial alpha line.\n\nConcurrent paragraph added by peer in Alpha.",
  );
  const reconciled = reconcileMemorySliceAgainstServerBody(serverMerged, nextPageBody, nextSlice);
  assert.ok(reconciled, "slice untouched by concurrent edit outside section must re-anchor cleanly");
  assert.equal(
    serverMerged.slice(reconciled.sliceStart, reconciled.sliceEnd),
    "Second beta paragraph updated.",
  );
  assert.ok(reconciled.sliceStart > nextSlice.sliceStart, "shifted offsets must track serverBody");

  // Subsequent edit using the reconciled slice splices cleanly without corrupting Alpha or First beta paragraph.
  const secondSave = advanceMemorySliceAfterSave(serverMerged, reconciled, "Second beta paragraph v2.");
  assert.ok(secondSave.nextPageBody.includes("Concurrent paragraph added by peer in Alpha."));
  assert.ok(secondSave.nextPageBody.includes("First beta paragraph."));
  assert.ok(secondSave.nextPageBody.includes("Second beta paragraph v2."));

  // If the server rewrote our slice itself, reconcile returns null so caller re-extracts instead of using stale offsets.
  const rewritten = serverMerged.replace("Second beta paragraph updated.", "Completely rewritten by another writer.");
  assert.equal(reconcileMemorySliceAgainstServerBody(rewritten, nextPageBody, nextSlice), null);
});

test("compactMemoryPreviewText flattens markdown blocks/tables into dense single-paragraph preview", () => {
  const simple = compactMemoryPreviewText("Short status line.");
  assert.equal(simple.text, "Short status line.");
  assert.equal(simple.truncated, false);

  const structured = compactMemoryPreviewText([
    "### 频道房间",
    "",
    "| Surface | Status |",
    "| --- | --- |",
    "| Flow | **Shipped** in [PR #3513](https://example.com) |",
    "- Supports real-time `space:flows` push.",
  ].join("\n"));
  assert.equal(structured.truncated, true);
  assert.ok(structured.text.includes("频道房间"));
  assert.ok(structured.text.includes("Shipped in PR #3513"));
  assert.ok(structured.text.includes("space:flows"));
  assert.ok(!structured.text.includes("| --- |"));
  assert.ok(!structured.text.includes("https://example.com"));
  assert.ok(!structured.text.includes("\n"));
});

test("standalone Flow Memory embeds default to compact preview and defer live ProseMirror until expanded", () => {
  const { readFileSync } = require("node:fs");
  const { join } = require("node:path");
  const embedsSource = readFileSync(join(__dirname, "message-memory-embeds.tsx"), "utf8");
  const linkedSource = readFileSync(join(__dirname, "flow-linked-memory.tsx"), "utf8");
  const liveWindowSource = readFileSync(join(__dirname, "memory-live-block-window.tsx"), "utf8");

  assert.match(embedsSource, /<MemoryLiveBlockWindow[\s\S]*compactByDefault/);
  const compactMatches = linkedSource.match(/compactByDefault/g) ?? [];
  assert.ok(compactMatches.length >= 2, "both TrailMemoryEntryCard and FlowLinkedMemoryStrip must opt into compactByDefault");
  assert.match(liveWindowSource, /showLiveEditor\s*=\s*editAuthority === "direct_edit" && editorChunkReady && !isCompact/);
  assert.match(liveWindowSource, /data-memory-compact="true"/);
  assert.match(liveWindowSource, /data-testid="memory-live-window-expand"/);
});
