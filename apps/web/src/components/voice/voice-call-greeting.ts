import type { VoiceActiveSurface } from "./space-voice-context";

/**
 * Pure opening-greeting prompt builder for Codex Live Voice.
 *
 * Triggers right after WebRTC audio connects so the voice companion greets
 * the user first and naturally starts the conversation without waiting for
 * the human to break the silence.
 */

const HAN_SCRIPT_RE = /\p{Script=Han}/u;
const KANA_SCRIPT_RE = /[\p{Script=Hiragana}\p{Script=Katakana}]/u;
const HANGUL_SCRIPT_RE = /\p{Script=Hangul}/u;

export type VoiceGreetingLanguage = "zh" | "ja" | "ko" | "en";

export function extractGreetingDisplayName(memberName: string | null | undefined): string | null {
  const trimmed = (memberName ?? "").trim();
  if (!trimmed) return null;
  if (/^(?:human|user|member|guest)$/iu.test(trimmed)) return null;
  if (trimmed.includes("@")) return null;
  return trimmed.slice(0, 48);
}

/**
 * Infers the most natural greeting language from active Space/surface text first
 * (so Chinese workspaces greet in Chinese even when the OS/browser UI is en-US),
 * then falls back to `navigator.language`.
 */
export function inferVoiceGreetingLanguage(input: {
  browserLanguage?: string | null;
  spaceName?: string | null;
  surfaceTitle?: string | null;
  sampleText?: string | null;
}): VoiceGreetingLanguage {
  const combined = [input.surfaceTitle, input.sampleText, input.spaceName]
    .filter((part): part is string => typeof part === "string" && part.trim().length > 0)
    .join(" ");

  if (KANA_SCRIPT_RE.test(combined)) return "ja";
  if (HANGUL_SCRIPT_RE.test(combined)) return "ko";
  if (HAN_SCRIPT_RE.test(combined)) return "zh";

  const locale = (input.browserLanguage ?? "").trim().toLowerCase();
  if (locale.startsWith("zh")) return "zh";
  if (locale.startsWith("ja")) return "ja";
  if (locale.startsWith("ko")) return "ko";
  return "en";
}

function languageDirective(language: VoiceGreetingLanguage): string {
  if (language === "zh") return "Chinese";
  if (language === "ja") return "Japanese";
  if (language === "ko") return "Korean";
  return "English";
}

/**
 * Builds the proactive `[Voice Call Connected]` prompt sent via `append_speech`
 * once live audio is ready, instructing the companion to greet the user warmly
 * and leave the floor open for the human.
 */
export function buildVoiceOpeningGreetingPrompt(input: {
  memberName?: string | null;
  spaceName: string;
  activeSurface: VoiceActiveSurface;
  sampleText?: string | null;
  browserLanguage?: string | null;
}): string {
  const displayName = extractGreetingDisplayName(input.memberName);
  const language = inferVoiceGreetingLanguage({
    browserLanguage: input.browserLanguage,
    spaceName: input.spaceName,
    surfaceTitle: input.activeSurface.title,
    sampleText: input.sampleText,
  });
  // The title helps infer language locally. It is not a topic to introduce.
  const who = displayName ? JSON.stringify(displayName) : "the user";
  return `[Voice Call Connected] Greet ${who} first. Say one short hello aloud in ${languageDirective(language)} now, then wait. If the user has already started speaking, skip the greeting and listen.`;
}

export const VOICE_OPENING_REMINDER =
  "[Voice Call Connected] Only if neither of you has spoken yet, say the requested short hello aloud now. Otherwise stay silent.";
