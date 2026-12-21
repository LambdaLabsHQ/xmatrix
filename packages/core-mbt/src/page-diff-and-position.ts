import {
  page_diff_align_budget_ok,
  page_diff_block_words_ok,
  page_diff_should_bridge_kept,
  page_diff_word_share_meets_half,
  page_pos_midpoint,
  retry_backoff_ms,
  retry_response_should_retry,
} from "#mbt";
import { int, nat } from "./primitives.js";

// --- 21. Page Doc Diff alignment & word-share invariants ---

export const pageDiffAlignBudgetOk = (removedLen: number, addedLen: number): boolean =>
  page_diff_align_budget_ok(nat(removedLen), nat(addedLen));
export const pageDiffBlockWordsOk = (aLen: number, bLen: number): boolean =>
  page_diff_block_words_ok(nat(aLen), nat(bLen));
export const pageDiffWordShareMeetsHalf = (sharedCount: number, minLen: number): boolean =>
  page_diff_word_share_meets_half(nat(sharedCount), nat(minLen));
export const pageDiffShouldBridgeKept = (keptInk: number, beforeMaxInk: number, afterMaxInk: number): boolean =>
  page_diff_should_bridge_kept(nat(keptInk), nat(beforeMaxInk), nat(afterMaxInk));

// --- 22. Base62 page-position midpoint & interactive fetch retry policy ---

export const pagePosMidpoint = (a: number, b: number): number =>
  page_pos_midpoint(Math.max(0, Math.min(62, int(a))), Math.max(0, Math.min(62, int(b))));
export const retryBackoffMs = (attempt: number): number =>
  retry_backoff_ms(Math.max(1, int(attempt)));
export const retryResponseShouldRetry = (
  ok: boolean, defersRetry: boolean, attempt: number, maxAttempts: number, isTransient: boolean,
): boolean => retry_response_should_retry(ok, defersRetry, Math.max(1, int(attempt)), Math.max(1, int(maxAttempts)), isTransient);
