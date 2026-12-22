#!/usr/bin/env node
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

import { runAdmittedCiStages } from "./ci-host-admission.mjs";
import { androidToolchainEnv } from "./ci-android-toolchain.mjs";
import { partitionNames } from "./ci-areas.mjs";
import {
  nodeTestParallelGroup,
  nodeTestStages,
} from "./ci-node-tests.mjs";
import {
  playwrightPortIsFree,
  preferredPlaywrightPort,
} from "./ci-playwright-port.mjs";
import { leasePort } from "./ci-port-lease.mjs";
import { ProgressStageError } from "./ci-progress.mjs";
import { discoverScriptTests } from "./ci-script-tests.mjs";
import { rustCompileCacheEnv } from "./kache-env.mjs";
import { playwrightLinuxLibraryPath } from "./playwright-linux-deps.mjs";
import { rustTestThreadCount } from "./rust-test-threads.mjs";
import { partitionCachedTests } from "./test-content-cache.mjs";
import { turboCacheArgs } from "./turbo-cache.mjs";
import { WEB_E2E_FIXTURE_ENV } from "../apps/web/e2e/fixture-env.mjs";

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const requested = process.argv.slice(2);
const selected = requested.length > 0 ? requested : partitionNames;
const pnpm = "pnpm";
const cargo = process.platform === "win32" ? "cargo.exe" : "cargo";
const commandProcessor = process.env.ComSpec || "cmd.exe";
const androidGradle = path.join(
  rootDir,
  "apps",
  "android",
  process.platform === "win32" ? "gradlew.bat" : "gradlew",
);
const rustCache = rustCompileCacheEnv(process.env);
const rustTestThreads = rustTestThreadCount();
const linuxCi = process.platform === "linux" && Boolean(process.env.CI);
const playwrightLinuxDepsDir = path.join(
  os.homedir(),
  ".cache",
  "xmatrix",
  "playwright-linux-deps",
);
// One functional shard owns the engine matrix. Lightweight node tests
// can still run without either browser installed.
const mobileInputMatrix = !process.env.XMATRIX_PLAYWRIGHT_SHARD
  || process.env.XMATRIX_PLAYWRIGHT_SHARD.startsWith("1/");
const playwrightEngines = mobileInputMatrix ? ["chromium", "webkit"] : ["chromium"];
const playwrightInstallArgs = [
  "--filter",
  "@xmatrix/web",
  "exec",
  "playwright",
  "install",
  ...playwrightEngines,
];
const playwrightRuntimeEnv = linuxCi
  ? {
      LD_LIBRARY_PATH: playwrightLinuxLibraryPath(
        playwrightLinuxDepsDir,
        process.env.LD_LIBRARY_PATH,
      ),
    }
  : {};
// Same fixture env as Playwright webServer (apps/web/e2e/fixture-env.mjs).
const playwrightFixtureEnv = WEB_E2E_FIXTURE_ENV;
// Local partition runs can run concurrently in several worktrees, so they get
// a process-scoped port; CI keeps a fixed one for readable logs. Neither
// is trusted blindly: our runners are self-hosted and share a host, and a
// cancelled run can leave its server holding the port, so the preference only
// stands while nothing is listening on it.
// Use GITHUB_ACTIONS (not CI): a local CI-equivalent browser run may set CI=1
// for Playwright behavior, which would otherwise force every worktree onto
// 24611.
// The port is leased, not merely probed: the preview server binds it minutes later,
// after install and build, and a probe says nothing about that window. The
// lease is held until this process exits so a neighbouring worktree can never
// pick the same port and lose the race at bind time.
const playwrightPortLease = await leasePort({
  preferred: preferredPlaywrightPort(),
  isFree: playwrightPortIsFree,
});
const playwrightPortBase = playwrightPortLease.port;
process.on("exit", playwrightPortLease.release);
const scriptTests = discoverScriptTests(rootDir);
const scriptCachePlan = selected.includes("node-checks")
  ? partitionCachedTests({
      rootDir,
      scope: "node-scripts",
      files: scriptTests,
      extraFiles: ["scripts/ci.mjs", "scripts/ci-node-tests.mjs"],
      // CLI modules whose direct contract tests run against synthetic tmpdirs
      // or explicitly hashed static repo fixtures (all test entries remain
      // fail-closed on untracked repo I/O and whole-repo scans).
      ignoreOpaqueFiles: [
        "scripts/check-duplicates.mjs",
        "scripts/chrome-store.mjs",
        "scripts/ci-areas.mjs",
        "scripts/ci-budget.mjs",
        "scripts/ci-ledger.mjs",
        "scripts/ci-port-lease.mjs",
        "scripts/cloudflare-workers-api.mjs",
        "scripts/deny-scan.mjs",
        "scripts/deploy-config.mjs",
        "scripts/desktop-updater-manifest.mjs",
        "scripts/harness-matrix.mjs",
        "scripts/host-task-slots.mjs",
        "scripts/hub-canary-deploy.mjs",
        "scripts/hub-release-handoff.mjs",
        "scripts/kache-env.mjs",
        "scripts/publish-github-release.mjs",
        "scripts/r2-release-store.mjs",
        "scripts/release-asset-handoff.mjs",
        "scripts/release-notes.mjs",
        "scripts/release-train.mjs",
        "scripts/server-beta-deploy.mjs",
        "scripts/turbo-cache.mjs",
        "scripts/verify-production-deployment-receipt.mjs",
        "scripts/version.mjs",
        "scripts/web-build-cache.mjs",
        "scripts/web-release-handoff.mjs",
        "scripts/wrangler-secret-policy.mjs",
      ],
    })
  : null;
