import type { Env } from "./types";

/**
 * Phase 2 feature flag for `data.block_revisions` recording and history/undo
 * REPL commands (design page `bdc4bf6c` §2.5 / §6).
 *
 * - Explicit `"true"` enables in any environment.
 * - Explicit `"false"` disables immediately in any environment (zero writes to
 *   `data.block_revisions`, main message path unaffected).
 * - Unset: enabled by default on beta releases (`XMATRIX_RELEASE_CHANNEL === "beta"`),
 *   disabled by default on stable/production releases.
 */
export function isBlockRevisionsEnabled(
  env: Pick<Env, "BLOCK_REVISIONS_ENABLED" | "XMATRIX_RELEASE_CHANNEL">,
): boolean {
  const explicit = env.BLOCK_REVISIONS_ENABLED?.trim().toLowerCase();
  if (explicit === "true") return true;
  if (explicit === "false") return false;
  return env.XMATRIX_RELEASE_CHANNEL?.trim().toLowerCase() === "beta";
}
