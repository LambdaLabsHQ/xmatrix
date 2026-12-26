import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { parse } from "yaml";

import { affectedPartitions } from "./ci-areas.mjs";
import { cacheWarmTargets, hubWarmMatrix, suppressSupersededWarmTargets } from "./ci-cache-warm.mjs";
import { discoverCoLocatedMoonBitPackages } from "./moonbit-build-lib.mjs";
import { readRepoFile, rootDir } from "./script-test-fixture.mjs";

const findStep = (steps, field, value) => steps.find((step) => step[field] === value);
const readYaml = (rel) => parse(readRepoFile(rel));

test("cacheWarmTargets selects only the fast-tier cache scopes affected by a main push", () => {
  const scope = (on = []) => ({
    node: on.includes("node"),
    web: on.includes("web"),
    rust: on.includes("rust"),
    hubTypecheck: on.includes("hubTypecheck"),
    hubPackages: on.includes("hubPackages"),
    hubFiles: on.includes("hubFiles"),
  });
  const cases = [
    [["packages/hub/src/index.ts"], ["hubTypecheck", "hubFiles"]],
    [["packages/hub/mbt/session_core/session_core.mbt"], ["node", "hubFiles"]],
    [["packages/hub/src/generated/session_core.js"], ["node", "hubTypecheck", "hubFiles"]],
    [["apps/web/mbt/lib_core/lib_core.mbt"], ["node", "web"]],
    [["packages/hub/test/example.test.mjs"], ["hubFiles"]],
    [["apps/ios/xMatrix/App.swift", "apps/android/app/build.gradle.kts"], []],
    [["packages/cli-rs/crates/cli/src/main.rs"], ["rust"]],
    [["packages/protocol/src/agent-inbox-instructions.json"], ["node", "web", "rust", "hubTypecheck", "hubPackages", "hubFiles"]],
    [["packages/protocol/src/wire-contracts.json"], ["node", "web", "rust", "hubTypecheck", "hubPackages", "hubFiles"]],
    [["apps/web/public/install.ps1"], ["node", "web", "rust"]],
    [["apps/web/src/components/dashboard/page.tsx"], ["node", "web"]],
    [["packages/protocol/src/channel-document.ts"], ["node", "web", "hubTypecheck", "hubPackages", "hubFiles"]],
    [["pnpm-lock.yaml"], ["node", "web", "hubTypecheck", "hubPackages", "hubFiles"]],
    [["scripts/ci-budget.mjs"], ["node"]],
    [["knip.jsonc"], ["node"]],
    [[".jscpd.json"], ["node"]],
    [["scripts/check-hub-db-write-ports.mjs"], ["node", "hubTypecheck"]],
    [["scripts/generated/scripts_bundle.js"], ["node", "web", "hubTypecheck"]],
    [["packages/db/src/message-control.ts"], ["node", "hubTypecheck", "hubPackages", "hubFiles"]],
    [["scripts/run-auto-routing-repro.mjs"], ["node", "hubPackages", "hubFiles"]],
    [["packages/hub/test/support/platform-preload.mjs"], ["hubPackages", "hubFiles"]],
    [["packages/hub/test/support/platform-preload-hooks.mjs"], ["hubPackages", "hubFiles"]],
    [["packages/hub/test/support/prebundle-worker.mjs"], ["hubPackages", "hubFiles"]],
    [["scripts/test-content-cache.mjs"], ["node", "web", "hubPackages", "hubFiles"]],
    [["docs/operations/ci-lint-and-public-runners.md"], ["node"]],
    [["docs/guide/getting-started.md"], ["node", "web"]],
    [["docs/releases/5.1.18/web.md", "docs/releases/README.md"], []],
  ];
  for (const [files, expected] of cases) {
    assert.deepEqual(cacheWarmTargets(files), scope(expected), files.join(", "));
  }
  assert.deepEqual(hubWarmMatrix({ hubTypecheck: false, hubPackages: false, hubFiles: false }), []);
  assert.deepEqual(hubWarmMatrix({ hubTypecheck: false, hubPackages: false, hubFiles: true }), [
    { partition: "hub-files", postgres: "true", save_turbo: "false", save_pg_seed: "true", save_hub_typecheck_cache: "false" },
  ]);
  assert.deepEqual(hubWarmMatrix({ hubTypecheck: true, hubPackages: true, hubFiles: true }), [
    { partition: "hub-typecheck", postgres: "false", save_turbo: "true", save_pg_seed: "false", save_hub_typecheck_cache: "true" },
    { partition: "hub-packages", postgres: "true", save_turbo: "false", save_pg_seed: "false", save_hub_typecheck_cache: "false" },
    { partition: "hub-files", postgres: "true", save_turbo: "false", save_pg_seed: "true", save_hub_typecheck_cache: "false" },
  ]);
});

