/**
 * Shared protocol primitives for live & sealed Voice Transcript Blocks inside
 * xMatrix Channels.
 *
 * Design invariants:
 * - Markdown bodies always begin with `**Voice transcript**` so Hub's existing
 *   `voiceTranscript` checkpoint authority guard, CLI history readers, and
 *   Agents continue to read plain Markdown cleanly without a schema migration.
 * - Structured block metadata (`voiceBlock`) travels in ordinary caller
 *   metadata and records call/segment identity (`callId`, `mode`,
 *   `segmentIndex`, timestamps, optional anchor block).
 * - Placement under concurrent human/Agent editing is governed by one pure
 *   decision function (`decideVoiceBlockPlacement`): accumulate in place while
 *   at the frontier, and seal + start a fresh continuation segment whenever
 *   another participant writes a newer block, an explicit block anchor changes,
 *   or a long silence gap elapses.
 */

import { sanitizeSingleLine } from "./block-fold.js";
import { plainRecord } from "./plain-record.js";

export const VOICE_BLOCK_METADATA_KEY = "voiceBlock" as const;
export const VOICE_TRANSCRIPT_HEADER = "**Voice transcript**" as const;
export const DEFAULT_VOICE_SILENCE_SPLIT_MS = 180_000;

export type VoiceSessionMode = "global" | "channel";

export interface VoiceBlockMetadata {
  readonly callId: string;
  readonly mode: VoiceSessionMode;
  readonly segmentIndex: number;
  readonly startedAt: string;
  readonly sealedAt?: string;
  readonly anchorMessageId?: string;
  readonly participantName?: string;
}

export interface ParsedVoiceTranscriptTurn {
  readonly role: "user" | "assistant";
  readonly speaker: string;
  readonly text: string;
}

export interface ParsedVoiceTranscriptBlock {
  readonly turns: readonly ParsedVoiceTranscriptTurn[];
  readonly omittedEarlier: boolean;
  readonly metadata?: VoiceBlockMetadata;
}

export interface VoiceBlockPlacementState {
  readonly messageId: string;
  readonly segmentIndex: number;
  readonly lastTurnAt: number;
  readonly anchorMessageId?: string | null;
}

export type VoiceBlockPlacementDecision =
  | {
      readonly action: "create_new";
      readonly segmentIndex: number;
      readonly underMessageId?: string;
    }
  | {
      readonly action: "update_in_place";
      readonly messageId: string;
    }
  | {
      readonly action: "seal_and_create";
      readonly sealMessageId: string;
      readonly nextSegmentIndex: number;
      readonly underMessageId?: string;
      readonly reason: "external_write" | "anchor_changed" | "silence_gap";
    };

const MAX_CALL_ID_CHARS = 128;
const MAX_ANCHOR_ID_CHARS = 160;
const MAX_PARTICIPANT_CHARS = 80;
const MAX_SUMMARY_EXCERPT_CHARS = 96;

function validIsoTimestamp(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  if (!trimmed || !Number.isFinite(Date.parse(trimmed))) return undefined;
  return trimmed;
}

/** Validates and normalizes `voiceBlock` metadata attached to a transcript message. */
export function normalizeVoiceBlockMetadata(value: unknown): VoiceBlockMetadata | undefined {
  const raw = plainRecord(value);
  if (!raw) return undefined;
  const callId = sanitizeSingleLine(raw.callId, MAX_CALL_ID_CHARS);
  if (!callId) return undefined;
  const mode: VoiceSessionMode = raw.mode === "channel" ? "channel" : "global";
  const rawSegment = raw.segmentIndex;
  const segmentIndex =
    typeof rawSegment === "number" && Number.isInteger(rawSegment) && rawSegment >= 1
      ? rawSegment
      : 1;
  const startedAt = validIsoTimestamp(raw.startedAt);
  if (!startedAt) return undefined;
  const sealedAt = validIsoTimestamp(raw.sealedAt);
  const anchorMessageId = sanitizeSingleLine(raw.anchorMessageId, MAX_ANCHOR_ID_CHARS);
  const participantName = sanitizeSingleLine(raw.participantName, MAX_PARTICIPANT_CHARS);
  return {
    callId,
    mode,
    segmentIndex,
    startedAt,
    ...(sealedAt ? { sealedAt } : {}),
    ...(anchorMessageId ? { anchorMessageId } : {}),
    ...(participantName ? { participantName } : {}),
  };
}

