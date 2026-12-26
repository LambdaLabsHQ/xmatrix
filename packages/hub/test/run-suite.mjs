#!/usr/bin/env node
import { evaluateHubSuiteGuardrails, loadCiBudgets } from "../../../scripts/ci-budget.mjs";
import { positiveIntegerFlag as sharedPositiveIntegerFlag } from "../../../scripts/test-telemetry/cli-flags.mjs";
import { spawn, spawnSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, statSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";
import {
  captureOpenFileDescriptors,
  readHostPressure,
  fileDescriptorDelta,
  formatBytes,
  formatLimit,
  planHubTestResources,
  readPosixFileDescriptorLimits,
  shouldRunHubBatchProcessCleanup,
} from "./hub-test-resources.mjs";
import { runAdaptivePool } from "./hub-test-pool.mjs";
import { HUB_TEST_SLOT_DIRECTORY, describeHubSlots, hubSlotsSupported, tryAcquireHubSlot } from "./hub-test-slots.mjs";
import {
  HUB_IN_PROCESS_HTTP_E2E_FILES,
  HUB_SUITE_DEFAULT_EXCLUDES,
  hubSuiteIncludesCampaign,
  listHubSuiteFiles,
} from "./hub-suite-inventory.mjs";
import { prebundleHubTestWorkers, prebundleWorkerdTestWorker } from "./support/prebundle-worker.mjs";
import {
  createNodeSuiteTelemetry,
  parseShard,
  readTimingHistory,
  shardFilesByHistory,
} from "../../../scripts/test-telemetry/node-suite.mjs";
import { dedicatedMachine } from "../../../scripts/ci-machine.mjs";
import { partitionCachedTests } from "../../../scripts/test-content-cache.mjs";

const testDir = path.dirname(fileURLToPath(import.meta.url));
const hubDir = path.resolve(testDir, "..");
const repositoryDir = path.resolve(hubDir, "../..");
const scriptPath = fileURLToPath(import.meta.url);
const FD_BOOTSTRAP_ENV = "XMATRIX_HUB_TEST_FD_BOOTSTRAPPED";
const FD_LEAK_TOLERANCE = 1;

const positiveIntegerFlag = (name, fallback) => sharedPositiveIntegerFlag(name, { fallback });

function concurrencyFlag() {
  const prefix = "--test-concurrency=";
  const raw = process.argv.slice(2).find((argument) => argument.startsWith(prefix));
  const configured = process.env.XMATRIX_HUB_TEST_CONCURRENCY;
  if ((!raw || raw.slice(prefix.length) === "auto") && configured) {
    const parsed = Number(configured);
    if (!Number.isSafeInteger(parsed) || parsed <= 0) {
      throw new Error("XMATRIX_HUB_TEST_CONCURRENCY must be a positive integer");
    }
    return parsed;
  }
  if (!raw) return "auto";
  const value = raw.slice(prefix.length);
  if (value === "auto") return value;
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed <= 0) {
    throw new Error("--test-concurrency must be 'auto' or a positive integer");
  }
  return parsed;
}

function reexecWithFileDescriptorLimit(target, currentLimits) {
  if (process.platform === "win32" || currentLimits.soft >= target) return false;
  if (process.env[FD_BOOTSTRAP_ENV] === "1") {
    throw new Error(
      `Hub test file-descriptor bootstrap did not take effect: soft=${currentLimits.soft}, required=${target}`
    );
  }
  console.log(
    `[hub-tests] raising POSIX soft file-descriptor limit ${currentLimits.soft} -> ${target} `
    + `(hard=${formatLimit(currentLimits.hard)})`
  );
  const result = spawnSync("/bin/sh", [
    "-c",
    "ulimit -S -n \"$1\" && shift && exec \"$@\"",
    "xmatrix-hub-test-fd-bootstrap",
    String(target),
    process.execPath,
    ...process.execArgv,
    scriptPath,
    ...process.argv.slice(2),
  ], {
    cwd: hubDir,
    env: { ...process.env, [FD_BOOTSTRAP_ENV]: "1" },
    stdio: "inherit",
  });
  if (result.error) throw result.error;
  process.exit(result.status ?? 1);
}

function assertNoDescriptorLeak(label, before, after) {
  const opened = fileDescriptorDelta(before, after);
  if (!opened) {
    console.log(`[hub-tests] ${label}: file-descriptor telemetry unavailable`);
    return;
  }
  const delta = after.descriptors.length - before.descriptors.length;
  console.log(
    `[hub-tests] ${label}: fd before=${before.descriptors.length} after=${after.descriptors.length} `
    + `delta=${delta}`
  );
  if (delta > FD_LEAK_TOLERANCE) {
    throw new Error(
      `${label} leaked ${delta} file descriptors (new descriptors: ${opened.join(", ") || "unknown"})`
    );
  }
}

function sourceRevision() {
  if (/^[0-9a-f]{40}$/u.test(process.env.GITHUB_SHA ?? "")) return process.env.GITHUB_SHA;
  const result = spawnSync("git", ["rev-parse", "HEAD"], { cwd: repositoryDir, encoding: "utf8" });
  const revision = result.status === 0 ? result.stdout.trim() : "";
  return /^[0-9a-f]{40}$/u.test(revision) ? revision : null;
}

function reportResourcePlan(plan, fdLimits) {
  console.log(
    `[hub-tests] resources: concurrency=${plan.concurrency}..${plan.maxConcurrency} (${plan.constrainedBy}), `
    + `hostSlots=${hostSlotsEnabled ? plan.hostSlots : "off"}, `
    + `cpu=${plan.cpuConcurrency}, halfCpu=${plan.halfCpuConcurrency}, `
    + `memory=${formatBytes(plan.memoryBytes)}, memorySlots=${plan.memoryConcurrency}, `
    + `fdSoft=${formatLimit(fdLimits?.soft)}, fdHard=${formatLimit(fdLimits?.hard)}, `
    + `fdRequired=${plan.requiredFdLimit}`
  );
}