if (scriptCachePlan?.enabled) {
  console.log(
    `[ci] script test content cache: ${scriptCachePlan.cachedFiles.length}/${scriptTests.length} unchanged, `
    + `${scriptCachePlan.uncachedFiles.length} to run`,
  );
}
const uncachedScriptSet = scriptCachePlan?.enabled
  ? new Set(scriptCachePlan.uncachedFiles)
  : null;
const activeScriptTestStages = nodeTestStages({ allFiles: scriptTests })
  .map((stage) => {
    if (!uncachedScriptSet) return stage;
    const filteredArgs = stage.args.filter(
      (arg) => !(arg.endsWith(".test.mjs") || arg.endsWith(".e2e.mjs")) || uncachedScriptSet.has(arg),
    );
    return { ...stage, args: filteredArgs };
  })
  .filter((stage) => stage.args.some((arg) => arg.endsWith(".test.mjs") || arg.endsWith(".e2e.mjs")));

function turboArgs(tasks, filter) {
  const args = [
    "exec",
    "turbo",
    "run",
    ...tasks,
    `--filter=${filter}`,
    "--output-logs=new-only",
  ];
  return [...args, ...turboCacheArgs()];
}

const hubWorkspaceBuild = {
  label: "Build Hub workspace dependencies",
  command: pnpm,
  args: [
    "exec",
    "turbo",
    "run",
    "build",
    "--filter=@xmatrix/hub^...",
    "--filter=@xmatrix/billing-official",
    "--output-logs=new-only",
    ...turboCacheArgs(),
  ],
};
const hubRenderConfig = {
  label: "Render the CI Hub deployment config",
  command: process.execPath,
  args: ["scripts/deploy-config.mjs", "render", "ci", "hub"],
};
const hubTypecheckAndWritePorts = {
  label: "Typecheck hub and check Hub/DB single-writer capability ports",
  command: process.execPath,
  args: ["scripts/check-hub-db-write-ports.mjs", "--typecheck"],
  parallelGroup: "hub-checks",
  parallelLane: "typecheck",
};
const hubBundle = {
  label: "Bundle hub for deploy",
  command: pnpm,
  args: ["--dir", "packages/hub", "exec", "wrangler", "deploy", "--dry-run", "--config", "wrangler.generated.ci.toml"],
  parallelGroup: "hub-checks",
  parallelLane: "bundle",
};
const hubTest = {
  label: "Test hub",
  command: pnpm,
  args: ["--filter", "@xmatrix/hub", "test:ci"],
  parallelGroup: "hub-checks",
  parallelLane: "test",
};

