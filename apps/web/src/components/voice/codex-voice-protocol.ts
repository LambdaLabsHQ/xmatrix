// Pure protocol helpers for browser-side Codex WebRTC live voice (`oai-events`).

export const CODEX_VOICE_CONTEXT_MAX_BYTES = 480;
export const DEFAULT_MAX_CONTEXT_CHUNKS = 16;

export type VoiceUiState = "idle" | "connecting" | "live" | "muted" | "error";

export type VoiceStatusTone = "settled" | "attention" | "secondary" | "alert";

export interface VoiceControlStatus {
  label: string;
  tone: VoiceStatusTone;
}

export interface CodexVoiceOption {
  value: string;
  label: string;
  hint?: string;
}

export function deriveVoiceControlStatus(input: {
  uiState: VoiceUiState;
  detail?: string | null;
  lastAction: string | null;
  hasInlineHandoffStatus?: boolean;
  activeWatchCount: number;
  hasPendingSend: boolean;
}): VoiceControlStatus {
  if (input.uiState === "idle") return { label: "Call", tone: "secondary" };
  if (input.uiState === "connecting") {
    const retrying = Boolean(input.detail && /^retrying\b/iu.test(input.detail.trim()));
    return { label: retrying ? "Retrying…" : "Connecting…", tone: "attention" };
  }
  if (input.uiState === "error") return { label: "Call failed", tone: "alert" };
  if (input.uiState === "muted") return { label: "Muted", tone: "secondary" };
  if (input.hasPendingSend) return { label: "Confirm send", tone: "attention" };
  const action = input.lastAction?.trim() ?? "";
  if (/^ending call\b/iu.test(action)) return { label: "Ending call…", tone: "secondary" };
  if (!input.hasInlineHandoffStatus && /^thinking\b/iu.test(action)) {
    return { label: "Thinking…", tone: "attention" };
  }
  if (input.activeWatchCount > 0) {
    return {
      label: input.activeWatchCount === 1 ? "Watching" : `Watching · ${input.activeWatchCount}`,
      tone: "attention",
    };
  }
  return { label: "Live", tone: "settled" };
}

export function formatVoiceWatchSummary(
  watches: readonly {
    label: string;
    mode: "event" | "poll" | "hybrid";
    intervalSeconds: number | null;
  }[],
): string {
  if (watches.length === 0) return "";
  if (watches.length === 1) {
    const watch = watches[0]!;
    const modeLabel =
      watch.mode === "event"
        ? "event"
        : watch.mode === "poll"
          ? watch.intervalSeconds != null
            ? `poll ${watch.intervalSeconds}s`
            : "poll"
          : "live";
    return `${watch.label} · ${modeLabel}`;
  }
  return `${watches.length} targets (${watches.map((watch) => watch.label).join(", ")})`;
}

export function formatCodexVoiceLabel(voice: string): string {
  const parts = voice.trim().split(/[_-]+/u).filter(Boolean);
  if (parts.length === 0) return voice;
  return parts
    .map((part, index) => (index === 0 ? `${part[0]!.toUpperCase()}${part.slice(1)}` : part))
    .join(" ");
}

export function buildCodexVoiceOptions(input: {
  voices: readonly string[] | null;
  defaultVoice?: string;
  preferredVoice: string | null;
}): CodexVoiceOption[] {
  const options: CodexVoiceOption[] = [
    {
      value: "",
      label: input.defaultVoice ? `Default (${formatCodexVoiceLabel(input.defaultVoice)})` : "Default",
    },
  ];
  const seen = new Set<string>();
  for (const voice of input.voices ?? []) {
    if (!voice || seen.has(voice)) continue;
    seen.add(voice);
    options.push({
      value: voice,
      label: formatCodexVoiceLabel(voice),
      ...(voice === input.defaultVoice ? { hint: "Default" } : {}),
    });
  }
  if (input.preferredVoice && !seen.has(input.preferredVoice)) {
    options.push({
      value: input.preferredVoice,
      label: formatCodexVoiceLabel(input.preferredVoice),
      hint: "Saved",
    });
  }
  return options;
}

