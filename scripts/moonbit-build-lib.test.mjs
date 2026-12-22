import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";

import {
  checkMoonBitOutput,
  countMoonBitSourceFiles,
  hashMoonBitRootInputs,
  loadMoonBitPassCache,
  moonBitTypeToTs,
  normalizeGeneratedSourceMap,
  parseMbtiDeclarations,
  readOptionalUtf8,
  resolveMoonBitCacheConfig,
  runWithConcurrency,
  saveMoonBitPassCache,
  synthesizeRichMoonBitDts,
  writeFileAtomically,
} from "./moonbit-build-lib.mjs";

test("synthesizes strict TypeScript interfaces, enums, FixedArray, tuples, and optional fields from .mbti", () => {
  const mbti = `// Generated using \`moon info\`, DON'T EDIT IT
package "xmatrix/protocol_mbt/preview"

// Values
pub fn build_segments(String, FixedArray[PreviewItem], Int?) -> (PreviewSummary, FixedArray[PreviewItem])

// Types and methods
pub(all) struct PreviewItem {
  mark : String
  text : String
  hint : String?
}

pub(all) struct PreviewSummary {
  total : Int32
  truncated : Bool
}

pub(all) enum ParseState {
  Empty
  Line(String)
  Fence(char~ : String, len~ : Int)
}
`;
  const parsed = parseMbtiDeclarations(mbti);
  assert.equal(parsed.structs.size, 2);
  assert.equal(parsed.enums.size, 1);
  assert.equal(parsed.functions.has("build_segments"), true);
  assert.equal(
    moonBitTypeToTs("FixedArray[PreviewItem]", new Set(["PreviewItem"]), { isReturn: false }),
    "readonly PreviewItem[]",
  );

  const rawDts = [
    'import type * as MoonBit from "./moonbit.d.ts";',
    "",
    "export function buildSegments(source: MoonBit.String, items: MoonBit.FixedArray<any>, limit: any): any;",
    "",
  ].join("\n");

  const exportMappings = new Map([
    ["buildSegments", { mbtName: "build_segments", paramNames: ["source", "items", "limit"] }],
  ]);

  const rich = synthesizeRichMoonBitDts({ rawDts, mbtiText: mbti, exportMappings });
  assert.match(rich, /export interface PreviewItem \{\n  readonly mark: string;\n  readonly text: string;\n  readonly hint\?: string \| undefined;\n\}/u);
  assert.match(rich, /export type ParseState =\n  \| \/\* Empty \*\/ \{ readonly \$tag: 0 \}\n  \| \/\* Line \*\/ \{ readonly \$tag: 1; readonly _0: string \}\n  \| \/\* Fence \*\/ \{ readonly \$tag: 2; readonly _0: string; readonly _1: number \};/u);
  assert.match(
    rich,
    /export function buildSegments\(source: string, items: readonly PreviewItem\[\], limit: number \| undefined\): \{ readonly _0: PreviewSummary; readonly _1: PreviewItem\[\] \};/u,
  );
});

test("normalizes MoonBit Source Map v3 paths to relative POSIX and shifts mappings for banner lines", () => {
  const rawMap = JSON.stringify({
    version: 3,
    sources: ["/workspace/repo/packages/protocol/mbt/preview/preview.mbt"],
    sourcesContent: ["pub fn f() -> Int { 1 }\n"],
    names: [],
    mappings: "AAAA,SAASA",
  });
  const norm = JSON.parse(
    normalizeGeneratedSourceMap(rawMap, {
      buildPkgDir: "/workspace/repo/packages/protocol/mbt/preview",
      dstJsPath: path.posix.normalize("/workspace/repo/packages/protocol/src/generated/preview.js"),
      prependLineCount: 1,
    }),
  );
  assert.equal(norm.file, "preview.js");
  assert.deepEqual(norm.sources, ["../../mbt/preview/preview.mbt"]);
  assert.equal(norm.mappings, ";AAAA,SAASA");
});

