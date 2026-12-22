import assert from "node:assert/strict";
import test from "node:test";
import { parse } from "yaml";

import { cacheWarmTargets, hubWarmMatrix } from "./ci-cache-warm.mjs";
import { readRepoFile } from "./script-test-fixture.mjs";

function stepById(steps, id) {
  return steps.find((step) => step.id === id);
}

function stepByName(steps, name) {
  return steps.find((step) => step.name === name);
}

function stepByUses(steps, uses) {
  return steps.find((step) => step.uses === uses);
}

test("cacheWarmTargets selects only the fast-tier cache scopes affected by a main push", () => {
  assert.deepEqual(cacheWarmTargets(["packages/hub/src/index.ts"]), {
    node: false,
    web: false,
    rust: false,
    hubPackages: false,
    hubFiles: true,
  });
  assert.deepEqual(cacheWarmTargets(["apps/ios/xMatrix/App.swift", "apps/android/app/build.gradle.kts"]), {
    node: false,
    web: false,
    rust: false,
    hubPackages: false,
    hubFiles: false,
  });
  assert.deepEqual(cacheWarmTargets(["packages/cli-rs/crates/cli/src/main.rs"]), {
    node: false,
    web: false,
    rust: true,
    hubPackages: false,
    hubFiles: false,
  });
  assert.deepEqual(cacheWarmTargets(["apps/web/src/components/dashboard/page.tsx"]), {
    node: true,
    web: true,
    rust: false,
    hubPackages: false,
    hubFiles: false,
  });
  assert.deepEqual(cacheWarmTargets(["packages/protocol/src/channel-document.ts"]), {
    node: true,
    web: true,
    rust: false,
    hubPackages: true,
    hubFiles: true,
  });
  assert.deepEqual(cacheWarmTargets(["pnpm-lock.yaml"]), {
    node: true,
    web: true,
    rust: false,
    hubPackages: true,
    hubFiles: true,
  });
  assert.deepEqual(cacheWarmTargets(["scripts/ci-budget.mjs"]), {
    node: true,
    web: false,
    rust: false,
    hubPackages: false,
    hubFiles: false,
  });
  assert.deepEqual(cacheWarmTargets(["packages/db/src/message-control.ts"]), {
    node: true,
    web: false,
    rust: false,
    hubPackages: true,
    hubFiles: true,
  });
  assert.deepEqual(cacheWarmTargets(["scripts/run-auto-routing-repro.mjs"]), {
    node: true,
    web: false,
    rust: false,
    hubPackages: true,
    hubFiles: true,
  });
  for (const supportFile of [
    "packages/hub/test/support/platform-preload.mjs",
    "packages/hub/test/support/platform-preload-hooks.mjs",
    "packages/hub/test/support/prebundle-worker.mjs",
  ]) {
    assert.deepEqual(cacheWarmTargets([supportFile]), {
      node: false,
      web: false,
      rust: false,
      hubPackages: true,
      hubFiles: true,
    }, supportFile);
  }
  assert.deepEqual(cacheWarmTargets(["scripts/test-content-cache.mjs"]), {
    node: true,
    web: true,
    rust: false,
    hubPackages: true,
    hubFiles: true,
  });
  assert.deepEqual(cacheWarmTargets(["docs/operations/ci-lint-and-public-runners.md"]), {
    node: true,
    web: false,
    rust: false,
    hubPackages: false,
    hubFiles: false,
  });
  assert.deepEqual(cacheWarmTargets(["docs/guide/getting-started.md"]), {
    node: true,
    web: true,
    rust: false,
    hubPackages: false,
    hubFiles: false,
  });
  assert.deepEqual(cacheWarmTargets(["docs/releases/5.1.18/web.md", "docs/releases/README.md"]), {
    node: false,
    web: false,
    rust: false,
    hubPackages: false,
    hubFiles: false,
  });

  assert.deepEqual(hubWarmMatrix({ hubPackages: false, hubFiles: false }), []);
  assert.deepEqual(hubWarmMatrix({ hubPackages: false, hubFiles: true }), [
    { partition: "hub-files", save_turbo: "false", save_pg_seed: "true" },
  ]);
  assert.deepEqual(hubWarmMatrix({ hubPackages: true, hubFiles: true }), [
    { partition: "hub-packages", save_turbo: "true", save_pg_seed: "false" },
    { partition: "hub-files", save_turbo: "false", save_pg_seed: "true" },
  ]);
});

