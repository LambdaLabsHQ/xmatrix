import {
  csvToMarkdownTable,
  mediaTypeForName,
  NOTION_MIGRATION_MAX_PAGES,
  notionMigratedPageId,
  parseNotionExportEntries,
  planNotionMigrationTree,
  rewriteNotionMarkdownLinks,
  utf8ByteLength,
  WEB_PROXY_ROUTES,
  type NotionDiscoveredItem,
  type NotionImportOAuthCompleteResponse,
  type NotionMigrationAccessMode,
  type NotionMigrationBatchResponse,
  type NotionMigrationConflictPolicy,
  type NotionMigrationPageInput,
  type NotionSyncPagesResponse,
  type SerializedSpace,
} from "@xmatrix/protocol";
import { xmatrixApiRequest } from "./query/api-client";
import { unpackNotionZipFiles, type UnpackedNotionExport } from "./notion-zip-reader";
import { readScopedStorage, writeScopedStorage } from "./user-space-local-state";

const EXPORT_BATCH_MAX_PAGES = 50;
const EXPORT_BATCH_MAX_BYTES = 1_500_000;
const API_SYNC_BATCH_SIZE = 3;

export interface NotionMigrationPrepareResponse {
  readonly space: SerializedSpace;
  readonly createdSpace: boolean;
  readonly existingPageCount: number;
  readonly alreadyImportedCount: number;
  readonly maxPages: number;
  readonly parentPageId: string | null;
  readonly parentDepth: number;
  readonly maxDepth: number;
}

export interface NotionDiscoverResponse {
  readonly workspaceName: string | null;
  readonly items: readonly NotionDiscoveredItem[];
  readonly hasMore: boolean;
  readonly nextCursor: string | null;
}

export type NotionSyncBatchResponse = NotionSyncPagesResponse;

export interface PendingNotionImportSession {
  readonly importSession: string;
  readonly workspaceId: string | null;
  readonly workspaceName: string | null;
  readonly savedAt: number;
}

const NOTION_IMPORT_SESSION_MAX_AGE_MS = 2 * 60 * 60_000;

function notionImportSessionKey(userId: string | null | undefined): string | null {
  return userId ? `xmatrix:user:${JSON.stringify(["notion-import-session", userId])}` : null;
}

export function savePendingNotionImportSession(
  userId: string | null | undefined,
  session: Omit<PendingNotionImportSession, "savedAt">,
): void {
  writeScopedStorage(
    notionImportSessionKey(userId),
    JSON.stringify({ ...session, savedAt: Date.now() }),
  );
}

export function readPendingNotionImportSession(
  userId: string | null | undefined,
): PendingNotionImportSession | null {
  const key = notionImportSessionKey(userId);
  const raw = readScopedStorage(key);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<PendingNotionImportSession>;
    if (
      typeof parsed.importSession !== "string"
      || !parsed.importSession.trim()
      || typeof parsed.savedAt !== "number"
      || Date.now() - parsed.savedAt > NOTION_IMPORT_SESSION_MAX_AGE_MS
    ) {
      writeScopedStorage(key, "");
      return null;
    }
    return {
      importSession: parsed.importSession,
      workspaceId: typeof parsed.workspaceId === "string" ? parsed.workspaceId : null,
      workspaceName: typeof parsed.workspaceName === "string" ? parsed.workspaceName : null,
      savedAt: parsed.savedAt,
    };
  } catch {
    writeScopedStorage(key, "");
    return null;
  }
}

export function clearPendingNotionImportSession(userId: string | null | undefined): void {
  writeScopedStorage(notionImportSessionKey(userId), "");
}

export function startNotionImportOAuth(input: {
  readonly token: string;
  readonly returnOrigin: string;
  readonly returnPath: string;
  readonly returnTo?: "desktop";
  readonly signal?: AbortSignal;
}): Promise<{ readonly url: string }> {
  return xmatrixApiRequest<{ url: string }>({
    url: WEB_PROXY_ROUTES.migrations_notion_oauth_start,
    token: input.token,
    method: "POST",
    signal: input.signal,
    body: {
      returnOrigin: input.returnOrigin,
      returnPath: input.returnPath,
      ...(input.returnTo ? { returnTo: input.returnTo } : {}),
    },
  });
}

