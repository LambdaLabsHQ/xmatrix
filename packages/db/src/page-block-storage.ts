import type { QueryResultRow } from "pg";
import {
  PAGE_BODY_SAFETY_MAX_BYTES,
  allocateBalancedPagePositions,
  PagePositionError,
  reassemblePageMarkdownFromBlocks,
  sha256Hex,
  splitPageMarkdownToBlocks,
  utf8ByteLength,
  type PageAuthor,
  type PageMarkdownBlock,
  type PageRevision,
} from "@xmatrix/protocol";
import { canonicalPageMarkdown } from "@xmatrix/protocol/page-document";
import type { DatabaseTransaction } from "./contracts.js";

/**
 * Phase 3b Unified Block Storage engine for Pages (design page `bdc4bf6c` §3).
 *
 * Pages with `storage_mode = 'blocks'` store their content as top-level blocks in:
 *   - `data.messages` (`channel_id = page_id`, `container_kind = 'page'`, `home_container_id = page_id`)
 *   - `data.block_revisions` (per-block content history; untouched blocks write 0 new rows)
 *   - `data.container_blocks` (ordered active layout with fractional `position` + `heading_slug`)
 *   - `data.container_revisions` (lightweight per-revision manifest for integer `rN`, restore & Git)
 *
 * Legacy pages (`storage_mode = 'legacy'`) remain untouched until their first edit
 * under an enabled Space, when they upgrade atomically inside the page head lock
 * after verifying `canonicalPageMarkdown(reassembled) === canonicalPageMarkdown(original)`.
 */

const MAX_BLOCK_BYTES = PAGE_BODY_SAFETY_MAX_BYTES;
const MAX_PAGE_BLOCKS = 2_000;
/** Both body and title reads return at most one row per requested page. */
const PAGES_PER_ACTIVE_BLOCKS_BATCH = 20;

export type PageBlockKind = "heading" | "program" | "prose";

export interface StoredPageBlock {
  blockId: string;
  position: string;
  localSequence: number;
  headingSlug: string | null;
  entityVersion: number;
  blockKind: PageBlockKind;
  contentHash: string;
  body: string;
}

export interface IncomingPageBlock {
  body: string;
  contentHash: string;
  blockKind: PageBlockKind;
  headingSlug: string | null;
  nornName: string | null;
}

export interface PlannedBlockEdit {
  blockId: string;
  nextVersion: number;
  body: string;
  contentHash: string;
  blockKind: PageBlockKind;
  position: string;
  headingSlug: string | null;
  placementChanged: boolean;
}

export interface PlannedBlockCreate {
  blockId: string;
  body: string;
  contentHash: string;
  blockKind: PageBlockKind;
  position: string;
  headingSlug: string | null;
}

