import type { QueryClient } from "@tanstack/react-query";
import type { ChannelSnapshot } from "@xmatrix/protocol";
import { warmupDispatchCount } from "@xmatrix/core-mbt";
import { useCallback, useEffect, useRef, type RefObject } from "react";
import {
  HISTORY_WARMUP_BATCH_SIZE,
  HISTORY_WARMUP_CHANNELS,
  HISTORY_WARMUP_CONCURRENCY,
  HISTORY_WARMUP_DELAY_MS,
  HISTORY_WARMUP_RETRY_MS,
  channelsToWarmHistory,
  newestSequence,
  warmedHistoryWindow,
} from "./channel-history-warmup";
import { resolveChannelWarmupBudget } from "./mobile-dock-policy";
import {
  fetchChannelHistory,
  fetchChannelHistoryTailsBatch,
  type ChannelHistoryPage,
} from "./workspace-admin-views";
import { INITIAL_HISTORY_LIMIT } from "./workspace-shell-constants";
import { earliestPositionCursor } from "./channel-history";
import type { HistoryBook } from "./channel-history-book";
import { useStableCallback } from "./workspace-shell-helpers";

/**
 * Opening a Channel the reader has not visited this session costs a full Hub
 * round trip behind a skeleton. Once startup has settled, batch-read the latest
 * tail of up to 32 Channels per single `POST /api/channels/tails` round trip
 * into the in-memory history cache + IDB so switching to BOTH recent and older
 * Channels paints in 0 ms network latency (< 10 ms frame 1).
 *
 * Also exposes `warmChannels(extra)` so scrolling the sidebar, expanding
 * "Earlier Flows", or viewing search results batch-warms newly revealed old
 * Channels before the user even clicks.
 */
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
  historyBook: HistoryBook;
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
}): { warmChannels: (extra: readonly ChannelSnapshot[]) => void } {
  const {
    token, ready, spaceId, channels, selectedChannelId, selectedChannelIdRef, historyBook,
    socketConnection,
  } = input;
  const socketLive = useStableCallback(input.socketLive);
  const historyTailContiguous = useStableCallback(input.historyTailContiguous);
  const beginHistoryTailRead = useStableCallback(input.beginHistoryTailRead);
  const onWarmed = useStableCallback((channelId: string) => input.onWarmed?.(channelId));
  const noteAuthoritativeHistoryHead = useStableCallback(
    (channelId: string, headSequence: number | undefined) => input.noteAuthoritativeHistoryHead?.(channelId, headSequence),
  );
  const extraChannelsRef = useRef<readonly ChannelSnapshot[]>([]);
  const batchSupportedRef = useRef(true);
  const queueRef = useRef<{
    token: string;
    controller: AbortController;
    /** Each Channel's last read: when, for which head, and on which socket connection. */
    attempts: Map<string, { at: number; head: number; socketConnection: object | null; read: boolean }>;
    nextBatch: () => string[];
    readFor: (channelId: string) => { head: number; socketConnection: object | null };
    trigger: () => void;
    timer?: ReturnType<typeof setTimeout>;
    lanes: number;
  } | null>(null);

  useEffect(() => {
    if (!token) return;
    const queue: NonNullable<typeof queueRef.current> = {
      token, controller: new AbortController(), attempts: new Map(), nextBatch: () => [],
      readFor: () => ({ head: 0, socketConnection: null }), trigger: () => {}, lanes: 0,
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
    const hasCurrentHistory = (id: string, head: number) => {
      const cached = historyBook.get(id);
      if (!cached || newestSequence(cached.messages) < head) return false;
      return !socketLive() || historyTailContiguous(id);
    };
    const lastAttemptAt = (id: string, head: number) => {
      const attempt = queue.attempts.get(id);
      if (!attempt || attempt.head < head || attempt.socketConnection !== socketConnection) return undefined;
      return attempt.read ? Number.POSITIVE_INFINITY : attempt.at;
    };
    const allKnownChannels = (): readonly ChannelSnapshot[] => {
      if (extraChannelsRef.current.length === 0) return channels;
      const seen = new Set(channels.map((channel) => channel.id));
      const combined = [...channels];
      for (const extra of extraChannelsRef.current) {
        if (!seen.has(extra.id)) {
          seen.add(extra.id);
          combined.push(extra);
        }
      }
      return combined;
    };
    const activeWarmupBudget = () => resolveChannelWarmupBudget({
      maxChannels: HISTORY_WARMUP_CHANNELS,
      batchSize: HISTORY_WARMUP_BATCH_SIZE,
      limit: INITIAL_HISTORY_LIMIT,
    });
    queue.nextBatch = () => {
      if (!ready || !spaceId) return [];
      const budget = activeWarmupBudget();
      if (budget.maxChannels <= 0 || budget.batchSize <= 0) return [];
      const now = Date.now();
      const base = channelsToWarmHistory({
        channels,
        spaceId,
        selectedChannelId: selectedChannelIdRef.current,
        hasCurrentHistory,
        lastAttemptAt,
        now,
        limit: budget.maxChannels,
      });
      if (base.length > 0) return base.slice(0, budget.batchSize);
      if (extraChannelsRef.current.length === 0) return [];
      const extraTargets: string[] = [];
      for (const channel of extraChannelsRef.current) {
        if (channel.spaceId !== spaceId) continue;
        if (channel.id === selectedChannelIdRef.current) continue;
        const head = channel.historyHeadSequence ?? channel.messageCount ?? 0;
        if (head <= 0) continue;
        if (hasCurrentHistory(channel.id, head)) continue;
        const attemptedAt = lastAttemptAt(channel.id, head);
        if (attemptedAt !== undefined && now - attemptedAt < HISTORY_WARMUP_RETRY_MS) continue;
        extraTargets.push(channel.id);
        if (extraTargets.length >= budget.batchSize) break;
      }
      return extraTargets;
    };
    queue.readFor = (id) => {
      const listed = allKnownChannels().find((channel) => channel.id === id);
      return { head: listed?.historyHeadSequence ?? listed?.messageCount ?? 0, socketConnection };
    };
    const { signal } = queue.controller;
    const commitWarmedPage = (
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
      }
      const held = historyBook.get(channelId)?.messages ?? [];
      if (signal.aborted || page.messages.length === 0 ||
          selectedChannelIdRef.current === channelId ||
          (newestSequence(held) >= newestSequence(page.messages) && historyTailContiguous(channelId))) return;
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
      historyBook.set(channelId, warmedHistoryWindow(page.messages, held), page.hasMore, undefined, {
        olderPositionCursor: earliestPositionCursor(page.messages),
        resetOlderPositionCursor: true,
      });
      markRead(channelId);
      onWarmed(channelId);
    };
    const readLane = async (): Promise<void> => {
      queue.lanes += 1;
      try {
        while (!signal.aborted) {
          const batch = queue.nextBatch();
          if (batch.length === 0) break;
          const budget = activeWarmupBudget();
          const rowLimit = Math.max(1, budget.limit || INITIAL_HISTORY_LIMIT);
          if (batchSupportedRef.current && batch.length > 1 && spaceId) {
            const now = Date.now();
            for (const id of batch) {
              queue.attempts.set(id, { at: now, ...queue.readFor(id), read: false });
            }
            const markRead = beginHistoryTailRead();
            try {
              const pages = await fetchChannelHistoryTailsBatch({
                token: queue.token,
                spaceId,
                channelIds: batch,
                limit: rowLimit,
                signal,
              });
              if (pages === null) {
                batchSupportedRef.current = false;
                for (const id of batch) queue.attempts.delete(id);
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
              for (const id of batch) {
                const page = pages.get(id);
                if (page) {
                  commitWarmedPage(id, page, markRead);
                } else {
                  const attempt = queue.attempts.get(id);
                  if (attempt) attempt.read = true;
                }
              }
            } catch {
              // Speculative: a failed batch warm-up leaves the ordinary open path unchanged.
            }
            continue;
          }
          const channelId = batch[0]!;
          queue.attempts.set(channelId, { at: Date.now(), ...queue.readFor(channelId), read: false });
          const markRead = beginHistoryTailRead();
          try {
            const page = await fetchChannelHistory(queue.token, channelId, {
              limit: rowLimit,
              signal,
            });
            commitWarmedPage(channelId, page, markRead);
          } catch {
            // Speculative: a failed warm-up leaves the ordinary open path unchanged.
          }
        }
      } finally {
        queue.lanes -= 1;
      }
    };
    const schedule = () => {
      if (queue.timer !== undefined || queue.nextBatch().length === 0) return;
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
        for (let i = 0; i < toStart && !signal.aborted && queue.nextBatch().length > 0; i += 1) {
          void readLane();
        }
      }, HISTORY_WARMUP_DELAY_MS);
    };
    queue.trigger = schedule;
    schedule();
  }, [beginHistoryTailRead, channels, historyBook, historyTailContiguous, noteAuthoritativeHistoryHead, onWarmed, ready, selectedChannelId,
    selectedChannelIdRef, socketConnection, socketLive, spaceId, token]);

  const warmChannels = useCallback((extra: readonly ChannelSnapshot[]) => {
    extraChannelsRef.current = extra;
    queueRef.current?.trigger();
  }, []);

  return { warmChannels };
}
