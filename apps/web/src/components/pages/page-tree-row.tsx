"use client";

import { useCallback, useEffect, useRef, type CSSProperties, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import { ChevronDown, ChevronRight } from "lucide-react";

/**
 * One tree row's frame: the padding, selected material and expand control.
 * The caller supplies the row's own label control as children. The row is a list row, two lines
 * as tall as a conversation or an agent, on a phone as beside a page.
 */
/** How long a finger rests on a row before its actions open, and how far it may drift: a conversation row's values. */
const LONG_PRESS_MS = 420;
const LONG_PRESS_DRIFT_PX = 10;

/**
 * A touch that rests on a row opens its actions, as on a conversation row; a
 * mouse has hover and the row's own controls instead. The tap that ends a long
 * press does not also open the page.
 */
function useLongPress(onLongPress: (() => void) | undefined) {
  const timer = useRef<number | null>(null);
  const origin = useRef<{ x: number; y: number } | null>(null);
  const fired = useRef(false);
  const clear = useCallback(() => {
    if (timer.current !== null) window.clearTimeout(timer.current);
    timer.current = null;
    origin.current = null;
  }, []);
  useEffect(() => clear, [clear]);
  if (!onLongPress) return {};
  return {
    onPointerDown: (event: ReactPointerEvent<HTMLElement>) => {
      if (event.pointerType === "mouse" || !event.isPrimary) return;
      clear();
      fired.current = false;
      origin.current = { x: event.clientX, y: event.clientY };
      timer.current = window.setTimeout(() => {
        fired.current = true;
        clear();
        onLongPress();
      }, LONG_PRESS_MS);
    },
    onPointerMove: (event: ReactPointerEvent<HTMLElement>) => {
      const from = origin.current;
      if (from && (Math.abs(event.clientX - from.x) > LONG_PRESS_DRIFT_PX
        || Math.abs(event.clientY - from.y) > LONG_PRESS_DRIFT_PX)) clear();
    },
    onPointerUp: clear,
    onPointerCancel: clear,
    onClickCapture: (event: { preventDefault: () => void; stopPropagation: () => void }) => {
      if (!fired.current) return;
      fired.current = false;
      event.preventDefault();
      event.stopPropagation();
    },
    onContextMenu: (event: { preventDefault: () => void }) => event.preventDefault(),
  };
}

export function PageTreeRow({ depth, selected, open, onToggle, expandHidden, onLongPress, pageId, drop, dragging, compact = false, flat = false, linkedPeer = false, children }: {
  depth: number; selected: boolean; open: boolean; onToggle: () => void;
  expandHidden?: boolean;
  /** Opens the row's actions; only a touch long-presses. */
  onLongPress?: () => void;
  pageId?: string;
  drop?: "above" | "below" | null;
  dragging?: boolean;
  /** Compact inscription used inside the unified desktop Flow + Memory sidebar. */
  compact?: boolean;
  /** Flat Recent view: omits the tree expand chevron and indents flush to the list start. */
  flat?: boolean;
  /** True when the currently open Flow links to this Memory page (ink cue only, no competing row fill). */
  linkedPeer?: boolean;
  children: ReactNode;
}) {
  const press = useLongPress(onLongPress);
  const frameClass = compact
    ? flat
      ? " [contain-intrinsic-size:auto_54px] app-unified-memory-row [--app-row-min-h:54px] [--app-row-py:7.5px] [--page-row-align:flex-start] [--page-row-ctrl-margin:0px] [--page-row-ctrl-pad:0px] [--page-row-create-mt:2px] [--app-row-title-size:13.4px] [--app-row-title-weight:560] [--app-row-title-lh:19.5px] [--app-row-title-box-h:20px] [--app-row-meta-size:12px] [--app-row-meta-lh:16.5px] gap-1.5"
      : " [contain-intrinsic-size:auto_34px] app-unified-memory-row [--app-row-min-h:34px] [--app-row-py:0px] [--page-row-align:center] [--page-row-ctrl-margin:0px] [--page-row-ctrl-pad:0px] [--page-row-chev-ml:0px] [--page-row-create-mt:0px] gap-[5.5px]"
    : " [contain-intrinsic-size:auto_56px]";
  const rowStyle: CSSProperties & {
    "--page-depth": number;
    "--page-row-start"?: string;
    "--page-depth-step"?: string;
  } = compact
    ? {
      "--page-depth": flat ? 0 : depth,
      "--page-row-start": flat ? "38px" : "18px",
      "--page-depth-step": flat ? "0px" : "16px",
    }
    : { "--page-depth": flat ? 0 : depth };
  return (
    <div className={`app-page-row app-list-row group flex min-h-8 items-center gap-1 [contain:layout_style] [content-visibility:auto]${frameClass}${!flat && depth === 0 ? " app-page-row-root" : ""}${selected
      ? " app-page-row-selected font-semibold" : ""}`}
      style={rowStyle} {...press}
      data-page-id={pageId} data-page-drop={drop || undefined} data-page-dragging={dragging ? "" : undefined}
      data-linked-peer={linkedPeer ? "true" : undefined}>
      {flat ? (
        /* Sentinel keeps the row's label button from matching `.app-page-row > button:first-child` chevron offsets. */
        <span aria-hidden="true" className="hidden" />
      ) : (
        <button type="button" aria-label={open ? "Collapse" : "Expand"}
          className={`app-page-row-chevron flex shrink-0 items-center justify-center rounded text-muted-foreground transition-colors hover:bg-foreground/[0.07] hover:text-foreground ${compact ? "w-[14.5px] h-[18px]" : "size-5"} ${expandHidden ? "invisible" : ""}`}
          onClick={onToggle}>
          {open ? <ChevronDown className={compact ? "size-3.5" : "size-4"} /> : <ChevronRight className={compact ? "size-3.5" : "size-4"} />}
        </button>
      )}
      {children}
    </div>
  );
}
