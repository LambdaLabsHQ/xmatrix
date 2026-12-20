/*
 * Strict-consistency Edge HTML Cache for canonical public share pages (`/p/<seg>` and `/f/<seg>`).
 *
 * Correctness & consistency contract:
 * - Only single-segment canonical public HTML navigations (GET/HEAD, non-RSC, no Set-Cookie,
 *   verified 200 with a Hub authoritative ETag) are ever cached.
 * - Every cache hit (isolate LRU or Cloudflare PoP `caches.default`) synchronously revalidates
 *   against Hub's lightweight metadata-only `HEAD /api/public/{pages|channels}/:publicId` using
 *   `If-None-Match`:
 *     - `304 Not Modified`: serve cached HTML immediately (no SSR) or browser `304`.
 *     - `404 Not Found`: purge immediately and fall through so unpublished/restricted content
 *       can NEVER be served after revocation (0ms leak window).
 *     - `200 OK`: purge stale HTML; redirect `308` directly if the canonical slug changed, or
 *       fall through to re-render fresh HTML immediately (0ms staleness window).
 *     - Any other status / network error: fail closed (never serve unverified cached HTML).
 * - Cache keys include `XMATRIX_WEB_BUILD_ID` + `origin` + `pathname` so deployments never serve
 *   HTML referencing removed JS/CSS chunks and beta/prod origins remain strictly isolated.
 */

import {
  HUB_SERVICE_BINDING_NAME,
  HUB_TRANSPORT_HEADER,
  appendServerTiming,
  fetchEdgeHub,
  formatHubServerTiming,
} from "./edge-hub-proxy.mjs";

const CANONICAL_PUBLIC_SHARE_PATH_RE = /^\/(p|f)\/([a-z0-9-]+)$/u;
const PUBLIC_SHARE_ID_RE = /^[a-z0-9]{12}$/u;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/iu;
const META_ETAG_RE = /<meta\s+name="xmatrix-public-etag"\s+content="([^"]+)"\s*\/?>/iu;
const META_SEGMENT_RE = /<meta\s+name="xmatrix-public-segment"\s+content="([^"]*)"\s*\/?>/iu;
const STRIP_PUBLIC_META_RE = /<meta\s+name="xmatrix-public-(?:etag|segment)"\s+content="[^"]*"\s*\/?>/giu;

const MAX_ISOLATE_ENTRIES = 64;
const INTERNAL_ORIGIN_ETAG_HEADER = "x-xmatrix-internal-origin-etag";
const INTERNAL_CANONICAL_SEGMENT_HEADER = "x-xmatrix-internal-canonical-segment";

/** Bounded settled-only isolate LRU cache (never holds in-flight Promises). */
const defaultIsolateCache = new Map();

function normalizeEtagValue(token) {
  const trimmed = token.trim();
  const withoutWeak = trimmed.startsWith("W/") || trimmed.startsWith("w/") ? trimmed.slice(2).trim() : trimmed;
  return withoutWeak.startsWith("\"") && withoutWeak.endsWith("\"") && withoutWeak.length >= 2
    ? withoutWeak.slice(1, -1)
    : withoutWeak;
}

function etagMatches(ifNoneMatch, etag) {
  if (!ifNoneMatch || !etag) return false;
  const target = normalizeEtagValue(etag);
  return ifNoneMatch.split(",").some((part) => {
    const trimmed = part.trim();
    return trimmed === "*" || normalizeEtagValue(trimmed) === target;
  });
}

function parsePublicIdFromSegment(rawSegment) {
  if (!rawSegment || UUID_RE.test(rawSegment)) return null;
  const lastDash = rawSegment.lastIndexOf("-");
  const candidate = lastDash === -1 ? rawSegment : rawSegment.slice(lastDash + 1);
  return PUBLIC_SHARE_ID_RE.test(candidate) ? candidate : null;
}

export function isPlainHtmlNavigation(request) {
  if (request.method !== "GET" && request.method !== "HEAD") return false;
  return !request.headers.has("rsc") &&
    !request.headers.has("next-router-prefetch") &&
    !request.headers.has("next-router-state-tree") &&
    !request.headers.has("next-router-segment-prefetch");
}

export function buildConditionalHtmlResponse(request, headers, body, etag) {
  if (etag && etagMatches(request.headers.get("if-none-match"), etag)) {
    headers.delete("content-length");
    return new Response(null, { status: 304, headers });
  }
  return new Response(request.method === "HEAD" ? null : body, {
    status: 200,
    headers,
  });
}

