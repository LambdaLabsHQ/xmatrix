"use client";

import { scrollPlanReadingCompensate, scrollPlanReadingScrollEvent } from "@xmatrix/core-mbt";
import { useCallback, useEffect, useMemo, useRef } from "react";

import { SCROLLING_MOVES_NO_ROWS } from "./timeline-scroll-rest";

/* Single-owner timeline scroll anchor.

   Holds one document-invariant coordinate for the anchored row:
     `heldViewportDocTop = scrollTop + content.getBoundingClientRect().top`
   Because `scrollTop + content.top` is algebraically invariant under any change
   to `scrollTop`, pure user scrolling (wheel, trackpad momentum, native
   scrollbar drag, keyboard, touch, or programmatic `scrollTo`) produces
   `layoutDelta === 0` and can NEVER be mistaken for layout drift or undone.

   All virtualizer `scrollBy` calls on the timeline scroll root are mediated
   through this single owner's `reconcileLayout()`, eliminating dual-writer
   races, `echoBudget` heuristics, and `scrollTop -= scrollDelta` snap-backs. */

interface ReadingAnchorSnapshot {
  rowId: string;
  offset: number;
  heldViewportDocTop: number;
  heldScrollTop: number;
  backup: ReadingBackupAnchor | null;
}

interface ReadingBackupAnchor {
  rowId: string;
  heldViewportDocTop: number;
}

interface AnchorState {
  rowId: string;
  heldViewportDocTop: number;
  heldScrollTop: number;
  desiredOffset: number;
  backup: ReadingBackupAnchor | null;
}

const READING_ANCHOR_SETTLE_MS = 750;
const READING_ANCHOR_MAX_MS = 10_000;
const USER_SCROLL_TAIL_MS = 200;

/* The row wrapper carries the anchor id; its message content is the last child
   before any transient `[data-live-insert-slot]` editor mounted beneath the row
   (and below any day divider the wrapper also renders). When that content wrapper
   carries continuation-dependent top padding (`pt-3.5` headed vs `pt-0.5`
   continuation), anchor on the inner visual body so prepending a same-author
   message above the anchored row never shifts visible pixels by 12px. */
export function readingRowContentElement(row: HTMLElement): HTMLElement {
  if (typeof row.closest === "function") {
    const fold = row.closest<HTMLElement>("[data-testid='connector-calls-fold'][data-connector-calls-expanded='false']");
    const foldToggle = fold && typeof fold.querySelector === "function"
      ? fold.querySelector<HTMLElement>("[data-testid='connector-calls-fold-toggle']")
      : null;
    if (foldToggle) return foldToggle;
  }
  if (typeof row.querySelector === "function") {
    const ownFold = row.querySelector<HTMLElement>(":scope > [data-testid='connector-calls-fold']");
    const foldToggle = ownFold && typeof ownFold.querySelector === "function"
      ? ownFold.querySelector<HTMLElement>("[data-testid='connector-calls-fold-toggle']")
      : null;
    if (foldToggle) return foldToggle;
  }
  let child = row.lastElementChild as HTMLElement | null;
  while (child && typeof child.hasAttribute === "function" && child.hasAttribute("data-live-insert-slot")) {
    child = child.previousElementSibling as HTMLElement | null;
  }
  const target = child ?? row;
  if (typeof target.querySelector === "function") {
    const inner = target.querySelector<HTMLElement>("[data-message-row-content='true']");
    if (inner) return inner;
  }
  return target;
}

function readingAnchorContent(root: HTMLElement, rowId: string): HTMLElement | null {
  const row = root.ownerDocument.getElementById(rowId);
  if (!row || !root.contains(row)) return null;
  return readingRowContentElement(row);
}

function captureReadingAnchorSnapshot(root: HTMLElement): ReadingAnchorSnapshot | null {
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
      return {
        rowId: focusedRow.id,
        offset: rect.top - rootTop,
        heldViewportDocTop: scrollTop + rect.top,
        heldScrollTop: scrollTop,
        backup: null,
      };
    }
  }
  let chosen: { rowId: string; offset: number; rectTop: number } | null = null;
  let backup: ReadingBackupAnchor | null = null;
  let clippedFallback: { rowId: string; offset: number; rectTop: number } | null = null;
  for (const row of root.querySelectorAll<HTMLElement>("[id^='message:']")) {
    const content = readingRowContentElement(row);
    const rect = content.getBoundingClientRect();
    const offset = rect.top - rootTop;
    if (rect.bottom <= rootTop) continue;
    if (!chosen) {
      if (rect.top >= rootTop - 1) {
        chosen = { rowId: row.id, offset, rectTop: rect.top };
      } else if (!clippedFallback) {
        clippedFallback = { rowId: row.id, offset, rectTop: rect.top };
      }
      continue;
    }
    if (rect.top < rootBottom) {
      backup = { rowId: row.id, heldViewportDocTop: scrollTop + rect.top };
    }
    break;
  }
  const anchor = chosen ?? clippedFallback;
  if (!anchor) return null;
  return {
    rowId: anchor.rowId,
    offset: anchor.offset,
    heldViewportDocTop: scrollTop + anchor.rectTop,
    heldScrollTop: scrollTop,
    backup,
  };
}

