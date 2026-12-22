import {
  buildPublicOgPreviewPath,
  buildPublicSignupPath as mbtBuildPublicSignupPath,
  computeAttributedShareParams,
  computeXIntentPlan,
} from "#mbt/lib_core";
import type { PublicShareKind } from "@xmatrix/protocol";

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
  const params = computeAttributedShareParams(
    options?.source ?? "",
    options?.medium ?? "",
    options?.content ?? "",
    options?.sectionHash ?? "",
  );
  parsed.searchParams.set("ref", params.source);
  parsed.searchParams.set("utm_source", params.source);
  parsed.searchParams.set("utm_medium", params.medium);
  if (params.content) {
    parsed.searchParams.set("utm_content", params.content);
  }
  if (params.cleanHash) {
    parsed.hash = params.cleanHash;
  }
  return parsed.href;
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
  const plan = computeXIntentPlan(input.title, input.quote ?? "", input.content ?? "");
  const shareUrl = buildAttributedShareUrl(input.canonicalUrl, {
    source: "x",
    medium: "organic_social",
    content: plan.content,
    sectionHash: input.sectionHash,
  });
  const intent = new URL("https://x.com/intent/tweet");
  intent.searchParams.set("text", plan.text);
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
    return buildPublicOgPreviewPath(origin, kind, publicId) ?? null;
  } catch {
    return null;
  }
}

/** Builds a clean attributed `/login` CTA destination for anonymous public-page visitors. */
export function buildPublicSignupPath(
  kind: PublicShareKind,
  publicIdOrTargetId: string,
): `/login?${string}` {
  return mbtBuildPublicSignupPath(kind, publicIdOrTargetId) as `/login?${string}`;
}
