import { trimJsWhitespaceEndIndex, trimOuterChar } from "@xmatrix/core-mbt";
import {
  isDuplicatedFullPageCorruptionMbt,
  markdownLinesMbt,
  mergePageConvergingMbt,
  mergePageTextMbt,
  mergePageWordsMbt,
  pageBlockAtMbt,
  pageBlocksMbt,
  pageChangeGistMbt,
  pageChangedBlocksMbt,
  pageEditGlimpsesMbt,
  pageFileEntryMbt,
  pageFileReferenceMbt,
  pageHeadingSlugMbt,
  pageLineDiffMbt,
  pageOutlineMbt,
  pageReferenceSpansMbt,
  pageReferenceTokenMbt,
  pageReferencesInMbt,
  pageRemovedSectionsMbt,
  pageSectionMbt,
  pageTitleLineMbt,
  replacePageSectionAtMbt,
  sanitizePageTitleMbt,
} from "#mbt/page_diff_cards";
import {
  tailPageMdFileReferences,
  tailPageMdGitHubFileFromUrlParts,
  tailPageMdGitHubFileReferenceHref,
  tailPageMdGitHubFileReferences,
  tailPageMdGitHubFileUrl,
  tailPageMdMediaFile,
  tailPageMdMediaRefId,
  tailPageMdMediaReference,
  tailPageMdMediaReferences,
  tailPageMdParseGitHubFileReference,
  tailPageMdParseSchemeFile,
  tailPageMdParseSchemeMedia,
  tailPageMdResolveBlockId,
} from "#mbt/protocol_tail";
import {
  assignChannelOutlineSectionSlugs,
  parseChannelDocumentHash,
  slugifyChannelDocumentHeading,
} from "./channel-document-address.js";
import { plainOutlineHeadingText } from "./channel-document.js";
import { stripMarkdownImages } from "./conversation-name.js";
import { extensionForMediaType, PAGE_MEDIA_TYPES } from "./media-types.js";
import { extractShareShortIds } from "./public-share-url.js";

/**
 * Markdown helpers shared by the page live session, the Web editor and the
 * CLI (docs/design/pages-and-conversations.md). Backed by `#mbt/page_diff_cards`.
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

/** GitHub-style heading slug. */
export function pageHeadingSlug(text: string): string {
  return pageHeadingSlugMbt(text.toLowerCase());
}

/** Each line with its offsets, and whether it is prose: outside fenced code and not a fence itself. */
export function* markdownLines(markdown: string): Generator<{ line: string; offset: number; end: number; prose: boolean }> {
  for (const entry of markdownLinesMbt(markdown)) {
    yield { line: entry.line, offset: entry.offset, end: entry.end, prose: entry.prose };
  }
}

/**
 * The line that names a page (pages-live-document.md §4.1): its document's first top-level heading
 * outside fenced code, wherever it stands.
 */
export function pageTitleLine(markdown: string): { title: string; start: number; end: number } | null {
  const res = pageTitleLineMbt(markdown);
  return res ? { title: res.title, start: res.start, end: res.end } : null;
}

/**
 * Normalizes a raw page heading into a reader-facing page title.
 * Strips Markdown image embeds in linear time; returns `null` when no text remains.
 */
export function sanitizePageTitle(raw: string | null | undefined): string | null {
  if (typeof raw !== "string") return null;
  const stripped = stripMarkdownImages(raw);
  return sanitizePageTitleMbt(raw, stripped) ?? null;
}

/**
 * Resolves a URL fragment (`#section:<slug>[~N]` or plain `#<blockId>`) against a Page's
 * actual Markdown headings, returning the authoritative `pageBlocks()` block ID.
 */
