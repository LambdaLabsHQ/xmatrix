import type { QueryResultRow } from "pg";
import {
  COMMAND_RESULT_ANNOTATION_NAMESPACE,
  isLiveOverviewChannel,
  isPlainRecord,
  normalizeCursorAnchorExcerpt,
  openingBundleDocBudget,
  pageEditRevisionNumbers,
  pageSectionTitles,
  type ChannelOpenBundlePageSummary,
  reassemblePageMarkdownFromBlocks,
  type PageAuthor,
  type PageDocument,
  type PageEditCursorAnchor,
  type PageLink,
  type PageLinkAnchor,
  type PageMessageEdit,
  type PageResultKind,
  type PageRevision,
  type PageSummary,
} from "@xmatrix/protocol";
import { channelCapabilityPredicate } from "./channel-capability-policy.js";
import type { DatabaseTransaction } from "./contracts.js";
import type { DatabasePlacementContext } from "./context.js";
import { queryBundlePagesEnvelopeInTx } from "./page-block-storage.js";
import {
  clampCursorTrailLimit,
  formatCursorTrailRows,
  PAGE_CURSOR_TRAIL_SELECT_COLUMNS,
  type PageCursorTrailRow,
} from "./page-cursor-trail.js";

export interface BundleBatchPageRow {
  readonly page_id: string;
  readonly title?: string | null;
  readonly head_revision: string | number;
  readonly storage_mode?: string | null;
}

export interface BundleBatchRevisionRow extends QueryResultRow {
  readonly page_id: string;
  readonly revision: string | number;
  readonly kind: PageRevision["kind"];
  readonly body?: string;
  readonly authors_json: PageAuthor[];
  readonly conversation_ids: string[];
  readonly based_on_revision: string | number | null;
  readonly created_at: Date | string;
  readonly result_kind?: PageResultKind | null;
  readonly result_text?: string | null;
}

export interface ReadBundlePagesInTxInput<Row extends BundleBatchPageRow> {
  readonly tx: DatabaseTransaction;
  readonly spaceId: string;
  readonly treeById: ReadonlyMap<string, Row>;
  readonly documentPageIds: readonly string[];
  readonly summaryPageIds: readonly string[];
  readonly sectionSummaryPageIds?: readonly string[];
  readonly revisions: ReadonlyArray<{ readonly pageId: string; readonly revision: number }>;
  readonly alwaysPrevRevisionPageIds: ReadonlySet<string>;
  readonly autoDiffConversationId?: string;
  readonly maxRevisions: number;
  readonly summaryOf: (row: Row) => PageSummary;
  readonly revisionInfoOf: (rev: BundleBatchRevisionRow) => PageRevision;
}

export interface ReadBundlePagesBatchResult {
  readonly pageDocuments: Record<string, PageDocument>;
  readonly pageRevisions: Record<string, PageDocument>;
  readonly summaries: ChannelOpenBundlePageSummary[];
}

export interface OpenBundlePageTargetOptions {
  readonly messageOrderIds: readonly string[];
  readonly inlineEmbedPageIds: readonly string[];
  readonly sectionSummaryPageIds?: readonly string[];
  readonly inlineChipOnlyPageIds: readonly string[];
  readonly trailBlockPageIds: readonly string[];
  readonly trailEditedPageIds: readonly string[];
  readonly linkedCandidates: ReadonlyArray<{ readonly pageId: string; readonly alwaysInclude: boolean }>;
  readonly maxDocuments: number;
  readonly maxRevisions: number;
  readonly maxSummaries: number;
  readonly maxLinkedPages: number;
}

export interface ReadOpenBundleEditsAndPagesInput extends OpenBundlePageTargetOptions {
  readonly requestId: string;
  readonly spaceId: string;
  readonly conversationId: string;
  readonly resolvedPlacement?: DatabasePlacementContext;
  readonly agentMessageIds: readonly string[];
  readonly expectedContentRevision: number | null;
}

export interface HumanMemoryContextSeedLinkRow {
  readonly link_id: string;
  readonly conversation_id: string;
  readonly page_id: string;
  readonly block_id: string;
  readonly source: PageLink["source"];
  readonly created_at: Date | string;
  readonly last_seen_at: Date | string;
  readonly last_edited_at?: Date | string | null;
  readonly anchor_json: PageLinkAnchor | null;
  readonly resolved_at: Date | string | null;
}

export interface CrossSpaceReadNoticeSeed {
  readonly grantId: string;
  readonly grantSpaceId: string;
}

export interface HumanMemoryContextSeed {
  readonly role: string | null;
  readonly channelAuthorized: boolean;
  readonly links: HumanMemoryContextSeedLinkRow[];
  readonly trailRows: PageCursorTrailRow[];
  readonly treeRows: RawOpenBundleTreeRow[];
  readonly hasEvaluationTraces?: boolean;
  readonly crossSpaceReadNotices?: CrossSpaceReadNoticeSeed[];
  readonly hasPendingActionRequests?: boolean;
  readonly contentRevision?: number | null;
  readonly hasPageEdits?: boolean;
  readonly liveOverview?: boolean;
}

export interface RawOpenBundleTreeRow extends QueryResultRow {
  readonly page_id: string;
  readonly parent_page_id: string | null;
  readonly access_mode: "open" | "restricted";
  readonly head_revision: string | number;
  readonly agent_suggest_only: boolean;
  readonly storage_mode?: "legacy" | "blocks" | null;
  readonly title: string | null;
  readonly has_mirrored_body?: boolean | null;
  readonly position: string;
  readonly updated_at: Date | string;
  readonly version: string | number;
  readonly published_at: Date | string | null;
  readonly public_id?: string | null;
  readonly public_slug?: string | null;
  readonly public_history_enabled?: boolean | null;
  readonly summary?: string | null;
  readonly summary_revision?: string | number | null;
  readonly summary_at?: Date | string | null;
  readonly actor_access: "read" | "edit" | null;
  readonly is_governance: boolean;
}

export interface HumanOpenBundleGate {
  readonly role: string | null;
  readonly channelAuthorized: boolean;
  readonly contentRevision: number | null;
  readonly editedIds: string[];
  readonly treeRows: RawOpenBundleTreeRow[];
}

export interface HumanOpenBundleGateAndEdits extends HumanOpenBundleGate {
  readonly editRows: PageMessageEditRow[];
}

const HUMAN_READ_CAPABILITY_SQL = channelCapabilityPredicate({
  capability: "message_content_read",
  channelAlias: "c",
  principalKindSql: "'user'",
  principalIdSql: "$3",
});

const HUMAN_OPEN_BUNDLE_GATE_HEAD_CTES_SQL = `member AS (
        SELECT role FROM data.space_members WHERE space_id = $1 AND user_id = $3 LIMIT 1
      ),
      auth_channel AS (
        SELECT EXISTS (
          SELECT 1 FROM data.channels c
          WHERE c.space_id = $1 AND c.channel_id = $2 AND ${HUMAN_READ_CAPABILITY_SQL}
        ) AS ok
      )`;

