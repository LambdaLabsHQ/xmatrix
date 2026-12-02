"use client";

import { memo } from "react";
import { ChevronDown, ChevronRight, GitPullRequest } from "lucide-react";
import { statusChipClass, statusInkClass } from "@/components/ui/status-tone";
import { cn } from "@/lib/utils";
import { BlockAuthorGutter } from "./block-author-gutter";
import { blockAuthorsOfItems } from "./block-author-gutter-model";
import { PendingReviewsList } from "./conversation-activity-row";
import { DOCUMENT_COLUMN_CLASS_NAME } from "./row-frames";
import { prReviewBadgeCopy, type AutoFoldEntry } from "./timeline-auto-fold";

type PrLifecycleEntry = Extract<AutoFoldEntry, { kind: "pr_lifecycle" }>;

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
          timestamp={latestTimestamp}
          meta={items.length > 1 ? `PR #${ref.number} · ${items.length} events` : `PR #${ref.number}`}
          className="hidden @[540px]/doc-surface:inline-flex absolute right-[calc(100%-var(--app-doc-inset,1.25rem)+0.5rem)] @[850px]/doc-surface:right-[calc(100%-var(--app-doc-inset,1.25rem)+0.625rem)] @[960px]/doc-surface:right-[calc(100%-var(--app-doc-inset,1.25rem)+0.875rem)] top-[9px]"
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
