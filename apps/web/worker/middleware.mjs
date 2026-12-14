import {
  LEGACY_ALTERNATIVE_REDIRECTS,
  isNonDefaultSiteLocale,
  localizedSitePath,
} from "./site-manifest.mjs";

const SKIP_MIDDLEWARE_PREFIXES = [
  "/_next/static/",
  "/_next/image",
  "/assets/",
  "/_astro/",
  "/static/mermaid/",
  "/p/",
  "/f/",
  "/api/",
];

const SKIP_MIDDLEWARE_EXACT = new Set([
  "/favicon.ico",
  "/sitemap.xml",
  "/robots.txt",
]);

const SKIP_IMAGE_EXT_RE = /\.(?:svg|png|jpg|jpeg|gif|webp)$/iu;

function redirectLegacyAlternative(url, routeSlug, locale) {
  const redirectTarget = LEGACY_ALTERNATIVE_REDIRECTS[routeSlug];
  if (!redirectTarget) return null;
  const target = new URL(url.href);
  target.pathname = localizedSitePath(locale, redirectTarget);
  return Response.redirect(target.href, 308);
}

/**
 * Native Cloudflare Worker implementation of the external routing/redirect rules
 * previously enforced in `src/middleware.ts`:
 *
 * - Blocks direct external access to internal render prefixes (`/loc`, `/loc/*`,
 *   `/alternatives`, `/alternatives/*`, `/<locale>/alternatives*`) with 404.
 * - Permanently redirects retired competitor slugs (`*-alternatives`) with 308,
 *   preserving query parameters and locale prefix.
 * - Intentionally does NOT rewrite public localized paths (`/zh/docs`, ...) or
 *   workspace paths (`/app/*`) so Astro and the Vite SPA receive the original URL.
 */
export function tryHandleWorkerMiddleware(request, url) {
  const { pathname } = url;
  if (
    SKIP_MIDDLEWARE_EXACT.has(pathname) ||
    SKIP_MIDDLEWARE_PREFIXES.some((prefix) => pathname.startsWith(prefix)) ||
    SKIP_IMAGE_EXT_RE.test(pathname)
  ) {
    return null;
  }

  // Internal render prefixes are never publicly addressable directly.
  if (
    pathname === "/loc" ||
    pathname.startsWith("/loc/") ||
    pathname === "/alternatives" ||
    pathname.startsWith("/alternatives/")
  ) {
    return new Response(null, { status: 404 });
  }

  // Flat root-level English retired competitor landing redirects: `/superset-alternatives`, …
  if (pathname.endsWith("-alternatives") && !pathname.slice(1).includes("/")) {
    const redirected = redirectLegacyAlternative(url, pathname.slice(1), "en");
    if (redirected) return redirected;
  }

  // Localized public routes: `/zh`, `/zh-tw`, `/ja`, `/ko`, `/es` and their subpaths.
  const segments = pathname.slice(1).split("/");
  const maybeLocale = segments[0];
  if (maybeLocale && isNonDefaultSiteLocale(maybeLocale)) {
    const rest = segments.slice(1);
    const [head, ...tail] = rest;
    if (head === "alternatives") {
      return new Response(null, { status: 404 });
    }
    if (tail.length === 0 && head && head.endsWith("-alternatives")) {
      const redirected = redirectLegacyAlternative(url, head, maybeLocale);
      if (redirected) return redirected;
    }
  }

  return null;
}
