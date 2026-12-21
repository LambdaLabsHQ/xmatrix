import { openDocumentCrdt } from "./document-crdt.js";
import type { QueryResultRow } from "pg";
import type { ChannelDocumentCommentPayload, CrossSourceCommentSpan } from "@xmatrix/protocol";
import {
  channelCapabilityCte,
  requireAuthorizedChannel,
  requireChannelCapability,
  type ChannelPrincipal,
} from "./channel-capability-policy.js";
import type { DatabaseTransaction } from "./contracts.js";
import { MessageAuthorityError } from "./message-authority-error.js";
import { hydrateHistoryAttachmentVersions } from "./message-history-attachments.js";
import { qualifiedMessageHistoryColumns } from "./message-history-query.js";
import { lockChannelMoves } from "./message-move.js";
import { serializeMessageRow, type MessageRow } from "./message-row.js";
import { storedIso } from "./stored-values.js";

export interface StoredDocumentCommentRow {
  readonly commentId: string;
  readonly channelId: string;
  readonly anchorBlockId: string | null;
  readonly endBlockId: string | null;
  readonly native: boolean;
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
    native: row.cross_source === true || row.payload_json?.anchorKind === "document",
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
  readonly body?: string;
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
  readonly annotations?: readonly Record<string, unknown>[];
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
    ...(Array.isArray(row.annotations) ? { annotations: row.annotations } : {}),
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
 * inside the caller's PostgreSQL transaction.
 */
export async function syncChannelDocumentBlockInTx(
  tx: DatabaseTransaction,
  input: ChannelDocumentBlockSyncInput,
): Promise<void> {
  await tx.query({
    name: "channel_document_block_upsert_v4",
    text: `INSERT INTO data.channel_document_blocks
      (space_id, channel_id, block_id, position, legacy_sequence, block_kind, body, entity_version,
       author_kind, author_id, attachments_json, metadata_json, media_refs_json, archived_at, created_at, updated_at, crdt_state)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11::jsonb, $12::jsonb, $13::jsonb, $14, $15, $15, $19)
      ON CONFLICT (space_id, channel_id, block_id) DO UPDATE SET
        crdt_state = CASE WHEN EXCLUDED.archived_at IS NOT NULL THEN NULL ELSE data.channel_document_blocks.crdt_state END,
        position = EXCLUDED.position,
        legacy_sequence = COALESCE(EXCLUDED.legacy_sequence, data.channel_document_blocks.legacy_sequence),
        block_kind = CASE
          WHEN $20 THEN EXCLUDED.block_kind
          ELSE data.channel_document_blocks.block_kind
        END,
        body = CASE
          WHEN $18 THEN EXCLUDED.body
          ELSE data.channel_document_blocks.body
        END,
        entity_version = EXCLUDED.entity_version,
        attachments_json = CASE
          WHEN $16 THEN EXCLUDED.attachments_json
          ELSE data.channel_document_blocks.attachments_json
        END,
        metadata_json = CASE
          WHEN $17 THEN EXCLUDED.metadata_json
          ELSE data.channel_document_blocks.metadata_json
        END,
        media_refs_json = CASE
          WHEN $21 THEN EXCLUDED.media_refs_json
          ELSE data.channel_document_blocks.media_refs_json
        END,
        archived_at = EXCLUDED.archived_at,
        updated_at = GREATEST(data.channel_document_blocks.updated_at, EXCLUDED.updated_at)`,
    values: [
      input.spaceId,
      input.channelId,
      input.blockId,
      input.position,
      input.legacySequence ?? null,
      input.blockKind ?? "prose",
      input.body ?? "",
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
      input.body !== undefined,
      input.entityVersion === 1 && input.body && (input.blockKind ?? "prose") === "prose" ? openDocumentCrdt(input.body).encode() : null,
      input.blockKind !== undefined,
      input.mediaRefs !== undefined,
    ],
    maxRows: 0,
  });
}

const CUTOVER_SCAN_BATCH = 200;
const CUTOVER_BACKFILL_MAX_ROWS = 100;
const CUTOVER_BACKFILL_MAX_BYTES = 256 * 1024;
export const CUTOVER_LOCKED_DELTA_LIMIT = 200;
export const CUTOVER_IN_TX_VERIFY_MAX_BLOCKS = 500;
const CUTOVER_MSG_EFF_POS_SQL = `(COALESCE(m.position, lpad(m.timeline_sequence::text, 19, '0')) COLLATE "C")`;
const CUTOVER_MSG_COLUMNS = qualifiedMessageHistoryColumns("m");
const CUTOVER_UNSYNCED_PREDICATE_SQL = `(
  b.block_id IS NULL
  OR b.entity_version <> m.entity_version
  OR b.position <> ${CUTOVER_MSG_EFF_POS_SQL}
  OR b.legacy_sequence IS DISTINCT FROM m.timeline_sequence
  OR (b.archived_at IS NOT NULL) <> (m.recalled_at IS NOT NULL)
  OR b.updated_at < m.updated_at
  OR (
    m.annotations_json <> '[]'::jsonb
    AND EXISTS (
      SELECT 1
      FROM jsonb_array_elements(m.annotations_json) AS ann
      WHERE ann->>'namespace' = 'xmatrix.doc_comment.v1'
        AND NOT EXISTS (
          SELECT 1 FROM data.document_comments dc
          WHERE dc.space_id = m.space_id AND dc.comment_id = ann->>'id'
        )
    )
  )
)`;
const UTF8_ENCODER = new TextEncoder();

export interface CutoverBlockBackfillInput extends Omit<ChannelDocumentBlockSyncInput, "spaceId" | "channelId" | "now"> {
  readonly sourceUpdatedAt?: string | null;
}

export function chunkCutoverBackfillBlocks<T>(blocks: readonly T[]): T[][] {
  const chunks: T[][] = [];
  let current: T[] = [];
  let currentBytes = 2;
  for (const block of blocks) {
    const itemBytes = UTF8_ENCODER.encode(JSON.stringify(block)).byteLength + 1;
    if (
      current.length > 0
      && (current.length >= CUTOVER_BACKFILL_MAX_ROWS || currentBytes + itemBytes > CUTOVER_BACKFILL_MAX_BYTES)
    ) {
      chunks.push(current);
      current = [];
      currentBytes = 2;
    }
    current.push(block);
    currentBytes += itemBytes;
  }
  if (current.length > 0) chunks.push(current);
  return chunks;
}

async function serializeCutoverMessageRows(
  tx: DatabaseTransaction,
  spaceId: string,
  channelId: string,
  rawRows: readonly MessageRow[],
): Promise<readonly Record<string, unknown>[]> {
  const mutableRows = [...rawRows];
  await hydrateHistoryAttachmentVersions(tx, spaceId, channelId, mutableRows);
  const iso = (value: Date | string | null | undefined): string | null =>
    value === null || value === undefined ? null : storedIso(value);
  return mutableRows.map((row) => serializeMessageRow(row, iso));
}

function cutoverCursorOf(row: MessageRow): { readonly pos: string; readonly id: string } {
  return {
    pos: row.position ? String(row.position) : String(row.timeline_sequence).padStart(19, "0"),
    id: String(row.message_id),
  };
}

/**
 * Lock-free `single_read` preflight verifying non-viewer write access and
 * checking whether the channel has already cut over to `'document'` storage.
 */
export async function readChannelCutoverPreflightInTx(
  tx: DatabaseTransaction,
  input: {
    readonly spaceId: string;
    readonly channelId: string;
    readonly principal: ChannelPrincipal;
  },
): Promise<{
  readonly storageMode: "hybrid" | "document";
  readonly contentRevision: number;
}> {
  const rows = await tx.query<QueryResultRow>({
    name: "channel_document_cutover_preflight_v1",
    text: `WITH preflight_input AS (
        SELECT $1::text AS space_id, $2::text AS channel_id, $3::text AS principal_kind, $4::text AS principal_id
      ), ${channelCapabilityCte({ capability: "message_active_command_preflight", inputCte: "preflight_input" })}
      SELECT auth.authorized AS __doc_authorized, doc.storage_mode, doc.content_revision
      FROM (SELECT EXISTS (SELECT 1 FROM authorized_channel) AS authorized) auth
      LEFT JOIN data.channel_documents doc
        ON auth.authorized AND doc.space_id = $1 AND doc.channel_id = $2`,
    values: [input.spaceId, input.channelId, input.principal.kind, input.principal.id],
    maxRows: 1,
  });
  requireAuthorizedChannel(
    rows[0]?.__doc_authorized === true,
    (f) => new MessageAuthorityError(f.code, f.status, f.message),
  );
  return {
    storageMode: rows[0]?.storage_mode === "document" ? "document" : "hybrid",
    contentRevision: Number(rows[0]?.content_revision ?? 0),
  };
}

/**
 * Lock-free keyset scan of up to `limit` legacy `data.messages` rows that are
 * missing or out-of-sync in `data.channel_document_blocks` (or hold unmigrated
 * legacy document comments). Runs as `single_read` with zero channel locks.
 */
export async function readUnsyncedLegacyMessagesBatchInTx(
  tx: DatabaseTransaction,
  input: {
    readonly spaceId: string;
    readonly channelId: string;
    readonly after?: { readonly pos: string; readonly id: string } | null;
    readonly limit?: number;
  },
): Promise<{
  readonly rows: readonly Record<string, unknown>[];
  readonly nextCursor: { readonly pos: string; readonly id: string } | null;
  readonly hasMore: boolean;
}> {
  const limit = Math.max(1, Math.min(CUTOVER_SCAN_BATCH, input.limit ?? CUTOVER_SCAN_BATCH));
  const rawRows = await tx.query<MessageRow>({
    name: input.after
      ? "channel_document_cutover_prefill_scan_next_v1"
      : "channel_document_cutover_prefill_scan_first_v1",
    text: `SELECT ${CUTOVER_MSG_COLUMNS}, m.moved_at
      FROM data.messages m
      LEFT JOIN data.channel_document_blocks b
        ON b.space_id = m.space_id AND b.channel_id = m.channel_id AND b.block_id = m.message_id
      WHERE m.space_id = $1 AND m.channel_id = $2 AND m.deleted_at IS NULL
        AND ${CUTOVER_UNSYNCED_PREDICATE_SQL}
        ${input.after ? `AND (${CUTOVER_MSG_EFF_POS_SQL}, m.message_id COLLATE "C") > ($4::text COLLATE "C", $5::text COLLATE "C")` : ""}
      ORDER BY ${CUTOVER_MSG_EFF_POS_SQL} ASC, (m.message_id COLLATE "C") ASC
      LIMIT $3`,
    values: input.after
      ? [input.spaceId, input.channelId, limit + 1, input.after.pos, input.after.id]
      : [input.spaceId, input.channelId, limit + 1],
    maxRows: limit + 1,
  });
  const hasMore = rawRows.length > limit;
  const page = hasMore ? rawRows.slice(0, limit) : rawRows;
  const rows = await serializeCutoverMessageRows(tx, input.spaceId, input.channelId, page);
  const last = page.at(-1);
  return {
    rows,
    nextCursor: last ? cutoverCursorOf(last) : null,
    hasMore,
  };
}

/**
 * Upserts one bounded set of cutover blocks in byte-bounded statements
 * (`<= 100` rows / `<= 256 KiB` JSONB per query), returning persisted rows via
 * `RETURNING`. When `conditional` is true (lock-free Phase 1 prefill), rows
 * already written at a newer `entity_version` by a concurrent writer are never
 * overwritten.
 */
export async function upsertCutoverBlocksBatchInTx(
  tx: DatabaseTransaction,
  input: {
    readonly spaceId: string;
    readonly channelId: string;
    readonly blocks: readonly CutoverBlockBackfillInput[];
    readonly now: string;
    readonly conditional: boolean;
  },
): Promise<readonly StoredChannelDocumentBlockRow[]> {
  const persisted: StoredChannelDocumentBlockRow[] = [];
  const conflictGuard = input.conditional
    ? `WHERE data.channel_document_blocks.entity_version < EXCLUDED.entity_version
        OR (
          data.channel_document_blocks.entity_version = EXCLUDED.entity_version
          AND (
            data.channel_document_blocks.position <> EXCLUDED.position
            OR data.channel_document_blocks.legacy_sequence IS DISTINCT FROM EXCLUDED.legacy_sequence
            OR data.channel_document_blocks.archived_at IS DISTINCT FROM EXCLUDED.archived_at
            OR data.channel_document_blocks.updated_at < EXCLUDED.updated_at
          )
        )`
    : "";
  for (const chunk of chunkCutoverBackfillBlocks(input.blocks)) {
    const rows = await tx.query<QueryResultRow>({
      name: input.conditional ? "channel_document_cutover_prefill_v1" : "channel_document_cutover_backfill_v2",
      text: `INSERT INTO data.channel_document_blocks (
          space_id, channel_id, block_id, position, legacy_sequence, block_kind, body, entity_version,
          author_kind, author_id, attachments_json, metadata_json, media_refs_json, archived_at, created_at, updated_at)
        SELECT $1, $2, b->>'blockId', b->>'position', (b->>'legacySequence')::bigint,
          COALESCE(b->>'blockKind','prose'), COALESCE(b->>'body',''), (b->>'entityVersion')::bigint,
          b->>'authorKind', b->>'authorId', COALESCE(b->'attachments','[]'), COALESCE(b->'metadata','{}'),
          COALESCE(b->'mediaRefs','[]'), (b->>'archivedAt')::timestamptz,
          LEAST($3::timestamptz, COALESCE((b->>'sourceUpdatedAt')::timestamptz, $3::timestamptz)),
          GREATEST($3::timestamptz, COALESCE((b->>'sourceUpdatedAt')::timestamptz, $3::timestamptz))
        FROM jsonb_array_elements($4::jsonb) AS b
        ON CONFLICT (space_id, channel_id, block_id) DO UPDATE SET
          position=EXCLUDED.position, legacy_sequence=EXCLUDED.legacy_sequence, block_kind=EXCLUDED.block_kind,
          body=EXCLUDED.body, entity_version=EXCLUDED.entity_version, author_kind=EXCLUDED.author_kind,
          author_id=EXCLUDED.author_id, attachments_json=EXCLUDED.attachments_json, metadata_json=EXCLUDED.metadata_json,
          media_refs_json=EXCLUDED.media_refs_json, archived_at=EXCLUDED.archived_at,
          updated_at=GREATEST(data.channel_document_blocks.updated_at, EXCLUDED.updated_at)
        ${conflictGuard}
        RETURNING space_id, channel_id, block_id, position, legacy_sequence, block_kind, body, entity_version,
          author_kind, author_id, attachments_json, metadata_json, archived_at, created_at, updated_at`,
      values: [input.spaceId, input.channelId, input.now, JSON.stringify(chunk)],
      maxRows: chunk.length,
    });
    for (const row of rows) persisted.push(mapDocumentBlockRow(row));
  }
  return persisted;
}

async function acquireCutoverLocksInTx(
  tx: DatabaseTransaction,
  input: {
    readonly spaceId: string;
    readonly channelId: string;
    readonly principal: ChannelPrincipal;
    readonly now: string;
  },
): Promise<number> {
  // Match the order used by moves and positioned appends: advisory lock
  // before channel row before content counter. Never upgrade a shared lock.
  await lockChannelMoves(tx, input.spaceId, input.channelId);
  await requireChannelCapability(tx, {
    spaceId: input.spaceId,
    channelId: input.channelId,
    principal: input.principal,
    capability: "message_append",
    error: (f) => new MessageAuthorityError(f.code, f.status, f.message),
  });
  await tx.query({
    name: "channel_document_cutover_channel_lock_v1",
    text: `SELECT channel_id FROM data.channels
      WHERE space_id = $1 AND channel_id = $2
      FOR UPDATE`,
    values: [input.spaceId, input.channelId],
    maxRows: 1,
  });
  const counterRows = await tx.query<QueryResultRow & { content_revision: string | number }>({
    name: "channel_document_cutover_revision_lock_v1",
    text: `INSERT INTO data.channel_content_counters
        (space_id, channel_id, content_revision, updated_at)
      VALUES ($1, $2, 0, $3)
      ON CONFLICT (space_id, channel_id) DO UPDATE SET
        updated_at = GREATEST(data.channel_content_counters.updated_at, EXCLUDED.updated_at)
      RETURNING content_revision`,
    values: [input.spaceId, input.channelId, input.now],
    maxRows: 1,
  });
  return Number(counterRows[0]?.content_revision ?? 0);
}

/**
 * Acquires exclusive channel, content-revision, and move locks inside the
 * short Phase 2 cutover transaction and reads ONLY the unsynced delta rows
 * (bounded by `CUTOVER_LOCKED_DELTA_LIMIT + 1`). If another request already
 * completed cutover, returns `alreadyCutover: true` immediately.
 */
export async function lockChannelForDocumentCutoverInTx(
  tx: DatabaseTransaction,
  input: {
    readonly spaceId: string;
    readonly channelId: string;
    readonly principal: ChannelPrincipal;
    readonly now: string;
  },
): Promise<
  | { readonly alreadyCutover: true; readonly contentRevision: number }
  | {
      readonly alreadyCutover: false;
      readonly contentRevision: number;
      readonly deltaExceeded: boolean;
      readonly deltaRows: readonly Record<string, unknown>[];
    }
> {
  const contentRevision = await acquireCutoverLocksInTx(tx, input);
  const docRows = await tx.query<QueryResultRow>({
    name: "channel_document_cutover_head_lock_v1",
    text: `SELECT storage_mode, content_revision
      FROM data.channel_documents
      WHERE space_id = $1 AND channel_id = $2
      FOR UPDATE`,
    values: [input.spaceId, input.channelId],
    maxRows: 1,
  });
  if (docRows[0]?.storage_mode === "document") {
    return {
      alreadyCutover: true,
      contentRevision: Math.max(contentRevision, Number(docRows[0].content_revision ?? 0)),
    };
  }
  const rawDelta = await tx.query<MessageRow>({
    name: "channel_document_cutover_delta_scan_v1",
    text: `SELECT ${CUTOVER_MSG_COLUMNS}, m.moved_at
      FROM data.messages m
      LEFT JOIN data.channel_document_blocks b
        ON b.space_id = m.space_id AND b.channel_id = m.channel_id AND b.block_id = m.message_id
      WHERE m.space_id = $1 AND m.channel_id = $2 AND m.deleted_at IS NULL
        AND ${CUTOVER_UNSYNCED_PREDICATE_SQL}
      ORDER BY ${CUTOVER_MSG_EFF_POS_SQL} ASC, (m.message_id COLLATE "C") ASC
      LIMIT $3`,
    values: [input.spaceId, input.channelId, CUTOVER_LOCKED_DELTA_LIMIT + 1],
    maxRows: CUTOVER_LOCKED_DELTA_LIMIT + 1,
  });
  if (rawDelta.length > CUTOVER_LOCKED_DELTA_LIMIT) {
    return { alreadyCutover: false, contentRevision, deltaExceeded: true, deltaRows: [] };
  }
  const deltaRows = await serializeCutoverMessageRows(tx, input.spaceId, input.channelId, rawDelta);
  return { alreadyCutover: false, contentRevision, deltaExceeded: false, deltaRows };
}

/**
 * Inside the short locked Phase 2 transaction: upserts any remaining delta
 * blocks, archives orphan block rows via indexed `NOT EXISTS`, flips
 * `storage_mode` to `'document'` returning `xmin`, verifies full-channel SQL
 * parity across ALL blocks (`drifted_count = 0`, `orphan_count = 0`), and
 * returns active blocks when `active_blocks <= CUTOVER_IN_TX_VERIFY_MAX_BLOCKS`.
 */
export async function finalizeChannelDocumentCutoverInTx(
  tx: DatabaseTransaction,
  input: {
    readonly spaceId: string;
    readonly channelId: string;
    readonly contentRevision: number;
    readonly deltaBlocks: readonly CutoverBlockBackfillInput[];
    readonly now: string;
  },
): Promise<{
  readonly deltaPersisted: readonly StoredChannelDocumentBlockRow[];
  readonly cutoverRevision: number;
  readonly cutoverXmin: string;
  readonly totalBlocks: number;
  readonly activeBlocks: number;
  readonly sqlVisibleChars: number;
  readonly verifiedBlocks: readonly StoredChannelDocumentBlockRow[] | null;
}> {
  const deltaPersisted = input.deltaBlocks.length > 0
    ? await upsertCutoverBlocksBatchInTx(tx, {
        spaceId: input.spaceId,
        channelId: input.channelId,
        blocks: input.deltaBlocks,
        now: input.now,
        conditional: false,
      })
    : [];
  await tx.query({
    name: "channel_document_cutover_archive_orphans_v2",
    text: `UPDATE data.channel_document_blocks b
      SET crdt_state = NULL, archived_at = COALESCE(b.archived_at, $3),
          updated_at = GREATEST(b.updated_at, $3)
      WHERE b.space_id = $1 AND b.channel_id = $2 AND b.archived_at IS NULL
        AND NOT EXISTS (
          SELECT 1 FROM data.messages m
          WHERE m.space_id = b.space_id
            AND m.channel_id = b.channel_id
            AND m.message_id = b.block_id
            AND m.deleted_at IS NULL
            AND m.recalled_at IS NULL
        )`,
    values: [input.spaceId, input.channelId, input.now],
    maxRows: 0,
  });
  const headRows = await tx.query<QueryResultRow>({
    name: "channel_document_cutover_v3",
    text: `INSERT INTO data.channel_documents
      (space_id, channel_id, content_revision, storage_mode, cutover_revision, cutover_at, updated_at)
      VALUES ($1, $2, $3, 'document', $3, $4, $4)
      ON CONFLICT (space_id, channel_id) DO UPDATE SET
        content_revision = GREATEST(data.channel_documents.content_revision, EXCLUDED.content_revision),
        storage_mode = 'document',
        cutover_revision = COALESCE(data.channel_documents.cutover_revision, EXCLUDED.cutover_revision),
        cutover_at = COALESCE(data.channel_documents.cutover_at, EXCLUDED.cutover_at),
        updated_at = GREATEST(data.channel_documents.updated_at, EXCLUDED.updated_at)
      RETURNING storage_mode, content_revision, xmin::text AS cutover_xmin`,
    values: [input.spaceId, input.channelId, input.contentRevision, input.now],
    maxRows: 1,
  });
  const head = headRows[0];
  if (!head || head.storage_mode !== "document" || Number(head.content_revision) !== input.contentRevision) {
    throw new MessageAuthorityError(
      "revision_conflict",
      409,
      "Channel document head revision did not match locked cutover revision.",
    );
  }
  const parityRows = await tx.query<QueryResultRow>({
    name: "channel_document_cutover_parity_v1",
    text: `WITH legacy_live AS (
        SELECT m.message_id, ${CUTOVER_MSG_EFF_POS_SQL} AS eff_pos,
          m.timeline_sequence, m.entity_version, (m.recalled_at IS NOT NULL) AS is_recalled
        FROM data.messages m
        WHERE m.space_id = $1 AND m.channel_id = $2 AND m.deleted_at IS NULL
      ),
      drifted AS (
        SELECT count(*)::bigint AS cnt
        FROM legacy_live l
        LEFT JOIN data.channel_document_blocks b
          ON b.space_id = $1 AND b.channel_id = $2 AND b.block_id = l.message_id
        WHERE b.block_id IS NULL
          OR b.position <> l.eff_pos
          OR b.legacy_sequence IS DISTINCT FROM l.timeline_sequence
          OR b.entity_version <> l.entity_version
          OR (b.archived_at IS NOT NULL) <> l.is_recalled
      ),
      orphans AS (
        SELECT count(*)::bigint AS cnt
        FROM data.channel_document_blocks b
        WHERE b.space_id = $1 AND b.channel_id = $2 AND b.archived_at IS NULL
          AND NOT EXISTS (
            SELECT 1 FROM legacy_live l
            WHERE l.message_id = b.block_id AND NOT l.is_recalled
          )
      ),
      totals AS (
        SELECT
          count(*)::bigint AS total_blocks,
          count(*) FILTER (WHERE archived_at IS NULL)::bigint AS active_blocks,
          (
            COALESCE(SUM(length(body)) FILTER (WHERE archived_at IS NULL AND length(body) > 0), 0)
            + GREATEST(0, count(*) FILTER (WHERE archived_at IS NULL AND length(body) > 0) - 1) * 2
          )::bigint AS visible_chars
        FROM data.channel_document_blocks
        WHERE space_id = $1 AND channel_id = $2
      )
      SELECT drifted.cnt AS drifted_count, orphans.cnt AS orphan_count,
        totals.total_blocks, totals.active_blocks, totals.visible_chars
      FROM drifted, orphans, totals`,
    values: [input.spaceId, input.channelId],
    maxRows: 1,
  });
  const parity = parityRows[0];
  const driftedCount = Number(parity?.drifted_count ?? 1);
  const orphanCount = Number(parity?.orphan_count ?? 1);
  if (driftedCount !== 0 || orphanCount !== 0) {
    throw new Error(
      `Channel cutover parity mismatch: drifted=${driftedCount}, orphans=${orphanCount}`,
    );
  }
  const totalBlocks = Number(parity?.total_blocks ?? 0);
  const activeBlocks = Number(parity?.active_blocks ?? 0);
  const sqlVisibleChars = Number(parity?.visible_chars ?? 0);
  let verifiedBlocks: StoredChannelDocumentBlockRow[] | null = null;
  if (activeBlocks <= CUTOVER_IN_TX_VERIFY_MAX_BLOCKS) {
    const activeRows = await tx.query<QueryResultRow>({
      name: "channel_document_cutover_verify_bounded_v1",
      text: `SELECT * FROM data.channel_document_blocks
        WHERE space_id = $1 AND channel_id = $2 AND archived_at IS NULL
        ORDER BY (position COLLATE "C") ASC, (block_id COLLATE "C") ASC
        LIMIT $3`,
      values: [input.spaceId, input.channelId, CUTOVER_IN_TX_VERIFY_MAX_BLOCKS],
      maxRows: CUTOVER_IN_TX_VERIFY_MAX_BLOCKS,
    });
    verifiedBlocks = activeRows.map(mapDocumentBlockRow);
  }
  return {
    deltaPersisted,
    cutoverRevision: input.contentRevision,
    cutoverXmin: String(head.cutover_xmin ?? ""),
    totalBlocks,
    activeBlocks,
    sqlVisibleChars,
    verifiedBlocks,
  };
}

/**
 * Reconciles a Phase 2 `COMMIT`-unknown disconnect (`DatabaseCommitUnknownError`)
 * using one lock-free `single_read` on `data.channel_documents`.
 */
export async function confirmChannelDocumentCutoverInTx(
  tx: DatabaseTransaction,
  input: {
    readonly spaceId: string;
    readonly channelId: string;
    readonly expectedXmin: string;
    readonly expectedRevision: number;
  },
): Promise<
  | { readonly state: "confirmed"; readonly contentRevision: number }
  | { readonly state: "rolled_back" }
> {
  const rows = await tx.query<QueryResultRow>({
    name: "channel_document_cutover_confirm_v1",
    text: `SELECT storage_mode, content_revision, cutover_revision, xmin::text AS current_xmin
      FROM data.channel_documents
      WHERE space_id = $1 AND channel_id = $2
      LIMIT 1`,
    values: [input.spaceId, input.channelId],
    maxRows: 1,
  });
  const row = rows[0];
  if (row?.storage_mode === "document") {
    const currentRevision = Number(row.content_revision ?? input.expectedRevision);
    if (
      (input.expectedXmin && String(row.current_xmin ?? "") === input.expectedXmin)
      || Number(row.cutover_revision ?? -1) === input.expectedRevision
      || currentRevision >= input.expectedRevision
    ) {
      return { state: "confirmed", contentRevision: currentRevision };
    }
  }
  return { state: "rolled_back" };
}

async function queryAuthorizedDocumentRead(
  tx: DatabaseTransaction,
  input: {
    readonly name: string;
    readonly extraCtes?: string;
    readonly select: string;
    readonly from: string;
    readonly orderBy?: string;
    readonly values: readonly unknown[];
    readonly maxRows: number;
  },
): Promise<readonly QueryResultRow[]> {
  const rows = await tx.query<QueryResultRow>({
    name: input.name,
    text: `WITH read_input AS (
        SELECT $1::text AS space_id, $2::text AS channel_id, $3::text AS principal_kind, $4::text AS principal_id
      ), ${channelCapabilityCte({ capability: "message_content_read", inputCte: "read_input" })}${input.extraCtes ?? ""}
      SELECT auth.authorized AS __doc_authorized, ${input.select}
      FROM (SELECT EXISTS (SELECT 1 FROM authorized_channel) AS authorized) auth
      ${input.from}${input.orderBy ? `\n      ORDER BY ${input.orderBy}` : ""}`,
    values: input.values,
    maxRows: input.maxRows,
  });
  requireAuthorizedChannel(
    rows[0]?.__doc_authorized === true,
    (f) => new MessageAuthorityError(f.code, f.status, f.message),
  );
  return rows;
}

export async function requireDocumentReadCapability(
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
 * Supports tail reads, `beforePosition`/`beforeBlockId`, `afterPosition`/`afterBlockId`,
 * legacy `beforeSequence`, and `documentEndpoints` anchored in `COLLATE "C"` order.
 */
export async function readChannelDocumentFromBlocksInTx(
  tx: DatabaseTransaction,
  input: {
    readonly spaceId: string;
    readonly channelId: string;
    readonly principal: ChannelPrincipal;
    readonly limit: number;
    readonly documentEndpoints?: readonly [string, string];
    readonly beforePosition?: string;
    readonly beforeBlockId?: string;
    readonly afterPosition?: string;
    readonly afterBlockId?: string;
    readonly beforeSequence?: number;
  },
): Promise<
  | { readonly storageMode: "hybrid" }
  | {
      readonly storageMode: "document";
      readonly contentRevision: number;
      readonly cutoverRevision: number | null;
      readonly historyHeadSequence: number;
      readonly hasMore: boolean;
      readonly blocks: readonly StoredChannelDocumentBlockRow[];
    }
> {
  const fetchLimit = Math.max(1, Math.min(200, Math.trunc(input.limit))) + 1;
  let queryName: string;
  let blockSql: string;
  let values: unknown[];
  let forward = false;
  const baseValues: unknown[] = [
    input.spaceId,
    input.channelId,
    input.principal.kind,
    input.principal.id,
    fetchLimit,
  ];
  const documentModeGate = `EXISTS (SELECT 1 FROM doc_head WHERE storage_mode = 'document')`;

  if (input.documentEndpoints) {
    queryName = "channel_document_blocks_read_endpoints_v2";
    blockSql = `SELECT * FROM data.channel_document_blocks
      WHERE ${documentModeGate}
        AND space_id = $1 AND channel_id = $2 AND archived_at IS NULL
        AND (position COLLATE "C", block_id COLLATE "C") <= (
          SELECT position COLLATE "C", block_id COLLATE "C"
          FROM data.channel_document_blocks
          WHERE space_id = $1 AND channel_id = $2 AND archived_at IS NULL
            AND block_id IN ($6::text, $7::text)
          ORDER BY (position COLLATE "C") DESC, (block_id COLLATE "C") DESC
          LIMIT 1
        )
      ORDER BY (position COLLATE "C") DESC, (block_id COLLATE "C") DESC
      LIMIT $5`;
    values = [...baseValues, input.documentEndpoints[0], input.documentEndpoints[1]];
  } else if (input.beforeSequence !== undefined) {
    queryName = "channel_document_blocks_read_before_seq_v2";
    blockSql = `SELECT * FROM data.channel_document_blocks
      WHERE ${documentModeGate}
        AND space_id = $1 AND channel_id = $2 AND archived_at IS NULL
        AND legacy_sequence IS NOT NULL AND legacy_sequence < $6
      ORDER BY legacy_sequence DESC, (block_id COLLATE "C") DESC
      LIMIT $5`;
    values = [...baseValues, input.beforeSequence];
  } else if (input.beforePosition !== undefined && input.beforeBlockId !== undefined) {
    queryName = "channel_document_blocks_read_before_pair_v3";
    blockSql = `SELECT * FROM data.channel_document_blocks
      WHERE ${documentModeGate}
        AND space_id = $1 AND channel_id = $2 AND archived_at IS NULL
        AND (position COLLATE "C", block_id COLLATE "C") < ($6::text COLLATE "C", $7::text COLLATE "C")
      ORDER BY (position COLLATE "C") DESC, (block_id COLLATE "C") DESC
      LIMIT $5`;
    values = [...baseValues, input.beforePosition, input.beforeBlockId];
  } else if (input.beforePosition !== undefined) {
    queryName = "channel_document_blocks_read_before_pos_v3";
    blockSql = `SELECT * FROM data.channel_document_blocks
      WHERE ${documentModeGate}
        AND space_id = $1 AND channel_id = $2 AND archived_at IS NULL
        AND (position COLLATE "C") < ($6::text COLLATE "C")
      ORDER BY (position COLLATE "C") DESC, (block_id COLLATE "C") DESC
      LIMIT $5`;
    values = [...baseValues, input.beforePosition];
  } else if (input.afterPosition !== undefined && input.afterBlockId !== undefined) {
    forward = true;
    queryName = "channel_document_blocks_read_after_pair_v2";
    blockSql = `SELECT * FROM data.channel_document_blocks
      WHERE ${documentModeGate}
        AND space_id = $1 AND channel_id = $2 AND archived_at IS NULL
        AND (position COLLATE "C", block_id COLLATE "C") > ($6::text COLLATE "C", $7::text COLLATE "C")
      ORDER BY (position COLLATE "C") ASC, (block_id COLLATE "C") ASC
      LIMIT $5`;
    values = [...baseValues, input.afterPosition, input.afterBlockId];
  } else if (input.afterPosition !== undefined) {
    forward = true;
    queryName = "channel_document_blocks_read_after_pos_v2";
    blockSql = `SELECT * FROM data.channel_document_blocks
      WHERE ${documentModeGate}
        AND space_id = $1 AND channel_id = $2 AND archived_at IS NULL
        AND (position COLLATE "C") > ($6::text COLLATE "C")
      ORDER BY (position COLLATE "C") ASC, (block_id COLLATE "C") ASC
      LIMIT $5`;
    values = [...baseValues, input.afterPosition];
  } else {
    queryName = "channel_document_blocks_read_tail_v3";
    blockSql = `SELECT * FROM data.channel_document_blocks
      WHERE ${documentModeGate}
        AND space_id = $1 AND channel_id = $2 AND archived_at IS NULL
      ORDER BY (position COLLATE "C") DESC, (block_id COLLATE "C") DESC
      LIMIT $5`;
    values = baseValues;
  }

  // Single lock-free statement: capability gate, document head, history head
  // sequence, bounded block page, and annotations all read one MVCC snapshot
  // so callers can run it as a placed single_read with automatic origin-disconnect
  // recovery and no BEGIN/COMMIT round trips (XMATRIX-HUB-J4).
  const rows = await queryAuthorizedDocumentRead(tx, {
    name: queryName,
    extraCtes: `,
      doc_head AS MATERIALIZED (
        SELECT doc.storage_mode, doc.content_revision, doc.cutover_revision,
          COALESCE((
            SELECT MAX(b.legacy_sequence)
            FROM data.channel_document_blocks b
            WHERE b.space_id = $1 AND b.channel_id = $2 AND b.legacy_sequence IS NOT NULL
          ), 0) AS history_head_sequence
        FROM data.channel_documents doc
        WHERE EXISTS (SELECT 1 FROM authorized_channel)
          AND doc.space_id = $1 AND doc.channel_id = $2
        LIMIT 1
      )`,
    select: `head.storage_mode AS __doc_storage_mode,
        head.content_revision AS __doc_content_revision,
        head.cutover_revision AS __doc_cutover_revision,
        head.history_head_sequence AS __doc_history_head_sequence,
        ab.*`,
    from: `LEFT JOIN doc_head head ON auth.authorized
      LEFT JOIN LATERAL (
        SELECT b.*, (
          SELECT jsonb_agg(jsonb_build_object('id', a.annotation_id, 'version', a.version,
            'namespace', a.namespace, 'payload', a.payload_json) ORDER BY a.created_at, a.annotation_id)
          FROM data.message_annotations a
          WHERE a.space_id = b.space_id AND a.channel_id = b.channel_id
            AND a.message_id = b.block_id AND a.namespace = 'xmatrix.doc_comment.v1'
        ) AS annotations
        FROM (${blockSql}) b
      ) ab ON auth.authorized AND head.storage_mode = 'document'`,
    orderBy: `${input.beforeSequence !== undefined ? "ab.legacy_sequence" : 'ab.position COLLATE "C"'} ${forward ? "ASC" : "DESC"} NULLS LAST,
        ab.block_id COLLATE "C" ${forward ? "ASC" : "DESC"} NULLS LAST`,
    values,
    maxRows: fetchLimit,
  });
  const first = rows[0];
  if (!first || first.__doc_storage_mode !== "document") {
    return { storageMode: "hybrid" };
  }
  const blockRows = rows.filter((row) => row.block_id !== null && row.block_id !== undefined);
  const hasMore = blockRows.length >= fetchLimit;
  const pageRows = hasMore ? blockRows.slice(0, fetchLimit - 1) : blockRows;
  const ordered = forward ? pageRows : [...pageRows].reverse();
  return {
    storageMode: "document",
    contentRevision: Number(first.__doc_content_revision ?? 0),
    cutoverRevision: first.__doc_cutover_revision !== null && first.__doc_cutover_revision !== undefined
      ? Number(first.__doc_cutover_revision)
      : null,
    historyHeadSequence: Number(first.__doc_history_head_sequence ?? 0),
    hasMore,
    blocks: ordered.map(mapDocumentBlockRow),
  };
}

/**
 * Resolves a legacy `#doc:<blockId>` or `#<seq>` link strictly from
 * `data.channel_document_blocks` under `channelCapabilityCte("message_content_read")`
 * in one lock-free statement suitable for `single_read`.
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
  const bySeq = input.blockId === undefined && input.legacySequence !== undefined;
  const rows = await queryAuthorizedDocumentRead(tx, {
    name: bySeq ? "channel_document_legacy_seq_resolve_v2" : "channel_document_legacy_id_resolve_v2",
    select: "b.*",
    from: `LEFT JOIN LATERAL (
        SELECT * FROM data.channel_document_blocks
        WHERE space_id = $1 AND channel_id = $2
          AND ${bySeq ? "legacy_sequence = $5" : "block_id = $5"}
        LIMIT 1
      ) b ON auth.authorized`,
    values: [
      input.spaceId,
      input.channelId,
      input.principal.kind,
      input.principal.id,
      bySeq ? input.legacySequence : input.blockId,
    ],
    maxRows: 1,
  });
  return rows[0]?.block_id ? mapDocumentBlockRow(rows[0]) : null;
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
    name: "document_comment_delete_source_v2",
    text: `DELETE FROM data.document_comments
      WHERE space_id=$1 AND channel_id=$2 AND comment_id=$3 AND author_user_id=$4
        AND version=$5 AND (cross_source OR payload_json->>'anchorKind'='document') RETURNING comment_id`,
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
    readonly native?: boolean;
    readonly ignoreExisting?: boolean;
    readonly now: string;
  },
): Promise<StoredDocumentCommentRow> {
  const uniquePages = [...new Set(input.restrictedPageIds)];
  if (input.expectedVersion === 0) {
    const ignoreExisting = input.ignoreExisting === true;
    const inserted = await tx.query<QueryResultRow>({
      name: ignoreExisting ? "document_comment_insert_idempotent_v1" : "document_comment_insert_v1",
      text: `INSERT INTO data.document_comments
        (space_id, comment_id, channel_id, anchor_block_id, end_block_id, cross_source,
         source_spans_json, restricted_page_ids, payload_json, status,
         author_user_id, author_label, version, created_at, updated_at)
        VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, $8::text[], $9::jsonb, $10, $11, $12, 1, $13, $13)
        ${ignoreExisting ? "ON CONFLICT (space_id, comment_id) DO NOTHING" : ""}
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
        JSON.stringify(input.native ? { ...input.payload, anchorKind: "document" } : input.payload),
        input.payload.status,
        input.authorUserId,
        input.authorLabel,
        input.now,
      ],
      maxRows: 1,
    });
    if (inserted[0]) return mapDocumentCommentRow(inserted[0]);
    const existing = await readChannelDocumentCommentInTx(tx, {
      spaceId: input.spaceId,
      channelId: input.channelId,
      commentId: input.commentId,
    });
    if (existing) return existing;
    throw new MessageAuthorityError("comment_not_found", 404, "Document comment could not be persisted.");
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
      JSON.stringify(input.native ? { ...input.payload, anchorKind: "document" } : input.payload),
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

/**
 * Mirrors a legacy single-source `xmatrix.doc_comment.v1` annotation mutation
 * into `data.document_comments` without risking version-number divergence.
 */
export async function mirrorLegacyDocumentCommentInTx(
  tx: DatabaseTransaction,
  input: {
    readonly spaceId: string;
    readonly channelId: string;
    readonly commentId: string;
    readonly anchorBlockId: string;
    readonly endBlockId: string;
    readonly payload: Record<string, unknown>;
    readonly status: "open" | "resolving" | "resolved";
    readonly authorUserId: string;
    readonly authorLabel: string;
    readonly version: number;
    readonly now: string;
  },
): Promise<void> {
  await tx.query({
    name: "document_comment_mirror_legacy_v1",
    text: `INSERT INTO data.document_comments
      (space_id, comment_id, channel_id, anchor_block_id, end_block_id, cross_source,
       source_spans_json, restricted_page_ids, payload_json, status,
       author_user_id, author_label, version, created_at, updated_at)
      VALUES ($1, $3, $2, $4, $5, FALSE, '[]'::jsonb, ARRAY[]::text[], $6::jsonb, $7, $8, $9, $10, $11, $11)
      ON CONFLICT (space_id, comment_id) DO UPDATE SET
        anchor_block_id = EXCLUDED.anchor_block_id,
        end_block_id = EXCLUDED.end_block_id,
        payload_json = EXCLUDED.payload_json,
        status = EXCLUDED.status,
        version = GREATEST(data.document_comments.version, EXCLUDED.version),
        updated_at = GREATEST(data.document_comments.updated_at, EXCLUDED.updated_at)
      WHERE NOT data.document_comments.cross_source AND data.document_comments.channel_id = EXCLUDED.channel_id`,
    values: [
      input.spaceId,
      input.channelId,
      input.commentId,
      input.anchorBlockId,
      input.endBlockId,
      JSON.stringify(input.payload),
      input.status,
      input.authorUserId,
      input.authorLabel,
      Math.max(1, input.version),
      input.now,
    ],
    maxRows: 0,
  });
}

export async function listChannelDocumentCommentsInTx(
  tx: DatabaseTransaction,
  input: {
    readonly spaceId: string;
    readonly channelId: string;
    readonly includeResolved?: boolean;
    readonly nativeOnly?: boolean;
  },
): Promise<StoredDocumentCommentRow[]> {
  const comments: StoredDocumentCommentRow[] = [];
  // Keep the database timestamp's full precision at the page boundary.
  let cursor: readonly [string, string] | undefined;
  for (;;) {
    const rows: readonly QueryResultRow[] = await tx.query<QueryResultRow>({
      name: "document_comments_list_v3",
      text: `SELECT *, created_at::text AS cursor_at FROM data.document_comments
        WHERE space_id = $1 AND channel_id = $2 AND ($3 OR status <> 'resolved')
          AND (NOT $4 OR cross_source OR payload_json->>'anchorKind'='document')
          AND (created_at, comment_id) > ($5::timestamptz, $6::text)
        ORDER BY created_at ASC, comment_id ASC LIMIT 500`,
      values: [input.spaceId, input.channelId, Boolean(input.includeResolved), Boolean(input.nativeOnly),
        cursor?.[0] ?? "-infinity", cursor?.[1] ?? ""],
      maxRows: 500,
    });
    comments.push(...rows.map(mapDocumentCommentRow));
    if (rows.length < 500) return comments;
    const last = rows[rows.length - 1]!;
    cursor = [String(last.cursor_at), String(last.comment_id)];
  }
}

export async function readChannelDocumentCommentInTx(
  tx: DatabaseTransaction,
  input: {
    readonly spaceId: string;
    readonly channelId: string;
    readonly commentId: string;
    readonly forUpdate?: boolean;
  },
): Promise<StoredDocumentCommentRow | null> {
  const rows = await tx.query<QueryResultRow>({
    name: input.forUpdate ? "document_comment_lock_one_v1" : "document_comment_read_one_v1",
    text: `SELECT * FROM data.document_comments
      WHERE space_id = $1 AND channel_id = $2 AND comment_id = $3
      LIMIT 1${input.forUpdate ? " FOR UPDATE" : ""}`,
    values: [input.spaceId, input.channelId, input.commentId],
    maxRows: 1,
  });
  return rows[0] ? mapDocumentCommentRow(rows[0]) : null;
}

export async function readAuthorizedChannelDocumentCommentInTx(
  tx: DatabaseTransaction,
  input: {
    readonly spaceId: string;
    readonly channelId: string;
    readonly principal: ChannelPrincipal;
    readonly commentId: string;
  },
): Promise<StoredDocumentCommentRow | null> {
  const rows = await queryAuthorizedDocumentRead(tx, {
    name: "document_comment_read_authorized_v1",
    select: "c.*",
    from: `LEFT JOIN LATERAL (
        SELECT * FROM data.document_comments
        WHERE space_id = $1 AND channel_id = $2 AND comment_id = $5
        LIMIT 1
      ) c ON auth.authorized`,
    values: [input.spaceId, input.channelId, input.principal.kind, input.principal.id, input.commentId],
    maxRows: 1,
  });
  return rows[0]?.comment_id ? mapDocumentCommentRow(rows[0]) : null;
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
    name: "document_block_attachments_update_json_v2",
    text: `WITH updated_msg AS (
      UPDATE data.messages
      SET attachments_json = $4::jsonb
      WHERE space_id = $1 AND channel_id = $2 AND message_id = $3 AND container_kind = 'channel'
      RETURNING message_id
    )
    UPDATE data.channel_document_blocks
    SET attachments_json = $4::jsonb
    WHERE space_id = $1 AND channel_id = $2 AND block_id = $3
      AND EXISTS (SELECT 1 FROM updated_msg)`,
    values: [input.spaceId, input.channelId, input.messageId, JSON.stringify(input.attachments)],
    maxRows: 0,
  });
}