const rustCliTest = {
  label: "Test Rust CLI",
  command: cargo,
  args: ["test"],
  cwd: path.join(rootDir, "packages/cli-rs"),
  // Explicit kache wrapper with conservative Windows native-cache flags.
  // Still runs the full cargo test suite — no checks are skipped.
  // Workers come from this job's share of the machine
  // (scripts/rust-test-threads.mjs). Do not replace the full suite with
  // filtered or feature-specific variants.
  // A compiler crash is a required-gate failure and is never retried.
  env: { ...rustCache.env, RUST_TEST_THREADS: String(rustTestThreads) },
};

// The Windows gate runs the same suite through cargo-nextest, which runs the
// test binaries side by side instead of one after another (the serial run
// spent 2m18s there, 61s of it in one binary), each test in its own process.
// Linux keeps `cargo test`, so both execution models stay exercised. Nextest
// does not run doctests; the doctest pass keeps the suite complete.
const rustCliNextest = {
  ...rustCliTest,
  label: "Test Rust CLI (nextest)",
  args: ["nextest", "run", "--no-fail-fast", "--test-threads", String(rustTestThreads)],
  env: { ...rustCache.env },
};
const rustCliDocTest = {
  ...rustCliTest,
  label: "Test Rust CLI doctests",
  args: ["test", "--doc"],
};

const rustClippy = {
  label: "Check Clippy (-D warnings)",
  command: cargo,
  args: ["clippy", "--workspace", "--all-targets", "--locked", "--", "-D", "warnings"],
  cwd: path.join(rootDir, "packages/cli-rs"),
  env: rustCache.env,
};

// Windows-only code (`cfg(windows)`) is compiled nowhere else before a pull
// request merges: the native Windows suite gates the stable train, and a beta
// first builds it in the release's cli-build, where a dead function under
// `deny(warnings)` failed two betas in a row. Clippy cross-checks that target
// from Linux. Checking needs no Windows linker or SDK; only ring's build script
// compiles C (cl.exe and lib.exe), so its link output is overridden by the
// `links` name the lockfile resolves (ring_core_<version>_). A ring upgrade
// changes the name and the check fails until this matches it again.
// The Windows lane can start before Cargo's Linux lane creates `target`.
// Prepare their common parent before either compiler creates temporary files.
if (selected.some((name) => name === "rust-cli" || name.startsWith("rust-clippy"))) {
  mkdirSync(path.join(rootDir, "packages/cli-rs/target"), { recursive: true });
}
const windowsTarget = "x86_64-pc-windows-msvc";
const rustClippyWindows = {
  ...rustClippy,
  label: `Check Clippy for ${windowsTarget} (-D warnings)`,
  args: [
    "clippy",
    "--workspace",
    "--all-targets",
    "--locked",
    "--target",
    windowsTarget,
    "--config",
    `target.${windowsTarget}.${ringLinksName()}.rustc-link-lib=[]`,
    "--",
    "-D",
    "warnings",
  ],
  env: {
    ...rustClippy.env,
    CARGO_TARGET_DIR: path.join(rootDir, "packages/cli-rs/target/clippy-windows"),
  },
};

function ringLinksName() {
  const lock = readFileSync(path.join(rootDir, "packages/cli-rs/Cargo.lock"), "utf8");
  const version = /\[\[package\]\]\r?\nname = "ring"\r?\nversion = "([^"]+)"/.exec(lock)?.[1];
  if (!version) fail("packages/cli-rs/Cargo.lock does not resolve ring.");
  return `ring_core_${version.replaceAll(/[.-]/g, "_")}_`;
}

// `rust-cli` compiles the tests first, then runs Clippy beside their run: the
// suite mostly waits on spawned processes and timers, so the check fits in its
// idle CPU, while two compiles side by side only slowed each other. Clippy
// gets its own target directory so neither waits on the other's Cargo build
// lock; kache still shares compiled dependencies between them.
const rustCliTestBuild = {
  ...rustCliTest,
  label: "Build Rust CLI tests",
  args: ["test", "--no-run"],
};
const rustClippyBesideTests = {
  ...rustClippy,
  env: {
    ...rustClippy.env,
    CARGO_TARGET_DIR: path.join(rootDir, "packages/cli-rs/target/clippy"),
  },
  parallelGroup: "rust-cli",
  parallelLane: "clippy",
};
const rustCliTestBesideClippy = {
  ...rustCliTest,
  parallelGroup: "rust-cli",
  parallelLane: "test",
};