const HUMAN_OPEN_BUNDLE_TREE_CHAIN_CTES_SQL = `chain AS (
        SELECT page.page_id, page.parent_page_id FROM data.pages page
        WHERE (SELECT ok FROM auth_channel) AND page.space_id = $1
          AND page.page_id IN (SELECT page_id FROM target_ids)
        UNION
        SELECT parent.page_id, parent.parent_page_id FROM chain
        JOIN data.pages parent ON parent.space_id = $1 AND parent.page_id = chain.parent_page_id
      ),
      tree_rows AS (
        SELECT p.page_id, p.parent_page_id, p.access_mode, p.head_revision, p.agent_suggest_only, p.storage_mode,
          CASE WHEN t.page_id IS NOT NULL THEN data.page_title(r.body) END AS title,
          CASE WHEN t.page_id IS NOT NULL THEN COALESCE(r.body <> '', false) END AS has_mirrored_body,
          CASE WHEN t.page_id IS NOT NULL THEN p.position END AS position,
          CASE WHEN t.page_id IS NOT NULL THEN p.updated_at END AS updated_at,
          CASE WHEN t.page_id IS NOT NULL THEN p.version END AS version,
          CASE WHEN t.page_id IS NOT NULL THEN p.published_at END AS published_at,
          CASE WHEN t.page_id IS NOT NULL THEN p.public_id END AS public_id,
          CASE WHEN t.page_id IS NOT NULL THEN p.public_slug END AS public_slug,
          CASE WHEN t.page_id IS NOT NULL THEN p.public_history_enabled END AS public_history_enabled,
          CASE WHEN t.page_id IS NOT NULL THEN p.summary END AS summary,
          CASE WHEN t.page_id IS NOT NULL THEN p.summary_revision END AS summary_revision,
          CASE WHEN t.page_id IS NOT NULL THEN p.summary_at END AS summary_at,
          (SELECT a.access FROM data.page_access a WHERE a.space_id = p.space_id AND a.page_id = p.page_id
            AND a.subject_kind = 'user' AND a.subject_id = $3) AS actor_access,
          COALESCE(p.page_id = (SELECT s.metadata_json->>'governancePageId' FROM data.spaces s WHERE s.space_id = $1),
            false) AS is_governance
        FROM data.pages p
        JOIN chain ch ON ch.page_id = p.page_id
        LEFT JOIN target_ids t ON t.page_id = p.page_id
        LEFT JOIN data.page_revisions r
          ON t.page_id IS NOT NULL
          AND r.space_id = p.space_id AND r.page_id = p.page_id AND r.revision = p.head_revision
        WHERE p.space_id = $1
        ORDER BY p.parent_page_id NULLS FIRST, p.position, p.page_id
        LIMIT $6
      )`;

const HUMAN_OPEN_BUNDLE_GATE_TAIL_CTES_SQL = `edited AS MATERIALIZED (
        SELECT DISTINCT page_id FROM (
          SELECT page_id, source, last_edited_at FROM data.page_links
          WHERE (SELECT ok FROM auth_channel) AND space_id = $1 AND conversation_id = $2
          ORDER BY last_seen_at DESC, link_id LIMIT $4
        ) links WHERE (source = 'edit' OR last_edited_at IS NOT NULL) ORDER BY page_id
      ),
      target_ids AS MATERIALIZED (
        SELECT page_id FROM edited
        UNION
        SELECT unnest($5::text[]) AS page_id WHERE (SELECT ok FROM auth_channel)
      ),
      ${HUMAN_OPEN_BUNDLE_TREE_CHAIN_CTES_SQL}`;

function buildMessageEditsMatchedCtesSql(options: {
  readonly messageIdsParam: string;
  readonly pageIdsPredicateSql: string;
  readonly limitParam: string;
  readonly guardSql?: string;
}): string {
  const guard = options.guardSql ? `${options.guardSql} AND ` : "";
  const anchoredExistsSql = `EXISTS (
                SELECT 1 FROM data.messages anchored
                WHERE anchored.space_id = $1 AND anchored.channel_id = $2
                  AND anchored.message_id = r.cursor_anchor_json->>'blockId'
                  AND anchored.author_kind = 'agent' AND anchored.author_id = spans.author_id
                  AND anchored.message_kind = 'xmatrix.message.text'
                  AND anchored.deleted_at IS NULL AND anchored.recalled_at IS NULL
              )`;
  return `revs AS MATERIALIZED (
        SELECT r.space_id, r.page_id, r.revision, r.based_on_revision, r.created_at,
          r.authors_json, r.cursor_anchor_json
        FROM data.page_revisions r
        WHERE ${guard}cardinality(${options.messageIdsParam}::text[]) > 0
          AND r.space_id = $1 AND ${options.pageIdsPredicateSql}
          AND r.conversation_ids @> ARRAY[$2::text] AND r.kind IN ('edit', 'accepted', 'restore')
      ),
      sent AS (
        SELECT m.message_id, m.author_id, m.sent_at, m.edited_at
        FROM data.messages m
        WHERE ${guard}EXISTS (SELECT 1 FROM revs)
          AND m.space_id = $1 AND m.channel_id = $2
          AND m.message_id = ANY(${options.messageIdsParam}::text[])
          AND m.author_kind = 'agent' AND m.message_kind = 'xmatrix.message.text'
          AND m.deleted_at IS NULL AND m.recalled_at IS NULL
          AND EXISTS (
            SELECT 1 FROM revs r
            WHERE r.authors_json @> jsonb_build_array(jsonb_build_object('kind', 'agent', 'id', m.author_id))
          )
      ),
      spans AS MATERIALIZED (
        SELECT sent.message_id, sent.author_id,
          (SELECT LEAST(GREATEST(before.sent_at, COALESCE(before.edited_at, before.sent_at)), sent.sent_at)
            FROM data.messages before
            WHERE before.space_id = $1 AND before.author_kind = 'agent' AND before.author_id = sent.author_id
              AND before.sent_at < sent.sent_at AND before.channel_id = $2
              AND before.message_kind = 'xmatrix.message.text' AND before.deleted_at IS NULL
            ORDER BY before.sent_at DESC LIMIT 1) AS since,
          COALESCE(
            (SELECT LEAST(GREATEST(sent.sent_at, COALESCE(sent.edited_at, sent.sent_at)), after.sent_at)
              FROM data.messages after
              WHERE after.space_id = $1 AND after.author_kind = 'agent' AND after.author_id = sent.author_id
                AND after.sent_at > sent.sent_at AND after.channel_id = $2
                AND after.message_kind = 'xmatrix.message.text' AND after.deleted_at IS NULL
              ORDER BY after.sent_at ASC LIMIT 1),
            GREATEST(sent.sent_at, COALESCE(sent.edited_at, sent.sent_at))
          ) AS until
        FROM sent
      ),
      agent_matched AS MATERIALIZED (
        SELECT spans.message_id, r.page_id, r.revision, r.based_on_revision, r.cursor_anchor_json
        FROM spans JOIN revs r
          ON r.authors_json @> jsonb_build_array(jsonb_build_object('kind', 'agent', 'id', spans.author_id))
          AND (
            (
              r.cursor_anchor_json IS NOT NULL
              AND r.cursor_anchor_json->>'blockId' = spans.message_id
              AND ${anchoredExistsSql}
            )
            OR (
              (
                r.cursor_anchor_json IS NULL
                OR r.cursor_anchor_json->>'blockId' IS NULL
                OR NOT ${anchoredExistsSql}
              )
              AND r.created_at <= spans.until AND (spans.since IS NULL OR r.created_at > spans.since)
            )
          )
      ),
      norn_spans AS MATERIALIZED (
        SELECT nr.delivery_message_id AS message_id,
          norn_actor.author_id,
          COALESCE(nr.delivered_at, m.sent_at) AS since,
          COALESCE(nr.settled_at, clock_timestamp()) AS until
        FROM data.messages m
        JOIN data.norn_requests nr
          ON nr.space_id = $1 AND nr.channel_id = $2
          AND nr.delivery_message_id = m.message_id
          AND nr.holder_user_id IS NULL
        LEFT JOIN data.message_annotations ann
          ON ann.space_id = $1
          AND ann.annotation_id = left('${COMMAND_RESULT_ANNOTATION_NAMESPACE}:' || m.message_id || ':norn-request', 200)
        CROSS JOIN LATERAL (
          SELECT COALESCE(
            CASE WHEN ann.payload_json->'note'->'nornResolution'->>'actorKind' = 'agent'
              THEN NULLIF(ann.payload_json->'note'->'nornResolution'->>'actorId', '') END,
            nr.instance_id,
            (SELECT launch.instance_id FROM data.agent_launches launch
              WHERE launch.channel_id = nr.channel_id AND launch.trigger_id = nr.delivery_message_id
              ORDER BY launch.created_at DESC, launch.launch_id DESC LIMIT 1)
          ) AS author_id
        ) norn_actor
        WHERE ${guard}EXISTS (SELECT 1 FROM revs)
          AND m.space_id = $1 AND m.channel_id = $2
          AND m.message_id = ANY(${options.messageIdsParam}::text[])
          AND starts_with(m.message_id, 'norn:')
          AND m.deleted_at IS NULL AND m.recalled_at IS NULL
          AND norn_actor.author_id IS NOT NULL
          AND EXISTS (
            SELECT 1 FROM revs r
            WHERE r.authors_json @> jsonb_build_array(jsonb_build_object('kind', 'agent', 'id', norn_actor.author_id))
          )
      ),
      norn_matched AS (
        SELECT DISTINCT ON (r.page_id, r.revision)
          ns.message_id, r.page_id, r.revision, r.based_on_revision, r.cursor_anchor_json
        FROM norn_spans ns JOIN revs r
          ON r.authors_json @> jsonb_build_array(jsonb_build_object('kind', 'agent', 'id', ns.author_id))
          AND (
            (r.cursor_anchor_json IS NOT NULL AND r.cursor_anchor_json->>'blockId' = ns.message_id)
            OR (r.created_at >= ns.since AND r.created_at <= ns.until)
          )
        WHERE NOT EXISTS (
          SELECT 1 FROM agent_matched am
          WHERE am.page_id = r.page_id AND am.revision = r.revision
        )
        ORDER BY r.page_id, r.revision, ns.since DESC, ns.message_id DESC
      ),
      matched AS (
        SELECT all_m.message_id, all_m.page_id, all_m.revision::text, all_m.based_on_revision::text,
          pr.kind AS result_kind, pr.text AS result_text, all_m.cursor_anchor_json
        FROM (
          SELECT message_id, page_id, revision, based_on_revision, cursor_anchor_json FROM agent_matched
          UNION ALL
          SELECT message_id, page_id, revision, based_on_revision, cursor_anchor_json FROM norn_matched
        ) all_m
        LEFT JOIN data.page_results pr
          ON pr.space_id = $1 AND pr.page_id = all_m.page_id AND pr.revision = all_m.revision
        ORDER BY all_m.message_id, all_m.page_id, all_m.revision
        LIMIT ${options.limitParam}
      )`;
}

