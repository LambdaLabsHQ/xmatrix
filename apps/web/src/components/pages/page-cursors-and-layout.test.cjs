"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { patchGlobals } = require("../../lib/test-fixtures.cjs");
const { bool, forAll, int } = require("../dashboard/test-pbt.cjs");
const { installTypeScriptRequire } = require("../dashboard/typescript-require.cjs");

installTypeScriptRequire();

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
const {
  computeLocalHumanCursorLayout,
  isValidCaretViewportRect,
  localHumanEditorSurfaceFocus,
  measureEdgeFromRects,
  shouldIgnoreLocalCursorMutation,
  shouldShowLocalHumanCursor,
  shouldShowLocalHumanCursorFlag,
  shouldUseCustomLocalCaret,
} = require("./local-human-cursor-layout.ts");
const {
  buildUnifiedPageCursorElement,
  buildUnifiedPageSelectionAttrs,
  collectPageCommentAwarenessCursors,
  formatPageAwarenessActivity,
  isPrimaryAgentAwarenessClient,
} = require("./page-cursor-dom.ts");
const {
  buildPageFocusNeedles,
  normalizePageFocusText,
  positionPageFocusElement,
  resolvePageFocusElement,
} = require("./page-focus-target.ts");
const {
  commentAnchorKey,
  initialPageSession,
  isPageSessionDrawn,
  projectPageViewport,
  reconcileCommentDraftAfterSend,
  shouldRestoreCommentDraftAfterFailure,
  stashUnsentComment,
  stepPageSession,
} = require("./page-session-state.ts");

class FakeElement {}
class FakeHTMLElement extends FakeElement {}

function createFakeEl(tagName, text = "", children = []) {
  const attrs = new Map();
  const styles = new Map();
  const listeners = new Map();
  const el = Object.create(FakeHTMLElement.prototype);
  return Object.assign(el, {
    tagName: tagName.toUpperCase(),
    className: "",
    dataset: {},
    textContent: text,
    children,
    parentElement: null,
    parentNode: null,
    src: "",
    classList: { contains: () => false },
    style: {
      getPropertyValue: (k) => styles.get(k) ?? "",
      setProperty: (k, v) => styles.set(k, v),
      removeProperty: (k) => styles.delete(k),
    },
    setAttribute: (k, v) => attrs.set(k, String(v)),
    getAttribute: (k) => attrs.get(k) ?? null,
    hasAttribute: (k) => attrs.has(k),
    removeAttribute: (k) => attrs.delete(k),
    toggleAttribute: (k, f) => (f ? attrs.set(k, "") : attrs.delete(k)),
    addEventListener: (ev, fn) => listeners.set(ev, fn),
    removeEventListener: (ev) => listeners.delete(ev),
    trigger: (ev) => listeners.get(ev)?.(),
    append(...nodes) {
      for (const n of nodes) {
        if (typeof n === "object" && n) n.parentNode = el;
        this.children.push(n);
      }
    },
    replaceWith(rep) {
      const idx = this.parentNode?.children.indexOf(this) ?? -1;
      if (idx >= 0) {
        rep.parentNode = this.parentNode;
        this.parentNode.children[idx] = rep;
      }
    },
    contains(other) {
      for (let cur = other; cur; cur = cur.parentElement) if (cur === el) return true;
      return children.some((c) => typeof c === "object" && c.contains?.(other));
    },
    querySelectorAll(sel) {
      const found = [];
      const isScope = sel === '[data-floating-cursor-scope="true"]';
      const tags = isScope ? null : new Set(sel.split(",").map((s) => s.trim().toUpperCase()));
      const walk = (n) => {
        for (const c of n.children ?? []) {
          if (isScope ? c.hasAttribute?.("data-floating-cursor-scope") : tags.has(c.tagName)) found.push(c);
          walk(c);
        }
      };
      walk(el);
      return found;
    },
    getBoundingClientRect: () => el._rect ?? { left: 0, top: 0, right: 0, bottom: 24, width: 0, height: 24 },
    matches: () => false,
    closest: () => null,
    scrollIntoView: () => {},
  });
}

