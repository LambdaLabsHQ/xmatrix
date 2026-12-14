import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import {
  existsSync,
  lstatSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  utimesSync,
  writeFileSync,
} from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";

import {
  isTurboCacheDirty,
  prepareTurboCache,
  pruneTurboCache,
  resolveTurboCacheDir,
  turboCacheFingerprint,
} from "./turbo-cache.mjs";

function writeArtifact(dir, hash, { size, mtimeSec, atimeSec = mtimeSec, metaAtimeSec = atimeSec }) {
  const tarPath = path.join(dir, `${hash}.tar.zst`);
  const metaPath = path.join(dir, `${hash}-meta.json`);
  const manifestPath = path.join(dir, `${hash}-manifest.json`);
  writeFileSync(tarPath, Buffer.alloc(size, 0x61));
  writeFileSync(metaPath, JSON.stringify({ hash }));
  writeFileSync(manifestPath, JSON.stringify({ files: [] }));
  utimesSync(tarPath, atimeSec, mtimeSec);
  utimesSync(metaPath, metaAtimeSec, mtimeSec);
  utimesSync(manifestPath, metaAtimeSec, mtimeSec);
}

test("resolveTurboCacheDir honors explicit override, CI runner home, and local default", () => {
  assert.equal(resolveTurboCacheDir({ XMATRIX_TURBO_CACHE_DIR: "/custom/turbo" }, "/home/ci"), "/custom/turbo");
  assert.equal(resolveTurboCacheDir({ CI: "true" }, "/home/ci"), path.join("/home/ci", ".cache", "xmatrix", "turbo"));
  assert.equal(resolveTurboCacheDir({}, "/home/dev"), null);
});

