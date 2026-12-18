"use client";

import { useCallback, useEffect, useRef, useState, type MouseEvent as ReactMouseEvent, type RefObject } from "react";
import { createPortal } from "react-dom";

import { SelectionToolbarPopover } from "@/components/ui/selection-toolbar-popover";
import { clearSelectionWithin } from "@/lib/clear-selection-within";
import { computeSelectionPopoverPlacement, type SelectionPopoverPlacement } from "./reduction-request";

const POPOVER_PRESS_HOLD_MS = 350;
const POINTER_FRESH_MS = 600;

interface FloatingSelectionState<T> {
  readonly value: T;
  readonly placement: SelectionPopoverPlacement;
}

function subscribeViewportLayoutEvents(listener: () => void): () => void {
  const vv = window.visualViewport;
  window.addEventListener("scroll", listener, true);
  window.addEventListener("resize", listener);
  vv?.addEventListener("resize", listener);
  vv?.addEventListener("scroll", listener);
  return () => {
    window.removeEventListener("scroll", listener, true);
    window.removeEventListener("resize", listener);
    vv?.removeEventListener("resize", listener);
    vv?.removeEventListener("scroll", listener);
  };
}

export function measureSelectionRangeRect(range: Range): DOMRect | null {
  const bounding = range.getBoundingClientRect();
  if (bounding.width > 0 || bounding.height > 0) return bounding;
  const rects = range.getClientRects();
  for (let i = 0; i < rects.length; i += 1) {
    const candidate = rects.item(i);
    if (candidate && (candidate.width > 0 || candidate.height > 0)) return candidate;
  }
  return null;
}

function measureSelectionFocusRect(selection: Selection): {
  readonly left: number;
  readonly right: number;
  readonly top: number;
  readonly bottom: number;
} | null {
  if (!selection.focusNode || typeof document === "undefined") return null;
  try {
    const caret = document.createRange();
    caret.setStart(selection.focusNode, selection.focusOffset);
    caret.collapse(true);
    const rect = measureSelectionRangeRect(caret);
    if (!rect) return null;
    return { left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom };
  } catch {
    return null;
  }
}

function isCoarsePointerDevice(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return false;
  return window.matchMedia("(pointer: coarse)").matches || window.matchMedia("(hover: none)").matches;
}

/**
 * Shared floating selection action popover used for read-only passage selections (Flow comment triggers and
 * Overview briefing Discuss triggers):
 * - Desktop fine pointer: pops up right beside the mouse pointer on release (or focus caret for keyboard).
 * - Mobile / coarse pointer: thumb-reachable bottom dock pill above the safe area with excerpt and dismiss.
 */
