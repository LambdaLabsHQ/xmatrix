import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import {
  DEFAULT_PR_SAVE_MIN_ELAPSED_MS,
  discardIncompatibleWebBuildCache,
  lockfileFingerprint,
  webBuildCacheDir,
  webBuildCacheFingerprint,
  runWithWebBuildCache,
  shouldSaveWebBuildCache,
  writeWebBuildCacheLockfileMarker,
} from "./web-build-cache.mjs";

const WEB_BUILD_CACHE_SCRIPT = fileURLToPath(new URL("./web-build-cache.mjs", import.meta.url));

function layout() {
  const root = mkdtempSync(path.join(os.tmpdir(), "xmatrix-web-compiler-cache-"));
  return { cacheDir: path.join(root, "home/web-compiler-cache/runner-1"), appCacheDir: path.join(root, "app/.cache/react") };
}

function writeTransform(directory, name, contents) {
  mkdirSync(directory, { recursive: true });
  writeFileSync(path.join(directory, name.repeat(64) + ".tsx"), contents);
}

test("the React Compiler cache is carried per runner only in CI", () => {
  assert.equal(webBuildCacheDir({ CI: "true", RUNNER_NAME: "local-linux-x64-2" }, "/home/u"),
    "/home/u/.cache/xmatrix/web-compiler-cache/local-linux-x64-2");
  assert.equal(webBuildCacheDir({ RUNNER_NAME: "local-linux-x64-2" }, "/home/u"), null, "developers keep their own .next");
  assert.equal(webBuildCacheDir({ CI: "true", RUNNER_NAME: "../escape" }, "/home/u"), null);
  assert.equal(webBuildCacheDir({ XMATRIX_WEB_COMPILER_CACHE_DIR: "/tmp/explicit" }, "/home/u"), "/tmp/explicit");
  assert.equal(
    webBuildCacheDir({ XMATRIX_WEB_COMPILER_CACHE_DIR: "~/.cache/xmatrix/web-compiler-cache/prod" }, "/home/u"),
    "/home/u/.cache/xmatrix/web-compiler-cache/prod",
  );
  assert.throws(
    () => webBuildCacheDir({ XMATRIX_WEB_COMPILER_CACHE_DIR: "/.cache/xmatrix/web-compiler-cache/prod" }, "/home/u"),
    /Refusing root-relative XMATRIX_WEB_COMPILER_CACHE_DIR/u,
    "reject broken empty-env.HOME expansion to filesystem root",
  );
});

test("GitHub workflows and actions never expand empty env.HOME inside ${{ ... }} expressions", () => {
  const repoRoot = fileURLToPath(new URL("..", import.meta.url));
  const files = [];
  const workflowsDir = path.join(repoRoot, ".github", "workflows");
  for (const name of readdirSync(workflowsDir)) {
    if (name.endsWith(".yml") || name.endsWith(".yaml")) files.push(path.join(workflowsDir, name));
  }
  const actionsDir = path.join(repoRoot, ".github", "actions");
  for (const entry of readdirSync(actionsDir, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const actionFile = path.join(actionsDir, entry.name, "action.yml");
    if (existsSync(actionFile)) files.push(actionFile);
  }
  assert.ok(files.length > 0, "must scan workflow/action files");
  for (const file of files) {
    const content = readFileSync(file, "utf8");
    const matches = content.match(/\$\{\{[^}]*\benv\.HOME\b[^}]*\}\}/gu);
    assert.equal(
      matches,
      null,
      `${path.relative(repoRoot, file)} must not reference env.HOME inside GitHub Actions expressions (env.HOME is empty there; expand $HOME in bash instead)`,
    );
  }
});

test("the cache moves in before the build and back out after it, pass or fail", () => {
  const { cacheDir, appCacheDir } = layout();
  mkdirSync(cacheDir, { recursive: true });
  writeFileSync(path.join(cacheDir, "unrelated.data"), "warm");
  for (const status of [0, 1]) {
    const seen = [];
    const code = runWithWebBuildCache("build", [], {
      cacheDir,
      appCacheDir,
      run: () => {
        seen.push(readFileSync(path.join(appCacheDir, "unrelated.data"), "utf8"));
        writeFileSync(path.join(appCacheDir, "unrelated.data"), `written-${status}`);
        return { status };
      },
    });
    assert.equal(code, status);
    assert.equal(existsSync(appCacheDir), false, "the checkout keeps no cache between runs");
    assert.equal(readFileSync(path.join(cacheDir, "unrelated.data"), "utf8"), `written-${status}`);
    assert.deepEqual(seen, [status === 0 ? "warm" : "written-0"]);
  }
});

