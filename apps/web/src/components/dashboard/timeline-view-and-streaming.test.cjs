"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { createElement } = require("react");
const { renderToStaticMarkup } = require("react-dom/server");
const { QueryClient } = require("@tanstack/react-query");
const { installTypeScriptRequire } = require("./typescript-require.cjs");

installTypeScriptRequire();

const {
  channelBlockRevealPolicy,
  coldStartListPaintPolicy,
  timelineTopSpacerAnchorStep,
} = require("@xmatrix/core-mbt");
const { markdownToPageJson } = require("@xmatrix/protocol");
const {
  applyAutoFoldToTimelineRows,
  collectPrReviewStates,
  foldCompletedTimeline,
  formatPrLifecycleStatusLabel,
  prFactKey,
  prReviewBadgeCopy,
} = require("./timeline-auto-fold.ts");
const {
  assignStableTimelineRowKeys,
  attachmentCopyLabel,
  collectVisibleRowScopes,
  computeExposedHighWater,
  estimateTimelineRowHeight,
  expandInvocationScope,
  expandPageEditsScope,
  groupBySourceMessageId,
  hasNonTailRowStructureChange,
  heldScope,
  invocationRevisionOf,
  isStopCommand,
  messageAnchorId,
  messageCopyText,
  reactionReactorsSummary,
  resolveNextFirstItemIndex,
  selectInvocationPlaceholderData,
  shareMapValues,
  timelineBelongsToChannel,
  timelineRowMemberKeys,
} = require("./timeline-view-model.ts");
const {
  appendOutgoingTimelineItems,
  buildAgentWorkItems,
  buildTimeline,
  threadReplyParticipantsFromSummary,
} = require("./workspace-shell-recovered.tsx");
const {
  armPointerDownEditIntent,
  clearPointerDownEditIntent,
  consumePointerDownEditIntent,
  isAppleContextMenuCtrlClick,
  isCrossDocumentPointerIntent,
  resolveClickEditCaretTarget,
  resolveDiffCaretOffsetInMarkdown,
  resolveMarkdownCaretOffsetInSlice,
} = require("./live-block-dom-helpers.ts");
const {
  hasMissingWindowLayoutDeps,
  hydrateMissingWindowLayoutDeps,
} = require("./channel-open-bundle-cache.ts");
const {
  isFastPlainSingleLineRowBody,
  isFastRestingMarkdownRowBody,
} = require("./fast-resting-prose-row-eligibility.ts");
const {
  canRenderBodyAsRestingSurface,
  canRenderTrailingCollaborativeCursor,
  canUseRestingLiveBlockSurface,
} = require("./resting-live-block-surface.tsx");
const {
  advanceStreamRevealWithVelocity,
  atSafeRevealBoundary,
  reconcileSmoothStreamTarget,
  retargetStreamReveal,
  scheduleRevealStep,
} = require("./smooth-stream-text.ts");
const {
  computeStreamFadeDurationMs,
  computeStreamFadeFloor,
  partitionStreamingTextLeaf,
  splitStreamRevealSegments,
  updateStreamVelocity,
} = require("./stream-reveal-chunks.ts");
const { isClosingFence, splitStreamingMarkdownBlocks } = require("./streaming-markdown-blocks.ts");
const {
  STREAMING_PENDING_LINK_HREF,
  stabilizeStreamingMarkdownLinks,
} = require("./streaming-markdown-links.ts");
const { pageJsonToHast } = require("./page-doc-hast.ts");
const { renderPageHastToReact } = require("./page-doc-react-renderer.tsx");
const {
  blockAuthorsOfItems,
  formatGutterTime,
  sliceGutterAuthors,
} = require("./block-author-gutter-model.ts");
const { PLAIN_TEXT_MESSAGE_LENGTH } = require("./workspace-shell-constants.ts");

