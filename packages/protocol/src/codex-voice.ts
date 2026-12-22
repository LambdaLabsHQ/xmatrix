import {
  isCodexVoiceName as mbtIsCodexVoiceName,
  isCodexVoiceRequestId as mbtIsCodexVoiceRequestId,
  isCodexVoiceSessionId as mbtIsCodexVoiceSessionId,
  parseCodexVoicePreferenceJson,
  parseCodexVoiceRequestJson,
  parseCodexVoiceResultJson,
} from "#mbt/voice_harness";
import { encodeTrackedMbtSentinelJson, unshieldLoneSurrogatesInValue } from "./plain-record.js";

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

export function isCodexVoiceName(value: unknown): value is string {
  return typeof value === "string" && mbtIsCodexVoiceName(value);
}

export function parseCodexVoicePreference(value: unknown): CodexVoicePreference {
  const { raw } = encodeTrackedMbtSentinelJson(value);
  const res = parseCodexVoicePreferenceJson(raw);
  if (!res.ok) throw new Error(res.value);
  return JSON.parse(res.value) as CodexVoicePreference;
}

export function isCodexVoiceRequestId(value: unknown): value is string {
  return typeof value === "string" && mbtIsCodexVoiceRequestId(value);
}

/** @testonly */
export function isCodexVoiceSessionId(value: unknown): value is string {
  return typeof value === "string" && mbtIsCodexVoiceSessionId(value);
}

export function parseCodexVoiceRequest(value: unknown): CodexVoiceRequest {
  const { raw, shielded } = encodeTrackedMbtSentinelJson(value);
  const res = parseCodexVoiceRequestJson(raw);
  if (!res.ok) throw new Error(res.value);
  const parsed = JSON.parse(res.value) as CodexVoiceRequest;
  return shielded ? unshieldLoneSurrogatesInValue(parsed) : parsed;
}

export function parseCodexVoiceResult(
  value: unknown,
  expected?: Pick<CodexVoiceRequest, "sessionId" | "action">,
): CodexVoiceResult {
  const { raw, shielded } = encodeTrackedMbtSentinelJson(value);
  const res = parseCodexVoiceResultJson(
    raw,
    expected !== undefined,
    expected?.sessionId ?? "",
    expected?.action ?? "",
  );
  if (!res.ok) throw new Error(res.value);
  const parsed = JSON.parse(res.value) as CodexVoiceResult;
  return shielded ? unshieldLoneSurrogatesInValue(parsed) : parsed;
}
