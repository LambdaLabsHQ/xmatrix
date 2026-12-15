const assert = require("node:assert/strict");
const test = require("node:test");
const vm = require("node:vm");
const { transpileTypeScript } = require("./typescript-require.cjs");
const { readDashboardSource } = require("./source-scan-fixture.cjs");

const compiled = transpileTypeScript(readDashboardSource("timeline-reading-anchor.ts"));
const scrollRestCompiled = transpileTypeScript(readDashboardSource("timeline-scroll-rest.ts"));

const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148";

const DESKTOP = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/141.0 Safari/537.36";

/** A clock whose timers run only when it is advanced. */
function testClock() {
  let now = 0;
  let nextTimerId = 0;
  const timers = new Map();
  return {
    now: () => now,
    setTimeout: (callback, delay) => {
      const id = ++nextTimerId;
      timers.set(id, { callback, at: now + delay });
      return id;
    },
    clearTimeout: (id) => timers.delete(id),
    advance(to) {
      while (true) {
        const next = [...timers.entries()].filter(([, timer]) => timer.at <= to)
          .sort((a, b) => a[1].at - b[1].at)[0];
        if (!next) break;
        now = next[1].at;
        timers.delete(next[0]);
        next[1].callback();
      }
      now = to;
    },
    pending: () => timers.size,
  };
}

/** A scroll root that remembers one listener per event, like the timeline's. */
function listenedRoot(fields) {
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
  const exports = {};
  const clock = testClock();
  vm.runInNewContext(scrollRestCompiled, {
    exports,
    navigator: { userAgent },
    setTimeout: clock.setTimeout,
    clearTimeout: clock.clearTimeout,
  });
  return { exports, clock };
}

function timeline({ userAgent = DESKTOP, withLowerEditableRow = false } = {}) {
  const clock = testClock();
  let contentTop = 100;
  let lowerRowExtraTop = 0;
  let rootTop = 0;
  const observers = [];
  const frames = new Set();
  const microtasks = [];
  const flushInput = () => { while (microtasks.length) microtasks.shift()(); };
  class LayoutObserver {
    constructor(callback) { this.callback = callback; this.connected = true; observers.push(this); }
    observe() {}
    disconnect() { this.connected = false; }
  }
  const content = {
    getBoundingClientRect: () => ({
      top: rootTop + contentTop - root.scrollTop,
      bottom: rootTop + contentTop + 100 - root.scrollTop,
    }),
  };
  let querySelectorAllCount = 0;
  const row = { id: "message:reader", getBoundingClientRect: content.getBoundingClientRect, lastElementChild: content, children: [], hasAttribute: () => false };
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
  const ownerDocument = {
    activeElement: null,
    getElementById: (id) => (mounted ? (allRows.find((r) => r.id === id) ?? null) : null),
  };
  const { root, listeners } = listenedRoot({
    scrollTop: 0,
    scrollHeight: 2000,
    clientHeight: 600,
    scrollBy(arg0, arg1) {
      const dy = typeof arg0 === "number" ? (arg1 ?? 0) : (arg0?.top ?? 0);
      root.scrollTop += dy;
    },
    children: allRows,
    ownerDocument,
    contains: (element) => mounted && allRows.includes(element),
    getBoundingClientRect: () => ({ top: rootTop, bottom: rootTop + 600 }),
    querySelectorAll: () => {
      querySelectorAllCount += 1;
      return mounted ? allRows : [];
    },
  });
  const exports = {};
  vm.runInNewContext(compiled, {
    exports,
    require: (name) => {
      if (name === "./timeline-scroll-rest") return loadScrollRest(userAgent).exports;
      if (name === "@xmatrix/core-mbt") return require("@xmatrix/core-mbt");
      assert.equal(name, "react");
      return {
        useCallback: (callback) => callback,
        useEffect: () => {},
        useMemo: (factory) => factory(),
        useRef: (current) => ({ current }),
      };
    },
    navigator: { userAgent },
    performance: { now: clock.now },
    setTimeout: clock.setTimeout,
    clearTimeout: clock.clearTimeout,
    requestAnimationFrame: (callback) => { frames.add(callback); return callback; },
    cancelAnimationFrame: (callback) => frames.delete(callback),
    queueMicrotask: (callback) => microtasks.push(callback),
    MutationObserver: LayoutObserver,
    ResizeObserver: LayoutObserver,
  });
  const anchor = exports.useTimelineReadingAnchor(root);
  return {
    anchor,
    start(options) { const key = {}; anchor.snapshot(key); anchor.apply(key, options); },
    setMounted(value) { mounted = value; },
    setRowId(nextId) { row.id = nextId; },
    input() { listeners.get("wheel")?.({ type: "wheel" }); flushInput(); },
    resize() { for (const observer of observers.slice()) if (observer.connected) observer.callback(); },
    focusLowerRow(tagName = "DIV") {
      const editorNode = { tagName, isContentEditable: tagName === "DIV", closest: (sel) => (sel === "[id^='message:']" ? lowerRow : null) };
      ownerDocument.activeElement = editorNode;
      listeners.get("focusin")?.({ target: editorNode });
    },
    pressKey() { listeners.get("keydown")?.({ type: "keydown" }); },
    growBetweenRows(delta) { lowerRowExtraTop += delta; },
    lowerRowTop: () => lowerContent.getBoundingClientRect().top - rootTop,
    scrollDrift() { contentTop += 1; listeners.get("scroll")?.(); },
    /** Someone else scrolls the timeline: the reader, or the virtualizer. */
    scrollBy(delta, { input = false, emit = true, deltaY } = {}) {
      if (input) listeners.get("wheel")?.(deltaY === undefined ? { type: "wheel" } : { type: "wheel", deltaY });
      root.scrollTop += delta;
      flushInput();
      if (emit) listeners.get("scroll")?.();
    },
    virtuosoScrollBy(delta) {
      root.scrollBy({ behavior: "auto", top: delta });
    },
    querySelectorAllCount: () => querySelectorAllCount,
    /** A row above grows; the next resize puts the reader's row back. */
    growAbove(delta) { contentTop += delta; },
    shiftRootTop(delta) { rootTop += delta; },
    compensate(delta) { contentTop += delta; root.scrollBy({ behavior: "auto", top: delta }); },
    textTop: () => content.getBoundingClientRect().top - rootTop,
    scrollTop: () => root.scrollTop,
    paint() {
      // Nested callbacks belong to the next frame, even if queued during this paint.
      const ready = [...frames];
      for (const frame of ready) if (frames.delete(frame)) frame(clock.now());
    },
    advance: clock.advance,
    active: () => observers.some((observer) => observer.connected) || listeners.size > 0,
    pendingTimers: () => clock.pending() + frames.size,
  };
}