test("ci-cache-warm.yml shares cache actions and exact keys with ci.yml, stays read-only, and registers cache pruning", () => {
  const warm = readYaml(".github/workflows/ci-cache-warm.yml");
  const ci = readYaml(".github/workflows/ci.yml");
  const prune = readYaml(".github/workflows/actions-cache-prune.yml");
  const actionSteps = (name) => readYaml(`.github/actions/${name}/action.yml`).runs.steps;
  const nodeRestore = actionSteps("node-checks-caches-restore");
  const nodeSave = actionSteps("node-checks-caches-save");
  const hubRestore = actionSteps("hub-caches-restore");
  const hubSave = actionSteps("hub-caches-save");
  const rustSave = actionSteps("rust-cli-kache-save");
  const cliReleaseSave = actionSteps("cli-release-kache-save");
  const scopedRestore = readYaml(".github/actions/scoped-turbo-cache-restore/action.yml");
  const scopedSave = readYaml(".github/actions/scoped-turbo-cache-save/action.yml");

  assert.equal(warm.name, "CI Cache Warm");
  assert.deepEqual(warm.on.push.branches, ["beta"]);
  assert.deepEqual(warm.on.push["paths-ignore"], ["docs/releases/**"]);
  assert.deepEqual(warm.permissions, { contents: "read" });
  assert.ok(prune.on.workflow_run.workflows.includes("CI Cache Warm"));

  for (const jobName of ["detect", "warm-node", "warm-web", "warm-rust", "warm-hub"]) {
    assert.match(warm.jobs[jobName].if, /vars\.XMATRIX_RUNNER_FLEET != 'self-hosted'/u);
  }
  for (const [job, group] of [
    ["warm-node", undefined],
    ["warm-web", "ci-cache-warm-web-${{ matrix.scope }}"],
    ["warm-rust", undefined],
    ["warm-hub", "ci-cache-warm-${{ matrix.partition }}"],
  ]) {
    assert.equal(warm.jobs[job].concurrency["cancel-in-progress"], true);
    if (group) assert.equal(warm.jobs[job].concurrency.group, group);
  }

  // Shared composite actions between ci.yml and ci-cache-warm.yml.
  for (const [ciJob, warmJob, uses] of [
    ["node-checks", "warm-node", "./.github/actions/node-checks-caches-restore"],
    ["node-checks", "warm-node", "./.github/actions/node-checks-caches-save"],
    ["rust-cli", "warm-rust", "./.github/actions/rust-cli-kache-restore"],
    ["rust-cli", "warm-rust", "./.github/actions/rust-cli-kache-save"],
    ["hub", "warm-hub", "./.github/actions/hub-caches-restore"],
    ["hub", "warm-hub", "./.github/actions/hub-caches-save"],
  ]) {
    assert.ok(findStep(ci.jobs[ciJob].steps, "uses", uses), `${ciJob} uses ${uses}`);
    assert.ok(findStep(warm.jobs[warmJob].steps, "uses", uses), `${warmJob} uses ${uses}`);
  }
  assert.equal(findStep(ci.jobs["rust-cli"].steps, "uses", "./.github/actions/setup-pnpm-node"), undefined);

  // Stamped release trains (`inputs.ref != ''`) never overwrite main's test-pass-cache.
  for (const [job, restoreUses, saveUses, runName] of [
    ["node-checks", "./.github/actions/node-checks-caches-restore", "./.github/actions/node-checks-caches-save", "Run shared Node checks"],
    ["hub", "./.github/actions/hub-caches-restore", "./.github/actions/hub-caches-save", "Run shared Hub checks"],
  ]) {
    const steps = ci.jobs[job].steps;
    const restore = findStep(steps, "uses", restoreUses);
    const save = findStep(steps, "uses", saveUses);
    const run = findStep(steps, "name", runName);
    assert.equal(restore.with["test-pass-lookup-only"], "${{ needs.changes.outputs.tier != 'fast' }}");
    assert.match(restore.with["restore-test-pass-cache"], /inputs\.ref == ''/u);
    assert.match(run.env.XMATRIX_TEST_CONTENT_CACHE_DIR, /inputs\.ref == ''/u);
    assert.match(save.with["save-test-pass-cache"], /inputs\.ref == ''/u);
  }

  // A release build never consumes PR-side token caches. Only a successful
  // default-branch warm run can publish a seed for subsequent PRs.
  const ciNodeRun = findStep(ci.jobs["node-checks"].steps, "name", "Run shared Node checks");
  const seed = findStep(warm.jobs["warm-node"].steps, "id", "duplicate-tokens");
  const restore = findStep(ci.jobs["node-checks"].steps, "id", "duplicate-tokens");
  assert.match(seed.if, /github\.ref == .*github\.event\.repository\.default_branch/u);
  assert.match(restore.uses, /^actions\/cache\/restore@/u);
  assert.deepEqual(restore.with, seed.with);
  assert.match(restore.if, /inputs\.ref == ''/u);
  assert.match(restore.if, /tier == 'fast'/u);
  assert.match(ciNodeRun.env.XMATRIX_JSCPD_CACHE_READ_ONLY, /matrix\.partitions == 'duplicates' && '1'/u);
  assert.equal(ciNodeRun.env.XMATRIX_STATIC_CACHE_DIR, ciNodeRun.env.XMATRIX_JSCPD_CACHE_DIR);
  assert.match(ciNodeRun.env.XMATRIX_STATIC_CACHE_READ_ONLY, /matrix\.partitions == 'duplicates' && '1'/u);
  const warmStatic = findStep(warm.jobs["warm-node"].steps, "name", "Warm duplicate scan tokens and static check caches");
  assert.equal(warmStatic.env.XMATRIX_STATIC_CACHE_DIR, warmStatic.env.XMATRIX_JSCPD_CACHE_DIR);
  for (const script of [
    "scripts/check-duplicates.mjs",
    "scripts/check-reachability.mjs",
    "scripts/check-unused-imports.mjs",
    "scripts/check-problem-surface.mjs",
    "scripts/check-module-boundaries.mjs",
    "scripts/check-db-sql-schema.mjs",
  ]) {
    assert.ok(warmStatic.run.includes(script), `warm-node warms ${script}`);
  }

  const turbo = JSON.parse(readRepoFile("turbo.json"));
  for (const [taskName, envVars] of [
    ["@xmatrix/core-mbt#moon:check", ["XMATRIX_TEST_CONTENT_CACHE_DIR", "XMATRIX_TEST_CONTENT_CACHE_MODE"]],
    ["@xmatrix/protocol#test", ["XMATRIX_TEST_CONTENT_CACHE_DIR", "XMATRIX_TEST_CONTENT_CACHE_MODE"]],
    ["@xmatrix/db#test:unit", ["XMATRIX_TEST_CONTENT_CACHE_DIR", "XMATRIX_TEST_CONTENT_CACHE_MODE"]],
    ["@xmatrix/web#test:ci", ["XMATRIX_TEST_CONTENT_CACHE_DIR", "XMATRIX_TEST_CONTENT_CACHE_MODE"]],
    ["@xmatrix/web#test", ["XMATRIX_TEST_CONTENT_CACHE_DIR", "XMATRIX_TEST_CONTENT_CACHE_MODE"]],
    ["@xmatrix/web#check:ci", ["XMATRIX_WEB_CHECK_CACHE_DIR", "XMATRIX_WEB_CHECK_CACHE_MODE"]],
  ]) {
    for (const v of envVars) {
      assert.ok(turbo.tasks[taskName]?.passThroughEnv?.includes(v), `${taskName} passes ${v}`);
    }
  }

  // Web cache parity.
  const ciWeb = ci.jobs.web.steps;
  const warmWeb = warm.jobs["warm-web"].steps;
  assert.deepEqual(
    warm.jobs["warm-web"].strategy.matrix.include.map(({ scope, partition, compile }) => ({ scope, partition, compile })),
    [
      { scope: "product", partition: "web-build", compile: "true" },
      { scope: "web-check", partition: "web-check", compile: "false" },
      { scope: "web-unit", partition: "web-unit", compile: "false" },
    ],
  );
  const ciCompiler = findStep(ciWeb, "id", "web-compiler-cache");
  const warmCompiler = findStep(warmWeb, "id", "web-compiler-cache");
  assert.equal(warmCompiler.if, "matrix.compile == 'true'");
  assert.equal(warmCompiler.with.path, ciCompiler.with.path);
  assert.equal(warmCompiler.with.key, ciCompiler.with.key);
  assert.equal(warmCompiler.with["restore-keys"].trim(), ciCompiler.with["restore-keys"].trim());
  assert.equal(findStep(ciWeb, "name", "Save the React Compiler cache").uses, "./.github/actions/web-build-cache-save");
  assert.equal(findStep(warmWeb, "name", "Save the React Compiler cache").uses, "./.github/actions/web-build-cache-save");
  assert.match(findStep(warmWeb, "name", "Save the React Compiler cache").if, /matrix\.compile == 'true'/u);
  const requireSeed = findStep(warmWeb, "name", "Require a seeded React Compiler cache after warm");
  assert.match(requireSeed.if, /matrix\.compile == 'true'/u);
  assert.match(requireSeed.run, /web-compiler-cache\/hosted/u);
  assert.match(findStep(warmWeb, "name", "Warm fixture Web ${{ matrix.partition }} caches").run, /node scripts\/ci\.mjs \$\{\{ matrix\.partition \}\}/u);

  const ciWebRun = findStep(ciWeb, "name", "Run shared web checks");
  for (const [id, saveName, usesBase, scopeVal, envVar, actionStepId, dirtyCheck] of [
    ["web-test-pass-cache", "Save Web content-addressed test pass cache", "test-pass-cache", "web-unit", "XMATRIX_TEST_CONTENT_CACHE_DIR", "test-pass-cache", null],
    ["web-check-cache", "Save Web check incremental cache", "web-check-cache", undefined, "XMATRIX_WEB_CHECK_CACHE_DIR", "web-check-cache", /steps\.web-check-dirty\.outputs\.dirty == 'true'/u],
  ]) {
    const ciR = findStep(ciWeb, "id", id);
    const warmR = findStep(warmWeb, "id", id);
    const ciS = findStep(ciWeb, "name", saveName);
    const warmS = findStep(warmWeb, "name", saveName);
    assert.equal(ciR.uses, `./.github/actions/${usesBase}-restore`);
    assert.equal(warmR.uses, ciR.uses);
    assert.equal(ciS.uses, `./.github/actions/${usesBase}-save`);
    assert.equal(warmS.uses, ciS.uses);
    if (scopeVal) {
      assert.equal(ciR.with.scope, scopeVal);
      assert.equal(warmR.with.scope, scopeVal);
      assert.equal(ciS.with.scope, scopeVal);
      assert.equal(warmS.with.scope, scopeVal);
    }
    assert.equal(ciR.with["lookup-only"], "${{ needs.changes.outputs.tier != 'fast' }}");
    assert.match(ciR.if, /inputs\.ref == ''/u);
    assert.match(ciWebRun.env[envVar], /inputs\.ref == ''/u);
    assert.match(ciS.if, /inputs\.ref == ''/u);
    assert.equal(ciS.with["cache-hit"], `\${{ steps.${id}.outputs.cache-hit }}`);
    assert.equal(warmS.with["cache-hit"], ciS.with["cache-hit"]);
    const actR = actionSteps(`${usesBase}-restore`);
    const actS = actionSteps(`${usesBase}-save`);
    assert.equal(findStep(actR, "id", actionStepId).with["lookup-only"], "${{ inputs.lookup-only == 'true' }}");
    assert.match(actS.at(-1).if, /inputs\.cache-hit != 'true'/u);
    if (dirtyCheck) {
      assert.equal(ciS.with["before-fingerprint"], `\${{ steps.${id}.outputs.fingerprint }}`);
      assert.match(actS.at(-1).if, dirtyCheck);
    }
  }

  for (const [steps, label] of [[ciWeb, "ci"], [warmWeb, "warm"]]) {
    const turboR = findStep(steps, "id", "turbo-cache");
    const turboS = findStep(steps, "name", "Save the Turbo cache");
    assert.equal(turboR.uses, "./.github/actions/scoped-turbo-cache-restore", label);
    assert.equal(turboR.with.scope, "${{ matrix.scope }}", label);
    assert.equal(turboS.uses, "./.github/actions/scoped-turbo-cache-save", label);
    assert.equal(turboS.with.scope, "${{ matrix.scope }}", label);
  }
  const saveWebTurbo = findStep(ciWeb, "name", "Save the Turbo cache");
  assert.match(saveWebTurbo.if, /steps\.turbo-cache\.outputs\.cache-hit != 'true'/u);
  assert.match(saveWebTurbo.if, /matrix\.scope != 'web-check' && matrix\.scope != 'web-unit'/u);
  assert.equal(saveWebTurbo.with["before-fingerprint"], "${{ steps.turbo-prepare.outputs.fingerprint }}");
  assert.match(saveWebTurbo.with["max-mb"], /'24'/u);

  for (const act of [scopedRestore, scopedSave]) {
    assert.equal(act.inputs.scope.required, true);
    const step = act === scopedRestore
      ? findStep(act.runs.steps, "id", "turbo-cache")
      : findStep(act.runs.steps, "name", "Save the Turbo cache");
    assert.match(step.with.key, /turbo-\$\{\{ runner\.os \}\}-\$\{\{ inputs\.scope \}\}-/u);
  }
  assert.match(findStep(scopedSave.runs.steps, "name", "Save the Turbo cache").if, /steps\.turbo-dirty\.outputs\.dirty == 'true'/u);

  // Collision safety, dirty-aware PR saves, and kache daemon stop around gc.
  assert.equal(findStep(nodeRestore, "id", "test-pass-cache").with["lookup-only"], "${{ inputs.test-pass-lookup-only == 'true' }}");
  assert.equal(findStep(nodeRestore, "id", "test-pass-fingerprint").run, "node scripts/test-content-cache.mjs fingerprint --github-output");
  assert.match(findStep(nodeSave, "name", "Save content-addressed test pass cache").if, /steps\.test-pass-dirty\.outputs\.dirty == 'true'/u);
  assert.match(findStep(nodeSave, "name", "Save the Turbo cache").if, /inputs\.turbo-cache-hit != 'true'/u);
  assert.match(findStep(nodeSave, "name", "Save the Turbo cache").if, /steps\.turbo-dirty\.outputs\.dirty == 'true'/u);
  assert.match(findStep(nodeSave, "name", "Save the Turbo cache").if, /default_branch.*steps\.turbo-dirty\.outputs\.dirty == 'true'/u);
  assert.match(findStep(nodeSave, "name", "Save the Chrome extension React Compiler cache").if, /steps\.chrome-dirty\.outputs\.should_save == 'true'/u);
  assert.match(findStep(nodeSave, "name", "Trim the Chrome extension React Compiler cache").run, /--max-mb 32/u);
  assert.match(findStep(rustSave, "name", "Save the kache store").if, /inputs\.cache-hit != 'true'/u);

  // Hosted PR Clippy restores the pinned compiler directory; only the
  // default-branch warm job may publish it into the beta cache scope.
  const setupRustKache = readYaml(".github/actions/setup-rust-kache/action.yml");
  const rustToolchainRestore = findStep(setupRustKache.runs.steps, "id", "rust-toolchain-cache");
  assert.equal(rustToolchainRestore.uses, "actions/cache/restore@v6");
  assert.equal(rustToolchainRestore.if, "runner.environment == 'github-hosted' && runner.os == 'Linux'");
  const rustBootstrapPaths = rustToolchainRestore.with.path.trim().split(/\r?\n/u);
  assert.deepEqual(rustBootstrapPaths, [
    "~/.rustup/toolchains/1.96.0-*",
    "~/.local/accelerator-ci/kache/v2.5.1",
  ]);
  assert.match(
    rustToolchainRestore.with.key,
    /hashFiles\('\.github\/actions\/setup-unix-rust-toolchain\/action\.yml', '\.github\/actions\/setup-rust-kache\/action\.yml'\)/u,
  );
  const kacheBinRestore = findStep(setupRustKache.runs.steps, "uses", "./.github/actions/cache-kache-bin");
  assert.match(kacheBinRestore.if, /steps\.rust-toolchain-cache\.outputs\.cache-hit != 'true'/u);
  assert.equal(setupRustKache.outputs["rust-toolchain-cache-hit"].value, "${{ steps.rust-toolchain-cache.outputs.cache-hit }}");
  assert.equal(setupRustKache.outputs["rust-toolchain-cache-key"].value, "${{ steps.rust-toolchain-cache.outputs.cache-primary-key }}");
  const setupUnixRust = readYaml(".github/actions/setup-unix-rust-toolchain/action.yml");
  const installUnixRust = findStep(setupUnixRust.runs.steps, "name", "Install pinned Unix Rust toolchain");
  assert.equal(installUnixRust.if, "inputs.cached-toolchain != 'true'");
  assert.equal(findStep(setupRustKache.runs.steps, "uses", "./.github/actions/setup-unix-rust-toolchain").with["cached-toolchain"], "${{ steps.rust-toolchain-cache.outputs.cache-hit }}");
  assert.match(findStep(setupUnixRust.runs.steps, "name", "Add Cargo to PATH on Unix").run, /rustup default 1\.96\.0 --force-non-host/u);
  const rustToolchainSave = findStep(warm.jobs["warm-rust"].steps, "name", "Save hosted Linux Rust toolchain cache");
  assert.equal(rustToolchainSave.uses, "actions/cache/save@v6");
  assert.equal(rustToolchainSave.with.path.trim(), rustToolchainRestore.with.path.trim());
  assert.equal(rustToolchainSave.with.key, "${{ steps.rust-kache.outputs.rust-toolchain-cache-key }}");
  assert.match(rustToolchainSave.if, /steps\.rust-kache\.outputs\.rust-toolchain-cache-hit != 'true'/u);
  assert.equal(findStep(ci.jobs["rust-cli"].steps, "uses", "./.github/actions/setup-rust-kache").id, undefined);
  assert.equal(findStep(ci.jobs["rust-cli"].steps, "uses", "actions/cache/save@v6"), undefined);

  for (const [steps, stepName, stopScript, label] of [
    [rustSave, "Trim and stop the kache cache writer", "stop-kache-daemon.sh", "rust-cli-kache-save"],
    [cliReleaseSave, "Trim and stop the kache cache writer (Unix)", "stop-kache-daemon.sh", "cli-release-kache-save (Unix)"],
    [cliReleaseSave, "Trim and stop the kache cache writer (Windows)", "stop-kache-daemon.ps1", "cli-release-kache-save (Windows)"],
    [ci.jobs["rust-cli-windows"].steps, "Trim and stop the kache cache writer", "stop-kache-daemon.ps1", "ci.yml rust-cli-windows"],
  ]) {
    const exec = findStep(steps, "name", stepName).run
      .split(/\r?\n/u).filter((l) => !l.trim().startsWith("#")).join("\n");
    const first = exec.indexOf(stopScript);
    const gc = exec.search(/\bgc\b/u);
    const last = exec.lastIndexOf(stopScript);
    assert.ok(first >= 0 && gc > first && last > gc, `${label}: stop kache daemon before and after gc`);
  }

  // Hub cache parity.
  assert.equal(
    findStep(warm.jobs["warm-hub"].steps, "uses", "./.github/actions/setup-pnpm-node").with["pnpm-filter"],
    findStep(ci.jobs.hub.steps, "uses", "./.github/actions/setup-pnpm-node").with["pnpm-filter"],
  );
  assert.equal(findStep(hubRestore, "id", "turbo-cache").uses, "./.github/actions/scoped-turbo-cache-restore");
  assert.equal(findStep(hubRestore, "id", "turbo-cache").with.scope, "hub");
  assert.match(
    findStep(hubRestore, "id", "turbo-cache").if,
    /inputs\.partition == 'hub-typecheck' \|\| inputs\.partition == 'hub'/u,
    "hub-files and hub-packages pretranspile workspace packages via esbuild and must skip turbo-Linux-hub restore",
  );
  assert.equal(
    hubRestore.some((step) => step.id === "timing-history-cache"),
    false,
    "hub-timing-history rides inside test-pass-cache instead of a separate Actions cache round-trip",
  );
  assert.equal(
    hubSave.some((step) => step.name === "Save the measured Hub test timing history"),
    false,
    "hub-timing-history rides inside test-pass-cache instead of a separate Actions cache save",
  );
  assert.equal(findStep(hubRestore, "id", "test-pass-cache").with["lookup-only"], "${{ inputs.test-pass-lookup-only == 'true' }}");
  assert.equal(findStep(hubRestore, "id", "hub-typecheck-cache").with["lookup-only"], "${{ inputs.hub-typecheck-lookup-only == 'true' }}");
  assert.match(findStep(hubSave, "name", "Save Hub content-addressed test pass cache").if, /inputs\.test-pass-cache-hit != 'true'/u);
  assert.match(findStep(hubSave, "name", "Save Hub typecheck incremental cache").if, /inputs\.hub-typecheck-cache-hit != 'true'/u);
  assert.match(findStep(hubSave, "name", "Save Hub typecheck incremental cache").if, /steps\.hub-typecheck-dirty\.outputs\.dirty == 'true'/u);
  const ciHubSteps = ci.jobs.hub.steps;
  assert.match(findStep(ciHubSteps, "uses", "./.github/actions/hub-caches-restore").with["restore-hub-typecheck-cache"], /inputs\.ref == ''/u);
  assert.equal(findStep(ciHubSteps, "uses", "./.github/actions/hub-caches-restore").with["hub-typecheck-lookup-only"], "${{ needs.changes.outputs.tier != 'fast' }}");
  assert.match(findStep(ciHubSteps, "name", "Run shared Hub checks").env.XMATRIX_HUB_TYPECHECK_CACHE_DIR, /inputs\.ref == ''/u);
  assert.match(findStep(ciHubSteps, "uses", "./.github/actions/hub-caches-save").with["save-hub-typecheck-cache"], /inputs\.ref == ''/u);
  assert.equal(findStep(warm.jobs["warm-hub"].steps, "name", "Build isolated PostgreSQL 17 test tools").if, "matrix.postgres == 'true'");
  const restoreSeed = findStep(hubRestore, "id", "pg-seed-cache").with;
  const saveSeed = findStep(hubSave, "name", "Save pre-migrated PostgreSQL 17 template cluster").with;
  assert.equal(saveSeed.key, restoreSeed.key);
  assert.equal(restoreSeed["restore-keys"], undefined, "a previous schema must never seed a different migration tree");
  const migrationScripts = new Set();
  const migrationStack = [path.join(rootDir, "packages/db/scripts/migrate.mjs")];
  while (migrationStack.length > 0) {
    const current = migrationStack.pop();
    const rel = path.relative(rootDir, current).replaceAll("\\", "/");
    if (migrationScripts.has(rel)) continue;
    migrationScripts.add(rel);
    const source = fs.readFileSync(current, "utf8");
    for (const match of source.matchAll(/\bfrom\s+["'](\.[^"']+)["']/gu)) {
      migrationStack.push(path.resolve(path.dirname(current), match[1]));
    }
  }
  for (const input of [...migrationScripts, "packages/db/migrations/**", "scripts/run-auto-routing-repro.mjs", "pnpm-lock.yaml"]) {
    assert.ok(restoreSeed.key.includes(`'${input}'`), `PostgreSQL seed must invalidate on ${input}`);
  }
  assert.match(findStep(hubSave, "name", "Save pre-migrated PostgreSQL 17 template cluster").if, /inputs\.pg-seed-cache-hit != 'true'/u);
  const hubSaveTurbo = findStep(hubSave, "name", "Save the Turbo cache");
  assert.equal(hubSaveTurbo.uses, "./.github/actions/scoped-turbo-cache-save");
  assert.equal(hubSaveTurbo.with.scope, "hub");
  assert.equal(hubSaveTurbo.with["max-mb"], "32");
  assert.match(hubSaveTurbo.if, /inputs\.turbo-cache-hit != 'true'/u);
  assert.equal(hubSaveTurbo.with["before-fingerprint"], "${{ inputs.turbo-fingerprint }}");
});

