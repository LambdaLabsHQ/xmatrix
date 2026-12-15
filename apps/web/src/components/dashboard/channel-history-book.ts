import { historyShouldRetainWindow } from "@xmatrix/core-mbt";
import type { ChannelMessage } from "@xmatrix/protocol";
import { noteChannelContentRevision } from "../../lib/relay-v2/channel-content-revision";
import { sameValue } from "../../lib/same-value";
import { warmedHistoryWindow } from "./channel-history-warmup";
import {
  compactChannelHistoryWindow,
  earlierPositionCursor,
  earliestPositionCursor,
  filterHistoryForChannel,
  laterPositionCursor,
  mergeChannelHistory,
  samePositionCursor,
  sortChannelHistory,
  type HistoryPositionCursor,
} from "./channel-history";

/** One Channel's held history: its newest rows, whether older ones exist, and the contiguous position-page boundary. */
export type HistoryWindow = Readonly<{
  messages: ChannelMessage[];
  hasOlderMessages: boolean;
  cachedAt: number;
  olderPositionCursor?: HistoryPositionCursor;
  contentRevision?: number;
  /** Highest authoritative sequence proven by the server for this tail (covers deleted tail rows). */
  historyHeadSequence?: number;
  /** True when an older page merged into this window omitted `contentAuthority` so start-of-channel coverage still needs verification. */
  olderBoundaryUnverified?: boolean;
}>;

