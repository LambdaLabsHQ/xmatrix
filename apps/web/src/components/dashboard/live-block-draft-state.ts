import {
  LIVE_BLOCK_DRAFT_TTL_MS,
  liveBlockDraftKey,
  parseLiveBlockDraftRecord,
  resolveVisualInsertAnchorId,
  type BlockOrderNode,
  type LiveBlockDraftRecord,
} from "@xmatrix/protocol";
import type { HumanLiveBlockDraftMessage } from "@xmatrix/protocol/connections/human";

export const TAIL_INSERT_ANCHOR_KEY = "__tail__";

interface LiveBlockDraftState {
  readonly records: ReadonlyMap<string, LiveBlockDraftRecord>;
}

const NO_DRAFTS_STATE: LiveBlockDraftState = { records: new Map() };
const NO_DRAFT_RECORDS: readonly LiveBlockDraftRecord[] = [];

function isLiveBlockDraftFrame(value: unknown): value is HumanLiveBlockDraftMessage {
  if (!value || typeof value !== "object") return false;
  const frame = value as Partial<HumanLiveBlockDraftMessage>;
  if (frame.type !== "channel_live_block_draft" || typeof frame.channelId !== "string" || frame.channelId.length === 0) {
    return false;
  }
  return parseLiveBlockDraftRecord(frame.draft) !== undefined;
}

/** Applies a single `LiveBlockDraftRecord` delta (`active: false` removes it immediately). */
export function applyLiveBlockDraftRecord(
  state: LiveBlockDraftState,
  draft: LiveBlockDraftRecord,
): LiveBlockDraftState {
  const key = liveBlockDraftKey(draft.actor.id, draft.draftId);
  if (!draft.active && !state.records.has(key)) return state;
  const next = new Map(state.records);
  if (draft.active) next.set(key, draft);
  else next.delete(key);
  return { records: next };
}

/** Drops transient live drafts whose `expiresAt` (or TTL fallback) has elapsed. */
export function pruneExpiredLiveBlockDrafts(
  state: LiveBlockDraftState,
  now: number,
): LiveBlockDraftState {
  let dropped = false;
  for (const draft of state.records.values()) {
    const expiry = draft.expiresAt ?? (draft.updatedAt + LIVE_BLOCK_DRAFT_TTL_MS);
    if (now >= expiry) {
      dropped = true;
      break;
    }
  }
  if (!dropped) return state;
  const records = new Map<string, LiveBlockDraftRecord>();
  for (const [key, draft] of state.records) {
    const expiry = draft.expiresAt ?? (draft.updatedAt + LIVE_BLOCK_DRAFT_TTL_MS);
    if (now < expiry) records.set(key, draft);
  }
  return { records };
}

/**
 * Returns the freshest active remote `"edit"` draft targeting `blockId` (excluding the
 * local viewer so local ProseMirror state always owns the user's own typing).
 */
export function remoteEditDraftForBlock(
  records: readonly LiveBlockDraftRecord[],
  blockId: string | undefined,
  excludeUserId?: string | null,
): LiveBlockDraftRecord | undefined {
  if (!blockId) return undefined;
  let winner: LiveBlockDraftRecord | undefined;
  for (const draft of records) {
    if (!draft.active || draft.mode !== "edit" || draft.blockId !== blockId) continue;
    if (excludeUserId && draft.actor.id === excludeUserId) continue;
    if (!winner || draft.updatedAt >= winner.updatedAt) winner = draft;
  }
  return winner;
}

/**
 * Groups active remote `"insert"` drafts by their canonical visual anchor row
 * (`resolveVisualInsertAnchorId` when `orderedBlocks` is supplied, matching
 * PostgreSQL `resolveBlockPlacement` so drafts never jump across subtrees on commit).
 * Concurrent drafts at the same anchor sort stably by `(createdAt ?? updatedAt, draftId)`
 * so keystrokes never swap their relative order.
 */
