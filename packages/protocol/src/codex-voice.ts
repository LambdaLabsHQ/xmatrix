import { asRecord as record, isOneOf, nonNegInt, oneOf } from "./codec.js";

/**
 * Full-duplex live voice over the signed-in owner's own online Machine running
 * Codex (`codex app-server` `thread/realtime/start` with WebRTC transport).
 *
 * The Hub only checks Space membership and routes short-lived signaling /
 * sideband commands to the caller's own capable daemon. Audio flows directly
 * between the browser and OpenAI over WebRTC using the owner's local Codex
 * subscription; the Hub never holds or sees the user's ChatGPT OAuth token.
 */
export const MACHINE_CODEX_VOICE_CAPABILITY = "machine_codex_voice_v1";

/** Unclaimed this long, a voice signaling request expires instead of running late. */
export const CODEX_VOICE_CLAIM_TTL_MS = 45_000;
/** Longest the daemon spends negotiating SDP or applying a voice control step. */
export const CODEX_VOICE_TIMEOUT_MS = 25_000;
export const CODEX_VOICE_SETTLE_MS = CODEX_VOICE_CLAIM_TTL_MS + CODEX_VOICE_TIMEOUT_MS + 30_000;

export const CODEX_VOICE_ACTIONS = [
  "start",
  "append_context",
  "append_speech",
  "tool_result",
  "poll_events",
  "list_voices",
  "stop",
] as const;
export type CodexVoiceAction = (typeof CODEX_VOICE_ACTIONS)[number];

export const CODEX_VOICE_ROLES = ["user", "developer", "assistant"] as const;
export type CodexVoiceRole = (typeof CODEX_VOICE_ROLES)[number];

export const CODEX_VOICE_RESULT_STATUSES = ["ready", "sent", "events", "voices", "stopped", "failed"] as const;
export type CodexVoiceResultStatus = (typeof CODEX_VOICE_RESULT_STATUSES)[number];

export const CODEX_VOICE_EVENT_KINDS = [
  "user_done",
  "assistant_done",
  "delegation",
  "tool_call",
  "reasoning",
  "error",
  "closed",
] as const;
export type CodexVoiceEventKind = (typeof CODEX_VOICE_EVENT_KINDS)[number];

export const CODEX_VOICE_UNAVAILABLE_REASONS = [
  "no_codex_machine",
  "codex_machine_offline",
  "codex_not_signed_in",
  "daemon_upgrade_required",
] as const;
export type CodexVoiceUnavailableReason = (typeof CODEX_VOICE_UNAVAILABLE_REASONS)[number];

const VOICE_REQUEST_ID = /^voice:[0-9a-f-]{36}$/u;
const VOICE_SESSION_ID = /^[0-9a-f-]{36}$/u;
const VOICE_NAME = /^[a-z][a-z0-9_-]{0,31}$/u;
const TOOL_NAME = /^[a-z][a-z0-9_-]{0,63}$/u;
const MAX_SDP_CHARS = 65_536;
const MAX_INSTRUCTIONS_CHARS = 12_288;
const MAX_INITIAL_ITEMS = 32;
const MAX_INITIAL_ITEM_TEXT_CHARS = 4_096;
const MAX_CONTEXT_TEXT_CHARS = 8_192;
const MAX_TOOL_RESULT_CHARS = 16_384;
const MAX_DYNAMIC_TOOLS = 24;
const MAX_TOOL_DESCRIPTION_CHARS = 1_024;
const MAX_TOOL_SCHEMA_CHARS = 4_096;
const MAX_ID_CHARS = 128;
const MAX_ERROR_CHARS = 1_024;
const MAX_POLL_WAIT_MS = 12_000;
const MAX_EVENTS_PER_POLL = 32;
const MAX_VOICE_CATALOG_ENTRIES = 64;

export interface CodexVoicePreference {
  voice: string | null;
}

export interface CodexVoiceEvent {
  seq: number;
  kind: CodexVoiceEventKind;
  text: string;
  itemId?: string;
  tool?: string;
}

export interface CodexVoiceInitialItem {
  role: CodexVoiceRole;
  text: string;
}

export interface CodexVoiceDynamicTool {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
}

export interface CodexVoiceStartRequest {
  requestId: string;
  sessionId: string;
  action: "start";
  sdpOffer: string;
  voice?: string;
  instructions?: string;
  brainInstructions?: string;
  initialItems?: CodexVoiceInitialItem[];
  dynamicTools?: CodexVoiceDynamicTool[];
}