/** Only lock comments anchored in the edited window. Never serialize their discussion into a block. */
export async function lockFlowCommentAnchorsInTx(tx: DatabaseTransaction, input: {
  spaceId: string; channelId: string; blockIds: readonly string[];
}) {
  const rows: QueryResultRow[] = [];
  for (;;) {
    const batch: readonly QueryResultRow[] = await tx.query<QueryResultRow>({
      name: "document_flow_comment_lock_v3",
      text: `SELECT comment_id, anchor_block_id, version, payload_json
        FROM data.document_comments WHERE space_id=$1 AND channel_id=$2
          AND NOT cross_source AND payload_json->>'anchorKind'='document'
          AND (anchor_block_id=ANY($3::text[]) OR end_block_id=ANY($3::text[]))
          AND comment_id > $4
        ORDER BY comment_id LIMIT 500 FOR UPDATE`,
      values: [input.spaceId, input.channelId, input.blockIds, rows.at(-1)?.comment_id ?? ""], maxRows: 500,
    });
    rows.push(...batch);
    if (batch.length < 500) break;
  }
  return rows.map(row => ({
    id: String(row.comment_id), chunkId: String(row.anchor_block_id), version: Number(row.version),
    payload: row.payload_json as ChannelDocumentCommentPayload,
  }));
}