export function remoteInsertDraftsByAnchor(
  records: readonly LiveBlockDraftRecord[],
  excludeUserId?: string | null,
  orderedBlocks?: readonly BlockOrderNode[],
): ReadonlyMap<string, readonly LiveBlockDraftRecord[]> {
  const grouped = new Map<string, LiveBlockDraftRecord[]>();
  for (const draft of records) {
    if (!draft.active || draft.mode !== "insert") continue;
    if (excludeUserId && draft.actor.id === excludeUserId) continue;
    const anchor = orderedBlocks
      ? (resolveVisualInsertAnchorId(orderedBlocks, {
          ...(draft.afterBlockId ? { afterBlockId: draft.afterBlockId } : {}),
          ...(draft.underBlockId ? { underBlockId: draft.underBlockId } : {}),
        }) ?? TAIL_INSERT_ANCHOR_KEY)
      : (draft.afterBlockId ?? draft.underBlockId ?? TAIL_INSERT_ANCHOR_KEY);
    const list = grouped.get(anchor);
    if (list) list.push(draft);
    else grouped.set(anchor, [draft]);
  }
  for (const list of grouped.values()) {
    list.sort((a, b) => (a.createdAt ?? a.updatedAt) - (b.createdAt ?? b.updatedAt) || a.draftId.localeCompare(b.draftId));
  }
  return grouped;
}

interface LiveBlockDraftStoreOptions {
  now?: () => number;
}

/**
 * Lightweight store holding transient `channel_live_block_draft` frames for the
 * focused Channel. Keeps zero DB persistence and never triggers React shell re-renders.
 */
export function createLiveBlockDraftStore(options: LiveBlockDraftStoreOptions = {}) {
  const now = options.now ?? Date.now;
  const listeners = new Set<() => void>();
  let state: LiveBlockDraftState = NO_DRAFTS_STATE;
  let snapshot: readonly LiveBlockDraftRecord[] = NO_DRAFT_RECORDS;
  let focusedChannelId: string | null = null;
  let pruneTimer: ReturnType<typeof setTimeout> | null = null;

  function schedulePrune(): void {
    if (pruneTimer !== null) {
      clearTimeout(pruneTimer);
      pruneTimer = null;
    }
    if (state.records.size === 0) return;
    let soonest = Number.POSITIVE_INFINITY;
    for (const draft of state.records.values()) {
      const expiry = draft.expiresAt ?? (draft.updatedAt + LIVE_BLOCK_DRAFT_TTL_MS);
      if (expiry < soonest) soonest = expiry;
    }
    if (!Number.isFinite(soonest)) return;
    const delay = Math.max(50, soonest - now() + 25);
    pruneTimer = setTimeout(() => {
      pruneTimer = null;
      commit(state);
    }, delay);
  }

  function commit(next: LiveBlockDraftState): void {
    const pruned = pruneExpiredLiveBlockDrafts(next, now());
    if (pruned === state) {
      schedulePrune();
      return;
    }
    state = pruned;
    snapshot = pruned.records.size === 0 ? NO_DRAFT_RECORDS : [...pruned.records.values()];
    schedulePrune();
    for (const notify of listeners) notify();
  }

  return {
    receive(frame: unknown): void {
      if (focusedChannelId === null || !isLiveBlockDraftFrame(frame) || frame.channelId !== focusedChannelId) return;
      const draft = parseLiveBlockDraftRecord(frame.draft);
      if (!draft) return;
      commit(applyLiveBlockDraftRecord(state, draft));
    },
    focus(channelId: string | null): void {
      if (channelId === focusedChannelId) return;
      focusedChannelId = channelId;
      commit(NO_DRAFTS_STATE);
    },
    clear(): void {
      focusedChannelId = null;
      commit(NO_DRAFTS_STATE);
    },
    prune(): void {
      commit(state);
    },
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    records: (): readonly LiveBlockDraftRecord[] => snapshot,
  };
}

export type LiveBlockDraftStore = ReturnType<typeof createLiveBlockDraftStore>;
