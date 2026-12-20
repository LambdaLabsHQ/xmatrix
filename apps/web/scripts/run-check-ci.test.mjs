import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import {
  buildCheckToolInvocations,
  collectIfcProtocolDtsHashes,
  collectIfcWebSourceHashes,
  computeIfcBaseFingerprint,
  computeIfcInputFingerprint,
  computeWatchedProtocolDts,
  computeWebCheckConfigFingerprint,
  evaluateIfcPassCache,
  fingerprintWebCheckCache,
  prepareWebCheckCache,
  readIfcPassCache,
  resolveWebCheckCacheDir,
  resolveWebCheckCacheMode,
  runIncrementalTypecheck,
  writeIfcPassCache,
  writeWebCheckCacheMeta,
} from "./run-check-ci.mjs";

const RUNNER_SCRIPT = path.join(path.dirname(fileURLToPath(import.meta.url)), "run-check-ci.mjs");

function makeFixtureRepo(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "xmatrix-web-check-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const webDir = path.join(root, "apps", "web");
  const rulesDir = path.join(webDir, "eslint-rules");
  fs.mkdirSync(rulesDir, { recursive: true });
  fs.writeFileSync(path.join(root, "tsconfig.base.json"), '{"compilerOptions":{"strict":true}}\n');
  fs.writeFileSync(path.join(root, "pnpm-lock.yaml"), "lockfileVersion: '9.0'\n");
  fs.writeFileSync(path.join(webDir, "tsconfig.json"), '{"extends":"../../tsconfig.base.json"}\n');
  fs.writeFileSync(path.join(webDir, "eslint.config.mjs"), "export default [];\n");
  fs.writeFileSync(path.join(webDir, "package.json"), '{"name":"@xmatrix/web"}\n');
  fs.writeFileSync(path.join(rulesDir, "no-page-id-display.mjs"), "export default { create() { return {}; } };\n");
  fs.writeFileSync(path.join(rulesDir, "no-page-id-display.test.mjs"), "// test file ignored\n");
  return { root, webDir, rulesDir, cacheDir: path.join(root, "cache") };
}

test("resolveWebCheckCacheDir expands home paths and rejects root-relative /.cache paths", () => {
  assert.equal(resolveWebCheckCacheDir({}, "/home/tester"), null);
  assert.equal(
    resolveWebCheckCacheDir({ XMATRIX_WEB_CHECK_CACHE_DIR: "~/.cache/xmatrix/web-check" }, "/home/tester"),
    path.join("/home/tester", ".cache/xmatrix/web-check"),
  );
  assert.throws(
    () => resolveWebCheckCacheDir({ XMATRIX_WEB_CHECK_CACHE_DIR: "/.cache/xmatrix/web-check" }, "/home/tester"),
    /Refusing root-relative XMATRIX_WEB_CHECK_CACHE_DIR/u,
  );
});

test("resolveWebCheckCacheMode accepts read-write, write-only, and off and rejects unknown modes", () => {
  assert.equal(resolveWebCheckCacheMode({}), "read-write");
  assert.equal(resolveWebCheckCacheMode({ XMATRIX_WEB_CHECK_CACHE_MODE: "write-only" }), "write-only");
  assert.equal(resolveWebCheckCacheMode({ XMATRIX_WEB_CHECK_CACHE_MODE: "off" }), "off");
  assert.throws(
    () => resolveWebCheckCacheMode({ XMATRIX_WEB_CHECK_CACHE_MODE: "read-only" }),
    /Unsupported XMATRIX_WEB_CHECK_CACHE_MODE/u,
  );
});

