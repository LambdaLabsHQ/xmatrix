"use client";

import { useCallback, useEffect, useRef, useState, type MouseEvent as ReactMouseEvent, type RefObject } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { actionClass } from "@/components/ui/action-tone";
import { clearSelectionWithin } from "@/lib/clear-selection-within";
import {
  computeSelectionPopoverPlacement,
  type SelectionPopoverPlacement,
} from "./reduction-request";
import { MESSAGE_BODY_ATTRIBUTE } from "./selection-discussion";

export interface SelectedPassageAnchor {
  readonly targetMessageId: string;
  readonly quote: string;
  readonly passageStart: number;
  readonly passageEnd: number;
  readonly textBeforeSelection: string;
}

interface FloatingSelectionState {
  readonly anchor: SelectedPassageAnchor;
  readonly placement: SelectionPopoverPlacement;
}

const MIN_SELECTION_CHARS = 2;
const MAX_SELECTION_CHARS = 400;
const POPOVER_PRESS_HOLD_MS = 350;
const POINTER_FRESH_MS = 600;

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

export function CommentBubbleIcon({ className = "size-3.5" }: { readonly className?: string }) {
  return (
    <svg className={`flex-none fill-current ${className}`} viewBox="0 0 34 30" aria-hidden="true">
      <path d="M6 2h22a4 4 0 0 1 4 4v13a4 4 0 0 1-4 4H14l-6 5v-5H6a4 4 0 0 1-4-4V6a4 4 0 0 1 4-4z" />
    </svg>
  );
}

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
    const rect = measureRangeRect(caret);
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

function readFloatingSelection(
  container: HTMLElement | null,
  lastPointer: { readonly x: number; readonly y: number; readonly at: number } | null,
): FloatingSelectionState | null {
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
  const passageOf = (node: Node) =>
    (node instanceof Element ? node : node.parentElement)?.closest<HTMLElement>("[data-comment-passage]");
  const startPassage = passageOf(range.startContainer);
  const endPassage = passageOf(range.endContainer);
  if (!startPassage || !endPassage || !host.contains(startPassage) || !host.contains(endPassage)) return null;
  const passageStart = Number(startPassage.dataset.commentPassage?.split(":")[0]);
  const passageEnd = Number(endPassage.dataset.commentPassage?.split(":")[1]);
  if (!Number.isSafeInteger(passageStart) || !Number.isSafeInteger(passageEnd)) return null;
  const prefix = document.createRange();
  prefix.selectNodeContents(startPassage);
  prefix.setEnd(range.startContainer, range.startOffset);
  const fragment = prefix.cloneContents();
  for (const embedded of fragment.querySelectorAll("[data-inline-comment-slot], [data-page-cursor]")) embedded.remove();
  return { anchor: { targetMessageId, quote, passageStart, passageEnd, textBeforeSelection: fragment.textContent ?? "" }, placement };
}

/**
 * Selection-driven solid monochrome comment icon trigger:
 * - Desktop fine pointer: pops up right beside the mouse pointer on release
 *   (or at the selection focus caret for keyboard selection).
 * - Mobile / coarse pointer: thumb-reachable bottom pill above the safe area
 *   (avoiding OS native Copy menu occlusion and tap-clears-selection races).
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
  const lastPointerRef = useRef<{ readonly x: number; readonly y: number; readonly at: number } | null>(null);

  const clearPressReleaseTimer = useCallback(() => {
    if (releasePressTimerRef.current !== null && typeof window !== "undefined") {
      window.clearTimeout(releasePressTimerRef.current);
      releasePressTimerRef.current = null;
    }
  }, []);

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
      const next = readFloatingSelection(containerRef.current, lastPointerRef.current);
      if (!next && pressingPopoverRef.current) return;
      setFloating(next);
    };
    const schedule = () => {
      if (frameId) window.cancelAnimationFrame(frameId);
      frameId = window.requestAnimationFrame(sync);
    };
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
    const unsubViewport = subscribeViewportLayoutEvents(schedule);
    return () => {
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
      unsubViewport();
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
    const { anchor } = floating;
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
      aria-label="评论"
      title="评论"
      onMouseDown={handleGuardMouseDown}
      onClick={handleStartClick}
      className={
        isMobileDock
          ? "inline-flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-full bg-foreground text-background transition active:opacity-85"
          : "inline-flex size-8 cursor-pointer items-center justify-center rounded-full bg-card text-foreground shadow-[0_1px_4px_oklch(0.25_0.01_60/0.16),0_1px_2px_oklch(0.25_0.01_60/0.08)] ring-1 ring-border/70 transition hover:bg-muted"
      }
    >
      <CommentBubbleIcon className="size-3.5" />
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
        className="z-50 flex max-w-[calc(100vw-2rem)] items-center gap-2 rounded-full bg-card py-1.5 pr-1.5 pl-3 text-xs text-foreground shadow-[0_2px_12px_oklch(0.25_0.01_60/0.2)] ring-1 ring-border/70"
      >
        <span className="max-w-[11rem] truncate text-muted-foreground">“{floating.anchor.quote}”</span>
        {actionButton}
        <button
          type="button"
          aria-label="关闭评论提示"
          onMouseDown={handleGuardMouseDown}
          onClick={(event) => {
            event.preventDefault();
            event.stopPropagation();
            dismissSelection();
          }}
          className={actionClass({ variant: "quiet", size: "icon" }, "cursor-pointer rounded-full")}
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
