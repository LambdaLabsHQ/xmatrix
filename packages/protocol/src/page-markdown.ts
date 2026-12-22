import { trimJsWhitespaceEndIndex, trimOuterChar } from "@xmatrix/core-mbt";
import { diff3Merge, diffComm, diffIndices } from "node-diff3";
import {
  assignChannelOutlineSectionSlugs,
  parseChannelDocumentHash,
  resolveChannelSectionAddress,
  slugifyChannelDocumentHeading,
} from "./channel-document-address.js";
import { plainOutlineHeadingText } from "./channel-document.js";
import { stripMarkdownImages } from "./conversation-name.js";
import { trimEnd } from "./field-validation.js";
import { stripHtmlTags } from "./html-text.js";
import { extensionForMediaType, PAGE_MEDIA_TYPES } from "./media-types.js";
import { extractShareShortIds } from "./public-share-url.js";

/**
 * Markdown helpers shared by the page live session, the Web editor and the
 * CLI (docs/design/pages-and-conversations.md). A page's blocks are its
 * headings: a block id is the heading's slug, unique within the page.
 */

export interface PageBlock {
  /** Heading slug, unique within the page ('' for text before the first heading). */
  id: string;
  title: string;
  depth: number;
  /** Character offsets of the section: heading line through the line before the next heading of any depth. */
  start: number;
  end: number;
}

