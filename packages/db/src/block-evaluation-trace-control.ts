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
import { runControlCommand, runControlCommitCheck } from "./control-command.js";
import { DatabaseCommitUnknownError } from "./errors.js";
import { MessageAuthorityError } from "./message-authority-error.js";
import type { PostgresMessagePlacement } from "./message-control.js";
import { compact, optTrimmed } from "./row-codec.js";
import { storedIso } from "./stored-values.js";

const MAX_STORED_TURNS_PER_EVALUATION = 64;
const MAX_LIST_TRACES = 500;
export const DEFAULT_LIST_TRACES = 200;

export const BLOCK_EVALUATION_TRACE_COLUMNS = `space_id, channel_id, evaluation_id, subject_block_id,
  actor_instance_id, actor_name, status, turns_json,
  total_duration_ms, action_count, added_lines, removed_lines,
  created_at, updated_at`;

const TRACE_COLUMNS = BLOCK_EVALUATION_TRACE_COLUMNS;

const TRACE_INPUT_CTE = `trace_input AS (
  SELECT $1::text AS space_id, $2::text AS channel_id,
    $3::text AS principal_kind, $4::text AS principal_id
)`;

interface TraceChannelScope {
  readonly requestId: string;
  readonly spaceId: string;
  readonly channelId: string;
  readonly principal: ChannelPrincipal;
  readonly placement?: PostgresMessagePlacement;
}

export interface UpsertBlockEvaluationTraceInput extends TraceChannelScope {
  readonly evaluationId: string;
  readonly subjectBlockId?: string | null;
  readonly actorInstanceId: string;
  readonly actorName: string;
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

export interface SettleRunningBlockEvaluationTracesInput extends TraceChannelScope {
  readonly actorInstanceId: string;
  readonly excludeEvaluationId?: string;
}

export interface ListBlockEvaluationTracesInput extends TraceChannelScope {
  readonly limit?: number;
}

const capabilityError = (failure: { code: "channel_not_found"; status: 404; message: string }) =>
  new MessageAuthorityError(failure.code, failure.status, failure.message);

const traceContext = (
  input: Pick<TraceChannelScope, "requestId" | "placement">,
  operation: string,
) => compact({ requestId: input.requestId, operation, placement: input.placement });

function requireActiveTraceChannel(
  tx: DatabaseTransaction,
  input: Pick<TraceChannelScope, "spaceId" | "channelId" | "principal">,
) {
  return requireChannelCapability(tx, {
    spaceId: input.spaceId,
    channelId: input.channelId,
    principal: input.principal,
    capability: "message_active_command",
    error: capabilityError,
  });
}

function buildTraceTurn(input: {
  turnId: string;
  startedAt: string;
  endedAt: string;
  durationMs: number;
  steps: WorkActivityStep[];
  inProgress?: unknown;
}): BlockEvaluationTraceTurn {
  return compact({
    turnId: input.turnId,
    startedAt: input.startedAt,
    endedAt: input.endedAt,
    durationMs: input.durationMs,
    steps: input.steps,
    inProgress: input.inProgress === true ? (true as const) : undefined,
  });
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
    turns.push(buildTraceTurn({
      turnId: t.turnId,
      startedAt: t.startedAt,
      endedAt: t.endedAt,
      durationMs,
      steps: t.steps as WorkActivityStep[],
      inProgress: t.inProgress,
    }));
  }
  return turns;
}

function traceMetricValues(turns: readonly BlockEvaluationTraceTurn[]): unknown[] {
  const metrics = foldBlockEvaluationTraceTurns(turns);
  return [
    JSON.stringify(turns),
    metrics.durationMs,
    metrics.actionCount,
    metrics.addedLines,
    metrics.removedLines,
  ];
}

export function blockEvaluationTraceFromRow(row: QueryResultRow): BlockEvaluationTraceRecord {
  return {
    spaceId: String(row.space_id),
    channelId: String(row.channel_id),
    evaluationId: String(row.evaluation_id),
    subjectBlockId: (row.subject_block_id as string | null) ?? null,
    actorInstanceId: String(row.actor_instance_id),
    actorName: String(row.actor_name),
    status: row.status === "running" ? "running" : "settled",
    turns: parseStoredTurns(row.turns_json),
    totalDurationMs: Number(row.total_duration_ms) || 0,
    actionCount: Number(row.action_count) || 0,
    addedLines: Number(row.added_lines) || 0,
    removedLines: Number(row.removed_lines) || 0,
    createdAt: storedIso(row.created_at),
    updatedAt: storedIso(row.updated_at),
  };
}

