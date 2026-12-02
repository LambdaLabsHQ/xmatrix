"use client";

import { memo, useMemo, type ReactNode } from "react";
import { Check, ChevronDown, ChevronRight, Clock3, Lock, TriangleAlert } from "lucide-react";
import { statusInkClass } from "@/components/ui/status-tone";
import { cn } from "@/lib/utils";
import { BlockAuthorGutter } from "./block-author-gutter";
import { blockAuthorsOfItems } from "./block-author-gutter-model";
import { summarizeConnectorCalls } from "./connector-calls-fold";
import { Face } from "./face";
import { DOCUMENT_COLUMN_CLASS_NAME, MESSAGE_ROW_CONTINUATION_CLASS_NAME, MESSAGE_ROW_HEADED_CLASS_NAME } from "./row-frames";
import { BlockChangeBadge } from "./timeline-auto-fold-rows";
import { messageAnchorId } from "./timeline-view-model";
import type { TimelineItem } from "./workspace-shell-message-model";

const MAX_SHOWN_ICONS = 3;

/**
 * Single collapsible row merging two or more consecutive connector calls from
 * the same sender in one turn. Collapsed, it shows provider icons, call count,
 * provider/action summary and aggregate outcome (always surfacing failures).
 * Expanded, it renders each call's full row with its inline chip and receipt popover.
 */
