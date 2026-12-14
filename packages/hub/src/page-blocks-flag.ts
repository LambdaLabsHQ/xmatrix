import type { PageRepositoryOptions } from "@xmatrix/db";
import { evaluateSpaceFeatureFlag } from "./block-revision-flag";
import { platformAdminSpaceId } from "./admin-platform-access";
import { decodeRelayV2MessagePayloadBundle } from "./relay-v2-message-record";
import { base64UrlDecodeBytes } from "./relay-v2-primitives";
import type { Env } from "./types";

type PageBlocksFlagEnv = Pick<
  Env,
  | "PAGE_BLOCKS_ENABLED"
  | "PAGE_BLOCKS_SPACE_IDS"
  | "PAGE_BLOCKS_MIRROR_REVISIONS"
  | "PAGE_SESSION_BLOCK_SHARDS_ENABLED"
  | "PAGE_SESSION_BLOCK_SHARDS_SPACE_IDS"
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
  return evaluateSpaceFeatureFlag(env.PAGE_BLOCKS_ENABLED, env.PAGE_BLOCKS_SPACE_IDS, spaceId);
}

/**
 * Phase 3b-2 feature flag for `RelayPageSession` per-block `Y.Doc` sharding.
 *
 * Requires Phase 3b (`isPageBlocksEnabled`) for the same Space and stays OFF
 * everywhere by default unless explicitly allowlisted via
 * `PAGE_SESSION_BLOCK_SHARDS_SPACE_IDS` or globally enabled via
 * `PAGE_SESSION_BLOCK_SHARDS_ENABLED="true"`. Setting either kill-switch to
 * `"false"` forces OFF immediately.
 */
export function isPageSessionBlockShardsEnabled(env: PageBlocksFlagEnv, spaceId?: string): boolean {
  if (!isPageBlocksEnabled(env, spaceId)) return false;
  return evaluateSpaceFeatureFlag(
    env.PAGE_SESSION_BLOCK_SHARDS_ENABLED,
    env.PAGE_SESSION_BLOCK_SHARDS_SPACE_IDS,
    spaceId,
  );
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
    decodeMessageBody: ({ payloadBundleBase64, legacyBody }) => {
      if (payloadBundleBase64) {
        try {
          return decodeRelayV2MessagePayloadBundle(base64UrlDecodeBytes(payloadBundleBase64)).body;
        } catch {
          // Fall back to legacyBody when payload bundle cannot be decoded.
        }
      }
      return legacyBody;
    },
  };
}
