import type { DocumentBlockAttachmentReplacement } from "./document-comment-control.js";
import type { DatabaseTransaction } from "./contracts.js";
import type {
  MessageLiveRouting,
  MessagePrincipal,
  PreparedPostgresMessageRecord,
} from "./message-control.js";

export type PostgresDocumentPatchOperation =
  | {
      kind: "edit";
      messageId: string;
      expectedEntityVersion: number;
      editedAt: string;
      prepared: PreparedPostgresMessageRecord;
      recordBlockRevision?: boolean;
      sourceExecutionId?: string | null;
      previousBody?: string | null;
      nextBody?: string | null;
      nextAttachments?: readonly DocumentBlockAttachmentReplacement[];
      wakeMentionScope?: string | null;
    }
  | {
      kind: "recall";
      messageId: string;
      expectedEntityVersion: number;
      escalatedAuthorOnly?: boolean;
      redactedContentHash: string;
      clearAttachments?: boolean;
      recordBlockRevision?: boolean;
      sourceExecutionId?: string | null;
      previousBody?: string | null;
      occurredAt?: string;
    }
  | {
      kind: "restore";
      messageId: string;
      expectedEntityVersion: number;
      editedAt: string;
      prepared: PreparedPostgresMessageRecord;
      transactionClearProofOpId: string;
      recordBlockRevision?: boolean;
      sourceExecutionId?: string | null;
      previousBody?: string | null;
      nextBody?: string | null;
      nextAttachments?: readonly DocumentBlockAttachmentReplacement[];
    };

export interface PostgresDocumentPatchBatchInput {
  requestId: string;
  commandId: string;
  requestDigest: string;
  spaceId: string;
  channelId: string;
  principal: MessagePrincipal;
  operations: readonly PostgresDocumentPatchOperation[];
  expectedContentRevision?: number;
  settledClearProofOpIds?: readonly string[];
  includeLiveRouting?: boolean;
}

export interface PostgresDocumentPatchBatchResult {
  channelId: string;
  spaceId: string;
  committedAt: string;
  contentRevision?: number;
  reused?: boolean;
  operations: Record<string, unknown>[];
  liveRouting?: MessageLiveRouting;
}

export interface MessageInlineRowUpdateInput {
  spaceId: string;
  channelId: string;
  messageId: string;
  expectedVersion: number;
  entityVersion: number;
  bodyHash: string;
  senderSnapshotDigest: string;
  recordDigest: string;
  now: string;
  prepared: PreparedPostgresMessageRecord;
  previewJson: string | null;
}

export async function runMessageEditRowUpdate(
  transaction: DatabaseTransaction,
  input: MessageInlineRowUpdateInput & {
    agentInvocationTargetsJson?: string;
  },
): Promise<boolean> {
  const editValues = [
    input.spaceId, input.channelId, input.messageId, input.entityVersion, input.bodyHash, input.now,
    input.prepared.codecId, input.prepared.payloadSchemaVersion,
    input.prepared.fieldPresenceBase64, input.prepared.payloadBundleBase64,
    input.senderSnapshotDigest, input.recordDigest, input.prepared.recordEncodedBytes,
    input.expectedVersion, input.previewJson,
  ];
  const hasLaunchTargets = input.agentInvocationTargetsJson !== undefined;
  const updated = await transaction.query({
    name: hasLaunchTargets ? "message_edit_update_with_launch_v1" : "message_edit_update_v1",
    text: `UPDATE data.messages SET entity_version = $4, invocation_input_version = $4, content_hash = $5, edited_at = $6,
      updated_at = $6, codec_id = $7, payload_schema_version = $8,
      field_presence_base64 = $9, payload_bundle_base64 = $10, body_hash = $5,
      sender_snapshot_digest = $11, record_digest = $12, record_encoded_bytes = $13,
      preview_json = $15::jsonb${hasLaunchTargets ? ", agent_invocation_targets_json = $16::jsonb" : ""}
      WHERE space_id = $1 AND channel_id = $2 AND message_id = $3
        AND entity_version = $14 RETURNING message_id`,
    values: hasLaunchTargets ? [...editValues, input.agentInvocationTargetsJson] : editValues,
    maxRows: 1,
  });
  return updated.length > 0;
}

export async function runMessageTombstoneRowUpdate(
  transaction: DatabaseTransaction,
  input: {
    spaceId: string;
    channelId: string;
    messageId: string;
    expectedVersion: number;
    entityVersion: number;
    kind: "recall" | "delete";
    now: string;
    redactedContentHash: string;
  },
): Promise<boolean> {
  const field = input.kind === "recall" ? "recalled_at" : "deleted_at";
  const updated = await transaction.query({
    name: input.kind === "recall" ? "message_recall_update_v1" : "message_delete_update_v1",
    text: `UPDATE data.messages SET ${field} = $4, entity_version = $5, invocation_input_version = $5, updated_at = $4,
      content_hash = $6, payload_kind = 'redacted', payload_ref = $8,
      archive_source_json = NULL, field_presence_base64 = NULL,
      payload_bundle_base64 = NULL, legacy_body = NULL, body_hash = NULL,
      sender_snapshot_digest = NULL, record_digest = NULL, record_encoded_bytes = NULL,
      preview_json = NULL
      WHERE space_id = $1 AND channel_id = $2 AND message_id = $3
        AND entity_version = $7 RETURNING message_id`,
    values: [
      input.spaceId, input.channelId, input.messageId, input.now, input.entityVersion,
      input.redactedContentHash, input.expectedVersion, `redacted:${input.redactedContentHash}`,
    ],
    maxRows: 1,
  });
  return updated.length > 0;
}

export async function runMessageRestoreRowUpdate(
  transaction: DatabaseTransaction,
  input: MessageInlineRowUpdateInput,
): Promise<boolean> {
  const updated = await transaction.query({
    name: "message_document_restore_update_v1",
    text: `UPDATE data.messages SET entity_version = $4, invocation_input_version = $4,
        content_hash = $5, payload_kind = 'hot-inline', payload_ref = $16,
        edited_at = $6, recalled_at = NULL, updated_at = $6, codec_id = $7,
        payload_schema_version = $8, field_presence_base64 = $9, payload_bundle_base64 = $10,
        body_hash = $5, sender_snapshot_digest = $11, record_digest = $12,
        record_encoded_bytes = $13, preview_json = $15::jsonb
      WHERE space_id = $1 AND channel_id = $2 AND message_id = $3
        AND container_kind = 'channel'
        AND entity_version = $14 RETURNING message_id`,
    values: [
      input.spaceId, input.channelId, input.messageId, input.entityVersion, input.bodyHash, input.now,
      input.prepared.codecId, input.prepared.payloadSchemaVersion,
      input.prepared.fieldPresenceBase64, input.prepared.payloadBundleBase64,
      input.senderSnapshotDigest, input.recordDigest, input.prepared.recordEncodedBytes,
      input.expectedVersion, input.previewJson, `inline:${input.bodyHash}`,
    ],
    maxRows: 1,
  });
  return updated.length > 0;
}
