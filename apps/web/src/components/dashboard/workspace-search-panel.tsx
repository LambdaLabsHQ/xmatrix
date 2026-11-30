"use client";

/**
 * The workspace search shelf opens in flow at the top of the active column and
 * pushes the content below it down, giving search its own clean paper space
 * instead of floating over messages or lists. The field row stays at the top
 * bar's position so the close button lands where the magnifier was.
 */
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type MutableRefObject } from "react";
import { X } from "lucide-react";
import { SearchGlyph } from "@/components/ui/search-glyph";
import { isImeKeyDown } from "@/lib/ime-keydown";
import { cn } from "@/lib/utils";
import { listenForOverlayDismissal } from "./use-overlay-dismiss";
import { useSystemBackDismiss } from "./use-system-back";

/** Marks a control that opens search; PageFind unfolds from it and workspace search hides it while open. */
export const SEARCH_ANCHOR_ATTRIBUTE = "data-search-anchor";

/** Height of the field row and of each result: PageFind centres on the anchor by it. */
const FIELD_ROW = 44;
const PHONE_FIELD_ROW = 48;
/** Below this width the viewport uses phone spacing and keyboard-aware sizing. */
const PHONE_WIDTH = 640;
/** A phone's glyph columns are centred this far in from the panel's sides, at most and at least. */
const PHONE_COLUMN = 32;
const PHONE_COLUMN_MIN = 20;
/** A phone's panel may come this close to the screen's sides: the top bar's button sits on the content line. */
const PHONE_EDGE = 4;
/** Space kept between a floating slip and the window's edges (used by PageFind). */
const EDGE = 8;
/** The top edge may come closer: the field row centres on a top-band control. */
const TOP_EDGE = 4;
const WIDTH = 520;
const MAX_HEIGHT = 560;

type PanelPlacement = { top: number; right: number; width: number; maxHeight: number; row: number;
  /** How far in from each side the leading and trailing glyph columns are centred. */
  column: number;
  /** A phone's panel runs down to the keyboard or the screen's foot. */
  fill: boolean };

/** The visible search control nearest the window's top right, if any. */
export function visibleSearchAnchor(): DOMRect | null {
  let best: DOMRect | null = null;
  for (const element of Array.from(document.querySelectorAll<HTMLElement>(`[${SEARCH_ANCHOR_ATTRIBUTE}]`))) {
    const box = element.getBoundingClientRect();
    if (!box.width || !box.height || element.closest("[aria-hidden='true']")) continue;
    if (!best || box.top < best.top - 1 || (Math.abs(box.top - best.top) <= 1 && box.right > best.right)) best = box;
  }
  return best;
}

/**
 * Placement for floating slips anchored to the search control (used by PageFind).
 */
export function searchPanelPlacement(anchor: Pick<DOMRect, "top" | "right" | "width" | "height"> | null,
  viewport: { width: number; height: number }): PanelPlacement {
  const fill = viewport.width < PHONE_WIDTH;
  const row = fill ? PHONE_FIELD_ROW : FIELD_ROW;
  const edge = fill ? PHONE_EDGE : EDGE;
  const anchorCentre = anchor ? anchor.right - anchor.width / 2 : null;
  const column = !fill ? row / 2 : anchorCentre === null ? PHONE_COLUMN
    : Math.max(PHONE_COLUMN_MIN, Math.min(PHONE_COLUMN, viewport.width - anchorCentre - edge));
  const anchorRight = anchorCentre === null ? viewport.width - edge : anchorCentre + column;
  const margin = Math.max(edge, viewport.width - anchorRight);
  const width = fill ? viewport.width - 2 * margin : Math.min(WIDTH, viewport.width - 2 * EDGE);
  const right = Math.max(edge, Math.min(margin, viewport.width - width - edge));
  const top = Math.max(TOP_EDGE, anchor ? anchor.top + anchor.height / 2 - row / 2 : EDGE);
  const room = viewport.height - top - EDGE;
  return { top, right, width, maxHeight: fill ? room : Math.min(MAX_HEIGHT, room), row, column, fill };
}

/** Cap the dedicated results area so the pushed-down content stays visible below it, including above a phone keyboard. */
function searchResultsMaxHeight(viewport: { width: number; height: number }): number {
  if (viewport.width < 768) return Math.max(120, Math.min(340, Math.round(viewport.height * 0.46) - 60));
  return Math.max(180, Math.min(380, Math.round(viewport.height * 0.44)));
}

