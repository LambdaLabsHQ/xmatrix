import { runCliMain } from "./cli-entrypoint.mjs";
import { compareSemver, parseReleaseTag, releaseChannel } from "./release-version-order.mjs";
import { readLiveWebBuild } from "./stable-web-compatibility.mjs";

// The train ships Web at most once per stable version, even across waves.
// Only the identical build can resume a partially completed deployment.
export function assertWebRetry(tag, sha, live) {
  const { version, channel } = parseReleaseTag(tag);
  if (![sha, live?.buildId].every(id => typeof id === "string" && /^[0-9a-f]{40}$/u.test(id))) {
    throw new Error("Expected full candidate and live Web build IDs");
  }
  if (typeof live.version !== "string" || releaseChannel(live.version) !== channel) {
    throw new Error(`Cannot confirm the live ${channel} Web version for ${tag}`);
  }
  const order = compareSemver(version, live.version);
  if (order < 0) {
    throw new Error(`Refusing to retry ${tag} over newer live Web ${live.version} (${live.buildId})`);
  }
  if ((order === 0) !== (sha === live.buildId)) {
    throw new Error(`Conflicting Web identities: ${tag} (${sha}) and live ${live.version} (${live.buildId})`);
  }
}

runCliMain(import.meta.url, async () => {
  const [origin, tag, sha] = process.argv.slice(2);
  if (new URL(origin).protocol !== "https:") throw new Error("Expected an HTTPS Web origin");
  const live = await readLiveWebBuild(origin);
  assertWebRetry(tag, sha, live);
  console.log(`Web retry ${tag} verified against live ${live.version} (${live.buildId})`);
});
