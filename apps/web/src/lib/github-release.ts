import { getCloudflareContext } from "@opennextjs/cloudflare";
import { NextResponse } from "next/server";
import { publishedReleaseNotes, releaseNotesPath } from "@xmatrix/protocol";
import canonicalVersion from "../../../../version.json";
import { appUrl, siteUrl } from "./site-url";
import { getWorkerEnv } from "./worker-request-context";
import {
  ReleaseRangeNotSatisfiableError,
  findAndroidReleaseAssetByAlias as findAndroidReleaseAssetByAliasImpl,
  findDesktopReleaseAssetByAlias as findDesktopReleaseAssetByAliasImpl,
  isPrereleaseVersion,
  isStableVersionedDesktopAsset,
  normalizeReleaseDownloadOrigin,
  parseReleaseAssetRange as parseReleaseAssetRangeImpl,
  parseReleaseVersion,
  releaseFromR2ChannelPointer as releaseFromR2ChannelPointerImpl,
  releaseVersionFromTag,
  resolveCachedR2ChannelRelease,
} from "../../release-download.mjs";

export { isStableVersionedDesktopAsset, releaseVersionFromTag };

type GitHubReleaseAsset = {
  name: string;
  url: string;
  size: number;
  content_type: string;
  r2Key?: string;
  sha256?: string;
};

type GitHubRelease = {
  tag_name: string;
  draft?: boolean;
  prerelease?: boolean;
  assets: GitHubReleaseAsset[];
  commitSha?: string;
  runId?: string;
  publishedAt?: string;
};

export type ReleaseAssetRouteContext = {
  params: Promise<{
    asset: string;
  }>;
};

type ReleaseResolver = () => Promise<GitHubRelease>;
type ReleaseAssetAlias = (release: GitHubRelease, assetName: string) => GitHubReleaseAsset | undefined;
type ReleasePredicate = (release: GitHubRelease) => boolean;
type ReleaseComponent = "cli" | "desktop" | "android";
type ReleaseChannel = "stable" | "dev";
type ReleaseBucket = {
  get(key: string, options?: { range?: { offset: number; length: number } }): Promise<{
    body: ReadableStream;
    size: number;
    httpEtag: string;
    writeHttpMetadata(headers: Headers): void;
  } | null>;
};

type R2ChannelPointer = {
  schemaVersion: number;
  component: string;
  channel: string;
  releaseTag: string;
  prefix: string;
  files: Array<{
    name: string;
    key: string;
    size: number;
    contentType: string;
    sha256: string;
  }>;
  commitSha?: string;
  runId?: string;
  publishedAt?: string;
};

const DEFAULT_RELEASE_REPO = "LambdaLabsHQ/xmatrix";
const XMATRIX_VERSION = canonicalVersion.version;

function getReleaseRepo() {
  return getRuntimeEnv("XMATRIX_RELEASE_REPO") || DEFAULT_RELEASE_REPO;
}

function getGitHubHeaders(extraHeaders?: Record<string, string>) {
  const token = getRuntimeEnv("GITHUB_TOKEN")?.trim();

  return {
    Accept: "application/vnd.github+json",
    "User-Agent": "xmatrix-web",
    "X-GitHub-Api-Version": "2022-11-28",
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...extraHeaders,
  };
}

async function fetchGitHubReleaseJson<T>(url: string): Promise<T> {
  const response = await fetch(url, {
    headers: getGitHubHeaders(),
    cache: "no-store",
  });

  if (!response.ok) {
    throw new Error(`GitHub releases API returned ${response.status}`);
  }

  return (await response.json()) as T;
}

function getRuntimeEnv(name: string) {
  const workerValue = getWorkerEnv()?.[name];
  if (typeof workerValue === "string" && workerValue.length > 0) {
    return workerValue;
  }
  try {
    const env = getCloudflareContext().env as Record<string, unknown>;
    const value = env[name];
    if (typeof value === "string" && value.length > 0) {
      return value;
    }
  } catch {
    // Fall back to process.env outside the Cloudflare worker runtime.
  }

  return process.env[name];
}

function getReleaseBucket() {
  const workerBucket = getWorkerEnv()?.RELEASE_ASSETS as ReleaseBucket | undefined;
  if (workerBucket && typeof workerBucket.get === "function") return workerBucket;
  try {
    const env = getCloudflareContext().env as Record<string, unknown>;
    const bucket = env.RELEASE_ASSETS as ReleaseBucket | undefined;
    if (bucket && typeof bucket.get === "function") return bucket;
  } catch {
    // GitHub Releases remain the historical fallback outside Cloudflare.
  }
  return undefined;
}

