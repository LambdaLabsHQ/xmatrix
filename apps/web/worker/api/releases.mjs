import { releaseNotesPath } from "@xmatrix/protocol";
import canonicalVersion from "../../../../version.json" with { type: "json" };
import {
  ReleaseRangeNotSatisfiableError,
  buildReleaseAssetHeaders,
  findAndroidReleaseAssetByAlias,
  findDesktopReleaseAssetByAlias,
  isPrereleaseVersion,
  isStableVersionedDesktopAsset,
  normalizeReleaseDownloadOrigin,
  parseReleaseAssetRange,
  parseReleaseVersion,
  releaseVersionFromTag,
  resolveCachedR2ChannelRelease,
} from "../../release-download.mjs";
import { getRuntimeEnvVar } from "../request-context.mjs";

const DEFAULT_RELEASE_REPO = "LambdaLabsHQ/xmatrix";
const XMATRIX_VERSION = canonicalVersion.version;
const DEV_COMPONENTS = ["cli", "desktop"];

function envString(env, name) {
  const fromEnv = env?.[name];
  if (typeof fromEnv === "string" && fromEnv.length > 0) return fromEnv;
  return getRuntimeEnvVar(name);
}

function getReleaseRepo(env) {
  return envString(env, "XMATRIX_RELEASE_REPO") || DEFAULT_RELEASE_REPO;
}

function getGitHubHeaders(env, extraHeaders = {}) {
  const token = envString(env, "GITHUB_TOKEN")?.trim();
  return {
    Accept: "application/vnd.github+json",
    "User-Agent": "xmatrix-web",
    "X-GitHub-Api-Version": "2022-11-28",
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...extraHeaders,
  };
}

function compareReleaseVersions(left, right) {
  const parsedLeft = parseReleaseVersion(left);
  const parsedRight = parseReleaseVersion(right);
  if (!parsedLeft || !parsedRight) return left.localeCompare(right);
  const length = Math.max(parsedLeft.parts.length, parsedRight.parts.length);
  for (let i = 0; i < length; i += 1) {
    const l = parsedLeft.parts[i] || 0;
    const r = parsedRight.parts[i] || 0;
    if (l !== r) return l - r;
  }
  if (parsedLeft.prerelease && !parsedRight.prerelease) return -1;
  if (!parsedLeft.prerelease && parsedRight.prerelease) return 1;
  const leftIds = (parsedLeft.prerelease || "").split(".");
  const rightIds = (parsedRight.prerelease || "").split(".");
  for (let i = 0; i < Math.min(leftIds.length, rightIds.length); i += 1) {
    const l = leftIds[i] ?? "";
    const r = rightIds[i] ?? "";
    if (l === r) continue;
    const lNum = /^\d+$/u.test(l);
    const rNum = /^\d+$/u.test(r);
    if (lNum && rNum) return Number(l) - Number(r);
    if (lNum !== rNum) return lNum ? -1 : 1;
    return l < r ? -1 : 1;
  }
  return leftIds.length - rightIds.length;
}

function hasReleaseAssets(release, expectedAssets) {
  const names = new Set(release.assets.map((asset) => asset.name));
  return expectedAssets.every((name) => names.has(name));
}

function hasCompleteDesktopMacReleaseAssets(release) {
  const version = release.tag_name.slice("desktop-v".length);
  if (!version) return false;
  return hasReleaseAssets(release, [
    "latest-mac.yml",
    `xMatrix-${version}-arm64.dmg`,
    `xMatrix-${version}-arm64.zip`,
    `xMatrix-${version}-arm64.dmg.blockmap`,
    `xMatrix-${version}-arm64.zip.blockmap`,
  ]);
}

export function hasCompleteDesktopWindowsReleaseAssets(release) {
  const version = release.tag_name.slice("desktop-v".length);
  if (!version) return false;
  return hasReleaseAssets(release, [
    `xMatrix-${version}-x64.exe`,
    `xMatrix-${version}-x64.exe.blockmap`,
    "latest.yml",
  ]);
}

export function hasCompleteDesktopLinuxReleaseAssets(release) {
  const version = release.tag_name.slice("desktop-v".length);
  if (!version) return false;
  return hasReleaseAssets(release, [
    `xMatrix-${version}-x64.AppImage`,
    `xMatrix-${version}-x64.AppImage.blockmap`,
    `xMatrix-${version}-x64.tar.gz`,
    "latest-linux.yml",
  ]);
}

