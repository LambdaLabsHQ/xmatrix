import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import {
  buildCheckToolInvocations,
  collectIfcCoreMbtDtsHashes,
  collectIfcProtocolDtsHashes,
  collectIfcWebSourceHashes,
  computeIfcBaseFingerprint,
  computeIfcInputFingerprint,
  computeWatchedCoreMbtDts,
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
        lib: ["es2022"],
        types: [],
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
  assert.equal(info1.format, "abi-v2");
  const depInfo1 = info1.files["src/dep.ts"];
  assert.equal(typeof depInfo1, "object", "dep.ts must carry a separate .d.ts signature");
  assert.equal(depInfo1.dtsOk, true);
  assert.equal(typeof depInfo1.exportHashes?.greet, "string", "dep.ts must record per-export symbol ABI hashes");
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

  // Case 1a: A adds a brand-new export `extra`; B only imports `{ val }` from A.
  // Symbol-level ABI skips even B (checking only A).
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
  assert.equal(res.stats.checkedCount, 1, "adding unrelated export must only check A");
  assert.equal(res.stats.abiChangedCount, 1);

  // Case 1b: A changes `val`'s exported type; B imports `val` internally only (B.d.ts doesn't expose it).
  // Must check only A and B, stopping before C even under `isolatedModules: true`.
  fs.writeFileSync(aPath, "export const val: number | bigint = 1;\nexport const extra: string = 'new';\n");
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

function makeProtocolTsFixtureRepo(t) {
  const fixture = makeTsFixtureRepo(t, { isolatedModules: true });
  const protoDist = path.join(fixture.root, "packages", "protocol", "dist");
  fs.mkdirSync(protoDist, { recursive: true });
  fs.writeFileSync(
    path.join(fixture.webDir, "tsconfig.json"),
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
  return { ...fixture, protoDist };
}

test("runIncrementalTypecheck expands pure .d.ts barrels per imported symbol without triggering unrelated global fallbacks", async (t) => {
  const { webDir, srcDir, tsBuildInfoPath, protoDist } = makeProtocolTsFixtureRepo(t);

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
  const useOpaqueStarPath = path.join(srcDir, "use-opaque-star.ts");
  fs.writeFileSync(
    bridgePath,
    'import type { Alpha } from "@xmatrix/protocol";\ndeclare global { interface Window { __alpha?: Alpha } var window: Window; }\nexport function readAlpha(): Alpha | undefined { return window.__alpha; }\n',
  );
  fs.writeFileSync(useAPath, 'import type { Alpha } from "@xmatrix/protocol";\nexport const aVal: Alpha = { a: "ok" };\n');
  fs.writeFileSync(useBPath, 'import type { Beta } from "@xmatrix/protocol";\nexport const bVal: Beta = { b: 1 };\n');
  fs.writeFileSync(useStarPath, 'import type * as Proto from "@xmatrix/protocol";\nexport const starVal: Proto.Alpha = { a: "ok" };\n');
  fs.writeFileSync(useOpaqueStarPath, 'import * as Proto from "@xmatrix/protocol";\nexport type AllProto = typeof Proto;\n');

  let res = await runIncrementalTypecheck({ webDir, tsBuildInfoPath });
  assert.equal(res.ok, true, res.formatted);
  assert.equal(res.stats.mode, "full");

  // 1. Changing b.d.ts must NOT trigger abi-global on bridge.ts or re-check use-a.ts or
  //    static namespace consumer use-star.ts (only accesses Proto.Alpha); only use-b.ts
  //    and opaque namespace consumer use-opaque-star.ts should be checked.
  fs.writeFileSync(bDts, "export interface Beta { b: number; extra?: string }\n");
  res = await runIncrementalTypecheck({ webDir, tsBuildInfoPath });
  assert.equal(res.ok, true, res.formatted);
  assert.equal(res.stats.mode, "incremental", "unrelated barrel leaf edit must not fall back to full");
  assert.equal(res.stats.checkedCount, 2, "must check only use-b.ts and opaque use-opaque-star.ts");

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
  assert.equal(typeof watchedProto.symbolHashes?.["packages/protocol/dist/used.d.ts#UsedPayload"], "string");
});

function makeIfcDtsFixture(t, { withCoreMbt = false } = {}) {
  const fixture = makeFixtureRepo(t);
  const srcDir = path.join(fixture.webDir, "src", "components", "dashboard");
  const scriptsDir = path.join(fixture.root, "scripts");
  const protoDist = path.join(fixture.root, "packages", "protocol", "dist");
  const coreDist = path.join(fixture.root, "packages", "core-mbt", "dist");
  fs.mkdirSync(srcDir, { recursive: true });
  fs.mkdirSync(scriptsDir, { recursive: true });
  fs.mkdirSync(protoDist, { recursive: true });
  if (withCoreMbt) fs.mkdirSync(coreDist, { recursive: true });
  fs.writeFileSync(path.join(scriptsDir, "check-unidirectional-ifc.mjs"), "// v1\n");
  fs.writeFileSync(path.join(scriptsDir, "check-history-book-ports.mjs"), "// v1\n");
  return { ...fixture, srcDir, scriptsDir, protoDist, coreDist };
}

function seedScopedIfcCache({ root, webDir, cacheDir, watchedRel, extraFields = {} }) {
  const state = prepareWebCheckCache({ cacheDir, mode: "read-write", repoRoot: root, webDir });
  const baseFp = computeIfcBaseFingerprint({ repoRoot: root, webDir });
  const snapWeb = collectIfcWebSourceHashes({ repoRoot: root, webDir });
  const snapProto = collectIfcProtocolDtsHashes({ repoRoot: root });
  const snapCore = collectIfcCoreMbtDtsHashes({ repoRoot: root });
  writeIfcPassCache(state, computeIfcInputFingerprint({ repoRoot: root, webDir }), "OK: gate passed", {
    baseFingerprint: baseFp,
    protocolDtsHashes: snapProto.hashes,
    coreMbtDtsHashes: snapCore.hashes,
    allWebHashes: snapWeb.hashes,
    watchedHashes: { [watchedRel]: snapWeb.hashes[watchedRel] },
    importRoots: [watchedRel],
    ...extraFields,
  });
  writeWebCheckCacheMeta(state);
  return {
    warm: prepareWebCheckCache({ cacheDir, mode: "read-write", repoRoot: root, webDir }),
    ctx: { root, webDir, baseFp },
  };
}

test("evaluateIfcPassCache hits on JSDoc-only or unrelated export edits inside watched protocol .d.ts and misses on watched symbol edits", async (t) => {
  const { root, webDir, cacheDir, srcDir, protoDist } = makeIfcDtsFixture(t);
  const { default: ts } = await import("typescript");

  const protoDoc = path.join(protoDist, "doc.d.ts");
  const protoIndex = path.join(protoDist, "index.d.ts");
  fs.writeFileSync(
    protoDoc,
    "/** Original JSDoc */\nexport interface WatchedType { id: string; }\nexport interface UnwatchedType { count: number; }\n",
  );
  fs.writeFileSync(protoIndex, 'export * from "./doc.js";\n');

  const watchedFile = path.join(srcDir, "consumer.ts");
  fs.writeFileSync(watchedFile, 'import type { WatchedType } from "@xmatrix/protocol";\nexport const w: WatchedType = { id: "1" };\n');

  const watchedRel = "apps/web/src/components/dashboard/consumer.ts";
  const watchedProto = computeWatchedProtocolDts(ts, root, [watchedRel]);
  const { warm, ctx } = seedScopedIfcCache({
    root,
    webDir,
    cacheDir,
    watchedRel,
    extraFields: { watchedProtocolDts: watchedProto },
  });

  // 1. JSDoc-only edit inside watched doc.d.ts hits scoped cache.
  fs.writeFileSync(
    protoDoc,
    "/** Rewritten JSDoc */\nexport interface WatchedType { id: string; }\nexport interface UnwatchedType { count: number; }\n",
  );
  assert.equal((await evalCurrentIfcCache(warm, ctx))?.hitKind, "scoped");

  // 2. Editing an unwatched export or adding a brand-new export inside watched doc.d.ts hits scoped cache.
  fs.writeFileSync(
    protoDoc,
    "/** Rewritten JSDoc */\nexport interface WatchedType { id: string; }\nexport interface UnwatchedType { count: string; }\nexport declare function brandNewHelper(): void;\n",
  );
  assert.equal((await evalCurrentIfcCache(warm, ctx))?.hitKind, "scoped");

  // 3. Editing the watched export inside doc.d.ts misses fail-closed.
  fs.writeFileSync(
    protoDoc,
    "export interface WatchedType { id: number; }\nexport interface UnwatchedType { count: number; }\n",
  );
  assert.equal(await evalCurrentIfcCache(warm, ctx), null);

  // 4. Adding an IFC marker even on an unwatched export inside doc.d.ts misses fail-closed.
  fs.writeFileSync(
    protoDoc,
    "export interface WatchedType { id: string; }\nexport interface UnwatchedType { snap: HistorySnapshot; }\n",
  );
  assert.equal(await evalCurrentIfcCache(warm, ctx), null);
});

test("runIncrementalTypecheck slices .d.ts ABI per exported symbol, ignores JSDoc-only edits, and fails closed", async (t) => {
  const { webDir, srcDir, tsBuildInfoPath, protoDist } = makeProtocolTsFixtureRepo(t);

  const protoMod = path.join(protoDist, "doc.d.ts");
  const protoIndex = path.join(protoDist, "index.d.ts");
  const writeDocDts = ({
    jsdoc = "/** Original JSDoc for Alpha */",
    alphaFields = "a: string;",
    routePrefix = "/api/",
    mergedSecond = "string",
  } = {}) => {
    fs.writeFileSync(
      protoMod,
      `${[
        jsdoc,
        `export interface DocAlpha { ${alphaFields} }`,
        "export interface DocBeta { b: number; }",
        `export type DocRoute = \`${routePrefix}\${string}\`;`,
        "export interface MergedBox { first: number; }",
        `export interface MergedBox { second: ${mergedSecond}; }`,
      ].join("\n")}\n`,
    );
  };
  writeDocDts();
  fs.writeFileSync(
    protoIndex,
    'export { DocAlpha as RenamedAlpha, DocBeta, DocRoute, MergedBox } from "./doc.js";\n',
  );

  const midPath = path.join(srcDir, "mid.ts");
  const leafAPath = path.join(srcDir, "leaf-a.ts");
  const leafBPath = path.join(srcDir, "leaf-b.ts");
  const leafRoutePath = path.join(srcDir, "leaf-route.ts");
  const leafMergedPath = path.join(srcDir, "leaf-merged.ts");
  const leafStarPath = path.join(srcDir, "leaf-star.ts");
  const leafOpaqueStarPath = path.join(srcDir, "leaf-opaque-star.ts");
  const midBase = [
    'import type { RenamedAlpha, DocBeta } from "@xmatrix/protocol";',
    "export function useAlpha(x: RenamedAlpha): string { return x.a; }",
    "export function useBeta(y: DocBeta): number { return y.b; }",
  ];
  fs.writeFileSync(midPath, `${midBase.join("\n")}\n`);
  fs.writeFileSync(leafAPath, 'import { useAlpha } from "./mid";\nexport const rA: string = useAlpha({ a: "ok" });\n');
  fs.writeFileSync(leafBPath, 'import { useBeta } from "./mid";\nexport const rB: number = useBeta({ b: 1 });\n');
  fs.writeFileSync(leafRoutePath, 'import type { DocRoute } from "@xmatrix/protocol";\nexport const route: DocRoute = "/api/v1";\n');
  fs.writeFileSync(leafMergedPath, 'import type { MergedBox } from "@xmatrix/protocol";\nexport const mb: MergedBox = { first: 1, second: "s" };\n');
  fs.writeFileSync(leafStarPath, 'import * as Mid from "./mid";\nexport const starB: number = Mid.useBeta({ b: 2 });\n');
  fs.writeFileSync(leafOpaqueStarPath, 'import * as Mid from "./mid";\nexport const opaqueKeys: string[] = Object.keys(Mid);\n');

  let res = await runIncrementalTypecheck({ webDir, tsBuildInfoPath });
  assert.equal(res.ok, true, res.formatted);
  assert.equal(res.stats.mode, "full");

  // 1. JSDoc-only edit in doc.d.ts must recheck 0 web files.
  writeDocDts({ jsdoc: "/** Updated JSDoc comment with zero type change */" });
  res = await runIncrementalTypecheck({ webDir, tsBuildInfoPath });
  assert.equal(res.ok, true, res.formatted);
  assert.equal(res.stats.mode, "incremental");
  assert.equal(res.stats.checkedCount, 0, "JSDoc-only .d.ts edit must check 0 downstream files");
  assert.equal(res.stats.abiChangedCount, 0);

  // 2. Editing DocAlpha propagates ONLY through mid.ts#useAlpha -> leaf-a.ts (plus opaque
  //    leaf-opaque-star.ts), NOT static namespace consumer leaf-star.ts (uses only Mid.useBeta),
  //    leaf-b.ts, leaf-route.ts, or leaf-merged.ts.
  writeDocDts({ jsdoc: "/** Updated JSDoc comment with zero type change */", alphaFields: "a: string; tag?: string;" });
  res = await runIncrementalTypecheck({ webDir, tsBuildInfoPath });
  assert.equal(res.ok, true, res.formatted);
  assert.equal(res.stats.mode, "incremental");
  assert.equal(res.stats.checkedCount, 3, "must check only mid.ts, leaf-a.ts, and opaque leaf-opaque-star.ts");

  // 3. Breaking DocAlpha catches TS2322 in leaf-a.ts across the renamed barrel alias.
  writeDocDts({ alphaFields: "a: number;" });
  res = await runIncrementalTypecheck({ webDir, tsBuildInfoPath });
  assert.equal(res.ok, false);
  assert.match(res.formatted, /mid\.ts|leaf-a\.ts/u);

  // 4. Breaking template literal type DocRoute catches TS2322 in leaf-route.ts.
  writeDocDts({ alphaFields: "a: string; tag?: string;", routePrefix: "/v2/" });
  res = await runIncrementalTypecheck({ webDir, tsBuildInfoPath });
  assert.equal(res.ok, false);
  assert.match(res.formatted, /leaf-route\.ts.*TS2322/u);

  // 5. Breaking the second declaration-merged MergedBox block catches TS2322 in leaf-merged.ts.
  writeDocDts({ alphaFields: "a: string; tag?: string;", mergedSecond: "boolean" });
  res = await runIncrementalTypecheck({ webDir, tsBuildInfoPath });
  assert.equal(res.ok, false);
  assert.match(res.formatted, /leaf-merged\.ts.*TS2322/u);

  // 6. Adding an export to mid.ts re-checks mid.ts and opaque leaf-opaque-star.ts, skipping static
  //    namespace leaf-star.ts and named importers leaf-a/leaf-b; breaking Mid.useBeta still fails leaf-star.ts.
  writeDocDts({ alphaFields: "a: string; tag?: string;" });
  fs.writeFileSync(midPath, `${[...midBase, "export const addedValue = 42;"].join("\n")}\n`);
  res = await runIncrementalTypecheck({ webDir, tsBuildInfoPath });
  assert.equal(res.ok, true, res.formatted);
  assert.equal(res.stats.checkedCount, 2, "adding export must check only mid.ts and opaque leaf-opaque-star.ts");

  fs.writeFileSync(
    midPath,
    `${[
      'import type { RenamedAlpha, DocBeta } from "@xmatrix/protocol";',
      "export function useAlpha(x: RenamedAlpha): string { return x.a; }",
      "export function useBeta(y: DocBeta): string { return String(y.b); }",
      "export const addedValue = 42;",
    ].join("\n")}\n`,
  );
  res = await runIncrementalTypecheck({ webDir, tsBuildInfoPath });
  assert.equal(res.ok, false);
  assert.match(res.formatted, /leaf-star\.ts.*TS2322/u, "breaking statically accessed Mid.useBeta must fail leaf-star.ts");
  fs.writeFileSync(midPath, `${[...midBase, "export const addedValue = 42;"].join("\n")}\n`);

  // 7. A non-barrel .d.ts with `export * from "./sub.js"` and `app:///` in a JSDoc comment still slices per symbol.
  const subDts = path.join(protoDist, "sub.d.ts");
  const mixedDts = path.join(protoDist, "mixed.d.ts");
  fs.writeFileSync(subDts, "export interface SubOne { x: number; }\nexport interface SubTwo { y: string; }\n");
  fs.writeFileSync(
    mixedDts,
    '/** Source map URL under `app:///` stays comment-only */\nexport * from "./sub.js";\nexport type LocalMixed = boolean;\n',
  );
  fs.writeFileSync(
    protoIndex,
    'export { DocAlpha as RenamedAlpha, DocBeta, DocRoute, MergedBox } from "./doc.js";\nexport * from "./mixed.js";\n',
  );
  const useSubOnePath = path.join(srcDir, "use-sub-one.ts");
  const useLocalMixedPath = path.join(srcDir, "use-local-mixed.ts");
  fs.writeFileSync(useSubOnePath, 'import type { SubOne } from "@xmatrix/protocol";\nexport const s1: SubOne = { x: 1 };\n');
  fs.writeFileSync(useLocalMixedPath, 'import type { LocalMixed } from "@xmatrix/protocol";\nexport const lm: LocalMixed = true;\n');
  res = await runIncrementalTypecheck({ webDir, tsBuildInfoPath });
  assert.equal(res.ok, true, res.formatted);

  fs.writeFileSync(subDts, "export interface SubOne { x: number; }\nexport interface SubTwo { y: number; }\n");
  res = await runIncrementalTypecheck({ webDir, tsBuildInfoPath });
  assert.equal(res.ok, true, res.formatted);
  assert.equal(res.stats.checkedCount, 0, "unrelated export* leaf edit must check 0 web files");

  fs.writeFileSync(subDts, "export interface SubOne { x: string; }\nexport interface SubTwo { y: number; }\n");
  res = await runIncrementalTypecheck({ webDir, tsBuildInfoPath });
  assert.equal(res.ok, false);
  assert.match(res.formatted, /use-sub-one\.ts.*TS2322/u);
});

test("canonical package.json fingerprinting ignores generated #imports and scripts while failing closed on config or non-generated imports", async (t) => {
  const { root, webDir, cacheDir } = makeFixtureRepo(t);
  const pkgPath = path.join(webDir, "package.json");
  const scriptsGenDir = path.join(root, "scripts", "generated");
  fs.mkdirSync(scriptsGenDir, { recursive: true });
  fs.writeFileSync(path.join(scriptsGenDir, "scripts_bundle.js"), "// v1\n");

  const configFp1 = computeWebCheckConfigFingerprint({ repoRoot: root, webDir });
  const ifcBaseFp1 = computeIfcBaseFingerprint({ repoRoot: root, webDir });

  // Adding pure ./src/generated/ #mbt/* imports and editing scripts preserves both fingerprints.
  fs.writeFileSync(
    pkgPath,
    `${JSON.stringify({
      name: "@xmatrix/web",
      imports: {
        "#mbt/site_content_models": {
          types: "./src/generated/web_bundle.d.ts",
          default: "./src/generated/web_bundle.js",
        },
      },
      scripts: { lint: "eslint src", extra: "node scripts/extra.mjs" },
    }, null, 2)}\n`,
  );
  assert.equal(computeWebCheckConfigFingerprint({ repoRoot: root, webDir }), configFp1);
  assert.equal(computeIfcBaseFingerprint({ repoRoot: root, webDir }), ifcBaseFp1);

  // Adding a non-generated #import target invalidates IFC base fingerprint fail-closed.
  fs.writeFileSync(
    pkgPath,
    `${JSON.stringify({
      name: "@xmatrix/web",
      imports: {
        "#mbt/site_content_models": {
          types: "./src/generated/web_bundle.d.ts",
          default: "./src/generated/web_bundle.js",
        },
        "#impure": "./src/lib/impure.ts",
      },
    }, null, 2)}\n`,
  );
  assert.equal(computeWebCheckConfigFingerprint({ repoRoot: root, webDir }), configFp1);
  assert.notEqual(computeIfcBaseFingerprint({ repoRoot: root, webDir }), ifcBaseFp1);

  // Traversal inside ./src/generated/../lib/ also fails closed for IFC.
  fs.writeFileSync(
    pkgPath,
    `${JSON.stringify({
      name: "@xmatrix/web",
      imports: { "#escape": "./src/generated/../lib/impure.ts" },
    }, null, 2)}\n`,
  );
  assert.notEqual(computeIfcBaseFingerprint({ repoRoot: root, webDir }), ifcBaseFp1);

  // Editing package.json config fields (`type`, `dependencies`, or malformed JSON) fails closed.
  fs.writeFileSync(pkgPath, `${JSON.stringify({ name: "@xmatrix/web", type: "module" })}\n`);
  assert.notEqual(computeWebCheckConfigFingerprint({ repoRoot: root, webDir }), configFp1);

  fs.writeFileSync(pkgPath, "{invalid-json");
  assert.notEqual(computeWebCheckConfigFingerprint({ repoRoot: root, webDir }), configFp1);
  assert.notEqual(computeIfcBaseFingerprint({ repoRoot: root, webDir }), ifcBaseFp1);

  // Editing scripts/generated/scripts_bundle.js invalidates IFC base fingerprint fail-closed.
  fs.writeFileSync(pkgPath, '{"name":"@xmatrix/web"}\n');
  const ifcBeforeBundle = computeIfcBaseFingerprint({ repoRoot: root, webDir });
  fs.writeFileSync(path.join(scriptsGenDir, "scripts_bundle.js"), "// v2\n");
  assert.notEqual(computeIfcBaseFingerprint({ repoRoot: root, webDir }), ifcBeforeBundle);

  // Importing a generated #mbt/* specifier in a changed non-watched file hits scoped IFC cache,
  // while importing an unknown/non-generated # specifier misses fail-closed.
  const srcDir = path.join(webDir, "src", "components", "dashboard");
  fs.mkdirSync(srcDir, { recursive: true });
  const watchedFile = path.join(srcDir, "watched.ts");
  const leafFile = path.join(srcDir, "leaf.ts");
  fs.writeFileSync(watchedFile, "export const w = 1;\n");
  fs.writeFileSync(leafFile, "export const l = 1;\n");
  fs.writeFileSync(
    pkgPath,
    `${JSON.stringify({
      name: "@xmatrix/web",
      imports: {
        "#mbt/site_content_models": {
          types: "./src/generated/web_bundle.d.ts",
          default: "./src/generated/web_bundle.js",
        },
      },
    })}\n`,
  );
  const state = prepareWebCheckCache({ cacheDir, mode: "read-write", repoRoot: root, webDir });
  const baseFp = computeIfcBaseFingerprint({ repoRoot: root, webDir });
  const snap = collectIfcWebSourceHashes({ repoRoot: root, webDir });
  writeIfcPassCache(state, computeIfcInputFingerprint({ repoRoot: root, webDir }), "OK: gate passed", {
    baseFingerprint: baseFp,
    allWebHashes: snap.hashes,
    watchedHashes: { "apps/web/src/components/dashboard/watched.ts": snap.hashes["apps/web/src/components/dashboard/watched.ts"] },
  });
  writeWebCheckCacheMeta(state);
  const warm = prepareWebCheckCache({ cacheDir, mode: "read-write", repoRoot: root, webDir });

  fs.writeFileSync(leafFile, 'import { fn } from "#mbt/site_content_models";\nexport const l = fn;\n');
  assert.equal((await evalCurrentIfcCache(warm, { root, webDir, baseFp }))?.hitKind, "scoped");

  fs.writeFileSync(leafFile, 'import { fn } from "#unknown/spec";\nexport const l = fn;\n');
  assert.equal(await evalCurrentIfcCache(warm, { root, webDir, baseFp }), null);
});

test("runIncrementalTypecheck uses 0-change pre-program fast-path and bypasses it on any file or package.json#imports change", async (t) => {
  const { webDir, srcDir, tsBuildInfoPath, protoDist } = makeProtocolTsFixtureRepo(t);
  const aPath = path.join(srcDir, "a.ts");
  const protoA = path.join(protoDist, "index.d.ts");
  fs.writeFileSync(protoA, "export type ProtoVal = number;\n");
  fs.writeFileSync(aPath, 'import type { ProtoVal } from "@xmatrix/protocol";\nexport const v: ProtoVal = 1;\n');

  const cold = await runIncrementalTypecheck({ webDir, tsBuildInfoPath });
  assert.equal(cold.ok, true, cold.formatted);
  assert.equal(cold.stats.mode, "full");

  // Unchanged second run hits pre-program fast-path.
  const fast = await runIncrementalTypecheck({ webDir, tsBuildInfoPath });
  assert.equal(fast.ok, true, fast.formatted);
  assert.equal(fast.stats.mode, "incremental");
  assert.equal(fast.stats.checkedCount, 0);
  assert.equal(fast.stats.fastPath, true);

  // Adding a new TS file bypasses fast-path and catches errors in it.
  const badPath = path.join(srcDir, "bad.ts");
  fs.writeFileSync(badPath, 'export const broken: number = "oops";\n');
  const addedErr = await runIncrementalTypecheck({ webDir, tsBuildInfoPath });
  assert.equal(addedErr.ok, false);
  assert.match(addedErr.formatted, /bad\.ts.*TS2322/u);
  fs.rmSync(badPath);

  // Editing package.json#imports bypasses fast-path cleanly.
  const pkgPath = path.join(webDir, "package.json");
  fs.writeFileSync(
    pkgPath,
    JSON.stringify({ name: "@xmatrix/web", imports: { "#mbt/new": "./src/generated/web_bundle.js" } }),
  );
  const afterImports = await runIncrementalTypecheck({ webDir, tsBuildInfoPath });
  assert.equal(afterImports.ok, true, afterImports.formatted);
  assert.equal(afterImports.stats.fastPath, undefined);

  // Next unchanged run hits fast-path again.
  const fastAgain = await runIncrementalTypecheck({ webDir, tsBuildInfoPath });
  assert.equal(fastAgain.ok, true, fastAgain.formatted);
  assert.equal(fastAgain.stats.fastPath, true);
});

test("evaluateIfcPassCache scopes packages/core-mbt/dist changes per watched symbol fail-closed", async (t) => {
  const { root, webDir, cacheDir, srcDir, coreDist, protoDist } = makeIfcDtsFixture(t, { withCoreMbt: true });
  const { default: ts } = await import("typescript");

  const coreUsed = path.join(coreDist, "used.d.ts");
  const coreUnused = path.join(coreDist, "unused.d.ts");
  const coreIndex = path.join(coreDist, "index.d.ts");
  fs.writeFileSync(coreUsed, "/** JSDoc */\nexport declare function usedCore(): number;\nexport declare function otherCore(): string;\n");
  fs.writeFileSync(coreUnused, "export declare function dormantCore(): boolean;\n");
  fs.writeFileSync(coreIndex, 'export * from "./used.js";\nexport * from "./unused.js";\n');
  fs.writeFileSync(path.join(protoDist, "index.d.ts"), 'export { usedCore } from "@xmatrix/core-mbt";\n');

  const watchedFile = path.join(srcDir, "consumer.ts");
  const watchedRel = "apps/web/src/components/dashboard/consumer.ts";
  fs.writeFileSync(watchedFile, 'import { usedCore } from "@xmatrix/protocol";\nexport const n: number = usedCore();\n');

  const watchedProto = computeWatchedProtocolDts(ts, root, [watchedRel]);
  const watchedCore = computeWatchedCoreMbtDts(ts, root, [watchedRel]);
  assert.deepEqual(watchedCore.files, ["packages/core-mbt/dist/used.d.ts"]);
  assert.equal(typeof watchedCore.symbolHashes?.["packages/core-mbt/dist/used.d.ts#usedCore"], "string");

  const { warm, ctx } = seedScopedIfcCache({
    root,
    webDir,
    cacheDir,
    watchedRel,
    extraFields: { watchedProtocolDts: watchedProto, watchedCoreMbtDts: watchedCore },
  });

  // 1. Editing an unrelated core-mbt `.d.ts` file hits scoped IFC cache.
  fs.writeFileSync(coreUnused, "export declare function dormantCore(): number;\n");
  assert.equal((await evalCurrentIfcCache(warm, ctx))?.hitKind, "scoped");

  // 2. Editing JSDoc or an unwatched export inside watched core-mbt `.d.ts` hits scoped cache.
  fs.writeFileSync(coreUsed, "/** Updated JSDoc */\nexport declare function usedCore(): number;\nexport declare function otherCore(): number;\n");
  assert.equal((await evalCurrentIfcCache(warm, ctx))?.hitKind, "scoped");

  // 3. Editing the watched core-mbt export misses fail-closed.
  fs.writeFileSync(coreUsed, "export declare function usedCore(): string;\nexport declare function otherCore(): string;\n");
  assert.equal(await evalCurrentIfcCache(warm, ctx), null);

  // 4. Adding an IFC marker inside an unwatched core-mbt `.d.ts` misses fail-closed.
  fs.writeFileSync(coreUsed, "/** JSDoc */\nexport declare function usedCore(): number;\nexport declare function otherCore(): string;\n");
  fs.writeFileSync(coreUnused, "export type Leak = HistorySnapshot;\n");
  assert.equal(await evalCurrentIfcCache(warm, ctx), null);
});

test("runIncrementalTypecheck shares its ts.Program via onProgramReady on build/error runs and skips it on 0-change fast-path", async (t) => {
  const { webDir, srcDir, tsBuildInfoPath } = makeTsFixtureRepo(t, { isolatedModules: true });
  const aPath = path.join(srcDir, "a.ts");
  fs.writeFileSync(aPath, "export const x: number = 1;\n");

  let receivedPrograms = [];
  const cold = await runIncrementalTypecheck({
    webDir,
    tsBuildInfoPath,
    onProgramReady: (program) => {
      receivedPrograms.push(program);
    },
  });
  assert.equal(cold.ok, true, cold.formatted);
  assert.equal(receivedPrograms.length, 1);
  assert.equal(typeof receivedPrograms[0]?.getTypeChecker, "function");

  // 0-change fast-path avoids ts.createProgram and does not fire onProgramReady.
  receivedPrograms = [];
  const fast = await runIncrementalTypecheck({
    webDir,
    tsBuildInfoPath,
    onProgramReady: (program) => {
      receivedPrograms.push(program);
    },
  });
  assert.equal(fast.ok, true, fast.formatted);
  assert.equal(fast.stats.fastPath, true);
  assert.equal(receivedPrograms.length, 0);

  // Even when typecheck fails, onProgramReady still receives the built program so IFC still runs.
  fs.writeFileSync(aPath, 'export const x: number = "broken";\n');
  receivedPrograms = [];
  const failed = await runIncrementalTypecheck({
    webDir,
    tsBuildInfoPath,
    onProgramReady: (program) => {
      receivedPrograms.push(program);
    },
  });
  assert.equal(failed.ok, false);
  assert.equal(receivedPrograms.length, 1);
});
