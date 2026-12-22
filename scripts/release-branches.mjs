#!/usr/bin/env node
// Read-only migration preflight. Git history is necessary for a fast-forward,
// but never authorizes a deployment or establishes that a release succeeded.
import { runCliMain } from "./cli-entrypoint.mjs";
import { gitOutput } from "./git-output.mjs";
import { verifyReleaseCommit } from "./release-commit.mjs";
import { localTagRecord, normalizeScope, stableBaseline } from "./release-train.mjs";
import { compareReleaseTags, listReleaseTags, parseReleaseTag, RELEASE_TAG_PATTERN } from "./release-version-order.mjs";

function commit(root, sha) {
  if (!/^[a-f0-9]{40}$/u.test(sha ?? "") || gitOutput(root, ["cat-file", "-t", sha]) !== "commit") {
    throw new Error("Expected a full local commit SHA");
  }
  return sha;
}

function source(root, tag, channel) {
  const parsed = parseReleaseTag(tag);
  if (gitOutput(root, ["cat-file", "-t", `refs/tags/${tag}`]) !== "tag") throw new Error("Expected an annotated release tag");
  const record = localTagRecord(root, tag);
  if (parsed.channel !== channel || record.channel !== channel) throw new Error(`Expected a ${channel} tag: ${tag}`);
  const scope = normalizeScope(record.scope.join(","), channel);
  const base = commit(root, record.source);
  if (record.commit === base || JSON.parse(gitOutput(root, ["show", `${record.commit}:version.json`])).version !== parsed.version) {
    throw new Error(`${tag} does not identify its stamped version`);
  }
  verifyReleaseCommit(root, record.commit, base);
  return { tag, scope, source: base, deploy: record.commit };
}

function requireHistory(root, ancestor, tip, message) {
  try {
    gitOutput(root, ["merge-base", "--is-ancestor", ancestor, tip]);
  } catch (error) {
    if (error.status !== 1) throw error;
    throw new Error(message);
  }
}

// All inputs are local, explicit and immutable. Never default to HEAD or
// consult a mutable branch a second time midway through a decision.
export function inspectBranches(root, [operation, stableTag, subject, tip, ...extra]) {
  const base = source(root, stableTag, "stable");
  const result = { operation, base };
  if (extra.length || (operation === "hotfix" && tip !== undefined)) throw new Error("Unexpected arguments");
  if (operation === "hotfix" || operation === "rejoin") {
    const fix = commit(root, subject);
    if (fix === base.deploy || gitOutput(root, ["diff", "--name-only", base.source, fix, "--", "version.json"])) {
      throw new Error("A release stamp is not a hotfix");
    }
    const parents = gitOutput(root, ["show", "-s", "--format=%P", fix]);
    if (parents !== base.source) throw new Error("Expected one isolated fix directly on the stable source");
    if (operation === "rejoin") {
      requireHistory(root, fix, commit(root, tip), "Development history is missing the original hotfix commit");
    }
    return { ...result, fix, development: tip };
  }
  if (operation === "promote" || operation === "recover") {
    const recovering = operation === "recover";
    const candidate = source(root, subject, recovering ? "stable" : "beta");
    const head = commit(root, tip);
    requireHistory(root, base.source, candidate.source, "Candidate omits the stable source or a hotfix");
    if (!recovering) {
      requireHistory(root, candidate.source, head, "Candidate is outside development history");
      return { ...result, candidate, development: head };
    }
    if (compareReleaseTags(candidate.tag, base.tag) <= 0) throw new Error("Recovery requires a newer stable tag or wave");
    if (head !== candidate.source && head !== base.source) throw new Error("Stable changed; recheck the latest release");
    return { ...result, candidate, stable: head, alreadyCurrent: head === candidate.source };
  }
  throw new Error("Expected promote, hotfix, rejoin or recover");
}

// This is post-deployment bookkeeping only. All code runs from the reviewed
// default branch. Never check out or execute the workflow_run head.
export function stableUpdate(root, { run, runId, repository, development, current, bootstrap }) {
  if (!repository || run?.repository?.full_name !== repository || String(run.id) !== runId ||
      run.path !== ".github/workflows/production-release.yml" || run.event !== "workflow_dispatch" ||
      run.status !== "completed" || run.conclusion !== "success") {
    throw new Error("Expected a successful Production Release in this repository");
  }
  const tag = run.head_branch;
  const tags = listReleaseTags(root).filter((name) => RELEASE_TAG_PATTERN.test(name));
  if (parseReleaseTag(tag).channel !== "stable" || tag !== stableBaseline(tags)) {
    throw new Error("Only the latest stable tag or wave can advance stable");
  }
  const candidate = source(root, tag, "stable");
  if (candidate.deploy !== run.head_sha) throw new Error("Release run does not match the immutable tag");
  requireHistory(root, candidate.source, commit(root, development), "Stable source is outside development history");
  if (current === candidate.source) return null;
  if (!current) {
    if (!bootstrap) throw new Error("Initial stable creation requires manual dispatch");
  } else {
    const priorStableTags = tags
      .filter((name) => name !== tag && parseReleaseTag(name).channel === "stable")
      .sort((left, right) => compareReleaseTags(right, left));
    const latestPrevious = priorStableTags[0];
    if (!latestPrevious) throw new Error("Expected a prior stable release tag");
    let baseline = latestPrevious;
    if (source(root, latestPrevious, "stable").source !== current) {
      // An intermediate tagged release (for example a cancelled deployment
      // superseded by a hotfix) may never have synced `stable`; allow advancing
      // from an earlier verified stable tag whose source still matches `current`.
      const matched = priorStableTags.slice(1, 20).find((candidateTag) => {
        try {
          return source(root, candidateTag, "stable").source === current;
        } catch {
          return false;
        }
      });
      if (matched) baseline = matched;
    }
    // Reuse the same stamp, monotonicity and expected-head checks as recovery.
    inspectBranches(root, ["recover", baseline, tag, current]);
  }
  return { expected: current ?? "", target: candidate.source };
}

await runCliMain(import.meta.url, async () => {
  const result = inspectBranches(process.cwd(), process.argv.slice(2));
  console.log(JSON.stringify({ historyOnly: true, ...result }, null, 2));
});
