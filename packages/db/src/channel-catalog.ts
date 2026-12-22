import { checkedStoredIso } from "./stored-values.js";
import type { QueryResultRow } from "pg";

import type { AuthorityDatabase, DatabaseTransaction } from "./contracts.js";
import { singleReadStatements } from "./single-read-statements.js";
import {
  catalogPrincipalContextCte,
  catalogReadChannelPredicateFromContext,
} from "./channel-capability-policy.js";
import { readChannelInstances, withChannelInstanceRecords } from "./channel-agent-presence.js";
import {
  channelVisibilityScope,
  CHANNEL_ACTIVITY_MESSAGE_KIND,
  CHANNEL_QUIET_MESSAGE_KIND,
  COLLABORATOR_INSTRUCTION_MESSAGE_KIND,
  AGENT_INSTRUCTION_MESSAGE_KINDS,
  NORN_ASK_MESSAGE_PREFIX,
  type ChannelCatalogPageFilter,
  type ChannelCatalogPageView,
} from "@xmatrix/protocol";
import { serializeFreshInkCursorRow } from "./fresh-ink-cursor.js";
import { commandFields } from "./command-fields.js";
import { DatabaseContractError } from "./errors.js";
import { ControlError } from "./control-error.js";
import { messagePreviewColumnsSql, readMessagePreview, type MessagePreview } from "./message-preview.js";
import { declaredWaitStandsSql } from "./message-attention-wait.js";
import { PostgresSpacePlacementDirectory } from "./placement.js";
import { channelPresentation, channelIdentity, type ChannelPresentationRow } from "./channel-metadata.js";
import { hydrateMissingChannelPublicIds, PostgresPublicShareRouteDirectory } from "./public-share-routes.js";

export type { ChannelCatalogPageFilter, ChannelCatalogPageView };

/**
 * A conversation's newest message as stored. Its body is inside the payload
 * bundle, which the Hub decodes into the list preview (the message codec
 * lives there).
 */
export interface ChannelHeadMessage {
  messageId: string;
  sequence: number;
  authorKind: string;
  authorId: string;
  sentAt: string;
  editedAt?: string;
  recalledAt: string | null;
  /** The stored preview; when present, the payload fields are not read. */
  preview: MessagePreview | null;
  payloadBundleBase64: string | null;
  legacyBody: string | null;
}

export interface ChannelCatalogPageCursor {
  sortGroup: number;
  pinRank: number;
  ownActivityAt: string;
  channelId: string;
}

export interface ChannelCatalogPageInput {
  requestId: string;
  spaceId: string;
  principal: { kind: "user" | "agent"; id: string };
  view: ChannelCatalogPageView;
  filter: ChannelCatalogPageFilter;
  query?: string;
  cursor?: ChannelCatalogPageCursor;
  limit?: number;
  /** Omit aggregate counts so the bounded first page can return immediately. */
  includeCounts?: boolean;
  /** Read only the independent aggregate used by the deferred counts request. */
  countsOnly?: boolean;
}

export interface ChannelCatalogAttentionInput {
  requestId: string;
  spaceId: string;
  principal: { kind: "user" | "agent"; id: string };
}

/** One Channel's attention as a catalog row carries it. */
export interface ChannelCatalogAttentionSummary {
  channelId: string;
  unreadAttentionCount: number;
  lastAttentionAt?: string;
  lastMessageId?: string;
  lastMessageSequence?: number;
  primaryTriggerKind?: string;
  updatedAt: string;
}

/** A waiting Channel as its catalog row carries it: the summary and the stored message that waits. */
export interface ChannelCatalogAttention {
  attention: ChannelCatalogAttentionSummary;
  waitingMessage?: ChannelHeadMessage;
}

export interface ChannelCatalogResolveInput {
  requestId: string;
  spaceId: string;
  principal: { kind: "user" | "agent"; id: string };
  channelIds: string[];
  /** Compatibility selector for public links minted before exact IDs were embedded. */
  routeToken?: string;
  /** False returns metadata only; member/presence fields are omitted, not cleared. */
  includeParticipants?: boolean;
  /**
   * Instance ids the reader holds. Each resolved Channel answers for its own
   * ids exactly, ended ones included, in `missingInstanceIds` when gone.
   */
  knownInstanceIds?: readonly string[];
}

interface CatalogRow extends ChannelPresentationRow, CatalogAttentionRow {
  activity_at: string | Date;
  created_by_fallback: string;
  history_head_sequence: string | number;
  content_revision: string | number;
  read_sequence: string | number;
  cursor_updated_at?: string | Date | null;
  fresh_ink_seen_at?: string | Date | null;
  fresh_ink_seen_blocks?: unknown;
  visible_human_ids: string[] | null;
  head_message_id: string | null;
  head_timeline_sequence: string | number | null;
  head_edited_at: string | Date | null;
  head_sent_at: string | Date | null;
  head_author_kind: string | null;
  head_author_id: string | null;
  head_recalled_at: string | Date | null;
  head_preview_json: unknown;
  head_payload_bundle_base64: string | null;
  head_legacy_body: string | null;
  sort_group: string | number;
  pin_rank: string | number;
}

interface StatsRow extends QueryResultRow {
  principal_authorized: boolean;
  commit_sequence: string | number;
  active_count: string | number;
  unread_count: string | number;
  mentions_count: string | number;
}

interface CatalogPageEnvelope extends QueryResultRow {
  principal_authorized: boolean;
  commit_sequence: string | number;
  page_rows: CatalogRow[];
  open_space_member_ids: string[] | null;
}

interface CatalogResolveRow extends CatalogRow {
  requested_channel_id: string;
  requested_route_token: string | null;
}

/** What waits on the principal in one Channel: the aggregate of its attention rows and the newest of their messages. */
interface CatalogAttentionRow {
  channel_id: string;
  attention_count: string | number | null;
  last_attention_at: string | Date | null;
  last_attention_message_id: string | null;
  last_attention_sequence: string | number | null;
  last_attention_kind: string | null;
  waiting_message_id: string | null;
  waiting_sent_at: string | Date | null;
  waiting_author_kind: string | null;
  waiting_author_id: string | null;
  waiting_recalled_at: string | Date | null;
  waiting_preview_json: unknown;
  waiting_payload_bundle_base64: string | null;
  waiting_legacy_body: string | null;
}

interface CatalogAttentionEnvelope extends QueryResultRow {
  principal_authorized: boolean;
  attention_rows: CatalogAttentionRow[] | null;
}

interface CatalogResolveEnvelope extends QueryResultRow {
  principal_authorized: boolean;
  resolved_rows: CatalogResolveRow[];
  open_space_member_ids: string[] | null;
}

const { text: bounded } = commandFields((field) => new DatabaseContractError(`${field} is invalid`));

const UUID_MAX = (1n << 128n) - 1n;
const BASE36_DIGITS = "0123456789abcdefghijklmnopqrstuvwxyz";

function base36Integer(value: string): bigint | null {
  let result = 0n;
  for (const character of value) {
    const digit = BASE36_DIGITS.indexOf(character);
    if (digit < 0) return null;
    result = result * 36n + BigInt(digit);
  }
  return result;
}

