import * as rlm from "#mbt/relay_and_lib_models";
import { publishedReleaseNotes, releaseNotesPath, type ReleaseChannel } from "@xmatrix/protocol";
import { getWorkerEnv } from "./worker-request-context";
import {
  isStableVersionedDesktopAsset,
  releaseFromR2ChannelPointer as releaseFromR2ChannelPointerImpl,
  releaseVersionFromTag,
  resolveCachedR2ChannelRelease,
} from "../../release-download.mjs";

export { isStableVersionedDesktopAsset, releaseVersionFromTag };

type GitHubReleaseAsset = { name: string; url: string; size: number; content_type: string; r2Key?: string; sha256?: string };
type GitHubRelease = { tag_name: string; draft?: boolean; prerelease?: boolean; assets: GitHubReleaseAsset[]; commitSha?: string; runId?: string; publishedAt?: string };
type ReleaseResolver = () => Promise<GitHubRelease>;
type ReleasePredicate = (release: GitHubRelease) => boolean;
type ReleaseComponent = "cli" | "desktop" | "android";
type ReleaseBucket = { get(key: string, options?: { range?: { offset: number; length: number } }): Promise<{ body: ReadableStream; size: number; httpEtag: string; writeHttpMetadata(headers: Headers): void } | null> };
type R2ChannelPointer = {
  schemaVersion: number; component: string; channel: string; releaseTag: string; prefix: string;
  files: Array<{ name: string; key: string; size: number; contentType: string; sha256: string }>;
  commitSha?: string; runId?: string; publishedAt?: string;
};
export type PublishedReleaseNotesEntry = { notes: string; tagName: string };
type TagReleaseNotesResult = { kind: "ok"; entry: PublishedReleaseNotesEntry } | { kind: "not_found" } | { kind: "empty" };

const DEFAULT_RELEASE_REPO = "LambdaLabsHQ/xmatrix";

function getRuntimeEnv(name: string) {
  const v = getWorkerEnv()?.[name];
  return typeof v === "string" && v.length > 0 ? v : process.env[name];
}
const getReleaseRepo = () => getRuntimeEnv("XMATRIX_RELEASE_REPO") || DEFAULT_RELEASE_REPO;

function getGitHubHeaders(extraHeaders?: Record<string, string>) {
  const token = getRuntimeEnv("GITHUB_TOKEN")?.trim();
  return {
    Accept: "application/vnd.github+json", "User-Agent": "xmatrix-web", "X-GitHub-Api-Version": "2022-11-28",
    ...(token ? { Authorization: `Bearer ${token}` } : {}), ...extraHeaders,
  };
}

async function fetchGitHubReleaseJson<T>(url: string): Promise<T> {
  const response = await fetch(url, { headers: getGitHubHeaders(), cache: "no-store" });
  if (!response.ok) throw new Error(`GitHub releases API returned ${response.status}`);
  return (await response.json()) as T;
}

/** @testonly */
export function releaseFromR2ChannelPointer(pointer: R2ChannelPointer, component: ReleaseComponent, channel: ReleaseChannel = "stable"): GitHubRelease {
  return releaseFromR2ChannelPointerImpl(pointer, component, channel);
}

async function fetchR2ChannelRelease(component: ReleaseComponent, channel: ReleaseChannel) {
  const bucket = getWorkerEnv()?.RELEASE_ASSETS as ReleaseBucket | undefined;
  if (!bucket || typeof bucket.get !== "function") throw new Error("R2 release binding is unavailable");
  const resolved = await resolveCachedR2ChannelRelease(bucket, component, channel);
  if (!resolved) throw new Error(`No R2 ${channel} release exists for ${component}`);
  return resolved.release as GitHubRelease;
}

export const fetchDevRelease = (component: ReleaseComponent) => fetchR2ChannelRelease(component, "dev");

async function fetchLatestStableRelease(component: ReleaseComponent, githubFallback: ReleaseResolver) {
  try { return await fetchR2ChannelRelease(component, "stable"); } catch { return githubFallback(); }
}

export async function fetchLatestPublishedGitHubReleaseByTagPrefix(tagPrefix: string, isEligibleRelease: ReleasePredicate = () => true) {
  const releases = await fetchGitHubReleaseJson<GitHubRelease[]>(`https://api.github.com/repos/${getReleaseRepo()}/releases?per_page=100`);
  const release = selectLatestPublishedGitHubReleaseByTagPrefix(releases, tagPrefix, isEligibleRelease);
  if (!release) throw new Error(`No published GitHub release found for ${tagPrefix}`);
  return release;
}

export function selectLatestPublishedGitHubReleaseByTagPrefix(releases: GitHubRelease[], tagPrefix: string, isEligibleRelease: ReleasePredicate = () => true) {
  const idx = rlm.arSelectLatestPublishedReleaseIndex(
    releases.map((r) => r.tag_name), releases.map((r) => Boolean(r.draft)),
    releases.map((r) => Boolean(r.prerelease)), releases.map((r) => isEligibleRelease(r)), tagPrefix,
  );
  return idx >= 0 ? releases[idx] : undefined;
}