test("floating-cursor-flags: spans, limits, packing, margin modes, and mobile inline", () => {
  const gap = FLOATING_CURSOR_GAP_PX;
  assert.deepEqual(
    resolveConstrainedRowSpan(6, 1354, [{ left: 296, right: 744, inset: gap }, { left: 296, right: 1064, inset: 0 }]),
    { left: 302, right: 738, width: 436 },
  );
  assert.equal(resolveConstrainedRowSpan(100, 200, [{ left: 400, right: 600, inset: gap }]).width, 0);

  assert.deepEqual(computeFloatingFlagLimits([{ width: 380 }, { width: 340 }], 436), [215, 215]);
  assert.deepEqual(computeFloatingFlagLimits([{ width: 80 }, { width: 380 }], 436), [215, 350]);
  assert.deepEqual(
    computeFloatingFlagLimits([{ width: 140, prevLimit: 215 }, { width: 215, prevLimit: 215 }], 436),
    [215, 290],
  );
  assert.deepEqual(computeFloatingFlagLimits([{ width: 512 }], 436), [436]);

  forAll(
    1042,
    40,
    (rng) => {
      const left = int(rng, 20, 320);
      const count = int(rng, 1, 2);
      const width = int(rng, 340, 820);
      const items = Array.from({ length: count }, () => ({
        x: int(rng, left, left + width),
        width: int(rng, 60, 420),
      })).sort((a, b) => a.x - b.x);
      return { left, width, items };
    },
    ({ left, width, items }) => {
      const limits = computeFloatingFlagLimits(items, width);
      const offsets = packFloatingFlagOffsets(items, limits, left, width);
      const boxes = items
        .map((item, i) => {
          const boxLeft = item.x + offsets[i];
          return { left: boxLeft, right: boxLeft + Math.min(limits[i], Math.ceil(item.width)) };
        })
        .sort((a, b) => a.left - b.left);
      assert.ok(boxes[0].left >= left - 1);
      assert.ok(boxes.at(-1).right <= left + width + 1);
      if (boxes.length === 2) assert.ok(boxes[1].left - boxes[0].right >= gap - 1);
    },
  );

  assert.deepEqual(resolveDesktopMarginMode(960, 1260), { mode: "label", left: 966, limit: 294 });
  assert.equal(resolveDesktopMarginMode(900, 900 + gap + MIN_MARGIN_LABEL_WIDTH).mode, "label");
  assert.deepEqual(resolveDesktopMarginMode(900, 956), { mode: "avatar", left: 906, limit: AVATAR_FLAG_SIZE });
  assert.equal(resolveDesktopMarginMode(900, 916).mode, "avatar");

  const mobileCases = [
    [{ start: 240, rowRight: 348, outerRight: 384, flagCount: 1, isCardOrScroll: false, reserveRail: false }, true, 384],
    [
      { start: 240, rowRight: 348, outerRight: 384, flagCount: 1, isCardOrScroll: false, reserveRail: true },
      true,
      384 - MOBILE_RAIL_RESERVE_PX,
    ],
    [{ start: 330, rowRight: 348, outerRight: 384, flagCount: 1, isCardOrScroll: false, reserveRail: false }, false],
    [{ start: 274, rowRight: 348, outerRight: 384, flagCount: 2, isCardOrScroll: false, reserveRail: false }, false],
    [{ start: 220, rowRight: 320, outerRight: 384, flagCount: 1, isCardOrScroll: true, reserveRail: false }, true, 320],
  ];
  for (const [input, inline, availRight] of mobileCases) {
    const res = decideMobileInlineRow(input);
    assert.equal(res.inline, inline);
    if (availRight !== undefined) {
      assert.equal(res.availRight, availRight);
      assert.ok(res.availRight - input.start >= MIN_MOBILE_LABEL_WIDTH);
    }
  }
});

