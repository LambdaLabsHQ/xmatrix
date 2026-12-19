#!/usr/bin/env node
// Event-driven CI execution budget ledger and evaluator.
//
// Records queue-free execution timings from completed fast-tier CI runs into a
// single bounded orphan Git ref (`refs/ci-metrics/history`), evaluates sliding
// window P50 budgets, step regressions, Hub shard skew, and ratchet headroom,
// and exits non-zero only on uncooled actionable breaches so GitHub's native
// `workflow_run.completed` webhook wakes the Norn pipeline program.
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import process from "node:process";

import { isCliMain } from "./cli-entrypoint.mjs";
import { listRunJobs } from "./ci-ledger.mjs";
import { formatGitErrorSummary, gitRemote, isGitLeaseConflictError } from "./git-remote.mjs";
import { githubRead } from "./github-read.mjs";
import { rootDir } from "./repository-paths.mjs";

export const CI_METRICS_REF = "refs/ci-metrics/history";
export const CI_METRICS_FILENAME = "history.json";
export const DEFAULT_BUDGETS_PATH = path.join(rootDir, "scripts", "ci-budgets.json");

const FAST_TIER_JOB_NAMES = new Set([
  "node-tests",
  "node-tests (static)",
  "web-unit",
  "web-build",
  "web-check",
  "rust-clippy",
  "rust-clippy-linux",
  "rust-clippy-windows",
  "hub (static)",
  "hub (packages)",
  "hub (tests)",
]);

const CONTROL_JOB_NAMES = new Set(["changes", "ci", "matrix.name"]);
const NUMBERED_HUB_SHARD = /^hub \(\d+\/\d+\)$/u;
const LEDGER_LOOKUP_STEP = "Reuse a passing result for identical content";
const RUN_WORK_STEP = /^Run\b/u;

export function emptyMetricsHistory() {
  return { schemaVersion: 1, runs: [], alerts: {} };
}

export function loadCiBudgets(filePath = DEFAULT_BUDGETS_PATH) {
  return JSON.parse(fs.readFileSync(filePath, "utf8"));
}

/** Nearest-rank percentile for a non-empty list of finite numbers. */
export function percentile(values, fraction) {
  const valid = values.filter((value) => Number.isFinite(value)).sort((left, right) => left - right);
  if (valid.length === 0) return null;
  const index = Math.min(valid.length - 1, Math.max(0, Math.ceil(valid.length * fraction) - 1));
  return valid[index];
}

export function isNumberedHubShard(name) {
  return NUMBERED_HUB_SHARD.test(name);
}

/**
 * Pure: strip reusable-workflow caller prefixes and ignore control/placeholder
 * jobs that do not represent executed validation work.
 */
export function normalizeBudgetJobName(rawName) {
  if (typeof rawName !== "string") return null;
  const name = rawName.replace(/^.* \/ /u, "").trim();
  if (!name || CONTROL_JOB_NAMES.has(name) || name.includes("${{") || name.includes("needs.")) {
    return null;
  }
  return name;
}

/**
 * Pure: a job whose CI ledger lookup succeeded and skipped its actual validation
 * step is a fast stub, not an execution-time sample.
 */
export function isLedgerSkippedJob(job) {
  if (!Array.isArray(job?.steps) || job.steps.length === 0) return false;
  const ledgerStep = job.steps.find((step) => step.name === LEDGER_LOOKUP_STEP);
  if (!ledgerStep || ledgerStep.conclusion !== "success") return false;
  const runSteps = job.steps.filter((step) => typeof step.name === "string" && RUN_WORK_STEP.test(step.name));
  return runSteps.length > 0 && runSteps.every((step) => step.conclusion === "skipped");
}

