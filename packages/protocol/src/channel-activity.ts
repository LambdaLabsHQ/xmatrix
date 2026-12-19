import { activityIsAgentContext, activityWorkDiffAdmits } from "@xmatrix/core-mbt";
import { CHANNEL_QUIET_MESSAGE_KIND, isQuietMessage } from "./block-fold.js";
import {
  CONNECTOR_RECEIPT_FIXES_KEY,
  connectorReceiptFixesOf,
  type ConnectorReceiptFix,
} from "./connector-receipt.js";
import { parseNornRequestResolution, type NornRequestResolution } from "./norn-request-card.js";
import { rfc3339TimestampEpochNanoseconds } from "./timestamp.js";

/**
 * Conversation activity: what a Run's runtime observed about its own work,
 * kept in the Channel timeline as compact entries instead of narration
 * (docs/design/conversation-activity.md).
 */

/** Timeline message kind of an activity entry. */
export const CHANNEL_ACTIVITY_MESSAGE_KIND = "xmatrix.activity";

/** Metadata provenance of an activity entry: context for Agents, never unread for people. */
export const CHANNEL_ACTIVITY_PROVENANCE = "activity";

/** The provenance of a message's metadata, when it has one. */
const provenanceOf = (metadata: unknown): unknown =>
  metadata && typeof metadata === "object" && !Array.isArray(metadata)
    ? (metadata as Record<string, unknown>).xmatrixProvenance : undefined;

/**
 * Whether a message is an activity entry: the provenance says so, whoever
 * wrote it (a Run's runtime, or an App reporting what a Run just did). Its
 * timeline kind is derived from this at append (`activityMessageKind`), so
 * the two can never disagree.
 */
export const isChannelActivity = (metadata: unknown): boolean => provenanceOf(metadata) === CHANNEL_ACTIVITY_PROVENANCE;

/**
 * Whether a message is context for Agents rather than work: a fact xMatrix
 * or an App recorded (`system_fact`) or an activity entry. Such a message
 * wakes no resting Instance and reaches live ones as context. The one rule
 * every delivery path reads.
 */
export const isAgentContextMessage = (metadata: unknown): boolean =>
  activityIsAgentContext(provenanceOf(metadata));

/**
 * Metadata `kind` of a person's answer to a questionnaire card. The answer is
 * settled in place on the card (`questionnaireState` / `nornResolution`); the
 * record carrying `requestKey` + `answers` is only an Agent-runtime wake for the
 * parked harness, never a readable Document Block.
 */
export const QUESTIONNAIRE_ANSWER_KIND = "xmatrix.questionnaire_answer.v1";

/** `data.agent_inbox.wake_kind` for a questionnaire card answer. */
export const QUESTIONNAIRE_ANSWER_WAKE_KIND = "questionnaire-answer";

/** Whether metadata belongs to a questionnaire-answer runtime wake record. */
export function isQuestionnaireAnswerMetadata(metadata: unknown): boolean {
  return Boolean(
    metadata && typeof metadata === "object" && !Array.isArray(metadata) &&
    (metadata as Record<string, unknown>).kind === QUESTIONNAIRE_ANSWER_KIND,
  );
}

/** The timeline kind a message is appended with: activity or runtime-only envelopes take precedence over caller input. */
export const activityMessageKind = (requested: string | undefined, metadata: unknown): string | undefined =>
  isChannelActivity(metadata)
    ? CHANNEL_ACTIVITY_MESSAGE_KIND
    : isQuestionnaireAnswerMetadata(metadata) || isQuietMessage(metadata)
      ? CHANNEL_QUIET_MESSAGE_KIND
      : requested;

/** The Hub's record that a questionnaire card was answered or withdrawn. */
export const QUESTIONNAIRE_STATE_ANNOTATION_NAMESPACE = "xmatrix.questionnaire";

/** The Hub's answer to a command a message wrote (`/model`, `/effort`, a stop, a reborn or handoff). */
export const COMMAND_RESULT_ANNOTATION_NAMESPACE = "xmatrix.command-result";

/**
 * Message kinds the Hub commits for one Agent Instance to act on: continue a
 * turn a switch cancelled, retry one capacity cut short, co-write a page. The
 * Channel log is their durable inbox, so a resting or reconnecting Instance
 * still reads them; no person reads them. They neither preview, count as
 * unread, nor take a row.
 */
export const NORN_END_WAKE_MESSAGE_KIND = "xmatrix.system.norn-end-wake";
export const CONNECTOR_RECEIPT_WAKE_MESSAGE_KIND = "xmatrix.system.connector-receipt-wake";
/** Legacy collaborator goal sync message kind written before `xmatrix.quiet` adoption. */
export const COLLABORATOR_INSTRUCTION_MESSAGE_KIND = "xmatrix.agent.instruction";

export const AGENT_INSTRUCTION_MESSAGE_KINDS = [
  "xmatrix.switch-continuation",
  "xmatrix.capacity-retry",
  "xmatrix.system.page-co-write",
  NORN_END_WAKE_MESSAGE_KIND,
  CONNECTOR_RECEIPT_WAKE_MESSAGE_KIND,
] as const;

