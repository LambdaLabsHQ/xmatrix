"use client";

import {
  traComputeHeaderShift,
  traComputeIdleRecaptureDelay,
  traComputeScrollDeltaOutcome,
  traCreditBrowserBottomClamp,
  traPlanHoldLayoutDelta,
  traPlanLayoutCorrectionState,
  traPlanSettleTick,
  traPlanUserInput,
  traSelectAnchorCandidate,
  type MbtAnchorRowCandidate,
} from "#mbt/cache_history_models";
import { scrollPlanReadingCompensate, scrollPlanReadingScrollEvent } from "@xmatrix/core-mbt";
import { useCallback, useEffect, useMemo, useRef } from "react";

import { SCROLLING_MOVES_NO_ROWS } from "./timeline-scroll-rest";

/* Single-owner timeline scroll anchor.
   Pure anchor selection, clamp credit, and settle state transitions live in `#mbt/cache_history_models`. */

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

function captureReadingAnchorSnapshot(root: HTMLElement, preferredRow?: HTMLElement | null): ReadingAnchorSnapshot | null {
  const rootRect = root.getBoundingClientRect();
  const rootTop = rootRect.top;
  const rootBottom = typeof rootRect.bottom === "number" ? rootRect.bottom : Number.POSITIVE_INFINITY;
  const scrollTop = root.scrollTop;
  const activeElement = root.ownerDocument?.activeElement as HTMLElement | null | undefined;
  const focusedRow = preferredRow
    ?? (activeElement && typeof activeElement.closest === "function"
      ? activeElement.closest<HTMLElement>("[id^='message:']")
      : null);
  let hasFocused = false;
  let focusedId = "";
  let focusedTop = 0;
  let focusedBottom = 0;
  if (focusedRow && root.contains(focusedRow)) {
    const rect = readingRowContentElement(focusedRow).getBoundingClientRect();
    hasFocused = true;
    focusedId = focusedRow.id;
    focusedTop = rect.top;
    focusedBottom = rect.bottom;
  }
  const candidates: MbtAnchorRowCandidate[] = [];
  if (!hasFocused || !(focusedBottom > rootTop && focusedTop < rootBottom)) {
    for (const row of root.querySelectorAll<HTMLElement>("[id^='message:']")) {
      const rect = readingRowContentElement(row).getBoundingClientRect();
      candidates.push({
        rowId: row.id,
        contentTop: rect.top,
        contentBottom: rect.bottom,
        rowTop: rect.top < rootTop - 1 && rect.bottom > rootTop ? row.getBoundingClientRect().top : rect.top,
      });
    }
  }
  const selected = traSelectAnchorCandidate(
    rootTop,
    rootBottom,
    scrollTop,
    hasFocused,
    focusedId,
    focusedTop,
    focusedBottom,
    candidates,
  );
  if (!selected) return null;
  return {
    rowId: selected.rowId,
    offset: selected.offset,
    heldViewportDocTop: selected.heldViewportDocTop,
    heldScrollTop: selected.heldScrollTop,
    backup: selected.hasBackup
      ? { rowId: selected.backupRowId, heldViewportDocTop: selected.backupHeldViewportDocTop }
      : null,
  };
}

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

