"use client";

import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type MutableRefObject } from "react";
import { X } from "lucide-react";
import { SearchGlyph } from "@/components/ui/search-glyph";
import { isImeKeyDown } from "@/lib/ime-keydown";
import { cn } from "@/lib/utils";
import { listenForOverlayDismissal } from "./use-overlay-dismiss";
import { useSystemBackDismiss } from "./use-system-back";

export const SEARCH_ANCHOR_ATTRIBUTE = "data-search-anchor";

const FIELD_ROW = 44;
const PHONE_FIELD_ROW = 48;
const PHONE_WIDTH = 640;
const PHONE_COLUMN = 32;
const PHONE_COLUMN_MIN = 20;
const PHONE_EDGE = 4;
const EDGE = 8;
const TOP_EDGE = 4;
const WIDTH = 520;
const MAX_HEIGHT = 560;
const FOLD_OPEN = "duration-[320ms] delay-0";
const FOLD_CLOSE = "duration-[280ms] delay-[160ms]";
const FADE_IN_LATE = "duration-[260ms] delay-[380ms]";
const FADE_OUT = "duration-[160ms] delay-0";
const CLOSE_DURATION_MS = 160 + 280;
const SEARCH_EASE = "ease-[cubic-bezier(0.22,1,0.36,1)]";

type PanelPlacement = {
  top: number;
  right: number;
  width: number;
  maxHeight: number;
  row: number;
  column: number;
  fill: boolean
};

const prefersReducedMotion = (): boolean =>
  typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

export function visibleSearchAnchor(): DOMRect | null {
  let best: DOMRect | null = null;
  for (const element of Array.from(document.querySelectorAll<HTMLElement>(`[${SEARCH_ANCHOR_ATTRIBUTE}]`))) {
    const box = element.getBoundingClientRect();
    if (!box.width || !box.height || element.closest("[aria-hidden='true']")) continue;
    if (!best || box.top < best.top - 1 || (Math.abs(box.top - best.top) <= 1 && box.right > best.right)) best = box;
  }
  return best;
}

