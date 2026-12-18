"use client";

/**
 * The workspace search shelf opens in flow at the top of the active column and
 * pushes the content below it down, giving search its own clean paper space
 * instead of floating over messages or lists. The field row stays at the top
 * bar's position so the close button lands where the magnifier was.
 */
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type MutableRefObject } from "react";
import { createPortal } from "react-dom";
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

/**
 * Placement for floating in-document find slips (PageFind & FlowFind):
 * always anchored cleanly at the top-right of the 52px top band, respecting
 * Windows caption clearance rather than chasing the left sidebar search button.
 */
export function documentFindPlacement(
  viewport: { width: number; height: number },
  maxWidth = 360,
): { top: number; right: number; width: number; row: number; column: number } {
  const fill = viewport.width < PHONE_WIDTH;
  const row = fill ? PHONE_FIELD_ROW : FIELD_ROW;
  const column = fill ? PHONE_COLUMN_MIN : row / 2;
  if (fill) {
    const edge = PHONE_EDGE;
    return { top: TOP_EDGE, right: edge, width: viewport.width - 2 * edge, row, column };
  }
  let rightInset = 16;
  if (typeof document !== "undefined") {
    const app = document.querySelector<HTMLElement>(".xmatrix-app");
    if (app) {
      const raw = getComputedStyle(app).getPropertyValue("--app-global-search-inset").trim();
      const parsed = Number.parseFloat(raw);
      if (Number.isFinite(parsed) && parsed > 0) {
        rightInset = raw.endsWith("rem") ? parsed * 16 : parsed;
      }
    }
  }
  const width = Math.min(maxWidth, viewport.width - rightInset - EDGE);
  return { top: TOP_EDGE, right: rightInset, width, row, column };
}

/** Cap the dedicated results area so the pushed-down content stays visible below it, including above a phone keyboard. */
function searchResultsMaxHeight(viewport: { width: number; height: number }): number {
  if (viewport.width < 768) return Math.max(120, Math.min(340, Math.round(viewport.height * 0.46) - 60));
  return Math.max(180, Math.min(380, Math.round(viewport.height * 0.44)));
}

/*
 * The search drawer moves in two beats so the space and its contents never arrive together:
 * opening first folds out an empty space, then fades the field and the options into it;
 * closing first fades the contents out, then folds the empty space away.
 */
const FOLD_OPEN = "duration-[320ms] delay-0";
const FOLD_CLOSE = "duration-[280ms] delay-[160ms]";
const FADE_IN_LATE = "duration-[260ms] delay-[380ms]";
const FADE_OUT = "duration-[160ms] delay-0";
const CLOSE_DURATION_MS = 160 + 280;
const SEARCH_EASE = "ease-[cubic-bezier(0.22,1,0.36,1)]";

