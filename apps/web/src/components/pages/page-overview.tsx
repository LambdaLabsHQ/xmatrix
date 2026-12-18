"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { WEB_PROXY_ROUTES, type ChannelSnapshot, type PageLinkAnchor, type PageOverview, type PageResult,
  type PageResultKind, type PageSummary, type PageTreeAgent } from "@xmatrix/protocol";
import { ArrowUp, Check, ChevronDown, ChevronRight, CircleCheck, Clock, Flag, LayoutDashboard, LineChart, Loader2, PenLine, Rocket,
  TriangleAlert, Wrench, X, type LucideIcon } from "lucide-react";

import { SkeletonBar, useEmptySurfaceSkeleton } from "@/components/dashboard/content-skeleton";
import { Face } from "@/components/dashboard/face";
import { InlineRowPreview } from "@/components/dashboard/inline-row-preview";
import { ListSectionHeading } from "@/components/dashboard/list-section-heading";
import { WorkspaceHistoryNav } from "@/components/dashboard/workspace-nav-controls";
import type { DiscussionQuote } from "@/components/dashboard/selection-discussion";
import { mobileChatTimeLabel } from "@/components/dashboard/time-display";
import { nornRequestMetadata, nornRequestWords, postNornRequest, takesWords,
  type NornRequestMetadata } from "@/components/dashboard/norn-request-card";
import { actionClass } from "@/components/ui/action-tone";
import { AnimatedIcon } from "@/components/ui/animated-icon";
import { statusChipClass, statusInkClass } from "@/components/ui/status-tone";
import { useAuth } from "@/lib/auth-context";
import { pageApi, type WaitingRequest } from "@/lib/pages/page-client";
import { xmatrixQueryKeys } from "@/lib/query/query-keys";
import { useXMatrixQueryFetch } from "@/lib/query/use-query-fetch";
import { isEnterSubmitKeyDown, isImeKeyDown } from "@/lib/ime-keydown";
import { userErrorMessage } from "@/lib/user-facing-error";
import { cn } from "@/lib/utils";
import { commentBody, commentTaker } from "./page-comment";
import { BRIEFING_TONE, BRIEFING_WINDOW_NAME, BriefingSelectionPopover, OVERVIEW_CARD_CLASS, OVERVIEW_SUGGESTED_ACTIONS_TITLE,
  OverviewBriefings, OverviewSuggestedActionsCard, formatBriefingAsOf, useBriefingStretch,
  useOverviewBriefingStretches, type BriefingSelection } from "./page-overview-briefing";
import { LiveOverviewArchiveBriefings, LiveOverviewControlButton, LiveOverviewDocumentPanel, OverviewPersonalRestrictedCard,
  useSpaceLiveOverview } from "./page-overview-live";
import { OVERVIEW_AWAY_LABEL, OVERVIEW_TITLE, canShowLiveOverviewControl, overviewAttentionKey, overviewBriefingDiscussion, overviewChanges,
  overviewDigestSignals, overviewKept, overviewLists, overviewNeeds, overviewNeedsByAge, overviewPhoneSummary,
  overviewSeenThrough, overviewTreeKey, overviewWaits, overviewWindows, resultAgent, resultKey, type OverviewHandled,
  type OverviewNeed, type OverviewSystemStatus } from "./page-overview-model";

/**
 * The Overview (docs/design/pages-overview.md): what changed in this Space
 * while the reader was away, and what they have to handle, in place of a page.
 * It is a board, not a document: a strip, then the pages that changed beside
 * what waits on the reader, every item handled where it stands.
 */

export interface PageOverviewProps {
  spaceId: string;
  token: string;
  layout: "desktop" | "phone";
  pages: readonly PageSummary[];
  /** The Agents live on each page, as the page tree knows them. */
  agentsOnPages: ReadonlyMap<string, readonly PageTreeAgent[]>;
  /** The harnesses the Space can call, for a reply that names one. */
  harnesses: readonly string[];
  /** The Space's conversations this client holds, with what waits on the reader in each. */
  channels: readonly ChannelSnapshot[];
  restricted: (pageId: string) => boolean;
  onOpenSection: (pageId: string, blockId: string | null) => void;
  /** Opens a conversation beside the Overview, at one of its messages: the Overview stays, and closing it comes back. */
  onOpenConversation: (conversationId: string, at?: { messageId: string; sequence?: number }) => void;
  /** The conversation open beside the Overview, when one is. */
  openConversationId?: string | null;
  onMarkDone: (conversationId: string) => void;
  onSend: (channel: ChannelSnapshot, body: string) => Promise<string | null>;
  conversation: (conversationId: string) => ChannelSnapshot | null;
  onResolveConversation: (conversationId: string) => Promise<ChannelSnapshot | null>;
  /** Live machines and working Agents in this Space, shown in the right-hand rail when present. */
  systemStatus?: OverviewSystemStatus | null;
  onDiscuss: (input: { spaceId: string; pageId?: string; pageIds?: readonly string[]; blockId?: string; name: string;
    restricted: boolean; anchor?: PageLinkAnchor; firstMessage?: string; quote?: DiscussionQuote; open?: boolean;
    autoName?: boolean; planned?: (conversationId: string) => void; existing?: ChannelSnapshot }) => Promise<unknown>;
  /** Navigates internal `channel:` / `page:` links inside the Live Overview document surface. */
  onOpenInternalLink?: (href: string) => boolean;
}

