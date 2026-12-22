import {
  ControlError,
  PageControlError,
  PostgresPageRepository,
} from "@xmatrix/db";
import {
  isPlainRecord,
  NOTION_MIGRATION_BATCH_LIMIT,
  normalizeNotionId,
  notionBlocksToMarkdown,
  notionDatabaseToMarkdown,
  notionMigratedPageId,
  notionMigrationSpaceId,
  notionObjectTitle,
  notionPagePropertiesToMarkdown,
  safeNotionPageTitle,
  type NotionApiBlock,
  type NotionDiscoveredChild,
  type NotionDiscoveredItem,
  type NotionMigrationAccessMode,
  type NotionMigrationBatchResponse,
  type NotionMigrationConflictPolicy,
  type NotionMigrationPageInput,
  type NotionSyncPagesResponse,
} from "@xmatrix/protocol";
import type { AuthUser } from "./auth";
import { connectionCredentials } from "./connectors/connection-credentials";
import { connectorCredentialRepository } from "./connectors/credentials";
import { providerJson, ProviderRequestError } from "./connectors/http";
import { pageDatabaseOptions, sessionCall, sessionPrincipal } from "./page-session-client";
import { captureServerErrorDiagnostic } from "./server-error-diagnostic";
import { productCommandId } from "./index-shared";
import {
  callWithNotionRetry,
  downloadNotionHostedMedia,
  NotionMigrationError,
  storeNotionMigrationAttachment,
} from "./notion-migration-media";
import { unsealNotionImportSession } from "./notion-migration-oauth";
import { pageRepositoryOptions } from "./page-blocks-flag";
import { createPostgresAuthorityDatabase } from "./postgres-authority-fleet";
import { createSpace, getSpace } from "./spaces";
import type { Env } from "./types";

const NOTION_VERSION = "2022-06-28";
const MAX_SYNC_ITEMS_PER_REQUEST = 5;
const MAX_BLOCK_CALLS_PER_PAGE = 40;
const MAX_BLOCK_DEPTH = 8;
const MAX_DB_QUERY_PAGES = 20;

function notionJson(url: URL | string, init: Parameters<typeof providerJson>[1]): Promise<Record<string, unknown>> {
  return callWithNotionRetry(() => providerJson(url, init));
}

export { NotionMigrationError };

function pageRepository(env: Env): PostgresPageRepository {
  return new PostgresPageRepository(
    createPostgresAuthorityDatabase(env, {
      ...pageDatabaseOptions,
      applicationName: "xmatrix-notion-migration",
      statementTimeoutMs: 20_000,
      transactionTimeoutMs: 45_000,
    }),
    pageRepositoryOptions(env),
  );
}

function notionHeaders(token: string): Record<string, string> {
  return {
    authorization: `Bearer ${token}`,
    "notion-version": NOTION_VERSION,
  };
}

const rec = (value: unknown): Record<string, unknown> => (isPlainRecord(value) ? value : {});

async function resolveNotionToken(
  env: Env,
  input: {
    readonly actorUserId: string;
    readonly importSession?: string;
    readonly sourceSpaceId?: string;
    readonly notionToken?: string;
  },
): Promise<{ readonly token: string; readonly workspaceName: string | null }> {
  const sealedSession = typeof input.importSession === "string" ? input.importSession.trim() : "";
  if (sealedSession) {
    const session = await unsealNotionImportSession(env, sealedSession, input.actorUserId);
    return { token: session.accessToken, workspaceName: session.workspaceName };
  }
  const sourceSpaceId = typeof input.sourceSpaceId === "string" ? input.sourceSpaceId.trim() : "";
  if (sourceSpaceId) {
    await connectorCredentialRepository(env).authorizeAdmin({
      requestId: crypto.randomUUID(),
      spaceId: sourceSpaceId,
      actorUserId: input.actorUserId,
    });
    const creds = await connectionCredentials(env, sourceSpaceId, "notion");
    const token = typeof creds.integrationToken === "string" ? creds.integrationToken.trim() : "";
    if (!token) {
      throw new NotionMigrationError("notion_not_connected", 409, "Connect Notion in the source Space first");
    }
    return { token, workspaceName: null };
  }
  const direct = typeof input.notionToken === "string" ? input.notionToken.trim() : "";
  if (!direct || direct.length > 500) {
    throw new NotionMigrationError(
      "notion_credentials_required",
      400,
      "Authorize Notion import, or provide a connected sourceSpaceId or Notion integration token",
    );
  }
  return { token: direct, workspaceName: null };
}