function prefersReducedMotion(): boolean {
  return typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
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
  fieldTrailing,
  scopeBar,
  onInputKeyDown,
  onInputMouseDown,
  onEscape,
  onQueryChange,
  onActiveIndexChange,
  onCancel,
  onExited,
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
  /** Active filter chips rendered inline inside the input row, directly before the text cursor. */
  chips?: React.ReactNode;
  /** Optional trailing controls rendered inline inside the input row, before the close button. */
  fieldTrailing?: React.ReactNode;
  /** Optional compact filter row rendered below the input on narrow viewports. */
  scopeBar?: React.ReactNode;
  /** Extra keyboard handling (e.g. Backspace clearing active scope); return true when handled. */
  onInputKeyDown?: (event: React.KeyboardEvent<HTMLInputElement>) => boolean;
  /** Called when the user clicks the search input (e.g. to clear keyboard chip selection). */
  onInputMouseDown?: () => void;
  /** Override Escape dismissal (e.g. close an inline filter picker before closing the drawer). */
  onEscape?: () => void;
  onQueryChange: (query: string) => void;
  onActiveIndexChange: (index: number) => void;
  onCancel: () => void;
  /** Called once the closing transition settles and the drawer leaves the DOM. */
  onExited?: () => void;
  onSubmit: () => void;
}) {
  const drawerRef = useRef<HTMLDivElement | null>(null);
  const shelfRef = useRef<HTMLDivElement | null>(null);
  const [present, setPresent] = useState(open);
  const [expanded, setExpanded] = useState(false);
  const [resultsMaxHeight, setResultsMaxHeight] = useState(320);

  if (open && !present) setPresent(true);

  useSystemBackDismiss(open, onCancel);

  useEffect(() => {
    if (!open) return undefined;
    return listenForOverlayDismissal((event) => {
      const target = event.target instanceof Element ? event.target : null;
      if (target && (drawerRef.current?.contains(target) || target.closest(`[${SEARCH_ANCHOR_ATTRIBUTE}]`))) return;
      onCancel();
    }, onEscape ?? onCancel);
  }, [open, onCancel, onEscape]);

  useLayoutEffect(() => {
    if (!present) return undefined;
    const reduced = prefersReducedMotion();
    if (open) {
      const measure = () => {
        setResultsMaxHeight(searchResultsMaxHeight({
          width: window.innerWidth,
          height: window.visualViewport?.height ?? window.innerHeight,
        }));
      };
      measure();
      let frame1 = 0;
      let frame2 = 0;
      if (reduced) {
        setExpanded(true);
      } else {
        // Double rAF guarantees the 0fr initial frame commits and paints before
        // expanding to 1fr so iOS WebKit never drops the opening transition.
        frame1 = window.requestAnimationFrame(() => {
          frame2 = window.requestAnimationFrame(() => setExpanded(true));
        });
      }
      window.addEventListener("resize", measure);
      window.visualViewport?.addEventListener("resize", measure);
      return () => {
        window.cancelAnimationFrame(frame1);
        window.cancelAnimationFrame(frame2);
        window.removeEventListener("resize", measure);
        window.visualViewport?.removeEventListener("resize", measure);
      };
    }

    setExpanded(false);
    if (reduced) {
      setPresent(false);
      onExited?.();
      return undefined;
    }
    let finished = false;
    const finish = () => {
      if (finished) return;
      finished = true;
      setPresent(false);
      onExited?.();
    };
    const shelf = shelfRef.current;
    const onEnd = (event: TransitionEvent) => {
      if (event.target === shelf && event.propertyName === "grid-template-rows") finish();
    };
    shelf?.addEventListener("transitionend", onEnd);
    const timer = window.setTimeout(finish, CLOSE_DURATION_MS + 60);
    return () => {
      shelf?.removeEventListener("transitionend", onEnd);
      window.clearTimeout(timer);
    };
  }, [open, present, onExited]);

  if (!present) return null;

  return (
    <div
      ref={drawerRef}
      className={cn(
        "relative z-[var(--z-nav)] shrink-0",
        // Mobile search folds only its results shelf below the top-bar field row;
        // desktop uses DesktopSearchModal instead of pushing the column down.
        "md:hidden",
        !open && "pointer-events-none",
      )}
    >
      <div className="md:min-h-0 md:overflow-hidden">
      <div
        role="dialog"
        aria-label={title}
        data-workspace-search-drawer=""
        className="app-search-panel [-webkit-app-region:no-drag] bg-transparent pt-[var(--mobile-topbar-safe-top,0px)] text-foreground md:pt-0"
      >
        <div
          className={cn(
            "app-search-panel-field flex h-[var(--mobile-topbar-height,60px)] shrink-0 items-center pl-[calc(var(--mobile-horizontal-padding,1rem)+3.25rem+0.75rem)] pr-[calc(var(--mobile-content-inset,20px)-0.25rem)] transition-[opacity,transform] motion-reduce:transition-none md:h-[var(--app-band,52px)] md:pl-4 md:pr-[var(--app-global-search-inset,1rem)]",
            chips ? "gap-1.5 md:gap-2" : "gap-2.5 md:gap-3",
            SEARCH_EASE,
            // A phone's field row stands in for the top bar, so it arrives at once there; on desktop it
            // waits for its space to open like the options below it.
            expanded ? "translate-x-0 opacity-100 duration-[240ms] md:delay-[300ms]" : `translate-x-2 opacity-0 ${FADE_OUT}`,
          )}
        >
          <SearchGlyph className="size-4 shrink-0 text-muted-foreground" />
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
                event.nativeEvent.stopImmediatePropagation();
                (onEscape ?? onCancel)();
              }
            }}
            data-workspace-search-input=""
            placeholder={placeholder}
            aria-label={title}
            className={cn(
              "app-search-panel-input placeholder:text-muted-foreground flex-1",
              chips ? "min-w-[4.5rem]" : "min-w-0",
            )}
          />
          {fieldTrailing}
          <button
            type="button"
            aria-label="Close search"
            title="Close (Esc)"
            onClick={onCancel}
            className="app-search-panel-close rounded-full [@media(hover:hover)]:hover:bg-[oklch(0.42_0.012_238/0.07)] [@media(hover:hover)]:hover:text-foreground flex size-8 shrink-0 items-center justify-center text-muted-foreground"
          >
            <X className="size-4" />
          </button>
        </div>
        <div
          ref={shelfRef}
          className={cn(
            "grid transition-[grid-template-rows] motion-reduce:transition-none",
            SEARCH_EASE,
            expanded ? `grid-rows-[1fr] ${FOLD_OPEN}` : `grid-rows-[0fr] ${FOLD_CLOSE}`,
          )}
        >
          <div
            className={cn(
              "min-h-0 overflow-hidden transition-opacity motion-reduce:transition-none",
              SEARCH_EASE,
              expanded ? `opacity-100 ${FADE_IN_LATE}` : `opacity-0 ${FADE_OUT}`,
            )}
          >
            {scopeBar && (
              <div className="flex flex-wrap items-center gap-1.5 pb-1 pt-2.5 pl-[var(--mobile-content-inset,20px)] pr-[var(--mobile-content-inset,20px)] md:hidden">
                {scopeBar}
              </div>
            )}
            <div
              className="app-search-panel-results overflow-y-auto overscroll-contain px-2 pb-1 pt-1 md:px-1.5 md:pb-1"
              style={{ maxHeight: resultsMaxHeight } as CSSProperties}
            >
              {resultCount === 0 ? (
                <div className="app-search-panel-empty max-md:text-[0.875rem] px-[calc(var(--mobile-content-inset,20px)-0.5rem)] py-2 text-[13px] leading-5 text-muted-foreground md:px-2.5">
                  {emptyLabel}
                </div>
              ) : children}
            </div>
          </div>
        </div>
      </div>
      <div
        aria-hidden="true"
        className={cn(
          "grid transition-[grid-template-rows] motion-reduce:transition-none",
          SEARCH_EASE,
          expanded ? `grid-rows-[1fr] ${FOLD_OPEN}` : `grid-rows-[0fr] ${FOLD_CLOSE}`,
        )}
      >
        <div className="min-h-0 overflow-hidden">
          <div className="h-5 md:h-6" />
        </div>
      </div>
      </div>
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
        active && "app-search-panel-row-active bg-[oklch(0.42_0.012_238/0.07)]",
      )}
    >
      <Icon className="size-4 shrink-0 text-muted-foreground" />
      <span className="w-0 min-w-0 flex-1">
        <span className="block truncate text-[13px] max-md:text-[0.9375rem] font-semibold leading-5">{title}</span>
        <span className="block truncate text-[11px] max-md:text-[0.75rem] leading-4 text-muted-foreground">{subtitle}</span>
      </span>
      {hint && <kbd className="shrink-0 font-[inherit] text-[11px] text-muted-foreground">{hint}</kbd>}
    </button>
  );
}

