/*
 * Shared release asset resolution and Cloudflare Worker direct R2 + Edge Cache
 * download path. Used directly by worker.mjs (bypassing a Node stream
 * bridge for zero-copy streaming and global PoP caching) and by API routes
 * for manifests and GitHub fallback.
 */

const RELEASE_PART_PATTERN = /^parts\/[a-z0-9][a-z0-9-]*\/\d+-\d+$/u;
const MAX_EDGE_CACHE_BYTES = 512 * 1024 * 1024;
const POINTER_ISOLATE_TTL_MS = 15_000;
const POINTER_EDGE_CACHE_SECONDS = 15;
const POINTER_CACHE_MAX_ENTRIES = 16;
const HISTORICAL_MANIFEST_CACHE_MAX_ENTRIES = 32;
const MAX_MULTI_RANGES = 1024;
const SPAN_MERGE_GAP_BYTES = 256 * 1024;
const SPAN_MAX_BYTES = 4 * 1024 * 1024;
const MAX_SPAN_FETCHES = 32;
const IMMUTABLE_CACHE_CONTROL = "public, max-age=31536000, immutable";
const DESKTOP_VERSIONED_BLOCKMAP_PATTERN =
  /^xMatrix-(\d+\.\d+\.\d+(?:-[A-Za-z0-9.-]+)?)-(?:arm64|x64)\.(?:dmg|zip|exe|AppImage)\.blockmap$/u;
const UPDATE_METADATA_YAML_PATTERN = /^latest(?:-[a-z0-9-]+)?\.yml$/iu;
const DOWNLOAD_SECURITY_HEADERS = {
  "strict-transport-security": "max-age=31536000; includeSubDomains; preload",
  "x-content-type-options": "nosniff",
  "x-frame-options": "DENY",
  "referrer-policy": "strict-origin-when-cross-origin",
};

// Settled-only isolate caches (never store in-flight promises) so warm Worker
// requests and differential blockmap Range batches skip repeated R2 pointer
// round-trips while keeping propagation lag bounded to 15s.
const isolatePointerCache = new Map();
const isolateHistoricalManifestCache = new Map();

function setBoundedCacheEntry(cache, key, value, maxEntries) {
  if (cache.has(key)) cache.delete(key);
  cache.set(key, value);
  while (cache.size > maxEntries) {
    const oldest = cache.keys().next().value;
    if (oldest === undefined) break;
    cache.delete(oldest);
  }
}

export class ReleaseRangeNotSatisfiableError extends Error {
  constructor(size) {
    super("Release asset range is not satisfiable");
    this.size = size;
  }
}

export function normalizeReleaseDownloadOrigin(value) {
  if (typeof value !== "string" || !value.trim()) return null;
  try {
    const parsed = new URL(value.trim());
    if (parsed.protocol !== "https:" || parsed.pathname !== "/" || parsed.search || parsed.hash || parsed.port) {
      return null;
    }
    return parsed.origin;
  } catch {
    return null;
  }
}

export function isReleaseDownloadHost(url, env) {
  const downloadOrigin = normalizeReleaseDownloadOrigin(env?.XMATRIX_RELEASE_DOWNLOAD_ORIGIN);
  const pullOrigin = normalizeReleaseDownloadOrigin(env?.XMATRIX_RELEASE_DOWNLOAD_PULL_ORIGIN);
  if (url.origin !== downloadOrigin && url.origin !== pullOrigin) return false;
  const appOrigin = normalizeReleaseDownloadOrigin(env?.XMATRIX_APP_ORIGIN);
  const siteOrigin = normalizeReleaseDownloadOrigin(env?.XMATRIX_SITE_ORIGIN);
  return url.origin !== appOrigin && url.origin !== siteOrigin;
}

export function releaseDownloadNotFoundResponse() {
  return new Response(JSON.stringify({ error: "Release asset not found" }), {
    status: 404,
    headers: {
      ...DOWNLOAD_SECURITY_HEADERS,
      "content-type": "application/json",
      "cache-control": "no-store",
    },
  });
}

export function releaseVersionFromTag(tagName) {
  return tagName.replace(/^(?:cli|desktop|android)-v/, "").replace(/^v/, "");
}

/**
 * Whether a release is a beta: the version alone says so (`X.Y.Z-beta.N`), not
 * the GitHub prerelease flag or the channel that names it.
 */
export function isPrereleaseVersion(version) {
  return version.split("+", 1)[0].includes("-");
}

export function parseReleaseVersion(version) {
  const [withoutBuild] = version.split("+", 1);
  const dash = withoutBuild.indexOf("-");
  const authority = dash < 0 ? withoutBuild : withoutBuild.slice(0, dash);
  const prerelease = dash < 0 ? undefined : withoutBuild.slice(dash + 1);
  const parts = authority.split(".").map((part) => {
    if (!/^\d+$/.test(part)) return undefined;
    return Number(part);
  });
  if (parts.length === 0 || parts.some((part) => part === undefined)) return undefined;
  return { parts, prerelease };
}

