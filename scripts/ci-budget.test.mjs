import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import { parse } from "yaml";

import {
  appendHistoryEntry,
  emptyMetricsHistory,
  evaluateBudgets,
  evaluateHubSuiteGuardrails,
  formatBudgetReport,
  isLedgerSkippedJob,
  loadCiBudgets,
  normalizeBudgetJobName,
  percentile,
  summarizeRunMetrics,
} from "./ci-budget.mjs";

function makeJob(name, startOffsetSec, durationSec, { conclusion = "success", createdOffsetSec = 20, steps = undefined } = {}) {
  const base = Date.parse("2026-12-04T20:00:00Z");
  return {
    name,
    conclusion,
    created_at: new Date(base + createdOffsetSec * 1000).toISOString(),
    started_at: new Date(base + startOffsetSec * 1000).toISOString(),
    completed_at: new Date(base + (startOffsetSec + durationSec) * 1000).toISOString(),
    ...(steps ? { steps } : {}),
  };
}

function makeFastRun(id, { hasHub = false, jobs = {}, queueMaxSec = 4, hubShardSkewSec = null, createdMinute = id } = {}) {
  const createdAt = new Date(Date.parse("2026-12-04T00:00:00Z") + createdMinute * 60_000).toISOString();
  const entries = Object.entries(jobs);
  let activeCriticalSec = 0;
  let criticalJob = "node-tests";
  for (const [name, sec] of entries) {
    if (sec > activeCriticalSec) {
      activeCriticalSec = sec;
      criticalJob = name;
    }
  }
  return {
    runId: id,
    sha: `${String(id).padStart(8, "0")}${"a".repeat(32)}`,
    event: "pull_request",
    branch: `feat/pr-${id}`,
    url: `https://github.com/LambdaLabsHQ/xmatrix/actions/runs/${id}`,
    createdAt,
    updatedAt: createdAt,
    tier: "fast",
    hasHub,
    wallSec: activeCriticalSec + queueMaxSec + 25,
    queueMedianSec: queueMaxSec,
    queueMaxSec,
    activeCriticalSec,
    criticalJob,
    jobs,
    hubShardSkewSec,
    hubShardSpreadSec: hubShardSkewSec === null ? null : hubShardSkewSec + 5,
  };
}

test("normalizeBudgetJobName strips caller prefixes and skips control/placeholder jobs", () => {
  assert.equal(normalizeBudgetJobName("validate / hub (2/4)"), "hub (2/4)");
  assert.equal(normalizeBudgetJobName("web-build"), "web-build");
  assert.equal(normalizeBudgetJobName("changes"), null);
  assert.equal(normalizeBudgetJobName("ci"), null);
  assert.equal(normalizeBudgetJobName("matrix.name"), null);
  assert.equal(normalizeBudgetJobName("needs.changes.outputs.tier == 'fast' && 'rust-clippy' || 'rust-cli'"), null);
});

test("isLedgerSkippedJob identifies fast ledger stubs without misclassifying executed jobs", () => {
  assert.equal(
    isLedgerSkippedJob({
      steps: [
        { name: "Reuse a passing result for identical content", conclusion: "success" },
        { name: "Run shared Node checks", conclusion: "skipped" },
      ],
    }),
    true,
  );
  assert.equal(
    isLedgerSkippedJob({
      steps: [
        { name: "Reuse a passing result for identical content", conclusion: "success" },
        { name: "Run shared Node checks", conclusion: "success" },
      ],
    }),
    false,
  );
});

test("split Clippy keeps one critical-path budget sample and both queue delays regardless of job order", () => {
  const run = { id: 42002, event: "pull_request", conclusion: "success" };
  const targets = [
    makeJob("validate / rust-clippy-windows", 24, 78),
    makeJob("rust-clippy-linux", 41, 55),
  ];
  for (const jobs of [targets, targets.toReversed()]) {
    const sample = summarizeRunMetrics(run, jobs);
    assert.equal(sample.jobs["rust-clippy"], 78);
    assert.equal(sample.activeCriticalSec, 78);
    assert.equal(sample.criticalJob, "rust-clippy-windows");
    assert.equal(sample.queueMaxSec, 21);
    assert.equal(sample.queueMedianSec, 4);
  }
});

