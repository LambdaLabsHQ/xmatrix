import wireContractsJson from "./wire-contracts.json" with { type: "json" };

export const WIRE_CONTRACTS = wireContractsJson;

/** Query keys preserved across browser -> native shell OAuth connect returns (Web, Desktop, iOS, Android). */
export const CONNECT_RETURN_KEYS: readonly string[] = Object.freeze([...wireContractsJson.connectReturnKeys]);

export type ReleaseChannel = "dev" | "stable";

/**
 * Classifies a semver string into its release channel (`"dev"` for prereleases
 * containing `-` before any `+build` metadata, `"stable"` otherwise).
 * Single SSOT shared by Desktop updater, Web updater recovery, and release tooling.
 */
export function parseReleaseChannel(version?: string | null): ReleaseChannel {
  return (version?.split("+", 1)[0] ?? "").includes("-") ? "dev" : "stable";
}

// Unified version token extractor matching packages/protocol/src/agent-presets.json.
const PROBE_VERSION_TOKEN = /\bv?(\d+(?:\.\d+){1,3}(?:[-+][0-9A-Za-z.-]+)?)\b/u;

/** Extracts a bounded semver-like version token from CLI `--version` output without leaking stdout/stderr. */
export function extractProbeVersionToken(output: string): string | undefined {
  const match = PROBE_VERSION_TOKEN.exec(output);
  const version = match?.[1];
  if (!version || version.length > 64) return undefined;
  return version;
}
