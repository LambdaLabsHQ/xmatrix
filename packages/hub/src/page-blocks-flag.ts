import type { PageRepositoryOptions } from "@xmatrix/db";
import { parseSpaceAllowlist } from "./block-revision-flag";
import { platformAdminSpaceId } from "./admin-platform-access";
import type { Env } from "./types";

type PageBlocksFlagEnv = Pick<
  Env,
  "PAGE_BLOCKS_ENABLED" | "PAGE_BLOCKS_SPACE_IDS" | "PAGE_BLOCKS_MIRROR_REVISIONS"
>;

/**
 * Phase 3b feature flag for Page unified block storage (`storage_mode = 'blocks'`,
 * design page `bdc4bf6c` §3).
 *
 * Precedence:
 *   1. `PAGE_BLOCKS_ENABLED === "false"` -> always OFF (kill-switch; highest priority).
 *   2. `PAGE_BLOCKS_ENABLED === "true"` -> always ON for every Space.
 *   3. Otherwise -> default OFF, even on `-beta.N` builds (beta and production
 *      share one Hub); enabled only when `spaceId` is explicitly listed in
 *      `PAGE_BLOCKS_SPACE_IDS`.
 */
export function isPageBlocksEnabled(env: PageBlocksFlagEnv, spaceId?: string): boolean {
  const explicit = env.PAGE_BLOCKS_ENABLED?.trim().toLowerCase();
  if (explicit === "false") return false;
  if (explicit === "true") return true;
  if (typeof spaceId !== "string" || !spaceId.trim()) return false;
  return parseSpaceAllowlist(env.PAGE_BLOCKS_SPACE_IDS).has(spaceId.trim());
}

/**
 * Phase 3b rollback mirror switch: defaults ON (`true`) so `storage_mode = 'blocks'`
 * writes also mirror full Markdown bodies into `data.page_revisions` for instant
 * rollback. Set `PAGE_BLOCKS_MIRROR_REVISIONS="false"` to stop mirroring bodies.
 */
export function shouldMirrorPageRevisions(env: PageBlocksFlagEnv): boolean {
  return env.PAGE_BLOCKS_MIRROR_REVISIONS?.trim().toLowerCase() !== "false";
}

/** Standard Hub options for `PostgresPageRepository` with Phase 3b flags wired. */
export function pageRepositoryOptions(env: Env): PageRepositoryOptions {
  return {
    creditsWaivedSpaceId: platformAdminSpaceId(env),
    isBlockStorageEnabled: (spaceId) => isPageBlocksEnabled(env, spaceId),
    mirrorPageRevisions: shouldMirrorPageRevisions(env),
  };
}
