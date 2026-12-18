const assert = require("node:assert/strict");
const { test } = require("node:test");
require("../dashboard/typescript-require.cjs").installTypeScriptRequire();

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

const BAR_WIDTH_PX = 2.5;
const PILL_HEIGHT_PX = 24;
const INLINE_GAP_PX = 4;
const BELOW_GAP_PX = 3;
const MIN_BAR_HEIGHT_PX = 16;

test("computeLocalHumanCursorLayout places the flag half a line above the bar center", () => {
  const layout = computeLocalHumanCursorLayout({
    caretLeft: 180,
    caretTop: 32,
    caretHeight: 22,
    containerWidth: 680,
    pillWidth: 86,
    lineHeight: 28,
    availableSpaceAbove: 120,
  });

  assert.equal(layout.placement, "above");
  assert.equal(layout.barHeight, 22);
  // Centered around caretLeft (`180 - 1.25 = 178.75` rounded to half-px `179`)
  assert.equal(layout.barLeft, 179);
  assert.equal(layout.barTop, 32);
  assert.equal(layout.pillLeft, layout.barLeft + BAR_WIDTH_PX + INLINE_GAP_PX);
  assert.equal(layout.pillTop + PILL_HEIGHT_PX / 2, 32 + 22 / 2 - 28 / 2);
});

test("computeLocalHumanCursorLayout uses the actual line height in larger text", () => {
  const layout = computeLocalHumanCursorLayout({
    caretLeft: 140,
    caretTop: 64,
    caretHeight: 30,
    containerWidth: 680,
    pillWidth: 90,
    lineHeight: 42,
    availableSpaceAbove: 100,
  });

  assert.equal(layout.placement, "above");
  assert.equal(layout.pillTop, 64 + 15 - 21 - PILL_HEIGHT_PX / 2);
  assert.equal(layout.pillLeft, layout.barLeft + 6.5);
});

test("computeLocalHumanCursorLayout keeps flags inside empty and right-aligned lines", () => {
  const placeholderLayout = computeLocalHumanCursorLayout({
    caretLeft: 0,
    caretTop: 2,
    caretHeight: 22,
    containerWidth: 680,
    pillWidth: 90,
    lineHeight: 28,
    availableSpaceAbove: 60,
  });
  assert.equal(placeholderLayout.placement, "above");
  assert.equal(placeholderLayout.barLeft, 0);
  assert.equal(placeholderLayout.pillLeft, 6.5);

  const rightEdgeLayout = computeLocalHumanCursorLayout({
    caretLeft: 620,
    caretTop: 48,
    caretHeight: 22,
    containerWidth: 680,
    pillWidth: 96,
    lineHeight: 28,
    availableSpaceAbove: 80,
  });
  assert.equal(rightEdgeLayout.placement, "above");
  assert.equal(rightEdgeLayout.pillLeft, 680 - 96);
});

test("computeLocalHumanCursorLayout flips below when floating above would clip past the scroll viewport top", () => {
  const layout = computeLocalHumanCursorLayout({
    caretLeft: 120,
    caretTop: 4,
    caretHeight: 12,
    containerWidth: 600,
    pillWidth: 90,
    lineHeight: 28,
    availableSpaceAbove: 8,
  });

  assert.equal(layout.placement, "below");
  assert.equal(layout.barHeight, MIN_BAR_HEIGHT_PX);
  assert.equal(layout.pillTop, 4 + MIN_BAR_HEIGHT_PX + BELOW_GAP_PX);
});

test("shouldShowLocalHumanCursor and shouldUseCustomLocalCaret preserve native carets during IME and coarse touch", () => {
  assert.equal(shouldShowLocalHumanCursor({ focused: true, editable: true }), true);
  assert.equal(shouldShowLocalHumanCursor({ focused: false, editable: true }), false);
  assert.equal(shouldShowLocalHumanCursor({ focused: true, editable: false }), false);

  assert.equal(
    shouldUseCustomLocalCaret({ focused: true, editable: true, composing: false, finePointer: true }),
    true,
  );
  assert.equal(
    shouldUseCustomLocalCaret({ focused: true, editable: true, composing: true, finePointer: true }),
    false,
  );
  assert.equal(
    shouldUseCustomLocalCaret({ focused: true, editable: true, composing: false, finePointer: false }),
    false,
  );
  assert.equal(
    shouldShowLocalHumanCursorFlag({ focused: true, editable: true, finePointer: true }),
    true,
  );
  assert.equal(
    shouldShowLocalHumanCursorFlag({ focused: true, editable: true, finePointer: false }),
    false,
  );
  assert.equal(
    shouldShowLocalHumanCursorFlag({ focused: false, editable: true, finePointer: true }),
    false,
  );
});

