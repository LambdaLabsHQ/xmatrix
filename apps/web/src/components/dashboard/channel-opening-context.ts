import type { QueryClient } from "@tanstack/react-query";
import {
  isLiveOverviewTimeline,
  isSpaceLiveSourceMetadata,
  pageEditRevisionNumbers,
  pageReferenceSpans,
  type ChannelOpenBundlePageSummary,
  type ChannelSnapshot,
  type PageLink,
} from "@xmatrix/protocol";
import type { PageDocument } from "@/lib/pages/page-client";
import { olderPageHead, pageReferenceSummaryQueryKey } from "@/lib/pages/page-document-query";
import { xmatrixQueryKeys } from "@/lib/query/query-keys";
import type { HistoryWindow } from "./channel-history-book";
import { verifiedOpeningPageEdits } from "./channel-open-bundle-cache";
import {
  linkNeedsInlinePageDocument,
  MAX_CONVERSATION_LINKED_PAGES,
  selectPreferredConversationPageLinks,
} from "./memory-activity-model";
import { expandPageEditsScope } from "./timeline-view-model";
import { INITIAL_HISTORY_LIMIT } from "./workspace-shell-constants";

export interface OpeningChannelContext {
  readonly channel?: Pick<ChannelSnapshot, "id" | "metadata"> | null;
  readonly spaceMetadata?: Record<string, unknown> | null;
}

const EMPTY_EDIT_IDS: string[] = [];

function isLiveOverviewOpening(
  messages: HistoryWindow["messages"],
  context?: OpeningChannelContext,
): boolean {
  return isLiveOverviewTimeline(context?.channel, context?.spaceMetadata, messages);
}

// Cache parsing only. A summary or revision can be evicted while the
// history array stays unchanged, so always check the live query cache.
const openingReferences = new WeakMap<HistoryWindow["messages"], Set<string>>();
function openingPageIds(messages: HistoryWindow["messages"]) {
  const cached = openingReferences.get(messages);
  if (cached) return cached;
  const ids = new Set<string>();
  for (const message of messages.slice(-INITIAL_HISTORY_LIMIT)) {
    if (message.recalledAt || isSpaceLiveSourceMetadata(message.metadata) || !message.body || !/page:/iu.test(message.body)) continue;
    for (const { pageId } of pageReferenceSpans(message.body)) ids.add(pageId);
  }
  openingReferences.set(messages, ids);
  return ids;
}

/** The batch's empty Memory flag covers links and trail only. Even an
 * unedited citation needs a label from a summary or a current document. */
export function hasOpeningMemory(
  client: QueryClient, userId: string, spaceId: string, channelId: string, held: HistoryWindow,
  context?: OpeningChannelContext,
): boolean {
  if (!spaceId) return false;
  const identity = { userId };
  if (!isLiveOverviewOpening(held.messages, context)) {
    const trail = client.getQueryData<{ spaceId: string; entries: unknown }>(
      xmatrixQueryKeys.domain(identity, "conversation-memory-cursor-trail", [channelId]),
    );
    if (trail?.spaceId !== spaceId || !Array.isArray(trail.entries)
      || !Array.isArray(client.getQueryData(xmatrixQueryKeys.domain(identity, "conversation-page-links", [spaceId, channelId])))) return false;
  }
  for (const pageId of openingPageIds(held.messages)) {
    if (!client.getQueryData(pageReferenceSummaryQueryKey(userId, spaceId, pageId))
      && !client.getQueryData(xmatrixQueryKeys.domain(identity, "page-document", [spaceId, pageId]))) return false;
  }
  return true;
}

const openingEditIdsCache = new WeakMap<HistoryWindow["messages"], string[]>();
export function openingEditIds(
  held: Pick<HistoryWindow, "messages">,
  context?: OpeningChannelContext,
) {
  if (isLiveOverviewOpening(held.messages, context)) return EMPTY_EDIT_IDS;
  const cached = openingEditIdsCache.get(held.messages);
  if (cached) return cached;
  const ids = expandPageEditsScope(held.messages.map(({ messageId, from }) =>
    ({ messageId, senderKind: from.kind })), undefined, undefined);
  openingEditIdsCache.set(held.messages, ids);
  return ids;
}

