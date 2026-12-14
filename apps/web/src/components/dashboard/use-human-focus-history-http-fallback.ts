"use client";

import { useCallback, useMemo, useRef, type MutableRefObject } from "react";
import { useQueryClient } from "@tanstack/react-query";
import type { ChannelMessage, ChannelSnapshot } from "@xmatrix/protocol";
import { latestChannelContentRevision } from "@/lib/relay-v2/channel-content-revision";
import { INITIAL_HISTORY_LIMIT } from "./workspace-shell-constants";
import { fetchChannelHistory, type ChannelHistoryPage } from "./workspace-admin-views";
import { useAuth } from "@/lib/auth-context";
import { XMatrixApiError } from "@/lib/query/api-client";
import { xmatrixQueryKeys } from "@/lib/query/query-keys";

export type ApplyFocusHistory = (
  channelId: string,
  page: ChannelHistoryPage,
  heldRevision: number | undefined,
) => void;

type Input = {
  token: string | undefined;
  selectedChannelIdRef: MutableRefObject<string | null>;
  historyChannelIdRef: MutableRefObject<string | null>;
  channelsRef: MutableRefObject<ChannelSnapshot[]>;
  applyHistory: ApplyFocusHistory;
  recordTailBase(channelId: string): void;
  onChannelNotFound?: (channelId: string) => void;
  setHistoryError(error: string | null): void;
  setLoadingHistory(loading: boolean): void;
};

export type HumanFocusHistoryHttpFallback = {
  recoverFromSocketError(requestId: string | undefined, error: string): boolean;
  recoverFromSocketPage(input: {
    channelId: string;
    hasMore: boolean;
    receivedMessages: ChannelMessage[];
    rawMessageCount: number;
    historyHeadSequence?: number;
  }): boolean;
};

/**
 * Human focus history prefers the live socket, but a socket failure must not
 * strand a sparse realtime tail. Recovering through the
 * ordinary authenticated history endpoint preserves the same ACL and keyset
 * pagination contract while keeping the failure path bounded to one request.
 */
export function useHumanFocusHistoryHttpFallback(input: Input): HumanFocusHistoryHttpFallback {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const inputRef = useRef(input);
  inputRef.current = input;

  const isFocused = useCallback((channelId: string): boolean => {
    const current = inputRef.current;
    return current.selectedChannelIdRef.current === channelId &&
      current.historyChannelIdRef.current === channelId;
  }, []);

  const recover = useCallback((channelId: string, socketFailure: string): void => {
    const current = inputRef.current;
    const token = current.token;
    if (!token || !isFocused(channelId)) return;
    void (async () => {
      try {
        // The HTTP reader records the response revision when it parses the page.
        // Capture the revision of the rows already on screen before that read.
        const heldRevision = latestChannelContentRevision(channelId);
        const knownHead = current.channelsRef.current.find((item) => item.id === channelId)
          ?.historyHeadSequence ?? 0;
        const onlinePage = await queryClient.fetchQuery({
          queryKey: xmatrixQueryKeys.domain(
            { userId: user?.id ?? "anonymous" },
            "message-history-fallback",
            [channelId, knownHead, INITIAL_HISTORY_LIMIT, heldRevision ?? null],
          ),
          queryFn: ({ signal }) => fetchChannelHistory(token, channelId, {
            limit: INITIAL_HISTORY_LIMIT, signal,
          }),
          staleTime: 1_000,
        });
        if (!isFocused(channelId)) return;
        const next = inputRef.current;
        next.applyHistory(channelId, onlinePage, heldRevision);
        next.recordTailBase(channelId);
        next.setHistoryError(null);
        next.setLoadingHistory(false);
      } catch (err) {
        if (!isFocused(channelId)) return;
        const next = inputRef.current;
        if (err instanceof XMatrixApiError && err.status === 404) {
          next.onChannelNotFound?.(channelId);
          next.setLoadingHistory(false);
          return;
        }
        next.setHistoryError(socketFailure);
        next.setLoadingHistory(false);
      }
    })();
  }, [isFocused, queryClient, user?.id]);

  return useMemo(() => ({
    recoverFromSocketError(requestId, error) {
      const prefix = "focus-history:";
      if (!requestId?.startsWith(prefix)) return false;
      const channelId = requestId.slice(prefix.length);
      if (!channelId || !isFocused(channelId)) return false;
      recover(channelId, error);
      return true;
    },
    recoverFromSocketPage({ channelId, hasMore, receivedMessages, rawMessageCount, historyHeadSequence }) {
      if (!isFocused(channelId)) return false;
      const highestSequence = receivedMessages.reduce((highest, entry) =>
        typeof entry.sequence === "number" && Number.isSafeInteger(entry.sequence)
          ? Math.max(highest, entry.sequence)
          : highest,
      0);
      const observedHead = typeof historyHeadSequence === "number" && Number.isSafeInteger(historyHeadSequence) && historyHeadSequence >= 0
        ? Math.max(highestSequence, historyHeadSequence)
        : highestSequence;
      const channel = inputRef.current.channelsRef.current.find((item) => item.id === channelId);
      const incomplete =
        receivedMessages.length !== rawMessageCount ||
        (hasMore && receivedMessages.length < INITIAL_HISTORY_LIMIT) ||
        (channel?.historyHeadSequence !== undefined && observedHead < channel.historyHeadSequence);
      if (!incomplete) return false;
      recover(channelId, "The live Channel history page was incomplete; retrying over HTTP.");
      return true;
    },
  }), [isFocused, recover]);
}
