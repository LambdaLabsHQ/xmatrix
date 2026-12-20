import type { QueryResultRow } from "pg";
import type { ChannelDocumentCommentPayload, CrossSourceCommentSpan } from "@xmatrix/protocol";
import { requireChannelCapability, type ChannelPrincipal } from "./channel-capability-policy.js";
import type { DatabaseTransaction } from "./contracts.js";
import { MessageAuthorityError } from "./message-authority-error.js";
import { storedIso } from "./stored-values.js";

export interface StoredDocumentCommentRow {
  readonly commentId: string;
  readonly channelId: string;
  readonly anchorBlockId: string | null;
  readonly endBlockId: string | null;
  readonly crossSource: boolean;
  readonly sourceSpans: readonly CrossSourceCommentSpan[];
  readonly restrictedPageIds: readonly string[];
  readonly payload: ChannelDocumentCommentPayload;
  readonly status: "open" | "resolving" | "resolved";
  readonly authorUserId: string;
  readonly authorLabel: string;
  readonly version: number;
  readonly createdAt: string;
  readonly updatedAt: string;
}

function mapDocumentCommentRow(row: QueryResultRow): StoredDocumentCommentRow {
  return {
    commentId: String(row.comment_id),
    channelId: String(row.channel_id),
    anchorBlockId: row.anchor_block_id ? String(row.anchor_block_id) : null,
    endBlockId: row.end_block_id ? String(row.end_block_id) : null,
    crossSource: row.cross_source === true,
    sourceSpans: Array.isArray(row.source_spans_json)
      ? (row.source_spans_json as CrossSourceCommentSpan[])
      : [],
    restrictedPageIds: Array.isArray(row.restricted_page_ids)
      ? row.restricted_page_ids.map((id) => String(id))
      : [],
    payload: row.payload_json as ChannelDocumentCommentPayload,
    status: row.status === "resolved" ? "resolved" : row.status === "resolving" ? "resolving" : "open",
    authorUserId: String(row.author_user_id),
    authorLabel: String(row.author_label),
    version: Number(row.version),
    createdAt: storedIso(row.created_at),
    updatedAt: storedIso(row.updated_at),
  };
}

export interface ChannelDocumentBlockSyncInput {
  readonly spaceId: string;
  readonly channelId: string;
  readonly blockId: string;
  readonly position: string;
  readonly legacySequence?: number | null;
  readonly blockKind?: string;
  readonly body: string;
  readonly entityVersion: number;
  readonly authorKind: "user" | "agent" | "app" | "system";
  readonly authorId: string;
  readonly attachments?: readonly Record<string, unknown>[];
  readonly metadata?: Record<string, unknown> | null;
  readonly mediaRefs?: readonly string[];
  readonly archivedAt: string | null;
  readonly now: string;
}

export interface StoredChannelDocumentBlockRow {
  readonly blockId: string;
  readonly position: string;
  readonly legacySequence: number | null;
  readonly blockKind: string;
  readonly body: string;
  readonly entityVersion: number;
  readonly authorKind: "user" | "agent" | "app" | "system";
  readonly authorId: string;
  readonly attachments: readonly Record<string, unknown>[];
  readonly metadata: Record<string, unknown>;
  readonly archivedAt: string | null;
  readonly createdAt: string;
  readonly updatedAt: string;
}

function mapDocumentBlockRow(row: QueryResultRow): StoredChannelDocumentBlockRow {
  return {
    blockId: String(row.block_id),
    position: String(row.position),
    legacySequence: row.legacy_sequence !== null && row.legacy_sequence !== undefined
      ? Number(row.legacy_sequence)
      : null,
    blockKind: String(row.block_kind),
    body: String(row.body),
    entityVersion: Number(row.entity_version),
    authorKind: String(row.author_kind) as "user" | "agent" | "app" | "system",
    authorId: String(row.author_id),
    attachments: Array.isArray(row.attachments_json)
      ? (row.attachments_json as Record<string, unknown>[])
      : [],
    metadata: row.metadata_json && typeof row.metadata_json === "object" && !Array.isArray(row.metadata_json)
      ? (row.metadata_json as Record<string, unknown>)
      : {},
    archivedAt: row.archived_at ? storedIso(row.archived_at) : null,
    createdAt: storedIso(row.created_at),
    updatedAt: storedIso(row.updated_at),
  };
}

/**
 * Mirrors an authoritative document block write into `data.channel_document_blocks`
 * and advances `data.channel_documents` inside the caller's PostgreSQL transaction.
 */