export interface PrepareNotionMigrationInput {
  readonly mode: "new_space" | "existing_space";
  readonly spaceName?: string;
  readonly importKey?: string;
  readonly spaceId?: string;
  readonly parentPageId?: string | null;
  readonly plannedTotalPages?: number;
  readonly candidateSourceKeys?: readonly string[];
}

export async function prepareNotionMigration(
  env: Env,
  request: Request,
  user: AuthUser,
  input: PrepareNotionMigrationInput,
) {
  const principal = { kind: "user" as const, id: user.id, label: user.name || user.email };
  const pages = pageRepository(env);

  if (input.mode === "new_space") {
    const spaceName = typeof input.spaceName === "string" ? input.spaceName.trim().slice(0, 120) : "";
    if (!spaceName) {
      throw new NotionMigrationError("invalid_request", 400, "spaceName is required when creating a new Space");
    }
    const importKey = typeof input.importKey === "string" ? input.importKey.trim().slice(0, 200) : "";
    const spaceId = importKey
      ? await notionMigrationSpaceId(user.id, importKey)
      : crypto.randomUUID();

    let space: Record<string, unknown> | null = null;
    let createdSpace = false;
    const readOwnedSpace = async (): Promise<Record<string, unknown> | null> => {
      try {
        const existing = await getSpace(env, { spaceId, principal: { kind: "user", id: user.id } });
        return existing && existing.ownerId === user.id ? existing : null;
      } catch (error) {
        if (error instanceof ControlError && (error.status === 404 || error.status === 403)) {
          return null;
        }
        throw error;
      }
    };
    if (importKey) {
      space = await readOwnedSpace();
    }
    if (!space) {
      try {
        await createSpace(env, {
          commandId: productCommandId(request, "notion-migrate-space", spaceId),
          spaceId,
          ownerUserId: user.id,
          name: spaceName,
        });
        createdSpace = true;
      } catch (error) {
        if (importKey && error instanceof ControlError && error.status === 409) {
          space = await readOwnedSpace();
          if (!space) throw error;
        } else {
          throw error;
        }
      }
      if (!space) {
        space = await getSpace(env, { spaceId, principal: { kind: "user", id: user.id } });
      }
    }

    const inspection = await pages.inspectNotionImportTarget({
      requestId: crypto.randomUUID(),
      spaceId,
      principal,
      parentPageId: null,
      candidateSourceKeys: input.candidateSourceKeys,
    });
    assertPlannedBudget(inspection, input.plannedTotalPages);
    return { space, createdSpace, ...inspection };
  }

  if (input.mode === "existing_space") {
    const spaceId = typeof input.spaceId === "string" ? input.spaceId.trim() : "";
    if (!spaceId) {
      throw new NotionMigrationError("invalid_request", 400, "spaceId is required when merging into an existing Space");
    }
    const space = await getSpace(env, { spaceId, principal: { kind: "user", id: user.id } });
    const inspection = await pages.inspectNotionImportTarget({
      requestId: crypto.randomUUID(),
      spaceId,
      principal,
      parentPageId: input.parentPageId ?? null,
      candidateSourceKeys: input.candidateSourceKeys,
    });
    assertPlannedBudget(inspection, input.plannedTotalPages);
    return { space, createdSpace: false, ...inspection };
  }

  throw new NotionMigrationError("invalid_request", 400, "mode must be new_space or existing_space");
}

