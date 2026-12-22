import { memorySliceFocusWindow } from "@xmatrix/core-mbt";
import { pageBlocks, pageSection, type PageEditGlimpse, type PageRichDiffEntry } from "@xmatrix/protocol";

export const DEFAULT_SECTION_SLICE_MAX_BLOCKS = 6;
export const DEFAULT_FOCUSED_SLICE_MAX_BLOCKS = 5;
export const DEFAULT_FOCUSED_CONTEXT_BLOCKS = 1;
export const MAX_SLICE_SOFT_CHARS = 1600;
export const MAX_VISIBLE_EDIT_SLICES = 3;

export interface SectionProseBlock {
  readonly start: number;
  readonly end: number;
  readonly text: string;
}

export interface MemorySliceOptions {
  readonly focusTexts?: readonly string[];
  readonly allowPreamble?: boolean;
  readonly maxBlocks?: number;
  readonly contextBlocks?: number;
}

export interface MemorySectionSlice {
  readonly sectionId: string | null;
  readonly sectionTitle: string | null;
  readonly headingLine: string | null;
  readonly headingIncludedInEdit: boolean;
  readonly markdown: string;
  readonly editableMarkdown: string;
  readonly sectionStart: number;
  readonly sectionEnd: number;
  readonly sliceStart: number;
  readonly sliceEnd: number;
  readonly omittedBefore: number;
  readonly omittedAfter: number;
  readonly isPartialPage: boolean;
  readonly isEmptyBody: boolean;
}

export interface EditedMemorySliceTarget {
  readonly blockId: string;
  readonly sectionTitle: string | null;
  readonly focusTexts: readonly string[];
  readonly hasNonRemoval: boolean;
}

