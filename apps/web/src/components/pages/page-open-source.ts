export type PageOpenSource = "recent" | "tree" | "direct";

/**
 * Decides whether opening a page should automatically overlay recent-change diffs inside the live
 * document. Only pages with revision history (`headRevision > 1`) opened from `Memory -> Recent`
 * auto-activate; `Tree`, internal links, and `r1` pages open cleanly without diff markers.
 */
export function shouldOpenPageInRecentChanges(
  source: PageOpenSource | null | undefined,
  headRevision: number | null | undefined,
): boolean {
  return source === "recent" && typeof headRevision === "number" && headRevision > 1;
}
