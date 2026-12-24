import instructionContract from "./agent-inbox-instructions.json" with { type: "json" };
import { voiceHandoffOf } from "./voice-handoff.js";
import { activityIsAgentContext, activityWorkDiffAdmits } from "@xmatrix/core-mbt";
import {
  activityClassifyRecordSurface,
  activityExtractInboxWakeSpecJson,
  activityFormatLineJson,
  activityHarnessProgramId,
  activityIsAgentInstructionJson,
  activityIsBoundedMultiLineDiff,
  activityIsReservedMetadataKey,
  activityIsSettledSystemTransitionJson,
  activityMergeCommandResultJson,
  activityMergeCommandResultsJson,
  activityNormalizeJson,
  activityResolveMessageKind,
} from "#mbt/collab_routing";
import { isQuietMessage } from "./block-fold.js";
import {
  COMMAND_RESULT_ANNOTATION_NAMESPACE,
  SYSTEM_ANNOTATION_AUTHOR,
  isNornAskProgramMessage,
} from "./channel-activity-constants.js";
import {
  CONNECTOR_RECEIPT_FIXES_KEY,
  connectorReceiptFixesOf,
} from "./connector-receipt.js";
import type { CommandResult, CommandResultProblemHandoff } from "./command-result.js";
import { parseNornRequestResolution } from "./norn-request-card.js";
import { encodeMbtSentinelJson, unshieldLoneSurrogatesInValue } from "./plain-record.js";

export const CHANNEL_ACTIVITY_PROVENANCE = "activity";

const provenanceOf = (metadata: unknown): unknown =>
  metadata && typeof metadata === "object" && !Array.isArray(metadata)
    ? (metadata as Record<string, unknown>).xmatrixProvenance
    : undefined;

export const isChannelActivity = (metadata: unknown): boolean =>
  provenanceOf(metadata) === CHANNEL_ACTIVITY_PROVENANCE;

export const isAgentContextMessage = (metadata: unknown): boolean =>
  activityIsAgentContext(provenanceOf(metadata));

export const NORN_HARNESS_PREFIX = "norn-harness:";
export const harnessProgramId = (cardId: string): string => activityHarnessProgramId(cardId);
export const HARNESS_QUESTIONNAIRE_KIND = "xmatrix.questionnaire.v1";
export const QUESTIONNAIRE_ANSWER_KIND = "xmatrix.questionnaire_answer.v1";
export const QUESTIONNAIRE_ANSWER_WAKE_KIND = "questionnaire-answer";

export function isQuestionnaireAnswerMetadata(metadata: unknown): boolean {
  return Boolean(
    metadata && typeof metadata === "object" && !Array.isArray(metadata) &&
    (metadata as Record<string, unknown>).kind === QUESTIONNAIRE_ANSWER_KIND,
  );
}

export const activityMessageKind = (requested: string | undefined, metadata: unknown): string | undefined =>
  activityResolveMessageKind(requested, isChannelActivity(metadata), isQuietMessage(metadata));

export function isAgentInstruction(metadata: Record<string, unknown> | undefined): boolean {
  if (!metadata) return false;
  return activityIsAgentInstructionJson(encodeMbtSentinelJson(metadata), Boolean(voiceHandoffOf(metadata)));
}

export interface RuntimeRecordClassificationInput {
  readonly messageId?: string;
  readonly body?: string;
  readonly metadata?: Record<string, unknown> | null;
}

export function isSettledSystemTransitionRecord(entry: RuntimeRecordClassificationInput): boolean {
  return activityIsSettledSystemTransitionJson(encodeMbtSentinelJson(entry));
}

export type ChannelRecordSurface =
  | "document_block"
  | "agent_inbox_wake"
  | "settled_transition"
  | "execution_activity";

export function classifyChannelRecordSurface(entry: RuntimeRecordClassificationInput): ChannelRecordSurface {
  const metadata = entry.metadata ?? undefined;
  const messageId = typeof entry.messageId === "string" ? entry.messageId : "";
  return activityClassifyRecordSurface(
    isAgentInstruction(metadata),
    isQuestionnaireAnswerMetadata(metadata),
    Boolean(messageId && isNornAskProgramMessage(messageId)),
    isSettledSystemTransitionRecord(entry),
    isRetiredPlanActivity(metadata),
    channelActivityOf(metadata) !== undefined,
  ) as ChannelRecordSurface;
}

export function isNonDocumentRuntimeRecord(entry: RuntimeRecordClassificationInput): boolean {
  const surface = classifyChannelRecordSurface(entry);
  return surface === "agent_inbox_wake" || surface === "settled_transition";
}

export function isDocumentBlockRecord(entry: RuntimeRecordClassificationInput): boolean {
  return !isNonDocumentRuntimeRecord(entry);
}

export const AGENT_INBOX_INSTRUCTIONS = instructionContract;
export type AgentInstructionKind = keyof typeof instructionContract.kinds;

