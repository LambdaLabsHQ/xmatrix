import { channelAboutWatermarkStaleness } from "@xmatrix/core-mbt";
import {
  clearChannelAboutSchedule,
  ControlError,
  deferChannelAboutSchedule,
  PostgresMachineControlRepository,
  readChannelAboutSchedule,
  type AuthorityDatabase,
} from "@xmatrix/db";
import { spaceLanguage, type SpaceLanguage } from "./space-language";
import {
  automaticConversationName,
  channelSummarySource,
  postgresJsonText,
  splitDiscussionHead,
  utf8ByteLength,
  withoutDiscussionHeads,
  type ChannelSummarySource,
  type TextTaskResult,
} from "@xmatrix/protocol";
import {
  IN_FLIGHT_DEFER_MS,
  shouldGenerateChannelName,
} from "./channel-about-policy";
import { mangledChannelAboutText } from "./channel-about-text";
import { readDocumentExcerpt } from "./channel-document-window";
import { startMemoryOrganizer } from "./memory-organizer";
import { machineDatabase } from "./machines";
import { boundedMessageCommandId } from "./registration-launch-dispatch";
import { channelSpaceId, configureChannel, getChannel, getSpace, type SpacesDependencies } from "./spaces";
import { issueTextTask, textTaskMachines, textTaskTargetKey } from "./text-task-machines";
import type { Env } from "./types";

/**
 * A conversation's About (its summary, and its name while nobody has named it) is written by one
 * execution of an Agent's harness on one of the Space's Machines, started fresh for one reading of
 * the conversation (text-task-machines.ts). It is handed that conversation's name, summary and
 * newest messages and nothing else (no token, no tools, no session, no other conversation), so it
 * can only describe this one. The Hub writes its answer unless the About changed after the
 * reading; like a page's summary it is not a Run, and its machine command is its only record.
 */

const SUMMARY_MAX_CHARACTERS = 240;
const NAME_MAX_CHARACTERS = 40;
/** A reading is the conversation's newest messages, each cut to a length, within this many bytes. */
const INPUT_MAX_BYTES = 64 * 1024;
const MESSAGE_MAX_CHARACTERS = 2_000;
const HISTORY_LIMIT = 100;

const REQUEST =
  /^channel-about:(.{1,100}):(\d{1,12}):(\d{1,12})(?::r(\d{1,12}))?:(name-settle|name|summary):[0-9a-f-]{36}(:retry)?$/u;

export interface ParsedChannelAboutRequest {
  channelId: string;
  readRevision: number;
  throughSequence: number;
  throughContentRevision?: number;
  named: boolean;
  settleName?: true;
  retried?: true;
}

/** The task's id names the reading it answers, so its answer needs no other record. */
export function channelAboutRequest(requestId: string): ParsedChannelAboutRequest | null {
  const match = REQUEST.exec(requestId);
  if (!match) return null;
  const mode = match[5]!;
  return {
    channelId: match[1]!,
    readRevision: Number(match[2]),
    throughSequence: Number(match[3]),
    ...(match[4] !== undefined ? { throughContentRevision: Number(match[4]) } : {}),
    named: mode === "name" || mode === "name-settle",
    ...(mode === "name-settle" ? { settleName: true as const } : {}),
    ...(match[6] ? { retried: true as const } : {}),
  };
}