test("continuous scroll drift without another resize still releases at the deadline", () => {
  const view = timeline();
  view.start();
  view.resize();
  for (let time = 500; time < 10_000; time += 500) {
    view.advance(time);
    view.scrollDrift();
    assert.equal(view.active(), true);
  }
  view.advance(10_000);
  assert.equal(view.active(), false);
  assert.equal(view.pendingTimers(), 0);
});

test("virtualizer compensation before the queued scroll is not counted as reader input", () => {
  for (const layoutFirst of [true, false]) {
    const view = timeline();
    view.start();
    view.resize();
    view.scrollBy(-40, { input: true, emit: false });
    view.compensate(44);
    if (layoutFirst) view.resize();
    view.scrollBy(0);
    if (!layoutFirst) view.resize();
    assert.equal(view.textTop(), 140);
  }
});

test("layout before native input scroll does not consume the reader's pending movement", () => {
  for (const delta of [-40, 40]) {
    for (const layout of ["unchanged", "growth", "compensated"]) {
      const view = timeline();
      view.start();
      view.resize();
      view.input();
      // Native default scrolling happens after the input task's microtasks.
      // A mutation or resize can arrive while that movement is still pending.
      if (layout === "growth") view.growAbove(30);
      if (layout === "compensated") view.compensate(30);
      view.resize();
      view.scrollBy(delta, { emit: false });
      view.resize();
      view.scrollBy(0);
      assert.equal(view.textTop(), 100 - delta, `${layout}, scroll ${delta}`);
    }
  }
});

test("continued reader input renews the deadline, passive drift cannot renew it", () => {
  const view = timeline();
  view.start();
  view.resize();
  for (let time = 500; time <= 12_000; time += 500) {
    view.advance(time);
    view.scrollBy(-40, { input: true });
    assert.equal(view.active(), true);
  }
  // Keep the layout noisy after the reader stops: it still has a hard limit.
  for (let time = 12_500; time < 22_000; time += 500) {
    view.advance(time);
    view.scrollDrift();
    assert.equal(view.active(), true);
  }
  view.advance(22_000);
  assert.equal(view.active(), false);
  assert.equal(view.pendingTimers(), 0);
});

test("a long wheel frame cannot retire the prepend anchor before the next row measurement", () => {
  const view = timeline();
  view.compensate(5_000);
  view.start();
  view.resize();
  view.advance(10);
  view.scrollBy(-40, { input: true, deltaY: -40, emit: false });
  // The input microtask credited the wheel. Its scroll event and the settle
  // timer run before the busy renderer has painted the next gesture step.
  view.advance(590);
  view.scrollBy(0);
  view.advance(800);
  view.paint();
  view.scrollBy(-40, { input: true, deltaY: -40 });
  view.paint();
  view.growAbove(-85);
  view.resize();
  assert.equal(view.textTop(), 180);
  view.virtuosoScrollBy(-85);
  assert.equal(view.textTop(), 180);

  view.advance(1_600);
  view.paint();
  view.paint();
  view.advance(1_650);
  assert.equal(view.active(), false);
  assert.equal(view.pendingTimers(), 0);
});

test("a background tab with suspended frames still releases at the last input deadline", () => {
  const view = timeline();
  view.start();
  view.resize();
  view.advance(100);
  view.scrollBy(-40, { input: true, deltaY: -40 });
  view.advance(850);
  view.paint();
  // The tab goes into the background before the second frame.
  view.advance(10_099);
  assert.equal(view.active(), true);
  view.advance(10_100);
  assert.equal(view.active(), false);
  assert.equal(view.pendingTimers(), 0);
});

test("quiet layout releases early and cancels its deadline", () => {
  const view = timeline();
  view.start();
  view.resize();
  view.advance(749);
  assert.equal(view.active(), true);
  view.advance(750);
  assert.equal(view.active(), false);
  assert.equal(view.pendingTimers(), 0);
});