function item(id, extra = {}) {
  return {
    id: `message:${id}`,
    messageId: id,
    channelId: "ch-1",
    sequence: Number(id.replace(/\D/gu, "")) || 1,
    author: "Daniel",
    body: `Body ${id}`,
    sentAt: "2026-12-05T10:00:00.000Z",
    senderKind: "user",
    senderId: "user:u1",
    face: { kind: "user", id: "u1", name: "Daniel" },
    ...extra,
  };
}

// ============================================================================
// 1. Timeline Auto-Fold (timeline-auto-fold.ts)
// ============================================================================

test("timeline-auto-fold collapses non-contiguous PR events in place, tracks review states, and keeps prose visible", () => {
  const prEvent = (id, seq, num, fact, extra = {}) => item(id, {
    sequence: seq,
    senderKind: "app",
    senderId: "app:github",
    author: "GitHub",
    body: `PR #${num}`,
    metadata: {
      xmatrixGitHubPullRequest: {
        repository: "org/repo",
        number: num,
        url: `https://github.com/org/repo/pull/${num}`,
        ...fact,
      },
    },
    ...extra,
  });

  const opened = prEvent("p1", 1, 42, { event: "subscribed", title: "Fix scroll" });
  const prose = item("m2", { sequence: 2, body: "Reviewing PR #42" });
  const review = prEvent("p3", 3, 42, { event: "reviewed", actor: "Alice", verdict: "changes_requested", words: "Fix test" });
  const ciFail = prEvent("p4", 4, 42, { event: "ci_failed", sha: "abc1234", failed: [{ name: "web" }], more: 0 });
  const merged = prEvent("p5", 5, 42, { event: "merged", title: "Fix scroll", mergeCommitSha: "def5678" });
  const releaseRun = item("r6", {
    sequence: 6,
    senderKind: "app",
    senderId: "app:github",
    author: "GitHub",
    body: "Production Release v2.1.0 from def5678",
    metadata: {
      xmatrixGitHubWorkflowRun: {
        kind: "completed",
        repository: "org/repo",
        run: { name: "Release v2.1.0", number: 7, url: "https://github.com/org/repo/actions/runs/7" },
        verdict: "passed",
      },
    },
  });

  assert.equal(prFactKey({ repository: "Org/Repo", number: 42 }), "org/repo#42");
  assert.equal(collectPrReviewStates([opened, review]).get("org/repo#42"), "changes_requested");
  assert.equal(prReviewBadgeCopy("changes_requested", 2)?.label, "Changes requested · 2 pending");
  assert.equal(prReviewBadgeCopy("pending_review")?.label, "Pending review");
  assert.equal(prReviewBadgeCopy("changes_requested", 2, "zh")?.label, "待修改 · 2 项待定");
  assert.equal(prReviewBadgeCopy("pending_review", 0, "zh")?.label, "待评审");
  assert.equal(prReviewBadgeCopy("approved")?.tone, "settled");
  assert.equal(prReviewBadgeCopy("approved")?.label, "Approved");
  assert.equal(prReviewBadgeCopy("settled"), null);
  assert.equal(formatPrLifecycleStatusLabel("released", "v2.1.0", "en"), "Released v2.1.0");
  assert.equal(formatPrLifecycleStatusLabel("released", "v2.1.0", "zh"), "已发布 v2.1.0");
  assert.equal(formatPrLifecycleStatusLabel("ci_passed", undefined, "en"), "CI passed");
  assert.equal(formatPrLifecycleStatusLabel("ci_failed", undefined, "zh"), "CI 失败");

  // Full lifecycle (opened -> ci_failed -> merged -> release matched by SHA) collapses at first-seen index 0.
  const entries = foldCompletedTimeline([opened, prose, review, ciFail, merged, releaseRun], { lastReadSequence: 10 });
  assert.equal(entries.length, 3);
  assert.equal(entries[0].kind, "pr_lifecycle");
  assert.equal(entries[0].status, "released");
  assert.equal(entries[0].statusLabel, "已发布 v2.1.0");
  assert.equal(entries[0].collapsed, true);
  assert.equal(entries[1].item.messageId, "m2");
  assert.equal(entries[2].item.messageId, "p3", "human PR review words never collapse");

  // Unread or failed PR stays expanded (`needsAttention`), and multi_event mode keeps single-row slips untouched.
  const unreadEntries = foldCompletedTimeline([opened, ciFail], { lastReadSequence: 1 });
  assert.equal(unreadEntries[0].needsAttention, true);
  assert.equal(unreadEntries[0].collapsed, false);
  const multiOnly = foldCompletedTimeline([opened, prose], { prCollapseMode: "multi_event" });
  assert.equal(multiOnly[0].kind, "item");

  const adapted = applyAutoFoldToTimelineRows([opened, prose, merged], { expandedGroupIds: new Set(["fold-pr:org/repo#42"]) });
  assert.equal(adapted[0].autoFold?.collapsed, false);
});

