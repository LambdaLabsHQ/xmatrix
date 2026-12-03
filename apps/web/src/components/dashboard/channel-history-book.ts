import { historyShouldRetainWindow } from "@xmatrix/core-mbt";
import type { ChannelMessage } from "@xmatrix/protocol";
import { sameValue } from "../../lib/same-value";
import { compactChannelHistoryWindow, filterHistoryForChannel, mergeChannelHistory, sortChannelHistory } from "./channel-history";

/** One Channel's held history: its newest rows, and whether older ones exist on the Hub. */
export type HistoryWindow = Readonly<{ messages: ChannelMessage[]; hasOlderMessages: boolean; cachedAt: number }>;

export type HistoryBookLimits = { maxMessages: number; maxChannels: number; maxAgeMs: number };

const NO_MESSAGES: ChannelMessage[] = [];

/**
 * Every Channel's held history, one window per Channel and one owner: the
 * account. The open conversation reads its window from here, so there is no
 * copy of it to keep in step. A write to one Channel never touches another's
 * window, and the window a reader is looking at (`pinned`) is never trimmed
 * or evicted by compaction.
 */
export function createHistoryBook(limits: HistoryBookLimits, now: () => number = Date.now) {
  let windows = new Map<string, HistoryWindow>();
  let pinned: string | null = null;
  const listeners = new Set<(channelId: string | null) => void>();
  const notify = (channelId: string | null) => { for (const listener of listeners) listener(channelId); };

  /** Older windows past the limits leave; the pinned one stays whole. */
  const compact = () => {
    const at = now();
    const kept = [...windows].filter(([id, window]) =>
      historyShouldRetainWindow({
        isPinned: id === pinned,
        msgCount: window.messages.length,
        now: at,
        cachedAt: window.cachedAt,
        maxAgeMs: limits.maxAgeMs,
      }))
      .sort(([leftId, left], [rightId, right]) =>
        Number(rightId === pinned) - Number(leftId === pinned) || right.cachedAt - left.cachedAt)
      .slice(0, limits.maxChannels)
      .map(([id, window]) => id === pinned || window.messages.length <= limits.maxMessages ? [id, window] as const : [id, {
        ...compactChannelHistoryWindow(id, window.messages, window.hasOlderMessages, limits.maxMessages),
        cachedAt: window.cachedAt,
      }] as const);
    windows = new Map(kept);
  };

  return {
    get: (channelId: string | null | undefined): HistoryWindow | undefined => channelId ? windows.get(channelId) : undefined,
    messages: (channelId: string | null | undefined): ChannelMessage[] =>
      (channelId ? windows.get(channelId)?.messages : undefined) ?? NO_MESSAGES,
    has: (channelId: string) => windows.has(channelId),
    channelIds: () => [...windows.keys()],
    /** Replaces a Channel's window with these rows (only its own, sorted). An unchanged window is not rewritten. */
    set(channelId: string, messages: readonly ChannelMessage[], hasOlderMessages?: boolean, cachedAt = now()): HistoryWindow {
      const held = windows.get(channelId);
      const rows = sortChannelHistory(filterHistoryForChannel(channelId, [...messages]));
      const older = hasOlderMessages ?? held?.hasOlderMessages ?? false;
      if (held && held.hasOlderMessages === older && sameRows(held.messages, rows)) return held;
      const window: HistoryWindow = { messages: rows, hasOlderMessages: older, cachedAt };
      windows.set(channelId, window);
      compact();
      notify(channelId);
      return windows.get(channelId) ?? window;
    },
    /** Merges incoming rows into a Channel's window; the window never shrinks. */
    merge(channelId: string, incoming: readonly ChannelMessage[], hasOlderMessages?: boolean): HistoryWindow {
      const held = windows.get(channelId);
      return this.set(channelId, mergeChannelHistory(channelId, held?.messages ?? [], [...incoming]),
        hasOlderMessages ?? held?.hasOlderMessages ?? true);
    },
    delete(channelId?: string): void {
      if (channelId === undefined) {
        if (!windows.size) return;
        windows = new Map();
      } else if (!windows.delete(channelId)) return;
      notify(channelId ?? null);
    },
    /** The window a reader is looking at: kept whole and never evicted. */
    pin(channelId: string | null): void {
      pinned = channelId;
    },
    subscribe(listener: (channelId: string | null) => void): () => void {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

export type HistoryBook = ReturnType<typeof createHistoryBook>;

/* Identical means every message says the same: a refresh that converges on the
   window held must not re-render the timeline. */
function sameRows(left: readonly ChannelMessage[], right: readonly ChannelMessage[]): boolean {
  return left === right || sameValue(left, right);
}
