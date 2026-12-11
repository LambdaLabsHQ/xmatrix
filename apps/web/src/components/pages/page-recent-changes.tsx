"use client";

import { useMemo, useState } from "react";
import { useInfiniteQuery } from "@tanstack/react-query";
import { ArrowUpRight, ChevronDown, ChevronRight, ChevronUp, History, List, PanelRight, X } from "lucide-react";
import { pageAuthorLabel, type PageAuthor, type PageRecentChangeEntry } from "@xmatrix/protocol";
import { DocumentDetailsDrawerFrame } from "@/components/document/document-details-drawer";
import { Face } from "@/components/dashboard/face";
import {
  MemoryChangeResultBanner,
  MemoryDiffLine,
  MemoryDiffStats,
} from "@/components/dashboard/memory-diff-lines";
import { formatRelativeAge } from "@/components/dashboard/time-display";
import { actionClass } from "@/components/ui/action-tone";
import { useAuth } from "@/lib/auth-context";
import { pageApi } from "@/lib/pages/page-client";
import { xmatrixQueryKeys } from "@/lib/query/query-keys";
import { cn } from "@/lib/utils";
import {
  INITIAL_VISIBLE_GLIMPSES_PER_ENTRY,
  flattenRecentChangeStops,
  groupRecentChangeSections,
  partitionRecentChanges,
  sliceRecentChangeSections,
  type RecentChangeSectionGroup,
  type RecentChangeStop,
} from "./page-recent-changes-model";

const PAGE_RECENT_CHANGES_LIMIT = 12;

export function pageRecentChangesQueryKey(
  userId: string | null,
  spaceId: string,
  pageId: string,
  headRevision?: number | null,
) {
  return xmatrixQueryKeys.domain(
    { userId: userId ?? "anonymous" },
    "page-recent-changes",
    [spaceId, pageId, headRevision ?? 0],
  );
}

/** Single-page prefetch query matching the first page of `useInfiniteQuery`. */
export function pageRecentChangesPrefetchOptions(
  userId: string | null,
  spaceId: string,
  pageId: string,
  token: string,
  headRevision?: number | null,
) {
  return {
    queryKey: pageRecentChangesQueryKey(userId, spaceId, pageId, headRevision),
    initialPageParam: undefined as number | undefined,
    staleTime: 30_000,
    queryFn: ({ pageParam, signal }: { pageParam: number | undefined; signal: AbortSignal }) =>
      pageApi.recentChanges(
        spaceId,
        pageId,
        token,
        { limit: PAGE_RECENT_CHANGES_LIMIT, ...(typeof pageParam === "number" ? { before: pageParam } : {}) },
        signal,
      ),
  };
}

export interface PageRecentChangesFeedState {
  readonly entries: readonly PageRecentChangeEntry[];
  readonly stops: readonly RecentChangeStop[];
  readonly unread: readonly PageRecentChangeEntry[];
  readonly earlier: readonly PageRecentChangeEntry[];
  readonly effectiveHead: number | null;
  readonly isLoading: boolean;
  readonly isError: boolean;
  readonly hasNextPage: boolean;
  readonly isFetchingNextPage: boolean;
  readonly fetchNextPage: () => Promise<unknown>;
  readonly refetch: () => Promise<unknown>;
}

/** Shared infinite recent-changes query powering both the in-document bar and the vertical list rail. */
export function usePageRecentChangesFeed({
  enabled,
  spaceId,
  pageId,
  token,
  headRevision,
  sinceRevision,
}: {
  readonly enabled: boolean;
  readonly spaceId: string | null;
  readonly pageId: string | null;
  readonly token: string;
  readonly headRevision: number | null;
  readonly sinceRevision: number | null;
}): PageRecentChangesFeedState {
  const { user } = useAuth();
  const userId = user?.id ?? null;

  const feed = useInfiniteQuery({
    ...pageRecentChangesPrefetchOptions(userId, spaceId ?? "", pageId ?? "", token, headRevision),
    enabled: Boolean(enabled && spaceId && pageId && token),
    getNextPageParam: (lastPage) => (lastPage.hasMore && lastPage.nextBeforeRevision ? lastPage.nextBeforeRevision : undefined),
  });

  const entries = useMemo(() => {
    const pages = feed.data?.pages ?? [];
    const seen = new Set<number>();
    const out: PageRecentChangeEntry[] = [];
    for (const page of pages) {
      if (!Array.isArray(page?.entries)) continue;
      for (const entry of page.entries) {
        if (seen.has(entry.revision)) continue;
        seen.add(entry.revision);
        out.push(entry);
      }
    }
    return out;
  }, [feed.data?.pages]);

  const { unread, earlier } = useMemo(
    () => partitionRecentChanges(entries, sinceRevision),
    [entries, sinceRevision],
  );
  const stops = useMemo(
    () => flattenRecentChangeStops(entries, sinceRevision),
    [entries, sinceRevision],
  );
  const effectiveHead = feed.data?.pages[0]?.headRevision ?? headRevision;

  return {
    entries,
    stops,
    unread,
    earlier,
    effectiveHead,
    isLoading: feed.isLoading,
    isError: feed.isError,
    hasNextPage: Boolean(feed.hasNextPage),
    isFetchingNextPage: feed.isFetchingNextPage,
    fetchNextPage: () => feed.fetchNextPage(),
    refetch: () => feed.refetch(),
  };
}

