"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query";
import { WEB_PROXY_ROUTES, type ChannelSnapshot, type PageLinkAnchor, type PageOverview, type PageResult,
  type PageResultKind, type PageSummary, type PageTreeAgent } from "@xmatrix/protocol";
import { ArrowUp, Check, ChevronRight, CircleCheck, FileText, Flag, LayoutDashboard, LineChart, Loader2, PenLine, Rocket,
  TriangleAlert, Wrench, X, type LucideIcon } from "lucide-react";

import { ContentSkeleton, useEmptySurfaceSkeleton } from "@/components/dashboard/content-skeleton";
import { Face } from "@/components/dashboard/face";
import { dateTimeFormat, mobileChatTimeLabel } from "@/components/dashboard/time-display";
import { nornRequestMetadata, nornRequestWords, postNornRequest, takesWords,
  type NornRequestMetadata } from "@/components/dashboard/norn-request-card";
import { actionClass } from "@/components/ui/action-tone";
import { AnimatedIcon } from "@/components/ui/animated-icon";
import { statusChipClass, statusInkClass } from "@/components/ui/status-tone";
import { useAuth } from "@/lib/auth-context";
import { pageApi, type WaitingRequest } from "@/lib/pages/page-client";
import { xmatrixQueryKeys } from "@/lib/query/query-keys";
import { useXMatrixQueryFetch } from "@/lib/query/use-query-fetch";
import { userErrorMessage } from "@/lib/user-facing-error";
import { cn } from "@/lib/utils";
import { commentBody, commentTaker } from "./page-comment";
import { OVERVIEW_TITLE, overviewAttentionKey, overviewChanges, overviewKept, overviewLists, overviewNeeds, overviewNeedsByAge,
  overviewSeenThrough, overviewTreeKey, overviewWaits, resultAgent, resultKey, type OverviewChange, type OverviewHandled,
  type OverviewNeed } from "./page-overview-model";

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
  onDiscuss: (input: { spaceId: string; pageId: string; blockId: string; name: string; restricted: boolean;
    anchor?: PageLinkAnchor; firstMessage?: string; open?: boolean; planned?: (conversationId: string) => void;
    existing?: ChannelSnapshot }) => Promise<unknown>;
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

const KIND: Record<PageResultKind, { icon: LucideIcon; word: string; ink: string }> = {
  shipped: { icon: Rocket, word: "Shipped", ink: "text-[oklch(0.5_0.12_155)]" },
  fixed: { icon: Wrench, word: "Fixed", ink: "text-[oklch(0.5_0.12_155)]" },
  decided: { icon: Flag, word: "Decided", ink: "text-foreground" },
  number: { icon: LineChart, word: "Numbers", ink: "text-[oklch(45%_0.11_255)]" },
  problem: { icon: TriangleAlert, word: "Problem", ink: "text-destructive" },
};

/** The day a group of changes is from, as its label says it. */
const dayLabel = (change: OverviewChange<PageSummary>) => change.daysAgo === 0 ? "Today" : change.daysAgo === 1 ? "Yesterday"
  : dateTimeFormat(undefined, { weekday: "long", month: "short", day: "numeric" }).format(new Date(change.at));
