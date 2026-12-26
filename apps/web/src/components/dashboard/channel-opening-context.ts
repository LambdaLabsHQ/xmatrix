import type { QueryClient } from "@tanstack/react-query";
import {
  isLiveOverviewTimeline,
  isSpaceLiveSourceMetadata,
  pageEditRevisionNumbers,
  pageReferenceSpans,
  type ChannelOpenBundlePageSummary,
  type ChannelSnapshot,
  type PageCursorTrailEntry,
  type PageLink,
} from "@xmatrix/protocol";
import type { PageDocument } from "@/lib/pages/page-client";
import { olderPageHead, pageReferenceSummaryQueryKey, pageRevisionBodyQueryKey } from "@/lib/pages/page-document-query";
import { xmatrixQueryKeys } from "@/lib/query/query-keys";
import type { HistoryWindow } from "./channel-history-book";
import { verifiedOpeningPageEdits } from "./channel-open-bundle-cache";
import { pageEditsQueryKey } from "./page-message-edits-hold";
import {
  isLatestRevisionAuthoredInFlow,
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

interface InlineOpeningPageRequirement {
  readonly pageId: string;
  readonly hasSectionBlock: boolean;
  readonly alwaysAutoDiff: boolean;
}

function openingInlineMemoryRequirements(
  client: QueryClient, userId: string, spaceId: string, channelId: string,
  held: Pick<HistoryWindow, "messages">, context?: OpeningChannelContext,
): InlineOpeningPageRequirement[] {
  if (!spaceId || isLiveOverviewOpening(held.messages, context)) return [];
  const byPageId = new Map<string, { hasSectionBlock: boolean; alwaysAutoDiff: boolean }>();
  const add = (pageId: string, hasSectionBlock: boolean, alwaysAutoDiff: boolean) => {
    if (!pageId || pageId === channelId) return;
    const prev = byPageId.get(pageId);
    if (prev) {
      prev.hasSectionBlock ||= hasSectionBlock;
      prev.alwaysAutoDiff ||= alwaysAutoDiff;
      return;
    }
    if (byPageId.size >= MAX_CONVERSATION_LINKED_PAGES) return;
    byPageId.set(pageId, { hasSectionBlock, alwaysAutoDiff });
  };
  const links = client.getQueryData<PageLink[]>(
    xmatrixQueryKeys.domain({ userId }, "conversation-page-links", [spaceId, channelId]),
  );
  if (Array.isArray(links) && links.length > 0) {
    for (const [pageId, link] of selectPreferredConversationPageLinks(links, null, MAX_CONVERSATION_LINKED_PAGES)) {
      if (!linkNeedsInlinePageDocument(link)) continue;
      const hasSectionBlock = typeof link.blockId === "string" && link.blockId.trim().length > 0;
      add(pageId, hasSectionBlock, hasSectionBlock && link.source === "edit");
    }
  }
  const trail = client.getQueryData<{ spaceId: string; entries: readonly PageCursorTrailEntry[] }>(
    xmatrixQueryKeys.domain({ userId }, "conversation-memory-cursor-trail", [channelId]),
  );
  if (trail?.spaceId === spaceId && Array.isArray(trail.entries)) {
    for (const entry of trail.entries) {
      if (entry.verb !== "editing" || !entry.blockId?.trim()) continue;
      add(entry.pageId, true, true);
    }
  }
  return [...byPageId.entries()].map(([pageId, flags]) => ({ pageId, ...flags }));
}

/** Linked & editing cursor-trail Memory page IDs whose full current `PageDocument`
 * `useConversationPages` or inline `MemoryLiveBlockWindow` requires before Frame 0 can settle. */
export function openingInlineLinkedPageIds(
  client: QueryClient, userId: string, spaceId: string, channelId: string,
  held: Pick<HistoryWindow, "messages">, context?: OpeningChannelContext,
): string[] {
  const reqs = openingInlineMemoryRequirements(client, userId, spaceId, channelId, held, context);
  return reqs.length > 0 ? reqs.map((req) => req.pageId) : EMPTY_EDIT_IDS;
}

/** Historical `headRevision - 1` diff baselines required by inline `MemoryLiveBlockWindow`
 * auto-diff (`activity === "updated"` or latest revision authored in this Flow) before Frame 0 settles. */
export function openingInlineDiffBaselines(
  client: QueryClient, userId: string, spaceId: string, channelId: string,
  held: Pick<HistoryWindow, "messages">, context?: OpeningChannelContext,
): Array<{ readonly pageId: string; readonly revision: number }> {
  const reqs = openingInlineMemoryRequirements(client, userId, spaceId, channelId, held, context);
  if (reqs.length === 0) return [];
  const baselines: Array<{ readonly pageId: string; readonly revision: number }> = [];
  for (const req of reqs) {
    if (!req.hasSectionBlock) continue;
    const summary = client.getQueryData<ChannelOpenBundlePageSummary>(
      pageReferenceSummaryQueryKey(userId, spaceId, req.pageId),
    );
    const doc = client.getQueryData<PageDocument>(
      xmatrixQueryKeys.domain({ userId }, "page-document", [spaceId, req.pageId]),
    );
    if (!doc || olderPageHead(summary, doc) || doc.headRevision <= 1) continue;
    if (!req.alwaysAutoDiff && !isLatestRevisionAuthoredInFlow(doc.revisionInfo, channelId)) continue;
    baselines.push({ pageId: req.pageId, revision: doc.headRevision - 1 });
  }
  return baselines;
}

/** Shared by warmup, press classification, the preview and the entry read.
 * Message freshness and fold-aware row coverage are checked separately. */
export function openingContextStatus(
  client: QueryClient, userId: string, spaceId: string, channelId: string, held: HistoryWindow | undefined,
  context?: OpeningChannelContext,
): "ready" | "pending" | "missing" {
  if (!held || !hasOpeningMemory(client, userId, spaceId, channelId, held, context)) return "missing";
  const edits = openingTailEdits(client, userId, channelId, held, context);
  let pending = false;
  if (!edits) {
    const editIds = openingEditIds(held, context);
    const editState = held.contentRevision !== undefined && editIds.length > 0
      ? client.getQueryState(pageEditsQueryKey(userId, channelId, held.contentRevision, editIds))
      : undefined;
    if (editState?.fetchStatus !== "fetching") return "missing";
    pending = true;
  }
  // An in-flight linked page document, inline diff baseline, or edit revision can
  // be joined seamlessly, but cannot supply the Frame-0 preview until it arrives.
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
  for (const { pageId, revision } of openingInlineDiffBaselines(client, userId, spaceId, channelId, held, context)) {
    const bodyState = client.getQueryState<string>(pageRevisionBodyQueryKey(userId, spaceId, pageId, revision));
    if (bodyState?.data !== undefined) continue;
    const revState = client.getQueryState<PageDocument>(
      xmatrixQueryKeys.domain({ userId }, "page-document-revision", [spaceId, pageId, revision]),
    );
    if (revState?.data !== undefined) continue;
    if (bodyState?.fetchStatus === "fetching" || revState?.fetchStatus === "fetching") {
      pending = true;
      continue;
    }
    // A settled error on previousPageQuery releases data-flow-layout-pending in MemoryLiveBlockWindow.
    if (bodyState?.status === "error") continue;
    return "missing";
  }
  if (edits) {
    for (const edit of edits) {
      for (const revision of pageEditRevisionNumbers(edit)) {
        const key = xmatrixQueryKeys.domain({ userId }, "page-document-revision", [spaceId, edit.pageId, revision]);
        const state = client.getQueryState(key);
        if (state?.data !== undefined) continue;
        if (state?.fetchStatus !== "fetching") return "missing";
        pending = true;
      }
    }
  }
  return pending ? "pending" : "ready";
}

export function hasOpeningContext(...args: Parameters<typeof openingContextStatus>): boolean {
  return openingContextStatus(...args) === "ready";
}
