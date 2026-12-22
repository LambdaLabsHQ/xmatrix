import type { QueryResultRow } from "pg";
import { sha256Hex } from "@xmatrix/protocol";
import { canonicalPageMarkdown, pageChangedDocBlocksAsync } from "@xmatrix/protocol/page-document";
import type { DatabaseTransaction } from "./contracts.js";

/**
 * When each section of a page last changed (pages-live-document.md §3.2): walked from the newest revision
 * back, cached on `page_revisions.changed_blocks` so steady-state reads avoid document comparisons.
 */

export type SectionRevisionRow = QueryResultRow & { revision: string | number; changed_blocks: string[] | null };

export interface DerivedSectionChange { revision: number; previous: number; changed: string[] }

const MAX_KEPT_SECTIONS = 2_000;
const MAX_PRECOMPUTE_BODY_CHARS = 256_000;

/** Precompute the sections changed by a new revision at write time. */
export async function deriveChangedBlocksForWrite(previousBody: string, nextBody: string): Promise<string[] | null> {
  if (previousBody.length + nextBody.length > MAX_PRECOMPUTE_BODY_CHARS) return null;
  const cache = new Map<string, string>();
  const changed = await pageChangedDocBlocksAsync(previousBody, nextBody, async (section) => {
    let form = cache.get(section);
    if (form === undefined) cache.set(section, form = canonicalPageMarkdown(section));
    return form;
  });
  return changed.length <= MAX_KEPT_SECTIONS ? changed : null;
}

/**
 * Each of `order`'s sections, with the newest revision in `rows` that changed it.
 * Bodies are read only when a revision's changes are not derived yet, all at once.
 */
export async function walkSectionChanges<Row extends SectionRevisionRow>(
  rows: readonly Row[],
  order: readonly string[],
  readBodies: (revisions: number[]) => Promise<Map<number, string>>,
): Promise<{ updates: Map<string, Row>; derived: DerivedSectionChange[]; bodies: Map<number, string> }> {
  const open = new Set(order);
  const updates = new Map<string, Row>();
  const derived: DerivedSectionChange[] = [];
  let bodies: Map<number, string> | null = null;
  const cache = new Map<string, string>();
  const canonical = async (section: string) => {
    let form = cache.get(section);
    if (form === undefined) {
      await new Promise<void>((resolve) => setTimeout(resolve, 0));
      cache.set(section, form = canonicalPageMarkdown(section));
    }
    return form;
  };
  for (let index = 0; index < rows.length && open.size; index++) {
    const row = rows[index]!;
    const older = rows[index + 1];
    let changed = row.changed_blocks;
    if (changed === null) {
      if (older) {
        bodies ??= await readBodies(underivedFrom(rows, index));
        const newerBody = bodies.get(Number(row.revision));
        const olderBody = bodies.get(Number(older.revision));
        if (newerBody === undefined || olderBody === undefined) changed = [];
        else {
          changed = await pageChangedDocBlocksAsync(olderBody, newerBody, canonical);
          derived.push({ revision: Number(row.revision), previous: Number(older.revision), changed });
        }
      } else changed = Number(row.revision) === 1 ? [...open] : [];
    }
    for (const blockId of changed) if (open.delete(blockId)) updates.set(blockId, row);
  }
  return { updates, derived, bodies: bodies ?? new Map() };
}

function underivedFrom(rows: readonly SectionRevisionRow[], index: number): number[] {
  const revisions = new Set<number>();
  for (let at = index; at < rows.length - 1; at++) {
    if (rows[at]!.changed_blocks !== null) continue;
    revisions.add(Number(rows[at]!.revision));
    revisions.add(Number(rows[at + 1]!.revision));
  }
  return [...revisions];
}

/** The bodies of `revisions` of one page, in this transaction. */
export async function readRevisionBodies(
  tx: DatabaseTransaction,
  spaceId: string,
  pageId: string,
  revisions: readonly number[],
): Promise<Map<number, string>> {
  if (revisions.length === 0) return new Map();
  const rows = await tx.query<QueryResultRow & { revision: string | number; body: string }>({
    name: "page_revision_bodies_v1",
    text: `SELECT revision, body FROM data.page_revisions
      WHERE space_id=$1 AND page_id=$2 AND revision = ANY($3::bigint[])`,
    values: [spaceId, pageId, revisions.map(String)],
    maxRows: revisions.length,
  });
  return new Map(rows.map((row) => [Number(row.revision), row.body]));
}

/** Hashes each requested revision body for optimistic share-lock verification before persisting derivations. */
export async function hashRevisionBodies(
  revisions: readonly number[],
  bodies: ReadonlyMap<number, string>,
): Promise<Map<number, string>> {
  return new Map(await Promise.all(revisions.map(async (rev) => [rev, await sha256Hex(bodies.get(rev) ?? "")] as const)));
}

/**
 * Keeps derived `changed_blocks` under `FOR SHARE NOWAIT` only while the compared bodies are unchanged.
 */
export async function keepSectionChanges(
  tx: DatabaseTransaction,
  spaceId: string,
  pageId: string,
  derived: readonly DerivedSectionChange[],
  bodies: ReadonlyMap<number, string>,
): Promise<number> {
  const candidates = derived.filter((item) => item.changed.length <= MAX_KEPT_SECTIONS);
  if (candidates.length === 0) return 0;
  const revisions = [...new Set(candidates.flatMap((item) => [item.revision, item.previous]))];
  const compared = await hashRevisionBodies(revisions, bodies);
  const current = new Map((await tx.query<QueryResultRow & { revision: string | number; hash: string; underived: boolean }>({
    name: "page_revision_changes_lock_v1",
    text: `SELECT revision, encode(sha256(convert_to(body, 'UTF8')), 'hex') AS hash, changed_blocks IS NULL AS underived
      FROM data.page_revisions WHERE space_id=$1 AND page_id=$2 AND revision = ANY($3::bigint[])
      ORDER BY revision FOR SHARE NOWAIT`,
    values: [spaceId, pageId, revisions.map(String)],
    maxRows: revisions.length,
  })).map((row) => [Number(row.revision), row]));
  const unchanged = (rev: number) => current.get(rev)?.hash === compared.get(rev);
  const kept = candidates.filter((item) => current.get(item.revision)?.underived === true
    && unchanged(item.revision) && unchanged(item.previous));
  if (kept.length === 0) return 0;
  await tx.query({
    name: "page_revision_changes_keep_v1",
    text: `UPDATE data.page_revisions r SET changed_blocks = ARRAY(SELECT jsonb_array_elements_text(d.changed::jsonb))
      FROM unnest($3::bigint[], $4::text[]) AS d(revision, changed)
      WHERE r.space_id=$1 AND r.page_id=$2 AND r.revision=d.revision AND r.changed_blocks IS NULL`,
    values: [spaceId, pageId, kept.map((item) => String(item.revision)), kept.map((item) => JSON.stringify(item.changed))],
    maxRows: 0,
  });
  return kept.length;
}