const OPEN_BUNDLE_CROSS_SPACE_NOTICE_LIMIT = 50;

/**
 * Combines `pageActor` (`space_members`), `requireChannelCapability`,
 * `linkRows`, recent cursor trail rows, ancestor-chain `accessibleTree` rows,
 * and optional Wave-1 channel sidecar probes into ONE single PostgreSQL
 * round-trip for human Wave-1 `ChannelOpenBundle` reads.
 */
export async function readHumanMemoryContextSeedInTx(
  tx: DatabaseTransaction,
  input: {
    readonly spaceId: string;
    readonly conversationId: string;
    readonly userId: string;
    readonly maxLinks: number;
    readonly trailLimit: number;
    readonly maxPages: number;
    readonly includeChannelSidecars?: boolean;
    readonly includePrimaryActionRequestProbe?: boolean;
  },
): Promise<HumanMemoryContextSeed> {
  const includeChannelSidecars = input.includeChannelSidecars === true;
  const includeActionRequestProbe = includeChannelSidecars && input.includePrimaryActionRequestProbe === true;
  const sidecarSelectSql = includeChannelSidecars
    ? `,
        CASE WHEN (SELECT ok FROM auth_channel) THEN (
          SELECT metadata_json->>'createdBy' FROM data.channels WHERE space_id = $1 AND channel_id = $2
        ) END AS channel_created_by,
        CASE WHEN (SELECT ok FROM auth_channel) THEN (
          SELECT metadata_json->>'liveOverviewChannelId' FROM data.spaces WHERE space_id = $1
        ) END AS overview_channel_id,
        CASE WHEN (SELECT ok FROM auth_channel) THEN EXISTS (
          SELECT 1 FROM data.block_evaluation_traces
          WHERE space_id = $1 AND channel_id = $2
        ) ELSE false END AS has_evaluation_traces,
        CASE WHEN (SELECT ok FROM auth_channel) THEN COALESCE((
          SELECT content_revision FROM data.channel_content_counters
          WHERE space_id = $1 AND channel_id = $2
        ), 0) ELSE NULL END AS content_revision,
        CASE WHEN (SELECT ok FROM auth_channel) THEN EXISTS (
          SELECT 1 FROM links_cte WHERE source = 'edit' OR last_edited_at IS NOT NULL
        ) ELSE false END AS has_page_edits,
        CASE WHEN (SELECT ok FROM auth_channel) THEN COALESCE((
          SELECT json_agg(row_to_json(csn)) FROM (
            SELECT grant_id, grant_space_id
            FROM data.cross_space_read_notices
            WHERE space_id = $1 AND channel_id = $2 AND owner_user_id = $3 AND expires_at > now()
            ORDER BY requested_at DESC, grant_id
            LIMIT ${OPEN_BUNDLE_CROSS_SPACE_NOTICE_LIMIT}
          ) csn
        ), '[]'::json) ELSE '[]'::json END AS cross_space_notices_json${
          includeActionRequestProbe
            ? `,
        CASE WHEN (SELECT ok FROM auth_channel) AND (SELECT role FROM member) IN ('owner', 'admin') THEN EXISTS (
          SELECT 1 FROM data.app_connector_action_requests
          WHERE space_id = $1 AND channel_id = $2 AND status = 'pending' AND expires_at > now()
        ) ELSE false END AS has_pending_action_requests`
            : ""
        }`
    : "";
  const [row] = await tx.query<QueryResultRow & {
    role: string | null;
    channel_authorized: boolean;
    links_json: HumanMemoryContextSeedLinkRow[] | null;
    trail_rows_json: PageCursorTrailRow[] | null;
    tree_rows_json: RawOpenBundleTreeRow[] | null;
    has_evaluation_traces?: boolean;
    content_revision?: string | number | null;
    has_page_edits?: boolean;
    channel_created_by?: string | null;
    overview_channel_id?: string | null;
    cross_space_notices_json?: Array<{ grant_id?: unknown; grant_space_id?: unknown }> | null;
    has_pending_action_requests?: boolean;
  }>({
    name: includeActionRequestProbe
      ? "page_conversation_memory_context_seed_v12"
      : includeChannelSidecars
        ? "page_conversation_memory_context_seed_v11"
        : "page_conversation_memory_context_seed_v6",
    text: `WITH RECURSIVE ${HUMAN_OPEN_BUNDLE_GATE_HEAD_CTES_SQL},
      links_cte AS MATERIALIZED (
        SELECT link_id, conversation_id, page_id, block_id, source, created_at, last_seen_at, last_edited_at, anchor_json, resolved_at
        FROM data.page_links
        WHERE (SELECT ok FROM auth_channel) AND space_id = $1 AND conversation_id = $2
        ORDER BY last_seen_at DESC, link_id
        LIMIT $4
      ),
      trail_rows_cte AS MATERIALIZED (
        SELECT ${PAGE_CURSOR_TRAIL_SELECT_COLUMNS}
        FROM data.page_cursor_trail t
        WHERE (SELECT ok FROM auth_channel) AND t.space_id = $1 AND t.conversation_id = $2
          AND NOT EXISTS (
            SELECT 1 FROM data.page_unlinks u
            WHERE u.space_id = t.space_id AND u.conversation_id = t.conversation_id AND u.page_id = t.page_id
          )
        ORDER BY t.created_at DESC, t.event_id DESC
        LIMIT $5
      ),
      target_ids AS MATERIALIZED (
        SELECT page_id FROM links_cte
        UNION
        SELECT page_id FROM trail_rows_cte
      ),
      ${HUMAN_OPEN_BUNDLE_TREE_CHAIN_CTES_SQL}
      SELECT
        (SELECT role FROM member) AS role,
        (SELECT ok FROM auth_channel) AS channel_authorized,
        CASE WHEN (SELECT ok FROM auth_channel) THEN COALESCE((
          SELECT json_agg(row_to_json(links_cte)) FROM links_cte
        ), '[]'::json) ELSE '[]'::json END AS links_json,
        CASE WHEN (SELECT ok FROM auth_channel) THEN COALESCE((
          SELECT json_agg(row_to_json(trail_rows_cte)) FROM trail_rows_cte
        ), '[]'::json) ELSE '[]'::json END AS trail_rows_json,
        CASE WHEN (SELECT ok FROM auth_channel) THEN COALESCE((
          SELECT json_agg(row_to_json(tr)) FROM tree_rows tr
        ), '[]'::json) ELSE '[]'::json END AS tree_rows_json${sidecarSelectSql}`,
    values: [input.spaceId, input.conversationId, input.userId, input.maxLinks, input.trailLimit, input.maxPages],
    maxRows: 1,
  });
  const base: HumanMemoryContextSeed = {
    role: row?.role ?? null,
    channelAuthorized: row?.channel_authorized === true,
    links: Array.isArray(row?.links_json) ? row.links_json : [],
    trailRows: Array.isArray(row?.trail_rows_json) ? row.trail_rows_json : [],
    treeRows: Array.isArray(row?.tree_rows_json) ? row.tree_rows_json : [],
  };
  if (!includeChannelSidecars) return base;
  const crossSpaceReadNotices: CrossSpaceReadNoticeSeed[] = Array.isArray(row?.cross_space_notices_json)
    ? row.cross_space_notices_json
      .filter((entry) => typeof entry?.grant_id === "string" && typeof entry?.grant_space_id === "string")
      .map((entry) => ({ grantId: String(entry.grant_id), grantSpaceId: String(entry.grant_space_id) }))
    : [];
  const parsedRev = row?.content_revision == null ? null : Number(row.content_revision);
  const contentRevision = parsedRev !== null && Number.isSafeInteger(parsedRev) && parsedRev >= 0 ? parsedRev : null;
  return {
    ...base,
    hasEvaluationTraces: row?.has_evaluation_traces === true,
    crossSpaceReadNotices,
    contentRevision,
    hasPageEdits: row?.has_page_edits,
    liveOverview: isLiveOverviewChannel(
      { id: input.conversationId, metadata: { createdBy: row?.channel_created_by } },
      { liveOverviewChannelId: row?.overview_channel_id },
    ),
    ...(includeActionRequestProbe ? { hasPendingActionRequests: row?.has_pending_action_requests === true } : {}),
  };
}