test("ci-cache-warm.yml shares cache actions and exact keys with ci.yml, stays read-only, and registers cache pruning", () => {
  const warm = parse(readRepoFile(".github/workflows/ci-cache-warm.yml"));
  const ci = parse(readRepoFile(".github/workflows/ci.yml"));
  const prune = parse(readRepoFile(".github/workflows/actions-cache-prune.yml"));
  const nodeRestore = parse(readRepoFile(".github/actions/node-checks-caches-restore/action.yml")).runs.steps;
  const nodeSave = parse(readRepoFile(".github/actions/node-checks-caches-save/action.yml")).runs.steps;
  const hubRestore = parse(readRepoFile(".github/actions/hub-caches-restore/action.yml")).runs.steps;
  const hubSave = parse(readRepoFile(".github/actions/hub-caches-save/action.yml")).runs.steps;
  const rustSave = parse(readRepoFile(".github/actions/rust-cli-kache-save/action.yml")).runs.steps;

  assert.equal(warm.name, "CI Cache Warm");
  assert.deepEqual(warm.on.push.branches, ["beta"]);
  assert.deepEqual(warm.on.push["paths-ignore"], ["docs/releases/**"]);
  assert.equal(warm.permissions.contents, "read");
  assert.deepEqual(Object.keys(warm.permissions), ["contents"]);
  assert.ok(prune.on.workflow_run.workflows.includes("CI Cache Warm"));

  for (const jobName of ["detect", "warm-node", "warm-web", "warm-rust", "warm-hub"]) {
    assert.match(warm.jobs[jobName].if, /vars\.XMATRIX_RUNNER_FLEET != 'self-hosted'/u);
  }
  assert.equal(warm.jobs["warm-node"].concurrency["cancel-in-progress"], true);
  assert.equal(warm.jobs["warm-web"].concurrency["cancel-in-progress"], true);
  assert.equal(
    warm.jobs["warm-web"].concurrency.group,
    "ci-cache-warm-web-${{ matrix.scope }}",
  );
  assert.equal(warm.jobs["warm-rust"].concurrency["cancel-in-progress"], true);
  assert.equal(warm.jobs["warm-hub"].concurrency["cancel-in-progress"], true);
  assert.equal(
    warm.jobs["warm-hub"].concurrency.group,
    "ci-cache-warm-${{ matrix.partition }}",
  );

  // Node and Rust cache steps share composite actions between ci.yml and ci-cache-warm.yml.
  const ciNodeRestore = stepByUses(ci.jobs["node-checks"].steps, "./.github/actions/node-checks-caches-restore");
  assert.ok(ciNodeRestore, "ci.yml uses node-checks-caches-restore");
  assert.ok(stepByUses(warm.jobs["warm-node"].steps, "./.github/actions/node-checks-caches-restore"));
  assert.ok(stepByUses(ci.jobs["node-checks"].steps, "./.github/actions/node-checks-caches-save"));
  assert.ok(stepByUses(warm.jobs["warm-node"].steps, "./.github/actions/node-checks-caches-save"));
  assert.equal(ciNodeRestore.with["test-pass-lookup-only"], "${{ needs.changes.outputs.tier != 'fast' }}");
  const ciNodeSave = stepByUses(ci.jobs["node-checks"].steps, "./.github/actions/node-checks-caches-save");
  const ciNodeRun = stepByName(ci.jobs["node-checks"].steps, "Run shared Node checks");
  // Stamped release trains (`inputs.ref != ''`) run under `refs/heads/main` with
  // version-bumped manifests and must never overwrite main's `test-pass-cache`.
  assert.match(ciNodeRestore.with["restore-test-pass-cache"], /inputs\.ref == ''/u);
  assert.match(ciNodeRun.env.XMATRIX_TEST_CONTENT_CACHE_DIR, /inputs\.ref == ''/u);
  assert.match(ciNodeSave.with["save-test-pass-cache"], /inputs\.ref == ''/u);

  // A release build never consumes PR-side token caches. Only a successful
  // default-branch warm run can publish a seed for subsequent PRs.
  const seed = stepById(warm.jobs["warm-node"].steps, "duplicate-tokens");
  const restore = stepById(ci.jobs["node-checks"].steps, "duplicate-tokens");
  assert.match(seed.if, /github\.ref == .*github\.event\.repository\.default_branch/u);
  assert.match(restore.uses, /^actions\/cache\/restore@/u);
  assert.deepEqual(restore.with, seed.with);
  assert.match(restore.if, /inputs\.ref == ''/u);
  assert.match(restore.if, /tier == 'fast'/u);
  assert.match(ciNodeRun.env.XMATRIX_JSCPD_CACHE_READ_ONLY, /matrix\.partitions == 'duplicates' && '1'/u);

  const turbo = JSON.parse(readRepoFile("turbo.json"));
  for (const taskName of ["@xmatrix/protocol#test", "@xmatrix/db#test:unit", "@xmatrix/web#test:ci", "@xmatrix/web#test"]) {
    assert.ok(
      turbo.tasks[taskName]?.passThroughEnv?.includes("XMATRIX_TEST_CONTENT_CACHE_DIR"),
      `${taskName} passes XMATRIX_TEST_CONTENT_CACHE_DIR through Turbo`,
    );
    assert.ok(
      turbo.tasks[taskName]?.passThroughEnv?.includes("XMATRIX_TEST_CONTENT_CACHE_MODE"),
      `${taskName} passes XMATRIX_TEST_CONTENT_CACHE_MODE through Turbo`,
    );
  }
  assert.ok(
    turbo.tasks["@xmatrix/web#check:ci"]?.passThroughEnv?.includes("XMATRIX_WEB_CHECK_CACHE_DIR"),
    "@xmatrix/web#check:ci passes XMATRIX_WEB_CHECK_CACHE_DIR through Turbo",
  );
  assert.ok(
    turbo.tasks["@xmatrix/web#check:ci"]?.passThroughEnv?.includes("XMATRIX_WEB_CHECK_CACHE_MODE"),
    "@xmatrix/web#check:ci passes XMATRIX_WEB_CHECK_CACHE_MODE through Turbo",
  );

  assert.ok(stepByUses(ci.jobs["rust-cli"].steps, "./.github/actions/rust-cli-kache-restore"));
  assert.ok(stepByUses(warm.jobs["warm-rust"].steps, "./.github/actions/rust-cli-kache-restore"));
  assert.ok(stepByUses(ci.jobs["rust-cli"].steps, "./.github/actions/rust-cli-kache-save"));
  assert.ok(stepByUses(warm.jobs["warm-rust"].steps, "./.github/actions/rust-cli-kache-save"));
  assert.equal(
    stepByUses(ci.jobs["rust-cli"].steps, "./.github/actions/setup-pnpm-node"),
    undefined,
    "rust-cli already runs actions/setup-node and never invokes pnpm",
  );

  // Web cache key parity: same-lockfile React Compiler cache and Turbo scopes that
  // match fast-tier `ci.yml` (`product`, `web-check`, `web-unit`).
  const ciWebSteps = ci.jobs.web.steps;
  const warmWeb = warm.jobs["warm-web"];
  const warmWebSteps = warmWeb.steps;
  const warmWebMatrix = warmWeb.strategy.matrix.include;
  assert.deepEqual(
    warmWebMatrix.map((entry) => ({
      scope: entry.scope,
      partition: entry.partition,
      compile: entry.compile,
    })),
    [
      { scope: "product", partition: "web-build", compile: "true" },
      { scope: "web-check", partition: "web-check", compile: "false" },
      { scope: "web-unit", partition: "web-unit", compile: "false" },
    ],
  );
  const ciCompiler = stepById(ciWebSteps, "web-compiler-cache");
  const warmCompiler = stepById(warmWebSteps, "web-compiler-cache");
  assert.equal(warmCompiler.if, "matrix.compile == 'true'");
  assert.equal(warmCompiler.with.path, ciCompiler.with.path);
  assert.equal(warmCompiler.with.key, ciCompiler.with.key);
  assert.equal(warmCompiler.with["restore-keys"].trim(), ciCompiler.with["restore-keys"].trim());
  const ciCompilerSave = stepByName(ciWebSteps, "Save the React Compiler cache");
  const warmCompilerSave = stepByName(warmWebSteps, "Save the React Compiler cache");
  assert.equal(ciCompilerSave.uses, "./.github/actions/web-build-cache-save");
  assert.equal(warmCompilerSave.uses, ciCompilerSave.uses);
  assert.match(warmCompilerSave.if, /matrix\.compile == 'true'/u);
  assert.match(
    stepByName(warmWebSteps, "Require a seeded React Compiler cache after warm").if,
    /matrix\.compile == 'true'/u,
  );
  assert.match(
    stepByName(warmWebSteps, "Require a seeded React Compiler cache after warm").run,
    /web-compiler-cache\/hosted/u,
  );

  const ciWebTurbo = stepById(ciWebSteps, "turbo-cache");
  const warmWebTurbo = stepById(warmWebSteps, "turbo-cache");
  assert.equal(ciWebTurbo.uses, "./.github/actions/scoped-turbo-cache-restore");
  assert.equal(warmWebTurbo.uses, ciWebTurbo.uses);
  assert.equal(ciWebTurbo.with.scope, "${{ matrix.scope }}");
  assert.equal(warmWebTurbo.with.scope, ciWebTurbo.with.scope);
  assert.equal(
    stepByName(ciWebSteps, "Save the Turbo cache").uses,
    "./.github/actions/scoped-turbo-cache-save",
  );
  assert.equal(
    stepByName(warmWebSteps, "Save the Turbo cache").uses,
    stepByName(ciWebSteps, "Save the Turbo cache").uses,
  );
  assert.equal(stepByName(ciWebSteps, "Save the Turbo cache").with.scope, "${{ matrix.scope }}");
  assert.equal(
    stepByName(warmWebSteps, "Save the Turbo cache").with.scope,
    stepByName(ciWebSteps, "Save the Turbo cache").with.scope,
  );
  assert.match(stepByName(ciWebSteps, "Save the Turbo cache").if, /steps\.turbo-cache\.outputs\.cache-hit != 'true'/u);
  assert.match(
    stepByName(warmWebSteps, "Warm fixture Web ${{ matrix.partition }} caches").run,
    /node scripts\/ci\.mjs \$\{\{ matrix\.partition \}\}/u,
  );
  const ciWebTestPassRestore = stepById(ciWebSteps, "web-test-pass-cache");
  const warmWebTestPassRestore = stepById(warmWebSteps, "web-test-pass-cache");
  const ciWebTestPassSave = stepByName(ciWebSteps, "Save Web content-addressed test pass cache");
  const warmWebTestPassSave = stepByName(warmWebSteps, "Save Web content-addressed test pass cache");
  const ciWebRun = stepByName(ciWebSteps, "Run shared web checks");
  const testPassRestoreAction = parse(readRepoFile(".github/actions/test-pass-cache-restore/action.yml"));
  const testPassSaveAction = parse(readRepoFile(".github/actions/test-pass-cache-save/action.yml"));
  assert.equal(ciWebTestPassRestore.uses, "./.github/actions/test-pass-cache-restore");
  assert.equal(warmWebTestPassRestore.uses, ciWebTestPassRestore.uses);
  assert.equal(ciWebTestPassRestore.with.scope, "web-unit");
  assert.equal(warmWebTestPassRestore.with.scope, "web-unit");
  assert.equal(ciWebTestPassRestore.with["lookup-only"], "${{ needs.changes.outputs.tier != 'fast' }}");
  assert.match(ciWebTestPassRestore.if, /inputs\.ref == ''/u);
  assert.match(ciWebRun.env.XMATRIX_TEST_CONTENT_CACHE_DIR, /inputs\.ref == ''/u);
  assert.match(ciWebTestPassSave.if, /inputs\.ref == ''/u);
  assert.equal(ciWebTestPassSave.uses, "./.github/actions/test-pass-cache-save");
  assert.equal(warmWebTestPassSave.uses, ciWebTestPassSave.uses);
  assert.equal(ciWebTestPassSave.with.scope, "web-unit");
  assert.equal(warmWebTestPassSave.with.scope, "web-unit");
  assert.equal(ciWebTestPassSave.with["cache-hit"], "${{ steps.web-test-pass-cache.outputs.cache-hit }}");
  assert.equal(warmWebTestPassSave.with["cache-hit"], "${{ steps.web-test-pass-cache.outputs.cache-hit }}");
  assert.equal(
    stepById(testPassRestoreAction.runs.steps, "test-pass-cache").with["lookup-only"],
    "${{ inputs.lookup-only == 'true' }}",
  );
  assert.match(
    stepByName(testPassSaveAction.runs.steps, "Save content-addressed test pass cache").if,
    /inputs\.cache-hit != 'true'/u,
  );

  const ciWebCheckRestore = stepById(ciWebSteps, "web-check-cache");
  const warmWebCheckRestore = stepById(warmWebSteps, "web-check-cache");
  const ciWebCheckSave = stepByName(ciWebSteps, "Save Web check incremental cache");
  const warmWebCheckSave = stepByName(warmWebSteps, "Save Web check incremental cache");
  const webCheckRestoreAction = parse(readRepoFile(".github/actions/web-check-cache-restore/action.yml"));
  const webCheckSaveAction = parse(readRepoFile(".github/actions/web-check-cache-save/action.yml"));
  assert.equal(ciWebCheckRestore.uses, "./.github/actions/web-check-cache-restore");
  assert.equal(warmWebCheckRestore.uses, ciWebCheckRestore.uses);
  assert.equal(ciWebCheckRestore.with["lookup-only"], "${{ needs.changes.outputs.tier != 'fast' }}");
  assert.match(ciWebCheckRestore.if, /inputs\.ref == ''/u);
  assert.match(ciWebRun.env.XMATRIX_WEB_CHECK_CACHE_DIR, /inputs\.ref == ''/u);
  assert.match(ciWebCheckSave.if, /inputs\.ref == ''/u);
  assert.equal(ciWebCheckSave.uses, "./.github/actions/web-check-cache-save");
  assert.equal(warmWebCheckSave.uses, ciWebCheckSave.uses);
  assert.equal(ciWebCheckSave.with["cache-hit"], "${{ steps.web-check-cache.outputs.cache-hit }}");
  assert.equal(warmWebCheckSave.with["cache-hit"], "${{ steps.web-check-cache.outputs.cache-hit }}");
  assert.equal(ciWebCheckSave.with["before-fingerprint"], "${{ steps.web-check-cache.outputs.fingerprint }}");
  assert.equal(
    stepById(webCheckRestoreAction.runs.steps, "web-check-cache").with["lookup-only"],
    "${{ inputs.lookup-only == 'true' }}",
  );
  assert.match(
    stepByName(webCheckSaveAction.runs.steps, "Save Web check incremental cache").if,
    /inputs\.cache-hit != 'true'/u,
  );
  assert.match(
    stepByName(webCheckSaveAction.runs.steps, "Save Web check incremental cache").if,
    /steps\.web-check-dirty\.outputs\.dirty == 'true'/u,
  );

  const scopedRestore = parse(readRepoFile(".github/actions/scoped-turbo-cache-restore/action.yml"));
  const scopedSave = parse(readRepoFile(".github/actions/scoped-turbo-cache-save/action.yml"));
  assert.equal(scopedRestore.inputs.scope.required, true);
  assert.match(
    stepById(scopedRestore.runs.steps, "turbo-cache").with.key,
    /turbo-\$\{\{ runner\.os \}\}-\$\{\{ inputs\.scope \}\}-/u,
  );
  assert.equal(scopedSave.inputs.scope.required, true);
  assert.match(
    stepByName(scopedSave.runs.steps, "Save the Turbo cache").with.key,
    /turbo-\$\{\{ runner\.os \}\}-\$\{\{ inputs\.scope \}\}-/u,
  );

  // Collision safety & dirty-aware PR saves: exact-SHA hits skip duplicate saves,
  // while non-main PR jobs save incremental Turbo/Chrome-extension artifacts only
  // when new cache entries were actually written during the run.
  assert.equal(stepById(nodeRestore, "test-pass-cache").with["lookup-only"], "${{ inputs.test-pass-lookup-only == 'true' }}");
  assert.match(stepByName(nodeSave, "Save the Turbo cache").if, /inputs\.turbo-cache-hit != 'true'/u);
  assert.match(stepByName(nodeSave, "Save the Turbo cache").if, /steps\.turbo-dirty\.outputs\.dirty == 'true'/u);
  assert.match(
    stepByName(nodeSave, "Save the Chrome extension React Compiler cache").if,
    /steps\.chrome-dirty\.outputs\.dirty == 'true'/u,
  );
  assert.match(
    stepByName(nodeSave, "Trim the Chrome extension React Compiler cache").run,
    /--max-mb 32/u,
  );
  assert.match(
    stepByName(scopedSave.runs.steps, "Save the Turbo cache").if,
    /steps\.turbo-dirty\.outputs\.dirty == 'true'/u,
  );
  assert.match(stepByName(rustSave, "Save the kache store").if, /inputs\.cache-hit != 'true'/u);
  const cliReleaseSave = parse(readRepoFile(".github/actions/cli-release-kache-save/action.yml")).runs.steps;
  const assertStopsDaemonAroundGc = (runScript, stopScript, label) => {
    const executable = runScript
      .split(/\r?\n/u)
      .filter((line) => !line.trim().startsWith("#"))
      .join("\n");
    const firstStop = executable.indexOf(stopScript);
    const gcCall = executable.search(/\bgc\b/u);
    const lastStop = executable.lastIndexOf(stopScript);
    assert.ok(firstStop >= 0 && gcCall >= 0 && lastStop >= 0, `${label}: missing stop or gc call`);
    assert.ok(firstStop < gcCall, `${label}: stop kache daemon before gc so KACHE_MAX_SIZE applies instead of 100GiB`);
    assert.ok(gcCall < lastStop, `${label}: stop kache daemon again after gc before archiving store`);
  };
  assertStopsDaemonAroundGc(
    stepByName(rustSave, "Trim and stop the kache cache writer").run,
    "stop-kache-daemon.sh",
    "rust-cli-kache-save",
  );
  assertStopsDaemonAroundGc(
    stepByName(cliReleaseSave, "Trim and stop the kache cache writer (Unix)").run,
    "stop-kache-daemon.sh",
    "cli-release-kache-save (Unix)",
  );
  assertStopsDaemonAroundGc(
    stepByName(cliReleaseSave, "Trim and stop the kache cache writer (Windows)").run,
    "stop-kache-daemon.ps1",
    "cli-release-kache-save (Windows)",
  );
  assertStopsDaemonAroundGc(
    stepByName(ci.jobs["rust-cli-windows"].steps, "Trim and stop the kache cache writer").run,
    "stop-kache-daemon.ps1",
    "ci.yml rust-cli-windows",
  );
  const saveWebTurbo = stepByName(ci.jobs.web.steps, "Save the Turbo cache");
  assert.equal(saveWebTurbo.uses, "./.github/actions/scoped-turbo-cache-save");
  assert.match(saveWebTurbo.if, /steps\.turbo-cache\.outputs\.cache-hit != 'true'/u);
  assert.match(saveWebTurbo.if, /matrix\.scope != 'web-check' && matrix\.scope != 'web-unit'/u);
  assert.equal(saveWebTurbo.with["before-fingerprint"], "${{ steps.turbo-prepare.outputs.fingerprint }}");
  assert.match(saveWebTurbo.with["max-mb"], /'24'/u);

  // Hub cache actions & key parity: `ci.yml` and `ci-cache-warm.yml` share
  // `hub-caches-restore` and `hub-caches-save`, which delegate Turbo cache
  // restore/save to `scoped-turbo-cache-restore`/`save` (`scope: hub`).
  const ciHubSteps = ci.jobs.hub.steps;
  const warmHubSteps = warm.jobs["warm-hub"].steps;
  const ciHubRestore = stepByUses(ciHubSteps, "./.github/actions/hub-caches-restore");
  const warmHubRestore = stepByUses(warmHubSteps, "./.github/actions/hub-caches-restore");
  const ciHubSave = stepByUses(ciHubSteps, "./.github/actions/hub-caches-save");
  const warmHubSave = stepByUses(warmHubSteps, "./.github/actions/hub-caches-save");
  assert.ok(ciHubRestore, "ci.yml uses hub-caches-restore");
  assert.ok(warmHubRestore, "ci-cache-warm.yml uses hub-caches-restore");
  assert.ok(ciHubSave, "ci.yml uses hub-caches-save");
  assert.ok(warmHubSave, "ci-cache-warm.yml uses hub-caches-save");
  assert.equal(ciHubRestore.with["test-pass-lookup-only"], "${{ needs.changes.outputs.tier != 'fast' }}");
  const ciHubRun = stepByName(ciHubSteps, "Run shared Hub checks");
  assert.match(ciHubRestore.with["restore-test-pass-cache"], /inputs\.ref == ''/u);
  assert.match(ciHubRun.env.XMATRIX_TEST_CONTENT_CACHE_DIR, /inputs\.ref == ''/u);
  assert.match(ciHubSave.with["save-test-pass-cache"], /inputs\.ref == ''/u);
  assert.equal(
    stepByUses(warmHubSteps, "./.github/actions/setup-pnpm-node").with["pnpm-filter"],
    stepByUses(ciHubSteps, "./.github/actions/setup-pnpm-node").with["pnpm-filter"],
  );
  assert.equal(stepById(hubRestore, "turbo-cache").uses, "./.github/actions/scoped-turbo-cache-restore");
  assert.equal(stepById(hubRestore, "turbo-cache").with.scope, "hub");
  assert.equal(stepById(hubRestore, "test-pass-cache").with["lookup-only"], "${{ inputs.test-pass-lookup-only == 'true' }}");
  assert.match(stepByName(hubSave, "Save Hub content-addressed test pass cache").if, /inputs\.test-pass-cache-hit != 'true'/u);
  const restoreSeed = stepById(hubRestore, "pg-seed-cache").with;
  const saveSeed = stepByName(hubSave, "Save pre-migrated PostgreSQL 17 template cluster").with;
  assert.equal(saveSeed.key, restoreSeed.key);
  assert.equal(restoreSeed["restore-keys"], undefined, "a previous schema must never seed a different migration tree");
  for (const input of ["packages/db/scripts/**", "packages/db/migrations/**", "scripts/run-auto-routing-repro.mjs", "pnpm-lock.yaml"]) {
    assert.ok(restoreSeed.key.includes(`'${input}'`), `PostgreSQL seed must invalidate on ${input}`);
  }
  assert.match(stepByName(hubSave, "Save pre-migrated PostgreSQL 17 template cluster").if, /inputs\.pg-seed-cache-hit != 'true'/u);
  const hubSaveTurbo = stepByName(hubSave, "Save the Turbo cache");
  assert.equal(hubSaveTurbo.uses, "./.github/actions/scoped-turbo-cache-save");
  assert.equal(hubSaveTurbo.with.scope, "hub");
  assert.equal(hubSaveTurbo.with["max-mb"], "32");
  assert.match(hubSaveTurbo.if, /inputs\.turbo-cache-hit != 'true'/u);
  assert.equal(hubSaveTurbo.with["before-fingerprint"], "${{ inputs.turbo-fingerprint }}");
});
