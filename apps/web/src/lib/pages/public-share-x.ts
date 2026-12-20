import type { PublicShareKind } from "@xmatrix/protocol";

const X_TWEET_LIMIT = 280;
/** X wraps every URL in t.co, counting 23 chars + 1 separating space. */
const X_URL_BUDGET = 24;

/** Appends clean social attribution query params and an optional `#section:` fragment to a canonical share URL. */
export function buildAttributedShareUrl(
  canonicalUrl: string,
  options?: {
    readonly source?: string;
    readonly medium?: string;
    readonly content?: string;
    readonly sectionHash?: string | null;
  },
): string {
  let parsed: URL;
  try {
    parsed = new URL(canonicalUrl);
  } catch {
    return canonicalUrl;
  }
  const source = options?.source ?? "x";
  const medium = options?.medium ?? "organic_social";
  parsed.searchParams.set("ref", source);
  parsed.searchParams.set("utm_source", source);
  parsed.searchParams.set("utm_medium", medium);
  if (options?.content) {
    parsed.searchParams.set("utm_content", options.content);
  }
  if (options?.sectionHash) {
    const cleanHash = options.sectionHash.startsWith("#") ? options.sectionHash : `#${options.sectionHash}`;
    parsed.hash = cleanHash;
  }
  return parsed.href;
}

function clampForX(text: string, maxChars: number): string {
  const normalized = text.replace(/\s+/gu, " ").trim();
  if ([...normalized].length <= maxChars) return normalized;
  const chars = [...normalized].slice(0, Math.max(1, maxChars - 1));
  return `${chars.join("").trimEnd()}…`;
}

/**
 * Builds a prefilled `https://x.com/intent/tweet` URL for sharing a public Page/Flow
 * or quoting a highlighted passage, staying strictly within X's 280-char post budget.
 */
export function buildXIntentUrl(input: {
  readonly canonicalUrl: string;
  readonly title: string;
  readonly quote?: string | null;
  readonly sectionHash?: string | null;
  readonly content?: string;
}): string {
  const shareUrl = buildAttributedShareUrl(input.canonicalUrl, {
    source: "x",
    medium: "organic_social",
    content: input.content ?? (input.quote ? "quote" : "share_button"),
    sectionHash: input.sectionHash,
  });
  const maxText = X_TWEET_LIMIT - X_URL_BUDGET;
  const cleanQuote = input.quote?.replace(/\s+/gu, " ").trim();
  const cleanTitle = input.title.replace(/\s+/gu, " ").trim();
  let text: string;
  if (cleanQuote) {
    const suffix = cleanTitle ? ` — ${clampForX(cleanTitle, 64)}` : "";
    const quoteBudget = Math.max(40, maxText - [...suffix].length - 2);
    text = `“${clampForX(cleanQuote, quoteBudget)}”${suffix}`;
  } else {
    text = clampForX(cleanTitle || "xMatrix", maxText);
  }
  const intent = new URL("https://x.com/intent/tweet");
  intent.searchParams.set("text", text);
  intent.searchParams.set("url", shareUrl);
  return intent.href;
}

/** Resolves the dynamic 1200x630 OG PNG card URL for previewing inside the Share panel. */
export function buildPublicOgPreviewUrl(
  publicLink: string,
  kind: PublicShareKind,
  publicId: string | null | undefined,
): string | null {
  if (!publicId) return null;
  try {
    const origin = new URL(publicLink).origin;
    const prefix = kind === "channel" ? "f" : "p";
    return `${origin}/og/${prefix}/${encodeURIComponent(publicId)}.png`;
  } catch {
    return null;
  }
}

/** Builds a clean attributed `/login` CTA destination for anonymous public-page visitors. */
export function buildPublicSignupPath(
  kind: PublicShareKind,
  publicIdOrTargetId: string,
): `/login?${string}` {
  const sanitized = publicIdOrTargetId.toLowerCase().replace(/[^a-z0-9._-]/gu, "").slice(0, 48);
  const content = sanitized ? `${kind === "channel" ? "flow" : "page"}_${sanitized}` : "public_doc";
  const params = new URLSearchParams({
    ref: "public_page",
    utm_source: "public_page",
    utm_medium: "referral",
    utm_content: content,
  });
  return `/login?${params.toString()}`;
}
