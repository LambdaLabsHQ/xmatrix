import { readdirSync, readFileSync } from "node:fs";
import { spawn, spawnSync } from "node:child_process";
import os from "node:os";
import { dirname, join } from "node:path";
import process from "node:process";
import { run } from "node:test";
import { spec } from "node:test/reporters";
import { fileURLToPath } from "node:url";

import { runIfInvoked } from "./cli.mjs";
import { partitionCachedTests } from "../../../scripts/test-content-cache.mjs";

const scriptPath = fileURLToPath(import.meta.url);
const packageRoot = dirname(dirname(scriptPath));
const repositoryRoot = dirname(dirname(packageRoot));
const testDirectory = join(packageRoot, "test");

// Heavier SQL-parsing unit files are scheduled across distinct shared workers
// first so no single worker holds the tail of a full or partial db-unit run.
const HEAVY_UNIT_FILES = new Set([
  "test/channel-capability-sql.test.mjs",
  "test/contract-readers.test.mjs",
  "test/channel-create-hotpath.test.mjs",
  "test/sql-parameter-contract.test.mjs",
  "test/message-agent-targets.test.mjs",
  "test/migrations.test.mjs",
  "test/runtime-control.test.mjs",
]);

// These fixtures wipe shared tables on the shared integration database, so they
// must run one file at a time after the parallel PostgreSQL files.
const SERIAL_POSTGRES_TESTS = Object.freeze([
  "channel-catalog-postgres.test.mjs",
  "agent-launch-postgres.test.mjs",
  "agent-registration-quota-probe-postgres.test.mjs",
  "registration-quota-scopes-postgres.test.mjs",
  "registration-quota-waiters-postgres.test.mjs",
]);

// Owned by `packages/db`'s `test:postgres` two-cluster runner (scripts/test-dingtalk-crossdb.mjs).
const EXTERNAL_POSTGRES_TESTS = Object.freeze([
  "dingtalk-crossdb-postgres.test.mjs",
]);

// Pre-existing PostgreSQL integration files that were never registered in the
// former hardcoded list and drifted against later migrations before auto-discovery
// was enabled. New PostgreSQL tests are discovered automatically and must not be
// added here; remove entries as their owning areas repair them.
export const QUARANTINED_POSTGRES_TESTS = Object.freeze([
  "activation-report-postgres.test.mjs",
  "agent-registration-environment-postgres.test.mjs",
  "dingtalk-effects-postgres.test.mjs",
  "direct-conversation-purge-postgres.test.mjs",
  "harness-named-models-migration-postgres.test.mjs",
  "message-instance-attention-postgres.test.mjs",
  "message-invocation-selections-postgres.test.mjs",
  "message-preflight-lock-postgres.test.mjs",
  "natural-key-reservations-postgres.test.mjs",
  "trace-access-postgres.test.mjs",
]);

