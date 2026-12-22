import * as mbt from "#mbt/connectors_and_product_core";
import { ControlError, PageControlError, PostgresPageRepository } from "@xmatrix/db";
import {
  isPlainRecord, NOTION_MIGRATION_BATCH_LIMIT, normalizeNotionId, notionBlocksToMarkdown,
  notionDatabaseToMarkdown, notionMigratedPageId, notionMigrationSpaceId, notionObjectTitle,
  notionPagePropertiesToMarkdown, safeNotionPageTitle,
  type NotionApiBlock, type NotionDiscoveredChild, type NotionDiscoveredItem,
  type NotionMigrationAccessMode, type NotionMigrationBatchResponse, type NotionMigrationConflictPolicy,
  type NotionMigrationPageInput, type NotionSyncPagesResponse,
} from "@xmatrix/protocol";
import type { AuthUser } from "./auth";
import { connectionCredentials } from "./connectors/connection-credentials";
import { connectorCredentialRepository } from "./connectors/credentials";
import { providerJson, ProviderRequestError } from "./connectors/http";
import { productCommandId } from "./index-shared";
import { shieldJson, unshieldValue } from "./mbt-json";
import { callWithNotionRetry, downloadNotionHostedMedia, NotionMigrationError, storeNotionMigrationAttachment } from "./notion-migration-media";
import { unsealNotionImportSession } from "./notion-migration-oauth";
import { pageRepositoryOptions } from "./page-blocks-flag";
import { pageDatabaseOptions, sessionCall, sessionPrincipal } from "./page-session-client";
import { createPostgresAuthorityDatabase } from "./postgres-authority-fleet";
import { captureServerErrorDiagnostic } from "./server-error-diagnostic";
import { createSpace, getSpace } from "./spaces";
import type { Env } from "./types";

const NOTION_VERSION = "2022-06-28", MAX_SYNC_ITEMS = 5, MAX_BLOCK_CALLS = 40, MAX_BLOCK_DEPTH = 8, MAX_DB_PAGES = 20;
export { NotionMigrationError };
const notionJson = (url: URL | string, init: Parameters<typeof providerJson>[1]) => callWithNotionRetry(() => providerJson(url, init));
const rec = (value: unknown): Record<string, unknown> => (isPlainRecord(value) ? value : {});
const pageRepository = (env: Env) => new PostgresPageRepository(
  createPostgresAuthorityDatabase(env, { ...pageDatabaseOptions, applicationName: "xmatrix-notion-migration", statementTimeoutMs: 20_000, transactionTimeoutMs: 45_000 }),
  pageRepositoryOptions(env),
);

async function resolveNotionHeaders(env: Env, user: AuthUser, input: { readonly importSession?: string; readonly sourceSpaceId?: string; readonly notionToken?: string }) {
  const plan = JSON.parse(mbt.notionResolveTokenPlanJson(
    typeof input.importSession === "string" ? input.importSession : "",
    typeof input.sourceSpaceId === "string" ? input.sourceSpaceId : "",
    typeof input.notionToken === "string" ? input.notionToken : "",
  )) as { ok: boolean; mode?: "session" | "space" | "direct"; value?: string; error?: string };
  if (!plan.ok) throw new NotionMigrationError("notion_credentials_required", 400, plan.error!);
  if (plan.mode === "session") {
    const session = await unsealNotionImportSession(env, plan.value!, user.id);
    return { headers: { authorization: `Bearer ${session.accessToken}`, "notion-version": NOTION_VERSION }, workspaceName: session.workspaceName };
  }
  if (plan.mode === "space") {
    await connectorCredentialRepository(env).authorizeAdmin({ requestId: crypto.randomUUID(), spaceId: plan.value!, actorUserId: user.id });
    const creds = await connectionCredentials(env, plan.value!, "notion");
    const token = typeof creds.integrationToken === "string" ? creds.integrationToken.trim() : "";
    if (!token) throw new NotionMigrationError("notion_not_connected", 409, "Connect Notion in the source Space first");
    return { headers: { authorization: `Bearer ${token}`, "notion-version": NOTION_VERSION }, workspaceName: null };
  }
  return { headers: { authorization: `Bearer ${plan.value!}`, "notion-version": NOTION_VERSION }, workspaceName: null };
}

export interface PrepareNotionMigrationInput {
  readonly mode: "new_space" | "existing_space"; readonly spaceName?: string; readonly importKey?: string;
  readonly spaceId?: string; readonly parentPageId?: string | null; readonly plannedTotalPages?: number; readonly candidateSourceKeys?: readonly string[];
}