export function searchPanelPlacement(
  anchor: Pick<DOMRect, "top" | "right" | "width" | "height"> | null,
  viewport: { width: number; height: number },
): PanelPlacement {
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

function searchResultsMaxHeight(viewport: { width: number; height: number }): number {
  return viewport.width < 768
    ? Math.max(120, Math.min(340, Math.round(viewport.height * 0.46) - 60))
    : Math.max(180, Math.min(380, Math.round(viewport.height * 0.44)));
}

export function SearchPanel({
  open, title, query, inputRef, placeholder, emptyLabel, activeIndex, resultCount, children,
  chips, fieldTrailing, scopeBar, onInputKeyDown, onInputMouseDown, onEscape, onQueryChange,
  onActiveIndexChange, onCancel, onExited, onSubmit,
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
  fieldTrailing?: React.ReactNode;
  scopeBar?: React.ReactNode;
  onInputKeyDown?: (event: React.KeyboardEvent<HTMLInputElement>) => boolean;
  onInputMouseDown?: () => void;
  onEscape?: () => void;
  onQueryChange: (query: string) => void;
  onActiveIndexChange: (index: number) => void;
  onCancel: () => void;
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

  useEffect(() => (open ? listenForOverlayDismissal((event) => {
    const target = event.target instanceof Element ? event.target : null;
    if (target && (drawerRef.current?.contains(target) || target.closest(`[${SEARCH_ANCHOR_ATTRIBUTE}]`))) return;
    onCancel();
  }, onEscape ?? onCancel) : undefined), [open, onCancel, onEscape]);

  useLayoutEffect(() => {
    if (!present) return undefined;
    const reduced = prefersReducedMotion();
    if (open) {
      const measure = () => setResultsMaxHeight(searchResultsMaxHeight({
        width: window.innerWidth, height: window.visualViewport?.height ?? window.innerHeight,
      }));
      measure();
      let frame1 = 0, frame2 = 0;
      if (reduced) setExpanded(true);
      else frame1 = window.requestAnimationFrame(() => { frame2 = window.requestAnimationFrame(() => setExpanded(true)); });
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
    const onEnd = (event: TransitionEvent) => { if (event.target === shelf && event.propertyName === "grid-template-rows") finish(); };
    shelf?.addEventListener("transitionend", onEnd);
    const timer = window.setTimeout(finish, CLOSE_DURATION_MS + 60);
    return () => {
      shelf?.removeEventListener("transitionend", onEnd);
      window.clearTimeout(timer);
    };
  }, [open, present, onExited]);

  if (!present) return null;
  const foldClass = cn("grid transition-[grid-template-rows] motion-reduce:transition-none", SEARCH_EASE, expanded ? `grid-rows-[1fr] ${FOLD_OPEN}` : `grid-rows-[0fr] ${FOLD_CLOSE}`);

  return (
    <div
      ref={drawerRef}
      className={cn(
        "relative z-[var(--z-nav)] shrink-0 md:grid md:transition-[grid-template-rows] md:motion-reduce:transition-none",
        SEARCH_EASE,
        expanded ? "md:grid-rows-[1fr] md:duration-[320ms] md:delay-0" : "md:grid-rows-[0fr] md:duration-[280ms] md:delay-[160ms]",
        !open && "pointer-events-none",
      )}
    >
      <div className="md:min-h-0 md:overflow-hidden">
        <div role="dialog" aria-label={title} data-workspace-search-drawer=""
          className="app-search-panel [-webkit-app-region:no-drag] bg-transparent pt-[var(--mobile-topbar-safe-top,0px)] text-foreground md:pt-0">
          <div className={cn(
            "app-search-panel-field flex h-[var(--mobile-topbar-height,60px)] shrink-0 items-center pl-[calc(var(--mobile-horizontal-padding,1rem)+3.25rem+0.75rem)] pr-[calc(var(--mobile-content-inset,20px)-0.25rem)] transition-[opacity,transform] motion-reduce:transition-none md:h-[var(--app-band,52px)] md:pl-4 md:pr-[var(--app-global-search-inset,1rem)]",
            chips ? "gap-1.5 md:gap-2" : "gap-2.5 md:gap-3",
            SEARCH_EASE,
            expanded ? "translate-x-0 opacity-100 duration-[240ms] md:delay-[300ms]" : `translate-x-2 opacity-0 ${FADE_OUT}`,
          )}>
            <SearchGlyph className="size-4 shrink-0 text-muted-foreground" />
            {chips}
            <input
              ref={inputRef} type="text" autoFocus value={query} onMouseDown={onInputMouseDown}
              onChange={(event) => onQueryChange(event.target.value)}
              onKeyDown={(event) => {
                if (isImeKeyDown(event.nativeEvent) || onInputKeyDown?.(event)) return;
                if (event.key === "ArrowDown" && resultCount > 0) {
                  event.preventDefault();
                  onActiveIndexChange((activeIndex + 1) % resultCount);
                }
                else if (event.key === "ArrowUp" && resultCount > 0) {
                  event.preventDefault();
                  onActiveIndexChange(activeIndex === 0 ? resultCount - 1 : activeIndex - 1);
                }
                else if (event.key === "Enter") {
                  event.preventDefault();
                  onSubmit();
                }
                else if (event.key === "Escape") {
                  event.preventDefault();
                  event.nativeEvent.stopImmediatePropagation();
                  (onEscape ?? onCancel)();
                }
              }}
              data-workspace-search-input="" placeholder={placeholder} aria-label={title}
              className={cn("app-search-panel-input placeholder:text-muted-foreground flex-1", chips ? "min-w-[4.5rem]" : "min-w-0")}
            />
            {fieldTrailing}
            <button type="button" aria-label="Close search" title="Close (Esc)" onClick={onCancel}
              className="app-search-panel-close rounded-full [@media(hover:hover)]:hover:bg-[oklch(0.42_0.012_238/0.07)] [@media(hover:hover)]:hover:text-foreground flex size-8 shrink-0 items-center justify-center text-muted-foreground">
              <X className="size-4" />
            </button>
          </div>
          <div ref={shelfRef} className={foldClass}>
            <div className={cn("min-h-0 overflow-hidden transition-opacity motion-reduce:transition-none", SEARCH_EASE, expanded ? `opacity-100 ${FADE_IN_LATE}` : `opacity-0 ${FADE_OUT}`)}>
              {scopeBar && (
                <div className="flex flex-wrap items-center gap-1.5 pb-1 pt-2.5 pl-[var(--mobile-content-inset,20px)] pr-[var(--mobile-content-inset,20px)] md:hidden">
                  {scopeBar}
                </div>
              )}
              <div className="app-search-panel-results overflow-y-auto overscroll-contain px-2 pb-1 pt-1 md:px-1.5 md:pb-1"
                style={{ maxHeight: resultsMaxHeight } as CSSProperties}>
                {resultCount === 0 ? (
                  <div className="app-search-panel-empty max-md:text-[0.875rem] px-[calc(var(--mobile-content-inset,20px)-0.5rem)] py-2 text-[13px] leading-5 text-muted-foreground md:px-2.5">
                    {emptyLabel}
                  </div>
                ) : children}
              </div>
            </div>
          </div>
        </div>
        <div aria-hidden="true" className={foldClass}>
          <div className="min-h-0 overflow-hidden"><div className="h-5 md:h-6" /></div>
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
  hint?: string;
  refCallback: (node: HTMLButtonElement | null) => void;
  onMouseEnter: () => void;
  onSelect: () => void;
}) {
  return (
    <button
      ref={refCallback} type="button" onMouseEnter={onMouseEnter} onClick={onSelect}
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
      {hint && <kbd className="w-4 shrink-0 text-center font-[inherit] text-xs text-muted-foreground">{hint}</kbd>}
    </button>
  );
}