async function fetchR2ChannelRelease(env, component, channel) {
  const bucket = env?.RELEASE_ASSETS;
  if (!bucket || typeof bucket.get !== "function") {
    throw new Error("R2 release binding is unavailable");
  }
  const resolved = await resolveCachedR2ChannelRelease(bucket, component, channel);
  if (!resolved) throw new Error(`No R2 ${channel} release exists for ${component}`);
  return resolved.release;
}

async function fetchLatestPublishedGitHubRelease(env, tagPrefix, fetchImpl, isEligible = () => true) {
  const response = await fetchImpl(
    `https://api.github.com/repos/${getReleaseRepo(env)}/releases?per_page=100`,
    { headers: getGitHubHeaders(env), cache: "no-store" },
  );
  if (!response.ok) throw new Error(`GitHub releases API returned ${response.status}`);
  const releases = await response.json();
  const selected = releases
    .filter(
      (candidate) =>
        candidate.tag_name.startsWith(tagPrefix) &&
        !candidate.draft &&
        !candidate.prerelease &&
        !isPrereleaseVersion(releaseVersionFromTag(candidate.tag_name)) &&
        isEligible(candidate),
    )
    .sort((left, right) =>
      compareReleaseVersions(releaseVersionFromTag(right.tag_name), releaseVersionFromTag(left.tag_name)),
    )[0];
  if (!selected) throw new Error(`No published GitHub release found for ${tagPrefix}`);
  return selected;
}

async function fetchLatestStableRelease(env, component, githubFallback) {
  try {
    return await fetchR2ChannelRelease(env, component, "stable");
  } catch {
    return githubFallback();
  }
}

function fetchLatestStableCliRelease(env, fetchImpl) {
  return fetchLatestStableRelease(env, "cli", () => fetchLatestPublishedGitHubRelease(env, "cli-v", fetchImpl));
}

function fetchLatestStableAndroidRelease(env, fetchImpl) {
  return fetchLatestStableRelease(env, "android", () => fetchLatestPublishedGitHubRelease(env, "android-v", fetchImpl));
}

function fetchLatestStableDesktopMacRelease(env, fetchImpl) {
  return fetchLatestStableRelease(env, "desktop", () =>
    fetchLatestPublishedGitHubRelease(env, "desktop-v", fetchImpl, hasCompleteDesktopMacReleaseAssets),
  );
}

function fetchLatestStableDesktopWindowsRelease(env, fetchImpl) {
  return fetchLatestStableRelease(env, "desktop", () =>
    fetchLatestPublishedGitHubRelease(env, "desktop-v", fetchImpl, hasCompleteDesktopWindowsReleaseAssets),
  );
}

function fetchLatestStableDesktopLinuxRelease(env, fetchImpl) {
  return fetchLatestStableRelease(env, "desktop", () =>
    fetchLatestPublishedGitHubRelease(env, "desktop-v", fetchImpl, hasCompleteDesktopLinuxReleaseAssets),
  );
}

function resolveNotesOrigin(origin, env) {
  const appOrigin = envString(env, "XMATRIX_APP_ORIGIN") || envString(env, "NEXT_PUBLIC_APP_URL") || "https://xmatrix.page";
  const siteOrigin = envString(env, "XMATRIX_SITE_ORIGIN") || envString(env, "NEXT_PUBLIC_SITE_URL") || appOrigin;
  try {
    return origin === new URL(appOrigin).origin ? new URL(siteOrigin).origin : origin;
  } catch {
    return origin;
  }
}

export function buildReleaseManifest(release, origin, downloadBasePath, env = {}) {
  const releaseVersion = releaseVersionFromTag(release.tag_name);
  const notesOrigin = resolveNotesOrigin(origin, env);
  const configuredDownloadOrigin = normalizeReleaseDownloadOrigin(
    envString(env, "XMATRIX_RELEASE_DOWNLOAD_ORIGIN"),
  );
  const assetOrigin = configuredDownloadOrigin || origin;
  const assetBasePath =
    configuredDownloadOrigin && release.tag_name.startsWith("cli-v")
      ? `/api/cli/releases/v/${encodeURIComponent(releaseVersion)}`
      : downloadBasePath;
  const assetNames = new Set(release.assets.map((asset) => asset.name));
  const publicAssets = release.assets.filter(
    (asset) => !(asset.name.endsWith(".gz") && assetNames.has(asset.name.slice(0, -3))),
  );
  const notesPath = releaseNotesPath(releaseVersion);
  return {
    version: releaseVersion,
    trainVersion: envString(env, "XMATRIX_RELEASE_VERSION")?.trim() || XMATRIX_VERSION,
    releaseVersion,
    tag_name: release.tag_name,
    publishedAt: release.publishedAt,
    releaseNotesUrl: notesPath ? `${notesOrigin}${notesPath}` : undefined,
    assets: publicAssets.map((asset) => ({
      name: asset.name,
      browser_download_url: `${assetOrigin}${assetBasePath}/${encodeURIComponent(asset.name)}`,
      size: asset.size,
      sha256: asset.sha256,
    })),
    provenance: release.commitSha && release.runId
      ? {
          workflow: "production-release.yml",
          gitSha: release.commitSha,
          runId: release.runId,
          publishedAt: release.publishedAt,
        }
      : undefined,
  };
}