/**
 * Centered desktop Spotlight warm-paper sheet for Space-wide search & quick jump.
 * Opens instantaneously (~120ms) with zero layout shift to the 52px top band,
 * sidebar, or active document.
 */
export function DesktopSearchModal({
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
  filterBar,
  footer,
  onInputKeyDown,
  onInputMouseDown,
  onEscape,
  onExpandToSidebar,
  onQueryChange,
  onActiveIndexChange,
  onCancel,
  onExited,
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
  chips?: React.ReactNode;
  filterBar?: React.ReactNode;
  footer?: React.ReactNode;
  onInputKeyDown?: (event: React.KeyboardEvent<HTMLInputElement>) => boolean;
  onInputMouseDown?: () => void;
  onEscape?: () => void;
  onExpandToSidebar?: () => void;
  onQueryChange: (query: string) => void;
  onActiveIndexChange: (index: number) => void;
  onCancel: () => void;
  onExited?: () => void;
  onSubmit: () => void;
}) {
  const [present, setPresent] = useState(open);
  const [visible, setVisible] = useState(false);

  if (open && !present) setPresent(true);

  useSystemBackDismiss(open, onCancel);

  useLayoutEffect(() => {
    if (!present) return undefined;
    const reduced = prefersReducedMotion();
    if (open) {
      if (reduced) {
        setVisible(true);
        return undefined;
      }
      const frame = window.requestAnimationFrame(() => setVisible(true));
      return () => window.cancelAnimationFrame(frame);
    }
    setVisible(false);
    if (reduced) {
      setPresent(false);
      onExited?.();
      return undefined;
    }
    const timer = window.setTimeout(() => {
      setPresent(false);
      onExited?.();
    }, 120);
    return () => window.clearTimeout(timer);
  }, [open, present, onExited]);

  useEffect(() => {
    if (!open) return undefined;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || isImeKeyDown(event)) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      (onEscape ?? onCancel)();
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [onCancel, onEscape, open]);

  if (!present || typeof document === "undefined") return null;

  return createPortal(
    <div
      className={cn(
        "xmatrix-app bg-transparent! p-0! [-webkit-app-region:no-drag] fixed inset-0 z-[var(--z-popover)] hidden md:block",
        !open && "pointer-events-none",
      )}
    >
      <div
        aria-hidden="true"
        data-testid="desktop-search-backdrop"
        onMouseDown={onCancel}
        className={cn(
          "fixed inset-0 bg-[oklch(0.22_0.018_58/0.12)] transition-opacity duration-[120ms] ease-out motion-reduce:transition-none",
          visible ? "opacity-100" : "opacity-0",
        )}
      />
      <div className="pointer-events-none relative z-10 flex h-full w-full items-start justify-center px-4 pt-[min(14vh,112px)]">
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        data-workspace-search-modal=""
        className={cn(
          "app-search-panel pointer-events-auto flex w-[min(640px,100%)] flex-col overflow-hidden rounded-[14px] bg-[var(--app-panel-paper)] text-foreground shadow-[0_24px_64px_-20px_oklch(0.22_0.025_58/0.26),0_4px_16px_-6px_oklch(0.22_0.025_58/0.1)] transition-[opacity,transform] duration-[120ms] ease-out motion-reduce:transition-none",
          visible ? "translate-y-0 scale-100 opacity-100" : "-translate-y-1 scale-[0.99] opacity-0",
        )}
      >
        <div className="app-search-panel-field flex h-[52px] shrink-0 items-center gap-2 px-4">
          <SearchGlyph className="size-4 shrink-0 text-muted-foreground" />
          {chips}
          <input
            ref={inputRef}
            type="text"
            autoFocus
            value={query}
            onMouseDown={onInputMouseDown}
            onChange={(event) => onQueryChange(event.target.value)}
            onKeyDown={(event) => {
              if (isImeKeyDown(event.nativeEvent)) return;
              if ((event.metaKey || event.ctrlKey) && event.key === "Enter" && onExpandToSidebar) {
                event.preventDefault();
                onExpandToSidebar();
                return;
              }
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
                event.nativeEvent.stopImmediatePropagation();
                (onEscape ?? onCancel)();
              }
            }}
            data-workspace-search-input=""
            placeholder={placeholder}
            aria-label={title}
            className={cn(
              "app-search-panel-input placeholder:text-muted-foreground flex-1",
              chips ? "min-w-[5rem]" : "min-w-0",
            )}
          />
          <button
            type="button"
            aria-label="Close search"
            title="Close (Esc)"
            onClick={onCancel}
            className="app-search-panel-close flex size-8 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-[oklch(0.42_0.012_238/0.07)] hover:text-foreground"
          >
            <X className="size-4" />
          </button>
        </div>
        {filterBar && (
          <div
            data-search-filter-bar=""
            className="flex flex-wrap items-center justify-between gap-2 border-t border-[oklch(0.42_0.012_238/0.08)] px-4 py-2"
          >
            {filterBar}
          </div>
        )}
        <div
          className="app-search-panel-results max-h-[min(56vh,440px)] overflow-y-auto overscroll-contain px-2 py-1.5"
        >
          {resultCount === 0 ? (
            <div className="app-search-panel-empty px-2.5 py-6 text-center text-[13px] leading-5 text-muted-foreground">
              {emptyLabel}
            </div>
          ) : children}
        </div>
        {footer && (
          <div className="flex items-center justify-between gap-3 border-t border-[oklch(0.42_0.012_238/0.08)] px-4 py-2 text-[11px] text-muted-foreground">
            {footer}
          </div>
        )}
      </div>
      </div>
    </div>,
    document.body,
  );
}