test("explicit release and replacement cancel every previous timer", () => {
  const view = timeline();
  view.start();
  view.resize();
  view.advance(300);
  view.scrollBy(-40, { input: true });
  view.advance(500);
  view.start();
  view.resize();
  assert.equal(view.pendingTimers(), 2);
  view.anchor.release();
  assert.equal(view.active(), false);
  assert.equal(view.pendingTimers(), 0);
  view.advance(20_000);
  assert.equal(view.active(), false);
});

test("on iOS a scroll that is not the anchor's own releases it, so nothing is written mid-momentum", () => {
  const view = timeline({ userAgent: IPHONE });
  view.start();
  view.growAbove(40);
  view.resize();
  // The anchor's correction raises its own scroll event: still holding.
  view.scrollDrift();
  assert.equal(view.active(), true);
  view.scrollBy(-80);
  assert.equal(view.active(), false);
  assert.equal(view.pendingTimers(), 0);
});

test("elsewhere the anchor follows the reader's scroll and keeps holding", () => {
  const view = timeline();
  view.start();
  view.resize();
  for (let at = 500; at <= 2_000; at += 500) {
    view.advance(at);
    view.scrollBy(-80);
    assert.equal(view.active(), true);
  }
  view.advance(2_750);
  assert.equal(view.active(), false);
  assert.equal(view.pendingTimers(), 0);
});

/* An older page waits for the timeline to rest (timeline-scroll-rest). */

async function settled(promise) {
  let done = false;
  void promise.then(() => { done = true; });
  await new Promise((resolve) => setImmediate(resolve));
  return done;
}

function restingTimeline() {
  const { exports, clock } = loadScrollRest(IPHONE);
  const { root, listeners, emit } = listenedRoot({});
  return { rest: exports.timelineScrollRest(root), clock, listeners, emit };
}

test("only iPhone WebKit holds an older page for the timeline to rest", () => {
  assert.equal(loadScrollRest(IPHONE).exports.SCROLLING_MOVES_NO_ROWS, true);
  assert.equal(loadScrollRest(DESKTOP).exports.SCROLLING_MOVES_NO_ROWS, false);
});

test("a timeline already at rest is at rest after one quiet interval", async () => {
  const view = restingTimeline();
  view.clock.advance(149);
  assert.equal(await settled(view.rest), false);
  view.clock.advance(150);
  assert.equal(await settled(view.rest), true);
  assert.equal(view.listeners.size, 0);
});

test("a flick still carrying the timeline holds the page until it stops", async () => {
  const view = restingTimeline();
  for (let at = 16; at <= 1_600; at += 16) {
    view.clock.advance(at);
    view.emit("scroll");
  }
  assert.equal(await settled(view.rest), false);
  view.clock.advance(1_600 + 150);
  assert.equal(await settled(view.rest), true);
});

test("a finger on the timeline holds the page until it lifts and the scroll stops", async () => {
  const view = restingTimeline();
  view.emit("touchstart");
  view.clock.advance(2_000);
  assert.equal(await settled(view.rest), false);
  view.emit("touchend", { touches: [] });
  view.clock.advance(2_100);
  view.emit("scroll");
  view.clock.advance(2_249);
  assert.equal(await settled(view.rest), false);
  view.clock.advance(2_250);
  assert.equal(await settled(view.rest), true);
});

test("aborting timelineScrollRest resolves immediately and cleans up listeners even while touching", async () => {
  const { exports } = loadScrollRest(IPHONE);
  const { root, listeners, emit } = listenedRoot({});
  const controller = new AbortController();
  const rest = exports.timelineScrollRest(root, controller.signal);
  emit("touchstart");
  assert.equal(await settled(rest), false);
  controller.abort();
  assert.equal(await settled(rest), true);
  assert.equal(listeners.size, 0);
});

test("continuous reading mode compensates repeated multi-block growth above the viewport to 0px drift", () => {
  const view = timeline();
  view.anchor.setReadingMode(true);
  assert.equal(view.textTop(), 100);

  // Three separate blocks above grow across streaming / in-place edit frames.
  view.growAbove(64);
  view.resize();
  assert.equal(view.textTop(), 100);

  view.growAbove(128);
  view.anchor.reconcile();
  assert.equal(view.textTop(), 100);

  view.growAbove(45.5);
  view.resize();
  assert.equal(view.textTop(), 100);

  view.anchor.setReadingMode(false);
  assert.equal(view.active(), false);
});

test("continuous reading mode follows intentional user scrolling without fighting back", () => {
  const view = timeline();
  view.anchor.setReadingMode(true);
  assert.equal(view.textTop(), 100);

  // Reader scrolls down 40px: anchor moves to top=60 and holds there for subsequent growth above.
  view.scrollBy(40, { input: true });
  assert.equal(view.textTop(), 60);

  view.growAbove(110);
  view.resize();
  assert.equal(view.textTop(), 60);
});

test("continuous reading mode never writes scrollTop during active iPhone touch scroll", () => {
  const view = timeline({ userAgent: IPHONE });
  view.anchor.setReadingMode(true);
  view.scrollBy(20, { input: true });
  view.growAbove(80);
  view.resize();
  // Still inside active touch input window: no mid-flick write on iPhone WebKit.
  assert.equal(view.textTop(), 160);
  // Once touch window settles, subsequent growth holds the current reading position
  // (160) without snapping back to the pre-touch stale offset (80).
  view.advance(250);
  view.growAbove(50);
  view.resize();
  assert.equal(view.textTop(), 160);
});

