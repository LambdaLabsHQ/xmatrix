#!/usr/bin/env node
import { spawn } from "node:child_process";
import { readdirSync, readFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import process from "node:process";
import { run as runNodeTestStream } from "node:test";
import { fileURLToPath } from "node:url";
import { partitionCachedTests } from "../../../scripts/test-content-cache.mjs";

const runnerFile = fileURLToPath(import.meta.url);
const webDir = path.resolve(path.dirname(runnerFile), "..");
const repoRoot = path.resolve(webDir, "../..");
const SKIP_DIRS = new Set(["node_modules", ".astro", ".cache", "e2e", "dist", "coverage"]);
const TEST_FILE_RE = /\.test\.(?:cjs|mjs|js)$/u;
// Files that register top-level hooks or mutate process/global state keep full process isolation.
const ISOLATION_RE = /\b(?:globalThis\.|global\.|process\.env\b|process\.chdir\b|Module\._resolveFilename|Module\._extensions|test\.(?:before|after|beforeEach|afterEach)\s*\()|^\s*(?:before|after|beforeEach|afterEach)\s*\(/mu;
// Heaviest test files start first on distinct workers so none sit on the tail.
const HEAVY_TEST_ORDER = Object.freeze([
  "src/components/dashboard/channel-block-sync-contract.test.cjs",
  "scripts/browser-transport.test.cjs",
  "scripts/run-check-ci.test.mjs",
  "src/components/dashboard/agent-presence-and-instances.test.cjs",
  "src/components/dashboard/dashboard-ui-guardrails.test.cjs",
  "src/components/dashboard/channel-catalog-and-sync.test.cjs",
  "src/components/dashboard/composer-and-attachments.test.cjs",
  "src/components/dashboard/channel-history-book-contract.test.cjs",
]);
const HEAVY_TEST_RANK = new Map(HEAVY_TEST_ORDER.map((file, index) => [file, index]));
const compileCacheDir = process.env.NODE_COMPILE_CACHE
  || path.join(webDir, "node_modules/.cache/xmatrix-node-compile-cache-v1");
const childEnv = { ...process.env, NODE_COMPILE_CACHE: compileCacheDir };
const testTimeoutMs = Math.max(5_000, Number(process.env.XMATRIX_WEB_UNIT_TEST_TIMEOUT_MS || 60_000));
const minSubprocessTimeoutMs = Math.max(testTimeoutMs + 15_000, 120_000);
const explicitSubprocessTimeoutMs = process.env.XMATRIX_WEB_UNIT_SUBPROCESS_TIMEOUT_MS
  ? Number(process.env.XMATRIX_WEB_UNIT_SUBPROCESS_TIMEOUT_MS)
  : null;
const maxAutoSubprocessTimeoutMs = 300_000;
const perFileSubprocessBudgetMs = 10_000;

function resolveSubprocessTimeoutMs(fileCount) {
  if (explicitSubprocessTimeoutMs !== null && Number.isFinite(explicitSubprocessTimeoutMs)) {
    return Math.max(testTimeoutMs + 15_000, explicitSubprocessTimeoutMs);
  }
  const scaled = Math.max(1, fileCount) * perFileSubprocessBudgetMs;
  return Math.max(minSubprocessTimeoutMs, Math.min(maxAutoSubprocessTimeoutMs, scaled));
}

function compareHeavyFirst(a, b) {
  const rankA = HEAVY_TEST_RANK.get(a) ?? Number.MAX_SAFE_INTEGER;
  const rankB = HEAVY_TEST_RANK.get(b) ?? Number.MAX_SAFE_INTEGER;
  return rankA - rankB || a.localeCompare(b);
}

function discoverTests(dir, out = []) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      if (!SKIP_DIRS.has(entry.name)) discoverTests(path.join(dir, entry.name), out);
    } else if (entry.isFile() && TEST_FILE_RE.test(entry.name)) {
      out.push(path.relative(webDir, path.join(dir, entry.name)));
    }
  }
  return out;
}

