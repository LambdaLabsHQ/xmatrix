const assert = require("node:assert/strict");
const { test } = require("node:test");
require("../dashboard/typescript-require.cjs").installTypeScriptRequire();

const {
  computeLocalHumanCursorLayout,
  LOCAL_CURSOR_ABOVE_GAP_PX,
  LOCAL_CURSOR_BAR_WIDTH_PX,
  LOCAL_CURSOR_INLINE_GAP_PX,
  LOCAL_CURSOR_MIN_BAR_HEIGHT_PX,
  LOCAL_CURSOR_PILL_HEIGHT_PX,
  shouldShowLocalHumanCursor,
  shouldUseCustomLocalCaret,
} = require("./local-human-cursor-layout.ts");

test("computeLocalHumanCursorLayout places the solid 24px pill inline beside the 2.5px bar at line end", () => {
  const layout = computeLocalHumanCursorLayout({
    caretLeft: 180,
    caretTop: 32,
    caretHeight: 22,
    containerWidth: 680,
    pillWidth: 86,
    hasContentAfterCaretOnLine: false,
    hasPlaceholder: false,
    availableSpaceAbove: 120,
  });

  assert.equal(layout.placement, "inline");
  assert.equal(layout.barHeight, 22);
  // Centered around caretLeft (`180 - 1.25 = 178.75` rounded to half-px `179`)
  assert.equal(layout.barLeft, 179);
  assert.equal(layout.barTop, 32);
  assert.equal(layout.pillLeft, layout.barLeft + LOCAL_CURSOR_BAR_WIDTH_PX + LOCAL_CURSOR_INLINE_GAP_PX);
  // Vertically centered against the 22px caret bar: `32 + (22 - 24) / 2 = 31`
  assert.equal(layout.pillTop, 31);
});

test("computeLocalHumanCursorLayout lifts the pill above the caret during mid-line edits so adjacent text is never covered", () => {
  const layout = computeLocalHumanCursorLayout({
    caretLeft: 140,
    caretTop: 64,
    caretHeight: 22,
    containerWidth: 680,
    pillWidth: 90,
    hasContentAfterCaretOnLine: true,
    hasPlaceholder: false,
    availableSpaceAbove: 100,
  });

  assert.equal(layout.placement, "above");
  assert.equal(layout.pillTop, 64 - LOCAL_CURSOR_PILL_HEIGHT_PX - LOCAL_CURSOR_ABOVE_GAP_PX);
  assert.equal(layout.pillLeft, layout.barLeft - 1);
});

test("computeLocalHumanCursorLayout lifts above when empty-editor placeholder is visible or right edge is tight", () => {
  const placeholderLayout = computeLocalHumanCursorLayout({
    caretLeft: 0,
    caretTop: 2,
    caretHeight: 22,
    containerWidth: 680,
    pillWidth: 90,
    hasContentAfterCaretOnLine: false,
    hasPlaceholder: true,
    availableSpaceAbove: 60,
  });
  assert.equal(placeholderLayout.placement, "above");
  assert.equal(placeholderLayout.barLeft, 0);
  assert.equal(placeholderLayout.pillLeft, 0);

  const rightEdgeLayout = computeLocalHumanCursorLayout({
    caretLeft: 620,
    caretTop: 48,
    caretHeight: 22,
    containerWidth: 680,
    pillWidth: 96,
    hasContentAfterCaretOnLine: false,
    hasPlaceholder: false,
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
    hasContentAfterCaretOnLine: true,
    hasPlaceholder: false,
    availableSpaceAbove: 8,
  });

  assert.equal(layout.placement, "below");
  assert.equal(layout.barHeight, LOCAL_CURSOR_MIN_BAR_HEIGHT_PX);
  assert.equal(layout.pillTop, 4 + LOCAL_CURSOR_MIN_BAR_HEIGHT_PX + LOCAL_CURSOR_ABOVE_GAP_PX);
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
});
