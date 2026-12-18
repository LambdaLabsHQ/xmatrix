import { channelCapabilityCte, channelCapabilityPredicate } from "./channel-capability-policy.js";

/**
 * Shared message row columns returned by both single-channel history reads and
 * batch channel tail warmup queries.
 */
export const MESSAGE_HISTORY_COLUMNS = `message_id, channel_id, timeline_sequence, position, parent_message_id,
  entity_version, author_kind, author_id, message_kind, content_hash, payload_kind, payload_ref,
  reactions_json, annotations_json, attachments_json, sent_at, edited_at, recalled_at, deleted_at,
  updated_at, search_rank_sequence, codec_id, payload_schema_version, field_presence_base64,
  payload_bundle_base64, body_hash, sender_snapshot_digest, record_digest, record_encoded_bytes`;

/** Prefixed copy of `MESSAGE_HISTORY_COLUMNS` for qualified table/CTE aliases. */
export function qualifiedMessageHistoryColumns(alias: string): string {
  return MESSAGE_HISTORY_COLUMNS
    .split(",")
    .map((column) => `${alias}.${column.trim()}`)
    .join(", ");
}

/**
 * Conservative SQL predicate identifying messages that may fold to fewer than
 * one visible block (`classifyFoldableHistoryRow` in `@xmatrix/protocol`):
 * - non-standard kinds (`xmatrix.activity`, `xmatrix.quiet`, system events)
 * - app-authored receipts / GitHub facts
 * - legacy rows without `preview_json`
 * - connector invocations (`@provider:action`, distinguishing them from
 *   ordinary `@agent` or `@agent:1` mentions so prose channels scan zero extra rows)
 */
export function foldableHistoryRowSql(alias = ""): string {
  const col = (name: string) => (alias ? `${alias}.${name}` : name);
  return `(${col("message_kind")} NOT IN ('xmatrix.message.text', 'text', 'message')
    OR ${col("author_kind")} = 'app'
    OR ${col("preview_json")} IS NULL
    OR LTRIM(COALESCE(${col("preview_json")}->>'bodyPreview', '')) ~ '^@[a-zA-Z][a-zA-Z0-9_-]*:[a-zA-Z]')`;
}

/**
 * Estimated encoded wire size in bytes for a `data.messages` row, used to bound
 * SQL egress before JSONB aggregation and Hyperdrive transfer.
 */
export function estimatedMessageWireBytesSql(alias = ""): string {
  const col = (name: string) => (alias ? `${alias}.${name}` : name);
  const jsonbArrayBytes = (name: string) =>
    `CASE WHEN ${col(name)} = '[]'::jsonb THEN 0 ELSE octet_length(${col(name)}::text) END`;
  const basePayloadBytes = `CASE WHEN NULLIF(${col("record_encoded_bytes")}, 0) IS NULL AND ${col("payload_bundle_base64")} IS NULL THEN 1024 ELSE GREATEST(COALESCE(NULLIF(${col("record_encoded_bytes")}, 0), 0), COALESCE(octet_length(${col("payload_bundle_base64")}), 0) + 512, 512) END`;
  return `(${basePayloadBytes} + ${jsonbArrayBytes("annotations_json")} + ${jsonbArrayBytes("attachments_json")} + ${jsonbArrayBytes("reactions_json")})::bigint`;
}

export interface BuildSingleChannelHistoryQueryParams {
  readonly extraPredicatesSql: string;
  readonly pageOrderSql: string;
  readonly shownOrderSql: string;
  readonly outerOrderSql: string;
  readonly expandFold?: {
    readonly expandLimitParam: string;
    readonly expandExtraLimitParam: string;
  };
}

/**
 * Builds the fenced `single_read` SQL statement for one Channel history page.
 * When `expandFold` is set, foldable Channels expand up to `expandFoldedTo`
 * inside the same atomic SQL snapshot while prose Channels scan zero extra rows.
 */
