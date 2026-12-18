"use client";

import { memo, useEffect, useMemo, useState, type ReactNode } from "react";
import { Check, ChevronDown, ChevronRight, Clock3, Lock, TriangleAlert } from "lucide-react";
import { statusInkClass } from "@/components/ui/status-tone";
import { cn } from "@/lib/utils";
import { BLOCK_AUTHOR_GUTTER_FLOW_POSITION_CLASS_NAME, BlockAuthorGutter } from "./block-author-gutter";
import { blockAuthorsOfItems } from "./block-author-gutter-model";
import { summarizeConnectorCalls } from "./connector-calls-fold";
import { Face } from "./face";
import {
  DOCUMENT_BLOCK_ROW_PADDING_CLASS_NAME,
  DOCUMENT_COLUMN_CLASS_NAME,
  MESSAGE_JUMP_HIGHLIGHT_CLASS_NAME,
} from "./row-frames";
import { messageAnchorId } from "./timeline-view-model";
import type { TimelineItem } from "./workspace-shell-message-model";

const MAX_SHOWN_ICONS = 3;
const CONNECTOR_FOLD_GUTTER_CLASS_NAME = cn(BLOCK_AUTHOR_GUTTER_FLOW_POSITION_CLASS_NAME, "top-[3px]");
const CONNECTOR_FOLD_DORMANT_GUTTER_CLASS_NAME = cn(
  "app-block-author-gutter select-none outline-none transition-opacity duration-150 focus-visible:ring-1 focus-visible:ring-ring rounded-md",
  "flex-col items-center justify-start gap-1 @[1000px]/doc-surface:items-end",
  "pointer-events-none opacity-0 group-hover/row:pointer-events-auto group-hover/row:opacity-100 hover:pointer-events-auto hover:opacity-100 focus-visible:pointer-events-auto focus-visible:opacity-100",
  CONNECTOR_FOLD_GUTTER_CLASS_NAME,
);
const CONNECTOR_FOLD_OUTER_DEFAULT_CLASS_NAME = cn(
  DOCUMENT_COLUMN_CLASS_NAME,
  "group/row relative",
  DOCUMENT_BLOCK_ROW_PADDING_CLASS_NAME,
);
const CONNECTOR_FOLD_OUTER_PLAIN_CLASS_NAME = cn("group/row relative", DOCUMENT_BLOCK_ROW_PADDING_CLASS_NAME);
const connectorFoldAuthorsCache = new WeakMap<TimelineItem, ReturnType<typeof blockAuthorsOfItems>>();

function getCachedFoldAuthors(message: TimelineItem): ReturnType<typeof blockAuthorsOfItems> {
  const cached = connectorFoldAuthorsCache.get(message);
  if (cached) return cached;
  const computed = blockAuthorsOfItems([message]);
  connectorFoldAuthorsCache.set(message, computed);
  return computed;
}

/**
 * Single collapsible row folding one or more read-only connector traces (or
 * two or more consecutive write connector calls) from the same sender in one
 * turn. Collapsed, it shows provider icons, call count, provider/action summary
 * and aggregate outcome (always surfacing failures). Expanded, it renders each
 * call's full row with its inline chip and receipt popover.
 */
export const ConnectorCallsFoldRow = memo(function ConnectorCallsFoldRow({
  message,
  calls,
  expanded,
  compactLayout = false,
  inPageMargin = false,
  insideFold = false,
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
  isJumpHighlighted?: boolean;
  onToggle: (groupId: string) => void;
  renderItem: (item: TimelineItem) => ReactNode;
}) {
  const summary = useMemo(() => summarizeConnectorCalls(calls), [calls]);
  const [gutterState, setGutterState] = useState<"dormant" | "hovered" | "focused">("dormant");
  const [anchorsReady, setAnchorsReady] = useState(
    () => typeof window !== "undefined" && window.location.hash.startsWith("#message:"),
  );
  useEffect(() => {
    if (anchorsReady || expanded) return;
    const timer = window.setTimeout(() => setAnchorsReady(true), 0);
    return () => window.clearTimeout(timer);
  }, [anchorsReady, expanded]);
  const showFlowGutter = !compactLayout && !inPageMargin && !insideFold && Boolean(message.author);
  const authors = useMemo(
    () => (showFlowGutter && gutterState !== "dormant" ? getCachedFoldAuthors(message) : []),
    [gutterState, message, showFlowGutter],
  );

  return (
    <div
      data-testid="connector-calls-fold"
      data-connector-calls-count={String(calls.length)}
      data-connector-calls-expanded={expanded ? "true" : "false"}
      data-connector-calls-status={summary.statusKind}
      onMouseEnter={showFlowGutter && gutterState === "dormant" ? () => setGutterState("hovered") : undefined}
      className={
        !expanded && isJumpHighlighted
          ? cn(
              !compactLayout && !inPageMargin && !insideFold ? CONNECTOR_FOLD_OUTER_DEFAULT_CLASS_NAME : CONNECTOR_FOLD_OUTER_PLAIN_CLASS_NAME,
              MESSAGE_JUMP_HIGHLIGHT_CLASS_NAME,
            )
          : (!compactLayout && !inPageMargin && !insideFold ? CONNECTOR_FOLD_OUTER_DEFAULT_CLASS_NAME : CONNECTOR_FOLD_OUTER_PLAIN_CLASS_NAME)
      }
    >
      {/* Keep every folded command and receipt addressable by #message:<id> while collapsed. */}
      {!expanded && anchorsReady && calls.map((call) => (
        <span key={call.id} id={messageAnchorId(call)} aria-hidden="true" className="pointer-events-none absolute inset-0">
          {call.connectorResults?.map((receipt) => (
            <span key={receipt.id} id={messageAnchorId(receipt)} aria-hidden="true" className="pointer-events-none absolute inset-0" />
          ))}
        </span>
      ))}

      <div className={insideFold
        ? (compactLayout ? "pl-3 pr-5" : "pl-3 pr-[var(--mobile-content-inset,1.75rem)] md:pr-[var(--app-doc-inset,1.25rem)]")
        : (compactLayout ? "px-5" : "px-[var(--mobile-content-inset,1.75rem)] md:px-[var(--app-doc-inset,1.25rem)]")}
      >
        <div className="relative">
        {showFlowGutter && (
          gutterState !== "dormant" && authors.length > 0 ? (
            <BlockAuthorGutter
              authors={authors}
              timestamp={message.sentAt}
              meta={`${calls.length} ${calls.length === 1 ? "connector call" : "connector calls"}`}
              autoFocus={gutterState === "focused"}
              className={CONNECTOR_FOLD_GUTTER_CLASS_NAME}
            />
          ) : (
            <div
              data-testid="block-author-gutter"
              data-gutter-revealed="hover"
              data-gutter-authors={message.editedBy ? "2" : "1"}
              tabIndex={0}
              role="group"
              aria-label={message.author}
              onFocus={() => setGutterState("focused")}
              className={CONNECTOR_FOLD_DORMANT_GUTTER_CLASS_NAME}
            />
          )
        )}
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
              {summary.total} {summary.total === 1 ? "call" : "calls"}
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
