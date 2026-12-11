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
const PUBLIC_SHARE_ID_SOURCE = `[a-z0-9]{${PUBLIC_SHARE_ID_LENGTH}}`;
export const PUBLIC_SHARE_ID_PATTERN = new RegExp(`^${PUBLIC_SHARE_ID_SOURCE}$`, "u");
const PUBLIC_SLUG_MAX_LENGTH = 64;

/** Non-Latin scripts whose titles would produce truncated fragments or ugly percent-encoded URLs if auto-slugged. */
const NON_LATIN_SCRIPT_RE = /[\u3000-\u9fff\uac00-\ud7af\u0400-\u04ff\u0600-\u06ff\u0e00-\u0e7f]/u;
/** Standard hyphenated UUIDs end with 12 hex characters and must not be misread as `<slug>-<shortId>`. */
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/u;

/** Strict output grammar shared by the link writer and embedded clients. */
const SEGMENT_MAX_LENGTH = PUBLIC_SLUG_MAX_LENGTH + 1 + PUBLIC_SHARE_ID_LENGTH;
export const CANONICAL_PUBLIC_SHARE_SEGMENT_PATTERN = new RegExp(
  `^(?!${UUID_PATTERN.source})(?=.{1,${SEGMENT_MAX_LENGTH}}$)(?:[a-z0-9]+-)*${PUBLIC_SHARE_ID_SOURCE}$`,
  "u",
);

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
  const segment = `${normalizedSlug}-${normalizedId}`;
  // A hex-only slug and id can combine into a UUID, which the reader deliberately rejects.
  return CANONICAL_PUBLIC_SHARE_SEGMENT_PATTERN.test(segment) ? segment : normalizedId;
}

/** Computes the canonical single-segment path parameter for a published Page or Flow. */
export function canonicalPublicShareSegment(input: {
  publicId: string;
  publicSlug?: string | null;
  title?: string | null;
}): string {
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
