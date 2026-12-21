import { PostgresBlockPlacementRepository } from "@xmatrix/db";
import type {
  BlockPlacementChangedDiffFrame,
  BlockUpdatedDiffFrame,
  ContainerBlockRole,
  ContainerKind,
} from "@xmatrix/protocol";
import { isBlockPlacementsEnabled } from "./block-placements-flag";
import { isPageSessionBlockShardsEnabled } from "./page-blocks-flag";
import { pageSessionStub } from "./page-session-client";
import { createPostgresAuthorityDatabase } from "./postgres-authority-fleet";
import { POSTGRES_MESSAGE_CONNECT_TIMEOUT_MS } from "./postgres-message-database-policy";
import {
  deliverToAudience,
  RUNTIME_BLOCK_VIEW_FRAME_URL,
  runtimeJsonRequest,
} from "./runtime-transport/runtime-principal-delivery";
import type { Env } from "./types";

/**
 * Phase 4 read-only live view fan-out for cross-container block placements
 * (design page `bdc4bf6c` §4 Risk 2).
 *
 * Guarantees:
 *   - Short-circuits immediately when `isBlockPlacementsEnabled(env, spaceId)` is false;
 *   - Sends ONLY read-only `block_updated` (`readOnlyView: true`) or
 *     `block_placement_changed` frames to joint-authorized Human viewers;
 *   - Sets `instanceOwners: []` on every Runtime delivery so Agent cells and
 *     Agent wake paths are NEVER invoked for non-home containers;
 *   - For non-home Pages, posts to `RelayPageSession`'s `/internal/block-view-frame`,
 *     which skips `coWriter` sockets and NEVER calls `wakeCoWriters()`;
 *   - NEVER touches `data.delivery_cursors` or `data.channel_content_counters`.
 */

const fanoutDatabaseOptions = {
  applicationName: "xmatrix-block-placements",
  connectTimeoutMs: POSTGRES_MESSAGE_CONNECT_TIMEOUT_MS,
  statementTimeoutMs: 5_000,
  transactionTimeoutMs: 10_000,
  lockTimeoutMs: 2_000,
} as const;

export function createBlockPlacementRepository(env: Env): PostgresBlockPlacementRepository {
  return new PostgresBlockPlacementRepository(
    createPostgresAuthorityDatabase(env, fanoutDatabaseOptions),
  );
}

async function deliverFrameToContainerViewers(
  env: Env,
  input: {
    spaceId: string;
    containerId: string;
    containerKind: ContainerKind;
    recipientUserIds: readonly string[];
    frame: BlockUpdatedDiffFrame | BlockPlacementChangedDiffFrame;
  },
): Promise<void> {
  if (input.recipientUserIds.length === 0) return;
  if (input.containerKind === "page") {
    if (!env.RELAY_PAGE_SESSION) return;
    const stub = pageSessionStub(env, input.spaceId, input.containerId);
    await stub
      .fetch(
        new Request("https://page-session/internal/block-view-frame", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            frame: input.frame,
            allowedUserIds: input.recipientUserIds,
          }),
        }),
      )
      .catch(() => {
        /* best-effort live refresh; authoritative reads always reflect committed DB state */
      });
    return;
  }

  // Channel viewers: deliver ONLY to Human cells (`instanceOwners: []`) so no
  // non-home Agent Instance is ever contacted or woken.
  await deliverToAudience({
    env,
    audience: { humans: input.recipientUserIds, instanceOwners: [] },
    label: "BlockView",
    request: (share) =>
      runtimeJsonRequest(RUNTIME_BLOCK_VIEW_FRAME_URL, {
        recipientUserIds: [share.owner],
        frame: input.frame,
      }),
  });
}

export async function fanoutBlockUpdatedToNonHomeContainers(
  env: Env,
  input: {
    spaceId: string;
    blockId: string;
    entityVersion: number;
    contentHash?: string;
    body?: string;
    tombstone?: "recalled" | "deleted";
    updatedAt: string;
  },
): Promise<{ fannedOutContainers: number; deliveredHumanAudiences: number }> {
  if (!isBlockPlacementsEnabled(env, input.spaceId)) {
    return { fannedOutContainers: 0, deliveredHumanAudiences: 0 };
  }
  const repo = createBlockPlacementRepository(env);
  const resolved = await repo.resolveNonHomeFanoutTargets({
    requestId: crypto.randomUUID(),
    spaceId: input.spaceId,
    blockId: input.blockId,
  });
  if (!resolved || resolved.targets.length === 0) {
    return { fannedOutContainers: 0, deliveredHumanAudiences: 0 };
  }

  let deliveredHumanAudiences = 0;
  await Promise.all(
    resolved.targets.map(async (target) => {
      if (target.recipientUserIds.length === 0) return;
      deliveredHumanAudiences += target.recipientUserIds.length;
      const frame: BlockUpdatedDiffFrame = {
        type: "block_updated",
        containerId: target.containerId,
        containerKind: target.containerKind,
        blockId: input.blockId,
        homeContainerId: resolved.homeContainerId,
        homeContainerKind: resolved.homeContainerKind,
        entityVersion: input.entityVersion,
        ...(input.contentHash ? { contentHash: input.contentHash } : {}),
        ...(input.body !== undefined && !input.tombstone ? { body: input.body } : {}),
        ...(input.tombstone ? { tombstone: input.tombstone } : {}),
        readOnlyView: true,
        updatedAt: input.updatedAt,
      };
      await deliverFrameToContainerViewers(env, {
        spaceId: input.spaceId,
        containerId: target.containerId,
        containerKind: target.containerKind,
        recipientUserIds: target.recipientUserIds,
        frame,
      });
    }),
  );

  return {
    fannedOutContainers: resolved.targets.length,
    deliveredHumanAudiences,
  };
}