test("observeFloatingCursorFlags: refcounted shared scope and nested scope wake on unmount", () => {
  const resizes = [];
  const muts = [];
  const rafs = new Map();
  let nextRaf = 1;
  const restore = patchGlobals({
    Element: FakeElement,
    HTMLElement: FakeHTMLElement,
    window: { matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }) },
    document: { documentElement: { clientWidth: 1200 }, body: {} },
    ResizeObserver: class {
      constructor(cb) {
        this.cb = cb;
        this.observed = new Set();
        this.disconnected = false;
        resizes.push(this);
      }
      observe(t) { this.observed.add(t); }
      unobserve(t) { this.observed.delete(t); }
      disconnect() { this.disconnected = true; this.observed.clear(); }
    },
    MutationObserver: class {
      constructor(cb) { this.cb = cb; this.disconnected = false; muts.push(this); }
      observe() {}
      disconnect() { this.disconnected = true; }
    },
    requestAnimationFrame: (cb) => { const id = nextRaf++; rafs.set(id, cb); return id; },
    cancelAnimationFrame: (id) => { rafs.delete(id); },
  });
  const flushRaf = () => {
    for (const [, cb] of Array.from(rafs)) cb(0);
    rafs.clear();
  };
  const makeScope = (flags) => {
    const s = createFakeEl("div");
    s.rectReads = 0;
    return Object.assign(s, {
      offsetWidth: 900,
      offsetHeight: 600,
      clientLeft: 0,
      clientWidth: 900,
      scrollTop: 0,
      scrollHeight: 600,
      getElementsByClassName: () => flags,
      getBoundingClientRect: () => {
        s.rectReads += 1;
        return { left: 0, top: 0, right: 900, bottom: 600, width: 900, height: 600 };
      },
    });
  };
  try {
    const caret = createFakeEl("span");
    caret.dataset = { cursorActorKey: "agent:a2" };
    caret.setAttribute("data-working-cursor-caret", "true");
    caret._rect = { left: 20, top: 20, right: 22.5, bottom: 42, width: 2.5, height: 22 };
    const flag = createFakeEl("div");
    flag.parentElement = caret;
    flag._rect = { left: 26, top: 20, right: 144, bottom: 44, width: 118, height: 24 };
    const outer = makeScope([flag]);
    const inner = makeScope([flag]);
    caret.parentElement = inner;

    const rel1 = observeFloatingCursorFlags(outer);
    const outerR = resizes.at(-1);
    const rel2 = observeFloatingCursorFlags(outer);
    assert.deepEqual([resizes.length, muts.length], [1, 1]);
    rel1();
    rel1();
    assert.equal(outerR.disconnected, false);
    flushRaf();
    const before = outer.rectReads;
    outerR.cb([{ target: outer }]);
    flushRaf();
    assert.equal(outer.rectReads, before + 1);

    const relInner = observeFloatingCursorFlags(inner);
    inner.parentElement = outer;
    outer.children.push(inner);
    const innerR = resizes.at(-1);
    const innerM = muts.at(-1);
    flushRaf();
    innerR.cb([{ target: flag }]);
    innerM.cb([{ target: flag }]);
    flushRaf();
    assert.deepEqual([inner.rectReads, innerR.observed.has(flag)], [0, false]);

    rel2();
    assert.deepEqual([outerR.disconnected, rafs.size], [true, 1]);
    flushRaf();
    assert.deepEqual([inner.rectReads, innerR.observed.has(flag)], [1, true]);
    relInner();
  } finally {
    restore();
  }
});

