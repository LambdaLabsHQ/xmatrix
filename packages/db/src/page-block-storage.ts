import type { QueryResultRow } from "pg";
import {
  PAGE_BODY_SAFETY_MAX_BYTES, allocateBalancedPagePositions, PagePositionError,
  reassemblePageMarkdownFromBlocks, sha256Hex, splitPageMarkdownToBlocks,
  utf8ByteLength, verifyOpenBundleBatchRowCap,
  type PageAuthor, type PageMarkdownBlock, type PageRevision,
} from "@xmatrix/protocol";
import { canonicalPageMarkdown } from "@xmatrix/protocol/page-document";
import type { DatabaseTransaction } from "./contracts.js";

/**
 * Phase 3b Unified Block Storage engine for Pages (`storage_mode = 'blocks'`):
 * stores top-level blocks in `data.messages`, `data.block_revisions`,
 * `data.container_blocks`, and per-revision manifests in `data.container_revisions`.
 */

const MAX_BLOCK_BYTES = PAGE_BODY_SAFETY_MAX_BYTES;
const MAX_PAGE_BLOCKS = 2_000;
const PAGES_PER_ACTIVE_BLOCKS_BATCH = 20;

if (!verifyOpenBundleBatchRowCap({ maxBlocksPerPage: MAX_PAGE_BLOCKS, perPageActiveBlockLimit: MAX_PAGE_BLOCKS, sharedActiveBlockRowCap: null })) {
  throw new Error("Invalid openBundle page-block row-cap configuration");
}

export type PageBlockKind = "heading" | "program" | "prose";

export interface PlannedBlockPlacementUpdate {
  blockId: string;
  position: string;
  headingSlug: string | null;
}

export interface IncomingPageBlock {
  body: string;
  contentHash: string;
  blockKind: PageBlockKind;
  headingSlug: string | null;
  nornName: string | null;
}

export interface PlannedBlockCreate extends PlannedBlockPlacementUpdate {
  body: string;
  contentHash: string;
  blockKind: PageBlockKind;
}

export interface StoredPageBlock extends PlannedBlockCreate {
  localSequence: number;
  entityVersion: number;
}

export interface PlannedBlockEdit extends PlannedBlockCreate {
  nextVersion: number;
  placementChanged: boolean;
}

export interface PageBlockDiffPlan {
  created: PlannedBlockCreate[];
  edited: PlannedBlockEdit[];
  placementUpdates: PlannedBlockPlacementUpdate[];
  removedBlockIds: string[];
  orderedBlocks: Array<{ blockId: string; revision: number }>;
  changedBlockIds: string[];
}

export type BlockVerificationResult =
  | { ok: true; blocks: IncomingPageBlock[] }
  | { ok: false; reason: string };

const ACTIVE_PAGE_BLOCK_JOINS_SQL = `JOIN LATERAL (
    SELECT m.entity_version, m.block_kind, m.content_hash FROM data.messages m
    WHERE m.space_id = cb.space_id AND m.message_id = cb.block_id
      AND m.container_kind = 'page' AND m.deleted_at IS NULL
    LIMIT 1
  ) m ON TRUE
  JOIN LATERAL (
    SELECT br.body FROM data.block_revisions br
    WHERE br.space_id = cb.space_id AND br.block_id = cb.block_id AND br.revision = m.entity_version
    LIMIT 1
  ) br ON TRUE`;

const ACTIVE_PAGE_BLOCK_FILTER_SQL = `cb.container_kind = 'page' AND cb.home_container_id = cb.container_id AND cb.removed_at IS NULL`;

function mapBlockKind(block: PageMarkdownBlock): PageBlockKind {
  return block.nodeType === "heading" ? "heading" : block.nornKind !== null ? "program" : "prose";
}

function boundedSlug(slug: string | null): string | null {
  return !slug ? null : slug.length <= 200 ? slug : slug.slice(0, 200);
}

/**
 * Split `markdown` into top-level blocks and verify lossless canonical
 * reassembly before persisting or upgrading a page to `storage_mode = 'blocks'`.
 */
export async function splitAndVerifyPageBlocks(markdown: string): Promise<BlockVerificationResult> {
  try {
    const split = splitPageMarkdownToBlocks(markdown);
    if (split.length > MAX_PAGE_BLOCKS) {
      return { ok: false, reason: `page_block_count_exceeds_${MAX_PAGE_BLOCKS}` };
    }
    if (split.some((block) => utf8ByteLength(block.body) > MAX_BLOCK_BYTES)) {
      return { ok: false, reason: "block_body_exceeds_safety_limit" };
    }
    if (canonicalPageMarkdown(reassemblePageMarkdownFromBlocks(split)) !== canonicalPageMarkdown(markdown)) {
      return { ok: false, reason: "canonical_roundtrip_mismatch" };
    }
    const blocks: IncomingPageBlock[] = await Promise.all(split.map(async (block) => ({
      body: block.body,
      contentHash: await sha256Hex(block.body),
      blockKind: mapBlockKind(block),
      headingSlug: boundedSlug(block.headingSlug),
      nornName: block.nornName,
    })));
    return { ok: true, blocks };
  } catch (error) {
    return { ok: false, reason: error instanceof Error ? `split_error:${error.message}` : "split_error:unknown" };
  }
}

/** Compute Longest Common Subsequence index pairs matching exact content hashes. */
function lcsMatchPairs(
  existing: readonly StoredPageBlock[],
  incoming: readonly IncomingPageBlock[],
): Array<[oldIndex: number, newIndex: number]> {
  const n = existing.length;
  const m = incoming.length;
  if (n === 0 || m === 0) return [];
  let prefix = 0;
  while (prefix < n && prefix < m && existing[prefix]!.contentHash === incoming[prefix]!.contentHash) prefix++;
  let suffix = 0;
  while (
    suffix < n - prefix && suffix < m - prefix &&
    existing[n - 1 - suffix]!.contentHash === incoming[m - 1 - suffix]!.contentHash
  ) suffix++;
  const pairs: Array<[number, number]> = [];
  for (let i = 0; i < prefix; i++) pairs.push([i, i]);

  const midN = n - prefix - suffix;
  const midM = m - prefix - suffix;
  if (midN > 0 && midM > 0) {
    if (midN * midM <= 250_000) {
      const stride = midM + 1;
      const dp = new Int32Array((midN + 1) * stride);
      for (let i = midN - 1; i >= 0; i--) {
        const oldHash = existing[prefix + i]!.contentHash;
        for (let j = midM - 1; j >= 0; j--) {
          dp[i * stride + j] = oldHash === incoming[prefix + j]!.contentHash
            ? dp[(i + 1) * stride + (j + 1)]! + 1
            : Math.max(dp[(i + 1) * stride + j]!, dp[i * stride + (j + 1)]!);
        }
      }
      for (let i = 0, j = 0; i < midN && j < midM;) {
        if (existing[prefix + i]!.contentHash === incoming[prefix + j]!.contentHash) {
          pairs.push([prefix + i++, prefix + j++]);
        } else if (dp[(i + 1) * stride + j]! >= dp[i * stride + (j + 1)]!) i++;
        else j++;
      }
    } else {
      const queues = new Map<string, number[]>();
      for (let i = 0; i < midN; i++) {
        const h = existing[prefix + i]!.contentHash;
        const q = queues.get(h);
        if (q) q.push(prefix + i);
        else queues.set(h, [prefix + i]);
      }
      let lastOld = prefix - 1;
      for (let j = 0; j < midM; j++) {
        const q = queues.get(incoming[prefix + j]!.contentHash);
        while (q && q.length > 0 && q[0]! <= lastOld) q.shift();
        if (q && q.length > 0) {
          lastOld = q.shift()!;
          pairs.push([lastOld, prefix + j]);
        }
      }
    }
  }
  for (let k = 0; k < suffix; k++) pairs.push([n - suffix + k, m - suffix + k]);
  return pairs;
}

