import { historyResolveHasOlder, historyShouldRetainWindow } from "@xmatrix/core-mbt";
import type { ChannelMessage } from "@xmatrix/protocol";
import {
  admittedHistoryEntry,
  provisionalHistoryEntry,
  type ProductTailCacheAdmission,
  type ProvisionalTailCacheAdmission,
} from "../../lib/relay-v2/product-tail-cache";
import { editFields, headFields, removalFields, snapshotFields, type HistoryEdit, type HistoryRemoval, type HistoryHead, type HistorySnapshot } from "./channel-history-input";
import { isValidChannelMessage } from "./channel-message-shape";
import { createFlowEditMemory, projectFlowChange, rebaseFlowBody, type FlowFailure, type FlowChange, type LocalFlowChange } from "./flow-edit-memory";
import type { StorageLike } from "./composer-draft-algebra";
import { sameValue } from "../../lib/same-value";
import { channelCatalogHeadSequence, newestSequence, warmedHistoryWindow, type ChannelCatalogVersion } from "./channel-history-warmup";
import {
  compactChannelHistoryWindow,
  compareHistoryOrder,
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

// A stale window has a lower bound for its replacement, but cannot
// certify conditional reads, deltas or disk writes at that revision.
type WindowRevision =
  | { contentRevision?: number; pendingRevision?: never }
  | { contentRevision?: never; pendingRevision: number };

export function historyRevisionFloor(window: HistoryWindow | undefined): number | undefined {
  return window?.contentRevision ?? window?.pendingRevision;
}

/** One Channel's held history: its newest rows, whether older ones exist, and the contiguous position-page boundary. */
export type HistoryWindow = Readonly<WindowRevision & {
  messages: ChannelMessage[];
  hasOlderMessages: boolean;
  cachedAt: number;
  olderPositionCursor?: HistoryPositionCursor;
  /** Highest authoritative sequence proven by the server for this tail (covers deleted tail rows). */
  historyHeadSequence?: number;
  /** True when an older page merged into this window omitted `contentAuthority` so start-of-channel coverage still needs verification. */
  olderBoundaryUnverified?: boolean;
  /** True while holding unverified local-disk bytes rendered optimistically before Hub confirms membership/revision (P0#1 exception). */
  provisional?: true;
  /** Disk entry's revision used solely to match frame-0 sidecars while provisional; never an authoritative floor. */
  provisionalContentRevision?: number;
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
  readonly pendingRevision?: number;
  /** Authoritative tail head sequence reported by the server (e.g. when the newest sequence was hard-deleted). */
  readonly historyHeadSequence?: number;
  /** Marks whether the merged older boundary lacked a server `contentRevision`. */
  readonly olderBoundaryUnverified?: boolean;
  /** Marks a presentation-only provisional window (`true`) or clears it on authoritative promotion/replacement (`false`). */
  readonly provisional?: boolean;
  readonly provisionalContentRevision?: number;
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
      const held = windows.get(this.#channelId);
      return held?.pendingRevision === undefined && this.#revision === held?.contentRevision
        && (this.#revision === undefined || page.contentRevision === this.#revision);
    }
    static coverage(base: ReadBase, channelId: string) {
      if (base.#channelId !== channelId) throw new TypeError("History read belongs to another channel");
      return { head: base.#head, catalog: base.#catalogHead };
    }
  }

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
          ...window,
          ...compacted,
          ...(keptCursor ? { olderPositionCursor: keptCursor } : {}),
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
    const floor = historyRevisionFloor(held);
    if (held && floor !== undefined && (typeof options?.contentRevision === "number"
      ? options.contentRevision < floor : replace)) {
      return held;
    }
    const page = filterHistoryForChannel(channelId, [...messages]);
    // Every full replacement (focus, resume, reconnect or prewarm) races
    // live delivery. Reconcile once, against the window at commit time.
    const rows = sortChannelHistory(held && replace
      ? warmedHistoryWindow(page, held.messages, replaceThrough)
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
    const pendingRevision = nextContentRevision === undefined
      ? options?.pendingRevision ?? held?.pendingRevision : undefined;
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
    const nextProvisional = options?.provisional !== undefined
      ? (options.provisional ? true : undefined)
      : (replace || options?.contentRevision !== undefined ? undefined : held?.provisional);
    const nextProvisionalContentRevision = nextProvisional
      ? (options?.provisionalContentRevision ?? held?.provisionalContentRevision)
      : undefined;
    const rowsUnchanged = Boolean(held && sameRows(held.messages, rows));
    if (
      held
      && held.hasOlderMessages === older
      && held.contentRevision === nextContentRevision
      && held.pendingRevision === pendingRevision
      && held.historyHeadSequence === nextHistoryHeadSequence
      && Boolean(held.olderBoundaryUnverified) === nextOlderBoundaryUnverified
      && Boolean(held.provisional) === Boolean(nextProvisional)
      && held.provisionalContentRevision === nextProvisionalContentRevision
      && samePositionCursor(held.olderPositionCursor, nextCursor)
      && rowsUnchanged
    ) {
      return held;
    }
    const revision: WindowRevision = pendingRevision !== undefined ? { pendingRevision }
      : nextContentRevision !== undefined ? { contentRevision: nextContentRevision } : {};
    const window: HistoryWindow = {
      ...revision,
      messages: rowsUnchanged && held ? held.messages : rows,
      hasOlderMessages: older,
      cachedAt,
      ...(nextCursor ? { olderPositionCursor: nextCursor } : {}),
      ...(nextHistoryHeadSequence !== undefined ? { historyHeadSequence: nextHistoryHeadSequence } : {}),
      ...(nextOlderBoundaryUnverified ? { olderBoundaryUnverified: true } : {}),
      ...(nextProvisional ? { provisional: true } : {}),
      ...(nextProvisionalContentRevision !== undefined ? { provisionalContentRevision: nextProvisionalContentRevision } : {}),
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

  function commitDiskTail(
    entry: ReturnType<typeof admittedHistoryEntry>,
    options: Pick<HistoryWindowWriteOptions, "contentRevision" | "provisional" | "provisionalContentRevision">,
  ): boolean {
    const messages: readonly unknown[] = entry.messages;
    if (!messages.every(isValidChannelMessage) || messages.some(row => row.channelId !== entry.channelId)) return false;
    commit(entry.channelId, messages, entry.hasOlderMessages, {
      olderPositionCursor: entry.olderPositionCursor,
      historyHeadSequence: entry.tailSequence,
      ...options,
    }, undefined, entry.cachedAt);
    return windows.has(entry.channelId);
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
      const held = windows.get(channelId);
      return held?.provisional ? undefined : held;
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
      if (held && historyRevisionFloor(held) !== undefined && contentRevision === undefined) return held;
      const olderPositionCursor = earliestPositionCursor(messages);
      const replaceThrough = historyHeadSequence ?? Math.max(
        newestSequence(messages), mode === "rebuild" ? coverage?.head ?? 0 : 0,
      );
      const options = {
        olderPositionCursor, contentRevision: contentRevision ?? null,
        historyHeadSequence: historyHeadSequence ?? (coverage && Math.max(replaceThrough, coverage.catalog)),
      };
      if (mode === "rebuild" || (held && (held.provisional || (contentRevision !== undefined
        && (held.contentRevision === undefined || contentRevision > held.contentRevision))))) {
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
    /** Background work may initialize an empty window or extend proven coverage.
     * Only the foreground source can advance an existing revision. */
    warmPage(input: HistorySnapshot): boolean {
      const { channelId, messages, hasMore, contentRevision, historyHeadSequence } = snapshotFields(input);
      const held = windows.get(channelId);
      const options = { olderPositionCursor: earliestPositionCursor(messages), contentRevision, historyHeadSequence };
      if (!held || held.provisional) {
        commit(channelId, messages, hasMore, { ...options, provisional: false });
        return windows.has(channelId);
      }
      if (held.contentRevision === undefined || held.contentRevision !== contentRevision
        || (held.historyHeadSequence ?? 0) > (historyHeadSequence ?? newestSequence(messages))) return false;
      const known = new Set(held.messages.map(row => row.messageId));
      const missing = messages.filter(row => !known.has(row.messageId));
      if (missing.length) mergeRows(channelId, missing, held.hasOlderMessages && hasMore, options);
      return true;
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
      const floor = historyRevisionFloor(held);
      if (held && floor !== undefined && typeof options?.sourceRevision === "number"
        && options.sourceRevision < floor) return held;
      return mergeRows(channelId, incoming, hasOlderMessages, {
        olderPositionCursor: options?.olderPositionCursor,
        olderBoundaryUnverified: options?.olderBoundaryUnverified,
      });
    },
    /** A catalog-admitted disk tail may seed an empty book or promote a provisional disk window in place. */
    hydrate(admission: Extract<ProductTailCacheAdmission, { decision: "open" }>): boolean {
      const entry = admittedHistoryEntry(admission);
      const held = windows.get(entry.channelId);
      if (held && !held.provisional) return false;
      return commitDiskTail(entry, {
        contentRevision: entry.appliedContentRevision,
        provisional: false,
      }) && !windows.get(entry.channelId)?.provisional;
    },
    /** A locally validated disk tail may seed an empty slot in read-only provisional mode before Hub confirms it. */
    hydrateProvisional(admission: Extract<ProvisionalTailCacheAdmission, { decision: "provisional" }>): boolean {
      const entry = provisionalHistoryEntry(admission);
      if (windows.has(entry.channelId)) return false;
      return commitDiskTail(entry, {
        provisional: true,
        provisionalContentRevision: entry.appliedContentRevision,
      }) && Boolean(windows.get(entry.channelId)?.provisional);
    },
    /** Removes only provisional (unverified) disk windows, never authoritative history. */
    deleteProvisional(channelId?: string): boolean {
      if (channelId === undefined) {
        let removed = false;
        for (const [id, win] of Array.from(windows)) {
          if (win.provisional) {
            windows.delete(id);
            removed = true;
          }
        }
        if (removed) notify(null);
        return removed;
      }
      const held = windows.get(channelId);
      if (!held?.provisional) return false;
      windows.delete(channelId);
      notify(channelId);
      return true;
    },
    /** A peer is a preview source, never proof of a revision, deletion or edit. */
    mergePeer(channelId: string, incoming: readonly ChannelMessage[], hasMore?: boolean): HistoryWindow | undefined {
      const held = windows.get(channelId);
      if (held?.provisional) return held;
      const head = Math.max(held?.historyHeadSequence ?? 0, newestSequence(held?.messages ?? []));
      const appends = held ? incoming.filter(row => (row.sequence ?? 0) > head
        && !held.messages.some(existing => existing.messageId === row.messageId)) : incoming;
      if (!appends.length) return held;
      return mergeRows(channelId, appends, held?.hasOlderMessages ?? hasMore,
        held ? undefined : { contentRevision: null, provisional: true });
    },
    /** One socket edit can prove exactly one revision, including an edit outside this window. */
    applySocketUpdate(input: HistoryEdit): HistoryWindow | undefined {
      const { channelId, message: row, contentRevision: revision } = editFields(input);
      const held = windows.get(channelId);
      if (!held || row.channelId !== channelId) return held;
      const floor = historyRevisionFloor(held);
      if (revision !== undefined && floor !== undefined && revision < floor) return held;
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
    invalidate(channelId: string, removal?: HistoryRemoval): void {
      const held = windows.get(channelId);
      if (!held) return;
      const deleted = removal && removalFields(removal);
      if (deleted && deleted.channelId !== channelId) throw new TypeError("Removal belongs to another channel");
      const floor = historyRevisionFloor(held);
      if (deleted?.contentRevision !== undefined && floor !== undefined && deleted.contentRevision < floor) return;
      const removeMessageId = deleted?.messageId;
      if (removeMessageId) edits.forget(channelId, removeMessageId);
      const remaining = removeMessageId ? held.messages.filter(row => row.messageId !== removeMessageId) : held.messages;
      commit(channelId, remaining.length || !held.hasOlderMessages ? remaining : held.messages,
        held.hasOlderMessages, { contentRevision: null, pendingRevision: deleted?.contentRevision ?? floor });
    },
    recordFlush(channelId: string, messageId: string, body: string, baseBody: string, opId: string) {
      edits.publish({ channelId, messageId, body, baseBody, flushId: opId });
      changed(channelId);
    },
    // An authoritative block update can come from any peer. Even identical
    // text is not a receipt for a local operation (e.g. typing then undoing).
    projectFlush(channelId: string, messageId: string, body: string, version: number) {
      const held = windows.get(channelId);
      const row = held?.messages.find(item => item.messageId === messageId);
      if (!row || !held || row.recalledAt || row.deletedAt
        || version < (row.entityVersion ?? 0) || (version === row.entityVersion && body !== row.body)) return;
      mergeRows(channelId, [{ ...row, body, entityVersion: version }]);
    },
    settleFlush(channelId: string, messageId: string, opId: string | null, failure?: FlowFailure) {
      const change = edits.get(channelId, messageId);
      if (!change || change.status !== "saving") return;
      if (opId !== null) {
        if (!opId || change.flushId !== opId) return;
      } else if (!failure) {
        return;
      }
      if (failure) {
        edits.fail(change, failure);
      } else {
        const saved = windows.get(channelId)?.messages.find((row) => row.messageId === messageId);
        if (!saved || (change.recalledAt ? !saved.recalledAt : rebaseFlowBody(change, saved.body).body !== saved.body)) {
          edits.fail(change, "conflict");
        } else {
          edits.forget(channelId, messageId);
        }
      }
      changed(channelId);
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
