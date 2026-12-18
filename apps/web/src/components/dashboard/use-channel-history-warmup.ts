import type { QueryClient } from "@tanstack/react-query";
import {
  MAX_FOLD_EXPANDED_HISTORY_LIMIT, selectFoldAwareHistoryWindow,
  type ChannelMessage, type ChannelSnapshot,
} from "@xmatrix/protocol";
import { warmupDispatchCount } from "@xmatrix/core-mbt";
import { useCallback, useEffect, useRef, type RefObject } from "react";
import {
  HISTORY_WARMUP_BATCH_SIZE,
  HISTORY_WARMUP_CHANNELS,
  HISTORY_WARMUP_CONCURRENCY,
  HISTORY_WARMUP_DELAY_MS,
  type ChannelCatalogVersion,
  type HistoryWarmupTarget,
  channelsToWarmHistory,
  isCachedHistoryStaleForChannel,
  newestSequence,
} from "./channel-history-warmup";
import {
  applyChannelOpenBundleToCaches,
  hasVerifiedOpeningPageEdits,
  hydrateMissingWindowLayoutDeps,
  seedEmptyConversationMemory,
  seedBundledPageEdits,
  seedBundledPageSummaries,
} from "./channel-open-bundle-cache";
import {
  isIosThermalShell,
  isMobileThermalShell,
  isUnderThermalPressure,
  resolveChannelWarmupBudget,
} from "./mobile-dock-policy";
import { expandPageEditsScope } from "./timeline-view-model";
import { xmatrixQueryKeys } from "@/lib/query/query-keys";
import {
  fetchChannelHistory,
  fetchChannelHistoryTailsBatch,
  type ChannelHistoryPage,
} from "./workspace-admin-views";
import { INITIAL_HISTORY_LIMIT, WARMUP_TAIL_HISTORY_LIMIT } from "./workspace-shell-constants";
import { requireSnapshot } from "./channel-history-input";
import type { HistoryBook } from "./channel-history-book";
import { useStableCallback } from "./workspace-shell-helpers";

const OPEN_BUNDLE_WARMUP_MAX_CHANNELS = 16;
const OPEN_BUNDLE_WARMUP_CONCURRENCY = 2;

// The batch budget can cut a connector stretch after 25 raw messages but
// before it has 25 visible blocks. Count the entire held slice in one pass.
// At the single-read scan cap, another /open would return the same window.
function needsMoreOpeningRows(messages: readonly ChannelMessage[]): boolean {
  if (messages.length < WARMUP_TAIL_HISTORY_LIMIT) return true;
  if (messages.length >= MAX_FOLD_EXPANDED_HISTORY_LIMIT) return false;
  return selectFoldAwareHistoryWindow(messages, {
    targetVisibleBlocks: WARMUP_TAIL_HISTORY_LIMIT, minRawRows: messages.length,
  }).visibleBlocks < WARMUP_TAIL_HISTORY_LIMIT;
}

/** Read recent tails in catalog order. Sidebar and search can supply
 * newly visible older Channels through warmChannels. */
