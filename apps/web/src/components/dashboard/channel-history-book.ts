import { historyResolveHasOlder, historyShouldRetainWindow } from "@xmatrix/core-mbt";
import type { ChannelMessage } from "@xmatrix/protocol";
import { admittedHistoryEntry, type ProductTailCacheAdmission } from "../../lib/relay-v2/product-tail-cache";
import { editFields, headFields, snapshotFields, type HistoryEdit, type HistoryHead, type HistorySnapshot } from "./channel-history-input";
import { isValidChannelMessage } from "./channel-message-shape";
import { sameValue } from "../../lib/same-value";
import { channelCatalogHeadSequence, newestSequence, warmedHistoryWindow, type ChannelCatalogVersion } from "./channel-history-warmup";
import {
  compactChannelHistoryWindow,
  earlierPositionCursor,
  earliestPositionCursor,
  editedHistoryMessage,
  filterHistoryForChannel,
  laterPositionCursor,
  mergeChannelHistory,
  resolveAppliedChannelHasOlder,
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

type HistoryWindowWriteOptions = {
  /**
   * Controls how the contiguous `order=position` older-page watermark updates:
   * - `HistoryPositionCursor`: advances downward (`min`) from an authoritative `order=position` server page.
   * - omitted / `"preserve"`: preserves the held watermark so isolated live WS, `afterSequence`, jump, or sequence-trimmed disk cache rows never pull it backward.
   */
  readonly olderPositionCursor?: HistoryPositionCursor | "preserve";
  /**
   * Server content revision associated with this window write:
   * - `number`: advances the server revision.
   * - `null`: explicit invalidation or initial unversioned window.
   * - omitted / `undefined`: preserves the held revision.
   */
  readonly contentRevision?: number | null;
  /** Authoritative tail head sequence reported by the server (e.g. when the newest sequence was hard-deleted). */
  readonly historyHeadSequence?: number;
  /** Marks whether the merged older boundary lacked a server `contentRevision`. */
  readonly olderBoundaryUnverified?: boolean;
};

export type HistoryBookLimits = { maxMessages: number; maxChannels: number; maxAgeMs: number };

const NO_MESSAGES: ChannelMessage[] = [];
Object.freeze(NO_MESSAGES);

// Readers share the very same window. Protect membership, revision and
// top-level message fields even for consumers outside TypeScript.
function sealWindow(window: HistoryWindow): HistoryWindow {
  for (const row of window.messages) Object.freeze(row);
  Object.freeze(window.messages);
  return Object.freeze(window);
}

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
  const optimisticRows = new WeakSet<ChannelMessage>();
  const listeners = new Set<(channelId: string | null) => void>();
  const notify = (channelId: string | null) => { for (const listener of listeners) listener(channelId); };

  // For a legacy reply missing its head, separate the catalog watermark
  // needed to open the view from coverage of rows that can be removed.
  const readKey = Symbol();
  class ReadBase {
    readonly #channelId: string;
    readonly #head: number;
    readonly #catalogHead: number;
    readonly #revision: number | undefined;
    constructor(key: typeof readKey, channelId: string, catalog?: ChannelCatalogVersion) {
      if (key !== readKey) throw new TypeError("Invalid history read base");
      this.#channelId = channelId;
      const held = windows.get(channelId);
      this.#head = newestSequence(held?.messages ?? []);
      this.#catalogHead = channelCatalogHeadSequence(catalog);
      this.#revision = held?.contentRevision;
      Object.freeze(this);
    }
    // A delta only completes the base that was current when we asked.
    // Comparing the answer with the original revision alone misses a live
    // deletion that landed while this request was in flight.
    acceptsDelta(page: { readonly contentRevision?: number }) {
      return this.#revision === windows.get(this.#channelId)?.contentRevision
        && (this.#revision === undefined || page.contentRevision === this.#revision);
    }
    static coverage(base: ReadBase, channelId: string) {
      if (base.#channelId !== channelId) throw new TypeError("History read belongs to another channel");
      return { head: base.#head, catalog: base.#catalogHead };
    }
  }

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
        return [id, sealWindow({
          ...compacted,
          cachedAt: window.cachedAt,
          ...(keptCursor ? { olderPositionCursor: keptCursor } : {}),
          ...(window.contentRevision !== undefined ? { contentRevision: window.contentRevision } : {}),
          ...(window.historyHeadSequence !== undefined ? { historyHeadSequence: window.historyHeadSequence } : {}),
          ...(window.olderBoundaryUnverified ? { olderBoundaryUnverified: true } : {}),
        })] as const;
      });
    windows = new Map(kept);
  };

  // Only a proven page can reset membership. No caller can install an
  // arbitrary row array or publish an applied revision independently.
  function commit(
    channelId: string,
    messages: readonly ChannelMessage[],
    hasOlderMessages?: boolean,
    options?: HistoryWindowWriteOptions,
    replaceThrough?: number,
    cachedAt = now(),
  ): HistoryWindow {
    const held = windows.get(channelId);
    const replace = replaceThrough !== undefined;
    // A hard deletion leaves no row to compare. A snapshot from before
    // the applied revision cannot replace the window or its cursors.
    if (held?.contentRevision !== undefined
      && typeof options?.contentRevision === "number" && options.contentRevision < held.contentRevision) {
      return held;
    }
    const page = filterHistoryForChannel(channelId, [...messages]);
    // Every full replacement (focus, resume, reconnect or prewarm) races
    // live delivery. Reconcile once, against the window at commit time.
    const rows = sortChannelHistory(held && replace
      ? warmedHistoryWindow(page, held.messages, replaceThrough)
      : page);
    const older = hasOlderMessages ?? held?.hasOlderMessages ?? false;
    const cursorOpt = options?.olderPositionCursor;
    const resolvedCursor = replace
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
        : replace
          ? undefined
          : held?.contentRevision;
    const nextHistoryHeadSequence = options?.historyHeadSequence !== undefined
      ? (replace
          ? options.historyHeadSequence
          : Math.max(held?.historyHeadSequence ?? 0, options.historyHeadSequence))
      : replace
        ? undefined
        : held?.historyHeadSequence;
    const nextOlderBoundaryUnverified = options?.olderBoundaryUnverified !== undefined
      ? options.olderBoundaryUnverified
      : replace
        ? false
        : (held?.olderBoundaryUnverified ?? false);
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
    windows.set(channelId, sealWindow(window));
    compact();
    notify(channelId);
    return windows.get(channelId) ?? window;
  }

  function mergeRows(
    channelId: string, incoming: readonly ChannelMessage[], hasOlderMessages?: boolean,
    options?: HistoryWindowWriteOptions,
  ): HistoryWindow {
    const held = windows.get(channelId);
    const merged = mergeChannelHistory(channelId, held?.messages ?? [], [...incoming]);
    const older = historyResolveHasOlder({
      explicitHasOlder: hasOlderMessages, heldHasOlder: held?.hasOlderMessages, firstSequence: merged[0]?.sequence,
    });
    return commit(channelId, merged, older, options);
  }

  return {
    get: (channelId: string | null | undefined): HistoryWindow | undefined => channelId ? windows.get(channelId) : undefined,
    messages: (channelId: string | null | undefined): ChannelMessage[] =>
      (channelId ? windows.get(channelId)?.messages : undefined) ?? NO_MESSAGES,
    /** Pending local changes must never become a recovery snapshot in another tab or on disk. */
    snapshot(channelId: string): HistoryWindow | undefined {
      const held = windows.get(channelId);
      return held?.messages.some(row => optimisticRows.has(row)) ? undefined : held;
    },
    has: (channelId: string) => windows.has(channelId),
    channelIds: () => [...windows.keys()],
    baseAtRead: (channelId: string, catalog?: ChannelCatalogVersion) => new ReadBase(readKey, channelId, catalog),
    /** Only the decoder's complete, channel-bound page can change window membership. */
    applyPage(input: HistorySnapshot, mode: "merge" | "rebuild", base?: ReadBase): HistoryWindow {
      const { channelId, messages, hasMore, contentRevision, historyHeadSequence } = snapshotFields(input);
      const held = windows.get(channelId);
      const coverage = base === undefined ? undefined : ReadBase.coverage(base, channelId);
      // Once a server revision is known, missing authority cannot erase it
      // and thereby let a still older response replace this window.
      if (held?.contentRevision !== undefined && contentRevision === undefined) return held;
      const olderPositionCursor = earliestPositionCursor(messages);
      const replaceThrough = historyHeadSequence ?? Math.max(
        newestSequence(messages), mode === "rebuild" ? coverage?.head ?? 0 : 0,
      );
      const options = {
        olderPositionCursor, contentRevision: contentRevision ?? null,
        historyHeadSequence: historyHeadSequence ?? (coverage && Math.max(replaceThrough, coverage.catalog)),
      };
      if (mode === "rebuild" || (held && contentRevision !== undefined
        && (held.contentRevision === undefined || contentRevision > held.contentRevision))) {
        return commit(channelId, messages, hasMore, options, replaceThrough);
      }
      const older = resolveAppliedChannelHasOlder({
        heldMessages: held?.messages ?? [],
        heldHasOlder: held?.hasOlderMessages,
        heldOlderCursor: held?.olderPositionCursor,
        heldContentRevision: held?.olderBoundaryUnverified ? undefined : held?.contentRevision,
        incomingMessages: messages, incomingHasOlder: hasMore, incomingOlderCursor: olderPositionCursor,
        incomingContentRevision: contentRevision,
      });
      return mergeRows(channelId, messages, older, options);
    },
    confirmHead(input: HistoryHead): void {
      const { channelId, historyHeadSequence, contentRevision } = headFields(input);
      const held = windows.get(channelId);
      if (held?.contentRevision === contentRevision) commit(channelId, held.messages, held.hasOlderMessages, { historyHeadSequence }, undefined, held.cachedAt);
    },
    /** No partial page, seek, send echo or optimistic write proves the revision of the entire window. */
    merge(
      channelId: string, incoming: readonly ChannelMessage[], hasOlderMessages?: boolean,
      options?: Pick<HistoryWindowWriteOptions, "olderPositionCursor" | "olderBoundaryUnverified"> & {
        readonly sourceRevision?: number | null;
      },
    ): HistoryWindow {
      const held = windows.get(channelId);
      if (held?.contentRevision !== undefined && typeof options?.sourceRevision === "number"
        && options.sourceRevision < held.contentRevision) return held;
      return mergeRows(channelId, incoming, hasOlderMessages, {
        olderPositionCursor: options?.olderPositionCursor,
        olderBoundaryUnverified: options?.olderBoundaryUnverified,
      });
    },
    /** A catalog-admitted disk tail may seed an empty book exactly once. */
    hydrate(admission: Extract<ProductTailCacheAdmission, { decision: "open" }>): boolean {
      const entry = admittedHistoryEntry(admission);
      if (windows.has(entry.channelId)) return false;
      const messages: readonly unknown[] = entry.messages;
      if (!messages.every(isValidChannelMessage) || messages.some(row => row.channelId !== entry.channelId)) return false;
      commit(entry.channelId, messages, entry.hasOlderMessages, {
        olderPositionCursor: entry.olderPositionCursor,
        contentRevision: entry.appliedContentRevision, historyHeadSequence: entry.tailSequence,
      }, undefined, entry.cachedAt);
      return windows.has(entry.channelId);
    },
    /** A peer is a preview source, never proof of a revision, deletion or edit. */
    mergePeer(channelId: string, incoming: readonly ChannelMessage[], hasMore?: boolean): HistoryWindow | undefined {
      const held = windows.get(channelId);
      const head = Math.max(held?.historyHeadSequence ?? 0, newestSequence(held?.messages ?? []));
      const appends = held ? incoming.filter(row => (row.sequence ?? 0) > head
        && !held.messages.some(existing => existing.messageId === row.messageId)) : incoming;
      return appends.length ? mergeRows(channelId, appends, held?.hasOlderMessages ?? hasMore) : held;
    },
    /** One socket edit can prove exactly one revision, including an edit outside this window. */
    applySocketUpdate(input: HistoryEdit): HistoryWindow | undefined {
      const { channelId, message: row, contentRevision: revision } = editFields(input);
      const held = windows.get(channelId);
      if (!held || row.channelId !== channelId) return held;
      if (revision !== undefined && held.contentRevision !== undefined && revision < held.contentRevision) return held;
      const contiguous = held.contentRevision !== undefined && revision === held.contentRevision + 1;
      const prior = held.messages.find(item => item.messageId === row.messageId);
      const edit = prior && row.recalledAt ? row : editedHistoryMessage(held.messages, row);
      // An ignored update for a held row is not evidence of applying that edit.
      if (!edit && (!contiguous || (prior && prior.body !== row.body))) return held;
      return mergeRows(channelId, edit ? [edit] : [], held.hasOlderMessages, {
        contentRevision: contiguous ? revision : undefined,
      });
    },
    /** Keep the open window painted until revalidation, without certifying its bytes. */
    invalidate(channelId: string, removeMessageId?: string): void {
      const held = windows.get(channelId);
      if (!held) return;
      const remaining = removeMessageId ? held.messages.filter(row => row.messageId !== removeMessageId) : held.messages;
      commit(channelId, remaining.length || !held.hasOlderMessages ? remaining : held.messages,
        held.hasOlderMessages, { contentRevision: null });
    },
    /** A failed command may undo only its own still-visible optimistic row. */
    optimistic(channelId: string, previous: ChannelMessage, patch: Partial<Pick<ChannelMessage, "body" | "attachments" | "recalledAt">>) {
      const held = windows.get(channelId);
      if (!held?.messages.includes(previous) || previous.recalledAt || previous.deletedAt) return;
      const optimistic = { ...previous, ...patch };
      optimisticRows.add(optimistic);
      commit(channelId, held.messages.map(row => row === previous ? optimistic : row));
      return () => {
        const current = windows.get(channelId);
        if (!current?.messages.includes(optimistic)) return;
        commit(channelId, current.messages.map(row => row === optimistic ? previous : row));
      };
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