export interface AgentInboxWakeSpec {
  readonly wakeKind: AgentInstructionKind;
  readonly targetInstanceId: string | null;
  readonly sourceBlockId: string | null;
}

export function extractAgentInboxWakeSpec(input: {
  readonly metadata?: Record<string, unknown> | null;
  readonly replyToMessageId?: string | null;
}): AgentInboxWakeSpec | undefined {
  const metadata = input.metadata ?? undefined;
  if (!metadata) return undefined;
  const spec = activityExtractInboxWakeSpecJson(encodeMbtSentinelJson(input), isAgentInstruction(metadata));
  if (!spec) return undefined;
  return {
    wakeKind: spec.wakeKind as AgentInstructionKind,
    targetInstanceId: spec.targetInstanceId ?? null,
    sourceBlockId: spec.sourceBlockId ?? null,
  };
}

export const NORN_DELEGATED_NOTE = "Delegated to ";
/** @testonly */
export const WORK_ACTIVITY_MAX_STEPS = 50;
export const WORK_STEP_DIFF_MAX_CHARS = 4_000;
export const WORK_ACTIVITY_MAX_TOTAL_DIFF_CHARS = 24_000;

export interface WorkActivityStep {
  tool: string;
  detail?: string;
  diff?: string;
  at: string;
}

export type ChannelActivity =
  | { kind: "pull_request"; repository: string; number: number; url: string }
  | {
      kind: "work";
      startedAt: string;
      endedAt: string;
      steps: WorkActivityStep[];
      inProgress?: true;
      evaluationId?: string;
      turnId?: string;
      subjectBlockId?: string;
    };

export class ChannelActivityInvalid extends Error {
  constructor(readonly reason: string) {
    super(`Channel activity is invalid: ${reason}`);
    this.name = "ChannelActivityInvalid";
  }
}

/** @testonly */
export function isBoundedMultiLineDiff(value: unknown, maxChars: number): value is string {
  return typeof value === "string" && activityIsBoundedMultiLineDiff(value, maxChars);
}

export function normalizeChannelActivity(value: unknown): ChannelActivity {
  const res = activityNormalizeJson(encodeMbtSentinelJson(value));
  if (!res.ok) throw new ChannelActivityInvalid(res.errorReason);
  let totalDiffChars = 0;
  for (const stepLen of res.diffStepLens) {
    if (!activityWorkDiffAdmits(stepLen, totalDiffChars, WORK_STEP_DIFF_MAX_CHARS, WORK_ACTIVITY_MAX_TOTAL_DIFF_CHARS)) {
      throw new ChannelActivityInvalid("work_diff_budget");
    }
    totalDiffChars += stepLen;
  }
  return unshieldLoneSurrogatesInValue(JSON.parse(res.valueJson) as ChannelActivity);
}

export function channelActivityLine(activity: ChannelActivity): string {
  return activityFormatLineJson(encodeMbtSentinelJson(activity));
}

export function isWorkActivity(metadata: unknown): boolean {
  return channelActivityOf(metadata)?.kind === "work";
}

export function isRetiredPlanActivity(metadata: unknown): boolean {
  if (!isChannelActivity(metadata)) return false;
  const activity = (metadata as Record<string, unknown>).xmatrixActivity;
  return Boolean(activity) && typeof activity === "object" && (activity as Record<string, unknown>).kind === "plan";
}

export function channelActivityOf(metadata: unknown): ChannelActivity | undefined {
  if (!metadata || typeof metadata !== "object" || Array.isArray(metadata)) return undefined;
  const value = metadata as Record<string, unknown>;
  if (value.xmatrixProvenance !== CHANNEL_ACTIVITY_PROVENANCE) return undefined;
  try {
    return normalizeChannelActivity(value.xmatrixActivity);
  } catch {
    return undefined;
  }
}

export function commandResultOf(annotations: unknown): CommandResult | undefined {
  if (!Array.isArray(annotations)) return undefined;
  let result: CommandResult = {};
  for (const entry of annotations) {
    const annotation = entry && typeof entry === "object" ? entry as Record<string, unknown> : undefined;
    if (annotation?.namespace !== COMMAND_RESULT_ANNOTATION_NAMESPACE ||
        annotation.authorUserId !== SYSTEM_ANNOTATION_AUTHOR) continue;
    result = mergeCommandResult(result, typeof annotation.id === "string" ? annotation.id : "", annotation.payload);
  }
  return result.problem || result.controls || result.notes?.length || result.interrupts?.length || result.connectorReceipts?.length || result.reusedInstances?.length
    ? result
    : undefined;
}

function boundedHandoffString(value: unknown, max: number): string | undefined {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  return trimmed.length > 0 && trimmed.length <= max ? trimmed : undefined;
}

