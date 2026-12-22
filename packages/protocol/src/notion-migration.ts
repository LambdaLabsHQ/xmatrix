import {
  cleanNotionExportMarkdown as mbtCleanNotionExportMarkdown,
  csvToMarkdownTable as mbtCsvToMarkdownTable,
  extractNotionIdFromUrl as mbtExtractNotionIdFromUrl,
  normalizeNotionId as mbtNormalizeNotionId,
  normalizeNotionPosixPath as mbtNormalizeNotionPosixPath,
  notionMigratedPageSeed,
  notionMigrationSpaceSeed,
  parseCsvRows as mbtParseCsvRows,
  parseNotionExportEntries as mbtParseNotionExportEntries,
  planNotionMigrationTreeSync,
  rewriteNotionMarkdownLinksCore,
  safeNotionPageTitle as mbtSafeNotionPageTitle,
  stripNotionIdSuffix as mbtStripNotionIdSuffix,
} from "#mbt/notion";
import { tailNotionSpliceAssetRewrites } from "#mbt/protocol_tail";
import { deterministicUuid } from "./hex.js";

/**
 * Pure, deterministic core for Notion full-Space migration (backed by `#mbt/notion`):
 * - deterministic UUIDv5-shaped page IDs for idempotency & forward link resolution
 * - topological tree planning with cycle breaking, orphan promotion, depth clamping & page budget checks
 * - Notion Markdown & CSV export parsing, link rewriting (`page:<id>`), and local attachment indexing
 */

export const NOTION_MIGRATION_MAX_PAGES = 5_000;
export const NOTION_MIGRATION_MAX_DEPTH = 64;
export const NOTION_MIGRATION_BATCH_LIMIT = 100;

export type NotionMigrationConflictPolicy = "skip" | "update";
export type NotionMigrationAccessMode = "open" | "restricted";
export type NotionMigrationSourceKind = "page" | "database" | "database_row" | "folder";

export interface NotionMigrationPageInput {
  readonly sourceKey: string;
  readonly parentSourceKey: string | null;
  readonly title: string;
  readonly body: string;
  readonly sourceKind?: NotionMigrationSourceKind;
  /** When true, keep an already-imported page's body & revision untouched even under `onDuplicate: "update"`. */
  readonly preserveExisting?: boolean;
  /** When true on a retry, repair an already-imported page under `onDuplicate: "skip"` only if it is still at revision 1 (unmodified by humans). */
  readonly repairUnmodified?: boolean;
}

export interface NotionMigrationBatchPageResult {
  readonly sourceKey: string;
  readonly pageId: string;
  readonly parentPageId: string | null;
  readonly title: string;
  readonly status: "created" | "updated" | "skipped" | "unchanged";
  readonly headRevision: number;
}

export interface NotionMigrationBatchResponse {
  readonly spaceId: string;
  readonly created: number;
  readonly updated: number;
  readonly skipped: number;
  readonly unchanged: number;
  readonly pages: readonly NotionMigrationBatchPageResult[];
}

export interface NotionSyncDiscoveredChild {
  readonly id: string;
  readonly kind: "page" | "database";
  readonly title: string;
  readonly parentId: string;
}

export interface NotionSyncPagesResponse extends NotionMigrationBatchResponse {
  readonly discoveredChildren: readonly NotionSyncDiscoveredChild[];
  readonly mediaUploaded: number;
  readonly warnings: readonly string[];
  readonly failed: readonly { readonly notionId: string; readonly title: string; readonly error: string }[];
}

export interface NotionDiscoveredItem {
  readonly id: string;
  readonly kind: "page" | "database";
  readonly title: string;
  readonly parentKind: "workspace" | "page" | "database" | "block" | "unknown";
  readonly parentId: string | null;
  readonly url: string | null;
  readonly lastEditedTime: string | null;
}

export type NotionImportOAuthCompleteResponse =
  | { readonly cancelled: true; readonly redirect: string }
  | {
    readonly cancelled: false;
    readonly importSession: string;
    readonly workspaceId: string | null;
    readonly workspaceName: string | null;
    readonly redirect: string;
  };

export interface NotionMigrationTreeNode {
  readonly sourceKey: string;
  readonly parentSourceKey: string | null;
  readonly title: string;
  readonly sourceKind?: NotionMigrationSourceKind;
}

export interface PlannedNotionMigrationNode extends NotionMigrationTreeNode {
  readonly pageId: string;
  readonly effectiveParentSourceKey: string | null;
  readonly depth: number;
  readonly clampedFromDepth?: number;
}

export interface NotionMigrationTreePlan {
  readonly nodes: readonly PlannedNotionMigrationNode[];
  readonly pageIdBySourceKey: ReadonlyMap<string, string>;
  readonly cyclesBroken: number;
  readonly depthClampedCount: number;
  readonly remainingBudget: number;
  readonly exceedsPageLimit: boolean;
}

