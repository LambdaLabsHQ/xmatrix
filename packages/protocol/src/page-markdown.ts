import { trimJsWhitespaceEndIndex, trimOuterChar } from "@xmatrix/core-mbt";
import {
  extractGitHubFileRawLinksMbt,
  extractSchemeHashFilesMbt,
  isDuplicatedFullPageCorruptionMbt,
  isSha256HexMbt,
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
  parseHashDotExtMbt,
  replacePageSectionAtMbt,
  sanitizePageTitleMbt,
  validateGitHubFileRefMbt,
} from "#mbt/page_diff_cards";
import {
  assignChannelOutlineSectionSlugs,
  parseChannelDocumentHash,
  resolveChannelSectionAddress,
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
  return pageBlocksMbt(markdown).map((b) => ({
    id: b.id,
    title: b.title,
    depth: b.depth,
    start: b.start,
    end: b.end,
  }));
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

function decodedSegment(segment: string): string | null {
  try {
    return decodeURIComponent(segment);
  } catch {
    return null;
  }
}

function encodedSegment(segment: string): string {
  return encodeURIComponent(segment).replace(/[()]/gu, (char) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`);
}

function validateGitHubRef(owner: string, repo: string, path: readonly string[], ref: string | null): GitHubFileReference | null {
  const res = validateGitHubFileRefMbt(owner, repo, path, ref ?? undefined);
  return res ? { repository: res.repository, path: res.path, ref: res.ref_name ?? null } : null;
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
  return validateGitHubRef(owner!, repo!, path, ref);
}

/** The link destination that embeds a file; the same reference always gives the same text. */
export function gitHubFileReferenceHref(reference: GitHubFileReference): string {
  const path = reference.path.split("/").map(encodedSegment).join("/");
  return `${GITHUB_FILE_REFERENCE_SCHEME}${reference.repository}/${path}${
    reference.ref ? `?ref=${encodeURIComponent(reference.ref)}` : ""}`;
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
  if (url.protocol !== "https:" || !["github.com", "www.github.com"].includes(url.hostname)) return null;
  const parts = trimOuterChar(url.pathname, "/").split("/").map(decodedSegment);
  if (parts.length < 5 || parts.some((part) => part === null) || parts[2] !== "blob") return null;
  const [owner, repo, , ref, ...path] = parts as string[];
  return validateGitHubRef(owner!, repo!, path, ref!);
}

/** Where the file is on GitHub, for a reader outside the editor. */
export function gitHubFileUrl(reference: GitHubFileReference): string {
  const ref = reference.ref ? reference.ref.split("/").map(encodedSegment).join("/") : "HEAD";
  return `https://github.com/${reference.repository}/blob/${ref}/${reference.path.split("/").map(encodedSegment).join("/")}`;
}

/** Each GitHub file the page's text embeds, outside code, as canonical link destinations in order. */
export function gitHubFileReferences(markdown: string): string[] {
  const references = new Set<string>();
  for (const raw of extractGitHubFileRawLinksMbt(markdown)) {
    const reference = parseGitHubFileReference(raw);
    if (reference) references.add(gitHubFileReferenceHref(reference));
  }
  return [...references];
}

export const PAGE_MEDIA_SCHEME = "xmatrix:page-media/";

export interface PageMedia {
  file: string;
  contentHash: string;
  mimeType: string;
  video: boolean;
}

/** The media a `<sha-256>.<extension>` file name names; null when the type is not shown in pages. */
export function pageMediaFile(file: string): PageMedia | null {
  const parsed = parseHashDotExtMbt(file);
  if (!parsed || !Object.hasOwn(PAGE_MEDIA_TYPES, parsed.mime_type)) return null;
  const mimeType = PAGE_MEDIA_TYPES[parsed.mime_type]!;
  return { file, contentHash: parsed.content_hash, mimeType, video: mimeType.startsWith("video/") };
}

/** The media a page reference (`xmatrix:page-media/…`) names; null for any other source. */
export function parsePageMedia(src: string): PageMedia | null {
  return src.startsWith(PAGE_MEDIA_SCHEME) ? pageMediaFile(src.slice(PAGE_MEDIA_SCHEME.length)) : null;
}

/** The reference for content of a type pages show; null for any other type. */
export function pageMediaReference(contentHash: string, mimeType: string): string | null {
  const extension = extensionForMediaType(mimeType);
  return extension && Object.hasOwn(PAGE_MEDIA_TYPES, extension) && isSha256HexMbt(contentHash)
    ? `${PAGE_MEDIA_SCHEME}${contentHash}.${extension}`
    : null;
}

/** Each media file (`<sha-256>.<extension>`) the page's text references. */
export function pageMediaReferences(markdown: string): string[] {
  return extractSchemeHashFilesMbt(markdown, PAGE_MEDIA_SCHEME).filter((file) => pageMediaFile(file) !== null);
}

export const PAGE_FILE_SCHEME = "xmatrix:page-file/";

export interface PageFileAttachment {
  file: string;
  contentHash: string;
  mimeType: string;
}

/** The downloadable file a `<sha-256>.<extension>` name refers to; null when unsupported. */
export function pageFileEntry(file: string): PageFileAttachment | null {
  const res = pageFileEntryMbt(file);
  return res ? { file: res.file, contentHash: res.content_hash, mimeType: res.mime_type } : null;
}

/** The downloadable file a page reference (`xmatrix:page-file/…`) names; null otherwise. */
export function parsePageFile(src: string): PageFileAttachment | null {
  return src.startsWith(PAGE_FILE_SCHEME) ? pageFileEntry(src.slice(PAGE_FILE_SCHEME.length)) : null;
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
  return extractSchemeHashFilesMbt(markdown, PAGE_FILE_SCHEME).filter((file) => pageFileEntry(file) !== null);
}

export const PAGE_MEDIA_OWNER_KIND = "page_media";

export function pageMediaRefId(pageId: string, contentHash: string): string {
  return `page-media:${pageId}:${contentHash}`;
}

export const CHANNEL_MEDIA_SCHEME = "xmatrix:channel-media/";
export const CHANNEL_FILE_SCHEME = "xmatrix:channel-file/";
export const CHANNEL_MEDIA_OWNER_KIND = "channel_media";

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
  return extractSchemeHashFilesMbt(markdown, CHANNEL_MEDIA_SCHEME).filter((file) => pageMediaFile(file) !== null);
}

export function parseChannelFile(src: string): PageFileAttachment | null {
  return src.startsWith(CHANNEL_FILE_SCHEME) ? pageFileEntry(src.slice(CHANNEL_FILE_SCHEME.length)) : null;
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
  return extractSchemeHashFilesMbt(markdown, CHANNEL_FILE_SCHEME).filter((file) => pageFileEntry(file) !== null);
}

/**
 * Detects a full-document CRDT lineage duplication where an uncommitted live
 * document holds two or more copies of `base`.
 */
export function isDuplicatedFullPageCorruption(base: string, live: string): boolean {
  return isDuplicatedFullPageCorruptionMbt(base, live);
}
