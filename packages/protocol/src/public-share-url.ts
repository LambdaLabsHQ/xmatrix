import {
  canDerivePublicSlugFromTitle,
  collapsePublicSlugFromNfkd,
  formatPublicShareSegment as mbtFormatPublicShareSegment,
  isValidPublicShareIdJson,
  parsePublicShareSegment as mbtParsePublicShareSegment,
  scanShareShortLinkCandidates,
  slugHasAsciiLetter,
} from "#mbt/page_presence_contracts";
import { trimOuterChar, trimTrailingChar } from "@xmatrix/core-mbt";
import { encodeMbtSentinelJson } from "./plain-record.js";

/**
 * Public share URL contract for Pages (`/p/<slug>-<shortId>`) and Flows (`/f/<slug>-<shortId>`).
 */

export const PUBLIC_SHARE_ID_LENGTH = 12;
export const PUBLIC_SHARE_ID_ALPHABET = "0123456789abcdefghijklmnopqrstuvwxyz";
const PUBLIC_SLUG_MAX_LENGTH = 64;

export type PublicShareKind = "page" | "channel";

export function isValidPublicShareId(value: unknown): value is string {
  return isValidPublicShareIdJson(encodeMbtSentinelJson(value));
}

/**
 * Normalizes a user-supplied or derived ASCII kebab-case public slug.
 * Returns `null` when the input contains no ASCII alphanumeric characters.
 */
export function normalizePublicSlug(raw: string | null | undefined): string | null {
  if (typeof raw !== "string") return null;
  const collapsed = collapsePublicSlugFromNfkd(raw.normalize("NFKD"));
  const ascii = trimOuterChar(collapsed, "-");
  if (!ascii) return null;
  if (ascii.length <= PUBLIC_SLUG_MAX_LENGTH) return ascii;
  const truncated = trimTrailingChar(ascii.slice(0, PUBLIC_SLUG_MAX_LENGTH), "-");
  return truncated || null;
}

/**
 * Derives a default SEO slug from a document title when the title is Latin-script.
 */
export function derivePublicSlugFromTitle(title: string | null | undefined): string | null {
  if (typeof title !== "string" || !canDerivePublicSlugFromTitle(title)) return null;
  const slug = normalizePublicSlug(title.trim());
  if (!slug || !slugHasAsciiLetter(slug)) return null;
  return slug;
}

/** Formats `<slug>-<publicId>` when `slug` is non-empty, otherwise `<publicId>`. */
export function formatPublicShareSegment(publicId: string, slug?: string | null): string {
  return mbtFormatPublicShareSegment(publicId, normalizePublicSlug(slug) ?? undefined);
}

/** Computes the canonical single-segment path parameter for a published Page or Flow. */
export function canonicalPublicShareSegment(input: {
  publicId: string;
  publicSlug?: string | null;
  title?: string | null;
}): string {
  if (input.publicSlug === "") {
    return formatPublicShareSegment(input.publicId, null);
  }
  const effectiveSlug = normalizePublicSlug(input.publicSlug) ?? derivePublicSlugFromTitle(input.title);
  return formatPublicShareSegment(input.publicId, effectiveSlug);
}

/** Returns the canonical relative path (`/p/...` or `/f/...`) for a published Page or Flow. */
export function publicSharePath(
  kind: PublicShareKind,
  input: { publicId: string; publicSlug?: string | null; title?: string | null },
): `/${"p" | "f"}/${string}` {
  const prefix = kind === "channel" ? "f" : "p";
  return `/${prefix}/${canonicalPublicShareSegment(input)}`;
}

/** Returns the unified single-segment share path (`/p/<seg>` or `/f/<seg>`) for a Page or Flow. */
export function unifiedSharePath(
  kind: PublicShareKind,
  input: {
    publicId: string;
    publicSlug?: string | null;
    title?: string | null;
    published?: boolean;
  },
): `/${"p" | "f"}/${string}` {
  const prefix = kind === "channel" ? "f" : "p";
  if (input.published) {
    return `/${prefix}/${canonicalPublicShareSegment(input)}`;
  }
  return `/${prefix}/${formatPublicShareSegment(input.publicId, null)}`;
}

/** Default trusted xMatrix origins when callers do not supply deployment-specific origins. */
export const DEFAULT_SHARE_LINK_ORIGINS: readonly string[] = [
  "https://xmatrix.page",
  "https://www.xmatrix.page",
  "https://beta.xmatrix.page",
  "https://xmatrix.sh",
  "https://www.xmatrix.sh",
  "https://beta.xmatrix.sh",
];