function assertPlannedBudget(inspection: { existingPageCount: number; alreadyImportedCount: number; maxPages: number }, plannedTotalPages: number | undefined): void {
  const res = JSON.parse(mbt.notionCheckPlannedBudgetJson(inspection.existingPageCount, inspection.alreadyImportedCount, inspection.maxPages, plannedTotalPages !== undefined, plannedTotalPages ?? 0)) as { ok: boolean; estimatedNew?: number; error?: string };
  if (!res.ok) throw new PageControlError("page_limit_exceeded", 409, res.error!, { existingPageCount: inspection.existingPageCount, alreadyImportedCount: inspection.alreadyImportedCount, requestedNewPages: res.estimatedNew!, maxPages: inspection.maxPages });
}

export async function prepareNotionMigration(env: Env, request: Request, user: AuthUser, input: PrepareNotionMigrationInput) {
  const v = JSON.parse(mbt.notionValidatePrepareInputJson(input.mode, input.spaceName ?? "", input.importKey ?? "", input.spaceId ?? "")) as { ok: boolean; mode?: "new_space" | "existing_space"; spaceName?: string; importKey?: string; spaceId?: string; error?: string };
  if (!v.ok) throw new NotionMigrationError("invalid_request", 400, v.error!);
  const principal = { kind: "user" as const, id: user.id, label: user.name || user.email }, pages = pageRepository(env);
  if (v.mode === "existing_space") {
    const space = await getSpace(env, { spaceId: v.spaceId!, principal: { kind: "user", id: user.id } });
    const inspection = await pages.inspectNotionImportTarget({ requestId: crypto.randomUUID(), spaceId: v.spaceId!, principal, parentPageId: input.parentPageId ?? null, candidateSourceKeys: input.candidateSourceKeys });
    assertPlannedBudget(inspection, input.plannedTotalPages);
    return { space, createdSpace: false, ...inspection };
  }
  const spaceId = v.importKey ? await notionMigrationSpaceId(user.id, v.importKey) : crypto.randomUUID();
  const readOwned = async (): Promise<Record<string, unknown> | null> => {
    try { const ex = await getSpace(env, { spaceId, principal: { kind: "user", id: user.id } }); return ex && ex.ownerId === user.id ? ex : null; }
    catch (e) { if (e instanceof ControlError && (e.status === 404 || e.status === 403)) return null; throw e; }
  };
  let space = v.importKey ? await readOwned() : null, createdSpace = false;
  if (!space) {
    try { await createSpace(env, { commandId: productCommandId(request, "notion-migrate-space", spaceId), spaceId, ownerUserId: user.id, name: v.spaceName! }); createdSpace = true; }
    catch (e) { if (v.importKey && e instanceof ControlError && e.status === 409) { space = await readOwned(); if (!space) throw e; } else throw e; }
    space ??= await getSpace(env, { spaceId, principal: { kind: "user", id: user.id } });
  }
  const inspection = await pages.inspectNotionImportTarget({ requestId: crypto.randomUUID(), spaceId, principal, parentPageId: null, candidateSourceKeys: input.candidateSourceKeys });
  assertPlannedBudget(inspection, input.plannedTotalPages);
  return { space, createdSpace, ...inspection };
}

export async function discoverNotionWorkspace(env: Env, user: AuthUser, input: { readonly importSession?: string; readonly sourceSpaceId?: string; readonly notionToken?: string; readonly cursor?: string }): Promise<{ readonly workspaceName: string | null; readonly items: readonly NotionDiscoveredItem[]; readonly hasMore: boolean; readonly nextCursor: string | null }> {
  const { headers, workspaceName } = await resolveNotionHeaders(env, user, input);
  const me = input.cursor ? {} : await notionJson("https://api.notion.com/v1/users/me", { headers });
  const search = await notionJson("https://api.notion.com/v1/search", { method: "POST", headers, json: { page_size: 100, ...(typeof input.cursor === "string" && input.cursor.trim() ? { start_cursor: input.cursor.trim() } : {}) } });
  const titles = (Array.isArray(search.results) ? search.results : []).map(raw => notionObjectTitle(rec(raw)));
  const sMe = shieldJson(me), sSearch = shieldJson(search), sTitles = shieldJson(titles);
  return unshieldValue(JSON.parse(mbt.notionParseDiscoveredWorkspaceJson(Boolean(input.cursor), sMe.json, workspaceName ?? "", sSearch.json, sTitles.json)), sMe.shielded || sSearch.shielded || sTitles.shielded);
}

