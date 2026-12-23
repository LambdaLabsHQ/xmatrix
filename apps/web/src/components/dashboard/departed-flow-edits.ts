import type { QueryClient } from "@tanstack/react-query";
import { xmatrixQueryKeys } from "@/lib/query/query-keys";
import { pageApi } from "@/lib/pages/page-client";
import { flowLayoutRetention } from "@/lib/query/flow-layout-retention";
import { parseChannelContentRevision } from "@/lib/relay-v2/channel-content-revision";
import type { HistoryBook } from "./channel-history-book";
import {
  hasVerifiedOpeningPageEdits,
  prefetchMissingPageEditSnapshots,
} from "./channel-open-bundle-cache";
import { isMobilePowerClient, isUnderThermalPressure } from "./mobile-dock-policy";
import {
  PAGE_EDITS_STALE_MS,
  pageEditsQueryKey,
  pageEditsScopeKey,
  readMessagePageEdits,
  retryPageEdits,
  type VersionedPageEditsResult,
} from "./page-message-edits-hold";
import { openingEditIds, type OpeningChannelContext } from "./channel-opening-context";

export const MAX_HOT_DEPARTED_FLOWS = 6;
const DEPARTED_EDIT_SETTLE_MS = 150;

export interface WatchDepartedFlowEditsOptions {
  readonly spaceId?: string | null;
  readonly onSynced?: (channelId: string) => void;
  readonly openingContext?: OpeningChannelContext;
}

function openingScope(book: HistoryBook, userId: string, channelId: string, openingContext?: OpeningChannelContext) {
  const held = book.get(channelId);
  if (held?.contentRevision === undefined) return;
  const ids = openingEditIds(held, openingContext);
  if (!ids.length) return;
  const revision = held.contentRevision;
  return { revision, ids, queryKey: pageEditsQueryKey(userId, channelId, revision, ids) };
}

/**
 * Prefetches verified `page-message-edits` for a channel whose history window is already
 * current at `revision`, recording its scope and prefetching any missing historical
 * PageDocument revision snapshots referenced by the returned edits.
 */
export function prefetchVerifiedOpeningPageEdits(input: {
  readonly client: QueryClient;
  readonly userId: string;
  readonly spaceId?: string | null;
  readonly channelId: string;
  readonly revision: number;
  readonly ids: readonly string[];
  readonly token: string;
  readonly onSynced?: (channelId: string) => void;
}): void {
  const { client, userId, spaceId, channelId, revision, ids, token, onSynced } = input;
  if (!ids.length || !userId || !channelId || !token) return;
  const queryKey = pageEditsQueryKey(userId, channelId, revision, ids);
  if (client.getQueryState(queryKey)) return;
  // A click can attach the opening observer to this same in-flight query.
  // Keep idle speculation single-shot, but honor the reader's retry policy.
  const { queryHash } = client.defaultQueryOptions({ queryKey });
  const opening = () => client.getQueryCache().get(queryHash)?.isActive() === true;
  void client.prefetchQuery<VersionedPageEditsResult>({
    ...flowLayoutRetention,
    queryKey,
    retry: (count, error) => opening() && retryPageEdits(count, error),
    queryFn: async ({ signal }) => {
      const response = await readMessagePageEdits(channelId, ids, token, signal);
      signal.throwIfAborted();
      const contentRevision = parseChannelContentRevision(response.contentAuthority);
      if (contentRevision !== revision || !Array.isArray(response.edits)) {
        // Let the frame gate repair the lagging side without publishing
        // mismatched cards or marking this scope as verified.
        if (opening() && contentRevision !== revision) return { contentRevision: contentRevision ?? null };
        throw new Error("Unconfirmed edit window");
      }
      client.setQueryData(pageEditsScopeKey(userId, channelId), { revision, messageIds: [...ids] });
      if (spaceId && response.edits.length > 0) {
        void prefetchMissingPageEditSnapshots(client, userId, spaceId, token, response.edits, signal);
      }
      onSynced?.(channelId);
      return { contentRevision, edits: response.edits };
    },
  });
}

