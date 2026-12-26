import {
  chClassifyTimestampBucket,
  chEarliestPositionCursorIndex,
  chHistoryPageProvesSequenceHead,
  chPickPositionCursor,
  chPlanEditedHistoryMessage,
  chPlanWithHeldJudgments,
  chResolveAppliedChannelHasOlder,
  chResolveEffectivePresentedHead,
  chResolveIncrementalCatchUpWatermark,
  chSamePositionCursor,
} from "#mbt/cache_history_models";
import {
  historyCanApplyEdit,
  historyMergeRecallWinner,
  historyPlanCompaction,
} from "@xmatrix/core-mbt";
import {
  compareBlockOrder,
  effectiveBlockPosition,
  isValidMessagePosition,
  mergeCommandResult,
  mergeCommandResults,
  QUESTIONNAIRE_STATE_ANNOTATION_NAMESPACE,
  questionnaireStateOf,
  SYSTEM_ANNOTATION_AUTHOR,
  type CommandResult,
  type QuestionnaireState,
} from "@xmatrix/protocol";
import { historyRowOutranks } from "./channel-history-warmup";
import { dateTimeFormat, formatInstant, formatZonedDateTime } from "./time-display";
import { isSameHumanEditor, type CoEditActorIdentity } from "./coedit-inline-trace";

type SequencedHistoryEntry = {
  sequence?: number;
  position?: string;
  parentMessageId?: string;
  afterMessageId?: string;
};

type ChannelHistoryLike = SequencedHistoryEntry & {
  messageId: string;
  channelId?: string;
  sentAt: string;
  movedAt?: string;
  movedBy?: unknown;
  commandResult?: CommandResult;
  questionnaireState?: QuestionnaireState;
  recalledAt?: string | null;
  deletedAt?: string | null;
};

function placementOf(message: ChannelHistoryLike) {
  const { position, parentMessageId, afterMessageId, movedAt, movedBy } = message;
  return { position, parentMessageId, afterMessageId, movedAt, movedBy };
}

export function formatMessageDateTime(
  value: string,
  locale?: Intl.LocalesArgument,
  timeZone?: string,
): string {
  return formatZonedDateTime(value, locale, timeZone);
}

export function formatMessageTimestamp(
  value: string,
  referenceTime: Date = new Date(),
  locale?: Intl.LocalesArgument,
  timeZone?: string,
): string {
  const date = new Date(value);
  const messageDay = messageCalendarDate(date, timeZone);
  const referenceDay = messageCalendarDate(referenceTime, timeZone);
  if (!messageDay || !referenceDay) return value;

  const bucket = chClassifyTimestampBucket(
    messageDay.year,
    messageDay.month,
    messageDay.day,
    referenceDay.year,
    referenceDay.month,
    referenceDay.day,
  );
  const timeOptions: Intl.DateTimeFormatOptions = {
    hour: "numeric",
    minute: "2-digit",
    timeZone,
  };
  if (bucket === "today") return formatInstant(value, locale, timeOptions);
  if (bucket === "yesterday") {
    const relativeDay = new Intl.RelativeTimeFormat(locale, { numeric: "auto" }).format(-1, "day");
    return `${capitalizeLabel(relativeDay, locale)} ${formatInstant(value, locale, timeOptions)}`;
  }
  if (bucket === "within_week") {
    return formatInstant(value, locale, { weekday: "short", ...timeOptions });
  }
  return formatInstant(value, locale, {
    ...(bucket === "same_year" ? {} : { year: "numeric" }),
    month: "numeric",
    day: "numeric",
    ...timeOptions,
  });
}

export function formatMessageClockTime(
  value: string,
  locale?: Intl.LocalesArgument,
  timeZone?: string,
): string {
  if (!Number.isFinite(new Date(value).getTime())) return value;
  return formatInstant(value, locale, { hour: "numeric", minute: "2-digit", timeZone });
}

function capitalizeLabel(value: string, locale?: Intl.LocalesArgument): string {
  const [first, ...rest] = Array.from(value);
  return first ? `${first.toLocaleUpperCase(locale)}${rest.join("")}` : value;
}