// The production build remains part of the fast Web validation because it is
// the authoritative Web typecheck. The standalone browser partition also
// needs the same fixture-env build. When callers request both partitions in
// one process (as required CI does), stageId deduplication below executes it
// once and lets Playwright consume the resulting tree.
const webBuildStep = {
  stageId: "web-production-build",
  // The complete Web partition includes the same lint and typecheck that
  // run independently in fast CI. Browser shards reuse this exact fixture.
  label: selected.includes("web") ? "Test and build web" : "Build web",
  command: process.execPath,
  args: ["scripts/web-build-cache.mjs", "--", pnpm, ...turboArgs(
    selected.includes("web") ? ["test:ci", "check:ci", "e2e:build"] : ["e2e:build"],
    "@xmatrix/web",
  )],
};

const webHandoffStep = {
  stageId: "web-handoff-check",
  label: "Verify isolated Web deployment",
  command: process.execPath,
  args: ["scripts/check-web-handoff.mjs"],
};

// XMATRIX_PLAYWRIGHT_SHARD lets hosted CI spread the browser run over parallel
// jobs. `<n>/<count>` runs one shard of the functional projects; `performance`
// runs only the browser performance budget. Playwright keeps a project's
// dependency chain in one shard, so `performance` (ordered after the
// functional projects only to keep host contention out of its wall-clock
// budget) would pull every functional case into one shard; a sharded run
// gives the budget a machine of its own instead. Each keeps one worker so
// renderer CPU measurements stay isolated. Every shard together is the full
// browser run.
function browserTestStages() {
  const shard = process.env.XMATRIX_PLAYWRIGHT_SHARD;
  const stage = (label, extraArgs) => ({
    // webServer only starts the prebuilt tree, then the disjoint Web,
    // mock-app, and Relay V2 projects share that one production server.
    label,
    command: pnpm,
    args: ["--filter", "@xmatrix/web", "test:e2e:ci", ...extraArgs],
    env: {
      ...playwrightRuntimeEnv,
      ...playwrightFixtureEnv,
      CI: "1",
      PLAYWRIGHT_PORT: String(playwrightPortBase),
      PLAYWRIGHT_PREBUILT: "1",
    },
  });
  if (!shard) return [stage("Test browser projects", [])];
  if (shard === "performance") {
    return [stage("Test the browser performance budget", ["--project=performance", "--no-deps"])];
  }
  if (shard === "channel-visible") {
    return [
      stage("Test the channel loading visibility baseline", [
        "--project=performance",
        "--no-deps",
        "e2e/channel-visible-performance.spec.ts",
      ]),
    ];
  }
  return [
    stage(`Test functional browser projects (shard ${shard})`, [
      "--project=web",
      "--project=mock-app",
      `--shard=${shard}`,
    ]),
  ];
}

