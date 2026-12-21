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

export type StreamingVoiceFinalPreview =
  | { readonly kind: "passthrough" }
  | { readonly kind: "suppressed" }
  | { readonly kind: "goodbye"; readonly text: string };

const VOICE_FINAL_MAX_LENGTH = 600;
const VOICE_GOODBYE_MAX_LENGTH = 80;
const VOICE_GOODBYE_FORBIDDEN_RE = /[\p{C}@＠[\]⟦⟧]/u;
const VOICE_REFERENCE_PREFIX_RE = /^[a-zA-Z0-9._:-]{0,128}$/u;
const VOICE_UUID_PREFIX_RE = /^[0-9a-f-]{0,36}$/u;
const TOP_LEVEL_KEYS = ["voiceAction", "goodbye"] as const;
const ACTION_KEYS = ["kind", "callId", "handoffId"] as const;

function skipJsonWs(text: string, index: number): number {
  while (index < text.length) {
    const code = text.charCodeAt(index);
    if (code === 32 || code === 9 || code === 10 || code === 13) index += 1;
    else break;
  }
  return index;
}

interface StreamingJsonStringResult {
  readonly kind: "complete" | "partial" | "invalid";
  readonly value: string;
  readonly nextIndex: number;
}

function readStreamingJsonString(text: string, start: number): StreamingJsonStringResult {
  if (start >= text.length || text.charCodeAt(start) !== 34 /* " */) {
    return { kind: "invalid", value: "", nextIndex: start };
  }
  let i = start + 1;
  let out = "";
  while (i < text.length) {
    const ch = text[i]!;
    if (ch === "\"") {
      return { kind: "complete", value: out, nextIndex: i + 1 };
    }
    if (ch === "\\") {
      if (i + 1 >= text.length) {
        return { kind: "partial", value: out, nextIndex: text.length };
      }
      const esc = text[i + 1]!;
      if (esc === "\"" || esc === "\\" || esc === "/") {
        out += esc;
        i += 2;
      } else if (esc === "b") {
        out += "\b";
        i += 2;
      } else if (esc === "f") {
        out += "\f";
        i += 2;
      } else if (esc === "n") {
        out += "\n";
        i += 2;
      } else if (esc === "r") {
        out += "\r";
        i += 2;
      } else if (esc === "t") {
        out += "\t";
        i += 2;
      } else if (esc === "u") {
        if (i + 6 > text.length) {
          const partialHex = text.slice(i + 2);
          if (!/^[0-9a-fA-F]*$/u.test(partialHex)) {
            return { kind: "invalid", value: "", nextIndex: i };
          }
          return { kind: "partial", value: out, nextIndex: text.length };
        }
        const hex = text.slice(i + 2, i + 6);
        if (!/^[0-9a-fA-F]{4}$/u.test(hex)) {
          return { kind: "invalid", value: "", nextIndex: i };
        }
        out += String.fromCharCode(Number.parseInt(hex, 16));
        i += 6;
      } else {
        return { kind: "invalid", value: "", nextIndex: i };
      }
      continue;
    }
    if (ch.charCodeAt(0) < 0x20) {
      return { kind: "invalid", value: "", nextIndex: i };
    }
    out += ch;
    i += 1;
  }
  return { kind: "partial", value: out, nextIndex: text.length };
}

function matchesUnseenKeyPrefix(
  partial: string,
  allowed: readonly string[],
  seen: ReadonlySet<string>,
): boolean {
  return allowed.some((key) => !seen.has(key) && key.startsWith(partial));
}

function readObjectKeyAndColon(
  text: string,
  start: number,
  allowed: readonly string[],
  seen: Set<string>,
):
  | { readonly kind: "key"; readonly key: string; readonly valueStart: number }
  | { readonly kind: "partial" }
  | { readonly kind: "invalid" } {
  const key = readStreamingJsonString(text, start);
  if (key.kind === "invalid") return { kind: "invalid" };
  if (key.kind === "partial") {
    return matchesUnseenKeyPrefix(key.value, allowed, seen) ? { kind: "partial" } : { kind: "invalid" };
  }
  if (!allowed.includes(key.value) || seen.has(key.value)) return { kind: "invalid" };
  seen.add(key.value);
  let i = skipJsonWs(text, key.nextIndex);
  if (i >= text.length) return { kind: "partial" };
  if (text.charCodeAt(i) !== 58 /* : */) return { kind: "invalid" };
  i = skipJsonWs(text, i + 1);
  if (i >= text.length) return { kind: "partial" };
  return { kind: "key", key: key.value, valueStart: i };
}

function advanceObjectAfterValue(
  text: string,
  index: number,
  seenCount: number,
  expectedCount: number,
):
  | { readonly kind: "continue"; readonly nextIndex: number }
  | { readonly kind: "closed"; readonly nextIndex: number }
  | { readonly kind: "partial" }
  | { readonly kind: "invalid" } {
  const i = skipJsonWs(text, index);
  if (i >= text.length) return { kind: "partial" };
  const sep = text.charCodeAt(i);
  if (sep === 44 /* , */) {
    if (seenCount >= expectedCount) return { kind: "invalid" };
    const next = skipJsonWs(text, i + 1);
    return next >= text.length ? { kind: "partial" } : { kind: "continue", nextIndex: next };
  }
  if (sep === 125 /* } */) {
    return seenCount === expectedCount
      ? { kind: "closed", nextIndex: i + 1 }
      : { kind: "invalid" };
  }
  return { kind: "invalid" };
}