function installSingleOwnerScrollByGateway(
  root: HTMLElement,
  onVirtuosoScrollBy: (topDelta: number, nativeScrollBy: (delta: number) => void) => void,
): {
  applyScrollDelta: (delta: number) => { applied: number; clamped: boolean; hitBound: boolean };
  dispose: () => void;
} {
  const hasNative = typeof root.scrollBy === "function";
  const hasOwn = Object.prototype.hasOwnProperty.call(root, "scrollBy");
  const original = root.scrollBy;

  const nativeScrollBy = (delta: number) => {
    if (hasNative) (original as (options: ScrollToOptions) => void).call(root, { top: delta, behavior: "auto" });
    else root.scrollTop += delta;
  };

  const applyScrollDelta = (delta: number) => {
    const before = root.scrollTop;
    nativeScrollBy(delta);
    return traComputeScrollDeltaOutcome(
      delta,
      before,
      root.scrollTop,
      typeof root.scrollHeight === "number" ? root.scrollHeight : 0,
      typeof root.clientHeight === "number" ? root.clientHeight : 0,
    );
  };

  if (!hasNative) return { applyScrollDelta, dispose: () => {} };

  const wrapped: typeof root.scrollBy = function singleOwnerScrollBy(this: Element, ...args: unknown[]) {
    const topDelta = extractScrollByTop(args[0], args[1]);
    if (topDelta === null || Math.abs(topDelta) < 0.5) {
      return (original as (...a: unknown[]) => void).apply(this, args);
    }
    onVirtuosoScrollBy(topDelta, nativeScrollBy);
  };
  root.scrollBy = wrapped;

  return {
    applyScrollDelta,
    dispose: () => {
      if (root.scrollBy === wrapped) {
        if (hasOwn) root.scrollBy = original;
        else delete (root as { scrollBy?: typeof root.scrollBy }).scrollBy;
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
    mutations.observe(root, { subtree: true, childList: true, attributes: true, attributeFilter: ["style"] });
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
  const sessionApplyScrollDeltaRef = useRef<((delta: number) => { applied: number; clamped: boolean }) | null>(null);

  const stopSession = useCallback(() => {
    sessionDisposeRef.current?.();
    sessionDisposeRef.current = null;
    sessionReconcileRef.current = null;
    sessionSyncBaselineRef.current = null;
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

    const startedAt = performance.now();
    let lastActivityAt = startedAt;
    let lastInputAt = startedAt;
    let prependCorrected = false;
    let missingAnchorNotified = false;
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

    const captureCurrent = (preferredRow?: HTMLElement | null): AnchorState | null => {
      clearIdleRecapture();
      const snap = captureReadingAnchorSnapshot(root, preferredRow);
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
      const delay = traComputeIdleRecaptureDelay(
        now,
        iosInputUntilRef.current,
        pointerHeld,
        touchHeld,
        USER_SCROLL_TAIL_MS,
      );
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
          if (!prependCorrected && !missingAnchorNotified && prependConfig?.onMissingAnchor) {
            missingAnchorNotified = true;
            prependConfig.onMissingAnchor(state.rowId, state.desiredOffset);
            return null;
          }
          if (prependCorrected) releasePrepend();
          return null;
        }
        captureCurrent();
        return null;
      }
      const contentTop = content.getBoundingClientRect().top;
      const viewportDocTop = root.scrollTop + contentTop;
      return {
        content,
        contentTop,
        viewportDocTop,
        layoutDelta: viewportDocTop - state.heldViewportDocTop,
        scrollDelta: root.scrollTop - state.heldScrollTop,
      };
    };

    const syncBackupBaseline = () => {
      if (!state?.backup) return;
      const backupEl = readingAnchorContent(root, state.backup.rowId);
      if (backupEl) state.backup.heldViewportDocTop = root.scrollTop + backupEl.getBoundingClientRect().top;
      else state.backup = null;
    };

    const settleBaseline = (measured?: { readonly viewportDocTop: number; readonly layoutDelta?: number }) => {
      if (!state) return;
      if (measured) {
        state.heldScrollTop = root.scrollTop;
        state.heldViewportDocTop = measured.viewportDocTop;
        if (measured.layoutDelta === undefined || Math.abs(measured.layoutDelta) >= 0.5) syncBackupBaseline();
        return;
      }
      const content = resolveContent();
      if (!content) {
        if (!isPrepend) captureCurrent();
        return;
      }
      state.heldScrollTop = root.scrollTop;
      state.heldViewportDocTop = root.scrollTop + content.getBoundingClientRect().top;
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

    const gateway = installSingleOwnerScrollByGateway(root, (topDelta, nativeScrollBy) => {
      if (SCROLLING_MOVES_NO_ROWS) {
        nativeScrollBy(topDelta);
        if (state && resolveContent()) settleBaseline();
        else if (!isPrepend) captureCurrent();
        return;
      }
      if (state && resolveContent()) {
        reconcileLayout();
        return;
      }
      const prevScrollTop = root.scrollTop;
      nativeScrollBy(topDelta);
      if (isPrepend) advanceMissingAnchorScroll(prevScrollTop);
      else captureCurrent();
    });

    const applyLayoutCorrection = (correction: number) => {
      const { applied, clamped, hitBound } = gateway.applyScrollDelta(correction);
      if (isPrepend) lastActivityAt = performance.now();
      const plan = traPlanLayoutCorrectionState(
        correction,
        applied,
        clamped,
        hitBound,
        isPrepend,
        prependCorrected,
        root.scrollTop,
        state?.heldViewportDocTop ?? 0,
      );
      prependCorrected = plan.nextPrependCorrected;
      if (plan.clearUncorrected) activeUncorrectedSnapshotRef.current = null;
      if (state && plan.advanceByApplied) {
        state.heldScrollTop = plan.nextHeldScrollTop;
        state.heldViewportDocTop = plan.nextHeldViewportDocTop;
        syncBackupBaseline();
      } else {
        settleBaseline();
      }
    };

    const creditBrowserBottomClamp = (sample: { scrollDelta: number; layoutDelta: number }): boolean => {
      if (!state) return false;
      const res = traCreditBrowserBottomClamp(
        root.scrollTop,
        root.scrollHeight,
        root.clientHeight,
        state.heldScrollTop,
        state.heldViewportDocTop,
        sample.scrollDelta,
        sample.layoutDelta,
        isPrepend,
        userInputDuringPrepend,
      );
      if (!res.credited) return false;
      state.heldScrollTop = res.nextHeldScrollTop;
      state.heldViewportDocTop = res.nextHeldViewportDocTop;
      if (state.backup) state.backup.heldViewportDocTop += res.clampedDelta;
      sample.scrollDelta = res.nextScrollDelta;
      sample.layoutDelta = res.nextLayoutDelta;
      return true;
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
      if (!isPrepend && state && Math.abs(root.scrollTop - state.heldScrollTop) < 0.5) return;
      const sample = inspectAnchor();
      if (!sample || !state) return;
      if (isPrepend && Math.abs(sample.scrollDelta) >= 0.5) lastActivityAt = now;
      if (creditBrowserBottomClamp(sample)) {
        if (Math.abs(sample.layoutDelta) >= 0.5) applyLayoutCorrection(sample.layoutDelta);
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
          settleBaseline(sample);
          if (!isPrepend) scheduleIdleRecapture(now);
          return;
      }
    };

    const onUserInput = (event: Event) => {
      const now = performance.now();
      const plan = traPlanUserInput(
        event.type,
        event.type === "pointermove" ? (event as PointerEvent).buttons : 1,
        now,
        pointerHeld,
        touchHeld,
        iosInputUntilRef.current,
        SCROLLING_MOVES_NO_ROWS,
        isPrepend,
        USER_SCROLL_TAIL_MS,
      );
      if (plan.ignore) return;
      pointerHeld = plan.nextPointerHeld;
      touchHeld = plan.nextTouchHeld;
      iosInputUntilRef.current = plan.nextIosInputUntil;
      if (plan.shouldReleasePrepend) {
        releasePrepend();
        return;
      }
      if (plan.markPrependInput) {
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
      activeUncorrectedSnapshotRef.current = { ...snap, rowId: resolvedRowId };
    } else {
      captureCurrent();
    }

    let stopFollowing = followTimelineLayout(root, state?.rowId ?? "", reconcileLayout, isPrepend ? "full" : "reading");
    const onFocusIn = (event: FocusEvent) => {
      if (isPrepend || activeModeRef.current !== "reading") return;
      const target = event.target as HTMLElement | null;
      if (!target?.isContentEditable && target?.tagName !== "TEXTAREA" && target?.tagName !== "INPUT") return;
      const focusedRow = target && typeof target.closest === "function"
        ? target.closest<HTMLElement>("[id^='message:']")
        : null;
      if (!focusedRow || !root.contains(focusedRow)) return;
      const prevRowId = state?.rowId ?? "";
      const nextState = captureCurrent(focusedRow);
      if (nextState && nextState.rowId !== prevRowId) {
        stopFollowing();
        stopFollowing = followTimelineLayout(root, nextState.rowId, reconcileLayout, "reading");
      }
    };

    const scrollListenTarget: HTMLElement = root.parentElement ?? root;
    scrollListenTarget.addEventListener("scroll", onScroll, { passive: true, capture: true });
    root.addEventListener("focusin", onFocusIn);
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
        const content = state ? resolveContent() : null;
        const layoutDelta = content && state
          ? (root.scrollTop + content.getBoundingClientRect().top) - state.heldViewportDocTop
          : 0;
        const plan = traPlanSettleTick(
          now,
          lastActivityAt,
          lastInputAt,
          READING_ANCHOR_MAX_MS,
          READING_ANCHOR_SETTLE_MS,
          Boolean(content),
          layoutDelta,
          isIosUserScrolling(now),
          inputNeedsPaint,
        );
        if (plan.action === "reconcile_and_reschedule") {
          reconcileLayout();
          scheduleSettle();
          return;
        }
        if (plan.action === "reschedule") {
          scheduleSettle();
          return;
        }
        if (plan.action === "paint_then_reschedule") {
          inputNeedsPaint = false;
          settleFrame = requestAnimationFrame(() => {
            settleFrame = requestAnimationFrame(() => {
              settleFrame = null;
              scheduleSettle();
            });
          });
          return;
        }
        releasePrepend();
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
    sessionDisposeRef.current = () => {
      clearIdleRecapture();
      if (settleTimer !== null) clearTimeout(settleTimer);
      if (settleFrame !== null) cancelAnimationFrame(settleFrame);
      if (deadlineTimer !== null) clearTimeout(deadlineTimer);
      gateway.dispose();
      stopFollowing();
      scrollListenTarget.removeEventListener("scroll", onScroll, true);
      root.removeEventListener("focusin", onFocusIn);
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

  const snapshot = useCallback((key: unknown) => {
    if (!root) return;
    if (pendingRef.current?.key === key) return;
    const snap = activeUncorrectedSnapshotRef.current ?? captureReadingAnchorSnapshot(root);
    pendingRef.current = snap ? { key, snapshot: snap } : null;
  }, [root]);

  const snapshotHeaderShift = useCallback((key: unknown) => {
    if (!root) return;
    if (pendingHeaderShiftRef.current?.key === key) return;
    const snap = captureReadingAnchorSnapshot(root);
    pendingHeaderShiftRef.current = snap ? { key, snapshot: snap } : null;
  }, [root]);

  const applyHeaderShift = useCallback((key: unknown): number => {
    const pending = pendingHeaderShiftRef.current;
    pendingHeaderShiftRef.current = null;
    if (!root || !pending || pending.key !== key) return 0;
    const content = readingAnchorContent(root, pending.snapshot.rowId);
    if (!content) return 0;
    const shift = traComputeHeaderShift(
      pending.snapshot.heldViewportDocTop,
      pending.snapshot.heldScrollTop,
      content.getBoundingClientRect().top,
    );
    if (!shift.shouldApply) {
      sessionSyncBaselineRef.current?.(0, false);
      return 0;
    }
    const { applied, clamped } = sessionApplyScrollDeltaRef.current
      ? sessionApplyScrollDeltaRef.current(shift.viewportShift)
      : (() => {
          const before = root.scrollTop;
          root.scrollTop += shift.viewportShift;
          const actual = root.scrollTop - before;
          return { applied: actual, clamped: Math.abs(shift.viewportShift - actual) >= 1 };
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
      const delta = traPlanHoldLayoutDelta(root.scrollTop, currentContent.getBoundingClientRect().top, heldViewportDocTop);
      if (delta.shouldApply) gateway.applyScrollDelta(delta.layoutDelta);
      heldScrollTop = root.scrollTop;
      heldViewportDocTop = heldScrollTop + currentContent.getBoundingClientRect().top;
    };

    const onScroll = () => {
      if (activeModeRef.current !== "hold") return;
      if (Math.abs(root.scrollTop - heldScrollTop) >= 0.5) release();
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
    () => ({ snapshot, snapshotHeaderShift, applyHeaderShift, apply, hold, release, setReadingMode, reconcile }),
    [apply, applyHeaderShift, hold, reconcile, release, setReadingMode, snapshot, snapshotHeaderShift],
  );
}
