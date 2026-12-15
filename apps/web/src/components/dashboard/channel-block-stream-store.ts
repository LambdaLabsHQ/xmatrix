import { blockStreamMergeAction, ifcStreamPersistedMergeDecision } from "@xmatrix/core-mbt";
import {
  parseHumanChannelBlockStateMessage,
  type BlockStreamPlacement,
  type BlockStreamStatus,
  type ChannelMessage,
  type HumanChannelBlockStateMessage,
  type MessageSender,
} from "@xmatrix/protocol";
import { shareByKey } from "../../lib/same-value";
import { scheduleAnimationFlush } from "./instance-live-store";

type Cancel = () => void;

export interface ChannelBlockStreamStoreOptions {
  readonly schedule?: (flush: () => void) => Cancel;
  readonly now?: () => number;
}

export interface BlockStreamEntry {
  readonly channelId: string;
  readonly blockId: string;
  readonly entityVersion: number;
  readonly liveRev: number;
  readonly status: BlockStreamStatus;
  readonly body: string;
  readonly from?: MessageSender;
  readonly placement?: BlockStreamPlacement;
  readonly since: number;
  /** True while this block originated at `entityVersion === 0` and has not yet been confirmed in history. */
  readonly wasUnpersistedNew: boolean;
  /** True while this DO state `(entityVersion, liveRev)` is ahead of `historyBook` (waiting on `channel_message_{received,updated}`). */
  readonly awaitingHistorySync: boolean;
}

/**
 * A new block owns a provisional row through every edit until history supplies the row.
 * Omits `body` and `liveRev` so `shareByKey` keeps the array reference stable across
 * streaming deltas and only rebuilds timeline rows when a block opens, persists, or aborts.
 */
export interface BlockStreamNewRowRef {
  readonly channelId: string;
  readonly blockId: string;
  readonly writing: boolean;
  readonly from?: MessageSender;
  readonly placement?: BlockStreamPlacement;
  readonly since: number;
}

export interface ResolvedBlockStreamView {
  readonly text: string;
  readonly streaming: boolean;
}

/**
 * Single-source-of-truth unidirectional projection of a block's live stream state
 * from the monotonic `(entityVersion, liveRev)` semilattice.
 * Never depends on local click/edit UI state.
 */
export interface BlockStreamProjection {
  readonly view: ResolvedBlockStreamView | undefined;
  readonly streaming: boolean;
  readonly persistedOverlayBody: string | undefined;
  readonly authoritativeEntityVersion: number | undefined;
}

/**
 * Channel-scoped local commit checkpoint (from a CRDT flush/committed notice
 * or an in-flight HTTP edit) owned by `ChannelBlockStreamStore` rather than
 * ephemeral `MessageRow` component state so Read and Edit mode project the
 * exact same single source of truth even across `<Virtuoso>` unmount/remount.
 */
export interface LocalBlockCommitEntry {
  readonly channelId: string;
  readonly blockId: string;
  readonly body: string;
  readonly entityVersion?: number;
  readonly baseEntityVersion?: number;
  readonly token?: string;
}

/**
 * Pure projection selector: returns the local commit body while the server
 * snapshot in `historyBook` has not yet caught up or superseded it. Zero
 * `Date.now()` or wall-clock heuristics during render.
 */
export function resolveLocalBlockCommitBody(
  localCommit: LocalBlockCommitEntry | undefined,
  message: { readonly channelId?: string; readonly body: string; readonly entityVersion?: number; readonly recalledAt?: string },
): string | undefined {
  if (!localCommit || message.recalledAt) return undefined;
  if (localCommit.channelId && message.channelId && localCommit.channelId !== message.channelId) return undefined;
  if (message.body.trim() === localCommit.body.trim()) return undefined;
  const supersedeFloor = localCommit.entityVersion ?? localCommit.baseEntityVersion;
  if (
    supersedeFloor !== undefined
    && message.entityVersion !== undefined
    && message.entityVersion > supersedeFloor
  ) {
    return undefined;
  }
  return localCommit.body;
}

const NO_NEW_ROWS: readonly BlockStreamNewRowRef[] = Object.freeze([]);

/**
 * Resolves whether `entry` from the monotonic `(entityVersion, liveRev)` lattice
 * should overlay a timeline row's body (streaming live edit/create, or a persisted
 * checkpoint `(V+1, 0)` that arrived milliseconds ahead of `channel_message_updated`).
 */
