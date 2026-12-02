/*
 * Shared release asset resolution and Cloudflare Worker direct R2 + Edge Cache
 * download path. Used directly by worker.mjs (bypassing OpenNext's Node stream
 * bridge for zero-copy streaming and global PoP caching) and by Next.js routes
 * for manifests and GitHub fallback.
 */

const RELEASE_PART_PATTERN = /^parts\/[a-z0-9][a-z0-9-]*\/\d+-\d+$/u;
const MAX_EDGE_CACHE_BYTES = 512 * 1024 * 1024;
const IMMUTABLE_CACHE_CONTROL = "public, max-age=31536000, immutable";
const DOWNLOAD_SECURITY_HEADERS = {
  "strict-transport-security": "max-age=31536000; includeSubDomains; preload",
  "x-content-type-options": "nosniff",
  "x-frame-options": "DENY",
  "referrer-policy": "strict-origin-when-cross-origin",
};

export class ReleaseRangeNotSatisfiableError extends Error {
  constructor(size) {
    super("Release asset range is not satisfiable");
    this.size = size;
  }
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

  if (assetName !== "latest-x64.exe") return undefined;
  return release.assets.find((asset) => asset.name.endsWith("-x64.exe"));
}

export function isStableVersionedDesktopAsset(assetName) {
  const version = /^xMatrix-(\d+\.\d+\.\d+(?:[-+][A-Za-z0-9.-]+)?)-(?:arm64|x64)\./.exec(assetName)?.[1];
  return Boolean(version && !version.split("+", 1)[0].includes("-"));
}

export function parseReleaseAssetRange(value, size) {
  if (value === null) return undefined;
  const match = /^bytes=(\d*)-(\d*)$/u.exec(value.trim());
  if (!match || (!match[1] && !match[2]) || !Number.isSafeInteger(size) || size <= 0) {
    throw new ReleaseRangeNotSatisfiableError(size);
  }

  if (!match[1]) {
    const suffixLength = Number(match[2]);
    if (!Number.isSafeInteger(suffixLength) || suffixLength <= 0) {
      throw new ReleaseRangeNotSatisfiableError(size);
    }
    const offset = Math.max(0, size - suffixLength);
    return { offset, length: size - offset };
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
  return { offset, length: end - offset + 1 };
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

  if (parts[1] === "android" && parts.length === 5 && (parts[3] === "stable" || parts[3] === "dev")) {
    const assetName = decodePathSegment(parts[4]);
    if (!assetName) return null;
    return { component: "android", channel: parts[3], assetName, findAlias: findAndroidReleaseAssetByAlias };
  }

  return null;
}

function isImmutableVersionedFilename(requestedName, exactAsset) {
  return Boolean(exactAsset) && /^xMatrix-(?:Android-)?\d+\.\d+\.\d+/u.test(requestedName);
}

function buildReleaseAssetHeaders(object, asset, { cacheControl, range }) {
  const headers = new Headers(DOWNLOAD_SECURITY_HEADERS);
  object.writeHttpMetadata(headers);
  headers.set("accept-ranges", "bytes");
  headers.set("cache-control", cacheControl);
  headers.set("content-disposition", `attachment; filename="${asset.name}"`);
  headers.set("content-length", String(range?.length ?? asset.size));
  headers.set("content-type", asset.content_type || "application/octet-stream");
  headers.set("etag", object.httpEtag);
  if (range) {
    headers.set("content-range", `bytes ${range.offset}-${range.offset + range.length - 1}/${asset.size}`);
  }
  return headers;
}

/**
 * Serves release binaries straight from R2 + Cloudflare Edge Cache (caches.default),
 * bypassing OpenNext so downloads stream zero-copy with native Content-Length,
 * backpressure, and global PoP caching keyed by immutable SHA-256.
 * Returns null when the route is not a release asset or R2 cannot serve it,
 * letting OpenNext handle manifests and GitHub release fallbacks.
 */
export async function serveReleaseAssetFromWorker(request, url, env, ctx) {
  if (request.method !== "GET" && request.method !== "HEAD") return null;
  const bucket = env?.RELEASE_ASSETS;
  if (!bucket || typeof bucket.get !== "function") return null;

  const route = matchReleaseAssetRoute(url.pathname);
  if (!route) return null;

  let release;
  try {
    const pointerObject = await bucket.get(`channels/${route.component}/${route.channel}.json`);
    if (!pointerObject) return null;
    const pointer = JSON.parse(await new Response(pointerObject.body).text());
    release = releaseFromR2ChannelPointer(pointer, route.component, route.channel);
  } catch {
    return null;
  }

  const exactAsset = release.assets.find((candidate) => candidate.name === route.assetName);
  const asset = exactAsset || route.findAlias?.(release, route.assetName);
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

  const rangeHeader = request.headers.get("range");
  let range;
  try {
    range = parseReleaseAssetRange(rangeHeader, asset.size);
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

  const clientCacheControl = isImmutableVersionedFilename(route.assetName, exactAsset)
    ? IMMUTABLE_CACHE_CONTROL
    : "no-store";
  const edgeCache = globalThis.caches?.default;
  const canEdgeCache = Boolean(edgeCache && asset.sha256 && asset.size > 0 && asset.size <= MAX_EDGE_CACHE_BYTES);
  const cacheUrl = canEdgeCache
    ? new URL(`/__release-cache/${asset.sha256}/${encodeURIComponent(asset.name)}`, url.origin).href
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
      if (request.method === "HEAD") {
        await cached.body?.cancel().catch(() => {});
        return new Response(null, { status: cached.status, headers });
      }
      return new Response(cached.body, { status: cached.status, headers });
    }
    await cached?.body?.cancel().catch(() => {});
  }

  if (request.method === "HEAD" && typeof bucket.head === "function") {
    const meta = await bucket.head(asset.r2Key);
    if (!meta) return null;
    const headers = buildReleaseAssetHeaders(meta, asset, { cacheControl: clientCacheControl, range });
    return new Response(null, { status: range ? 206 : 200, headers });
  }

  const object = await bucket.get(asset.r2Key, range ? { range } : undefined);
  if (!object) return null;

  const headers = buildReleaseAssetHeaders(object, asset, { cacheControl: clientCacheControl, range });

  if (canEdgeCache && cacheUrl && request.method === "GET" && typeof ctx?.waitUntil === "function") {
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
      })()
    );
  }

  if (request.method === "HEAD") {
    await object.body?.cancel().catch(() => {});
    return new Response(null, { status: range ? 206 : 200, headers });
  }
  return new Response(object.body, { status: range ? 206 : 200, headers });
}
