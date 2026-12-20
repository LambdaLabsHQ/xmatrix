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
import { extractPublicPageFaqs } from "./interactive-blocks";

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
export function nonPublicReaderAppRedirect(requestHost: string | null | undefined, path: `/${string}`): string | null {
  if (!requestHost) return null;
  const host = requestHost.split(",")[0]?.trim().toLowerCase();
  if (!host || host === appUrl.host.toLowerCase()) return null;
  const isSiteOnly = siteUrl.origin !== appUrl.origin && host === siteUrl.host.toLowerCase();
  return isSiteOnly || isLegacyHost(host) ? new URL(path, appUrl).href : null;
}

export type PublicPageLoaded = {
  page: PublicPage;
  present: PublicPagePresent[];
  etag?: string | null;
};

const TRAILING_PUNCTUATION = new Set(["，", ",", "、", "；", ";", "：", ":", "-", "–", "—"]);

function trimTrailingSummaryPunctuation(text: string): string {
  let end = text.length;
  while (end > 0 && TRAILING_PUNCTUATION.has(text[end - 1]!)) end -= 1;
  return text.slice(0, end).trim();
}

/** The first paragraph of prose, cleaned and truncated on a clean boundary for link previews and SEO. */
export function publicPageSummary(body: string): string {
  const parts = body.split(/\n{2,}/u).map((part) => part.trim());
  for (const part of parts) {
    if (!part) continue;
    if (
      part.startsWith("#")
      || part.startsWith("|")
      || part.startsWith("```")
      || part.startsWith("~~~")
      || part.startsWith("<!--")
      || /^[-*_]{3,}$/u.test(part)
    ) {
      continue;
    }
    const withoutImages = stripMarkdownImages(part);
    const cleaned = withoutImages
      .replace(/\[([^[\]\n]+)\]\([^)\s]+(?:\s+"[^"]*")?\)/gu, "$1")
      .replace(/^>\s?/gmu, "")
      .replace(/[*_`~]/gu, "")
      .replace(/\s+/gu, " ")
      .trim();
    if (!cleaned) continue;
    if (cleaned.length <= 180) return cleaned;
    const sliced = cleaned.slice(0, 179);
    const sentenceEnd = Math.max(
      sliced.lastIndexOf("。"),
      sliced.lastIndexOf("！"),
      sliced.lastIndexOf("？"),
      sliced.lastIndexOf(". "),
    );
    if (sentenceEnd >= 90) {
      return sliced.slice(0, sentenceEnd + 1).trim();
    }
    const spaceBreak = sliced.lastIndexOf(" ");
    const cut = spaceBreak >= 120 ? sliced.slice(0, spaceBreak) : sliced;
    return `${trimTrailingSummaryPunctuation(cut)}…`;
  }
  return "";
}

/** Prefers an author-written summary when present, falling back to the first clean paragraph of prose. */
export function publicPageDescription(page: Pick<PublicPage, "body" | "summary">): string {
  const explicit = typeof page.summary === "string" ? page.summary.replace(/\s+/gu, " ").trim() : "";
  return explicit ? explicit.slice(0, 200) : publicPageSummary(page.body);
}

/** Detects Chinese vs English content for `<main lang>`, `og:locale`, and JSON-LD `inLanguage`. */
export function publicPageLanguage(page: Pick<PublicPage, "title" | "body">): "zh-CN" | "en" {
  return /[\u3400-\u9fff]/u.test(page.title + page.body.slice(0, 400)) ? "zh-CN" : "en";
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
  const prefix = kind === "channel" ? "f" : "p";
  return `/${prefix}/${encodeURIComponent(page.spaceId)}/${encodeURIComponent(page.pageId)}`;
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
  const route = page.publicId
    ? `/api/public/pages/${encodeURIComponent(page.publicId)}/media/${encodeURIComponent(file)}`
    : `/api/public/spaces/${encodeURIComponent(page.spaceId)}/pages/${encodeURIComponent(page.pageId)}/media/${encodeURIComponent(file)}`;
  return withRoute(getXMatrixHubUrl(), route);
}

function ogVersionToken(page: Pick<PublicPage, "headRevision" | "updatedAt">): string {
  const stamp = Date.parse(page.updatedAt);
  const rev = Number.isFinite(page.headRevision) ? Math.max(0, Math.floor(page.headRevision)) : 0;
  return Number.isFinite(stamp) ? `${rev}-${Math.floor(stamp / 1000).toString(36)}` : String(rev);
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
  const imageRe = /!\[([^[\]]*)\]\(([^)\s]+)(?:\s+"[^"]*")?\)/gu;
  for (const match of page.body.matchAll(imageRe)) {
    const alt = match[1]?.trim() || page.title;
    const rawUrl = match[2]?.trim() ?? "";
    const media = parsePageMedia(rawUrl);
    if (media) {
      if (kind !== "page" || pageMediaFile(media.file)?.video) continue;
      return { url: publicPageMediaUrl(page, media.file), alt };
    }
    if (/^https:\/\//iu.test(rawUrl) && !/\.(?:mp4|webm|mov|svg)(?:[?#]|$)/iu.test(rawUrl)) {
      return { url: rawUrl, alt };
    }
  }
  if (page.publicId) {
    const prefix = kind === "channel" ? "f" : "p";
    const version = ogVersionToken(page);
    return {
      url: new URL(`/og/${prefix}/${encodeURIComponent(page.publicId)}.png?v=${encodeURIComponent(version)}`, siteUrl).href,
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
  const article = {
    "@type": "Article",
    headline: page.title,
    description,
    url: canonical,
    datePublished: page.publishedAt ?? page.updatedAt,
    dateModified: page.updatedAt,
    inLanguage: language,
    image: ogImage.url,
    ...(page.authors.length > 0
      ? {
          author: page.authors.map((author) => ({
            "@type": author.kind === "agent" ? "SoftwareApplication" : "Person",
            name: author.label,
          })),
        }
      : {}),
    publisher: {
      "@type": "Organization",
      name: "xMatrix",
      url: siteUrl.origin,
    },
  };
  const faqs = extractPublicPageFaqs(page.body);
  const payload = faqs.length > 0
    ? {
        "@context": "https://schema.org",
        "@graph": [
          article,
          {
            "@type": "FAQPage",
            mainEntity: faqs.map((item) => ({
              "@type": "Question",
              name: item.question,
              acceptedAnswer: {
                "@type": "Answer",
                text: item.answer,
              },
            })),
          },
        ],
      }
    : { "@context": "https://schema.org", ...article };
  return JSON.stringify(payload).replace(/</gu, "\\u003c");
}

/** Reads the incoming host from HTTP request headers (`x-forwarded-host` preferred over `host`). */
export function requestHost(headerList: Pick<Headers, "get">): string {
  const raw = headerList.get("x-forwarded-host") || headerList.get("host") || "";
  return raw.split(",")[0]?.trim().toLowerCase() ?? "";
}
