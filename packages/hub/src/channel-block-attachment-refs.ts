/**
 * Pure helpers for reconciling client-side `attachment:<uploadId>` inline media
 * references against canonical persisted `attachment:<1..N>` references during
 * per-block CRDT sessions and PostgreSQL collaborative edits.
 */
import {
  canonicalizeAttachmentRefsByList as mbtCanonicalizeAttachmentRefsByList,
  hasNewUnresolvedAttachmentRef as mbtHasNewUnresolvedAttachmentRef,
  reconcileUnresolvedAttachmentRefs as mbtReconcileUnresolvedAttachmentRefs,
} from "#mbt/domain_policies";

/**
 * True when `liveBody` introduces a client-only non-numeric `attachment:<id>`
 * reference (pending or freshly uploaded UUID) that was not already committed.
 * Such drafts must wait for the authoritative attachment+PATCH commit instead
 * of being flushed raw to PostgreSQL by an idle timer or socket disconnect.
 */
export function hasNewUnresolvedAttachmentRef(committedBody: string, liveBody: string): boolean {
  return mbtHasNewUnresolvedAttachmentRef(committedBody, liveBody);
}

/**
 * Rewrites newly added unresolved `![alt](attachment:<uuid>)` references in
 * `localBody` to their matching canonical `![alt](attachment:<N>)` references
 * from `incomingBody`, so an external HTTP attachment commit converges cleanly
 * with the live `Y.Doc` without false conflicts or re-dirtying with raw UUIDs.
 */
export function reconcileUnresolvedAttachmentRefs(
  baseBody: string,
  localBody: string,
  incomingBody: string,
): string {
  return mbtReconcileUnresolvedAttachmentRefs(baseBody, localBody, incomingBody);
}

/**
 * Rewrites any `![alt](attachment:<attachmentId>)` in `body` whose `<attachmentId>`
 * matches an attachment in `attachments` into its canonical 1-based `attachment:<N>`
 * reference.
 */
export function canonicalizeAttachmentRefsByList(
  body: string,
  attachments: readonly unknown[],
): string {
  if (!body.includes("](attachment:") || attachments.length === 0) return body;
  const attachmentIds = attachments.map((item) => {
    if (!item || typeof item !== "object" || Array.isArray(item)) return "";
    const id = (item as { id?: unknown }).id;
    return typeof id === "string" ? id : "";
  });
  return mbtCanonicalizeAttachmentRefsByList(body, attachmentIds);
}
