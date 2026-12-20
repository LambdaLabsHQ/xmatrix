import {
  tryProxyEdgeHubRequest,
  tryServeEdgeClientCompatibility,
  tryServeFastNativeSession,
} from "./edge-hub-proxy.mjs";
import {
  buildConditionalHtmlResponse,
  finalizeAndCachePublicShareResponse,
  isPlainHtmlNavigation,
  matchPublicShareCacheTarget,
  tryServeRevalidatedPublicShare,
} from "./public-share-cache.mjs";
import {
  isReleaseDownloadHost,
  releaseDownloadNotFoundResponse,
  serveReleaseAssetFromWorker,
} from "./release-download.mjs";
import { legacyPushServiceWorkerCleanup, siteOriginRedirect } from "./site-host.mjs";
import { tryHandleWorkerMiddleware } from "./worker/middleware.mjs";
import {
  applyQueuedWorkerSetCookies,
  runWithWorkerRequestContext,
} from "./worker/request-context.mjs";
import { tryHandlePublicOgImage } from "./worker/public-og-image.mjs";
import { tryServePublicSitemap, tryServeRobotsOrSitemap } from "./worker/robots-sitemap.mjs";
import { applySecurityHeaders } from "./worker/security-headers.mjs";

import { isAppShellPath } from "./src/lib/app-shell-route.ts";

function isPlainHtmlShellNavigation(request, pathname) {
  return isAppShellPath(pathname) && isPlainHtmlNavigation(request);
}

function buildAppShellResponse(entry, request) {
  return buildConditionalHtmlResponse(request, new Headers(entry.headers), entry.body, entry.etag);
}

function escapeHtmlAttr(value) {
  return value.replace(/[&"'<>]/gu, (ch) => (
    { "&": "&amp;", "\"": "&quot;", "'": "&#39;", "<": "&lt;", ">": "&gt;" }[ch]
  ));
}

function withReleaseTagSuffix(etag, suffix) {
  if (!etag || !suffix) return etag;
  const trimmed = etag.trim();
  if (trimmed.endsWith("\"")) return `${trimmed.slice(0, -1)}-${suffix}"`;
  return `${trimmed}-${suffix}`;
}

export async function withRuntimeReleaseMeta(response, env, method) {
  const buildId = typeof env?.XMATRIX_WEB_BUILD_ID === "string" ? env.XMATRIX_WEB_BUILD_ID.trim() : "";
  const release = typeof env?.XMATRIX_SENTRY_RELEASE === "string" ? env.XMATRIX_SENTRY_RELEASE.trim() : "";
  const version = typeof env?.XMATRIX_RELEASE_VERSION === "string" ? env.XMATRIX_RELEASE_VERSION.trim() : "";
  if ((!buildId && !release && !version) || response.status !== 200) return response;
  if (!(response.headers.get("content-type") || "").includes("text/html")) return response;
  const tags = [
    buildId ? `<meta name="xmatrix-build-id" content="${escapeHtmlAttr(buildId)}"/>` : "",
    release ? `<meta name="xmatrix-release" content="${escapeHtmlAttr(release)}"/>` : "",
    version ? `<meta name="xmatrix-release-version" content="${escapeHtmlAttr(version)}"/>` : "",
  ].join("");
  const headers = new Headers(response.headers);
  if (buildId && headers.has("etag")) {
    headers.set("etag", withReleaseTagSuffix(headers.get("etag"), buildId.slice(0, 12)));
  }
  if (method === "HEAD") {
    headers.delete("content-length");
    return new Response(null, { status: response.status, statusText: response.statusText, headers });
  }
  const html = await response.text();
  const injected = html.replace(/<head(?:\s[^>]*)?>/iu, (match) => `${match}${tags}`);
  if (injected === html) {
    return new Response(html, { status: response.status, statusText: response.statusText, headers });
  }
  const bytes = new TextEncoder().encode(injected);
  if (headers.has("content-length")) headers.set("content-length", String(bytes.byteLength));
  return new Response(bytes, { status: response.status, statusText: response.statusText, headers });
}

export function isVersionedStaticAssetPrefix(pathname) {
  return /^\/(?:assets|_astro|static\/mermaid)\//u.test(pathname);
}

export function isImmutableStaticAssetPath(pathname) {
  const filename = pathname.split("/").at(-1) || "";
  if (
    /^\/static\/mermaid\/[0-9A-Za-z._-]+\/(?:mermaid\.esm\.min\.mjs|chunks\/mermaid\.esm\.min\/[^/]+\.mjs)$/u.test(pathname)
  ) {
    return true;
  }
  // Native Vite (`/assets/`) and Astro (`/_astro/`) content-hashed bundles
  if (
    /^\/(?:assets|_astro)\//u.test(pathname) &&
    /[-.][0-9A-Za-z_-]{8,}\.(?:js|mjs|css|woff2|webp|avif|png|svg)$/u.test(filename)
  ) {
    return true;
  }
  // Content-hashed fonts and textures (public-asset-hashes.test.mjs)
  if (/^\/(?:fonts|textures)\/[^/]+\.[0-9a-f]{10}\.(?:woff2|webp)$/u.test(pathname)) {
    return true;
  }
  return false;
}

