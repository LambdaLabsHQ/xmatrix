import type { PageSummary } from "@xmatrix/protocol";

type PageNode = Pick<PageSummary, "pageId" | "parentPageId">;

/** A readable page below an unreadable parent is a root in this reader's tree. */
export function visibleParent(page: PageNode, known: { has(id: string): boolean }): string | null {
  return page.parentPageId && known.has(page.parentPageId) ? page.parentPageId : null;
}

/** Follow the same edges as the sidebar, root first, including the page itself. */
export function pagePath<T extends PageNode>(byId: ReadonlyMap<string, T>, pageId: string | null): T[] {
  const path: T[] = [];
  const seen = new Set<string>();
  let current = pageId;
  while (current && !seen.has(current)) {
    const page = byId.get(current);
    if (!page) break;
    seen.add(current);
    path.push(page);
    current = visibleParent(page, byId);
  }
  return path.reverse();
}

export function pathLabel(path: readonly Pick<PageSummary, "title">[]): string {
  return path.map(page => page.title).join(" › ");
}