export type HistoryWindowWriteOptions = {
  /**
   * Controls how the contiguous `order=position` older-page watermark updates:
   * - `HistoryPositionCursor`: advances downward (`min`) from an authoritative `order=position` server page.
   * - omitted / `"preserve"`: preserves the held watermark so isolated live WS, `afterSequence`, jump, or sequence-trimmed disk cache rows never pull it backward.
   */
  readonly olderPositionCursor?: HistoryPositionCursor | "preserve";
  /**
   * Full position page. Reset the older boundary and retain concurrent
   * deliveries beyond the page's historyHeadSequence, plus newer edits.
   */
  readonly resetOlderPositionCursor?: boolean;
  /**
   * Server content revision associated with this window write:
   * - `number`: advances the server revision.
   * - `null`: authoritative server page omitted revision info; clears any previously held revision.
   * - omitted / `undefined`: preserves the held revision (unless `resetOlderPositionCursor` is true).
   */
  readonly contentRevision?: number | null;
  /** Authoritative tail head sequence reported by the server (e.g. when the newest sequence was hard-deleted). */
  readonly historyHeadSequence?: number;
  /** Marks whether the merged older boundary lacked a server `contentRevision`. */
  readonly olderBoundaryUnverified?: boolean;
};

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
      .map(([id, window]) => {
        if (id === pinned || window.messages.length <= limits.maxMessages) return [id, window] as const;
        const compacted = compactChannelHistoryWindow(id, window.messages, window.hasOlderMessages, limits.maxMessages);
        const keptCursor = window.olderPositionCursor
          ? laterPositionCursor(window.olderPositionCursor, earliestPositionCursor(compacted.messages))
          : undefined;
        return [id, {
          ...compacted,
          cachedAt: window.cachedAt,
          ...(keptCursor ? { olderPositionCursor: keptCursor } : {}),
          ...(window.contentRevision !== undefined ? { contentRevision: window.contentRevision } : {}),
          ...(window.historyHeadSequence !== undefined ? { historyHeadSequence: window.historyHeadSequence } : {}),
          ...(window.olderBoundaryUnverified ? { olderBoundaryUnverified: true } : {}),
        }] as const;
      });
    windows = new Map(kept);
  };

  return {
    get: (channelId: string | null | undefined): HistoryWindow | undefined => channelId ? windows.get(channelId) : undefined,
    messages: (channelId: string | null | undefined): ChannelMessage[] =>
      (channelId ? windows.get(channelId)?.messages : undefined) ?? NO_MESSAGES,
    has: (channelId: string) => windows.has(channelId),
    channelIds: () => [...windows.keys()],
    /** Replaces a Channel's window with these rows (only its own, sorted). An unchanged window is not rewritten. */
    set(
      channelId: string,
      messages: readonly ChannelMessage[],
      hasOlderMessages?: boolean,
      cachedAt = now(),
      options?: HistoryWindowWriteOptions,
    ): HistoryWindow {
      const held = windows.get(channelId);
      // A hard deletion leaves no row to compare. A snapshot from before
      // the applied revision cannot replace the window or its cursors.
      if (options?.resetOlderPositionCursor && held?.contentRevision !== undefined
        && typeof options.contentRevision === "number" && options.contentRevision < held.contentRevision) {
        return held;
      }
      const page = filterHistoryForChannel(channelId, [...messages]);
      // Every full replacement (focus, resume, reconnect or prewarm) races
      // live delivery. Reconcile once, against the window at commit time.
      const rows = sortChannelHistory(held && options?.resetOlderPositionCursor
        ? warmedHistoryWindow(page, held.messages, options.historyHeadSequence ?? null)
        : page);
      const older = hasOlderMessages ?? held?.hasOlderMessages ?? false;
      const cursorOpt = options?.olderPositionCursor;
      const resolvedCursor = options?.resetOlderPositionCursor
        ? (cursorOpt === "preserve" ? undefined : cursorOpt)
        : cursorOpt === undefined || cursorOpt === "preserve"
          ? held?.olderPositionCursor
          : earlierPositionCursor(held?.olderPositionCursor, cursorOpt);
      const nextCursor = samePositionCursor(held?.olderPositionCursor, resolvedCursor)
        ? held?.olderPositionCursor
        : resolvedCursor;
      const nextContentRevision = options?.contentRevision === null
        ? undefined
        : options?.contentRevision !== undefined
          ? Math.max(held?.contentRevision ?? 0, options.contentRevision)
          : options?.resetOlderPositionCursor
            ? undefined
            : held?.contentRevision;
      const nextHistoryHeadSequence = options?.historyHeadSequence !== undefined
        ? (options.resetOlderPositionCursor
            ? options.historyHeadSequence
            : Math.max(held?.historyHeadSequence ?? 0, options.historyHeadSequence))
        : options?.resetOlderPositionCursor
          ? undefined
          : held?.historyHeadSequence;
      const nextOlderBoundaryUnverified = options?.olderBoundaryUnverified !== undefined
        ? options.olderBoundaryUnverified
        : options?.resetOlderPositionCursor
          ? false
          : (held?.olderBoundaryUnverified ?? false);
      // Parsing a delta (or a speculative page) does not apply its edits.
      // Publishing the revision early lets the next socket edit skip a gap
      // and makes the pending rebuild look stale.
      if (typeof options?.contentRevision === "number") {
        noteChannelContentRevision(channelId, nextContentRevision);
      }
      if (
        held
        && held.hasOlderMessages === older
        && held.contentRevision === nextContentRevision
        && held.historyHeadSequence === nextHistoryHeadSequence
        && Boolean(held.olderBoundaryUnverified) === nextOlderBoundaryUnverified
        && samePositionCursor(held.olderPositionCursor, nextCursor)
        && sameRows(held.messages, rows)
      ) {
        return held;
      }
      const window: HistoryWindow = {
        messages: rows,
        hasOlderMessages: older,
        cachedAt,
        ...(nextCursor ? { olderPositionCursor: nextCursor } : {}),
        ...(nextContentRevision !== undefined ? { contentRevision: nextContentRevision } : {}),
        ...(nextHistoryHeadSequence !== undefined ? { historyHeadSequence: nextHistoryHeadSequence } : {}),
        ...(nextOlderBoundaryUnverified ? { olderBoundaryUnverified: true } : {}),
      };
      windows.set(channelId, window);
      compact();
      notify(channelId);
      return windows.get(channelId) ?? window;
    },
    /** Merges incoming rows into a Channel's window; the window never shrinks. */
    merge(
      channelId: string,
      incoming: readonly ChannelMessage[],
      hasOlderMessages?: boolean,
      options?: HistoryWindowWriteOptions,
    ): HistoryWindow {
      const held = windows.get(channelId);
      return this.set(
        channelId,
        mergeChannelHistory(channelId, held?.messages ?? [], [...incoming]),
        hasOlderMessages ?? held?.hasOlderMessages ?? true,
        now(),
        options,
      );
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
