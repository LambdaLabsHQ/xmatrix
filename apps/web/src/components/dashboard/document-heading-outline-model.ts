import { extractChannelDocumentOutline } from "@xmatrix/protocol";
import type { PageDocBlock } from "@xmatrix/protocol/page-document";

export const MIN_OUTLINE_HEADINGS = 2;

export type OutlineHeadingLevel = 1 | 2 | 3;

export interface DocumentOutlineEntry {
  readonly id: string;
  readonly level: OutlineHeadingLevel;
  readonly text: string;
  readonly messageId?: string;
  readonly anchorId?: string;
  readonly sequence?: number;
  readonly headingIndexInMessage?: number;
  readonly blockId?: string;
  readonly headingIndexInDocument?: number;
}

export interface ChannelOutlineRow {
  readonly id: string;
  readonly messageId?: string;
  readonly sequence?: number;
  readonly body: string;
  readonly recalledAt?: string;
  readonly isEvent?: boolean;
  readonly senderKind?: "agent" | "app" | "user" | "system";
  readonly provenance?: string;
  readonly folded?: readonly unknown[];
  readonly autoFold?: unknown;
  readonly connectorCalls?: readonly unknown[];
  readonly metadata?: Record<string, unknown>;
}

const INLINE_COMMENT_OR_NORN_FENCE_RE = /^\s*```(?:comment|norn)\b/u;

/**
 * Strips common inline Markdown formatting from an ATX heading title so the
 * projected Table of Contents reads like rendered prose while preserving code
 * identifiers (including underscores inside snake_case names).
 */
export function plainOutlineHeadingText(raw: string): string {
  return raw
    .replace(/!\[([^[\]]*)\]\([^()]*\)/gu, "$1")
    .replace(/\[([^[\]]+)\]\([^()]*\)/gu, "$1")
    .replace(/`([^`]+)`/gu, "$1")
    .replace(/\*\*([^*]+)\*\*/gu, "$1")
    .replace(/__([^_]+)__/gu, "$1")
    .replace(/~~([^~]+)~~/gu, "$1")
    .replace(/(^|[\s(])\*([^*]+)\*(?=[\s).,!?:;]|$)/gu, "$1$2")
    .replace(/\s+/gu, " ")
    .trim();
}

function isOutlineEligibleChannelRow(row: ChannelOutlineRow): boolean {
  if (!row.body || !row.body.includes("#")) return false;
  if (row.recalledAt || row.isEvent) return false;
  if (row.senderKind === "system") return false;
  if (row.provenance === "system_fact") return false;
  if (row.folded && row.folded.length > 0) return false;
  if (row.autoFold) return false;
  if (row.connectorCalls && row.connectorCalls.length > 0) return false;
  if (row.metadata && typeof row.metadata.channelActivity === "object" && row.metadata.channelActivity !== null) {
    return false;
  }
  if (INLINE_COMMENT_OR_NORN_FENCE_RE.test(row.body)) return false;
  return true;
}

/**
 * Projects a live Table of Contents from Channel timeline rows using the
 * shared `@xmatrix/protocol` ATX heading extractor (skipping fenced code
 * blocks, recalled blocks, system/folded/activity rows, and inline comments).
 * Only h1–h3 headings are surfaced so the outline stays scannable.
 */
export function projectChannelOutlineEntries(
  rows: readonly ChannelOutlineRow[],
  resolveAnchorId?: (row: ChannelOutlineRow) => string | undefined,
): DocumentOutlineEntry[] {
  const entries: DocumentOutlineEntry[] = [];
  for (const row of rows) {
    if (!isOutlineEligibleChannelRow(row)) continue;
    const headings = extractChannelDocumentOutline(row.body);
    let headingIndexInMessage = 0;
    for (const heading of headings) {
      if (heading.level > 3) continue;
      const text = plainOutlineHeadingText(heading.title);
      if (!text) continue;
      const level = heading.level as OutlineHeadingLevel;
      const anchorId = (resolveAnchorId ? resolveAnchorId(row) : undefined) ?? row.messageId ?? row.id;
      entries.push({
        id: `ch:${row.messageId ?? row.id}:${headingIndexInMessage}`,
        level,
        text,
        ...(row.messageId ? { messageId: row.messageId } : {}),
        anchorId,
        ...(typeof row.sequence === "number" ? { sequence: row.sequence } : {}),
        headingIndexInMessage,
      });
      headingIndexInMessage += 1;
    }
  }
  return entries;
}

/**
 * Projects a live Table of Contents for a Page from its live ProseMirror
 * `PageDocBlock` list, falling back to Markdown ATX heading extraction during
 * read-ahead static preview before the Yjs document hydrates.
 */
export function projectPageOutlineEntries(
  blocks: readonly PageDocBlock[],
  fallbackMarkdown?: string,
): DocumentOutlineEntry[] {
  if (blocks.length > 0) {
    const entries: DocumentOutlineEntry[] = [];
    let headingIndexInDocument = 0;
    for (const block of blocks) {
      if (block.depth < 1 || block.depth > 3) continue;
      const text = block.title.trim();
      if (!text) continue;
      entries.push({
        id: `page:${block.id}`,
        level: block.depth as OutlineHeadingLevel,
        text,
        blockId: block.id,
        headingIndexInDocument,
      });
      headingIndexInDocument += 1;
    }
    return entries;
  }

  if (!fallbackMarkdown) return [];
  const entries: DocumentOutlineEntry[] = [];
  let headingIndexInDocument = 0;
  for (const heading of extractChannelDocumentOutline(fallbackMarkdown)) {
    if (heading.level > 3) continue;
    const text = plainOutlineHeadingText(heading.title);
    if (!text) continue;
    entries.push({
      id: `page-preview:${headingIndexInDocument}:${text.slice(0, 24)}`,
      level: heading.level as OutlineHeadingLevel,
      text,
      headingIndexInDocument,
    });
    headingIndexInDocument += 1;
  }
  return entries;
}