function formatFullTimestamp(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZoneName: "short",
  });
}

function revisionKindLabel(kind: PageRecentChangeEntry["kind"]): string | null {
  if (kind === "restore") return "Restored";
  if (kind === "accepted") return "Accepted";
  return null;
}

function AuthorFaces({ authors }: { readonly authors: readonly PageAuthor[] }) {
  const shown = authors.slice(0, 2);
  if (shown.length === 0) return null;
  const multi = shown.length > 1;
  return (
    <span className={cn("inline-flex shrink-0 items-center", multi && "-space-x-1")}>
      {shown.map((author) => (
        <Face
          key={`${author.kind}:${author.id}`}
          of={author.kind === "agent"
            ? { kind: "agent", id: author.id, name: author.label }
            : { kind: "user", id: author.id, name: author.label }}
          size="xs"
          glass={false}
          showKindBadge={false}
          className={cn(
            "rounded-full",
            multi && "ring-[1.5px] ring-[var(--app-panel-paper,var(--background))]",
          )}
        />
      ))}
    </span>
  );
}

function authorSummary(authors: readonly PageAuthor[]): string {
  if (authors.length === 0) return "Someone";
  const labels = [...new Set(authors.map(pageAuthorLabel).filter(Boolean))];
  if (labels.length === 0) return "Someone";
  return labels.length > 2 ? `${labels.slice(0, 2).join(", ")} +${labels.length - 2}` : labels.join(", ");
}

function isInteractiveTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return Boolean(target.closest("button, a, input, textarea, select, [role='button']"));
}

function hasTextSelection(): boolean {
  const selection = typeof window !== "undefined" ? window.getSelection() : null;
  return Boolean(selection && !selection.isCollapsed && selection.toString().trim().length > 0);
}

/**
 * Compact 1-line pure-paper bar inside the live document (Telegram in-chat search style):
 * lets the reader stay inside the real document, step up/down through every recent change,
 * or toggle the vertical change list without leaving or replacing the document.
 */
