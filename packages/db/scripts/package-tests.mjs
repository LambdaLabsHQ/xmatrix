import { readdirSync, readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import os from "node:os";
import { dirname, join } from "node:path";
import process from "node:process";
import { run } from "node:test";
import { spec } from "node:test/reporters";
import { fileURLToPath } from "node:url";

import { runIfInvoked } from "./cli.mjs";
import {
  distributeTestBuckets,
  reportFailedWorkerResults,
  runSharedWorkerBatch,
  spawnCapturedNode,
} from "../../../scripts/shared-test-workers.mjs";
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
  "test/sql-parameter-contract.test.mjs",
  "test/message-domain-unit.test.mjs",
  "test/migrations.test.mjs",
  "test/runtime-control.test.mjs",
]);

// Measured hosted-CI wall-clock weights (seconds) for parallel PostgreSQL
// integration files so `run-auto-routing-repro.mjs` packs lanes evenly
// longest-first. Guarded by `package-tests.test.mjs` so renames/consolidations
// cannot silently rot this table.
export const DB_PARALLEL_FILE_WEIGHTS = Object.freeze({
  "page-storage-postgres.test.mjs": 30,
  "index-and-migration-postgres.test.mjs": 24,
  "app-postgres.test.mjs": 23,
  "account-deletion-postgres.test.mjs": 22,
  "message-history-query-postgres.test.mjs": 22,
  "agent-registration-launch-postgres.test.mjs": 19,
  "client-postgres.test.mjs": 15,
  "block-document-postgres.test.mjs": 13,
  "space-postgres.test.mjs": 12,
  "message-lifecycle-postgres.test.mjs": 11,
  "connector-dingtalk-wecom-postgres.test.mjs": 10,
  "content-postgres.test.mjs": 8,
  "machine-operations-postgres.test.mjs": 7,
  "misc-controls-postgres.test.mjs": 6,
  "channel-postgres.test.mjs": 5,
  "connector-rooms-events-postgres.test.mjs": 5,
  "billing-commerce-postgres.test.mjs": 4,
  "runtime-operations-postgres.test.mjs": 4,
  "page-control-postgres.test.mjs": 3,
  "consistency-wave3-postgres.test.mjs": 3,
  "machine-harness-postgres.test.mjs": 2,
  "norn-and-cross-space-postgres.test.mjs": 2,
  "agent-registration-control-postgres.test.mjs": 2,
  "instance-records-postgres.test.mjs": 1,
  "ai-credit-ledger.test.mjs": 1,
  "consistency-wave4-postgres.test.mjs": 1,
  "message-edit-lock-order-postgres.test.mjs": 1,
  "online-index-migration.test.mjs": 1,
  "substrate.test.mjs": 1,
});

export function packPostgresParallelLanes(files, laneCount, weights = DB_PARALLEL_FILE_WEIGHTS) {
  const count = Math.max(0, Math.min(laneCount, files.length));
  if (count === 0) return [];
  const fileWeight = (file) => {
    const base = file.split(/[\\/]/u).at(-1) ?? file;
    return weights[base] ?? 1;
  };
  const ordered = [...files].sort((left, right) => (
    fileWeight(right) - fileWeight(left) || left.localeCompare(right)
  ));
  const bins = Array.from({ length: count }, () => ({ files: [], weight: 0 }));
  for (const file of ordered) {
    const target = bins.reduce((best, candidate) => (candidate.weight < best.weight ? candidate : best));
    target.files.push(file);
    target.weight += fileWeight(file);
  }
  return bins.map((bin) => bin.files);
}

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

async function runSharedUnitFilesInProcess(files) {
  let failed = false;
  const stream = run({
    files: files.map((file) => join(packageRoot, file)),
    isolation: "none",
    concurrency: 1,
  });
  stream.on("test:fail", () => {
    failed = true;
  });
  const reported = stream.compose(new spec());
  for await (const chunk of reported) {
    process.stdout.write(chunk);
  }
  if (failed) process.exit(1);
}

async function runSharedUnitFiles(files) {
  const maxWorkers = Math.max(1, Math.min(3, os.availableParallelism?.() || os.cpus().length || 2));
  if (files.length < 16 || maxWorkers <= 1) {
    await runSharedUnitFilesInProcess(files);
    return;
  }
  const startedAt = Date.now();
  const workerCount = Math.min(maxWorkers, files.length);
  const buckets = distributeTestBuckets(files, workerCount, (file) => HEAVY_UNIT_FILES.has(file));
  const results = await Promise.all(
    buckets.map((bucket) => spawnCapturedNode([scriptPath, "--worker", ...bucket], { cwd: packageRoot })),
  );
  const hasFailure = reportFailedWorkerResults(results);
  const seconds = ((Date.now() - startedAt) / 1000).toFixed(2);
  console.log(
    `[db-unit] ${files.length} files (${results.length} shared workers) ${hasFailure ? "FAILED" : "PASSED"} in ${seconds}s`,
  );
  if (hasFailure) process.exit(1);
}

async function main() {
  const args = process.argv.slice(2);
  if (args[0] === "--worker") {
    const { failed } = await runSharedWorkerBatch({
      files: args.slice(1).map((file) => join(packageRoot, file)),
      label: "db-unit-batch",
      baseDir: packageRoot,
      concurrency: 1,
    });
    process.exit(failed > 0 ? 1 : 0);
  }
  const files = packageTestFiles();
  if (files.length === 0) throw new Error("No package tests selected");
  if (!postgresConfigured() && process.env.XMATRIX_DB_TEST_ISOLATION !== "process") {
    const cachePlan = partitionCachedTests({
      rootDir: repositoryRoot,
      scope: "db-unit",
      files: files.map((file) => join("packages", "db", file).replaceAll("\\", "/")),
      extraFiles: ["packages/db/scripts/package-tests.mjs"],
      postgresDisabled: true,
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