// The package check has no database, so integration() is test.skip. Node still
// starts a process and loads the client for every matched file. Files with no
// direct test() call are that gate only; the Hub suite runs them for real.
export function declaresUngatedTest(source) {
  return /\btest(?:\.(?:skip|only))?\s*\(/u.test(source);
}

export function declaresPostgresTest(source) {
  return /\bintegration\s*\(/u.test(source)
    || /\bXMATRIX_(?:TEST_POSTGRES_URL|REQUIRE_POSTGRES_TEST)\b/u.test(source);
}

export function postgresConfigured(env = process.env) {
  return Boolean(env.XMATRIX_TEST_POSTGRES_URL?.trim() || env.XMATRIX_REQUIRE_POSTGRES_TEST === "true");
}

export function packageTestFiles(env = process.env) {
  return readdirSync(testDirectory)
    .filter((name) => name.endsWith(".test.mjs"))
    .sort()
    .filter((name) => postgresConfigured(env) || declaresUngatedTest(readFileSync(join(testDirectory, name), "utf8")))
    .map((name) => join("test", name));
}

export function postgresSuitePlan() {
  const discovered = readdirSync(testDirectory)
    .filter((name) => name.endsWith(".test.mjs") && name !== "package-tests.test.mjs")
    .sort()
    .filter((name) => declaresPostgresTest(readFileSync(join(testDirectory, name), "utf8")));
  const discoveredSet = new Set(discovered);
  const serialSet = new Set(SERIAL_POSTGRES_TESTS);
  const externalSet = new Set(EXTERNAL_POSTGRES_TESTS);
  const quarantinedSet = new Set(QUARANTINED_POSTGRES_TESTS);
  for (const [label, list] of [
    ["serial", SERIAL_POSTGRES_TESTS],
    ["external", EXTERNAL_POSTGRES_TESTS],
    ["quarantined", QUARANTINED_POSTGRES_TESTS],
  ]) {
    for (const name of list) {
      if (!discoveredSet.has(name)) {
        throw new Error(`Listed ${label} PostgreSQL test is not a discovered PostgreSQL test: ${name}`);
      }
    }
  }
  const parallel = discovered
    .filter((name) => !serialSet.has(name) && !externalSet.has(name) && !quarantinedSet.has(name))
    .map((name) => join("packages", "db", "test", name));
  const serial = SERIAL_POSTGRES_TESTS.map((name) => join("packages", "db", "test", name));
  return Object.freeze({
    parallel: Object.freeze(parallel),
    serial: Object.freeze(serial),
    external: EXTERNAL_POSTGRES_TESTS,
    quarantined: QUARANTINED_POSTGRES_TESTS,
  });
}

function commandChunks(files) {
  const chunks = [];
  let current = [];
  let length = "node --test ".length;
  for (const file of files) {
    if (current.length > 0 && length + file.length + 1 > 6000) {
      chunks.push(current);
      current = [];
      length = "node --test ".length;
    }
    current.push(file);
    length += file.length + 1;
  }
  if (current.length > 0) chunks.push(current);
  return chunks;
}

function spawnWorker(files) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [scriptPath, "--worker", ...files], {
      cwd: packageRoot,
      env: process.env,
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

async function runSharedUnitFilesInProcess(files, { quiet = false } = {}) {
  let passed = 0;
  let failed = 0;
  let skipped = 0;
  const failures = [];
  const stream = run({
    files: files.map((file) => join(packageRoot, file)),
    isolation: "none",
    concurrency: 1,
  });
  if (quiet) {
    for await (const event of stream) {
      if (event.type === "test:pass") {
        if (event.data.skip) skipped += 1;
        else passed += 1;
      } else if (event.type === "test:fail") {
        failed += 1;
        const cause = event.data.details?.error;
        failures.push({
          file: event.data.file ?? "",
          name: event.data.name,
          message: cause?.stack ?? cause?.message ?? String(cause ?? "test failed"),
        });
      }
    }
    for (const failure of failures) {
      console.error(`FAIL ${failure.file} :: ${failure.name}\n${failure.message}`);
    }
    process.stdout.write(
      `[db-unit-batch] files=${files.length} pass=${passed} fail=${failed} skip=${skipped}\n`,
    );
    if (failed > 0) process.exit(1);
    return;
  }
  stream.on("test:fail", () => {
    failed += 1;
  });
  const reported = stream.compose(new spec());
  for await (const chunk of reported) {
    process.stdout.write(chunk);
  }
  if (failed > 0) process.exit(1);
}

async function runSharedUnitFiles(files) {
  const maxWorkers = Math.max(1, Math.min(3, os.availableParallelism?.() || os.cpus().length || 2));
  if (files.length < 16 || maxWorkers <= 1) {
    await runSharedUnitFilesInProcess(files);
    return;
  }
  const startedAt = Date.now();
  const workerCount = Math.min(maxWorkers, files.length);
  const buckets = Array.from({ length: workerCount }, () => []);
  const ordered = [...files].sort((left, right) => {
    const heavyLeft = HEAVY_UNIT_FILES.has(left) ? 0 : 1;
    const heavyRight = HEAVY_UNIT_FILES.has(right) ? 0 : 1;
    if (heavyLeft !== heavyRight) return heavyLeft - heavyRight;
    return left.localeCompare(right);
  });
  for (let index = 0; index < ordered.length; index += 1) {
    buckets[index % workerCount].push(ordered[index]);
  }
  const results = await Promise.all(
    buckets.filter((bucket) => bucket.length > 0).map((bucket) => spawnWorker(bucket)),
  );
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
    `[db-unit] ${files.length} files (${results.length} shared workers) ${hasFailure ? "FAILED" : "PASSED"} in ${seconds}s`,
  );
  if (hasFailure) process.exit(1);
}

async function main() {
  const args = process.argv.slice(2);
  if (args[0] === "--worker") {
    await runSharedUnitFilesInProcess(args.slice(1), { quiet: true });
    return;
  }
  const files = packageTestFiles();
  if (files.length === 0) throw new Error("No package tests selected");
  if (!postgresConfigured() && process.env.XMATRIX_DB_TEST_ISOLATION !== "process") {
    const cachePlan = partitionCachedTests({
      rootDir: repositoryRoot,
      scope: "db-unit",
      files: files.map((file) => join("packages", "db", file).replaceAll("\\", "/")),
      extraFiles: ["packages/db/scripts/package-tests.mjs"],
    });
    const activeFiles = cachePlan.enabled
      ? cachePlan.uncachedFiles.map((file) => file.slice("packages/db/".length))
      : files;
    if (cachePlan.enabled) {
      console.log(
        `[db-unit] content cache: ${cachePlan.cachedFiles.length}/${files.length} unchanged, `
          + `${activeFiles.length} to run`,
      );
      if (activeFiles.length === 0) return;
    }
    await runSharedUnitFiles(activeFiles);
    cachePlan.recordPassed();
    return;
  }
  for (const chunk of commandChunks(files)) {
    const child = spawnSync(process.execPath, ["--test", ...chunk], {
      cwd: packageRoot,
      stdio: "inherit",
      env: process.env,
    });
    if (child.error) throw child.error;
    if (child.status !== 0) process.exit(child.status ?? 1);
  }
}

runIfInvoked(import.meta.url, main);
