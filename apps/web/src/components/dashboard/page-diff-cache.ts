import type { QueryClient } from "@tanstack/react-query";
import {
  pageEditRuns,
  pageRichDiffBlocks,
  type ChannelOpenBundle,
  type PageMessageEdit,
  type PageRichDiffEntry,
} from "@xmatrix/protocol";
import { extractEditedMemorySlices, type EditedMemorySliceTarget } from "./memory-slice-model";

const MAX_DIFF_CACHE_ENTRIES = 128;

interface CachedDiffEntry {
  readonly before: string;
  readonly after: string;
  readonly entries: readonly PageRichDiffEntry[];
}

const diffCacheByClient = new WeakMap<QueryClient, Map<string, CachedDiffEntry>>();
const editedSlicesCache = new WeakMap<readonly PageRichDiffEntry[], readonly EditedMemorySliceTarget[]>();
const warmQueueByClient = new WeakMap<QueryClient, { readonly queue: ChannelOpenBundle[]; timer: number }>();

function getClientDiffCache(queryClient: QueryClient): Map<string, CachedDiffEntry> {
  let cache = diffCacheByClient.get(queryClient);
  if (!cache) {
    cache = new Map<string, CachedDiffEntry>();
    diffCacheByClient.set(queryClient, cache);
  }
  return cache;
}

function fingerprintText(text: string): number {
  let hash = 2166136261;
  const len = text.length;
  const step = len > 256 ? Math.floor(len / 64) : 1;
  for (let i = 0; i < len; i += step) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  hash ^= len;
  return hash >>> 0;
}

function diffCacheKey(before: string, after: string): string {
  return `${before.length}:${fingerprintText(before)}->${after.length}:${fingerprintText(after)}`;
}

/**
 * Bounded O(1) memoization of `pageRichDiffBlocks` scoped to the session's
 * `QueryClient`, shared across `PageEditCard`, `MemoryLiveBlockWindow`, and
 * background `openBundle` prewarming so identical revision pairs are never
 * diffed twice or computed synchronously on Frame 0, and never leak across accounts.
 */
export function cachedPageRichDiffBlocks(
  queryClient: QueryClient,
  beforeBody: string,
  afterBody: string,
): readonly PageRichDiffEntry[] {
  const cache = getClientDiffCache(queryClient);
  const key = diffCacheKey(beforeBody, afterBody);
  const existing = cache.get(key);
  if (existing && existing.before === beforeBody && existing.after === afterBody) {
    cache.delete(key);
    cache.set(key, existing);
    return existing.entries;
  }
  const entries = pageRichDiffBlocks(beforeBody, afterBody);
  if (cache.size >= MAX_DIFF_CACHE_ENTRIES) {
    const oldest = cache.keys().next().value;
    if (oldest !== undefined) cache.delete(oldest);
  }
  cache.set(key, { before: beforeBody, after: afterBody, entries });
  return entries;
}

/** WeakMap-memoized `extractEditedMemorySlices` keyed on the immutable diff entry array. */
export function cachedEditedMemorySlices(
  entries: readonly PageRichDiffEntry[],
): readonly EditedMemorySliceTarget[] {
  const existing = editedSlicesCache.get(entries);
  if (existing) return existing;
  const slices = extractEditedMemorySlices(entries);
  editedSlicesCache.set(entries, slices);
  return slices;
}

function bodyOfRecord(value: unknown): string | null {
  if (!value || typeof value !== "object") return null;
  const body = (value as { body?: unknown }).body;
  return typeof body === "string" ? body : null;
}

function headRevisionOfRecord(value: unknown): number {
  if (!value || typeof value !== "object") return 0;
  const head = (value as { headRevision?: unknown }).headRevision;
  return typeof head === "number" && Number.isInteger(head) ? head : 0;
}

/**
 * Warms `cachedPageRichDiffBlocks` and `cachedEditedMemorySlices` off the click
 * critical path for revision pairs already delivered inside an `openBundle`.
 */
export function prewarmOpenBundleDiffs(queryClient: QueryClient, bundle: ChannelOpenBundle): void {
  const docs = bundle.pageDocuments;
  const revs = bundle.pageRevisions;
  if (!docs && !revs) return;

  const resolveBody = (pageId: string, revision: number): string | null => {
    if (revision <= 0) return "";
    const revBody = revs ? bodyOfRecord(revs[`${pageId}:${revision}`]) : null;
    if (revBody !== null) return revBody;
    const doc = docs?.[pageId];
    if (doc && headRevisionOfRecord(doc) === revision) return bodyOfRecord(doc);
    return null;
  };

  if (Array.isArray(bundle.pageEdits?.edits)) {
    for (const edit of bundle.pageEdits.edits as readonly PageMessageEdit[]) {
      const runs = pageEditRuns(edit);
      if (runs.length === 0) continue;
      const combined: PageRichDiffEntry[] = [];
      let complete = true;
      for (const { from, to } of runs) {
        const before = resolveBody(edit.pageId, from);
        const after = resolveBody(edit.pageId, to);
        if (before === null || after === null) {
          complete = false;
          break;
        }
        const diff = cachedPageRichDiffBlocks(queryClient, before, after);
        if (runs.length === 1) {
          cachedEditedMemorySlices(diff);
        } else {
          for (const entry of diff) combined.push(entry);
        }
      }
      if (complete && runs.length > 1 && combined.length > 0) {
        cachedEditedMemorySlices(combined);
      }
    }
  }

  if (docs && revs) {
    for (const [pageId, doc] of Object.entries(docs)) {
      const head = headRevisionOfRecord(doc);
      if (head <= 1) continue;
      const currentBody = bodyOfRecord(doc);
      const prevBody = bodyOfRecord(revs[`${pageId}:${head - 1}`]);
      if (currentBody !== null && prevBody !== null) {
        cachedPageRichDiffBlocks(queryClient, prevBody, currentBody);
      }
    }
  }
}

/** Schedules open-bundle diff prewarming on a post-hydration macrotask (zero sync cost on misses). */
export function schedulePrewarmOpenBundleDiffs(queryClient: QueryClient, bundle: ChannelOpenBundle): void {
  if (typeof window === "undefined") return;
  if (!bundle.pageRevisions && !bundle.pageDocuments) return;
  if (!bundle.pageEdits?.edits?.length && !bundle.pageRevisions) return;
  let state = warmQueueByClient.get(queryClient);
  if (!state) {
    state = { queue: [], timer: 0 };
    warmQueueByClient.set(queryClient, state);
  }
  state.queue.push(bundle);
  if (state.timer) return;
  const drain = () => {
    state!.timer = 0;
    const next = state!.queue.shift();
    if (next) prewarmOpenBundleDiffs(queryClient, next);
    if (state!.queue.length > 0) {
      state!.timer = window.setTimeout(drain, 0);
    }
  };
  state.timer = window.setTimeout(drain, 0);
}
