#!/usr/bin/env node
import { spawn } from "node:child_process";
import { readdirSync, readFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

const webDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SKIP_DIRS = new Set(["node_modules", ".next", ".open-next", "e2e", "dist", "coverage"]);
const TEST_FILE_RE = /\.test\.(?:cjs|mjs|js)$/u;
// Files that register top-level hooks or mutate process/global state keep full process isolation.
const ISOLATION_RE = /\b(?:globalThis\.|global\.|process\.env\b|process\.chdir\b|Module\._resolveFilename|Module\._extensions|test\.(?:before|after|beforeEach|afterEach)\s*\()|^\s*(?:before|after|beforeEach|afterEach)\s*\(/mu;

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

function runNodeTest(args) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, ["--test", ...args], {
      cwd: webDir,
      env: process.env,
      stdio: ["ignore", "pipe", "pipe"],
    });
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (chunk) => { stdout += chunk; });
    child.stderr.on("data", (chunk) => { stderr += chunk; });
    child.on("error", reject);
    child.on("close", (code, signal) => resolve({ code: code ?? 1, signal, stdout, stderr }));
  });
}

const explicitArgs = process.argv.slice(2);
if (explicitArgs.length > 0) {
  const result = await runNodeTest(explicitArgs);
  if (result.stdout) process.stdout.write(result.stdout);
  if (result.stderr) process.stderr.write(result.stderr);
  process.exit(result.code);
}

const allFiles = discoverTests(webDir).sort();
const pooled = [];
const isolated = [];
for (const file of allFiles) {
  const source = readFileSync(path.join(webDir, file), "utf8");
  if (ISOLATION_RE.test(source)) isolated.push(file);
  else pooled.push(file);
}

const cpuCount = typeof os.availableParallelism === "function" ? os.availableParallelism() : os.cpus().length;
const poolWorkers = Math.max(1, Math.min(4, cpuCount, pooled.length));
const buckets = Array.from({ length: poolWorkers }, () => []);
pooled.forEach((file, index) => buckets[index % poolWorkers].push(file));

const startedAt = Date.now();
const tasks = [
  ...buckets.filter((b) => b.length > 0).map((files) => runNodeTest(["--test-isolation=none", ...files])),
  ...(isolated.length > 0 ? [runNodeTest(isolated)] : []),
];
const results = await Promise.all(tasks);

let totalTests = 0;
let totalPass = 0;
let totalFail = 0;
let failed = false;

for (const result of results) {
  if (result.code !== 0) {
    failed = true;
    if (result.stdout) process.stdout.write(result.stdout);
    if (result.stderr) process.stderr.write(result.stderr);
  }
  const testsMatch = result.stdout.match(/^[ℹ#]\s+tests\s+(\d+)/mu);
  const passMatch = result.stdout.match(/^[ℹ#]\s+pass\s+(\d+)/mu);
  const failMatch = result.stdout.match(/^[ℹ#]\s+fail\s+(\d+)/mu);
  if (testsMatch) totalTests += Number(testsMatch[1]);
  if (passMatch) totalPass += Number(passMatch[1]);
  if (failMatch) totalFail += Number(failMatch[1]);
}

const elapsedMs = Date.now() - startedAt;
console.log(
  `[web-unit] ${allFiles.length} files (${pooled.length} pooled in ${poolWorkers} workers, ${isolated.length} isolated): `
  + `${totalPass}/${totalTests} passed, ${totalFail} failed in ${elapsedMs}ms`,
);
process.exit(failed ? 1 : 0);