export function completeNotionImportOAuth(input: {
  readonly token: string;
  readonly state: string;
  readonly code?: string;
  readonly error?: string;
  readonly signal?: AbortSignal;
}): Promise<NotionImportOAuthCompleteResponse> {
  return xmatrixApiRequest<NotionImportOAuthCompleteResponse>({
    url: WEB_PROXY_ROUTES.migrations_notion_oauth_complete,
    token: input.token,
    method: "POST",
    signal: input.signal,
    body: {
      state: input.state,
      ...(input.code ? { code: input.code } : {}),
      ...(input.error ? { error: input.error } : {}),
    },
  });
}

export interface NotionMigrationFailure {
  readonly key: string;
  readonly sourceKey?: string;
  readonly title: string;
  readonly error: string;
}

function createMigrationTracker(
  total: number,
  warnings: string[],
  failed: NotionMigrationFailure[],
  onProgress: (progress: NotionMigrationProgress) => void,
) {
  let state: NotionMigrationProgress = {
    phase: "preparing",
    detail: "Preparing target Space…",
    processed: 0,
    total,
    discoveredViaTraversal: 0,
    created: 0,
    updated: 0,
    skipped: 0,
    unchanged: 0,
    mediaUploaded: 0,
    warnings: [...warnings],
    failed: [...failed],
    targetSpace: null,
    createdSpace: false,
  };
  const emit = (patch: Partial<NotionMigrationProgress>): NotionMigrationProgress => {
    state = { ...state, ...patch, warnings: [...warnings], failed: [...failed] };
    onProgress(state);
    return state;
  };
  emit({});
  const finish = (
    verb: string,
    counts: { processed: number; total: number; created: number; updated: number; skipped: number; unchanged: number; mediaUploaded: number; discoveredViaTraversal?: number },
  ): NotionMigrationProgress =>
    emit({
      ...counts,
      phase: failed.length > 0 && counts.created + counts.updated + counts.skipped + counts.unchanged === 0 ? "error" : "done",
      detail: failed.length > 0
        ? `${verb} with ${failed.length} failed item(s)`
        : `${verb} ${counts.created} created, ${counts.updated} updated, ${counts.skipped + counts.unchanged} skipped/unchanged`,
    });
  return { emit, finish };
}

export interface NotionMigrationProgress {
  readonly phase: "preparing" | "discovering" | "uploading_media" | "importing" | "done" | "error";
  readonly detail: string;
  readonly processed: number;
  readonly total: number;
  readonly discoveredViaTraversal: number;
  readonly created: number;
  readonly updated: number;
  readonly skipped: number;
  readonly unchanged: number;
  readonly mediaUploaded: number;
  readonly warnings: readonly string[];
  readonly failed: readonly NotionMigrationFailure[];
  readonly targetSpace: SerializedSpace | null;
  readonly createdSpace: boolean;
}

export interface NotionMigrationTargetConfig {
  readonly mode: "new_space" | "existing_space";
  readonly spaceName?: string;
  readonly importKey: string;
  readonly spaceId?: string;
  readonly parentPageId?: string | null;
  readonly wrapInRootTitle?: string;
  readonly accessMode: NotionMigrationAccessMode;
  readonly onDuplicate: NotionMigrationConflictPolicy;
  /** Failed page sourceKeys from a prior attempt to repair (if still unmodified at revision 1) on Retry. */
  readonly repairSourceKeys?: ReadonlySet<string>;
}

export async function discoverAllNotionItems(input: {
  readonly token: string;
  readonly importSession?: string;
  readonly sourceSpaceId?: string;
  readonly notionToken?: string;
  readonly signal?: AbortSignal;
  readonly onPage?: (count: number) => void;
}): Promise<{ readonly workspaceName: string | null; readonly items: readonly NotionDiscoveredItem[] }> {
  const byId = new Map<string, NotionDiscoveredItem>();
  let workspaceName: string | null = null;
  let cursor: string | undefined;
  const seenCursors = new Set<string>();

  for (let page = 0; page < 50; page++) {
    if (input.signal?.aborted) throw new Error("Discovery cancelled");
    const result = await xmatrixApiRequest<NotionDiscoverResponse>({
      url: WEB_PROXY_ROUTES.migrations_notion_discover,
      token: input.token,
      method: "POST",
      signal: input.signal,
      body: {
        ...(input.importSession ? { importSession: input.importSession } : {}),
        ...(input.sourceSpaceId ? { sourceSpaceId: input.sourceSpaceId } : {}),
        ...(input.notionToken ? { notionToken: input.notionToken } : {}),
        ...(cursor ? { cursor } : {}),
      },
    });
    if (!workspaceName && result.workspaceName) workspaceName = result.workspaceName;
    for (const item of result.items) {
      if (!byId.has(item.id)) byId.set(item.id, item);
    }
    input.onPage?.(byId.size);
    if (!result.hasMore || !result.nextCursor || seenCursors.has(result.nextCursor) || byId.size >= NOTION_MIGRATION_MAX_PAGES) {
      break;
    }
    seenCursors.add(result.nextCursor);
    cursor = result.nextCursor;
  }

  return { workspaceName, items: [...byId.values()] };
}