function assertPlannedBudget(
  inspection: { existingPageCount: number; alreadyImportedCount: number; maxPages: number },
  plannedTotalPages: number | undefined,
): void {
  if (!Number.isSafeInteger(plannedTotalPages) || (plannedTotalPages ?? 0) <= 0) return;
  const estimatedNew = Math.max(0, plannedTotalPages! - inspection.alreadyImportedCount);
  if (inspection.existingPageCount + estimatedNew > inspection.maxPages) {
    throw new PageControlError(
      "page_limit_exceeded",
      409,
      `Importing ${estimatedNew} new pages would exceed the Space limit of ${inspection.maxPages} pages (currently ${inspection.existingPageCount})`,
      {
        existingPageCount: inspection.existingPageCount,
        alreadyImportedCount: inspection.alreadyImportedCount,
        requestedNewPages: estimatedNew,
        maxPages: inspection.maxPages,
      },
    );
  }
}

async function resolveNotionHeaders(
  env: Env,
  user: AuthUser,
  input: { readonly importSession?: string; readonly sourceSpaceId?: string; readonly notionToken?: string },
): Promise<{ readonly headers: Record<string, string>; readonly workspaceName: string | null }> {
  const resolved = await resolveNotionToken(env, {
    actorUserId: user.id,
    importSession: input.importSession,
    sourceSpaceId: input.sourceSpaceId,
    notionToken: input.notionToken,
  });
  return { headers: notionHeaders(resolved.token), workspaceName: resolved.workspaceName };
}

export async function discoverNotionWorkspace(
  env: Env,
  user: AuthUser,
  input: {
    readonly importSession?: string;
    readonly sourceSpaceId?: string;
    readonly notionToken?: string;
    readonly cursor?: string;
  },
): Promise<{
  readonly workspaceName: string | null;
  readonly items: readonly NotionDiscoveredItem[];
  readonly hasMore: boolean;
  readonly nextCursor: string | null;
}> {
  const { headers, workspaceName: sessionWorkspaceName } = await resolveNotionHeaders(env, user, input);

  let workspaceName: string | null = sessionWorkspaceName;
  if (!input.cursor) {
    const me = await notionJson("https://api.notion.com/v1/users/me", { headers });
    const bot = rec(me.bot);
    const rawWs = typeof bot.workspace_name === "string" ? bot.workspace_name.trim() : "";
    workspaceName = rawWs || workspaceName || (typeof me.name === "string" && me.name.trim() ? me.name.trim() : null);
  }

  const searchBody: Record<string, unknown> = { page_size: 100 };
  if (typeof input.cursor === "string" && input.cursor.trim()) {
    searchBody.start_cursor = input.cursor.trim();
  }
  const search = await notionJson("https://api.notion.com/v1/search", {
    method: "POST",
    headers,
    json: searchBody,
  });

  const results = Array.isArray(search.results) ? search.results : [];
  const items: NotionDiscoveredItem[] = [];
  for (const raw of results) {
    const obj = rec(raw);
    if (obj.archived === true || obj.in_trash === true) continue;
    const objectType = obj.object === "database" ? "database" : obj.object === "page" ? "page" : null;
    if (!objectType) continue;
    const id = normalizeNotionId(typeof obj.id === "string" ? obj.id : "");
    if (!id) continue;
    const parent = rec(obj.parent);
    const parentType = typeof parent.type === "string" ? parent.type : "";
    let parentKind: NotionDiscoveredItem["parentKind"] = "unknown";
    let parentId: string | null = null;
    if (parentType === "workspace") {
      parentKind = "workspace";
    } else if (parentType === "page_id") {
      parentKind = "page";
      parentId = normalizeNotionId(typeof parent.page_id === "string" ? parent.page_id : "");
    } else if (parentType === "database_id") {
      parentKind = "database";
      parentId = normalizeNotionId(typeof parent.database_id === "string" ? parent.database_id : "");
    } else if (parentType === "block_id") {
      parentKind = "block";
      parentId = normalizeNotionId(typeof parent.block_id === "string" ? parent.block_id : "");
    }
    items.push({
      id,
      kind: objectType,
      title: notionObjectTitle(obj),
      parentKind,
      parentId,
      url: typeof obj.url === "string" ? obj.url : null,
      lastEditedTime: typeof obj.last_edited_time === "string" ? obj.last_edited_time : null,
    });
  }

  return {
    workspaceName,
    items,
    hasMore: search.has_more === true,
    nextCursor: typeof search.next_cursor === "string" && search.next_cursor ? search.next_cursor : null,
  };
}

