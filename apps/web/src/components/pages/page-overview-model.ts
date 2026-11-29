import { PAGE_BRIEFING_WINDOWS, pageBriefingWindow, type PageBriefingWindowKey, type PageOverview, type PageResult } from "@xmatrix/protocol";

/**
 * The Overview (docs/design/pages-overview.md) as its view reads it: what
 * changed in the week, and what a reader has to handle. Kept apart from the
 * view so it can be checked without drawing anything.
 */

/** The Overview's place among a Space's pages: opened and linked as a page is, but it is not one. */
export const OVERVIEW_PAGE_ID = "overview";
export const OVERVIEW_TITLE = "Overview";

/** The label over the Overview's row in the Pages list while something there is for the reader. */
export const OVERVIEW_AWAY_LABEL = "While you were away";

const DAY_MS = 24 * 60 * 60 * 1000;
/** As far back as the Overview looks: the week's changes, and what was asked within it. */
const WEEK_MS = 7 * DAY_MS;

export const resultKey = (result: Pick<PageResult, "pageId" | "revision">) => `${result.pageId}:${result.revision}`;

export interface OverviewLists {
  /** Problems the reader has neither answered nor checked off. */
  problems: PageResult[];
  /** Problems they answered, with the conversation they answered in: the answer comes back there. */
  moving: Array<{ result: PageResult; conversationId: string }>;
}

/** The problems among the week's results, each newest first: a problem waits until it is handled. */
export function overviewLists(overview: PageOverview): OverviewLists {
  const handled = new Map(overview.handled.map((mark) => [resultKey(mark), mark]));
  const lists: OverviewLists = { problems: [], moving: [] };
  for (const result of overview.results) {
    if (result.kind !== "problem") continue;
    const mark = handled.get(resultKey(result));
    if (!mark) lists.problems.push(result);
    else if (mark.conversationId) lists.moving.push({ result, conversationId: mark.conversationId });
  }
  return lists;
}

/** One of the Overview's stretches as of a moment: the last 24 hours, 7 days, 30 days or year. */
export interface OverviewWindow {
  key: PageBriefingWindowKey;
  from: string;
  to: string;
}

/**
 * The Overview's stretches, the narrowest first: a pyramid, each told whole as one briefing
 * (docs/design/pages-overview.md §2). They end at the close of the hour, so they are the same all that hour.
 */
export function overviewWindows(now: Date): OverviewWindow[] {
  return PAGE_BRIEFING_WINDOWS.map(({ key }) => ({ key, ...pageBriefingWindow(now.getTime(), key) }));
}

/** A page that changed in the week, as the Overview counts it. */
export interface OverviewChange<Page> {
  page: Page;
  /** When it last changed. */
  at: string;
  /** It changed after the reader last looked at the Overview. */
  fresh: boolean;
}

/**
 * The pages whose head moved within the week, the newest first: how many changed since the reader last
 * looked, and how far they have seen once they leave. What the changes come to is told by the day's
 * briefing, which the Hub writes from the changes themselves.
 */
export function overviewChanges<Page extends { updatedAt: string }>(pages: readonly Page[], overview: Pick<PageOverview, "seenAt">,
  now: Date): OverviewChange<Page>[] {
  const from = now.getTime() - WEEK_MS;
  const seen = overview.seenAt ? Date.parse(overview.seenAt) : Number.NEGATIVE_INFINITY;
  const changes: OverviewChange<Page>[] = [];
  for (const page of pages) {
    const time = Date.parse(page.updatedAt);
    if (time > from) changes.push({ page, at: page.updatedAt, fresh: time > seen });
  }
  return changes.sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
}

/**
 * How far the reader has now seen, once they leave: the newest of the results they were shown, when
 * that is past where they stood. Null when they were shown nothing newer.
 */
export function overviewSeenThrough(seenAt: string | null, shown: readonly Pick<PageResult, "createdAt">[]): string | null {
  let newest = seenAt ? Date.parse(seenAt) : Number.NEGATIVE_INFINITY;
  let through: string | null = null;
  for (const result of shown) {
    const at = Date.parse(result.createdAt);
    if (at > newest) { newest = at; through = result.createdAt; }
  }
  return through;
}

/**
 * What waits, by when it was asked: within the week the Overview covers, and before it. A request asked
 * without a deadline stays open until it is answered, so what was asked weeks ago can still wait; it is
 * kept apart, so it does not stand in front of the week. What has no time is taken as recent.
 */
export function overviewNeedsByAge<Need extends { at: string }>(needs: readonly Need[], now: Date): { recent: Need[]; older: Need[] } {
  const from = now.getTime() - WEEK_MS;
  const recent: Need[] = [], older: Need[] = [];
  for (const need of needs) (Date.parse(need.at) <= from ? older : recent).push(need);
  return { recent, older };
}

/** Something the reader handled on this visit: the item as it stood, and the key of the one it followed. */
export interface OverviewHandled<Item> { item: Item; after: string | null }

/**
 * A list as its reader works through it: what it holds now, with what they handled on this visit kept
 * where it stood after the list itself let it go. Nothing moves from under their hands.
 */
