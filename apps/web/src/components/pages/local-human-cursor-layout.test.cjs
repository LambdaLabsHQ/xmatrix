const assert = require("node:assert/strict");
const { test } = require("node:test");
require("../dashboard/typescript-require.cjs").installTypeScriptRequire();

const {
  computeLocalHumanCursorLayout,
  localHumanEditorSurfaceFocus,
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
