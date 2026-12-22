import {
  channel_about_coalesce_schedule,
  channel_about_name_decision,
  channel_about_trigger_delay_ms,
  channel_about_watermark_staleness,
  channel_about_write_supersedes,
} from "#mbt";
import { clampInt, i64, num } from "./primitives.js";

// --- Channel About scheduling, title-settling & watermark staleness algebra ---

export type ChannelAboutTriggerKind =
  | "first_message"
  | "first_message_edit"
  | "final_turn"
  | "edit"
  | "new_message";

const CHANNEL_ABOUT_TRIGGER_CODES: Record<ChannelAboutTriggerKind, number> = {
  first_message: 0,
  first_message_edit: 1,
  final_turn: 2,
  edit: 3,
  new_message: 4,
};

const clampAboutNat = (v: number | undefined): number =>
  typeof v === "number" && Number.isFinite(v) ? Math.min(1_000_000_000, Math.max(0, Math.trunc(v))) : 0;

const clampAboutEpochMs = (v: number): number =>
  Number.isFinite(v) ? Math.min(4_000_000_000_000, Math.max(0, Math.trunc(v))) : 0;

export function channelAboutTriggerDelayMs(kind: ChannelAboutTriggerKind): number {
  return num(channel_about_trigger_delay_ms(CHANNEL_ABOUT_TRIGGER_CODES[kind]));
}

export function channelAboutCoalesceSchedule(i: {
  readonly nowMs: number;
  readonly delayMs: number;
  readonly existingDirtySinceMs?: number;
  readonly maxWaitMs: number;
}): { readonly dirtySinceMs: number; readonly dueAtMs: number } {
  const nowMs = clampAboutEpochMs(i.nowMs);
  const delayMs = clampInt(i.delayMs, 1, 60_000, 1);
  const maxWaitMs = clampInt(i.maxWaitMs, 1_000, 3_600_000, 1_000);
  const hasExisting = i.existingDirtySinceMs !== undefined && Number.isFinite(i.existingDirtySinceMs);
  const existingDirty = hasExisting ? Math.min(nowMs, clampAboutEpochMs(i.existingDirtySinceMs!)) : 0;
  const raw = channel_about_coalesce_schedule(
    i64(nowMs), i64(delayMs), hasExisting, i64(existingDirty), i64(maxWaitMs),
  ) as { dirty_since_ms: bigint; due_at_ms: bigint };
  return { dirtySinceMs: num(raw.dirty_since_ms), dueAtMs: num(raw.due_at_ms) };
}

export function channelAboutNameDecision(i: {
  readonly autoName: boolean;
  readonly autoNameSettled: boolean;
  readonly forceName: boolean;
  readonly throughSequence: number;
}): {
  readonly generateName: boolean;
  readonly preserveExistingName: boolean;
  readonly settleAfterWrite: boolean;
} {
  const raw = channel_about_name_decision(
    i.autoName, i.autoNameSettled, i.forceName, clampAboutNat(i.throughSequence),
  ) as { generate_name: boolean; preserve_existing_name: boolean; settle_after_write: boolean };
  return {
    generateName: raw.generate_name,
    preserveExistingName: raw.preserve_existing_name,
    settleAfterWrite: raw.settle_after_write,
  };
}

export function channelAboutWatermarkStaleness(i: {
  readonly hasSummary: boolean;
  readonly hasSource: boolean;
  readonly currentSequence: number;
  readonly throughSequence?: number;
  readonly currentContentRevision?: number;
  readonly throughContentRevision?: number;
}): { readonly behind: boolean; readonly newerMessages: number; readonly editedSince: boolean } {
  const hasCurrentRev = i.currentContentRevision !== undefined && Number.isSafeInteger(i.currentContentRevision);
  const hasThroughRev = i.throughContentRevision !== undefined && Number.isSafeInteger(i.throughContentRevision);
  const raw = channel_about_watermark_staleness(
    i.hasSummary,
    i.hasSource,
    clampAboutNat(i.currentSequence),
    clampAboutNat(i.throughSequence),
    hasCurrentRev,
    hasCurrentRev ? clampAboutNat(i.currentContentRevision) : 0,
    hasThroughRev,
    hasThroughRev ? clampAboutNat(i.throughContentRevision) : 0,
  ) as { behind: boolean; newer_messages: number; edited_since: boolean };
  return { behind: raw.behind, newerMessages: raw.newer_messages, editedSince: raw.edited_since };
}

export function channelAboutWriteSupersedes(i: {
  readonly incomingSequence: number;
  readonly incomingContentRevision?: number;
  readonly existingSequence?: number;
  readonly existingContentRevision?: number;
}): boolean {
  const hasIncomingRev = i.incomingContentRevision !== undefined && Number.isSafeInteger(i.incomingContentRevision);
  const hasExistingSeq = i.existingSequence !== undefined && Number.isSafeInteger(i.existingSequence);
  const hasExistingRev = i.existingContentRevision !== undefined && Number.isSafeInteger(i.existingContentRevision);
  return channel_about_write_supersedes(
    clampAboutNat(i.incomingSequence),
    hasIncomingRev,
    hasIncomingRev ? clampAboutNat(i.incomingContentRevision) : 0,
    hasExistingSeq,
    hasExistingSeq ? clampAboutNat(i.existingSequence) : 0,
    hasExistingRev,
    hasExistingRev ? clampAboutNat(i.existingContentRevision) : 0,
  );
}
