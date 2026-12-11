import { trimOuterChar, trimTrailingChar } from "@xmatrix/core-mbt";

/**
 * Public share URL contract for Pages (`/p/<slug>-<shortId>`) and Flows (`/f/<slug>-<shortId>`).
 *
 * The trailing 12-character lowercase base36 `publicId` (~62 bits of entropy) is the
 * immutable routing key; the optional ASCII kebab-case slug before the last hyphen is
 * human- and SEO-readable and always redirects to the current canonical segment when stale.
 */

export const PUBLIC_SHARE_ID_LENGTH = 12;
export const PUBLIC_SHARE_ID_ALPHABET = "0123456789abcdefghijklmnopqrstuvwxyz";
export const PUBLIC_SHARE_ID_PATTERN = /^[a-z0-9]{12}$/u;
const PUBLIC_SLUG_MAX_LENGTH = 64;

/** Non-Latin scripts whose titles would produce truncated fragments or ugly percent-encoded URLs if auto-slugged. */
const NON_LATIN_SCRIPT_RE = /[\u3000-\u9fff\uac00-\ud7af\u0400-\u04ff\u0600-\u06ff\u0e00-\u0e7f]/u;
/** Standard hyphenated UUIDs end with 12 hex characters and must not be misread as `<slug>-<shortId>`. */
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/u;

export type PublicShareKind = "page" | "channel";

export function isValidPublicShareId(value: unknown): value is string {
  return typeof value === "string" && PUBLIC_SHARE_ID_PATTERN.test(value);
}

/**
 * Normalizes a user-supplied or derived ASCII kebab-case public slug.
 * Returns `null` when the input contains no ASCII alphanumeric characters.
 */
export function normalizePublicSlug(raw: string | null | undefined): string | null {
  if (typeof raw !== "string") return null;
  const collapsed = raw
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/gu, "-");
  const ascii = trimOuterChar(collapsed, "-");
  if (!ascii) return null;
  if (ascii.length <= PUBLIC_SLUG_MAX_LENGTH) return ascii;
  const truncated = trimTrailingChar(ascii.slice(0, PUBLIC_SLUG_MAX_LENGTH), "-");
  return truncated || null;
}

/**
 * Derives a default SEO slug from a document title when the title is Latin-script.
 * Non-Latin titles (e.g. Chinese/Japanese/Korean) intentionally omit the auto-slug so shared
 * links stay crisp (`/p/<shortId>`) unless the owner sets an explicit custom `publicSlug`.
 */
export function derivePublicSlugFromTitle(title: string | null | undefined): string | null {
  if (typeof title !== "string") return null;
  const trimmed = title.trim();
  if (!trimmed || NON_LATIN_SCRIPT_RE.test(trimmed)) return null;
  const slug = normalizePublicSlug(trimmed);
  if (!slug || !/[a-z]/u.test(slug)) return null;
  return slug;
}

/** Formats `<slug>-<publicId>` when `slug` is non-empty, otherwise `<publicId>`. */
export function formatPublicShareSegment(publicId: string, slug?: string | null): string {
  const normalizedId = publicId.trim().toLowerCase();
  const normalizedSlug = normalizePublicSlug(slug);
  if (!normalizedSlug) return normalizedId;
  const candidate = `${normalizedSlug}-${normalizedId}`;
  // Never emit a segment that collides with the 8-4-4-4-12 UUID shape rejected by `parsePublicShareSegment`.
  return UUID_PATTERN.test(candidate) ? normalizedId : candidate;
}

