"use client";

import { useCallback, useEffect, useId, useMemo, useRef, useState, type MouseEvent as ReactMouseEvent, type ReactNode, type RefObject } from "react";
import { createPortal } from "react-dom";
import { useQuery, type UseQueryResult } from "@tanstack/react-query";
import type { PageBriefing, PageBriefingPage, PageBriefingRead, PageBriefingTone, PageSummary } from "@xmatrix/protocol";
import { ChevronRight, FileText } from "lucide-react";

import { ContentSkeleton } from "@/components/dashboard/content-skeleton";
import { computeSelectionPopoverPlacement, type SelectionPopoverPlacement } from "@/components/dashboard/reduction-request";
import { dateTimeFormat } from "@/components/dashboard/time-display";
import { SelectionToolbarPopover } from "@/components/ui/selection-toolbar-popover";
import { statusChipClass, statusInkClass } from "@/components/ui/status-tone";
import { useAuth } from "@/lib/auth-context";
import { clearSelectionWithin } from "@/lib/clear-selection-within";
import { pageApi } from "@/lib/pages/page-client";
import { xmatrixQueryKeys } from "@/lib/query/query-keys";
import { cn } from "@/lib/utils";
import {
  overviewSuggestedActions,
  overviewTreeKey,
  overviewWindows,
  type OverviewSuggestedActions,
  type OverviewWindow,
} from "./page-overview-model";

/**
 * What changed, as it is told (docs/design/pages-overview.md §1): a pyramid of briefings, the last 24 hours on
 * top, then the last 7 days, 30 days and year, each told whole from that stretch's changes by an Agent's harness
 * the way a chief of staff reports to whoever runs the Space. There is no range to pick: every stretch is there,
 * named by what it covers. The words are the writer's own; the parts are named, so they are drawn as a board:
 * a band for what the stretch comes to, a block for each thing told at length with how it weighs and the figures
 * that carry it, a line for each smaller thing, and suggested actions lifted once into the right-hand rail.
 * Selecting any passage in a briefing or suggested action opens a Discuss popover that starts a conversation
 * right beside the Overview.
 *
 * The Hub writes every stretch in the background as the Space's pages change, a wider one less often, so the
 * Overview opens on what is already written and says as of when (§2.2). Only a reader's very first briefing of
 * a stretch is waited for. The year is opened by its reader: the narrower ones are open from the start.
 */

export const BRIEFING_WINDOW_NAME: Record<OverviewWindow["key"], string> = {
  day: "Last 24 hours", week: "Last 7 days", month: "Last 30 days", year: "Last year",
};
export const OVERVIEW_SUGGESTED_ACTIONS_TITLE = "Suggested actions";
const OPEN_AT_FIRST: ReadonlySet<OverviewWindow["key"]> = new Set(["day", "week", "month"]);
/** Height of each sticky stretch header in pixels; divisible by 4 to avoid fractional-DPR seams when stacked. */
const STRETCH_HEADER_HEIGHT = 44;

/** While one is being written the reader waits for it; one that is behind is written again within the hour. */
const WRITING_ASK_MS = 4_000;
const BEHIND_ASK_MS = 60_000;

const POPOVER_PRESS_HOLD_MS = 350;
const POINTER_FRESH_MS = 600;

/** How a thing weighs, as the bar beside it says it. */
export const BRIEFING_TONE: Record<PageBriefingTone, { ink: string; word: string }> = {
  risk: { ink: "text-destructive", word: "At risk" },
  shift: { ink: statusInkClass("attention"), word: "Changed course" },
  win: { ink: "text-[oklch(0.5_0.12_155)]", word: "Good news" },
  note: { ink: "text-muted-foreground", word: "Worth knowing" },
};

/** Every stretch runs up to now, so each says as of when it is told. */
export function formatBriefingAsOf(writtenAt: string): string {
  return `as of ${dateTimeFormat(undefined, { hour: "numeric", minute: "2-digit" }).format(new Date(writtenAt))}`;
}