async function prepareTarget(
  token: string,
  target: NotionMigrationTargetConfig,
  plannedTotalPages?: number,
  candidateSourceKeys?: readonly string[],
  signal?: AbortSignal,
): Promise<NotionMigrationPrepareResponse> {
  return xmatrixApiRequest<NotionMigrationPrepareResponse>({
    url: WEB_PROXY_ROUTES.migrations_notion_prepare,
    token,
    method: "POST",
    signal,
    body: {
      mode: target.mode,
      ...(target.mode === "new_space"
        ? { spaceName: target.spaceName, importKey: target.importKey }
        : { spaceId: target.spaceId, parentPageId: target.parentPageId ?? null }),
      ...(plannedTotalPages !== undefined ? { plannedTotalPages } : {}),
      ...(candidateSourceKeys?.length ? { candidateSourceKeys: candidateSourceKeys.slice(0, NOTION_MIGRATION_MAX_PAGES) } : {}),
    },
  });
}

async function uploadMediaBlob(input: {
  readonly token: string;
  readonly spaceId: string;
  readonly sourceKey: string;
  readonly parentPageId: string | null;
  readonly filename: string;
  readonly bytes: Uint8Array;
  readonly signal?: AbortSignal;
}): Promise<{ readonly url: string; readonly inlineImage: boolean }> {
  const mimeType = mediaTypeForName(input.filename) ?? "application/octet-stream";
  const params = new URLSearchParams({
    spaceId: input.spaceId,
    sourceKey: input.sourceKey,
    filename: input.filename,
  });
  if (input.parentPageId) params.set("parentPageId", input.parentPageId);
  return xmatrixApiRequest<{ url: string; inlineImage: boolean }>({
    url: `${WEB_PROXY_ROUTES.migrations_notion_media}?${params.toString()}`,
    token: input.token,
    method: "POST",
    headers: { "content-type": mimeType },
    rawBody: new Uint8Array(input.bytes),
    signal: input.signal,
  });
}

export async function previewNotionExportFiles(files: readonly File[]): Promise<{
  readonly unpacked: UnpackedNotionExport;
  readonly workspaceName: string;
  readonly pageCount: number;
  readonly databaseCount: number;
  readonly assetCount: number;
}> {
  const unpacked = await unpackNotionZipFiles(files);
  const fallbackName = files[0]?.name.replace(/\.zip$/iu, "").trim() || "Notion Workspace";
  const parsed = parseNotionExportEntries(unpacked.entries, fallbackName);
  const databaseCount = parsed.pages.filter((p) => p.sourceKind === "database").length;
  return {
    unpacked,
    workspaceName: parsed.workspaceName,
    pageCount: parsed.pages.length,
    databaseCount,
    assetCount: parsed.assetPaths.length,
  };
}

async function beginMigrationSession(input: {
  readonly token: string;
  readonly target: NotionMigrationTargetConfig;
  readonly itemKeys: readonly string[];
  readonly warnings: string[];
  readonly failed: NotionMigrationFailure[];
  readonly onProgress: (progress: NotionMigrationProgress) => void;
  readonly signal?: AbortSignal;
}) {
  const wrapTitle = input.target.wrapInRootTitle?.trim() || undefined;
  const wrapSourceKey = wrapTitle
    ? `notion-root:${input.target.parentPageId ?? "top"}:${wrapTitle.toLowerCase()}`
    : undefined;
  const candidateKeys = [...(wrapSourceKey ? [wrapSourceKey] : []), ...input.itemKeys];
  const tracker = createMigrationTracker(candidateKeys.length, input.warnings, input.failed, input.onProgress);
  const prepared = await prepareTarget(input.token, input.target, candidateKeys.length, candidateKeys, input.signal);
  tracker.emit({ targetSpace: prepared.space, createdSpace: prepared.createdSpace });
  return { wrapTitle, wrapSourceKey, tracker, prepared };
}