/** Extracts validated `VoiceBlockMetadata` from a Channel message's metadata record. */
export function voiceBlockOf(metadata: unknown): VoiceBlockMetadata | undefined {
  const root = plainRecord(metadata);
  if (!root) return undefined;
  return normalizeVoiceBlockMetadata(root[VOICE_BLOCK_METADATA_KEY]);
}

/** Returns true when a Channel block is a dedicated Voice Transcript Block (structured or legacy). */
export function isVoiceTranscriptBlock(input: {
  readonly body?: string;
  readonly metadata?: unknown;
}): boolean {
  if (voiceBlockOf(input.metadata)) return true;
  if (typeof input.body !== "string") return false;
  const trimmed = input.body.trimStart();
  return (
    trimmed === VOICE_TRANSCRIPT_HEADER
    || trimmed.startsWith(`${VOICE_TRANSCRIPT_HEADER}\n`)
    || trimmed.startsWith(`${VOICE_TRANSCRIPT_HEADER}\r\n`)
  );
}

const TURN_LINE_RE = /^-\s+\*\*([^*]+)\*\*:\s*(.+)$/u;
const OMITTED_LINE_RE = /^-\s+_…\s*earlier turns omitted_$/iu;

/**
 * Parses a Voice Transcript Block's Markdown body + optional `voiceBlock`
 * metadata into structured speaker turns for dedicated rendering.
 */
export function parseVoiceTranscriptBlock(input: {
  readonly body?: string;
  readonly metadata?: unknown;
}): ParsedVoiceTranscriptBlock | null {
  if (!isVoiceTranscriptBlock(input)) return null;
  const metadata = voiceBlockOf(input.metadata);
  const body = typeof input.body === "string" ? input.body : "";
  const lines = body.replace(/\r\n/gu, "\n").split("\n");
  const turns: ParsedVoiceTranscriptTurn[] = [];
  let omittedEarlier = false;

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line === VOICE_TRANSCRIPT_HEADER) continue;
    if (OMITTED_LINE_RE.test(line)) {
      omittedEarlier = true;
      continue;
    }
    const match = TURN_LINE_RE.exec(line);
    if (match) {
      const speaker = match[1]!.trim();
      const text = match[2]!.trim();
      if (!text) continue;
      const role: "user" | "assistant" =
        speaker.toLowerCase() === "voice" || speaker.toLowerCase() === "assistant"
          ? "assistant"
          : "user";
      turns.push({ role, speaker, text });
    } else if (turns.length > 0) {
      const prev = turns[turns.length - 1]!;
      turns[turns.length - 1] = {
        ...prev,
        text: `${prev.text}\n${line}`,
      };
    }
  }

  return {
    turns,
    omittedEarlier,
    ...(metadata ? { metadata } : {}),
  };
}

/** Formats a compact elapsed duration label (e.g. `42s`, `3m 15s`, `1h 05m`). */
export function formatVoiceDuration(durationMs: number): string {
  const totalSeconds = Math.max(0, Math.floor(durationMs / 1_000));
  if (totalSeconds < 60) return `${totalSeconds}s`;
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  if (minutes < 60) {
    return seconds > 0 ? `${minutes}m ${seconds}s` : `${minutes}m`;
  }
  const hours = Math.floor(minutes / 60);
  const remMinutes = minutes % 60;
  return remMinutes > 0
    ? `${hours}h ${String(remMinutes).padStart(2, "0")}m`
    : `${hours}h`;
}