function parseTimestampMs(value) {
  if (typeof value !== "string" || !value) return null;
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function elapsedSec(startMs, endMs) {
  if (startMs === null || endMs === null) return null;
  return Math.max(0, Math.round((endMs - startMs) / 1000));
}

function isFastTierJob(name) {
  return FAST_TIER_JOB_NAMES.has(name) || isNumberedHubShard(name);
}

/**
 * Pure: extract queue-separated active execution timings from one completed
 * GitHub Actions CI run and its jobs list. Returns null for non-fast-tier or
 * non-successful runs so the sliding window measures comparable PR runs.
 */
export function summarizeRunMetrics(run, jobs) {
  if (!run || run.event !== "pull_request" || run.conclusion !== "success") return null;
  if (!Array.isArray(jobs) || jobs.length === 0) return null;

  const changesJob = jobs.find((job) => normalizeBudgetJobName(job.name) === null && job.name?.replace(/^.* \/ /u, "") === "changes");
  const aggregateJob = jobs.find((job) => job.name?.replace(/^.* \/ /u, "") === "ci");
  const changesCompletedMs = parseTimestampMs(changesJob?.completed_at);

  const jobDurations = {};
  const queueDelays = [];
  const hubShardDurations = [];
  let hasFastTierJob = false;
  let hasHub = false;
  let activeCriticalSec = -1;
  let criticalJob = null;

  for (const job of jobs) {
    if (job.conclusion !== "success") continue;
    const name = normalizeBudgetJobName(job.name);
    if (!name || isLedgerSkippedJob(job)) continue;
    const startedMs = parseTimestampMs(job.started_at);
    const completedMs = parseTimestampMs(job.completed_at);
    const activeSec = elapsedSec(startedMs, completedMs);
    if (activeSec === null) continue;

    if (isFastTierJob(name)) hasFastTierJob = true;
    if (name === "hub (static)" || name === "hub (packages)" || name === "hub (tests)" || isNumberedHubShard(name)) {
      hasHub = true;
    }
    if (isNumberedHubShard(name)) {
      hubShardDurations.push(activeSec);
    } else {
      jobDurations[name] = activeSec;
      // Preserve the pre-split series and its ratchet. The two PR targets
      // run concurrently, with independent queue delays accounted for below.
      if (name === "rust-clippy-linux" || name === "rust-clippy-windows") {
        jobDurations["rust-clippy"] = Math.max(jobDurations["rust-clippy"] ?? 0, activeSec);
      }
    }

    if (activeSec > activeCriticalSec) {
      activeCriticalSec = activeSec;
      criticalJob = name;
    }

    const queueOriginMs = changesCompletedMs ?? parseTimestampMs(job.created_at);
    const queueSec = elapsedSec(queueOriginMs, startedMs);
    if (queueSec !== null) queueDelays.push(queueSec);
  }

  if (!hasFastTierJob || activeCriticalSec < 0) return null;

  let hubShardSkewSec = null;
  let hubShardSpreadSec = null;
  if (hubShardDurations.length > 0) {
    const maxShard = Math.max(...hubShardDurations);
    const minShard = Math.min(...hubShardDurations);
    const medianShard = percentile(hubShardDurations, 0.5);
    jobDurations["hub-shard-max"] = maxShard;
    if (hubShardDurations.length >= 2 && medianShard !== null) {
      hubShardSkewSec = Math.max(0, Math.round(maxShard - medianShard));
      hubShardSpreadSec = Math.max(0, Math.round(maxShard - minShard));
    }
  }

  const wallStartMs = parseTimestampMs(changesJob?.created_at) ?? parseTimestampMs(run.created_at);
  const wallEndMs = parseTimestampMs(aggregateJob?.completed_at) ?? parseTimestampMs(run.updated_at);
  const wallSec = elapsedSec(wallStartMs, wallEndMs);

  return {
    runId: Number(run.id),
    sha: String(run.head_sha ?? ""),
    event: run.event,
    branch: String(run.head_branch ?? ""),
    url: String(run.html_url ?? ""),
    createdAt: String(run.created_at ?? ""),
    updatedAt: String(run.updated_at ?? ""),
    tier: "fast",
    hasHub,
    wallSec,
    queueMedianSec: percentile(queueDelays, 0.5),
    queueMaxSec: queueDelays.length > 0 ? Math.max(...queueDelays) : null,
    activeCriticalSec,
    criticalJob,
    jobs: Object.fromEntries(Object.entries(jobDurations).sort(([left], [right]) => left.localeCompare(right))),
    hubShardSkewSec,
    hubShardSpreadSec,
  };
}

/** Pure: idempotently append or replace a run entry and trim to a bounded ring buffer. */
export function appendHistoryEntry(history, entry, maxEntries = 120) {
  const base = history?.schemaVersion === 1 && Array.isArray(history.runs)
    ? history
    : emptyMetricsHistory();
  const byId = new Map(base.runs.map((item) => [Number(item.runId), item]));
  if (entry) byId.set(Number(entry.runId), entry);
  const sorted = [...byId.values()].sort((left, right) => (
    String(left.createdAt).localeCompare(String(right.createdAt)) || Number(left.runId) - Number(right.runId)
  ));
  const bounded = sorted.slice(-Math.max(1, maxEntries));
  return {
    schemaVersion: 1,
    runs: bounded,
    alerts: { ...base.alerts },
  };
}

function splitWindow(values, windowSize, baselineWindowSize) {
  const recent = values.slice(-windowSize);
  const priorEnd = Math.max(0, values.length - recent.length);
  const priorStart = Math.max(0, priorEnd - baselineWindowSize);
  const baseline = values.slice(priorStart, priorEnd);
  return { recent, baseline };
}

function roundUpToFive(seconds) {
  return Math.max(10, Math.ceil(seconds / 5) * 5);
}

/**
 * Pure: evaluate sliding-window budgets, step regressions, Hub shard skew,
 * ratchet opportunities, and per-rule alert cooldowns.
 */
export function evaluateBudgets(history, budgets, { nowIso = new Date().toISOString() } = {}) {
  const runs = Array.isArray(history?.runs) ? history.runs.filter((entry) => entry?.tier === "fast") : [];
  const windowSize = budgets.windowSize ?? 20;
  const minSamples = budgets.minSamples ?? 6;
  const baselineWindowSize = budgets.baselineWindowSize ?? 40;
  const cooldownMs = (budgets.cooldownHours ?? 24) * 3600 * 1000;
  const nowMs = parseTimestampMs(nowIso) ?? Date.now();
  const previousAlerts = history?.alerts ?? {};

  const breaches = [];
  const ratchetOpportunities = [];
  const metrics = {};

  function inspectMetric(key, label, values, budgetSec, { checkStepRegression = true } = {}) {
    const { recent, baseline } = splitWindow(values, windowSize, baselineWindowSize);
    const p50 = percentile(recent, 0.5);
    const p90 = percentile(recent, 0.9);
    const baselineP50 = baseline.length >= minSamples ? percentile(baseline, 0.5) : null;
    metrics[key] = {
      label,
      samples: recent.length,
      p50Sec: p50,
      p90Sec: p90,
      budgetSec,
      baselineSamples: baseline.length,
      baselineP50Sec: baselineP50,
    };

    if (recent.length < minSamples || p50 === null) return;

    if (Number.isFinite(budgetSec) && p50 > budgetSec) {
      breaches.push({
        id: `budget:${key}`,
        kind: "budget",
        metric: key,
        label,
        p50Sec: p50,
        p90Sec: p90,
        budgetSec,
        samples: recent.length,
        detail: `${label} sliding P50 is ${p50}s (P90 ${p90}s, n=${recent.length}), exceeding budget ${budgetSec}s (+${p50 - budgetSec}s).`,
      });
    } else if (
      Number.isFinite(budgetSec)
      && recent.length >= windowSize
      && budgets.ratchetMargin
      && p50 <= budgetSec * (1 - budgets.ratchetMargin.ratio)
      && (budgetSec - p50) >= budgets.ratchetMargin.minDropSec
    ) {
      ratchetOpportunities.push({
        metric: key,
        label,
        p50Sec: p50,
        budgetSec,
        suggestedBudgetSec: roundUpToFive(p50 * 1.15),
        samples: recent.length,
      });
    }

    if (checkStepRegression && baselineP50 !== null && budgets.stepRegression) {
      const increaseSec = p50 - baselineP50;
      const increaseRatio = baselineP50 > 0 ? increaseSec / baselineP50 : 0;
      if (increaseSec >= budgets.stepRegression.minIncreaseSec && increaseRatio >= budgets.stepRegression.ratio) {
        breaches.push({
          id: `regression:${key}`,
          kind: "regression",
          metric: key,
          label,
          p50Sec: p50,
          baselineP50Sec: baselineP50,
          increaseSec,
          increaseRatio,
          samples: recent.length,
          detail: `${label} stepped up from baseline P50 ${baselineP50}s to ${p50}s (+${increaseSec}s / +${Math.round(increaseRatio * 100)}%).`,
        });
      }
    }
  }

  inspectMetric(
    "fast-without-hub",
    "PR fast-tier active critical path (without Hub)",
    runs.filter((entry) => !entry.hasHub && Number.isFinite(entry.activeCriticalSec)).map((entry) => entry.activeCriticalSec),
    budgets.fastTier?.withoutHubActiveP50Sec,
  );
  inspectMetric(
    "fast-with-hub",
    "PR fast-tier active critical path (with Hub)",
    runs.filter((entry) => entry.hasHub && Number.isFinite(entry.activeCriticalSec)).map((entry) => entry.activeCriticalSec),
    budgets.fastTier?.withHubActiveP50Sec,
  );

  for (const [jobName, budgetSec] of Object.entries(budgets.fastTier?.jobsP50Sec ?? {})) {
    const values = runs
      .map((entry) => entry.jobs?.[jobName])
      .filter((value) => Number.isFinite(value));
    inspectMetric(`job:${jobName}`, `job \`${jobName}\``, values, budgetSec);
  }

  inspectMetric(
    "hub-shard-skew",
    "Hub shard skew (max - median)",
    runs.map((entry) => entry.hubShardSkewSec).filter((value) => Number.isFinite(value)),
    budgets.hubShardSkewSec,
    { checkStepRegression: false },
  );

  const recentQueueValues = runs
    .slice(-windowSize)
    .map((entry) => entry.queueMaxSec)
    .filter((value) => Number.isFinite(value));
  const queueP50Sec = percentile(recentQueueValues, 0.5);
  const queueP90Sec = percentile(recentQueueValues, 0.9);
  const queueNotice = {
    samples: recentQueueValues.length,
    p50Sec: queueP50Sec,
    p90Sec: queueP90Sec,
    thresholdSec: budgets.queueP90NoticeSec ?? 180,
    overNotice: recentQueueValues.length >= minSamples
      && queueP90Sec !== null
      && queueP90Sec > (budgets.queueP90NoticeSec ?? 180),
  };

  const activeAlerts = [];
  const suppressedAlerts = [];
  const nextAlerts = {};

  for (const [id, lastIso] of Object.entries(previousAlerts)) {
    const lastMs = parseTimestampMs(lastIso);
    if (lastMs !== null && nowMs - lastMs < cooldownMs) {
      nextAlerts[id] = lastIso;
    }
  }

  for (const breach of breaches) {
    const lastMs = parseTimestampMs(previousAlerts[breach.id]);
    if (lastMs !== null && nowMs - lastMs < cooldownMs) {
      suppressedAlerts.push({ ...breach, lastAlertedAt: previousAlerts[breach.id] });
    } else {
      activeAlerts.push(breach);
      nextAlerts[breach.id] = nowIso;
    }
  }

  const commitWindow = runs.slice(-windowSize).map((entry) => ({
    runId: entry.runId,
    sha: entry.sha,
    branch: entry.branch,
    activeCriticalSec: entry.activeCriticalSec,
    criticalJob: entry.criticalJob,
    queueMaxSec: entry.queueMaxSec,
    url: entry.url,
    createdAt: entry.createdAt,
  }));

  return {
    passed: activeAlerts.length === 0,
    evaluatedAt: nowIso,
    totalFastRuns: runs.length,
    activeAlerts,
    suppressedAlerts,
    ratchetOpportunities,
    queueNotice,
    metrics,
    nextAlerts,
    commitWindow,
  };
}

/**
 * Pure: evaluate deterministic per-file Hub test guardrails from telemetry
 * results against `scripts/ci-budgets.json` without blocking PRs on runner variance.
 */
export function evaluateHubSuiteGuardrails(fileResults, timingHistory, fileBudget = {}) {
  const warnMs = (fileBudget.warnSec ?? 35) * 1000;
  const maxUntrackedFiles = fileBudget.maxUntrackedFiles ?? 8;
  const recorded = timingHistory?.files ?? {};

  const slowFiles = (fileResults ?? [])
    .filter((item) => item.status === "passed" && Number.isFinite(item.durationMs) && item.durationMs > warnMs)
    .map((item) => ({ file: item.file, durationSec: Number((item.durationMs / 1000).toFixed(1)) }))
    .sort((left, right) => right.durationSec - left.durationSec || left.file.localeCompare(right.file));

  const untrackedFiles = (fileResults ?? [])
    .filter((item) => item.status !== "not_run" && !Object.hasOwn(recorded, item.file))
    .map((item) => item.file)
    .sort();

  return {
    warnSec: fileBudget.warnSec ?? 35,
    maxUntrackedFiles,
    slowFiles,
    untrackedFiles,
    untrackedExceeded: untrackedFiles.length > maxUntrackedFiles,
  };
}

/** Pure: render a concise Markdown summary for stdout and GITHUB_STEP_SUMMARY. */
export function formatBudgetReport(evaluation, latestEntry, budgets) {
  const lines = [
    `# CI Budget Guard (${evaluation.passed ? "PASS" : "BREACH — ACTION REQUIRED"})`,
    "",
    `- Evaluated at: \`${evaluation.evaluatedAt}\` · Stored fast-tier runs: **${evaluation.totalFastRuns}** (window ${budgets.windowSize}, min ${budgets.minSamples}, cooldown ${budgets.cooldownHours}h)`,
  ];

  if (latestEntry) {
    lines.push(
      `- Latest sample: run \`${latestEntry.runId}\` (\`${latestEntry.branch}\` @ \`${latestEntry.sha.slice(0, 10)}\`) — active critical **${latestEntry.activeCriticalSec}s** (\`${latestEntry.criticalJob}\`), queue max **${latestEntry.queueMaxSec ?? "n/a"}s**, wall **${latestEntry.wallSec ?? "n/a"}s**`,
    );
  }

  if (evaluation.activeAlerts.length > 0) {
    lines.push("", "## Active breaches (triggering event-driven optimization)");
    for (const alert of evaluation.activeAlerts) {
      lines.push(`- **${alert.id}**: ${alert.detail}`);
    }
    lines.push("", "### Recent runs in breach window (newest last)");
    for (const item of evaluation.commitWindow.slice(-10)) {
      lines.push(`- \`${item.sha.slice(0, 10)}\` (${item.branch}): active **${item.activeCriticalSec}s** (\`${item.criticalJob}\`), queue ${item.queueMaxSec ?? "n/a"}s — ${item.url}`);
    }
  }

  if (evaluation.suppressedAlerts.length > 0) {
    lines.push("", "## Breaches suppressed by cooldown");
    for (const alert of evaluation.suppressedAlerts) {
      lines.push(`- **${alert.id}** (last alerted \`${alert.lastAlertedAt}\`): ${alert.detail}`);
    }
  }

  lines.push("", "## Sliding-window metrics", "", "| Metric | Samples | P50 | P90 | Budget | Baseline P50 |", "| --- | ---: | ---: | ---: | ---: | ---: |");
  for (const [key, metric] of Object.entries(evaluation.metrics)) {
    const p50 = metric.p50Sec === null ? "-" : `${metric.p50Sec}s`;
    const p90 = metric.p90Sec === null ? "-" : `${metric.p90Sec}s`;
    const budget = Number.isFinite(metric.budgetSec) ? `${metric.budgetSec}s` : "-";
    const base = metric.baselineP50Sec === null ? "-" : `${metric.baselineP50Sec}s`;
    lines.push(`| \`${key}\` | ${metric.samples} | ${p50} | ${p90} | ${budget} | ${base} |`);
  }

  const q = evaluation.queueNotice;
  lines.push(
    "",
    "## Runner queue capacity (informational, excluded from code budgets)",
    `- Queue max delay (n=${q.samples}): P50 **${q.p50Sec ?? "-"}s**, P90 **${q.p90Sec ?? "-"}s** (notice threshold ${q.thresholdSec}s${q.overNotice ? " — **OVER CAPACITY NOTICE**" : ""})`,
  );

  if (evaluation.ratchetOpportunities.length > 0) {
    lines.push("", "## Ratchet opportunities (tighten `scripts/ci-budgets.json`)");
    for (const item of evaluation.ratchetOpportunities) {
      lines.push(`- \`${item.metric}\`: P50 is **${item.p50Sec}s** vs budget ${item.budgetSec}s (n=${item.samples}) -> consider lowering to **${item.suggestedBudgetSec}s**`);
    }
  }

  return `${lines.join("\n")}\n`;
}

function git(args, { cwd, input } = {}) {
  return execFileSync("git", args, { cwd, input, encoding: "utf8", maxBuffer: 1 << 26 });
}

async function readMetricsHistory({ cwd = process.cwd() } = {}) {
  const ls = (await gitRemote(["ls-remote", "origin", CI_METRICS_REF], { cwd })).trim();
  if (!ls) return { history: emptyMetricsHistory(), previousCommit: "" };
  const previousCommit = ls.split(/\s+/u)[0];
  await gitRemote(["fetch", "--no-tags", "--depth=1", "origin", CI_METRICS_REF], { cwd });
  try {
    const raw = git(["show", `${previousCommit}:${CI_METRICS_FILENAME}`], { cwd });
    const parsed = JSON.parse(raw);
    if (parsed?.schemaVersion === 1 && Array.isArray(parsed.runs)) {
      return { history: parsed, previousCommit };
    }
  } catch {
    // Unreadable history blob starts fresh without blocking CI.
  }
  return { history: emptyMetricsHistory(), previousCommit };
}

async function writeMetricsHistory(history, { cwd = process.cwd(), previousCommit = "" } = {}) {
  const payload = `${JSON.stringify(history, null, 2)}\n`;
  const blobSha = git(["hash-object", "-w", "--stdin"], { cwd, input: payload }).trim();
  const treeSha = git(["mktree"], { cwd, input: `100644 blob ${blobSha}\t${CI_METRICS_FILENAME}\n` }).trim();
  const commitSha = git(
    [
      "-c", "user.name=github-actions[bot]",
      "-c", "user.email=41898282+github-actions[bot]@users.noreply.github.com",
      "commit-tree", treeSha, "-m", `ci-budget: record ${history.runs.length} fast-tier runs`,
    ],
    { cwd },
  ).trim();
  const lease = previousCommit
    ? `--force-with-lease=${CI_METRICS_REF}:${previousCommit}`
    : `--force-with-lease=${CI_METRICS_REF}:`;
  await gitRemote(["push", "--no-verify", lease, "origin", `${commitSha}:${CI_METRICS_REF}`], { cwd });
  return commitSha;
}

function emitReport(markdown) {
  process.stdout.write(markdown);
  if (process.env.GITHUB_STEP_SUMMARY) {
    fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, markdown);
  }
}

