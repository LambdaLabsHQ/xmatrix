#!/usr/bin/env node
import { spawn, spawnSync } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import path, { join } from "node:path";
import process from "node:process";
import { run as runNodeTest } from "node:test";
import { spec as nodeTestSpec } from "node:test/reporters";
import { fileURLToPath } from "node:url";
import { createServer } from "node:net";
import { resolveTestPostgresTools } from "./test-postgres-tools.mjs";
import { turboCacheArgs } from "./turbo-cache.mjs";
import { partitionCachedTests, writeTestContentCachePlan } from "./test-content-cache.mjs";
import { postgresSuitePlan } from "../packages/db/scripts/package-tests.mjs";
import { HUB_IN_PROCESS_HTTP_E2E_FILES, listHubSuiteFiles } from "../packages/hub/test/hub-suite-inventory.mjs";
import { prebundleHubTestWorkers } from "../packages/hub/test/support/prebundle-worker.mjs";

if (process.argv[2] === "--shared-lane") {
  const laneFiles = process.argv.slice(3).map((file) => path.resolve(file));
  let failed = false;
  const stream = runNodeTest({ files: laneFiles, isolation: "none", concurrency: 1 });
  stream.on("test:fail", () => { failed = true; });
  for await (const chunk of stream.compose(new nodeTestSpec())) {
    process.stdout.write(chunk);
  }
  process.exit(failed ? 1 : 0);
}

// A fresh private Unix socket, not an inherited DATABASE_URL or running daemon.
if (process.platform === "win32") throw new Error("This local reproduction runner requires POSIX PostgreSQL tools.");
const postgresTools = resolveTestPostgresTools();
const root = path.resolve(fileURLToPath(new URL("../", import.meta.url)));
// Hub tests import TypeScript sources statically: every Hub test process needs
// the same loader and platform preload that packages/hub/test/run-suite.mjs gives its lanes.
const hubTestImports = ["--import", "tsx", "--import", "./test/support/platform-preload.mjs"];
const directory = mkdtempSync("/tmp/xmatrix-routing-repro-");
const data = join(directory, "pg");
const lifecycle = process.argv.includes("--lifecycle-connect-retry");
const lifecycleTerminal = process.argv.includes("--lifecycle-terminal");
const lifecycleFailure = process.argv.includes("--lifecycle-start-failure");
const lifecycleWorkspace = process.argv.includes("--lifecycle-workspace");
const hubSuite = process.argv.includes("--hub-suite");
// Hosted CI spreads the Hub suite over parallel jobs: one runs the workspace
// packages' PostgreSQL tests ("packages"), the others each run one
// XMATRIX_HUB_TEST_SHARD of the Hub test files ("files"). Together they are
// the complete suite; the default runs both in one process.
const hubSuitePart = process.env.XMATRIX_HUB_SUITE_PART || "all";
if (!["all", "packages", "files"].includes(hubSuitePart)) {
  throw new Error("XMATRIX_HUB_SUITE_PART must be all, packages or files");
}
const hubSuitePackages = hubSuite && hubSuitePart !== "files";
const hubSuiteFiles = hubSuite && hubSuitePart !== "packages";
if ([lifecycle, lifecycleTerminal, lifecycleFailure, lifecycleWorkspace, hubSuite].filter(Boolean).length > 1) throw new Error("Choose a single reproduction mode.");
const needsTcp = lifecycle || lifecycleTerminal || lifecycleFailure || lifecycleWorkspace || hubSuite;
const port = needsTcp ? await new Promise((resolve, reject) => {
  const server = createServer();
  server.once("error", reject);
  server.listen(0, "127.0.0.1", () => {
    const value = String(server.address().port);
    server.close(() => resolve(value));
  });
}) : "55439";
const role = "routing_repro";
const url = new URL(`postgresql://${role}@localhost/routing_repro`);
url.searchParams.set("host", directory);
url.searchParams.set("port", port);
function run(command, args, extraEnv = {}, timeout = 180000) {
  const result = spawnSync(postgresTools[command] ?? command, args, { cwd: root, env: { ...process.env, ...extraEnv }, stdio: "inherit", timeout });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(`${command} exited ${result.status ?? result.signal}`);
}
function spawnBuffered(command, args, extraEnv = {}, { inherit = false } = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(postgresTools[command] ?? command, args, {
      cwd: root,
      env: { ...process.env, ...extraEnv },
      stdio: inherit ? "inherit" : ["ignore", "pipe", "pipe"],
    });
    const output = [];
    if (!inherit) {
      child.stdout.on("data", (chunk) => output.push(chunk));
      child.stderr.on("data", (chunk) => output.push(chunk));
    }
    child.on("error", reject);
    child.on("close", (status, signal) => {
      resolve({ status, signal, output: Buffer.concat(output) });
    });
  });
}
async function runAsync(command, args, extraEnv = {}) {
  const { status, signal } = await spawnBuffered(command, args, extraEnv, { inherit: true });
  if (status !== 0) throw new Error(`${command} exited ${status ?? signal}`);
}
const runtimeRole = `${role}_runtime`;
const cleanTemplate = "routing_repro_clean_template";
const workerTemplate = "routing_repro_worker_template";
const needsWorkerTemplate = lifecycle || lifecycleTerminal || lifecycleFailure || lifecycleWorkspace || hubSuiteFiles || hubSuitePackages;
const needsCleanTemplate = hubSuitePackages || hubSuiteFiles;
const packagePostgresEnv = {
  XMATRIX_REQUIRE_POSTGRES_TEST: "true",
  XMATRIX_TEST_POSTGRES_URL: url.toString(),
  ...(needsCleanTemplate ? {
    XMATRIX_TEST_POSTGRES_CLEAN_TEMPLATE: cleanTemplate,
    XMATRIX_TEST_POSTGRES_TEMPLATE_ROLE: runtimeRole,
  } : {}),
};
const hubPostgresEnv = {
  XMATRIX_TEST_POSTGRES_URL: `postgresql://${role}@127.0.0.1:${port}/routing_repro`,
  XMATRIX_TEST_POSTGRES_TEMPLATE: workerTemplate,
  ...(needsCleanTemplate ? {
    XMATRIX_TEST_POSTGRES_CLEAN_TEMPLATE: cleanTemplate,
    XMATRIX_TEST_POSTGRES_TEMPLATE_ROLE: runtimeRole,
  } : {}),
};
let started = false;
let prebundle = null;
let buildAndPrebundlePromise = null;
let hubFilesAllCached = false;
let hubContentCachePlanFile = "";
const shouldPrebundle = (hubSuiteFiles || hubSuitePackages)
  && process.env.XMATRIX_HUB_PREBUNDLE !== "0"
  && !process.env.XMATRIX_HUB_PREBUNDLED_PG_ENTRY;
