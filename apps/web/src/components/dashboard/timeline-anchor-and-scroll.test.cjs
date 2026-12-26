"use strict";

const path = require("node:path");
const test = require("node:test");
const assert = require("node:assert/strict");
const { installTypeScriptRequire, loadTypeScriptModule } = require("./typescript-require.cjs");
const { createTestClock } = require("./test-fixtures.cjs");

installTypeScriptRequire();

const {
  TIMELINE_HOST_REPARENTING_ATTR,
  adoptTimelineRowHost,
  estimateOpeningRowsLowerBoundPx,
  estimateOpeningTailRowCount,
} = require("./timeline-opening-tail.tsx");
const { openingViewportMeasureNeeded } = require("@xmatrix/core-mbt");
const {
  cachedEditedMemorySlices,
  cachedPageRichDiffBlocks,
  prewarmOpenBundleDiffs,
} = require("./page-diff-cache.ts");
const {
  armJump,
  beginJumpSeek,
  findCommentElementInMessageRow,
  findHeadingElementInMessageRow,
  findTimelineJumpRowIndex,
  finishJumpSeek,
  isTimelineJumpTargetLanded,
  promoteLocationHashJump,
  promoteLocationHashSectionJump,
  reconcileJumpForChannel,
  resolveTimelineJumpTarget,
  scrollTimelineJumpTarget,
  shouldAutoExpandFoldForJump,
  shouldHighlightMessageJump,
  stepJumpSettle,
  timelineJumpKey,
} = require("./use-message-jump.ts");

const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148";
const DESKTOP = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/141.0 Safari/537.36";

function listenedRoot(fields = {}) {
  const listeners = new Map();
  return {
    listeners,
    emit: (name, event = {}) => listeners.get(name)?.(event),
    root: {
      ...fields,
      addEventListener: (name, callback) => listeners.set(name, callback),
      removeEventListener: (name, callback) => {
        if (listeners.get(name) === callback) listeners.delete(name);
      },
    },
  };
}

function loadScrollRest(userAgent) {
  const clock = createTestClock(0);
  const mod = loadTypeScriptModule(path.join(__dirname, "timeline-scroll-rest.ts"), {
    globals: {
      navigator: { userAgent },
      setTimeout: clock.setTimeout,
      clearTimeout: clock.clearTimeout,
    },
  });
  return { mod, clock };
}

