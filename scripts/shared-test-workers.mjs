import { spawn } from "node:child_process";
import path from "node:path";
import process from "node:process";
import { run } from "node:test";

/**
 * Spawns a child Node process capturing stdout/stderr so parallel shared-worker
 * test runners print clean summaries on pass and full failure output on failure.
 */
export function spawnCapturedNode(args, { cwd, env = process.env } = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, args, {
      cwd,
      env,
      stdio: ["ignore", "pipe", "pipe"],
    });
    let stdout = "";
    let stderr = "";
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

/**
 * Runs a batch of test files inside a single shared-worker process
 * (`isolation: "none"`) and reports concise summary/failure lines.
 */
export async function runSharedWorkerBatch({
  files,
  label,
  baseDir,
  concurrency = false,
}) {
  let passed = 0;
  let failed = 0;
  let skipped = 0;
  const failures = [];
  const stream = run({ files, isolation: "none", concurrency });
  for await (const event of stream) {
    if (event.type === "test:pass") {
      if (event.data.skip) skipped += 1;
      else passed += 1;
    } else if (event.type === "test:fail") {
      failed += 1;
      const cause = event.data.details?.error;
      failures.push({
        file: event.data.file && baseDir ? path.relative(baseDir, event.data.file) : (event.data.file ?? ""),
        name: event.data.name,
        message: cause?.stack ?? cause?.message ?? String(cause ?? "test failed"),
      });
    }
  }
  for (const failure of failures) {
    console.error(`FAIL ${failure.file} :: ${failure.name}\n${failure.message}`);
  }
  process.stdout.write(
    `[${label}] files=${files.length} pass=${passed} fail=${failed} skip=${skipped}\n`,
  );
  return { passed, failed, skipped };
}

/**
 * Distributes `files` round-robin into `workerCount` buckets, placing items
 * matching `isHeavy` across distinct buckets first to minimize tail latency.
 */
export function distributeTestBuckets(files, workerCount, isHeavy) {
  const buckets = Array.from({ length: workerCount }, () => []);
  const ordered = [...files].sort((left, right) => {
    const heavyLeft = isHeavy(left) ? 0 : 1;
    const heavyRight = isHeavy(right) ? 0 : 1;
    if (heavyLeft !== heavyRight) return heavyLeft - heavyRight;
    return left.localeCompare(right);
  });
  for (let index = 0; index < ordered.length; index += 1) {
    buckets[index % workerCount].push(ordered[index]);
  }
  return buckets.filter((bucket) => bucket.length > 0);
}

/**
 * Collects results from parallel worker promises, forwarding captured output
 * only for failing workers.
 */
export function reportFailedWorkerResults(results) {
  let hasFailure = false;
  for (const result of results) {
    if (result.code !== 0) {
      hasFailure = true;
      if (result.stdout) process.stdout.write(result.stdout);
      if (result.stderr) process.stderr.write(result.stderr);
    }
  }
  return hasFailure;
}
