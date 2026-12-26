import { passageTransition, type DocumentCrdt } from "./document-crdt.js";
import type { QueryResultRow } from "pg";
import {
  CHANNEL_DOCUMENT_COMMENT_NAMESPACE,
  parseChannelDocumentCommentPayload, createCommentTransform,
} from "@xmatrix/protocol";
import type { AuthorityDatabase, DatabaseTransaction } from "./contracts.js";
import { lockChannelLifecycle } from "./channel-capability-policy.js";
import { databaseRequestContext } from "./context.js";
import type { PreparedPostgresMessageRecord } from "./message-control.js";
import { MessageAuthorityError } from "./message-authority-error.js";
import { runMessageEditRowUpdate } from "./message-document-patch.js";
import { normalizeMessageCreateEvent } from "./message-maintenance-sql.js";
import { bumpChannelContentRevision } from "./message-move.js";
import { storedMessagePreview } from "./message-preview.js";
import { MESSAGE_ROW_SELECT_COLUMNS_ALIASED, serializeMessageRow, type MessageRow } from "./message-row.js";
import { writeOutbox } from "./outbox.js";
import { PostgresSpacePlacementDirectory } from "./placement.js";

const MAX_INLINE_COMMENT_CANDIDATES = 200;
const MAX_DOC_COMMENT_ANNOTATIONS = 200;

export type InlineCommentCandidate = ReturnType<typeof mapCandidate>;

function isoString(value: Date | string): string {
  return (value instanceof Date ? value : new Date(value)).toISOString();
}

function mapCandidate(row: MessageRow) {
  // The scan excludes rows without a stored payload.
  return { ...serializeMessageRow(row, date => date === null ? null : isoString(date)),
    messageId: row.message_id, entityVersion: Number(row.entity_version), payloadBundleBase64: row.payload_bundle_base64! };
}

async function runInPlacedSpaceTransaction<T>(
  database: AuthorityDatabase,
  requestId: string,
  operation: string,
  spaceId: string,
  work: (tx: DatabaseTransaction) => Promise<T>,
  statement?: "single_read",
): Promise<T> {
  const placement = await new PostgresSpacePlacementDirectory(database).resolve(
    { requestId, operation: `${operation}.placement` },
    spaceId,
  );
  const ctx = databaseRequestContext({
    requestId,
    operation,
    placement: { spaceId, shardId: placement.shardId, placementEpoch: placement.placementEpoch },
    ...(statement ? { statement } : {}),
  });
  return database.transaction(ctx, work);
}

/**
 * Lists non-deleted, non-recalled messages placed under `targetMessageId` (or
 * as siblings under `targetParentMessageId`) using `messages_channel_parent_idx`
 * so Hub can re-anchor open ` ```comment ` blocks after editing the target.
 */
export async function listTargetInlineCommentCandidates(
  database: AuthorityDatabase,
  input: {
    readonly requestId: string;
    readonly spaceId: string;
    readonly channelId: string;
    readonly targetMessageId: string;
    readonly targetParentMessageId?: string | null;
  },
): Promise<InlineCommentCandidate[]> {
  return runInPlacedSpaceTransaction(
    database,
    input.requestId,
    "message.comment_reanchor_scan",
    input.spaceId,
    async (tx) => {
      const parentId = input.targetParentMessageId?.trim() || null;
      const rows = await tx.query<MessageRow>({
        name: "message_inline_comment_candidates_v2",
        text: `SELECT ${MESSAGE_ROW_SELECT_COLUMNS_ALIASED}
          FROM data.messages m
          WHERE m.space_id = $1 AND m.channel_id = $2
            AND m.container_kind = 'channel'
            AND m.recalled_at IS NULL AND m.deleted_at IS NULL
            AND m.payload_bundle_base64 IS NOT NULL
            AND m.message_id <> $3
            AND (m.parent_message_id = $3 OR ($4::text IS NOT NULL AND m.parent_message_id = $4))
          ORDER BY m.timeline_sequence ASC
          LIMIT ${MAX_INLINE_COMMENT_CANDIDATES}`,
        values: [input.spaceId, input.channelId, input.targetMessageId, parentId],
        maxRows: MAX_INLINE_COMMENT_CANDIDATES,
      });
      return rows.map(mapCandidate);
    },
    "single_read",
  );
}

