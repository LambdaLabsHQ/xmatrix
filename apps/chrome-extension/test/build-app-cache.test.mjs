import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";

import {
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
