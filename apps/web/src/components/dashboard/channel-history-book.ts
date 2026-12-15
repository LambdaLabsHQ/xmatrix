import { historyResolveHasOlder, historyShouldRetainWindow } from "@xmatrix/core-mbt";
import type { ChannelMessage } from "@xmatrix/protocol";
import { createFlowEditMemory, projectFlowChange, rebaseFlowBody, type FlowFailure, type FlowChange, type LocalFlowChange } from "./flow-edit-memory";
import type { StorageLike } from "./composer-draft-algebra";
import { sameValue } from "../../lib/same-value";
import { newestSequence, warmedHistoryWindow } from "./channel-history-warmup";
import {
  compactChannelHistoryWindow,
  compareHistoryOrder,
  earlierPositionCursor,
  earliestPositionCursor,
  editedHistoryMessage,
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
   * - `null`: authoritative server page omitted revision info; clears any previously held revision.
   * - omitted / `undefined`: preserves the held revision.
   */
  readonly contentRevision?: number | null;
  /** Authoritative tail head sequence reported by the server (e.g. when the newest sequence was hard-deleted). */
  readonly historyHeadSequence?: number;
  /** Marks whether the merged older boundary lacked a server `contentRevision`. */
  readonly olderBoundaryUnverified?: boolean;
};