export interface ReanchorInlineCommentMessageResult {
  readonly updated: boolean;
  readonly entityVersion?: number;
  readonly editedAt?: string;
}

/**
 * System-level anchor metadata update for a ` ```comment ` message row whose
 * target block was edited. Optimistically checks `expectedVersion`, preserves
 * authorship, never wakes agents, and writes the standard message mutation
 * ledger + outbox row so live subscribers stay strictly consistent.
 */
export async function updateInlineCommentAnchorMessage(
  database: AuthorityDatabase,
  input: {
    readonly requestId: string;
    readonly spaceId: string;
    readonly channelId: string;
    readonly messageId: string;
    readonly expectedVersion: number;
    readonly prepared: PreparedPostgresMessageRecord;
    readonly editedAt: string;
  },
): Promise<ReanchorInlineCommentMessageResult> {
  return runInPlacedSpaceTransaction(
    database,
    input.requestId,
    "message.comment_reanchor_update",
    input.spaceId,
    async (tx) => {
    await lockChannelLifecycle(tx, { channelId: input.channelId, capability: "message_active_command" });
    const locked = (await tx.query<QueryResultRow & {
      entity_version: string | number;
      timeline_sequence: string | number;
      recalled_at: Date | string | null;
      deleted_at: Date | string | null;
    }>({
      name: "message_inline_comment_reanchor_lock_v2",
      text: `SELECT entity_version, timeline_sequence, recalled_at, deleted_at
        FROM data.messages
        WHERE space_id = $1 AND channel_id = $2 AND message_id = $3
          AND COALESCE(container_kind, 'channel') = 'channel'
        FOR UPDATE`,
      values: [input.spaceId, input.channelId, input.messageId],
      maxRows: 1,
    }))[0];
    if (
      !locked
      || locked.recalled_at !== null
      || locked.deleted_at !== null
      || Number(locked.entity_version) !== input.expectedVersion
    ) {
      return { updated: false };
    }
    const entityVersion = input.expectedVersion + 1;
    const ok = await runMessageEditRowUpdate(tx, {
      spaceId: input.spaceId,
      channelId: input.channelId,
      messageId: input.messageId,
      expectedVersion: input.expectedVersion,
      entityVersion,
      bodyHash: input.prepared.bodyHash,
      senderSnapshotDigest: input.prepared.senderSnapshotDigest,
      recordDigest: input.prepared.recordDigest,
      now: input.editedAt,
      prepared: input.prepared,
      previewJson: storedMessagePreview(input.prepared.preview),
    });
    if (!ok) return { updated: false };

    const resultPayload = {
      messageId: input.messageId,
      channelId: input.channelId,
      sequence: Number(locked.timeline_sequence),
      entityVersion,
      editedAt: input.editedAt,
      committedAt: input.editedAt,
      bodyHash: input.prepared.bodyHash,
      senderSnapshotDigest: input.prepared.senderSnapshotDigest,
      recordDigest: input.prepared.recordDigest,
    };
    await bumpChannelContentRevision(tx, {
      name: "message_comment_reanchor_revision_v1",
      spaceId: input.spaceId,
      channelId: input.channelId,
      delta: 1,
      now: input.editedAt,
    });
    await normalizeMessageCreateEvent(tx, {
      spaceId: input.spaceId,
      channelId: input.channelId,
      messageId: input.messageId,
    });
    await tx.query({
      name: "message_comment_reanchor_ledger_v1",
      text: `INSERT INTO data.message_mutations
        (space_id, channel_id, message_id, entity_version, mutation_kind, mutation_json,
         actor_kind, actor_id, occurred_at) VALUES ($1,$2,$3,$4,'edit',$5::jsonb,'system','comment-reanchor',$6)`,
      values: [
        input.spaceId,
        input.channelId,
        input.messageId,
        entityVersion,
        JSON.stringify({ recordDigest: input.prepared.recordDigest, wakeMentionScope: null, commentReanchor: true }),
        input.editedAt,
      ],
      maxRows: 0,
    });
    await writeOutbox(tx, {
      name: "message_comment_reanchor_outbox_v1",
      outboxId: `message:${input.spaceId}:${input.messageId}:${entityVersion}`,
      spaceId: input.spaceId,
      topic: "message",
      aggregateKind: "message",
      aggregateId: input.messageId,
      aggregateSequence: entityVersion,
      payload: resultPayload,
      at: input.editedAt,
    });
    return { updated: true, entityVersion, editedAt: input.editedAt };
  });
}

