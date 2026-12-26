import { whilePageActive } from "@/lib/connectivity/connectivity";
import type { QueryClient } from "@tanstack/react-query";
import type { ChannelSnapshot } from "@xmatrix/protocol";
import { warmupDispatchCount } from "@xmatrix/core-mbt";
import { useCallback, useEffect, useRef, type RefObject } from "react";
import {
  HISTORY_WARMUP_BATCH_SIZE,
  HISTORY_WARMUP_CHANNELS,
  HISTORY_WARMUP_CONCURRENCY,
  HISTORY_WARMUP_DELAY_MS,
  OPEN_BUNDLE_WARMUP_MAX_CHANNELS,
  type ChannelCatalogVersion,
  type HistoryWarmupTarget,
  channelsToWarmHistory,
  openingWarmupCandidates,
  isCachedHistoryStaleForChannel,
  newestSequence,
} from "./channel-history-warmup";
import {
  applyChannelOpenBundleToCaches,
  hydrateMissingWindowLayoutDeps,
  needsMoreOpeningRows,
  prefetchMissingInlineDiffBaselines,
  prefetchMissingLinkedPageDocuments,
  prefetchMissingPageEditSnapshots,
  seedEmptyConversationMemory,
  seedBundledPageEdits,
  seedBundledPageSummaries,
} from "./channel-open-bundle-cache";
import {
  isMobilePowerClient,
  canPrefetchInBackground,
  resolveChannelWarmupBudget,
} from "./mobile-dock-policy";
import {
  hasOpeningContext,
  openingInlineDiffBaselines,
  openingInlineLinkedPageIds,
  openingTailEdits,
} from "./channel-opening-context";
import {
  fetchChannelHistory,
  fetchChannelHistoryTailsBatch,
  type ChannelHistoryPage,
} from "./workspace-admin-views";
import { INITIAL_HISTORY_LIMIT, WARMUP_TAIL_HISTORY_LIMIT } from "./workspace-shell-constants";
import { requireSnapshot } from "./channel-history-input";
import type { ChannelHistoryReadContext } from "./channel-history-read";
import type { HistoryBook } from "./channel-history-book";
import { useStableCallback } from "./workspace-shell-helpers";

const OPEN_BUNDLE_WARMUP_CONCURRENCY = 2;
type BundleTarget = HistoryWarmupTarget & { spaceId: string; socketConnection: object | null };