export function channelAboutInstruction(
  language: SpaceLanguage,
  name: boolean,
  hasDelta: boolean,
  preserveExistingName = false,
): string {
  return [
    `You keep one conversation's About current: its summary${name ? ", and its name" : ""}.`,
    "The text is the Flow document: its name and current summary, then its latest visible blocks in document order. The current document content is what counts; the current summary may be out of date.",
    ...(hasDelta
      ? ["Blocks tagged [new] or [edited] changed since the current summary was written; prioritize them so the summary reflects the latest conclusions, edits, and open work."]
      : []),
    `Say what the conversation is about now in at most ${SUMMARY_MAX_CHARACTERS} characters: its purpose, the goal in progress and what matters in its scope. Not its change log and not a list of blocks.`,
    "A block marked as answered in its thread has been picked up there; never describe it as unclaimed or unanswered.",
    ...(name ? (preserveExistingName ? [
      `This conversation already has an automatic name. Keep the current name verbatim if it still accurately reflects the conversation's overall scope and direction; only return a new name (at most ${NAME_MAX_CHARACTERS} characters) when the main topic has substantially evolved, expanded, or shifted so the current name is no longer accurate.`,
    ] : [
      `Nobody has named this conversation yet: name it after what it is about, in at most ${NAME_MAX_CHARACTERS} characters.`,
      "An opening block that starts with a quoted passage and a link to where it came from discusses that passage: " +
        "name it after what was written about the passage, not after the passage.",
    ]) : []),
    language === "zh" ? "Write in Simplified Chinese, whatever language the conversation is in."
      : "Write in English, whatever language the conversation is in.",
    `Answer with one JSON object and nothing else: ${name ? '{"summary": "…", "name": "…"}' : '{"summary": "…"}'}`,
  ].join("\n");
}

type HistoryMessage = {
  sequence?: unknown; sentAt?: unknown; editedAt?: unknown; recalledAt?: unknown; deletedAt?: unknown; body?: unknown;
  from?: { label?: unknown; kind?: unknown };
  threadSummary?: { replyCount?: unknown };
};

const SENDER_KINDS: Record<string, string> = { user: "person", agent: "Agent", app: "app", system: "xMatrix" };

function messageChangeTag(
  message: HistoryMessage,
  summarySource: Pick<ChannelSummarySource, "throughSequence" | "generatedAt"> | undefined,
): " [new]" | " [edited]" | "" {
  if (!summarySource) return "";
  const sequence = Number(message.sequence);
  if (
    summarySource.throughSequence !== undefined &&
    Number.isSafeInteger(sequence) &&
    sequence > summarySource.throughSequence
  ) {
    return " [new]";
  }
  if (typeof message.editedAt === "string" && typeof summarySource.generatedAt === "string") {
    const editedMs = Date.parse(message.editedAt);
    const generatedMs = Date.parse(summarySource.generatedAt);
    if (Number.isFinite(editedMs) && Number.isFinite(generatedMs) && editedMs >= generatedMs) {
      return " [edited]";
    }
  }
  return "";
}

function messageText(
  message: HistoryMessage,
  summarySource?: Pick<ChannelSummarySource, "throughSequence" | "generatedAt">,
): { text: string; changed: boolean } | null {
  if (message.recalledAt || message.deletedAt) return null;
  const body = typeof message.body === "string" ? postgresJsonText(message.body).trim() : "";
  if (!body) return null;
  const characters = [...body];
  const text = characters.length > MESSAGE_MAX_CHARACTERS
    ? `${characters.slice(0, MESSAGE_MAX_CHARACTERS).join("")} …` : body;
  const sequence = Number(message.sequence);
  const who = typeof message.from?.label === "string" && postgresJsonText(message.from.label).trim()
    ? postgresJsonText(message.from.label).trim() : "Someone";
  const kind = SENDER_KINDS[String(message.from?.kind)] ?? "person";
  const sent = typeof message.sentAt === "string" ? ` · ${message.sentAt.slice(0, 16).replace("T", " ")} UTC` : "";
  const replies = Number(message.threadSummary?.replyCount);
  const thread = Number.isSafeInteger(replies) && replies > 0
    ? ` · answered in its thread (${replies} ${replies === 1 ? "reply" : "replies"})` : "";
  const tag = messageChangeTag(message, summarySource);
  return {
    text: `${sequence > 0 ? `#${sequence} ` : ""}${who} (${kind})${sent}${thread}${tag}\n${text}`,
    changed: tag !== "",
  };
}

