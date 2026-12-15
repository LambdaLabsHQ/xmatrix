import { lowercaseHex } from "./hex.js";
import { sanitizePageTitle } from "./page-markdown.js";

/**
 * Pure, deterministic core for Notion full-Space migration:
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

const HEX_32 = /^[0-9a-f]{32}$/iu;
const HEX_32_RUN = /[0-9a-f]{32}/iu;

/** Normalizes a 32-hex Notion ID (with or without dashes) into canonical dashed lowercase UUID. */
export function normalizeNotionId(raw: string): string | null {
  const hex = raw.trim().replace(/-/gu, "");
  if (!HEX_32.test(hex)) return null;
  const lower = hex.toLowerCase();
  return `${lower.slice(0, 8)}-${lower.slice(8, 12)}-${lower.slice(12, 16)}-${lower.slice(16, 20)}-${lower.slice(20)}`;
}

function isNotionHost(hostname: string): boolean {
  const host = hostname.toLowerCase();
  return (
    host === "notion.so" ||
    host === "www.notion.so" ||
    host === "notion.site" ||
    host === "www.notion.site" ||
    host.endsWith(".notion.site") ||
    host === "app.notion.com" ||
    host === "www.app.notion.com"
  );
}

/** Extracts a Notion UUID from a `notion.so` / `notion.site` URL if present. */
export function extractNotionIdFromUrl(url: string): string | null {
  let parsed: URL;
  try {
    parsed = new URL(url.trim());
  } catch {
    return null;
  }
  if ((parsed.protocol !== "https:" && parsed.protocol !== "http:") || !isNotionHost(parsed.hostname)) {
    return null;
  }
  const match = HEX_32_RUN.exec(parsed.pathname);
  return match?.[0] ? normalizeNotionId(match[0]) : null;
}

async function deterministicUuidV5(seed: string): Promise<string> {
  const bytes = new TextEncoder().encode(seed);
  const raw = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)).slice(0, 16);
  raw[6] = (raw[6]! & 0x0f) | 0x50;
  raw[8] = (raw[8]! & 0x3f) | 0x80;
  const h = lowercaseHex(raw);
  return [h.slice(0, 8), h.slice(8, 12), h.slice(12, 16), h.slice(16, 20), h.slice(20)].join("-");
}

/** Deterministic RFC 4122 UUIDv5-shaped page ID for `(spaceId, sourceKey)`. Matches `PAGE_ID`. */
export function notionMigratedPageId(spaceId: string, sourceKey: string): Promise<string> {
  return deterministicUuidV5(`xmatrix-notion-migration:${spaceId}:${sourceKey}`);
}

/** Deterministic RFC 4122 UUIDv5 Space ID for idempotent new-Space Notion migrations. */
export function notionMigrationSpaceId(ownerUserId: string, importKey: string): Promise<string> {
  return deterministicUuidV5(`xmatrix-notion-space:${ownerUserId}:${importKey}`);
}

/** Strips Notion's trailing 32-hex export suffix from a filename or directory segment. */
export function stripNotionIdSuffix(rawSegment: string): { title: string; notionId: string | null } {
  const trimmed = rawSegment.trim();
  if (trimmed.length > 32) {
    const tail = trimmed.slice(-32);
    const sep = trimmed[trimmed.length - 33]!;
    if ((sep === "-" || sep === "_" || /\s/u.test(sep)) && HEX_32.test(tail)) {
      const notionId = normalizeNotionId(tail);
      if (notionId) {
        const cleanedTitle = trimmed.slice(0, -33).trim();
        return { title: cleanedTitle || "Untitled", notionId };
      }
    }
  }
  const pure = normalizeNotionId(trimmed);
  if (pure) return { title: "Untitled", notionId: pure };
  return { title: trimmed || "Untitled", notionId: null };
}

