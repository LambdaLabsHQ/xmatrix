"use client";

import { useLayoutEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from "react";
import { createPortal } from "react-dom";
import {
  areReadCommentLayoutsEqual,
  EMPTY_READ_COMMENT_LAYOUT,
  INLINE_COMMENT_SLOT_CLASS_NAME,
  measureReadMessageCommentLayout,
  type MeasuredReadCommentLayout,
} from "./inline-comment-anchor-layout";
import type { ReductionAnchorReference } from "./reduction-request";
import type {
  InlineCommentSlotContextValue,
  InlineCommentSlotRenderFn,
} from "./workspace-shell-rich-message";

/**
 * Measures exact visual-line break offsets and Z3-proved horizontal card/pointer
 * alignments for Read-mode inline comments while keeping each comment card
 * mounted in a stable portal host so splitting or resizing never unmounts cards
 * or loses reply/composer input state.
 */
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
    () =>
      enabled
        ? matchedAnchors
            .map((a) => `${a.commentMessageId}:${a.stableKey ?? ""}:${a.range?.start ?? ""}:${a.range?.end ?? ""}:${a.quote}`)
            .join("|")
        : "",
    [enabled, matchedAnchors],
  );

  const commentIds = useMemo(
    () => (enabled ? matchedAnchors.map((anchor) => anchor.commentMessageId) : []),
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
  const commentIdsRef = useRef(commentIds);
  commentIdsRef.current = commentIds;

  useLayoutEffect(() => {
    const currentMatchedAnchors = matchedAnchorsRef.current;
    const currentCommentIds = commentIdsRef.current;
    const activeMountKeys = new Set(
      enabled ? currentMatchedAnchors.map((a) => a.stableKey ?? a.commentMessageId) : [],
    );
    for (const [key] of hostsByMountKeyRef.current) {
      if (!activeMountKeys.has(key)) hostsByMountKeyRef.current.delete(key);
    }

    if (!enabled || currentCommentIds.length === 0) {
      setLayout((prev) => (prev.lineBreaks.size === 0 && prev.alignments.size === 0 ? prev : EMPTY_READ_COMMENT_LAYOUT));
      return;
    }

    const container = containerRef.current;
    if (!container) return;

    const runMeasure = () => {
      const target = containerRef.current;
      if (!target?.isConnected) return;
      const next = measureReadMessageCommentLayout(target, commentIdsRef.current);
      setLayout((prev) => (areReadCommentLayoutsEqual(prev, next) ? prev : next));
    };

    runMeasure();

    // A detached opening row can see an already resolved fonts.ready before
    // its own prose starts loading fonts. A font swap can change line breaks
    // and anchor positions without changing the width of the message.
    const fonts = container.ownerDocument.fonts;
    fonts?.addEventListener("loadingdone", runMeasure);
    const stopFontTracking = () => fonts?.removeEventListener("loadingdone", runMeasure);

    let scrollFrame = 0;
    const handleTableScroll = (event: Event) => {
      const target = event.target;
      if (
        !(target instanceof Element)
        || (!target.classList.contains("message-table-scroll")
          && !target.classList.contains("page-table-scroll"))
      ) {
        return;
      }
      if (typeof window === "undefined") {
        runMeasure();
        return;
      }
      if (scrollFrame) return;
      scrollFrame = window.requestAnimationFrame(() => {
        scrollFrame = 0;
        runMeasure();
      });
    };
    container.addEventListener("scroll", handleTableScroll, true);
    const stopScrollTracking = () => {
      container.removeEventListener("scroll", handleTableScroll, true);
      if (scrollFrame && typeof window !== "undefined") {
        window.cancelAnimationFrame(scrollFrame);
        scrollFrame = 0;
      }
    };

    if (typeof ResizeObserver === "undefined") {
      return () => {
        stopFontTracking();
        stopScrollTracking();
      };
    }

    let lastWidth = Math.round(container.getBoundingClientRect().width);
    const observer = new ResizeObserver((entries) => {
      const width = Math.round(entries[0]?.contentRect.width ?? container.getBoundingClientRect().width);
      if (Math.abs(width - lastWidth) <= 1) return;
      lastWidth = width;
      runMeasure();
    });
    observer.observe(container);
    return () => {
      stopFontTracking();
      stopScrollTracking();
      observer.disconnect();
    };
  }, [enabled, anchorSignature, bodyKey, containerRef]);

  const slotContextValue = useMemo<InlineCommentSlotContextValue | InlineCommentSlotRenderFn | undefined>(() => {
    if (!renderSlot) return undefined;
    if (!enabled || hostByCommentId.size === 0) return renderSlot;
    return {
      renderSlot,
      getPortalHost: (commentId: string) => hostByCommentId.get(commentId) ?? null,
      alignments: layout.alignments,
    };
  }, [enabled, hostByCommentId, layout.alignments, renderSlot]);

  const portals =
    enabled && renderSlot && hostByCommentId.size > 0
      ? matchedAnchors.map((anchor) => {
          const mountKey = anchor.stableKey ?? anchor.commentMessageId;
          const host = hostByCommentId.get(anchor.commentMessageId);
          if (!host) return null;
          return createPortal(
            renderSlot([anchor.commentMessageId], layout.alignments),
            host,
            mountKey,
          );
        })
      : null;

  return {
    visualLineBreaks: enabled && layout.lineBreaks.size > 0 ? layout.lineBreaks : undefined,
    slotContextValue,
    portals,
  };
}