/** Pair unmatched blocks inside one gap so in-place edits preserve their `blockId`. */
function pairGapBlocks(
  existing: readonly StoredPageBlock[],
  incoming: readonly IncomingPageBlock[],
  oldStart: number,
  oldEnd: number,
  newStart: number,
  newEnd: number,
): Array<[oldIndex: number, newIndex: number]> {
  if (oldStart >= oldEnd || newStart >= newEnd) return [];
  const oldIndices = Array.from({ length: oldEnd - oldStart }, (_, k) => oldStart + k);
  const newIndices = Array.from({ length: newEnd - newStart }, (_, k) => newStart + k);
  const pairedOld = new Set<number>();
  const pairedNew = new Set<number>();
  const pairs: Array<[number, number]> = [];
  const pairPass = (matches: (oldBlock: StoredPageBlock, newBlock: IncomingPageBlock) => boolean) => {
    for (const j of newIndices) {
      if (pairedNew.has(j)) continue;
      const found = oldIndices.find((i) => !pairedOld.has(i) && matches(existing[i]!, incoming[j]!));
      if (found !== undefined) {
        pairedOld.add(found);
        pairedNew.add(j);
        pairs.push([found, j]);
      }
    }
  };
  pairPass((oldB, newB) => Boolean(newB.headingSlug) && oldB.headingSlug === newB.headingSlug);
  pairPass((oldB, newB) => oldB.blockKind === newB.blockKind);
  const remOld = oldIndices.filter((i) => !pairedOld.has(i));
  const remNew = newIndices.filter((j) => !pairedNew.has(j));
  for (let k = 0; k < Math.min(remOld.length, remNew.length); k++) pairs.push([remOld[k]!, remNew[k]!]);
  return pairs;
}

/**
 * Compute fractional positions for `desired` slots, reusing existing positions
 * when strictly increasing and allocating between neighbors for inserts/moves.
 */
function assignPositions(existingPositions: ReadonlyArray<string | null>): string[] {
  const n = existingPositions.length;
  if (n === 0) return [];
  const result: Array<string | null> = Array.from({ length: n }, () => null);
  let lastKept = "";
  for (let i = 0; i < n; i++) {
    const pos = existingPositions[i];
    if (pos && (!lastKept || pos > lastKept)) {
      result[i] = pos;
      lastKept = pos;
    }
  }
  try {
    for (let i = 0; i < n;) {
      if (result[i] !== null) { i++; continue; }
      const start = i;
      while (i < n && result[i] === null) i++;
      const gap = allocateBalancedPagePositions(i - start, start > 0 ? result[start - 1]! : null, i < n ? result[i]! : null);
      for (let k = start; k < i; k++) result[k] = gap[k - start]!;
    }
    return result as string[];
  } catch (error) {
    if (error instanceof PagePositionError) return allocateBalancedPagePositions(n, null);
    throw error;
  }
}

/**
 * Pure deterministic diff between a page's active blocks and incoming parsed blocks.
 * Untouched blocks keep their `blockId` and `entityVersion` (0 new `block_revisions`).
 */
export function planPageBlockDiff(
  existing: readonly StoredPageBlock[],
  incoming: readonly IncomingPageBlock[],
  allocateBlockId: () => string = () => crypto.randomUUID(),
): PageBlockDiffPlan {
  const lcsPairs = lcsMatchPairs(existing, incoming);
  const matchedOldByNew = new Map<number, { oldIndex: number; unchanged: boolean }>();
  const usedOld = new Set<number>();
  const recordGap = (oldStart: number, oldEnd: number, newStart: number, newEnd: number) => {
    for (const [gapOld, gapNew] of pairGapBlocks(existing, incoming, oldStart, oldEnd, newStart, newEnd)) {
      matchedOldByNew.set(gapNew, { oldIndex: gapOld, unchanged: false });
      usedOld.add(gapOld);
    }
  };
  let prevOld = 0, prevNew = 0;
  for (const [oldIdx, newIdx] of lcsPairs) {
    recordGap(prevOld, oldIdx, prevNew, newIdx);
    matchedOldByNew.set(newIdx, { oldIndex: oldIdx, unchanged: true });
    usedOld.add(oldIdx);
    prevOld = oldIdx + 1;
    prevNew = newIdx + 1;
  }
  recordGap(prevOld, existing.length, prevNew, incoming.length);

  const positions = assignPositions(incoming.map((_, newIdx) => {
    const match = matchedOldByNew.get(newIdx);
    return match ? existing[match.oldIndex]!.position : null;
  }));

  const created: PlannedBlockCreate[] = [];
  const edited: PlannedBlockEdit[] = [];
  const placementUpdates: PlannedBlockPlacementUpdate[] = [];
  const orderedBlocks: Array<{ blockId: string; revision: number }> = [];
  const changedBlockIds: string[] = [];

  for (let newIdx = 0; newIdx < incoming.length; newIdx++) {
    const nextBlock = incoming[newIdx]!;
    const position = positions[newIdx]!;
    const match = matchedOldByNew.get(newIdx);
    if (!match) {
      const blockId = allocateBlockId();
      created.push({ blockId, body: nextBlock.body, contentHash: nextBlock.contentHash,
        blockKind: nextBlock.blockKind, position, headingSlug: nextBlock.headingSlug });
      orderedBlocks.push({ blockId, revision: 1 });
      changedBlockIds.push(blockId);
      continue;
    }
    const oldBlock = existing[match.oldIndex]!;
    const placementChanged = oldBlock.position !== position || oldBlock.headingSlug !== nextBlock.headingSlug;
    if (match.unchanged) {
      if (placementChanged) {
        placementUpdates.push({ blockId: oldBlock.blockId, position, headingSlug: nextBlock.headingSlug });
        changedBlockIds.push(oldBlock.blockId);
      }
      orderedBlocks.push({ blockId: oldBlock.blockId, revision: oldBlock.entityVersion });
    } else {
      const nextVersion = oldBlock.entityVersion + 1;
      edited.push({ blockId: oldBlock.blockId, nextVersion, body: nextBlock.body, contentHash: nextBlock.contentHash,
        blockKind: nextBlock.blockKind, position, headingSlug: nextBlock.headingSlug, placementChanged });
      orderedBlocks.push({ blockId: oldBlock.blockId, revision: nextVersion });
      changedBlockIds.push(oldBlock.blockId);
    }
  }

  const removedBlockIds: string[] = [];
  for (let oldIdx = 0; oldIdx < existing.length; oldIdx++) {
    if (!usedOld.has(oldIdx)) {
      removedBlockIds.push(existing[oldIdx]!.blockId);
      changedBlockIds.push(existing[oldIdx]!.blockId);
    }
  }
  return { created, edited, placementUpdates, removedBlockIds, orderedBlocks, changedBlockIds };
}