/**
 * Emit a read-only `block_placement_changed` frame to authorized Human viewers
 * of `containerId` after a structural placement mutation (`place`, `move`,
 * `unplace`, `transfer-home`). Never wakes Agents or mutates `delivery_cursors`.
 */
export async function fanoutBlockPlacementChanged(
  env: Env,
  input: {
    spaceId: string;
    containerId: string;
    containerKind: ContainerKind;
    blockId: string;
    homeContainerId?: string;
    homeContainerKind?: ContainerKind;
    action: BlockPlacementChangedDiffFrame["action"];
    position?: string;
    parentBlockId?: string | null;
    role?: ContainerBlockRole;
    localSequence?: number;
    updatedAt: string;
  },
): Promise<{ deliveredHumanAudiences: number }> {
  if (!isBlockPlacementsEnabled(env, input.spaceId)) {
    return { deliveredHumanAudiences: 0 };
  }
  const repo = createBlockPlacementRepository(env);
  const recipientUserIds = await repo.resolveContainerFanoutAudience({
    requestId: crypto.randomUUID(),
    spaceId: input.spaceId,
    containerId: input.containerId,
    containerKind: input.containerKind,
    ...(input.homeContainerId ? { homeContainerId: input.homeContainerId } : {}),
    ...(input.homeContainerKind ? { homeContainerKind: input.homeContainerKind } : {}),
  });
  if (recipientUserIds.length === 0) {
    return { deliveredHumanAudiences: 0 };
  }
  const frame: BlockPlacementChangedDiffFrame = {
    type: "block_placement_changed",
    containerId: input.containerId,
    containerKind: input.containerKind,
    blockId: input.blockId,
    ...(input.homeContainerId ? { homeContainerId: input.homeContainerId } : {}),
    action: input.action,
    ...(input.position !== undefined ? { position: input.position } : {}),
    ...(input.parentBlockId !== undefined ? { parentBlockId: input.parentBlockId } : {}),
    ...(input.role !== undefined ? { role: input.role } : {}),
    ...(input.localSequence !== undefined ? { localSequence: input.localSequence } : {}),
    updatedAt: input.updatedAt,
  };
  await deliverFrameToContainerViewers(env, {
    spaceId: input.spaceId,
    containerId: input.containerId,
    containerKind: input.containerKind,
    recipientUserIds,
    frame,
  });
  return { deliveredHumanAudiences: recipientUserIds.length };
}

/**
 * Notify a home Page's live `RelayPageSession` when one of its blocks is edited
 * directly via Phase 4 `PATCH /blocks/:blockId`, updating only that block's
 * `Y.Doc` shard (gated by `isPageSessionBlockShardsEnabled`).
 * Returns `{ applied: true }` only when the live session actually applied the
 * shard update; callers must fall back to `/internal/reload` otherwise so live
 * Page sessions never drift behind PG regardless of shard flag state.
 */
export async function syncHomePageSessionBlockShard(
  env: Env,
  input: {
    spaceId: string;
    pageId: string;
    blockId: string;
    entityVersion: number;
    contentHash: string;
    body: string;
    authorLabel: string;
  },
): Promise<{ applied: boolean; reason?: string }> {
  if (!env.RELAY_PAGE_SESSION) return { applied: false, reason: "no_session_binding" };
  if (!isPageSessionBlockShardsEnabled(env, input.spaceId)) {
    return { applied: false, reason: "shards_disabled" };
  }
  const stub = pageSessionStub(env, input.spaceId, input.pageId);
  try {
    const response = await stub.fetch(
      new Request("https://page-session/internal/block-shard-sync", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(input),
      }),
    );
    if (!response.ok) return { applied: false, reason: `http_${response.status}` };
    const body = await response.json<{ applied?: boolean; reason?: string }>().catch(() => null);
    return { applied: body?.applied === true, ...(body?.reason ? { reason: body.reason } : {}) };
  } catch {
    return { applied: false, reason: "fetch_failed" };
  }
}

export async function fanoutEditedPageBlocks(
  env: Env,
  input: {
    spaceId: string;
    editedBlocks: ReadonlyArray<{
      blockId: string;
      entityVersion: number;
      contentHash: string;
      body: string;
    }>;
    updatedAt: string;
  },
): Promise<void> {
  if (!isBlockPlacementsEnabled(env, input.spaceId) || input.editedBlocks.length === 0) return;
  await Promise.all(
    input.editedBlocks.map((block) =>
      fanoutBlockUpdatedToNonHomeContainers(env, {
        spaceId: input.spaceId,
        blockId: block.blockId,
        entityVersion: block.entityVersion,
        contentHash: block.contentHash,
        body: block.body,
        updatedAt: input.updatedAt,
      }).catch((error: unknown) => {
        console.warn("Page block non-home fanout failed", {
          spaceId: input.spaceId,
          blockId: block.blockId,
          error: error instanceof Error ? error.message : String(error),
        });
      }),
    ),
  );
}