/* Everything whose size places the timeline's rows. Border boxes, three layout
   levels down: the virtualizer's scroller, its viewport, and the header, list,
   and footer inside its visual layer. */
export function observeTimelineBoxes(root: Element, observer: ResizeObserver, depth = 3) {
  for (const child of root.children) {
    observer.observe(child, { box: "border-box" });
    const remaining = child.hasAttribute("data-timeline-rise-content") ? depth : depth - 1;
    if (remaining > 0) observeTimelineBoxes(child, observer, remaining);
  }
}

function extractScrollByTop(arg0: unknown, arg1: unknown): number | null {
  if (typeof arg0 === "number") return typeof arg1 === "number" && Number.isFinite(arg1) ? arg1 : 0;
  if (arg0 && typeof arg0 === "object" && "top" in arg0) {
    const top = (arg0 as ScrollToOptions).top;
    return typeof top === "number" && Number.isFinite(top) ? top : 0;
  }
  return null;
}

/* Mediates `root.scrollBy` (which only react-virtuoso calls on the timeline
   scroll root) through the single anchor owner so virtualizer row-height and
   prepend compensations never double-apply or overshoot actual DOM layout. */
function installSingleOwnerScrollByGateway(
  root: HTMLElement,
  onVirtuosoScrollBy: (topDelta: number, nativeScrollBy: (delta: number) => void) => void,
  onVirtuosoScrollTo?: (top: number, nativeScrollTo: () => void) => void,
): {
  applyScrollDelta: (delta: number) => { applied: number; clamped: boolean; hitBound: boolean };
  dispose: () => void;
} {
  const hasNative = typeof root.scrollBy === "function";
  const hasOwn = Object.prototype.hasOwnProperty.call(root, "scrollBy");
  const original = root.scrollBy;
  const hasNativeScrollTo = Boolean(onVirtuosoScrollTo && typeof root.scrollTo === "function");
  const hasOwnScrollTo = Object.prototype.hasOwnProperty.call(root, "scrollTo");
  const originalScrollTo = root.scrollTo;

  const nativeScrollBy = (delta: number) => {
    if (hasNative) {
      (original as (options: ScrollToOptions) => void).call(root, { top: delta, behavior: "auto" });
    } else {
      root.scrollTop += delta;
    }
  };

  const applyScrollDelta = (delta: number): { applied: number; clamped: boolean; hitBound: boolean } => {
    const before = root.scrollTop;
    nativeScrollBy(delta);
    const after = root.scrollTop;
    const applied = after - before;
    const scrollHeight = typeof root.scrollHeight === "number" ? root.scrollHeight : 0;
    const clientHeight = typeof root.clientHeight === "number" ? root.clientHeight : 0;
    const maxScrollTop = scrollHeight > 0 ? Math.max(0, scrollHeight - clientHeight) : 0;
    const hitTop = delta < 0 && scrollHeight > 0 && after <= 0.5;
    const hitBottom = delta > 0 && maxScrollTop > 0 && after >= maxScrollTop - 1;
    const hitBound = hitTop || hitBottom;
    return { applied, clamped: Math.abs(delta - applied) >= 1, hitBound };
  };

  if (!hasNative) {
    return { applyScrollDelta, dispose: () => {} };
  }

  const wrapped: typeof root.scrollBy = function singleOwnerScrollBy(this: Element, ...args: unknown[]) {
    const topDelta = extractScrollByTop(args[0], args[1]);
    if (topDelta === null || Math.abs(topDelta) < 0.5) {
      return (original as (...a: unknown[]) => void).apply(this, args);
    }
    onVirtuosoScrollBy(topDelta, nativeScrollBy);
  };
  root.scrollBy = wrapped;

  let wrappedScrollTo: typeof root.scrollTo | null = null;
  if (hasNativeScrollTo && onVirtuosoScrollTo) {
    wrappedScrollTo = function singleOwnerScrollTo(this: Element, ...args: unknown[]) {
      const targetTop = extractScrollByTop(args[0], args[1]);
      const invokeNative = () => {
        (originalScrollTo as (...a: unknown[]) => void).apply(this, args);
      };
      if (targetTop === null) {
        invokeNative();
        return;
      }
      onVirtuosoScrollTo(targetTop, invokeNative);
    };
    root.scrollTo = wrappedScrollTo;
  }

  return {
    applyScrollDelta,
    dispose: () => {
      if (root.scrollBy === wrapped) {
        if (hasOwn) root.scrollBy = original;
        else delete (root as { scrollBy?: typeof root.scrollBy }).scrollBy;
      }
      if (wrappedScrollTo && root.scrollTo === wrappedScrollTo) {
        if (hasOwnScrollTo) root.scrollTo = originalScrollTo;
        else delete (root as { scrollTo?: typeof root.scrollTo }).scrollTo;
      }
    },
  };
}

