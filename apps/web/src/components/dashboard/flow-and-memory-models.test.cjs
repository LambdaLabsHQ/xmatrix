"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");

const { installTypeScriptRequire } = require("./typescript-require.cjs");
installTypeScriptRequire();

const { pageRichDiffBlocks } = require("@xmatrix/protocol");
const { markdownToPageDoc } = require("@xmatrix/protocol/page-document");
const {
  memorySliceFocusWindow,
  memoryTransclusionEditAuthority,
  memoryTransclusionRenderMode,
  memoryTransclusionSliceMode,
  memoryTransclusionUnplaceEffect,
} = require("@xmatrix/core-mbt");

const {
  MIN_OUTLINE_HEADINGS,
  OUTLINE_SCROLLSPY_ACTIVATION_OFFSET_PX,
  mergeChannelOutlineEntries,
  plainOutlineHeadingText,
  projectChannelOutlineEntries,
  projectPageOutlineEntries,
  resolveActiveOutlineEntryId,
} = require("./document-heading-outline-model.ts");
const { extractParagraphGitHubFiles } = require("./flow-github-file-embed.tsx");
const { messageUrlTransform } = require("./inline-pictures.tsx");
const {
  parseConnectorEmbedCode,
  parseConnectorEmbedHref,
  planMessageParagraphEmbeds,
  planProseMirrorParagraphEmbeds,
} = require("./flow-inline-embeds-model.ts");
const {
  assignFlowLinkedMemoryEntries,
  parseFlowMemoryIsoMs,
  resolveFlowMemoryOwnerMessageId,
} = require("./flow-linked-memory-model.ts");
const {
  channelHasActiveWorkingAgent,
  orderUnifiedDesktopFlowChannels,
  partitionFlowSidebarChannels,
} = require("./flow-sidebar-model.ts");
const {
  formatMemoryReaderSummary,
  memoryActivityFromLinkSource,
  memoryActivityPresentation,
  resolveMemoryWindowActivity,
  resolveMemoryWindowDefaultDiff,
  selectPreferredConversationPageLinks,
} = require("./memory-activity-model.ts");
const {
  clipRichDiffPreviewDoc,
  compactRichDiffDoc,
  formatFoldedTextPreview,
  shouldAwaitRevisionSummary,
  shouldFoldRemovedRichDiff,
} = require("./memory-diff-model.ts");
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
const { resolveDiffCaretOffsetInMarkdown } = require("./live-block-dom-helpers.ts");
const {
  extractMessageMemoryEmbedTargets,
  selectLatestMessageMemoryEmbeds,
} = require("./message-memory-embeds-model.ts");
const {
  buildProofTermActorGroups,
  formatActorProofLine,
  mergeEvaluationTraceRecord,
  summarizeProofTermGroups,
} = require("./proof-term-model.ts");

const PAGE_ID = "11508c6a-df7c-420f-b240-69f172adcefc";
const P_SPEC = "267f5468-ba71-5e2d-8c62-cedf88ea7a42";
const P_FLOW = "bdc4bf6c-8e7d-47c2-aa2a-1ecaf2bcecea";
const P_EDITED = "33333333-3333-4333-8333-333333333333";

function flattenInline(node, out = []) {
  if (!node) return out;
  if (node.type === "text" || node.type === "diff_elided") {
    out.push(node);
    return out;
  }
  for (const child of node.content ?? []) flattenInline(child, out);
  return out;
}