export interface NotionLinkRewriteContext {
  /** Normalized POSIX path of the current page inside the export (or empty for API pages). */
  readonly currentPath: string;
  /** Map from normalized export file path (lowercase) → target xMatrix `pageId`. */
  readonly pageIdByExportPath: ReadonlyMap<string, string>;
  /** Map from canonical Notion UUID (lowercase dashed) → target xMatrix `pageId`. */
  readonly pageIdByNotionId: ReadonlyMap<string, string>;
  /** Map from target xMatrix `pageId` → target page title. */
  readonly titleByPageId?: ReadonlyMap<string, string>;
  /** Resolves a local export asset path (normalized POSIX) to a rewritten URL + kind. */
  readonly resolveAsset?: (normalizedAssetPath: string, altOrLabel: string) => {
    readonly url: string;
    readonly inlineImage: boolean;
  } | null;
}

export interface NotionExportFileEntry {
  /** Relative POSIX path inside the Notion export (e.g. `Workspace/Roadmap abc123...md`). */
  readonly path: string;
  /** UTF-8 text content for `.md`/`.csv` files; undefined for binary attachments. */
  readonly text?: string;
}

export interface ParsedNotionExportPage {
  readonly sourceKey: string;
  readonly notionId: string | null;
  readonly parentSourceKey: string | null;
  readonly exportPath: string;
  readonly title: string;
  readonly rawBody: string;
  readonly sourceKind: NotionMigrationSourceKind;
  /** Alias export paths (lowercase) that also resolve to this page (e.g. `_all.csv` / `.csv` pair). */
  readonly aliasPaths: readonly string[];
}

export interface ParsedNotionExport {
  readonly workspaceName: string;
  readonly pages: readonly ParsedNotionExportPage[];
  readonly assetPaths: readonly string[];
}

export function mapToKvArray(map?: ReadonlyMap<string, string>): { readonly key: string; readonly value: string }[] {
  if (!map || map.size === 0) return [];
  const out: { readonly key: string; readonly value: string }[] = [];
  for (const [key, value] of map) out.push({ key, value });
  return out;
}

/** Normalizes a 32-hex Notion ID (with or without dashes) into canonical dashed lowercase UUID. */
export function normalizeNotionId(raw: string): string | null {
  return mbtNormalizeNotionId(raw) ?? null;
}

/**
 * Extracts a Notion UUID from a `notion.so` / `notion.site` URL if present.
 * @testonly
 */
export function extractNotionIdFromUrl(url: string): string | null {
  return mbtExtractNotionIdFromUrl(url) ?? null;
}

/** Deterministic RFC 4122 UUIDv5-shaped page ID for `(spaceId, sourceKey)`. Matches `PAGE_ID`. */
export function notionMigratedPageId(spaceId: string, sourceKey: string): Promise<string> {
  return deterministicUuid(notionMigratedPageSeed(spaceId, sourceKey));
}

/** Deterministic RFC 4122 UUIDv5 Space ID for idempotent new-Space Notion migrations. */
export function notionMigrationSpaceId(ownerUserId: string, importKey: string): Promise<string> {
  return deterministicUuid(notionMigrationSpaceSeed(ownerUserId, importKey));
}

/**
 * Strips Notion's trailing 32-hex export suffix from a filename or directory segment.
 * @testonly
 */
export function stripNotionIdSuffix(rawSegment: string): { title: string; notionId: string | null } {
  const res = mbtStripNotionIdSuffix(rawSegment);
  return { title: res.title, notionId: res.notionId ?? null };
}

/** Sanitizes a Notion page title to match xMatrix Page title constraints (1..200 chars). */
export function safeNotionPageTitle(title: string | null | undefined, fallback = "Untitled"): string {
  return mbtSafeNotionPageTitle(typeof title === "string" ? title : undefined, fallback);
}

/**
 * Plans a valid topological import order (parents strictly before children), breaking any cycles,
 * promoting orphans whose parent is outside the imported set, clamping depth to `maxDepth`, and
 * evaluating the Space's total page budget against `existingPageCount`.
 */
