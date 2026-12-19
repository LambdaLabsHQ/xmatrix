import { plainRecord } from "./plain-record.js";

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

const reference = (id: unknown): id is string =>
  typeof id === "string" && /^[a-zA-Z0-9._:-]{1,128}$/u.test(id);
export const isVoiceHandoffId = (id: unknown): id is string =>
  typeof id === "string" && /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/u.test(id);

/** No display strings, routing grants, prompt fragments or private surface titles. */
export function parseVoiceHandoff(input: unknown): VoiceHandoff | undefined {
  const raw = plainRecord(input);
  if (!raw || Object.keys(raw).some(key => !["callId", "voiceBlockId", "previousHandoffId", "surface"].includes(key)) ||
      !reference(raw.callId) || !reference(raw.voiceBlockId) ||
      (raw.previousHandoffId !== undefined && !isVoiceHandoffId(raw.previousHandoffId))) return;
  const { callId, voiceBlockId, previousHandoffId } = raw;
  const handoff = { callId, voiceBlockId, ...(previousHandoffId ? { previousHandoffId } : {}) };
  if (raw.surface === undefined) return handoff;
  const surface = plainRecord(raw.surface);
  if (!surface || Object.keys(surface).length !== 2 || !reference(surface.id) ||
      (surface.kind !== "page" && surface.kind !== "channel")) return;
  return { ...handoff, surface: { kind: surface.kind, id: surface.id } };
}

export function voiceHandoffOf(metadata: unknown): VoiceHandoff | undefined {
  return parseVoiceHandoff(plainRecord(metadata)?.[VOICE_HANDOFF_KEY]);
}

/** This field can only be used by the exact call and execution source it names. */
export function parseVoiceAction(value: unknown): VoiceAction | undefined {
  const raw = plainRecord(value);
  if (raw && Object.keys(raw).length === 3 && raw.kind === "end_call" &&
      reference(raw.callId) && isVoiceHandoffId(raw.handoffId)) {
    return { kind: "end_call", callId: raw.callId, handoffId: raw.handoffId };
  }
  return undefined;
}