const billingTestFile = "packages/billing-official/test/official-billing-postgres.test.mjs";
const crossDbDbTestFile = "packages/db/test/dingtalk-crossdb-postgres.test.mjs";
const crossDbHubTestFile = "packages/hub/test/connector-dingtalk-crossdb.test.mjs";
const crossDbTestFiles = [crossDbDbTestFile, crossDbHubTestFile];
const rawSeededDir = process.env.XMATRIX_TEST_POSTGRES_SEEDED_DIR || "";
const seededDir = rawSeededDir.startsWith("~/") ? join(os.homedir(), rawSeededDir.slice(2)) : rawSeededDir;
const saveSeed = Boolean(seededDir) && process.env.XMATRIX_TEST_POSTGRES_SAVE_SEED === "1";
const hasSeededCluster = Boolean(seededDir) && existsSync(join(seededDir, "PG_VERSION"));
let effectiveSeededDir = hasSeededCluster ? seededDir : "";
let dbSuite = null;
let pkgCachePlan = null;
let parallelToRun = [];
let serialToRun = [];
let runBillingOfficial = false;
let runCrossClusterDb = false;
let runCrossClusterHub = false;
let runCrossCluster = false;
let hubPackagesAllCached = false;
if (hubSuitePackages) {
  dbSuite = postgresSuitePlan();
  const allPackagePgFiles = [
    ...dbSuite.parallel,
    ...dbSuite.serial,
    billingTestFile,
    ...crossDbTestFiles,
  ];
  pkgCachePlan = partitionCachedTests({
    rootDir: root,
    scope: "hub-packages",
    files: allPackagePgFiles,
    extraFiles: [
      "scripts/run-auto-routing-repro.mjs",
      "packages/db/scripts/package-tests.mjs",
      "packages/db/scripts/test-dingtalk-crossdb.mjs",
      "packages/hub/test/support/platform-preload.mjs",
      "packages/hub/test/support/platform-preload-hooks.mjs",
      "packages/hub/test/support/prebundle-worker.mjs",
    ],
    forcePostgres: true,
  });
  const uncachedSet = new Set(pkgCachePlan.uncachedFiles.map((file) => file.replaceAll("\\", "/")));
  parallelToRun = pkgCachePlan.enabled
    ? dbSuite.parallel.filter((file) => uncachedSet.has(file.replaceAll("\\", "/")))
    : dbSuite.parallel;
  serialToRun = pkgCachePlan.enabled
    ? dbSuite.serial.filter((file) => uncachedSet.has(file.replaceAll("\\", "/")))
    : dbSuite.serial;
  runBillingOfficial = !pkgCachePlan.enabled || uncachedSet.has(billingTestFile);
  runCrossClusterDb = !pkgCachePlan.enabled || uncachedSet.has(crossDbDbTestFile);
  runCrossClusterHub = !pkgCachePlan.enabled || uncachedSet.has(crossDbHubTestFile);
  runCrossCluster = runCrossClusterDb || runCrossClusterHub;
  hubPackagesAllCached = pkgCachePlan.enabled && pkgCachePlan.uncachedFiles.length === 0;
  if (pkgCachePlan.enabled) {
    console.log(
      `[hub-packages] content cache: ${pkgCachePlan.cachedFiles.length}/${allPackagePgFiles.length} unchanged, `
      + `${pkgCachePlan.uncachedFiles.length} to run`,
    );
  }
}
const skipBootstrapForCachedPackages = hubSuitePackages && !hubSuiteFiles && hubPackagesAllCached && !saveSeed;
let hubPrebundleIncludeWorkerd = true;
let hubPrebundleIncludeInproc = true;
if (hubSuiteFiles && shouldPrebundle && !process.env.XMATRIX_HUB_TEST_SHARD) {
  const hubFiles = listHubSuiteFiles(join(root, "packages/hub/test"))
    .map((file) => `packages/hub/test/${file}`);
  const plan = partitionCachedTests({
    rootDir: root,
    scope: "hub-files",
    files: hubFiles,
    extraFiles: [
      "packages/hub/test/run-suite.mjs",
      "packages/hub/test/hub-suite-inventory.mjs",
      "packages/hub/test/support/platform-preload.mjs",
      "packages/hub/test/support/platform-preload-hooks.mjs",
      "packages/hub/test/support/prebundle-worker.mjs",
    ],
  });
  if (plan.enabled && plan.uncachedFiles.length === 0) {
    hubFilesAllCached = true;
    console.log(`[hub-tests] content cache: ${plan.cachedFiles.length}/${hubFiles.length} unchanged, 0 to run`);
  } else if (plan.enabled) {
    hubPrebundleIncludeInproc = plan.uncachedFiles.some((file) => (
      HUB_IN_PROCESS_HTTP_E2E_FILES.has(file.slice("packages/hub/".length))
    ));
    hubPrebundleIncludeWorkerd = plan.uncachedFiles.some((file) => (
      file.endsWith(".e2e.mjs")
      && !HUB_IN_PROCESS_HTTP_E2E_FILES.has(file.slice("packages/hub/".length))
    ));
    const planPath = join(directory, "hub-content-cache-plan.json");
    if (writeTestContentCachePlan(plan, planPath)) {
      hubContentCachePlanFile = planPath;
    }
  }
}
const skipBuildForCachedFiles = hubSuiteFiles && !hubSuitePackages && hubFilesAllCached;
const skipBuildForCachedPackages = hubSuitePackages && !hubSuiteFiles && hubPackagesAllCached;
const skipPostgresBootstrap = skipBootstrapForCachedPackages || (skipBuildForCachedFiles && !saveSeed);
const skipBuildAndPrebundle = skipBuildForCachedPackages || skipBuildForCachedFiles;
// When running `hub-files` or `hub-packages` with prebundling enabled,
// `prebundleHubTestWorkers` transpiles `packages/{hub,db,protocol,billing-official}/src/**/*.ts`
// with esbuild and aliases `@xmatrix/{db,protocol,billing-official}` plus
// `packages/{db,protocol,billing-official}/dist/*.js` directly to those
// pre-transpiled/source files. Skip redundant `tsc` builds of `@xmatrix/db`,
// `@xmatrix/protocol`, and `@xmatrix/billing-official` here (`hub (static)` and
// `node-tests` still run full `tsc` builds and typechecks on parallel runners).
const hubPrebundledOnly = (hubSuiteFiles || hubSuitePackages) && shouldPrebundle;
const needsPrebundle = shouldPrebundle && (
  (hubSuiteFiles && !hubFilesAllCached)
  || (hubSuitePackages && !hubPackagesAllCached)
);
const prebundleIncludeWorkerd = Boolean(hubSuiteFiles && !hubFilesAllCached && hubPrebundleIncludeWorkerd);
const prebundleIncludeInproc = Boolean(hubSuiteFiles && !hubFilesAllCached && hubPrebundleIncludeInproc);
const prebundleIncludeHubSrc = Boolean((hubSuiteFiles && !hubFilesAllCached) || (hubSuitePackages && runCrossClusterHub));
const prebundleLogScope = hubSuitePackages && !hubSuiteFiles ? "hub-packages" : "hub-tests";
try {
  // Overlap workspace package builds (and Hub/DB/Protocol/Billing source
  // pretranspiling) with PostgreSQL bootstrap and migration so fresh CI runners
  // never pay both setups serially.
  buildAndPrebundlePromise = skipBuildAndPrebundle ? Promise.resolve() : (async () => {
    const turboFilters = hubPrebundledOnly
      ? ["--filter=@xmatrix/core-mbt", "--filter=@xmatrix/billing"]
      : ["--filter=@xmatrix/hub^...", "--filter=@xmatrix/billing-official"];
    const runTurboBuild = async () => {
      const buildResult = await spawnBuffered("pnpm", [
        "exec", "turbo", "run", "build", ...turboFilters,
        "--output-logs=new-only", ...turboCacheArgs(),
      ]);
      if (buildResult.output.length > 0) process.stdout.write(buildResult.output);
      if (buildResult.status !== 0) {
        throw new Error(`pnpm exited ${buildResult.status ?? buildResult.signal}`);
      }
    };
    if (needsPrebundle) {
      // Source pretranspiling only reads `src/**/*.ts`, so start it concurrently
      // with Turbo while worker bundling waits only for `runTurboBuild()`.
      prebundle = await prebundleHubTestWorkers({
        hubDir: join(root, "packages/hub"),
        includeWorkerd: prebundleIncludeWorkerd,
        includeInproc: prebundleIncludeInproc,
        includeHubSrc: prebundleIncludeHubSrc,
        includeBillingOfficialSrc: true,
        prepareWorkers: runTurboBuild,
        logScope: prebundleLogScope,
      });
    } else {
      await runTurboBuild();
    }
  })();

  const setupPostgresPromise = skipPostgresBootstrap ? Promise.resolve() : (async () => {
    const pgStartArgs = ["-D", data, "-l", join(directory, "postgres.log"),
      "-o", `-k ${directory} -p ${port} -h '${needsTcp ? "127.0.0.1" : ""}' -c fsync=off -c synchronous_commit=off -c full_page_writes=off -c max_connections=200`,
      "-w", "start"];
    if (hasSeededCluster) {
      mkdirSync(data, { recursive: true, mode: 0o700 });
      await runAsync("cp", ["-a", `${seededDir}/.`, `${data}/`]);
      chmodSync(data, 0o700);
      await runAsync("pg_ctl", pgStartArgs);
      started = true;
      return;
    }
    // Throwaway test cluster: skip crash-recovery fsyncs (non-durable mode) while
    // keeping identical PostgreSQL SQL, MVCC, lock, index and constraint semantics.
    await runAsync("initdb", ["-D", data, "-U", role, "-A", "trust", "--no-locale", "-E", "UTF8", "--no-sync"]);
    await runAsync("pg_ctl", pgStartArgs);
    started = true;
    await runAsync("createdb", ["-h", directory, "-p", port, "-U", role, "routing_repro"]);
    await runAsync("psql", ["-h", directory, "-p", port, "-U", role, "-d", "routing_repro", "-v", "ON_ERROR_STOP=1",
      "-c", `CREATE ROLE ${runtimeRole} NOLOGIN`]);
    // A throwaway test database: it takes contract migrations too.
    await runAsync("node", ["packages/db/scripts/migrate.mjs", "apply", "--allow-contract"], {
      DATABASE_URL: url.toString(), POSTGRES_RUNTIME_ROLE: runtimeRole,
    });
    // Snapshot the cleanly migrated schema before seeding shard-0 so isolatedPostgres()
    // fixtures clone in milliseconds instead of re-applying every migration per test.
    if (needsCleanTemplate || saveSeed) {
      await runAsync("createdb", ["-h", directory, "-p", port, "-U", role, "-T", "routing_repro", cleanTemplate]);
    }
    if (needsTcp) await runAsync("psql", ["-h", directory, "-p", port, "-U", role, "-d", "routing_repro",
      "-v", "ON_ERROR_STOP=1", "-c", "INSERT INTO control.postgres_shards " +
      "(shard_id,state,capacity_class,created_at,updated_at) VALUES ('shard-0','active','local-repro',now(),now())"]);
    // Each PostgreSQL Hub test worker clones a private database from this copy
    // (agent-launch-postgres.fixture.mjs). The shared database cannot be the
    // template: CREATE DATABASE refuses a source other sessions are using.
    if (needsWorkerTemplate || saveSeed) {
      await runAsync("createdb", ["-h", directory, "-p", port, "-U", role, "-T", "routing_repro", workerTemplate]);
    }
    // Cleanly checkpoint and copy PGDATA before any test writes to it:
    // - when saveSeed is enabled, persist it to the CI seed cache directory;
    // - on a seed-cache miss in hub-packages (e.g. PRs adding migrations),
    //   also hand a local snapshot to test-dingtalk-crossdb.mjs so it clones
    //   the freshly migrated cluster instead of re-running 2x initdb + migrate.
    const snapshotDir = saveSeed
      ? seededDir
      : (hubSuitePackages && runCrossCluster ? join(directory, "pg-seeded") : "");
    if (snapshotDir) {
      await runAsync("pg_ctl", ["-D", data, "-m", "fast", "-w", "stop"]);
      started = false;
      rmSync(snapshotDir, { recursive: true, force: true });
      mkdirSync(snapshotDir, { recursive: true, mode: 0o700 });
      await runAsync("cp", ["-a", `${data}/.`, `${snapshotDir}/`]);
      effectiveSeededDir = snapshotDir;
      await runAsync("pg_ctl", pgStartArgs);
      started = true;
    }
  })();

  await Promise.all([setupPostgresPromise, buildAndPrebundlePromise]);
  if (!needsTcp) run("node", ["--test", "packages/db/test/agent-launch-postgres.test.mjs"], {
    XMATRIX_REQUIRE_POSTGRES_TEST: "true", XMATRIX_TEST_POSTGRES_URL: url.toString(),
  });
  if (lifecycle) run("pnpm", ["--dir", "packages/hub", "exec", "node", ...hubTestImports, "--test", "test/daemon-lifecycle-formal-contract.test.mjs"], {
    ...hubPostgresEnv,
  });
  if (lifecycleTerminal) run("pnpm", ["--dir", "packages/hub", "exec", "node", ...hubTestImports, "--test", "test/daemon-lifecycle-formal-contract.test.mjs"], {
    ...hubPostgresEnv,
  });
  if (lifecycleFailure) run("pnpm", ["--dir", "packages/hub", "exec", "node", ...hubTestImports, "--test", "test/startup-failure-formal-contract.test.mjs"], {
    ...hubPostgresEnv,
  });
  if (lifecycleWorkspace) run("pnpm", ["--dir", "packages/hub", "exec", "node", ...hubTestImports, "--test", "test/agent-mention-workspace-spawn.e2e.mjs"], {
    ...hubPostgresEnv,
  });
  // Auto-discover every PostgreSQL integration test in packages/db/test so new
  // tests can never be silently skipped by both node-tests and the Hub suite.
  // `@xmatrix/db`'s `test:postgres` spins up its own two isolated PostgreSQL
  // clusters (never touching `routing_repro`), so overlap it with the shared
  // cluster's parallel/serial suites to keep `hub (static)` off the critical path.
  if (hubSuitePackages) {
    if (pkgCachePlan.uncachedFiles.length > 0) {
      const cpuCount = os.availableParallelism?.() || 4;
      const preloadImportArgs = prebundle
        ? ["--import", join(root, "packages/hub/test/support/platform-preload.mjs")]
        : [];
      const packagePreloadEnv = prebundle ? { ...packagePostgresEnv, ...prebundle.env } : packagePostgresEnv;
      const crossClusterEnv = {
        ...packagePreloadEnv,
        ...(effectiveSeededDir ? { XMATRIX_TEST_POSTGRES_SEEDED_DIR: effectiveSeededDir } : {}),
        XMATRIX_DINGTALK_CROSSDB_RUN_DB: runCrossClusterDb ? "1" : "0",
        XMATRIX_DINGTALK_CROSSDB_RUN_HUB: runCrossClusterHub ? "1" : "0",
        ...(runCrossClusterDb && effectiveSeededDir && cpuCount <= 4 && parallelToRun.length <= 48
          ? { XMATRIX_DINGTALK_CROSSDB_PAIRS: "2" }
          : {}),
      };
      const dbCrossClusterPromise = runCrossCluster
        ? spawnBuffered(
            "node",
            ["packages/db/scripts/test-dingtalk-crossdb.mjs"],
            crossClusterEnv,
          )
        : Promise.resolve({ status: 0, output: "" });
      let primaryError = null;
      try {
        const dbConcurrency = Math.min(
          parallelToRun.length,
          cpuCount <= 4 ? 5 : Math.min(10, cpuCount),
        );
        // Pack parallel PostgreSQL files onto lanes longest-first using measured
        // hosted CI wall-clock durations so heavy migration/lock/launch suites
        // spread evenly across all lanes instead of piling onto one tail lane.
        const dbFileWeights = new Map([
          ["migration-index-drift-postgres.test.mjs", 20],
          ["dingtalk-inbound-postgres.test.mjs", 15],
          ["drop-automations-migration-postgres.test.mjs", 13],
          ["space-secret-postgres.test.mjs", 11],
          ["client-postgres.test.mjs", 15],
          ["release-migrations-postgres.test.mjs", 10],
          ["machine-control-lock-postgres.test.mjs", 10],
          ["account-deletion-postgres.test.mjs", 9],
          ["client-read-timeout-postgres.test.mjs", 7],
          ["agent-registration-launch-postgres.test.mjs", 6],
          ["app-credential-postgres.test.mjs", 7],
          ["legacy-hostname-retirement-postgres.test.mjs", 7],
          ["postgres-fixture-lifecycle.test.mjs", 6],
          ["machine-harness-action-postgres.test.mjs", 6],
          ["message-asks-postgres.test.mjs", 6],
          ["content-lock-evidence-postgres.test.mjs", 5],
          ["agent-quota-retry-postgres.test.mjs", 5],
          ["machine-harness-inventory-postgres.test.mjs", 5],
          ["message-position-postgres.test.mjs", 4],
          ["sentry-event-postgres.test.mjs", 4],
          ["account-message-profile-erasure-postgres.test.mjs", 4],
          ["catalog-read-recovery-postgres.test.mjs", 4],
          ["block-placement-control-postgres.test.mjs", 4],
          ["account-space-closure-postgres.test.mjs", 4],
          ["machine-resource-history-postgres.test.mjs", 4],
          ["runtime-head-deadlock-postgres.test.mjs", 3],
          ["feishu-app-postgres.test.mjs", 3],
          ["content-storage-postgres.test.mjs", 3],
          ["content-ref-commit-postgres.test.mjs", 3],
          ["googlechat-room-postgres.test.mjs", 3],
          ["machine-rehost-postgres.test.mjs", 3],
          ["telegram-room-postgres.test.mjs", 2],
          ["dingtalk-company-postgres.test.mjs", 2],
          ["page-control-postgres.test.mjs", 2],
          ["page-block-storage-postgres.test.mjs", 2],
          ["gmail-routing-postgres.test.mjs", 2],
          ["apple-commerce-postgres.test.mjs", 2],
          ["placement-fence-postgres.test.mjs", 2],
        ]);
        const dbFileWeight = (file) => dbFileWeights.get(path.basename(file)) ?? 1;
        const orderedParallel = [...parallelToRun].sort((left, right) => (
          dbFileWeight(right) - dbFileWeight(left) || left.localeCompare(right)
        ));
        const parallelBins = Array.from({ length: dbConcurrency }, () => ({ files: [], weight: 0 }));
        for (const file of orderedParallel) {
          const target = parallelBins.reduce((best, candidate) => (candidate.weight < best.weight ? candidate : best));
          target.files.push(file);
          target.weight += dbFileWeight(file);
        }
        const parallelBuckets = parallelBins.map((bin) => bin.files);
        const laneTemplates = parallelBuckets.map((_, index) => {
          const name = `${cleanTemplate}_${index}`;
          run("createdb", ["-h", directory, "-p", port, "-U", role, "-T", cleanTemplate, name]);
          return name;
        });
        const cloneDatabaseUrl = (dbName) => {
          run("createdb", ["-h", directory, "-p", port, "-U", role, "-T", workerTemplate, dbName]);
          const fileUrl = new URL(`postgresql://${role}@localhost/${dbName}`);
          fileUrl.searchParams.set("host", directory);
          fileUrl.searchParams.set("port", port);
          return fileUrl.toString();
        };
        // Pack serial DB files into 2 isolated database lanes (heavy first file
        // alone, remaining fast files sequentially) to avoid spawning 5 extra
        // concurrent Node workers + 5 synchronous `createdb` calls on 4-vCPU VMs.
        const serialGroups = serialToRun.length > 1
          ? [[serialToRun[0]], serialToRun.slice(1)]
          : serialToRun.map((file) => [file]);
        const serialPromises = serialGroups.map((group, index) => {
          const dbUrl = cloneDatabaseUrl(`routing_repro_serial_${index}`);
          return spawnBuffered("node", [...preloadImportArgs, "--test", "--test-concurrency=1", ...group], {
            ...packagePreloadEnv,
            XMATRIX_TEST_POSTGRES_URL: dbUrl,
          }).then((result) => ({ label: group.join(", "), result }));
        });
        // `@xmatrix/billing-official` is pretranspiled with esbuild (or built
        // by Turbo when prebundling is disabled), so run its PostgreSQL suite
        // directly instead of re-invoking tsc.
        const otherPackagesPromise = runBillingOfficial
          ? spawnBuffered(
              "node",
              [...preloadImportArgs, "--test", billingTestFile],
              {
                ...packagePreloadEnv,
                XMATRIX_TEST_POSTGRES_URL: cloneDatabaseUrl("routing_repro_workspace_packages"),
              },
            ).then((result) => ({ label: "billing-official test:postgres", result }))
          : Promise.resolve({ label: "billing-official test:postgres (cached)", result: { status: 0, output: "" } });
        const parallelPromises = parallelBuckets.map((bucket, index) =>
          spawnBuffered(
            "node",
            [...preloadImportArgs, fileURLToPath(import.meta.url), "--shared-lane", ...bucket],
            {
              ...packagePreloadEnv,
              XMATRIX_TEST_POSTGRES_CLEAN_TEMPLATE: laneTemplates[index],
            },
          ).then((result) => ({ label: `db parallel lane#${index + 1} (${bucket.length} files)`, result })));
        const suiteResults = await Promise.all([...parallelPromises, ...serialPromises, otherPackagesPromise]);
        for (const { label, result } of suiteResults) {
          if (result.output.length > 0) process.stdout.write(result.output);
          if (result.status !== 0) {
            throw new Error(`${label} exited ${result.status ?? result.signal}`);
          }
        }
      } catch (error) {
        primaryError = error;
      }
      const crossClusterResult = await dbCrossClusterPromise;
      if (crossClusterResult.output.length > 0) process.stdout.write(crossClusterResult.output);
      if (primaryError) throw primaryError;
      if (crossClusterResult.status !== 0) {
        throw new Error(`@xmatrix/db test:postgres exited ${crossClusterResult.status ?? crossClusterResult.signal}`);
      }
      pkgCachePlan.recordPassed();
    }
  }
  if (hubSuiteFiles && !hubFilesAllCached) {
    run("pnpm", ["--dir", "packages/hub", "exec", "node", "test/run-suite.mjs",
      "--test-concurrency=auto", "--test-timeout=300000"], {
      ...hubPostgresEnv,
      ...prebundle?.env,
      ...(hubContentCachePlanFile ? { XMATRIX_HUB_CONTENT_CACHE_PLAN_FILE: hubContentCachePlanFile } : {}),
    }, 30 * 60 * 1000);
  }
} finally {
  if (buildAndPrebundlePromise) await buildAndPrebundlePromise.catch(() => undefined);
  if (prebundle) await prebundle.cleanup();
  if (started) run("pg_ctl", ["-D", data, "-m", "fast", "-w", "stop"]);
  console.log(`Reproduction database and PostgreSQL log retained at ${directory}; no production data was used.`);
}