/** Sanitizes a Notion page title to match xMatrix Page title constraints (1..200 chars). */
export function safeNotionPageTitle(title: string | null | undefined, fallback = "Untitled"): string {
  const normalized = sanitizePageTitle(title);
  if (normalized) return [...normalized].slice(0, 200).join("");
  const fb = sanitizePageTitle(fallback) ?? "Untitled";
  return [...fb].slice(0, 200).join("");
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
  const maxPages = options.maxPages ?? NOTION_MIGRATION_MAX_PAGES;
  const maxDepth = options.maxDepth ?? NOTION_MIGRATION_MAX_DEPTH;
  const baseDepth = Math.max(0, options.parentDepth ?? 0);

  const unique = new Map<string, NotionMigrationTreeNode>();
  const wrapTitle = options.wrapInRootTitle?.trim();
  const wrapKey = wrapTitle ? (options.wrapSourceKey?.trim() || `notion-root:${wrapTitle.toLowerCase()}`) : null;
  if (wrapKey && wrapTitle) {
    unique.set(wrapKey, {
      sourceKey: wrapKey,
      parentSourceKey: null,
      title: safeNotionPageTitle(wrapTitle, "Notion Import"),
      sourceKind: "folder",
    });
  }
  for (const item of items) {
    const key = item.sourceKey.trim();
    if (!key || unique.has(key)) continue;
    unique.set(key, {
      sourceKey: key,
      parentSourceKey: item.parentSourceKey?.trim() || null,
      title: safeNotionPageTitle(item.title),
      sourceKind: item.sourceKind,
    });
  }

  // Resolve parent edges strictly within the selected set; orphans promote to wrapKey or null.
  const parentOf = new Map<string, string | null>();
  for (const [key, node] of unique) {
    if (key === wrapKey) {
      parentOf.set(key, null);
      continue;
    }
    const candidate = node.parentSourceKey;
    if (candidate && candidate !== key && unique.has(candidate)) {
      parentOf.set(key, candidate);
    } else {
      parentOf.set(key, wrapKey);
    }
  }

  // Break any parent cycles deterministically (preserving insertion order).
  let cyclesBroken = 0;
  const state = new Map<string, 0 | 1 | 2>(); // 0=unvisited, 1=visiting, 2=done
  for (const key of unique.keys()) {
    if (state.get(key) === 2) continue;
    const chain: string[] = [];
    let current: string | null = key;
    while (current !== null) {
      const st = state.get(current) ?? 0;
      if (st === 2) break;
      if (st === 1) {
        // Cycle detected at `current`; detach the incoming edge from chain tail.
        const breaker = chain.at(-1)!;
        parentOf.set(breaker, breaker === wrapKey ? null : wrapKey);
        cyclesBroken++;
        break;
      }
      state.set(current, 1);
      chain.push(current);
      current = parentOf.get(current) ?? null;
    }
    for (const visited of chain) state.set(visited, 2);
  }

  // Build children adjacency in deterministic insertion order.
  const childrenOf = new Map<string | null, string[]>();
  for (const key of unique.keys()) {
    const parent = parentOf.get(key) ?? null;
    const list = childrenOf.get(parent) ?? [];
    list.push(key);
    childrenOf.set(parent, list);
  }

  const pageIdBySourceKey = new Map<string, string>();
  const planned: PlannedNotionMigrationNode[] = [];
  let depthClampedCount = 0;

  const visit = async (
    key: string,
    effectiveParent: string | null,
    naturalDepth: number,
    deepestAllowedKey: string | null,
  ): Promise<void> => {
    const node = unique.get(key)!;
    const pageId = await notionMigratedPageId(options.spaceId, key);
    pageIdBySourceKey.set(key, pageId);

    const clamped = naturalDepth > maxDepth;
    const finalParent = clamped ? deepestAllowedKey : effectiveParent;
    const finalDepth = clamped ? maxDepth : naturalDepth;
    if (clamped) depthClampedCount++;

    planned.push({
      ...node,
      pageId,
      effectiveParentSourceKey: finalParent,
      depth: finalDepth,
      ...(clamped ? { clampedFromDepth: naturalDepth } : {}),
    });

    const nextAllowedAnchor = finalDepth < maxDepth ? key : (deepestAllowedKey ?? finalParent);
    const children = childrenOf.get(key) ?? [];
    for (const childKey of children) {
      await visit(childKey, key, naturalDepth + 1, nextAllowedAnchor);
    }
  };

  for (const rootKey of childrenOf.get(null) ?? []) {
    await visit(rootKey, null, baseDepth + 1, null);
  }

  const remainingBudget = Math.max(0, maxPages - Math.max(0, options.existingPageCount));
  return {
    nodes: planned,
    pageIdBySourceKey,
    cyclesBroken,
    depthClampedCount,
    remainingBudget,
    exceedsPageLimit: planned.length > remainingBudget,
  };
}