/** Whether a message's metadata is an Agent instruction (AGENT_INSTRUCTION_MESSAGE_KINDS). */
export function isAgentInstruction(metadata: Record<string, unknown> | undefined): boolean {
  if (!metadata) return false;
  if (metadata.xmatrixCollaboratorGoalSync === true) {
    return true;
  }
  if (metadata.xmatrixProvenance === "system_fact" && metadata.xmatrixConnectorReceiptWake !== undefined) {
    return true;
  }
  if ((metadata.xmatrixSystemNotice === true || metadata.xmatrixQuiet === true) &&
      metadata.xmatrixSettingsReady !== undefined) {
    return true;
  }
  if (metadata.xmatrixSystemNotice !== true) return false;
  const retry = metadata.xmatrixTurnRetry;
  return metadata.xmatrixSwitchContinuation !== undefined || metadata.xmatrixPageCoWrite !== undefined ||
    metadata.xmatrixNornEndWake !== undefined ||
    (Boolean(retry) && typeof retry === "object" && (retry as { state?: unknown }).state === "issued" &&
      (retry as { version?: unknown }).version === 1);
}

/**
 * The message xMatrix writes for a question an Agent asks with a command
 * (`xmatrix ask`, `confirm`, `choose`): the program's message is its identity,
 * and its end is the asker's answer. A person reads the question on its card,
 * which names the asker and says how it was answered, so neither message takes
 * a row of its own; the asking Instance still reads both.
 */
export const NORN_ASK_MESSAGE_PREFIX = "norn-ask:";
const NORN_ASK_END_PREFIX = `norn-end:${NORN_ASK_MESSAGE_PREFIX}`;
/** Whether a message is the program or the end of a question an Agent asked with a command. */
export const isNornAskProgramMessage = (messageId: string): boolean =>
  messageId.startsWith(NORN_ASK_MESSAGE_PREFIX) || messageId.startsWith(NORN_ASK_END_PREFIX);

export interface RuntimeRecordClassificationInput {
  readonly messageId?: string;
  readonly body?: string;
  readonly metadata?: Record<string, unknown> | null;
}

/**
 * Single protocol-owned classifier for retired or already-settled system
 * transition records (e.g. legacy `norn-end:` answered receipts, `settings-ready:`
 * wakes, withdrawn questionnaire notices, switch continuations, retry notices,
 * recovered stall notices, and routine clean stop confirmations).
 */
