import handler from "./.open-next/worker.js";
import { serveReleaseAssetFromWorker } from "./release-download.mjs";
import { siteOriginRedirect } from "./site-host.mjs";
export * from "./.open-next/worker.js";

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
    const toApp = siteOriginRedirect(url, env);
    if (toApp) return toApp;
    const releaseAsset = await serveReleaseAssetFromWorker(request, url, env, ctx);
    if (releaseAsset) return releaseAsset;
    if (request.method === "GET" || request.method === "HEAD") {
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
