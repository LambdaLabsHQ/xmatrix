"use client";

import { ChevronDown, ChevronRight, Radio } from "lucide-react";
import type { SpaceFlowFeedFact } from "@xmatrix/protocol";

import { cn } from "@/lib/utils";
import { formatMessageDateTime, formatMessageTimestamp } from "./channel-history";
import { useControlledFoldState } from "./collapsible-block-fold";
import { MESSAGE_BODY_ATTRIBUTE } from "./selection-discussion";

/**
 * Chromeless, single-line disclosure strip for a Channel's persisted live
 * Space Flows source block (`app:xmatrix:source:space-flows:<channelId>`).
 * Keeps Overview Flows uncluttered at rest while letting readers expand the
 * latest pushed Flows (and highlight entries to leave inline comments).
 */
export function SpaceFlowFeedSlip({
  fact,
  messageId,
  expanded: controlledExpanded,
  onToggle,
  onOpenInternalAppLink,
}: {
  fact: SpaceFlowFeedFact;
  messageId?: string;
  expanded?: boolean;
  onToggle?: () => void;
  onOpenInternalAppLink?: (href: string) => void;
}) {
  const [expanded, handleToggle] = useControlledFoldState(controlledExpanded, onToggle);
  const latest = fact.latest ?? fact.items[0];
  const hasItems = fact.items.length > 0;
  const openFlow = (channelId: string) => {
    const href = `/channels/${encodeURIComponent(channelId)}`;
    if (onOpenInternalAppLink) {
      onOpenInternalAppLink(href);
    }
  };

  if (!hasItems) {
    return (
      <div
        data-testid="space-flow-feed-slip"
        className="relative flex min-w-0 items-center gap-1.5 py-0.5 pl-3 text-[12px] leading-snug text-muted-foreground before:pointer-events-none before:absolute before:inset-y-0.5 before:left-0 before:w-[2px] before:rounded-full before:bg-foreground/15"
      >
        <Radio aria-hidden="true" className="size-3.5 shrink-0 text-muted-foreground/80" />
        <span className="shrink-0 font-medium text-foreground/80">Space Flows</span>
        <span className="min-w-0 truncate">Listening for open Flow updates in this Space</span>
      </div>
    );
  }

  return (
    <div
      data-testid="space-flow-feed-slip"
      data-fold-expanded={expanded ? "true" : "false"}
      className="relative pl-3 text-[12px] leading-snug text-muted-foreground before:pointer-events-none before:absolute before:inset-y-0.5 before:left-0 before:w-[2px] before:rounded-full before:bg-foreground/15"
    >
      <button
        type="button"
        data-testid="space-flow-feed-toggle"
        aria-expanded={expanded}
        onClick={(event) => {
          event.stopPropagation();
          handleToggle();
        }}
        className="-mx-1.5 flex w-[calc(100%+0.75rem)] min-w-0 cursor-pointer items-center gap-1.5 rounded-md px-1.5 py-0.5 text-left hover:bg-muted/35 hover:text-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
      >
        {expanded ? (
          <ChevronDown aria-hidden="true" className="size-3.5 shrink-0 text-muted-foreground/75" />
        ) : (
          <ChevronRight aria-hidden="true" className="size-3.5 shrink-0 text-muted-foreground/75" />
        )}
        <Radio aria-hidden="true" className="size-3.5 shrink-0 text-muted-foreground/80" />
        <span className="shrink-0 font-medium text-foreground/80">Space Flows</span>
        {latest ? (
          <span className="min-w-0 flex-1 truncate">
            <span className="font-medium text-foreground/85">{latest.name}</span>
            {latest.summary ? (
              <span className="text-muted-foreground"> · {latest.summary}</span>
            ) : latest.kind === "created" ? (
              <span className="text-muted-foreground"> · New Flow</span>
            ) : null}
          </span>
        ) : null}
        <span className="shrink-0 tabular-nums text-[11px] text-muted-foreground/75">
          {fact.items.length}
        </span>
        <time
          dateTime={fact.updatedAt}
          title={formatMessageDateTime(fact.updatedAt)}
          className="shrink-0 tabular-nums text-[11px] text-muted-foreground/75"
        >
          {formatMessageTimestamp(fact.updatedAt)}
        </time>
      </button>
      {expanded ? (
        <ul
          className="mt-1 space-y-1 pb-0.5"
          {...(messageId ? { [MESSAGE_BODY_ATTRIBUTE]: messageId } : {})}
        >
          {fact.items.map((item) => {
            const href = `/channels/${encodeURIComponent(item.channelId)}`;
            return (
              <li key={item.channelId} className="flex min-w-0 items-baseline gap-2">
                <a
                  href={href}
                  onClick={(event) => {
                    if (!onOpenInternalAppLink) return;
                    event.preventDefault();
                    openFlow(item.channelId);
                  }}
                  className={cn(
                    "shrink-0 max-w-[42%] truncate font-medium text-foreground/85 hover:text-foreground hover:underline underline-offset-2",
                  )}
                >
                  {item.name}
                </a>
                <span className="min-w-0 flex-1 truncate text-muted-foreground">
                  {item.summary ?? (item.kind === "created" ? "New Flow" : "")}
                </span>
                <time
                  dateTime={item.at}
                  title={formatMessageDateTime(item.at)}
                  className="shrink-0 tabular-nums text-[11px] text-muted-foreground/70"
                >
                  {formatMessageTimestamp(item.at)}
                </time>
              </li>
            );
          })}
        </ul>
      ) : null}
    </div>
  );
}
