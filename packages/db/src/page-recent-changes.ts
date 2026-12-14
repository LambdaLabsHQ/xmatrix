import {
  pageEditGlimpses,
  type PageRecentChangeEntry,
  type PageRevision,
} from "@xmatrix/protocol";

export const DEFAULT_PAGE_RECENT_CHANGES_LIMIT = 12;
export const MAX_PAGE_RECENT_CHANGES_LIMIT = 25;
export const MAX_GLIMPSES_PER_CHANGE_ENTRY = 80;

export function clampRecentChangesLimit(raw?: number): number {
  if (typeof raw !== "number" || !Number.isFinite(raw)) {
    return DEFAULT_PAGE_RECENT_CHANGES_LIMIT;
  }
  return Math.min(Math.max(Math.trunc(raw), 1), MAX_PAGE_RECENT_CHANGES_LIMIT);
}

/**
 * Resolves the baseline revision a revision should be diffed against.
 * Explicit `basedOnRevision` wins; otherwise sequential revisions diff against `revision - 1`.
 */
export function baseRevisionForChange(revision: Pick<PageRevision, "revision" | "basedOnRevision">): number | null {
  if (revision.basedOnRevision !== null && revision.basedOnRevision > 0) {
    return revision.basedOnRevision;
  }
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
    const afterBody = bodyByRevision.get(rev.revision) ?? "";
    const beforeBody = baseRev !== null ? (bodyByRevision.get(baseRev) ?? "") : "";
    const allGlimpses = pageEditGlimpses(beforeBody, afterBody);
    const addedLines = allGlimpses.filter((g) => g.kind !== "removed").length;
    const removedLines = allGlimpses.filter((g) => g.kind !== "added").length;
    const glimpses = allGlimpses.length > maxGlimpses ? allGlimpses.slice(0, maxGlimpses) : allGlimpses;
    const truncatedGlimpses = allGlimpses.length > maxGlimpses ? allGlimpses.length - maxGlimpses : 0;
    return {
      revision: rev.revision,
      basedOnRevision: baseRev,
      kind: rev.kind,
      authors: rev.authors,
      conversationIds: rev.conversationIds,
      createdAt: rev.createdAt,
      ...(rev.result ? { result: rev.result } : {}),
      glimpses,
      addedLines,
      removedLines,
      ...(truncatedGlimpses > 0 ? { truncatedGlimpses } : {}),
    };
  });
}