test("continuous reading mode follows programmatic scroll without snapping back", () => {
  const view = timeline();
  view.anchor.setReadingMode(true);
  assert.equal(view.textTop(), 100);

  // Voice or programmatic scrollTo moves scrollTop with no preceding user pointer/touch event.
  view.scrollBy(120, { input: false });
  assert.equal(view.textTop(), -20);

  // Subsequent layout growth above still anchors at the new scrolled position.
  view.growAbove(75);
  view.resize();
  assert.equal(view.textTop(), -20);
});

test("continuous reading mode never kills iPhone momentum scroll after finger lift", () => {
  const view = timeline({ userAgent: IPHONE });
  view.anchor.setReadingMode(true);
  assert.equal(view.textTop(), 100);

  // Initial flick followed by momentum scroll frames >140ms later with layout growth mid-glide.
  view.scrollBy(30, { input: true });
  view.advance(160);
  view.growAbove(40);
  view.scrollBy(35, { input: false });
  // Must continue gliding forward (textTop = 100 - 30 + 40 - 35 = 75), never snap back to 100.
  assert.equal(view.textTop(), 75);

  view.advance(180);
  view.scrollBy(25, { input: false });
  assert.equal(view.textTop(), 50);
});

test("continuous reading mode never snaps back downward scroll when layout shifts above in the same frame", () => {
  const view = timeline();
  view.anchor.setReadingMode(true);
  assert.equal(view.textTop(), 100);

  // Reader scrolls down 80px while an unloaded/measured row above shifts by +10px.
  view.growAbove(10);
  view.scrollBy(80, { input: true });
  assert.equal(view.scrollTop(), 80);
  assert.equal(view.textTop(), 30);

  // Reader keeps scrolling down while above layout shrinks by -15px.
  view.growAbove(-15);
  view.scrollBy(80, { input: true });
  assert.equal(view.scrollTop(), 160);
  assert.equal(view.textTop(), -65);
});

test("continuous reading mode follows momentum scroll and scrollbar drag without fighting back", () => {
  const view = timeline();
  view.anchor.setReadingMode(true);
  assert.equal(view.textTop(), 100);

  // Scrollbar drag or momentum scroll after the input tail window expires (no wheel/touch event).
  view.advance(300);
  view.scrollBy(60);
  assert.equal(view.scrollTop(), 60);
  assert.equal(view.textTop(), 40);

  view.advance(600);
  view.scrollBy(60);
  assert.equal(view.scrollTop(), 120);
  assert.equal(view.textTop(), -20);
});

test("continuous reading mode does not fight downward scroll when top slot shifts container top", () => {
  const view = timeline();
  view.anchor.setReadingMode(true);
  assert.equal(view.textTop(), 100);

  // A top slot banner mounts above the scroll container (+36px) while reader scrolls down.
  view.shiftRootTop(36);
  view.scrollBy(80, { input: true });
  view.resize();
  assert.equal(view.scrollTop(), 80);
  assert.equal(view.textTop(), 20);
});

test("continuous reading mode does not double-compensate when virtualizer already shifted scrollTop", () => {
  const view = timeline();
  view.anchor.setReadingMode(true);
  assert.equal(view.textTop(), 100);

  // Virtualizer runs before stabilizer.
  view.compensate(120);
  view.resize();
  assert.equal(view.scrollTop(), 120);
  assert.equal(view.textTop(), 100);

  // Stabilizer runs before virtualizer, then virtualizer echoes scrollBy(+90) in the same frame.
  view.growAbove(90);
  view.resize();
  assert.equal(view.scrollTop(), 210);
  assert.equal(view.textTop(), 100);
  view.virtuosoScrollBy(90);
  assert.equal(view.scrollTop(), 210);
  assert.equal(view.textTop(), 100);
});

test("handover from prepend anchor into reading mode never snaps back active downward scroll", () => {
  for (const userAgent of [DESKTOP, IPHONE]) {
    const view = timeline({ userAgent });
    view.anchor.setReadingMode(true);
    view.start();
    view.resize();
    // Reader scrolls down on iOS (which releases apply() into reading mode) or after settle on desktop.
    view.scrollBy(60, { input: true });
    if (userAgent === DESKTOP) view.advance(1_000);
    // Continued momentum scroll down without a fresh input event.
    view.scrollBy(80);
    assert.equal(view.scrollTop(), 140, userAgent);
    assert.equal(view.textTop(), -40, userAgent);
  }
});

test("iPhone continuous reading mode follows continued downward scroll after layout growth without snapping back", () => {
  const view = timeline({ userAgent: IPHONE });
  view.anchor.setReadingMode(true);
  view.growAbove(80);
  view.scrollBy(120, { input: true });
  // After touch window settles, layout check must not pull back to pre-scroll position.
  view.advance(250);
  view.resize();
  assert.equal(view.scrollTop(), 120);
  assert.equal(view.textTop(), 60);
});

test("on iOS prepend anchor releases without writing scrollTop when resize arrives before scroll event", () => {
  const view = timeline({ userAgent: IPHONE });
  view.start();
  view.resize();
  view.scrollBy(-6, { emit: false });
  view.resize();
  assert.equal(view.scrollTop(), -6);
  assert.equal(view.active(), false);
});

