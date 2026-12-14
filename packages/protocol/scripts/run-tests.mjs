import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import process from "node:process";
import { run } from "node:test";
import { fileURLToPath } from "node:url";

import { partitionCachedTests } from "../../../scripts/test-content-cache.mjs";

const scriptPath = fileURLToPath(import.meta.url);
const packageRoot = path.resolve(path.dirname(scriptPath), "..");
const repositoryRoot = path.resolve(packageRoot, "../..");
const testDirectory = path.join(packageRoot, "test");

// Tests that patch global state (console/Sentry) stay in isolated processes.
const ISOLATED_TEST_FILES = new Set(["error-reporting.test.mjs"]);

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
  let passed = 0;
  let failed = 0;
  let skipped = 0;
  const failures = [];
  const stream = run({ files, isolation: "none", concurrency: false });
  for await (const event of stream) {
    if (event.type === "test:pass") {
      if (event.data.skip) skipped += 1;
      else passed += 1;
    } else if (event.type === "test:fail") {
      failed += 1;
      const cause = event.data.details?.error;
      failures.push({
        file: event.data.file ? path.relative(packageRoot, event.data.file) : "",
        name: event.data.name,
        message: cause?.stack ?? cause?.message ?? String(cause ?? "test failed"),
      });
    }
  }
  for (const failure of failures) {
    console.error(`FAIL ${failure.file} :: ${failure.name}\n${failure.message}`);
  }
  process.stdout.write(
    `[protocol-test-batch] files=${files.length} pass=${passed} fail=${failed} skip=${skipped}\n`,
  );
  process.exit(failed > 0 ? 1 : 0);
}

function spawnChild(args) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, args, {
      cwd: packageRoot,
      env: process.env,
      stdio: ["ignore", "pipe", "pipe"],
    });
    let stderr = "";
    let stdout = "";
    child.stdout.on("data", (chunk) => {
      stdout += chunk.toString();
    });
    child.stderr.on("data", (chunk) => {
      stderr += chunk.toString();
    });
    child.on("error", reject);
    child.on("close", (code, signal) => {
      resolve({ code: code ?? 1, signal, stdout, stderr });
    });
  });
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
  const batchable = [];
  for (const file of activeFiles) {
    if (ISOLATED_TEST_FILES.has(path.basename(file))) isolated.push(file);
    else batchable.push(file);
  }

  const workerCount = Math.min(
    Math.max(1, batchable.length),
    Math.max(1, Math.min(6, os.availableParallelism?.() || os.cpus().length || 2)),
  );
  const buckets = Array.from({ length: workerCount }, () => []);
  // Spread the heavier page-document corpus files across distinct workers first.
  const orderedBatchable = [...batchable].sort((a, b) => {
    const heavyA = path.basename(a).startsWith("page-document") ? 0 : 1;
    const heavyB = path.basename(b).startsWith("page-document") ? 0 : 1;
    if (heavyA !== heavyB) return heavyA - heavyB;
    return a.localeCompare(b);
  });
  for (let index = 0; index < orderedBatchable.length; index += 1) {
    buckets[index % workerCount].push(orderedBatchable[index]);
  }

  const jobs = [
    ...buckets
      .filter((bucket) => bucket.length > 0)
      .map((bucket) => spawnChild([scriptPath, "--worker", ...bucket])),
    ...isolated.map((file) => spawnChild(["--test", file])),
  ];

  const results = await Promise.all(jobs);
  let hasFailure = false;
  for (const result of results) {
    if (result.code !== 0) {
      hasFailure = true;
      if (result.stdout) process.stdout.write(result.stdout);
      if (result.stderr) process.stderr.write(result.stderr);
    }
  }
  const seconds = ((Date.now() - startedAt) / 1000).toFixed(2);
  console.log(
    `[protocol-tests] ${activeFiles.length} files (${buckets.filter((bucket) => bucket.length > 0).length} shared workers + ${isolated.length} isolated) `
      + `${hasFailure ? "FAILED" : "PASSED"} in ${seconds}s`,
  );
  if (hasFailure) process.exit(1);
  cachePlan.recordPassed();
}

await main();