test("prepareWebCheckCache reuses matching warm artifacts and fails closed on config, rule, workspace, or write-only mismatch", (t) => {
  const { root, webDir, rulesDir, cacheDir } = makeFixtureRepo(t);
  const initial = prepareWebCheckCache({ cacheDir, mode: "read-write", repoRoot: root, webDir });
  assert.equal(initial.enabled, true);
  assert.equal(initial.reused, false);
  assert.equal(initial.reason, "missing-meta");

  fs.writeFileSync(initial.tsBuildInfoPath, '{"program":{}}');
  fs.writeFileSync(initial.eslintCachePath, '[{"a":"1"}]');
  writeWebCheckCacheMeta(initial);

  // Matching warm cache is reused intact.
  const warm = prepareWebCheckCache({ cacheDir, mode: "read-write", repoRoot: root, webDir });
  assert.equal(warm.reused, true);
  assert.equal(warm.reason, "warm");
  assert.equal(fs.existsSync(warm.tsBuildInfoPath), true);
  assert.equal(fs.existsSync(warm.eslintCachePath), true);

  // Test-only file inside eslint-rules does not invalidate the config fingerprint.
  const fpBeforeTestEdit = computeWebCheckConfigFingerprint({ repoRoot: root, webDir });
  fs.writeFileSync(path.join(rulesDir, "no-page-id-display.test.mjs"), "// updated test\n");
  assert.equal(computeWebCheckConfigFingerprint({ repoRoot: root, webDir }), fpBeforeTestEdit);

  // Custom ESLint rule implementation change invalidates and clears stale artifacts fail-closed.
  fs.writeFileSync(path.join(rulesDir, "no-page-id-display.mjs"), "export default { create() { return { Identifier() {} }; } };\n");
  const afterRuleEdit = prepareWebCheckCache({ cacheDir, mode: "read-write", repoRoot: root, webDir });
  assert.equal(afterRuleEdit.reused, false);
  assert.equal(afterRuleEdit.reason, "stale-meta");
  assert.equal(fs.existsSync(afterRuleEdit.tsBuildInfoPath), false);
  assert.equal(fs.existsSync(afterRuleEdit.eslintCachePath), false);

  // Re-seed and verify workspace path change also fails closed.
  fs.writeFileSync(afterRuleEdit.tsBuildInfoPath, '{"program":{}}');
  fs.writeFileSync(afterRuleEdit.eslintCachePath, '[{"a":"1"}]');
  writeWebCheckCacheMeta(afterRuleEdit);
  const altWebDir = path.join(root, "apps", "web-copy");
  fs.cpSync(webDir, altWebDir, { recursive: true });
  const movedWorkspace = prepareWebCheckCache({ cacheDir, mode: "read-write", repoRoot: root, webDir: altWebDir });
  assert.equal(movedWorkspace.reused, false);
  assert.equal(movedWorkspace.reason, "stale-meta");
  assert.equal(fs.existsSync(movedWorkspace.tsBuildInfoPath), false);

  // Re-seed and verify write-only discards pre-existing cache artifacts.
  fs.writeFileSync(movedWorkspace.tsBuildInfoPath, '{"program":{}}');
  writeWebCheckCacheMeta(movedWorkspace);
  const writeOnly = prepareWebCheckCache({ cacheDir, mode: "write-only", repoRoot: root, webDir: altWebDir });
  assert.equal(writeOnly.reused, false);
  assert.equal(writeOnly.reason, "write-only");
  assert.equal(fs.existsSync(writeOnly.tsBuildInfoPath), false);
});

test("buildCheckToolInvocations passes incremental/cache flags only when cache is enabled", (t) => {
  const { root, webDir, cacheDir } = makeFixtureRepo(t);
  const disabled = buildCheckToolInvocations({
    webDir,
    cacheState: prepareWebCheckCache({ cacheDir: null, repoRoot: root, webDir }),
  });
  assert.equal(path.basename(disabled.ifc.args[0]), "check-unidirectional-ifc.mjs");
  assert.deepEqual(disabled.tsc.args.slice(1), ["--noEmit"]);
  assert.deepEqual(disabled.eslint.args.slice(1), ["src/**/*.{ts,tsx}"]);

  const enabledState = prepareWebCheckCache({ cacheDir, repoRoot: root, webDir });
  const enabled = buildCheckToolInvocations({ webDir, cacheState: enabledState });
  assert.deepEqual(enabled.ifc.args, [
    disabled.ifc.args[0],
    "--deps-out",
    path.join(cacheDir, ".ifc-deps.tmp.json"),
  ]);
  assert.deepEqual(enabled.tsc.args, [
    RUNNER_SCRIPT,
    "--typecheck",
    "--web-dir",
    path.resolve(webDir),
    "--tsbuildinfo",
    path.join(cacheDir, "tsconfig.tsbuildinfo"),
  ]);
  assert.deepEqual(enabled.eslint.args.slice(1), [
    "--cache",
    "--cache-strategy",
    "content",
    "--cache-location",
    path.join(cacheDir, ".eslintcache"),
    "src/**/*.{ts,tsx}",
  ]);
});

test("CLI --fingerprint and --check-dirty detect cache updates for GitHub Actions saves", (t) => {
  const { root, webDir, cacheDir } = makeFixtureRepo(t);
  assert.equal(fingerprintWebCheckCache(cacheDir), "empty");

  const ghOut = path.join(root, "github-output.txt");
  execFileSync(process.execPath, [RUNNER_SCRIPT, "--fingerprint", "--dir", cacheDir, "--github-output"], {
    env: { ...process.env, GITHUB_OUTPUT: ghOut },
  });
  assert.match(fs.readFileSync(ghOut, "utf8"), /^fingerprint=empty$/mu);

  const state = prepareWebCheckCache({ cacheDir, repoRoot: root, webDir });
  fs.writeFileSync(state.tsBuildInfoPath, '{"v":1}');
  fs.writeFileSync(state.eslintCachePath, "[]");
  writeWebCheckCacheMeta(state);
  const fp1 = fingerprintWebCheckCache(cacheDir);
  assert.notEqual(fp1, "empty");

  const ghClean = path.join(root, "github-clean.txt");
  execFileSync(process.execPath, [RUNNER_SCRIPT, "--check-dirty", "--dir", cacheDir, "--before", fp1, "--github-output"], {
    env: { ...process.env, GITHUB_OUTPUT: ghClean },
  });
  assert.match(fs.readFileSync(ghClean, "utf8"), /^dirty=false$/mu);

  fs.writeFileSync(state.tsBuildInfoPath, '{"v":2}');
  const ghDirty = path.join(root, "github-dirty.txt");
  execFileSync(process.execPath, [RUNNER_SCRIPT, "--check-dirty", "--dir", cacheDir, "--before", fp1, "--github-output"], {
    env: { ...process.env, GITHUB_OUTPUT: ghDirty },
  });
  assert.match(fs.readFileSync(ghDirty, "utf8"), /^dirty=true$/mu);
});