/**
 * What the task reads: the conversation's name and current summary, then as many of its newest
 * messages as fit, oldest first. `throughSequence` is the newest message it carries. When
 * `summarySource` is provided, messages added or edited since that summary are tagged `[new]`
 * or `[edited]` so the model focuses on what changed.
 */
export function channelAboutInput(
  channel: { name: string; summary?: string },
  messages: readonly HistoryMessage[],
  summarySource?: Pick<ChannelSummarySource, "throughSequence" | "generatedAt">,
): { text: string; throughSequence: number; hasDelta?: boolean } | null {
  const head = `Name: ${postgresJsonText(channel.name)}\nSummary: ${postgresJsonText(channel.summary ?? "").trim() || "(none)"}\n`;
  let bytes = utf8ByteLength(head);
  const carried: string[] = [];
  let throughSequence = 0;
  let maxSeenSequence = 0;
  let hasDelta = false;
  for (const message of [...messages].reverse()) {
    const seq = Number(message.sequence) || 0;
    if (seq > maxSeenSequence) maxSeenSequence = seq;
    const formatted = messageText(message, summarySource);
    if (!formatted) continue;
    bytes += utf8ByteLength(formatted.text) + 2;
    if (bytes > INPUT_MAX_BYTES) break;
    carried.unshift(formatted.text);
    if (formatted.changed) hasDelta = true;
    throughSequence = Math.max(throughSequence, seq);
  }
  if (!carried.length) return null;
  throughSequence = Math.max(throughSequence, maxSeenSequence);
  if (throughSequence <= 0) return null;
  return {
    text: `${head}\n${carried.join("\n\n")}\n`,
    throughSequence,
    ...(hasDelta ? { hasDelta: true } : {}),
  };
}

function line(value: unknown, max: number): string {
  if (typeof value !== "string") return "";
  return [...value.replace(/\s+/gu, " ").trim()].slice(0, max).join("");
}

/** The About in a harness's answer: its JSON object, whatever the harness wrapped it in. */
export function channelAboutAnswer(text: string, named: boolean): { summary: string; name?: string } | null {
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start < 0 || end < start) return null;
  let value: unknown;
  try { value = JSON.parse(text.slice(start, end + 1)); } catch { return null; }
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const answer = value as Record<string, unknown>;
  const summary = line(answer.summary, SUMMARY_MAX_CHARACTERS);
  const name = named ? line(answer.name, NAME_MAX_CHARACTERS) : "";
  if (!summary || mangledChannelAboutText(summary) || (name && mangledChannelAboutText(name))) return null;
  return { summary, ...(name ? { name } : {}) };
}

export type ChannelAboutStart = { started: true; requestId: string }
  | { started: false; reason: "named" | "empty" | "no_machine" | "in_flight" | "current" };

/**
 * Whether a conversation's About is behind its content watermark `(sequence, contentRevision)`:
 * either it has no summary yet, newer messages arrived since its last recorded About reading,
 * or its content revision advanced via in-place edits since that reading.
 */
export function channelAboutBehind(
  metadata: Record<string, unknown> | undefined,
  sequence: number,
  contentRevision?: number,
): boolean {
  if (!Number.isInteger(sequence) || sequence < 1) return false;
  const summary = typeof metadata?.summary === "string" ? metadata.summary.trim() : "";
  const source = channelSummarySource(metadata);
  return channelAboutWatermarkStaleness({
    hasSummary: summary.length > 0,
    hasSource: source !== undefined,
    currentSequence: sequence,
    ...(source?.throughSequence !== undefined ? { throughSequence: source.throughSequence } : {}),
    ...(contentRevision !== undefined ? { currentContentRevision: contentRevision } : {}),
    ...(source?.throughContentRevision !== undefined
      ? { throughContentRevision: source.throughContentRevision }
      : {}),
  }).behind;
}

function unreadable(error: unknown): boolean {
  return error instanceof ControlError && error.code === "channel_not_found";
}

/**
 * A discussion of a passage is named by the passage until something is written. Its first message
 * names it by what was written after the passage, as a new conversation's first message names it,
 * and the About that reads it names it from then on, unless someone has named it meanwhile.
 */