export function isReleaseObjectKey(key, prefix, name) {
  if (key === `${prefix}/${name}`) return true;
  if (typeof key !== "string" || !key.startsWith(`${prefix}/`) || !key.endsWith(`/${name}`)) return false;
  return RELEASE_PART_PATTERN.test(key.slice(prefix.length + 1, key.length - name.length - 1));
}

export function releaseFromR2ChannelPointer(pointer, component, channel = "stable") {
  if (
    pointer?.schemaVersion !== 1 ||
    pointer.component !== component ||
    pointer.channel !== channel ||
    !pointer.releaseTag?.startsWith(`${component}-v`) ||
    !parseReleaseVersion(releaseVersionFromTag(pointer.releaseTag)) ||
    !pointer.prefix?.startsWith("releases/") ||
    !Array.isArray(pointer.files) ||
    pointer.files.length === 0
  ) {
    throw new Error(`Invalid R2 ${component} ${channel} channel pointer`);
  }
  // Stable people never get a beta, whatever a pointer says. Dev may still name
  // a release from before betas had their own versions.
  const prerelease = isPrereleaseVersion(releaseVersionFromTag(pointer.releaseTag));
  if (channel === "stable" && prerelease) {
    throw new Error(`R2 ${component} stable channel names beta ${pointer.releaseTag}`);
  }
  const names = new Set();
  const assets = pointer.files.map((file) => {
    if (
      !file?.name ||
      file.name.includes("/") ||
      file.name.includes("\\") ||
      names.has(file.name) ||
      !isReleaseObjectKey(file.key, pointer.prefix, file.name) ||
      !Number.isSafeInteger(file.size) ||
      file.size < 0 ||
      !/^[0-9a-f]{64}$/u.test(file.sha256)
    ) {
      throw new Error(`Invalid R2 ${component} release asset`);
    }
    names.add(file.name);
    return {
      name: file.name,
      url: "",
      size: file.size,
      content_type: file.contentType || "application/octet-stream",
      r2Key: file.key,
      sha256: file.sha256,
    };
  });
  return {
    tag_name: pointer.releaseTag,
    draft: false,
    prerelease,
    assets,
    commitSha: pointer.commitSha,
    runId: pointer.runId,
    publishedAt: pointer.publishedAt,
  };
}

export function findAndroidReleaseAssetByAlias(release, assetName) {
  if (assetName === "latest.apk") return release.assets.find((asset) => asset.name.endsWith(".apk"));
  if (assetName === "latest.aab") return release.assets.find((asset) => asset.name.endsWith(".aab"));
  return undefined;
}

export function findDesktopReleaseAssetByAlias(release, assetName) {
  const macMatch = assetName.match(/^latest-(arm64|x64)\.(dmg|zip)$/);
  if (macMatch) {
    const [, arch, extension] = macMatch;
    return release.assets.find((asset) => {
      if (!asset.name.endsWith(`.${extension}`)) return false;
      if (asset.name.includes("universal")) return false;
      return asset.name.includes(`-${arch}.`);
    });
  }

  if (assetName === "latest-x64.exe") {
    return release.assets.find((asset) => asset.name.endsWith("-x64.exe"));
  }
  if (assetName === "latest-x64.AppImage") {
    return release.assets.find((asset) => asset.name.endsWith("-x64.AppImage"));
  }
  if (assetName === "latest-x64.tar.gz") {
    return release.assets.find((asset) => asset.name.endsWith("-x64.tar.gz"));
  }
  return undefined;
}

export function isStableVersionedDesktopAsset(assetName) {
  const version = /^xMatrix-(\d+\.\d+\.\d+(?:[-+][A-Za-z0-9.-]+)?)-(?:arm64|x64)\./.exec(assetName)?.[1];
  return Boolean(version && !version.split("+", 1)[0].includes("-"));
}

export function parseReleaseAssetRange(value, size) {
  const ranges = parseReleaseAssetRanges(value, size);
  if (!ranges) return undefined;
  if (ranges.length !== 1) {
    throw new ReleaseRangeNotSatisfiableError(size);
  }
  return ranges[0];
}