export function PageRecentChangesBar({
  feed,
  activeIndex,
  listOpen,
  phone,
  onStep,
  onToggleList,
  onClose,
}: {
  readonly feed: PageRecentChangesFeedState;
  readonly activeIndex: number;
  readonly listOpen: boolean;
  readonly phone: boolean;
  readonly onStep: (delta: -1 | 1) => void;
  readonly onToggleList: () => void;
  readonly onClose: () => void;
}) {
  const total = feed.stops.length;
  const clampedIndex = total > 0 ? Math.min(Math.max(activeIndex, 0), total - 1) : 0;
  const activeStop = total > 0 ? feed.stops[clampedIndex] ?? null : null;
  const relativeAge = activeStop ? formatRelativeAge(activeStop.createdAt) ?? "" : "";

  return (
    <div
      data-testid="page-recent-changes-bar"
      role="region"
      aria-label="Recent changes navigation"
      className={cn(
        "sticky top-0 z-20 shrink-0 border-b border-border/55 bg-[var(--app-panel-paper,var(--background))] text-[12.5px]",
        phone ? "px-[var(--mobile-content-inset,1.5rem)] py-1.5" : "px-[var(--app-doc-inset,3rem)] py-1.5",
      )}
    >
      <div className="mx-auto w-full max-w-[var(--app-doc-max-width,48rem)]">
        <div className="flex min-w-0 items-center gap-2">
        {feed.isLoading ? (
          <div className="flex min-w-0 flex-1 items-center gap-2" data-testid="page-recent-changes-bar-loading">
            <span className="app-skeleton-bar h-3.5 w-12" />
            <span className="app-skeleton-bar h-3.5 w-32" />
          </div>
        ) : activeStop ? (
          <button
            type="button"
            onClick={onToggleList}
            className="flex min-w-0 flex-1 cursor-pointer items-center gap-1.5 text-left transition-opacity hover:opacity-85"
            title="Show recent changes list"
          >
            {activeStop.unread && (
              <span
                aria-label="New since your last visit"
                data-testid="page-recent-changes-bar-unread"
                className="size-[6px] shrink-0 rounded-full bg-[var(--m-ink-attention,var(--accent))]"
              />
            )}
            <span
              data-testid="page-recent-changes-counter"
              className="shrink-0 font-[640] text-foreground tabular-nums"
            >
              {clampedIndex + 1}/{total}
            </span>
            <span className="min-w-0 truncate text-muted-foreground">
              <span className="font-[540] text-foreground/90">
                {activeStop.section || "Top of page"}
              </span>
              {!phone && (
                <>
                  {" · "}
                  <span>{authorSummary(activeStop.authors)}</span>
                </>
              )}
              {relativeAge && (
                <>
                  {" · "}
                  <span className="tabular-nums">{relativeAge}</span>
                </>
              )}
            </span>
            {!phone && (
              <MemoryDiffStats
                added={activeStop.addedLines}
                removed={activeStop.removedLines}
                className="shrink-0"
              />
            )}
          </button>
        ) : (
          <span className="min-w-0 flex-1 truncate text-muted-foreground">
            {feed.isError ? "Couldn't load recent changes" : "No recent edits recorded"}
          </span>
        )}

        <div className="flex shrink-0 items-center gap-0.5">
          <button
            type="button"
            data-testid="page-recent-changes-prev"
            aria-label="Newer change"
            title="Newer change"
            disabled={total <= 1}
            onClick={() => onStep(-1)}
            className={actionClass({ variant: "quiet", size: "icon-sm" }, "cursor-pointer")}
          >
            <ChevronUp className="size-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            data-testid="page-recent-changes-next"
            aria-label="Older change"
            title="Older change"
            disabled={total <= 1}
            onClick={() => onStep(1)}
            className={actionClass({ variant: "quiet", size: "icon-sm" }, "cursor-pointer")}
          >
            <ChevronDown className="size-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            data-testid="page-recent-changes-list-toggle"
            aria-label={listOpen ? "Hide changes list" : "Show changes list"}
            aria-pressed={listOpen}
            title={listOpen ? "Hide changes list" : "Show changes list"}
            onClick={onToggleList}
            className={cn(
              "inline-flex h-7 cursor-pointer items-center gap-1 rounded-[6px] px-2 text-[12px] font-[560] transition-colors",
              listOpen
                ? "bg-foreground/[0.085] text-foreground"
                : "text-muted-foreground hover:bg-foreground/[0.06] hover:text-foreground",
            )}
          >
            <List className="size-3.5" aria-hidden="true" />
            {!phone && <span>List</span>}
          </button>
          <button
            type="button"
            data-testid="page-recent-changes-close"
            aria-label="Close recent changes navigation"
            title="Close"
            onClick={onClose}
            className={actionClass({ variant: "quiet", size: "icon-sm" }, "cursor-pointer")}
          >
            <X className="size-3.5" aria-hidden="true" />
          </button>
        </div>
        </div>
        {!listOpen && activeStop?.previewGlimpse && (
          <div className="mt-1 line-clamp-2" data-testid="page-recent-changes-bar-diff">
            <MemoryDiffLine glimpse={activeStop.previewGlimpse} />
          </div>
        )}
      </div>
    </div>
  );
}

