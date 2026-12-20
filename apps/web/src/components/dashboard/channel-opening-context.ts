import type { QueryClient } from "@tanstack/react-query";
import { xmatrixQueryKeys } from "@/lib/query/query-keys";
import type { HistoryWindow } from "./channel-history-book";
import { hasVerifiedOpeningPageEdits } from "./channel-open-bundle-cache";
import { expandPageEditsScope } from "./timeline-view-model";

/** Links and the cursor trail can be invalidated or evicted independently. */
export function hasOpeningMemory(
  client: QueryClient, userId: string, spaceId: string, channelId: string,
): boolean {
  if (!spaceId) return false;
  const identity = { userId };
  const trail = client.getQueryData<{ spaceId: string; entries: unknown }>(
    xmatrixQueryKeys.domain(identity, "conversation-memory-cursor-trail", [channelId]),
  );
  return trail?.spaceId === spaceId && Array.isArray(trail.entries)
    && Array.isArray(client.getQueryData(xmatrixQueryKeys.domain(identity, "conversation-page-links", [spaceId, channelId])));
}

export function openingEditIds(held: HistoryWindow) {
  return expandPageEditsScope(held.messages.map(({ messageId, from }) =>
    ({ messageId, senderKind: from.kind })), undefined, undefined);
}

/** Shared by warmup, press classification, the preview and the entry read.
 * Message freshness and fold-aware row coverage are checked separately. */
export function hasOpeningContext(
  client: QueryClient, userId: string, spaceId: string, channelId: string, held: HistoryWindow | undefined,
): boolean {
  return Boolean(held && hasOpeningMemory(client, userId, spaceId, channelId)
    && hasVerifiedOpeningPageEdits(client, userId, channelId, held.contentRevision, openingEditIds(held)));
}
