const assert = require("node:assert/strict");
const { test } = require("node:test");
require("../dashboard/typescript-require.cjs").installTypeScriptRequire();

const {
  AVATAR_FLAG_SIZE,
  FLOATING_CURSOR_GAP_PX,
  MIN_MARGIN_LABEL_WIDTH,
  MIN_MOBILE_LABEL_WIDTH,
  MOBILE_RAIL_RESERVE_PX,
  computeFloatingFlagLimits,
  decideMobileInlineRow,
  observeFloatingCursorFlags,
  packFloatingFlagOffsets,
  resolveConstrainedRowSpan,
  resolveDesktopMarginMode,
} = require("./floating-cursor-flags.ts");

test("resolveConstrainedRowSpan clamps comment cards inside prose and prose inside wide timelines", () => {
  // Comment card (448px wide at [296, 744]) inside desktop prose ([296, 1064]) inside 1360px timeline ([6, 1354]).
  const commentSpan = resolveConstrainedRowSpan(6, 1354, [
    { left: 296, right: 744, inset: FLOATING_CURSOR_GAP_PX },
    { left: 296, right: 1064, inset: 0 },
  ]);
  assert.deepEqual(commentSpan, { left: 302, right: 738, width: 436 });

  // Main prose column ([296, 1064]) inside 1360px timeline ([6, 1354]): never spills into side margins.
  const proseSpan = resolveConstrainedRowSpan(6, 1354, [
    { left: 296, right: 1064, inset: 0 },
  ]);
  assert.deepEqual(proseSpan, { left: 296, right: 1064, width: 768 });

  // Code block (<pre>) overflowing a comment card still intersects cleanly with the comment card.
  const nestedCodeSpan = resolveConstrainedRowSpan(6, 1354, [
    { left: 290, right: 780, inset: FLOATING_CURSOR_GAP_PX },
    { left: 296, right: 744, inset: FLOATING_CURSOR_GAP_PX },
  ]);
  assert.deepEqual(nestedCodeSpan, { left: 302, right: 738, width: 436 });

  // Offscreen / collapsed container never yields negative width.
  const collapsed = resolveConstrainedRowSpan(100, 200, [
    { left: 400, right: 600, inset: FLOATING_CURSOR_GAP_PX },
  ]);
  assert.equal(collapsed.width, 0);
});

test("computeFloatingFlagLimits packs crowded flags within container width and lends spare width from short peers", () => {
  // Two long flags in a 436px comment box split evenly: 215 + 6 + 215 = 436.
  const twoLong = computeFloatingFlagLimits([{ width: 380 }, { width: 340 }], 436);
  assert.deepEqual(twoLong, [215, 215]);
  assert.ok(twoLong[0] + twoLong[1] + FLOATING_CURSOR_GAP_PX <= 436);

  // One short flag (80px) + one long flag (380px): long flag receives the spare width (436 - 80 - 6 = 350).
  const shortAndLong = computeFloatingFlagLimits([{ width: 80 }, { width: 380 }], 436);
  assert.deepEqual(shortAndLong, [215, 350]);
  assert.ok(80 + shortAndLong[1] + FLOATING_CURSOR_GAP_PX <= 436);

  // Previously clamped flag (width 215 at prevLimit 215) expands to 290 when its peer shrinks to 140.
  const afterPeerShrink = computeFloatingFlagLimits(
    [
      { width: 140, prevLimit: 215 },
      { width: 215, prevLimit: 215 },
    ],
    436,
  );
  assert.deepEqual(afterPeerShrink, [215, 290]);

  // Three long flags in a narrow mobile comment box (322px) stay strictly within 322px.
  const threeMobile = computeFloatingFlagLimits(
    [{ width: 280 }, { width: 260 }, { width: 240 }],
    322,
  );
  const sumMobile = threeMobile.reduce((acc, value) => acc + value, 0) + FLOATING_CURSOR_GAP_PX * 2;
  assert.ok(sumMobile <= 322, `expected total ${sumMobile} <= 322`);
  assert.ok(threeMobile.every((value) => value >= 100));

  // Single long flag is bounded to the container width (e.g. 436px comment card < 32rem).
  assert.deepEqual(computeFloatingFlagLimits([{ width: 512 }], 436), [436]);
});

