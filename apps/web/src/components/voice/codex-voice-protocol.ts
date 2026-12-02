/**
 * Pure protocol helpers for browser-side Codex WebRTC live voice (`oai-events`).
 *
 * Kept DOM/WebRTC-free so UTF-8 byte chunking and Frameless Bidi (v3) / Realtime
 * event parsing can be unit tested directly under Node.
 */

export const CODEX_VOICE_CONTEXT_MAX_BYTES = 480;
const DEFAULT_MAX_CONTEXT_CHUNKS = 4;

const utf8Encoder = new TextEncoder();

export type ParsedVoiceServerEvent =
  | { kind: "user_delta"; text: string }
  | { kind: "assistant_delta"; text: string }
  | { kind: "user_done"; text: string }
  | { kind: "assistant_done"; text: string }
  | { kind: "response_done" }
  | { kind: "delegation"; itemId: string; text: string }
  | { kind: "error"; message: string }
  | { kind: "ignore" };

/**
 * Split text into UTF-8 byte-bounded chunks without breaking multi-byte
 * characters or UTF-16 surrogate pairs. OpenAI's Frameless Bidi realtime
 * endpoint rejects `context.append` payloads above 500 bytes.
 */
export function chunkVoiceContextUtf8(
  rawText: string,
  maxBytes = CODEX_VOICE_CONTEXT_MAX_BYTES,
  maxChunks = DEFAULT_MAX_CONTEXT_CHUNKS,
): string[] {
  const trimmed = rawText.trim();
  if (!trimmed || maxBytes <= 0 || maxChunks <= 0) return [];

  const chunks: string[] = [];
  let current = "";
  let currentBytes = 0;

  for (const symbol of trimmed) {
    const symbolBytes = utf8Encoder.encode(symbol).length;
    if (symbolBytes > maxBytes) continue;
    if (currentBytes + symbolBytes > maxBytes) {
      if (current) {
        chunks.push(current);
        if (chunks.length >= maxChunks) return chunks;
      }
      current = symbol;
      currentBytes = symbolBytes;
    } else {
      current += symbol;
      currentBytes += symbolBytes;
    }
  }

  if (current && chunks.length < maxChunks) {
    chunks.push(current);
  }
  return chunks;
}

export function parseVoiceServerEvent(raw: unknown): ParsedVoiceServerEvent {
  if (typeof raw !== "string") return { kind: "ignore" };
  let parsed: Record<string, unknown>;
  try {
    parsed = JSON.parse(raw) as Record<string, unknown>;
  } catch {
    return { kind: "ignore" };
  }

  const type = typeof parsed.type === "string" ? parsed.type : "";
  if (type === "turn.done") {
    const turn = parsed.turn as { role?: string; transcript?: string } | undefined;
    const text = typeof turn?.transcript === "string" ? turn.transcript.trim() : "";
    if (!text) return { kind: "ignore" };
    if (turn?.role === "user") return { kind: "user_done", text };
    if (turn?.role === "assistant") return { kind: "assistant_done", text };
    return { kind: "ignore" };
  }

  if (type === "input_transcript.added") {
    const item = parsed.item as { text?: string } | undefined;
    const text = typeof item?.text === "string" ? item.text : "";
    return text ? { kind: "user_delta", text } : { kind: "ignore" };
  }

  if (type === "output_transcript.added") {
    const item = parsed.item as { text?: string } | undefined;
    const text = typeof item?.text === "string" ? item.text : "";
    return text ? { kind: "assistant_delta", text } : { kind: "ignore" };
  }

  if (type === "conversation.item.input_audio_transcription.completed") {
    const text = typeof parsed.transcript === "string" ? parsed.transcript.trim() : "";
    return text ? { kind: "user_done", text } : { kind: "ignore" };
  }

  if (type === "response.audio_transcript.delta" || type === "response.output_audio_transcript.delta") {
    const text = typeof parsed.delta === "string" ? parsed.delta : "";
    return text ? { kind: "assistant_delta", text } : { kind: "ignore" };
  }

  if (type === "response.audio_transcript.done" || type === "response.output_audio_transcript.done") {
    const text = typeof parsed.transcript === "string" ? parsed.transcript.trim() : "";
    return text ? { kind: "assistant_done", text } : { kind: "ignore" };
  }

  if (type === "response.done") {
    return { kind: "response_done" };
  }

  if (type === "delegation.created") {
    const item = parsed.item as {
      id?: string;
      type?: string;
      target?: string;
      content?: Array<{ type?: string; text?: string }>;
    } | undefined;
    if (item?.type === "delegation" && item.target === "client" && typeof item.id === "string") {
      const text = (item.content ?? [])
        .filter((c) => c.type === "input_text" && typeof c.text === "string")
        .map((c) => c.text!)
        .join("")
        .trim();
      if (text) return { kind: "delegation", itemId: item.id, text };
    }
    return { kind: "ignore" };
  }

  if (type === "error") {
    const errObj = parsed.error as { message?: string } | undefined;
    const message =
      (typeof errObj?.message === "string" && errObj.message.trim()) ||
      (typeof parsed.message === "string" && parsed.message.trim()) ||
      "Codex voice session error";
    return { kind: "error", message };
  }

  return { kind: "ignore" };
}
