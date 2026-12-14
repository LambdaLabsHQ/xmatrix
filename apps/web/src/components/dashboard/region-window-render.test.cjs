const assert = require("node:assert/strict");
const test = require("node:test");
require("./typescript-require.cjs").installTypeScriptRequire();

const {
  channelBlockRevealPolicy,
  coldStartListPaintPolicy,
  flowOpeningRegionGate,
  timelineTopSpacerAnchorStep,
} = require("@xmatrix/core-mbt");
const {
  armPointerDownEditIntent,
  clearPointerDownEditIntent,
  consumePointerDownEditIntent,
  resolveMarkdownCaretOffsetInSlice,
} = require("./live-block-dom-helpers.ts");
const { expandPageEditsScope } = require("./timeline-view-model.ts");

test("timelineTopSpacerAnchorStep releases unused space on the last page and compensates only actual overflow", () => {
  // Initial under-filled screen (300px in 800px viewport) with older history reserves 500px above tail.
  const initial = timelineTopSpacerAnchorStep({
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
  assert.equal(initial.topSpacerAfterPx, 500);
  assert.equal(initial.scrollTopAfterPx, 0);
  assert.equal(initial.spacerRetained, true);

  // A final page can also be empty (e.g. a cached tail was already complete).
  for (const prependedHeightPx of [0, 420, 500, 700]) {
    const lastPage = timelineTopSpacerAnchorStep({
      viewportHeightPx: 800,
      contentHeightBeforePx: 300,
      topSpacerBeforePx: initial.topSpacerAfterPx,
      scrollTopBeforePx: 0,
      anchorDocTopBeforePx: 100,
      prependedHeightPx,
      hasOlderAfter: false,
      alreadyRevealed: true,
      userDrivingScroll: false,
    });
    assert.equal(lastPage.topSpacerAfterPx, 0);
    assert.equal(lastPage.scrollTopAfterPx, prependedHeightPx === 700 ? 200 : 0);
  }

  // Cross-threshold prepend (700px added to 300px with 500px spacer): spacer -> 0, scrollTop -> 200px, 0px drift.
  const crossThreshold = timelineTopSpacerAnchorStep({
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
  assert.equal(crossThreshold.topSpacerAfterPx, 0);
  assert.equal(crossThreshold.scrollTopAfterPx, 200);
  assert.equal(crossThreshold.anchorViewportYAfterPx, crossThreshold.anchorViewportYBeforePx);

  // Short conversation confirmed `hasOlder: false` before first reveal stays top-aligned.
  const shortConv = timelineTopSpacerAnchorStep({
    viewportHeightPx: 800,
    contentHeightBeforePx: 300,
    topSpacerBeforePx: 0,
    scrollTopBeforePx: 0,
    anchorDocTopBeforePx: 100,
    prependedHeightPx: 0,
    hasOlderAfter: false,
    alreadyRevealed: false,
    userDrivingScroll: false,
  });
  assert.equal(shortConv.topSpacerAfterPx, 0);
  assert.equal(shortConv.spacerRetained, false);

  // Manual scroll yields scrollTop unconditionally.
  const manualScroll = timelineTopSpacerAnchorStep({
    viewportHeightPx: 800,
    contentHeightBeforePx: 1200,
    topSpacerBeforePx: 0,
    scrollTopBeforePx: 180,
    anchorDocTopBeforePx: 360,
    prependedHeightPx: 420,
    hasOlderAfter: true,
    alreadyRevealed: true,
    userDrivingScroll: true,
  });
  assert.equal(manualScroll.scrollTopAfterPx, 180);
});

test("channelBlockRevealPolicy isolates per-block late arrivals while allowing real AI streaming & human writes", () => {
  // Block A is revealed at (version 2, streamProgress 0).
  // Meanwhile Block B streams live AI output (version 1, streamProgress 40 -> 95).
  // A late async read for Block A arrives at (version 2, streamProgress 0) => MUST stay frozen!
  const blockALateArrival = channelBlockRevealPolicy({
    alreadyRevealed: true,
    layoutDepsReady: true,
    depFailedOrTimedOut: false,
    isCollapsedDetail: false,
    revealedBlockVersion: 2,
    incomingBlockVersion: 2,
    revealedStreamProgress: 0,
    incomingStreamProgress: 0,
    isManualRetry: false,
  });
  assert.equal(blockALateArrival.action, "keep_frozen");
  assert.equal(blockALateArrival.allowLayoutMutation, false);
  assert.equal(blockALateArrival.isRealBlockWrite, false);

  // Block B's real AI stream progress advances within the same entityVersion => allowed!
  const blockBStreamAdvance = channelBlockRevealPolicy({
    alreadyRevealed: true,
    layoutDepsReady: true,
    depFailedOrTimedOut: false,
    isCollapsedDetail: false,
    revealedBlockVersion: 1,
    incomingBlockVersion: 1,
    revealedStreamProgress: 40,
    incomingStreamProgress: 95,
    isManualRetry: false,
  });
  assert.equal(blockBStreamAdvance.action, "reveal_final");
  assert.equal(blockBStreamAdvance.allowLayoutMutation, true);
  assert.equal(blockBStreamAdvance.isRealBlockWrite, true);

  // Timed-out first reveal lands in stable failed state; manual retry recovers cleanly.
  const timedOutFirst = channelBlockRevealPolicy({
    alreadyRevealed: false,
    layoutDepsReady: false,
    depFailedOrTimedOut: true,
    isCollapsedDetail: false,
    revealedBlockVersion: 1,
    incomingBlockVersion: 1,
    revealedStreamProgress: 0,
    incomingStreamProgress: 0,
    isManualRetry: false,
  });
  assert.equal(timedOutFirst.action, "reveal_failed");
  assert.equal(timedOutFirst.nextRevealed, true);

  const manualRetry = channelBlockRevealPolicy({
    alreadyRevealed: true,
    layoutDepsReady: true,
    depFailedOrTimedOut: false,
    isCollapsedDetail: false,
    revealedBlockVersion: 1,
    incomingBlockVersion: 1,
    revealedStreamProgress: 0,
    incomingStreamProgress: 0,
    isManualRetry: true,
  });
  assert.equal(manualRetry.action, "reveal_final");
  assert.equal(manualRetry.allowLayoutMutation, true);
});

test("expandPageEditsScope covers Frame-0 trailing agent messages and retains loaded regions monotonically", () => {
  const mkAgent = (id) => ({ id, messageId: id, senderKind: "agent", body: "ok", sentAt: "2026-12-12T00:00:00Z" });
  const mkUser = (id) => ({ id, messageId: id, senderKind: "user", body: "hi", sentAt: "2026-12-12T00:00:00Z" });
  const initialTimeline = [mkUser("u1"), mkAgent("a1"), mkAgent("a2")];

  // Frame 0 (`visibleIds === undefined`) immediately includes a1 and a2 instead of empty NO_IDS.
  const frame0 = expandPageEditsScope(initialTimeline, undefined, undefined);
  assert.deepEqual(frame0, ["a1", "a2"]);

  // Prepended older adjacent region immediately enters scope while preserving chronological order.
  const withOlder = [mkAgent("a0"), ...initialTimeline];
  const afterPrepend = expandPageEditsScope(withOlder, ["a0"], frame0);
  assert.deepEqual(afterPrepend, ["a0", "a1", "a2"]);
});

test("pointerdown edit intent prevents cross-document touch hijack and resolves exact repeated-word Markdown offsets", () => {
  clearPointerDownEditIntent();

  // Clicking the SECOND occurrence of "mark" in a paragraph resolves to the exact second offset.
  const body = "First mark and **second mark** here.\n\nLower mark.";
  const secondIdx = body.indexOf("second mark");
  const resolvedSecond = resolveMarkdownCaretOffsetInSlice(
    body,
    0,
    body.indexOf("\n\n"),
    "First mark and second ",
    "mark here.",
  );
  assert.equal(body.slice(resolvedSecond, resolvedSecond + 4), "mark");
  assert.ok(resolvedSecond > secondIdx, "caret must land in the second occurrence, not the first");

  // Pressing on Flow block "Lower mark." at 'm' (offset before 'm'), then Memory embed pushes under touch:
  // click arrives on embedded Memory target => MUST be rejected as cross_target!
  const lowerStart = body.indexOf("Lower mark.");
  const lowerM = resolveMarkdownCaretOffsetInSlice(body, lowerStart, body.length, "Lower ", "mark.");
  assert.equal(body.slice(lowerM, lowerM + 5), "mark.");

  armPointerDownEditIntent({
    targetKey: "flow:sample",
    anchor: { offset: lowerM, anchorViewportTop: 312 },
    clientX: 140,
    clientY: 318,
  });
  const hijacked = consumePointerDownEditIntent("memory:ch-1:page-1:section", 140, 318);
  assert.equal(hijacked.status, "cross_target");

  // Dragging > 8px yields to scroll/selection.
  armPointerDownEditIntent({
    targetKey: "flow:sample",
    anchor: { offset: lowerM, anchorViewportTop: 312 },
    clientX: 140,
    clientY: 318,
  });
  const dragged = consumePointerDownEditIntent("flow:sample", 140, 345);
  assert.equal(dragged.status, "moved");

  // Clean press & release on the same target uses exact pointerdown offset + viewport Y.
  armPointerDownEditIntent({
    targetKey: "flow:sample",
    anchor: { offset: lowerM, anchorViewportTop: 312 },
    clientX: 140,
    clientY: 318,
  });
  const clean = consumePointerDownEditIntent("flow:sample", 142, 319);
  assert.equal(clean.status, "matched");
  assert.deepEqual(clean.anchor, { offset: lowerM, anchorViewportTop: 312 });
});

test("flowOpeningRegionGate holds stale/sparse/untargeted/unmeasured openings hidden and prevents Virtuoso mount until ready", () => {
  // Stale disk/warm cache behind catalog head MUST hold hidden and NOT mount Virtuoso
  const stale = flowOpeningRegionGate({
    hasRows: true,
    skipTailOpening: false,
    listAlreadyOpen: false,
    inPageMargin: false,
    knownHeadSeq: 120,
    windowTailSeq: 100,
    isSparseTail: false,
    hasOpeningTarget: false,
    targetInRows: false,
    targetSeekExhausted: false,
    viewportMeasured: true,
    viewportHasHeight: true,
    needsLocalExpansion: false,
    needsOlderFetch: false,
    visibleLayoutPending: false,
    readFailedOrTimedOut: false,
  });
  assert.equal(stale.phase, "hold_hidden");
  assert.equal(stale.hideOpeningTail, true);
  assert.equal(stale.showOpeningSkeleton, true);
  assert.equal(stale.mountVirtualList, false);
  assert.equal(stale.freezeOpeningAnchor, false);

  // Unloaded preview/deep-link target MUST hold hidden until target loads
  const missingTarget = flowOpeningRegionGate({
    hasRows: true,
    skipTailOpening: false,
    listAlreadyOpen: false,
    inPageMargin: false,
    knownHeadSeq: 120,
    windowTailSeq: 120,
    isSparseTail: false,
    hasOpeningTarget: true,
    targetInRows: false,
    targetSeekExhausted: false,
    viewportMeasured: true,
    viewportHasHeight: true,
    needsLocalExpansion: false,
    needsOlderFetch: false,
    visibleLayoutPending: false,
    readFailedOrTimedOut: false,
  });
  assert.equal(missingTarget.phase, "hold_hidden");
  assert.equal(missingTarget.mountVirtualList, false);

  // Unmeasured Frame 0 MUST hold hidden even for short complete channels
  const frame0Unmeasured = flowOpeningRegionGate({
    hasRows: true,
    skipTailOpening: false,
    listAlreadyOpen: false,
    inPageMargin: false,
    knownHeadSeq: 3,
    windowTailSeq: 3,
    isSparseTail: false,
    hasOpeningTarget: true,
    targetInRows: true,
    targetSeekExhausted: false,
    viewportMeasured: false,
    viewportHasHeight: true,
    needsLocalExpansion: false,
    needsOlderFetch: false,
    visibleLayoutPending: false,
    readFailedOrTimedOut: false,
  });
  assert.equal(frame0Unmeasured.phase, "hold_hidden");
  assert.equal(frame0Unmeasured.mountVirtualList, false);

  // Once head matches, target is loaded, viewport is measured & full, and layout deps settled:
  // exclusively reveals opening tail while Virtuoso mounts hidden behind it and anchor freezes.
  const reveal = flowOpeningRegionGate({
    hasRows: true,
    skipTailOpening: false,
    listAlreadyOpen: false,
    inPageMargin: false,
    knownHeadSeq: 120,
    windowTailSeq: 120,
    isSparseTail: false,
    hasOpeningTarget: true,
    targetInRows: true,
    targetSeekExhausted: false,
    viewportMeasured: true,
    viewportHasHeight: true,
    needsLocalExpansion: false,
    needsOlderFetch: false,
    visibleLayoutPending: false,
    readFailedOrTimedOut: false,
  });
  assert.equal(reveal.phase, "reveal_handover");
  assert.equal(reveal.hideOpeningTail, false);
  assert.equal(reveal.showOpeningSkeleton, false);
  assert.equal(reveal.mountVirtualList, true);
  assert.equal(reveal.hideVirtualList, true);
  assert.equal(reveal.freezeOpeningAnchor, true);
});

test("coldStartListPaintPolicy eliminates Frame-0 skeleton flash and blank virtual-list frames", () => {
  // Frame 0 before skeleton delay: never flashes skeleton while local/IDB cache loads
  const wait = coldStartListPaintPolicy({
    liveLoaded: false,
    liveCount: 0,
    hasHeldRows: false,
    heldCount: 0,
    cachedCount: 0,
    loadingOrAuthPending: true,
    skeletonDelayElapsed: false,
    virtualScrollRootReady: false,
    directRowLimit: 40,
  });
  assert.equal(wait.source, "loading_wait");
  assert.equal(wait.showSkeleton, false);
  assert.equal(wait.renderMode, "none");

  // Large cached list before scrollRoot attaches: renders DirectFirstScreen (never blank!)
  const firstScreen = coldStartListPaintPolicy({
    liveLoaded: false,
    liveCount: 0,
    hasHeldRows: false,
    heldCount: 0,
    cachedCount: 85,
    loadingOrAuthPending: true,
    skeletonDelayElapsed: true,
    virtualScrollRootReady: false,
    directRowLimit: 40,
  });
  assert.equal(firstScreen.source, "cached");
  assert.equal(firstScreen.renderMode, "direct_first_screen");
  assert.equal(firstScreen.showSkeleton, false);

  // Live catalog takeover is monotonic
  const live = coldStartListPaintPolicy({
    liveLoaded: true,
    liveCount: 85,
    hasHeldRows: false,
    heldCount: 0,
    cachedCount: 85,
    loadingOrAuthPending: false,
    skeletonDelayElapsed: true,
    virtualScrollRootReady: true,
    directRowLimit: 40,
  });
  assert.equal(live.source, "live");
  assert.equal(live.renderMode, "virtual_list");
  assert.equal(live.confirmed, true);
});
