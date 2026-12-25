import type { SocketTransport } from "@/lib/connectivity/reconnecting-socket";
import type { MutableRefObject } from "react";

import type { HistoryBook } from "./channel-history-book";
import type { ChannelLive } from "./channel-live";
import { openingTailRowTarget } from "./mobile-dock-policy";
import { INITIAL_HISTORY_LIMIT } from "./workspace-shell-constants";

export type HumanChannelFocusRequest = {
  socket: SocketTransport;
  channelId: string | null;
  sentAt: number;
};

export interface FocusHistoryWatermark {
  readonly knownContentRevision: number;
  readonly knownHeadSequence: number;
}

/**
 * Returns a verified `(contentRevision, headSequence)` pair for `channelId` only
 * when the local history book holds a complete, non-sparse window whose
 * authoritative head sequence is known. Used by `user_focus_channel` so Hub
 * returns a ~120B `unchanged: true` confirmation or small delta instead of
 * re-sending 50 full Markdown messages on every switch.
 */
export function resolveCachedFocusHistoryWatermark(input: {
  readonly channelId: string | null;
  readonly historyBook?: HistoryBook;
  readonly getAuthoritativeHistoryHead?: (channelId: string) => number | undefined;
  readonly minOpeningRows?: number;
}): FocusHistoryWatermark | undefined {
  const { channelId, historyBook, getAuthoritativeHistoryHead, minOpeningRows } = input;
  if (!channelId || !historyBook || !getAuthoritativeHistoryHead) return undefined;
  const cached = historyBook.get(channelId);
  if (!cached || cached.messages.length === 0) return undefined;
  const minRows = Math.max(1, minOpeningRows ?? openingTailRowTarget());
  const isSparseTail = cached.hasOlderMessages && cached.messages.length < minRows;
  if (isSparseTail) return undefined;
  const knownContentRevision = cached.contentRevision;
  const knownHeadSequence = getAuthoritativeHistoryHead(channelId);
  if (
    knownContentRevision === undefined
    || !Number.isSafeInteger(knownContentRevision)
    || knownContentRevision < 0
    || knownHeadSequence === undefined
    || !Number.isSafeInteger(knownHeadSequence)
    || knownHeadSequence <= 0
  ) {
    return undefined;
  }
  return { knownContentRevision, knownHeadSequence };
}

type SendHumanChannelFocusInput = {
  channelId: string | null;
  socket: SocketTransport | null | undefined;
  connected: boolean;
  selectedChannelIdRef: MutableRefObject<string | null>;
  historyChannelIdRef: MutableRefObject<string | null>;
  lastHumanFocusRequestRef: MutableRefObject<HumanChannelFocusRequest | null>;
  channelLive: Pick<ChannelLive, "focused">;
  historyBook?: HistoryBook;
  getAuthoritativeHistoryHead?: (channelId: string) => number | undefined;
};

/**
 * The live socket focus send is the only place a first history page can be
 * requested. Stamp the accept refs in the same synchronous turn, before
 * send(), so a channel_history that arrives before React commits the route
 * is never judged as belonging to the previous channel.
 */
export function sendHumanChannelFocus(input: SendHumanChannelFocusInput): boolean {
  const socket = input.socket;
  if (!input.connected || !socket || socket.readyState !== WebSocket.OPEN) return false;
  if (input.channelId) {
    input.selectedChannelIdRef.current = input.channelId;
    input.historyChannelIdRef.current = input.channelId;
  }
  input.lastHumanFocusRequestRef.current = {
    socket,
    channelId: input.channelId,
    sentAt: performance.now(),
  };
  const watermark = resolveCachedFocusHistoryWatermark({
    channelId: input.channelId,
    historyBook: input.historyBook,
    getAuthoritativeHistoryHead: input.getAuthoritativeHistoryHead,
  });
  socket.send(JSON.stringify({
    type: "user_focus_channel",
    requestId: input.channelId ? `focus-history:${input.channelId}` : undefined,
    channelId: input.channelId,
    historyLimit: input.channelId ? INITIAL_HISTORY_LIMIT : undefined,
    ...(input.channelId ? {
      order: "position" as const,
      includeOpenBundle: true,
      ...watermark,
    } : {}),
  }));
  // The watch of what this Channel's Agents write is asked for on the socket that now focuses it.
  input.channelLive.focused(socket, input.channelId);
  return true;
}
