"use client";

import { useCallback, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import type { Node as DocNode } from "prosemirror-model";
import type { Decoration, EditorView } from "prosemirror-view";
import { markForeignEditorUiRoot } from "@/components/document/editor-foreign-ui";
import { INLINE_COMMENT_SLOT_CLASS_NAME, mapsEqualAlignments, type InlineCommentAnchorAlignment } from "./inline-comment-anchor-layout";
import { followPassage } from "../document/document-relative-passage";
import { createCommentSource, type CommentSource } from "./live-block-comment-source";
import {
  buildProseMirrorInlineCommentDecorations,
  measureProseMirrorInlineCommentLayout,
  observeProseMirrorCommentLayout,
  type ProseMirrorCommentMeasurementTarget,
} from "./prosemirror-inline-comment-layout";
import {
  advanceTrackedCommentAnchorRange,
  findAnchorQuoteRange,
  type ReductionAnchorReference,
  type TrackedCommentAnchorState,
} from "./reduction-request";

export interface InlineCommentSlotMount<T> {
  readonly item: T;
  readonly key: string;
  readonly element: HTMLDivElement;
}

/** Shared DOM slot mount + ResizeObserver + IME-safe layout measurement hook for Flow and Memory. */
export function useProseMirrorInlineCommentSlots<T>(options: {
  readonly view: EditorView | null;
  readonly items: readonly T[];
  readonly keyOf: (item: T) => string;
  readonly slotClassName?: string;
  readonly onRefresh: (view: EditorView) => void;
  readonly buildTargets: (view: EditorView, mounts: readonly InlineCommentSlotMount<T>[]) => readonly ProseMirrorCommentMeasurementTarget[];
}) {
  const { view, items, keyOf, slotClassName = INLINE_COMMENT_SLOT_CLASS_NAME, onRefresh, buildTargets } = options;
  const [mounts, setMounts] = useState<readonly InlineCommentSlotMount<T>[]>([]);
  const [alignments, setAlignments] = useState<ReadonlyMap<string, InlineCommentAnchorAlignment>>(() => new Map());
  const mountsRef = useRef<readonly InlineCommentSlotMount<T>[]>([]);
  const visualLinePosRef = useRef<ReadonlyMap<string, number>>(new Map());
  const pendingMeasureAfterImeRef = useRef(false);
  const scheduledFrameRef = useRef(0);
  const callbacksRef = useRef({ buildTargets, onRefresh, keyOf });
  callbacksRef.current = { buildTargets, onRefresh, keyOf };

  const measure = useCallback((activeView: EditorView) => {
    const current = mountsRef.current;
    if (current.length === 0 || activeView.isDestroyed) return;
    if (activeView.composing) { pendingMeasureAfterImeRef.current = true; return; }
    pendingMeasureAfterImeRef.current = false;
    const measured = measureProseMirrorInlineCommentLayout(activeView, callbacksRef.current.buildTargets(activeView, current), visualLinePosRef.current);
    if (!measured) return;
    if (measured.linePos !== visualLinePosRef.current) {
      visualLinePosRef.current = measured.linePos;
      callbacksRef.current.onRefresh(activeView);
    }
    setAlignments((prev) => (mapsEqualAlignments(prev, measured.alignments) ? prev : measured.alignments));
  }, []);

  const scheduleMeasure = useCallback((activeView: EditorView) => {
    if (mountsRef.current.length === 0 || activeView.isDestroyed) return;
    if (activeView.composing) { pendingMeasureAfterImeRef.current = true; return; }
    if (typeof window === "undefined") { measure(activeView); return; }
    if (scheduledFrameRef.current) window.cancelAnimationFrame(scheduledFrameRef.current);
    scheduledFrameRef.current = window.requestAnimationFrame(() => { scheduledFrameRef.current = 0; measure(activeView); });
  }, [measure]);

  useLayoutEffect(() => {
    if (!view || view.isDestroyed) return;
    const prev = new Map(mountsRef.current.map((m) => [m.key, m.element]));
    const next = items.map((item) => {
      const key = callbacksRef.current.keyOf(item);
      const element = prev.get(key) ?? view.dom.ownerDocument.createElement("div");
      element.dataset.inlineCommentSlot = "true";
      markForeignEditorUiRoot(element);
      element.className = slotClassName;
      return { item, key, element };
    });
    if (next.length === 0 && mountsRef.current.length === 0) return;
    mountsRef.current = next;
    callbacksRef.current.onRefresh(view);
    setMounts(next);
    if (next.length === 0) {
      visualLinePosRef.current = new Map();
      setAlignments((p) => (p.size === 0 ? p : new Map()));
      return;
    }
    measure(view);
    const stop = observeProseMirrorCommentLayout(view, () => measure(view), pendingMeasureAfterImeRef);
    return () => {
      if (scheduledFrameRef.current && typeof window !== "undefined") { window.cancelAnimationFrame(scheduledFrameRef.current); scheduledFrameRef.current = 0; }
      stop();
    };
  }, [view, items, slotClassName, measure]);

  return { mounts, alignments, mountsRef, visualLinePosRef, measure, scheduleMeasure };
}

interface CommentMount {
  readonly follow?: ReturnType<typeof followPassage>;
  readonly anchor: ReductionAnchorReference;
  readonly element: HTMLDivElement;
}

interface CommentDecorationCache { doc: DocNode; decorations: Decoration[]; }

function resolveCommentRange(
  source: CommentSource,
  { anchor, follow }: CommentMount,
  tracker?: Map<string, TrackedCommentAnchorState>,
  previousBody?: string,
) {
  if (anchor.detached) return null;
  const { body } = source;
  const { commentMessageId: id, quote, range } = anchor;
  if (anchor.exactRange) {
    const live = follow?.();
    if (live !== undefined) return live;
    return range && body.slice(range.start, range.end) === quote ? source.editorRange(range) : null;
  }
  const resolved = tracker
    ? advanceTrackedCommentAnchorRange(tracker, { id, body, quote, range, previousBody })
    : findAnchorQuoteRange(body, quote, range);
  return resolved && source.editorRange(resolved);
}

/** Always returns a shallow copy because `DecorationSet.create` mutates its input array (WEB-18). */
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
  const decorations = buildProseMirrorInlineCommentDecorations(
    doc,
    mounts.map((mount) => ({
      id: mount.anchor.commentMessageId,
      key: mount.anchor.stableKey ?? mount.anchor.commentMessageId,
      element: mount.element,
      isDraft: mount.anchor.commentMessageId === "__draft__",
      range: resolveCommentRange(source, mount, anchorTracker, previousBody),
    })),
    visualLinePosById,
  );
  cache.current = { doc, decorations };
  return decorations.slice();
}