function parseReleaseAssetRanges(value, size) {
  if (value === null) return undefined;
  const trimmed = value.trim();
  if (!trimmed.startsWith("bytes=") || !Number.isSafeInteger(size) || size <= 0) {
    throw new ReleaseRangeNotSatisfiableError(size);
  }
  const rawSpecs = trimmed.slice("bytes=".length).split(",");
  if (rawSpecs.length === 0 || rawSpecs.length > MAX_MULTI_RANGES) {
    throw new ReleaseRangeNotSatisfiableError(size);
  }
  const ranges = [];
  for (const rawSpec of rawSpecs) {
    const match = /^(\d*)-(\d*)$/u.exec(rawSpec.trim());
    if (!match || (!match[1] && !match[2])) {
      throw new ReleaseRangeNotSatisfiableError(size);
    }
    if (!match[1]) {
      const suffixLength = Number(match[2]);
      if (!Number.isSafeInteger(suffixLength) || suffixLength <= 0) {
        throw new ReleaseRangeNotSatisfiableError(size);
      }
      const offset = Math.max(0, size - suffixLength);
      ranges.push({ offset, length: size - offset });
      continue;
    }
    const offset = Number(match[1]);
    const requestedEnd = match[2] ? Number(match[2]) : size - 1;
    if (
      !Number.isSafeInteger(offset) ||
      !Number.isSafeInteger(requestedEnd) ||
      offset < 0 ||
      offset >= size ||
      requestedEnd < offset
    ) {
      throw new ReleaseRangeNotSatisfiableError(size);
    }
    const end = Math.min(requestedEnd, size - 1);
    ranges.push({ offset, length: end - offset + 1 });
  }
  return ranges;
}

/**
 * Coalesces byte ranges into bounded contiguous read spans so differential
 * updaters requesting hundreds of small blocks issue only a handful of R2 /
 * edge-cache reads while preserving exact part order in the response.
 */
function coalesceByteRanges(
  ranges,
  { mergeGapBytes = SPAN_MERGE_GAP_BYTES, maxSpanBytes = SPAN_MAX_BYTES, maxSpans = MAX_SPAN_FETCHES } = {},
) {
  if (!Array.isArray(ranges) || ranges.length === 0) return [];
  const indexed = ranges
    .map((range, index) => ({
      index,
      offset: range.offset,
      end: range.offset + range.length - 1,
      length: range.length,
    }))
    .sort((left, right) => left.offset - right.offset || left.end - right.end);

  const buildSpans = (gapLimit, spanLimit) => {
    const spans = [];
    for (const item of indexed) {
      const current = spans.at(-1);
      if (
        current &&
        item.offset <= current.end + 1 + gapLimit &&
        Math.max(current.end, item.end) - current.offset + 1 <= spanLimit
      ) {
        current.end = Math.max(current.end, item.end);
        current.length = current.end - current.offset + 1;
        current.items.push(item);
      } else {
        spans.push({
          offset: item.offset,
          end: item.end,
          length: item.length,
          items: [item],
        });
      }
    }
    return spans;
  };

  let gap = mergeGapBytes;
  let maxSpan = maxSpanBytes;
  let spans = buildSpans(gap, maxSpan);
  while (spans.length > maxSpans && maxSpan < 16 * 1024 * 1024) {
    gap *= 2;
    maxSpan *= 2;
    spans = buildSpans(gap, maxSpan);
  }
  return spans;
}

function acceptsGzipEncoding(headerValue) {
  if (!headerValue) return false;
  for (const rawPart of headerValue.split(",")) {
    const [encodingRaw, ...params] = rawPart.trim().toLowerCase().split(";");
    const encoding = encodingRaw?.trim();
    if (encoding !== "gzip" && encoding !== "x-gzip") continue;
    let q = 1;
    for (const param of params) {
      const [key, value] = param.trim().split("=");
      if (key === "q" && value !== undefined) {
        const parsed = Number(value);
        if (!Number.isNaN(parsed)) q = parsed;
      }
    }
    if (q > 0) return true;
  }
  return false;
}

function decodePathSegment(segment) {
  try {
    return decodeURIComponent(segment);
  } catch {
    return null;
  }
}

function matchReleaseAssetRoute(pathname) {
  const parts = pathname.split("/").filter(Boolean);
  if (parts[0] !== "api" || parts[2] !== "releases") return null;

  if (parts[1] === "desktop") {
    if (parts.length === 5 && (parts[3] === "stable" || parts[3] === "dev")) {
      const assetName = decodePathSegment(parts[4]);
      if (!assetName) return null;
      return { component: "desktop", channel: parts[3], assetName, findAlias: findDesktopReleaseAssetByAlias };
    }
    if (parts.length === 4 && parts[3] !== "latest" && parts[3] !== "stable" && parts[3] !== "dev") {
      const assetName = decodePathSegment(parts[3]);
      if (!assetName) return null;
      return {
        component: "desktop",
        channel: isStableVersionedDesktopAsset(assetName) ? "stable" : "dev",
        assetName,
        findAlias: undefined,
      };
    }
    return null;
  }

  if (parts[1] === "cli" && parts.length === 5 && (parts[3] === "latest" || parts[3] === "dev")) {
    const assetName = decodePathSegment(parts[4]);
    if (!assetName) return null;
    return { component: "cli", channel: parts[3] === "latest" ? "stable" : "dev", assetName, findAlias: undefined };
  }

  if (parts[1] === "cli" && parts.length === 6 && parts[3] === "v") {
    const version = decodePathSegment(parts[4]);
    const assetName = decodePathSegment(parts[5]);
    if (!version || !assetName || version.includes("/") || version.includes("\\") || !parseReleaseVersion(version)) {
      return null;
    }
    return {
      component: "cli",
      channel: isPrereleaseVersion(version) ? "dev" : "stable",
      version,
      assetName,
      findAlias: undefined,
    };
  }

  if (parts[1] === "android" && parts.length === 5 && (parts[3] === "stable" || parts[3] === "dev")) {
    const assetName = decodePathSegment(parts[4]);
    if (!assetName) return null;
    return { component: "android", channel: parts[3], assetName, findAlias: findAndroidReleaseAssetByAlias };
  }

  return null;
}

