import { MAX_BATCH_FOLD_EXPANDED_HISTORY_LIMIT } from "@xmatrix/protocol";
import type { QueryResultRow } from "pg";
import type { AuthorityDatabase } from "./contracts.js";
import {
  catalogPrincipalContextCte,
  catalogReadChannelPredicateFromContext,
} from "./channel-capability-policy.js";
import { ControlError } from "./control-error.js";
import { DatabaseContractError } from "./errors.js";
import { MessageAuthorityError } from "./message-authority-error.js";
import { serializeMessageRow, type MessageRow } from "./message-row.js";
import { PostgresSpacePlacementDirectory } from "./placement.js";
import { checkedStoredIso } from "./stored-values.js";

const MAX_BATCH_TAIL_CHANNELS = 32;
const MAX_BATCH_TAIL_LIMIT = MAX_BATCH_FOLD_EXPANDED_HISTORY_LIMIT;
const DEFAULT_BATCH_TAIL_LIMIT = 25;

export interface BatchChannelHistoryTailsInput {
  requestId: string;
  spaceId: string;
  channelIds: readonly string[];
  principal: { kind: "user" | "agent"; id: string };
  limit?: number;
}

export interface BatchChannelHistoryTail {
  channelId: string;
  messages: Record<string, unknown>[];
  hasMore: boolean;
  contentRevision: number;
  historyHeadSequence: number;
  hasPageEdits?: boolean;
  emptyMemoryContext?: true;
}

interface RawBatchTailRow {
  channel_id: string;
  content_revision: string | number;
  history_head_sequence: string | number;
  has_page_edits?: boolean;
  empty_memory_context?: boolean;
  raw_rows: MessageRow[] | null;
}

interface BatchTailsEnvelope extends QueryResultRow {
  principal_authorized: boolean;
  tails: RawBatchTailRow[] | null;
}

const SELECT_TAIL_COLUMNS = `m.message_id, m.channel_id, m.timeline_sequence, m.position, m.parent_message_id,
  m.entity_version, m.author_kind, m.author_id, m.message_kind, m.content_hash, m.payload_kind, m.payload_ref,
  m.reactions_json, m.annotations_json, m.attachments_json, m.sent_at, m.edited_at, m.recalled_at, m.deleted_at,
  m.updated_at, m.search_rank_sequence, m.codec_id, m.payload_schema_version, m.field_presence_base64,
  m.payload_bundle_base64, m.body_hash, m.sender_snapshot_digest, m.record_digest, m.record_encoded_bytes`;

function iso(value: Date | string | null | undefined): string | null {
  return value === null || value === undefined
    ? null
    : checkedStoredIso(value, () => new MessageAuthorityError("corrupt_message_timestamp", 500, "PostgreSQL timestamp is invalid"));
}

function boundedId(value: unknown, field: string): string {
  if (typeof value !== "string") throw new MessageAuthorityError("invalid_request", 400, `${field} is required`);
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > 200) {
    throw new MessageAuthorityError("invalid_request", 400, `${field} is invalid`);
  }
  return trimmed;
}

/**
 * Reads the newest `order=position` tail window for up to 32 Channels in one
 * Space in a single fenced `single_read` PostgreSQL query. Per-Channel
 * authorization is enforced server-side via `catalogReadChannelPredicateFromContext`;
 * unauthorized or missing Channels are silently omitted (fail-closed).
 */
