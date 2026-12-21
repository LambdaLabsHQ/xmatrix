import {
  evaluationTurnDurationMs,
  foldBlockEvaluationTraceTurns,
  type BlockEvaluationTraceRecord,
  type BlockEvaluationTraceStatus,
  type BlockEvaluationTraceTurn,
  type WorkActivityStep,
} from "@xmatrix/protocol";
import type { QueryResultRow } from "pg";
import {
  channelCapabilityCte,
  requireAuthorizedChannel,
  requireChannelCapability,
  type ChannelPrincipal,
} from "./channel-capability-policy.js";
import type { AuthorityDatabase, DatabaseQuery, DatabaseTransaction } from "./contracts.js";
import { DatabaseCommitUnknownError } from "./errors.js";
import { MessageAuthorityError } from "./message-authority-error.js";
import type { PostgresMessagePlacement } from "./message-control.js";
import { writeWithCommitCheck } from "./transaction-recovery.js";

const MAX_STORED_TURNS_PER_EVALUATION = 64;
const MAX_LIST_TRACES = 500;
const DEFAULT_LIST_TRACES = 200;

interface StoredBlockEvaluationTraceRow extends QueryResultRow {
  space_id: string;
  channel_id: string;
  evaluation_id: string;
  subject_block_id: string | null;
  actor_instance_id: string;
  actor_name: string;
  status: string;
  turns_json: unknown;
  total_duration_ms: string | number;
  action_count: number;
  added_lines: number;
  removed_lines: number;
  created_at: Date | string;
  updated_at: Date | string;
}

export interface UpsertBlockEvaluationTraceInput {
  readonly requestId: string;
  readonly spaceId: string;
  readonly channelId: string;
  readonly evaluationId: string;
  readonly subjectBlockId?: string | null;
  readonly actorInstanceId: string;
  readonly actorName: string;
  readonly principal: ChannelPrincipal;
  readonly placement?: PostgresMessagePlacement;
  readonly turn: {
    readonly turnId: string;
    readonly startedAt: string;
    readonly endedAt: string;
    readonly steps: readonly WorkActivityStep[];
    readonly inProgress?: true;
  };
  readonly now?: string;
}

export interface UpsertBlockEvaluationTraceResult {
  readonly trace: BlockEvaluationTraceRecord;
  readonly settledStale: BlockEvaluationTraceRecord[];
}

export interface SettleRunningBlockEvaluationTracesInput {
  readonly requestId: string;
  readonly spaceId: string;
  readonly channelId: string;
  readonly actorInstanceId: string;
  readonly principal: ChannelPrincipal;
  readonly placement?: PostgresMessagePlacement;
  readonly excludeEvaluationId?: string;
}

export interface ListBlockEvaluationTracesInput {
  readonly requestId: string;
  readonly spaceId: string;
  readonly channelId: string;
  readonly principal: ChannelPrincipal;
  readonly placement?: PostgresMessagePlacement;
  readonly limit?: number;
}

const capabilityError = (failure: { code: "channel_not_found"; status: 404; message: string }) =>
  new MessageAuthorityError(failure.code, failure.status, failure.message);

function toUtcIso(value: Date | string): string {
  return (typeof value === "string" ? new Date(value) : value).toISOString();
}

function parseStoredTurns(raw: unknown): BlockEvaluationTraceTurn[] {
  if (!Array.isArray(raw)) return [];
  const turns: BlockEvaluationTraceTurn[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object" || Array.isArray(item)) continue;
    const t = item as Record<string, unknown>;
    if (
      typeof t.turnId !== "string" || !t.turnId
      || typeof t.startedAt !== "string" || !t.startedAt
      || typeof t.endedAt !== "string" || !t.endedAt
      || !Array.isArray(t.steps)
    ) {
      continue;
    }
    const durationMs = typeof t.durationMs === "number" && Number.isFinite(t.durationMs) && t.durationMs >= 0
      ? Math.trunc(t.durationMs)
      : evaluationTurnDurationMs(t.startedAt, t.endedAt);
    turns.push({
      turnId: t.turnId,
      startedAt: t.startedAt,
      endedAt: t.endedAt,
      durationMs,
      steps: t.steps as WorkActivityStep[],
      ...(t.inProgress === true ? { inProgress: true as const } : {}),
    });
  }
  return turns;
}

