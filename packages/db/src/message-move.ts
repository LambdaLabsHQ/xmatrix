import crypto from "node:crypto";
import { defaultMessagePosition, messagePositionBetween } from "@xmatrix/protocol";
import type { QueryResultRow } from "pg";
import type { DatabaseTransaction } from "./contracts.js";
import { MessageAuthorityError } from "./message-authority-error.js";
import { serializeMessageRow, type MessageRow } from "./message-row.js";
import { writeOutbox } from "./outbox.js";

const IDEMPOTENCY_TTL_MS = 24 * 60 * 60 * 1000;

export interface BlockPlacementAnchor {
  targetMessageId: string;
  resolvedParentId: string | null;
  lo: string;
  hi: string | null;
  maxSequence: number;
}

export interface MovedChildTransition {
  messageId: string;
  fromPosition: string | null;
  toPosition: string | null;
  entityVersion: number;
}

export interface MessageMoveProvenanceRow extends QueryResultRow {
  move_id: string;
  channel_id: string;
  message_id: string;
  entity_version: string | number;
  actor_kind: string;
  actor_id: string;
  actor_snapshot_json: Record<string, unknown> | null;
  from_position: string | null;
  from_parent_message_id: string | null;
  to_position: string | null;
  to_parent_message_id: string | null;
  target_kind: "after" | "under" | "revert";
  target_message_id: string | null;
  reverted_move_id: string | null;
  moved_children_json: MovedChildTransition[] | null;
  moved_at: Date | string;
}

export interface MessageMoveRecord {
  moveId: string;
  channelId: string;
  messageId: string;
  entityVersion: number;
  actorKind: string;
  actorId: string;
  actorSnapshot?: Record<string, unknown>;
  fromPosition: string | null;
  fromParentMessageId: string | null;
  toPosition: string | null;
  toParentMessageId: string | null;
  targetKind: "after" | "under" | "revert";
  targetMessageId: string | null;
  revertedMoveId: string | null;
  movedChildren: MovedChildTransition[];
  movedAt: string;
}

export function effectiveMessagePosition(row: {
  position?: string | null;
  timeline_sequence: string | number;
}): string {
  return typeof row.position === "string" && row.position.length > 0
    ? row.position
    : defaultMessagePosition(Number(row.timeline_sequence));
}

/**
 * Shared placement CTE used by both mid-channel `append` (`after:`/`under:`)
 * and `move` (`after:`/`under:`). Excludes `excludeMessageIds` (the moved
 * subtree) when locating subtree tails and the next document-order neighbor.
 */
export async function resolveBlockPlacement(
  transaction: DatabaseTransaction,
  input: {
    spaceId: string;
    channelId: string;
    mode: "after" | "under";
    targetId: string;
    excludeMessageIds?: readonly string[];
    allowDeletedTarget?: boolean;
  },
): Promise<BlockPlacementAnchor> {
  const excluded = [...(input.excludeMessageIds ?? [])];
  const allowDeletedTarget = input.allowDeletedTarget ?? true;
  const anchor = (await transaction.query<QueryResultRow & {
    target_message_id: string;
    resolved_parent_id: string | null;
    lo: string;
    hi: string | null;
    max_sequence: string | number;
  }>({
    name: "message_block_position_anchor_v2",
    text: `WITH target AS (
        SELECT message_id, parent_message_id,
          COALESCE(position, lpad(timeline_sequence::text, 19, '0')) COLLATE "C" AS eff_pos
        FROM data.messages
        WHERE space_id = $1 AND channel_id = $2 AND message_id = $3
          AND ($6::boolean OR deleted_at IS NULL)
        LIMIT 1
      ), subtree_parent AS (
        SELECT CASE
          WHEN $4::text = 'under' THEN COALESCE(target.parent_message_id, target.message_id)
          WHEN target.parent_message_id IS NULL THEN target.message_id
          ELSE NULL
        END AS parent_id
        FROM target
      ), last_child AS (
        SELECT COALESCE(m.position, lpad(m.timeline_sequence::text, 19, '0')) COLLATE "C" AS eff_pos
        FROM data.messages m
        JOIN subtree_parent sp ON sp.parent_id IS NOT NULL AND m.parent_message_id = sp.parent_id
        WHERE m.space_id = $1 AND m.channel_id = $2 AND m.deleted_at IS NULL
          AND NOT (m.message_id = ANY($5::text[]))
        ORDER BY (COALESCE(m.position, lpad(m.timeline_sequence::text, 19, '0')) COLLATE "C") DESC,
                 (m.message_id COLLATE "C") DESC
        LIMIT 1
      ), anchor AS (
        SELECT target.message_id AS target_message_id,
          CASE
            WHEN $4::text = 'under' THEN COALESCE(target.parent_message_id, target.message_id)
            ELSE target.parent_message_id
          END AS resolved_parent_id,
          CASE
            WHEN (SELECT eff_pos FROM last_child) IS NOT NULL
              AND (SELECT eff_pos FROM last_child) > target.eff_pos
              THEN (SELECT eff_pos FROM last_child)
            ELSE target.eff_pos
          END COLLATE "C" AS lo
        FROM target
      )
      SELECT anchor.target_message_id,
        anchor.resolved_parent_id,
        anchor.lo,
        (SELECT COALESCE(next_m.position, lpad(next_m.timeline_sequence::text, 19, '0')) COLLATE "C"
         FROM data.messages next_m
         WHERE next_m.space_id = $1 AND next_m.channel_id = $2 AND next_m.deleted_at IS NULL
           AND NOT (next_m.message_id = ANY($5::text[]))
           AND (COALESCE(next_m.position, lpad(next_m.timeline_sequence::text, 19, '0')) COLLATE "C") > anchor.lo
         ORDER BY (COALESCE(next_m.position, lpad(next_m.timeline_sequence::text, 19, '0')) COLLATE "C") ASC,
                  (next_m.message_id COLLATE "C") ASC
         LIMIT 1) AS hi,
        (SELECT COALESCE(MAX(m.timeline_sequence), 0)
         FROM data.messages m
         WHERE m.space_id = $1 AND m.channel_id = $2) AS max_sequence
      FROM anchor`,
    values: [input.spaceId, input.channelId, input.targetId, input.mode, excluded, allowDeletedTarget],
    maxRows: 1,
  }))[0];
  if (!anchor) {
    throw new MessageAuthorityError("invalid_position_target", 400, "Position target is unavailable");
  }
  return {
    targetMessageId: anchor.target_message_id,
    resolvedParentId: anchor.resolved_parent_id,
    lo: anchor.lo,
    hi: anchor.hi,
    maxSequence: Number(anchor.max_sequence),
  };
}

