import { fetchEdgeHub } from "../edge-hub-proxy.mjs";
import { isBetaWebEnvironment } from "./security-headers.mjs";
import {
  ALTERNATIVE_BASE_PATHS,
  ALTERNATIVE_VERIFIED_DATE_ISO,
  BLOCKED_SCRAPER_AGENTS,
  ENGLISH_ONLY_SITE_PATHS,
  GUIDE_BASE_PATHS,
  ROBOTS_DISALLOW_PATHS,
  SITE_LOCALES,
  SITE_LOCALE_IDS,
  localizedSitePath,
} from "./site-manifest.mjs";

const DEFAULT_SITE_ORIGIN = "https://xmatrix.page";
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/u;
const ISO_TIMESTAMP_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z$/u;

function normalizeLastmod(value) {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (ISO_DATE_RE.test(trimmed)) return `${trimmed}T00:00:00.000Z`;
  if (ISO_TIMESTAMP_RE.test(trimmed)) return trimmed;
  return null;
}

/**
 * Resolves the `<lastmod>` timestamp used in `/sitemap.xml`:
 * 1. Explicit `env.XMATRIX_SITEMAP_LASTMOD` (runtime/test override)
 * 2. Build-time `__SITEMAP_LASTMOD__` injected by `build-worker.mjs` from the
 *    latest commit touching `apps/web` or `docs/guide`
 * 3. Static fallback (`ALTERNATIVE_VERIFIED_DATE_ISO`).
 */
export function resolveSitemapLastmod(env = {}) {
  const fromEnv = normalizeLastmod(env?.XMATRIX_SITEMAP_LASTMOD);
  if (fromEnv) return fromEnv;
  // eslint-disable-next-line no-undef
  const baked = typeof __SITEMAP_LASTMOD__ === "string" ? normalizeLastmod(__SITEMAP_LASTMOD__) : null;
  if (baked) return baked;
  return `${ALTERNATIVE_VERIFIED_DATE_ISO}T00:00:00.000Z`;
}

export function escapeXml(value) {
  return String(value).replace(/[&"'<>]/gu, (ch) => ({
    "&": "&amp;",
    "\"": "&quot;",
    "'": "&apos;",
    "<": "&lt;",
    ">": "&gt;",
  }[ch]));
}

/**
 * Resolves the canonical public site origin used by `/robots.txt` and `/sitemap.xml`.
 */
export function resolveSiteOrigin(env = {}, requestUrl = null) {
  const candidates = [
    env?.XMATRIX_SITE_ORIGIN,
    env?.NEXT_PUBLIC_SITE_URL,
    env?.XMATRIX_APP_ORIGIN,
    env?.NEXT_PUBLIC_APP_URL,
    typeof process !== "undefined" ? process.env?.NEXT_PUBLIC_SITE_URL : undefined,
    typeof process !== "undefined" ? process.env?.NEXT_PUBLIC_APP_URL : undefined,
    requestUrl?.origin,
    DEFAULT_SITE_ORIGIN,
  ];
  for (const candidate of candidates) {
    if (typeof candidate !== "string" || !candidate.trim()) continue;
    try {
      const parsed = new URL(candidate.trim());
      if (parsed.protocol === "https:" || parsed.protocol === "http:") {
        return parsed.origin;
      }
    } catch {
      // Ignore malformed env values and continue to next candidate.
    }
  }
  return DEFAULT_SITE_ORIGIN;
}

/**
 * Renders the canonical `/robots.txt` document matching `src/app/robots.ts`.
 */
export function renderRobotsTxt(env = {}, requestUrl = null) {
  if (isBetaWebEnvironment(env)) {
    return "User-Agent: *\nDisallow: /\n";
  }
  const siteOrigin = resolveSiteOrigin(env, requestUrl);
  const sitemapHref = new URL("/sitemap.xml", siteOrigin).href;
  const publicSitemapHref = new URL("/public-sitemap.xml", siteOrigin).href;
  const modelsSitemapHref = new URL("/models/sitemap.xml", siteOrigin).href;
  const lines = [];
  for (const agent of BLOCKED_SCRAPER_AGENTS) {
    lines.push(`User-Agent: ${agent}`);
  }
  lines.push("Disallow: /");
  lines.push("");
  lines.push("User-Agent: *");
  lines.push("Allow: /");
  for (const disallowed of ROBOTS_DISALLOW_PATHS) {
    lines.push(`Disallow: ${disallowed}`);
  }
  lines.push("");
  lines.push(`Sitemap: ${sitemapHref}`);
  lines.push(`Sitemap: ${publicSitemapHref}`);
  lines.push(`Sitemap: ${modelsSitemapHref}`);
  lines.push("");
  return lines.join("\n");
}

/**
 * Renders the canonical `/sitemap.xml` document.
 */
