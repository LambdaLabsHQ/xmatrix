import {
  channel_doc_clamp_char_span,
  channel_doc_directed_range,
  channel_doc_local_offset,
  channel_doc_merge_span_bounds,
  channel_doc_patch_chunk_slice,
  channel_doc_window_token_matches,
} from "#mbt";
import { nat } from "./primitives.js";

// --- Blockless continuous-document coordinate & cross-chunk patch algebra ---

const CHANNEL_DOC_PATCH_ROLES = [
  "untouched",
  "single_chunk",
  "cross_first",
  "cross_middle",
  "cross_last",
] as const;

export type ChannelDocChunkPatchRole = (typeof CHANNEL_DOC_PATCH_ROLES)[number];

export function channelDocClampCharSpan(
  bodyLen: number,
  rawStart: number,
  rawEnd: number,
): { readonly start: number; readonly end: number } {
  const safeLen = nat(bodyLen);
  const s = Number.isFinite(rawStart) ? Math.trunc(rawStart) : 0;
  const e = Number.isFinite(rawEnd) ? Math.trunc(rawEnd) : s;
  const raw = channel_doc_clamp_char_span(safeLen, s, e) as { span_start: number; span_end: number };
  return { start: raw.span_start, end: raw.span_end };
}

export function channelDocLocalOffset(docOffset: number, chunkStart: number, chunkLen: number): number {
  const safeStart = nat(chunkStart);
  const safeLen = nat(chunkLen);
  const safeDoc = Number.isFinite(docOffset) ? Math.trunc(docOffset) : 0;
  return channel_doc_local_offset(safeDoc, safeStart, safeLen);
}

export function channelDocPatchChunkSlice(
  chunkStart: number,
  chunkLen: number,
  patchStart: number,
  patchEnd: number,
): { readonly role: ChannelDocChunkPatchRole; readonly localStart: number; readonly localEnd: number } {
  const safeChunkStart = nat(chunkStart);
  const safeChunkLen = nat(chunkLen);
  const safePatchStart = nat(patchStart);
  const safePatchEnd = Math.max(safePatchStart, nat(patchEnd));
  const raw = channel_doc_patch_chunk_slice(
    safeChunkStart,
    safeChunkLen,
    safePatchStart,
    safePatchEnd,
  ) as { role: number; local_start: number; local_end: number };
  return {
    role: CHANNEL_DOC_PATCH_ROLES[raw.role] ?? "untouched",
    localStart: raw.local_start,
    localEnd: raw.local_end,
  };
}

export function channelDocDirectedRange(
  totalChars: number,
  rawAnchor: number,
  rawFocus: number,
): {
  readonly clampedAnchor: number;
  readonly clampedFocus: number;
  readonly rangeStart: number;
  readonly rangeEnd: number;
  readonly isBackwards: boolean;
} {
  const safeTotal = nat(totalChars);
  const a = Number.isFinite(rawAnchor) ? Math.trunc(rawAnchor) : 0;
  const f = Number.isFinite(rawFocus) ? Math.trunc(rawFocus) : a;
  const raw = channel_doc_directed_range(safeTotal, a, f) as {
    clamped_anchor: number;
    clamped_focus: number;
    range_start: number;
    range_end: number;
    is_backwards: boolean;
  };
  return {
    clampedAnchor: raw.clamped_anchor,
    clampedFocus: raw.clamped_focus,
    rangeStart: raw.range_start,
    rangeEnd: raw.range_end,
    isBackwards: raw.is_backwards,
  };
}

const CHANNEL_DOC_WINDOW_VERDICTS = [
  "match",
  "revision_conflict",
  "window_mismatch",
] as const;

export type ChannelDocWindowTokenVerdict = (typeof CHANNEL_DOC_WINDOW_VERDICTS)[number];

export function channelDocWindowTokenMatches(input: {
  readonly actualRevision: number;
  readonly expectedRevision: number;
  readonly actualTotalChars: number;
  readonly expectedTotalChars: number;
  readonly firstBlockMatches: boolean;
  readonly lastBlockMatches: boolean;
}): ChannelDocWindowTokenVerdict {
  const code = channel_doc_window_token_matches(
    nat(input.actualRevision),
    nat(input.expectedRevision),
    nat(input.actualTotalChars),
    nat(input.expectedTotalChars),
    Boolean(input.firstBlockMatches),
    Boolean(input.lastBlockMatches),
  );
  return CHANNEL_DOC_WINDOW_VERDICTS[code] ?? "window_mismatch";
}

export function channelDocMergeSpanBounds(input: {
  readonly totalChars: number;
  readonly spanStart: number;
  readonly spanEnd: number;
  readonly patchStart: number;
  readonly patchEnd: number;
  readonly replacementLength: number;
  readonly hasPrevChunk: boolean;
  readonly hasNextChunk: boolean;
}): {
  readonly mergedLen: number;
  readonly expandLeft: boolean;
  readonly expandRight: boolean;
  readonly appliedStart: number;
  readonly appliedEnd: number;
  readonly nextTotalChars: number;
} {
  const safeTotal = Math.min(100_000_000, nat(input.totalChars));
  const safeSpanStart = Math.min(safeTotal, nat(input.spanStart));
  const safeSpanEnd = Math.min(safeTotal, Math.max(safeSpanStart, nat(input.spanEnd)));
  const safePatchStart = Math.min(safeSpanEnd, Math.max(safeSpanStart, nat(input.patchStart)));
  const safePatchEnd = Math.min(safeSpanEnd, Math.max(safePatchStart, nat(input.patchEnd)));
  const safeRepLen = Math.min(100_000_000, nat(input.replacementLength));
  const raw = channel_doc_merge_span_bounds(
    safeTotal,
    safeSpanStart,
    safeSpanEnd,
    safePatchStart,
    safePatchEnd,
    safeRepLen,
    Boolean(input.hasPrevChunk),
    Boolean(input.hasNextChunk),
  ) as {
    merged_len: number;
    expand_left: boolean;
    expand_right: boolean;
    applied_start: number;
    applied_end: number;
    next_total_chars: number;
  };
  return {
    mergedLen: raw.merged_len,
    expandLeft: raw.expand_left,
    expandRight: raw.expand_right,
    appliedStart: raw.applied_start,
    appliedEnd: raw.applied_end,
    nextTotalChars: raw.next_total_chars,
  };
}