export function resolvePageBlockIdForHash(markdown: string, rawFragment: string): string {
  const cleaned = (rawFragment.startsWith("#") ? rawFragment.slice(1) : rawFragment).trim();
  if (!cleaned) return "";
  const blocks = pageBlocks(markdown).filter((block) => block.depth >= 1);
  const parsed = parseChannelDocumentHash(`#${cleaned}`);
  const isSection = parsed?.kind === "section";
  const outlineBlocks = isSection ? blocks.filter((block) => block.depth <= 3) : [];
  const rawAssigned = isSection ? assignChannelOutlineSectionSlugs(outlineBlocks.map((b) => ({ text: b.title }))) : [];
  const plainAssigned = isSection
    ? assignChannelOutlineSectionSlugs(outlineBlocks.map((b) => ({ text: plainOutlineHeadingText(b.title) })))
    : [];
  return tailPageMdResolveBlockId(
    cleaned,
    isSection,
    isSection ? slugifyChannelDocumentHeading(parsed.slug) : "",
    isSection ? parsed.occurrence : 0,
    outlineBlocks.map((b) => b.id),
    rawAssigned.map((a) => a.slug),
    rawAssigned.map((a) => a.occurrence),
    plainAssigned.map((a) => a.slug),
    plainAssigned.map((a) => a.occurrence),
    blocks.map((b) => b.id),
  );
}

/** The page's sections, in order; duplicate slugs get -1, -2 suffixes as on GitHub. */
export function pageBlocks(markdown: string): PageBlock[] {
  return pageBlocksMbt(markdown).map((b) => ({
    id: b.id,
    title: b.title,
    depth: b.depth,
    start: b.start,
    end: b.end,
  }));
}

/** Chip labels for a page or its ordered heading blocks, with the same duplicate slugs as the editor. */
export function pageSectionTitles(markdown: string): Record<string, string> | undefined {
  const headings = pageBlocks(markdown).filter(block => block.id && block.title.trim());
  return headings.length ? Object.fromEntries(headings.map(block => [block.id, block.title.trim()])) : undefined;
}

/**
 * The titles of the top sections (heading depth 1 or 2) in `before` that
 * `after` no longer has, in page order.
 */
export function pageRemovedSections(before: string, after: string): string[] {
  return pageRemovedSectionsMbt(before, after);
}

/** One heading of a page with the size of what stands under it, deeper headings included. */
export interface PageOutlineEntry { id: string; title: string; depth: number; chars: number }

/**
 * A section as a reader means it: its heading and everything under it, deeper headings included, up
 * to the next heading of its depth or shallower. '' is the text before the first heading.
 */
export function pageSection(markdown: string, id: string): { start: number; end: number; title: string; depth: number } | null {
  const sec = pageSectionMbt(markdown, id);
  return sec ? { start: sec.start, end: sec.end, title: sec.title, depth: sec.depth } : null;
}

/** The page's headings in order, each with the characters its section holds. */
export function pageOutline(markdown: string): PageOutlineEntry[] {
  return pageOutlineMbt(markdown).map((e) => ({
    id: e.id,
    title: e.title,
    depth: e.depth,
    chars: e.chars,
  }));
}

/**
 * `markdown` with one section rewritten and every other character as it was; null when the page has no
 * such section. The blank lines that set the section off from the next one are kept.
 */
export function replacePageSection(markdown: string, id: string, text: string): string | null {
  const section = pageSectionMbt(markdown, id);
  if (!section) return null;
  const tailStart = trimJsWhitespaceEndIndex(markdown.slice(section.start, section.end));
  return replacePageSectionAtMbt(markdown, section.start, section.end, tailStart, text);
}

/** The block containing a character offset, or '' before the first heading. */
export function pageBlockAt(markdown: string, offset: number): string {
  return pageBlockAtMbt(markdown, offset);
}

/** Block ids whose section text differs between two versions of a page. */
export function pageChangedBlocks(before: string, after: string): string[] {
  return pageChangedBlocksMbt(before, after);
}

export type PageMergeResult =
  | { ok: true; text: string }
  | { ok: false; conflicts: number };

