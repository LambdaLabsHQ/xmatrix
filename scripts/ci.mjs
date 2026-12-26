#!/usr/bin/env node
/**
 * CI partition orchestrator (`scripts/ci.mjs`).
 *
 * Thin runtime/env/port-lease shell delegating partition graph construction,
 * Windows quoting, stageId deduplication, browser sharding, and ring links
 * extraction to `scripts/mbt/ci_and_gates_core`.
 */
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

import { WEB_E2E_FIXTURE_ENV } from "../apps/web/e2e/fixture-env.mjs";
import { androidToolchainEnv } from "./ci-android-toolchain.mjs";
import { partitionNames } from "./ci-areas.mjs";
import { runAdmittedCiStages } from "./ci-host-admission.mjs";
import { nodeTestParallelGroup, nodeTestStages } from "./ci-node-tests.mjs";
import { playwrightPortIsFree, preferredPlaywrightPort } from "./ci-playwright-port.mjs";
import { leasePort } from "./ci-port-lease.mjs";
import { ProgressStageError } from "./ci-progress.mjs";
import { discoverScriptTests } from "./ci-script-tests.mjs";
import { ciBuildStagePlanJson, ciExtractRingLinksNameJson } from "./generated/scripts_bundle.js";
import { rustCompileCacheEnv } from "./kache-env.mjs";
import { playwrightLinuxLibraryPath } from "./playwright-linux-deps.mjs";
import { rustTestThreadCount } from "./rust-test-threads.mjs";
import { partitionCachedTests } from "./test-content-cache.mjs";
import { turboCacheArgs } from "./turbo-cache.mjs";

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const requested = process.argv.slice(2);
const selected = requested.length > 0 ? requested : partitionNames;

// Authoritative CI check catalog (mirrors root `package.json` `check:*` / `*:check`
// and matches MoonBit `ci_planner_core.mbt` static & executable gates):
//   "moon:check" | oxlint | scripts/formal-coverage.mjs | scripts/check-hub-db-write-ports.mjs
//   scripts/version.mjs | scripts/google-play-discovery.mjs | scripts/app-store-connect-openapi.mjs | scripts/x-ads-spec.mjs
//   "check:duplicates" | "check:reachability" | "check:unused-imports" | "check:problem-surface"
//   "check:ast-grep" | "check:declarative-controls" | "check:module-boundaries" | "check:db-sql-schema"
//   "catalogs:check" | "check:ifc-dsl" | "check:css-duplicate-rules" | "check:sql-migrations"
//   "check:line-limit" | "check:lifecycle" | "check:live-doc" | "check:formal-hygiene"
const IGNORE_OPAQUE_SCRIPT_FILES = [
  "apps/chrome-extension/scripts/build-app-cache.mjs",
  "apps/web/src/components/dashboard/typescript-require.cjs",
  "scripts/app-store-connect.mjs",
  "scripts/check-ast-grep.mjs",
  "scripts/check-css-duplicate-rules.mjs",
  "scripts/check-db-sql-schema.mjs",
  "scripts/check-declarative-control-invariants.mjs",
  "scripts/check-duplicates.mjs",
  "scripts/check-formal-verification-hygiene.mjs",
  "scripts/check-hub-db-write-ports.mjs",
  "scripts/check-lifecycle-ratchet.mjs",
  "scripts/check-module-boundaries.mjs",
  "scripts/check-problem-surface.mjs",
  "scripts/check-reachability.mjs",
  "scripts/check-sql-migrations.mjs",
  "scripts/check-unidirectional-ifc.mjs",
  "scripts/check-unused-imports.mjs",
  "scripts/chrome-store.mjs",
  "scripts/ci-areas.mjs",
  "scripts/ci-budget.mjs",
  "scripts/ci-ledger.mjs",
  "scripts/ci-port-lease.mjs",
  "scripts/cloudflare-workers-api.mjs",
  "scripts/compile-ifc-dsl.mjs",
  "scripts/deny-scan.mjs",
  "scripts/deploy-config.mjs",
  "scripts/desktop-updater-manifest.mjs",
  "scripts/dual-coverage.mjs",
  "scripts/formal-coverage.mjs",
  "scripts/formal-mutation-coverage.mjs",
  "scripts/harness-matrix.mjs",
  "scripts/host-task-slots.mjs",
  "scripts/hub-canary-deploy.mjs",
  "scripts/hub-release-handoff.mjs",
  "scripts/kache-env.mjs",
  "scripts/production-postgres-config-policy.mjs",
  "scripts/production-release-policy.mjs",
  "scripts/publish-github-release.mjs",
  "scripts/r2-release-store.mjs",
  "scripts/release-asset-handoff.mjs",
  "scripts/release-notes.mjs",
  "scripts/release-train.mjs",
  "scripts/server-beta-deploy.mjs",
  "scripts/static-file-cache.mjs",
  "scripts/test-telemetry/node-suite.mjs",
  "scripts/turbo-cache.mjs",
  "scripts/verify-production-deployment-receipt.mjs",
  "scripts/version.mjs",
  "scripts/web-build-cache.mjs",
  "scripts/web-release-handoff.mjs",
  "scripts/wrangler-secret-policy.mjs",
];

function fail(message) {
  console.error(`[ci] ${message}`);
  process.exit(1);
}

const require = createRequire(import.meta.url);
function resolveDirectNodeBin(pkgJsonSpecifier, relativeBin, fallbackArgs) {
  try {
    const binPath = path.resolve(path.dirname(require.resolve(pkgJsonSpecifier)), relativeBin);
    if (existsSync(binPath)) return { command: process.execPath, args: [binPath, ...fallbackArgs.slice(2)] };
  } catch {
    // Fall back to pnpm exec when running partitions without node_modules.
  }
  return { command: "pnpm", args: fallbackArgs };
}