async function fetchNotionBlockTree(blockId: string, headers: Record<string, string>, budget: { calls: number; truncated: boolean }, depth: number, visited: Set<string>): Promise<NotionApiBlock[]> {
  if (depth > MAX_BLOCK_DEPTH || budget.calls >= MAX_BLOCK_CALLS || visited.has(blockId)) { if (depth > MAX_BLOCK_DEPTH || budget.calls >= MAX_BLOCK_CALLS) budget.truncated = true; return []; }
  visited.add(blockId);
  const collected: NotionApiBlock[] = [], cursors = new Set<string>();
  let cursor: string | undefined;
  do {
    if (budget.calls >= MAX_BLOCK_CALLS) { budget.truncated = true; break; }
    budget.calls++;
    const url = new URL(`https://api.notion.com/v1/blocks/${blockId}/children`);
    url.searchParams.set("page_size", "100");
    if (cursor) url.searchParams.set("start_cursor", cursor);
    const result = await notionJson(url, { headers });
    for (const raw of Array.isArray(result.results) ? result.results : []) {
      const block = rec(raw) as NotionApiBlock;
      if (block.archived === true || block.in_trash === true) continue;
      const id = normalizeNotionId(typeof block.id === "string" ? block.id : "");
      const children = mbt.notionBlockNeedsChildren(typeof block.type === "string" ? block.type : "", block.has_children === true, id ?? "") ? await fetchNotionBlockTree(id!, headers, budget, depth + 1, visited) : undefined;
      collected.push(children ? { ...block, children } : block);
    }
    const next = result.has_more === true && typeof result.next_cursor === "string" ? result.next_cursor : "";
    if (!next || cursors.has(next)) break;
    cursors.add(next); cursor = next;
  } while (cursor);
  return collected;
}

export interface SyncNotionPagesInput {
  readonly targetSpaceId: string; readonly importSession?: string; readonly sourceSpaceId?: string; readonly notionToken?: string;
  readonly parentPageId?: string | null; readonly accessMode?: NotionMigrationAccessMode; readonly onDuplicate?: NotionMigrationConflictPolicy;
  readonly plannedNewPages?: number; readonly knownNotionIds?: readonly string[];
  readonly items: readonly { readonly notionId: string; readonly kind: "page" | "database"; readonly parentSourceKey: string | null; readonly titleHint?: string; readonly repairUnmodified?: boolean }[];
}
export type SyncNotionPagesResponse = NotionSyncPagesResponse;