test("every cross-package include_str! input compiled by packages/cli-rs triggers both rust-cli CI and warm-rust", () => {
  const rustRoot = path.join(rootDir, "packages/cli-rs");
  const crossPackageInputs = new Set();
  const walk = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (entry.name === "target" || entry.name === "node_modules") continue;
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(full);
        continue;
      }
      if (!entry.name.endsWith(".rs")) continue;
      const src = fs.readFileSync(full, "utf8");
      for (const match of src.matchAll(/include_(?:str|bytes)!\(\s*"([^"]+)"\s*\)/gu)) {
        const resolved = path.resolve(path.dirname(full), match[1]);
        const rel = path.relative(rootDir, resolved).replaceAll("\\", "/");
        if (!rel.startsWith("packages/cli-rs/")) {
          crossPackageInputs.add(rel);
        }
      }
    }
  };
  walk(rustRoot);
  assert.ok(crossPackageInputs.size > 0, "expected cross-package Rust include_str! inputs");
  for (const rel of [...crossPackageInputs].sort()) {
    assert.ok(
      affectedPartitions([rel]).includes("rust-cli"),
      `ci-areas.mjs must trigger rust-cli for Rust compile-time input ${rel}`,
    );
    assert.equal(
      cacheWarmTargets([rel]).rust,
      true,
      `ci-cache-warm.mjs must warm rust kache for Rust compile-time input ${rel}`,
    );
  }
});