const requestedConcurrency = concurrencyFlag();
const timeoutMs = positiveIntegerFlag("--test-timeout", 300_000);

const initialFdLimits = readPosixFileDescriptorLimits();
// XMATRIX_HUB_TEST_HOST_SLOTS sets how many test files every Hub suite on
// this machine may run together, or "off" to run without host slots.
const hostSlotsSetting = process.env.XMATRIX_HUB_TEST_HOST_SLOTS;
const hostSlotsEnabled = hostSlotsSetting !== "off" && hubSlotsSupported();
const resourcePlan = planHubTestResources({
  requestedConcurrency,
  dedicated: dedicatedMachine(),
  fdLimits: initialFdLimits,
  ...(hostSlotsSetting && hostSlotsSetting !== "off" ? { hostSlotSetting: Number(hostSlotsSetting) } : {}),
});
reexecWithFileDescriptorLimit(resourcePlan.requiredFdLimit, initialFdLimits || { soft: Infinity });

const activeFdLimits = readPosixFileDescriptorLimits();
if (activeFdLimits && activeFdLimits.soft < resourcePlan.requiredFdLimit) {
  throw new Error(
    `Hub tests require soft file-descriptor limit ${resourcePlan.requiredFdLimit}, detected ${activeFdLimits.soft}`
  );
}
reportResourcePlan(resourcePlan, activeFdLimits);
if (process.argv.includes("--resource-preflight-only")) process.exit(0);

const suiteFdsBefore = captureOpenFileDescriptors();
const includeCampaign = hubSuiteIncludesCampaign();
const files = listHubSuiteFiles(testDir, { includeCampaign });
// XMATRIX_HUB_TEST_SHARD=<n>/<count> runs one duration-balanced shard, so CI can
// spread the suite over parallel jobs; every shard together is the full suite.
const shard = parseShard(process.env.XMATRIX_HUB_TEST_SHARD);
if (!includeCampaign && HUB_SUITE_DEFAULT_EXCLUDES.length > 0) {
  console.log(
    `[hub-tests] default suite excludes campaign e2e (${HUB_SUITE_DEFAULT_EXCLUDES.join(", ")}); `
    + "set XMATRIX_HUB_TEST_CAMPAIGN=1 or pass --campaign to include",
  );
}
const artifactDirectory = path.join(repositoryDir, "artifacts", "test-telemetry");
const generatedHistoryFile = path.join(artifactDirectory, "hub-timing-history.json");
const rawContentCacheDir = process.env.XMATRIX_TEST_CONTENT_CACHE_DIR?.trim() || "";
const resolvedContentCacheDir = rawContentCacheDir.startsWith("~/")
  ? path.join(os.homedir(), rawContentCacheDir.slice(2))
  : rawContentCacheDir;
const cachedHistoryFile = resolvedContentCacheDir
  ? path.join(resolvedContentCacheDir, "hub-timing-history.json")
  : "";
const historyFile = existsSync(generatedHistoryFile)
  ? generatedHistoryFile
  : cachedHistoryFile && existsSync(cachedHistoryFile)
    ? cachedHistoryFile
    : path.join(testDir, "timing-history.json");
const requestedFileArgs = process.argv
  .slice(2)
  .filter((argument) => argument !== "--" && !argument.startsWith("--"));