export function isSettledSystemTransitionRecord(entry: RuntimeRecordClassificationInput): boolean {
  const messageId = typeof entry.messageId === "string" ? entry.messageId : "";
  const body = typeof entry.body === "string" ? entry.body : "";
  if (messageId.startsWith("norn-end:") && /\bThe program finished:\s*Answered\(/u.test(body)) {
    return true;
  }
  const metadata = entry.metadata ?? undefined;
  if (!metadata || metadata.xmatrixSystemNotice !== true) return false;
  if (
    metadata.source === "machine_stop_result" &&
    metadata.stopOutcome === "completed" &&
    metadata.startupFailed !== true &&
    !metadata.stopCause
  ) {
    return true;
  }
  if (metadata.xmatrixSettingsReady !== undefined || messageId.startsWith("settings-ready:")) {
    return true;
  }
  if (metadata.xmatrixSwitchContinuation !== undefined) {
    return true;
  }
  if (metadata.xmatrixTurnRetry !== undefined) {
    return true;
  }
  if (metadata.xmatrixStallRecoveredAt !== undefined) {
    return true;
  }
  if (
    metadata.xmatrixQuestionnaireState !== undefined ||
    metadata.kind === "xmatrix.questionnaire.withdrawn" ||
    messageId.startsWith("questionnaire-withdrawn:")
  ) {
    return true;
  }
  return false;
}

export type ChannelRecordSurface =
  | "document_block"
  | "agent_inbox_wake"
  | "settled_transition"
  | "execution_activity";

/**
 * Classifies any stored or live Channel record into one of the three orthogonal
 * Live Document surfaces (`document_block`, `agent_inbox_wake`, `execution_activity`)
 * plus retired historical `settled_transition` rows.
 */
export function classifyChannelRecordSurface(entry: RuntimeRecordClassificationInput): ChannelRecordSurface {
  const metadata = entry.metadata ?? undefined;
  const messageId = typeof entry.messageId === "string" ? entry.messageId : "";
  if (isAgentInstruction(metadata) || isQuestionnaireAnswerMetadata(metadata) ||
      (messageId && isNornAskProgramMessage(messageId))) {
    return "agent_inbox_wake";
  }
  if (isSettledSystemTransitionRecord(entry) || isRetiredPlanActivity(metadata)) {
    return "settled_transition";
  }
  if (channelActivityOf(metadata) !== undefined) {
    return "execution_activity";
  }
  return "document_block";
}

/**
 * Single authoritative boundary predicate distinguishing non-document Agent
 * runtime coordination / retired transition records from human Document Blocks.
 * Consumed by Hub live delivery, blockless document projection, fold-aware
 * pagination, and Web/Voice views so no consumer maintains a drifting blacklist.
 */
export function isNonDocumentRuntimeRecord(entry: RuntimeRecordClassificationInput): boolean {
  const surface = classifyChannelRecordSurface(entry);
  return surface === "agent_inbox_wake" || surface === "settled_transition";
}

/**
 * Positive Live Document domain predicate: true when a record belongs to the
 * reader-facing Document surface (`document_block` or block-attached `execution_activity`),
 * false for `agent_inbox_wake` signals and retired `settled_transition` rows.
 */
export function isDocumentBlockRecord(entry: RuntimeRecordClassificationInput): boolean {
  return !isNonDocumentRuntimeRecord(entry);
}

export interface AgentInboxWakeSpec {
  readonly wakeKind: string;
  readonly targetInstanceId: string | null;
  readonly sourceBlockId: string | null;
}

/**
 * Extracts structured `data.agent_inbox` routing metadata from an Agent runtime
 * instruction record, or returns `undefined` for ordinary Document Blocks.
 */
export function extractAgentInboxWakeSpec(input: {
  readonly metadata?: Record<string, unknown> | null;
  readonly replyToMessageId?: string | null;
}): AgentInboxWakeSpec | undefined {
  const metadata = input.metadata ?? undefined;
  const str = (value: unknown): string | null =>
    typeof value === "string" && value.trim().length > 0 ? value.trim() : null;
  if (isQuestionnaireAnswerMetadata(metadata) && metadata) {
    return {
      wakeKind: QUESTIONNAIRE_ANSWER_WAKE_KIND,
      targetInstanceId: str(metadata.xmatrixQuestionnaireInstanceId),
      sourceBlockId: str(metadata.questionnaireMessageId) ?? str(input.replyToMessageId),
    };
  }
  if (!isAgentInstruction(metadata) || !metadata) return undefined;
  const switchCont = metadata.xmatrixSwitchContinuation as { instanceId?: unknown } | undefined;
  if (switchCont !== undefined) {
    return {
      wakeKind: "switch-continuation",
      targetInstanceId: str(switchCont?.instanceId),
      sourceBlockId: str(metadata.sourceMessageId) ?? str(input.replyToMessageId),
    };
  }
  const retry = metadata.xmatrixTurnRetry as { instanceId?: unknown } | undefined;
  if (retry !== undefined) {
    return {
      wakeKind: "capacity-retry",
      targetInstanceId: str(retry?.instanceId),
      sourceBlockId: str(input.replyToMessageId),
    };
  }
  if (metadata.xmatrixPageCoWrite !== undefined) {
    return {
      wakeKind: "page-co-write",
      targetInstanceId: str(metadata.xmatrixRequesterInstanceId),
      sourceBlockId: str(input.replyToMessageId),
    };
  }
  const nornWake = metadata.xmatrixNornEndWake as { programId?: unknown } | undefined;
  if (nornWake !== undefined) {
    return {
      wakeKind: "norn-end-wake",
      targetInstanceId: str(metadata.xmatrixOnlyInstanceId) ?? str(metadata.xmatrixRequesterInstanceId),
      sourceBlockId: str(input.replyToMessageId) ?? str(nornWake?.programId),
    };
  }
  const receiptWake = metadata.xmatrixConnectorReceiptWake as { commandMessageId?: unknown } | undefined;
  if (receiptWake !== undefined) {
    return {
      wakeKind: "connector-receipt-wake",
      targetInstanceId: str(metadata.xmatrixConnectorRequesterInstanceId),
      sourceBlockId: str(receiptWake?.commandMessageId) ?? str(input.replyToMessageId),
    };
  }
  const settingsReady = metadata.xmatrixSettingsReady as { cardMessageId?: unknown } | undefined;
  if (settingsReady !== undefined) {
    return {
      wakeKind: "settings-ready",
      targetInstanceId: str(metadata.xmatrixConnectorRequesterInstanceId),
      sourceBlockId: str(settingsReady?.cardMessageId) ?? str(input.replyToMessageId),
    };
  }
  if (metadata.xmatrixCollaboratorGoalSync === true) {
    return {
      wakeKind: "collaborator-goal-sync",
      targetInstanceId: str(metadata.target),
      sourceBlockId: str(input.replyToMessageId),
    };
  }
  return undefined;
}
/**
 * How the Hub's note on a person's Norn request card begins once they
 * delegated the request from it, followed by to whom: the card then asks the
 * Hub whether the request is still theirs to take back.
 */
export const NORN_DELEGATED_NOTE = "Delegated to ";

/** Author of annotations the Hub writes itself. Public writers cannot take it. */
export const SYSTEM_ANNOTATION_AUTHOR = "system:xmatrix";

/** Annotation namespaces that hold the Hub's own judgments, written only as system. */
export function isReservedAnnotationNamespace(namespace: string): boolean {
  return namespace.trim().toLowerCase().startsWith("xmatrix.");
}

/** Maximum steps stored in one committed work activity entry. */
export const WORK_ACTIVITY_MAX_STEPS = 50;
const WORK_STEP_TOOL_MAX_CHARS = 80;
const WORK_STEP_DETAIL_MAX_CHARS = 160;
/** Maximum sanitized diff characters stored on one committed work step. */
export const WORK_STEP_DIFF_MAX_CHARS = 4_000;
/** Maximum total sanitized diff characters across all steps in one committed work entry. */
export const WORK_ACTIVITY_MAX_TOTAL_DIFF_CHARS = 24_000;

/** One sanitized tool step recorded in a committed work activity entry. */
export interface WorkActivityStep {
  tool: string;
  detail?: string;
  diff?: string;
  at: string;
}

/**
 * A fact a Run's runtime observed about its own work. A runtime's plan
 * (`kind: "plan"`) is retired: newer models keep track of multi-step work
 * without a written checklist, so it is no fact every Run has. Entries
 * already stored keep their provenance and their stored line.
 */
export type ChannelActivity =
  | {
      kind: "pull_request";
      /** `owner/name`, derived from the URL. */
      repository: string;
      number: number;
      url: string;
    }
  | {
      kind: "work";
      startedAt: string;
      endedAt: string;
      steps: WorkActivityStep[];
      /** Present while the Agent is still running this work stretch; omitted once finished. */
      inProgress?: true;
      /** Stable logical evaluation cycle id shared across multi-turn edits of the same block. */
      evaluationId?: string;
      /** Stable per-turn id for idempotent checkpoint updates and Monoid turn folding. */
      turnId?: string;
      /** Explicit causal host block id created or edited by this evaluation (absent on no-op turns). */
      subjectBlockId?: string;
    };

const PULL_REQUEST_URL =
  /^https:\/\/github\.com\/([A-Za-z0-9](?:[A-Za-z0-9-]{0,38}))\/([A-Za-z0-9._-]{1,100})\/pull\/([1-9][0-9]{0,8})$/u;
// Disallows ASCII/Unicode control characters in single-line activity fields.
const CONTROL_CHAR = /\p{Cc}/u;
// Allows LF (\n) and TAB (\t) inside multi-line diffs while refusing CR, NUL and other controls.
// eslint-disable-next-line no-control-regex -- explicitly guards against disallowed control chars in wire diffs.
const DISALLOWED_DIFF_CONTROL_CHAR = /[\u0000-\u0008\u000B-\u001F\u007F-\u009F]/u;

export class ChannelActivityInvalid extends Error {
  constructor(readonly reason: string) {
    super(`Channel activity is invalid: ${reason}`);
    this.name = "ChannelActivityInvalid";
  }
}

function record(value: unknown, reason: string): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new ChannelActivityInvalid(reason);
  return value as Record<string, unknown>;
}

