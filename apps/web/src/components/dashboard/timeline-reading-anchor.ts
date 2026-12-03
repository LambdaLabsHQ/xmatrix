"use client";

import { scrollBoundedLayoutCorrection } from "@xmatrix/core-mbt";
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

/* The row wrapper carries the anchor id; its last child is the message row
   itself, below any day divider the wrapper also renders. */
function readingAnchorContent(root: HTMLElement, rowId: string): HTMLElement | null {
  const row = root.ownerDocument.getElementById(rowId);
  if (!row || !root.contains(row)) return null;
  return (row.lastElementChild as HTMLElement | null) ?? row;
}

function captureReadingAnchor(root: HTMLElement): ReadingAnchor | null {
  const rootRect = root.getBoundingClientRect();
  const rootTop = rootRect.top;
  const rootBottom = typeof rootRect.bottom === "number" ? rootRect.bottom : Number.POSITIVE_INFINITY;
  const activeElement = root.ownerDocument?.activeElement as HTMLElement | null | undefined;
  const focusedRow = activeElement && typeof activeElement.closest === "function"
    ? activeElement.closest<HTMLElement>("[id^='message:']")
    : null;
  if (focusedRow && root.contains(focusedRow)) {
    const content = (focusedRow.lastElementChild as HTMLElement | null) ?? focusedRow;
    const rect = content.getBoundingClientRect();
    if (rect.bottom > rootTop && rect.top < rootBottom) {
      return { rowId: focusedRow.id, offset: rect.top - rootTop };
    }
  }
  let clippedFallback: ReadingAnchor | null = null;
  for (const row of root.querySelectorAll<HTMLElement>("[id^='message:']")) {
    const content = (row.lastElementChild as HTMLElement | null) ?? row;
    const rect = content.getBoundingClientRect();
    if (rect.bottom <= rootTop) continue;
    if (rect.top >= rootTop - 1) {
      return { rowId: row.id, offset: rect.top - rootTop };
    }
    if (!clippedFallback) {
      clippedFallback = { rowId: row.id, offset: rect.top - rootTop };
    }
  }
  return clippedFallback;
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

/* Bounds above-anchor layout compensation to the uncompensated portion of
   `docTopDelta` in the same direction as the layout shift itself. When no
   above-anchor layout shift occurred (|docTopDelta| < 0.5), returns 0 so
   momentum scrolling, scrollbar drags, keyboard scrolling, and handover
   scrolls are never reverted; when layout shifts while the reader scrolls,
   correction never exceeds |docTopDelta| or reverses the reader's scroll. */
function boundedLayoutCorrection(docTopDelta: number, relativeDrift: number): number {
  return scrollBoundedLayoutCorrection(docTopDelta, relativeDrift);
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
  const releaseRef = useRef<(() => void) | null>(null);
  const readingReleaseRef = useRef<(() => void) | null>(null);
  const readingReconcileRef = useRef<(() => void) | null>(null);
  const readingDesiredRef = useRef(false);
  const userInputUntilRef = useRef(-1);

  const stopReadingStabilizer = useCallback(() => {
    readingReleaseRef.current?.();
    readingReleaseRef.current = null;
    readingReconcileRef.current = null;
  }, []);

  const startReadingStabilizer = useCallback(() => {
    if (!root || !readingDesiredRef.current || releaseRef.current !== null || readingReleaseRef.current !== null) return;
    let state: {
      rowId: string;
      viewportTop: number;
      heldScrollTop: number;
      heldDocumentTop: number;
      heldRootTop: number;
    } | null = null;
    let pointerHeld = false;
    let touchHeld = false;
    /* If this stabilizer compensates a layout shift before Virtuoso's own
       ResizeObserver runs `scrollBy` for that exact same height change, record
       the correction briefly so Virtuoso's duplicate echo in the same frame is
       cancelled without ever fighting user scrolling. */
    let pendingVirtuosoEcho = 0;
    let virtuosoEchoUntil = -1;

    const isUserScrolling = (now: number) => pointerHeld || touchHeld || now < userInputUntilRef.current;

    const clearVirtuosoEcho = () => {
      pendingVirtuosoEcho = 0;
      virtuosoEchoUntil = -1;
    };

    const captureCurrent = () => {
      const captured = captureReadingAnchor(root);
      if (!captured) {
        state = null;
        return null;
      }
      const rootTop = root.getBoundingClientRect().top;
      state = {
        rowId: captured.rowId,
        viewportTop: rootTop + captured.offset,
        heldScrollTop: root.scrollTop,
        heldDocumentTop: root.scrollTop + captured.offset,
        heldRootTop: rootTop,
      };
      return state;
    };

    const inspectAnchor = () => {
      if (!state) {
        captureCurrent();
        return null;
      }
      const relativeTop = readingAnchorTop(root, state.rowId);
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
      return { viewportTop, rootTop, docTop, scrollDelta, layoutDelta };
    };

    const settleHeldState = (rowId: string) => {
      const settledTop = readingAnchorTop(root, rowId);
      if (settledTop === null || !state) {
        captureCurrent();
        return;
      }
      const settledRootTop = root.getBoundingClientRect().top;
      state.heldScrollTop = root.scrollTop;
      state.heldRootTop = settledRootTop;
      state.heldDocumentTop = root.scrollTop + settledTop;
    };

    const cancelVirtuosoEchoIfNeeded = (now: number, scrollDelta: number): boolean => {
      if (isUserScrolling(now) || Math.abs(pendingVirtuosoEcho) < 0.5 || !state) return false;
      const echo = boundedLayoutCorrection(pendingVirtuosoEcho, scrollDelta);
      if (Math.abs(echo) < 0.5) return false;
      root.scrollTop -= echo;
      pendingVirtuosoEcho -= echo;
      if (Math.abs(pendingVirtuosoEcho) < 0.5) clearVirtuosoEcho();
      settleHeldState(state.rowId);
      return true;
    };

    const compensate = () => {
      if (!readingDesiredRef.current || releaseRef.current !== null) return;
      const now = performance.now();
      if (now >= virtuosoEchoUntil) clearVirtuosoEcho();
      const sample = inspectAnchor();
      if (!sample || !state) return;
      const scrollMoved = Math.abs(sample.scrollDelta) >= 0.5;
      const layoutShifted = Math.abs(sample.layoutDelta) >= 0.5;

      // On iPhone WebKit, never write scrollTop during active touch scrolling
      // (it stops momentum and paints a blank band). Refresh the held anchor
      // whenever either scroll OR layout moved so releasing the finger never
      // snaps back to a stale pre-gesture position.
      if (SCROLLING_MOVES_NO_ROWS && isUserScrolling(now)) {
        clearVirtuosoEcho();
        if (scrollMoved || layoutShifted) captureCurrent();
        return;
      }

      if (!layoutShifted) {
        if (scrollMoved) {
          if (cancelVirtuosoEchoIfNeeded(now, sample.scrollDelta)) return;
          clearVirtuosoEcho();
          captureCurrent();
        }
        return;
      }

      const viewportDrift = sample.viewportTop - state.viewportTop;
      // When Virtuoso already compensated `layoutDelta` via scrollBy, integer
      // scrollTop rounding can still leave a +/-1px residual per wave. Trim
      // that rounding residual without ratcheting `state.viewportTop`.
      const virtuosoCompensated = !isUserScrolling(now) && scrollMoved
        && Math.abs(sample.scrollDelta - sample.layoutDelta) <= 2;
      const correction = virtuosoCompensated
        ? (Math.abs(viewportDrift) >= 0.5 ? viewportDrift : 0)
        : boundedLayoutCorrection(sample.layoutDelta, viewportDrift);

      if (Math.abs(correction) >= 0.5) {
        root.scrollTop += correction;
        if (!scrollMoved && !isUserScrolling(now)) {
          pendingVirtuosoEcho += correction;
          virtuosoEchoUntil = now + 80;
        } else {
          clearVirtuosoEcho();
        }
        if (scrollMoved && !virtuosoCompensated) {
          captureCurrent();
          return;
        }
        settleHeldState(state.rowId);
      } else if (scrollMoved && !virtuosoCompensated) {
        clearVirtuosoEcho();
        captureCurrent();
      } else {
        state.heldScrollTop = root.scrollTop;
        state.heldRootTop = sample.rootTop;
        state.heldDocumentTop = sample.docTop;
      }
    };

    const onScroll = () => {
      if (!readingDesiredRef.current || releaseRef.current !== null) return;
      const now = performance.now();
      if (now >= virtuosoEchoUntil) clearVirtuosoEcho();
      if (isUserScrolling(now)) {
        userInputUntilRef.current = Math.max(userInputUntilRef.current, now + USER_SCROLL_TAIL_MS);
      }
      const sample = inspectAnchor();
      if (!sample || !state) return;
      if (Math.abs(sample.scrollDelta) < 0.5) return;

      const layoutShifted = Math.abs(sample.layoutDelta) >= 0.5;
      if (!layoutShifted) {
        if (cancelVirtuosoEchoIfNeeded(now, sample.scrollDelta)) return;
        clearVirtuosoEcho();
        captureCurrent();
        return;
      }
      // If the reader is actively scrolling while layout shifts above, follow
      // their scroll without snapping back. If the virtualizer already
      // compensated the layout shift atomically in the same turn, settle our
      // held state so a trailing ResizeObserver/MutationObserver tick never
      // double-compensates. Otherwise defer layout compensation to
      // ResizeObserver so Virtuoso measures all pending above-viewport rows
      // before any scrollTop adjustment can push them out of overscan unmeasured.
      if (isUserScrolling(now)) {
        clearVirtuosoEcho();
        captureCurrent();
      } else if (Math.abs(sample.scrollDelta - sample.layoutDelta) <= 2) {
        clearVirtuosoEcho();
        settleHeldState(state.rowId);
      }
    };

    const onUserInput = (event: Event) => {
      if (event.type === "pointermove" && (event as PointerEvent).buttons === 0) return;
      if (event.type === "pointerdown") pointerHeld = true;
      if (event.type === "touchstart" || event.type === "touchmove") touchHeld = true;
      clearVirtuosoEcho();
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
    readingReleaseRef.current = () => {
      stopFollowing();
      root.removeEventListener("scroll", onScroll, true);
      for (const event of inputEvents) root.removeEventListener(event, onUserInput);
      ownerWindow?.removeEventListener("pointerup", onPointerRelease);
      ownerWindow?.removeEventListener("pointercancel", onPointerRelease);
      ownerWindow?.removeEventListener("touchend", onTouchRelease);
      ownerWindow?.removeEventListener("touchcancel", onTouchRelease);
    };
  }, [root]);

  const release = useCallback(() => {
    releaseRef.current?.();
    releaseRef.current = null;
    if (readingDesiredRef.current) startReadingStabilizer();
  }, [startReadingStabilizer]);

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
    const anchor = captureReadingAnchor(root);
    pendingRef.current = anchor ? { key, anchor } : null;
  }, [root]);

  const apply = useCallback((key: unknown) => {
    const pending = pendingRef.current;
    pendingRef.current = null;
    if (!root || !pending || pending.key !== key) return;
    stopReadingStabilizer();
    release();
    stopReadingStabilizer();

    const { rowId } = pending.anchor;
    let { offset } = pending.anchor;
    const startedAt = performance.now();
    let lastActivityAt = startedAt;
    let lastInputAt = startedAt;
    let corrected = false;
    let settleTimer: ReturnType<typeof setTimeout> | null = null;
    let deadlineTimer: ReturnType<typeof setTimeout> | null = null;

    const anchorTop = () => readingAnchorTop(root, rowId);

    /* Where the timeline was scrolled when the anchor was last known to be in
       place. A scroll event's difference from it is the reader's own movement
       since the last frame; anything else the anchor moved is drift. */
    let heldScrollTop = root.scrollTop;
    let inputScrollTop: number | null = null;
    const hold = (top: number, expected: number) => {
      const drift = top - expected;
      offset = expected;
      if (Math.abs(drift) >= 0.5) {
        const before = root.scrollTop;
        root.scrollTop += drift;
        // Our correction is not the native input movement still to come.
        if (inputScrollTop !== null) inputScrollTop += root.scrollTop - before;
        lastActivityAt = performance.now();
      }
      heldScrollTop = root.scrollTop;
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
        heldScrollTop = root.scrollTop;
        return;
      }
      offset -= root.scrollTop - inputScrollTop;
      inputScrollTop = null;
      heldScrollTop = root.scrollTop;
    };
    const onInput = (event: Event) => {
      if (event.type === "pointermove" && (event as PointerEvent).buttons === 0) return;
      if (SCROLLING_MOVES_NO_ROWS) {
        userInputUntilRef.current = Math.max(userInputUntilRef.current, performance.now() + USER_SCROLL_TAIL_MS);
        release();
        return;
      }
      followInput();
      inputScrollTop = root.scrollTop;
      lastActivityAt = performance.now();
      lastInputAt = lastActivityAt;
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
      if (performance.now() - lastInputAt > READING_ANCHOR_MAX_MS) {
        release();
        return;
      }
      const top = anchorTop();
      if (top === null) {
        release();
        return;
      }
      // Stable text can still be followed by another slow virtualizer measure.
      // Release only after the layout and the reader have both gone quiet.
      lastActivityAt = performance.now();
      followInput();
      corrected = true;
      hold(top, offset);
    };
    const stopFollowing = followTimelineLayout(root, rowId, correctLayout);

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
      if (root.scrollTop !== heldScrollTop) lastActivityAt = performance.now();
      if (!corrected) return;
      followInput();
      const top = anchorTop();
      if (top === null) {
        release();
        return;
      }
      // A virtualizer scroll that compensates its layout leaves the text in
      // place. It must not move the reader's target if scroll runs before resize.
      const expected = Math.abs(top - offset) < 0.5
        ? offset
        : offset - (root.scrollTop - heldScrollTop);
      hold(top, expected);
    };
    root.addEventListener("scroll", onScroll, { passive: true, capture: true });
    const inputEvents = ["wheel", "touchstart", "touchmove", "keydown", "pointermove"] as const;
    for (const event of inputEvents) root.addEventListener(event, onInput, { passive: true });

    const scheduleSettle = () => {
      const idle = performance.now() - lastActivityAt;
      settleTimer = setTimeout(() => {
        if (performance.now() - lastActivityAt >= READING_ANCHOR_SETTLE_MS) release();
        else scheduleSettle();
      }, Math.max(0, READING_ANCHOR_SETTLE_MS - idle));
    };
    scheduleSettle();
    // Only reader input renews this deadline, never passive scroll corrections.
    deadlineTimer = setTimeout(release, READING_ANCHOR_MAX_MS);

    releaseRef.current = () => {
      stopFollowing();
      if (settleTimer !== null) clearTimeout(settleTimer);
      if (deadlineTimer !== null) clearTimeout(deadlineTimer);
      root.removeEventListener("scroll", onScroll, true);
      for (const event of inputEvents) root.removeEventListener(event, onInput);
    };
  }, [release, root, stopReadingStabilizer]);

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
    release();
    stopReadingStabilizer();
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
  }, [release, root, stopReadingStabilizer]);

  useEffect(() => () => {
    readingDesiredRef.current = false;
    stopReadingStabilizer();
    release();
  }, [release, root, stopReadingStabilizer]);

  return useMemo(
    () => ({ snapshot, apply, hold, release, setReadingMode, reconcile }),
    [apply, hold, reconcile, release, setReadingMode, snapshot],
  );
}