// The index can cover more messages than the first frame needs. Use the
// same subset to warm immutable diff endpoints and to decide a hit.
export function openingTailEdits(
  client: QueryClient, userId: string, channelId: string, held: Pick<HistoryWindow, "messages" | "contentRevision">,
  context?: OpeningChannelContext,
) {
  const edits = verifiedOpeningPageEdits(client, userId, channelId, held.contentRevision, openingEditIds(held, context));
  if (!edits?.length || held.messages.length <= INITIAL_HISTORY_LIMIT) return edits;
  const tail = new Set(held.messages.slice(-INITIAL_HISTORY_LIMIT).map(message => message.messageId));
  return edits.filter(edit => tail.has(edit.messageId));
}

/** Linked Memory page IDs whose full current `PageDocument` `useConversationPages`
 * requires before Frame 0 layout can settle (edit, manual, or open quote links). */
export function openingInlineLinkedPageIds(
  client: QueryClient, userId: string, spaceId: string, channelId: string,
  held: Pick<HistoryWindow, "messages">, context?: OpeningChannelContext,
): string[] {
  if (!spaceId || isLiveOverviewOpening(held.messages, context)) return EMPTY_EDIT_IDS;
  const links = client.getQueryData<PageLink[]>(
    xmatrixQueryKeys.domain({ userId }, "conversation-page-links", [spaceId, channelId]),
  );
  if (!Array.isArray(links) || links.length === 0) return EMPTY_EDIT_IDS;
  return selectPreferredConversationPageLinks(links, null, MAX_CONVERSATION_LINKED_PAGES)
    .filter(([, link]) => linkNeedsInlinePageDocument(link))
    .map(([pageId]) => pageId);
}

/** Shared by warmup, press classification, the preview and the entry read.
 * Message freshness and fold-aware row coverage are checked separately. */
export function openingContextStatus(
  client: QueryClient, userId: string, spaceId: string, channelId: string, held: HistoryWindow | undefined,
  context?: OpeningChannelContext,
): "ready" | "pending" | "missing" {
  if (!held || !hasOpeningMemory(client, userId, spaceId, channelId, held, context)) return "missing";
  const edits = openingTailEdits(client, userId, channelId, held, context);
  if (!edits) return "missing";
  // An in-flight linked page document or revision can be joined seamlessly,
  // but cannot supply the Frame-0 preview until the current document arrives.
  let pending = false;
  for (const pageId of openingInlineLinkedPageIds(client, userId, spaceId, channelId, held, context)) {
    const summary = client.getQueryData<ChannelOpenBundlePageSummary>(
      pageReferenceSummaryQueryKey(userId, spaceId, pageId),
    );
    const key = xmatrixQueryKeys.domain({ userId }, "page-document", [spaceId, pageId]);
    const state = client.getQueryState<PageDocument>(key);
    if (state?.data !== undefined && !olderPageHead(summary, state.data)) continue;
    if (state?.fetchStatus === "fetching") {
      pending = true;
      continue;
    }
    // A settled error (e.g. deleted/restricted page) does not hold Frame 0 in useConversationPages.
    if (state?.status === "error") continue;
    return "missing";
  }
  for (const edit of edits) {
    for (const revision of pageEditRevisionNumbers(edit)) {
      const key = xmatrixQueryKeys.domain({ userId }, "page-document-revision", [spaceId, edit.pageId, revision]);
      const state = client.getQueryState(key);
      if (state?.data !== undefined) continue;
      if (state?.fetchStatus !== "fetching") return "missing";
      pending = true;
    }
  }
  return pending ? "pending" : "ready";
}

export function hasOpeningContext(...args: Parameters<typeof openingContextStatus>): boolean {
  return openingContextStatus(...args) === "ready";
}