function onlyKeys(value: Record<string, unknown>, allowed: readonly string[], reason: string): void {
  if (Object.keys(value).some((key) => !allowed.includes(key))) throw new ChannelActivityInvalid(reason);
}

function singleLineText(value: unknown, maxChars: number, reason: string): string {
  if (typeof value !== "string" || value.length === 0 || value.trim() !== value ||
      [...value].length > maxChars || CONTROL_CHAR.test(value)) {
    throw new ChannelActivityInvalid(reason);
  }
  return value;
}

/** Whether `value` is a non-empty bounded multi-line diff without disallowed control characters. */
export function isBoundedMultiLineDiff(value: unknown, maxChars: number): value is string {
  return typeof value === "string" && value.trim().length > 0 &&
    [...value].length <= maxChars && !DISALLOWED_DIFF_CONTROL_CHAR.test(value);
}

function multiLineDiffText(value: unknown, maxChars: number, reason: string): string {
  if (!isBoundedMultiLineDiff(value, maxChars)) {
    throw new ChannelActivityInvalid(reason);
  }
  return value;
}

function workStep(value: unknown): WorkActivityStep {
  const step = record(value, "work_step");
  onlyKeys(step, ["tool", "detail", "diff", "at"], "work_step_fields");
  const tool = singleLineText(step.tool, WORK_STEP_TOOL_MAX_CHARS, "work_step_tool");
  const detail = step.detail === undefined
    ? undefined
    : singleLineText(step.detail, WORK_STEP_DETAIL_MAX_CHARS, "work_step_detail");
  const diff = step.diff === undefined
    ? undefined
    : multiLineDiffText(step.diff, WORK_STEP_DIFF_MAX_CHARS, "work_step_diff");
  if (rfc3339TimestampEpochNanoseconds(step.at) === undefined) {
    throw new ChannelActivityInvalid("work_step_at");
  }
  return {
    tool,
    ...(detail !== undefined ? { detail } : {}),
    ...(diff !== undefined ? { diff } : {}),
    at: step.at as string,
  };
}

/**
 * The canonical form of one activity report, or ChannelActivityInvalid.
 * Unknown keys, kinds and statuses are refused rather than dropped, so a
 * report the Hub stores always reads back exactly as it was validated.
 */
export function normalizeChannelActivity(value: unknown): ChannelActivity {
  const input = record(value, "activity");
  if (input.kind === "plan") throw new ChannelActivityInvalid("plan_retired");
  if (input.kind === "pull_request") {
    onlyKeys(input, ["kind", "repository", "number", "url"], "pull_request_fields");
    const match = typeof input.url === "string" ? PULL_REQUEST_URL.exec(input.url) : null;
    if (!match) throw new ChannelActivityInvalid("pull_request_url");
    const repository = `${match[1]}/${match[2]}`;
    const number = Number(match[3]);
    if ((input.repository !== undefined && input.repository !== repository) ||
        (input.number !== undefined && input.number !== number)) {
      throw new ChannelActivityInvalid("pull_request_mismatch");
    }
    return { kind: "pull_request", repository, number, url: input.url as string };
  }
  if (input.kind === "work") {
    onlyKeys(
      input,
      ["kind", "startedAt", "endedAt", "steps", "inProgress", "evaluationId", "turnId", "subjectBlockId"],
      "work_fields",
    );
    if (input.inProgress !== undefined && input.inProgress !== true) {
      throw new ChannelActivityInvalid("work_in_progress");
    }
    const evaluationId = input.evaluationId === undefined
      ? undefined
      : singleLineText(input.evaluationId, 300, "work_evaluation_id");
    const turnId = input.turnId === undefined
      ? undefined
      : singleLineText(input.turnId, 300, "work_turn_id");
    const subjectBlockId = input.subjectBlockId === undefined
      ? undefined
      : singleLineText(input.subjectBlockId, 300, "work_subject_block_id");
    const startedNs = rfc3339TimestampEpochNanoseconds(input.startedAt);
    const endedNs = rfc3339TimestampEpochNanoseconds(input.endedAt);
    if (startedNs === undefined || endedNs === undefined || endedNs < startedNs) {
      throw new ChannelActivityInvalid("work_timestamps");
    }
    if (!Array.isArray(input.steps) || input.steps.length > WORK_ACTIVITY_MAX_STEPS) {
      throw new ChannelActivityInvalid("work_steps");
    }
    const steps = input.steps.map(workStep);
    let totalDiffChars = 0;
    for (const step of steps) {
      if (step.diff !== undefined) {
        const stepLen = [...step.diff].length;
        if (!activityWorkDiffAdmits(stepLen, totalDiffChars, WORK_STEP_DIFF_MAX_CHARS, WORK_ACTIVITY_MAX_TOTAL_DIFF_CHARS)) {
          throw new ChannelActivityInvalid("work_diff_budget");
        }
        totalDiffChars += stepLen;
      }
    }
    return {
      kind: "work",
      startedAt: input.startedAt as string,
      endedAt: input.endedAt as string,
      steps,
      ...(input.inProgress === true ? { inProgress: true as const } : {}),
      ...(evaluationId !== undefined ? { evaluationId } : {}),
      ...(turnId !== undefined ? { turnId } : {}),
      ...(subjectBlockId !== undefined ? { subjectBlockId } : {}),
    };
  }
  throw new ChannelActivityInvalid("kind");
}

