import {
  historyCanApplyEdit,
  historyMergeRecallWinner,
  historyPlanCompaction,
} from "@xmatrix/core-mbt";
import {
  compareBlockOrder,
  compareMessagePosition,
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

// The Hub publishes a move (including a revert) as a complete placement.
// Omitted fields clear the previous parent, sibling anchor or fractional rank.
function placementOf(message: ChannelHistoryLike) {
  const { position, parentMessageId, afterMessageId, movedAt, movedBy } = message;
  return { position, parentMessageId, afterMessageId, movedAt, movedBy };
}

export function formatMessageDateTime(
  value: string,
  locale?: Intl.LocalesArgument,
  timeZone?: string
): string {
  /* The hover read, and the only message timestamp a reader can lift out of
     the timeline — into a screenshot, a channel message, an agent prompt. The
     compact label above stays zone-less because its neighbours share its zone;
     this one has no neighbours, so it names the zone itself. */
  return formatZonedDateTime(value, locale, timeZone);
}

export function formatMessageTimestamp(
  value: string,
  referenceTime: Date = new Date(),
  locale?: Intl.LocalesArgument,
  timeZone?: string
): string {
  const date = new Date(value);
  const messageDay = messageCalendarDate(date, timeZone);
  const referenceDay = messageCalendarDate(referenceTime, timeZone);
  if (!messageDay || !referenceDay) return value;

  const daysAgo = calendarDayNumber(referenceDay) - calendarDayNumber(messageDay);
  const timeOptions: Intl.DateTimeFormatOptions = {
    hour: "numeric",
    minute: "2-digit",
    timeZone,
  };
  if (daysAgo === 0) return formatInstant(value, locale, timeOptions);
  if (daysAgo === 1) {
    const relativeDay = new Intl.RelativeTimeFormat(locale, { numeric: "auto" }).format(-1, "day");
    return `${capitalizeLabel(relativeDay, locale)} ${formatInstant(value, locale, timeOptions)}`;
  }
  if (daysAgo > 1 && daysAgo < 7) {
    return formatInstant(value, locale, { weekday: "short", ...timeOptions });
  }

  return formatInstant(value, locale, {
    ...(messageDay.year === referenceDay.year ? {} : { year: "numeric" }),
    month: "numeric",
    day: "numeric",
    ...timeOptions,
  });
}

export function formatMessageClockTime(
  value: string,
  locale?: Intl.LocalesArgument,
  timeZone?: string
): string {
  /* A header-less row sits under a header that already says the day, and its
     gutter is one avatar wide: the clock alone fits there on one line. */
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

function calendarDayNumber(value: MessageCalendarDate): number {
  return Date.UTC(value.year, value.month - 1, value.day) / 86_400_000;
}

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
  messages: T[]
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

/**
 * Document-order cursor for `order=position` older-history pagination.
 * Matches PostgreSQL `(COALESCE(position, lpad(timeline_sequence, 19, '0')), message_id)`.
 */
export interface HistoryPositionCursor {
  readonly beforePosition: string;
  readonly beforeMessageId?: string;
}

export function samePositionCursor(
  left: HistoryPositionCursor | undefined,
  right: HistoryPositionCursor | undefined,
): boolean {
  if (left === right) return true;
  if (!left || !right) return false;
  return left.beforePosition === right.beforePosition
    && (left.beforeMessageId ?? undefined) === (right.beforeMessageId ?? undefined);
}

function comparePositionCursors(left: HistoryPositionCursor, right: HistoryPositionCursor): number {
  return compareMessagePosition(
    { position: left.beforePosition, messageId: left.beforeMessageId ?? "" },
    { position: right.beforePosition, messageId: right.beforeMessageId ?? "" },
  );
}

/**
 * Smallest valid `(effectiveBlockPosition, messageId)` among `messages`.
 * Legacy/tail rows without an explicit `position` fall back to `lpad(sequence, 19, '0')`.
 */
export function earliestPositionCursor(
  messages: readonly Pick<ChannelHistoryLike, "messageId" | "position" | "sequence">[],
): HistoryPositionCursor | undefined {
  let best: HistoryPositionCursor | undefined;
  for (const message of messages) {
    const beforePosition = effectiveBlockPosition(message);
    if (!beforePosition || !isValidMessagePosition(beforePosition)) continue;
    const messageId = typeof message.messageId === "string" ? message.messageId.trim() : "";
    const candidate: HistoryPositionCursor = messageId
      ? { beforePosition, beforeMessageId: messageId }
      : { beforePosition };
    if (!best || comparePositionCursors(candidate, best) < 0) {
      best = candidate;
    }
  }
  return best;
}

function pickPositionCursor(
  left: HistoryPositionCursor | undefined,
  right: HistoryPositionCursor | undefined,
  sign: -1 | 1,
): HistoryPositionCursor | undefined {
  if (!left) return right;
  if (!right) return left;
  return comparePositionCursors(left, right) * sign >= 0 ? left : right;
}

/** Keeps the earlier (smaller under `COLLATE "C"`) contiguous position boundary. */
export function earlierPositionCursor(
  left: HistoryPositionCursor | undefined,
  right: HistoryPositionCursor | undefined,
): HistoryPositionCursor | undefined {
  return pickPositionCursor(left, right, -1);
}

/** Keeps the later (larger under `COLLATE "C"`) boundary after front-trimming compaction. */
export function laterPositionCursor(
  left: HistoryPositionCursor | undefined,
  right: HistoryPositionCursor | undefined,
): HistoryPositionCursor | undefined {
  return pickPositionCursor(left, right, 1);
}

/**
 * Whether a history page response proves that the client has seen every
 * sequence up to `page.historyHeadSequence`.
 *
 * A truncated `order=position` page (`hasMore: true`) only covers the tail in
 * document-position order and CANNOT prove that newer `under:`/`after:` blocks
 * inserted above the tail window were loaded. Only a complete channel page or a
 * terminal `afterSequence` catch-up (`!hasMore`) proves sequence-head coverage.
 */
export function historyPageProvesSequenceHead(input: {
  readonly hasMore: boolean;
  readonly afterSequence?: number;
  readonly beforeSequence?: number;
  readonly beforePosition?: string;
  readonly before?: string;
}): boolean {
  if (input.hasMore) return false;
  if (input.afterSequence !== undefined) return true;
  return input.beforeSequence === undefined
    && input.beforePosition === undefined
    && input.before === undefined;
}

/**
 * Resolves the sequence head that `useSelectedChannelHeadCatchUp` should treat
 * as already contiguously covered.
 *
 * - If we hold a `confirmedSequenceHead` from an authoritative contiguous read
 *   (e.g. `#120` before disconnect) and a reconnect `order=position` tail page
 *   landed `#122` without proving `#121` (inserted at an earlier document
 *   position), returns `#120` so catch-up queries `afterSequence=120`.
 * - If `#122` was hard-deleted so `presentedHead` is `121` while a terminal
 *   `afterSequence` read proved `122`, returns `122` so catch-up does not loop.
 */
export function resolveEffectivePresentedHead(
  presentedHead: number,
  confirmedSequenceHead: number | undefined,
): number {
  if (presentedHead <= 0) return 0;
  if (confirmedSequenceHead !== undefined && confirmedSequenceHead > 0) {
    return confirmedSequenceHead;
  }
  return presentedHead;
}

/**
 * Resolves the authoritative `afterSequence` watermark for incremental catch-up.
 *
 * Strictly uses server-confirmed coverage (`confirmedHead`) or the disk cache's
 * revision-verified `manifestGap` — NEVER infers a watermark from `latestSequence(held)`
 * because a reconnect `order=position` tail page may have landed `#122` ahead of an
 * unretrieved mid-document `#121`. Returns `undefined` when no confirmed watermark
 * exists, signalling the caller to rebuild an authoritative `order=position` window.
 */
export function resolveIncrementalCatchUpWatermark(input: {
  readonly confirmedHead?: number;
  readonly manifestGap?: number;
  readonly sparseTail?: boolean;
  readonly forceRefresh?: boolean;
  readonly tailContiguous?: boolean;
}): number | undefined {
  if (input.sparseTail) return undefined;
  const confirmed = typeof input.confirmedHead === "number" && Number.isSafeInteger(input.confirmedHead) && input.confirmedHead > 0
    ? input.confirmedHead
    : undefined;
  const gap = typeof input.manifestGap === "number" && Number.isSafeInteger(input.manifestGap) && input.manifestGap > 0
    ? input.manifestGap
    : undefined;
  if (gap !== undefined) {
    return confirmed !== undefined ? Math.min(gap, confirmed) : gap;
  }
  if (input.forceRefresh || input.tailContiguous) {
    return confirmed;
  }
  return undefined;
}

/** The held message with one in-place interaction annotation the Hub just
 * recorded (`commandResult` or `questionnaireState`) applied, or undefined when
 * it is not held or is recalled. */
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

/**
 * The held message with an edit the Hub delivered live applied: its new text,
 * edit time and app metadata over the copy the reader holds, which keeps what
 * accrued after commit (reactions, thread, attachments). Undefined when the
 * message is not held, is recalled, or the held copy is a later edit already.
 */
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
  if (!held || held.recalledAt || held.deletedAt) return undefined;
  // Moving an unedited block only sets movedAt. Text updates after a move
  // carry its existing movedAt, so compare like timestamps for older clients.
  const move = edit.movedAt && (edit.movedAt !== held.movedAt || edit.editedAt === held.editedAt);
  const timestamp = move ? edit.movedAt : edit.editedAt;
  const heldTimestamp = move ? held.movedAt : held.editedAt;
  if (!timestamp) return undefined;
  const editTimestampMs = Date.parse(timestamp);
  if (!Number.isFinite(editTimestampMs)) return undefined;
  const heldVersion =
    typeof held.entityVersion === "number" && Number.isSafeInteger(held.entityVersion) && held.entityVersion >= 1
      ? held.entityVersion
      : undefined;
  const incomingVersion =
    typeof edit.entityVersion === "number" && Number.isSafeInteger(edit.entityVersion) && edit.entityVersion >= 1
      ? edit.entityVersion
      : undefined;
  if (heldVersion !== undefined && incomingVersion === undefined) return undefined;
  if (heldVersion !== undefined && incomingVersion !== undefined) {
    if (incomingVersion < heldVersion) return undefined;
    if (
      incomingVersion === heldVersion &&
      !historyCanApplyEdit({
        heldRecalled: Boolean(held.recalledAt),
        editTimestampMs,
        heldEditTimestampMs: heldTimestamp ? Date.parse(heldTimestamp) : undefined,
      })
    ) {
      return undefined;
    }
  } else if (!historyCanApplyEdit({
    heldRecalled: Boolean(held.recalledAt),
    editTimestampMs,
    heldEditTimestampMs: heldTimestamp ? Date.parse(heldTimestamp) : undefined,
  })) {
    return undefined;
  }
  // Keep the pre-streak baseline across consecutive flushes by the same human co-editor
  // so inline co-edit traces highlight everything they inserted before reduction.
  const keepStreakBaseline =
    isSameHumanEditor(held.editedBy, edit.editedBy) &&
    typeof held.previousBody === "string" &&
    held.previousBody !== edit.body;
  const previousBody = keepStreakBaseline
    ? held.previousBody
    : typeof edit.previousBody === "string" && edit.previousBody !== edit.body
      ? edit.previousBody
      : typeof held.body === "string" && typeof edit.body === "string" && held.body !== edit.body
        ? held.body
        : held.previousBody;
  // An in-place text update keeps the original placement. Only a move can
  // replace the whole placement, including previously populated fields.
  return {
    ...held,
    ...edit,
    sentAt: held.sentAt,
    ...(previousBody !== undefined ? { previousBody } : {}),
    ...(move ? placementOf(edit) : placementOf(held)),
  };
}

export function mergeChannelHistory<T extends ChannelHistoryLike>(
  channelId: string,
  current: T[],
  incoming: T[]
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

/* What the Hub judged about a message after it was committed, read from its
   annotations. A frame built at commit time (the send's own answer, a live
   echo) cannot carry one and knows nothing of it, so it never erases one the
   reader already holds. A sent `/effort`'s answer is pushed before the send
   returns, and that answer must survive the send's reply. */
const HUB_JUDGMENTS = [
  "questionnaireState",
  "annotations",
  "commandResult",
  "attachments",
] as const;

function withHeldJudgments<T extends ChannelHistoryLike>(held: T, incoming: T): T {
  const recallWinner = historyMergeRecallWinner(
    Boolean(held.recalledAt || held.deletedAt),
    Boolean(incoming.recalledAt || incoming.deletedAt),
  );
  if (recallWinner === "incoming_recalled") return incoming;
  // A recall is final: a page read before it reached the Hub does not bring the message back.
  if (recallWinner === "held_recalled") return held;
  // An older edit or stale history read must never roll a newer confirmed edit
  // back to an earlier body/version.
  const incomingIsOlderEdit = historyRowOutranks(held, incoming);
  if (incomingIsOlderEdit) {
    const heldRecord = held as Record<string, unknown>;
    const newerContent: Record<string, unknown> = {};
    for (const key of ["body", "editedAt", "editStart", "editedBy", "previousBody", "entityVersion"] as const) {
      if (heldRecord[key] !== undefined) newerContent[key] = heldRecord[key];
    }
    incoming = { ...incoming, ...newerContent };
  }
  if (incomingIsOlderEdit || (held.movedAt && !incoming.movedAt)) {
    incoming = { ...incoming, ...placementOf(held) };
  } else if (!incoming.movedAt) {
    // A send echo may omit the original insertion coordinates.
    for (const key of ["position", "parentMessageId", "afterMessageId"] as const) {
      if (held[key] !== undefined && incoming[key] === undefined) incoming = { ...incoming, [key]: held[key] };
    }
  }
  if (held.commandResult && incoming.commandResult) incoming = {
    ...incoming, commandResult: mergeCommandResults(held.commandResult, incoming.commandResult),
  };
  const kept = HUB_JUDGMENTS.filter((key) => {
    const heldVal = (held as Record<string, unknown>)[key];
    const incomingVal = (incoming as Record<string, unknown>)[key];
    if (heldVal === undefined) return false;
    if (incomingVal === undefined) return true;
    // Preserve held attachments when a partial equal/older-version echo arrives with `attachments: []`.
    if (
      key === "attachments"
      && Array.isArray(heldVal) && heldVal.length > 0
      && Array.isArray(incomingVal) && incomingVal.length === 0
      && (incomingIsOlderEdit
        || ((incoming as { entityVersion?: number }).entityVersion ?? 0)
          <= ((held as { entityVersion?: number }).entityVersion ?? 0))
    ) {
      return true;
    }
    return false;
  });
  const heldPrevBody = (held as { previousBody?: unknown }).previousBody;
  const incomingPrevBody = (incoming as { previousBody?: unknown }).previousBody;
  const heldBody = (held as { body?: unknown }).body;
  const incomingBody = (incoming as { body?: unknown }).body;
  const keepPreviousBody =
    typeof heldPrevBody === "string" &&
    incomingPrevBody === undefined &&
    typeof incomingBody === "string" &&
    incomingBody === heldBody &&
    heldPrevBody !== incomingBody;
  if (!kept.length && !keepPreviousBody) return incoming;
  return {
    ...incoming,
    ...Object.fromEntries(kept.map((key) => [key, (held as Record<string, unknown>)[key]])),
    ...(keepPreviousBody ? { previousBody: heldPrevBody } : {}),
  };
}

/**
 * Resolves `hasOlderMessages` when a newer tail page merges into a held window.
 *
 * A sparse realtime/cache tail does not prove channel start, so either source's
 * `hasOlderMessages` is preserved when there could be an unseen range. However,
 * when the held window already proved channel start (`heldHasOlder === false`)
 * with a contiguous position cursor strictly earlier than the incoming page AND
 * overlaps the incoming page's boundary message (proving zero middle gap), a
 * slower tail refresh (`incomingHasOlder: true`) must not flip `hasOlderMessages`
 * back to `true` and trigger a redundant fetch before message #1.
 */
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
  if (input.heldHasOlder) return true;
  if (!input.incomingHasOlder) return false;
  if (
    typeof input.heldContentRevision !== "number"
    || typeof input.incomingContentRevision !== "number"
    || input.heldContentRevision !== input.incomingContentRevision
  ) {
    return true;
  }
  const incomingCursor = input.incomingOlderCursor ?? earliestPositionCursor(input.incomingMessages);
  if (
    input.heldHasOlder === false
    && input.heldOlderCursor
    && incomingCursor?.beforeMessageId
    && comparePositionCursors(input.heldOlderCursor, incomingCursor) < 0
    && input.heldMessages.some((message) => message.messageId === incomingCursor.beforeMessageId)
  ) {
    return false;
  }
  return true;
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
