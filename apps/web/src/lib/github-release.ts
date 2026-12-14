import { publishedReleaseNotes, releaseNotesPath } from "@xmatrix/protocol";
import { getWorkerEnv } from "./worker-request-context";
import {
  isPrereleaseVersion,
  isStableVersionedDesktopAsset,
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

type ReleaseResolver = () => Promise<GitHubRelease>;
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

  return process.env[name];
}

function getReleaseBucket() {
  const workerBucket = getWorkerEnv()?.RELEASE_ASSETS as ReleaseBucket | undefined;
  if (workerBucket && typeof workerBucket.get === "function") return workerBucket;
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

export function fetchLatestCompleteDesktopMacGitHubRelease() {
  return fetchLatestPublishedGitHubReleaseByTagPrefix("desktop-v", hasCompleteDesktopMacReleaseAssets);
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

function hasReleaseAssets(release: GitHubRelease, expectedAssets: string[]) {
  const assetNames = new Set(release.assets.map((asset) => asset.name));
  return expectedAssets.every((assetName) => assetNames.has(assetName));
}