function primaryAuthor(authors: readonly PageAuthor[]): { kind: "user" | "agent"; id: string } {
  const first = authors[0];
  return first && (first.kind === "user" || first.kind === "agent") && first.id
    ? { kind: first.kind, id: first.id }
    : { kind: "user", id: "system" };
}

function bodyPreviewJson(body: string): string {
  return JSON.stringify({ bodyPreview: body.slice(0, 500) });
}

async function insertCreatedBlocks(
  tx: DatabaseTransaction,
  input: {
    spaceId: string; pageId: string; created: readonly PlannedBlockCreate[];
    authors: readonly PageAuthor[]; nextTimelineSeq: number; nextLocalSeq: number; now: string;
  },
): Promise<void> {
  if (input.created.length === 0) return;
  const author = primaryAuthor(input.authors);
  const blockIds = input.created.map((b) => b.blockId);
  const contentHashes = input.created.map((b) => b.contentHash);
  await tx.query({
    name: "page_blocks_insert_messages_v1",
    text: `INSERT INTO data.messages (
        space_id, channel_id, message_id, timeline_sequence, entity_version,
        author_kind, author_id, message_kind, content_hash, payload_kind, payload_ref,
        body_hash, preview_json, sent_at, created_at, updated_at, search_rank_sequence,
        container_kind, block_kind, home_container_id
      )
      SELECT $1, $2, u.block_id, u.timeline_seq, 1,
        $3, $4, 'xmatrix.page.block', u.content_hash, 'hot-inline', u.payload_ref,
        u.content_hash, u.preview::jsonb, $5::timestamptz, $5::timestamptz, $5::timestamptz, u.rank_seq,
        'page', u.block_kind, $2
      FROM unnest($6::text[], $7::bigint[], $8::text[], $9::text[], $10::text[], $11::text[], $12::text[])
        AS u(block_id, timeline_seq, content_hash, payload_ref, rank_seq, block_kind, preview)`,
    values: [
      input.spaceId, input.pageId, author.kind, author.id, input.now,
      blockIds, input.created.map((_, i) => String(input.nextTimelineSeq + i)), contentHashes,
      contentHashes.map((h) => `inline:${h}`), blockIds.map((id) => `pblk:${id}`),
      input.created.map((b) => b.blockKind), input.created.map((b) => bodyPreviewJson(b.body)),
    ],
    maxRows: 0,
  });
  await tx.query({
    name: "page_blocks_insert_revisions_v1",
    text: `INSERT INTO data.block_revisions (
        space_id, block_id, revision, kind, body, content_hash,
        authors_json, source_container_id, created_at, updated_at
      )
      SELECT $1, u.block_id, 1, 'create', u.body, u.content_hash,
        $3::jsonb, $2, $4::timestamptz, $4::timestamptz
      FROM unnest($5::text[], $6::text[], $7::text[]) AS u(block_id, body, content_hash)`,
    values: [input.spaceId, input.pageId, JSON.stringify(input.authors), input.now,
      blockIds, input.created.map((b) => b.body), contentHashes],
    maxRows: 0,
  });
  await tx.query({
    name: "page_blocks_insert_placements_v1",
    text: `INSERT INTO data.container_blocks (
        space_id, container_id, block_id, container_kind, home_container_id,
        position, parent_block_id, role, local_sequence, heading_slug,
        placed_at, updated_at, removed_at
      )
      SELECT $1, $2, u.block_id, 'page', $2,
        u.position, NULL, 'body', u.local_seq, u.heading_slug,
        $3::timestamptz, $3::timestamptz, NULL
      FROM unnest($4::text[], $5::text[], $6::bigint[], $7::text[])
        AS u(block_id, position, local_seq, heading_slug)`,
    values: [input.spaceId, input.pageId, input.now, blockIds, input.created.map((b) => b.position),
      input.created.map((_, i) => String(input.nextLocalSeq + i)), input.created.map((b) => b.headingSlug)],
    maxRows: 0,
  });
}

async function insertContainerRevisionManifest(
  tx: DatabaseTransaction,
  input: {
    spaceId: string; pageId: string; revision: number; kind: PageRevision["kind"] | "upgrade";
    basedOnRevision: number | null; authors: readonly PageAuthor[];
    changedBlockIds: readonly string[]; orderedBlocks: ReadonlyArray<{ blockId: string; revision: number }>; now: string;
  },
): Promise<void> {
  const blockRevisions = Object.fromEntries(input.orderedBlocks.map((item) => [item.blockId, item.revision]));
  await tx.query({
    name: "page_container_revision_insert_v1",
    text: `INSERT INTO data.container_revisions (
        space_id, container_id, revision, container_kind, kind, based_on_revision,
        authors_json, changed_block_ids, block_revisions_json, order_checkpoint_json, created_at
      )
      VALUES ($1, $2, $3, 'page', $4, $5, $6::jsonb, $7::text[], $8::jsonb, $9::jsonb, $10::timestamptz)`,
    values: [
      input.spaceId, input.pageId, input.revision, input.kind, input.basedOnRevision,
      JSON.stringify(input.authors), input.changedBlockIds.slice(0, MAX_PAGE_BLOCKS),
      JSON.stringify(blockRevisions), JSON.stringify(input.orderedBlocks.map((item) => item.blockId)), input.now,
    ],
    maxRows: 0,
  });
}

/** Seed a brand-new or freshly upgraded page's blocks and manifest at `revision`. */
export async function seedPageBlocks(
  tx: DatabaseTransaction,
  input: {
    spaceId: string; pageId: string; revision: number; kind: "edit" | "upgrade";
    basedOnRevision: number | null; blocks: readonly IncomingPageBlock[];
    authors: readonly PageAuthor[]; now: string;
  },
): Promise<StoredPageBlock[]> {
  const positions = allocateBalancedPagePositions(input.blocks.length, null);
  const created: PlannedBlockCreate[] = input.blocks.map((block, index) => ({
    blockId: crypto.randomUUID(), body: block.body, contentHash: block.contentHash,
    blockKind: block.blockKind, position: positions[index]!, headingSlug: block.headingSlug,
  }));
  await insertCreatedBlocks(tx, {
    spaceId: input.spaceId, pageId: input.pageId, created, authors: input.authors,
    nextTimelineSeq: 1, nextLocalSeq: 1, now: input.now,
  });
  await insertContainerRevisionManifest(tx, {
    spaceId: input.spaceId, pageId: input.pageId, revision: input.revision, kind: input.kind,
    basedOnRevision: input.basedOnRevision, authors: input.authors,
    changedBlockIds: created.map((b) => b.blockId),
    orderedBlocks: created.map((b) => ({ blockId: b.blockId, revision: 1 })), now: input.now,
  });
  return created.map((block, index) => ({ ...block, localSequence: index + 1, entityVersion: 1 }));
}