/** RFC 4180 CSV parser supporting UTF-8 BOM, quoted fields, escaped quotes, and multiline cells. */
export function parseCsvRows(input: string): string[][] {
  const text = input.startsWith("\uFEFF") ? input.slice(1) : input;
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i]!;
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          cell += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        cell += ch;
      }
      continue;
    }
    if (ch === '"' && cell.length === 0) {
      inQuotes = true;
    } else if (ch === ",") {
      row.push(cell);
      cell = "";
    } else if (ch === "\r" || ch === "\n") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      row.push(cell);
      cell = "";
      if (row.some((v) => v.length > 0)) rows.push(row);
      row = [];
    } else {
      cell += ch;
    }
  }
  if (cell.length > 0 || row.length > 0) {
    row.push(cell);
    if (row.some((v) => v.length > 0)) rows.push(row);
  }
  return rows;
}

function escapeTableCell(value: string): string {
  return value.replace(/\r?\n/gu, "<br>").replace(/[\\|]/gu, "\\$&").trim();
}

/** Converts a Notion database CSV into a GFM Markdown table, optionally linking rows to child pages. */
export function csvToMarkdownTable(
  csv: string,
  options?: {
    readonly rowPageIdByTitle?: ReadonlyMap<string, string>;
    readonly maxRows?: number;
  },
): { markdown: string; rowCount: number; truncated: boolean } {
  const rows = parseCsvRows(csv);
  if (rows.length === 0) return { markdown: "_(Empty database)_", rowCount: 0, truncated: false };
  const headers = rows[0]!.map((cell, index) => escapeTableCell(cell) || `Column ${index + 1}`);
  const colCount = headers.length;
  const maxRows = options?.maxRows ?? 500;
  const dataRows = rows.slice(1);
  const shown = dataRows.slice(0, maxRows);
  const lines = [
    `| ${headers.join(" | ")} |`,
    `| ${headers.map(() => "---").join(" | ")} |`,
  ];
  for (const rawRow of shown) {
    const cells: string[] = [];
    for (let col = 0; col < colCount; col++) {
      const raw = (rawRow[col] ?? "").trim();
      if (col === 0 && raw && options?.rowPageIdByTitle) {
        const linkedId = options.rowPageIdByTitle.get(raw.toLowerCase());
        if (linkedId) {
          cells.push(`page:${linkedId}`);
          continue;
        }
      }
      cells.push(escapeTableCell(raw));
    }
    lines.push(`| ${cells.join(" | ")} |`);
  }
  const truncated = dataRows.length > shown.length;
  if (truncated) {
    lines.push("", `_Showing ${shown.length} of ${dataRows.length} rows._`);
  }
  return { markdown: lines.join("\n"), rowCount: dataRows.length, truncated };
}

