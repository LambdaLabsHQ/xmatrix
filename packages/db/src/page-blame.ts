import type { QueryResultRow } from "pg";
import { pageBlameFirst, pageBlameStep } from "@xmatrix/protocol/page-document";
import type { DatabaseTransaction } from "./contracts.js";
import { hashRevisionBodies } from "./page-section-changes.js";

/**
 * Who wrote each piece of a page (protocol page-blame.ts): derived incrementally
 * and cached on `page_revisions.blame`.
 */

export type BlameRevisionRow = QueryResultRow & { revision: string | number; blame: number[] | null };

const BLAME_BATCH = 24;

export interface DerivedBlames {
  base: { revision: number; runs: number[] } | null;
  blames: Array<{ revision: number; runs: number[] }>;
  bodies: ReadonlyMap<number, string>;
}

/**
 * The newest revision's blame and body, from `rows`: the page's line from its newest derived revision (or its
 * first) to the newest. Progress is handed to `keep` batch by batch.
 */
export async function walkBlame(
  rows: readonly BlameRevisionRow[],
  readBodies: (revisions: number[]) => Promise<Map<number, string>>,
  keep: (derived: DerivedBlames) => Promise<unknown>,
): Promise<{ revision: number; body: string; runs: number[] } | null> {
  if (rows.length === 0) return null;
  const first = rows[0]!;
  let previous: { revision: number; body: string | null; runs: number[] | null } = {
    revision: Number(first.revision), body: null, runs: first.blame,
  };
  let index = previous.runs === null ? 0 : 1;
  while (true) {
    const batch = rows.slice(index, index + BLAME_BATCH);
    const wanted = batch.map((row) => Number(row.revision));
    if (previous.body === null) wanted.push(previous.revision);
    const bodies = await readBodies([...new Set(wanted)]);
    let before = previous.body ?? bodies.get(previous.revision) ?? "";
    previous.body = before;
    const base = previous.runs === null ? null : { revision: previous.revision, runs: previous.runs };
    const blames: DerivedBlames["blames"] = [];
    for (const row of batch) {
      const revision = Number(row.revision);
      const body = bodies.get(revision) ?? "";
      const runs = previous.runs === null
        ? pageBlameFirst(body, revision)
        : pageBlameStep(before, previous.runs, body, revision);
      before = body;
      blames.push({ revision, runs });
      previous = { revision, body, runs };
      await new Promise<void>((resolve) => setTimeout(resolve, 0));
    }
    if (blames.length) await keep({ base, blames, bodies }).catch(() => undefined);
    index += batch.length;
    if (index >= rows.length) return { revision: previous.revision, body: before, runs: previous.runs ?? [] };
  }
}

/** Keeps a batch of derived blames under `FOR SHARE NOWAIT` while the compared bodies and base remain unchanged. */
export async function keepBlames(
  tx: DatabaseTransaction,
  spaceId: string,
  pageId: string,
  derived: DerivedBlames,
): Promise<number> {
  const revisions = [...new Set([...(derived.base ? [derived.base.revision] : []),
    ...derived.blames.map((item) => item.revision)])];
  const compared = await hashRevisionBodies(revisions, derived.bodies);
  const current = new Map((await tx.query<QueryResultRow & { revision: string | number; hash: string; blame: number[] | null }>({
    name: "page_revision_blame_lock_v1",
    text: `SELECT revision, encode(sha256(convert_to(body, 'UTF8')), 'hex') AS hash, blame
      FROM data.page_revisions WHERE space_id=$1 AND page_id=$2 AND revision = ANY($3::bigint[])
      ORDER BY revision FOR SHARE NOWAIT`,
    values: [spaceId, pageId, revisions.map(String)],
    maxRows: revisions.length,
  })).map((row) => [Number(row.revision), row]));
  if (revisions.some((rev) => current.get(rev)?.hash !== compared.get(rev))) return 0;
  if (derived.base && !sameRuns(current.get(derived.base.revision)?.blame ?? null, derived.base.runs)) return 0;
  await tx.query({
    name: "page_revision_blame_keep_v1",
    text: `UPDATE data.page_revisions r SET blame = ARRAY(SELECT jsonb_array_elements_text(d.runs::jsonb)::int)
      FROM unnest($3::bigint[], $4::text[]) AS d(revision, runs)
      WHERE r.space_id=$1 AND r.page_id=$2 AND r.revision=d.revision AND r.blame IS NULL`,
    values: [spaceId, pageId, derived.blames.map((item) => String(item.revision)),
      derived.blames.map((item) => JSON.stringify(item.runs))],
    maxRows: 0,
  });
  return derived.blames.length;
}

function sameRuns(kept: readonly number[] | null, runs: readonly number[]): boolean {
  return kept !== null && kept.length === runs.length && kept.every((value, index) => Number(value) === runs[index]);
}