// Keep the whole marker run out of the tail, even when a malformed line fails.
const FENCE = /^ {0,3}(`{3,}(?!`)|~{3,}(?!~))(.*)$/u;
// CommonMark ATX heading: up to 3 leading spaces (never tabs, which open indented code blocks),
// 1-6 `#`, then optional space/tab + text (empty headings like `##` are valid CommonMark headings).
const HEADING = /^ {0,3}(#{1,6})(?:[ \t]+(.*)|[ \t]*)$/u;
const SETEXT_UNDERLINE = /^ {0,3}(=+|-+)[ \t]*$/u;
const NON_SETEXT_LINE = /^(?: {4}|\t| {0,3}(?:>|#{1,6}(?:[ \t]|$)|[-+*][ \t]|\d{1,9}[.)][ \t]|(?:[*_-][ \t]*){3,}$))/u;

/** A heading line's text: no surrounding blanks or closing `#` run. */
function headingText(raw: string): string {
  return trimEnd(raw.trim(), "#").trimEnd();
}

/** GitHub-style heading slug. */
export function pageHeadingSlug(text: string): string {
  return stripHtmlTags(text.trim().toLowerCase())
    .replace(/[^\p{L}\p{N}\s_-]/gu, "")
    .replace(/\s/gu, "-")
    .slice(0, 180);
}

function nextFenceState(fence: string | null, line: string): { fence: string | null; isFence: boolean } {
  const fenceMatch = FENCE.exec(line);
  if (!fenceMatch) return { fence, isFence: false };
  const marker = fenceMatch[1]!;
  if (fence === null) {
    return {
      fence: marker[0] !== "`" || !fenceMatch[2]!.includes("`") ? marker : null,
      isFence: true,
    };
  }
  if (marker[0] === fence[0] && marker.length >= fence.length && !fenceMatch[2]!.trim()) {
    return { fence: null, isFence: true };
  }
  return { fence, isFence: true };
}

/** Each line with its offsets, and whether it is prose: outside fenced code and not a fence itself. */
export function* markdownLines(markdown: string): Generator<{ line: string; offset: number; end: number; prose: boolean }> {
  let offset = 0;
  let fence: string | null = null;
  const lines = markdown.split("\n");
  for (let index = 0; index < lines.length; index++) {
    const line = lines[index]!;
    const end = offset + line.length + (index < lines.length - 1 ? 1 : 0);
    const next = nextFenceState(fence, line);
    fence = next.fence;
    yield { line, offset, end, prose: fence === null && !next.isFence };
    offset = end;
  }
}

/** A top-level heading line, `# Title`, or `#` alone: a heading with no text. */
const TITLE_LINE = /^ {0,3}#(?:[ \t]([^\n]*))?$/u;

/**
 * The line that names a page (pages-live-document.md §4.1): its document's first top-level heading
 * outside fenced code, wherever it stands, so a note or a stray line above it does not unname the page.
 * `title` is '' when that heading is empty: the page has no name until it is written. `start` and `end`
 * bound the line without its newline. `data.page_title` reads the same line in SQL.
 */
export function pageTitleLine(markdown: string): { title: string; start: number; end: number } | null {
  for (const { line, offset, prose } of markdownLines(markdown)) {
    const heading = prose ? TITLE_LINE.exec(line) : null;
    if (heading) {
      return { title: trimEnd((heading[1] ?? "").replace(/^[ \t]+/u, ""), " \t\r"), start: offset, end: offset + line.length };
    }
  }
  return null;
}

/**
 * Normalizes a raw page heading into a reader-facing page title.
 * Strips Markdown image embeds (for example `![image.png](xmatrix:page-media/...)`
 * pasted into an opening heading) in linear time so raw media syntax never surfaces
 * as a page title or pollutes auto-linking; returns `null` when no text remains.
 */
export function sanitizePageTitle(raw: string | null | undefined): string | null {
  if (typeof raw !== "string") return null;
  const stripped = stripMarkdownImages(raw);
  const cleaned = stripped !== raw ? stripped.replace(/\s+/gu, " ").trim() : raw.trim();
  return cleaned.length > 0 ? cleaned : null;
}

function findExactSectionMatch<T extends { readonly text: string }>(
  entries: readonly T[],
  slug: string,
  occurrence: number,
): T | null {
  const normalizedSlug = slugifyChannelDocumentHeading(slug);
  const assigned = assignChannelOutlineSectionSlugs(entries);
  for (let i = 0; i < entries.length; i += 1) {
    if (assigned[i]!.slug === normalizedSlug && assigned[i]!.occurrence === occurrence) {
      return entries[i]!;
    }
  }
  return null;
}

/**
 * Resolves a URL fragment (`#section:<slug>[~N]` or plain `#<blockId>`) against a Page's
 * actual Markdown headings, returning the authoritative `pageBlocks()` block ID.
 *
 * Checks exact `(slug, occurrence)` against raw heading titles first (matching the workspace
 * editor's live `pageDocBlocks` outline), then exact `(slug, occurrence)` against stripped
 * display text (`plainOutlineHeadingText`), and only falls back to the first matching slug
 * if both exact lookups miss.
 */
export function resolvePageBlockIdForHash(markdown: string, rawFragment: string): string {
  const cleaned = (rawFragment.startsWith("#") ? rawFragment.slice(1) : rawFragment).trim();
  if (!cleaned) return "";
  const blocks = pageBlocks(markdown).filter((block) => block.depth >= 1);
  const parsed = parseChannelDocumentHash(`#${cleaned}`);
  if (parsed?.kind === "section") {
    const outlineBlocks = blocks.filter((block) => block.depth <= 3);
    const rawEntries = outlineBlocks.map((block) => ({ id: block.id, text: block.title }));
    const plainEntries = outlineBlocks.map((block) => ({ id: block.id, text: plainOutlineHeadingText(block.title) }));
    const matched =
      findExactSectionMatch(rawEntries, parsed.slug, parsed.occurrence)
      ?? findExactSectionMatch(plainEntries, parsed.slug, parsed.occurrence)
      ?? resolveChannelSectionAddress(rawEntries, parsed)
      ?? resolveChannelSectionAddress(plainEntries, parsed);
    return matched ? matched.id : parsed.slug;
  }
  const lowered = cleaned.toLowerCase();
  const exact = blocks.find((block) => block.id.toLowerCase() === lowered);
  return exact ? exact.id : cleaned;
}

/** The page's sections, in order; duplicate slugs get -1, -2 suffixes as on GitHub. */
export function pageBlocks(markdown: string): PageBlock[] {
  const blocks: PageBlock[] = [];
  const seen = new Map<string, number>();
  const lineEntries = [...markdownLines(markdown)];
  let current: PageBlock | null = null;
  for (let i = 0; i < lineEntries.length; i += 1) {
    const { line, offset, end: lineEnd, prose } = lineEntries[i]!;
    const heading = prose ? HEADING.exec(line) : null;
    let matchedTitle: string | null = null;
    let matchedDepth = 0;
    let matchedEnd = lineEnd;
    if (heading) {
      matchedTitle = headingText(heading[2] ?? "");
      matchedDepth = heading[1]!.length;
    } else if (
      prose
      && line.trim().length > 0
      && !NON_SETEXT_LINE.test(line)
      && i + 1 < lineEntries.length
      && lineEntries[i + 1]!.prose
    ) {
      const underline = SETEXT_UNDERLINE.exec(lineEntries[i + 1]!.line);
      if (underline) {
        matchedTitle = line.trim();
        matchedDepth = underline[1]![0] === "=" ? 1 : 2;
        matchedEnd = lineEntries[i + 1]!.end;
        i += 1;
      }
    }
    if (matchedTitle !== null) {
      if (current) current.end = offset;
      const base = pageHeadingSlug(matchedTitle) || "section";
      const count = seen.get(base) ?? 0;
      seen.set(base, count + 1);
      current = { id: count ? `${base}-${count}` : base, title: matchedTitle, depth: matchedDepth,
        start: offset, end: matchedEnd };
      blocks.push(current);
    } else if (!current && line.trim()) {
      current = { id: "", title: "", depth: 0, start: 0, end: lineEnd };
      blocks.push(current);
    }
    if (current) current.end = matchedEnd;
  }
  return blocks;
}

/**
 * The titles of the top sections (heading depth 1 or 2) in `before` that
 * `after` no longer has, in page order: what a whole-document edit removed,
 * or renamed, at the level a reader would miss.
 */
export function pageRemovedSections(before: string, after: string): string[] {
  const top = (markdown: string) => pageBlocks(markdown).filter((block) => block.depth === 1 || block.depth === 2);
  const kept = new Set(top(after).map((block) => block.title.trim()));
  return [...new Set(top(before).map((block) => block.title.trim()).filter((title) => !kept.has(title)))];
}

/** One heading of a page with the size of what stands under it, deeper headings included. */
export interface PageOutlineEntry { id: string; title: string; depth: number; chars: number }

/**
 * A section as a reader means it: its heading and everything under it, deeper headings included, up
 * to the next heading of its depth or shallower. '' is the text before the first heading.
 */
export function pageSection(markdown: string, id: string): { start: number; end: number; title: string; depth: number } | null {
  const blocks = pageBlocks(markdown);
  const index = blocks.findIndex((block) => block.id === id);
  if (index < 0) return null;
  const block = blocks[index]!;
  const next = blocks.slice(index + 1).find((later) => block.depth === 0 || later.depth <= block.depth);
  return { start: block.start, end: next ? next.start : markdown.length, title: block.title, depth: block.depth };
}

/** The page's headings in order, each with the characters its section holds. */
export function pageOutline(markdown: string): PageOutlineEntry[] {
  return pageBlocks(markdown).map((block) => {
    const section = pageSection(markdown, block.id)!;
    return { id: block.id, title: block.title, depth: block.depth, chars: Array.from(markdown.slice(section.start, section.end)).length };
  });
}

/**
 * `markdown` with one section rewritten and every other character as it was; null when the page has no
 * such section. The blank lines that set the section off from the next one are kept.
 */
export function replacePageSection(markdown: string, id: string, text: string): string | null {
  const section = pageSection(markdown, id);
  if (!section) return null;
  const sectionSlice = markdown.slice(section.start, section.end);
  const tail = sectionSlice.slice(trimJsWhitespaceEndIndex(sectionSlice));
  const written = trimEnd(text, " \t\r\n");
  return `${markdown.slice(0, section.start)}${written}${tail || (section.end < markdown.length ? "\n" : "")}${markdown.slice(section.end)}`;
}

/** The block containing a character offset, or '' before the first heading. */
export function pageBlockAt(markdown: string, offset: number): string {
  let id = "";
  for (const block of pageBlocks(markdown)) {
    if (block.start <= offset) id = block.id;
    else break;
  }
  return id;
}

/** Block ids whose section text differs between two versions of a page. */
export function pageChangedBlocks(before: string, after: string): string[] {
  const text = (markdown: string) => new Map(pageBlocks(markdown)
    .map((block) => [block.id, markdown.slice(block.start, block.end)]));
  const a = text(before);
  const b = text(after);
  const changed = new Set<string>();
  for (const [id, section] of b) if (a.get(id) !== section) changed.add(id);
  for (const id of a.keys()) if (!b.has(id)) changed.add(id);
  return [...changed];
}

function lines(text: string): string[] {
  // Keep line terminators so joining reproduces the text exactly.
  return text.match(/[^\n]*\n|[^\n]+$/gu) ?? [];
}

export type PageMergeResult =
  | { ok: true; text: string }
  | { ok: false; conflicts: number };

/**
 * Line-based three-way merge: `ours` and `theirs` both started from `base`.
 * Non-overlapping changes combine; overlapping, different changes conflict.
 */
export function mergePageText(base: string, ours: string, theirs: string): PageMergeResult {
  if (ours === theirs || theirs === base) return { ok: true, text: ours };
  if (ours === base) return { ok: true, text: theirs };
  const regions = diff3Merge(lines(ours), lines(base), lines(theirs), { excludeFalseConflicts: true });
  let conflicts = 0;
  let text = "";
  for (const region of regions) {
    if (region.ok) text += region.ok.join("");
    else conflicts++;
  }
  return conflicts ? { ok: false, conflicts } : { ok: true, text };
}

/** Words for merging: line breaks, runs of other space, a CJK character each, runs of letters and digits, or one other character. */
const MERGE_WORD = /\n|[^\S\n]+|[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]|[\p{L}\p{N}\p{M}_]+|\S/gu;

function mergeWords(text: string): string[] {
  return text.match(MERGE_WORD) ?? [];
}

function startsWithWords(words: readonly string[], prefix: readonly string[]): boolean {
  return prefix.length <= words.length && prefix.every((word, index) => words[index] === word);
}

function endsWithWords(words: readonly string[], suffix: readonly string[]): boolean {
  const offset = words.length - suffix.length;
  return offset >= 0 && suffix.every((word, index) => words[offset + index] === word);
}

function isHighSurrogate(code: number): boolean {
  return code >= 0xd800 && code <= 0xdbff;
}

function isLowSurrogate(code: number): boolean {
  return code >= 0xdc00 && code <= 0xdfff;
}

function commonPrefixLength(a: string, b: string, c: string): number {
  const limit = Math.min(a.length, b.length, c.length);
  let i = 0;
  while (i < limit && a.charCodeAt(i) === b.charCodeAt(i) && b.charCodeAt(i) === c.charCodeAt(i)) {
    i += 1;
  }
  if (i > 0 && isHighSurrogate(a.charCodeAt(i - 1))) {
    i -= 1;
  }
  return i;
}

function commonSuffixLength(a: string, b: string, c: string): number {
  const limit = Math.min(a.length, b.length, c.length);
  let i = 0;
  while (
    i < limit &&
    a.charCodeAt(a.length - 1 - i) === b.charCodeAt(b.length - 1 - i) &&
    b.charCodeAt(b.length - 1 - i) === c.charCodeAt(c.length - 1 - i)
  ) {
    i += 1;
  }
  if (i > 0 && isLowSurrogate(a.charCodeAt(a.length - i))) {
    i -= 1;
  }
  return i;
}

function isMonotonicExtension(base: string, shorter: string, longer: string): boolean {
  if (!shorter || longer.length <= shorter.length) return false;
  if (base.length > 0 && (longer.startsWith(base) || longer.endsWith(base))) return false;
  if (longer.startsWith(shorter) && !base.startsWith(shorter)) return true;
  if (longer.endsWith(shorter) && !base.endsWith(shorter)) return true;
  return false;
}

function isNonWhitespaceToken(token: string): boolean {
  return /\S/u.test(token);
}

function isTokenSubsequence(needle: readonly string[], haystack: readonly string[]): boolean {
  let j = 0;
  for (let i = 0; i < haystack.length && j < needle.length; i += 1) {
    if (haystack[i] === needle[j]) j += 1;
  }
  return j === needle.length;
}

function isAnchoredInsertionSubsequence(shorter: readonly string[], longer: readonly string[]): boolean {
  if (shorter.length === 0 || longer.length <= shorter.length) return false;
  let nonWsCount = 0;
  for (const token of shorter) {
    if (isNonWhitespaceToken(token)) nonWsCount += 1;
  }
  if (nonWsCount < 2) return false;
  let hasSharedAnchor = false;
  for (let i = 0; i < shorter.length && shorter[i] === longer[i]; i += 1) {
    if (isNonWhitespaceToken(shorter[i]!)) {
      hasSharedAnchor = true;
      break;
    }
  }
  if (!hasSharedAnchor) {
    for (
      let i = 0;
      i < shorter.length && shorter[shorter.length - 1 - i] === longer[longer.length - 1 - i];
      i += 1
    ) {
      if (isNonWhitespaceToken(shorter[shorter.length - 1 - i]!)) {
        hasSharedAnchor = true;
        break;
      }
    }
  }
  return hasSharedAnchor && isTokenSubsequence(shorter, longer);
}

/**
 * Resolves a diff3 word conflict hunk cleanly when one side is a monotonic
 * continuation of the other from `was` (prefix/suffix extension including
 * mid-word continuation, monotonic backspace shrink, or an anchored
 * pure-insertion subsequence). Returns `null` for genuinely diverging edits.
 */
function resolveMonotonicWordConflict(
  was: readonly string[],
  mine: readonly string[],
  other: readonly string[],
): string | null {
  const wasStr = was.join("");
  const mineStr = mine.join("");
  const otherStr = other.join("");
  if (mineStr === otherStr) return mineStr;
  if (!mineStr || !otherStr) return null;

  if (wasStr.length > 0) {
    if (wasStr.startsWith(mineStr) && mineStr.startsWith(otherStr)) return otherStr;
    if (wasStr.startsWith(otherStr) && otherStr.startsWith(mineStr)) return mineStr;
    if (wasStr.endsWith(mineStr) && mineStr.endsWith(otherStr)) return otherStr;
    if (wasStr.endsWith(otherStr) && otherStr.endsWith(mineStr)) return mineStr;
  }

  const cp = commonPrefixLength(wasStr, mineStr, otherStr);
  const wMid = wasStr.slice(cp);
  const mMid = mineStr.slice(cp);
  const tMid = otherStr.slice(cp);
  const cs = commonSuffixLength(wMid, mMid, tMid);
  const w = wMid.slice(0, wMid.length - cs);
  const m = mMid.slice(0, mMid.length - cs);
  const t = tMid.slice(0, tMid.length - cs);

  const prefix = wasStr.slice(0, cp);
  const suffix = cs > 0 ? wasStr.slice(wasStr.length - cs) : "";

  if (isMonotonicExtension(w, m, t)) return `${prefix}${t}${suffix}`;
  if (isMonotonicExtension(w, t, m)) return `${prefix}${m}${suffix}`;

  if (w.length === 0) {
    const mTokens = mergeWords(m);
    const tTokens = mergeWords(t);
    if (isAnchoredInsertionSubsequence(mTokens, tTokens)) return `${prefix}${t}${suffix}`;
    if (isAnchoredInsertionSubsequence(tTokens, mTokens)) return `${prefix}${m}${suffix}`;
  }

  return null;
}

/**
 * Maximum combined word tokens across `(ours, base, theirs)` in a single
 * line-conflict hunk before falling back to region-level resolution.
 * Prevents quadratic word-level `diff3Merge` on huge multi-section rewrites
 * (especially CJK, where each character is one token) from exhausting
 * Durable Object CPU budgets.
 */
const MAX_WORD_MERGE_TOKENS = 4_000;
const MAX_WORD_MERGE_CHARS = MAX_WORD_MERGE_TOKENS * 6;

function mergePageWordsCore(
  base: string,
  ours: string,
  theirs: string,
  prefer?: "ours" | "theirs",
): { text: string; conflicts: number } {
  if (ours === theirs || theirs === base) return { text: ours, conflicts: 0 };
  if (ours === base) return { text: theirs, conflicts: 0 };
  let conflicts = 0;
  let text = "";
  for (const region of diff3Merge(lines(ours), lines(base), lines(theirs), { excludeFalseConflicts: true })) {
    if (region.ok) {
      text += region.ok.join("");
      continue;
    }
    const { a, o, b } = region.conflict!;
    const aText = a.join("");
    const oText = o.join("");
    const bText = b.join("");
    if (aText.length + oText.length + bText.length > MAX_WORD_MERGE_CHARS) {
      conflicts++;
      if (prefer) text += prefer === "ours" ? aText : bText;
      continue;
    }
    const aWords = mergeWords(aText);
    const oWords = mergeWords(oText);
    const bWords = mergeWords(bText);
    if (aWords.length + oWords.length + bWords.length > MAX_WORD_MERGE_TOKENS) {
      conflicts++;
      if (prefer) text += prefer === "ours" ? aText : bText;
      continue;
    }
    for (const words of diff3Merge(aWords, oWords, bWords, { excludeFalseConflicts: true })) {
      if (words.ok) {
        text += words.ok.join("");
        continue;
      }
      const { a: mine, o: was, b: other } = words.conflict!;
      const monotonic = resolveMonotonicWordConflict(was, mine, other);
      if (monotonic !== null) {
        text += monotonic;
        continue;
      }
      conflicts++;
      if (!prefer) continue;
      const [kept, added] = prefer === "ours" ? [mine, other] : [other, mine];
      if (kept.length > 0 && startsWithWords(added, was)) text += [...kept, ...added.slice(was.length)].join("");
      else if (kept.length > 0 && endsWithWords(added, was)) text += [...added.slice(0, added.length - was.length), ...kept].join("");
      else text += kept.join("");
    }
  }
  return { text, conflicts };
}

/**
 * Three-way merge by line, and by word inside the lines both sides changed, so changes to
 * different words of one paragraph, or to neighbouring lines, combine (`mergePageText` keeps whole
 * lines apart). Monotonic continuations (where one side strictly extends the other from `base`)
 * converge cleanly without conflicts. Where both diverged on the same words, `prefer` names the
 * side that stays, and what the other side only added at an edge of those words stays beside it,
 * as two people typing at one place both keep their words; without `prefer` such a merge fails.
 */
export function mergePageWords(base: string, ours: string, theirs: string, prefer: "ours" | "theirs"): { ok: true; text: string };
export function mergePageWords(base: string, ours: string, theirs: string): PageMergeResult;
export function mergePageWords(base: string, ours: string, theirs: string, prefer?: "ours" | "theirs"): PageMergeResult {
  const { text, conflicts } = mergePageWordsCore(base, ours, theirs, prefer);
  if (!prefer && conflicts > 0) return { ok: false, conflicts };
  return { ok: true, text };
}

function hasBalancedFences(text: string): boolean {
  let fence: string | null = null;
  for (const raw of text.split("\n")) {
    fence = nextFenceState(fence, raw).fence;
  }
  return fence === null;
}

export interface PageConvergingMergeResult {
  text: string;
  overlaps: number;
}

/**
 * Conflict-marker-free three-way merge for CRDT-first collaborative editing.
 * Clean line and word/CJK merges succeed with `overlaps: 0`. Where both sides
 * concurrently rewrote the exact same words, `prefer` resolves the overlap
 * cleanly (preserving non-overlapping edits and edge additions from both sides,
 * keeping fenced code blocks balanced, and NEVER injecting conflict markers
 * into document content; superseded revisions stay in revision history).
 */
export function mergePageConverging(
  base: string,
  ours: string,
  theirs: string,
  prefer: "ours" | "theirs" = "ours",
): PageConvergingMergeResult {
  const lineMerge = mergePageText(base, ours, theirs);
  if (lineMerge.ok) return { text: lineMerge.text, overlaps: 0 };
  const merged = mergePageWordsCore(base, ours, theirs, prefer);
  let text = merged.text;
  if (hasBalancedFences(ours) && hasBalancedFences(theirs) && !hasBalancedFences(text)) {
    text = prefer === "ours" ? ours : theirs;
  }
  return { text, overlaps: merged.conflicts };
}

/** A revision's change as lines kept, removed and added, for showing it as a diff. */
export type PageLineDiff = Array<{ kind: "same" | "removed" | "added"; lines: string[] }>;

export function pageLineDiff(before: string, after: string): PageLineDiff {
  const out: PageLineDiff = [];
  const push = (kind: PageLineDiff[number]["kind"], lines: string[]) => {
    if (lines.length) out.push({ kind, lines: lines.map((line) => line.replace(/\n$/u, "")) });
  };
  for (const part of diffComm(lines(before), lines(after))) {
    if (part.common) push("same", part.common);
    else {
      push("removed", part.buffer1 ?? []);
      push("added", part.buffer2 ?? []);
    }
  }
  return out;
}

const GIST_LENGTH = 160;

/** Runs `stripHtmlTags` only outside backtick inline code spans so `<#seq|id|self>` inside code stays intact. */
function stripHtmlTagsOutsideInlineCode(text: string): string {
  if (!text.includes("`")) return stripHtmlTags(text);
  let out = "";
  let i = 0;
  let plainStart = 0;
  while (i < text.length) {
    if (text[i] !== "`") {
      i += 1;
      continue;
    }
    let tickEnd = i;
    while (tickEnd < text.length && text[tickEnd] === "`") tickEnd += 1;
    const ticks = text.slice(i, tickEnd);
    const close = text.indexOf(ticks, tickEnd);
    if (close < 0) {
      i = tickEnd;
      continue;
    }
    if (i > plainStart) out += stripHtmlTags(text.slice(plainStart, i));
    out += text.slice(tickEnd, close);
    i = close + ticks.length;
    plainStart = i;
  }
  if (plainStart < text.length) out += stripHtmlTags(text.slice(plainStart));
  return out;
}

/** A markdown line as the words a reader sees: no list, quote, emphasis or link syntax; a table row's cells joined. */
function plainPageLine(line: string): string {
  let text = line.trim();
  if (/^\|?\s*:?-{3,}:?\s*(?:\|\s*:?-{3,}:?\s*)*\|?$/u.test(text)) return "";
  if (text.startsWith("|")) {
    text = text.replace(/^\||\|$/gu, "").split("|").map((cell) => cell.trim()).filter(Boolean).join(" · ");
  }
  return stripHtmlTagsOutsideInlineCode(text
    .replace(/^(?:>\s*)+/u, "")
    .replace(/^(?:[-*+]|\d+[.)])\s+(?:\[[ xX]\]\s+)?/u, "")
    .replace(/!?\[([^\]]*)\]\([^)]*\)/gu, "$1"))
    .replace(/\*\*|__|~~|`|\*/gu, "")
    .replace(/\s+/gu, " ")
    .trim();
}

/**
 * What a revision changed, in a line a list can show: the section it changed
 * and the first text it added there. A change that only removed text has no
 * gist; its section is the first one it changed.
 */
export function pageChangeGist(before: string, after: string): { blockId: string | null; gist: string | null } {
  const a = lines(before);
  const b = lines(after);
  const prose = [...markdownLines(after)];
  for (const hunk of diffIndices(a, b)) {
    const [start, length] = hunk.buffer2;
    for (let index = start; index < start + length; index++) {
      const line = prose[index];
      if (!line?.prose || HEADING.test(line.line)) continue;
      const gist = plainPageLine(line.line);
      if (gist) return { blockId: pageBlockAt(after, line.offset), gist: gist.slice(0, GIST_LENGTH) };
    }
  }
  return { blockId: pageChangedBlocks(before, after)[0] ?? null, gist: null };
}

/** One stretch of a changed line: kept as it was, or added or taken out. */
export interface PageEditSegment { text: string; change?: "added" | "removed" }

/**
 * One line a change touched, as a reader sees it: the section it is in, whether it is new, rewritten or taken
 * out, and its words with what was added and what was taken out marked where they stand, as a proofreader
 * marks paper. Markdown syntax is not shown.
 */
export interface PageEditGlimpse {
  /** The section's slug ('' before the first heading), and its title. */
  blockId: string;
  section: string;
  kind: "added" | "changed" | "removed";
  segments: PageEditSegment[];
  /**
   * Original paragraph text when a line was heavily rewritten (or its clauses were
   * reordered beyond readable inline word-diff): `segments` carries the clean new
   * text while UI can fold `replacedText` behind an optional disclosure toggle.
   */
  replacedText?: string;
}

/** Words of Latin script whole, and each CJK character alone, so a rewrite marks what a reader changed. */
const EDIT_TOKEN = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]|[\p{L}\p{N}_]+|\s+|[^\s]/gu;
/** Compare only the edges when the changed middle exceeds this many tokens. */
const EDIT_TOKENS = 600;
const BRIDGE_STOP_PUNCTUATION = /[。！？；.!?;:\n]/u;

function contentTokens(text: string): string[] {
  return text.match(EDIT_TOKEN)?.filter((token) => token.trim()) ?? [];
}

function trimCommonBoundarySpaces(removed: string, added: string): {
  lead: string;
  removed: string;
  added: string;
  trail: string;
} {
  let lead = "";
  while (removed.startsWith(" ") && added.startsWith(" ")) {
    lead += " ";
    removed = removed.slice(1);
    added = added.slice(1);
  }
  let trail = "";
  while (removed.endsWith(" ") && added.endsWith(" ")) {
    trail = " " + trail;
    removed = removed.slice(0, -1);
    added = added.slice(0, -1);
  }
  return { lead, removed, added, trail };
}

/**
 * Semantic cleanup for inline word diffs: absorbs tiny 1–2 character unchanged islands
 * (such as a lone shared CJK character or connector word sandwiched between edits) into
 * the surrounding edit run so `前端正[式][在推]进[入]` reads cleanly as `前端正[式进入][在推进]`.
 */
function coalesceEditSegments(raw: readonly PageEditSegment[]): PageEditSegment[] {
  if (raw.length < 3) return [...raw];

  const isFoldableBridge = (index: number): boolean => {
    const seg = raw[index];
    if (!seg || seg.change) return false;
    if (index === 0 || index === raw.length - 1) return false;
    const prev = raw[index - 1];
    const next = raw[index + 1];
    if (!prev?.change || !next?.change) return false;
    if (BRIDGE_STOP_PUNCTUATION.test(seg.text)) return false;
    const nonWs = seg.text.replace(/\s+/gu, "");
    const nonWsLen = [...nonWs].length;
    if (nonWsLen > 2 || [...seg.text].length > 4) return false;
    // Only absorb a pure-whitespace gap if the adjacent edits actually form a multi-part replacement
    // or share the same change kind (never glue an unrelated lone deletion to a lone addition).
    if (nonWsLen === 0) {
      const prev2 = raw[index - 2];
      const next2 = raw[index + 2];
      const prevHasPair = Boolean(prev2?.change && prev2.change !== prev.change);
      const nextHasPair = Boolean(next2?.change && next2.change !== next.change);
      return prev.change === next.change || prevHasPair || nextHasPair;
    }
    return true;
  };

  const out: PageEditSegment[] = [];
  const push = (text: string, change?: PageEditSegment["change"]) => {
    if (!text) return;
    const last = out.at(-1);
    if (last && last.change === change) last.text += text;
    else out.push(change ? { text, change } : { text });
  };

  let i = 0;
  while (i < raw.length) {
    const seg = raw[i]!;
    if (!seg.change) {
      push(seg.text);
      i += 1;
      continue;
    }
    // Gather a contiguous edit cluster including any foldable tiny unchanged bridges.
    let end = i;
    while (end < raw.length) {
      if (raw[end]!.change) {
        end += 1;
        continue;
      }
      if (isFoldableBridge(end)) {
        end += 1;
        continue;
      }
      break;
    }
    let hasBridge = false;
    for (let k = i; k < end; k++) {
      if (!raw[k]!.change) {
        hasBridge = true;
        break;
      }
    }
    if (!hasBridge) {
      for (let k = i; k < end; k++) push(raw[k]!.text, raw[k]!.change);
    } else {
      let removedText = "";
      let addedText = "";
      let hasRemoved = false;
      let hasAdded = false;
      for (let k = i; k < end; k++) {
        const part = raw[k]!;
        if (part.change === "removed") {
          removedText += part.text;
          hasRemoved = true;
        } else if (part.change === "added") {
          addedText += part.text;
          hasAdded = true;
        } else {
          removedText += part.text;
          addedText += part.text;
        }
      }
      if (hasRemoved && hasAdded) {
        const trimmed = trimCommonBoundarySpaces(removedText, addedText);
        push(trimmed.lead);
        push(trimmed.removed, "removed");
        push(trimmed.added, "added");
        push(trimmed.trail);
      } else if (hasRemoved) {
        push(removedText, "removed");
      } else if (hasAdded) {
        push(addedText, "added");
      }
    }
    i = end;
  }
  return out;
}

/** Keep long, unchanged edges out of the quadratic word comparison. */
export function pageEditWindow(a: readonly string[], b: readonly string[]) {
  const shorter = Math.min(a.length, b.length);
  let prefix = 0;
  let suffix = 0;
  while (prefix < shorter && a[prefix] === b[prefix]) prefix++;
  while (prefix + suffix < shorter && a[a.length - 1 - suffix] === b[b.length - 1 - suffix]) suffix++;
  return { prefix, suffix };
}

function lineSegments(before: string, after: string): PageEditSegment[] {
  const a = before.match(EDIT_TOKEN) ?? [];
  const b = after.match(EDIT_TOKEN) ?? [];
  const { prefix, suffix } = pageEditWindow(a, b);
  const old = a.slice(prefix, a.length - suffix);
  const now = b.slice(prefix, b.length - suffix);
  const withinBudget = Math.max(old.length, now.length) <= EDIT_TOKENS;
  const segments: PageEditSegment[] = [];
  const push = (text: string, change?: PageEditSegment["change"]) => {
    if (!text) return;
    const last = segments.at(-1);
    if (last && last.change === change) last.text += text;
    else segments.push(change ? { text, change } : { text });
  };
  push(b.slice(0, prefix).join(""));
  const parts = withinBudget ? diffComm(old, now) : [{ common: undefined, buffer1: old, buffer2: now }];
  for (const part of parts) {
    if (part.common) push(part.common.join(""));
    else {
      push((part.buffer1 ?? []).join(""), "removed");
      push((part.buffer2 ?? []).join(""), "added");
    }
  }
  push(b.slice(b.length - suffix).join(""));
  return coalesceEditSegments(segments);
}

/** Order-sensitive LCS overlap measured against the shorter line. */
function lcsSimilarity(a: readonly string[], b: readonly string[]): number {
  if (!a.length || !b.length) return 0;
  const { prefix, suffix } = pageEditWindow(a, b);
  const withinBudget = Math.max(a.length, b.length) - prefix - suffix <= EDIT_TOKENS;
  const kept = withinBudget ? diffComm(a.slice(prefix, a.length - suffix), b.slice(prefix, b.length - suffix))
    .reduce((count, part) => count + (part.common?.length ?? 0), 0) : 0;
  return (prefix + suffix + kept) / Math.min(a.length, b.length);
}

/** Order-insensitive multiset token overlap measured against the shorter line. */
function bagSimilarity(a: readonly string[], b: readonly string[]): number {
  if (!a.length || !b.length) return 0;
  if (a.length > EDIT_TOKENS || b.length > EDIT_TOKENS) return 0;
  const counts = new Map<string, number>();
  for (const token of a) counts.set(token, (counts.get(token) ?? 0) + 1);
  let shared = 0;
  for (const token of b) {
    const left = counts.get(token) ?? 0;
    if (left > 0) {
      shared += 1;
      counts.set(token, left - 1);
    }
  }
  return shared / Math.min(a.length, b.length);
}

/** Extracts a bullet's short topic label before the first colon, ignoring parenthetical tags. */
export function leadTopic(text: string): string {
  const colon = text.search(/[：:]/u);
  if (colon <= 0 || colon > 60) return "";
  const raw = text.slice(0, colon)
    .replace(/[（(][^）)]*[）)]/gu, "")
    .replace(/\s+/gu, " ")
    .trim();
  const len = [...raw].length;
  return len >= 3 && len <= 30 ? raw : "";
}

export function topicsAlike(aTopic: string, bTopic: string): boolean {
  if (!aTopic || !bTopic) return false;
  if (aTopic === bTopic) return true;
  if (aTopic.startsWith(bTopic) || bTopic.startsWith(aTopic)) return true;
  const aTokens = contentTokens(aTopic);
  const bTokens = contentTokens(bTopic);
  return Math.min(aTokens.length, bTokens.length) >= 3 && bagSimilarity(aTokens, bTokens) >= 0.55;
}

function unchangedCharRatio(segments: readonly PageEditSegment[]): number {
  let kept = 0;
  let total = 0;
  for (const seg of segments) {
    const len = [...seg.text.replace(/\s+/gu, "")].length;
    total += len;
    if (!seg.change) kept += len;
  }
  return total === 0 ? 1 : kept / total;
}

/** A markdown line as words: a heading's text too, and nothing for a fence or a rule. */
function shownLine(line: string): string {
  const heading = HEADING.exec(line);
  return heading ? headingText(heading[2]!) : /^\s*(?:-{3,}|\*{3,}|_{3,})\s*$/u.test(line) ? "" : plainPageLine(line);
}

/**
 * What changed from `before` to `after`, line by line as a reader sees it (see `PageEditGlimpse`), in the order
 * of the page. Reordered lines within a hunk or section are paired by best similarity rather than strict order;
 * lines rewritten cleanly in place carry inline word marks, while heavily rewritten paragraphs carry the clean
 * new text plus `replacedText` so readers are not confronted with interleaved red/green walls.
 */
export function pageEditGlimpses(before: string, after: string): PageEditGlimpse[] {
  const prose = (text: string) => [...markdownLines(text)];
  const oldLines = prose(before);
  const newLines = prose(after);
  const oldBlocks = pageBlocks(before);
  const newBlocks = pageBlocks(after);
  const sectionAt = (blocks: PageBlock[], offset: number) => {
    let found: PageBlock | undefined;
    for (const block of blocks) if (block.start <= offset) found = block;
    return found ? { blockId: found.id, section: found.title } : { blockId: "", section: "" };
  };

  interface HunkLine {
    readonly hunkIndex: number;
    readonly localIndex: number;
    readonly offset: number;
    readonly text: string;
    readonly heading: boolean;
    readonly blockId: string;
    readonly section: string;
    readonly tokens: readonly string[];
    readonly topic: string;
  }

  const hunks = diffIndices(lines(before), lines(after));
  const takenAll: HunkLine[] = [];
  const addedAll: HunkLine[] = [];
  const hunkTaken: HunkLine[][] = [];
  const hunkAdded: HunkLine[][] = [];

  hunks.forEach((hunk, hunkIndex) => {
    const [oldStart, oldLength] = hunk.buffer1;
    const [newStart, newLength] = hunk.buffer2;
    const build = (
      slice: readonly { line: string; offset: number; prose: boolean }[],
      blocks: PageBlock[],
    ): HunkLine[] =>
      slice
        .filter((line) => line.prose)
        .map((line) => ({ line, text: shownLine(line.line), heading: HEADING.test(line.line) }))
        .filter((item) => item.text)
        .map((item, localIndex) => ({
          hunkIndex,
          localIndex,
          offset: item.line.offset,
          text: item.text,
          heading: item.heading,
          ...sectionAt(blocks, item.line.offset),
          tokens: contentTokens(item.text),
          topic: leadTopic(item.text),
        }));
    const taken = build(oldLines.slice(oldStart, oldStart + oldLength), oldBlocks);
    const added = build(newLines.slice(newStart, newStart + newLength), newBlocks);
    hunkTaken.push(taken);
    hunkAdded.push(added);
    takenAll.push(...taken);
    addedAll.push(...added);
  });

  interface MatchPair {
    readonly was: HunkLine;
    readonly now: HunkLine;
    readonly lcs: number;
    readonly score: number;
    readonly distance: number;
  }

  const pairedTaken = new Set<HunkLine>();
  const pairByAdded = new Map<HunkLine, MatchPair>();

  const scoreCandidate = (was: HunkLine, now: HunkLine, allowCrossHunk: boolean): MatchPair | null => {
    if (was.heading !== now.heading) return null;
    if (was.text === now.text) {
      return { was, now, lcs: 1, score: 2, distance: Math.abs(was.localIndex - now.localIndex) };
    }
    const minTokens = Math.min(was.tokens.length, now.tokens.length);
    if (minTokens === 0) return null;
    const lcs = lcsSimilarity(was.tokens, now.tokens);
    const bag = bagSimilarity(was.tokens, now.tokens);
    const sameTopic = topicsAlike(was.topic, now.topic);
    const matchesInPlace = lcs >= 0.5;
    const matchesRewrite = !allowCrossHunk
      ? minTokens >= 8 && (bag >= 0.45 || (sameTopic && bag >= 0.32))
      : minTokens >= 8 && (bag >= 0.52 || (sameTopic && bag >= 0.4));
    if (!matchesInPlace && !matchesRewrite) return null;
    const score = Math.max(lcs, bag) + (sameTopic ? 0.08 : 0);
    const distance = was.hunkIndex === now.hunkIndex
      ? Math.abs(was.localIndex - now.localIndex)
      : Math.abs(was.offset - now.offset);
    return { was, now, lcs, score, distance };
  };

  const assignBestMatches = (candidates: MatchPair[]) => {
    candidates.sort((a, b) => (b.score - a.score) || (a.distance - b.distance));
    for (const pair of candidates) {
      if (pairedTaken.has(pair.was) || pairByAdded.has(pair.now)) continue;
      pairedTaken.add(pair.was);
      pairByAdded.set(pair.now, pair);
    }
  };

  // Pass 1: best-score matching within each hunk (supports reordered paragraphs and heavy rewrites).
  for (let h = 0; h < hunks.length; h++) {
    const candidates: MatchPair[] = [];
    for (const was of hunkTaken[h]!) {
      for (const now of hunkAdded[h]!) {
        const match = scoreCandidate(was, now, false);
        if (match) candidates.push(match);
      }
    }
    assignBestMatches(candidates);
  }

  // Pass 2: cross-hunk reorder matching within the same section.
  const crossCandidates: MatchPair[] = [];
  for (const was of takenAll) {
    if (pairedTaken.has(was)) continue;
    for (const now of addedAll) {
      if (pairByAdded.has(now) || was.blockId !== now.blockId) continue;
      const match = scoreCandidate(was, now, true);
      if (match) crossCandidates.push(match);
    }
  }
  assignBestMatches(crossCandidates);

  const glimpses: PageEditGlimpse[] = [];
  for (let h = 0; h < hunks.length; h++) {
    for (const was of hunkTaken[h]!) {
      if (pairedTaken.has(was)) continue;
      glimpses.push({
        blockId: was.blockId,
        section: was.section,
        kind: "removed",
        segments: [{ text: was.text, change: "removed" }],
      });
    }
    for (const now of hunkAdded[h]!) {
      const pair = pairByAdded.get(now);
      if (!pair) {
        if (now.heading) continue;
        glimpses.push({
          blockId: now.blockId,
          section: now.section,
          kind: "added",
          segments: [{ text: now.text, change: "added" }],
        });
        continue;
      }
      if (pair.was.text === now.text) continue;
      const segments = lineSegments(pair.was.text, now.text);
      const maxLen = Math.max([...pair.was.text].length, [...now.text].length);
      const isHeavyRewrite =
        pair.lcs < 0.5 ||
        (maxLen >= 90 && unchangedCharRatio(segments) < 0.45);
      if (isHeavyRewrite) {
        glimpses.push({
          blockId: now.blockId,
          section: now.section,
          kind: "changed",
          segments: [{ text: now.text, change: "added" }],
          replacedText: pair.was.text,
        });
      } else {
        glimpses.push({
          blockId: now.blockId,
          section: now.section,
          kind: "changed",
          segments,
        });
      }
    }
  }
  return glimpses;
}

const PAGE_ID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
/** A section slug as `pageHeadingSlug` writes it (letters, digits, `_` and `-`). */
const PAGE_BLOCK_SLUG = "[\\p{L}\\p{N}_-]{1,180}";
const PAGE_REFERENCE = new RegExp(`(?:[?&]page=|\\bpage:)(${PAGE_ID})`, "giu");
/** A typed `page:<id>`, optional `#<section>` and `(rN)`, for rendering as an inline card in messages. */
const PAGE_REFERENCE_SPAN = new RegExp(
  `\\bpage:(${PAGE_ID})(?:#(${PAGE_BLOCK_SLUG}))?(?:\\s*\\(r(\\d+)\\))?`, "giu");

/** Page ids a message refers to: page links (`…/pages?page=<id>`) or `page:<id>` references. */
export function pageReferencesIn(body: string): string[] {
  return [...new Set([...body.matchAll(PAGE_REFERENCE)].map((match) => match[1]!.toLowerCase()))].slice(0, 10);
}

/** Short opaque 12-char page `publicId`s referenced via single-segment `/p/<seg>` URLs in a message. */
export function pageShortIdReferencesIn(
  body: string,
  options?: { allowedOrigins?: readonly string[] },
): string[] {
  return extractShareShortIds(body, "page", options).slice(0, 10);
}

/** The text a message carries to refer to a page, or to one of its sections. */
export function pageReferenceToken(pageId: string, blockId?: string | null): string {
  return `page:${pageId.toLowerCase()}${blockId ? `#${blockId}` : ""}`;
}

/** One `page:<id>` span in message text, ready to replace with a live card. */
export interface PageReferenceSpan {
  pageId: string;
  /** The section the author pointed at, when they wrote `page:<id>#<section>`. */
  blockId: string | null;
  /** Revision the author named, when they wrote `page:<id> (rN)`. */
  revision: number | null;
  start: number;
  end: number;
  text: string;
}

/** Each typed `page:<id>` (with optional `#<section>` and `(rN)`) in order, for inline rendering. */
export function pageReferenceSpans(text: string): PageReferenceSpan[] {
  return [...text.matchAll(PAGE_REFERENCE_SPAN)].map((match) => ({
    pageId: match[1]!.toLowerCase(),
    blockId: match[2] ?? null,
    revision: match[3] ? Number(match[3]) : null,
    start: match.index!,
    end: match.index! + match[0].length,
    text: match[0],
  }));
}

/**
 * The link scheme of a GitHub file embedded in a page
 * (docs/design/pages-live-document.md §6.5): `xmatrix:github-file/<owner>/<repo>/<path>`,
 * with `?ref=<branch, tag or commit>` to pin it; without one it is the
 * repository's default branch. The editor draws the file below the link, read
 * through from GitHub each time; the page holds the reference, never the file.
 */
export const GITHUB_FILE_REFERENCE_SCHEME = "xmatrix:github-file/";

export interface GitHubFileReference {
  /** `owner/repo`. */
  repository: string;
  /** The file's path in the repository, without a leading slash. */
  path: string;
  /** A branch, tag or commit; null for the default branch. */
  ref: string | null;
}

const GITHUB_OWNER = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})$/u;
const GITHUB_REPO = /^[A-Za-z0-9._-]{1,100}$/u;
const GITHUB_REF = /^[A-Za-z0-9._/-]{1,250}$/u;
const GITHUB_PATH_MAX = 500;
const GITHUB_FILE_REFERENCE = /\]\((xmatrix:github-file\/[^)\s]+)(?:\s+"[^"]*")?\)/gu;

