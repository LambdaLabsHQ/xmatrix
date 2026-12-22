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
import {
  estimatedMessageWireBytesSql,
  foldableHistoryRowSql,
  qualifiedMessageHistoryColumns,
} from "./message-history-query.js";
import { serializeMessageRow, type MessageRow } from "./message-row.js";
import { PostgresSpacePlacementDirectory } from "./placement.js";
import { checkedStoredIso } from "./stored-values.js";

const MAX_BATCH_TAIL_CHANNELS = 32;
const MAX_BATCH_TAIL_LIMIT = MAX_BATCH_FOLD_EXPANDED_HISTORY_LIMIT;
const DEFAULT_BATCH_TAIL_LIMIT = 25;
/** Default estimated wire-byte cap per Channel inside one batch tail SQL query. */
export const DEFAULT_BATCH_TAIL_PER_CHANNEL_MAX_BYTES = 256 * 1024;
/** Default exact SQL JSONB wire-byte cap across all Channels inside one batch tail SQL query (1 MiB). */
export const DEFAULT_BATCH_TAIL_TOTAL_MAX_BYTES = 1024 * 1024;
const MIN_BATCH_TAIL_BYTE_BUDGET = 16 * 1024;
const MAX_BATCH_TAIL_BYTE_BUDGET = 8 * 1024 * 1024;

export interface BatchChannelHistoryTailsInput {
  requestId: string;
  spaceId: string;
  channelIds: readonly string[];
  principal: { kind: "user" | "agent"; id: string };
  limit?: number;
  /** Optional fold-expansion cap evaluated inside the same single SQL query when a Channel has foldable rows. */
  expandFoldedTo?: number;
  /** Estimated wire-byte cap per Channel enforced in SQL before JSONB aggregation (newest row always retained). */
  perChannelMaxBytes?: number;
  /** Estimated wire-byte cap across the whole batch enforced in SQL before JSONB aggregation. */
  totalMaxBytes?: number;
}

export interface BatchChannelHistoryTail {
  channelId: string;
  messages: Record<string, unknown>[];
  hasMore: boolean;
  /** True when SQL byte budgeting trimmed older rows from this Channel's tail. */
  byteTrimmed?: boolean;
  /** True when SQL already expanded foldable rows up to `expandFoldedTo` in the same query. */
  foldExpanded?: boolean;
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
  fold_expanded?: boolean;
  has_more?: boolean;
  byte_trimmed?: boolean;
  raw_rows: MessageRow[] | null;
}

interface BatchTailsEnvelope extends QueryResultRow {
  principal_authorized: boolean;
  tails: RawBatchTailRow[] | null;
}

const SELECT_TAIL_COLUMNS = qualifiedMessageHistoryColumns("m");
const SELECT_SERIALIZED_TAIL_COLUMNS = qualifiedMessageHistoryColumns("r");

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

function boundedByteBudget(value: number | undefined, fallback: number, field: string): number {
  if (value === undefined) return fallback;
  if (!Number.isSafeInteger(value) || value < MIN_BATCH_TAIL_BYTE_BUDGET || value > MAX_BATCH_TAIL_BYTE_BUDGET) {
    throw new MessageAuthorityError(
      "invalid_request",
      400,
      `${field} must be between ${MIN_BATCH_TAIL_BYTE_BUDGET} and ${MAX_BATCH_TAIL_BYTE_BUDGET}`,
    );
  }
  return value;
}