test("document heading outline projection, server merge, and virtualized scrollspy", () => {
  assert.equal(plainOutlineHeadingText("**1. Release** `hub_deploy` [spec](https://example.com)"),
    "1. Release hub_deploy spec");
  assert.equal(plainOutlineHeadingText("Check *canary_v2* and ~~old~~"), "Check canary_v2 and old");

  const chRow = (id, body,
    over = {}) => ({ id: `message:${id}`, messageId: id, sequence: 1, body, senderKind: "agent", ...over });
  const rows = [
    chRow("m-1", "# Release Plan\n\n```bash\n# ignore\n```\n\n## 1. Rollout\n#### Deep h4", { sequence: 1 }),
    chRow("m-rec", "## Recalled", { sequence: 2, recalledAt: "2026-12-06T00:00:00Z" }),
    chRow("m-sys", "## Sys", { sequence: 3, senderKind: "system" }),
    chRow("m-2", "### 1.1 Rollback `auto_revert`\n\n## 2. Verify", { sequence: 7 }),
  ];
  const entries = projectChannelOutlineEntries(rows, (r) => `anchor-${r.messageId}`);
  assert.equal(entries.length, 4);
  assert.ok(entries.length >= MIN_OUTLINE_HEADINGS);
  assert.deepEqual(entries.map((e) => [e.level, e.text]),
    [[1, "Release Plan"], [2, "1. Rollout"], [3, "1.1 Rollback auto_revert"], [2, "2. Verify"]]);

  const livePage = projectPageOutlineEntries(
    [{ id: "g", title: "Guide", depth: 1, pos: 0 }, { id: "d", title: "Deep", depth: 4, pos: 10 },
      { id: "r", title: "Rollout", depth: 2, pos: 20 }],
    "# Ignored",
  );
  assert.deepEqual(livePage.map((e) => e.blockId), ["g", "r"]);
  assert.equal(projectPageOutlineEntries([], "# A\n\n## B\n\n### C").length, 3);

  const merged = mergeChannelOutlineEntries(
    [
      { level: 2, title: "Old", messageId: "m-100", sequence: 100, headingIndexInMessage: 0 },
      { level: 2, title: "Stale", messageId: "m-350", sequence: 350, headingIndexInMessage: 0 },
      { level: 2, title: "Gone", messageId: "m-360", sequence: 360, headingIndexInMessage: 0 },
    ],
    [
      chRow("m-350", "## Updated", { sequence: 350 }),
      chRow("m-360", "", { sequence: 360, recalledAt: "2026-12-06T11:00:00Z" }),
      chRow("m-399", "### New", { sequence: 399 }),
    ],
    (r) => `anchor-${r.messageId}`,
  );
  assert.deepEqual(merged.map((e) => e.text), ["Old", "Updated", "New"]);

  const sp = [
    { id: "h0", level: 2, text: "Intro", sequence: 10 },
    { id: "h1", level: 2, text: "Plan", sequence: 20 },
    { id: "h2", level: 3, text: "Rollback", sequence: 20 },
    { id: "h3", level: 2, text: "Verify", sequence: 50 },
  ];
  assert.equal(resolveActiveOutlineEntryId({ entries: sp,
    mountedHeadings: [{ id: "h0", topOffsetPx: -400 }, { id: "h1", topOffsetPx: 16 }] }),
    "h1");
  assert.equal(resolveActiveOutlineEntryId({ entries: sp,
    mountedHeadings: [{ id: "h1", topOffsetPx: -300 },
      { id: "h2", topOffsetPx: OUTLINE_SCROLLSPY_ACTIVATION_OFFSET_PX }] }),
    "h2");
  assert.equal(resolveActiveOutlineEntryId({ entries: sp, mountedHeadings: [{ id: "h1", topOffsetPx: 220 }],
    topVisibleRowOrder: { sequence: 20 } }),
    "h0");
  assert.equal(resolveActiveOutlineEntryId({ entries: sp, mountedHeadings: [], topVisibleRowOrder: { sequence: 385 } }),
    "h3");
});

