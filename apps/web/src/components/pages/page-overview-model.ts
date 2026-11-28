import type { PageOverview, PageResult } from "@xmatrix/protocol";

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

/** A page that changed in the week, as the Overview lists it. */
export interface OverviewChange<Page> {
  page: Page;
  /** When it last changed. */
  at: string;
  /** The day it last changed, in the reader's own days: 0 is today, 1 yesterday. */
  daysAgo: number;
  /** What that change resulted in, where the Hub kept it. The page's own line says how it stands otherwise. */
  result: PageResult | null;
  /** It changed after the reader last looked at the Overview. */
  fresh: boolean;
}

/**
 * What changed: every page whose head moved within the week, the newest first. This is what the
 * Overview is for, and it needs nothing kept for it: a page says when it changed and, in its one line,
 * how it stands now. A result says more where the Hub has one for the page's head; a problem is listed
 * on its own until it is handled, so it is not the page's line here.
 */
export function overviewChanges<Page extends { pageId: string; headRevision: number; updatedAt: string }>(pages: readonly Page[],
  overview: PageOverview, now: Date): OverviewChange<Page>[] {
  const from = now.getTime() - WEEK_MS;
  const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const seen = overview.seenAt ? Date.parse(overview.seenAt) : Number.NEGATIVE_INFINITY;
  const results = new Map(overview.results.filter((result) => result.kind !== "problem").map((result) => [resultKey(result), result]));
  const changes: OverviewChange<Page>[] = [];
  for (const page of pages) {
    const time = Date.parse(page.updatedAt);
    if (!(time > from)) continue;
    changes.push({ page, at: page.updatedAt, daysAgo: time >= midnight ? 0 : Math.ceil((midnight - time) / DAY_MS),
      result: results.get(resultKey({ pageId: page.pageId, revision: page.headRevision })) ?? null, fresh: time > seen });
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
