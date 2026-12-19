"use client";

import { useMemo, useState, type ReactNode } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import type { ChannelSnapshot, PageOverview, PageSummary, SpaceLiveOverviewRead } from "@xmatrix/protocol";
import { Check, ChevronRight, CircleCheck, Clock } from "lucide-react";

import { SkeletonBar } from "@/components/dashboard/content-skeleton";
import { InlineRowPreview } from "@/components/dashboard/inline-row-preview";
import { ListSectionHeading } from "@/components/dashboard/list-section-heading";
import { nornRequestMetadata, nornRequestWords } from "@/components/dashboard/norn-request-metadata";
import { statusInkClass } from "@/components/ui/status-tone";
import { useAuth } from "@/lib/auth-context";
import { pageApi, type WaitingRequest } from "@/lib/pages/page-client";
import { xmatrixQueryKeys } from "@/lib/query/query-keys";
import { cn } from "@/lib/utils";
import {
  BRIEFING_TONE,
  BRIEFING_WINDOW_NAME,
  OVERVIEW_SUGGESTED_ACTIONS_TITLE,
  formatBriefingAsOf,
  useBriefingStretch,
} from "./page-overview-briefing";
import {
  OVERVIEW_AWAY_LABEL,
  OVERVIEW_TITLE,
  overviewAttentionKey,
  overviewChanges,
  overviewDigestSignals,
  overviewLists,
  overviewNeeds,
  overviewNeedsByAge,
  overviewPhoneSummary,
  overviewTreeKey,
  overviewWaits,
  overviewWindows,
} from "./page-overview-model";

/** Reads the Space's opt-in Live Overview state, real-time digest, document blocks, and personal restricted overlay. */
export function useSpaceLiveOverview(spaceId: string | null, token: string, enabled = true) {
  const { user } = useAuth();
  return useQuery<SpaceLiveOverviewRead>({
    queryKey: xmatrixQueryKeys.domain({ userId: user?.id ?? "anonymous" }, "page-overview-live", [spaceId]),
    enabled: enabled && Boolean(spaceId && token && user?.id),
    staleTime: 15_000,
    placeholderData: keepPreviousData,
    queryFn: ({ signal }) => pageApi.liveOverview(spaceId!, token, signal),
  });
}

/** The reader's Overview of a Space, read again whenever a page's head or summary moves. */
export function usePageOverview(spaceId: string | null, token: string, pages: readonly PageSummary[] | undefined) {
  const { user } = useAuth();
  const treeKey = useMemo(() => overviewTreeKey(pages ?? []), [pages]);
  return useQuery<PageOverview>({
    queryKey: xmatrixQueryKeys.domain({ userId: user?.id ?? "anonymous" }, "page-overview", [spaceId, treeKey]),
    enabled: Boolean(spaceId && token && user?.id && pages), placeholderData: keepPreviousData,
    queryFn: ({ signal }) => pageApi.overview(spaceId!, token, signal),
  });
}

/** The open requests the reader holds in a Space, read again whenever what waits on them in its conversations changes. */
export function useWaitingRequests(spaceId: string | null, token: string, channels: readonly ChannelSnapshot[]) {
  const { user } = useAuth();
  const attentionKey = useMemo(() => overviewAttentionKey(channels), [channels]);
  return useQuery<WaitingRequest[]>({
    queryKey: xmatrixQueryKeys.domain({ userId: user?.id ?? "anonymous" }, "page-overview-requests", [spaceId, attentionKey]),
    enabled: Boolean(spaceId && token && user?.id), placeholderData: keepPreviousData,
    queryFn: ({ signal }) => pageApi.waitingRequests(spaceId!, token, signal),
  });
}

/**
 * What the Overview holds for the reader, as its row in the list counts it: the pages that changed since they
 * last looked, what was asked of them within the week, and the problems they have not dealt with.
 */