interface StoredPageBlockRow extends QueryResultRow {
  block_id: string; position: string; local_sequence: string | number; heading_slug: string | null;
  entity_version: string | number; block_kind: string | null; content_hash: string; body: string | null;
}

/** Read a `storage_mode = 'blocks'` page's active ordered blocks. */
export async function readActivePageBlocks(
  tx: DatabaseTransaction,
  spaceId: string,
  pageId: string,
): Promise<StoredPageBlock[]> {
  const rows = await tx.query<StoredPageBlockRow>({
    name: "page_blocks_active_read_v2",
    text: `SELECT cb.block_id, cb.position, cb.local_sequence, cb.heading_slug,
        m.entity_version, m.block_kind, m.content_hash, br.body
      FROM data.container_blocks cb
      ${ACTIVE_PAGE_BLOCK_JOINS_SQL}
      WHERE cb.space_id = $1 AND cb.container_id = $2 AND ${ACTIVE_PAGE_BLOCK_FILTER_SQL}
      ORDER BY cb.position COLLATE "C" ASC, cb.block_id COLLATE "C" ASC
      LIMIT ${MAX_PAGE_BLOCKS + 1}`,
    values: [spaceId, pageId],
    maxRows: MAX_PAGE_BLOCKS + 1,
  });
  return rows.map((row) => ({
    blockId: row.block_id,
    position: row.position,
    localSequence: Number(row.local_sequence),
    headingSlug: row.heading_slug,
    entityVersion: Number(row.entity_version),
    blockKind: row.block_kind === "heading" || row.block_kind === "program" ? row.block_kind : "prose",
    contentHash: row.content_hash,
    body: row.body ?? "",
  }));
}

export interface CommitPageBlockDiffResult extends PageBlockDiffPlan {
  activeBlocks: StoredPageBlock[];
}

/** Apply a minimal block diff for an edit/accept/restore commit on a `'blocks'` page. */
export async function commitPageBlockDiff(
  tx: DatabaseTransaction,
  input: {
    spaceId: string; pageId: string; revision: number; basedOnRevision: number;
    kind: "edit" | "accepted" | "restore"; existingBlocks: readonly StoredPageBlock[];
    incomingBlocks: readonly IncomingPageBlock[]; authors: readonly PageAuthor[]; now: string;
  },
): Promise<CommitPageBlockDiffResult> {
  const plan = planPageBlockDiff(input.existingBlocks, input.incomingBlocks);
  let nextLocalSeq = 1;

  if (plan.created.length > 0) {
    const seqs = (await tx.query<QueryResultRow & { max_timeline: string; max_local: string }>({
      name: "page_blocks_next_sequences_v1",
      text: `SELECT
          COALESCE((SELECT MAX(timeline_sequence) FROM data.messages
            WHERE space_id = $1 AND channel_id = $2 AND container_kind = 'page'), 0)::text AS max_timeline,
          COALESCE((SELECT MAX(local_sequence) FROM data.container_blocks
            WHERE space_id = $1 AND container_id = $2 AND container_kind = 'page'), 0)::text AS max_local`,
      values: [input.spaceId, input.pageId],
      maxRows: 1,
    }))[0]!;
    nextLocalSeq = Number(seqs.max_local) + 1;
    await insertCreatedBlocks(tx, {
      spaceId: input.spaceId, pageId: input.pageId, created: plan.created, authors: input.authors,
      nextTimelineSeq: Number(seqs.max_timeline) + 1, nextLocalSeq, now: input.now,
    });
  }

  if (plan.edited.length > 0) {
    const blockIds = plan.edited.map((b) => b.blockId);
    const nextVersions = plan.edited.map((b) => String(b.nextVersion));
    const contentHashes = plan.edited.map((b) => b.contentHash);
    await tx.query({
      name: "page_blocks_update_messages_v1",
      text: `UPDATE data.messages m
        SET entity_version = u.next_version, content_hash = u.content_hash, payload_ref = u.payload_ref,
            body_hash = u.content_hash, block_kind = u.block_kind, preview_json = u.preview::jsonb,
            edited_at = $3::timestamptz, updated_at = $3::timestamptz
        FROM unnest($4::text[], $5::bigint[], $6::text[], $7::text[], $8::text[], $9::text[])
          AS u(block_id, next_version, content_hash, payload_ref, block_kind, preview)
        WHERE m.space_id = $1 AND m.channel_id = $2 AND m.message_id = u.block_id
          AND m.container_kind = 'page'`,
      values: [
        input.spaceId, input.pageId, input.now, blockIds, nextVersions, contentHashes,
        contentHashes.map((h) => `inline:${h}`), plan.edited.map((b) => b.blockKind),
        plan.edited.map((b) => bodyPreviewJson(b.body)),
      ],
      maxRows: 0,
    });
    await tx.query({
      name: "page_blocks_insert_edit_revisions_v1",
      text: `INSERT INTO data.block_revisions (
          space_id, block_id, revision, kind, body, content_hash,
          based_on_revision, authors_json, source_container_id, created_at, updated_at
        )
        SELECT $1, u.block_id, u.next_version, $3, u.body, u.content_hash,
          u.next_version - 1, $4::jsonb, $2, $5::timestamptz, $5::timestamptz
        FROM unnest($6::text[], $7::bigint[], $8::text[], $9::text[])
          AS u(block_id, next_version, body, content_hash)`,
      values: [input.spaceId, input.pageId, input.kind, JSON.stringify(input.authors), input.now,
        blockIds, nextVersions, plan.edited.map((b) => b.body), contentHashes],
      maxRows: 0,
    });
  }

  const allPlacementUpdates: PlannedBlockPlacementUpdate[] = [
    ...plan.placementUpdates,
    ...plan.edited.filter((b) => b.placementChanged).map((b) => ({
      blockId: b.blockId, position: b.position, headingSlug: b.headingSlug,
    })),
  ];
  if (allPlacementUpdates.length > 0) {
    await tx.query({
      name: "page_blocks_update_placements_v2",
      text: `UPDATE data.container_blocks cb
        SET position = u.position, heading_slug = u.heading_slug, updated_at = $3::timestamptz
        FROM unnest($4::text[], $5::text[], $6::text[]) AS u(block_id, position, heading_slug)
        WHERE cb.space_id = $1 AND cb.container_id = $2 AND cb.block_id = u.block_id
          AND cb.container_kind = 'page' AND cb.home_container_id = cb.container_id`,
      values: [input.spaceId, input.pageId, input.now, allPlacementUpdates.map((u) => u.blockId),
        allPlacementUpdates.map((u) => u.position), allPlacementUpdates.map((u) => u.headingSlug)],
      maxRows: 0,
    });
  }

  if (plan.removedBlockIds.length > 0) {
    await tx.query({
      name: "page_blocks_remove_placements_v2",
      text: `UPDATE data.container_blocks
        SET removed_at = $3::timestamptz, updated_at = $3::timestamptz
        WHERE space_id = $1 AND container_id = $2 AND container_kind = 'page'
          AND home_container_id = container_id AND block_id = ANY($4::text[]) AND removed_at IS NULL`,
      values: [input.spaceId, input.pageId, input.now, plan.removedBlockIds],
      maxRows: 0,
    });
  }

  await insertContainerRevisionManifest(tx, {
    spaceId: input.spaceId, pageId: input.pageId, revision: input.revision, kind: input.kind,
    basedOnRevision: input.basedOnRevision, authors: input.authors,
    changedBlockIds: plan.changedBlockIds, orderedBlocks: plan.orderedBlocks, now: input.now,
  });

  const nextById = new Map<string, StoredPageBlock>(input.existingBlocks.map((b) => [b.blockId, b]));
  for (const [index, b] of plan.created.entries()) {
    nextById.set(b.blockId, { ...b, localSequence: nextLocalSeq + index, entityVersion: 1 });
  }
  for (const b of plan.edited) {
    const prev = nextById.get(b.blockId);
    if (prev) {
      nextById.set(b.blockId, {
        blockId: b.blockId, position: b.position, localSequence: prev.localSequence,
        headingSlug: b.headingSlug, entityVersion: b.nextVersion, blockKind: b.blockKind,
        contentHash: b.contentHash, body: b.body,
      });
    }
  }
  for (const u of plan.placementUpdates) {
    const prev = nextById.get(u.blockId);
    if (prev) nextById.set(u.blockId, { ...prev, position: u.position, headingSlug: u.headingSlug });
  }
  const activeBlocks = plan.orderedBlocks
    .map((entry) => nextById.get(entry.blockId))
    .filter((block): block is StoredPageBlock => block !== undefined);
  return { ...plan, activeBlocks };
}