export async function moveFlowCommentAnchorInTx(tx: DatabaseTransaction, input: {
  spaceId: string; channelId: string; now: string;
  change: import("./message-comment-reanchor.js").DocumentCommentMove;
}) {
  const { change } = input;
  const updated = await tx.query({
    name: "document_flow_comment_move_v1",
    text: `UPDATE data.document_comments SET anchor_block_id=$4, end_block_id=$5,
      payload_json=(payload_json - 'endChunkId' - 'endCharOffset' - 'passage') || $6::jsonb,
      version=version+1, updated_at=GREATEST(updated_at,$7::timestamptz)
      WHERE space_id=$1 AND channel_id=$2 AND comment_id=$3 AND version=$8
        AND NOT cross_source AND payload_json->>'anchorKind'='document' RETURNING comment_id`,
    values: [input.spaceId, input.channelId, change.id, change.blockId, change.anchor.endChunkId ?? change.blockId,
      JSON.stringify(change.anchor), input.now, change.expectedVersion], maxRows: 1,
  });
  if (!updated.length) throw new MessageAuthorityError("revision_conflict", 409, "Document comment changed during edit.");
}

/** Moves multiple locked document comment anchors in one round trip. */
export async function moveFlowCommentAnchorsInTx(tx: DatabaseTransaction, input: {
  spaceId: string; channelId: string; now: string;
  changes: readonly import("./message-comment-reanchor.js").DocumentCommentMove[];
}) {
  if (!input.changes.length) return;
  if (input.changes.length === 1) {
    await moveFlowCommentAnchorInTx(tx, {
      spaceId: input.spaceId, channelId: input.channelId, now: input.now, change: input.changes[0]!,
    });
    return;
  }
  const commentIds = input.changes.map(c => c.id);
  const blockIds = input.changes.map(c => c.blockId);
  const endBlockIds = input.changes.map(c => c.anchor.endChunkId ?? c.blockId);
  const anchorJsons = input.changes.map(c => JSON.stringify(c.anchor));
  const expectedVersions = input.changes.map(c => c.expectedVersion);
  const updated = await tx.query({
    name: "document_flow_comment_move_batch_v1",
    text: `WITH input_rows AS (
      SELECT comment_id, block_id, end_block_id, anchor_json, expected_version
      FROM unnest($3::text[], $4::text[], $5::text[], $6::jsonb[], $7::int[])
        AS t(comment_id, block_id, end_block_id, anchor_json, expected_version)
    )
    UPDATE data.document_comments c
    SET anchor_block_id = i.block_id,
        end_block_id = i.end_block_id,
        payload_json = (c.payload_json - 'endChunkId' - 'endCharOffset' - 'passage') || i.anchor_json,
        version = c.version + 1,
        updated_at = GREATEST(c.updated_at, $8::timestamptz)
    FROM input_rows i
    WHERE c.space_id = $1 AND c.channel_id = $2
      AND c.comment_id = i.comment_id
      AND c.version = i.expected_version
      AND NOT c.cross_source
      AND c.payload_json->>'anchorKind' = 'document'
    RETURNING c.comment_id`,
    values: [input.spaceId, input.channelId, commentIds, blockIds, endBlockIds, anchorJsons, expectedVersions, input.now],
    maxRows: input.changes.length,
  });
  if (updated.length !== input.changes.length) {
    throw new MessageAuthorityError("revision_conflict", 409, "Document comment changed during edit.");
  }
}
