import type { SocketTransport } from "@/lib/connectivity/reconnecting-socket";
import type { MutableRefObject } from "react";

import type { ChannelLive } from "./channel-live";
import { INITIAL_HISTORY_LIMIT } from "./workspace-shell-constants";

export type HumanChannelFocusRequest = {
  socket: SocketTransport;
  channelId: string | null;
  sentAt: number;
};

type SendHumanChannelFocusInput = {
  channelId: string | null;
  socket: SocketTransport | null | undefined;
  connected: boolean;
  selectedChannelIdRef: MutableRefObject<string | null>;
  historyChannelIdRef: MutableRefObject<string | null>;
  lastHumanFocusRequestRef: MutableRefObject<HumanChannelFocusRequest | null>;
  channelLive: Pick<ChannelLive, "focused">;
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
  socket.send(JSON.stringify({
    type: "user_focus_channel",
    requestId: input.channelId ? `focus-history:${input.channelId}` : undefined,
    channelId: input.channelId,
    historyLimit: input.channelId ? INITIAL_HISTORY_LIMIT : undefined,
    ...(input.channelId ? { order: "position" as const, includeOpenBundle: true } : {}),
  }));
  // The watch of what this Channel's Agents write is asked for on the socket that now focuses it.
  input.channelLive.focused(socket, input.channelId);
  return true;
}
