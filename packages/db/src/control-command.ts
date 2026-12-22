import type { DatabaseRequestContext } from "./context.js";
import type { AuthorityDatabase, DatabaseQuery, DatabaseTransaction } from "./contracts.js";
import {
  COMMAND_REPLAY_TTL_MS,
  readScopedCommandReplay,
  storeScopedCommandReplay,
  storeSpaceCommandReplay,
} from "./command-replay.js";
import { writeOutbox } from "./outbox.js";
import { advanceSpaceControlHead } from "./space-control-head.js";
import { singleReadStatements } from "./single-read-statements.js";
import { retryTransactionBeforeCommit, writeWithCommitCheck } from "./transaction-recovery.js";

export interface ControlCommandOptions {
  context: DatabaseRequestContext;
  /** Retry transient connection / lock-timeout failures before COMMIT (default true). */
  retry?: boolean;
  /** Maximum attempts on PostgreSQL serialization failures (SQLSTATE 40001). */
  serializationRetries?: number;
  /** Optional replay deadline in Unix milliseconds. */
  replayBeforeMs?: number;
  /** Execute as single-read statements instead of wrapping in a multi-statement tx. */
  singleRead?: boolean;
  /** Optional domain error translator applied to thrown errors. */
  mapError?: (error: unknown) => unknown;
}

function isSerializationFailure(error: unknown): boolean {
  return Boolean(error && typeof error === "object" && (error as { code?: unknown }).code === "40001");
}

/**
 * Unified transaction, session, serialization-retry, and error-mapping envelope
 * for control-plane repositories.
 */
export async function runControlCommand<T>(
  database: AuthorityDatabase,
  options: ControlCommandOptions,
  callback: (tx: DatabaseTransaction) => Promise<T>,
): Promise<T> {
  const maxAttempts = Math.max(1, options.serializationRetries ?? 1);
  const execute = async (): Promise<T> => {
    if (options.singleRead) {
      return callback(singleReadStatements(database, options.context));
    }
    if (options.retry === false) {
      return database.transaction(options.context, callback);
    }
    return retryTransactionBeforeCommit(database, options.context, callback, options.replayBeforeMs);
  };
  for (let attempt = 1; ; attempt += 1) {
    try {
      return await execute();
    } catch (error) {
      if (attempt < maxAttempts && isSerializationFailure(error)) continue;
      if (options.mapError) {
        const mapped = options.mapError(error);
        if (mapped !== error) throw mapped;
      }
      throw error;
    }
  }
}

/** Runs a write with post-COMMIT uncertainty reconciliation and optional error mapping. */
export async function runControlCommitCheck<T>(
  database: AuthorityDatabase,
  context: Pick<DatabaseRequestContext, "requestId" | "operation" | "placement">,
  write: (tx: DatabaseTransaction, confirmWith: (query: DatabaseQuery) => void) => Promise<T>,
  options: { replayBeforeMs?: number; mapError?: (error: unknown) => unknown } = {},
): Promise<T> {
  try {
    return await writeWithCommitCheck(database, context, write, options.replayBeforeMs);
  } catch (error) {
    if (options.mapError) {
      const mapped = options.mapError(error);
      if (mapped !== error) throw mapped;
    }
    throw error;
  }
}

export interface ScopedReplayCommandOptions extends ControlCommandOptions {
  readName: string;
  writeName: string;
  scopeKind: string;
  scopeId: string;
  commandId: string;
  commandKind: string;
  requestDigest: string;
  alternateRequestDigest?: string;
  onReuseConflict: () => Error;
  ttlMs?: number;
  at?: string;
  markReused?: (replay: Record<string, unknown>) => Record<string, unknown>;
}

/**
 * Executes an idempotent command backed by `control.scoped_control_command_replays`:
 * checks for a stored replay first, runs `execute`, and persists the replay atomically.
 */