test("readOptionalUtf8 and writeFileAtomically handle missing files and replace contents without leftover temps", () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "moonbit-build-lib-test-"));
  try {
    const target = path.join(tmpDir, "nested", "pkg.generated.mbti");
    assert.equal(readOptionalUtf8(target), null);

    writeFileAtomically(target, "first\n");
    assert.equal(readOptionalUtf8(target), "first\n");

    writeFileAtomically(target, "second\n");
    assert.equal(readOptionalUtf8(target), "second\n");

    assert.deepEqual(fs.readdirSync(path.dirname(target)), ["pkg.generated.mbti"]);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("resolveMoonBitCacheConfig honors env disable, modes, and home expansion", () => {
  assert.deepEqual(resolveMoonBitCacheConfig({}), {
    enabled: false,
    cacheFile: null,
    canRead: false,
    canWrite: false,
  });
  assert.deepEqual(
    resolveMoonBitCacheConfig({ XMATRIX_TEST_CONTENT_CACHE_DIR: "/tmp/c", XMATRIX_TEST_CONTENT_CACHE: "0" }),
    { enabled: false, cacheFile: null, canRead: false, canWrite: false },
  );
  assert.deepEqual(
    resolveMoonBitCacheConfig({ XMATRIX_TEST_CONTENT_CACHE_DIR: "/tmp/c", XMATRIX_TEST_CONTENT_CACHE_MODE: "off" }),
    { enabled: false, cacheFile: null, canRead: false, canWrite: false },
  );
  const rw = resolveMoonBitCacheConfig({ XMATRIX_TEST_CONTENT_CACHE_DIR: "~/cache-root" });
  assert.equal(rw.enabled, true);
  assert.equal(rw.canRead, true);
  assert.equal(rw.canWrite, true);
  assert.equal(rw.cacheFile, path.join(os.homedir(), "cache-root", "moonbit-verify.json"));

  const wo = resolveMoonBitCacheConfig({
    XMATRIX_TEST_CONTENT_CACHE_DIR: "/tmp/c",
    XMATRIX_TEST_CONTENT_CACHE_MODE: "write-only",
  });
  assert.equal(wo.canRead, false);
  assert.equal(wo.canWrite, true);

  const ro = resolveMoonBitCacheConfig({
    XMATRIX_TEST_CONTENT_CACHE_DIR: "/tmp/c",
    XMATRIX_TEST_CONTENT_CACHE_MODE: "read-only",
  });
  assert.equal(ro.canRead, true);
  assert.equal(ro.canWrite, false);
});

test("hashMoonBitRootInputs invalidates on source, generated, script, or toolchain edits and fails closed", () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "moonbit-hash-test-"));
  try {
    const mbtDir = path.join(tmpDir, "packages", "demo", "mbt");
    const genDir = path.join(tmpDir, "packages", "demo", "src", "generated");
    const extraScript = path.join(tmpDir, "scripts", "helper.mjs");
    fs.mkdirSync(path.join(mbtDir, "sub"), { recursive: true });
    fs.mkdirSync(path.join(mbtDir, "_build", "js"), { recursive: true });
    fs.mkdirSync(genDir, { recursive: true });
    fs.mkdirSync(path.dirname(extraScript), { recursive: true });

    fs.writeFileSync(path.join(mbtDir, "moon.mod"), 'name = "xmatrix/demo"\nversion = "0.1.0"\n', "utf8");
    fs.writeFileSync(path.join(mbtDir, "sub", "a.mbt"), "pub fn f() -> Int { 1 }\n", "utf8");
    fs.writeFileSync(path.join(mbtDir, "_build", "js", "temp.js"), "ignored\n", "utf8");
    fs.writeFileSync(path.join(genDir, "sub.js"), "export function f() { return 1; }\n", "utf8");
    fs.writeFileSync(extraScript, "export const v = 1;\n", "utf8");

    const rootSpec = { id: "packages/demo", mbtDir, generatedDir: genDir, requiresZ3: false };
    const opts = {
      moonVersion: "moon 0.1.20261207",
      extraFiles: ["scripts/helper.mjs"],
      runtimeIdentity: "linux:x64:v22.0.0",
    };

    const h1 = hashMoonBitRootInputs(tmpDir, rootSpec, opts);
    assert.match(h1, /^[0-9a-f]{64}$/u);
    assert.equal(countMoonBitSourceFiles(mbtDir), 1);

    // Build output churn under _build/ does not change hash.
    fs.writeFileSync(path.join(mbtDir, "_build", "js", "temp.js"), "changed build artifact\n", "utf8");
    assert.equal(hashMoonBitRootInputs(tmpDir, rootSpec, opts), h1);

    // Source edit, generated edit, extra script edit, and moon version edit all invalidate.
    fs.writeFileSync(path.join(mbtDir, "sub", "a.mbt"), "pub fn f() -> Int { 2 }\n", "utf8");
    const hSrc = hashMoonBitRootInputs(tmpDir, rootSpec, opts);
    assert.notEqual(hSrc, h1);

    fs.writeFileSync(path.join(genDir, "sub.js"), "export function f() { return 2; }\n", "utf8");
    assert.notEqual(hashMoonBitRootInputs(tmpDir, rootSpec, opts), hSrc);

    assert.notEqual(
      hashMoonBitRootInputs(tmpDir, rootSpec, { ...opts, moonVersion: "moon 0.1.20261208" }),
      hashMoonBitRootInputs(tmpDir, rootSpec, opts),
    );

    // Fail-closed: missing moon version, missing Z3 when required, missing extraFile, or moon.mod deps.
    assert.equal(hashMoonBitRootInputs(tmpDir, rootSpec, { ...opts, moonVersion: "" }), null);
    assert.equal(
      hashMoonBitRootInputs(tmpDir, { ...rootSpec, requiresZ3: true }, { ...opts, z3Version: "" }),
      null,
    );
    assert.match(
      hashMoonBitRootInputs(tmpDir, { ...rootSpec, requiresZ3: true }, { ...opts, z3Version: "Z3 4.13.4" }),
      /^[0-9a-f]{64}$/u,
    );
    assert.equal(
      hashMoonBitRootInputs(tmpDir, rootSpec, { ...opts, extraFiles: ["scripts/missing.mjs"] }),
      null,
    );

    fs.writeFileSync(
      path.join(mbtDir, "moon.mod"),
      'name = "xmatrix/demo"\ndeps = { "xmatrix/other" = { path = "../other" } }\n',
      "utf8",
    );
    assert.equal(hashMoonBitRootInputs(tmpDir, rootSpec, opts), null);

    // Cache persistence round-trip and corrupt-file fail-closed fallback.
    const cacheFile = path.join(tmpDir, "cache", "moonbit-verify.json");
    saveMoonBitPassCache(cacheFile, new Map([["packages/demo", h1]]));
    const loaded = loadMoonBitPassCache(cacheFile);
    assert.equal(loaded.get("packages/demo"), h1);
    fs.writeFileSync(cacheFile, "{not-valid-json", "utf8");
    assert.equal(loadMoonBitPassCache(cacheFile).size, 0);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("runWithConcurrency bounds active workers and preserves result order", async () => {
  let active = 0;
  let maxActive = 0;
  const items = [10, 20, 30, 40, 50];
  const results = await runWithConcurrency(items, 2, async (value) => {
    active += 1;
    maxActive = Math.max(maxActive, active);
    await new Promise((resolve) => setTimeout(resolve, 15));
    active -= 1;
    return value * 2;
  });
  assert.ok(maxActive <= 2, `expected maxActive <= 2, got ${maxActive}`);
  assert.deepEqual(results, [20, 40, 60, 80, 100]);
});

test("MoonBit output budgets bound JS bytes and separately linked runtime copies independently", (t) => {
  const generatedDir = fs.mkdtempSync(path.join(os.tmpdir(), "mbt-output-"));
  t.after(() => fs.rmSync(generatedDir, { recursive: true, force: true }));
  const task = { id: "apps/future", generatedDir };
  const limits = { rawKiB: 1, gzipKiB: 1, jsonParsers: 1, numberTables: 1 };
  const check = (overrides) => checkMoonBitOutput(task, { ...limits, ...overrides });
  const parser = "moon-core://json/parse.mbt";
  const table = "moon-core://internal/strconv/strconv_eisel_lemire_table.mbt";
  function emit(name, code, sources) {
    const file = path.join(generatedDir, name + ".js");
    fs.writeFileSync(file, code);
    fs.writeFileSync(file + ".map", JSON.stringify({ sources, sourcesContent: ["x".repeat(4096)] }));
  }
  emit("one", "a".repeat(1024), [parser, parser, table]);
  fs.writeFileSync(path.join(generatedDir, "one.d.ts"), "x".repeat(4096));
  assert.doesNotThrow(() => check());
  assert.throws(() => checkMoonBitOutput(task), /missing or invalid rawKiB budget/u);
  assert.throws(() => check({ gzipKiB: 0 }), /gzipKiB 1 > 0/u);
  emit("two", "b", [parser]);
  assert.throws(() => check(), /rawKiB 2 > 1/u);
  emit("one", "a", [parser, table]);
  assert.throws(() => check(), /jsonParsers 2 > 1/u);
  emit("two", "b", [table]);
  assert.throws(() => check(), /numberTables 2 > 1/u);
  fs.unlinkSync(path.join(generatedDir, "two.js.map"));
  assert.throws(() => check(), /two\.js\.map/u);
});

test("synthesizeRichMoonBitDts resolves @subpkg types and disambiguates colliding type names", () => {
  const bundleMbti = `// Generated using \`moon info\`, DON'T EDIT IT
package "xmatrix/demo_mbt/demo_bundle"

import {
  "xmatrix/demo_mbt/sub_a",
  "xmatrix/demo_mbt/sub_b",
}

// Values
pub fn sub_a__run(@sub_a.Gate, @sub_a.UniqueA) -> @sub_a.Gate
pub fn sub_b__run(@sub_b.Gate) -> @sub_b.Gate
`;
  const subAMbti = `package "xmatrix/demo_mbt/sub_a"
pub(all) struct Gate {
  ok : Bool
}
pub(all) struct UniqueA {
  label : String
}
`;
  const subBMbti = `package "xmatrix/demo_mbt/sub_b"
pub(all) struct Gate {
  code : Int
}
`;
  const rawDts = [
    'import type * as MoonBit from "./moonbit.d.ts";',
    "export function runA(g: any, u: any): any;",
    "export function runB(g: any): any;",
  ].join("\n");
  const exportMappings = new Map([
    ["runA", { mbtName: "sub_a__run", paramNames: ["gate", "uniq"] }],
    ["runB", { mbtName: "sub_b__run", paramNames: ["gate"] }],
  ]);
  const rich = synthesizeRichMoonBitDts({
    rawDts,
    mbtiText: bundleMbti,
    exportMappings,
    importedMbtiByAlias: new Map([
      ["sub_a", subAMbti],
      ["sub_b", subBMbti],
    ]),
  });
  assert.match(rich, /export interface sub_a__Gate \{\n  readonly ok: boolean;\n\}/u);
  assert.match(rich, /export interface UniqueA \{\n  readonly label: string;\n\}/u);
  assert.match(rich, /export interface sub_b__Gate \{\n  readonly code: number;\n\}/u);
  assert.match(rich, /export function runA\(gate: sub_a__Gate, uniq: UniqueA\): sub_a__Gate;/u);
  assert.match(rich, /export function runB\(gate: sub_b__Gate\): sub_b__Gate;/u);
});