export async function readBatchChannelHistoryTails(
  database: AuthorityDatabase,
  input: BatchChannelHistoryTailsInput,
): Promise<{ tails: BatchChannelHistoryTail[] }> {
  if (database.cacheMode !== "disabled") {
    throw new DatabaseContractError("Batch channel history tails require uncached PostgreSQL");
  }
  const requestId = boundedId(input.requestId, "requestId");
  const spaceId = boundedId(input.spaceId, "spaceId");
  const principalId = boundedId(input.principal.id, "principal.id");
  const principalKind = input.principal.kind;
  if (principalKind !== "user" && principalKind !== "agent") {
    throw new MessageAuthorityError("invalid_request", 400, "principal.kind is invalid");
  }
  const channelIds = [...new Set(input.channelIds.map((id) => boundedId(id, "channelId")))];
  if (channelIds.length === 0 || channelIds.length > MAX_BATCH_TAIL_CHANNELS) {
    throw new MessageAuthorityError(
      "invalid_request",
      400,
      `channelIds must contain between 1 and ${MAX_BATCH_TAIL_CHANNELS} ids`,
    );
  }
  const limit = input.limit === undefined ? DEFAULT_BATCH_TAIL_LIMIT : Number(input.limit);
  if (!Number.isSafeInteger(limit) || limit < 1 || limit > MAX_BATCH_TAIL_LIMIT) {
    throw new MessageAuthorityError(
      "invalid_request",
      400,
      `limit must be between 1 and ${MAX_BATCH_TAIL_LIMIT}`,
    );
  }
  const placement = await new PostgresSpacePlacementDirectory(database).resolve(
    { requestId, operation: "message.batch-tails.placement" },
    spaceId,
  );
  const authorizedPredicate = catalogReadChannelPredicateFromContext({
    channelAlias: "c",
    principalKindSql: "input.principal_kind",
    principalIdSql: "input.principal_id",
    contextAlias: "context",
  });
  const envelopes = await database.transaction({
    requestId,
    operation: "message.batch-tails",
    statement: "single_read",
    placement: { spaceId, shardId: placement.shardId, placementEpoch: placement.placementEpoch },
  }, (transaction) => transaction.query<BatchTailsEnvelope>({
    name: "message_history_batch_tails_v2",
    text: `WITH batch_input AS (
        SELECT $1::text AS space_id, $2::text AS principal_id, $3::text AS principal_kind,
          $4::text[] AS requested_channel_ids, $5::integer AS per_channel_limit
      ), ${catalogPrincipalContextCte("batch_input")},
      authorized_targets AS MATERIALIZED (
        SELECT c.channel_id, c.space_id
        FROM batch_input input
        CROSS JOIN principal_context context
        CROSS JOIN UNNEST(input.requested_channel_ids) req(channel_id)
        JOIN data.channels c ON c.space_id = input.space_id AND c.channel_id = req.channel_id
        WHERE ${authorizedPredicate}
      ),
      channel_tails AS (
        SELECT t.channel_id,
          COALESCE((SELECT counter.content_revision FROM data.channel_content_counters counter
            WHERE counter.space_id = t.space_id AND counter.channel_id = t.channel_id LIMIT 1), 0)
            AS content_revision,
          COALESCE((SELECT hm.timeline_sequence FROM data.messages hm
            WHERE hm.space_id = t.space_id AND hm.channel_id = t.channel_id
            ORDER BY hm.timeline_sequence DESC LIMIT 1), 0) AS history_head_sequence,
          EXISTS (SELECT 1 FROM data.page_links pl
            WHERE pl.space_id = t.space_id AND pl.conversation_id = t.channel_id AND pl.source = 'edit')
            AS has_page_edits,
          NOT EXISTS (SELECT 1 FROM data.page_links pl
            WHERE pl.space_id = t.space_id AND pl.conversation_id = t.channel_id)
          AND NOT EXISTS (SELECT 1 FROM data.page_cursor_trail ct
            WHERE ct.space_id = t.space_id AND ct.conversation_id = t.channel_id)
            AS empty_memory_context,
          COALESCE((SELECT jsonb_agg(to_jsonb(page_row) ORDER BY page_row.eff_pos ASC, page_row.message_id ASC)
            FROM (
              SELECT ${SELECT_TAIL_COLUMNS},
                (COALESCE(m.position, lpad(m.timeline_sequence::text, 19, '0')) COLLATE "C") AS eff_pos
              FROM data.messages m
              WHERE m.space_id = t.space_id AND m.channel_id = t.channel_id AND m.deleted_at IS NULL
              ORDER BY (COALESCE(m.position, lpad(m.timeline_sequence::text, 19, '0')) COLLATE "C") DESC,
                       (m.message_id COLLATE "C") DESC
              LIMIT (SELECT per_channel_limit + 1 FROM batch_input)
            ) page_row), '[]'::jsonb) AS raw_rows
        FROM authorized_targets t
      )
      SELECT context.authorized AS principal_authorized,
        COALESCE((SELECT jsonb_agg(to_jsonb(channel_tails)) FROM channel_tails), '[]'::jsonb) AS tails
      FROM principal_context context`,
    values: [spaceId, principalId, principalKind, channelIds, limit],
    maxRows: 1,
  }));
  const envelope = envelopes[0];
  if (!envelope) throw new DatabaseContractError("Batch channel tails are unavailable");
  if (!envelope.principal_authorized) {
    throw new ControlError("space_not_found", 404, "Space not found");
  }
  const tails: BatchChannelHistoryTail[] = [];
  for (const row of envelope.tails ?? []) {
    const raw = Array.isArray(row.raw_rows) ? row.raw_rows : [];
    const hasMore = raw.length > limit;
    const shown = hasMore ? raw.slice(raw.length - limit) : raw;
    tails.push({
      channelId: row.channel_id,
      messages: shown.map((entry) => serializeMessageRow(entry, iso)),
      hasMore,
      contentRevision: Number(row.content_revision ?? 0),
      historyHeadSequence: Number(row.history_head_sequence ?? 0),
      ...(row.empty_memory_context === true ? { emptyMemoryContext: true } : {}),
      ...(typeof row.has_page_edits === "boolean" ? { hasPageEdits: row.has_page_edits } : {}),
    });
  }
  return { tails };
}