export async function syncNotionPagesBatch(env: Env, user: AuthUser, input: SyncNotionPagesInput): Promise<SyncNotionPagesResponse> {
  const v = JSON.parse(mbt.notionValidateSyncInputJson(typeof input.targetSpaceId === "string" ? input.targetSpaceId : "", Array.isArray(input.items) ? input.items.length : 0, MAX_SYNC_ITEMS)) as { ok: boolean; targetSpaceId?: string; error?: string };
  if (!v.ok) throw new NotionMigrationError("invalid_request", 400, v.error!);
  const targetSpaceId = v.targetSpaceId!, { headers } = await resolveNotionHeaders(env, user, input);
  const principal = { kind: "user" as const, id: user.id, label: user.name || user.email }, pageIdByNotionId = new Map<string, string>();
  const ensureMapped = async (rawId: string): Promise<string | null> => {
    const n = normalizeNotionId(rawId);
    if (!n) return null;
    if (!pageIdByNotionId.has(n)) pageIdByNotionId.set(n, await notionMigratedPageId(targetSpaceId, `notion:${n}`));
    return pageIdByNotionId.get(n)!;
  };
  for (const id of (input.knownNotionIds ?? []).slice(0, 5_000)) await ensureMapped(id);
  for (const item of input.items) await ensureMapped(item.notionId);
  const readyPages: NotionMigrationPageInput[] = [], discoveredChildren: NotionDiscoveredChild[] = [], warnings: string[] = [];
  const failed: Array<{ notionId: string; title: string; error: string }> = [], discoveredSeen = new Set<string>();
  let mediaUploaded = 0;
  const recordChild = (c: NotionDiscoveredChild) => { if (!discoveredSeen.has(c.id)) { discoveredSeen.add(c.id); discoveredChildren.push(c); } };
  for (const item of input.items) {
    const notionId = normalizeNotionId(item.notionId), fallbackTitle = safeNotionPageTitle(item.titleHint, "Untitled");
    if (!notionId) { failed.push({ notionId: String(item.notionId ?? ""), title: fallbackTitle, error: "Invalid Notion ID" }); continue; }
    const targetPageId = (await ensureMapped(notionId))!;
    try {
      if (item.kind === "database") {
        const database = await notionJson(`https://api.notion.com/v1/databases/${notionId}`, { headers });
        if (database.archived === true || database.in_trash === true) { warnings.push(`Skipped archived Notion database: ${fallbackTitle}`); continue; }
        const title = notionObjectTitle(database), rows: Record<string, unknown>[] = [], seenCursors = new Set<string>();
        let rowCursor: string | undefined, queryCalls = 0;
        do {
          if (queryCalls >= MAX_DB_PAGES) { warnings.push(`Database "${title}" exceeded ${MAX_DB_PAGES * 100} rows; remaining rows omitted`); break; }
          queryCalls++;
          const query = await notionJson(`https://api.notion.com/v1/databases/${notionId}/query`, { method: "POST", headers, json: { page_size: 100, ...(rowCursor ? { start_cursor: rowCursor } : {}) } });
          for (const rawRow of Array.isArray(query.results) ? query.results : []) {
            const rowObj = rec(rawRow);
            if (rowObj.archived === true || rowObj.in_trash === true) continue;
            rows.push(rowObj);
            const rowId = normalizeNotionId(typeof rowObj.id === "string" ? rowObj.id : "");
            if (rowId) { await ensureMapped(rowId); recordChild({ id: rowId, kind: "page", title: notionObjectTitle(rowObj), parentId: notionId }); }
          }
          const next = query.has_more === true && typeof query.next_cursor === "string" ? query.next_cursor : "";
          if (!next || seenCursors.has(next)) break;
          seenCursors.add(next); rowCursor = next;
        } while (rowCursor);
        readyPages.push({ sourceKey: `notion:${notionId}`, parentSourceKey: item.parentSourceKey, title, body: notionDatabaseToMarkdown(database, rows, pageIdByNotionId), sourceKind: "database" });
        continue;
      }
      const pageObj = await notionJson(`https://api.notion.com/v1/pages/${notionId}`, { headers });
      if (pageObj.archived === true || pageObj.in_trash === true) { warnings.push(`Skipped archived Notion page: ${fallbackTitle}`); continue; }
      const title = notionObjectTitle(pageObj), budget = { calls: 0, truncated: false }, blocks = await fetchNotionBlockTree(notionId, headers, budget, 0, new Set());
      if (budget.truncated) warnings.push(`Page "${title}" was truncated at the block recursion/request ceiling`);
      const firstPass = notionBlocksToMarkdown(blocks, { pageIdByNotionId, parentNotionId: notionId });
      let addedNew = false;
      for (const child of firstPass.discoveredChildren) { if (!pageIdByNotionId.has(child.id)) { await ensureMapped(child.id); addedNew = true; } recordChild(child); }
      const rendered = addedNew ? notionBlocksToMarkdown(blocks, { pageIdByNotionId, parentNotionId: notionId }) : firstPass;
      let body = rendered.markdown, attachmentFailed = false;
      for (const media of rendered.mediaRefs) {
        const label = media.caption || media.filename;
        if (media.sourceType === "file") {
          try {
            const dl = await downloadNotionHostedMedia(media.url);
            const stored = await storeNotionMigrationAttachment(env, { spaceId: targetSpaceId, pageId: targetPageId, actorUserId: user.id, bytes: dl.bytes, mimeType: dl.mimeType, filename: media.filename });
            mediaUploaded++;
            body = body.replace(media.placeholder, mbt.notionFormatMediaReplacement(media.kind, "file", label, stored.url, stored.inlineImage, media.filename, false));
          } catch (e) {
            attachmentFailed = true;
            const reason = e instanceof Error ? e.message : "download failed";
            warnings.push(`Page "${title}" attachment "${media.filename}" failed: ${reason}`);
            failed.push({ notionId, title, error: `Attachment "${media.filename}" failed: ${reason}` });
            body = body.replace(media.placeholder, mbt.notionFormatMediaReplacement(media.kind, "file", label, "", false, media.filename, true));
          }
        } else body = body.replace(media.placeholder, mbt.notionFormatMediaReplacement(media.kind, media.sourceType, label, media.url, false, media.filename, false));
      }
      readyPages.push({
        sourceKey: `notion:${notionId}`, parentSourceKey: item.parentSourceKey, title, sourceKind: "page",
        body: [notionPagePropertiesToMarkdown(pageObj, pageIdByNotionId), body].filter(Boolean).join("\n\n"),
        ...(attachmentFailed ? { preserveExisting: true } : {}), ...(!attachmentFailed && item.repairUnmodified ? { repairUnmodified: true } : {}),
      });
    } catch (e) {
      failed.push({ notionId, title: fallbackTitle, error: mbt.notionClassifySyncError(e instanceof ProviderRequestError, e instanceof ProviderRequestError ? e.status : 0, e instanceof Error ? e.message : "") });
    }
  }
  if (readyPages.length === 0) return { spaceId: targetSpaceId, created: 0, updated: 0, skipped: 0, unchanged: 0, pages: [], discoveredChildren, mediaUploaded, warnings, failed };
  const batchResult = await pageRepository(env).importNotionPages({ requestId: crypto.randomUUID(), spaceId: targetSpaceId, principal, parentPageId: input.parentPageId ?? null, accessMode: input.accessMode ?? "open", onDuplicate: input.onDuplicate ?? "skip", plannedNewPages: input.plannedNewPages, pages: readyPages });
  await reloadUpdatedNotionPages(env, targetSpaceId, user, batchResult.pages);
  return { ...batchResult, discoveredChildren, mediaUploaded, warnings, failed };
}

