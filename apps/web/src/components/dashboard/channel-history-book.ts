import {
  chbCanAcceptDelta,
  chbCanProjectFlush,
  chbHistoryRevisionFloor,
  chbPlanApplyPage,
  chbPlanCommitMeta,
  chbPlanCompactOrder,
  chbPlanInvalidate,
  chbPlanSettleFlush,
  chbPlanSocketUpdate,
  chbPlanWarmPage,
} from "#mbt/cache_history_models";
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

type WindowRevision =
  | { contentRevision?: number; pendingRevision?: never }
  | { contentRevision?: never; pendingRevision: number };

export function historyRevisionFloor(window: HistoryWindow | undefined): number | undefined {
  const floor = chbHistoryRevisionFloor(
    window?.contentRevision !== undefined,
    window?.contentRevision ?? 0,
    window?.pendingRevision !== undefined,
    window?.pendingRevision ?? 0,
  );
  return floor.valid ? floor.value : undefined;
}

/** One Channel's held history: its newest rows, whether older ones exist, and the contiguous position-page boundary. */
export type HistoryWindow = Readonly<WindowRevision & {
  messages: ChannelMessage[];
  hasOlderMessages: boolean;
  cachedAt: number;
  olderPositionCursor?: HistoryPositionCursor;
  historyHeadSequence?: number;
  olderBoundaryUnverified?: boolean;
  provisional?: true;
  provisionalContentRevision?: number;
}>;

type HistoryWindowWriteOptions = {
  readonly olderPositionCursor?: HistoryPositionCursor | "preserve";
  readonly contentRevision?: number | null;
  readonly pendingRevision?: number;
  readonly historyHeadSequence?: number;
  readonly olderBoundaryUnverified?: boolean;
  readonly provisional?: boolean;
  readonly provisionalContentRevision?: number;
};

export type HistoryBookLimits = { maxMessages: number; maxChannels: number; maxAgeMs: number; accountId?: string | null; storage?: StorageLike | null };

const NO_MESSAGES: ChannelMessage[] = [];
Object.freeze(NO_MESSAGES);

function sealWindow(window: HistoryWindow): HistoryWindow {
  for (const row of window.messages) Object.freeze(row);
  Object.freeze(window.messages);
  return Object.freeze(window);
}

