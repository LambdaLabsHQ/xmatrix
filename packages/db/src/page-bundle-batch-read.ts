import type { QueryResultRow } from "pg";
import {
  isPlainRecord, normalizeCursorAnchorExcerpt, reassemblePageMarkdownFromBlocks,
  type PageDocument, type PageEditCursorAnchor, type PageMessageEdit,
  type PageResultKind, type PageRevision, type PageSummary,
} from "@xmatrix/protocol";
import { channelCapabilityPredicate } from "./channel-capability-policy.js";
import type { DatabaseTransaction } from "./contracts.js";
import type { DatabasePlacementContext } from "./context.js";
import { queryBundlePagesEnvelopeInTx } from "./page-block-storage.js";
import { detailedPageColumnsSql, type LinkRow, type PageRow, type RevisionRow } from "./page-control-shared.js";
import { compact, optTrimmed } from "./row-codec.js";

export interface BundleBatchPageRow {
  readonly page_id: string;
  readonly title?: string | null;
  readonly head_revision: string | number;
  readonly storage_mode?: string | null;
}

export type BundleBatchRevisionRow = RevisionRow & { readonly page_id: string };

export interface ReadBundlePagesInTxInput<Row extends BundleBatchPageRow> {
  readonly tx: DatabaseTransaction;
  readonly spaceId: string;
  readonly treeById: ReadonlyMap<string, Row>;
  readonly documentPageIds: readonly string[];
  readonly summaryPageIds: readonly string[];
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
  readonly summaries: Array<{ pageId: string; title: string; headRevision: number }>;
}

