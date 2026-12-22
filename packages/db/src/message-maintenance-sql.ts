import type { QueryResultRow } from "pg";
import { channelVisibilityScope } from "@xmatrix/protocol";
import { RETENTION_DOCUMENT_HEAD_CTE } from "./app-result-retention.js";
import type { DatabaseTransaction } from "./contracts.js";

const IDEMPOTENCY_TTL_MS = 30 * 24 * 60 * 60 * 1_000;
const REDACTED_CONTENT_HASH = "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855";

export const MESSAGE_MUTATIONS_COLS = `space_id, channel_id, message_id, entity_version, mutation_kind, mutation_json,
  actor_kind, actor_id, occurred_at`;

export const MESSAGE_OUTBOX_COLS = `outbox_id, space_id, topic, aggregate_kind, aggregate_id, aggregate_sequence,
  payload_json, status, attempts, available_at, lease_until, created_at, updated_at`;

export const MESSAGE_IDEMPOTENCY_COLS = `space_id, idempotency_key, command_kind, request_digest, result_json,
  commit_sequence, created_at, expires_at`;

export const REDACTED_MESSAGE_NULL_COLUMNS_SQL = `archive_source_json = NULL, field_presence_base64 = NULL,
  payload_bundle_base64 = NULL, legacy_body = NULL, body_hash = NULL,
  sender_snapshot_digest = NULL, record_digest = NULL, record_encoded_bytes = NULL,
  preview_json = NULL`;

/** A profile change advances the block version without changing the document body. */
export const SYNC_PROFILE_BLOCK_VERSION = `UPDATE data.channel_document_blocks b
  SET entity_version = u.entity_version, updated_at = GREATEST(b.updated_at, u.updated_at)
  FROM updated u
  WHERE u.container_kind = 'channel' AND b.space_id = u.space_id
    AND b.channel_id = u.channel_id AND b.block_id = u.message_id`;

const CREATE_OUTBOX_TOPIC_PREDICATE = `o.topic = 'message' AND o.aggregate_kind = 'message'
  AND o.aggregate_sequence <> 1 AND o.payload_json @> '{"entityVersion":1}'::jsonb`;

// Old append writers used the Channel timeline position as the message event
// sequence. Mutations use entity versions, so a second message's first edit or
// recall collided with its create event. Correct only the exact legacy create
// event while the caller holds the authorized canonical message row lock. Keep
// its payload, identity and delivery/lease state intact; unexpected rows still
// fail the unique constraint instead of dropping an event.
export async function normalizeMessageCreateEvent(
  transaction: DatabaseTransaction,
  input: { spaceId: string; channelId: string; messageId: string },
): Promise<void> {
  await transaction.query({
    name: "message_create_event_sequence_normalize_v1",
    text: `UPDATE data.outbox o SET aggregate_sequence = 1 FROM data.messages m
      WHERE o.outbox_id = $1 AND o.space_id = $2 AND ${CREATE_OUTBOX_TOPIC_PREDICATE}
        AND o.aggregate_id = $3 AND m.space_id = $2 AND m.channel_id = $4 AND m.message_id = $3
        AND o.aggregate_sequence = m.timeline_sequence
        AND o.payload_json->>'messageId' = $3 AND o.payload_json->>'channelId' = $4
        AND o.payload_json->>'sequence' = m.timeline_sequence::text`,
    values: [`message:${input.spaceId}:${input.messageId}:1`,
      input.spaceId, input.messageId, input.channelId], maxRows: 0,
  });
}

/** Batch counterpart of `normalizeMessageCreateEvent` for multi-block document patches. */
export async function normalizeMessageCreateEventsBatch(
  transaction: DatabaseTransaction,
  input: { spaceId: string; channelId: string; messageIds: readonly string[] },
): Promise<void> {
  if (!input.messageIds.length) return;
  if (input.messageIds.length === 1) {
    return normalizeMessageCreateEvent(transaction, {
      spaceId: input.spaceId, channelId: input.channelId, messageId: input.messageIds[0]!,
    });
  }
  const uniqueIds = [...new Set(input.messageIds)];
  const outboxIds = uniqueIds.map((messageId) => `message:${input.spaceId}:${messageId}:1`);
  await transaction.query({
    name: "message_create_event_sequence_normalize_batch_v1",
    text: `UPDATE data.outbox o SET aggregate_sequence = 1 FROM data.messages m
      WHERE o.outbox_id = ANY($1::text[]) AND o.space_id = $2 AND ${CREATE_OUTBOX_TOPIC_PREDICATE}
        AND o.aggregate_id = m.message_id AND m.space_id = $2 AND m.channel_id = $3
        AND m.message_id = ANY($4::text[]) AND o.aggregate_sequence = m.timeline_sequence
        AND o.payload_json->>'messageId' = m.message_id AND o.payload_json->>'channelId' = $3
        AND o.payload_json->>'sequence' = m.timeline_sequence::text`,
    values: [outboxIds, input.spaceId, input.channelId, uniqueIds],
    maxRows: 0,
  });
}

/**
 * A provider's terms bound how long what it returned may be stored. Messages
 * the app authored (connector receipts, inbound events) created at or before
 * `cutoff` become delete tombstones, as an author's delete leaves them: body,
 * preview and archive pointer go; the ledger records the system as actor.
 */