function validateStreamingVoiceActionObject(
  text: string,
  start: number,
): { readonly kind: "complete" | "partial" | "invalid"; readonly nextIndex: number } {
  if (start >= text.length || text.charCodeAt(start) !== 123 /* { */) {
    return { kind: "invalid", nextIndex: start };
  }
  let i = skipJsonWs(text, start + 1);
  if (i >= text.length) return { kind: "partial", nextIndex: i };
  const seen = new Set<string>();
  while (i < text.length) {
    if (text.charCodeAt(i) === 125 /* } */) {
      return seen.size === ACTION_KEYS.length
        ? { kind: "complete", nextIndex: i + 1 }
        : { kind: "invalid", nextIndex: i };
    }
    const member = readObjectKeyAndColon(text, i, ACTION_KEYS, seen);
    if (member.kind !== "key") return { kind: member.kind, nextIndex: text.length };
    const val = readStreamingJsonString(text, member.valueStart);
    if (val.kind === "invalid") return { kind: "invalid", nextIndex: member.valueStart };
    if (member.key === "kind") {
      const ok = val.kind === "complete" ? val.value === "end_call" : "end_call".startsWith(val.value);
      if (!ok) return { kind: "invalid", nextIndex: member.valueStart };
    } else if (member.key === "callId") {
      const ok = val.kind === "complete" ? reference(val.value) : VOICE_REFERENCE_PREFIX_RE.test(val.value);
      if (!ok) return { kind: "invalid", nextIndex: member.valueStart };
    } else if (member.key === "handoffId") {
      const ok = val.kind === "complete" ? isVoiceHandoffId(val.value) : VOICE_UUID_PREFIX_RE.test(val.value);
      if (!ok) return { kind: "invalid", nextIndex: member.valueStart };
    }
    if (val.kind === "partial") return { kind: "partial", nextIndex: val.nextIndex };
    const next = advanceObjectAfterValue(text, val.nextIndex, seen.size, ACTION_KEYS.length);
    if (next.kind === "continue") {
      i = next.nextIndex;
      continue;
    }
    if (next.kind === "closed") return { kind: "complete", nextIndex: next.nextIndex };
    return { kind: next.kind, nextIndex: text.length };
  }
  return { kind: "partial", nextIndex: i };
}

/**
 * Classifies an unpersisted streaming block body that may be a structured voice
 * `end_call` JSON payload from the very first `{`, hiding raw protocol JSON and
 * progressively exposing only the decoded `goodbye` text once it begins arriving.
 */
export function projectStreamingVoiceFinalBody(body: string): StreamingVoiceFinalPreview {
  if (!body || body.length > VOICE_FINAL_MAX_LENGTH) return { kind: "passthrough" };
  let i = skipJsonWs(body, 0);
  if (i >= body.length || body.charCodeAt(i) !== 123 /* { */) return { kind: "passthrough" };
  i = skipJsonWs(body, i + 1);
  if (i >= body.length) return { kind: "suppressed" };

  const seen = new Set<string>();
  let goodbyeText: string | undefined;
  const preview = (): StreamingVoiceFinalPreview =>
    goodbyeText && goodbyeText.length > 0
      ? { kind: "goodbye", text: goodbyeText }
      : { kind: "suppressed" };
  const finishClosed = (afterIndex: number): StreamingVoiceFinalPreview =>
    seen.size === TOP_LEVEL_KEYS.length && goodbyeText && skipJsonWs(body, afterIndex) === body.length
      ? { kind: "goodbye", text: goodbyeText }
      : { kind: "passthrough" };

  while (i < body.length) {
    if (body.charCodeAt(i) === 125 /* } */) return finishClosed(i + 1);
    const member = readObjectKeyAndColon(body, i, TOP_LEVEL_KEYS, seen);
    if (member.kind === "invalid") return { kind: "passthrough" };
    if (member.kind === "partial") return preview();

    if (member.key === "voiceAction") {
      const action = validateStreamingVoiceActionObject(body, member.valueStart);
      if (action.kind === "invalid") return { kind: "passthrough" };
      if (action.kind === "partial") return preview();
      i = action.nextIndex;
    } else {
      const val = readStreamingJsonString(body, member.valueStart);
      if (val.kind === "invalid") return { kind: "passthrough" };
      let visibleValue = val.value;
      if (val.kind === "partial" && visibleValue.length > 0) {
        const lastCode = visibleValue.charCodeAt(visibleValue.length - 1);
        if (lastCode >= 0xd800 && lastCode <= 0xdbff) {
          visibleValue = visibleValue.slice(0, -1);
        }
      }
      const candidate = visibleValue.trim();
      if (
        candidate.length > VOICE_GOODBYE_MAX_LENGTH
        || VOICE_GOODBYE_FORBIDDEN_RE.test(candidate)
        || (val.kind === "complete" && candidate.length === 0)
      ) {
        return { kind: "passthrough" };
      }
      if (candidate.length > 0) goodbyeText = candidate;
      if (val.kind === "partial") return preview();
      i = val.nextIndex;
    }

    const next = advanceObjectAfterValue(body, i, seen.size, TOP_LEVEL_KEYS.length);
    if (next.kind === "continue") {
      i = next.nextIndex;
      continue;
    }
    if (next.kind === "closed") return finishClosed(next.nextIndex);
    return next.kind === "partial" ? preview() : { kind: "passthrough" };
  }
  return preview();
}
