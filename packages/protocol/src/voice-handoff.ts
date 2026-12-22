import {
  isVoiceHandoffId as mbtIsVoiceHandoffId,
  parseVoiceActionJson,
  parseVoiceHandoffJson,
  projectStreamingVoiceFinalBody as mbtProjectStreamingVoiceFinalBody,
} from "#mbt/voice_harness";
import { encodeMbtSentinelJson, plainRecord } from "./plain-record.js";

/** The Web submits voiceHandoff separately. Only the Hub stamps this reserved key. */
export const VOICE_HANDOFF_KEY = "xmatrixVoiceHandoff";

export interface VoiceHandoff {
  readonly callId: string;
  readonly voiceBlockId: string;
  readonly previousHandoffId?: string;
  readonly surface?: { readonly kind: "channel" | "page"; readonly id: string };
}

export interface VoiceAction {
  readonly kind: "end_call";
  readonly callId: string;
  readonly handoffId: string;
}

export const isVoiceHandoffId = (id: unknown): id is string =>
  typeof id === "string" && mbtIsVoiceHandoffId(id);

/** No display strings, routing grants, prompt fragments or private surface titles. */
export function parseVoiceHandoff(input: unknown): VoiceHandoff | undefined {
  if (!plainRecord(input)) return undefined;
  const out = parseVoiceHandoffJson(encodeMbtSentinelJson(input));
  return out === undefined ? undefined : (JSON.parse(out) as VoiceHandoff);
}

export function voiceHandoffOf(metadata: unknown): VoiceHandoff | undefined {
  return parseVoiceHandoff(plainRecord(metadata)?.[VOICE_HANDOFF_KEY]);
}

/** This field can only be used by the exact call and execution source it names. */
export function parseVoiceAction(value: unknown): VoiceAction | undefined {
  if (!plainRecord(value)) return undefined;
  const out = parseVoiceActionJson(encodeMbtSentinelJson(value));
  return out === undefined ? undefined : (JSON.parse(out) as VoiceAction);
}

export type StreamingVoiceFinalPreview =
  | { readonly kind: "passthrough" }
  | { readonly kind: "suppressed" }
  | { readonly kind: "goodbye"; readonly text: string };

/**
 * Classifies an unpersisted streaming block body that may be a structured voice
 * `end_call` JSON payload from the very first `{`, hiding raw protocol JSON and
 * progressively exposing only the decoded `goodbye` text once it begins arriving.
 */
export function projectStreamingVoiceFinalBody(body: string): StreamingVoiceFinalPreview {
  const res = mbtProjectStreamingVoiceFinalBody(body);
  if (res.kind === "goodbye" && res.text !== undefined) {
    return { kind: "goodbye", text: res.text };
  }
  return res.kind === "suppressed" ? { kind: "suppressed" } : { kind: "passthrough" };
}