export async function nameDiscussionByFirstMessage(env: Env, input: {
  channelId: string; messageId: string; body: string; actorUserId: string;
}, dependencies: SpacesDependencies = {}): Promise<void> {
  if (!splitDiscussionHead(input.body) || !withoutDiscussionHeads(input.body)) return;
  const { channel } = await getChannel(env, { channelId: input.channelId,
    principal: { kind: "user", id: input.actorUserId }, purpose: "discussion-name" }, dependencies);
  if ((channel as { metadata?: Record<string, unknown> }).metadata?.autoName !== true) return;
  try {
    await configureChannel(env, { commandId: await boundedMessageCommandId("discussion-name", input.messageId), actorUserId: input.actorUserId,
      at: new Date().toISOString(), channelId: input.channelId, name: automaticConversationName(input.body),
      automaticName: true }, dependencies);
  } catch (error) {
    if (error instanceof ControlError && error.status === 409) return;
    throw error;
  }
}

/**
 * Live Flows create the conversation on the user's first typing pause, so the initial provisional
 * title often captures only a partial prefix (for example "我们" or a typo before correction).
 * While the channel is still automatically named and Channel About has not yet written an AI
 * title/summary, keep that provisional title synchronized with edits to message #1.
 */
export async function syncAutomaticNameByFirstMessageEdit(env: Env, input: {
  channelId: string;
  messageId: string;
  entityVersion?: number;
  previousBody?: string;
  body: string;
  actorUserId: string;
  spaceId?: string;
}, dependencies: SpacesDependencies = {}): Promise<void> {
  if (splitDiscussionHead(input.body) && !withoutDiscussionHeads(input.body)) return;
  const nextName = automaticConversationName(input.body);
  if (!nextName || nextName === "New conversation") return;
  if (input.previousBody !== undefined && automaticConversationName(input.previousBody) === nextName) return;
  const { channel } = await getChannel(env, {
    channelId: input.channelId,
    ...(input.spaceId ? { spaceId: input.spaceId } : {}),
    principal: { kind: "user", id: input.actorUserId },
    purpose: "first-message-edit-name",
  }, dependencies);
  const record = channel as { name?: unknown; metadata?: Record<string, unknown> };
  const metadata = record.metadata;
  if (metadata?.autoName !== true) return;
  if (metadata.autoNameSettled === true || metadata.summarySource !== undefined) return;
  if (typeof record.name === "string" && record.name === nextName) return;
  const currentRevision = Number(metadata.metadataRevision ?? 0);
  const versionKey = Number.isSafeInteger(input.entityVersion) && (input.entityVersion ?? 0) > 0
    ? `${input.messageId}:v${input.entityVersion}`
    : input.messageId;
  try {
    await configureChannel(env, {
      commandId: await boundedMessageCommandId("first-message-name", versionKey),
      actorUserId: input.actorUserId,
      at: new Date().toISOString(),
      channelId: input.channelId,
      name: nextName,
      automaticName: true,
      ...(Number.isSafeInteger(currentRevision) && currentRevision >= 0 ? { expectedRevision: currentRevision } : {}),
    }, dependencies);
  } catch (error) {
    if (error instanceof ControlError && (error.status === 409 || error.status === 403)) return;
    throw error;
  }
}

function excerptContentRevision(contentRevision: number | undefined, fallback = 0): number {
  if (typeof contentRevision === "number" && Number.isSafeInteger(contentRevision) && contentRevision >= 0) {
    return contentRevision;
  }
  return Number.isSafeInteger(fallback) && fallback >= 0 ? fallback : 0;
}

/**
 * Starts the About of a conversation on the first of the Space's Machines that can take a text
 * task and whose owner may read the conversation. `unnamedOnly`: only while nobody has named it.
 * With no such Machine nothing starts, and the About stays as it is until the next reading.
 */
