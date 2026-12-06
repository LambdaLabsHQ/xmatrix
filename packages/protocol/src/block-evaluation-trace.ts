import { evalTraceMonoidFold, type EvalTraceMetrics } from "@xmatrix/core-mbt";
import type { WorkActivityStep } from "./channel-activity.js";

export type BlockEvaluationTraceStatus = "running" | "settled";

export interface BlockEvaluationTraceTurn {
  readonly turnId: string;
  readonly startedAt: string;
  readonly endedAt: string;
  readonly durationMs: number;
  readonly steps: readonly WorkActivityStep[];
  readonly inProgress?: true;
}

/**
 * Durable block-level Proof Term stored in `data.block_evaluation_traces`
 * (outside `channel_messages` — zero `sequence` consumption).
 *
 * Keyed by `(spaceId, channelId, evaluationId)`. Multiple turns editing the
 * same `subjectBlockId` fold associatively via Z3-verified `evalTraceMonoidFold`.
 * Identity / no-op evaluations carry `subjectBlockId: null` and stay strictly
 * out of document blocks.
 */
export interface BlockEvaluationTraceRecord {
  readonly spaceId: string;
  readonly channelId: string;
  readonly evaluationId: string;
  readonly subjectBlockId: string | null;
  readonly actorInstanceId: string;
  readonly actorName: string;
  readonly status: BlockEvaluationTraceStatus;
  readonly turns: readonly BlockEvaluationTraceTurn[];
  readonly totalDurationMs: number;
  readonly actionCount: number;
  readonly addedLines: number;
  readonly removedLines: number;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface ChannelEvaluationTracesResponse {
  readonly traces: readonly BlockEvaluationTraceRecord[];
}

export function isValidBlockEvaluationTraceRecord(value: unknown): value is BlockEvaluationTraceRecord {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const r = value as Record<string, unknown>;
  if (
    typeof r.spaceId !== "string" || !r.spaceId
    || typeof r.channelId !== "string" || !r.channelId
    || typeof r.evaluationId !== "string" || !r.evaluationId
    || (r.subjectBlockId !== null && typeof r.subjectBlockId !== "string")
    || typeof r.actorInstanceId !== "string" || !r.actorInstanceId
    || typeof r.actorName !== "string" || !r.actorName
    || (r.status !== "running" && r.status !== "settled")
    || !Array.isArray(r.turns)
    || typeof r.totalDurationMs !== "number" || !Number.isFinite(r.totalDurationMs)
    || typeof r.actionCount !== "number" || !Number.isFinite(r.actionCount)
    || typeof r.addedLines !== "number" || !Number.isFinite(r.addedLines)
    || typeof r.removedLines !== "number" || !Number.isFinite(r.removedLines)
    || typeof r.createdAt !== "string" || !r.createdAt
    || typeof r.updatedAt !== "string" || !r.updatedAt
  ) {
    return false;
  }
  return true;
}

/** Compute non-negative wall duration in ms between two RFC-3339 timestamps. */
export function evaluationTurnDurationMs(startedAt: string, endedAt: string): number {
  const start = Date.parse(startedAt);
  const end = Date.parse(endedAt);
  if (!Number.isFinite(start) || !Number.isFinite(end) || end < start) return 0;
  return end - start;
}

/** Count `+` and `-` diff lines in a unified diff string (excluding `+++`/`---` headers). */
export function countUnifiedDiffLines(diff: string | undefined): { readonly added: number; readonly removed: number } {
  if (!diff) return { added: 0, removed: 0 };
  let added = 0;
  let removed = 0;
  for (const line of diff.split("\n")) {
    if (line.startsWith("+") && !line.startsWith("+++")) added += 1;
    else if (line.startsWith("-") && !line.startsWith("---")) removed += 1;
  }
  return { added, removed };
}

const ZERO_TRACE_METRICS: EvalTraceMetrics = {
  durationMs: 0,
  actionCount: 0,
  turnCount: 0,
  addedLines: 0,
  removedLines: 0,
};

/** Fold a list of evaluation turns associatively using Z3-verified `evalTraceMonoidFold`. */
export function foldBlockEvaluationTraceTurns(turns: readonly BlockEvaluationTraceTurn[]): EvalTraceMetrics {
  let acc = ZERO_TRACE_METRICS;
  for (const turn of turns) {
    let added = 0;
    let removed = 0;
    for (const step of turn.steps) {
      const counts = countUnifiedDiffLines(step.diff);
      added += counts.added;
      removed += counts.removed;
    }
    acc = evalTraceMonoidFold(acc, {
      durationMs: turn.durationMs,
      actionCount: turn.steps.length,
      turnCount: 1,
      addedLines: added,
      removedLines: removed,
    });
  }
  return acc;
}