test("local-human-cursor-layout: geometry, predicates, rect edges, and mutation filtering", () => {
  const base = {
    caretLeft: 180,
    caretTop: 32,
    caretHeight: 22,
    containerWidth: 680,
    pillWidth: 86,
    lineHeight: 28,
    availableSpaceAbove: 120,
  };
  const above = computeLocalHumanCursorLayout(base);
  assert.deepEqual([above.placement, above.barLeft, above.pillLeft, above.pillTop], ["above", 179, 185.5, 17]);
  assert.equal(computeLocalHumanCursorLayout({ ...base, caretTop: 64, caretHeight: 30, lineHeight: 42 }).pillTop, 46);
  assert.equal(computeLocalHumanCursorLayout({ ...base, caretLeft: 0 }).barLeft, 0);
  assert.equal(computeLocalHumanCursorLayout({ ...base, caretLeft: 620, pillWidth: 96 }).pillLeft, 584);
  const below = computeLocalHumanCursorLayout({ ...base, caretTop: 4, caretHeight: 12, availableSpaceAbove: 8 });
  assert.deepEqual([below.placement, below.barHeight, below.pillTop], ["below", 16, 23]);

  const clip = { left: 0, right: 760 };
  assert.equal(computeLocalHumanCursorLayout({ ...base, caretLeft: 820, horizontalClip: clip }).visible, false);
  assert.equal(computeLocalHumanCursorLayout({ ...base, caretLeft: -12, horizontalClip: clip }).visible, false);
  const clamped = computeLocalHumanCursorLayout({
    ...base,
    caretLeft: 720,
    containerWidth: 900,
    pillWidth: 96,
    horizontalClip: clip,
  });
  assert.deepEqual([clamped.visible, clamped.pillLeft], [true, 664]);

  forAll(
    2042,
    24,
    (rng) => ({ focused: bool(rng), editable: bool(rng), composing: bool(rng), finePointer: bool(rng) }),
    (s) => {
      assert.equal(shouldShowLocalHumanCursor(s), s.focused && s.editable);
      assert.equal(shouldUseCustomLocalCaret(s), s.focused && s.editable && !s.composing && s.finePointer);
      assert.equal(shouldShowLocalHumanCursorFlag(s), s.focused && s.editable && s.finePointer);
    },
  );
  assert.equal(
    localHumanEditorSurfaceFocus({ activeIsEditor: false, activeInsideEditor: true, activeIsNestedChrome: true }),
    false,
  );
  assert.equal(
    localHumanEditorSurfaceFocus({ activeIsEditor: true, activeInsideEditor: true, activeIsNestedChrome: false }),
    true,
  );

  for (const [r, ok] of [
    [null, false],
    [{ left: 0, top: 0, bottom: 0 }, false],
    [{ left: NaN, top: 1, bottom: 2 }, false],
    [{ left: 10, top: 10, bottom: 32 }, true],
  ]) {
    assert.equal(isValidCaretViewportRect(r), ok);
  }
  assert.deepEqual(
    measureEdgeFromRects([
      { left: 440, right: 920, top: 100, bottom: 124 },
      { left: 440, right: 560, top: 126, bottom: 150 },
      { left: 568, right: 632, top: 129, bottom: 146 },
    ], "end"),
    { left: 632, top: 126, bottom: 150 },
  );
  assert.deepEqual(
    measureEdgeFromRects([{ left: 480, right: 920, top: 100, bottom: 124 }, { left: 440, right: 632, top: 126, bottom: 150 }], "start"),
    { left: 480, top: 100, bottom: 124 },
  );
  assert.equal(measureEdgeFromRects([{ left: 0, right: 0, top: 0, bottom: 0 }], "end"), null);

  const surface = {};
  const child = {};
  for (const [rec, ignored] of [
    [{ type: "attributes", target: surface, attributeName: "data-local-human-caret" }, true],
    [{ type: "attributes", target: surface, attributeName: "style" }, true],
    [{ type: "attributes", target: surface, attributeName: "data-live-block-focused" }, false],
    [{ type: "attributes", target: child, attributeName: "style" }, false],
    [{ type: "childList", target: surface, attributeName: null }, false],
  ]) {
    assert.equal(shouldIgnoreLocalCursorMutation(rec, surface), ignored);
  }
});

