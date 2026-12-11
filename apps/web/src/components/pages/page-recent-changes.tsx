"use client";

import { useMemo, useState } from "react";
import { useInfiniteQuery } from "@tanstack/react-query";
import { ArrowUpRight, ChevronDown, ChevronRight, History } from "lucide-react";
import { pageAuthorLabel, type PageAuthor, type PageRecentChangeEntry } from "@xmatrix/protocol";
import { Face } from "@/components/dashboard/face";
import {
  MemoryChangeResultBanner,
  MemoryDiffLine,
  MemoryDiffStats,
} from "@/components/dashboard/memory-diff-lines";
import { formatRelativeAge } from "@/components/dashboard/time-display";
import { useAuth } from "@/lib/auth-context";
import { pageApi } from "@/lib/pages/page-client";
import { xmatrixQueryKeys } from "@/lib/query/query-keys";
import { cn } from "@/lib/utils";
import {
  INITIAL_VISIBLE_GLIMPSES_PER_ENTRY,
  groupRecentChangeSections,
  partitionRecentChanges,
  primaryJumpTargetForEntry,
  sliceRecentChangeSections,
  type RecentChangeSectionGroup,
} from "./page-recent-changes-model";

const PAGE_RECENT_CHANGES_LIMIT = 12;

export interface PageRecentChangeJumpTarget {
  readonly blockId: string;
  readonly focusTexts: readonly string[];
}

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