export function overviewKept<Item>(current: readonly Item[], keyOf: (item: Item) => string,
  handled: ReadonlyMap<string, OverviewHandled<Item>>): Item[] {
  const kept = [...current];
  for (const [key, { item, after }] of handled) {
    if (kept.some((other) => keyOf(other) === key)) continue;
    kept.splice(after === null ? 0 : kept.findIndex((other) => keyOf(other) === after) + 1, 0, item);
  }
  return kept;
}

/** A conversation whose declared wait is on the reader, as the conversation list knows it. */
export interface OverviewWaitSource {
  id: string;
  attention?: { unreadAttentionCount?: number; lastMessageId?: string; lastAttentionAt?: string;
    lastMessage?: { sentAt?: string } | null } | null;
}

/** Something that waits on the reader: a request they hold, or a conversation whose message waits on them. */
export type OverviewNeed<Request, Channel> = { key: string; at: string }
  & ({ kind: "request"; request: Request } | { kind: "wait"; channel: Channel });

/**
 * What waits on the reader as one list, the newest first: what was asked today leads what has gone
 * unanswered for weeks, and each carries when it was asked so the two are told apart.
 */
export function overviewNeeds<Request extends { deliveredAt: string; card: { ref: string } }, Channel extends OverviewWaitSource>(
  requests: readonly Request[], waits: readonly Channel[]): OverviewNeed<Request, Channel>[] {
  const needs: OverviewNeed<Request, Channel>[] = [
    ...requests.map((request) => ({ kind: "request" as const, key: `request:${request.card.ref}`, at: request.deliveredAt, request })),
    ...waits.map((channel) => ({ kind: "wait" as const, key: `wait:${channel.id}`,
      at: channel.attention?.lastMessage?.sentAt ?? channel.attention?.lastAttentionAt ?? "", channel })),
  ];
  const time = (need: { at: string }) => Date.parse(need.at) || 0;
  return needs.sort((a, b) => time(b) - time(a));
}

/**
 * The conversations that wait on the reader apart from the requests already listed: a request's card
 * is itself a wait in its conversation, and is not listed twice.
 */
export function overviewWaits<Channel extends OverviewWaitSource>(channels: readonly Channel[],
  requests: ReadonlyArray<{ channelId: string; messageId: string }>): Channel[] {
  return channels.filter((channel) => {
    const waiting = channel.attention?.unreadAttentionCount ?? 0;
    if (waiting <= 0) return false;
    const cards = requests.filter((request) => request.channelId === channel.id);
    return waiting > cards.length || !cards.some((card) => card.messageId === channel.attention?.lastMessageId);
  });
}

/** Changes whenever what waits on the reader in these conversations does: the list of their requests is read again then. */
export function overviewAttentionKey(channels: readonly OverviewWaitSource[]): string {
  return channels.filter((channel) => (channel.attention?.unreadAttentionCount ?? 0) > 0)
    .map((channel) => `${channel.id}:${channel.attention?.unreadAttentionCount}:${channel.attention?.lastMessageId ?? ""}`).join("|");
}

/** The Agent that made a change, as it is addressed (`claude:4`), when one did. */
export function resultAgent(result: Pick<PageResult, "authors">): string | null {
  return result.authors.find((author) => author.kind === "agent")?.label ?? null;
}

/** One concrete signal shown on a phone's Pages list when no briefing is written yet. */
export interface OverviewDigestSignal {
  key: string;
  kind: "problem" | "need" | "change";
  text: string;
}

/**
 * The highest-signal concrete items to surface directly on a phone when no briefing is written yet:
 * unhandled problems lead, then recent questions/waits asked this week, then pages that changed since
 * the reader last looked.
 */
export function overviewDigestSignals(input: {
  problems: ReadonlyArray<Pick<PageResult, "pageId" | "revision" | "text">>;
  needs: ReadonlyArray<{ key: string; text: string }>;
  changes: ReadonlyArray<{ page: { pageId: string; title: string; summary?: { text: string } | null }; fresh: boolean }>;
}, limit = 2): OverviewDigestSignal[] {
  const signals: OverviewDigestSignal[] = [];
  const push = (kind: OverviewDigestSignal["kind"], key: string, text: string) => {
    const clean = text.trim();
    if (!clean || signals.length >= limit) return;
    signals.push({ key, kind, text: clean });
  };
  for (const problem of input.problems) push("problem", `problem:${resultKey(problem)}`, problem.text);
  for (const need of input.needs) push("need", need.key, need.text);
  for (const change of input.changes) {
    if (!change.fresh) continue;
    const summary = change.page.summary?.text?.trim();
    push("change", `change:${change.page.pageId}`, summary ? `${change.page.title} — ${summary}` : change.page.title);
  }
  return signals;
}

/**
 * Changes whenever a page's head or its summary does. A result is written with its page's summary,
 * so the Overview is read again then: it rides the tree's refresh and has no clock of its own.
 */
export function overviewTreeKey(pages: ReadonlyArray<{ headRevision: number; summary?: { revision: number } | null }>): string {
  let heads = 0;
  let summaries = 0;
  for (const page of pages) {
    heads += page.headRevision;
    summaries += page.summary?.revision ?? 0;
  }
  return `${pages.length}:${heads}:${summaries}`;
}