async function recordAndCheck(runId) {
  const token = process.env.GITHUB_TOKEN;
  const repo = process.env.GITHUB_REPOSITORY;
  if (!token || !repo) throw new Error("GITHUB_TOKEN and GITHUB_REPOSITORY are required");
  const budgets = loadCiBudgets();
  const run = await githubRead(`/repos/${repo}/actions/runs/${runId}`, token);
  if (run.path !== ".github/workflows/ci.yml" || run.head_repository?.full_name !== repo) {
    console.error(`Run ${runId} is not this repository's CI workflow; skipped.`);
    return;
  }
  const jobs = await listRunJobs(repo, runId, token);
  const entry = summarizeRunMetrics(run, jobs);
  if (!entry) {
    console.error(`Run ${runId} (${run.event}, ${run.conclusion}) is not a comparable fast-tier sample; skipped.`);
    return;
  }

  for (let attempt = 1; attempt <= 3; attempt += 1) {
    const { history, previousCommit } = await readMetricsHistory();
    const updated = appendHistoryEntry(history, entry, budgets.maxHistoryEntries);
    const evaluation = evaluateBudgets(updated, budgets);
    const persisted = { ...updated, alerts: evaluation.nextAlerts };
    try {
      await writeMetricsHistory(persisted, { previousCommit });
      emitReport(formatBudgetReport(evaluation, entry, budgets));
      if (!evaluation.passed) process.exit(1);
      return;
    } catch (error) {
      if (attempt === 3 || !isGitLeaseConflictError(error)) throw error;
      console.error(`Retrying metrics push after lease conflict (attempt ${attempt}/3): ${formatGitErrorSummary(error)}`);
    }
  }
}