export function overviewLeft(
  overview: PageOverview,
  requests: readonly WaitingRequest[],
  channels: readonly ChannelSnapshot[],
  pages: readonly PageSummary[],
  now: Date,
): { changed: number; needs: number; problems: number } {
  const asked = requests.map((item) => ({ deliveredAt: item.deliveredAt, card: { ref: item.messageId } }));
  return {
    changed: overviewChanges(pages, overview, now).filter((change) => change.fresh).length,
    needs: overviewNeedsByAge(overviewNeeds(asked, overviewWaits(channels, requests)), now).recent.length,
    problems: overviewLists(overview).problems.length,
  };
}

/**
 * The Overview's entry on a phone (docs/design/pages-overview.md §5): a desktop opens the Overview beside its
 * list, so its sidebar row only names it; a phone lands on the list alone, so this leads directly with the
 * latest written briefing (lead, weighted topics with figures, urgent call) or concrete waiting items/problems,
 * and tapping opens the full Overview board.
 */
export function PhoneOverviewEntry({ spaceId, token, pages, overview, waitingRequests, channels, left, live, onOpen, compactInFlow = false }: {
  spaceId: string | null;
  token: string;
  pages: readonly PageSummary[];
  overview: PageOverview | undefined;
  waitingRequests: readonly WaitingRequest[] | undefined;
  channels: readonly ChannelSnapshot[];
  left: { changed: number; needs: number; problems: number } | null;
  live: boolean;
  onOpen: () => void;
  /** Rendered at the top of the phone Flow list: keep briefing tight and skip channel waits already listed directly below. */
  compactInFlow?: boolean;
}) {
  const [now] = useState(() => new Date());
  const [dayWindow, weekWindow] = useMemo(() => overviewWindows(now), [now]);
  const moved = useMemo(() => overviewTreeKey(pages), [pages]);
  const liveOverviewQuery = useSpaceLiveOverview(spaceId, token, pages.length > 0 && live);
  const dayRead = useBriefingStretch({ spaceId, token, stretch: dayWindow!, moved, enabled: pages.length > 0, live });
  const weekRead = useBriefingStretch({ spaceId, token, stretch: weekWindow!, moved,
    enabled: pages.length > 0 && dayRead.data?.state === "none", live });
  const active = useMemo(() => (dayRead.data?.state === "written"
    ? { key: "day" as const, briefing: dayRead.data.briefing, behind: dayRead.data.behind }
    : dayRead.data?.state === "none" && weekRead.data?.state === "written"
      ? { key: "week" as const, briefing: weekRead.data.briefing, behind: weekRead.data.behind }
      : null), [dayRead.data, weekRead.data]);
  const summary = useMemo(
    () => overviewPhoneSummary(
      liveOverviewQuery.data,
      active ? { label: BRIEFING_WINDOW_NAME[active.key], briefing: active.briefing, behind: active.behind } : null,
    ),
    [active, liveOverviewQuery.data],
  );
  const writing = !summary && (dayRead.data?.state === "writing" || (dayRead.data?.state === "none" && weekRead.data?.state === "writing"));
  const briefingLoading = !summary && (dayRead.isLoading || (dayRead.data?.state === "none" && weekRead.isLoading));
  const signals = useMemo(() => {
    if (summary || !overview || !waitingRequests) return [];
    const cards = waitingRequests.flatMap((item) => {
      const card = nornRequestMetadata({ nornRequest: item.card });
      return card ? [{ ...item, card }] : [];
    });
    const recentNeeds = overviewNeedsByAge(overviewNeeds(cards, overviewWaits(channels, waitingRequests)), now).recent;
    const surfacedNeeds = compactInFlow ? recentNeeds.filter((need) => need.kind === "request") : recentNeeds;
    return overviewDigestSignals({
      problems: overviewLists(overview).problems,
      needs: surfacedNeeds.map((need) => ({
        key: need.key,
        text: need.kind === "request" ? nornRequestWords(need.request.card.text).asked
          : need.channel.attention?.lastMessage?.bodyPreview || need.channel.name || "",
      })),
      changes: overviewChanges(pages, overview, now),
    }, 2);
  }, [channels, compactInFlow, now, overview, pages, summary, waitingRequests]);

  const toHandle = left ? left.needs + left.problems : 0;
  const forReader = toHandle + (left?.changed ?? 0) > 0;
  const label = summary ? summary.label
    : (forReader || writing || !left ? OVERVIEW_AWAY_LABEL : "Up to date");
  const mark = toHandle > 0 ? { icon: Clock, tone: "attention" as const }
    : { icon: !summary && left && !forReader && !writing ? Check : Clock, tone: "plain" as const };
  const metaParts = [
    !summary && left && left.changed > 0 && `${left.changed} changed`,
    left && left.needs > 0 && `${left.needs} need you`,
    left && left.problems > 0 && `${left.problems} ${left.problems === 1 ? "problem" : "problems"}`,
    summary ? `${summary.source === "live" ? "Live · " : ""}${formatBriefingAsOf(summary.writtenAt)}${summary.updating ? " · updating…" : ""}` : null,
    !summary && writing && "Writing briefing…",
  ].filter(Boolean).join(" · ");
  const renderFooter = (text: ReactNode, spacing: "mt-1" | "mt-2" = "mt-2", size = "text-[12.5px]") => (
    <div className={cn(spacing, "flex min-w-0 items-center justify-between gap-2 text-[var(--app-panel-ink-muted,var(--muted-foreground))]", size)}
      data-testid="phone-overview-meta">
      <span className="min-w-0 truncate tabular-nums">{text}</span>
      <ChevronRight className="size-4 shrink-0 text-[var(--app-panel-ink-faint,var(--muted-foreground))]" aria-hidden="true" />
    </div>
  );
  const phoneLeadClass = cn(
    compactInFlow ? "line-clamp-2" : "line-clamp-3",
    "text-[14.5px] leading-[1.48] font-medium [overflow-wrap:anywhere]",
  );
  const phoneItemListClass = "flex min-w-0 flex-col gap-1.5";
  const phoneItemRowClass = "flex min-w-0 items-center gap-2";
  const phoneAccentBarClass = "h-3.5 w-[3px] shrink-0 rounded-full bg-current";
  const phoneSkeletonRows = compactInFlow
    ? [{ topic: "6.5rem", figure: "3rem" }, { topic: "8rem", figure: "2.75rem" }]
    : [{ topic: "6.5rem", figure: "3rem" }, { topic: "8rem", figure: "2.75rem" }, { topic: "5.5rem", figure: "3.5rem" }];

  return (
    <section data-testid="page-overview-entry">
      <ListSectionHeading label={label} mark={mark} action={{ label: OVERVIEW_TITLE, onClick: onOpen }} />
      <ul>
        <li>
          <div role="button" tabIndex={0} onClick={onOpen} data-testid="page-overview-row"
            onKeyDown={(event) => {
              if (event.key !== "Enter" && event.key !== " ") return;
              event.preventDefault();
              onOpen();
            }}
            className="app-page-overview-row app-list-row flex min-w-0 cursor-pointer flex-col justify-center">
            {summary ? (
              <>
                {summary.lead && (
                  <p className={phoneLeadClass}
                    data-testid="phone-overview-lead">
                    {summary.lead}
                  </p>
                )}
                {summary.items.length > 0 ? (
                  <ul className={cn(phoneItemListClass, summary.lead && "mt-2")} data-testid="phone-overview-items">
                    {summary.items.slice(0, compactInFlow ? 2 : 3).map((item, index) => (
                      <li key={index} className={phoneItemRowClass}>
                        <span className={cn(phoneAccentBarClass, BRIEFING_TONE[item.tone].ink)}
                          role="img" aria-label={BRIEFING_TONE[item.tone].word} />
                        <span className={cn("text-[13.5px] font-semibold", item.figures.length === 0 && item.body
                          ? "max-w-[45%] shrink-0 truncate" : "min-w-0 truncate")}>{item.topic}</span>
                        {item.figures.length > 0 ? item.figures.slice(0, 2).map((figure) => (
                          <span key={figure}
                            className="max-w-[45%] shrink-0 truncate rounded-full bg-foreground/[0.07] px-1.5 py-0.5 text-[11.5px] font-bold whitespace-nowrap tabular-nums">
                            {figure}
                          </span>
                        )) : item.body ? (
                          <span className="min-w-0 flex-1 truncate text-[13px] text-[var(--app-panel-ink-muted,var(--muted-foreground))]">
                            {item.body.replace(/\s+/gu, " ")}
                          </span>
                        ) : null}
                      </li>
                    ))}
                  </ul>
                ) : summary.notes.length > 0 ? (
                  <ul className={cn("flex min-w-0 flex-col gap-1", summary.lead && "mt-2")} data-testid="phone-overview-items">
                    {summary.notes.slice(0, 2).map((note, index) => (
                      <li key={index} className="flex min-w-0 items-baseline gap-1.5 text-[13.5px] leading-snug">
                        {note.label && <b className="shrink-0 font-semibold">{note.label}</b>}
                        <span className="min-w-0 truncate text-[var(--app-panel-ink-muted,var(--muted-foreground))]">{note.text}</span>
                      </li>
                    ))}
                  </ul>
                ) : null}
                {summary.topCallTitle && (
                  <div className="mt-2 flex min-w-0 items-center gap-1.5 text-[13px] leading-snug" data-testid="phone-overview-call">
                    <span className={cn("shrink-0 font-bold", statusInkClass("attention"))}>{OVERVIEW_SUGGESTED_ACTIONS_TITLE}</span>
                    <span className="min-w-0 flex-1 truncate font-medium">{summary.topCallTitle}</span>
                  </div>
                )}
                {renderFooter(metaParts)}
              </>
            ) : (!left || briefingLoading) ? (
              <div className="app-skeleton-inert" aria-busy="true" data-testid="phone-overview-skeleton">
                <p className={cn(phoneLeadClass, "flex flex-col gap-1")} aria-hidden="true">
                  <SkeletonBar width="92%" />
                  <SkeletonBar width="68%" />
                </p>
                <ul className={cn(phoneItemListClass, "mt-2")} aria-hidden="true">
                  {phoneSkeletonRows.map((row, index) => (
                    <li key={index} className={phoneItemRowClass}>
                      <span className={cn(phoneAccentBarClass, "text-foreground/15")} />
                      <span className="text-[13.5px]"><SkeletonBar width={row.topic} /></span>
                      <span className="text-[11.5px]"><SkeletonBar width={row.figure} className="rounded-full!" /></span>
                    </li>
                  ))}
                </ul>
                {renderFooter(<SkeletonBar width="7.5rem" />)}
              </div>
            ) : signals.length > 0 ? (
              <>
                <ul className={phoneItemListClass} data-testid="phone-overview-signals">
                  {signals.map((signal) => (
                    <li key={signal.key} className={cn(phoneItemRowClass, "text-[14px] leading-snug")}>
                      <span className={cn(phoneAccentBarClass,
                        signal.kind === "problem" ? "text-destructive"
                          : signal.kind === "need" ? statusInkClass("attention")
                          : "text-[var(--app-panel-ink-faint,var(--muted-foreground))]")}
                        aria-hidden="true" />
                      <span className="min-w-0 flex-1 truncate font-medium"><InlineRowPreview text={signal.text} /></span>
                    </li>
                  ))}
                </ul>
                {renderFooter(metaParts)}
              </>
            ) : writing ? (
              <>
                <span className="text-[14.5px] font-medium">Writing briefing…</span>
                {renderFooter("Summarizing recent page changes", "mt-1")}
              </>
            ) : (
              <>
                <span className="flex min-w-0 items-center gap-1.5 text-[15px] font-semibold">
                  <CircleCheck className="size-4 shrink-0 text-[oklch(0.5_0.12_155)]" aria-hidden="true" />All caught up
                </span>
                {renderFooter("No recent changes or waiting requests", "mt-1", "text-[13px]")}
              </>
            )}
          </div>
        </li>
      </ul>
    </section>
  );
}
