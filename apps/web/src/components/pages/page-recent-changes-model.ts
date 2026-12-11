import { pageDocHunks, type PageDocHunk } from "@xmatrix/protocol/page-document";
import type { Node as DocNode } from "prosemirror-model";

export type PageOpenSource = "recent" | "tree" | "direct";

/**
 * Decides whether opening a page should automatically overlay recent-change diffs inside the live
 * document. Only pages with revision history (`headRevision > 1`) opened from `Memory → Recent`
 * auto-activate; `Tree`, internal links, and `r1` pages open cleanly without diff markers.
 */
export function shouldOpenPageInRecentChanges(
  source: PageOpenSource | null | undefined,
  headRevision: number | null | undefined,
): boolean {
  return source === "recent" && typeof headRevision === "number" && headRevision > 1;
}

/**
 * Chooses the baseline revision to diff the live document against:
 * - When the reader has unread edits (`0 < visitSince < headRevision`), diff from `visitSince`
 *   so every change since their last visit is shown inline in the document.
 * - Otherwise (already caught up or first visit on a multi-revision page), diff from
 *   `headRevision - 1` so the latest revision's changes stay visible inline.
 */
export function resolveRecentDiffBaselineRevision({
  headRevision,
  visitSince,
}: {
  readonly headRevision: number | null | undefined;
  readonly visitSince: number | null | undefined;
}): { readonly baselineRevision: number | null; readonly unread: boolean } {
  if (typeof headRevision !== "number" || headRevision <= 1) {
    return { baselineRevision: null, unread: false };
  }
  if (typeof visitSince === "number" && visitSince > 0 && visitSince < headRevision) {
    return { baselineRevision: visitSince, unread: true };
  }
  return { baselineRevision: headRevision - 1, unread: false };
}

/** Steps through in-document diff hunks with modulo wrap-around (matching `PageFind`). */
export function stepRecentDiffIndex(current: number, delta: -1 | 0 | 1, total: number): number {
  if (total <= 0) return 0;
  const clamped = Number.isInteger(current) && current >= 0 && current < total ? current : 0;
  return (clamped + delta + total) % total;
}

/** Returns true while Yjs has not hydrated any content yet, avoiding a false "whole page deleted" flash. */
function isUnhydratedEmptyDoc(doc: DocNode, baseline: string): boolean {
  return doc.content.size <= 2 && doc.textContent.trim().length === 0 && baseline.trim().length > 0;
}

const recentDiffHunksCache = new WeakMap<DocNode, WeakMap<DocNode, readonly PageDocHunk[]>>();

/** Computes hunks from `baseDoc` → `liveDoc` in live-document coordinates (top to bottom), memoized by DocNode pair. */
export function computeRecentDiffHunks(
  liveDoc: DocNode,
  baseDoc: DocNode | null,
  baseline: string | null,
): { readonly hunks: readonly PageDocHunk[]; readonly ready: boolean } {
  if (baseline === null || !baseDoc) return { hunks: [], ready: false };
  if (isUnhydratedEmptyDoc(liveDoc, baseline)) return { hunks: [], ready: false };
  let byBase = recentDiffHunksCache.get(liveDoc);
  const cached = byBase?.get(baseDoc);
  if (cached) return { hunks: cached, ready: true };
  const hunks = pageDocHunks(liveDoc, baseDoc);
  if (!byBase) {
    byBase = new WeakMap<DocNode, readonly PageDocHunk[]>();
    recentDiffHunksCache.set(liveDoc, byBase);
  }
  byBase.set(baseDoc, hunks);
  return { hunks, ready: true };
}