function SectionChangeSlice({
  group,
  onJump,
}: {
  readonly group: RecentChangeSectionGroup;
  readonly onJump: (target: PageRecentChangeJumpTarget) => void;
}) {
  const sectionLabel = group.section || "Top of page";
  const jump = () => onJump({ blockId: group.blockId, focusTexts: group.focusTexts });
  return (
    <div
      data-testid="page-recent-change-section"
      data-block-id={group.blockId}
      onClick={(event) => {
        if (isInteractiveTarget(event.target) || hasTextSelection()) return;
        jump();
      }}
      className="group/section -mx-2 cursor-pointer rounded-[8px] px-2 py-1.5 transition-colors hover:bg-foreground/[0.03]"
    >
      <div className="mb-1 flex items-center gap-1.5 text-[12px] text-muted-foreground">
        <button
          type="button"
          onClick={jump}
          className="inline-flex min-w-0 items-center gap-1 text-left font-[560] text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring"
        >
          <ChevronRight className="size-3 shrink-0 opacity-65" aria-hidden="true" />
          <span className="truncate">{sectionLabel}</span>
        </button>
        <span className="ml-auto inline-flex shrink-0 items-center gap-0.5 text-[11px] opacity-0 transition-opacity group-hover/section:opacity-80">
          <span>Jump</span>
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

function RecentChangeRow({
  entry,
  unread,
  conversationName,
  onJumpToChange,
  onInspectRevision,
  onOpenConversation,
}: {
  readonly entry: PageRecentChangeEntry;
  readonly unread: boolean;
  readonly conversationName: (conversationId: string) => string | null;
  readonly onJumpToChange: (target: PageRecentChangeJumpTarget) => void;
  readonly onInspectRevision: (revision: number) => void;
  readonly onOpenConversation: (conversationId: string) => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const groups = useMemo(() => groupRecentChangeSections(entry.glimpses), [entry.glimpses]);
  const sliced = useMemo(
    () => (expanded ? { visible: groups, hiddenCount: 0 } : sliceRecentChangeSections(groups, INITIAL_VISIBLE_GLIMPSES_PER_ENTRY)),
    [expanded, groups],
  );
  const primaryTarget = useMemo(() => primaryJumpTargetForEntry(groups), [groups]);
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
      className="group/item border-b border-border/50 py-3.5 first:pt-2 last:border-b-0"
    >
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        {unread && (
          <span
            aria-label="New since your last visit"
            data-testid="page-recent-change-unread-dot"
            className="size-[6px] shrink-0 rounded-full bg-[var(--m-ink-attention,var(--accent))]"
          />
        )}
        <AuthorFaces authors={entry.authors} />
        <span className="min-w-0 truncate text-[13px] font-[620] text-foreground">
          {authorSummary(entry.authors)}
        </span>
        <time
          dateTime={entry.createdAt}
          title={fullTimestamp}
          className="shrink-0 text-[12px] text-muted-foreground tabular-nums"
        >
          {relativeAge}
        </time>
        <span className="shrink-0 text-[11.5px] text-muted-foreground/80 tabular-nums">
          r{entry.revision}
        </span>
        {kindLabel && (
          <span className="shrink-0 rounded-[4px] bg-foreground/[0.06] px-1.5 py-0.5 text-[10.5px] font-medium text-muted-foreground">
            {kindLabel}
          </span>
        )}
        <div className="ml-auto flex shrink-0 items-center gap-2">
          <MemoryDiffStats added={entry.addedLines} removed={entry.removedLines} />
          <button
            type="button"
            data-testid="page-recent-change-open"
            onClick={() => onJumpToChange(primaryTarget)}
            className="inline-flex cursor-pointer items-center gap-0.5 rounded-[5px] px-1.5 py-0.5 text-[11.5px] font-medium text-muted-foreground transition-colors hover:bg-foreground/[0.06] hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring"
          >
            <span>Open</span>
            <ArrowUpRight className="size-3" aria-hidden="true" />
          </button>
        </div>
      </div>

      {entry.result && (
        <div className="mt-1.5">
          <MemoryChangeResultBanner result={entry.result} />
        </div>
      )}

      <div className="mt-2 space-y-1">
        {sliced.visible.length > 0 ? (
          sliced.visible.map((group) => (
            <SectionChangeSlice
              key={`${entry.revision}-${group.blockId}-${group.section}`}
              group={group}
              onJump={onJumpToChange}
            />
          ))
        ) : (
          <button
            type="button"
            onClick={() => onJumpToChange(primaryTarget)}
            className="block w-full cursor-pointer py-1 text-left text-[12.5px] text-muted-foreground transition-colors hover:text-foreground"
          >
            Formatting or minor edit — open document
          </button>
        )}
      </div>

      {(sliced.hiddenCount > 0 || expanded || truncatedCount > 0 || linkedConversations.length > 0) && (
        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11.5px] text-muted-foreground">
          {sliced.hiddenCount > 0 && (
            <button
              type="button"
              data-testid="page-recent-change-expand"
              onClick={() => setExpanded(true)}
              className="inline-flex cursor-pointer items-center gap-1 font-medium text-muted-foreground transition-colors hover:text-foreground"
            >
              <ChevronDown className="size-3" aria-hidden="true" />
              <span>Show {sliced.hiddenCount} more {sliced.hiddenCount === 1 ? "line" : "lines"}</span>
            </button>
          )}
          {expanded && groups.reduce((sum, g) => sum + g.glimpses.length, 0) > INITIAL_VISIBLE_GLIMPSES_PER_ENTRY && (
            <button
              type="button"
              onClick={() => setExpanded(false)}
              className="inline-flex cursor-pointer items-center gap-1 font-medium text-muted-foreground transition-colors hover:text-foreground"
            >
              <span>Collapse lines</span>
            </button>
          )}
          {truncatedCount > 0 && (
            <button
              type="button"
              onClick={() => onInspectRevision(entry.revision)}
              className="inline-flex cursor-pointer items-center gap-1 text-muted-foreground transition-colors hover:text-foreground"
            >
              <span>+{truncatedCount} more in History</span>
            </button>
          )}
          {linkedConversations.map((conv) => (
            <button
              key={conv.id}
              type="button"
              onClick={() => onOpenConversation(conv.id)}
              className="max-w-[16rem] cursor-pointer truncate text-left transition-colors hover:text-foreground hover:underline"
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
            <span>Full diff</span>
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
        <div key={row} className="space-y-2 border-b border-border/40 pb-4 last:border-b-0">
          <div className="flex items-center gap-2">
            <span className="app-skeleton-circle size-4" />
            <span className="app-skeleton-bar h-3.5 w-24" />
            <span className="app-skeleton-bar h-3 w-12" />
            <span className="app-skeleton-bar ml-auto h-3.5 w-10" />
          </div>
          <span className="app-skeleton-bar block h-3 w-32" />
          <span className="app-skeleton-bar block h-4 w-full" />
          <span className="app-skeleton-bar block h-4 w-4/5" />
        </div>
      ))}
    </div>
  );
}

/**
 * Vertical scannable list of recent revisions on a Memory page (opened by default when entering
 * a multi-revision page from `Memory -> Recent`). Clicking any change or section jumps directly
 * into the live full document scrolled and focused on that change.
 */
export function PageRecentChangesView({
  spaceId,
  pageId,
  pageTitle,
  headRevision,
  token,
  sinceRevision,
  conversationName,
  onJumpToChange,
  onOpenFullDocument,
  onInspectRevision,
  onOpenConversation,
}: {
  readonly spaceId: string;
  readonly pageId: string;
  readonly pageTitle: string;
  readonly headRevision: number | null;
  readonly token: string;
  readonly sinceRevision: number | null;
  readonly conversationName: (conversationId: string) => string | null;
  readonly onJumpToChange: (target: PageRecentChangeJumpTarget) => void;
  readonly onOpenFullDocument: () => void;
  readonly onInspectRevision: (revision: number) => void;
  readonly onOpenConversation: (conversationId: string) => void;
}) {
  const { user } = useAuth();
  const userId = user?.id ?? null;

  const feed = useInfiniteQuery({
    ...pageRecentChangesPrefetchOptions(userId, spaceId, pageId, token, headRevision),
    enabled: Boolean(spaceId && pageId && token),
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

  const effectiveHead = feed.data?.pages[0]?.headRevision ?? headRevision;

  return (
    <section
      data-testid="page-recent-changes"
      aria-label={`Recent changes on ${pageTitle}`}
      className="min-h-[50vh] pb-8"
    >
      <div className="mb-2 flex items-baseline justify-between gap-2 border-b border-border/50 pb-2">
        <h2 className="text-[14px] font-[660] tracking-[-0.01em] text-foreground">
          Recent changes
        </h2>
        <p className="text-[12px] text-muted-foreground tabular-nums">
          {unread.length > 0
            ? `${unread.length} new since your last visit`
            : effectiveHead
              ? `r${effectiveHead}`
              : "Newest first"}
        </p>
      </div>

      {feed.isLoading && <RecentChangesSkeleton />}

      {feed.isError && (
        <div className="py-6 text-sm text-muted-foreground" role="alert" data-testid="page-recent-changes-error">
          <p>Couldn&apos;t load recent changes for this page.</p>
          <div className="mt-3 flex items-center gap-2">
            <button
              type="button"
              onClick={() => void feed.refetch()}
              className="cursor-pointer rounded-[7px] bg-foreground/[0.06] px-3 py-1.5 text-[12.5px] font-medium text-foreground hover:bg-foreground/[0.10]"
            >
              Retry
            </button>
            <button
              type="button"
              onClick={onOpenFullDocument}
              className="cursor-pointer rounded-[7px] px-3 py-1.5 text-[12.5px] font-medium text-muted-foreground hover:bg-foreground/[0.05] hover:text-foreground"
            >
              Open full document
            </button>
          </div>
        </div>
      )}

      {!feed.isLoading && !feed.isError && entries.length === 0 && (
        <div className="py-6 text-sm text-muted-foreground" data-testid="page-recent-changes-empty">
          <p>No recorded edits yet.</p>
          <button
            type="button"
            onClick={onOpenFullDocument}
            className="mt-2.5 cursor-pointer rounded-[7px] bg-foreground/[0.06] px-3 py-1.5 text-[12.5px] font-medium text-foreground hover:bg-foreground/[0.10]"
          >
            Open full document
          </button>
        </div>
      )}

      {unread.length > 0 && (
        <ul data-testid="page-recent-changes-unread" className="divide-y-0">
          {unread.map((entry) => (
            <RecentChangeRow
              key={entry.revision}
              entry={entry}
              unread
              conversationName={conversationName}
              onJumpToChange={onJumpToChange}
              onInspectRevision={onInspectRevision}
              onOpenConversation={onOpenConversation}
            />
          ))}
        </ul>
      )}

      {unread.length > 0 && earlier.length > 0 && (
        <div
          data-testid="page-recent-changes-earlier-divider"
          className="my-2 flex items-center gap-2 text-[11.5px] font-medium text-muted-foreground"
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
              conversationName={conversationName}
              onJumpToChange={onJumpToChange}
              onInspectRevision={onInspectRevision}
              onOpenConversation={onOpenConversation}
            />
          ))}
        </ul>
      )}

      {feed.hasNextPage && (
        <div className="mt-4 flex justify-center">
          <button
            type="button"
            data-testid="page-recent-changes-load-more"
            disabled={feed.isFetchingNextPage}
            onClick={() => void feed.fetchNextPage()}
            className="cursor-pointer rounded-[7px] bg-foreground/[0.05] px-3.5 py-1.5 text-[12.5px] font-medium text-muted-foreground transition-colors hover:bg-foreground/[0.09] hover:text-foreground disabled:opacity-50"
          >
            {feed.isFetchingNextPage ? "Loading earlier changes…" : "Load earlier changes"}
          </button>
        </div>
      )}
    </section>
  );
}
