/**
 * Pure velocity-locked streaming reveal helpers and progressive opacity chunking.
 *
 * Design goals:
 * 1. Track real incoming AI token velocity via EWMA (`chars/ms`) so the visual
 *    cadence stays locked to the model's true output speed instead of sprinting
 *    and freezing on every network burst.
 * 2. Compute a velocity-coupled opacity fade duration (`[110ms, 260ms]`) so fast
 *    models emerge crisply while slower streams glide in smoothly like ink.
 * 3. Split ONLY the trailing active reveal window into deterministic offset-keyed
 *    segments (`start` UTF-16 offset = stable React key) so already-revealed text
 *    never remounts or re-animates and DOM node count stays strictly O(1).
 */

export const STREAM_MIN_VELOCITY_CHARS_PER_MS = 0.025;
export const STREAM_MAX_VELOCITY_CHARS_PER_MS = 0.8;
export const STREAM_DEFAULT_VELOCITY_CHARS_PER_MS = 0.085;
export const STREAM_VELOCITY_ALPHA = 0.35;
export const STREAM_VELOCITY_MAX_DT_MS = 1200;
export const STREAM_VELOCITY_MIN_DT_MS = 16;

export const STREAM_FADE_MIN_MS = 110;
export const STREAM_FADE_MAX_MS = 260;
export const STREAM_FADE_DEFAULT_MS = 175;

/** Maximum trailing character window that carries live opacity-fade spans. */
export const STREAM_REVEAL_WINDOW_CHARS = 180;
/** Quantize the settled-prefix cutoff so the prefix boundary shifts infrequently. */
export const STREAM_REVEAL_WINDOW_QUANTUM = 48;

export interface StreamVelocitySample {
  /** Exponentially weighted incoming character rate (`chars/ms`). */
  readonly velocity: number;
  /** High-resolution timestamp (`ms`) when the last delta arrived. */
  readonly lastDeltaAt: number;
}

export interface StreamRevealChunk {
  /** Absolute UTF-16 offset in the containing text leaf / block (used as stable React key). */
  readonly start: number;
  readonly text: string;
}

export interface PartitionedRevealText {
  /** Earlier text already long past its fade window (rendered as one plain string). */
  readonly settledPrefix: string;
  /** Newly emerging trailing segments (rendered as offset-keyed opacity-fade spans). */
  readonly fadingChunks: readonly StreamRevealChunk[];
}

function clamp(value: number, min: number, max: number): number {
  return value < min ? min : value > max ? max : value;
}

/** Updates the EWMA incoming token velocity tracker from a newly arrived character delta. */
export function updateStreamVelocity(
  prev: StreamVelocitySample | null,
  deltaChars: number,
  nowMs: number,
): StreamVelocitySample {
  if (deltaChars <= 0) {
    return prev ?? { velocity: STREAM_DEFAULT_VELOCITY_CHARS_PER_MS, lastDeltaAt: nowMs };
  }
  if (!prev) {
    return { velocity: STREAM_DEFAULT_VELOCITY_CHARS_PER_MS, lastDeltaAt: nowMs };
  }
  const rawDt = nowMs - prev.lastDeltaAt;
  if (rawDt <= 0) {
    return prev;
  }
  // After a genuine mid-turn pause (e.g. tool call), re-seed closer to the fresh burst
  // instead of dragging a stale slow average across the pause.
  if (rawDt > STREAM_VELOCITY_MAX_DT_MS) {
    const freshRate = clamp(
      deltaChars / 180,
      STREAM_MIN_VELOCITY_CHARS_PER_MS,
      STREAM_MAX_VELOCITY_CHARS_PER_MS,
    );
    return {
      velocity: prev.velocity * 0.35 + freshRate * 0.65,
      lastDeltaAt: nowMs,
    };
  }
  const dt = Math.max(STREAM_VELOCITY_MIN_DT_MS, rawDt);
  const instantaneous = clamp(
    deltaChars / dt,
    STREAM_MIN_VELOCITY_CHARS_PER_MS,
    STREAM_MAX_VELOCITY_CHARS_PER_MS,
  );
  const velocity = clamp(
    prev.velocity * (1 - STREAM_VELOCITY_ALPHA) + instantaneous * STREAM_VELOCITY_ALPHA,
    STREAM_MIN_VELOCITY_CHARS_PER_MS,
    STREAM_MAX_VELOCITY_CHARS_PER_MS,
  );
  return { velocity, lastDeltaAt: nowMs };
}

/**
 * Computes the per-chunk GPU opacity fade duration (`ms`) inversely coupled to
 * real incoming token speed so the fade trail always matches typing rhythm.
 */
