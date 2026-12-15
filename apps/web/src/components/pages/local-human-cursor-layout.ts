import {
  localCursorLayout,
  localCursorShouldShow,
  localCursorUseCustomCaret,
  type LocalCursorPlacement,
} from "@xmatrix/core-mbt";

/**
 * Pure geometry and placement engine for the local human editing cursor so
 * human editing renders the exact same pure solid-color collaborative cursor
 * (`2.5px` vertical bar + `24px` concentric avatar pill) as AI Agents without
 * mutating ProseMirror's DOM.
 *
 * Delegated to the Z3-proved MoonBit core (`packages/core-mbt/mbt/table_scroll_and_cursor.mbt`)
 * with horizontal scrollport clipping so carets inside `.message-table-scroll`
 * tables or `<pre>` code blocks track horizontal scrolling and hide cleanly
 * whenever scrolled out of the horizontal viewport.
 */

export const LOCAL_CURSOR_DEFAULT_PILL_WIDTH_PX = 88;

export type LocalHumanCursorPillPlacement = LocalCursorPlacement;

export interface LocalHumanCursorHorizontalClip {
  /** Left edge of the active horizontal scrollport relative to the overlay host (CSS px). */
  readonly left: number;
  /** Right edge of the active horizontal scrollport relative to the overlay host (CSS px). */
  readonly right: number;
}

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
  /** Used line height of the text at the insertion point, in CSS pixels. */
  readonly lineHeight: number;
  /** Visible vertical clearance above `caretTop` before hitting the scroll/viewport top edge (CSS px). */
  readonly availableSpaceAbove: number;
  /** Optional visible horizontal viewport bounds of an enclosing scroller (e.g. `.message-table-scroll`). */
  readonly horizontalClip?: LocalHumanCursorHorizontalClip | null;
}

export interface LocalHumanCursorLayout {
  readonly visible: boolean;
  readonly barLeft: number;
  readonly barTop: number;
  readonly barHeight: number;
  readonly pillLeft: number;
  readonly pillTop: number;
  readonly placement: LocalHumanCursorPillPlacement;
}

export function computeLocalHumanCursorLayout(
  input: LocalHumanCursorGeometryInput,
): LocalHumanCursorLayout {
  return localCursorLayout(input);
}

/**
 * Whether the unified local human cursor overlay should render at all.
 */
export function shouldShowLocalHumanCursor(params: {
  readonly focused: boolean;
  readonly editable: boolean;
}): boolean {
  return localCursorShouldShow(params.focused, params.editable);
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
  return localCursorUseCustomCaret(
    params.focused,
    params.editable,
    params.composing,
    params.finePointer,
  );
}

/**
 * Whether the local human author's own floating avatar/status flag should render.
 * Hidden on coarse touch pointers where the OS keyboard and native caret already
 * anchor typing and a floating pill above the caret crowds narrow phone lines.
 */
export function shouldShowLocalHumanCursorFlag(params: {
  readonly focused: boolean;
  readonly editable: boolean;
  readonly finePointer: boolean;
}): boolean {
  return shouldShowLocalHumanCursor({ focused: params.focused, editable: params.editable }) && params.finePointer;
}

/**
 * Pure focus classification for ProseMirror surfaces that host nested UI
 * (inline selection-comment widgets). Nested form controls own the browser caret;
 * treating them as editor focus would keep `caret-color: transparent` on the
 * editor root (inherited by the textarea) and park the custom 2.5px bar on the
 * document selection instead.
 */
export function localHumanEditorSurfaceFocus(params: {
  readonly activeIsEditor: boolean;
  readonly activeInsideEditor: boolean;
  readonly activeIsNestedChrome: boolean;
}): boolean {
  if (params.activeIsEditor) return true;
  if (!params.activeInsideEditor) return false;
  return !params.activeIsNestedChrome;
}

import { isNodeInsideForeignEditorUi } from "@/components/document/editor-foreign-ui";

function isNestedOwnCaretControl(editorDom: HTMLElement, active: Element): boolean {
  const tag = active.tagName;
  if (tag === "TEXTAREA" || tag === "INPUT" || tag === "SELECT") return true;
  if (typeof HTMLElement !== "undefined" && active instanceof HTMLElement && active.isContentEditable) return true;
  return isNodeInsideForeignEditorUi(editorDom, active);
}

/**
 * True when keyboard focus is on the ProseMirror surface itself (not a nested
 * comment/composer/embed/program control living inside a decoration widget).
 */
export function isLocalHumanEditorSurfaceFocus(
  editorDom: HTMLElement,
  active: Element | null,
): boolean {
  if (!active) return false;
  return localHumanEditorSurfaceFocus({
    activeIsEditor: active === editorDom,
    activeInsideEditor: editorDom.contains(active),
    activeIsNestedChrome: active !== editorDom && isNestedOwnCaretControl(editorDom, active),
  });
}
