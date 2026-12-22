import {
  buildPublicPageJsonLd as mbtBuildPublicPageJsonLd,
  buildPublicPageOgCardPath,
  extractPublicPageImageMatches,
  extractPublicPageSummaryCandidates,
  extractRequestHost,
  finalizePublicPageSummaryParagraph,
  isEligibleExternalOgImageUrl,
  publicPageDescription as mbtPublicPageDescription,
  publicPageLanguage as mbtPublicPageLanguage,
  publicPageLegacyCanonicalPath,
  publicPageMediaRoute,
  shouldRedirectNonPublicReader,
} from "#mbt/lib_core";
import type { Metadata } from "@/web/metadata";
import {
  pageMediaFile,
  parsePageMedia,
  publicSharePath,
  stripMarkdownImages,
  withRoute,
  type PublicPage,
  type PublicShareKind,
} from "@xmatrix/protocol";
import { appUrl, isLegacyHost, shareImage, siteUrl } from "../site-url";
import { getXMatrixHubUrl } from "../xmatrix";

export type PublicPagePresent = { name: string; color: string; kind: "user" | "agent"; activity: string | null };

/**
 * Canonical and OpenGraph metadata for a public reader document (`/p/…` or `/f/…`).
 * Resolves against `metadataBase` (`siteUrl`, i.e. `https://xmatrix.page`).
 */
export function publicReaderMetadata(
  path: `/${string}`,
  loaded: { page: PublicPage } | null,
  summary: (body: string) => string,
  privateTitle: string,
): Metadata {
  // A document that is not public has nothing to say before its reader signs in, and is never listed.
  if (!loaded) return { title: privateTitle, robots: { index: false, follow: false } };
  const title = `${loaded.page.title} · ${loaded.page.spaceName}`;
  const description = summary(loaded.page.body);
  return {
    title,
    description,
    alternates: { canonical: path },
    openGraph: { title, description, url: path, siteName: "xMatrix", type: "article" },
  };
}

/**
 * A non-public reader URL (`/p/…` or `/f/…`) opened at a non-app site/legacy
 * origin (`xmatrix.sh` / `beta.xmatrix.sh`, or a dedicated `siteOrigin`) cannot
 * read the app's session cookie or call the Hub's authenticated reader endpoint,
 * so redirect it to the paired app origin where `<SharedPageGate>` signs the
 * reader in.
 */
export function nonPublicReaderAppRedirect(requestHostHeader: string | null | undefined, path: `/${string}`): string | null {
  if (!requestHostHeader) return null;
  const host = extractRequestHost(requestHostHeader, "");
  const shouldRedirect = shouldRedirectNonPublicReader(
    requestHostHeader,
    appUrl.host,
    appUrl.origin,
    siteUrl.host,
    siteUrl.origin,
    Boolean(host && isLegacyHost(host)),
  );
  return shouldRedirect ? new URL(path, appUrl).href : null;
}

export type PublicPageLoaded = {
  page: PublicPage;
  present: PublicPagePresent[];
  etag?: string | null;
};

/** The first paragraph of prose, cleaned and truncated on a clean boundary for link previews and SEO. */
export function publicPageSummary(body: string): string {
  for (const part of extractPublicPageSummaryCandidates(body)) {
    const cleaned = finalizePublicPageSummaryParagraph(stripMarkdownImages(part));
    if (cleaned) return cleaned;
  }
  return "";
}

/** Prefers an author-written summary when present, falling back to the first clean paragraph of prose. */
export function publicPageDescription(page: Pick<PublicPage, "body" | "summary">): string {
  const hasSummary = typeof page.summary === "string";
  const explicit = mbtPublicPageDescription(hasSummary, hasSummary ? page.summary! : "", "");
  return explicit || publicPageSummary(page.body);
}

/** Detects Chinese vs English content for `<main lang>`, `og:locale`, and JSON-LD `inLanguage`. */
export function publicPageLanguage(page: Pick<PublicPage, "title" | "body">): "zh-CN" | "en" {
  return mbtPublicPageLanguage(page.title, page.body) === "zh-CN" ? "zh-CN" : "en";
}

/** Canonical relative path for a public page or flow (short URL when `publicId` exists, legacy fallback otherwise). */
export function publicPageCanonicalPath(
  page: Pick<PublicPage, "spaceId" | "pageId" | "publicId" | "publicSlug" | "title">,
  kind: PublicShareKind = "page",
): string {
  if (page.publicId) {
    return publicSharePath(kind, {
      publicId: page.publicId,
      publicSlug: page.publicSlug,
      title: page.title,
    });
  }
  return publicPageLegacyCanonicalPath(page.spaceId, page.pageId, kind);
}

