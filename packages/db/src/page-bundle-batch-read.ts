import type { QueryResultRow } from "pg";
import type {
  PageAuthor,
  PageDocument,
  PageLink,
  PageLinkAnchor,
  PageMessageEdit,
  PageResultKind,
  PageRevision,
  PageSummary,
} from "@xmatrix/protocol";
import { channelCapabilityPredicate } from "./channel-capability-policy.js";
import type { DatabaseTransaction } from "./contracts.js";
import { assemblePageHeadBodies, assemblePageRevisionTargetsBatch } from "./page-block-storage.js";
import type { DatabasePlacementContext } from "./context.js";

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

export interface HumanMemoryContextSeedLinkRow {
  readonly link_id: string;
  readonly conversation_id: string;
  readonly page_id: string;
  readonly block_id: string;
  readonly source: PageLink["source"];
  readonly created_at: Date | string;
  readonly last_seen_at: Date | string;
  readonly anchor_json: PageLinkAnchor | null;
  readonly resolved_at: Date | string | null;
}

export interface HumanMemoryContextSeed {
  readonly role: string | null;
  readonly channelAuthorized: boolean;
  readonly links: HumanMemoryContextSeedLinkRow[];
  readonly trailPageIds: string[];
}

export interface HumanOpenBundleGate {
  readonly role: string | null;
  readonly channelAuthorized: boolean;
  readonly contentRevision: number | null;
  readonly editedIds: string[];
}

const HUMAN_READ_CAPABILITY_SQL = channelCapabilityPredicate({
  capability: "message_content_read",
  channelAlias: "c",
  principalKindSql: "'user'",
  principalIdSql: "$3",
});

/**
 * Combines `pageActor` (`space_members`), `requireChannelCapability`,
 * `linkRows`, and `listConversationCursorTrailCandidatePageIdsInTx` into ONE
 * single PostgreSQL round-trip for human Wave-1 `ChannelOpenBundle` reads.
 */
