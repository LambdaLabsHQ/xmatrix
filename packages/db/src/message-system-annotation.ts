import { isReservedAnnotationNamespace, sha256Hex, SYSTEM_ANNOTATION_AUTHOR } from "@xmatrix/protocol";
import type { AuthorityDatabase } from "./contracts.js";
import { MessageAuthorityError } from "./message-authority-error.js";
import {
  bounded, channelRequest, digest, finalizeMutation, PostgresMessageRepositoryCore,
  putMessageAnnotation, writeMessageCollection, type MutableMessageRow,
} from "./message-control-shared.js";

export interface PatchSystemMessageAnnotationInput {
  requestId: string;
  spaceId: string;
  channelId: string;
  messageId: string;
  namespace: string;
  annotationId: string;
  requestDigest?: string;
  transform: (previousPayload: Record<string, unknown> | undefined) => Record<string, unknown> | null;
}

class SystemAnnotationRunner extends PostgresMessageRepositoryCore {
  patch(input: PatchSystemMessageAnnotationInput): Promise<Record<string, unknown> | null> {
    const { requestId, spaceId, channelId } = channelRequest(input);
    const messageId = bounded(input.messageId, "messageId");
    const namespace = bounded(input.namespace, "namespace", 160);
    if (!isReservedAnnotationNamespace(namespace)) {
      throw new MessageAuthorityError("invalid_command", 400, "A system annotation needs a reserved namespace");
    }
    const annotationId = bounded(input.annotationId, "annotationId");
    const explicitDigest = input.requestDigest ? digest(input.requestDigest, "requestDigest") : undefined;
    const principal = { kind: "system" as const, id: "xmatrix" };
    return this.retryInSpace(requestId, "message.system-annotation", spaceId, async (transaction) => {
      const [candidate] = await transaction.query<MutableMessageRow>({
        name: "message_system_annotation_candidate_v1",
        text: `SELECT m.* FROM data.messages m WHERE m.space_id = $1 AND m.channel_id = $2
          AND m.message_id = $3 AND m.deleted_at IS NULL AND m.recalled_at IS NULL LIMIT 1 FOR UPDATE`,
        values: [spaceId, channelId, messageId],
        maxRows: 1,
      });
      if (!candidate) return null;
      const collection = structuredClone(candidate.annotations_json) as Record<string, unknown>[];
      const index = collection.findIndex((entry) => entry.id === annotationId);
      const previous = index >= 0 ? collection[index] : undefined;
      const previousPayload = previous?.payload && typeof previous.payload === "object" && !Array.isArray(previous.payload)
        ? previous.payload as Record<string, unknown> : undefined;
      const nextPayload = input.transform(previousPayload);
      if (!nextPayload || (previous && JSON.stringify(previous.payload) === JSON.stringify(nextPayload))) return null;
      const requestDigest = explicitDigest ?? await sha256Hex(JSON.stringify([namespace, messageId, nextPayload]));
      const now = new Date().toISOString();
      const expectedVersion = Number(candidate.entity_version);
      const entityVersion = expectedVersion + 1;
      const annotation = await putMessageAnnotation(transaction, "message_system_annotation_upsert_v2", {
        spaceId, channelId, messageId, annotationId, namespace, collection, index,
        authorUserId: SYSTEM_ANNOTATION_AUTHOR, authorLabel: "xMatrix", payload: nextPayload, now,
      });
      await writeMessageCollection(transaction, "message_system_annotation_collection_update_v1", {
        spaceId, channelId, messageId, column: "annotations_json", invocationInputVersion: null,
        collection, entityVersion, expectedVersion, now,
      });
      await finalizeMutation(transaction, {
        spaceId, channelId, messageId, requestDigest, entityVersion,
        commandId: `system-annotation:${annotationId}:${entityVersion}`.slice(0, 200),
        commandKind: "message-system-annotation", mutationKind: "annotation", mutation: annotation,
        principal, result: annotation, now,
      });
      return annotation;
    });
  }
}

export function patchSystemMessageAnnotation(
  database: AuthorityDatabase,
  input: PatchSystemMessageAnnotationInput,
  ownsRequestSession = false,
): Promise<Record<string, unknown> | null> {
  return new SystemAnnotationRunner(database, ownsRequestSession).patch(input);
}
