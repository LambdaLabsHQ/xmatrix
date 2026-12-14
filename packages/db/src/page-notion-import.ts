import type { QueryResultRow } from "pg";
import {
  allocateBalancedPagePositions,
  NOTION_MIGRATION_BATCH_LIMIT,
  NOTION_MIGRATION_MAX_DEPTH,
  NOTION_MIGRATION_MAX_PAGES,
  notionMigratedPageId,
  reassemblePageMarkdownFromBlocks,
  type NotionMigrationAccessMode,
  type NotionMigrationBatchPageResult,
  type NotionMigrationBatchResponse,
  type NotionMigrationConflictPolicy,
  type NotionMigrationPageInput,
} from "@xmatrix/protocol";
import type { DatabaseTransaction } from "./contracts.js";
import {
  commitPageBlockDiff,
  readActivePageBlocks,
  seedPageBlocks,
  splitAndVerifyPageBlocks,
} from "./page-block-storage.js";
import { deriveChangedBlocksForWrite } from "./page-section-changes.js";
import { generatePublicShareId } from "./public-share-routes.js";
import { readsOnly } from "./space-roles.js";
import {
  accessibleTree,
  namedPageBody,
  pageActor,
  pageBody,
  PageControlError,
  pageTitle,
  type PagePrincipal,
} from "./page-control.js";

export interface NotionImportTargetInspection {
  readonly spaceId: string;
  readonly existingPageCount: number;
  readonly maxPages: number;
  readonly parentPageId: string | null;
  readonly parentDepth: number;
  readonly maxDepth: number;
  readonly alreadyImportedCount: number;
}

export interface NotionImportPagesInput {
  readonly requestId: string;
  readonly spaceId: string;
  readonly principal: PagePrincipal;
  readonly parentPageId?: string | null;
  readonly accessMode?: NotionMigrationAccessMode;
  readonly onDuplicate?: NotionMigrationConflictPolicy;
  readonly plannedNewPages?: number;
  readonly pages: readonly NotionMigrationPageInput[];
}

export interface NotionImportExecutionOptions {
  readonly isBlocksEnabled: (spaceId: string) => boolean;
  readonly mirrorRevisions: () => boolean;
  readonly onBlockUpgradeFallback?: (info: { spaceId: string; pageId: string; headRevision: number; reason: string }) => void;
}

interface ExistingPageRow extends QueryResultRow {
  page_id: string;
  parent_page_id: string | null;
  head_revision: string | number;
  storage_mode: "legacy" | "blocks" | null;
  head_body: string | null;
}

function boundedKey(value: unknown, field: string, max = 300): string {
  if (typeof value !== "string" || !value.trim() || value.length > max) {
    throw new PageControlError("invalid_request", 400, `${field} is invalid`);
  }
  return value.trim();
}

async function countSpacePages(tx: DatabaseTransaction, spaceId: string): Promise<number> {
  const rows = await tx.query<QueryResultRow & { count: string }>({
    name: "page_notion_import_count_v1",
    text: "SELECT count(*)::text AS count FROM data.pages WHERE space_id=$1",
    values: [spaceId],
    maxRows: 1,
  });
  return Number(rows[0]?.count ?? 0);
}

async function computePageDepth(tx: DatabaseTransaction, spaceId: string, startPageId: string): Promise<number> {
  let depth = 0;
  let current: string | null = startPageId;
  const visited = new Set<string>();
  while (current !== null) {
    if (visited.has(current) || depth > NOTION_MIGRATION_MAX_DEPTH) {
      throw new PageControlError("page_depth_exceeded", 400, "Page hierarchy depth exceeds maximum allowed");
    }
    visited.add(current);
    depth++;
    const rows: readonly (QueryResultRow & { parent_page_id: string | null })[] = await tx.query<QueryResultRow & { parent_page_id: string | null }>({
      name: "page_notion_import_parent_v1",
      text: "SELECT parent_page_id FROM data.pages WHERE space_id=$1 AND page_id=$2",
      values: [spaceId, current],
      maxRows: 1,
    });
    if (!rows[0]) {
      throw new PageControlError("page_not_found", 404, `Parent page ${current} not found`);
    }
    current = rows[0].parent_page_id;
  }
  return depth;
}