function formatWorkDuration(startedAt: string, endedAt: string): string {
  const startedNs = rfc3339TimestampEpochNanoseconds(startedAt);
  const endedNs = rfc3339TimestampEpochNanoseconds(endedAt);
  if (startedNs === undefined || endedNs === undefined || endedNs <= startedNs) return "1s";
  const totalSeconds = Math.max(1, Math.round(Number((endedNs - startedNs) / 1_000_000n) / 1000));
  if (totalSeconds < 60) return `${totalSeconds}s`;
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return seconds === 0 ? `${minutes}m` : `${minutes}m ${seconds}s`;
}

function workModifiedFileCount(steps: readonly WorkActivityStep[]): number {
  const paths = new Set<string>();
  let unnamed = 0;
  for (const step of steps) {
    if (!step.diff) continue;
    if (step.detail) paths.add(step.detail);
    else unnamed += 1;
  }
  return paths.size + unnamed;
}

/**
 * The plain-text line stored as the entry's body, for clients that do not
 * render activity. It never carries an address: an activity entry must not
 * be read as a mention, a summon or a command by anything that scans bodies.
 */
export function channelActivityLine(activity: ChannelActivity): string {
  const line = activity.kind === "pull_request"
    ? `↗ Opened pull request ${activity.repository}#${activity.number}`
    : (() => {
        const duration = formatWorkDuration(activity.startedAt, activity.endedAt);
        const count = activity.steps.length;
        if (count === 0) return `Worked for ${duration}`;
        const files = workModifiedFileCount(activity.steps);
        const filePart = files > 0 ? ` · ${files} ${files === 1 ? "file" : "files"}` : "";
        return `Worked for ${duration} · ${count} ${count === 1 ? "action" : "actions"}${filePart}`;
      })();
  return line.replace(/[@＠]/gu, "");
}

/** Whether a message is a committed runtime work summary (`kind: "work"`). */
export function isWorkActivity(metadata: unknown): boolean {
  return channelActivityOf(metadata)?.kind === "work";
}

/**
 * Whether an entry is a runtime plan stored before plans were retired: still
 * activity (context, never unread), but no fact a reader is shown.
 */
export function isRetiredPlanActivity(metadata: unknown): boolean {
  if (!isChannelActivity(metadata)) return false;
  const activity = (metadata as Record<string, unknown>).xmatrixActivity;
  return Boolean(activity) && typeof activity === "object" && (activity as Record<string, unknown>).kind === "plan";
}

/** The activity an entry carries, when its metadata is a well-formed activity entry. */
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

/** The payloads of the Hub's own annotations in `namespace`; no other author counts. */
function hubJudgments(annotations: unknown, namespace: string): Record<string, unknown>[] {
  if (!Array.isArray(annotations)) return [];
  return annotations.flatMap((entry) => {
    const annotation = entry && typeof entry === "object" ? entry as Record<string, unknown> : undefined;
    if (annotation?.namespace !== namespace || annotation.authorUserId !== SYSTEM_ANNOTATION_AUTHOR) return [];
    return [annotation.payload && typeof annotation.payload === "object" ? annotation.payload as Record<string, unknown> : {}];
  });
}

export type TurnInterruptReceiptStatus = "interrupted" | "idle" | "unsupported" | "error" | "no_instance";

export interface CommandResultTurnInterruptOutcome {
  status: TurnInterruptReceiptStatus;
  instanceId?: string;
  mentionTarget?: string;
}

const VALID_TURN_INTERRUPT_STATUSES = new Set<TurnInterruptReceiptStatus>([
  "interrupted", "idle", "unsupported", "error", "no_instance",
]);

