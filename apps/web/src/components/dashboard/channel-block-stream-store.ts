import { blockStreamMergeAction } from "@xmatrix/core-mbt";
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
 * Lightweight timeline row descriptor for unpersisted new blocks (`entityVersion === 0`)
 * and just-persisted new blocks waiting on `channel_message_received`.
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
  if (entry.status === "persisted" && entry.liveRev === 0) {
    if (entry.wasUnpersistedNew) {
      return { text: entry.body, streaming: false };
    }
    const effectiveEntity = knownEntity ?? 1;
    if (entry.entityVersion > effectiveEntity && (knownEntity !== undefined || entry.awaitingHistorySync)) {
      return { text: entry.body, streaming: false };
    }
  }
  return undefined;
}

function buildNewRows(entries: ReadonlyMap<string, BlockStreamEntry>): BlockStreamNewRowRef[] {
  const rows: BlockStreamNewRowRef[] = [];
  for (const entry of entries.values()) {
    const activeNew = entry.entityVersion === 0 && entry.status === "streaming";
    const awaitingHistoryRow = entry.wasUnpersistedNew && entry.status === "persisted";
    if (!activeNew && !awaitingHistoryRow) continue;
    rows.push({
      channelId: entry.channelId,
      blockId: entry.blockId,
      writing: activeNew,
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
  let newRows: readonly BlockStreamNewRowRef[] = NO_NEW_ROWS;
  let focusedChannelId: string | null = null;
  let pending: unknown[] = [];
  let cancelFlush: Cancel | null = null;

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

  function applyPersistedMessage(message: ChannelMessage, at: number): boolean {
    if (focusedChannelId === null || message.channelId !== focusedChannelId) return false;
    const local = entries.get(message.messageId);
    const explicitEntity = typeof message.entityVersion === "number"
      && Number.isSafeInteger(message.entityVersion)
      && message.entityVersion >= 1
      ? message.entityVersion
      : undefined;
    const isMutatedMessage = Boolean(
      message.editedAt || message.recalledAt || message.deletedAt || message.movedAt,
    );
    const incomingEntity = explicitEntity
      ?? (isMutatedMessage
        ? (local && local.entityVersion >= 1 && local.liveRev > 0
            ? local.entityVersion + 1
            : Math.max(1, local?.entityVersion ?? 1))
        : 1);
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
      return false;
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
    pending = [];
    if (entries.size === 0 && newRows.length === 0) return;
    entries.clear();
    newRows = NO_NEW_ROWS;
    for (const notify of listeners) notify();
  }

  return {
    receive(frame: unknown): void {
      if (focusedChannelId === null) return;
      pending.push(frame);
      cancelFlush ??= schedule(flush);
    },
    flush,
    focus(channelId: string | null): void {
      if (channelId === focusedChannelId) return;
      focusedChannelId = channelId;
      reset();
    },
    clear(): void {
      focusedChannelId = null;
      reset();
    },
    committed(message: ChannelMessage): void {
      if (focusedChannelId === null || message.channelId !== focusedChannelId) return;
      if (pending.length > 0) flush();
      notifyIfChanged(applyPersistedMessage(message, now()));
    },
    reconcileHistory(channelId: string, messages: readonly ChannelMessage[]): void {
      if (focusedChannelId === null || channelId !== focusedChannelId || messages.length === 0) return;
      if (pending.length > 0) flush();
      const at = now();
      let changed = false;
      for (const message of messages) {
        if (applyPersistedMessage(message, at)) changed = true;
      }
      notifyIfChanged(changed);
    },
    subscribe: (listener: () => void): (() => void) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    newBlocks: (): readonly BlockStreamNewRowRef[] => newRows,
    entry: (blockId: string): BlockStreamEntry | undefined => entries.get(blockId),
  };
}

export type ChannelBlockStreamStore = ReturnType<typeof createChannelBlockStreamStore>;