/** Reads one stretch's briefing from the Hub, sharing the cache between the phone digest and the Overview board. */
export function useBriefingStretch({ spaceId, token, stretch, moved, enabled, live = true }: {
  spaceId: string | null; token: string; stretch: OverviewWindow; moved: string; enabled: boolean; live?: boolean;
}) {
  const { user } = useAuth();
  return useQuery<PageBriefingRead>({
    // Each is asked for again when a page moves: that is when what is written falls behind.
    queryKey: xmatrixQueryKeys.domain({ userId: user?.id ?? "anonymous" }, "page-briefing", [spaceId, stretch.from, stretch.to, moved]),
    enabled: enabled && Boolean(spaceId && token && user?.id),
    // A stretch is asked for once a visit: the Hub keeps what was written and writes on in the background.
    staleTime: Number.POSITIVE_INFINITY, refetchOnMount: "always", placeholderData: (shown) => shown,
    // One being written is asked for until it is there; one that is behind, until the Hub has written it again.
    refetchInterval: ({ state: { data: last } }) => !live ? false
      : last?.state === "writing" ? WRITING_ASK_MS
      : last?.state !== "written" || !last.behind ? false : last.behind === "writing" ? WRITING_ASK_MS : BEHIND_ASK_MS,
    queryFn: ({ signal }) => pageApi.briefing(spaceId!, token, { from: stretch.from, to: stretch.to,
      offsetMinutes: -new Date().getTimezoneOffset(), timeZone: dateTimeFormat(undefined, {}).resolvedOptions().timeZone }, signal),
  });
}

/**
 * Owns the four Overview briefing stretch queries once so the left-hand briefing pyramid and the right-hand
 * Suggested actions card read the exact same data without duplicate fetches.
 */
export function useOverviewBriefingStretches({ spaceId, token, now, pages }: {
  spaceId: string | null; token: string; now: Date; pages: readonly PageSummary[];
}) {
  const windows = useMemo(() => overviewWindows(now), [now]);
  const [opened, setOpened] = useState<ReadonlySet<string>>(() => new Set(OPEN_AT_FIRST));
  const moved = useMemo(() => overviewTreeKey(pages), [pages]);
  const day = useBriefingStretch({ spaceId, token, stretch: windows[0]!, moved, enabled: opened.has(windows[0]!.key) });
  const week = useBriefingStretch({ spaceId, token, stretch: windows[1]!, moved, enabled: opened.has(windows[1]!.key) });
  const month = useBriefingStretch({ spaceId, token, stretch: windows[2]!, moved, enabled: opened.has(windows[2]!.key) });
  const year = useBriefingStretch({ spaceId, token, stretch: windows[3]!, moved, enabled: opened.has(windows[3]!.key) });
  const reads = useMemo(() => [day, week, month, year] as const, [day, week, month, year]);
  const suggestedActions = useMemo(
    () => overviewSuggestedActions(windows.map((stretch, index) => ({
      key: stretch.key,
      label: BRIEFING_WINDOW_NAME[stretch.key],
      read: reads[index]?.data,
    }))),
    [windows, reads],
  );
  const toggle = useCallback((key: OverviewWindow["key"]) => {
    setOpened((current) => {
      const next = new Set(current);
      if (!next.delete(key)) next.add(key);
      return next;
    });
  }, []);
  return { windows, opened, toggle, reads, suggestedActions };
}

/** A passage selected inside an Overview briefing or Suggested actions card, ready to open a Discuss thread. */
export interface BriefingSelection {
  readonly quote: string;
  readonly windowLabel: string;
  readonly partLabel: string | null;
  readonly pageIds: readonly string[];
}

interface FloatingBriefingSelection {
  readonly selection: BriefingSelection;
  readonly placement: SelectionPopoverPlacement;
}