test("IFC pass cache tracks web production sources, gate scripts, protocol d.ts, and hub boundary files fail-closed", (t) => {
  const { root, webDir, cacheDir } = makeFixtureRepo(t);
  const srcDir = path.join(webDir, "src", "components", "dashboard");
  const scriptsDir = path.join(root, "scripts");
  const hubDir = path.join(root, "packages", "hub", "src");
  const protoDist = path.join(root, "packages", "protocol", "dist");
  fs.mkdirSync(srcDir, { recursive: true });
  fs.mkdirSync(scriptsDir, { recursive: true });
  fs.mkdirSync(hubDir, { recursive: true });
  fs.mkdirSync(protoDist, { recursive: true });

  const prodFile = path.join(srcDir, "view.tsx");
  const testFile = path.join(srcDir, "view.test.ts");
  const ifcScript = path.join(scriptsDir, "check-unidirectional-ifc.mjs");
  const hubSession = path.join(hubDir, "channel-block-session.ts");
  const protoDts = path.join(protoDist, "index.d.ts");

  fs.writeFileSync(prodFile, "export const x = 1;\n");
  fs.writeFileSync(testFile, "export const t = 1;\n");
  fs.writeFileSync(ifcScript, "// v1\n");
  fs.writeFileSync(hubSession, "export class ChannelBlockSession {}\n");
  fs.writeFileSync(protoDts, "export type Msg = string;\n");

  const fp1 = computeIfcInputFingerprint({ repoRoot: root, webDir });

  // Editing a web unit test file does not invalidate the production IFC fingerprint.
  fs.writeFileSync(testFile, "export const t = 2;\n");
  assert.equal(computeIfcInputFingerprint({ repoRoot: root, webDir }), fp1);

  // Save pass cache + meta and verify warm reuse hits.
  const initial = prepareWebCheckCache({ cacheDir, mode: "read-write", repoRoot: root, webDir });
  writeIfcPassCache(initial, fp1, "OK: gate passed");
  writeWebCheckCacheMeta(initial);
  const warm = prepareWebCheckCache({ cacheDir, mode: "read-write", repoRoot: root, webDir });
  assert.equal(warm.reused, true);
  assert.equal(readIfcPassCache(warm, fp1)?.summary, "OK: gate passed");

  // Editing any production web source, gate script, Hub boundary file, or protocol .d.ts misses fail-closed.
  for (const [label, target, content] of [
    ["web prod file", prodFile, "export const x = 2;\n"],
    ["ifc script", ifcScript, "// v2\n"],
    ["hub boundary file", hubSession, "export class ChannelBlockSession { hasAttachments = true; }\n"],
    ["protocol d.ts", protoDts, "export type Msg = number;\n"],
  ]) {
    const prev = fs.readFileSync(target, "utf8");
    fs.writeFileSync(target, content);
    const nextFp = computeIfcInputFingerprint({ repoRoot: root, webDir });
    assert.notEqual(nextFp, fp1, `${label} must change IFC input fingerprint`);
    assert.equal(readIfcPassCache(warm, nextFp), null, `${label} change must miss IFC pass cache`);
    fs.writeFileSync(target, prev);
  }

  // write-only mode discards cached IFC pass fail-closed.
  const writeOnly = prepareWebCheckCache({ cacheDir, mode: "write-only", repoRoot: root, webDir });
  assert.equal(readIfcPassCache(writeOnly, fp1), null);
  assert.equal(fs.existsSync(writeOnly.ifcPassPath), false);
});

function makeTsFixtureRepo(t, extraBaseCompilerOptions = {}) {
  const { root, webDir, cacheDir } = makeFixtureRepo(t);
  const srcDir = path.join(webDir, "src");
  fs.mkdirSync(srcDir, { recursive: true });
  fs.writeFileSync(
    path.join(root, "tsconfig.base.json"),
    `${JSON.stringify({
      compilerOptions: {
        target: "ES2022",
        module: "ESNext",
        moduleResolution: "bundler",
        strict: true,
        skipLibCheck: true,
        declaration: true,
        ...extraBaseCompilerOptions,
      },
    }, null, 2)}\n`,
  );
  fs.writeFileSync(
    path.join(webDir, "tsconfig.json"),
    `${JSON.stringify({
      extends: "../../tsconfig.base.json",
      compilerOptions: { noEmit: true, incremental: true },
      include: ["src/**/*.ts"],
    }, null, 2)}\n`,
  );
  return { root, webDir, srcDir, cacheDir, tsBuildInfoPath: path.join(cacheDir, "tsconfig.tsbuildinfo") };
}