// ============================================================================
// 2. Timeline View Model & Faces (timeline-view-model.ts, workspace-shell-recovered.tsx)
// ============================================================================

test("timeline-view-model manages scopes, stable keys, prepend offsets, placeholder data, and height estimates", () => {
  const m1 = item("m1", { sequence: 1, body: "Ping @claude please" });
  const m2 = item("m2", { sequence: 2, senderKind: "agent", body: "Working on it" });
  const m3 = item("m3", { sequence: 3, body: "@claude:1:stop" });
  const byId = new Map([["m1", m1], ["m2", m2], ["m3", m3]]);

  assert.equal(isStopCommand(m3), true);
  assert.equal(isStopCommand(m1), false);
  assert.equal(messageAnchorId(m1), "message:m1");
  assert.equal(messageCopyText(item("ev", { isEvent: true, author: "Alice", body: "joined" })), "Alice - joined");
  assert.equal(timelineBelongsToChannel([m1, m2], "ch-1"), true);
  assert.equal(attachmentCopyLabel("a.png", false, true), "Copied a.png");
  assert.equal(
    reactionReactorsSummary(
      { emoji: "👍", count: 2, reactors: [{ identityId: "u1", label: "Daniel" }, { identityId: "u2", label: "Alice" }] },
      "u1",
    ),
    "You and Alice",
  );

  // Scopes & placeholder preservation across prose autosaves with unchanged summons.
  const vis = collectVisibleRowScopes([{ data: m1 }, { data: m2 }], byId);
  assert.deepEqual(vis.agentIds, ["m2"]);
  assert.deepEqual(expandPageEditsScope([m1, m2], undefined, undefined), ["m2"]);
  assert.ok(expandInvocationScope([m1, m2, m3], ["m1"], []).includes("m1"));
  const scope1 = heldScope(null, "ch-1", ["m1", "m2"]);
  assert.equal(heldScope(scope1, "ch-1", ["m1"]), scope1);

  const revBefore = invocationRevisionOf(m1);
  const revSameSummon = invocationRevisionOf({ ...m1, body: "Ping @claude please check now", editedAt: "2026-12-05T10:01:00Z" });
  const placeholder = selectInvocationPlaceholderData(
    { launches: [{ launchId: "l1", sourceMessageId: "m1" }], nextCursor: null },
    new Map([["m1", revBefore]]),
    new Map([["m1", revSameSummon]]),
  );
  assert.equal(placeholder?.launches.length, 1);
  assert.equal(groupBySourceMessageId(placeholder.launches).get("m1")?.length, 1);
  const prevMap = new Map([["a", [1]]]);
  assert.equal(shareMapValues(prevMap, new Map([["a", [1]]])), prevMap);

  // Prepend index shift, non-tail structure check, stable row keys, high-water, and height estimates.
  const prevRows = [m2, m3];
  const nextRows = [m1, m2, m3];
  const idx = resolveNextFirstItemIndex(
    { channelId: "ch-1", itemIds: prevRows.map((r) => r.id), itemMemberKeys: prevRows.map(timelineRowMemberKeys) },
    "ch-1",
    nextRows,
    1_000_000,
  );
  assert.deepEqual(idx, { prependedCount: 1, nextFirstItemIndex: 999_999 });
  assert.equal(resolveNextFirstItemIndex({ channelId: "ch-old", itemIds: [m2.id] }, "ch-1", nextRows, 999_999).nextFirstItemIndex, 1_000_000);
  assert.equal(hasNonTailRowStructureChange({ channelId: "ch-1", itemIds: [m2.id] }, "ch-1", nextRows), true);
  assert.equal(hasNonTailRowStructureChange({ channelId: "ch-1", itemIds: [m1.id] }, "ch-1", nextRows), false);

  const foldGroup = { id: "connector-calls:c1", connectorCalls: [item("c1"), item("c2")] };
  const k1 = assignStableTimelineRowKeys([foldGroup], new Map());
  const splitGroups = [
    { id: "connector-calls:c1", connectorCalls: [item("c1")] },
    { id: "connector-calls:c2", connectorCalls: [item("c2")] },
  ];
  const k2 = assignStableTimelineRowKeys(splitGroups, k1.nextByMemberId);
  assert.notEqual(k2.rowKeyById.get("connector-calls:c1"), k2.rowKeyById.get("connector-calls:c2"));

  assert.equal(computeExposedHighWater([{ data: { ...m2, attachedWorkTraces: [item("w9", { sequence: 9 })] } }], "ch-1").get("ch-1"), 9);
  assert.equal(estimateTimelineRowHeight(item("rec", { recalledAt: "2026-12-05T10:00:00Z" })), 32);
  assert.ok(estimateTimelineRowHeight(item("long", { body: "line\n".repeat(10) })) > 100);
});

