import { defaultBlockRevisionRetentionPolicy } from "#mbt/db_core";
import type {
  BlockRevisionKind,
  ContainerBlockEventKind,
  ContainerBlockRole,
  ContainerKind,
  UnifiedBlockKind,
} from "@xmatrix/protocol";

/**
 * Phase 0 storage-unification boundary ports (`BlockStore` and
 * `ContainerDocumentPort`).
 *
 * These interfaces define the contract separating block content identity
 * (`data.messages` / `data.block_revisions`) from container-scoped placement
 * (`data.container_blocks` / `data.container_block_events` /
 * `data.container_revisions`). Phase 1 introduces the schema only; no production
 * code reads or writes the new tables yet.
 */

/** @dormant Staged Phase 0 unified block storage boundary type. */
export interface BlockActorRef {
  kind: "user" | "agent" | "app" | "system";
  id: string;
  label?: string;
  ownerUserId?: string;
}

/** @dormant Staged Phase 0 unified block storage boundary type. */
export interface BlockRecord {
  spaceId: string;
  /** Stable block identity: equals existing `data.messages.message_id`. */
  blockId: string;
  /** Permission and lifecycle home container (channel ID or page ID). */
  homeContainerId: string;
  containerKind: ContainerKind;
  blockKind: UnifiedBlockKind;
  entityVersion: number;
  contentHash: string;
  body?: string;
  payloadBundleBase64?: string | null;
  authorKind: "user" | "agent" | "app" | "system";
  authorId: string;
  hasConflict?: boolean;
  createdAt: string;
  updatedAt: string;
  editedAt?: string | null;
  recalledAt?: string | null;
  deletedAt?: string | null;
}

/** @dormant Staged Phase 0 unified block storage boundary type. */
export interface BlockRevisionRecord {
  spaceId: string;
  blockId: string;
  revision: number;
  kind: BlockRevisionKind;
  contentHash: string;
  body?: string | null;
  payloadBundleBase64?: string | null;
  basedOnRevision?: number | null;
  authors: readonly BlockActorRef[];
  sourceContainerId?: string | null;
  sourceExecutionId?: string | null;
  createdAt: string;
  /** Advances only when same-author edits within the same execution (or 60s window) fold in place into this active revision row. */
  updatedAt: string;
}

/**
 * Retention and coalescing policy for `data.block_revisions` (design §2.5).
 *
 * @dormant Staged Phase 0 policy contract consumed by Phase 2 writers.
 */
export interface BlockRevisionRetentionPolicy {
  /** Never snapshot transient `work-activity-update` edits or unclosed streaming drafts. */
  skipWorkActivityUpdates: true;
  /** Write v1 + v2 atomically on a block's first content edit so untouched rows add zero rows. */
  copyOnFirstEdit: true;
  /** Coalesce consecutive edits by the same author within the same `sourceExecutionId` in place. */
  coalesceSameExecution: true;
  /** Coalesce consecutive un-executed edits by the same author within this window (seconds). */
  coalesceWindowSeconds: number;
  /** Rolling history cap for high-frequency `fact` blocks. */
  maxFactBlockRevisions: number;
}

const _defaultRetention = defaultBlockRevisionRetentionPolicy();

/** @dormant Staged Phase 0 default retention policy for Phase 2 writers. */
export const DEFAULT_BLOCK_REVISION_RETENTION_POLICY: Readonly<BlockRevisionRetentionPolicy> =
  Object.freeze({
    skipWorkActivityUpdates: _defaultRetention.skip_work_activity_updates as true,
    copyOnFirstEdit: _defaultRetention.copy_on_first_edit as true,
    coalesceSameExecution: _defaultRetention.coalesce_same_execution as true,
    coalesceWindowSeconds: _defaultRetention.coalesce_window_seconds,
    maxFactBlockRevisions: _defaultRetention.max_fact_block_revisions,
  });

/** @dormant Staged Phase 0 unified block storage boundary type. */
export interface ContainerBlockPlacement {
  spaceId: string;
  containerId: string;
  containerKind: ContainerKind;
  blockId: string;
  homeContainerId: string;
  position: string;
  parentBlockId: string | null;
  role: ContainerBlockRole;
  localSequence: number;
  headingSlug?: string | null;
  placedAt: string;
  updatedAt: string;
  removedAt?: string | null;
}

/** @dormant Staged Phase 0 unified block storage boundary type. */
export interface ContainerBlockMovedChild {
  blockId: string;
  fromPosition: string | null;
  toPosition: string | null;
  entityVersion?: number;
}

/** @dormant Staged Phase 0 unified block storage boundary type. */
export interface ContainerBlockEventRecord {
  spaceId: string;
  eventId: string;
  containerId: string;
  containerKind: ContainerKind;
  blockId: string;
  eventKind: ContainerBlockEventKind;
  actorKind: "user" | "agent" | "system";
  actorId: string;
  fromPosition?: string | null;
  fromParentBlockId?: string | null;
  toPosition?: string | null;
  toParentBlockId?: string | null;
  targetKind?: "after" | "under" | "revert" | null;
  targetBlockId?: string | null;
  revertedEventId?: string | null;
  movedChildren?: readonly ContainerBlockMovedChild[] | null;
  occurredAt: string;
}