async function authorizeTargetParent(
  tx: DatabaseTransaction,
  spaceId: string,
  actor: Awaited<ReturnType<typeof pageActor>>,
  parentPageId: string | null,
  existingPageCount: number,
): Promise<number> {
  if (parentPageId) {
    const tree = await accessibleTree(tx, spaceId, actor, [parentPageId], [parentPageId]);
    const parentRow = tree.find((row) => row.page_id === parentPageId);
    if (!parentRow) throw new PageControlError("page_not_found", 404, "Target parent page not found");
    if (!parentRow.canEdit) {
      throw new PageControlError("page_edit_forbidden", 403, "You do not have edit access to the target parent page");
    }
    return computePageDepth(tx, spaceId, parentPageId);
  }
  if (existingPageCount > 0 && actor.role !== "owner" && actor.role !== "admin") {
    throw new PageControlError("page_root_admin_only", 403, "Only Space owners and admins add top-level pages");
  }
  return 0;
}

/**
 * Inspects a target Space for Notion migration: verifies caller edit permissions,
 * counts existing pages against the 5,000-page ceiling, validates optional `parentPageId`,
 * and counts how many candidate `sourceKey`s are already imported.
 */
export async function inspectNotionImportTargetInTx(
  tx: DatabaseTransaction,
  input: {
    readonly spaceId: string;
    readonly principal: PagePrincipal;
    readonly parentPageId?: string | null;
    readonly candidatePageIds?: readonly string[];
  },
): Promise<NotionImportTargetInspection> {
  const actor = await pageActor(tx, input.spaceId, input.principal, false);
  if (readsOnly(actor.role)) {
    throw new PageControlError("page_edit_forbidden", 403, "Viewers cannot import pages into this Space");
  }
  const existingPageCount = await countSpacePages(tx, input.spaceId);
  const parentPageId = input.parentPageId ? boundedKey(input.parentPageId, "parentPageId") : null;
  const parentDepth = await authorizeTargetParent(tx, input.spaceId, actor, parentPageId, existingPageCount);

  let alreadyImportedCount = 0;
  if (input.candidatePageIds && input.candidatePageIds.length > 0) {
    const uniqueIds = [...new Set(input.candidatePageIds)].slice(0, NOTION_MIGRATION_MAX_PAGES);
    const rows = await tx.query<QueryResultRow & { count: string }>({
      name: "page_notion_import_existing_candidates_v1",
      text: "SELECT count(*)::text AS count FROM data.pages WHERE space_id=$1 AND page_id = ANY($2::text[])",
      values: [input.spaceId, uniqueIds],
      maxRows: 1,
    });
    alreadyImportedCount = Number(rows[0]?.count ?? 0);
  }

  return {
    spaceId: input.spaceId,
    existingPageCount,
    maxPages: NOTION_MIGRATION_MAX_PAGES,
    parentPageId,
    parentDepth,
    maxDepth: NOTION_MIGRATION_MAX_DEPTH,
    alreadyImportedCount,
  };
}

interface PreparedBatchItem {
  readonly sourceKey: string;
  readonly pageId: string;
  readonly resolvedParentPageId: string | null;
  readonly title: string;
  readonly body: string;
  readonly preserveExisting: boolean;
  readonly repairUnmodified: boolean;
}

