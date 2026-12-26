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
      editedBy?: Record<string, unknown> | null;
      launch?: boolean;
      invocationSelections?: unknown;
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
  /** Current revision already read under `lockDocumentRevisionInTx` in this transaction. */
  lockedContentRevision?: number;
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
  crdtState?: Uint8Array;
  nextBody?: string | null;
}

export { SYNC_PROFILE_BLOCK_VERSION } from "./message-maintenance-sql.js";

const DOC_BLOCK_EDIT_CTE_TAIL = `, doc_block AS (
  INSERT INTO data.channel_document_blocks
    (space_id, channel_id, block_id, position, legacy_sequence, block_kind, body,
     entity_version, author_kind, author_id, attachments_json, metadata_json,
     media_refs_json, archived_at, created_at, updated_at, crdt_state)
  SELECT updated.space_id, updated.channel_id, updated.message_id, updated.eff_pos,
    updated.timeline_sequence,
    CASE WHEN updated.message_kind = 'xmatrix.message.text' THEN 'prose' ELSE updated.message_kind END,
    COALESCE($16::text, ''),
    updated.entity_version, updated.author_kind, updated.author_id,
    updated.attachments_json, COALESCE($17::jsonb, '{}'::jsonb), '[]'::jsonb, NULL,
    LEAST(updated.created_at, $6::timestamptz), $6::timestamptz, $18::bytea
  FROM updated
  WHERE COALESCE(updated.container_kind, 'channel') = 'channel'
  ON CONFLICT (space_id, channel_id, block_id) DO UPDATE SET
    position = EXCLUDED.position,
    legacy_sequence = COALESCE(EXCLUDED.legacy_sequence, data.channel_document_blocks.legacy_sequence),
    block_kind = EXCLUDED.block_kind,
    crdt_state = COALESCE(EXCLUDED.crdt_state, data.channel_document_blocks.crdt_state),
    body = CASE WHEN $16::text IS NOT NULL THEN EXCLUDED.body ELSE data.channel_document_blocks.body END,
    entity_version = EXCLUDED.entity_version,
    metadata_json = COALESCE($17::jsonb, data.channel_document_blocks.metadata_json),
    archived_at = NULL,
    updated_at = GREATEST(data.channel_document_blocks.updated_at, EXCLUDED.updated_at)
) SELECT message_id FROM updated`;

