/**
 * Unified block identity, placement, and incremental diff frames shared by
 * Channel and Page containers (Phase 0 of storage unification; backed by `#mbt/cbor_crypto`).
 *
 * All diff frame types introduced here are additive: older clients and runtimes
 * ignore unrecognized server frame types.
 */
import { parseUnifiedBlockDiffFrameJson } from "#mbt/cbor_crypto";
import { encodeMbtSentinelJson, unshieldLoneSurrogatesInValue } from "./plain-record.js";

/**
 * Hard ceiling on simultaneous non-home cross-container placements for a single
 * block (design page `bdc4bf6c` §4 Risk 2). Bounds fan-out and prevents
 * unbounded view broadcasts from high-frequency fact/progress blocks.
 */
export const MAX_BLOCK_CROSS_CONTAINER_PLACEMENTS = 32;

export type ContainerKind = "channel" | "page";

export type UnifiedBlockKind =
  | "prose"
  | "heading"
  | "turn"
  | "fact"
  | "ask"
  | "command"
  | "program";

export type ContainerBlockRole = "body" | "stream" | "pinned";

export type BlockRevisionKind =
  | "create"
  | "edit"
  | "suggestion"
  | "accepted"
  | "restore"
  | "recall"
  | "delete"
  | "purge";

export type ContainerBlockEventKind =
  | "place"
  | "move"
  | "remove"
  | "revert"
  | "container_restore";

/** @dormant Staged Phase 0 unified block storage type; Phase 3 wires page storage cutover. */
export type PageStorageMode = "legacy" | "blocks";

/** @dormant Staged Phase 0 diff frame for block collapse/expand state transitions. */
export interface BlockCollapsedDiffFrame {
  type: "block_collapsed";
  containerId: string;
  containerKind: ContainerKind;
  blockId: string;
  collapsed: boolean;
  summary?: string;
  entityVersion?: number;
  updatedAt: string;
}

/** Child placement transition carried by `block_placement_changed`. */
export interface BlockPlacementChildDiff {
  blockId: string;
  position: string;
  entityVersion?: number;
}

/** Diff frame for container placement changes (place/move/remove/revert/home_transferred). */
export interface BlockPlacementChangedDiffFrame {
  type: "block_placement_changed";
  containerId: string;
  containerKind: ContainerKind;
  blockId: string;
  homeContainerId?: string;
  action: "placed" | "moved" | "removed" | "reverted" | "home_transferred";
  position?: string;
  parentBlockId?: string | null;
  role?: ContainerBlockRole;
  localSequence?: number;
  movedChildren?: readonly BlockPlacementChildDiff[];
  updatedAt: string;
}

/**
 * Read-only view update frame pushed to non-home containers where a block is
 * placed whenever its content changes in its home container (design §4 Risk 2).
 * Never triggers Agent `work` wakeups and never mutates `delivery_cursors`.
 */
export interface BlockUpdatedDiffFrame {
  type: "block_updated";
  containerId: string;
  containerKind: ContainerKind;
  blockId: string;
  homeContainerId: string;
  homeContainerKind: ContainerKind;
  entityVersion: number;
  contentHash?: string;
  body?: string;
  tombstone?: "recalled" | "deleted";
  readOnlyView: true;
  updatedAt: string;
}

/** @dormant Staged Phase 0 diff frame for multi-value concurrent edit conflicts on a single block. */
export interface BlockConflictDiffFrame {
  type: "block_conflict";
  containerId: string;
  containerKind: ContainerKind;
  blockId: string;
  entityVersion: number;
  baseRevision: number;
  hasConflict: boolean;
  conflictCount: number;
  updatedAt: string;
}

/**
 * Incremental block-level diff frames added to the input stream alongside
 * `channel_message_updated`. Older clients safely ignore unrecognized types.
 */
export type UnifiedBlockDiffFrame =
  | BlockCollapsedDiffFrame
  | BlockPlacementChangedDiffFrame
  | BlockUpdatedDiffFrame
  | BlockConflictDiffFrame;