/**
 * Runs a full-Space migration from an unpacked Notion Markdown & CSV export.
 * Uploads referenced local attachments to Space R2, rewrites internal links to `page:<id>`,
 * and commits pages in bounded topological batches.
 */
export async function runNotionExportMigration(input: {
  readonly token: string;
  readonly unpacked: UnpackedNotionExport;
  readonly defaultWorkspaceName: string;
  readonly target: NotionMigrationTargetConfig;
  readonly onProgress: (progress: NotionMigrationProgress) => void;
  readonly signal?: AbortSignal;
}): Promise<NotionMigrationProgress> {
  const warnings = [...input.unpacked.warnings];
  const failed: NotionMigrationFailure[] = [];
  const parsed = parseNotionExportEntries(input.unpacked.entries, input.defaultWorkspaceName);
  if (parsed.pages.length === 0) {
    throw new Error("No Markdown or CSV pages were found in the Notion export");
  }

  const { wrapTitle, wrapSourceKey, tracker, prepared } = await beginMigrationSession({
    token: input.token,
    target: input.target,
    itemKeys: parsed.pages.map((p) => p.sourceKey),
    warnings,
    failed,
    onProgress: input.onProgress,
    signal: input.signal,
  });

  const plan = await planNotionMigrationTree(
    parsed.pages.map((p) => ({
      sourceKey: p.sourceKey,
      parentSourceKey: p.parentSourceKey,
      title: p.title,
      sourceKind: p.sourceKind,
    })),
    {
      spaceId: prepared.space.id,
      existingPageCount: prepared.existingPageCount - prepared.alreadyImportedCount,
      maxPages: prepared.maxPages,
      parentDepth: prepared.parentDepth,
      maxDepth: prepared.maxDepth,
      wrapInRootTitle: wrapTitle,
      wrapSourceKey,
    },
  );
  if (plan.cyclesBroken > 0) warnings.push(`Resolved ${plan.cyclesBroken} circular parent link(s) in export`);
  if (plan.depthClampedCount > 0) {
    warnings.push(`Flattened ${plan.depthClampedCount} deeply nested page(s) to fit the ${prepared.maxDepth}-level limit`);
  }

  const pageByKey = new Map(parsed.pages.map((p) => [p.sourceKey, p]));
  const pageIdByExportPath = new Map<string, string>();
  const pageIdByNotionId = new Map<string, string>();
  const titleByPageId = new Map<string, string>();
  const rowPageIdsByDatabaseKey = new Map<string, Map<string, string>>();

  for (const node of plan.nodes) {
    titleByPageId.set(node.pageId, node.title);
    const parsedPage = pageByKey.get(node.sourceKey);
    if (!parsedPage) continue;
    if (parsedPage.notionId) pageIdByNotionId.set(parsedPage.notionId, node.pageId);
    for (const alias of parsedPage.aliasPaths) pageIdByExportPath.set(alias, node.pageId);
    if (parsedPage.sourceKind === "database_row" && parsedPage.parentSourceKey) {
      let map = rowPageIdsByDatabaseKey.get(parsedPage.parentSourceKey);
      if (!map) {
        map = new Map();
        rowPageIdsByDatabaseKey.set(parsedPage.parentSourceKey, map);
      }
      map.set(parsedPage.title.toLowerCase(), node.pageId);
    }
  }

  // Case-insensitive lookup for binary assets in the unpacked ZIP.
  const binaryByLowerPath = new Map<string, { path: string; bytes: Uint8Array }>();
  for (const [path, bytes] of input.unpacked.binaryByPath) {
    binaryByLowerPath.set(path.toLowerCase(), { path, bytes });
  }

  // Prepare final Markdown bodies + upload referenced local attachments.
  const preparedPages: NotionMigrationPageInput[] = [];
  let mediaUploaded = 0;

  for (let i = 0; i < plan.nodes.length; i++) {
    if (input.signal?.aborted) throw new Error("Migration cancelled");
    const node = plan.nodes[i]!;
    const parsedPage = pageByKey.get(node.sourceKey);
    if (!parsedPage) {
      preparedPages.push({
        sourceKey: node.sourceKey,
        parentSourceKey: node.effectiveParentSourceKey,
        title: node.title,
        body: `Imported from Notion (${parsed.workspaceName}).`,
        sourceKind: node.sourceKind,
      });
      continue;
    }

    let rawMarkdown = parsedPage.rawBody;
    if (parsedPage.sourceKind === "database") {
      const table = csvToMarkdownTable(rawMarkdown, {
        rowPageIdByTitle: rowPageIdsByDatabaseKey.get(parsedPage.sourceKey),
      });
      rawMarkdown = table.markdown;
      if (table.truncated) {
        warnings.push(`Database "${parsedPage.title}" table preview shows 500 of ${table.rowCount} rows (all row pages are still imported as children)`);
      }
    }

    // First pass discovers referenced local assets.
    const firstPass = rewriteNotionMarkdownLinks(rawMarkdown, {
      currentPath: parsedPage.exportPath,
      pageIdByExportPath,
      pageIdByNotionId,
      titleByPageId,
    });

    const uploadedForPage = new Map<string, { url: string; inlineImage: boolean }>();
    let attachmentFailed = false;
    for (const assetPath of firstPass.referencedAssets) {
      const asset = binaryByLowerPath.get(assetPath.toLowerCase());
      if (!asset) continue;
      tracker.emit({
        phase: "uploading_media",
        detail: `Uploading attachment ${asset.path.split("/").at(-1) ?? asset.path}…`,
        mediaUploaded,
      });
      try {
        const uploaded = await uploadMediaBlob({
          token: input.token,
          spaceId: prepared.space.id,
          sourceKey: node.sourceKey,
          parentPageId: prepared.parentPageId,
          filename: asset.path.split("/").at(-1) ?? "attachment",
          bytes: asset.bytes,
          signal: input.signal,
        });
        uploadedForPage.set(assetPath.toLowerCase(), uploaded);
        mediaUploaded++;
      } catch (error) {
        attachmentFailed = true;
        const reason = error instanceof Error ? error.message : "upload error";
        warnings.push(`Page "${node.title}" attachment "${asset.path}" failed: ${reason}`);
        failed.push({
          key: `${node.sourceKey}:${asset.path}`,
          sourceKey: node.sourceKey,
          title: node.title,
          error: `Attachment "${asset.path}" failed: ${reason}`,
        });
      }
    }

    const finalPass = rewriteNotionMarkdownLinks(rawMarkdown, {
      currentPath: parsedPage.exportPath,
      pageIdByExportPath,
      pageIdByNotionId,
      titleByPageId,
      resolveAsset: (assetPath) => uploadedForPage.get(assetPath.toLowerCase()) ?? null,
    });

    preparedPages.push({
      sourceKey: node.sourceKey,
      parentSourceKey: node.effectiveParentSourceKey,
      title: node.title,
      body: finalPass.markdown,
      sourceKind: node.sourceKind,
      ...(attachmentFailed ? { preserveExisting: true } : {}),
      ...(!attachmentFailed && input.target.repairSourceKeys?.has(node.sourceKey) ? { repairUnmodified: true } : {}),
    });
  }

  // Commit in bounded topological batches (<= 50 pages & <= 1.5 MiB per request).
  const batches: NotionMigrationPageInput[][] = [];
  let currentBatch: NotionMigrationPageInput[] = [];
  let currentBytes = 0;
  for (const page of preparedPages) {
    const estBytes = utf8ByteLength(page.body) + utf8ByteLength(page.title) + 256;
    if (
      currentBatch.length >= EXPORT_BATCH_MAX_PAGES ||
      (currentBatch.length > 0 && currentBytes + estBytes > EXPORT_BATCH_MAX_BYTES)
    ) {
      batches.push(currentBatch);
      currentBatch = [];
      currentBytes = 0;
    }
    currentBatch.push(page);
    currentBytes += estBytes;
  }
  if (currentBatch.length > 0) batches.push(currentBatch);

  let processed = 0;
  let created = 0;
  let updated = 0;
  let skipped = 0;
  let unchanged = 0;

  for (let b = 0; b < batches.length; b++) {
    if (input.signal?.aborted) throw new Error("Migration cancelled");
    const batch = batches[b]!;
    tracker.emit({
      phase: "importing",
      detail: `Importing pages ${processed + 1}–${processed + batch.length} of ${preparedPages.length}…`,
      processed,
      total: preparedPages.length,
      created,
      updated,
      skipped,
      unchanged,
      mediaUploaded,
    });
    try {
      const res = await xmatrixApiRequest<NotionMigrationBatchResponse>({
        url: WEB_PROXY_ROUTES.migrations_notion_import_batch,
        token: input.token,
        method: "POST",
        signal: input.signal,
        body: {
          spaceId: prepared.space.id,
          parentPageId: prepared.parentPageId,
          accessMode: input.target.accessMode,
          onDuplicate: input.target.onDuplicate,
          ...(b === 0 ? { plannedNewPages: Math.max(0, preparedPages.length - prepared.alreadyImportedCount) } : {}),
          pages: batch,
        },
      });
      created += res.created;
      updated += res.updated;
      skipped += res.skipped;
      unchanged += res.unchanged;
    } catch (error) {
      const msg = error instanceof Error ? error.message : "Batch import failed";
      for (const item of batch) {
        failed.push({ key: item.sourceKey, sourceKey: item.sourceKey, title: item.title, error: msg });
      }
    }
    processed += batch.length;
  }

  return tracker.finish("Imported", {
    processed,
    total: preparedPages.length,
    created,
    updated,
    skipped,
    unchanged,
    mediaUploaded,
  });
}