const clock = (at: string) => dateTimeFormat(undefined, { hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date(at));

const harnessOf = (address: string) => address.split(":")[0]!;
type Need = OverviewNeed<Omit<WaitingRequest, "card"> & { card: NornRequestMetadata }, ChannelSnapshot>;
const needKey = (need: Need) => need.key;

function AgentFace({ address }: { address: string }) {
  return <Face of={{ kind: "agent", name: address, harness: harnessOf(address) }} size="xs" shape="circle" glass={false}
    showKindBadge={false} className="shrink-0" />;
}

function Heading({ title, count, tone, note, children }: { title: string; count: number; tone?: "attention" | "alert";
  note?: string; children?: ReactNode }) {
  return (
    <div className="mt-6 mb-2 flex min-w-0 items-baseline justify-between gap-3 first:mt-3">
      <h2 className={cn("text-[15px] font-extrabold tracking-tight", tone === "attention" && statusInkClass("attention"),
        tone === "alert" && "text-destructive")}>
        {title}<span className="ml-1.5 font-medium text-muted-foreground tabular-nums">{count}</span>
      </h2>
      {children ?? (note ? <span className="truncate text-[13px] text-muted-foreground">{note}</span> : null)}
    </div>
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
          if (event.key === "Enter" && text) { event.preventDefault(); onSend(text); }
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
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [writing, setWriting] = useState<string | null>(null);
  const choices = request.verb === "confirm" ? ["Yes", "No"] : request.verb === "choose" ? request.options : [];
  const { asked } = nornRequestWords(request.text);
  const settle = async (outcome: "answered" | "refused", text: string) => {
    setBusy(true);
    setError(null);
    try {
      const refusal = await postNornRequest(fetch, token, WEB_PROXY_ROUTES.channel_norn_request_answer(channelId, request.ref),
        { outcome, text });
      if (refusal) setError(refusal);
      else onSettled(outcome === "answered" ? <>You answered <Strong>{text}</Strong></> : "You declined");
    } catch (cause) {
      setError(userErrorMessage(cause, "Couldn't send your answer"));
    } finally {
      setBusy(false);
    }
  };
  const closes = request.by ? mobileChatTimeLabel(request.by) : null;
  return (
    <div className={cn(rowClass, open && openRowClass)} data-testid="overview-request" data-open={open || undefined}
      onClick={(event) => { if (opensRow(event)) onOpen(); }}>
      <div className="min-w-0">
        <button type="button" onClick={onOpen} aria-expanded={open}
          className="block text-left text-[15.5px] leading-snug font-semibold [overflow-wrap:anywhere]">{asked}</button>
        <NeedMeta where={where} who={request.asker} agent at={at} />
        {writing === null ? (
          <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
            {choices.map((choice, index) => (
              <button key={choice} type="button" disabled={busy}
                onClick={() => (takesWords(choice) ? setWriting(choice) : void settle("answered", choice))}
                className={actionClass({ variant: index === 0 ? "primary" : "secondary", size: "sm" })}>{choice}</button>
            ))}
            <button type="button" disabled={busy} onClick={() => setWriting("")}
              className={actionClass({ variant: "quiet", size: "sm" })}><PenLine className="size-3.5" />Write…</button>
            {/* A question that no longer matters is declined from here, without opening it. */}
            <button type="button" disabled={busy} onClick={() => void settle("refused", "Declined")}
              className={actionClass({ variant: "quiet", size: "sm" })}><X className="size-3.5" />Decline</button>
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
  const [busy, setBusy] = useState(false);
  const [writing, setWriting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const waiting = channel.attention?.lastMessage;
  return (
    <div className={cn(rowClass, open && openRowClass)} data-testid="overview-wait" data-open={open || undefined}
      onClick={(event) => { if (opensRow(event)) onOpen(); }}>
      <div className="min-w-0">
        <button type="button" onClick={onOpen} aria-expanded={open}
          className="line-clamp-2 text-left text-[15.5px] leading-snug font-semibold [overflow-wrap:anywhere]">
          {waiting?.bodyPreview || channel.name}
        </button>
        <NeedMeta where={channel.name ?? null} who={waiting?.from.label ?? null} agent={waiting?.from.kind === "agent"} at={at} />
        {writing ? (
          <Write placeholder={`Reply to ${waiting?.from.label ?? "them"}…`} busy={busy} onCancel={() => setWriting(false)}
            onSend={(text) => {
              setBusy(true);
              setError(null);
              void onReply(text).catch((cause: unknown) => setError(userErrorMessage(cause, "Couldn't send the message")))
                .finally(() => setBusy(false));
            }} />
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
  const [busy, setBusy] = useState(false);
  const [replying, setReplying] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const agent = resultAgent(result);
  const act = (work: Promise<void>) => {
    setBusy(true);
    setError(null);
    void work.catch((cause: unknown) => setError(userErrorMessage(cause, "Couldn't send the message"))).finally(() => setBusy(false));
  };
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
  onDiscuss }: PageOverviewProps) {
  const { user } = useAuth();
  const userId = user?.id ?? "";
  const phone = layout === "phone";
  const queryClient = useQueryClient();
  const overviewQuery = usePageOverview(spaceId, token, pages);
  const requestsQuery = useWaitingRequests(spaceId, token, channels);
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
  // A problem answered on this visit stands as its receipt above; it is in motion from the next visit on.
  const moving = lists.moving.filter(({ result }) => !problems.handled.has(resultKey(result)));
  const todo = (
    <div className="min-w-0" data-testid="overview-todo">
      {skeleton && <ContentSkeleton label="Loading overview" lines={5} className="mt-4" />}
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
          {showOlder && older.length > 0 && <div className="mt-1 rounded-2xl bg-foreground/[0.04] p-1.5">{older.map(needRow)}</div>}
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
      {!loading && left === 0 && (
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
  const fresh = changes.filter((change) => change.fresh).length;
  const changed = (
    <section className="min-w-0" data-testid="overview-changed">
      <Heading title="Changed" count={changes.length} note={fresh > 0 ? `${fresh} since you last looked` : "this week"} />
      {skeleton && changes.length === 0 && <ContentSkeleton label="Loading what changed" lines={6} className="mt-2" />}
      {changes.map((change, index) => (
        <div key={change.page.pageId}>
          {/* One list, the newest first, with the day each stretch is from. */}
          {change.daysAgo !== changes[index - 1]?.daysAgo && (
            <h3 className="mt-3 mb-1 text-[12.5px] font-bold text-muted-foreground first:mt-0" data-testid="overview-day">{dayLabel(change)}</h3>
          )}
          <button type="button" onClick={() => onOpenSection(change.page.pageId, change.result?.block?.id ?? null)}
            className="-mx-2 grid w-[calc(100%+1rem)] grid-cols-[1.5rem_minmax(0,1fr)_auto] items-start rounded-[10px] px-2 py-1.5 text-left hover:bg-foreground/[0.045]"
            data-testid="overview-change" data-fresh={change.fresh || undefined}>
            {change.result ? <ResultIcon kind={change.result.kind} className="size-[15px]" />
              : <FileText className="mt-[3px] size-[15px] shrink-0 text-muted-foreground" aria-hidden="true" />}
            <span className="min-w-0">
              <span className="flex min-w-0 items-center gap-1.5 text-sm font-semibold">
                <span className="truncate">{change.page.title}</span>
                {change.fresh && <span aria-label="Changed since you last looked" className="page-new-dot shrink-0" />}
              </span>
              {/* What the change resulted in, where the Hub kept that; otherwise how the page stands, in its own line. */}
              <span className="line-clamp-2 text-[13.5px] leading-snug text-muted-foreground">
                {change.result?.text ?? change.page.summary?.text}
              </span>
            </span>
            <span className="pl-2.5 text-[12.5px] leading-[21px] text-muted-foreground tabular-nums">{clock(change.at)}</span>
          </button>
        </div>
      ))}
      {!skeleton && changes.length === 0 && (
        <p className="px-0.5 py-2 text-sm text-muted-foreground">No page changed this week.</p>
      )}
    </section>
  );

  const total = handled + left;
  const strip = (
    <div className="flex min-w-0 flex-1 items-center gap-3 text-sm" data-testid="overview-strip">
      {!phone && (
        <span className="inline-flex items-center gap-1.5 text-[17px] font-extrabold tracking-tight">
          <LayoutDashboard className="size-[17px]" aria-hidden="true" />{OVERVIEW_TITLE}
        </span>
      )}
      <span className="ml-auto inline-flex items-center gap-3 text-[13.5px] text-muted-foreground">
        {left === 0 ? (
          <span className="inline-flex items-center gap-1.5 font-bold text-[oklch(0.45_0.12_155)]">
            <CircleCheck className="size-[17px]" aria-hidden="true" />All caught up
          </span>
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
    <div className="relative flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden" data-testid="pages-overview">
      {!phone && (
        <div className="app-page-band shrink-0 px-6 lg:px-12">
          <header className="app-band-header mx-auto flex w-full max-w-[1040px] items-center">{strip}</header>
        </div>
      )}
      <div className={phone ? "app-mobile-page-article min-h-0 min-w-0 flex-1 overflow-y-auto px-6 pb-32"
        : "app-page-article @container min-h-0 min-w-0 flex-1 overflow-y-auto px-6 pb-24 lg:px-12"}>
        {/* Where the surface has the width for both, what changed takes the wide column and what waits stands
            beside it. Under that width, and on a phone, it is one column: what waits, then what changed. */}
        <div className={cn("mx-auto w-full max-w-[1040px]", !phone
          && "items-start gap-x-9 @[760px]:grid @[760px]:grid-flow-dense @[760px]:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]")}>
          {phone && <div className="flex h-10 items-center">{strip}</div>}
          <div className="min-w-0 @[760px]:col-start-2">{todo}</div>
          <div className="min-w-0 @[760px]:col-start-1">{changed}</div>
        </div>
      </div>
    </div>
  );
}
