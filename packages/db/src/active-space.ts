import type { DatabasePlacementContext } from "./context.js";
import { ControlError } from "./control-error.js";
import type { AuthorityDatabase, DatabaseTransaction } from "./contracts.js";
import { PostgresSpacePlacementDirectory, type SpacePlacement } from "./placement.js";
import { singleReadStatements } from "./single-read-statements.js";
import { retryTransactionBeforeCommit } from "./transaction-recovery.js";

/** Resolves the Space's active shard for both transactional work and independent reads. */
export async function activeSpaceContext(database: AuthorityDatabase,
  input: { requestId: string; operation: string; spaceId: string },
  ErrorType: new (code: string, status: number) => Error) {
  const { requestId, operation, spaceId } = input;
  const placement = await new PostgresSpacePlacementDirectory(database).find({ requestId, operation }, spaceId);
  return { requestId, operation, placement: activeSpaceFence(placement, ErrorType) };
}

/** A directory lookup may already include placement. The shard still checks this fence. */
export function activeSpaceFence(placement: SpacePlacement | null,
  ErrorType: new (code: string, status: number) => Error) {
  if (!placement) throw new ErrorType("space_not_found", 404);
  if (placement.state !== "active" || placement.targetShardId !== null) {
    // A Space that is moving shards is back in moments: say so, whichever
    // domain asked, so every client retries it like the other controls do.
    throw new ControlError("space_placement_unavailable", 503, "Space placement is unavailable", true);
  }
  return { spaceId: placement.spaceId, shardId: placement.shardId, placementEpoch: placement.placementEpoch };
}

/** Runs a database-only transaction on the Space's shard, which must not be moving. */
export async function inActiveSpace<T>(database: AuthorityDatabase,
  input: { requestId: string; operation: string; spaceId: string },
  ErrorType: new (code: string, status: number) => Error,
  callback: (tx: DatabaseTransaction) => Promise<T>): Promise<T> {
  return retryTransactionBeforeCommit(database, await activeSpaceContext(database, input, ErrorType), callback);
}

/** Lock-free reads retain READ COMMITTED's per-statement snapshots and placement fences. */
export async function readInActiveSpace<T>(database: AuthorityDatabase,
  input: { requestId: string; operation: string; spaceId: string; resolvedPlacement?: DatabasePlacementContext },
  ErrorType: new (code: string, status: number) => Error,
  callback: (tx: DatabaseTransaction) => Promise<T>): Promise<T> {
  const session = typeof database.openSession === "function" ? database.openSession() : undefined;
  try {
    let placement = input.resolvedPlacement;
    if (placement && (placement.spaceId !== input.spaceId || !placement.shardId.trim()
        || !Number.isSafeInteger(placement.placementEpoch) || placement.placementEpoch < 1)) {
      placement = undefined;
    }
    const target = session ?? database;
    const context = placement
      ? { requestId: input.requestId, operation: input.operation, placement }
      : await activeSpaceContext(target, input, ErrorType);
    return await callback(singleReadStatements(target, context));
  } finally {
    await session?.close();
  }
}
