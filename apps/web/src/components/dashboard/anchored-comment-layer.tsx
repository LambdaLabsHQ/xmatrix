"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { createPortal } from "react-dom";
import { commentPopoverAnchorLayout, type CommentPopoverAnchorLayoutResult } from "@xmatrix/core-mbt";
import { PaperPopover } from "@/components/ui/material-surfaces";

const DEFAULT_CARD_WIDTH = 352;
const DEFAULT_CARD_HEIGHT = 180;
const ANCHOR_GAP_PX = 6;

function escapeAttrValue(value: string): string {
  return typeof CSS !== "undefined" && typeof CSS.escape === "function"
    ? CSS.escape(value)
    : value.replace(/["\\]/gu, "\\$&");
}

function measureAnchorRect(
  host: HTMLElement,
  commentId: string,
): { readonly left: number; readonly top: number; readonly bottom: number } | null {
  const escaped = escapeAttrValue(commentId);
  const spans = Array.from(host.querySelectorAll<HTMLElement>(`[data-comment-id="${escaped}"]`));
  let firstRect: DOMRect | null = null;
  let lastRect: DOMRect | null = null;
  for (const span of spans) {
    const rects = span.getClientRects();
    for (let i = 0; i < rects.length; i += 1) {
      const rect = rects.item(i);
      if (!rect || (rect.width === 0 && rect.height === 0)) continue;
      if (!firstRect) firstRect = rect;
      lastRect = rect;
    }
  }
  if (firstRect && lastRect) {
    return { left: firstRect.left, top: firstRect.top, bottom: lastRect.bottom };
  }
  const pin = host.querySelector<HTMLElement>(`[data-comment-pin-id="${escaped}"]`);
  if (pin) {
    const rect = pin.getBoundingClientRect();
    if (rect.width > 0 || rect.height > 0) {
      return { left: rect.left, top: rect.top, bottom: rect.bottom };
    }
  }
  const hostRect = host.getBoundingClientRect();
  if (hostRect.width === 0 && hostRect.height === 0) return null;
  return { left: hostRect.left, top: hostRect.top, bottom: Math.min(hostRect.bottom, hostRect.top + 28) };
}

/**
 * Renders the unified comment composer or thread `PaperPopover` locked to the
 * exact viewport coordinates of the highlighted words (`[data-comment-id]`) via
 * Z3-proved `commentPopoverAnchorLayout`:
 * - Active composer (`__draft__`): always directly underneath the selected words
 *   (or flipped cleanly above when near the bottom of the viewport).
 * - Open comment thread: docks in the right margin level with the exact selected
 *   line on wide viewports when room fits, otherwise directly under the selection.
 * Portaled into `document.body` so Virtuoso sibling rows and container overflow
 * can never clip or cover the card.
 */
export function AnchoredCommentLayer({
  hostRef,
  activeCommentId,
  dismissOnOutsideClick = true,
  onClose,
  children,
}: {
  readonly hostRef: RefObject<HTMLElement | null>;
  readonly activeCommentId: string | null;
  readonly dismissOnOutsideClick?: boolean;
  readonly onClose?: () => void;
  readonly children: ReactNode;
}) {
  const popoverRef = useRef<HTMLDivElement | null>(null);
  const [layout, setLayout] = useState<CommentPopoverAnchorLayoutResult | null>(null);

  const measure = useCallback(() => {
    if (!activeCommentId || !hostRef.current || typeof window === "undefined") {
      setLayout(null);
      return;
    }
    const anchor = measureAnchorRect(hostRef.current, activeCommentId);
    if (!anchor) {
      setLayout(null);
      return;
    }
    const hostRect = hostRef.current.getBoundingClientRect();
    const cardRect = popoverRef.current?.getBoundingClientRect();
    const cardWidth = cardRect && cardRect.width > 120 ? cardRect.width : DEFAULT_CARD_WIDTH;
    const cardHeight = cardRect && cardRect.height > 40 ? cardRect.height : DEFAULT_CARD_HEIGHT;
    const vv = window.visualViewport;
    const next = commentPopoverAnchorLayout({
      anchorLeft: anchor.left,
      anchorTop: anchor.top,
      anchorBottom: anchor.bottom,
      hostRight: hostRect.right,
      viewportWidth: vv ? vv.width : window.innerWidth,
      viewportHeight: vv ? vv.height : window.innerHeight,
      cardWidth,
      cardHeight,
      gapPx: ANCHOR_GAP_PX,
      preferRightMargin: activeCommentId !== "__draft__",
    });
    setLayout((prev) =>
      prev && prev.mode === next.mode && prev.leftPx === next.leftPx && prev.topPx === next.topPx
        ? prev
        : next,
    );
  }, [activeCommentId, hostRef]);

  useLayoutEffect(() => {
    if (!activeCommentId) {
      setLayout(null);
      return;
    }
    measure();
    const frame = window.requestAnimationFrame(measure);
    return () => window.cancelAnimationFrame(frame);
  }, [activeCommentId, measure, children]);

  useEffect(() => {
    if (!activeCommentId || typeof window === "undefined") return;
    const vv = window.visualViewport;
    window.addEventListener("scroll", measure, true);
    window.addEventListener("resize", measure);
    vv?.addEventListener("scroll", measure);
    vv?.addEventListener("resize", measure);
    const observer = typeof ResizeObserver !== "undefined" ? new ResizeObserver(measure) : null;
    if (popoverRef.current) observer?.observe(popoverRef.current);
    if (hostRef.current) observer?.observe(hostRef.current);
    return () => {
      window.removeEventListener("scroll", measure, true);
      window.removeEventListener("resize", measure);
      vv?.removeEventListener("scroll", measure);
      vv?.removeEventListener("resize", measure);
      observer?.disconnect();
    };
  }, [activeCommentId, hostRef, measure]);

  useEffect(() => {
    if (!activeCommentId || !dismissOnOutsideClick || !onClose || typeof document === "undefined") return;
    const handleOutside = (event: PointerEvent) => {
      const el = event.target instanceof Element ? event.target : null;
      if (!el || popoverRef.current?.contains(el) || el.closest("[data-reduction-anchor], [data-comment-pin-id]")) return;
      onClose();
    };
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      onClose();
    };
    document.addEventListener("pointerdown", handleOutside, true);
    document.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("pointerdown", handleOutside, true);
      document.removeEventListener("keydown", handleEscape);
    };
  }, [activeCommentId, dismissOnOutsideClick, onClose]);

  if (!activeCommentId || !children || !layout || typeof document === "undefined") return null;

  return createPortal(
    <div
      ref={popoverRef}
      data-anchored-comment-layer="true"
      data-anchored-comment-mode={layout.mode}
      data-anchored-comment-id={activeCommentId}
      style={{
        position: "fixed",
        left: layout.leftPx,
        top: layout.topPx,
        transform: layout.mode === "above_selection" ? "translateY(-100%)" : undefined,
      }}
      className="z-40 w-[min(22rem,calc(100vw-1rem))]"
      onClick={(event) => event.stopPropagation()}
    >
      <PaperPopover className="max-h-[min(26rem,70vh)] overflow-y-auto p-3">
        {children}
      </PaperPopover>
    </div>,
    document.body,
  );
}