/**
 * Line-based three-way merge: `ours` and `theirs` both started from `base`.
 * Non-overlapping changes combine; overlapping, different changes conflict.
 */
export function mergePageText(base: string, ours: string, theirs: string): PageMergeResult {
  const res = mergePageTextMbt(base, ours, theirs);
  return res.ok ? { ok: true, text: res.text } : { ok: false, conflicts: res.conflicts };
}

/**
 * Three-way merge by line, and by word inside the lines both sides changed.
 */
export function mergePageWords(base: string, ours: string, theirs: string, prefer: "ours" | "theirs"): { ok: true; text: string };
export function mergePageWords(base: string, ours: string, theirs: string): PageMergeResult;
export function mergePageWords(base: string, ours: string, theirs: string, prefer?: "ours" | "theirs"): PageMergeResult {
  const preferMode = prefer === "ours" ? 1 : prefer === "theirs" ? 2 : 0;
  const res = mergePageWordsMbt(base, ours, theirs, preferMode);
  return res.ok ? { ok: true, text: res.text } : { ok: false, conflicts: res.conflicts };
}

export interface PageConvergingMergeResult {
  text: string;
  overlaps: number;
}

/**
 * Conflict-marker-free three-way merge for CRDT-first collaborative editing.
 */
export function mergePageConverging(
  base: string,
  ours: string,
  theirs: string,
  prefer: "ours" | "theirs" = "ours",
): PageConvergingMergeResult {
  const res = mergePageConvergingMbt(base, ours, theirs, prefer === "ours");
  return { text: res.text, overlaps: res.overlaps };
}

/** A revision's change as lines kept, removed and added, for showing it as a diff. */
export type PageLineDiff = Array<{ kind: "same" | "removed" | "added"; lines: string[] }>;

export function pageLineDiff(before: string, after: string): PageLineDiff {
  return pageLineDiffMbt(before, after).map((part) => ({
    kind: part.kind as "same" | "removed" | "added",
    lines: part.lines,
  }));
}

/**
 * What a revision changed, in a line a list can show: the section it changed
 * and the first text it added there.
 */
export function pageChangeGist(before: string, after: string): { blockId: string | null; gist: string | null } {
  const res = pageChangeGistMbt(before, after);
  return { blockId: res.block_id ?? null, gist: res.gist ?? null };
}

/** One stretch of a changed line: kept as it was, or added or taken out. */
export interface PageEditSegment { text: string; change?: "added" | "removed" }

/** One line a change touched, as a reader sees it. */
export interface PageEditGlimpse {
  blockId: string;
  section: string;
  kind: "added" | "changed" | "removed";
  segments: PageEditSegment[];
  replacedText?: string;
}

/**
 * What changed from `before` to `after`, line by line as a reader sees it (see `PageEditGlimpse`), in the order
 * of the page.
 */
export function pageEditGlimpses(before: string, after: string): PageEditGlimpse[] {
  return pageEditGlimpsesMbt(before, after).map((g) => ({
    blockId: g.block_id,
    section: g.section,
    kind: g.kind as "added" | "changed" | "removed",
    segments: g.segments.map((s) =>
      s.change !== undefined ? { text: s.text, change: s.change as "added" | "removed" } : { text: s.text },
    ),
    ...(g.replaced_text !== undefined ? { replacedText: g.replaced_text } : {}),
  }));
}

/** Page ids a message refers to: page links (`…/pages?page=<id>`) or `page:<id>` references. */
export function pageReferencesIn(body: string): string[] {
  return pageReferencesInMbt(body);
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
  return pageReferenceTokenMbt(pageId, blockId ?? "");
}

/** One `page:<id>` span in message text, ready to replace with a live card. */
export interface PageReferenceSpan {
  pageId: string;
  blockId: string | null;
  revision: number | null;
  start: number;
  end: number;
  text: string;
}