function uuidFromInteger(value: bigint): string {
  const hex = value.toString(16).padStart(32, "0");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

/**
 * A legacy route token is the first ten base36 digits of a UUID interpreted as
 * one 128-bit integer. Reconstruct its narrow numeric ranges so PostgreSQL can
 * use the existing channel_id primary-key index without scanning the Space.
 */
export function legacyChannelRouteUuidRanges(routeToken: string): Array<{
  lowerChannelId: string;
  upperChannelId: string;
}> {
  const normalized = routeToken.trim().toLowerCase();
  if (!/^c[a-z0-9]{8,12}$/u.test(normalized)) return [];
  const prefix = normalized.slice(1);
  const prefixValue = base36Integer(prefix);
  if (prefixValue === null) return [];
  const ranges: Array<{ lowerChannelId: string; upperChannelId: string }> = [];
  // A 128-bit integer has at most 25 base36 digits. Account for shorter UUID
  // encodings because BigInt.toString(36) has no leading zero padding.
  for (let digits = prefix.length; digits <= 25; digits += 1) {
    const suffixFactor = 36n ** BigInt(digits - prefix.length);
    const minimumForDigits = digits === 1 ? 0n : 36n ** BigInt(digits - 1);
    const lower = [prefixValue * suffixFactor, minimumForDigits]
      .reduce((maximum, candidate) => candidate > maximum ? candidate : maximum, 0n);
    const upper = [(prefixValue + 1n) * suffixFactor - 1n, UUID_MAX]
      .reduce((minimum, candidate) => candidate < minimum ? candidate : minimum, UUID_MAX);
    if (lower <= upper) {
      ranges.push({ lowerChannelId: uuidFromInteger(lower), upperChannelId: uuidFromInteger(upper) });
    }
  }
  return ranges;
}

function catalogRequest(input: { requestId: string; spaceId: string; principal: { id: string } }) {
  return { requestId: bounded(input.requestId, "requestId", 200), spaceId: bounded(input.spaceId, "spaceId"),
    principalId: bounded(input.principal.id, "principal.id") };
}

const iso = (value: string | Date) => checkedStoredIso(value,
  () => new DatabaseContractError("catalog timestamp is invalid"));

function safeCount(value: string | number | null | undefined): number {
  const result = Number(value ?? 0);
  if (!Number.isSafeInteger(result) || result < 0) {
    throw new DatabaseContractError("catalog count is invalid");
  }
  return result;
}

/** The stored message that holds the principal's attention, when the row read one. */
function waitingMessage(row: CatalogAttentionRow): { waitingMessage?: ChannelHeadMessage } {
  if (!row.waiting_message_id || !row.waiting_sent_at || row.last_attention_sequence === null) return {};
  return { waitingMessage: {
    messageId: row.waiting_message_id,
    sequence: safeCount(row.last_attention_sequence),
    authorKind: row.waiting_author_kind ?? "user",
    authorId: row.waiting_author_id ?? "",
    sentAt: iso(row.waiting_sent_at),
    recalledAt: row.waiting_recalled_at ? iso(row.waiting_recalled_at) : null,
    preview: readMessagePreview(row.waiting_preview_json),
    payloadBundleBase64: row.waiting_payload_bundle_base64,
    legacyBody: row.waiting_legacy_body,
  } };
}

/** What waits on the principal in one Channel, from its aggregated attention rows. */
function attentionSummary(row: CatalogAttentionRow, activityAt?: string): ChannelCatalogAttentionSummary {
  const lastAttentionAt = row.last_attention_at ? iso(row.last_attention_at) : undefined;
  const updatedAt = lastAttentionAt ?? activityAt;
  if (!updatedAt) throw new DatabaseContractError("catalog attention time is invalid");
  return {
    channelId: row.channel_id,
    unreadAttentionCount: safeCount(row.attention_count),
    ...(lastAttentionAt ? { lastAttentionAt } : {}),
    ...(row.last_attention_message_id ? { lastMessageId: row.last_attention_message_id } : {}),
    ...(row.last_attention_sequence === null ? {}
      : { lastMessageSequence: safeCount(row.last_attention_sequence) }),
    ...(row.last_attention_kind ? { primaryTriggerKind: row.last_attention_kind } : {}),
    updatedAt,
  };
}

/**
 * An open Channel's Human members are exactly the Space's members. Live Human
 * presence is overlaid at the Hub read boundary from RelayRuntime sessions, and
 * that overlay can only report the members a response names — so every catalog
 * response that serializes `memberPresence` must carry this list, or the Humans
 * the client lists silently have no presence to report.
 */
export async function openChannelHumanMemberIdsBySpace(
  transaction: DatabaseTransaction,
  spaceId: string,
  rows: readonly { mode: string }[],
  statementName = "channel_catalog_open_space_members_v2",
): Promise<Record<string, string[]>> {
  if (!rows.some((row) => row.mode === "open")) return {};
  const members = await transaction.query<QueryResultRow & { user_id: string }>({
    name: statementName,
    text: `SELECT user_id FROM data.space_members
      WHERE space_id = $1 ORDER BY user_id LIMIT 10000`,
    values: [spaceId], maxRows: 10_000,
  });
  return members.length > 0
    ? { [spaceId]: members.map((row) => `user:${row.user_id}`) }
    : {};
}

function serialize(
  row: CatalogRow,
  memberPresence: Record<string, unknown> = {},
): Record<string, unknown> {
  const { metadata, createdBy } = channelPresentation(row);
  const historyHeadSequence = safeCount(row.history_head_sequence);
  const readSequence = safeCount(row.read_sequence);
  const freshInkReadState = serializeFreshInkCursorRow(row);
  const attentionCount = safeCount(row.attention_count);
  // Chat-list clients (desktop/mobile flat views) rank and render from the
  // serialized Channel's updatedAt. Message appends advance activity_at but not
  // updated_at, so a busy Channel would otherwise rank by its last config write
  // and sink below idle Channels — the exact reason a continuously updating
  // Channel never reaches the top of the flat list. The legacy list-channels
  // read already folds the newest message into updatedAt
  // (channel-catalog-read.ts); the paged catalog keeps that same contract.
  const activityAt = iso(row.activity_at);
  const rowUpdatedAt = iso(row.updated_at);
  const updatedAt = Date.parse(activityAt) > Date.parse(rowUpdatedAt)
    ? activityAt
    : rowUpdatedAt;
  return {
    ...channelIdentity(row),
    messageCount: historyHeadSequence,
    historyHeadSequence,
    readSequence,
    ...(freshInkReadState ? { freshInkReadState } : {}),
    contentAuthority: { protocolVersion: 1, contentRevision: safeCount(row.content_revision) },
    projectionCacheScopeId: channelVisibilityScope({ mode: row.mode, channelId: row.channel_id, spaceId: row.space_id }),
    ...(metadata ? { metadata } : {}),
    ...(row.mode === "closed"
      ? { visibleHumanMemberIds: (row.visible_human_ids ?? []).map((id) => `user:${id}`).sort() }
      : {}),
    memberPresence,
    memberReadSequences: {},
    ...(attentionCount > 0 ? { attention: attentionSummary(row, activityAt) } : {}),
    ...(createdBy ? { createdBy } : {}),
    createdAt: iso(row.created_at),
    updatedAt,
    ...(row.head_message_id && row.head_sent_at ? { headMessage: {
      messageId: row.head_message_id,
      sequence: safeCount(row.head_timeline_sequence),
      ...(row.head_edited_at ? { editedAt: iso(row.head_edited_at) } : {}),
      authorKind: row.head_author_kind ?? "user",
      authorId: row.head_author_id ?? "",
      sentAt: iso(row.head_sent_at),
      recalledAt: row.head_recalled_at ? iso(row.head_recalled_at) : null,
      preview: readMessagePreview(row.head_preview_json),
      payloadBundleBase64: row.head_payload_bundle_base64,
      legacyBody: row.head_legacy_body,
    } satisfies ChannelHeadMessage } : {}),
    // The newest message that waits on the reader, so a list can say who waits and on what.
    ...(attentionCount > 0 ? waitingMessage(row) : {}),
  };
}

const PRINCIPAL_CONTEXT_CTE = catalogPrincipalContextCte("catalog_input");

const AUTHORIZED_CHANNEL_PREDICATE = catalogReadChannelPredicateFromContext({
  channelAlias: "c",
  principalKindSql: "input.principal_kind",
  principalIdSql: "input.principal_id",
  contextAlias: "context",
});

/**
 * Every Channel of the Space the principal may read, carrying only the narrow
 * keys needed for ranking/filtering before `LIMIT`. Wide presentation fields
 * (`name`, `metadata_json`, `data.spaces`) are loaded only for the bounded
 * page in `page_rows`.
 */
function authorizedChannelsForPageCte(view: ChannelCatalogPageView): string {
  const searchColumn = view === "search" ? "LOWER(c.name) AS name_key_search," : "";
  return `authorized_channels AS MATERIALIZED (
  SELECT c.channel_id,c.space_id,${searchColumn}
    GREATEST(c.updated_at,COALESCE(c.activity_at,c.updated_at)) AS activity_at
  FROM data.channels c
  CROSS JOIN catalog_input input
  CROSS JOIN principal_context context
  WHERE c.space_id=$1::text ${pageChannelFilterSql(view)} AND ${AUTHORIZED_CHANNEL_PREDICATE}
)`;
}

/**
 * Narrow authorized Channel IDs for `channel_catalog_counts`: no `data.spaces`
 * join, no `metadata_json` / `LOWER(c.name)`, and no intermediate tuplestore.
 */
const AUTHORIZED_CHANNELS_FOR_COUNTS_CTE = `authorized_channels AS (
  SELECT c.channel_id,c.space_id
  FROM data.channels c
  CROSS JOIN catalog_input input
  CROSS JOIN principal_context context
  WHERE c.space_id=$1::text AND ${AUTHORIZED_CHANNEL_PREDICATE}
)`;

/**
 * Resolve and attention read only targeted Channels, so leaving the CTE
 * unmaterialized lets PostgreSQL reach those rows by the Channel primary key.
 */
const RESOLVE_AUTHORIZED_CHANNELS_CTE = `authorized_channels AS NOT MATERIALIZED (
  SELECT c.channel_id,c.space_id,c.name,c.mode,c.public_id,c.public_slug,c.published_at,
    c.metadata_json,c.version,c.created_at,c.updated_at,LOWER(c.name) AS name_key_search,
    GREATEST(c.updated_at,COALESCE(c.activity_at,c.updated_at)) AS activity_at,
    s.owner_user_id AS created_by_fallback
  FROM data.channels c
  JOIN data.spaces s ON s.space_id=c.space_id
  CROSS JOIN catalog_input input
  CROSS JOIN principal_context context
  WHERE c.space_id=input.space_id AND ${AUTHORIZED_CHANNEL_PREDICATE}
)`;

function pageChannelFilterSql(view: ChannelCatalogPageView): string {
  if (view === "intake") return "AND c.metadata_json->>'intakeOf' IS NOT NULL";
  if (view === "flat") {
    return "AND (c.metadata_json->>'intakeOf' IS NULL OR c.metadata_json->>'intakeOf'=input.principal_id)";
  }
  return "AND (input.search_query='' OR LOWER(c.name) LIKE '%'||input.search_query||'%')";
}

/* Historical system transition message kinds retired in favor of in-place block
   state mutations (`questionnaireState` / `commandResult`) or `xmatrix.quiet`.
   Kept out of list previews while `NOT_FOR_READING_KINDS` stays locked to the
   exact partial-index predicate of `messages_channel_readable_timeline_v3_idx`
   (0323) so unread probes remain pure Index-Only Scans (`Heap Fetches: 0`). */
const RETIRED_TRANSITION_NOTICE_KINDS = [
  "xmatrix.system.control-switch",
  "xmatrix.questionnaire.withdrawn",
  "xmatrix.system.parameter-control",
  "xmatrix.system.settings-ready",
  "xmatrix.system.turn-retry",
  "xmatrix.system.stop-result",
  COLLABORATOR_INSTRUCTION_MESSAGE_KIND,
] as const;

/* Messages nobody needs to read: activity entries (docs/design/conversation-activity.md
   §3.2), human-side quiet live sources (`xmatrix.quiet`), instructions to one Agent
   Instance, and the switch receipt an older Hub posted before a command's answer sat on
   the command itself. Must match `messages_channel_readable_timeline_v3_idx` (0323). */
const NOT_FOR_READING_KINDS = [CHANNEL_ACTIVITY_MESSAGE_KIND, CHANNEL_QUIET_MESSAGE_KIND,
  ...AGENT_INSTRUCTION_MESSAGE_KINDS, "xmatrix.system.control-switch"].map((kind) => `'${kind}'`).join(",");
/* What a list row previews: the newest message a person reads, never an instruction or quiet live source. */
const NOT_FOR_PREVIEW_KINDS = [CHANNEL_QUIET_MESSAGE_KIND, ...AGENT_INSTRUCTION_MESSAGE_KINDS,
  ...RETIRED_TRANSITION_NOTICE_KINDS].map((kind) => `'${kind}'`).join(",");
/* A question an Agent asked with a command is read on its card: its program and its end are the asker's
   alone (isNornAskProgramMessage), so they neither preview nor need reading. */
const notNornAskSql = (alias: string): string => `${alias}.message_id NOT LIKE '${NORN_ASK_MESSAGE_PREFIX}%'
        AND ${alias}.message_id NOT LIKE 'norn-end:${NORN_ASK_MESSAGE_PREFIX}%'`;
/* Historical Norn harness-answer envelopes settled a card in place; newer rows are already stored as
   `xmatrix.quiet`, so only preview/edit fallbacks need this legacy message-id filter (keeping the
   readable-timeline partial-index predicate untouched for Index-Only Scan probes). */
const notHistoricalHarnessAnswerSql = (alias: string): string =>
  `${alias}.message_id NOT LIKE 'norn-harness-answer:%'`;

/* The newest message rides every catalog row so chat lists render its preview
   from the same read that ranks the row; a list that only learns previews from
   live pushes shows "No messages yet" (or an old preview beside a newer time)
   for every conversation that stayed quiet since the page loaded. */
const HEAD_MESSAGE_COLUMNS = `message.message_id,message.message_kind,message.timeline_sequence,message.sent_at,
  message.author_kind,message.author_id,message.recalled_at,
  ${messagePreviewColumnsSql("message")}`;
const HEAD_IS_PREVIEW_SQL = `(head.message_id IS NOT NULL AND head.message_kind NOT IN (${NOT_FOR_PREVIEW_KINDS})
  AND ${notNornAskSql("head")} AND ${notHistoricalHarnessAnswerSql("head")})`;
const PREVIEW_FALLBACK_JOIN = `LEFT JOIN LATERAL (
  SELECT ${HEAD_MESSAGE_COLUMNS} FROM data.messages message
  WHERE head.message_id IS NOT NULL AND NOT ${HEAD_IS_PREVIEW_SQL}
    AND message.space_id=channel.space_id AND message.channel_id=channel.channel_id
    AND message.deleted_at IS NULL AND message.message_kind NOT IN (${NOT_FOR_PREVIEW_KINDS})
    AND ${notNornAskSql("message")} AND ${notHistoricalHarnessAnswerSql("message")}
  ORDER BY message.timeline_sequence DESC LIMIT 1
) preview_fallback ON TRUE
LEFT JOIN LATERAL (
  SELECT ${HEAD_MESSAGE_COLUMNS},message.edited_at
  FROM data.message_mutations change
  JOIN data.messages message ON message.space_id=change.space_id
    AND message.message_id=change.message_id
    -- IS NOT DISTINCT FROM (both columns NOT NULL) keeps the EquivalenceClass
    -- from swapping messages_pkey for a channel-wide scan.
    AND message.channel_id IS NOT DISTINCT FROM change.channel_id
    AND message.edited_at=change.occurred_at
  WHERE change.space_id=channel.space_id AND change.channel_id=channel.channel_id
    AND change.occurred_at > COALESCE(preview_fallback.sent_at,head.sent_at)
    AND change.mutation_kind='edit'
    AND message.deleted_at IS NULL AND message.recalled_at IS NULL
    AND message.author_kind IN ('user','agent') AND message.message_kind NOT IN (${NOT_FOR_READING_KINDS})
    AND ${notNornAskSql("message")} AND ${notHistoricalHarnessAnswerSql("message")}
  ORDER BY change.occurred_at DESC, message.timeline_sequence DESC LIMIT 1
) latest_edit ON TRUE`;

// The append head still owns history coverage and unread counts. Only the
// preview follows a later text edit. Use the channel mutation index after
// the latest visible append, never a sort of the entire message history.
const HEAD_MESSAGE_FIELDS = `
  GREATEST(
    COALESCE((SELECT counter.content_revision FROM data.channel_content_counters counter
      WHERE counter.space_id=channel.space_id AND counter.channel_id=channel.channel_id),0),
    COALESCE((SELECT doc.content_revision FROM data.channel_documents doc
      WHERE doc.space_id=channel.space_id AND doc.channel_id=channel.channel_id),0)
  ) AS content_revision,
  latest_edit.edited_at AS head_edited_at,
  ${["message_id", "timeline_sequence", "sent_at", "author_kind", "author_id", "recalled_at",
    "preview_json", "payload_bundle_base64", "legacy_body"].map((field) =>
    `CASE WHEN latest_edit.message_id IS NOT NULL THEN latest_edit.${field}
      WHEN ${HEAD_IS_PREVIEW_SQL} THEN head.${field} ELSE preview_fallback.${field} END AS head_${field},`
  ).join("\n")}`;

/* The newest message that holds the principal's attention rides the row too. */
const WAITING_MESSAGE_FIELDS = `
  waiting.message_id AS waiting_message_id,waiting.sent_at AS waiting_sent_at,
  waiting.author_kind AS waiting_author_kind,waiting.author_id AS waiting_author_id,
  waiting.recalled_at AS waiting_recalled_at,waiting.preview_json AS waiting_preview_json,
  waiting.payload_bundle_base64 AS waiting_payload_bundle_base64,
  waiting.legacy_body AS waiting_legacy_body,`;
// Guard inside LATERAL so a missing wait skips the scan entirely. The sequence
// is unique per Channel, so checking deletion after the lookup preserves the
// result and keeps the partial position index out of this timeline probe.
const WAITING_MESSAGE_JOIN = `LEFT JOIN LATERAL (
  SELECT ${HEAD_MESSAGE_COLUMNS},message.deleted_at FROM data.messages message
  WHERE attention.last_attention_sequence IS NOT NULL
    AND message.space_id=channel.space_id AND message.channel_id=channel.channel_id
    AND message.timeline_sequence=attention.last_attention_sequence
  LIMIT 1
) waiting ON waiting.deleted_at IS NULL`;

const CATALOG_SUBJECT_ID_PARAM_SQL = "$3::text||':'||$2::text";

/**
 * Single-row array of Channel IDs currently holding the principal's attention
 * in the Space: declared waits via the partial `awaiting_response` index, plus
 * unread mentions/replies/broadcasts via an index-only `MAX(timeline_sequence)`
 * group scan on `message_attention_subject_idx`. Direct `$1`/`$2`/`$3` filters
 * (instead of CTE column joins) ensure PostgreSQL pushes `(space_id, subject_id)`
 * into `message_attention` and `delivery_cursors` index scans even under Hash
 * Right Join or generic prepared plans.
 */
function attendedChannelsCte(): string {
  return `attended AS MATERIALIZED (
  SELECT COALESCE(ARRAY_AGG(channel_id), ARRAY[]::text[]) AS channel_ids
  FROM (
    SELECT DISTINCT attention.channel_id
    FROM principal_context context
    JOIN data.message_attention attention
      ON attention.space_id=$1::text AND attention.subject_id=${CATALOG_SUBJECT_ID_PARAM_SQL}
    WHERE context.authorized AND attention.awaiting_response AND ${declaredWaitStandsSql("attention")}
    UNION
    SELECT latest.channel_id
    FROM (
      SELECT attention.channel_id,MAX(attention.timeline_sequence) AS max_sequence
      FROM principal_context context
      JOIN data.message_attention attention
        ON attention.space_id=$1::text AND attention.subject_id=${CATALOG_SUBJECT_ID_PARAM_SQL}
      WHERE context.authorized
      GROUP BY attention.channel_id
    ) latest
    LEFT JOIN data.delivery_cursors cursor_row
      ON cursor_row.space_id=$1::text AND cursor_row.subject_id=${CATALOG_SUBJECT_ID_PARAM_SQL}
        AND cursor_row.channel_id=latest.channel_id
    WHERE latest.max_sequence>COALESCE(cursor_row.acknowledged_sequence,0)
  ) waiting
)`;
}

/**
 * How far the principal has read a conversation. Activity entries after the
 * cursor need no reading (docs/design/conversation-activity.md §3.2), so a
 * reader who has read every message before them has read the conversation:
 * the effective position is just before the first unread message that is not
 * activity, or the head when there is none. Derived here; no cursor moves on
 * anyone's behalf.
 */
function effectiveReadSequenceSql(head: string): string {
  return `CASE WHEN ${head}<=COALESCE(cursor_row.acknowledged_sequence,0)
    THEN COALESCE(cursor_row.acknowledged_sequence,0)
    ELSE COALESCE((
      SELECT unread.timeline_sequence-1 FROM data.messages unread
      WHERE unread.space_id=channel.space_id AND unread.channel_id=channel.channel_id
        AND unread.deleted_at IS NULL
        AND unread.timeline_sequence>COALESCE(cursor_row.acknowledged_sequence,0)
        AND unread.message_kind NOT IN (${NOT_FOR_READING_KINDS}) AND ${notNornAskSql("unread")}
      ORDER BY unread.timeline_sequence ASC LIMIT 1
    ),${head}) END`;
}

/**
 * Aggregates active attention rows once for the bounded set of target Channels
 * (at most 51 in `page` or 200 in `resolve`), replacing per-Channel nested
 * LATERAL UNION scans with one Space-scoped index pass.
 */
function targetAttentionCte(targetCteName: string): string {
  return `target_cursors AS MATERIALIZED (
    SELECT t.channel_id,
      COALESCE(cursor_row.acknowledged_sequence,0) AS acknowledged_sequence,
      cursor_row.updated_at AS cursor_updated_at,
      cursor_row.fresh_ink_seen_at,
      cursor_row.fresh_ink_seen_blocks
    FROM (SELECT DISTINCT channel_id FROM ${targetCteName}) t
    LEFT JOIN data.delivery_cursors cursor_row
      ON cursor_row.space_id=$1::text AND cursor_row.channel_id=t.channel_id
        AND cursor_row.subject_id=${CATALOG_SUBJECT_ID_PARAM_SQL}
  ), target_attention AS MATERIALIZED (
    SELECT item.channel_id,
      COUNT(*)::bigint AS attention_count,
      MAX(item.created_at) AS last_attention_at,
      (ARRAY_AGG(item.message_id ORDER BY item.timeline_sequence DESC))[1]
        AS last_attention_message_id,
      MAX(item.timeline_sequence) AS last_attention_sequence,
      (ARRAY_AGG(item.kind ORDER BY item.timeline_sequence DESC))[1]
        AS last_attention_kind
    FROM (
      SELECT item.channel_id,item.message_id,item.timeline_sequence,item.kind,item.created_at
      FROM data.message_attention item
      WHERE item.space_id=$1::text
        AND item.subject_id=${CATALOG_SUBJECT_ID_PARAM_SQL}
        AND item.channel_id IN (SELECT channel_id FROM target_cursors)
        AND ${declaredWaitStandsSql("item")}
      UNION
      SELECT item.channel_id,item.message_id,item.timeline_sequence,item.kind,item.created_at
      FROM data.message_attention item
      JOIN target_cursors cursor_row ON cursor_row.channel_id=item.channel_id
      WHERE item.space_id=$1::text
        AND item.subject_id=${CATALOG_SUBJECT_ID_PARAM_SQL}
        AND item.timeline_sequence>cursor_row.acknowledged_sequence
    ) item
    GROUP BY item.channel_id
  )`;
}

/** Whether anything after the principal's cursor needs reading. */
const UNREAD_MESSAGE_EXISTS_SQL = `EXISTS (SELECT 1 FROM data.messages message
      WHERE message.space_id=channel.space_id AND message.channel_id=channel.channel_id
        AND message.deleted_at IS NULL
        AND message.timeline_sequence>COALESCE(cursor_row.acknowledged_sequence,0)
        AND message.message_kind NOT IN (${NOT_FOR_READING_KINDS}) AND ${notNornAskSql("message")})`;

function catalogIndexCtes(filter: ChannelCatalogPageFilter, view: ChannelCatalogPageView): string {
  const searchColumn = view === "search" ? ",channel.name_key_search" : "";
  const pinsCte = `, pins AS MATERIALIZED (
    SELECT pin_value.channel_id,pin_value.ordinality::int AS pin_rank
    FROM data.user_space_channel_view_preferences preference
    CROSS JOIN catalog_input input
    CROSS JOIN LATERAL jsonb_array_elements_text(preference.pinned_channel_ids_json)
      WITH ORDINALITY AS pin_value(channel_id, ordinality)
    WHERE input.principal_kind='user' AND preference.space_id=input.space_id
      AND preference.user_id=input.principal_id
  )`;
  if (filter === "all") {
    // View predicates already ran in authorized_channels; avoid a second
    // full-width materialization and skip delivery_cursors until page_rows.
    return `${pinsCte}, catalog_index AS (
    SELECT channel.channel_id,channel.activity_at${searchColumn},pin.pin_rank
    FROM authorized_channels channel
    LEFT JOIN pins pin ON pin.channel_id=channel.channel_id
  )`;
  }
  return `${pinsCte}, ${attendedChannelsCte()}, catalog_index AS MATERIALIZED (
    SELECT channel.channel_id,channel.activity_at${searchColumn},pin.pin_rank,
      (channel.channel_id = ANY(attended.channel_ids) OR ${UNREAD_MESSAGE_EXISTS_SQL}) AS has_unread_or_attention
    FROM authorized_channels channel
    CROSS JOIN attended
    LEFT JOIN pins pin ON pin.channel_id=channel.channel_id
    LEFT JOIN data.delivery_cursors cursor_row
      ON cursor_row.space_id=$1::text AND cursor_row.subject_id=${CATALOG_SUBJECT_ID_PARAM_SQL}
        AND cursor_row.channel_id=channel.channel_id
  )`;
}

function filterSql(filter: ChannelCatalogPageFilter): string {
  if (filter === "unread") {
    return "has_unread_or_attention";
  }
  return "TRUE";
}

/**
 * Every conversation the principal may read, whatever Channel it once sat
 * under and whether or not it was archived: how work is organized lives in
 * pages, so the list only answers what is active.
 */
function viewSql(view: ChannelCatalogPageView, filter: ChannelCatalogPageFilter): {
  selection: string;
  sortGroup: string;
} {
  const matching = filterSql(filter);
  if (view === "intake") return {
    selection: matching,
    sortGroup: "0",
  };
  if (view === "flat") return {
    selection: matching,
    sortGroup: "CASE WHEN v.pin_rank IS NULL THEN 1 ELSE 0 END",
  };
  return {
    selection: "TRUE",
    sortGroup: `CASE WHEN v.name_key_search=(SELECT search_query FROM catalog_input) THEN 0
      WHEN v.name_key_search LIKE (SELECT search_query FROM catalog_input)||'%' THEN 1 ELSE 2 END`,
  };
}

export class PostgresChannelCatalogRepository {
  private readonly placements: PostgresSpacePlacementDirectory;
  private readonly publicShareRoutes: PostgresPublicShareRouteDirectory;

  constructor(
    private readonly database: AuthorityDatabase,
    private readonly ownsRequestSession = false,
  ) {
    if (database.cacheMode !== "disabled") {
      throw new DatabaseContractError("Channel catalog requires uncached PostgreSQL");
    }
    this.placements = new PostgresSpacePlacementDirectory(database);
    this.publicShareRoutes = new PostgresPublicShareRouteDirectory(database);
  }

  private async withRequestSession<T>(
    operation: (repository: PostgresChannelCatalogRepository) => Promise<T>,
  ): Promise<T> {
    const session = this.database.openSession();
    try {
      return await operation(new PostgresChannelCatalogRepository(session, true));
    } finally {
      await session.close();
    }
  }

  /**
   * Read statements on the Space's active placement. Each statement checks
   * its fence; the router reroutes a read once if that placement went stale.
   */
  private async withPlacedReads<T>(
    requestId: string,
    operation: string,
    spaceId: string,
    callback: (transaction: DatabaseTransaction, placement: { spaceId: string; shardId: string; placementEpoch: number }) => Promise<T>,
  ): Promise<T> {
    const placement = await this.placements.find({ requestId, operation: `${operation}.placement` }, spaceId);
    if (!placement) throw new ControlError("space_not_found", 404, "Space not found");
    if (placement.state !== "active" || placement.targetShardId !== null) {
      throw new ControlError("space_placement_unavailable", 503, "Space placement is unavailable", true);
    }
    const activePlacement = { spaceId, shardId: placement.shardId, placementEpoch: placement.placementEpoch };
    return callback(singleReadStatements(this.database, {
      requestId, operation,
      placement: activePlacement,
    }), activePlacement);
  }

  private async hydrateCatalogPublicIds(
    requestId: string,
    spaceId: string,
    placement: { spaceId: string; shardId: string; placementEpoch: number } | null,
    channels: readonly Record<string, unknown>[],
  ): Promise<void> {
    if (!placement || !channels.some((ch) => !ch.publicId)) return;
    await hydrateMissingChannelPublicIds(this.database, this.publicShareRoutes, {
      requestId,
      spaceId,
      channels,
      placement,
    });
  }

  async page(input: ChannelCatalogPageInput): Promise<Record<string, unknown>> {
    if (!this.ownsRequestSession) {
      return this.withRequestSession((repository) => repository.page(input));
    }
    const { requestId, spaceId, principalId } = catalogRequest(input);
    const query = (input.query ?? "").trim().toLocaleLowerCase().slice(0, 200);
    const limit = Math.min(Math.max(Number(input.limit ?? 50), 1), 50);
    if (!Number.isSafeInteger(limit)) throw new DatabaseContractError("limit is invalid");
    let activePlacement: { spaceId: string; shardId: string; placementEpoch: number } | null = null;
    const result = await this.withPlacedReads(
      requestId, "channel-catalog.page", spaceId, async (transaction, placement) => {
      activePlacement = placement;
      const selected = viewSql(input.view, input.filter);
      const cursor = input.cursor;
      const cursorSql = cursor ? `AND (
        sort_group>(SELECT cursor_sort_group FROM catalog_input)
        OR (sort_group=(SELECT cursor_sort_group FROM catalog_input)
          AND pin_sort>(SELECT cursor_pin_rank FROM catalog_input))
        OR (sort_group=(SELECT cursor_sort_group FROM catalog_input)
          AND pin_sort=(SELECT cursor_pin_rank FROM catalog_input)
          AND activity_at<(SELECT cursor_activity_at FROM catalog_input))
        OR (sort_group=(SELECT cursor_sort_group FROM catalog_input)
          AND pin_sort=(SELECT cursor_pin_rank FROM catalog_input)
          AND activity_at=(SELECT cursor_activity_at FROM catalog_input)
          AND channel_id>(SELECT cursor_channel_id FROM catalog_input))
      )` : "";
      const envelopes = input.countsOnly ? [] : await transaction.query<CatalogPageEnvelope>({
        name: `channel_catalog_page_${input.view}_${input.filter}_v27`,
        text: `WITH catalog_input AS (
          SELECT $1::text AS space_id,$2::text AS principal_id,$3::text AS principal_kind,
            $4::text AS search_query,
            $5::integer AS cursor_sort_group,$6::integer AS cursor_pin_rank,
            $7::timestamptz AS cursor_activity_at,$8::text AS cursor_channel_id,
            $9::integer AS page_limit
        ), ${PRINCIPAL_CONTEXT_CTE}, ${authorizedChannelsForPageCte(input.view)}
        ${catalogIndexCtes(input.filter, input.view)}, candidates AS (
          SELECT v.channel_id,v.activity_at,v.pin_rank,
            ${selected.sortGroup} AS sort_group,COALESCE(v.pin_rank,2147483647) AS pin_sort
          FROM catalog_index v
          WHERE ${selected.selection}
        ), selected_ids AS MATERIALIZED (
          SELECT * FROM candidates WHERE TRUE ${cursorSql}
          ORDER BY sort_group,pin_sort,activity_at DESC,channel_id
          LIMIT (SELECT page_limit FROM catalog_input)
        ), ${targetAttentionCte("selected_ids")}, page_rows AS (
          SELECT channel.channel_id,channel.space_id,
            channel.name,channel.mode,channel.public_id,channel.public_slug,channel.published_at,channel.metadata_json,
            channel.version,channel.created_at,channel.updated_at,
            LOWER(channel.name) AS name_key_search,s.owner_user_id AS created_by_fallback,
            GREATEST(selected.activity_at,COALESCE(head.sent_at,selected.activity_at)) AS activity_at,
            COALESCE(head.timeline_sequence,0) AS history_head_sequence,${HEAD_MESSAGE_FIELDS}
            ${effectiveReadSequenceSql("COALESCE(head.timeline_sequence,0)")} AS read_sequence,
            cursor_row.cursor_updated_at,
            cursor_row.fresh_ink_seen_at,
            cursor_row.fresh_ink_seen_blocks,
            COALESCE(attention.attention_count,0) AS attention_count,
            attention.last_attention_at,attention.last_attention_message_id,
            attention.last_attention_sequence,attention.last_attention_kind,${WAITING_MESSAGE_FIELDS}
            CASE WHEN channel.mode='closed' THEN ARRAY(
              SELECT member.user_id FROM data.space_members member
              WHERE member.space_id=channel.space_id AND (
                EXISTS (SELECT 1 FROM data.channel_access member_access
                  WHERE member_access.space_id=channel.space_id
                    AND member_access.channel_id=channel.channel_id
                    AND member_access.subject_kind='user'
                    AND member_access.subject_id=member.user_id)
                OR member.role IN ('owner','admin')
              ) ORDER BY member.user_id
            ) ELSE NULL END AS visible_human_ids,
            selected.sort_group,selected.pin_rank,selected.pin_sort
          FROM selected_ids selected
          JOIN data.channels channel ON channel.channel_id=selected.channel_id
          JOIN data.spaces s ON s.space_id=channel.space_id
          CROSS JOIN catalog_input input
          LEFT JOIN LATERAL (
            SELECT ${HEAD_MESSAGE_COLUMNS} FROM data.messages message
            WHERE message.space_id=channel.space_id AND message.channel_id=channel.channel_id
              AND message.deleted_at IS NULL
            ORDER BY message.timeline_sequence DESC LIMIT 1
          ) head ON TRUE
          ${PREVIEW_FALLBACK_JOIN}
          LEFT JOIN target_cursors cursor_row ON cursor_row.channel_id=channel.channel_id
          LEFT JOIN target_attention attention ON attention.channel_id=channel.channel_id
          ${WAITING_MESSAGE_JOIN}
        )
        SELECT context.authorized AS principal_authorized,
          COALESCE((SELECT commit_sequence FROM data.space_control_heads
            WHERE space_id=(SELECT space_id FROM catalog_input) LIMIT 1),0) AS commit_sequence,
          COALESCE((SELECT jsonb_agg(to_jsonb(page_rows)
            ORDER BY sort_group,pin_sort,activity_at DESC,channel_id) FROM page_rows),'[]') AS page_rows,
          CASE WHEN EXISTS (SELECT 1 FROM page_rows WHERE mode='open') THEN ARRAY(
            SELECT user_id FROM data.space_members
            WHERE space_id=(SELECT space_id FROM catalog_input)
            ORDER BY user_id LIMIT 10000
          ) ELSE NULL END AS open_space_member_ids
        FROM principal_context context`,
        values: [spaceId, principalId, input.principal.kind, query,
          cursor?.sortGroup ?? 0, cursor?.pinRank ?? 0, cursor?.ownActivityAt ?? null,
          cursor?.channelId ?? "", limit + 1],
        maxRows: 1,
      });
      const envelope = envelopes[0];
      if (envelope && !envelope.principal_authorized) {
        throw new ControlError("space_not_found", 404, "Space not found");
      }
      const statsRows = input.countsOnly || input.includeCounts !== false
        ? await transaction.query<StatsRow>({
        name: "channel_catalog_counts_v15",
        // Pre-resolve the principal's attended Channel IDs into one scalar array
        // (never a join against an attention aggregate that PostgreSQL could
        // nested-loop across thousands of Channels), bind delivery_cursors via
        // direct `$1`/`$2`/`$3` parameters so Hash Left Join never Seq-Scans
        // other Spaces' cursors, and short-circuit unread message probes when a
        // Channel is already attended.
        text: `WITH catalog_input AS (
            SELECT $1::text AS space_id,$2::text AS principal_id,$3::text AS principal_kind
          ), ${PRINCIPAL_CONTEXT_CTE}, ${AUTHORIZED_CHANNELS_FOR_COUNTS_CTE},
          ${attendedChannelsCte()},
          counts AS (SELECT
            COUNT(*) AS active_count,
            COUNT(*) FILTER (WHERE channel.has_attention OR ${UNREAD_MESSAGE_EXISTS_SQL}) AS unread_count,
            COUNT(*) FILTER (WHERE channel.has_attention) AS mentions_count
          FROM (
            SELECT authorized.channel_id,authorized.space_id,
              (authorized.channel_id = ANY(attended.channel_ids)) AS has_attention
            FROM authorized_channels authorized
            CROSS JOIN attended
          ) channel
          LEFT JOIN data.delivery_cursors cursor_row
            ON cursor_row.space_id=$1::text AND cursor_row.subject_id=${CATALOG_SUBJECT_ID_PARAM_SQL}
              AND cursor_row.channel_id=channel.channel_id
          ) SELECT context.authorized AS principal_authorized,
            COALESCE((SELECT commit_sequence FROM data.space_control_heads
              WHERE space_id=$1::text LIMIT 1),0) AS commit_sequence,
            counts.* FROM principal_context context CROSS JOIN counts`,
        values: [spaceId, principalId, input.principal.kind], maxRows: 1,
      }) : [];
      const stats = statsRows[0];
      if (stats && !stats.principal_authorized) {
        throw new ControlError("space_not_found", 404, "Space not found");
      }
      if (!envelope && !stats) throw new DatabaseContractError("Catalog page is unavailable");
      const rows = envelope?.page_rows ?? [];
      const page = rows.slice(0, limit);
      const instances = await readChannelInstances(
        transaction, spaceId, page.map((row) => row.channel_id),
        undefined, { includeCatalogs: "live-only" },
      );
      const last = page.at(-1);
      const openMemberIds = page.some((row) => row.mode === "open") && Array.isArray(envelope?.open_space_member_ids) &&
        envelope.open_space_member_ids.length > 0
        ? { [spaceId]: envelope.open_space_member_ids.map((id) => `user:${id}`) }
        : {};
      return {
        protocolVersion: 1,
        catalogRevision: safeCount(envelope?.commit_sequence ?? stats?.commit_sequence ?? 0),
        openChannelHumanMemberIdsBySpace: openMemberIds,
        rows: page.map((row) => ({
          channel: withChannelInstanceRecords(serialize(row, instances.memberPresence.get(row.channel_id)),
            instances, row.channel_id),
          ownActivityAt: iso(row.activity_at),
        })),
        nextCursor: rows.length > limit && last ? {
          sortGroup: Number(last.sort_group), pinRank: Number(last.pin_rank ?? 2_147_483_647),
          ownActivityAt: iso(last.activity_at), channelId: last.channel_id,
        } : null,
        counts: stats ? {
          active: safeCount(stats.active_count), unread: safeCount(stats.unread_count),
          mentions: safeCount(stats.mentions_count),
        } : null,
      };
    });
    const channels = (result.rows as Array<{ channel: Record<string, unknown> }>).map((row) => row.channel);
    await this.hydrateCatalogPublicIds(requestId, spaceId, activePlacement, channels);
    return result;
  }

  /**
   * What holds the principal's attention across the Space: one summary, with
   * the message that waits, for each readable Channel that has any, read from
   * the principal's own attention rows. A catalog reader needs only these, so it never resolves
   * every Channel's whole row to learn which few are waiting.
   */
  async attention(input: ChannelCatalogAttentionInput): Promise<ChannelCatalogAttention[]> {
    if (!this.ownsRequestSession) {
      return this.withRequestSession((repository) => repository.attention(input));
    }
    const { requestId, spaceId, principalId } = catalogRequest(input);
    return this.withPlacedReads(
      requestId, "channel-catalog.attention", spaceId, async (transaction) => {
      const envelopes = await transaction.query<CatalogAttentionEnvelope>({
        name: "channel_catalog_attention_v3",
        text: `WITH catalog_input AS (
            SELECT $1::text AS space_id,$2::text AS principal_id,$3::text AS principal_kind
          ), ${PRINCIPAL_CONTEXT_CTE}, ${RESOLVE_AUTHORIZED_CHANNELS_CTE},
          -- Attention is aggregated first: a long-lived member holds thousands
          -- of read rows and only a few Channels still wait, so the access
          -- rule is asked of those few, not of every row.
          attended AS MATERIALIZED (
            SELECT item.channel_id,COUNT(*)::bigint AS attention_count,
              MAX(item.created_at) AS last_attention_at,
              (ARRAY_AGG(item.message_id ORDER BY item.timeline_sequence DESC))[1]
                AS last_attention_message_id,
              MAX(item.timeline_sequence) AS last_attention_sequence,
              (ARRAY_AGG(item.kind ORDER BY item.timeline_sequence DESC))[1]
                AS last_attention_kind
            FROM catalog_input input
            JOIN data.message_attention item ON item.space_id=input.space_id
              AND item.subject_id=input.principal_kind||':'||input.principal_id
            LEFT JOIN data.delivery_cursors cursor_row
              ON cursor_row.space_id=item.space_id AND cursor_row.channel_id=item.channel_id
                AND cursor_row.subject_id=item.subject_id
            WHERE (${declaredWaitStandsSql("item")}
                OR item.timeline_sequence>COALESCE(cursor_row.acknowledged_sequence,0))
            GROUP BY item.channel_id
          ), waiting_channels AS (
            SELECT attention.channel_id,attention.attention_count,attention.last_attention_at,
              attention.last_attention_message_id,attention.last_attention_sequence,
              attention.last_attention_kind,${WAITING_MESSAGE_FIELDS}
              channel.space_id
            FROM attended attention
            JOIN authorized_channels channel ON channel.channel_id=attention.channel_id
            ${WAITING_MESSAGE_JOIN}
          )
          SELECT context.authorized AS principal_authorized,
            COALESCE((SELECT jsonb_agg(to_jsonb(waiting_channels) ORDER BY waiting_channels.channel_id)
              FROM waiting_channels),'[]') AS attention_rows
          FROM principal_context context`,
        values: [spaceId, principalId, input.principal.kind], maxRows: 1,
      });
      const envelope = envelopes[0];
      if (!envelope) throw new DatabaseContractError("Catalog attention is unavailable");
      if (!envelope.principal_authorized) {
        throw new ControlError("space_not_found", 404, "Space not found");
      }
      return (envelope.attention_rows ?? []).map((row) =>
        ({ attention: attentionSummary(row), ...waitingMessage(row) }));
    });
  }

  async resolve(input: ChannelCatalogResolveInput): Promise<Record<string, unknown>> {
    if (!this.ownsRequestSession) {
      return this.withRequestSession((repository) => repository.resolve(input));
    }
    const { requestId, spaceId, principalId } = catalogRequest(input);
    const channelIds = [...new Set(input.channelIds.map((id) => bounded(id, "channelId")))];
    const routeToken = input.routeToken === undefined
      ? null : bounded(input.routeToken, "routeToken", 13).toLowerCase();
    const routeRanges = routeToken ? legacyChannelRouteUuidRanges(routeToken) : [];
    if (routeToken && routeRanges.length === 0) {
      throw new DatabaseContractError("routeToken is invalid");
    }
    if (channelIds.length + (routeToken ? 1 : 0) === 0 ||
        channelIds.length + (routeToken ? 1 : 0) > 200) {
      throw new DatabaseContractError("Catalog resolve must contain between 1 and 200 selectors");
    }
    let activePlacement: { spaceId: string; shardId: string; placementEpoch: number } | null = null;
    const result = await this.withPlacedReads(
      requestId, "channel-catalog.resolve", spaceId, async (transaction, placement) => {
      activePlacement = placement;
      const envelopes = await transaction.query<CatalogResolveEnvelope>({
        name: "channel_catalog_resolve_v26",
        text: `WITH catalog_input AS (
            SELECT $1::text AS space_id,$2::text AS principal_id,$3::text AS principal_kind,
              $4::text[] AS requested_channel_ids,$5::text[] AS route_range_lowers,
              $6::text[] AS route_range_uppers,$7::text AS requested_route_token
          ), ${PRINCIPAL_CONTEXT_CTE}, ${RESOLVE_AUTHORIZED_CHANNELS_CTE},
          requested_ids AS (
            SELECT requested.channel_id AS requested_channel_id,NULL::text AS requested_route_token
            FROM catalog_input input
            CROSS JOIN UNNEST(input.requested_channel_ids) requested(channel_id)
            UNION ALL
            SELECT route_target.channel_id,input.requested_route_token
            FROM catalog_input input
            JOIN LATERAL (
              SELECT MIN(candidate.channel_id) AS channel_id
              FROM UNNEST(input.route_range_lowers,input.route_range_uppers)
                bounds(lower_channel_id,upper_channel_id)
              JOIN data.channels candidate
                ON candidate.space_id=input.space_id
                AND candidate.channel_id>=bounds.lower_channel_id
                AND candidate.channel_id<=bounds.upper_channel_id
                AND candidate.channel_id~'^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
              HAVING COUNT(DISTINCT candidate.channel_id)=1
            ) route_target ON input.requested_route_token IS NOT NULL
          ), requested_targets AS MATERIALIZED (
            -- Bind each selector to one authorized primary-key lookup. Without
            -- the lateral limit a hash join can read the entire Space.
            SELECT requested.*,channel.*
            FROM requested_ids requested
            CROSS JOIN LATERAL (
              SELECT * FROM authorized_channels
              WHERE channel_id=requested.requested_channel_id LIMIT 1
            ) channel
          ), ${targetAttentionCte("requested_targets")}, resolved AS (
            SELECT channel.channel_id,channel.space_id,
              channel.name,channel.mode,channel.public_id,channel.public_slug,channel.published_at,channel.metadata_json,
              channel.version,channel.created_at,channel.updated_at,
              channel.name_key_search,channel.created_by_fallback,
              GREATEST(channel.activity_at,COALESCE(head.sent_at,channel.activity_at)) AS activity_at,
              COALESCE(head.timeline_sequence,0) AS history_head_sequence,${HEAD_MESSAGE_FIELDS}
              ${effectiveReadSequenceSql("COALESCE(head.timeline_sequence,0)")} AS read_sequence,
              cursor_row.cursor_updated_at,
              cursor_row.fresh_ink_seen_at,
              cursor_row.fresh_ink_seen_blocks,
              COALESCE(attention.attention_count,0) AS attention_count,
              attention.last_attention_at,attention.last_attention_message_id,
              attention.last_attention_sequence,attention.last_attention_kind,${WAITING_MESSAGE_FIELDS}
              CASE WHEN $8::boolean AND channel.mode='closed' THEN ARRAY(
                SELECT member.user_id FROM data.space_members member
                WHERE member.space_id=channel.space_id AND (
                  EXISTS (SELECT 1 FROM data.channel_access member_access
                    WHERE member_access.space_id=channel.space_id
                      AND member_access.channel_id=channel.channel_id
                      AND member_access.subject_kind='user'
                      AND member_access.subject_id=member.user_id)
                  OR member.role IN ('owner','admin')
                ) ORDER BY member.user_id
              ) ELSE NULL END AS visible_human_ids,
              0 AS sort_group,2147483647 AS pin_rank,
              channel.requested_channel_id,channel.requested_route_token
            FROM requested_targets channel
            LEFT JOIN LATERAL (
              SELECT ${HEAD_MESSAGE_COLUMNS} FROM data.messages message
              WHERE message.space_id=channel.space_id AND message.channel_id=channel.channel_id
                AND message.deleted_at IS NULL
              ORDER BY message.timeline_sequence DESC LIMIT 1
            ) head ON TRUE
            ${PREVIEW_FALLBACK_JOIN}
            LEFT JOIN target_cursors cursor_row ON cursor_row.channel_id=channel.channel_id
            LEFT JOIN target_attention attention ON attention.channel_id=channel.channel_id
            ${WAITING_MESSAGE_JOIN}
          )
          SELECT context.authorized AS principal_authorized,
            COALESCE((SELECT jsonb_agg(to_jsonb(resolved)
              ORDER BY requested_channel_id,requested_route_token NULLS FIRST)
              FROM resolved),'[]') AS resolved_rows,
            CASE WHEN $8::boolean AND EXISTS (SELECT 1 FROM resolved WHERE mode='open') THEN ARRAY(
              SELECT user_id FROM data.space_members
              WHERE space_id=(SELECT space_id FROM catalog_input)
              ORDER BY user_id LIMIT 10000
            ) ELSE NULL END AS open_space_member_ids
          FROM principal_context context`,
        values: [spaceId, principalId, input.principal.kind,
          channelIds, routeRanges.map((range) => range.lowerChannelId),
          routeRanges.map((range) => range.upperChannelId), routeToken,
          input.includeParticipants !== false], maxRows: 1,
      });
      const envelope = envelopes[0];
      if (!envelope) throw new DatabaseContractError("Catalog resolve is unavailable");
      if (!envelope.principal_authorized) {
        throw new ControlError("space_not_found", 404, "Space not found");
      }
      const rows = envelope.resolved_rows ?? [];
      const byId = new Map<string, CatalogRow>();
      const pathsByChannelId: Record<string, string[]> = Object.create(null);
      const pathsByRouteToken: Record<string, string[]> = Object.create(null);
      for (const row of rows) {
        byId.set(row.channel_id, row);
        const paths = row.requested_route_token
          ? pathsByRouteToken : pathsByChannelId;
        const key = row.requested_route_token ?? row.requested_channel_id;
        (paths[key] ??= []).push(row.channel_id);
      }
      const instances = input.includeParticipants === false ? undefined
        : await readChannelInstances(transaction, spaceId, [...byId.keys()], input.knownInstanceIds);
      return {
        protocolVersion: 1,
        channels: [...byId.values()].map((row) => {
          const channel = serialize(row, instances?.memberPresence.get(row.channel_id));
          if (instances) withChannelInstanceRecords(channel, instances, row.channel_id);
          if (input.includeParticipants === false) {
            delete channel.memberPresence;
            delete channel.visibleHumanMemberIds;
            delete channel.memberReadSequences;
          }
          return channel;
        }),
        openChannelHumanMemberIdsBySpace: input.includeParticipants === false
          ? {}
          : [...byId.values()].some((row) => row.mode === "open") &&
            Array.isArray(envelope.open_space_member_ids) &&
            envelope.open_space_member_ids.length > 0
            ? { [spaceId]: envelope.open_space_member_ids.map((id) => `user:${id}`) }
            : {},
        pathsByChannelId,
        pathsByRouteToken,
      };
    });
    await this.hydrateCatalogPublicIds(requestId, spaceId, activePlacement, result.channels as Record<string, unknown>[]);
    return result;
  }
}
