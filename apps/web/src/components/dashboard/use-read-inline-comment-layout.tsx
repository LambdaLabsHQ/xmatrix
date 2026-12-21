"use client";

import { useLayoutEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from "react";
import { createPortal } from "react-dom";
import {
  areReadCommentLayoutsEqual,
  EMPTY_READ_COMMENT_LAYOUT,
  INLINE_COMMENT_SLOT_CLASS_NAME,
  measureReadMessageCommentLayout,
  observeCommentBoxResize,
  observeCommentTableScroll,
  type MeasuredReadCommentLayout,
} from "./inline-comment-anchor-layout";
import type { ReductionAnchorReference } from "./reduction-request";
import type { InlineCommentSlotContextValue, InlineCommentSlotRenderFn } from "./workspace-shell-rich-message";

export function useReadInlineCommentLayout(options: {
  readonly containerRef: RefObject<HTMLDivElement | null>;
  readonly enabled: boolean;
  readonly matchedAnchors: readonly ReductionAnchorReference[];
  readonly bodyKey: string;
  readonly renderSlot: InlineCommentSlotRenderFn | undefined;
}): {
  readonly visualLineBreaks: ReadonlyMap<string, number> | undefined;
  readonly slotContextValue: InlineCommentSlotContextValue | InlineCommentSlotRenderFn | undefined;
  readonly portals: ReactNode;
} {
  const { containerRef, enabled, matchedAnchors, bodyKey, renderSlot } = options;
  const [layout, setLayout] = useState<MeasuredReadCommentLayout>(EMPTY_READ_COMMENT_LAYOUT);
  const hostsByMountKeyRef = useRef<Map<string, HTMLDivElement>>(new Map());

  const anchorSignature = useMemo(
    () => (enabled ? matchedAnchors.map((a) => `${a.commentMessageId}:${a.stableKey ?? ""}:${a.range?.start ?? ""}:${a.range?.end ?? ""}:${a.quote}`).join("|") : ""),
    [enabled, matchedAnchors],
  );

  const hostByCommentId = useMemo(() => {
    const map = new Map<string, HTMLDivElement>();
    if (!enabled || typeof document === "undefined") return map;
    const store = hostsByMountKeyRef.current;
    for (const anchor of matchedAnchors) {
      const mountKey = anchor.stableKey ?? anchor.commentMessageId;
      let host = store.get(mountKey);
      if (!host) {
        host = document.createElement("div");
        host.className = INLINE_COMMENT_SLOT_CLASS_NAME;
        store.set(mountKey, host);
      }
      map.set(anchor.commentMessageId, host);
    }
    return map;
  }, [enabled, matchedAnchors]);

  const matchedAnchorsRef = useRef(matchedAnchors);
  matchedAnchorsRef.current = matchedAnchors;

  useLayoutEffect(() => {
    const currentAnchors = matchedAnchorsRef.current;
    const activeMountKeys = new Set(enabled ? currentAnchors.map((a) => a.stableKey ?? a.commentMessageId) : []);
    for (const key of hostsByMountKeyRef.current.keys()) if (!activeMountKeys.has(key)) hostsByMountKeyRef.current.delete(key);

    if (!enabled || currentAnchors.length === 0) {
      setLayout((prev) => (prev.lineBreaks.size === 0 && prev.alignments.size === 0 ? prev : EMPTY_READ_COMMENT_LAYOUT));
      return;
    }
    const container = containerRef.current;
    if (!container) return;

    const runMeasure = () => {
      const target = containerRef.current;
      if (!target?.isConnected) return;
      const next = measureReadMessageCommentLayout(target, matchedAnchorsRef.current.map((a) => a.commentMessageId));
      setLayout((prev) => (areReadCommentLayoutsEqual(prev, next) ? prev : next));
    };

    runMeasure();
    const fonts = container.ownerDocument.fonts;
    fonts?.addEventListener("loadingdone", runMeasure);
    const stopScroll = observeCommentTableScroll(container, runMeasure);
    const stopResize = observeCommentBoxResize(container, runMeasure);
    return () => {
      fonts?.removeEventListener("loadingdone", runMeasure);
      stopScroll();
      stopResize();
    };
  }, [enabled, anchorSignature, bodyKey, containerRef]);

  const slotContextValue = useMemo<InlineCommentSlotContextValue | InlineCommentSlotRenderFn | undefined>(() => {
    if (!renderSlot) return undefined;
    if (!enabled || hostByCommentId.size === 0) return renderSlot;
    return { renderSlot, getPortalHost: (commentId) => hostByCommentId.get(commentId) ?? null, alignments: layout.alignments };
  }, [enabled, hostByCommentId, layout.alignments, renderSlot]);

  const portals = enabled && renderSlot && hostByCommentId.size > 0
    ? matchedAnchors.map((anchor) => {
        const host = hostByCommentId.get(anchor.commentMessageId);
        return host ? createPortal(renderSlot([anchor.commentMessageId], layout.alignments), host, anchor.stableKey ?? anchor.commentMessageId) : null;
      })
    : null;

  return {
    visualLineBreaks: enabled && layout.lineBreaks.size > 0 ? layout.lineBreaks : undefined,
    slotContextValue,
    portals,
  };
}