function isImmutableVersionedFilename(requestedName, exactAsset, route) {
  if (!exactAsset) return false;
  if (route?.version) return true;
  return /^xMatrix-(?:Android-)?\d+\.\d+\.\d+/u.test(requestedName);
}

function isUpdateMetadataYaml(assetName) {
  return UPDATE_METADATA_YAML_PATTERN.test(assetName);
}

// Cloudflare Workers default to `encodeBody: "automatic"`, which re-gzips a
// body whenever `Content-Encoding: gzip` is set. Passing `encodeBody: "manual"`
// streams pre-compressed `.gz` bytes verbatim without double-compression.
function releaseResponseInit(status, headers, precompressed) {
  return precompressed ? { status, headers, encodeBody: "manual" } : { status, headers };
}

export function buildReleaseAssetHeaders(
  object,
  asset,
  { cacheControl, range, contentEncoding, varyAcceptEncoding = false },
) {
  const headers = new Headers(DOWNLOAD_SECURITY_HEADERS);
  object.writeHttpMetadata(headers);
  headers.set("accept-ranges", "bytes");
  headers.set("cache-control", cacheControl);
  headers.set("content-disposition", `attachment; filename="${asset.name}"`);
  headers.set("content-length", String(range?.length ?? asset.size));
  headers.set("content-type", asset.content_type || "application/octet-stream");
  headers.set("etag", object.httpEtag);
  if (contentEncoding) {
    headers.set("content-encoding", contentEncoding);
  }
  if (varyAcceptEncoding) {
    headers.set("vary", "Accept-Encoding");
  }
  if (range) {
    headers.set("content-range", `bytes ${range.offset}-${range.offset + range.length - 1}/${asset.size}`);
  }
  return headers;
}

export async function resolveCachedR2ChannelRelease(
  bucket,
  component,
  channel,
  { origin, edgeCache, ctx, bypassCache = false } = {},
) {
  const cacheKey = `${origin || ""}:${component}:${channel}`;
  const now = Date.now();
  if (!bypassCache) {
    const inMemory = isolatePointerCache.get(cacheKey);
    if (inMemory && inMemory.expiresAt > now) {
      return { release: inMemory.release, fromCache: true };
    }
  }

  const pointerEdgeUrl =
    edgeCache && origin
      ? new URL(`/__release-pointer-cache/${component}/${channel}.json`, origin).href
      : null;

  if (!bypassCache && edgeCache && pointerEdgeUrl) {
    const cachedPointer = await edgeCache.match(new Request(pointerEdgeUrl, { method: "GET" })).catch(() => undefined);
    if (cachedPointer && cachedPointer.status === 200) {
      try {
        const pointer = JSON.parse(await cachedPointer.text());
        const release = releaseFromR2ChannelPointer(pointer, component, channel);
        setBoundedCacheEntry(
          isolatePointerCache,
          cacheKey,
          { release, expiresAt: now + POINTER_ISOLATE_TTL_MS },
          POINTER_CACHE_MAX_ENTRIES,
        );
        return { release, fromCache: true };
      } catch {
        // Fall through to live R2 pointer read if edge entry is malformed.
      }
    } else {
      await cachedPointer?.body?.cancel().catch(() => {});
    }
  }

  const pointerObject = await bucket.get(`channels/${component}/${channel}.json`);
  if (!pointerObject) return null;
  const rawPointerText = await new Response(pointerObject.body).text();
  const pointer = JSON.parse(rawPointerText);
  const release = releaseFromR2ChannelPointer(pointer, component, channel);
  setBoundedCacheEntry(
    isolatePointerCache,
    cacheKey,
    { release, expiresAt: now + POINTER_ISOLATE_TTL_MS },
    POINTER_CACHE_MAX_ENTRIES,
  );
  if (edgeCache && pointerEdgeUrl && typeof ctx?.waitUntil === "function") {
    ctx.waitUntil(
      edgeCache
        .put(
          new Request(pointerEdgeUrl, { method: "GET" }),
          new Response(rawPointerText, {
            status: 200,
            headers: {
              "content-type": "application/json",
              "cache-control": `public, max-age=${POINTER_EDGE_CACHE_SECONDS}`,
            },
          }),
        )
        .catch(() => {}),
    );
  }
  return { release, fromCache: false };
}