async function seedHistory(limit = 30) {
  const token = process.env.GITHUB_TOKEN;
  const repo = process.env.GITHUB_REPOSITORY;
  if (!token || !repo) throw new Error("GITHUB_TOKEN and GITHUB_REPOSITORY are required");
  const boundedLimit = Math.max(1, Math.min(50, Number(limit) || 30));
  const budgets = loadCiBudgets();
  const listing = await githubRead(
    `/repos/${repo}/actions/workflows/ci.yml/runs?event=pull_request&status=completed&per_page=${boundedLimit}`,
    token,
  );
  const successfulRuns = (listing.workflow_runs ?? [])
    .filter((run) => run.conclusion === "success" && run.head_repository?.full_name === repo)
    .reverse();

  const { history: initial, previousCommit } = await readMetricsHistory();
  let current = initial;
  let latestEntry = null;
  for (const run of successfulRuns) {
    if (current.runs.some((existing) => Number(existing.runId) === Number(run.id))) continue;
    const jobs = await listRunJobs(repo, String(run.id), token);
    const entry = summarizeRunMetrics(run, jobs);
    if (entry) {
      current = appendHistoryEntry(current, entry, budgets.maxHistoryEntries);
      latestEntry = entry;
    }
  }
  const evaluation = evaluateBudgets(current, budgets);
  // Seeding initializes historical baselines without consuming cooldowns or failing.
  await writeMetricsHistory(current, { previousCommit });
  emitReport(formatBudgetReport(evaluation, latestEntry ?? current.runs.at(-1) ?? null, budgets));
}

async function reportOnly() {
  const budgets = loadCiBudgets();
  const { history } = await readMetricsHistory();
  const evaluation = evaluateBudgets(history, budgets);
  emitReport(formatBudgetReport(evaluation, history.runs.at(-1) ?? null, budgets));
}

if (isCliMain(import.meta.url)) {
  const [command, arg] = process.argv.slice(2);
  if (command === "record-and-check" && /^\d+$/u.test(arg ?? "")) {
    await recordAndCheck(arg);
  } else if (command === "seed") {
    await seedHistory(arg);
  } else if (command === "report") {
    await reportOnly();
  } else {
    console.error("Usage: node scripts/ci-budget.mjs record-and-check <ci-run-id> | seed [count] | report");
    process.exit(2);
  }
}