export function resolveInitialVoiceSelection(input: {
  voices: readonly string[] | null;
  defaultVoice?: string;
}): string | null {
  const voices = input.voices ?? [];
  if (input.defaultVoice && (voices.length === 0 || voices.includes(input.defaultVoice))) {
    return input.defaultVoice;
  }
  return voices[0] ?? null;
}

export function shouldPromptForFirstVoice(input: {
  preferenceLoaded: boolean;
  preferredVoice: string | null;
}): boolean {
  return input.preferenceLoaded && input.preferredVoice === null;
}

const utf8Encoder = new TextEncoder();

export type ParsedVoiceServerEvent =
  | { kind: "user_delta"; text: string }
  | { kind: "assistant_delta"; text: string }
  | { kind: "user_done"; text: string }
  | { kind: "assistant_done"; text: string }
  | { kind: "session_started" }
  | { kind: "response_done" }
  | { kind: "context_appended" }
  | { kind: "turn_started" }
  | { kind: "speech_started" }
  | { kind: "output_audio_started" }
  | { kind: "output_audio_stopped" }
  | { kind: "delegation"; itemId: string; text: string }
  | { kind: "error"; message: string }
  | { kind: "ignore" };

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
  if (current && chunks.length < maxChunks) chunks.push(current);
  return chunks;
}

const SIMPLE_EVENTS: Record<string, ParsedVoiceServerEvent> = {
  "session.started": { kind: "session_started" },
  "session.context.appended": { kind: "context_appended" },
  "response.done": { kind: "response_done" },
  "input_audio_buffer.speech_started": { kind: "speech_started" },
  "output_audio_buffer.started": { kind: "output_audio_started" },
  "output_audio_buffer.stopped": { kind: "output_audio_stopped" },
  "output_audio_buffer.cleared": { kind: "output_audio_stopped" },
};

const IGNORE: ParsedVoiceServerEvent = { kind: "ignore" };

export function parseVoiceServerEvent(raw: unknown): ParsedVoiceServerEvent {
  if (typeof raw !== "string") return IGNORE;
  let parsed: Record<string, unknown>;
  try {
    parsed = JSON.parse(raw) as Record<string, unknown>;
  } catch {
    return IGNORE;
  }
  const type = typeof parsed.type === "string" ? parsed.type : "";
  if (SIMPLE_EVENTS[type]) return SIMPLE_EVENTS[type]!;

  switch (type) {
    case "turn.created": {
      const role = (parsed.turn as { role?: string } | undefined)?.role;
      return role === "user" || role === "assistant" ? { kind: "turn_started" } : IGNORE;
    }
    case "turn.done": {
      const turn = parsed.turn as { role?: string; transcript?: string } | undefined;
      const text = typeof turn?.transcript === "string" ? turn.transcript.trim() : "";
      if (!text) return IGNORE;
      if (turn?.role === "user") return { kind: "user_done", text };
      if (turn?.role === "assistant") return { kind: "assistant_done", text };
      return IGNORE;
    }
    case "input_transcript.added":
    case "output_transcript.added": {
      const item = parsed.item as { text?: string } | undefined;
      const text = typeof item?.text === "string" ? item.text : "";
      if (!text) return IGNORE;
      return {
        kind: type === "input_transcript.added" ? "user_delta" : "assistant_delta",
        text,
      };
    }
    case "conversation.item.input_audio_transcription.completed": {
      const text = typeof parsed.transcript === "string" ? parsed.transcript.trim() : "";
      return text ? { kind: "user_done", text } : IGNORE;
    }
    case "response.audio_transcript.delta":
    case "response.output_audio_transcript.delta": {
      const text = typeof parsed.delta === "string" ? parsed.delta : "";
      return text ? { kind: "assistant_delta", text } : IGNORE;
    }
    case "response.audio_transcript.done":
    case "response.output_audio_transcript.done": {
      const text = typeof parsed.transcript === "string" ? parsed.transcript.trim() : "";
      return text ? { kind: "assistant_done", text } : IGNORE;
    }
    case "delegation.created": {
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
      return IGNORE;
    }
    case "error": {
      const errObj = parsed.error as { message?: string } | undefined;
      const message =
        (typeof errObj?.message === "string" && errObj.message.trim()) ||
        (typeof parsed.message === "string" && parsed.message.trim()) ||
        "Codex voice session error";
      return { kind: "error", message };
    }
    default:
      return IGNORE;
  }
}
