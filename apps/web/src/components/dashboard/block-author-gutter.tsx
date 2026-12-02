"use client";

import { memo, useCallback, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { cn } from "@/lib/utils";
import { formatMessageDateTime } from "./channel-history";
import { Face } from "./face";
import {
  formatGutterTime,
  sliceGutterAuthors,
  type BlockAuthorEntry,
} from "./block-author-gutter-model";

const POPOVER_MAX_WIDTH = 216;
const VIEWPORT_MARGIN = 8;

interface PopoverAnchor {
  readonly left: number;
  readonly top: number;
  readonly above: boolean;
}

function computePopoverAnchor(rect: DOMRect): PopoverAnchor {
  const viewportWidth = typeof window !== "undefined" ? window.innerWidth : 1280;
  const viewportHeight = typeof window !== "undefined" ? window.innerHeight : 860;
  // Right-align the provenance card to the gutter cluster's right edge so it stays
  // strictly inside the left margin and never covers the prose column.
  const desiredLeft = rect.right - POPOVER_MAX_WIDTH;
  const left = Math.max(VIEWPORT_MARGIN, Math.min(desiredLeft, viewportWidth - POPOVER_MAX_WIDTH - VIEWPORT_MARGIN));
  const above = rect.bottom + 84 > viewportHeight && rect.top > 96;
  return {
    left,
    top: above ? rect.top - 6 : rect.bottom + 6,
    above,
  };
}

export interface BlockAuthorGutterProps {
  /** Ordered unique authors of this block (1 for single author, 2+ for co-authored / crystallized blocks). */
  readonly authors: readonly BlockAuthorEntry[];
  /**
   * True when the host surface explicitly reveals this gutter (e.g. PageEditor hovering this block).
   * At rest all gutters stay pure blank paper (`opacity-0`) and reveal on row/block hover or focus.
   */
  readonly revealed?: boolean;
  /** Primary ISO timestamp for the block (used for compact left-gutter clock + full zoned popover time). */
  readonly timestamp?: string | null;
  /** Optional pre-formatted compact time label (e.g. relative age on Pages). Falls back to `formatGutterTime`. */
  readonly compactTimeLabel?: string | null;
  /** Optional extra provenance detail shown in the hover card (e.g. "Edited · 2:58 PM" or revision summary). */
  readonly meta?: string | null;
  /** Whether to show the inline compact timestamp beside/below the avatar(s). */
  readonly showTime?: boolean;
  /**
   * Controls how time and avatars arrange inside the left margin:
   * - `"responsive"` (Channels): stacked on 850–959px panels (1280px laptops) and inline single-row on >=960px panels (1440px+).
   * - `"inline"` / `"stacked"` (Pages): chosen from measured available left margin pixels.
   */
  readonly layout?: "responsive" | "inline" | "stacked";
  /** Positioning classes supplied by the host surface (Channel row vs Page editor overlay). */
  readonly className?: string;
  /** Inline style override (e.g. `top` pixel coordinate inside PageEditor's overlay frame). */
  readonly style?: React.CSSProperties;
}

/**
 * Unified left-margin author & time attribution shared by Channels and Pages:
 * - Zero vertical lines or chat headers — quiet blank paper on same-author continuations.
 * - Overlapping 20px circular avatars + compact tabular timestamp right-aligned in the left margin.
 * - Hovering or focusing the gutter cluster opens a portaled provenance card strictly inside the
 *   left margin so no prose character is ever obscured.
 */
export const BlockAuthorGutter = memo(function BlockAuthorGutter({
  authors,
  revealed = false,
  timestamp,
  compactTimeLabel,
  meta,
  showTime = true,
  layout = "responsive",
  className,
  style,
}: BlockAuthorGutterProps) {
  const triggerRef = useRef<HTMLDivElement | null>(null);
  const [popoverAnchor, setPopoverAnchor] = useState<PopoverAnchor | null>(null);

  const { visible: shownAuthors, overflowCount } = sliceGutterAuthors(authors);
  const timeText = compactTimeLabel !== undefined ? compactTimeLabel : formatGutterTime(timestamp);
  const fullTimeText = timestamp ? formatMessageDateTime(timestamp) : null;
  const allNames = authors.map((author) => author.name).join(" · ");

  const openPopover = useCallback(() => {
    const el = triggerRef.current;
    if (!el) return;
    setPopoverAnchor(computePopoverAnchor(el.getBoundingClientRect()));
  }, []);

  const closePopover = useCallback(() => {
    setPopoverAnchor(null);
  }, []);

  if (shownAuthors.length === 0) return null;

  const layoutClass =
    layout === "inline"
      ? "w-[100px] flex-row items-center justify-start gap-1.5"
      : layout === "stacked"
        ? "w-[34px] flex-col-reverse items-start justify-start gap-0.5"
        : "w-[32px] flex-col-reverse items-start justify-start gap-0.5 @[850px]/doc-surface:w-[48px] @[1020px]/doc-surface:w-[100px] @[1020px]/doc-surface:flex-row @[1020px]/doc-surface:items-center @[1020px]/doc-surface:justify-start @[1020px]/doc-surface:gap-1.5";

  return (
    <div
      ref={triggerRef}
      data-testid="block-author-gutter"
      data-gutter-revealed={revealed ? "true" : "hover"}
      data-gutter-authors={String(authors.length)}
      style={style}
      onMouseEnter={openPopover}
      onMouseLeave={closePopover}
      onFocus={openPopover}
      onBlur={closePopover}
      tabIndex={0}
      role="group"
      aria-label={fullTimeText ? `${allNames}, ${fullTimeText}` : allNames}
      className={cn(
        "app-block-author-gutter select-none outline-none transition-opacity duration-150 focus-visible:ring-1 focus-visible:ring-ring rounded-md",
        layoutClass,
        revealed
          ? "pointer-events-auto opacity-100"
          : "pointer-events-none opacity-0 group-hover/row:pointer-events-auto group-hover/row:opacity-100 hover:pointer-events-auto hover:opacity-100 focus-visible:pointer-events-auto focus-visible:opacity-100",
        className,
      )}
    >
      {showTime && timeText && (
        <time
          dateTime={timestamp ?? undefined}
          title={fullTimeText ?? undefined}
          data-testid="block-author-time"
          className={cn(
            "app-block-author-time shrink-0 whitespace-nowrap leading-none tabular-nums text-muted-foreground/75",
            layout === "stacked"
              ? "text-[9px] text-left"
              : layout === "inline"
                ? "w-[46px] text-right text-[10.5px]"
                : "text-[9px] text-left @[850px]/doc-surface:text-[9.5px] @[1020px]/doc-surface:w-[46px] @[1020px]/doc-surface:text-right @[1020px]/doc-surface:text-[10.5px]",
          )}
        >
          {timeText}
        </time>
      )}
      <span className="inline-flex shrink-0 items-center justify-start -space-x-1.5">
        {shownAuthors.map((author) => (
          <Face
            key={author.key}
            of={author.face}
            size="xs"
            shape="circle"
            glass={false}
            title={author.name}
            className="rounded-full ring-[1.75px] ring-[var(--m-island-bg,var(--card))]"
          />
        ))}
        {overflowCount > 0 && (
          <span
            data-testid="block-author-overflow"
            className="inline-flex size-5 shrink-0 items-center justify-center rounded-full bg-muted text-[9.5px] font-bold leading-none text-muted-foreground ring-[1.75px] ring-[var(--m-island-bg,var(--card))]"
          >
            +{overflowCount}
          </span>
        )}
      </span>
      {popoverAnchor && typeof document !== "undefined" && createPortal(
        <div
          role="tooltip"
          data-testid="block-author-popover"
          style={{
            left: popoverAnchor.left,
            top: popoverAnchor.top,
            maxWidth: POPOVER_MAX_WIDTH,
          }}
          className={cn(
            "pointer-events-none fixed z-[var(--z-popover,60)] rounded-[10px] border border-border/70 bg-popover/98 px-2.5 py-1.5 text-[11px] leading-[1.35] text-popover-foreground shadow-md",
            popoverAnchor.above && "-translate-y-full",
          )}
        >
          <div className="font-semibold text-foreground break-words">{allNames}</div>
          {(fullTimeText || meta) && (
            <div className="mt-0.5 text-muted-foreground tabular-nums">
              {fullTimeText}
              {fullTimeText && meta ? " · " : ""}
              {meta}
            </div>
          )}
        </div>,
        document.body,
      )}
    </div>
  );
});
