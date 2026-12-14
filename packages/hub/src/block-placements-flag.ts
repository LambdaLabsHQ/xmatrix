import { evaluateSpaceFeatureFlag, maySpaceFeatureFlagBeEnabled } from "./block-revision-flag";
import type { Env } from "./types";

export type BlockPlacementsFlagEnv = Pick<
  Env,
  "BLOCK_PLACEMENTS_ENABLED" | "BLOCK_PLACEMENTS_SPACE_IDS"
>;

/**
 * Coarse pre-lookup gate: returns `false` when Phase 4 cross-container block
 * placements cannot possibly be enabled for any Space.
 */
export function mayBlockPlacementsBeEnabled(env: BlockPlacementsFlagEnv): boolean {
  return maySpaceFeatureFlagBeEnabled(env.BLOCK_PLACEMENTS_ENABLED, env.BLOCK_PLACEMENTS_SPACE_IDS);
}

/**
 * Phase 4 feature flag for cross-container block placements (`place`, `unplace`,
 * `transfer_home`, and non-home `block_updated` view fan-out; design `bdc4bf6c`
 * §2.2 / §3 / §4 Risk 2).
 *
 * Precedence:
 *   1. `BLOCK_PLACEMENTS_ENABLED === "false"` -> always OFF (kill-switch).
 *   2. `BLOCK_PLACEMENTS_ENABLED === "true"` -> always ON for every Space.
 *   3. Otherwise -> default OFF; enabled only for Spaces listed in
 *      `BLOCK_PLACEMENTS_SPACE_IDS`.
 */
export function isBlockPlacementsEnabled(
  env: BlockPlacementsFlagEnv,
  spaceId?: string,
): boolean {
  return evaluateSpaceFeatureFlag(env.BLOCK_PLACEMENTS_ENABLED, env.BLOCK_PLACEMENTS_SPACE_IDS, spaceId);
}