export async function startChannelAbout(env: Env, input: {
  channelId: string; spaceId?: string; unnamedOnly?: boolean; forceName?: boolean;
  skipIfCurrent?: boolean; contentRevision?: number; retry?: boolean;
  exclude?: ReadonlySet<string>; dedupeInFlight?: boolean;
}): Promise<ChannelAboutStart> {
  const spaceId = input.spaceId ?? await channelSpaceId(env, input.channelId);
  for await (const machine of textTaskMachines(env, spaceId, "channel-about",
    input.exclude ? { exclude: input.exclude } : {})) {
    // A Machine is its owner's environment: the conversation is read as that owner before any of it
    // reaches the Machine's harness.
    const owner = { kind: "user" as const, id: machine.ownerUserId };
    let channel: Record<string, unknown>;
    let messages: HistoryMessage[];
    let throughContentRevision = input.contentRevision ?? 0;
    try {
      channel = (await getChannel(env, { channelId: input.channelId, spaceId, principal: owner })).channel as Record<string, unknown>;
      const excerpt = await readDocumentExcerpt(env, { channelId: input.channelId, limit: HISTORY_LIMIT, principal: owner });
      messages = excerpt.blocks.map((block) => ({
        sequence: block.sequence,
        sentAt: block.sentAt,
        editedAt: block.editedAt,
        body: block.body,
        from: { label: block.author, kind: block.authorKind },
      }));
      throughContentRevision = excerptContentRevision(excerpt.contentRevision, throughContentRevision);
    } catch (error) {
      if (unreadable(error)) continue;
      throw error;
    }
    const metadata = (channel.metadata ?? {}) as Record<string, unknown>;
    const existingSummary = typeof metadata.summary === "string" ? metadata.summary.trim() : "";
    const existingSource = channelSummarySource(metadata);
    const reading = channelAboutInput(
      { name: String(channel.name ?? ""), ...(existingSummary ? { summary: existingSummary } : {}) },
      messages,
      existingSource,
    );
    if (!reading) return { started: false, reason: "empty" };
    const { generateName, preserveExistingName, settleAfterWrite } = shouldGenerateChannelName(metadata, {
      forceName: input.forceName,
      throughSequence: reading.throughSequence,
    });
    if (input.unnamedOnly && metadata.autoName !== true) return { started: false, reason: "named" };
    // Only initial/unsettled naming or explicit manual refresh bypasses `skipIfCurrent`.
    // Settled auto-named channels (`preserveExistingName: true`) only re-evaluate when
    // new messages or substantive edits have advanced the content watermark.
    const needsFreshName = generateName && !preserveExistingName;
    if (
      input.skipIfCurrent &&
      !needsFreshName &&
      !channelAboutBehind(metadata, reading.throughSequence, throughContentRevision)
    ) {
      return { started: false, reason: "current" };
    }
    if (input.dedupeInFlight && await new PostgresMachineControlRepository(machineDatabase(env)).hasInFlightTextTask({
      requestId: crypto.randomUUID(), ownerUserId: machine.ownerUserId, machineId: machine.machineId,
      commandIdPrefix: `channel-about:${input.channelId}:`,
    })) {
      return { started: false, reason: "in_flight" };
    }
    const space = await getSpace(env, { spaceId, principal: owner }) as { metadata?: unknown } | undefined;
    const revision = Number(metadata.metadataRevision ?? 0);
    const mode = generateName ? (settleAfterWrite ? "name-settle" : "name") : "summary";
    const requestId = `channel-about:${input.channelId}:${revision}:${reading.throughSequence}:r${throughContentRevision}:${mode}:${crypto.randomUUID()}${input.retry ? ":retry" : ""}`;
    await issueTextTask(env, machine, {
      requestId,
      instruction: channelAboutInstruction(
        spaceLanguage(space?.metadata),
        generateName,
        Boolean(reading.hasDelta),
        preserveExistingName,
      ),
      input: reading.text,
    });
    return { started: true, requestId };
  }
  return { started: false, reason: "no_machine" };
}