test("prepareTurboCache resets restored atime to archived mtime without touching non-artifact files", () => {
  const dir = mkdtempSync(path.join(os.tmpdir(), "xmatrix-turbo-prepare-"));
  try {
    const hash = "0123456789abcdef";
    const oldMtime = 1_700_000_000;
    const restoredAtime = 1_760_000_000;
    writeArtifact(dir, hash, { size: 128, mtimeSec: oldMtime, atimeSec: restoredAtime });
    const unrelated = path.join(dir, "README.txt");
    writeFileSync(unrelated, "keep");
    utimesSync(unrelated, restoredAtime, oldMtime);

    const result = prepareTurboCache(dir);
    assert.equal(result.normalizedFiles, 3);
    for (const suffix of [".tar.zst", "-meta.json", "-manifest.json"]) {
      const stat = lstatSync(path.join(dir, `${hash}${suffix}`));
      assert.equal(Math.round(stat.atimeMs / 1000), oldMtime);
      assert.equal(Math.round(stat.mtimeMs / 1000), oldMtime);
    }
    assert.equal(Math.round(lstatSync(unrelated).atimeMs / 1000), restoredAtime);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("pruneTurboCache evicts oldest complete artifact groups atomically while preserving recent hits", () => {
  const dir = mkdtempSync(path.join(os.tmpdir(), "xmatrix-turbo-prune-"));
  try {
    const oldest = "1111111111111111";
    const oldHit = "2222222222222222";
    const middle = "3333333333333333";
    const newest = "4444444444444444";
    const orphan = "5555555555555555";

    writeArtifact(dir, oldest, { size: 1000, mtimeSec: 1_700_000_100 });
    // Old mtime, but its meta/manifest were accessed in the current run (cache hit).
    writeArtifact(dir, oldHit, { size: 1000, mtimeSec: 1_700_000_050, atimeSec: 1_700_000_050, metaAtimeSec: 1_700_000_900 });
    writeArtifact(dir, middle, { size: 1000, mtimeSec: 1_700_000_200 });
    writeArtifact(dir, newest, { size: 1000, mtimeSec: 1_700_000_800 });
    // Orphan metadata without a .tar.zst payload.
    writeFileSync(path.join(dir, `${orphan}-meta.json`), JSON.stringify({ hash: orphan }));
    // Non-artifact file must stay untouched.
    writeFileSync(path.join(dir, "custom-note.txt"), "keep");

    // Each artifact is ~1040 bytes; a 2200-byte budget fits exactly two artifacts: oldHit and newest.
    const result = pruneTurboCache(dir, { maxBytes: 2200 });
    assert.equal(result.totalArtifacts, 4);
    assert.equal(result.keptArtifacts, 2);
    assert.equal(result.removedArtifacts, 2);
    assert.equal(result.removedOrphanFiles, 1);
    assert.ok(result.keptBytes <= 2200);
    assert.ok(result.freedBytes > 2000);

    const remaining = new Set(readdirSync(dir));
    for (const hash of [oldHit, newest]) {
      assert.equal(remaining.has(`${hash}.tar.zst`), true);
      assert.equal(remaining.has(`${hash}-meta.json`), true);
      assert.equal(remaining.has(`${hash}-manifest.json`), true);
    }
    for (const hash of [oldest, middle, orphan]) {
      assert.equal(remaining.has(`${hash}.tar.zst`), false);
      assert.equal(remaining.has(`${hash}-meta.json`), false);
      assert.equal(remaining.has(`${hash}-manifest.json`), false);
    }
    assert.equal(remaining.has("custom-note.txt"), true);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("pruneTurboCache retains the newest single artifact even when it exceeds maxBytes and handles missing dirs", () => {
  const dir = mkdtempSync(path.join(os.tmpdir(), "xmatrix-turbo-floor-"));
  try {
    const older = "aaaaaaaaaaaaaaaa";
    const newest = "bbbbbbbbbbbbbbbb";
    writeArtifact(dir, older, { size: 4000, mtimeSec: 1_700_000_100 });
    writeArtifact(dir, newest, { size: 4000, mtimeSec: 1_700_000_200 });

    const result = pruneTurboCache(dir, { maxBytes: 500 });
    assert.equal(result.keptArtifacts, 1);
    assert.equal(result.removedArtifacts, 1);
    assert.equal(existsSync(path.join(dir, `${newest}.tar.zst`)), true);
    assert.equal(existsSync(path.join(dir, `${older}.tar.zst`)), false);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }

  const missing = pruneTurboCache(path.join(os.tmpdir(), "xmatrix-turbo-absent-dir"), { maxBytes: 1024 });
  assert.equal(missing.totalArtifacts, 0);
  assert.equal(missing.keptArtifacts, 0);
  assert.throws(() => pruneTurboCache(os.tmpdir(), { maxBytes: 0 }), /positive safe integer/u);
});

test("turboCacheFingerprint and isTurboCacheDirty detect new archives while ignoring hits and empty dirs", () => {
  const missing = path.join(os.tmpdir(), "xmatrix-turbo-fp-missing");
  assert.equal(turboCacheFingerprint(missing), "empty");
  assert.deepEqual(isTurboCacheDirty(missing, "empty"), { dirty: false, before: "empty", after: "empty" });

  const dir = mkdtempSync(path.join(os.tmpdir(), "xmatrix-turbo-fp-"));
  const ghOut = path.join(dir, "github-output.txt");
  try {
    assert.equal(turboCacheFingerprint(dir), "empty");
    writeArtifact(dir, "0123456789abcdef", { size: 64, mtimeSec: 1_700_000_100 });
    const prepared = prepareTurboCache(dir);
    assert.match(prepared.fingerprint, /^[0-9a-f]{64}$/u);
    assert.equal(isTurboCacheDirty(dir, prepared.fingerprint).dirty, false);

    // Cache hit refreshes atime without creating a new archive: stays clean.
    utimesSync(path.join(dir, "0123456789abcdef.tar.zst"), 1_760_000_000, 1_700_000_100);
    assert.equal(isTurboCacheDirty(dir, prepared.fingerprint).dirty, false);

    // Writing a new artifact makes the cache dirty and flips CLI --github-output.
    writeArtifact(dir, "fedcba9876543210", { size: 64, mtimeSec: 1_700_000_200 });
    const dirty = isTurboCacheDirty(dir, prepared.fingerprint);
    assert.equal(dirty.dirty, true);
    assert.notEqual(dirty.after, prepared.fingerprint);

    execFileSync(
      process.execPath,
      [
        new URL("./turbo-cache.mjs", import.meta.url).pathname,
        "check-dirty",
        "--dir",
        dir,
        "--before",
        prepared.fingerprint,
        "--github-output",
      ],
      { env: { ...process.env, GITHUB_OUTPUT: ghOut } },
    );
    const out = readFileSync(ghOut, "utf8");
    assert.match(out, /^dirty=true$/mu);
    assert.match(out, new RegExp(`^fingerprint=${dirty.after}$`, "mu"));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("turbo.json excludes Playwright spec files from web build and unit-test inputs while keeping web-check complete", () => {
  const turbo = JSON.parse(readFileSync(new URL("../turbo.json", import.meta.url), "utf8"));
  for (const taskName of ["build", "@xmatrix/web#build", "@xmatrix/web#e2e:build"]) {
    assert.ok(
      turbo.tasks[taskName].inputs.includes("!**/*.spec.*"),
      `${taskName} must ignore Playwright *.spec.* files so spec-only edits do not bust Next builds`,
    );
  }
  for (const taskName of ["@xmatrix/web#test:ci", "@xmatrix/web#test"]) {
    assert.ok(
      turbo.tasks[taskName].inputs.includes("!e2e/**"),
      `${taskName} skips apps/web/e2e and must not miss Turbo cache on E2E-only edits`,
    );
  }
  assert.equal(
    turbo.tasks["@xmatrix/web#check:ci"].inputs.includes("!e2e/**"),
    false,
    "@xmatrix/web#check:ci lints apps/web/e2e and must keep e2e/** in its Turbo hash",
  );
});
