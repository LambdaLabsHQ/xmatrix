/*
 * What a desktop build's own version decides: a beta `X.Y.Z-beta.N` is on the
 * beta channel and a stable `X.Y.Z` on the stable one. A build follows only its
 * channel's update feed, and loads and trusts only its channel's Web.
 */

import { parseReleaseChannel } from "@xmatrix/protocol/desktop";

const DESKTOP_RELEASE_FEEDS = "https://xmatrix.page/api/desktop/releases";
// Each channel's Web: a build opens the first origin and trusts all of them.
// Both .page and .sh origins are trusted on each channel so the App origin
// migration from xmatrix.sh to xmatrix.page completes without locking out
// already-shipped Desktop builds.
const BETA_WEB_ORIGINS = ["https://beta.xmatrix.page", "https://beta.xmatrix.sh"];
/** The stable Web opens on `.page` and keeps trusting legacy `.sh` and `www` aliases. */
const STABLE_WEB_ORIGINS = [
  "https://xmatrix.page",
  "https://www.xmatrix.page",
  "https://xmatrix.sh",
  "https://www.xmatrix.sh",
];

function isBetaBuild(version: string): boolean {
  return parseReleaseChannel(version) === "dev";
}

/**
 * The update feed a desktop build follows: a beta follows the dev channel and
 * a stable the stable one, so each build moves only along the channel it was
 * published to.
 */
export function desktopUpdateFeedUrl(version: string): string {
  return `${DESKTOP_RELEASE_FEEDS}/${isBetaBuild(version) ? "dev" : "stable"}`;
}

function channelWebOrigins(version: string): string[] {
  return isBetaBuild(version) ? BETA_WEB_ORIGINS : STABLE_WEB_ORIGINS;
}

/** The page a build opens: its own channel's Web app. */
export function desktopWebUrl(version: string): string {
  return `${channelWebOrigins(version)[0]}/app`;
}

/**
 * Whether a page belongs to this build's own Web, the only remote pages that
 * may navigate its windows and call its bridge: an exact https origin of its
 * channel's Web. The other channel's Web, sibling hosts and lookalikes are not.
 */
export function isDesktopWebOrigin(url: URL, version: string): boolean {
  return channelWebOrigins(version).includes(url.origin);
}