// Watches a recently departed Flow whose exact opening scope was verified.
// A push is a reason to ask, never proof that the old edits still apply.
// Nothing runs on a timer when the Flow is quiet.
export function watchDepartedFlowEdits(
  book: HistoryBook,
  client: QueryClient,
  userId: string,
  channelId: string,
  token: () => string | undefined,
  options?: WatchDepartedFlowEditsOptions,
) {
  if (isMobilePowerClient()) return;
  const prior = openingScope(book, userId, channelId, options?.openingContext);
  if (!prior) return;
  if (!hasVerifiedOpeningPageEdits(client, userId, channelId, prior.revision, prior.ids)) return;

  const trailKey = xmatrixQueryKeys.domain({ userId }, "conversation-memory-cursor-trail", [channelId]);
  const hadTrail = client.getQueryData(trailKey) !== undefined;
  const until = Date.now() + flowLayoutRetention.gcTime;
  let firstRefresh = true;
  let nextRead = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const refresh = () => {
    const access = token();
    if (!access || Date.now() >= until || navigator.onLine === false || isUnderThermalPressure()) return;
    const scope = openingScope(book, userId, channelId, options?.openingContext);
    if (!scope) return;
    // Agent pushes invalidate the cursor trail as well. Only replace a
    // previously displayed trail, never a complete or in-flight one.
    const missingTrail = hadTrail && !client.getQueryState(trailKey);
    const missingEdits = !hasVerifiedOpeningPageEdits(client, userId, channelId, scope.revision, scope.ids)
      && !client.getQueryState(scope.queryKey);
    if (!missingTrail && !missingEdits) return;
    // Allow one follow-up if another push overtakes the first read.
    // Subsequent reads keep the sustained one-per-minute limit.
    if (!firstRefresh) nextRead = Date.now() + PAGE_EDITS_STALE_MS;
    firstRefresh = false;
    if (missingTrail) void client.prefetchQuery({
      ...flowLayoutRetention,
      queryKey: trailKey,
      retry: false,
      queryFn: ({ signal }) => pageApi.conversationCursorTrail(channelId, access, signal),
    });
    if (missingEdits) {
      prefetchVerifiedOpeningPageEdits({
        client,
        userId,
        spaceId: options?.spaceId,
        channelId,
        revision: scope.revision,
        ids: scope.ids,
        token: access,
        onSynced: options?.onSynced,
      });
    }
  };
  const unsubscribe = book.subscribe((changed) => {
    if (changed !== channelId) return;
    clearTimeout(timer);
    if (!book.has(channelId) || Date.now() >= until) return;
    timer = setTimeout(refresh, Math.max(DEPARTED_EDIT_SETTLE_MS, nextRead - Date.now()));
  });
  return () => { clearTimeout(timer); unsubscribe(); };
}

/**
 * Bounded LRU pool keeping up to `maxFlows` recently visited Flows warm in the
 * background as WS pushes arrive, so rapid multi-Flow switching (A -> B -> C -> A)
 * does not drop earlier Flows and fall back to synchronous round trips.
 */
export function createRecentFlowEditSyncPool(input: {
  readonly book: HistoryBook;
  readonly client: QueryClient;
  readonly userId: string;
  readonly token: () => string | undefined;
  readonly maxFlows?: number;
  readonly onSynced?: (channelId: string) => void;
}) {
  const maxFlows = Math.max(1, input.maxFlows ?? MAX_HOT_DEPARTED_FLOWS);
  const watchers = new Map<string, () => void>();

  const stopOne = (channelId: string) => {
    const stop = watchers.get(channelId);
    if (!stop) return;
    watchers.delete(channelId);
    stop();
  };

  return {
    onChannelChange(
      previousChannelId: string | null,
      nextChannelId: string | null,
      spaceIdForChannel?: (channelId: string) => string | null | undefined,
      openingContextForChannel?: (channelId: string) => OpeningChannelContext | undefined,
    ) {
      if (nextChannelId) stopOne(nextChannelId);
      if (!previousChannelId || previousChannelId === nextChannelId) return;
      stopOne(previousChannelId);
      const stop = watchDepartedFlowEdits(
        input.book,
        input.client,
        input.userId,
        previousChannelId,
        input.token,
        {
          spaceId: spaceIdForChannel?.(previousChannelId),
          onSynced: input.onSynced,
          openingContext: openingContextForChannel?.(previousChannelId),
        },
      );
      if (!stop) return;
      watchers.set(previousChannelId, stop);
      while (watchers.size > maxFlows) {
        const oldest = watchers.keys().next().value;
        if (oldest === undefined) break;
        stopOne(oldest);
      }
    },
    has: (channelId: string) => watchers.has(channelId),
    size: () => watchers.size,
    dispose() {
      for (const stop of watchers.values()) stop();
      watchers.clear();
    },
  };
}