/** Pre-validates and resolves deterministic UUIDs for a batch prior to opening a DB transaction. */
export async function prepareNotionImportBatch(
  input: NotionImportPagesInput,
): Promise<{
  readonly spaceId: string;
  readonly parentPageId: string | null;
  readonly accessMode: NotionMigrationAccessMode;
  readonly onDuplicate: NotionMigrationConflictPolicy;
  readonly items: readonly PreparedBatchItem[];
}> {
  const spaceId = boundedKey(input.spaceId, "spaceId");
  const parentPageId = input.parentPageId ? boundedKey(input.parentPageId, "parentPageId") : null;
  const accessMode: NotionMigrationAccessMode = input.accessMode ?? "open";
  if (accessMode !== "open" && accessMode !== "restricted") {
    throw new PageControlError("invalid_request", 400, "accessMode must be open or restricted");
  }
  const onDuplicate: NotionMigrationConflictPolicy = input.onDuplicate ?? "skip";
  if (onDuplicate !== "skip" && onDuplicate !== "update") {
    throw new PageControlError("invalid_request", 400, "onDuplicate must be skip or update");
  }
  if (!Array.isArray(input.pages) || input.pages.length === 0 || input.pages.length > NOTION_MIGRATION_BATCH_LIMIT) {
    throw new PageControlError(
      "invalid_request",
      400,
      `A Notion import batch requires 1-${NOTION_MIGRATION_BATCH_LIMIT} pages`,
    );
  }

  const seenKeys = new Set<string>();
  const items: PreparedBatchItem[] = [];
  for (const raw of input.pages) {
    const sourceKey = boundedKey(raw?.sourceKey, "sourceKey");
    if (seenKeys.has(sourceKey)) {
      throw new PageControlError("invalid_request", 400, `Duplicate sourceKey in batch: ${sourceKey}`);
    }
    seenKeys.add(sourceKey);
    const title = pageTitle(raw?.title);
    const body = pageBody(namedPageBody(typeof raw?.body === "string" ? raw.body : "", title));
    const pageId = await notionMigratedPageId(spaceId, sourceKey);
    const parentSourceKey = raw?.parentSourceKey ? boundedKey(raw.parentSourceKey, "parentSourceKey") : null;
    const resolvedParentPageId = parentSourceKey ? await notionMigratedPageId(spaceId, parentSourceKey) : parentPageId;
    if (resolvedParentPageId === pageId) {
      throw new PageControlError("invalid_request", 400, `Page ${sourceKey} cannot be its own parent`);
    }
    items.push({
      sourceKey,
      pageId,
      resolvedParentPageId,
      title,
      body,
      preserveExisting: raw?.preserveExisting === true,
      repairUnmodified: raw?.repairUnmodified === true,
    });
  }
  return { spaceId, parentPageId, accessMode, onDuplicate, items };
}

/**
 * Atomically imports one topological batch of Notion pages inside a Space transaction.
 * Enforces the 5,000-page total Space budget, 64-level depth limit, authorization,
 * balanced fractional sibling positions (supporting 5,000+ children under one parent),
 * and deterministic idempotency (`skip` or `update`).
 */