export function computeStreamFadeDurationMs(velocityCharsPerMs: number | undefined): number {
  if (typeof velocityCharsPerMs !== "number" || !Number.isFinite(velocityCharsPerMs) || velocityCharsPerMs <= 0) {
    return STREAM_FADE_DEFAULT_MS;
  }
  // Smooth log-like inverse curve:
  // ~0.025 chars/ms (25 c/s) -> ~245ms gentle glide
  // ~0.085 chars/ms (85 c/s) -> ~175ms balanced
  // ~0.25+ chars/ms (250+ c/s) -> ~120ms crisp
  const raw = 105 + 6 / Math.sqrt(Math.max(velocityCharsPerMs, 0.01));
  return Math.round(clamp(raw, STREAM_FADE_MIN_MS, STREAM_FADE_MAX_MS));
}

function isCjkCodePoint(cp: number): boolean {
  return (
    (cp >= 0x4e00 && cp <= 0x9fff)
    || (cp >= 0x3400 && cp <= 0x4dbf)
    || (cp >= 0x3040 && cp <= 0x30ff)
    || (cp >= 0xac00 && cp <= 0xd7af)
    || (cp >= 0x3000 && cp <= 0x303f)
    || (cp >= 0xff00 && cp <= 0xffef)
  );
}

function isWhitespaceCode(code: number): boolean {
  return code === 32 || code === 9 || code === 10 || code === 13;
}

/**
 * Splits a text slice into deterministic, natural visual reveal segments:
 * - CJK characters & wide symbols emit 1 code point per chunk so consecutive
 *   characters form a continuous liquid opacity wave right behind the caret.
 * - Latin / numeric words emit word+space tokens (capping very long unbroken
 *   identifiers/URLs at 5 chars so long paths glide smoothly too).
 * - Never splits UTF-16 surrogate pairs.
 */
export function splitStreamRevealSegments(text: string, baseOffset = 0): StreamRevealChunk[] {
  if (!text) return [];
  const chunks: StreamRevealChunk[] = [];
  let i = 0;
  while (i < text.length) {
    const start = i;
    const cp = text.codePointAt(i)!;
    const step = cp > 0xffff ? 2 : 1;

    if (isCjkCodePoint(cp) || step === 2) {
      i += step;
      chunks.push({ start: baseOffset + start, text: text.slice(start, i) });
      continue;
    }

    if (isWhitespaceCode(text.charCodeAt(i))) {
      while (i < text.length && isWhitespaceCode(text.charCodeAt(i))) i += 1;
      chunks.push({ start: baseOffset + start, text: text.slice(start, i) });
      continue;
    }

    // Latin/ASCII/punctuation run: advance to whitespace, CJK boundary, or max 5 chars.
    let len = 0;
    while (i < text.length && len < 5) {
      const nextCp = text.codePointAt(i)!;
      if (nextCp > 0xffff || isCjkCodePoint(nextCp) || isWhitespaceCode(text.charCodeAt(i))) break;
      i += 1;
      len += 1;
    }
    // Attach one trailing space so word spacing stays natural inside the same fade token.
    if (i < text.length && text.charCodeAt(i) === 32) {
      i += 1;
    }
    chunks.push({ start: baseOffset + start, text: text.slice(start, i) });
  }
  return chunks;
}

/**
 * Partitions a streaming text leaf into:
 * - `settledPrefix`: text before `fadeFloorOffset` (zero animation spans)
 * - `fadingChunks`: text at/after `fadeFloorOffset` split into offset-keyed fade spans
 */
export function partitionStreamingTextLeaf(
  text: string,
  nodeStartOffset: number,
  fadeFloorOffset: number,
): PartitionedRevealText {
  if (!text) return { settledPrefix: "", fadingChunks: [] };
  const nodeEndOffset = nodeStartOffset + text.length;
  if (nodeEndOffset <= fadeFloorOffset) {
    return { settledPrefix: text, fadingChunks: [] };
  }
  const splitLocal = Math.max(0, fadeFloorOffset - nodeStartOffset);
  // Snap splitLocal off the middle of a surrogate pair if needed.
  const safeSplit = splitLocal > 0 && splitLocal < text.length
    && text.charCodeAt(splitLocal) >= 0xdc00 && text.charCodeAt(splitLocal) <= 0xdfff
    ? splitLocal + 1
    : splitLocal;
  const settledPrefix = safeSplit > 0 ? text.slice(0, safeSplit) : "";
  const activeSlice = safeSplit > 0 ? text.slice(safeSplit) : text;
  return {
    settledPrefix,
    fadingChunks: splitStreamRevealSegments(activeSlice, nodeStartOffset + safeSplit),
  };
}

/**
 * Computes the quantized offset floor above which streaming text leaves render
 * with progressive opacity-fade spans. Quantizing in `STREAM_REVEAL_WINDOW_QUANTUM`
 * steps keeps settled prefixes stable across frames and bounds live span count.
 */
export function computeStreamFadeFloor(totalLength: number, originOffset: number): number {
  const rawWindowStart = Math.max(0, totalLength - STREAM_REVEAL_WINDOW_CHARS);
  const quantizedWindowStart = Math.floor(rawWindowStart / STREAM_REVEAL_WINDOW_QUANTUM)
    * STREAM_REVEAL_WINDOW_QUANTUM;
  return Math.max(originOffset, quantizedWindowStart);
}