/**
 * Runs a full-Space live Notion API migration with BFS traversal of `child_page`,
 * `child_database`, and paginated database rows so items omitted by `/v1/search` are still migrated.
 */
export async function runNotionApiMigration(input: {
  readonly token: string;
  readonly importSession?: string;
  readonly sourceSpaceId?: string;
  readonly notionToken?: string;
  readonly initialItems: readonly NotionDiscoveredItem[];
  readonly workspaceName: string | null;
  readonly target: NotionMigrationTargetConfig;
  readonly onProgress: (progress: NotionMigrationProgress) => void;
  readonly signal?: AbortSignal;
}): Promise<NotionMigrationProgress> {
  const warnings: string[] = [];
  const failed: NotionMigrationFailure[] = [];
  const { wrapTitle, wrapSourceKey, tracker, prepared } = await beginMigrationSession({
    token: input.token,
    target: input.target,
    itemKeys: input.initialItems.map((item) => `notion:${item.id}`),
    warnings,
    failed,
    onProgress: input.onProgress,
    signal: input.signal,
  });

  // If merging under a wrapper root page, create that container page first and attach top-level Notion items to it.
  let effectiveParentPageId = prepared.parentPageId;
  if (wrapTitle && wrapSourceKey) {
    await xmatrixApiRequest<NotionMigrationBatchResponse>({
      url: WEB_PROXY_ROUTES.migrations_notion_import_batch,
      token: input.token,
      method: "POST",
      signal: input.signal,
      body: {
        spaceId: prepared.space.id,
        parentPageId: prepared.parentPageId,
        accessMode: input.target.accessMode,
        onDuplicate: input.target.onDuplicate,
        pages: [{
          sourceKey: wrapSourceKey,
          parentSourceKey: null,
          title: wrapTitle,
          body: `Imported from Notion${input.workspaceName ? ` (${input.workspaceName})` : ""}.`,
          sourceKind: "folder",
        }],
      },
    });
    effectiveParentPageId = await notionMigratedPageId(prepared.space.id, wrapSourceKey);
  }

  // Order initial discovered items topologically (parents before children).
  const initialPlan = await planNotionMigrationTree(
    input.initialItems.map((item) => ({
      sourceKey: `notion:${item.id}`,
      parentSourceKey: item.parentId ? `notion:${item.parentId}` : null,
      title: item.title,
      sourceKind: item.kind,
    })),
    {
      spaceId: prepared.space.id,
      existingPageCount: prepared.existingPageCount - prepared.alreadyImportedCount,
      maxPages: prepared.maxPages,
      parentDepth: prepared.parentDepth + (wrapTitle ? 1 : 0),
      maxDepth: prepared.maxDepth,
    },
  );

  const itemMetaById = new Map<string, { notionId: string; kind: "page" | "database"; parentSourceKey: string | null; title: string }>();
  const queue: string[] = [];
  const enqueuedIds = new Set<string>();
  const knownNotionIds = new Set<string>();

  for (const node of initialPlan.nodes) {
    const notionId = node.sourceKey.slice("notion:".length);
    const raw = input.initialItems.find((i) => i.id === notionId);
    if (!raw) continue;
    itemMetaById.set(notionId, {
      notionId,
      kind: raw.kind,
      parentSourceKey: node.effectiveParentSourceKey,
      title: node.title,
    });
    queue.push(notionId);
    enqueuedIds.add(notionId);
    knownNotionIds.add(notionId);
  }

  let processed = 0;
  let created = 0;
  let updated = 0;
  let skipped = 0;
  let unchanged = 0;
  let mediaUploaded = 0;
  let discoveredViaTraversal = 0;
  const maxRemaining = Math.max(0, prepared.maxPages - prepared.existingPageCount + prepared.alreadyImportedCount);

  for (let cursor = 0; cursor < queue.length; ) {
    if (input.signal?.aborted) throw new Error("Migration cancelled");
    const sliceIds = queue.slice(cursor, cursor + API_SYNC_BATCH_SIZE);
    cursor += sliceIds.length;
    const batchItems = sliceIds
      .map((id) => itemMetaById.get(id))
      .filter((entry): entry is NonNullable<typeof entry> => Boolean(entry));
    if (batchItems.length === 0) continue;

    tracker.emit({
      phase: "importing",
      detail: `Syncing ${batchItems[0]!.title} (${processed + 1} / ${queue.length})…`,
      processed,
      total: queue.length,
      discoveredViaTraversal,
      created,
      updated,
      skipped,
      unchanged,
      mediaUploaded,
    });

    try {
      const res = await xmatrixApiRequest<NotionSyncBatchResponse>({
        url: WEB_PROXY_ROUTES.migrations_notion_sync_pages,
        token: input.token,
        method: "POST",
        signal: input.signal,
        body: {
          targetSpaceId: prepared.space.id,
          ...(input.importSession ? { importSession: input.importSession } : {}),
          ...(input.sourceSpaceId ? { sourceSpaceId: input.sourceSpaceId } : {}),
          ...(input.notionToken ? { notionToken: input.notionToken } : {}),
          parentPageId: effectiveParentPageId,
          accessMode: input.target.accessMode,
          onDuplicate: input.target.onDuplicate,
          knownNotionIds: [...knownNotionIds].slice(0, NOTION_MIGRATION_MAX_PAGES),
          items: batchItems.map((entry) => ({
            notionId: entry.notionId,
            kind: entry.kind,
            parentSourceKey: entry.parentSourceKey,
            titleHint: entry.title,
            ...(input.target.repairSourceKeys?.has(`notion:${entry.notionId}`) ? { repairUnmodified: true } : {}),
          })),
        },
      });

      created += res.created;
      updated += res.updated;
      skipped += res.skipped;
      unchanged += res.unchanged;
      mediaUploaded += res.mediaUploaded;
      warnings.push(...res.warnings);
      for (const f of res.failed) {
        failed.push({ key: `notion:${f.notionId}`, sourceKey: `notion:${f.notionId}`, title: f.title, error: f.error });
      }

      // Enqueue any child pages, child databases, or database rows discovered during traversal!
      for (const child of res.discoveredChildren) {
        knownNotionIds.add(child.id);
        if (enqueuedIds.has(child.id)) continue;
        if (queue.length >= maxRemaining) {
          warnings.push(`Reached Space ${prepared.maxPages}-page ceiling; omitted additional discovered child "${child.title}"`);
          continue;
        }
        enqueuedIds.add(child.id);
        discoveredViaTraversal++;
        itemMetaById.set(child.id, {
          notionId: child.id,
          kind: child.kind,
          parentSourceKey: `notion:${child.parentId}`,
          title: child.title,
        });
        queue.push(child.id);
      }
    } catch (error) {
      const msg = error instanceof Error ? error.message : "Sync batch failed";
      for (const entry of batchItems) {
        failed.push({ key: `notion:${entry.notionId}`, sourceKey: `notion:${entry.notionId}`, title: entry.title, error: msg });
      }
    }

    processed += batchItems.length;
  }

  return tracker.finish("Synced", {
    processed,
    total: queue.length,
    discoveredViaTraversal,
    created,
    updated,
    skipped,
    unchanged,
    mediaUploaded,
  });
}