/**
 * Strictly decode an incremental unified block diff frame. Returns `undefined`
 * for unrecognized or malformed frames so callers fail closed cleanly.
 */
export function parseUnifiedBlockDiffFrame(value: unknown): UnifiedBlockDiffFrame | undefined {
  const parsed = parseUnifiedBlockDiffFrameJson(encodeMbtSentinelJson(value));
  if (!parsed) return undefined;

  const containerId = unshieldLoneSurrogatesInValue(parsed.containerId);
  const containerKind = parsed.containerKind as ContainerKind;
  const blockId = unshieldLoneSurrogatesInValue(parsed.blockId);
  const updatedAt = unshieldLoneSurrogatesInValue(parsed.updatedAt);

  if (parsed.frameType === "block_collapsed") {
    return {
      type: "block_collapsed",
      containerId,
      containerKind,
      blockId,
      collapsed: parsed.collapsed,
      ...(parsed.summary !== undefined
        ? { summary: unshieldLoneSurrogatesInValue(parsed.summary) }
        : {}),
      ...(parsed.hasEntityVersion ? { entityVersion: parsed.entityVersion } : {}),
      updatedAt,
    };
  }

  if (parsed.frameType === "block_placement_changed") {
    const movedChildren: readonly BlockPlacementChildDiff[] | undefined = parsed.movedChildren
      ? parsed.movedChildren.map((child) => ({
          blockId: unshieldLoneSurrogatesInValue(child.blockId),
          position: unshieldLoneSurrogatesInValue(child.position),
          ...(child.hasEntityVersion ? { entityVersion: child.entityVersion } : {}),
        }))
      : undefined;
    return {
      type: "block_placement_changed",
      containerId,
      containerKind,
      blockId,
      ...(parsed.homeContainerId !== undefined
        ? { homeContainerId: unshieldLoneSurrogatesInValue(parsed.homeContainerId) }
        : {}),
      action: parsed.action as BlockPlacementChangedDiffFrame["action"],
      ...(parsed.position !== undefined
        ? { position: unshieldLoneSurrogatesInValue(parsed.position) }
        : {}),
      ...(parsed.hasParentBlockId
        ? {
            parentBlockId: parsed.parentBlockId !== undefined
              ? unshieldLoneSurrogatesInValue(parsed.parentBlockId)
              : null,
          }
        : {}),
      ...(parsed.role !== undefined ? { role: parsed.role as ContainerBlockRole } : {}),
      ...(parsed.hasLocalSequence ? { localSequence: parsed.localSequence } : {}),
      ...(movedChildren !== undefined ? { movedChildren } : {}),
      updatedAt,
    };
  }

  if (parsed.frameType === "block_updated") {
    return {
      type: "block_updated",
      containerId,
      containerKind,
      blockId,
      homeContainerId: unshieldLoneSurrogatesInValue(parsed.homeContainerId as string),
      homeContainerKind: parsed.homeContainerKind as ContainerKind,
      entityVersion: parsed.entityVersion,
      ...(parsed.contentHash !== undefined
        ? { contentHash: unshieldLoneSurrogatesInValue(parsed.contentHash) }
        : {}),
      ...(parsed.body !== undefined
        ? { body: unshieldLoneSurrogatesInValue(parsed.body) }
        : {}),
      ...(parsed.tombstone !== undefined
        ? { tombstone: parsed.tombstone as "recalled" | "deleted" }
        : {}),
      readOnlyView: true,
      updatedAt,
    };
  }

  if (parsed.frameType === "block_conflict") {
    return {
      type: "block_conflict",
      containerId,
      containerKind,
      blockId,
      entityVersion: parsed.entityVersion,
      baseRevision: parsed.baseRevision,
      hasConflict: parsed.hasConflict,
      conflictCount: parsed.conflictCount,
      updatedAt,
    };
  }

  return undefined;
}