test("continuous reading mode settles cleanly when virtualizer atomically flushes deviation + scrollBy in the same turn", () => {
  const view = timeline({ userAgent: IPHONE });
  view.anchor.setReadingMode(true);
  assert.equal(view.textTop(), 100);

  // Virtualizer flushes marginTop and scrollBy together before paint:
  // scroll event fires with layoutDelta === scrollDelta, followed by resize/style mutation.
  view.compensate(-360);
  view.scrollBy(0);
  view.resize();
  assert.equal(view.scrollTop(), -360);
  assert.equal(view.textTop(), 100);
});

test("desktop continuous reading mode defers upward-scroll compensation to virtualizer and skips per-frame DOM scans", () => {
  const view = timeline({ userAgent: DESKTOP });
  view.compensate(1000);
  view.anchor.setReadingMode(true);
  const initialScans = view.querySelectorAllCount();

  // Active upward wheel scrolling: tall unmeasured rows mount above the viewport.
  // Single-owner anchor mediates both ResizeObserver and Virtuoso scrollBy so each row
  // growth is compensated exactly once without per-frame querySelectorAll DOM scans.
  for (let step = 1; step <= 6; step += 1) {
    view.advance(step * 16);
    view.scrollBy(-60, { input: true, deltaY: -60 });
    // Unmeasured tall row grows above viewport before Virtuoso calls scrollBy.
    view.growAbove(420);
    view.resize();
    // Virtuoso follows with scrollBy(+420); mediated to a 0px no-op (no double-compensation).
    view.virtuosoScrollBy(420);
    view.resize();
  }
  assert.equal(view.querySelectorAllCount(), initialScans);
  // Net scrollTop should reflect only the 6 wheel steps (-360) + 6 single compensations (+2520), never double-compensated (+5040).
  assert.equal(view.scrollTop(), 1000 - 6 * 60 + 6 * 420);

  // Once scrolling settles past USER_SCROLL_TAIL_MS, stabilizer recaptures once and resumes compensating idle growth.
  view.advance(6 * 16 + 250);
  assert.equal(view.querySelectorAllCount(), initialScans + 1);
  const settledTextTop = view.textTop();
  view.growAbove(90);
  view.resize();
  assert.equal(view.textTop(), settledTextTop);
});

test("desktop prepend anchor defers to virtualizer during active upward wheel scrolling after initial prepend lands", () => {
  const view = timeline({ userAgent: DESKTOP });
  view.compensate(500);
  view.start();
  // Initial prepend shifts layout above and lands cleanly.
  view.growAbove(1200);
  view.resize();
  assert.equal(view.scrollTop(), 1700);

  // Reader keeps wheeling up while Virtuoso measures unmeasured rows above.
  view.advance(16);
  view.scrollBy(-120, { input: true, deltaY: -120 });
  const beforeRowGrowth = view.scrollTop();
  view.growAbove(580);
  view.resize();
  // Single owner compensates +580 once; Virtuoso's subsequent scrollBy(+580) is mediated to 0px.
  assert.equal(view.scrollTop(), beforeRowGrowth + 580);
  view.virtuosoScrollBy(580);
  view.resize();
  assert.equal(view.scrollTop(), beforeRowGrowth + 580);
});

test("prepend anchor never mistakes Virtuoso prepend scrollBy for downward reader input when header height changes", () => {
  for (const marginBeforeInput of [false, true]) {
    const view = timeline({ userAgent: DESKTOP });
    view.start();
    // Reader wheels up at the top boundary right as the last history page prepends:
    // Virtuoso shifts scrollTop +12260 while the older-history loader shrinks -32px (net layout +12228).
    if (marginBeforeInput) view.growAbove(12_228);
    view.scrollBy(0, { input: true, deltaY: -420, emit: false });
    if (!marginBeforeInput) view.growAbove(12_228);
    view.virtuosoScrollBy(12_260);
    view.resize();
    // Anchor corrects only the exact 12228px net layout shift (32px header shrink included), never double-jumping.
    assert.equal(view.scrollTop(), 12_228, `marginBeforeInput=${marginBeforeInput}`);
    assert.equal(view.textTop(), 100, `marginBeforeInput=${marginBeforeInput}`);
  }
});

test("prepend anchor resolves renamed folded row id and invokes onMissingAnchor once if unmounted before initial correction", () => {
  const renamed = timeline({ userAgent: DESKTOP });
  const key = {};
  renamed.anchor.snapshot(key);
  renamed.setRowId("message:fold-pr:org/repo#42");
  renamed.growAbove(2_400);
  renamed.anchor.apply(key, {
    resolveRowId: (id) => (id === "message:reader" ? "message:fold-pr:org/repo#42" : id),
  });
  renamed.resize();
  assert.equal(renamed.scrollTop(), 2_400);
  assert.equal(renamed.textTop(), 100);

  const unmounted = timeline({ userAgent: DESKTOP });
  const missingCalls = [];
  const key2 = {};
  unmounted.anchor.snapshot(key2);
  unmounted.setMounted(false);
  unmounted.anchor.apply(key2, {
    onMissingAnchor: (rowId, offset) => {
      missingCalls.push({ rowId, offset });
      // Simulate Virtuoso scrolling back to the anchor row and remounting it.
      unmounted.setMounted(true);
      unmounted.growAbove(3_000);
    },
  });
  unmounted.resize();
  assert.deepEqual(missingCalls, [{ rowId: "message:reader", offset: 100 }]);
  assert.equal(unmounted.active(), true);
  // Once remounted, the next layout pass pins the anchor cleanly without calling onMissingAnchor again.
  unmounted.resize();
  assert.equal(unmounted.scrollTop(), 3_000);
  assert.equal(unmounted.textTop(), 100);
  assert.equal(missingCalls.length, 1);
});