test("flow GitHub file embeds, inline paragraph embed planning, Read/Edit parity, and sidebar ordering", () => {
  const validGh = "xmatrix:github-file/LambdaLabsHQ/xmatrix/docs/prompts/bootstrap.md?ref=main";
  assert.equal(messageUrlTransform(validGh), validGh);
  assert.equal(messageUrlTransform("attachment:1"), "attachment:1");
  assert.equal(messageUrlTransform("xmatrix:github-file/o/r/../escape.md"), "");
  assert.equal(messageUrlTransform("javascript:alert(1)"), "");

  const ghEntries = extractParagraphGitHubFiles({
    type: "element",
    tagName: "p",
    children: [
      { type: "element", tagName: "a", properties: { href: validGh }, children: [] },
      { type: "element", tagName: "strong",
        children: [{ type: "element", tagName: "a", properties: { href: validGh }, children: [] },
          { type: "element", tagName: "a", properties: { href: "xmatrix:github-file/o/r/../bad" }, children: [] }] },
    ],
  });
  assert.equal(ghEntries.length, 1);
  assert.equal(ghEntries[0].reference.ref, "main");

  assert.equal(parseConnectorEmbedHref("xmatrix:connector/AppStoreConnect"), "appstoreconnect");
  assert.equal(parseConnectorEmbedHref("xmatrix:connector/bad/path"), null);
  assert.equal(parseConnectorEmbedCode("connector:appstoreconnect"), "appstoreconnect");
  assert.equal(parseConnectorEmbedCode("connector:bad space"), null);

  const body = [
    "- Build [Run #62](https://github.com/LambdaLabsHQ/NomadCafe/actions/runs/48809696646).",
    "- Sync via [App Store Connect](xmatrix:connector/appstoreconnect).",
    `- Updated [Spec](page:${PAGE_ID}#发布) and \`page:${PAGE_ID}#架构\`.`,
  ].join("\n");
  const items = {
    memoryEmbeds: [
      { pageId: PAGE_ID, blockId: "发布", key: `${PAGE_ID}#发布`, activity: "updated" },
      { pageId: PAGE_ID, blockId: "架构", key: `${PAGE_ID}#架构` },
      { pageId: PAGE_ID, blockId: "未提及", key: `${PAGE_ID}#未提及` },
    ],
    ownedGitHubSlips: [{ kind: "workflow_run",
      item: { id: "message:app:github:run:48809696646:ch-1", messageId: "app:github:run:48809696646:ch-1",
        body: "[Run #62](https://github.com/LambdaLabsHQ/NomadCafe/actions/runs/48809696646)",
          sentAt: "2026-12-11T15:06:43Z", senderKind: "app", author: "GitHub",
            face: { kind: "app", id: "github", name: "GitHub" } } }],
    ownedConnectorGroups: [{ id: "connector-calls:message:c-1", messageId: "c-1",
      body: "@appstoreconnect:create_version:com.app 1.0", sentAt: "2026-12-11T15:07:03Z", senderKind: "agent",
        author: "ag:1", face: { kind: "agent", id: "a", name: "ag:1" } }],
  };
  const readLayout = planMessageParagraphEmbeds({ body, ...items });
  assert.equal(readLayout.orderedSlots.length, 3);
  assert.deepEqual(readLayout.unplacedMemoryEmbeds.map((m) => m.blockId), ["未提及"]);
  const editPlacements = planProseMirrorParagraphEmbeds(markdownToPageDoc(body), items);
  assert.deepEqual(editPlacements.map((p) => p.slot.slotKey), readLayout.orderedSlots.map((s) => s.slotKey));

  // CursorAnchor drift resistance & foreign block rejection
  const evolved = "顶部摘要。\n\nPR #3292 复核通过。\n\n远端编辑选区只属于原文。\n\nCI 运行中。";
  const anchorEdit = { messageId: "m-12", pageId: PAGE_ID, title: "Spec",
    revisions: [{ revision: 5, basedOnRevision: 4 }],
      cursorAnchor: { blockId: "m-12", charOffset: 10, paragraphExcerpt: "远端编辑选区只属于原文。" } };
  const anchored = planMessageParagraphEmbeds({ body: evolved, pageEdits: [anchorEdit] });
  assert.equal(anchored.byParagraphIndex.get(2)?.pageEdits[0]?.pageId, PAGE_ID);
  assert.equal(planMessageParagraphEmbeds({ body: evolved,
    pageEdits: [{ ...anchorEdit,
      cursorAnchor: { ...anchorEdit.cursorAnchor, blockId: "other" } }] }).unplacedPageEdits.length,
    1);

  // Flow sidebar partitioning, unified desktop ordering, and active working agent check
  const mkCh = (id,
    over = {}) => ({ id, spaceId: "s1", name: id, updatedAt: "2026-12-07T20:00:00Z", attention: null, ...over });
  const sideChs = [
    mkCh("needs", { attention: { waitingOnUser: true, unreadAttentionCount: 1 } }),
    mkCh("pin"),
    mkCh("unread"),
    mkCh("live"),
    ...Array.from({ length: 6 }, (_, i) => mkCh(`q${i + 1}`)),
    mkCh("sel"),
  ];
  const collapsed = partitionFlowSidebarChannels({
    channels: sideChs, pinnedChannelIds: new Set(["pin"]), selectedChannelId: "sel",
    unreadByChannelId: new Map([["unread", 1]]), activeAgentChannelIds: new Set(["live"]), maxRecentQuiet: 3,
      expanded: false,
  });
  assert.equal(collapsed.foldedCount, 3);
  assert.ok(collapsed.visibleChannels.some((c) => c.id === "sel"));

  const unified = orderUnifiedDesktopFlowChannels({
    channels: [
      mkCh("p1", { updatedAt: "2026-12-06T02:00:00Z" }),
      mkCh("p-needs",
        { updatedAt: "2026-12-08T08:00:00Z", attention: { waitingOnUser: true, unreadAttentionCount: 1 } }),
      mkCh("n1", { updatedAt: "2026-12-08T11:00:00Z", attention: { waitingOnUser: true, unreadAttentionCount: 1 } }),
      mkCh("n2", { updatedAt: "2026-12-08T09:00:00Z", attention: { waitingOnUser: true, unreadAttentionCount: 1 } }),
      mkCh("n-old", { updatedAt: "2026-12-01T01:00:00Z", attention: { waitingOnUser: true, unreadAttentionCount: 1 } }),
      mkCh("recent", { updatedAt: "2026-12-08T10:00:00Z" }),
    ],
    pinnedChannelIds: new Set(["p1", "p-needs"]),
  });
  assert.deepEqual(unified.orderedChannels.map((c) => c.id), ["n1", "n2", "p-needs", "p1", "recent", "n-old"]);
  assert.equal(unified.lastPinnedBoundaryChannelId, "p1");

  const withInst = (inst) => ({ ...mkCh("c"), messages: [],
    presence: { members: new Map(), instances: new Map([[inst.id, inst]]) } });
  assert.equal(channelHasActiveWorkingAgent(withInst({ id: "i", agentName: "a", status: "idle" })), false);
  assert.equal(channelHasActiveWorkingAgent(withInst({ id: "i", agentName: "a", status: "offline", rest: "sleeping" })),
    false);
  assert.equal(channelHasActiveWorkingAgent(withInst({ id: "i", agentName: "a", status: "busy" })), true);
  assert.equal(channelHasActiveWorkingAgent(withInst({ id: "i", agentName: "a", status: "offline", rest: "waking" })),
    true);
});