function evalCurrentIfcCache(cacheState, { root, webDir, baseFp }) {
  const snap = collectIfcWebSourceHashes({ repoRoot: root, webDir });
  return evaluateIfcPassCache(cacheState, {
    repoRoot: root,
    webDir,
    baseFingerprint: baseFp,
    inputFingerprint: computeIfcInputFingerprint({ repoRoot: root, webDir }),
    webFileHashes: snap.hashes,
  });
}

test("runIncrementalTypecheck records .d.ts signatures in memory, skips virtual disk writes, and keeps tsc --noEmit parity", async (t) => {
  const { webDir, srcDir, tsBuildInfoPath } = makeTsFixtureRepo(t, { declarationMap: true, sourceMap: true });
  const depPath = path.join(srcDir, "dep.ts");
  const consumerPath = path.join(srcDir, "consumer.ts");
  fs.writeFileSync(depPath, "export function greet(name: string): string { return `hi ${name}`; }\n");
  fs.writeFileSync(consumerPath, 'import { greet } from "./dep";\nexport const msg: string = greet("world");\n');

  // 1. Cold run succeeds, writes only tsbuildinfo, clears affectedFilesPendingEmit, and creates no virtual dts dir.
  const cold = await runIncrementalTypecheck({ webDir, tsBuildInfoPath });
  assert.equal(cold.ok, true, cold.formatted);
  assert.equal(fs.existsSync(tsBuildInfoPath), true);
  assert.equal(fs.existsSync(path.join(webDir, ".xmatrix-web-check-virtual-dts")), false);

  const info1 = JSON.parse(fs.readFileSync(tsBuildInfoPath, "utf8"));
  assert.equal(info1.format, "abi-v1");
  const depInfo1 = info1.files["src/dep.ts"];
  assert.equal(typeof depInfo1, "object", "dep.ts must carry a separate .d.ts signature");
  assert.equal(depInfo1.dtsOk, true);
  assert.ok(depInfo1.dtsHash && depInfo1.dtsHash !== depInfo1.version);

  // 2. Implementation-only edit changes dep.ts version while preserving its .d.ts signature.
  fs.writeFileSync(depPath, "export function greet(name: string): string { const prefix = 'hello'; return `${prefix} ${name}`; }\n");
  const warmBody = await runIncrementalTypecheck({ webDir, tsBuildInfoPath });
  assert.equal(warmBody.ok, true, warmBody.formatted);
  assert.equal(warmBody.stats.mode, "incremental");
  assert.equal(warmBody.stats.checkedCount, 1, "body-only edit must only re-check dep.ts");
  assert.equal(warmBody.stats.abiChangedCount, 0);
  const info2 = JSON.parse(fs.readFileSync(tsBuildInfoPath, "utf8"));
  const depInfo2 = info2.files["src/dep.ts"];
  assert.notEqual(depInfo2.version, depInfo1.version);
  assert.equal(depInfo2.dtsHash, depInfo1.dtsHash, "implementation-only edit must keep identical .d.ts signature");

  // 3. Exported signature break fails consumer typecheck and does not overwrite tsbuildinfo.
  const buildInfoBeforeError = fs.readFileSync(tsBuildInfoPath, "utf8");
  fs.writeFileSync(depPath, "export function greet(name: number): string { return String(name); }\n");
  const broken = await runIncrementalTypecheck({ webDir, tsBuildInfoPath });
  assert.equal(broken.ok, false);
  assert.match(broken.formatted, /consumer\.ts.*TS2345/u);
  assert.equal(fs.readFileSync(tsBuildInfoPath, "utf8"), buildInfoBeforeError, "failed check must not mutate tsbuildinfo");

  // 4. Declaration-emit-only error (TS4094 on private field of anonymous returned class) stays green for tsc --noEmit parity and fails closed (`dtsOk: false`).
  fs.writeFileSync(
    depPath,
    'export function greet(name: string): string { return name; }\nexport function makePrivate() { class Inner { private n = 1; get() { return this.n; } } return new Inner(); }\n',
  );
  const leaky = await runIncrementalTypecheck({ webDir, tsBuildInfoPath });
  assert.equal(leaky.ok, true, leaky.formatted);
  assert.equal(fs.existsSync(path.join(webDir, ".xmatrix-web-check-virtual-dts")), false);
  const info4 = JSON.parse(fs.readFileSync(tsBuildInfoPath, "utf8"));
  assert.equal(info4.files["src/dep.ts"].dtsOk, false);
});