export async function importNotionPagesInTx(
  tx: DatabaseTransaction,
  prepared: Awaited<ReturnType<typeof prepareNotionImportBatch>>,
  input: {
    readonly principal: PagePrincipal;
    readonly plannedNewPages?: number;
  },
  options: NotionImportExecutionOptions,
): Promise<{ readonly response: NotionMigrationBatchResponse; readonly createdPageIds: readonly string[] }> {
  const { spaceId, parentPageId, accessMode, onDuplicate, items } = prepared;
  const actor = await pageActor(tx, spaceId, input.principal, true);
  if (readsOnly(actor.role)) {
    throw new PageControlError("page_edit_forbidden", 403, "Viewers cannot import pages into this Space");
  }

  const existingCount = await countSpacePages(tx, spaceId);
  const targetParentDepth = await authorizeTargetParent(tx, spaceId, actor, parentPageId, existingCount);

  const referencedIds = [
    ...new Set([
      ...items.map((item) => item.pageId),
      ...items.map((item) => item.resolvedParentPageId).filter((id): id is string => id !== null),
    ]),
  ];
  const existingRows = referencedIds.length > 0
    ? await tx.query<ExistingPageRow>({
        name: "page_notion_import_existing_rows_v1",
        text: `SELECT p.page_id, p.parent_page_id, p.head_revision, p.storage_mode, r.body AS head_body
          FROM data.pages p
          LEFT JOIN data.page_revisions r
            ON r.space_id = p.space_id AND r.page_id = p.page_id AND r.revision = p.head_revision
          WHERE p.space_id=$1 AND p.page_id = ANY($2::text[])
          FOR UPDATE OF p`,
        values: [spaceId, referencedIds],
        maxRows: referencedIds.length,
      })
    : [];
  const existingById = new Map(existingRows.map((row) => [row.page_id, row]));

  const newItems = items.filter((item) => !existingById.has(item.pageId));
  const plannedNew = Number.isSafeInteger(input.plannedNewPages) && (input.plannedNewPages ?? 0) > 0
    ? input.plannedNewPages!
    : 0;
  const requiredNew = Math.max(newItems.length, plannedNew);
  if (newItems.length > 0 && existingCount + requiredNew > NOTION_MIGRATION_MAX_PAGES) {
    throw new PageControlError(
      "page_limit_exceeded",
      409,
      `Importing ${requiredNew} new pages would exceed the Space limit of ${NOTION_MIGRATION_MAX_PAGES} pages (currently ${existingCount})`,
      { existingPageCount: existingCount, requestedNewPages: requiredNew, maxPages: NOTION_MIGRATION_MAX_PAGES },
    );
  }

  // Verify every parent exists (in DB or earlier in this batch) and enforce MAX_DEPTH (64).
  const depthCache = new Map<string, number>();
  if (parentPageId) depthCache.set(parentPageId, targetParentDepth);
  const seenInBatch = new Set<string>();
  const getDepth = async (pageId: string | null): Promise<number> => {
    if (pageId === null) return 0;
    const cached = depthCache.get(pageId);
    if (cached !== undefined) return cached;
    if (!existingById.has(pageId)) {
      throw new PageControlError("page_not_found", 400, `Parent page ${pageId} must be imported before its children`);
    }
    const computed = await computePageDepth(tx, spaceId, pageId);
    depthCache.set(pageId, computed);
    return computed;
  };
  for (const item of items) {
    if (item.resolvedParentPageId !== null && !existingById.has(item.resolvedParentPageId) && !seenInBatch.has(item.resolvedParentPageId)) {
      throw new PageControlError(
        "invalid_request",
        400,
        `Page ${item.sourceKey}: parent must exist or appear earlier in the batch`,
      );
    }
    const parentDepth = await getDepth(item.resolvedParentPageId);
    const itemDepth = parentDepth + 1;
    if (itemDepth > NOTION_MIGRATION_MAX_DEPTH) {
      throw new PageControlError(
        "page_depth_exceeded",
        400,
        `Page ${item.sourceKey} exceeds maximum page nesting depth of ${NOTION_MIGRATION_MAX_DEPTH}`,
      );
    }
    depthCache.set(item.pageId, itemDepth);
    seenInBatch.add(item.pageId);
  }

  // Pre-allocate balanced fractional positions per parent so even 5,000 children under one
  // database or parent stay compact and never hit the ~595 sequential append limit.
  const newCountByParent = new Map<string | null, number>();
  for (const item of newItems) {
    newCountByParent.set(item.resolvedParentPageId, (newCountByParent.get(item.resolvedParentPageId) ?? 0) + 1);
  }
  const positionsByParent = new Map<string | null, string[]>();
  for (const [parentKey, count] of newCountByParent) {
    const lastRows = await tx.query<QueryResultRow & { position: string }>({
      name: "page_notion_import_last_pos_v1",
      text: `SELECT position FROM data.pages
        WHERE space_id=$1 AND parent_page_id IS NOT DISTINCT FROM $2
        ORDER BY position DESC LIMIT 1`,
      values: [spaceId, parentKey],
      maxRows: 1,
    });
    const lastPos = lastRows[0]?.position ?? null;
    positionsByParent.set(parentKey, allocateBalancedPagePositions(count, lastPos, null));
  }
  const positionCursor = new Map<string | null, number>();

  const now = new Date().toISOString();
  const createdPageIds: string[] = [];
  const results: NotionMigrationBatchPageResult[] = [];
  let created = 0;
  let updated = 0;
  let skipped = 0;
  let unchanged = 0;

  for (const item of items) {
    const existing = existingById.get(item.pageId);
    if (!existing) {
      const idx = positionCursor.get(item.resolvedParentPageId) ?? 0;
      positionCursor.set(item.resolvedParentPageId, idx + 1);
      const position = positionsByParent.get(item.resolvedParentPageId)![idx]!;
      const initialPublicId = generatePublicShareId();
      let storageMode: "legacy" | "blocks" = "legacy";
      let verifiedBlocks: Awaited<ReturnType<typeof splitAndVerifyPageBlocks>> | null = null;
      if (options.isBlocksEnabled(spaceId)) {
        verifiedBlocks = await splitAndVerifyPageBlocks(item.body);
        if (verifiedBlocks.ok) {
          storageMode = "blocks";
        } else {
          options.onBlockUpgradeFallback?.({
            spaceId,
            pageId: item.pageId,
            headRevision: 1,
            reason: verifiedBlocks.reason,
          });
        }
      }
      await tx.query({
        name: "page_notion_import_create_v1",
        text: `INSERT INTO data.pages (space_id,page_id,parent_page_id,position,access_mode,
            public_id,head_revision,agent_suggest_only,storage_mode,version,created_by_user_id,created_at,updated_at)
          VALUES ($1,$2,$3,$4,$5,$6,1,FALSE,$7,1,$8,$9,$9)`,
        values: [spaceId, item.pageId, item.resolvedParentPageId, position, accessMode, initialPublicId, storageMode, actor.userId, now],
        maxRows: 0,
      });
      if (accessMode === "restricted") {
        await tx.query({
          name: "page_notion_import_access_v1",
          text: `INSERT INTO data.page_access (space_id,page_id,subject_kind,subject_id,access,created_at)
            VALUES ($1,$2,'user',$3,'edit',$4)
            ON CONFLICT (space_id,page_id,subject_kind,subject_id) DO NOTHING`,
          values: [spaceId, item.pageId, actor.userId, now],
          maxRows: 0,
        });
      }
      if (storageMode === "blocks" && verifiedBlocks?.ok) {
        await seedPageBlocks(tx, {
          spaceId,
          pageId: item.pageId,
          revision: 1,
          kind: "edit",
          basedOnRevision: null,
          blocks: verifiedBlocks.blocks,
          authors: [actor.author],
          now,
        });
      }
      const revisionBody = storageMode === "blocks" && !options.mirrorRevisions() ? "" : item.body;
      await tx.query({
        name: "page_notion_import_rev_insert_v1",
        text: `INSERT INTO data.page_revisions (space_id,page_id,revision,body,authors_json,
            conversation_ids,kind,based_on_revision,created_at,changed_blocks,cursor_anchor_json)
          VALUES ($1,$2,1,$3,$4::jsonb,'{}'::text[],'edit',NULL,$5,NULL,NULL)`,
        values: [spaceId, item.pageId, revisionBody, JSON.stringify([actor.author]), now],
        maxRows: 0,
      });
      createdPageIds.push(item.pageId);
      created++;
      results.push({
        sourceKey: item.sourceKey,
        pageId: item.pageId,
        parentPageId: item.resolvedParentPageId,
        title: item.title,
        status: "created",
        headRevision: 1,
      });
      continue;
    }

    const headRevision = Number(existing.head_revision);
    const canRepairUnmodified = item.repairUnmodified && !item.preserveExisting && headRevision === 1;
    if (item.preserveExisting || (onDuplicate === "skip" && !canRepairUnmodified)) {
      skipped++;
      results.push({
        sourceKey: item.sourceKey,
        pageId: item.pageId,
        parentPageId: existing.parent_page_id,
        title: item.title,
        status: "skipped",
        headRevision,
      });
      continue;
    }

    // onDuplicate === "update": verify caller can edit this existing page.
    const tree = await accessibleTree(tx, spaceId, actor, [item.pageId], [item.pageId]);
    const existingAccess = tree.find((row) => row.page_id === item.pageId);
    if (!existingAccess?.canEdit) {
      throw new PageControlError("page_edit_forbidden", 403, `You do not have edit access to update ${item.title}`);
    }
    const currentStorageMode: "legacy" | "blocks" = existing.storage_mode === "blocks" ? "blocks" : "legacy";
    const existingBlocks = currentStorageMode === "blocks" ? await readActivePageBlocks(tx, spaceId, item.pageId) : null;
    const headBody = existingBlocks !== null
      ? reassemblePageMarkdownFromBlocks(existingBlocks)
      : (existing.head_body ?? "");
    if (headBody === item.body) {
      unchanged++;
      results.push({
        sourceKey: item.sourceKey,
        pageId: item.pageId,
        parentPageId: existing.parent_page_id,
        title: item.title,
        status: "unchanged",
        headRevision,
      });
      continue;
    }

    const nextRows = await tx.query<QueryResultRow & { next: string }>({
      name: "page_notion_import_rev_next_v1",
      text: "SELECT (COALESCE(MAX(revision),0)+1)::text AS next FROM data.page_revisions WHERE space_id=$1 AND page_id=$2",
      values: [spaceId, item.pageId],
      maxRows: 1,
    });
    const nextRevision = Number(nextRows[0]!.next);
    const changedBlocks = await deriveChangedBlocksForWrite(headBody, item.body);
    let targetStorageMode: "legacy" | "blocks" = currentStorageMode;
    if (options.isBlocksEnabled(spaceId)) {
      const nextCheck = await splitAndVerifyPageBlocks(item.body);
      if (currentStorageMode === "blocks" && existingBlocks !== null && nextCheck.ok) {
        await commitPageBlockDiff(tx, {
          spaceId,
          pageId: item.pageId,
          revision: nextRevision,
          basedOnRevision: headRevision,
          kind: "edit",
          existingBlocks,
          incomingBlocks: nextCheck.blocks,
          authors: [actor.author],
          now,
        });
      } else if (currentStorageMode === "legacy" && nextCheck.ok) {
        const headCheck = await splitAndVerifyPageBlocks(headBody);
        if (headCheck.ok) {
          const seeded = await seedPageBlocks(tx, {
            spaceId,
            pageId: item.pageId,
            revision: headRevision,
            kind: "upgrade",
            basedOnRevision: headRevision > 1 ? headRevision - 1 : null,
            blocks: headCheck.blocks,
            authors: [actor.author],
            now,
          });
          await commitPageBlockDiff(tx, {
            spaceId,
            pageId: item.pageId,
            revision: nextRevision,
            basedOnRevision: headRevision,
            kind: "edit",
            existingBlocks: seeded,
            incomingBlocks: nextCheck.blocks,
            authors: [actor.author],
            now,
          });
          targetStorageMode = "blocks";
        }
      }
    }
    const revisionBody = targetStorageMode === "blocks" && !options.mirrorRevisions() ? "" : item.body;
    await tx.query({
      name: "page_notion_import_rev_update_v1",
      text: `INSERT INTO data.page_revisions (space_id,page_id,revision,body,authors_json,
          conversation_ids,kind,based_on_revision,created_at,changed_blocks,cursor_anchor_json)
        VALUES ($1,$2,$3,$4,$5::jsonb,'{}'::text[],'edit',$6,$7,$8::text[],NULL)`,
      values: [spaceId, item.pageId, nextRevision, revisionBody, JSON.stringify([actor.author]), headRevision, now, changedBlocks],
      maxRows: 0,
    });
    await tx.query({
      name: "page_notion_import_page_update_v1",
      text: `UPDATE data.pages
        SET head_revision=$3, storage_mode=$4, version=version+1, updated_at=$5
        WHERE space_id=$1 AND page_id=$2`,
      values: [spaceId, item.pageId, nextRevision, targetStorageMode, now],
      maxRows: 0,
    });
    updated++;
    results.push({
      sourceKey: item.sourceKey,
      pageId: item.pageId,
      parentPageId: existing.parent_page_id,
      title: item.title,
      status: "updated",
      headRevision: nextRevision,
    });
  }

  return {
    response: { spaceId, created, updated, skipped, unchanged, pages: results },
    createdPageIds,
  };
}
