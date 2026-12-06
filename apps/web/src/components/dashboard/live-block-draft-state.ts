import { liveDraftEffectiveExpiry } from "@xmatrix/core-mbt";
import {
  LIVE_BLOCK_DRAFT_TTL_MS,
  liveBlockDraftKey,
  parseLiveBlockDraftRecord,
  resolveVisualInsertAnchorId,
  type BlockOrderNode,
  type LiveBlockDraftRecord,
} from "@xmatrix/protocol";
import type { HumanLiveBlockDraftMessage } from "@xmatrix/protocol/connections/human";
import { createChannelFrameStream } from "./channel-frame-stream";

export const TAIL_INSERT_ANCHOR_KEY = "__tail__";

export interface OptimisticBlockBodyState {
  readonly body: string;
  readonly entityVersion?: number;
  readonly baseEditedAt?: string;
  readonly setAt: number;
}

const OPTIMISTIC_BLOCK_BODY_TTL_MS = 8_000;

/**
 * Keeps the user's latest committed body visible on the timeline row until the
 * authoritative server snapshot catches up or a strictly newer edit supersedes
 * it, preventing intermediate WS `channel_message_updated` frames from flashing
 * an older edit back onto the screen.
 */
export function resolveOptimisticBlockBody(
  optimistic: OptimisticBlockBodyState | null,
  message: { readonly body: string; readonly editedAt?: string; readonly entityVersion?: number },
  now: number,
): string | undefined {
  if (!optimistic) return undefined;
  if (message.body.trim() === optimistic.body.trim()) return undefined;
  if (
    optimistic.entityVersion !== undefined
    && message.entityVersion !== undefined
    && message.entityVersion > optimistic.entityVersion
  ) {
    return undefined;
  }
  if (
    now - optimistic.setAt > OPTIMISTIC_BLOCK_BODY_TTL_MS
    && message.editedAt !== undefined
    && message.editedAt !== optimistic.baseEditedAt
  ) {
    return undefined;
  }
  return optimistic.body;
}

function parseLiveBlockDraftFrame(value: unknown, channelId: string): LiveBlockDraftRecord | undefined {
  if (!value || typeof value !== "object") return undefined;
  const frame = value as Partial<HumanLiveBlockDraftMessage>;
  if (frame.type !== "channel_live_block_draft" || frame.channelId !== channelId) return undefined;
  return parseLiveBlockDraftRecord(frame.draft);
}

function draftExpiry(draft: LiveBlockDraftRecord): number {
  return liveDraftEffectiveExpiry(draft.updatedAt, draft.expiresAt, LIVE_BLOCK_DRAFT_TTL_MS);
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
 * Functional channel frame stream holding transient `channel_live_block_draft` frames
 * for the focused Channel. Zero DB persistence, zero imperative store boilerplate.
 */
export function createLiveBlockDraftStore(options: LiveBlockDraftStoreOptions = {}) {
  const stream = createChannelFrameStream<LiveBlockDraftRecord>({
    parse: parseLiveBlockDraftFrame,
    keyOf: (draft) => liveBlockDraftKey(draft.actor.id, draft.draftId),
    shouldKeep: (draft) => draft.active,
    isAlive: (draft, at) => at < draftExpiry(draft),
    nextExpiry: (records) => records.reduce((min, draft) => Math.min(min, draftExpiry(draft)), Number.POSITIVE_INFINITY),
    now: options.now,
  });

  return {
    receive: stream.receive,
    focus: stream.focus,
    clear: stream.clear,
    prune: stream.prune,
    subscribe: stream.subscribe,
    records: stream.records,
  };
}

export type LiveBlockDraftStore = ReturnType<typeof createLiveBlockDraftStore>;
