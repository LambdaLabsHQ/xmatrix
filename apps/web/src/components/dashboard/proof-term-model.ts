import { evalTraceMonoidFold, type EvalTraceMetrics } from "@xmatrix/core-mbt";
import {
  channelActivityOf,
  evaluationTurnDurationMs,
  type BlockEvaluationTraceRecord,
  type ChannelActivity,
} from "@xmatrix/protocol";
import { summarizeConnectorCalls } from "./connector-calls-fold";
import { sumStepDiffStats } from "./unified-diff-view";
import type { TimelineItem } from "./workspace-shell-message-model";

export type ProofTermStep = Readonly<{
  tool: string;
  detail?: string;
  diff?: string;
  at: string;
}>;

export interface ProofTermTurn {
  readonly turnId: string;
  readonly startedAt: string;
  readonly endedAt: string;
  readonly durationMs: number;
  readonly steps: readonly ProofTermStep[];
  readonly inProgress?: boolean;
}

export interface ProofTermActorGroup {
  readonly actorKey: string;
  readonly actorLabel: string;
  readonly actorInstanceId?: string;
  readonly turns: readonly ProofTermTurn[];
  readonly connectorReads: readonly TimelineItem[];
  readonly metrics: EvalTraceMetrics;
}

export interface ProofTermSummary {
  readonly compactLabel: string;
  readonly fullLabel: string;
  readonly totalTurns: number;
  readonly totalActions: number;
  readonly totalReads: number;
  readonly addedLines: number;
  readonly removedLines: number;
}

const ZERO_METRICS: EvalTraceMetrics = {
  durationMs: 0,
  actionCount: 0,
  turnCount: 0,
  addedLines: 0,
  removedLines: 0,
};