async function resolveSealedReleaseFiles(bucket, releaseTag, { origin, edgeCache, ctx } = {}) {
  const prefix = `releases/${releaseTag}`;
  const cacheKey = `${origin || ""}:${prefix}`;
  let files = isolateHistoricalManifestCache.get(cacheKey);
  if (!files) {
    const manifestEdgeUrl =
      edgeCache && origin
        ? new URL(`/__release-manifest-cache/${encodeURIComponent(releaseTag)}/manifest.json`, origin).href
        : null;
    let rawManifestText = null;
    if (edgeCache && manifestEdgeUrl) {
      const cached = await edgeCache.match(new Request(manifestEdgeUrl, { method: "GET" })).catch(() => undefined);
      if (cached && cached.status === 200) {
        rawManifestText = await cached.text().catch(() => null);
      } else {
        await cached?.body?.cancel().catch(() => {});
      }
    }
    if (rawManifestText === null) {
      const manifestObject = await bucket.get(`${prefix}/xmatrix-r2-manifest.json`);
      if (!manifestObject) return null;
      rawManifestText = await new Response(manifestObject.body).text();
      if (edgeCache && manifestEdgeUrl && typeof ctx?.waitUntil === "function") {
        ctx.waitUntil(
          edgeCache
            .put(
              new Request(manifestEdgeUrl, { method: "GET" }),
              new Response(rawManifestText, {
                status: 200,
                headers: {
                  "content-type": "application/json",
                  "cache-control": IMMUTABLE_CACHE_CONTROL,
                },
              }),
            )
            .catch(() => {}),
        );
      }
    }
    const manifest = JSON.parse(rawManifestText);
    if (
      manifest?.schemaVersion !== 1 ||
      manifest.prefix !== prefix ||
      !Array.isArray(manifest.files) ||
      manifest.files.length === 0
    ) {
      return null;
    }
    files = manifest.files
      .filter(
        (file) =>
          file?.name &&
          !file.name.includes("/") &&
          !file.name.includes("\\") &&
          isReleaseObjectKey(file.key, prefix, file.name) &&
          Number.isSafeInteger(file.size) &&
          file.size >= 0 &&
          /^[0-9a-f]{64}$/u.test(file.sha256 || ""),
      )
      .map((file) => ({
        name: file.name,
        url: "",
        size: file.size,
        content_type: file.contentType || "application/octet-stream",
        r2Key: file.key,
        sha256: file.sha256,
      }));
    setBoundedCacheEntry(isolateHistoricalManifestCache, cacheKey, files, HISTORICAL_MANIFEST_CACHE_MAX_ENTRIES);
  }
  return files;
}

/**
 * Resolves historical versioned Desktop `.blockmap` files directly from their
 * sealed R2 release manifest (`releases/desktop-v<ver>/xmatrix-r2-manifest.json`)
 * so `electron-updater` differential downloads can fetch the previously
 * installed version's blockmap instead of hitting 404 and falling back to a
 * full 100+ MB download.
 */
async function resolveHistoricalDesktopBlockmapAsset(bucket, channel, assetName, { origin, edgeCache, ctx } = {}) {
  const match = DESKTOP_VERSIONED_BLOCKMAP_PATTERN.exec(assetName);
  if (!match) return null;
  const version = match[1];
  if (!parseReleaseVersion(version)) return null;
  // Preserve strict channel isolation: stable never serves beta artifacts.
  if (channel === "stable" && isPrereleaseVersion(version)) return null;

  const files = await resolveSealedReleaseFiles(bucket, `desktop-v${version}`, { origin, edgeCache, ctx });
  return files?.find((candidate) => candidate.name === assetName) || null;
}

function scheduleEdgeWarm(bucket, asset, edgeCache, cacheUrl, ctx) {
  if (!edgeCache || !cacheUrl || typeof ctx?.waitUntil !== "function") return;
  ctx.waitUntil(
    (async () => {
      try {
        const cacheKey = new Request(cacheUrl, { method: "GET" });
        const existing = await edgeCache.match(cacheKey);
        if (existing) {
          await existing.body?.cancel().catch(() => {});
          return;
        }
        // Fetch an independent R2 stream instead of tee() so a slow download
        // cannot force the Worker isolate to buffer the full file in RAM.
        const full = await bucket.get(asset.r2Key);
        if (!full) return;
        const cacheHeaders = buildReleaseAssetHeaders(full, asset, { cacheControl: IMMUTABLE_CACHE_CONTROL });
        await edgeCache.put(cacheKey, new Response(full.body, { status: 200, headers: cacheHeaders }));
      } catch {
        // Best-effort edge warming; the direct R2 stream is already responding.
      }
    })(),
  );
}