async function fetchStableWaveTags(version: string): Promise<string[]> {
  const response = await fetch(
    `https://api.github.com/repos/${getReleaseRepo()}/git/matching-refs/tags/${encodeURIComponent(`xmatrix-v${version}+wave.`)}`,
    { headers: getGitHubHeaders(), cache: "no-store", signal: AbortSignal.timeout(8_000) },
  );
  if (!response.ok) return [];
  const refs = (await response.json()) as Array<{ ref?: string }>;
  return Array.isArray(refs) ? rlm.arSortStableWaveTags(version, refs.map((e) => (typeof e?.ref === "string" ? e.ref : ""))) : [];
}

async function fetchPublishedReleaseNotesByTag(tagName: string): Promise<TagReleaseNotesResult> {
  const response = await fetch(
    `https://api.github.com/repos/${getReleaseRepo()}/releases/tags/${encodeURIComponent(tagName)}`,
    { headers: getGitHubHeaders(), cache: "no-store", signal: AbortSignal.timeout(8_000) },
  );
  if (response.status === 404) return { kind: "not_found" };
  if (!response.ok) throw new Error(`GitHub release notes returned ${response.status}`);
  const release = (await response.json()) as { tag_name?: string; draft?: boolean; body?: string };
  if (release.tag_name !== tagName || release.draft) return { kind: "empty" };
  const notes = publishedReleaseNotes(release.body);
  return notes ? { kind: "ok", entry: { notes, tagName } } : { kind: "empty" };
}

async function fetchAuthoredReleaseNotesFromTag(version: string, tagName: string): Promise<PublishedReleaseNotesEntry | undefined> {
  const repo = getReleaseRepo();
  const ref = encodeURIComponent(tagName);
  const listing = await fetch(`https://api.github.com/repos/${repo}/contents/docs/releases/${version}?ref=${ref}`, {
    headers: getGitHubHeaders(), cache: "no-store", signal: AbortSignal.timeout(8_000),
  });
  if (listing.status === 404) return undefined;
  if (!listing.ok) throw new Error(`GitHub release notes returned ${listing.status}`);
  const entries = (await listing.json()) as Array<{ name?: string; type?: string }>;
  if (!Array.isArray(entries)) return undefined;
  const ordered = rlm.arOrderedReleaseNoteFiles(entries.filter((e) => e.type === "file" && typeof e.name === "string").map((e) => e.name!));
  if (!ordered.length) return undefined;
  const texts = await Promise.all(ordered.map(async (file) => {
    const res = await fetch(`https://api.github.com/repos/${repo}/contents/docs/releases/${version}/${file}?ref=${ref}`, {
      headers: getGitHubHeaders({ Accept: "application/vnd.github.raw+json" }), cache: "no-store", signal: AbortSignal.timeout(8_000),
    });
    if (!res.ok) throw new Error(`GitHub release notes returned ${res.status}`);
    return res.text();
  }));
  const notes = rlm.arAssembleAuthoredReleaseNotes(ordered, texts);
  return notes ? { notes, tagName } : undefined;
}

export async function fetchPublishedReleaseNotes(version: string): Promise<PublishedReleaseNotesEntry | undefined> {
  if (!releaseNotesPath(version)) return undefined;
  const primaryTag = `xmatrix-v${version}`;
  const isStable = !version.includes("-");
  const primaryPromise = fetchPublishedReleaseNotesByTag(primaryTag).then(
    (value) => ({ ok: true as const, value }), (error: unknown) => ({ ok: false as const, error }),
  );
  if (isStable) {
    for (const waveTag of await fetchStableWaveTags(version).catch(() => [] as string[])) {
      try { const res = await fetchPublishedReleaseNotesByTag(waveTag); if (res.kind === "ok") return res.entry; }
      catch { /* Fall through to lower waves or primary wave-1 release. */ }
    }
  }
  const primary = await primaryPromise;
  if (!primary.ok) throw primary.error;
  if (primary.value.kind === "ok") return primary.value.entry;
  return primary.value.kind === "not_found" && isStable ? fetchAuthoredReleaseNotesFromTag(version, primaryTag) : undefined;
}

export const fetchLatestCompleteDesktopMacGitHubRelease = () => fetchLatestPublishedGitHubReleaseByTagPrefix("desktop-v", hasCompleteDesktopMacReleaseAssets);
export const fetchLatestStableCliRelease = () => fetchLatestStableRelease("cli", () => fetchLatestPublishedGitHubReleaseByTagPrefix("cli-v"));
export const fetchLatestStableAndroidRelease = () => fetchLatestStableRelease("android", () => fetchLatestPublishedGitHubReleaseByTagPrefix("android-v"));
export const fetchLatestStableDesktopMacRelease = () => fetchLatestStableRelease("desktop", fetchLatestCompleteDesktopMacGitHubRelease);
export const hasCompleteDesktopMacReleaseAssets = (release: GitHubRelease) =>
  rlm.arHasCompleteDesktopMacAssets(release.tag_name, release.assets.map((a) => a.name));