/** @testonly */
export function releaseFromR2ChannelPointer(
  pointer: R2ChannelPointer,
  component: ReleaseComponent,
  channel: ReleaseChannel = "stable"
): GitHubRelease {
  return releaseFromR2ChannelPointerImpl(pointer, component, channel);
}

async function fetchR2ChannelRelease(component: ReleaseComponent, channel: ReleaseChannel) {
  const bucket = getReleaseBucket();
  if (!bucket) throw new Error("R2 release binding is unavailable");
  const resolved = await resolveCachedR2ChannelRelease(bucket, component, channel);
  if (!resolved) throw new Error(`No R2 ${channel} release exists for ${component}`);
  return resolved.release as GitHubRelease;
}

/** The beta a train published to the dev channel. */
export function fetchDevRelease(component: ReleaseComponent) {
  return fetchR2ChannelRelease(component, "dev");
}

async function fetchLatestStableRelease(component: ReleaseComponent, githubFallback: ReleaseResolver) {
  try {
    return await fetchR2ChannelRelease(component, "stable");
  } catch {
    return githubFallback();
  }
}

export async function fetchLatestPublishedGitHubReleaseByTagPrefix(
  tagPrefix: string,
  isEligibleRelease: ReleasePredicate = () => true
) {
  const releases = await fetchGitHubReleaseJson<GitHubRelease[]>(
    `https://api.github.com/repos/${getReleaseRepo()}/releases?per_page=100`
  );
  const release = selectLatestPublishedGitHubReleaseByTagPrefix(releases, tagPrefix, isEligibleRelease);
  if (!release) throw new Error(`No published GitHub release found for ${tagPrefix}`);

  return release;
}

export function selectLatestPublishedGitHubReleaseByTagPrefix(
  releases: GitHubRelease[],
  tagPrefix: string,
  isEligibleRelease: ReleasePredicate = () => true
) {
  return releases
    .filter(
      (candidate) =>
        candidate.tag_name.startsWith(tagPrefix) &&
        !candidate.draft &&
        !candidate.prerelease &&
        !isPrereleaseVersion(releaseVersionFromTag(candidate.tag_name)) &&
        isEligibleRelease(candidate)
    )
    .sort((left, right) =>
      compareReleaseVersions(releaseVersionFromTag(right.tag_name), releaseVersionFromTag(left.tag_name))
    )[0];
}

export function getLatestReleaseManifest(
  release: GitHubRelease,
  origin: string,
  downloadBasePath: string,
  explicitDownloadOrigin?: string
) {
  const releaseVersion = releaseVersionFromTag(release.tag_name);
  const notesOrigin = origin === appUrl.origin ? siteUrl.origin : origin;
  const configuredDownloadOrigin = normalizeReleaseDownloadOrigin(
    explicitDownloadOrigin ?? getRuntimeEnv("XMATRIX_RELEASE_DOWNLOAD_ORIGIN")
  );
  const assetOrigin = configuredDownloadOrigin || origin;
  const assetBasePath =
    configuredDownloadOrigin && release.tag_name.startsWith("cli-v")
      ? `/api/cli/releases/v/${encodeURIComponent(releaseVersion)}`
      : downloadBasePath;
  const assetNames = new Set(release.assets.map((asset) => asset.name));
  const publicAssets = release.assets.filter(
    (asset) => !(asset.name.endsWith(".gz") && assetNames.has(asset.name.slice(0, -3)))
  );
  return {
    version: releaseVersion,
    trainVersion: getRuntimeEnv("XMATRIX_RELEASE_VERSION")?.trim() || XMATRIX_VERSION,
    releaseVersion,
    tag_name: release.tag_name,
    publishedAt: release.publishedAt,
    releaseNotesUrl: releaseNotesPath(releaseVersion) ? `${notesOrigin}${releaseNotesPath(releaseVersion)}` : undefined,
    assets: publicAssets.map((asset) => ({
      name: asset.name,
      browser_download_url: `${assetOrigin}${assetBasePath}/${encodeURIComponent(asset.name)}`,
      size: asset.size,
      sha256: asset.sha256,
    })),
    provenance: release.commitSha && release.runId ? {
      workflow: "production-release.yml",
      gitSha: release.commitSha,
      runId: release.runId,
      publishedAt: release.publishedAt,
    } : undefined,
  };
}