test("runIncrementalTypecheck stops transitive cascade when direct importer .d.ts is unchanged and propagates inferred/referenced types", async (t) => {
  const { webDir, srcDir, tsBuildInfoPath } = makeTsFixtureRepo(t, { isolatedModules: true });
  const aPath = path.join(srcDir, "a.ts");
  const bPath = path.join(srcDir, "b.ts");
  const cPath = path.join(srcDir, "c.ts");
  const gPath = path.join(srcDir, "global-aug.ts");

  // Case 1: A adds a new export; B uses A internally only (B.d.ts doesn't reference A).
  // C must NOT be re-checked even under `isolatedModules: true`.
  fs.writeFileSync(aPath, "export const val: number = 1;\n");
  fs.writeFileSync(bPath, 'import { val } from "./a";\nexport function label(): string { return String(val); }\n');
  fs.writeFileSync(cPath, 'import { label } from "./b";\nexport const out: string = label();\n');
  let res = await runIncrementalTypecheck({ webDir, tsBuildInfoPath });
  assert.equal(res.ok, true, res.formatted);
  assert.equal(res.stats.mode, "full");

  fs.writeFileSync(aPath, "export const val: number = 1;\nexport const extra: string = 'new';\n");
  res = await runIncrementalTypecheck({ webDir, tsBuildInfoPath });
  assert.equal(res.ok, true, res.formatted);
  assert.equal(res.stats.mode, "incremental");
  assert.equal(res.stats.checkedCount, 2, "must check only A and B, stopping before C");
  assert.equal(res.stats.abiChangedCount, 1);

  // Case 2: B has an inferred return type referencing A; changing A's type changes B.d.ts and breaks C.
  fs.writeFileSync(aPath, "export const val: number = 1;\n");
  fs.writeFileSync(bPath, 'import { val } from "./a";\nexport function getVal() { return val; }\n');
  fs.writeFileSync(cPath, 'import { getVal } from "./b";\nexport const n: number = getVal();\n');
  res = await runIncrementalTypecheck({ webDir, tsBuildInfoPath });
  assert.equal(res.ok, true, res.formatted);

  fs.writeFileSync(aPath, "export const val: string = 'oops';\n");
  res = await runIncrementalTypecheck({ webDir, tsBuildInfoPath });
  assert.equal(res.ok, false);
  assert.match(res.formatted, /c\.ts.*TS2322/u, "inferred return type change in B must propagate to C");

  // Case 3: B.d.ts text is unchanged (`export declare function getBox(): Box;`) while importing `Box` from A.
  // Changing Box.x in A must still propagate through B to C!
  fs.writeFileSync(aPath, "export interface Box { x: number }\n");
  fs.writeFileSync(bPath, 'import type { Box } from "./a";\nexport function getBox(): Box { return { x: 1 }; }\n');
  fs.writeFileSync(cPath, 'import { getBox } from "./b";\nexport const n: number = getBox().x;\n');
  res = await runIncrementalTypecheck({ webDir, tsBuildInfoPath });
  assert.equal(res.ok, true, res.formatted);

  fs.writeFileSync(aPath, "export interface Box { x: string }\n");
  fs.writeFileSync(bPath, 'import type { Box } from "./a";\nexport function getBox(): Box { return { x: "s" }; }\n');
  res = await runIncrementalTypecheck({ webDir, tsBuildInfoPath });
  assert.equal(res.ok, false);
  assert.match(res.formatted, /c\.ts.*TS2322/u, "referenced-type change in B.d.ts must propagate to C");

  // Case 4: Adding a global augmentation file fails closed to a full check.
  fs.writeFileSync(aPath, "export const ok = true;\n");
  fs.writeFileSync(bPath, 'export const ok = true;\n');
  fs.writeFileSync(cPath, 'export const ok = true;\n');
  res = await runIncrementalTypecheck({ webDir, tsBuildInfoPath });
  assert.equal(res.ok, true, res.formatted);

  fs.writeFileSync(gPath, "export {};\ndeclare global { interface Window { __xmatrixTest?: number } }\n");
  res = await runIncrementalTypecheck({ webDir, tsBuildInfoPath });
  assert.equal(res.ok, true, res.formatted);
  assert.equal(res.stats.mode, "full", "adding declare global must trigger full check");
});

