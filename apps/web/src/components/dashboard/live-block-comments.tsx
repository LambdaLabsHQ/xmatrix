"use client";

import { useCallback, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import type { Node as DocNode } from "prosemirror-model";
import { Decoration, type EditorView } from "prosemirror-view";
import { markForeignEditorUiRoot } from "@/components/document/editor-foreign-ui";
import { commentAnchorStyle, REDUCTION_ANCHOR_COLOR } from "./collaborative-selection";
import {
  INLINE_COMMENT_SLOT_CLASS_NAME,
  mapsEqualAlignments,
  mapsEqualNumbers,
  type InlineCommentAnchorAlignment,
} from "./inline-comment-anchor-layout";
import { createCommentSource, type CommentSource } from "./live-block-comment-source";
import {
  measureProseMirrorInlineCommentLayout,
  observeProseMirrorCommentLayout,
  preserveFocusedCommentLinePositions,
  resolveProseMirrorInlineCommentPlacement,
  resolveProseMirrorInlineCommentWidgetDom,
  type ProseMirrorCommentMeasurementTarget,
} from "./prosemirror-inline-comment-layout";
import {
  advanceTrackedCommentAnchorRange,
  findAnchorQuoteRange,
  type ReductionAnchorReference,
  type TrackedCommentAnchorState,
} from "./reduction-request";

interface CommentMount {
  readonly anchor: ReductionAnchorReference;
  readonly element: HTMLDivElement;
}

interface CommentDecorationCache {
  doc: DocNode;
  decorations: Decoration[];
}

function resolveCommentRange(
  source: CommentSource, anchor: ReductionAnchorReference,
  tracker?: Map<string, TrackedCommentAnchorState>, previousBody?: string,
) {
  const { body } = source;
  const { commentMessageId: id, quote, range } = anchor;
  const resolved = tracker
    ? advanceTrackedCommentAnchorRange(tracker, { id, body, quote, range, previousBody })
    : findAnchorQuoteRange(body, quote, range);
  return resolved && source.editorRange(resolved);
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
  anchorTracker?: Map<string, TrackedCommentAnchorState>,
  previousBody?: string,
  commentSource = createCommentSource(),
): Decoration[] {
  if (mounts.length === 0) return [];
  if (cache.current?.doc === doc) return cache.current.decorations.slice();
  const source = commentSource(doc);
  const decorations: Decoration[] = [];
  for (const { anchor, element } of mounts) {
    const isDraft = anchor.commentMessageId === "__draft__";
    const pmRange = resolveCommentRange(source, anchor, anchorTracker, previousBody);
    const placement = resolveProseMirrorInlineCommentPlacement(
      doc,
      pmRange,
      visualLinePosById?.get(anchor.commentMessageId),
    );
    const widgetKey = anchor.stableKey ?? anchor.commentMessageId;
    if (placement.mode === "inline_passage") {
      const widgetDom = resolveProseMirrorInlineCommentWidgetDom(element, placement.tableRow);
      decorations.push(
        Decoration.inline(placement.highlightFrom, placement.highlightTo, {
          class: "app-collaborative-selection app-reduction-anchor",
          "data-reduction-anchor": "true",
          "data-comment-id": anchor.commentMessageId,
          style: commentAnchorStyle(REDUCTION_ANCHOR_COLOR, isDraft),
        }),
        Decoration.widget(placement.slotPos, widgetDom, {
          side: placement.splitInline ? 1 : -1,
          key: placement.tableRow ? `${widgetKey}:tr` : widgetKey,
          stopEvent: () => true,
          ignoreSelection: true,
        }),
      );
    } else {
      const widgetDom = resolveProseMirrorInlineCommentWidgetDom(element, undefined);
      decorations.push(
        Decoration.widget(placement.widgetPos, widgetDom, {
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
  previousBody?: string,
  sourceBody?: string,
) {
  const commentSource = useMemo(() => createCommentSource(sourceBody), [sourceBody]);
  const [mounts, setMounts] = useState<readonly CommentMount[]>([]);
  const [alignments, setAlignments] = useState<ReadonlyMap<string, InlineCommentAnchorAlignment>>(
    () => new Map(),
  );
  const mountsRef = useRef<readonly CommentMount[]>([]);
  const visualLinePosRef = useRef<ReadonlyMap<string, number>>(new Map());
  const anchorTrackerRef = useRef<Map<string, TrackedCommentAnchorState>>(new Map());
  const previousBodyRef = useRef<string | undefined>(previousBody);
  previousBodyRef.current = previousBody;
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
    const source = commentSource(doc);
    const targets: ProseMirrorCommentMeasurementTarget[] = currentMounts.map(({ anchor, element }) => ({
      id: anchor.commentMessageId,
      element,
      resolveRange: () => resolveCommentRange(source, anchor, anchorTrackerRef.current, previousBodyRef.current),
    }));

    const measured = measureProseMirrorInlineCommentLayout(activeView, targets);
    if (!measured) return;

    const nextLinePos = preserveFocusedCommentLinePositions(
      activeView,
      targets,
      visualLinePosRef.current,
      measured.linePos,
    );
    if (!mapsEqualNumbers(visualLinePosRef.current, nextLinePos)) {
      visualLinePosRef.current = nextLinePos;
      cache.current = null;
      activeView.setProps({});
    }
    setAlignments((prev) => (mapsEqualAlignments(prev, measured.alignments) ? prev : measured.alignments));
  }, [commentSource]);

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
      markForeignEditorUiRoot(element);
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
      liveBlockCommentDecorationList(
        doc,
        mountsRef.current,
        cache,
        visualLinePosRef.current,
        anchorTrackerRef.current,
        previousBodyRef.current,
        commentSource,
      ),
    [commentSource],
  );

  return {
    commentSource,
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
