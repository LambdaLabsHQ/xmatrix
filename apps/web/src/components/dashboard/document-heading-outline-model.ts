import {
  assignChannelOutlineSectionSlugs,
  extractChannelDocumentOutline,
  isOutlineEligibleChannelBody,
  plainOutlineHeadingText,
  type ChannelOutlineEntry,
} from "@xmatrix/protocol";
import type { PageDocBlock } from "@xmatrix/protocol/page-document";

export { plainOutlineHeadingText };

export const MIN_OUTLINE_HEADINGS = 2;

export type OutlineHeadingLevel = 1 | 2 | 3;

export interface DocumentOutlineEntry {
  readonly id: string;
  readonly level: OutlineHeadingLevel;
  readonly text: string;
  /** Deterministic document-address section slug (e.g. `2-rollout-plan`, `随手开聊与出处`). */
  readonly sectionSlug?: string;
  /** 0-based disambiguator when multiple headings share `sectionSlug`. */
  readonly sectionOccurrence?: number;
  readonly messageId?: string;
  readonly anchorId?: string;
  readonly sequence?: number;
  readonly position?: string;
  readonly headingIndexInMessage?: number;
  readonly blockId?: string;
  readonly headingIndexInDocument?: number;
}

function attachSectionSlugs(entries: DocumentOutlineEntry[]): DocumentOutlineEntry[] {
  if (entries.length === 0) return entries;
  const assigned = assignChannelOutlineSectionSlugs(entries);
  return entries.map((entry, index) => ({
    ...entry,
    sectionSlug: assigned[index]!.slug,
    sectionOccurrence: assigned[index]!.occurrence,
  }));
}

export interface ChannelOutlineRow {
  readonly id: string;
  readonly messageId?: string;
  readonly sequence?: number;
  readonly position?: string;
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

function isOutlineEligibleChannelRow(row: ChannelOutlineRow): boolean {
  if (!isOutlineEligibleChannelBody(row.body, row.metadata)) return false;
  if (row.recalledAt || row.isEvent) return false;
  if (row.senderKind === "system") return false;
  if (row.provenance === "system_fact") return false;
  if (row.folded && row.folded.length > 0) return false;
  if (row.autoFold) return false;
  if (row.connectorCalls && row.connectorCalls.length > 0) return false;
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
        ...(typeof row.position === "string" && row.position.length > 0 ? { position: row.position } : {}),
        headingIndexInMessage,
      });
      headingIndexInMessage += 1;
    }
  }
  return attachSectionSlugs(entries);
}

function outlineOrderKey(entry: Pick<DocumentOutlineEntry, "position" | "sequence">): string {
  if (typeof entry.position === "string" && entry.position.length > 0) return entry.position;
  if (typeof entry.sequence === "number" && Number.isFinite(entry.sequence) && entry.sequence >= 0) {
    return String(Math.trunc(entry.sequence)).padStart(19, "0");
  }
  return "\uffff";
}

function compareDocumentOutlineEntries(a: DocumentOutlineEntry, b: DocumentOutlineEntry): number {
  const keyA = outlineOrderKey(a);
  const keyB = outlineOrderKey(b);
  if (keyA !== keyB) return keyA < keyB ? -1 : 1;
  const idA = a.messageId ?? a.id;
  const idB = b.messageId ?? b.id;
  if (idA !== idB) return idA < idB ? -1 : 1;
  return (a.headingIndexInMessage ?? 0) - (b.headingIndexInMessage ?? 0);
}

/**
 * Merges the Hub's full-channel heading index with live client timeline rows so
 * headings outside the currently loaded history window remain visible while
 * edits, recalls, and new headings in loaded rows reflect immediately.
 */
export function mergeChannelOutlineEntries(
  serverEntries: readonly ChannelOutlineEntry[] | undefined,
  rows: readonly ChannelOutlineRow[],
  resolveAnchorId?: (row: ChannelOutlineRow) => string | undefined,
): DocumentOutlineEntry[] {
  const liveEntries = projectChannelOutlineEntries(rows, resolveAnchorId);
  if (!serverEntries || serverEntries.length === 0) return liveEntries;

  const loadedMessageIds = new Set<string>();
  for (const row of rows) {
    if (row.messageId) loadedMessageIds.add(row.messageId);
    if (row.id) loadedMessageIds.add(row.id);
  }

  const offWindowEntries: DocumentOutlineEntry[] = [];
  for (const entry of serverEntries) {
    if (!entry.messageId || loadedMessageIds.has(entry.messageId)) continue;
    const text = plainOutlineHeadingText(entry.title);
    if (!text) continue;
    offWindowEntries.push({
      id: `ch:${entry.messageId}:${entry.headingIndexInMessage}`,
      level: entry.level,
      text,
      messageId: entry.messageId,
      anchorId: entry.messageId,
      sequence: entry.sequence,
      ...(typeof entry.position === "string" && entry.position.length > 0 ? { position: entry.position } : {}),
      headingIndexInMessage: entry.headingIndexInMessage,
    });
  }

  if (offWindowEntries.length === 0) return liveEntries;
  return attachSectionSlugs([...offWindowEntries, ...liveEntries].sort(compareDocumentOutlineEntries));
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
    return attachSectionSlugs(entries);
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
  return attachSectionSlugs(entries);
}