/**
 * Reads the newest `order=position` tail window for up to 32 Channels in one
 * Space in a single fenced `single_read` PostgreSQL query.
 *
 * Enforces both per-Channel and batch-wide wire-byte budgets inside SQL using
 * two-tier fair allocation (every Channel gets its newest fair-share slice in
 * tier 0 before any large Channel claims tier 1 bytes), and optionally expands
 * foldable Channels up to `expandFoldedTo` inside the same atomic SQL snapshot.
 * Per-Channel authorization is enforced fail-closed via `catalogReadChannelPredicateFromContext`.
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
  const expandLimit = input.expandFoldedTo === undefined
    ? limit
    : Math.min(MAX_BATCH_TAIL_LIMIT, Math.max(limit, Number(input.expandFoldedTo)));
  if (!Number.isSafeInteger(expandLimit) || expandLimit < limit || expandLimit > MAX_BATCH_TAIL_LIMIT) {
    throw new MessageAuthorityError(
      "invalid_request",
      400,
      `expandFoldedTo must be between 1 and ${MAX_BATCH_TAIL_LIMIT}`,
    );
  }
  const totalMaxBytes = boundedByteBudget(
    input.totalMaxBytes,
    DEFAULT_BATCH_TAIL_TOTAL_MAX_BYTES,
    "totalMaxBytes",
  );
  const perChannelMaxBytes = Math.min(
    totalMaxBytes,
    boundedByteBudget(
      input.perChannelMaxBytes,
      DEFAULT_BATCH_TAIL_PER_CHANNEL_MAX_BYTES,
      "perChannelMaxBytes",
    ),
  );
  // Tier-0 fair share reserves an equal slice for every Channel in the batch so
  // one large Channel never starves later Channels before their newest rows land.
  const fairTierBytes = Math.min(
    perChannelMaxBytes,
    Math.max(MIN_BATCH_TAIL_BYTE_BUDGET, Math.floor(totalMaxBytes / Math.max(channelIds.length, 1))),
  );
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
    name: "message_history_batch_tails_v6",
    text: `WITH batch_input AS (
        SELECT $1::text AS space_id, $2::text AS principal_id, $3::text AS principal_kind,
          $4::text[] AS requested_channel_ids, $5::integer AS per_channel_limit,
          $6::integer AS expand_limit, $7::bigint AS per_channel_max_bytes,
          $8::bigint AS total_max_bytes, $9::bigint AS fair_tier_bytes
      ), ${catalogPrincipalContextCte("batch_input")},
      authorized_targets AS MATERIALIZED (
        SELECT c.channel_id, c.space_id, req.ordinality::integer AS channel_ordinal
        FROM batch_input input
        CROSS JOIN principal_context context
        CROSS JOIN UNNEST(input.requested_channel_ids) WITH ORDINALITY AS req(channel_id, ordinality)
        JOIN data.channels c ON c.space_id = input.space_id AND c.channel_id = req.channel_id
        WHERE ${authorizedPredicate}
      ),
      base_rows AS MATERIALIZED (
        SELECT t.channel_ordinal, page_row.*,
          ROW_NUMBER() OVER (PARTITION BY t.channel_id ORDER BY page_row.eff_pos DESC, page_row.message_id DESC)::integer AS row_rank
        FROM authorized_targets t
        CROSS JOIN LATERAL (
          SELECT ${SELECT_TAIL_COLUMNS},
            (COALESCE(m.position, lpad(m.timeline_sequence::text, 19, '0')) COLLATE "C") AS eff_pos,
            ${estimatedMessageWireBytesSql("m")} AS est_bytes,
            ${foldableHistoryRowSql("m")} AS is_foldable
          FROM data.messages m
          WHERE m.space_id = t.space_id AND m.channel_id = t.channel_id AND m.deleted_at IS NULL
          ORDER BY (COALESCE(m.position, lpad(m.timeline_sequence::text, 19, '0')) COLLATE "C") DESC,
                   (m.message_id COLLATE "C") DESC
          LIMIT (SELECT per_channel_limit + 1 FROM batch_input)
        ) page_row
      ),
      channel_base_stats AS MATERIALIZED (
        SELECT t.channel_id, t.space_id, t.channel_ordinal,
          COUNT(b.message_id)::integer AS base_count,
          (
            (SELECT expand_limit > per_channel_limit FROM batch_input)
            AND COUNT(b.message_id) > (SELECT per_channel_limit FROM batch_input)
            AND COALESCE(SUM(b.est_bytes), 0) < (SELECT per_channel_max_bytes FROM batch_input)
            AND COALESCE(BOOL_OR(b.is_foldable), FALSE)
          ) AS should_expand
        FROM authorized_targets t
        LEFT JOIN base_rows b ON b.channel_id = t.channel_id
        GROUP BY t.channel_id, t.space_id, t.channel_ordinal
      ),
      extra_rows AS (
        SELECT s.channel_ordinal, page_row.*,
          (s.base_count + ROW_NUMBER() OVER (PARTITION BY s.channel_id ORDER BY page_row.eff_pos DESC, page_row.message_id DESC))::integer AS row_rank
        FROM channel_base_stats s
        CROSS JOIN LATERAL (
          SELECT ${SELECT_TAIL_COLUMNS},
            (COALESCE(m.position, lpad(m.timeline_sequence::text, 19, '0')) COLLATE "C") AS eff_pos,
            ${estimatedMessageWireBytesSql("m")} AS est_bytes,
            FALSE AS is_foldable
          FROM data.messages m
          WHERE s.should_expand
            AND m.space_id = s.space_id AND m.channel_id = s.channel_id AND m.deleted_at IS NULL
          ORDER BY (COALESCE(m.position, lpad(m.timeline_sequence::text, 19, '0')) COLLATE "C") DESC,
                   (m.message_id COLLATE "C") DESC
          OFFSET (SELECT per_channel_limit + 1 FROM batch_input)
          LIMIT (SELECT GREATEST(expand_limit - per_channel_limit, 0) FROM batch_input)
        ) page_row
      ),
      all_rows AS (
        SELECT * FROM base_rows
        UNION ALL
        SELECT * FROM extra_rows
      ),
      budget_ceiling AS MATERIALIZED (
        SELECT GREATEST(
          (SELECT total_max_bytes FROM batch_input)
          - 64
          - COALESCE((
              SELECT SUM((octet_length(s.channel_id) + 384)::bigint)
              FROM channel_base_stats s
              WHERE s.base_count = 0
            ), 0),
          0
        )::bigint AS effective_total_max_bytes
      ),
      channel_fetched_counts AS MATERIALIZED (
        SELECT r.channel_id,
          COUNT(*)::integer AS fetched_count,
          CASE WHEN s.should_expand
            THEN (SELECT expand_limit FROM batch_input)
            ELSE (SELECT per_channel_limit FROM batch_input)
          END AS effective_limit
        FROM all_rows r
        JOIN channel_base_stats s ON s.channel_id = r.channel_id
        GROUP BY r.channel_id, s.should_expand
      ),
      pre_budgeted_rows AS (
        SELECT r.*, c.effective_limit, c.fetched_count,
          SUM(r.est_bytes) OVER (PARTITION BY r.channel_id ORDER BY r.row_rank ASC) AS per_ch_est_cum_bytes
        FROM all_rows r
        JOIN channel_fetched_counts c ON c.channel_id = r.channel_id
        WHERE r.row_rank <= c.effective_limit
      ),
      pre_tiered_rows AS (
        SELECT p.*,
          CASE WHEN p.row_rank = 1 OR p.per_ch_est_cum_bytes <= ((SELECT fair_tier_bytes FROM batch_input) * 2)
            THEN 0 ELSE 1 END AS est_tier
        FROM pre_budgeted_rows p
        WHERE p.row_rank = 1
          OR p.per_ch_est_cum_bytes <= ((SELECT per_channel_max_bytes FROM batch_input) * 2)
      ),
      pre_total_rows AS (
        SELECT p.*,
          SUM(p.est_bytes) OVER (ORDER BY p.est_tier ASC, p.channel_ordinal ASC, p.row_rank ASC) AS total_est_cum_bytes
        FROM pre_tiered_rows p
      ),
      serialized_rows AS (
        SELECT r.channel_id, r.channel_ordinal, r.message_id, r.eff_pos, r.row_rank,
          r.effective_limit, r.fetched_count,
          serialized.row_json,
          (
            octet_length(serialized.row_json::text) + 2
            + CASE WHEN r.row_rank = 1 THEN octet_length(r.channel_id) + 384 ELSE 0 END
          )::bigint AS exact_wire_bytes
        FROM pre_total_rows r
        CROSS JOIN LATERAL (
          SELECT to_jsonb(out_row) AS row_json
          FROM (SELECT ${SELECT_SERIALIZED_TAIL_COLUMNS}, r.eff_pos) out_row
        ) serialized
        WHERE r.row_rank = 1
          OR r.est_tier = 0
          OR r.total_est_cum_bytes <= ((SELECT total_max_bytes FROM batch_input) * 2)
      ),
      per_channel_budgeted AS (
        SELECT r.*,
          SUM(r.exact_wire_bytes) OVER (PARTITION BY r.channel_id ORDER BY r.row_rank ASC) AS per_ch_cum_bytes
        FROM serialized_rows r
      ),
      per_channel_eligible AS (
        SELECT p.*,
          CASE WHEN p.row_rank = 1 OR p.per_ch_cum_bytes <= (SELECT fair_tier_bytes FROM batch_input)
            THEN 0 ELSE 1 END AS budget_tier
        FROM per_channel_budgeted p
        WHERE p.row_rank <= p.effective_limit
          AND (
            (p.row_rank = 1 AND p.per_ch_cum_bytes <= (SELECT effective_total_max_bytes FROM budget_ceiling))
            OR p.per_ch_cum_bytes <= (SELECT per_channel_max_bytes FROM batch_input)
          )
      ),
      total_budgeted AS (
        SELECT e.*,
          SUM(e.exact_wire_bytes) OVER (ORDER BY e.budget_tier ASC, e.channel_ordinal ASC, e.row_rank ASC) AS total_cum_bytes
        FROM per_channel_eligible e
      ),
      kept_rows AS MATERIALIZED (
        SELECT *
        FROM total_budgeted
        WHERE total_cum_bytes <= (SELECT effective_total_max_bytes FROM budget_ceiling)
      ),
      kept_stats AS (
        SELECT channel_id,
          COUNT(*)::integer AS kept_count,
          MAX(fetched_count)::integer AS fetched_count,
          MAX(effective_limit)::integer AS effective_limit
        FROM kept_rows
        GROUP BY channel_id
      ),
      channel_tails AS (
        SELECT s.channel_id, s.channel_ordinal,
          COALESCE((SELECT counter.content_revision FROM data.channel_content_counters counter
            WHERE counter.space_id = s.space_id AND counter.channel_id = s.channel_id LIMIT 1), 0)
            AS content_revision,
          COALESCE((SELECT hm.timeline_sequence FROM data.messages hm
            WHERE hm.space_id = s.space_id AND hm.channel_id = s.channel_id
            ORDER BY hm.timeline_sequence DESC LIMIT 1), 0) AS history_head_sequence,
          EXISTS (SELECT 1 FROM data.page_links pl
            WHERE pl.space_id = s.space_id AND pl.conversation_id = s.channel_id
              AND (pl.source = 'edit' OR pl.last_edited_at IS NOT NULL))
            AS has_page_edits,
          NOT EXISTS (SELECT 1 FROM data.page_links pl
            WHERE pl.space_id = s.space_id AND pl.conversation_id = s.channel_id)
          AND NOT EXISTS (SELECT 1 FROM data.page_cursor_trail ct
            WHERE ct.space_id = s.space_id AND ct.conversation_id = s.channel_id)
            AS empty_memory_context,
          s.should_expand AS fold_expanded,
          (COALESCE(ks.fetched_count, 0) > COALESCE(ks.kept_count, 0)) AS has_more,
          (COALESCE(ks.kept_count, 0) < LEAST(COALESCE(ks.fetched_count, 0),
            COALESCE(ks.effective_limit, (SELECT per_channel_limit FROM batch_input)))) AS byte_trimmed,
          COALESCE((
            SELECT jsonb_agg(k.row_json ORDER BY k.eff_pos ASC, k.message_id ASC)
            FROM kept_rows k
            WHERE k.channel_id = s.channel_id
          ), '[]'::jsonb) AS raw_rows
        FROM channel_base_stats s
        LEFT JOIN kept_stats ks ON ks.channel_id = s.channel_id
        WHERE s.base_count = 0 OR COALESCE(ks.kept_count, 0) > 0
      )
      SELECT context.authorized AS principal_authorized,
        COALESCE((SELECT jsonb_agg(to_jsonb(channel_tails) ORDER BY channel_tails.channel_ordinal ASC) FROM channel_tails), '[]'::jsonb) AS tails
      FROM principal_context context`,
    values: [
      spaceId,
      principalId,
      principalKind,
      channelIds,
      limit,
      expandLimit,
      perChannelMaxBytes,
      totalMaxBytes,
      fairTierBytes,
    ],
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
    const hasExplicitFlags = typeof row.has_more === "boolean";
    const hasMore = hasExplicitFlags ? row.has_more! : raw.length > limit;
    const shown = hasExplicitFlags ? raw : (hasMore ? raw.slice(raw.length - limit) : raw);
    tails.push({
      channelId: row.channel_id,
      messages: shown.map((entry) => serializeMessageRow(entry, iso)),
      hasMore,
      ...(row.byte_trimmed === true ? { byteTrimmed: true } : {}),
      ...(row.fold_expanded === true ? { foldExpanded: true } : {}),
      contentRevision: Number(row.content_revision ?? 0),
      historyHeadSequence: Number(row.history_head_sequence ?? 0),
      ...(row.empty_memory_context === true ? { emptyMemoryContext: true } : {}),
      ...(typeof row.has_page_edits === "boolean" ? { hasPageEdits: row.has_page_edits } : {}),
    });
  }
  return { tails };
}
