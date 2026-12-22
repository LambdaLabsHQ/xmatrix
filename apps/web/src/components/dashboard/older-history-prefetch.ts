import { canPrefetchInBackground } from "./mobile-dock-policy";
import { type ChannelMessage, type ChannelOpenBundle } from "@xmatrix/protocol";
import { pemOlderHistoryQueryScopeKey, pemOlderPageAdvancedCursor, pemPlanNextOlderPrefetchCursor } from "#mbt/page_editor_models";
import { untilCallerAborts } from "../../lib/query/caller-abort";
import {
  earliestPositionCursor,
  type HistoryPositionCursor,
} from "./channel-history";

/** Number of older pages (each 50 messages = 100 messages total) staged ahead in RAM. */
const OLDER_HISTORY_LOOKAHEAD_PAGES = 2;

/** Bounded LRU ceiling on channels holding staged lookahead pages in memory. */
const OLDER_HISTORY_LOOKAHEAD_MAX_CHANNELS = 6;

/** Staged pages expire after this window if untouched; contentRevision changes invalidate immediately. */
const OLDER_HISTORY_LOOKAHEAD_TTL_MS = 5 * 60_000;

/** Interactive older-page fetch timeout (fail fast instead of stalling 20s x 3 retries). */
export const OLDER_HISTORY_FETCH_TIMEOUT_MS = 10_000;

export interface OlderHistoryPagePayload {
  readonly messages: readonly ChannelMessage[];
  readonly hasMore: boolean;
  readonly contentRevision?: number;
  readonly openBundle?: ChannelOpenBundle | null;
}

export interface PrefetchedOlderPage {
  readonly cursor: HistoryPositionCursor;
  readonly nextCursor: HistoryPositionCursor | undefined;
  readonly messages: readonly ChannelMessage[];
  readonly hasMore: boolean;
  readonly contentRevision: number;
  readonly serverContentRevision?: number;
  readonly fetchedAt: number;
  readonly openBundle?: ChannelOpenBundle | null;
}

function olderHistoryCursorKey(cursor: HistoryPositionCursor): string {
  return `${cursor.beforePosition}\0${cursor.beforeMessageId ?? ""}`;
}

/**
 * Older `beforePosition` pages depend on `contentRevision` (edits, recalls,
 * deletes), NEVER on `historyHeadSequence` (tail appends at the bottom of the
 * channel). Keeping `historyHeadSequence` out of the query key preserves cache
 * hits across active conversations where agents or people append new blocks.
 */
export function olderHistoryQueryScopeKey(contentRevision: number | undefined): number {
  return pemOlderHistoryQueryScopeKey(contentRevision !== undefined, contentRevision ?? 0);
}

/**
 * Pure check: whether a newly received message landed before `olderCursor` in
 * document order (e.g. an `under:` / `after:` mid-document insert above the
 * loaded window). Tail appends after the cursor return false and leave staged
 * lookahead pages intact.
 */
export function isMessageBeforePositionCursor(
  message: Pick<ChannelMessage, "messageId" | "position" | "sequence">,
  cursor: HistoryPositionCursor | undefined,
): boolean {
  if (!cursor) return false;
  const messageCursor = earliestPositionCursor([message]);
  if (!messageCursor) return false;
  return olderPageAdvancedCursor(cursor, messageCursor);
}

/**
 * Pure check: whether `page` made strictly backward cursor progress past
 * `requestedCursor`. Guards against server/filter no-progress loops when
 * `hasMore` is true.
 */
export function olderPageAdvancedCursor(
  requestedCursor: HistoryPositionCursor | undefined,
  nextCursor: HistoryPositionCursor | undefined,
): boolean {
  return pemOlderPageAdvancedCursor(
    requestedCursor !== undefined,
    requestedCursor?.beforePosition ?? "",
    requestedCursor?.beforeMessageId ?? "",
    nextCursor !== undefined,
    nextCursor?.beforePosition ?? "",
    nextCursor?.beforeMessageId ?? "",
  );
}


/**
 * Pure synchronous lookup of a valid staged older page for `(cursor, contentRevision)`.
 * Returns `undefined` on miss, revision mismatch, or TTL expiry.
 */
