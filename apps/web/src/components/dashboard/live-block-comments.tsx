"use client";

import { useCallback, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import type { Node as DocNode } from "prosemirror-model";
import { Decoration, type EditorView } from "prosemirror-view";
import { commentSlotPlacementDecision, commentVisualLineSlotPos } from "@xmatrix/core-mbt";
import { commentAnchorStyle, REDUCTION_ANCHOR_COLOR } from "./collaborative-selection";
import {
  computeInlineCommentAlignment,
  DEFAULT_INLINE_COMMENT_ALIGNMENT,
  lastNonEmptyClientRect,
  type InlineCommentAnchorAlignment,
} from "./inline-comment-anchor-layout";
import { editableMarkdownOf, proseMirrorPosOfMarkdownOffset } from "./live-block-editor-helpers";
import { findAnchorQuoteRange, type ReductionAnchorReference } from "./reduction-request";

interface CommentMount {
  readonly anchor: ReductionAnchorReference;
  readonly element: HTMLDivElement;
}

interface CommentDecorationCache {
  doc: DocNode;
  decorations: Decoration[];
}

export function escapeAttrValue(value: string): string {
  if (typeof CSS !== "undefined" && typeof CSS.escape === "function") {
    return CSS.escape(value);
  }
  return value.replace(/["\\]/gu, "\\$&");
}

export function findProseMirrorVisualLineEndPos(
  view: EditorView,
  anchorEndPos: number,
  textblockEndPos: number,
  anchorBottom: number,
): number {
  if (anchorEndPos >= textblockEndPos) return textblockEndPos;
  const threshold = anchorBottom - 2;
  const endCoords = view.coordsAtPos(textblockEndPos);
  if (endCoords.top < threshold) return textblockEndPos;

  let lo = anchorEndPos;
  let hi = textblockEndPos;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    const coords = view.coordsAtPos(mid);
    if (coords.top >= threshold) {
      hi = mid;
    } else {
      lo = mid + 1;
    }
  }
  return lo;
}

/**
 * Decorations for the always-visible embedded comment slots of one document.
 *
 * `DecorationSet.add` / `create` null out array slots they move into child
 * nodes. The list is cached for the same doc, so every return is a copy.
 * Handing the cached array itself to the view throws TypeError in `byPos`
 * on the next update (WEB-18).
 */
export function liveBlockCommentDecorationList(
  doc: DocNode,
  mounts: readonly CommentMount[],
  cache: { current: CommentDecorationCache | null },
  visualLinePosById?: ReadonlyMap<string, number>,
): Decoration[] {
  if (mounts.length === 0) return [];
  if (cache.current?.doc === doc) return cache.current.decorations.slice();
  const body = editableMarkdownOf(doc);
  const decorations: Decoration[] = [];
  for (const { anchor, element } of mounts) {
    const isDraft = anchor.commentMessageId === "__draft__";
    const range = findAnchorQuoteRange(body, anchor.quote, anchor.range);
    const from = range ? proseMirrorPosOfMarkdownOffset(doc, range.start, body) : 0;
    const to = range ? proseMirrorPosOfMarkdownOffset(doc, range.end, body) : 0;
    let resolved = range && from < to ? doc.resolve(Math.min(from + 1, to)) : null;
    if (range && from < to && (!resolved || !resolved.parent.isTextblock)) {
      for (let pos = from; pos <= to; pos += 1) {
        const candidate = doc.resolve(pos);
        if (candidate.parent.isTextblock) {
          resolved = candidate;
          break;
        }
      }
    }
    const inTextblock = Boolean(resolved?.parent.isTextblock);
    const placement = commentSlotPlacementDecision({
      hasInlineRange: Boolean(range),
      fromPos: from,
      toPos: to,
      inTextblock,
      textblockAfter: inTextblock && resolved ? resolved.after() : doc.content.size,
      docEnd: doc.content.size,
    });
    const widgetKey = anchor.stableKey ?? anchor.commentMessageId;
    if (placement.mode === "inline_passage") {
      const canSplitBlock = Boolean(
        inTextblock
        && resolved
        && resolved.parent.type.name !== "code_block"
        && visualLinePosById?.has(anchor.commentMessageId),
      );
      const textblockEnd = inTextblock && resolved ? resolved.end() : placement.widgetPos;
      const measuredLineEnd = visualLinePosById?.get(anchor.commentMessageId) ?? textblockEnd;
      const visualSlot = commentVisualLineSlotPos({
        canSplitBlock,
        anchorEndPos: placement.highlightTo,
        lineEndPos: measuredLineEnd,
        blockEndPos: textblockEnd,
        blockAfterPos: placement.widgetPos,
      });
      decorations.push(
        Decoration.inline(placement.highlightFrom, placement.highlightTo, {
          class: "app-collaborative-selection app-reduction-anchor",
          "data-reduction-anchor": "true",
          "data-comment-id": anchor.commentMessageId,
          style: commentAnchorStyle(REDUCTION_ANCHOR_COLOR, isDraft),
        }),
        Decoration.widget(visualSlot.slotPos, element, {
          side: visualSlot.splitInline ? 1 : -1,
          key: widgetKey,
          stopEvent: () => true,
          ignoreSelection: true,
        }),
      );
    } else {
      decorations.push(
        Decoration.widget(placement.widgetPos, element, {
          side: 1,
          key: widgetKey,
          stopEvent: () => true,
          ignoreSelection: true,
        }),
      );
    }
  }
  cache.current = { doc, decorations };
  return decorations.slice();
}

export function mapsEqualAlignments(
  a: ReadonlyMap<string, InlineCommentAnchorAlignment>,
  b: ReadonlyMap<string, InlineCommentAnchorAlignment>,
): boolean {
  if (a.size !== b.size) return false;
  for (const [key, val] of a) {
    const other = b.get(key);
    if (
      !other
      || other.cardLeft !== val.cardLeft
      || other.pointerLeft !== val.pointerLeft
      || other.showPointer !== val.showPointer
    ) {
      return false;
    }
  }
  return true;
}

export function mapsEqualNumbers(a: ReadonlyMap<string, number>, b: ReadonlyMap<string, number>): boolean {
  if (a.size !== b.size) return false;
  for (const [key, val] of a) {
    if (b.get(key) !== val) return false;
  }
  return true;
}

export function useLiveBlockComments(
  view: EditorView | null,
  anchors: readonly ReductionAnchorReference[] | undefined,
  renderSlot:
    | ((ids: readonly string[], alignments?: ReadonlyMap<string, InlineCommentAnchorAlignment>) => ReactNode)
    | undefined,
) {
  const [mounts, setMounts] = useState<readonly CommentMount[]>([]);
  const [alignments, setAlignments] = useState<ReadonlyMap<string, InlineCommentAnchorAlignment>>(
    () => new Map(),
  );
  const mountsRef = useRef<readonly CommentMount[]>([]);
  const visualLinePosRef = useRef<ReadonlyMap<string, number>>(new Map());
  const cache = useRef<CommentDecorationCache | null>(null);

  const measureEditCommentAnchors = useCallback((activeView: EditorView) => {
    const currentMounts = mountsRef.current;
    if (currentMounts.length === 0 || activeView.isDestroyed) return;

    const doc = activeView.state.doc;
    const ownerDoc = activeView.dom.ownerDocument;
    const activeEl = ownerDoc.activeElement instanceof HTMLElement ? ownerDoc.activeElement : null;
    const restoreFocus = Boolean(activeEl && currentMounts.some((m) => m.element.contains(activeEl)));
    const selection =
      restoreFocus && (activeEl instanceof HTMLTextAreaElement || activeEl instanceof HTMLInputElement)
        ? {
            start: activeEl.selectionStart,
            end: activeEl.selectionEnd,
            direction: activeEl.selectionDirection ?? undefined,
          }
        : null;

    // Temporarily collapse mounted slots synchronously (pre-paint) to measure true
    // natural visual line wraps and horizontal anchor coordinates without drift.
    for (const mount of currentMounts) mount.element.style.display = "none";

    const nextLinePos = new Map<string, number>();
    const nextAlignments = new Map<string, InlineCommentAnchorAlignment>();
    const body = editableMarkdownOf(doc);
    const editorRect = activeView.dom.getBoundingClientRect();

    try {
      for (const { anchor } of currentMounts) {
        const id = anchor.commentMessageId;
        const spans = activeView.dom.querySelectorAll(`[data-comment-id="${escapeAttrValue(id)}"]`);
        const lastSpan = spans.length > 0 ? spans[spans.length - 1]! : null;
        const anchorRect = lastSpan ? lastNonEmptyClientRect(lastSpan) : null;
        if (!lastSpan || !anchorRect) {
          nextAlignments.set(id, DEFAULT_INLINE_COMMENT_ALIGNMENT);
          continue;
        }
        const blockEl = lastSpan.closest("p, li, h1, h2, h3, h4, h5, h6, pre, blockquote");
        const containerRect =
          blockEl && blockEl.getBoundingClientRect().width > 0
            ? blockEl.getBoundingClientRect()
            : editorRect;
        nextAlignments.set(
          id,
          computeInlineCommentAlignment({
            hasAnchor: true,
            anchorLeft: anchorRect.left - containerRect.left,
            anchorRight: anchorRect.right - containerRect.left,
            containerWidth: containerRect.width,
          }),
        );

        const range = findAnchorQuoteRange(body, anchor.quote, anchor.range);
        if (!range) continue;
        const from = proseMirrorPosOfMarkdownOffset(doc, range.start, body);
        const to = proseMirrorPosOfMarkdownOffset(doc, range.end, body);
        if (from >= to || to > doc.content.size) continue;
        let resolved = doc.resolve(Math.min(from + 1, to));
        if (!resolved.parent.isTextblock) {
          for (let pos = from; pos <= to; pos += 1) {
            const candidate = doc.resolve(pos);
            if (candidate.parent.isTextblock) {
              resolved = candidate;
              break;
            }
          }
        }
        if (resolved.parent.isTextblock && resolved.parent.type.name !== "code_block") {
          const textblockEnd = resolved.end();
          const lineEndPos = findProseMirrorVisualLineEndPos(
            activeView,
            to,
            textblockEnd,
            anchorRect.bottom,
          );
          const visualSlot = commentVisualLineSlotPos({
            canSplitBlock: true,
            anchorEndPos: to,
            lineEndPos,
            blockEndPos: textblockEnd,
            blockAfterPos: resolved.after(),
          });
          if (visualSlot.splitInline) {
            nextLinePos.set(id, visualSlot.slotPos);
          }
        }
      }
    } finally {
      for (const mount of currentMounts) mount.element.style.display = "";
      if (restoreFocus && activeEl && ownerDoc.activeElement !== activeEl) {
        activeEl.focus({ preventScroll: true });
        if (selection && (activeEl instanceof HTMLTextAreaElement || activeEl instanceof HTMLInputElement)) {
          activeEl.setSelectionRange(selection.start, selection.end, selection.direction);
        }
      }
    }

    if (!mapsEqualNumbers(visualLinePosRef.current, nextLinePos)) {
      visualLinePosRef.current = nextLinePos;
      cache.current = null;
      activeView.setProps({});
    }
    setAlignments((prev) => (mapsEqualAlignments(prev, nextAlignments) ? prev : nextAlignments));
  }, []);

  useLayoutEffect(() => {
    if (!view || view.isDestroyed) return;
    const oldMounts = new Map(
      mountsRef.current.map((mount) => [mount.anchor.stableKey ?? mount.anchor.commentMessageId, mount.element]),
    );
    const next = (anchors ?? []).map((anchor) => {
      const mountKey = anchor.stableKey ?? anchor.commentMessageId;
      const element = oldMounts.get(mountKey) ?? view.dom.ownerDocument.createElement("div");
      element.dataset.inlineCommentSlot = "true";
      element.className = "block w-full";
      return { anchor, element };
    });
    if (next.length === 0 && mountsRef.current.length === 0) return;
    mountsRef.current = next;
    cache.current = null;
    view.setProps({});
    setMounts(next);

    if (next.length === 0) {
      visualLinePosRef.current = new Map();
      setAlignments((prev) => (prev.size === 0 ? prev : new Map()));
      return;
    }
    measureEditCommentAnchors(view);

    if (typeof ResizeObserver === "undefined") return;
    let lastWidth = Math.round(view.dom.getBoundingClientRect().width);
    const observer = new ResizeObserver((entries) => {
      const width = Math.round(entries[0]?.contentRect.width ?? view.dom.getBoundingClientRect().width);
      if (Math.abs(width - lastWidth) <= 1) return;
      lastWidth = width;
      measureEditCommentAnchors(view);
    });
    observer.observe(view.dom);
    return () => observer.disconnect();
  }, [view, anchors, measureEditCommentAnchors]);

  const decorationsFor = useCallback(
    (doc: DocNode): Decoration[] =>
      liveBlockCommentDecorationList(doc, mountsRef.current, cache, visualLinePosRef.current),
    [],
  );

  return {
    decorationsFor,
    portals: renderSlot && mounts.map(({ anchor, element }) =>
      createPortal(
        renderSlot([anchor.commentMessageId], alignments),
        element,
        anchor.stableKey ?? anchor.commentMessageId,
      )),
  };
}