function elementOf(node: Node | null): Element | null {
  if (!node) return null;
  return node.nodeType === Node.ELEMENT_NODE ? (node as Element) : node.parentElement;
}

function isExcludedBriefingNode(node: Node | null): boolean {
  const el = elementOf(node);
  if (!el) return false;
  return Boolean(el.closest(
    "button, input, textarea, .ProseMirror, [data-testid='overview-briefing'], [data-testid='overview-briefing-page'], [data-testid='overview-briefing-pages']",
  ));
}

function briefingSelectableHost(node: Node | null, container: HTMLElement): HTMLElement | null {
  if (!node || isExcludedBriefingNode(node)) return null;
  const host = elementOf(node)?.closest<HTMLElement>("[data-briefing-selectable='true']");
  return host && container.contains(host) ? host : null;
}

function parseDataPages(raw: string | undefined): string[] {
  if (!raw) return [];
  return raw.split(",").map((id) => id.trim()).filter(Boolean);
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

function readFloatingBriefingSelection(
  container: HTMLElement | null,
  lastPointer: { readonly x: number; readonly y: number; readonly at: number } | null,
): FloatingBriefingSelection | null {
  if (!container || typeof window === "undefined") return null;
  const selection = window.getSelection();
  if (!selection || selection.isCollapsed || selection.rangeCount === 0) return null;
  const quote = selection.toString().replace(/\s+/gu, " ").trim();
  if (!quote) return null;
  const range = selection.getRangeAt(0);
  if (isExcludedBriefingNode(range.startContainer) || isExcludedBriefingNode(range.endContainer)) return null;
  const startHost = briefingSelectableHost(range.startContainer, container);
  const endHost = briefingSelectableHost(range.endContainer, container);
  if (!startHost && !endHost) return null;
  const startWindow = elementOf(startHost ?? range.startContainer)?.closest<HTMLElement>("[data-briefing-window-label]");
  const endWindow = elementOf(endHost ?? range.endContainer)?.closest<HTMLElement>("[data-briefing-window-label]");
  const windowEl = startWindow && container.contains(startWindow) ? startWindow
    : endWindow && container.contains(endWindow) ? endWindow : null;
  if (!windowEl) return null;
  const rect = measureRangeRect(range);
  if (!rect) return null;

  let partLabel: string | null = null;
  let pageIds: string[] = [];
  if (startHost && startHost === endHost) {
    partLabel = startHost.dataset.briefingLabel?.trim() || null;
    pageIds = parseDataPages(startHost.dataset.briefingPages);
  } else {
    const touched = new Set<string>();
    const parts = windowEl.querySelectorAll<HTMLElement>("[data-briefing-selectable='true']");
    for (const part of parts) {
      try {
        if (!range.intersectsNode(part)) continue;
      } catch {
        continue;
      }
      for (const id of parseDataPages(part.dataset.briefingPages)) touched.add(id);
    }
    pageIds = [...touched];
  }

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
  return {
    selection: {
      quote,
      windowLabel: windowEl.dataset.briefingWindowLabel?.trim() || "Briefing",
      partLabel,
      pageIds,
    },
    placement,
  };
}

/**
 * Floating "Discuss" selection toolbar for Overview briefings and Suggested actions, matching PageEditor's
 * PaperPopover (desktop floating beside pointer/selection, mobile thumb-reachable bottom dock).
 */
export function BriefingSelectionPopover({
  containerRef,
  onDiscuss,
}: {
  readonly containerRef: RefObject<HTMLElement | null>;
  readonly onDiscuss: (selection: BriefingSelection) => void;
}) {
  const [floating, setFloating] = useState<FloatingBriefingSelection | null>(null);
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
    let frameId = 0;
    const sync = () => {
      frameId = 0;
      const next = readFloatingBriefingSelection(containerRef.current, lastPointerRef.current);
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

    const vv = window.visualViewport;
    document.addEventListener("selectionchange", schedule);
    document.addEventListener("mouseup", handleMouseUp);
    document.addEventListener("keyup", handleKeyUp);
    document.addEventListener("touchend", schedule);
    document.addEventListener("pointerup", handlePointerUp);
    window.addEventListener("pointerup", releasePressLater);
    window.addEventListener("pointercancel", releasePressLater);
    window.addEventListener("touchend", releasePressLater);
    window.addEventListener("scroll", schedule, true);
    window.addEventListener("resize", schedule);
    vv?.addEventListener("resize", schedule);
    vv?.addEventListener("scroll", schedule);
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
      window.removeEventListener("scroll", schedule, true);
      window.removeEventListener("resize", schedule);
      vv?.removeEventListener("resize", schedule);
      vv?.removeEventListener("scroll", schedule);
    };
  }, [clearPressReleaseTimer, containerRef]);

  if (!floating || typeof document === "undefined") return null;

  const beginPopoverPress = () => {
    clearPressReleaseTimer();
    pressingPopoverRef.current = true;
  };

  const activateDiscuss = () => {
    clearPressReleaseTimer();
    pressingPopoverRef.current = false;
    const { selection } = floating;
    if (containerRef.current) clearSelectionWithin(containerRef.current);
    setFloating(null);
    onDiscuss(selection);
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

  const handleDiscussClick = (event: ReactMouseEvent<HTMLButtonElement>) => {
    event.preventDefault();
    event.stopPropagation();
    activateDiscuss();
  };

  const primaryAction = {
    label: "Discuss",
    ariaLabel: "Discuss",
    title: "Discuss",
    dataAction: "discuss-overview-briefing",
    onMouseDown: handleGuardMouseDown,
    onClick: handleDiscussClick,
  };

  if (floating.placement.mode === "mobile-dock") {
    const bottomPx = floating.placement.bottomOffsetPx ?? 16;
    return createPortal(
      <div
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
        className="z-50"
      >
        <SelectionToolbarPopover
          testId="overview-briefing-selection-menu"
          primaryAction={primaryAction}
          mobileQuote={floating.selection.quote}
          onDismissMobile={dismissSelection}
          onGuardDismissMouseDown={handleGuardMouseDown}
        />
      </div>,
      document.body,
    );
  }

  return createPortal(
    <div
      data-popover-mode="floating"
      style={{
        position: "fixed",
        left: `${floating.placement.left ?? 0}px`,
        top: `${floating.placement.top ?? 0}px`,
        transform: floating.placement.placeBelow ? "translate(-50%, 0)" : "translate(-50%, -100%)",
      }}
      className="z-40 flex items-center"
    >
      <SelectionToolbarPopover
        testId="overview-briefing-selection-menu"
        primaryAction={primaryAction}
      />
    </div>,
    document.body,
  );
}