export function formatProofDuration(totalMs: number): string {
  const seconds = Math.max(0, Math.round(totalMs / 1000));
  if (seconds < 60) return `${seconds}s`;
  const minutes = Math.floor(seconds / 60);
  const remSec = seconds % 60;
  if (minutes < 60) return remSec > 0 ? `${minutes}m ${remSec}s` : `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  const remMin = minutes % 60;
  return remMin > 0 ? `${hours}h ${remMin}m` : `${hours}h`;
}

function proofActorKey(item: Pick<TimelineItem, "senderInstanceId" | "senderKind" | "senderId" | "author">): string {
  if (item.senderInstanceId) return `instance:${item.senderInstanceId}`;
  if (item.senderId) return `${item.senderKind ?? "agent"}:${item.senderId}`;
  return `author:${item.author || "agent"}`;
}

/**
 * Resolve an explicit causal subject block ID stamped on a work trace item,
 * checking explicit activity/metadata subjectBlockId first, then legacy
 * placement anchors (`parentMessageId` / `afterMessageId`).
 */
export function resolveExplicitTraceSubjectBlockId(
  item: Pick<TimelineItem, "metadata" | "parentMessageId" | "afterMessageId">,
): string | undefined {
  const meta = item.metadata;
  if (meta && typeof meta === "object") {
    const rawActivity = (meta as Record<string, unknown>).xmatrixActivity;
    if (rawActivity && typeof rawActivity === "object") {
      const subject = (rawActivity as Record<string, unknown>).subjectBlockId;
      if (typeof subject === "string" && subject.trim().length > 0) return subject.trim();
    }
    const metaSubject = (meta as Record<string, unknown>).subjectBlockId;
    if (typeof metaSubject === "string" && metaSubject.trim().length > 0) return metaSubject.trim();
  }
  if (typeof item.parentMessageId === "string" && item.parentMessageId.trim().length > 0) {
    return item.parentMessageId.trim();
  }
  if (typeof item.afterMessageId === "string" && item.afterMessageId.trim().length > 0) {
    return item.afterMessageId.trim();
  }
  return undefined;
}

/**
 * Idempotently upsert a live `BlockEvaluationTraceRecord` into a Channel's
 * cached list (newest-first, bounded to 500 records).
 */
export function mergeEvaluationTraceRecord(
  current: readonly BlockEvaluationTraceRecord[] | undefined,
  incoming: BlockEvaluationTraceRecord,
): readonly BlockEvaluationTraceRecord[] {
  const list = current ? [...current] : [];
  const idx = list.findIndex((entry) => entry.evaluationId === incoming.evaluationId);
  if (idx >= 0) {
    list[idx] = incoming;
  } else {
    list.unshift(incoming);
  }
  return list.length > 500 ? list.slice(0, 500) : list;
}

/**
 * Pure Monoid projection: groups work traces (both authoritative ledger records
 * from `data.block_evaluation_traces` and historical legacy `kind: "work"` rows)
 * plus read-only connector queries strictly by `(actorInstanceId | actorKey)` so
 * concurrent Agents never merge their durations, step counts, or diffs.
 */
export function buildProofTermActorGroups(
  workTraces?: readonly TimelineItem[],
  connectorTraces?: readonly TimelineItem[],
  ledgerTraces?: readonly BlockEvaluationTraceRecord[],
): readonly ProofTermActorGroup[] {
  const buckets = new Map<
    string,
    {
      actorKey: string;
      actorLabel: string;
      actorInstanceId?: string;
      turns: ProofTermTurn[];
      seenTurnIds: Set<string>;
      connectorReads: TimelineItem[];
      metrics: EvalTraceMetrics;
    }
  >();

  const ensureBucketByKey = (actorKey: string, actorLabel: string, actorInstanceId?: string) => {
    let bucket = buckets.get(actorKey);
    if (!bucket) {
      bucket = {
        actorKey,
        actorLabel: actorLabel || "Agent",
        ...(actorInstanceId ? { actorInstanceId } : {}),
        turns: [],
        seenTurnIds: new Set<string>(),
        connectorReads: [],
        metrics: ZERO_METRICS,
      };
      buckets.set(actorKey, bucket);
    }
    return bucket;
  };

  const ensureBucket = (item: TimelineItem) =>
    ensureBucketByKey(proofActorKey(item), item.author || "Agent", item.senderInstanceId);

  for (const record of ledgerTraces ?? []) {
    const key = record.actorInstanceId ? `instance:${record.actorInstanceId}` : `author:${record.actorName}`;
    const bucket = ensureBucketByKey(key, record.actorName, record.actorInstanceId);
    for (const turn of record.turns) {
      if (bucket.seenTurnIds.has(turn.turnId)) continue;
      bucket.seenTurnIds.add(turn.turnId);
      const diff = sumStepDiffStats(turn.steps);
      bucket.turns.push({
        turnId: turn.turnId,
        startedAt: turn.startedAt,
        endedAt: turn.endedAt,
        durationMs: turn.durationMs,
        steps: turn.steps,
        ...(turn.inProgress ? { inProgress: true } : {}),
      });
      bucket.metrics = evalTraceMonoidFold(bucket.metrics, {
        durationMs: turn.durationMs,
        actionCount: turn.steps.length,
        turnCount: 1,
        addedLines: diff.added,
        removedLines: diff.removed,
      });
    }
  }

  for (const item of workTraces ?? []) {
    const activity = channelActivityOf(item.metadata) as Extract<ChannelActivity, { kind: "work" }> | undefined;
    if (!activity || activity.kind !== "work") continue;
    const bucket = ensureBucket(item);
    const turnId = item.messageId ?? item.id;
    if (bucket.seenTurnIds.has(turnId)) continue;
    bucket.seenTurnIds.add(turnId);
    const durationMs = evaluationTurnDurationMs(activity.startedAt, activity.endedAt);
    const diff = sumStepDiffStats(activity.steps);
    bucket.turns.push({
      turnId,
      startedAt: activity.startedAt,
      endedAt: activity.endedAt,
      durationMs,
      steps: activity.steps,
      ...(activity.inProgress ? { inProgress: true } : {}),
    });
    bucket.metrics = evalTraceMonoidFold(bucket.metrics, {
      durationMs,
      actionCount: activity.steps.length,
      turnCount: 1,
      addedLines: diff.added,
      removedLines: diff.removed,
    });
  }

  for (const read of connectorTraces ?? []) {
    const bucket = ensureBucket(read);
    bucket.connectorReads.push(read);
  }

  return [...buckets.values()];
}

export function formatActorProofLine(group: ProofTermActorGroup): string {
  const parts: string[] = [];
  if (group.metrics.turnCount > 1) parts.push(`${group.metrics.turnCount} turns`);
  if (group.metrics.turnCount > 0) {
    parts.push(formatProofDuration(group.metrics.durationMs));
    if (group.metrics.actionCount > 0) {
      parts.push(`${group.metrics.actionCount} ${group.metrics.actionCount === 1 ? "action" : "actions"}`);
    }
  }
  if (group.connectorReads.length > 0) {
    const summary = summarizeConnectorCalls(group.connectorReads);
    parts.push(`${summary.total} ${summary.total === 1 ? "read" : "reads"} (${summary.detailLabel})`);
  }
  return parts.join(" · ");
}

export function summarizeProofTermGroups(groups: readonly ProofTermActorGroup[]): ProofTermSummary | undefined {
  if (groups.length === 0) return undefined;
  let totalMetrics = ZERO_METRICS;
  let totalReads = 0;
  for (const group of groups) {
    totalMetrics = evalTraceMonoidFold(totalMetrics, group.metrics);
    totalReads += group.connectorReads.length;
  }

  const compactParts: string[] = [];
  if (totalMetrics.turnCount > 0) {
    compactParts.push(formatProofDuration(totalMetrics.durationMs));
    if (totalMetrics.actionCount > 0) compactParts.push(`${totalMetrics.actionCount}`);
  } else if (totalReads > 0) {
    compactParts.push(`${totalReads} ${totalReads === 1 ? "read" : "reads"}`);
  }
  const compactLabel = compactParts.join(" · ") || "proof";

  const fullLabel = groups.length === 1
    ? `${groups[0]!.actorLabel} · ${formatActorProofLine(groups[0]!)}`
    : groups.map((g) => `${g.actorLabel} (${formatActorProofLine(g)})`).join("; ");

  return {
    compactLabel,
    fullLabel,
    totalTurns: totalMetrics.turnCount,
    totalActions: totalMetrics.actionCount,
    totalReads,
    addedLines: totalMetrics.addedLines,
    removedLines: totalMetrics.removedLines,
  };
}