function parseCommandResultTurnInterruptOutcomes(raw: unknown): CommandResultTurnInterruptOutcome[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const parsed: CommandResultTurnInterruptOutcome[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object" || Array.isArray(item)) continue;
    const entry = item as Record<string, unknown>;
    if (typeof entry.status !== "string" || !VALID_TURN_INTERRUPT_STATUSES.has(entry.status as TurnInterruptReceiptStatus)) {
      continue;
    }
    const instanceId = typeof entry.instanceId === "string" ? entry.instanceId.trim() : "";
    const mentionTarget = typeof entry.mentionTarget === "string" ? entry.mentionTarget.trim() : "";
    parsed.push({
      status: entry.status as TurnInterruptReceiptStatus,
      ...(instanceId && instanceId.length <= 200 ? { instanceId } : {}),
      ...(mentionTarget && mentionTarget.length <= 200 ? { mentionTarget } : {}),
    });
  }
  return parsed.length > 0 ? parsed : undefined;
}

/** One thing the Hub said about a command, in its own words. */
export interface CommandResultNote {
  /** The annotation that holds it: one note per fact, written once. */
  id: string;
  text: string;
  at: string;
  /** A stop that fenced no Run: this note is its whole answer. */
  stopOutcome?: "stopped" | "not_stopped";
  /** Structured per-instance outcomes for a `:interrupt` / `/interrupt` command receipt. */
  outcomes?: CommandResultTurnInterruptOutcome[];
  /** The Run the note is about, so the chip of the summon that started it shows it. */
  runId?: string;
  /** The stable reason code of a refusal, so a client words it in the reader's language
   * and keeps the code in Details instead of reading it out of `text`. */
  code?: string;
  /** Structured Norn request resolution (selected options + Human/AI attribution). */
  nornResolution?: NornRequestResolution;
  /** True when a newer update cleared a previously recorded diagnostic note (e.g. fixed `norn-start` refusal). */
  cleared?: boolean;
}

/** One connector execution receipt owned directly by its source invocation message. */
export interface CommandResultConnectorReceipt {
  /** Stable receipt id (`connectorReceiptMessageId(executionMessageId, appId)`), also the private-result lookup key. */
  id: string;
  /** App connector provider id (`sentry`, `googlesearchconsole`, `stripe`, ...). */
  appId: string;
  /** Human-readable provider display name (`Sentry`, `Google Search Console`, ...). */
  appName: string;
  /** Structured receipt body (`App connector command status:\n- ...`) parsed by `parseConnectorReceipt`. */
  body: string;
  /** ISO timestamp when recorded. */
  at: string;
  /** Present when private visibility masked `body`; authorizes the Human owner to reveal via `/connector-results/query`. */
  privateOwnerUserId?: string;
  /** Structured remedy fixes when a human can reconnect or supply credentials directly from the invocation cell. */
  fixes?: ConnectorReceiptFix[];
}

/** One live Instance whose running turn this message's `@` interrupted. */
export interface CommandResultInterrupt {
  instanceId: string;
  agentName: string;
  channelInstanceId?: string;
  at: string;
}

/** One existing Agent Instance reused by a `reuse:` / `@target?` summon instead of launching a new one. */
export interface CommandResultReusedInstance {
  sourceMention: string;
  instanceId: string;
  agentName: string;
  harness?: string;
  channelInstanceId?: string;
  mode: "live" | "resting";
  at: string;
}

/**
 * What a command came to, recorded on the message that wrote it rather than
 * posted as another message: the answer belongs to the command, and a reader
 * finds it there (docs/design/message-interaction-protocol.md).
 */
export interface CommandResult {
  /** Live updates to a runtime failure. Preserve its immutable action source. */
  problem?: { count: number; references?: string[]; retryId?: string };
  /** `/model` and `/effort`: one outcome per statement, in statement order. */
  controls?: import("./agent-control-command.js").AgentControlOutcomeRecord[];
  notes?: CommandResultNote[];
  /** Live Instances whose running turn this message's `@` interrupted. */
  interrupts?: CommandResultInterrupt[];
  /** App connector command receipts owned by this invocation message. */
  connectorReceipts?: CommandResultConnectorReceipt[];
  /** Existing Instances reused by a `reuse:idle` / `reuse:any` / `@target?` summon. */
  reusedInstances?: CommandResultReusedInstance[];
}

/** The merged result the Hub recorded for this message's command, if any. */
export function commandResultOf(annotations: unknown): CommandResult | undefined {
  if (!Array.isArray(annotations)) return undefined;
  let result: CommandResult = {};
  for (const entry of annotations) {
    const annotation = entry && typeof entry === "object" ? entry as Record<string, unknown> : undefined;
    if (annotation?.namespace !== COMMAND_RESULT_ANNOTATION_NAMESPACE ||
        annotation.authorUserId !== SYSTEM_ANNOTATION_AUTHOR) continue;
    result = mergeCommandResult(result,
      typeof annotation.id === "string" ? annotation.id : "", annotation.payload);
  }
  return result.problem || result.controls || result.notes?.length || result.interrupts?.length || result.connectorReceipts?.length || result.reusedInstances?.length
    ? result : undefined;
}

/**
 * Join the facts two reads know about one command. Each note has its annotation's
 * identity and recording time: partial or out-of-order snapshots cannot remove
 * another Run's result or restore an older wording of the same fact. Controls
 * are the command's single statement-ordered answer; a notes-only read retains it.
 */