/** Each typed `page:<id>` (with optional `#<section>` and `(rN)`) in order, for inline rendering. */
export function pageReferenceSpans(text: string): PageReferenceSpan[] {
  return pageReferenceSpansMbt(text).map((s) => ({
    pageId: s.page_id,
    blockId: s.block_id ?? null,
    revision: s.has_revision ? s.revision : null,
    start: s.start,
    end: s.end,
    text: s.text,
  }));
}

export const GITHUB_FILE_REFERENCE_SCHEME = "xmatrix:github-file/";

export interface GitHubFileReference {
  repository: string;
  path: string;
  ref: string | null;
}

const PAGE_MEDIA_TYPE_KV = Object.entries(PAGE_MEDIA_TYPES).map(([key, value]) => ({ key, value }));

function fromMbtGitHubRef(res: { readonly repository: string; readonly path: string; readonly ref_name?: string } | undefined): GitHubFileReference | null {
  return res ? { repository: res.repository, path: res.path, ref: res.ref_name ?? null } : null;
}

/** The reference a `xmatrix:github-file/…` link names; null for any other link or an invalid one. */
export function parseGitHubFileReference(href: string): GitHubFileReference | null {
  return fromMbtGitHubRef(tailPageMdParseGitHubFileReference(href));
}

/** The link destination that embeds a file; the same reference always gives the same text. */
export function gitHubFileReferenceHref(reference: GitHubFileReference): string {
  return tailPageMdGitHubFileReferenceHref(reference.repository, reference.path, reference.ref ?? undefined);
}

/**
 * A file named by a GitHub link (`https://github.com/<owner>/<repo>/blob/<ref>/<path>`)
 * or by an embed's own link.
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
  return fromMbtGitHubRef(
    tailPageMdGitHubFileFromUrlParts(url.protocol, url.hostname, trimOuterChar(url.pathname, "/")),
  );
}

/** Where the file is on GitHub, for a reader outside the editor. */
export function gitHubFileUrl(reference: GitHubFileReference): string {
  return tailPageMdGitHubFileUrl(reference.repository, reference.path, reference.ref ?? undefined);
}

/** Each GitHub file the page's text embeds, outside code, as canonical link destinations in order. */
export function gitHubFileReferences(markdown: string): string[] {
  return tailPageMdGitHubFileReferences(markdown);
}

export const PAGE_MEDIA_SCHEME = "xmatrix:page-media/";

export interface PageMedia {
  file: string;
  contentHash: string;
  mimeType: string;
  video: boolean;
}

function fromMbtMedia(res: { readonly file: string; readonly content_hash: string; readonly mime_type: string; readonly video: boolean } | undefined): PageMedia | null {
  return res ? { file: res.file, contentHash: res.content_hash, mimeType: res.mime_type, video: res.video } : null;
}

/** The media a `<sha-256>.<extension>` file name names; null when the type is not shown in pages. */
export function pageMediaFile(file: string): PageMedia | null {
  return fromMbtMedia(tailPageMdMediaFile(file, PAGE_MEDIA_TYPE_KV));
}

/** The media a page reference (`xmatrix:page-media/…`) names; null for any other source. */
export function parsePageMedia(src: string): PageMedia | null {
  return fromMbtMedia(tailPageMdParseSchemeMedia(src, PAGE_MEDIA_SCHEME, PAGE_MEDIA_TYPE_KV));
}

/** The reference for content of a type pages show; null for any other type. */
export function pageMediaReference(contentHash: string, mimeType: string): string | null {
  return tailPageMdMediaReference(PAGE_MEDIA_SCHEME, contentHash, extensionForMediaType(mimeType), PAGE_MEDIA_TYPE_KV) ?? null;
}

/** Each media file (`<sha-256>.<extension>`) the page's text references. */
export function pageMediaReferences(markdown: string): string[] {
  return tailPageMdMediaReferences(markdown, PAGE_MEDIA_SCHEME, PAGE_MEDIA_TYPE_KV);
}

