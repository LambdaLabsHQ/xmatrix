"use client";

import { scrollPlanReadingCompensate, scrollPlanReadingScrollEvent } from "@xmatrix/core-mbt";
import { useCallback, useEffect, useMemo, useRef } from "react";
import { SCROLLING_MOVES_NO_ROWS } from "./timeline-scroll-rest";

interface ReadingBackupAnchor {
  rowId: string;
  heldViewportDocTop: number;
}

interface ReadingAnchorSnapshot {
  rowId: string;
  offset: number;
  heldViewportDocTop: number;
  heldScrollTop: number;
  backup: ReadingBackupAnchor | null;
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
const INPUT_EVENTS = ["wheel", "touchstart", "touchmove", "keydown", "pointerdown"] as const;
const HOLD_READER_EVENTS = ["wheel", "touchstart", "keydown", "pointerdown"] as const;

function snapshotToAnchorState(snap: ReadingAnchorSnapshot, rowId = snap.rowId): AnchorState {
  return {
    rowId,
    heldViewportDocTop: snap.heldViewportDocTop,
    heldScrollTop: snap.heldScrollTop,
    desiredOffset: snap.offset,
    backup: snap.backup,
  };
}

function listenEvents(
  target: EventTarget | null | undefined,
  events: readonly string[],
  handler: EventListener,
  options: AddEventListenerOptions,
): () => void {
  if (!target) return () => {};
  for (const event of events) target.addEventListener(event, handler, options);
  return () => {
    for (const event of events) target.removeEventListener(event, handler, options.capture);
  };
}

export function readingRowContentElement(row: HTMLElement): HTMLElement {
  const fold =
    (typeof row.closest === "function"
      ? row.closest<HTMLElement>("[data-testid='connector-calls-fold'][data-connector-calls-expanded='false']")
      : null)
    ?? (typeof row.querySelector === "function"
      ? row.querySelector<HTMLElement>(":scope > [data-testid='connector-calls-fold']")
      : null);
  const foldToggle = fold && typeof fold.querySelector === "function"
    ? fold.querySelector<HTMLElement>("[data-testid='connector-calls-fold-toggle']")
    : null;
  if (foldToggle) return foldToggle;

  let child = row.lastElementChild as HTMLElement | null;
  while (child && typeof child.hasAttribute === "function" && child.hasAttribute("data-live-insert-slot")) {
    child = child.previousElementSibling as HTMLElement | null;
  }
  const target = child ?? row;
  return (typeof target.querySelector === "function" ? target.querySelector<HTMLElement>("[data-message-row-content='true']") : null) ?? target;
}

function readingAnchorContent(root: HTMLElement, rowId: string): HTMLElement | null {
  const row = root.ownerDocument.getElementById(rowId);
  return row && root.contains(row) ? readingRowContentElement(row) : null;
}

function captureReadingAnchorSnapshot(root: HTMLElement, preferredRow?: HTMLElement | null): ReadingAnchorSnapshot | null {
  const rootRect = root.getBoundingClientRect();
  const rootTop = rootRect.top;
  const rootBottom = typeof rootRect.bottom === "number" ? rootRect.bottom : Number.POSITIVE_INFINITY;
  const scrollTop = root.scrollTop;
  const activeElement = root.ownerDocument?.activeElement as HTMLElement | null | undefined;
  const focusedRow = preferredRow
    ?? (activeElement && typeof activeElement.closest === "function" ? activeElement.closest<HTMLElement>("[id^='message:']") : null);
  if (focusedRow && root.contains(focusedRow)) {
    const rect = readingRowContentElement(focusedRow).getBoundingClientRect();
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
    const rect = readingRowContentElement(row).getBoundingClientRect();
    if (rect.bottom <= rootTop) continue;
    if (rect.top >= rootBottom && clippedFallback) break;
    if (!chosen) {
      if (rect.top >= rootTop - 1) chosen = { rowId: row.id, offset: rect.top - rootTop, rectTop: rect.top };
      else if (!clippedFallback) clippedFallback = {
        rowId: row.id,
        offset: row.getBoundingClientRect().top - rootTop,
        rectTop: rect.top,
      };
      continue;
    }
    if (rect.top < rootBottom) backup = { rowId: row.id, heldViewportDocTop: scrollTop + rect.top };
    break;
  }
  const anchor = chosen ?? clippedFallback;
  return anchor
    ? {
      rowId: anchor.rowId,
      offset: anchor.offset,
      heldViewportDocTop: scrollTop + anchor.rectTop,
      heldScrollTop: scrollTop,
      backup,
    }
    : null;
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
) {
  const hasNative = typeof root.scrollBy === "function";
  const hasOwn = Object.prototype.hasOwnProperty.call(root, "scrollBy");
  const original = root.scrollBy;

  const nativeScrollBy = (delta: number) => {
    if (hasNative) (original as (options: ScrollToOptions) => void).call(root, {
      top: delta,
      behavior: "auto",
    });
    else root.scrollTop += delta;
  };

  const applyScrollDelta = (delta: number) => {
    const before = root.scrollTop;
    nativeScrollBy(delta);
    const after = root.scrollTop;
    const applied = after - before;
    const scrollHeight = typeof root.scrollHeight === "number" ? root.scrollHeight : 0;
    const clientHeight = typeof root.clientHeight === "number" ? root.clientHeight : 0;
    const maxScrollTop = scrollHeight > 0 ? Math.max(0, scrollHeight - clientHeight) : 0;
    const hitBound = (delta < 0 && scrollHeight > 0 && after <= 0.5) || (delta > 0 && maxScrollTop > 0 && after >= maxScrollTop - 1);
    return { applied, clamped: Math.abs(delta - applied) >= 1, hitBound };
  };

  if (!hasNative) return { applyScrollDelta, dispose: () => {} };

  const wrapped: typeof root.scrollBy = function singleOwnerScrollBy(this: Element, ...args: unknown[]) {
    const topDelta = extractScrollByTop(args[0], args[1]);
    if (topDelta === null || Math.abs(topDelta) < 0.5) return (original as (...a: unknown[]) => void).apply(this, args);
    onVirtuosoScrollBy(topDelta, nativeScrollBy);
  };
  root.scrollBy = wrapped;

  return {
    applyScrollDelta,
    dispose: () => {
      if (root.scrollBy !== wrapped) return;
      if (hasOwn) root.scrollBy = original;
      else delete (root as { scrollBy?: typeof root.scrollBy }).scrollBy;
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
  let disposeMutations: (() => void) | null = null;
  if (mode === "full") {
    observeTimelineBoxes(root, observer);
    const mutations = new MutationObserver(onLayout);
    mutations.observe(root, { subtree: true, childList: true, attributes: true, attributeFilter: ["style"] });
    disposeMutations = () => mutations.disconnect();
  } else {
    const list = typeof root.querySelector === "function"
      ? root.querySelector<HTMLElement>("[data-testid='virtuoso-item-list']")
      : null;
    observer.observe(root, { box: "border-box" });
    if (list) {
      if (list.parentElement) {
        for (const child of list.parentElement.children) observer.observe(child, { box: "border-box" });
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
      const mutations = new MutationObserver(() => {
        const nextPaddingTop = list.style.paddingTop;
        if (nextPaddingTop === lastPaddingTop) return;
        lastPaddingTop = nextPaddingTop;
        if (probeArmed) return;
        probeArmed = true;
        postLayoutProbe.observe(list, { box: "border-box" });
      });
      mutations.observe(list, { attributes: true, attributeFilter: ["style"] });
      disposeMutations = () => {
        probeArmed = false;
        postLayoutProbe.disconnect();
        mutations.disconnect();
      };
    } else {
      observeTimelineBoxes(root, observer);
    }
  }
  if (row && root.contains(row)) observer.observe(row, { box: "border-box" });
  return () => {
    observer.disconnect();
    disposeMutations?.();
  };
}

export function useTimelineReadingAnchor(root: HTMLElement | null) {
  const pendingRef = useRef<{ key: unknown; snapshot: ReadingAnchorSnapshot } | null>(null);
  const pendingHeaderShiftRef = useRef<{ key: unknown; snapshot: ReadingAnchorSnapshot } | null>(null);
  const activeUncorrectedSnapshotRef = useRef<ReadingAnchorSnapshot | null>(null);
  const activeModeRef = useRef<"idle" | "reading" | "prepend" | "hold">("idle");
  const readingDesiredRef = useRef(false);
  const iosInputUntilRef = useRef(-1);

  const sessionRef = useRef<{
    dispose: () => void;
    reconcile: () => void;
    syncBaseline: (appliedDelta: number, clamped: boolean) => void;
    applyScrollDelta: (delta: number) => { applied: number; clamped: boolean };
  } | null>(null);

  const stopSession = useCallback(() => {
    sessionRef.current?.dispose();
    sessionRef.current = null;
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
      return (state = snap ? snapshotToAnchorState(snap) : null);
    };
    const scheduleIdleRecapture = (now: number) => {
      clearIdleRecapture();
      const delay = pointerHeld || touchHeld ? USER_SCROLL_TAIL_MS : Math.max(USER_SCROLL_TAIL_MS, Math.ceil(iosInputUntilRef.current - now) + 2);
      idleRecaptureTimer = setTimeout(() => {
        idleRecaptureTimer = null;
        if (activeModeRef.current !== "reading") return;
        const t = performance.now();
        if (isIosUserScrolling(t)) scheduleIdleRecapture(t);
        else captureCurrent();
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
        if (!isPrepend) captureCurrent();
        return null;
      }
      const content = resolveContent();
      if (!content) {
        if (isPrepend) {
          if (!prependCorrected && !missingAnchorNotified && prependConfig?.onMissingAnchor) {
            missingAnchorNotified = true;
            prependConfig.onMissingAnchor(state.rowId, state.desiredOffset);
          } else if (prependCorrected) {
            releasePrepend();
          }
          return null;
        }
        captureCurrent();
        return null;
      }
      const contentTop = content.getBoundingClientRect().top;
      const viewportDocTop = root.scrollTop + contentTop;
      return {
        content, contentTop, viewportDocTop,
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

    const releaseIfIosPrependScrolled = () => {
      if (!isPrepend || !SCROLLING_MOVES_NO_ROWS || !state || root.scrollTop === state.heldScrollTop) return false;
      iosInputUntilRef.current = Math.max(iosInputUntilRef.current, performance.now() + USER_SCROLL_TAIL_MS);
      releasePrepend();
      return true;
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
      if (isPrepend && state) {
        const applied = root.scrollTop - prevScrollTop;
        state.heldScrollTop = root.scrollTop;
        state.heldViewportDocTop += applied;
        if (state.backup) state.backup.heldViewportDocTop += applied;
      } else if (!isPrepend) {
        captureCurrent();
      }
    });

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
        state.heldScrollTop = root.scrollTop;
        state.heldViewportDocTop += applied;
        syncBackupBaseline();
      } else {
        settleBaseline();
      }
    };

    const creditBrowserBottomClamp = (sample: { scrollDelta: number; layoutDelta: number }): boolean => {
      if (!state || sample.scrollDelta > -0.5 || sample.layoutDelta > -0.5) return false;
      const maxScrollTop = Math.max(0, root.scrollHeight - root.clientHeight);
      const atClampBound = root.scrollTop >= maxScrollTop - 1 && state.heldScrollTop > maxScrollTop + 0.5;
      const passiveShrinkClamp = isPrepend && !userInputDuringPrepend && sample.scrollDelta >= sample.layoutDelta - 2;
      if (!atClampBound && !passiveShrinkClamp) return false;
      const clampedDelta = root.scrollTop - state.heldScrollTop;
      state.heldScrollTop = root.scrollTop;
      state.heldViewportDocTop += clampedDelta;
      if (state.backup) state.backup.heldViewportDocTop += clampedDelta;
      sample.scrollDelta = 0;
      sample.layoutDelta -= clampedDelta;
      return true;
    };

    const reconcileLayout = () => {
      if (activeModeRef.current !== mode || releaseIfIosPrependScrolled()) return;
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
      if (plan.action === "noop") {
        if (isPrepend && !prependCorrected) {
          prependCorrected = true;
          activeUncorrectedSnapshotRef.current = null;
        }
      } else if (plan.action === "apply_layout") {
        applyLayoutCorrection(plan.correction);
        if (plan.captureAfter) scheduleIdleRecapture(now);
      } else {
        settleBaseline(sample);
        if (plan.action === "capture_current" && blockWriteDuringScroll) scheduleIdleRecapture(now);
      }
    };

    const onScroll = (event?: Event) => {
      if ((event?.target && event.target !== root) || activeModeRef.current !== mode || releaseIfIosPrependScrolled()) return;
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
      if (plan.action === "apply_layout") applyLayoutCorrection(plan.correction);
      else if (plan.action === "settle_held") settleBaseline(sample);
      else if (plan.action === "capture_current") {
        settleBaseline(sample);
        if (!isPrepend) scheduleIdleRecapture(now);
      }
    };

    const onUserInput = (event: Event) => {
      if (event.type === "pointermove" && (event as PointerEvent).buttons === 0) return;
      const now = performance.now();
      if (event.type === "pointerdown") pointerHeld = true;
      if (event.type === "touchstart" || event.type === "touchmove") touchHeld = true;
      if (SCROLLING_MOVES_NO_ROWS && event.type !== "keydown") {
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
      if (SCROLLING_MOVES_NO_ROWS) iosInputUntilRef.current = Math.max(iosInputUntilRef.current, performance.now() + USER_SCROLL_TAIL_MS);
    };
    const onTouchRelease = (event: Event) => {
      if (!touchHeld || (event as TouchEvent).touches?.length) return;
      touchHeld = false;
      if (SCROLLING_MOVES_NO_ROWS) iosInputUntilRef.current = Math.max(iosInputUntilRef.current, performance.now() + USER_SCROLL_TAIL_MS);
    };

    if (isPrepend && prependConfig) {
      const resolvedRowId = prependConfig.resolveRowId ? prependConfig.resolveRowId(prependConfig.snapshot.rowId) : prependConfig.snapshot.rowId;
      state = snapshotToAnchorState(prependConfig.snapshot, resolvedRowId);
      activeUncorrectedSnapshotRef.current = { ...prependConfig.snapshot, rowId: resolvedRowId };
    } else {
      captureCurrent();
    }

    let stopFollowing = followTimelineLayout(root, state?.rowId ?? "", reconcileLayout, isPrepend ? "full" : "reading");
    const onFocusIn = (event: FocusEvent) => {
      if (isPrepend || activeModeRef.current !== "reading") return;
      const target = event.target as HTMLElement | null;
      if (!target?.isContentEditable && target?.tagName !== "TEXTAREA" && target?.tagName !== "INPUT") return;
      const focusedRow = typeof target.closest === "function" ? target.closest<HTMLElement>("[id^='message:']") : null;
      if (!focusedRow || !root.contains(focusedRow)) return;
      const prevRowId = state?.rowId ?? "";
      const nextState = captureCurrent(focusedRow);
      if (nextState && nextState.rowId !== prevRowId) {
        stopFollowing();
        stopFollowing = followTimelineLayout(root, nextState.rowId, reconcileLayout, "reading");
      }
    };

    const ownerWindow = root.ownerDocument?.defaultView;
    const unbindListeners = [
      listenEvents(root.parentElement ?? root, ["scroll"], onScroll, { passive: true, capture: true }),
      listenEvents(root, ["focusin"], onFocusIn as EventListener, {}),
      listenEvents(root, INPUT_EVENTS, onUserInput, { passive: true }),
      listenEvents(ownerWindow, ["pointerup", "pointercancel"], onPointerRelease, { passive: true }),
      listenEvents(ownerWindow, ["touchend", "touchcancel"], onTouchRelease, { passive: true }),
    ];

    const scheduleSettle = () => {
      settleTimer = setTimeout(() => {
        settleTimer = null;
        if (activeModeRef.current !== "prepend") return;
        const now = performance.now();
        if (state && now - lastInputAt <= READING_ANCHOR_MAX_MS) {
          const content = resolveContent();
          if (content && Math.abs((root.scrollTop + content.getBoundingClientRect().top) - state.heldViewportDocTop) >= 0.5 && !isIosUserScrolling(now)) {
            reconcileLayout();
            scheduleSettle();
            return;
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
        inputNeedsPaint = false;
        settleFrame = requestAnimationFrame(() => {
          settleFrame = requestAnimationFrame(() => {
            settleFrame = null;
            scheduleSettle();
          });
        });
      }, Math.max(0, READING_ANCHOR_SETTLE_MS - (performance.now() - lastActivityAt)));
    };
    if (isPrepend) {
      scheduleSettle();
      deadlineTimer = setTimeout(releasePrepend, READING_ANCHOR_MAX_MS);
    }

    sessionRef.current = {
      reconcile: reconcileLayout,
      applyScrollDelta: gateway.applyScrollDelta,
      syncBaseline: () => {
        if (state && resolveContent()) settleBaseline();
        else if (!isPrepend) captureCurrent();
      },
      dispose: () => {
        clearIdleRecapture();
        if (settleTimer !== null) clearTimeout(settleTimer);
        if (settleFrame !== null) cancelAnimationFrame(settleFrame);
        if (deadlineTimer !== null) clearTimeout(deadlineTimer);
        gateway.dispose();
        stopFollowing();
        for (const unbind of unbindListeners) unbind();
      },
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

  const reconcile = useCallback(() => { sessionRef.current?.reconcile(); }, []);

  const snapshot = useCallback((key: unknown) => {
    if (!root || pendingRef.current?.key === key) return;
    const snap = activeUncorrectedSnapshotRef.current ?? captureReadingAnchorSnapshot(root);
    pendingRef.current = snap ? { key, snapshot: snap } : null;
  }, [root]);

  const snapshotHeaderShift = useCallback((key: unknown) => {
    if (!root || pendingHeaderShiftRef.current?.key === key) return;
    const snap = captureReadingAnchorSnapshot(root);
    pendingHeaderShiftRef.current = snap ? { key, snapshot: snap } : null;
  }, [root]);

  const applyHeaderShift = useCallback((key: unknown): number => {
    const pending = pendingHeaderShiftRef.current;
    pendingHeaderShiftRef.current = null;
    if (!root || !pending || pending.key !== key) return 0;
    const content = readingAnchorContent(root, pending.snapshot.rowId);
    if (!content) return 0;
    const viewportShift = content.getBoundingClientRect().top - (pending.snapshot.heldViewportDocTop - pending.snapshot.heldScrollTop);
    if (Math.abs(viewportShift) < 0.5) {
      sessionRef.current?.syncBaseline(0, false);
      return 0;
    }
    const { applied, clamped } = sessionRef.current
      ? sessionRef.current.applyScrollDelta(viewportShift)
      : (() => {
          const before = root.scrollTop;
          root.scrollTop += viewportShift;
          const actual = root.scrollTop - before;
          return { applied: actual, clamped: Math.abs(viewportShift - actual) >= 1 };
        })();
    sessionRef.current?.syncBaseline(applied, clamped);
    return applied;
  }, [root]);

  const apply = useCallback((
    key: unknown,
    options?: {
      resolveRowId?: (rowId: string) => string;
      onMissingAnchor?: (rowId: string, offset: number) => void;
      expectedHeaderShrinkPx?: number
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
      const cur = readingAnchorContent(root, rowId);
      if (!cur) {
        release();
        return;
      }
      const layoutDelta = (root.scrollTop + cur.getBoundingClientRect().top) - heldViewportDocTop;
      if (Math.abs(layoutDelta) >= 0.5) gateway.applyScrollDelta(layoutDelta);
      heldScrollTop = root.scrollTop;
      heldViewportDocTop = heldScrollTop + cur.getBoundingClientRect().top;
    };
    const onScroll = () => {
      if (activeModeRef.current === "hold" && Math.abs(root.scrollTop - heldScrollTop) >= 0.5) release();
    };
    const stopFollowing = followTimelineLayout(root, rowId, correctLayout, "full");
    const unbindScroll = listenEvents(root, ["scroll"], onScroll, { passive: true, capture: true });
    const unbindReader = listenEvents(root.ownerDocument, HOLD_READER_EVENTS, release, {
      passive: true,
      capture: true,
    });

    sessionRef.current = {
      reconcile: correctLayout,
      applyScrollDelta: gateway.applyScrollDelta,
      syncBaseline: () => {
        const cur = readingAnchorContent(root, rowId);
        if (!cur) return;
        heldScrollTop = root.scrollTop;
        heldViewportDocTop = heldScrollTop + cur.getBoundingClientRect().top;
      },
      dispose: () => {
        gateway.dispose();
        stopFollowing();
        unbindScroll();
        unbindReader();
      },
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
