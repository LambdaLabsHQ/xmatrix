import { PAGE_RESULT_KINDS, type PageResultKind } from "@xmatrix/protocol";
import type { QueryResultRow } from "pg";
import type { DatabaseTransaction } from "./contracts.js";
import { openToEveryMember } from "./page-control-shared.js";
import { compact, optTrimmed } from "./row-codec.js";
import { storedIso as iso } from "./stored-values.js";

/** Settled summary/result update on an open (non-restricted) Memory page for `space:pages` fanout. */
export interface OpenSpacePageSummaryEvent {
  spaceId: string;
  pageId: string;
  title: string;
  revision: number;
  summary: string;
  resultKind?: PageResultKind;
  resultText?: string;
  blockId?: string;
  blockTitle?: string;
  at: string;
}

interface PageResultRowFields {
  title: string | null;
  summary: string | null;
  result_kind: PageResultKind | null;
  result_text: string | null;
  block_id: string | null;
  block_title: string | null;
}

function toOpenPageSummaryEvent(
  spaceId: string,
  pageId: string,
  revision: number,
  at: Date | string,
  unnamedTitle: string,
  row: PageResultRowFields,
): OpenSpacePageSummaryEvent {
  return compact({
    spaceId,
    pageId,
    title: optTrimmed(row.title) ?? unnamedTitle,
    revision,
    summary: typeof row.summary === "string" ? row.summary.trim() : "",
    resultKind: row.result_kind && PAGE_RESULT_KINDS.includes(row.result_kind) ? row.result_kind : undefined,
    resultText: optTrimmed(row.result_text),
    blockId: optTrimmed(row.block_id),
    blockTitle: optTrimmed(row.block_title),
    at: iso(at),
  });
}

/**
 * Loads the settled summary/result payload for an open (non-restricted) Memory page at `revision`.
 * Returns `null` if the page or any ancestor up to root is restricted (fail-closed) or missing.
 */
export async function readOpenSpacePageSummaryEventInTx(
  tx: DatabaseTransaction,
  input: { spaceId: string; pageId: string; revision: number; maxDepth: number; unnamedTitle: string },
): Promise<OpenSpacePageSummaryEvent | null> {
  const [row] = await tx.query<QueryResultRow & PageResultRowFields & {
    is_open: boolean | null; max_depth: number | null; summary_at: Date | string | null;
  }>({
    name: "page_summary_open_event_v1",
    text: `WITH RECURSIVE chain AS (
        SELECT page_id, parent_page_id, access_mode, 0 AS depth
        FROM data.pages WHERE space_id=$1 AND page_id=$2
        UNION ALL
        SELECT p.page_id, p.parent_page_id, p.access_mode, c.depth + 1
        FROM data.pages p JOIN chain c ON p.space_id=$1 AND p.page_id=c.parent_page_id
        WHERE c.depth < $3
      )
      SELECT bool_and(c.access_mode = 'open') AS is_open, max(c.depth)::int AS max_depth,
        (SELECT data.page_title(r.body) FROM data.page_revisions r
         WHERE r.space_id=$1 AND r.page_id=$2 AND r.revision=$4) AS title,
        p.summary, p.summary_at, res.kind AS result_kind, res.text AS result_text, res.block_id, res.block_title
      FROM chain c
      JOIN data.pages p ON p.space_id=$1 AND p.page_id=$2
      LEFT JOIN data.page_results res ON res.space_id=$1 AND res.page_id=$2 AND res.revision=$4
      GROUP BY p.summary, p.summary_at, res.kind, res.text, res.block_id, res.block_title`,
    values: [input.spaceId, input.pageId, input.maxDepth, input.revision],
    maxRows: 1,
  });
  if (!row?.is_open || typeof row.max_depth !== "number" || row.max_depth >= input.maxDepth) return null;
  const event = toOpenPageSummaryEvent(
    input.spaceId, input.pageId, input.revision, row.summary_at ?? new Date(), input.unnamedTitle, row,
  );
  return event.summary ? event : null;
}

/**
 * Lists recent open Memory pages in `spaceId` (excluding restricted pages and
 * descendants of restricted pages) for seeding `space:pages` live-source feeds.
 */
export async function listRecentOpenSpacePagesInTx(
  tx: DatabaseTransaction,
  input: { spaceId: string; limit: number; maxPages: number; unnamedTitle: string },
): Promise<OpenSpacePageSummaryEvent[]> {
  const rows = await tx.query<QueryResultRow & PageResultRowFields & {
    page_id: string; parent_page_id: string | null; access_mode: "open" | "restricted";
    head_revision: string | number; summary_at: Date | string | null; updated_at: Date | string;
  }>({
    name: "page_list_recent_open_space_pages_v1",
    text: `SELECT p.page_id, p.parent_page_id, p.access_mode, p.head_revision,
        p.summary, p.summary_at, p.updated_at, data.page_title(rev.body) AS title,
        res.kind AS result_kind, res.text AS result_text, res.block_id, res.block_title
      FROM data.pages p
      LEFT JOIN data.page_revisions rev
        ON rev.space_id=p.space_id AND rev.page_id=p.page_id AND rev.revision=p.head_revision
      LEFT JOIN data.page_results res
        ON res.space_id=p.space_id AND res.page_id=p.page_id AND res.revision=COALESCE(p.summary_revision, p.head_revision)
      WHERE p.space_id=$1
      LIMIT ${input.maxPages + 1}`,
    values: [input.spaceId],
    maxRows: input.maxPages + 1,
  });
  return rows
    .filter((row) => openToEveryMember(rows, row.page_id))
    .sort((a, b) => Date.parse(iso(b.summary_at ?? b.updated_at)) - Date.parse(iso(a.summary_at ?? a.updated_at)))
    .slice(0, input.limit)
    .map((row) => toOpenPageSummaryEvent(
      input.spaceId, row.page_id, Number(row.head_revision) || 1, row.summary_at ?? row.updated_at, input.unnamedTitle, row,
    ));
}
