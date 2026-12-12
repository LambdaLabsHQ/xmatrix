"use client";

import { scrollPlanReadingCompensate, scrollPlanReadingScrollEvent } from "@xmatrix/core-mbt";
import { useCallback, useEffect, useMemo, useRef } from "react";

import { SCROLLING_MOVES_NO_ROWS } from "./timeline-scroll-rest";

/* The message a reader is looking at while an older page is prepended above
   it, and where on screen its content sat before the prepend.

   The virtualizer's own prepend compensation keeps rows in place relative to
   its list, but not against everything else that moves in the same commit:
   the header above the list (the older-history loader disappears on the last
   page) and the old first row itself (it loses its day divider once a
   same-day predecessor arrives). Rows the virtualizer renders above while the
   reader keeps scrolling shift the view again until it measures them. This
   anchor pins the text. */
interface ReadingAnchor {
  rowId: string;
  offset: number;
}

/* A settled prepend stops being corrected after this long without activity, so
   later growth (a new message, a late image) behaves like any other layout. */
const READING_ANCHOR_SETTLE_MS = 750;
/* Passive layout drift cannot keep an anchor alive indefinitely. Further
   reader input renews this bounded window, so it cannot expire mid-scroll on
   a slow renderer. The quiet timer still releases an ordinarily settled page. */
const READING_ANCHOR_MAX_MS = 10_000;
const USER_SCROLL_TAIL_MS = 200;

/* The row wrapper carries the anchor id; its message content is the last child
   before any transient `[data-live-insert-slot]` editor mounted beneath the row
   (and below any day divider the wrapper also renders). */
function readingRowContentElement(row: HTMLElement): HTMLElement {
  let child = row.lastElementChild as HTMLElement | null;
  while (child && typeof child.hasAttribute === "function" && child.hasAttribute("data-live-insert-slot")) {
    child = child.previousElementSibling as HTMLElement | null;
  }
  return child ?? row;
}

function readingAnchorContent(root: HTMLElement, rowId: string): HTMLElement | null {
  const row = root.ownerDocument.getElementById(rowId);
  if (!row || !root.contains(row)) return null;
  return readingRowContentElement(row);
}

interface ReadingFallbackAnchor {
  rowId: string;
  viewportTop: number;
  heldDocumentTop: number;
}

const READING_FALLBACK_ANCHOR_LIMIT = 6;

function captureReadingAnchorSnapshot(root: HTMLElement): {
  anchor: ReadingAnchor;
  fallbacks: ReadingFallbackAnchor[];
} | null {
  const rootRect = root.getBoundingClientRect();
  const rootTop = rootRect.top;
  const rootBottom = typeof rootRect.bottom === "number" ? rootRect.bottom : Number.POSITIVE_INFINITY;
  const scrollTop = root.scrollTop;
  const activeElement = root.ownerDocument?.activeElement as HTMLElement | null | undefined;
  const focusedRow = activeElement && typeof activeElement.closest === "function"
    ? activeElement.closest<HTMLElement>("[id^='message:']")
    : null;
  if (focusedRow && root.contains(focusedRow)) {
    const content = readingRowContentElement(focusedRow);
    const rect = content.getBoundingClientRect();
    if (rect.bottom > rootTop && rect.top < rootBottom) {
      return { anchor: { rowId: focusedRow.id, offset: rect.top - rootTop }, fallbacks: [] };
    }
  }
  let chosen: ReadingAnchor | null = null;
  let clippedFallback: ReadingAnchor | null = null;
  let clippedFallbackPrecedingCount = 0;
  const preceding: ReadingFallbackAnchor[] = [];
  for (const row of root.querySelectorAll<HTMLElement>("[id^='message:']")) {
    const content = readingRowContentElement(row);
    const rect = content.getBoundingClientRect();
    const offset = rect.top - rootTop;
    if (rect.bottom <= rootTop) {
      preceding.push({ rowId: row.id, viewportTop: rootTop + offset, heldDocumentTop: scrollTop + offset });
      continue;
    }
    if (rect.top >= rootTop - 1) {
      chosen = { rowId: row.id, offset };
      break;
    }
    if (!clippedFallback) {
      clippedFallback = { rowId: row.id, offset };
      clippedFallbackPrecedingCount = preceding.length;
    }
    preceding.push({ rowId: row.id, viewportTop: rootTop + offset, heldDocumentTop: scrollTop + offset });
  }
  const anchor = chosen ?? clippedFallback;
  if (!anchor) return null;
  const precedingEnd = chosen ? preceding.length : clippedFallbackPrecedingCount;
  const fallbacks: ReadingFallbackAnchor[] = [];
  for (let i = precedingEnd - 1; i >= 0 && fallbacks.length < READING_FALLBACK_ANCHOR_LIMIT; i -= 1) {
    fallbacks.push(preceding[i]!);
  }
  return { anchor, fallbacks };
}

function captureReadingAnchor(root: HTMLElement): ReadingAnchor | null {
  return captureReadingAnchorSnapshot(root)?.anchor ?? null;
}

/* Everything whose size places the timeline's rows. Border boxes, three layout
   levels down: the virtualizer's scroller, its viewport, and the header, list,
   and footer inside its visual layer. That layer does not consume a level.
   A list padding change (rows swapped for spacer) moves the rows without
   changing any content box. */
export function observeTimelineBoxes(root: Element, observer: ResizeObserver, depth = 3) {
  for (const child of root.children) {
    observer.observe(child, { box: "border-box" });
    const remaining = child.hasAttribute("data-timeline-rise-content") ? depth : depth - 1;
    if (remaining > 0) observeTimelineBoxes(child, observer, remaining);
  }
}

/* Where the anchor row's text sits below the timeline's top edge, or null once
   the virtualizer has taken the row out of the rendered window. */
function readingAnchorTop(root: HTMLElement, rowId: string): number | null {
  const content = readingAnchorContent(root, rowId);
  return content ? content.getBoundingClientRect().top - root.getBoundingClientRect().top : null;
}

