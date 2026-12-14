import { pagePosMidpoint } from "@xmatrix/core-mbt";

/** A sibling order key that will not fit between its neighbours, or whose neighbours are reversed. */
export class PagePositionError extends Error {
  readonly code: "invalid_page_position" | "page_position_exhausted";

  constructor(code: PagePositionError["code"], message: string) {
    super(message);
    this.name = "PagePositionError";
    this.code = code;
  }
}

/**
 * Between two sibling positions (either may be absent), a key that sorts strictly between them.
 * The page store owns the order; a list may use the same key so a row lands where it was dropped
 * before the store's answer arrives.
 */
export function pagePositionBetween(before: string | null, after: string | null): string {
  const digits = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";
  const lo = before ?? "";
  const hi = after ?? "";
  if (hi && lo >= hi) throw new PagePositionError("invalid_page_position", "positions are out of order");
  let result = "";
  for (let i = 0; ; i++) {
    const a = i < lo.length ? digits.indexOf(lo[i]!) : 0;
    const b = hi && i < hi.length ? digits.indexOf(hi[i]!) : digits.length;
    const mid = pagePosMidpoint(a, b);
    if (mid >= 0) return result + digits[mid]!;
    result += digits[a]!;
    if (result.length >= 99) throw new PagePositionError("page_position_exhausted", "no position is left between these siblings");
  }
}

/**
 * Allocates `count` strictly ascending sibling positions in `(before, after)` using balanced
 * binary subdivision so large imports (up to 5,000+ siblings under one parent or database)
 * stay compact instead of exhausting the 99-char ceiling after ~595 sequential appends.
 * When `after === null` and `count > 1`, reserves upper headroom via one midpoint cap so
 * multi-batch sequential imports under the same parent also stay compact.
 */
export function allocateBalancedPagePositions(
  count: number,
  before: string | null,
  after: string | null = null,
): string[] {
  if (!Number.isSafeInteger(count) || count < 0) {
    throw new PagePositionError("invalid_page_position", "count must be a non-negative integer");
  }
  if (count === 0) return [];
  if (count === 1) return [pagePositionBetween(before, after)];
  const upperBound = after ?? nextBatchUpperBound(before);
  const out = Array.from<string>({ length: count });
  const fill = (lo: number, hi: number, leftKey: string | null, rightKey: string | null): void => {
    if (lo > hi) return;
    const mid = Math.floor((lo + hi) / 2);
    const key = pagePositionBetween(leftKey, rightKey);
    out[mid] = key;
    fill(lo, mid - 1, leftKey, key);
    fill(mid + 1, hi, key, rightKey);
  };
  fill(0, count - 1, before, upperBound);
  return out;
}

/**
 * Picks a compact upper bound strictly greater than `before` by advancing one base-62
 * bucket at the first non-`'z'` digit instead of halving the entire tail to `'z'`.
 * Keeps 50+ sequential 100-item batches under the same parent within 3-4 characters.
 */
function nextBatchUpperBound(before: string | null): string {
  const digits = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";
  const lo = before ?? "";
  if (!lo) return digits[1]!;
  for (let i = 0; i < lo.length && i < 98; i++) {
    const a = digits.indexOf(lo[i]!);
    if (a >= 0 && a + 2 < digits.length) {
      return lo.slice(0, i) + digits[a + 2]!;
    }
  }
  return pagePositionBetween(before, null);
}
