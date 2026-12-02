import type { Env } from "./types";

type BlockRevisionFlagEnv = Pick<
  Env,
  "BLOCK_REVISIONS_ENABLED" | "BLOCK_REVISIONS_SPACE_IDS" | "XMATRIX_RELEASE_CHANNEL"
>;

export function parseSpaceAllowlist(raw: string | undefined): Set<string> {
  if (typeof raw !== "string" || !raw.trim()) return new Set();
  return new Set(
    raw
      .split(/[\s,]+/u)
      .map((entry) => entry.trim())
      .filter(Boolean),
  );
}

export function evaluateSpaceFeatureFlag(
  enabledRaw: string | undefined,
  allowlistRaw: string | undefined,
  spaceId?: string,
): boolean {
  const explicit = enabledRaw?.trim().toLowerCase();
  if (explicit === "false") return false;
  if (explicit === "true") return true;
  const trimmedSpaceId = typeof spaceId === "string" ? spaceId.trim() : "";
  return trimmedSpaceId.length > 0 && parseSpaceAllowlist(allowlistRaw).has(trimmedSpaceId);
}

export function maySpaceFeatureFlagBeEnabled(
  enabledRaw: string | undefined,
  allowlistRaw: string | undefined,
): boolean {
  switch (enabledRaw?.trim().toLowerCase()) {
    case "false": return false;
    case "true": return true;
    default: return parseSpaceAllowlist(allowlistRaw).size > 0;
  }
}

/**
 * Coarse pre-lookup gate: returns `false` when `data.block_revisions` cannot
 * possibly be enabled for any Space (explicit kill-switch `"false"`, or unset
 * with an empty `BLOCK_REVISIONS_SPACE_IDS` allowlist).
 */
export function mayBlockRevisionsBeEnabled(env: BlockRevisionFlagEnv): boolean {
  return maySpaceFeatureFlagBeEnabled(env.BLOCK_REVISIONS_ENABLED, env.BLOCK_REVISIONS_SPACE_IDS);
}

/**
 * Phase 2 feature flag for `data.block_revisions` recording and history/undo
 * REPL commands (design page `bdc4bf6c` §2.5 / §6).
 *
 * Precedence:
 *   1. `BLOCK_REVISIONS_ENABLED === "false"` -> always OFF (kill-switch; highest priority).
 *   2. `BLOCK_REVISIONS_ENABLED === "true"` -> always ON for every Space.
 *   3. Otherwise -> default OFF, even on `-beta.N` builds (`XMATRIX_RELEASE_CHANNEL`
 *      never turns this on globally because beta and production share one Hub);
 *      enabled only when `spaceId` is explicitly listed in `BLOCK_REVISIONS_SPACE_IDS`.
 */
export function isBlockRevisionsEnabled(
  env: BlockRevisionFlagEnv,
  spaceId?: string,
): boolean {
  return evaluateSpaceFeatureFlag(env.BLOCK_REVISIONS_ENABLED, env.BLOCK_REVISIONS_SPACE_IDS, spaceId);
}