type MessageCalendarDate = {
  year: number;
  month: number;
  day: number;
};

function messageCalendarDate(value: Date, timeZone?: string): MessageCalendarDate | null {
  if (!Number.isFinite(value.getTime())) return null;
  if (!timeZone) {
    return {
      year: value.getFullYear(),
      month: value.getMonth() + 1,
      day: value.getDate(),
    };
  }
  const parts = dateTimeFormat("en-US", {
    year: "numeric",
    month: "numeric",
    day: "numeric",
    timeZone,
  }).formatToParts(value);
  const partNumber = (type: Intl.DateTimeFormatPartTypes) =>
    Number(parts.find((part) => part.type === type)?.value);
  const year = partNumber("year");
  const month = partNumber("month");
  const day = partNumber("day");
  return year && month && day ? { year, month, day } : null;
}

export function filterHistoryForChannel<T extends ChannelHistoryLike>(
  channelId: string,
  messages: T[],
): T[] {
  return messages.filter((message) => message.channelId === channelId);
}

export function compareHistoryOrder(
  a: { messageId?: string; id?: string; position?: string; sequence?: number; sentAt: string; writing?: boolean },
  b: { messageId?: string; id?: string; position?: string; sequence?: number; sentAt: string; writing?: boolean },
): number {
  return compareBlockOrder(a, b);
}

export function sortChannelHistory<T extends ChannelHistoryLike>(messages: T[]): T[] {
  return [...messages].sort(compareHistoryOrder);
}

export interface HistoryPositionCursor {
  readonly beforePosition: string;
  readonly beforeMessageId?: string;
}

export function samePositionCursor(
  left: HistoryPositionCursor | undefined,
  right: HistoryPositionCursor | undefined,
): boolean {
  if (left === right) return true;
  return chSamePositionCursor(
    left !== undefined,
    left?.beforePosition ?? "",
    left?.beforeMessageId !== undefined,
    left?.beforeMessageId ?? "",
    right !== undefined,
    right?.beforePosition ?? "",
    right?.beforeMessageId !== undefined,
    right?.beforeMessageId ?? "",
  );
}

export function earliestPositionCursor(
  messages: readonly Pick<ChannelHistoryLike, "messageId" | "position" | "sequence">[],
): HistoryPositionCursor | undefined {
  const validPositions: string[] = [];
  const validIds: string[] = [];
  for (const message of messages) {
    const beforePosition = effectiveBlockPosition(message);
    if (!beforePosition || !isValidMessagePosition(beforePosition)) {
      validPositions.push("");
      validIds.push("");
      continue;
    }
    validPositions.push(beforePosition);
    validIds.push(typeof message.messageId === "string" ? message.messageId.trim() : "");
  }
  const idx = chEarliestPositionCursorIndex(validPositions, validIds);
  if (idx < 0) return undefined;
  const beforePosition = validPositions[idx]!;
  const beforeMessageId = validIds[idx]!;
  return beforeMessageId ? { beforePosition, beforeMessageId } : { beforePosition };
}

function pickPositionCursor(
  left: HistoryPositionCursor | undefined,
  right: HistoryPositionCursor | undefined,
  sign: -1 | 1,
): HistoryPositionCursor | undefined {
  const choice = chPickPositionCursor(
    left !== undefined,
    left?.beforePosition ?? "",
    left?.beforeMessageId ?? "",
    right !== undefined,
    right?.beforePosition ?? "",
    right?.beforeMessageId ?? "",
    sign,
  );
  return choice === 1 ? left : choice === 2 ? right : undefined;
}

export function earlierPositionCursor(
  left: HistoryPositionCursor | undefined,
  right: HistoryPositionCursor | undefined,
): HistoryPositionCursor | undefined {
  return pickPositionCursor(left, right, -1);
}

export function laterPositionCursor(
  left: HistoryPositionCursor | undefined,
  right: HistoryPositionCursor | undefined,
): HistoryPositionCursor | undefined {
  return pickPositionCursor(left, right, 1);
}