/** Verifies blocks for a newly created page, falling back to legacy mode if verification fails. */
export async function prepareNewPageBlocks(input: {
  enabled: boolean; spaceId: string; pageId: string; body: string; warnOnFallback?: boolean;
  onFallback?: (event: { spaceId: string; pageId: string; headRevision: number; reason: string }) => void;
}): Promise<{ storageMode: "legacy" | "blocks"; blocks: IncomingPageBlock[] | null }> {
  if (!input.enabled) return { storageMode: "legacy", blocks: null };
  const verified = await splitAndVerifyPageBlocks(input.body);
  if (verified.ok) return { storageMode: "blocks", blocks: verified.blocks };
  if (input.warnOnFallback) {
    console.warn("page block creation verification failed; falling back to legacy", {
      spaceId: input.spaceId, pageId: input.pageId, reason: verified.reason,
    });
  }
  input.onFallback?.({ spaceId: input.spaceId, pageId: input.pageId, headRevision: 1, reason: verified.reason });
  return { storageMode: "legacy", blocks: null };
}

/** Applies a block-storage commit or legacy-to-blocks upgrade on page edit, with verified fallback. */
export async function commitBlocksOnPageEdit(
  tx: DatabaseTransaction,
  input: {
    enabled: boolean; fallbackToLegacyOnDisable: boolean;
    spaceId: string; pageId: string; headRevision: number; revision: number; basedOnRevision: number;
    kind: "edit" | "accepted" | "restore"; currentStorageMode: "legacy" | "blocks";
    headBody: string | null; nextBody: string; existingBlocks: readonly StoredPageBlock[] | null;
    headAuthors?: readonly PageAuthor[]; authors: readonly PageAuthor[]; now: string; warnOnFallback?: boolean;
    onFallback?: (event: { spaceId: string; pageId: string; headRevision: number; reason: string }) => void;
  },
): Promise<{
  storageMode: "legacy" | "blocks";
  editedBlocks: Array<{ blockId: string; entityVersion: number; contentHash: string; body: string }>;
  activeBlocks?: readonly StoredPageBlock[];
}> {
  if (!input.enabled) {
    return { storageMode: input.fallbackToLegacyOnDisable ? "legacy" : input.currentStorageMode, editedBlocks: [] };
  }
  const fallback = (message: string, reason: string) => {
    if (input.warnOnFallback) {
      console.warn(message, { spaceId: input.spaceId, pageId: input.pageId, headRevision: input.headRevision, reason });
    }
    input.onFallback?.({ spaceId: input.spaceId, pageId: input.pageId, headRevision: input.headRevision, reason });
    return { storageMode: "legacy" as const, editedBlocks: [] };
  };
  const nextCheck = await splitAndVerifyPageBlocks(input.nextBody);
  let baseBlocks: readonly StoredPageBlock[];
  if (input.currentStorageMode === "legacy") {
    const headCheck = await splitAndVerifyPageBlocks(input.headBody ?? "");
    if (!headCheck.ok || !nextCheck.ok) {
      return fallback("legacy page block upgrade verification failed; falling back to legacy",
        !headCheck.ok ? `head:${headCheck.reason}` : `next:${nextCheck.ok ? "" : nextCheck.reason}`);
    }
    baseBlocks = await seedPageBlocks(tx, {
      spaceId: input.spaceId, pageId: input.pageId, revision: input.headRevision, kind: "upgrade",
      basedOnRevision: input.headRevision > 1 ? input.headRevision - 1 : null,
      blocks: headCheck.blocks, authors: input.headAuthors?.length ? input.headAuthors : input.authors, now: input.now,
    });
  } else {
    if (!nextCheck.ok) return fallback("block page edit verification failed; falling back to legacy", nextCheck.reason);
    baseBlocks = input.existingBlocks ?? [];
  }
  const diffPlan = await commitPageBlockDiff(tx, {
    spaceId: input.spaceId, pageId: input.pageId, revision: input.revision, basedOnRevision: input.basedOnRevision,
    kind: input.kind, existingBlocks: baseBlocks, incomingBlocks: nextCheck.blocks, authors: input.authors, now: input.now,
  });
  return {
    storageMode: "blocks",
    editedBlocks: diffPlan.edited.map((b) => ({
      blockId: b.blockId, entityVersion: b.nextVersion, contentHash: b.contentHash, body: b.body,
    })),
    activeBlocks: diffPlan.activeBlocks,
  };
}

/** Assemble a `storage_mode = 'blocks'` page's current head body from active blocks. */
export async function assemblePageHeadBody(tx: DatabaseTransaction, spaceId: string, pageId: string): Promise<string> {
  return reassemblePageMarkdownFromBlocks(await readActivePageBlocks(tx, spaceId, pageId));
}

/** Resolves a page's head body, assembling from active blocks only when `storageMode === 'blocks'` and unmirrored. */
export async function resolvePageHeadBody(
  tx: DatabaseTransaction,
  spaceId: string,
  pageId: string,
  storageMode: string | null | undefined,
  mirroredBody: string | null | undefined,
): Promise<string> {
  return storageMode === "blocks" && !mirroredBody ? assemblePageHeadBody(tx, spaceId, pageId) : (mirroredBody ?? "");
}

/** Resolves a specific revision's body for legacy or block-backed pages, returning active blocks for head reads. */
export async function resolvePageRevisionBody(
  tx: DatabaseTransaction,
  input: {
    spaceId: string; pageId: string; storageMode: string | null | undefined;
    revision: number; headRevision: number; kind?: PageRevision["kind"]; mirroredBody: string | null | undefined;
  },
): Promise<{ body: string; blocks?: StoredPageBlock[] }> {
  if (input.storageMode === "blocks" && input.kind !== "suggestion") {
    if (input.revision === input.headRevision) {
      const blocks = await readActivePageBlocks(tx, input.spaceId, input.pageId);
      return { body: reassemblePageMarkdownFromBlocks(blocks), blocks };
    }
    const assembled = await assemblePageRevisionBody(tx, input.spaceId, input.pageId, input.revision);
    if (assembled !== null) return { body: assembled };
  }
  return { body: input.mirroredBody ?? "" };
}