export function allocateBlockPosition(
  lo: string,
  hi: string,
  logContext: Record<string, unknown>,
): string {
  if (!(lo < hi)) {
    console.warn("Message position key saturated at anchor boundary; sharing anchor position", {
      ...logContext, lo, hi,
    });
    return lo;
  }
  const computed = messagePositionBetween(lo, hi);
  if (computed.saturated) {
    console.warn("Message position key saturated at max length; sharing anchor position", {
      ...logContext, positionLength: computed.position.length,
    });
  }
  return computed.position;
}

export function serializeMoveProvenance(
  row: MessageMoveProvenanceRow,
  iso: (value: Date | string) => string,
): MessageMoveRecord {
  const movedChildren = Array.isArray(row.moved_children_json) ? row.moved_children_json : [];
  return {
    moveId: row.move_id,
    channelId: row.channel_id,
    messageId: row.message_id,
    entityVersion: Number(row.entity_version),
    actorKind: row.actor_kind,
    actorId: row.actor_id,
    ...(row.actor_snapshot_json ? { actorSnapshot: row.actor_snapshot_json } : {}),
    fromPosition: row.from_position,
    fromParentMessageId: row.from_parent_message_id,
    toPosition: row.to_position,
    toParentMessageId: row.to_parent_message_id,
    targetKind: row.target_kind,
    targetMessageId: row.target_message_id,
    revertedMoveId: row.reverted_move_id,
    movedChildren,
    movedAt: iso(row.moved_at),
  };
}

export async function lockChannelMoves(
  transaction: DatabaseTransaction,
  spaceId: string,
  channelId: string,
): Promise<void> {
  await transaction.query({
    name: "message_move_channel_lock_v1",
    text: `SELECT pg_advisory_xact_lock(
      hashtextextended('message-move:' || $1::text || ':' || $2::text, 0))`,
    values: [spaceId, channelId],
    maxRows: 1,
  });
}

export function parseContentRevision(rawRevision: string | number | null | undefined): number | undefined {
  const parsedRevision = rawRevision === undefined || rawRevision === null ? Number.NaN : Number(rawRevision);
  return Number.isSafeInteger(parsedRevision) && parsedRevision >= 0 ? parsedRevision : undefined;
}

export async function bumpChannelContentRevision(
  transaction: DatabaseTransaction,
  input: { name: string; spaceId: string; channelId: string; delta: number; now: string },
): Promise<number | undefined> {
  const counterRows = await transaction.query<{ content_revision: string | number }>({
    name: input.name,
    text: `WITH rev AS (
        INSERT INTO data.channel_content_counters
          (space_id, channel_id, content_revision, updated_at) VALUES ($1,$2,$3,$4)
        ON CONFLICT (space_id, channel_id) DO UPDATE SET
          content_revision = data.channel_content_counters.content_revision + EXCLUDED.content_revision,
          updated_at = EXCLUDED.updated_at
        RETURNING content_revision
      ), doc_head AS (
        INSERT INTO data.channel_documents (space_id, channel_id, content_revision, updated_at)
        SELECT $1,$2,rev.content_revision,$4 FROM rev
        ON CONFLICT (space_id, channel_id) DO UPDATE SET
          content_revision = GREATEST(data.channel_documents.content_revision, EXCLUDED.content_revision),
          updated_at = GREATEST(data.channel_documents.updated_at, EXCLUDED.updated_at)
      )
      SELECT content_revision FROM rev`,
    values: [input.spaceId, input.channelId, input.delta, input.now],
    maxRows: 1,
  });
  return parseContentRevision(counterRows[0]?.content_revision);
}