export async function planNotionMigrationTree(
  items: readonly NotionMigrationTreeNode[],
  options: {
    readonly spaceId: string;
    readonly existingPageCount: number;
    readonly maxPages?: number;
    readonly parentDepth?: number;
    readonly maxDepth?: number;
    readonly wrapInRootTitle?: string;
    readonly wrapSourceKey?: string;
  },
): Promise<NotionMigrationTreePlan> {
  const syncPlan = planNotionMigrationTreeSync(
    items.map((item) => ({
      sourceKey: item.sourceKey,
      parentSourceKey: item.parentSourceKey ?? undefined,
      title: item.title,
      sourceKind: item.sourceKind,
    })),
    options.existingPageCount,
    options.maxPages ?? NOTION_MIGRATION_MAX_PAGES,
    options.parentDepth ?? 0,
    options.maxDepth ?? NOTION_MIGRATION_MAX_DEPTH,
    options.wrapInRootTitle,
    options.wrapSourceKey,
  );
  const pageIds = await Promise.all(
    syncPlan.nodes.map((node) => notionMigratedPageId(options.spaceId, node.sourceKey)),
  );
  const pageIdBySourceKey = new Map<string, string>();
  const nodes: PlannedNotionMigrationNode[] = syncPlan.nodes.map((node, idx) => {
    const pageId = pageIds[idx]!;
    pageIdBySourceKey.set(node.sourceKey, pageId);
    return {
      sourceKey: node.sourceKey,
      parentSourceKey: node.parentSourceKey ?? null,
      title: node.title,
      sourceKind: node.sourceKind as NotionMigrationSourceKind | undefined,
      pageId,
      effectiveParentSourceKey: node.effectiveParentSourceKey ?? null,
      depth: node.depth,
      ...(node.clampedFromDepth !== undefined ? { clampedFromDepth: node.clampedFromDepth } : {}),
    };
  });
  return {
    nodes,
    pageIdBySourceKey,
    cyclesBroken: syncPlan.cyclesBroken,
    depthClampedCount: syncPlan.depthClampedCount,
    remainingBudget: syncPlan.remainingBudget,
    exceedsPageLimit: syncPlan.exceedsPageLimit,
  };
}

/**
 * RFC 4180 CSV parser supporting UTF-8 BOM, quoted fields, escaped quotes, and multiline cells.
 * @testonly
 */
export function parseCsvRows(input: string): string[][] {
  return mbtParseCsvRows(input) as string[][];
}

/** Converts a Notion database CSV into a GFM Markdown table, optionally linking rows to child pages. */
export function csvToMarkdownTable(
  csv: string,
  options?: {
    readonly rowPageIdByTitle?: ReadonlyMap<string, string>;
    readonly maxRows?: number;
  },
): { markdown: string; rowCount: number; truncated: boolean } {
  const res = mbtCsvToMarkdownTable(csv, mapToKvArray(options?.rowPageIdByTitle), options?.maxRows ?? 500);
  return { markdown: res.markdown, rowCount: res.rowCount, truncated: res.truncated };
}

/**
 * Cleans Notion export HTML fragments (`<aside>` callouts, `<details>` toggles) into clean Markdown.
 * @testonly
 */
export function cleanNotionExportMarkdown(markdown: string): string {
  return mbtCleanNotionExportMarkdown(markdown);
}

/** Normalizes a relative POSIX export path (collapsing `.` and `..` and converting backslashes). */
export function normalizeNotionPosixPath(path: string): string {
  return mbtNormalizeNotionPosixPath(path);
}

/**
 * Rewrites internal Notion links (relative `.md`/`.csv` paths and `notion.so` URLs) into native
 * `page:<pageId>` tokens and rewrites local asset paths using `resolveAsset`, skipping fenced
 * code blocks and inline code spans.
 */
export function rewriteNotionMarkdownLinks(
  markdown: string,
  context: NotionLinkRewriteContext,
): { markdown: string; referencedAssets: string[]; rewrittenLinks: number } {
  const core = rewriteNotionMarkdownLinksCore(
    markdown,
    context.currentPath,
    mapToKvArray(context.pageIdByExportPath),
    mapToKvArray(context.pageIdByNotionId),
    mapToKvArray(context.titleByPageId),
  );
  if (!context.resolveAsset || core.assetOccurrences.length === 0) {
    return {
      markdown: core.markdown,
      referencedAssets: core.referencedAssets,
      rewrittenLinks: core.rewrittenLinks,
    };
  }
  const starts: number[] = [];
  const ends: number[] = [];
  const replacements: string[] = [];
  for (const occ of core.assetOccurrences) {
    const mapped = context.resolveAsset(occ.resolvedPath, occ.label);
    if (!mapped) continue;
    starts.push(occ.start);
    ends.push(occ.end);
    replacements.push(mapped.inlineImage ? `![${occ.cleanLabel}](${mapped.url})` : `[${occ.cleanLabel}](${mapped.url})`);
  }
  return {
    markdown: tailNotionSpliceAssetRewrites(core.markdown, starts, ends, replacements),
    referencedAssets: core.referencedAssets,
    rewrittenLinks: core.rewrittenLinks + replacements.length,
  };
}

/**
 * Parses a flat list of Notion Markdown & CSV export entries into a clean page hierarchy + asset index.
 */
export function parseNotionExportEntries(
  entries: readonly NotionExportFileEntry[],
  defaultWorkspaceName = "Notion Workspace",
): ParsedNotionExport {
  const res = mbtParseNotionExportEntries(entries, defaultWorkspaceName);
  return {
    workspaceName: res.workspaceName,
    pages: res.pages.map((p) => ({
      sourceKey: p.sourceKey,
      notionId: p.notionId ?? null,
      parentSourceKey: p.parentSourceKey ?? null,
      exportPath: p.exportPath,
      title: p.title,
      rawBody: p.rawBody,
      sourceKind: p.sourceKind as NotionMigrationSourceKind,
      aliasPaths: p.aliasPaths,
    })),
    assetPaths: res.assetPaths,
  };
}
