import { plainRecord as record } from "./plain-record.js";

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

export const CODEX_VOICE_ACTIONS = ["start", "append_context", "stop"] as const;
export type CodexVoiceAction = (typeof CODEX_VOICE_ACTIONS)[number];

export const CODEX_VOICE_ROLES = ["user", "developer", "assistant"] as const;
export type CodexVoiceRole = (typeof CODEX_VOICE_ROLES)[number];

export const CODEX_VOICE_RESULT_STATUSES = ["ready", "sent", "stopped", "failed"] as const;
export type CodexVoiceResultStatus = (typeof CODEX_VOICE_RESULT_STATUSES)[number];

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
const MAX_SDP_CHARS = 65_536;
const MAX_INSTRUCTIONS_CHARS = 8_192;
const MAX_INITIAL_ITEMS = 16;
const MAX_INITIAL_ITEM_TEXT_CHARS = 2_048;
const MAX_CONTEXT_TEXT_CHARS = 4_096;
const MAX_ID_CHARS = 128;
const MAX_ERROR_CHARS = 1_024;

export interface CodexVoiceInitialItem {
  role: CodexVoiceRole;
  text: string;
}

export interface CodexVoiceStartRequest {
  requestId: string;
  sessionId: string;
  action: "start";
  sdpOffer: string;
  voice?: string;
  instructions?: string;
  initialItems?: CodexVoiceInitialItem[];
}

export interface CodexVoiceAppendContextRequest {
  requestId: string;
  sessionId: string;
  action: "append_context";
  role: CodexVoiceRole;
  text: string;
}

export interface CodexVoiceStopRequest {
  requestId: string;
  sessionId: string;
  action: "stop";
}

export type CodexVoiceRequest =
  | CodexVoiceStartRequest
  | CodexVoiceAppendContextRequest
  | CodexVoiceStopRequest;

export interface CodexVoiceResult {
  sessionId: string;
  action: CodexVoiceAction;
  status: CodexVoiceResultStatus;
  sdpAnswer?: string;
  threadId?: string;
  realtimeSessionId?: string;
  error?: string;
}

export interface CodexVoiceActionStatus {
  controlId: string;
  status: "queued" | "running" | "ready" | "sent" | "stopped" | "failed" | "expired";
  requestedAt?: string;
  completedAt?: string;
  sessionId?: string;
  action?: CodexVoiceAction;
  sdpAnswer?: string;
  threadId?: string;
  realtimeSessionId?: string;
  error?: string;
}

export type CodexVoiceAvailability =
  | {
      available: true;
      machineId: string;
      machineName: string;
      daemonId: string;
    }
  | {
      available: false;
      reason: CodexVoiceUnavailableReason;
      machineName?: string;
      message: string;
    };

function boundedNonEmptyString(value: unknown, maxChars: number, label: string): string {
  if (typeof value !== "string" || !value.trim() || value.length > maxChars) {
    throw new Error(`Invalid Codex voice ${label}`);
  }
  return value;
}

function parseRole(value: unknown): CodexVoiceRole {
  if (typeof value !== "string" || !(CODEX_VOICE_ROLES as readonly string[]).includes(value)) {
    throw new Error("Invalid Codex voice role");
  }
  return value as CodexVoiceRole;
}