function noStoreHeaders() {
  return { "cache-control": "no-store" };
}

function releaseErrorResponse(error, status = 503) {
  return Response.json({ error }, { status, headers: noStoreHeaders() });
}

async function releaseManifestResponse(url, env, resolveRelease, downloadBasePath, unavailableMessage) {
  try {
    const release = await resolveRelease();
    return Response.json(
      buildReleaseManifest(release, url.origin, downloadBasePath, env),
      { headers: noStoreHeaders() },
    );
  } catch {
    return releaseErrorResponse(unavailableMessage);
  }
}

function isRedirectStatus(status) {
  return status === 301 || status === 302 || status === 303 || status === 307 || status === 308;
}

async function fetchR2ReleaseAsset(env, asset, request) {
  const bucket = env?.RELEASE_ASSETS;
  if (!bucket || typeof bucket.get !== "function" || !asset.r2Key) {
    throw new Error("R2 release asset binding is unavailable");
  }
  const range = parseReleaseAssetRange(request.headers.get("range"), asset.size);
  const object = await bucket.get(asset.r2Key, range ? { range } : undefined);
  if (!object) throw new Error(`R2 release asset is missing: ${asset.r2Key}`);
  const headers = buildReleaseAssetHeaders(object, asset, { cacheControl: "no-store", range });
  return new Response(request.method.toUpperCase() === "HEAD" ? null : object.body, {
    status: range ? 206 : 200,
    headers,
  });
}

async function releaseAssetResponse({
  request,
  assetName,
  env,
  fetchImpl,
  resolveRelease,
  unavailableMessage,
  findAlias,
  githubMode,
}) {
  try {
    const release = await resolveRelease();
    const asset = release.assets.find((entry) => entry.name === assetName) || findAlias?.(release, assetName);
    if (!asset) return releaseErrorResponse(`Release asset not found: ${assetName}`, 404);
    if (asset.r2Key) return await fetchR2ReleaseAsset(env, asset, request);

    if (githubMode === "redirect") {
      const headRes = await fetchImpl(asset.url, {
        method: "HEAD",
        headers: getGitHubHeaders(env, { Accept: "application/octet-stream" }),
        redirect: "manual",
        cache: "no-store",
      });
      const location = headRes.headers.get("location");
      if (!isRedirectStatus(headRes.status) || !location) {
        throw new Error(`GitHub release asset redirect returned ${headRes.status}`);
      }
      return new Response(null, { status: 302, headers: { ...noStoreHeaders(), location } });
    }

    const range = request.headers.get("range");
    const response = await fetchImpl(asset.url, {
      headers: getGitHubHeaders(env, {
        Accept: "application/octet-stream",
        "Accept-Encoding": "identity",
        ...(range ? { Range: range } : {}),
      }),
      cache: "no-store",
    });
    if (!response.ok || !response.body) {
      throw new Error(`GitHub release asset download returned ${response.status}`);
    }
    const headers = new Headers({
      ...noStoreHeaders(),
      "content-disposition": `attachment; filename="${asset.name}"`,
      "content-type": response.headers.get("content-type") || asset.content_type || "application/octet-stream",
    });
    const encoding = response.headers.get("content-encoding")?.trim().toLowerCase();
    if (!encoding || encoding === "identity") {
      const cl = response.headers.get("content-length");
      if (cl) headers.set("content-length", cl);
    }
    for (const name of ["content-encoding", "accept-ranges", "content-range"]) {
      const value = response.headers.get(name);
      if (value) headers.set(name, value);
    }
    return new Response(request.method.toUpperCase() === "HEAD" ? null : response.body, {
      status: response.status,
      headers,
    });
  } catch (error) {
    if (error instanceof ReleaseRangeNotSatisfiableError) {
      return new Response(null, {
        status: 416,
        headers: {
          ...noStoreHeaders(),
          "accept-ranges": "bytes",
          "content-range": `bytes */${error.size}`,
        },
      });
    }
    return releaseErrorResponse(unavailableMessage);
  }
}

