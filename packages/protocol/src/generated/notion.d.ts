// Generated from packages/protocol/mbt via `node scripts/verify-moonbit.mjs --write`. Do not edit by hand.
import type * as MoonBit from "./moonbit.d.ts";

export interface MbtApiMediaRef {
  readonly placeholder: string;
  readonly kind: string;
  readonly sourceType: string;
  readonly url: string;
  readonly caption: string;
  readonly filename: string;
}

export interface MbtAssetLinkOccurrence {
  readonly start: number;
  readonly end: number;
  readonly resolvedPath: string;
  readonly label: string;
  readonly cleanLabel: string;
}

export interface MbtBlocksRenderResult {
  readonly markdown: string;
  readonly discoveredChildren: MbtDiscoveredChild[];
  readonly mediaRefs: MbtApiMediaRef[];
}

export interface MbtCsvTableResult {
  readonly markdown: string;
  readonly rowCount: number;
  readonly truncated: boolean;
}

export interface MbtDiscoveredChild {
  readonly id: string;
  readonly kind: string;
  readonly title: string;
  readonly parentId: string;
}

export interface MbtExportFileEntry {
  readonly path: string;
  readonly text?: string | undefined;
}

export interface MbtKeyValue {
  readonly key: string;
  readonly value: string;
}

export interface MbtLinkRewriteResult {
  readonly markdown: string;
  readonly referencedAssets: string[];
  readonly rewrittenLinks: number;
  readonly assetOccurrences: MbtAssetLinkOccurrence[];
}

export interface MbtMigrationTreeNodeInput {
  readonly sourceKey: string;
  readonly parentSourceKey?: string | undefined;
  readonly title: string;
  readonly sourceKind?: string | undefined;
}

export interface MbtMigrationTreePlan {
  readonly nodes: MbtPlannedMigrationNode[];
  readonly cyclesBroken: number;
  readonly depthClampedCount: number;
  readonly remainingBudget: number;
  readonly exceedsPageLimit: boolean;
}

export interface MbtNotionIdSuffix {
  readonly title: string;
  readonly notionId?: string | undefined;
}

export interface MbtParsedExportPage {
  readonly sourceKey: string;
  readonly notionId?: string | undefined;
  readonly parentSourceKey?: string | undefined;
  readonly exportPath: string;
  readonly title: string;
  readonly rawBody: string;
  readonly sourceKind: string;
  readonly aliasPaths: string[];
}

export interface MbtParsedNotionExport {
  readonly workspaceName: string;
  readonly pages: MbtParsedExportPage[];
  readonly assetPaths: string[];
}

export interface MbtPlannedMigrationNode {
  readonly sourceKey: string;
  readonly parentSourceKey?: string | undefined;
  readonly title: string;
  readonly sourceKind?: string | undefined;
  readonly effectiveParentSourceKey?: string | undefined;
  readonly depth: number;
  readonly clampedFromDepth?: number | undefined;
}

export function notionBlocksToMarkdownJson(blocks_json: string, parent_notion_id: string, notion_id_entries: readonly MbtKeyValue[]): MbtBlocksRenderResult;

export function notionDatabaseToMarkdownJson(database_json: string, rows_json: string, notion_id_entries: readonly MbtKeyValue[]): string;

export function notionPagePropertiesToMarkdownJson(page_json: string, notion_id_entries: readonly MbtKeyValue[]): string;

export function formatNotionPropertyValueJson(prop_json: string, notion_id_entries: readonly MbtKeyValue[]): string;

export function notionRichTextToMarkdownJson(items_json: string, notion_id_entries: readonly MbtKeyValue[]): string;

export function notionRichTextPlainJson(items_json: string): string;

export function notionObjectTitleJson(obj_json: string): string;

export function parseNotionExportEntries(entries: readonly MbtExportFileEntry[], default_workspace_name: string): MbtParsedNotionExport;

export function rewriteNotionMarkdownLinksCore(markdown: string, current_path: string, export_path_entries: readonly MbtKeyValue[], notion_id_entries: readonly MbtKeyValue[], title_by_page_id_entries: readonly MbtKeyValue[]): MbtLinkRewriteResult;

export function normalizeNotionPosixPath(path: string): string;

export function cleanNotionExportMarkdown(markdown: string): string;

export function csvToMarkdownTable(csv: string, row_page_ids: readonly MbtKeyValue[], max_rows: number): MbtCsvTableResult;

export function parseCsvRows(input: string): readonly string[][];

export function planNotionMigrationTreeSync(items: readonly MbtMigrationTreeNodeInput[], existing_page_count: number, max_pages: number, parent_depth: number, max_depth: number, wrap_in_root_title: string | undefined, wrap_source_key: string | undefined): MbtMigrationTreePlan;

export function safeNotionPageTitle(title: string | undefined, fallback: string): string;

export function stripNotionIdSuffix(raw_segment: string): MbtNotionIdSuffix;

export function notionMigrationSpaceSeed(owner_user_id: string, import_key: string): string;

export function notionMigratedPageSeed(space_id: string, source_key: string): string;

export function extractNotionIdFromUrl(url: string): string | undefined;

export function normalizeNotionId(raw: string): string | undefined;
