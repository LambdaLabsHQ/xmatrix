import {
  MAX_FOLD_EXPANDED_HISTORY_LIMIT,
  selectFoldAwareHistoryWindow,
  type FoldableHistoryMessageLike,
} from "@xmatrix/protocol";
import { MessageAuthorityError } from "./message-authority-error.js";

/** Validates `expandFoldedTo` and returns the SQL row scan limit for one history read. */
export function resolveFoldAwareScanLimit(input: {
  readonly limit: number;
  readonly order: "sequence" | "position";
  readonly forward: boolean;
  readonly expandFoldedTo?: number;
}): number {
  const { limit, order, forward, expandFoldedTo } = input;
  if (
    expandFoldedTo !== undefined
    && (!Number.isSafeInteger(expandFoldedTo)
      || expandFoldedTo < 1
      || expandFoldedTo > MAX_FOLD_EXPANDED_HISTORY_LIMIT)
  ) {
    throw new MessageAuthorityError("invalid_request", 400, "History fold scan limit is invalid");
  }
  if (forward || order !== "position" || expandFoldedTo === undefined) return limit;
  return Math.min(MAX_FOLD_EXPANDED_HISTORY_LIMIT, Math.max(limit, expandFoldedTo));
}

/**
 * Selects the returned DB rows and authoritative `hasMore` flag from a raw
 * `LIMIT scanLimit + 1` history query result. When `scanLimit > limit`, scans
 * past consecutive collapsed connector calls / receipts / PR activity facts so
 * Frame 0 delivers a full visual viewport in a single round trip.
 */
export function selectFoldAwareHistoryRows<TRow>(input: {
  readonly pageRows: readonly TRow[];
  readonly limit: number;
  readonly scanLimit: number;
  readonly forward: boolean;
  readonly classifyRow: (row: TRow) => FoldableHistoryMessageLike;
}): { readonly page: TRow[]; readonly hasMore: boolean } {
  const { pageRows, limit, scanLimit, forward, classifyRow } = input;
  if (scanLimit > limit && !forward) {
    const scanned = pageRows.slice(0, scanLimit);
    scanned.reverse();
    const selection = selectFoldAwareHistoryWindow(scanned.map(classifyRow), {
      targetVisibleBlocks: limit,
      minRawRows: limit,
      maxRawRows: scanLimit,
    });
    return {
      page: scanned.slice(scanned.length - selection.messages.length),
      hasMore: pageRows.length > scanLimit || selection.hasMoreFromScan,
    };
  }
  const page = pageRows.slice(0, limit);
  if (!forward) page.reverse();
  return { page, hasMore: pageRows.length > limit };
}
