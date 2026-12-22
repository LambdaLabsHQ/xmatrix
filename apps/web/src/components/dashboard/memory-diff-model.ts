import {
  mdmClipRichDiffPreviewDocJson,
  mdmCompactRichDiffDocJson,
  mdmFormatFoldedTextPreview,
  mdmShouldAwaitRevisionSummary,
  mdmShouldFoldRemovedRichDiff,
} from "#mbt/memory_selection";
import {
  encodeMbtSentinelJson,
  unshieldLoneSurrogatesInValue,
  type PageDiffJsonNode,
  type PageDocument,
  type PageRichDiffEntry,
} from "@xmatrix/protocol";
import type { MemoryWindowActivity } from "./memory-activity-model";

export interface CompactRichDiffOptions {
  readonly minLineChars?: number;
  readonly leadContext?: number;
  readonly tailContext?: number;
  readonly bridgeSide?: number;
  readonly minSavedChars?: number;
}

const DEFAULT_MIN_LINE_CHARS = 120;
const DEFAULT_LEAD_CONTEXT = 28;
const DEFAULT_TAIL_CONTEXT = 28;
const DEFAULT_BRIDGE_SIDE = 18;
const DEFAULT_MIN_SAVED_CHARS = 26;

const defaultCompactRichDiffCache = new WeakMap<
  PageDiffJsonNode,
  { readonly doc: PageDiffJsonNode; readonly elidedChars: number }
>();

/**
 * Compacts long unchanged stretches inside edited rich-text diff blocks while preserving all
 * inline formatting (`strong`, `em`, `code`, `link`, `strike`) and never slicing through inline
 * code, links, or `page:`/`channel:` references.
 */
export function compactRichDiffDoc(
  doc: PageDiffJsonNode,
  options: CompactRichDiffOptions = {},
): { readonly doc: PageDiffJsonNode; readonly elidedChars: number } {
  const useDefaultCache =
    options.minLineChars === undefined
    && options.leadContext === undefined
    && options.tailContext === undefined
    && options.bridgeSide === undefined
    && options.minSavedChars === undefined;
  if (useDefaultCache) {
    const cached = defaultCompactRichDiffCache.get(doc);
    if (cached) return cached;
  }
  const res = mdmCompactRichDiffDocJson(
    encodeMbtSentinelJson(doc),
    options.minLineChars ?? DEFAULT_MIN_LINE_CHARS,
    options.leadContext ?? DEFAULT_LEAD_CONTEXT,
    options.tailContext ?? DEFAULT_TAIL_CONTEXT,
    options.bridgeSide ?? DEFAULT_BRIDGE_SIDE,
    options.minSavedChars ?? DEFAULT_MIN_SAVED_CHARS,
  );
  const out = res.elidedChars === 0
    ? { doc, elidedChars: 0 }
    : {
      doc: unshieldLoneSurrogatesInValue(JSON.parse(res.docJson) as PageDiffJsonNode),
      elidedChars: res.elidedChars,
    };
  if (useDefaultCache) defaultCompactRichDiffCache.set(doc, out);
  return out;
}

const defaultClipRichDiffCache = new WeakMap<PageDiffJsonNode, PageDiffJsonNode>();

/**
 * Produces a single-paragraph rich inline preview clipped to the first change (preserving bold,
 * inline code, links, `<ins>`, and `<del>`) for folded `PageEditCard` rows.
 */
export function clipRichDiffPreviewDoc(doc: PageDiffJsonNode, leadChars = 28): PageDiffJsonNode {
  if (leadChars === 28) {
    const cached = defaultClipRichDiffCache.get(doc);
    if (cached) return cached;
  }
  const raw = mdmClipRichDiffPreviewDocJson(encodeMbtSentinelJson(doc), leadChars);
  const clipped = unshieldLoneSurrogatesInValue(JSON.parse(raw) as PageDiffJsonNode);
  if (leadChars === 28) defaultClipRichDiffCache.set(doc, clipped);
  return clipped;
}

export function shouldFoldRemovedRichDiff(entry: Pick<PageRichDiffEntry, "kind" | "plainText">): boolean {
  return mdmShouldFoldRemovedRichDiff(entry.kind, entry.plainText);
}

export function formatFoldedTextPreview(text: string, maxChars = 40): string {
  return mdmFormatFoldedTextPreview(text, maxChars);
}

/**
 * Whether an `"updated"` Memory card should briefly refetch to pick up the asynchronous
 * Hub `page-summary` change result for a freshly committed revision.
 */
export function shouldAwaitRevisionSummary(
  doc: Pick<PageDocument, "headRevision" | "summary" | "revisionInfo"> | null | undefined,
  activity: MemoryWindowActivity,
  nowMs = Date.now(),
): boolean {
  const createdMs = doc ? Date.parse(doc.revisionInfo?.createdAt ?? "") : Number.NaN;
  return mdmShouldAwaitRevisionSummary(
    activity,
    Boolean(doc),
    Boolean(doc?.revisionInfo?.result),
    doc?.summary?.revision ?? 0,
    doc?.headRevision ?? 0,
    Number.isFinite(createdMs),
    Number.isFinite(createdMs) ? createdMs : 0,
    nowMs,
  );
}