function extractScrollByTop(arg0: unknown, arg1: unknown): number | null {
  if (typeof arg0 === "number") return typeof arg1 === "number" && Number.isFinite(arg1) ? arg1 : 0;
  if (arg0 && typeof arg0 === "object" && "top" in arg0) {
    const top = (arg0 as ScrollToOptions).top;
    return typeof top === "number" && Number.isFinite(top) ? top : 0;
  }
  return null;
}

type VirtuosoEchoBudget = {
  pending: number;
  until: number;
};

function clearVirtuosoEchoBudget(budget: VirtuosoEchoBudget) {
  budget.pending = 0;
  budget.until = -1;
}

function tryConsumeVirtuosoEcho(
  budget: VirtuosoEchoBudget,
  topDelta: number,
  now: number,
  isAnchorAtRest: () => boolean,
): boolean {
  if (now >= budget.until) {
    clearVirtuosoEchoBudget(budget);
    return false;
  }
  if (Math.abs(budget.pending) < 0.5 || Math.abs(topDelta) < 0.5) return false;
  if (Math.sign(topDelta) !== Math.sign(budget.pending)) return false;
  if (Math.abs(topDelta) > Math.abs(budget.pending) + 2) return false;
  if (!isAnchorAtRest()) return false;
  budget.pending -= topDelta;
  if (Math.abs(budget.pending) < 0.5) clearVirtuosoEchoBudget(budget);
  return true;
}

/* Intercepts `root.scrollBy` (which only react-virtuoso calls on the timeline
   scroll root) so duplicate virtualizer echoes for a layout shift this anchor
   already compensated are suppressed synchronously before they touch scrollTop
   or paint a single-frame flash. */
function interceptVirtuosoEchoScrollBy(
  root: HTMLElement,
  shouldSuppress: (topDelta: number) => boolean,
): () => void {
  if (typeof root.scrollBy !== "function") return () => {};
  const hasOwn = Object.prototype.hasOwnProperty.call(root, "scrollBy");
  const original = root.scrollBy;
  const wrapped: typeof root.scrollBy = function scrollByWithEchoGuard(this: Element, ...args: unknown[]) {
    const topDelta = extractScrollByTop(args[0], args[1]);
    if (topDelta !== null && shouldSuppress(topDelta)) return;
    return (original as (...a: unknown[]) => void).apply(this, args);
  };
  root.scrollBy = wrapped;
  return () => {
    if (root.scrollBy !== wrapped) return;
    if (hasOwn) root.scrollBy = original;
    else delete (root as { scrollBy?: typeof root.scrollBy }).scrollBy;
  };
}

/* Calls `onLayout` before paint after anything that can move the anchor row:
   a resize of the timeline's boxes or the row, and a commit that swaps the
   virtualizer's margin or padding without changing any observed border box.
   In `"reading"` mode, observes at the item-list depth (not shallower scroller
   wrappers) and skips childList/characterData mutations so Virtuoso's own
   ResizeObserver runs first in the same frame whenever possible. */
function followTimelineLayout(
  root: HTMLElement,
  rowId: string,
  onLayout: () => void,
  mode: "full" | "reading" = "full",
): () => void {
  const observer = new ResizeObserver(onLayout);
  const row = root.ownerDocument.getElementById(rowId);
  let mutations: MutationObserver | null = null;
  if (mode === "full") {
    observeTimelineBoxes(root, observer);
    mutations = new MutationObserver(onLayout);
    mutations.observe(root, {
      subtree: true,
      childList: true,
      attributes: true,
      attributeFilter: ["style"],
    });
  } else {
    const list = typeof root.querySelector === "function"
      ? root.querySelector<HTMLElement>("[data-testid='virtuoso-item-list']")
      : null;
    if (list) {
      observer.observe(root, { box: "border-box" });
      const container = list.parentElement;
      if (container) {
        for (const child of container.children) observer.observe(child, { box: "border-box" });
      } else {
        observer.observe(list, { box: "border-box" });
      }
      mutations = new MutationObserver(onLayout);
      mutations.observe(list, { attributes: true, attributeFilter: ["style"] });
    } else {
      observer.observe(root, { box: "border-box" });
      observeTimelineBoxes(root, observer);
    }
  }
  if (row && root.contains(row)) observer.observe(row, { box: "border-box" });
  return () => {
    observer.disconnect();
    mutations?.disconnect();
  };
}

/**
 * Keeps the reader's message fixed on screen across a history prepend.
 *
 * `snapshot` must be called while the DOM still shows the pre-prepend layout
 * (during render). `apply` is called from the commit's layout effect; from
 * then on every resize of the timeline content is followed, before paint, by a
 * scroll correction that puts the anchor back, while the reader's own
 * scrolling moves where it is held. An explicit jump, a channel switch, or a
 * quiet period releases it.
 */