// The two hosted Node jobs share a build prerequisite. The static job
// runs the duplicate scan beside the other CPU-heavy checks, away from
// timing-sensitive process-tree tests. A combined invocation builds once.
// `nodeBuildStage` builds `@xmatrix/protocol`, `@xmatrix/core-mbt`,
// `@xmatrix/billing`, and `@xmatrix/billing-official` once before the parallel
// lanes start so `protocol:test`, `chrome-extension:test`, `billing:test`, and
// `check:reachability` share one built `dist` without concurrent write races.
// `node-checks` also builds `@xmatrix/db` in the same serial invocation. Only
// `@xmatrix/db#test:unit` reads `packages/db/dist`, but its `tsc` build is a
// single-threaded task that stretches from ~6s to ~21s when left to compete
// with the eight parallel test lanes on a 4-CPU hosted runner, becoming the
// node-checks tail. Building it beside the uncached protocol `tsc` in the
// barrier keeps that work off the test lanes' critical path; on a cache hit
// Turbo only replays the result.
function nodeBuildArgs(filters) {
  return [
    "exec",
    "turbo",
    "run",
    "build",
    ...filters.map((filter) => `--filter=${filter}`),
    "--output-logs=new-only",
    ...turboCacheArgs(),
  ];
}
const nodeBuildStage = {
  stageId: "node-build",
  label: "Build protocol and billing for executable evidence",
  command: pnpm,
  args: nodeBuildArgs(["@xmatrix/protocol", "@xmatrix/billing-official"]),
};
const nodeChecksBuildStage = {
  stageId: "node-checks-build",
  label: "Build protocol, billing, and database for executable evidence",
  command: pnpm,
  args: nodeBuildArgs(["@xmatrix/protocol", "@xmatrix/billing-official", "@xmatrix/db"]),
};
const nodeSetupStages = [
  nodeChecksBuildStage,
];
const nodeTestLanes = [
  {
    // Content-addressed Turbo cache replays unchanged MoonBit Z3 proofs in
    // <0.2s while re-verifying automatically on any core-mbt or prover change.
    label: "Verify MoonBit core (check, test, Z3 moon prove, zero-drift ESM)",
    command: pnpm,
    args: turboArgs(["moon:check"], "@xmatrix/core-mbt"),
    parallelGroup: nodeTestParallelGroup,
    parallelLane: "moonbit-prove",
  },
  {
    // Content-addressed Turbo cache replays unchanged protocol test passes in
    // <0.5s while invalidating automatically on any protocol/core-mbt change.
    label: "Test protocol",
    command: pnpm,
    args: turboArgs(["test"], "@xmatrix/protocol"),
    parallelGroup: nodeTestParallelGroup,
    parallelLane: "protocol-test",
  },
  {
    // `nodeBuildStage` already built `@xmatrix/billing` (`@xmatrix/billing-official^...`), so
    // invoke its tests directly without rebuilding `dist`.
    label: "Test the default billing policy",
    command: pnpm,
    args: ["--filter", "@xmatrix/billing", "exec", "node", "--test", "test/**/*.test.mjs"],
    parallelGroup: nodeTestParallelGroup,
    parallelLane: "billing-test",
  },
  {
    // Content-addressed Turbo cache replays unchanged `@xmatrix/db` unit tests
    // while invalidating automatically on any db/protocol/billing change.
    label: "Check PostgreSQL package and migrations",
    command: pnpm,
    args: turboArgs(["test:unit"], "@xmatrix/db"),
    parallelGroup: nodeTestParallelGroup,
    parallelLane: "db-check",
  },
  {
    label: "Check PostgreSQL migrations",
    command: process.execPath,
    args: ["packages/db/scripts/migrate.mjs", "check"],
    parallelGroup: nodeTestParallelGroup,
    parallelLane: "db-check",
  },
  {
    // Content-addressed Turbo cache replays unchanged Chrome extension package
    // tests in <0.5s while tracking apps/web/src and apps/web/public inputs.
    label: "Test the Chrome extension",
    command: pnpm,
    args: turboArgs(["test"], "@xmatrix/chrome-extension"),
    parallelGroup: nodeTestParallelGroup,
    parallelLane: "chrome-extension-test",
  },
  {
    // Runs in `node-checks` where `setup-moonbit-prover` installs Moon + Z3.
    label: "Check formal verification coverage ratchet (Z3 non-vacuity, COI, wiring)",
    command: process.execPath,
    args: ["scripts/formal-coverage.mjs", "--check-ratchet"],
    parallelGroup: nodeTestParallelGroup,
    parallelLane: "formal-coverage-check",
  },
  ...activeScriptTestStages,
];
const nodeStaticParallelGroup = nodeTestParallelGroup;
// Avoid starting a package manager per concurrent static check. Keep the
// root manifest authoritative and delegate compound commands and hooks.
const { scripts } = JSON.parse(readFileSync(path.join(rootDir, "package.json"), "utf8"));
function staticCheck(name) {
  const script = scripts[name];
  if (/^node scripts\/[a-z0-9-]+\.mjs(?: --check)?$/u.test(script)
      && !scripts[`pre${name}`] && !scripts[`post${name}`]) {
    return { command: process.execPath, args: script.split(" ").slice(1) };
  }
  return { command: pnpm, args: ["run", name] };
}

const require = createRequire(import.meta.url);
function resolveDirectNodeBin(pkgJsonSpecifier, relativeBin, fallbackArgs) {
  try {
    const pkgPath = require.resolve(pkgJsonSpecifier);
    const binPath = path.resolve(path.dirname(pkgPath), relativeBin);
    if (existsSync(binPath)) {
      return { command: process.execPath, args: [binPath, ...fallbackArgs.slice(2)] };
    }
  } catch {
    // Fall back to pnpm exec when running partitions (e.g. android) without node_modules.
  }
  return { command: pnpm, args: fallbackArgs };
}