export async function runScopedReplayCommand<T extends Record<string, unknown>>(
  database: AuthorityDatabase,
  options: ScopedReplayCommandOptions,
  execute: (tx: DatabaseTransaction) => Promise<{ result: T; at?: string; skipStore?: boolean }>,
): Promise<T> {
  return runControlCommand(database, options, async (tx) => {
    const existing = await readScopedCommandReplay(
      tx,
      options.readName,
      {
        scopeKind: options.scopeKind,
        scopeId: options.scopeId,
        commandId: options.commandId,
        commandKind: options.commandKind,
        requestDigest: options.requestDigest,
      },
      options.onReuseConflict,
      options.alternateRequestDigest !== undefined
        ? { alternateRequestDigest: options.alternateRequestDigest }
        : undefined,
    );
    if (existing) {
      return (options.markReused ? options.markReused(existing) : existing) as T;
    }
    const outcome = await execute(tx);
    if (!outcome.skipStore) {
      await storeScopedCommandReplay(tx, options.writeName, {
        scopeKind: options.scopeKind,
        scopeId: options.scopeId,
        commandId: options.commandId,
        commandKind: options.commandKind,
        requestDigest: options.requestDigest,
        result: outcome.result,
        at: outcome.at ?? options.at ?? new Date().toISOString(),
        ttlMs: options.ttlMs ?? COMMAND_REPLAY_TTL_MS,
      });
    }
    return outcome.result;
  });
}

/**
 * Advances a Space's control head, appends its outbox event, and stores the
 * idempotent replay atomically inside `tx`.
 */
export async function commitSpaceOutboxReplay(
  tx: DatabaseTransaction,
  input: {
    headName?: string;
    commitSequence?: number;
    outboxName: string;
    outboxTopic?: string;
    outboxIdPrefix?: string;
    replayWriteName: string;
    spaceId: string;
    aggregateKind: string;
    aggregateId: string;
    commandId: string;
    commandKind: string;
    requestDigest: string;
    result: Record<string, unknown>;
    payload?: unknown;
    at: string;
    ttlMs?: number;
    onHeadMissing?: () => Error;
  },
): Promise<number> {
  const sequence = input.commitSequence ?? await advanceSpaceControlHead(tx, {
    name: input.headName!,
    spaceId: input.spaceId,
    at: input.at,
  });
  if (sequence === undefined) {
    throw input.onHeadMissing?.() ?? new Error("Space control head is unavailable");
  }
  const topic = input.outboxTopic ?? "space-control";
  const prefix = input.outboxIdPrefix ?? topic;
  await writeOutbox(tx, {
    name: input.outboxName,
    outboxId: `${prefix}:${input.spaceId}:${sequence}`,
    spaceId: input.spaceId,
    topic,
    aggregateKind: input.aggregateKind,
    aggregateId: input.aggregateId,
    aggregateSequence: sequence,
    payload: input.payload ?? input.result,
    at: input.at,
  });
  await storeSpaceCommandReplay(tx, input.replayWriteName, {
    spaceId: input.spaceId,
    commandId: input.commandId,
    commandKind: input.commandKind,
    requestDigest: input.requestDigest,
    result: input.result,
    commitSequence: sequence,
    at: input.at,
    ttlMs: input.ttlMs ?? COMMAND_REPLAY_TTL_MS,
  });
  return sequence;
}

/**
 * Shared SQL CTE fragment that advances `data.channel_content_counters` and
 * updates `data.channel_documents` atomically in a single statement.
 */
export function advanceChannelContentRevisionCte(
  spaceParam: string,
  channelParam: string,
  atParam: string,
  delta = "1",
): string {
  return `rev AS (
    INSERT INTO data.channel_content_counters (space_id, channel_id, content_revision, updated_at)
    VALUES (${spaceParam}, ${channelParam}, ${delta}, ${atParam})
    ON CONFLICT (space_id, channel_id) DO UPDATE SET
      content_revision = data.channel_content_counters.content_revision + EXCLUDED.content_revision,
      updated_at = EXCLUDED.updated_at
    RETURNING content_revision
  ), doc_head AS (
    INSERT INTO data.channel_documents (space_id, channel_id, content_revision, updated_at)
    SELECT ${spaceParam}, ${channelParam}, content_revision, ${atParam} FROM rev
    ON CONFLICT (space_id, channel_id) DO UPDATE SET
      content_revision = GREATEST(data.channel_documents.content_revision, EXCLUDED.content_revision),
      updated_at = GREATEST(data.channel_documents.updated_at, EXCLUDED.updated_at)
    RETURNING content_revision
  )`;
}