export interface HumanOpenBundleGateInput {
  readonly spaceId: string;
  readonly conversationId: string;
  readonly userId: string;
  readonly maxLinks: number;
  readonly staticCandidateIds?: readonly string[];
  readonly maxPages?: number;
}

interface RawHumanOpenBundleGateRow extends QueryResultRow {
  readonly role: string | null;
  readonly channel_authorized: boolean;
  readonly content_revision: string | number | null;
  readonly edited_ids: string[] | null;
  readonly tree_rows_json: RawOpenBundleTreeRow[] | null;
  readonly edit_rows_json?: PageMessageEditRow[] | null;
}

const HUMAN_OPEN_BUNDLE_GATE_SELECT_SQL = `(SELECT role FROM member) AS role,
        (SELECT ok FROM auth_channel) AS channel_authorized,
        CASE WHEN (SELECT ok FROM auth_channel) THEN COALESCE((
          SELECT content_revision FROM data.channel_content_counters
          WHERE space_id = $1 AND channel_id = $2
        ), 0) ELSE NULL END AS content_revision,
        CASE WHEN (SELECT ok FROM auth_channel) THEN ARRAY(SELECT page_id FROM edited ORDER BY page_id)
          ELSE ARRAY[]::text[] END AS edited_ids,
        CASE WHEN (SELECT ok FROM auth_channel) THEN COALESCE((
          SELECT json_agg(row_to_json(tr)) FROM tree_rows tr
        ), '[]'::json) ELSE '[]'::json END AS tree_rows_json`;

function parseHumanOpenBundleGateRow(row: RawHumanOpenBundleGateRow | undefined): HumanOpenBundleGate {
  const parsedRev = row?.content_revision == null ? null : Number(row.content_revision);
  return {
    role: row?.role ?? null,
    channelAuthorized: row?.channel_authorized === true,
    contentRevision: parsedRev !== null && Number.isSafeInteger(parsedRev) && parsedRev >= 0 ? parsedRev : null,
    editedIds: Array.isArray(row?.edited_ids) ? row.edited_ids : [],
    treeRows: Array.isArray(row?.tree_rows_json) ? row.tree_rows_json : [],
  };
}

/**
 * Combines `pageActor` (`space_members`), `requireChannelCapability`,
 * `readPageEditWindow`, and the ancestor-chain page tree rows for
 * `editedIds ∪ staticCandidateIds` into ONE single PostgreSQL round-trip for
 * human Wave-2 `ChannelOpenBundle` and `conversationPageEdits` reads.
 * Inherited access resolution stays in the caller's single `resolveAccessibleTreeRows` owner.
 */
