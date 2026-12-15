import { useLayoutEffect, useSyncExternalStore, type RefObject } from "react";
import { Check } from "lucide-react";
import { createPortal } from "react-dom";
import type { EditorView } from "prosemirror-view";
import { TOUCH_CONTROLS_QUERY } from "@/components/document/document-native-input";
import { cn } from "@/lib/utils";
import type { PendingCommandActionCopy } from "./live-block-command-state";

function subscribeTouch(onChange: () => void) {
  const query = window.matchMedia(TOUCH_CONTROLS_QUERY);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

const noSubscription = () => () => {};
const desktop = () => false;
const touch = () => window.matchMedia(TOUCH_CONTROLS_QUERY).matches;

export function useTouchCommands(pending: boolean) {
  return useSyncExternalStore(pending ? subscribeTouch : noSubscription, pending ? touch : desktop, desktop);
}

/** Share the Flow's space with the scrollport. Never insert a row between messages. */
export function TouchCommandBar({
  view, barRef, copy, composing, onConfirm, onCancel,
}: {
  view: EditorView;
  barRef: RefObject<HTMLDivElement | null>;
  copy: PendingCommandActionCopy;
  composing: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const surface = view.dom.closest<HTMLElement>(".app-message-surface");
  useLayoutEffect(() => {
    const bar = barRef.current;
    if (!bar || !surface) return;
    const viewport = window.visualViewport;
    const position = () => {
      // Some browsers resize only the visual viewport when the keyboard opens.
      const bottom = viewport ? viewport.offsetTop + viewport.height : window.innerHeight;
      const inset = Math.max(0, surface.getBoundingClientRect().bottom - bottom);
      bar.style.marginBottom = inset + "px";
      bar.style.paddingBottom = inset ? "0.5rem" : "max(0.5rem, var(--app-safe-area-bottom, 0px))";
      const scroller = view.dom.closest<HTMLElement>(".app-message-timeline");
      if (!scroller || view.isDestroyed || !view.hasFocus()) return;
      const caret = view.coordsAtPos(view.state.selection.head);
      const obscured = caret.bottom + 8 - scroller.getBoundingClientRect().bottom;
      if (obscured > 0) scroller.scrollTop += obscured;
    };
    position();
    viewport?.addEventListener("resize", position);
    viewport?.addEventListener("scroll", position);
    window.addEventListener("resize", position);
    return () => {
      viewport?.removeEventListener("resize", position);
      viewport?.removeEventListener("scroll", position);
      window.removeEventListener("resize", position);
    };
  }, [barRef, surface, view]);

  const controls = (
    <div
      ref={barRef}
      data-testid="live-block-command-bar"
      className="relative z-30 flex shrink-0 select-none justify-center gap-2 border-t border-border/60 bg-background px-3 py-2"
      // Cancelling an enabled touch pointerdown suppresses WebKit's click.
      // Keep editor focus on mousedown, before it can move to the button.
      onPointerDown={composing ? (event) => event.preventDefault() : undefined}
      onMouseDown={(event) => event.preventDefault()}
      onClick={(event) => event.stopPropagation()}
    >
      <button
        type="button"
        data-testid="live-block-command-cancel"
        disabled={composing}
        onClick={onCancel}
        className="inline-flex min-h-12 flex-1 touch-manipulation items-center justify-center rounded-xl bg-foreground/[0.06] text-[15px] font-medium text-foreground active:bg-foreground/10 disabled:opacity-50"
      >
        {copy.cancelLabel}
      </button>
      <button
        type="button"
        data-testid="live-block-command-confirm"
        disabled={composing}
        onClick={onConfirm}
        className={cn(
          "inline-flex min-h-12 flex-[2] touch-manipulation items-center justify-center rounded-xl text-[16px] font-semibold active:opacity-80 disabled:opacity-50",
          copy.tone === "destructive" ? "bg-destructive text-white" : "gap-2 bg-[var(--primary)] text-primary-foreground",
        )}
      >
        {copy.tone === "primary" && <Check className="size-5" aria-hidden="true" />}
        {copy.touchConfirmLabel}
      </button>
    </div>
  );
  return surface ? createPortal(controls, surface) : controls;
}
