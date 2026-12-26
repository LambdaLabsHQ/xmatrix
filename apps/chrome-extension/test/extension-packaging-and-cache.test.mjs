import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import {
  buildAppCacheFingerprint,
  countBuildAppCacheEntries,
  evaluateBuildAppCacheSave,
  isBuildAppCacheDirty,
  pruneBuildAppCache,
  reactCompilerCacheKey,
  resolveBuildAppCacheDir,
} from "../scripts/build-app-cache.mjs";
import { buildPageSnapshot, chromeVersion, extensionPagesPolicy, shippedManifest } from "../scripts/package.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const vendored = path.join(root, "snapshot", "playwright");

const UPSTREAM = {
  "injected/ariaSnapshot.ts": "75289e8cd6955167c6b6efc5f3117c752b5327e3a8251453ee307938a32c8f88",
  "injected/domUtils.ts": "4f4409017865de7650d4d46bf7e8416c92fbc2ef4ec5fc6a435a318dd77d3d6e",
  "injected/roleUtils.ts": "ddba18db70c8c08cdadeaab7cab80de9ded7acc0361377be052910298e258a03",
  "isomorphic/ariaSnapshot.ts": "531daf2c14cecc90fffc1c3903230af677c4bafbb8ac32c5c661cffa169acd35",
  "isomorphic/cssTokenizer.ts": "beffbe943b63c10af3cfa325e163e7593f91f0824e18a5f7f77062b119e386bc",
  "isomorphic/stringUtils.ts": "6703bfb0d574a3acb4024c4f1d9116b9a4561aecfc7273dcd96e748be8e61979",
  "isomorphic/yaml.ts": "805b5de857749599fcf979b1e00b35ad89beb807c189e163fd264a891110dd29",
};

test("manifest version/CSP policy, vendored Playwright snapshot parity, and store listing assets", async (t) => {
  assert.deepEqual(chromeVersion("4.7.3-beta.2"), { version: "4.7.3", versionName: "4.7.3-beta.2" });
  assert.deepEqual(chromeVersion("1.0.0"), { version: "1.0.0", versionName: "1.0.0" });
  assert.throws(() => chromeVersion("4.7"), /Not a release version/u);

  const manifest = { name: "xMatrix", version: "1.0.0", key: "MIIB…", host_permissions: ["https://xmatrix-hub.xmatrix.sh/*"] };
  const store = shippedManifest(manifest, { release: "4.8.0-beta.1" });
  assert.equal(store.key, undefined);
  assert.equal(store.version, "4.8.0");
  assert.equal(shippedManifest(manifest, { release: "4.8.0", unpacked: true }).key, "MIIB…");
  assert.deepEqual(shippedManifest(manifest, { release: "4.8.0", hubUrl: "http://localhost:8787/api" }).host_permissions, ["http://localhost:8787/*"]);

  const directives = (hubOrigin) => new Map(extensionPagesPolicy(hubOrigin).split("; ").map((d) => {
    const [name, ...sources] = d.split(" ");
    return [name, sources];
  }));
  const policy = directives("https://xmatrix-hub.xmatrix.sh");
  assert.deepEqual(policy.get("script-src"), ["'self'"]);
  assert.deepEqual(policy.get("connect-src"), ["'self'", "https://xmatrix-hub.xmatrix.sh", "wss://xmatrix-hub.xmatrix.sh"]);
  assert.deepEqual(directives("http://localhost:8787").get("connect-src"), ["'self'", "http://localhost:8787", "ws://localhost:8787"]);

  const files = fs.readdirSync(vendored, { recursive: true }).filter((f) => f.endsWith(".ts")).sort();
  assert.deepEqual(files, Object.keys(UPSTREAM).sort());
  for (const [file, hash] of Object.entries(UPSTREAM)) {
    const upstream = fs.readFileSync(path.join(vendored, file), "utf8").replaceAll("from '../isomorphic/", "from '@isomorphic/");
    assert.equal(createHash("sha256").update(upstream).digest("hex"), hash, file);
  }
  for (const notice of ["LICENSE", "NOTICE"]) assert.ok(fs.statSync(path.join(vendored, notice)).size > 0);

  const out = fs.mkdtempSync(path.join(os.tmpdir(), "page-snapshot-"));
  t.after(() => fs.rmSync(out, { recursive: true, force: true }));
  const script = path.join(out, "page-snapshot.js");
  await buildPageSnapshot(script);
  assert.match(fs.readFileSync(script, "utf8"), /__xmatrixPageSnapshot/u);
  assert.match(fs.readFileSync(path.join(out, "page-snapshot.LICENSE.txt"), "utf8"), /Apache License\s+Version 2\.0/u);

  const storeDir = new URL("../store/", import.meta.url);
  const desc = fs.readFileSync(new URL("description.txt", storeDir), "utf8");
  assert.ok(desc.trim() && desc.length <= 16_000);
  const screenshots = fs.readdirSync(storeDir).filter((f) => /^screenshot-.*\.png$/u.test(f)).sort();
  assert.ok(screenshots.length >= 1 && screenshots.length <= 5);
  const checkPng = (file, width, height) => {
    const bytes = fs.readFileSync(new URL(file, storeDir));
    assert.equal(bytes.toString("hex", 0, 16), "89504e470d0a1a0a0000000d49484452", file);
    assert.equal(bytes.readUInt32BE(16), width, file);
    assert.equal(bytes.readUInt32BE(20), height, file);
    assert.equal(bytes[24], 8);
    assert.equal(bytes[25], 2);
  };
  screenshots.forEach((f, i) => {
    assert.ok(f.startsWith(`screenshot-${i + 1}-`));
    checkPng(f, 1280, 800);
  });
  checkPng("promo-small-440x280.png", 440, 280);
  checkPng("promo-marquee-1400x560.png", 1400, 560);
});