const RELEASE_NOTE_PARTS: ReadonlyArray<{ file: string; heading: string | null }> = [
  { file: "summary.md", heading: null },
  { file: "ios.md", heading: "iOS" },
  { file: "android.md", heading: "Android" },
  { file: "web.md", heading: "Website" },
  { file: "desktop.md", heading: "Desktop" },
  { file: "cli.md", heading: "CLI and daemon" },
  { file: "hub.md", heading: "Hub and automation" },
  { file: "notes.md", heading: "Compatibility and notes" },
];

export type PublishedReleaseNotesEntry = {
  notes: string;
  tagName: string;
};

type TagReleaseNotesResult =
  | { kind: "ok"; entry: PublishedReleaseNotesEntry }
  | { kind: "not_found" }
  | { kind: "empty" };

function parseStableWaveNumber(version: string, ref: string): number | undefined {
  const prefix = `refs/tags/xmatrix-v${version}+wave.`;
  if (!ref.startsWith(prefix)) return undefined;
  const suffix = ref.slice(prefix.length);
  if (!/^[1-9][0-9]*$/u.test(suffix)) return undefined;
  const wave = Number(suffix);
  return Number.isSafeInteger(wave) && wave >= 2 ? wave : undefined;
}

async function fetchStableWaveTags(version: string): Promise<string[]> {
  const prefix = `xmatrix-v${version}+wave.`;
  const response = await fetch(
    `https://api.github.com/repos/${getReleaseRepo()}/git/matching-refs/tags/${encodeURIComponent(prefix)}`,
    {
      headers: getGitHubHeaders(),
      cache: "no-store",
      signal: AbortSignal.timeout(8_000),
    }
  );
  if (!response.ok) return [];
  const refs = await response.json() as Array<{ ref?: string }>;
  if (!Array.isArray(refs)) return [];
  return refs
    .map((entry) => {
      if (typeof entry?.ref !== "string") return undefined;
      const wave = parseStableWaveNumber(version, entry.ref);
      return wave === undefined ? undefined : { wave, tagName: `xmatrix-v${version}+wave.${wave}` };
    })
    .filter((entry): entry is { wave: number; tagName: string } => entry !== undefined)
    .sort((left, right) => right.wave - left.wave)
    .map((entry) => entry.tagName);
}

async function fetchPublishedReleaseNotesByTag(tagName: string): Promise<TagReleaseNotesResult> {
  const response = await fetch(
    `https://api.github.com/repos/${getReleaseRepo()}/releases/tags/${encodeURIComponent(tagName)}`,
    {
      headers: getGitHubHeaders(),
      cache: "no-store",
      signal: AbortSignal.timeout(8_000),
    }
  );
  if (response.status === 404) return { kind: "not_found" };
  if (!response.ok) throw new Error(`GitHub release notes returned ${response.status}`);
  const release = await response.json() as { tag_name?: string; draft?: boolean; body?: string };
  if (release.tag_name !== tagName || release.draft) return { kind: "empty" };
  const notes = publishedReleaseNotes(release.body);
  return notes ? { kind: "ok", entry: { notes, tagName } } : { kind: "empty" };
}

