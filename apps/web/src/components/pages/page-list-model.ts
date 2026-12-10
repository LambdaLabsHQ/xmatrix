import type { PageAuthor, PageLatestResult, PageResultKind, PageSummary, PageTreeActivity, PageTreeAgent } from "@xmatrix/protocol";
import { formatRelativeAge } from "../dashboard/time-display";

export type MemoryListMode = "recent" | "tree";

export const DEFAULT_MEMORY_LIST_MODE: MemoryListMode = "recent";
export const MEMORY_LIST_MODE_STORAGE_KEY = "xmatrix:memory-list-mode";

export const PAGE_RESULT_KIND_LABEL: Readonly<Record<PageResultKind, string>> = {
  shipped: "Shipped",
  decided: "Decided",
  problem: "Problem",
  fixed: "Fixed",
  number: "Metric",
};

export interface MemoryListActivities {
  readonly agents: ReadonlyMap<string, readonly PageTreeAgent[]>;
  readonly discussions: ReadonlyMap<string, PageTreeActivity["discussions"]>;
}

export type PageRowMetaDescriptor =
  | { readonly kind: "editing"; readonly text: string }
  | { readonly kind: "discussion"; readonly author: string; readonly preview: string }
  | {
    readonly kind: "result";
    readonly resultKind: PageResultKind;
    readonly label: string;
    readonly text: string;
    readonly section: string | null;
    readonly author: string | null;
  }
  | { readonly kind: "summary"; readonly text: string; readonly author: string | null }
  | { readonly kind: "reading"; readonly text: string }
  | { readonly kind: "edited"; readonly text: string }
  | { readonly kind: "parent"; readonly text: string };

export function readMemoryListMode(storage?: Pick<Storage, "getItem"> | null): MemoryListMode {
  try {
    const store = storage === undefined ? (typeof window !== "undefined" ? window.localStorage : null) : storage;
    const raw = store?.getItem(MEMORY_LIST_MODE_STORAGE_KEY);
    if (raw === "tree" || raw === "recent") return raw;
  } catch {
    // Storage may be unavailable in private browsing or restricted contexts.
  }
  return DEFAULT_MEMORY_LIST_MODE;
}

export function writeMemoryListMode(mode: MemoryListMode, storage?: Pick<Storage, "setItem"> | null): void {
  try {
    const store = storage === undefined ? (typeof window !== "undefined" ? window.localStorage : null) : storage;
    store?.setItem(MEMORY_LIST_MODE_STORAGE_KEY, mode);
  } catch {
    // Ignore storage write errors.
  }
}

export function pageContentEditedAt(page: Pick<PageSummary, "updatedAt" | "lastEditedAt">): string {
  return page.lastEditedAt || page.updatedAt;
}

export function pageActivityAt(
  page: Pick<PageSummary, "updatedAt" | "lastEditedAt">,
  discussions?: PageTreeActivity["discussions"],
): string {
  const editedAt = pageContentEditedAt(page);
  const editedMs = Date.parse(editedAt);
  const discussionAt = discussions?.latest?.sentAt ?? null;
  const discussionMs = discussionAt ? Date.parse(discussionAt) : Number.NaN;
  if (Number.isFinite(discussionMs) && (!Number.isFinite(editedMs) || discussionMs > editedMs)) {
    return discussionAt!;
  }
  return editedAt;
}

export function orderRecentPages(
  pages: readonly PageSummary[],
  activity?: MemoryListActivities,
): PageSummary[] {
  if (pages.length <= 1) return [...pages];
  return pages
    .map((page, index) => {
      const agents = activity?.agents.get(page.pageId) ?? [];
      const discussions = activity?.discussions.get(page.pageId);
      const editing = agents.some((agent) => agent.activity === "editing");
      const activityMs = Date.parse(pageActivityAt(page, discussions));
      return {
        page,
        index,
        editing,
        activityMs: Number.isFinite(activityMs) ? activityMs : 0,
      };
    })
    .sort((a, b) => {
      if (a.editing !== b.editing) return a.editing ? -1 : 1;
      if (b.activityMs !== a.activityMs) return b.activityMs - a.activityMs;
      if (b.page.headRevision !== a.page.headRevision) return b.page.headRevision - a.page.headRevision;
      return a.index - b.index;
    })
    .map((entry) => entry.page);
}

export function pageParentTitleMap(pages: readonly Pick<PageSummary, "pageId" | "parentPageId" | "title">[]): Map<string, string | null> {
  const byId = new Map(pages.map((page) => [page.pageId, page]));
  const result = new Map<string, string | null>();
  for (const page of pages) {
    const parent = page.parentPageId ? byId.get(page.parentPageId) : undefined;
    result.set(page.pageId, parent ? parent.title : null);
  }
  return result;
}

