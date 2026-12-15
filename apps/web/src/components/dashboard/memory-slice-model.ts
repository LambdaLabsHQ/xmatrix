import { memorySliceFocusWindow } from "@xmatrix/core-mbt";
import { pageBlocks, pageSection, type PageEditGlimpse, type PageRichDiffEntry } from "@xmatrix/protocol";

/** Default maximum prose/list blocks rendered inside a section-reference Memory slice. */
export const DEFAULT_SECTION_SLICE_MAX_BLOCKS = 6;

/** Default maximum prose/list blocks rendered inside a diff-focused Memory slice. */
export const DEFAULT_FOCUSED_SLICE_MAX_BLOCKS = 5;

/** Default surrounding context blocks included before/after changed blocks in a long section. */
export const DEFAULT_FOCUSED_CONTEXT_BLOCKS = 1;

/** Soft character ceiling for extra context blocks around focused content in a Flow slice. */
export const MAX_SLICE_SOFT_CHARS = 1600;

/** Maximum initial live slices rendered inside a single PageEditCard before "+N more". */
export const MAX_VISIBLE_EDIT_SLICES = 3;

export interface SectionProseBlock {
  readonly start: number;
  readonly end: number;
  readonly text: string;
}

export interface MemorySliceOptions {
  /** Plain-text snippets from changed/added lines (e.g. from PageEditCard glimpses) to center the slice. */
  readonly focusTexts?: readonly string[];
  /** Allows slicing the depth-0 preamble before the first heading when `blockId === ""`. */
  readonly allowPreamble?: boolean;
  /** Hard cap on visible prose blocks inside the slice. */
  readonly maxBlocks?: number;
  /** Surrounding context blocks before/after focused blocks. */
  readonly contextBlocks?: number;
}