test("inline comment chrome inside ProseMirror is not editor surface focus so the native caret stays visible", () => {
  assert.equal(
    localHumanEditorSurfaceFocus({
      activeIsEditor: false,
      activeInsideEditor: true,
      activeIsNestedChrome: true,
    }),
    false,
  );
  assert.equal(
    localHumanEditorSurfaceFocus({
      activeIsEditor: true,
      activeInsideEditor: true,
      activeIsNestedChrome: false,
    }),
    true,
  );
  assert.equal(
    localHumanEditorSurfaceFocus({
      activeIsEditor: false,
      activeInsideEditor: true,
      activeIsNestedChrome: false,
    }),
    true,
  );
  assert.equal(
    localHumanEditorSurfaceFocus({
      activeIsEditor: false,
      activeInsideEditor: false,
      activeIsNestedChrome: false,
    }),
    false,
  );
  assert.equal(
    shouldUseCustomLocalCaret({
      focused: localHumanEditorSurfaceFocus({
        activeIsEditor: false,
        activeInsideEditor: true,
        activeIsNestedChrome: true,
      }),
      editable: true,
      composing: false,
      finePointer: true,
    }),
    false,
  );
});

test("computeLocalHumanCursorLayout clips and clamps cursor inside horizontal table scrollports", () => {
  const layoutInTableClip = (caretLeft, overrides = {}) => computeLocalHumanCursorLayout({
    caretLeft,
    caretTop: 40,
    caretHeight: 22,
    containerWidth: 760,
    pillWidth: 88,
    lineHeight: 28,
    availableSpaceAbove: 100,
    horizontalClip: { left: 0, right: 760 },
    ...overrides,
  });

  assert.equal(layoutInTableClip(820).visible, false);
  assert.equal(layoutInTableClip(-12).visible, false);

  const nearClipRight = layoutInTableClip(720, { caretTop: 48, containerWidth: 900, pillWidth: 96, availableSpaceAbove: 80 });
  assert.equal(nearClipRight.visible, true);
  assert.equal(nearClipRight.placement, "above");
  assert.equal(nearClipRight.pillLeft, 760 - 96);
});

test("isValidCaretViewportRect rejects degenerate zero-height rects from display:none nodes", () => {
  assert.equal(isValidCaretViewportRect(null), false);
  assert.equal(isValidCaretViewportRect({ left: 0, top: 0, bottom: 0 }), false);
  assert.equal(isValidCaretViewportRect({ left: 440, top: 100, bottom: 100 }), false);
  assert.equal(isValidCaretViewportRect({ left: NaN, top: 100, bottom: 120 }), false);
  assert.equal(isValidCaretViewportRect({ left: 440, top: 100, bottom: 122 }), true);
});

test("measureEdgeFromRects anchors to the painted edge on single-line mixed-height and wrapped inline boxes", () => {
  // Single line with a taller label box and a shorter inline-flex status badge extending to the right.
  const singleLineEnd = measureEdgeFromRects([
    { left: 440, right: 562, top: 100, bottom: 124 },
    { left: 570, right: 654.5, top: 103, bottom: 120 },
  ], "end");
  assert.deepEqual(singleLineEnd, { left: 654.5, top: 100, bottom: 124 });

  // Multi-line wrapped inline element: "end" uses the last visual line's rightmost edge (not line 1's wider right edge).
  const wrappedEnd = measureEdgeFromRects([
    { left: 440, right: 920, top: 100, bottom: 124 },
    { left: 440, right: 560, top: 126, bottom: 150 },
    { left: 568, right: 632, top: 129, bottom: 146 },
  ], "end");
  assert.deepEqual(wrappedEnd, { left: 632, top: 126, bottom: 150 });

  // Multi-line "start" uses the first visual line's leftmost edge.
  const wrappedStart = measureEdgeFromRects([
    { left: 480, right: 920, top: 100, bottom: 124 },
    { left: 440, right: 632, top: 126, bottom: 150 },
  ], "start");
  assert.deepEqual(wrappedStart, { left: 480, top: 100, bottom: 124 });

  // Zero-sized rects are ignored.
  assert.equal(measureEdgeFromRects([{ left: 0, right: 0, top: 0, bottom: 0 }], "end"), null);
});

test("shouldIgnoreLocalCursorMutation ignores only the controller's own surface attributes", () => {
  const surface = {};
  const child = {};
  assert.equal(shouldIgnoreLocalCursorMutation({ type: "attributes", target: surface, attributeName: "data-local-human-caret" }, surface), true);
  assert.equal(shouldIgnoreLocalCursorMutation({ type: "attributes", target: surface, attributeName: "data-local-human-selection" }, surface), true);
  assert.equal(shouldIgnoreLocalCursorMutation({ type: "attributes", target: surface, attributeName: "style" }, surface), true);
  assert.equal(shouldIgnoreLocalCursorMutation({ type: "attributes", target: surface, attributeName: "data-live-block-focused" }, surface), false);
  assert.equal(shouldIgnoreLocalCursorMutation({ type: "attributes", target: child, attributeName: "style" }, surface), false);
  assert.equal(shouldIgnoreLocalCursorMutation({ type: "childList", target: surface, attributeName: null }, surface), false);
  assert.equal(shouldIgnoreLocalCursorMutation({ type: "characterData", target: child, attributeName: null }, surface), false);
});