test("summarizeRunMetrics separates queue delay from active execution, computes Hub shard skew, and ignores ledger stubs", () => {
  const base = Date.parse("2026-12-04T20:00:00Z");
  const run = {
    id: 42001,
    event: "pull_request",
    conclusion: "success",
    head_sha: "abcdef1234567890abcdef1234567890abcdef12",
    head_branch: "feat/example",
    html_url: "https://github.com/LambdaLabsHQ/xmatrix/actions/runs/42001",
    created_at: new Date(base).toISOString(),
    updated_at: new Date(base + 240_000).toISOString(),
  };
  const jobs = [
    makeJob("changes", 2, 18, { createdOffsetSec: 0 }),
    // Queue delay: started at +23s after changes completed at +20s => 3s queue.
    makeJob("node-tests", 23, 80),
    // Ledger-skipped stub should not overwrite or distort active execution timings.
    makeJob("node-tests (static)", 23, 8, {
      steps: [
        { name: "Reuse a passing result for identical content", conclusion: "success" },
        { name: "Run shared Node checks", conclusion: "skipped" },
      ],
    }),
    makeJob("hub (static)", 24, 90),
    makeJob("hub (1/4)", 25, 100),
    makeJob("hub (2/4)", 25, 105),
    makeJob("hub (3/4)", 25, 110),
    makeJob("hub (4/4)", 65, 145), // 45s queue delay, 145s active; median of [100,105,110,145] is 105 => skew 40s.
    makeJob("desktop", 20, 0, { conclusion: "skipped" }),
    makeJob("ci", 210, 10, { createdOffsetSec: 210 }),
  ];

  const entry = summarizeRunMetrics(run, jobs);
  assert.ok(entry);
  assert.equal(entry.hasHub, true);
  assert.equal(entry.activeCriticalSec, 145);
  assert.equal(entry.criticalJob, "hub (4/4)");
  assert.equal(entry.queueMaxSec, 45);
  assert.equal(entry.queueMedianSec, 5);
  assert.equal(entry.wallSec, 220);
  assert.equal(entry.jobs["node-tests"], 80);
  assert.equal(entry.jobs["node-tests (static)"], undefined);
  assert.equal(entry.jobs["hub-shard-max"], 145);
  assert.equal(entry.hubShardSkewSec, 40);
  assert.equal(entry.hubShardSpreadSec, 45);

  // Non-PR and failed runs are excluded from fast-tier sliding windows.
  assert.equal(summarizeRunMetrics({ ...run, event: "push" }, jobs), null);
  assert.equal(summarizeRunMetrics({ ...run, conclusion: "failure" }, jobs), null);

  // Unsharded `hub (tests)` fast-tier runs are recorded as Hub samples.
  const unshardedEntry = summarizeRunMetrics(run, [
    makeJob("changes", 2, 18, { createdOffsetSec: 0 }),
    makeJob("hub (tests)", 24, 102),
    makeJob("ci", 130, 5, { createdOffsetSec: 130 }),
  ]);
  assert.ok(unshardedEntry);
  assert.equal(unshardedEntry.hasHub, true);
  assert.equal(unshardedEntry.jobs["hub (tests)"], 102);
  assert.equal(unshardedEntry.criticalJob, "hub (tests)");
});

