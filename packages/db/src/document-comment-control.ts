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
import { MESSAGE_HISTORY_COLUMNS } from "./message-history-query.js";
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
    name: "channel_document_block_upsert_v3",
    text: `INSERT INTO data.channel_document_blocks
      (space_id, channel_id, block_id, position, legacy_sequence, block_kind, body, entity_version,
       author_kind, author_id, attachments_json, metadata_json, media_refs_json, archived_at, created_at, updated_at)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11::jsonb, $12::jsonb, $13::jsonb, $14, $15, $15)
      ON CONFLICT (space_id, channel_id, block_id) DO UPDATE SET
        position = EXCLUDED.position,
        legacy_sequence = COALESCE(EXCLUDED.legacy_sequence, data.channel_document_blocks.legacy_sequence),
        block_kind = EXCLUDED.block_kind,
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
    ],
    maxRows: 0,
  });
}

const CUTOVER_SCAN_BATCH = 500;
const CUTOVER_EFF_POS_SQL = `(COALESCE(position, lpad(timeline_sequence::text, 19, '0')) COLLATE "C")`;

async function scanKeysetQuery<TRow extends QueryResultRow>(
  tx: DatabaseTransaction,
  spec: {
    readonly spaceId: string;
    readonly channelId: string;
    readonly firstName: string;
    readonly nextName: string;
    readonly firstSql: string;
    readonly nextSql: string;
    readonly cursorOf: (item: TRow) => { readonly pos: string; readonly id: string };
  },
): Promise<TRow[]> {
  const all: TRow[] = [];
  let cursor: { readonly pos: string; readonly id: string } | null = null;
  for (;;) {
    const batch = await tx.query<TRow>({
      name: cursor === null ? spec.firstName : spec.nextName,
      text: cursor === null ? spec.firstSql : spec.nextSql,
      values: cursor === null
        ? [spec.spaceId, spec.channelId, CUTOVER_SCAN_BATCH]
        : [spec.spaceId, spec.channelId, CUTOVER_SCAN_BATCH, cursor.pos, cursor.id],
      maxRows: CUTOVER_SCAN_BATCH,
    });
    if (batch.length === 0) break;
    all.push(...batch);
    if (batch.length < CUTOVER_SCAN_BATCH) break;
    cursor = spec.cursorOf(batch[batch.length - 1]!);
  }
  return all;
}

/**
 * Acquires exclusive channel, content-revision, and move locks inside the caller's
 * transaction, then reads EVERY non-deleted legacy row from `data.messages` in
 * canonical `(position COLLATE "C", message_id COLLATE "C")` order under `FOR SHARE`
 * so zero concurrent writes can race between reading, backfilling, and switching
 * `storage_mode` to `'document'`.
 */
export async function lockAndReadLegacyChannelMessagesForCutoverInTx(
  tx: DatabaseTransaction,
  input: {
    readonly spaceId: string;
    readonly channelId: string;
    readonly principal: ChannelPrincipal;
    readonly now: string;
  },
): Promise<{
  readonly contentRevision: number;
  readonly rows: readonly Record<string, unknown>[];
}> {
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
  const contentRevision = Number(counterRows[0]?.content_revision ?? 0);

  const rawRows = await scanKeysetQuery<MessageRow>(tx, {
    spaceId: input.spaceId,
    channelId: input.channelId,
    firstName: "channel_document_cutover_scan_first_v1",
    nextName: "channel_document_cutover_scan_next_v1",
    firstSql: `SELECT ${MESSAGE_HISTORY_COLUMNS}, moved_at
       FROM data.messages
       WHERE space_id = $1 AND channel_id = $2 AND deleted_at IS NULL
       ORDER BY ${CUTOVER_EFF_POS_SQL} ASC, (message_id COLLATE "C") ASC
       LIMIT $3
       FOR SHARE`,
    nextSql: `SELECT ${MESSAGE_HISTORY_COLUMNS}, moved_at
       FROM data.messages
       WHERE space_id = $1 AND channel_id = $2 AND deleted_at IS NULL
         AND (${CUTOVER_EFF_POS_SQL}, message_id COLLATE "C") > ($4::text COLLATE "C", $5::text COLLATE "C")
       ORDER BY ${CUTOVER_EFF_POS_SQL} ASC, (message_id COLLATE "C") ASC
       LIMIT $3
       FOR SHARE`,
    cursorOf: (last) => ({
      pos: last.position ? String(last.position) : String(last.timeline_sequence).padStart(19, "0"),
      id: String(last.message_id),
    }),
  });

  await hydrateHistoryAttachmentVersions(tx, input.spaceId, input.channelId, rawRows);
  const iso = (value: Date | string | null | undefined): string | null =>
    value === null || value === undefined ? null : storedIso(value);
  const serialized = rawRows.map((row) => serializeMessageRow(row, iso));
  return { contentRevision, rows: serialized };
}

/**
 * Atomically backfills a channel's complete block set into `data.channel_document_blocks`,
 * archives any stale orphaned block rows, switches `data.channel_documents.storage_mode`
 * to `'document'` at `contentRevision`, and reads back EVERY active block in canonical
 * `(position COLLATE "C", block_id COLLATE "C")` order inside the SAME transaction so
 * the caller verifies 100% full-document parity before committing (no 200-block limit).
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
): Promise<{
  readonly backfilledCount: number;
  readonly cutoverRevision: number;
  readonly verifiedBlocks: readonly StoredChannelDocumentBlockRow[];
}> {
  const activeBlockIds = input.blocks.filter(b => b.archivedAt === null).map(b => b.blockId);
  // Bound both statement count and payload size on the first writable open.
  // The serialized rows here are the same snapshots checked before commit.
  for (let i = 0; i < input.blocks.length; i += CUTOVER_SCAN_BATCH) {
    await tx.query({
      name: "channel_document_cutover_backfill_v1",
      text: `INSERT INTO data.channel_document_blocks (
          space_id, channel_id, block_id, position, legacy_sequence, block_kind, body, entity_version,
          author_kind, author_id, attachments_json, metadata_json, media_refs_json, archived_at, created_at, updated_at)
        SELECT $1, $2, b->>'blockId', b->>'position', (b->>'legacySequence')::bigint,
          COALESCE(b->>'blockKind','prose'), COALESCE(b->>'body',''), (b->>'entityVersion')::bigint,
          b->>'authorKind', b->>'authorId', COALESCE(b->'attachments','[]'), COALESCE(b->'metadata','{}'),
          COALESCE(b->'mediaRefs','[]'), (b->>'archivedAt')::timestamptz, $3, $3
        FROM jsonb_array_elements($4::jsonb) AS b
        ON CONFLICT (space_id, channel_id, block_id) DO UPDATE SET
          position=EXCLUDED.position, legacy_sequence=EXCLUDED.legacy_sequence, block_kind=EXCLUDED.block_kind,
          body=EXCLUDED.body, entity_version=EXCLUDED.entity_version, author_kind=EXCLUDED.author_kind,
          author_id=EXCLUDED.author_id, attachments_json=EXCLUDED.attachments_json, metadata_json=EXCLUDED.metadata_json,
          media_refs_json=EXCLUDED.media_refs_json, archived_at=EXCLUDED.archived_at,
          updated_at=GREATEST(data.channel_document_blocks.updated_at, EXCLUDED.updated_at)`,
      values: [input.spaceId, input.channelId, input.now, JSON.stringify(input.blocks.slice(i, i + CUTOVER_SCAN_BATCH))],
      maxRows: 0,
    });
  }
  await tx.query({
    name: "channel_document_cutover_archive_orphans_v1",
    text: `UPDATE data.channel_document_blocks
      SET archived_at = COALESCE(archived_at, $3),
          updated_at = GREATEST(updated_at, $3)
      WHERE space_id = $1 AND channel_id = $2 AND archived_at IS NULL
        AND NOT (block_id = ANY($4::text[]))`,
    values: [input.spaceId, input.channelId, input.now, activeBlockIds],
    maxRows: 0,
  });
  const headRows = await tx.query<QueryResultRow>({
    name: "channel_document_cutover_v2",
    text: `INSERT INTO data.channel_documents
      (space_id, channel_id, content_revision, storage_mode, cutover_revision, cutover_at, updated_at)
      VALUES ($1, $2, $3, 'document', $3, $4, $4)
      ON CONFLICT (space_id, channel_id) DO UPDATE SET
        content_revision = GREATEST(data.channel_documents.content_revision, EXCLUDED.content_revision),
        storage_mode = 'document',
        cutover_revision = COALESCE(data.channel_documents.cutover_revision, EXCLUDED.cutover_revision),
        cutover_at = COALESCE(data.channel_documents.cutover_at, EXCLUDED.cutover_at),
        updated_at = GREATEST(data.channel_documents.updated_at, EXCLUDED.updated_at)
      RETURNING storage_mode, content_revision`,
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

  const verifiedBlockRows = await scanKeysetQuery<QueryResultRow>(tx, {
    spaceId: input.spaceId,
    channelId: input.channelId,
    firstName: "channel_document_cutover_verify_first_v1",
    nextName: "channel_document_cutover_verify_next_v1",
    firstSql: `SELECT * FROM data.channel_document_blocks
       WHERE space_id = $1 AND channel_id = $2 AND archived_at IS NULL
       ORDER BY (position COLLATE "C") ASC, (block_id COLLATE "C") ASC
       LIMIT $3`,
    nextSql: `SELECT * FROM data.channel_document_blocks
       WHERE space_id = $1 AND channel_id = $2 AND archived_at IS NULL
         AND (position COLLATE "C", block_id COLLATE "C") > ($4::text COLLATE "C", $5::text COLLATE "C")
       ORDER BY (position COLLATE "C") ASC, (block_id COLLATE "C") ASC
       LIMIT $3`,
    cursorOf: (last) => ({ pos: String(last.position), id: String(last.block_id) }),
  });
  const verifiedBlocks = verifiedBlockRows.map(mapDocumentBlockRow);

  return {
    backfilledCount: input.blocks.length,
    cutoverRevision: input.contentRevision,
    verifiedBlocks,
  };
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
  const rows = await tx.query<QueryResultRow>({
    name: queryName,
    text: `WITH read_input AS (
        SELECT $1::text AS space_id, $2::text AS channel_id, $3::text AS principal_kind, $4::text AS principal_id
      ), ${channelCapabilityCte({ capability: "message_content_read", inputCte: "read_input" })},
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
      )
      SELECT
        auth.authorized AS __doc_authorized,
        head.storage_mode AS __doc_storage_mode,
        head.content_revision AS __doc_content_revision,
        head.cutover_revision AS __doc_cutover_revision,
        head.history_head_sequence AS __doc_history_head_sequence,
        ab.*
      FROM (SELECT EXISTS (SELECT 1 FROM authorized_channel) AS authorized) auth
      LEFT JOIN doc_head head ON auth.authorized
      LEFT JOIN LATERAL (
        SELECT b.*, (
          SELECT jsonb_agg(jsonb_build_object('id', a.annotation_id, 'version', a.version,
            'namespace', a.namespace, 'payload', a.payload_json) ORDER BY a.created_at, a.annotation_id)
          FROM data.message_annotations a
          WHERE a.space_id = b.space_id AND a.channel_id = b.channel_id
            AND a.message_id = b.block_id AND a.namespace = 'xmatrix.doc_comment.v1'
        ) AS annotations
        FROM (${blockSql}) b
      ) ab ON auth.authorized AND head.storage_mode = 'document'
      ORDER BY ${input.beforeSequence !== undefined ? "ab.legacy_sequence" : 'ab.position COLLATE "C"'} ${forward ? "ASC" : "DESC"} NULLS LAST,
        ab.block_id COLLATE "C" ${forward ? "ASC" : "DESC"} NULLS LAST`,
    values,
    maxRows: fetchLimit,
  });
  const first = rows[0];
  requireAuthorizedChannel(
    first?.__doc_authorized === true,
    (f) => new MessageAuthorityError(f.code, f.status, f.message),
  );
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
  const rows = await tx.query<QueryResultRow>({
    name: bySeq ? "channel_document_legacy_seq_resolve_v2" : "channel_document_legacy_id_resolve_v2",
    text: `WITH read_input AS (
        SELECT $1::text AS space_id, $2::text AS channel_id, $3::text AS principal_kind, $4::text AS principal_id
      ), ${channelCapabilityCte({ capability: "message_content_read", inputCte: "read_input" })}
      SELECT auth.authorized AS __doc_authorized, b.*
      FROM (SELECT EXISTS (SELECT 1 FROM authorized_channel) AS authorized) auth
      LEFT JOIN LATERAL (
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
  const first = rows[0];
  requireAuthorizedChannel(
    first?.__doc_authorized === true,
    (f) => new MessageAuthorityError(f.code, f.status, f.message),
  );
  return first?.block_id ? mapDocumentBlockRow(first) : null;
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

export async function readAuthorizedChannelDocumentCommentInTx(
  tx: DatabaseTransaction,
  input: {
    readonly spaceId: string;
    readonly channelId: string;
    readonly principal: ChannelPrincipal;
    readonly commentId: string;
  },
): Promise<StoredDocumentCommentRow | null> {
  const rows = await tx.query<QueryResultRow>({
    name: "document_comment_read_authorized_v1",
    text: `WITH read_input AS (
        SELECT $1::text AS space_id, $2::text AS channel_id, $3::text AS principal_kind, $4::text AS principal_id
      ), ${channelCapabilityCte({ capability: "message_content_read", inputCte: "read_input" })}
      SELECT auth.authorized AS __doc_authorized, c.*
      FROM (SELECT EXISTS (SELECT 1 FROM authorized_channel) AS authorized) auth
      LEFT JOIN LATERAL (
        SELECT * FROM data.document_comments
        WHERE space_id = $1 AND channel_id = $2 AND comment_id = $5
        LIMIT 1
      ) c ON auth.authorized`,
    values: [input.spaceId, input.channelId, input.principal.kind, input.principal.id, input.commentId],
    maxRows: 1,
  });
  const first = rows[0];
  requireAuthorizedChannel(
    first?.__doc_authorized === true,
    (f) => new MessageAuthorityError(f.code, f.status, f.message),
  );
  return first?.comment_id ? mapDocumentCommentRow(first) : null;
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

/** Only lock comments anchored in the edited window. Never serialize their discussion into a block. */
export async function lockFlowCommentAnchorsInTx(tx: DatabaseTransaction, input: {
  spaceId: string; channelId: string; blockIds: readonly string[];
}) {
  const rows: QueryResultRow[] = [];
  for (;;) {
    const batch: readonly QueryResultRow[] = await tx.query<QueryResultRow>({
      name: "document_flow_comment_lock_v2",
      text: `SELECT comment_id, anchor_block_id, version, payload_json
        FROM data.document_comments WHERE space_id=$1 AND channel_id=$2
          AND NOT cross_source AND payload_json->>'anchorKind'='document'
          AND anchor_block_id=ANY($3::text[]) AND comment_id > $4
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
      payload_json=(payload_json - 'endChunkId' - 'endCharOffset') || $6::jsonb,
      version=version+1, updated_at=GREATEST(updated_at,$7::timestamptz)
      WHERE space_id=$1 AND channel_id=$2 AND comment_id=$3 AND version=$8
        AND NOT cross_source AND payload_json->>'anchorKind'='document' RETURNING comment_id`,
    values: [input.spaceId, input.channelId, change.id, change.blockId, change.anchor.endChunkId ?? change.blockId,
      JSON.stringify(change.anchor), input.now, change.expectedVersion], maxRows: 1,
  });
  if (!updated.length) throw new MessageAuthorityError("revision_conflict", 409, "Document comment changed during edit.");
}
