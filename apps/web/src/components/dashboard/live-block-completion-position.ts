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

const HORIZONTAL_SPACE_CHAR_RE = /^[\t\p{Zs}]$/u;
const WHITESPACE_CHAR_RE = /^\s$/u;
const OPENER_CHAR_RE = /^[\s([{"'“‘（【《「『]$/u;
const MENTION_OPENER_CHAR_RE =
  /^[\s([{"'“”‘’（）【】《》「」『』、，。；：！？\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]$/u;
const LAUNCH_OPTION_KEYS = new Set(["machine", "model", "effort", "repo", "pwd", "harness", "fast"]);

function isTriggerBoundary(text: string, index: number): boolean {
  return index === 0 || OPENER_CHAR_RE.test(text[index - 1]!);
}

function isMentionTriggerBoundary(text: string, index: number): boolean {
  return index === 0 || MENTION_OPENER_CHAR_RE.test(text[index - 1]!);
}

function isLaunchOptionKey(token: string): boolean {
  return LAUNCH_OPTION_KEYS.has(token) || (token.startsWith("param.") && token.length > "param.".length);
}

function findWikiTriggerStart(lineBefore: string): number {
  let pos = lineBefore.lastIndexOf("]") + 1;
  while (pos < lineBefore.length) {
    const idx = lineBefore.indexOf("[[", pos);
    if (idx === -1) return -1;
    if (isTriggerBoundary(lineBefore, idx)) return idx;
    pos = idx + 1;
  }
  return -1;
}

function findTokenTriggerStart(lineBefore: string): number {
  let wordStart = lineBefore.length;
  while (wordStart > 0 && !WHITESPACE_CHAR_RE.test(lineBefore[wordStart - 1]!)) {
    wordStart -= 1;
  }
  for (let i = lineBefore.length - 1; i >= wordStart; i -= 1) {
    const ch = lineBefore[i]!;
    if ((ch === "@" || ch === "＠") && isMentionTriggerBoundary(lineBefore, i)) {
      return i;
    }
  }
  for (let i = wordStart; i < lineBefore.length; i += 1) {
    const ch = lineBefore[i]!;
    if ((ch === "#" || ch === "/") && isTriggerBoundary(lineBefore, i)) {
      return i;
    }
  }
  return -1;
}

/**
 * Single-pass O(n) scanner for an `@`/`＠` mention followed by horizontal
 * spaces and launch options (including quoted values like `machine:"My Mac"`).
 * Avoids regex backtracking on repeated whitespace or unclosed triggers.
 */
function findLaunchOptionMentionStart(lineBefore: string): number {
  const len = lineBefore.length;
  let activeMentionStart = -1;
  let i = 0;

  while (i < len) {
    const ch = lineBefore[i]!;
    if (WHITESPACE_CHAR_RE.test(ch)) {
      if (!HORIZONTAL_SPACE_CHAR_RE.test(ch)) {
        activeMentionStart = -1;
      }
      i += 1;
      continue;
    }

    if (
      (ch === "@" || ch === "＠")
      && isTriggerBoundary(lineBefore, i)
      && i + 1 < len
      && !WHITESPACE_CHAR_RE.test(lineBefore[i + 1]!)
    ) {
      activeMentionStart = i;
      i += 2;
      while (i < len && !WHITESPACE_CHAR_RE.test(lineBefore[i]!)) {
        i += 1;
      }
      continue;
    }

    if (activeMentionStart === -1) {
      i += 1;
      continue;
    }

    const tokenStart = i;
    let colon = -1;
    while (i < len && !WHITESPACE_CHAR_RE.test(lineBefore[i]!)) {
      if (colon === -1 && lineBefore[i] === ":") {
        colon = i;
        break;
      }
      i += 1;
    }
    if (
      colon > tokenStart
      && colon + 1 < len
      && lineBefore[colon + 1] === '"'
      && isLaunchOptionKey(lineBefore.slice(tokenStart, colon))
    ) {
      i = colon + 2;
      while (i < len) {
        if (lineBefore[i] === '"') {
          if (i + 1 < len && lineBefore[i + 1] === '"') {
            i += 2;
            continue;
          }
          i += 1;
          break;
        }
        i += 1;
      }
      continue;
    }
    while (i < len && !WHITESPACE_CHAR_RE.test(lineBefore[i]!)) {
      i += 1;
    }
  }

  return activeMentionStart;
}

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

  let triggerOffsetInLine = findWikiTriggerStart(lineBefore);
  if (triggerOffsetInLine < 0) triggerOffsetInLine = findTokenTriggerStart(lineBefore);
  if (triggerOffsetInLine < 0) triggerOffsetInLine = findLaunchOptionMentionStart(lineBefore);
  if (triggerOffsetInLine < 0) return clamped;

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
  const vv = window.visualViewport;
  vv?.addEventListener("resize", onReposition);
  vv?.addEventListener("scroll", onReposition);
  return () => {
    window.removeEventListener("scroll", onReposition, true);
    window.removeEventListener("resize", onReposition);
    vv?.removeEventListener("resize", onReposition);
    vv?.removeEventListener("scroll", onReposition);
  };
}
