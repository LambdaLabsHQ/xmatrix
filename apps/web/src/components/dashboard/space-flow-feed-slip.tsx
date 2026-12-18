"use client";

import type { ReactNode } from "react";
import { ChevronDown, ChevronRight, FileText, Radio } from "lucide-react";
import type { SpaceFlowFeedFact, SpacePageFeedFact } from "@xmatrix/protocol";

import { cn } from "@/lib/utils";
import { formatMessageDateTime, formatMessageTimestamp } from "./channel-history";
import { useControlledFoldState } from "./collapsible-block-fold";
import { MESSAGE_BODY_ATTRIBUTE } from "./selection-discussion";

interface SpaceFeedSlipRow {
  readonly key: string;
  readonly href: string;
  readonly title: string;
  readonly detail: string;
  readonly at: string;
}

const SLIP_FRAME_CLASS =
  "relative pl-3 text-[12px] leading-snug text-muted-foreground before:pointer-events-none before:absolute before:inset-y-0.5 before:left-0 before:w-[2px] before:rounded-full before:bg-foreground/15";

function SpaceFeedSlipFrame({
  testId,
  toggleTestId,
  icon,
  label,
  emptyText,
  latestTitle,
  latestDetail,
  updatedAt,
  rows,
  messageId,
  expanded: controlledExpanded,
  onToggle,
  onOpenInternalAppLink,
}: {
  testId: string;
  toggleTestId: string;
  icon: ReactNode;
  label: string;
  emptyText: string;
  latestTitle?: string;
  latestDetail?: string;
  updatedAt: string;
  rows: readonly SpaceFeedSlipRow[];
  messageId?: string;
  expanded?: boolean;
  onToggle?: () => void;
  onOpenInternalAppLink?: (href: string) => void;
}) {
  const [expanded, handleToggle] = useControlledFoldState(controlledExpanded, onToggle);
  if (rows.length === 0) {
    return (
      <div data-testid={testId} className={cn(SLIP_FRAME_CLASS, "flex min-w-0 items-center gap-1.5 py-0.5")}>
        {icon}
        <span className="shrink-0 font-medium text-foreground/80">{label}</span>
        <span className="min-w-0 truncate">{emptyText}</span>
      </div>
    );
  }

  return (
    <div data-testid={testId} data-fold-expanded={expanded ? "true" : "false"} className={SLIP_FRAME_CLASS}>
      <button
        type="button"
        data-testid={toggleTestId}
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
        {icon}
        <span className="shrink-0 font-medium text-foreground/80">{label}</span>
        {latestTitle ? (
          <span className="min-w-0 flex-1 truncate">
            <span className="font-medium text-foreground/85">{latestTitle}</span>
            {latestDetail ? <span className="text-muted-foreground"> · {latestDetail}</span> : null}
          </span>
        ) : null}
        <span className="shrink-0 tabular-nums text-[11px] text-muted-foreground/75">
          {rows.length}
        </span>
        <time
          dateTime={updatedAt}
          title={formatMessageDateTime(updatedAt)}
          className="shrink-0 tabular-nums text-[11px] text-muted-foreground/75"
        >
          {formatMessageTimestamp(updatedAt)}
        </time>
      </button>
      {expanded ? (
        <ul
          className="mt-1 space-y-1 pb-0.5"
          {...(messageId ? { [MESSAGE_BODY_ATTRIBUTE]: messageId } : {})}
        >
          {rows.map((row) => (
            <li key={row.key} className="flex min-w-0 items-baseline gap-2">
              <a
                href={row.href}
                onClick={(event) => {
                  if (!onOpenInternalAppLink) return;
                  event.preventDefault();
                  onOpenInternalAppLink(row.href);
                }}
                className="shrink-0 max-w-[42%] truncate font-medium text-foreground/85 hover:text-foreground hover:underline underline-offset-2"
              >
                {row.title}
              </a>
              <span className="min-w-0 flex-1 truncate text-muted-foreground">{row.detail}</span>
              <time
                dateTime={row.at}
                title={formatMessageDateTime(row.at)}
                className="shrink-0 tabular-nums text-[11px] text-muted-foreground/70"
              >
                {formatMessageTimestamp(row.at)}
              </time>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

/**
 * Chromeless, single-line disclosure strip for a Channel's persisted live
 * Space Flows source block (`app:xmatrix:source:space-flows:<channelId>`).
 */
export function SpaceFlowFeedSlip({
  fact,
  messageId,
  expanded,
  onToggle,
  onOpenInternalAppLink,
}: {
  fact: SpaceFlowFeedFact;
  messageId?: string;
  expanded?: boolean;
  onToggle?: () => void;
  onOpenInternalAppLink?: (href: string) => void;
}) {
  const latest = fact.latest ?? fact.items[0];
  return (
    <SpaceFeedSlipFrame
      testId="space-flow-feed-slip"
      toggleTestId="space-flow-feed-toggle"
      icon={<Radio aria-hidden="true" className="size-3.5 shrink-0 text-muted-foreground/80" />}
      label="Space Flows"
      emptyText="Listening for open Flow updates in this Space"
      latestTitle={latest?.name}
      latestDetail={latest?.summary ?? (latest?.kind === "created" ? "New Flow" : undefined)}
      updatedAt={fact.updatedAt}
      rows={fact.items.map((item) => ({
        key: item.channelId,
        href: `/channels/${encodeURIComponent(item.channelId)}`,
        title: item.name,
        detail: item.summary ?? (item.kind === "created" ? "New Flow" : ""),
        at: item.at,
      }))}
      messageId={messageId}
      expanded={expanded}
      onToggle={onToggle}
      onOpenInternalAppLink={onOpenInternalAppLink}
    />
  );
}

/**
 * Chromeless, single-line disclosure strip for a Channel's persisted live
 * Space Pages source block (`app:xmatrix:source:space-pages:<channelId>`).
 */
export function SpacePageFeedSlip({
  fact,
  messageId,
  expanded,
  onToggle,
  onOpenInternalAppLink,
}: {
  fact: SpacePageFeedFact;
  messageId?: string;
  expanded?: boolean;
  onToggle?: () => void;
  onOpenInternalAppLink?: (href: string) => void;
}) {
  const latest = fact.latest ?? fact.items[0];
  const formatDetail = (item: SpacePageFeedFact["items"][number]) => {
    const tag = item.resultKind ? `[${item.resultKind}] ` : "";
    const body = item.resultText ?? item.summary ?? "";
    return body ? `${tag}${body}` : `r${item.revision}`;
  };
  return (
    <SpaceFeedSlipFrame
      testId="space-page-feed-slip"
      toggleTestId="space-page-feed-toggle"
      icon={<FileText aria-hidden="true" className="size-3.5 shrink-0 text-muted-foreground/80" />}
      label="Space Pages"
      emptyText="Listening for open Memory Page updates in this Space"
      latestTitle={latest ? (latest.blockTitle ? `${latest.title} › ${latest.blockTitle}` : latest.title) : undefined}
      latestDetail={latest ? formatDetail(latest) : undefined}
      updatedAt={fact.updatedAt}
      rows={fact.items.map((item) => ({
        key: item.pageId,
        href: `/pages?page=${encodeURIComponent(item.pageId)}${item.blockId ? `#${encodeURIComponent(item.blockId)}` : ""}`,
        title: item.blockTitle ? `${item.title} › ${item.blockTitle}` : item.title,
        detail: formatDetail(item),
        at: item.at,
      }))}
      messageId={messageId}
      expanded={expanded}
      onToggle={onToggle}
      onOpenInternalAppLink={onOpenInternalAppLink}
    />
  );
}
