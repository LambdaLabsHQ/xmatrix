import {
  resolveContinuationMachineConstraint,
  stripContinuationMentionPrefix,
  validateContinuationSourceFields,
} from "#mbt/db_core";
import {
  parseAutoLaunchMentions,
  parseHandoffInstanceTarget,
  type AgentContinuationSource,
} from "@xmatrix/protocol";
import { storedObject } from "./stored-values.js";

/** The admitted machine identity, never a mutable label or the machine chosen
 * implicitly by routing. The initial launch row survives later reborns. */
export function readContinuationMachineConstraint(value: unknown, prompt?: unknown): string | undefined {
  const request = storedObject(value);
  const key = storedObject(request.key);
  const conditions = storedObject(request.launchConditions);
  const selection = typeof prompt === "string" && Number.isSafeInteger(request.selectionIndex)
    ? parseAutoLaunchMentions(prompt)[Number(request.selectionIndex)] : undefined;
  return resolveContinuationMachineConstraint(
    typeof key.machineId === "string" ? key.machineId : undefined,
    request.sourceMessageId !== undefined,
    Boolean(selection?.tags.machine),
    Boolean(selection?.error),
    typeof conditions.machine === "string",
  );
}

/** Closed presentation schema. Run/Channel authorization remains in Runtime. */
export function readContinuationSource(value: unknown): AgentContinuationSource | undefined {
  if (!value || typeof value !== "object" || Array.isArray(value)) return undefined;
  const raw = value as Record<string, unknown>;
  const sourceMention = typeof raw.sourceMention === "string" ? raw.sourceMention : undefined;
  const strippedMention = sourceMention ? stripContinuationMentionPrefix(sourceMention) : undefined;
  const parsedHandoff = raw.kind === "handoff" && strippedMention
    ? parseHandoffInstanceTarget(strippedMention)
    : undefined;
  const ok = validateContinuationSourceFields(
    typeof raw.schemaVersion === "number",
    typeof raw.schemaVersion === "number" ? raw.schemaVersion : 0,
    typeof raw.kind === "string" ? raw.kind : undefined,
    typeof raw.sourceMessageId === "string" ? raw.sourceMessageId : undefined,
    sourceMention,
    typeof raw.sourceInstanceId === "string" ? raw.sourceInstanceId : undefined,
    typeof raw.sourceRunId === "string" ? raw.sourceRunId : undefined,
    typeof raw.targetInstanceId === "string" ? raw.targetInstanceId : undefined,
    typeof raw.sourceName === "string" ? raw.sourceName : undefined,
    typeof raw.sourceOrdinal === "number",
    typeof raw.sourceOrdinal === "number" ? raw.sourceOrdinal : 0,
    typeof raw.sourceMessageVersion === "number",
    typeof raw.sourceMessageVersion === "number" ? raw.sourceMessageVersion : 0,
    parsedHandoff?.sourceAgentName,
    parsedHandoff !== undefined,
    parsedHandoff?.channelInstanceId ?? 0,
  );
  if (!ok) return undefined;
  return {
    schemaVersion: 1,
    kind: raw.kind as "reborn" | "handoff",
    sourceMessageId: raw.sourceMessageId as string,
    sourceMessageVersion: Number(raw.sourceMessageVersion),
    sourceMention: sourceMention as string,
    sourceInstanceId: raw.sourceInstanceId as string,
    sourceRunId: raw.sourceRunId as string,
    sourceName: raw.sourceName as string,
    sourceOrdinal: Number(raw.sourceOrdinal),
    targetInstanceId: raw.targetInstanceId as string,
  };
}