function rowToRecord(row: StoredBlockEvaluationTraceRow): BlockEvaluationTraceRecord {
  const status: BlockEvaluationTraceStatus = row.status === "running" ? "running" : "settled";
  return {
    spaceId: row.space_id,
    channelId: row.channel_id,
    evaluationId: row.evaluation_id,
    subjectBlockId: row.subject_block_id ?? null,
    actorInstanceId: row.actor_instance_id,
    actorName: row.actor_name,
    status,
    turns: parseStoredTurns(row.turns_json),
    totalDurationMs: Number(row.total_duration_ms) || 0,
    actionCount: Number(row.action_count) || 0,
    addedLines: Number(row.added_lines) || 0,
    removedLines: Number(row.removed_lines) || 0,
    createdAt: toUtcIso(row.created_at),
    updatedAt: toUtcIso(row.updated_at),
  };
}

/**
 * Pure Monoid turn merge: idempotently updates `turnId` in place (refusing to
 * regress a settled turn or shrink an in-progress checkpoint's step list), or
 * appends a new turn capped to `MAX_STORED_TURNS_PER_EVALUATION`.
 */
export function mergeEvaluationTraceTurns(
  existingTurns: readonly BlockEvaluationTraceTurn[],
  incoming: BlockEvaluationTraceTurn,
): BlockEvaluationTraceTurn[] {
  const next = [...existingTurns];
  const idx = next.findIndex((t) => t.turnId === incoming.turnId);
  if (idx >= 0) {
    const prev = next[idx]!;
    if (!prev.inProgress && incoming.inProgress) {
      return next;
    }
    if (prev.inProgress && incoming.inProgress && incoming.steps.length < prev.steps.length) {
      return next;
    }
    next[idx] = incoming;
  } else {
    next.push(incoming);
  }
  if (next.length > MAX_STORED_TURNS_PER_EVALUATION) {
    return next.slice(next.length - MAX_STORED_TURNS_PER_EVALUATION);
  }
  return next;
}

/**
 * Pure turn settlement: strips `inProgress` from every turn so an abandoned or
 * superseded evaluation trace cannot remain `status = 'running'` indefinitely.
 */
export function settleEvaluationTraceTurns(
  turns: readonly BlockEvaluationTraceTurn[],
): BlockEvaluationTraceTurn[] {
  return turns.map((turn) => {
    if (turn.inProgress !== true) return turn;
    const { inProgress: _inProgress, ...settled } = turn;
    return settled;
  });
}

// A single row version proves the atomic write, including any stale traces
// settled with it. A different writer can reuse the key but not our version.
function traceReceipt(row: StoredBlockEvaluationTraceRow): DatabaseQuery {
  return { name: "block_evaluation_trace_confirm_v1", text: `SELECT TRUE AS confirmed
    FROM data.block_evaluation_traces
    WHERE space_id=$1 AND channel_id=$2 AND evaluation_id=$3 AND xmin::text=$4`,
  values: [row.space_id, row.channel_id, row.evaluation_id, row.written_version], maxRows: 1 };
}

