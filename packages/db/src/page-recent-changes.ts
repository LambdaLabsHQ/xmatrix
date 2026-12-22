import { pageEditGlimpses, type PageRecentChangeEntry, type PageRevision } from "@xmatrix/protocol";
import { compact } from "./row-codec.js";

export const DEFAULT_PAGE_RECENT_CHANGES_LIMIT = 12;
export const MAX_PAGE_RECENT_CHANGES_LIMIT = 25;
export const MAX_GLIMPSES_PER_CHANGE_ENTRY = 80;

export function clampRecentChangesLimit(raw?: number): number {
  if (typeof raw !== "number" || !Number.isFinite(raw)) return DEFAULT_PAGE_RECENT_CHANGES_LIMIT;
  return Math.min(Math.max(Math.trunc(raw), 1), MAX_PAGE_RECENT_CHANGES_LIMIT);
}

/**
 * Resolves the baseline revision a revision should be diffed against.
 * Explicit `basedOnRevision` wins; otherwise sequential revisions diff against `revision - 1`.
 */
export function baseRevisionForChange(revision: Pick<PageRevision, "revision" | "basedOnRevision">): number | null {
  if (revision.basedOnRevision !== null && revision.basedOnRevision > 0) return revision.basedOnRevision;
  return revision.revision > 1 ? revision.revision - 1 : null;
}

/**
 * Builds structured vertical change-feed entries outside the DB checkout so markdown diffing
 * never holds a Postgres connection (XMATRIX-HUB-82).
 */
export function buildPageRecentChangeEntries(
  revisions: readonly PageRevision[],
  bodyByRevision: ReadonlyMap<number, string>,
  maxGlimpses = MAX_GLIMPSES_PER_CHANGE_ENTRY,
): PageRecentChangeEntry[] {
  return revisions.map((rev) => {
    const baseRev = baseRevisionForChange(rev);
    const allGlimpses = pageEditGlimpses(
      baseRev !== null ? (bodyByRevision.get(baseRev) ?? "") : "",
      bodyByRevision.get(rev.revision) ?? "",
    );
    const truncated = allGlimpses.length > maxGlimpses ? allGlimpses.length - maxGlimpses : 0;
    return compact({
      revision: rev.revision,
      basedOnRevision: baseRev,
      kind: rev.kind,
      authors: rev.authors,
      conversationIds: rev.conversationIds,
      createdAt: rev.createdAt,
      result: rev.result,
      glimpses: truncated > 0 ? allGlimpses.slice(0, maxGlimpses) : allGlimpses,
      addedLines: allGlimpses.filter((g) => g.kind !== "removed").length,
      removedLines: allGlimpses.filter((g) => g.kind !== "added").length,
      truncatedGlimpses: truncated > 0 ? truncated : undefined,
    });
  });
}