test("a first build seeds the cache, and a single oversized unrelated file is dropped", () => {
  const { cacheDir, appCacheDir } = layout();
  const build = () => {
    mkdirSync(appCacheDir, { recursive: true });
    writeFileSync(path.join(appCacheDir, "unrelated.data"), "x".repeat(4096));
    return { status: 0 };
  };
  assert.equal(runWithWebBuildCache("build", [], { cacheDir, appCacheDir, run: build }), 0);
  assert.equal(existsSync(path.join(cacheDir, "unrelated.data")), true);

  const other = layout();
  runWithWebBuildCache("build", [], { cacheDir: other.cacheDir, appCacheDir: other.appCacheDir, maxBytes: 1024, run: () => {
    mkdirSync(other.appCacheDir, { recursive: true });
    writeFileSync(path.join(other.appCacheDir, "unrelated.data"), "x".repeat(4096));
    return { status: 0 };
  } });
  assert.equal(existsSync(other.cacheDir), false);
  assert.equal(existsSync(other.appCacheDir), false);
});

test("the cache carries the most recent transforms and drops incomplete entries", () => {
  const { cacheDir, appCacheDir } = layout();
  runWithWebBuildCache("build", [], {
    cacheDir, appCacheDir, maxBytes: 6,
    measureBytes: dir => readdirSync(dir).reduce((bytes, name) => bytes + readFileSync(path.join(dir, name)).length, 0),
    run: () => {
      writeTransform(appCacheDir, "a", "first");
      writeTransform(appCacheDir, "b", "second");
      writeFileSync(path.join(appCacheDir, "abandoned.partial"), "incomplete");
      return { status: 0 };
    },
  });
  assert.equal(existsSync(path.join(cacheDir, "abandoned.partial")), false);
  assert.equal(readdirSync(cacheDir).filter(name => name.endsWith(".tsx")).length, 1);
});

test("without a cache location the command simply runs", () => {
  const { appCacheDir } = layout();
  assert.equal(runWithWebBuildCache("build", [], { cacheDir: null, appCacheDir, run: () => ({ status: 3 }) }), 3);
});

test("a stamped lockfile mismatch drops the restored React Compiler cache before the compile", () => {
  const { cacheDir } = layout();
  mkdirSync(cacheDir, { recursive: true });
  writeFileSync(path.join(cacheDir, "unrelated.data"), "stale");
  writeWebBuildCacheLockfileMarker(cacheDir, { fingerprint: "old-lockfile" });
  assert.equal(
    discardIncompatibleWebBuildCache(cacheDir, { expectedFingerprint: "new-lockfile" }),
    true,
  );
  assert.equal(existsSync(cacheDir), false);
});

test("an unmarked cache is kept once so existing warm entries survive the marker rollout", () => {
  const { cacheDir } = layout();
  mkdirSync(cacheDir, { recursive: true });
  writeFileSync(path.join(cacheDir, "unrelated.data"), "warm");
  assert.equal(
    discardIncompatibleWebBuildCache(cacheDir, { expectedFingerprint: "new-lockfile" }),
    false,
  );
  assert.equal(existsSync(path.join(cacheDir, "unrelated.data")), true);
});

test("a successful save stamps the current lockfile fingerprint onto the carried cache", () => {
  const { cacheDir, appCacheDir } = layout();
  const fingerprint = lockfileFingerprint();
  assert.ok(fingerprint, "repo lockfile must be readable for the stamp");
  assert.equal(
    runWithWebBuildCache("build", [], {
      cacheDir,
      appCacheDir,
      run: () => {
        mkdirSync(appCacheDir, { recursive: true });
        writeFileSync(path.join(appCacheDir, "unrelated.data"), "fresh");
        return { status: 0 };
      },
    }),
    0,
  );
  assert.equal(readFileSync(path.join(cacheDir, ".xmatrix-lockfile-sha256"), "utf8").trim(), fingerprint);
  assert.equal(
    discardIncompatibleWebBuildCache(cacheDir, { expectedFingerprint: fingerprint }),
    false,
  );
});

test("webBuildCacheFingerprint ignores the lockfile stamp and detects new transforms", () => {
  const { cacheDir } = layout();
  assert.equal(webBuildCacheFingerprint(cacheDir), "empty");
  writeTransform(cacheDir, "a", "v1");
  const initial = webBuildCacheFingerprint(cacheDir);
  assert.notEqual(initial, "empty");
  writeWebBuildCacheLockfileMarker(cacheDir, { fingerprint: "lock-a" });
  assert.equal(webBuildCacheFingerprint(cacheDir), initial, "lockfile marker must not look dirty");
  writeTransform(cacheDir, "b", "delta-pack");
  assert.notEqual(webBuildCacheFingerprint(cacheDir), initial);
});