async function fetchNotionBlockTree(
  blockId: string,
  headers: Record<string, string>,
  budget: { calls: number; truncated: boolean },
  depth: number,
  visited: Set<string>,
): Promise<NotionApiBlock[]> {
  if (depth > MAX_BLOCK_DEPTH || budget.calls >= MAX_BLOCK_CALLS_PER_PAGE || visited.has(blockId)) {
    if (depth > MAX_BLOCK_DEPTH || budget.calls >= MAX_BLOCK_CALLS_PER_PAGE) budget.truncated = true;
    return [];
  }
  visited.add(blockId);
  const collected: NotionApiBlock[] = [];
  let cursor: string | undefined;
  const cursors = new Set<string>();
  do {
    if (budget.calls >= MAX_BLOCK_CALLS_PER_PAGE) {
      budget.truncated = true;
      break;
    }
    budget.calls++;
    const url = new URL(`https://api.notion.com/v1/blocks/${blockId}/children`);
    url.searchParams.set("page_size", "100");
    if (cursor) url.searchParams.set("start_cursor", cursor);
    const result = await notionJson(url, { headers });
    const rows = Array.isArray(result.results) ? result.results : [];
    for (const raw of rows) {
      const block = rec(raw) as NotionApiBlock;
      if (block.archived === true || block.in_trash === true) continue;
      const type = typeof block.type === "string" ? block.type : "";
      const id = normalizeNotionId(typeof block.id === "string" ? block.id : "");
      let children: NotionApiBlock[] | undefined;
      if (
        block.has_children === true &&
        id &&
        type !== "child_page" &&
        type !== "child_database" &&
        type !== "link_to_page"
      ) {
        children = await fetchNotionBlockTree(id, headers, budget, depth + 1, visited);
      }
      collected.push(children ? { ...block, children } : block);
    }
    if (result.has_more !== true) break;
    const next = typeof result.next_cursor === "string" ? result.next_cursor : "";
    if (!next || cursors.has(next)) break;
    cursors.add(next);
    cursor = next;
  } while (cursor);
  return collected;
}

export interface SyncNotionPagesInput {
  readonly targetSpaceId: string;
  readonly importSession?: string;
  readonly sourceSpaceId?: string;
  readonly notionToken?: string;
  readonly parentPageId?: string | null;
  readonly accessMode?: NotionMigrationAccessMode;
  readonly onDuplicate?: NotionMigrationConflictPolicy;
  readonly plannedNewPages?: number;
  readonly knownNotionIds?: readonly string[];
  readonly items: readonly {
    readonly notionId: string;
    readonly kind: "page" | "database";
    readonly parentSourceKey: string | null;
    readonly titleHint?: string;
    readonly repairUnmodified?: boolean;
  }[];
}

export type SyncNotionPagesResponse = NotionSyncPagesResponse;