export const ConnectorCallsFoldRow = memo(function ConnectorCallsFoldRow({
  message,
  calls,
  expanded,
  compactLayout = false,
  inPageMargin = false,
  insideFold = false,
  authorGutterVisible = false,
  changeKind,
  isJumpHighlighted = false,
  onToggle,
  renderItem,
}: {
  message: TimelineItem;
  calls: readonly TimelineItem[];
  expanded: boolean;
  compactLayout?: boolean;
  inPageMargin?: boolean;
  insideFold?: boolean;
  authorGutterVisible?: boolean;
  changeKind?: "added" | "edited";
  isJumpHighlighted?: boolean;
  onToggle: (groupId: string) => void;
  renderItem: (item: TimelineItem) => ReactNode;
}) {
  const summary = useMemo(() => summarizeConnectorCalls(calls), [calls]);
  const authors = useMemo(() => blockAuthorsOfItems([message]), [message]);
  const showChangeBadge = !expanded && Boolean(changeKind);

  return (
    <div
      data-testid="connector-calls-fold"
      data-connector-calls-count={String(calls.length)}
      data-connector-calls-expanded={expanded ? "true" : "false"}
      data-connector-calls-status={summary.statusKind}
      data-block-change-kind={showChangeBadge ? changeKind : undefined}
      className={cn(
        !compactLayout && !inPageMargin && !insideFold && DOCUMENT_COLUMN_CLASS_NAME,
        "group/row relative",
        message.continuation ? MESSAGE_ROW_CONTINUATION_CLASS_NAME : MESSAGE_ROW_HEADED_CLASS_NAME,
        showChangeBadge && "pt-6",
        !expanded && isJumpHighlighted && "scroll-mt-20 message-jump-highlight rounded-none bg-[color-mix(in_oklab,var(--primary)_8%,transparent)] pb-2.5 -mb-2.5 shadow-[inset_3px_0_0_var(--primary)]",
      )}
    >
      {/* Keep every folded command and receipt addressable by #message:<id> while collapsed. */}
      {!expanded && calls.map((call) => (
        <span key={call.id} id={messageAnchorId(call)} aria-hidden="true" className="pointer-events-none absolute inset-0">
          {call.connectorResults?.map((receipt) => (
            <span key={receipt.id} id={messageAnchorId(receipt)} aria-hidden="true" className="pointer-events-none absolute inset-0" />
          ))}
        </span>
      ))}

      {!compactLayout && !inPageMargin && !insideFold && authors.length > 0 && (
        <BlockAuthorGutter
          authors={authors}
          visible={authorGutterVisible}
          timestamp={message.sentAt}
          meta={`${calls.length} connector calls`}
          className={cn(
            "hidden @[850px]/doc-surface:inline-flex absolute right-[calc(100%-var(--app-doc-inset,1.25rem)+0.625rem)] @[960px]/doc-surface:right-[calc(100%-var(--app-doc-inset,1.25rem)+0.875rem)]",
            message.continuation ? "top-[6px]" : "top-[16px]",
          )}
        />
      )}

      {showChangeBadge && changeKind && (
        <div className="pointer-events-none absolute top-0.5 right-[var(--mobile-content-inset,1.75rem)] z-10 md:right-[var(--app-doc-inset,1.25rem)]">
          <BlockChangeBadge kind={changeKind} />
        </div>
      )}

      <div className={insideFold
        ? (compactLayout ? "pl-3 pr-4" : "pl-3 pr-[var(--mobile-content-inset,1.75rem)] md:pr-[var(--app-doc-inset,1.25rem)]")
        : (compactLayout ? "px-4" : "px-[var(--mobile-content-inset,1.75rem)] md:px-[var(--app-doc-inset,1.25rem)]")}
      >
        <div className="-mx-2 flex items-center gap-1.5 rounded-md px-2 py-1 text-[12.5px] leading-[1.4] text-muted-foreground hover:bg-muted/35">
          <button
            type="button"
            data-testid="connector-calls-fold-toggle"
            onClick={() => onToggle(message.id)}
            aria-expanded={expanded}
            className="flex min-w-0 flex-1 cursor-pointer items-center gap-1.5 text-left focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
          >
            {expanded ? (
              <ChevronDown className="size-3.5 shrink-0 text-muted-foreground/80" aria-hidden="true" />
            ) : (
              <ChevronRight className="size-3.5 shrink-0 text-muted-foreground/80" aria-hidden="true" />
            )}

            <span
              data-testid="connector-calls-fold-icons"
              className="inline-flex shrink-0 items-center -space-x-1 [&_.identity-avatar-face]:!size-4 [&_.identity-avatar-face]:!rounded-[4px] [&_.identity-avatar-face>svg]:!size-2.5"
              aria-hidden="true"
            >
              {summary.providers.slice(0, MAX_SHOWN_ICONS).map((provider) => (
                <Face
                  key={provider.id}
                  of={{ kind: "app", id: provider.id, name: provider.name }}
                  size="xs"
                  shape="rounded"
                  glass={false}
                  className="size-4 rounded-[4px] ring-[1.5px] ring-[var(--app-panel-paper,var(--background))]"
                />
              ))}
            </span>

            <span className="shrink-0 font-medium text-foreground/85 tabular-nums">
              {summary.total} calls
            </span>

            <span className="shrink-0 text-muted-foreground/50" aria-hidden="true">·</span>

            <span className="min-w-0 truncate text-muted-foreground">
              {summary.detailLabel}
            </span>

            {summary.privateCount > 0 && (
              <span
                className="inline-flex shrink-0 items-center text-muted-foreground/75"
                title={`${summary.privateCount} private ${summary.privateCount === 1 ? "result" : "results"}`}
              >
                <Lock className="size-3" aria-hidden="true" />
              </span>
            )}

            <span className="shrink-0 text-muted-foreground/50" aria-hidden="true">·</span>

            {summary.statusKind === "alert" ? (
              <span
                data-testid="connector-calls-fold-status"
                className={statusInkClass("alert", "inline-flex shrink-0 items-center gap-1 text-[12px] font-medium tabular-nums")}
              >
                <TriangleAlert className="size-3 shrink-0" aria-hidden="true" />
                {summary.statusLabel}
              </span>
            ) : summary.statusKind === "attention" ? (
              <span
                data-testid="connector-calls-fold-status"
                className={statusInkClass("attention", "inline-flex shrink-0 items-center gap-1 text-[12px] font-medium tabular-nums")}
              >
                <Clock3 className="size-3 shrink-0" aria-hidden="true" />
                {summary.statusLabel}
              </span>
            ) : summary.statusKind === "settled" ? (
              <span
                data-testid="connector-calls-fold-status"
                className="inline-flex shrink-0 items-center gap-0.5 text-[12px] text-muted-foreground"
              >
                <Check className="size-3 shrink-0 text-[oklch(0.6_0.12_155)]" aria-hidden="true" />
                {summary.statusLabel}
              </span>
            ) : (
              <span
                data-testid="connector-calls-fold-status"
                className="shrink-0 text-[12px] text-muted-foreground tabular-nums"
              >
                {summary.statusLabel}
              </span>
            )}
          </button>
        </div>
      </div>

      {expanded && (
        <div
          data-testid="connector-calls-fold-body"
          className={cn(
            "mt-0.5 border-l border-border/50 [&_.app-message-row]:pl-3",
            insideFold
              ? "ml-[18px]"
              : (compactLayout ? "ml-[22px]" : "ml-[calc(var(--mobile-content-inset,1.75rem)+6px)] md:ml-[calc(var(--app-doc-inset,1.25rem)+6px)]"),
          )}
        >
          {calls.map((call) => (
            <div key={call.id}>{renderItem(call)}</div>
          ))}
        </div>
      )}
    </div>
  );
});