export function buildSingleChannelHistoryQuery(params: BuildSingleChannelHistoryQueryParams): string {
  const { extraPredicatesSql, pageOrderSql, shownOrderSql, outerOrderSql, expandFold } = params;
  const pageCte = expandFold
    ? `base_page AS MATERIALIZED (
          SELECT ${MESSAGE_HISTORY_COLUMNS}, preview_json
          FROM data.messages
          WHERE EXISTS (SELECT 1 FROM authorized_channel)
            AND space_id = $1 AND channel_id = $2 AND deleted_at IS NULL
            ${extraPredicatesSql}
          ORDER BY ${pageOrderSql} LIMIT $6
        ), fold_probe AS MATERIALIZED (
          SELECT (
            (SELECT COUNT(*) FROM base_page) > $5
            AND EXISTS (SELECT 1 FROM base_page WHERE ${foldableHistoryRowSql("")})
          ) AS should_expand
        ), extra_page AS (
          SELECT ${MESSAGE_HISTORY_COLUMNS}
          FROM data.messages
          WHERE (SELECT should_expand FROM fold_probe)
            AND EXISTS (SELECT 1 FROM authorized_channel)
            AND space_id = $1 AND channel_id = $2 AND deleted_at IS NULL
            ${extraPredicatesSql}
          ORDER BY ${pageOrderSql} OFFSET $6 LIMIT ${expandFold.expandExtraLimitParam}
        ), history_page AS MATERIALIZED (
          SELECT ${MESSAGE_HISTORY_COLUMNS} FROM base_page
          UNION ALL
          SELECT ${MESSAGE_HISTORY_COLUMNS} FROM extra_page
        )`
    : `history_page AS MATERIALIZED (
          SELECT ${MESSAGE_HISTORY_COLUMNS}
          FROM data.messages
          WHERE EXISTS (SELECT 1 FROM authorized_channel)
            AND space_id = $1 AND channel_id = $2 AND deleted_at IS NULL
            ${extraPredicatesSql}
          ORDER BY ${pageOrderSql} LIMIT $6
        )`;
  const threadShownLimitSql = expandFold
    ? `(CASE WHEN (SELECT should_expand FROM fold_probe) THEN ${expandFold.expandLimitParam}::integer ELSE $5::integer END)`
    : "$5";
  const foldExpandedSelect = expandFold
    ? ", (SELECT should_expand FROM fold_probe) AS fold_expanded"
    : ", FALSE AS fold_expanded";
  return `WITH history_input AS (
          SELECT $1::text AS space_id,$2::text AS channel_id,
            $3::text AS principal_kind,$4::text AS principal_id
        ), ${channelCapabilityCte({ capability: "message_content_read", inputCte: "history_input" })},
        ${pageCte}, thread_candidates AS MATERIALIZED (
          SELECT DISTINCT ON (c.metadata_json->>'threadRootMessageId')
            c.metadata_json->>'threadRootMessageId' AS root_message_id,
            c.metadata_json->>'threadRootCopyMessageId' AS root_copy_message_id,
            c.channel_id AS thread_channel_id,
            GREATEST(c.updated_at,COALESCE(c.activity_at,c.updated_at)) AS thread_updated_at
          FROM data.channels c
          WHERE c.space_id=$1 AND c.metadata_json->>'threadRootChannelId'=$2
            AND c.metadata_json->>'kind'='thread'
            AND c.metadata_json->>'threadRootMessageId' IN (
              SELECT shown.message_id FROM history_page shown
              ORDER BY ${shownOrderSql} LIMIT ${threadShownLimitSql})
            AND ${channelCapabilityPredicate({
              capability: "message_content_read",
              channelAlias: "c",
              principalKindSql: "$3::text",
              principalIdSql: "$4::text",
            })}
          ORDER BY c.metadata_json->>'threadRootMessageId',
            c.updated_at DESC,c.channel_id
        ), thread_summaries AS MATERIALIZED (
          -- PostgreSQL 17 inlines an unmarked CTE and would repeat this reply
          -- count once per history row. The count itself stays the same.
          SELECT thread.root_message_id,thread.thread_channel_id,thread.thread_updated_at,
            (SELECT COUNT(*) FROM data.messages reply
              WHERE reply.space_id=$1 AND reply.channel_id=thread.thread_channel_id
                AND reply.deleted_at IS NULL
                AND reply.message_id<>COALESCE(thread.root_copy_message_id,'')
                AND reply.message_id<>thread.root_message_id) AS reply_count,
            COALESCE(preview.reply_rows,'[]'::jsonb) AS reply_rows
          FROM thread_candidates thread
          LEFT JOIN LATERAL (
            SELECT jsonb_agg(to_jsonb(reply_row) ORDER BY reply_row.timeline_sequence) AS reply_rows
            FROM (SELECT reply.* FROM data.messages reply
              WHERE reply.space_id=$1 AND reply.channel_id=thread.thread_channel_id
                AND reply.deleted_at IS NULL
                AND reply.message_id<>COALESCE(thread.root_copy_message_id,'')
                AND reply.message_id<>thread.root_message_id
              ORDER BY reply.timeline_sequence DESC LIMIT 2) reply_row
          ) preview ON TRUE
        ), history_metadata AS MATERIALIZED (
          SELECT COALESCE(granted.authorized, FALSE) AS history_authorized,
            CASE WHEN granted.authorized THEN COALESCE(cursor_row.acknowledged_sequence, 0) END
              AS acknowledged_sequence,
            CASE WHEN granted.authorized THEN cursor_row.updated_at END
              AS cursor_updated_at,
            CASE WHEN granted.authorized THEN cursor_row.fresh_ink_seen_at END
              AS fresh_ink_seen_at,
            CASE WHEN granted.authorized THEN cursor_row.fresh_ink_seen_blocks END
              AS fresh_ink_seen_blocks,
            CASE WHEN granted.authorized THEN COALESCE((SELECT content_revision
              FROM data.channel_content_counters
              WHERE space_id = $1 AND channel_id = $2 LIMIT 1), 0) END AS content_revision,
            CASE WHEN granted.authorized THEN COALESCE((SELECT MAX(timeline_sequence)
              FROM data.messages WHERE space_id = $1 AND channel_id = $2), 0) END
              AS history_head_sequence${foldExpandedSelect}
          FROM (SELECT 1) one
          LEFT JOIN authorized_channel granted ON TRUE
          LEFT JOIN data.delivery_cursors cursor_row
            ON granted.authorized AND cursor_row.space_id=$1 AND cursor_row.channel_id=$2 AND cursor_row.subject_id=$7
        )
        SELECT meta.history_authorized,meta.acknowledged_sequence,
          meta.cursor_updated_at,meta.fresh_ink_seen_at,meta.fresh_ink_seen_blocks,
          meta.content_revision,meta.history_head_sequence,meta.fold_expanded,
          page.*,thread.thread_channel_id,thread.thread_updated_at,
          thread.reply_count,thread.reply_rows
        FROM history_metadata meta
        LEFT JOIN history_page page ON meta.history_authorized
        LEFT JOIN thread_summaries thread ON thread.root_message_id=page.message_id
        ORDER BY ${outerOrderSql}`;
}