/** Parsed single-segment unified share link (`/p/<seg>` or `/f/<seg>`). */
export interface ParsedShareShortLink {
  readonly kind: PublicShareKind;
  readonly publicId: string;
  readonly slug: string | null;
  readonly hash: string;
  readonly origin: string;
}

/** One matched single-segment share link inside free-form Markdown or prose text. */
export interface ShareShortLinkMatch {
  readonly kind: PublicShareKind;
  readonly publicId: string;
  readonly slug: string | null;
  readonly hash: string;
  readonly origin: string | null;
  readonly raw: string;
  readonly start: number;
  readonly end: number;
}

export interface ShareResolveResult {
  readonly kind: PublicShareKind;
  readonly spaceId: string;
  readonly targetId: string;
  readonly publicId: string;
  readonly publicSlug: string | null;
  readonly published: boolean;
  readonly audience: "member" | "guest" | "public";
}

function normalizedAllowedOrigins(origins?: readonly string[]): Set<string> {
  const source = origins && origins.length > 0 ? origins : DEFAULT_SHARE_LINK_ORIGINS;
  const set = new Set<string>();
  for (const origin of source) {
    try {
      set.add(new URL(origin).origin);
    } catch {
      if (origin) set.add(origin);
    }
  }
  return set;
}

export function parseShareShortLink(
  href: string,
  options?: { base?: string; allowedOrigins?: readonly string[] },
): ParsedShareShortLink | null {
  if (typeof href !== "string" || !href.trim()) return null;
  let url: URL;
  try {
    url = options?.base ? new URL(href, options.base) : new URL(href);
  } catch {
    return null;
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return null;
  if (options?.allowedOrigins && options.allowedOrigins.length > 0) {
    if (!normalizedAllowedOrigins(options.allowedOrigins).has(url.origin)) return null;
  }
  const segments = url.pathname.split("/").filter(Boolean);
  if (segments.length !== 2) return null;
  const [prefix, rawSegment] = segments;
  const kind: PublicShareKind | null = prefix === "p" ? "page" : prefix === "f" ? "channel" : null;
  if (!kind || !rawSegment) return null;
  let decoded = rawSegment;
  try {
    decoded = decodeURIComponent(rawSegment);
  } catch {
    return null;
  }
  const parsed = parsePublicShareSegment(decoded);
  if (!parsed) return null;
  return {
    kind,
    publicId: parsed.publicId,
    slug: parsed.slug,
    hash: url.hash,
    origin: url.origin,
  };
}

export function extractShareShortLinkMatches(
  text: string,
  kind: PublicShareKind,
  options?: { allowedOrigins?: readonly string[] },
): ShareShortLinkMatch[] {
  if (typeof text !== "string" || !text) return [];
  const allowed = normalizedAllowedOrigins(options?.allowedOrigins);
  const matches: ShareShortLinkMatch[] = [];
  for (const cand of scanShareShortLinkCandidates(text, kind)) {
    const parsed = cand.is_relative
      ? parseShareShortLink(cand.raw, { base: "https://xmatrix.local" })
      : parseShareShortLink(cand.raw);
    if (!parsed || parsed.kind !== kind) continue;
    if (!cand.is_relative && !allowed.has(parsed.origin)) continue;
    matches.push({
      kind,
      publicId: parsed.publicId,
      slug: parsed.slug,
      hash: parsed.hash,
      origin: cand.is_relative ? null : parsed.origin,
      raw: cand.raw,
      start: cand.start,
      end: cand.end,
    });
  }
  return matches;
}

export function extractShareShortIds(
  text: string,
  kind: PublicShareKind,
  options?: { allowedOrigins?: readonly string[] },
): string[] {
  const ids: string[] = [];
  const seen = new Set<string>();
  for (const match of extractShareShortLinkMatches(text, kind, options)) {
    if (seen.has(match.publicId)) continue;
    seen.add(match.publicId);
    ids.push(match.publicId);
  }
  return ids;
}

export function parsePublicShareSegment(rawSegment: string): { publicId: string; slug: string | null } | null {
  if (typeof rawSegment !== "string") return null;
  const parsed = mbtParsePublicShareSegment(rawSegment);
  return parsed !== undefined ? { publicId: parsed.public_id, slug: parsed.slug ?? null } : null;
}
