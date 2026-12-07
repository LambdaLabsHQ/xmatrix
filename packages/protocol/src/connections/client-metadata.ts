import { parseClientVersion } from "../client-compatibility.js";

/**
 * Privacy-safe coarse client platform enumeration.
 *
 * Connection handshakes normalize raw OS / browser platform strings (such as
 * `navigator.platform` or OS patch descriptors) into one of these 5 values and
 * drop everything else so connections never carry hardware models or browser
 * fingerprints. This metadata stays strictly ephemeral on the active socket
 * session, is never persisted as a user profile, and is never broadcast to
 * unrelated Channel peers.
 */
export const CLIENT_PLATFORMS = ["macos", "windows", "linux", "ios", "android"] as const;
export type ClientPlatform = (typeof CLIENT_PLATFORMS)[number];

/**
 * Coarse release track carried on connection handshakes so Hub, Web/App, and
 * CLI/Agent sessions can align `stable` vs `beta` vs `dev` behavior without
 * collecting device-identifying telemetry.
 */
export const CLIENT_RELEASE_CHANNELS = ["stable", "beta", "dev"] as const;
export type ClientReleaseChannel = (typeof CLIENT_RELEASE_CHANNELS)[number];

/** Human client supports character-exact `working_presence` spans (`charOffset`/`charEnd`). */
export const HUMAN_CLIENT_WORKING_PRESENCE_CHAR_SPAN = "working_presence_char_span_v1";

/** Hub capability: accepts and fans out character-exact `working_presence` spans. */
export const HUB_CAPABILITY_WORKING_PRESENCE_CHAR_SPAN_V1 = "working_presence_char_span_v1";

/** Hub capability: serves blockless continuous Channel document read/patch/cursor routes. */
export const HUB_CAPABILITY_CHANNEL_DOCUMENT_V1 = "channel_document_v1";

/** Hub capability: streams `channel_open_bundle` sidecar data on `user_focus_channel` and serves `POST /api/channels/open`. */
export const HUB_CAPABILITY_CHANNEL_OPEN_BUNDLE_V1 = "channel_open_bundle_v1";

const CLIENT_PLATFORM_SET = new Set<string>(CLIENT_PLATFORMS);
const CLIENT_RELEASE_CHANNEL_SET = new Set<string>(CLIENT_RELEASE_CHANNELS);

/**
 * Normalize a raw OS or browser platform hint into one of the 5 coarse
 * privacy-safe `ClientPlatform` values, or `undefined` if unrecognized.
 */
export function normalizeClientPlatform(raw: unknown): ClientPlatform | undefined {
  if (typeof raw !== "string") return undefined;
  const cleaned = raw.trim().toLowerCase();
  if (!cleaned || cleaned.length > 64) return undefined;
  if (CLIENT_PLATFORM_SET.has(cleaned)) return cleaned as ClientPlatform;
  if (cleaned === "darwin" || cleaned === "mac" || cleaned === "macintel" || cleaned === "macarm64" ||
      cleaned === "macppc" || cleaned === "mac68k" || cleaned === "osx" || cleaned === "mac os" ||
      cleaned === "mac os x") {
    return "macos";
  }
  if (cleaned === "win32" || cleaned === "win64" || cleaned === "win" || cleaned === "windows nt") {
    return "windows";
  }
  if (cleaned === "iphone" || cleaned === "ipad" || cleaned === "ipod" || cleaned === "ipados") {
    return "ios";
  }
  if (cleaned.startsWith("linux") || cleaned === "freebsd" || cleaned === "openbsd") {
    return "linux";
  }
  if (cleaned.startsWith("android")) return "android";
  if (cleaned.startsWith("windows") || cleaned.startsWith("win32") || cleaned.startsWith("win64")) {
    return "windows";
  }
  if (cleaned.startsWith("mac") || cleaned.startsWith("darwin")) return "macos";
  if (cleaned.startsWith("ios")) return "ios";
  return undefined;
}

/**
 * Validate an explicit `ClientReleaseChannel` value, or derive one from a
 * semantic version string (e.g. `4.16.1-beta.339` -> `"beta"`, `4.16.1` -> `"stable"`,
 * `0.0.0` / `-dev` / `-alpha` -> `"dev"`).
 */
export function inferClientReleaseChannel(
  version?: unknown,
  explicit?: unknown,
): ClientReleaseChannel | undefined {
  if (typeof explicit === "string") {
    const normalized = explicit.trim().toLowerCase();
    if (CLIENT_RELEASE_CHANNEL_SET.has(normalized)) {
      return normalized as ClientReleaseChannel;
    }
  }
  const parsed = parseClientVersion(version);
  if (!parsed) return undefined;
  const [major, minor, patch] = parsed.core;
  if (major === 0n && minor === 0n && patch === 0n) return "dev";
  if (parsed.prerelease.length === 0) return "stable";
  const firstTag = parsed.prerelease[0]?.toLowerCase() ?? "";
  if (firstTag === "beta" || firstTag.startsWith("beta") || firstTag === "rc" || firstTag.startsWith("rc")) {
    return "beta";
  }
  return "dev";
}

/**
 * Normalize a Hub release tag or semver string (e.g. `xmatrix-v4.16.1-beta.343`
 * or `4.16.1`) into a clean canonical semver string, or `undefined` if invalid.
 */
export function normalizeReleaseVersion(raw: unknown): string | undefined {
  if (typeof raw !== "string") return undefined;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 80) return undefined;
  const stripped = trimmed.replace(/^(?:xmatrix-)?v/iu, "");
  return parseClientVersion(stripped) ? stripped : undefined;
}