const explicitSuiteFiles = requestedFileArgs.length > 0
  ? [...new Set(requestedFileArgs.map((argument) => {
      const normalized = path.posix.normalize(argument.replace(/\\/gu, "/")).replace(/^\.\//u, "");
      const relToHub = normalized.startsWith("packages/hub/")
        ? normalized.slice("packages/hub/".length)
        : normalized;
      const absolute = path.resolve(hubDir, relToHub);
      if (!existsSync(absolute)) {
        throw new Error(`Hub test file not found: ${argument}`);
      }
      return path.relative(hubDir, absolute).replace(/\\/gu, "/");
    }))]
  : null;
const allSuiteFiles = explicitSuiteFiles ?? files.map((file) => path.posix.join("test", file));
const timingHistory = readTimingHistory(historyFile, "hub");
const suiteFiles = shard && !explicitSuiteFiles
  ? shardFilesByHistory(allSuiteFiles, timingHistory, shard)
  : allSuiteFiles;
if (shard) {
  console.log(`[hub-tests] shard ${shard.index + 1}/${shard.count}: ${suiteFiles.length} of ${allSuiteFiles.length} files`);
}
const contentCachePlan = explicitSuiteFiles
  ? { enabled: false, cachedFiles: [], uncachedFiles: [], recordPassed() {} }
  : partitionCachedTests({
      rootDir: repositoryDir,
      scope: shard ? `hub-files-shard-${shard.index + 1}-of-${shard.count}` : "hub-files",
      files: suiteFiles.map((file) => path.posix.join("packages/hub", file)),
      extraFiles: [
        "packages/hub/test/run-suite.mjs",
        "packages/hub/test/hub-suite-inventory.mjs",
        "packages/hub/test/support/platform-preload.mjs",
        "packages/hub/test/support/platform-preload-hooks.mjs",
        "packages/hub/test/support/prebundle-worker.mjs",
      ],
      planFile: shard ? "" : (process.env.XMATRIX_HUB_CONTENT_CACHE_PLAN_FILE ?? ""),
    });
const filesToRun = contentCachePlan.enabled
  ? contentCachePlan.uncachedFiles.map((file) => file.slice("packages/hub/".length))
  : suiteFiles;
if (contentCachePlan.enabled) {
  console.log(
    `[hub-tests] content cache: ${contentCachePlan.cachedFiles.length}/${suiteFiles.length} unchanged, `
    + `${filesToRun.length} to run`,
  );
  if (filesToRun.length === 0) {
    assertNoDescriptorLeak("complete Hub suite", suiteFdsBefore, captureOpenFileDescriptors());
    process.exit(0);
  }
}
const needsWorkerdPrebundle = process.env.XMATRIX_HUB_PREBUNDLE !== "0"
  && !process.env.XMATRIX_HUB_PREBUNDLED_PG_ENTRY
  && filesToRun.some((file) => file.endsWith(".e2e.mjs") && !HUB_IN_PROCESS_HTTP_E2E_FILES.has(file));
const needsInprocPrebundle = process.env.XMATRIX_HUB_PREBUNDLE !== "0"
  && !process.env.XMATRIX_HUB_PREBUNDLED_INPROC_ENTRY
  && filesToRun.some((file) => HUB_IN_PROCESS_HTTP_E2E_FILES.has(file));
const needsSourcePretranspile = process.env.XMATRIX_HUB_PREBUNDLE !== "0"
  && !process.env.XMATRIX_HUB_PRETRANSPILED_SRC;
// Build fast esbuild artifacts (source pretranspile + inproc worker) upfront
// (~1.2s) and overlap Wrangler Workerd bundling (~4-5s) with Wave 1 of
// non-Workerd suites inside `runAdaptivePool`.
const prebundle = needsInprocPrebundle || needsSourcePretranspile
  ? await prebundleHubTestWorkers({
      hubDir,
      includeWorkerd: false,
      includeInproc: needsInprocPrebundle,
    })
  : null;
const ownedCompileCacheDir = !process.env.NODE_COMPILE_CACHE?.trim() && !process.env.NODE_V8_COVERAGE
  ? mkdtempSync(path.join(os.tmpdir(), "xmatrix-hub-compile-cache-"))
  : "";
const prebundleEnv = {
  ...(ownedCompileCacheDir ? { NODE_COMPILE_CACHE: ownedCompileCacheDir } : {}),
  ...prebundle?.env,
};
const hasPretranspiledSources = Boolean(
  prebundleEnv.XMATRIX_HUB_PRETRANSPILED_SRC || process.env.XMATRIX_HUB_PRETRANSPILED_SRC,
);
const telemetry = createNodeSuiteTelemetry({
  suite: "hub",
  rootDirectory: hubDir,
  allFiles: filesToRun,
  concurrency: resourcePlan.concurrency,
  timeoutMs,
  historyFile,
  artifactFile: path.join(artifactDirectory, "hub-run.json"),
  historyOutputFile: generatedHistoryFile,
  sourceRevision: sourceRevision(),
  // Tests import TypeScript sources with plain static imports, so standard
  // tools (esbuild, tsc) see every dependency. When `prebundleHubTestWorkers`
  // has pre-transpiled `packages/hub/src/**` once, `platform-preload.mjs`
  // resolves them directly as ESM without booting `tsx` in every worker.
  imports: hasPretranspiledSources
    ? ["./test/support/platform-preload.mjs"]
    : ["tsx", "./test/support/platform-preload.mjs"],
});

function runBatchProcessCleanup(batchEnvironment) {
  // The Actions cleanup inspects Linux /proc. Other platforms rely on the
  // process-tree supervisor and must not pass native paths through Git Bash.
  if (!shouldRunHubBatchProcessCleanup()) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const cleanup = spawn(
      "bash",
      [path.join(repositoryDir, ".github/scripts/cleanup-stale-actions-processes.sh"), "--current-orphans"],
      { cwd: repositoryDir, stdio: "inherit", env: { ...process.env, ...batchEnvironment } },
    );
    cleanup.on("error", reject);
    cleanup.on("close", (status) => {
      if (status === 0) resolve();
      else reject(new Error(`Hub batch process cleanup failed with status ${status}`));
    });
  });
}