async function settleRunningTracesInTx(
  transaction: DatabaseTransaction,
  input: {
    readonly spaceId: string;
    readonly channelId: string;
    readonly actorInstanceId: string;
    readonly excludeEvaluationId?: string;
  },
  confirmWith?: (query: DatabaseQuery) => void,
): Promise<BlockEvaluationTraceRecord[]> {
  const openRows = await transaction.query<StoredBlockEvaluationTraceRow>({
    name: input.excludeEvaluationId
      ? "block_evaluation_trace_select_other_running_v1"
      : "block_evaluation_trace_select_running_v1",
    text: input.excludeEvaluationId
      ? `SELECT space_id, channel_id, evaluation_id, subject_block_id,
                actor_instance_id, actor_name, status, turns_json,
                total_duration_ms, action_count, added_lines, removed_lines,
                created_at, updated_at
           FROM data.block_evaluation_traces
          WHERE space_id = $1 AND channel_id = $2
            AND actor_instance_id = $3 AND status = 'running'
            AND evaluation_id <> $4
          ORDER BY evaluation_id ASC
          FOR UPDATE`
      : `SELECT space_id, channel_id, evaluation_id, subject_block_id,
                actor_instance_id, actor_name, status, turns_json,
                total_duration_ms, action_count, added_lines, removed_lines,
                created_at, updated_at
           FROM data.block_evaluation_traces
          WHERE space_id = $1 AND channel_id = $2
            AND actor_instance_id = $3 AND status = 'running'
          ORDER BY evaluation_id ASC
          FOR UPDATE`,
    values: input.excludeEvaluationId
      ? [input.spaceId, input.channelId, input.actorInstanceId, input.excludeEvaluationId]
      : [input.spaceId, input.channelId, input.actorInstanceId],
    maxRows: MAX_LIST_TRACES,
  });
  const settled: BlockEvaluationTraceRecord[] = [];
  for (const row of openRows) {
    const settledTurns = settleEvaluationTraceTurns(parseStoredTurns(row.turns_json));
    const metrics = foldBlockEvaluationTraceTurns(settledTurns);
    const updated = await transaction.query<StoredBlockEvaluationTraceRow>({
      name: "block_evaluation_trace_settle_stale_v1",
      text: `UPDATE data.block_evaluation_traces
                SET status = 'settled',
                    turns_json = $4::jsonb,
                    total_duration_ms = $5,
                    action_count = $6,
                    added_lines = $7,
                    removed_lines = $8
              WHERE space_id = $1 AND channel_id = $2 AND evaluation_id = $3
          RETURNING xmin::text AS written_version, space_id, channel_id, evaluation_id, subject_block_id,
                    actor_instance_id, actor_name, status, turns_json,
                    total_duration_ms, action_count, added_lines, removed_lines,
                    created_at, updated_at`,
      values: [
        row.space_id,
        row.channel_id,
        row.evaluation_id,
        JSON.stringify(settledTurns),
        metrics.durationMs,
        metrics.actionCount,
        metrics.addedLines,
        metrics.removedLines,
      ],
      maxRows: 1,
    });
    if (updated[0]) {
      confirmWith?.(traceReceipt(updated[0]));
      settled.push(rowToRecord(updated[0]));
    }
  }
  return settled;
}

export async function upsertBlockEvaluationTraceInTx(
  transaction: DatabaseTransaction,
  input: UpsertBlockEvaluationTraceInput,
  confirmWith?: (query: DatabaseQuery) => void,
): Promise<UpsertBlockEvaluationTraceResult> {
  await requireChannelCapability(transaction, {
    spaceId: input.spaceId,
    channelId: input.channelId,
    principal: input.principal,
    capability: "message_active_command",
    error: capabilityError,
  });

  // One Agent Instance executes at most one active evaluation at a time in its
  // Channel: settle any earlier orphaned `running` traces before recording this one.
  const settledStale = await settleRunningTracesInTx(transaction, {
    spaceId: input.spaceId,
    channelId: input.channelId,
    actorInstanceId: input.actorInstanceId,
    excludeEvaluationId: input.evaluationId,
  });

  const now = input.now ?? new Date().toISOString();
  const incomingTurn: BlockEvaluationTraceTurn = {
    turnId: input.turn.turnId,
    startedAt: input.turn.startedAt,
    endedAt: input.turn.endedAt,
    durationMs: evaluationTurnDurationMs(input.turn.startedAt, input.turn.endedAt),
    steps: [...input.turn.steps],
    ...(input.turn.inProgress === true ? { inProgress: true as const } : {}),
  };

  const existing = await transaction.query<StoredBlockEvaluationTraceRow>({
    name: "block_evaluation_trace_select_for_update_v1",
    text: `SELECT space_id, channel_id, evaluation_id, subject_block_id,
                  actor_instance_id, actor_name, status, turns_json,
                  total_duration_ms, action_count, added_lines, removed_lines,
                  created_at, updated_at
             FROM data.block_evaluation_traces
            WHERE space_id = $1 AND channel_id = $2 AND evaluation_id = $3
            FOR UPDATE`,
    values: [input.spaceId, input.channelId, input.evaluationId],
    maxRows: 1,
  });

  const prevRow = existing[0];
  const prevTurns = prevRow ? parseStoredTurns(prevRow.turns_json) : [];
  const mergedTurns = mergeEvaluationTraceTurns(prevTurns, incomingTurn);
  const metrics = foldBlockEvaluationTraceTurns(mergedTurns);
  const status: BlockEvaluationTraceStatus = mergedTurns.some((t) => t.inProgress === true)
    ? "running"
    : "settled";
  const subjectBlockId =
    (typeof input.subjectBlockId === "string" && input.subjectBlockId.trim().length > 0
      ? input.subjectBlockId.trim()
      : null)
    ?? prevRow?.subject_block_id
    ?? null;
  const createdAt = prevRow ? toUtcIso(prevRow.created_at) : now;
  const updatedAt = Date.parse(now) >= Date.parse(createdAt) ? now : createdAt;

  const rows = await transaction.query<StoredBlockEvaluationTraceRow>({
    name: "block_evaluation_trace_upsert_v1",
    text: `INSERT INTO data.block_evaluation_traces (
             space_id, channel_id, evaluation_id, subject_block_id,
             actor_instance_id, actor_name, status, turns_json,
             total_duration_ms, action_count, added_lines, removed_lines,
             created_at, updated_at
           )
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb, $9, $10, $11, $12, $13, $14)
           ON CONFLICT (space_id, channel_id, evaluation_id) DO UPDATE SET
             subject_block_id = EXCLUDED.subject_block_id,
             actor_name = EXCLUDED.actor_name,
             status = EXCLUDED.status,
             turns_json = EXCLUDED.turns_json,
             total_duration_ms = EXCLUDED.total_duration_ms,
             action_count = EXCLUDED.action_count,
             added_lines = EXCLUDED.added_lines,
             removed_lines = EXCLUDED.removed_lines,
             updated_at = GREATEST(data.block_evaluation_traces.created_at, EXCLUDED.updated_at)
           RETURNING xmin::text AS written_version, space_id, channel_id, evaluation_id, subject_block_id,
                     actor_instance_id, actor_name, status, turns_json,
                     total_duration_ms, action_count, added_lines, removed_lines,
                     created_at, updated_at`,
    values: [
      input.spaceId,
      input.channelId,
      input.evaluationId,
      subjectBlockId,
      input.actorInstanceId,
      input.actorName,
      status,
      JSON.stringify(mergedTurns),
      metrics.durationMs,
      metrics.actionCount,
      metrics.addedLines,
      metrics.removedLines,
      createdAt,
      updatedAt,
    ],
    maxRows: 1,
  });

  confirmWith?.(traceReceipt(rows[0]!));
  return {
    trace: rowToRecord(rows[0]!),
    settledStale,
  };
}

