import type { QueryResultRow } from "pg";
import {
  CHANNEL_LOAD_PLAN_SPEC,
  PAGE_BODY_SAFETY_MAX_BYTES,
  allocateBalancedPagePositions,
  encodeMbtSentinelJson,
  PagePositionError,
  reassemblePageMarkdownFromBlocks,
  sha256Hex,
  splitPageMarkdownToBlocks,
  unshieldLoneSurrogatesInValue,
  verifyOpenBundleBatchRowCap,
  type PageAuthor,
  type PageMarkdownBlock,
  type PageRevision,
} from "@xmatrix/protocol";
import { canonicalPageMarkdown } from "@xmatrix/protocol/page-document";
import {
  boundPageHeadingSlug, buildActiveBlocksAfterDiffJson, buildPageBlockPreviewJson,
  buildPageContainerManifestJson, buildPageCreatedColumnsJson, checkPageBlocksLimits,
  extractPageManifestPairsJson, finalizePageBlockDiffJson, mapPageBlockKind,
  mapStoredPageBlockRowsJson, planPageBlockMatchingJson, resolvePrimaryPageAuthorJson,
} from "#mbt/content_and_mutations";
import type { DatabaseTransaction } from "./contracts.js";
import { execQuery, queryOne, queryRows } from "./space-members.js";

const ACTIVE_PAGE_BLOCK_LATERALS_SQL = (msgCols: string) => `JOIN LATERAL (
    SELECT ${msgCols} FROM data.messages m
    WHERE m.space_id = cb.space_id AND m.message_id = cb.block_id
      AND m.container_kind = 'page' AND m.deleted_at IS NULL
    LIMIT 1
  ) m ON TRUE
  JOIN LATERAL (
    SELECT br.body FROM data.block_revisions br
    WHERE br.space_id = cb.space_id AND br.block_id = cb.block_id AND br.revision = m.entity_version
    LIMIT 1
  ) br ON TRUE`;
const ACTIVE_PAGE_BLOCK_SCOPE_SQL = "cb.container_kind = 'page' AND cb.home_container_id = cb.container_id AND cb.removed_at IS NULL";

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
const MAX_PAGE_BLOCKS = CHANNEL_LOAD_PLAN_SPEC.envelope.maxBlocksPerPage;
/** Both body and title reads return at most one row per requested page. */
const PAGES_PER_ACTIVE_BLOCKS_BATCH = 20;

if (
  !verifyOpenBundleBatchRowCap({
    maxBlocksPerPage: MAX_PAGE_BLOCKS,
    perPageActiveBlockLimit: MAX_PAGE_BLOCKS,
    sharedActiveBlockRowCap: null,
  })
) {
  throw new Error("Invalid openBundle page-block row-cap configuration");
}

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
  return mapPageBlockKind(block.nodeType, block.nornKind !== null) as PageBlockKind;
}

function boundedSlug(slug: string | null): string | null {
  return boundPageHeadingSlug(slug ?? undefined) ?? null;
}

/**
 * Split `markdown` into top-level blocks and verify lossless canonical
 * reassembly before persisting or upgrading a page to `storage_mode = 'blocks'`.
 */