export function useTimelineReadingAnchor(root: HTMLElement | null) {
  const pendingRef = useRef<{ key: unknown; anchor: ReadingAnchor } | null>(null);
  const pendingHeaderShiftRef = useRef<{ key: unknown; anchor: ReadingAnchor } | null>(null);
  const activeUncorrectedAnchorRef = useRef<ReadingAnchor | null>(null);
  const activeSyncBaselineRef = useRef<((appliedDelta: number, clamped: boolean) => void) | null>(null);
  const releaseRef = useRef<(() => void) | null>(null);
  const readingReleaseRef = useRef<(() => void) | null>(null);
  const readingReconcileRef = useRef<(() => void) | null>(null);
  const readingSyncBaselineRef = useRef<(() => void) | null>(null);
  const readingDesiredRef = useRef(false);
  const userInputUntilRef = useRef(-1);

  const stopReadingStabilizer = useCallback(() => {
    readingReleaseRef.current?.();
    readingReleaseRef.current = null;
    readingReconcileRef.current = null;
    readingSyncBaselineRef.current = null;
  }, []);

  const startReadingStabilizer = useCallback(() => {
    if (!root || !readingDesiredRef.current || releaseRef.current !== null || readingReleaseRef.current !== null) return;
    let state: {
      rowId: string;
      viewportTop: number;
      heldScrollTop: number;
      heldDocumentTop: number;
      heldRootTop: number;
      fallbacks: ReadingFallbackAnchor[];
    } | null = null;
    let pointerHeld = false;
    let touchHeld = false;
    let scrollingUp = false;
    let lastObservedScrollTop = root.scrollTop;
    let idleRecaptureTimer: ReturnType<typeof setTimeout> | null = null;
    /* If this stabilizer compensates a layout shift before Virtuoso's own
       ResizeObserver runs `scrollBy` for that exact same height change, record
       the correction briefly so Virtuoso's duplicate echo in the same frame is
       cancelled without ever fighting user scrolling. */
    const echoBudget: VirtuosoEchoBudget = { pending: 0, until: -1 };
    // Tracks Virtuoso's own `scrollBy` calls while the reader is at rest so an
    // over/under-compensated `scrollBy` (e.g. a row above grows while another
    // unmeasured row swaps height in the same frame) is corrected back to 0px
    // drift instead of being mistaken for intentional reader scrolling.
    const virtuosoScrollBy: VirtuosoEchoBudget = { pending: 0, until: -1 };

    const isUserScrolling = (now: number) => pointerHeld || touchHeld || now < userInputUntilRef.current;

    const clearVirtuosoEcho = () => clearVirtuosoEchoBudget(echoBudget);
    const clearVirtuosoScrollBy = () => clearVirtuosoEchoBudget(virtuosoScrollBy);

    const clearIdleRecapture = () => {
      if (idleRecaptureTimer !== null) {
        clearTimeout(idleRecaptureTimer);
        idleRecaptureTimer = null;
      }
    };

    const captureCurrent = () => {
      clearIdleRecapture();
      clearVirtuosoScrollBy();
      const snapshot = captureReadingAnchorSnapshot(root);
      if (!snapshot) {
        state = null;
        return null;
      }
      const rootTop = root.getBoundingClientRect().top;
      lastObservedScrollTop = root.scrollTop;
      state = {
        rowId: snapshot.anchor.rowId,
        viewportTop: rootTop + snapshot.anchor.offset,
        heldScrollTop: root.scrollTop,
        heldDocumentTop: root.scrollTop + snapshot.anchor.offset,
        heldRootTop: rootTop,
        fallbacks: snapshot.fallbacks,
      };
      return state;
    };

    /* Defer expensive full-DOM anchor scans (`querySelectorAll` + `getBoundingClientRect`)
       until active upward / iOS scrolling goes quiet, rather than thrashing layout at 120Hz. */
    const scheduleIdleRecapture = (now: number) => {
      state = null;
      clearIdleRecapture();
      const remaining = Math.ceil(userInputUntilRef.current - now);
      const delay = pointerHeld || touchHeld ? USER_SCROLL_TAIL_MS : Math.max(1, remaining + 2);
      idleRecaptureTimer = setTimeout(() => {
        idleRecaptureTimer = null;
        if (!readingDesiredRef.current || releaseRef.current !== null) return;
        const t = performance.now();
        if (isUserScrolling(t)) {
          scheduleIdleRecapture(t);
          return;
        }
        scrollingUp = false;
        captureCurrent();
      }, delay);
    };

    const inspectAnchor = () => {
      if (!state) {
        captureCurrent();
        return null;
      }
      let relativeTop = readingAnchorTop(root, state.rowId);
      if (relativeTop === null && state.fallbacks.length > 0) {
        for (let i = 0; i < state.fallbacks.length; i += 1) {
          const fallback = state.fallbacks[i]!;
          const fallbackTop = readingAnchorTop(root, fallback.rowId);
          if (fallbackTop !== null) {
            state.rowId = fallback.rowId;
            state.viewportTop = fallback.viewportTop;
            state.heldDocumentTop = fallback.heldDocumentTop;
            state.fallbacks = state.fallbacks.slice(i + 1);
            relativeTop = fallbackTop;
            break;
          }
        }
      }
      if (relativeTop === null) {
        captureCurrent();
        return null;
      }
      const rootTop = root.getBoundingClientRect().top;
      const viewportTop = rootTop + relativeTop;
      const scrollDelta = root.scrollTop - state.heldScrollTop;
      const docTop = root.scrollTop + relativeTop;
      const docTopDelta = docTop - state.heldDocumentTop;
      const rootTopDelta = rootTop - state.heldRootTop;
      const layoutDelta = docTopDelta + rootTopDelta;
      return { viewportTop, rootTop, docTop, docTopDelta, rootTopDelta, scrollDelta, layoutDelta };
    };

    const settleHeldState = (rowId: string) => {
      const settledTop = readingAnchorTop(root, rowId);
      if (settledTop === null || !state) {
        captureCurrent();
        return;
      }
      const settledRootTop = root.getBoundingClientRect().top;
      lastObservedScrollTop = root.scrollTop;
      clearVirtuosoScrollBy();
      state.heldScrollTop = root.scrollTop;
      state.heldRootTop = settledRootTop;
      state.heldDocumentTop = root.scrollTop + settledTop;
    };

    const applyEchoCancellation = (echo: number) => {
      if (!state) return;
      root.scrollTop -= echo;
      echoBudget.pending -= echo;
      if (Math.abs(echoBudget.pending) < 0.5) clearVirtuosoEcho();
      settleHeldState(state.rowId);
    };

    const compensate = () => {
      if (!readingDesiredRef.current || releaseRef.current !== null) return;
      const now = performance.now();
      if (now >= echoBudget.until) clearVirtuosoEcho();
      if (now >= virtuosoScrollBy.until) clearVirtuosoScrollBy();
      const userScrolling = isUserScrolling(now);
      // During active upward scrolling (on both Desktop and iOS) Virtuoso's own
      // above-viewport compensation already owns `scrollBy`. Writing `scrollTop`
      // here would double-compensate the same unmeasured row and snap the reader
      // back toward the tail; defer anchor recapture until scrolling settles.
      const deferToVirtualizer = userScrolling && (SCROLLING_MOVES_NO_ROWS || scrollingUp);
      if (deferToVirtualizer) {
        clearVirtuosoEcho();
        clearVirtuosoScrollBy();
        scheduleIdleRecapture(now);
        return;
      }
      const sample = inspectAnchor();
      if (!sample || !state) return;
      const viewportDrift = sample.viewportTop - state.viewportTop;
      const virtuosoScrollByMatched =
        !userScrolling
        && Math.abs(virtuosoScrollBy.pending) >= 0.5
        && Math.abs(sample.scrollDelta - virtuosoScrollBy.pending) <= 2;
      // Virtuoso's `scrollBy` only compensates in-list growth (`docTopDelta`), never an external
      // container-top shift (`rootTopDelta`, e.g. top-slot banner collapsing), and may over/under-
      // shoot when another row above swaps height in the same frame. When `scrollDelta` came from
      // Virtuoso while at rest, plan directly against the residual `viewportDrift`.
      const virtuosoMatchedDocWithRootShift =
        !userScrolling
        && Math.abs(sample.docTopDelta) >= 0.5
        && Math.abs(sample.scrollDelta - sample.docTopDelta) <= 2
        && Math.abs(sample.rootTopDelta) >= 0.5;
      const virtuosoResidualOnly = virtuosoMatchedDocWithRootShift || (virtuosoScrollByMatched && Math.abs(viewportDrift) >= 0.5);
      const plan = scrollPlanReadingCompensate({
        layoutDelta: virtuosoResidualOnly ? viewportDrift : sample.layoutDelta,
        scrollDelta: virtuosoResidualOnly ? 0 : sample.scrollDelta,
        viewportDrift,
        isUserScrolling: userScrolling,
        noWriteDuringScroll: SCROLLING_MOVES_NO_ROWS || scrollingUp,
        pendingEcho: echoBudget.pending,
      });

      switch (plan.action) {
        case "noop":
          if ((SCROLLING_MOVES_NO_ROWS || scrollingUp) && userScrolling) clearVirtuosoEcho();
          return;
        case "capture_current":
          clearVirtuosoEcho();
          captureCurrent();
          return;
        case "cancel_echo":
          applyEchoCancellation(plan.correction);
          return;
        case "apply_correction":
          root.scrollTop += plan.correction;
          if (plan.recordEcho && !virtuosoResidualOnly) {
            // Virtuoso can only echo in-list growth (`docTopDelta`), never external `rootTopDelta`.
            const echoable =
              Math.sign(sample.docTopDelta) === Math.sign(plan.correction)
                ? Math.sign(plan.correction) * Math.min(Math.abs(plan.correction), Math.abs(sample.docTopDelta))
                : 0;
            if (Math.abs(echoable) >= 0.5) {
              echoBudget.pending += echoable;
              echoBudget.until = now + 200;
            }
          } else {
            clearVirtuosoEcho();
          }
          if (plan.captureAfter) {
            captureCurrent();
            return;
          }
          settleHeldState(state.rowId);
          return;
        case "update_baseline":
          lastObservedScrollTop = root.scrollTop;
          clearVirtuosoScrollBy();
          state.heldScrollTop = root.scrollTop;
          state.heldRootTop = sample.rootTop;
          state.heldDocumentTop = sample.docTop;
          return;
      }
    };

    const onScroll = () => {
      if (!readingDesiredRef.current || releaseRef.current !== null) return;
      const now = performance.now();
      const currentScrollTop = root.scrollTop;
      const deltaFromLast = currentScrollTop - lastObservedScrollTop;
      lastObservedScrollTop = currentScrollTop;
      if (now >= echoBudget.until) clearVirtuosoEcho();
      if (now >= virtuosoScrollBy.until) clearVirtuosoScrollBy();
      const userScrolling = isUserScrolling(now);
      // Only infer direction from scrollTop delta when we don't already have an
      // active upward user gesture — otherwise Virtuoso's own positive `scrollBy`
      // compensation during upward scrolling would falsely flip `scrollingUp` off.
      if (deltaFromLast <= -0.5) scrollingUp = true;
      else if (deltaFromLast >= 0.5 && !(userScrolling && scrollingUp)) scrollingUp = false;
      if (userScrolling) {
        userInputUntilRef.current = Math.max(userInputUntilRef.current, now + USER_SCROLL_TAIL_MS);
        if (SCROLLING_MOVES_NO_ROWS || scrollingUp) {
          clearVirtuosoEcho();
          clearVirtuosoScrollBy();
          scheduleIdleRecapture(now);
          return;
        }
      }
      const sample = inspectAnchor();
      if (!sample || !state) return;
      if (
        !userScrolling
        && Math.abs(virtuosoScrollBy.pending) >= 0.5
        && Math.abs(sample.scrollDelta - virtuosoScrollBy.pending) <= 2
      ) {
        const viewportDrift = sample.viewportTop - state.viewportTop;
        if (Math.abs(viewportDrift) >= 0.5) {
          root.scrollTop += viewportDrift;
        }
        clearVirtuosoEcho();
        settleHeldState(state.rowId);
        return;
      }
      const plan = scrollPlanReadingScrollEvent({
        layoutDelta: sample.layoutDelta,
        scrollDelta: sample.scrollDelta,
        isUserScrolling: userScrolling,
        pendingEcho: echoBudget.pending,
      });

      switch (plan.action) {
        case "noop":
          return;
        case "cancel_echo":
          applyEchoCancellation(plan.correction);
          return;
        case "capture_current":
          clearVirtuosoEcho();
          captureCurrent();
          return;
        case "settle_held":
          clearVirtuosoEcho();
          settleHeldState(state.rowId);
          return;
      }
    };

    const onUserInput = (event: Event) => {
      if (event.type === "pointermove" && (event as PointerEvent).buttons === 0) return;
      if (event.type === "pointerdown") pointerHeld = true;
      if (event.type === "touchstart" || event.type === "touchmove") touchHeld = true;
      if (event.type === "wheel") {
        const dy = (event as WheelEvent).deltaY;
        if (typeof dy === "number" && dy !== 0) scrollingUp = dy < 0;
      } else if (event.type === "keydown") {
        const key = (event as KeyboardEvent).key;
        if (key === "ArrowUp" || key === "PageUp" || key === "Home") scrollingUp = true;
        else if (key === "ArrowDown" || key === "PageDown" || key === "End" || key === " ") scrollingUp = false;
      }
      clearVirtuosoEcho();
      clearVirtuosoScrollBy();
      userInputUntilRef.current = Math.max(userInputUntilRef.current, performance.now() + USER_SCROLL_TAIL_MS);
    };
    const onPointerRelease = () => {
      if (!pointerHeld) return;
      pointerHeld = false;
      userInputUntilRef.current = Math.max(userInputUntilRef.current, performance.now() + USER_SCROLL_TAIL_MS);
    };
    const onTouchRelease = (event: Event) => {
      if (!touchHeld) return;
      const touches = (event as TouchEvent).touches;
      if (touches && touches.length > 0) return;
      touchHeld = false;
      userInputUntilRef.current = Math.max(userInputUntilRef.current, performance.now() + USER_SCROLL_TAIL_MS);
    };

    const initial = captureCurrent();
    const stopScrollByGuard = interceptVirtuosoEchoScrollBy(root, (topDelta) => {
      if (!readingDesiredRef.current || releaseRef.current !== null || !state) return false;
      const now = performance.now();
      if (isUserScrolling(now)) return false;
      const anchorState = state;
      const suppressed = tryConsumeVirtuosoEcho(echoBudget, topDelta, now, () => {
        const relativeTop = readingAnchorTop(root, anchorState.rowId);
        if (relativeTop === null) return false;
        const viewportTop = root.getBoundingClientRect().top + relativeTop;
        // Only suppress when the anchor already sits at its held viewport position.
        return Math.abs(viewportTop - anchorState.viewportTop) <= 2;
      });
      if (!suppressed && Math.abs(topDelta) >= 0.5) {
        if (now >= virtuosoScrollBy.until) clearVirtuosoScrollBy();
        virtuosoScrollBy.pending += topDelta;
        virtuosoScrollBy.until = now + 200;
      }
      return suppressed;
    });
    const stopFollowing = followTimelineLayout(root, initial?.rowId ?? "", compensate, "reading");
    root.addEventListener("scroll", onScroll, { passive: true, capture: true });
    const inputEvents = ["wheel", "touchstart", "touchmove", "keydown", "pointerdown"] as const;
    for (const event of inputEvents) root.addEventListener(event, onUserInput, { passive: true });
    const ownerWindow = root.ownerDocument?.defaultView;
    ownerWindow?.addEventListener("pointerup", onPointerRelease, { passive: true });
    ownerWindow?.addEventListener("pointercancel", onPointerRelease, { passive: true });
    ownerWindow?.addEventListener("touchend", onTouchRelease, { passive: true });
    ownerWindow?.addEventListener("touchcancel", onTouchRelease, { passive: true });

    readingReconcileRef.current = compensate;
    readingSyncBaselineRef.current = () => {
      clearVirtuosoEcho();
      clearVirtuosoScrollBy();
      if (state) {
        const settledTop = readingAnchorTop(root, state.rowId);
        if (settledTop !== null) {
          const settledRootTop = root.getBoundingClientRect().top;
          lastObservedScrollTop = root.scrollTop;
          state.viewportTop = settledRootTop + settledTop;
          state.heldScrollTop = root.scrollTop;
          state.heldRootTop = settledRootTop;
          state.heldDocumentTop = root.scrollTop + settledTop;
          return;
        }
      }
      captureCurrent();
    };
    readingReleaseRef.current = () => {
      clearIdleRecapture();
      stopScrollByGuard();
      stopFollowing();
      root.removeEventListener("scroll", onScroll, true);
      for (const event of inputEvents) root.removeEventListener(event, onUserInput);
      ownerWindow?.removeEventListener("pointerup", onPointerRelease);
      ownerWindow?.removeEventListener("pointercancel", onPointerRelease);
      ownerWindow?.removeEventListener("touchend", onTouchRelease);
      ownerWindow?.removeEventListener("touchcancel", onTouchRelease);
    };
  }, [root]);

  const clearActiveAnchor = useCallback(() => {
    releaseRef.current?.();
    releaseRef.current = null;
  }, []);

  const release = useCallback(() => {
    clearActiveAnchor();
    if (readingDesiredRef.current) startReadingStabilizer();
  }, [clearActiveAnchor, startReadingStabilizer]);

  const setReadingMode = useCallback((active: boolean) => {
    readingDesiredRef.current = active;
    if (!active) {
      stopReadingStabilizer();
      return;
    }
    if (releaseRef.current === null) startReadingStabilizer();
  }, [startReadingStabilizer, stopReadingStabilizer]);

  const reconcile = useCallback(() => {
    readingReconcileRef.current?.();
  }, []);

  const snapshot = useCallback((key: unknown) => {
    if (!root) return;
    if (pendingRef.current?.key === key) return;
    // Preserve an uncorrected anchor from a back-to-back prepend whose virtualizer
    // shift has not landed yet, instead of re-capturing the unshifted top row.
    const anchor = activeUncorrectedAnchorRef.current ?? captureReadingAnchor(root);
    pendingRef.current = anchor ? { key, anchor } : null;
  }, [root]);

  const snapshotHeaderShift = useCallback((key: unknown) => {
    if (!root) return;
    if (pendingHeaderShiftRef.current?.key === key) return;
    const anchor = captureReadingAnchor(root);
    pendingHeaderShiftRef.current = anchor ? { key, anchor } : null;
  }, [root]);

  /**
   * Synchronously absorbs a header-only height change (e.g. an in-place older
   * messages skeleton mounting or unmounting without a Virtuoso item prepend)
   * inside `useLayoutEffect` before paint so visible rows stay pinned to 0px
   * drift without polluting Virtuoso's echo budget.
   */
  const applyHeaderShift = useCallback((key: unknown): number => {
    const pending = pendingHeaderShiftRef.current;
    pendingHeaderShiftRef.current = null;
    if (!root || !pending || pending.key !== key) return 0;
    const afterTop = readingAnchorTop(root, pending.anchor.rowId);
    if (afterTop === null) return 0;
    const drift = afterTop - pending.anchor.offset;
    if (Math.abs(drift) < 0.5) return 0;
    const before = root.scrollTop;
    root.scrollTop += drift;
    const applied = root.scrollTop - before;
    const clamped = Math.abs(drift - applied) >= 1;
    activeSyncBaselineRef.current?.(applied, clamped);
    readingSyncBaselineRef.current?.();
    return applied;
  }, [root]);

  const apply = useCallback((
    key: unknown,
    options?: {
      resolveRowId?: (rowId: string) => string;
      onMissingAnchor?: (rowId: string, offset: number) => void;
      expectedHeaderShrinkPx?: number;
    },
  ) => {
    const pending = pendingRef.current;
    pendingRef.current = null;
    pendingHeaderShiftRef.current = null;
    if (!root || !pending || pending.key !== key) return;
    stopReadingStabilizer();
    clearActiveAnchor();

    const rowId = options?.resolveRowId ? options.resolveRowId(pending.anchor.rowId) : pending.anchor.rowId;
    const onMissingAnchor = options?.onMissingAnchor;
    let pendingHeaderShrinkPx =
      typeof options?.expectedHeaderShrinkPx === "number" && options.expectedHeaderShrinkPx > 0
        ? options.expectedHeaderShrinkPx
        : 0;
    let { offset } = pending.anchor;
    activeUncorrectedAnchorRef.current = { rowId, offset };
    const startedAt = performance.now();
    let lastActivityAt = startedAt;
    let lastInputAt = startedAt;
    let corrected = false;
    let missingAnchorNotified = false;
    let scrollingUp = false;
    let settleTimer: ReturnType<typeof setTimeout> | null = null;
    let settleFrame: number | null = null;
    let inputNeedsPaint = false;
    let deadlineTimer: ReturnType<typeof setTimeout> | null = null;

    const anchorTop = () => readingAnchorTop(root, rowId);

    /* Where the timeline was scrolled when the anchor was last known to be in
       place. A scroll event's difference from it is the reader's own movement
       since the last frame; anything else the anchor moved is drift. */
    let heldScrollTop = root.scrollTop;
    let inputScrollTop: number | null = null;
    let inputDocTop: number | null = null;
    /* If this anchor compensates a layout shift before Virtuoso's own delayed
       `scrollBy` runs for that same height change, record the correction
       briefly so Virtuoso's duplicate echo is cancelled instead of being
       mistaken for reader scrolling. Cleared immediately on any reader input. */
    const PREPEND_VIRTUOSO_ECHO_MS = READING_ANCHOR_MAX_MS;
    const echoBudget: VirtuosoEchoBudget = { pending: 0, until: -1 };
    const clearVirtuosoEcho = () => clearVirtuosoEchoBudget(echoBudget);
    const deferUpwardScrollToVirtualizer = (now: number) =>
      corrected && !SCROLLING_MOVES_NO_ROWS && scrollingUp && now < userInputUntilRef.current;
    const hold = (top: number, expected: number, recordEcho = false): boolean => {
      const drift = top - expected;
      offset = expected;
      let fullyApplied = true;
      if (Math.abs(drift) >= 0.5) {
        const before = root.scrollTop;
        root.scrollTop += drift;
        const applied = root.scrollTop - before;
        fullyApplied = Math.abs(drift - applied) < 1;
        if (recordEcho && Math.abs(applied) >= 0.5) {
          // When an in-place older skeleton or underfilled top spacer shrinks in
          // the same commit as a Virtuoso prepend, `applied` is `itemsHeight - shrink`
          // while Virtuoso's delayed `scrollBy` echo still equals `itemsHeight`.
          const shrinkCarry = applied > 0 && pendingHeaderShrinkPx > 0 ? pendingHeaderShrinkPx : 0;
          if (shrinkCarry > 0) pendingHeaderShrinkPx = 0;
          echoBudget.pending += applied + shrinkCarry;
          echoBudget.until = performance.now() + PREPEND_VIRTUOSO_ECHO_MS;
        }
        // Our correction is not the native input movement still to come.
        if (inputScrollTop !== null) inputScrollTop += applied;
        if (inputDocTop !== null) inputDocTop += applied;
        lastActivityAt = performance.now();
      } else if (recordEcho && pendingHeaderShrinkPx >= 0.5) {
        // When the top spacer absorbed 100% of a prepend (`drift === 0`), still arm
        // Virtuoso's echo budget so its delayed `scrollBy(itemsHeight)` does not jump
        // scrollTop by +1px/+Npx on the next frame.
        echoBudget.pending += pendingHeaderShrinkPx;
        echoBudget.until = performance.now() + PREPEND_VIRTUOSO_ECHO_MS;
        pendingHeaderShrinkPx = 0;
      }
      heldScrollTop = root.scrollTop;
      return fullyApplied;
    };

    // Input can move the scroller before its queued scroll event is delivered.
    // A layout correction in that gap must credit the reader's movement first.
    const followInput = () => {
      // A mutation can run before the browser's wheel default action. Keep
      // waiting when nothing moved, or when layout and scroll compensated
      // each other and the text stayed put.
      if (inputScrollTop === null || root.scrollTop === inputScrollTop) return;
      const top = anchorTop();
      if (top !== null && Math.abs(top - offset) < 0.5) {
        inputScrollTop = root.scrollTop;
        inputDocTop = root.scrollTop + top;
        heldScrollTop = root.scrollTop;
        return;
      }
      const scrollDelta = root.scrollTop - inputScrollTop;
      const docDelta = top !== null && inputDocTop !== null
        ? (root.scrollTop + top) - inputDocTop
        : 0;
      // Subtract layout growth above the anchor from scrollDelta so Virtuoso's
      // prepend `scrollBy` is never mistaken for downward reader scrolling even
      // when header height changes or `marginTop` was already applied before wheel input.
      let userDelta = scrollDelta - docDelta;
      if (scrollingUp && scrollDelta > 0 && userDelta > 0) userDelta = 0;
      offset -= userDelta;
      inputScrollTop = null;
      inputDocTop = null;
      heldScrollTop = root.scrollTop;
    };
    const onInput = (event: Event) => {
      if (event.type === "pointermove" && (event as PointerEvent).buttons === 0) return;
      const now = performance.now();
      if (SCROLLING_MOVES_NO_ROWS) {
        clearVirtuosoEcho();
        userInputUntilRef.current = Math.max(userInputUntilRef.current, now + USER_SCROLL_TAIL_MS);
        release();
        return;
      }
      if (event.type === "wheel") {
        const dy = (event as WheelEvent).deltaY;
        if (typeof dy === "number" && dy !== 0) {
          scrollingUp = dy < 0;
          userInputUntilRef.current = Math.max(userInputUntilRef.current, now + USER_SCROLL_TAIL_MS);
        }
      } else if (event.type === "keydown") {
        const key = (event as KeyboardEvent).key;
        if (key === "ArrowUp" || key === "PageUp" || key === "Home") {
          scrollingUp = true;
          userInputUntilRef.current = Math.max(userInputUntilRef.current, now + USER_SCROLL_TAIL_MS);
        } else if (key === "ArrowDown" || key === "PageDown" || key === "End" || key === " ") {
          scrollingUp = false;
        }
      }
      // Upward scrolling defers positive row-growth compensation to Virtuoso's own
      // above-viewport `scrollBy`. Keep negative shrink echoes (already compensated
      // synchronously by `correctLayout`) and downward-scroll echoes intact so
      // `stopScrollByGuard` still suppresses Virtuoso's delayed duplicate `scrollBy`
      // echoes (while `isAnchorAtRest()` allows legitimate new layout compensations).
      if (scrollingUp && echoBudget.pending > 0) clearVirtuosoEcho();
      followInput();
      inputScrollTop = root.scrollTop;
      const currentTop = anchorTop();
      inputDocTop = currentTop !== null ? root.scrollTop + currentTop : null;
      lastActivityAt = now;
      lastInputAt = lastActivityAt;
      inputNeedsPaint = true;
      if (deadlineTimer !== null) clearTimeout(deadlineTimer);
      deadlineTimer = setTimeout(release, READING_ANCHOR_MAX_MS);
      // Credit movement at the end of the input task, before the virtualizer
      // can mix its own compensated scroll into the queued scroll event.
      queueMicrotask(() => {
        if (inputScrollTop !== null && root.scrollTop !== inputScrollTop) followInput();
      });
    };

    const releaseIfMobileScrolled = () => {
      if (!SCROLLING_MOVES_NO_ROWS || root.scrollTop === heldScrollTop) return false;
      userInputUntilRef.current = Math.max(userInputUntilRef.current, performance.now() + USER_SCROLL_TAIL_MS);
      release();
      return true;
    };

    /* ResizeObserver callbacks run after layout and before paint, and after
       the virtualizer's own animation-frame scroll adjustments, so the
       correction always has the last word in the frame the reader sees. */
    const correctLayout = () => {
      if (releaseIfMobileScrolled()) return;
      const now = performance.now();
      if (now - lastInputAt > READING_ANCHOR_MAX_MS) {
        release();
        return;
      }
      const top = anchorTop();
      if (top === null) {
        if (!corrected && !missingAnchorNotified && onMissingAnchor) {
          missingAnchorNotified = true;
          onMissingAnchor(rowId, offset);
          return;
        }
        release();
        return;
      }
      // Stable text can still be followed by another slow virtualizer measure.
      // Release only after the layout and the reader have both gone quiet.
      lastActivityAt = now;
      followInput();
      if (deferUpwardScrollToVirtualizer(now) && top > offset) {
        clearVirtuosoEcho();
        offset = top;
        heldScrollTop = root.scrollTop;
        inputScrollTop = null;
        inputDocTop = null;
        return;
      }
      const fullyApplied = hold(top, offset, true);
      if (fullyApplied || top >= offset) {
        corrected = true;
        activeUncorrectedAnchorRef.current = null;
      }
    };
    const stopScrollByGuard = interceptVirtuosoEchoScrollBy(root, (topDelta) => {
      if (!corrected) return false;
      const now = performance.now();
      return tryConsumeVirtuosoEcho(echoBudget, topDelta, now, () => {
        followInput();
        const top = anchorTop();
        if (top === null) return false;
        const unhandledScroll = root.scrollTop - heldScrollTop;
        return Math.abs((top - offset) + unhandledScroll) <= 2;
      });
    });
    const stopFollowing = followTimelineLayout(root, rowId, correctLayout, "reading");

    /* The reader keeps scrolling while the page settles. Their scroll moves
       the anchor on purpose, so the held place follows it; the virtualizer
       may re-render rows above in the same event, which is drift. Only after
       the first correction: until then the layout still carries the drift the
       prepend introduced. */
    const onScroll = () => {
      // The anchor's own correction leaves the timeline where it was held.
      // Where a scroll mid-flick blanks the screen, the anchor holds only
      // until someone else scrolls (see timeline-scroll-rest).
      if (releaseIfMobileScrolled()) return;
      const now = performance.now();
      if (now >= echoBudget.until) clearVirtuosoEcho();
      if (root.scrollTop !== heldScrollTop) lastActivityAt = now;
      if (!corrected) return;
      if (deferUpwardScrollToVirtualizer(now)) {
        const top = anchorTop();
        if (top === null) {
          release();
          return;
        }
        offset = top;
        heldScrollTop = root.scrollTop;
        inputScrollTop = null;
        inputDocTop = null;
        return;
      }
      followInput();
      const top = anchorTop();
      if (top === null) {
        release();
        return;
      }
      const scrollDelta = root.scrollTop - heldScrollTop;
      const isVirtuosoEcho =
        now >= userInputUntilRef.current &&
        inputScrollTop === null &&
        tryConsumeVirtuosoEcho(echoBudget, scrollDelta, now, () => Math.abs((top - offset) + scrollDelta) <= 2);
      if (isVirtuosoEcho) {
        root.scrollTop -= scrollDelta;
        heldScrollTop = root.scrollTop;
        return;
      }
      // A virtualizer scroll that compensates its layout leaves the text in
      // place (or moves it by only the reader's own scroll when both land in
      // the same frame). Never treat the virtualizer's share of `scrollDelta`
      // as reader scrolling when `onScroll` runs before `correctLayout`.
      const layoutDelta = scrollDelta + (top - offset);
      const virtualizerIncluded =
        Math.abs(layoutDelta) >= 0.5 &&
        Math.sign(scrollDelta) === Math.sign(layoutDelta) &&
        Math.abs(scrollDelta) >= Math.abs(layoutDelta) - 0.5;
      const expected = Math.abs(top - offset) < 0.5
        ? offset
        : virtualizerIncluded
          ? top
          : offset - scrollDelta;
      hold(top, expected, !virtualizerIncluded && Math.abs(top - expected) >= 0.5);
    };
    root.addEventListener("scroll", onScroll, { passive: true, capture: true });
    const inputEvents = ["wheel", "touchstart", "touchmove", "keydown", "pointermove"] as const;
    for (const event of inputEvents) root.addEventListener(event, onInput, { passive: true });

    const scheduleSettle = () => {
      const idle = performance.now() - lastActivityAt;
      settleTimer = setTimeout(() => {
        const now = performance.now();
        const top = anchorTop();
        if (
          top !== null &&
          Math.abs(top - offset) >= 0.5 &&
          !deferUpwardScrollToVirtualizer(now) &&
          now - lastInputAt <= READING_ANCHOR_MAX_MS
        ) {
          correctLayout();
          scheduleSettle();
          return;
        }
        if (now - lastActivityAt < READING_ANCHOR_SETTLE_MS) {
          scheduleSettle();
          return;
        }
        if (!inputNeedsPaint) {
          release();
          return;
        }
        // A busy renderer can exhaust the quiet interval inside a single
        // wheel frame. Allow a paint and its virtualizer measurements before
        // checking for quiet again. New input renews the check, but waiting
        // on a frame never extends the hard deadline (even in a hidden tab).
        inputNeedsPaint = false;
        settleFrame = requestAnimationFrame(() => {
          settleFrame = requestAnimationFrame(() => {
            settleFrame = null;
            scheduleSettle();
          });
        });
      }, Math.max(0, READING_ANCHOR_SETTLE_MS - idle));
    };
    scheduleSettle();
    // Only reader input renews this deadline, never passive scroll corrections.
    deadlineTimer = setTimeout(release, READING_ANCHOR_MAX_MS);

    activeSyncBaselineRef.current = (appliedDelta: number, clamped: boolean) => {
      clearVirtuosoEcho();
      heldScrollTop = root.scrollTop;
      if (inputScrollTop !== null) inputScrollTop += appliedDelta;
      if (inputDocTop !== null) inputDocTop += appliedDelta;
      if (clamped) {
        const currentTop = anchorTop();
        if (currentTop !== null) offset = currentTop;
      }
    };

    releaseRef.current = () => {
      activeUncorrectedAnchorRef.current = null;
      activeSyncBaselineRef.current = null;
      stopScrollByGuard();
      stopFollowing();
      if (settleTimer !== null) clearTimeout(settleTimer);
      if (settleFrame !== null) cancelAnimationFrame(settleFrame);
      if (deadlineTimer !== null) clearTimeout(deadlineTimer);
      root.removeEventListener("scroll", onScroll, true);
      for (const event of inputEvents) root.removeEventListener(event, onInput);
    };
  }, [clearActiveAnchor, release, root, stopReadingStabilizer]);

  /**
   * Keeps a message a jump has just landed on where the reader sees it. Rows
   * above it keep changing height after the landing (a private result loads,
   * an image decodes, a fold opens), and the list does not compensate for
   * rows above the viewport while nobody scrolls, so without this the landed
   * message slides off screen a second later. Every layout change and every
   * scroll the list makes on its own is followed, before paint, by putting the
   * row back. The reader's first input anywhere on the page ends it (a touch,
   * a wheel, a key, a click on jump-to-latest or send), as do another jump and
   * a channel switch. Nothing times it out: what grows above arrives from the
   * network whenever it arrives. Nobody is scrolling while it corrects, so its
   * writes are not the mid-momentum ones iPhone WebKit paints as a blank band.
   */
  const hold = useCallback((rowId: string) => {
    if (!root) return;
    stopReadingStabilizer();
    clearActiveAnchor();
    const anchorTop = () => readingAnchorTop(root, rowId);
    const offset = anchorTop();
    if (offset === null) return;
    let heldScrollTop = root.scrollTop;
    let heldDocumentTop = heldScrollTop + offset;
    const correctLayout = () => {
      const top = anchorTop();
      if (top === null) {
        release();
        return;
      }
      if (Math.abs(top - offset) >= 0.5) root.scrollTop += top - offset;
      heldScrollTop = root.scrollTop;
      heldDocumentTop = heldScrollTop + offset;
    };
    const onScroll = () => {
      const top = anchorTop();
      if (top === null) {
        release();
        return;
      }
      const scrollMoved = Math.abs(root.scrollTop - heldScrollTop) >= 0.5;
      const layoutShiftedAbove = Math.abs((root.scrollTop + top) - heldDocumentTop) >= 1;
      // A scroll with no layout shift above the held row is an intentional scroll
      // (e.g. tapping an adjacent block that calls scrollIntoViewIfNeeded, scrollbar
      // drag, or focus scroll). Hand control back instead of snapping the row back.
      if (scrollMoved && !layoutShiftedAbove) {
        release();
        return;
      }
      correctLayout();
    };
    const stopFollowing = followTimelineLayout(root, rowId, correctLayout);
    root.addEventListener("scroll", onScroll, { passive: true, capture: true });
    const page = root.ownerDocument;
    const readerEvents = ["wheel", "touchstart", "keydown", "pointerdown"] as const;
    for (const event of readerEvents) page.addEventListener(event, release, { passive: true, capture: true });
    releaseRef.current = () => {
      stopFollowing();
      root.removeEventListener("scroll", onScroll, true);
      for (const event of readerEvents) page.removeEventListener(event, release, true);
    };
  }, [clearActiveAnchor, release, root, stopReadingStabilizer]);

  useEffect(() => () => {
    readingDesiredRef.current = false;
    stopReadingStabilizer();
    release();
  }, [clearActiveAnchor, release, root, stopReadingStabilizer]);

  return useMemo(
    () => ({ snapshot, snapshotHeaderShift, applyHeaderShift, apply, hold, release, setReadingMode, reconcile }),
    [apply, applyHeaderShift, hold, reconcile, release, setReadingMode, snapshot, snapshotHeaderShift],
  );
}