export type HistoryBookLimits = { maxMessages: number; maxChannels: number; maxAgeMs: number; accountId?: string | null; storage?: StorageLike | null };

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
  const edits = createFlowEditMemory(limits.accountId, limits.storage);
  const documents = new WeakMap<HistoryWindow, HistoryWindow>();
  const listeners = new Set<(channelId: string | null) => void>();
  const notify = (channelId: string | null) => { for (const listener of listeners) listener(channelId); };

  // History can seed a block. Once edited, its current words come only
  // from the author's intent, even if the history window has been evicted.
  // Cache by window so useSyncExternalStore sees a stable, immutable value.
  function document(channelId: string | null | undefined): HistoryWindow | undefined {
    const held = channelId ? windows.get(channelId) : undefined;
    if (!held || !edits.hasChanges(channelId ?? undefined)) return held;
    const cached = documents.get(held);
    if (cached) return cached;
    let changed = false;
    const messages = held.messages.map(row => {
      const edit = edits.get(row.channelId, row.messageId);
      if (!edit) return row;
      changed = true;
      return projectFlowChange(row, edit);
    });
    const current = changed ? sealWindow({ ...held, messages }) : held;
    documents.set(held, current);
    return current;
  }

  function changed(channelId: string) {
    const held = windows.get(channelId);
    if (held) documents.delete(held);
    notify(channelId);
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
    replace = false,
    cachedAt = now(),
  ): HistoryWindow {
    const held = windows.get(channelId);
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
      ? warmedHistoryWindow(page, held.messages, options?.historyHeadSequence ?? newestSequence(page))
      : page);
    // A truncated position page says nothing about an edited block above
    // its boundary. Losing the row here would also remove its retry surface.
    if (held && replace && hasOlderMessages && edits.hasChanges(channelId)) {
      const included = new Set(rows.map(row => row.messageId));
      for (const row of held.messages) {
        if (!included.has(row.messageId) && edits.get(channelId, row.messageId)) rows.push(row);
      }
      if (included.size !== rows.length) rows.sort(compareHistoryOrder);
    }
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
    if (edits.hasChanges(channelId)) {
      for (const row of rows) {
        if (row.recalledAt || row.deletedAt) edits.forget(channelId, row.messageId);
      }
    }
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
    document,
    localChange: edits.get,
    async recoverChanges() {
      for (const channelId of await edits.recover()) {
        for (const row of windows.get(channelId)?.messages ?? []) {
          if (row.deletedAt || row.recalledAt) edits.forget(channelId, row.messageId);
        }
        changed(channelId);
      }
    },
    hasLocalChanges: edits.hasChanges,
    /** Only the common checkpoint may be shared with other tabs. */
    snapshot(channelId: string): HistoryWindow | undefined {
      return windows.get(channelId);
    },
    has: (channelId: string) => windows.has(channelId),
    channelIds: () => [...windows.keys()],
    replacePage(
      channelId: string, messages: readonly ChannelMessage[], hasMore: boolean,
      options: HistoryWindowWriteOptions,
    ): HistoryWindow {
      return commit(channelId, messages, hasMore, options, true);
    },
    confirmHead(channelId: string, historyHeadSequence: number): void {
      const held = windows.get(channelId);
      if (held) commit(channelId, held.messages, held.hasOlderMessages, { historyHeadSequence }, false, held.cachedAt);
    },
    /** Background work may initialize an empty window or extend proven coverage.
     * Only the foreground source can advance an existing revision. */
    warmPage(
      channelId: string, rows: readonly ChannelMessage[], hasMore: boolean,
      options: HistoryWindowWriteOptions,
    ): boolean {
      const held = windows.get(channelId);
      if (!held) {
        commit(channelId, rows, hasMore, options, true);
        return windows.has(channelId);
      }
      if (held.contentRevision === undefined || held.contentRevision !== options.contentRevision
        || (held.historyHeadSequence ?? 0) > (options.historyHeadSequence ?? newestSequence(rows))) return false;
      const known = new Set(held.messages.map(row => row.messageId));
      const missing = rows.filter(row => !known.has(row.messageId));
      if (missing.length) mergeRows(channelId, missing, held.hasOlderMessages && hasMore, options);
      return true;
    },
    mergePage(
      channelId: string, rows: readonly ChannelMessage[], hasMore: boolean,
      options: HistoryWindowWriteOptions,
    ): HistoryWindow {
      const held = windows.get(channelId);
      if (held && typeof options.contentRevision === "number"
        && (held.contentRevision === undefined || options.contentRevision > held.contentRevision)) {
        return commit(channelId, rows, hasMore, options, true);
      }
      return mergeRows(channelId, rows, hasMore, options);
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
    hydrate(
      channelId: string, messages: readonly ChannelMessage[], hasMore: boolean, cachedAt: number,
      options: HistoryWindowWriteOptions,
    ): boolean {
      if (windows.has(channelId)) return false;
      commit(channelId, messages, hasMore, options, false, cachedAt);
      return windows.has(channelId);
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
    applySocketUpdate(channelId: string, row: ChannelMessage, revision?: number): HistoryWindow | undefined {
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
      if (removeMessageId) edits.forget(channelId, removeMessageId);
      const remaining = removeMessageId ? held.messages.filter(row => row.messageId !== removeMessageId) : held.messages;
      commit(channelId, remaining.length || !held.hasOlderMessages ? remaining : held.messages,
        held.hasOlderMessages, { contentRevision: null });
    },
    recordFlush(channelId: string, messageId: string, body: string, baseBody: string) {
      edits.publish({ channelId, messageId, body, baseBody, crdt: true });
      changed(channelId);
    },
    // Pooled sessions can deliver a rejection after a blur, switch or
    // remount. A rejected payload is never itself an input to the document.
    settleFlush(channelId: string, messageId: string, body?: string, version?: number, failure?: FlowFailure) {
      const change = edits.get(channelId, messageId);
      if (version === undefined) {
        if (change?.crdt && (body === undefined || change.body === body)
          && edits.fail(change, failure)) changed(channelId);
        return;
      }
      // This is a versioned collaborative input, including commits from
      // other writers. It updates one block, never the window's revision.
      const held = windows.get(channelId);
      const row = held?.messages.find(item => item.messageId === messageId);
      if (!row || !held || body === undefined || row.recalledAt || row.deletedAt
        || version < (row.entityVersion ?? 0) || (version === row.entityVersion && body !== row.body)) return;
      const covered = change?.crdt && rebaseFlowBody(change, body).body === body;
      if (covered) edits.forget(channelId, messageId);
      const result = mergeRows(channelId, [{ ...row, body, entityVersion: version }]);
      if (covered && result === held) changed(channelId);
    },
    /** Publish before starting I/O. Only this operation may report its result. */
    beginChange(input: FlowChange) {
      const { channelId, messageId } = input;
      const change = edits.publish(input);
      changed(channelId);
      const current = () => edits.get(channelId, messageId) === change;
      function fail(failure?: FlowFailure) {
        if (edits.fail(change, failure)) changed(channelId);
      }
      return {
        current, fail,
        // The adapter has applied this receipt to history. Release only
        // when the same text is present, including a deliberate empty edit.
        acknowledge() {
          if (!current()) return;
          const saved = windows.get(channelId)?.messages.find(row => row.messageId === messageId);
          if (!saved) return fail();
          if (change.recalledAt ? !saved.recalledAt : rebaseFlowBody(change, saved.body).body !== saved.body) {
            return fail("conflict");
          }
          edits.forget(channelId, messageId);
          changed(channelId);
        },
      };
    },
    discardChange(change: LocalFlowChange) {
      const { channelId, messageId } = change;
      if (edits.get(channelId, messageId) !== change || change.status !== "failed") return;
      edits.forget(channelId, messageId);
      changed(channelId);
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