test("flow linked memory ownership, message memory embeds, memory activity, and diff compaction", () => {
  // Linked memory ownership
  const assigned = assignFlowLinkedMemoryEntries(
    [
      { pageId: P_SPEC, blockId: "", quote: null, createdAt: "2026-12-08T19:18:35Z",
        lastSeenAt: "2026-12-08T19:18:35Z" },
      { pageId: P_FLOW, blockId: "status", quote: "One object.", createdAt: "2026-12-08T19:17:50Z",
        lastSeenAt: "2026-12-08T19:17:50Z" },
    ],
    [
      { id: "m1", sentAt: "2026-12-08T19:18:00Z", body: "Refine?", isAgent: false },
      { id: "m2", sentAt: "2026-12-08T19:21:50Z", body: "Done.", isAgent: true },
    ],
  );
  assert.deepEqual(assigned.headerEntries.map((e) => e.pageId), [P_FLOW]);
  assert.deepEqual((assigned.byMessageId.get("m2") ?? []).map((e) => e.pageId), [P_SPEC]);

  const timed = [
    { message: { id: "m-1", sentAt: "2026-12-09T21:14:37Z", editedAt: "2026-12-09T21:16:55Z", body: "Updated",
      isAgent: true, senderInstanceId: "ch:4", canOwnMemory: true },
      sentAtMs: parseFlowMemoryIsoMs("2026-12-09T21:14:37Z") },
    { message: { id: "m-h", sentAt: "2026-12-09T21:28:55Z", body: "Next?", isAgent: false },
      sentAtMs: parseFlowMemoryIsoMs("2026-12-09T21:28:55Z") },
    { message: { id: "m-2", sentAt: "2026-12-09T21:29:14Z", body: "Looking", isAgent: true, senderInstanceId: "ch:4",
      canOwnMemory: true },
      sentAtMs: parseFlowMemoryIsoMs("2026-12-09T21:29:14Z") },
  ];
  assert.equal(resolveFlowMemoryOwnerMessageId(parseFlowMemoryIsoMs("2026-12-09T21:16:34Z"), timed, "m-2",
    { kind: "agent", id: "ch:4" }),
    "m-1");
  assert.equal(resolveFlowMemoryOwnerMessageId(parseFlowMemoryIsoMs("2026-12-09T21:29:05Z"), timed, "m-2",
    { kind: "agent", id: "ch:4" }),
    "m-2");
  assert.equal(resolveFlowMemoryOwnerMessageId(parseFlowMemoryIsoMs("2026-12-09T20:00:00Z"), timed, "m-2",
    { kind: "agent", id: "ch:4" }, { hasOlderMessages: true }),
    null);

  // Message memory embeds
  const targets = extractMessageMemoryEmbedTargets(
    `See page:${P_SPEC} and \`page:${P_FLOW}#a\` and page:${P_FLOW}#b and page:${P_FLOW}#a`);
  assert.deepEqual(targets.map((t) => t.key), [`${P_FLOW}#a`, `${P_FLOW}#b`]);
  const latest = selectLatestMessageMemoryEmbeds([
    { id: "m1", body: `Discuss page:${P_EDITED}#s and page:${P_FLOW}#g` },
    { id: "m2", body: `Updated page:${P_EDITED}#s`, editedPageIds: [P_EDITED] },
    { id: "m3", body: `Recalled page:${P_FLOW}#g`, recalled: true },
  ]);
  assert.deepEqual((latest.get("m1") ?? []).map((t) => t.key), [`${P_FLOW}#g`]);
  assert.equal(latest.has("m2"), false);
  assert.equal(selectLatestMessageMemoryEmbeds([{ id: "m1", body: `Read page:${P_FLOW}#g` }],
    { allowedTargetKeys: new Set() }).size,
    0);

  // Memory activity model
  assert.equal(memoryActivityFromLinkSource("edit"), "updated");
  assert.equal(memoryActivityFromLinkSource("jev"), "auto_linked");
  assert.equal(memoryActivityPresentation("updated").tone, "attention");
  assert.equal(formatMemoryReaderSummary([{ id: "1", label: "a" }, { id: "2", label: "b" },
    { id: "3", label: "c" }]).text,
    "a, b +1");
  assert.equal(resolveMemoryWindowActivity({ explicitActivity: "read", hostContainerId: "c1",
    revisionInfo: { kind: "edit", conversationIds: ["c1"] }, sectionDiffState: "scoped" }),
    "updated");
  assert.equal(resolveMemoryWindowActivity({ explicitActivity: "referenced", hostContainerId: "c1",
    revisionInfo: { kind: "edit", conversationIds: ["c1"] }, sectionDiffState: "unscoped" }),
    "referenced");
  assert.equal(resolveMemoryWindowDefaultDiff({ embeddedInEditCard: false, placedBlock: false, previousRevision: 10,
    editing: false, userOverride: null, activity: "updated", diffLoadFailed: false, diffLoadedEmpty: false }),
    true);
  assert.equal(resolveMemoryWindowDefaultDiff({ embeddedInEditCard: false, placedBlock: false, previousRevision: 10,
    editing: false, userOverride: null, activity: "updated", diffLoadFailed: false, diffLoadedEmpty: false,
      sectionDiffState: "unscoped" }),
    false);
  const prefLinks = new Map(selectPreferredConversationPageLinks([
    { linkId: "1", conversationId: "c1", pageId: "p1", blockId: "s", source: "read", createdAt: "2026-12-08T10:00:00Z",
      lastSeenAt: "2026-12-08T10:00:00Z" },
    { linkId: "2", conversationId: "c1", pageId: "p1", blockId: "r", source: "edit", createdAt: "2026-12-08T10:01:00Z",
      lastSeenAt: "2026-12-08T10:01:00Z" },
  ], null, 12));
  assert.equal(prefLinks.get("p1").source, "edit");

  // Memory diff compaction, token protection, preview clip, and summary await
  const [shortEntry] = pageRichDiffBlocks("预算 1.5 万。\n", "预算 2 万。\n");
  assert.equal(compactRichDiffDoc(shortEntry.doc).elidedChars, 0);
  const ref = "channel:2a7621cd-2891-cfb3-1e76-b6b48ccc9081";
  const [longEntry] = pageRichDiffBlocks(
    `很长的前置背景说明文字用来触发裁切，包含关联频道 ${ref} 与更多上下文 旧值 后续还有很长的未改内容提到 ${ref} 以及其他未变更条款与验收细则说明。`,
    `很长的前置背景说明文字用来触发裁切，包含关联频道 ${ref} 与更多上下文 新值 后续还有很长的未改内容提到 ${ref} 以及其他未变更条款与验收细则说明。`,
  );
  const compacted = compactRichDiffDoc(longEntry.doc);
  assert.equal(compactRichDiffDoc(longEntry.doc), compacted, "default compactRichDiffDoc memoizes by doc reference");
  assert.ok(compacted.elidedChars > 0);
  for (const n of flattenInline(compacted.doc)) {
    if (n.type === "text") assert.doesNotMatch(n.text, /channel:[0-9a-f]{1,8}$/u);
  }
  const [clipEntry] = pageRichDiffBlocks(
    "This is a fairly long introductory sentence explaining **setup** before `alpha`.\n",
    "This is a fairly long introductory sentence explaining **setup** before `beta`.\n");
  const defaultClipped = clipRichDiffPreviewDoc(clipEntry.doc);
  assert.equal(clipRichDiffPreviewDoc(clipEntry.doc), defaultClipped, "default clipRichDiffPreviewDoc memoizes by doc reference");
  assert.equal(flattenInline(clipRichDiffPreviewDoc(clipEntry.doc, 24))[0].text, "…");
  assert.equal(shouldFoldRemovedRichDiff({ kind: "removed", plainText: "会话与共写底座：".repeat(20) }), true);
  assert.equal(formatFoldedTextPreview("a  b\nc", 10), "a b c");
  const now = Date.parse("2026-12-09T12:20:00Z");
  const freshDoc = { headRevision: 155, summary: { text: "old", revision: 154, at: "2026-12-09T12:10:00Z" },
    revisionInfo: { revision: 155, kind: "edit", authors: [], conversationIds: [], basedOnRevision: 154,
      createdAt: "2026-12-09T12:19:50Z" } };
  assert.equal(shouldAwaitRevisionSummary(freshDoc, "updated", now), true);
  assert.equal(shouldAwaitRevisionSummary(freshDoc, "updated", now + 60_000), false);
});