/** Canonical absolute URL on the site origin (`https://xmatrix.page/p/...`). */
export function publicPageCanonicalUrl(
  page: Pick<PublicPage, "spaceId" | "pageId" | "publicId" | "publicSlug" | "title">,
  kind: PublicShareKind = "page",
): string {
  return new URL(publicPageCanonicalPath(page, kind), siteUrl).href;
}

/** Public Hub URL for a media file embedded in a published page (prefers `publicId` to avoid leaking `spaceId`). */
export function publicPageMediaUrl(
  page: Pick<PublicPage, "spaceId" | "pageId" | "publicId">,
  file: string,
): string {
  const route = publicPageMediaRoute(page.spaceId, page.pageId, page.publicId ?? "", file);
  return withRoute(getXMatrixHubUrl(), route);
}

/**
 * Extracts the first non-video image from Markdown for `og:image`, falling back to the dynamic
 * 1200x630 editorial OG card (`/og/{p|f}/<publicId>.png`) when a `publicId` exists, or the static
 * 1200x630 brand share card for legacy routes without a `publicId`.
 */
export function publicPageOgImage(
  page: Pick<PublicPage, "spaceId" | "pageId" | "publicId" | "title" | "body" | "headRevision" | "updatedAt">,
  kind: PublicShareKind = "page",
): { url: string; width?: number; height?: number; alt: string; type?: string } {
  for (const match of extractPublicPageImageMatches(page.body)) {
    const alt = match.alt || page.title;
    const media = parsePageMedia(match.rawUrl);
    if (media) {
      if (kind !== "page" || pageMediaFile(media.file)?.video) continue;
      return { url: publicPageMediaUrl(page, media.file), alt };
    }
    if (isEligibleExternalOgImageUrl(match.rawUrl)) {
      return { url: match.rawUrl, alt };
    }
  }
  if (page.publicId) {
    const stamp = Date.parse(page.updatedAt);
    const ogPath = buildPublicPageOgCardPath(
      kind,
      page.publicId,
      page.headRevision,
      Number.isFinite(stamp),
      Number.isFinite(stamp) ? stamp : 0,
    );
    return {
      url: new URL(ogPath, siteUrl).href,
      width: 1200,
      height: 630,
      type: "image/png",
      alt: `${page.title} — xMatrix`,
    };
  }
  return {
    url: new URL(shareImage.url, siteUrl).href,
    width: shareImage.width,
    height: shareImage.height,
    alt: `${page.title} — xMatrix`,
  };
}

/** Full SEO + Open Graph + Twitter metadata for a published page or flow. */
export function buildPublicPageMetadata(page: PublicPage, kind: PublicShareKind = "page"): Metadata {
  const canonicalPath = publicPageCanonicalPath(page, kind) as `/${string}`;
  const canonical = publicPageCanonicalUrl(page, kind);
  const description = publicPageDescription(page);
  const base = publicReaderMetadata(
    canonicalPath,
    { page },
    () => description,
    kind === "channel" ? "Shared flow · xMatrix" : "Shared page · xMatrix",
  );
  const title = typeof base.title === "string" ? base.title : `${page.title} · ${page.spaceName}`;
  const language = publicPageLanguage(page);
  const ogImage = publicPageOgImage(page, kind);
  return {
    ...base,
    description,
    alternates: { canonical },
    openGraph: {
      ...base.openGraph,
      title,
      description,
      url: canonical,
      type: "article",
      siteName: "xMatrix",
      locale: language === "zh-CN" ? "zh_CN" : "en_US",
      ...(page.publishedAt ? { publishedTime: page.publishedAt } : {}),
      modifiedTime: page.updatedAt,
      images: [ogImage],
    },
    twitter: {
      card: "summary_large_image",
      site: "@xMatrix_hq",
      title,
      description,
      images: [ogImage.url],
      imageAlt: ogImage.alt,
    },
  };
}

/** Escaped `schema.org/Article` (+ `FAQPage` when `xmatrix-faq` blocks exist) JSON-LD for search engines and AI crawlers. */
export function buildPublicPageJsonLd(page: PublicPage, kind: PublicShareKind = "page"): string {
  const canonical = publicPageCanonicalUrl(page, kind);
  const description = publicPageDescription(page);
  const language = publicPageLanguage(page);
  const ogImage = publicPageOgImage(page, kind);
  return mbtBuildPublicPageJsonLd(
    page.title,
    description,
    canonical,
    page.publishedAt ?? "",
    page.updatedAt,
    language,
    ogImage.url,
    page.authors.map((a) => ({ kind: a.kind, label: a.label })),
    siteUrl.origin,
    page.body,
  );
}

/** Reads the incoming host from HTTP request headers (`x-forwarded-host` preferred over `host`). */
export function requestHost(headerList: Pick<Headers, "get">): string {
  return extractRequestHost(headerList.get("x-forwarded-host") ?? "", headerList.get("host") ?? "");
}
