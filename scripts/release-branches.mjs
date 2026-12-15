#!/usr/bin/env node
// Read-only migration preflight. Git history is necessary for a fast-forward,
// but never authorizes a deployment or establishes that a release succeeded.
import { runCliMain } from "./cli-entrypoint.mjs";
import { gitOutput } from "./git-output.mjs";
import { verifyReleaseCommit } from "./release-commit.mjs";
import { localTagRecord, normalizeScope } from "./release-train.mjs";
import { compareReleaseTags, parseReleaseTag } from "./release-version-order.mjs";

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

await runCliMain(import.meta.url, async () => {
  const result = inspectBranches(process.cwd(), process.argv.slice(2));
  console.log(JSON.stringify({ historyOnly: true, ...result }, null, 2));
});