function traceInputCapabilityCte(capability: "message_active_command_preflight" | "message_content_read"): string {
  return `WITH trace_input AS (
      SELECT $1::text AS space_id, $2::text AS channel_id,
        $3::text AS principal_kind, $4::text AS principal_id
    ), ${channelCapabilityCte({ capability, inputCte: "trace_input" })}`;
}

export class PostgresBlockEvaluationTraceRepository {
  constructor(private readonly database: AuthorityDatabase) {}

  private singleRead<T>(
    input: { readonly requestId: string; readonly placement?: PostgresMessagePlacement },
    operation: string,
    work: (tx: DatabaseTransaction) => Promise<T>,
  ): Promise<T> {
    return this.database.transaction(
      {
        requestId: input.requestId,
        operation,
        statement: "single_read",
        ...(input.placement ? { placement: input.placement } : {}),
      },
      work,
    );
  }

  upsert(input: UpsertBlockEvaluationTraceInput): Promise<UpsertBlockEvaluationTraceResult> {
    // XMATRIX-HUB-G0: database-only Monoid upsert with no external side effects;
    // a 55P03 lock timeout or pre-COMMIT loss aborts cleanly and replays once on a fresh session.
    return writeWithCommitCheck(
      this.database,
      {
        requestId: input.requestId,
        operation: "block_evaluation_trace.upsert",
        ...(input.placement ? { placement: input.placement } : {}),
      },
      (tx, confirmWith) => upsertBlockEvaluationTraceInTx(tx, input, confirmWith),
    );
  }