/**
 * Coordinator step for `RelayPostgresAgentLaunchChannel`: when a Channel's
 * debounced `about_due_at` has arrived, starts a deduplicated About task and
 * atomically clears (or defers when in flight) the schedule entry.
 */
export async function reconcileChannelAbout(
  env: Env,
  database: AuthorityDatabase,
  channelId: string,
): Promise<void> {
  const schedule = await readChannelAboutSchedule(database, channelId);
  if (!schedule) return;
  const nowMs = Date.now();
  if (schedule.aboutDueAt > nowMs) return;
  const result = await startChannelAbout(env, {
    channelId,
    spaceId: schedule.spaceId,
    dedupeInFlight: true,
    skipIfCurrent: true,
    contentRevision: schedule.contentRevision,
  });
  if (!result.started && result.reason === "in_flight") {
    await deferChannelAboutSchedule(database, {
      spaceId: schedule.spaceId,
      channelId,
      scheduleVersion: schedule.scheduleVersion,
      nextDueAt: new Date(nowMs + IN_FLIGHT_DEFER_MS).toISOString(),
    });
    return;
  }
  const organizer = await startMemoryOrganizer(env, {
    channelId,
    spaceId: schedule.spaceId,
    nowMs,
  }).catch(() => undefined);
  if (
    organizer
    && !organizer.started
    && (
      organizer.reason === "defer_active_churn"
      || organizer.reason === "defer_cooldown"
      || organizer.reason === "defer_in_flight"
    )
  ) {
    await deferChannelAboutSchedule(database, {
      spaceId: schedule.spaceId,
      channelId,
      scheduleVersion: schedule.scheduleVersion,
      nextDueAt: new Date(nowMs + organizer.retryAfterMs + 1_000).toISOString(),
      resetDirtySince: true,
    });
    return;
  }
  await clearChannelAboutSchedule(database, {
    spaceId: schedule.spaceId,
    channelId,
    scheduleVersion: schedule.scheduleVersion,
  });
}

/**
 * A conversation's About task answered, from the Machine of `ownerUserId`. xMatrix writes it as
 * the About of the reading it answers; a person's change, or an About that read further, made
 * since that reading stands, and the next reading writes the About again. When the first attempt
 * fails or produces an unusable answer, xMatrix falls back once to another eligible Machine.
 */
export async function channelAboutAnswered(env: Env, task: {
  requestId: string; result: TextTaskResult; ownerUserId: string; machineId?: string;
}, dependencies: Pick<SpacesDependencies, "runtimeSelf"> = {}): Promise<void> {
  const request = channelAboutRequest(task.requestId);
  if (!request) return;
  const about = task.result.status === "completed" && task.result.text
    ? channelAboutAnswer(task.result.text, request.named) : null;
  if (!about) {
    if (!request.retried && task.machineId) {
      await startChannelAbout(env, {
        channelId: request.channelId,
        unnamedOnly: request.named && request.throughSequence === 1,
        forceName: request.named && !request.settleName,
        retry: true,
        exclude: new Set([textTaskTargetKey(task.ownerUserId, task.machineId, task.result.presetId)]),
      });
    }
    return;
  }
  try {
    await configureChannel(env, {
      commandId: task.requestId, actorUserId: task.ownerUserId, at: new Date().toISOString(),
      channelId: request.channelId, summary: about.summary,
      ...(about.name ? { name: about.name, automaticName: true } : {}),
      ...(request.settleName ? { settleAutomaticName: true } : {}),
      summaryAuthor: {
        taskId: task.requestId,
        agentName: task.result.presetId,
        readRevision: request.readRevision,
        throughSequence: request.throughSequence,
        ...(request.throughContentRevision !== undefined
          ? { throughContentRevision: request.throughContentRevision }
          : {}),
      },
    }, dependencies);
  } catch (error) {
    if (error instanceof ControlError && error.status === 409) return;
    throw error;
  }
}
