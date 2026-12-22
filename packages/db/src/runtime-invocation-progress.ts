import { projectInvocationProgressJson } from "#mbt/db_core";
import {
  cleanAgentRuntimeExecutions,
  cleanRuntimeOperationFailure,
  encodeMbtSentinelJson,
} from "@xmatrix/protocol";

/** Presentation evidence only. Never used to authorize or terminalize a Run. */
export function invocationProgress(value: unknown, observedAt: string): Record<string, unknown> | undefined {
  if (!value || typeof value !== "object" || Array.isArray(value)) return undefined;
  const item = value as Record<string, unknown>;
  const taskExecution = item.taskExecution && typeof item.taskExecution === "object" && !Array.isArray(item.taskExecution)
    ? cleanAgentRuntimeExecutions(item.taskExecution as Record<string, unknown>) : {};
  const operationFailure = cleanRuntimeOperationFailure(item.operationFailure);
  const hasTaskExecution = Object.keys(taskExecution).length > 0;
  const rawJson = projectInvocationProgressJson(
    encodeMbtSentinelJson({
      statusPhase: item.statusPhase,
      startupSteps: item.startupSteps,
      wrapperVersion: item.wrapperVersion,
      wrapperReadyAtMillis: item.wrapperReadyAtMillis,
      connectionRetry: item.connectionRetry,
      runStatusDetail: item.runStatusDetail,
    }),
    observedAt,
    Date.parse(observedAt),
    hasTaskExecution,
    Boolean(operationFailure),
    operationFailure?.code,
    operationFailure?.diagnosticId,
  );
  if (!rawJson) return undefined;
  const projected = JSON.parse(rawJson) as Record<string, unknown>;
  return {
    ...(projected.phase !== undefined ? { phase: projected.phase } : {}),
    observedAt: projected.observedAt,
    ...(operationFailure ? { operationFailure } : {}),
    ...(hasTaskExecution ? { taskExecution } : {}),
    ...(projected.wrapperVersion !== undefined ? { wrapperVersion: projected.wrapperVersion } : {}),
    ...(projected.startupSteps !== undefined ? { startupSteps: projected.startupSteps } : {}),
    ...(projected.connectionRetry !== undefined ? { connectionRetry: projected.connectionRetry } : {}),
    ...(projected.diagnosticId !== undefined ? { diagnosticId: projected.diagnosticId } : {}),
    ...(projected.wrapperReadyAt !== undefined ? { wrapperReadyAt: projected.wrapperReadyAt } : {}),
    ...(projected.errorCode !== undefined ? { errorCode: projected.errorCode } : {}),
  };
}

/** Imported/legacy metadata must meet the same projection allowlist as reports. */
export function readInvocationProgress(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  const record = value as Record<string, unknown>;
  if (typeof record.observedAt !== "string" || !Number.isFinite(Date.parse(record.observedAt))) return {};
  const retry = record.connectionRetry && typeof record.connectionRetry === "object"
    ? record.connectionRetry as Record<string, unknown> : {};
  return invocationProgress({ statusPhase: record.phase, wrapperVersion: record.wrapperVersion,
    operationFailure: record.operationFailure,
    taskExecution: record.taskExecution,
    startupSteps: Array.isArray(record.startupSteps) ? record.startupSteps.slice(0, 16).map((raw) => {
      const step = raw && typeof raw === "object" ? raw as Record<string, unknown> : {};
      return { phase: step.phase, atMillis: typeof step.at === "string" ? Date.parse(step.at) : undefined };
    }) : undefined,
    connectionRetry: { attempt: retry.attempt, kind: retry.kind,
      nextAttemptAtMillis: typeof retry.nextAttemptAt === "string" ? Date.parse(retry.nextAttemptAt) : undefined },
    wrapperReadyAtMillis: typeof record.wrapperReadyAt === "string" ? Date.parse(record.wrapperReadyAt) : undefined,
    runStatusDetail: typeof record.diagnosticId === "string" ? record.diagnosticId : undefined,
  }, record.observedAt) ?? {};
}