test("timeline-faces resolves human, xMatrix system, agent harness, external Slack, relayed, and dock faces", () => {
  const reader = { id: "reader-1", email: "ada@example.com", name: "Ada" };
  let seq = 0;
  const rawMsg = (from, extra = {}) => ({
    messageId: `m-${++seq}`,
    channelId: "c1",
    sequence: seq,
    body: "hello",
    sentAt: `2026-10-21T10:00:${String(seq).padStart(2, "0")}Z`,
    from: { email: "", ...from },
    ...extra,
  });
  const reg = { ownerUserId: "o1", machineId: "mac", harness: "codex" };
  const built = buildTimeline([
    rawMsg({ kind: "user", label: "Grace", userId: "g1" }),
    rawMsg({ kind: "user", label: "xMatrix", userId: "o1" }, { metadata: { xmatrixSystemNotice: true } }),
    rawMsg({ kind: "agent", label: "codex", instanceLabel: "codex:1", userId: "o1", instanceId: "c1:1", registration: reg }),
    rawMsg({ kind: "user", label: "Lin", userId: "slack:U1", avatarUrl: "https://slack.test/lin.png" }),
  ], null, [], reader);
  assert.deepEqual(built.map((r) => r.face.kind), ["user", "system", "agent", "external"]);

  const pending = appendOutgoingTimelineItems([], [{
    clientMessageId: "tmp-1",
    channelId: "c1",
    body: "hi",
    attachments: [],
    appMentions: [],
    sentAt: "2026-10-21T10:01:00Z",
    status: "pending",
  }], "c1", reader);
  assert.equal(pending[0].face.id, "reader-1");

  const root = rawMsg({ kind: "user", label: "Ada", userId: "reader-1" }, {
    thread: {
      channelId: "t1",
      replyCount: 1,
      replies: [rawMsg({ kind: "agent", label: "codex", userId: "o1", instanceId: "t1:1", registration: reg }, { channelId: "t1" })],
    },
  });
  assert.equal(threadReplyParticipantsFromSummary(root)[0].face.harness, "codex");

  const ch = {
    id: "c1",
    spaceId: "s1",
    name: "c",
    mode: "open",
    presence: {
      channelId: "c1",
      humans: new Map(),
      instances: new Map([["c1:1", {
        id: "c1:1",
        channelId: "c1",
        agentName: "codex",
        label: "codex:1",
        status: "online",
        connectedAt: "2026-10-21T10:00:00Z",
        registration: reg,
      }]]),
    },
  };
  const work = buildAgentWorkItems(ch, [], []);
  assert.equal(work[0].face.harness, "codex");
});

