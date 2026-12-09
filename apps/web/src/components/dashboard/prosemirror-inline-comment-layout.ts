"use client";

import type { Node as DocNode, ResolvedPos } from "prosemirror-model";
import type { EditorView } from "prosemirror-view";
import { commentVisualLineSlotPos } from "@xmatrix/core-mbt";
import {
  compareVisualLineBoxes,
  computeInlineCommentAlignment,
  DEFAULT_INLINE_COMMENT_ALIGNMENT,
  escapeAttributeValue,
  measureAnchorLastVisualLine,
  measureElementContentBox,
  type InlineCommentAnchorAlignment,
  type VisualBox,
} from "./inline-comment-anchor-layout";

export interface ProseMirrorCommentMeasurementTarget {
  readonly id: string;
  readonly element: HTMLDivElement;
  readonly resolveRange: (view: EditorView) => { readonly from: number; readonly to: number } | null;
}

export interface MeasuredProseMirrorCommentLayout {
  readonly linePos: ReadonlyMap<string, number>;
  readonly alignments: ReadonlyMap<string, InlineCommentAnchorAlignment>;
}

/**
 * Resolves the owning textblock at the END of `[from, to)` so multi-block
 * highlights anchor their comment card cleanly beneath the final highlighted
 * block rather than splitting between the first and second blocks.
 */
export function resolveEndTextblockForRange(
  doc: DocNode,
  from: number,
  to: number,
): ResolvedPos | null {
  const clampedFrom = Math.max(0, Math.min(from, doc.content.size));
  const clampedTo = Math.max(clampedFrom, Math.min(to, doc.content.size));
  if (clampedFrom >= clampedTo) return null;
  const startProbe = Math.max(clampedFrom, clampedTo - 1);
  const direct = doc.resolve(startProbe);
  if (direct.parent.isTextblock) return direct;
  for (let pos = startProbe - 1; pos >= clampedFrom; pos -= 1) {
    const candidate = doc.resolve(pos);
    if (candidate.parent.isTextblock) return candidate;
  }
  return null;
}

/**
 * Only normal paragraphs split mid-block at a visual line wrap inside
 * ProseMirror; headings and code blocks stay intact with the comment mounted
 * cleanly beneath the block.
 */
export function canSplitProseMirrorTextblock(nodeTypeName: string): boolean {
  return nodeTypeName === "paragraph";
}

function safeCoordsBoxAtPos(view: EditorView, pos: number, side: -1 | 1 = 1): VisualBox | null {
  try {
    const coords = view.coordsAtPos(pos, side);
    if (coords.bottom <= coords.top) {
      return { left: coords.left, right: coords.right, top: coords.top, bottom: coords.top + 1 };
    }
    return { left: coords.left, right: coords.right, top: coords.top, bottom: coords.bottom };
  } catch {
    return null;
  }
}

/**
 * Finds the exact ProseMirror position inside a paragraph where the visual
 * line containing `anchorLineBox` ends, using the Z3-proved visual-line band
 * comparator and keeping wrapping whitespace / `hard_break` attached to the
 * upper line.
 */
export function findProseMirrorVisualLineEndPos(
  view: EditorView,
  anchorEndPos: number,
  textblockEndPos: number,
  anchorLineBox: VisualBox,
): number {
  if (anchorEndPos >= textblockEndPos) return textblockEndPos;
  const endBox = safeCoordsBoxAtPos(view, textblockEndPos, -1);
  if (!endBox || compareVisualLineBoxes(anchorLineBox, endBox) <= 0) {
    return textblockEndPos;
  }

  let lo = anchorEndPos;
  let hi = textblockEndPos;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    const box = safeCoordsBoxAtPos(view, mid, 1);
    if (box && compareVisualLineBoxes(anchorLineBox, box) > 0) {
      hi = mid;
    } else {
      lo = mid + 1;
    }
  }

  // Keep wrapping spaces/tabs or a boundary `hard_break` attached to the upper
  // line so the continuation text below the card never opens with a blank gap.
  const doc = view.state.doc;
  while (lo < textblockEndPos) {
    const nextNode = doc.nodeAt(lo);
    if (nextNode?.type.name === "hard_break") {
      lo += nextNode.nodeSize;
      continue;
    }
    if (nextNode?.isText && nextNode.text) {
      const ch = nextNode.text[0] ?? "";
      if (/[ \t\r\n]/u.test(ch)) {
        const box = safeCoordsBoxAtPos(view, lo, 1);
        if (!box || compareVisualLineBoxes(anchorLineBox, box) <= 0) {
          lo += 1;
          continue;
        }
      }
    }
    break;
  }

  return lo;
}

/**
 * Shared IME-safe measurement pass for both Channel `LiveBlockEditor` and
 * `PageEditor` inline comments:
 * - Skips DOM mutation during active IME composition (`view.composing`).
 * - Measures the full multi-span last visual line of each highlight.
 * - Computes visual-line split position BEFORE choosing the post-update CSS
 *   containing block (`blockEl` when split inline vs `blockEl.parentElement`
 *   when mounted after the block) so `cardLeft` and `pointerLeft` have zero
 *   coordinate-frame drift.
 */