async function fetchSpanBytes(bucket, asset, span, { edgeCache, cacheUrl, onEdgeMiss }) {
  if (edgeCache && cacheUrl) {
    const matchRequest = new Request(cacheUrl, {
      method: "GET",
      headers: { range: `bytes=${span.offset}-${span.end}` },
    });
    const cached = await edgeCache.match(matchRequest).catch(() => undefined);
    if (cached && cached.status === 206) {
      const buffer = new Uint8Array(await cached.arrayBuffer());
      if (buffer.byteLength === span.length) {
        return { bytes: buffer, cacheHit: true };
      }
    } else {
      await cached?.body?.cancel().catch(() => {});
    }
  }
  onEdgeMiss?.();
  const object = await bucket.get(asset.r2Key, { range: { offset: span.offset, length: span.length } });
  if (!object) throw new Error(`Missing R2 object for multi-range span: ${asset.r2Key}`);
  const bytes = new Uint8Array(await new Response(object.body).arrayBuffer());
  if (bytes.byteLength !== span.length) {
    throw new Error(`Short R2 read for multi-range span: expected ${span.length}, got ${bytes.byteLength}`);
  }
  return { bytes, cacheHit: false };
}

function serveMultiRangeReleaseAsset({
  request,
  bucket,
  asset,
  ranges,
  clientCacheControl,
  edgeCache,
  cacheUrl,
  ctx,
}) {
  const boundary = `xmatrix-${(asset.sha256 || "range").slice(0, 16)}`;
  const partContentType = asset.content_type || "application/octet-stream";
  const encoder = new TextEncoder();
  const partHeaders = ranges.map((range, index) => {
    const end = range.offset + range.length - 1;
    const prefix = index === 0 ? "" : "\r\n";
    return encoder.encode(
      `${prefix}--${boundary}\r\nContent-Type: ${partContentType}\r\nContent-Range: bytes ${range.offset}-${end}/${asset.size}\r\n\r\n`,
    );
  });
  const closing = encoder.encode(`\r\n--${boundary}--\r\n`);
  let totalLength = closing.byteLength;
  for (let i = 0; i < ranges.length; i += 1) {
    totalLength += partHeaders[i].byteLength + ranges[i].length;
  }

  const headers = new Headers(DOWNLOAD_SECURITY_HEADERS);
  headers.set("accept-ranges", "bytes");
  headers.set("cache-control", clientCacheControl);
  headers.set("content-disposition", `attachment; filename="${asset.name}"`);
  headers.set("content-length", String(totalLength));
  headers.set("content-type", `multipart/byteranges; boundary=${boundary}`);
  if (asset.sha256) {
    headers.set("etag", `"${asset.sha256.slice(0, 32)}"`);
  }

  if (request.method === "HEAD") {
    return new Response(null, { status: 206, headers });
  }

  const spans = coalesceByteRanges(ranges);
  const rangeToSpan = Array.from({ length: ranges.length });
  for (let spanIndex = 0; spanIndex < spans.length; spanIndex += 1) {
    for (const item of spans[spanIndex].items) {
      rangeToSpan[item.index] = spanIndex;
    }
  }

  let warmScheduled = false;
  const triggerWarmOnce = () => {
    if (warmScheduled) return;
    warmScheduled = true;
    scheduleEdgeWarm(bucket, asset, edgeCache, cacheUrl, ctx);
  };

  let currentSpanIndex = -1;
  let currentSpanBytes = null;
  let partIndex = 0;

  const stream = new ReadableStream({
    async pull(controller) {
      if (partIndex >= ranges.length) {
        currentSpanBytes = null;
        controller.enqueue(closing);
        controller.close();
        return;
      }
      const range = ranges[partIndex];
      const spanIndex = rangeToSpan[partIndex];
      const span = spans[spanIndex];
      if (spanIndex !== currentSpanIndex || !currentSpanBytes) {
        const fetched = await fetchSpanBytes(bucket, asset, span, {
          edgeCache,
          cacheUrl,
          onEdgeMiss: triggerWarmOnce,
        });
        currentSpanIndex = spanIndex;
        currentSpanBytes = fetched.bytes;
      }
      const sliceOffset = range.offset - span.offset;
      controller.enqueue(partHeaders[partIndex]);
      controller.enqueue(currentSpanBytes.subarray(sliceOffset, sliceOffset + range.length));
      partIndex += 1;
    },
    cancel() {
      currentSpanBytes = null;
    },
  });

  return new Response(stream, { status: 206, headers });
}

/**
 * Serves release binaries straight from R2 + Cloudflare Edge Cache (caches.default),
 * bypassing the page handler so downloads stream zero-copy with native Content-Length,
 * backpressure, and global PoP caching keyed by immutable SHA-256.
 * Supports RFC 9110 multi-range (`multipart/byteranges`) and historical Desktop
 * `.blockmap` lookups for `electron-updater` differential updates, as well as
 * pre-compressed `.gz` sibling negotiation (`Content-Encoding: gzip`).
 * Returns null when the route is not a release asset or R2 cannot serve it,
 * letting the page handler handle manifests and GitHub release fallbacks.
 */