function SectionChangeSlice({
  group,
  active,
  onSelect,
}: {
  readonly group: RecentChangeSectionGroup;
  readonly active: boolean;
  readonly onSelect: () => void;
}) {
  const sectionLabel = group.section || "Top of page";
  return (
    <div
      data-testid="page-recent-change-section"
      data-block-id={group.blockId}
      data-active={active ? "true" : undefined}
      onClick={(event) => {
        if (isInteractiveTarget(event.target) || hasTextSelection()) return;
        onSelect();
      }}
      className={cn(
        "group/section -mx-2 cursor-pointer rounded-[8px] px-2 py-1.5 transition-colors",
        active ? "bg-foreground/[0.055]" : "hover:bg-foreground/[0.03]",
      )}
    >
      <div className="mb-1 flex items-center gap-1 text-[12px] text-muted-foreground">
        <button
          type="button"
          onClick={onSelect}
          className="inline-flex min-w-0 items-center gap-1 text-left font-[580] text-muted-foreground transition-colors hover:text-foreground"
        >
          <ChevronRight className="size-3 shrink-0 opacity-65" aria-hidden="true" />
          <span className="truncate">{sectionLabel}</span>
        </button>
        <span className="ml-auto inline-flex shrink-0 items-center gap-0.5 text-[11px] opacity-0 transition-opacity group-hover/section:opacity-80">
          <ArrowUpRight className="size-3" aria-hidden="true" />
        </span>
      </div>
      <div className="space-y-0.5">
        {group.glimpses.map((glimpse, idx) => (
          <MemoryDiffLine key={`${group.blockId}-${idx}`} glimpse={glimpse} />
        ))}
      </div>
    </div>
  );
}

interface RecentChangeNavigationProps {
  readonly activeStopId: string | null;
  readonly conversationName: (conversationId: string) => string | null;
  readonly onSelectStop: (stopId: string) => void;
  readonly onInspectRevision: (revision: number) => void;
  readonly onOpenConversation: (conversationId: string) => void;
}

function RecentChangeRow({
  entry,
  unread,
  activeStopId,
  conversationName,
  onSelectStop,
  onInspectRevision,
  onOpenConversation,
}: RecentChangeNavigationProps & {
  readonly entry: PageRecentChangeEntry;
  readonly unread: boolean;
}) {
  const [expanded, setExpanded] = useState(false);
  const groups = useMemo(() => groupRecentChangeSections(entry.glimpses), [entry.glimpses]);
  const sliced = useMemo(
    () => (expanded ? { visible: groups, hiddenCount: 0 } : sliceRecentChangeSections(groups, INITIAL_VISIBLE_GLIMPSES_PER_ENTRY)),
    [expanded, groups],
  );
  const relativeAge = formatRelativeAge(entry.createdAt) ?? "";
  const fullTimestamp = formatFullTimestamp(entry.createdAt);
  const kindLabel = revisionKindLabel(entry.kind);
  const linkedConversations = useMemo(
    () => entry.conversationIds
      .map((id) => ({ id, name: conversationName(id) }))
      .filter((item): item is { id: string; name: string } => Boolean(item.name)),
    [conversationName, entry.conversationIds],
  );
  const truncatedCount = entry.truncatedGlimpses ?? 0;

  return (
    <li
      data-testid="page-recent-change-item"
      data-revision={entry.revision}
      data-unread={unread ? "true" : undefined}
      className="border-b border-border/50 py-3 first:pt-1 last:border-b-0"
    >
      <div className="flex flex-wrap items-center gap-x-1.5 gap-y-1">
        {unread && (
          <span
            aria-label="New since your last visit"
            data-testid="page-recent-change-unread-dot"
            className="size-[6px] shrink-0 rounded-full bg-[var(--m-ink-attention,var(--accent))]"
          />
        )}
        <AuthorFaces authors={entry.authors} />
        <span className="min-w-0 truncate text-[12.5px] font-[620] text-foreground">
          {authorSummary(entry.authors)}
        </span>
        <time
          dateTime={entry.createdAt}
          title={fullTimestamp}
          className="shrink-0 text-[11.5px] text-muted-foreground tabular-nums"
        >
          {relativeAge}
        </time>
        <span className="shrink-0 text-[11px] text-muted-foreground/75 tabular-nums">
          r{entry.revision}
        </span>
        {kindLabel && (
          <span className="shrink-0 rounded-[4px] bg-foreground/[0.06] px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">
            {kindLabel}
          </span>
        )}
        <MemoryDiffStats added={entry.addedLines} removed={entry.removedLines} className="ml-auto" />
      </div>

      {entry.result && (
        <div className="mt-1.5">
          <MemoryChangeResultBanner result={entry.result} />
        </div>
      )}

      <div className="mt-1.5 space-y-1">
        {sliced.visible.length > 0 ? (
          sliced.visible.map((group, sectionIndex) => {
            const stopId = `${entry.revision}:${sectionIndex}`;
            return (
              <SectionChangeSlice
                key={stopId}
                group={group}
                active={activeStopId === stopId}
                onSelect={() => onSelectStop(stopId)}
              />
            );
          })
        ) : (
          <button
            type="button"
            onClick={() => onSelectStop(`${entry.revision}:0`)}
            className="block w-full cursor-pointer py-1 text-left text-[12px] text-muted-foreground transition-colors hover:text-foreground"
          >
            Formatting or minor edit
          </button>
        )}
      </div>

      {(sliced.hiddenCount > 0 || expanded || truncatedCount > 0 || linkedConversations.length > 0) && (
        <div className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11.5px] text-muted-foreground">
          {sliced.hiddenCount > 0 && (
            <button
              type="button"
              data-testid="page-recent-change-expand"
              onClick={() => setExpanded(true)}
              className="inline-flex cursor-pointer items-center gap-1 font-medium text-muted-foreground transition-colors hover:text-foreground"
            >
              <ChevronDown className="size-3" aria-hidden="true" />
              <span>+{sliced.hiddenCount} more</span>
            </button>
          )}
          {expanded && groups.reduce((sum, g) => sum + g.glimpses.length, 0) > INITIAL_VISIBLE_GLIMPSES_PER_ENTRY && (
            <button
              type="button"
              onClick={() => setExpanded(false)}
              className="cursor-pointer font-medium text-muted-foreground transition-colors hover:text-foreground"
            >
              Collapse
            </button>
          )}
          {truncatedCount > 0 && (
            <button
              type="button"
              onClick={() => onInspectRevision(entry.revision)}
              className="cursor-pointer text-muted-foreground transition-colors hover:text-foreground"
            >
              +{truncatedCount} in History
            </button>
          )}
          {linkedConversations.map((conv) => (
            <button
              key={conv.id}
              type="button"
              onClick={() => onOpenConversation(conv.id)}
              className="max-w-[12rem] cursor-pointer truncate text-left transition-colors hover:text-foreground hover:underline"
            >
              in {conv.name}
            </button>
          ))}
          <button
            type="button"
            data-testid="page-recent-change-history"
            onClick={() => onInspectRevision(entry.revision)}
            className="ml-auto inline-flex cursor-pointer items-center gap-1 opacity-75 transition-opacity hover:text-foreground hover:opacity-100"
          >
            <History className="size-3" aria-hidden="true" />
            <span>History</span>
          </button>
        </div>
      )}
    </li>
  );
}

