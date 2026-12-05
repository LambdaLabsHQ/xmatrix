"use client";

import { useCallback, useEffect, useRef, useState, type MouseEvent as ReactMouseEvent, type RefObject } from "react";
import { createPortal } from "react-dom";
import { MessageSquarePlus, X } from "lucide-react";
import { clearSelectionWithin } from "@/lib/clear-selection-within";
import { statusInkClass } from "@/components/ui/status-tone";
import {
  computeSelectionPopoverPlacement,
  type SelectionPopoverPlacement,
} from "./reduction-request";
import { MESSAGE_BODY_ATTRIBUTE } from "./selection-discussion";

export interface SelectedPassageAnchor {
  readonly targetMessageId: string;
  readonly quote: string;
}

interface FloatingSelectionState extends SelectedPassageAnchor {
  readonly placement: SelectionPopoverPlacement;
}

const MIN_SELECTION_CHARS = 2;
const MAX_SELECTION_CHARS = 400;
const POPOVER_PRESS_HOLD_MS = 350;

function isExcludedSelectionNode(node: Node | null): boolean {
  if (!node) return false;
  const el = node.nodeType === Node.ELEMENT_NODE ? (node as Element) : node.parentElement;
  if (!el) return false;
  return Boolean(el.closest("textarea, input, [data-reduction-request-card]"));
}

function messageBodyHost(node: Node | null): HTMLElement | null {
  if (!node || isExcludedSelectionNode(node)) return null;
  const el = node.nodeType === Node.ELEMENT_NODE ? (node as Element) : node.parentElement;
  if (!el) return null;
  return el.closest<HTMLElement>(`[${MESSAGE_BODY_ATTRIBUTE}]`);
}

/**
 * Resolves the single `[data-message-body]` host for a selection range.
 * Tolerates mobile selection handles snapping one boundary onto an ancestor
 * wrapper around the single block while still rejecting cross-block selections.
 */
function resolveSelectionBodyHost(range: Range, container: HTMLElement): HTMLElement | null {
  const startHost = messageBodyHost(range.startContainer);
  const endHost = messageBodyHost(range.endContainer);
  if (startHost && endHost) {
    return startHost === endHost && container.contains(startHost) ? startHost : null;
  }
  const single = startHost ?? endHost;
  if (!single || !container.contains(single)) return null;
  const other = startHost ? range.endContainer : range.startContainer;
  if (isExcludedSelectionNode(other)) return null;
  const otherEl = other.nodeType === Node.ELEMENT_NODE ? (other as Element) : other.parentElement;
  if (!otherEl || !otherEl.contains(single)) return null;
  return single;
}

function measureRangeRect(range: Range): DOMRect | null {
  const bounding = range.getBoundingClientRect();
  if (bounding.width > 0 || bounding.height > 0) return bounding;
  const rects = range.getClientRects();
  for (let i = 0; i < rects.length; i += 1) {
    const candidate = rects.item(i);
    if (candidate && (candidate.width > 0 || candidate.height > 0)) return candidate;
  }
  return null;
}

function isCoarsePointerDevice(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return false;
  return window.matchMedia("(pointer: coarse)").matches || window.matchMedia("(hover: none)").matches;
}

function readFloatingSelection(container: HTMLElement | null): FloatingSelectionState | null {
  if (!container || typeof window === "undefined") return null;
  const selection = window.getSelection();
  if (!selection || selection.isCollapsed || selection.rangeCount === 0) return null;
  const quote = selection.toString().replace(/\s+/gu, " ").trim();
  if (quote.length < MIN_SELECTION_CHARS || quote.length > MAX_SELECTION_CHARS) return null;

  const range = selection.getRangeAt(0);
  const host = resolveSelectionBodyHost(range, container);
  if (!host) return null;

  const targetMessageId = host.getAttribute(MESSAGE_BODY_ATTRIBUTE)?.trim();
  if (!targetMessageId) return null;

  const rect = measureRangeRect(range);
  if (!rect) return null;

  const vv = window.visualViewport;
  const placement = computeSelectionPopoverPlacement({
    rect: { left: rect.left, top: rect.top, bottom: rect.bottom, width: rect.width },
    viewportWidth: window.innerWidth,
    viewportHeight: window.innerHeight,
    coarsePointer: isCoarsePointerDevice(),
    ...(vv ? { visualViewportHeight: vv.height, visualViewportOffsetTop: vv.offsetTop } : {}),
  });
  return { targetMessageId, quote, placement };
}

/**
 * Selection-driven "批注" trigger for document blocks:
 * - Desktop fine pointer: compact floating pill directly above the selection.
 * - Mobile / coarse pointer: thumb-reachable bottom floating bar above the safe
 *   area (and visualViewport keyboard), avoiding iOS/Android's native Copy menu
 *   and guarding against touch-tap selection collapse before `onClick` fires.
 */