test("prepend anchor cancels delayed virtualizer scrollBy echoes instead of mistaking them for reader scroll", () => {
  const view = timeline({ userAgent: DESKTOP });
  view.compensate(6_000);
  view.start();
  view.resize();
  assert.equal(view.textTop(), 100);

  // Anchor compensates a -198px layout shrink ahead of Virtuoso's delayed scrollBy.
  view.growAbove(-198);
  view.resize();
  assert.equal(view.scrollTop(), 5_802);
  assert.equal(view.textTop(), 100);

  // Virtuoso echoes part of that compensation (-120px) and then the remainder (-10.5px)
  // via root.scrollBy; mediated through single owner so textTop stays put.
  view.advance(10);
  view.virtuosoScrollBy(-120);
  assert.equal(view.scrollTop(), 5_802);
  assert.equal(view.textTop(), 100);

  view.advance(120);
  view.virtuosoScrollBy(-10.5);
  assert.equal(view.scrollTop(), 5_802);
  assert.equal(view.textTop(), 100);
});

test("prepend anchor settle timer compensates overdue layout drift instead of releasing mid-shift", () => {
  const view = timeline({ userAgent: DESKTOP });
  view.compensate(5_000);
  view.start();
  view.resize();

  // Simulate a CPU-throttled frame > 750ms that shrinks layout above right before settleTimer fires.
  view.growAbove(-76);
  view.advance(800);
  assert.equal(view.scrollTop(), 4_924);
  assert.equal(view.textTop(), 100);
  assert.equal(view.active(), true);

  // Once quiet for another 750ms, the anchor releases cleanly.
  view.advance(1_600);
  assert.equal(view.active(), false);
});

test("synchronous scrollBy echo guard suppresses duplicate virtualizer scrollBy before paint in both reading and prepend modes", () => {
  // Expose a real root.scrollBy on the mock scroll container to exercise interceptVirtuosoEchoScrollBy.
  const view = timeline({ userAgent: DESKTOP });
  view.compensate(4_000);
  view.anchor.setReadingMode(true);
  assert.equal(view.textTop(), 100);

  // Reading mode: anchor compensates +241px ahead of Virtuoso, then Virtuoso echoes scrollBy(+197)
  // 2ms later while a second block grows +197px.
  view.growAbove(241);
  view.resize();
  assert.equal(view.scrollTop(), 4_241);
  assert.equal(view.textTop(), 100);

  view.advance(2);
  // Virtuoso calls root.scrollBy synchronously — suppressed before it can move scrollTop even for one frame.
  view.virtuosoScrollBy(197);
  assert.equal(view.scrollTop(), 4_241);
  assert.equal(view.textTop(), 100);

  // Genuine next-block growth moves textTop away from 100, so Virtuoso's next scrollBy(+197) is allowed through.
  view.growAbove(197);
  view.virtuosoScrollBy(197);
  assert.equal(view.scrollTop(), 4_438);
  assert.equal(view.textTop(), 100);

  // Prepend mode: synchronous suppression avoids the 1-frame flash on delayed -10.5px echoes.
  view.start();
  view.resize();
  view.growAbove(-11);
  view.resize();
  assert.equal(view.scrollTop(), 4_427);
  view.advance(116);
  view.virtuosoScrollBy(-10.5);
  assert.equal(view.scrollTop(), 4_427);
  assert.equal(view.textTop(), 100);
});

test("back-to-back prepends before first correction preserve the original anchor row instead of recapturing the shifted top", () => {
  const view = timeline({ userAgent: DESKTOP });
  const key1 = {};
  view.anchor.snapshot(key1);
  view.anchor.apply(key1);

  // Before key1's ResizeObserver runs, a second pre-warmed page commits back-to-back
  // while the old anchor is pushed off-screen and another row sits at scrollTop.
  view.setMounted(false);
  const key2 = {};
  view.anchor.snapshot(key2);
  const missing = [];
  view.anchor.apply(key2, {
    onMissingAnchor: (rowId, offset) => {
      missing.push({ rowId, offset });
      view.setMounted(true);
      view.growAbove(10_000);
    },
  });
  view.resize();
  assert.deepEqual(missing, [{ rowId: "message:reader", offset: 100 }]);
  view.resize();
  assert.equal(view.scrollTop(), 10_000);
  assert.equal(view.textTop(), 100);
});

test("onScroll does not double-compensate when reader scroll and virtualizer compensation land in the same frame", () => {
  const view = timeline({ userAgent: DESKTOP });
  view.start();
  view.growAbove(4_000);
  view.resize();
  assert.equal(view.scrollTop(), 4_000);
  assert.equal(view.textTop(), 100);

  // Reader scrolls up by -40 AND a row above shrinks by -44 with Virtuoso
  // calling scrollBy(-44) in the same frame.
  view.growAbove(-44);
  view.virtuosoScrollBy(-44);
  view.scrollBy(-40);
  assert.equal(view.scrollTop(), 3_916);
  assert.equal(view.textTop(), 140);
});

