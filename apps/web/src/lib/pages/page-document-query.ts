import { replaceEqualDeep, type QueryFunctionContext } from "@tanstack/react-query";
import { pageApi, type PageDocument } from "./page-client";
import { xmatrixQueryKeys, type QueryIdentity } from "@/lib/query/query-keys";

/** Current Page data is shared by every Flow in a Space. A late read can fill
 * history, but cannot move the shared head back. Equal revisions may still
 * carry metadata changes, e.g. a title or a newly available result. */
function headOf(value: unknown): number | undefined {
  return typeof value === "object" && value !== null && "headRevision" in value
    && typeof value.headRevision === "number" ? value.headRevision : undefined;
}

export function olderPageHead(held: unknown, next: unknown): boolean {
  const current = headOf(held);
  const incoming = headOf(next);
  return current !== undefined && incoming !== undefined && current > incoming;
}

function sharePageDocument(held: unknown, next: unknown): unknown {
  return olderPageHead(held, next) ? held : replaceEqualDeep(held, next);
}

export function pageReferenceSummaryQueryKey(
  userId: string | null | undefined,
  spaceId: string,
  pageId: string,
) {
  return xmatrixQueryKeys.domain({ userId: userId ?? "anonymous" }, "page-reference-summary", [spaceId, pageId]);
}

/** Shared query key for immutable page revision markdown bodies (shared across
 * `PageHistory`, `PageRecentChanges`, `MemoryLiveBlockWindow`, and opening warmup). */
export function pageRevisionBodyQueryKey(
  userId: string | null | undefined,
  spaceId: string,
  pageId: string,
  revision: number,
) {
  return xmatrixQueryKeys.domain({ userId: userId ?? "anonymous" }, "page-document-revision-body", [
    spaceId,
    pageId,
    revision,
  ]);
}

/** Apply the same revision rule when a pending HTTP or IndexedDB read finishes
 * after a push, a local save or another Channel's opening bundle. */
export function currentPageDocumentQuery(identity: QueryIdentity, spaceId: string, pageId: string, token: string) {
  const queryKey = xmatrixQueryKeys.domain(identity, "page-document", [spaceId, pageId]);
  const summaryKey = pageReferenceSummaryQueryKey(identity.userId, spaceId, pageId);
  return {
    queryKey,
    structuralSharing: sharePageDocument,
    queryFn: async ({ client, signal }: Pick<QueryFunctionContext, "client" | "signal">) => {
      // A second Channel can join this request after learning of a newer
      // revision. Recheck before resolving the shared promise. Re-read at
      // most once, only for a stale response, never on read failure.
      for (let attempt = 0; attempt < 2; attempt++) {
        signal.throwIfAborted();
        const { page } = await pageApi.read(spaceId, pageId, token, undefined, signal);
        const summary = client.getQueryData(summaryKey);
        if (!olderPageHead(summary, page)) return page;
        const held = client.getQueryData<PageDocument>(queryKey);
        if (held && !olderPageHead(summary, held)) return held;
      }
      throw new Error("The current page revision is unavailable.");
    },
  };
}
