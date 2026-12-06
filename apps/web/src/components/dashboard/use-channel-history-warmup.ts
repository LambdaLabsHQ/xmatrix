import type { QueryClient } from "@tanstack/react-query";
import type { ChannelSnapshot } from "@xmatrix/protocol";
import { warmupDispatchCount } from "@xmatrix/core-mbt";
import { useEffect, useRef, type RefObject } from "react";
import { prefetchChannelPrivateConnectorResults } from "@/lib/private-connector-result";
import {
  HISTORY_WARMUP_CHANNELS,
  HISTORY_WARMUP_CONCURRENCY,
  HISTORY_WARMUP_DELAY_MS,
  channelsToWarmHistory,
  newestSequence,
  warmedHistoryWindow,
} from "./channel-history-warmup";
import { fetchChannelHistory } from "./workspace-admin-views";
import { INITIAL_HISTORY_LIMIT } from "./workspace-shell-constants";
import { earliestPositionCursor } from "./channel-history";
import type { HistoryBook } from "./channel-history-book";
import { useStableCallback } from "./workspace-shell-helpers";

/**
 * Opening a Channel the reader has not visited this session costs a full Hub
 * round trip behind a skeleton. Once startup has settled, read the latest page
 * of the Space's first Channels into the in-memory history cache so the next
 * open paints from it and refreshes in the background, exactly like a revisit.
 * When the live socket comes back after a drop, the windows it may have missed
 * messages for are read again the same way, so the next open paints current
 * rows rather than the ones from before the drop. Each read is an ordinary
 * authorized Hub read; nothing here grants render authority on its own.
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
}): void {
  const {
    token, userId, queryClient, ready, spaceId, channels, selectedChannelId, selectedChannelIdRef, historyBook,
    socketConnection,
  } = input;
  const socketLive = useStableCallback(input.socketLive);
  const historyTailContiguous = useStableCallback(input.historyTailContiguous);
  const beginHistoryTailRead = useStableCallback(input.beginHistoryTailRead);
  const onWarmed = useStableCallback((channelId: string) => input.onWarmed?.(channelId));
  const queueRef = useRef<{
    token: string;
    controller: AbortController;
    /** Each Channel's last read: when, for which head, and on which socket connection. */
    attempts: Map<string, { at: number; head: number; socketConnection: object | null; read: boolean }>;
    next: () => string | undefined;
    /** What a read started now is for: the Channel's listed head, and the socket connection. */
    readFor: (channelId: string) => { head: number; socketConnection: object | null };
    timer?: ReturnType<typeof setTimeout>;
    lanes: number;
  } | null>(null);
  useEffect(() => {
    if (!token) return;
    const queue: NonNullable<typeof queueRef.current> = {
      token, controller: new AbortController(), attempts: new Map(), next: () => undefined,
      readFor: () => ({ head: 0, socketConnection: null }), lanes: 0,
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
    // Pick from current state when a lane is free. A copied queue can outlive
    // a Space switch or an interactive read that has already filled the cache.
    queue.next = () => ready && spaceId ? channelsToWarmHistory({
      channels, spaceId,
      selectedChannelId: selectedChannelIdRef.current,
      hasCurrentHistory: (id, head) => {
        const cached = historyBook.get(id);
        if (!cached || newestSequence(cached.messages) < head) return false;
        // Read again once the socket is back, not while it cannot prove anything.
        return !socketLive() || historyTailContiguous(id);
      },
      lastAttemptAt: (id, head) => {
        const attempt = queue.attempts.get(id);
        // A head past the one read, or a connection since, is another read. One
        // that succeeded is not repeated: a head the page cannot reach (rows
        // this reader is not shown) must not be read again and again.
        if (!attempt || attempt.head < head || attempt.socketConnection !== socketConnection) return undefined;
        return attempt.read ? Number.POSITIVE_INFINITY : attempt.at;
      },
      now: Date.now(),
    })[0] : undefined;
    queue.readFor = (id) => {
      const listed = channels.find((channel) => channel.id === id);
      return { head: listed?.historyHeadSequence ?? listed?.messageCount ?? 0, socketConnection };
    };
    const { signal } = queue.controller;
    const readLane = async (): Promise<void> => {
      queue.lanes += 1;
      try {
        for (let channelId = queue.next(); channelId && !signal.aborted; channelId = queue.next()) {
          const attempt = { at: Date.now(), ...queue.readFor(channelId), read: false };
          queue.attempts.set(channelId, attempt);
          const markRead = beginHistoryTailRead();
          try {
            const page = await fetchChannelHistory(queue.token, channelId, {
              limit: INITIAL_HISTORY_LIMIT,
              signal,
            });
            attempt.read = true;
            if (typeof page.historyHeadSequence === "number" && Number.isSafeInteger(page.historyHeadSequence)) {
              attempt.head = Math.max(attempt.head, page.historyHeadSequence);
            }
            void prefetchChannelPrivateConnectorResults(queryClient, {
              userId, token: queue.token, channelId, messages: page.messages, signal,
            });
            // An open that landed meanwhile owns the cache, and so does a
            // window that already reaches this page and has missed nothing.
            const held = historyBook.get(channelId)?.messages ?? [];
            if (signal.aborted || page.messages.length === 0 ||
                selectedChannelIdRef.current === channelId ||
                (newestSequence(held) >= newestSequence(page.messages) && historyTailContiguous(channelId))) continue;
            // Live messages merged into the held window during the read stay.
            historyBook.set(channelId, warmedHistoryWindow(page.messages, held), page.hasMore, undefined, {
              olderPositionCursor: earliestPositionCursor(page.messages),
              resetOlderPositionCursor: true,
            });
            markRead(channelId);
            onWarmed(channelId);
          } catch {
            // Speculative: a failed warm-up leaves the ordinary open path unchanged.
          }
        }
      } finally {
        queue.lanes -= 1;
      }
    };
    // Catalog churn updates selection without restarting reads already in flight.
    if (queue.timer !== undefined || !queue.next()) return;
    queue.timer = setTimeout(() => {
      queue.timer = undefined;
      if (signal.aborted) return;
      const toStart = warmupDispatchCount({
        eligibleCount: HISTORY_WARMUP_CONCURRENCY,
        inFlight: queue.lanes,
        maxConcurrency: HISTORY_WARMUP_CONCURRENCY,
        maxChannels: HISTORY_WARMUP_CHANNELS,
      });
      for (let i = 0; i < toStart && !signal.aborted && queue.next(); i += 1) {
        void readLane();
      }
    }, HISTORY_WARMUP_DELAY_MS);
  }, [beginHistoryTailRead, channels, historyBook, historyTailContiguous, onWarmed, queryClient, ready, selectedChannelId,
    selectedChannelIdRef, socketConnection, socketLive, spaceId, token, userId]);
}
