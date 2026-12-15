import type { QueryResultRow } from "pg";
import type { PageAuthor, PageDocument, PageResultKind, PageRevision, PageSummary } from "@xmatrix/protocol";
import type { DatabaseTransaction } from "./contracts.js";
import { assemblePageHeadBodies, assemblePageRevisionTargetsBatch } from "./page-block-storage.js";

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