function normalizedOrigin(value) {
  if (typeof value !== "string") return "";
  const trimmed = value.trim();
  if (!trimmed) return "";
  try {
    return new URL(trimmed).origin;
  } catch {
    return "";
  }
}

const SESSION_COOKIE_RE = /(?:^|;\s*)(?:xmatrix_native_access_token|__Secure-better-auth\.session_token|better-auth\.session_token|xmatrix-auth[^=]*)=/u;

/**
 * Pure marketing/social attribution query parameters that never alter the server-rendered
 * HTML of a public Page or Flow (read client-side for signup attribution only).
 * Stripping these from the cache lookup lets X (`?ref=x&utm_*&twclid=...&s=...&t=...`)
 * and other social clicks hit the Cloudflare Edge HTML cache instead of bypassing to SSR.
 */
const PUBLIC_SHARE_TRACKING_QUERY_PARAMS = new Set([
  "ref",
  "utm_source",
  "utm_medium",
  "utm_campaign",
  "utm_content",
  "utm_term",
  "utm_id",
  "twclid",
  "gclid",
  "fbclid",
  "msclkid",
  "mc_cid",
  "mc_eid",
  "s",
  "t",
]);

export function hasOnlyTrackingQueryParams(searchParams) {
  let sawAny = false;
  for (const key of searchParams.keys()) {
    sawAny = true;
    if (!PUBLIC_SHARE_TRACKING_QUERY_PARAMS.has(key.toLowerCase())) return false;
  }
  return sawAny;
}

/**
 * Identifies canonical single-segment public share HTML navigations eligible for
 * strict-consistency edge HTML caching. Returns `null` for non-public paths, RSC
 * requests, functional query-parameterized requests (such as `?preview=1`), signed-in
 * same-origin requests, legacy 2-segment URLs, or app-origin requests that redirect to site origin.
 */
export function matchPublicShareCacheTarget(request, url, env) {
  if (!isPlainHtmlNavigation(request)) return null;
  // Functional query params (e.g. `?preview=1`) must never share the anonymous canonical cache key,
  // while known social/UTM tracking params render identical SSR HTML and share the canonical key.
  if (url.search && !hasOnlyTrackingQueryParams(url.searchParams)) return null;
  const match = CANONICAL_PUBLIC_SHARE_PATH_RE.exec(url.pathname);
  if (!match) return null;
  const prefix = match[1];
  const rawSegment = match[2];
  const publicId = parsePublicIdFromSegment(rawSegment);
  if (!publicId) return null;

  const hubOrigin = normalizedOrigin(env?.XMATRIX_HUB_ORIGIN);
  if (!hubOrigin) return null;

  // When split app/site origins are configured, only cache on the canonical site origin;
  // app-origin and legacy-origin hits (`xmatrix.sh/p/...`) redirect to the canonical origin via the page handler.
  const siteOrigin = normalizedOrigin(env?.XMATRIX_SITE_ORIGIN);
  const appOrigin = normalizedOrigin(env?.XMATRIX_APP_ORIGIN);
  const legacyOrigins = typeof env?.XMATRIX_LEGACY_ORIGINS === "string"
    ? env.XMATRIX_LEGACY_ORIGINS.split(",").map((entry) => normalizedOrigin(entry)).filter(Boolean)
    : [];
  if (legacyOrigins.includes(url.origin)) {
    return null;
  }
  if (siteOrigin && appOrigin && siteOrigin !== appOrigin && url.origin !== siteOrigin) {
    return null;
  }
  // On single-origin deployments (including after app cutover to `xmatrix.page`), bypass the
  // anonymous edge HTML cache when a session cookie is present so signed-in members can route cleanly.
  if ((!siteOrigin || !appOrigin || siteOrigin === appOrigin) && SESSION_COOKIE_RE.test(request.headers.get("cookie") || "")) {
    return null;
  }

  const buildId = typeof env?.XMATRIX_WEB_BUILD_ID === "string" && env.XMATRIX_WEB_BUILD_ID.trim()
    ? env.XMATRIX_WEB_BUILD_ID.trim()
    : "dev";
  const kind = prefix === "f" ? "channel" : "page";
  const memoryKey = `${buildId}|${url.origin}|${url.pathname}`;
  const cacheKey = new Request(
    `${url.origin}/__xmatrix_public_cache__/${encodeURIComponent(buildId)}${url.pathname}`,
    { method: "GET" },
  );
  return {
    prefix,
    kind,
    rawSegment,
    publicId,
    hubOrigin,
    hubBinding: env?.[HUB_SERVICE_BINDING_NAME],
    buildId,
    memoryKey,
    cacheKey,
    hubHeadUrl: `${hubOrigin}/api/public/${kind === "channel" ? "channels" : "pages"}/${encodeURIComponent(publicId)}`,
  };
}