test("downward wheel input preserves prepend echoBudget so delayed virtualizer scrollBy echoes never dip then snap", () => {
  const view = timeline({ userAgent: DESKTOP });
  view.compensate(5_998);
  view.start();
  view.resize();
  // Anchor compensates a -187px shrink above, then reader scrolls down +30px before Virtuoso's -10px echo lands.
  view.growAbove(-187);
  view.resize();
  view.scrollBy(30, { input: true, deltaY: 30 });
  assert.equal(view.scrollTop(), 5_841);
  assert.equal(view.textTop(), 70);
  view.virtuosoScrollBy(-10);
  assert.equal(view.scrollTop(), 5_841);
  assert.equal(view.textTop(), 70);
  view.scrollBy(30, { input: true, deltaY: 30 });
  assert.equal(view.scrollTop(), 5_871);
  assert.equal(view.textTop(), 40);
});

test("continuous reading mode corrects residual drift when virtualizer scrollBy overshoots or top slot shifts at rest", () => {
  const view = timeline({ userAgent: DESKTOP });
  view.compensate(4_000);
  view.anchor.setReadingMode(true);
  assert.equal(view.textTop(), 100);

  // A row above grows +200px while Virtuoso's at-rest scrollBy overshoots to +274px
  // (e.g. another unmeasured row above shrinks -74px in the same commit).
  view.growAbove(200);
  view.virtuosoScrollBy(274);
  view.scrollBy(0);
  assert.equal(view.scrollTop(), 4_200);
  assert.equal(view.textTop(), 100);

  // Top-slot banner collapses (-44px rootTop) in the same frame Virtuoso compensates +300px in-list growth.
  view.growAbove(300);
  view.shiftRootTop(-44);
  view.virtuosoScrollBy(300);
  view.resize();
  assert.equal(view.scrollTop(), 4_456);
  assert.equal(view.textTop() + (-44), 100);
});

test("prepend anchor suppresses duplicate negative shrink echoes even during upward wheel scroll", () => {
  const view = timeline({ userAgent: DESKTOP });
  view.compensate(5_000);
  view.start();
  view.resize();

  // Anchor synchronously compensates a -120px shrink above before Virtuoso's delayed echo.
  view.growAbove(-120);
  view.resize();
  assert.equal(view.scrollTop(), 4_880);
  assert.equal(view.textTop(), 100);

  // Reader wheels up -40px, then Virtuoso fires its stale -120px echo; echo must be suppressed.
  view.scrollBy(-40, { input: true, deltaY: -40 });
  assert.equal(view.scrollTop(), 4_840);
  view.virtuosoScrollBy(-120);
  assert.equal(view.scrollTop(), 4_840);
  assert.equal(view.textTop(), 140);
});

test("header-only older skeleton mount and unmount synchronously hold viewport textTop at 0px without polluting echo budget", () => {
  const view = timeline({ userAgent: DESKTOP });
  view.compensate(400);
  view.anchor.setReadingMode(true);
  assert.equal(view.scrollTop(), 400);
  assert.equal(view.textTop(), 100);

  // Older skeleton (+210px) mounts above loaded messages while reading.
  view.anchor.snapshotHeaderShift(true);
  view.growAbove(210);
  const mountedDelta = view.anchor.applyHeaderShift(true);
  assert.equal(mountedDelta, 210);
  assert.equal(view.scrollTop(), 610);
  assert.equal(view.textTop(), 100);

  // Subsequent ResizeObserver + queued scroll event must be pure no-ops.
  view.resize();
  view.scrollBy(0);
  assert.equal(view.scrollTop(), 610);
  assert.equal(view.textTop(), 100);

  // Genuine Virtuoso compensation later must NOT be swallowed by a stale header echo.
  view.growAbove(150);
  view.virtuosoScrollBy(150);
  assert.equal(view.scrollTop(), 760);
  assert.equal(view.textTop(), 100);

  // Older skeleton (-210px) unmounts without a prepend (e.g. error or empty page).
  view.anchor.snapshotHeaderShift(false);
  view.growAbove(-210);
  const unmountedDelta = view.anchor.applyHeaderShift(false);
  assert.equal(unmountedDelta, -210);
  assert.equal(view.scrollTop(), 550);
  assert.equal(view.textTop(), 100);

  view.resize();
  view.scrollBy(0);
  assert.equal(view.scrollTop(), 550);
  assert.equal(view.textTop(), 100);
});

test("prepend anchor carries unmounting older skeleton shrink into echo budget and suppresses delayed Virtuoso scrollBy even while wheeling up", () => {
  const view = timeline({ userAgent: DESKTOP });
  // User scrolled up to view the 210px older skeleton sitting directly above the first loaded message.
  view.growAbove(110);
  assert.equal(view.scrollTop(), 0);
  assert.equal(view.textTop(), 210);

  const key = {};
  view.anchor.snapshot(key);
  // Prepend commit: skeleton unmounts (-210px) while older messages (+3000px) prepend (net +2790px).
  view.growAbove(2_790);
  view.anchor.apply(key, { expectedHeaderShrinkPx: 210 });
  // Reader is actively wheeling up right as the page lands.
  view.scrollBy(0, { input: true, deltaY: -40, emit: false });
  view.resize();
  assert.equal(view.scrollTop(), 2_790);
  assert.equal(view.textTop(), 210);

  // Virtuoso's delayed prepend scrollBy equals the full item height (+3000px),
  // which exceeds net applied (+2790px) by the 210px unmounted skeleton.
  view.virtuosoScrollBy(3_000);
  assert.equal(view.scrollTop(), 2_790);
  assert.equal(view.textTop(), 210);
});