export async function readHumanOpenBundleGateInTx(
  tx: DatabaseTransaction,
  input: HumanOpenBundleGateInput,
): Promise<HumanOpenBundleGate> {
  const staticCandidateIds = input.staticCandidateIds ? [...input.staticCandidateIds] : [];
  const maxPages = input.maxPages ?? 5_000;
  const [row] = await tx.query<RawHumanOpenBundleGateRow>({
    name: "page_open_bundle_human_gate_v2",
    text: `WITH RECURSIVE ${HUMAN_OPEN_BUNDLE_GATE_HEAD_CTES_SQL},
      ${HUMAN_OPEN_BUNDLE_GATE_TAIL_CTES_SQL}
      SELECT ${HUMAN_OPEN_BUNDLE_GATE_SELECT_SQL}`,
    values: [input.spaceId, input.conversationId, input.userId, input.maxLinks, staticCandidateIds, maxPages + 1],
    maxRows: 1,
  });
  return parseHumanOpenBundleGateRow(row);
}

/**
 * Combines `readHumanOpenBundleGateInTx` AND Agent message-to-page-edit
 * attribution (`matched`) into ONE single PostgreSQL statement snapshot for
 * human `readOpenBundleEditsAndPages` calls, cutting `page.open_bundle_edits_and_pages`
 * from 3 round-trips down to 2 (and 1 when no page bodies are needed).
 */
export async function readHumanOpenBundleGateAndEditsInTx(
  tx: DatabaseTransaction,
  input: HumanOpenBundleGateInput & {
    readonly agentMessageIds?: readonly string[];
    readonly maxEditRevisions: number;
  },
): Promise<HumanOpenBundleGateAndEdits> {
  const staticCandidateIds = input.staticCandidateIds ? [...input.staticCandidateIds] : [];
  const agentMessageIds = input.agentMessageIds ? [...input.agentMessageIds] : [];
  if (!agentMessageIds.length) {
    // No attribution requested. Check the same membership, capability and
    // ancestor permissions, without scanning links or unrelated edited pages.
    const gate = await readHumanOpenBundleGateInTx(tx, { ...input, maxLinks: 0 });
    return { ...gate, editRows: [] };
  }
  const maxPages = input.maxPages ?? 5_000;
  const [row] = await tx.query<RawHumanOpenBundleGateRow>({
    name: "page_open_bundle_human_gate_edits_v2",
    text: `WITH RECURSIVE ${HUMAN_OPEN_BUNDLE_GATE_HEAD_CTES_SQL},
      ${HUMAN_OPEN_BUNDLE_GATE_TAIL_CTES_SQL},
      ${buildMessageEditsMatchedCtesSql({
        messageIdsParam: "$7",
        pageIdsPredicateSql: "r.page_id IN (SELECT page_id FROM edited)",
        limitParam: "$8",
        guardSql: "(SELECT ok FROM auth_channel)",
      })}
      SELECT
        ${HUMAN_OPEN_BUNDLE_GATE_SELECT_SQL},
        CASE WHEN (SELECT ok FROM auth_channel) THEN COALESCE((
          SELECT json_agg(row_to_json(matched) ORDER BY matched.message_id, matched.page_id, matched.revision::bigint) FROM matched
        ), '[]'::json) ELSE '[]'::json END AS edit_rows_json`,
    values: [
      input.spaceId,
      input.conversationId,
      input.userId,
      input.maxLinks,
      staticCandidateIds,
      maxPages + 1,
      agentMessageIds,
      input.maxEditRevisions + 1,
    ],
    maxRows: 1,
  });
  return {
    ...parseHumanOpenBundleGateRow(row),
    editRows: Array.isArray(row?.edit_rows_json) ? row.edit_rows_json : [],
  };
}

export async function executeHumanMemoryContextInTx<Row extends BundleBatchPageRow, LinkOut>(input: {
  readonly tx: DatabaseTransaction;
  readonly spaceId: string;
  readonly conversationId: string;
  readonly userId: string;
  readonly maxLinks: number;
  readonly maxPages: number;
  readonly trailLimit?: number;
  readonly includeChannelSidecars?: boolean;
  readonly includePrimaryActionRequestProbe?: boolean;
  readonly onRole: (role: string | null, channelAuthorized: boolean) => void;
  readonly resolveTree: (candidateIds: readonly string[], treeRows: ReadonlyArray<RawOpenBundleTreeRow>) => Promise<Row[]>;
  readonly pageMetaOf: (row: Row) => { title: string; headRevision: number };
  readonly loadFullTrailFallback: () => Promise<import("@xmatrix/protocol").PageCursorTrailEntry[]>;
  readonly mapLink: (row: HumanMemoryContextSeedLinkRow) => LinkOut;
}): Promise<{
  spaceId: string;
  entries: import("@xmatrix/protocol").PageCursorTrailEntry[];
  links: LinkOut[];
  memberRole?: string | null;
  hasEvaluationTraces?: boolean;
  crossSpaceReadNotices?: CrossSpaceReadNoticeSeed[];
  hasPendingActionRequests?: boolean;
  contentRevision?: number | null;
  hasPageEdits?: boolean;
  liveOverview?: boolean;
}> {
  const trailLimit = clampCursorTrailLimit(input.trailLimit);
  const seed = await readHumanMemoryContextSeedInTx(input.tx, {
    spaceId: input.spaceId,
    conversationId: input.conversationId,
    userId: input.userId,
    maxLinks: input.maxLinks,
    trailLimit,
    maxPages: input.maxPages,
    includeChannelSidecars: input.includeChannelSidecars,
    includePrimaryActionRequestProbe: input.includePrimaryActionRequestProbe,
  });
  input.onRole(seed.role, seed.channelAuthorized);
  const sidecars = input.includeChannelSidecars
    ? {
        memberRole: seed.role,
        hasEvaluationTraces: seed.hasEvaluationTraces === true,
        crossSpaceReadNotices: seed.crossSpaceReadNotices ?? [],
        contentRevision: seed.contentRevision ?? null,
        hasPageEdits: seed.hasPageEdits,
        liveOverview: seed.liveOverview,
        ...(seed.hasPendingActionRequests !== undefined ? { hasPendingActionRequests: seed.hasPendingActionRequests } : {}),
      }
    : {};
  const candidateIds = [...new Set([...seed.trailRows.map((row) => row.page_id), ...seed.links.map((row) => row.page_id)])];
  if (candidateIds.length === 0) return { spaceId: input.spaceId, entries: [], links: [], ...sidecars };
  const tree = await input.resolveTree(candidateIds, seed.treeRows);
  const candidateSet = new Set(candidateIds);
  const accessiblePages = new Map<string, { title: string; headRevision: number }>();
  for (const row of tree) {
    if (!candidateSet.has(row.page_id)) continue;
    accessiblePages.set(row.page_id, input.pageMetaOf(row));
  }
  const links = seed.links.filter((row) => accessiblePages.has(row.page_id)).map(input.mapLink);
  const accessibleTrailRows = seed.trailRows.filter((row) => accessiblePages.has(row.page_id));
  const mayHaveHiddenOlderAccessibleTrail =
    seed.trailRows.length >= trailLimit && accessibleTrailRows.length < seed.trailRows.length;
  const entries = mayHaveHiddenOlderAccessibleTrail
    ? await input.loadFullTrailFallback()
    : formatCursorTrailRows(accessibleTrailRows, accessiblePages);
  return { spaceId: input.spaceId, entries, links, ...sidecars };
}