function takeReadyOlderPage(
  pages: ReadonlyMap<string, PrefetchedOlderPage> | undefined,
  cursor: HistoryPositionCursor,
  contentRevision: number,
  nowMs: number,
  ttlMs: number = OLDER_HISTORY_LOOKAHEAD_TTL_MS,
): PrefetchedOlderPage | undefined {
  if (!pages) return undefined;
  const entry = pages.get(olderHistoryCursorKey(cursor));
  if (!entry) return undefined;
  if (entry.contentRevision !== contentRevision) return undefined;
  if (nowMs - entry.fetchedAt > ttlMs) return undefined;
  return entry;
}

/**
 * Pure lookahead planner: walks up to `maxDepth` contiguous staged pages from
 * `startCursor` and returns the first missing cursor to fetch ahead, or `null`
 * once `maxDepth` pages are staged or the beginning of the channel is reached.
 */
export function planNextOlderPrefetchCursor(
  startCursor: HistoryPositionCursor | undefined,
  pages: ReadonlyMap<string, PrefetchedOlderPage> | undefined,
  contentRevision: number,
  nowMs: number,
  maxDepth: number = OLDER_HISTORY_LOOKAHEAD_PAGES,
  ttlMs: number = OLDER_HISTORY_LOOKAHEAD_TTL_MS,
): HistoryPositionCursor | null {
  const entries = pages
    ? Array.from(pages.values(), (entry) => ({
        beforePosition: entry.cursor.beforePosition,
        beforeMessageId: entry.cursor.beforeMessageId,
        contentRevision: entry.contentRevision,
        fetchedAt: entry.fetchedAt,
        hasMore: entry.hasMore,
        hasNextCursor: entry.nextCursor !== undefined,
        nextBeforePosition: entry.nextCursor?.beforePosition ?? "",
        nextBeforeMessageId: entry.nextCursor?.beforeMessageId,
      }))
    : [];
  const planned = pemPlanNextOlderPrefetchCursor(
    startCursor !== undefined,
    startCursor?.beforePosition ?? "",
    startCursor?.beforeMessageId,
    entries,
    contentRevision,
    nowMs,
    maxDepth,
    ttlMs,
  );
  if (!planned) return null;
  return planned.beforeMessageId !== undefined
    ? { beforePosition: planned.beforePosition, beforeMessageId: planned.beforeMessageId }
    : { beforePosition: planned.beforePosition };
}

type OlderHistoryPageFetcher = (
  cursor: HistoryPositionCursor,
  signal?: AbortSignal,
) => Promise<OlderHistoryPagePayload>;

/**
 * Per-account bounded lookahead buffer for older channel history pages.
 *
 * - Synchronous `takeReady()` commits staged pages in microseconds with zero
 *   network wait and zero loading-spinner flicker.
 * - `getOrFetch()` joins an already in-flight background prefetch instead of
 *   aborting and duplicating it.
 * - `warmAhead()` chains up to `OLDER_HISTORY_LOOKAHEAD_PAGES` pages ahead via
 *   a plain `async` + `AbortSignal` loop.
 */