test("packFloatingFlagOffsets keeps crowded flags inside comment cards and prose columns with non-overlapping gaps", () => {
  // Two long cursors sitting at the same caret inside a comment card [302, 738] (width 436).
  const commentLeft = 302;
  const commentWidth = 436;
  const caretX = 350;
  const commentItems = [
    { x: caretX, width: 380.4 },
    { x: caretX, width: 340.7 },
  ];
  const commentLimits = computeFloatingFlagLimits(commentItems, commentWidth);
  const commentOffsets = packFloatingFlagOffsets(commentItems, commentLimits, commentLeft, commentWidth);
  const firstLeft = caretX + commentOffsets[0];
  const firstRight = firstLeft + Math.min(commentLimits[0], 381);
  const secondLeft = caretX + commentOffsets[1];
  const secondRight = secondLeft + Math.min(commentLimits[1], 341);

  assert.ok(firstLeft >= commentLeft, `firstLeft ${firstLeft} < ${commentLeft}`);
  assert.ok(secondRight <= commentLeft + commentWidth, `secondRight ${secondRight} > ${commentLeft + commentWidth}`);
  assert.ok(secondLeft - firstRight >= FLOATING_CURSOR_GAP_PX, `gap ${secondLeft - firstRight} < ${FLOATING_CURSOR_GAP_PX}`);

  // Two long cursors near the right end of desktop prose [296, 1064] (width 768) never spill into outer margins.
  const proseLeft = 296;
  const proseWidth = 768;
  const proseItems = [
    { x: 1020, width: 420 },
    { x: 1050, width: 410 },
  ];
  const proseLimits = computeFloatingFlagLimits(proseItems, proseWidth);
  const proseOffsets = packFloatingFlagOffsets(proseItems, proseLimits, proseLeft, proseWidth);
  const proseFirstLeft = 1020 + proseOffsets[0];
  const proseFirstRight = proseFirstLeft + Math.min(proseLimits[0], 420);
  const proseSecondLeft = 1050 + proseOffsets[1];
  const proseSecondRight = proseSecondLeft + Math.min(proseLimits[1], 410);

  assert.ok(proseFirstLeft >= proseLeft, `proseFirstLeft ${proseFirstLeft} < ${proseLeft}`);
  assert.ok(proseSecondRight <= proseLeft + proseWidth, `proseSecondRight ${proseSecondRight} > ${proseLeft + proseWidth}`);
  assert.ok(proseSecondLeft - proseFirstRight >= FLOATING_CURSOR_GAP_PX);
});

test("resolveDesktopMarginMode expands full nameplates in roomy desktop right margins and degrades to avatars only when narrow", () => {
  // Spacious desktop right margin (prose ends at 960, pane ends at 1260 -> 294px free).
  const roomy = resolveDesktopMarginMode(960, 1260);
  assert.equal(roomy.mode, "label");
  assert.equal(roomy.left, 960 + FLOATING_CURSOR_GAP_PX);
  assert.equal(roomy.limit, 1260 - (960 + FLOATING_CURSOR_GAP_PX));
  assert.ok(roomy.limit >= MIN_MARGIN_LABEL_WIDTH);

  // Exact threshold: 72px available -> still expands full nameplate.
  const exact = resolveDesktopMarginMode(900, 900 + FLOATING_CURSOR_GAP_PX + MIN_MARGIN_LABEL_WIDTH);
  assert.equal(exact.mode, "label");
  assert.equal(exact.limit, MIN_MARGIN_LABEL_WIDTH);

  // Narrow desktop pane (only 50px right of prose) -> collapses to 24px circular avatar.
  const narrow = resolveDesktopMarginMode(900, 956);
  assert.equal(narrow.mode, "avatar");
  assert.equal(narrow.limit, AVATAR_FLAG_SIZE);
  assert.equal(narrow.left, 900 + FLOATING_CURSOR_GAP_PX);

  // Extremely tight pane (16px right of prose) -> clamps avatar inside outerRight.
  const tight = resolveDesktopMarginMode(900, 916);
  assert.equal(tight.mode, "avatar");
  assert.equal(tight.limit, AVATAR_FLAG_SIZE);
  assert.ok(tight.left + AVATAR_FLAG_SIZE <= 916 || tight.left === 900);
});