interface DocCommentAnnotationRow extends QueryResultRow {
  annotation_id: string;
  payload_json: Record<string, unknown>;
}

export interface ReanchorDocumentCommentAnnotationsInput {
  readonly document?: DocumentCrdt;
  readonly spaceId: string;
  readonly channelId: string;
  readonly messageId: string;
  readonly previousBody: string;
  readonly nextBody: string;
  readonly now: string;
}

/**
 * Re-anchors all open Phase 2 document comment annotations
 * (`namespace = 'xmatrix.doc_comment.v1'`) attached to `messageId` after its
 * body changed from `previousBody` to `nextBody`.
 */
export async function reanchorDocumentCommentAnnotationsInTx(
  tx: DatabaseTransaction,
  input: ReanchorDocumentCommentAnnotationsInput,
): Promise<number> {
  if (input.previousBody === input.nextBody) return 0;
  const rows = await tx.query<DocCommentAnnotationRow>({
    name: "message_doc_comment_annotations_lock_v1",
    text: `SELECT annotation_id, payload_json
      FROM data.message_annotations
      WHERE space_id = $1 AND channel_id = $2 AND message_id = $3
        AND namespace = $4
      FOR UPDATE`,
    values: [input.spaceId, input.channelId, input.messageId, CHANNEL_DOCUMENT_COMMENT_NAMESPACE],
    maxRows: MAX_DOC_COMMENT_ANNOTATIONS,
  });
  const updatedById = new Map<string, {
    readonly payload: Record<string, unknown>;
    readonly version?: number;
    readonly updatedAt: string;
  }>();
  const project = passageTransition(input);
  const raw = createCommentTransform(input.previousBody, input.nextBody);
  for (const row of rows) {
    const parsed = parseChannelDocumentCommentPayload(row.payload_json);
    if (!parsed || parsed.status === "resolved" || parsed.charEnd === parsed.charStart || parsed.passage?.kind === "detached") continue;
    const range = { start: parsed.charStart, end: parsed.charEnd };
    // Legacy annotation excerpts include surrounding Markdown and use the
    // inline-comment quote encoding. Keep delimiters when both projections
    // describe the same editor interval.
    const legacy = raw(range);
    const moved = input.document ? project(range, row.payload_json.passage as typeof parsed.passage)
      : legacy.range ? { range: legacy.range, passage: undefined } : null;
    const syntax = legacy.range && input.document?.pin(legacy.range);
    const keepSyntax = moved && legacy.range && (!input.document || (syntax && moved.passage &&
      syntax.from === moved.passage.from && syntax.to === moved.passage.to));
    const bounds = keepSyntax ? legacy.range! : moved?.range;
    if (moved?.range.start === range.start && moved.range.end === range.end && !input.document) continue;
    const nextPayload: Record<string, unknown> = !moved || !bounds
      ? { ...row.payload_json, charStart: 0, charEnd: 0, passage: { kind: "detached" } }
      : {
          ...row.payload_json,
          charStart: bounds.start,
          charEnd: bounds.end,
          passage: moved.passage,
          quote: keepSyntax ? legacy.quote ?? parsed.quote : input.nextBody.slice(bounds.start, bounds.end).slice(0, 4000),
        };
    const updatedRows = await tx.query<QueryResultRow & {
      version?: string | number;
      updated_at?: Date | string;
    }>({
      name: "message_doc_comment_annotation_reanchor_v2",
      text: `UPDATE data.message_annotations
        SET payload_json = $4::jsonb, version = version + 1,
            updated_at = GREATEST(updated_at, $5::timestamptz)
        WHERE space_id = $1 AND channel_id = $2 AND annotation_id = $3
        RETURNING version, updated_at`,
      values: [input.spaceId, input.channelId, row.annotation_id, JSON.stringify(nextPayload), input.now],
      maxRows: 1,
    });
    const updatedMeta = updatedRows[0];
    updatedById.set(row.annotation_id, {
      payload: nextPayload,
      ...(updatedMeta?.version !== undefined ? { version: Number(updatedMeta.version) } : {}),
      updatedAt: updatedMeta?.updated_at ? isoString(updatedMeta.updated_at) : input.now,
    });
  }
  if (updatedById.size > 0) {
    const msgRow = (await tx.query<QueryResultRow & { annotations_json: unknown }>( {
      name: "message_doc_comment_annotations_json_lock_v2",
      text: `SELECT annotations_json
        FROM data.messages
        WHERE space_id = $1 AND channel_id = $2 AND message_id = $3
          AND COALESCE(container_kind, 'channel') = 'channel'
        FOR UPDATE`,
      values: [input.spaceId, input.channelId, input.messageId],
      maxRows: 1,
    }))[0];
    if (msgRow && Array.isArray(msgRow.annotations_json)) {
      let collectionChanged = false;
      const nextCollection = msgRow.annotations_json.map((entry) => {
        if (!entry || typeof entry !== "object" || Array.isArray(entry)) return entry;
        const record = entry as Record<string, unknown>;
        const id = typeof record.id === "string" ? record.id : "";
        const next = updatedById.get(id);
        if (!next) return entry;
        collectionChanged = true;
        return {
          ...record,
          payload: next.payload,
          version: next.version ?? (Number(record.version ?? 0) + 1),
          updatedAt: next.updatedAt,
        };
      });
      if (collectionChanged) {
        await writeCommentCollection(tx, input, input.messageId, nextCollection);
      }
    }
    await bumpChannelContentRevision(tx, {
      name: "message_doc_comment_reanchor_revision_v1",
      spaceId: input.spaceId,
      channelId: input.channelId,
      delta: 1,
      now: input.now,
    });
  }
  return updatedById.size;
}