export interface ReadOpenBundleEditsAndPagesResult extends ReadBundlePagesBatchResult {
  readonly pageEdits?: {
    readonly spaceId: string;
    readonly edits: PageMessageEdit[];
    readonly contentAuthority: { protocolVersion: 1; contentRevision: number };
  };
}

/**
 * Orchestrates bracketed `pageEdits` + batched open-bundle page/revision/summary
 * reads inside ONE existing `readInConversation` transaction, reusing one
 * `accessibleTree` lookup across edits and page reads.
 */
export async function executeOpenBundleEditsAndPagesInTx<Row extends BundleBatchPageRow>(
  input: OpenBundlePageTargetOptions & {
    readonly tx: DatabaseTransaction;
    readonly spaceId: string;
    readonly conversationId: string;
    readonly agentMessageIds: readonly string[];
    readonly expectedContentRevision: number | null;
    readonly staticCandidateIds: readonly string[];
    readonly initialTree?: {
      readonly treeById: Map<string, Row>;
      readonly checkedIds: ReadonlySet<string>;
    };
    readonly readEdits: (extraTreeIds: readonly string[]) => Promise<{
      spaceId: string;
      edits: PageMessageEdit[];
      contentAuthority: { protocolVersion: 1; contentRevision: number };
      treeById?: Map<string, Row>;
      checkedIds?: ReadonlySet<string>;
    } | undefined>;
    readonly loadTree: (pageIds: readonly string[]) => Promise<Map<string, Row>>;
    readonly summaryOf: (row: Row) => PageSummary;
    readonly revisionInfoOf: (rev: BundleBatchRevisionRow) => PageRevision;
  },
): Promise<ReadOpenBundleEditsAndPagesResult> {
  let pageEdits: ReadOpenBundleEditsAndPagesResult["pageEdits"];
  let treeById: Map<string, Row> | undefined = input.initialTree?.treeById;
  let checkedIds: ReadonlySet<string> | undefined = input.initialTree?.checkedIds;
  if (input.agentMessageIds.length > 0) {
    const read = await input.readEdits(input.staticCandidateIds);
    if (read) {
      if (read.treeById) {
        treeById = read.treeById;
        checkedIds = read.checkedIds;
      }
      if (input.expectedContentRevision !== null && read.contentAuthority.contentRevision === input.expectedContentRevision) {
        pageEdits = { spaceId: read.spaceId, edits: read.edits, contentAuthority: read.contentAuthority };
      }
    }
  }
  const targets = planOpenBundlePageBatchTargets({
    ...input,
    edits: pageEdits?.edits ?? [],
  });
  const neededIds = [...new Set([
    ...targets.documentPageIds,
    ...targets.summaryPageIds,
    ...targets.revisions.map((r) => r.pageId),
  ])];
  if (neededIds.length === 0) {
    return { pageDocuments: {}, pageRevisions: {}, summaries: [], ...(pageEdits ? { pageEdits } : {}) };
  }
  if (!treeById || (checkedIds
    ? neededIds.some((id) => !checkedIds!.has(id))
    : neededIds.some((id) => !treeById!.has(id)))) {
    treeById = await input.loadTree(neededIds);
  }
  const batch = await readBundlePagesInTx({
    tx: input.tx,
    spaceId: input.spaceId,
    treeById,
    documentPageIds: targets.documentPageIds,
    summaryPageIds: targets.summaryPageIds,
    sectionSummaryPageIds: input.sectionSummaryPageIds,
    revisions: targets.revisions,
    alwaysPrevRevisionPageIds: new Set(targets.alwaysPrevRevisionPageIds),
    autoDiffConversationId: input.conversationId,
    maxRevisions: input.maxRevisions,
    summaryOf: input.summaryOf,
    revisionInfoOf: input.revisionInfoOf,
  });
  return { ...batch, ...(pageEdits ? { pageEdits } : {}) };
}

export interface PlanOpenBundlePageTargetsInput extends OpenBundlePageTargetOptions {
  readonly edits: readonly PageMessageEdit[];
}

export interface PlannedOpenBundlePageTargets {
  readonly documentPageIds: string[];
  readonly summaryPageIds: string[];
  readonly revisions: Array<{ pageId: string; revision: number }>;
  readonly alwaysPrevRevisionPageIds: string[];
}

/**
 * Selects the bounded set of head PageDocuments, historical diff revisions,
 * and chip-only summaries for a Channel open bundle, prioritizing newest-tail
 * messages over DB UUID order so Frame-0 PageEditCards never fall off the cap.
 */
export function planOpenBundlePageBatchTargets(
  input: PlanOpenBundlePageTargetsInput,
): PlannedOpenBundlePageTargets {
  const messageOrderById = new Map<string, number>();
  for (let i = 0; i < input.messageOrderIds.length; i += 1) {
    const id = input.messageOrderIds[i];
    if (id) messageOrderById.set(id, i);
  }
  const prioritizedEdits = [...input.edits].sort((a, b) => (
    (messageOrderById.get(b.messageId) ?? -1) - (messageOrderById.get(a.messageId) ?? -1)
  ));

  const editedUnique: string[] = [];
  const editedPageIds = new Set<string>();
  for (const edit of prioritizedEdits) {
    if (editedPageIds.has(edit.pageId)) continue;
    editedPageIds.add(edit.pageId);
    editedUnique.push(edit.pageId);
  }
  const embedUnique: string[] = [];
  const seenEmbed = new Set<string>(editedPageIds);
  for (const pageId of input.inlineEmbedPageIds) {
    if (seenEmbed.has(pageId)) continue;
    seenEmbed.add(pageId);
    embedUnique.push(pageId);
  }
  const inlineReqUnique: string[] = [];
  const seenInline = new Set<string>(seenEmbed);
  for (const pageId of input.trailBlockPageIds) {
    if (seenInline.has(pageId)) continue;
    seenInline.add(pageId);
    inlineReqUnique.push(pageId);
  }
  let linkedCount = 0;
  for (const link of input.linkedCandidates) {
    if (linkedCount >= input.maxLinkedPages) break;
    if (link.alwaysInclude || editedPageIds.has(link.pageId)) {
      linkedCount += 1;
      if (!seenInline.has(link.pageId)) {
        seenInline.add(link.pageId);
        inlineReqUnique.push(link.pageId);
      }
    }
  }
  const docBudget = openingBundleDocBudget({
    editedDocs: editedUnique.length,
    embedDocs: embedUnique.length,
    inlineReqDocs: inlineReqUnique.length,
    maxDocs: input.maxDocuments,
  });
  const fullDocIds = new Set<string>([
    ...editedUnique.slice(0, docBudget.takeEdited),
    ...embedUnique.slice(0, docBudget.takeEmbeds),
    ...inlineReqUnique.slice(0, docBudget.takeInlineReqs),
  ]);

  const revisions: Array<{ pageId: string; revision: number }> = [];
  const seenRevs = new Set<string>();
  const maxRevisionCandidates = input.maxRevisions + fullDocIds.size;
  for (const edit of prioritizedEdits) {
    for (const rev of pageEditRevisionNumbers(edit)) {
      if (rev <= 0 || revisions.length >= maxRevisionCandidates) break;
      const key = `${edit.pageId}:${rev}`;
      if (seenRevs.has(key)) continue;
      seenRevs.add(key);
      revisions.push({ pageId: edit.pageId, revision: rev });
    }
  }

  // Only real embeds consume the document budget. A citation to the same page
  // as a card or cursor gets its headings from that full document instead.
  const summaryPageIds = [...new Set([...(input.sectionSummaryPageIds ?? []), ...input.inlineChipOnlyPageIds])]
    .filter((pageId) => !fullDocIds.has(pageId))
    .slice(0, input.maxSummaries);

  return {
    documentPageIds: [...fullDocIds],
    summaryPageIds,
    revisions,
    alwaysPrevRevisionPageIds: [...new Set([...editedPageIds, ...input.trailEditedPageIds])],
  };
}

