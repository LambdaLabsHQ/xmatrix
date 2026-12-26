"use client";

import { memo, useCallback, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ChevronRight } from "lucide-react";
import { PaperPopover } from "@/components/ui/material-surfaces";
import { useReaderLocale } from "@/lib/onboarding-locale";
import { cn } from "@/lib/utils";
import { formatMessageDateTime } from "./channel-history";
import { Face } from "./face";
import {
  formatGutterTime,
  sliceGutterAuthors,
  type BlockAuthorEntry,
} from "./block-author-gutter-model";
import type { ProofTermSummary } from "./proof-term-model";

const POPOVER_MAX_WIDTH = 216;
const VIEWPORT_MARGIN = 8;

function ParagraphAuthorHeading({ count }: { readonly count: number }) {
  const locale = useReaderLocale();
  return <div className="text-muted-foreground">{locale === "zh" ? "段落作者" : count > 1 ? "Paragraph authors" : "Paragraph author"}</div>;
}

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

/**
 * Canonical horizontal placement for `BlockAuthorGutter` inside a Flow content
 * wrapper whose left edge aligns with the prose column (`left: 0` = prose left).
 * - Hidden on phones (`< md`) and ultra-narrow panes (`< 540px`).
 * - Below `1000px` container width: centered inside the `--app-doc-inset` left
 *   margin slot with symmetric 4px clearance from both the panel edge and prose,
 *   keeping the circular avatar and stacked timestamp horizontally centered.
 * - At `>= 1000px` container width: single-row inline cluster positioned 16px
 *   left of the prose edge with generous breathing room to the panel boundary.
 */
export const BLOCK_AUTHOR_GUTTER_FLOW_POSITION_CLASS_NAME =
  "hidden md:@[540px]/doc-surface:inline-flex absolute right-[calc(100%+0.25rem)] w-[calc(var(--app-doc-inset,3rem)-0.5rem)] @[1000px]/doc-surface:right-[calc(100%+1rem)] @[1000px]/doc-surface:w-auto";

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
   * - `"responsive"` (Channels): centered stacked cluster below 1000px container width and right-aligned inline single-row at >=1000px.
   * - `"inline"` / `"stacked"` (Pages): chosen from measured available left margin pixels.
   */
  readonly layout?: "responsive" | "inline" | "stacked";
  /** Positioning classes supplied by the host surface (Channel row vs Page editor overlay). */
  readonly className?: string;
  /** Inline style override (e.g. `top` pixel coordinate inside PageEditor's overlay frame). */
  readonly style?: React.CSSProperties;
  /** Optional block-level Proof Term provenance summary (zero extra row in prose flow). */
  readonly proofSummary?: ProofTermSummary;
  /** Whether the block's Proof Term panel is currently expanded. */
  readonly proofOpen?: boolean;
  /** Toggle handler for expanding/collapsing the block's Proof Term panel. */
  readonly onToggleProof?: () => void;
  /** Transfers keyboard focus to the newly hydrated gutter trigger and reveals its provenance card. */
  readonly autoFocus?: boolean;
}