/** Computes the canonical single-segment path parameter for a published Page or Flow. */
export function canonicalPublicShareSegment(input: {
  publicId: string;
  publicSlug?: string | null;
  title?: string | null;
}): string {
  // Empty string `""` explicitly locks the canonical URL to bare `<publicId>` (e.g., first
  // published with a non-Latin title or owner cleared the custom slug), whereas `null`/`undefined`
  // keeps legacy Latin-title auto-derivation for already-published rows.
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

/**
 * Returns the unified canonical share path for a Page or Flow.
 *
 * - Published documents include their semantic slug (`<slug>-<publicId>` when
 *   derived or custom-set) for human readability and SEO.
 * - Unpublished (Space-only / guest-only) documents emit the opaque 12-char
 *   `publicId` alone (`/p/<publicId>` or `/f/<publicId>`) so private titles are
 *   never leaked in the URL.
 */
export function unifiedSharePath(
  kind: PublicShareKind,
  input: {
    publicId: string;
    publicSlug?: string | null;
    title?: string | null;
    published?: boolean;
  },
): `/${"p" | "f"}/${string}` {
  if (input.published) {
    return publicSharePath(kind, input);
  }
  const prefix = kind === "channel" ? "f" : "p";
  return `/${prefix}/${input.publicId.trim().toLowerCase()}`;
}

/** Parsed single-segment unified share link (`/p/<seg>` or `/f/<seg>`). */
export interface ParsedShareShortLink {
  readonly kind: PublicShareKind;
  readonly publicId: string;
  readonly slug: string | null;
  readonly hash: string;
  readonly origin: string;
}

/**
 * Authorized resolution result for `GET /api/share/resolve/:kind/:publicId`.
 * Returned only when the caller may read the target (Space member, invited guest,
 * or public reader); missing and unauthorized targets both answer 404.
 */
export interface ShareResolveResult {
  readonly kind: PublicShareKind;
  readonly spaceId: string;
  readonly targetId: string;
  readonly publicId: string;
  readonly publicSlug: string | null;
  readonly published: boolean;
  readonly audience: "member" | "guest" | "public";
}

/**
 * Parses a single-segment Page or Flow share URL (`/p/<seg>` or `/f/<seg>`),
 * preserving any `#fragment` (section, block, doc, or message anchor).
 *
 * Rejects legacy 2-segment `/p/<space>/<page>` paths, bare UUIDs, and origins
 * outside `allowedOrigins` when that list is supplied.
 */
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
    const allowed = options.allowedOrigins.some((origin) => {
      try {
        return new URL(origin).origin === url.origin;
      } catch {
        return origin === url.origin;
      }
    });
    if (!allowed) return null;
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

/**
 * Extracts unique 12-char `publicId`s referenced by single-segment `/p/<seg>` or `/f/<seg>`
 * URLs in free-form Markdown or message text. Excludes legacy 2-segment `/p/<space>/<page>`
 * paths and standard UUID segments.
 */
export function extractShareShortIds(text: string, kind: PublicShareKind): string[] {
  if (typeof text !== "string" || !text) return [];
  const prefix = kind === "channel" ? "f" : "p";
  const pattern = new RegExp(
    `(?:https?:\\/\\/[^\\s<>()[\\]"']+|^|[\\s([<"'` + "`" + `])\\/${prefix}\\/([A-Za-z0-9-]+)(?=$|[\\s#?)\\]>"'` + "`" + `,.;:!。，；：！？])`,
    "gu",
  );
  const ids: string[] = [];
  const seen = new Set<string>();
  for (const match of text.matchAll(pattern)) {
    const rawSegment = match[1];
    if (!rawSegment) continue;
    const parsed = parsePublicShareSegment(rawSegment);
    if (!parsed || seen.has(parsed.publicId)) continue;
    seen.add(parsed.publicId);
    ids.push(parsed.publicId);
  }
  return ids;
}

/**
 * Parses a single-segment public share route parameter (`<shortId>` or `<slug>-<shortId>`).
 * Accepts mixed-case inputs and normalizes them to lowercase so callers can redirect to canonical form.
 */
export function parsePublicShareSegment(rawSegment: string): { publicId: string; slug: string | null } | null {
  if (typeof rawSegment !== "string") return null;
  const normalized = rawSegment.trim().toLowerCase();
  if (!normalized || UUID_PATTERN.test(normalized)) return null;
  if (PUBLIC_SHARE_ID_PATTERN.test(normalized)) {
    return { publicId: normalized, slug: null };
  }
  const lastDash = normalized.lastIndexOf("-");
  if (lastDash <= 0) return null;
  const candidateSlug = normalized.slice(0, lastDash);
  const candidateId = normalized.slice(lastDash + 1);
  if (!PUBLIC_SHARE_ID_PATTERN.test(candidateId)) return null;
  return { publicId: candidateId, slug: candidateSlug };
}