/**
 * Batch-assemble head bodies for multiple `storage_mode = 'blocks'` pages.
 * Groups blocks in page order before applying the client row budget.
 */
export async function assemblePageHeadBodies(
  tx: DatabaseTransaction,
  spaceId: string,
  pageIds: readonly string[],
): Promise<Map<string, string>> {
  if (pageIds.length === 0) return new Map();
  const out = new Map<string, string>(pageIds.map((id) => [id, ""]));
  for (let start = 0; start < pageIds.length; start += PAGES_PER_ACTIVE_BLOCKS_BATCH) {
    const batch = pageIds.slice(start, start + PAGES_PER_ACTIVE_BLOCKS_BATCH);
    const rows = await tx.query<QueryResultRow & { container_id: string; bodies: string[] }>({
      name: "page_blocks_active_batch_read_v3",
      text: `SELECT cb.container_id,
          json_agg(COALESCE(br.body, '') ORDER BY cb.position COLLATE "C", cb.block_id COLLATE "C") AS bodies
        FROM data.container_blocks cb
        ${ACTIVE_PAGE_BLOCK_JOINS_SQL}
        WHERE cb.space_id = $1 AND cb.container_id = ANY($2::text[]) AND ${ACTIVE_PAGE_BLOCK_FILTER_SQL}
        GROUP BY cb.container_id`,
      values: [spaceId, [...batch]],
      maxRows: batch.length,
    });
    for (const row of rows) {
      out.set(row.container_id, reassemblePageMarkdownFromBlocks(row.bodies.map((body) => ({ body }))));
    }
  }
  return out;
}

/** Read only titles, using the same revision as the tree even if another writer has committed. */
export async function readBlockPageTitlesAtRevisions(
  tx: DatabaseTransaction,
  spaceId: string,
  targets: readonly { page_id: string; head_revision: string | number }[],
): Promise<Map<string, string | null>> {
  const titles = new Map<string, string | null>();
  for (let start = 0; start < targets.length; start += PAGES_PER_ACTIVE_BLOCKS_BATCH) {
    const batch = targets.slice(start, start + PAGES_PER_ACTIVE_BLOCKS_BATCH);
    const rows = await tx.query<QueryResultRow & { page_id: string; title: string | null }>({
      name: "page_block_titles_at_revision_v1",
      text: `SELECT w.page_id, (
          WITH layout AS MATERIALIZED (
            SELECT b.block_id, b.ord, v.value::bigint AS block_rev
            FROM jsonb_array_elements_text(cr.order_checkpoint_json) WITH ORDINALITY AS b(block_id, ord)
            JOIN jsonb_each_text(cr.block_revisions_json) v ON v.key = b.block_id
          )
          SELECT data.page_title(string_agg(br.body, E'\\n\\n' ORDER BY b.ord))
          FROM layout b
          JOIN LATERAL (
            SELECT r.body FROM data.block_revisions r
            WHERE r.space_id = cr.space_id AND r.block_id = b.block_id AND r.revision = b.block_rev
            LIMIT 1
          ) br ON TRUE
        ) AS title
        FROM unnest($2::text[], $3::bigint[]) AS w(page_id, revision)
        JOIN data.container_revisions cr
          ON cr.space_id = $1 AND cr.container_kind = 'page'
          AND cr.container_id = w.page_id AND cr.revision = w.revision`,
      values: [spaceId, batch.map((row) => row.page_id), batch.map((row) => row.head_revision)],
      maxRows: batch.length,
    });
    for (const row of rows) titles.set(row.page_id, row.title);
  }
  return titles;
}

interface ContainerRevisionManifestRow extends QueryResultRow {
  container_id: string; revision: string | number; order_checkpoint_json: unknown; block_revisions_json: unknown;
}

async function lookupBlockRevisionBodies(
  tx: DatabaseTransaction,
  spaceId: string,
  pairs: ReadonlyArray<readonly [blockId: string, revision: string]>,
): Promise<Map<string, string>> {
  if (pairs.length === 0) return new Map();
  const rows = await tx.query<QueryResultRow & { block_id: string; revision: string | number; body: string | null }>({
    name: "page_block_revisions_lookup_v1",
    text: `SELECT br.block_id, br.revision, br.body
      FROM unnest($2::text[], $3::bigint[]) AS want(block_id, revision)
      JOIN data.block_revisions br
        ON br.space_id = $1 AND br.block_id = want.block_id AND br.revision = want.revision`,
    values: [spaceId, pairs.map((p) => p[0]), pairs.map((p) => p[1])],
    maxRows: pairs.length,
  });
  return new Map(rows.map((row) => [`${row.block_id}:${Number(row.revision)}`, row.body ?? ""]));
}

function manifestPairs(manifest: ContainerRevisionManifestRow): Array<[string, string]> {
  if (!Array.isArray(manifest.order_checkpoint_json)) return [];
  const revMap = (manifest.block_revisions_json && typeof manifest.block_revisions_json === "object"
    ? manifest.block_revisions_json : {}) as Record<string, unknown>;
  const pairs: Array<[string, string]> = [];
  for (const id of manifest.order_checkpoint_json) {
    if (typeof id !== "string") continue;
    const rev = Number(revMap[id]);
    if (Number.isSafeInteger(rev) && rev >= 1) pairs.push([id, String(rev)]);
  }
  return pairs;
}

async function assembleBodiesFromManifests(
  tx: DatabaseTransaction,
  spaceId: string,
  manifests: readonly ContainerRevisionManifestRow[],
): Promise<Map<string, string>> {
  if (manifests.length === 0) return new Map();
  const needed = new Map<string, [string, string]>();
  const parsed = manifests.map((manifest) => {
    const pairs = manifestPairs(manifest);
    for (const pair of pairs) needed.set(`${pair[0]}:${pair[1]}`, pair);
    return { key: `${manifest.container_id}:${Number(manifest.revision)}`, pairs };
  });
  const byKey = await lookupBlockRevisionBodies(tx, spaceId, [...needed.values()]);
  const out = new Map<string, string>();
  for (const { key, pairs } of parsed) {
    const bodies: Array<{ body: string }> = [];
    for (const [blockId, blockRev] of pairs) {
      const body = byKey.get(`${blockId}:${blockRev}`);
      if (body !== undefined) bodies.push({ body });
    }
    out.set(key, reassemblePageMarkdownFromBlocks(bodies));
  }
  return out;
}

/**
 * Reconstruct a historical revision `rN` from `data.container_revisions` + `data.block_revisions`.
 * Returns `null` when no manifest exists at `revision` (e.g. a pre-upgrade legacy revision).
 */
