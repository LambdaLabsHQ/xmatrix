/**
 * Unified block identity, placement, and incremental diff frames shared by
 * Channel and Page containers (Phase 0 of storage unification).
 *
 * All diff frame types introduced here are additive: older clients and runtimes
 * ignore unrecognized server frame types.
 */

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

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isBoundedString(value: unknown, maxLen: number): value is string {
  return typeof value === "string" && value.length > 0 && value.length <= maxLen;
}

function isContainerKind(value: unknown): value is ContainerKind {
  return value === "channel" || value === "page";
}

function isContainerBlockRole(value: unknown): value is ContainerBlockRole {
  return value === "body" || value === "stream" || value === "pinned";
}

function isPositiveSafeInt(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 1;
}

function isIsoTimestamp(value: unknown): value is string {
  return isBoundedString(value, 64) && Number.isFinite(Date.parse(value));
}

function parseMovedChildren(value: unknown): readonly BlockPlacementChildDiff[] | undefined {
  if (!Array.isArray(value) || value.length > 500) return undefined;
  const parsed: BlockPlacementChildDiff[] = [];
  for (const item of value) {
    if (!isPlainRecord(item) ||
        !isBoundedString(item.blockId, 300) ||
        !isBoundedString(item.position, 512)) {
      return undefined;
    }
    if (item.entityVersion !== undefined && !isPositiveSafeInt(item.entityVersion)) {
      return undefined;
    }
    parsed.push({
      blockId: item.blockId,
      position: item.position,
      ...(item.entityVersion !== undefined ? { entityVersion: item.entityVersion } : {}),
    });
  }
  return parsed;
}

/**
 * Strictly decode an incremental unified block diff frame. Returns `undefined`
 * for unrecognized or malformed frames so callers fail closed cleanly.
 */
export function parseUnifiedBlockDiffFrame(value: unknown): UnifiedBlockDiffFrame | undefined {
  if (!isPlainRecord(value)) return undefined;
  if (!isBoundedString(value.containerId, 300) ||
      !isContainerKind(value.containerKind) ||
      !isBoundedString(value.blockId, 300) ||
      !isIsoTimestamp(value.updatedAt)) {
    return undefined;
  }

  if (value.type === "block_collapsed") {
    if (typeof value.collapsed !== "boolean") return undefined;
    if (value.summary !== undefined && !isBoundedString(value.summary, 2000)) return undefined;
    if (value.entityVersion !== undefined && !isPositiveSafeInt(value.entityVersion)) return undefined;
    return {
      type: "block_collapsed",
      containerId: value.containerId,
      containerKind: value.containerKind,
      blockId: value.blockId,
      collapsed: value.collapsed,
      ...(value.summary !== undefined ? { summary: value.summary } : {}),
      ...(value.entityVersion !== undefined ? { entityVersion: value.entityVersion } : {}),
      updatedAt: value.updatedAt,
    };
  }

  if (value.type === "block_placement_changed") {
    const action = value.action;
    if (action !== "placed" && action !== "moved" && action !== "removed" &&
        action !== "reverted" && action !== "home_transferred") {
      return undefined;
    }
    if (value.homeContainerId !== undefined && !isBoundedString(value.homeContainerId, 300)) {
      return undefined;
    }
    if (value.position !== undefined && !isBoundedString(value.position, 512)) return undefined;
    if (value.parentBlockId !== undefined &&
        value.parentBlockId !== null &&
        !isBoundedString(value.parentBlockId, 300)) {
      return undefined;
    }
    if (value.role !== undefined && !isContainerBlockRole(value.role)) return undefined;
    if (value.localSequence !== undefined && !isPositiveSafeInt(value.localSequence)) return undefined;
    let movedChildren: readonly BlockPlacementChildDiff[] | undefined;
    if (value.movedChildren !== undefined) {
      movedChildren = parseMovedChildren(value.movedChildren);
      if (!movedChildren) return undefined;
    }
    return {
      type: "block_placement_changed",
      containerId: value.containerId,
      containerKind: value.containerKind,
      blockId: value.blockId,
      ...(value.homeContainerId !== undefined ? { homeContainerId: value.homeContainerId } : {}),
      action,
      ...(value.position !== undefined ? { position: value.position } : {}),
      ...(value.parentBlockId !== undefined ? { parentBlockId: value.parentBlockId } : {}),
      ...(value.role !== undefined ? { role: value.role } : {}),
      ...(value.localSequence !== undefined ? { localSequence: value.localSequence } : {}),
      ...(movedChildren !== undefined ? { movedChildren } : {}),
      updatedAt: value.updatedAt,
    };
  }

  if (value.type === "block_updated") {
    if (!isBoundedString(value.homeContainerId, 300) ||
        !isContainerKind(value.homeContainerKind) ||
        !isPositiveSafeInt(value.entityVersion) ||
        value.readOnlyView !== true) {
      return undefined;
    }
    if (value.contentHash !== undefined && !isBoundedString(value.contentHash, 300)) {
      return undefined;
    }
    if (value.body !== undefined && (typeof value.body !== "string" || value.body.length > 262_144)) {
      return undefined;
    }
    if (value.tombstone !== undefined &&
        value.tombstone !== "recalled" &&
        value.tombstone !== "deleted") {
      return undefined;
    }
    return {
      type: "block_updated",
      containerId: value.containerId,
      containerKind: value.containerKind,
      blockId: value.blockId,
      homeContainerId: value.homeContainerId,
      homeContainerKind: value.homeContainerKind,
      entityVersion: value.entityVersion,
      ...(value.contentHash !== undefined ? { contentHash: value.contentHash } : {}),
      ...(value.body !== undefined ? { body: value.body } : {}),
      ...(value.tombstone !== undefined ? { tombstone: value.tombstone } : {}),
      readOnlyView: true,
      updatedAt: value.updatedAt,
    };
  }

  if (value.type === "block_conflict") {
    if (!isPositiveSafeInt(value.entityVersion) ||
        !isPositiveSafeInt(value.baseRevision) ||
        typeof value.hasConflict !== "boolean" ||
        typeof value.conflictCount !== "number" ||
        !Number.isSafeInteger(value.conflictCount) ||
        value.conflictCount < 0) {
      return undefined;
    }
    if (value.hasConflict && value.conflictCount === 0) return undefined;
    return {
      type: "block_conflict",
      containerId: value.containerId,
      containerKind: value.containerKind,
      blockId: value.blockId,
      entityVersion: value.entityVersion,
      baseRevision: value.baseRevision,
      hasConflict: value.hasConflict,
      conflictCount: value.conflictCount,
      updatedAt: value.updatedAt,
    };
  }

  return undefined;
}