export function useLiveBlockComments(
  view: EditorView | null,
  anchors: readonly ReductionAnchorReference[] | undefined,
  renderSlot: ((ids: readonly string[], alignments?: ReadonlyMap<string, InlineCommentAnchorAlignment>) => ReactNode) | undefined,
  previousBody?: string,
  sourceBody?: string,
  stateVersion = 0,
) {
  const commentSource = useMemo(() => createCommentSource(sourceBody), [sourceBody]);
  const anchorTrackerRef = useRef<Map<string, TrackedCommentAnchorState>>(new Map());
  const previousBodyRef = useRef<string | undefined>(previousBody);
  previousBodyRef.current = previousBody;
  const cache = useRef<CommentDecorationCache | null>(null);

  const items = useMemo(() => {
    void stateVersion;
    if (!view || view.isDestroyed || !anchors?.length) return [];
    return anchors.map((anchor) => {
      const source = anchor.exactRange && anchor.range ? commentSource(view.state.doc) : undefined;
      const range = source && anchor.range && source.body.slice(anchor.range.start, anchor.range.end) === anchor.quote
        ? source.editorRange(anchor.range) : undefined;
      return { anchor, follow: range ? followPassage(view, range.from, range.to) : undefined };
    });
  }, [view, anchors, commentSource, stateVersion]);

  const toMounts = (slotMounts: readonly InlineCommentSlotMount<{ anchor: ReductionAnchorReference; follow?: ReturnType<typeof followPassage> }>[]): CommentMount[] =>
    slotMounts.map(({ item, element }) => ({ anchor: item.anchor, follow: item.follow, element }));

  const { mounts, alignments, mountsRef, visualLinePosRef, scheduleMeasure } = useProseMirrorInlineCommentSlots({
    view, items,
    keyOf: ({ anchor }) => anchor.stableKey ?? anchor.commentMessageId,
    onRefresh: (activeView) => { cache.current = null; activeView.setProps({}); },
    buildTargets: (activeView, slotMounts) => {
      const source = commentSource(activeView.state.doc);
      return toMounts(slotMounts).map((mount) => ({
        id: mount.anchor.commentMessageId, element: mount.element,
        resolveRange: () => resolveCommentRange(source, mount, anchorTrackerRef.current, previousBodyRef.current),
      }));
    },
  });

  const decorationsFor = useCallback((doc: DocNode): Decoration[] =>
    liveBlockCommentDecorationList(doc, toMounts(mountsRef.current), cache, visualLinePosRef.current, anchorTrackerRef.current, previousBodyRef.current, commentSource),
  [commentSource, mountsRef, visualLinePosRef]);

  return {
    commentSource, decorationsFor, notifyDocChanged: scheduleMeasure,
    portals: renderSlot && mounts.map(({ item: { anchor }, element, key }) =>
      createPortal(renderSlot([anchor.commentMessageId], alignments), element, key)),
  };
}
