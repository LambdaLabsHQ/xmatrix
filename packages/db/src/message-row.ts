import { resolveMessageRowScalars } from "#mbt/db_core";
import type { QueryResultRow } from "pg";

/** Canonical column list for `data.messages` history/catch-up reads aliased as `m`. */
export const MESSAGE_ROW_SELECT_COLUMNS_ALIASED = `m.message_id, m.channel_id, m.timeline_sequence, m.position, m.parent_message_id,
  m.entity_version, m.author_kind, m.author_id, m.message_kind, m.content_hash, m.payload_kind, m.payload_ref,
  m.reactions_json, m.annotations_json, m.attachments_json, m.sent_at, m.edited_at, m.moved_at, m.recalled_at,
  m.deleted_at, m.updated_at, m.search_rank_sequence, m.codec_id, m.payload_schema_version,
  m.field_presence_base64, m.payload_bundle_base64, m.body_hash, m.sender_snapshot_digest,
  m.record_digest, m.record_encoded_bytes`;

/** A stored message's columns, as the message authority reads them. */
export interface MessageRow extends QueryResultRow {
  message_id: string;
  channel_id: string;
  timeline_sequence: string | number;
  position?: string | null;
  parent_message_id?: string | null;
  container_kind?: string | null;
  block_kind?: string | null;
  home_container_id?: string | null;
  entity_version: string | number;
  author_kind: string;
  author_id: string;
  message_kind: string;
  content_hash: string;
  payload_kind: string;
  payload_ref: string;
  reactions_json: unknown[];
  annotations_json: unknown[];
  attachments_json: unknown[];
  sent_at: Date | string;
  edited_at: Date | string | null;
  moved_at?: Date | string | null;
  recalled_at: Date | string | null;
  deleted_at: Date | string | null;
  updated_at: Date | string;
  search_rank_sequence: string;
  codec_id: string | null;
  payload_schema_version: number | null;
  field_presence_base64: string | null;
  payload_bundle_base64: string | null;
  body_hash: string | null;
  sender_snapshot_digest: string | null;
  record_digest: string | null;
  record_encoded_bytes: string | number | null;
  agent_invocation_targets_json?: unknown;
}

/**
 * A stored message's facts on the wire. `iso` writes its timestamps, failing
 * with the reading authority's own error when PostgreSQL returns an invalid one.
 */
export function serializeMessageRow(row: MessageRow,
  iso: (value: Date | string | null) => string | null): Record<string, unknown> {
  const scalars = resolveMessageRowScalars(
    Number(row.timeline_sequence),
    typeof row.position === "string" ? row.position : undefined,
    typeof row.parent_message_id === "string" ? row.parent_message_id : undefined,
    Number(row.entity_version),
    row.record_encoded_bytes !== null,
    row.record_encoded_bytes === null ? 0 : Number(row.record_encoded_bytes),
  );
  return {
    messageId: row.message_id,
    channelId: row.channel_id,
    sequence: scalars.sequence,
    ...(scalars.position ? { position: scalars.position } : {}),
    ...(scalars.parent_message_id ? { parentMessageId: scalars.parent_message_id } : {}),
    entityVersion: scalars.entity_version,
    senderKind: row.author_kind,
    senderId: row.author_id,
    messageKind: row.message_kind,
    contentHash: row.content_hash,
    payloadKind: row.payload_kind,
    payloadRef: row.payload_ref,
    reactions: row.reactions_json,
    annotations: row.annotations_json,
    attachments: row.attachments_json,
    sentAt: iso(row.sent_at),
    editedAt: iso(row.edited_at),
    ...(row.moved_at ? { movedAt: iso(row.moved_at) } : {}),
    recalledAt: iso(row.recalled_at),
    deletedAt: iso(row.deleted_at),
    updatedAt: iso(row.updated_at),
    searchRankSeq: row.search_rank_sequence,
    codecId: row.codec_id,
    payloadSchemaVersion: row.payload_schema_version,
    fieldPresenceBase64: row.field_presence_base64,
    payloadBundleBase64: row.payload_bundle_base64,
    bodyHash: row.body_hash,
    senderSnapshotDigest: row.sender_snapshot_digest,
    recordDigest: row.record_digest,
    recordEncodedBytes: scalars.has_record_encoded_bytes ? scalars.record_encoded_bytes : null,
  };
}
