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
import type { AuthorityDatabase, DatabaseTransaction } from "./contracts.js";
import { MessageAuthorityError } from "./message-authority-error.js";
import type { PostgresMessagePlacement } from "./message-control.js";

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

export async function upsertBlockEvaluationTraceInTx(
  transaction: DatabaseTransaction,
  input: UpsertBlockEvaluationTraceInput,
): Promise<BlockEvaluationTraceRecord> {
  await requireChannelCapability(transaction, {
    spaceId: input.spaceId,
    channelId: input.channelId,
    principal: input.principal,
    capability: "message_active_command",
    error: capabilityError,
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
           RETURNING space_id, channel_id, evaluation_id, subject_block_id,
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

  return rowToRecord(rows[0]!);
}

export class PostgresBlockEvaluationTraceRepository {
  constructor(private readonly database: AuthorityDatabase) {}

  upsert(input: UpsertBlockEvaluationTraceInput): Promise<BlockEvaluationTraceRecord> {
    return this.database.transaction(
      {
        requestId: input.requestId,
        operation: "block_evaluation_trace.upsert",
        ...(input.placement ? { placement: input.placement } : {}),
      },
      (tx) => upsertBlockEvaluationTraceInTx(tx, input),
    );
  }

  list(input: ListBlockEvaluationTracesInput): Promise<BlockEvaluationTraceRecord[]> {
    const boundedLimit = Math.max(
      1,
      Math.min(MAX_LIST_TRACES, Math.trunc(input.limit ?? DEFAULT_LIST_TRACES)),
    );
    return this.database.transaction(
      {
        requestId: input.requestId,
        operation: "block_evaluation_trace.list",
        statement: "single_read",
        ...(input.placement ? { placement: input.placement } : {}),
      },
      async (tx) => {
        const rows = await tx.query<QueryResultRow & Partial<StoredBlockEvaluationTraceRow> & {
          traces_authorized: boolean;
        }>({
          name: "block_evaluation_trace_list_channel_v2",
          text: `WITH trace_input AS (
              SELECT $1::text AS space_id, $2::text AS channel_id,
                $3::text AS principal_kind, $4::text AS principal_id
            ), ${channelCapabilityCte({ capability: "message_content_read", inputCte: "trace_input" })},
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