function isWindowsDesktopStableAsset(assetName) {
  return assetName === "latest.yml" || assetName.endsWith(".exe") || assetName.endsWith(".exe.blockmap");
}

function isWindowsDesktopLegacyAsset(assetName) {
  return assetName.endsWith(".exe") || assetName.endsWith(".exe.blockmap");
}

function isLinuxDesktopStableAsset(assetName) {
  return (
    assetName === "latest-linux.yml" ||
    assetName.endsWith(".AppImage") ||
    assetName.endsWith(".AppImage.blockmap") ||
    assetName.endsWith(".tar.gz")
  );
}

function isLinuxDesktopLegacyAsset(assetName) {
  return (
    assetName.endsWith(".AppImage") ||
    assetName.endsWith(".AppImage.blockmap") ||
    assetName.endsWith(".tar.gz")
  );
}

function decodeSegment(segment) {
  try {
    return decodeURIComponent(segment);
  } catch {
    return segment;
  }
}

/**
 * Handles all `/api/releases/latest`, `/api/cli/releases/*`, `/api/desktop/releases/*`,
 * and `/api/android/releases/*` routes natively in the Cloudflare Worker.
 */
export async function tryHandleReleaseApiRoute(request, url, env, options = {}) {
  const method = request.method.toUpperCase();
  const pathname = url.pathname;
  const fetchImpl = options.fetch ?? globalThis.fetch;

  const ensureGetOrHead = () => (method === "GET" || method === "HEAD")
    ? null
    : Response.json({ error: "Method not allowed" }, { status: 405 });

  // Aggregate manifest
  if (pathname === "/api/releases/latest") {
    const disallowed = ensureGetOrHead();
    if (disallowed) return disallowed;
    try {
      const targets = [
        ["cli", () => fetchLatestStableCliRelease(env, fetchImpl), "/api/cli/releases/latest"],
        ["desktop", () => fetchLatestStableDesktopMacRelease(env, fetchImpl), "/api/desktop/releases/stable"],
        ["android", () => fetchLatestStableAndroidRelease(env, fetchImpl), "/api/android/releases/stable"],
      ];
      const entries = await Promise.all(
        targets.map(async ([target, resolveRelease, basePath]) => {
          const release = await resolveRelease();
          return [target, buildReleaseManifest(release, url.origin, basePath, env)];
        }),
      );
      const devEntries = await Promise.all(
        DEV_COMPONENTS.map(async (component) => {
          try {
            const release = await fetchR2ChannelRelease(env, component, "dev");
            return [component, { version: releaseVersionFromTag(release.tag_name), publishedAt: release.publishedAt }];
          } catch {
            return null;
          }
        }),
      );
      return Response.json(
        {
          version: entries[0]?.[1].trainVersion,
          trainVersion: entries[0]?.[1].trainVersion,
          releases: Object.fromEntries(entries),
          devReleases: Object.fromEntries(devEntries.filter((entry) => entry !== null)),
        },
        { headers: noStoreHeaders() },
      );
    } catch {
      return releaseErrorResponse("xMatrix releases are unavailable right now.");
    }
  }

  // CLI releases
  if (pathname === "/api/cli/releases/latest") {
    return ensureGetOrHead() ?? releaseManifestResponse(
      url,
      env,
      () => fetchLatestStableCliRelease(env, fetchImpl),
      "/api/cli/releases/latest",
      "xMatrix CLI releases are unavailable right now.",
    );
  }
  if (pathname === "/api/cli/releases/dev") {
    return ensureGetOrHead() ?? releaseManifestResponse(
      url,
      env,
      () => fetchR2ChannelRelease(env, "cli", "dev"),
      "/api/cli/releases/dev",
      "xMatrix CLI dev releases are unavailable right now.",
    );
  }
  const cliLatestAsset = /^\/api\/cli\/releases\/latest\/([^/]+)$/u.exec(pathname);
  if (cliLatestAsset) {
    return ensureGetOrHead() ?? releaseAssetResponse({
      request,
      assetName: decodeSegment(cliLatestAsset[1]),
      env,
      fetchImpl,
      resolveRelease: () => fetchLatestStableCliRelease(env, fetchImpl),
      unavailableMessage: "xMatrix CLI release download is unavailable right now.",
      githubMode: "proxy",
    });
  }
  const cliDevAsset = /^\/api\/cli\/releases\/dev\/([^/]+)$/u.exec(pathname);
  if (cliDevAsset) {
    return ensureGetOrHead() ?? releaseAssetResponse({
      request,
      assetName: decodeSegment(cliDevAsset[1]),
      env,
      fetchImpl,
      resolveRelease: () => fetchR2ChannelRelease(env, "cli", "dev"),
      unavailableMessage: "xMatrix CLI dev release download is unavailable right now.",
      githubMode: "proxy",
    });
  }

  // Desktop releases
  if (pathname === "/api/desktop/releases/latest") {
    return ensureGetOrHead() ?? releaseManifestResponse(
      url,
      env,
      () => fetchLatestStableDesktopMacRelease(env, fetchImpl),
      "/api/desktop/releases/stable",
      "xMatrix desktop releases are unavailable right now.",
    );
  }
  const desktopStableAsset = /^\/api\/desktop\/releases\/stable\/([^/]+)$/u.exec(pathname);
  if (desktopStableAsset) {
    const assetName = decodeSegment(desktopStableAsset[1]);
    return ensureGetOrHead() ?? releaseAssetResponse({
      request,
      assetName,
      env,
      fetchImpl,
      resolveRelease: () =>
        isWindowsDesktopStableAsset(assetName)
          ? fetchLatestStableDesktopWindowsRelease(env, fetchImpl)
          : isLinuxDesktopStableAsset(assetName)
            ? fetchLatestStableDesktopLinuxRelease(env, fetchImpl)
            : fetchLatestStableDesktopMacRelease(env, fetchImpl),
      unavailableMessage: "xMatrix desktop stable release download is unavailable right now.",
      findAlias: findDesktopReleaseAssetByAlias,
      githubMode: "redirect",
    });
  }
  const desktopDevAsset = /^\/api\/desktop\/releases\/dev\/([^/]+)$/u.exec(pathname);
  if (desktopDevAsset) {
    return ensureGetOrHead() ?? releaseAssetResponse({
      request,
      assetName: decodeSegment(desktopDevAsset[1]),
      env,
      fetchImpl,
      resolveRelease: () => fetchR2ChannelRelease(env, "desktop", "dev"),
      unavailableMessage: "xMatrix desktop dev release download is unavailable right now.",
      findAlias: findDesktopReleaseAssetByAlias,
      githubMode: "redirect",
    });
  }
  const desktopLegacyAsset = /^\/api\/desktop\/releases\/([^/]+)$/u.exec(pathname);
  if (desktopLegacyAsset) {
    const assetName = decodeSegment(desktopLegacyAsset[1]);
    return ensureGetOrHead() ?? releaseAssetResponse({
      request,
      assetName,
      env,
      fetchImpl,
      resolveRelease: () => {
        if (!isStableVersionedDesktopAsset(assetName)) return fetchR2ChannelRelease(env, "desktop", "dev");
        return isWindowsDesktopLegacyAsset(assetName)
          ? fetchLatestStableDesktopWindowsRelease(env, fetchImpl)
          : isLinuxDesktopLegacyAsset(assetName)
            ? fetchLatestStableDesktopLinuxRelease(env, fetchImpl)
            : fetchLatestStableDesktopMacRelease(env, fetchImpl);
      },
      unavailableMessage: "xMatrix desktop release download is unavailable right now.",
      githubMode: "redirect",
    });
  }

  // Android releases
  if (pathname === "/api/android/releases/latest") {
    return ensureGetOrHead() ?? releaseManifestResponse(
      url,
      env,
      () => fetchLatestStableAndroidRelease(env, fetchImpl),
      "/api/android/releases/stable",
      "xMatrix Android releases are unavailable right now.",
    );
  }
  const androidStableAsset = /^\/api\/android\/releases\/stable\/([^/]+)$/u.exec(pathname);
  if (androidStableAsset) {
    return ensureGetOrHead() ?? releaseAssetResponse({
      request,
      assetName: decodeSegment(androidStableAsset[1]),
      env,
      fetchImpl,
      resolveRelease: () => fetchLatestStableAndroidRelease(env, fetchImpl),
      unavailableMessage: "xMatrix Android release download is unavailable right now.",
      findAlias: findAndroidReleaseAssetByAlias,
      githubMode: "redirect",
    });
  }
  const androidDevAsset = /^\/api\/android\/releases\/dev\/([^/]+)$/u.exec(pathname);
  if (androidDevAsset) {
    return ensureGetOrHead() ?? releaseAssetResponse({
      request,
      assetName: decodeSegment(androidDevAsset[1]),
      env,
      fetchImpl,
      resolveRelease: () => fetchR2ChannelRelease(env, "android", "dev"),
      unavailableMessage: "xMatrix Android dev release download is unavailable right now.",
      findAlias: findAndroidReleaseAssetByAlias,
      githubMode: "redirect",
    });
  }

  return null;
}
