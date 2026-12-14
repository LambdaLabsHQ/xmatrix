import { useMemo } from "react";
import { useQueryClient } from "@tanstack/react-query";
import type { ChannelOpenBundlePageSummary } from "@xmatrix/protocol";
import { pageReferenceSummaryQueryKey } from "@/lib/pages/page-document-query";

/** The opening bundle supplies a lower bound for this mount. Another
 * Channel's speculative summary cannot withdraw a visible Memory body.
 * The shared document query still supplies live, complete revisions. */
export function usePageReferenceSummary(userId: string | undefined, spaceId: string, pageId: string) {
  const queryClient = useQueryClient();
  return useMemo(() => userId && spaceId
    ? queryClient.getQueryData<ChannelOpenBundlePageSummary>(pageReferenceSummaryQueryKey(userId, spaceId, pageId))
    : undefined, [queryClient, userId, spaceId, pageId]);
}
