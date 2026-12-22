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

import {
  decideVoiceBlockPlacementCore,
  deriveVoiceBlockSummaryCore,
  formatVoiceDuration as mbtFormatVoiceDuration,
  isVoiceTranscriptBlockJson,
  normalizeVoiceBlockMetadataJson,
  parseVoiceTranscriptBlockJson,
} from "#mbt/voice_harness";
import { encodeMbtSentinelJson, plainRecord } from "./plain-record.js";

export const VOICE_BLOCK_METADATA_KEY = "voiceBlock" as const;
/** @testonly */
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

const MAX_SUMMARY_EXCERPT_CHARS = 96;

function encodeVoiceBlockField(metadata: unknown): string {
  const root = plainRecord(metadata);
  if (!root || !(VOICE_BLOCK_METADATA_KEY in root)) return "";
  return encodeMbtSentinelJson(root[VOICE_BLOCK_METADATA_KEY]);
}

/** Validates and normalizes `voiceBlock` metadata attached to a transcript message. */
export function normalizeVoiceBlockMetadata(value: unknown): VoiceBlockMetadata | undefined {
  if (!plainRecord(value)) return undefined;
  const out = normalizeVoiceBlockMetadataJson(encodeMbtSentinelJson(value));
  return out === undefined ? undefined : (JSON.parse(out) as VoiceBlockMetadata);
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
  const hasBody = typeof input.body === "string";
  return isVoiceTranscriptBlockJson(
    hasBody,
    hasBody ? input.body : "",
    encodeVoiceBlockField(input.metadata),
  );
}

/**
 * Parses a Voice Transcript Block's Markdown body + optional `voiceBlock`
 * metadata into structured speaker turns for dedicated rendering.
 */
export function parseVoiceTranscriptBlock(input: {
  readonly body?: string;
  readonly metadata?: unknown;
}): ParsedVoiceTranscriptBlock | null {
  const hasBody = typeof input.body === "string";
  const out = parseVoiceTranscriptBlockJson(
    hasBody,
    hasBody ? input.body : "",
    encodeVoiceBlockField(input.metadata),
  );
  return out === undefined ? null : (JSON.parse(out) as ParsedVoiceTranscriptBlock);
}

/** Formats a compact elapsed duration label (e.g. `42s`, `3m 15s`, `1h 05m`). */
/** @testonly */
export function formatVoiceDuration(durationMs: number): string {
  return mbtFormatVoiceDuration(durationMs);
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
  const roles = turns.map((turn) => turn.role);
  const texts = turns.map((turn) => turn.text);
  const hasSegmentIndex = typeof options?.segmentIndex === "number" && Number.isFinite(options.segmentIndex);
  const hasDurationMs = typeof options?.durationMs === "number" && Number.isFinite(options.durationMs);
  return deriveVoiceBlockSummaryCore(
    roles,
    texts,
    hasSegmentIndex,
    hasSegmentIndex ? Math.trunc(options!.segmentIndex!) : 0,
    hasDurationMs,
    hasDurationMs ? options!.durationMs! : 0,
    options?.maxExcerptChars ?? MAX_SUMMARY_EXCERPT_CHARS,
  );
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
  const active = input.activeBlock;
  const res = decideVoiceBlockPlacementCore(
    active !== null,
    active?.messageId ?? "",
    active?.segmentIndex ?? 0,
    active?.lastTurnAt ?? 0,
    active?.anchorMessageId ?? undefined,
    input.externalWriteSinceActiveBlock,
    input.explicitAnchorMessageId ?? undefined,
    input.nowMs,
    input.silenceSplitMs ?? DEFAULT_VOICE_SILENCE_SPLIT_MS,
  );
  if (res.action === "create_new") {
    return {
      action: "create_new",
      segmentIndex: res.segmentIndex ?? 1,
      ...(res.underMessageId !== undefined ? { underMessageId: res.underMessageId } : {}),
    };
  }
  if (res.action === "seal_and_create") {
    return {
      action: "seal_and_create",
      sealMessageId: res.sealMessageId ?? "",
      nextSegmentIndex: res.nextSegmentIndex ?? 2,
      ...(res.underMessageId !== undefined ? { underMessageId: res.underMessageId } : {}),
      reason: res.reason as "external_write" | "anchor_changed" | "silence_gap",
    };
  }
  return {
    action: "update_in_place",
    messageId: res.messageId ?? "",
  };
}