test("build-app cache directory, portable key, LRU eviction, and dirty fingerprint CLI", (t) => {
  assert.equal(
    resolveBuildAppCacheDir({ env: { XMATRIX_CHROME_EXTENSION_CACHE_DIR: "/custom/ext", CI: "true" }, home: "/home/r", extensionRoot: "/repo/ext" }),
    "/custom/ext",
  );
  assert.equal(
    resolveBuildAppCacheDir({ env: { CI: "true" }, home: "/home/r", extensionRoot: "/repo/ext" }),
    path.join("/home/r", ".cache", "xmatrix", "chrome-extension-build-app"),
  );
  assert.equal(
    resolveBuildAppCacheDir({ env: {}, home: "/home/d", extensionRoot: "/repo/ext" }),
    path.join("/repo/ext", "node_modules", ".cache", "build-app"),
  );

  const fp = "@babel/core@7.29.7|babel-plugin-react-compiler@1.0.0";
  const keyA = reactCompilerCacheKey({ repoRoot: "/a/x", file: "/a/x/apps/web/src/v.tsx", source: "export const A=1;", compilerFingerprint: fp });
  const keyB = reactCompilerCacheKey({ repoRoot: "/b/y", file: "/b/y/apps/web/src/v.tsx", source: "export const A=1;", compilerFingerprint: fp });
  assert.equal(keyA, keyB);
  assert.notEqual(keyA, reactCompilerCacheKey({ repoRoot: "/a/x", file: "/a/x/apps/web/src/v.tsx", source: "export const A=2;", compilerFingerprint: fp }));

  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "xmatrix-ext-cache-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const writeEntry = (hex, size, mtime) => {
    const p = path.join(dir, `${hex.repeat(64)}.tsx`);
    fs.writeFileSync(p, "x".repeat(size));
    fs.utimesSync(p, mtime, mtime);
    return p;
  };
  const oldest = writeEntry("a", 100, 1_700_000_000);
  const middle = writeEntry("b", 100, 1_700_000_100);
  const newest = writeEntry("c", 100, 1_700_000_200);
  const partial = path.join(dir, `${"d".repeat(64)}.tsx.1.tmp.partial`);
  fs.writeFileSync(partial, "wip");
  fs.writeFileSync(path.join(dir, "README.txt"), "keep");

  const pruned = pruneBuildAppCache(dir, { maxBytes: 220 });
  assert.equal(pruned.keptEntries, 2);
  assert.equal(pruned.removedPartialFiles, 1);
  assert.equal(fs.existsSync(oldest), false);
  assert.equal(fs.existsSync(newest), true);
  assert.equal(pruneBuildAppCache(dir, { maxBytes: 10 }).keptEntries, 1);
  assert.equal(fs.existsSync(middle), false);
  assert.equal(pruneBuildAppCache(path.join(dir, "missing"), { maxBytes: 1024 }).totalEntries, 0);

  const fpDir = fs.mkdtempSync(path.join(os.tmpdir(), "xmatrix-ext-fp-"));
  const ghOut = path.join(fpDir, "gh-out.txt");
  t.after(() => fs.rmSync(fpDir, { recursive: true, force: true }));
  assert.equal(buildAppCacheFingerprint(fpDir), "empty");
  assert.equal(isBuildAppCacheDirty(fpDir, "empty").dirty, false);
  const first = path.join(fpDir, `${"1".repeat(64)}.tsx`);
  fs.writeFileSync(first, "export const A = 1;\n");
  const fp1 = buildAppCacheFingerprint(fpDir);
  fs.writeFileSync(path.join(fpDir, `${"2".repeat(64)}.tsx`), "export const B = 2;\n");
  const status = isBuildAppCacheDirty(fpDir, fp1);
  assert.equal(status.dirty, true);
  assert.equal(countBuildAppCacheEntries(fpDir), 2);
  // PR with matching prefix and small delta (<25 new entries) skips the 32 MiB upload;
  // default branch, prefix miss, or large PR delta (>=25) still saves.
  assert.equal(
    evaluateBuildAppCacheSave(fpDir, { beforeFingerprint: fp1, beforeCount: 1, isMain: false, matchedPrefix: true, minPrNewEntries: 25 }).shouldSave,
    false,
  );
  assert.equal(
    evaluateBuildAppCacheSave(fpDir, { beforeFingerprint: fp1, beforeCount: 1, isMain: true, matchedPrefix: true, minPrNewEntries: 25 }).shouldSave,
    true,
  );
  assert.equal(
    evaluateBuildAppCacheSave(fpDir, { beforeFingerprint: fp1, beforeCount: 1, isMain: false, matchedPrefix: false, minPrNewEntries: 25 }).shouldSave,
    true,
  );
  assert.equal(
    evaluateBuildAppCacheSave(fpDir, { beforeFingerprint: fp1, beforeCount: 1, isMain: false, matchedPrefix: true, minPrNewEntries: 1 }).shouldSave,
    true,
  );
  execFileSync(
    process.execPath,
    [
      new URL("../scripts/build-app-cache.mjs", import.meta.url).pathname,
      "check-dirty",
      "--dir", fpDir,
      "--before", fp1,
      "--before-count", "1",
      "--is-main", "false",
      "--matched-key", "chrome-extension-build-app-abc-deadbeef",
      "--key-prefix", "chrome-extension-build-app-abc-",
      "--min-pr-new-entries", "25",
      "--github-output",
    ],
    { env: { ...process.env, GITHUB_OUTPUT: ghOut } },
  );
  const ghOutText = fs.readFileSync(ghOut, "utf8");
  assert.match(ghOutText, /^dirty=true$/mu);
  assert.match(ghOutText, /^should_save=false$/mu);
});