const nodeStaticStages = [
  {
    // Runs on the static runner so multi-threaded type-aware oxlint never
    // starves CPU-timing-sensitive protocol/db unit tests in `node-checks`.
    label: "Check Oxlint (--type-aware --deny-warnings)",
    ...resolveDirectNodeBin("oxlint/package.json", "bin/oxlint", [
      "exec",
      "oxlint",
      "--config",
      ".oxlintrc.json",
      "--type-aware",
      "--deny-warnings",
      ".",
    ]),
    parallelGroup: nodeStaticParallelGroup,
    parallelLane: "oxlint",
  },
  {
    label: "Check dependency reachability",
    ...staticCheck("check:reachability"),
    parallelGroup: nodeStaticParallelGroup,
    parallelLane: "reachability-check",
  },
  {
    label: "Check unused imports",
    ...staticCheck("check:unused-imports"),
    parallelGroup: nodeStaticParallelGroup,
    parallelLane: "static-guards-a",
  },
  {
    label: "Check problem-surface bare-code boundaries",
    ...staticCheck("check:problem-surface"),
    parallelGroup: nodeStaticParallelGroup,
    parallelLane: "static-guards-a",
  },
  {
    label: "Check structural AST guardrails (ast-grep)",
    ...staticCheck("check:ast-grep"),
    parallelGroup: nodeStaticParallelGroup,
    parallelLane: "static-guards-a",
  },
  {
    label: "Check declarative control invariants",
    ...staticCheck("check:declarative-controls"),
    parallelGroup: nodeStaticParallelGroup,
    parallelLane: "static-guards-a",
  },
  {
    label: "Check module boundaries & acyclicity",
    ...staticCheck("check:module-boundaries"),
    parallelGroup: nodeStaticParallelGroup,
    parallelLane: "static-guards-b",
  },
  {
    label: "Check offline PostgreSQL SQL schema integrity",
    ...staticCheck("check:db-sql-schema"),
    parallelGroup: nodeStaticParallelGroup,
    parallelLane: "static-guards-b",
  },
  {
    label: "Check synchronized versions",
    command: process.execPath,
    args: ["scripts/version.mjs", "check"],
    parallelGroup: nodeStaticParallelGroup,
    parallelLane: "static-guards-b",
  },
  {
    label: "Check pinned Agent command catalogs",
    ...staticCheck("catalogs:check"),
    parallelGroup: nodeStaticParallelGroup,
    parallelLane: "static-guards-b",
  },
  {
    label: "Check unidirectional IFC-DSL zero-drift",
    ...staticCheck("check:ifc-dsl"),
    parallelGroup: nodeStaticParallelGroup,
    parallelLane: "static-guards-b",
  },
  {
    label: "Check pinned Google Play API operation catalog",
    command: process.execPath,
    args: ["scripts/google-play-discovery.mjs", "--check"],
    parallelGroup: nodeStaticParallelGroup,
    parallelLane: "static-guards-b",
  },
  {
    label: "Check duplicate CSS rules",
    ...staticCheck("check:css-duplicate-rules"),
    parallelGroup: nodeStaticParallelGroup,
    parallelLane: "static-guards-b",
  },
  {
    label: "Check pinned Apple API types and operation catalog",
    command: process.execPath,
    args: ["scripts/app-store-connect-openapi.mjs", "--check"],
    parallelGroup: nodeStaticParallelGroup,
    parallelLane: "static-guards-b",
  },
  {
    label: "Check PostgreSQL migration DDL safety (squawk)",
    ...staticCheck("check:sql-migrations"),
    parallelGroup: nodeStaticParallelGroup,
    parallelLane: "static-guards-b",
  },
  {
    label: "Check source line limit (≤5000)",
    ...staticCheck("check:line-limit"),
    parallelGroup: nodeStaticParallelGroup,
    parallelLane: "static-guards-b",
  },
  {
    label: "Check lifecycle shape budget",
    ...staticCheck("check:lifecycle"),
    parallelGroup: nodeStaticParallelGroup,
    parallelLane: "static-guards-b",
  },
  {
    label: "Check Live Document de-messaging boundaries",
    ...staticCheck("check:live-doc"),
    parallelGroup: nodeStaticParallelGroup,
    parallelLane: "static-guards-b",
  },
  {
    label: "Check formal verification hygiene",
    ...staticCheck("check:formal-hygiene"),
    parallelGroup: nodeStaticParallelGroup,
    parallelLane: "static-guards-b",
  },
];