export interface CodexVoiceAppendContextRequest {
  requestId: string;
  sessionId: string;
  action: "append_context";
  role: CodexVoiceRole;
  text: string;
}

export interface CodexVoiceAppendSpeechRequest {
  requestId: string;
  sessionId: string;
  action: "append_speech";
  text: string;
}

export interface CodexVoiceToolResultRequest {
  requestId: string;
  sessionId: string;
  action: "tool_result";
  callId: string;
  success: boolean;
  text: string;
}

export interface CodexVoicePollEventsRequest {
  requestId: string;
  sessionId: string;
  action: "poll_events";
  afterSeq: number;
  waitMs?: number;
}

export interface CodexVoiceListVoicesRequest {
  requestId: string;
  sessionId: string;
  action: "list_voices";
}

export interface CodexVoiceStopRequest {
  requestId: string;
  sessionId: string;
  action: "stop";
}

export type CodexVoiceRequest =
  | CodexVoiceStartRequest
  | CodexVoiceAppendContextRequest
  | CodexVoiceAppendSpeechRequest
  | CodexVoiceToolResultRequest
  | CodexVoicePollEventsRequest
  | CodexVoiceListVoicesRequest
  | CodexVoiceStopRequest;

interface CodexVoiceOutcomeFields {
  sdpAnswer?: string;
  threadId?: string;
  realtimeSessionId?: string;
  events?: CodexVoiceEvent[];
  nextSeq?: number;
  voices?: string[];
  defaultVoice?: string;
  error?: string;
}

export interface CodexVoiceResult extends CodexVoiceOutcomeFields {
  sessionId: string;
  action: CodexVoiceAction;
  status: CodexVoiceResultStatus;
}

export interface CodexVoiceActionStatus extends CodexVoiceOutcomeFields {
  controlId: string;
  status: "queued" | "running" | "ready" | "sent" | "events" | "voices" | "stopped" | "failed" | "expired";
  requestedAt?: string;
  completedAt?: string;
  sessionId?: string;
  action?: CodexVoiceAction;
}

export interface CodexVoiceCandidate {
  machineId: string;
  machineName: string;
  daemonId: string;
}

export type CodexVoiceAvailability =
  | {
      available: true;
      machineId: string;
      machineName: string;
      daemonId: string;
      /** Ordered fallback candidates when more than one online Codex machine is ready. */
      candidates?: CodexVoiceCandidate[];
    }
  | {
      available: false;
      reason: CodexVoiceUnavailableReason;
      machineName?: string;
      message: string;
    };

const roleDec = oneOf(CODEX_VOICE_ROLES);
const actionDec = oneOf(CODEX_VOICE_ACTIONS);
const statusDec = oneOf(CODEX_VOICE_RESULT_STATUSES);
const eventKindDec = oneOf(CODEX_VOICE_EVENT_KINDS);

function requireVal<T>(value: T | undefined, message: string): T {
  if (value === undefined) throw new Error(message);
  return value;
}

function optVal<T>(raw: unknown, parse: (v: unknown) => T): T | undefined {
  return raw === undefined ? undefined : parse(raw);
}

function boundedNonEmptyString(value: unknown, maxChars: number, label: string): string {
  if (typeof value !== "string" || !value.trim() || value.length > maxChars) {
    throw new Error(`Invalid Codex voice ${label}`);
  }
  return value;
}

const parseRole = (value: unknown): CodexVoiceRole => requireVal(roleDec(value), "Invalid Codex voice role");

function parseNonNegativeInt(value: unknown, max: number, label: string): number {
  const n = nonNegInt(value);
  if (n === undefined || n > max) throw new Error(`Invalid Codex voice ${label}`);
  return n;
}

function parseVoiceName(value: unknown, label = "voice name"): string {
  if (typeof value !== "string" || !VOICE_NAME.test(value)) throw new Error(`Invalid Codex ${label}`);
  return value;
}

function parseInitialItems(value: unknown): CodexVoiceInitialItem[] | undefined {
  if (value === undefined) return undefined;
  if (!Array.isArray(value) || value.length > MAX_INITIAL_ITEMS) throw new Error("Invalid Codex voice initialItems");
  return value.map((entry) => {
    const item = requireVal(record(entry), "Invalid Codex voice initial item");
    return {
      role: parseRole(item.role),
      text: boundedNonEmptyString(item.text, MAX_INITIAL_ITEM_TEXT_CHARS, "initial item text"),
    };
  });
}