function rememberInIsolate(cache, key, entry) {
  cache.delete(key);
  cache.set(key, entry);
  while (cache.size > MAX_ISOLATE_ENTRIES) {
    const oldest = cache.keys().next().value;
    if (oldest === undefined) break;
    cache.delete(oldest);
  }
}

function getFromIsolate(cache, key) {
  const entry = cache.get(key);
  if (!entry) return null;
  cache.delete(key);
  cache.set(key, entry);
  return entry;
}

function compositeEtag(originEtag, buildId) {
  const cleanOrigin = normalizeEtagValue(originEtag);
  const suffix = buildId && buildId !== "dev" ? `-${buildId.slice(0, 12)}` : "";
  return `"${cleanOrigin}${suffix}"`;
}

function buildPublicHtmlResponse(entry, request, cacheStatus, elapsedMs, hubHop) {
  const headers = new Headers(entry.headers);
  headers.delete(INTERNAL_ORIGIN_ETAG_HEADER);
  headers.delete(INTERNAL_CANONICAL_SEGMENT_HEADER);
  headers.set("etag", entry.compositeEtag);
  headers.set("cache-control", "public, max-age=0, must-revalidate");
  headers.set("x-xmatrix-public-cache", cacheStatus);
  headers.set("server-timing", `public-cache;desc="${cacheStatus}";dur=${Math.max(0, Math.round(elapsedMs))}`);
  if (hubHop) {
    headers.set(HUB_TRANSPORT_HEADER, hubHop.transport);
    appendServerTiming(
      headers,
      formatHubServerTiming({
        hubDurationMs: hubHop.hubDurationMs,
        transport: hubHop.transport,
        placement: hubHop.placement,
      }),
    );
  }
  return buildConditionalHtmlResponse(request, headers, entry.body, entry.compositeEtag);
}

function evictCachedEntry(target, edgeCache, isolateCache, ctx) {
  isolateCache.delete(target.memoryKey);
  if (edgeCache && typeof edgeCache.delete === "function") {
    const removal = Promise.resolve(edgeCache.delete(target.cacheKey)).catch(() => {});
    if (typeof ctx?.waitUntil === "function") ctx.waitUntil(removal);
  }
}

async function readEdgeCacheEntry(target, edgeCache, isolateCache) {
  const memoryHit = getFromIsolate(isolateCache, target.memoryKey);
  if (memoryHit) return { entry: memoryHit, tier: "isolate" };
  if (!edgeCache || typeof edgeCache.match !== "function") return null;
  try {
    const matched = await edgeCache.match(target.cacheKey);
    if (!matched || matched.status !== 200) return null;
    const originEtag = matched.headers.get(INTERNAL_ORIGIN_ETAG_HEADER);
    if (!originEtag) return null;
    const canonicalSegment = matched.headers.get(INTERNAL_CANONICAL_SEGMENT_HEADER) || "";
    const body = new Uint8Array(await matched.arrayBuffer());
    const headers = Array.from(matched.headers.entries()).filter(
      ([name]) => name !== INTERNAL_ORIGIN_ETAG_HEADER && name !== INTERNAL_CANONICAL_SEGMENT_HEADER,
    );
    const entry = {
      originEtag,
      canonicalSegment,
      compositeEtag: compositeEtag(originEtag, target.buildId),
      body,
      headers,
    };
    rememberInIsolate(isolateCache, target.memoryKey, entry);
    return { entry, tier: "pop" };
  } catch {
    return null;
  }
}

/**
 * Attempts to serve a cached canonical public share HTML response after synchronously
 * verifying freshness & publication state against Hub (`HEAD` + `If-None-Match`).
 * Returns `null` on cache miss, invalidation, or Hub failure (fail-closed fallthrough).
 */