/** Updates fenced code-block tracking for a trimmed Markdown line; returns true if this line opened or closed a fence. */
function updateFenceState(trimmed: string, fence: { active: boolean; marker: string }): boolean {
  if (!/^(?:`{3,}|~{3,})/u.test(trimmed)) return false;
  const ch = trimmed[0]!;
  if (!fence.active) {
    fence.active = true;
    fence.marker = ch;
  } else if (ch === fence.marker) {
    fence.active = false;
  }
  return true;
}

/** Cleans Notion export HTML fragments (`<aside>` callouts, `<details>` toggles) into clean Markdown. */
export function cleanNotionExportMarkdown(markdown: string): string {
  const normalized = markdown.startsWith("\uFEFF") ? markdown.slice(1) : markdown;
  const lines = normalized.replace(/\r\n/gu, "\n").split("\n");
  const out: string[] = [];
  const fence = { active: false, marker: "" };
  let inAside = false;

  for (const line of lines) {
    const trimmed = line.trim();
    if (updateFenceState(trimmed, fence) || fence.active) {
      out.push(line);
      continue;
    }
    if (trimmed === "<aside>") {
      inAside = true;
      continue;
    }
    if (trimmed === "</aside>") {
      inAside = false;
      out.push("");
      continue;
    }
    if (inAside) {
      out.push(trimmed ? `> ${line}` : ">");
      continue;
    }
    const summaryMatch = /^<details>\s*<summary>(.*?)<\/summary>\s*$/iu.exec(trimmed);
    if (summaryMatch) {
      out.push(`**${summaryMatch[1]!.trim()}**`, "");
      continue;
    }
    if (trimmed === "<details>" || trimmed === "</details>") continue;
    const inlineSummary = /^<summary>(.*?)<\/summary>$/iu.exec(trimmed);
    if (inlineSummary) {
      out.push(`**${inlineSummary[1]!.trim()}**`, "");
      continue;
    }
    out.push(line);
  }
  return out.join("\n").replace(/\n{3,}/gu, "\n\n").trim();
}

/** Normalizes a relative POSIX export path (collapsing `.` and `..` and converting backslashes). */
export function normalizeNotionPosixPath(path: string): string {
  const parts = path.replace(/\\/gu, "/").split("/");
  const stack: string[] = [];
  for (const part of parts) {
    if (!part || part === ".") continue;
    if (part === "..") stack.pop();
    else stack.push(part);
  }
  return stack.join("/");
}

function safeDecodeUri(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

function dirnamePosix(path: string): string {
  const idx = path.lastIndexOf("/");
  return idx < 0 ? "" : path.slice(0, idx);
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

function stripOptionalLinkTitle(trimmedTarget: string): string {
  for (let i = 1; i < trimmedTarget.length; i += 1) {
    if (trimmedTarget[i] === '"' && /\s/u.test(trimmedTarget[i - 1]!)) {
      return trimmedTarget.slice(0, i).trimEnd();
    }
  }
  return trimmedTarget;
}

function rewriteMarkdownLinksInSegment(
  segment: string,
  onMatch: (full: string, label: string, rawTarget: string) => string,
): string {
  let out = "";
  let cursor = 0;
  let i = 0;
  while (i < segment.length) {
    if (segment[i] !== "[") {
      i += 1;
      continue;
    }
    const closeBracket = segment.indexOf("]", i + 1);
    if (closeBracket < 0) break;
    const innerOpen = segment.indexOf("[", i + 1);
    if (innerOpen >= 0 && innerOpen < closeBracket) {
      i = innerOpen;
      continue;
    }
    if (segment[closeBracket + 1] !== "(") {
      i = closeBracket + 1;
      continue;
    }
    const closeParen = segment.indexOf(")", closeBracket + 2);
    if (closeParen < 0) break;
    const newlineInTarget = segment.indexOf("\n", closeBracket + 2);
    if (newlineInTarget >= 0 && newlineInTarget < closeParen) {
      i = newlineInTarget + 1;
      continue;
    }
    if (closeParen === closeBracket + 2) {
      i = closeParen + 1;
      continue;
    }
    const start = i > cursor && segment[i - 1] === "!" ? i - 1 : i;
    const full = segment.slice(start, closeParen + 1);
    const label = segment.slice(i + 1, closeBracket);
    const rawTarget = segment.slice(closeBracket + 2, closeParen);
    out += segment.slice(cursor, start);
    out += onMatch(full, label, rawTarget);
    cursor = closeParen + 1;
    i = cursor;
  }
  return cursor === 0 ? segment : out + segment.slice(cursor);
}

function rewriteOutsideInlineCode(line: string, rewriteSegment: (segment: string) => string): string {
  if (!line.includes("`")) return rewriteSegment(line);
  let out = "";
  let cursor = 0;
  let i = 0;
  while (i < line.length) {
    if (line[i] !== "`") {
      i += 1;
      continue;
    }
    let tickEnd = i;
    while (tickEnd < line.length && line[tickEnd] === "`") tickEnd += 1;
    const fence = line.slice(i, tickEnd);
    const close = line.indexOf(fence, tickEnd);
    if (close < 0) break;
    out += rewriteSegment(line.slice(cursor, i));
    out += line.slice(i, close + fence.length);
    cursor = close + fence.length;
    i = cursor;
  }
  return out + rewriteSegment(line.slice(cursor));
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
  const baseDir = dirnamePosix(context.currentPath);
  const referencedAssets = new Set<string>();
  let rewrittenLinks = 0;

  const rewriteSegment = (segment: string): string =>
    rewriteMarkdownLinksInSegment(segment, (full, label, rawTarget) => {
      const trimmedTarget = rawTarget.trim().replace(/^<|>$/gu, "");
      const target = stripOptionalLinkTitle(trimmedTarget).trim();
      if (!target || target.startsWith("#") || target.startsWith("mailto:") || target.startsWith("xmatrix:")) {
        return full;
      }

      const hashIndex = target.indexOf("#");
      const pathPart = hashIndex >= 0 ? target.slice(0, hashIndex) : target;
      const anchorPart = hashIndex >= 0 ? target.slice(hashIndex + 1).trim() : "";

      // 1. External Notion URL pointing to an imported page
      if (/^https?:\/\//iu.test(target)) {
        const notionId = extractNotionIdFromUrl(target);
        if (notionId) {
          const targetPageId = context.pageIdByNotionId.get(notionId);
          if (targetPageId) {
            rewrittenLinks++;
            return formatRewrittenPageLink(label, targetPageId, anchorPart, context.titleByPageId);
          }
        }
        return full;
      }

      // 2. Relative export path
      const decodedPath = safeDecodeUri(pathPart);
      const joined = baseDir ? `${baseDir}/${decodedPath}` : decodedPath;
      const resolved = normalizeNotionPosixPath(joined);
      const lowerResolved = resolved.toLowerCase();

      // 2a. Internal page / database link
      const byPath = context.pageIdByExportPath.get(lowerResolved);
      if (byPath) {
        rewrittenLinks++;
        return formatRewrittenPageLink(label, byPath, anchorPart, context.titleByPageId);
      }
      // Also try matching by trailing 32-hex Notion ID in the filename
      const fileName = resolved.split("/").at(-1) ?? "";
      const stem = fileName.replace(/\.(?:md|markdown|csv)$/iu, "").replace(/_all$/iu, "");
      const { notionId: pathNotionId } = stripNotionIdSuffix(stem);
      if (pathNotionId && /\.(?:md|markdown|csv)$/iu.test(fileName)) {
        const byId = context.pageIdByNotionId.get(pathNotionId);
        if (byId) {
          rewrittenLinks++;
          return formatRewrittenPageLink(label, byId, anchorPart, context.titleByPageId);
        }
      }

      // 2b. Local asset / attachment
      referencedAssets.add(resolved);
      const mapped = context.resolveAsset?.(resolved, label);
      if (mapped) {
        rewrittenLinks++;
        const cleanLabel = label.trim() || (resolved.split("/").at(-1) ?? "attachment");
        return mapped.inlineImage ? `![${cleanLabel}](${mapped.url})` : `[${cleanLabel}](${mapped.url})`;
      }
      return full;
    });

  // Walk line by line, skipping fenced code blocks and inline code spans.
  const lines = markdown.split("\n");
  const fence = { active: false, marker: "" };
  const out = lines.map((line) => {
    if (updateFenceState(line.trim(), fence) || fence.active) return line;
    // Skip rewriting links inside inline `code` spans linearly.
    return rewriteOutsideInlineCode(line, rewriteSegment);
  });

  return {
    markdown: out.join("\n"),
    referencedAssets: [...referencedAssets],
    rewrittenLinks,
  };
}

function formatRewrittenPageLink(
  label: string,
  pageId: string,
  anchor: string,
  titleByPageId?: ReadonlyMap<string, string>,
): string {
  const safeAnchor = anchor && /^[\p{L}\p{N}_-]{1,120}$/u.test(anchor) ? `#${anchor}` : "";
  const token = `page:${pageId}${safeAnchor}`;
  const trimmedLabel = label.trim();
  const targetTitle = titleByPageId?.get(pageId)?.trim();
  if (!trimmedLabel || !targetTitle || trimmedLabel.toLowerCase() === targetTitle.toLowerCase()) {
    return token;
  }
  return `${trimmedLabel} (${token})`;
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

function stripLeadingH1(markdown: string): { h1: string | null; rest: string } {
  const trimmed = markdown.trimStart();
  const match = /^#\s+([^\n]+)(?:\n|$)/u.exec(trimmed);
  if (!match) return { h1: null, rest: trimmed };
  return { h1: match[1]!.trim(), rest: trimmed.slice(match[0].length).trimStart() };
}

/**
 * Parses a flat list of Notion Markdown & CSV export entries into a clean page hierarchy + asset index.
 * Handles:
 * - stripping a single common wrapper directory
 * - Notion's `Title <32-hex>.md` + sibling folder `Title <32-hex>/` parent-child pairing
 * - deduplicating `<db> <id>.csv` and `<db> <id>_all.csv` (preferring `_all.csv` as the fuller export)
 * - synthesizing folder container pages only when a folder has children but no matching `.md`/`.csv`
 */
export function parseNotionExportEntries(
  entries: readonly NotionExportFileEntry[],
  defaultWorkspaceName = "Notion Workspace",
): ParsedNotionExport {
  const cleaned = entries
    .map((entry) => ({ path: normalizeNotionPosixPath(entry.path), text: entry.text }))
    .filter((entry) => entry.path && !entry.path.split("/").some((seg) => seg === "__MACOSX" || seg === ".DS_Store"));

  // Strip a single top-level wrapper folder if every entry lives under it (common in Notion zips).
  let workspaceName = defaultWorkspaceName;
  const topSegments = new Set(cleaned.map((entry) => entry.path.split("/")[0]!));
  let normalizedEntries = cleaned;
  if (topSegments.size === 1) {
    const sole = [...topSegments][0]!;
    const allNested = cleaned.every((entry) => entry.path.includes("/"));
    if (allNested) {
      const strippedRoot = stripNotionIdSuffix(sole).title;
      if (strippedRoot && !/^export-/iu.test(strippedRoot)) workspaceName = strippedRoot;
      normalizedEntries = cleaned.map((entry) => ({
        path: entry.path.slice(sole.length + 1),
        text: entry.text,
      }));
    }
  }

  const mdEntries: Array<{ path: string; text: string }> = [];
  const csvEntries: Array<{ path: string; text: string }> = [];
  const assetPaths: string[] = [];

  for (const entry of normalizedEntries) {
    if (/\.(?:md|markdown)$/iu.test(entry.path) && typeof entry.text === "string") {
      mdEntries.push({ path: entry.path, text: entry.text });
    } else if (/\.csv$/iu.test(entry.path) && typeof entry.text === "string") {
      csvEntries.push({ path: entry.path, text: entry.text });
    } else {
      assetPaths.push(entry.path);
    }
  }

  // Deduplicate `<base>_all.csv` vs `<base>.csv`: prefer `_all.csv` and record the other as an alias path.
  const csvByCanonical = new Map<string, { path: string; text: string; aliases: string[]; isAll: boolean }>();
  for (const entry of csvEntries) {
    const isAll = /_all\.csv$/iu.test(entry.path);
    const canonical = isAll ? entry.path.replace(/_all\.csv$/iu, ".csv").toLowerCase() : entry.path.toLowerCase();
    const existing = csvByCanonical.get(canonical);
    if (!existing) {
      csvByCanonical.set(canonical, { path: entry.path, text: entry.text, aliases: [entry.path.toLowerCase()], isAll });
    } else if (isAll && !existing.isAll) {
      csvByCanonical.set(canonical, {
        path: entry.path,
        text: entry.text,
        aliases: [...existing.aliases, entry.path.toLowerCase()],
        isAll: true,
      });
    } else {
      existing.aliases.push(entry.path.toLowerCase());
    }
  }

  // Map directory path (lowercase) -> sourceKey of the page that owns that folder.
  const pageByFolderPath = new Map<string, { sourceKey: string; kind: NotionMigrationSourceKind }>();
  const rawPages: Array<{
    sourceKey: string;
    notionId: string | null;
    dirPath: string;
    folderOwned: string;
    exportPath: string;
    title: string;
    rawBody: string;
    sourceKind: NotionMigrationSourceKind;
    aliasPaths: string[];
  }> = [];

  const usedSourceKeys = new Set<string>();
  const uniqueSourceKey = (notionId: string | null, fallbackPath: string): string => {
    const base = notionId ? `notion:${notionId}` : `notion-path:${fallbackPath.toLowerCase()}`;
    if (!usedSourceKeys.has(base)) {
      usedSourceKeys.add(base);
      return base;
    }
    const disambiguated = `notion-path:${fallbackPath.toLowerCase()}`;
    usedSourceKeys.add(disambiguated);
    return disambiguated;
  };

  // 1. Register Markdown pages
  for (const entry of mdEntries.sort((a, b) => a.path.localeCompare(b.path))) {
    const dirPath = dirnamePosix(entry.path);
    const baseName = (entry.path.split("/").at(-1) ?? entry.path).replace(/\.(?:md|markdown)$/iu, "");
    const { title: fileTitle, notionId } = stripNotionIdSuffix(baseName);
    const cleanedMd = cleanNotionExportMarkdown(entry.text);
    const { h1, rest } = stripLeadingH1(cleanedMd);
    const title = safeNotionPageTitle(h1 || fileTitle);
    const sourceKey = uniqueSourceKey(notionId, entry.path);
    const folderOwned = dirPath ? `${dirPath}/${baseName}` : baseName;
    pageByFolderPath.set(folderOwned.toLowerCase(), { sourceKey, kind: "page" });
    rawPages.push({
      sourceKey,
      notionId,
      dirPath,
      folderOwned,
      exportPath: entry.path,
      title,
      rawBody: rest,
      sourceKind: "page",
      aliasPaths: [entry.path.toLowerCase()],
    });
  }

  // 2. Register CSV database pages
  for (const entry of [...csvByCanonical.values()].sort((a, b) => a.path.localeCompare(b.path))) {
    const dirPath = dirnamePosix(entry.path);
    const baseName = (entry.path.split("/").at(-1) ?? entry.path).replace(/(?:_all)?\.csv$/iu, "");
    const { title: dbTitle, notionId } = stripNotionIdSuffix(baseName);
    const folderOwned = dirPath ? `${dirPath}/${baseName}` : baseName;
    // If a `.md` page already owns this exact folder/ID, skip duplicating and attach CSV table later.
    if (pageByFolderPath.has(folderOwned.toLowerCase())) {
      const existing = rawPages.find((p) => p.folderOwned.toLowerCase() === folderOwned.toLowerCase());
      if (existing) {
        existing.aliasPaths.push(...entry.aliases);
        const { markdown: tableMd } = csvToMarkdownTable(entry.text);
        existing.rawBody = existing.rawBody ? `${existing.rawBody}\n\n${tableMd}` : tableMd;
        continue;
      }
    }
    const sourceKey = uniqueSourceKey(notionId, entry.path);
    pageByFolderPath.set(folderOwned.toLowerCase(), { sourceKey, kind: "database" });
    rawPages.push({
      sourceKey,
      notionId,
      dirPath,
      folderOwned,
      exportPath: entry.path,
      title: safeNotionPageTitle(dbTitle, "Database"),
      rawBody: entry.text, // Converted to Markdown table once row child IDs are known!
      sourceKind: "database",
      aliasPaths: [...entry.aliases],
    });
  }

  // 3. Synthesize missing intermediate folder pages when children sit inside a folder without a page file.
  const folderPages = new Map<string, ParsedNotionExportPage>();
  const ensureFolder = (folderPath: string): string | null => {
    if (!folderPath) return null;
    const lower = folderPath.toLowerCase();
    const direct = pageByFolderPath.get(lower);
    if (direct) return direct.sourceKey;
    const existingSynth = folderPages.get(lower);
    if (existingSynth) return existingSynth.sourceKey;
    const parentFolder = dirnamePosix(folderPath);
    const parentSourceKey = ensureFolder(parentFolder);
    const seg = folderPath.split("/").at(-1) ?? folderPath;
    const { title, notionId } = stripNotionIdSuffix(seg);
    const sourceKey = uniqueSourceKey(notionId, `folder:${folderPath}`);
    pageByFolderPath.set(lower, { sourceKey, kind: "folder" });
    folderPages.set(lower, {
      sourceKey,
      notionId,
      parentSourceKey,
      exportPath: folderPath,
      title: safeNotionPageTitle(title),
      rawBody: "",
      sourceKind: "folder",
      aliasPaths: [],
    });
    return sourceKey;
  };

  const finalized: ParsedNotionExportPage[] = [];
  for (const page of rawPages) {
    const parentOwner = page.dirPath ? pageByFolderPath.get(page.dirPath.toLowerCase()) : undefined;
    const parentSourceKey = parentOwner ? parentOwner.sourceKey : ensureFolder(page.dirPath);
    const sourceKind: NotionMigrationSourceKind =
      page.sourceKind === "page" && parentOwner?.kind === "database" ? "database_row" : page.sourceKind;
    finalized.push({
      sourceKey: page.sourceKey,
      notionId: page.notionId,
      parentSourceKey,
      exportPath: page.exportPath,
      title: page.title,
      rawBody: page.rawBody,
      sourceKind,
      aliasPaths: page.aliasPaths,
    });
  }

  return {
    workspaceName,
    pages: [...folderPages.values(), ...finalized],
    assetPaths: assetPaths.sort(),
  };
}
