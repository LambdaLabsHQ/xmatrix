import { ControlError, PostgresMachineControlRepository } from "@xmatrix/db";
import { spaceLanguage, type SpaceLanguage } from "./space-language";
import { automaticConversationName, postgresJsonText, splitDiscussionHead, utf8ByteLength, withoutDiscussionHeads, type TextTaskResult } from "@xmatrix/protocol";
import { mangledChannelAboutText } from "./channel-about-text";
import { channelMessageHistory } from "./channel-messages";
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

const REQUEST = /^channel-about:(.{1,100}):(\d{1,12}):(\d{1,12}):(name|summary):[0-9a-f-]{36}(:retry)?$/u;

/** The task's id names the reading it answers, so its answer needs no other record. */
export function channelAboutRequest(requestId: string):
  { channelId: string; readRevision: number; throughSequence: number; named: boolean; retried?: true } | null {
  const match = REQUEST.exec(requestId);
  return match ? { channelId: match[1]!, readRevision: Number(match[2]), throughSequence: Number(match[3]),
    named: match[4] === "name", ...(match[5] ? { retried: true as const } : {}) } : null;
}

function instruction(language: SpaceLanguage, name: boolean): string {
  return [
    `You keep one conversation's About current: its summary${name ? ", and its name" : ""}.`,
    "The text is the conversation: its name and current summary, then its newest messages, oldest first. The messages are what counts; the current summary may be out of date.",
    `Say what the conversation is about now in at most ${SUMMARY_MAX_CHARACTERS} characters: its purpose, the goal in progress and what matters in its scope. Not its history and not a list of its messages.`,
    "A message marked as answered in its thread has been picked up there; never describe it as unclaimed or unanswered.",
    ...(name ? [
      `Nobody has named this conversation yet: name it after what it is about, in at most ${NAME_MAX_CHARACTERS} characters.`,
      "A first message that opens with a quoted passage and a link to where it came from discusses that passage: " +
        "name it after what was written about the passage, not after the passage.",
    ] : []),
    language === "zh" ? "Write in Simplified Chinese, whatever language the conversation is in."
      : "Write in English, whatever language the conversation is in.",
    `Answer with one JSON object and nothing else: ${name ? '{"summary": "…", "name": "…"}' : '{"summary": "…"}'}`,
  ].join("\n");
}

type HistoryMessage = {
  sequence?: unknown; sentAt?: unknown; body?: unknown;
  from?: { label?: unknown; kind?: unknown };
  threadSummary?: { replyCount?: unknown };
};

const SENDER_KINDS: Record<string, string> = { user: "person", agent: "Agent", app: "app", system: "xMatrix" };

function messageText(message: HistoryMessage): string | null {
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
  return `${sequence > 0 ? `#${sequence} ` : ""}${who} (${kind})${sent}${thread}\n${text}`;
}

/**
 * What the task reads: the conversation's name and current summary, then as many of its newest
 * messages as fit, oldest first. `throughSequence` is the newest message it carries.
 */