// ============================================================================
// 3. Region Window Render, Folded Private Prepend & Resting Row Eligibility
// ============================================================================

test("region-window policies, pointerdown edit intents, and folded private prepend skip hidden receipts", async (t) => {
  // Core-MBT top spacer, block reveal isolation, and cold-start list paint policy.
  const initSpacer = timelineTopSpacerAnchorStep({
    viewportHeightPx: 800,
    contentHeightBeforePx: 300,
    topSpacerBeforePx: 0,
    scrollTopBeforePx: 0,
    anchorDocTopBeforePx: 100,
    prependedHeightPx: 0,
    hasOlderAfter: true,
    alreadyRevealed: false,
    userDrivingScroll: false,
  });
  assert.equal(initSpacer.topSpacerAfterPx, 500);
  const crossSpacer = timelineTopSpacerAnchorStep({
    viewportHeightPx: 800,
    contentHeightBeforePx: 300,
    topSpacerBeforePx: 500,
    scrollTopBeforePx: 0,
    anchorDocTopBeforePx: 100,
    prependedHeightPx: 700,
    hasOlderAfter: true,
    alreadyRevealed: true,
    userDrivingScroll: false,
  });
  assert.equal(crossSpacer.topSpacerAfterPx, 0);
  assert.equal(crossSpacer.scrollTopAfterPx, 200);

  assert.equal(
    channelBlockRevealPolicy({
      alreadyRevealed: true,
      layoutDepsReady: true,
      depFailedOrTimedOut: false,
      isCollapsedDetail: false,
      revealedBlockVersion: 2,
      incomingBlockVersion: 2,
      revealedStreamProgress: 0,
      incomingStreamProgress: 0,
      isManualRetry: false,
    }).action,
    "keep_frozen",
  );
  assert.equal(
    coldStartListPaintPolicy({
      liveLoaded: false,
      liveCount: 0,
      hasHeldRows: false,
      heldCount: 0,
      cachedCount: 85,
      loadingOrAuthPending: true,
      skeletonDelayElapsed: true,
      virtualScrollRootReady: false,
      directRowLimit: 40,
    }).renderMode,
    "direct_first_screen",
  );

  // Pointer-down edit intent prevents cross-target touch hijack and resolves caret offsets.
  clearPointerDownEditIntent();
  const body = "First mark and **second mark** here.\n\nLower mark.";
  const pos2 = resolveMarkdownCaretOffsetInSlice(body, 0, body.indexOf("\n\n"), "First mark and second ", "mark here.");
  assert.equal(body.slice(pos2, pos2 + 4), "mark");
  assert.ok(resolveDiffCaretOffsetInMarkdown(body, 0, body.length, "Lower ", "mark.", { elidedBefore: true }) > 30);

  armPointerDownEditIntent({ targetKey: "flow:1", anchor: { offset: pos2, anchorViewportTop: 200 }, clientX: 100, clientY: 100 });
  assert.equal(isCrossDocumentPointerIntent("memory:1"), true);
  assert.equal(consumePointerDownEditIntent("memory:1", 100, 100).status, "cross_target");
  armPointerDownEditIntent({ targetKey: "flow:1", anchor: { offset: pos2, anchorViewportTop: 200 }, clientX: 100, clientY: 100 });
  assert.equal(consumePointerDownEditIntent("flow:1", 100, 140).status, "moved");
  armPointerDownEditIntent({ targetKey: "flow:1", anchor: { offset: pos2, anchorViewportTop: 200 }, clientX: 100, clientY: 100 });
  const resolved = resolveClickEditCaretTarget("flow:1", { ownerDocument: undefined }, body, 101, 101);
  assert.equal(resolved.action, "open");
  assert.equal(isAppleContextMenuCtrlClick({ ctrlKey: false }), false);

  // Folded private connector prepend skips hidden receipts when their command is present, but flags orphan receipts.
  const qc = new QueryClient();
  const privMsgs = Array.from({ length: 4 }, (_, i) => [
    {
      channelId: "ch-mail",
      sequence: 2 * i + 1,
      messageId: `call-${i}`,
      from: { kind: "agent", identityId: "agent:a", instanceId: "one" },
      body: `@gmail:read:1a22e067b22ec${100 + i}`,
      metadata: { xmatrixConnectorResultVisibility: "private" },
    },
    {
      channelId: "ch-mail",
      sequence: 2 * i + 2,
      messageId: `receipt-${i}`,
      replyToMessageId: `call-${i}`,
      from: { kind: "app", identityId: "app:gmail" },
      body: "App connector command status:\n- Read mail: completed; Result: [hidden — private call].",
      metadata: { xmatrixProvenance: "system_fact", xmatrixPrivateConnectorResultOwner: "user-1" },
    },
  ]).flat();
  t.after(() => qc.clear());
  const depsInput = { queryClient: qc, userId: "user-1", channelId: "ch-mail", token: "tok", spaceId: "sp", messages: privMsgs, prepending: true };
  assert.equal(hasMissingWindowLayoutDeps(depsInput), false);
  await hydrateMissingWindowLayoutDeps(depsInput);
  assert.equal(hasMissingWindowLayoutDeps({ ...depsInput, messages: privMsgs.slice(1) }), true);
});

