"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  MIN_OUTLINE_HEADINGS,
  resolveActiveOutlineEntryId,
  type DocumentOutlineEntry,
  type OutlineHeadingSample,
} from "./document-heading-outline-model";

const CLICK_HOLD_SETTLE_MS = 750;
const BOTTOM_CLAMP_TOLERANCE_PX = 2;

interface ClickHoldState {
  readonly entryId: string;
  readonly untilMs: number;
  settledScrollTop: number | null;
}

/**
 * Keeps the Table of Contents active item in permanent 1-to-1 sync with the
 * document scroll viewport (Channels and Pages alike):
 * - Scrolling up or down immediately highlights the section at the top reading line.
 * - Clicking a TOC entry highlights immediately and holds cleanly through smooth
 *   scrolls, off-window paginated seeks, or bottom-clamped (`maxScroll`) landings,
 *   releasing the instant the user scrolls manually or the heading reaches the top.
 */
export function useDocumentOutlineScrollSpy({
  entries,
  getScrollContainer,
  measureHeadings,
  getTopVisibleRowOrder,
  resyncKey,
}: {
  readonly entries: readonly DocumentOutlineEntry[];
  readonly getScrollContainer: () => HTMLElement | null;
  readonly measureHeadings: (container: HTMLElement) => readonly OutlineHeadingSample[];
  readonly getTopVisibleRowOrder?: (
    container: HTMLElement,
  ) => Pick<DocumentOutlineEntry, "position" | "sequence"> | null;
  readonly resyncKey?: string | number;
}): {
  readonly activeId: string | null;
  readonly notifyJumpToEntry: (entryId: string) => void;
} {
  const [activeId, setActiveId] = useState<string | null>(null);
  const clickHoldRef = useRef<ClickHoldState | null>(null);
  const entriesRef = useRef(entries);
  entriesRef.current = entries;
  const getScrollContainerRef = useRef(getScrollContainer);
  getScrollContainerRef.current = getScrollContainer;
  const measureHeadingsRef = useRef(measureHeadings);
  measureHeadingsRef.current = measureHeadings;
  const getTopVisibleRowOrderRef = useRef(getTopVisibleRowOrder);
  getTopVisibleRowOrderRef.current = getTopVisibleRowOrder;

  const syncFromViewport = useCallback(() => {
    const currentEntries = entriesRef.current;
    if (currentEntries.length < MIN_OUTLINE_HEADINGS) {
      setActiveId(null);
      return;
    }
    const container = getScrollContainerRef.current();
    if (!container) return;

    const mountedHeadings = measureHeadingsRef.current(container);
    const topVisibleRowOrder = getTopVisibleRowOrderRef.current?.(container) ?? null;
    const computedId = resolveActiveOutlineEntryId({
      entries: currentEntries,
      mountedHeadings,
      topVisibleRowOrder,
    });

    const hold = clickHoldRef.current;
    if (hold && currentEntries.some((entry) => entry.id === hold.entryId)) {
      if (computedId === hold.entryId) {
        // The clicked heading reached the reading line — release the hold seamlessly.
        clickHoldRef.current = null;
        setActiveId((prev) => (prev === computedId ? prev : computedId));
        return;
      }
      const now = Date.now();
      if (now < hold.untilMs) {
        setActiveId((prev) => (prev === hold.entryId ? prev : hold.entryId));
        return;
      }
      const maxScroll = Math.max(0, container.scrollHeight - container.clientHeight);
      const clampedAtBottom = maxScroll === 0 || container.scrollTop >= maxScroll - BOTTOM_CLAMP_TOLERANCE_PX;
      if (clampedAtBottom) {
        if (hold.settledScrollTop === null) {
          hold.settledScrollTop = container.scrollTop;
        }
        if (Math.abs(container.scrollTop - hold.settledScrollTop) <= BOTTOM_CLAMP_TOLERANCE_PX) {
          setActiveId((prev) => (prev === hold.entryId ? prev : hold.entryId));
          return;
        }
      }
      clickHoldRef.current = null;
    } else if (hold) {
      clickHoldRef.current = null;
    }

    setActiveId((prev) => (prev === computedId ? prev : computedId));
  }, []);

  const notifyJumpToEntry = useCallback((entryId: string) => {
    clickHoldRef.current = {
      entryId,
      untilMs: Date.now() + CLICK_HOLD_SETTLE_MS,
      settledScrollTop: null,
    };
    setActiveId(entryId);
  }, []);

  useEffect(() => {
    if (entries.length < MIN_OUTLINE_HEADINGS) {
      clickHoldRef.current = null;
      setActiveId(null);
      return;
    }

    let rafId: number | null = null;
    let postPaintTimer: ReturnType<typeof setTimeout> | null = null;
    let throttleTimer: ReturnType<typeof setTimeout> | null = null;
    let lastSyncedAt = 0;
    const SCROLL_SYNC_MIN_INTERVAL_MS = 48;

    // Schedule strictly post-paint (`rAF -> setTimeout(0)`) so reading heading
    // geometry during timeline scroll never forces a synchronous layout before
    // Blink's natural frame layout.
    const enqueuePostPaint = () => {
      if (rafId !== null || postPaintTimer !== null) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = null;
        postPaintTimer = setTimeout(() => {
          postPaintTimer = null;
          lastSyncedAt = typeof performance !== "undefined" ? performance.now() : Date.now();
          syncFromViewport();
        }, 0);
      });
    };

    const scheduleSync = () => {
      const now = typeof performance !== "undefined" ? performance.now() : Date.now();
      const elapsed = now - lastSyncedAt;
      if (elapsed >= SCROLL_SYNC_MIN_INTERVAL_MS) {
        if (throttleTimer !== null) {
          clearTimeout(throttleTimer);
          throttleTimer = null;
        }
        enqueuePostPaint();
        return;
      }
      if (throttleTimer === null) {
        throttleTimer = setTimeout(() => {
          throttleTimer = null;
          enqueuePostPaint();
        }, SCROLL_SYNC_MIN_INTERVAL_MS - elapsed);
      }
    };

    const onUserScrollGesture = () => {
      if (clickHoldRef.current) {
        clickHoldRef.current = null;
        enqueuePostPaint();
      }
    };

    const onKeyDown = (event: KeyboardEvent) => {
      if (
        event.key === "ArrowDown"
        || event.key === "ArrowUp"
        || event.key === "PageDown"
        || event.key === "PageUp"
        || event.key === "Home"
        || event.key === "End"
        || event.key === " "
      ) {
        onUserScrollGesture();
      }
    };

    let boundContainer: HTMLElement | null = null;
    let resizeObserver: ResizeObserver | null = null;
    let attachRafId: number | null = null;

    const attach = (container: HTMLElement) => {
      boundContainer = container;
      container.addEventListener("scroll", scheduleSync, { passive: true });
      container.addEventListener("wheel", onUserScrollGesture, { passive: true });
      container.addEventListener("touchstart", onUserScrollGesture, { passive: true });
      container.addEventListener("pointerdown", onUserScrollGesture, { passive: true });
      container.addEventListener("keydown", onKeyDown, { passive: true });
      // ResizeObserver already runs strictly post-layout before paint (0ms cached read).
      resizeObserver = typeof ResizeObserver !== "undefined" ? new ResizeObserver(syncFromViewport) : null;
      resizeObserver?.observe(container);
      enqueuePostPaint();
    };

    const initialContainer = getScrollContainerRef.current();
    if (initialContainer) {
      attach(initialContainer);
    } else {
      attachRafId = window.requestAnimationFrame(() => {
        attachRafId = null;
        const lateContainer = getScrollContainerRef.current();
        if (lateContainer) attach(lateContainer);
      });
    }

    return () => {
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      if (postPaintTimer !== null) clearTimeout(postPaintTimer);
      if (throttleTimer !== null) clearTimeout(throttleTimer);
      if (attachRafId !== null) window.cancelAnimationFrame(attachRafId);
      if (boundContainer) {
        boundContainer.removeEventListener("scroll", scheduleSync);
        boundContainer.removeEventListener("wheel", onUserScrollGesture);
        boundContainer.removeEventListener("touchstart", onUserScrollGesture);
        boundContainer.removeEventListener("pointerdown", onUserScrollGesture);
        boundContainer.removeEventListener("keydown", onKeyDown);
      }
      resizeObserver?.disconnect();
    };
  }, [entries.length, resyncKey, syncFromViewport]);

  return { activeId, notifyJumpToEntry };
}