export interface MemorySectionSlice {
  /** Target section slug (`null` only for depth-0 preamble before the first heading). */
  readonly sectionId: string | null;
  readonly sectionTitle: string | null;
  readonly headingLine: string | null;
  /** Whether `editableMarkdown` starts at the section heading line (`sliceStart === sectionStart`). */
  readonly headingIncludedInEdit: boolean;
  /** Markdown rendered inside the Flow slice body. */
  readonly markdown: string;
  /** Exact source substring (`body.slice(sliceStart, sliceEnd)`) opened for lossless in-place editing. */
  readonly editableMarkdown: string;
  /** Character range of the enclosing `pageSection` (or preamble) in the full page body. */
  readonly sectionStart: number;
  readonly sectionEnd: number;
  /** Exact character range `[sliceStart, sliceEnd)` in the full page body represented by this slice. */
  readonly sliceStart: number;
  readonly sliceEnd: number;
  /** Number of prose blocks in this section omitted above the focused slice. */
  readonly omittedBefore: number;
  /** Number of prose blocks in this section omitted below the focused slice. */
  readonly omittedAfter: number;
  /** True when the Memory page has content outside this slice (other sections or omitted blocks). */
  readonly isPartialPage: boolean;
  /** True when the matched section contains only a heading with no body blocks. */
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
 * Splits a section's body range `[bodyStart, bodyEnd)` into atomic Markdown blocks
 * with exact character offsets in `fullBody`:
 * - Fenced code blocks remain a single atomic block (never split mid-fence).
 * - Contiguous pipe tables remain a single atomic block.
 * - Top-level list items split individually (keeping indented continuation lines attached)
 *   so long bulleted lists can focus tightly around the exact changed items.
 * - Blank lines separate paragraphs.
 */
export function splitSectionProseBlocks(
  fullBody: string,
  bodyStart: number,
  bodyEnd: number,
): SectionProseBlock[] {
  if (bodyStart >= bodyEnd) return [];
  const segment = fullBody.slice(bodyStart, bodyEnd);
  const lineMatches = segment.match(/[^\n]*\n|[^\n]+$/gu);
  if (!lineMatches || lineMatches.length === 0) return [];

  const blocks: SectionProseBlock[] = [];
  let cursor = bodyStart;
  let currentStart: number | null = null;
  let currentEnd = bodyStart;
  let currentKind: "prose" | "list" | "table" | "fence" | null = null;
  let fenceChar = "";
  let fenceLen = 0;

  const flush = () => {
    if (currentStart !== null && currentEnd > currentStart) {
      const text = fullBody.slice(currentStart, currentEnd).trimEnd();
      if (text.length > 0) {
        blocks.push({ start: currentStart, end: currentStart + text.length, text });
      }
    }
    currentStart = null;
    currentKind = null;
  };

  for (const rawLine of lineMatches) {
    const lineStart = cursor;
    const lineEnd = cursor + rawLine.length;
    cursor = lineEnd;
    const lineNoNl = rawLine.replace(/\r?\n$/u, "");
    const trimmed = lineNoNl.trim();

    if (currentKind === "fence") {
      currentEnd = lineEnd;
      const closeRe = new RegExp(`^ {0,3}${fenceChar}{${fenceLen},}[ \\t]*$`, "u");
      if (closeRe.test(lineNoNl)) {
        flush();
      }
      continue;
    }

    if (trimmed.length === 0) {
      flush();
      continue;
    }

    const fenceMatch = FENCE_OPEN_RE.exec(lineNoNl);
    if (fenceMatch) {
      flush();
      currentStart = lineStart;
      currentEnd = lineEnd;
      currentKind = "fence";
      fenceChar = fenceMatch[1]![0]!;
      fenceLen = fenceMatch[1]!.length;
      continue;
    }

    if (HEADING_LINE_RE.test(lineNoNl)) {
      flush();
      currentStart = lineStart;
      currentEnd = lineEnd;
      currentKind = "prose";
      flush();
      continue;
    }

    if (TABLE_ROW_RE.test(lineNoNl)) {
      if (currentKind !== "table") {
        flush();
        currentStart = lineStart;
        currentKind = "table";
      }
      currentEnd = lineEnd;
      continue;
    }

    if (TOP_LEVEL_LIST_ITEM_RE.test(lineNoNl)) {
      flush();
      currentStart = lineStart;
      currentEnd = lineEnd;
      currentKind = "list";
      continue;
    }

    if (currentKind === "list") {
      // Indented lines continue the current top-level list item; unindented non-list starts a new block.
      if (/^(?:[ \t]{2,}|\t)/u.test(lineNoNl)) {
        currentEnd = lineEnd;
        continue;
      }
      flush();
    } else if (currentKind === "table") {
      flush();
    }

    if (currentStart === null) {
      currentStart = lineStart;
      currentKind = "prose";
    }
    currentEnd = lineEnd;
  }

  flush();
  return blocks;
}

function findFocusBlockRange(
  proseBlocks: readonly SectionProseBlock[],
  focusTexts: readonly string[],
): { readonly focusStart: number; readonly focusEnd: number } | null {
  const needles = focusTexts
    .map(normalizeMemoryMatchText)
    .filter((needle) => needle.length >= 3);
  if (needles.length === 0) return null;

  let first = -1;
  let last = -1;
  for (let i = 0; i < proseBlocks.length; i += 1) {
    const haystack = normalizeMemoryMatchText(proseBlocks[i]!.text);
    if (!haystack) continue;
    const matched = needles.some((needle) =>
      haystack.includes(needle) || (haystack.length >= 12 && needle.includes(haystack)),
    );
    if (matched) {
      if (first < 0) first = i;
      last = i;
    }
  }
  if (first < 0) return null;
  return { focusStart: first, focusEnd: last };
}

/**
 * Locates the exact Markdown block span `[start, end)` inside `markdown` matching `queryText`,
 * so clicking a diff block inside a multi-block slice maps the caret into that exact block.
 */
export function findMemoryProseBlockRange(
  markdown: string,
  queryText: string,
): { readonly start: number; readonly end: number } | null {
  const needle = normalizeMemoryMatchText(queryText);
  if (!markdown || needle.length < 2) return null;
  const proseBlocks = splitSectionProseBlocks(markdown, 0, markdown.length);
  if (proseBlocks.length === 0) return null;

  let best: { readonly start: number; readonly end: number; readonly score: number } | null = null;
  for (const block of proseBlocks) {
    const haystack = normalizeMemoryMatchText(block.text);
    if (!haystack) continue;
    if (haystack === needle) {
      return { start: block.start, end: block.end };
    }
    let score = 0;
    if (haystack.includes(needle)) {
      score = 100 + needle.length / Math.max(1, haystack.length);
    } else if (haystack.length >= 12 && needle.includes(haystack)) {
      score = 80 + haystack.length / Math.max(1, needle.length);
    }
    if (score > 0 && (!best || score > best.score)) {
      best = { start: block.start, end: block.end, score };
    }
  }
  return best ? { start: best.start, end: best.end } : null;
}

/**
 * Extracts focus snippets from rich diff entries for a target section (`targetSectionId` or `null`
 * for preamble). When `clickedEntryIndex` points to a live entry, prioritizes that clicked entry
 * so opening inline WYSIWYG editing from a diff centers directly on the clicked paragraph.
 */
export function resolveMemoryDiffFocusTexts(
  entries: readonly PageRichDiffEntry[],
  targetSectionId: string | null,
  clickedEntryIndex?: number | null,
): readonly string[] | undefined {
  if (typeof clickedEntryIndex === "number" && clickedEntryIndex >= 0 && clickedEntryIndex < entries.length) {
    const clicked = entries[clickedEntryIndex]!;
    if (clicked.kind !== "removed") {
      const clickedText = clicked.plainText.trim();
      if (clickedText.length > 0) return [clickedText];
    }
  }
  const expectedBlockId = targetSectionId ?? "";
  const texts = entries
    .filter((entry) => entry.blockId === expectedBlockId && entry.kind !== "removed")
    .map((entry) => entry.plainText.trim())
    .filter((text) => text.length > 0);
  return texts.length > 0 ? texts : undefined;
}

function capMaxBlocksByCharBudget(
  proseBlocks: readonly SectionProseBlock[],
  focusStart: number,
  focusEnd: number,
  requestedMaxBlocks: number,
): number {
  const minRequired = Math.max(1, Math.min(requestedMaxBlocks, focusEnd - focusStart + 1));
  let totalChars = 0;
  let count = 0;
  for (let i = focusStart; i < proseBlocks.length && count < requestedMaxBlocks; i += 1) {
    const len = proseBlocks[i]!.text.length;
    if (count >= minRequired && totalChars + len > MAX_SLICE_SOFT_CHARS) {
      break;
    }
    totalChars += len;
    count += 1;
  }
  return Math.max(1, Math.min(requestedMaxBlocks, count));
}

/**
 * Extracts a strictly scoped, bounded Memory section slice.
 *
 * Unlike legacy whole-page fallback, this function NEVER returns the entire page body when
 * `blockId` is null, empty (without `allowPreamble`), or missing from the document.
 * Long sections are bounded through Z3-proved `memorySliceFocusWindow`, preserving exact
 * character offsets `[sliceStart, sliceEnd)` inside `[sectionStart, sectionEnd)` for lossless saving.
 */
export function extractMemorySectionSlice(
  body: string,
  blockId: string | null,
  options?: MemorySliceOptions,
): MemorySectionSlice | null {
  if (blockId === null) return null;
  if (blockId === "" && !options?.allowPreamble) return null;

  const blocks = pageBlocks(body);
  const trimmedFullLen = body.trimEnd().length;

  // Depth-0 preamble before the first heading (only when explicitly requested by a preamble edit).
  if (blockId === "") {
    const preamble = blocks.find((block) => block.id === "" && block.depth === 0);
    if (!preamble) return null;
    const proseBlocks = splitSectionProseBlocks(body, preamble.start, preamble.end);
    if (proseBlocks.length === 0) return null;

    const focusRange = options?.focusTexts?.length
      ? findFocusBlockRange(proseBlocks, options.focusTexts)
      : null;
    const baseMax = options?.maxBlocks
      ?? (focusRange ? DEFAULT_FOCUSED_SLICE_MAX_BLOCKS : DEFAULT_SECTION_SLICE_MAX_BLOCKS);
    const focusStart = focusRange?.focusStart ?? 0;
    const focusEnd = focusRange?.focusEnd ?? 0;
    const effectiveMax = capMaxBlocksByCharBudget(proseBlocks, focusStart, focusEnd, baseMax);
    const contextBlocks = options?.contextBlocks
      ?? (focusRange ? DEFAULT_FOCUSED_CONTEXT_BLOCKS : effectiveMax);
    const win = memorySliceFocusWindow({
      blockCount: proseBlocks.length,
      focusStart,
      focusEnd,
      contextBlocks,
      maxBlocks: effectiveMax,
    });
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

  const rawHeadingBlock = body.slice(block.start, block.end);
  const headingLineEndInBlock = rawHeadingBlock.indexOf("\n");
  const headingLineEnd = headingLineEndInBlock >= 0
    ? block.start + headingLineEndInBlock + 1
    : block.end;
  const firstLine = body.slice(block.start, headingLineEnd).replace(/\r?\n$/u, "");
  const headingLine = HEADING_LINE_RE.test(firstLine) ? firstLine : null;

  // By default stay strictly inside `block.start..block.end` (stopping before any child heading)
  // so `# H1` never drags in the whole document and `## H2` intro edits never drag in 20 `###` subsections.
  // Exception: when a `##`+ container heading has NO intro prose of its own and was explicitly referenced
  // (no diff focusTexts), slice into its immediate section content (still bounded by `memorySliceFocusWindow`).
  let candidateEnd = block.end;
  let proseBlocks = splitSectionProseBlocks(body, headingLineEnd, candidateEnd);
  if (
    proseBlocks.length === 0
    && block.depth >= 2
    && section.end > block.end
    && !options?.focusTexts?.length
  ) {
    candidateEnd = section.end;
    proseBlocks = splitSectionProseBlocks(body, headingLineEnd, candidateEnd);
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
      isPartialPage: section.start > 0 || (block.start + headingOnly.length) < trimmedFullLen,
      isEmptyBody: true,
    };
  }

  const focusRange = options?.focusTexts?.length
    ? findFocusBlockRange(proseBlocks, options.focusTexts)
    : null;
  const baseMax = options?.maxBlocks
    ?? (focusRange ? DEFAULT_FOCUSED_SLICE_MAX_BLOCKS : DEFAULT_SECTION_SLICE_MAX_BLOCKS);
  const focusStart = focusRange?.focusStart ?? 0;
  const focusEnd = focusRange?.focusEnd ?? 0;
  const effectiveMax = capMaxBlocksByCharBudget(proseBlocks, focusStart, focusEnd, baseMax);
  const contextBlocks = options?.contextBlocks
    ?? (focusRange ? DEFAULT_FOCUSED_CONTEXT_BLOCKS : effectiveMax);
  const win = memorySliceFocusWindow({
    blockCount: proseBlocks.length,
    focusStart,
    focusEnd,
    contextBlocks,
    maxBlocks: effectiveMax,
  });

  const headingIncludedInEdit = win.omittedBefore === 0;
  const sliceStart = headingIncludedInEdit ? block.start : proseBlocks[win.startBlock]!.start;
  const sliceEnd = proseBlocks[win.endBlock]!.end;
  const editableMarkdown = body.slice(sliceStart, sliceEnd).trimEnd();
  // Display always leads cleanly with the visible slice content; when earlier blocks in this
  // section were omitted, the slice header already names the section and the body shows a top cue.
  const markdown = editableMarkdown;

  return {
    sectionId: block.id,
    sectionTitle: block.title,
    headingLine,
    headingIncludedInEdit,
    markdown,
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

/**
 * Guarantees a section edit retains its heading line so `PUT /pages/:pageId`
 * section replacement succeeds even if the author edits only the prose lines.
 */
export function formatMemorySectionForSave(headingLine: string | null, editedText: string): string {
  const normalized = editedText.replace(/\r\n?/gu, "\n").trimEnd();
  if (!headingLine) return `${normalized}\n`;
  const firstLine = normalized.trimStart().split("\n", 1)[0] ?? "";
  if (HEADING_LINE_RE.test(firstLine)) {
    return `${normalized}\n`;
  }
  return normalized ? `${headingLine}\n\n${normalized}\n` : `${headingLine}\n`;
}

/**
 * Reconstructs the lossless `PUT /pages/:pageId` payload for an in-place edit of a scoped slice.
 *
 * Preserves every byte outside `[slice.sliceStart, slice.sliceEnd)` inside the enclosing
 * `pageSection` — including omitted earlier/later paragraphs AND deeper `###` subsections —
 * preventing data loss when `replacePageSection` replaces `[sectionStart, sectionEnd)`.
 */
export function buildMemorySliceSavePayload(
  pageBody: string,
  slice: MemorySectionSlice,
  editedText: string,
): { readonly sectionId?: string; readonly body: string } {
  const normalized = editedText.replace(/\r\n?/gu, "\n").trimEnd();

  if (!slice.sectionId) {
    const prefix = pageBody.slice(0, slice.sliceStart);
    const suffix = pageBody.slice(slice.sliceEnd);
    const combined = `${prefix}${normalized}${suffix}`;
    return { body: combined.endsWith("\n") ? combined : `${combined}\n` };
  }

  if (slice.headingIncludedInEdit) {
    const replacement = formatMemorySectionForSave(slice.headingLine, normalized).trimEnd();
    const suffix = pageBody.slice(slice.sliceEnd, slice.sectionEnd).trimEnd();
    const nextSection = suffix.trim().length > 0
      ? `${replacement}\n\n${suffix.trimStart()}\n`
      : `${replacement}\n`;
    return {
      sectionId: slice.sectionId,
      body: nextSection,
    };
  }

  // Focused mid/tail excerpt: splice strictly into `[sliceStart, sliceEnd)` while keeping
  // heading + earlier untouched blocks (`prefix`) and trailing blocks/subsections (`suffix`) intact.
  const prefix = pageBody.slice(slice.sectionStart, slice.sliceStart);
  const suffix = pageBody.slice(slice.sliceEnd, slice.sectionEnd);
  const combined = `${prefix}${normalized}${suffix}`.trimEnd();
  return {
    sectionId: slice.sectionId,
    body: `${combined}\n`,
  };
}

/**
 * Computes both the `PUT /pages/:pageId` payload and the updated local `(nextPageBody, nextSlice)`
 * so consecutive auto-saves inside a single open WYSIWYG editing session splice cleanly without
 * offset drift or heading duplication.
 */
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
  const normalized = editedText.replace(/\r\n?/gu, "\n").trimEnd();
  const replacement = slice.sectionId && slice.headingIncludedInEdit
    ? formatMemorySectionForSave(slice.headingLine, normalized).trimEnd()
    : normalized;
  const delta = replacement.length - (slice.sliceEnd - slice.sliceStart);

  if (!slice.sectionId) {
    return {
      payload,
      nextPageBody: payload.body,
      nextSlice: {
        ...slice,
        markdown: replacement,
        editableMarkdown: replacement,
        sliceEnd: slice.sliceStart + replacement.length,
        sectionEnd: slice.sectionEnd + delta,
      },
    };
  }

  const tail = pageBody.slice(slice.sectionEnd);
  const sep = tail.length > 0 && !tail.startsWith("\n") && !payload.body.endsWith("\n\n") ? "\n" : "";
  const nextPageBody = `${pageBody.slice(0, slice.sectionStart)}${payload.body}${sep}${tail}`;
  return {
    payload,
    nextPageBody,
    nextSlice: {
      ...slice,
      markdown: replacement,
      editableMarkdown: replacement,
      sliceEnd: slice.sliceStart + replacement.length,
      sectionEnd: slice.sectionStart + payload.body.length,
    },
  };
}

function closestSubstringIndex(haystack: string, needle: string, preferredOffset: number): number {
  if (!needle) return -1;
  let best = -1;
  let bestDist = Number.POSITIVE_INFINITY;
  let from = 0;
  while (from <= haystack.length - needle.length) {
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
 * Re-anchors `nextSlice` against an authoritative `serverBody` returned by `PUT /pages/:pageId`
 * when a concurrent edit shifted character offsets outside this slice. Returns `null` if the
 * edited slice itself was concurrently rewritten and must be re-extracted from scratch.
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
    const secText = serverBody.slice(sec.start, sec.end);
    const preferredRel = Math.max(0, nextSlice.sliceStart - nextSlice.sectionStart);
    const relIdx = closestSubstringIndex(secText, needle, preferredRel);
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
  const preambleEnd = firstHeading >= 0 ? firstHeading : serverBody.length;
  return {
    ...nextSlice,
    sectionStart: 0,
    sectionEnd: Math.max(preambleEnd, idx + needle.length),
    sliceStart: idx,
    sliceEnd: idx + needle.length,
  };
}

/**
 * Groups `PageEditGlimpse[]` by section `blockId` in page order so `PageEditCard` renders
 * one precise, focused live Memory slice per changed section instead of only the first section
 * or falling back to the entire page.
 */
export function extractEditedMemorySlices(
  glimpses: readonly (PageEditGlimpse | PageRichDiffEntry)[],
): EditedMemorySliceTarget[] {
  const order: string[] = [];
  const byBlock = new Map<string, {
    sectionTitle: string | null;
    focusTexts: string[];
    hasNonRemoval: boolean;
  }>();

  for (const glimpse of glimpses) {
    const key = glimpse.blockId;
    let entry = byBlock.get(key);
    if (!entry) {
      entry = {
        sectionTitle: glimpse.section || null,
        focusTexts: [],
        hasNonRemoval: false,
      };
      byBlock.set(key, entry);
      order.push(key);
    }
    if (glimpse.kind !== "removed") {
      entry.hasNonRemoval = true;
      const lineText = "plainText" in glimpse
        ? glimpse.plainText.trim()
        : glimpse.segments
          .filter((segment) => segment.change !== "removed")
          .map((segment) => segment.text)
          .join("")
          .trim();
      if (lineText) {
        entry.focusTexts.push(lineText);
      }
    }
  }

  return order.map((blockId) => {
    const entry = byBlock.get(blockId)!;
    return {
      blockId,
      sectionTitle: entry.sectionTitle,
      focusTexts: entry.focusTexts,
      hasNonRemoval: entry.hasNonRemoval,
    };
  });
}

/**
 * Drops a leading Markdown heading in display mode when the window header already
 * renders the exact same page title or section heading, preserving the raw heading for edits.
 */
export function stripRedundantLeadingHeading(
  markdown: string,
  pageTitle: string,
  sectionTitle: string | null,
): string {
  const trimmed = markdown.replace(/^\uFEFF/u, "").trimStart();
  const match = /^( {0,3}(#{1,6})[ \t]+([^\n]+?)(?:[ \t]+#+[ \t]*)?)(?:\r?\n|$)/u.exec(trimmed);
  if (!match) return markdown;
  const level = match[2]!.length;
  const headingText = match[3]!.trim();
  const expected = sectionTitle ? sectionTitle.trim() : level === 1 ? pageTitle.trim() : null;
  if (!expected || headingText.toLocaleLowerCase() !== expected.toLocaleLowerCase()) {
    return markdown;
  }
  const remainder = trimmed.slice(match[0].length).replace(/^\r?\n+/u, "");
  return remainder.length > 0 ? remainder : markdown;
}

export interface MemorySliceSaveQueue {
  /** Serializes saves one at a time, coalescing intermediate drafts into the latest queued draft. */
  enqueue(draft: string): Promise<void>;
  /** True while a save is running or another draft is queued behind it. */
  readonly busy: boolean;
  /** True when a newer draft is queued behind the currently running save. */
  readonly hasPending: boolean;
}

/**
 * Single-in-flight coalescing FIFO queue for Memory slice inline edits:
 * prevents concurrent pause + blur saves from racing with the same `headRevision`
 * or clearing optimistic UI state prematurely before the latest draft settles.
 */
export function createMemorySliceSaveQueue(
  execute: (draft: string) => Promise<void>,
): MemorySliceSaveQueue {
  let active = false;
  let pending: {
    draft: string;
    waiters: Array<{ resolve: () => void; reject: (error: unknown) => void }>;
  } | null = null;

  const drainNext = () => {
    const next = pending;
    if (!next) {
      active = false;
      return;
    }
    pending = null;
    void execute(next.draft).then(
      () => {
        for (const waiter of next.waiters) waiter.resolve();
        drainNext();
      },
      (error: unknown) => {
        for (const waiter of next.waiters) waiter.reject(error);
        drainNext();
      },
    );
  };

  return {
    get busy() {
      return active || pending !== null;
    },
    get hasPending() {
      return pending !== null;
    },
    enqueue(draft: string): Promise<void> {
      if (!active) {
        active = true;
        return new Promise<void>((resolve, reject) => {
          void execute(draft).then(
            () => {
              resolve();
              drainNext();
            },
            (error: unknown) => {
              reject(error);
              drainNext();
            },
          );
        });
      }
      return new Promise<void>((resolve, reject) => {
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

/**
 * Produces a concise plain-text preview for resting Memory transclusions inside
 * a Flow so embedded `page:<id>#<section>` slices stay 1–2 lines tall until
 * expanded or clicked to edit.
 */
export function compactMemoryPreviewText(markdown: string): {
  readonly text: string;
  readonly truncated: boolean;
} {
  const raw = markdown.replace(/\r\n?/gu, "\n").trim();
  if (!raw) return { text: "", truncated: false };
  const rawLines = raw.split("\n");
  const hasBlockStructure = rawLines.some((line) =>
    /^ {0,3}(?:```|~~~|\|.*\|)/u.test(line),
  );
  const nonEmptyLines = rawLines.filter((line) => line.trim().length > 0);
  const cleanedLines: string[] = [];
  let inFence = false;
  for (const line of rawLines) {
    const trimmed = line.trim();
    if (/^(?:```|~~~)/u.test(trimmed)) {
      inFence = !inFence;
      continue;
    }
    if (!trimmed) continue;
    // Skip markdown table divider rows like `| --- | --- |`.
    if (/^\|?[\s:-]+(?:\|[\s:-]+)+\|?$/u.test(trimmed)) continue;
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
  const truncated =
    hasBlockStructure || nonEmptyLines.length > 2 || text.length > COMPACT_PREVIEW_CHAR_LIMIT;
  return { text, truncated };
}