test("page-cursor-dom, page-focus-target, and page-session-state", () => {
  const timers = [];
  const restore = patchGlobals({
    HTMLElement: FakeHTMLElement,
    document: { createElement: (tag) => createFakeEl(tag) },
    window: { setTimeout: (fn) => timers.push(fn), clearTimeout() {} },
  });
  try {
    const human = buildUnifiedPageCursorElement(
      { id: "u-1", name: "Daniel Melody", color: "#2563eb", kind: "user" },
      42,
      false,
      { imageUrl: "https://example.com/daniel.png", activity: "editing" },
    );
    const pill = human.children.find((c) => typeof c === "object" && c.tagName === "DIV");
    assert.equal(pill.children[0].children[0].src, "https://example.com/daniel.png");
    assert.equal(pill.children[2].textContent, "· 正在改");
    pill.children[0].children[0].trigger("error");
    assert.equal(pill.children[0].children[0].textContent, "DM");

    const agent = buildUnifiedPageCursorElement(
      { name: "claude:2", color: "#d46a3c", kind: "agent", harness: "claude" },
      99,
      true,
    );
    assert.equal(agent.className, "ProseMirror-yjs-cursor is-active is-idle");
    assert.match(agent.children.find((c) => c.tagName === "DIV").children[0].children[0].src, /claude/i);
    assert.equal(buildUnifiedPageSelectionAttrs({ color: "#15803d" }).style, "background-color: rgba(21, 128, 61, 0.22);");

    const states = new Map([
      [10, { user: { kind: "agent", id: "i1", name: "claude:1" }, idle: true }],
      [11, { user: { kind: "agent", id: "i1", name: "claude:1" }, idle: false }],
      [12, { user: { kind: "agent", id: "i2", name: "codex:1" }, idle: false }],
      [13, { user: { kind: "agent", id: "i2", name: "codex:1" }, idle: false }],
    ]);
    const meta = new Map([[10, { lastUpdated: 5e3 }], [11, { lastUpdated: 4e3 }], [12, { lastUpdated: 2e3 }], [13, { lastUpdated: 6e3 }]]);
    assert.deepEqual([10, 11, 12, 13].map((id) => isPrimaryAgentAwarenessClient(states, id, { ownClientId: 99, meta })), [false, true, false, true]);
    assert.equal(formatPageAwarenessActivity("viewing", false), "在看");
    assert.equal(formatPageAwarenessActivity("viewing", false, "en"), "Viewing");
    assert.equal(formatPageAwarenessActivity("thinking", false, "en"), "Thinking");
    assert.equal(formatPageAwarenessActivity("editing", false, "en"), "Editing");
    assert.equal(formatPageAwarenessActivity("writing", false, "en"), "Writing");
    assert.equal(formatPageAwarenessActivity("editing", true), undefined);

    const cStates = new Map([
      [1, { user: { id: "self", name: "Me", color: "#111", kind: "user" }, commentId: "c-1", activity: "editing" }],
      [2, { user: { id: "u-a", name: "Alice", color: "#2563eb", kind: "user" }, commentId: "c-1", activity: "viewing" }],
      [3, { user: { id: "a-1", name: "claude:1", color: "#d46a3c", kind: "agent", harness: "claude" }, commentId: "c-1", activity: "writing" }],
    ]);
    assert.deepEqual(
      (collectPageCommentAwarenessCursors(cStates, { ownClientId: 1 }).get("c-1") ?? []).map((c) => [c.actorKind, c.statusText, c.live]),
      [["user", "在看", false], ["agent", "正在写", true]],
    );

    // Focus target resolution & jump highlight
    assert.equal(normalizePageFocusText("- [x] **Space** `Page` [待审](https://xmatrix.sh)"), "space page 待审");
    assert.ok(buildPageFocusNeedles(["- **Memory**：仅 `page:111#s` 活切片支持直编"]).some((n) => n.includes("活切片支持直编")));
    const h1 = createFakeEl("h1", "Launch Plan");
    const introP = createFakeEl("p", "Shared bullet: canary rolled to 50%.");
    const h2b = createFakeEl("h2", "Checklist");
    const li2 = createFakeEl("li", "Step 9: canary rolled to 50%.");
    const root = createFakeEl("div", "", [h1, introP, h2b, createFakeEl("ul", li2.textContent, [createFakeEl("li", "Step 1"), li2])]);
    const headings = new Map([["launch-plan", h1], ["checklist", h2b]]);
    assert.equal(resolvePageFocusElement(root, headings, { blockId: "checklist", focusTexts: ["- Step 9: canary rolled to 50%."] })?.element, li2);
    assert.equal(resolvePageFocusElement(root, headings, { blockId: "checklist", focusTexts: [] })?.element, h2b);
    assert.equal(resolvePageFocusElement(root, headings, { blockId: "", focusTexts: ["Shared bullet: canary rolled to 50%."] })?.element, introP);
    const scroller = { scrollTop: 0, scrollHeight: 4000, clientHeight: 800, getBoundingClientRect: () => ({ top: 100, height: 800 }) };
    li2._rect = { top: 2100, height: 28 };
    positionPageFocusElement(li2, scroller, { kind: "focus", behavior: "instant", highlight: true });
    assert.deepEqual([scroller.scrollTop, li2.getAttribute("data-page-focus-target")], [1760, "true"]);
    timers[0]();
    assert.equal(li2.getAttribute("data-page-focus-target"), null);
  } finally {
    restore();
  }

  // Page session state laws 1-7
  let s = initialPageSession(false);
  assert.equal(stepPageSession(s, { type: "local-edit" }, true).offline, false);
  s = stepPageSession(s, { type: "local-edit" }, false);
  assert.equal(s.offline, true);
  assert.equal(stepPageSession(s, { type: "status", connected: true }).offline, false);
  const errOut = stepPageSession(initialPageSession(false), { type: "error", code: "page_server_outdated" });
  const errBig = stepPageSession(initialPageSession(false), { type: "error", code: "page_body_too_large" });
  assert.equal(stepPageSession(errOut, { type: "synced" }).notice, null);
  assert.equal(stepPageSession(errBig, { type: "synced" }).notice, "This page is over 16 MiB.");
  const sess4 = stepPageSession(initialPageSession(false), { type: "session", canEdit: true, headRevision: 4 });
  s = stepPageSession(sess4, { type: "committed", revision: 5, headRevision: 5 });
  assert.deepEqual([s.canEdit, s.headRevision], [true, 5]);
  assert.match(stepPageSession(s, { type: "access", canRead: false, canEdit: false }).notice, /no longer have access/);
  assert.equal(isPageSessionDrawn({ ...initialPageSession(true), editorReady: true }), true);

  const parkedSnap = { synced: false, hasSyncedOnce: true, connected: false, canEdit: true, headRevision: 12 };
  const parked = initialPageSession(false, parkedSnap);
  assert.deepEqual([parked.synced, initialPageSession(false, parkedSnap, 15).synced], [true, false]);
  const reset = stepPageSession(stepPageSession(parked, { type: "local-edit" }, false), { type: "session-reset", reason: "mismatch" });
  assert.match(reset.notice, /Document sync reset/u);
  assert.equal(stepPageSession(reset, { type: "synced" }).notice, null);

  const vp = { active: true, drawn: true, bottomRoom: 44, suggestedBy: "Claude", viewport: { top: 100, height: 400 }, columnTop: 0 };
  assert.equal(projectPageViewport({ ...vp, anchorTops: new Map([["suggestion", 20]]) }).suggestionMark.away, "above");
  assert.equal(projectPageViewport({ ...vp, anchorTops: new Map([["suggestion", 240]]) }).suggestionMark.away, null);
  assert.equal(projectPageViewport({ ...vp, anchorTops: new Map([["suggestion", 500]]) }).suggestionMark.away, "below");
  assert.equal(projectPageViewport({ ...vp, active: false, anchorTops: new Map([["suggestion", 240]]) }).suggestionMark, null);

  const anchorA = { quote: "Shared", from: { clock: 1 }, to: { clock: 7 } };
  const anchorB = { quote: "Shared", from: { clock: 40 }, to: { clock: 46 } };
  const keyA = commentAnchorKey("blk-a", anchorA);
  const keyB = commentAnchorKey("blk-b", anchorB);
  const sent = { draftId: 1, blockId: "blk-a", anchor: anchorA, text: "Same" };
  assert.equal(reconcileCommentDraftAfterSend(sent, sent, null).closeCurrentDraft, true);
  assert.equal(reconcileCommentDraftAfterSend({ ...sent, draftId: 2 }, sent, null).closeCurrentDraft, false);
  const stashes = new Map();
  stashUnsentComment(stashes, { draftId: 1, anchorKey: keyA, quote: "Shared", text: "Same" });
  stashUnsentComment(stashes, { draftId: 3, anchorKey: keyB, quote: "Shared", text: "Same" });
  const rA = reconcileCommentDraftAfterSend(null, sent, stashes);
  assert.equal(rA.clearUnsent, true);
  stashes.delete(rA.sentAnchorKey);
  assert.equal(stashes.get(keyB)?.draftId, 3);
  assert.equal(shouldRestoreCommentDraftAfterFailure(null, sent, new Map(), new Map([[keyA, 2]])).restoreToUnsent, false);
  assert.equal(shouldRestoreCommentDraftAfterFailure(null, sent, new Map(), new Map([[keyA, 1]])).restoreToUnsent, true);
});