test("evaluateIfcPassCache hits on benign non-watched edits and misses fail-closed on watched or risky edits", async (t) => {
  const { root, webDir, cacheDir } = makeFixtureRepo(t);
  const srcDir = path.join(webDir, "src", "components", "dashboard");
  const scriptsDir = path.join(root, "scripts");
  fs.mkdirSync(srcDir, { recursive: true });
  fs.mkdirSync(scriptsDir, { recursive: true });
  fs.writeFileSync(path.join(scriptsDir, "check-unidirectional-ifc.mjs"), "// v1\n");
  fs.writeFileSync(path.join(scriptsDir, "check-history-book-ports.mjs"), "// v1\n");

  const watchedFile = path.join(srcDir, "watched.ts");
  const leafFile = path.join(srcDir, "leaf.ts");
  fs.writeFileSync(watchedFile, "export const w = 1;\n");
  fs.writeFileSync(leafFile, "export const l = 1;\n");

  const state = prepareWebCheckCache({ cacheDir, mode: "read-write", repoRoot: root, webDir });
  const baseFp = computeIfcBaseFingerprint({ repoRoot: root, webDir });
  const snap1 = collectIfcWebSourceHashes({ repoRoot: root, webDir });
  const inputFp1 = computeIfcInputFingerprint({ repoRoot: root, webDir });
  writeIfcPassCache(state, inputFp1, "OK: gate passed", {
    baseFingerprint: baseFp,
    allWebHashes: snap1.hashes,
    watchedHashes: { "apps/web/src/components/dashboard/watched.ts": snap1.hashes["apps/web/src/components/dashboard/watched.ts"] },
  });
  writeWebCheckCacheMeta(state);
  const warm = prepareWebCheckCache({ cacheDir, mode: "read-write", repoRoot: root, webDir });

  // Benign edit to non-watched file hits scoped cache.
  const ctx = { root, webDir, baseFp };
  fs.writeFileSync(leafFile, "export const l = 2;\n");
  assert.equal((await evalCurrentIfcCache(warm, ctx))?.hitKind, "scoped");

  // Adding a benign non-watched file also hits scoped cache.
  const newLeaf = path.join(srcDir, "new-leaf.ts");
  fs.writeFileSync(newLeaf, "export const n = 1;\n");
  assert.equal((await evalCurrentIfcCache(warm, ctx))?.hitKind, "scoped");
  fs.rmSync(newLeaf);

  // Risky edits to non-watched file miss fail-closed.
  for (const [label, content] of [
    ["@xmatrix-pure pragma", "// @xmatrix-pure\nexport const l = 3;\n"],
    ["downstream type", "export type T = HistorySnapshot;\n"],
    ["__ifcLevel marker", "export const x = { __ifcLevel: 'L0' };\n"],
    ["declare global", "export {};\ndeclare global {}\n"],
    ["write capability type", "export type V = EditorView;\n"],
    ["domain write method", "export function f(x: any) { x.commitBlock(); }\n"],
    ["import of watched file", 'import { w } from "./watched";\nexport const l = w;\n'],
    ["unresolved local import", 'import { x } from "./does-not-exist";\nexport const l = x;\n'],
    ["dynamic import", 'export const p = import("./leaf");\n'],
  ]) {
    fs.writeFileSync(leafFile, content);
    assert.equal(await evalCurrentIfcCache(warm, ctx), null, `${label} must miss IFC pass cache`);
  }
  fs.writeFileSync(leafFile, "export const l = 1;\n");

  // Editing a watched file misses fail-closed.
  fs.writeFileSync(watchedFile, "export const w = 2;\n");
  assert.equal(await evalCurrentIfcCache(warm, ctx), null);
  fs.writeFileSync(watchedFile, "export const w = 1;\n");

  // Removing a previously tracked file misses fail-closed.
  fs.rmSync(leafFile);
  assert.equal(await evalCurrentIfcCache(warm, ctx), null);

  // When `importRoots` is recorded separately from `watchedHashes`, importing a
  // helper watched only for callee summary edits does not force a miss, while
  // editing the helper itself or importing an `importRoots` file still misses.
  const helperFile = path.join(srcDir, "helper.ts");
  fs.writeFileSync(helperFile, "export const h = 1;\n");
  fs.writeFileSync(leafFile, "export const l = 1;\n");
  const snapWithHelper = collectIfcWebSourceHashes({ repoRoot: root, webDir });
  writeIfcPassCache(state, computeIfcInputFingerprint({ repoRoot: root, webDir }), "OK: gate passed", {
    baseFingerprint: baseFp,
    allWebHashes: snapWithHelper.hashes,
    watchedHashes: {
      "apps/web/src/components/dashboard/watched.ts": snapWithHelper.hashes["apps/web/src/components/dashboard/watched.ts"],
      "apps/web/src/components/dashboard/helper.ts": snapWithHelper.hashes["apps/web/src/components/dashboard/helper.ts"],
    },
    importRoots: ["apps/web/src/components/dashboard/watched.ts"],
  });
  fs.writeFileSync(leafFile, 'import { h } from "./helper";\nexport const l = h + 1;\n');
  assert.equal((await evalCurrentIfcCache(warm, ctx))?.hitKind, "scoped");

  fs.writeFileSync(leafFile, 'import { w } from "./watched";\nexport const l = w + 1;\n');
  assert.equal(await evalCurrentIfcCache(warm, ctx), null);

  // When `importRootExports` narrows a root file to specific propagating exports,
  // importing an unrelated named export hits scoped cache while importing a root
  // export or using wildcard/namespace/default imports misses fail-closed.
  const multiRootFile = path.join(srcDir, "multi-root.ts");
  fs.writeFileSync(multiRootFile, "export const tainted = 1;\nexport const clean = 2;\n");
  fs.writeFileSync(leafFile, "export const l = 1;\n");
  const snapMulti = collectIfcWebSourceHashes({ repoRoot: root, webDir });
  writeIfcPassCache(state, computeIfcInputFingerprint({ repoRoot: root, webDir }), "OK: gate passed", {
    baseFingerprint: baseFp,
    allWebHashes: snapMulti.hashes,
    watchedHashes: {
      "apps/web/src/components/dashboard/multi-root.ts": snapMulti.hashes["apps/web/src/components/dashboard/multi-root.ts"],
    },
    importRoots: ["apps/web/src/components/dashboard/multi-root.ts"],
    importRootExports: {
      "apps/web/src/components/dashboard/multi-root.ts": ["tainted"],
    },
  });
  fs.writeFileSync(leafFile, 'import { clean } from "./multi-root";\nexport const l = clean + 1;\n');
  assert.equal((await evalCurrentIfcCache(warm, ctx))?.hitKind, "scoped");

  for (const [label, content] of [
    ["tainted named export", 'import { tainted } from "./multi-root";\nexport const l = tainted;\n'],
    ["namespace import", 'import * as mr from "./multi-root";\nexport const l = mr.clean;\n'],
    ["re-export star", 'export * from "./multi-root";\n'],
  ]) {
    fs.writeFileSync(leafFile, content);
    assert.equal(await evalCurrentIfcCache(warm, ctx), null, `${label} must miss IFC pass cache`);
  }

  // Scoped protocol `.d.ts` invalidation: editing an unrelated protocol module
  // hits scoped cache when watched files only import symbols from other modules,
  // while editing a watched protocol module, adding/removing a `.d.ts`, or
  // adding IFC/global markers misses fail-closed.
  const protoDist = path.join(root, "packages", "protocol", "dist");
  fs.mkdirSync(protoDist, { recursive: true });
  const protoUsed = path.join(protoDist, "used.d.ts");
  const protoUnused = path.join(protoDist, "unused.d.ts");
  const protoIndex = path.join(protoDist, "index.d.ts");
  fs.writeFileSync(protoUsed, "export type UsedType = string;\n");
  fs.writeFileSync(protoUnused, "export type UnusedType = number;\n");
  fs.writeFileSync(protoIndex, 'export * from "./used.js";\nexport * from "./unused.js";\n');
  fs.writeFileSync(multiRootFile, 'import type { UsedType } from "@xmatrix/protocol";\nexport const u: UsedType = "ok";\n');
  fs.writeFileSync(leafFile, "export const l = 1;\n");

  const snapProtoWeb = collectIfcWebSourceHashes({ repoRoot: root, webDir });
  const snapProtoDts = collectIfcProtocolDtsHashes({ repoRoot: root });
  writeIfcPassCache(state, computeIfcInputFingerprint({ repoRoot: root, webDir }), "OK: gate passed", {
    baseFingerprint: baseFp,
    protocolDtsHashes: snapProtoDts.hashes,
    allWebHashes: snapProtoWeb.hashes,
    watchedHashes: {
      "apps/web/src/components/dashboard/multi-root.ts": snapProtoWeb.hashes["apps/web/src/components/dashboard/multi-root.ts"],
    },
    importRoots: ["apps/web/src/components/dashboard/multi-root.ts"],
    watchedProtocolDts: {
      files: ["packages/protocol/dist/used.d.ts"],
      bindingHash: (await import("node:crypto")).createHash("sha256").update("UsedType=packages/protocol/dist/used.d.ts").digest("hex"),
    },
  });

  // Unrelated protocol `.d.ts` edit hits scoped cache.
  fs.writeFileSync(protoUnused, "export type UnusedType = number | null;\n");
  assert.equal((await evalCurrentIfcCache(warm, ctx))?.hitKind, "scoped");

  // IFC/global marker added to unrelated protocol `.d.ts` misses fail-closed.
  fs.writeFileSync(protoUnused, "export type UnusedType = HistorySnapshot;\n");
  assert.equal(await evalCurrentIfcCache(warm, ctx), null);
  fs.writeFileSync(protoUnused, "export type UnusedType = number;\n");

  // Watched protocol `.d.ts` edit misses fail-closed.
  fs.writeFileSync(protoUsed, "export type UsedType = string | number;\n");
  assert.equal(await evalCurrentIfcCache(warm, ctx), null);
  fs.writeFileSync(protoUsed, "export type UsedType = string;\n");

  // Adding a new protocol `.d.ts` misses fail-closed.
  const protoExtra = path.join(protoDist, "extra.d.ts");
  fs.writeFileSync(protoExtra, "export type Extra = boolean;\n");
  assert.equal(await evalCurrentIfcCache(warm, ctx), null);
  fs.rmSync(protoExtra);
});

