import { replaceEqualDeep } from "@tanstack/react-query";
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

/** Apply the same revision rule when a pending HTTP or IndexedDB read finishes
 * after a push, a local save or another Channel's opening bundle. */
export function currentPageDocumentQuery(identity: QueryIdentity, spaceId: string, pageId: string) {
  return {
    queryKey: xmatrixQueryKeys.domain(identity, "page-document", [spaceId, pageId]),
    structuralSharing: sharePageDocument,
  };
}