test("appendHistoryEntry deduplicates by runId, sorts chronologically, and bounds length", () => {
  let history = emptyMetricsHistory();
  history = appendHistoryEntry(history, makeFastRun(2, { createdMinute: 20, jobs: { "node-tests": 70 } }), 2);
  history = appendHistoryEntry(history, makeFastRun(1, { createdMinute: 10, jobs: { "node-tests": 60 } }), 2);
  history = appendHistoryEntry(history, makeFastRun(3, { createdMinute: 30, jobs: { "node-tests": 80 } }), 2);
  history = appendHistoryEntry(history, makeFastRun(3, { createdMinute: 30, jobs: { "node-tests": 82 } }), 2);
  assert.deepEqual(history.runs.map((item) => [item.runId, item.jobs["node-tests"]]), [[2, 70], [3, 82]]);
});

function makeBudgets(fastTier) {
  return {
    schemaVersion: 1,
    windowSize: 6,
    minSamples: 4,
    baselineWindowSize: 6,
    cooldownHours: 24,
    stepRegression: { ratio: 0.15, minIncreaseSec: 15 },
    ratchetMargin: { ratio: 0.2, minDropSec: 15 },
    hubShardSkewSec: 25,
    queueP90NoticeSec: 180,
    fastTier,
  };
}

test("evaluateBudgets fires on sliding P50 budget breach, suppresses within cooldown, and re-fires after cooldown", () => {
  const budgets = makeBudgets({
    withoutHubActiveP50Sec: 150,
    withHubActiveP50Sec: 165,
    jobsP50Sec: { "web-build": 120 },
  });
  let history = emptyMetricsHistory();
  for (let i = 1; i <= 5; i += 1) {
    history = appendHistoryEntry(history, makeFastRun(i, { jobs: { "web-build": 140 }, queueMaxSec: 200 }));
  }

  const first = evaluateBudgets(history, budgets, { nowIso: "2026-12-04T10:00:00Z" });
  assert.equal(first.passed, false);
  assert.deepEqual(first.activeAlerts.map((alert) => alert.id), ["budget:job:web-build"]);
  assert.equal(first.suppressedAlerts.length, 0);
  // Queue capacity notice is surfaced separately and does not fail code budgets by itself.
  assert.equal(first.queueNotice.overNotice, true);

  // Within 24h cooldown: breach is suppressed so repeated PRs do not spam wakes.
  const withinCooldown = evaluateBudgets(
    { ...history, alerts: first.nextAlerts },
    budgets,
    { nowIso: "2026-12-04T22:00:00Z" },
  );
  assert.equal(withinCooldown.passed, true);
  assert.equal(withinCooldown.activeAlerts.length, 0);
  assert.deepEqual(withinCooldown.suppressedAlerts.map((alert) => alert.id), ["budget:job:web-build"]);

  // After 24h cooldown expires while still breached: fires again.
  const afterCooldown = evaluateBudgets(
    { ...history, alerts: first.nextAlerts },
    budgets,
    { nowIso: "2026-12-05T11:00:00Z" },
  );
  assert.equal(afterCooldown.passed, false);
  assert.deepEqual(afterCooldown.activeAlerts.map((alert) => alert.id), ["budget:job:web-build"]);
});

test("evaluateBudgets catches step regressions below hard budget, Hub shard skew, and ratchet opportunities", () => {
  const budgets = makeBudgets({
    withoutHubActiveP50Sec: 200,
    withHubActiveP50Sec: 200,
    jobsP50Sec: {
      "node-tests": 120,
      "web-unit": 140,
    },
  });
  let history = emptyMetricsHistory();
  // Baseline window (6 runs): node-tests ~70s, web-unit ~80s.
  for (let i = 1; i <= 6; i += 1) {
    history = appendHistoryEntry(history, makeFastRun(i, {
      hasHub: true,
      jobs: { "node-tests": 70, "web-unit": 80 },
      hubShardSkewSec: 10,
    }));
  }
  // Recent window (6 runs): node-tests stepped up to 95s (+25s / +36%, still under 120s budget!),
  // web-unit stayed at 80s (43% under 140s budget -> ratchet opportunity),
  // hub shard skew rose to 35s (> 25s budget).
  for (let i = 7; i <= 12; i += 1) {
    history = appendHistoryEntry(history, makeFastRun(i, {
      hasHub: true,
      jobs: { "node-tests": 95, "web-unit": 80 },
      hubShardSkewSec: 35,
    }));
  }

  const result = evaluateBudgets(history, budgets, { nowIso: "2026-12-04T21:00:00Z" });
  assert.equal(result.passed, false);
  const alertIds = result.activeAlerts.map((alert) => alert.id).sort();
  assert.deepEqual(alertIds, [
    "budget:hub-shard-skew",
    "regression:fast-with-hub",
    "regression:job:node-tests",
  ]);
  assert.ok(result.ratchetOpportunities.some((item) => item.metric === "job:web-unit" && item.suggestedBudgetSec === 95));

  const markdown = formatBudgetReport(result, history.runs.at(-1), budgets);
  assert.match(markdown, /BREACH — ACTION REQUIRED/u);
  assert.match(markdown, /regression:job:node-tests/u);
  assert.match(markdown, /Ratchet opportunities/u);
});