/** Right edge of the visible phone topbar wood sign so the inline field sits on the same row beside it. */
function mobileWoodSignRight(): number | null {
  if (typeof document === "undefined" || window.innerWidth >= 768) return null;
  const sign =
    document.querySelector<HTMLElement>('.app-topbar:not([aria-hidden="true"]) .app-mobile-back-sign') ??
    document.querySelector<HTMLElement>(
      '.app-topbar:not([aria-hidden="true"]) :is(.app-mobile-space-trigger, .app-mobile-title)',
    );
  if (!sign) return null;
  const box = sign.getBoundingClientRect();
  return box.width > 0 && box.height > 0 ? Math.ceil(box.right) : null;
}

export function SearchPanel({
  open,
  title,
  query,
  inputRef,
  placeholder,
  emptyLabel,
  activeIndex,
  resultCount,
  children,
  chips,
  onInputKeyDown,
  onInputMouseDown,
  onQueryChange,
  onActiveIndexChange,
  onCancel,
  onSubmit,
}: {
  open: boolean;
  title: string;
  query: string;
  inputRef: MutableRefObject<HTMLInputElement | null>;
  placeholder: string;
  emptyLabel: string;
  activeIndex: number;
  resultCount: number;
  children: React.ReactNode;
  /** Filters already applied, drawn in the field ahead of the text. */
  chips?: React.ReactNode;
  /** Extra keyboard handling for chips (e.g. Backspace/Delete/Arrow selection); return true when handled. */
  onInputKeyDown?: (event: React.KeyboardEvent<HTMLInputElement>) => boolean;
  onInputMouseDown?: () => void;
  onQueryChange: (query: string) => void;
  onActiveIndexChange: (index: number) => void;
  onCancel: () => void;
  onSubmit: () => void;
}) {
  const drawerRef = useRef<HTMLDivElement | null>(null);
  const [revealed, setRevealed] = useState(false);
  const [resultsMaxHeight, setResultsMaxHeight] = useState(320);
  const [mobileStart, setMobileStart] = useState<number | null>(null);

  useSystemBackDismiss(open, onCancel);

  useEffect(() => {
    if (!open) return undefined;
    return listenForOverlayDismissal((event) => {
      const target = event.target instanceof Element ? event.target : null;
      if (target && (drawerRef.current?.contains(target) || target.closest(`[${SEARCH_ANCHOR_ATTRIBUTE}]`))) return;
      onCancel();
    }, onCancel);
  }, [open, onCancel]);

  useLayoutEffect(() => {
    if (!open) {
      setRevealed(false);
      setMobileStart(null);
      return undefined;
    }
    const measure = () => {
      setResultsMaxHeight(searchResultsMaxHeight({
        width: window.innerWidth,
        height: window.visualViewport?.height ?? window.innerHeight,
      }));
      const right = mobileWoodSignRight();
      setMobileStart(right !== null ? right + 10 : null);
    };
    measure();
    const frame = window.requestAnimationFrame(() => setRevealed(true));
    window.addEventListener("resize", measure);
    window.visualViewport?.addEventListener("resize", measure);
    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener("resize", measure);
      window.visualViewport?.removeEventListener("resize", measure);
    };
  }, [open]);

  if (!open) return null;

  const tightMobileField = mobileStart !== null && typeof window !== "undefined" && window.innerWidth - mobileStart < 210;

  return (
    <div ref={drawerRef} className="relative z-[var(--z-nav)] shrink-0">
      <div
        role="dialog"
        aria-label={title}
        data-workspace-search-drawer=""
        style={mobileStart !== null ? ({ "--app-search-mobile-start": `${mobileStart}px` } as CSSProperties) : undefined}
        className="app-search-panel bg-white pt-[var(--mobile-topbar-safe-top,0px)] text-foreground md:pt-0"
      >
        <div className="app-search-panel-field flex h-[var(--mobile-topbar-height,60px)] shrink-0 items-center gap-2 pl-[var(--app-search-mobile-start,var(--mobile-content-inset,20px))] pr-[calc(var(--mobile-content-inset,20px)-0.25rem)] md:h-[var(--app-band,52px)] md:gap-3 md:pl-4 md:pr-[var(--app-global-search-inset,1rem)]">
          <SearchGlyph
            className={cn(
              "size-4 shrink-0 text-muted-foreground",
              (Boolean(chips) || tightMobileField) && "hidden md:block",
            )}
          />
          {chips}
          <input
            ref={inputRef}
            type="text"
            autoFocus
            value={query}
            onMouseDown={onInputMouseDown}
            onChange={(event) => onQueryChange(event.target.value)}
            onKeyDown={(event) => {
              // A composing input method owns Enter, the arrows and Escape.
              if (isImeKeyDown(event.nativeEvent)) return;
              if (onInputKeyDown?.(event)) return;
              if (event.key === "ArrowDown" && resultCount > 0) {
                event.preventDefault();
                onActiveIndexChange((activeIndex + 1) % resultCount);
              } else if (event.key === "ArrowUp" && resultCount > 0) {
                event.preventDefault();
                onActiveIndexChange(activeIndex === 0 ? resultCount - 1 : activeIndex - 1);
              } else if (event.key === "Enter") {
                event.preventDefault();
                onSubmit();
              } else if (event.key === "Escape") {
                event.preventDefault();
                onCancel();
              }
            }}
            data-workspace-search-input=""
            placeholder={placeholder}
            aria-label={title}
            className={cn(
              "app-search-panel-input flex-1",
              chips ? (tightMobileField ? "min-w-[3.75rem] md:min-w-[5rem]" : "min-w-[5rem]") : "min-w-0",
            )}
          />
          <button
            type="button"
            aria-label="Close search"
            title="Close (Esc)"
            onClick={onCancel}
            className="app-search-panel-close flex size-8 shrink-0 items-center justify-center text-muted-foreground"
          >
            <X className="size-4" />
          </button>
        </div>
        <div
          className={cn(
            "grid transition-[grid-template-rows] duration-200 ease-[cubic-bezier(0.32,0.72,0,1)] motion-reduce:transition-none",
            revealed ? "grid-rows-[1fr]" : "grid-rows-[0fr]",
          )}
        >
          <div className="min-h-0 overflow-hidden">
            <div
              className="app-search-panel-results overflow-y-auto overscroll-contain px-2 pb-2 pt-2 md:px-1.5 md:pb-2 md:pt-1"
              style={{ maxHeight: resultsMaxHeight } as CSSProperties}
            >
              {resultCount === 0 ? (
                <div className="app-search-panel-empty px-[calc(var(--mobile-content-inset,20px)-0.5rem)] py-2 text-muted-foreground md:px-2.5">
                  {emptyLabel}
                </div>
              ) : children}
            </div>
          </div>
        </div>
      </div>
      {/* Soft whitespace fade from pure white into the paper below — no hairline or hard edge. */}
      <div aria-hidden="true" className="pointer-events-none h-5 bg-gradient-to-b from-white to-transparent md:h-6" />
    </div>
  );
}

