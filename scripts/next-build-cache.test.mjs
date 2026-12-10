import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";

import {
  discardIncompatibleNextBuildCache,
  lockfileFingerprint,
  nextBuildCacheDir,
  runWithNextBuildCache,
  trimNextBuildCacheToBudget,
  writeNextBuildCacheLockfileMarker,
} from "./next-build-cache.mjs";

function layout() {
  const root = mkdtempSync(path.join(os.tmpdir(), "xmatrix-next-cache-"));
  return { cacheDir: path.join(root, "home/next-cache/runner-1"), appCacheDir: path.join(root, "app/.next/cache") };
}

test("the Next build cache is carried per runner only in CI", () => {
  assert.equal(nextBuildCacheDir({ CI: "true", RUNNER_NAME: "local-linux-x64-2" }, "/home/u"),
    "/home/u/.cache/xmatrix/next-cache/local-linux-x64-2");
  assert.equal(nextBuildCacheDir({ RUNNER_NAME: "local-linux-x64-2" }, "/home/u"), null, "developers keep their own .next");
  assert.equal(nextBuildCacheDir({ CI: "true", RUNNER_NAME: "../escape" }, "/home/u"), null);
  assert.equal(nextBuildCacheDir({ XMATRIX_NEXT_CACHE_DIR: "/tmp/explicit" }, "/home/u"), "/tmp/explicit");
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
  const clientDir = path.join(appCacheDir, "webpack", "client-production");
  const packBytes = (name) => {
    const file = path.join(clientDir, name);
    return existsSync(file) ? readFileSync(file).length : 0;
  };
  const code = runWithNextBuildCache("build", [], {
    cacheDir,
    appCacheDir,
    // Any single numbered pack keeps the tree over budget until both are gone.
    maxBytes: 6 * 1024,
    // Avoid `du` block-size noise so the test asserts pack eviction, not FS rounding.
    measureBytes: () => packBytes("0.pack") + packBytes("1.pack") + packBytes("index.pack"),
    run: () => {
      mkdirSync(clientDir, { recursive: true });
      writeFileSync(path.join(clientDir, "0.pack"), "x".repeat(5 * 1024));
      writeFileSync(path.join(clientDir, "1.pack"), "y".repeat(5 * 1024));
      writeFileSync(path.join(clientDir, "index.pack"), "z".repeat(4 * 1024));
      return { status: 0 };
    },
  });
  assert.equal(code, 0);
  assert.equal(existsSync(path.join(cacheDir, "webpack", "client-production", "index.pack")), true);
  assert.equal(existsSync(path.join(cacheDir, "webpack", "client-production", "0.pack")), false);
  assert.equal(existsSync(path.join(cacheDir, "webpack", "client-production", "1.pack")), false);
});

test("trimNextBuildCacheToBudget evicts oldest numbered packs before index.pack", () => {
  const { appCacheDir } = layout();
  const clientDir = path.join(appCacheDir, "webpack", "client-production");
  mkdirSync(clientDir, { recursive: true });
  writeFileSync(path.join(clientDir, "0.pack"), "x".repeat(4 * 1024));
  writeFileSync(path.join(clientDir, "1.pack"), "y".repeat(4 * 1024));
  writeFileSync(path.join(clientDir, "index.pack"), "z".repeat(4 * 1024));
  const result = trimNextBuildCacheToBudget(appCacheDir, {
    maxBytes: 5 * 1024,
    measureBytes: () => {
      let total = 0;
      for (const name of ["0.pack", "1.pack", "index.pack"]) {
        const file = path.join(clientDir, name);
        if (existsSync(file)) total += readFileSync(file).length;
      }
      return total;
    },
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
  const code = runWithNextBuildCache("build", [], {
    cacheDir,
    appCacheDir,
    maxBytes: 64 * 1024,
    run: () => {
      const clientDir = path.join(appCacheDir, "webpack", "client-production");
      mkdirSync(clientDir, { recursive: true });
      writeFileSync(path.join(clientDir, "index.pack"), "live-index");
      writeFileSync(path.join(clientDir, "0.pack"), "live-pack");
      // Without pruning, this dead .old backup pushes the directory over maxBytes.
      writeFileSync(path.join(clientDir, "index.pack.old"), "x".repeat(128 * 1024));
      return { status: 0 };
    },
  });
  assert.equal(code, 0);
  assert.equal(existsSync(path.join(cacheDir, "webpack", "client-production", "index.pack")), true);
  assert.equal(existsSync(path.join(cacheDir, "webpack", "client-production", "0.pack")), true);
  assert.equal(existsSync(path.join(cacheDir, "webpack", "client-production", "index.pack.old")), false);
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