export async function assemblePageRevisionBody(
  tx: DatabaseTransaction,
  spaceId: string,
  pageId: string,
  revision: number,
): Promise<string | null> {
  const manifest = (await tx.query<ContainerRevisionManifestRow>({
    name: "page_container_revision_read_v1",
    text: `SELECT container_id, revision, order_checkpoint_json, block_revisions_json
      FROM data.container_revisions
      WHERE space_id = $1 AND container_id = $2 AND revision = $3 AND container_kind = 'page'`,
    values: [spaceId, pageId, revision],
    maxRows: 1,
  }))[0];
  if (!manifest || !Array.isArray(manifest.order_checkpoint_json)) return null;
  return (await assembleBodiesFromManifests(tx, spaceId, [manifest])).get(`${pageId}:${revision}`) ?? "";
}

export interface BundlePagesBlockLayoutRow {
  readonly page_id: string;
  readonly revision: string | number;
  readonly indices: number[];
}

export interface BundlePagesEnvelopeRow extends QueryResultRow {
  readonly revisions_json: Array<Record<string, unknown>> | null;
  readonly blocks_json: Array<string | null> | null;
  readonly block_layouts_json: BundlePagesBlockLayoutRow[] | null;
}

/**
 * Single-round-trip batch read of `page_revisions`, active `container_blocks`
 * heads, historical `container_revisions` manifests, and one shared deduplicated
 * `blocks_json` body table referenced by per-`(page_id, revision)` ordered `indices`.
 */
export async function queryBundlePagesEnvelopeInTx(
  tx: DatabaseTransaction,
  input: {
    readonly spaceId: string;
    readonly pairs: ReadonlyArray<{
      readonly pageId: string; readonly revision: number; readonly isBlocks: boolean;
      readonly isHead: boolean; readonly isExplicit: boolean; readonly isAlwaysPrev: boolean;
    }>;
    readonly autoDiffConversationId?: string;
  },
): Promise<BundlePagesEnvelopeRow | undefined> {
  const { spaceId, pairs, autoDiffConversationId } = input;
  const [envelope] = await tx.query<BundlePagesEnvelopeRow>({
    name: "page_bundle_pages_batch_read_v1",
    text: `WITH want AS (
        SELECT w.page_id, w.revision, w.is_blocks, w.is_head, w.is_explicit, w.is_always_prev,
          p.page_id IS NOT NULL AS use_active_blocks
        FROM unnest($2::text[], $3::bigint[], $4::boolean[], $5::boolean[], $6::boolean[], $7::boolean[])
          AS w(page_id, revision, is_blocks, is_head, is_explicit, is_always_prev)
        LEFT JOIN data.pages p
          ON w.is_blocks AND w.is_head AND p.space_id = $1 AND p.page_id = w.page_id
          AND p.head_revision = w.revision AND p.storage_mode = 'blocks'
      ),
      head_flow AS (
        SELECT r.page_id, ($8::text IS NOT NULL AND r.conversation_ids @> ARRAY[$8::text]) AS in_flow
        FROM want w
        JOIN data.page_revisions r ON r.space_id = $1 AND r.page_id = w.page_id AND r.revision = w.revision
        WHERE w.is_head
      ),
      revs AS MATERIALIZED (
        SELECT r.page_id, r.revision, r.kind, r.authors_json, r.conversation_ids,
          r.based_on_revision, r.created_at, pr.kind AS result_kind, pr.text AS result_text,
          w.is_blocks, w.use_active_blocks, cr.order_checkpoint_json, cr.block_revisions_json,
          (w.is_head OR w.is_explicit OR w.is_always_prev OR COALESCE(hf.in_flow, false)) AS should_keep,
          CASE
            WHEN NOT (w.is_head OR w.is_explicit OR w.is_always_prev OR COALESCE(hf.in_flow, false)) THEN NULL
            WHEN NOT w.is_blocks OR r.kind = 'suggestion' THEN r.body
            WHEN NOT w.use_active_blocks AND cr.order_checkpoint_json IS NULL THEN r.body
            ELSE NULL
          END AS body
        FROM want w
        JOIN data.page_revisions r ON r.space_id = $1 AND r.page_id = w.page_id AND r.revision = w.revision
        LEFT JOIN head_flow hf ON hf.page_id = w.page_id
        LEFT JOIN data.page_results pr ON pr.space_id = r.space_id AND pr.page_id = r.page_id AND pr.revision = r.revision
        LEFT JOIN data.container_revisions cr
          ON w.is_blocks AND NOT w.use_active_blocks AND r.kind <> 'suggestion'
          AND cr.space_id = $1 AND cr.container_id = r.page_id AND cr.revision = r.revision AND cr.container_kind = 'page'
      ),
      block_head_pages AS (
        SELECT DISTINCT page_id, revision FROM revs WHERE should_keep AND use_active_blocks AND kind <> 'suggestion'
      ),
      active_blocks AS MATERIALIZED (
        SELECT bhp.page_id, bhp.revision, ab.ord, ab.block_id, ab.block_rev, ab.body
        FROM block_head_pages bhp
        CROSS JOIN LATERAL (
          SELECT row_number() OVER (ORDER BY cb.position COLLATE "C" ASC, cb.block_id COLLATE "C" ASC) AS ord,
            cb.block_id, m.entity_version AS block_rev, COALESCE(br.body, '') AS body
          FROM data.container_blocks cb
          ${ACTIVE_PAGE_BLOCK_JOINS_SQL}
          WHERE cb.space_id = $1 AND cb.container_id = bhp.page_id AND ${ACTIVE_PAGE_BLOCK_FILTER_SQL}
          ORDER BY cb.position COLLATE "C" ASC, cb.block_id COLLATE "C" ASC
          LIMIT ${MAX_PAGE_BLOCKS}
        ) ab
      ),
      hist_manifests AS MATERIALIZED (
        SELECT page_id, revision, order_checkpoint_json, block_revisions_json
        FROM revs
        WHERE should_keep AND is_blocks AND NOT use_active_blocks AND kind <> 'suggestion'
          AND order_checkpoint_json IS NOT NULL AND jsonb_typeof(order_checkpoint_json) = 'array'
          AND jsonb_typeof(block_revisions_json) = 'object'
      ),
      hist_refs AS MATERIALIZED (
        SELECT hm.page_id, hm.revision, ref.ord, ref.block_id, ref.block_rev
        FROM hist_manifests hm
        CROSS JOIN LATERAL (
          SELECT ord.ord, ord.block_id,
            (CASE WHEN kv.value ~ '^[1-9][0-9]*$' THEN kv.value END)::bigint AS block_rev
          FROM jsonb_array_elements_text(hm.order_checkpoint_json) WITH ORDINALITY AS ord(block_id, ord)
          JOIN jsonb_each_text(hm.block_revisions_json) AS kv(key, value) ON kv.key = ord.block_id
          WHERE kv.value ~ '^[1-9][0-9]*$'
        ) ref
      ),
      ranked_refs AS MATERIALIZED (
        SELECT r.page_id, r.revision, r.ord, r.block_id, r.block_rev, r.active_body,
          (dense_rank() OVER (ORDER BY r.block_id, r.block_rev) - 1)::integer AS idx,
          row_number() OVER (PARTITION BY r.block_id, r.block_rev ORDER BY (r.active_body IS NULL) ASC) AS rn
        FROM (
          SELECT ab.page_id, ab.revision, ab.ord, ab.block_id, ab.block_rev, ab.body AS active_body FROM active_blocks ab
          UNION ALL
          SELECT hr.page_id, hr.revision, hr.ord, hr.block_id, hr.block_rev, NULL::text AS active_body FROM hist_refs hr
        ) r
      ),
      unique_blocks AS MATERIALIZED (
        SELECT rr.idx,
          CASE WHEN rr.active_body IS NOT NULL THEN rr.active_body
            WHEN br.found THEN COALESCE(br.body, '') ELSE NULL END AS body
        FROM ranked_refs rr
        LEFT JOIN LATERAL (
          SELECT TRUE AS found, br.body FROM data.block_revisions br
          WHERE rr.active_body IS NULL AND br.space_id = $1 AND br.block_id = rr.block_id AND br.revision = rr.block_rev
          LIMIT 1
        ) br ON TRUE
        WHERE rr.rn = 1
      ),
      ref_layouts AS (
        SELECT rr.page_id, rr.revision, json_agg(rr.idx ORDER BY rr.ord) AS indices
        FROM ranked_refs rr GROUP BY rr.page_id, rr.revision
      ),
      target_block_revs AS (
        SELECT page_id, revision FROM block_head_pages UNION SELECT page_id, revision FROM hist_manifests
      ),
      block_layouts AS (
        SELECT t.page_id, t.revision, COALESCE(rl.indices, '[]'::json) AS indices
        FROM target_block_revs t LEFT JOIN ref_layouts rl ON rl.page_id = t.page_id AND rl.revision = t.revision
      )
      SELECT
        COALESCE((SELECT json_agg(json_build_object(
          'page_id', r.page_id, 'revision', r.revision::text, 'kind', r.kind, 'body', r.body,
          'authors_json', r.authors_json, 'conversation_ids', r.conversation_ids,
          'based_on_revision', r.based_on_revision::text, 'created_at', r.created_at,
          'result_kind', r.result_kind, 'result_text', r.result_text
        )) FROM revs r WHERE r.should_keep), '[]'::json) AS revisions_json,
        COALESCE((SELECT json_agg(ub.body ORDER BY ub.idx) FROM unique_blocks ub), '[]'::json) AS blocks_json,
        COALESCE((SELECT json_agg(json_build_object(
          'page_id', bl.page_id, 'revision', bl.revision::text, 'indices', bl.indices
        )) FROM block_layouts bl), '[]'::json) AS block_layouts_json`,
    values: [
      spaceId, pairs.map((p) => p.pageId), pairs.map((p) => String(p.revision)),
      pairs.map((p) => p.isBlocks), pairs.map((p) => p.isHead), pairs.map((p) => p.isExplicit),
      pairs.map((p) => p.isAlwaysPrev), autoDiffConversationId ?? null,
    ],
    maxRows: 1,
  });
  return envelope;
}