function execSubprocess(args, { label = "worker", files = [] } = {}) {
  const timeoutMs = resolveSubprocessTimeoutMs(files.length);
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, args, {
      cwd: webDir,
      env: childEnv,
      stdio: ["ignore", "pipe", "pipe"],
    });
    const out = [];
    const err = [];
    let timedOut = false;
    let killTimer = null;
    const watchdog = setTimeout(() => {
      timedOut = true;
      err.push(
        Buffer.from(
          `\n[web-unit] ${label} timed out after ${timeoutMs}ms (${files.length} files: ${files.join(", ")})\n`,
          "utf8",
        ),
      );
      try {
        child.kill("SIGTERM");
      } catch {
        // Ignore already-exited child.
      }
      killTimer = setTimeout(() => {
        try {
          child.kill("SIGKILL");
        } catch {
          // Ignore already-exited child.
        }
      }, 2_000);
      killTimer.unref();
    }, timeoutMs);
    watchdog.unref();
    child.stdout.on("data", (chunk) => out.push(chunk));
    child.stderr.on("data", (chunk) => err.push(chunk));
    child.on("error", (error) => {
      clearTimeout(watchdog);
      if (killTimer) clearTimeout(killTimer);
      reject(error);
    });
    child.on("close", (code, signal) => {
      clearTimeout(watchdog);
      if (killTimer) clearTimeout(killTimer);
      resolve({
        code: timedOut ? 1 : (code ?? 1),
        signal,
        timedOut,
        label,
        stdout: Buffer.concat(out).toString("utf8"),
        stderr: Buffer.concat(err).toString("utf8"),
      });
    });
  });
}

async function runPooledWorker(relativeFiles) {
  const absFiles = relativeFiles.map((file) => path.resolve(webDir, file));
  let passCount = 0;
  let failCount = 0;
  let lastStarted = "(startup)";
  const startedFiles = new Set();
  const onSigTerm = () => {
    process.stderr.write(
      `[web-unit] pooled worker interrupted at ${lastStarted} (pass=${passCount} fail=${failCount} filesSeen=${startedFiles.size}/${relativeFiles.length})\n`,
    );
    process.exit(143);
  };
  process.on("SIGTERM", onSigTerm);
  for await (
    const event of runNodeTestStream({
      files: absFiles,
      isolation: "none",
      concurrency: false,
      timeout: testTimeoutMs,
    })
  ) {
    if (event.type === "test:start" || event.type === "test:dequeue") {
      const where = event.data.file ? path.relative(webDir, event.data.file) : "unknown";
      if (event.data.file) startedFiles.add(where);
      lastStarted = `${where} > ${event.data.name}`;
    } else if (event.type === "test:pass") {
      if (!event.data.skip) passCount += 1;
    } else if (event.type === "test:fail") {
      failCount += 1;
      const err = event.data.details?.error;
      const where = event.data.file ? path.relative(webDir, event.data.file) : "unknown";
      process.stderr.write(`✖ ${where} > ${event.data.name}\n${err?.stack ?? err?.message ?? String(err)}\n`);
    }
  }
  process.off("SIGTERM", onSigTerm);
  process.stdout.write(`WEB_POOL_SUMMARY pass=${passCount} fail=${failCount}\n`);
  process.exit(failCount > 0 ? 1 : 0);
}