export function resolveBlockStreamView(
  entry: BlockStreamEntry | undefined,
  messageEntityVersion?: number,
): ResolvedBlockStreamView | undefined {
  if (!entry || entry.status === "abandoned") return undefined;
  const knownEntity = typeof messageEntityVersion === "number" && messageEntityVersion >= 1
    ? messageEntityVersion
    : undefined;
  if (entry.status === "streaming") {
    if (entry.entityVersion === 0 || knownEntity === undefined || entry.entityVersion >= knownEntity) {
      return { text: entry.body, streaming: true };
    }
    return undefined;
  }
  // A rollback also carries the last saved body, at (V, liveRev > 0).
  if (entry.status === "persisted") {
    if (entry.wasUnpersistedNew && knownEntity === undefined) {
      return { text: entry.body, streaming: false };
    }
    const effectiveEntity = knownEntity ?? 1;
    if (entry.entityVersion > effectiveEntity && (knownEntity !== undefined || entry.awaitingHistorySync)) {
      return { text: entry.body, streaming: false };
    }
  }
  return undefined;
}

/**
 * Projects a block's active stream view, persisted handoff overlay (when DO
 * committed ahead of `historyBook`), and highest known persisted `entityVersion`
 * purely from the monotonic lattice entry and history row.
 */
export function resolveBlockStreamProjection(
  entry: BlockStreamEntry | undefined,
  message: { readonly body: string; readonly entityVersion?: number },
): BlockStreamProjection {
  const view = resolveBlockStreamView(entry, message.entityVersion);
  const streaming = Boolean(view?.streaming);
  const persistedOverlayBody = !streaming
    ? (view?.text
      ?? (entry?.status === "persisted" && entry.body.length > 0 && message.body.length === 0
        ? entry.body
        : undefined))
    : undefined;
  const msgVer = typeof message.entityVersion === "number" && message.entityVersion >= 1
    ? message.entityVersion
    : undefined;
  const entryPersistedVer = entry?.status === "persisted" && entry.entityVersion >= 1
    ? entry.entityVersion
    : undefined;
  const authoritativeEntityVersion = msgVer !== undefined && entryPersistedVer !== undefined
    ? Math.max(msgVer, entryPersistedVer)
    : (entryPersistedVer ?? msgVer);
  return {
    view,
    streaming,
    persistedOverlayBody,
    authoritativeEntityVersion,
  };
}

function buildNewRows(entries: ReadonlyMap<string, BlockStreamEntry>): BlockStreamNewRowRef[] {
  const rows: BlockStreamNewRowRef[] = [];
  for (const entry of entries.values()) {
    // Persistence can race ahead of the history row by multiple stream generations.
    if (!entry.wasUnpersistedNew) continue;
    rows.push({
      channelId: entry.channelId,
      blockId: entry.blockId,
      writing: entry.status === "streaming",
      ...(entry.from ? { from: entry.from } : {}),
      ...(entry.placement ? { placement: entry.placement } : {}),
      since: entry.since,
    });
  }
  rows.sort((a, b) => a.since - b.since || a.blockId.localeCompare(b.blockId));
  return rows;
}

/**
 * Single-source-of-truth monotonic `(entityVersion, liveRev)` semilattice store
 * for unified Agent + Human Channel block streaming (`block_stream_v1`).
 *
 * Every `channel_block_state`, `channel_message_received`, `channel_message_updated`,
 * and `channel_history` transition folds through Z3-proved `blockStreamMergeAction`.
 */