interface WantedRevisionPair {
  readonly pageId: string;
  readonly revision: number;
  readonly isBlocks: boolean;
  isHead: boolean;
  isExplicit: boolean;
  isAlwaysPrev: boolean;
}

export interface PageMessageEditRow {
  readonly message_id: string;
  readonly page_id: string;
  readonly revision: string;
  readonly based_on_revision: string | null;
  readonly result_kind: PageResultKind | null;
  readonly result_text: string | null;
  readonly cursor_anchor_json: unknown;
}

/** Strictly sanitizes a commit-time Agent Channel cursor anchor before persistence or read projection. */
export function sanitizePageEditCursorAnchor(raw: unknown): PageEditCursorAnchor | null {
  if (!isPlainRecord(raw)) return null;
  const blockId = typeof raw.blockId === "string" ? raw.blockId.trim() : "";
  if (!blockId || blockId.length > 300) return null;
  let charOffset: number | undefined;
  if (raw.charOffset !== undefined && raw.charOffset !== null) {
    if (
      typeof raw.charOffset !== "number"
      || !Number.isSafeInteger(raw.charOffset)
      || raw.charOffset < 0
      || raw.charOffset > 10_000_000
    ) {
      return null;
    }
    charOffset = raw.charOffset;
  }
  const paragraphExcerpt = normalizeCursorAnchorExcerpt(
    typeof raw.paragraphExcerpt === "string" ? raw.paragraphExcerpt : undefined,
  );
  return {
    blockId,
    ...(charOffset !== undefined ? { charOffset } : {}),
    ...(paragraphExcerpt ? { paragraphExcerpt } : {}),
  };
}

export function assemblePageMessageEdits(
  rows: readonly PageMessageEditRow[],
  titleOf: (pageId: string) => string,
): PageMessageEdit[] {
  const edits = new Map<string, PageMessageEdit>();
  for (const row of rows) {
    const key = `${row.message_id}\u0000${row.page_id}`;
    let edit = edits.get(key);
    if (!edit) {
      edit = {
        messageId: row.message_id,
        pageId: row.page_id,
        title: titleOf(row.page_id),
        revisions: [],
      };
      edits.set(key, edit);
    }
    edit.revisions.push({
      revision: Number(row.revision),
      basedOnRevision: row.based_on_revision === null ? null : Number(row.based_on_revision),
    });
    if (row.result_kind && row.result_text) {
      edit.result = { kind: row.result_kind, text: row.result_text };
    }
    const anchor = sanitizePageEditCursorAnchor(row.cursor_anchor_json);
    if (anchor && anchor.blockId === row.message_id) {
      edit.cursorAnchor = anchor;
    }
  }
  return [...edits.values()];
}

/**
 * Queries Agent message-to-page-edit attributions together with the channel's
 * bracketing `(content_revision, edited_ids)` window inside ONE single
 * PostgreSQL statement snapshot (`page_message_edits_v7`).
 */
export async function queryMessageEditsWithWindowInTx(
  tx: DatabaseTransaction,
  input: {
    readonly spaceId: string;
    readonly conversationId: string;
    readonly messageIds: readonly string[];
    readonly pageIds: readonly string[];
    readonly maxEditRevisions: number;
    readonly maxLinks: number;
  },
): Promise<{ contentRevision: number | null; editedIds: string[]; rows: PageMessageEditRow[] }> {
  const [envelope] = await tx.query<QueryResultRow & {
    content_revision: string | number;
    edited_ids: string[];
    rows_json: PageMessageEditRow[] | null;
  }>({
    name: "page_message_edits_v7",
    text: `WITH ${buildMessageEditsMatchedCtesSql({
      messageIdsParam: "$3",
      pageIdsPredicateSql: "r.page_id = ANY($4::text[])",
      limitParam: "$5",
    })}
        SELECT
          COALESCE((SELECT content_revision FROM data.channel_content_counters
            WHERE space_id=$1 AND channel_id=$2), 0) AS content_revision,
          ARRAY(SELECT DISTINCT page_id FROM (
            SELECT page_id, source, last_edited_at FROM data.page_links
            WHERE space_id=$1 AND conversation_id=$2
            ORDER BY last_seen_at DESC, link_id LIMIT $6
          ) links WHERE (source='edit' OR last_edited_at IS NOT NULL) ORDER BY page_id) AS edited_ids,
          COALESCE((SELECT json_agg(row_to_json(matched)) FROM matched), '[]'::json) AS rows_json`,
    values: [input.spaceId, input.conversationId, [...input.messageIds], [...input.pageIds], input.maxEditRevisions, input.maxLinks],
    maxRows: 1,
  });
  const revision = Number(envelope?.content_revision);
  return {
    contentRevision: envelope && envelope.content_revision != null && Number.isSafeInteger(revision) && revision >= 0 ? revision : null,
    editedIds: Array.isArray(envelope?.edited_ids) ? envelope.edited_ids : [],
    rows: Array.isArray(envelope?.rows_json) ? envelope.rows_json : [],
  };
}

/**
 * Reads all open-bundle head PageDocuments, historical PageDocument revisions,
 * active/historical `blocks`-mode content, and chip-only summaries in ONE
 * single PostgreSQL round-trip, omitting discarded mirrored `page_revisions.body`
 * on block-backed pages and `head - 1` baselines for pages not edited in this Flow.
 */