export function createHistoryBook(limits: HistoryBookLimits, now: () => number = Date.now) {
  let windows = new Map<string, HistoryWindow>();
  let pinned: string | null = null;
  const edits = createFlowEditMemory(limits.accountId, limits.storage);
  const documents = new WeakMap<HistoryWindow, HistoryWindow>();
  const listeners = new Set<(channelId: string | null) => void>();
  const notify = (channelId: string | null) => { for (const listener of listeners) listener(channelId); };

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
    acceptsDelta(page: { readonly contentRevision?: number }) {
      const held = windows.get(this.#channelId);
      return chbCanAcceptDelta(
        held?.pendingRevision !== undefined,
        held?.contentRevision !== undefined,
        held?.contentRevision ?? 0,
        this.#revision !== undefined,
        this.#revision ?? 0,
        page.contentRevision !== undefined,
        page.contentRevision ?? 0,
      );
    }
    static coverage(base: ReadBase, channelId: string) {
      if (base.#channelId !== channelId) throw new TypeError("History read belongs to another channel");
      return { head: base.#head, catalog: base.#catalogHead };
    }
  }

  function document(channelId: string | null | undefined): HistoryWindow | undefined {
    const held = channelId ? windows.get(channelId) : undefined;
    if (!held || !edits.hasChanges(channelId ?? undefined)) return held;
    const cached = documents.get(held);
    if (cached) return cached;
    let changedFlag = false;
    const messages = held.messages.map((row) => {
      const edit = edits.get(row.channelId, row.messageId);
      if (!edit) return row;
      changedFlag = true;
      return projectFlowChange(row, edit);
    });
    const current = changedFlag ? sealWindow({ ...held, messages }) : held;
    documents.set(held, current);
    return current;
  }

  function changed(channelId: string) {
    const held = windows.get(channelId);
    if (held) documents.delete(held);
    notify(channelId);
  }

  const compact = () => {
    const at = now();
    const retained = [...windows].filter(([id, window]) =>
      historyShouldRetainWindow({
        isPinned: id === pinned,
        msgCount: window.messages.length,
        now: at,
        cachedAt: window.cachedAt,
        maxAgeMs: limits.maxAgeMs,
      }));
    const order = chbPlanCompactOrder(
      retained.map(([id]) => id),
      pinned ?? "",
      retained.map(([, w]) => w.cachedAt),
      retained.map(([, w]) => w.messages.length),
      limits.maxChannels,
      limits.maxMessages,
    );
    const next = new Map<string, HistoryWindow>();
    for (const step of order) {
      const [id, window] = retained[step.index]!;
      if (!step.needsTrim) {
        next.set(id, window);
        continue;
      }
      const compacted = compactChannelHistoryWindow(id, window.messages, window.hasOlderMessages, limits.maxMessages);
      const keptCursor = window.olderPositionCursor
        ? laterPositionCursor(window.olderPositionCursor, earliestPositionCursor(compacted.messages))
        : undefined;
      next.set(id, sealWindow({
        ...window,
        ...compacted,
        ...(keptCursor ? { olderPositionCursor: keptCursor } : {}),
      }));
    }
    windows = next;
  };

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
    const optRevKind = options?.contentRevision === undefined ? 0 : options.contentRevision === null ? 1 : 2;
    const optProvKind = options?.provisional === undefined ? 0 : options.provisional ? 2 : 1;
    const planCommit = (sameCursor: boolean, rowsUnchanged: boolean) => chbPlanCommitMeta(
      held !== undefined,
      held?.contentRevision !== undefined,
      held?.contentRevision ?? 0,
      held?.pendingRevision !== undefined,
      held?.pendingRevision ?? 0,
      held?.hasOlderMessages ?? false,
      held?.historyHeadSequence !== undefined,
      held?.historyHeadSequence ?? 0,
      Boolean(held?.olderBoundaryUnverified),
      Boolean(held?.provisional),
      held?.provisionalContentRevision !== undefined,
      held?.provisionalContentRevision ?? 0,
      replace,
      hasOlderMessages !== undefined,
      hasOlderMessages ?? false,
      optRevKind,
      typeof options?.contentRevision === "number" ? options.contentRevision : 0,
      options?.pendingRevision !== undefined,
      options?.pendingRevision ?? 0,
      options?.historyHeadSequence !== undefined,
      options?.historyHeadSequence ?? 0,
      options?.olderBoundaryUnverified !== undefined,
      options?.olderBoundaryUnverified ?? false,
      optProvKind,
      options?.provisionalContentRevision !== undefined,
      options?.provisionalContentRevision ?? 0,
      sameCursor,
      rowsUnchanged,
    );
    if (planCommit(false, false).rejectedByFloor && held) return held;

    const page = filterHistoryForChannel(channelId, [...messages]);
    const rows = sortChannelHistory(held && replace ? warmedHistoryWindow(page, held.messages, replaceThrough) : page);
    if (held && replace && hasOlderMessages && edits.hasChanges(channelId)) {
      const included = new Set(rows.map((row) => row.messageId));
      for (const row of held.messages) {
        if (!included.has(row.messageId) && edits.get(channelId, row.messageId)) rows.push(row);
      }
      if (included.size !== rows.length) rows.sort(compareHistoryOrder);
    }

    const cursorOpt = options?.olderPositionCursor;
    const resolvedCursor = replace
      ? (cursorOpt === "preserve" ? undefined : cursorOpt)
      : cursorOpt === undefined || cursorOpt === "preserve"
        ? held?.olderPositionCursor
        : earlierPositionCursor(held?.olderPositionCursor, cursorOpt);
    const sameCursor = samePositionCursor(held?.olderPositionCursor, resolvedCursor);
    const nextCursor = sameCursor ? held?.olderPositionCursor : resolvedCursor;
    const rowsUnchanged = Boolean(held && sameRows(held.messages, rows));

    const plan = planCommit(sameCursor, rowsUnchanged);
    if (plan.unchanged && held) return held;

    const revision: WindowRevision = plan.nextHasPending
      ? { pendingRevision: plan.nextPending }
      : plan.nextHasRev
        ? { contentRevision: plan.nextRev }
        : {};
    const window: HistoryWindow = {
      ...revision,
      messages: rowsUnchanged && held ? held.messages : rows,
      hasOlderMessages: plan.nextHasOlder,
      cachedAt,
      ...(nextCursor ? { olderPositionCursor: nextCursor } : {}),
      ...(plan.nextHasHeadSeq ? { historyHeadSequence: plan.nextHeadSeq } : {}),
      ...(plan.nextOlderUnverified ? { olderBoundaryUnverified: true } : {}),
      ...(plan.nextProvisional ? { provisional: true } : {}),
      ...(plan.nextHasProvRev ? { provisionalContentRevision: plan.nextProvRev } : {}),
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
    if (!messages.every(isValidChannelMessage) || messages.some((row) => row.channelId !== entry.channelId)) return false;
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
    listLocalChanges: edits.listChanges,
    async recoverChanges() {
      for (const channelId of await edits.recover()) {
        for (const row of windows.get(channelId)?.messages ?? []) {
          if (row.deletedAt || row.recalledAt) edits.forget(channelId, row.messageId);
        }
        changed(channelId);
      }
    },
    hasLocalChanges: edits.hasChanges,
    snapshot(channelId: string): HistoryWindow | undefined {
      const held = windows.get(channelId);
      return held?.provisional ? undefined : held;
    },
    has: (channelId: string) => windows.has(channelId),
    channelIds: () => [...windows.keys()],
    baseAtRead: (channelId: string, catalog?: ChannelCatalogVersion) => new ReadBase(readKey, channelId, catalog),
    applyPage(input: HistorySnapshot, mode: "merge" | "rebuild", base?: ReadBase): HistoryWindow {
      const { channelId, messages, hasMore, contentRevision, historyHeadSequence } = snapshotFields(input);
      const held = windows.get(channelId);
      const coverage = base === undefined ? undefined : ReadBase.coverage(base, channelId);
      const floor = historyRevisionFloor(held);
      const plan = chbPlanApplyPage(
        held !== undefined,
        floor !== undefined,
        held?.contentRevision !== undefined,
        held?.contentRevision ?? 0,
        Boolean(held?.provisional),
        mode === "rebuild",
        contentRevision !== undefined,
        contentRevision ?? 0,
        historyHeadSequence !== undefined,
        historyHeadSequence ?? 0,
        newestSequence(messages),
        coverage !== undefined,
        coverage?.head ?? 0,
        coverage?.catalog ?? 0,
      );
      if (plan.action === "ignore" && held) return held;
      const olderPositionCursor = earliestPositionCursor(messages);
      const options: HistoryWindowWriteOptions = {
        olderPositionCursor,
        contentRevision: contentRevision ?? null,
        ...(plan.hasResolvedHeadSeq ? { historyHeadSequence: plan.resolvedHeadSeq } : {}),
      };
      if (plan.action === "commit_replace") {
        return commit(channelId, messages, hasMore, options, plan.replaceThrough);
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
    warmPage(input: HistorySnapshot): boolean {
      const { channelId, messages, hasMore, contentRevision, historyHeadSequence } = snapshotFields(input);
      const held = windows.get(channelId);
      const options = { olderPositionCursor: earliestPositionCursor(messages), contentRevision, historyHeadSequence };
      const action = chbPlanWarmPage(
        held !== undefined,
        Boolean(held?.provisional),
        held?.contentRevision !== undefined,
        held?.contentRevision ?? 0,
        held?.historyHeadSequence ?? 0,
        contentRevision !== undefined,
        contentRevision ?? 0,
        historyHeadSequence ?? newestSequence(messages),
      );
      if (action === "commit_init") {
        commit(channelId, messages, hasMore, { ...options, provisional: false });
        return windows.has(channelId);
      }
      if (action === "reject" || !held) return false;
      const known = new Set(held.messages.map((row) => row.messageId));
      const missing = messages.filter((row) => !known.has(row.messageId));
      if (missing.length) mergeRows(channelId, missing, held.hasOlderMessages && hasMore, options);
      return true;
    },
    confirmHead(input: HistoryHead): void {
      const { channelId, historyHeadSequence, contentRevision } = headFields(input);
      const held = windows.get(channelId);
      if (held?.contentRevision === contentRevision) {
        commit(channelId, held.messages, held.hasOlderMessages, { historyHeadSequence }, undefined, held.cachedAt);
      }
    },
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
    hydrate(admission: Extract<ProductTailCacheAdmission, { decision: "open" }>): boolean {
      const entry = admittedHistoryEntry(admission);
      const held = windows.get(entry.channelId);
      if (held && !held.provisional) return false;
      return commitDiskTail(entry, {
        contentRevision: entry.appliedContentRevision,
        provisional: false,
      }) && !windows.get(entry.channelId)?.provisional;
    },
    hydrateProvisional(admission: Extract<ProvisionalTailCacheAdmission, { decision: "provisional" }>): boolean {
      const entry = provisionalHistoryEntry(admission);
      if (windows.has(entry.channelId)) return false;
      return commitDiskTail(entry, {
        provisional: true,
        provisionalContentRevision: entry.appliedContentRevision,
      }) && Boolean(windows.get(entry.channelId)?.provisional);
    },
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
    mergePeer(channelId: string, incoming: readonly ChannelMessage[], hasMore?: boolean): HistoryWindow | undefined {
      const held = windows.get(channelId);
      if (held?.provisional) return held;
      const head = Math.max(held?.historyHeadSequence ?? 0, newestSequence(held?.messages ?? []));
      const appends = held ? incoming.filter((row) => (row.sequence ?? 0) > head
        && !held.messages.some((existing) => existing.messageId === row.messageId)) : incoming;
      if (!appends.length) return held;
      return mergeRows(channelId, appends, held?.hasOlderMessages ?? hasMore,
        held ? undefined : { contentRevision: null, provisional: true });
    },
    applySocketUpdate(input: HistoryEdit): HistoryWindow | undefined {
      const { channelId, message: row, contentRevision: revision } = editFields(input);
      const held = windows.get(channelId);
      if (!held) return held;
      const floor = historyRevisionFloor(held);
      const prior = held.messages.find((item) => item.messageId === row.messageId);
      const edit = prior && row.recalledAt ? row : editedHistoryMessage(held.messages, row);
      const plan = chbPlanSocketUpdate(
        true,
        row.channelId === channelId,
        floor !== undefined,
        floor ?? 0,
        held.contentRevision !== undefined,
        held.contentRevision ?? 0,
        revision !== undefined,
        revision ?? 0,
        edit !== undefined,
        prior !== undefined,
        Boolean(prior && prior.body === row.body),
      );
      if (!plan.apply) return held;
      return mergeRows(channelId, edit ? [edit] : [], held.hasOlderMessages, {
        contentRevision: plan.advanceRev ? plan.nextRev : undefined,
      });
    },
    invalidate(channelId: string, removal?: HistoryRemoval): void {
      const held = windows.get(channelId);
      if (!held) return;
      const deleted = removal && removalFields(removal);
      if (deleted && deleted.channelId !== channelId) throw new TypeError("Removal belongs to another channel");
      const floor = historyRevisionFloor(held);
      const removeMessageId = deleted?.messageId;
      const remaining = removeMessageId ? held.messages.filter((row) => row.messageId !== removeMessageId) : held.messages;
      const plan = chbPlanInvalidate(
        true,
        deleted?.contentRevision !== undefined,
        deleted?.contentRevision ?? 0,
        floor !== undefined,
        floor ?? 0,
        remaining.length,
        held.hasOlderMessages,
      );
      if (!plan.apply) return;
      if (removeMessageId) edits.forget(channelId, removeMessageId);
      commit(
        channelId,
        plan.useRemaining ? remaining : held.messages,
        held.hasOlderMessages,
        { contentRevision: null, ...(plan.hasPendingRev ? { pendingRevision: plan.pendingRev } : {}) },
      );
    },
    recordFlush(channelId: string, messageId: string, body: string, baseBody: string, opId: string) {
      edits.publish({ channelId, messageId, body, baseBody, flushId: opId });
      changed(channelId);
    },
    projectFlush(channelId: string, messageId: string, body: string, version: number) {
      const held = windows.get(channelId);
      const row = held?.messages.find((item) => item.messageId === messageId);
      if (!chbCanProjectFlush(
        Boolean(row && held),
        Boolean(row?.recalledAt || row?.deletedAt),
        row?.entityVersion !== undefined,
        row?.entityVersion ?? 0,
        version,
        row?.body === body,
      )) return;
      mergeRows(channelId, [{ ...row!, body, entityVersion: version }]);
    },
    settleFlush(channelId: string, messageId: string, opId: string | null, failure?: FlowFailure) {
      const change = edits.get(channelId, messageId);
      const saved = change ? windows.get(channelId)?.messages.find((row) => row.messageId === messageId) : undefined;
      const rebasedMatches = Boolean(
        change && saved && !change.recalledAt && rebaseFlowBody(change, saved.body).body === saved.body,
      );
      const action = chbPlanSettleFlush(
        change !== undefined,
        change?.status === "saving",
        opId !== null,
        opId ?? "",
        change?.flushId ?? "",
        failure !== undefined,
        saved !== undefined,
        Boolean(change?.recalledAt),
        Boolean(saved?.recalledAt),
        rebasedMatches,
      );
      if (action === "noop" || !change) return;
      if (action === "fail_explicit") edits.fail(change, failure);
      else if (action === "fail_conflict") edits.fail(change, "conflict");
      else edits.forget(channelId, messageId);
      changed(channelId);
    },
    beginChange(input: FlowChange) {
      const { channelId, messageId } = input;
      const change = edits.publish(input);
      changed(channelId);
      const current = () => edits.get(channelId, messageId) === change;
      function fail(failure?: FlowFailure) {
        if (edits.fail(change, failure)) changed(channelId);
      }
      return {
        current,
        fail,
        acknowledge() {
          if (!current()) return;
          const saved = windows.get(channelId)?.messages.find((row) => row.messageId === messageId);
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
    acknowledgeConvergedChange(change: LocalFlowChange) {
      const { channelId, messageId } = change;
      if (edits.get(channelId, messageId) !== change) return;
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

function sameRows(left: readonly ChannelMessage[], right: readonly ChannelMessage[]): boolean {
  return left === right || sameValue(left, right);
}
