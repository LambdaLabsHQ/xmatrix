import {
  ptmBuildSummaryLabels,
  ptmFormatActorProofLine,
  ptmFormatDuration,
  ptmPlanActorGroupsJson,
  ptmPlanMergeTrace,
  ptmResolveExplicitSubjectBlockId,
} from "#mbt/voice_workspace_models";
import { evalTraceMonoidFold, type EvalTraceMetrics } from "@xmatrix/core-mbt";
import {
  channelActivityOf,
  encodeMbtSentinelJson,
  evaluationTurnDurationMs,
  unshieldLoneSurrogatesInValue,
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
  return ptmFormatDuration(totalMs);
}

/**
 * Resolve an explicit causal subject block ID stamped on a work trace item,
 * checking explicit activity/metadata subjectBlockId first, then legacy
 * placement anchors (`parentMessageId` / `afterMessageId`).
 */
export function resolveExplicitTraceSubjectBlockId(
  item: Pick<TimelineItem, "metadata" | "parentMessageId" | "afterMessageId">,
): string | undefined {
  const meta = item.metadata && typeof item.metadata === "object"
    ? (item.metadata as Record<string, unknown>)
    : null;
  const rawActivity = meta?.xmatrixActivity && typeof meta.xmatrixActivity === "object"
    ? (meta.xmatrixActivity as Record<string, unknown>)
    : null;
  const activitySubject = typeof rawActivity?.subjectBlockId === "string" ? rawActivity.subjectBlockId : "";
  const metaSubject = typeof meta?.subjectBlockId === "string" ? meta.subjectBlockId : "";
  return ptmResolveExplicitSubjectBlockId(
    activitySubject,
    metaSubject,
    typeof item.parentMessageId === "string" ? item.parentMessageId : "",
    typeof item.afterMessageId === "string" ? item.afterMessageId : "",
  );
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
  const plan = ptmPlanMergeTrace(list.map((e) => e.evaluationId), incoming.evaluationId);
  if (plan.replaceIndex >= 0) {
    list[plan.replaceIndex] = incoming;
  } else {
    list.unshift(incoming);
  }
  return list.length > plan.capLength ? list.slice(0, plan.capLength) : list;
}

type PlannedTurnRef =
  | { readonly source: "ledger"; readonly recordIndex: number; readonly turnIndex: number }
  | { readonly source: "work"; readonly itemIndex: number };

interface PlannedActorBucket {
  readonly actorKey: string;
  readonly actorLabel: string;
  readonly actorInstanceId?: string;
  readonly turns: readonly PlannedTurnRef[];
  readonly connectorReadIndices: readonly number[];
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
  const ledgerList = ledgerTraces ?? [];
  const workList = workTraces ?? [];
  const connectorList = connectorTraces ?? [];

  const ledgerTurns: Array<{
    actorInstanceId: string;
    actorName: string;
    turnId: string;
    recordIndex: number;
    turnIndex: number;
  }> = [];
  for (let rIdx = 0; rIdx < ledgerList.length; rIdx += 1) {
    const rec = ledgerList[rIdx]!;
    for (let tIdx = 0; tIdx < rec.turns.length; tIdx += 1) {
      ledgerTurns.push({
        actorInstanceId: rec.actorInstanceId ?? "",
        actorName: rec.actorName,
        turnId: rec.turns[tIdx]!.turnId,
        recordIndex: rIdx,
        turnIndex: tIdx,
      });
    }
  }

  const workActivities = new Map<number, Extract<ChannelActivity, { kind: "work" }>>();
  const workItems: Array<{
    senderInstanceId: string;
    senderKind: string;
    senderId: string;
    author: string;
    turnId: string;
    itemIndex: number;
  }> = [];
  for (let i = 0; i < workList.length; i += 1) {
    const item = workList[i]!;
    const activity = channelActivityOf(item.metadata) as Extract<ChannelActivity, { kind: "work" }> | undefined;
    if (!activity || activity.kind !== "work") continue;
    workActivities.set(i, activity);
    workItems.push({
      senderInstanceId: item.senderInstanceId ?? "",
      senderKind: item.senderKind ?? "",
      senderId: item.senderId ?? "",
      author: item.author ?? "",
      turnId: item.messageId ?? item.id,
      itemIndex: i,
    });
  }

