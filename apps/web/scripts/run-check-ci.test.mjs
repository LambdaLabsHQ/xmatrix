import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import {
  buildCheckToolInvocations,
  computeIfcInputFingerprint,
  computeWebCheckConfigFingerprint,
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
  assert.deepEqual(enabled.ifc, disabled.ifc);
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

test("runIncrementalTypecheck records .d.ts signatures in memory, skips virtual disk writes, and keeps tsc --noEmit parity", async (t) => {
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
        declarationMap: true,
        sourceMap: true,
      },
    }, null, 2)}\n`,
  );
  fs.writeFileSync(
    path.join(webDir, "tsconfig.json"),
    `${JSON.stringify({
      extends: "../../tsconfig.base.json",
      compilerOptions: {
        noEmit: true,
        incremental: true,
      },
      include: ["src/**/*.ts"],
    }, null, 2)}\n`,
  );
  const depPath = path.join(srcDir, "dep.ts");
  const consumerPath = path.join(srcDir, "consumer.ts");
  fs.writeFileSync(depPath, "export function greet(name: string): string { return `hi ${name}`; }\n");
  fs.writeFileSync(consumerPath, 'import { greet } from "./dep";\nexport const msg: string = greet("world");\n');

  const tsBuildInfoPath = path.join(cacheDir, "tsconfig.tsbuildinfo");

  // 1. Cold run succeeds, writes only tsbuildinfo, clears affectedFilesPendingEmit, and creates no virtual dts dir.
  const cold = await runIncrementalTypecheck({ webDir, tsBuildInfoPath });
  assert.equal(cold.ok, true, cold.formatted);
  assert.equal(fs.existsSync(tsBuildInfoPath), true);
  assert.equal(fs.existsSync(path.join(webDir, ".xmatrix-web-check-virtual-dts")), false);

  const info1 = JSON.parse(fs.readFileSync(tsBuildInfoPath, "utf8"));
  assert.equal(info1.affectedFilesPendingEmit, undefined, "in-memory emitDeclarationOnly must clear pending emits");
  const depIdx = info1.fileNames.findIndex((name) => name.endsWith("src/dep.ts"));
  assert.ok(depIdx >= 0);
  const depInfo1 = info1.fileInfos[depIdx];
  assert.equal(typeof depInfo1, "object", "dep.ts must carry a separate .d.ts signature");
  assert.ok(depInfo1.signature && depInfo1.signature !== depInfo1.version);

  // 2. Implementation-only edit changes dep.ts version while preserving its .d.ts signature.
  fs.writeFileSync(depPath, "export function greet(name: string): string { const prefix = 'hello'; return `${prefix} ${name}`; }\n");
  const warmBody = await runIncrementalTypecheck({ webDir, tsBuildInfoPath });
  assert.equal(warmBody.ok, true, warmBody.formatted);
  const info2 = JSON.parse(fs.readFileSync(tsBuildInfoPath, "utf8"));
  const depInfo2 = info2.fileInfos[info2.fileNames.findIndex((name) => name.endsWith("src/dep.ts"))];
  assert.notEqual(depInfo2.version, depInfo1.version);
  assert.equal(depInfo2.signature, depInfo1.signature, "implementation-only edit must keep identical .d.ts signature");

  // 3. Exported signature break fails consumer typecheck and does not overwrite tsbuildinfo.
  const buildInfoBeforeError = fs.readFileSync(tsBuildInfoPath, "utf8");
  fs.writeFileSync(depPath, "export function greet(name: number): string { return String(name); }\n");
  const broken = await runIncrementalTypecheck({ webDir, tsBuildInfoPath });
  assert.equal(broken.ok, false);
  assert.match(broken.formatted, /consumer\.ts.*TS2345/u);
  assert.equal(fs.readFileSync(tsBuildInfoPath, "utf8"), buildInfoBeforeError, "failed check must not mutate tsbuildinfo");

  // 4. Unexported return type (TS4023 under declaration emit) stays green for tsc --noEmit parity.
  fs.writeFileSync(
    depPath,
    "interface PrivateBox { n: number }\nexport function greet(name: string): string { return name; }\nexport function leaky() { return { n: 1 } as PrivateBox; }\n",
  );
  const leaky = await runIncrementalTypecheck({ webDir, tsBuildInfoPath });
  assert.equal(leaky.ok, true, leaky.formatted);
  assert.equal(fs.existsSync(path.join(webDir, ".xmatrix-web-check-virtual-dts")), false);
});