export async function syncChannelDocumentBlockInTx(
  tx: DatabaseTransaction,
  input: ChannelDocumentBlockSyncInput,
): Promise<void> {
  await tx.query({
    name: "channel_document_block_upsert_v2",
    text: `INSERT INTO data.channel_document_blocks
      (space_id, channel_id, block_id, position, legacy_sequence, block_kind, body, entity_version,
       author_kind, author_id, attachments_json, metadata_json, media_refs_json, archived_at, created_at, updated_at)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11::jsonb, $12::jsonb, $13::jsonb, $14, $15, $15)
      ON CONFLICT (space_id, channel_id, block_id) DO UPDATE SET
        position = EXCLUDED.position,
        legacy_sequence = COALESCE(EXCLUDED.legacy_sequence, data.channel_document_blocks.legacy_sequence),
        block_kind = EXCLUDED.block_kind,
        body = EXCLUDED.body,
        entity_version = EXCLUDED.entity_version,
        attachments_json = CASE
          WHEN $16 THEN EXCLUDED.attachments_json
          ELSE data.channel_document_blocks.attachments_json
        END,
        metadata_json = CASE
          WHEN $17 THEN EXCLUDED.metadata_json
          ELSE data.channel_document_blocks.metadata_json
        END,
        media_refs_json = EXCLUDED.media_refs_json,
        archived_at = EXCLUDED.archived_at,
        updated_at = GREATEST(data.channel_document_blocks.updated_at, EXCLUDED.updated_at)`,
    values: [
      input.spaceId,
      input.channelId,
      input.blockId,
      input.position,
      input.legacySequence ?? null,
      input.blockKind ?? "prose",
      input.body,
      input.entityVersion,
      input.authorKind,
      input.authorId,
      JSON.stringify(input.attachments ?? []),
      JSON.stringify(input.metadata ?? {}),
      JSON.stringify(input.mediaRefs ?? []),
      input.archivedAt,
      input.now,
      input.attachments !== undefined,
      input.metadata !== undefined,
    ],
    maxRows: 0,
  });
}

/**
 * Atomically backfills a channel's complete block set into `data.channel_document_blocks`
 * and switches `data.channel_documents.storage_mode` to `'document'` at `cutoverRevision`.
 */
export async function cutoverChannelDocumentBlocksInTx(
  tx: DatabaseTransaction,
  input: {
    readonly spaceId: string;
    readonly channelId: string;
    readonly contentRevision: number;
    readonly blocks: readonly Omit<ChannelDocumentBlockSyncInput, "spaceId" | "channelId" | "now">[];
    readonly now: string;
  },
): Promise<{ readonly backfilledCount: number; readonly cutoverRevision: number }> {
  for (const block of input.blocks) {
    await syncChannelDocumentBlockInTx(tx, {
      ...block,
      spaceId: input.spaceId,
      channelId: input.channelId,
      now: input.now,
    });
  }
  await tx.query({
    name: "channel_document_cutover_v1",
    text: `INSERT INTO data.channel_documents
      (space_id, channel_id, content_revision, storage_mode, cutover_revision, cutover_at, updated_at)
      VALUES ($1, $2, $3, 'document', $3, $4, $4)
      ON CONFLICT (space_id, channel_id) DO UPDATE SET
        content_revision = GREATEST(data.channel_documents.content_revision, EXCLUDED.content_revision),
        storage_mode = 'document',
        cutover_revision = COALESCE(data.channel_documents.cutover_revision, EXCLUDED.cutover_revision),
        cutover_at = COALESCE(data.channel_documents.cutover_at, EXCLUDED.cutover_at),
        updated_at = GREATEST(data.channel_documents.updated_at, EXCLUDED.updated_at)`,
    values: [input.spaceId, input.channelId, input.contentRevision, input.now],
    maxRows: 0,
  });
  return { backfilledCount: input.blocks.length, cutoverRevision: input.contentRevision };
}

async function requireDocumentReadCapability(
  tx: DatabaseTransaction,
  spaceId: string,
  channelId: string,
  principal: ChannelPrincipal,
): Promise<void> {
  await requireChannelCapability(tx, {
    spaceId,
    channelId,
    principal,
    capability: "message_content_read",
    error: (f) => new MessageAuthorityError(f.code, f.status, f.message),
  });
}

