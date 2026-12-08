"use client";

import { useMemo } from "react";
import { useMutation, useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import { pageBlocks, type PageLink } from "@xmatrix/protocol";
import { useAuth } from "@/lib/auth-context";
import { xmatrixQueryKeys } from "@/lib/query/query-keys";
import { pageApi, type PageDocument } from "@/lib/pages/page-client";
import { refetchUnlessHumanPush } from "@/components/dashboard/workspace-resource-push";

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

/**
 * The Memory pages a conversation touches, one per page: a discussion's passage
 * first, else the section most recently touched. Used to render linked Memory
 * slices/references inline inside the Flow body and highlight peers in the
 * unified sidebar.
 */
export function useConversationPages({ spaceId, conversationId, token, excludePageId = null }: {
  spaceId: string; conversationId: string; token: string | null;
  excludePageId?: string | null;
}): ConversationPage[] {
  const { user } = useAuth();
  const identity = { userId: user?.id ?? "anonymous" };
  const links = useQuery({
    queryKey: xmatrixQueryKeys.domain(identity, "conversation-page-links", [spaceId, conversationId]),
    enabled: Boolean(token && user?.id && spaceId && conversationId),
    staleTime: 30_000,
    refetchInterval: () => refetchUnlessHumanPush(30_000),
    retry: false,
    queryFn: ({ signal }) => pageApi.links(spaceId, token!, { conversationId }, signal).then((result) => result.links),
  });
  const targets = useMemo(() => {
    const seen = new Map<string, {
      blockId: string;
      quote: string | null;
      source: PageLink["source"];
      createdAt: string;
      lastSeenAt: string;
    }>();
    for (const link of links.data ?? []) {
      if (link.pageId === excludePageId) continue;
      const quote = link.anchor && !link.resolvedAt ? link.anchor.quote : null;
      const existing = seen.get(link.pageId);
      if (!existing || (quote && !existing.quote) || (!existing.blockId && link.blockId)) {
        seen.set(link.pageId, {
          blockId: link.blockId,
          quote,
          source: link.source,
          createdAt: link.createdAt,
          lastSeenAt: link.lastSeenAt,
        });
      }
    }
    return [...seen.entries()].slice(0, MAX_LINKED_PAGES);
  }, [excludePageId, links.data]);
  const pages = useQueries({
    queries: targets.map(([pageId]) => ({
      queryKey: xmatrixQueryKeys.domain(identity, "page-document", [spaceId, pageId]),
      enabled: Boolean(token),
      staleTime: 30_000,
      refetchInterval: () => refetchUnlessHumanPush(30_000),
      retry: false,
      queryFn: ({ signal }: { signal: AbortSignal }) =>
        pageApi.read(spaceId, pageId, token!, undefined, signal).then((result) => result.page),
    })),
  });
  return targets.flatMap(([pageId, { blockId, quote, source, createdAt, lastSeenAt }], index) => {
    const page = pages[index]?.data;
    if (!page) return [];
    const section = pageBlocks(page.body).find((block) => block.id === blockId);
    return [{ pageId, page, section, blockId, source, createdAt, lastSeenAt, quote }];
  });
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