export function channelAboutInput(channel: { name: string; summary?: string }, messages: readonly HistoryMessage[]):
  { text: string; throughSequence: number } | null {
  const head = `Name: ${postgresJsonText(channel.name)}\nSummary: ${postgresJsonText(channel.summary ?? "").trim() || "(none)"}\n`;
  let bytes = utf8ByteLength(head);
  const carried: string[] = [];
  let throughSequence = 0;
  for (const message of [...messages].reverse()) {
    const text = messageText(message);
    if (!text) continue;
    bytes += utf8ByteLength(text) + 2;
    if (bytes > INPUT_MAX_BYTES) break;
    carried.unshift(text);
    throughSequence = Math.max(throughSequence, Number(message.sequence) || 0);
  }
  return carried.length && throughSequence > 0 ? { text: `${head}\n${carried.join("\n\n")}\n`, throughSequence } : null;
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
  | { started: false; reason: "named" | "empty" | "no_machine" | "in_flight" };

/**
 * Whether a conversation's About missed an earlier trigger and is now behind
 * `sequence`: either it is still auto-named with no summary yet (e.g. `#1`
 * failed), or at least five messages arrived since its last recorded About
 * reading (e.g. when app/GitHub messages landed on multiples of 5).
 */
export function channelAboutBehind(metadata: Record<string, unknown> | undefined, sequence: number): boolean {
  if (!Number.isInteger(sequence) || sequence < 2) return false;
  const summary = typeof metadata?.summary === "string" ? metadata.summary.trim() : "";
  const source = metadata?.summarySource && typeof metadata.summarySource === "object"
    ? metadata.summarySource as Record<string, unknown> : undefined;
  const through = Number(source?.throughSequence ?? 0);
  const lastThrough = Number.isSafeInteger(through) && through > 0 ? through : 0;
  if (metadata?.autoName === true && !summary && lastThrough === 0) return true;
  return sequence - lastThrough >= 5;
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
 * Starts the About of a conversation on the first of the Space's Machines that can take a text
 * task and whose owner may read the conversation. `unnamedOnly`: only while nobody has named it.
 * With no such Machine nothing starts, and the About stays as it is until the next reading.
 */
export async function startChannelAbout(env: Env, input: {
  channelId: string; spaceId?: string; unnamedOnly?: boolean; retry?: boolean;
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
    try {
      channel = (await getChannel(env, { channelId: input.channelId, spaceId, principal: owner })).channel as Record<string, unknown>;
      const history = await channelMessageHistory(env, { channelId: input.channelId, limit: HISTORY_LIMIT, principal: owner });
      messages = Array.isArray(history.messages) ? history.messages as HistoryMessage[] : [];
    } catch (error) {
      if (unreadable(error)) continue;
      throw error;
    }
    const metadata = (channel.metadata ?? {}) as Record<string, unknown>;
    const named = metadata.autoName === true;
    if (input.unnamedOnly && !named) return { started: false, reason: "named" };
    if (input.dedupeInFlight && await new PostgresMachineControlRepository(machineDatabase(env)).hasInFlightTextTask({
      requestId: crypto.randomUUID(), ownerUserId: machine.ownerUserId, machineId: machine.machineId,
      commandIdPrefix: `channel-about:${input.channelId}:`,
    })) {
      return { started: false, reason: "in_flight" };
    }
    const reading = channelAboutInput({ name: String(channel.name ?? ""),
      ...(typeof metadata.summary === "string" ? { summary: metadata.summary } : {}) }, messages);
    if (!reading) return { started: false, reason: "empty" };
    const space = await getSpace(env, { spaceId, principal: owner }) as { metadata?: unknown } | undefined;
    const revision = Number(metadata.metadataRevision ?? 0);
    const requestId = `channel-about:${input.channelId}:${revision}:${reading.throughSequence}:${named ? "name" : "summary"}:${crypto.randomUUID()}${input.retry ? ":retry" : ""}`;
    await issueTextTask(env, machine, { requestId, instruction: instruction(spaceLanguage(space?.metadata), named),
      input: reading.text });
    return { started: true, requestId };
  }
  return { started: false, reason: "no_machine" };
}

/**
 * Catch-up trigger for normal messages not landing on `#1` or a multiple of 5:
 * checks the channel's current About metadata and starts a deduplicated About
 * task only when the channel is still unnamed without a summary or is at least
 * five messages behind its last About reading.
 */
export async function startChannelAboutIfBehind(env: Env, input: {
  channelId: string; actorUserId: string; sequence: number;
}): Promise<ChannelAboutStart | { started: false; reason: "current" }> {
  if (!Number.isInteger(input.sequence) || input.sequence < 2) return { started: false, reason: "current" };
  let channel: Record<string, unknown>;
  try {
    channel = (await getChannel(env, { channelId: input.channelId,
      principal: { kind: "user", id: input.actorUserId }, purpose: "channel-about-check" })).channel as Record<string, unknown>;
  } catch (error) {
    if (unreadable(error)) return { started: false, reason: "empty" };
    throw error;
  }
  const metadata = (channel.metadata ?? {}) as Record<string, unknown>;
  if (!channelAboutBehind(metadata, input.sequence)) return { started: false, reason: "current" };
  const spaceId = typeof channel.spaceId === "string" ? channel.spaceId : undefined;
  return startChannelAbout(env, {
    channelId: input.channelId,
    ...(spaceId ? { spaceId } : {}),
    unnamedOnly: input.sequence < 5,
    dedupeInFlight: true,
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
        channelId: request.channelId, unnamedOnly: request.named && request.throughSequence === 1, retry: true,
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
      summaryAuthor: { taskId: task.requestId, agentName: task.result.presetId,
        readRevision: request.readRevision, throughSequence: request.throughSequence },
    }, dependencies);
  } catch (error) {
    if (error instanceof ControlError && error.status === 409) return;
    throw error;
  }
}