/**
 * Reads an authorized Channel document window strictly from `data.channel_documents`
 * and `data.channel_document_blocks` (ZERO reads from `data.messages`), gated by
 * `channelCapabilityCte("message_content_read")`.
 */
export async function readChannelDocumentFromBlocksInTx(
  tx: DatabaseTransaction,
  input: {
    readonly spaceId: string;
    readonly channelId: string;
    readonly principal: ChannelPrincipal;
    readonly limit: number;
    readonly beforePosition?: string;
    readonly beforeBlockId?: string;
  },
): Promise<
  | { readonly storageMode: "hybrid" }
  | {
      readonly storageMode: "document";
      readonly contentRevision: number;
      readonly cutoverRevision: number | null;
      readonly hasMore: boolean;
      readonly blocks: readonly StoredChannelDocumentBlockRow[];
    }
> {
  await requireDocumentReadCapability(tx, input.spaceId, input.channelId, input.principal);
  const headRows = await tx.query<QueryResultRow>({
    name: "channel_document_blocks_head_v1",
    text: `SELECT storage_mode, content_revision, cutover_revision
      FROM data.channel_documents
      WHERE space_id = $1 AND channel_id = $2
      LIMIT 1`,
    values: [input.spaceId, input.channelId],
    maxRows: 1,
  });
  const headRow = headRows[0];
  if (!headRow || headRow.storage_mode !== "document") {
    return { storageMode: "hybrid" };
  }
  const fetchLimit = Math.max(1, Math.min(200, Math.trunc(input.limit))) + 1;
  const hasBefore = input.beforePosition !== undefined;
  const rows = await tx.query<QueryResultRow>({
    name: hasBefore ? "channel_document_blocks_read_before_v1" : "channel_document_blocks_read_tail_v1",
    text: hasBefore
      ? `SELECT * FROM data.channel_document_blocks
         WHERE space_id = $1 AND channel_id = $2 AND archived_at IS NULL
           AND (position, block_id) < ($4, $5)
         ORDER BY position DESC, block_id DESC
         LIMIT $3`
      : `SELECT * FROM data.channel_document_blocks
         WHERE space_id = $1 AND channel_id = $2 AND archived_at IS NULL
         ORDER BY position DESC, block_id DESC
         LIMIT $3`,
    values: hasBefore
      ? [input.spaceId, input.channelId, fetchLimit, input.beforePosition, input.beforeBlockId ?? ""]
      : [input.spaceId, input.channelId, fetchLimit],
    maxRows: fetchLimit,
  });
  const hasMore = rows.length >= fetchLimit;
  const trimmed = [...(hasMore ? rows.slice(0, fetchLimit - 1) : rows)].reverse();
  return {
    storageMode: "document",
    contentRevision: Number(headRow.content_revision ?? 0),
    cutoverRevision: headRow.cutover_revision !== null && headRow.cutover_revision !== undefined
      ? Number(headRow.cutover_revision)
      : null,
    hasMore,
    blocks: trimmed.map(mapDocumentBlockRow),
  };
}

/**
 * Resolves a legacy `#doc:<blockId>` or `#<seq>` link strictly from
 * `data.channel_document_blocks` under `requireChannelCapability("message_content_read")`.
 */
export async function resolveChannelDocumentLegacyLinkInTx(
  tx: DatabaseTransaction,
  input: {
    readonly spaceId: string;
    readonly channelId: string;
    readonly principal: ChannelPrincipal;
    readonly blockId?: string;
    readonly legacySequence?: number;
  },
): Promise<StoredChannelDocumentBlockRow | null> {
  await requireDocumentReadCapability(tx, input.spaceId, input.channelId, input.principal);
  const bySeq = input.blockId === undefined && input.legacySequence !== undefined;
  const rows = await tx.query<QueryResultRow>({
    name: bySeq ? "channel_document_legacy_seq_resolve_v1" : "channel_document_legacy_id_resolve_v1",
    text: `SELECT * FROM data.channel_document_blocks
      WHERE space_id = $1 AND channel_id = $2
        AND ${bySeq ? "legacy_sequence = $3" : "block_id = $3"}
      LIMIT 1`,
    values: [input.spaceId, input.channelId, bySeq ? input.legacySequence : input.blockId],
    maxRows: 1,
  });
  return rows[0] ? mapDocumentBlockRow(rows[0]) : null;
}