const NO_REQUESTS: WaitingRequest[] = [];
const EMPTY_OVERVIEW: PageOverview = { seenAt: null, results: [], handled: [] };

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
export function overviewLeft(overview: PageOverview, requests: readonly WaitingRequest[], channels: readonly ChannelSnapshot[],
  pages: readonly PageSummary[], now: Date): { changed: number; needs: number; problems: number } {
  const asked = requests.map((item) => ({ deliveredAt: item.deliveredAt, card: { ref: item.messageId } }));
  return { changed: overviewChanges(pages, overview, now).filter((change) => change.fresh).length,
    needs: overviewNeedsByAge(overviewNeeds(asked, overviewWaits(channels, requests)), now).recent.length,
    problems: overviewLists(overview).problems.length };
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

const KIND: Record<PageResultKind, { icon: LucideIcon; word: string; ink: string }> = {
  shipped: { icon: Rocket, word: "Shipped", ink: "text-[oklch(0.5_0.12_155)]" },
  fixed: { icon: Wrench, word: "Fixed", ink: "text-[oklch(0.5_0.12_155)]" },
  decided: { icon: Flag, word: "Decided", ink: "text-foreground" },
  number: { icon: LineChart, word: "Numbers", ink: "text-[oklch(45%_0.11_255)]" },
  problem: { icon: TriangleAlert, word: "Problem", ink: "text-destructive" },
};

const harnessOf = (address: string) => address.split(":")[0]!;
type Need = OverviewNeed<Omit<WaitingRequest, "card"> & { card: NornRequestMetadata }, ChannelSnapshot>;
const needKey = (need: Need) => need.key;

function AgentFace({ address }: { address: string }) {
  return <Face of={{ kind: "agent", name: address, harness: harnessOf(address) }} size="xs" shape="circle" glass={false}
    showKindBadge={false} className="shrink-0" />;
}

const OVERVIEW_HEADING_ROW_CLASS = "mt-6 mb-2 flex min-w-0 items-baseline justify-between gap-3 first:mt-3";
const TODO_SKELETON_ROWS = [
  { title: "8.5rem", body: "88%" },
  { title: "7rem", body: "74%" },
  { title: "9.5rem", body: "82%" },
] as const;

function Heading({ title, count, tone, note, children }: { title: string; count: number; tone?: "attention" | "alert";
  note?: string; children?: ReactNode }) {
  return (
    <div className={OVERVIEW_HEADING_ROW_CLASS}>
      <h2 className={cn("text-[15px] font-extrabold tracking-tight", tone === "attention" && statusInkClass("attention"),
        tone === "alert" && "text-destructive")}>
        {title}<span className="ml-1.5 font-medium text-muted-foreground tabular-nums">{count}</span>
      </h2>
      {children ?? (note ? <span className="truncate text-[13px] text-muted-foreground">{note}</span> : null)}
    </div>
  );
}

/** Right-rail / phone-todo placeholder aligned to Heading + OVERVIEW_CARD_CLASS divided rows. */
function OverviewTodoSkeleton() {
  return (
    <section className="app-skeleton-inert" role="status" aria-label="Loading overview">
      <div className={OVERVIEW_HEADING_ROW_CLASS} aria-hidden="true">
        <span className="text-[15px]"><SkeletonBar width="7.5rem" /></span>
        <span className="text-[13px]"><SkeletonBar width="4.5rem" /></span>
      </div>
      <div className={OVERVIEW_CARD_CLASS} aria-hidden="true">
        <ul className="min-w-0 divide-y divide-foreground/10">
          {TODO_SKELETON_ROWS.map((row, index) => (
            <li key={index} className="min-w-0 py-2.5 first:pt-0.5 last:pb-0.5">
              <div className="text-[15px]"><SkeletonBar width={row.title} /></div>
              <div className="mt-1 text-[14px]"><SkeletonBar width={row.body} /></div>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

/** A line of the reader's own words, written where the thing they answer stands. */
function Write({ placeholder, busy, onSend, onCancel, face }: { placeholder: string; busy: boolean;
  onSend: (text: string) => void; onCancel: () => void; face?: ReactNode }) {
  const [words, setWords] = useState("");
  const text = words.trim();
  return (
    <div className="mt-2 flex min-w-0 items-center gap-2 rounded-full bg-background/70 py-1 pr-1 pl-3">
      {face}
      <input autoFocus value={words} disabled={busy} placeholder={placeholder} aria-label={placeholder}
        onChange={(event) => setWords(event.target.value)}
        onKeyDown={(event) => {
          if (isImeKeyDown(event.nativeEvent)) return;
          if (isEnterSubmitKeyDown(event) && !busy && text) { event.preventDefault(); onSend(text); }
          if (event.key === "Escape") onCancel();
        }}
        className="h-7 min-w-0 flex-1 border-0 bg-transparent p-0 text-sm outline-none placeholder:text-muted-foreground" />
      <button type="button" title="Send" aria-label="Send" disabled={busy || !text} onClick={() => onSend(text)}
        className={actionClass({ variant: "primary", size: "icon-sm" }, "rounded-full")}>
        {busy ? <AnimatedIcon icon={Loader2} className="size-3.5 animate-spin" /> : <ArrowUp className="size-4" />}
      </button>
    </div>
  );
}

/**
 * A list the reader works through: what they handle here stays where it stood, as a receipt of what they
 * did, for as long as they stay. It counts as handled, no longer as left.
 */
function useWorked<Item>(current: readonly Item[], keyOf: (item: Item) => string) {
  const [handled, setHandled] = useState<ReadonlyMap<string, OverviewHandled<Item> & { receipt: ReactNode }>>(() => new Map());
  const rows = useMemo(() => overviewKept(current, keyOf, handled), [current, keyOf, handled]);
  const handle = (item: Item, receipt: ReactNode) => setHandled((before) => {
    const key = keyOf(item);
    if (before.has(key)) return before;
    const at = rows.findIndex((row) => keyOf(row) === key);
    return new Map(before).set(key, { item, after: at > 0 ? keyOf(rows[at - 1]!) : null, receipt });
  });
  return { rows, handled, handle, left: rows.length - handled.size };
}

const Strong = ({ children }: { children: ReactNode }) => <b className="font-semibold text-foreground">{children}</b>;

/** What the reader did with an item, in the item's place. */
function Receipt({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-w-0 items-center gap-2 px-3 py-2 text-sm text-muted-foreground" data-testid="overview-receipt">
      <CircleCheck className="size-4 shrink-0 text-[oklch(0.5_0.12_155)]" aria-hidden="true" />
      <span className="min-w-0 truncate">{children}</span>
    </div>
  );
}

const rowClass = "grid min-w-0 cursor-pointer grid-cols-[minmax(0,1fr)_auto] items-start gap-x-3 rounded-xl px-3 py-2 hover:bg-foreground/[0.045]";
/** The row whose conversation is open beside the Overview. */
const openRowClass = "bg-foreground/[0.07] hover:bg-foreground/[0.07]";

/** A click on a row opens it, unless it lands on one of the row's own controls. */
const opensRow = (event: { target: EventTarget | null }) =>
  !(event.target instanceof Element && event.target.closest("button, input, a"));

/**
 * Where something that waits was asked, by whom and when. A row is one sentence out of a conversation:
 * this is what tells a question of today from one left for weeks, and names where its context is.
 */
function NeedMeta({ where, who, agent, at }: { where: string | null; who: string | null; agent: boolean; at: string }) {
  return (
    <p className="mt-0.5 flex min-w-0 items-center gap-1.5 text-[12.5px] text-muted-foreground" data-testid="overview-need-meta">
      {where && <span className="min-w-0 truncate">{where}</span>}
      {where && who && <span aria-hidden="true">·</span>}
      {who && agent && <AgentFace address={who} />}
      {who && <span className="shrink-0">{who}</span>}
      {at && (who || where) && <span aria-hidden="true">·</span>}
      {at && <time className="shrink-0 tabular-nums" dateTime={at} title={new Date(at).toLocaleString()}>{mobileChatTimeLabel(at)}</time>}
    </p>
  );
}

/**
 * One request that waits on the reader: what is asked, where and when, and its answers on the row itself.
 * The row opens its conversation at the request, where what it refers to stands.
 */
function RequestRow({ request, channelId, where, at, open, token, userId, onOpen, onSettled }: { request: NornRequestMetadata;
  channelId: string; where: string | null; at: string; open: boolean; token: string; userId: string; onOpen: () => void;
  onSettled: (receipt: ReactNode) => void }) {
  const fetch = useXMatrixQueryFetch(userId);
  const [writing, setWriting] = useState<string | null>(null);
  const choices = request.verb === "confirm" ? ["Yes", "No"] : request.verb === "choose" ? request.options : [];
  const { asked } = nornRequestWords(request.text);
  // The answer is one request: whether it is on its way, and how it failed or was refused, are read from it.
  const answer = useMutation({
    mutationFn: async (given: { outcome: "answered" | "refused"; text: string }) => ({ ...given,
      refusal: await postNornRequest(fetch, token, WEB_PROXY_ROUTES.channel_norn_request_answer(channelId, request.ref), given) }),
    onSuccess: ({ refusal, outcome, text }) => {
      if (!refusal) onSettled(outcome === "answered" ? <>You answered <Strong>{text}</Strong></> : "You declined");
    },
  });
  const busy = answer.isPending;
  const pendingAnswer = busy ? answer.variables : null;
  const error = answer.error ? userErrorMessage(answer.error, "Couldn't send your answer") : answer.data?.refusal || null;
  const settle = (outcome: "answered" | "refused", text: string) => answer.mutate({ outcome, text });
  const closes = request.by ? mobileChatTimeLabel(request.by) : null;
  return (
    <div className={cn(rowClass, open && openRowClass)} data-testid="overview-request" data-open={open || undefined}
      onClick={(event) => { if (opensRow(event)) onOpen(); }}>
      <div className="min-w-0">
        <button type="button" onClick={onOpen} aria-expanded={open}
          className="block text-left text-[15.5px] leading-snug font-semibold [overflow-wrap:anywhere]">{asked}</button>
        <NeedMeta where={where} who={request.asker} agent at={at} />
        {writing === null ? (
          <div className="mt-1.5 flex flex-wrap items-center gap-1.5" aria-busy={busy || undefined}>
            {choices.map((choice, index) => {
              const isChoicePending = pendingAnswer?.outcome === "answered" && pendingAnswer.text === choice;
              return (
                <button key={choice} type="button" disabled={busy}
                  onClick={() => (takesWords(choice) ? setWriting(choice) : void settle("answered", choice))}
                  className={actionClass(
                    { variant: isChoicePending || index === 0 ? "primary" : "secondary", size: "sm" },
                    cn("transition-opacity duration-150", busy && !isChoicePending && "opacity-50"),
                  )}>
                  {isChoicePending ? <AnimatedIcon icon={Loader2} className="size-3.5 animate-spin" /> : null}
                  {choice}
                </button>
              );
            })}
            <button type="button" disabled={busy} onClick={() => setWriting("")}
              className={actionClass({ variant: "quiet", size: "sm" }, cn(busy && "opacity-50"))}><PenLine className="size-3.5" />Write…</button>
            {/* A question that no longer matters is declined from here, without opening it. */}
            <button type="button" disabled={busy} onClick={() => void settle("refused", "Declined")}
              className={actionClass({ variant: "quiet", size: "sm" }, cn(busy && pendingAnswer?.outcome !== "refused" && "opacity-50"))}>
              {pendingAnswer?.outcome === "refused" ? <AnimatedIcon icon={Loader2} className="size-3.5 animate-spin" /> : <X className="size-3.5" />}
              {pendingAnswer?.outcome === "refused" ? "Declining…" : "Decline"}
            </button>
          </div>
        ) : (
          <Write placeholder={writing ? "Complete the option you picked" : "Write your answer…"} busy={busy}
            onSend={(text) => void settle("answered", writing ? `${writing} ${text}` : text)} onCancel={() => setWriting(null)} />
        )}
        {error && <p role="alert" className="mt-1 text-xs text-destructive">{error}</p>}
      </div>
      <div className="flex items-center gap-1.5 pt-0.5 text-[12.5px] whitespace-nowrap text-muted-foreground">
        {closes && <span className={statusChipClass("attention")} title={`Closes ${new Date(request.by!).toLocaleString()}`}>Closes {closes}</span>}
        <ChevronRight className="size-4" aria-hidden="true" />
      </div>
    </div>
  );
}

/** A conversation whose message waits on the reader: opened at that message, answered in a line, or marked done. */
function WaitRow({ channel, at, open, onOpen, onDone, onReply }: { channel: ChannelSnapshot; at: string; open: boolean;
  onOpen: () => void; onDone: () => void; onReply: (body: string) => Promise<void> }) {
  const [writing, setWriting] = useState(false);
  // The reply is one request: whether it is on its way and how it failed are read from it.
  const reply = useMutation({ mutationFn: (text: string) => onReply(text) });
  const busy = reply.isPending;
  const error = reply.error ? userErrorMessage(reply.error, "Couldn't send the message") : null;
  const waiting = channel.attention?.lastMessage;
  return (
    <div className={cn(rowClass, open && openRowClass)} data-testid="overview-wait" data-open={open || undefined}
      onClick={(event) => { if (opensRow(event)) onOpen(); }}>
      <div className="min-w-0">
        <button type="button" onClick={onOpen} aria-expanded={open}
          className="line-clamp-2 text-left text-[15.5px] leading-snug font-semibold [overflow-wrap:anywhere]">
          {waiting?.bodyPreview ? <InlineRowPreview text={waiting.bodyPreview} /> : channel.name}
        </button>
        <NeedMeta where={channel.name ?? null} who={waiting?.from.label ?? null} agent={waiting?.from.kind === "agent"} at={at} />
        {writing ? (
          <Write placeholder={`Reply to ${waiting?.from.label ?? "them"}…`} busy={busy} onCancel={() => setWriting(false)}
            onSend={(text) => reply.mutate(text)} />
        ) : (
          <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
            <button type="button" onClick={() => setWriting(true)} className={actionClass({ variant: "primary", size: "sm" })}>
              <PenLine className="size-3.5" />Reply…</button>
            <button type="button" onClick={onDone} className={actionClass({ variant: "secondary", size: "sm" })}>Done</button>
          </div>
        )}
        {error && <p role="alert" className="mt-1 text-xs text-destructive">{error}</p>}
      </div>
      <ChevronRight className="mt-1 size-4 text-muted-foreground" aria-hidden="true" />
    </div>
  );
}

function ResultIcon({ kind, className }: { kind: PageResultKind; className?: string }) {
  const Icon = KIND[kind].icon;
  return <Icon className={cn("mt-[3px] shrink-0", KIND[kind].ink, className)} aria-hidden="true" />;
}

function ResultMeta({ result }: { result: PageResult }) {
  const agent = resultAgent(result);
  return (
    <p className="mt-0.5 flex min-w-0 items-center gap-1.5 truncate text-[12.5px] text-muted-foreground">
      <span className="truncate">{result.title}{result.block ? ` › ${result.block.title}` : ""}</span>
      {agent && <><span aria-hidden="true">·</span><AgentFace address={agent} /><span>{agent}</span></>}
      <span aria-hidden="true">·</span><span className="tabular-nums">{mobileChatTimeLabel(result.createdAt)}</span>
    </p>
  );
}

/** A problem: answered in a line that goes to whoever made the change, or checked off. */
function ProblemRow({ result, onOpen, onReply, onGotIt }: { result: PageResult; onOpen: () => void;
  onReply: (text: string) => Promise<void>; onGotIt: () => Promise<void> }) {
  const [replying, setReplying] = useState(false);
  const agent = resultAgent(result);
  // A reply or a check-off, one at a time: whether it is on its way and how it failed are read from it.
  const action = useMutation({ mutationFn: (work: Promise<void>) => work });
  const busy = action.isPending;
  const error = action.error ? userErrorMessage(action.error, "Couldn't send the message") : null;
  const act = (work: Promise<void>) => action.mutate(work);
  return (
    <div className={cn(rowClass, "grid-cols-[1.5rem_minmax(0,1fr)_auto]")} data-testid="overview-problem">
      <ResultIcon kind="problem" className="size-[17px]" />
      <div className="min-w-0">
        <button type="button" onClick={onOpen} className="block text-left text-[15px] leading-normal [overflow-wrap:anywhere]">
          {result.text}
        </button>
        <ResultMeta result={result} />
        {replying && (
          <Write placeholder={agent ? `Tell ${agent} what to do…` : "Say what should happen…"} busy={busy}
            face={agent ? <AgentFace address={agent} /> : undefined} onCancel={() => setReplying(false)}
            onSend={(text) => act(onReply(text))} />
        )}
        {error && <p role="alert" className="mt-1 text-xs text-destructive">{error}</p>}
      </div>
      <div className="flex items-center gap-2 pl-2">
        {!replying && <button type="button" disabled={busy} onClick={() => setReplying(true)}
          className={actionClass({ variant: "quiet", size: "sm" })}>Reply</button>}
        <button type="button" disabled={busy} title="Got it" aria-label="Got it"
          onClick={() => act(onGotIt())}
          className={actionClass({ variant: "secondary", size: "icon-sm" }, "rounded-full")}><Check className="size-4" /></button>
      </div>
    </div>
  );
}

export function PageOverviewView({ spaceId, token, layout, pages, agentsOnPages, harnesses, channels, restricted, onOpenSection,
  onOpenConversation, openConversationId = null, onMarkDone, onSend, conversation, onResolveConversation,
  systemStatus = null, onDiscuss, onOpenInternalLink }: PageOverviewProps) {
  const { user } = useAuth();
  const userId = user?.id ?? "";
  const phone = layout === "phone";
  const queryClient = useQueryClient();
  const overviewQuery = usePageOverview(spaceId, token, pages);
  const requestsQuery = useWaitingRequests(spaceId, token, channels);
  const liveOverviewQuery = useSpaceLiveOverview(spaceId, token, Boolean(spaceId && token));
  const liveOverview = liveOverviewQuery.data ?? null;
  const hybridLiveActive = Boolean(liveOverview?.enabled && liveOverview.channelId);
  // Where the reader stood when the Overview opened. What is new stays new for the whole visit, though
  // turning away from the tab already records it as seen.
  const [stood, setStood] = useState<{ seenAt: string | null } | null>(null);
  if (!stood && overviewQuery.data) setStood({ seenAt: overviewQuery.data.seenAt });
  const overview = useMemo(() => {
    const read = overviewQuery.data ?? EMPTY_OVERVIEW;
    return stood && stood.seenAt !== read.seenAt ? { ...read, seenAt: stood.seenAt } : read;
  }, [overviewQuery.data, stood]);
  const requests = requestsQuery.data ?? NO_REQUESTS;
  // The reader's day does not move while they look: the lists keep their order under their hands.
  const [now] = useState(() => new Date());
  const lists = useMemo(() => overviewLists(overview), [overview]);
  const changes = useMemo(() => overviewChanges(pages, overview, now), [pages, overview, now]);
  const waits = useMemo(() => overviewWaits(channels, requests), [channels, requests]);
  const cards = useMemo(() => requests.flatMap((item) => {
    const card = nornRequestMetadata({ nornRequest: item.card });
    return card ? [{ ...item, card }] : [];
  }), [requests]);
  const needed = useWorked<Need>(useMemo(() => overviewNeeds(cards, waits), [cards, waits]), needKey);
  const problems = useWorked(lists.problems, resultKey);
  const handled = needed.handled.size + problems.handled.size;
  // What was asked before the week does not stand in front of it: it is folded under one line until asked for.
  const { recent, older } = useMemo(() => overviewNeedsByAge(needed.rows, now), [needed.rows, now]);
  const [showOlder, setShowOlder] = useState(false);
  const open_ = (rows: readonly Need[]) => rows.filter((need) => !needed.handled.has(need.key)).length;
  const needs = open_(recent);
  const left = needs + problems.left;
  // A conversation opens beside the Overview once this client holds it: one outside the loaded list is read first.
  const open = (conversationId: string, at?: { messageId: string; sequence?: number }) => {
    if (conversation(conversationId)) onOpenConversation(conversationId, at);
    else void onResolveConversation(conversationId).then((found) => { if (found) onOpenConversation(conversationId, at); });
  };
  // The row the reader opened, among the several one conversation may hold. A conversation opened another way
  // (a link, a reload) marks every row it holds.
  const [opened, setOpened] = useState<string | null>(null);
  const openNeed = (need: Need, conversationId: string, at?: { messageId: string; sequence?: number }) => {
    setOpened(need.key);
    open(conversationId, at);
  };
  const isOpen = (need: Need, conversationId: string) => openConversationId === conversationId
    && (opened === null || !needed.rows.some((row) => row.key === opened) || opened === need.key);
  // Both lists are read again once something is handled: the count on the Overview's row in the list follows.
  const refresh = () => void queryClient.invalidateQueries({ predicate: ({ queryKey }) => queryKey.includes(spaceId)
    && (queryKey.includes("page-overview") || queryKey.includes("page-overview-requests")) });

  // Leaving the Overview, or the tab it is in, moves how far the reader has seen to the newest result it showed.
  const read = overviewQuery.data;
  const newest = changes[0]?.at;
  const shown = useRef<{ seenAt: string | null; results: Array<{ createdAt: string }> } | undefined>(undefined);
  useEffect(() => {
    shown.current = read ? { seenAt: read.seenAt, results: [...read.results, ...(newest ? [{ createdAt: newest }] : [])] } : undefined;
  }, [read, newest]);
  useEffect(() => {
    let marked: string | null = null;
    const mark = () => {
      const through = shown.current ? overviewSeenThrough(shown.current.seenAt, shown.current.results) : null;
      if (!through || through === marked) return;
      marked = through;
      void pageApi.markOverviewSeen(spaceId, token, through).then(() => queryClient.invalidateQueries({
        predicate: ({ queryKey }) => queryKey.includes("page-overview") && queryKey.includes(spaceId) }), () => undefined);
    };
    const turnedAway = () => { if (document.visibilityState === "hidden") mark(); };
    document.addEventListener("visibilitychange", turnedAway);
    return () => {
      document.removeEventListener("visibilitychange", turnedAway);
      mark();
    };
  }, [queryClient, spaceId, token]);

  const reply = async (result: PageResult, text: string) => {
    const blockId = result.block?.id ?? "";
    const live = [...(agentsOnPages.get(result.pageId) ?? [])];
    const author = resultAgent(result);
    const taker = commentTaker(live.filter((agent) => agent.name === author), blockId, (id) => Boolean(conversation(id)))
      ?? commentTaker(live, blockId, (id) => Boolean(conversation(id)));
    const origin = result.conversationIds.length === 1 ? result.conversationIds[0] : undefined;
    // No Agent is at work on the page: the reply calls one of the kind that made the change.
    const called = !taker && !origin && author && harnesses.includes(harnessOf(author)) ? `@${harnessOf(author)} ${text}` : text;
    const { body, taker: named, conversationId } = commentBody(called, harnesses, taker, live, origin);
    const target = named?.conversationId ?? conversationId;
    const home = target ? conversation(target) ?? await onResolveConversation(target) : null;
    let started = home?.id ?? null;
    await onDiscuss({ spaceId, pageId: result.pageId, blockId,
      name: result.block ? `${result.title} › ${result.block.title}` : result.title, restricted: restricted(result.pageId),
      firstMessage: body, open: false, planned: (id) => { started = id; }, ...(home ? { existing: home } : {}) });
    await pageApi.markResultHandled(spaceId, token, { pageId: result.pageId, revision: result.revision,
      ...(started ? { conversationId: started } : {}) });
    problems.handle(result, <>Sent to <Strong>{named?.name ?? author ?? "an Agent"}</Strong></>);
    refresh();
  };
  const gotIt = async (result: PageResult) => {
    await pageApi.markResultHandled(spaceId, token, { pageId: result.pageId, revision: result.revision });
    problems.handle(result, "Got it");
    refresh();
  };

  const needRow = (need: Need) => {
    const done = needed.handled.get(need.key);
    if (done) return <Receipt key={need.key}>{done.receipt}</Receipt>;
    if (need.kind === "request") {
      const { card, channelId, messageId, pageName } = need.request;
      return <RequestRow key={need.key} request={card} channelId={channelId} at={need.at}
        where={conversation(channelId)?.name ?? pageName} open={isOpen(need, channelId)}
        token={token} userId={userId} onOpen={() => openNeed(need, channelId, { messageId })}
        onSettled={(receipt) => { needed.handle(need, receipt); refresh(); }} />;
    }
    const { channel } = need;
    const waiting = channel.attention;
    return <WaitRow key={need.key} channel={channel} at={need.at} open={isOpen(need, channel.id)}
      onOpen={() => openNeed(need, channel.id, waiting?.lastMessageId
        ? { messageId: waiting.lastMessageId, sequence: waiting.lastMessageSequence } : undefined)}
      onDone={() => { needed.handle(need, <>Marked <Strong>{channel.name}</Strong> done</>); onMarkDone(channel.id); }}
      onReply={async (body) => {
        if (await onSend(channel, body) === null) throw new Error("The message was not confirmed");
        needed.handle(need, <>You replied in <Strong>{channel.name}</Strong></>);
        onMarkDone(channel.id);
      }} />;
  };
  const loading = overviewQuery.isLoading || requestsQuery.isLoading;
  const skeleton = useEmptySurfaceSkeleton(loading);
  const briefingState = useOverviewBriefingStretches({ spaceId, token, now, pages });
  const titles = useMemo(() => new Map(pages.map((page) => [page.pageId, page.title])), [pages]);
  const readablePageIds = useMemo(() => new Set(pages.map((page) => page.pageId)), [pages]);
  const titleOf = (pageId: string) => titles.get(pageId) ?? null;
  const discussBriefingSelection = (selection: BriefingSelection) => {
    const target = overviewBriefingDiscussion({
      quote: selection.quote,
      windowLabel: selection.windowLabel,
      partLabel: selection.partLabel,
      pageIds: selection.pageIds,
      readablePageIds,
      restricted,
      overviewUrl: typeof window === "undefined" ? "/pages?page=overview" : window.location.href,
    });
    void onDiscuss({
      spaceId,
      ...(target.pageId ? { pageId: target.pageId } : {}),
      ...(target.pageIds.length > 0 ? { pageIds: target.pageIds } : {}),
      blockId: "",
      name: target.name,
      restricted: target.restricted,
      quote: target.quote,
      autoName: target.autoName,
    });
  };
  // A problem answered on this visit stands as its receipt above; it is in motion from the next visit on.
  const moving = lists.moving.filter(({ result }) => !problems.handled.has(resultKey(result)));
  const hasSystemStatus = Boolean(systemStatus && (systemStatus.totalMachines > 0 || systemStatus.workingAgents > 0));
  const hasPersonalRestricted = Boolean(
    hybridLiveActive && liveOverview
    && (liveOverview.personalRestricted.flows.length > 0 || liveOverview.personalRestricted.pages.length > 0),
  );
  const todo = (
    <div className="min-w-0" data-testid="overview-todo">
      {skeleton && <OverviewTodoSkeleton />}
      {briefingState.suggestedActions && (
        <section>
          <Heading title={OVERVIEW_SUGGESTED_ACTIONS_TITLE} count={briefingState.suggestedActions.calls.length}
            tone="attention" note={briefingState.suggestedActions.windowLabel} />
          <OverviewSuggestedActionsCard
            suggestedActions={briefingState.suggestedActions}
            title={titleOf}
            onOpen={(pageId) => onOpenSection(pageId, null)}
          />
        </section>
      )}
      {hasSystemStatus && systemStatus && (
        <section data-testid="overview-system-status">
          <Heading title="System status" count={systemStatus.onlineMachines}>
            {systemStatus.onOpenFleet ? (
              <button type="button" onClick={systemStatus.onOpenFleet}
                className="inline-flex items-center gap-0.5 text-[13px] text-muted-foreground hover:text-foreground">
                <span>Agents</span>
                <ChevronRight className="size-3.5" aria-hidden="true" />
              </button>
            ) : (
              <span className="truncate text-[13px] text-muted-foreground tabular-nums">
                {systemStatus.onlineMachines}/{systemStatus.totalMachines} online
              </span>
            )}
          </Heading>
          <div className={OVERVIEW_CARD_CLASS}>
            <div className="flex min-w-0 items-center justify-between gap-2 text-[14px]">
              <span className="inline-flex min-w-0 items-center gap-2 font-semibold">
                <span className={cn("size-2 shrink-0 rounded-full",
                  systemStatus.workingAgents > 0 ? "animate-pulse bg-[oklch(0.6_0.16_150)]"
                    : systemStatus.onlineMachines > 0 ? "bg-[oklch(0.6_0.16_150)]" : "bg-muted-foreground/40")}
                  aria-hidden="true" />
                <span className="truncate">
                  {systemStatus.workingAgents > 0
                    ? `${systemStatus.workingAgents} ${systemStatus.workingAgents === 1 ? "agent" : "agents"} working`
                    : systemStatus.onlineMachines > 0 ? "All agents idle" : "No machine online"}
                </span>
              </span>
              <span className="shrink-0 text-[12.5px] text-muted-foreground tabular-nums">
                {systemStatus.onlineMachines}/{systemStatus.totalMachines} online
              </span>
            </div>
            {systemStatus.machines.length > 0 && (
              <ul className="mt-2 min-w-0 divide-y divide-foreground/10">
                {systemStatus.machines.slice(0, 4).map((machine) => {
                  const rowContent = (
                    <>
                      <span className="inline-flex min-w-0 items-center gap-2">
                        <span className={cn("size-1.5 shrink-0 rounded-full",
                          machine.online ? "bg-[oklch(0.6_0.16_150)]" : "bg-muted-foreground/40")} aria-hidden="true" />
                        <span className={cn("truncate font-medium", !machine.online && "text-muted-foreground")}>{machine.name}</span>
                      </span>
                      <span className="shrink-0 text-[12.5px] text-muted-foreground tabular-nums">
                        {machine.working > 0 ? `${machine.working} working` : machine.online ? "online" : "offline"}
                      </span>
                    </>
                  );
                  return (
                    <li key={machine.id} className="min-w-0">
                      {systemStatus.onOpenMachine ? (
                        <button type="button" onClick={() => systemStatus.onOpenMachine?.(machine.id)}
                          className="-mx-1.5 flex w-[calc(100%+0.75rem)] min-w-0 items-center justify-between gap-2 rounded-lg px-1.5 py-1.5 text-left text-[13.5px] hover:bg-foreground/[0.045]">
                          {rowContent}
                        </button>
                      ) : (
                        <div className="flex min-w-0 items-center justify-between gap-2 py-1.5 text-[13.5px]">
                          {rowContent}
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
            {systemStatus.machines.length > 4 && systemStatus.onOpenFleet && (
              <button type="button" onClick={systemStatus.onOpenFleet}
                className="mt-1 text-[12.5px] text-muted-foreground hover:text-foreground">
                +{systemStatus.machines.length - 4} more machines
              </button>
            )}
          </div>
        </section>
      )}
      {needed.rows.length > 0 && (
        <section>
          <Heading title="Needs you" count={needs} tone={needs > 0 ? "attention" : undefined} note="asked this week" />
          {recent.length > 0 && (
            <div className="app-paper-card app-ask-card w-full p-1.5" data-ask-card="open">{recent.map(needRow)}</div>
          )}
          {older.length > 0 && (
            <button type="button" aria-expanded={showOlder} onClick={() => setShowOlder((shown) => !shown)} data-testid="overview-older"
              className="mt-1.5 flex w-full items-center gap-1.5 rounded-lg px-3 py-1.5 text-left text-[13px] text-muted-foreground hover:bg-foreground/[0.045]">
              <ChevronRight className={cn("size-4 shrink-0 transition-transform", showOlder && "rotate-90")} aria-hidden="true" />
              {open_(older)} asked more than a week ago
            </button>
          )}
          {showOlder && older.length > 0 && <div className="app-paper-card mt-1 rounded-[10px] bg-foreground/[0.04] p-1.5">{older.map(needRow)}</div>}
        </section>
      )}
      {problems.rows.length > 0 && (
        <section>
          <Heading title="Problems" count={problems.left} tone={problems.left > 0 ? "alert" : undefined}
            note="reply to send it back, or check it off" />
          <div className="-mx-3">
            {problems.rows.map((result) => problems.handled.has(resultKey(result))
              ? <Receipt key={resultKey(result)}>{problems.handled.get(resultKey(result))!.receipt}</Receipt>
              : <ProblemRow key={resultKey(result)} result={result}
                onOpen={() => onOpenSection(result.pageId, result.block?.id ?? null)}
                onReply={(text) => reply(result, text)} onGotIt={() => gotIt(result)} />)}
          </div>
        </section>
      )}
      {hasPersonalRestricted && liveOverview && (
        <OverviewPersonalRestrictedCard
          personalRestricted={liveOverview.personalRestricted}
          onOpenConversation={(conversationId) => open(conversationId)}
          onOpenSection={onOpenSection}
        />
      )}
      {!loading && left === 0 && !briefingState.suggestedActions && !hasSystemStatus && !hasPersonalRestricted && (
        <div className="mt-3 flex items-start gap-3 rounded-2xl bg-foreground/[0.04] px-5 py-4 text-sm text-muted-foreground"
          data-testid="overview-clear">
          <CircleCheck className="size-6 shrink-0 text-[oklch(0.5_0.12_155)]" aria-hidden="true" />
          <p><b className="block text-base text-foreground">Nothing left to handle.</b>
            New things show up here as your Agents ask or run into trouble.</p>
        </div>
      )}
      {moving.length > 0 && (
        <section>
          <Heading title="In motion" count={moving.length} note="the answers come back here" />
          <div className="-mx-3">
            {moving.map(({ result, conversationId }) => (
              <button key={resultKey(result)} type="button" onClick={() => open(conversationId)}
                className={cn(rowClass, "w-full grid-cols-[1.5rem_minmax(0,1fr)_auto] text-left")} data-testid="overview-moving">
                <ResultIcon kind="problem" className="size-[17px] text-muted-foreground" />
                <span className="min-w-0"><span className="block text-[15px] leading-normal">{result.text}</span><ResultMeta result={result} /></span>
                <ChevronRight className="mt-1 size-4 text-muted-foreground" aria-hidden="true" />
              </button>
            ))}
          </div>
        </section>
      )}
    </div>
  );
  const scrollerRef = useRef<HTMLDivElement | null>(null);
  const todoSectionRef = useRef<HTMLDivElement | null>(null);
  const total = handled + left;
  const showLiveOverviewControl = canShowLiveOverviewControl({
    spaceId,
    liveOverview,
    hostname: typeof window !== "undefined" ? window.location.hostname : null,
  });
  const strip = (
    <div className="flex min-w-0 flex-1 items-center gap-3 text-sm" data-testid="overview-strip">
      {!phone && (
        <span className="inline-flex items-center gap-1.5 text-[17px] font-extrabold tracking-tight">
          <WorkspaceHistoryNav className="mr-0.5 font-normal tracking-normal" />
          <LayoutDashboard className="size-[17px]" aria-hidden="true" />{OVERVIEW_TITLE}
        </span>
      )}
      <span className="ml-auto inline-flex items-center gap-3 text-[13.5px] text-muted-foreground">
        {showLiveOverviewControl && liveOverview && (
          <LiveOverviewControlButton
            spaceId={spaceId}
            token={token}
            liveOverview={liveOverview}
            channels={channels}
            pages={pages}
            onOpenConversation={(conversationId) => open(conversationId)}
            onOpenSection={onOpenSection}
          />
        )}
        {left === 0 ? (
          <span className="inline-flex items-center gap-1.5 font-bold text-[oklch(0.45_0.12_155)]">
            <CircleCheck className="size-[17px]" aria-hidden="true" />All caught up
          </span>
        ) : phone ? (
          <button
            type="button"
            onClick={() => todoSectionRef.current?.scrollIntoView({ behavior: "smooth", block: "start" })}
            className="inline-flex items-center gap-1 rounded-full bg-foreground/[0.05] px-2.5 py-0.5 font-semibold whitespace-nowrap text-foreground transition-colors active:bg-foreground/[0.1]"
            data-testid="overview-left"
          >
            <b className={cn("mr-1 text-[17px] font-extrabold tracking-tight", statusInkClass("attention"))}>{left}</b>to handle
            <ChevronDown className="ml-0.5 size-3.5 text-muted-foreground" aria-hidden="true" />
          </button>
        ) : (
          <span className="font-semibold whitespace-nowrap text-foreground" data-testid="overview-left">
            <b className={cn("mr-1 text-[19px] font-extrabold tracking-tight", statusInkClass("attention"))}>{left}</b>to handle
          </span>
        )}
        {!phone && (
          <span className="h-1.5 w-40 overflow-hidden rounded-full bg-foreground/10" aria-hidden="true">
            <span className="block h-full rounded-full bg-foreground transition-[width] duration-500"
              style={{ width: `${total ? Math.round((handled / total) * 100) : 0}%` }} />
          </span>
        )}
        {!phone && <span className="whitespace-nowrap tabular-nums">{handled} handled</span>}
      </span>
    </div>
  );

  return (
    <div className={cn("app-page-overview relative flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden", phone && "pb-[env(safe-area-inset-bottom)]")}
      data-testid="pages-overview">
      {!phone && (
        <div className="app-page-band shrink-0 px-6 lg:px-12">
          <header className="app-band-header mx-auto flex w-full max-w-[1040px] items-center">{strip}</header>
        </div>
      )}
      {/* Bottom padding lives on the inner wrapper, not the scroll container, so bottom-docked stretch headings
          stick flush to the scrollport bottom with no content peeking underneath. */}
      <div ref={scrollerRef} className={phone
        ? "min-h-0 min-w-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-x-none overscroll-y-contain touch-pan-y px-6"
        : "app-page-article @container min-h-0 min-w-0 flex-1 overflow-y-auto px-6 lg:px-12"}>
        {/* Where the surface has the width for both, what changed takes the wide column and what waits stands
            beside it. Under that width, and on a phone, it is one column. */}
        <div className={cn("mx-auto w-full max-w-[1040px]", phone ? "pt-1 pb-10"
          : "items-start gap-x-9 pb-24 @[760px]:grid @[760px]:grid-flow-dense @[760px]:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]")}>
          {phone && <div className="flex h-10 items-center">{strip}</div>}
          {/* In one column what changed leads, as it does beside: except while a conversation is open, when the
              reader is working through what waits. */}
          {openConversationId && <div className="min-w-0 @[760px]:col-start-2">{todo}</div>}
          <div className="min-w-0 @[760px]:col-start-1">
            {hybridLiveActive && liveOverview ? (
              <>
                <LiveOverviewDocumentPanel
                  spaceId={spaceId}
                  token={token}
                  liveOverview={liveOverview}
                  onOpenConversation={(conversationId) => open(conversationId)}
                  onOpenInternalLink={onOpenInternalLink}
                />
                <LiveOverviewArchiveBriefings
                  windows={briefingState.windows}
                  opened={briefingState.opened}
                  onToggle={briefingState.toggle}
                  reads={briefingState.reads}
                  title={titleOf}
                  onOpenSection={onOpenSection}
                  scrollerRef={scrollerRef}
                />
              </>
            ) : (
              <OverviewBriefings windows={briefingState.windows} opened={briefingState.opened} onToggle={briefingState.toggle}
                reads={briefingState.reads} title={titleOf} onOpenSection={onOpenSection} scrollerRef={scrollerRef} />
            )}
          </div>
          {!openConversationId && <div ref={todoSectionRef} className="min-w-0 @[760px]:col-start-2">{todo}</div>}
        </div>
        <BriefingSelectionPopover containerRef={scrollerRef} onDiscuss={discussBriefingSelection} />
      </div>
    </div>
  );
}
