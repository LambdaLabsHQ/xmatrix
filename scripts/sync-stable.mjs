#!/usr/bin/env node
// Pure verification and planning for advancing `refs/heads/stable` from `beta`.
// Runs only from the reviewed `beta` branch; never checks out untrusted refs.
import { execFileSync } from "node:child_process";
import { appendFileSync } from "node:fs";
import process from "node:process";
import { pathToFileURL } from "node:url";

export const STABLE_TAG_RE = /^xmatrix-v(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)(?:\+wave\.[1-9]\d*)?$/u;
const SHA40_RE = /^[a-f0-9]{40}$/u;

function gitOutput(root, args) {
  return execFileSync("git", args, { cwd: root, encoding: "utf8" }).trim();
}

function requireCommit(root, sha, label) {
  if (!SHA40_RE.test(sha ?? "") || gitOutput(root, ["cat-file", "-t", sha]) !== "commit") {
    throw new Error(`Expected a full 40-char commit SHA for ${label}`);
  }
  return sha;
}

function requireAncestor(root, ancestor, tip, message) {
  try {
    gitOutput(root, ["merge-base", "--is-ancestor", ancestor, tip]);
  } catch (error) {
    if (error && typeof error === "object" && "status" in error && error.status === 1) {
      throw new Error(message);
    }
    throw error;
  }
}

export function resolveTagSourceSha(root, releaseTag) {
  if (!STABLE_TAG_RE.test(releaseTag ?? "")) {
    throw new Error(`Expected a stable release tag (xmatrix-vX.Y.Z[+wave.N]), got: ${releaseTag}`);
  }
  const ref = `refs/tags/${releaseTag}`;
  const kind = gitOutput(root, ["cat-file", "-t", ref]);
  if (kind === "tag") {
    const annotation = gitOutput(root, ["for-each-ref", "--format=%(contents)", ref]);
    const match = /^source:\s*([a-f0-9]{40})$/mu.exec(annotation);
    if (match) return requireCommit(root, match[1], `${releaseTag} source header`);
  }
  const commitSha = gitOutput(root, ["rev-parse", `${ref}^{commit}`]);
  return requireCommit(root, commitSha, releaseTag);
}

export function planStableSync(root, { releaseTag, sourceSha, development, current }) {
  if (!STABLE_TAG_RE.test(releaseTag ?? "")) {
    throw new Error(`Only stable tags (xmatrix-vX.Y.Z[+wave.N]) can advance stable; got: ${releaseTag}`);
  }
  const devSha = requireCommit(root, development, "development branch");
  const target = sourceSha
    ? requireCommit(root, sourceSha, "source_sha")
    : resolveTagSourceSha(root, releaseTag);
  requireAncestor(root, target, devSha, "Target stable source is outside beta development history");
  if (current) {
    const currentSha = requireCommit(root, current, "current stable");
    if (currentSha === target) return null;
    requireAncestor(root, currentSha, target, "Target stable source does not fast-forward current stable");
    return { expected: currentSha, target, releaseTag };
  }
  return { expected: "", target, releaseTag };
}

async function main() {
  const root = process.cwd();
  const releaseTag = (process.env.RELEASE_TAG ?? "").trim();
  const sourceSha = (process.env.SOURCE_SHA ?? "").trim();
  const development = (process.env.GITHUB_SHA ?? "").trim() || gitOutput(root, ["rev-parse", "HEAD"]);
  const current = gitOutput(root, ["for-each-ref", "--format=%(objectname)", "refs/remotes/origin/stable"]);
  const plan = planStableSync(root, { releaseTag, sourceSha, development, current });
  if (plan) {
    if (process.env.GITHUB_OUTPUT) {
      appendFileSync(process.env.GITHUB_OUTPUT, `expected=${plan.expected}\ntarget=${plan.target}\n`);
    }
    console.log(`${plan.releaseTag}: ${plan.expected || "initial"} -> ${plan.target}`);
  } else {
    console.log(`Already at the target source for ${releaseTag} (${current})`);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await main();
}