const HEADING_LINE_RE = /^ {0,3}#{1,6}(?:[ \t]|$)/u;
const FENCE_OPEN_RE = /^ {0,3}(`{3,}|~{3,})/u;
const TOP_LEVEL_LIST_ITEM_RE = /^ ?(?:[-*+]|\d+[.)])[ \t]+/u;
const TABLE_ROW_RE = /^ {0,3}\|.*\|[ \t]*$/u;

const normalizeLineEndings = (text: string): string => text.replace(/\r\n?/gu, "\n").trimEnd();

/** Normalizes Markdown prose or rendered text into a lowercase plain-text comparison string. */
export function normalizeMemoryMatchText(text: string): string {
  return text
    .replace(/`+/gu, "")
    .replace(/!?\[([^[\]]*)\]\([^()]*\)/gu, "$1")
    .replace(/(?:^|\n)[ \t]*(?:[-*+]|\d+[.)])[ \t]+/gu, " ")
    .replace(/[*_~]+/gu, "")
    .replace(/[>#]+/gu, " ")
    .replace(/\s+/gu, " ")
    .trim()
    .toLowerCase();
}

/**
 * Splits `[bodyStart, bodyEnd)` into atomic Markdown blocks (fenced code blocks,
 * pipe tables, individual top-level list items, and paragraphs) with exact offsets.
 */
export function splitSectionProseBlocks(
  fullBody: string,
  bodyStart: number,
  bodyEnd: number,
): SectionProseBlock[] {
  if (bodyStart >= bodyEnd) return [];
  const lineMatches = fullBody.slice(bodyStart, bodyEnd).match(/[^\n]*\n|[^\n]+$/gu);
  if (!lineMatches?.length) return [];

  const blocks: SectionProseBlock[] = [];
  let cursor = bodyStart;
  const cur: {
    start: number | null;
    end: number;
    kind: "prose" | "list" | "table" | "fence" | null
  } = {
    start: null,
    end: bodyStart,
    kind: null,
  };
  let fenceChar = "";
  let fenceLen = 0;

  const flush = () => {
    if (cur.start !== null && cur.end > cur.start) {
      const text = fullBody.slice(cur.start, cur.end).trimEnd();
      if (text.length > 0) blocks.push({ start: cur.start, end: cur.start + text.length, text });
    }
    cur.start = null;
    cur.kind = null;
  };
  const startBlock = (kind: "prose" | "list" | "table" | "fence", start: number, end: number) => {
    flush();
    cur.start = start;
    cur.end = end;
    cur.kind = kind;
  };

  for (const rawLine of lineMatches) {
    const lineStart = cursor;
    const lineEnd = cursor + rawLine.length;
    cursor = lineEnd;
    const lineNoNl = rawLine.replace(/\r?\n$/u, "");

    if (cur.kind === "fence") {
      cur.end = lineEnd;
      if (new RegExp(`^ {0,3}${fenceChar}{${fenceLen},}[ \\t]*$`, "u").test(lineNoNl)) flush();
      continue;
    }
    if (!lineNoNl.trim()) {
      flush();
      continue;
    }
    const fenceMatch = FENCE_OPEN_RE.exec(lineNoNl);
    if (fenceMatch) {
      startBlock("fence", lineStart, lineEnd);
      fenceChar = fenceMatch[1]![0]!;
      fenceLen = fenceMatch[1]!.length;
      continue;
    }
    if (HEADING_LINE_RE.test(lineNoNl)) {
      startBlock("prose", lineStart, lineEnd);
      flush();
      continue;
    }
    if (TABLE_ROW_RE.test(lineNoNl)) {
      if (cur.kind !== "table") startBlock("table", lineStart, lineEnd);
      else cur.end = lineEnd;
      continue;
    }
    if (TOP_LEVEL_LIST_ITEM_RE.test(lineNoNl)) {
      startBlock("list", lineStart, lineEnd);
      continue;
    }
    if (cur.kind === "list") {
      if (/^(?:[ \t]{2,}|\t)/u.test(lineNoNl)) {
        cur.end = lineEnd;
        continue;
      }
      flush();
    } else if (cur.kind === "table") {
      flush();
    }
    if (cur.start === null) {
      cur.start = lineStart;
      cur.kind = "prose";
    }
    cur.end = lineEnd;
  }

  flush();
  return blocks;
}

function findFocusBlockRange(
  proseBlocks: readonly SectionProseBlock[],
  focusTexts: readonly string[],
): { readonly focusStart: number; readonly focusEnd: number } | null {
  const needles = focusTexts.map(normalizeMemoryMatchText).filter((needle) => needle.length >= 3);
  if (needles.length === 0) return null;

  let first = -1;
  let last = -1;
  for (let i = 0; i < proseBlocks.length; i += 1) {
    const haystack = normalizeMemoryMatchText(proseBlocks[i]!.text);
    if (!haystack) continue;
    if (needles.some((needle) => haystack.includes(needle) || (haystack.length >= 12 && needle.includes(haystack)))) {
      if (first < 0) first = i;
      last = i;
    }
  }
  return first < 0 ? null : { focusStart: first, focusEnd: last };
}

/** Locates the exact Markdown block span `[start, end)` inside `markdown` matching `queryText`. */
export function findMemoryProseBlockRange(
  markdown: string,
  queryText: string,
): { readonly start: number; readonly end: number } | null {
  const needle = normalizeMemoryMatchText(queryText);
  if (!markdown || needle.length < 2) return null;
  let best: { readonly start: number; readonly end: number; readonly score: number } | null = null;
  for (const block of splitSectionProseBlocks(markdown, 0, markdown.length)) {
    const haystack = normalizeMemoryMatchText(block.text);
    if (!haystack) continue;
    if (haystack === needle) return { start: block.start, end: block.end };
    const score = haystack.includes(needle)
      ? 100 + needle.length / Math.max(1, haystack.length)
      : haystack.length >= 12 && needle.includes(haystack)
        ? 80 + haystack.length / Math.max(1, needle.length)
        : 0;
    if (score > 0 && (!best || score > best.score)) best = { start: block.start, end: block.end, score };
  }
  return best ? { start: best.start, end: best.end } : null;
}

/** Extracts focus snippets from rich diff entries for a target section (`null` for preamble). */
export function resolveMemoryDiffFocusTexts(
  entries: readonly PageRichDiffEntry[],
  targetSectionId: string | null,
  clickedEntryIndex?: number | null,
): readonly string[] | undefined {
  if (typeof clickedEntryIndex === "number" && clickedEntryIndex >= 0 && clickedEntryIndex < entries.length) {
    const clicked = entries[clickedEntryIndex]!;
    if (clicked.kind !== "removed" && clicked.plainText.trim()) return [clicked.plainText.trim()];
  }
  const expectedBlockId = targetSectionId ?? "";
  const texts = entries
    .filter((entry) => entry.blockId === expectedBlockId && entry.kind !== "removed")
    .map((entry) => entry.plainText.trim())
    .filter(Boolean);
  return texts.length > 0 ? texts : undefined;
}

function selectProseSliceWindow(
  proseBlocks: readonly SectionProseBlock[],
  options?: MemorySliceOptions,
) {
  const focusRange = options?.focusTexts?.length ? findFocusBlockRange(proseBlocks, options.focusTexts) : null;
  const baseMax = options?.maxBlocks ?? (focusRange ? DEFAULT_FOCUSED_SLICE_MAX_BLOCKS : DEFAULT_SECTION_SLICE_MAX_BLOCKS);
  const focusStart = focusRange?.focusStart ?? 0;
  const focusEnd = focusRange?.focusEnd ?? 0;
  const minRequired = Math.max(1, Math.min(baseMax, focusEnd - focusStart + 1));
  let totalChars = 0;
  let count = 0;
  for (let i = focusStart; i < proseBlocks.length && count < baseMax; i += 1) {
    const len = proseBlocks[i]!.text.length;
    if (count >= minRequired && totalChars + len > MAX_SLICE_SOFT_CHARS) break;
    totalChars += len;
    count += 1;
  }
  const effectiveMax = Math.max(1, Math.min(baseMax, count));
  const contextBlocks = options?.contextBlocks ?? (focusRange ? DEFAULT_FOCUSED_CONTEXT_BLOCKS : effectiveMax);
  return memorySliceFocusWindow({
    blockCount: proseBlocks.length,
    focusStart,
    focusEnd,
    contextBlocks,
    maxBlocks: effectiveMax,
  });
}

/**
 * Extracts a strictly scoped, bounded Memory section slice via Z3-proved
 * `memorySliceFocusWindow`, never dumping whole pages when `blockId` is missing.
 */
export function extractMemorySectionSlice(
  body: string,
  blockId: string | null,
  options?: MemorySliceOptions,
): MemorySectionSlice | null {
  if (blockId === null || (blockId === "" && !options?.allowPreamble)) return null;

  const blocks = pageBlocks(body);
  const trimmedFullLen = body.trimEnd().length;

  if (blockId === "") {
    const preamble = blocks.find((block) => block.id === "" && block.depth === 0);
    if (!preamble) return null;
    const proseBlocks = splitSectionProseBlocks(body, preamble.start, preamble.end);
    if (proseBlocks.length === 0) return null;
    const win = selectProseSliceWindow(proseBlocks, options);
    const sliceStart = proseBlocks[win.startBlock]!.start;
    const sliceEnd = proseBlocks[win.endBlock]!.end;
    const sliceText = body.slice(sliceStart, sliceEnd).trimEnd();
    return {
      sectionId: null,
      sectionTitle: null,
      headingLine: null,
      headingIncludedInEdit: false,
      markdown: sliceText,
      editableMarkdown: sliceText,
      sectionStart: preamble.start,
      sectionEnd: preamble.end,
      sliceStart,
      sliceEnd,
      omittedBefore: win.omittedBefore,
      omittedAfter: win.omittedAfter,
      isPartialPage: sliceStart > 0 || sliceEnd < trimmedFullLen,
      isEmptyBody: false,
    };
  }

  const block = blocks.find((candidate) => candidate.id === blockId);
  const section = pageSection(body, blockId);
  if (!block || !section) return null;

  const headingLineEndInBlock = body.slice(block.start, block.end).indexOf("\n");
  const headingLineEnd = headingLineEndInBlock >= 0 ? block.start + headingLineEndInBlock + 1 : block.end;
  const firstLine = body.slice(block.start, headingLineEnd).replace(/\r?\n$/u, "");
  const headingLine = HEADING_LINE_RE.test(firstLine) ? firstLine : null;

  // Stay strictly inside `block.start..block.end` unless an explicitly referenced `##`+ container has no intro prose.
  let proseBlocks = splitSectionProseBlocks(body, headingLineEnd, block.end);
  if (proseBlocks.length === 0 && block.depth >= 2 && section.end > block.end && !options?.focusTexts?.length) {
    proseBlocks = splitSectionProseBlocks(body, headingLineEnd, section.end);
  }

  if (proseBlocks.length === 0) {
    const headingOnly = body.slice(block.start, block.end).trimEnd();
    return {
      sectionId: block.id,
      sectionTitle: block.title,
      headingLine,
      headingIncludedInEdit: true,
      markdown: headingOnly,
      editableMarkdown: headingOnly,
      sectionStart: section.start,
      sectionEnd: section.end,
      sliceStart: block.start,
      sliceEnd: block.start + headingOnly.length,
      omittedBefore: 0,
      omittedAfter: 0,
      isPartialPage: section.start > 0 || block.start + headingOnly.length < trimmedFullLen,
      isEmptyBody: true,
    };
  }

  const win = selectProseSliceWindow(proseBlocks, options);
  const headingIncludedInEdit = win.omittedBefore === 0;
  const sliceStart = headingIncludedInEdit ? block.start : proseBlocks[win.startBlock]!.start;
  const sliceEnd = proseBlocks[win.endBlock]!.end;
  const editableMarkdown = body.slice(sliceStart, sliceEnd).trimEnd();
  return {
    sectionId: block.id,
    sectionTitle: block.title,
    headingLine,
    headingIncludedInEdit,
    markdown: editableMarkdown,
    editableMarkdown,
    sectionStart: section.start,
    sectionEnd: section.end,
    sliceStart,
    sliceEnd,
    omittedBefore: win.omittedBefore,
    omittedAfter: win.omittedAfter,
    isPartialPage: section.start > 0 || sliceEnd < trimmedFullLen || win.omittedBefore > 0 || win.omittedAfter > 0,
    isEmptyBody: false,
  };
}

/** Guarantees a section edit retains its heading line for `PUT /pages/:pageId`. */
export function formatMemorySectionForSave(headingLine: string | null, editedText: string): string {
  const normalized = normalizeLineEndings(editedText);
  if (!headingLine) return `${normalized}\n`;
  const firstLine = normalized.trimStart().split("\n", 1)[0] ?? "";
  if (HEADING_LINE_RE.test(firstLine)) return `${normalized}\n`;
  return normalized ? `${headingLine}\n\n${normalized}\n` : `${headingLine}\n`;
}

/**
 * Reconstructs the lossless `PUT /pages/:pageId` payload for an in-place edit,
 * preserving every byte outside `[sliceStart, sliceEnd)` inside the enclosing section.
 */
export function buildMemorySliceSavePayload(
  pageBody: string,
  slice: MemorySectionSlice,
  editedText: string,
): { readonly sectionId?: string; readonly body: string } {
  const normalized = normalizeLineEndings(editedText);
  if (!slice.sectionId) {
    const combined = `${pageBody.slice(0, slice.sliceStart)}${normalized}${pageBody.slice(slice.sliceEnd)}`;
    return { body: combined.endsWith("\n") ? combined : `${combined}\n` };
  }
  if (slice.headingIncludedInEdit) {
    const replacement = formatMemorySectionForSave(slice.headingLine, normalized).trimEnd();
    const suffix = pageBody.slice(slice.sliceEnd, slice.sectionEnd).trimEnd();
    return {
      sectionId: slice.sectionId,
      body: suffix.trim() ? `${replacement}\n\n${suffix.trimStart()}\n` : `${replacement}\n`,
    };
  }
  const combined = `${pageBody.slice(slice.sectionStart, slice.sliceStart)}${normalized}${pageBody.slice(slice.sliceEnd, slice.sectionEnd)}`.trimEnd();
  return { sectionId: slice.sectionId, body: `${combined}\n` };
}

/** Computes both the save payload and the updated local `(nextPageBody, nextSlice)`. */
export function advanceMemorySliceAfterSave(
  pageBody: string,
  slice: MemorySectionSlice,
  editedText: string,
): {
  readonly payload: { readonly sectionId?: string; readonly body: string };
  readonly nextPageBody: string;
  readonly nextSlice: MemorySectionSlice;
} {
  const payload = buildMemorySliceSavePayload(pageBody, slice, editedText);
  const normalized = normalizeLineEndings(editedText);
  const replacement = slice.sectionId && slice.headingIncludedInEdit
    ? formatMemorySectionForSave(slice.headingLine, normalized).trimEnd()
    : normalized;
  const delta = replacement.length - (slice.sliceEnd - slice.sliceStart);
  const baseSlice = {
    ...slice,
    markdown: replacement,
    editableMarkdown: replacement,
    sliceEnd: slice.sliceStart + replacement.length,
  };
  if (!slice.sectionId) {
    return {
      payload,
      nextPageBody: payload.body,
      nextSlice: { ...baseSlice, sectionEnd: slice.sectionEnd + delta },
    };
  }
  const tail = pageBody.slice(slice.sectionEnd);
  const sep = tail.length > 0 && !tail.startsWith("\n") && !payload.body.endsWith("\n\n") ? "\n" : "";
  return {
    payload,
    nextPageBody: `${pageBody.slice(0, slice.sectionStart)}${payload.body}${sep}${tail}`,
    nextSlice: { ...baseSlice, sectionEnd: slice.sectionStart + payload.body.length },
  };
}

function closestSubstringIndex(haystack: string, needle: string, preferredOffset: number): number {
  if (!needle) return -1;
  let best = -1;
  let bestDist = Number.POSITIVE_INFINITY;
  for (let from = 0; from <= haystack.length - needle.length; ) {
    const idx = haystack.indexOf(needle, from);
    if (idx < 0) break;
    const dist = Math.abs(idx - preferredOffset);
    if (dist < bestDist) {
      best = idx;
      bestDist = dist;
    }
    from = idx + 1;
  }
  return best;
}

/**
 * Re-anchors `nextSlice` against an authoritative `serverBody` when a concurrent edit
 * shifted character offsets outside this slice, or returns `null` if rewritten.
 */
export function reconcileMemorySliceAgainstServerBody(
  serverBody: string,
  expectedPageBody: string,
  nextSlice: MemorySectionSlice,
): MemorySectionSlice | null {
  if (serverBody === expectedPageBody) return nextSlice;
  const needle = nextSlice.editableMarkdown;
  if (nextSlice.sectionId) {
    const sec = pageSection(serverBody, nextSlice.sectionId);
    if (!sec) return null;
    const relIdx = closestSubstringIndex(
      serverBody.slice(sec.start, sec.end),
      needle,
      Math.max(0, nextSlice.sliceStart - nextSlice.sectionStart),
    );
    if (relIdx < 0) return null;
    return {
      ...nextSlice,
      sectionStart: sec.start,
      sectionEnd: sec.end,
      sliceStart: sec.start + relIdx,
      sliceEnd: sec.start + relIdx + needle.length,
    };
  }
  const idx = closestSubstringIndex(serverBody, needle, nextSlice.sliceStart);
  if (idx < 0) return null;
  const firstHeading = serverBody.search(/^ {0,3}#{1,6}(?:[ \t]|$)/mu);
  return {
    ...nextSlice,
    sectionStart: 0,
    sectionEnd: Math.max(firstHeading >= 0 ? firstHeading : serverBody.length, idx + needle.length),
    sliceStart: idx,
    sliceEnd: idx + needle.length,
  };
}

/** Groups `PageEditGlimpse[]` by section `blockId` in page order. */
export function extractEditedMemorySlices(
  glimpses: readonly (PageEditGlimpse | PageRichDiffEntry)[],
): EditedMemorySliceTarget[] {
  const byBlock = new Map<string, {
    sectionTitle: string | null;
    focusTexts: string[];
    hasNonRemoval: boolean
  }>();
  for (const glimpse of glimpses) {
    let entry = byBlock.get(glimpse.blockId);
    if (!entry) {
      entry = { sectionTitle: glimpse.section || null, focusTexts: [], hasNonRemoval: false };
      byBlock.set(glimpse.blockId, entry);
    }
    if (glimpse.kind !== "removed") {
      entry.hasNonRemoval = true;
      const lineText = "plainText" in glimpse
        ? glimpse.plainText.trim()
        : glimpse.segments.filter((s) => s.change !== "removed").map((s) => s.text).join("").trim();
      if (lineText) entry.focusTexts.push(lineText);
    }
  }
  return Array.from(byBlock, ([blockId, entry]) => ({ blockId, ...entry }));
}

/** Drops a leading Markdown heading in display mode when already shown in the window header. */
export function stripRedundantLeadingHeading(
  markdown: string,
  pageTitle: string,
  sectionTitle: string | null,
): string {
  const trimmed = markdown.replace(/^\uFEFF/u, "").trimStart();
  const match = /^( {0,3}(#{1,6})[ \t]+([^\n]+?)(?:[ \t]+#+[ \t]*)?)(?:\r?\n|$)/u.exec(trimmed);
  if (!match) return markdown;
  const expected = sectionTitle ? sectionTitle.trim() : match[2]!.length === 1 ? pageTitle.trim() : null;
  if (!expected || match[3]!.trim().toLocaleLowerCase() !== expected.toLocaleLowerCase()) return markdown;
  const remainder = trimmed.slice(match[0].length).replace(/^\r?\n+/u, "");
  return remainder.length > 0 ? remainder : markdown;
}

export interface MemorySliceSaveQueue {
  enqueue(draft: string): Promise<void>;
  readonly busy: boolean;
  readonly hasPending: boolean;
}

/** Single-in-flight coalescing FIFO queue for Memory slice inline edits. */
export function createMemorySliceSaveQueue(execute: (draft: string) => Promise<void>): MemorySliceSaveQueue {
  let active = false;
  let pending: {
    draft: string;
    waiters: Array<{ resolve: () => void; reject: (error: unknown) => void }>
  } | null = null;

  const runDraft = (draft: string, waiters: Array<{
    resolve: () => void;
    reject: (error: unknown) => void
  }>) => {
    void execute(draft).then(
      () => {
        for (const waiter of waiters) waiter.resolve();
        drainNext();
      },
      (error: unknown) => {
        for (const waiter of waiters) waiter.reject(error);
        drainNext();
      },
    );
  };

  const drainNext = () => {
    const next = pending;
    if (!next) {
      active = false;
      return;
    }
    pending = null;
    runDraft(next.draft, next.waiters);
  };

  return {
    get busy() { return active || pending !== null; },
    get hasPending() { return pending !== null; },
    enqueue(draft: string): Promise<void> {
      return new Promise<void>((resolve, reject) => {
        if (!active) {
          active = true;
          runDraft(draft, [{ resolve, reject }]);
          return;
        }
        if (pending) {
          pending.draft = draft;
          pending.waiters.push({ resolve, reject });
        } else {
          pending = { draft, waiters: [{ resolve, reject }] };
        }
      });
    },
  };
}

const COMPACT_PREVIEW_CHAR_LIMIT = 140;

/** Produces a concise plain-text preview for resting Memory transclusions inside a Flow. */
export function compactMemoryPreviewText(markdown: string): {
  readonly text: string;
  readonly truncated: boolean
} {
  const raw = normalizeLineEndings(markdown).trim();
  if (!raw) return { text: "", truncated: false };
  const rawLines = raw.split("\n");
  const hasBlockStructure = rawLines.some((line) => /^ {0,3}(?:```|~~~|\|.*\|)/u.test(line));
  const nonEmptyCount = rawLines.filter((line) => line.trim().length > 0).length;
  const cleanedLines: string[] = [];
  for (const line of rawLines) {
    const trimmed = line.trim();
    if (!trimmed || /^(?:```|~~~)/u.test(trimmed) || /^\|?[\s:-]+(?:\|[\s:-]+)+\|?$/u.test(trimmed)) continue;
    const stripped = trimmed
      .replace(/^#{1,6}\s+/u, "")
      .replace(/^(?:[-*+]|\d+[.)])\s+/u, "")
      .replace(/^>\s?/u, "")
      .replace(/!?\[([^[\]]*)\]\([^()]*\)/gu, "$1")
      .replace(/[*_~`]+/gu, "")
      .replace(/\|/gu, " · ")
      .replace(/\s+/gu, " ")
      .replace(/^(?:·\s*)+|(?:·\s*)+$/gu, "")
      .trim();
    if (stripped) cleanedLines.push(stripped);
  }
  const text = cleanedLines.join(" · ").replace(/\s+/gu, " ").trim();
  return {
    text,
    truncated: hasBlockStructure || nonEmptyCount > 2 || text.length > COMPACT_PREVIEW_CHAR_LIMIT,
  };
}