export function createChannelBlockStreamStore(options: ChannelBlockStreamStoreOptions = {}) {
  const schedule = options.schedule ?? scheduleAnimationFlush;
  const now = options.now ?? Date.now;
  const listeners = new Set<() => void>();
  const entries = new Map<string, BlockStreamEntry>();
  const localCommits = new Map<string, LocalBlockCommitEntry>();
  let newRows: readonly BlockStreamNewRowRef[] = NO_NEW_ROWS;
  let focusedChannelId: string | null = null;
  let pending: unknown[] = [];
  let cancelFlush: Cancel | null = null;
  /** The Channel whose entries were kept when the socket went down, awaiting the same focus again. */
  let retainedChannelId: string | null = null;

  function notifyIfChanged(changed: boolean): void {
    if (!changed) return;
    newRows = entries.size === 0
      ? NO_NEW_ROWS
      : shareByKey(newRows, buildNewRows(entries), (row) => row.blockId);
    for (const notify of listeners) notify();
  }

  function applyStateFrame(frame: HumanChannelBlockStateMessage, at: number): boolean {
    if (frame.channelId !== focusedChannelId) return false;
    const local = entries.get(frame.blockId);
    // A rebuilt writer can lose its prefix. Keep the version with the text:
    // accepting only the new revision would let its next delta splice onto the wrong base.
    if (frame.status === "streaming" && frame.body !== undefined) {
      if (frame.entityVersion > 0 && !frame.body.trim()) return false;
      if (local?.status === "streaming" && frame.entityVersion === local.entityVersion
        && !frame.body.startsWith(local.body)) return false;
    }
    const incomingIsDelta = frame.body === undefined && typeof frame.append === "string";
    const action = blockStreamMergeAction({
      hasLocal: local !== undefined,
      localEntity: local?.entityVersion ?? 0,
      localLive: local?.liveRev ?? 0,
      incomingEntity: frame.entityVersion,
      incomingLive: frame.liveRev,
      incomingIsDelta,
      incomingBaseLive: frame.baseLiveRev ?? 0,
    });
    if (action === "ignore_stale" || action === "gap_need_full") return false;
    const nextBody = action === "apply_delta"
      ? `${local?.body ?? ""}${frame.append ?? ""}`
      : frame.status === "abandoned"
        ? ""
        : (frame.body ?? "");
    const wasUnpersistedNew = frame.status === "abandoned"
      ? false
      : frame.entityVersion === 0
        ? true
        : (local?.wasUnpersistedNew ?? false);
    const awaitingHistorySync = frame.status !== "abandoned";
    entries.set(frame.blockId, {
      channelId: frame.channelId,
      blockId: frame.blockId,
      entityVersion: frame.entityVersion,
      liveRev: frame.liveRev,
      status: frame.status,
      body: nextBody,
      ...((frame.from ?? local?.from) ? { from: frame.from ?? local?.from } : {}),
      ...((frame.placement ?? local?.placement) ? { placement: frame.placement ?? local?.placement } : {}),
      since: frame.since ?? local?.since ?? at,
      wasUnpersistedNew,
      awaitingHistorySync,
    });
    return true;
  }

  function reconcileLocalCommit(message: ChannelMessage, incomingEntity: number): boolean {
    const localCommit = localCommits.get(message.messageId);
    if (!localCommit || localCommit.channelId !== message.channelId) return false;
    const supersedeFloor = localCommit.entityVersion ?? localCommit.baseEntityVersion;
    const superseded =
      Boolean(message.recalledAt || message.deletedAt)
      || message.body.trim() === localCommit.body.trim()
      || (supersedeFloor !== undefined && incomingEntity > supersedeFloor);
    if (!superseded) return false;
    localCommits.delete(message.messageId);
    return true;
  }

  function pruneSupersededLocalCommit(message: ChannelMessage): boolean {
    const incomingEntity = typeof message.entityVersion === "number"
      && Number.isSafeInteger(message.entityVersion)
      && message.entityVersion >= 1
      ? message.entityVersion
      : 1;
    return reconcileLocalCommit(message, incomingEntity);
  }

  function applyPersistedMessage(message: ChannelMessage, at: number): boolean {
    if (focusedChannelId === null || message.channelId !== focusedChannelId) return false;
    const local = entries.get(message.messageId);
    const explicitEntity = typeof message.entityVersion === "number"
      && Number.isSafeInteger(message.entityVersion)
      && message.entityVersion >= 1
      ? message.entityVersion
      : undefined;
    const isTombstone = Boolean(message.recalledAt || message.deletedAt);
    const persistedGate = ifcStreamPersistedMergeDecision({
      hasLocal: local !== undefined,
      localEntity: local?.entityVersion ?? 0,
      localLive: local?.liveRev ?? 0,
      hasExplicitEntity: explicitEntity !== undefined,
      incomingEntity: explicitEntity ?? 0,
      isTombstone,
    });
    const incomingEntity = explicitEntity ?? (isTombstone ? (local?.entityVersion ?? 0) + 1 : 1);
    const localCommitCleared = reconcileLocalCommit(message, incomingEntity);
    if (persistedGate === "ignore_stale") {
      // Even a lagging history row takes over placement. Its body may still
      // trail the current checkpoint or preview, including unversioned v1.
      // Never clear `awaitingHistorySync` while an active live stream (`liveRev > 0`)
      // is ahead of pre-stream history at the same `entityVersion`.
      const caughtUp = explicitEntity !== undefined
        && local !== undefined
        && (explicitEntity > local.entityVersion || (explicitEntity === local.entityVersion && local.liveRev === 0));
      if (local && (local.wasUnpersistedNew || (local.awaitingHistorySync && caughtUp))) {
        entries.set(message.messageId, {
          ...local,
          wasUnpersistedNew: false,
          awaitingHistorySync: local.awaitingHistorySync && !caughtUp,
        });
        return true;
      }
      return localCommitCleared;
    }
    const action = blockStreamMergeAction({
      hasLocal: local !== undefined,
      localEntity: local?.entityVersion ?? 0,
      localLive: local?.liveRev ?? 0,
      incomingEntity,
      incomingLive: 0,
      incomingIsDelta: false,
      incomingBaseLive: 0,
    });
    if (action === "ignore_stale" || action === "gap_need_full") {
      if ((local?.wasUnpersistedNew || local?.awaitingHistorySync) && incomingEntity >= local.entityVersion) {
        entries.set(message.messageId, { ...local, wasUnpersistedNew: false, awaitingHistorySync: false });
        return true;
      }
      return localCommitCleared;
    }
    const parsedSentAt = Date.parse(message.sentAt);
    entries.set(message.messageId, {
      channelId: message.channelId,
      blockId: message.messageId,
      entityVersion: incomingEntity,
      liveRev: 0,
      status: "persisted",
      body: message.body,
      from: message.from,
      since: local?.since ?? (Number.isFinite(parsedSentAt) ? parsedSentAt : at),
      wasUnpersistedNew: false,
      awaitingHistorySync: false,
    });
    return true;
  }

  function flush(): void {
    cancelFlush?.();
    cancelFlush = null;
    if (pending.length === 0) return;
    const frames = pending;
    pending = [];
    const at = now();
    let changed = false;
    for (const raw of frames) {
      const parsed = parseHumanChannelBlockStateMessage(raw);
      if (parsed && applyStateFrame(parsed, at)) changed = true;
    }
    notifyIfChanged(changed);
  }

  function reset(): void {
    cancelFlush?.();
    cancelFlush = null;
    retainedChannelId = null;
    pending = [];
    if (entries.size === 0 && localCommits.size === 0 && newRows.length === 0) return;
    entries.clear();
    localCommits.clear();
    newRows = NO_NEW_ROWS;
    for (const notify of listeners) notify();
  }

  function isUrgentBlockStateFrame(frame: unknown): boolean {
    if (frame === null || typeof frame !== "object") return false;
    const record = frame as {
      type?: unknown;
      channelId?: unknown;
      blockId?: unknown;
      status?: unknown;
      body?: unknown;
      append?: unknown;
    };
    if (record.type !== "channel_block_state" || record.channelId !== focusedChannelId) return false;
    if (record.status !== "streaming") return true;
    if (typeof record.blockId !== "string" || !record.blockId) return false;
    const hasVisibleText =
      (typeof record.body === "string" && record.body.trim().length > 0)
      || (typeof record.append === "string" && record.append.trim().length > 0);
    if (!hasVisibleText) return false;
    const existing = entries.get(record.blockId);
    const alreadyVisible = existing !== undefined
      && existing.status === "streaming"
      && existing.body.trim().length > 0;
    return !alreadyVisible;
  }

  return {
    receive(frame: unknown): void {
      if (focusedChannelId === null) return;
      pending.push(frame);
      if (isUrgentBlockStateFrame(frame)) {
        flush();
        return;
      }
      cancelFlush ??= schedule(flush);
    },
    flush,
    focus(channelId: string | null): void {
      if (channelId === focusedChannelId) return;
      if (channelId !== null && channelId === retainedChannelId) {
        // Silence does not imply cancellation. Resume from the last accepted
        // version even if focus replay and every intervening delta were lost.
        focusedChannelId = channelId;
        retainedChannelId = null;
        return;
      }
      focusedChannelId = channelId;
      // Preserve local commits recorded for the newly focused channel before
      // the human WS focus handshake finished (e.g. direct CRDT block edits).
      const preserved = channelId
        ? [...localCommits.entries()].filter(([, entry]) => entry.channelId === channelId)
        : [];
      reset();
      if (preserved.length > 0) {
        for (const [blockId, entry] of preserved) localCommits.set(blockId, entry);
        for (const notify of listeners) notify();
      }
    },
    clear(): void {
      focusedChannelId = null;
      reset();
    },
    /**
     * The socket dropped but the reader is still on the same Channel: keep every block's
     * last known live body on screen (a streaming reply must never blank out on a
     * reconnect) and resume from it when the same Channel is focused again.
     */
    suspend(): void {
      // Include accepted frames still queued for the next animation frame.
      flush();
      // Preserve an existing retained channel across back-to-back socket drops
      // (e.g. a failed redial closing before `human_connected`) so the eventual
      // reconnect focus never wipes still-streaming blocks off screen.
      if (focusedChannelId !== null) retainedChannelId = focusedChannelId;
      focusedChannelId = null;
    },
    committed(message: ChannelMessage): void {
      if (focusedChannelId === null) {
        notifyIfChanged(pruneSupersededLocalCommit(message));
        return;
      }
      if (message.channelId !== focusedChannelId) return;
      if (pending.length > 0) flush();
      notifyIfChanged(applyPersistedMessage(message, now()));
    },
    reconcileHistory(channelId: string, messages: readonly ChannelMessage[]): void {
      if (messages.length === 0) return;
      if (focusedChannelId === null) {
        let changed = false;
        for (const message of messages) {
          if (pruneSupersededLocalCommit(message)) changed = true;
        }
        notifyIfChanged(changed);
        return;
      }
      if (channelId !== focusedChannelId) return;
      if (pending.length > 0) flush();
      const at = now();
      let changed = false;
      for (const message of messages) {
        if (applyPersistedMessage(message, at)) changed = true;
      }
      notifyIfChanged(changed);
    },
    recordLocalCommit(input: LocalBlockCommitEntry): void {
      if (!input.blockId || !input.channelId) return;
      if (focusedChannelId !== null && input.channelId !== focusedChannelId) return;
      const prev = localCommits.get(input.blockId);
      if (
        prev
        && prev.entityVersion !== undefined
        && input.entityVersion !== undefined
        && input.entityVersion < prev.entityVersion
      ) {
        return;
      }
      // Never let a versionless optimistic flush erase a confirmed higher version floor.
      const inheritedFloor = prev
        ? (prev.entityVersion ?? prev.baseEntityVersion)
        : undefined;
      const mergedBaseVersion = input.baseEntityVersion !== undefined && inheritedFloor !== undefined
        ? Math.max(input.baseEntityVersion, inheritedFloor)
        : (input.baseEntityVersion ?? inheritedFloor);
      const effective: LocalBlockCommitEntry = input.entityVersion === undefined && mergedBaseVersion !== undefined
        ? { ...input, baseEntityVersion: mergedBaseVersion }
        : input;
      if (
        prev
        && prev.body === effective.body
        && prev.entityVersion === effective.entityVersion
        && prev.baseEntityVersion === effective.baseEntityVersion
        && prev.token === effective.token
      ) {
        return;
      }
      localCommits.set(effective.blockId, effective);
      for (const notify of listeners) notify();
    },
    clearLocalCommit(blockId: string, token?: string): void {
      const prev = localCommits.get(blockId);
      if (!prev) return;
      if (token !== undefined && prev.token !== token) return;
      localCommits.delete(blockId);
      for (const notify of listeners) notify();
    },
    subscribe: (listener: () => void): (() => void) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    newBlocks: (): readonly BlockStreamNewRowRef[] => newRows,
    entry: (blockId: string): BlockStreamEntry | undefined => entries.get(blockId),
    isStreaming: (blockId: string, messageEntityVersion?: number): boolean =>
      Boolean(resolveBlockStreamView(entries.get(blockId), messageEntityVersion)?.streaming),
    localCommit: (blockId: string): LocalBlockCommitEntry | undefined => localCommits.get(blockId),
  };
}

export type ChannelBlockStreamStore = ReturnType<typeof createChannelBlockStreamStore>;