test("evaluateHubSuiteGuardrails flags slow test files and timing-history drift deterministically", () => {
  const fileResults = [
    { file: "test/fast.test.mjs", status: "passed", durationMs: 2_500 },
    { file: "test/slow-b.e2e.mjs", status: "passed", durationMs: 41_200 },
    { file: "test/slow-a.e2e.mjs", status: "passed", durationMs: 55_000 },
    { file: "test/failed.test.mjs", status: "failed", durationMs: 60_000 },
    { file: "test/new-1.test.mjs", status: "passed", durationMs: 1_000 },
    { file: "test/new-2.test.mjs", status: "passed", durationMs: 1_000 },
    { file: "test/skipped.test.mjs", status: "not_run", durationMs: null },
  ];
  const timingHistory = {
    files: {
      "test/fast.test.mjs": { durationMs: 2_000 },
      "test/slow-a.e2e.mjs": { durationMs: 40_000 },
      "test/slow-b.e2e.mjs": { durationMs: 30_000 },
      "test/failed.test.mjs": { durationMs: 5_000 },
    },
  };
  const guardrails = evaluateHubSuiteGuardrails(fileResults, timingHistory, { warnSec: 35, maxUntrackedFiles: 1 });
  assert.deepEqual(guardrails.slowFiles, [
    { file: "test/slow-a.e2e.mjs", durationSec: 55 },
    { file: "test/slow-b.e2e.mjs", durationSec: 41.2 },
  ]);
  assert.deepEqual(guardrails.untrackedFiles, ["test/new-1.test.mjs", "test/new-2.test.mjs"]);
  assert.equal(guardrails.untrackedExceeded, true);
  assert.equal(percentile([10, 20, 30, 40], 0.5), 20);
});

test("checked-in ci-budgets.json and ci-budget.yml enforce trusted default-branch execution", () => {
  const budgets = loadCiBudgets();
  assert.equal(budgets.schemaVersion, 1);
  assert.ok(budgets.windowSize >= budgets.minSamples);
  assert.ok(budgets.cooldownHours >= 1);
  assert.ok(budgets.fastTier.withoutHubActiveP50Sec > 0);
  assert.ok(budgets.fastTier.withHubActiveP50Sec > 0);

  const workflow = parse(fs.readFileSync(new URL("../.github/workflows/ci-budget.yml", import.meta.url), "utf8"));
  assert.equal(workflow.name, "CI Budget");
  assert.deepEqual(workflow.on.workflow_run.workflows, ["CI"]);
  assert.deepEqual(workflow.on.workflow_run.types, ["completed"]);
  assert.equal(workflow.permissions.contents, "write");
  assert.equal(workflow.permissions.actions, "read");
  assert.equal(workflow.concurrency.group, "ci-budget");
  const checkout = workflow.jobs.evaluate.steps.find((step) => step.uses?.startsWith("actions/checkout@"));
  assert.equal(checkout.with.ref, "${{ github.event.repository.default_branch }}");
});