/** Batch-reconstruct multiple `(pageId, revision)` bodies from `container_revisions` (e.g. Git view). */
export async function assemblePageRevisionsBatch(
  tx: DatabaseTransaction,
  input: { spaceId: string; pageIds: readonly string[] },
): Promise<Map<string, string>> {
  if (input.pageIds.length === 0) return new Map();
  const manifests = await tx.query<ContainerRevisionManifestRow>({
    name: "page_container_revisions_batch_read_v1",
    text: `SELECT container_id, revision, order_checkpoint_json, block_revisions_json
      FROM data.container_revisions
      WHERE space_id = $1 AND container_id = ANY($2::text[]) AND container_kind = 'page'
        AND order_checkpoint_json IS NOT NULL
      ORDER BY container_id, revision`,
    values: [input.spaceId, [...input.pageIds]],
    maxRows: 5_001,
  });
  return assembleBodiesFromManifests(tx, input.spaceId, manifests);
}

/** Redact `needle` across every `block_revisions` row belonging to `pageId` and refresh head hashes. */
export async function purgePageBlocks(
  tx: DatabaseTransaction,
  spaceId: string,
  pageId: string,
  needle: string,
  replacement: string,
): Promise<number> {
  const redacted = await tx.query<QueryResultRow & { n: number }>({
    name: "page_blocks_purge_v1",
    text: `WITH updated AS (
        UPDATE data.block_revisions br
        SET body = replace(br.body, $3, $4),
            content_hash = encode(sha256(convert_to(replace(br.body, $3, $4), 'UTF8')), 'hex')
        FROM data.messages m
        WHERE br.space_id = $1 AND m.space_id = br.space_id AND m.message_id = br.block_id
          AND m.channel_id = $2 AND m.container_kind = 'page'
          AND br.body IS NOT NULL AND strpos(br.body, $3) > 0
        RETURNING br.block_id
      )
      SELECT count(*)::int AS n FROM updated`,
    values: [spaceId, pageId, needle, replacement],
    maxRows: 1,
  });
  const count = Number(redacted[0]?.n ?? 0);
  if (count > 0) {
    await tx.query({
      name: "page_blocks_purge_sync_hashes_v1",
      text: `UPDATE data.messages m
        SET content_hash = br.content_hash, body_hash = br.content_hash,
            payload_ref = 'inline:' || br.content_hash,
            preview_json = jsonb_build_object('bodyPreview', left(COALESCE(br.body, ''), 500))
        FROM data.block_revisions br
        WHERE m.space_id = $1 AND m.channel_id = $2 AND m.container_kind = 'page'
          AND br.space_id = m.space_id AND br.block_id = m.message_id AND br.revision = m.entity_version
          AND m.content_hash IS DISTINCT FROM br.content_hash`,
      values: [spaceId, pageId],
      maxRows: 0,
    });
  }
  return count;
}

const REMOVE_PAGE_BLOCK_STATEMENTS: ReadonlyArray<readonly [name: string, text: string]> = [
  ["page_remove_container_revisions_v1", "DELETE FROM data.container_revisions WHERE space_id = $1 AND container_id = $2 AND container_kind = 'page'"],
  ["page_remove_container_block_events_v1", "DELETE FROM data.container_block_events WHERE space_id = $1 AND container_id = $2"],
  ["page_remove_container_blocks_v2", "DELETE FROM data.container_blocks WHERE space_id = $1 AND (container_id = $2 OR home_container_id = $2)"],
  ["page_remove_block_revisions_v1", `DELETE FROM data.block_revisions br USING data.messages m
    WHERE br.space_id = $1 AND m.space_id = br.space_id AND m.message_id = br.block_id
      AND m.channel_id = $2 AND m.container_kind = 'page' AND (m.home_container_id IS NULL OR m.home_container_id = $2)`],
  ["page_remove_page_messages_v1", `DELETE FROM data.messages
    WHERE space_id = $1 AND channel_id = $2 AND container_kind = 'page'
      AND (home_container_id IS NULL OR home_container_id = $2)`],
];

/** Remove all block storage rows owned by a deleted page. */
export async function removePageBlocks(tx: DatabaseTransaction, spaceId: string, pageId: string): Promise<void> {
  for (const [name, text] of REMOVE_PAGE_BLOCK_STATEMENTS) {
    await tx.query({ name, text, values: [spaceId, pageId], maxRows: 0 });
  }
}
