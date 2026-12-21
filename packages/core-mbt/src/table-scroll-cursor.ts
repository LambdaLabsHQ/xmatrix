import {
  local_cursor_layout_x2,
  local_cursor_should_show,
  local_cursor_use_custom_caret,
  table_can_scroll_horizontally_x10,
  table_cell_is_short_codes,
  table_clamp_scroll_left_x10,
  table_reveal_caret_scroll_x10,
  table_scroll_wrapper_tabindex,
} from "#mbt";
import { nat, toUtf16Codes } from "./primitives.js";

// --- 31. Wide-table horizontal scrollport, short-cell width & local cursor clip/layout ---

const LOCAL_CURSOR_PLACEMENTS = ["hidden", "above", "below"] as const;
export type LocalCursorPlacement = (typeof LOCAL_CURSOR_PLACEMENTS)[number];

const pxToX10 = (value: number): number =>
  Number.isFinite(value) ? Math.max(0, Math.min(100_000_000, Math.round(value * 10))) : 0;

const signedPxToX10 = (value: number): number =>
  Number.isFinite(value) ? Math.max(-100_000_000, Math.min(100_000_000, Math.round(value * 10))) : 0;

export const tableClampScrollLeft = (desired: number, scrollWidth: number, clientWidth: number): number =>
  table_clamp_scroll_left_x10(signedPxToX10(desired), pxToX10(scrollWidth), pxToX10(clientWidth)) / 10;

export const tableCanScrollHorizontally = (
  scrollWidth: number,
  clientWidth: number,
  tolerancePx = 1,
): boolean =>
  table_can_scroll_horizontally_x10(pxToX10(scrollWidth), pxToX10(clientWidth), pxToX10(tolerancePx));

export const tableRevealCaretScroll = (input: {
  readonly scrollLeft: number;
  readonly clientWidth: number;
  readonly scrollWidth: number;
  readonly caretLeft: number;
  readonly caretRight: number;
  readonly marginPx?: number;
}): number => {
  const left = signedPxToX10(input.caretLeft);
  const right = Math.max(left, signedPxToX10(input.caretRight));
  return table_reveal_caret_scroll_x10(
    signedPxToX10(input.scrollLeft),
    pxToX10(input.clientWidth),
    pxToX10(input.scrollWidth),
    left,
    right,
    pxToX10(input.marginPx ?? 24),
  ) / 10;
};

export const tableScrollWrapperTabIndex = (editable: boolean): number | undefined => {
  const tabIndex = table_scroll_wrapper_tabindex(editable);
  return tabIndex >= 0 ? tabIndex : undefined;
};

export const tableCellIsShort = (text: string, maxWidth = 14): boolean =>
  table_cell_is_short_codes(toUtf16Codes(text), nat(maxWidth));

export const localCursorShouldShow = (focused: boolean, editable: boolean): boolean =>
  local_cursor_should_show(focused, editable);

export const localCursorUseCustomCaret = (
  focused: boolean,
  editable: boolean,
  composing: boolean,
  finePointer: boolean,
): boolean => local_cursor_use_custom_caret(focused, editable, composing, finePointer);

export function localCursorLayout(input: {
  readonly caretLeft: number;
  readonly caretTop: number;
  readonly caretHeight: number;
  readonly containerWidth: number;
  readonly pillWidth: number;
  readonly lineHeight: number;
  readonly availableSpaceAbove: number;
  readonly horizontalClip?: { readonly left: number; readonly right: number } | null;
}): {
  readonly visible: boolean;
  readonly barLeft: number;
  readonly barTop: number;
  readonly barHeight: number;
  readonly pillLeft: number;
  readonly pillTop: number;
  readonly placement: LocalCursorPlacement;
} {
  const safeLeft = Number.isFinite(input.caretLeft) ? input.caretLeft : 0;
  const safeTop = Number.isFinite(input.caretTop) ? input.caretTop : 0;
  const safeHeight = Number.isFinite(input.caretHeight) ? Math.round(input.caretHeight * 2) : 32;
  const safeContainerW = Number.isFinite(input.containerWidth) ? Math.max(0, Math.round(input.containerWidth * 2)) : 0;
  const safePillW = Number.isFinite(input.pillWidth) && input.pillWidth > 0 ? Math.round(input.pillWidth * 2) : 0;
  const safeAbove = Number.isFinite(input.availableSpaceAbove) ? Math.round(input.availableSpaceAbove * 2) : 54;
  const clip = input.horizontalClip;
  const hasClip = Boolean(clip && Number.isFinite(clip.left) && Number.isFinite(clip.right) && clip.right > clip.left);
  const raw = local_cursor_layout_x2(
    Math.round(safeLeft * 4),
    Math.round(safeTop * 2),
    safeHeight,
    safeContainerW,
    safePillW,
    Number.isFinite(input.lineHeight) ? Math.max(0, Math.round(input.lineHeight * 2)) : Math.max(0, safeHeight),
    safeAbove,
    hasClip,
    hasClip ? Math.round(clip!.left * 2) : 0,
    hasClip ? Math.round(clip!.right * 2) : 0,
  ) as {
    visible: boolean;
    bar_left_x2: number;
    bar_top_x2: number;
    bar_height_x2: number;
    pill_left_x2: number;
    pill_top_x2: number;
    placement: number;
  };
  return {
    visible: raw.visible,
    barLeft: raw.bar_left_x2 / 2,
    barTop: raw.bar_top_x2 / 2,
    barHeight: raw.bar_height_x2 / 2,
    pillLeft: raw.pill_left_x2 / 2,
    pillTop: raw.pill_top_x2 / 2,
    placement: LOCAL_CURSOR_PLACEMENTS[raw.placement] ?? "hidden",
  };
}