test("shouldSaveWebBuildCache skips Turbo hits and fast PR builds while saving divergent PR compiles", () => {
  assert.equal(
    shouldSaveWebBuildCache({ isMain: true, cacheHit: true, cacheExists: true, dirty: true }).shouldSave,
    false,
  );
  assert.equal(
    shouldSaveWebBuildCache({ isMain: true, cacheHit: false, cacheExists: false, dirty: true }).shouldSave,
    false,
  );
  assert.equal(
    shouldSaveWebBuildCache({
      isMain: false,
      matchedSameLockfile: false,
      cacheExists: true,
      dirty: false,
      elapsedMs: 1_000,
    }).shouldSave,
    true,
    "missing lockfile seed must still be written",
  );
  assert.equal(
    shouldSaveWebBuildCache({
      isMain: true,
      matchedSameLockfile: true,
      cacheExists: true,
      dirty: false,
      elapsedMs: 200,
    }).shouldSave,
    false,
    "main FULL TURBO hit must skip redundant upload",
  );
  assert.equal(
    shouldSaveWebBuildCache({
      isMain: true,
      matchedSameLockfile: true,
      cacheExists: true,
      dirty: true,
      elapsedMs: 22_000,
    }).shouldSave,
    true,
    "main dirty build refreshes seed regardless of duration",
  );
  assert.equal(
    shouldSaveWebBuildCache({
      isMain: false,
      matchedSameLockfile: true,
      cacheExists: true,
      dirty: true,
      elapsedMs: DEFAULT_PR_SAVE_MIN_ELAPSED_MS - 1_000,
    }).shouldSave,
    false,
    "fast PR compile skips 346 MiB upload",
  );
  assert.equal(
    shouldSaveWebBuildCache({
      isMain: false,
      matchedSameLockfile: true,
      cacheExists: true,
      dirty: true,
      elapsedMs: DEFAULT_PR_SAVE_MIN_ELAPSED_MS,
    }).shouldSave,
    true,
    "divergent PR compile saves warm PR seed for subsequent pushes",
  );
});

test("runWithWebBuildCache records dirty/elapsed report and check-save CLI writes GITHUB_OUTPUT", () => {
  const { cacheDir, appCacheDir } = layout();
  const reportPath = path.join(path.dirname(cacheDir), "report.json");
  const githubOutput = path.join(path.dirname(cacheDir), "github-output.txt");
  writeTransform(cacheDir, "a", "seed");

  // 1. Simulated Turbo hit: cache moved in and out untouched -> dirty=false.
  let clock = 10_000;
  assert.equal(
    runWithWebBuildCache("build", [], {
      cacheDir,
      appCacheDir,
      reportPath,
      now: () => {
        clock += 200;
        return clock;
      },
      run: () => ({ status: 0 }),
    }),
    0,
  );
  const cleanReport = JSON.parse(readFileSync(reportPath, "utf8"));
  assert.equal(cleanReport.dirty, false);
  assert.equal(cleanReport.cacheExists, true);

  // 2. Simulated divergent PR compile: new pack written and elapsed >= threshold -> should_save=true.
  const times = [50_000, 102_000];
  assert.equal(
    runWithWebBuildCache("build", [], {
      cacheDir,
      appCacheDir,
      reportPath,
      now: () => times.shift() ?? 102_000,
      run: () => {
        writeTransform(appCacheDir, "b", "new-divergent-pack");
        return { status: 0 };
      },
    }),
    0,
  );
  const dirtyReport = JSON.parse(readFileSync(reportPath, "utf8"));
  assert.equal(dirtyReport.dirty, true);
  assert.equal(dirtyReport.elapsedMs, 52_000);

  const cli = spawnSync(
    process.execPath,
    [
      WEB_BUILD_CACHE_SCRIPT,
      "check-save",
      "--cache-dir",
      cacheDir,
      "--report",
      reportPath,
      "--is-main",
      "false",
      "--cache-hit",
      "false",
      "--matched-key",
      "web-compiler-cache-abc-123",
      "--lockfile-prefix",
      "web-compiler-cache-abc-",
      "--github-output",
    ],
    {
      encoding: "utf8",
      env: { ...process.env, GITHUB_OUTPUT: githubOutput },
    },
  );
  assert.equal(cli.status, 0, cli.stderr);
  const outputText = readFileSync(githubOutput, "utf8");
  assert.match(outputText, /^should_save=true$/mu);
  assert.match(outputText, /^dirty=true$/mu);
  assert.match(outputText, /^elapsed_sec=52$/mu);
});