export async function syncNotionPagesBatch(
  env: Env,
  user: AuthUser,
  input: SyncNotionPagesInput,
): Promise<SyncNotionPagesResponse> {
  const targetSpaceId = typeof input.targetSpaceId === "string" ? input.targetSpaceId.trim() : "";
  if (!targetSpaceId) throw new NotionMigrationError("invalid_request", 400, "targetSpaceId is required");
  if (!Array.isArray(input.items) || input.items.length === 0 || input.items.length > MAX_SYNC_ITEMS_PER_REQUEST) {
    throw new NotionMigrationError("invalid_request", 400, `items must contain 1-${MAX_SYNC_ITEMS_PER_REQUEST} Notion objects`);
  }

  const { headers } = await resolveNotionHeaders(env, user, input);
  const principal = { kind: "user" as const, id: user.id, label: user.name || user.email };

  // Build deterministic Notion UUID -> target xMatrix pageId map upfront for link resolution.
  const pageIdByNotionId = new Map<string, string>();
  const ensureMapped = async (rawId: string): Promise<string | null> => {
    const normalized = normalizeNotionId(rawId);
    if (!normalized) return null;
    if (!pageIdByNotionId.has(normalized)) {
      pageIdByNotionId.set(normalized, await notionMigratedPageId(targetSpaceId, `notion:${normalized}`));
    }
    return pageIdByNotionId.get(normalized)!;
  };
  for (const id of (input.knownNotionIds ?? []).slice(0, 5_000)) {
    await ensureMapped(id);
  }
  for (const item of input.items) {
    await ensureMapped(item.notionId);
  }

  const readyPages: NotionMigrationPageInput[] = [];
  const discoveredChildren: NotionDiscoveredChild[] = [];
  const discoveredSeen = new Set<string>();
  const warnings: string[] = [];
  const failed: Array<{ notionId: string; title: string; error: string }> = [];
  let mediaUploaded = 0;

  const recordChild = (child: NotionDiscoveredChild) => {
    if (discoveredSeen.has(child.id)) return;
    discoveredSeen.add(child.id);
    discoveredChildren.push(child);
  };

  for (const item of input.items) {
    const notionId = normalizeNotionId(item.notionId);
    const fallbackTitle = safeNotionPageTitle(item.titleHint, "Untitled");
    if (!notionId) {
      failed.push({ notionId: String(item.notionId ?? ""), title: fallbackTitle, error: "Invalid Notion ID" });
      continue;
    }
    const targetPageId = (await ensureMapped(notionId))!;

    try {
      if (item.kind === "database") {
        const database = await notionJson(`https://api.notion.com/v1/databases/${notionId}`, { headers });
        if (database.archived === true || database.in_trash === true) {
          warnings.push(`Skipped archived Notion database: ${fallbackTitle}`);
          continue;
        }
        const title = notionObjectTitle(database);
        const rows: Record<string, unknown>[] = [];
        let rowCursor: string | undefined;
        let queryCalls = 0;
        const seenCursors = new Set<string>();
        do {
          if (queryCalls >= MAX_DB_QUERY_PAGES) {
            warnings.push(`Database "${title}" exceeded ${MAX_DB_QUERY_PAGES * 100} rows; remaining rows omitted`);
            break;
          }
          queryCalls++;
          const query = await notionJson(`https://api.notion.com/v1/databases/${notionId}/query`, {
            method: "POST",
            headers,
            json: { page_size: 100, ...(rowCursor ? { start_cursor: rowCursor } : {}) },
          });
          const batchRows = Array.isArray(query.results) ? query.results : [];
          for (const rawRow of batchRows) {
            const rowObj = rec(rawRow);
            if (rowObj.archived === true || rowObj.in_trash === true) continue;
            rows.push(rowObj);
            const rowId = normalizeNotionId(typeof rowObj.id === "string" ? rowObj.id : "");
            if (rowId) {
              await ensureMapped(rowId);
              recordChild({
                id: rowId,
                kind: "page",
                title: notionObjectTitle(rowObj),
                parentId: notionId,
              });
            }
          }
          if (query.has_more !== true) break;
          const next = typeof query.next_cursor === "string" ? query.next_cursor : "";
          if (!next || seenCursors.has(next)) break;
          seenCursors.add(next);
          rowCursor = next;
        } while (rowCursor);

        const body = notionDatabaseToMarkdown(database, rows, pageIdByNotionId);
        readyPages.push({
          sourceKey: `notion:${notionId}`,
          parentSourceKey: item.parentSourceKey,
          title,
          body,
          sourceKind: "database",
        });
        continue;
      }

      // Page sync
      const pageObj = await notionJson(`https://api.notion.com/v1/pages/${notionId}`, { headers });
      if (pageObj.archived === true || pageObj.in_trash === true) {
        warnings.push(`Skipped archived Notion page: ${fallbackTitle}`);
        continue;
      }
      const title = notionObjectTitle(pageObj);
      const budget = { calls: 0, truncated: false };
      const blocks = await fetchNotionBlockTree(notionId, headers, budget, 0, new Set());
      if (budget.truncated) {
        warnings.push(`Page "${title}" was truncated at the block recursion/request ceiling`);
      }

      // First pass to discover any child pages/databases so their deterministic IDs are in the link map.
      const firstPass = notionBlocksToMarkdown(blocks, {
        pageIdByNotionId,
        parentNotionId: notionId,
      });
      let addedNewChildMapping = false;
      for (const child of firstPass.discoveredChildren) {
        if (!pageIdByNotionId.has(child.id)) {
          await ensureMapped(child.id);
          addedNewChildMapping = true;
        }
        recordChild(child);
      }
      const rendered = addedNewChildMapping
        ? notionBlocksToMarkdown(blocks, { pageIdByNotionId, parentNotionId: notionId })
        : firstPass;

      let body = rendered.markdown;
      let attachmentFailed = false;
      for (const media of rendered.mediaRefs) {
        const label = media.caption || media.filename;
        if (media.sourceType === "file") {
          try {
            const downloaded = await downloadNotionHostedMedia(media.url);
            const stored = await storeNotionMigrationAttachment(env, {
              spaceId: targetSpaceId,
              pageId: targetPageId,
              actorUserId: user.id,
              bytes: downloaded.bytes,
              mimeType: downloaded.mimeType,
              filename: media.filename,
            });
            mediaUploaded++;
            const replacement = stored.inlineImage ? `![${label}](${stored.url})` : `[${label}](${stored.url})`;
            body = body.replace(media.placeholder, replacement);
          } catch (error) {
            attachmentFailed = true;
            const reason = error instanceof Error ? error.message : "download failed";
            warnings.push(`Page "${title}" attachment "${media.filename}" failed: ${reason}`);
            failed.push({ notionId, title, error: `Attachment "${media.filename}" failed: ${reason}` });
            body = body.replace(media.placeholder, `_[Attachment could not be migrated: ${media.filename}]_`);
          }
        } else {
          const replacement = media.kind === "image" ? `![${label}](${media.url})` : `[${label}](${media.url})`;
          body = body.replace(media.placeholder, replacement);
        }
      }

      const propsMd = notionPagePropertiesToMarkdown(pageObj, pageIdByNotionId);
      const combinedBody = [propsMd, body].filter(Boolean).join("\n\n");
      readyPages.push({
        sourceKey: `notion:${notionId}`,
        parentSourceKey: item.parentSourceKey,
        title,
        body: combinedBody,
        sourceKind: "page",
        ...(attachmentFailed ? { preserveExisting: true } : {}),
        ...(!attachmentFailed && item.repairUnmodified ? { repairUnmodified: true } : {}),
      });
    } catch (error) {
      const reason = error instanceof ProviderRequestError
        ? `Notion HTTP ${error.status}: ${error.message}`
        : error instanceof Error
          ? error.message
          : "Sync failed";
      failed.push({ notionId, title: fallbackTitle, error: reason });
    }
  }

  if (readyPages.length === 0) {
    return {
      spaceId: targetSpaceId,
      created: 0,
      updated: 0,
      skipped: 0,
      unchanged: 0,
      pages: [],
      discoveredChildren,
      mediaUploaded,
      warnings,
      failed,
    };
  }

  const batchResult = await pageRepository(env).importNotionPages({
    requestId: crypto.randomUUID(),
    spaceId: targetSpaceId,
    principal,
    parentPageId: input.parentPageId ?? null,
    accessMode: input.accessMode ?? "open",
    onDuplicate: input.onDuplicate ?? "skip",
    plannedNewPages: input.plannedNewPages,
    pages: readyPages,
  });

  await reloadUpdatedNotionPages(env, targetSpaceId, user, batchResult.pages);

  return {
    ...batchResult,
    discoveredChildren,
    mediaUploaded,
    warnings,
    failed,
  };
}