export function historyPageProvesSequenceHead(input: {
  readonly hasMore: boolean;
  readonly afterSequence?: number;
  readonly beforeSequence?: number;
  readonly beforePosition?: string;
  readonly before?: string;
}): boolean {
  return chHistoryPageProvesSequenceHead(
    input.hasMore,
    input.afterSequence !== undefined,
    input.beforeSequence !== undefined,
    input.beforePosition !== undefined,
    input.before !== undefined,
  );
}

export function resolveEffectivePresentedHead(
  presentedHead: number,
  confirmedSequenceHead: number | undefined,
): number {
  return chResolveEffectivePresentedHead(
    presentedHead,
    confirmedSequenceHead !== undefined,
    confirmedSequenceHead ?? 0,
  );
}

export function resolveIncrementalCatchUpWatermark(input: {
  readonly confirmedHead?: number;
  readonly manifestGap?: number;
  readonly sparseTail?: boolean;
  readonly forceRefresh?: boolean;
  readonly tailContiguous?: boolean;
}): number | undefined {
  const res = chResolveIncrementalCatchUpWatermark(
    typeof input.confirmedHead === "number",
    typeof input.confirmedHead === "number" ? input.confirmedHead : 0,
    typeof input.manifestGap === "number",
    typeof input.manifestGap === "number" ? input.manifestGap : 0,
    Boolean(input.sparseTail),
    Boolean(input.forceRefresh),
    Boolean(input.tailContiguous),
  );
  return res.valid ? res.value : undefined;
}

export function commandResultHistoryMessage<
  T extends ChannelHistoryLike & {
    recalledAt?: string;
    commandResult?: CommandResult;
    questionnaireState?: QuestionnaireState;
  },
>(messages: readonly T[], metadata: Record<string, unknown> | undefined): T | undefined {
  const messageId = metadata?.messageId;
  const annotationId = metadata?.annotationId;
  if (typeof messageId !== "string" || typeof annotationId !== "string" || !messageId || !annotationId) return undefined;
  const held = messages.find((message) => message.messageId === messageId);
  if (!held || held.recalledAt || held.deletedAt) return undefined;
  if (
    metadata?.namespace === QUESTIONNAIRE_STATE_ANNOTATION_NAMESPACE ||
    annotationId.startsWith("questionnaire:")
  ) {
    const state = questionnaireStateOf([{
      namespace: QUESTIONNAIRE_STATE_ANNOTATION_NAMESPACE,
      authorUserId: SYSTEM_ANNOTATION_AUTHOR,
      payload: metadata?.payload,
    }]);
    return state ? { ...held, questionnaireState: held.questionnaireState ?? state } : undefined;
  }
  return { ...held, commandResult: mergeCommandResult(held.commandResult, annotationId, metadata?.payload) };
}

export function editedHistoryMessage<
  T extends ChannelHistoryLike & {
    body?: string;
    previousBody?: string;
    editedAt?: string;
    editedBy?: CoEditActorIdentity;
    recalledAt?: string;
    entityVersion?: number;
  },
