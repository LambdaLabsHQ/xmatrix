/**
 * Pure geometry and placement engine for the local human editing cursor so
 * human editing renders the exact same pure solid-color collaborative cursor
 * (`2.5px` vertical bar + `24px` concentric avatar pill) as AI Agents without
 * mutating ProseMirror's DOM or obscuring adjacent text.
 */

export const LOCAL_CURSOR_BAR_WIDTH_PX = 2.5;
export const LOCAL_CURSOR_PILL_HEIGHT_PX = 24;
export const LOCAL_CURSOR_INLINE_GAP_PX = 4;
export const LOCAL_CURSOR_ABOVE_GAP_PX = 3;
export const LOCAL_CURSOR_MIN_BAR_HEIGHT_PX = 16;
export const LOCAL_CURSOR_DEFAULT_PILL_WIDTH_PX = 88;
const INLINE_RIGHT_TOLERANCE_PX = 0;

export type LocalHumanCursorPillPlacement = "inline" | "above" | "below";

export interface LocalHumanCursorGeometryInput {
  /** Caret left offset relative to the positioned overlay host (CSS px). */
  readonly caretLeft: number;
  /** Caret top offset relative to the positioned overlay host (CSS px). */
  readonly caretTop: number;
  /** Caret line box height (CSS px). */
  readonly caretHeight: number;
  /** Width of the positioned overlay host (CSS px). */
  readonly containerWidth: number;
  /** Measured width of the solid avatar pill (CSS px; falls back to default if <= 0). */
  readonly pillWidth: number;
  /** True when characters exist to the right of the caret on the same visual line. */
  readonly hasContentAfterCaretOnLine: boolean;
  /** True when an empty-editor placeholder sits immediately to the right of the caret. */
  readonly hasPlaceholder: boolean;
  /** Visible vertical clearance above `caretTop` before hitting the scroll/viewport top edge (CSS px). */
  readonly availableSpaceAbove: number;
}

export interface LocalHumanCursorLayout {
  readonly barLeft: number;
  readonly barTop: number;
  readonly barHeight: number;
  readonly pillLeft: number;
  readonly pillTop: number;
  readonly placement: LocalHumanCursorPillPlacement;
}

function roundHalfPx(value: number): number {
  return Math.round(value * 2) / 2;
}

function clamp(value: number, min: number, max: number): number {
  if (max < min) return min;
  return Math.min(Math.max(value, min), max);
}

/**
 * Computes exact coordinates for the `2.5px` solid caret bar and `24px` solid avatar pill:
 * - Prefers `"inline"` (immediately right of the caret bar, vertically centered — 1:1 with
 *   AI's `PageCollaborativeCursor`) when the caret sits at the visual end of a line with no
 *   placeholder underneath and enough horizontal room.
 * - Lifts cleanly `"above"` the caret bar (1:1 with `yCursorPlugin` peer cursors) whenever
 *   editing mid-line, hovering over a placeholder, or near the right edge, clamping X inside
 *   the editor width.
 * - Flips `"below"` only when `"above"` would clip past the top edge of the scroll viewport.
 */
export function computeLocalHumanCursorLayout(
  input: LocalHumanCursorGeometryInput,
): LocalHumanCursorLayout {
  const barHeight = Math.max(
    LOCAL_CURSOR_MIN_BAR_HEIGHT_PX,
    Number.isFinite(input.caretHeight) ? roundHalfPx(input.caretHeight) : LOCAL_CURSOR_MIN_BAR_HEIGHT_PX,
  );
  const safeCaretLeft = Number.isFinite(input.caretLeft) ? input.caretLeft : 0;
  const safeCaretTop = Number.isFinite(input.caretTop) ? input.caretTop : 0;
  const barLeft = Math.max(0, roundHalfPx(safeCaretLeft - LOCAL_CURSOR_BAR_WIDTH_PX / 2));
  const barTop = roundHalfPx(safeCaretTop);

  const containerWidth = Number.isFinite(input.containerWidth) ? Math.max(0, input.containerWidth) : 0;
  const pillWidth = Number.isFinite(input.pillWidth) && input.pillWidth > 0
    ? input.pillWidth
    : LOCAL_CURSOR_DEFAULT_PILL_WIDTH_PX;
  const inlineLeft = roundHalfPx(barLeft + LOCAL_CURSOR_BAR_WIDTH_PX + LOCAL_CURSOR_INLINE_GAP_PX);
  const fitsInline = containerWidth <= 0 || inlineLeft + pillWidth <= containerWidth + INLINE_RIGHT_TOLERANCE_PX;

  if (!input.hasContentAfterCaretOnLine && !input.hasPlaceholder && fitsInline) {
    const inlineTop = roundHalfPx(barTop + (barHeight - LOCAL_CURSOR_PILL_HEIGHT_PX) / 2);
    return {
      barLeft,
      barTop,
      barHeight,
      pillLeft: inlineLeft,
      pillTop: inlineTop,
      placement: "inline",
    };
  }

  const maxFloatingLeft = containerWidth > 0 ? Math.max(0, containerWidth - pillWidth) : Math.max(0, barLeft - 1);
  const floatingLeft = roundHalfPx(clamp(barLeft - 1, 0, maxFloatingLeft));
  const neededAbove = LOCAL_CURSOR_PILL_HEIGHT_PX + LOCAL_CURSOR_ABOVE_GAP_PX;
  const availableAbove = Number.isFinite(input.availableSpaceAbove) ? input.availableSpaceAbove : neededAbove;

  if (availableAbove >= neededAbove) {
    return {
      barLeft,
      barTop,
      barHeight,
      pillLeft: floatingLeft,
      pillTop: roundHalfPx(barTop - neededAbove),
      placement: "above",
    };
  }

  return {
    barLeft,
    barTop,
    barHeight,
    pillLeft: floatingLeft,
    pillTop: roundHalfPx(barTop + barHeight + LOCAL_CURSOR_ABOVE_GAP_PX),
    placement: "below",
  };
}

/**
 * Whether the unified local human cursor overlay should render at all.
 */
export function shouldShowLocalHumanCursor(params: {
  readonly focused: boolean;
  readonly editable: boolean;
}): boolean {
  return params.focused && params.editable;
}

/**
 * Whether the browser's 1px native caret should be hidden in favor of our `2.5px`
 * solid-color bar. Keeps the native caret during IME composition (so pre-edit underlines
 * and candidate windows track natively) and on coarse touch pointers (so OS drag handles
 * remain native).
 */
export function shouldUseCustomLocalCaret(params: {
  readonly focused: boolean;
  readonly editable: boolean;
  readonly composing: boolean;
  readonly finePointer: boolean;
}): boolean {
  return params.focused && params.editable && !params.composing && params.finePointer;
}