export async function readHumanMemoryContextSeedInTx(
  tx: DatabaseTransaction,
  input: {
    readonly spaceId: string;
    readonly conversationId: string;
    readonly userId: string;
    readonly maxLinks: number;
    readonly maxTrailCandidatePages: number;
  },
): Promise<HumanMemoryContextSeed> {
  const [row] = await tx.query<QueryResultRow & {
    role: string | null;
    channel_authorized: boolean;
    links_json: HumanMemoryContextSeedLinkRow[] | null;
    trail_page_ids: string[] | null;
  }>({
    name: "page_conversation_memory_context_seed_v1",
    text: `WITH member AS (
        SELECT role FROM data.space_members WHERE space_id = $1 AND user_id = $3 LIMIT 1
      ),
      auth_channel AS (
        SELECT EXISTS (
          SELECT 1 FROM data.channels c
          WHERE c.space_id = $1 AND c.channel_id = $2 AND ${HUMAN_READ_CAPABILITY_SQL}
        ) AS ok
      )
      SELECT
        (SELECT role FROM member) AS role,
        (SELECT ok FROM auth_channel) AS channel_authorized,
        CASE WHEN (SELECT ok FROM auth_channel) THEN COALESCE((
          SELECT json_agg(row_to_json(l)) FROM (
            SELECT link_id, conversation_id, page_id, block_id, source, created_at, last_seen_at, anchor_json, resolved_at
            FROM data.page_links
            WHERE space_id = $1 AND conversation_id = $2
            ORDER BY last_seen_at DESC, link_id
            LIMIT $4
          ) l
        ), '[]'::json) ELSE '[]'::json END AS links_json,
        CASE WHEN (SELECT ok FROM auth_channel) THEN ARRAY(
          SELECT DISTINCT t.page_id
          FROM data.page_cursor_trail t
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

/**
 * Combines `pageActor` (`space_members`), `requireChannelCapability`, and
 * `readPageEditWindow` into ONE single PostgreSQL round-trip for human Wave-2
 * `ChannelOpenBundle` reads.
 */
export async function readHumanOpenBundleGateInTx(
  tx: DatabaseTransaction,
  input: {
    readonly spaceId: string;
    readonly conversationId: string;
    readonly userId: string;
    readonly maxLinks: number;
  },
): Promise<HumanOpenBundleGate> {
  const [row] = await tx.query<QueryResultRow & {
    role: string | null;
    channel_authorized: boolean;
    content_revision: string | number | null;
    edited_ids: string[] | null;
  }>({
    name: "page_open_bundle_human_gate_v1",
    text: `WITH member AS (
        SELECT role FROM data.space_members WHERE space_id = $1 AND user_id = $3 LIMIT 1
      ),
      auth_channel AS (
        SELECT EXISTS (
          SELECT 1 FROM data.channels c
          WHERE c.space_id = $1 AND c.channel_id = $2 AND ${HUMAN_READ_CAPABILITY_SQL}
        ) AS ok
      )
      SELECT
        (SELECT role FROM member) AS role,
        (SELECT ok FROM auth_channel) AS channel_authorized,
        CASE WHEN (SELECT ok FROM auth_channel) THEN COALESCE((
          SELECT content_revision FROM data.channel_content_counters
          WHERE space_id = $1 AND channel_id = $2
        ), 0) ELSE NULL END AS content_revision,
        CASE WHEN (SELECT ok FROM auth_channel) THEN ARRAY(
          SELECT DISTINCT page_id FROM (
            SELECT page_id, source FROM data.page_links
            WHERE space_id = $1 AND conversation_id = $2
            ORDER BY last_seen_at DESC, link_id LIMIT $4
          ) links WHERE source = 'edit' ORDER BY page_id
        ) ELSE ARRAY[]::text[] END AS edited_ids`,
    values: [input.spaceId, input.conversationId, input.userId, input.maxLinks],
    maxRows: 1,
  });
  const parsedRev = row?.content_revision == null ? null : Number(row.content_revision);
  return {
    role: row?.role ?? null,
    channelAuthorized: row?.channel_authorized === true,
    contentRevision: parsedRev !== null && Number.isSafeInteger(parsedRev) && parsedRev >= 0 ? parsedRev : null,
    editedIds: Array.isArray(row?.edited_ids) ? row.edited_ids : [],
  };
}

export async function executeHumanMemoryContextInTx<Row extends BundleBatchPageRow, LinkOut, TrailEntry>(input: {
  readonly tx: DatabaseTransaction;
  readonly spaceId: string;
  readonly conversationId: string;
  readonly userId: string;
  readonly maxLinks: number;
  readonly maxTrailCandidatePages: number;
  readonly onRole: (role: string | null, channelAuthorized: boolean) => void;
  readonly loadTree: (candidateIds: readonly string[]) => Promise<Row[]>;
  readonly pageMetaOf: (row: Row) => { title: string; headRevision: number };
  readonly loadTrail: (accessiblePages: ReadonlyMap<string, { title: string; headRevision: number }>) => Promise<TrailEntry[]>;
  readonly mapLink: (row: HumanMemoryContextSeedLinkRow) => LinkOut;
}): Promise<{ spaceId: string; entries: TrailEntry[]; links: LinkOut[] }> {
  const seed = await readHumanMemoryContextSeedInTx(input.tx, {
    spaceId: input.spaceId,
    conversationId: input.conversationId,
    userId: input.userId,
    maxLinks: input.maxLinks,
    maxTrailCandidatePages: input.maxTrailCandidatePages,
  });
  input.onRole(seed.role, seed.channelAuthorized);
  const candidateIds = [...new Set([...seed.trailPageIds, ...seed.links.map((row) => row.page_id)])];
  if (candidateIds.length === 0) return { spaceId: input.spaceId, entries: [], links: [] };
  const tree = await input.loadTree(candidateIds);
  const candidateSet = new Set(candidateIds);
  const accessiblePages = new Map<string, { title: string; headRevision: number }>();
  for (const row of tree) {
    if (!candidateSet.has(row.page_id)) continue;
    accessiblePages.set(row.page_id, input.pageMetaOf(row));
  }
  const entries = seed.trailPageIds.some((id) => accessiblePages.has(id))
    ? await input.loadTrail(accessiblePages)
    : [];
  const links = seed.links.filter((row) => accessiblePages.has(row.page_id)).map(input.mapLink);
  return { spaceId: input.spaceId, entries, links };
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
    readonly readEdits: (extraTreeIds: readonly string[]) => Promise<{
      spaceId: string;
      edits: PageMessageEdit[];
      contentAuthority: { protocolVersion: 1; contentRevision: number };
      treeById?: Map<string, Row>;
    } | undefined>;
    readonly loadTree: (pageIds: readonly string[]) => Promise<Map<string, Row>>;
    readonly summaryOf: (row: Row) => PageSummary;
    readonly revisionInfoOf: (rev: BundleBatchRevisionRow) => PageRevision;
  },
): Promise<ReadOpenBundleEditsAndPagesResult> {
  let pageEdits: ReadOpenBundleEditsAndPagesResult["pageEdits"];
  let treeById: Map<string, Row> | undefined;
  if (input.agentMessageIds.length > 0) {
    const read = await input.readEdits(input.staticCandidateIds);
    if (read) {
      treeById = read.treeById;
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
  if (!treeById || neededIds.some((id) => !treeById!.has(id))) {
    treeById = await input.loadTree(neededIds);
  }
  const batch = await readBundlePagesInTx({
    tx: input.tx,
    spaceId: input.spaceId,
    treeById,
    documentPageIds: targets.documentPageIds,
    summaryPageIds: targets.summaryPageIds,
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

  const fullDocIds = new Set<string>();
  const addFullDoc = (pageId: string) => {
    if (fullDocIds.size < input.maxDocuments) fullDocIds.add(pageId);
  };
  const editedPageIds = new Set<string>();
  for (const edit of prioritizedEdits) {
    editedPageIds.add(edit.pageId);
    addFullDoc(edit.pageId);
  }
  for (const pageId of input.inlineEmbedPageIds) addFullDoc(pageId);
  for (const pageId of input.trailBlockPageIds) addFullDoc(pageId);
  let linkedCount = 0;
  for (const link of input.linkedCandidates) {
    if (linkedCount >= input.maxLinkedPages) break;
    if (link.alwaysInclude || editedPageIds.has(link.pageId)) {
      addFullDoc(link.pageId);
      linkedCount += 1;
    }
  }

  const revisions: Array<{ pageId: string; revision: number }> = [];
  const seenRevs = new Set<string>();
  const maxRevisionCandidates = input.maxRevisions + fullDocIds.size;
  for (const edit of prioritizedEdits) {
    for (const rev of collectEditRunRevisions(edit)) {
      if (rev <= 0 || revisions.length >= maxRevisionCandidates) break;
      const key = `${edit.pageId}:${rev}`;
      if (seenRevs.has(key)) continue;
      seenRevs.add(key);
      revisions.push({ pageId: edit.pageId, revision: rev });
    }
  }

  const summaryPageIds = input.inlineChipOnlyPageIds
    .filter((pageId) => !fullDocIds.has(pageId))
    .slice(0, input.maxSummaries);

  return {
    documentPageIds: [...fullDocIds],
    summaryPageIds,
    revisions,
    alwaysPrevRevisionPageIds: [...new Set([...editedPageIds, ...input.trailEditedPageIds])],
  };
}

/**
 * Reads all open-bundle head PageDocuments, historical PageDocument revisions,
 * and chip-only summaries inside ONE single `readInSpace` transaction:
 * 1 batch `page_revisions` query + 1 batch active blocks query + 1 deduplicated
 * historical block revisions query (replacing up to 40+ per-page sessions).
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

  const summaries: Array<{ pageId: string; title: string; headRevision: number }> = [];
  for (const pageId of summaryPageIds) {
    const row = treeById.get(pageId);
    if (!row) continue;
    summaries.push({
      pageId: row.page_id,
      title: row.title ?? "Untitled",
      headRevision: Number(row.head_revision),
    });
  }

  const accessibleDocIds: string[] = [];
  const docIdSet = new Set<string>();
  const wantedRevPairs = new Map<string, { pageId: string; revision: number }>();
  const addWanted = (pageId: string, revision: number) => {
    if (!Number.isSafeInteger(revision) || revision < 1) return;
    const key = `${pageId}:${revision}`;
    if (!wantedRevPairs.has(key)) wantedRevPairs.set(key, { pageId, revision });
  };

  for (const pageId of documentPageIds) {
    const row = treeById.get(pageId);
    if (!row || docIdSet.has(pageId)) continue;
    docIdSet.add(pageId);
    accessibleDocIds.push(pageId);
    const head = Number(row.head_revision);
    addWanted(pageId, head);
    if (head > 1 && (alwaysPrevRevisionPageIds.has(pageId) || Boolean(autoDiffConversationId))) {
      addWanted(pageId, head - 1);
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
    addWanted(target.pageId, target.revision);
  }

  if (wantedRevPairs.size === 0) {
    return { pageDocuments: {}, pageRevisions: {}, summaries };
  }

  const pairs = [...wantedRevPairs.values()];
  const revRows = await tx.query<BundleBatchRevisionRow>({
    name: "page_revisions_bundle_batch_read_v1",
    text: `SELECT r.page_id, r.revision, r.kind, r.body, r.authors_json, r.conversation_ids,
        r.based_on_revision, r.created_at, pr.kind AS result_kind, pr.text AS result_text
      FROM unnest($2::text[], $3::bigint[]) AS want(page_id, revision)
      JOIN data.page_revisions r
        ON r.space_id = $1 AND r.page_id = want.page_id AND r.revision = want.revision
      LEFT JOIN data.page_results pr
        ON pr.space_id = r.space_id AND pr.page_id = r.page_id AND pr.revision = r.revision`,
    values: [spaceId, pairs.map((p) => p.pageId), pairs.map((p) => String(p.revision))],
    maxRows: pairs.length,
  });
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

  // Batch-assemble `blocks`-mode bodies: active heads in one query, historical revisions in one deduplicated query.
  const blockHeadIds = new Set<string>();
  const blockHistoricalTargets: Array<{ pageId: string; revision: number }> = [];
  for (const { pageId, row, headRev } of headEntries) {
    if (row.storage_mode === "blocks" && headRev.kind !== "suggestion") {
      blockHeadIds.add(pageId);
    }
  }
  for (const { pageId, revision, revRow } of keptRevisionTargets.values()) {
    const row = treeById.get(pageId)!;
    if (row.storage_mode !== "blocks" || revRow.kind === "suggestion") continue;
    if (revision === Number(row.head_revision)) {
      blockHeadIds.add(pageId);
    } else {
      blockHistoricalTargets.push({ pageId, revision });
    }
  }

  const headBodies = blockHeadIds.size > 0
    ? await assemblePageHeadBodies(tx, spaceId, [...blockHeadIds])
    : new Map<string, string>();
  const historicalBodies = blockHistoricalTargets.length > 0
    ? await assemblePageRevisionTargetsBatch(tx, { spaceId, targets: blockHistoricalTargets })
    : new Map<string, string>();

  const resolveBody = (row: Row, revision: number, revRow: BundleBatchRevisionRow): string => {
    if (row.storage_mode === "blocks" && revRow.kind !== "suggestion") {
      if (revision === Number(row.head_revision)) {
        return headBodies.get(row.page_id) ?? revRow.body ?? "";
      }
      const assembled = historicalBodies.get(`${row.page_id}:${revision}`);
      if (assembled !== undefined) return assembled;
    }
    return revRow.body ?? "";
  };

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