const cliArgs = process.argv.slice(2);
if (cliArgs[0] === "--pooled-worker") {
  await runPooledWorker(cliArgs.slice(1));
} else if (cliArgs.length > 0) {
  const result = await execSubprocess(["--test", ...cliArgs]);
  if (result.stdout) process.stdout.write(result.stdout);
  if (result.stderr) process.stderr.write(result.stderr);
  process.exit(result.code);
} else {
  const allFiles = discoverTests(webDir).sort();
  const repoFiles = allFiles.map((file) => path.posix.join("apps/web", file.replaceAll("\\", "/")));
  const cachePlan = partitionCachedTests({
    rootDir: repoRoot,
    scope: "web-unit",
    files: repoFiles,
    extraFiles: [
      "apps/web/scripts/run-unit-tests.mjs",
      "apps/web/src/components/dashboard/typescript-require.cjs",
      "apps/web/tsconfig.json",
    ],
    skipOpaqueIo: true,
    ignoreOpaqueFiles: [
      "apps/web/src/components/dashboard/typescript-require.cjs",
      "apps/web/scripts/run-check-ci.mjs",
      "scripts/check-unidirectional-ifc.mjs",
      "scripts/check-history-book-ports.mjs",
    ],
  });
  const filesToRun = cachePlan.enabled
    ? cachePlan.uncachedFiles.map((file) => file.slice("apps/web/".length))
    : allFiles;
  if (cachePlan.enabled) {
    console.log(
      `[web-unit] content cache: ${cachePlan.cachedFiles.length}/${allFiles.length} unchanged, `
      + `${filesToRun.length} to run`,
    );
    if (filesToRun.length === 0) {
      process.exit(0);
    }
  }

  const pooled = [];
  const isolated = [];
  for (const file of filesToRun) {
    if (ISOLATION_RE.test(readFileSync(path.join(webDir, file), "utf8"))) isolated.push(file);
    else pooled.push(file);
  }

  pooled.sort(compareHeavyFirst);
  isolated.sort(compareHeavyFirst);

  const cpuCount = typeof os.availableParallelism === "function" ? os.availableParallelism() : os.cpus().length;
  const poolCap = isolated.length > 0 ? Math.max(1, Math.min(4, Math.ceil(cpuCount / 2))) : Math.max(1, Math.min(4, cpuCount));
  const poolWorkers = pooled.length > 0 ? Math.max(1, Math.min(poolCap, pooled.length)) : 0;
  const isoConcurrency = isolated.length > 0
    ? Math.max(1, Math.min(isolated.length, pooled.length > 0 ? Math.max(1, cpuCount - poolWorkers) : cpuCount))
    : 0;
  const buckets = Array.from({ length: poolWorkers }, () => []);
  pooled.forEach((file, index) => buckets[index % poolWorkers].push(file));

  const startedAt = Date.now();
  const results = await Promise.all([
    ...buckets
      .filter((b) => b.length > 0)
      .map((files, index) => execSubprocess([runnerFile, "--pooled-worker", ...files], { label: `pooled#${index + 1}`, files })),
    ...(isolated.length > 0
      ? [
          execSubprocess(
            ["--test", `--test-concurrency=${isoConcurrency}`, `--test-timeout=${testTimeoutMs}`, ...isolated],
            { label: "isolated", files: isolated },
          ),
        ]
      : []),
  ]);

  let totalPass = 0;
  let totalFail = 0;
  let failed = false;

  for (const result of results) {
    if (result.code !== 0) {
      failed = true;
      if (result.stdout) process.stdout.write(result.stdout);
      if (result.stderr) process.stderr.write(result.stderr);
    }
    const poolSummary = result.stdout.match(/WEB_POOL_SUMMARY pass=(\d+) fail=(\d+)/u);
    if (poolSummary) {
      totalPass += Number(poolSummary[1]);
      totalFail += Number(poolSummary[2]);
    } else {
      const passMatch = result.stdout.match(/^[ℹ#]\s+pass\s+(\d+)/mu);
      const failMatch = result.stdout.match(/^[ℹ#]\s+fail\s+(\d+)/mu);
      if (passMatch) totalPass += Number(passMatch[1]);
      if (failMatch) totalFail += Number(failMatch[1]);
    }
  }

  const elapsedMs = Date.now() - startedAt;
  console.log(
    `[web-unit] ${filesToRun.length} files (${pooled.length} pooled in ${poolWorkers} workers, ${isolated.length} isolated): `
    + `${totalPass} passed, ${totalFail} failed in ${elapsedMs}ms`,
  );
  if (!failed) cachePlan.recordPassed();
  process.exit(failed ? 1 : 0);
}