export function SearchResultRow({
  active,
  icon: Icon,
  title,
  subtitle,
  hint,
  refCallback,
  onMouseEnter,
  onSelect,
}: {
  active: boolean;
  icon: React.ComponentType<{ className?: string }>;
  title: React.ReactNode;
  subtitle: string;
  /** A key that chooses this row, shown at its end. */
  hint?: string;
  refCallback: (node: HTMLButtonElement | null) => void;
  onMouseEnter: () => void;
  onSelect: () => void;
}) {
  return (
    <button
      ref={refCallback}
      type="button"
      onMouseEnter={onMouseEnter}
      onClick={onSelect}
      className={cn(
        "app-search-panel-row flex min-h-12 w-full items-center gap-3 rounded-lg py-1.5 pl-[calc(var(--mobile-content-inset,20px)-0.5rem)] pr-[calc(var(--mobile-content-inset,20px)-0.5rem)] text-left md:min-h-11 md:pl-2.5 md:pr-[calc(var(--app-global-search-inset,1rem)-0.375rem)]",
        active && "app-search-panel-row-active",
      )}
    >
      <Icon className="size-4 shrink-0 text-muted-foreground" />
      <span className="w-0 min-w-0 flex-1">
        <span className="block truncate text-[13px] font-semibold leading-5">{title}</span>
        <span className="block truncate text-[11px] leading-4 text-muted-foreground">{subtitle}</span>
      </span>
      {hint && <kbd className="app-search-panel-hint shrink-0 text-muted-foreground">{hint}</kbd>}
    </button>
  );
}