export async function syncChannelDocumentHeadInTx(
  tx: DatabaseTransaction,
  input: {
    readonly spaceId: string;
    readonly channelId: string;
    readonly contentRevision: number;
    readonly now: string;
  },
): Promise<void> {
  await tx.query({
    name: "channel_document_head_upsert_v1",
    text: `INSERT INTO data.channel_documents (space_id, channel_id, content_revision, updated_at)
      VALUES ($1, $2, $3, $4)
      ON CONFLICT (space_id, channel_id) DO UPDATE SET
        content_revision = GREATEST(data.channel_documents.content_revision, EXCLUDED.content_revision),
        updated_at = GREATEST(data.channel_documents.updated_at, EXCLUDED.updated_at)`,
    values: [input.spaceId, input.channelId, input.contentRevision, input.now],
    maxRows: 0,
  });
}

export async function requireDocumentMutationInTx(
  tx: DatabaseTransaction, spaceId: string, channelId: string, principal: ChannelPrincipal,
  capability: "message_active_command" | "message_active_command_preflight" = "message_active_command",
): Promise<void> {
  await requireChannelCapability(tx, {
    spaceId, channelId, principal, capability,
    error: (f) => new MessageAuthorityError(f.code, f.status, f.message),
  });
}

export async function deleteSourceCommentInTx(
  tx: DatabaseTransaction,
  input: { spaceId: string; channelId: string; principal: ChannelPrincipal; commentId: string; version: number },
): Promise<boolean> {
  const { spaceId, channelId, principal, commentId, version } = input;
  await requireDocumentMutationInTx(tx, spaceId, channelId, principal);
  if (principal.kind !== "user") return false;
  const removed = await tx.query({
    name: "document_comment_delete_source_v1",
    text: `DELETE FROM data.document_comments
      WHERE space_id=$1 AND channel_id=$2 AND comment_id=$3 AND author_user_id=$4
        AND version=$5 AND cross_source RETURNING comment_id`,
    values: [spaceId, channelId, commentId, principal.id, version], maxRows: 1,
  });
  return removed.length === 1;
}

export async function upsertDocumentCommentInTx(
  tx: DatabaseTransaction,
  input: {
    readonly spaceId: string;
    readonly channelId: string;
    readonly commentId: string;
    readonly anchorBlockId: string | null;
    readonly endBlockId: string | null;
    readonly crossSource: boolean;
    readonly sourceSpans: readonly CrossSourceCommentSpan[];
    readonly restrictedPageIds: readonly string[];
    readonly payload: ChannelDocumentCommentPayload;
    readonly authorUserId: string;
    readonly authorLabel: string;
    readonly expectedVersion: number;
    readonly now: string;
  },
): Promise<StoredDocumentCommentRow> {
  const uniquePages = [...new Set(input.restrictedPageIds)];
  if (input.expectedVersion === 0) {
    const inserted = await tx.query<QueryResultRow>({
      name: "document_comment_insert_v1",
      text: `INSERT INTO data.document_comments
        (space_id, comment_id, channel_id, anchor_block_id, end_block_id, cross_source,
         source_spans_json, restricted_page_ids, payload_json, status,
         author_user_id, author_label, version, created_at, updated_at)
        VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, $8::text[], $9::jsonb, $10, $11, $12, 1, $13, $13)
        RETURNING *`,
      values: [
        input.spaceId,
        input.commentId,
        input.channelId,
        input.anchorBlockId,
        input.endBlockId,
        input.crossSource,
        JSON.stringify(input.sourceSpans),
        uniquePages,
        JSON.stringify(input.payload),
        input.payload.status,
        input.authorUserId,
        input.authorLabel,
        input.now,
      ],
      maxRows: 1,
    });
    return mapDocumentCommentRow(inserted[0]!);
  }

  const updated = await tx.query<QueryResultRow>({
    name: "document_comment_update_v1",
    text: `UPDATE data.document_comments
      SET anchor_block_id = $4,
          end_block_id = $5,
          source_spans_json = $6::jsonb,
          restricted_page_ids = $7::text[],
          payload_json = $8::jsonb,
          status = $9,
          version = version + 1,
          updated_at = $10
      WHERE space_id = $1 AND channel_id = $2 AND comment_id = $3
        AND version = $11
      RETURNING *`,
    values: [
      input.spaceId,
      input.channelId,
      input.commentId,
      input.anchorBlockId,
      input.endBlockId,
      JSON.stringify(input.sourceSpans),
      uniquePages,
      JSON.stringify(input.payload),
      input.payload.status,
      input.now,
      input.expectedVersion,
    ],
    maxRows: 1,
  });
  if (updated.length === 0) {
    throw new MessageAuthorityError(
      "annotation_version_conflict",
      409,
      "Document comment changed concurrently; reload and retry.",
    );
  }
  return mapDocumentCommentRow(updated[0]!);
}

