import type { CSSProperties } from "react";
import type { Node as DocNode } from "prosemirror-model";
import type { EditorView } from "prosemirror-view";

export interface CaretRect {
  readonly left: number;
  readonly top: number;
  readonly bottom: number;
}

export interface CaretPopoverPosition {
  readonly left: number;
  readonly top?: number;
  readonly bottom?: number;
  readonly maxWidth: number;
  readonly maxHeight: number;
  readonly placement: "below" | "above";
}

export interface CaretPopoverOptions {
  readonly preferredWidth?: number;
  readonly minSpaceBelow?: number;
  readonly maxHeight?: number;
  readonly margin?: number;
  readonly gap?: number;
}

const DEFAULT_PREFERRED_WIDTH = 352;
const DEFAULT_MIN_SPACE_BELOW = 240;
const DEFAULT_MAX_HEIGHT = 360;
const DEFAULT_MARGIN = 12;
const DEFAULT_GAP = 6;

const WIKI_TRIGGER_RE = /(?:^|[\s([{"'“‘（【《「『])(\[\[[^\]\n]*)$/u;
const TOKEN_TRIGGER_RE = /(?:^|[\s([{"'“‘（【《「『])([@＠#/][^\s\n]*)$/u;
const LAUNCH_OPTION_MENTION_RE = /(?:^|[\s([{"'“‘（【《「『])([@＠][^\s\n]+(?:[\t\p{Zs}]+(?:(?:machine|model|effort|repo|pwd|harness|fast|param\.[^\s:]+):(?:"(?:[^"]|"")*"?|[^\s\n]*)|[^\s\n]*))*)[\t\p{Zs}]*$/u;

/**
 * Finds the ProseMirror document position of the active completion trigger
 * (`@`, `＠`, `/`, `#`, or `[[`) on the caret's current line so the completion
 * popover anchors directly to the trigger character instead of the whole block.
 */
export function findActiveCompletionAnchorPos(doc: DocNode, selectionFrom: number): number {
  const clamped = Math.max(0, Math.min(selectionFrom, doc.content.size));
  const $pos = doc.resolve(clamped);
  if (!$pos.parent.isTextblock) return clamped;
  const blockStart = $pos.start();
  const textBefore = $pos.parent.textBetween(0, $pos.parentOffset, "\n", "\uFFFC");
  const lastNewline = textBefore.lastIndexOf("\n");
  const lineStartOffset = lastNewline >= 0 ? lastNewline + 1 : 0;
  const lineBefore = textBefore.slice(lineStartOffset);

  const match =
    WIKI_TRIGGER_RE.exec(lineBefore)
    ?? TOKEN_TRIGGER_RE.exec(lineBefore)
    ?? LAUNCH_OPTION_MENTION_RE.exec(lineBefore);
  if (!match || !match[1]) return clamped;

  const triggerOffsetInLine = lineBefore.length - match[1].length;
  const targetOffsetInParent = lineStartOffset + triggerOffsetInLine;
  return Math.max(blockStart, Math.min(blockStart + targetOffsetInParent, doc.content.size));
}

/**
 * Reads the viewport coordinates of the active completion trigger (or caret)
 * inside a ProseMirror `EditorView`, falling back to `fallbackHost` only if
 * `coordsAtPos` is unavailable.
 */
export function readCaretViewportRect(
  view: EditorView | null,
  fallbackHost?: HTMLElement | null,
): CaretRect | null {
  if (view && !view.isDestroyed) {
    try {
      const anchorPos = findActiveCompletionAnchorPos(view.state.doc, view.state.selection.from);
      const coords = view.coordsAtPos(anchorPos);
      if (
        Number.isFinite(coords.left) &&
        Number.isFinite(coords.top) &&
        Number.isFinite(coords.bottom) &&
        (coords.bottom > coords.top || coords.left > 0 || coords.top > 0)
      ) {
        return { left: coords.left, top: coords.top, bottom: coords.bottom };
      }
    } catch {
      // Fall through to host bounds if layout is mid-transition.
    }
  }
  if (fallbackHost) {
    const rect = fallbackHost.getBoundingClientRect();
    if (rect.width > 0 || rect.height > 0) {
      return { left: rect.left, top: rect.top, bottom: rect.bottom };
    }
  }
  return null;
}

/**
 * Computes fixed viewport coordinates for a caret-anchored completion popover:
 * - Hugs the `@` trigger horizontally while clamping cleanly inside the viewport;
 * - Places right beneath the caret line by default and flips above the caret line
 *   when bottom viewport space is tight and there is more room above.
 */
export function computeCaretPopoverPosition(
  caret: CaretRect,
  viewport: { readonly width: number; readonly height: number },
  options: CaretPopoverOptions = {},
): CaretPopoverPosition {
  const margin = options.margin ?? DEFAULT_MARGIN;
  const gap = options.gap ?? DEFAULT_GAP;
  const preferredWidth = options.preferredWidth ?? DEFAULT_PREFERRED_WIDTH;
  const minSpaceBelow = options.minSpaceBelow ?? DEFAULT_MIN_SPACE_BELOW;
  const heightCap = options.maxHeight ?? DEFAULT_MAX_HEIGHT;

  const availableWidth = Math.max(160, viewport.width - margin * 2);
  const maxWidth = Math.min(preferredWidth, availableWidth);
  const left = Math.max(margin, Math.min(caret.left, viewport.width - maxWidth - margin));

  const spaceBelow = viewport.height - caret.bottom - gap - margin;
  const spaceAbove = caret.top - gap - margin;
  const placement: "below" | "above" = spaceBelow < minSpaceBelow && spaceAbove > spaceBelow
    ? "above"
    : "below";

  if (placement === "above") {
    const bottom = Math.max(margin, viewport.height - caret.top + gap);
    const maxHeight = Math.max(120, Math.min(heightCap, viewport.height - bottom - margin));
    return { left, bottom, maxWidth, maxHeight, placement };
  }

  const top = Math.max(margin, caret.bottom + gap);
  const maxHeight = Math.max(120, Math.min(heightCap, viewport.height - top - margin));
  return { left, top, maxWidth, maxHeight, placement };
}

export function buildCaretPopoverStyle(pos: CaretPopoverPosition): CSSProperties {
  return {
    position: "fixed",
    left: pos.left,
    ...(pos.top !== undefined ? { top: pos.top } : { bottom: pos.bottom }),
    width: pos.maxWidth,
    ["--app-composer-panel-max-height" as string]: `${pos.maxHeight}px`,
  };
}

export function subscribeViewportReposition(onReposition: () => void): () => void {
  window.addEventListener("scroll", onReposition, true);
  window.addEventListener("resize", onReposition);
  return () => {
    window.removeEventListener("scroll", onReposition, true);
    window.removeEventListener("resize", onReposition);
  };
}