  async settleRunningForInstance(input: SettleRunningBlockEvaluationTracesInput): Promise<BlockEvaluationTraceRecord[]> {
    // XMATRIX-HUB-HK: avoid opening a write transaction or taking a Channel
    // SHARE lock when the Instance has no `running` evaluation traces. The
    // pre-check runs as one lock-free placed `single_read` with automatic
    // disconnect replay; if a trace settles concurrently before the write tx
    // locks it (zero rows updated), a lost COMMIT response is a proved no-op.
    const hasRunning = await this.singleRead(
      input,
      "block_evaluation_trace.settle_running.preflight",
      async (tx) => {
        const rows = await tx.query<QueryResultRow & { traces_authorized: boolean; has_running: boolean }>({
          name: input.excludeEvaluationId
            ? "block_evaluation_trace_has_other_running_v1"
            : "block_evaluation_trace_has_running_v1",
          text: `${traceInputCapabilityCte("message_active_command_preflight")}
            SELECT
              EXISTS (SELECT 1 FROM authorized_channel) AS traces_authorized,
              EXISTS (
                SELECT 1 FROM data.block_evaluation_traces
                WHERE EXISTS (SELECT 1 FROM authorized_channel)
                  AND space_id = $1 AND channel_id = $2
                  AND actor_instance_id = $5 AND status = 'running'
                  ${input.excludeEvaluationId ? "AND evaluation_id <> $6" : ""}
              ) AS has_running`,
          values: input.excludeEvaluationId
            ? [input.spaceId, input.channelId, input.principal.kind, input.principal.id,
              input.actorInstanceId, input.excludeEvaluationId]
            : [input.spaceId, input.channelId, input.principal.kind, input.principal.id,
              input.actorInstanceId],
          maxRows: 1,
        });
        requireAuthorizedChannel(rows[0]?.traces_authorized, capabilityError);
        return rows[0]?.has_running === true;
      },
    );
    if (!hasRunning) return [];

    // XMATRIX-HUB-G0: database-only settle with no external side effects; replay once on 55P03/pre-COMMIT loss.
    let wroteNothing = false;
    try {
      return await writeWithCommitCheck(
        this.database,
        {
          requestId: input.requestId,
          operation: "block_evaluation_trace.settle_running",
          ...(input.placement ? { placement: input.placement } : {}),
        },
        async (tx, confirmWith) => {
          wroteNothing = false;
          await requireChannelCapability(tx, {
            spaceId: input.spaceId,
            channelId: input.channelId,
            principal: input.principal,
            capability: "message_active_command",
            error: capabilityError,
          });
          const settled = await settleRunningTracesInTx(tx, {
            spaceId: input.spaceId,
            channelId: input.channelId,
            actorInstanceId: input.actorInstanceId,
            excludeEvaluationId: input.excludeEvaluationId,
          }, confirmWith);
          if (settled.length === 0) wroteNothing = true;
          return settled;
        },
      );
    } catch (error) {
      if (error instanceof DatabaseCommitUnknownError && wroteNothing) return [];
      throw error;
    }
  }

  list(input: ListBlockEvaluationTracesInput): Promise<BlockEvaluationTraceRecord[]> {
    const boundedLimit = Math.max(
      1,
      Math.min(MAX_LIST_TRACES, Math.trunc(input.limit ?? DEFAULT_LIST_TRACES)),
    );
    return this.singleRead(
      input,
      "block_evaluation_trace.list",
      async (tx) => {
        const rows = await tx.query<QueryResultRow & Partial<StoredBlockEvaluationTraceRow> & {
          traces_authorized: boolean;
        }>({
          name: "block_evaluation_trace_list_channel_v2",
          text: `${traceInputCapabilityCte("message_content_read")},
            trace_meta AS MATERIALIZED (
              SELECT COALESCE(granted.authorized, FALSE) AS traces_authorized
              FROM (SELECT 1) one LEFT JOIN authorized_channel granted ON TRUE
            ),
            trace_rows AS MATERIALIZED (
              SELECT space_id, channel_id, evaluation_id, subject_block_id,
                     actor_instance_id, actor_name, status, turns_json,
                     total_duration_ms, action_count, added_lines, removed_lines,
                     created_at, updated_at
                FROM data.block_evaluation_traces
               WHERE EXISTS (SELECT 1 FROM authorized_channel)
                 AND space_id = $1 AND channel_id = $2
               ORDER BY updated_at DESC, evaluation_id ASC
               LIMIT $5
            )
            SELECT meta.traces_authorized, r.*
              FROM trace_meta meta
              LEFT JOIN trace_rows r ON meta.traces_authorized
             ORDER BY r.updated_at DESC, r.evaluation_id ASC`,
          values: [input.spaceId, input.channelId, input.principal.kind, input.principal.id, boundedLimit],
          maxRows: boundedLimit + 1,
        });
        requireAuthorizedChannel(rows[0]?.traces_authorized, capabilityError);
        return rows
          .filter((row): row is StoredBlockEvaluationTraceRow & { traces_authorized: boolean } =>
            typeof row.evaluation_id === "string" && row.evaluation_id.length > 0)
          .map(rowToRecord);
      },
    );
  }
}