/** Prefer search and visible rows without growing the background read budget. */
export function useChannelHistoryWarmup(input: Pick<ChannelHistoryReadContext, "historyPreloadRef" | "historyPreloadKey"> & {
  token: string | undefined;
  userId: string | null | undefined;
  queryClient: QueryClient;
  /** Signed in and past the startup critical path. */
  ready: boolean;
  spaceId: string | null;
  spaceMetadata?: Record<string, unknown> | null;
  channels: readonly ChannelSnapshot[];
  selectedChannelId: string | null;
  selectedChannelIdRef: RefObject<string | null>;
  historyBook: Pick<HistoryBook, "get" | "warmPage" | "hasLocalChanges">;
  /** Changes each time the live socket connects; a new connection may leave windows behind. */
  socketConnection: object | null;
  /** The live socket is up; while it is down no window can be shown current. */
  socketLive: () => boolean;
  /** The live socket has delivered every message since this Channel's window was read. */
  historyTailContiguous: (channelId: string) => boolean;
  /** Starts a read; what it returns marks the Channel's window as read then, if the socket held meanwhile. */
  beginHistoryTailRead: () => (channelId: string) => void;
  /** Optional write-through hook so warmed windows also persist to durable tail cache. */
  onWarmed?: (channelId: string) => void;
  /** Records the authoritative sequence head of a warmed tail for conditional WS focus. */
  noteAuthoritativeHistoryHead?: (channelId: string, headSequence: number | undefined) => void;
  /** Optional monotonic high-water catalog getter so late catalog rollbacks never admit stale warmups. */
  getCatalogChannel?: (channelId: string) => ChannelCatalogVersion | undefined;
}) {
  const {
    token, userId, queryClient, ready, spaceId, spaceMetadata, channels, selectedChannelId, selectedChannelIdRef, historyBook,
    socketConnection, historyPreloadRef, historyPreloadKey,
  } = input;
  const socketLive = useStableCallback(input.socketLive);
  const historyTailContiguous = useStableCallback(input.historyTailContiguous);
  const beginHistoryTailRead = useStableCallback(input.beginHistoryTailRead);
  const onWarmed = useStableCallback((channelId: string) => input.onWarmed?.(channelId));
  const noteAuthoritativeHistoryHead = useStableCallback(
    (channelId: string, headSequence: number | undefined) => input.noteAuthoritativeHistoryHead?.(channelId, headSequence),
  );
  const getCatalogChannel = useStableCallback(
    (channelId: string) => input.getCatalogChannel?.(channelId),
  );
  const isListed = useStableCallback((channelId: string, requestedSpaceId: string) =>
    input.spaceId === requestedSpaceId &&
    input.channels.some((row) => row.id === channelId && row.spaceId === requestedSpaceId),
  );
  const sidebar = useRef<{ rows: readonly ChannelSnapshot[]; first: number }>({ rows: [], first: 0 });
  const search = useRef<readonly ChannelSnapshot[]>([]);
  const batchSupportedRef = useRef(true);
  const queueRef = useRef<{
    token: string;
    controller: AbortController;
    /** Each Channel's last read: when, for which head & contentRevision, and on which socket connection. */
    attempts: Map<string, { at: number; head: number; contentRevision?: number; socketConnection: object | null; read: boolean; retryOmission?: boolean }>;
    /** One background attempt per Channel head/revision on this connection. */
    bundleAttempts: Map<string, { head: number; contentRevision?: number; socketConnection: object | null }>;
    nextBundle: () => BundleTarget | undefined;
    bundleLanes: number;
    nextBatch: () => {
      targets: HistoryWarmupTarget[];
      spaceId: string;
      socketConnection: object | null;
    } | null;
    trigger: () => void;
    timer?: ReturnType<typeof setTimeout>;
    lanes: number;
  } | null>(null);

  useEffect(() => {
    if (!token) return;
    const queue: NonNullable<typeof queueRef.current> = {
      token, controller: new AbortController(), attempts: new Map(), bundleAttempts: new Map(),
      nextBundle: () => undefined, bundleLanes: 0, nextBatch: () => null,
      trigger: () => {}, lanes: 0,
    };
    queueRef.current = queue;
    const stop = whilePageActive(() => {
      queue.trigger();
      return () => {
        clearTimeout(queue.timer);
        queue.timer = undefined;
      };
    });
    return () => {
      stop();
      queue.controller.abort();
      if (queueRef.current === queue) queueRef.current = null;
    };
  }, [token]);

  useEffect(() => {
    const queue = queueRef.current;
    if (!queue || queue.token !== token) return;
    const hasCurrentHistory = (id: string, head: number, contentRevision?: number) => {
      const cached = historyBook.get(id);
      if (!cached || newestSequence(cached.messages) < head) return false;
      if (contentRevision !== undefined && (cached.contentRevision ?? 0) < contentRevision) {
        return false;
      }
      return !socketLive() || historyTailContiguous(id);
    };
    const lastAttemptAt = (id: string, head: number, contentRevision?: number) => {
      const attempt = queue.attempts.get(id);
      if (!attempt || attempt.head < head || attempt.socketConnection !== socketConnection) return undefined;
      if (contentRevision !== undefined && (attempt.contentRevision ?? 0) < contentRevision) return undefined;
      if (attempt.retryOmission) return undefined;
      return attempt.read ? Number.POSITIVE_INFINITY : attempt.at;
    };
    const activeWarmupBudget = () => resolveChannelWarmupBudget({
      maxChannels: HISTORY_WARMUP_CHANNELS,
      batchSize: HISTORY_WARMUP_BATCH_SIZE,
      limit: WARMUP_TAIL_HISTORY_LIMIT,
    });
    const priority = (limit: number) => openingWarmupCandidates({
      spaceId, channels, sidebar: sidebar.current.rows, first: sidebar.current.first,
      search: search.current, limit,
    });
    // An in-flight lane may resume after a Space or socket change. Take the
    // request scope and heads from the same selection as the IDs, once.
    queue.nextBatch = () => {
      if (!ready || !spaceId) return null;
      const budget = activeWarmupBudget();
      if (budget.maxChannels <= 0 || budget.batchSize <= 0) return null;
      const request = {
        spaceId,
        selectedChannelId: selectedChannelIdRef.current,
        hasCurrentHistory,
        lastAttemptAt,
        now: Date.now(),
        batchSize: batchSupportedRef.current ? budget.batchSize : 1,
      };
      // Reconsider the current viewport between batches. Never leave a visible
      // target waiting behind the rest of a previous catalog page.
      const mobile = isMobilePowerClient();
      const base = channelsToWarmHistory({
        ...request, channels: mobile ? channels : priority(budget.maxChannels), limit: budget.maxChannels,
      });
      const extra = search.current.length ? search.current : sidebar.current.rows;
      const targets = base.length ? base : channelsToWarmHistory({ ...request, channels: extra, limit: extra.length });
      return targets.length ? { targets, spaceId, socketConnection } : null;
    };
    const { signal } = queue.controller;
    const channelById = new Map(channels.map((ch) => [ch.id, ch] as const));
    const commitWarmedPage = (
      requestedSpaceId: string,
      channelId: string,
      page: ChannelHistoryPage,
      markRead: (id: string) => void,
    ) => {
      const attempt = queue.attempts.get(channelId);
      if (attempt) {
        attempt.read = true;
        if (typeof page.historyHeadSequence === "number" && Number.isSafeInteger(page.historyHeadSequence)) {
          attempt.head = Math.max(attempt.head, page.historyHeadSequence);
        }
        if (typeof page.contentRevision === "number" && Number.isSafeInteger(page.contentRevision)) {
          attempt.contentRevision = Math.max(attempt.contentRevision ?? 0, page.contentRevision);
        }
      }
      const catalogChannel = getCatalogChannel(channelId) ?? channelById.get(channelId);
      const heldWindow = historyBook.get(channelId);
      const held = heldWindow?.messages ?? [];
      if (signal.aborted || page.messages.length === 0) return;
      // A click can overtake the batch. A versioned tail with its Memory
      // context can still fill an empty opening while /open is in flight.
      // Never extend or replace a foreground window, even an empty one.
      if (selectedChannelIdRef.current === channelId && (
        heldWindow || !isListed(channelId, requestedSpaceId) || page.contentRevision === undefined
        || (!page.emptyMemoryContext && !page.openBundle)
      )) return;
      // Drop late prewarm responses that already lag behind live catalog head/contentRevision.
      if (isCachedHistoryStaleForChannel(page, catalogChannel)) {
        return;
      }
      if (!page.openBundle && heldWindow && page.contentRevision === heldWindow.contentRevision
        && page.messages.length <= held.length && newestSequence(held) >= newestSequence(page.messages)
        && historyTailContiguous(channelId)) return;
      if (!historyBook.warmPage(requireSnapshot(page))) return;
      const pageMaxSequence = newestSequence(page.messages);
      if (
        typeof page.historyHeadSequence === "number"
        && Number.isSafeInteger(page.historyHeadSequence)
        && (!page.hasMore || pageMaxSequence >= page.historyHeadSequence)
      ) {
        noteAuthoritativeHistoryHead(channelId, page.historyHeadSequence);
      } else if (!page.hasMore && pageMaxSequence > 0) {
        noteAuthoritativeHistoryHead(channelId, pageMaxSequence);
      }
      if (userId && page.openBundle) {
        applyChannelOpenBundleToCaches(queryClient, userId, page.openBundle, page.contentRevision);
      }
      if (userId && page.emptyMemoryContext) {
        seedEmptyConversationMemory(queryClient, userId, requestedSpaceId, channelId);
      }
      if (userId && page.pageEdits && typeof page.contentRevision === "number") {
        seedBundledPageEdits(queryClient, userId, channelId, page.pageEdits, undefined, page.contentRevision);
      }
      markRead(channelId);
      onWarmed(channelId);
      return true;
    };
    // A tail can already be in the book when it scrolls into view. Pick
    // from the current shortlist whenever a lane frees up, even if the tail
    // was read earlier and does not need another /tails request.
    queue.nextBundle = () => {
      if (!ready || !spaceId || !userId || !batchSupportedRef.current
        || !canPrefetchInBackground() || (typeof navigator !== "undefined" && navigator.onLine === false)) return;
      for (const row of priority(OPEN_BUNDLE_WARMUP_MAX_CHANNELS)) {
        const id = row.id;
        if (selectedChannelIdRef.current === id || historyBook.hasLocalChanges(id)) continue;
        // The batch owns revalidation across reconnects. Don't also open
        // the same window while the socket still has a gap.
        if (socketLive() && !historyTailContiguous(id)) continue;
        const held = historyBook.get(id);
        if (!held?.messages.length || held.provisional || held.contentRevision === undefined) continue;
        const head = Math.max(held.historyHeadSequence ?? 0, newestSequence(held.messages));
        const prev = queue.bundleAttempts.get(id);
        if (prev && prev.socketConnection === socketConnection && prev.head >= head
          && (prev.contentRevision ?? 0) >= held.contentRevision) continue;
        if (isCachedHistoryStaleForChannel(held, getCatalogChannel(id) ?? row)) continue;
        if (!(held.hasOlderMessages && needsMoreOpeningRows(held.messages))
          && hasOpeningContext(queryClient, userId, spaceId, id, held, { channel: row, spaceMetadata })) continue;
        return { id, spaceId, head, contentRevision: held.contentRevision, socketConnection };
      }
    };
    const runBundleLane = async (first: BundleTarget): Promise<void> => {
      queue.bundleLanes += 1;
      try {
        for (let next: BundleTarget | undefined = first; next && !signal.aborted; next = queue.nextBundle()) {
          const task = next;
          queue.bundleAttempts.set(task.id, task);
          const markRead = beginHistoryTailRead();
          try {
            const key = historyPreloadKey(queue.token, task.id);
            const bundlePage = await historyPreloadRef.current.warm(key, () =>
              fetchChannelHistory(queue.token, task.id, {
                priority: "low", limit: INITIAL_HISTORY_LIMIT, includeOpenBundle: true, signal,
              }));
            if (!bundlePage || signal.aborted || selectedChannelIdRef.current === task.id) continue;
            if (!commitWarmedPage(task.spaceId, task.id, bundlePage, markRead)) continue;
            if (userId && bundlePage.messages.length > 0) {
              const targetChannel = channelById.get(task.id);
              const openingContext = { channel: targetChannel, spaceMetadata };
              await hydrateMissingWindowLayoutDeps({
                queryClient,
                userId,
                spaceId: bundlePage.openBundle?.spaceId ?? task.spaceId,
                channelId: task.id,
                token: queue.token,
                messages: bundlePage.messages,
                channel: targetChannel,
                spaceMetadata,
                signal,
              });
              // The Hub caps historical revisions independently of the edit
              // index. Complete missing bases in this same lane, never by
              // fetching the entire opening window again.
              const held = historyBook.get(task.id);
              const keepWarmingHeld = () =>
                canPrefetchInBackground() && navigator.onLine !== false && isListed(task.id, task.spaceId)
                && selectedChannelIdRef.current !== task.id && historyBook.get(task.id) === held
                && !historyBook.hasLocalChanges(task.id) && !isCachedHistoryStaleForChannel(held, getCatalogChannel(task.id));
              if (held && !held.provisional && held.contentRevision !== undefined && held.contentRevision === bundlePage.contentRevision) {
                const targetSpaceId = bundlePage.openBundle?.spaceId ?? task.spaceId;
                const linkedPageIds = openingInlineLinkedPageIds(
                  queryClient, userId, targetSpaceId, task.id, held, openingContext,
                );
                if (linkedPageIds.length > 0) {
                  await prefetchMissingLinkedPageDocuments(
                    queryClient, userId, targetSpaceId, queue.token,
                    linkedPageIds, signal, keepWarmingHeld,
                  );
                }
                if (bundlePage.openBundle?.pageEdits?.spaceId === task.spaceId) {
                  await prefetchMissingPageEditSnapshots(
                    queryClient, userId, task.spaceId, queue.token,
                    openingTailEdits(queryClient, userId, task.id, held, openingContext), signal,
                    keepWarmingHeld,
                  );
                }
                const diffBaselines = openingInlineDiffBaselines(
                  queryClient, userId, targetSpaceId, task.id, held, openingContext,
                );
                if (diffBaselines.length > 0) {
                  await prefetchMissingInlineDiffBaselines(
                    queryClient, userId, targetSpaceId, queue.token,
                    diffBaselines, signal, keepWarmingHeld,
                  );
                }
              }
              if (signal.aborted) return;
            }
            onWarmed(task.id);
          } catch {
            // Speculative background openBundle completion; normal open path remains intact.
          }
        }
      } finally {
        queue.bundleLanes -= 1;
      }
    };
    const fillBundleLanes = () => {
      while (!signal.aborted && queue.bundleLanes < OPEN_BUNDLE_WARMUP_CONCURRENCY) {
        const task = queue.nextBundle();
        if (!task) break;
        void runBundleLane(task);
      }
    };
    const readLane = async (): Promise<void> => {
      queue.lanes += 1;
      try {
        while (!signal.aborted) {
          const batch = queue.nextBatch();
          if (!batch) break;
          const now = Date.now();
          const retries = new Set<string>();
          const ids = batch.targets.map(({ id, head, contentRevision }) => {
            if (queue.attempts.get(id)?.retryOmission) retries.add(id);
            queue.attempts.set(id, { at: now, head, contentRevision, socketConnection: batch.socketConnection, read: false });
            return id;
          });
          const budget = activeWarmupBudget();
          const rowLimit = Math.max(1, budget.limit || WARMUP_TAIL_HISTORY_LIMIT);
          // Even one target needs the same snapshot of Memory links, trail
          // and edits. Fall back to individual reads only on older Hubs.
          if (batchSupportedRef.current) {
            const markRead = beginHistoryTailRead();
            try {
              const batchResult = await fetchChannelHistoryTailsBatch({
                token: queue.token,
                spaceId: batch.spaceId,
                channelIds: ids,
                limit: rowLimit,
                signal,
              });
              if (batchResult === null) {
                batchSupportedRef.current = false;
                for (const id of ids) queue.attempts.delete(id);
                const extraLanes = warmupDispatchCount({
                  eligibleCount: HISTORY_WARMUP_CONCURRENCY,
                  inFlight: queue.lanes,
                  maxConcurrency: HISTORY_WARMUP_CONCURRENCY,
                  maxChannels: budget.maxChannels,
                });
                for (let i = 0; i < extraLanes && !signal.aborted; i += 1) {
                  void readLane();
                }
                continue;
              }
              if (userId && batchResult.pageSummaries) {
                seedBundledPageSummaries(queryClient, userId, batch.spaceId, batchResult.pageSummaries);
              }
              for (const id of ids) {
                const page = batchResult.pages.get(id);
                if (page) {
                  commitWarmedPage(batch.spaceId, id, page, markRead);
                } else {
                  const attempt = queue.attempts.get(id);
                  // A partial response may have exhausted its byte budget.
                  // Reconsider omitted rows once through the normal eligibility
                  // checks. An absent or revoked Channel cannot spin the lane.
                  if (attempt && batchResult.pages.size > 0 && !retries.has(id) && !isMobilePowerClient()) {
                    attempt.retryOmission = true;
                  }
                }
              }
              fillBundleLanes();
            } catch {
              // Speculative: a failed batch warm-up leaves the ordinary open path unchanged.
            }
            continue;
          }
          const channelId = ids[0]!;
          const markRead = beginHistoryTailRead();
          try {
            const page = await fetchChannelHistory(queue.token, channelId, {
              limit: rowLimit,
              priority: "low",
              signal,
            });
            commitWarmedPage(batch.spaceId, channelId, page, markRead);
          } catch {
            // Speculative: a failed warm-up leaves the ordinary open path unchanged.
          }
        }
      } finally {
        queue.lanes -= 1;
      }
    };
    const schedule = () => {
      // Inspect cached dependencies off the foreground selection's render path.
      if (!ready || !spaceId || queue.timer !== undefined) return;
      queue.timer = setTimeout(() => {
        queue.timer = undefined;
        if (signal.aborted) return;
        const budget = activeWarmupBudget();
        if (budget.maxChannels <= 0) return;
        fillBundleLanes();
        const maxConcurrency = batchSupportedRef.current ? 1 : HISTORY_WARMUP_CONCURRENCY;
        const toStart = warmupDispatchCount({
          eligibleCount: maxConcurrency,
          inFlight: queue.lanes,
          maxConcurrency,
          maxChannels: budget.maxChannels,
        });
        for (let i = 0; i < toStart && !signal.aborted; i += 1) {
          void readLane();
        }
      }, HISTORY_WARMUP_DELAY_MS);
    };
    queue.trigger = schedule;
    schedule();
  }, [beginHistoryTailRead, channels, getCatalogChannel, historyBook, historyPreloadKey, historyPreloadRef, historyTailContiguous, isListed, noteAuthoritativeHistoryHead, onWarmed, queryClient,
    ready, selectedChannelId, selectedChannelIdRef, socketConnection, socketLive, spaceId, spaceMetadata, token, userId]);

  const warmChannels = useCallback((rows: readonly ChannelSnapshot[], first = 0) => {
    sidebar.current = { rows, first };
    queueRef.current?.trigger();
  }, []);
  const warmSearchResults = useCallback((rows: readonly ChannelSnapshot[]) => {
    search.current = rows;
    queueRef.current?.trigger();
  }, []);

  return { warmChannels, warmSearchResults };
}
