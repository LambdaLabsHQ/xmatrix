import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { test } from "node:test";
import { parse } from "yaml";

import { runBrowserBuild } from "../apps/web/e2e/build.mjs";
import { WEB_E2E_FIXTURE_ENV } from "../apps/web/e2e/fixture-env.mjs";
import { readRepoFile } from "./script-test-fixture.mjs";

test("browser build fixtures reach only the Next child, not its parent or sibling", () => {
  const parent = { ...process.env };
  for (const key of Object.keys(WEB_E2E_FIXTURE_ENV)) delete parent[key];
  parent.NEXT_TEST_WASM = "1";
  parent.XMATRIX_ENV_TEST_SENTINEL = "preserved";
  const before = { ...parent };
  const readEnv = (env) => {
    const child = spawnSync(process.execPath, ["-e", "console.log(JSON.stringify(process.env))"], {
      env, encoding: "utf8",
    });
    assert.equal(child.status, 0, child.stderr);
    return JSON.parse(child.stdout);
  };
  const code = runBrowserBuild({
    env: parent,
    run: (command, args, options) => {
      assert.equal(command, process.platform === "win32" ? "pnpm.cmd" : "pnpm");
      assert.deepEqual(args, ["exec", "next", "build"]);
      const child = readEnv(options.env);
      for (const [key, value] of Object.entries(WEB_E2E_FIXTURE_ENV)) {
        assert.equal(child[key], value);
      }
      assert.equal(child.NEXT_TEST_WASM, undefined);
      assert.equal(child.XMATRIX_ENV_TEST_SENTINEL, "preserved");
      return { status: 0 };
    },
  });
  assert.equal(code, 0);
  assert.deepEqual(parent, before);
  const sibling = readEnv(parent);
  for (const key of Object.keys(WEB_E2E_FIXTURE_ENV)) assert.equal(sibling[key], undefined);
  assert.equal(sibling.NEXT_TEST_WASM, "1");
});

test("a failed or interrupted Next build cannot become a passing gate", () => {
  for (const [result, expected] of [[{ status: 2 }, 2], [{ status: null, signal: "SIGTERM" }, 1]]) {
    assert.equal(runBrowserBuild({ run: () => result }), expected);
  }
  assert.throws(() => runBrowserBuild({
    run: () => ({ error: new Error("could not start") }),
  }), /could not start/);
});

test("production Web and Android builds use native SWC and a single authoritative Next typecheck", () => {
  const server = parse(readRepoFile(".github/workflows/server-release.yml"));
  assert.equal(
    server.jobs.build.env?.NEXT_PUBLIC_XMATRIX_WEB_BUILD_ID,
    undefined,
    "per-commit build ID must stay out of NEXT_PUBLIC_* so Webpack cache stays warm across releases",
  );
  assert.equal(
    server.jobs.build.env?.NEXT_PUBLIC_SENTRY_RELEASE,
    undefined,
    "per-tag Sentry release must stay out of NEXT_PUBLIC_* so Webpack cache stays warm across releases",
  );
  const ledgerStep = server.jobs.build.steps.find((step) => step.id === "web-check-ledger");
  assert.equal(ledgerStep?.run?.trim(), "node scripts/ci-ledger.mjs lookup-any web-check web");
  const buildStep = server.jobs.build.steps.find((step) => step.name === "Typecheck and build production Web");
  assert.ok(buildStep, "server-release.yml keeps the production Web build step");
  assert.equal(buildStep.env?.NEXT_TEST_WASM, undefined, "production Web must compile with native SWC");
  assert.equal(
    buildStep.env?.XMATRIX_NEXT_BUILD_SKIP_CHECKS,
    "${{ steps.web-check-ledger.outputs.hit == 'true' && '1' || '' }}",
    "production Web may skip Next.js lint/typecheck only when web-check or web passed this exact tree",
  );
  assert.equal(
    buildStep.run.trim(),
    "node scripts/next-build-cache.mjs -- pnpm --filter @xmatrix/web build:cloudflare",
  );

  const android = parse(readRepoFile(".github/workflows/android-deploy.yml"));
  const androidBuild = android.jobs.build.steps.find((step) => step.name === "Build and deploy Android");
  assert.ok(androidBuild, "android-deploy.yml keeps the Android build step");
  assert.equal(androidBuild.env?.NEXT_TEST_WASM, undefined, "Android Web bundle must compile with native SWC");
});