export async function finalizeMoveCommit(
  transaction: DatabaseTransaction,
  input: {
    spaceId: string;
    channelId: string;
    messageId: string;
    commandId: string;
    commandKind: "message-move" | "message-move-revert";
    requestDigest: string;
    principal: { kind: "user" | "agent"; id: string };
    actorSnapshot?: Record<string, unknown>;
    fromPosition: string | null;
    fromParentMessageId: string | null;
    toPosition: string | null;
    toParentMessageId: string | null;
    targetKind: "after" | "under" | "revert";
    targetMessageId: string | null;
    revertedMoveId: string | null;
    updatedRow: MessageRow;
    updatedChildRows: MessageRow[];
    movedChildren: MovedChildTransition[];
    afterMessageId?: string;
    now: string;
    iso: (value: Date | string | null) => string | null;
    normalizeCreate?: (messageId: string) => Promise<void>;
  },
): Promise<Record<string, unknown>> {
  const moveId = crypto.randomUUID();
  const entityVersion = Number(input.updatedRow.entity_version);
  const inserted = (await transaction.query<MessageMoveProvenanceRow>({
    name: "message_move_provenance_insert_v1",
    text: `INSERT INTO data.message_moves
      (space_id, move_id, channel_id, message_id, entity_version, actor_kind, actor_id,
       actor_snapshot_json, from_position, from_parent_message_id, to_position,
       to_parent_message_id, target_kind, target_message_id, reverted_move_id,
       moved_children_json, moved_at)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8::jsonb,$9,$10,$11,$12,$13,$14,$15,$16::jsonb,$17)
      RETURNING *`,
    values: [
      input.spaceId, moveId, input.channelId, input.messageId, entityVersion,
      input.principal.kind, input.principal.id,
      input.actorSnapshot ? JSON.stringify(input.actorSnapshot) : null,
      input.fromPosition, input.fromParentMessageId, input.toPosition,
      input.toParentMessageId, input.targetKind, input.targetMessageId,
      input.revertedMoveId,
      input.movedChildren.length > 0 ? JSON.stringify(input.movedChildren) : null,
      input.now,
    ],
    maxRows: 1,
  }))[0]!;
  const revisionBump = 1 + input.updatedChildRows.length;
  const contentRevision = await bumpChannelContentRevision(transaction, {
    name: "message_move_content_revision_v2",
    spaceId: input.spaceId,
    channelId: input.channelId,
    delta: revisionBump,
    now: input.now,
  });
  const requiredIso = (value: Date | string) => input.iso(value) ?? input.now;
  const moveRecord = serializeMoveProvenance(inserted, requiredIso);
  const serializedMessage = serializeMessageRow(input.updatedRow, input.iso);
  const serializedChildren = input.updatedChildRows.map((row) => serializeMessageRow(row, input.iso));
  const outboxRows = [input.updatedRow, ...input.updatedChildRows];
  for (const row of outboxRows) {
    if (input.normalizeCreate) await input.normalizeCreate(row.message_id);
    const version = Number(row.entity_version);
    await writeOutbox(transaction, {
      name: "message_move_outbox_v1",
      outboxId: `message:${input.spaceId}:${row.message_id}:${version}`,
      spaceId: input.spaceId,
      topic: "message",
      aggregateKind: "message",
      aggregateId: row.message_id,
      aggregateSequence: version,
      payload: {
        messageId: row.message_id,
        channelId: input.channelId,
        sequence: Number(row.timeline_sequence),
        entityVersion: version,
        position: effectiveMessagePosition(row),
        ...(row.parent_message_id ? { parentMessageId: row.parent_message_id } : {}),
        movedAt: input.now,
        moveId,
      },
      at: input.now,
    });
  }
  const result: Record<string, unknown> = {
    messageId: input.messageId,
    channelId: input.channelId,
    sequence: Number(input.updatedRow.timeline_sequence),
    entityVersion,
    position: effectiveMessagePosition(input.updatedRow),
    ...(input.updatedRow.parent_message_id ? { parentMessageId: input.updatedRow.parent_message_id } : {}),
    ...(input.afterMessageId ? { afterMessageId: input.afterMessageId } : {}),
    movedAt: input.now,
    committedAt: input.now,
    ...(contentRevision !== undefined ? { contentRevision } : {}),
    move: moveRecord,
    movedRow: serializedMessage,
    movedChildRows: serializedChildren,
  };
  await transaction.query({
    name: "message_move_idempotency_write_v1",
    text: `INSERT INTO data.idempotency_keys
      (space_id, idempotency_key, command_kind, request_digest, result_json,
       commit_sequence, created_at, expires_at) VALUES ($1,$2,$3,$4,$5::jsonb,NULL,$6,$7)`,
    values: [
      input.spaceId, input.commandId, input.commandKind, input.requestDigest,
      JSON.stringify(result), input.now,
      new Date(Date.parse(input.now) + IDEMPOTENCY_TTL_MS).toISOString(),
    ],
    maxRows: 0,
  });
  return result;
}