test("fast-resting-prose-row-eligibility and resting-live-block-surface classify eligible vs interactive bodies", () => {
  assert.equal(isFastPlainSingleLineRowBody("Hello world"), true);
  assert.equal(isFastPlainSingleLineRowBody(""), false);
  assert.equal(isFastPlainSingleLineRowBody(" leading"), false);
  assert.equal(isFastPlainSingleLineRowBody("**bold**"), false);
  assert.equal(isFastPlainSingleLineRowBody("a".repeat(PLAIN_TEXT_MESSAGE_LENGTH + 1)), false);

  assert.equal(isFastRestingMarkdownRowBody("# Heading\n\n- **Bold** `code` [link](https://example.com)"), true);
  assert.equal(isFastRestingMarkdownRowBody("Ping @claude:1"), false);
  assert.equal(isFastRestingMarkdownRowBody("```ts\ncode\n```"), false);
  assert.equal(isFastRestingMarkdownRowBody("- [ ] task"), false);
  assert.equal(isFastRestingMarkdownRowBody("See page:1234"), false);

  assert.equal(canRenderBodyAsRestingSurface("Simple prose with **bold**."), true);
  assert.equal(canRenderBodyAsRestingSurface("Ping @claude"), false);
  assert.equal(canRenderBodyAsRestingSurface("See #general"), false);
  assert.equal(canRenderBodyAsRestingSurface("See [上线审查](channel:9dfa3ba0-105f-9bee-ae48-8ee95640950b)"), false);
  assert.equal(canRenderBodyAsRestingSurface("点 [重新授权](xmatrix:connector/bingwebmaster)"), false);
  assert.equal(canRenderBodyAsRestingSurface("```norn\nrun\n```"), false);

  assert.equal(canRenderTrailingCollaborativeCursor(undefined, "hello"), true);
  assert.equal(canRenderTrailingCollaborativeCursor({ streaming: true }, "hello"), false);
  assert.equal(canRenderTrailingCollaborativeCursor({ editEndOffset: 2 }, "hello"), false);
  assert.equal(canRenderTrailingCollaborativeCursor({ editEndOffset: 5 }, "hello"), true);

  assert.equal(
    canUseRestingLiveBlockSurface({ persistent: true, mode: "edit", autoFocus: false, initialBody: "Plain prose" }),
    true,
  );
  assert.equal(
    canUseRestingLiveBlockSurface({ persistent: true, mode: "edit", autoFocus: true, initialBody: "Plain prose" }),
    false,
  );
  assert.equal(
    canUseRestingLiveBlockSurface({ persistent: true, mode: "edit", autoFocus: false, initialBody: "Plain", commentAnchors: [{}] }),
    false,
  );
});