export function isSwrStaticAssetPath(pathname) {
  return (
    /^\/(?:agent-vendors|app-connectors|brand|role-avatars)\//u.test(pathname) ||
    /^\/(?:favicon\.ico|apple-touch-icon\.png|(?:android-chrome|icon)-[0-9x]+\.png)$/u.test(pathname)
  );
}

/**
 * Pipes known uncompressed download/range streams through FixedLengthStream so
 * workerd preserves Content-Length instead of chunked transfer encoding.
 */
export function withFixedContentLength(request, response, ctx) {
  const FixedLength = globalThis.FixedLengthStream;
  if (request.method === "HEAD" || !response.body || typeof FixedLength !== "function") {
    return response;
  }
  const isDownloadOrRange = Boolean(
    response.headers.get("content-disposition")?.trim() ||
    response.headers.get("content-range") ||
    response.headers.get("accept-ranges")?.trim().toLowerCase() === "bytes"
  );
  if (!isDownloadOrRange) {
    return response;
  }
  const encoding = response.headers.get("content-encoding");
  if (encoding && encoding.trim().toLowerCase() !== "identity") {
    return response;
  }
  const rawLength = response.headers.get("content-length");
  if (!rawLength || !/^\d+$/u.test(rawLength.trim())) {
    return response;
  }
  const length = Number(rawLength.trim());
  if (!Number.isSafeInteger(length)) {
    return response;
  }
  if (request.signal?.aborted) {
    void response.body.cancel().catch(() => {});
    return response;
  }
  const fixed = new FixedLength(length);
  const piped = response.body
    .pipeTo(fixed.writable, request.signal ? { signal: request.signal } : undefined)
    .catch(() => {});
  if (typeof ctx?.waitUntil === "function") ctx.waitUntil(piped);
  return new Response(fixed.readable, response);
}

/**
 * Creates the native Cloudflare Worker `fetch` handler for xMatrix Web.
 *
 * All `/api/*`, `/_hub/api/*`, `/robots.txt`, `/sitemap.xml`, release downloads,
 * external redirect/404 middleware rules, static asset cache headers, and
 * security headers run natively here. Non-API HTML/SSR requests fall through
 * to `fallbackHandler` with the original URL intact and `WorkerRequestContext`
 * bound via `AsyncLocalStorage` (so downstream Astro/Vite/dynamic page handlers
 * can read `getWorkerRequestHeaders()`, `getWorkerEnv()`, and `getWorkerExecutionContext()`).
 */