export async function tryServeRevalidatedPublicShare(request, target, ctx, options = {}) {
  const startedAt = Date.now();
  const edgeCache = options.cache ?? globalThis.caches?.default;
  const isolateCache = options.isolateCache ?? defaultIsolateCache;
  const fetchImpl = options.fetch ?? globalThis.fetch;
  const hit = await readEdgeCacheEntry(target, edgeCache, isolateCache);
  if (!hit) return null;

  let hubHop;
  try {
    hubHop = await fetchEdgeHub(
      target.hubBinding ? { [HUB_SERVICE_BINDING_NAME]: target.hubBinding } : undefined,
      target.hubHeadUrl,
      {
        method: "HEAD",
        headers: { "if-none-match": hit.entry.originEtag },
      },
      { fetch: fetchImpl, idempotentFallback: true },
    );
  } catch {
    return null;
  }
  const headResponse = hubHop.response;

  const headCanonical = headResponse.headers.get("x-xmatrix-canonical-segment")?.trim() || "";

  if (headResponse.status === 304) {
    if (headCanonical && headCanonical !== target.rawSegment) {
      evictCachedEntry(target, edgeCache, isolateCache, ctx);
      const url = new URL(request.url);
      return Response.redirect(new URL(`/${target.prefix}/${headCanonical}`, url.origin).href, 308);
    }
    return buildPublicHtmlResponse(hit.entry, request, `revalidated-${hit.tier}`, Date.now() - startedAt, hubHop);
  }

  if (headResponse.status === 404) {
    evictCachedEntry(target, edgeCache, isolateCache, ctx);
    return null;
  }

  if (headResponse.status === 200) {
    evictCachedEntry(target, edgeCache, isolateCache, ctx);
    if (headCanonical && headCanonical !== target.rawSegment) {
      const url = new URL(request.url);
      return Response.redirect(new URL(`/${target.prefix}/${headCanonical}`, url.origin).href, 308);
    }
    return null;
  }

  // Fail closed on unexpected Hub errors (5xx, etc.): never serve unverified cached HTML.
  return null;
}

/**
 * Extracts the Hub authoritative ETag injected by canonical public SSR, strips the internal
 * meta tags, stores the rendered HTML in isolate LRU + PoP `caches.default`, and returns the
 * response with strong `ETag` + `cache-control: public, max-age=0, must-revalidate`.
 */
export async function finalizeAndCachePublicShareResponse(request, response, target, ctx, options = {}) {
  if (
    response.status !== 200 ||
    response.headers.has("set-cookie") ||
    !(response.headers.get("content-type") || "").includes("text/html")
  ) {
    return response;
  }
  if (request.method === "HEAD") {
    return response;
  }

  const html = await response.text();
  const etagMatch = META_ETAG_RE.exec(html);
  if (!etagMatch?.[1]) {
    return new Response(html, {
      status: response.status,
      statusText: response.statusText,
      headers: new Headers(response.headers),
    });
  }

  const originEtag = etagMatch[1].replace(/&quot;|&#x22;/giu, "\"").trim();
  const segmentMatch = META_SEGMENT_RE.exec(html);
  const canonicalSegment = segmentMatch?.[1]?.trim() || target.rawSegment;
  const cleanedHtml = html.replace(STRIP_PUBLIC_META_RE, "");
  const body = new TextEncoder().encode(cleanedHtml);
  const finalEtag = compositeEtag(originEtag, target.buildId);

  const responseHeaders = new Headers(response.headers);
  responseHeaders.set("etag", finalEtag);
  responseHeaders.set("cache-control", "public, max-age=0, must-revalidate");
  responseHeaders.set("content-length", String(body.byteLength));
  responseHeaders.set("x-xmatrix-public-cache", "miss");

  const entry = {
    originEtag,
    canonicalSegment,
    compositeEtag: finalEtag,
    body,
    headers: Array.from(responseHeaders.entries()),
  };
  const isolateCache = options.isolateCache ?? defaultIsolateCache;
  rememberInIsolate(isolateCache, target.memoryKey, entry);

  const edgeCache = options.cache ?? globalThis.caches?.default;
  if (edgeCache && typeof edgeCache.put === "function") {
    const cacheHeaders = new Headers(responseHeaders);
    cacheHeaders.set(INTERNAL_ORIGIN_ETAG_HEADER, originEtag);
    cacheHeaders.set(INTERNAL_CANONICAL_SEGMENT_HEADER, canonicalSegment);
    // Keep the PoP copy for up to 1 day; every read still synchronously validates via Hub HEAD.
    cacheHeaders.set("cache-control", "public, max-age=86400");
    const putPromise = Promise.resolve(
      edgeCache.put(target.cacheKey, new Response(body, { status: 200, headers: cacheHeaders })),
    ).catch(() => {});
    if (typeof ctx?.waitUntil === "function") ctx.waitUntil(putPromise);
  }

  if (etagMatches(request.headers.get("if-none-match"), finalEtag)) {
    responseHeaders.delete("content-length");
    return new Response(null, { status: 304, headers: responseHeaders });
  }
  return new Response(body, { status: 200, headers: responseHeaders });
}