  const connectorItems = connectorList.map((read, itemIndex) => ({
    senderInstanceId: read.senderInstanceId ?? "",
    senderKind: read.senderKind ?? "",
    senderId: read.senderId ?? "",
    author: read.author ?? "",
    itemIndex,
  }));

  const planned = unshieldLoneSurrogatesInValue(
    JSON.parse(
      ptmPlanActorGroupsJson(
        encodeMbtSentinelJson({ ledgerTurns, workItems, connectorItems }),
      ),
    ),
  ) as PlannedActorBucket[];

  return planned.map((bucket) => {
    const turns: ProofTermTurn[] = [];
    let metrics = ZERO_METRICS;
    for (const ref of bucket.turns) {
      if (ref.source === "ledger") {
        const turn = ledgerList[ref.recordIndex]!.turns[ref.turnIndex]!;
        const diff = sumStepDiffStats(turn.steps);
        turns.push({
          turnId: turn.turnId,
          startedAt: turn.startedAt,
          endedAt: turn.endedAt,
          durationMs: turn.durationMs,
          steps: turn.steps,
          ...(turn.inProgress ? { inProgress: true } : {}),
        });
        metrics = evalTraceMonoidFold(metrics, {
          durationMs: turn.durationMs,
          actionCount: turn.steps.length,
          turnCount: 1,
          addedLines: diff.added,
          removedLines: diff.removed,
        });
      } else {
        const item = workList[ref.itemIndex]!;
        const activity = workActivities.get(ref.itemIndex)!;
        const durationMs = evaluationTurnDurationMs(activity.startedAt, activity.endedAt);
        const diff = sumStepDiffStats(activity.steps);
        turns.push({
          turnId: item.messageId ?? item.id,
          startedAt: activity.startedAt,
          endedAt: activity.endedAt,
          durationMs,
          steps: activity.steps,
          ...(activity.inProgress ? { inProgress: true } : {}),
        });
        metrics = evalTraceMonoidFold(metrics, {
          durationMs,
          actionCount: activity.steps.length,
          turnCount: 1,
          addedLines: diff.added,
          removedLines: diff.removed,
        });
      }
    }
    return {
      actorKey: bucket.actorKey,
      actorLabel: bucket.actorLabel,
      ...(bucket.actorInstanceId ? { actorInstanceId: bucket.actorInstanceId } : {}),
      turns,
      connectorReads: bucket.connectorReadIndices.map((idx) => connectorList[idx]!),
      metrics,
    };
  });
}

export function formatActorProofLine(group: ProofTermActorGroup): string {
  const readsSummary = group.connectorReads.length > 0
    ? summarizeConnectorCalls(group.connectorReads)
    : null;
  return ptmFormatActorProofLine(
    group.metrics.turnCount,
    group.metrics.durationMs,
    group.metrics.actionCount,
    readsSummary?.total ?? 0,
    readsSummary?.detailLabel ?? "",
  );
}

export function summarizeProofTermGroups(groups: readonly ProofTermActorGroup[]): ProofTermSummary | undefined {
  if (groups.length === 0) return undefined;
  let totalMetrics = ZERO_METRICS;
  let totalReads = 0;
  for (const group of groups) {
    totalMetrics = evalTraceMonoidFold(totalMetrics, group.metrics);
    totalReads += group.connectorReads.length;
  }
  const labels = ptmBuildSummaryLabels(
    totalMetrics.turnCount,
    totalMetrics.durationMs,
    totalMetrics.actionCount,
    totalReads,
    groups.map((g) => g.actorLabel),
    groups.map((g) => formatActorProofLine(g)),
  );
  return {
    compactLabel: labels.compactLabel,
    fullLabel: labels.fullLabel,
    totalTurns: totalMetrics.turnCount,
    totalActions: totalMetrics.actionCount,
    totalReads,
    addedLines: totalMetrics.addedLines,
    removedLines: totalMetrics.removedLines,
  };
}