function parseInitialItems(value: unknown): CodexVoiceInitialItem[] | undefined {
  if (value === undefined) return undefined;
  if (!Array.isArray(value) || value.length > MAX_INITIAL_ITEMS) {
    throw new Error("Invalid Codex voice initialItems");
  }
  return value.map((entry) => {
    const item = record(entry);
    if (!item) throw new Error("Invalid Codex voice initial item");
    return {
      role: parseRole(item.role),
      text: boundedNonEmptyString(item.text, MAX_INITIAL_ITEM_TEXT_CHARS, "initial item text"),
    };
  });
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
  const action = input.action;
  if (action === "start") {
    const sdpOffer = boundedNonEmptyString(input.sdpOffer, MAX_SDP_CHARS, "sdpOffer");
    const voice = input.voice === undefined
      ? undefined
      : typeof input.voice === "string" && VOICE_NAME.test(input.voice)
        ? input.voice
        : (() => { throw new Error("Invalid Codex voice name"); })();
    const instructions = input.instructions === undefined
      ? undefined
      : boundedNonEmptyString(input.instructions, MAX_INSTRUCTIONS_CHARS, "instructions");
    const initialItems = parseInitialItems(input.initialItems);
    return {
      requestId: input.requestId,
      sessionId: input.sessionId,
      action: "start",
      sdpOffer,
      ...(voice !== undefined ? { voice } : {}),
      ...(instructions !== undefined ? { instructions } : {}),
      ...(initialItems !== undefined && initialItems.length > 0 ? { initialItems } : {}),
    };
  }
  if (action === "append_context") {
    return {
      requestId: input.requestId,
      sessionId: input.sessionId,
      action: "append_context",
      role: parseRole(input.role),
      text: boundedNonEmptyString(input.text, MAX_CONTEXT_TEXT_CHARS, "text"),
    };
  }
  if (action === "stop") {
    return {
      requestId: input.requestId,
      sessionId: input.sessionId,
      action: "stop",
    };
  }
  throw new Error("Invalid Codex voice action");
}

export function parseCodexVoiceResult(
  value: unknown,
  expected?: Pick<CodexVoiceRequest, "sessionId" | "action">,
): CodexVoiceResult {
  const input = record(value);
  if (!input || !isCodexVoiceSessionId(input.sessionId)) {
    throw new Error("Invalid Codex voice result");
  }
  const action = input.action;
  if (typeof action !== "string" || !(CODEX_VOICE_ACTIONS as readonly string[]).includes(action)) {
    throw new Error("Invalid Codex voice result action");
  }
  if (expected && (input.sessionId !== expected.sessionId || action !== expected.action)) {
    throw new Error("Codex voice result does not match the issued request");
  }
  const status = input.status;
  if (typeof status !== "string" || !(CODEX_VOICE_RESULT_STATUSES as readonly string[]).includes(status)) {
    throw new Error("Invalid Codex voice result status");
  }
  const sdpAnswer = input.sdpAnswer === undefined
    ? undefined
    : boundedNonEmptyString(input.sdpAnswer, MAX_SDP_CHARS, "sdpAnswer");
  const threadId = input.threadId === undefined
    ? undefined
    : boundedNonEmptyString(input.threadId, MAX_ID_CHARS, "threadId");
  const realtimeSessionId = input.realtimeSessionId === undefined
    ? undefined
    : boundedNonEmptyString(input.realtimeSessionId, MAX_ID_CHARS, "realtimeSessionId");
  const error = input.error === undefined
    ? undefined
    : boundedNonEmptyString(input.error, MAX_ERROR_CHARS, "error");
  if (status === "ready" && (action !== "start" || !sdpAnswer)) {
    throw new Error("Ready Codex voice result requires start action and sdpAnswer");
  }
  if (status === "sent" && action !== "append_context") {
    throw new Error("Sent Codex voice result requires append_context action");
  }
  if (status === "stopped" && action !== "stop") {
    throw new Error("Stopped Codex voice result requires stop action");
  }
  if (status === "failed" && !error) {
    throw new Error("Failed Codex voice result requires error");
  }
  return {
    sessionId: input.sessionId,
    action: action as CodexVoiceAction,
    status: status as CodexVoiceResultStatus,
    ...(sdpAnswer !== undefined ? { sdpAnswer } : {}),
    ...(threadId !== undefined ? { threadId } : {}),
    ...(realtimeSessionId !== undefined ? { realtimeSessionId } : {}),
    ...(error !== undefined ? { error } : {}),
  };
}