function RecentChangesSkeleton() {
  return (
    <div className="space-y-4 py-2" data-testid="page-recent-changes-skeleton" aria-busy="true" aria-label="Loading recent changes">
      {[0, 1, 2].map((row) => (
        <div key={row} className="space-y-2 border-b border-border/40 pb-3.5 last:border-b-0">
          <div className="flex items-center gap-2">
            <span className="app-skeleton-circle size-4" />
            <span className="app-skeleton-bar h-3 w-20" />
            <span className="app-skeleton-bar ml-auto h-3 w-10" />
          </div>
          <span className="app-skeleton-bar block h-3 w-24" />
          <span className="app-skeleton-bar block h-4 w-full" />
        </div>
      ))}
    </div>
  );
}

/**
 * Telegram-style vertical recent-changes list rendered alongside the live document on desktop (`xl+`
 * docked rail) and as a dismissible full-screen paper sheet on phones/narrow screens. Clicking any
 * change scrolls and highlights that exact passage inside the live document.
 */
export function PageRecentChangesRail({
  pageTitle,
  feed,
  activeStopId,
  overlayOpen,
  onCloseOverlay,
  onShowDetails,
  conversationName,
  onSelectStop,
  onInspectRevision,
  onOpenConversation,
}: RecentChangeNavigationProps & {
  readonly pageTitle: string;
  readonly feed: PageRecentChangesFeedState;
  readonly overlayOpen: boolean;
  readonly onCloseOverlay: () => void;
  readonly onShowDetails?: () => void;
}) {
  const { unread, earlier, entries, effectiveHead } = feed;
  const subtitle = unread.length > 0
    ? `${unread.length} new since your last visit`
    : effectiveHead
      ? `Newest first · r${effectiveHead}`
      : "Newest first";

  const handleSelectStop = (stopId: string) => {
    onSelectStop(stopId);
    if (overlayOpen) onCloseOverlay();
  };

  const body = (
    <div className="app-material-scroll-viewport min-h-0 flex-1 overflow-y-auto" data-testid="page-recent-changes">
      <div className={cn("app-material-scroll-content min-h-full px-4 pb-6", overlayOpen ? "pt-2" : "pt-[var(--app-band,3.25rem)]")}>
        {!overlayOpen && (
          <div className="mb-3 flex items-center justify-between gap-2 border-b border-border/55 pb-2">
            <div className="min-w-0">
              <h2 className="text-[13.5px] font-[680] text-foreground">Recent changes</h2>
              <p className="text-[11.5px] text-muted-foreground tabular-nums">{subtitle}</p>
            </div>
            {onShowDetails && (
              <button
                type="button"
                data-testid="page-recent-changes-show-details"
                onClick={onShowDetails}
                title="Show page details"
                className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-[6px] px-2 py-1 text-[11.5px] font-medium text-muted-foreground transition-colors hover:bg-foreground/[0.06] hover:text-foreground"
              >
                <PanelRight className="size-3.5" aria-hidden="true" />
                <span>Details</span>
              </button>
            )}
          </div>
        )}

        {feed.isLoading && <RecentChangesSkeleton />}

        {feed.isError && (
          <div className="py-4 text-sm text-muted-foreground" role="alert" data-testid="page-recent-changes-error">
            <p>Couldn&apos;t load recent changes.</p>
            <button
              type="button"
              onClick={() => void feed.refetch()}
              className="mt-2.5 cursor-pointer rounded-[6px] bg-foreground/[0.06] px-2.5 py-1 text-[12px] font-medium text-foreground hover:bg-foreground/[0.10]"
            >
              Retry
            </button>
          </div>
        )}

        {!feed.isLoading && !feed.isError && entries.length === 0 && (
          <p className="py-4 text-sm text-muted-foreground" data-testid="page-recent-changes-empty">
            No recorded edits yet.
          </p>
        )}

        {unread.length > 0 && (
          <ul data-testid="page-recent-changes-unread">
            {unread.map((entry) => (
              <RecentChangeRow
                key={entry.revision}
                entry={entry}
                unread
                activeStopId={activeStopId}
                conversationName={conversationName}
                onSelectStop={handleSelectStop}
                onInspectRevision={onInspectRevision}
                onOpenConversation={onOpenConversation}
              />
            ))}
          </ul>
        )}

        {unread.length > 0 && earlier.length > 0 && (
          <div
            data-testid="page-recent-changes-earlier-divider"
            className="my-2 flex items-center gap-2 text-[11px] font-medium text-muted-foreground"
          >
            <span>Earlier</span>
            <span className="h-px flex-1 bg-border/60" aria-hidden="true" />
          </div>
        )}

        {earlier.length > 0 && (
          <ul data-testid="page-recent-changes-earlier">
            {earlier.map((entry) => (
              <RecentChangeRow
                key={entry.revision}
                entry={entry}
                unread={false}
                activeStopId={activeStopId}
                conversationName={conversationName}
                onSelectStop={handleSelectStop}
                onInspectRevision={onInspectRevision}
                onOpenConversation={onOpenConversation}
              />
            ))}
          </ul>
        )}

        {feed.hasNextPage && (
          <div className="mt-3 flex justify-center">
            <button
              type="button"
              data-testid="page-recent-changes-load-more"
              disabled={feed.isFetchingNextPage}
              onClick={() => void feed.fetchNextPage()}
              className="cursor-pointer rounded-[7px] bg-foreground/[0.05] px-3 py-1.5 text-[12px] font-medium text-muted-foreground transition-colors hover:bg-foreground/[0.09] hover:text-foreground disabled:opacity-50"
            >
              {feed.isFetchingNextPage ? "Loading…" : "Load earlier changes"}
            </button>
          </div>
        )}
      </div>
    </div>
  );

  return (
    <DocumentDetailsDrawerFrame
      ariaLabel={`Recent changes on ${pageTitle}`}
      overlayAriaLabel={`Recent changes on ${pageTitle}`}
      testId="page-recent-changes-rail"
      overlayTitle="Recent changes"
      overlaySubtitle={subtitle}
      backLabel="Back to document"
      overlayOpen={overlayOpen}
      onCloseOverlay={onCloseOverlay}
    >
      {body}
    </DocumentDetailsDrawerFrame>
  );
}