export function createWebWorker({
  fallbackHandler,
  apiHandler = null,
  applyHeaders = true,
} = {}) {
  // Settled-only isolate cache for the build-immutable prerendered app shell HTML.
  let settledAppShell = null;

  const invokeFallback = (request, env, ctx) => {
    if (typeof fallbackHandler === "function") {
      return fallbackHandler(request, env, ctx);
    }
    if (fallbackHandler && typeof fallbackHandler.fetch === "function") {
      return fallbackHandler.fetch(request, env, ctx);
    }
    return new Response("Not found", { status: 404 });
  };

  return {
    async fetch(request, env = {}, ctx = {}) {
      const url = new URL(request.url);
      // Loopback and dot-less hosts (localhost, wrangler's `placeholder`) are never public.
      if (url.protocol === "http:" && url.hostname !== "127.0.0.1" && url.hostname.includes(".")) {
        // Run before any handler or assets; forwarded headers cannot bypass TLS.
        url.protocol = "https:";
        return Response.redirect(url.href, 308);
      }

      const finalize = (response, { skipSecurityHeaders = false } = {}) => {
        let out = applyQueuedWorkerSetCookies(response);
        if (applyHeaders && !skipSecurityHeaders) {
          out = applySecurityHeaders(out, url.pathname, env);
        }
        return withFixedContentLength(request, out, ctx);
      };

      return runWithWorkerRequestContext(
        { request, url, headers: request.headers, env, ctx },
        async () => {
          if (isReleaseDownloadHost(url, env)) {
            const releaseAsset = await serveReleaseAssetFromWorker(request, url, env, ctx);
            return releaseAsset ?? releaseDownloadNotFoundResponse();
          }

          const legacySwCleanup = legacyPushServiceWorkerCleanup(url, env);
          if (legacySwCleanup) return finalize(legacySwCleanup);

          const toApp = siteOriginRedirect(url, env);
          if (toApp) return finalize(toApp, { skipSecurityHeaders: true });

          const edgeHubResponse = await tryProxyEdgeHubRequest(request, url, env);
          if (edgeHubResponse) return finalize(edgeHubResponse);

          const fastNativeSession = tryServeFastNativeSession(request, url);
          if (fastNativeSession) return finalize(fastNativeSession);

          const edgeCompat = await tryServeEdgeClientCompatibility(request, url, env);
          if (edgeCompat) return finalize(edgeCompat);

          // R2 release binary edge-cache fast path runs before generic API router.
          // Returned directly to preserve Cloudflare `{ encodeBody: "manual" }` on pre-gzipped assets.
          const releaseAsset = await serveReleaseAssetFromWorker(request, url, env, ctx);
          if (releaseAsset) return releaseAsset;

          if (typeof apiHandler === "function") {
            const apiResponse = await apiHandler(request, url, env, ctx);
            if (apiResponse) return finalize(apiResponse);
          } else if (url.pathname === "/api/web-build" && (request.method === "GET" || request.method === "HEAD")) {
            const buildId = typeof env?.XMATRIX_WEB_BUILD_ID === "string" ? env.XMATRIX_WEB_BUILD_ID.trim() : "";
            const version = typeof env?.XMATRIX_RELEASE_VERSION === "string" ? env.XMATRIX_RELEASE_VERSION.trim() : "";
            if (buildId) {
              const body = request.method === "HEAD" ? null : JSON.stringify({ buildId, ...(version ? { version } : {}) });
              return finalize(new Response(body, {
                status: 200,
                headers: {
                  "content-type": "application/json",
                  "cache-control": "no-store, no-cache, must-revalidate, max-age=0",
                  pragma: "no-cache",
                },
              }));
            }
          }

          const robotsOrSitemap = tryServeRobotsOrSitemap(request, url, env);
          if (robotsOrSitemap) return finalize(robotsOrSitemap);

          const publicSitemap = await tryServePublicSitemap(request, url, env, ctx);
          if (publicSitemap) return finalize(publicSitemap);

          const publicOgImage = await tryHandlePublicOgImage(request, url, env, ctx);
          if (publicOgImage) return finalize(publicOgImage);

          const middlewareResponse = tryHandleWorkerMiddleware(request, url);
          if (middlewareResponse) {
            return finalize(middlewareResponse, {
              skipSecurityHeaders: middlewareResponse.status >= 300 && middlewareResponse.status < 400,
            });
          }

          const isShellNav = isPlainHtmlShellNavigation(request, url.pathname);
          const isPublicSharePath = url.pathname.startsWith("/p/") || url.pathname.startsWith("/f/");
          const publicShareTarget = isPublicSharePath ? matchPublicShareCacheTarget(request, url, env) : null;
          if (publicShareTarget) {
            const cachedPublic = await tryServeRevalidatedPublicShare(request, publicShareTarget, ctx);
            if (cachedPublic) return finalize(cachedPublic);
          }

          if (!isPublicSharePath && env?.ASSETS && typeof env.ASSETS.fetch === "function" && (request.method === "GET" || request.method === "HEAD")) {
            const asset = await env.ASSETS.fetch(request);
            if (asset.status !== 404) {
              if ((asset.status === 200 || asset.status === 304) && isImmutableStaticAssetPath(url.pathname)) {
                const response = new Response(asset.body, asset);
                response.headers.set("cache-control", "public, max-age=31536000, immutable");
                return finalize(response);
              }
              if ((asset.status === 200 || asset.status === 304) && isSwrStaticAssetPath(url.pathname)) {
                const response = new Response(asset.body, asset);
                response.headers.set("cache-control", "public, max-age=86400, stale-while-revalidate=604800");
                return finalize(response);
              }
              return finalize(await withRuntimeReleaseMeta(asset, env, request.method));
            }
            await asset.body?.cancel();
            if (isVersionedStaticAssetPrefix(url.pathname)) {
              const buildId = typeof env?.XMATRIX_WEB_BUILD_ID === "string" ? env.XMATRIX_WEB_BUILD_ID.trim() : "";
              const headers = new Headers({
                "content-type": "text/plain; charset=utf-8",
                "cache-control": "no-store, no-cache, must-revalidate, max-age=0",
                ...(buildId ? { "x-xmatrix-build-id": buildId } : {}),
              });
              return finalize(new Response(request.method === "HEAD" ? null : "Not found", { status: 404, headers }));
            }
          }

          if (isShellNav && settledAppShell && settledAppShell.origin === url.origin) {
            return finalize(buildAppShellResponse(settledAppShell, request));
          }

          let response = await invokeFallback(request, env, ctx);
          if (response.headers.get("cache-control")?.startsWith("s-maxage=")) {
            const revalidated = new Response(response.body, response);
            revalidated.headers.set("cache-control", "public, max-age=0, must-revalidate");
            response = revalidated;
          }
          response = await withRuntimeReleaseMeta(response, env, request.method);
          if (publicShareTarget) {
            response = await finalizeAndCachePublicShareResponse(request, response, publicShareTarget, ctx);
          }
          if (
            isShellNav &&
            request.method === "GET" &&
            response.status === 200 &&
            response.headers.get("x-xmatrix-shell") === "1" &&
            (response.headers.get("content-type") || "").includes("text/html") &&
            !response.headers.has("set-cookie")
          ) {
            const body = new Uint8Array(await response.arrayBuffer());
            const headers = Array.from(response.headers.entries());
            const etag = response.headers.get("etag");
            settledAppShell = { origin: url.origin, body, headers, etag };
            return finalize(buildAppShellResponse(settledAppShell, request));
          }
          return finalize(response);
        },
      );
    },
  };
}