function normalizeProblemHandoff(raw: unknown): CommandResultProblemHandoff | undefined {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return undefined;
  const rec = raw as Record<string, unknown>;
  const status = rec.status;
  if (status !== "handing_off" && status !== "handed_off" && status !== "failed") return undefined;
  const at = boundedHandoffString(rec.at, 80);
  if (!at) return undefined;
  const mode = rec.mode === "auto" || rec.mode === "manual" ? rec.mode : undefined;
  const source = boundedHandoffString(rec.source, 160);
  const successorName = boundedHandoffString(rec.successorName, 160);
  const successorHarness = boundedHandoffString(rec.successorHarness, 80);
  const successorInstanceId = boundedHandoffString(rec.successorInstanceId, 200);
  const successorMachine = boundedHandoffString(rec.successorMachine, 160);
  const reasonCode = boundedHandoffString(rec.reasonCode, 120);
  return {
    status,
    ...(mode ? { mode } : {}),
    ...(source ? { source } : {}),
    ...(successorName ? { successorName } : {}),
    ...(successorHarness ? { successorHarness } : {}),
    ...(successorInstanceId ? { successorInstanceId } : {}),
    ...(successorMachine ? { successorMachine } : {}),
    ...(reasonCode ? { reasonCode } : {}),
    at,
  };
}

function mergeProblemHandoff(
  held: CommandResultProblemHandoff | undefined,
  incoming: CommandResultProblemHandoff | undefined,
): CommandResultProblemHandoff | undefined {
  if (!held) return incoming;
  if (!incoming) return held;
  if (held.status === "handed_off" && incoming.status === "handing_off") return held;
  if (incoming.status === "handed_off" && held.status !== "handed_off") return incoming;
  const heldAt = Date.parse(held.at);
  const incAt = Date.parse(incoming.at);
  if (Number.isFinite(heldAt) && Number.isFinite(incAt)) {
    return incAt >= heldAt ? incoming : held;
  }
  return incoming;
}

function withMergedProblemHandoff(
  merged: CommandResult,
  heldHandoff: CommandResultProblemHandoff | undefined,
  incomingHandoff: CommandResultProblemHandoff | undefined,
): CommandResult {
  const handoff = mergeProblemHandoff(heldHandoff, incomingHandoff);
  if (!handoff || !merged.problem) return merged;
  return { ...merged, problem: { ...merged.problem, handoff } };
}

export function mergeCommandResults(held: CommandResult | undefined, incoming: CommandResult): CommandResult {
  const merged = unshieldLoneSurrogatesInValue(
    JSON.parse(activityMergeCommandResultsJson(encodeMbtSentinelJson(held), encodeMbtSentinelJson(incoming))) as CommandResult,
  );
  return withMergedProblemHandoff(
    merged,
    normalizeProblemHandoff(held?.problem?.handoff),
    normalizeProblemHandoff(incoming?.problem?.handoff),
  );
}

function receiptFixesForRaw(raw: unknown) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return [];
  const fixes = (raw as Record<string, unknown>).fixes;
  return Array.isArray(fixes) ? connectorReceiptFixesOf({ [CONNECTOR_RECEIPT_FIXES_KEY]: fixes }) : [];
}

export function mergeCommandResult(result: CommandResult | undefined, annotationId: string, payload: unknown): CommandResult {
  const rec = payload && typeof payload === "object" && !Array.isArray(payload) ? payload as Record<string, unknown> : undefined;
  const note = rec?.note && typeof rec.note === "object" ? rec.note as Record<string, unknown> : undefined;
  const nornResolution = note ? parseNornRequestResolution(note.nornResolution) : undefined;
  const singleFixes = rec?.connectorReceipt !== undefined ? receiptFixesForRaw(rec.connectorReceipt) : undefined;
  const listFixes = Array.isArray(rec?.connectorReceipts) ? rec.connectorReceipts.map(receiptFixesForRaw) : undefined;
  const merged = unshieldLoneSurrogatesInValue(
    JSON.parse(
      activityMergeCommandResultJson(
        encodeMbtSentinelJson(result),
        annotationId,
        encodeMbtSentinelJson(payload),
        nornResolution !== undefined ? encodeMbtSentinelJson(nornResolution) : undefined,
        singleFixes !== undefined ? encodeMbtSentinelJson(singleFixes) : undefined,
        listFixes !== undefined ? encodeMbtSentinelJson(listFixes) : undefined,
      ),
    ) as CommandResult,
  );
  const incomingProblem = rec?.problem && typeof rec.problem === "object" && !Array.isArray(rec.problem)
    ? rec.problem as Record<string, unknown>
    : undefined;
  return withMergedProblemHandoff(
    merged,
    normalizeProblemHandoff(result?.problem?.handoff),
    normalizeProblemHandoff(incomingProblem?.handoff),
  );
}

export function isReservedMessageMetadataKey(key: string): boolean {
  return activityIsReservedMetadataKey(key);
}

export function callerMessageMetadata(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  return Object.fromEntries(
    Object.entries(value as Record<string, unknown>).filter(([key]) => !isReservedMessageMetadataKey(key)),
  );
}
