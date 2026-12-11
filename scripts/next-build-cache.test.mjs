import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import {
  DEFAULT_PR_SAVE_MIN_ELAPSED_MS,
  discardIncompatibleNextBuildCache,
  lockfileFingerprint,
  nextBuildCacheDir,
  nextBuildCacheFingerprint,
  runWithNextBuildCache,
  shouldSaveNextBuildCache,
  trimNextBuildCacheToBudget,
  writeNextBuildCacheLockfileMarker,
} from "./next-build-cache.mjs";

const NEXT_BUILD_CACHE_SCRIPT = fileURLToPath(new URL("./next-build-cache.mjs", import.meta.url));

function layout() {
  const root = mkdtempSync(path.join(os.tmpdir(), "xmatrix-next-cache-"));
  return { cacheDir: path.join(root, "home/next-cache/runner-1"), appCacheDir: path.join(root, "app/.next/cache") };
}

function seedClientPacks(appCacheDir, packs) {
  const clientDir = path.join(appCacheDir, "webpack", "client-production");
  mkdirSync(clientDir, { recursive: true });
  for (const [name, contents] of Object.entries(packs)) {
    writeFileSync(path.join(clientDir, name), contents);
  }
  return clientDir;
}

function measureNamedPacks(clientDir, names) {
  return names.reduce((total, name) => {
    const file = path.join(clientDir, name);
    return total + (existsSync(file) ? readFileSync(file).length : 0);
  }, 0);
}

function assertClientPacks(rootDir, expected) {
  const clientDir = path.join(rootDir, "webpack", "client-production");
  for (const [name, present] of Object.entries(expected)) {
    assert.equal(existsSync(path.join(clientDir, name)), present, name);
  }
}

function runSuccessfulBuildWithPacks({
  cacheDir,
  appCacheDir,
  maxBytes,
  packs,
  measureBytes,
  onSeeded,
}) {
  return runWithNextBuildCache("build", [], {
    cacheDir,
    appCacheDir,
    maxBytes,
    measureBytes,
    run: () => {
      const clientDir = seedClientPacks(appCacheDir, packs);
      onSeeded?.(clientDir);
      return { status: 0 };
    },
  });
}