// ============================================================================
// 4. Streaming Reveal, Markdown Blocks/Links & Block Author Gutter Model
// ============================================================================

test("smooth-stream-text and stream-reveal-chunks pace velocity, guard safe boundaries, and partition fade windows", () => {
  // Velocity EWMA & fade duration coupling.
  const s1 = updateStreamVelocity(null, 20, 1_000);
  const s2 = updateStreamVelocity(s1, 40, 1_100);
  assert.ok(s2.velocity > s1.velocity);
  const afterPause = updateStreamVelocity(s2, 10, 5_000);
  assert.ok(afterPause.velocity > 0);
  assert.ok(computeStreamFadeDurationMs(0.025) > computeStreamFadeDurationMs(0.3));
  assert.equal(computeStreamFadeDurationMs(undefined), 175);

  // Safe reveal boundaries never split surrogate pairs, ** delimiters, task prefixes, or markdown links.
  assert.equal(atSafeRevealBoundary("A😀B", 2), 3);
  assert.equal(atSafeRevealBoundary("Hello **bold**", 7), 8);
  assert.equal(atSafeRevealBoundary("- [x] Done", 3), 6);
  assert.equal(atSafeRevealBoundary("See [doc](https://example.com/a_(b)) now", 15), 36);

  // Retargeting, velocity advancement, reconciliation across streaming -> persisted handoff, and scheduling.
  const r0 = reconcileSmoothStreamTarget(null, "Hello", true, false);
  assert.deepEqual(r0, { target: "Hello", shown: 5 });
  const r1 = retargetStreamReveal(r0, "Hello world!");
  assert.deepEqual(r1, { target: "Hello world!", shown: 5 });
  const adv = advanceStreamRevealWithVelocity(r1, 32, 0.2, 0);
  assert.ok(adv.reveal.shown > 5);
  assert.ok(reconcileSmoothStreamTarget(r1, "Hello world!", false, false) !== null, "drains remaining suffix on persist");
  assert.equal(reconcileSmoothStreamTarget(null, "Static", false, false), null);
  const cancelStep = scheduleRevealStep(50, () => {});
  cancelStep();

  // Segment splitting (CJK 1-cp chunks, Latin word+space, surrogates) and fade-window partitioning.
  const segs = splitStreamRevealSegments("你好 world😀", 10);
  assert.deepEqual(segs.map((s) => [s.start, s.text]), [[10, "你"], [11, "好"], [12, " "], [13, "world"], [18, "😀"]]);
  const floor = computeStreamFadeFloor(300, 0);
  assert.ok(floor > 0 && floor % 48 === 0);
  const part = partitionStreamingTextLeaf("Hello world", 0, 6);
  assert.equal(part.settledPrefix, "Hello ");
  assert.equal(part.fadingChunks.map((c) => c.text).join(""), "world");
});

