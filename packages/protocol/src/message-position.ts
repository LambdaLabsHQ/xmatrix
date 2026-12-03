import {
  positionBase62Rank,
  positionClampMaxLen,
  positionMidDigit,
} from "@xmatrix/core-mbt";

/**
 * Fractional document-order position keys for channel message blocks.
 *
 * Keys are Base-62 strings compared bytewise (`COLLATE "C"`):
 * `'0'..'9' < 'A'..'Z' < 'a'..'z'`.
 *
 * - Tail-appended and legacy blocks store `position = NULL` in PostgreSQL;
 *   their effective key is `defaultMessagePosition(sequence)` — a fixed
 *   19-character zero-padded decimal representation of `timeline_sequence`.
 * - Mid-channel insertions (`after:<id>` or `under:<id>`) receive a key
 *   strictly between `lo` and `hi` biased toward `lo` (+1 at the lowest
 *   position that fits, extending by one digit only when the current digit
 *   fills), so ~61 consecutive `under:X` appends grow the key by only 1 byte.
 * - Position keys are intentionally non-unique; total order is
 *   `(position COLLATE "C", messageId COLLATE "C")`. If a key cannot fit
 *   strictly between `lo` and `hi` within `MAX_MESSAGE_POSITION_LENGTH`,
 *   writes are never rejected: the caller stores `lo`, logs a warning, and
 *   lets `messageId` break ties deterministically.
 */

export const MESSAGE_POSITION_DIGITS =
  "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";

/** Fixed width matching the full PostgreSQL signed BIGINT decimal range. */
export const DEFAULT_MESSAGE_POSITION_WIDTH = 19;

/** Maximum byte length permitted by the `messages_position_bounded` check. */
export const MAX_MESSAGE_POSITION_LENGTH = 512;

/**
 * Effective position key for a block whose `position` column is NULL.
 * Matches SQL `lpad(timeline_sequence::text, 19, '0')` verbatim.
 */
export function defaultMessagePosition(sequence: number | bigint): string {
  const value = typeof sequence === "bigint" ? sequence : BigInt(Math.trunc(sequence));
  if (value < 1n) {
    throw new RangeError("defaultMessagePosition requires a positive sequence");
  }
  return value.toString(10).padStart(DEFAULT_MESSAGE_POSITION_WIDTH, "0");
}

/** Whether `value` is a syntactically valid non-empty Base-62 position key. */
export function isValidMessagePosition(value: unknown): value is string {
  return typeof value === "string" &&
    value.length >= 1 &&
    value.length <= MAX_MESSAGE_POSITION_LENGTH &&
    /^[0-9A-Za-z]+$/u.test(value);
}

/** Bytewise (`COLLATE "C"`) string comparison. */
export function compareBytewise(left: string, right: string): number {
  return left < right ? -1 : left > right ? 1 : 0;
}

/** Total document order comparator: `(position COLLATE "C", messageId COLLATE "C")`. */
export function compareMessagePosition(
  left: { position: string; messageId: string },
  right: { position: string; messageId: string },
): number {
  const byPosition = compareBytewise(left.position, right.position);
  if (byPosition !== 0) return byPosition;
  return compareBytewise(left.messageId, right.messageId);
}

export interface MessagePositionBetweenResult {
  position: string;
  /**
   * True when no strictly-between key could fit within `MAX_MESSAGE_POSITION_LENGTH`
   * (or when no Base-62 key exists strictly between `lo` and `hi`). The write
   * still succeeds using `lo`, with `messageId` breaking ties.
   */
  saturated: boolean;
}

/**
 * Compute a Base-62 position key strictly between `lo` and `hi` (`lo < hi`),
 * biased near `lo` (`a + 1` whenever `b - a > 1`) so sequential appends under
 * one block grow by ~1 character every 61 insertions.
 *
 * Never rejects when the key length ceiling (`MAX_MESSAGE_POSITION_LENGTH`) is
 * reached: returns `{ position: lo, saturated: true }` so concurrent and deep
 * writes still commit deterministically.
 */
export function messagePositionBetween(
  lo: string,
  hi: string,
  maxLength = MAX_MESSAGE_POSITION_LENGTH,
): MessagePositionBetweenResult {
  if (!isValidMessagePosition(lo) || !isValidMessagePosition(hi) || !(lo < hi)) {
    throw new RangeError("messagePositionBetween requires valid Base-62 keys with lo < hi");
  }
  const limit = positionClampMaxLen(maxLength, MAX_MESSAGE_POSITION_LENGTH);
  const radix = MESSAGE_POSITION_DIGITS.length;
  let result = "";
  let diverged = false;
  for (let i = 0; i < limit; i++) {
    if (!diverged && i >= hi.length) {
      // `lo` was a prefix of `hi` with trailing `'0'`s; no Base-62 key fits strictly between them.
      return { position: lo, saturated: true };
    }
    const a = i < lo.length ? positionBase62Rank(lo.charCodeAt(i)) : 0;
    const b = diverged || i >= hi.length
      ? radix
      : positionBase62Rank(hi.charCodeAt(i));
    const mid = positionMidDigit(a, b);
    if (mid >= 0) {
      const candidate = result + MESSAGE_POSITION_DIGITS[mid]!;
      if (candidate > lo && candidate < hi) {
        return { position: candidate, saturated: false };
      }
      return { position: lo, saturated: true };
    }
    result += MESSAGE_POSITION_DIGITS[a]!;
    if (!diverged && i < hi.length && a < b) {
      diverged = true;
    }
  }
  return { position: lo, saturated: true };
}