export async function splitAndVerifyPageBlocks(markdown: string): Promise<BlockVerificationResult> {
  try {
    const split = splitPageMarkdownToBlocks(markdown);
    const limitReason = checkPageBlocksLimits(
      split.length, MAX_PAGE_BLOCKS, split.map((block) => block.body), MAX_BLOCK_BYTES,
    );
    if (limitReason !== undefined) return { ok: false, reason: limitReason };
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

function fillPositionAnchors(anchors: ReadonlyArray<string | null>): string[] {
  const n = anchors.length;
  if (n === 0) return [];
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
  const existingJson = encodeMbtSentinelJson(existing);
  const incomingJson = encodeMbtSentinelJson(incoming);
  const matchingJson = planPageBlockMatchingJson(existingJson, incomingJson);
  const matching = JSON.parse(matchingJson) as {
    anchors: Array<string | null>;
    matches: Array<{ oldIndex: number; unchanged: boolean }>;
  };
  const positions = fillPositionAnchors(matching.anchors);
  const allocatedIds: string[] = [];
  for (const m of matching.matches) {
    if (m.oldIndex < 0) allocatedIds.push(allocateBlockId());
  }
  return unshieldLoneSurrogatesInValue(JSON.parse(
    finalizePageBlockDiffJson(existingJson, incomingJson, matchingJson, positions, allocatedIds),
  ) as PageBlockDiffPlan);
}

function primaryAuthor(authors: readonly PageAuthor[]): { kind: "user" | "agent"; id: string } {
  const resolved = resolvePrimaryPageAuthorJson(encodeMbtSentinelJson(authors));
  return { kind: resolved.kind as "user" | "agent", id: resolved.id };
}

function bodyPreviewJson(body: string): string {
  return buildPageBlockPreviewJson(body);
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
  const { blockIds, timelineSeqs, localSeqs, contentHashes, payloadRefs, rankSeqs, blockKinds, previews, bodies, positions, slugs } =
    unshieldLoneSurrogatesInValue(JSON.parse(buildPageCreatedColumnsJson(
      encodeMbtSentinelJson(input.created), input.nextTimelineSeq, input.nextLocalSeq,
    )) as {
      blockIds: string[]; timelineSeqs: string[]; localSeqs: string[]; contentHashes: string[];
      payloadRefs: string[]; rankSeqs: string[]; blockKinds: string[]; previews: string[];
      bodies: string[]; positions: string[]; slugs: Array<string | null>;
    });

  await execQuery(tx, "page_blocks_insert_messages_v1", `INSERT INTO data.messages (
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
    [input.spaceId, input.pageId, author.kind, author.id, input.now,
      blockIds, timelineSeqs, contentHashes, payloadRefs, rankSeqs, blockKinds, previews]);

  await execQuery(tx, "page_blocks_insert_revisions_v1", `INSERT INTO data.block_revisions (
      space_id, block_id, revision, kind, body, content_hash,
      authors_json, source_container_id, created_at, updated_at
    )
    SELECT $1, u.block_id, 1, 'create', u.body, u.content_hash,
      $3::jsonb, $2, $4::timestamptz, $4::timestamptz
    FROM unnest($5::text[], $6::text[], $7::text[]) AS u(block_id, body, content_hash)`,
    [input.spaceId, input.pageId, authorsJson, input.now, blockIds, bodies, contentHashes]);

  await execQuery(tx, "page_blocks_insert_placements_v1", `INSERT INTO data.container_blocks (
      space_id, container_id, block_id, container_kind, home_container_id,
      position, parent_block_id, role, local_sequence, heading_slug,
      placed_at, updated_at, removed_at
    )
    SELECT $1, $2, u.block_id, 'page', $2,
      u.position, NULL, 'body', u.local_seq, u.heading_slug,
      $3::timestamptz, $3::timestamptz, NULL
    FROM unnest($4::text[], $5::text[], $6::bigint[], $7::text[])
      AS u(block_id, position, local_seq, heading_slug)`,
    [input.spaceId, input.pageId, input.now, blockIds, positions, localSeqs, slugs]);
}

async function insertContainerRevisionManifest(
  tx: DatabaseTransaction,
  input: {
    spaceId: string; pageId: string; revision: number; kind: PageRevision["kind"] | "upgrade";
    basedOnRevision: number | null; authors: readonly PageAuthor[];
    changedBlockIds: readonly string[]; orderedBlocks: ReadonlyArray<{ blockId: string; revision: number }>;
    now: string;
  },
): Promise<void> {
  const { order, blockRevisions, changedBlockIds } = JSON.parse(buildPageContainerManifestJson(
    encodeMbtSentinelJson(input.orderedBlocks), [...input.changedBlockIds], MAX_PAGE_BLOCKS,
  )) as { order: string[]; blockRevisions: Record<string, number>; changedBlockIds: string[] };
  await execQuery(tx, "page_container_revision_insert_v1", `INSERT INTO data.container_revisions (
      space_id, container_id, revision, container_kind, kind, based_on_revision,
      authors_json, changed_block_ids, block_revisions_json, order_checkpoint_json, created_at
    ) VALUES ($1, $2, $3, 'page', $4, $5, $6::jsonb, $7::text[], $8::jsonb, $9::jsonb, $10::timestamptz)`,
    [input.spaceId, input.pageId, input.revision, input.kind, input.basedOnRevision,
      JSON.stringify(input.authors), changedBlockIds,
      JSON.stringify(blockRevisions), JSON.stringify(order), input.now]);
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
  tx: DatabaseTransaction, spaceId: string, pageId: string,
): Promise<StoredPageBlock[]> {
  const rows = await queryRows<StoredPageBlockRow>(tx, "page_blocks_active_read_v2",
    `SELECT cb.block_id, cb.position, cb.local_sequence, cb.heading_slug,
        m.entity_version, m.block_kind, m.content_hash, br.body
      FROM data.container_blocks cb
      ${ACTIVE_PAGE_BLOCK_LATERALS_SQL("m.entity_version, m.block_kind, m.content_hash")}
      WHERE cb.space_id = $1 AND cb.container_id = $2 AND ${ACTIVE_PAGE_BLOCK_SCOPE_SQL}
      ORDER BY cb.position COLLATE "C" ASC, cb.block_id COLLATE "C" ASC
      LIMIT ${MAX_PAGE_BLOCKS + 1}`,
    [spaceId, pageId], MAX_PAGE_BLOCKS + 1);
  return unshieldLoneSurrogatesInValue(
    JSON.parse(mapStoredPageBlockRowsJson(encodeMbtSentinelJson(rows))) as StoredPageBlock[],
  );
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

  const activeBlocks = unshieldLoneSurrogatesInValue(JSON.parse(buildActiveBlocksAfterDiffJson(
    encodeMbtSentinelJson(input.existingBlocks),
    encodeMbtSentinelJson(plan),
    nextLocalSeq,
  )) as StoredPageBlock[]);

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
    const rows = await queryRows<QueryResultRow & { container_id: string; bodies: string[] }>(tx,
      "page_blocks_active_batch_read_v3", `SELECT cb.container_id,
          json_agg(COALESCE(br.body, '') ORDER BY cb.position COLLATE "C", cb.block_id COLLATE "C") AS bodies
        FROM data.container_blocks cb
        ${ACTIVE_PAGE_BLOCK_LATERALS_SQL("m.entity_version")}
        WHERE cb.space_id = $1 AND cb.container_id = ANY($2::text[]) AND ${ACTIVE_PAGE_BLOCK_SCOPE_SQL}
        GROUP BY cb.container_id`,
      [spaceId, [...batch]], batch.length);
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
  return JSON.parse(extractPageManifestPairsJson(
    encodeMbtSentinelJson(manifest.order_checkpoint_json),
    encodeMbtSentinelJson(manifest.block_revisions_json),
  )) as Array<[string, string]>;
}

/**
 * Reconstruct a historical revision `rN` from `data.container_revisions` +
 * `data.block_revisions`. Returns `null` when no manifest exists at `revision`
 * (e.g. a pre-upgrade legacy revision `r1..rK` stored only in `page_revisions`).
 */
export async function assemblePageRevisionBody(
  tx: DatabaseTransaction, spaceId: string, pageId: string, revision: number,
): Promise<string | null> {
  const manifest = await queryOne<ContainerRevisionManifestRow>(tx, "page_container_revision_read_v1",
    `SELECT container_id, revision, order_checkpoint_json, block_revisions_json
      FROM data.container_revisions
      WHERE space_id = $1 AND container_id = $2 AND revision = $3 AND container_kind = 'page'`,
    [spaceId, pageId, revision]);
  if (!manifest || !Array.isArray(manifest.order_checkpoint_json)) return null;
  const bodies = await assembleBodiesFromManifests(tx, spaceId, [manifest]);
  return bodies.get(`${manifest.container_id}:${Number(manifest.revision)}`) ?? "";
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
 * heads (home-scoped, per-page bounded by `MAX_PAGE_BLOCKS`), historical
 * `container_revisions` manifests (expanded once per revision via
 * `jsonb_each_text`), and one shared deduplicated `blocks_json` body table
 * referenced by per-`(page_id, revision)` ordered integer `indices`.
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
      readonly headingsOnly?: boolean;
    }>;
    readonly autoDiffConversationId?: string;
  },
): Promise<BundlePagesEnvelopeRow | undefined> {
  const { spaceId, pairs, autoDiffConversationId } = input;
  // A tree-selected head may have advanced since the previous statement.
  // Only use active blocks when this snapshot still has that exact head.
  const [envelope] = await tx.query<BundlePagesEnvelopeRow>({
    name: "page_bundle_pages_batch_read_v2",
    text: `WITH want AS (
        SELECT w.page_id, w.revision, w.is_blocks, w.is_head, w.is_explicit, w.is_always_prev, w.headings_only,
          p.page_id IS NOT NULL AS use_active_blocks
        FROM unnest(
          $2::text[], $3::bigint[], $4::boolean[], $5::boolean[], $6::boolean[], $7::boolean[], $9::boolean[]
        ) AS w(page_id, revision, is_blocks, is_head, is_explicit, is_always_prev, headings_only)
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
          w.is_blocks, w.use_active_blocks, w.headings_only,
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
        SELECT DISTINCT page_id, revision, headings_only FROM revs
        WHERE should_keep AND use_active_blocks AND kind <> 'suggestion'
      ),
      active_blocks AS MATERIALIZED (
        SELECT
          bhp.page_id,
          bhp.revision,
          ab.ord,
          ab.block_id,
          ab.block_rev,
          ab.body
        FROM block_head_pages bhp
        CROSS JOIN LATERAL (
          SELECT
            row_number() OVER (ORDER BY cb.position COLLATE "C" ASC, cb.block_id COLLATE "C" ASC) AS ord,
            cb.block_id,
            m.entity_version AS block_rev,
            COALESCE(br.body, '') AS body
          FROM data.container_blocks cb
          ${ACTIVE_PAGE_BLOCK_LATERALS_SQL("m.entity_version, m.block_kind")}
          WHERE cb.space_id = $1 AND cb.container_id = bhp.page_id AND ${ACTIVE_PAGE_BLOCK_SCOPE_SQL}
            AND (NOT bhp.headings_only OR m.block_kind = 'heading')
          ORDER BY cb.position COLLATE "C" ASC, cb.block_id COLLATE "C" ASC
          LIMIT ${MAX_PAGE_BLOCKS}
        ) ab
      ),
      hist_manifests AS MATERIALIZED (
        SELECT page_id, revision, order_checkpoint_json, block_revisions_json
        FROM revs
        WHERE should_keep AND is_blocks AND NOT use_active_blocks AND kind <> 'suggestion'
          AND order_checkpoint_json IS NOT NULL
          AND jsonb_typeof(order_checkpoint_json) = 'array'
          AND jsonb_typeof(block_revisions_json) = 'object'
      ),
      hist_refs AS MATERIALIZED (
        SELECT
          hm.page_id,
          hm.revision,
          ref.ord,
          ref.block_id,
          ref.block_rev
        FROM hist_manifests hm
        CROSS JOIN LATERAL (
          SELECT
            ord.ord,
            ord.block_id,
            (CASE WHEN kv.value ~ '^[1-9][0-9]*$' THEN kv.value END)::bigint AS block_rev
          FROM jsonb_array_elements_text(hm.order_checkpoint_json) WITH ORDINALITY AS ord(block_id, ord)
          JOIN jsonb_each_text(hm.block_revisions_json) AS kv(key, value)
            ON kv.key = ord.block_id
          WHERE kv.value ~ '^[1-9][0-9]*$'
        ) ref
      ),
      ranked_refs AS MATERIALIZED (
        SELECT
          r.page_id,
          r.revision,
          r.ord,
          r.block_id,
          r.block_rev,
          r.active_body,
          (dense_rank() OVER (ORDER BY r.block_id, r.block_rev) - 1)::integer AS idx,
          row_number() OVER (
            PARTITION BY r.block_id, r.block_rev
            ORDER BY (r.active_body IS NULL) ASC
          ) AS rn
        FROM (
          SELECT ab.page_id, ab.revision, ab.ord, ab.block_id, ab.block_rev, ab.body AS active_body
          FROM active_blocks ab
          UNION ALL
          SELECT hr.page_id, hr.revision, hr.ord, hr.block_id, hr.block_rev, NULL::text AS active_body
          FROM hist_refs hr
        ) r
      ),
      unique_blocks AS MATERIALIZED (
        SELECT
          rr.idx,
          CASE
            WHEN rr.active_body IS NOT NULL THEN rr.active_body
            WHEN br.found THEN COALESCE(br.body, '')
            ELSE NULL
          END AS body
        FROM ranked_refs rr
        LEFT JOIN LATERAL (
          SELECT TRUE AS found, br.body
          FROM data.block_revisions br
          WHERE rr.active_body IS NULL
            AND br.space_id = $1 AND br.block_id = rr.block_id AND br.revision = rr.block_rev
          LIMIT 1
        ) br ON TRUE
        WHERE rr.rn = 1
      ),
      ref_layouts AS (
        SELECT
          rr.page_id,
          rr.revision,
          json_agg(rr.idx ORDER BY rr.ord) AS indices
        FROM ranked_refs rr
        GROUP BY rr.page_id, rr.revision
      ),
      target_block_revs AS (
        SELECT page_id, revision FROM block_head_pages
        UNION
        SELECT page_id, revision FROM hist_manifests
      ),
      block_layouts AS (
        SELECT
          t.page_id,
          t.revision,
          COALESCE(rl.indices, '[]'::json) AS indices
        FROM target_block_revs t
        LEFT JOIN ref_layouts rl
          ON rl.page_id = t.page_id AND rl.revision = t.revision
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
          SELECT json_agg(ub.body ORDER BY ub.idx) FROM unique_blocks ub
        ), '[]'::json) AS blocks_json,
        COALESCE((
          SELECT json_agg(json_build_object(
            'page_id', bl.page_id, 'revision', bl.revision::text, 'indices', bl.indices
          )) FROM block_layouts bl
        ), '[]'::json) AS block_layouts_json`,
    values: [
      spaceId,
      pairs.map((p) => p.pageId),
      pairs.map((p) => String(p.revision)),
      pairs.map((p) => p.isBlocks),
      pairs.map((p) => p.isHead),
      pairs.map((p) => p.isExplicit),
      pairs.map((p) => p.isAlwaysPrev),
      autoDiffConversationId ?? null,
      pairs.map((p) => p.headingsOnly === true),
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
  tx: DatabaseTransaction, spaceId: string, pageId: string,
): Promise<void> {
  await execQuery(tx, "page_remove_container_revisions_v1",
    "DELETE FROM data.container_revisions WHERE space_id = $1 AND container_id = $2 AND container_kind = 'page'",
    [spaceId, pageId]);
  await execQuery(tx, "page_remove_container_block_events_v1",
    "DELETE FROM data.container_block_events WHERE space_id = $1 AND container_id = $2", [spaceId, pageId]);
  await execQuery(tx, "page_remove_container_blocks_v2",
    "DELETE FROM data.container_blocks WHERE space_id = $1 AND (container_id = $2 OR home_container_id = $2)",
    [spaceId, pageId]);
  await execQuery(tx, "page_remove_block_revisions_v1", `DELETE FROM data.block_revisions br
    USING data.messages m
    WHERE br.space_id = $1 AND m.space_id = br.space_id AND m.message_id = br.block_id
      AND m.channel_id = $2 AND m.container_kind = 'page'
      AND (m.home_container_id IS NULL OR m.home_container_id = $2)`, [spaceId, pageId]);
  await execQuery(tx, "page_remove_page_messages_v1", `DELETE FROM data.messages
    WHERE space_id = $1 AND channel_id = $2 AND container_kind = 'page'
      AND (home_container_id IS NULL OR home_container_id = $2)`, [spaceId, pageId]);
}
