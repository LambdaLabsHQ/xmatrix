import type { QueryClient } from "@tanstack/react-query";
import { xmatrixQueryKeys } from "@/lib/query/query-keys";
import { pageApi } from "@/lib/pages/page-client";
import { flowLayoutRetention } from "@/lib/query/flow-layout-retention";
import { parseChannelContentRevision } from "@/lib/relay-v2/channel-content-revision";
import type { HistoryBook } from "./channel-history-book";
import { isMobileThermalShell, isUnderThermalPressure } from "./mobile-dock-policy";
import { PAGE_EDITS_STALE_MS, pageEditsQueryKey, readMessagePageEdits, type VersionedPageEditsResult } from "./page-message-edits-hold";
import { expandPageEditsScope } from "./timeline-view-model";

function openingScope(book: HistoryBook, userId: string, channelId: string) {
  const held = book.get(channelId);
  if (held?.contentRevision === undefined) return;
  const ids = expandPageEditsScope(held.messages.map(({ messageId, from }) =>
    ({ messageId, senderKind: from.kind })), undefined, undefined);
  if (!ids.length) return;
  const revision = held.contentRevision;
  return { revision, ids, queryKey: pageEditsQueryKey(userId, channelId, revision, ids) };
}

// Only the last Flow the reader left, and only if its exact opening scope
// was actually read. A push is a reason to ask, never proof that the old
// edits still apply. Nothing runs on a timer when the Flow is quiet.
export function watchDepartedFlowEdits(
  book: HistoryBook, client: QueryClient, userId: string, channelId: string, token: () => string | undefined,
) {
  if (isMobileThermalShell()) return;
  const prior = openingScope(book, userId, channelId);
  if (!prior) return;
  const read = client.getQueryState<VersionedPageEditsResult>(prior.queryKey);
  if (read?.status !== "success" || read.isInvalidated || read.data?.contentRevision !== prior.revision
    || !Array.isArray(read.data.edits)) return;

  const trailKey = xmatrixQueryKeys.domain({ userId }, "conversation-memory-cursor-trail", [channelId]);
  const hadTrail = client.getQueryData(trailKey) !== undefined;
  const until = Date.now() + flowLayoutRetention.gcTime;
  let nextRead = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const refresh = () => {
    const access = token();
    if (!access || Date.now() >= until || navigator.onLine === false || isUnderThermalPressure()) return;
    const scope = openingScope(book, userId, channelId);
    if (!scope) return;
    // Agent pushes invalidate the cursor trail as well. Only replace a
    // previously displayed trail, never a complete or in-flight one.
    const missingTrail = hadTrail && !client.getQueryState(trailKey);
    const missingEdits = !client.getQueryState(scope.queryKey);
    if (!missingTrail && !missingEdits) return;
    nextRead = Date.now() + PAGE_EDITS_STALE_MS;
    if (missingTrail) void client.prefetchQuery({
      ...flowLayoutRetention,
      queryKey: trailKey,
      retry: false,
      queryFn: ({ signal }) => pageApi.conversationCursorTrail(channelId, access, signal),
    });
    if (missingEdits) void client.prefetchQuery({
      ...flowLayoutRetention,
      queryKey: scope.queryKey,
      retry: false,
      queryFn: async ({ signal }) => {
        const response = await readMessagePageEdits(channelId, scope.ids, access, signal);
        const contentRevision = parseChannelContentRevision(response.contentAuthority);
        if (contentRevision !== scope.revision || !Array.isArray(response.edits)) {
          throw new Error("Unconfirmed edit window");
        }
        return { contentRevision, edits: response.edits };
      },
    });
  };
  const unsubscribe = book.subscribe((changed) => {
    if (changed !== channelId) return;
    clearTimeout(timer);
    if (!book.has(channelId) || Date.now() >= until) return;
    // Coalesce bursts and bound a busy Flow to one refresh per minute.
    timer = setTimeout(refresh, Math.max(3_000, nextRead - Date.now()));
  });
  return () => { clearTimeout(timer); unsubscribe(); };
}