export async function listChannelDocumentCommentsInTx(
  tx: DatabaseTransaction,
  input: {
    readonly spaceId: string;
    readonly channelId: string;
    readonly includeResolved?: boolean;
  },
): Promise<StoredDocumentCommentRow[]> {
  const rows = await tx.query<QueryResultRow>({
    name: input.includeResolved
      ? "document_comments_list_all_v1"
      : "document_comments_list_open_v1",
    text: input.includeResolved
      ? `SELECT * FROM data.document_comments
         WHERE space_id = $1 AND channel_id = $2
         ORDER BY created_at ASC, comment_id ASC
         LIMIT 500`
      : `SELECT * FROM data.document_comments
         WHERE space_id = $1 AND channel_id = $2 AND status <> 'resolved'
         ORDER BY created_at ASC, comment_id ASC
         LIMIT 500`,
    values: [input.spaceId, input.channelId],
    maxRows: 500,
  });
  return rows.map(mapDocumentCommentRow);
}

export async function readChannelDocumentCommentInTx(
  tx: DatabaseTransaction,
  input: {
    readonly spaceId: string;
    readonly channelId: string;
    readonly commentId: string;
  },
): Promise<StoredDocumentCommentRow | null> {
  const rows = await tx.query<QueryResultRow>({
    name: "document_comment_read_one_v1",
    text: `SELECT * FROM data.document_comments
      WHERE space_id = $1 AND channel_id = $2 AND comment_id = $3
      LIMIT 1`,
    values: [input.spaceId, input.channelId, input.commentId],
    maxRows: 1,
  });
  return rows[0] ? mapDocumentCommentRow(rows[0]) : null;
}

export interface DocumentBlockAttachmentReplacement {
  readonly id: string;
  readonly objectKey: string;
  readonly contentHash: string;
  readonly size: number;
  readonly mimeType: string;
  readonly name: string;
  readonly [key: string]: unknown;
}

/**
 * Atomically replaces a block's `attachments_json` and `data.message_attachment_refs`
 * rows inside the caller's PostgreSQL transaction so media-bearing cross-block merges,
 * deletions, and grouped undos keep attachment authority 100% consistent.
 */
export async function syncBlockAttachmentsInTx(
  tx: DatabaseTransaction,
  input: {
    readonly spaceId: string;
    readonly channelId: string;
    readonly messageId: string;
    readonly attachments: readonly DocumentBlockAttachmentReplacement[];
    readonly ownerUserId: string | null;
    readonly now: string;
  },
): Promise<void> {
  await tx.query({
    name: "document_block_attachments_clear_refs_v1",
    text: `DELETE FROM data.message_attachment_refs
      WHERE space_id = $1 AND message_id = $2`,
    values: [input.spaceId, input.messageId],
    maxRows: 0,
  });
  for (const att of input.attachments) {
    const presentationResidual = Object.fromEntries(
      ["durationMs", "width", "height", "transcodingStatus"]
        .filter((key) => att[key] !== undefined)
        .map((key) => [key, att[key]]),
    );
    await tx.query({
      name: "document_block_attachments_insert_ref_v1",
      text: `INSERT INTO data.message_attachment_refs
        (space_id, attachment_id, message_id, channel_id, owner_user_id, object_key,
         content_hash, encoded_bytes, mime_type, name, presentation_residual_json,
         version, created_at, updated_at)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11::jsonb, 1, $12, $12)`,
      values: [
        input.spaceId,
        att.id,
        input.messageId,
        input.channelId,
        input.ownerUserId,
        att.objectKey,
        att.contentHash,
        att.size,
        att.mimeType,
        att.name,
        Object.keys(presentationResidual).length > 0 ? JSON.stringify(presentationResidual) : null,
        input.now,
      ],
      maxRows: 0,
    });
  }
  await tx.query({
    name: "document_block_attachments_update_json_v1",
    text: `UPDATE data.messages
      SET attachments_json = $4::jsonb
      WHERE space_id = $1 AND channel_id = $2 AND message_id = $3 AND container_kind = 'channel'`,
    values: [input.spaceId, input.channelId, input.messageId, JSON.stringify(input.attachments)],
    maxRows: 0,
  });
}