export async function expireAppAuthoredMessages(transaction: DatabaseTransaction, input: {
  spaceId: string; appId: string; cutoff: string; now: string; limit: number;
}): Promise<number> {
  const rows = await transaction.query<QueryResultRow>({
    name: "message_app_retention_delete_batch_v1",
    text: `WITH due AS MATERIALIZED (
        SELECT m.channel_id,m.message_id,m.entity_version,m.entity_version+1 AS next_version,
          m.timeline_sequence,c.mode AS channel_mode
        FROM data.messages m JOIN data.channels c ON c.space_id=m.space_id AND c.channel_id=m.channel_id
        WHERE m.space_id=$1 AND m.author_kind='app' AND m.author_id=$2 AND m.deleted_at IS NULL
          AND m.created_at <= $3::timestamptz
        ORDER BY m.created_at,m.message_id LIMIT $4 FOR UPDATE OF m SKIP LOCKED
      ), deleted AS MATERIALIZED (
        UPDATE data.messages m SET deleted_at = $5, entity_version = due.next_version,
          invocation_input_version = due.next_version, updated_at = $5,
          content_hash = $6, payload_kind = 'redacted', payload_ref = $7,
          ${REDACTED_MESSAGE_NULL_COLUMNS_SQL}
        FROM due
        WHERE m.space_id = $1 AND m.channel_id = due.channel_id
          AND m.message_id = due.message_id AND m.entity_version = due.entity_version
        RETURNING due.channel_id,due.message_id,due.next_version AS entity_version,
          due.timeline_sequence,due.channel_mode
      ), redacted_blocks AS (
        UPDATE data.channel_document_blocks b SET
          body = '', crdt_state = NULL, metadata_json = '{}', attachments_json = '[]', media_refs_json = '[]',
          archived_at = $5, entity_version = d.entity_version, updated_at = GREATEST(b.updated_at, $5)
        FROM deleted d
        WHERE b.space_id = $1 AND b.channel_id = d.channel_id AND b.block_id = d.message_id
      ), normalized_outbox AS (
        UPDATE data.outbox o SET aggregate_sequence = 1
        FROM deleted d
        WHERE o.outbox_id = 'message:' || $1 || ':' || d.message_id || ':1'
          AND o.space_id = $1 AND ${CREATE_OUTBOX_TOPIC_PREDICATE}
          AND o.aggregate_id = d.message_id AND o.aggregate_sequence = d.timeline_sequence
          AND o.payload_json->>'messageId' = d.message_id
          AND o.payload_json->>'channelId' = d.channel_id
          AND o.payload_json->>'sequence' = d.timeline_sequence::text
      )
      SELECT channel_id,message_id,entity_version,timeline_sequence,channel_mode FROM deleted`,
    values: [input.spaceId, input.appId, input.cutoff, input.limit, input.now,
      REDACTED_CONTENT_HASH, `redacted:${REDACTED_CONTENT_HASH}`],
    maxRows: input.limit,
  });
  if (!rows.length) return 0;
  const items = rows.map((row) => {
    const channelId = String(row.channel_id), messageId = String(row.message_id);
    const entityVersion = Number(row.entity_version);
    return {
      channel_id: channelId,
      message_id: messageId,
      entity_version: entityVersion,
      command_id: `retention:${messageId}`.slice(0, 200),
      result_json: {
        messageId, channelId, spaceId: input.spaceId,
        visibilityScopeId: channelVisibilityScope({ mode: String(row.channel_mode), channelId, spaceId: input.spaceId }),
        sequence: Number(row.timeline_sequence), entityVersion, committedAt: input.now, deletedAt: input.now,
      },
    };
  });
  await transaction.query({
    name: "message_app_retention_finalize_batch_v1",
    text: `WITH items AS MATERIALIZED (
        SELECT * FROM jsonb_to_recordset($2::jsonb) AS item(
          channel_id text,message_id text,entity_version bigint,
          command_id text,result_json jsonb
        )
      ), ledger AS (
        INSERT INTO data.message_mutations (${MESSAGE_MUTATIONS_COLS})
        SELECT $1,item.channel_id,item.message_id,item.entity_version,'delete',$3::jsonb,
          'system','xmatrix',$4
        FROM items item
      ), channel_deltas AS (
        SELECT channel_id,COUNT(*)::bigint AS delta FROM items GROUP BY channel_id
      ), counters AS (
        INSERT INTO data.channel_content_counters
          (space_id,channel_id,content_revision,updated_at)
        SELECT $1,cd.channel_id,cd.delta,$4 FROM channel_deltas cd
        ON CONFLICT (space_id,channel_id) DO UPDATE SET
          content_revision = data.channel_content_counters.content_revision + EXCLUDED.content_revision,
          updated_at = EXCLUDED.updated_at
        RETURNING space_id, channel_id, content_revision, updated_at
      ), ${RETENTION_DOCUMENT_HEAD_CTE}, outbox_rows AS (
        INSERT INTO data.outbox (${MESSAGE_OUTBOX_COLS})
        SELECT 'message:'||$1||':'||item.message_id||':'||item.entity_version,
          $1,'message','message',item.message_id,item.entity_version,
          item.result_json,'pending',0,$4,NULL,$4,$4
        FROM items item
      )
      INSERT INTO data.idempotency_keys (${MESSAGE_IDEMPOTENCY_COLS})
      SELECT $1,item.command_id,'message-delete',$5,item.result_json,NULL,$4,$6
      FROM items item`,
    values: [input.spaceId, JSON.stringify(items), JSON.stringify({ redacted: true, retention: input.appId }),
      input.now, REDACTED_CONTENT_HASH, new Date(Date.parse(input.now) + IDEMPOTENCY_TTL_MS).toISOString()],
    maxRows: 0,
  });
  return rows.length;
}