export interface OpenBundlePageTargetOptions {
  readonly messageOrderIds: readonly string[];
  readonly inlineEmbedPageIds: readonly string[];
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

export type HumanMemoryContextSeedLinkRow = Readonly<Pick<
  LinkRow,
  "link_id" | "conversation_id" | "page_id" | "block_id" | "source" | "created_at" | "last_seen_at" | "anchor_json" | "resolved_at"
>>;

export interface HumanMemoryContextSeed {
  readonly role: string | null;
  readonly channelAuthorized: boolean;
  readonly links: HumanMemoryContextSeedLinkRow[];
  readonly trailPageIds: string[];
}

export type RawOpenBundleTreeRow = PageRow & {
  readonly actor_access: "read" | "edit" | null;
  readonly is_governance: boolean;
};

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

function humanOpenBundleGateHeadCtesSql(spaceParam: string, channelParam: string, userParam: string): string {
  return `member AS (
    SELECT role FROM data.space_members WHERE space_id = ${spaceParam} AND user_id = ${userParam} LIMIT 1
  ),
  auth_channel AS (
    SELECT EXISTS (
      SELECT 1 FROM data.channels c
      WHERE c.space_id = ${spaceParam} AND c.channel_id = ${channelParam} AND ${HUMAN_READ_CAPABILITY_SQL}
    ) AS ok
  )`;
}

function humanOpenBundleGateTailCtesSql(
  spaceParam: string, channelParam: string, userParam: string,
  maxLinksParam: string, candidatesParam: string, maxPagesParam: string,
): string {
  return `edited AS MATERIALIZED (
    SELECT DISTINCT page_id FROM (
      SELECT page_id, source FROM data.page_links
      WHERE (SELECT ok FROM auth_channel) AND space_id = ${spaceParam} AND conversation_id = ${channelParam}
      ORDER BY last_seen_at DESC, link_id LIMIT ${maxLinksParam}
    ) links WHERE source = 'edit' ORDER BY page_id
  ),
  target_ids AS MATERIALIZED (
    SELECT page_id FROM edited
    UNION
    SELECT unnest(${candidatesParam}::text[]) AS page_id WHERE (SELECT ok FROM auth_channel)
  ),
  chain AS (
    SELECT page.page_id, page.parent_page_id FROM data.pages page
    WHERE (SELECT ok FROM auth_channel) AND page.space_id = ${spaceParam} AND page.page_id IN (SELECT page_id FROM target_ids)
    UNION
    SELECT parent.page_id, parent.parent_page_id FROM chain
    JOIN data.pages parent ON parent.space_id = ${spaceParam} AND parent.page_id = chain.parent_page_id
  ),
  tree_rows AS (
    SELECT p.page_id, p.parent_page_id, p.access_mode, p.head_revision, p.agent_suggest_only, p.storage_mode,
      ${detailedPageColumnsSql("t.page_id IS NOT NULL")},
      (SELECT a.access FROM data.page_access a WHERE a.space_id = p.space_id AND a.page_id = p.page_id
        AND a.subject_kind = 'user' AND a.subject_id = ${userParam}) AS actor_access,
      COALESCE(p.page_id = (SELECT s.metadata_json->>'governancePageId' FROM data.spaces s WHERE s.space_id = ${spaceParam}),
        false) AS is_governance
    FROM data.pages p
    JOIN chain ch ON ch.page_id = p.page_id
    LEFT JOIN target_ids t ON t.page_id = p.page_id
    LEFT JOIN data.page_revisions r
      ON t.page_id IS NOT NULL AND r.space_id = p.space_id AND r.page_id = p.page_id AND r.revision = p.head_revision
    WHERE p.space_id = ${spaceParam}
    ORDER BY p.parent_page_id NULLS FIRST, p.position, p.page_id
    LIMIT ${maxPagesParam}
  )`;
}

const ANCHORED_MESSAGE_EXISTS_SQL = `EXISTS (
  SELECT 1 FROM data.messages anchored
  WHERE anchored.space_id = $1 AND anchored.channel_id = $2
    AND anchored.message_id = r.cursor_anchor_json->>'blockId'
    AND anchored.author_kind = 'agent' AND anchored.author_id = spans.author_id
    AND anchored.message_kind = 'xmatrix.message.text'
    AND anchored.deleted_at IS NULL AND anchored.recalled_at IS NULL
)`;

function buildMessageEditsMatchedCtesSql(options: {
  readonly messageIdsParam: string;
  readonly pageIdsPredicateSql: string;
  readonly limitParam: string;
  readonly guardSql?: string;
}): string {
  const guard = options.guardSql ? `${options.guardSql} AND ` : "";
  return `revs AS MATERIALIZED (
      SELECT r.space_id, r.page_id, r.revision, r.based_on_revision, r.created_at, r.authors_json, r.cursor_anchor_json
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
          SELECT 1 FROM revs r WHERE r.authors_json @> jsonb_build_array(jsonb_build_object('kind', 'agent', 'id', m.author_id))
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
    matched AS (
      SELECT spans.message_id, r.page_id, r.revision::text, r.based_on_revision::text,
        pr.kind AS result_kind, pr.text AS result_text, r.cursor_anchor_json
      FROM spans JOIN revs r
        ON r.authors_json @> jsonb_build_array(jsonb_build_object('kind', 'agent', 'id', spans.author_id))
        AND (
          (r.cursor_anchor_json IS NOT NULL AND r.cursor_anchor_json->>'blockId' = spans.message_id AND ${ANCHORED_MESSAGE_EXISTS_SQL})
          OR (
            (r.cursor_anchor_json IS NULL OR r.cursor_anchor_json->>'blockId' IS NULL OR NOT ${ANCHORED_MESSAGE_EXISTS_SQL})
            AND r.created_at <= spans.until AND (spans.since IS NULL OR r.created_at > spans.since)
          )
        )
        LEFT JOIN data.page_results pr ON pr.space_id = r.space_id AND pr.page_id = r.page_id AND pr.revision = r.revision
      ORDER BY spans.message_id, r.page_id, r.revision
      LIMIT ${options.limitParam}
    )`;
}

/** Combines space membership, channel read capability, links, and cursor-trail page IDs into one round-trip. */
export async function readHumanMemoryContextSeedInTx(
  tx: DatabaseTransaction,
  input: {
    readonly spaceId: string; readonly conversationId: string; readonly userId: string;
    readonly maxLinks: number; readonly maxTrailCandidatePages: number;
  },
): Promise<HumanMemoryContextSeed> {
  const [row] = await tx.query<QueryResultRow & {
    role: string | null; channel_authorized: boolean;
    links_json: HumanMemoryContextSeedLinkRow[] | null; trail_page_ids: string[] | null;
  }>({
    name: "page_conversation_memory_context_seed_v1",
    text: `WITH ${humanOpenBundleGateHeadCtesSql("$1", "$2", "$3")}
      SELECT
        (SELECT role FROM member) AS role,
        (SELECT ok FROM auth_channel) AS channel_authorized,
        CASE WHEN (SELECT ok FROM auth_channel) THEN COALESCE((
          SELECT json_agg(row_to_json(l)) FROM (
            SELECT link_id, conversation_id, page_id, block_id, source, created_at, last_seen_at, anchor_json, resolved_at
            FROM data.page_links WHERE space_id = $1 AND conversation_id = $2
            ORDER BY last_seen_at DESC, link_id LIMIT $4
          ) l
        ), '[]'::json) ELSE '[]'::json END AS links_json,
        CASE WHEN (SELECT ok FROM auth_channel) THEN ARRAY(
          SELECT DISTINCT t.page_id FROM data.page_cursor_trail t
          WHERE t.space_id = $1 AND t.conversation_id = $2
            AND NOT EXISTS (
              SELECT 1 FROM data.page_unlinks u
              WHERE u.space_id = t.space_id AND u.conversation_id = t.conversation_id AND u.page_id = t.page_id
            )
          LIMIT $5
        ) ELSE ARRAY[]::text[] END AS trail_page_ids`,
    values: [input.spaceId, input.conversationId, input.userId, input.maxLinks, input.maxTrailCandidatePages],
    maxRows: 1,
  });
  return {
    role: row?.role ?? null,
    channelAuthorized: row?.channel_authorized === true,
    links: Array.isArray(row?.links_json) ? row.links_json : [],
    trailPageIds: Array.isArray(row?.trail_page_ids) ? row.trail_page_ids : [],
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
    SELECT content_revision FROM data.channel_content_counters WHERE space_id = $1 AND channel_id = $2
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

export async function readHumanOpenBundleGateInTx(
  tx: DatabaseTransaction,
  input: HumanOpenBundleGateInput,
): Promise<HumanOpenBundleGate> {
  const [row] = await tx.query<RawHumanOpenBundleGateRow>({
    name: "page_open_bundle_human_gate_v2",
    text: `WITH RECURSIVE ${humanOpenBundleGateHeadCtesSql("$1", "$2", "$3")}, ${humanOpenBundleGateTailCtesSql("$1", "$2", "$3", "$4", "$5", "$6")}
      SELECT ${HUMAN_OPEN_BUNDLE_GATE_SELECT_SQL}`,
    values: [input.spaceId, input.conversationId, input.userId, input.maxLinks,
      input.staticCandidateIds ? [...input.staticCandidateIds] : [], (input.maxPages ?? 5_000) + 1],
    maxRows: 1,
  });
  return parseHumanOpenBundleGateRow(row);
}

export async function readHumanOpenBundleGateAndEditsInTx(
  tx: DatabaseTransaction,
  input: HumanOpenBundleGateInput & { readonly agentMessageIds?: readonly string[]; readonly maxEditRevisions: number },
): Promise<HumanOpenBundleGateAndEdits> {
  const [row] = await tx.query<RawHumanOpenBundleGateRow>({
    name: "page_open_bundle_human_gate_edits_v1",
    text: `WITH RECURSIVE ${humanOpenBundleGateHeadCtesSql("$1", "$2", "$3")}, ${humanOpenBundleGateTailCtesSql("$1", "$2", "$3", "$4", "$5", "$6")},
      ${buildMessageEditsMatchedCtesSql({
        messageIdsParam: "$7",
        pageIdsPredicateSql: "r.page_id IN (SELECT page_id FROM edited)",
        limitParam: "$8",
        guardSql: "(SELECT ok FROM auth_channel)",
      })}
      SELECT ${HUMAN_OPEN_BUNDLE_GATE_SELECT_SQL},
        CASE WHEN (SELECT ok FROM auth_channel) THEN COALESCE((
          SELECT json_agg(row_to_json(matched) ORDER BY matched.message_id, matched.page_id, matched.revision::bigint) FROM matched
        ), '[]'::json) ELSE '[]'::json END AS edit_rows_json`,
    values: [
      input.spaceId, input.conversationId, input.userId, input.maxLinks,
      input.staticCandidateIds ? [...input.staticCandidateIds] : [], (input.maxPages ?? 5_000) + 1,
      input.agentMessageIds ? [...input.agentMessageIds] : [], input.maxEditRevisions + 1,
    ],
    maxRows: 1,
  });
  return { ...parseHumanOpenBundleGateRow(row), editRows: Array.isArray(row?.edit_rows_json) ? row.edit_rows_json : [] };
}

export async function executeHumanMemoryContextInTx<Row extends BundleBatchPageRow, LinkOut, TrailEntry>(input: {
  readonly tx: DatabaseTransaction; readonly spaceId: string; readonly conversationId: string;
  readonly userId: string; readonly maxLinks: number; readonly maxTrailCandidatePages: number;
  readonly onRole: (role: string | null, channelAuthorized: boolean) => void;
  readonly loadTree: (candidateIds: readonly string[]) => Promise<Row[]>;
  readonly pageMetaOf: (row: Row) => { title: string; headRevision: number };
  readonly loadTrail: (accessiblePages: ReadonlyMap<string, { title: string; headRevision: number }>) => Promise<TrailEntry[]>;
  readonly mapLink: (row: HumanMemoryContextSeedLinkRow) => LinkOut;
}): Promise<{ spaceId: string; entries: TrailEntry[]; links: LinkOut[] }> {
  const seed = await readHumanMemoryContextSeedInTx(input.tx, input);
  input.onRole(seed.role, seed.channelAuthorized);
  const candidateIds = [...new Set([...seed.trailPageIds, ...seed.links.map((row) => row.page_id)])];
  if (candidateIds.length === 0) return { spaceId: input.spaceId, entries: [], links: [] };
  const candidateSet = new Set(candidateIds);
  const accessiblePages = new Map(
    (await input.loadTree(candidateIds))
      .filter((row) => candidateSet.has(row.page_id))
      .map((row) => [row.page_id, input.pageMetaOf(row)]),
  );
  const entries = seed.trailPageIds.some((id) => accessiblePages.has(id))
    ? await input.loadTrail(accessiblePages)
    : [];
  return { spaceId: input.spaceId, entries, links: seed.links.filter((row) => accessiblePages.has(row.page_id)).map(input.mapLink) };
}

export interface ReadOpenBundleEditsAndPagesResult extends ReadBundlePagesBatchResult {
  readonly pageEdits?: {
    readonly spaceId: string;
    readonly edits: PageMessageEdit[];
    readonly contentAuthority: { protocolVersion: 1; contentRevision: number };
  };
}

export async function executeOpenBundleEditsAndPagesInTx<Row extends BundleBatchPageRow>(
  input: OpenBundlePageTargetOptions & {
    readonly tx: DatabaseTransaction; readonly spaceId: string; readonly conversationId: string;
    readonly agentMessageIds: readonly string[]; readonly expectedContentRevision: number | null;
    readonly staticCandidateIds: readonly string[];
    readonly initialTree?: { readonly treeById: Map<string, Row>; readonly checkedIds: ReadonlySet<string> };
    readonly readEdits: (extraTreeIds: readonly string[]) => Promise<{
      spaceId: string; edits: PageMessageEdit[];
      contentAuthority: { protocolVersion: 1; contentRevision: number };
      treeById?: Map<string, Row>; checkedIds?: ReadonlySet<string>;
    } | undefined>;
    readonly loadTree: (pageIds: readonly string[]) => Promise<Map<string, Row>>;
    readonly summaryOf: (row: Row) => PageSummary;
    readonly revisionInfoOf: (rev: BundleBatchRevisionRow) => PageRevision;
  },
): Promise<ReadOpenBundleEditsAndPagesResult> {
  let pageEdits: ReadOpenBundleEditsAndPagesResult["pageEdits"];
  let treeById = input.initialTree?.treeById;
  let checkedIds = input.initialTree?.checkedIds;
  if (input.agentMessageIds.length > 0) {
    const read = await input.readEdits(input.staticCandidateIds);
    if (read) {
      if (read.treeById) { treeById = read.treeById; checkedIds = read.checkedIds; }
      if (input.expectedContentRevision !== null && read.contentAuthority.contentRevision === input.expectedContentRevision) {
        pageEdits = { spaceId: read.spaceId, edits: read.edits, contentAuthority: read.contentAuthority };
      }
    }
  }
  const targets = planOpenBundlePageBatchTargets({ ...input, edits: pageEdits?.edits ?? [] });
  const neededIds = [...new Set([...targets.documentPageIds, ...targets.summaryPageIds, ...targets.revisions.map((r) => r.pageId)])];
  if (neededIds.length === 0) return compact({ pageDocuments: {}, pageRevisions: {}, summaries: [], pageEdits });
  if (!treeById || neededIds.some((id) => checkedIds ? !checkedIds.has(id) : !treeById!.has(id))) {
    treeById = await input.loadTree(neededIds);
  }
  const batch = await readBundlePagesInTx({
    tx: input.tx, spaceId: input.spaceId, treeById,
    documentPageIds: targets.documentPageIds, summaryPageIds: targets.summaryPageIds, revisions: targets.revisions,
    alwaysPrevRevisionPageIds: new Set(targets.alwaysPrevRevisionPageIds),
    autoDiffConversationId: input.conversationId, maxRevisions: input.maxRevisions,
    summaryOf: input.summaryOf, revisionInfoOf: input.revisionInfoOf,
  });
  return compact({ ...batch, pageEdits });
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

function collectEditRunRevisions(edit: PageMessageEdit): number[] {
  const runs: Array<{ from: number; to: number }> = [];
  for (const { revision, basedOnRevision } of edit.revisions) {
    const base = basedOnRevision ?? revision - 1;
    const last = runs.at(-1);
    if (last && last.to === base) last.to = revision;
    else runs.push({ from: base, to: revision });
  }
  const revs = new Set<number>();
  for (const { from, to } of runs) {
    if (from > 0) revs.add(from);
    if (to > 0) revs.add(to);
  }
  return [...revs];
}

export function planOpenBundlePageBatchTargets(input: PlanOpenBundlePageTargetsInput): PlannedOpenBundlePageTargets {
  const messageOrderById = new Map(input.messageOrderIds.map((id, i) => [id, i]));
  const prioritizedEdits = [...input.edits].sort(
    (a, b) => (messageOrderById.get(b.messageId) ?? -1) - (messageOrderById.get(a.messageId) ?? -1),
  );
  const fullDocIds = new Set<string>();
  const addFullDoc = (pageId: string) => { if (fullDocIds.size < input.maxDocuments) fullDocIds.add(pageId); };
  const editedPageIds = new Set<string>();
  for (const edit of prioritizedEdits) { editedPageIds.add(edit.pageId); addFullDoc(edit.pageId); }
  for (const pageId of [...input.inlineEmbedPageIds, ...input.trailBlockPageIds]) addFullDoc(pageId);
  let linkedCount = 0;
  for (const link of input.linkedCandidates) {
    if (linkedCount >= input.maxLinkedPages) break;
    if (link.alwaysInclude || editedPageIds.has(link.pageId)) { addFullDoc(link.pageId); linkedCount += 1; }
  }
  const revisions: Array<{ pageId: string; revision: number }> = [];
  const seenRevs = new Set<string>();
  const maxRevisionCandidates = input.maxRevisions + fullDocIds.size;
  for (const edit of prioritizedEdits) {
    for (const rev of collectEditRunRevisions(edit)) {
      if (rev <= 0 || revisions.length >= maxRevisionCandidates) break;
      const key = `${edit.pageId}:${rev}`;
      if (!seenRevs.has(key)) { seenRevs.add(key); revisions.push({ pageId: edit.pageId, revision: rev }); }
    }
  }
  return {
    documentPageIds: [...fullDocIds],
    summaryPageIds: input.inlineChipOnlyPageIds.filter((pageId) => !fullDocIds.has(pageId)).slice(0, input.maxSummaries),
    revisions,
    alwaysPrevRevisionPageIds: [...new Set([...editedPageIds, ...input.trailEditedPageIds])],
  };
}

interface WantedRevisionPair {
  readonly pageId: string; readonly revision: number; readonly isBlocks: boolean;
  isHead: boolean; isExplicit: boolean; isAlwaysPrev: boolean;
}

export interface PageMessageEditRow {
  readonly message_id: string; readonly page_id: string; readonly revision: string;
  readonly based_on_revision: string | null; readonly result_kind: PageResultKind | null;
  readonly result_text: string | null; readonly cursor_anchor_json: unknown;
}

export function sanitizePageEditCursorAnchor(raw: unknown): PageEditCursorAnchor | null {
  if (!isPlainRecord(raw)) return null;
  const blockId = optTrimmed(raw.blockId);
  if (!blockId || blockId.length > 300) return null;
  let charOffset: number | undefined;
  if (raw.charOffset !== undefined && raw.charOffset !== null) {
    if (typeof raw.charOffset !== "number" || !Number.isSafeInteger(raw.charOffset) || raw.charOffset < 0 || raw.charOffset > 10_000_000) {
      return null;
    }
    charOffset = raw.charOffset;
  }
  return compact({
    blockId,
    charOffset,
    paragraphExcerpt: normalizeCursorAnchorExcerpt(typeof raw.paragraphExcerpt === "string" ? raw.paragraphExcerpt : undefined) || undefined,
  });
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
      edit = { messageId: row.message_id, pageId: row.page_id, title: titleOf(row.page_id), revisions: [] };
      edits.set(key, edit);
    }
    edit.revisions.push({
      revision: Number(row.revision),
      basedOnRevision: row.based_on_revision === null ? null : Number(row.based_on_revision),
    });
    if (row.result_kind && row.result_text) edit.result = { kind: row.result_kind, text: row.result_text };
    const anchor = sanitizePageEditCursorAnchor(row.cursor_anchor_json);
    if (anchor && anchor.blockId === row.message_id) edit.cursorAnchor = anchor;
  }
  return [...edits.values()];
}

export async function queryMessageEditsWithWindowInTx(
  tx: DatabaseTransaction,
  input: {
    readonly spaceId: string; readonly conversationId: string; readonly messageIds: readonly string[];
    readonly pageIds: readonly string[]; readonly maxEditRevisions: number; readonly maxLinks: number;
  },
): Promise<{ contentRevision: number | null; editedIds: string[]; rows: PageMessageEditRow[] }> {
  const [envelope] = await tx.query<QueryResultRow & {
    content_revision: string | number; edited_ids: string[]; rows_json: PageMessageEditRow[] | null;
  }>({
    name: "page_message_edits_v6",
    text: `WITH ${buildMessageEditsMatchedCtesSql({
      messageIdsParam: "$3",
      pageIdsPredicateSql: "r.page_id = ANY($4::text[])",
      limitParam: "$5",
    })}
      SELECT
        COALESCE((SELECT content_revision FROM data.channel_content_counters WHERE space_id=$1 AND channel_id=$2), 0) AS content_revision,
        ARRAY(SELECT DISTINCT page_id FROM (
          SELECT page_id, source FROM data.page_links WHERE space_id=$1 AND conversation_id=$2
          ORDER BY last_seen_at DESC, link_id LIMIT $6
        ) links WHERE source='edit' ORDER BY page_id) AS edited_ids,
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

export async function readBundlePagesInTx<Row extends BundleBatchPageRow>(
  input: ReadBundlePagesInTxInput<Row>,
): Promise<ReadBundlePagesBatchResult> {
  const { tx, spaceId, treeById, documentPageIds, summaryPageIds, revisions,
    alwaysPrevRevisionPageIds, autoDiffConversationId, maxRevisions, summaryOf, revisionInfoOf } = input;

  const summaries = summaryPageIds.flatMap((pageId) => {
    const row = treeById.get(pageId);
    return row ? [{ pageId: row.page_id, title: row.title ?? "Untitled", headRevision: Number(row.head_revision) }] : [];
  });

  const accessibleDocIds: string[] = [];
  const docIdSet = new Set<string>();
  const wantedRevPairs = new Map<string, WantedRevisionPair>();
  const addWanted = (pageId: string, revision: number, row: Row, flags: { isHead?: boolean; isExplicit?: boolean; isAlwaysPrev?: boolean }) => {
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
      pageId, revision, isBlocks: row.storage_mode === "blocks", isHead,
      isExplicit: flags.isExplicit === true, isAlwaysPrev: flags.isAlwaysPrev === true,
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
    if (head > 1 && (alwaysPrev || Boolean(autoDiffConversationId))) addWanted(pageId, head - 1, row, { isAlwaysPrev: alwaysPrev });
  }

  const explicitTargets: Array<{ pageId: string; revision: number }> = [];
  const seenExplicit = new Set<string>();
  for (const target of revisions) {
    const row = treeById.get(target.pageId);
    const key = `${target.pageId}:${target.revision}`;
    if (!row || !Number.isSafeInteger(target.revision) || target.revision < 1 || seenExplicit.has(key)) continue;
    seenExplicit.add(key);
    explicitTargets.push({ pageId: target.pageId, revision: target.revision });
    addWanted(target.pageId, target.revision, row, { isExplicit: true });
  }

  if (wantedRevPairs.size === 0) return { pageDocuments: {}, pageRevisions: {}, summaries };

  const envelope = await queryBundlePagesEnvelopeInTx(tx, { spaceId, pairs: [...wantedRevPairs.values()], autoDiffConversationId });
  const revByKey = new Map(
    (Array.isArray(envelope?.revisions_json) ? envelope.revisions_json as BundleBatchRevisionRow[] : [])
      .map((rev) => [`${rev.page_id}:${Number(rev.revision)}`, rev]),
  );

  const keptRevisionTargets = new Map<string, { pageId: string; revision: number; revRow: BundleBatchRevisionRow }>();
  const addKeptRevision = (pageId: string, revision: number) => {
    const row = treeById.get(pageId);
    const key = `${pageId}:${revision}`;
    if (keptRevisionTargets.size >= maxRevisions || revision < 1 || !row || keptRevisionTargets.has(key)) return;
    if (docIdSet.has(pageId) && Number(row.head_revision) === revision) return;
    const revRow = revByKey.get(key);
    if (revRow) keptRevisionTargets.set(key, { pageId, revision, revRow });
  };
  for (const target of explicitTargets) addKeptRevision(target.pageId, target.revision);

  const headEntries: Array<{ pageId: string; row: Row; head: number; headRev: BundleBatchRevisionRow }> = [];
  for (const pageId of accessibleDocIds) {
    const row = treeById.get(pageId)!;
    const head = Number(row.head_revision);
    const headRev = revByKey.get(`${pageId}:${head}`);
    if (!headRev) continue;
    headEntries.push({ pageId, row, head, headRev });
    if (head > 1 && (alwaysPrevRevisionPageIds.has(pageId)
      || Boolean(autoDiffConversationId && Array.isArray(headRev.conversation_ids) && headRev.conversation_ids.includes(autoDiffConversationId)))) {
      addKeptRevision(pageId, head - 1);
    }
  }

  const sharedBlocks = Array.isArray(envelope?.blocks_json) ? envelope.blocks_json : [];
  const blockBodies = new Map<string, string>();
  for (const layout of Array.isArray(envelope?.block_layouts_json) ? envelope.block_layouts_json : []) {
    if (!Array.isArray(layout.indices)) continue;
    const bodies = layout.indices.flatMap((idx) => {
      const b = typeof idx === "number" && Number.isInteger(idx) ? sharedBlocks[idx] : null;
      return typeof b === "string" ? [{ body: b }] : [];
    });
    blockBodies.set(`${layout.page_id}:${Number(layout.revision)}`, reassemblePageMarkdownFromBlocks(bodies));
  }

  const buildDoc = (row: Row, revision: number, revRow: BundleBatchRevisionRow): PageDocument => ({
    ...summaryOf(row),
    body: row.storage_mode === "blocks" && revRow.kind !== "suggestion"
      ? (blockBodies.get(`${row.page_id}:${revision}`) ?? revRow.body ?? "")
      : (revRow.body ?? ""),
    revisionInfo: revisionInfoOf(revRow),
  });

  const pageDocuments: Record<string, PageDocument> = {};
  for (const { pageId, row, head, headRev } of headEntries) pageDocuments[pageId] = buildDoc(row, head, headRev);
  const pageRevisions: Record<string, PageDocument> = {};
  for (const [key, { pageId, revision, revRow }] of keptRevisionTargets) {
    pageRevisions[key] = buildDoc(treeById.get(pageId)!, revision, revRow);
  }
  return { pageDocuments, pageRevisions, summaries };
}