const partitions = {
  "node-checks": [...nodeSetupStages, ...nodeTestLanes],
  web: [webBuildStep, webHandoffStep],
  // Pull request CI splits `web` over three jobs that each fit its two-minute
  // budget: the unit tests, the production build, and its lint and typecheck.
  // The full tier keeps the checked build above as the authoritative check.
  "web-unit": [
    {
      label: "Test web",
      command: pnpm,
      args: turboArgs(["test:ci"], "@xmatrix/web"),
    },
  ],
  "web-build": [webBuildStep, webHandoffStep],
  "web-check": [
    {
      label: "Typecheck and lint web",
      command: pnpm,
      args: turboArgs(["check:ci"], "@xmatrix/web"),
    },
  ],
  "web-browser": [
    {
      label: `Install Playwright ${playwrightEngines.join(" and ")}`,
      command: pnpm,
      args: playwrightInstallArgs,
    },
    ...(linuxCi
      ? [
          {
            label: "Prepare Playwright Linux dependencies",
            command: process.execPath,
            args: ["scripts/playwright-linux-deps.mjs", playwrightLinuxDepsDir, ...playwrightEngines],
          },
        ]
      : []),
    webBuildStep,
    ...(mobileInputMatrix ? [{
      label: "Verify mobile editing on Chromium and WebKit",
      command: process.execPath,
      args: ["--test", "--test-name-pattern=Mobile input contract|Android Process/229", "scripts/unidirectional-ifc-redteam.test.mjs"],
      env: { ...playwrightRuntimeEnv, XMATRIX_REQUIRE_MOBILE_BROWSERS: "1" },
    }] : []),
    ...browserTestStages(),
  ],
  // Exact-SHA gate: build the Hub's workspace dependencies once, then typecheck,
  // the full suite and the production bundle in parallel. typecheck:ci / test:ci
  // intentionally skip package pretest hooks so protocol is not rebuilt. The
  // bundle lane is the deploy's wrangler dry-run, of the product config rendered
  // with the placeholder `ci` profile (no deployment's identity), so a bundling
  // break fails the PR instead of the production release.
  hub: [
    hubWorkspaceBuild,
    hubRenderConfig,
    hubTypecheckAndWritePorts,
    hubTest,
    hubBundle,
  ],
  // Hosted CI splits the Hub gate over parallel jobs: one static job
  // (typecheck, deploy bundle and the workspace packages' PostgreSQL tests)
  // and XMATRIX_HUB_TEST_SHARD slices of the Hub test files. Together they run
  // exactly what the `hub` partition runs.
  "hub-static": [
    hubWorkspaceBuild,
    hubRenderConfig,
    hubTypecheckAndWritePorts,
    {
      ...hubTest,
      label: "Test PostgreSQL workspace packages",
      env: { XMATRIX_HUB_SUITE_PART: "packages" },
    },
    hubBundle,
  ],
  "hub-typecheck": [
    hubWorkspaceBuild,
    hubRenderConfig,
    hubTypecheckAndWritePorts,
    hubBundle,
  ],
  "hub-packages": [
    {
      ...hubTest,
      label: "Test PostgreSQL workspace packages",
      env: { XMATRIX_HUB_SUITE_PART: "packages" },
      parallelGroup: undefined,
      parallelLane: undefined,
    },
  ],
  "hub-files": [
    {
      ...hubTest,
      label: `Test hub files${process.env.XMATRIX_HUB_TEST_SHARD ? ` (shard ${process.env.XMATRIX_HUB_TEST_SHARD})` : ""}`,
      env: { XMATRIX_HUB_SUITE_PART: "files" },
      parallelGroup: undefined,
      parallelLane: undefined,
    },
  ],
  desktop: [
    {
      label: "Test and build desktop",
      command: pnpm,
      args: turboArgs(["test", "build"], "@xmatrix/desktop"),
    },
  ],
  android: [
    {
      label: "Test and lint Android",
      // Windows batch files require a command processor; Node cannot execute
      // them directly. The wrapper path and arguments are CI-owned constants.
      command: process.platform === "win32" ? commandProcessor : androidGradle,
      args:
        process.platform === "win32"
          ? [
              "/d",
              "/c",
              androidGradle,
              ":app:testDebugUnitTest",
              ":app:lintDebug",
              "--stacktrace",
            ]
          : [":app:testDebugUnitTest", ":app:lintDebug", "--stacktrace"],
      cwd: path.join(rootDir, "apps/android"),
      // Fills in JAVA_HOME and ANDROID_HOME only when nothing else has. A
      // developer Mac routinely has both installed and neither exported, and
      // Gradle then reports them missing one at a time. Runners export both,
      // so this contributes nothing there.
      env: androidToolchainEnv(),
    },
  ],
  "rust-cli": [
    rustCliTestBuild,
    rustClippyBesideTests,
    { ...rustClippyWindows, parallelGroup: "rust-cli", parallelLane: "clippy" },
    rustCliTestBesideClippy,
  ],
  // PRs give each target a runner. The cache warmer still runs both in
  // one workspace so the shared archive contains both sets of artifacts.
  "rust-clippy-linux": [rustClippy],
  "rust-clippy-windows": [rustClippyWindows],
  "rust-clippy": [
    { ...rustClippy, parallelGroup: "rust-clippy", parallelLane: "linux" },
    { ...rustClippyWindows, parallelGroup: "rust-clippy", parallelLane: "windows" },
  ],
  duplicates: [
    // Reachability reads the built exports, so this partition builds too.
    nodeBuildStage,
    {
      label: "Check duplicated code",
      ...staticCheck("check:duplicates"),
      parallelGroup: nodeStaticParallelGroup,
      parallelLane: "duplicates",
    },
    ...nodeStaticStages,
  ],
  // The Windows required gate runs the same Cargo suite. Platform-independent
  // duplicate-source validation runs in its own parallel required partition.
  "rust-cli-windows": [rustCliNextest, rustCliDocTest],
};