test("CI, visual review, and production Web builds restore Next.js caches only for the current lockfile", () => {
  const ci = parse(readRepoFile(".github/workflows/ci.yml"));
  const ciRestore = ci.jobs.web.steps.find((step) => step.id === "next-cache");
  assert.ok(ciRestore, "ci.yml restores the Next.js build cache");
  assert.deepEqual(
    ciRestore.with["restore-keys"].trim().split("\n").map((line) => line.trim()),
    ["next-cache-${{ hashFiles('pnpm-lock.yaml') }}-"],
  );
  const ciSave = ci.jobs.web.steps.find((step) => step.name === "Save the Next.js build cache");
  assert.ok(ciSave, "ci.yml saves the Next.js build cache");
  assert.equal(ciSave.uses, "./.github/actions/next-build-cache-save");
  assert.match(ciSave.if, /steps\.next-cache\.outputs\.cache-hit != 'true'/u);
  const nextSaveAction = parse(readRepoFile(".github/actions/next-build-cache-save/action.yml")).runs.steps;
  const nextSaveEval = nextSaveAction.find((step) => step.id === "next-cache-save");
  const nextSaveUpload = nextSaveAction.find((step) => step.name === "Save the Next.js build cache");
  assert.match(nextSaveEval?.run ?? "", /node scripts\/next-build-cache\.mjs check-save/u);
  assert.match(nextSaveUpload?.if ?? "", /steps\.next-cache-save\.outputs\.should_save == 'true'/u);
  assert.match(
    nextSaveUpload?.if ?? "",
    /!startsWith\(inputs\.matched-key, format\('next-cache-\{0\}-', hashFiles\('pnpm-lock\.yaml'\)\)\)/u,
  );

  const visual = parse(readRepoFile(".github/workflows/ui-visual-review.yml"));
  const visualRestore = visual.jobs["visual-review"].steps.find((step) => step.name === "Restore Next.js build cache");
  assert.deepEqual(
    visualRestore?.with?.["restore-keys"]?.trim().split("\n").map((line) => line.trim()),
    ["next-cache-${{ hashFiles('pnpm-lock.yaml') }}-"],
  );
  const visualBuild = visual.jobs["visual-review"].steps.find((step) => step.name === "Build fixture web bundle");
  assert.match(visualBuild?.run ?? "", /node scripts\/next-build-cache\.mjs -- pnpm --filter @xmatrix\/web run e2e:build/u);

  const server = parse(readRepoFile(".github/workflows/server-release.yml"));
  const prodRestore = server.jobs.build.steps.find((step) => step.id === "next-cache");
  assert.ok(prodRestore, "server-release.yml restores the isolated production Next.js build cache");
  assert.equal(prodRestore.with.path, "~/.cache/xmatrix/next-cache/prod");
  assert.equal(
    prodRestore.with.key,
    "next-cache-prod-${{ steps.profile.outputs.channel }}-${{ hashFiles('pnpm-lock.yaml') }}-${{ inputs.deploy_sha }}",
  );
  assert.deepEqual(
    prodRestore.with["restore-keys"].trim().split("\n").map((line) => line.trim()),
    ["next-cache-prod-${{ steps.profile.outputs.channel }}-${{ hashFiles('pnpm-lock.yaml') }}-"],
  );
  const prodSave = server.jobs.build.steps.find((step) => step.name === "Save the production Next.js build cache");
  assert.ok(prodSave, "server-release.yml saves the production Next.js build cache on main prebuilds");
  assert.match(prodSave.if, /github\.ref == 'refs\/heads\/main'/u);
  assert.match(prodSave.if, /inputs\.target == 'web-prebuild'/u);
  assert.match(prodSave.if, /steps\.next-cache\.outputs\.cache-hit != 'true'/u);
  assert.equal(prodSave.with.key, prodRestore.with.key);
});