>(
  messages: readonly T[],
  edit: T,
): T | undefined {
  const held = messages.find((message) => message.messageId === edit.messageId);
  if (!held) return undefined;
  const isMoveCandidate = Boolean(edit.movedAt && (edit.movedAt !== held.movedAt || edit.editedAt === held.editedAt));
  const timestamp = isMoveCandidate ? edit.movedAt : edit.editedAt;
  const heldTimestamp = isMoveCandidate ? held.movedAt : held.editedAt;
  const editTimestampMs = timestamp ? Date.parse(timestamp) : Number.NaN;
  const timestampValid = Number.isFinite(editTimestampMs);
  const canApplyByTime = timestampValid && historyCanApplyEdit({
    heldRecalled: Boolean(held.recalledAt),
    editTimestampMs,
    heldEditTimestampMs: heldTimestamp ? Date.parse(heldTimestamp) : undefined,
  });

  const plan = chPlanEditedHistoryMessage(
    Boolean(held.recalledAt || held.deletedAt),
    Boolean(edit.movedAt),
    edit.movedAt ?? "",
    held.movedAt ?? "",
    edit.editedAt ?? "",
    held.editedAt ?? "",
    timestampValid,
    typeof held.entityVersion === "number",
    typeof held.entityVersion === "number" ? held.entityVersion : 0,
    typeof edit.entityVersion === "number",
    typeof edit.entityVersion === "number" ? edit.entityVersion : 0,
    canApplyByTime,
    isSameHumanEditor(held.editedBy, edit.editedBy),
    typeof held.previousBody === "string",
    held.previousBody !== edit.body,
    typeof edit.previousBody === "string",
    edit.previousBody !== edit.body,
    typeof held.body === "string",
    typeof edit.body === "string",
    held.body !== edit.body,
  );
  if (!plan.apply) return undefined;

  const previousBody = plan.previousBodyChoice === "held_prev"
    ? held.previousBody
    : plan.previousBodyChoice === "edit_prev"
      ? edit.previousBody
      : plan.previousBodyChoice === "held_body"
        ? held.body
        : undefined;
  return {
    ...held,
    ...edit,
    sentAt: held.sentAt,
    ...(previousBody !== undefined ? { previousBody } : {}),
    ...(plan.isMove ? placementOf(edit) : placementOf(held)),
  };
}

export function mergeChannelHistory<T extends ChannelHistoryLike>(
  channelId: string,
  current: T[],
  incoming: T[],
): T[] {
  const byId = new Map<string, T>();
  for (const message of filterHistoryForChannel(channelId, current)) {
    byId.set(message.messageId, message);
  }
  for (const message of filterHistoryForChannel(channelId, incoming)) {
    const held = byId.get(message.messageId);
    byId.set(message.messageId, held ? withHeldJudgments(held, message) : message);
  }
  return sortChannelHistory(Array.from(byId.values()));
}

function withHeldJudgments<T extends ChannelHistoryLike>(held: T, incoming: T): T {
  const recallWinner = historyMergeRecallWinner(
    Boolean(held.recalledAt || held.deletedAt),
    Boolean(incoming.recalledAt || incoming.deletedAt),
  );
  const incomingIsOlderEdit = recallWinner === "normal" && historyRowOutranks(held, incoming);
  const heldRec = held as Record<string, unknown>;
  const incRec = incoming as Record<string, unknown>;
  const heldAtt = heldRec.attachments;
  const incAtt = incRec.attachments;
  const heldPrevBody = (held as { previousBody?: unknown }).previousBody;
  const incPrevBody = (incoming as { previousBody?: unknown }).previousBody;
  const heldBody = (held as { body?: unknown }).body;
  const incBody = (incoming as { body?: unknown }).body;

  const plan = chPlanWithHeldJudgments(
    recallWinner,
    incomingIsOlderEdit,
    Boolean(held.movedAt),
    Boolean(incoming.movedAt),
    held.position !== undefined,
    incoming.position !== undefined,
    held.parentMessageId !== undefined,
    incoming.parentMessageId !== undefined,
    held.afterMessageId !== undefined,
    incoming.afterMessageId !== undefined,
    held.commandResult !== undefined,
    incoming.commandResult !== undefined,
    heldRec.questionnaireState !== undefined,
    incRec.questionnaireState !== undefined,
    heldRec.annotations !== undefined,
    incRec.annotations !== undefined,
    heldAtt !== undefined,
    incAtt !== undefined,
    Array.isArray(heldAtt) && heldAtt.length > 0,
    Array.isArray(incAtt) && incAtt.length === 0,
    ((incoming as { entityVersion?: number }).entityVersion ?? 0) <= ((held as { entityVersion?: number }).entityVersion ?? 0),
    typeof heldPrevBody === "string",
    incPrevBody !== undefined,
    typeof incBody === "string" && incBody === heldBody,
    heldPrevBody !== incBody,
  );
  if (plan.action === "incoming_recalled") return incoming;
  if (plan.action === "held_recalled") return held;

  let merged = incoming;
  if (plan.copyNewerContent) {
    const newerContent: Record<string, unknown> = {};
    for (const key of ["body", "editedAt", "editStart", "editedBy", "paragraphCoauthors", "previousBody", "entityVersion"] as const) {
      if (heldRec[key] !== undefined) newerContent[key] = heldRec[key];
    }
    merged = { ...merged, ...newerContent };
  }
  if (plan.copyHeldPlacement) {
    merged = { ...merged, ...placementOf(held) };
  } else if (plan.fillPosition || plan.fillParent || plan.fillAfter) {
    merged = {
      ...merged,
      ...(plan.fillPosition ? { position: held.position } : {}),
      ...(plan.fillParent ? { parentMessageId: held.parentMessageId } : {}),
      ...(plan.fillAfter ? { afterMessageId: held.afterMessageId } : {}),
    };
  }
  if (plan.mergeCommandResult && held.commandResult && merged.commandResult) {
    merged = { ...merged, commandResult: mergeCommandResults(held.commandResult, merged.commandResult) };
  }
  if (
    !plan.keepQuestionnaireState
    && !plan.keepAnnotations
    && !plan.keepCommandResult
    && !plan.keepAttachments
    && !plan.keepPreviousBody
  ) {
    return merged;
  }
  return {
    ...merged,
    ...(plan.keepQuestionnaireState ? { questionnaireState: heldRec.questionnaireState } : {}),
    ...(plan.keepAnnotations ? { annotations: heldRec.annotations } : {}),
    ...(plan.keepCommandResult ? { commandResult: heldRec.commandResult } : {}),
    ...(plan.keepAttachments ? { attachments: heldAtt } : {}),
    ...(plan.keepPreviousBody ? { previousBody: heldPrevBody } : {}),
  };
}