function followTimelineLayout(
  root: HTMLElement,
  rowId: string,
  onLayout: () => void,
  mode: "full" | "reading" = "reading",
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
      // Only react when `paddingTop` actually changed (changes to `paddingBottom`
      // below the viewport never move visible rows). Trigger a one-shot
      // ResizeObserver probe on `list` so `onLayout()` runs strictly AFTER the
      // browser's natural frame layout and BEFORE paint (0ms cached geometry,
      // zero forced reflows, 0px visual jitter).
      let lastPaddingTop = list.style.paddingTop;
      let probeArmed = false;
      const postLayoutProbe = new ResizeObserver(() => {
        if (!probeArmed) return;
        probeArmed = false;
        postLayoutProbe.unobserve(list);
        onLayout();
      });
      const onStyleMutation = () => {
        const nextPaddingTop = list.style.paddingTop;
        if (nextPaddingTop === lastPaddingTop) return;
        lastPaddingTop = nextPaddingTop;
        if (probeArmed) return;
        probeArmed = true;
        postLayoutProbe.observe(list, { box: "border-box" });
      };
      mutations = new MutationObserver(onStyleMutation);
      mutations.observe(list, { attributes: true, attributeFilter: ["style"] });
      const originalDisconnect = mutations.disconnect.bind(mutations);
      mutations.disconnect = () => {
        probeArmed = false;
        postLayoutProbe.disconnect();
        originalDisconnect();
      };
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
 * Single-owner scroll anchor for continuous reading, history prepends, header
 * shifts (older-messages skeleton), and jump landings.
 */
export function useTimelineReadingAnchor(root: HTMLElement | null) {
  const pendingRef = useRef<{ key: unknown; snapshot: ReadingAnchorSnapshot } | null>(null);
  const pendingHeaderShiftRef = useRef<{ key: unknown; snapshot: ReadingAnchorSnapshot } | null>(null);
  const activeUncorrectedSnapshotRef = useRef<ReadingAnchorSnapshot | null>(null);

  const activeModeRef = useRef<"idle" | "reading" | "prepend" | "hold">("idle");
  const readingDesiredRef = useRef(false);
  const iosInputUntilRef = useRef(-1);

  const sessionDisposeRef = useRef<(() => void) | null>(null);
  const sessionReconcileRef = useRef<(() => void) | null>(null);
  const sessionSyncBaselineRef = useRef<((appliedDelta: number, clamped: boolean) => void) | null>(null);
  const sessionAdvanceBaselineRef = useRef<((deltaPx: number) => void) | null>(null);
  const sessionApplyScrollDeltaRef = useRef<((delta: number) => { applied: number; clamped: boolean }) | null>(null);

  const stopSession = useCallback(() => {
    sessionDisposeRef.current?.();
    sessionDisposeRef.current = null;
    sessionReconcileRef.current = null;
    sessionSyncBaselineRef.current = null;
    sessionAdvanceBaselineRef.current = null;
    sessionApplyScrollDeltaRef.current = null;
    activeUncorrectedSnapshotRef.current = null;
    activeModeRef.current = "idle";
  }, []);

  const startUnifiedSession = useCallback((
    mode: "reading" | "prepend",
    prependConfig?: {
      snapshot: ReadingAnchorSnapshot;
      resolveRowId?: (rowId: string) => string;
      onMissingAnchor?: (rowId: string, offset: number) => void;
    },
  ) => {
    if (!root) return;
    stopSession();
    activeModeRef.current = mode;

    const isPrepend = mode === "prepend";
    let state: AnchorState | null = null;
    let pointerHeld = false;
    let touchHeld = false;
    let idleRecaptureTimer: ReturnType<typeof setTimeout> | null = null;

    // Prepend settle / deadline bookkeeping.
    const startedAt = performance.now();
    let lastActivityAt = startedAt;
    let lastInputAt = startedAt;
    let prependCorrected = false;
    let lastMissingAnchorScrollHeight = -1;
    let missingAnchorAttempts = 0;
    let inputNeedsPaint = false;
    let userInputDuringPrepend = false;
    let settleTimer: ReturnType<typeof setTimeout> | null = null;
    let settleFrame: number | null = null;
    let deadlineTimer: ReturnType<typeof setTimeout> | null = null;

    const isIosUserScrolling = (now: number) =>
      SCROLLING_MOVES_NO_ROWS && (pointerHeld || touchHeld || now < iosInputUntilRef.current);

    const clearIdleRecapture = () => {
      if (idleRecaptureTimer !== null) {
        clearTimeout(idleRecaptureTimer);
        idleRecaptureTimer = null;
      }
    };

    const releasePrepend = () => {
      if (activeModeRef.current !== "prepend") return;
      stopSession();
      if (readingDesiredRef.current) startUnifiedSession("reading");
    };

    const captureCurrent = (): AnchorState | null => {
      clearIdleRecapture();
      const snap = captureReadingAnchorSnapshot(root);
      if (!snap) {
        state = null;
        return null;
      }
      state = {
        rowId: snap.rowId,
        heldViewportDocTop: snap.heldViewportDocTop,
        heldScrollTop: snap.heldScrollTop,
        desiredOffset: snap.offset,
        backup: snap.backup,
      };
      return state;
    };

    const scheduleIdleRecapture = (now: number) => {
      clearIdleRecapture();
      const remaining = Math.ceil(iosInputUntilRef.current - now);
      const delay = pointerHeld || touchHeld ? USER_SCROLL_TAIL_MS : Math.max(USER_SCROLL_TAIL_MS, remaining + 2);
      idleRecaptureTimer = setTimeout(() => {
        idleRecaptureTimer = null;
        if (activeModeRef.current !== "reading") return;
        const t = performance.now();
        if (isIosUserScrolling(t)) {
          scheduleIdleRecapture(t);
          return;
        }
        captureCurrent();
      }, delay);
    };

    const resolveContent = (): HTMLElement | null => {
      if (!state) return null;
      const primary = readingAnchorContent(root, state.rowId);
      if (primary) return primary;
      if (!isPrepend && state.backup) {
        const el = readingAnchorContent(root, state.backup.rowId);
        if (el) {
          state.rowId = state.backup.rowId;
          state.heldViewportDocTop = state.backup.heldViewportDocTop;
          state.backup = null;
          return el;
        }
      }
      return null;
    };

    const inspectAnchor = () => {
      if (!state) {
        if (isPrepend) return null;
        captureCurrent();
        return null;
      }
      const content = resolveContent();
      if (!content) {
        if (isPrepend) {
          if (!userInputDuringPrepend && prependConfig?.onMissingAnchor && missingAnchorAttempts < 8) {
            const currentScrollHeight = root.scrollHeight;
            if (currentScrollHeight !== lastMissingAnchorScrollHeight) {
              lastMissingAnchorScrollHeight = currentScrollHeight;
              missingAnchorAttempts += 1;
              prependConfig.onMissingAnchor(state.rowId, state.desiredOffset);
              return null;
            }
          }
          if (prependCorrected && userInputDuringPrepend) releasePrepend();
          return null;
        }
        captureCurrent();
        return null;
      }
      const contentTop = content.getBoundingClientRect().top;
      const viewportDocTop = root.scrollTop + contentTop;
      const layoutDelta = viewportDocTop - state.heldViewportDocTop;
      const scrollDelta = root.scrollTop - state.heldScrollTop;
      return { content, contentTop, viewportDocTop, layoutDelta, scrollDelta };
    };

    const syncBackupBaseline = () => {
      if (!state?.backup) return;
      const backupEl = readingAnchorContent(root, state.backup.rowId);
      if (backupEl) {
        state.backup.heldViewportDocTop = root.scrollTop + backupEl.getBoundingClientRect().top;
      } else {
        state.backup = null;
      }
    };

    const settleBaseline = (measured?: { readonly viewportDocTop: number; readonly layoutDelta?: number }) => {
      if (!state) return;
      if (measured) {
        state.heldScrollTop = root.scrollTop;
        state.heldViewportDocTop = measured.viewportDocTop;
        // During pure scroll (`|layoutDelta| < 0.5`), `scrollTop + backupTop` is
        // algebraically invariant — skip redundant `backupEl.getBoundingClientRect()`.
        if (measured.layoutDelta === undefined || Math.abs(measured.layoutDelta) >= 0.5) {
          syncBackupBaseline();
        }
        return;
      }
      const content = resolveContent();
      if (!content) {
        if (!isPrepend) captureCurrent();
        return;
      }
      const contentTop = content.getBoundingClientRect().top;
      state.heldScrollTop = root.scrollTop;
      state.heldViewportDocTop = root.scrollTop + contentTop;
      syncBackupBaseline();
    };

    const releaseIfIosPrependScrolled = (): boolean => {
      if (!isPrepend || !SCROLLING_MOVES_NO_ROWS || !state) return false;
      if (root.scrollTop === state.heldScrollTop) return false;
      iosInputUntilRef.current = Math.max(iosInputUntilRef.current, performance.now() + USER_SCROLL_TAIL_MS);
      releasePrepend();
      return true;
    };

    const advanceMissingAnchorScroll = (prevScrollTop: number) => {
      if (!state) return;
      const applied = root.scrollTop - prevScrollTop;
      state.heldScrollTop = root.scrollTop;
      state.heldViewportDocTop += applied;
      if (state.backup) state.backup.heldViewportDocTop += applied;
    };

    const gateway = installSingleOwnerScrollByGateway(
      root,
      (topDelta, nativeScrollBy) => {
        // On iOS WebKit, Virtuoso only invokes `scrollBy` after its own `isScrolling`
        // settles to flush deferred `marginTop` back to `0px`. Never swallow that flush.
        if (SCROLLING_MOVES_NO_ROWS) {
          nativeScrollBy(topDelta);
          if (state && resolveContent()) {
            settleBaseline();
          } else if (!isPrepend) {
            captureCurrent();
          }
          return;
        }
        if (state && resolveContent()) {
          reconcileLayout();
          return;
        }
        const prevScrollTop = root.scrollTop;
        nativeScrollBy(topDelta);
        if (isPrepend) {
          advanceMissingAnchorScroll(prevScrollTop);
        } else {
          captureCurrent();
        }
      },
      isPrepend
        ? (_targetTop, nativeScrollTo) => {
            if (state && resolveContent()) {
              reconcileLayout();
              return;
            }
            const prevScrollTop = root.scrollTop;
            nativeScrollTo();
            advanceMissingAnchorScroll(prevScrollTop);
          }
        : undefined,
    );

    const applyLayoutCorrection = (correction: number) => {
      const { applied, clamped, hitBound } = gateway.applyScrollDelta(correction);
      if (isPrepend) {
        lastActivityAt = performance.now();
        if (!clamped || correction >= 0) {
          prependCorrected = true;
          activeUncorrectedSnapshotRef.current = null;
        }
      }
      if (state && !hitBound) {
        // Advance `heldViewportDocTop` by the exact applied delta (not the
        // quantized post-scroll DOM top) so sub-pixel scrollTop rounding
        // remainders cannot accumulate across consecutive resize frames.
        state.heldScrollTop = root.scrollTop;
        state.heldViewportDocTop += applied;
        syncBackupBaseline();
      } else {
        settleBaseline();
      }
    };

    const creditBrowserBottomClamp = (sample: { scrollDelta: number; layoutDelta: number }): boolean => {
      if (!state) return false;
      const maxScrollTop = Math.max(0, root.scrollHeight - root.clientHeight);
      const atClampBound = root.scrollTop >= maxScrollTop - 1 && state.heldScrollTop > maxScrollTop + 0.5;
      const passiveShrinkClamp =
        isPrepend
        && !userInputDuringPrepend
        && sample.scrollDelta >= sample.layoutDelta - 2;
      if (
        sample.scrollDelta <= -0.5
        && sample.layoutDelta <= -0.5
        && (atClampBound || passiveShrinkClamp)
      ) {
        const clampedDelta = root.scrollTop - state.heldScrollTop;
        state.heldScrollTop = root.scrollTop;
        state.heldViewportDocTop += clampedDelta;
        if (state.backup) state.backup.heldViewportDocTop += clampedDelta;
        sample.scrollDelta = 0;
        sample.layoutDelta -= clampedDelta;
        return true;
      }
      return false;
    };

    const reconcileLayout = () => {
      if (activeModeRef.current !== mode) return;
      if (releaseIfIosPrependScrolled()) return;
      const now = performance.now();
      if (isPrepend && now - lastInputAt > READING_ANCHOR_MAX_MS) {
        releasePrepend();
        return;
      }
      const sample = inspectAnchor();
      if (!sample || !state) return;
      if (isPrepend) lastActivityAt = now;

      // When layout shrinks above a bottom-pinned reader (e.g. Virtuoso refining
      // prepended row estimates downward), the browser clamps `scrollTop` down to
      // the new `maxScrollTop` before firing ResizeObserver/scroll. Credit that
      // involuntary clamp so we only apply the remaining uncompensated delta.
      creditBrowserBottomClamp(sample);

      const blockWriteDuringScroll = isIosUserScrolling(now);
      const plan = scrollPlanReadingCompensate({
        layoutDelta: sample.layoutDelta,
        scrollDelta: sample.scrollDelta,
        blockWriteDuringScroll,
        pendingPrepend: isPrepend,
      });

      switch (plan.action) {
        case "noop":
          if (isPrepend && !prependCorrected) {
            prependCorrected = true;
            activeUncorrectedSnapshotRef.current = null;
          }
          return;
        case "capture_current":
          settleBaseline(sample);
          if (blockWriteDuringScroll) scheduleIdleRecapture(now);
          return;
        case "apply_layout":
          applyLayoutCorrection(plan.correction);
          if (plan.captureAfter) scheduleIdleRecapture(now);
          return;
        case "update_baseline":
          settleBaseline(sample);
          return;
      }
    };

    const onScroll = (event?: Event) => {
      if (event && event.target && event.target !== root) return;
      if (activeModeRef.current !== mode) return;
      if (releaseIfIosPrependScrolled()) return;
      const now = performance.now();
      const blockWriteDuringScroll = isIosUserScrolling(now);
      if (blockWriteDuringScroll) {
        iosInputUntilRef.current = Math.max(iosInputUntilRef.current, now + USER_SCROLL_TAIL_MS);
        settleBaseline();
        scheduleIdleRecapture(now);
        return;
      }
      // Sub-0.5px scroll deltas are always a no-op (`scroll_plan_reading_scroll_event_x10`).
      if (!isPrepend && state && Math.abs(root.scrollTop - state.heldScrollTop) < 0.5) {
        return;
      }
      const sample = inspectAnchor();
      if (!sample || !state) return;
      if (isPrepend && Math.abs(sample.scrollDelta) >= 0.5) {
        lastActivityAt = now;
      }
      if (creditBrowserBottomClamp(sample)) {
        if (Math.abs(sample.layoutDelta) >= 0.5) {
          applyLayoutCorrection(sample.layoutDelta);
        }
        return;
      }
      const plan = scrollPlanReadingScrollEvent({
        layoutDelta: sample.layoutDelta,
        scrollDelta: sample.scrollDelta,
        blockWriteDuringScroll,
        pendingPrepend: isPrepend,
      });

      switch (plan.action) {
        case "noop":
          return;
        case "apply_layout":
          applyLayoutCorrection(plan.correction);
          return;
        case "settle_held":
          settleBaseline(sample);
          return;
        case "capture_current":
          // Advance baseline in O(1) without ever writing scrollTop or scanning DOM per frame.
          settleBaseline(sample);
          if (!isPrepend) scheduleIdleRecapture(now);
          return;
      }
    };

    const onUserInput = (event: Event) => {
      if (event.type === "pointermove" && (event as PointerEvent).buttons === 0) return;
      const now = performance.now();
      if (event.type === "pointerdown") pointerHeld = true;
      if (event.type === "touchstart" || event.type === "touchmove") touchHeld = true;
      if (SCROLLING_MOVES_NO_ROWS) {
        iosInputUntilRef.current = Math.max(iosInputUntilRef.current, now + USER_SCROLL_TAIL_MS);
        if (isPrepend) {
          releasePrepend();
          return;
        }
      }
      if (isPrepend) {
        userInputDuringPrepend = true;
        lastActivityAt = now;
        lastInputAt = now;
        inputNeedsPaint = true;
        if (deadlineTimer !== null) clearTimeout(deadlineTimer);
        deadlineTimer = setTimeout(releasePrepend, READING_ANCHOR_MAX_MS);
      }
    };
    const onPointerRelease = () => {
      if (!pointerHeld) return;
      pointerHeld = false;
      if (SCROLLING_MOVES_NO_ROWS) {
        iosInputUntilRef.current = Math.max(iosInputUntilRef.current, performance.now() + USER_SCROLL_TAIL_MS);
      }
    };
    const onTouchRelease = (event: Event) => {
      if (!touchHeld) return;
      const touches = (event as TouchEvent).touches;
      if (touches && touches.length > 0) return;
      touchHeld = false;
      if (SCROLLING_MOVES_NO_ROWS) {
        iosInputUntilRef.current = Math.max(iosInputUntilRef.current, performance.now() + USER_SCROLL_TAIL_MS);
      }
    };

    if (isPrepend && prependConfig) {
      const snap = prependConfig.snapshot;
      const resolvedRowId = prependConfig.resolveRowId ? prependConfig.resolveRowId(snap.rowId) : snap.rowId;
      state = {
        rowId: resolvedRowId,
        heldViewportDocTop: snap.heldViewportDocTop,
        heldScrollTop: snap.heldScrollTop,
        desiredOffset: snap.offset,
        backup: snap.backup,
      };
      activeUncorrectedSnapshotRef.current = {
        ...snap,
        rowId: resolvedRowId,
      };
    } else {
      captureCurrent();
    }

    const stopFollowing = followTimelineLayout(root, state?.rowId ?? "", reconcileLayout, isPrepend ? "full" : "reading");
    // Attach scroll listener in capture phase on `root.parentElement` (when present) so
    // `onScroll` runs strictly BEFORE Virtuoso's target-phase scroll listener mutates the
    // DOM via `flushSync` — keeping `getBoundingClientRect()` a 0ms cached layout read.
    const scrollListenTarget: HTMLElement = root.parentElement ?? root;
    scrollListenTarget.addEventListener("scroll", onScroll, { passive: true, capture: true });
    const inputEvents = ["wheel", "touchstart", "touchmove", "keydown", "pointerdown"] as const;
    for (const event of inputEvents) root.addEventListener(event, onUserInput, { passive: true });
    const ownerWindow = root.ownerDocument?.defaultView;
    ownerWindow?.addEventListener("pointerup", onPointerRelease, { passive: true });
    ownerWindow?.addEventListener("pointercancel", onPointerRelease, { passive: true });
    ownerWindow?.addEventListener("touchend", onTouchRelease, { passive: true });
    ownerWindow?.addEventListener("touchcancel", onTouchRelease, { passive: true });

    const scheduleSettle = () => {
      const idle = performance.now() - lastActivityAt;
      settleTimer = setTimeout(() => {
        settleTimer = null;
        if (activeModeRef.current !== "prepend") return;
        const now = performance.now();
        if (state && now - lastInputAt <= READING_ANCHOR_MAX_MS) {
          const content = resolveContent();
          if (content) {
            const layoutDelta = (root.scrollTop + content.getBoundingClientRect().top) - state.heldViewportDocTop;
            if (Math.abs(layoutDelta) >= 0.5 && !isIosUserScrolling(now)) {
              reconcileLayout();
              scheduleSettle();
              return;
            }
          }
        }
        if (now - lastActivityAt < READING_ANCHOR_SETTLE_MS) {
          scheduleSettle();
          return;
        }
        if (!inputNeedsPaint) {
          releasePrepend();
          return;
        }
        // A busy renderer can exhaust the quiet interval inside a single wheel
        // frame. Allow a paint and its virtualizer measurements before retiring
        // the prepend anchor, bounded by the hard deadline.
        inputNeedsPaint = false;
        settleFrame = requestAnimationFrame(() => {
          settleFrame = requestAnimationFrame(() => {
            settleFrame = null;
            scheduleSettle();
          });
        });
      }, Math.max(0, READING_ANCHOR_SETTLE_MS - idle));
    };

    if (isPrepend) {
      scheduleSettle();
      deadlineTimer = setTimeout(releasePrepend, READING_ANCHOR_MAX_MS);
    }

    sessionReconcileRef.current = reconcileLayout;
    sessionApplyScrollDeltaRef.current = gateway.applyScrollDelta;
    sessionSyncBaselineRef.current = () => {
      if (state && resolveContent()) {
        settleBaseline();
        return;
      }
      if (!isPrepend) captureCurrent();
    };
    sessionAdvanceBaselineRef.current = (actualScrollTop: number) => {
      if (!state) return;
      const deltaPx = actualScrollTop - state.heldScrollTop;
      if (Math.abs(deltaPx) < 0.05) return;
      state.heldScrollTop = actualScrollTop;
      state.heldViewportDocTop += deltaPx;
      if (state.backup) state.backup.heldViewportDocTop += deltaPx;
    };
    sessionDisposeRef.current = () => {
      clearIdleRecapture();
      if (settleTimer !== null) clearTimeout(settleTimer);
      if (settleFrame !== null) cancelAnimationFrame(settleFrame);
      if (deadlineTimer !== null) clearTimeout(deadlineTimer);
      gateway.dispose();
      stopFollowing();
      scrollListenTarget.removeEventListener("scroll", onScroll, true);
      for (const event of inputEvents) root.removeEventListener(event, onUserInput);
      ownerWindow?.removeEventListener("pointerup", onPointerRelease);
      ownerWindow?.removeEventListener("pointercancel", onPointerRelease);
      ownerWindow?.removeEventListener("touchend", onTouchRelease);
      ownerWindow?.removeEventListener("touchcancel", onTouchRelease);
    };
  }, [root, stopSession]);

  const release = useCallback(() => {
    stopSession();
    if (readingDesiredRef.current) startUnifiedSession("reading");
  }, [startUnifiedSession, stopSession]);

  const setReadingMode = useCallback((active: boolean) => {
    readingDesiredRef.current = active;
    if (!active) {
      if (activeModeRef.current === "reading") stopSession();
      return;
    }
    if (activeModeRef.current === "idle") startUnifiedSession("reading");
  }, [startUnifiedSession, stopSession]);

  const reconcile = useCallback(() => {
    sessionReconcileRef.current?.();
  }, []);

  /**
   * Aligns held scroll/document baselines to `actualScrollTop` after an external
   * synchronous anchor compensation (such as under-filled top-spacer overflow)
   * already positioned `root.scrollTop` so the anchored row is at its exact
   * pre-prepend viewport Y, preventing double-application even if Virtuoso
   * nudged `scrollTop` between `snapshot()` and this write.
   */
  const syncBaselineToScrollTop = useCallback((actualScrollTop: number) => {
    const alignSnapshot = (snap: ReadingAnchorSnapshot): ReadingAnchorSnapshot => {
      const deltaPx = actualScrollTop - snap.heldScrollTop;
      if (Math.abs(deltaPx) < 0.05) return snap;
      return {
        ...snap,
        heldScrollTop: actualScrollTop,
        heldViewportDocTop: snap.heldViewportDocTop + deltaPx,
        backup: snap.backup
          ? {
              rowId: snap.backup.rowId,
              heldViewportDocTop: snap.backup.heldViewportDocTop + deltaPx,
            }
          : null,
      };
    };
    activeUncorrectedSnapshotRef.current = null;
    if (pendingRef.current) {
      pendingRef.current = {
        key: pendingRef.current.key,
        snapshot: alignSnapshot(pendingRef.current.snapshot),
      };
    }
    sessionAdvanceBaselineRef.current?.(actualScrollTop);
  }, []);

  const snapshot = useCallback((key: unknown) => {
    if (!root) return;
    if (pendingRef.current?.key === key) return;
    // Preserve an uncorrected snapshot from a back-to-back prepend whose first
    // layout commit has not settled yet.
    const snap = activeUncorrectedSnapshotRef.current ?? captureReadingAnchorSnapshot(root);
    pendingRef.current = snap ? { key, snapshot: snap } : null;
  }, [root]);

  const snapshotHeaderShift = useCallback((key: unknown) => {
    if (!root) return;
    if (pendingHeaderShiftRef.current?.key === key) return;
    const snap = captureReadingAnchorSnapshot(root);
    pendingHeaderShiftRef.current = snap ? { key, snapshot: snap } : null;
  }, [root]);

  /**
   * Synchronously absorbs a header-only height change (e.g. an in-place older
   * messages skeleton mounting or unmounting without a Virtuoso item prepend)
   * inside `useLayoutEffect` before paint.
   */
  const applyHeaderShift = useCallback((key: unknown): number => {
    const pending = pendingHeaderShiftRef.current;
    pendingHeaderShiftRef.current = null;
    if (!root || !pending || pending.key !== key) return 0;
    const content = readingAnchorContent(root, pending.snapshot.rowId);
    if (!content) return 0;
    const layoutDelta = (root.scrollTop + content.getBoundingClientRect().top) - pending.snapshot.heldViewportDocTop;
    if (Math.abs(layoutDelta) < 0.5) return 0;
    const { applied, clamped } = sessionApplyScrollDeltaRef.current
      ? sessionApplyScrollDeltaRef.current(layoutDelta)
      : (() => {
          const before = root.scrollTop;
          root.scrollTop += layoutDelta;
          const actual = root.scrollTop - before;
          return { applied: actual, clamped: Math.abs(layoutDelta - actual) >= 1 };
        })();
    sessionSyncBaselineRef.current?.(applied, clamped);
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
    startUnifiedSession("prepend", {
      snapshot: pending.snapshot,
      resolveRowId: options?.resolveRowId,
      onMissingAnchor: options?.onMissingAnchor,
    });
  }, [root, startUnifiedSession]);

  /**
   * Keeps a message a jump has just landed on in place while rows above it
   * finish measuring/loading. Releases immediately on the reader's first input
   * anywhere on the page or on any external scroll movement.
   */
  const hold = useCallback((rowId: string) => {
    if (!root) return;
    stopSession();
    const content = readingAnchorContent(root, rowId);
    if (!content) return;
    activeModeRef.current = "hold";
    let heldScrollTop = root.scrollTop;
    let heldViewportDocTop = heldScrollTop + content.getBoundingClientRect().top;

    const gateway = installSingleOwnerScrollByGateway(root, (topDelta, nativeScrollBy) => {
      if (readingAnchorContent(root, rowId)) {
        correctLayout();
        return;
      }
      nativeScrollBy(topDelta);
      release();
    });

    const correctLayout = () => {
      if (activeModeRef.current !== "hold") return;
      const currentContent = readingAnchorContent(root, rowId);
      if (!currentContent) {
        release();
        return;
      }
      const layoutDelta = (root.scrollTop + currentContent.getBoundingClientRect().top) - heldViewportDocTop;
      if (Math.abs(layoutDelta) >= 0.5) {
        gateway.applyScrollDelta(layoutDelta);
      }
      heldScrollTop = root.scrollTop;
      heldViewportDocTop = heldScrollTop + currentContent.getBoundingClientRect().top;
    };

    const onScroll = () => {
      if (activeModeRef.current !== "hold") return;
      if (Math.abs(root.scrollTop - heldScrollTop) >= 0.5) {
        release();
      }
    };

    const stopFollowing = followTimelineLayout(root, rowId, correctLayout, "full");
    root.addEventListener("scroll", onScroll, { passive: true, capture: true });
    const page = root.ownerDocument;
    const readerEvents = ["wheel", "touchstart", "keydown", "pointerdown"] as const;
    for (const event of readerEvents) page.addEventListener(event, release, { passive: true, capture: true });

    sessionReconcileRef.current = correctLayout;
    sessionApplyScrollDeltaRef.current = gateway.applyScrollDelta;
    sessionSyncBaselineRef.current = () => {
      const currentContent = readingAnchorContent(root, rowId);
      if (!currentContent) return;
      heldScrollTop = root.scrollTop;
      heldViewportDocTop = heldScrollTop + currentContent.getBoundingClientRect().top;
    };
    sessionDisposeRef.current = () => {
      gateway.dispose();
      stopFollowing();
      root.removeEventListener("scroll", onScroll, true);
      for (const event of readerEvents) page.removeEventListener(event, release, true);
    };
  }, [release, root, stopSession]);

  useEffect(() => () => {
    readingDesiredRef.current = false;
    stopSession();
  }, [root, stopSession]);

  return useMemo(
    () => ({ snapshot, snapshotHeaderShift, applyHeaderShift, apply, hold, release, setReadingMode, reconcile, syncBaselineToScrollTop }),
    [apply, applyHeaderShift, hold, reconcile, release, setReadingMode, snapshot, snapshotHeaderShift, syncBaselineToScrollTop],
  );
}
