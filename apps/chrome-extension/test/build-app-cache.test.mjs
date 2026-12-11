import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";

import {
  buildAppCacheFingerprint,
  isBuildAppCacheDirty,
  pruneBuildAppCache,
  reactCompilerCacheKey,
  resolveBuildAppCacheDir,
} from "../scripts/build-app-cache.mjs";

test("resolveBuildAppCacheDir honors explicit override, CI runner home, and local default", () => {
  assert.equal(
    resolveBuildAppCacheDir({
      env: { XMATRIX_CHROME_EXTENSION_CACHE_DIR: "/custom/ext-cache", CI: "true" },
      home: "/home/runner",
      extensionRoot: "/repo/apps/chrome-extension",
    }),
    "/custom/ext-cache",
  );
  assert.equal(
    resolveBuildAppCacheDir({
      env: { CI: "true" },
      home: "/home/runner",
      extensionRoot: "/repo/apps/chrome-extension",
    }),
    path.join("/home/runner", ".cache", "xmatrix", "chrome-extension-build-app"),
  );
  assert.equal(
    resolveBuildAppCacheDir({
      env: {},
      home: "/home/dev",
      extensionRoot: "/repo/apps/chrome-extension",
    }),
    path.join("/repo/apps/chrome-extension", "node_modules", ".cache", "build-app"),
  );
});

test("reactCompilerCacheKey is portable across worktrees and invalidates on source or compiler change", () => {
  const source = "export function View() { return <div />; }\n";
  const fp = "@babel/core@7.29.7|babel-plugin-react-compiler@1.0.0|target=19";
  const worktreeA = reactCompilerCacheKey({
    repoRoot: "/worktrees/a/xmatrix",
    file: "/worktrees/a/xmatrix/apps/web/src/components/view.tsx",
    source,
    compilerFingerprint: fp,
  });
  const worktreeB = reactCompilerCacheKey({
    repoRoot: "/home/runner/work/xmatrix/xmatrix",
    file: "/home/runner/work/xmatrix/xmatrix/apps/web/src/components/view.tsx",
    source,
    compilerFingerprint: fp,
  });
  assert.equal(worktreeA, worktreeB);
  assert.match(worktreeA, /^[0-9a-f]{64}$/u);

  const otherCompiler = reactCompilerCacheKey({
    repoRoot: "/worktrees/a/xmatrix",
    file: "/worktrees/a/xmatrix/apps/web/src/components/view.tsx",
    source,
    compilerFingerprint: "@babel/core@7.29.7|babel-plugin-react-compiler@1.0.1|target=19",
  });
  assert.notEqual(worktreeA, otherCompiler);

  const otherSource = reactCompilerCacheKey({
    repoRoot: "/worktrees/a/xmatrix",
    file: "/worktrees/a/xmatrix/apps/web/src/components/view.tsx",
    source: "export function View() { return <span />; }\n",
    compilerFingerprint: fp,
  });
  assert.notEqual(worktreeA, otherSource);
});

test("pruneBuildAppCache evicts oldest entries beyond maxBytes, drops partial files, and keeps newest entry", (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "xmatrix-ext-cache-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));

  const writeEntry = (hex, size, mtimeSec) => {
    const filePath = path.join(dir, `${hex.repeat(64)}.tsx`);
    fs.writeFileSync(filePath, "x".repeat(size));
    fs.utimesSync(filePath, mtimeSec, mtimeSec);
    return filePath;
  };

  const oldest = writeEntry("a", 100, 1_700_000_000);
  const middle = writeEntry("b", 100, 1_700_000_100);
  const newest = writeEntry("c", 100, 1_700_000_200);
  const partial = path.join(dir, `${"d".repeat(64)}.tsx.123.tmp.partial`);
  fs.writeFileSync(partial, "incomplete");
  const unrelated = path.join(dir, "README.txt");
  fs.writeFileSync(unrelated, "keep");

  const result = pruneBuildAppCache(dir, { maxBytes: 220 });
  assert.equal(result.totalEntries, 3);
  assert.equal(result.keptEntries, 2);
  assert.equal(result.removedEntries, 1);
  assert.equal(result.removedPartialFiles, 1);
  assert.equal(result.keptBytes, 200);
  assert.equal(fs.existsSync(oldest), false);
  assert.equal(fs.existsSync(middle), true);
  assert.equal(fs.existsSync(newest), true);
  assert.equal(fs.existsSync(partial), false);
  assert.equal(fs.existsSync(unrelated), true);

  // Even when maxBytes is smaller than the single newest entry, keep the newest entry.
  const tight = pruneBuildAppCache(dir, { maxBytes: 10 });
  assert.equal(tight.keptEntries, 1);
  assert.equal(tight.removedEntries, 1);
  assert.equal(fs.existsSync(newest), true);
  assert.equal(fs.existsSync(middle), false);

  // Missing directory is a clean no-op.
  const missing = pruneBuildAppCache(path.join(dir, "does-not-exist"), { maxBytes: 1024 });
  assert.equal(missing.totalEntries, 0);
  assert.equal(missing.keptEntries, 0);
});

test("buildAppCacheFingerprint and isBuildAppCacheDirty detect newly compiled modules only", (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "xmatrix-ext-fp-"));
  const ghOut = path.join(dir, "github-output.txt");
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));

  assert.equal(buildAppCacheFingerprint(dir), "empty");
  assert.equal(isBuildAppCacheDirty(dir, "empty").dirty, false);

  const first = path.join(dir, `${"1".repeat(64)}.tsx`);
  fs.writeFileSync(first, "export const A = 1;\n");
  const fp1 = buildAppCacheFingerprint(dir);
  assert.match(fp1, /^[0-9a-f]{64}$/u);
  assert.equal(isBuildAppCacheDirty(dir, fp1).dirty, false);

  // Touching mtime on a cache hit or writing a partial temp file stays clean.
  fs.utimesSync(first, 1_760_000_000, 1_760_000_000);
  fs.writeFileSync(path.join(dir, `${"2".repeat(64)}.tsx.1.tmp.partial`), "wip");
  assert.equal(isBuildAppCacheDirty(dir, fp1).dirty, false);

  // Adding a finalized .tsx entry marks the cache dirty.
  fs.writeFileSync(path.join(dir, `${"2".repeat(64)}.tsx`), "export const B = 2;\n");
  const status = isBuildAppCacheDirty(dir, fp1);
  assert.equal(status.dirty, true);

  execFileSync(
    process.execPath,
    [
      new URL("../scripts/build-app-cache.mjs", import.meta.url).pathname,
      "check-dirty",
      "--dir",
      dir,
      "--before",
      fp1,
      "--github-output",
    ],
    { env: { ...process.env, GITHUB_OUTPUT: ghOut } },
  );
  const out = fs.readFileSync(ghOut, "utf8");
  assert.match(out, /^dirty=true$/mu);
  assert.match(out, new RegExp(`^fingerprint=${status.after}$`, "mu"));
});
