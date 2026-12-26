// Run from an authorized Space checkout, never a hosted CI runner. Both tagged
// trees are built from scratch with mock auth. Only lengths reach the browser.
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { preferredPlaywrightPort } from "./ci-playwright-port.mjs";
import { runCliMain } from "./cli-entrypoint.mjs";
import { gitRemoteSync } from "./git-remote.mjs";
import { localTagRecord } from "./release-train.mjs";
import { parseReleaseTag, RELEASE_TAG_PATTERN, releaseChannel, releaseTagForVersion } from "./release-version-order.mjs";
import { computeWebTreeKey } from "./web-release-handoff.mjs";
import { sampleChannels } from "./channel-release-sample.mjs";

export function releaseTag(version) {
  if (!/^\d{1,6}\.\d{1,6}\.\d{1,6}(?:-beta\.\d{1,6})?$/u.test(version)) throw new Error("Expected a release version.");
  return releaseTagForVersion(version);
}

async function liveWeb(version) {
  const host = releaseChannel(version) === "beta" ? "beta.xmatrix.page" : "xmatrix.page";
  const response = await fetch("https://" + host + "/api/web-build", { redirect: "error", signal: AbortSignal.timeout(15_000) });
  if (!response.ok) throw new Error("Web identity unavailable");
  const info = await response.json();
  if (version !== info.version) throw new Error("Release superseded or not live. No probe.");
  if (!/^[0-9a-f]{40}$/u.test(info.buildId)) throw new Error("No deployed commit.");
  return info.buildId;
}

export function webReleaseCommit(version, cwd = process.cwd()) {
  const primary = releaseTag(version);
  const channel = releaseChannel(version);
  // A stable version can ship CLI first and Web in a later wave. Only
  // consider tags advertised by origin, even with a stale local checkout.
  const ref = "refs/tags/" + primary;
  const patterns = channel === "stable" ? [ref, ref + "+wave.*"] : [ref];
  const tags = gitRemoteSync(["ls-remote", "--refs", "origin", ...patterns], { cwd })
    .trim().split("\n").map(line => line.split("\trefs/tags/")[1])
    .filter(tag => RELEASE_TAG_PATTERN.test(tag) && parseReleaseTag(tag).version === version);
  if (tags.length) {
    const refs = tags.map(tag => `refs/tags/${tag}:refs/tags/${tag}`);
    gitRemoteSync(["fetch", "--quiet", "--no-tags", "origin", ...refs], { cwd });
  }
  const web = tags.map(tag => localTagRecord(cwd, tag))
    .filter(record => record.channel === channel && record.scope.includes("web"));
  if (web.length !== 1) throw new Error(`Expected exactly one Web release for ${version}. No probe.`);
  return web[0].commit;
}

function build(sha, directory) {
  const archive = join(directory, "tree.tar");
  execFileSync("git", ["archive", "--output", archive, sha]);
  execFileSync("tar", ["-xf", archive, "-C", directory]);
  rmSync(archive);
  const run = (...args) => execFileSync("pnpm", args, { cwd: directory, stdio: "inherit" });
  run("install", "--frozen-lockfile", "--filter", ".", "--filter", "@xmatrix/web...");
  run("--filter", "@xmatrix/protocol", "build");
  run("--filter", "@xmatrix/web", "e2e:build");
}

function probe(version, sha, shapes) {
  const directory = mkdtempSync(join(tmpdir(), "channel-probe-"));
  try {
    console.log("[channel-build]", version, sha);
    build(sha, directory);
    const result = spawnSync("pnpm", ["exec", "playwright", "test", "--project=performance", "--no-deps",
      "--workers=1", "--retries=0", "--grep", "Space sample|a click during Memory warmup|a return with independently loaded Memory",
      "e2e/channel-release-performance.spec.ts", "e2e/channel-visible-performance.spec.ts"], {
      cwd: "apps/web", stdio: "inherit",
      env: { ...process.env, PLAYWRIGHT_PREBUILT: "1", PLAYWRIGHT_REUSE_SERVER: "0",
        PLAYWRIGHT_PORT: String(preferredPlaywrightPort()), XMATRIX_CHANNEL_WEB_ROOT: join(directory, "apps/web"),
        XMATRIX_CHANNEL_SHAPES: JSON.stringify(shapes) },
    });
    if (result.error) throw result.error;
    return result.status === 0;
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}

await runCliMain(import.meta.url, async () => {
  const [, , version, previous] = process.argv;
  releaseTag(version);
  releaseTag(previous);
  const channel = releaseChannel(version);
  if (releaseChannel(previous) !== channel) throw new Error("Choose a reference on the same release track.");
  const deployed = await liveWeb(version);
  const candidate = webReleaseCommit(version);
  const reference = webReleaseCommit(previous);
  if (deployed !== candidate) throw new Error("Tag and live build disagree. No probe.");
  if (computeWebTreeKey({ rev: reference, channel }) === computeWebTreeKey({ rev: candidate, channel })) {
    return console.log("Identical Web content. Skipped.");
  }
  const shapes = await sampleChannels(candidate);
  console.log("[channel-cohort]", candidate, JSON.stringify(shapes));
  // Counterbalance which build runs first across releases. An old failure
  // is valuable evidence, so run the candidate even when that test fails.
  const pair = [[version, candidate], [previous, reference]];
  if (Number.parseInt(candidate.slice(-1), 16) % 2) pair.reverse();
  const results = pair.map(([tag, sha]) => ({ version: tag, contractsPassed: probe(tag, sha, shapes) }));
  if (await liveWeb(version) !== deployed) throw new Error("Deployment changed during comparison.");
  console.log("[channel-contracts]", JSON.stringify(results));
  if (!results.find(result => result.version === version).contractsPassed) process.exitCode = 1;
});