test("streaming-markdown-blocks splits finalized blocks and streaming-markdown-links stabilizes pending URLs", () => {
  // Streaming block splitter isolates finalized blocks while keeping fences, loose lists, and attributed quotes intact.
  const md = "First paragraph.\n\n```ts\nconst a = 1;\n\nconst b = 2;\n```\n\n> Quote\n\n— [Source](https://example.com)\n\nTail typing";
  const split = splitStreamingMarkdownBlocks(md);
  assert.equal(split.stableBlocks.length, 3);
  assert.equal(split.activeTail, "Tail typing");
  assert.equal(md.slice(split.stableOffset), "Tail typing");
  assert.equal(isClosingFence("```  ", "`", 3), true);
  assert.equal(isClosingFence("``", "`", 3), false);
  // Footnotes / reference definitions stay single-pass.
  assert.equal(splitStreamingMarkdownBlocks("Para[^1]\n\n[^1]: note").stableBlocks.length, 0);

  // Streaming link stabilizer rewrites unclosed URLs without touching closed links, images, or code spans.
  const openLink = "Read [**docs**](https://example.org/guide/start";
  const stab = stabilizeStreamingMarkdownLinks(openLink);
  assert.equal(stab.stabilized, true);
  assert.equal(stab.text, `Read [**docs**](${STREAMING_PENDING_LINK_HREF})`);
  assert.equal(stabilizeStreamingMarkdownLinks("See [Wiki](https://en.wikipedia.org/wiki/Foo_(bar))").stabilized, false);
  assert.equal(stabilizeStreamingMarkdownLinks("![img](https://example.org/a.png").stabilized, false);
  assert.equal(stabilizeStreamingMarkdownLinks("`[code](https://example.org/a`").stabilized, false);

  // SSR parity: pending streaming link renders non-clickable span; closed link renders clickable <a>.
  const pendingDoc = markdownToPageJson(stab.text, { includeSourceSpans: true });
  const pendingHast = pageJsonToHast(pendingDoc, new Set(), { count: 0 }, { allowPendingStreamingLink: true });
  const pendingHtml = renderToStaticMarkup(createElement("div", null, renderPageHastToReact(pendingHast, {})));
  assert.match(pendingHtml, /data-streaming-link="pending"/);
  assert.doesNotMatch(pendingHtml, /<a\b/);

  const closedDoc = markdownToPageJson(`${openLink})`, { includeSourceSpans: true });
  const closedHast = pageJsonToHast(closedDoc, new Set(), { count: 0 });
  const closedHtml = renderToStaticMarkup(createElement("div", null, renderPageHastToReact(closedHast, {})));
  assert.match(closedHtml, /<a[^>]+href="https:\/\/example\.org\/guide\/start"/);
});

test("block-author-gutter-model deduplicates authors/co-editors, slices overflow, and formats gutter timestamps", () => {
  const authors = blockAuthorsOfItems([
    item("m1", {
      author: "Daniel",
      senderKind: "user",
      senderId: "u1",
      editedAt: "2026-12-05T11:00:00Z",
      editedBy: { kind: "agent", label: "claude:1", instanceId: "a1", agentName: "claude" },
    }),
    item("m2", { author: "Daniel", senderKind: "user", senderId: "u1" }),
    item("m3", { author: "Alice", senderKind: "user", senderId: "u2", face: { kind: "user", id: "u2", name: "Alice" } }),
    item("m4", { author: "GitHub", senderKind: "app", senderId: "github", face: { kind: "app", id: "github", name: "GitHub" } }),
  ]);
  assert.equal(authors.length, 4);
  const sliced = sliceGutterAuthors(authors, 3);
  assert.equal(sliced.visible.length, 3);
  assert.equal(sliced.overflowCount, 1);

  const ref = new Date("2026-12-05T15:00:00.000Z");
  assert.ok(formatGutterTime("2026-12-05T10:30:00.000Z", ref, "en-US", "UTC")?.includes("10:30"));
  assert.equal(formatGutterTime("2026-11-01T10:30:00.000Z", ref, "en-US", "UTC"), "Nov 1");
  assert.equal(formatGutterTime("2025-11-01T10:30:00.000Z", ref, "en-US", "UTC"), "Nov 2025");
  assert.equal(formatGutterTime("invalid", ref, "en-US", "UTC"), null);
  assert.equal(formatGutterTime(null, ref), null);
});

test("paragraph authors use stable user and instance keys, including on legacy edits", () => {
  const user = { kind: "user", userId: "u1", label: "Lee" };
  const base = { author: "Lee", senderKind: "user", senderId: "user:u1" };
  assert.equal(blockAuthorsOfItems([item("p1", { ...base, editedBy: user })]).length, 1);
  const paragraphCoauthors = [
    user, { kind: "agent", instanceId: "a1", label: "Writer" },
    { kind: "agent", instanceId: "a2", label: "Writer" },
    { kind: "user", userId: "u2", label: "Lee" },
  ];
  const authors = blockAuthorsOfItems([item("p1", { ...base, paragraphCoauthors, editedBy: user })]);
  assert.deepEqual(authors.map(author => author.key), ["user:u1", "agent:a1", "agent:a2", "user:u2"]);
});
