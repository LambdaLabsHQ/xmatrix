"use client";

import { useCallback, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import type { Node as DocNode } from "prosemirror-model";
import { Decoration, type EditorView } from "prosemirror-view";
import { commentSlotPlacementDecision, commentVisualLineSlotPos } from "@xmatrix/core-mbt";
import { commentAnchorStyle, REDUCTION_ANCHOR_COLOR } from "./collaborative-selection";
import {
  INLINE_COMMENT_SLOT_CLASS_NAME,
  mapsEqualAlignments,
  mapsEqualNumbers,
  type InlineCommentAnchorAlignment,
} from "./inline-comment-anchor-layout";
import { editableMarkdownOf, proseMirrorPosOfMarkdownOffset } from "./live-block-editor-helpers";
import {
  canSplitProseMirrorTextblock,
  measureProseMirrorInlineCommentLayout,
  observeProseMirrorCommentLayout,
  resolveEndTextblockForRange,
  type ProseMirrorCommentMeasurementTarget,
} from "./prosemirror-inline-comment-layout";
import { findAnchorQuoteRange, type ReductionAnchorReference } from "./reduction-request";

interface CommentMount {
  readonly anchor: ReductionAnchorReference;
  readonly element: HTMLDivElement;
}

interface CommentDecorationCache {
  doc: DocNode;
  decorations: Decoration[];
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
    const resolved = range && from < to ? resolveEndTextblockForRange(doc, from, to) : null;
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
        && canSplitProseMirrorTextblock(resolved.parent.type.name)
        && visualLinePosById?.has(anchor.commentMessageId),
      );
      const textblockEnd = inTextblock && resolved ? resolved.end() : placement.widgetPos;
      const anchorEndInBlock = Math.min(placement.highlightTo, textblockEnd);
      const measuredLineEnd = visualLinePosById?.get(anchor.commentMessageId) ?? textblockEnd;
      const visualSlot = commentVisualLineSlotPos({
        canSplitBlock,
        anchorEndPos: anchorEndInBlock,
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
  const pendingMeasureAfterImeRef = useRef(false);
  const scheduledFrameRef = useRef(0);

  const measureEditCommentAnchors = useCallback((activeView: EditorView) => {
    const currentMounts = mountsRef.current;
    if (currentMounts.length === 0 || activeView.isDestroyed) return;
    if (activeView.composing) {
      pendingMeasureAfterImeRef.current = true;
      return;
    }
    pendingMeasureAfterImeRef.current = false;

    const doc = activeView.state.doc;
    const body = editableMarkdownOf(doc);
    const targets: ProseMirrorCommentMeasurementTarget[] = currentMounts.map(({ anchor, element }) => ({
      id: anchor.commentMessageId,
      element,
      resolveRange: () => {
        const range = findAnchorQuoteRange(body, anchor.quote, anchor.range);
        if (!range) return null;
        const from = proseMirrorPosOfMarkdownOffset(doc, range.start, body);
        const to = proseMirrorPosOfMarkdownOffset(doc, range.end, body);
        return from < to && to <= doc.content.size ? { from, to } : null;
      },
    }));

    const measured = measureProseMirrorInlineCommentLayout(activeView, targets);
    if (!measured) return;

    if (!mapsEqualNumbers(visualLinePosRef.current, measured.linePos)) {
      visualLinePosRef.current = measured.linePos;
      cache.current = null;
      activeView.setProps({});
    }
    setAlignments((prev) => (mapsEqualAlignments(prev, measured.alignments) ? prev : measured.alignments));
  }, []);

  const notifyDocChanged = useCallback(
    (activeView: EditorView) => {
      if (mountsRef.current.length === 0 || activeView.isDestroyed) return;
      if (activeView.composing) {
        pendingMeasureAfterImeRef.current = true;
        return;
      }
      if (typeof window === "undefined") {
        measureEditCommentAnchors(activeView);
        return;
      }
      if (scheduledFrameRef.current) window.cancelAnimationFrame(scheduledFrameRef.current);
      scheduledFrameRef.current = window.requestAnimationFrame(() => {
        scheduledFrameRef.current = 0;
        measureEditCommentAnchors(activeView);
      });
    },
    [measureEditCommentAnchors],
  );

  useLayoutEffect(() => {
    if (!view || view.isDestroyed) return;
    const oldMounts = new Map(
      mountsRef.current.map((mount) => [mount.anchor.stableKey ?? mount.anchor.commentMessageId, mount.element]),
    );
    const next = (anchors ?? []).map((anchor) => {
      const mountKey = anchor.stableKey ?? anchor.commentMessageId;
      const element = oldMounts.get(mountKey) ?? view.dom.ownerDocument.createElement("div");
      element.dataset.inlineCommentSlot = "true";
      element.className = INLINE_COMMENT_SLOT_CLASS_NAME;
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
    const stopObserving = observeProseMirrorCommentLayout(
      view,
      () => measureEditCommentAnchors(view),
      pendingMeasureAfterImeRef,
    );
    return () => {
      if (scheduledFrameRef.current && typeof window !== "undefined") {
        window.cancelAnimationFrame(scheduledFrameRef.current);
        scheduledFrameRef.current = 0;
      }
      stopObserving();
    };
  }, [view, anchors, measureEditCommentAnchors]);

  const decorationsFor = useCallback(
    (doc: DocNode): Decoration[] =>
      liveBlockCommentDecorationList(doc, mountsRef.current, cache, visualLinePosRef.current),
    [],
  );

  return {
    decorationsFor,
    notifyDocChanged,
    portals: renderSlot && mounts.map(({ anchor, element }) =>
      createPortal(
        renderSlot([anchor.commentMessageId], alignments),
        element,
        anchor.stableKey ?? anchor.commentMessageId,
      )),
  };
}