function parseDynamicTools(value: unknown): CodexVoiceDynamicTool[] | undefined {
  if (value === undefined) return undefined;
  if (!Array.isArray(value) || value.length > MAX_DYNAMIC_TOOLS) throw new Error("Invalid Codex voice dynamicTools");
  const seen = new Set<string>();
  return value.map((entry) => {
    const item = requireVal(record(entry), "Invalid Codex voice dynamic tool");
    const name = typeof item.name === "string" && TOOL_NAME.test(item.name) ? item.name : null;
    if (!name || seen.has(name)) throw new Error("Invalid Codex voice dynamic tool name");
    seen.add(name);
    const description = boundedNonEmptyString(item.description, MAX_TOOL_DESCRIPTION_CHARS, "dynamic tool description");
    const inputSchema = record(item.inputSchema);
    if (!inputSchema || JSON.stringify(inputSchema).length > MAX_TOOL_SCHEMA_CHARS) {
      throw new Error("Invalid Codex voice dynamic tool schema");
    }
    return { name, description, inputSchema };
  });
}

function parseVoiceEvents(value: unknown): CodexVoiceEvent[] {
  if (!Array.isArray(value) || value.length > MAX_EVENTS_PER_POLL) throw new Error("Invalid Codex voice events");
  return value.map((entry) => {
    const item = requireVal(record(entry), "Invalid Codex voice event");
    const kind = requireVal(eventKindDec(item.kind), "Invalid Codex voice event kind");
    const seq = parseNonNegativeInt(item.seq, Number.MAX_SAFE_INTEGER, "event seq");
    const text = boundedNonEmptyString(item.text, MAX_CONTEXT_TEXT_CHARS, "event text");
    const itemId = optVal(item.itemId, (v) => boundedNonEmptyString(v, MAX_ID_CHARS, "event itemId"));
    const tool = optVal(item.tool, (v) => {
      if (typeof v === "string" && TOOL_NAME.test(v)) return v;
      throw new Error("Invalid Codex voice event tool");
    });
    return { seq, kind, text, ...(itemId !== undefined ? { itemId } : {}), ...(tool !== undefined ? { tool } : {}) };
  });
}

function parseVoiceCatalog(value: unknown): string[] {
  if (!Array.isArray(value) || value.length > MAX_VOICE_CATALOG_ENTRIES) throw new Error("Invalid Codex voice catalog");
  return [...new Set(value.map((entry) => parseVoiceName(entry)))];
}

export function isCodexVoiceName(value: unknown): value is string {
  return typeof value === "string" && VOICE_NAME.test(value);
}

export function parseCodexVoicePreference(value: unknown): CodexVoicePreference {
  const input = record(value);
  if (!input || !("voice" in input)) throw new Error("Invalid Codex voice preference");
  return { voice: input.voice === null ? null : parseVoiceName(input.voice) };
}

export function isCodexVoiceRequestId(value: unknown): value is string {
  return typeof value === "string" && VOICE_REQUEST_ID.test(value);
}

export function isCodexVoiceSessionId(value: unknown): value is string {
  return typeof value === "string" && VOICE_SESSION_ID.test(value);
}

export function parseCodexVoiceRequest(value: unknown): CodexVoiceRequest {
  const input = record(value);
  if (!input || !isCodexVoiceRequestId(input.requestId) || !isCodexVoiceSessionId(input.sessionId)) {
    throw new Error("Invalid Codex voice request identity");
  }
  const base = { requestId: input.requestId, sessionId: input.sessionId };
  switch (input.action) {
    case "start": {
      const sdpOffer = boundedNonEmptyString(input.sdpOffer, MAX_SDP_CHARS, "sdpOffer");
      const voice = optVal(input.voice, (v) => parseVoiceName(v));
      const instructions = optVal(input.instructions, (v) => boundedNonEmptyString(v, MAX_INSTRUCTIONS_CHARS, "instructions"));
      const brainInstructions = optVal(input.brainInstructions, (v) => boundedNonEmptyString(v, MAX_INSTRUCTIONS_CHARS, "brainInstructions"));
      const initialItems = parseInitialItems(input.initialItems);
      const dynamicTools = parseDynamicTools(input.dynamicTools);
      return {
        ...base,
        action: "start",
        sdpOffer,
        ...(voice !== undefined ? { voice } : {}),
        ...(instructions !== undefined ? { instructions } : {}),
        ...(brainInstructions !== undefined ? { brainInstructions } : {}),
        ...(initialItems?.length ? { initialItems } : {}),
        ...(dynamicTools?.length ? { dynamicTools } : {}),
      };
    }
    case "append_context":
      return { ...base, action: "append_context", role: parseRole(input.role), text: boundedNonEmptyString(input.text, MAX_CONTEXT_TEXT_CHARS, "text") };
    case "append_speech":
      return { ...base, action: "append_speech", text: boundedNonEmptyString(input.text, MAX_CONTEXT_TEXT_CHARS, "speech text") };
    case "tool_result": {
      if (typeof input.success !== "boolean") throw new Error("Invalid Codex voice tool_result success");
      return {
        ...base,
        action: "tool_result",
        callId: boundedNonEmptyString(input.callId, MAX_ID_CHARS, "callId"),
        success: input.success,
        text: boundedNonEmptyString(input.text, MAX_TOOL_RESULT_CHARS, "tool_result text"),
      };
    }
    case "poll_events": {
      const afterSeq = parseNonNegativeInt(input.afterSeq ?? 0, Number.MAX_SAFE_INTEGER, "afterSeq");
      const waitMs = optVal(input.waitMs, (v) => parseNonNegativeInt(v, MAX_POLL_WAIT_MS, "waitMs"));
      return { ...base, action: "poll_events", afterSeq, ...(waitMs !== undefined ? { waitMs } : {}) };
    }
    case "list_voices":
      return { ...base, action: "list_voices" };
    case "stop":
      return { ...base, action: "stop" };
    default:
      throw new Error("Invalid Codex voice action");
  }
}