test("decideMobileInlineRow keeps line-end nameplates inline whenever clear and degrades to rail only when crowded", () => {
  // 390px phone: prose right at 348, outerRight at 384; caret at 240 -> 144px clear -> inline!
  const roomyLineEnd = decideMobileInlineRow({
    start: 240,
    rowRight: 348,
    outerRight: 384,
    flagCount: 1,
    isCardOrScroll: false,
    reserveRail: false,
  });
  assert.equal(roomyLineEnd.inline, true);
  assert.equal(roomyLineEnd.availRight, 384);

  // Same line when a nearby rail avatar occupies the right edge -> clamps to 384 - 38 = 346, still >= 72px.
  const besideRail = decideMobileInlineRow({
    start: 240,
    rowRight: 348,
    outerRight: 384,
    flagCount: 1,
    isCardOrScroll: false,
    reserveRail: true,
  });
  assert.equal(besideRail.inline, true);
  assert.equal(besideRail.availRight, 384 - MOBILE_RAIL_RESERVE_PX);

  // Nearly full line (caret at 330, only 54px to outerRight < 72px) -> degrades to right-edge rail.
  const fullLine = decideMobileInlineRow({
    start: 330,
    rowRight: 348,
    outerRight: 384,
    flagCount: 1,
    isCardOrScroll: false,
    reserveRail: false,
  });
  assert.equal(fullLine.inline, false);

  // Two collaborators sharing a short remaining span (110px -> (110-6)/2 = 52px < 72px) -> degrades to rail.
  const crowdedPair = decideMobileInlineRow({
    start: 274,
    rowRight: 348,
    outerRight: 384,
    flagCount: 2,
    isCardOrScroll: false,
    reserveRail: false,
  });
  assert.equal(crowdedPair.inline, false);

  // Inside a comment card on mobile: never spills outside card's rowRight even if outerRight is wider.
  const insideCard = decideMobileInlineRow({
    start: 220,
    rowRight: 320,
    outerRight: 384,
    flagCount: 1,
    isCardOrScroll: true,
    reserveRail: false,
  });
  assert.equal(insideCard.inline, true);
  assert.equal(insideCard.availRight, 320);
  assert.ok(insideCard.availRight - 220 >= MIN_MOBILE_LABEL_WIDTH);
});