export function mergeCommandResults(held: CommandResult | undefined, incoming: CommandResult): CommandResult {
  const result = { ...held, ...incoming };
  if (held?.problem && incoming.problem) {
    const later = incoming.problem.count >= held.problem.count ? incoming.problem : held.problem;
    const retryId = held.problem.retryId ?? incoming.problem.retryId;
    result.problem = { ...later, ...(retryId ? { retryId } : {}) };
  }
  if (held?.notes || incoming.notes) {
    const notes = new Map<string, CommandResultNote>();
    for (const note of [...(held?.notes ?? []), ...(incoming.notes ?? [])]) {
      const prior = notes.get(note.id);
      if (!prior || note.at >= prior.at) notes.set(note.id, note);
    }
    result.notes = [...notes.values()].sort((a, b) => a.at.localeCompare(b.at) || a.id.localeCompare(b.id));
  }
  if (held?.interrupts || incoming.interrupts) {
    const interrupts = new Map<string, CommandResultInterrupt>();
    for (const item of [...(held?.interrupts ?? []), ...(incoming.interrupts ?? [])]) {
      const prior = interrupts.get(item.instanceId);
      if (!prior || item.at >= prior.at) interrupts.set(item.instanceId, item);
    }
    result.interrupts = [...interrupts.values()]
      .sort((a, b) => a.at.localeCompare(b.at) || a.instanceId.localeCompare(b.instanceId));
  }
  if (held?.connectorReceipts || incoming.connectorReceipts) {
    const receipts = new Map<string, CommandResultConnectorReceipt>();
    for (const item of [...(held?.connectorReceipts ?? []), ...(incoming.connectorReceipts ?? [])]) {
      const prior = receipts.get(item.id);
      if (!prior || item.at >= prior.at) receipts.set(item.id, item);
    }
    result.connectorReceipts = [...receipts.values()]
      .sort((a, b) => a.at.localeCompare(b.at) || a.id.localeCompare(b.id));
  }
  if (held?.reusedInstances || incoming.reusedInstances) {
    const reused = new Map<string, CommandResultReusedInstance>();
    for (const item of [...(held?.reusedInstances ?? []), ...(incoming.reusedInstances ?? [])]) {
      const key = `${item.sourceMention}\0${item.instanceId}`;
      const prior = reused.get(key);
      if (!prior || item.at >= prior.at) reused.set(key, item);
    }
    result.reusedInstances = [...reused.values()]
      .sort((a, b) => a.at.localeCompare(b.at) || a.instanceId.localeCompare(b.instanceId));
  }
  return result;
}

function parseCommandResultConnectorReceipt(raw: unknown): CommandResultConnectorReceipt | undefined {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return undefined;
  const entry = raw as Record<string, unknown>;
  const id = typeof entry.id === "string" ? entry.id.trim() : "";
  const appId = typeof entry.appId === "string" ? entry.appId.trim() : "";
  const appName = typeof entry.appName === "string" ? entry.appName.trim() : "";
  const body = typeof entry.body === "string" ? entry.body : "";
  const at = typeof entry.at === "string" ? entry.at.trim() : "";
  if (!id || id.length > 240 || !appId || appId.length > 80 || !appName || appName.length > 160 || !body || !at) {
    return undefined;
  }
  const privateOwnerUserId = typeof entry.privateOwnerUserId === "string" && entry.privateOwnerUserId.trim().length > 0
    && entry.privateOwnerUserId.trim().length <= 200
    ? entry.privateOwnerUserId.trim() : undefined;
  const fixes = Array.isArray(entry.fixes)
    ? connectorReceiptFixesOf({ [CONNECTOR_RECEIPT_FIXES_KEY]: entry.fixes })
    : [];
  return {
    id,
    appId,
    appName,
    body,
    at,
    ...(privateOwnerUserId ? { privateOwnerUserId } : {}),
    ...(fixes.length ? { fixes } : {}),
  };
}

/** `result` with one recorded command-result annotation applied, as a client
 * applies the live event and the Hub applies its stored annotations. */
