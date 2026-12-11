import type { PageAuthor, PageEditGlimpse, PageRecentChangeEntry, PageRevisionResult } from "@xmatrix/protocol";

/** Initial changed lines shown per revision item before expanding inline. */
export const INITIAL_VISIBLE_GLIMPSES_PER_ENTRY = 4;

/** Maximum plain-text focus snippets forwarded to `PageFocusTarget` when jumping into the full document. */
const MAX_FOCUS_TEXTS = 4;

export interface RecentChangeSectionGroup {
  readonly blockId: string;
  readonly section: string;
  readonly glimpses: readonly PageEditGlimpse[];
  readonly focusTexts: readonly string[];
}

export interface PartitionedRecentChanges {
  readonly unread: readonly PageRecentChangeEntry[];
  readonly earlier: readonly PageRecentChangeEntry[];
}

/** One navigable change stop inside a live document (newest revision first, section order within a revision). */
export interface RecentChangeStop {
  readonly id: string;
  readonly revision: number;
  readonly blockId: string;
  readonly section: string;
  readonly authors: readonly PageAuthor[];
  readonly createdAt: string;
  readonly addedLines: number;
  readonly removedLines: number;
  readonly result: PageRevisionResult | null;
  readonly focusTexts: readonly string[];
  readonly previewGlimpse: PageEditGlimpse | null;
  readonly unread: boolean;
}

/**
 * Only pages opened from `Memory -> Recent` that already have revision history (`headRevision > 1`)
 * land in the vertical recent-changes feed. Newly created `r1` pages, `Tree` opens, and direct links
 * open straight into the full document.
 */
export function shouldOpenPageInRecentChanges(
  source: "recent" | "tree" | "direct",
  headRevision: number | null | undefined,
): boolean {
  return source === "recent" && typeof headRevision === "number" && headRevision > 1;
}

/**
 * Extracts the current (non-removed) plain text of a diff glimpse so jumping from a change row
 * scrolls and highlights the exact matching text inside the live document.
 */
function currentGlimpseText(glimpse: PageEditGlimpse): string {
  const text = glimpse.segments
    .filter((segment) => segment.change !== "removed")
    .map((segment) => segment.text)
    .join("")
    .trim();
  return text || glimpse.segments.map((segment) => segment.text).join("").trim();
}

/**
 * Groups a revision's diff glimpses by section in page order, preserving order of first appearance
 * and collecting focus snippets for direct jump-to-section navigation.
 */
export function groupRecentChangeSections(
  glimpses: readonly PageEditGlimpse[],
): RecentChangeSectionGroup[] {
  const byKey = new Map<string, { blockId: string; section: string; glimpses: PageEditGlimpse[] }>();
  const ordered: Array<{ blockId: string; section: string; glimpses: PageEditGlimpse[] }> = [];
  for (const glimpse of glimpses) {
    const key = `${glimpse.blockId}\u0000${glimpse.section}`;
    let group = byKey.get(key);
    if (!group) {
      group = { blockId: glimpse.blockId, section: glimpse.section, glimpses: [] };
      byKey.set(key, group);
      ordered.push(group);
    }
    group.glimpses.push(glimpse);
  }
  return ordered.map((group) => {
    const nonRemoved = group.glimpses.filter((g) => g.kind !== "removed");
    const candidates = nonRemoved.length > 0 ? nonRemoved : group.glimpses;
    const focusTexts: string[] = [];
    for (const glimpse of candidates) {
      const text = currentGlimpseText(glimpse);
      if (text && !focusTexts.includes(text)) {
        focusTexts.push(text);
        if (focusTexts.length >= MAX_FOCUS_TEXTS) break;
      }
    }
    return {
      blockId: group.blockId,
      section: group.section,
      glimpses: group.glimpses,
      focusTexts,
    };
  });
}

/**
 * Limits visible glimpses across section groups for compact vertical scanning while keeping
 * section grouping intact.
 */
