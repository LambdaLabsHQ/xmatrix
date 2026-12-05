"use client";

import { useEffect, useState, type RefObject } from "react";
import { createPortal } from "react-dom";
import { MessageSquarePlus } from "lucide-react";
import { clearSelectionWithin } from "@/lib/clear-selection-within";
import { statusInkClass } from "@/components/ui/status-tone";
import { MESSAGE_BODY_ATTRIBUTE } from "./selection-discussion";

export interface SelectedPassageAnchor {
  readonly targetMessageId: string;
  readonly quote: string;
}

interface FloatingSelectionState extends SelectedPassageAnchor {
  readonly left: number;
  readonly top: number;
}

const MIN_SELECTION_CHARS = 2;
const MAX_SELECTION_CHARS = 400;

function messageBodyHost(node: Node | null): HTMLElement | null {
  if (!node) return null;
  const el = node.nodeType === Node.ELEMENT_NODE ? (node as Element) : node.parentElement;
  if (!el) return null;
  if (el.closest(".ProseMirror, textarea, input, [contenteditable='true'], [data-reduction-request-card]")) {
    return null;
  }
  return el.closest<HTMLElement>(`[${MESSAGE_BODY_ATTRIBUTE}]`);
}

function readFloatingSelection(container: HTMLElement | null): FloatingSelectionState | null {
  if (!container || typeof window === "undefined") return null;
  const selection = window.getSelection();
  if (!selection || selection.isCollapsed || selection.rangeCount === 0) return null;
  const quote = selection.toString().replace(/\s+/gu, " ").trim();
  if (quote.length < MIN_SELECTION_CHARS || quote.length > MAX_SELECTION_CHARS) return null;

  const anchorHost = messageBodyHost(selection.anchorNode);
  const focusHost = messageBodyHost(selection.focusNode);
  if (!anchorHost || anchorHost !== focusHost) return null;
  if (!container.contains(anchorHost)) return null;

  const targetMessageId = anchorHost.getAttribute(MESSAGE_BODY_ATTRIBUTE)?.trim();
  if (!targetMessageId) return null;

  const range = selection.getRangeAt(0);
  const rect = range.getBoundingClientRect();
  if (rect.width <= 0 && rect.height <= 0) return null;

  const margin = 12;
  const left = Math.max(margin, Math.min(window.innerWidth - 110, rect.left + rect.width / 2));
  const top = Math.max(52, rect.top - 8);
  return { targetMessageId, quote, left, top };
}

/**
 * Floating "批注" trigger shown directly above a non-empty text selection inside
 * a read-mode prose block in the document timeline. Zero persistent chrome when
 * nothing is selected.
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

  useEffect(() => {
    if (!enabled) {
      setFloating(null);
      return;
    }
    let frameId = 0;
    const sync = () => {
      frameId = 0;
      setFloating(readFloatingSelection(containerRef.current));
    };
    const schedule = () => {
      if (frameId) window.cancelAnimationFrame(frameId);
      frameId = window.requestAnimationFrame(sync);
    };
    const clear = () => {
      if (frameId) {
        window.cancelAnimationFrame(frameId);
        frameId = 0;
      }
      setFloating(null);
    };

    document.addEventListener("selectionchange", schedule);
    document.addEventListener("mouseup", schedule);
    document.addEventListener("keyup", schedule);
    window.addEventListener("scroll", schedule, true);
    window.addEventListener("resize", clear);
    return () => {
      if (frameId) window.cancelAnimationFrame(frameId);
      document.removeEventListener("selectionchange", schedule);
      document.removeEventListener("mouseup", schedule);
      document.removeEventListener("keyup", schedule);
      window.removeEventListener("scroll", schedule, true);
      window.removeEventListener("resize", clear);
    };
  }, [containerRef, enabled]);

  if (!enabled || !floating || typeof document === "undefined") return null;

  return createPortal(
    <div
      data-testid="reduction-selection-popover"
      style={{
        position: "fixed",
        left: `${floating.left}px`,
        top: `${floating.top}px`,
        transform: "translate(-50%, -100%)",
      }}
      className="z-40 flex items-center"
    >
      <button
        type="button"
        data-action="start-reduction-request"
        onMouseDown={(event) => {
          event.preventDefault();
          event.stopPropagation();
        }}
        onClick={() => {
          const anchor: SelectedPassageAnchor = {
            targetMessageId: floating.targetMessageId,
            quote: floating.quote,
          };
          if (containerRef.current) clearSelectionWithin(containerRef.current);
          setFloating(null);
          onStartAnnotation(anchor);
        }}
        className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[color-mix(in_oklch,var(--m-ink-attention,var(--accent))_35%,transparent)] bg-card/95 px-2.5 py-1 text-xs font-medium text-foreground shadow-md backdrop-blur transition hover:bg-muted"
      >
        <MessageSquarePlus aria-hidden="true" className={statusInkClass("attention", "size-3.5")} />
        <span>批注</span>
      </button>
    </div>,
    document.body,
  );
}
