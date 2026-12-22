import {
  baseRevisionForChange as mbtBaseRevisionForChange,
  clampRecentChangesLimit as mbtClampRecentChangesLimit,
  summarizePageChangeGlimpses,
} from "#mbt/db_core";
import {
  pageEditGlimpses,
  type PageRecentChangeEntry,
  type PageRevision,
} from "@xmatrix/protocol";

export const MAX_GLIMPSES_PER_CHANGE_ENTRY = 80;

export function clampRecentChangesLimit(raw?: number): number {
  return mbtClampRecentChangesLimit(typeof raw === "number", typeof raw === "number" ? raw : 0);
}

/**
 * Resolves the baseline revision a revision should be diffed against.
 * Explicit `basedOnRevision` wins; otherwise sequential revisions diff against `revision - 1`.
 */
export function baseRevisionForChange(revision: Pick<PageRevision, "revision" | "basedOnRevision">): number | null {
  const res = mbtBaseRevisionForChange(
    revision.revision,
    revision.basedOnRevision !== null,
    revision.basedOnRevision ?? 0,
  );
  return res.has_base ? res.base_revision : null;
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
    const summary = summarizePageChangeGlimpses(
      allGlimpses.map((g) => g.kind),
      maxGlimpses,
    );
    const glimpses = summary.keep_count < allGlimpses.length
      ? allGlimpses.slice(0, summary.keep_count)
      : allGlimpses;
    return {
      revision: rev.revision,
      basedOnRevision: baseRev,
      kind: rev.kind,
      authors: rev.authors,
      conversationIds: rev.conversationIds,
      createdAt: rev.createdAt,
      ...(rev.result ? { result: rev.result } : {}),
      glimpses,
      addedLines: summary.added_lines,
      removedLines: summary.removed_lines,
      ...(summary.truncated_glimpses > 0 ? { truncatedGlimpses: summary.truncated_glimpses } : {}),
    };
  });
}
