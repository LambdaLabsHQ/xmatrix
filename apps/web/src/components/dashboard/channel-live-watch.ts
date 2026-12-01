import { CHANNEL_LIVE_WATCH_MS, type HumanWatchChannelLiveMessage } from "@xmatrix/protocol/connections/human";
import type { SocketTransport } from "@/lib/connectivity/reconnecting-socket";

/* Asked again with a quarter of the watch still to run, so a renewal that is
   a little late still finds the watch standing. */
const RENEW_MS = CHANNEL_LIVE_WATCH_MS * 3 / 4;
const SOCKET_OPEN = 1;

type WatchSocket = Pick<SocketTransport, "readyState" | "send">;

export type ChannelLiveWatchOptions = {
  setTimer?: (callback: () => void, ms: number) => () => void;
};

function timeout(callback: () => void, ms: number): () => void {
  const timer = setTimeout(callback, ms);
  return () => clearTimeout(timer);
}

/**
 * Keeps the Hub's watch of the Channel on screen (`user_watch_channel_live`)
 * for as long as someone can see what its Agents write: the socket has
 * focused that Channel, the page is visible, and the Channel has a live
 * Instance. The Hub decides on each request whether this person may read the
 * Channel, and the watch ends by itself, so this only ever asks; it asks
 * again before the watch runs out, at once when another Instance becomes
 * live (its cell may not hold the watch yet), and not at all otherwise.
 */
export function createChannelLiveWatch(options: ChannelLiveWatchOptions = {}) {
  const setTimer = options.setTimer ?? timeout;
  let socket: WatchSocket | null = null;
  let focusedChannelId: string | null = null;
  let visible = true;
  let live: { channelId: string | null; ids: ReadonlySet<string> } = { channelId: null, ids: new Set() };
  /** The socket and Channel the current watch was asked on. */
  let watching: { socket: WatchSocket; channelId: string } | null = null;
  let cancelRenewal: (() => void) | null = null;

  function stop(): void {
    cancelRenewal?.();
    cancelRenewal = null;
    watching = null;
  }

  function wanted(): { socket: WatchSocket; channelId: string } | null {
    if (!socket || socket.readyState !== SOCKET_OPEN || !visible || !focusedChannelId) return null;
    if (live.channelId !== focusedChannelId || live.ids.size === 0) return null;
    return { socket, channelId: focusedChannelId };
  }

  function ask(): void {
    cancelRenewal?.();
    cancelRenewal = null;
    const next = wanted();
    if (!next) {
      watching = null;
      return;
    }
    watching = next;
    const message: HumanWatchChannelLiveMessage = { type: "user_watch_channel_live", channelId: next.channelId };
    next.socket.send(JSON.stringify(message));
    cancelRenewal = setTimer(ask, RENEW_MS);
  }

  /** Asks when a watch became wanted or moved; stops when it is no longer wanted. */
  function settle(): void {
    const next = wanted();
    if (!next) stop();
    else if (watching?.socket !== next.socket || watching.channelId !== next.channelId) ask();
  }

  return {
    /** `user_focus_channel` was just sent on this socket. A watch follows its focus, never precedes it. */
    focused(nextSocket: WatchSocket, channelId: string | null): void {
      socket = nextSocket;
      focusedChannelId = channelId;
      settle();
    },
    /** The socket is gone: its watch went with it, and the next one starts from its own focus. */
    socketDown(): void {
      socket = null;
      focusedChannelId = null;
      stop();
    },
    visible(next: boolean): void {
      visible = next;
      settle();
    },
    /** The live Instances of a Channel, as its presence says now. */
    instances(channelId: string | null, ids: ReadonlySet<string>): void {
      const joined = channelId === live.channelId && [...ids].some((id) => !live.ids.has(id));
      live = { channelId, ids };
      // An Instance that became live under a standing watch is asked for now, not at the next renewal.
      if (joined && watching && wanted()) ask();
      else settle();
    },
    /** Re-asks now when a watch is standing (e.g. a Space catalog change cleared Hub-side watches). */
    rewatch(): void {
      if (watching && wanted()) ask();
    },
  };
}