test("runIncrementalTypecheck expands pure .d.ts barrels per imported symbol without triggering unrelated global fallbacks", async (t) => {
  const { root, webDir, srcDir, tsBuildInfoPath } = makeTsFixtureRepo(t, { isolatedModules: true });
  const protoDist = path.join(root, "packages", "protocol", "dist");
  fs.mkdirSync(protoDist, { recursive: true });
  fs.writeFileSync(
    path.join(webDir, "tsconfig.json"),
    `${JSON.stringify({
      extends: "../../tsconfig.base.json",
      compilerOptions: {
        noEmit: true,
        incremental: true,
        paths: { "@xmatrix/protocol": ["../../packages/protocol/dist/index.d.ts"] },
      },
      include: ["src/**/*.ts"],
    }, null, 2)}\n`,
  );

  const aDts = path.join(protoDist, "a.d.ts");
  const bDts = path.join(protoDist, "b.d.ts");
  const indexDts = path.join(protoDist, "index.d.ts");
  fs.writeFileSync(aDts, "export interface Alpha { a: string }\n");
  fs.writeFileSync(bDts, "export interface Beta { b: number }\n");
  fs.writeFileSync(indexDts, 'export * from "./a.js";\nexport * from "./b.js";\n');

  const bridgePath = path.join(srcDir, "bridge.ts");
  const useAPath = path.join(srcDir, "use-a.ts");
  const useBPath = path.join(srcDir, "use-b.ts");
  const useStarPath = path.join(srcDir, "use-star.ts");
  fs.writeFileSync(
    bridgePath,
    'import type { Alpha } from "@xmatrix/protocol";\ndeclare global { interface Window { __alpha?: Alpha } }\nexport function readAlpha(): Alpha | undefined { return window.__alpha; }\n',
  );
  fs.writeFileSync(useAPath, 'import type { Alpha } from "@xmatrix/protocol";\nexport const aVal: Alpha = { a: "ok" };\n');
  fs.writeFileSync(useBPath, 'import type { Beta } from "@xmatrix/protocol";\nexport const bVal: Beta = { b: 1 };\n');
  fs.writeFileSync(useStarPath, 'import type * as Proto from "@xmatrix/protocol";\nexport const starVal: Proto.Alpha = { a: "ok" };\n');

  let res = await runIncrementalTypecheck({ webDir, tsBuildInfoPath });
  assert.equal(res.ok, true, res.formatted);
  assert.equal(res.stats.mode, "full");

  // 1. Changing b.d.ts must NOT trigger abi-global on bridge.ts or re-check use-a.ts;
  //    only use-b.ts and namespace-importing use-star.ts should be checked.
  fs.writeFileSync(bDts, "export interface Beta { b: number; extra?: string }\n");
  res = await runIncrementalTypecheck({ webDir, tsBuildInfoPath });
  assert.equal(res.ok, true, res.formatted);
  assert.equal(res.stats.mode, "incremental", "unrelated barrel leaf edit must not fall back to full");
  assert.equal(res.stats.checkedCount, 2, "must check only use-b.ts and opaque use-star.ts");

  // 2. Breaking Beta in b.d.ts must still report TS2322 on use-b.ts.
  fs.writeFileSync(bDts, "export interface Beta { b: string }\n");
  res = await runIncrementalTypecheck({ webDir, tsBuildInfoPath });
  assert.equal(res.ok, false);
  assert.match(res.formatted, /use-b\.ts.*TS2322/u);
  fs.writeFileSync(bDts, "export interface Beta { b: number; extra?: string }\n");

  // 3. Removing Beta from index.d.ts must re-check use-b.ts and report TS2305.
  fs.writeFileSync(indexDts, 'export * from "./a.js";\n');
  res = await runIncrementalTypecheck({ webDir, tsBuildInfoPath });
  assert.equal(res.ok, false);
  assert.match(res.formatted, /use-b\.ts.*TS2305/u);
  fs.writeFileSync(indexDts, 'export * from "./a.js";\nexport * from "./b.js";\n');

  // 4. Changing a.d.ts (which global-augmenting bridge.ts actually imports) MUST fail closed to full check.
  fs.writeFileSync(aDts, "export interface Alpha { a: string; v?: number }\n");
  res = await runIncrementalTypecheck({ webDir, tsBuildInfoPath });
  assert.equal(res.ok, true, res.formatted);
  assert.equal(res.stats.mode, "full");
  assert.equal(res.stats.fullReason, "abi-global:src/bridge.ts");
});