async function reloadUpdatedNotionPages(env: Env, spaceId: string, user: AuthUser, pages: readonly { pageId?: string | null; action?: string }[]): Promise<void> {
  if (!env.RELAY_PAGE_SESSION) return;
  const updatedIds = JSON.parse(mbt.notionExtractReloadPageIdsJson(JSON.stringify(pages))) as string[];
  if (!updatedIds.length) return;
  const principal = sessionPrincipal(user);
  await Promise.all(updatedIds.map(async pageId => {
    try { const r = await sessionCall(env, spaceId, pageId, "/internal/reload", { principal }); if (!r.ok) captureServerErrorDiagnostic("notion.page.session.reload", new Error(`status ${r.status}`), { spaceId, pageId }); }
    catch (e) { captureServerErrorDiagnostic("notion.page.session.reload", e, { spaceId, pageId }); }
  }));
}

export async function importNotionPagesBatch(env: Env, user: AuthUser, input: {
  readonly spaceId: string; readonly parentPageId?: string | null; readonly accessMode?: NotionMigrationAccessMode;
  readonly onDuplicate?: NotionMigrationConflictPolicy; readonly plannedNewPages?: number; readonly pages: readonly NotionMigrationPageInput[];
}): Promise<NotionMigrationBatchResponse> {
  if (!Array.isArray(input.pages) || input.pages.length === 0 || input.pages.length > NOTION_MIGRATION_BATCH_LIMIT) throw new NotionMigrationError("invalid_request", 400, `pages must contain 1-${NOTION_MIGRATION_BATCH_LIMIT} items`);
  const result = await pageRepository(env).importNotionPages({ requestId: crypto.randomUUID(), spaceId: input.spaceId, principal: { kind: "user", id: user.id, label: user.name || user.email }, parentPageId: input.parentPageId ?? null, accessMode: input.accessMode ?? "open", onDuplicate: input.onDuplicate ?? "skip", plannedNewPages: input.plannedNewPages, pages: input.pages });
  await reloadUpdatedNotionPages(env, input.spaceId, user, result.pages);
  return result;
}

export async function uploadNotionMigrationMedia(env: Env, user: AuthUser, input: { readonly spaceId: string; readonly sourceKey: string; readonly parentPageId?: string | null; readonly filename: string; readonly mimeType: string; readonly bytes: Uint8Array }) {
  const spaceId = input.spaceId.trim(), sourceKey = input.sourceKey.trim();
  if (!spaceId || !sourceKey) throw new NotionMigrationError("invalid_request", 400, "spaceId and sourceKey are required");
  await pageRepository(env).inspectNotionImportTarget({ requestId: crypto.randomUUID(), spaceId, principal: { kind: "user", id: user.id, label: user.name || user.email }, parentPageId: input.parentPageId ?? null });
  const pageId = await notionMigratedPageId(spaceId, sourceKey);
  return { ...await storeNotionMigrationAttachment(env, { spaceId, pageId, actorUserId: user.id, bytes: input.bytes, mimeType: input.mimeType, filename: input.filename || "attachment" }), pageId };
}