function createAnchorHarness({ userAgent = DESKTOP, withLowerEditableRow = false } = {}) {
  const clock = createTestClock(0);
  let contentTop = 100;
  let lowerRowExtraTop = 0;
  let rootTop = 0;
  const observers = [];
  const frames = new Set();
  const microtasks = [];
  const flushMicro = () => {
    while (microtasks.length) microtasks.shift()();
  };
  class LayoutObserver {
    constructor(callback) {
      this.callback = callback;
      this.connected = true;
      observers.push(this);
    }
    observe() {}
    unobserve() {}
    disconnect() { this.connected = false; }
  }
  const content = {
    getBoundingClientRect: () => ({
      top: rootTop + contentTop - root.scrollTop,
      bottom: rootTop + contentTop + 100 - root.scrollTop,
    }),
  };
  const row = {
    id: "message:reader",
    getBoundingClientRect: content.getBoundingClientRect,
    lastElementChild: content,
    children: [],
    hasAttribute: () => false,
  };
  const lowerContent = {
    getBoundingClientRect: () => ({
      top: rootTop + 260 + lowerRowExtraTop - root.scrollTop,
      bottom: rootTop + 340 + lowerRowExtraTop - root.scrollTop,
    }),
  };
  const lowerRow = {
    id: "message:editing",
    getBoundingClientRect: lowerContent.getBoundingClientRect,
    lastElementChild: lowerContent,
    children: [],
    hasAttribute: () => false,
    closest: (sel) => (sel === "[id^='message:']" ? lowerRow : null),
  };
  const allRows = withLowerEditableRow ? [row, lowerRow] : [row];
  let mounted = true;
  const docListeners = new Map();
  const ownerDocument = {
    activeElement: null,
    getElementById: (id) => (mounted ? (allRows.find((r) => r.id === id) ?? null) : null),
    addEventListener: (name, fn) => docListeners.set(name, fn),
    removeEventListener: (name, fn) => {
      if (docListeners.get(name) === fn) docListeners.delete(name);
    },
  };
  const { root, listeners } = listenedRoot({
    scrollTop: 0,
    scrollHeight: 2000,
    clientHeight: 600,
    scrollBy(arg0, arg1) {
      const dy = typeof arg0 === "number" ? (arg1 ?? 0) : (arg0?.top ?? 0);
      root.scrollTop = Math.max(0, Math.min(root.scrollHeight - root.clientHeight, root.scrollTop + dy));
    },
    children: allRows,
    ownerDocument,
    contains: (element) => mounted && allRows.includes(element),
    getBoundingClientRect: () => ({ top: rootTop, bottom: rootTop + 600 }),
    querySelectorAll: () => (mounted ? allRows : []),
  });

  const scrollRest = loadScrollRest(userAgent).mod;
  const mod = loadTypeScriptModule(path.join(__dirname, "timeline-reading-anchor.ts"), {
    mocks: {
      "./timeline-scroll-rest": scrollRest,
      "@xmatrix/core-mbt": require("@xmatrix/core-mbt"),
      react: {
        useCallback: (cb) => cb,
        useEffect: () => {},
        useMemo: (factory) => factory(),
        useRef: (current) => ({ current }),
      },
    },
    globals: {
      navigator: { userAgent },
      performance: { now: clock.now },
      setTimeout: clock.setTimeout,
      clearTimeout: clock.clearTimeout,
      requestAnimationFrame: (cb) => {
        frames.add(cb);
        return cb;
      },
      cancelAnimationFrame: (cb) => frames.delete(cb),
      queueMicrotask: (cb) => microtasks.push(cb),
      MutationObserver: LayoutObserver,
      ResizeObserver: LayoutObserver,
    },
  });

  const anchor = mod.useTimelineReadingAnchor(root);
  return {
    mod,
    anchor,
    root,
    docListeners,
    start(options) {
      const key = {};
      anchor.snapshot(key);
      anchor.apply(key, options);
    },
    setMounted(v) { mounted = v; },
    setRowId(id) { row.id = id; },
    input(type = "wheel") {
      listeners.get(type)?.({ type });
      flushMicro();
    },
    resize() {
      for (const o of observers.slice()) if (o.connected) o.callback();
    },
    focusLowerRow(tagName = "DIV") {
      const editor = {
        tagName,
        isContentEditable: tagName === "DIV",
        closest: (sel) => (sel === "[id^='message:']" ? lowerRow : null),
      };
      ownerDocument.activeElement = editor;
      listeners.get("focusin")?.({ target: editor });
    },
    growBetweenRows(delta) { lowerRowExtraTop += delta; },
    lowerRowTop: () => lowerContent.getBoundingClientRect().top - rootTop,
    scrollBy(delta, { input = false, emit = true } = {}) {
      if (input) listeners.get("wheel")?.({ type: "wheel" });
      root.scrollTop = Math.max(0, Math.min(root.scrollHeight - root.clientHeight, root.scrollTop + delta));
      flushMicro();
      if (emit) listeners.get("scroll")?.();
    },
    virtuosoScrollBy(delta) {
      root.scrollBy({ behavior: "auto", top: delta });
    },
    growAbove(delta) { contentTop += delta; },
    shiftRootTop(delta) { rootTop += delta; },
    textTop: () => content.getBoundingClientRect().top - rootTop,
    scrollTop: () => root.scrollTop,
    paint() {
      const ready = [...frames];
      for (const f of ready) if (frames.delete(f)) f(clock.now());
    },
    advance: clock.advance,
    active: () => observers.some((o) => o.connected) || listeners.size > 0,
    pendingTimers: () => clock.pending() + frames.size,
  };
}

// ============================================================================
// 1. Timeline Scroll Rest (timeline-scroll-rest.ts)
// ============================================================================