export function measureProseMirrorInlineCommentLayout(
  view: EditorView,
  targets: readonly ProseMirrorCommentMeasurementTarget[],
): MeasuredProseMirrorCommentLayout | null {
  if (targets.length === 0 || view.isDestroyed || view.composing) return null;

  const ownerDoc = view.dom.ownerDocument;
  const activeEl = ownerDoc.activeElement instanceof HTMLElement ? ownerDoc.activeElement : null;
  const preserveFocus = Boolean(activeEl && targets.some((target) => target.element.contains(activeEl)));
  const textSelection =
    preserveFocus && (activeEl instanceof HTMLTextAreaElement || activeEl instanceof HTMLInputElement)
      ? {
          start: activeEl.selectionStart,
          end: activeEl.selectionEnd,
          direction: activeEl.selectionDirection ?? undefined,
        }
      : null;

  for (const target of targets) target.element.style.display = "none";

  const linePos = new Map<string, number>();
  const alignments = new Map<string, InlineCommentAnchorAlignment>();
  const editorBox = measureElementContentBox(view.dom);

  try {
    for (const target of targets) {
      const spans = Array.from(view.dom.querySelectorAll(`[data-comment-id="${escapeAttributeValue(target.id)}"]`));
      const lastSpan = spans.length > 0 ? spans[spans.length - 1]! : null;
      const anchorLine = measureAnchorLastVisualLine(spans);
      if (!lastSpan || !anchorLine) {
        alignments.set(target.id, DEFAULT_INLINE_COMMENT_ALIGNMENT);
        continue;
      }

      const range = target.resolveRange(view);
      const resolved = range ? resolveEndTextblockForRange(view.state.doc, range.from, range.to) : null;
      let splitInline = false;

      if (range && resolved && canSplitProseMirrorTextblock(resolved.parent.type.name)) {
        const textblockEnd = resolved.end();
        const anchorEndInBlock = Math.min(range.to, textblockEnd);
        const lineEndPos = findProseMirrorVisualLineEndPos(
          view,
          anchorEndInBlock,
          textblockEnd,
          anchorLine,
        );
        const visualSlot = commentVisualLineSlotPos({
          canSplitBlock: true,
          anchorEndPos: anchorEndInBlock,
          lineEndPos,
          blockEndPos: textblockEnd,
          blockAfterPos: resolved.after(),
        });
        if (visualSlot.splitInline) {
          splitInline = true;
          linePos.set(target.id, visualSlot.slotPos);
        }
      }

      const blockEl = lastSpan.closest("p, h1, h2, h3, h4, h5, h6, pre, li, blockquote");
      const slotContainerEl = splitInline
        ? (blockEl ?? view.dom)
        : (blockEl?.parentElement && view.dom.contains(blockEl.parentElement)
            ? blockEl.parentElement
            : (blockEl ?? view.dom));
      const measuredContainer = measureElementContentBox(slotContainerEl);
      const containerBox = measuredContainer.width > 0 ? measuredContainer : editorBox;

      alignments.set(
        target.id,
        computeInlineCommentAlignment({
          hasAnchor: true,
          anchorLeft: anchorLine.left - containerBox.left,
          anchorRight: anchorLine.right - containerBox.left,
          containerWidth: containerBox.width,
        }),
      );
    }
  } finally {
    for (const target of targets) target.element.style.display = "";
    if (preserveFocus && activeEl && ownerDoc.activeElement !== activeEl) {
      activeEl.focus({ preventScroll: true });
      if (textSelection && (activeEl instanceof HTMLTextAreaElement || activeEl instanceof HTMLInputElement)) {
        activeEl.setSelectionRange(textSelection.start, textSelection.end, textSelection.direction);
      }
    }
  }

  return { linePos, alignments };
}

/**
 * Shared subscription helper for ProseMirror inline-comment surfaces
 * (`useLiveBlockComments` and `usePageInlineComments`): re-runs measurement
 * once width changes or after a deferred CJK IME composition finishes.
 */
export function observeProseMirrorCommentLayout(
  view: EditorView,
  onMeasure: () => void,
  pendingAfterImeRef: { current: boolean },
): () => void {
  const handleCompositionEnd = () => {
    if (pendingAfterImeRef.current && !view.isDestroyed) {
      pendingAfterImeRef.current = false;
      onMeasure();
    }
  };
  view.dom.addEventListener("compositionend", handleCompositionEnd);

  let observer: ResizeObserver | null = null;
  if (typeof ResizeObserver !== "undefined") {
    let lastWidth = Math.round(view.dom.getBoundingClientRect().width);
    observer = new ResizeObserver((entries) => {
      const width = Math.round(entries[0]?.contentRect.width ?? view.dom.getBoundingClientRect().width);
      if (Math.abs(width - lastWidth) <= 1) return;
      lastWidth = width;
      onMeasure();
    });
    observer.observe(view.dom);
  }
  return () => {
    view.dom.removeEventListener("compositionend", handleCompositionEnd);
    observer?.disconnect();
  };
}
