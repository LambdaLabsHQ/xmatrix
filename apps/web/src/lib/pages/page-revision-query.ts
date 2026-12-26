import { isCancelledError, QueryObserver, type QueryClient, type QueryFunctionContext } from "@tanstack/react-query";
import { untilCallerAborts } from "@/lib/query/caller-abort";
import { flowLayoutRetention } from "@/lib/query/flow-layout-retention";
import { xmatrixQueryKeys } from "@/lib/query/query-keys";
import { pageApi, type PageDocument } from "./page-client";
import { pageRevisionBodyQueryKey } from "./page-document-query";
import { readCachedPageRevisionBody, writeCachedPageRevisionBody } from "./page-presentation-cache";

/** Diffs and edit cards share the complete document on a network read.
 * A cached markdown string alone cannot supply metadata for an edit card. */
export function pageRevisionQuery(
  userId: string | null, spaceId: string, pageId: string, token: string, revision: number,
) {
  return {
    ...flowLayoutRetention,
    queryKey: xmatrixQueryKeys.domain({ userId: userId ?? "anonymous" }, "page-document-revision", [spaceId, pageId, revision]),
    staleTime: Infinity,
    retry: false,
    queryFn: async ({ signal }: Pick<QueryFunctionContext, "signal">) => {
      const { page } = await pageApi.read(spaceId, pageId, token, revision, signal);
      signal.throwIfAborted();
      return page;
    },
  };
}

/** A nested fetchQuery alone does not count as a reader when the last
 * mounted card unmounts. Subscribe for the body read without starting a
 * second fetch or changing how the shared document handles cancellation. */
export async function readPageRevisionBody(
  client: QueryClient, snapshot: ReturnType<typeof pageRevisionQuery>, signal: AbortSignal,
): Promise<string> {
  signal.throwIfAborted();
  const release = new QueryObserver(client, { ...snapshot, enabled: false }).subscribe(() => {});
  // Other prefetch callers can still be waiting after this reader leaves.
  const shared = client.fetchQuery(snapshot).finally(release);
  try {
    const page = await untilCallerAborts(shared, signal);
    return page.body;
  } catch (error) {
    // A cancellation belongs to the document. Forwarding Query's internal
    // revert to the independent body query leaves it fetching indefinitely.
    if (isCancelledError(error)) throw new DOMException("Revision read cancelled", "AbortError");
    throw error;
  }
}

export function pageRecentDiffBaselinePrefetchOptions(
  userId: string | null, spaceId: string, pageId: string, token: string, revision: number,
) {
  return {
    ...flowLayoutRetention,
    queryKey: pageRevisionBodyQueryKey(userId, spaceId, pageId, revision),
    staleTime: Infinity,
    retry: false,
    queryFn: async ({ client, signal }: Pick<QueryFunctionContext, "client" | "signal">) => {
      const snapshot = pageRevisionQuery(userId, spaceId, pageId, token, revision);
      const held = client.getQueryData<PageDocument>(snapshot.queryKey);
      if (held) return held.body;
      const cached = await readCachedPageRevisionBody(userId, spaceId, pageId, revision);
      signal.throwIfAborted();
      if (cached !== null) return cached;
      // A card may have started its read during the IndexedDB lookup, or it
      // may mount while this read is pending. QueryClient owns both orders.
      const body = await readPageRevisionBody(client, snapshot, signal);
      signal.throwIfAborted();
      void writeCachedPageRevisionBody(userId, spaceId, pageId, revision, body);
      return body;
    },
  };
}