test("timelineScrollRest detects iPhone WebKit, waits for flick/touch rest, and cleans up on abort", async () => {
  const desktop = loadScrollRest(DESKTOP);
  const iphone = loadScrollRest(IPHONE);
  assert.equal(desktop.mod.SCROLLING_MOVES_NO_ROWS, false);
  assert.equal(iphone.mod.SCROLLING_MOVES_NO_ROWS, true);

  // Flick + touch hold delays resolution until finger lifts and quiet interval elapses.
  const { root, emit, listeners } = listenedRoot();
  let resolved = false;
  const p = iphone.mod.timelineScrollRest(root).then(() => { resolved = true; });
  iphone.clock.advance(100);
  emit("scroll");
  iphone.clock.advance(200);
  assert.equal(resolved, false);
  emit("touchstart");
  iphone.clock.advance(1_000);
  assert.equal(resolved, false);
  emit("touchend", { touches: [] });
  iphone.clock.advanceBy(150);
  await p;
  assert.equal(resolved, true);
  assert.equal(listeners.size, 0);

  // Abort resolves immediately and cleans up listeners even while touching.
  const ac = new AbortController();
  let abortedResolved = false;
  const p2 = iphone.mod.timelineScrollRest(root, ac.signal).then(() => { abortedResolved = true; });
  emit("touchstart");
  ac.abort();
  await p2;
  assert.equal(abortedResolved, true);
  assert.equal(listeners.size, 0);
});

// ============================================================================
// 2. Timeline Reading Anchor (timeline-reading-anchor.ts)
// ============================================================================

test("useTimelineReadingAnchor prepend mode compensates growth, mediates scrollBy, settles, and handles iOS/header shifts", () => {
  // Desktop prepend: compensates above-viewport growth, suppresses duplicate Virtuoso scrollBy, releases on quiet.
  const tl = createAnchorHarness();
  tl.start();
  tl.growAbove(240);
  tl.resize();
  assert.equal(tl.textTop(), 100);
  assert.equal(tl.scrollTop(), 240);
  // Delayed Virtuoso scrollBy echo is mediated through single owner with 0px double-compensation.
  tl.virtuosoScrollBy(240);
  assert.equal(tl.textTop(), 100);
  assert.equal(tl.scrollTop(), 240);
  // Quiet layout releases at settle interval and clears timers.
  tl.advance(1_000);
  assert.equal(tl.active(), false);
  assert.equal(tl.pendingTimers(), 0);

  // Header-only older skeleton mount/unmount absorbs shift synchronously before paint.
  const hdrKey = {};
  tl.anchor.snapshotHeaderShift(hdrKey);
  tl.growAbove(48);
  assert.equal(tl.anchor.applyHeaderShift(hdrKey), 48);
  assert.equal(tl.textTop(), 100);

  // Back-to-back prepend before correction preserves original anchor; renamed row + missing anchor callback fires once.
  const missingCalls = [];
  const k1 = {};
  tl.anchor.snapshot(k1);
  tl.anchor.apply(k1, {
    resolveRowId: (id) => (id === "message:reader" ? "message:folded" : id),
    onMissingAnchor: (id, off) => missingCalls.push([id, off]),
  });
  tl.setRowId("message:folded");
  tl.setMounted(false);
  tl.resize();
  tl.resize();
  assert.deepEqual(missingCalls, [["message:folded", 100]]);
  tl.anchor.release();

  // Reader input during prepend renews deadline; hard deadline still releases eventually.
  const tl2 = createAnchorHarness();
  tl2.start();
  tl2.scrollBy(120, { input: true });
  tl2.advance(500);
  assert.equal(tl2.active(), true);
  tl2.advance(11_000);
  assert.equal(tl2.active(), false);

  // iOS prepend releases immediately on user scroll without writing scrollTop mid-momentum.
  const ios = createAnchorHarness({ userAgent: IPHONE });
  ios.start();
  ios.growAbove(120);
  ios.scrollBy(40, { emit: false });
  ios.resize();
  assert.equal(ios.scrollTop(), 40);
  assert.equal(ios.active(), false);
});