const rowToRecord = blockEvaluationTraceFromRow;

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
    if (!prev.inProgress && incoming.inProgress) return next;
    if (prev.inProgress && incoming.inProgress && incoming.steps.length < prev.steps.length) return next;
    next[idx] = incoming;
  } else {
    next.push(incoming);
  }
  return next.length > MAX_STORED_TURNS_PER_EVALUATION
    ? next.slice(next.length - MAX_STORED_TURNS_PER_EVALUATION)
    : next;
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

// A single row version proves the atomic write, including any stale traces settled with it.
function traceReceipt(row: QueryResultRow): DatabaseQuery {
  return {
    name: "block_evaluation_trace_confirm_v1",
    text: `SELECT TRUE AS confirmed
      FROM data.block_evaluation_traces
      WHERE space_id=$1 AND channel_id=$2 AND evaluation_id=$3 AND xmin::text=$4`,
    values: [row.space_id, row.channel_id, row.evaluation_id, row.written_version],
    maxRows: 1,
  };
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
  const exclude = input.excludeEvaluationId;
  const openRows = await transaction.query<QueryResultRow>({
    name: exclude
      ? "block_evaluation_trace_select_other_running_v1"
      : "block_evaluation_trace_select_running_v1",
    text: `SELECT ${TRACE_COLUMNS}
      FROM data.block_evaluation_traces
      WHERE space_id = $1 AND channel_id = $2
        AND actor_instance_id = $3 AND status = 'running'
        ${exclude ? "AND evaluation_id <> $4" : ""}
      ORDER BY evaluation_id ASC
      FOR UPDATE`,
    values: exclude
      ? [input.spaceId, input.channelId, input.actorInstanceId, exclude]
      : [input.spaceId, input.channelId, input.actorInstanceId],
    maxRows: MAX_LIST_TRACES,
  });
  const settled: BlockEvaluationTraceRecord[] = [];
  for (const row of openRows) {
    const settledTurns = settleEvaluationTraceTurns(parseStoredTurns(row.turns_json));
    const [updated] = await transaction.query<QueryResultRow>({
      name: "block_evaluation_trace_settle_stale_v1",
      text: `UPDATE data.block_evaluation_traces
        SET status = 'settled', turns_json = $4::jsonb, total_duration_ms = $5,
            action_count = $6, added_lines = $7, removed_lines = $8
        WHERE space_id = $1 AND channel_id = $2 AND evaluation_id = $3
        RETURNING xmin::text AS written_version, ${TRACE_COLUMNS}`,
      values: [row.space_id, row.channel_id, row.evaluation_id, ...traceMetricValues(settledTurns)],
      maxRows: 1,
    });
    if (updated) {
      confirmWith?.(traceReceipt(updated));
      settled.push(rowToRecord(updated));
    }
  }
  return settled;
}

export async function upsertBlockEvaluationTraceInTx(
  transaction: DatabaseTransaction,
  input: UpsertBlockEvaluationTraceInput,
  confirmWith?: (query: DatabaseQuery) => void,
): Promise<UpsertBlockEvaluationTraceResult> {
  await requireActiveTraceChannel(transaction, input);

  // One Agent Instance executes at most one active evaluation at a time per Channel.
  const settledStale = await settleRunningTracesInTx(transaction, {
    spaceId: input.spaceId,
    channelId: input.channelId,
    actorInstanceId: input.actorInstanceId,
    excludeEvaluationId: input.evaluationId,
  });

  const now = input.now ?? new Date().toISOString();
  const incomingTurn = buildTraceTurn({
    turnId: input.turn.turnId,
    startedAt: input.turn.startedAt,
    endedAt: input.turn.endedAt,
    durationMs: evaluationTurnDurationMs(input.turn.startedAt, input.turn.endedAt),
    steps: [...input.turn.steps],
    inProgress: input.turn.inProgress,
  });

  const [prevRow] = await transaction.query<QueryResultRow>({
    name: "block_evaluation_trace_select_for_update_v1",
    text: `SELECT ${TRACE_COLUMNS}
      FROM data.block_evaluation_traces
      WHERE space_id = $1 AND channel_id = $2 AND evaluation_id = $3
      FOR UPDATE`,
    values: [input.spaceId, input.channelId, input.evaluationId],
    maxRows: 1,
  });

  const mergedTurns = mergeEvaluationTraceTurns(
    prevRow ? parseStoredTurns(prevRow.turns_json) : [],
    incomingTurn,
  );
  const status: BlockEvaluationTraceStatus = mergedTurns.some((t) => t.inProgress === true)
    ? "running"
    : "settled";
  const subjectBlockId = optTrimmed(input.subjectBlockId) ?? (prevRow?.subject_block_id as string | null) ?? null;
  const createdAt = prevRow ? storedIso(prevRow.created_at) : now;
  const updatedAt = Date.parse(now) >= Date.parse(createdAt) ? now : createdAt;

  const [saved] = await transaction.query<QueryResultRow>({
    name: "block_evaluation_trace_upsert_v1",
    text: `INSERT INTO data.block_evaluation_traces (${TRACE_COLUMNS})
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
      RETURNING xmin::text AS written_version, ${TRACE_COLUMNS}`,
    values: [
      input.spaceId, input.channelId, input.evaluationId, subjectBlockId,
      input.actorInstanceId, input.actorName, status,
      ...traceMetricValues(mergedTurns),
      createdAt, updatedAt,
    ],
    maxRows: 1,
  });

  confirmWith?.(traceReceipt(saved!));
  return { trace: rowToRecord(saved!), settledStale };
}