export interface PlannedBlockPlacementUpdate {
  blockId: string;
  position: string;
  headingSlug: string | null;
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

function mapBlockKind(block: PageMarkdownBlock): PageBlockKind {
  if (block.nodeType === "heading") return "heading";
  if (block.nornKind !== null) return "program";
  return "prose";
}

function boundedSlug(slug: string | null): string | null {
  if (!slug) return null;
  return slug.length <= 200 ? slug : slug.slice(0, 200);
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
    for (const block of split) {
      if (utf8ByteLength(block.body) > MAX_BLOCK_BYTES) {
        return { ok: false, reason: "block_body_exceeds_safety_limit" };
      }
    }
    const reassembled = reassemblePageMarkdownFromBlocks(split);
    if (canonicalPageMarkdown(reassembled) !== canonicalPageMarkdown(markdown)) {
      return { ok: false, reason: "canonical_roundtrip_mismatch" };
    }
    const blocks: IncomingPageBlock[] = await Promise.all(
      split.map(async (block) => ({
        body: block.body,
        contentHash: await sha256Hex(block.body),
        blockKind: mapBlockKind(block),
        headingSlug: boundedSlug(block.headingSlug),
        nornName: block.nornName,
      })),
    );
    return { ok: true, blocks };
  } catch (error) {
    return {
      ok: false,
      reason: error instanceof Error ? `split_error:${error.message}` : "split_error:unknown",
    };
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
  // Trim identical prefix and suffix first so single-block edits on large pages stay O(1) DP.
  let prefix = 0;
  while (prefix < n && prefix < m && existing[prefix]!.contentHash === incoming[prefix]!.contentHash) {
    prefix++;
  }
  let suffix = 0;
  while (
    suffix < n - prefix &&
    suffix < m - prefix &&
    existing[n - 1 - suffix]!.contentHash === incoming[m - 1 - suffix]!.contentHash
  ) {
    suffix++;
  }
  const pairs: Array<[number, number]> = [];
  for (let i = 0; i < prefix; i++) pairs.push([i, i]);

  const midN = n - prefix - suffix;
  const midM = m - prefix - suffix;
  if (midN > 0 && midM > 0) {
    // Guard quadratic DP memory for very large diffs; fall back to greedy order-preserving map.
    if (midN * midM <= 250_000) {
      const dp = new Int32Array((midN + 1) * (midM + 1));
      const stride = midM + 1;
      for (let i = midN - 1; i >= 0; i--) {
        const oldHash = existing[prefix + i]!.contentHash;
        for (let j = midM - 1; j >= 0; j--) {
          if (oldHash === incoming[prefix + j]!.contentHash) {
            dp[i * stride + j] = dp[(i + 1) * stride + (j + 1)]! + 1;
          } else {
            const down = dp[(i + 1) * stride + j]!;
            const right = dp[i * stride + (j + 1)]!;
            dp[i * stride + j] = down >= right ? down : right;
          }
        }
      }
      let i = 0;
      let j = 0;
      while (i < midN && j < midM) {
        if (existing[prefix + i]!.contentHash === incoming[prefix + j]!.contentHash) {
          pairs.push([prefix + i, prefix + j]);
          i++;
          j++;
        } else if (dp[(i + 1) * stride + j]! >= dp[i * stride + (j + 1)]!) {
          i++;
        } else {
          j++;
        }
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
        if (!q) continue;
        while (q.length > 0 && q[0]! <= lastOld) q.shift();
        if (q.length > 0) {
          const matchedOld = q.shift()!;
          pairs.push([matchedOld, prefix + j]);
          lastOld = matchedOld;
        }
      }
    }
  }

  for (let k = 0; k < suffix; k++) {
    pairs.push([n - suffix + k, m - suffix + k]);
  }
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
  const oldIndices: number[] = [];
  for (let i = oldStart; i < oldEnd; i++) oldIndices.push(i);
  const newIndices: number[] = [];
  for (let j = newStart; j < newEnd; j++) newIndices.push(j);
  if (oldIndices.length === 0 || newIndices.length === 0) return [];

  const pairedOld = new Set<number>();
  const pairedNew = new Set<number>();
  const pairs: Array<[number, number]> = [];

  // Pass 1: exact heading slug match.
  for (const j of newIndices) {
    const slug = incoming[j]!.headingSlug;
    if (!slug) continue;
    const found = oldIndices.find((i) => !pairedOld.has(i) && existing[i]!.headingSlug === slug);
    if (found !== undefined) {
      pairedOld.add(found);
      pairedNew.add(j);
      pairs.push([found, j]);
    }
  }

  // Pass 2: same blockKind in order.
  for (const j of newIndices) {
    if (pairedNew.has(j)) continue;
    const kind = incoming[j]!.blockKind;
    const found = oldIndices.find((i) => !pairedOld.has(i) && existing[i]!.blockKind === kind);
    if (found !== undefined) {
      pairedOld.add(found);
      pairedNew.add(j);
      pairs.push([found, j]);
    }
  }

  // Pass 3: remaining unmatched blocks 1-to-1 in positional order.
  const remOld = oldIndices.filter((i) => !pairedOld.has(i));
  const remNew = newIndices.filter((j) => !pairedNew.has(j));
  const count = Math.min(remOld.length, remNew.length);
  for (let k = 0; k < count; k++) {
    pairs.push([remOld[k]!, remNew[k]!]);
  }
  return pairs;
}

/**
 * Compute fractional positions for `desired` slots, reusing existing positions
 * when strictly increasing and allocating between neighbors for inserts/moves.
 */
function assignPositions(existingPositions: ReadonlyArray<string | null>): string[] {
  const n = existingPositions.length;
  if (n === 0) return [];

  // Keep the longest strictly increasing chain of existing positions as anchors.
  const anchors: Array<string | null> = Array.from({ length: n }, () => null);
  let lastKept = "";
  for (let i = 0; i < n; i++) {
    const pos = existingPositions[i];
    if (pos && (!lastKept || pos > lastKept)) {
      anchors[i] = pos;
      lastKept = pos;
    }
  }

  try {
    const result = [...anchors];
    let i = 0;
    while (i < n) {
      if (result[i] !== null) {
        i++;
        continue;
      }
      const start = i;
      while (i < n && result[i] === null) i++;
      const prev = start > 0 ? result[start - 1]! : null;
      const next = i < n ? result[i]! : null;
      const gap = allocateBalancedPagePositions(i - start, prev, next);
      for (let k = start; k < i; k++) result[k] = gap[k - start]!;
    }
    return result as string[];
  } catch (error) {
    if (error instanceof PagePositionError) {
      return allocateBalancedPagePositions(n, null);
    }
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

  let prevOld = 0;
  let prevNew = 0;
  for (const [oldIdx, newIdx] of lcsPairs) {
    for (const [gapOld, gapNew] of pairGapBlocks(existing, incoming, prevOld, oldIdx, prevNew, newIdx)) {
      matchedOldByNew.set(gapNew, { oldIndex: gapOld, unchanged: false });
      usedOld.add(gapOld);
    }
    matchedOldByNew.set(newIdx, { oldIndex: oldIdx, unchanged: true });
    usedOld.add(oldIdx);
    prevOld = oldIdx + 1;
    prevNew = newIdx + 1;
  }
  for (const [gapOld, gapNew] of pairGapBlocks(existing, incoming, prevOld, existing.length, prevNew, incoming.length)) {
    matchedOldByNew.set(gapNew, { oldIndex: gapOld, unchanged: false });
    usedOld.add(gapOld);
  }

  const desiredPositions = incoming.map((_, newIdx) => {
    const match = matchedOldByNew.get(newIdx);
    return match ? existing[match.oldIndex]!.position : null;
  });
  const positions = assignPositions(desiredPositions);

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
      created.push({
        blockId,
        body: nextBlock.body,
        contentHash: nextBlock.contentHash,
        blockKind: nextBlock.blockKind,
        position,
        headingSlug: nextBlock.headingSlug,
      });
      orderedBlocks.push({ blockId, revision: 1 });
      changedBlockIds.push(blockId);
      continue;
    }

    const oldBlock = existing[match.oldIndex]!;
    const placementChanged =
      oldBlock.position !== position || oldBlock.headingSlug !== nextBlock.headingSlug;

    if (match.unchanged) {
      if (placementChanged) {
        placementUpdates.push({
          blockId: oldBlock.blockId,
          position,
          headingSlug: nextBlock.headingSlug,
        });
        changedBlockIds.push(oldBlock.blockId);
      }
      orderedBlocks.push({ blockId: oldBlock.blockId, revision: oldBlock.entityVersion });
    } else {
      const nextVersion = oldBlock.entityVersion + 1;
      edited.push({
        blockId: oldBlock.blockId,
        nextVersion,
        body: nextBlock.body,
        contentHash: nextBlock.contentHash,
        blockKind: nextBlock.blockKind,
        position,
        headingSlug: nextBlock.headingSlug,
        placementChanged,
      });
      orderedBlocks.push({ blockId: oldBlock.blockId, revision: nextVersion });
      changedBlockIds.push(oldBlock.blockId);
    }
  }

