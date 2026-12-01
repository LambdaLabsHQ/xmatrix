#!/usr/bin/env node
/**
 * A stable Production Release whose only failure is a hosted macOS job that
 * GitHub never gave a runner re-runs its failed jobs once, the recovery the
 * release documentation already names for a failed release. The re-run asks
 * for another hosted macOS pool (`cli-build.yml` reads `github.run_attempt`).
 *
 * A beta is left alone: the release train reopens a failed beta's intents and
 * ships them in the next train, so re-running it would race that train.
 */
import { pathToFileURL } from "node:url";

import { githubRead } from "./github-read.mjs";
import { releaseChannel } from "./release-version-order.mjs";

const HOSTED_MACOS_LABEL = /^(?:macos-|xcode-)/u;

/** A job GitHub cancelled before any runner took it: no runner, no step ran. */
export function neverAssigned(job) {
  return job.conclusion === "cancelled" && !job.runner_name && (job.steps?.length ?? 0) === 0 &&
    (job.labels ?? []).length > 0 && job.labels.every((label) => HOSTED_MACOS_LABEL.test(label));
}

/**
 * Whether a finished Production Release attempt is retried. Only the first
 * attempt of a stable `xmatrix-vX.Y.Z` that failed, where every job that did
 * not succeed or skip is a hosted macOS job that never got a runner.
 */
export function runnerRetryDecision({ tag, conclusion, attempt, jobs }) {
  const version = /^xmatrix-v(.+)$/u.exec(tag ?? "")?.[1];
  let channel;
  try { channel = releaseChannel(version); } catch { return { retry: false, reason: `${tag} is not a release tag` }; }
  if (channel !== "stable") return { retry: false, reason: "a failed beta reopens for the next train" };
  if (conclusion !== "failure") return { retry: false, reason: `the release ${conclusion}` };
  if (attempt !== 1) return { retry: false, reason: `attempt ${attempt} is already a re-run` };
  const unfinished = jobs.filter((job) => job.conclusion !== "success" && job.conclusion !== "skipped");
  const stranded = unfinished.filter(neverAssigned);
  if (stranded.length === 0) return { retry: false, reason: "no job was left without a runner" };
  if (stranded.length !== unfinished.length) {
    return { retry: false, reason: `${unfinished.length - stranded.length} job(s) failed for another reason` };
  }
  return { retry: true, reason: `${stranded.map((job) => job.name).join(", ")} never got a hosted macOS runner` };
}

async function attemptJobs(repository, runId, attempt, token) {
  const jobs = [];
  for (let page = 1; ; page += 1) {
    const body = await githubRead(`/repos/${repository}/actions/runs/${runId}/attempts/${attempt}/jobs?per_page=100&page=${page}`, token);
    jobs.push(...body.jobs);
    if (body.jobs.length < 100 || jobs.length >= body.total_count) return jobs;
  }
}

async function main() {
  const { GITHUB_REPOSITORY: repository, RELEASE_TOKEN: token, RUN_ID: runId } = process.env;
  const attempt = Number(process.env.RUN_ATTEMPT);
  if (!repository || !token || !runId || !Number.isSafeInteger(attempt)) {
    throw new Error("GITHUB_REPOSITORY, RELEASE_TOKEN, RUN_ID and RUN_ATTEMPT are required");
  }
  const jobs = await attemptJobs(repository, runId, attempt, token);
  const decision = runnerRetryDecision({ tag: process.env.RUN_TAG, conclusion: process.env.RUN_CONCLUSION, attempt, jobs });
  console.log(`${decision.retry ? "Re-running" : "Not re-running"} Production Release ${runId}: ${decision.reason}.`);
  if (!decision.retry) return;
  const response = await fetch(`https://api.github.com/repos/${repository}/actions/runs/${runId}/rerun-failed-jobs`, {
    method: "POST",
    headers: { authorization: `Bearer ${token}`, accept: "application/vnd.github+json" },
    signal: AbortSignal.timeout(15_000),
  });
  if (!response.ok) throw new Error(`Re-running Production Release ${runId} failed: ${response.status} ${await response.text()}`);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  main().catch((error) => { console.error(error.message); process.exitCode = 1; });
}