export async function readBundlePagesInTx<Row extends BundleBatchPageRow>(
  input: ReadBundlePagesInTxInput<Row>,
): Promise<ReadBundlePagesBatchResult> {
  const {
    tx,
    spaceId,
    treeById,
    documentPageIds,
    summaryPageIds,
    revisions,
    alwaysPrevRevisionPageIds,
    autoDiffConversationId,
    maxRevisions,
    summaryOf,
    revisionInfoOf,
  } = input;

  const summaries: ChannelOpenBundlePageSummary[] = [];
  for (const pageId of summaryPageIds) {
    const row = treeById.get(pageId);
    if (!row) continue;
    summaries.push({
      pageId: row.page_id,
      title: row.title ?? "Untitled",
      headRevision: Number(row.head_revision),
    });
  }

  const sectionIds = new Set(input.sectionSummaryPageIds);
  const accessibleDocIds: string[] = [];
  const docIdSet = new Set<string>();
  const wantedRevPairs = new Map<string, WantedRevisionPair>();
  const addWanted = (
    pageId: string,
    revision: number,
    row: Row,
    flags: { isHead?: boolean; isExplicit?: boolean; isAlwaysPrev?: boolean },
  ) => {
    if (!Number.isSafeInteger(revision) || revision < 1) return;
    const key = `${pageId}:${revision}`;
    const existing = wantedRevPairs.get(key);
    const isHead = flags.isHead === true || revision === Number(row.head_revision);
    if (existing) {
      existing.isHead ||= isHead;
      existing.isExplicit ||= flags.isExplicit === true;
      existing.isAlwaysPrev ||= flags.isAlwaysPrev === true;
      return;
    }
    wantedRevPairs.set(key, {
      pageId,
      revision,
      isBlocks: row.storage_mode === "blocks",
      isHead,
      isExplicit: flags.isExplicit === true,
      isAlwaysPrev: flags.isAlwaysPrev === true,
    });
  };

  for (const pageId of documentPageIds) {
    const row = treeById.get(pageId);
    if (!row || docIdSet.has(pageId)) continue;
    docIdSet.add(pageId);
    accessibleDocIds.push(pageId);
    const head = Number(row.head_revision);
    addWanted(pageId, head, row, { isHead: true });
    const alwaysPrev = alwaysPrevRevisionPageIds.has(pageId);
    if (maxRevisions > 0 && head > 1 && (alwaysPrev || Boolean(autoDiffConversationId))) {
      addWanted(pageId, head - 1, row, { isAlwaysPrev: alwaysPrev });
    }
  }

  const explicitTargets: Array<{ pageId: string; revision: number }> = [];
  const seenExplicit = new Set<string>();
  for (const target of revisions) {
    const row = treeById.get(target.pageId);
    if (!row || !Number.isSafeInteger(target.revision) || target.revision < 1) continue;
    const key = `${target.pageId}:${target.revision}`;
    if (seenExplicit.has(key)) continue;
    seenExplicit.add(key);
    explicitTargets.push({ pageId: target.pageId, revision: target.revision });
    addWanted(target.pageId, target.revision, row, { isExplicit: true });
  }

  // Never project a partial body into a PageDocument or a diff. A request for
  // the same revision as an explicit diff endpoint takes precedence.
  for (const { pageId, headRevision } of summaries) {
    if (!sectionIds.has(pageId) || wantedRevPairs.has(`${pageId}:${headRevision}`)) continue;
    addWanted(pageId, headRevision, treeById.get(pageId)!, { isHead: true });
  }

  if (wantedRevPairs.size === 0) {
    return { pageDocuments: {}, pageRevisions: {}, summaries };
  }

  const pairs = [...wantedRevPairs.values()].map(pair => ({
    ...pair,
    headingsOnly: pair.isHead && sectionIds.has(pair.pageId) && !docIdSet.has(pair.pageId) && !pair.isExplicit,
  }));
  const envelope = await queryBundlePagesEnvelopeInTx(tx, { spaceId, pairs, autoDiffConversationId });

  const revRows = Array.isArray(envelope?.revisions_json) ? envelope.revisions_json as BundleBatchRevisionRow[] : [];
  const revByKey = new Map<string, BundleBatchRevisionRow>();
  for (const rev of revRows) {
    revByKey.set(`${rev.page_id}:${Number(rev.revision)}`, rev);
  }

  // Decide which historical revisions to include in `pageRevisions` (bounded by `maxRevisions`).
  const keptRevisionTargets = new Map<string, { pageId: string; revision: number; revRow: BundleBatchRevisionRow }>();
  const addKeptRevision = (pageId: string, revision: number) => {
    if (keptRevisionTargets.size >= maxRevisions || revision < 1) return;
    const row = treeById.get(pageId);
    if (!row) return;
    if (docIdSet.has(pageId) && Number(row.head_revision) === revision) return;
    const key = `${pageId}:${revision}`;
    if (keptRevisionTargets.has(key)) return;
    const revRow = revByKey.get(key);
    if (!revRow) return;
    keptRevisionTargets.set(key, { pageId, revision, revRow });
  };

  for (const target of explicitTargets) {
    addKeptRevision(target.pageId, target.revision);
  }
  const headEntries: Array<{ pageId: string; row: Row; head: number; headRev: BundleBatchRevisionRow }> = [];
  for (const pageId of accessibleDocIds) {
    const row = treeById.get(pageId)!;
    const head = Number(row.head_revision);
    const headRev = revByKey.get(`${pageId}:${head}`);
    if (!headRev) continue;
    headEntries.push({ pageId, row, head, headRev });
    if (head <= 1) continue;
    const latestInFlow = Boolean(
      autoDiffConversationId
      && Array.isArray(headRev.conversation_ids)
      && headRev.conversation_ids.includes(autoDiffConversationId),
    );
    if (latestInFlow || alwaysPrevRevisionPageIds.has(pageId)) {
      addKeptRevision(pageId, head - 1);
    }
  }

  // Both active heads and historical/superseded manifests arrive as integer-indexed layouts into `blocks_json`.
  const sharedBlocks = Array.isArray(envelope?.blocks_json) ? envelope.blocks_json : [];
  const blockBodies = new Map<string, string>();
  for (const layout of Array.isArray(envelope?.block_layouts_json) ? envelope.block_layouts_json : []) {
    if (!Array.isArray(layout.indices)) continue;
    const bodies: Array<{ body: string }> = [];
    for (const idx of layout.indices) {
      if (typeof idx === "number" && Number.isInteger(idx) && idx >= 0 && idx < sharedBlocks.length) {
        const blockBody = sharedBlocks[idx];
        if (typeof blockBody === "string") bodies.push({ body: blockBody });
      }
    }
    blockBodies.set(`${layout.page_id}:${Number(layout.revision)}`, reassemblePageMarkdownFromBlocks(bodies));
  }

  const resolveBody = (row: Row, revision: number, revRow: BundleBatchRevisionRow): string => {
    if (row.storage_mode === "blocks" && revRow.kind !== "suggestion") {
      return blockBodies.get(`${row.page_id}:${revision}`) ?? revRow.body ?? "";
    }
    return revRow.body ?? "";
  };

  for (const summary of summaries) {
    if (!sectionIds.has(summary.pageId)) continue;
    const headRev = revByKey.get(`${summary.pageId}:${summary.headRevision}`);
    if (!headRev) continue;
    const sections = pageSectionTitles(resolveBody(treeById.get(summary.pageId)!, summary.headRevision, headRev));
    if (sections) summary.sections = sections;
  }

  const pageDocuments: Record<string, PageDocument> = {};
  for (const { pageId, row, head, headRev } of headEntries) {
    pageDocuments[pageId] = {
      ...summaryOf(row),
      body: resolveBody(row, head, headRev),
      revisionInfo: revisionInfoOf(headRev),
    };
  }

  const pageRevisions: Record<string, PageDocument> = {};
  for (const [key, { pageId, revision, revRow }] of keptRevisionTargets) {
    const row = treeById.get(pageId)!;
    pageRevisions[key] = {
      ...summaryOf(row),
      body: resolveBody(row, revision, revRow),
      revisionInfo: revisionInfoOf(revRow),
    };
  }

  return { pageDocuments, pageRevisions, summaries };
}