test("useTimelineReadingAnchor reading & hold modes keep 0px drift on growth while never fighting user scroll", () => {
  // Continuous reading mode compensates repeated multi-block growth above viewport to 0px drift.
  const tl = createAnchorHarness({ withLowerEditableRow: true });
  tl.anchor.setReadingMode(true);
  tl.growAbove(80);
  tl.resize();
  assert.equal(tl.textTop(), 100);
  tl.growAbove(120);
  tl.resize();
  assert.equal(tl.textTop(), 100);
  assert.equal(tl.scrollTop(), 200);

  // Intentional user scroll / momentum / scrollbar drag is followed without snap-back.
  tl.scrollBy(150, { input: true });
  assert.equal(tl.scrollTop(), 350);
  tl.scrollBy(90);
  assert.equal(tl.scrollTop(), 440);
  tl.advance(300);
  assert.equal(tl.scrollTop(), 440);

  // Focusing an editable lower row re-anchors so growth between rows keeps it pinned; fold button is ignored.
  const editTl = createAnchorHarness({ withLowerEditableRow: true });
  editTl.anchor.setReadingMode(true);
  const beforeLower = editTl.lowerRowTop();
  editTl.focusLowerRow("DIV");
  editTl.growBetweenRows(60);
  editTl.resize();
  assert.equal(editTl.lowerRowTop(), beforeLower);
  editTl.focusLowerRow("BUTTON");

  // iOS reading mode never writes scrollTop during active touch scrolling.
  const ios = createAnchorHarness({ userAgent: IPHONE });
  ios.anchor.setReadingMode(true);
  ios.input("touchstart");
  ios.growAbove(90);
  ios.scrollBy(50);
  ios.resize();
  assert.equal(ios.scrollTop(), 50);

  // Hold mode pins a jumped row against layout growth above and releases on first reader input.
  const holdTl = createAnchorHarness();
  holdTl.anchor.hold("message:reader");
  holdTl.growAbove(140);
  holdTl.resize();
  assert.equal(holdTl.textTop(), 100);
  holdTl.docListeners.get("wheel")?.({ type: "wheel" });
  holdTl.growAbove(50);
  holdTl.resize();
  assert.equal(holdTl.textTop(), 150);

  // readingRowContentElement unwraps fold toggle / inner content / skips live insert slot.
  const inner = { tagName: "DIV" };
  const liveSlot = { hasAttribute: (a) => a === "data-live-insert-slot", previousElementSibling: { querySelector: () => inner } };
  assert.equal(holdTl.mod.readingRowContentElement({ lastElementChild: liveSlot }), inner);
  const observed = [];
  holdTl.mod.observeTimelineBoxes(
    { children: [{ hasAttribute: () => false, children: [] }] },
    { observe: (el) => observed.push(el) },
    2,
  );
  assert.equal(observed.length, 1);
});

// ============================================================================
// 3. Timeline Opening Tail Adoption & Row Budget (timeline-opening-tail.tsx)
// ============================================================================