function settledDesktopPrepend(growth) {
  const view = timeline({ userAgent: DESKTOP });
  view.start();
  view.growAbove(growth);
  view.resize();
  assert.equal(view.scrollTop(), growth);
  assert.equal(view.textTop(), 100);
  return view;
}

test("repro: downward momentum or scrollbar drag past 200ms after a prepend is never undone as a Virtuoso echo", () => {
  const view = settledDesktopPrepend(2_000);

  // 300ms later (past USER_SCROLL_TAIL_MS), reader scrolls down via momentum tail or scrollbar drag.
  view.advance(300);
  view.scrollBy(120, { input: false });
  assert.equal(view.scrollTop(), 2_120);
  assert.equal(view.textTop(), -20);

  // Second downward momentum step must also advance cleanly, never pulled back toward 2000.
  view.advance(332);
  view.scrollBy(140, { input: false });
  assert.equal(view.scrollTop(), 2_260);
  assert.equal(view.textTop(), -160);
});

test("repro: downward PageDown smooth-scroll frames after a prepend are never undone", () => {
  const view = settledDesktopPrepend(2_000);

  // Keyboard PageDown followed by two smooth-scroll frames (only frame 1 follows the keydown task).
  view.advance(50);
  view.scrollBy(80, { input: false });
  view.advance(66);
  view.scrollBy(80, { input: false });
  assert.equal(view.scrollTop(), 2_160);
  assert.equal(view.textTop(), -60);
});

test("repro: scrollbar drag before first prepend layout callback is never snapped back by resize or settle timer", () => {
  const view = timeline({ userAgent: DESKTOP });
  // Non-tail structure change starts apply() before any ResizeObserver callback fires.
  view.start();
  // Reader drags scrollbar down +240px without emitting wheel events.
  view.scrollBy(240, { input: false });
  assert.equal(view.scrollTop(), 240);
  assert.equal(view.textTop(), -140);

  // Subsequent layout resize or 750ms settle timer must NOT snap scrollTop back to 0.
  view.resize();
  assert.equal(view.scrollTop(), 240);
  assert.equal(view.textTop(), -140);

  view.advance(800);
  assert.equal(view.scrollTop(), 240);
  assert.equal(view.textTop(), -140);
});

test("repro: continuous reading mode never freezes stale anchor on non-wheel scroll coinciding with layout shift", () => {
  const view = timeline({ userAgent: DESKTOP });
  view.compensate(1_000);
  view.anchor.setReadingMode(true);
  assert.equal(view.scrollTop(), 1_000);
  assert.equal(view.textTop(), 100);

  // Past input window: scrollbar drag / momentum down +200px coincides with a +20px shift above.
  view.advance(300);
  view.growAbove(20);
  view.scrollBy(200, { input: false });
  assert.equal(view.scrollTop(), 1_200);

  // A subsequent -30px shrink above must compensate only the -30px shrink, never snapping back toward 1000.
  view.growAbove(-30);
  view.resize();
  assert.equal(view.scrollTop(), 1_170);
});

test("repro: up -> prepend -> down (wheel + momentum) -> above-viewport resize + delayed Virtuoso echo never snaps back", () => {
  const view = timeline({ userAgent: DESKTOP });
  view.compensate(600);
  view.anchor.setReadingMode(true);

  // 1. Reader scrolls up -180px.
  view.scrollBy(-180, { input: true, deltaY: -180 });
  assert.equal(view.scrollTop(), 420);
  assert.equal(view.textTop(), 280);

  // 2. Older page prepends (+2400px).
  view.start();
  view.growAbove(2_400);
  view.resize();
  assert.equal(view.scrollTop(), 2_820);
  assert.equal(view.textTop(), 280);

  // 3. Reader scrolls down +160px via wheel, then continues +160px in momentum past 200ms.
  view.advance(50);
  view.scrollBy(160, { input: true, deltaY: 160 });
  assert.equal(view.scrollTop(), 2_980);
  assert.equal(view.textTop(), 120);

  view.advance(320);
  view.scrollBy(160, { input: false });
  assert.equal(view.scrollTop(), 3_140);
  assert.equal(view.textTop(), -40);

  // 4. Delayed Virtuoso prepend scrollBy(+2400) arrives after downward scroll — must be a 0px no-op.
  view.virtuosoScrollBy(2_400);
  assert.equal(view.scrollTop(), 3_140);
  assert.equal(view.textTop(), -40);

  // 5. Another row above grows +40px while reader is at rest — compensated by +40px, never pulling back.
  view.growAbove(40);
  view.resize();
  assert.equal(view.scrollTop(), 3_180);
  assert.equal(view.textTop(), -40);
});

test("focusin re-anchors reading mode onto a lower focused row so AI growth above never pushes it off-screen (including on iPhone keydown)", () => {
  const view = timeline({ userAgent: IPHONE, withLowerEditableRow: true });
  view.anchor.setReadingMode(true);
  assert.equal(view.lowerRowTop(), 260);

  view.focusLowerRow();
  view.pressKey();
  view.growBetweenRows(300);
  view.resize();

  assert.equal(view.scrollTop(), 300);
  assert.equal(view.lowerRowTop(), 260);
});

test("focusing a fold button leaves the reader's anchor in place", () => {
  const view = timeline({ withLowerEditableRow: true });
  view.anchor.setReadingMode(true);
  view.focusLowerRow("BUTTON");
  view.growBetweenRows(300);
  view.resize();

  assert.equal(view.scrollTop(), 0);
  assert.equal(view.textTop(), 100);
});