/**
 * Derives a compact 1-line fold summary for a sealed Voice Transcript Block,
 * preferring the first spoken user turn and appending compact turn/duration metadata.
 */
export function deriveVoiceBlockSummary(
  turns: readonly Pick<ParsedVoiceTranscriptTurn, "role" | "text">[],
  options?: {
    readonly segmentIndex?: number;
    readonly durationMs?: number;
    readonly maxExcerptChars?: number;
  },
): string {
  const maxExcerptChars = options?.maxExcerptChars ?? MAX_SUMMARY_EXCERPT_CHARS;
  const firstUser = turns.find((turn) => turn.role === "user" && turn.text.trim().length > 0);
  const firstAny = firstUser ?? turns.find((turn) => turn.text.trim().length > 0);
  const excerpt = firstAny
    ? sanitizeSingleLine(firstAny.text, maxExcerptChars) ?? "Voice transcript"
    : "Voice transcript";

  const parts: string[] = [];
  if (options?.segmentIndex && options.segmentIndex > 1) {
    parts.push(`Part ${options.segmentIndex}`);
  }
  parts.push(excerpt);
  if (typeof options?.durationMs === "number" && options.durationMs >= 5_000) {
    parts.push(formatVoiceDuration(options.durationMs));
  } else if (turns.length > 0) {
    parts.push(turns.length === 1 ? "1 turn" : `${turns.length} turns`);
  }
  return parts.join(" · ");
}

/**
 * Pure causal placement rule for Voice Transcript Blocks in a live document:
 * - No active block yet -> create a fresh segment (optionally anchored).
 * - Explicit anchor changed -> seal previous block and create anchored continuation.
 * - Another participant (human or AI) wrote a new block after the active voice
 *   block -> seal previous block at its causal position and create a fresh
 *   continuation block at the new frontier.
 * - Silence gap exceeded `silenceSplitMs` -> seal and start a fresh segment.
 * - Otherwise -> keep streaming updates in place inside the active voice block.
 */
export function decideVoiceBlockPlacement(input: {
  readonly activeBlock: VoiceBlockPlacementState | null;
  readonly externalWriteSinceActiveBlock: boolean;
  readonly explicitAnchorMessageId?: string | null;
  readonly nowMs: number;
  readonly silenceSplitMs?: number;
}): VoiceBlockPlacementDecision {
  const explicitAnchor = input.explicitAnchorMessageId?.trim() || undefined;
  const active = input.activeBlock;

  if (!active) {
    return {
      action: "create_new",
      segmentIndex: 1,
      ...(explicitAnchor ? { underMessageId: explicitAnchor } : {}),
    };
  }

  const activeAnchor = active.anchorMessageId?.trim() || undefined;
  if (explicitAnchor && explicitAnchor !== activeAnchor) {
    return {
      action: "seal_and_create",
      sealMessageId: active.messageId,
      nextSegmentIndex: active.segmentIndex + 1,
      underMessageId: explicitAnchor,
      reason: "anchor_changed",
    };
  }

  if (input.externalWriteSinceActiveBlock) {
    return {
      action: "seal_and_create",
      sealMessageId: active.messageId,
      nextSegmentIndex: active.segmentIndex + 1,
      ...(explicitAnchor ? { underMessageId: explicitAnchor } : {}),
      reason: "external_write",
    };
  }

  const silenceSplitMs = input.silenceSplitMs ?? DEFAULT_VOICE_SILENCE_SPLIT_MS;
  if (silenceSplitMs > 0 && input.nowMs - active.lastTurnAt >= silenceSplitMs) {
    return {
      action: "seal_and_create",
      sealMessageId: active.messageId,
      nextSegmentIndex: active.segmentIndex + 1,
      ...(explicitAnchor ? { underMessageId: explicitAnchor } : {}),
      reason: "silence_gap",
    };
  }

  return {
    action: "update_in_place",
    messageId: active.messageId,
  };
}
