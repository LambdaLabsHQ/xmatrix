"use client";

import { memo, useState, type ReactNode } from "react";
import { ChevronDown, ChevronRight, FileText, GitPullRequest, History, X } from "lucide-react";
import { statusChipClass, statusInkClass } from "@/components/ui/status-tone";
import { cn } from "@/lib/utils";
import { BlockAuthorGutter } from "./block-author-gutter";
import { blockAuthorsOfItems } from "./block-author-gutter-model";
import { PendingReviewsList } from "./conversation-activity-row";
import { usePageReferenceScope } from "./page-reference-chip";
import { DOCUMENT_COLUMN_CLASS_NAME } from "./row-frames";
import { prReviewBadgeCopy, type AutoFoldEntry, type ChangesSinceSummary } from "./timeline-auto-fold";
import type { TimelineItem } from "./workspace-shell-message-model";

type CompletedTaskEntry = Extract<AutoFoldEntry, { kind: "completed_task" }>;
type PrLifecycleEntry = Extract<AutoFoldEntry, { kind: "pr_lifecycle" }>;

/**
 * Top non-overlapping banner summarizing blocks added or edited while the
 * reader was away (`P0-3`). Clicking opens a jumpable list of changes.
 */
export const ChangesSinceBanner = memo(function ChangesSinceBanner({
  summary,
  compactLayout = false,
  onJumpToBlock,
  onDismiss,
}: {
  summary: ChangesSinceSummary;
  compactLayout?: boolean;
  onJumpToBlock: (blockId: string) => void;
  onDismiss?: () => void;
}) {
  const [open, setOpen] = useState(false);
  if (!summary.summaryLine || summary.totalCount === 0) return null;

  return (
    <div
      data-testid="changes-since-banner"
      className={cn(
        !compactLayout && DOCUMENT_COLUMN_CLASS_NAME,
        compactLayout ? "px-4" : "px-[var(--mobile-content-inset,1.75rem)] md:px-[var(--app-doc-inset,1.25rem)]",
        "py-1.5 text-xs",
      )}
    >
      <div className="flex items-center justify-between gap-2 rounded-md border border-border/60 bg-card/95 px-2.5 py-1.5">
        <button
          type="button"
          data-testid="changes-since-toggle"
          onClick={() => setOpen((current) => !current)}
          className="flex min-w-0 flex-1 items-center gap-1.5 text-left text-foreground/90 hover:text-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
          aria-expanded={open}
        >
          <History className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
          <span className="truncate font-medium">{summary.summaryLine}</span>
          {open ? (
            <ChevronDown className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
          ) : (
            <ChevronRight className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
          )}
        </button>
        {onDismiss ? (
          <button
            type="button"
            data-testid="changes-since-dismiss"
            onClick={onDismiss}
            aria-label="Dismiss changes since last visit"
            className="inline-flex size-5 shrink-0 items-center justify-center rounded text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
          >
            <X className="size-3.5" aria-hidden />
          </button>
        ) : null}
      </div>

      {open ? (
        <ul
          data-testid="changes-since-list"
          className="mt-1 max-h-56 divide-y divide-border/40 overflow-y-auto rounded-md border border-border/60 bg-card shadow-sm"
        >
          {summary.jumpList.map((entry) => (
            <li key={`${entry.kind}:${entry.blockId}`}>
              <button
                type="button"
                data-testid={`changes-since-jump-${entry.blockId}`}
                onClick={() => {
                  onJumpToBlock(entry.blockId);
                  setOpen(false);
                }}
                className="flex w-full items-center gap-2 px-2.5 py-1.5 text-left text-xs hover:bg-muted/40 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
              >
                <span
                  className={statusChipClass(entry.kind === "edited" ? "attention" : "secondary", "shrink-0")}
                >
                  {entry.kind === "edited" ? "Edited" : "New"}
                </span>
                <span className="shrink-0 font-medium text-foreground/85">{entry.author}</span>
                <span className="min-w-0 flex-1 truncate text-muted-foreground">{entry.lead}</span>
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
});

/** Quiet inline pill marking an added or edited block since the reader's last visit. */
export const BlockChangeBadge = memo(function BlockChangeBadge({
  kind,
}: {
  kind: "added" | "edited";
}) {
  return (
    <span
      data-testid="block-change-badge"
      data-block-change-kind={kind}
      className={statusChipClass(kind === "edited" ? "attention" : "secondary", "shrink-0")}
    >
      {kind === "edited" ? "Edited" : "New"}
    </span>
  );
});

/**
 * Single-line collapsed row for a completed task (Tier 1).
 * Clicking toggles full expansion of the request, hidden process items
 * ("收到", work blocks, `[result] Interrupted`), and final conclusion.
 */
export const CompletedTaskFoldRow = memo(function CompletedTaskFoldRow({
  entry,
  channelId,
  compactLayout = false,
  onToggle,
  renderItem,
}: {
  entry: CompletedTaskEntry;
  channelId?: string;
  compactLayout?: boolean;
  onToggle: (groupId: string) => void;
  renderItem: (item: TimelineItem) => ReactNode;
}) {
  const pageScope = usePageReferenceScope();
  const { summary, collapsed } = entry;
  const pageLink = summary.pageLink;
  const foldAuthors = blockAuthorsOfItems(entry.items);

  return (
    <div
      data-testid="completed-task-fold"
      data-auto-fold-id={entry.id}
      data-auto-fold-collapsed={collapsed ? "true" : "false"}
      className={cn(!compactLayout && DOCUMENT_COLUMN_CLASS_NAME, "group/row relative py-1")}
    >
      {!compactLayout && foldAuthors.length > 0 && (
        <BlockAuthorGutter
          authors={foldAuthors}
          visible
          timestamp={entry.conclusion.sentAt}
          meta={summary.durationLabel ? `${entry.items.length} blocks · ${summary.durationLabel}` : `${entry.items.length} blocks`}
          className="hidden @[850px]/doc-surface:inline-flex absolute right-[calc(100%-var(--app-doc-inset,1.25rem)+0.625rem)] @[960px]/doc-surface:right-[calc(100%-var(--app-doc-inset,1.25rem)+0.875rem)] top-[9px]"
        />
      )}
      <div className={compactLayout ? "px-4" : "px-[var(--mobile-content-inset,1.75rem)] md:px-[var(--app-doc-inset,1.25rem)]"}>
      <div className="-mx-2 flex items-center gap-1.5 rounded-md px-2 py-1 text-[12.5px] text-muted-foreground hover:bg-muted/35">
        <button
          type="button"
          data-testid="completed-task-fold-toggle"
          onClick={() => onToggle(entry.id)}
          aria-expanded={!collapsed}
          className="flex min-w-0 flex-1 items-center gap-1.5 text-left focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
        >
          {collapsed ? (
            <ChevronRight className="size-3.5 shrink-0 text-muted-foreground/80" aria-hidden />
          ) : (
            <ChevronDown className="size-3.5 shrink-0 text-muted-foreground/80" aria-hidden />
          )}
          <span className="min-w-0 max-w-[45%] truncate text-foreground/80">{summary.requestLead}</span>
          <span className="shrink-0 text-muted-foreground/60" aria-hidden>→</span>
          <span className="min-w-0 flex-1 truncate text-muted-foreground">{summary.conclusionLead}</span>
          {summary.actors.length > 0 ? (
            <span className="hidden shrink-0 text-[11.5px] text-muted-foreground/80 sm:inline">
              · {summary.actors.join(", ")}
            </span>
          ) : null}
          {summary.durationLabel ? (
            <span className="hidden shrink-0 text-[11.5px] tabular-nums text-muted-foreground/70 sm:inline">
              · {summary.durationLabel}
            </span>
          ) : null}
          {entry.processItems.length > 0 ? (
            <span className="shrink-0 text-[11px] text-muted-foreground/65">
              ({entry.items.length})
            </span>
          ) : null}
        </button>

        {pageLink && pageScope ? (
          <button
            type="button"
            data-testid="completed-task-page-link"
            onClick={() =>
              pageScope.onOpenPage(
                pageLink.pageId,
                null,
                channelId && entry.conclusion.messageId
                  ? { from: { channelId, messageId: entry.conclusion.messageId } }
                  : undefined,
              )
            }
            className="inline-flex shrink-0 items-center gap-1 rounded px-1.5 py-0.5 text-[11.5px] text-foreground/80 hover:bg-muted/60 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
          >
            <FileText className="size-3 shrink-0 text-muted-foreground" aria-hidden />
            <span className="max-w-[140px] truncate">
              {pageLink.section ? `见「${pageLink.section}」` : pageLink.title ?? "见页面"}
            </span>
          </button>
        ) : null}
      </div>
      </div>

      {!collapsed ? (
        <div
          data-testid="completed-task-fold-body"
          className={cn(
            "mt-1 border-l border-border/50 [&_.app-message-row]:pl-3",
            compactLayout ? "ml-4" : "ml-[var(--mobile-content-inset,1.75rem)] md:ml-[var(--app-doc-inset,1.25rem)]",
          )}
        >
          {entry.items.map((item) => (
            <div key={item.id}>{renderItem(item)}</div>
          ))}
        </div>
      ) : null}
    </div>
  );
});

/**
 * Single-line collapsed row for one PR's full lifecycle across non-contiguous
 * events (opened, CI, merged, closed, release train by PR# or merge commit SHA).
 */
export const PrLifecycleFoldRow = memo(function PrLifecycleFoldRow({
  entry,
  compactLayout = false,
  onToggle,
}: {
  entry: PrLifecycleEntry;
  compactLayout?: boolean;
  onToggle: (groupId: string) => void;
}) {
  const { ref, status, statusLabel, collapsed, items, needsAttention, reviewState, pendingReview, pendingReviews } = entry;
  const reviewBadge = prReviewBadgeCopy(reviewState, pendingReviews?.length ?? 0);
  const unfinished = pendingReview || status === "ci_failed";
  const iconTone = status === "ci_failed" ? "alert" : (needsAttention || pendingReview) ? "attention" : "settled";
  const statusTone = status === "ci_failed" ? "alert" : needsAttention ? "attention" : "settled";
  const prAuthors = blockAuthorsOfItems(items);
  const latestTimestamp = items[items.length - 1]?.sentAt;

  return (
    <div
      data-testid="pr-lifecycle-fold"
      data-auto-fold-id={entry.id}
      data-pr-status={status}
      data-pr-review-state={reviewState}
      data-pr-pending-count={pendingReviews && pendingReviews.length > 0 ? String(pendingReviews.length) : undefined}
      data-pr-unfinished={unfinished ? "true" : undefined}
      data-auto-fold-collapsed={collapsed ? "true" : "false"}
      className={cn(
        !compactLayout && DOCUMENT_COLUMN_CLASS_NAME,
        compactLayout ? "px-4" : "px-[var(--mobile-content-inset,1.75rem)] md:px-[var(--app-doc-inset,1.25rem)]",
        "group/row relative py-1",
      )}
    >
      {!compactLayout && prAuthors.length > 0 && (
        <BlockAuthorGutter
          authors={prAuthors}
          visible
          timestamp={latestTimestamp}
          meta={items.length > 1 ? `PR #${ref.number} · ${items.length} events` : `PR #${ref.number}`}
          className="hidden @[850px]/doc-surface:inline-flex absolute right-[calc(100%-var(--app-doc-inset,1.25rem)+0.625rem)] @[960px]/doc-surface:right-[calc(100%-var(--app-doc-inset,1.25rem)+0.875rem)] top-[9px]"
        />
      )}
      <div className="-mx-2 flex items-center gap-2 rounded-md px-2 py-1 text-[12.5px] text-muted-foreground hover:bg-muted/35">
        <button
          type="button"
          data-testid="pr-lifecycle-fold-toggle"
          onClick={() => onToggle(entry.id)}
          aria-expanded={!collapsed}
          className="flex min-w-0 flex-1 items-center gap-1.5 text-left focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
        >
          {collapsed ? (
            <ChevronRight className="size-3.5 shrink-0 text-muted-foreground/80" aria-hidden />
          ) : (
            <ChevronDown className="size-3.5 shrink-0 text-muted-foreground/80" aria-hidden />
          )}
          <GitPullRequest className={cn("size-3.5 shrink-0", statusInkClass(iconTone))} aria-hidden />
          <span className={cn("shrink-0 font-mono text-[12px]", unfinished ? "text-foreground" : "text-foreground/85")}>
            #{ref.number}
          </span>
          {ref.title ? (
            <span className={cn("min-w-0 flex-1 truncate", unfinished ? "text-foreground" : "text-foreground/80")}>{ref.title}</span>
          ) : (
            <span className="min-w-0 flex-1 truncate text-muted-foreground">{ref.repository}</span>
          )}
          <span className={statusChipClass(statusTone, "shrink-0")}>{statusLabel}</span>
          {reviewBadge ? (
            <span
              data-testid="pr-pending-review-badge"
              className={statusChipClass(reviewBadge.tone, "shrink-0")}
            >
              {reviewBadge.label}
            </span>
          ) : null}
          {items.length > 1 ? (
            <span className="shrink-0 text-[11px] text-muted-foreground/65">
              {items.length} 条事件
            </span>
          ) : null}
        </button>

        <a
          href={ref.url}
          target="_blank"
          rel="noopener noreferrer"
          className="shrink-0 text-[11.5px] text-muted-foreground hover:text-foreground hover:underline"
        >
          GitHub
        </a>
      </div>

      {pendingReviews && pendingReviews.length > 0 ? (
        <PendingReviewsList items={pendingReviews} className="ml-6" />
      ) : null}

      {!collapsed ? (
        <ul
          data-testid="pr-lifecycle-fold-events"
          className="mt-1 ml-6 space-y-1 border-l border-border/50 pl-3 text-[12px] text-muted-foreground"
        >
          {items.map((item) => (
            <li key={item.id} className="flex items-baseline justify-between gap-2">
              <span className="min-w-0 flex-1 truncate">{item.body}</span>
              <span className="shrink-0 font-mono text-[11px] text-muted-foreground/65">
                {item.sentAt.slice(11, 19)}Z
              </span>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
});