const rustCache = rustCompileCacheEnv(process.env);
const rustTestThreads = rustTestThreadCount();
const linuxCi = process.platform === "linux" && Boolean(process.env.CI);
const playwrightLinuxDepsDir = path.join(os.homedir(), ".cache", "xmatrix", "playwright-linux-deps");
const playwrightRuntimeEnv = linuxCi
  ? { LD_LIBRARY_PATH: playwrightLinuxLibraryPath(playwrightLinuxDepsDir, process.env.LD_LIBRARY_PATH) }
  : {};

const playwrightPortLease = await leasePort({ preferred: preferredPlaywrightPort(), isFree: playwrightPortIsFree });
process.on("exit", playwrightPortLease.release);

const scriptTests = discoverScriptTests(rootDir);
const scriptCachePlan = selected.includes("node-checks")
  ? partitionCachedTests({
      rootDir,
      scope: "node-scripts",
      files: scriptTests,
      extraFiles: ["scripts/ci.mjs", "scripts/ci-node-tests.mjs"],
      ignoreOpaqueFiles: IGNORE_OPAQUE_SCRIPT_FILES,
    })
  : null;
if (scriptCachePlan?.enabled) {
  console.log(
    `[ci] script test content cache: ${scriptCachePlan.cachedFiles.length}/${scriptTests.length} unchanged, ${scriptCachePlan.uncachedFiles.length} to run`,
  );
}
const uncachedScriptSet = scriptCachePlan?.enabled ? new Set(scriptCachePlan.uncachedFiles) : null;
const activeScriptTestStages = nodeTestStages({ allFiles: scriptTests })
  .map((stage) => {
    if (!uncachedScriptSet) return stage;
    const args = stage.args.filter((a) => !(a.endsWith(".test.mjs") || a.endsWith(".e2e.mjs")) || uncachedScriptSet.has(a));
    return { ...stage, args };
  })
  .filter((stage) => stage.args.some((a) => a.endsWith(".test.mjs") || a.endsWith(".e2e.mjs")));

if (selected.some((name) => name === "rust-cli" || name.startsWith("rust-clippy"))) {
  mkdirSync(path.join(rootDir, "packages/cli-rs/target"), { recursive: true });
}

const ringRes = JSON.parse(
  ciExtractRingLinksNameJson(readFileSync(path.join(rootDir, "packages/cli-rs/Cargo.lock"), "utf8")),
);
if (!ringRes.ok) fail(ringRes.error);

const { scripts } = JSON.parse(readFileSync(path.join(rootDir, "package.json"), "utf8"));
const turboInv = resolveDirectNodeBin("turbo/package.json", "bin/turbo", ["exec", "turbo"]);
const oxlintInv = resolveDirectNodeBin("oxlint/package.json", "bin/oxlint", [
  "exec", "oxlint", "--config", ".oxlintrc.json", "--type-aware", "--deny-warnings", ".",
]);
const playwrightShard = process.env.XMATRIX_PLAYWRIGHT_SHARD || "";
const mobileInputMatrix = !process.env.XMATRIX_PLAYWRIGHT_SHARD || process.env.XMATRIX_PLAYWRIGHT_SHARD.startsWith("1/");
function resolveChannelVisibleArgs(shard) {
  if (shard === "channel-visible") {
    return ["--project=performance", "--no-deps", "e2e/channel-visible-performance.spec.ts"];
  }
  return [];
}

const planRes = JSON.parse(ciBuildStagePlanJson(JSON.stringify({
  selected,
  platform: process.platform,
  linuxCi,
  rootDir,
  nodeExec: process.execPath,
  comspec: process.env.ComSpec || "cmd.exe",
  androidGradle: path.join(rootDir, "apps", "android", process.platform === "win32" ? "gradlew.bat" : "gradlew"),
  cliRsDir: path.join(rootDir, "packages/cli-rs"),
  androidDir: path.join(rootDir, "apps/android"),
  clippyWindowsTargetDir: path.join(rootDir, "packages/cli-rs/target/clippy-windows"),
  clippyTargetDir: path.join(rootDir, "packages/cli-rs/target/clippy"),
  ringLinksName: ringRes.value,
  rustTestThreads: String(rustTestThreads),
  rustCacheEnv: rustCache.env,
  playwrightLinuxDepsDir,
  playwrightShard,
  mobileInputMatrix,
  channelVisibleArgs: resolveChannelVisibleArgs(playwrightShard),
  playwrightPortBase: String(playwrightPortLease.port),
  playwrightRuntimeEnv,
  playwrightFixtureEnv: WEB_E2E_FIXTURE_ENV,
  hubTestShard: process.env.XMATRIX_HUB_TEST_SHARD || "",
  nodeTestParallelGroup,
  turboCommand: turboInv.command,
  turboPrefixArgs: turboInv.args,
  turboCacheArgs: turboCacheArgs(),
  androidEnv: androidToolchainEnv(),
  scripts,
  oxlintCommand: oxlintInv.command,
  oxlintArgs: oxlintInv.args,
  activeScriptTestStages,
})));

if (!planRes.ok) fail(planRes.error);

if (selected.some((p) => p === "rust-cli" || p === "rust-cli-windows")) {
  console.log(rustCache.enabled ? `[ci] kache enabled: ${rustCache.detail}` : `[ci] ${rustCache.detail}`);
}

const partitionStages = planRes.value.map((step) => ({
  ...step,
  env: { ...process.env, ...step.env },
}));

try {
  await runAdmittedCiStages(partitionStages);
  scriptCachePlan?.recordPassed();
} catch (error) {
  if (error instanceof ProgressStageError) process.exit(1);
  throw error;
}
