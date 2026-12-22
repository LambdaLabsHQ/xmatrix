import {
  notionBlocksToMarkdownJson,
  notionDatabaseToMarkdownJson,
  notionObjectTitleJson,
  notionPagePropertiesToMarkdownJson,
} from "#mbt/notion";
import { mapToKvArray, type NotionSyncDiscoveredChild } from "./notion-migration.js";

/**
 * Pure converter from Notion REST API JSON objects (rich text, nested blocks,
 * page properties, databases & rows) into clean xMatrix Page Markdown (backed by `#mbt/notion`).
 *
 * Also extracts `discoveredChildren` (`child_page` / `child_database`) so
 * online migration traverses the full hierarchy rather than trusting `/v1/search` alone.
 */

export interface NotionApiBlock {
  readonly id?: string;
  readonly type?: string;
  readonly has_children?: boolean;
  readonly archived?: boolean;
  readonly in_trash?: boolean;
  readonly children?: readonly NotionApiBlock[];
  readonly [key: string]: unknown;
}

export interface NotionApiMediaRef {
  readonly placeholder: string;
  readonly kind: "image" | "video" | "file" | "pdf" | "audio";
  readonly sourceType: "file" | "external";
  readonly url: string;
  readonly caption: string;
  readonly filename: string;
}

export type NotionDiscoveredChild = NotionSyncDiscoveredChild;

export interface NotionBlocksRenderOptions {
  /** Map from canonical lowercase Notion UUID → target xMatrix `pageId`. */
  readonly pageIdByNotionId: ReadonlyMap<string, string>;
  /** Parent Notion UUID owning these blocks (attached to discovered children). */
  readonly parentNotionId: string;
  /** Optional synchronous replacement for a media URL (when already uploaded to R2). */
  readonly resolveMedia?: (ref: NotionApiMediaRef) => { readonly url: string; readonly inlineImage: boolean } | null;
}

export interface NotionBlocksRenderResult {
  readonly markdown: string;
  readonly discoveredChildren: readonly NotionDiscoveredChild[];
  readonly mediaRefs: readonly NotionApiMediaRef[];
}

function toJson(value: unknown): string {
  return JSON.stringify(value, (_k, v: unknown) => (v === undefined ? null : v)) ?? "null";
}

/** Extracts the display title from a Notion Page or Database API payload. */
export function notionObjectTitle(obj: Record<string, unknown>): string {
  return notionObjectTitleJson(toJson(obj));
}

/** Renders non-title properties of a Notion database row page as a concise Markdown metadata block. */
export function notionPagePropertiesToMarkdown(
  page: Record<string, unknown>,
  pageIdByNotionId: ReadonlyMap<string, string>,
): string {
  return notionPagePropertiesToMarkdownJson(toJson(page), mapToKvArray(pageIdByNotionId));
}

/** Converts a Notion Database schema + queried rows into a Markdown table with `page:<rowId>` links. */
export function notionDatabaseToMarkdown(
  database: Record<string, unknown>,
  rows: readonly Record<string, unknown>[],
  pageIdByNotionId: ReadonlyMap<string, string>,
): string {
  return notionDatabaseToMarkdownJson(toJson(database), toJson(rows), mapToKvArray(pageIdByNotionId));
}

/** Converts a tree of Notion API blocks into Markdown while recording child pages/databases and media refs. */
export function notionBlocksToMarkdown(
  blocks: readonly NotionApiBlock[],
  options: NotionBlocksRenderOptions,
): NotionBlocksRenderResult {
  const raw = notionBlocksToMarkdownJson(
    toJson(blocks),
    options.parentNotionId,
    mapToKvArray(options.pageIdByNotionId),
  );
  const discoveredChildren: NotionDiscoveredChild[] = raw.discoveredChildren.map((c) => ({
    id: c.id,
    kind: c.kind as "page" | "database",
    title: c.title,
    parentId: c.parentId,
  }));
  const mediaRefs: NotionApiMediaRef[] = raw.mediaRefs.map((m) => ({
    placeholder: m.placeholder,
    kind: m.kind as NotionApiMediaRef["kind"],
    sourceType: m.sourceType as NotionApiMediaRef["sourceType"],
    url: m.url,
    caption: m.caption,
    filename: m.filename,
  }));
  let markdown = raw.markdown;
  if (options.resolveMedia && mediaRefs.length > 0) {
    for (const ref of mediaRefs) {
      const resolved = options.resolveMedia(ref);
      if (resolved) {
        const label = ref.caption || ref.filename;
        const replacement = resolved.inlineImage ? `![${label}](${resolved.url})` : `[${label}](${resolved.url})`;
        markdown = markdown.replace(ref.placeholder, () => replacement);
      }
    }
  }
  return { markdown, discoveredChildren, mediaRefs };
}