async function fetchAuthoredReleaseNotesFromTag(version: string, tagName: string): Promise<PublishedReleaseNotesEntry | undefined> {
  // Stable feeds can advance before the final receipt. Its authored notes
  // already exist in the immutable tag under docs/releases/<version>/.
  const listingResponse = await fetch(`https://api.github.com/repos/${getReleaseRepo()}/contents/docs/releases/${version}?ref=${encodeURIComponent(tagName)}`, {
    headers: getGitHubHeaders(),
    cache: "no-store",
    signal: AbortSignal.timeout(8_000),
  });
  if (listingResponse.status === 404) return undefined;
  if (!listingResponse.ok) throw new Error(`GitHub release notes returned ${listingResponse.status}`);
  const entries = await listingResponse.json() as Array<{ name?: string; type?: string }>;
  if (!Array.isArray(entries)) return undefined;
  const present = new Set(entries.filter((entry) => entry.type === "file" && typeof entry.name === "string").map((entry) => entry.name!));
  const ordered = RELEASE_NOTE_PARTS.filter((part) => present.has(part.file));
  if (!ordered.length) return undefined;
  const rawParts = await Promise.all(ordered.map(async (part) => {
    const partResponse = await fetch(`https://api.github.com/repos/${getReleaseRepo()}/contents/docs/releases/${version}/${part.file}?ref=${encodeURIComponent(tagName)}`, {
      headers: getGitHubHeaders({ Accept: "application/vnd.github.raw+json" }),
      cache: "no-store",
      signal: AbortSignal.timeout(8_000),
    });
    if (!partResponse.ok) throw new Error(`GitHub release notes returned ${partResponse.status}`);
    return { part, text: (await partResponse.text()).replace(/\r\n/gu, "\n") };
  }));
  let totalBytes = 0;
  const sections: string[] = [];
  for (const { part, text } of rawParts) {
    totalBytes += new TextEncoder().encode(text).length;
    if (totalBytes > 32_768) return undefined;
    const body = text.trim();
    if (!body || /^#\s+/u.test(body) || /<!--\s*xmatrix-release-/u.test(text)) return undefined;
    sections.push(part.heading && !/^##\s+/u.test(body) ? `## ${part.heading}\n\n${body}` : body);
  }
  const notes = sections.join("\n\n");
  return notes ? { notes, tagName } : undefined;
}

/**
 * Read only the exact published train (preferring the latest published wave for
 * multi-wave stable versions); never substitute a different release version.
 */
export async function fetchPublishedReleaseNotes(version: string): Promise<PublishedReleaseNotesEntry | undefined> {
  if (!releaseNotesPath(version)) return undefined;
  const primaryTag = `xmatrix-v${version}`;
  const isStable = !version.includes("-");
  const primaryPromise = fetchPublishedReleaseNotesByTag(primaryTag).then(
    (value) => ({ ok: true as const, value }),
    (error: unknown) => ({ ok: false as const, error })
  );
  if (isStable) {
    const waveTags = await fetchStableWaveTags(version).catch(() => [] as string[]);
    for (const waveTag of waveTags) {
      try {
        const waveResult = await fetchPublishedReleaseNotesByTag(waveTag);
        if (waveResult.kind === "ok") return waveResult.entry;
      } catch {
        // Fall through to lower waves or the primary wave-1 release.
      }
    }
  }
  const primary = await primaryPromise;
  if (!primary.ok) throw primary.error;
  if (primary.value.kind === "ok") return primary.value.entry;
  if (primary.value.kind === "not_found" && isStable) {
    return fetchAuthoredReleaseNotesFromTag(version, primaryTag);
  }
  return undefined;
}

function compareReleaseVersions(left: string, right: string) {
  const parsedLeft = parseReleaseVersion(left);
  const parsedRight = parseReleaseVersion(right);
  if (!parsedLeft || !parsedRight) return left.localeCompare(right);

  const length = Math.max(parsedLeft.parts.length, parsedRight.parts.length);
  for (let index = 0; index < length; index += 1) {
    const leftPart = parsedLeft.parts[index] || 0;
    const rightPart = parsedRight.parts[index] || 0;
    if (leftPart !== rightPart) return leftPart - rightPart;
  }

  if (parsedLeft.prerelease && !parsedRight.prerelease) return -1;
  if (!parsedLeft.prerelease && parsedRight.prerelease) return 1;
  // SemVer identifiers: beta.10 follows beta.2.
  const leftIds = (parsedLeft.prerelease || "").split(".");
  const rightIds = (parsedRight.prerelease || "").split(".");
  for (let index = 0; index < Math.min(leftIds.length, rightIds.length); index += 1) {
    const leftId = leftIds[index] ?? "";
    const rightId = rightIds[index] ?? "";
    if (leftId === rightId) continue;
    const leftNumeric = /^\d+$/.test(leftId);
    const rightNumeric = /^\d+$/.test(rightId);
    if (leftNumeric && rightNumeric) return Number(leftId) - Number(rightId);
    if (leftNumeric !== rightNumeric) return leftNumeric ? -1 : 1;
    return leftId < rightId ? -1 : 1;
  }
  return leftIds.length - rightIds.length;
}

function findReleaseAsset(release: GitHubRelease, assetName: string) {
  return release.assets.find((asset) => asset.name === assetName);
}

export function findAndroidReleaseAssetByAlias(release: GitHubRelease, assetName: string) {
  return findAndroidReleaseAssetByAliasImpl(release, assetName) as GitHubReleaseAsset | undefined;
}

export function findDesktopReleaseAssetByAlias(release: GitHubRelease, assetName: string) {
  return findDesktopReleaseAssetByAliasImpl(release, assetName) as GitHubReleaseAsset | undefined;
}

export function fetchLatestCompleteDesktopMacGitHubRelease() {
  return fetchLatestPublishedGitHubReleaseByTagPrefix("desktop-v", hasCompleteDesktopMacReleaseAssets);
}

export function fetchLatestCompleteDesktopWindowsGitHubRelease() {
  return fetchLatestPublishedGitHubReleaseByTagPrefix("desktop-v", hasCompleteDesktopWindowsReleaseAssets);
}

export function fetchLatestStableCliRelease() {
  return fetchLatestStableRelease("cli", () => fetchLatestPublishedGitHubReleaseByTagPrefix("cli-v"));
}

export function fetchLatestStableAndroidRelease() {
  return fetchLatestStableRelease("android", () => fetchLatestPublishedGitHubReleaseByTagPrefix("android-v"));
}

export function fetchLatestStableDesktopMacRelease() {
  return fetchLatestStableRelease("desktop", fetchLatestCompleteDesktopMacGitHubRelease);
}

export function fetchLatestStableDesktopWindowsRelease() {
  return fetchLatestStableRelease("desktop", fetchLatestCompleteDesktopWindowsGitHubRelease);
}

export function hasCompleteDesktopMacReleaseAssets(release: GitHubRelease) {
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

export function hasCompleteDesktopWindowsReleaseAssets(release: GitHubRelease) {
  const version = release.tag_name.slice("desktop-v".length);
  if (!version) return false;

  return hasReleaseAssets(release, [`xMatrix-${version}-x64.exe`, `xMatrix-${version}-x64.exe.blockmap`, "latest.yml"]);
}

function hasReleaseAssets(release: GitHubRelease, expectedAssets: string[]) {
  const assetNames = new Set(release.assets.map((asset) => asset.name));
  return expectedAssets.every((assetName) => assetNames.has(assetName));
}

export async function releaseManifestResponse(
  request: Request,
  resolveReleaseOrTagPrefix: string | ReleaseResolver,
  downloadBasePath: string,
  unavailableMessage: string
) {
  try {
    const release =
      typeof resolveReleaseOrTagPrefix === "string"
        ? await resolveStableTagPrefix(resolveReleaseOrTagPrefix)
        : await resolveReleaseOrTagPrefix();
    return NextResponse.json(getLatestReleaseManifest(release, new URL(request.url).origin, downloadBasePath), {
      headers: noStoreHeaders(),
    });
  } catch {
    return releaseErrorResponse(unavailableMessage);
  }
}

export async function releaseRedirectResponse(
  request: Request,
  context: ReleaseAssetRouteContext,
  resolveRelease: ReleaseResolver,
  unavailableMessage: string,
  findAlias?: ReleaseAssetAlias
) {
  return releaseAssetResponse(request, context, resolveRelease, unavailableMessage, findAlias, "redirect");
}

/** Redirects to a desktop channel's asset, answering the `latest-*` aliases the updater asks for. */
export async function desktopChannelRedirectResponse(
  request: Request,
  context: ReleaseAssetRouteContext,
  channel: ReleaseChannel,
  resolveRelease: ReleaseResolver
) {
  return releaseRedirectResponse(
    request,
    context,
    resolveRelease,
    `xMatrix desktop ${channel} release download is unavailable right now.`,
    findDesktopReleaseAssetByAlias
  );
}

export async function releaseProxyResponse(
  request: Request,
  context: ReleaseAssetRouteContext,
  resolveRelease: ReleaseResolver,
  unavailableMessage: string,
  findAlias?: ReleaseAssetAlias
) {
  return releaseAssetResponse(request, context, resolveRelease, unavailableMessage, findAlias, "proxy");
}

function releaseAssetResponse(
  request: Request,
  context: ReleaseAssetRouteContext,
  resolveRelease: ReleaseResolver,
  unavailableMessage: string,
  findAlias: ReleaseAssetAlias | undefined,
  githubMode: "redirect" | "proxy"
) {
  return withReleaseAsset(context, resolveRelease, unavailableMessage, findAlias, async (asset) => {
    if (asset.r2Key) return fetchR2ReleaseAsset(asset, request);
    if (githubMode === "redirect") {
      const downloadUrl = await getGitHubReleaseAssetDownloadUrl(asset);
      return NextResponse.redirect(downloadUrl, { status: 302, headers: noStoreHeaders() });
    }
    const response = await fetchGitHubReleaseAsset(asset, request.headers.get("range"));
    const headers = new Headers({
      ...noStoreHeaders(),
      "content-disposition": `attachment; filename="${asset.name}"`,
      "content-type": response.headers.get("content-type") || asset.content_type || "application/octet-stream",
    });
    const encoding = response.headers.get("content-encoding")?.trim().toLowerCase();
    if (!encoding || encoding === "identity") {
      copyHeader(response.headers, headers, "content-length");
    }
    copyHeader(response.headers, headers, "content-encoding");
    copyHeader(response.headers, headers, "accept-ranges");
    copyHeader(response.headers, headers, "content-range");
    return new Response(request.method === "HEAD" ? null : response.body, { status: response.status, headers });
  });
}

async function resolveStableTagPrefix(tagPrefix: string) {
  if (tagPrefix === "cli-v") return fetchLatestStableCliRelease();
  if (tagPrefix === "desktop-v") return fetchLatestStableDesktopMacRelease();
  if (tagPrefix === "android-v") return fetchLatestStableAndroidRelease();
  return fetchLatestPublishedGitHubReleaseByTagPrefix(tagPrefix);
}

export function parseReleaseAssetRange(value: string | null, size: number) {
  return parseReleaseAssetRangeImpl(value, size);
}

async function fetchR2ReleaseAsset(asset: GitHubReleaseAsset, request: Request) {
  const bucket = getReleaseBucket();
  if (!bucket || !asset.r2Key) throw new Error("R2 release asset binding is unavailable");
  const range = parseReleaseAssetRange(request.headers.get("range"), asset.size);
  const object = await bucket.get(asset.r2Key, range ? { range } : undefined);
  if (!object) throw new Error(`R2 release asset is missing: ${asset.r2Key}`);
  const headers = new Headers();
  object.writeHttpMetadata(headers);
  headers.set("accept-ranges", "bytes");
  headers.set("cache-control", "no-store");
  headers.set("content-disposition", `attachment; filename="${asset.name}"`);
  headers.set("content-length", String(range?.length ?? asset.size));
  headers.set("content-type", asset.content_type || "application/octet-stream");
  headers.set("etag", object.httpEtag);
  if (range) {
    headers.set("content-range", `bytes ${range.offset}-${range.offset + range.length - 1}/${asset.size}`);
  }
  return new Response(request.method === "HEAD" ? null : object.body, { status: range ? 206 : 200, headers });
}

async function withReleaseAsset(
  context: ReleaseAssetRouteContext,
  resolveRelease: ReleaseResolver,
  unavailableMessage: string,
  findAlias: ReleaseAssetAlias | undefined,
  handleAsset: (asset: GitHubReleaseAsset) => Promise<Response>
) {
  try {
    const { asset, assetName } = await resolveRouteAsset(context, resolveRelease, findAlias);
    if (!asset) return releaseErrorResponse(`Release asset not found: ${assetName}`, 404);
    return await handleAsset(asset);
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

async function fetchGitHubReleaseAsset(asset: GitHubReleaseAsset, range?: string | null) {
  const response = await fetch(asset.url, {
    headers: getGitHubHeaders({
      Accept: "application/octet-stream",
      "Accept-Encoding": "identity",
      ...(range ? { Range: range } : {}),
    }),
    cache: "no-store",
  });

  if (!response.ok || !response.body) {
    throw new Error(`GitHub release asset download returned ${response.status}`);
  }

  return response;
}

async function getGitHubReleaseAssetDownloadUrl(asset: GitHubReleaseAsset) {
  const response = await fetch(asset.url, {
    method: "HEAD",
    headers: getGitHubHeaders({
      Accept: "application/octet-stream",
    }),
    redirect: "manual",
    cache: "no-store",
  });

  const location = response.headers.get("location");
  if (!isRedirectStatus(response.status) || !location) {
    throw new Error(`GitHub release asset redirect returned ${response.status}`);
  }

  return location;
}

function isRedirectStatus(status: number) {
  return status === 301 || status === 302 || status === 303 || status === 307 || status === 308;
}

async function resolveRouteAsset(
  context: ReleaseAssetRouteContext,
  resolveRelease: ReleaseResolver,
  findAlias?: ReleaseAssetAlias
) {
  const { asset: assetName } = await context.params;
  const release = await resolveRelease();
  return {
    asset: findReleaseAsset(release, assetName) || findAlias?.(release, assetName),
    assetName,
  };
}

function copyHeader(from: Headers, to: Headers, name: string) {
  const value = from.get(name);
  if (value) to.set(name, value);
}

function noStoreHeaders() {
  return { "cache-control": "no-store" };
}

function releaseErrorResponse(error: string, status = 503) {
  return NextResponse.json({ error }, { status, headers: noStoreHeaders() });
}
