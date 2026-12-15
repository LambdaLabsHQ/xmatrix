#!/usr/bin/env node

import { gitOutput } from "./git-output.mjs";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { compareSemver, parseReleaseTag, releaseTagForVersion } from "./release-version-order.mjs";
import { verifyReleaseCommit } from "./release-commit.mjs";

export const PRODUCTION_BASELINE_VERSION = "0.16.2";

export function productionVersionFromTag(tag) {
  return parseReleaseTag(tag).version;
}

export function productionTagFromVersion(version, wave = 1) {
  return releaseTagForVersion(version, wave);
}

export function validateCandidateTag({
  version,
  candidateSha,
  existingTagSha = null,
  baselineVersion = PRODUCTION_BASELINE_VERSION,
  wave = 1,
}) {
  const tag = productionTagFromVersion(version, wave);
  if (!/^[0-9a-f]{40}$/iu.test(candidateSha ?? "")) {
    throw new Error("Candidate SHA must be one full Git commit id.");
  }
  if (compareSemver(version, baselineVersion) <= 0) {
    throw new Error(
      `Candidate version ${version} must be newer than production baseline ${baselineVersion}.`,
    );
  }
  if (existingTagSha && existingTagSha !== candidateSha) {
    throw new Error(`Immutable tag ${tag} already points to ${existingTagSha}; refusing to move it.`);
  }
  return { tag, idempotent: existingTagSha === candidateSha };
}

export function validateProductionRelease({
  tag,
  version,
  tagSha,
  checkoutSha,
  lastProductionVersion = PRODUCTION_BASELINE_VERSION,
  lastStableVersion = null,
  alreadyPublishedSha = null,
}) {
  const parsed = parseReleaseTag(tag);
  if (parsed.version !== version) {
    throw new Error(`Tag ${tag} does not match version.json ${version}.`);
  }
  if (tagSha !== checkoutSha) {
    throw new Error(`Tagged SHA ${tagSha} does not match checkout SHA ${checkoutSha}.`);
  }
  if (alreadyPublishedSha && alreadyPublishedSha !== checkoutSha) {
    throw new Error(`Published production receipt ${tag} belongs to a different commit.`);
  }
  if (!alreadyPublishedSha) {
    if (parsed.wave > 1) {
      const floor = lastStableVersion || lastProductionVersion;
      if (compareSemver(version, floor) < 0) {
        throw new Error(
          `Stable wave ${tag} cannot ship ${version} behind stable ${floor}; rollback releases are not supported.`,
        );
      }
    } else if (compareSemver(version, lastProductionVersion) <= 0) {
      throw new Error(
        `Production version ${version} must be newer than ${lastProductionVersion}; rollback releases are not supported.`,
      );
    }
  }
  return { tag, version, wave: parsed.wave, idempotent: alreadyPublishedSha === checkoutSha };
}

const git = (root, args) => gitOutput(root, args, { stdio: ["ignore", "pipe", "pipe"] });

function isAncestor(root, ancestor, descendant) {
  try {
    execFileSync("git", ["merge-base", "--is-ancestor", ancestor, descendant], {
      cwd: root,
      stdio: "ignore",
    });
    return true;
  } catch {
    return false;
  }
}

/** A release commit: one parent on the default branch, differing from it only by the release version. */
export function isReleaseCommitOfDefaultBranch(root, sha, tip) {
  const parents = git(root, ["rev-list", "--parents", "-n", "1", sha]).split(" ").slice(1);
  if (parents.length !== 1 || !isAncestor(root, parents[0], tip)) return false;
  try {
    verifyReleaseCommit(root, sha, parents[0]);
    return true;
  } catch {
    return false;
  }
}

