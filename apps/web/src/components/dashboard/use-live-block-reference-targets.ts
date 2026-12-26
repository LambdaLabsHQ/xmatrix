"use client";

import { useEffect, useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { pageBlocks, type ChannelOpenBundlePageSummary, type PageDocument } from "@xmatrix/protocol";
import { xmatrixQueryKeys } from "@/lib/query/query-keys";
import type { PageReferenceTargets } from "@/components/pages/page-reference-chips";
import { useAuth } from "@/lib/auth-context";
import { useMessageReferenceCatalog } from "./message-reference-catalog";
import { pageReferenceSummaryQueryKey } from "@/lib/pages/page-document-query";
import { usePageReferenceScope } from "./page-reference-chip";
import { pageReferenceSnapshot } from "./page-reference-snapshot";
import { channelLabel } from "./reference-complete";

/**
 * Resolves `PageReferenceTargets` for `LiveBlockEditor` using BOTH the live
 * Space page catalog and lightweight `page-reference-summary` entries hydrated
 * from `/channels/open` region bundles (zero full-page fetches on Frame 0).
 */
export function useLiveBlockReferenceTargets(
  mode: "edit" | "insert",
  active: boolean,
  onOpenInternalAppLink?: (href: string) => boolean,
): PageReferenceTargets | undefined {
  const referenceCatalog = useMessageReferenceCatalog(active);
  const pageReferenceScope = usePageReferenceScope();
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const [summaryVersion, setSummaryVersion] = useState(0);

  const userId = user?.id ?? "";
  const spaceId = pageReferenceScope?.spaceId ?? "";

  useEffect(() => {
    if (!active || !userId || !spaceId) return;
    const cache = queryClient.getQueryCache();
    return cache.subscribe((event) => {
      if (event.type !== "updated" && event.type !== "added") return;
      const key = event.query.queryKey;
      if (key[2] === userId && key[4] === spaceId && (key[3] === "page-reference-summary" || key[3] === "page-document")) {
        setSummaryVersion((v) => v + 1);
      }
    });
  }, [active, queryClient, spaceId, userId]);

  return useMemo<PageReferenceTargets | undefined>(() => {
    if (!active || (!referenceCatalog && !pageReferenceScope && !onOpenInternalAppLink)) return undefined;
    const pagesById = new Map((referenceCatalog?.pages ?? []).map((p) => [p.pageId, p]));
    const channelsById = new Map((referenceCatalog?.channels ?? []).map((c) => [c.id, channelLabel(c)]));
    const channelResolutionState = referenceCatalog?.channelResolutionState;
    const readSummary = (pageId: string): ChannelOpenBundlePageSummary | undefined =>
      summaryVersion >= 0 && userId && spaceId
        ? queryClient.getQueryData<ChannelOpenBundlePageSummary>(
            pageReferenceSummaryQueryKey(userId, spaceId, pageId),
          )
        : undefined;
    // Reuse the titles and revisions the reader saw even when the catalog
    // hasn't caught up with a fallback read.
    const readPage = (pageId: string) => userId && spaceId
      ? queryClient.getQueryData<PageDocument>(xmatrixQueryKeys.domain({ userId }, "page-document", [spaceId, pageId]))
      : undefined;
    const snapshot = (id: string) => pageReferenceSnapshot(readPage(id), readSummary(id));
    const target = (pageId: string) => {
      const { document, summary } = snapshot(pageId);
      return document ?? summary ?? pagesById.get(pageId);
    };
    return {
      pageTitle: (pageId) => target(pageId)?.title ?? null,
      pageSectionTitle: (pageId, blockId) => {
        const { document: doc, summary } = snapshot(pageId);
        return (doc && pageBlocks(doc.body).find((block) => block.id === blockId)?.title.trim())
          || summary?.sections?.[blockId] || "Section";
      },
      pageRevision: mode === "edit"
        ? (pageId) => {
            const rev = target(pageId)?.headRevision;
            return typeof rev === "number" ? rev : null;
          }
        : undefined,
      channelName: (channelId) => channelsById.get(channelId) ?? null,
      openPage: (pageId, blockId) => pageReferenceScope?.onOpenPage(pageId, blockId),
      openChannel: (channelId) => referenceCatalog?.onOpenChannel(channelId),
      ...(onOpenInternalAppLink
        ? { openConnector: (_provider: string, href: string) => { onOpenInternalAppLink(href); } }
        : {}),
      resolveChannel: referenceCatalog?.requestChannel,
      isChannelResolving: channelResolutionState
        ? (channelId) => channelResolutionState(channelId) === "resolving"
        : undefined,
      promoteInlineCodeReferences: true,
    };
  }, [active, mode, onOpenInternalAppLink, pageReferenceScope, queryClient, referenceCatalog, spaceId, summaryVersion, userId]);
}