test("every discovered co-located MoonBit package triggers both node-checks CI and warm-node", () => {
  const coLocated = discoverCoLocatedMoonBitPackages(rootDir);
  assert.ok(coLocated.length > 0, "expected co-located MoonBit packages");
  for (const pkg of coLocated) {
    for (const sample of [`${pkg.relMbtDir}/sample.mbt`, `${pkg.relGeneratedDir}/sample.js`]) {
      assert.ok(
        affectedPartitions([sample]).includes("node-checks"),
        `ci-areas.mjs must trigger node-checks for MoonBit input ${sample}`,
      );
      assert.equal(
        cacheWarmTargets([sample]).node,
        true,
        `ci-cache-warm.mjs must warm node caches for MoonBit input ${sample}`,
      );
    }
  }
});

test("suppressSupersededWarmTargets prevents stale detect runs from cancelling newer warm jobs", () => {
  const older = cacheWarmTargets(["packages/db/src/client.ts", "packages/cli-rs/crates/cli/src/main.rs"]);
  const newer = cacheWarmTargets(["packages/db/src/space-control.ts"]);
  const filtered = suppressSupersededWarmTargets(older, newer);
  assert.equal(filtered.rust, true, "non-overlapping scope must still be warmed");
  assert.equal(filtered.hubPackages, false, "overlapping hub-packages must defer to newer beta commit");
  assert.equal(filtered.hubFiles, false, "overlapping hub-files must defer to newer beta commit");
  assert.equal(filtered.hubTypecheck, false, "overlapping hub-typecheck must defer to newer beta commit");
  assert.equal(filtered.node, false, "overlapping node must defer to newer beta commit");

  const warm = readYaml(".github/workflows/ci-cache-warm.yml");
  const selectStep = findStep(warm.jobs.detect.steps, "id", "select");
  assert.match(selectStep.run, /git ls-remote origin refs\/heads\/beta/u);
  assert.match(selectStep.run, /--superseded-file/u);
});