function fail(message) {
  console.error(`[ci] ${message}`);
  process.exit(1);
}

function commandForPlatform(step) {
  if (process.platform !== "win32" || step.command !== pnpm) {
    return { command: step.command, args: step.args };
  }

  const quote = (value) =>
    /\s|["&<>|^]/.test(value) ? `"${value.replaceAll('"', '""')}"` : value;
  return {
    command: process.env.ComSpec || "cmd.exe",
    args: ["/d", "/s", "/c", [step.command, ...step.args].map(quote).join(" ")],
  };
}

function runnableStep(partition, step) {
  const invocation = commandForPlatform(step);
  return {
    label: `${partition}: ${step.label}`,
    command: invocation.command,
    args: invocation.args,
    cwd: step.cwd ?? rootDir,
    env: { ...process.env, ...step.env },
    parallelGroup: step.parallelGroup,
    parallelLane: step.parallelLane,
  };
}

for (const partition of selected) {
  if (!Object.hasOwn(partitions, partition)) {
    fail(
      `Unknown partition '${partition}'. Expected one of: ${Object.keys(partitions).join(", ")}.`,
    );
  }
}

if (
  selected.some(
    (partition) => partition === "rust-cli" || partition === "rust-cli-windows",
  )
) {
  if (rustCache.enabled) {
    console.log(`[ci] kache enabled: ${rustCache.detail}`);
  } else {
    console.log(`[ci] ${rustCache.detail}`);
  }
}

const seenStageIds = new Set();
const partitionStages = selected.flatMap((partition) =>
  partitions[partition]
    .filter((step) => {
      if (!step.stageId) return true;
      if (seenStageIds.has(step.stageId)) return false;
      seenStageIds.add(step.stageId);
      return true;
    })
    .map((step) => runnableStep(partition, step)),
);
try {
  await runAdmittedCiStages(partitionStages);
  scriptCachePlan?.recordPassed();
} catch (error) {
  if (error instanceof ProgressStageError) process.exit(1);
  throw error;
}