export function useChannelHistoryWarmup(input: {
  token: string | undefined;
  userId: string | null | undefined;
  queryClient: QueryClient;
  /** Signed in and past the startup critical path. */
  ready: boolean;
  spaceId: string | null;
  channels: readonly ChannelSnapshot[];
  selectedChannelId: string | null;
  selectedChannelIdRef: RefObject<string | null>;
  historyBook: Pick<HistoryBook, "get" | "warmPage">;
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
}): { warmChannels: (extra: readonly ChannelSnapshot[]) => void } {
  const {
    token, userId, queryClient, ready, spaceId, channels, selectedChannelId, selectedChannelIdRef, historyBook,
    socketConnection,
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
  const extraChannelsRef = useRef<readonly ChannelSnapshot[]>([]);
  const batchSupportedRef = useRef(true);
  const queueRef = useRef<{
    token: string;
    controller: AbortController;
    /** Each Channel's last read: when, for which head & contentRevision, and on which socket connection. */
    attempts: Map<string, { at: number; head: number; contentRevision?: number; socketConnection: object | null; read: boolean; retryOmission?: boolean }>;
    /** Top Memory-rich sidebar channels whose full `openBundle` was already warmed for this head/revision. */
    bundleAttempts: Map<string, { head: number; contentRevision?: number; socketConnection: object | null }>;
    bundleQueue: Array<{ channelId: string; spaceId: string; head: number; contentRevision?: number; socketConnection: object | null }>;
    bundleLanes: number;
    nextBatch: (maxTargets?: number) => {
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
      bundleQueue: [], bundleLanes: 0, nextBatch: () => null,
      trigger: () => {}, lanes: 0,
    };
    queueRef.current = queue;
    return () => {
      queue.controller.abort();
      clearTimeout(queue.timer);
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
    // An in-flight lane may resume after a Space or socket change. Take the
    // request scope and heads from the same selection as the IDs, once.
    queue.nextBatch = (maxTargets) => {
      if (!ready || !spaceId) return null;
      const budget = activeWarmupBudget();
      if (budget.maxChannels <= 0 || budget.batchSize <= 0) return null;
      const request = {
        spaceId,
        selectedChannelId: selectedChannelIdRef.current,
        hasCurrentHistory,
        lastAttemptAt,
        now: Date.now(),
        batchSize: batchSupportedRef.current ? maxTargets ?? budget.batchSize : 1,
      };
      const base = channelsToWarmHistory({ ...request, channels, limit: budget.maxChannels });
      const extra = extraChannelsRef.current;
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
    const topPrimaryChannelIds = new Set(
      spaceId
        ? channels
          .filter((ch) => ch.spaceId === spaceId)
          .slice(0, OPEN_BUNDLE_WARMUP_MAX_CHANNELS)
          .map((ch) => ch.id)
        : [],
    );
    const channelNeedsOpenBundle = (channelId: string, targetSpaceId: string, contextSupplied = false): boolean => {
      if (!userId || !targetSpaceId) return false;
      const held = historyBook.get(channelId);
      if (!held?.messages.length) return false;
      if (held.hasOlderMessages && needsMoreOpeningRows(held.messages)) return true;
      if (contextSupplied) return false;
      const identity = { userId };
      const hasLinks = queryClient.getQueryData(
        xmatrixQueryKeys.domain(identity, "conversation-page-links", [targetSpaceId, channelId]),
      ) !== undefined;
      const hasTrail = queryClient.getQueryData(
        xmatrixQueryKeys.domain(identity, "conversation-memory-cursor-trail", [channelId]),
      ) !== undefined;
      if (!hasLinks || !hasTrail) return true;
      const agentIds = expandPageEditsScope(
        held.messages.map(({ messageId, from }) => ({ messageId, senderKind: from.kind })),
        undefined,
        undefined,
      );
      return !hasVerifiedOpeningPageEdits(queryClient, userId, channelId, held.contentRevision, agentIds);
    };
    const runBundleLane = async (): Promise<void> => {
      queue.bundleLanes += 1;
      try {
        while (!signal.aborted) {
          if (isMobileThermalShell() || isUnderThermalPressure() || (typeof navigator !== "undefined" && navigator.onLine === false)) {
            queue.bundleQueue.length = 0;
            break;
          }
          const task = queue.bundleQueue.shift();
          if (!task) break;
          if (selectedChannelIdRef.current === task.channelId) continue;
          if (!channelNeedsOpenBundle(task.channelId, task.spaceId)) continue;
          const markRead = beginHistoryTailRead();
          try {
            const bundlePage = await fetchChannelHistory(queue.token, task.channelId, {
              priority: "low",
              limit: INITIAL_HISTORY_LIMIT,
              includeOpenBundle: true,
              signal,
            });
            if (signal.aborted || selectedChannelIdRef.current === task.channelId) continue;
            if (!commitWarmedPage(task.spaceId, task.channelId, bundlePage, markRead)) continue;
            if (userId && bundlePage.messages.length > 0) {
              await hydrateMissingWindowLayoutDeps({
                queryClient,
                userId,
                spaceId: bundlePage.openBundle?.spaceId ?? task.spaceId,
                channelId: task.channelId,
                token: queue.token,
                messages: bundlePage.messages,
                signal,
              });
            }
            onWarmed(task.channelId);
          } catch {
            // Speculative background openBundle completion; normal open path remains intact.
          }
        }
      } finally {
        queue.bundleLanes -= 1;
      }
    };
    const enqueueHalfWarmedBundle = (
      channelId: string,
      targetSpaceId: string,
      page: ChannelHistoryPage,
      batchSocket: object | null,
    ) => {
      if (!userId || !topPrimaryChannelIds.has(channelId)) return;
      if (selectedChannelIdRef.current === channelId) return;
      if (page.messages.length === 0) return;
      const contextSupplied = Boolean(page.emptyMemoryContext || page.openBundle);
      if (contextSupplied && !page.hasMore) return;
      if (isMobileThermalShell() || isUnderThermalPressure() || (typeof navigator !== "undefined" && navigator.onLine === false)) {
        return;
      }
      const head = Math.max(page.historyHeadSequence ?? 0, newestSequence(page.messages));
      const rev = page.contentRevision;
      const prev = queue.bundleAttempts.get(channelId);
      if (
        prev
        && prev.socketConnection === batchSocket
        && prev.head >= head
        && (rev === undefined || (prev.contentRevision ?? 0) >= rev)
      ) {
        return;
      }
      if (!channelNeedsOpenBundle(channelId, targetSpaceId, contextSupplied)) return;
      queue.bundleAttempts.set(channelId, { head, contentRevision: rev, socketConnection: batchSocket });
      queue.bundleQueue.push({ channelId, spaceId: targetSpaceId, head, contentRevision: rev, socketConnection: batchSocket });
      while (queue.bundleLanes < OPEN_BUNDLE_WARMUP_CONCURRENCY && queue.bundleQueue.length > 0 && !signal.aborted) {
        void runBundleLane();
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
                  enqueueHalfWarmedBundle(id, batch.spaceId, page, batch.socketConnection);
                } else {
                  const attempt = queue.attempts.get(id);
                  // A partial response may have exhausted its byte budget.
                  // Reconsider omitted rows once through the normal eligibility
                  // checks. An absent or revoked Channel cannot spin the lane.
                  if (attempt && batchResult.pages.size > 0 && !retries.has(id) && !isIosThermalShell()) {
                    attempt.retryOmission = true;
                  }
                }
              }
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
      if (queue.timer !== undefined || !queue.nextBatch(1)) return;
      queue.timer = setTimeout(() => {
        queue.timer = undefined;
        if (signal.aborted) return;
        const budget = activeWarmupBudget();
        if (budget.maxChannels <= 0) return;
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
  }, [beginHistoryTailRead, channels, getCatalogChannel, historyBook, historyTailContiguous, isListed, noteAuthoritativeHistoryHead, onWarmed, queryClient,
    ready, selectedChannelId, selectedChannelIdRef, socketConnection, socketLive, spaceId, token, userId]);

  const warmChannels = useCallback((extra: readonly ChannelSnapshot[]) => {
    extraChannelsRef.current = extra;
    queueRef.current?.trigger();
  }, []);

  return { warmChannels };
}