test("computeWatchedProtocolDts resolves @xmatrix/core-mbt re-exports in protocol index.d.ts without collapsing to wildcard", async (t) => {
  const { root, webDir } = makeFixtureRepo(t);
  const { default: ts } = await import("typescript");
  const coreDist = path.join(root, "packages", "core-mbt", "dist");
  const protoDist = path.join(root, "packages", "protocol", "dist");
  const srcDir = path.join(webDir, "src", "components", "dashboard");
  fs.mkdirSync(coreDist, { recursive: true });
  fs.mkdirSync(protoDist, { recursive: true });
  fs.mkdirSync(srcDir, { recursive: true });

  fs.writeFileSync(path.join(coreDist, "index.d.ts"), "export declare function coreHelper(): number;\n");
  fs.writeFileSync(path.join(protoDist, "used.d.ts"), "export type UsedPayload = { id: string };\n");
  fs.writeFileSync(path.join(protoDist, "unused.d.ts"), "export type UnusedPayload = { count: number };\n");
  fs.writeFileSync(
    path.join(protoDist, "index.d.ts"),
    'export * from "./used.js";\nexport * from "./unused.js";\nexport { coreHelper } from "@xmatrix/core-mbt";\n',
  );
  const watchedRel = "apps/web/src/components/dashboard/consumer.ts";
  fs.writeFileSync(
    path.join(root, watchedRel),
    'import { coreHelper, type UsedPayload } from "@xmatrix/protocol";\nexport const x: UsedPayload = { id: String(coreHelper()) };\n',
  );

  const watchedProto = computeWatchedProtocolDts(ts, root, [watchedRel]);
  assert.notEqual(watchedProto, "*", "@xmatrix/core-mbt re-export must not collapse watchedProtocolDts to wildcard");
  assert.deepEqual(watchedProto.files, ["packages/protocol/dist/used.d.ts"]);
});
