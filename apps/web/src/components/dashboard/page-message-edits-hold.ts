import type { QueryClient } from "@tanstack/react-query";
import { xmatrixQueryKeys } from "@/lib/query/query-keys";
import { shouldRetryXMatrixQuery, withAttemptTimeout, XMatrixApiError } from "@/lib/query/api-client";
import { xmatrixHubRead } from "@/lib/query/hub-read";
import { WEB_PROXY_ROUTES, HUB_ROUTES, type PageMessageEdit } from "@xmatrix/protocol";
import { parseChannelContentRevision } from "@/lib/relay-v2/channel-content-revision";

export interface VersionedPageEditsResult {
  edits?: PageMessageEdit[];
  contentRevision: number | null;
}

export const PAGE_EDITS_STALE_MS = 60_000;

// This read alone can report a conflict when edits overtake both Hub
// snapshots. Retry the read within the normal budget, never a write or denial.
export function retryPageEdits(failureCount: number, error: unknown): boolean {
  return error instanceof XMatrixApiError && error.status === 409 && error.code === "page_edit_window_changed"
    ? failureCount < 2
    : shouldRetryXMatrixQuery(failureCount, error);
}

export function readMessagePageEdits(
  channelId: string, messageIds: readonly string[], token: string, signal: AbortSignal,
) {
  return withAttemptTimeout(15_000, signal, (attempt) =>
    xmatrixHubRead<{ edits?: PageMessageEdit[]; contentAuthority?: unknown }>({
      method: "POST",
      hubPath: HUB_ROUTES.channel_page_edits(channelId),
      webUrl: WEB_PROXY_ROUTES.channel_page_edits(channelId),
      body: { messageIds },
      token,
      signal: attempt,
    }));
}

export function pageEditsQueryKey(userId: string, channelId: string, revision: number | undefined, ids: readonly string[]) {
  return xmatrixQueryKeys.domain({ userId }, "page-message-edits",
    [channelId, revision === undefined ? "rev:unversioned" : `rev:${revision}`, ...ids]);
}

// Keep only the last request's IDs. The query itself owns the answer, its age
// and invalidation. Looking it up by key avoids scanning every cached Flow.
export function pageEditsScopeKey(userId: string, channelId: string) {
  return xmatrixQueryKeys.domain({ userId }, "page-message-edits-scope", [channelId]);
}

/** A compacted history can ask for a subset of the last verified window.
 * Never stitch answers together or treat the absence of a card as coverage. */
export function initialPageEditsFromWiderScope(
  client: QueryClient, userId: string, channelId: string, revision: number | undefined,
  ids: readonly string[], now = Date.now(),
) {
  if (revision === undefined || !ids.length) return;
  const scope = client.getQueryData<{ revision: number; messageIds: readonly string[] }>(pageEditsScopeKey(userId, channelId));
  if (scope?.revision !== revision || scope.messageIds.length <= ids.length) return;
  if (client.getQueryState(pageEditsQueryKey(userId, channelId, revision, ids))) return;
  const prior = scope.messageIds;
  const state = client.getQueryState<VersionedPageEditsResult>(pageEditsQueryKey(userId, channelId, revision, prior));
  if (!state || state.status !== "success" || state.isInvalidated || state.fetchStatus !== "idle"
    || now < state.dataUpdatedAt || now - state.dataUpdatedAt >= PAGE_EDITS_STALE_MS
    || state.data?.contentRevision !== revision
    || !Array.isArray(state.data.edits)) return;
  const covered = new Set(prior);
  if (!ids.every(id => covered.has(id))) return;
  const requested = new Set(ids);
  return {
    initialData: { edits: state.data.edits.filter(edit => requested.has(edit.messageId)), contentRevision: revision },
    initialDataUpdatedAt: state.dataUpdatedAt,
  };
}

/**
 * What a new read of the page edits shows while it runs: the last read's edits for the messages still asked
 * about. The messages asked about change as the reader scrolls or a message arrives; without this every card
 * on screen would vanish until the new read answers, and come back when it does.
 */
export function heldPageMessageEdits(previous: { edits?: PageMessageEdit[] } | undefined,
  messageIds: readonly string[]): { edits: PageMessageEdit[] } | undefined {
  if (!previous?.edits?.length) return undefined;
  const asked = new Set(messageIds);
  const edits = previous.edits.filter((edit) => asked.has(edit.messageId));
  return edits.length ? { edits } : undefined;
}

/**
 * Reads page edits for a channel window carrying the true server-reported `contentRevision`
 * (never substituting `expectedRevision`). If an out-of-order HTTP read returns a revision
 * behind `expectedRevision`, checks bundled cache and re-reads at most once (never retrying
 * on failure). Any remaining revision mismatch surfaces honestly to `decideChannelFrame`.
 */
export async function fetchVersionedMessagePageEdits(input: {
  expectedRevision: number | undefined;
  signal: AbortSignal;
  readBundled: () => VersionedPageEditsResult | undefined;
  fetchHttp: () => Promise<{ edits?: PageMessageEdit[]; contentAuthority?: unknown }>;
}): Promise<VersionedPageEditsResult> {
  for (let attempt = 0; attempt < 2; attempt++) {
    input.signal.throwIfAborted();
    const bundled = input.readBundled();
    if (bundled) return bundled;
    const result = await input.fetchHttp();
    const serverRevision = parseChannelContentRevision(result.contentAuthority);
    const resolved: VersionedPageEditsResult = {
      edits: result.edits,
      contentRevision: serverRevision ?? null,
    };
    if (
      input.expectedRevision === undefined
      || serverRevision === undefined
      || serverRevision >= input.expectedRevision
      || attempt === 1
    ) {
      return resolved;
    }
  }
  return { edits: undefined, contentRevision: null };
}