function validateCheckout(root, tag) {
  const event = JSON.parse(readFileSync(process.env.GITHUB_EVENT_PATH, "utf8"));
  const defaultBranch = event.repository?.default_branch;
  // Resolve only the workflow event's default ref. A cached origin/main, a
  // same-named tag or a stale origin/HEAD must never authorize an old cut.
  if (!["main", "beta"].includes(defaultBranch)) throw new Error("Unexpected development branch");
  git(root, ["fetch", "--no-tags", "origin", `refs/heads/${defaultBranch}`]);
  const tip = git(root, ["rev-parse", "--verify", "FETCH_HEAD^{commit}"]);
  const parsed = parseReleaseTag(tag);
  const version = JSON.parse(readFileSync(resolve(root, "version.json"), "utf8")).version;
  const checkoutSha = git(root, ["rev-parse", "HEAD"]);
  const tagSha = git(root, ["rev-parse", `${tag}^{commit}`]);
  if (git(root, ["cat-file", "-t", `refs/tags/${tag}`]) !== "tag") {
    throw new Error(`Production candidate ${tag} must be an annotated tag.`);
  }
  if (git(root, ["status", "--porcelain"])) {
    throw new Error("Production checkout must be clean.");
  }
  if (!isAncestor(root, tagSha, tip) && !isReleaseCommitOfDefaultBranch(root, tagSha, tip)) {
    throw new Error(`Tag ${tag} is neither in default branch history nor a release commit of a default branch revision.`);
  }
  if (parsed.wave > 1) {
    const primaryTag = `xmatrix-v${parsed.version}`;
    try {
      git(root, ["fetch", "--no-tags", "--force", "origin", `+refs/tags/${primaryTag}:refs/tags/${primaryTag}`]);
      git(root, ["rev-parse", "--verify", `refs/tags/${primaryTag}^{commit}`]);
    } catch {
      throw new Error(`Stable wave ${tag} requires primary stable tag ${primaryTag} to already exist.`);
    }
  }
  return validateProductionRelease({
    tag,
    version,
    tagSha,
    checkoutSha,
    lastProductionVersion: process.env.XMATRIX_LAST_PRODUCTION_VERSION || PRODUCTION_BASELINE_VERSION,
    lastStableVersion: process.env.XMATRIX_LAST_STABLE_VERSION || null,
    alreadyPublishedSha: process.env.XMATRIX_PUBLISHED_SHA || null,
  });
}

export function verifyRemoteProductionTag(root, tag, expectedSha) {
  productionVersionFromTag(tag);
  if (!/^[0-9a-f]{40}$/iu.test(expectedSha ?? "")) {
    throw new Error("Expected production SHA must be one full Git commit id.");
  }
  git(root, [
    "fetch",
    "--force",
    "origin",
    `+refs/tags/${tag}:refs/tags/${tag}`,
  ]);
  if (git(root, ["cat-file", "-t", `refs/tags/${tag}`]) !== "tag") {
    throw new Error(`Production candidate ${tag} must remain an annotated tag on origin.`);
  }
  const actualSha = git(root, ["rev-parse", `${tag}^{commit}`]);
  if (actualSha !== expectedSha) {
    throw new Error(
      `Remote production tag ${tag} resolves to ${actualSha}; expected immutable SHA ${expectedSha}.`,
    );
  }
  return { tag, sha: actualSha };
}

const invokedDirectly = process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (invokedDirectly) {
  const [command, first, second, third] = process.argv.slice(2);
  if (command === "validate-checkout" && first) {
    const result = validateCheckout(process.cwd(), first);
    process.stdout.write(`${JSON.stringify(result)}\n`);
  } else if (command === "validate-candidate" && first && second) {
    const result = validateCandidateTag({
      version: first,
      candidateSha: second,
      existingTagSha: third || null,
    });
    process.stdout.write(`${JSON.stringify(result)}\n`);
  } else if (command === "verify-remote-tag" && first && second) {
    const result = verifyRemoteProductionTag(process.cwd(), first, second);
    process.stdout.write(`${JSON.stringify(result)}\n`);
  } else {
    throw new Error(
      "Usage: production-release-policy.mjs validate-checkout <tag> | validate-candidate <version> <sha> [existing-sha] | verify-remote-tag <tag> <sha>",
    );
  }
}