test("observeFloatingCursorFlags enforces a single active owner across duplicate and nested off-DOM-to-mounted scopes", () => {
  const prevWindow = globalThis.window;
  const prevDocument = globalThis.document;
  const prevElement = globalThis.Element;
  const prevHTMLElement = globalThis.HTMLElement;
  const prevResizeObserver = globalThis.ResizeObserver;
  const prevMutationObserver = globalThis.MutationObserver;
  const prevRaf = globalThis.requestAnimationFrame;
  const prevCancelRaf = globalThis.cancelAnimationFrame;

  const resizeInstances = [];
  const mutationInstances = [];
  const rafQueue = new Map();
  let nextRafId = 1;

  class FakeElement {}
  class FakeHTMLElement extends FakeElement {}
  globalThis.Element = FakeElement;
  globalThis.HTMLElement = FakeHTMLElement;
  globalThis.window = {
    matchMedia: () => ({
      matches: false,
      addEventListener() {},
      removeEventListener() {},
    }),
  };
  globalThis.document = {
    documentElement: { clientWidth: 1200 },
    body: {},
  };
  globalThis.ResizeObserver = class FakeResizeObserver {
    constructor(cb) {
      this.cb = cb;
      this.observed = new Set();
      resizeInstances.push(this);
    }
    observe(target) { this.observed.add(target); }
    unobserve(target) { this.observed.delete(target); }
    disconnect() { this.observed.clear(); }
  };
  globalThis.MutationObserver = class FakeMutationObserver {
    constructor(cb) {
      this.cb = cb;
      mutationInstances.push(this);
    }
    observe() {}
    disconnect() {}
  };
  globalThis.requestAnimationFrame = (cb) => {
    const id = nextRafId++;
    rafQueue.set(id, cb);
    return id;
  };
  globalThis.cancelAnimationFrame = (id) => {
    rafQueue.delete(id);
  };

  const makeScope = (flagsList) => {
    let rectReads = 0;
    const scope = {
      parentElement: null,
      offsetWidth: 900,
      offsetHeight: 600,
      clientLeft: 0,
      clientWidth: 900,
      scrollTop: 0,
      scrollHeight: 600,
      getBoundingClientRect() {
        rectReads += 1;
        return { left: 0, top: 0, right: 900, bottom: 600, width: 900, height: 600 };
      },
      getElementsByClassName: () => flagsList,
      contains: () => false,
      matches: () => false,
      closest: () => null,
      addEventListener() {},
      removeEventListener() {},
      get rectReads() { return rectReads; },
    };
    return scope;
  };

  try {
    const sharedFlag = {};
    const outer = makeScope([sharedFlag]);
    const inner = makeScope([sharedFlag]);

    const releaseOuter = observeFloatingCursorFlags(outer);
    const resizeCountAfterOuter = resizeInstances.length;
    const mutationCountAfterOuter = mutationInstances.length;

    // Duplicate registration on the exact same scope element is a no-op.
    const releaseOuterDup = observeFloatingCursorFlags(outer);
    assert.equal(resizeInstances.length, resizeCountAfterOuter);
    assert.equal(mutationInstances.length, mutationCountAfterOuter);
    releaseOuterDup();

    // Inner editor starts detached off-DOM (parentElement === null), then mounts inside outer.
    const releaseInner = observeFloatingCursorFlags(inner);
    inner.parentElement = outer;
    const innerResize = resizeInstances[resizeInstances.length - 1];
    const innerMutation = mutationInstances[mutationInstances.length - 1];

    // Flushing queued rAF / ResizeObserver / MutationObserver on the nested inner scope yields to outer.
    for (const [, cb] of Array.from(rafQueue)) cb(0);
    rafQueue.clear();
    innerResize.cb([{ target: sharedFlag }]);
    innerMutation.cb([{ target: sharedFlag }]);
    for (const [, cb] of Array.from(rafQueue)) cb(0);
    rafQueue.clear();
    assert.equal(inner.rectReads, 0, "nested inner observer must yield to its enclosing active scope");

    // Once outer tears down, inner is free to own its own layout again.
    releaseOuter();
    innerResize.cb([{ target: sharedFlag }]);
    assert.equal(rafQueue.size, 1, "inner observer resumes scheduling once enclosing scope unmounts");

    releaseInner();
  } finally {
    globalThis.window = prevWindow;
    globalThis.document = prevDocument;
    globalThis.Element = prevElement;
    globalThis.HTMLElement = prevHTMLElement;
    globalThis.ResizeObserver = prevResizeObserver;
    globalThis.MutationObserver = prevMutationObserver;
    globalThis.requestAnimationFrame = prevRaf;
    globalThis.cancelAnimationFrame = prevCancelRaf;
  }
});