export class PostgresBlockEvaluationTraceRepository {
  constructor(private readonly database: AuthorityDatabase) {}

  private singleRead<T>(
    input: Pick<TraceChannelScope, "requestId" | "placement">,
    operation: string,
    work: (tx: DatabaseTransaction) => Promise<T>,
  ): Promise<T> {
    return runControlCommand(
      this.database,
      { context: traceContext(input, operation), singleRead: true },
      work,
    );
  }

  upsert(input: UpsertBlockEvaluationTraceInput): Promise<UpsertBlockEvaluationTraceResult> {
    return runControlCommitCheck(
      this.database,
      traceContext(input, "block_evaluation_trace.upsert"),
      (tx, confirmWith) => upsertBlockEvaluationTraceInTx(tx, input, confirmWith),
    );
  }

  async settleRunningForInstance(input: SettleRunningBlockEvaluationTracesInput): Promise<BlockEvaluationTraceRecord[]> {
    // XMATRIX-HUB-HK: lock-free pre-check skips write tx when no running traces exist.
    const exclude = input.excludeEvaluationId;
    const hasRunning = await this.singleRead(
      input,
      "block_evaluation_trace.settle_running.preflight",
      async (tx) => {
        const [row] = await tx.query<QueryResultRow & { traces_authorized: boolean; has_running: boolean }>({
          name: exclude
            ? "block_evaluation_trace_has_other_running_v1"
            : "block_evaluation_trace_has_running_v1",
          text: `WITH ${TRACE_INPUT_CTE}, ${channelCapabilityCte({ capability: "message_active_command_preflight", inputCte: "trace_input" })}
            SELECT
              EXISTS (SELECT 1 FROM authorized_channel) AS traces_authorized,
              EXISTS (
                SELECT 1 FROM data.block_evaluation_traces
                WHERE EXISTS (SELECT 1 FROM authorized_channel)
                  AND space_id = $1 AND channel_id = $2
                  AND actor_instance_id = $5 AND status = 'running'
                  ${exclude ? "AND evaluation_id <> $6" : ""}
              ) AS has_running`,
          values: exclude
            ? [input.spaceId, input.channelId, input.principal.kind, input.principal.id, input.actorInstanceId, exclude]
            : [input.spaceId, input.channelId, input.principal.kind, input.principal.id, input.actorInstanceId],
          maxRows: 1,
        });
        requireAuthorizedChannel(row?.traces_authorized, capabilityError);
        return row?.has_running === true;
      },
    );
    if (!hasRunning) return [];

    let wroteNothing = false;
    try {
      return await runControlCommitCheck(
        this.database,
        traceContext(input, "block_evaluation_trace.settle_running"),
        async (tx, confirmWith) => {
          wroteNothing = false;
          await requireActiveTraceChannel(tx, input);
          const settled = await settleRunningTracesInTx(tx, {
            spaceId: input.spaceId,
            channelId: input.channelId,
            actorInstanceId: input.actorInstanceId,
            excludeEvaluationId: exclude,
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
    return this.singleRead(input, "block_evaluation_trace.list", async (tx) => {
      const rows = await tx.query<QueryResultRow>({
        name: "block_evaluation_trace_list_channel_v2",
        text: `WITH ${TRACE_INPUT_CTE}, ${channelCapabilityCte({ capability: "message_content_read", inputCte: "trace_input" })},
          trace_meta AS MATERIALIZED (
            SELECT COALESCE(granted.authorized, FALSE) AS traces_authorized
            FROM (SELECT 1) one LEFT JOIN authorized_channel granted ON TRUE
          ),
          trace_rows AS MATERIALIZED (
            SELECT ${TRACE_COLUMNS}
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
      requireAuthorizedChannel(rows[0]?.traces_authorized as boolean | undefined, capabilityError);
      return rows
        .filter((row) => typeof row.evaluation_id === "string" && row.evaluation_id.length > 0)
        .map(rowToRecord);
    });
  }
}