export function sliceRecentChangeSections(
  groups: readonly RecentChangeSectionGroup[],
  maxGlimpses: number,
): { readonly visible: readonly RecentChangeSectionGroup[]; readonly hiddenCount: number } {
  const total = groups.reduce((sum, group) => sum + group.glimpses.length, 0);
  if (total <= maxGlimpses) {
    return { visible: groups, hiddenCount: 0 };
  }
  const visible: RecentChangeSectionGroup[] = [];
  let remaining = maxGlimpses;
  for (const group of groups) {
    if (remaining <= 0) break;
    if (group.glimpses.length <= remaining) {
      visible.push(group);
      remaining -= group.glimpses.length;
    } else {
      visible.push({
        ...group,
        glimpses: group.glimpses.slice(0, remaining),
      });
      remaining = 0;
    }
  }
  return { visible, hiddenCount: total - maxGlimpses };
}

/**
 * Splits recent change entries into unread ("since your last visit") and earlier revisions.
 * When `sinceRevision` is null or already caught up, `unread` is empty and all entries remain in `earlier`.
 */
export function partitionRecentChanges(
  entries: readonly PageRecentChangeEntry[],
  sinceRevision: number | null,
): PartitionedRecentChanges {
  if (sinceRevision === null) {
    return { unread: [], earlier: entries };
  }
  const unread: PageRecentChangeEntry[] = [];
  const earlier: PageRecentChangeEntry[] = [];
  for (const entry of entries) {
    if (entry.revision > sinceRevision) unread.push(entry);
    else earlier.push(entry);
  }
  return { unread, earlier };
}

/** Picks the primary jump target for clicking an entry header or empty-glimpse fallback. */
export function primaryJumpTargetForEntry(
  groups: readonly RecentChangeSectionGroup[],
): { readonly blockId: string; readonly focusTexts: readonly string[] } {
  const preferred = groups.find((group) => group.glimpses.some((g) => g.kind !== "removed")) ?? groups[0];
  if (!preferred) return { blockId: "", focusTexts: [] };
  return { blockId: preferred.blockId, focusTexts: preferred.focusTexts };
}

/**
 * Flattens recent revisions into an ordered list of in-document jump stops (newest revision first;
 * within each revision, sections in page order) so `↑` / `↓` steps smoothly across every recent change
 * inside the live document.
 */
export function flattenRecentChangeStops(
  entries: readonly PageRecentChangeEntry[],
  sinceRevision: number | null,
): RecentChangeStop[] {
  const stops: RecentChangeStop[] = [];
  for (const entry of entries) {
    const unread = sinceRevision !== null && entry.revision > sinceRevision;
    const groups = groupRecentChangeSections(entry.glimpses);
    if (groups.length === 0) {
      stops.push({
        id: `${entry.revision}:0`,
        revision: entry.revision,
        blockId: "",
        section: "",
        authors: entry.authors,
        createdAt: entry.createdAt,
        addedLines: entry.addedLines,
        removedLines: entry.removedLines,
        result: entry.result ?? null,
        focusTexts: [],
        previewGlimpse: null,
        unread,
      });
      continue;
    }
    groups.forEach((group, index) => {
      const previewGlimpse = group.glimpses.find((g) => g.kind !== "removed") ?? group.glimpses[0] ?? null;
      stops.push({
        id: `${entry.revision}:${index}`,
        revision: entry.revision,
        blockId: group.blockId,
        section: group.section,
        authors: entry.authors,
        createdAt: entry.createdAt,
        addedLines: entry.addedLines,
        removedLines: entry.removedLines,
        result: entry.result ?? null,
        focusTexts: group.focusTexts,
        previewGlimpse,
        unread,
      });
    });
  }
  return stops;
}

/** Steps through in-document change stops with clean modulo wrap-around (matching `PageFind`). */
export function stepRecentChangeIndex(current: number, delta: -1 | 1, total: number): number {
  if (total <= 0) return 0;
  const clamped = Number.isInteger(current) && current >= 0 && current < total ? current : 0;
  return (clamped + delta + total) % total;
}