export function ReductionRequestSelectionPopover({
  containerRef,
  enabled,
  onStartAnnotation,
}: {
  readonly containerRef: RefObject<HTMLElement | null>;
  readonly enabled: boolean;
  readonly onStartAnnotation: (anchor: SelectedPassageAnchor) => void;
}) {
  const [floating, setFloating] = useState<FloatingSelectionState | null>(null);
  const pressingPopoverRef = useRef(false);
  const releasePressTimerRef = useRef<number | null>(null);

  const clearPressReleaseTimer = useCallback(() => {
    if (releasePressTimerRef.current !== null && typeof window !== "undefined") {
      window.clearTimeout(releasePressTimerRef.current);
      releasePressTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    if (!enabled) {
      pressingPopoverRef.current = false;
      clearPressReleaseTimer();
      setFloating(null);
      return;
    }
    let frameId = 0;
    const sync = () => {
      frameId = 0;
      const next = readFloatingSelection(containerRef.current);
      if (!next && pressingPopoverRef.current) return;
      setFloating(next);
    };
    const schedule = () => {
      if (frameId) window.cancelAnimationFrame(frameId);
      frameId = window.requestAnimationFrame(sync);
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
    const vv = window.visualViewport;

    document.addEventListener("selectionchange", schedule);
    document.addEventListener("mouseup", schedule);
    document.addEventListener("keyup", schedule);
    document.addEventListener("touchend", schedule);
    document.addEventListener("pointerup", schedule);
    window.addEventListener("pointerup", releasePressLater);
    window.addEventListener("pointercancel", releasePressLater);
    window.addEventListener("touchend", releasePressLater);
    window.addEventListener("scroll", schedule, true);
    window.addEventListener("resize", schedule);
    vv?.addEventListener("resize", schedule);
    vv?.addEventListener("scroll", schedule);
    return () => {
      if (frameId) window.cancelAnimationFrame(frameId);
      clearPressReleaseTimer();
      pressingPopoverRef.current = false;
      document.removeEventListener("selectionchange", schedule);
      document.removeEventListener("mouseup", schedule);
      document.removeEventListener("keyup", schedule);
      document.removeEventListener("touchend", schedule);
      document.removeEventListener("pointerup", schedule);
      window.removeEventListener("pointerup", releasePressLater);
      window.removeEventListener("pointercancel", releasePressLater);
      window.removeEventListener("touchend", releasePressLater);
      window.removeEventListener("scroll", schedule, true);
      window.removeEventListener("resize", schedule);
      vv?.removeEventListener("resize", schedule);
      vv?.removeEventListener("scroll", schedule);
    };
  }, [clearPressReleaseTimer, containerRef, enabled]);

  if (!enabled || !floating || typeof document === "undefined") return null;

  const beginPopoverPress = () => {
    clearPressReleaseTimer();
    pressingPopoverRef.current = true;
  };

  const activateAnnotation = () => {
    clearPressReleaseTimer();
    pressingPopoverRef.current = false;
    const anchor: SelectedPassageAnchor = {
      targetMessageId: floating.targetMessageId,
      quote: floating.quote,
    };
    if (containerRef.current) clearSelectionWithin(containerRef.current);
    setFloating(null);
    onStartAnnotation(anchor);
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
    activateAnnotation();
  };

  const isMobileDock = floating.placement.mode === "mobile-dock";
  const actionButton = (
    <button
      type="button"
      data-action="start-reduction-request"
      onMouseDown={handleGuardMouseDown}
      onClick={handleStartClick}
      className={
        isMobileDock
          ? "inline-flex min-h-8 shrink-0 cursor-pointer items-center gap-1.5 rounded-full bg-[var(--m-ink-attention,var(--accent))] px-3.5 py-1.5 text-xs font-medium text-white shadow-xs transition active:opacity-85"
          : "inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[color-mix(in_oklch,var(--m-ink-attention,var(--accent))_35%,transparent)] bg-card/95 px-2.5 py-1 text-xs font-medium text-foreground shadow-md backdrop-blur transition hover:bg-muted"
      }
    >
      <MessageSquarePlus
        aria-hidden="true"
        className={isMobileDock ? "size-3.5" : statusInkClass("attention", "size-3.5")}
      />
      <span>批注</span>
    </button>
  );

  if (isMobileDock) {
    const bottomPx = floating.placement.bottomOffsetPx ?? 16;
    return createPortal(
      <div
        data-testid="reduction-selection-popover"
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
        className="z-50 flex max-w-[calc(100vw-2rem)] items-center gap-2 rounded-full border border-[color-mix(in_oklch,var(--m-ink-attention,var(--accent))_40%,transparent)] bg-card/98 py-1.5 pr-1.5 pl-3 text-xs text-foreground shadow-lg backdrop-blur"
      >
        <span className="max-w-[11rem] truncate text-muted-foreground">“{floating.quote}”</span>
        {actionButton}
        <button
          type="button"
          aria-label="关闭批注提示"
          onMouseDown={handleGuardMouseDown}
          onClick={(event) => {
            event.preventDefault();
            event.stopPropagation();
            dismissSelection();
          }}
          className="inline-flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-full text-muted-foreground transition hover:bg-muted hover:text-foreground"
        >
          <X aria-hidden="true" className="size-3.5" />
        </button>
      </div>,
      document.body,
    );
  }

  return createPortal(
    <div
      data-testid="reduction-selection-popover"
      data-popover-mode="floating"
      style={{
        position: "fixed",
        left: `${floating.placement.left ?? 0}px`,
        top: `${floating.placement.top ?? 0}px`,
        transform: floating.placement.placeBelow ? "translate(-50%, 0)" : "translate(-50%, -100%)",
      }}
      className="z-40 flex items-center"
    >
      {actionButton}
    </div>,
    document.body,
  );
}
