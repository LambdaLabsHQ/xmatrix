import type { QueryClient } from "@tanstack/react-query";
import { pageEditRevisionNumbers, pageReferenceSpans } from "@xmatrix/protocol";
import { pageReferenceSummaryQueryKey } from "@/lib/pages/page-document-query";
import { xmatrixQueryKeys } from "@/lib/query/query-keys";
import type { HistoryWindow } from "./channel-history-book";
import { verifiedOpeningPageEdits } from "./channel-open-bundle-cache";
import { expandPageEditsScope } from "./timeline-view-model";
import { INITIAL_HISTORY_LIMIT } from "./workspace-shell-constants";

// Cache parsing only. A summary or revision can be evicted while the
// history array stays unchanged, so always check the live query cache.
const openingReferences = new WeakMap<HistoryWindow["messages"], Set<string>>();
function openingPageIds(messages: HistoryWindow["messages"]) {
  const cached = openingReferences.get(messages);
  if (cached) return cached;
  const ids = new Set<string>();
  for (const message of messages.slice(-INITIAL_HISTORY_LIMIT)) {
    if (message.recalledAt || !message.body || !/page:/iu.test(message.body)) continue;
    for (const { pageId } of pageReferenceSpans(message.body)) ids.add(pageId);
  }
  openingReferences.set(messages, ids);
  return ids;
}

/** The batch's empty Memory flag covers links and trail only. Even an
 * unedited citation needs a label from a summary or a current document. */
export function hasOpeningMemory(
  client: QueryClient, userId: string, spaceId: string, channelId: string, held: HistoryWindow,
): boolean {
  if (!spaceId) return false;
  const identity = { userId };
  const trail = client.getQueryData<{ spaceId: string; entries: unknown }>(
    xmatrixQueryKeys.domain(identity, "conversation-memory-cursor-trail", [channelId]),
  );
  if (trail?.spaceId !== spaceId || !Array.isArray(trail.entries)
    || !Array.isArray(client.getQueryData(xmatrixQueryKeys.domain(identity, "conversation-page-links", [spaceId, channelId])))) return false;
  for (const pageId of openingPageIds(held.messages)) {
    if (!client.getQueryData(pageReferenceSummaryQueryKey(userId, spaceId, pageId))
      && !client.getQueryData(xmatrixQueryKeys.domain(identity, "page-document", [spaceId, pageId]))) return false;
  }
  return true;
}

const openingEditIdsCache = new WeakMap<HistoryWindow["messages"], string[]>();
export function openingEditIds(held: HistoryWindow) {
  const cached = openingEditIdsCache.get(held.messages);
  if (cached) return cached;
  const ids = expandPageEditsScope(held.messages.map(({ messageId, from }) =>
    ({ messageId, senderKind: from.kind })), undefined, undefined);
  openingEditIdsCache.set(held.messages, ids);
  return ids;
}

/** Shared by warmup, press classification, the preview and the entry read.
 * Message freshness and fold-aware row coverage are checked separately. */
export function hasOpeningContext(
  client: QueryClient, userId: string, spaceId: string, channelId: string, held: HistoryWindow | undefined,
): boolean {
  if (!held || !hasOpeningMemory(client, userId, spaceId, channelId, held)) return false;
  const edits = verifiedOpeningPageEdits(client, userId, channelId, held.contentRevision, openingEditIds(held));
  if (!edits) return false;
  // The edit index and immutable diff endpoints have independent lifetimes.
  // Only check the opening tail, never demand an entire scrollback of diffs.
  if (!edits.length) return true;
  const tail = new Set(held.messages.slice(-INITIAL_HISTORY_LIMIT).map(message => message.messageId));
  return edits.every(edit => !tail.has(edit.messageId) || pageEditRevisionNumbers(edit).every(revision =>
    client.getQueryData(xmatrixQueryKeys.domain({ userId }, "page-document-revision", [spaceId, edit.pageId, revision])) !== undefined));
}