/**
 * Unified left-margin author & time attribution shared by Channels and Pages:
 * - Zero vertical lines or chat headers — quiet blank paper at rest.
 * - Flat paper 20px circular avatar(s) (no liquid-glass shadow or off-tone ring)
 *   + crisp tabular timestamp: symmetrically centered in stacked mode and cleanly
 *   right-aligned 16px left of prose in inline mode.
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
  proofSummary,
  proofOpen = false,
  onToggleProof,
  autoFocus = false,
}: BlockAuthorGutterProps) {
  const triggerRef = useRef<HTMLDivElement | null>(null);
  const [popoverAnchor, setPopoverAnchor] = useState<PopoverAnchor | null>(null);

  const { visible: shownAuthors, overflowCount } = sliceGutterAuthors(authors, layout === "stacked" ? 2 : 3);
  const hasAvatarStack = shownAuthors.length > 1 || overflowCount > 0;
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

  useLayoutEffect(() => {
    if (!autoFocus) return;
    const el = triggerRef.current;
    if (!el) return;
    el.focus({ preventScroll: true });
    setPopoverAnchor(computePopoverAnchor(el.getBoundingClientRect()));
  }, [autoFocus]);

  if (shownAuthors.length === 0) return null;

  const outerAlignClass =
    layout === "inline"
      ? "flex-col items-end justify-start gap-1"
      : layout === "stacked"
        ? "flex-col items-center justify-start gap-1"
        : "flex-col items-center justify-start gap-1 @[1000px]/doc-surface:items-end";

  const clusterLayoutClass =
    layout === "inline"
      ? "flex-row items-center justify-end gap-1.5"
      : layout === "stacked"
        ? "flex-col-reverse items-center justify-start gap-1"
        : "flex-col-reverse items-center justify-start gap-1 @[1000px]/doc-surface:flex-row @[1000px]/doc-surface:items-center @[1000px]/doc-surface:justify-end @[1000px]/doc-surface:gap-1.5";

  const avatarStackSpacingClass = hasAvatarStack ? "-space-x-1.5" : "";

  const avatarRingClass = hasAvatarStack
    ? "rounded-full ring-[1.5px] ring-[var(--app-panel-paper,var(--background))]"
    : "rounded-full";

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
        outerAlignClass,
        revealed || proofOpen
          ? "pointer-events-auto opacity-100"
          : "pointer-events-none opacity-0 group-hover/row:pointer-events-auto group-hover/row:opacity-100 hover:pointer-events-auto hover:opacity-100 focus-visible:pointer-events-auto focus-visible:opacity-100",
        className,
      )}
    >
      <div className={cn("inline-flex", clusterLayoutClass)}>
        {showTime && timeText && (
          <time
            dateTime={timestamp ?? undefined}
            data-testid="block-author-time"
            className={cn(
              "app-block-author-time shrink-0 whitespace-nowrap tabular-nums text-muted-foreground/70",
              layout === "stacked"
                ? "text-center text-[9.5px] leading-[1.15] tracking-[-0.01em]"
                : layout === "inline"
                  ? "text-right text-[10.5px] leading-none tracking-normal"
                  : "text-center text-[9.5px] leading-[1.15] tracking-[-0.01em] @[1000px]/doc-surface:text-right @[1000px]/doc-surface:text-[10.5px] @[1000px]/doc-surface:leading-none @[1000px]/doc-surface:tracking-normal",
            )}
          >
            {timeText}
          </time>
        )}
        <span
          className={cn(
            "inline-flex shrink-0 items-center justify-center",
            layout === "inline" ? "justify-end" : layout === "responsive" ? "@[1000px]/doc-surface:justify-end" : undefined,
            avatarStackSpacingClass,
          )}
        >
          {shownAuthors.map((author) => (
            <Face
              key={author.key}
              of={author.face}
              size="xs"
              shape="circle"
              glass={false}
              className={avatarRingClass}
            />
          ))}
          {overflowCount > 0 && (
            <span
              data-testid="block-author-overflow"
              className="inline-flex size-5 shrink-0 items-center justify-center rounded-full bg-muted text-[9.5px] font-bold leading-none text-muted-foreground ring-[1.5px] ring-[var(--app-panel-paper,var(--background))]"
            >
              +{overflowCount}
            </span>
          )}
        </span>
      </div>
      {proofSummary && onToggleProof && (
        <button
          type="button"
          data-testid="block-proof-term-trigger"
          aria-expanded={proofOpen}
          title={proofSummary.fullLabel}
          onClick={(event) => {
            event.stopPropagation();
            onToggleProof();
          }}
          className={cn(
            "inline-flex max-w-full cursor-pointer items-center gap-0.5 rounded px-1 py-0.5 text-[9.5px] leading-none tabular-nums text-muted-foreground/80 transition-colors hover:bg-foreground/[0.06] hover:text-foreground",
            proofOpen && "bg-foreground/[0.06] text-foreground",
          )}
        >
          <span className="truncate">{proofSummary.compactLabel}</span>
          <ChevronRight
            aria-hidden="true"
            className={cn("size-2.5 shrink-0 opacity-75 transition-transform", proofOpen && "rotate-90")}
          />
        </button>
      )}
      {popoverAnchor && typeof document !== "undefined" && createPortal(
        <div
          style={{
            left: popoverAnchor.left,
            top: popoverAnchor.top,
            maxWidth: POPOVER_MAX_WIDTH,
          }}
          className={cn(
            "xmatrix-app pointer-events-none fixed z-[var(--z-popover,60)] bg-transparent! p-0!",
            popoverAnchor.above && "-translate-y-full",
          )}
        >
          <PaperPopover
            role="tooltip"
            data-testid="block-author-popover"
            className="px-2.5 py-1.5 text-[11px] leading-[1.35]"
          >
            <ParagraphAuthorHeading count={authors.length} />
            <div className="font-semibold text-foreground break-words">{allNames}</div>
            {(fullTimeText || meta) && (
              <div className="mt-0.5 text-muted-foreground tabular-nums">
                {fullTimeText}
                {fullTimeText && meta ? " · " : ""}
                {meta}
              </div>
            )}
            {proofSummary && (
              <div className="mt-1 border-t border-border/50 pt-1 text-[10.5px] text-muted-foreground tabular-nums">
                {proofSummary.fullLabel}
              </div>
            )}
          </PaperPopover>
        </div>,
        document.body,
      )}
    </div>
  );
});