export function pageBreadcrumbPath(
  pages: readonly Pick<PageSummary, "pageId" | "parentPageId" | "title">[],
  pageId: string,
): string {
  const byId = new Map(pages.map((page) => [page.pageId, page]));
  const chain: string[] = [];
  const seen = new Set<string>();
  let current = byId.get(pageId);
  while (current && !seen.has(current.pageId)) {
    seen.add(current.pageId);
    chain.unshift(current.title);
    current = current.parentPageId ? byId.get(current.parentPageId) : undefined;
  }
  return chain.join(" › ");
}

export function duplicatePageTitleSet(pages: readonly Pick<PageSummary, "title">[]): Set<string> {
  const counts = new Map<string, number>();
  for (const page of pages) {
    const key = page.title.trim().toLowerCase();
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  const duplicates = new Set<string>();
  for (const [key, count] of counts) {
    if (count > 1) duplicates.add(key);
  }
  return duplicates;
}

function formatAgentNames(agents: readonly PageTreeAgent[]): string {
  const unique = [...new Set(agents.map((a) => a.name))];
  return unique.length > 2 ? `${unique.slice(0, 2).join(", ")} +${unique.length - 2}` : unique.join(", ");
}

export function formatPageAuthors(authors: readonly PageAuthor[] | undefined): string | null {
  if (!authors || authors.length === 0) return null;
  const unique = [...new Set(authors.map((author) => author.label.trim()).filter(Boolean))];
  if (unique.length === 0) return null;
  return unique.length > 2 ? `${unique.slice(0, 2).join(", ")} +${unique.length - 2}` : unique.join(", ");
}

function shouldShowLatestResult(
  page: Pick<PageSummary, "headRevision" | "readRevision" | "summary" | "latestResult">,
): page is Pick<PageSummary, "headRevision" | "readRevision" | "summary"> & { latestResult: PageLatestResult } {
  const result = page.latestResult;
  if (!result || !result.text.trim()) return false;
  if (result.revision === page.headRevision) return true;
  const unread = typeof page.readRevision === "number" ? Math.max(0, page.headRevision - page.readRevision) : 0;
  if (unread > 0 && result.revision > (page.readRevision ?? 0)) return true;
  const hasCurrentSummary = Boolean(page.summary?.text && page.summary.revision === page.headRevision);
  return !hasCurrentSummary;
}

export function describePageRowMeta(
  page: Pick<PageSummary, "updatedAt" | "lastEditedAt" | "lastEditedBy" | "summary" | "latestResult" | "headRevision" | "readRevision">,
  agents: readonly PageTreeAgent[],
  discussions?: PageTreeActivity["discussions"],
  options?: { parentTitle?: string | null; now?: number },
): PageRowMetaDescriptor {
  const now = options?.now ?? Date.now();
  const editing = agents.filter((a) => a.activity === "editing");
  if (editing.length > 0) {
    const sections = [...new Set(editing.map((a) => a.section).filter(Boolean))];
    return {
      kind: "editing",
      text: `${formatAgentNames(editing)} editing${sections.length === 1 ? ` · ${sections[0]}` : ""}`,
    };
  }

  const contentEditedAt = pageContentEditedAt(page);
  const contentEditedMs = Date.parse(contentEditedAt);
  const latestDiscussion = discussions?.latest ?? null;
  if (latestDiscussion) {
    const discussionMs = Date.parse(latestDiscussion.sentAt);
    const hasUnreadReplies = (discussions?.unread ?? 0) > 0;
    const discussionIsFresh = Number.isFinite(discussionMs)
      && (!Number.isFinite(contentEditedMs) || discussionMs >= contentEditedMs);
    if (hasUnreadReplies || discussionIsFresh || !shouldShowLatestResult(page)) {
      return {
        kind: "discussion",
        author: latestDiscussion.from.label,
        preview: latestDiscussion.bodyPreview,
      };
    }
  }

  if (shouldShowLatestResult(page)) {
    const result = page.latestResult;
    return {
      kind: "result",
      resultKind: result.kind,
      label: PAGE_RESULT_KIND_LABEL[result.kind],
      text: result.text.trim(),
      section: result.block?.title ?? null,
      author: result.revision === page.headRevision ? formatPageAuthors(page.lastEditedBy) : null,
    };
  }

  if (page.summary?.text && page.summary.revision === page.headRevision) {
    return {
      kind: "summary",
      text: page.summary.text,
      author: formatPageAuthors(page.lastEditedBy),
    };
  }

  if (agents.length > 0) {
    return {
      kind: "reading",
      text: `${formatAgentNames(agents)} reading`,
    };
  }

  const age = formatRelativeAge(contentEditedAt, now);
  const editors = formatPageAuthors(page.lastEditedBy);
  if (editors) {
    return {
      kind: "edited",
      text: `${editors} edited${age ? ` ${age}` : ""}`,
    };
  }

  if (options?.parentTitle) {
    return {
      kind: "parent",
      text: age ? `${options.parentTitle} · Edited ${age}` : options.parentTitle,
    };
  }

  return {
    kind: "edited",
    text: age ? `Edited ${age}` : "",
  };
}