const isSentVoiceAction = isOneOf(["append_context", "append_speech", "tool_result"] as const);

export function parseCodexVoiceResult(
  value: unknown,
  expected?: Pick<CodexVoiceRequest, "sessionId" | "action">,
): CodexVoiceResult {
  const input = record(value);
  if (!input || !isCodexVoiceSessionId(input.sessionId)) throw new Error("Invalid Codex voice result");
  const action = requireVal(actionDec(input.action), "Invalid Codex voice result action");
  if (expected && (input.sessionId !== expected.sessionId || action !== expected.action)) {
    throw new Error("Codex voice result does not match the issued request");
  }
  const status = requireVal(statusDec(input.status), "Invalid Codex voice result status");
  const sdpAnswer = optVal(input.sdpAnswer, (v) => boundedNonEmptyString(v, MAX_SDP_CHARS, "sdpAnswer"));
  const threadId = optVal(input.threadId, (v) => boundedNonEmptyString(v, MAX_ID_CHARS, "threadId"));
  const realtimeSessionId = optVal(input.realtimeSessionId, (v) => boundedNonEmptyString(v, MAX_ID_CHARS, "realtimeSessionId"));
  const events = optVal(input.events, parseVoiceEvents);
  const nextSeq = optVal(input.nextSeq, (v) => parseNonNegativeInt(v, Number.MAX_SAFE_INTEGER, "nextSeq"));
  const voices = optVal(input.voices, parseVoiceCatalog);
  const defaultVoice = optVal(input.defaultVoice, (v) => parseVoiceName(v, "defaultVoice"));
  const error = optVal(input.error, (v) => boundedNonEmptyString(v, MAX_ERROR_CHARS, "error"));
  if (status === "ready" && (action !== "start" || !sdpAnswer)) {
    throw new Error("Ready Codex voice result requires start action and sdpAnswer");
  }
  if (status === "sent" && !isSentVoiceAction(action)) {
    throw new Error("Sent Codex voice result requires append_context, append_speech, or tool_result action");
  }
  if (status === "events" && (action !== "poll_events" || events === undefined || nextSeq === undefined)) {
    throw new Error("Events Codex voice result requires poll_events action, events, and nextSeq");
  }
  if (status === "voices" && (action !== "list_voices" || voices === undefined)) {
    throw new Error("Voices Codex voice result requires list_voices action and voices");
  }
  if (status === "stopped" && action !== "stop") throw new Error("Stopped Codex voice result requires stop action");
  if (status === "failed" && !error) throw new Error("Failed Codex voice result requires error");
  return {
    sessionId: input.sessionId,
    action,
    status,
    ...(sdpAnswer !== undefined ? { sdpAnswer } : {}),
    ...(threadId !== undefined ? { threadId } : {}),
    ...(realtimeSessionId !== undefined ? { realtimeSessionId } : {}),
    ...(events !== undefined ? { events } : {}),
    ...(nextSeq !== undefined ? { nextSeq } : {}),
    ...(voices !== undefined ? { voices } : {}),
    ...(defaultVoice !== undefined ? { defaultVoice } : {}),
    ...(error !== undefined ? { error } : {}),
  };
}