type CommentScope = Pick<ReanchorDocumentCommentAnnotationsInput, "channelId" | "spaceId" | "now">;

async function writeCommentCollection(
  tx: DatabaseTransaction, input: CommentScope, messageId: string, collection: readonly unknown[],
) {
  await tx.query({
    name: "message_doc_comment_annotations_json_sync_v2",
    text: `UPDATE data.messages
      SET annotations_json = $4::jsonb,
          updated_at = GREATEST(created_at, updated_at, $5::timestamptz)
      WHERE space_id = $1 AND channel_id = $2 AND message_id = $3
        AND COALESCE(container_kind, 'channel') = 'channel'`,
    values: [input.spaceId, input.channelId, messageId, JSON.stringify(collection), input.now],
    maxRows: 0,
  });
}

export interface DocumentCommentMove {
  readonly id: string;
  readonly previousBlockId: string;
  readonly blockId: string;
  readonly expectedVersion?: number;
  readonly anchor: {
    readonly passage?: import("@xmatrix/protocol").DocumentPassage;
    readonly charStart: number;
    readonly charEnd: number;
    readonly endChunkId?: string;
    readonly endCharOffset?: number;
    readonly quote: string;
  };
}

/** Commit both endpoints with the text, including threads on a carrier absorbed by a merge. */
export async function moveDocumentCommentsInTx(
  tx: DatabaseTransaction,
  input: CommentScope & { readonly changes: readonly DocumentCommentMove[] },
): Promise<ReadonlyMap<string, readonly Record<string, unknown>[]>> {
  const collections = new Map<string, Record<string, unknown>[]>();
  if (!input.changes.length) return collections;
  const ids = [...new Set(input.changes.flatMap(c => [c.previousBlockId, c.blockId]))];
  const carriers = await tx.query<QueryResultRow & { message_id: string; annotations_json: unknown }>({
    name: "document_comment_carriers_lock_v2",
    text: `SELECT message_id, annotations_json FROM data.messages
      WHERE space_id = $1 AND channel_id = $2 AND message_id = ANY($3::text[])
        AND COALESCE(container_kind, 'channel') = 'channel'
      ORDER BY message_id FOR UPDATE`,
    values: [input.spaceId, input.channelId, ids],
    maxRows: ids.length,
  });
  for (const row of carriers) {
    if (Array.isArray(row.annotations_json)) collections.set(row.message_id, [...row.annotations_json]);
  }
  const conflict = () => new MessageAuthorityError("revision_conflict", 409, "Document comment changed during edit.");
  for (const change of input.changes) {
    const source = collections.get(change.previousBlockId);
    const destination = collections.get(change.blockId);
    if (!source || !destination) throw conflict();
    const index = source.findIndex(a => a?.id === change.id && a.namespace === CHANNEL_DOCUMENT_COMMENT_NAMESPACE);
    const previous = source[index];
    if (!previous || (change.expectedVersion !== undefined && previous.version !== change.expectedVersion)) {
      throw conflict();
    }
    const [updated] = await tx.query<DocCommentAnnotationRow & { version: number | string; updated_at: Date | string }>({
      name: "document_comment_move_v1",
      text: `UPDATE data.message_annotations
        SET message_id = $5,
            payload_json = (payload_json - 'endChunkId' - 'endCharOffset' - 'passage') || $6::jsonb,
            version = version + 1, updated_at = GREATEST(updated_at, $7::timestamptz)
        WHERE space_id = $1 AND channel_id = $2 AND message_id = $3 AND annotation_id = $4
          AND namespace = $8 AND version = $9
        RETURNING annotation_id, payload_json, version, updated_at`,
      values: [input.spaceId, input.channelId, change.previousBlockId, change.id, change.blockId,
        JSON.stringify(change.anchor), input.now, CHANNEL_DOCUMENT_COMMENT_NAMESPACE, Number(previous.version)],
      maxRows: 1,
    });
    if (!updated) throw conflict();
    // Keep unified `data.document_comments` mirrored when a legacy carrier move runs.
    await tx.query({
      name: "document_comment_move_mirror_v1",
      text: `UPDATE data.document_comments
        SET anchor_block_id = $4,
            end_block_id = COALESCE($5::text, $4),
            payload_json = (payload_json - 'endChunkId' - 'endCharOffset' - 'passage') || $6::jsonb,
            version = GREATEST(version + 1, $8),
            updated_at = GREATEST(updated_at, $7::timestamptz)
        WHERE space_id = $1 AND channel_id = $2 AND comment_id = $3
          AND NOT cross_source`,
      values: [
        input.spaceId, input.channelId, change.id, change.blockId,
        change.anchor.endChunkId ?? null, JSON.stringify(change.anchor),
        input.now, Number(updated.version),
      ],
      maxRows: 0,
    });
    const next = {
      ...previous, target: { kind: "message", messageId: change.blockId },
      payload: updated.payload_json, version: Number(updated.version), updatedAt: isoString(updated.updated_at),
    };
    if (source === destination) {
      source[index] = next;
    } else {
      source.splice(index, 1);
      destination.push(next);
    }
  }
  for (const [id, collection] of collections) await writeCommentCollection(tx, input, id, collection);
  return collections;
}