const UPDATED_MESSAGE_RETURNING = `RETURNING space_id, channel_id, message_id, container_kind,
    COALESCE(position, lpad(timeline_sequence::text, 19, '0')) AS eff_pos,
    timeline_sequence, message_kind, entity_version, author_kind, author_id,
    attachments_json, created_at`;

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
    input.prepared.document?.body ?? input.nextBody ?? null,
    input.prepared.document ? JSON.stringify(input.prepared.document.metadata ?? {}) : null,
    input.crdtState ?? null,
  ];
  const hasLaunchTargets = input.agentInvocationTargetsJson !== undefined;
  const updated = await transaction.query({
    name: hasLaunchTargets ? "message_edit_update_with_launch_v1" : "message_edit_update_v1",
    text: `WITH updated AS (
      UPDATE data.messages SET entity_version = $4, invocation_input_version = $4, content_hash = $5, edited_at = $6,
        updated_at = GREATEST(created_at, updated_at, $6::timestamptz), codec_id = $7, payload_schema_version = $8,
        field_presence_base64 = $9, payload_bundle_base64 = $10, body_hash = $5,
        sender_snapshot_digest = $11, record_digest = $12, record_encoded_bytes = $13,
        preview_json = $15::jsonb${hasLaunchTargets ? ", agent_invocation_targets_json = $19::jsonb" : ""}
        WHERE space_id = $1 AND channel_id = $2 AND message_id = $3
          AND entity_version = $14
        ${UPDATED_MESSAGE_RETURNING}
    )${DOC_BLOCK_EDIT_CTE_TAIL}`,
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
    clearAttachments?: boolean;
  },
): Promise<boolean> {
  const field = input.kind === "recall" ? "recalled_at" : "deleted_at";
  const clearAttachments = input.clearAttachments ?? (input.kind === "delete");
  const updated = await transaction.query({
    name: input.kind === "recall" ? "message_recall_update_v1" : "message_delete_update_v1",
    text: `WITH updated AS (
      UPDATE data.messages SET ${field} = $4, entity_version = $5, invocation_input_version = $5,
        updated_at = GREATEST(created_at, updated_at, $4::timestamptz),
        content_hash = $6, payload_kind = 'redacted', payload_ref = $8,
        attachments_json = CASE WHEN $9::boolean THEN '[]'::jsonb ELSE attachments_json END,
        archive_source_json = NULL, field_presence_base64 = NULL,
        payload_bundle_base64 = NULL, legacy_body = NULL, body_hash = NULL,
        sender_snapshot_digest = NULL, record_digest = NULL, record_encoded_bytes = NULL,
        preview_json = NULL
        WHERE space_id = $1 AND channel_id = $2 AND message_id = $3
          AND entity_version = $7
        ${UPDATED_MESSAGE_RETURNING}
    ), cleared_refs AS (
      DELETE FROM data.message_attachment_refs
      WHERE $9::boolean
        AND space_id = $1
        AND message_id = $3
        AND EXISTS (SELECT 1 FROM updated)
    ), doc_block AS (
      INSERT INTO data.channel_document_blocks
        (space_id, channel_id, block_id, position, legacy_sequence, block_kind, body,
         entity_version, author_kind, author_id, attachments_json, metadata_json,
         media_refs_json, archived_at, created_at, updated_at)
      SELECT updated.space_id, updated.channel_id, updated.message_id, updated.eff_pos,
        updated.timeline_sequence,
        CASE WHEN updated.message_kind = 'xmatrix.message.text' THEN 'prose' ELSE updated.message_kind END,
        '', updated.entity_version, updated.author_kind, updated.author_id,
        updated.attachments_json, '{}'::jsonb, '[]'::jsonb, $4::timestamptz,
        LEAST(updated.created_at, $4::timestamptz), $4::timestamptz
      FROM updated
      WHERE updated.container_kind = 'channel'
      ON CONFLICT (space_id, channel_id, block_id) DO UPDATE SET
        position = EXCLUDED.position,
        legacy_sequence = COALESCE(EXCLUDED.legacy_sequence, data.channel_document_blocks.legacy_sequence),
        block_kind = EXCLUDED.block_kind,
        body = '', crdt_state = NULL,
        entity_version = EXCLUDED.entity_version,
        attachments_json = EXCLUDED.attachments_json, metadata_json = '{}'::jsonb, media_refs_json = '[]'::jsonb,
        archived_at = $4::timestamptz,
        updated_at = GREATEST(data.channel_document_blocks.updated_at, $4::timestamptz)
    ) SELECT message_id FROM updated`,
    values: [
      input.spaceId, input.channelId, input.messageId, input.now, input.entityVersion,
      input.redactedContentHash, input.expectedVersion, `redacted:${input.redactedContentHash}`,
      clearAttachments,
    ],
    maxRows: 1,
  });
  return updated.length > 0;
}

export async function runMessageRestoreRowUpdate(
  transaction: DatabaseTransaction,
  input: MessageInlineRowUpdateInput & { name?: string; requireChannelContainer?: boolean },
): Promise<boolean> {
  const requireChannel = input.requireChannelContainer !== false;
  const updated = await transaction.query({
    name: input.name ?? "message_document_restore_update_v1",
    text: `WITH updated AS (
      UPDATE data.messages SET entity_version = $4, invocation_input_version = $4,
          content_hash = $5, payload_kind = 'hot-inline', payload_ref = $19,
          edited_at = $6, recalled_at = NULL, updated_at = GREATEST(created_at, updated_at, $6::timestamptz), codec_id = $7,
          payload_schema_version = $8, field_presence_base64 = $9, payload_bundle_base64 = $10,
          body_hash = $5, sender_snapshot_digest = $11, record_digest = $12,
          record_encoded_bytes = $13, preview_json = $15::jsonb
        WHERE space_id = $1 AND channel_id = $2 AND message_id = $3
          ${requireChannel ? "AND COALESCE(container_kind, 'channel') = 'channel'" : ""}
          AND entity_version = $14
        ${UPDATED_MESSAGE_RETURNING}
    )${DOC_BLOCK_EDIT_CTE_TAIL}`,
    values: [
      input.spaceId, input.channelId, input.messageId, input.entityVersion, input.bodyHash, input.now,
      input.prepared.codecId, input.prepared.payloadSchemaVersion,
      input.prepared.fieldPresenceBase64, input.prepared.payloadBundleBase64,
      input.senderSnapshotDigest, input.recordDigest, input.prepared.recordEncodedBytes,
      input.expectedVersion, input.previewJson,
      input.prepared.document?.body ?? input.nextBody ?? null,
      input.prepared.document ? JSON.stringify(input.prepared.document.metadata ?? {}) : null,
      null, `inline:${input.bodyHash}`,
    ],
    maxRows: 1,
  });
  return updated.length > 0;
}