export function resolveAppliedChannelHasOlder(input: {
  readonly heldMessages: readonly Pick<ChannelHistoryLike, "messageId">[];
  readonly heldHasOlder: boolean | undefined;
  readonly heldOlderCursor: HistoryPositionCursor | undefined;
  readonly heldContentRevision?: number;
  readonly incomingMessages: readonly Pick<ChannelHistoryLike, "messageId" | "position" | "sequence">[];
  readonly incomingHasOlder: boolean;
  readonly incomingOlderCursor?: HistoryPositionCursor;
  readonly incomingContentRevision?: number;
}): boolean {
  const incomingCursor = input.incomingOlderCursor ?? earliestPositionCursor(input.incomingMessages);
  const boundaryId = incomingCursor?.beforeMessageId;
  return chResolveAppliedChannelHasOlder(
    input.heldHasOlder !== undefined,
    Boolean(input.heldHasOlder),
    input.incomingHasOlder,
    typeof input.heldContentRevision === "number",
    typeof input.heldContentRevision === "number" ? input.heldContentRevision : 0,
    typeof input.incomingContentRevision === "number",
    typeof input.incomingContentRevision === "number" ? input.incomingContentRevision : 0,
    input.heldOlderCursor !== undefined,
    input.heldOlderCursor?.beforePosition ?? "",
    input.heldOlderCursor?.beforeMessageId ?? "",
    Boolean(boundaryId),
    incomingCursor?.beforePosition ?? "",
    boundaryId ?? "",
    Boolean(boundaryId && input.heldMessages.some((m) => m.messageId === boundaryId)),
  );
}

export function compactChannelHistoryWindow<T extends ChannelHistoryLike>(
  channelId: string,
  messages: T[],
  hasOlderMessages: boolean,
  maxMessages: number,
): { messages: T[]; hasOlderMessages: boolean } {
  if (!Number.isSafeInteger(maxMessages) || maxMessages < 1) {
    throw new Error("invalid Channel history cache limit");
  }
  const sorted = sortChannelHistory(filterHistoryForChannel(channelId, messages));
  const plan = historyPlanCompaction({
    totalLen: sorted.length,
    hasOlder: hasOlderMessages,
    maxMessages,
    isPinned: false,
  });
  return {
    messages: sorted.slice(plan.dropCount),
    hasOlderMessages: plan.nextHasOlder,
  };
}