  const removedBlockIds: string[] = [];
  for (let oldIdx = 0; oldIdx < existing.length; oldIdx++) {
    if (!usedOld.has(oldIdx)) {
      const id = existing[oldIdx]!.blockId;
      removedBlockIds.push(id);
      changedBlockIds.push(id);
    }
  }

  return {
    created,
    edited,
    placementUpdates,
    removedBlockIds,
    orderedBlocks,
    changedBlockIds,
  };
}

function primaryAuthor(authors: readonly PageAuthor[]): { kind: "user" | "agent"; id: string } {
  const first = authors[0];
  if (first && (first.kind === "user" || first.kind === "agent") && first.id) {
    return { kind: first.kind, id: first.id };
  }
  return { kind: "user", id: "system" };
}

function bodyPreviewJson(body: string): string {
  return JSON.stringify({ bodyPreview: body.slice(0, 500) });
}

async function insertCreatedBlocks(
  tx: DatabaseTransaction,
  input: {
    spaceId: string;
    pageId: string;
    created: readonly PlannedBlockCreate[];
    authors: readonly PageAuthor[];
    nextTimelineSeq: number;
    nextLocalSeq: number;
    now: string;
  },
): Promise<void> {
  if (input.created.length === 0) return;
  const author = primaryAuthor(input.authors);
  const authorsJson = JSON.stringify(input.authors);
  const blockIds = input.created.map((b) => b.blockId);
  const timelineSeqs = input.created.map((_, i) => String(input.nextTimelineSeq + i));
  const localSeqs = input.created.map((_, i) => String(input.nextLocalSeq + i));
  const contentHashes = input.created.map((b) => b.contentHash);
  const payloadRefs = input.created.map((b) => `inline:${b.contentHash}`);
  const rankSeqs = input.created.map((b) => `pblk:${b.blockId}`);
  const blockKinds = input.created.map((b) => b.blockKind);
  const previews = input.created.map((b) => bodyPreviewJson(b.body));
  const bodies = input.created.map((b) => b.body);
  const positions = input.created.map((b) => b.position);
  const slugs = input.created.map((b) => b.headingSlug);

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
      FROM unnest(
        $6::text[], $7::bigint[], $8::text[], $9::text[], $10::text[], $11::text[], $12::text[]
      ) AS u(block_id, timeline_seq, content_hash, payload_ref, rank_seq, block_kind, preview)`,
    values: [
      input.spaceId, input.pageId, author.kind, author.id, input.now,
      blockIds, timelineSeqs, contentHashes, payloadRefs, rankSeqs, blockKinds, previews,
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
    values: [
      input.spaceId, input.pageId, authorsJson, input.now,
      blockIds, bodies, contentHashes,
    ],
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
    values: [
      input.spaceId, input.pageId, input.now,
      blockIds, positions, localSeqs, slugs,
    ],
    maxRows: 0,
  });
}

async function insertContainerRevisionManifest(
  tx: DatabaseTransaction,
  input: {
    spaceId: string;
    pageId: string;
    revision: number;
    kind: PageRevision["kind"] | "upgrade";
    basedOnRevision: number | null;
    authors: readonly PageAuthor[];
    changedBlockIds: readonly string[];
    orderedBlocks: ReadonlyArray<{ blockId: string; revision: number }>;
    now: string;
  },
): Promise<void> {
  const blockRevisions: Record<string, number> = {};
  const order: string[] = [];
  for (const item of input.orderedBlocks) {
    order.push(item.blockId);
    blockRevisions[item.blockId] = item.revision;
  }
  await tx.query({
    name: "page_container_revision_insert_v1",
    text: `INSERT INTO data.container_revisions (
        space_id, container_id, revision, container_kind, kind, based_on_revision,
        authors_json, changed_block_ids, block_revisions_json, order_checkpoint_json, created_at
      )
      VALUES ($1, $2, $3, 'page', $4, $5, $6::jsonb, $7::text[], $8::jsonb, $9::jsonb, $10::timestamptz)`,
    values: [
      input.spaceId,
      input.pageId,
      input.revision,
      input.kind,
      input.basedOnRevision,
      JSON.stringify(input.authors),
      input.changedBlockIds.slice(0, MAX_PAGE_BLOCKS),
      JSON.stringify(blockRevisions),
      JSON.stringify(order),
      input.now,
    ],
    maxRows: 0,
  });
}

/** Seed a brand-new or freshly upgraded page's blocks and manifest at `revision`. */
export async function seedPageBlocks(
  tx: DatabaseTransaction,
  input: {
    spaceId: string;
    pageId: string;
    revision: number;
    kind: "edit" | "upgrade";
    basedOnRevision: number | null;
    blocks: readonly IncomingPageBlock[];
    authors: readonly PageAuthor[];
    now: string;
  },
): Promise<StoredPageBlock[]> {
  const positions = allocateBalancedPagePositions(input.blocks.length, null);
  const created: PlannedBlockCreate[] = input.blocks.map((block, index) => ({
    blockId: crypto.randomUUID(),
    body: block.body,
    contentHash: block.contentHash,
    blockKind: block.blockKind,
    position: positions[index]!,
    headingSlug: block.headingSlug,
  }));

  await insertCreatedBlocks(tx, {
    spaceId: input.spaceId,
    pageId: input.pageId,
    created,
    authors: input.authors,
    nextTimelineSeq: 1,
    nextLocalSeq: 1,
    now: input.now,
  });

  const orderedBlocks = created.map((block) => ({ blockId: block.blockId, revision: 1 }));
  await insertContainerRevisionManifest(tx, {
    spaceId: input.spaceId,
    pageId: input.pageId,
    revision: input.revision,
    kind: input.kind,
    basedOnRevision: input.basedOnRevision,
    authors: input.authors,
    changedBlockIds: created.map((block) => block.blockId),
    orderedBlocks,
    now: input.now,
  });

  return created.map((block, index) => ({
    blockId: block.blockId,
    position: block.position,
    localSequence: index + 1,
    headingSlug: block.headingSlug,
    entityVersion: 1,
    blockKind: block.blockKind,
    contentHash: block.contentHash,
    body: block.body,
  }));
}

interface StoredPageBlockRow extends QueryResultRow {
  block_id: string;
  position: string;
  local_sequence: string | number;
  heading_slug: string | null;
  entity_version: string | number;
  block_kind: string | null;
  content_hash: string;
  body: string | null;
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
      JOIN LATERAL (
        SELECT m.entity_version, m.block_kind, m.content_hash FROM data.messages m
        WHERE m.space_id = cb.space_id AND m.message_id = cb.block_id
          AND m.container_kind = 'page' AND m.deleted_at IS NULL
        LIMIT 1
      ) m ON TRUE
      JOIN LATERAL (
        SELECT br.body FROM data.block_revisions br
        WHERE br.space_id = cb.space_id AND br.block_id = cb.block_id AND br.revision = m.entity_version
        LIMIT 1
      ) br ON TRUE
      WHERE cb.space_id = $1 AND cb.container_id = $2
        AND cb.container_kind = 'page' AND cb.home_container_id = cb.container_id
        AND cb.removed_at IS NULL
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
    spaceId: string;
    pageId: string;
    revision: number;
    basedOnRevision: number;
    kind: "edit" | "accepted" | "restore";
    existingBlocks: readonly StoredPageBlock[];
    incomingBlocks: readonly IncomingPageBlock[];
    authors: readonly PageAuthor[];
    now: string;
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
      spaceId: input.spaceId,
      pageId: input.pageId,
      created: plan.created,
      authors: input.authors,
      nextTimelineSeq: Number(seqs.max_timeline) + 1,
      nextLocalSeq,
      now: input.now,
    });
  }

  if (plan.edited.length > 0) {
    const authorsJson = JSON.stringify(input.authors);
    const blockIds = plan.edited.map((b) => b.blockId);
    const nextVersions = plan.edited.map((b) => String(b.nextVersion));
    const contentHashes = plan.edited.map((b) => b.contentHash);
    const payloadRefs = plan.edited.map((b) => `inline:${b.contentHash}`);
    const blockKinds = plan.edited.map((b) => b.blockKind);
    const previews = plan.edited.map((b) => bodyPreviewJson(b.body));
    const bodies = plan.edited.map((b) => b.body);

    await tx.query({
      name: "page_blocks_update_messages_v1",
      text: `UPDATE data.messages m
        SET entity_version = u.next_version,
            content_hash = u.content_hash,
            payload_ref = u.payload_ref,
            body_hash = u.content_hash,
            block_kind = u.block_kind,
            preview_json = u.preview::jsonb,
            edited_at = $3::timestamptz,
            updated_at = $3::timestamptz
        FROM unnest(
          $4::text[], $5::bigint[], $6::text[], $7::text[], $8::text[], $9::text[]
        ) AS u(block_id, next_version, content_hash, payload_ref, block_kind, preview)
        WHERE m.space_id = $1 AND m.channel_id = $2 AND m.message_id = u.block_id
          AND m.container_kind = 'page'`,
      values: [
        input.spaceId, input.pageId, input.now,
        blockIds, nextVersions, contentHashes, payloadRefs, blockKinds, previews,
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
      values: [
        input.spaceId, input.pageId, input.kind, authorsJson, input.now,
        blockIds, nextVersions, bodies, contentHashes,
      ],
      maxRows: 0,
    });
  }

  const allPlacementUpdates: PlannedBlockPlacementUpdate[] = [
    ...plan.placementUpdates,
    ...plan.edited
      .filter((b) => b.placementChanged)
      .map((b) => ({ blockId: b.blockId, position: b.position, headingSlug: b.headingSlug })),
  ];
  if (allPlacementUpdates.length > 0) {
    await tx.query({
      name: "page_blocks_update_placements_v2",
      text: `UPDATE data.container_blocks cb
        SET position = u.position,
            heading_slug = u.heading_slug,
            updated_at = $3::timestamptz
        FROM unnest($4::text[], $5::text[], $6::text[]) AS u(block_id, position, heading_slug)
        WHERE cb.space_id = $1 AND cb.container_id = $2 AND cb.block_id = u.block_id
          AND cb.container_kind = 'page' AND cb.home_container_id = cb.container_id`,
      values: [
        input.spaceId,
        input.pageId,
        input.now,
        allPlacementUpdates.map((u) => u.blockId),
        allPlacementUpdates.map((u) => u.position),
        allPlacementUpdates.map((u) => u.headingSlug),
      ],
      maxRows: 0,
    });
  }

  if (plan.removedBlockIds.length > 0) {
    await tx.query({
      name: "page_blocks_remove_placements_v2",
      text: `UPDATE data.container_blocks
        SET removed_at = $3::timestamptz, updated_at = $3::timestamptz
        WHERE space_id = $1 AND container_id = $2 AND container_kind = 'page'
          AND home_container_id = container_id
          AND block_id = ANY($4::text[]) AND removed_at IS NULL`,
      values: [input.spaceId, input.pageId, input.now, plan.removedBlockIds],
      maxRows: 0,
    });
  }

  await insertContainerRevisionManifest(tx, {
    spaceId: input.spaceId,
    pageId: input.pageId,
    revision: input.revision,
    kind: input.kind,
    basedOnRevision: input.basedOnRevision,
    authors: input.authors,
    changedBlockIds: plan.changedBlockIds,
    orderedBlocks: plan.orderedBlocks,
    now: input.now,
  });

  const existingById = new Map(input.existingBlocks.map((b) => [b.blockId, b]));
  const editedById = new Map(plan.edited.map((b) => [b.blockId, b]));
  const placementById = new Map(allPlacementUpdates.map((u) => [u.blockId, u]));
  const createdById = new Map(
    plan.created.map((b, index) => [
      b.blockId,
      {
        blockId: b.blockId,
        position: b.position,
        localSequence: nextLocalSeq + index,
        headingSlug: b.headingSlug,
        entityVersion: 1,
        blockKind: b.blockKind,
        contentHash: b.contentHash,
        body: b.body,
      } satisfies StoredPageBlock,
    ]),
  );
  const activeBlocks: StoredPageBlock[] = [];
  for (const entry of plan.orderedBlocks) {
    const created = createdById.get(entry.blockId);
    if (created) {
      activeBlocks.push(created);
      continue;
    }
    const existing = existingById.get(entry.blockId);
    if (!existing) continue;
    const edited = editedById.get(entry.blockId);
    if (edited) {
      activeBlocks.push({
        blockId: edited.blockId,
        position: edited.position,
        localSequence: existing.localSequence,
        headingSlug: edited.headingSlug,
        entityVersion: edited.nextVersion,
        blockKind: edited.blockKind,
        contentHash: edited.contentHash,
        body: edited.body,
      });
      continue;
    }
    const placement = placementById.get(entry.blockId);
    activeBlocks.push(
      placement
        ? { ...existing, position: placement.position, headingSlug: placement.headingSlug }
        : existing,
    );
  }

  return { ...plan, activeBlocks };
}

/** Assemble a `storage_mode = 'blocks'` page's current head body from active blocks. */
export async function assemblePageHeadBody(
  tx: DatabaseTransaction,
  spaceId: string,
  pageId: string,
): Promise<string> {
  const blocks = await readActivePageBlocks(tx, spaceId, pageId);
  return reassemblePageMarkdownFromBlocks(blocks);
}

/**
 * Batch-assemble head bodies for multiple `storage_mode = 'blocks'` pages.
 * Group blocks in page order before applying the client row budget. A page
 * can have up to 2,000 blocks even in a batch of mostly short pages.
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
    // Both lookups are unique by primary key. Keep them parameterized by block
    // even before ANALYZE sees a new space, when it may estimate one row in it.
    const rows = await tx.query<QueryResultRow & { container_id: string; bodies: string[] }>({
      name: "page_blocks_active_batch_read_v3",
      text: `SELECT cb.container_id,
          json_agg(COALESCE(br.body, '') ORDER BY cb.position COLLATE "C", cb.block_id COLLATE "C") AS bodies
        FROM data.container_blocks cb
        JOIN LATERAL (
          SELECT m.entity_version FROM data.messages m
          WHERE m.space_id = cb.space_id AND m.message_id = cb.block_id
            AND m.container_kind = 'page' AND m.deleted_at IS NULL
          LIMIT 1
        ) m ON TRUE
        JOIN LATERAL (
          SELECT br.body FROM data.block_revisions br
          WHERE br.space_id = cb.space_id AND br.block_id = cb.block_id AND br.revision = m.entity_version
          LIMIT 1
        ) br ON TRUE
        WHERE cb.space_id = $1 AND cb.container_id = ANY($2::text[])
          AND cb.container_kind = 'page' AND cb.home_container_id = cb.container_id
          AND cb.removed_at IS NULL
        GROUP BY cb.container_id`,
      values: [spaceId, [...batch]],
      maxRows: batch.length,
    });
    for (const row of rows) {
      out.set(row.container_id, reassemblePageMarkdownFromBlocks(row.bodies.map(body => ({ body }))));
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
    // Expand the revision map once per page. Pair its keys with their order
    // before the block lookup to avoid a nested scan of the layout for each body.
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
      values: [spaceId, batch.map(row => row.page_id), batch.map(row => row.head_revision)],
      maxRows: batch.length,
    });
    for (const row of rows) titles.set(row.page_id, row.title);
  }
  return titles;
}

interface ContainerRevisionManifestRow extends QueryResultRow {
  container_id: string;
  revision: string | number;
  order_checkpoint_json: unknown;
  block_revisions_json: unknown;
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
    if (!Number.isSafeInteger(rev) || rev < 1) continue;
    pairs.push([id, String(rev)]);
  }
  return pairs;
}

/**
 * Reconstruct a historical revision `rN` from `data.container_revisions` +
 * `data.block_revisions`. Returns `null` when no manifest exists at `revision`
 * (e.g. a pre-upgrade legacy revision `r1..rK` stored only in `page_revisions`).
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
  const pairs = manifestPairs(manifest);
  if (pairs.length === 0) return "";
  const byKey = await lookupBlockRevisionBodies(tx, spaceId, pairs);
  const bodies: Array<{ body: string }> = [];
  for (const [blockId, blockRev] of pairs) {
    const body = byKey.get(`${blockId}:${blockRev}`);
    if (body !== undefined) bodies.push({ body });
  }
  return reassemblePageMarkdownFromBlocks(bodies);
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

export interface BundlePagesEnvelopeRow extends QueryResultRow {
  readonly revisions_json: Array<Record<string, unknown>> | null;
  readonly active_blocks_json: Array<{ page_id: string; bodies: string[] }> | null;
  readonly manifests_json: ContainerRevisionManifestRow[] | null;
  readonly historical_blocks_json: Array<{ block_id: string; revision: string | number; body: string }> | null;
}

/**
 * Single-round-trip batch read of `page_revisions`, active `container_blocks`
 * heads (home-scoped), historical `container_revisions` manifests, and
 * deduplicated `block_revisions` for a caller-authorized `treeById` set.
 * Omits discarded mirrored `page_revisions.body` on block-backed pages and
 * `head - 1` baselines for pages not edited in `autoDiffConversationId`.
 */
export async function queryBundlePagesEnvelopeInTx(
  tx: DatabaseTransaction,
  input: {
    readonly spaceId: string;
    readonly pairs: ReadonlyArray<{
      readonly pageId: string;
      readonly revision: number;
      readonly isBlocks: boolean;
      readonly isHead: boolean;
      readonly isExplicit: boolean;
      readonly isAlwaysPrev: boolean;
    }>;
    readonly autoDiffConversationId?: string;
  },
): Promise<BundlePagesEnvelopeRow | undefined> {
  const { spaceId, pairs, autoDiffConversationId } = input;
  // A tree-selected head may have advanced since the previous statement.
  // Only use active blocks when this snapshot still has that exact head.
  const [envelope] = await tx.query<BundlePagesEnvelopeRow>({
    name: "page_bundle_pages_batch_read_v1",
    text: `WITH want AS (
        SELECT w.page_id, w.revision, w.is_blocks, w.is_head, w.is_explicit, w.is_always_prev,
          p.page_id IS NOT NULL AS use_active_blocks
        FROM unnest(
          $2::text[], $3::bigint[], $4::boolean[], $5::boolean[], $6::boolean[], $7::boolean[]
        ) AS w(page_id, revision, is_blocks, is_head, is_explicit, is_always_prev)
        LEFT JOIN data.pages p
          ON w.is_blocks AND w.is_head AND p.space_id = $1 AND p.page_id = w.page_id
          AND p.head_revision = w.revision AND p.storage_mode = 'blocks'
      ),
      head_flow AS (
        SELECT r.page_id,
          ($8::text IS NOT NULL AND r.conversation_ids @> ARRAY[$8::text]) AS in_flow
        FROM want w
        JOIN data.page_revisions r
          ON r.space_id = $1 AND r.page_id = w.page_id AND r.revision = w.revision
        WHERE w.is_head
      ),
      revs AS MATERIALIZED (
        SELECT
          r.page_id, r.revision, r.kind, r.authors_json, r.conversation_ids,
          r.based_on_revision, r.created_at,
          pr.kind AS result_kind, pr.text AS result_text,
          w.is_blocks, w.use_active_blocks,
          cr.order_checkpoint_json, cr.block_revisions_json,
          (w.is_head OR w.is_explicit OR w.is_always_prev OR COALESCE(hf.in_flow, false)) AS should_keep,
          CASE
            WHEN NOT (w.is_head OR w.is_explicit OR w.is_always_prev OR COALESCE(hf.in_flow, false)) THEN NULL
            WHEN NOT w.is_blocks OR r.kind = 'suggestion' THEN r.body
            WHEN NOT w.use_active_blocks AND cr.order_checkpoint_json IS NULL THEN r.body
            ELSE NULL
          END AS body
        FROM want w
        JOIN data.page_revisions r
          ON r.space_id = $1 AND r.page_id = w.page_id AND r.revision = w.revision
        LEFT JOIN head_flow hf ON hf.page_id = w.page_id
        LEFT JOIN data.page_results pr
          ON pr.space_id = r.space_id AND pr.page_id = r.page_id AND pr.revision = r.revision
        LEFT JOIN data.container_revisions cr
          ON w.is_blocks AND NOT w.use_active_blocks AND r.kind <> 'suggestion'
          AND cr.space_id = $1 AND cr.container_id = r.page_id
          AND cr.revision = r.revision AND cr.container_kind = 'page'
      ),
      block_head_pages AS (
        SELECT DISTINCT page_id FROM revs
        WHERE should_keep AND use_active_blocks AND kind <> 'suggestion'
      ),
      active_blocks AS (
        SELECT cb.container_id AS page_id, COALESCE(br.body, '') AS body, cb.position, cb.block_id
        FROM data.container_blocks cb
        JOIN data.messages m
          ON m.space_id = cb.space_id AND m.message_id = cb.block_id
        JOIN data.block_revisions br
          ON br.space_id = cb.space_id AND br.block_id = cb.block_id AND br.revision = m.entity_version
        WHERE cb.space_id = $1 AND cb.container_id IN (SELECT page_id FROM block_head_pages)
          AND cb.container_kind = 'page' AND cb.home_container_id = cb.container_id
          AND cb.removed_at IS NULL
          AND m.container_kind = 'page' AND m.deleted_at IS NULL
        ORDER BY cb.container_id, cb.position COLLATE "C" ASC, cb.block_id COLLATE "C" ASC
        LIMIT 10000
      ),
      hist_manifests AS (
        SELECT page_id, revision, order_checkpoint_json, block_revisions_json
        FROM revs
        WHERE should_keep AND is_blocks AND NOT use_active_blocks AND kind <> 'suggestion'
          AND order_checkpoint_json IS NOT NULL
      ),
      needed_hist_blocks AS (
        SELECT DISTINCT
          elem.block_id,
          (hm.block_revisions_json ->> elem.block_id)::bigint AS block_rev
        FROM hist_manifests hm
        CROSS JOIN LATERAL jsonb_array_elements_text(hm.order_checkpoint_json) AS elem(block_id)
        WHERE (hm.block_revisions_json ->> elem.block_id) ~ '^[1-9][0-9]*$'
      ),
      hist_blocks AS (
        SELECT br.block_id, br.revision, COALESCE(br.body, '') AS body
        FROM needed_hist_blocks nb
        JOIN data.block_revisions br
          ON br.space_id = $1 AND br.block_id = nb.block_id AND br.revision = nb.block_rev
      )
      SELECT
        COALESCE((
          SELECT json_agg(json_build_object(
            'page_id', r.page_id, 'revision', r.revision::text, 'kind', r.kind, 'body', r.body,
            'authors_json', r.authors_json, 'conversation_ids', r.conversation_ids,
            'based_on_revision', r.based_on_revision::text, 'created_at', r.created_at,
            'result_kind', r.result_kind, 'result_text', r.result_text
          )) FROM revs r WHERE r.should_keep
        ), '[]'::json) AS revisions_json,
        COALESCE((
          SELECT json_agg(json_build_object('page_id', g.page_id, 'bodies', g.bodies))
          FROM (
            SELECT ab.page_id,
              json_agg(ab.body ORDER BY ab.position COLLATE "C" ASC, ab.block_id COLLATE "C" ASC) AS bodies
            FROM active_blocks ab
            GROUP BY ab.page_id
          ) g
        ), '[]'::json) AS active_blocks_json,
        COALESCE((
          SELECT json_agg(json_build_object(
            'container_id', hm.page_id, 'revision', hm.revision::text,
            'order_checkpoint_json', hm.order_checkpoint_json,
            'block_revisions_json', hm.block_revisions_json
          )) FROM hist_manifests hm
        ), '[]'::json) AS manifests_json,
        COALESCE((
          SELECT json_agg(json_build_object(
            'block_id', hb.block_id, 'revision', hb.revision::text, 'body', hb.body
          )) FROM hist_blocks hb
        ), '[]'::json) AS historical_blocks_json`,
    values: [
      spaceId,
      pairs.map((p) => p.pageId),
      pairs.map((p) => String(p.revision)),
      pairs.map((p) => p.isBlocks),
      pairs.map((p) => p.isHead),
      pairs.map((p) => p.isExplicit),
      pairs.map((p) => p.isAlwaysPrev),
      autoDiffConversationId ?? null,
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
  const { spaceId, pageIds } = input;
  if (pageIds.length === 0) return new Map();
  const manifests = await tx.query<ContainerRevisionManifestRow>({
    name: "page_container_revisions_batch_read_v1",
    text: `SELECT container_id, revision, order_checkpoint_json, block_revisions_json
      FROM data.container_revisions
      WHERE space_id = $1 AND container_id = ANY($2::text[]) AND container_kind = 'page'
        AND order_checkpoint_json IS NOT NULL
      ORDER BY container_id, revision`,
    values: [spaceId, [...pageIds]],
    maxRows: 5_001,
  });
  return assembleBodiesFromManifests(tx, spaceId, manifests);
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
        SET content_hash = br.content_hash,
            body_hash = br.content_hash,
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

/** Remove all block storage rows owned by a deleted page. */
export async function removePageBlocks(
  tx: DatabaseTransaction,
  spaceId: string,
  pageId: string,
): Promise<void> {
  await tx.query({
    name: "page_remove_container_revisions_v1",
    text: "DELETE FROM data.container_revisions WHERE space_id = $1 AND container_id = $2 AND container_kind = 'page'",
    values: [spaceId, pageId],
    maxRows: 0,
  });
  await tx.query({
    name: "page_remove_container_block_events_v1",
    text: "DELETE FROM data.container_block_events WHERE space_id = $1 AND container_id = $2",
    values: [spaceId, pageId],
    maxRows: 0,
  });
  await tx.query({
    name: "page_remove_container_blocks_v2",
    text: "DELETE FROM data.container_blocks WHERE space_id = $1 AND (container_id = $2 OR home_container_id = $2)",
    values: [spaceId, pageId],
    maxRows: 0,
  });
  await tx.query({
    name: "page_remove_block_revisions_v1",
    text: `DELETE FROM data.block_revisions br
      USING data.messages m
      WHERE br.space_id = $1 AND m.space_id = br.space_id AND m.message_id = br.block_id
        AND m.channel_id = $2 AND m.container_kind = 'page'
        AND (m.home_container_id IS NULL OR m.home_container_id = $2)`,
    values: [spaceId, pageId],
    maxRows: 0,
  });
  await tx.query({
    name: "page_remove_page_messages_v1",
    text: `DELETE FROM data.messages
      WHERE space_id = $1 AND channel_id = $2 AND container_kind = 'page'
        AND (home_container_id IS NULL OR home_container_id = $2)`,
    values: [spaceId, pageId],
    maxRows: 0,
  });
}
