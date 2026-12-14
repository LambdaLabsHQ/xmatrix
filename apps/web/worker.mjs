import handler from "./.open-next/worker.js";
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
export * from "./.open-next/worker.js";

const CANONICAL_APP_SHELL_RE =
  /^\/app(?:\/[^/]+(?:\/(?:activity|admin|agents|apps|automation|channels(?:\/[^/]+)?|local|machines|more|pages|profile|projects|search|security|settings|status|team))?)?$/;

function isPlainHtmlShellNavigation(request, pathname) {
  return CANONICAL_APP_SHELL_RE.test(pathname) && isPlainHtmlNavigation(request);
}

// Settled-only isolate cache (never holds an in-flight Promise) for the single
// build-immutable prerendered `/workspace` HTML bytes so warm Worker requests
// and `If-None-Match` revalidations answer immediately without re-entering
// OpenNext's server router/incremental cache.
let settledAppShell = null;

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

async function withRuntimeReleaseMeta(response, env, method) {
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

export default {
  ...handler,
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    // Loopback and dot-less hosts (localhost, wrangler's `placeholder`) are never public.
    if (url.protocol === "http:" && url.hostname !== "127.0.0.1" && url.hostname.includes(".")) {
      // Run before OpenNext and assets; forwarded headers cannot bypass TLS.
      url.protocol = "https:";
      return Response.redirect(url.href, 308);
    }
    if (isReleaseDownloadHost(url, env)) {
      const releaseAsset = await serveReleaseAssetFromWorker(request, url, env, ctx);
      return releaseAsset ?? releaseDownloadNotFoundResponse();
    }
    const legacySwCleanup = legacyPushServiceWorkerCleanup(url, env);
    if (legacySwCleanup) return legacySwCleanup;
    const toApp = siteOriginRedirect(url, env);
    if (toApp) return toApp;
    const edgeHubResponse = await tryProxyEdgeHubRequest(request, url, env);
    if (edgeHubResponse) return withFixedContentLength(request, edgeHubResponse, ctx);
    const fastNativeSession = tryServeFastNativeSession(request, url);
    if (fastNativeSession) return fastNativeSession;
    const edgeCompat = await tryServeEdgeClientCompatibility(request, url, env);
    if (edgeCompat) return edgeCompat;
    if (url.pathname === "/api/web-build" && (request.method === "GET" || request.method === "HEAD")) {
      const buildId = typeof env?.XMATRIX_WEB_BUILD_ID === "string" ? env.XMATRIX_WEB_BUILD_ID.trim() : "";
      const version = typeof env?.XMATRIX_RELEASE_VERSION === "string" ? env.XMATRIX_RELEASE_VERSION.trim() : "";
      if (buildId) {
        const body = request.method === "HEAD" ? null : JSON.stringify({ buildId, ...(version ? { version } : {}) });
        return new Response(body, {
          status: 200,
          headers: {
            "content-type": "application/json",
            "cache-control": "no-store, no-cache, must-revalidate, max-age=0",
            pragma: "no-cache",
          },
        });
      }
    }
    const releaseAsset = await serveReleaseAssetFromWorker(request, url, env, ctx);
    if (releaseAsset) return releaseAsset;
    const isShellNav = isPlainHtmlShellNavigation(request, url.pathname);
    const isPublicSharePath = url.pathname.startsWith("/p/") || url.pathname.startsWith("/f/");
    const publicShareTarget = isPublicSharePath ? matchPublicShareCacheTarget(request, url, env) : null;
    if (publicShareTarget) {
      const cachedPublic = await tryServeRevalidatedPublicShare(request, publicShareTarget, ctx);
      if (cachedPublic) return cachedPublic;
    }
    if (!isPublicSharePath && (request.method === "GET" || request.method === "HEAD")) {
      const asset = await env.ASSETS.fetch(request);
      if (asset.status !== 404) {
        // Only content-addressed files can outlive a Web deployment: Next's
        // JS/CSS, and the fonts and textures whose names carry their hash
        // (public-asset-hashes.test.mjs). The assets binding otherwise
        // requires a network revalidation on every launch.
        const filename = url.pathname.split("/").at(-1);
        if ((asset.status === 200 || asset.status === 304) && (
          (/^\/_next\/static\/(?:chunks|css)\//.test(url.pathname) &&
            /(?:^|[-.])[0-9a-f]{8,}\.(?:js|css)$/.test(filename)) ||
          /^\/_next\/static\/mermaid\/[0-9A-Za-z._-]+\/(?:mermaid\.esm\.min\.mjs|chunks\/mermaid\.esm\.min\/[^/]+\.mjs)$/.test(url.pathname) ||
          /^\/(?:fonts|textures)\/[^/]+\.[0-9a-f]{10}\.(?:woff2|webp)$/.test(url.pathname))) {
          const response = new Response(asset.body, asset);
          response.headers.set("cache-control", "public, max-age=31536000, immutable");
          return response;
        }
        // Avatars, App marks and app icons are drawn on every message row or
        // launch. Revalidating each one every time keeps faces blank for a
        // round trip; a changed icon reaching readers within a day is fine.
        if ((asset.status === 200 || asset.status === 304) && (
          /^\/(?:agent-vendors|app-connectors|brand|role-avatars)\//.test(url.pathname) ||
          /^\/(?:favicon\.ico|apple-touch-icon\.png|(?:android-chrome|icon)-[0-9x]+\.png)$/.test(url.pathname))) {
          const response = new Response(asset.body, asset);
          response.headers.set("cache-control", "public, max-age=86400, stale-while-revalidate=604800");
          return response;
        }
        return asset;
      }
      await asset.body?.cancel();
    }
    if (isShellNav && settledAppShell && settledAppShell.origin === url.origin) {
      return buildAppShellResponse(settledAppShell, request);
    }
    let response = await handler.fetch(request, env, ctx);
    // A prerendered page (`/app` among them) is answered from this build's copy
    // with `s-maxage` for a year. Its HTML names this build's chunks, which the
    // next deploy removes, so no cache may keep it past a deploy: every cache,
    // shared or not, asks again each time.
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
      response.headers.get("x-nextjs-prerender") === "1" &&
      (response.headers.get("content-type") || "").includes("text/html") &&
      !response.headers.has("set-cookie")
    ) {
      const body = new Uint8Array(await response.arrayBuffer());
      const headers = Array.from(response.headers.entries());
      const etag = response.headers.get("etag");
      settledAppShell = { origin: url.origin, body, headers, etag };
      return buildAppShellResponse(settledAppShell, request);
    }
    return withFixedContentLength(request, response, ctx);
  },
};

// OpenNext's cloudflare-node wrapper always yields a plain ReadableStream, so
// workerd strips Content-Length and sends chunked transfer encoding. Piping a
// known uncompressed length through FixedLengthStream preserves Content-Length
// on download/range streams so browsers show total file size and progress,
// while leaving ordinary JSON/HTML responses untouched (and aborting on client
// disconnect so ctx.waitUntil never stalls for 30s on canceled requests).
function withFixedContentLength(request, response, ctx) {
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