async function reloadUpdatedNotionPages(
  env: Env,
  spaceId: string,
  user: AuthUser,
  pages: readonly { pageId?: string | null; action?: string }[],
): Promise<void> {
  if (!env.RELAY_PAGE_SESSION) return;
  const updatedIds = pages
    .filter((entry) => entry.action === "updated" && typeof entry.pageId === "string" && entry.pageId.length > 0)
    .map((entry) => entry.pageId as string);
  if (updatedIds.length === 0) return;
  const principal = sessionPrincipal(user);
  await Promise.all(updatedIds.map(async (pageId) => {
    try {
      const response = await sessionCall(env, spaceId, pageId, "/internal/reload", { principal });
      if (!response.ok) {
        captureServerErrorDiagnostic("notion.page.session.reload", new Error(`status ${response.status}`), {
          spaceId,
          pageId,
        });
      }
    } catch (error) {
      captureServerErrorDiagnostic("notion.page.session.reload", error, { spaceId, pageId });
    }
  }));
}

export async function importNotionPagesBatch(
  env: Env,
  user: AuthUser,
  input: {
    readonly spaceId: string;
    readonly parentPageId?: string | null;
    readonly accessMode?: NotionMigrationAccessMode;
    readonly onDuplicate?: NotionMigrationConflictPolicy;
    readonly plannedNewPages?: number;
    readonly pages: readonly NotionMigrationPageInput[];
  },
): Promise<NotionMigrationBatchResponse> {
  if (!Array.isArray(input.pages) || input.pages.length === 0 || input.pages.length > NOTION_MIGRATION_BATCH_LIMIT) {
    throw new NotionMigrationError(
      "invalid_request",
      400,
      `pages must contain 1-${NOTION_MIGRATION_BATCH_LIMIT} items`,
    );
  }
  const result = await pageRepository(env).importNotionPages({
    requestId: crypto.randomUUID(),
    spaceId: input.spaceId,
    principal: { kind: "user", id: user.id, label: user.name || user.email },
    parentPageId: input.parentPageId ?? null,
    accessMode: input.accessMode ?? "open",
    onDuplicate: input.onDuplicate ?? "skip",
    plannedNewPages: input.plannedNewPages,
    pages: input.pages,
  });
  await reloadUpdatedNotionPages(env, input.spaceId, user, result.pages);
  return result;
}

export async function uploadNotionMigrationMedia(
  env: Env,
  user: AuthUser,
  input: {
    readonly spaceId: string;
    readonly sourceKey: string;
    readonly parentPageId?: string | null;
    readonly filename: string;
    readonly mimeType: string;
    readonly bytes: Uint8Array;
  },
) {
  const spaceId = input.spaceId.trim();
  const sourceKey = input.sourceKey.trim();
  if (!spaceId || !sourceKey) {
    throw new NotionMigrationError("invalid_request", 400, "spaceId and sourceKey are required");
  }
  // Fail closed at the owning page authority boundary before writing any blob to R2.
  await pageRepository(env).inspectNotionImportTarget({
    requestId: crypto.randomUUID(),
    spaceId,
    principal: { kind: "user", id: user.id, label: user.name || user.email },
    parentPageId: input.parentPageId ?? null,
  });

  const pageId = await notionMigratedPageId(spaceId, sourceKey);
  const stored = await storeNotionMigrationAttachment(env, {
    spaceId,
    pageId,
    actorUserId: user.id,
    bytes: input.bytes,
    mimeType: input.mimeType,
    filename: input.filename || "attachment",
  });
  return { ...stored, pageId };
}
