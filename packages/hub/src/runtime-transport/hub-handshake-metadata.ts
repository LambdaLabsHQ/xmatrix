import {
  HUB_CAPABILITY_BLOCK_STREAM_V1,
  HUB_CAPABILITY_CHANNEL_DOCUMENT_V1,
  HUB_CAPABILITY_CHANNEL_OPEN_BUNDLE_V1,
  HUB_CAPABILITY_WORKING_PRESENCE_CHAR_SPAN_V1,
  inferClientReleaseChannel,
  normalizeReleaseVersion,
  type ClientReleaseChannel,
} from "@xmatrix/protocol";
import type { Env } from "../types";

declare const XMATRIX_SENTRY_RELEASE: string | undefined;

export const HUMAN_HUB_CAPABILITIES = [
  HUB_CAPABILITY_WORKING_PRESENCE_CHAR_SPAN_V1,
  HUB_CAPABILITY_CHANNEL_DOCUMENT_V1,
  HUB_CAPABILITY_CHANNEL_OPEN_BUNDLE_V1,
  HUB_CAPABILITY_BLOCK_STREAM_V1,
] as const;

export interface HubHandshakeIdentity {
  hubVersion?: string;
  hubReleaseChannel: ClientReleaseChannel;
}

/**
 * Derive Hub's public release version and release track (`stable | beta | dev`)
 * from deployment configuration (`XMATRIX_RELEASE_CHANNEL`) and compiled
 * release tag (`XMATRIX_SENTRY_RELEASE`). Never reads or exposes internal
 * secrets or per-user state.
 */
export function resolveHubHandshakeIdentity(
  env?: Pick<Env, "XMATRIX_RELEASE_CHANNEL" | "XMATRIX_SENTRY_RELEASE">,
  compiledRelease: unknown = typeof XMATRIX_SENTRY_RELEASE === "string" ? XMATRIX_SENTRY_RELEASE : undefined,
): HubHandshakeIdentity {
  const hubVersion = normalizeReleaseVersion(env?.XMATRIX_SENTRY_RELEASE ?? compiledRelease);
  const hubReleaseChannel =
    inferClientReleaseChannel(hubVersion, env?.XMATRIX_RELEASE_CHANNEL) ?? "dev";
  return {
    ...(hubVersion ? { hubVersion } : {}),
    hubReleaseChannel,
  };
}