function decodedSegment(segment: string): string | null {
  try {
    return decodeURIComponent(segment);
  } catch {
    return null;
  }
}

/** A path segment as a link destination carries it: parentheses too, so the markdown link stays whole. */
function encodedSegment(segment: string): string {
  return encodeURIComponent(segment).replace(/[()]/gu, (char) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`);
}

function gitHubFileReferenceOf(owner: string, repo: string, path: readonly string[],
  ref: string | null): GitHubFileReference | null {
  if (!GITHUB_OWNER.test(owner) || !GITHUB_REPO.test(repo) || repo === "." || repo === "..") return null;
  if (!path.length || path.some((part) => !part || part === "." || part === ".."
    || [...part].some((char) => char.charCodeAt(0) < 0x20))) {
    return null;
  }
  const joined = path.join("/");
  if (joined.length > GITHUB_PATH_MAX) return null;
  if (ref !== null && (!GITHUB_REF.test(ref) || ref.split("/").some((part) => !part || part === ".."))) return null;
  return { repository: `${owner}/${repo}`, path: joined, ref };
}

/** The reference a `xmatrix:github-file/…` link names; null for any other link or an invalid one. */
export function parseGitHubFileReference(href: string): GitHubFileReference | null {
  if (!href.startsWith(GITHUB_FILE_REFERENCE_SCHEME)) return null;
  const rest = href.slice(GITHUB_FILE_REFERENCE_SCHEME.length);
  const queryAt = rest.indexOf("?");
  const location = queryAt < 0 ? rest : rest.slice(0, queryAt);
  let ref: string | null = null;
  if (queryAt >= 0) {
    const query = new URLSearchParams(rest.slice(queryAt + 1));
    if ([...query.keys()].some((key) => key !== "ref")) return null;
    ref = query.get("ref") || null;
  }
  const parts = location.split("/").map(decodedSegment);
  if (parts.length < 3 || parts.some((part) => part === null)) return null;
  const [owner, repo, ...path] = parts as string[];
  return gitHubFileReferenceOf(owner!, repo!, path, ref);
}

/** The link destination that embeds a file; the same reference always gives the same text. */
export function gitHubFileReferenceHref(reference: GitHubFileReference): string {
  const path = reference.path.split("/").map(encodedSegment).join("/");
  return `${GITHUB_FILE_REFERENCE_SCHEME}${reference.repository}/${path}${
    reference.ref ? `?ref=${encodeURIComponent(reference.ref)}` : ""}`;
}

/**
 * A file named by a GitHub link (`https://github.com/<owner>/<repo>/blob/<ref>/<path>`)
 * or by an embed's own link. The segment after `blob` is the ref, so a branch
 * whose name holds a `/` is written with `?ref=` instead.
 */
export function gitHubFileReferenceFrom(text: string): GitHubFileReference | null {
  const trimmed = text.trim();
  if (trimmed.startsWith(GITHUB_FILE_REFERENCE_SCHEME)) return parseGitHubFileReference(trimmed);
  let url: URL;
  try {
    url = new URL(trimmed);
  } catch {
    return null;
  }
  if (url.protocol !== "https:" || !["github.com", "www.github.com"].includes(url.hostname)) return null;
  const parts = trimOuterChar(url.pathname, "/").split("/").map(decodedSegment);
  if (parts.length < 5 || parts.some((part) => part === null) || parts[2] !== "blob") return null;
  const [owner, repo, , ref, ...path] = parts as string[];
  return gitHubFileReferenceOf(owner!, repo!, path, ref!);
}

/** Where the file is on GitHub, for a reader outside the editor. */
export function gitHubFileUrl(reference: GitHubFileReference): string {
  const ref = reference.ref ? reference.ref.split("/").map(encodedSegment).join("/") : "HEAD";
  return `https://github.com/${reference.repository}/blob/${ref}/${reference.path.split("/").map(encodedSegment).join("/")}`;
}

/** Each GitHub file the page's text embeds, outside code, as canonical link destinations in order. */
export function gitHubFileReferences(markdown: string): string[] {
  const references = new Set<string>();
  for (const { line, prose } of markdownLines(markdown)) {
    if (!prose) continue;
    for (const match of line.replace(/`[^`]*`/gu, (code) => " ".repeat(code.length)).matchAll(GITHUB_FILE_REFERENCE)) {
      const reference = parseGitHubFileReference(match[1]!);
      if (reference) references.add(gitHubFileReferenceHref(reference));
    }
  }
  return [...references];
}

/**
 * The link scheme of an image or video pasted into a page:
 * `xmatrix:page-media/<sha-256>.<extension>`, written as a markdown image. The
 * bytes are the Space's own private content; the page holds only the
 * reference, which the Hub serves to whoever can read the page.
 */
export const PAGE_MEDIA_SCHEME = "xmatrix:page-media/";

export interface PageMedia {
  /** `<sha-256>.<extension>`, what the reference ends with. */
  file: string;
  contentHash: string;
  mimeType: string;
  video: boolean;
}

const PAGE_MEDIA_FILE = /^([0-9a-f]{64})\.([a-z0-9]{2,5})$/u;
const PAGE_MEDIA_REFERENCE = /xmatrix:page-media\/([0-9a-f]{64}\.[a-z0-9]{2,5})/gu;

/** The media a `<sha-256>.<extension>` file name names; null when the type is not shown in pages. */
export function pageMediaFile(file: string): PageMedia | null {
  const match = PAGE_MEDIA_FILE.exec(file);
  const extension = match?.[2];
  if (!match || !extension || !Object.hasOwn(PAGE_MEDIA_TYPES, extension)) return null;
  const mimeType = PAGE_MEDIA_TYPES[extension]!;
  return { file, contentHash: match[1]!, mimeType, video: mimeType.startsWith("video/") };
}

/** The media a page reference (`xmatrix:page-media/…`) names; null for any other source. */
export function parsePageMedia(src: string): PageMedia | null {
  return src.startsWith(PAGE_MEDIA_SCHEME) ? pageMediaFile(src.slice(PAGE_MEDIA_SCHEME.length)) : null;
}

/** The reference for content of a type pages show; null for any other type. */
export function pageMediaReference(contentHash: string, mimeType: string): string | null {
  const extension = extensionForMediaType(mimeType);
  return extension && Object.hasOwn(PAGE_MEDIA_TYPES, extension) && /^[0-9a-f]{64}$/u.test(contentHash)
    ? `${PAGE_MEDIA_SCHEME}${contentHash}.${extension}` : null;
}

/** Each media file (`<sha-256>.<extension>`) the page's text references. */
export function pageMediaReferences(markdown: string): string[] {
  return [...new Set([...markdown.matchAll(PAGE_MEDIA_REFERENCE)].map((match) => match[1]!))]
    .filter((file) => pageMediaFile(file) !== null);
}

/**
 * The link scheme of a non-inline file attachment held in the Space's private
 * storage (`xmatrix:page-file/<sha-256>.<extension>`). Always served with
 * `Content-Disposition: attachment` and never rendered as inline markup.
 */
export const PAGE_FILE_SCHEME = "xmatrix:page-file/";

export interface PageFileAttachment {
  /** `<sha-256>.<extension>`, what the reference ends with. */
  file: string;
  contentHash: string;
  mimeType: string;
}

/** Safe downloadable attachment extensions; never HTML, SVG, or script types. */
export const PAGE_FILE_TYPES: Readonly<Record<string, string>> = Object.freeze({
  pdf: "application/pdf",
  txt: "text/plain",
  md: "text/markdown",
  csv: "text/csv",
  json: "application/json",
  zip: "application/zip",
  mp3: "audio/mpeg",
  m4a: "audio/mp4",
  aac: "audio/aac",
  wav: "audio/wav",
  flac: "audio/flac",
  ogg: "audio/ogg",
  weba: "audio/webm",
  doc: "application/msword",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xls: "application/vnd.ms-excel",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  ppt: "application/vnd.ms-powerpoint",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  bin: "application/octet-stream",
});

const PAGE_FILE_PATTERN = /^([0-9a-f]{64})\.([a-z0-9]{2,5})$/u;
const PAGE_FILE_REFERENCE = /xmatrix:page-file\/([0-9a-f]{64}\.[a-z0-9]{2,5})/gu;

/** The downloadable file a `<sha-256>.<extension>` name refers to; null when unsupported. */
export function pageFileEntry(file: string): PageFileAttachment | null {
  const match = PAGE_FILE_PATTERN.exec(file);
  const extension = match?.[2];
  if (!match || !extension || !Object.hasOwn(PAGE_FILE_TYPES, extension)) return null;
  return { file, contentHash: match[1]!, mimeType: PAGE_FILE_TYPES[extension]! };
}

/** The downloadable file a page reference (`xmatrix:page-file/…`) names; null otherwise. */
export function parsePageFile(src: string): PageFileAttachment | null {
  return src.startsWith(PAGE_FILE_SCHEME) ? pageFileEntry(src.slice(PAGE_FILE_SCHEME.length)) : null;
}

/** The `xmatrix:page-file/` reference for a file attachment; falls back to `.bin` for unknown safe binary extensions. */
export function pageFileReference(contentHash: string, mimeType: string, filename = ""): string | null {
  if (!/^[0-9a-f]{64}$/u.test(contentHash)) return null;
  const extFromName = /\.([a-z0-9]{2,5})$/iu.exec(filename.trim())?.[1]?.toLowerCase();
  if (extFromName && Object.hasOwn(PAGE_FILE_TYPES, extFromName)) {
    return `${PAGE_FILE_SCHEME}${contentHash}.${extFromName}`;
  }
  const extFromMime = extensionForMediaType(mimeType);
  if (extFromMime && Object.hasOwn(PAGE_FILE_TYPES, extFromMime)) {
    return `${PAGE_FILE_SCHEME}${contentHash}.${extFromMime}`;
  }
  const bare = mimeType.split(";", 1)[0]?.trim().toLowerCase() ?? "";
  for (const [ext, type] of Object.entries(PAGE_FILE_TYPES)) {
    if (type === bare) return `${PAGE_FILE_SCHEME}${contentHash}.${ext}`;
  }
  return `${PAGE_FILE_SCHEME}${contentHash}.bin`;
}

/** Each downloadable file (`<sha-256>.<extension>`) the page's text references. */
export function pageFileReferences(markdown: string): string[] {
  return [...new Set([...markdown.matchAll(PAGE_FILE_REFERENCE)].map((match) => match[1]!))]
    .filter((file) => pageFileEntry(file) !== null);
}

/**
 * The content reference that keeps a pasted file as the page's media: one per
 * page and file, so pasting the same file again reuses it.
 */
export const PAGE_MEDIA_OWNER_KIND = "page_media";

export function pageMediaRefId(pageId: string, contentHash: string): string {
  return `page-media:${pageId}:${contentHash}`;
}

/** Content-addressed inline media and file attachment schemes for Channel/Flow documents. */
export const CHANNEL_MEDIA_SCHEME = "xmatrix:channel-media/";
export const CHANNEL_FILE_SCHEME = "xmatrix:channel-file/";
export const CHANNEL_MEDIA_OWNER_KIND = "channel_media";

const CHANNEL_MEDIA_REFERENCE = /xmatrix:channel-media\/([0-9a-f]{64}\.[a-z0-9]{2,5})/gu;
const CHANNEL_FILE_REFERENCE = /xmatrix:channel-file\/([0-9a-f]{64}\.[a-z0-9]{2,5})/gu;

export function channelMediaRefId(channelId: string, contentHash: string): string {
  return `channel-media:${channelId}:${contentHash}`;
}

export function parseChannelMedia(src: string): PageMedia | null {
  return src.startsWith(CHANNEL_MEDIA_SCHEME) ? pageMediaFile(src.slice(CHANNEL_MEDIA_SCHEME.length)) : null;
}

export function channelMediaReference(contentHash: string, mimeType: string): string | null {
  const pageRef = pageMediaReference(contentHash, mimeType);
  return pageRef ? `${CHANNEL_MEDIA_SCHEME}${pageRef.slice(PAGE_MEDIA_SCHEME.length)}` : null;
}

export function channelMediaReferences(markdown: string): string[] {
  return [...new Set([...markdown.matchAll(CHANNEL_MEDIA_REFERENCE)].map((match) => match[1]!))]
    .filter((file) => pageMediaFile(file) !== null);
}

export function parseChannelFile(src: string): PageFileAttachment | null {
  return src.startsWith(CHANNEL_FILE_SCHEME) ? pageFileEntry(src.slice(CHANNEL_FILE_SCHEME.length)) : null;
}

export function channelFileReference(contentHash: string, mimeType: string, filename = ""): string | null {
  const pageRef = pageFileReference(contentHash, mimeType, filename);
  return pageRef ? `${CHANNEL_FILE_SCHEME}${pageRef.slice(PAGE_FILE_SCHEME.length)}` : null;
}

export function channelFileReferences(markdown: string): string[] {
  return [...new Set([...markdown.matchAll(CHANNEL_FILE_REFERENCE)].map((match) => match[1]!))]
    .filter((file) => pageFileEntry(file) !== null);
}

const DUPLICATED_PAGE_MIN_BASE_CHARS = 2_048;
const DUPLICATED_PAGE_MIN_LINE_CHARS = 20;
const DUPLICATED_PAGE_MIN_UNIQUE_LINES = 8;

/**
 * Detects a full-document CRDT lineage duplication where an uncommitted live
 * document holds two or more copies of `base` (e.g. from a foreign Y.Doc
 * lineage sync prior to #2920). Requires a non-trivial base (>= 2 KiB chars
 * and >= 8 unique substantial lines), live size >= 1.75x base, and >= 80% of
 * those unique base lines appearing at least twice in `live`.
 */
export function isDuplicatedFullPageCorruption(base: string, live: string): boolean {
  if (base.length < DUPLICATED_PAGE_MIN_BASE_CHARS || live.length < Math.floor(base.length * 1.75)) {
    return false;
  }
  const baseCounts = new Map<string, number>();
  for (const raw of base.split(/\r?\n/u)) {
    const line = raw.trim();
    if (line.length < DUPLICATED_PAGE_MIN_LINE_CHARS) continue;
    baseCounts.set(line, (baseCounts.get(line) ?? 0) + 1);
  }
  const uniqueLines: string[] = [];
  for (const [line, count] of baseCounts) {
    if (count === 1) uniqueLines.push(line);
  }
  if (uniqueLines.length < DUPLICATED_PAGE_MIN_UNIQUE_LINES) return false;
  const liveCounts = new Map<string, number>();
  for (const raw of live.split(/\r?\n/u)) {
    const line = raw.trim();
    if (line.length < DUPLICATED_PAGE_MIN_LINE_CHARS || !baseCounts.has(line)) continue;
    liveCounts.set(line, (liveCounts.get(line) ?? 0) + 1);
  }
  let duplicated = 0;
  for (const line of uniqueLines) {
    if ((liveCounts.get(line) ?? 0) >= 2) duplicated += 1;
  }
  return duplicated * 5 >= uniqueLines.length * 4;
}