export function renderSitemapXml(env = {}, requestUrl = null) {
  const siteOrigin = resolveSiteOrigin(env, requestUrl);
  const lastmod = resolveSitemapLastmod(env);
  const localizedBasePaths = [
    "/",
    "/download",
    "/support",
    ...ALTERNATIVE_BASE_PATHS,
    ...GUIDE_BASE_PATHS,
  ];

  const chunks = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">',
  ];

  for (const basePath of localizedBasePaths) {
    const defaultHref = new URL(localizedSitePath("en", basePath), siteOrigin).href;
    const alternateLinks = [
      ...SITE_LOCALE_IDS.map((id) => {
        const hrefLang = SITE_LOCALES[id].hrefLang;
        const href = new URL(localizedSitePath(id, basePath), siteOrigin).href;
        return `<xhtml:link rel="alternate" hreflang="${escapeXml(hrefLang)}" href="${escapeXml(href)}" />`;
      }),
      `<xhtml:link rel="alternate" hreflang="x-default" href="${escapeXml(defaultHref)}" />`,
    ].join("");

    for (const locale of SITE_LOCALE_IDS) {
      const loc = new URL(localizedSitePath(locale, basePath), siteOrigin).href;
      chunks.push(
        `<url><loc>${escapeXml(loc)}</loc>${alternateLinks}<lastmod>${lastmod}</lastmod></url>`,
      );
    }
  }

  for (const path of ENGLISH_ONLY_SITE_PATHS) {
    const loc = new URL(path, siteOrigin).href;
    chunks.push(`<url><loc>${escapeXml(loc)}</loc><lastmod>${lastmod}</lastmod></url>`);
  }

  chunks.push("</urlset>");
  return chunks.join("\n");
}

/**
 * Renders `/public-sitemap.xml` for published public Pages (`/p/<seg>`) and Flows (`/f/<seg>`).
 */
export function renderPublicSitemapXml(entries, env = {}, requestUrl = null) {
  const siteOrigin = resolveSiteOrigin(env, requestUrl);
  const chunks = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
  ];
  for (const entry of Array.isArray(entries) ? entries : []) {
    if (!entry || typeof entry.canonicalSegment !== "string" || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/u.test(entry.canonicalSegment)) {
      continue;
    }
    const prefix = entry.kind === "channel" ? "f" : "p";
    const loc = new URL(`/${prefix}/${entry.canonicalSegment}`, siteOrigin).href;
    const lastmod = normalizeLastmod(entry.updatedAt) ?? normalizeLastmod(entry.publishedAt);
    chunks.push(
      lastmod
        ? `<url><loc>${escapeXml(loc)}</loc><lastmod>${lastmod}</lastmod></url>`
        : `<url><loc>${escapeXml(loc)}</loc></url>`,
    );
  }
  chunks.push("</urlset>");
  return chunks.join("\n");
}

/**
 * Native Cloudflare Worker handler for `/public-sitemap.xml`.
 * Proxies the bounded control-plane sitemap list from Hub and caches for 5 minutes.
 */
export async function tryServePublicSitemap(request, url, env = {}, _ctx = {}, options = {}) {
  if (url.pathname !== "/public-sitemap.xml") return null;
  const method = request.method.toUpperCase();
  if (method !== "GET" && method !== "HEAD") {
    return new Response(null, { status: 405, headers: { allow: "GET, HEAD" } });
  }
  if (isBetaWebEnvironment(env)) {
    return new Response(null, { status: 404, headers: { "cache-control": "private, no-store" } });
  }
  const hubOrigin = typeof env?.XMATRIX_HUB_ORIGIN === "string" && env.XMATRIX_HUB_ORIGIN.trim()
    ? env.XMATRIX_HUB_ORIGIN.trim().replace(/\/+$/u, "")
    : "";
  let entries = [];
  if (hubOrigin) {
    try {
      const hop = await fetchEdgeHub(
        env,
        `${hubOrigin}/api/public/sitemap`,
        { method: "GET", headers: { accept: "application/json" } },
        { fetch: options.fetchImpl ?? fetch },
      );
      if (hop.response.ok) {
        const data = await hop.response.json();
        if (Array.isArray(data?.entries)) entries = data.entries;
      }
    } catch {
      entries = [];
    }
  }
  const xml = renderPublicSitemapXml(entries, env, url);
  return new Response(method === "HEAD" ? null : xml, {
    status: 200,
    headers: {
      "content-type": "application/xml; charset=utf-8",
      "cache-control": "public, max-age=300, stale-while-revalidate=600",
    },
  });
}

/**
 * Native Cloudflare Worker handler for `/robots.txt` and `/sitemap.xml`.
 * Returns `null` when the request is for any other path.
 */
export function tryServeRobotsOrSitemap(request, url, env = {}) {
  const method = request.method.toUpperCase();
  if (url.pathname === "/robots.txt") {
    if (method !== "GET" && method !== "HEAD") {
      return new Response(null, { status: 405, headers: { allow: "GET, HEAD" } });
    }
    const body = method === "HEAD" ? null : renderRobotsTxt(env, url);
    return new Response(body, {
      status: 200,
      headers: {
        "content-type": "text/plain; charset=utf-8",
        "cache-control": "public, max-age=0, must-revalidate",
      },
    });
  }
  if (url.pathname === "/sitemap.xml") {
    if (method !== "GET" && method !== "HEAD") {
      return new Response(null, { status: 405, headers: { allow: "GET, HEAD" } });
    }
    const body = method === "HEAD" ? null : renderSitemapXml(env, url);
    return new Response(body, {
      status: 200,
      headers: {
        "content-type": "application/xml; charset=utf-8",
        "cache-control": "public, max-age=0, must-revalidate",
      },
    });
  }
  return null;
}