export function FloatingSelectionActionPopover<T>({
  containerRef,
  enabled = true,
  readSelection,
  quoteOf,
  action,
  popoverTestId,
  toolbarTestId,
  onActivate,
}: {
  readonly containerRef: RefObject<HTMLElement | null>;
  readonly enabled?: boolean;
  readonly readSelection: (input: {
    readonly container: HTMLElement;
    readonly selection: Selection;
    readonly range: Range;
    readonly quote: string;
    readonly rect: DOMRect | null;
  }) => T | null;
  readonly quoteOf: (value: T) => string;
  readonly action: {
    readonly label: string;
    readonly ariaLabel?: string;
    readonly title?: string;
    readonly dataAction?: string;
  };
  readonly popoverTestId?: string;
  readonly toolbarTestId?: string;
  readonly onActivate: (value: T) => void;
}) {
  const [floating, setFloating] = useState<FloatingSelectionState<T> | null>(null);
  const pressingPopoverRef = useRef(false);
  const releasePressTimerRef = useRef<number | null>(null);
  const lastPointerRef = useRef<{ readonly x: number; readonly y: number; readonly at: number } | null>(null);
  const readSelectionRef = useRef(readSelection);
  readSelectionRef.current = readSelection;

  const clearPressReleaseTimer = useCallback(() => {
    if (releasePressTimerRef.current !== null && typeof window !== "undefined") {
      window.clearTimeout(releasePressTimerRef.current);
      releasePressTimerRef.current = null;
    }
  }, []);

  const floatingRef = useRef<FloatingSelectionState<T> | null>(null);
  floatingRef.current = floating;
  const scheduleSyncRef = useRef<() => void>(() => {});

  useEffect(() => {
    if (!enabled) {
      pressingPopoverRef.current = false;
      lastPointerRef.current = null;
      clearPressReleaseTimer();
      setFloating(null);
      return;
    }
    let frameId = 0;
    const sync = () => {
      frameId = 0;
      const container = containerRef.current;
      let next: FloatingSelectionState<T> | null = null;
      if (container && typeof window !== "undefined") {
        const selection = window.getSelection();
        if (selection && !selection.isCollapsed && selection.rangeCount > 0) {
          const quote = selection.toString().replace(/\s+/gu, " ").trim();
          const range = selection.getRangeAt(0);
          const rect = measureSelectionRangeRect(range);
          const value = readSelectionRef.current({ container, selection, range, quote, rect });
          if (value !== null && rect) {
            const lastPointer = lastPointerRef.current;
            const freshPointer = lastPointer && Date.now() - lastPointer.at <= POINTER_FRESH_MS
              ? { x: lastPointer.x, y: lastPointer.y }
              : undefined;
            const focusRect = freshPointer ? undefined : (measureSelectionFocusRect(selection) ?? undefined);
            const vv = window.visualViewport;
            const placement = computeSelectionPopoverPlacement({
              rect: { left: rect.left, top: rect.top, bottom: rect.bottom, width: rect.width },
              viewportWidth: window.innerWidth,
              viewportHeight: window.innerHeight,
              coarsePointer: isCoarsePointerDevice(),
              ...(freshPointer ? { pointer: freshPointer } : {}),
              ...(focusRect ? { focusRect } : {}),
              ...(vv ? { visualViewportHeight: vv.height, visualViewportOffsetTop: vv.offsetTop } : {}),
            });
            next = { value, placement };
          }
        }
      }
      if (!next && pressingPopoverRef.current) return;
      setFloating(next);
    };
    const schedule = () => {
      if (!floatingRef.current && typeof window !== "undefined") {
        const sel = window.getSelection();
        if (!sel || sel.isCollapsed || sel.rangeCount === 0) return;
      }
      if (frameId) window.cancelAnimationFrame(frameId);
      frameId = window.requestAnimationFrame(sync);
    };
    scheduleSyncRef.current = schedule;
    const handleMouseUp = (event: MouseEvent) => {
      lastPointerRef.current = { x: event.clientX, y: event.clientY, at: Date.now() };
      schedule();
    };
    const handlePointerUp = (event: PointerEvent) => {
      if (event.pointerType !== "touch") {
        lastPointerRef.current = { x: event.clientX, y: event.clientY, at: Date.now() };
      }
      schedule();
    };
    const handleKeyUp = () => {
      lastPointerRef.current = null;
      schedule();
    };
    const releasePressLater = () => {
      if (!pressingPopoverRef.current) return;
      clearPressReleaseTimer();
      releasePressTimerRef.current = window.setTimeout(() => {
        releasePressTimerRef.current = null;
        pressingPopoverRef.current = false;
        schedule();
      }, POPOVER_PRESS_HOLD_MS);
    };

    document.addEventListener("selectionchange", schedule);
    document.addEventListener("mouseup", handleMouseUp);
    document.addEventListener("keyup", handleKeyUp);
    document.addEventListener("touchend", schedule);
    document.addEventListener("pointerup", handlePointerUp);
    window.addEventListener("pointerup", releasePressLater);
    window.addEventListener("pointercancel", releasePressLater);
    window.addEventListener("touchend", releasePressLater);
    return () => {
      scheduleSyncRef.current = () => {};
      if (frameId) window.cancelAnimationFrame(frameId);
      clearPressReleaseTimer();
      pressingPopoverRef.current = false;
      document.removeEventListener("selectionchange", schedule);
      document.removeEventListener("mouseup", handleMouseUp);
      document.removeEventListener("keyup", handleKeyUp);
      document.removeEventListener("touchend", schedule);
      document.removeEventListener("pointerup", handlePointerUp);
      window.removeEventListener("pointerup", releasePressLater);
      window.removeEventListener("pointercancel", releasePressLater);
      window.removeEventListener("touchend", releasePressLater);
    };
  }, [clearPressReleaseTimer, containerRef, enabled]);

  const hasFloating = floating !== null;
  useEffect(() => {
    if (!enabled || !hasFloating) return;
    return subscribeViewportLayoutEvents(() => scheduleSyncRef.current());
  }, [enabled, hasFloating]);

  if (!enabled || !floating || typeof document === "undefined") return null;

  const beginPopoverPress = () => {
    clearPressReleaseTimer();
    pressingPopoverRef.current = true;
  };

  const activate = () => {
    clearPressReleaseTimer();
    pressingPopoverRef.current = false;
    const { value } = floating;
    if (containerRef.current) clearSelectionWithin(containerRef.current);
    setFloating(null);
    onActivate(value);
  };

  const dismissSelection = () => {
    clearPressReleaseTimer();
    pressingPopoverRef.current = false;
    if (containerRef.current) clearSelectionWithin(containerRef.current);
    setFloating(null);
  };

  const handleGuardMouseDown = (event: ReactMouseEvent<HTMLButtonElement>) => {
    event.preventDefault();
    event.stopPropagation();
    beginPopoverPress();
  };

  const handleStartClick = (event: ReactMouseEvent<HTMLButtonElement>) => {
    event.preventDefault();
    event.stopPropagation();
    activate();
  };

  const primaryAction = {
    label: action.label,
    ariaLabel: action.ariaLabel ?? action.label,
    title: action.title ?? action.label,
    dataAction: action.dataAction,
    onMouseDown: handleGuardMouseDown,
    onClick: handleStartClick,
  };

  if (floating.placement.mode === "mobile-dock") {
    const bottomPx = floating.placement.bottomOffsetPx ?? 16;
    return createPortal(
      <div
        data-testid={popoverTestId}
        data-popover-mode="mobile-dock"
        onTouchStart={(event) => {
          event.stopPropagation();
          beginPopoverPress();
        }}
        onPointerDown={(event) => {
          event.stopPropagation();
          beginPopoverPress();
        }}
        style={{
          position: "fixed",
          left: "50%",
          bottom: `calc(env(safe-area-inset-bottom, 0px) + ${bottomPx}px)`,
          transform: "translateX(-50%)",
        }}
        className="xmatrix-app z-50 bg-transparent! p-0!"
      >
        <SelectionToolbarPopover
          testId={toolbarTestId}
          primaryAction={primaryAction}
          mobileQuote={quoteOf(floating.value)}
          onDismissMobile={dismissSelection}
          onGuardDismissMouseDown={handleGuardMouseDown}
        />
      </div>,
      document.body,
    );
  }

  return createPortal(
    <div
      data-testid={popoverTestId}
      data-popover-mode="floating"
      style={{
        position: "fixed",
        left: `${floating.placement.left ?? 0}px`,
        top: `${floating.placement.top ?? 0}px`,
        transform: floating.placement.placeBelow ? "translate(-50%, 0)" : "translate(-50%, -100%)",
      }}
      className="xmatrix-app z-40 flex items-center bg-transparent! p-0!"
    >
      <SelectionToolbarPopover testId={toolbarTestId} primaryAction={primaryAction} />
    </div>,
    document.body,
  );
}
