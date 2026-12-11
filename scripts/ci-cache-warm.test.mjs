import assert from "node:assert/strict";
import test from "node:test";
import { parse } from "yaml";

import { cacheWarmTargets } from "./ci-cache-warm.mjs";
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
});

test("ci-cache-warm.yml shares cache actions and exact keys with ci.yml, stays read-only, and registers cache pruning", () => {
  const warm = parse(readRepoFile(".github/workflows/ci-cache-warm.yml"));
  const ci = parse(readRepoFile(".github/workflows/ci.yml"));
  const prune = parse(readRepoFile(".github/workflows/actions-cache-prune.yml"));
  const nodeRestore = parse(readRepoFile(".github/actions/node-checks-caches-restore/action.yml")).runs.steps;
  const nodeSave = parse(readRepoFile(".github/actions/node-checks-caches-save/action.yml")).runs.steps;
  const rustSave = parse(readRepoFile(".github/actions/rust-cli-kache-save/action.yml")).runs.steps;

  assert.equal(warm.name, "CI Cache Warm");
  assert.deepEqual(warm.on.push.branches, ["main"]);
  assert.equal(warm.permissions.contents, "read");
  assert.deepEqual(Object.keys(warm.permissions), ["contents"]);
  assert.ok(prune.on.workflow_run.workflows.includes("CI Cache Warm"));

  for (const jobName of ["detect", "warm-node", "warm-web", "warm-rust", "warm-hub-packages", "warm-hub-files"]) {
    assert.match(warm.jobs[jobName].if, /vars\.XMATRIX_RUNNER_FLEET != 'self-hosted'/u);
  }
  assert.equal(warm.jobs["warm-node"].concurrency["cancel-in-progress"], true);
  assert.equal(warm.jobs["warm-web"].concurrency["cancel-in-progress"], true);
  assert.equal(
    warm.jobs["warm-web"].concurrency.group,
    "ci-cache-warm-web-${{ matrix.scope }}",
  );
  assert.equal(warm.jobs["warm-rust"].concurrency["cancel-in-progress"], true);
  assert.equal(warm.jobs["warm-hub-packages"].concurrency["cancel-in-progress"], true);
  assert.equal(warm.jobs["warm-hub-files"].concurrency["cancel-in-progress"], true);

  // Node and Rust cache steps share composite actions between ci.yml and ci-cache-warm.yml.
  const ciNodeRestore = stepByUses(ci.jobs["node-checks"].steps, "./.github/actions/node-checks-caches-restore");
  assert.ok(ciNodeRestore, "ci.yml uses node-checks-caches-restore");
  assert.ok(stepByUses(warm.jobs["warm-node"].steps, "./.github/actions/node-checks-caches-restore"));
  assert.ok(stepByUses(ci.jobs["node-checks"].steps, "./.github/actions/node-checks-caches-save"));
  assert.ok(stepByUses(warm.jobs["warm-node"].steps, "./.github/actions/node-checks-caches-save"));
  assert.equal(ciNodeRestore.with["test-pass-lookup-only"], "${{ needs.changes.outputs.tier != 'fast' }}");

  assert.ok(stepByUses(ci.jobs["rust-cli"].steps, "./.github/actions/rust-cli-kache-restore"));
  assert.ok(stepByUses(warm.jobs["warm-rust"].steps, "./.github/actions/rust-cli-kache-restore"));
  assert.ok(stepByUses(ci.jobs["rust-cli"].steps, "./.github/actions/rust-cli-kache-save"));
  assert.ok(stepByUses(warm.jobs["warm-rust"].steps, "./.github/actions/rust-cli-kache-save"));

  // Web cache key parity: same-lockfile Next.js cache and Turbo scopes that
  // match fast-tier `ci.yml` (`product`, `web-check`, `web-unit`).
  const ciWebSteps = ci.jobs.web.steps;
  const warmWeb = warm.jobs["warm-web"];
  const warmWebSteps = warmWeb.steps;
  const warmWebMatrix = warmWeb.strategy.matrix.include;
  assert.deepEqual(
    warmWebMatrix.map((entry) => ({
      scope: entry.scope,
      partition: entry.partition,
      next: entry.next,
    })),
    [
      { scope: "product", partition: "web-build", next: "true" },
      { scope: "web-check", partition: "web-check", next: "false" },
      { scope: "web-unit", partition: "web-unit", next: "false" },
    ],
  );
  const ciNext = stepById(ciWebSteps, "next-cache");
  const warmNext = stepById(warmWebSteps, "next-cache");
  assert.equal(warmNext.if, "matrix.next == 'true'");
  assert.equal(warmNext.with.path, ciNext.with.path);
  assert.equal(warmNext.with.key, ciNext.with.key);
  assert.equal(warmNext.with["restore-keys"].trim(), ciNext.with["restore-keys"].trim());
  const ciNextSave = stepByName(ciWebSteps, "Save the Next.js build cache");
  const warmNextSave = stepByName(warmWebSteps, "Save the Next.js build cache");
  assert.equal(ciNextSave.uses, "./.github/actions/next-build-cache-save");
  assert.equal(warmNextSave.uses, ciNextSave.uses);
  assert.match(warmNextSave.if, /matrix\.next == 'true'/u);
  assert.match(
    stepByName(warmWebSteps, "Require a seeded Next.js build cache after warm").if,
    /matrix\.next == 'true'/u,
  );
  assert.match(
    stepByName(warmWebSteps, "Require a seeded Next.js build cache after warm").run,
    /next-cache\/hosted/u,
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
  for (const jobName of ["web", "hub"]) {
    const saveTurbo = stepByName(ci.jobs[jobName].steps, "Save the Turbo cache");
    assert.equal(saveTurbo.uses, "./.github/actions/scoped-turbo-cache-save");
    assert.match(saveTurbo.if, /steps\.turbo-cache\.outputs\.cache-hit != 'true'/u);
    assert.equal(saveTurbo.with["before-fingerprint"], "${{ steps.turbo-prepare.outputs.fingerprint }}");
  }
  const ciHubSteps = ci.jobs.hub.steps;
  const ciHubTestCache = stepById(ciHubSteps, "test-pass-cache");
  assert.equal(ciHubTestCache.with["lookup-only"], "${{ needs.changes.outputs.tier != 'fast' }}");

  // Hub cache key parity: `ci.yml` and `ci-cache-warm.yml` share
  // `scoped-turbo-cache-restore`/`save` (`scope: hub`), PostgreSQL 17 tool and
  // seeded-cluster keys, and partition-scoped `test-pass-cache` keys. Only
  // `warm-hub-packages` saves `turbo-Linux-hub-*` and only `warm-hub-files`
  // saves `pg17-seeded-*` so the two jobs never collide on exact keys.
  const ciHubTurbo = stepById(ciHubSteps, "turbo-cache");
  assert.equal(ciHubTurbo.uses, "./.github/actions/scoped-turbo-cache-restore");
  assert.equal(ciHubTurbo.with.scope, "hub");
  const ciHubPnpm = stepByUses(ciHubSteps, "./.github/actions/setup-pnpm-node");
  const ciHubPgTools = stepByName(ciHubSteps, "Restore PostgreSQL 17 test tools on a GitHub-hosted runner");
  const ciHubPgSeed = stepById(ciHubSteps, "pg-seed-cache");
  const ciHubPgSeedSave = stepByName(ciHubSteps, "Save pre-migrated PostgreSQL 17 template cluster");

  for (const [jobName, partition] of [
    ["warm-hub-packages", "hub-packages"],
    ["warm-hub-files", "hub-files"],
  ]) {
    const steps = warm.jobs[jobName].steps;
    assert.equal(stepByUses(steps, "./.github/actions/setup-pnpm-node").with["pnpm-filter"], ciHubPnpm.with["pnpm-filter"]);
    const turboRestore = stepById(steps, "turbo-cache");
    assert.equal(turboRestore.uses, "./.github/actions/scoped-turbo-cache-restore");
    assert.equal(turboRestore.with.scope, "hub");
    assert.equal(
      stepByName(steps, "Restore PostgreSQL 17 test tools on a GitHub-hosted runner").with.key,
      ciHubPgTools.with.key,
    );
    assert.equal(stepById(steps, "pg-seed-cache").with.key, ciHubPgSeed.with.key);
    const passRestore = stepById(steps, "test-pass-cache");
    assert.equal(passRestore.with.path, ciHubTestCache.with.path);
    assert.equal(passRestore.with.key, ciHubTestCache.with.key.replace("${{ matrix.partition }}", partition));
    assert.equal(
      passRestore.with["restore-keys"],
      ciHubTestCache.with["restore-keys"].replace("${{ matrix.partition }}", partition),
    );
    const passSave = stepByName(steps, "Save content-addressed test pass cache");
    assert.equal(passSave.with.path, ciHubTestCache.with.path);
    assert.equal(passSave.with.key, passRestore.with.key);
    assert.match(passSave.if, /steps\.test-pass-cache\.outputs\.cache-hit != 'true'/u);
  }

  const warmHubPkgTurboSave = stepByName(warm.jobs["warm-hub-packages"].steps, "Save the Turbo cache");
  assert.equal(warmHubPkgTurboSave.uses, "./.github/actions/scoped-turbo-cache-save");
  assert.equal(warmHubPkgTurboSave.with.scope, "hub");
  assert.equal(warmHubPkgTurboSave.with["max-mb"], "32");
  assert.equal(warmHubPkgTurboSave.with["before-fingerprint"], "${{ steps.turbo-prepare.outputs.fingerprint }}");
  assert.equal(stepByName(warm.jobs["warm-hub-files"].steps, "Save the Turbo cache"), undefined);
  assert.equal(stepByName(warm.jobs["warm-hub-packages"].steps, "Save pre-migrated PostgreSQL 17 template cluster"), undefined);
  assert.equal(
    stepByName(warm.jobs["warm-hub-files"].steps, "Save pre-migrated PostgreSQL 17 template cluster").with.key,
    ciHubPgSeedSave.with.key,
  );
});
