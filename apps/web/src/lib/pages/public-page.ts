import type { Metadata } from "next";
import {
  pageMediaFile,
  parsePageMedia,
  publicSharePath,
  withRoute,
  type PublicPage,
  type PublicShareKind,
} from "@xmatrix/protocol";
import { appUrl, isLegacyHost, shareImage, siteUrl } from "../site-url";
import { getXMatrixHubUrl } from "../xmatrix";
import { fetchXMatrixHub } from "../xmatrix-server-hub";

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

async function loadPublicDocument(route: string, label: string):
  Promise<PublicPageLoaded | null> {
  // open-next.config.ts uses a read-only static-assets incremental cache; a Next
  // fetch `revalidate` tries to write back into it and errors on every hit.
  const targetUrl = withRoute(serverHubUrl(), route);
  const response = isE2eFixtureHub()
    ? await fetch(targetUrl, { cache: "no-store" })
    : (await fetchXMatrixHub(targetUrl, { cache: "no-store" })).response;
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`${label} unavailable (${response.status})`);
  const payload = await response.json() as { page: PublicPage; present: PublicPagePresent[] };
  const etag = response.headers.get("etag")?.trim();
  return etag ? { ...payload, etag } : payload;
}

/**
 * A published page as anyone reads it, fetched by the Next server so the page
 * is rendered for search engines and link previews; null when it is not public.
 */
export async function loadPublicPage(spaceId: string, pageId: string):
  Promise<PublicPageLoaded | null> {
  return loadPublicDocument(
    `/api/public/spaces/${encodeURIComponent(spaceId)}/pages/${encodeURIComponent(pageId)}`,
    "public page",
  );
}

/** A published page addressed by its immutable 12-char `publicId`; null when not public. */
export async function loadPublicPageById(publicId: string):
  Promise<PublicPageLoaded | null> {
  return loadPublicDocument(
    `/api/public/pages/${encodeURIComponent(publicId)}`,
    "public page",
  );
}

/** A published Flow as anyone reads it at `/f/<space>/<channel>`; null when it is not public. */
export async function loadPublicChannel(spaceId: string, channelId: string):
  Promise<PublicPageLoaded | null> {
  return loadPublicDocument(
    `/api/public/spaces/${encodeURIComponent(spaceId)}/channels/${encodeURIComponent(channelId)}`,
    "public flow",
  );
}

/** A published Flow addressed by its immutable 12-char `publicId`; null when not public. */
export async function loadPublicChannelById(publicId: string):
  Promise<PublicPageLoaded | null> {
  return loadPublicDocument(
    `/api/public/channels/${encodeURIComponent(publicId)}`,
    "public flow",
  );
}

/** The first paragraph of prose, for search results and link previews. */
export function publicPageSummary(body: string): string {
  const paragraph = body.split(/\n{2,}/u).map((part) => part.trim())
    .find((part) => part && !part.startsWith("#") && !part.startsWith("|") && !part.startsWith("```"));
  return (paragraph ?? "").replace(/[*_`>[\]]/gu, "").slice(0, 200);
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

/** Extracts the first non-video image from Markdown for `og:image`, falling back to the 1200x630 brand share card. */
export function publicPageOgImage(
  page: Pick<PublicPage, "spaceId" | "pageId" | "publicId" | "title" | "body">,
): { url: string; width?: number; height?: number; alt: string } {
  const imageRe = /!\[([^[\]]*)\]\(([^)\s]+)(?:\s+"[^"]*")?\)/gu;
  for (const match of page.body.matchAll(imageRe)) {
    const alt = match[1]?.trim() || page.title;
    const rawUrl = match[2]?.trim() ?? "";
    const media = parsePageMedia(rawUrl);
    if (media) {
      if (pageMediaFile(media.file)?.video) continue;
      return { url: publicPageMediaUrl(page, media.file), alt };
    }
    if (/^https:\/\//iu.test(rawUrl) && !/\.(?:mp4|webm|mov|svg)(?:[?#]|$)/iu.test(rawUrl)) {
      return { url: rawUrl, alt };
    }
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
  const base = publicReaderMetadata(
    canonicalPath,
    { page },
    publicPageSummary,
    kind === "channel" ? "Shared flow · xMatrix" : "Shared page · xMatrix",
  );
  const title = typeof base.title === "string" ? base.title : `${page.title} · ${page.spaceName}`;
  const description = base.description ?? publicPageSummary(page.body);
  const language = publicPageLanguage(page);
  const ogImage = publicPageOgImage(page);
  return {
    ...base,
    alternates: { canonical },
    openGraph: {
      ...base.openGraph,
      title,
      description,
      url: canonical,
      type: "article",
      siteName: "xMatrix",
      locale: language === "zh-CN" ? "zh_CN" : "en_US",
      modifiedTime: page.updatedAt,
      images: [ogImage],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [ogImage.url],
    },
  };
}

/** Escaped `schema.org/Article` JSON-LD for search engines and AI search crawlers. */
export function buildPublicPageJsonLd(page: PublicPage, kind: PublicShareKind = "page"): string {
  const canonical = publicPageCanonicalUrl(page, kind);
  const description = publicPageSummary(page.body);
  const language = publicPageLanguage(page);
  const ogImage = publicPageOgImage(page);
  const payload = {
    "@context": "https://schema.org",
    "@type": "Article",
    headline: page.title,
    description,
    url: canonical,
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
  return JSON.stringify(payload).replace(/</gu, "\\u003c");
}

/** Reads the incoming host from Next.js request headers (`x-forwarded-host` preferred over `host`). */
export function requestHost(headerList: Pick<Headers, "get">): string {
  const raw = headerList.get("x-forwarded-host") || headerList.get("host") || "";
  return raw.split(",")[0]?.trim().toLowerCase() ?? "";
}

function isE2eFixtureHub(): boolean {
  return Boolean(
    process.env.NEXT_PUBLIC_XMATRIX_E2E_COMPATIBILITY_FIXTURE === "1" && process.env.XMATRIX_E2E_SERVER_HUB_URL,
  );
}

/** The browser e2e fixture build has no Hub; its server reads a stand-in the spec serves. */
function serverHubUrl(): string {
  return isE2eFixtureHub() ? process.env.XMATRIX_E2E_SERVER_HUB_URL! : getXMatrixHubUrl();
}
