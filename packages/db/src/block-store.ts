import type {
  BlockRevisionKind,
  ContainerBlockEventKind,
  ContainerBlockRole,
  ContainerKind,
  UnifiedBlockKind,
} from "@xmatrix/protocol";

/**
 * Phase 0 storage-unification boundary ports (`BlockStore` and
 * `ContainerDocumentPort`) separating block content identity from
 * container-scoped placement.
 */

type BlockAuthorKind = "user" | "agent" | "app" | "system";
type RevisionOrderCheckpoint = ReadonlyArray<readonly [blockId: string, revision: number]>;

interface BlockContentBase {
  spaceId: string;
  blockId: string;
  contentHash: string;
  payloadBundleBase64?: string | null;
  createdAt: string;
  updatedAt: string;
}

interface BlockRevisionPayload {
  kind: BlockRevisionKind;
  contentHash: string;
  body?: string | null;
  payloadBundleBase64?: string | null;
  authors: readonly BlockActorRef[];
  sourceContainerId?: string | null;
  sourceExecutionId?: string | null;
}

interface ContainerScope {
  spaceId: string;
  containerId: string;
  containerKind: ContainerKind;
}

interface ContainerRevisionPayload {
  kind: "edit" | "suggestion" | "accepted" | "restore" | "purge" | "upgrade";
  authors: readonly BlockActorRef[];
  changedBlockIds: readonly string[];
  blockRevisions: Readonly<Record<string, number>>;
  orderCheckpoint?: RevisionOrderCheckpoint | null;
}

type SpaceRequest = { requestId: string; spaceId: string };
type BlockRequest = SpaceRequest & { blockId: string };
type ContainerRequest = SpaceRequest & { containerId: string };
type ContainerKindRequest = ContainerRequest & { containerKind: ContainerKind };
type PlacementAnchor = { afterBlockId?: string; underBlockId?: string };
type PlacementMutationRequest = ContainerKindRequest & {
  blockId: string;
  actor: BlockActorRef;
  occurredAt: string;
};

/** @dormant Staged Phase 0 unified block storage boundary type. */
export interface BlockActorRef {
  kind: BlockAuthorKind;
  id: string;
  label?: string;
  ownerUserId?: string;
}

/** @dormant Staged Phase 0 unified block storage boundary type. */
export interface BlockRecord extends BlockContentBase {
  homeContainerId: string;
  containerKind: ContainerKind;
  blockKind: UnifiedBlockKind;
  entityVersion: number;
  body?: string;
  authorKind: BlockAuthorKind;
  authorId: string;
  hasConflict?: boolean;
  editedAt?: string | null;
  recalledAt?: string | null;
  deletedAt?: string | null;
}

/** @dormant Staged Phase 0 unified block storage boundary type. */
export interface BlockRevisionRecord extends BlockContentBase, BlockRevisionPayload {
  revision: number;
  basedOnRevision?: number | null;
}

/** @dormant Staged Phase 0 policy contract consumed by Phase 2 writers (design §2.5). */
export interface BlockRevisionRetentionPolicy {
  skipWorkActivityUpdates: true;
  copyOnFirstEdit: true;
  coalesceSameExecution: true;
  coalesceWindowSeconds: number;
  maxFactBlockRevisions: number;
}

/** @dormant Staged Phase 0 default retention policy for Phase 2 writers. */
export const DEFAULT_BLOCK_REVISION_RETENTION_POLICY: Readonly<BlockRevisionRetentionPolicy> =
  Object.freeze({
    skipWorkActivityUpdates: true,
    copyOnFirstEdit: true,
    coalesceSameExecution: true,
    coalesceWindowSeconds: 60,
    maxFactBlockRevisions: 50,
  });

/** @dormant Staged Phase 0 unified block storage boundary type. */
export interface ContainerBlockPlacement extends ContainerScope {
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
export interface ContainerBlockEventRecord extends ContainerScope {
  eventId: string;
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
export interface ContainerRevisionManifest extends ContainerScope, ContainerRevisionPayload {
  revision: number;
  basedOnRevision?: number | null;
  createdAt: string;
}

/** @dormant Staged Phase 0 boundary interface; Phase 2/3 supplies concrete PostgreSQL adapters. */
export interface BlockStore {
  getBlock(input: BlockRequest): Promise<BlockRecord | null>;
  getBlocks(input: SpaceRequest & { blockIds: readonly string[] }): Promise<ReadonlyMap<string, BlockRecord>>;
  getBlockRevision(input: BlockRequest & { revision: number }): Promise<BlockRevisionRecord | null>;
  listBlockRevisions(
    input: BlockRequest & { limit?: number; beforeRevision?: number },
  ): Promise<readonly BlockRevisionRecord[]>;
  commitBlockContent(
    input: BlockRequest & BlockRevisionPayload & { baseRevision: number; occurredAt: string },
  ): Promise<{ block: BlockRecord; revision: BlockRevisionRecord }>;
}

/** @dormant Staged Phase 0 boundary interface; Phase 3/4 supplies concrete PostgreSQL adapters. */
export interface ContainerDocumentPort {
  listContainerBlocks(
    input: ContainerKindRequest & {
      order: "position" | "sequence";
      limit?: number;
      afterPosition?: string;
      beforePosition?: string;
      includeRemoved?: boolean;
    },
  ): Promise<readonly ContainerBlockPlacement[]>;
  placeBlock(
    input: PlacementMutationRequest & PlacementAnchor & {
      homeContainerId: string;
      role?: ContainerBlockRole;
      headingSlug?: string | null;
    },
  ): Promise<{ placement: ContainerBlockPlacement; event: ContainerBlockEventRecord }>;
  moveBlock(
    input: PlacementMutationRequest & PlacementAnchor,
  ): Promise<{ placement: ContainerBlockPlacement; event: ContainerBlockEventRecord }>;
  removeBlockPlacement(input: PlacementMutationRequest): Promise<{ event: ContainerBlockEventRecord }>;
  listContainerBlockEvents(
    input: ContainerRequest & { blockId?: string; limit?: number },
  ): Promise<readonly ContainerBlockEventRecord[]>;
  getContainerRevision(
    input: ContainerRequest & { revision?: number },
  ): Promise<ContainerRevisionManifest | null>;
  commitContainerRevision(
    input: ContainerKindRequest & ContainerRevisionPayload & {
      baseRevision?: number | null;
      occurredAt: string;
    },
  ): Promise<ContainerRevisionManifest>;
}
