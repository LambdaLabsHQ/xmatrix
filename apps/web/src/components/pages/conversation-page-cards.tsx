"use client";

import { currentPageDocumentQuery, olderPageHead, pageReferenceSummaryQueryKey } from "@/lib/pages/page-document-query";
import { useMemo } from "react";
import { useMutation, useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import { isLiveOverviewTimeline, pageBlocks, type ChannelSnapshot, type PageLink } from "@xmatrix/protocol";
import { flowLayoutRetention } from "@/lib/query/flow-layout-retention";
import { shouldRetryXMatrixQuery, xmatrixRetryDelayMs } from "@/lib/query/api-client";
import { useAuth } from "@/lib/auth-context";
import { xmatrixQueryKeys } from "@/lib/query/query-keys";
import { pageApi, type PageDocument } from "@/lib/pages/page-client";
import { refetchUnlessHumanPush } from "@/components/dashboard/workspace-resource-push";
import type { FlowLinkedMemoryCandidate } from "@/components/dashboard/flow-linked-memory-model";
import { selectPreferredConversationPageLinks } from "@/components/dashboard/memory-activity-model";

const MAX_LINKED_PAGES = 12;

export type ConversationPage = {
  pageId: string;
  page: PageDocument;
  section: ReturnType<typeof pageBlocks>[number] | undefined;
  blockId: string;
  source: PageLink["source"];
  createdAt: string;
  lastSeenAt: string;
  /** A discussion's passage, when the link is an open discussion. */
  quote: string | null;
};

const EMPTY_CONVERSATION_PAGES: readonly ConversationPage[] = [];
const EMPTY_PENDING_CONVERSATION_PAGES: readonly FlowLinkedMemoryCandidate[] = [];
const EMPTY_LINKED_PAGE_IDS: readonly string[] = [];

function linkNeedsInlinePageDocument(link: { readonly quote: string | null; readonly source: PageLink["source"] }): boolean {
  // `page_link_upsert_v4` ranks `manual` above `edit`, so a manually linked page later
  // edited in this Flow retains `source: "manual"` and relies on `revisionInfo` to render.
  return Boolean(link.quote) || link.source === "edit" || link.source === "manual";
}

/**
 * The Memory pages a conversation touches, one per page: a discussion's passage
 * first, else the section most recently touched. Used to render linked Memory
 * slices/references inline inside the Flow body and highlight peers in the
 * unified sidebar.
 */
export function useConversationPages({
  spaceId, conversationId, token, excludePageId = null, suppressEmbeds = false, channel, spaceMetadata, timeline,
}: {
  spaceId: string; conversationId: string; token: string | null;
  excludePageId?: string | null;
  /** True when inline Memory embeds are disabled (e.g. Live Overview), avoiding blocking `page-links` / full-doc reads. */
  suppressEmbeds?: boolean;
  channel?: Pick<ChannelSnapshot, "id" | "metadata"> | null;
  spaceMetadata?: Record<string, unknown> | null;
  timeline?: ReadonlyArray<{ readonly metadata?: Record<string, unknown> | null }>;
}) {
  const effectiveSuppressEmbeds = suppressEmbeds || Boolean(channel && isLiveOverviewTimeline(channel, spaceMetadata, timeline ?? []));
  const client = useQueryClient();
  const { user } = useAuth();
  const identity = { userId: user?.id ?? "anonymous" };
  const links = useQuery({
    queryKey: xmatrixQueryKeys.domain(identity, "conversation-page-links", [spaceId, conversationId]),
    enabled: Boolean(!effectiveSuppressEmbeds && token && user?.id && spaceId && conversationId),
    staleTime: 30_000,
    ...flowLayoutRetention,
    refetchInterval: () => refetchUnlessHumanPush(30_000),
    retry: shouldRetryXMatrixQuery,
    retryDelay: xmatrixRetryDelayMs,
    queryFn: ({ signal }) => pageApi.links(spaceId, token!, { conversationId }, signal).then((result) => result.links),
  });
  const targets = useMemo(
    () => (effectiveSuppressEmbeds ? [] : selectPreferredConversationPageLinks(links.data ?? [], excludePageId, MAX_LINKED_PAGES)),
    [effectiveSuppressEmbeds, excludePageId, links.data],
  );
  const linkedPageIds = useMemo(
    () => (targets.length > 0 ? targets.map(([pageId]) => pageId) : EMPTY_LINKED_PAGE_IDS),
    [targets],
  );
  const summaries = useMemo(() => targets.map(([pageId]) =>
    client.getQueryData(pageReferenceSummaryQueryKey(user?.id, spaceId, pageId))),
  [client, spaceId, targets, user?.id]);
  const pages = useQueries({
    queries: targets.map(([pageId, link], index) => {
      const query = currentPageDocumentQuery(identity, spaceId, pageId, token!);
      const fetchDoc = Boolean(!effectiveSuppressEmbeds && token && linkNeedsInlinePageDocument(link));
      return {
        ...query,
        ...flowLayoutRetention,
        enabled: fetchDoc,
        staleTime: fetchDoc && olderPageHead(summaries[index], client.getQueryData(query.queryKey)) ? 0 : 30_000,
        refetchInterval: fetchDoc ? () => refetchUnlessHumanPush(30_000) : false,
        retry: false,
      };
    }),
  });
  if (effectiveSuppressEmbeds) {
    return { ready: EMPTY_CONVERSATION_PAGES, pending: EMPTY_PENDING_CONVERSATION_PAGES, linkedPageIds: EMPTY_LINKED_PAGE_IDS };
  }
  const ready: ConversationPage[] = [];
  const pending: FlowLinkedMemoryCandidate[] = [];
  targets.forEach(([pageId, link], index) => {
    const result = pages[index];
    const page = result?.data;
    const needsDoc = linkNeedsInlinePageDocument(link);
    if (!page || (needsDoc && olderPageHead(summaries[index], page))) {
      if (needsDoc && result?.isFetching) pending.push({ pageId, ...link });
      return;
    }
    const section = pageBlocks(page.body).find((block) => block.id === link.blockId);
    ready.push({ pageId, page, section, ...link });
  });
  // Unknown ownership must not look like an authoritative empty link list.
  return { ready, pending: links.isLoading ? null : pending, linkedPageIds };
}

/** Unlinks a Memory page from a Flow and refreshes the Flow's inline linked Memory query. */
export function useUnlinkConversationPage({
  spaceId,
  conversationId,
  token,
}: {
  spaceId: string;
  conversationId: string;
  token: string;
}) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (pageId: string) =>
      pageApi.unlinkPage(spaceId, token, { conversationId, pageId }),
    onSuccess: () =>
      queryClient.invalidateQueries({
        queryKey: xmatrixQueryKeys.domain(
          { userId: user?.id ?? "anonymous" },
          "conversation-page-links",
          [spaceId, conversationId],
        ),
      }),
  });
}