// Runtime/process-heavy files that may spawn Workerd, Postgres, HTTP servers,
// or child processes keep dedicated one-file-per-task isolation plus orphan
// cleanup. We follow relative test helper imports transitively (memoized) so
// pure in-memory helpers under `test/support/` never force hundreds of unit
// files into cold one-per-process bash cleanup loops.
const HUB_WORKERD_OR_PROC_PATTERN = /miniflare|test-hub|hub-harness|unstable_dev|from\s+["'](?:node:)?(?:child_process|http|https|net)["']|startPgHubWorker|startHubWorker|startMockUserHubWorker|startJwtPgHubWorker|startGitHubUserWorker|createServer\s*\(/u;

const HUB_PG_PATTERN = /from\s+["']pg["']|XMATRIX_TEST_POSTGRES_URL|testPostgresUrl|inTestTransaction|pg\.Pool|new Pool|isolatedPostgres|spaceSecretFixture/u;

const HUB_ENV_WRITE_PATTERN = /process\.env\s*(?:\.[A-Za-z_$][\w$]*|\[[^\]]+\])\s*=(?!=)|delete\s+process\.env|Object\.assign\(\s*process\.env/u;

const HUB_CUSTOM_ERROR_REPORTING_PATTERN = /\bstartErrorReporting\s*\(/u;
const HUB_CAPTURE_ERROR_REPORTS_PATTERN = /\bcaptureErrorReports\b/u;

const HUB_PURE_BATCH_UNSAFE_PATTERN = /process\.env\s*(?:\.[A-Za-z_$][\w$]*|\[[^\]]+\])\s*=(?!=)|delete\s+process\.env|Object\.assign\(\s*process\.env|process\.exit|(?<![A-Za-z0-9_$]\.)\bmock\.timers\b|Date\.now\s*=(?!=)|Headers\.prototype|setInterval|mkdtemp|writeFileSync|rmSync|fs\.writeFile/u;

const HUB_E2E_SHARED_OK_PATTERN = /\bstartMockUserHubWorker\s*\(|\bpageScene\s*\(|\bstartPgHubWorker\b|\bstartJwtPgHubWorker\b|\bwithOwnerWorker\b|\bstartGitHubUserWorker\b|\bwithGitHubUserScenario\b|\bsharedHandoffWorker\b|\bwithHandoffFixture\b|\busageLimitedOnMachineA\b/u;
const HUB_E2E_SHARED_DISQUALIFY_PATTERN = /\bstartHubWorker\s*\(|\bunstable_dev\b|GOOGLE_CLIENT_ID|GITHUB_APP_CLIENT_ID|process\.exit|(?<![A-Za-z0-9_$]\.)\bmock\.timers\b|Date\.now\s*=(?!=)/u;

const HUB_TEST_IMPORT_PATTERN = /(?:from|import)\s+["'](\.[^"']+)["']/gu;
const hubTestSafetyCache = new Map();

function scanHubTestSafety(absolutePath, visiting = new Set()) {
  if (hubTestSafetyCache.has(absolutePath)) return hubTestSafetyCache.get(absolutePath);
  if (visiting.has(absolutePath)) {
    return {
      workerdOrProc: false,
      pg: false,
      pureUnsafe: false,
      ownUnsafe: false,
      captureErrorReports: false,
      customErrorReporting: false,
    };
  }
  visiting.add(absolutePath);
  if (
    absolutePath.endsWith(`${path.sep}postgres-database.fixture.mjs`)
    || absolutePath.endsWith(`${path.sep}space-secret-postgres.fixture.mjs`)
    || absolutePath.endsWith(`${path.sep}space-admission-policy-postgres.fixture.mjs`)
  ) {
    const result = {
      workerdOrProc: false,
      pg: true,
      pureUnsafe: false,
      ownUnsafe: false,
      captureErrorReports: false,
      customErrorReporting: false,
    };
    hubTestSafetyCache.set(absolutePath, result);
    return result;
  }
  if (absolutePath.endsWith(`${path.sep}error-reports.mjs`)) {
    const result = {
      workerdOrProc: false,
      pg: false,
      pureUnsafe: false,
      ownUnsafe: false,
      captureErrorReports: true,
      customErrorReporting: false,
    };
    hubTestSafetyCache.set(absolutePath, result);
    return result;
  }
  let source;
  try {
    source = readFileSync(absolutePath, "utf8");
  } catch {
    return {
      workerdOrProc: true,
      pg: true,
      pureUnsafe: true,
      ownUnsafe: true,
      captureErrorReports: false,
      customErrorReporting: true,
    };
  }
  let workerdOrProc = HUB_WORKERD_OR_PROC_PATTERN.test(source);
  let pg = HUB_PG_PATTERN.test(source);
  let ownUnsafe = HUB_PURE_BATCH_UNSAFE_PATTERN.test(source);
  let captureErrorReports = HUB_CAPTURE_ERROR_REPORTS_PATTERN.test(source);
  let customErrorReporting = HUB_CUSTOM_ERROR_REPORTING_PATTERN.test(source);
  let pureUnsafe = workerdOrProc || pg || ownUnsafe || customErrorReporting;
  for (const match of source.matchAll(HUB_TEST_IMPORT_PATTERN)) {
    const resolved = path.resolve(path.dirname(absolutePath), match[1]);
    if (!resolved.includes(`${path.sep}test${path.sep}`)) continue;
    try {
      if (!statSync(resolved).isFile()) continue;
    } catch {
      continue;
    }
    const imported = scanHubTestSafety(resolved, visiting);
    if (imported.workerdOrProc) workerdOrProc = true;
    if (imported.pg) pg = true;
    if (imported.pureUnsafe) pureUnsafe = true;
    if (imported.ownUnsafe) ownUnsafe = true;
    if (imported.captureErrorReports) captureErrorReports = true;
    if (imported.customErrorReporting) customErrorReporting = true;
  }
  if (customErrorReporting) pureUnsafe = true;
  const result = { workerdOrProc, pg, pureUnsafe, ownUnsafe, captureErrorReports, customErrorReporting };
  hubTestSafetyCache.set(absolutePath, result);
  return result;
}

function classifyHubTestFile(relativeFile) {
  if (process.env.XMATRIX_HUB_TEST_ISOLATION === "process") return "runtime-isolated";
  if (
    relativeFile === "test/connector-dingtalk-crossdb.test.mjs"
    && !process.env.XMATRIX_DINGTALK_CROSSDB_SERVERS?.trim()
  ) {
    // Runs only `test.skip` unless cross-cluster servers are provided (verified
    // in `hub (packages)` via `test-dingtalk-crossdb.mjs`). Avoid booting an
    // isolated Node process + bash orphan cleanup just to skip one test.
    return "pure";
  }
  const absolutePath = path.join(hubDir, relativeFile);
  if (relativeFile.endsWith(".e2e.mjs")) {
    if (HUB_IN_PROCESS_HTTP_E2E_FILES.has(relativeFile)) return "in-process-e2e";
    try {
      const source = readFileSync(absolutePath, "utf8");
      if (
        HUB_E2E_SHARED_OK_PATTERN.test(source)
        && !HUB_E2E_SHARED_DISQUALIFY_PATTERN.test(source)
        && !HUB_ENV_WRITE_PATTERN.test(source)
      ) {
        return "e2e-shared";
      }
      const safety = scanHubTestSafety(absolutePath);
      if (!safety.workerdOrProc && safety.pg && !safety.ownUnsafe && !safety.customErrorReporting) {
        return safety.captureErrorReports ? "pg-error-batch" : "pg-batch";
      }
    } catch {
      return "runtime-isolated";
    }
    return "runtime-isolated";
  }
  if (!relativeFile.endsWith(".test.mjs")) return "runtime-isolated";
  const safety = scanHubTestSafety(absolutePath);
  if (safety.workerdOrProc) return "runtime-isolated";
  if (safety.pg) {
    if (safety.ownUnsafe || safety.customErrorReporting) return "runtime-isolated";
    return safety.captureErrorReports ? "pg-error-batch" : "pg-batch";
  }
  if (safety.pureUnsafe) return "process-batch";
  return safety.captureErrorReports ? "error-reporting-batch" : "pure";
}

function packBatchesByWeight(files, batchCount, fileWeight) {
  const bins = Array.from({ length: batchCount }, () => ({ files: [], weight: 0 }));
  const ordered = [...files].sort((left, right) => fileWeight(right) - fileWeight(left) || left.localeCompare(right));
  for (const file of ordered) {
    let lightest = bins[0];
    for (let index = 1; index < bins.length; index += 1) {
      if (bins[index].weight < lightest.weight) lightest = bins[index];
    }
    lightest.files.push(file);
    lightest.weight += fileWeight(file);
  }
  return bins.filter((bin) => bin.files.length > 0);
}

function buildHubPoolTasks(files, workerFloor, history) {
  const isolated = [];
  const inProcessE2e = [];
  const e2eShared = [];
  const pgBatched = [];
  const pgErrorBatched = [];
  const errorReportingBatched = [];
  const processBatched = [];
  const pure = [];
  const knownDuration = (file, fallbackMs) => history.files[file]?.durationMs ?? fallbackMs;
  for (const file of files) {
    const kind = classifyHubTestFile(file);
    if (kind === "pure") pure.push(file);
    else if (kind === "error-reporting-batch") errorReportingBatched.push(file);
    else if (kind === "process-batch") processBatched.push(file);
    else if (kind === "pg-batch") pgBatched.push(file);
    else if (kind === "pg-error-batch") pgErrorBatched.push(file);
    else if (kind === "in-process-e2e") inProcessE2e.push(file);
    else if (kind === "e2e-shared") e2eShared.push(file);
    else {
      isolated.push({
        kind: "isolated",
        label: file,
        files: [file],
        requiresWorkerd: file.endsWith(".e2e.mjs") && !HUB_IN_PROCESS_HTTP_E2E_FILES.has(file),
        estimatedMs: knownDuration(file, 20_000),
      });
    }
  }
  const inProcessE2eBatches = [];
  if (inProcessE2e.length > 0) {
    // Minimize cold Hono+DO bundle loads on 4-vCPU runners while keeping the
    // heaviest in-process suites on distinct lanes.
    const batchCount = Math.max(1, Math.min(inProcessE2e.length, 2));
    const bins = packBatchesByWeight(inProcessE2e, batchCount, (file) => knownDuration(file, 4_000));
    bins.forEach((bin, index) => {
      inProcessE2eBatches.push({
        kind: "in-process-e2e",
        label: `http-inproc#${index + 1} (${bin.files.length} files)`,
        files: bin.files,
        // Account for in-process Hono+DO bundle boot + 4-vCPU contention so
        // `http-inproc#1` (~25s) launches at t=0 rather than tailing behind PG.
        estimatedMs: 12_000 + bin.weight,
      });
    });
  }
  const e2eSharedBatches = [];
  if (e2eShared.length > 0) {
    // Share a pre-warmed Workerd process across at most 2 shared smokes per
    // batch so 4 heavy Workerd E2Es run in 2 balanced parallel lanes (~17-20s)
    // instead of serializing into a single 27-40s critical-path bottleneck.
    const batchCount = Math.max(1, Math.min(e2eShared.length, workerFloor, Math.ceil(e2eShared.length / 2)));
    const bins = packBatchesByWeight(e2eShared, batchCount, (file) => knownDuration(file, 4_000));
    bins.forEach((bin, index) => {
      e2eSharedBatches.push({
        kind: "e2e-shared",
        label: `e2e-shared#${index + 1} (${bin.files.length} files)`,
        files: bin.files,
        requiresWorkerd: true,
        // Account for Workerd boot + post-batch cleanup under 6-worker
        // contention so split e2e-shared batches start early instead of tailing
        // alone at workers=1.
        estimatedMs: 15_000 + bin.weight,
      });
    });
  }
  const pgBatches = [];
  if (pgBatched.length > 0) {
    // Balance PG batch count against cold Node+ESM+PG-pool boot cost (~8-10s
    // per worker on 4-vCPU runners): keep light subsets in 2 lanes and standard
    // full runs (~76s total test weight) in 3 balanced lanes (+ pg-error-batch),
    // saving one cold worker boot and freeing a Wave-2 slot so small isolated/
    // unit tasks finish inside Wave 2 instead of spilling into a Wave-3 tail.
    const totalPgWeightMs = pgBatched.reduce((sum, file) => sum + knownDuration(file, 1_800), 0);
    const maxPgBatches = totalPgWeightMs <= 20_000 ? 2 : totalPgWeightMs <= 120_000 ? 3 : 4;
    const batchCount = Math.max(1, Math.min(pgBatched.length, maxPgBatches));
    const bins = packBatchesByWeight(pgBatched, batchCount, (file) => 400 + knownDuration(file, 1_800));
    bins.forEach((bin, index) => {
      pgBatches.push({
        kind: "pg-batch",
        pgLaneIndex: index,
        label: `pg-batch#${index + 1} (${bin.files.length} files)`,
        files: bin.files,
        // Account for Node + pretranspiled Hub/DB/Protocol ESM import + PG pool boot
        // under 6-worker contention so heavier PG batches start early rather than
        // tailing behind pure batches.
        estimatedMs: 8_000 + bin.weight,
      });
    });
  }
  if (pgErrorBatched.length > 0) {
    pgBatches.push({
      kind: "pg-batch",
      pgLaneIndex: pgBatches.length,
      label: `pg-error-batch (${pgErrorBatched.length} files)`,
      files: pgErrorBatched,
      // Match `pg-batch` boot cost (Node + pretranspiled ESM graph + PG pool)
      // so `pg-error-batch` (~14-16s) launches in Wave 2 instead of tailing
      // alone at workers=1..2.
      estimatedMs: 8_000 + pgErrorBatched.reduce((sum, file) => sum + knownDuration(file, 3_000), 0),
    });
  }
  const errorReportingBatches = [];
  if (errorReportingBatched.length > 0) {
    // Only split captureErrorReports files into 2 batches when enough real test
    // weight exists to beat an extra ~11s cold Hub ESM graph boot (13 files take
    // ~2.5s of actual tests, so splitting them paid two ~12.5s lanes on CI).
    const totalErrorWeightMs = errorReportingBatched.reduce((sum, file) => sum + knownDuration(file, 500), 0);
    const maxErrorBatches = errorReportingBatched.length >= 16 && totalErrorWeightMs >= 20_000 ? 2 : 1;
    const batchCount = Math.max(1, Math.min(errorReportingBatched.length, maxErrorBatches));
    const bins = packBatchesByWeight(errorReportingBatched, batchCount, (file) => knownDuration(file, 500));
    bins.forEach((bin, index) => {
      errorReportingBatches.push({
        kind: "pure-batch",
        label: batchCount > 1
          ? `error-reporting-batch#${index + 1} (${bin.files.length} files)`
          : `error-reporting-batch (${bin.files.length} files)`,
        files: bin.files,
        estimatedMs: 11_000 + bin.weight,
      });
    });
  }
  const pureBatches = [];
  if (pure.length > 0) {
    // Avoid paying 3x ~12-14s cold Hub ESM graph boots on 4-vCPU VMs: small
    // cache-miss subsets run in 1 lane, standard (~98-file) runs pack into 2
    // balanced Wave-1 lanes even when contended CI timing history inflates
    // per-file weights above 55s (freeing a Wave-2 slot so `pg-error-batch`
    // does not spill into Wave 3), and only much larger suites fan out to 3.
    const totalPureWeightMs = pure.reduce((sum, file) => sum + knownDuration(file, 150), 0);
    const maxPureBatches = pure.length <= 15 && totalPureWeightMs <= 12_000
      ? 1
      : pure.length <= 115 && totalPureWeightMs <= 110_000
        ? 2
        : 3;
    const batchCount = Math.max(1, Math.min(pure.length, maxPureBatches));
    const bins = packBatchesByWeight(pure, batchCount, (file) => 200 + knownDuration(file, 150));
    bins.forEach((bin, index) => {
      pureBatches.push({
        kind: "pure-batch",
        label: `pure-batch#${index + 1} (${bin.files.length} files)`,
        files: bin.files,
        // Account for Hub/DB/Protocol ESM graph import cost on 4-vCPU runners so
        // pure batches start at t=0 alongside http-inproc#1 and e2e-shared#1.
        estimatedMs: 14_000 + bin.weight,
      });
    });
  }
  const processBatches = [];
  if (processBatched.length > 0) {
    const batchCount = Math.max(1, Math.min(processBatched.length, Math.ceil(processBatched.length / 3)));
    const bins = packBatchesByWeight(processBatched, batchCount, (file) => knownDuration(file, 6_000));
    bins.forEach((bin, index) => {
      processBatches.push({
        kind: "process-batch",
        label: `unit-batch#${index + 1} (${bin.files.length} files)`,
        files: bin.files,
        estimatedMs: 2_000 + bin.weight,
      });
    });
  }
  // Schedule every task longest-first so no multi-file batch or slow e2e ever
  // sits alone at workers=1 as a tail straggler.
  const tasks = [
    ...isolated,
    ...inProcessE2eBatches,
    ...e2eSharedBatches,
    ...pgBatches,
    ...errorReportingBatches,
    ...processBatches,
    ...pureBatches,
  ].sort((left, right) => right.estimatedMs - left.estimatedMs || left.label.localeCompare(right.label));
  return {
    tasks,
    isolatedCount: isolated.length,
    inProcessE2eFileCount: inProcessE2e.length,
    inProcessE2eBatchCount: inProcessE2eBatches.length,
    e2eSharedFileCount: e2eShared.length,
    e2eSharedBatchCount: e2eSharedBatches.length,
    pgBatchFileCount: pgBatched.length + pgErrorBatched.length,
    pgBatchCount: pgBatches.length,
    errorReportingFileCount: errorReportingBatched.length,
    errorReportingBatchCount: errorReportingBatches.length,
    processBatchFileCount: processBatched.length,
    processBatchCount: processBatches.length,
    pureCount: pure.length,
    pureBatchCount: pureBatches.length,
  };
}

// Mirror `packages/db/test/postgres-database.fixture.mjs`'s template lock hash
// so background per-lane template clones serialize cleanly against lane #0's
// `isolatedPostgres()` calls and never trigger SQLSTATE 55006.
function templateCloneLockKey(templateName) {
  let hash = 0x786d6174;
  for (let index = 0; index < templateName.length; index += 1) {
    hash = ((hash * 31) ^ templateName.charCodeAt(index)) | 0;
  }
  return hash;
}

const POSTGRES_IDENTIFIER = /^[a-z_][a-z0-9_]{0,62}$/u;

/**
 * Clone one dedicated clean template database per extra `pg-batch` lane during
 * Wave 1 so concurrent Wave-2 `pg-batch` lanes never serialize behind a single
 * global `pg_advisory_lock` in `isolatedPostgres()`.
 */
function preparePerLanePgTemplates(pgBatchCount) {
  const baseUrl = process.env.XMATRIX_TEST_POSTGRES_URL?.trim() || "";
  const baseTemplate = process.env.XMATRIX_TEST_POSTGRES_CLEAN_TEMPLATE?.trim() || "";
  if (pgBatchCount <= 1 || !baseUrl || !baseTemplate || !POSTGRES_IDENTIFIER.test(baseTemplate)) {
    return { templateForLane: () => Promise.resolve(baseTemplate), done: Promise.resolve() };
  }
  const laneResolvers = new Map();
  const lanePromises = new Map();
  lanePromises.set(0, Promise.resolve(baseTemplate));
  for (let lane = 1; lane < pgBatchCount; lane += 1) {
    let resolveLane;
    lanePromises.set(lane, new Promise((resolve) => { resolveLane = resolve; }));
    laneResolvers.set(lane, resolveLane);
  }
  const done = (async () => {
    let admin = null;
    try {
      const { Client } = await import("pg");
      admin = new Client({ connectionString: baseUrl });
      await admin.connect();
      const lockKey = templateCloneLockKey(baseTemplate);
      const pidTag = process.pid.toString(36);
      const prefix = baseTemplate.slice(0, 44);
      for (let lane = 1; lane < pgBatchCount; lane += 1) {
        const laneTemplate = `${prefix}_h${lane}_${pidTag}`;
        let resolved = baseTemplate;
        if (POSTGRES_IDENTIFIER.test(laneTemplate)) {
          await admin.query("SELECT pg_advisory_lock($1)", [lockKey]);
          try {
            await admin.query(`CREATE DATABASE ${laneTemplate} TEMPLATE ${baseTemplate}`);
            resolved = laneTemplate;
          } catch {
            resolved = baseTemplate;
          } finally {
            await admin.query("SELECT pg_advisory_unlock($1)", [lockKey]).catch(() => undefined);
          }
        }
        laneResolvers.get(lane)?.(resolved);
      }
    } catch {
      for (const resolveLane of laneResolvers.values()) resolveLane(baseTemplate);
    } finally {
      for (const resolveLane of laneResolvers.values()) resolveLane(baseTemplate);
      await admin?.end().catch(() => undefined);
    }
  })();
  return {
    templateForLane: (lane) => lanePromises.get(lane) ?? Promise.resolve(baseTemplate),
    done,
  };
}

let workerdPrebundle = null;
let workerdReady = true;
let pgTemplates = { templateForLane: () => Promise.resolve(""), done: Promise.resolve() };

// One file per short-lived runner process for stateful/Workerd/e2e files so
// completed Workerd fixtures can never accumulate, and its orphans are
// reclaimed as soon as it ends. Strictly pure unit files share a worker,
// HTTP-only E2Es run in-process against the real Hono app + real PostgreSQL,
// and non-Workerd mock/global-mutating unit files run sequentially in one
// dedicated isolated worker process without spawning extra nested children.
async function runTask(task, batchId, currentWorkers) {
  const startedAt = process.hrtime.bigint();
  const needsCleanup = task.kind === "isolated" || task.kind === "e2e-shared";
  let pgLaneTemplateEnv = {};
  if (task.kind === "pg-batch" && typeof task.pgLaneIndex === "number") {
    const laneTemplate = await pgTemplates.templateForLane(task.pgLaneIndex);
    if (laneTemplate) pgLaneTemplateEnv = { XMATRIX_TEST_POSTGRES_CLEAN_TEMPLATE: laneTemplate };
  }
  const workerdEnv = task.requiresWorkerd && workerdPrebundle ? workerdPrebundle.env : {};
  const batchEnvironment = task.kind === "e2e-shared"
    ? { ...prebundleEnv, ...workerdEnv, XMATRIX_HUB_SHARED_E2E_WORKER: "1", XMATRIX_ACTIONS_CLEANUP_BATCH: batchId }
    : task.kind === "in-process-e2e"
      ? { ...prebundleEnv, XMATRIX_HUB_IN_PROCESS_HTTP_E2E: "1" }
      : task.kind === "isolated"
        ? { ...prebundleEnv, ...workerdEnv, XMATRIX_ACTIONS_CLEANUP_BATCH: batchId }
        : { ...prebundleEnv, ...pgLaneTemplateEnv };
  const result = task.kind === "pure-batch" || task.kind === "pg-batch" || task.kind === "process-batch"
    ? await telemetry.runLaneAsync(task.label, 1, task.files, { isolation: "none", env: batchEnvironment })
    : task.kind === "e2e-shared" || task.kind === "in-process-e2e"
      ? await telemetry.runLaneAsync(task.label, 1, task.files, { isolation: "none", env: batchEnvironment })
      : await telemetry.runLaneAsync(task.files[0], 1, task.files, { env: batchEnvironment });
  const seconds = Number(process.hrtime.bigint() - startedAt) / 1e9;
  const outcome = result.error ? "spawn error" : result.status === 0 ? "passed" : `exit ${result.status ?? result.signal}`;
  console.log(`[hub-tests] ${task.label}: ${outcome} in ${seconds.toFixed(1)}s (workers=${currentWorkers()})`);
  if (needsCleanup) await runBatchProcessCleanup(batchEnvironment);
  return result;
}

function finish(results) {
  const evidence = telemetry.finish();
  console.log(`[hub-tests] telemetry: ${path.relative(repositoryDir, evidence.artifactFile)} sha256=${evidence.artifactSha256}`);
  console.log(`[hub-tests] next timing history: ${path.relative(repositoryDir, evidence.historyFile)} sha256=${evidence.historySha256}`);
  if (cachedHistoryFile && !shard && existsSync(evidence.historyFile)) {
    try {
      mkdirSync(path.dirname(cachedHistoryFile), { recursive: true });
      const tmpHistory = `${cachedHistoryFile}.${process.pid}.tmp`;
      copyFileSync(evidence.historyFile, tmpHistory);
      renameSync(tmpHistory, cachedHistoryFile);
    } catch {
      // Best-effort mirror into test-pass-cache; never fail a passing run.
    }
  }
  try {
    const budgets = loadCiBudgets();
    const guardrails = evaluateHubSuiteGuardrails(
      evidence.artifact.files,
      timingHistory,
      budgets.hubTestFileBudget,
    );
    const annotate = process.env.GITHUB_ACTIONS === "true";
    for (const slow of guardrails.slowFiles) {
      const message = `${slow.file} took ${slow.durationSec}s (warn budget ${guardrails.warnSec}s); consider splitting or reusing a shared Workerd/PG fixture.`;
      console.log(`[hub-tests] SLOW FILE: ${message}`);
      if (annotate) console.log(`::warning title=Slow Hub test file::${message}`);
    }
    if (guardrails.untrackedExceeded) {
      const sample = guardrails.untrackedFiles.slice(0, 5).join(", ");
      const message = `${guardrails.untrackedFiles.length} Hub test file(s) missing from packages/hub/test/timing-history.json (limit ${guardrails.maxUntrackedFiles}; e.g. ${sample}). Refresh timing-history.json to prevent shard skew.`;
      console.log(`[hub-tests] TIMING DRIFT: ${message}`);
      if (annotate) console.log(`::warning title=Hub timing-history.json drift::${message}`);
    }
  } catch (error) {
    console.log(`[hub-tests] guardrail check skipped: ${error instanceof Error ? error.message : error}`);
  }
  assertNoDescriptorLeak("complete Hub suite", suiteFdsBefore, captureOpenFileDescriptors());
  const spawnFailure = results.find((result) => result?.error);
  if (spawnFailure) throw spawnFailure.error;
  const testFailure = results.find((result) => result && result.status !== 0);
  if (testFailure) process.exit(testFailure.status ?? 1);
  contentCachePlan.recordPassed();
}

const scheduledFiles = telemetry.orderFiles(filesToRun);
const poolPlan = buildHubPoolTasks(scheduledFiles, resourcePlan.concurrency, timingHistory);
console.log(
  `[hub-tests] schedule: longest-first adaptive pool, workers=${resourcePlan.concurrency}..${resourcePlan.maxConcurrency}, `
  + `files=${scheduledFiles.length} (${poolPlan.isolatedCount} isolated + ${poolPlan.inProcessE2eFileCount} http-inproc in ${poolPlan.inProcessE2eBatchCount} batches + ${poolPlan.e2eSharedFileCount} shared-e2e in ${poolPlan.e2eSharedBatchCount} batches + ${poolPlan.pgBatchFileCount} pg-batched in ${poolPlan.pgBatchCount} batches + ${poolPlan.errorReportingFileCount} error-batched in ${poolPlan.errorReportingBatchCount} batches + ${poolPlan.processBatchFileCount} unit-batched in ${poolPlan.processBatchCount} batches + ${poolPlan.pureCount} pure in ${poolPlan.pureBatchCount} batches)`,
);
const slotDirectory = process.env.XMATRIX_HUB_TEST_SLOT_DIR || HUB_TEST_SLOT_DIRECTORY;
const acquireSlot = hostSlotsEnabled
  ? (batchId) => tryAcquireHubSlot({ batchId, count: resourcePlan.hostSlots, directory: slotDirectory })
  : () => ({ release() {} });
// The host CPU-pressure gate keeps a suite from adding files while other jobs
// saturate a shared machine. On a machine of its own the only CPU pressure is
// the suite's own Workerd startups, and gating on it left a 2-CPU pool idle
// 40% of the time. Concurrency, host slots and the memory floor still bound
// the pool.
const hostPressureGated = !resourcePlan.dedicated;
if (!hostPressureGated) console.log("[hub-tests] host CPU-pressure admission gate: off (machine of its own)");
const hasWorkerdTasks = poolPlan.tasks.some((task) => task.requiresWorkerd);
const workerdPrebundlePromise = needsWorkerdPrebundle && hasWorkerdTasks
  ? prebundleWorkerdTestWorker({ hubDir }).then((bundle) => {
      workerdPrebundle = bundle;
      workerdReady = true;
      return bundle;
    })
  : null;
workerdReady = !workerdPrebundlePromise;
pgTemplates = preparePerLanePgTemplates(poolPlan.pgBatchCount);
let poolResults;
try {
  poolResults = await runAdaptivePool(poolPlan.tasks, {
    floor: resourcePlan.concurrency,
    max: resourcePlan.maxConcurrency,
    acquireSlot,
    runTask,
    isTaskReady: (task) => !task.requiresWorkerd || workerdReady,
    // Reserve one slot for the background Wrangler dry-run until Workerd
    // bundling completes (~3-4s), avoiding CPU oversubscription while Wave 1
    // non-Workerd suites get an immediate head start.
    effectiveFloor: () => (workerdReady ? resourcePlan.concurrency : Math.max(1, resourcePlan.concurrency - 1)),
    readySignals: workerdPrebundlePromise ? [workerdPrebundlePromise] : [],
    samplePressure: hostPressureGated
      ? readHostPressure
      : () => ({ ...readHostPressure(), cpuPressure: null }),
    describeSlots: () => (hostSlotsEnabled
      ? describeHubSlots({ count: resourcePlan.hostSlots, directory: slotDirectory })
      : "  host slots are off"),
  });
} finally {
  await pgTemplates.done.catch(() => undefined);
  await workerdPrebundlePromise?.catch(() => undefined);
  await workerdPrebundle?.cleanup();
  await prebundle?.cleanup();
  if (ownedCompileCacheDir) rmSync(ownedCompileCacheDir, { recursive: true, force: true });
}
finish(poolResults);