/** @dormant Staged Phase 0 unified block storage boundary type. */
export interface ContainerRevisionManifest {
  spaceId: string;
  containerId: string;
  containerKind: ContainerKind;
  revision: number;
  kind: "edit" | "suggestion" | "accepted" | "restore" | "purge" | "upgrade";
  basedOnRevision?: number | null;
  authors: readonly BlockActorRef[];
  changedBlockIds: readonly string[];
  blockRevisions: Readonly<Record<string, number>>;
  orderCheckpoint?: ReadonlyArray<readonly [blockId: string, revision: number]> | null;
  createdAt: string;
}

/**
 * Authoritative content-entity boundary for unified blocks and their
 * per-block revision history.
 *
 * Editing content requires write permission on `homeContainerId`; read paths
 * fail closed unless the caller holds read permission on both the viewing
 * container and `homeContainerId`.
 *
 * @dormant Staged Phase 0 boundary interface; Phase 2/3 supplies concrete PostgreSQL adapters.
 */
export interface BlockStore {
  getBlock(input: {
    requestId: string;
    spaceId: string;
    blockId: string;
  }): Promise<BlockRecord | null>;

  getBlocks(input: {
    requestId: string;
    spaceId: string;
    blockIds: readonly string[];
  }): Promise<ReadonlyMap<string, BlockRecord>>;

  getBlockRevision(input: {
    requestId: string;
    spaceId: string;
    blockId: string;
    revision: number;
  }): Promise<BlockRevisionRecord | null>;

  listBlockRevisions(input: {
    requestId: string;
    spaceId: string;
    blockId: string;
    limit?: number;
    beforeRevision?: number;
  }): Promise<readonly BlockRevisionRecord[]>;

  commitBlockContent(input: {
    requestId: string;
    spaceId: string;
    blockId: string;
    baseRevision: number;
    kind: BlockRevisionKind;
    contentHash: string;
    body?: string | null;
    payloadBundleBase64?: string | null;
    authors: readonly BlockActorRef[];
    sourceContainerId?: string | null;
    sourceExecutionId?: string | null;
    occurredAt: string;
  }): Promise<{ block: BlockRecord; revision: BlockRevisionRecord }>;
}

/**
 * Container-scoped document projection and placement boundary shared by
 * Channels and Pages.
 *
 * Placement mutations (`move`, `remove`) require write permission on the
 * target container only; `place` additionally requires read permission on the
 * block's `homeContainerId`.
 *
 * @dormant Staged Phase 0 boundary interface; Phase 3/4 supplies concrete PostgreSQL adapters.
 */
export interface ContainerDocumentPort {
  listContainerBlocks(input: {
    requestId: string;
    spaceId: string;
    containerId: string;
    containerKind: ContainerKind;
    order: "position" | "sequence";
    limit?: number;
    afterPosition?: string;
    beforePosition?: string;
    includeRemoved?: boolean;
  }): Promise<readonly ContainerBlockPlacement[]>;

  placeBlock(input: {
    requestId: string;
    spaceId: string;
    containerId: string;
    containerKind: ContainerKind;
    blockId: string;
    homeContainerId: string;
    actor: BlockActorRef;
    role?: ContainerBlockRole;
    afterBlockId?: string;
    underBlockId?: string;
    headingSlug?: string | null;
    occurredAt: string;
  }): Promise<{ placement: ContainerBlockPlacement; event: ContainerBlockEventRecord }>;

  moveBlock(input: {
    requestId: string;
    spaceId: string;
    containerId: string;
    containerKind: ContainerKind;
    blockId: string;
    actor: BlockActorRef;
    afterBlockId?: string;
    underBlockId?: string;
    occurredAt: string;
  }): Promise<{ placement: ContainerBlockPlacement; event: ContainerBlockEventRecord }>;

  removeBlockPlacement(input: {
    requestId: string;
    spaceId: string;
    containerId: string;
    containerKind: ContainerKind;
    blockId: string;
    actor: BlockActorRef;
    occurredAt: string;
  }): Promise<{ event: ContainerBlockEventRecord }>;

  listContainerBlockEvents(input: {
    requestId: string;
    spaceId: string;
    containerId: string;
    blockId?: string;
    limit?: number;
  }): Promise<readonly ContainerBlockEventRecord[]>;

  getContainerRevision(input: {
    requestId: string;
    spaceId: string;
    containerId: string;
    revision?: number;
  }): Promise<ContainerRevisionManifest | null>;

  commitContainerRevision(input: {
    requestId: string;
    spaceId: string;
    containerId: string;
    containerKind: ContainerKind;
    baseRevision?: number | null;
    kind: ContainerRevisionManifest["kind"];
    authors: readonly BlockActorRef[];
    changedBlockIds: readonly string[];
    blockRevisions: Readonly<Record<string, number>>;
    orderCheckpoint?: ReadonlyArray<readonly [blockId: string, revision: number]> | null;
    occurredAt: string;
  }): Promise<ContainerRevisionManifest>;
}