test("adoptTimelineRowHost preserves media controls, focus/IME, and selections; estimateOpeningTailRowCount bounds tall rows", () => {
  // 1. moveBefore refreshes audio/video controls and preserves focus without calling setSelectionRange.
  const audio = { controls: true };
  let selectionWrites = 0;
  const activeEditor = {
    isContentEditable: false,
    composerField: {
      selectionStart: 2,
      selectionEnd: 5,
      focus() {},
      setSelectionRange() { selectionWrites += 1; },
    },
  };
  const ownerDoc = { activeElement: activeEditor, defaultView: { getComputedStyle: () => ({ visibility: "visible" }) } };
  const host = {
    isConnected: true,
    firstChild: {},
    parentElement: null,
    ownerDocument: ownerDoc,
    contains: (n) => n === activeEditor,
    querySelectorAll: () => [audio],
    setAttribute() {},
    removeAttribute() {},
  };
  let moved = false;
  const slot = {
    isConnected: true,
    ownerDocument: ownerDoc,
    closest: () => ({}),
    moveBefore(node) {
      moved = true;
      node.parentElement = this;
    },
    appendChild() { throw new Error("expected moveBefore"); },
  };
  adoptTimelineRowHost(slot, host);
  assert.equal(moved, true);
  assert.equal(audio.controls, true);
  assert.equal(selectionWrites, 0, "must not disrupt CJK IME when moveBefore preserved focus");

  // 2. Fallback appendChild marks reparenting attribute across blur and restores dropped focus/selection.
  const attrs = [];
  let restoredRange = null;
  const fallbackEditor = {
    isContentEditable: false,
    composerField: {
      selectionStart: 1,
      selectionEnd: 4,
      focus() { ownerDoc2.activeElement = fallbackEditor; },
      setSelectionRange(s, e) { restoredRange = [s, e]; },
    },
  };
  const ownerDoc2 = { activeElement: fallbackEditor };
  const host2 = {
    isConnected: true,
    firstChild: {},
    parentElement: null,
    ownerDocument: ownerDoc2,
    contains: (n) => n === fallbackEditor,
    setAttribute: (k, v) => attrs.push([k, v]),
    removeAttribute: (k) => attrs.push(["rm", k]),
  };
  const slot2 = {
    isConnected: true,
    appendChild(node) {
      ownerDoc2.activeElement = null;
      node.parentElement = this;
    },
  };
  adoptTimelineRowHost(slot2, host2);
  assert.deepEqual(attrs, [[TIMELINE_HOST_REPARENTING_ATTR, "true"], ["rm", TIMELINE_HOST_REPARENTING_ATTR]]);
  assert.deepEqual(restoredRange, [1, 4]);

  // 3. estimateOpeningTailRowCount shrinks long prose mounts while keeping fallbackCount for short one-liners.
  const shortRows = Array.from({ length: 40 }, () => ({ body: "ok", isCompactRow: true }));
  assert.equal(estimateOpeningTailRowCount(shortRows, 800, 1280, 24, 32, 4), 24);
  const longRows = Array.from({ length: 40 }, () => ({ body: "Paragraph line.\n".repeat(12), isCompactRow: false }));
  const longCount = estimateOpeningTailRowCount(longRows, 800, 1280, 24, 32, 2);
  assert.ok(longCount >= 6 && longCount < 24);
  const withZero = [
    ...Array.from({ length: 10 }, () => ({ body: "", isCompactRow: true, isZeroHeightRow: true })),
    ...longRows.slice(0, 10),
  ];
  assert.ok(estimateOpeningTailRowCount(withZero, 800, 1280, 12, 32, 2) >= 6);

  // 4. Counterexample: 13 wrapped prose rows (no explicit \n) on a 44-row hasOlderMessages Flow
  // must prove guaranteedViewportFilled >= 800px so Frame 0 skips hidden pre-paint Layout measurement,
  // while short 1-line rows still require measurement.
  const wrappedTail = Array.from({ length: 13 }, (_, i) => ({
    body: "Review note. ".repeat(18).slice(0, 140 + (i % 4) * 55),
    isCompactRow: false,
  }));
  const wrappedLowerPx = estimateOpeningRowsLowerBoundPx(wrappedTail, 1280);
  assert.ok(wrappedLowerPx >= 800, `expected wrapped lower bound >= 800, got ${wrappedLowerPx}`);
  assert.equal(
    openingViewportMeasureNeeded({ canFillOlder: true, hasMeasuredPx: false, guaranteedFilled: wrappedLowerPx >= 800 }),
    false,
  );
  const sparseTail = Array.from({ length: 5 }, () => ({ body: "Short", isCompactRow: false }));
  const sparseLowerPx = estimateOpeningRowsLowerBoundPx(sparseTail, 1280);
  assert.ok(sparseLowerPx < 800);
  assert.equal(
    openingViewportMeasureNeeded({ canFillOlder: true, hasMeasuredPx: false, guaranteedFilled: sparseLowerPx >= 800 }),
    true,
  );

  // 5. Counterexample: prewarmOpenBundleDiffs populates shared diff & slice caches scoped to QueryClient
  // so both PageEditCard and MemoryLiveBlockWindow hit identical immutable references on Frame 0.
  const beforeBody = "# Spec\n\n## Status\n\nEarlier baseline.\n";
  const afterBody = "# Spec\n\n## Status\n\nUpdated fast frame.\n";
  const fakeClient = {};
  prewarmOpenBundleDiffs(fakeClient, {
    channelId: "ch-1",
    spaceId: "sp-1",
    pageDocuments: { "pg-1": { pageId: "pg-1", headRevision: 2, body: afterBody } },
    pageRevisions: {
      "pg-1:1": { pageId: "pg-1", headRevision: 2, body: beforeBody },
      "pg-1:2": { pageId: "pg-1", headRevision: 2, body: afterBody },
    },
    pageEdits: {
      spaceId: "sp-1",
      messageIds: ["m-2"],
      edits: [{ messageId: "m-2", pageId: "pg-1", title: "Spec", revisions: [{ revision: 2, basedOnRevision: 1 }] }],
    },
  });
  const cached1 = cachedPageRichDiffBlocks(fakeClient, beforeBody, afterBody);
  const cached2 = cachedPageRichDiffBlocks(fakeClient, beforeBody, afterBody);
  assert.equal(cached1, cached2);
  assert.ok(cached1.length > 0);
  assert.equal(cachedEditedMemorySlices(cached1), cachedEditedMemorySlices(cached2));
});

