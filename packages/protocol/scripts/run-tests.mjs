import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

import {
  distributeTestBuckets,
  reportFailedWorkerResults,
  runSharedWorkerBatch,
  spawnCapturedNode,
} from "../../../scripts/shared-test-workers.mjs";
import { partitionCachedTests } from "../../../scripts/test-content-cache.mjs";

const scriptPath = fileURLToPath(import.meta.url);
const packageRoot = path.resolve(path.dirname(scriptPath), "..");
const repositoryRoot = path.resolve(packageRoot, "../..");
const testDirectory = path.join(packageRoot, "test");

// Tests that patch global state (console/Sentry) stay in isolated processes.
const ISOLATED_TEST_FILES = new Set(["error-reporting.test.mjs"]);
// Wall-clock budget guardrails (`performance.now() < 500ms`) run outside the
// 6-worker CPU batch so scheduler contention under `NODE_V8_COVERAGE` does not
// masquerade as polynomial backtracking.
const SERIAL_TIMING_TEST_FILES = new Set([
  "redos-guardrail.test.mjs",
  "workspace-import-knowledge.test.mjs",
]);

function discoverTestFiles(cliArgs) {
  if (cliArgs.length > 0) {
    return cliArgs.map((arg) => path.resolve(packageRoot, arg));
  }
  return fs
    .readdirSync(testDirectory)
    .filter((name) => /\.test\.[cm]?js$/u.test(name))
    .sort()
    .map((name) => path.join(testDirectory, name));
}

async function runBatchWorker(files) {
  const { failed } = await runSharedWorkerBatch({
    files,
    label: "protocol-test-batch",
    baseDir: packageRoot,
    concurrency: false,
  });
  process.exit(failed > 0 ? 1 : 0);
}

async function main() {
  const args = process.argv.slice(2);
  if (args[0] === "--worker") {
    await runBatchWorker(args.slice(1));
    return;
  }

  const startedAt = Date.now();
  const allFiles = discoverTestFiles(args);
  const cachePlan = args.length === 0
    ? partitionCachedTests({
        rootDir: repositoryRoot,
        scope: "protocol-unit",
        files: allFiles.map((file) => path.relative(repositoryRoot, file).replaceAll("\\", "/")),
        extraFiles: ["packages/protocol/scripts/run-tests.mjs"],
      })
    : { enabled: false, cachedFiles: [], uncachedFiles: [], recordPassed() {} };
  const activeFiles = cachePlan.enabled
    ? cachePlan.uncachedFiles.map((file) => path.resolve(repositoryRoot, file))
    : allFiles;
  if (cachePlan.enabled) {
    console.log(
      `[protocol-tests] content cache: ${cachePlan.cachedFiles.length}/${allFiles.length} unchanged, `
        + `${activeFiles.length} to run`,
    );
    if (activeFiles.length === 0) return;
  }

  const isolated = [];
  const serialTiming = [];
  const batchable = [];
  for (const file of activeFiles) {
    const base = path.basename(file);
    if (ISOLATED_TEST_FILES.has(base)) isolated.push(file);
    else if (SERIAL_TIMING_TEST_FILES.has(base)) serialTiming.push(file);
    else batchable.push(file);
  }

  const workerCount = Math.min(
    Math.max(1, batchable.length),
    Math.max(1, Math.min(6, os.availableParallelism?.() || os.cpus().length || 2)),
  );
  // Spread the heavier page-document corpus files across distinct workers first.
  const buckets = batchable.length > 0
    ? distributeTestBuckets(
        batchable,
        workerCount,
        (file) => path.basename(file).startsWith("page-document"),
      )
    : [];

  const jobs = [
    ...buckets.map((bucket) => spawnCapturedNode([scriptPath, "--worker", ...bucket], { cwd: packageRoot })),
    ...isolated.map((file) => spawnCapturedNode(["--test", file], { cwd: packageRoot })),
  ];

  const results = await Promise.all(jobs);
  for (const file of serialTiming) {
    results.push(await spawnCapturedNode(["--test", file], { cwd: packageRoot }));
  }
  const hasFailure = reportFailedWorkerResults(results);
  const seconds = ((Date.now() - startedAt) / 1000).toFixed(2);
  console.log(
    `[protocol-tests] ${activeFiles.length} files (${buckets.length} shared workers + ${isolated.length + serialTiming.length} isolated) `
      + `${hasFailure ? "FAILED" : "PASSED"} in ${seconds}s`,
  );
  if (hasFailure) process.exit(1);
  cachePlan.recordPassed();
}

await main();