export async function serveReleaseAssetFromWorker(request, url, env, ctx) {
  if (request.method !== "GET" && request.method !== "HEAD") return null;
  const bucket = env?.RELEASE_ASSETS;
  if (!bucket || typeof bucket.get !== "function") return null;

  const route = matchReleaseAssetRoute(url.pathname);
  if (!route) return null;

  const edgeCache = globalThis.caches?.default;
  let release;
  let exactAsset;
  let asset;

  if (route.version) {
    try {
      const files = await resolveSealedReleaseFiles(bucket, `${route.component}-v${route.version}`, {
        origin: url.origin,
        edgeCache,
        ctx,
      });
      if (!files) {
        return new Response(JSON.stringify({ error: `Release asset not found: ${route.assetName}` }), {
          status: 404,
          headers: {
            ...DOWNLOAD_SECURITY_HEADERS,
            "content-type": "application/json",
            "cache-control": "no-store",
          },
        });
      }
      release = { tag_name: `${route.component}-v${route.version}`, assets: files };
      exactAsset = release.assets.find((candidate) => candidate.name === route.assetName);
      asset = exactAsset;
    } catch {
      return null;
    }
  } else {
    let resolved;
    try {
      resolved = await resolveCachedR2ChannelRelease(bucket, route.component, route.channel, {
        origin: url.origin,
        edgeCache,
        ctx,
      });
      if (!resolved) return null;
    } catch {
      return null;
    }

    ({ release } = resolved);
    exactAsset = release.assets.find((candidate) => candidate.name === route.assetName);
    asset = exactAsset || route.findAlias?.(release, route.assetName);

    // If a cached channel pointer missed a newly published versioned filename,
    // re-read the live pointer from R2 once before falling back or returning 404.
    if (!asset && resolved.fromCache) {
      try {
        const fresh = await resolveCachedR2ChannelRelease(bucket, route.component, route.channel, {
          origin: url.origin,
          edgeCache,
          ctx,
          bypassCache: true,
        });
        if (fresh) {
          release = fresh.release;
          exactAsset = release.assets.find((candidate) => candidate.name === route.assetName);
          asset = exactAsset || route.findAlias?.(release, route.assetName);
        }
      } catch {
        // Keep previous resolution result.
      }
    }

    // Allow differential Desktop updates to read the previous version's `.blockmap`
    // from its sealed R2 release manifest while preserving stable/dev isolation.
    if (!asset && route.component === "desktop") {
      try {
        const historical = await resolveHistoricalDesktopBlockmapAsset(bucket, route.channel, route.assetName, {
          origin: url.origin,
          edgeCache,
          ctx,
        });
        if (historical) {
          exactAsset = historical;
          asset = historical;
        }
      } catch {
        // Fall through to 404 when no valid sealed manifest exists.
      }
    }
  }

  if (!asset || !asset.r2Key) {
    return new Response(JSON.stringify({ error: `Release asset not found: ${route.assetName}` }), {
      status: 404,
      headers: {
        ...DOWNLOAD_SECURITY_HEADERS,
        "content-type": "application/json",
        "cache-control": "no-store",
      },
    });
  }

  const clientCacheControl = isImmutableVersionedFilename(route.assetName, exactAsset, route)
    ? IMMUTABLE_CACHE_CONTROL
    : "no-store";

  // When a dedicated CDN download origin (`XMATRIX_RELEASE_DOWNLOAD_ORIGIN`, e.g.
  // `https://dl.xmatrix.page`) is configured, redirect binary/blockmap fetches
  // arriving at the main app/site origin to the canonical immutable CDN URL.
  // Requests already hitting the CDN origin or pull origin serve bytes directly,
  // and `latest*.yml` updater feeds stay unredirected on the main origin.
  const downloadOrigin = normalizeReleaseDownloadOrigin(env?.XMATRIX_RELEASE_DOWNLOAD_ORIGIN);
  const pullOrigin = normalizeReleaseDownloadOrigin(env?.XMATRIX_RELEASE_DOWNLOAD_PULL_ORIGIN);
  if (
    downloadOrigin &&
    url.origin !== downloadOrigin &&
    url.origin !== pullOrigin &&
    !isUpdateMetadataYaml(asset.name)
  ) {
    const releaseVersion = route.version || releaseVersionFromTag(release.tag_name);
    const canonicalPath =
      route.component === "cli"
        ? `/api/cli/releases/v/${encodeURIComponent(releaseVersion)}/${encodeURIComponent(asset.name)}`
        : `/api/${route.component}/releases/${route.channel}/${encodeURIComponent(asset.name)}`;
    const redirectTarget = `${downloadOrigin}${canonicalPath}`;
    return new Response(null, {
      status: 302,
      headers: {
        ...DOWNLOAD_SECURITY_HEADERS,
        location: redirectTarget,
        "cache-control": clientCacheControl === IMMUTABLE_CACHE_CONTROL ? "public, max-age=3600" : "no-store",
      },
    });
  }

  const rangeHeader = request.headers.get("range");
  let ranges;
  try {
    ranges = parseReleaseAssetRanges(rangeHeader, asset.size);
  } catch (error) {
    if (error instanceof ReleaseRangeNotSatisfiableError) {
      return new Response(null, {
        status: 416,
        headers: {
          ...DOWNLOAD_SECURITY_HEADERS,
          "cache-control": "no-store",
          "accept-ranges": "bytes",
          "content-range": `bytes */${error.size}`,
        },
      });
    }
    return null;
  }

  // Multi-range RFC 9110 multipart/byteranges path (used by electron-updater).
  if (ranges && ranges.length > 1) {
    const canEdgeCache = Boolean(edgeCache && asset.sha256 && asset.size > 0 && asset.size <= MAX_EDGE_CACHE_BYTES);
    const cacheUrl = canEdgeCache
      ? new URL(`/__release-cache/${asset.sha256}/${encodeURIComponent(asset.name)}`, url.origin).href
      : null;
    return serveMultiRangeReleaseAsset({
      request,
      bucket,
      asset,
      ranges,
      clientCacheControl,
      edgeCache: canEdgeCache ? edgeCache : undefined,
      cacheUrl,
      ctx,
    });
  }

  const range = ranges?.[0];

  // Transparent pre-compressed gzip serving when a verified sibling `<name>.gz`
  // exists in the sealed release manifest and the request is a non-Range GET/HEAD
  // with `Accept-Encoding: gzip`. Raw gzip bytes are stored in caches.default
  // without `content-encoding` so Cloudflare Edge Cache never varies or re-encodes.
  const gzSibling =
    !range && !asset.name.endsWith(".gz")
      ? release.assets.find((candidate) => candidate.name === `${asset.name}.gz` && candidate.r2Key && candidate.size > 0)
      : undefined;
  const serveGzip = Boolean(gzSibling && acceptsGzipEncoding(request.headers.get("accept-encoding")));
  const wireAsset = serveGzip ? gzSibling : asset;
  const varyAcceptEncoding = Boolean(gzSibling);
  const contentEncoding = serveGzip ? "gzip" : undefined;

  const canEdgeCache = Boolean(
    edgeCache && wireAsset.sha256 && wireAsset.size > 0 && wireAsset.size <= MAX_EDGE_CACHE_BYTES,
  );
  const cacheUrl = canEdgeCache
    ? new URL(`/__release-cache/${wireAsset.sha256}/${encodeURIComponent(wireAsset.name)}`, url.origin).href
    : null;

  if (canEdgeCache && cacheUrl) {
    const matchRequest = new Request(cacheUrl, {
      method: "GET",
      headers: rangeHeader ? { range: rangeHeader } : undefined,
    });
    const cached = await edgeCache.match(matchRequest).catch(() => undefined);
    const expectedStatus = range ? 206 : 200;
    if (cached && cached.status === expectedStatus) {
      const headers = new Headers(cached.headers);
      headers.set("cache-control", clientCacheControl);
      if (serveGzip) {
        headers.set("content-encoding", "gzip");
        headers.set("content-disposition", `attachment; filename="${asset.name}"`);
        headers.set("content-type", asset.content_type || "application/octet-stream");
      }
      if (varyAcceptEncoding) {
        headers.set("vary", "Accept-Encoding");
      }
      if (request.method === "HEAD") {
        await cached.body?.cancel().catch(() => {});
        return new Response(null, releaseResponseInit(cached.status, headers, serveGzip));
      }
      return new Response(cached.body, releaseResponseInit(cached.status, headers, serveGzip));
    }
    await cached?.body?.cancel().catch(() => {});
  }

  if (request.method === "HEAD" && typeof bucket.head === "function") {
    const meta = await bucket.head(wireAsset.r2Key);
    if (!meta) return null;
    const responseAsset = serveGzip ? { ...wireAsset, name: asset.name, content_type: asset.content_type } : asset;
    const headers = buildReleaseAssetHeaders(meta, responseAsset, {
      cacheControl: clientCacheControl,
      range,
      contentEncoding,
      varyAcceptEncoding,
    });
    return new Response(null, releaseResponseInit(range ? 206 : 200, headers, serveGzip));
  }

  const object = await bucket.get(wireAsset.r2Key, range ? { range } : undefined);
  if (!object) return null;

  const responseAsset = serveGzip ? { ...wireAsset, name: asset.name, content_type: asset.content_type } : asset;
  const headers = buildReleaseAssetHeaders(object, responseAsset, {
    cacheControl: clientCacheControl,
    range,
    contentEncoding,
    varyAcceptEncoding,
  });

  if (canEdgeCache && cacheUrl && request.method === "GET") {
    scheduleEdgeWarm(bucket, wireAsset, edgeCache, cacheUrl, ctx);
  }

  if (request.method === "HEAD") {
    await object.body?.cancel().catch(() => {});
    return new Response(null, releaseResponseInit(range ? 206 : 200, headers, serveGzip));
  }
  return new Response(object.body, releaseResponseInit(range ? 206 : 200, headers, serveGzip));
}