export function createOlderHistoryPrefetcher(
  options: {
    readonly maxChannels?: number;
    readonly maxDepth?: number;
    readonly ttlMs?: number;
    readonly now?: () => number;
  } = {},
) {
  const maxChannels = options.maxChannels ?? OLDER_HISTORY_LOOKAHEAD_MAX_CHANNELS;
  const maxDepth = options.maxDepth ?? OLDER_HISTORY_LOOKAHEAD_PAGES;
  const ttlMs = options.ttlMs ?? OLDER_HISTORY_LOOKAHEAD_TTL_MS;
  const now = options.now ?? Date.now;

  interface InFlightOlderPage {
    readonly channelId: string;
    readonly origin: "warm" | "foreground";
    readonly abortController: AbortController;
    readonly promise: Promise<PrefetchedOlderPage>;
  }

  // Insertion-ordered LRU map: channelId -> (cursorKey -> PrefetchedOlderPage).
  const readyByChannel = new Map<string, Map<string, PrefetchedOlderPage>>();
  // Deduplicates concurrent fetches for the exact same (channel, revision, cursor).
  const inFlight = new Map<string, InFlightOlderPage>();
  // Monotonic per-channel epoch so invalidated in-flight fetches never repopulate readyByChannel.
  const channelEpoch = new Map<string, number>();

  const startInFlight = (
    channelId: string,
    cursor: HistoryPositionCursor,
    contentRevision: number,
    flightKey: string,
    origin: "warm" | "foreground",
    fetcher: OlderHistoryPageFetcher,
  ): InFlightOlderPage => {
    const abortController = new AbortController();
    const promise = (async (): Promise<PrefetchedOlderPage> => {
      const payload = await fetcher(cursor, abortController.signal);
      const effectiveRevision = payload.contentRevision ?? contentRevision;
      return {
        cursor,
        nextCursor: earliestPositionCursor(payload.messages),
        messages: payload.messages,
        hasMore: payload.hasMore,
        contentRevision: effectiveRevision,
        serverContentRevision: payload.contentRevision,
        fetchedAt: now(),
        ...(payload.openBundle ? { openBundle: payload.openBundle } : {}),
      };
    })();
    const entry: InFlightOlderPage = { channelId, origin, abortController, promise };
    inFlight.set(flightKey, entry);
    const cleanup = () => {
      if (inFlight.get(flightKey) === entry) inFlight.delete(flightKey);
    };
    // Observe both fulfillment and rejection so a failed background or timed-out
    // fetch never leaks an unhandledrejection (XMATRIX-WEB-19).
    promise.then(cleanup, cleanup);
    return entry;
  };

  const abortWarmInFlight = (targetChannelId?: string): void => {
    for (const [key, entry] of inFlight.entries()) {
      if (entry.origin !== "warm") continue;
      if (targetChannelId !== undefined && entry.channelId !== targetChannelId) continue;
      inFlight.delete(key);
      entry.abortController.abort();
    }
  };

  const touchChannel = (channelId: string): Map<string, PrefetchedOlderPage> => {
    let pages = readyByChannel.get(channelId);
    if (pages) {
      readyByChannel.delete(channelId);
      readyByChannel.set(channelId, pages);
      return pages;
    }
    pages = new Map();
    readyByChannel.set(channelId, pages);
    while (readyByChannel.size > maxChannels) {
      const oldest = readyByChannel.keys().next().value;
      if (oldest === undefined) break;
      readyByChannel.delete(oldest);
    }
    return pages;
  };

  const storeReady = (channelId: string, page: PrefetchedOlderPage): void => {
    const pages = touchChannel(channelId);
    const key = olderHistoryCursorKey(page.cursor);
    pages.delete(key);
    pages.set(key, page);
    // Keep only bounded recent entries per channel so memory never grows unbounded.
    const maxEntriesPerChannel = Math.max(4, maxDepth * 3);
    while (pages.size > maxEntriesPerChannel) {
      const oldest = pages.keys().next().value;
      if (oldest === undefined) break;
      pages.delete(oldest);
    }
  };

  const invalidateChannel = (channelId: string): void => {
    readyByChannel.delete(channelId);
    channelEpoch.set(channelId, (channelEpoch.get(channelId) ?? 0) + 1);
    abortWarmInFlight(channelId);
  };

  const invalidateAll = (): void => {
    for (const id of readyByChannel.keys()) {
      channelEpoch.set(id, (channelEpoch.get(id) ?? 0) + 1);
    }
    readyByChannel.clear();
    abortWarmInFlight();
  };

  /** Synchronous microsecond-level read + consume if the exact page is already staged. */
  const takeReady = (
    channelId: string,
    cursor: HistoryPositionCursor,
    contentRevision: number,
  ): PrefetchedOlderPage | undefined => {
    const pages = readyByChannel.get(channelId);
    const ready = takeReadyOlderPage(pages, cursor, contentRevision, now(), ttlMs);
    if (!ready || !pages) return undefined;
    pages.delete(olderHistoryCursorKey(cursor));
    touchChannel(channelId);
    return ready;
  };

  /** Returns a staged page, joins an in-flight fetch, or fetches once. */
  const getOrFetch = async (
    channelId: string,
    cursor: HistoryPositionCursor,
    contentRevision: number,
    fetcher: OlderHistoryPageFetcher,
    signal?: AbortSignal,
  ): Promise<PrefetchedOlderPage> => {
    const ready = takeReady(channelId, cursor, contentRevision);
    if (ready) return ready;

    const cursorKey = olderHistoryCursorKey(cursor);
    const flightKey = `${channelId}\0${contentRevision}\0${cursorKey}`;
    const existing = inFlight.get(flightKey);
    if (existing) {
      try {
        const page = await untilCallerAborts(existing.promise, signal);
        // Caller consumed it; remove from staged ready map if stored by background warm.
        readyByChannel.get(channelId)?.delete(cursorKey);
        return page;
      } catch (error) {
        if (signal?.aborted || existing.origin !== "warm") throw error;
        // A background lookahead that already spent most of its deadline or was
        // invalidated must not immediately fail a foreground scroll/click: clear
        // it and recover once with a fresh foreground fetch.
        if (inFlight.get(flightKey) === existing) inFlight.delete(flightKey);
      }
    }

    const epochAtStart = channelEpoch.get(channelId) ?? 0;
    const entry = startInFlight(channelId, cursor, contentRevision, flightKey, "foreground", fetcher);
    const page = await untilCallerAborts(entry.promise, signal);
    if ((channelEpoch.get(channelId) ?? 0) === epochAtStart) {
      readyByChannel.get(channelId)?.delete(cursorKey);
    }
    return page;
  };

  /**
   * Background `async` + `AbortSignal` lookahead loop: keeps up to `maxDepth`
   * older pages staged in memory ahead of `startCursor`.
   */
  const warmAhead = async (input: {
    readonly channelId: string;
    readonly startCursor: HistoryPositionCursor;
    readonly contentRevision: number;
    readonly fetcher: OlderHistoryPageFetcher;
    readonly signal: AbortSignal;
  }): Promise<void> => {
    const { channelId, startCursor, contentRevision, fetcher, signal } = input;
    const epochAtStart = channelEpoch.get(channelId) ?? 0;
    while (!signal.aborted && canPrefetchInBackground()) {
      if ((channelEpoch.get(channelId) ?? 0) !== epochAtStart) return;
      const nextCursor = planNextOlderPrefetchCursor(
        startCursor,
        readyByChannel.get(channelId),
        contentRevision,
        now(),
        maxDepth,
        ttlMs,
      );
      if (!nextCursor) return;
      const cursorKey = olderHistoryCursorKey(nextCursor);
      const flightKey = `${channelId}\0${contentRevision}\0${cursorKey}`;
      const entry = inFlight.get(flightKey)
        ?? startInFlight(channelId, nextCursor, contentRevision, flightKey, "warm", fetcher);
      let page: PrefetchedOlderPage;
      try {
        page = await untilCallerAborts(entry.promise, signal);
      } catch {
        return;
      }
      if (signal.aborted || (channelEpoch.get(channelId) ?? 0) !== epochAtStart) return;
      // If the server reported a newer contentRevision than we started with,
      // store under that revision and stop chaining under the stale one.
      storeReady(channelId, page);
      if (page.contentRevision !== contentRevision) return;
      if (!page.hasMore || !olderPageAdvancedCursor(nextCursor, page.nextCursor)) return;
    }
  };

  return {
    takeReady,
    getOrFetch,
    warmAhead,
    invalidateChannel,
    invalidateAll,
    hasReady: (channelId: string, cursor: HistoryPositionCursor, contentRevision: number): boolean =>
      Boolean(takeReadyOlderPage(readyByChannel.get(channelId), cursor, contentRevision, now(), ttlMs)),
    hasInFlight: (channelId: string, cursor: HistoryPositionCursor, contentRevision: number): boolean =>
      inFlight.has(`${channelId}\0${contentRevision}\0${olderHistoryCursorKey(cursor)}`),
  };
}
