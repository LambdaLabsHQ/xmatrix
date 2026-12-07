/**
 * Canonical document-level addressing for Channels and Pages.
 *
 * Channels are live-evaluated documents: external links, citations, TOC section
 * links, and browser URL fragments address document sections (`#section:<slug>`)
 * or opaque document anchors (`#doc:<id>` / `#doc:<id>:h<n>`) rather than
 * leaking chat-log `#message:<id>` addresses. Legacy `#message:<id>` fragments
 * remain readable on parse so existing links keep working seamlessly.
 */

import { trimOuterChar, trimTrailingChar } from "@xmatrix/core-mbt";

export type ChannelDocumentFragment =
  | { readonly kind: "section"; readonly slug: string; readonly occurrence: number }
  | { readonly kind: "heading"; readonly blockId: string; readonly headingIndex: number }
  | { readonly kind: "block"; readonly blockId: string; readonly legacyMessageHash?: true };

export interface DocumentSectionSlugEntry {
  readonly slug: string;
  readonly occurrence: number;
}

const MAX_SECTION_SLUG_CHARS = 64;
const HEADING_SUFFIX_PATTERN = /^(.+):h(0|[1-9]\d*)$/u;
const SECTION_OCCURRENCE_PATTERN = /^(.+)~([2-9]|[1-9]\d+)$/u;

function safeDecode(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

/**
 * Produces a deterministic, readable, Unicode-friendly section slug from a
 * heading title (supporting both Latin and CJK headings).
 */
export function slugifyChannelDocumentHeading(title: string): string {
  const normalized = trimOuterChar(
    title
      .normalize("NFKC")
      .trim()
      .toLowerCase()
      .replace(/[^\p{L}\p{N}]+/gu, "-"),
    "-",
  );
  if (!normalized) return "section";
  if (normalized.length <= MAX_SECTION_SLUG_CHARS) return normalized;
  return trimTrailingChar(normalized.slice(0, MAX_SECTION_SLUG_CHARS), "-") || "section";
}

/**
 * Assigns deterministic `(slug, occurrence)` pairs across an ordered list of
 * document headings so duplicate titles disambiguate cleanly (`~2`, `~3`, …).
 */
export function assignChannelOutlineSectionSlugs(
  entries: readonly { readonly text?: string; readonly title?: string }[],
): DocumentSectionSlugEntry[] {
  const seen = new Map<string, number>();
  return entries.map((entry) => {
    const slug = slugifyChannelDocumentHeading(entry.text ?? entry.title ?? "");
    const occurrence = seen.get(slug) ?? 0;
    seen.set(slug, occurrence + 1);
    return { slug, occurrence };
  });
}

/**
 * Formats a canonical document-address URL fragment (`#section:…` or `#doc:…`).
 * Never emits legacy `#message:…`.
 */
export function formatChannelDocumentHash(address: ChannelDocumentFragment): string {
  if (address.kind === "section") {
    const slug = slugifyChannelDocumentHeading(address.slug);
    const encoded = encodeURIComponent(slug);
    return address.occurrence > 0 ? `#section:${encoded}~${address.occurrence + 1}` : `#section:${encoded}`;
  }
  const encodedId = encodeURIComponent(address.blockId);
  if (address.kind === "heading") {
    const index = Number.isInteger(address.headingIndex) && address.headingIndex >= 0
      ? address.headingIndex
      : 0;
    return `#doc:${encodedId}:h${index}`;
  }
  return `#doc:${encodedId}`;
}

/**
 * Parses a URL hash into a typed `ChannelDocumentFragment`.
 * Accepts canonical `#section:…`, `#doc:…`, `#doc:…:h<n>`, and legacy `#message:…`.
 */
export function parseChannelDocumentHash(hash: string): ChannelDocumentFragment | null {
  const raw = hash.startsWith("#") ? hash.slice(1) : hash;
  if (!raw) return null;

  if (raw.startsWith("section:")) {
    const body = raw.slice("section:".length);
    if (!body) return null;
    const match = SECTION_OCCURRENCE_PATTERN.exec(body);
    const slugPart = match ? match[1]! : body;
    const occurrence = match ? Number(match[2]!) - 1 : 0;
    const decodedSlug = safeDecode(slugPart).trim().toLowerCase();
    if (!decodedSlug) return null;
    return { kind: "section", slug: decodedSlug, occurrence };
  }

  if (raw.startsWith("doc:")) {
    const body = raw.slice("doc:".length);
    if (!body) return null;
    const headingMatch = HEADING_SUFFIX_PATTERN.exec(body);
    if (headingMatch) {
      const blockId = safeDecode(headingMatch[1]!).trim();
      if (!blockId) return null;
      return { kind: "heading", blockId, headingIndex: Number(headingMatch[2]!) };
    }
    const blockId = safeDecode(body).trim();
    if (!blockId) return null;
    return { kind: "block", blockId };
  }

  if (raw.startsWith("message:")) {
    const body = raw.slice("message:".length);
    if (!body) return null;
    const blockId = safeDecode(body).trim();
    if (!blockId) return null;
    return { kind: "block", blockId, legacyMessageHash: true };
  }

  return null;
}

/**
 * Resolves a `#section:<slug>[~N]` address against an ordered outline list,
 * matching exact `(slug, occurrence)` first and falling back to the first
 * heading sharing `slug` if the document shrank.
 */
export function resolveChannelSectionAddress<T extends { readonly text?: string; readonly title?: string }>(
  entries: readonly T[],
  target: { readonly slug: string; readonly occurrence: number },
): T | null {
  if (entries.length === 0) return null;
  const normalizedSlug = slugifyChannelDocumentHeading(target.slug);
  const slugs = assignChannelOutlineSectionSlugs(entries);
  let firstSlugMatch: T | null = null;
  for (let index = 0; index < entries.length; index += 1) {
    const assigned = slugs[index]!;
    if (assigned.slug !== normalizedSlug) continue;
    const entry = entries[index]!;
    if (assigned.occurrence === target.occurrence) return entry;
    if (firstSlugMatch === null) firstSlugMatch = entry;
  }
  return firstSlugMatch;
}