/** The pages a part draws on, each a chip that opens its page; one the reader's tree does not hold is not drawn. */
function PageChips({ ids, title, onOpen }: { ids: readonly string[]; title: (pageId: string) => string | null;
  onOpen: (pageId: string) => void }) {
  const known = ids.flatMap((pageId) => { const name = title(pageId); return name ? [{ pageId, name }] : []; });
  if (known.length === 0) return null;
  return (
    <span className="flex min-w-0 flex-wrap gap-1.5">
      {known.map(({ pageId, name }) => (
        <button key={pageId} type="button" onClick={() => onOpen(pageId)} data-testid="overview-briefing-page"
          className="inline-flex max-w-full items-center gap-1 rounded-full bg-foreground/[0.06] px-2 py-0.5 text-[12.5px] text-muted-foreground hover:bg-foreground/[0.1] hover:text-foreground">
          <FileText className="size-3 shrink-0" aria-hidden="true" /><span className="truncate">{name}</span>
        </button>
      ))}
    </span>
  );
}

/**
 * Right-hand rail card for the briefing's suggested actions, lifted once from the freshest written stretch so
 * they are never repeated across 24h, 7d, 30d, and year stretches. Selecting text inside any item pops up Discuss.
 */
export function OverviewSuggestedActionsCard({ suggestedActions, title, onOpen }: {
  suggestedActions: OverviewSuggestedActions;
  title: (pageId: string) => string | null;
  onOpen: (pageId: string) => void;
}) {
  return (
    <div
      className="w-full rounded-2xl bg-foreground/[0.035] px-4 py-3"
      data-testid="overview-briefing-calls"
      data-briefing-window-label={suggestedActions.windowLabel}
    >
      <ul className="min-w-0 divide-y divide-foreground/10">
        {suggestedActions.calls.map((call, index) => (
          <li
            key={index}
            className="min-w-0 py-2.5 first:pt-0.5 last:pb-0.5"
            data-briefing-selectable="true"
            data-briefing-part="call"
            data-briefing-label={call.title}
            data-briefing-pages={call.pages.join(",")}
          >
            <div className="flex min-w-0 flex-wrap items-center gap-2">
              <b className="min-w-0 text-[15px] font-bold [overflow-wrap:anywhere]">{call.title}</b>
              <span className={statusChipClass(call.urgency === "now" ? "attention" : "settled")}>
                {call.urgency === "now" ? "Now" : "Soon"}
              </span>
            </div>
            {call.text && <p className="mt-0.5 text-[14px] leading-relaxed [overflow-wrap:anywhere]">{call.text}</p>}
            <div className="mt-1.5"><PageChips ids={call.pages} title={title} onOpen={onOpen} /></div>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Briefing({ briefing, windowLabel, title, onOpen }: { briefing: PageBriefing; windowLabel: string;
  title: (pageId: string) => string | null; onOpen: (pageId: string) => void }) {
  const chips = (ids: readonly string[]) => <PageChips ids={ids} title={title} onOpen={onOpen} />;
  return (
    <div className="flex min-w-0 flex-col gap-3" data-testid="overview-briefing-body" data-briefing-window-label={windowLabel}>
      {briefing.lead && (
        <p className="rounded-2xl bg-foreground/[0.045] px-4 py-3 text-[15.5px] leading-relaxed font-medium [overflow-wrap:anywhere]"
          data-testid="overview-briefing-lead" data-briefing-selectable="true" data-briefing-part="lead">{briefing.lead}</p>
      )}
      {briefing.items.map((item, index) => (
        <article key={index} className="flex min-w-0 gap-3" data-testid="overview-briefing-item" data-tone={item.tone}
          data-briefing-selectable="true" data-briefing-part="item" data-briefing-label={item.topic}
          data-briefing-pages={item.pages.join(",")}>
          <span className={cn("w-[3px] shrink-0 self-stretch rounded-full bg-current", BRIEFING_TONE[item.tone].ink)} role="img"
            aria-label={BRIEFING_TONE[item.tone].word} />
          <div className="min-w-0 flex-1">
            <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
              <h3 className="min-w-0 text-[15px] font-extrabold tracking-tight [overflow-wrap:anywhere]">{item.topic}</h3>
              {item.figures.map((figure) => (
                <span key={figure} className="rounded-full bg-foreground/[0.07] px-2 py-0.5 text-[12px] font-bold whitespace-nowrap tabular-nums"
                  data-testid="overview-briefing-figure">{figure}</span>
              ))}
            </div>
            {item.body.split(/\n{2,}/u).map((paragraph, at) => (
              <p key={at} className="mt-1 text-[14.5px] leading-relaxed [overflow-wrap:anywhere]">{paragraph}</p>
            ))}
            <div className="mt-1.5">{chips(item.pages)}</div>
          </div>
        </article>
      ))}
      {briefing.notes.length > 0 && (
        <ul className="min-w-0 divide-y divide-foreground/10" data-testid="overview-briefing-notes">
          {briefing.notes.map((note, index) => (
            <li key={index} className="flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-1 py-1.5 text-[14px] leading-snug"
              data-briefing-selectable="true" data-briefing-part="note" data-briefing-label={note.label ?? ""}
              data-briefing-pages={note.pages.join(",")}>
              {note.label && <b className="shrink-0 font-bold">{note.label}</b>}
              <span className="min-w-0 flex-1 basis-64 [overflow-wrap:anywhere]">{note.text}</span>
              {chips(note.pages)}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** The pages a briefing was written from, each opening its page. */
function BriefingPages({ pages, onOpen }: { pages: readonly PageBriefingPage[]; onOpen: (pageId: string) => void }) {
  const [open, setOpen] = useState(false);
  if (pages.length === 0) return null;
  return (
    <div className="mt-2">
      <button type="button" aria-expanded={open} onClick={() => setOpen((shown) => !shown)} data-testid="overview-briefing-pages"
        className="-ml-1 flex items-center gap-1 rounded-md px-1 py-0.5 text-[12.5px] text-muted-foreground hover:bg-foreground/[0.045]">
        <ChevronRight className={cn("size-3.5 transition-transform", open && "rotate-90")} aria-hidden="true" />
        Written from {pages.length} {pages.length === 1 ? "page" : "pages"} that changed
      </button>
      {open && (
        <ul className="mt-1 columns-2 gap-x-6 text-[13px] max-md:columns-1">
          {pages.map((page) => (
            <li key={page.pageId} className="break-inside-avoid">
              <button type="button" onClick={() => onOpen(page.pageId)}
                className="flex w-full min-w-0 items-center gap-1.5 rounded-md px-1 py-0.5 text-left hover:bg-foreground/[0.045]">
                <FileText className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
                <span className="truncate">{page.title}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function StretchBriefing({ stretch, index, count, open, onToggle, scrollerRef, read, title, onOpen }: {
  stretch: OverviewWindow; index: number; count: number; open: boolean; onToggle: () => void;
  scrollerRef: RefObject<HTMLDivElement | null>; read: UseQueryResult<PageBriefingRead>;
  title: (pageId: string) => string | null; onOpen: (pageId: string) => void;
}) {
  const headingId = useId();
  const headerRef = useRef<HTMLDivElement | null>(null);
  const bodyRef = useRef<HTMLElement | null>(null);
  const topOffset = index * STRETCH_HEADER_HEIGHT;
  const bottomOffset = (count - 1 - index) * STRETCH_HEADER_HEIGHT;
  const data = read.data;
  const shown = data?.state === "written" ? data.briefing : undefined;
  const behind = data?.state === "written" ? data.behind : undefined;
  let waiting: ReactNode = null;
  const name = BRIEFING_WINDOW_NAME[stretch.key];
  if (!data) waiting = <ContentSkeleton label={`Loading the briefing of the ${name.toLowerCase()}`} lines={5} />;
  else if (data.state === "none") {
    waiting = <p className="text-sm text-muted-foreground">Nothing changed in the {name.toLowerCase()}.</p>;
  } else if (data.state === "writing") waiting = <ContentSkeleton label={`Writing the briefing of the ${name.toLowerCase()}`} lines={6} />;
  else if (data.state === "unwritten") {
    waiting = (
      <p className="text-sm text-muted-foreground">
        This briefing could not be written just now: no Agent&apos;s machine took it, or the one that did failed.
        It is tried again later.
      </p>
    );
  }
  // Every stretch runs up to now, so each says as of when it is told.
  const asOf = shown ? formatBriefingAsOf(shown.writtenAt) : null;
  const scrollToStretch = () => {
    const scroller = scrollerRef.current;
    const body = bodyRef.current;
    if (!scroller || !body) return;
    const delta = body.getBoundingClientRect().top - (scroller.getBoundingClientRect().top + topOffset + STRETCH_HEADER_HEIGHT);
    scroller.scrollTo({ top: Math.max(0, scroller.scrollTop + delta) });
  };
  const handleToggle = () => {
    const header = headerRef.current;
    const body = bodyRef.current;
    if (!header || !body) { onToggle(); return; }
    const headerBox = header.getBoundingClientRect();
    const bodyBox = body.getBoundingClientRect();
    // Because header is sticky and body stays in normal flow immediately after it, comparing their edges tells
    // whether this heading is currently docked at the bottom or pinned at the top without any scroll listener.
    const dockedBottom = bodyBox.top > headerBox.bottom + 2;
    const scrolledPastTop = bodyBox.top < headerBox.bottom - 2;
    const bodyOffScreenAbove = scrolledPastTop && bodyBox.bottom <= headerBox.bottom + 8;
    if (!open) {
      onToggle();
      if (dockedBottom || scrolledPastTop) requestAnimationFrame(scrollToStretch);
      return;
    }
    if (dockedBottom || bodyOffScreenAbove) {
      scrollToStretch();
      return;
    }
    onToggle();
    if (scrolledPastTop) requestAnimationFrame(scrollToStretch);
  };
  const state = data?.state ?? (open ? "loading" : "closed");
  return (
    <>
      <div ref={headerRef} data-testid="overview-briefing" data-window={stretch.key} data-state={state} data-behind={behind}
        className={cn("sticky z-10 -mx-1 flex h-11 w-[calc(100%+0.5rem)] items-center bg-[var(--app-panel-paper,var(--background))]",
          index > 0 && "border-t border-foreground/10")}
        style={{ top: topOffset, bottom: bottomOffset }}>
        <button type="button" aria-expanded={open} onClick={handleToggle}
          className="flex w-full min-w-0 items-center gap-1.5 rounded-md px-1 py-1.5 text-left hover:bg-foreground/[0.045]">
          <ChevronRight className={cn("size-4 shrink-0 text-muted-foreground transition-transform", open && "rotate-90")} aria-hidden="true" />
          <h2 id={headingId} className="shrink-0 text-[15px] font-extrabold tracking-tight whitespace-nowrap">{name}</h2>
          {data?.state === "writing" && <span className="min-w-0 truncate text-[12.5px] text-muted-foreground">being written…</span>}
          {asOf && (
            <span className="min-w-0 truncate text-[12.5px] text-muted-foreground" data-testid="overview-briefing-as-of">
              {asOf}{behind === "writing" && " · being updated…"}
            </span>
          )}
        </button>
      </div>
      <section ref={bodyRef} aria-labelledby={headingId} data-testid="overview-briefing-panel" data-window={stretch.key}
        className={open ? "min-w-0 pb-4" : "h-0"}>
        {open && (
          <>
            {waiting}
            {shown && <Briefing briefing={shown} windowLabel={name} title={title} onOpen={onOpen} />}
            <BriefingPages pages={data?.state === "written" ? data.briefing.pages : data && data.state !== "none" ? data.pages : []} onOpen={onOpen} />
          </>
        )}
      </section>
    </>
  );
}

export function OverviewBriefings({ windows, opened, onToggle, reads, title, onOpenSection, scrollerRef }: {
  windows: readonly OverviewWindow[];
  opened: ReadonlySet<string>;
  onToggle: (key: OverviewWindow["key"]) => void;
  reads: readonly UseQueryResult<PageBriefingRead>[];
  title: (pageId: string) => string | null;
  onOpenSection: (pageId: string, blockId: string | null) => void;
  scrollerRef: RefObject<HTMLDivElement | null>;
}) {
  return (
    <div className="min-w-0" data-testid="overview-briefings">
      {windows.map((stretch, index) => (
        <StretchBriefing key={stretch.key} stretch={stretch} index={index} count={windows.length}
          open={opened.has(stretch.key)} scrollerRef={scrollerRef} read={reads[index]!}
          title={title} onOpen={(pageId) => onOpenSection(pageId, null)}
          onToggle={() => onToggle(stretch.key)} />
      ))}
    </div>
  );
}