export const PAGE_FILE_SCHEME = "xmatrix:page-file/";

export interface PageFileAttachment {
  file: string;
  contentHash: string;
  mimeType: string;
}

function fromMbtFile(res: { readonly file: string; readonly content_hash: string; readonly mime_type: string } | undefined): PageFileAttachment | null {
  return res ? { file: res.file, contentHash: res.content_hash, mimeType: res.mime_type } : null;
}

/** The downloadable file a `<sha-256>.<extension>` name refers to; null when unsupported. */
export function pageFileEntry(file: string): PageFileAttachment | null {
  return fromMbtFile(pageFileEntryMbt(file));
}

/** The downloadable file a page reference (`xmatrix:page-file/…`) names; null otherwise. */
export function parsePageFile(src: string): PageFileAttachment | null {
  return fromMbtFile(tailPageMdParseSchemeFile(src, PAGE_FILE_SCHEME));
}

/** The `xmatrix:page-file/` reference for a file attachment; falls back to `.bin` for unknown safe binary extensions. */
export function pageFileReference(contentHash: string, mimeType: string, filename = ""): string | null {
  return pageFileReferenceMbt(
    PAGE_FILE_SCHEME,
    contentHash,
    mimeType,
    filename,
    extensionForMediaType(mimeType) ?? "",
  ) ?? null;
}

/** Each downloadable file (`<sha-256>.<extension>`) the page's text references. */
export function pageFileReferences(markdown: string): string[] {
  return tailPageMdFileReferences(markdown, PAGE_FILE_SCHEME);
}

export const PAGE_MEDIA_OWNER_KIND = "page_media";

export function pageMediaRefId(pageId: string, contentHash: string): string {
  return tailPageMdMediaRefId("page-media", pageId, contentHash);
}

export const CHANNEL_MEDIA_SCHEME = "xmatrix:channel-media/";
export const CHANNEL_FILE_SCHEME = "xmatrix:channel-file/";
export const CHANNEL_MEDIA_OWNER_KIND = "channel_media";

export function channelMediaRefId(channelId: string, contentHash: string): string {
  return tailPageMdMediaRefId("channel-media", channelId, contentHash);
}

export function parseChannelMedia(src: string): PageMedia | null {
  return fromMbtMedia(tailPageMdParseSchemeMedia(src, CHANNEL_MEDIA_SCHEME, PAGE_MEDIA_TYPE_KV));
}

export function channelMediaReference(contentHash: string, mimeType: string): string | null {
  return tailPageMdMediaReference(CHANNEL_MEDIA_SCHEME, contentHash, extensionForMediaType(mimeType), PAGE_MEDIA_TYPE_KV) ?? null;
}

export function channelMediaReferences(markdown: string): string[] {
  return tailPageMdMediaReferences(markdown, CHANNEL_MEDIA_SCHEME, PAGE_MEDIA_TYPE_KV);
}

export function parseChannelFile(src: string): PageFileAttachment | null {
  return fromMbtFile(tailPageMdParseSchemeFile(src, CHANNEL_FILE_SCHEME));
}

export function channelFileReference(contentHash: string, mimeType: string, filename = ""): string | null {
  return pageFileReferenceMbt(
    CHANNEL_FILE_SCHEME,
    contentHash,
    mimeType,
    filename,
    extensionForMediaType(mimeType) ?? "",
  ) ?? null;
}

export function channelFileReferences(markdown: string): string[] {
  return tailPageMdFileReferences(markdown, CHANNEL_FILE_SCHEME);
}

/**
 * Detects a full-document CRDT lineage duplication where an uncommitted live
 * document holds two or more copies of `base`.
 */
export function isDuplicatedFullPageCorruption(base: string, live: string): boolean {
  return isDuplicatedFullPageCorruptionMbt(base, live);
}