test("memory live block window transclusion invariants, slice editing, save queue, caret mapping, and proof-term monoid",
  async () => {
  assert.equal(memoryTransclusionRenderMode({ depth: 0, isSameContainer: false, canReadHome: true }), "live_window");
  assert.equal(memoryTransclusionRenderMode({ depth: 1, isSameContainer: false, canReadHome: true }), "chip_only");
  assert.equal(memoryTransclusionSliceMode({ depth: 0, isSameContainer: false, canReadHome: true,
    hasScopedSlice: false }),
    "chip_only");
  assert.equal(memoryTransclusionEditAuthority({ canEditHome: true, isAgent: true, agentSuggestOnly: true }),
    "suggest_only");
  assert.equal(memoryTransclusionUnplaceEffect({ isHomeContainer: false, canWriteHost: true }), "remove_window_only");
  assert.deepEqual(memorySliceFocusWindow({ blockCount: 20, focusStart: 12, focusEnd: 13, contextBlocks: 1,
    maxBlocks: 6 }),
    { startBlock: 11, endBlock: 14, omittedBefore: 11, omittedAfter: 5 });

  const body = "# Plan\n\n## Storage\n\nPostgres.\n\n### Sharding\n\nBy space.\n\n## Rollout\n\n" + Array.from({
    length: 12 },
    (_, i) => `- Item ${i + 1}: detail.`).join("\n") + "\n";
  assert.equal(extractMemorySectionSlice(body, null), null);
  const stSlice = extractMemorySectionSlice(body, "storage");
  assert.equal(buildMemorySliceSavePayload(body, stSlice, "PG + Relay.").body,
    "## Storage\n\nPG + Relay.\n\n### Sharding\n\nBy space.\n");
  assert.equal(formatMemorySectionForSave("## Status", "Done."), "## Status\n\nDone.\n");

  const rollSlice = extractMemorySectionSlice(body, "rollout", { focusTexts: ["Item 9: detail."] });
  assert.equal(rollSlice.omittedBefore, 7);
  const s1 = advanceMemorySliceAfterSave(body, rollSlice, "- Item 8: detail.\n- Item 9: UPDATED.\n- Item 10: detail.");
  const serverMerged = s1.nextPageBody.replace("Postgres.", "Postgres.\n\nPeer line.");
  const reconciled = reconcileMemorySliceAgainstServerBody(serverMerged, s1.nextPageBody, s1.nextSlice);
  assert.ok(reconciled && reconciled.sliceStart > s1.nextSlice.sliceStart);
  assert.equal(reconcileMemorySliceAgainstServerBody(serverMerged.replace("UPDATED.", "REWRITTEN."), s1.nextPageBody,
    s1.nextSlice),
    null);

  assert.equal(extractEditedMemorySlices([{ blockId: "a", section: "A", kind: "changed",
    segments: [{ text: "x", change: "added" }] }]).length,
    1);
  assert.equal(stripRedundantLeadingHeading("## Itinerary\n\nLeave.", "Bali", "Itinerary"), "Leave.");
  assert.ok(findMemoryProseBlockRange("- **A**：hello.\n- **B**：world.", "B：world."));
  assert.deepEqual(resolveMemoryDiffFocusTexts([{ blockId: "s", section: "S", kind: "changed", plainText: "p1",
    doc: {} }],
    "s"),
    ["p1"]);
  const tableMd = "| Surface | Status |\n| --- | --- |\n| Memory | **Shipped** |";
  const off = resolveDiffCaretOffsetInMarkdown(tableMd, 0, tableMd.length, "Ship", "ped", { elidedBefore: true });
  assert.equal(tableMd.slice(off, off + 3), "ped");
  assert.equal(compactMemoryPreviewText(
    "### 频道房间\n\n| Surface | Status |\n| --- | --- |\n| Flow | **Shipped** in [PR #3513](https://example.com) |\n- Supports `space:flows`.").truncated,
    true);

  // Save queue serialization & coalescing
  const started = [];
  const resolvers = [];
  const q = createMemorySliceSaveQueue((draft) => {
    started.push(draft);
    return new Promise((resolve, reject) => resolvers.push({ resolve, reject }));
  });
  const p1 = q.enqueue("d1");
  const p2 = q.enqueue("d2");
  const p3 = q.enqueue("d3");
  resolvers[0].reject(new Error("fail1"));
  await assert.rejects(p1, /fail1/);
  await new Promise((r) => setTimeout(r, 0));
  resolvers[1].resolve();
  await Promise.all([p2, p3]);
  assert.deepEqual(started, ["d1", "d3"]);

  // Query key isolation & compactByDefault wiring check
  assert.match(fs.readFileSync(path.join(__dirname, "memory-live-block-window.tsx"), "utf8"),
    /pageRecentDiffBaselinePrefetchOptions\(/u);
  assert.match(fs.readFileSync(path.join(__dirname, "message-memory-embeds.tsx"), "utf8"),
    /<MemoryLiveBlockWindow[\s\S]*compactByDefault/);

  // Proof-term actor monoid & ledger dedup
  const work = (author, inst, s, e, steps) => ({
    id: `${inst}:${s}`, messageId: `${inst}:${s}`, author, senderKind: "agent", senderId: author,
      senderInstanceId: inst,
    body: "Worked", sentAt: s,
      metadata: { xmatrixProvenance: "activity", xmatrixActivity: { kind: "work", startedAt: s, endedAt: e, steps } },
  });
  const a1 = work("ag:1", "inst-1", "2026-12-06T10:00:00Z", "2026-12-06T10:01:06Z",
    [{ tool: "Edit", detail: "a.ts", diff: "+a\n+b\n-c", at: "2026-12-06T10:00:30Z" }]);
  const a2 = work("ag:1", "inst-1", "2026-12-06T10:02:00Z", "2026-12-06T10:02:13Z",
    [{ tool: "Bash", detail: "test", at: "2026-12-06T10:02:05Z" }]);
  const b1 = work("cx:2", "inst-2", "2026-12-06T10:01:30Z", "2026-12-06T10:01:48Z",
    [{ tool: "Read", detail: "b.ts", at: "2026-12-06T10:01:35Z" }]);
  const groups = buildProofTermActorGroups([a1, b1, a2]);
  assert.equal(groups.length, 2);
  assert.equal(formatActorProofLine(groups.find((g) => g.actorInstanceId === "inst-1")),
    "2 turns · 1m 19s · 2 actions");
  assert.equal(summarizeProofTermGroups(groups).compactLabel, "1m 37s · 3");

  const l1 = { spaceId: "s", channelId: "c", evaluationId: "e1", subjectBlockId: "b1", actorInstanceId: "inst-1",
    actorName: "ag:1", status: "settled",
      turns: [{ turnId: "t1", startedAt: "2026-12-06T10:00:00Z", endedAt: "2026-12-06T10:01:00Z", durationMs: 60_000,
        steps: [{ tool: "Read", detail: "a.ts", at: "2026-12-06T10:00:10Z" }] }],
        totalDurationMs: 60_000, actionCount: 1, addedLines: 0, removedLines: 0, createdAt: "2026-12-06T10:00:00Z",
          updatedAt: "2026-12-06T10:01:00Z" };
  const mergedLedger = mergeEvaluationTraceRecord(mergeEvaluationTraceRecord(undefined, { ...l1, status: "running" }),
    l1);
  assert.equal(mergedLedger.length, 1);
  assert.equal(buildProofTermActorGroups([{ ...a1, id: "t1", messageId: "t1" }], undefined,
    mergedLedger)[0].metrics.turnCount,
    1);
});