// ============================================================================
// 4. Message Jump State Machine & Target Resolution (use-message-jump.ts)
// ============================================================================

test("use-message-jump enforces all 10 jump laws: channel isolation, single seek, bounded settle, hashes, headings, comments & folds", () => {
  // Laws 1-4: arming, channel reconciliation, single seek, bounded settle.
  const j1 = armJump(0, "ch-a", "m-1", 10);
  assert.equal(j1.requestId, 1);
  assert.equal(reconcileJumpForChannel(j1, "ch-a"), j1);
  assert.equal(reconcileJumpForChannel(j1, "ch-b"), null);
  assert.equal(reconcileJumpForChannel(j1, null), null);

  const seeking = beginJumpSeek(j1, 1);
  assert.equal(seeking?.seekState, "in_flight");
  assert.equal(beginJumpSeek(seeking, 1), null, "single seek per requestId");
  assert.equal(beginJumpSeek(j1, 99), null);
  const done = finishJumpSeek(seeking, 1);
  assert.equal(done?.seekState, "attempted");

  let cur = done;
  for (let i = 0; i < 3; i += 1) {
    const step = stepJumpSettle(cur, 1, 3);
    assert.equal(step.action, "retry");
    cur = step.intent;
  }
  assert.deepEqual(stepJumpSettle(cur, 1, 3), { intent: null, action: "give_up" });
  assert.equal(stepJumpSettle(cur, 99, 3).action, "noop");

  // Law 5: hash promotion suppresses duplicate re-arm and supports #section:<slug>.
  assert.deepEqual(promoteLocationHashJump("ch-a", "#doc:m-1", null), { blockId: "m-1", target: { kind: "message" } });
  assert.equal(promoteLocationHashJump("ch-a", "#doc:m-1", j1), null);
  assert.deepEqual(promoteLocationHashJump("ch-a", "#doc:m-1:h2", null), {
    blockId: "m-1",
    target: { kind: "heading", headingIndexInMessage: 2 },
  });
  assert.deepEqual(promoteLocationHashSectionJump("ch-a", "#section:intro~2", null), { slug: "intro", occurrence: 1 });
  assert.equal(promoteLocationHashSectionJump("ch-a", "#section:intro", j1), null);

  // Laws 6, 8, 10: cursor/heading targets, highlight suppression, and fold auto-expand rules.
  const cursorJump = armJump(1, "ch-a", "m-2", undefined, " agent:a1 ");
  assert.deepEqual(cursorJump.target, { kind: "cursor", actorKey: "agent:a1" });
  assert.equal(timelineJumpKey(2, "m-2", cursorJump.target), "2:m-2:cursor:agent:a1");
  const headingJump = armJump(2, "ch-a", "m-2", undefined, undefined, { kind: "heading", headingIndexInMessage: 1 });
  assert.equal(shouldHighlightMessageJump(headingJump), false);
  assert.equal(shouldHighlightMessageJump(cursorJump), true);
  assert.equal(shouldAutoExpandFoldForJump({ source: "explicit", target: { kind: "message" } }), true);
  assert.equal(shouldAutoExpandFoldForJump({ source: "preview", target: { kind: "message" } }), false);
  assert.equal(shouldAutoExpandFoldForJump({ source: "explicit", target: { kind: "heading", headingIndexInMessage: 0 } }), false);
  assert.equal(shouldAutoExpandFoldForJump({ source: "explicit", target: { kind: "cursor", actorKey: "a" } }), false);

  // Laws 7 & 9: complete row lookup, heading/comment subtargets, scroll alignment & landing check.
  const rows = [
    { id: "message:m1", messageId: "m1" },
    { id: "fold:m2", messageId: "m2", folded: [{ id: "message:m3", messageId: "m3" }] },
  ];
  assert.equal(findTimelineJumpRowIndex(rows, "m3"), 1);
  assert.equal(findTimelineJumpRowIndex(rows, "c-alias", new Map([["c-alias", "m1"]])), 0);

  const commentCard = { getBoundingClientRect: () => ({ top: 200, bottom: 260, left: 0, right: 200, width: 200, height: 60 }) };
  const headingEl = { tagName: "H2", getBoundingClientRect: () => ({ top: 100, bottom: 130, left: 0, right: 200, width: 200, height: 30 }) };
  const rowEl = {
    id: "message:m1",
    getBoundingClientRect: () => ({ top: 100, bottom: 500, left: 0, right: 200, width: 200, height: 400 }),
    querySelector: (sel) => (sel.includes('data-comment-card-id="c-1"') ? commentCard : null),
    querySelectorAll: (sel) => (sel.includes("h1") ? [headingEl] : []),
  };
  const container = {
    scrollTop: 0,
    clientHeight: 600,
    scrollHeight: 1200,
    getBoundingClientRect: () => ({ top: 100, bottom: 700, left: 0, right: 800, width: 800, height: 600 }),
    querySelector: (sel) => (sel === '[id="message:m1"]' || sel === "#message\\:m1" ? rowEl : null),
    ownerDocument: { getElementById: (id) => (id === "message:m1" ? rowEl : null) },
    contains: (el) => el === rowEl || el === commentCard || el === headingEl,
  };
  assert.equal(findCommentElementInMessageRow(rowEl, "c-1"), commentCard);
  assert.equal(findHeadingElementInMessageRow(rowEl, 0), headingEl);

  const prevDoc = global.document;
  global.document = container.ownerDocument;
  try {
    const resolvedComment = resolveTimelineJumpTarget(container, rows[0], "m1", { kind: "message" }, "c-1");
    assert.equal(resolvedComment.hasCommentEl, true);
    assert.equal(resolvedComment.focusEl, commentCard);
    assert.equal(isTimelineJumpTargetLanded(resolvedComment, container, { kind: "message" }), true);
  } finally {
    if (prevDoc === undefined) delete global.document;
    else global.document = prevDoc;
  }

  const scrolled = [];
  scrollTimelineJumpTarget({
    list: { scrollToIndex: (loc) => scrolled.push(loc) },
    index: 0,
    container,
    target: { kind: "heading", headingIndexInMessage: 0 },
    current: { rowEl, focusEl: headingEl, hasCursorEl: false, hasHeadingEl: true },
    resolveTarget: () => ({ rowEl, focusEl: headingEl, hasCursorEl: false, hasHeadingEl: true }),
  });
  assert.equal(scrolled.length, 0, "mounted heading scrolls directly to top without list re-index");
});