test("the Next build cache is carried per runner only in CI", () => {
  assert.equal(nextBuildCacheDir({ CI: "true", RUNNER_NAME: "local-linux-x64-2" }, "/home/u"),
    "/home/u/.cache/xmatrix/next-cache/local-linux-x64-2");
  assert.equal(nextBuildCacheDir({ RUNNER_NAME: "local-linux-x64-2" }, "/home/u"), null, "developers keep their own .next");
  assert.equal(nextBuildCacheDir({ CI: "true", RUNNER_NAME: "../escape" }, "/home/u"), null);
  assert.equal(nextBuildCacheDir({ XMATRIX_NEXT_CACHE_DIR: "/tmp/explicit" }, "/home/u"), "/tmp/explicit");
  assert.equal(
    nextBuildCacheDir({ XMATRIX_NEXT_CACHE_DIR: "~/.cache/xmatrix/next-cache/prod" }, "/home/u"),
    "/home/u/.cache/xmatrix/next-cache/prod",
  );
  assert.throws(
    () => nextBuildCacheDir({ XMATRIX_NEXT_CACHE_DIR: "/.cache/xmatrix/next-cache/prod" }, "/home/u"),
    /Refusing root-relative XMATRIX_NEXT_CACHE_DIR/u,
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
  writeFileSync(path.join(cacheDir, "webpack.pack"), "warm");
  for (const status of [0, 1]) {
    const seen = [];
    const code = runWithNextBuildCache("build", [], {
      cacheDir,
      appCacheDir,
      run: () => {
        seen.push(readFileSync(path.join(appCacheDir, "webpack.pack"), "utf8"));
        writeFileSync(path.join(appCacheDir, "webpack.pack"), `written-${status}`);
        return { status };
      },
    });
    assert.equal(code, status);
    assert.equal(existsSync(appCacheDir), false, "the checkout keeps no cache between runs");
    assert.equal(readFileSync(path.join(cacheDir, "webpack.pack"), "utf8"), `written-${status}`);
    assert.deepEqual(seen, [status === 0 ? "warm" : "written-0"]);
  }
});

test("a first build seeds the cache, and a single oversized non-pack tree is dropped", () => {
  const { cacheDir, appCacheDir } = layout();
  const build = () => {
    mkdirSync(appCacheDir, { recursive: true });
    writeFileSync(path.join(appCacheDir, "webpack.pack"), "x".repeat(4096));
    return { status: 0 };
  };
  assert.equal(runWithNextBuildCache("build", [], { cacheDir, appCacheDir, run: build }), 0);
  assert.equal(existsSync(path.join(cacheDir, "webpack.pack")), true);

  const other = layout();
  runWithNextBuildCache("build", [], { cacheDir: other.cacheDir, appCacheDir: other.appCacheDir, maxBytes: 1024, run: () => {
    mkdirSync(other.appCacheDir, { recursive: true });
    writeFileSync(path.join(other.appCacheDir, "webpack.pack"), "x".repeat(4096));
    return { status: 0 };
  } });
  assert.equal(existsSync(other.cacheDir), false);
  assert.equal(existsSync(other.appCacheDir), false);
});

test("oversized webpack packs are trimmed to budget instead of nuclear-dropped", () => {
  const { cacheDir, appCacheDir } = layout();
  let clientDir = "";
  const names = ["0.pack", "1.pack", "index.pack"];
  const code = runSuccessfulBuildWithPacks({
    cacheDir,
    appCacheDir,
    // Any single numbered pack keeps the tree over budget until both are gone.
    maxBytes: 6 * 1024,
    // Avoid `du` block-size noise so the test asserts pack eviction, not FS rounding.
    measureBytes: () => measureNamedPacks(clientDir, names),
    packs: {
      "0.pack": "x".repeat(5 * 1024),
      "1.pack": "y".repeat(5 * 1024),
      "index.pack": "z".repeat(4 * 1024),
    },
    onSeeded: (seeded) => {
      clientDir = seeded;
    },
  });
  assert.equal(code, 0);
  assertClientPacks(cacheDir, { "index.pack": true, "0.pack": false, "1.pack": false });
});

test("trimNextBuildCacheToBudget evicts oldest numbered packs before index.pack", () => {
  const { appCacheDir } = layout();
  const names = ["0.pack", "1.pack", "index.pack"];
  const clientDir = seedClientPacks(appCacheDir, {
    "0.pack": "x".repeat(4 * 1024),
    "1.pack": "y".repeat(4 * 1024),
    "index.pack": "z".repeat(4 * 1024),
  });
  const result = trimNextBuildCacheToBudget(appCacheDir, {
    maxBytes: 5 * 1024,
    measureBytes: () => measureNamedPacks(clientDir, names),
  });
  assert.equal(result.dropped, false);
  assert.ok(result.removedFiles >= 2);
  assert.equal(existsSync(path.join(clientDir, "index.pack")), true);
});

test("without a cache location the command simply runs", () => {
  const { appCacheDir } = layout();
  assert.equal(runWithNextBuildCache("build", [], { cacheDir: null, appCacheDir, run: () => ({ status: 3 }) }), 3);
});

test("stale webpack .old backup packs are pruned after a successful build before budgeting and saving", () => {
  const { cacheDir, appCacheDir } = layout();
  // Without pruning, this dead .old backup pushes the directory over maxBytes.
  const code = runSuccessfulBuildWithPacks({
    cacheDir,
    appCacheDir,
    maxBytes: 64 * 1024,
    packs: {
      "index.pack": "live-index",
      "0.pack": "live-pack",
      "index.pack.old": "x".repeat(128 * 1024),
    },
  });
  assert.equal(code, 0);
  assertClientPacks(cacheDir, { "index.pack": true, "0.pack": true, "index.pack.old": false });
});

test("a stamped lockfile mismatch drops the restored Next build cache before the compile", () => {
  const { cacheDir } = layout();
  mkdirSync(cacheDir, { recursive: true });
  writeFileSync(path.join(cacheDir, "webpack.pack"), "stale");
  writeNextBuildCacheLockfileMarker(cacheDir, { fingerprint: "old-lockfile" });
  assert.equal(
    discardIncompatibleNextBuildCache(cacheDir, { expectedFingerprint: "new-lockfile" }),
    true,
  );
  assert.equal(existsSync(cacheDir), false);
});

test("an unmarked cache is kept once so existing warm entries survive the marker rollout", () => {
  const { cacheDir } = layout();
  mkdirSync(cacheDir, { recursive: true });
  writeFileSync(path.join(cacheDir, "webpack.pack"), "warm");
  assert.equal(
    discardIncompatibleNextBuildCache(cacheDir, { expectedFingerprint: "new-lockfile" }),
    false,
  );
  assert.equal(existsSync(path.join(cacheDir, "webpack.pack")), true);
});

test("a successful save stamps the current lockfile fingerprint onto the carried cache", () => {
  const { cacheDir, appCacheDir } = layout();
  const fingerprint = lockfileFingerprint();
  assert.ok(fingerprint, "repo lockfile must be readable for the stamp");
  assert.equal(
    runWithNextBuildCache("build", [], {
      cacheDir,
      appCacheDir,
      run: () => {
        mkdirSync(appCacheDir, { recursive: true });
        writeFileSync(path.join(appCacheDir, "webpack.pack"), "fresh");
        return { status: 0 };
      },
    }),
    0,
  );
  assert.equal(readFileSync(path.join(cacheDir, ".xmatrix-lockfile-sha256"), "utf8").trim(), fingerprint);
  assert.equal(
    discardIncompatibleNextBuildCache(cacheDir, { expectedFingerprint: fingerprint }),
    false,
  );
});

test("nextBuildCacheFingerprint ignores the lockfile stamp and detects pack mutations", () => {
  const { cacheDir } = layout();
  assert.equal(nextBuildCacheFingerprint(cacheDir), "empty");
  seedClientPacks(cacheDir, { "index.pack": "v1" });
  const initial = nextBuildCacheFingerprint(cacheDir);
  assert.notEqual(initial, "empty");
  writeNextBuildCacheLockfileMarker(cacheDir, { fingerprint: "lock-a" });
  assert.equal(nextBuildCacheFingerprint(cacheDir), initial, "lockfile marker must not look dirty");
  seedClientPacks(cacheDir, { "0.pack": "delta-pack" });
  assert.notEqual(nextBuildCacheFingerprint(cacheDir), initial);
});

test("shouldSaveNextBuildCache skips Turbo hits and fast PR builds while saving divergent PR compiles", () => {
  assert.equal(
    shouldSaveNextBuildCache({ isMain: true, cacheHit: true, cacheExists: true, dirty: true }).shouldSave,
    false,
  );
  assert.equal(
    shouldSaveNextBuildCache({ isMain: true, cacheHit: false, cacheExists: false, dirty: true }).shouldSave,
    false,
  );
  assert.equal(
    shouldSaveNextBuildCache({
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
    shouldSaveNextBuildCache({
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
    shouldSaveNextBuildCache({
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
    shouldSaveNextBuildCache({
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
    shouldSaveNextBuildCache({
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

test("runWithNextBuildCache records dirty/elapsed report and check-save CLI writes GITHUB_OUTPUT", () => {
  const { cacheDir, appCacheDir } = layout();
  const reportPath = path.join(path.dirname(cacheDir), "report.json");
  const githubOutput = path.join(path.dirname(cacheDir), "github-output.txt");
  seedClientPacks(cacheDir, { "index.pack": "seed" });

  // 1. Simulated Turbo hit: cache moved in and out untouched -> dirty=false.
  let clock = 10_000;
  assert.equal(
    runWithNextBuildCache("build", [], {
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
    runWithNextBuildCache("build", [], {
      cacheDir,
      appCacheDir,
      reportPath,
      now: () => times.shift() ?? 102_000,
      run: () => {
        seedClientPacks(appCacheDir, { "1.pack": "new-divergent-pack" });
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
      NEXT_BUILD_CACHE_SCRIPT,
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
      "next-cache-abc-123",
      "--lockfile-prefix",
      "next-cache-abc-",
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