export function mergeCommandResult(result: CommandResult | undefined, annotationId: string, payload: unknown): CommandResult {
  const value = payload && typeof payload === "object" && !Array.isArray(payload) ? payload as Record<string, unknown> : {};
  const next: CommandResult = {};
  const problem = value.problem && typeof value.problem === "object" ? value.problem as Record<string, unknown> : undefined;
  if (problem && typeof problem.count === "number" && Number.isSafeInteger(problem.count) && problem.count > 0) {
    next.problem = { count: problem.count,
      ...(Array.isArray(problem.references) ? { references: problem.references.slice(-16)
        .filter((id): id is string => typeof id === "string" && id.length <= 200) } : {}),
      ...(typeof problem.retryId === "string" && /^[a-f0-9]{64}$/u.test(problem.retryId) ? { retryId: problem.retryId } : {}) };
  }
  if (Array.isArray(value.controls) && value.controls.every((item) =>
    item && typeof item === "object" && typeof (item as { status?: unknown }).status === "string")) {
    next.controls = value.controls as NonNullable<CommandResult["controls"]>;
  }
  const note = value.note && typeof value.note === "object" ? value.note as Record<string, unknown> : undefined;
  if (annotationId && note && typeof note.at === "string" && ((typeof note.text === "string" && note.text) || note.cleared === true)) {
    const stopOutcome: CommandResultNote["stopOutcome"] =
      note.stopOutcome === "stopped" || note.stopOutcome === "not_stopped" ? note.stopOutcome : undefined;
    const outcomes = parseCommandResultTurnInterruptOutcomes(note.outcomes);
    const nornResolution = parseNornRequestResolution(note.nornResolution);
    const cleared = note.cleared === true;
    next.notes = [{
      id: annotationId,
      text: cleared ? "" : String(note.text),
      at: note.at,
      ...(stopOutcome ? { stopOutcome } : {}),
      ...(outcomes ? { outcomes } : {}),
      ...(typeof note.runId === "string" && note.runId && note.runId.length <= 200 ? { runId: note.runId } : {}),
      ...(typeof note.code === "string" && /^[a-z][a-z0-9_]{0,79}$/u.test(note.code) ? { code: note.code } : {}),
      ...(nornResolution ? { nornResolution } : {}),
      ...(cleared ? { cleared: true } : {}),
    }];
  }
  if (Array.isArray(value.interrupts)) {
    const interrupts: CommandResultInterrupt[] = [];
    for (const raw of value.interrupts) {
      if (!raw || typeof raw !== "object" || Array.isArray(raw)) continue;
      const entry = raw as Record<string, unknown>;
      const instanceId = typeof entry.instanceId === "string" ? entry.instanceId.trim() : "";
      const agentName = typeof entry.agentName === "string" ? entry.agentName.trim() : "";
      const at = typeof entry.at === "string" ? entry.at.trim() : "";
      const ordinal = typeof entry.channelInstanceId === "string" ? entry.channelInstanceId.trim() : "";
      if (!instanceId || instanceId.length > 200 || !agentName || agentName.length > 160 || !at) continue;
      interrupts.push({
        instanceId,
        agentName,
        ...(ordinal && /^[1-9]\d*$/u.test(ordinal) ? { channelInstanceId: ordinal } : {}),
        at,
      });
    }
    if (interrupts.length) next.interrupts = interrupts;
  }
  const singleReceipt = parseCommandResultConnectorReceipt(value.connectorReceipt);
  const receiptList = Array.isArray(value.connectorReceipts)
    ? value.connectorReceipts.map(parseCommandResultConnectorReceipt).filter((item): item is CommandResultConnectorReceipt => Boolean(item))
    : [];
  const combinedReceipts = singleReceipt ? [singleReceipt, ...receiptList] : receiptList;
  if (combinedReceipts.length) next.connectorReceipts = combinedReceipts;
  if (Array.isArray(value.reusedInstances)) {
    const reusedInstances: CommandResultReusedInstance[] = [];
    for (const raw of value.reusedInstances) {
      if (!raw || typeof raw !== "object" || Array.isArray(raw)) continue;
      const entry = raw as Record<string, unknown>;
      const sourceMention = typeof entry.sourceMention === "string" ? entry.sourceMention.trim() : "";
      const instanceId = typeof entry.instanceId === "string" ? entry.instanceId.trim() : "";
      const agentName = typeof entry.agentName === "string" ? entry.agentName.trim() : "";
      const at = typeof entry.at === "string" ? entry.at.trim() : "";
      const mode = entry.mode === "live" || entry.mode === "resting" ? entry.mode : undefined;
      const harness = typeof entry.harness === "string" && entry.harness.trim().length > 0 && entry.harness.trim().length <= 80
        ? entry.harness.trim() : undefined;
      const ordinal = typeof entry.channelInstanceId === "string" ? entry.channelInstanceId.trim()
        : typeof entry.channelInstanceId === "number" && Number.isSafeInteger(entry.channelInstanceId) && entry.channelInstanceId >= 1
          ? String(entry.channelInstanceId) : "";
      if (!sourceMention || sourceMention.length > 400 || !instanceId || instanceId.length > 200 ||
          !agentName || agentName.length > 160 || !at || !mode) continue;
      reusedInstances.push({
        sourceMention,
        instanceId,
        agentName,
        ...(harness ? { harness } : {}),
        ...(ordinal && /^[1-9]\d*$/u.test(ordinal) ? { channelInstanceId: ordinal } : {}),
        mode,
        at,
      });
    }
    if (reusedInstances.length) next.reusedInstances = reusedInstances;
  }
  return mergeCommandResults(result, next);
}

/** How a questionnaire card was settled, as the Hub recorded it. */
export interface QuestionnaireState {
  state: "answered" | "cancelled";
  /** Why a cancelled card closed, when the harness turn was interrupted. */
  reason?: "interrupted";
  /** What the person picked or typed, per question id, when answered. */
  answers?: Record<string, string[]>;
}

/** The card's settled state from the Hub's own annotation; absent while it is open. */
export function questionnaireStateOf(annotations: unknown): QuestionnaireState | undefined {
  for (const payload of hubJudgments(annotations, QUESTIONNAIRE_STATE_ANNOTATION_NAMESPACE)) {
    if (payload.state !== "answered" && payload.state !== "cancelled") continue;
    const reason = payload.state === "cancelled" && payload.reason === "interrupted" ? "interrupted" as const : undefined;
    const answers = payload.answers && typeof payload.answers === "object" && !Array.isArray(payload.answers)
      ? Object.fromEntries(Object.entries(payload.answers as Record<string, unknown>).map(([id, values]) =>
        [id, Array.isArray(values) ? values.filter((value): value is string => typeof value === "string") : []]))
      : undefined;
    return { state: payload.state, ...(reason ? { reason } : {}), ...(answers ? { answers } : {}) };
  }
  return undefined;
}

/** Message metadata keys only the Hub writes. Caller-supplied metadata drops them. */
export function isReservedMessageMetadataKey(key: string): boolean {
  return /^xmatrix/iu.test(key) || key === "crossChannelReply" || key === "appMentions" || key === "nornRequest";
}

/** Caller-supplied message metadata without the keys only the Hub may write. */
export function callerMessageMetadata(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  return Object.fromEntries(
    Object.entries(value as Record<string, unknown>).filter(([key]) => !isReservedMessageMetadataKey(key)),
  );
}
