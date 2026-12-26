import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import {
  analyzeContractCompleteness,
  checkPreconditionVacuity,
  loadFormalCoverageMbtCache,
  loadFormalCoverageSlocCache,
  parseMoonBitPackage,
  parseMoonCoverageSummary,
} from "./formal-coverage.mjs";
import { scanMoonBitFormalHygiene } from "./check-formal-verification-hygiene.mjs";
import { classifyMutationProof, generateMutantsForSource, selectStratifiedMutants } from "./formal-mutation-coverage.mjs";
import {
  aggregateV8CoverageDir,
  computeFileLineCoverage,
  computeRuntimeExecutableLineMask,
  computeSourceMappedLineCoverage,
  computeSuperimposedCoverage,
  decodeSourceMapSegments,
} from "./dual-coverage.mjs";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

test("mutation evidence distinguishes solver unknown, counterexample, timeout and tool failure", () => {
  const evidence = (result, summary = { unknown: 1 }, attempts = [{ prover: "Z3", result }]) => ({
    summary, failures: [{ goal: "task_checkbox_replacement'vc", result, attempts }],
  });
  const undecided = "Unknown\n(unknown)";
  assert.deepEqual(classifyMutationProof(evidence(undecided)), { status: "inconclusive", reason: "unknown" });
  assert.equal(classifyMutationProof(evidence("Unknown\n(sat)")).status, "killed");
  assert.deepEqual(classifyMutationProof(evidence("Timeout", { timeout: 1 }), "task_checkbox_replacement"),
    { status: "inconclusive", targetVcTimeout: true });
  assert.equal(classifyMutationProof(evidence(undecided, { unknown: 1 }, [])).status, "tool_error");
  assert.equal(classifyMutationProof(evidence(undecided, { unknown: 1, oom: 1 })).status, "tool_error");
  assert.equal(classifyMutationProof(evidence("unrecognized")).status, "tool_error");
});

test("checkPreconditionVacuity detects UNSAT contradictory proof_require via Z3", () => {
  const syntheticPkg = {
    structs: new Map(),
    functions: [
      {
        file: "vacuous.mbt",
        name: "contradictory_pre",
        params: [{ name: "x", type: "Int" }],
        requires: ["x > 10 && x < 5"],
      },
      {
        file: "valid.mbt",
        name: "satisfiable_pre",
        params: [
          { name: "x", type: "Int" },
          { name: "flag", type: "Bool" },
        ],
        requires: ["x >= 0 && x <= 10 && (!flag || x > 0)"],
      },
    ],
  };

  const result = checkPreconditionVacuity(syntheticPkg);
  assert.equal(result.z3Available, true, "Z3 must be available to run vacuity check");
  assert.equal(result.checkedFunctions, 2);
  assert.equal(result.satFunctions, 1);
  assert.deepEqual(result.vacuousFunctions, ["vacuous.mbt:contradictory_pre"]);
});

test("parseMoonCoverageSummary extracts per-file and total witness branch coverage", () => {
  const sample = [
    "attention.mbt: 30/45",
    "eval_trace.mbt: 0/48",
    "cache_admission.mbt: 4/4",
    "Total: 34/97",
  ].join("\n");
  const parsed = parseMoonCoverageSummary(sample);
  assert.equal(parsed.coveredBranches, 34);
  assert.equal(parsed.totalBranches, 97);
  assert.equal(parsed.branchCoveragePct, 35.1);
  assert.deepEqual(parsed.zeroCoverageModules, ["eval_trace.mbt"]);

  // Empty coverage report must fail closed as 0% (never 100%).
  const empty = parseMoonCoverageSummary("");
  assert.equal(empty.totalBranches, 0);
  assert.equal(empty.branchCoveragePct, 0);
});

test("generateMutantsForSource mutates executable body tokens while skipping where specs and comments", () => {
  const sample = `
// x > 0 should not be mutated
pub fn check_limit(x : Int, ok : Bool) -> Bool where {
  proof_require: x >= 0,
  proof_ensure: res => res == (ok && x > 1),
} {
  if ok && x > 1 {
    true
  } else {
    false
  }
}
`;
  const mutants = generateMutantsForSource("sample.mbt", sample);
  assert.ok(mutants.length >= 4);
  // Every mutant must preserve the exact `where { ... }` block untouched.
  for (const m of mutants) {
    assert.match(m.mutatedSource, /proof_require: x >= 0,/);
    assert.match(m.mutatedSource, /proof_ensure: res => res == \(ok && x > 1\),/);
  }
  const sampled = selectStratifiedMutants(mutants, 2);
  assert.equal(sampled.length, 2);
});

test("computeFileLineCoverage punches uncalled inner-function holes inside V8 module wrapper and unions across workers", () => {
  const source = [
    "export function classify(x) {",
    "  if (x > 0) {",
    "    return 1;",
    "  }",
    "  return 0;",
    "}",
    "export function neverCalled() {",
    "  return 42;",
    "}",
  ].join("\n");
  const return0Start = source.indexOf("return 0;");
  const neverStart = source.indexOf("export function neverCalled()");
  const stats = computeFileLineCoverage(source, [
    [
      // V8 top-level module wrapper covers the whole file with count=1.
      { functionName: "", ranges: [{ startOffset: 0, endOffset: source.length, count: 1 }] },
      {
        functionName: "classify",
        ranges: [
          { startOffset: 0, endOffset: neverStart - 1, count: 1 },
          { startOffset: return0Start, endOffset: return0Start + "return 0;".length, count: 0 },
        ],
      },
      // Uncalled function inside the loaded module MUST punch a 0-count hole!
      {
        functionName: "neverCalled",
        ranges: [{ startOffset: neverStart, endOffset: source.length, count: 0 }],
      },
    ],
  ]);
  assert.equal(stats.totalFns, 2);
  assert.equal(stats.coveredFns, 1);
  assert.equal(stats.executableLines, 6);
  assert.equal(stats.coveredLines, 3);
});

test("computeSourceMappedLineCoverage is invariant to prepending 100 blank lines in transpiled TS (typescript-require counterexample)", async () => {
  const fs = await import("node:fs");
  const os = await import("node:os");
  const { execFileSync } = await import("node:child_process");
  const { pathToFileURL } = await import("node:url");

  const baseTs = [
    "export function used(a: number, b: number): number {",
    "  const sum: number = a + b;",
    "  return sum * 2;",
    "}",
    "export function unused(x: number): number {",
    "  const y: number = x - 1;",
    "  return y * 3;",
    "}",
  ].join("\n");

  function measureTs(tsSource) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "xmatrix-sm-inv-"));
    const covDir = path.join(dir, "cov");
    fs.mkdirSync(covDir);
    const tsPath = path.join(dir, "sample.ts");
    fs.writeFileSync(tsPath, tsSource, "utf8");
    const tsReqPath = path.join(repoRoot, "apps/web/src/components/dashboard/typescript-require.cjs");
    execFileSync(
      process.execPath,
      [
        "-e",
        `require(${JSON.stringify(tsReqPath)}).installTypeScriptRequire(); const m = require(${JSON.stringify(tsPath)}); if (m.used(2, 3) !== 10) process.exit(2);`,
      ],
      { env: { ...process.env, NODE_V8_COVERAGE: covDir } },
    );
    const url = pathToFileURL(tsPath).href;
    const dumps = [];
    let sm = null;
    for (const f of fs.readdirSync(covDir).filter((x) => x.endsWith(".json"))) {
      const payload = JSON.parse(fs.readFileSync(path.join(covDir, f), "utf8"));
      if (payload["source-map-cache"]?.[url]) sm = payload["source-map-cache"][url];
      for (const r of payload.result || []) {
        if (r.url === url) dumps.push(r.functions || []);
      }
    }
    assert.ok(sm && sm.data?.mappings && Array.isArray(sm.lineLengths), "expected V8 inline source map");
    assert.ok(decodeSourceMapSegments(sm.data.mappings, sm.lineLengths).length > 0);
    // Exercise the real production entry point (`aggregateV8CoverageDir`) in addition to the helper.
    const { byCanonicalRel } = aggregateV8CoverageDir(dir, covDir);
    const viaProdEntry = byCanonicalRel.get("sample.ts");
    const viaHelper = computeSourceMappedLineCoverage(tsSource, dumps, {
      mappings: sm.data.mappings,
      lineLengths: sm.lineLengths,
    });
    fs.rmSync(dir, { recursive: true, force: true });
    assert.ok(viaProdEntry, "aggregateV8CoverageDir must map transpiled TS via inline source map");
    assert.equal(viaProdEntry.coveredLines, viaHelper.coveredLines);
    assert.equal(viaProdEntry.executableLines, viaHelper.executableLines);
    return viaProdEntry;
  }

  const plain = measureTs(baseTs);
  const padded = measureTs("\n".repeat(100) + baseTs);
  assert.equal(plain.coveredLines, padded.coveredLines, "blank lines must never change covered line count");
  assert.equal(plain.executableLines, padded.executableLines, "blank lines must never change executable line count");
  assert.ok(plain.coveredLines > 0 && plain.coveredLines < plain.executableLines, "only used() must be covered");
});

test("struct field COI checks treat pub(all) and priv structs identically", async () => {
  const fs = await import("node:fs");
  const os = await import("node:os");
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "xmatrix-priv-coi-"));
  try {
    const body = `struct Pair {\n  left : Int\n  right : Int\n}\nfn pair(x : Int) -> Pair where {\n  proof_ensure: res => res.left == x,\n} {\n  { left: x, right: 0 }\n}\n`;
    for (const visibility of ["pub(all) ", "priv "]) {
      const sub = fs.mkdtempSync(path.join(tmp, "v-"));
      const src = visibility + body;
      fs.writeFileSync(path.join(sub, "pair.mbt"), src, "utf8");
      const stats = analyzeContractCompleteness(parseMoonBitPackage(sub), "");
      const hygiene = scanMoonBitFormalHygiene(src);
      assert.equal(stats.totalStructFields, 2);
      assert.equal(stats.constrainedStructFields, 1);
      assert.ok(hygiene.some((v) => v.includes("right")));
    }
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test("aggregateV8CoverageDir maps direct ESM execution and is invariant to optional semicolons", async () => {
  const fs = await import("node:fs");
  const os = await import("node:os");
  const { spawnSync } = await import("node:child_process");
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "xmatrix-direct-esm-cov-"));
  try {
    const results = [];
    for (const semi of [";", ""]) {
      const dir = fs.mkdtempSync(path.join(root, "case-"));
      const cov = path.join(dir, "cov");
      const source = [
        `import "node:path"${semi}`,
        "export function second(n) {",
        "  const a = n * n",
        "  const b = a + n",
        "  const c = a - n",
        "  return b * c;",
        "}",
        "export function first(n) {",
        "  return n + 1;",
        "}",
        "",
      ].join("\n");
      fs.writeFileSync(path.join(dir, "m.mjs"), source, "utf8");
      const run = spawnSync(
        process.execPath,
        ["--input-type=module", "-e", 'import { first } from "./m.mjs"; if (first(1) !== 2) process.exit(1);'],
        { cwd: dir, env: { ...process.env, NODE_V8_COVERAGE: cov }, encoding: "utf8" },
      );
      assert.equal(run.status, 0, run.stderr);
      const stats = aggregateV8CoverageDir(dir, cov).byCanonicalRel.get("m.mjs");
      assert.ok(stats, "direct JS execution must be recorded by aggregateV8CoverageDir");
      results.push([stats.coveredLines, stats.executableLines]);
    }
    assert.deepEqual(results, [[2, 7], [2, 7]]);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test("computeRuntimeExecutableLineMask excludes TS interfaces/types and is invariant to blank lines", () => {
  const tsWithTypes = [
    "import { foo } from './foo';",
    "export interface Policy {",
    "  id: string;",
    "  url: 'https://xmatrix.sh';",
    "}",
    "export type Mode = 'a' | 'b';",
    "export const policy = {",
    "  id: 'unmetered',",
    "  check(x: number) { return x > 0; },",
    "};",
  ].join("\n");
  const a = computeRuntimeExecutableLineMask(tsWithTypes, true);
  const b = computeRuntimeExecutableLineMask("\n".repeat(50) + tsWithTypes, true);
  assert.equal(a.total, 3);
  assert.equal(b.total, 3);
});

test("computeSuperimposedCoverage forms exact non-double-counted F U U union and fails closed on any proof gap", () => {
  const cleanFormal = {
    hygieneViolations: [],
    contracts: { tautologyEnsures: [], unconstrainedStructFields: [] },
    vacuity: {
      z3Available: true,
      constrainedFunctions: 10,
      checkedFunctions: 10,
      satFunctions: 10,
      vacuousFunctions: [],
      unknownFunctions: [],
      skippedFunctions: [],
    },
    prove: { executed: true, passed: true, artifactsInSync: true, goalsProved: 10 },
    codebase: { formalSloc: 700, pureCandidateSloc: 300 },
  };
  const unit = { coveredSloc: 150, totalSloc: 300 };
  const dual = computeSuperimposedCoverage(cleanFormal, unit);
  assert.equal(dual.formalVerifiedGatePassed, true);
  assert.equal(dual.totalInScopeSloc, 1000);
  assert.equal(dual.superimposedCoveredSloc, 850);
  assert.equal(dual.formalCoveragePct, 70);
  assert.equal(dual.unitCoveragePct, 15);
  assert.equal(dual.superimposedCoveragePct, 85);
  assert.equal(dual.formalShareOfPureLogicPct, 70);

  // Fail closed when Z3 is missing, any precondition is UNSAT/unknown/skipped, or moon prove/artifacts fail.
  const failCases = [
    { ...cleanFormal, vacuity: { ...cleanFormal.vacuity, z3Available: false, satFunctions: 0, checkedFunctions: 0 } },
    { ...cleanFormal, vacuity: { ...cleanFormal.vacuity, vacuousFunctions: ["bad.mbt:f"], satFunctions: 9 } },
    { ...cleanFormal, vacuity: { ...cleanFormal.vacuity, unknownFunctions: ["bad.mbt:u"], satFunctions: 9 } },
    { ...cleanFormal, vacuity: { ...cleanFormal.vacuity, skippedFunctions: ["bad.mbt:s"], satFunctions: 9 } },
    { ...cleanFormal, prove: { executed: true, passed: false, artifactsInSync: true, goalsProved: 0 } },
    { ...cleanFormal, prove: { executed: true, passed: true, artifactsInSync: false, goalsProved: 10 } },
    { ...cleanFormal, prove: null },
  ];
  for (const broken of failCases) {
    const failClosed = computeSuperimposedCoverage(broken, unit);
    assert.equal(failClosed.formalVerifiedGatePassed, false);
    assert.equal(failClosed.formalVerifiedSloc, 0);
    assert.equal(failClosed.superimposedCoveredSloc, 150);
  }
});

// Whole-repo formal verification coverage, tautology, struct COI, and Z3 SAT
// preconditions are enforced directly by `node scripts/formal-coverage.mjs --check-ratchet`
// (`[ci 8/10]` with hosted SLOC cache); unit tests here cover the engine and ratchet logic.

test("formal coverage SLOC cache reuses content-addressed counts and fails closed on drift or corruption", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "xmatrix-formal-sloc-cache-"));
  const cacheFile = path.join(dir, "formal-coverage-sloc.json");
  const env = { XMATRIX_TEST_CONTENT_CACHE_DIR: dir };
  const source = "export const alpha = 1;\n// comment\nexport function beta() { return alpha + 1; }\n";
  try {
    const cold = loadFormalCoverageSlocCache(repoRoot, env);
    assert.ok(cold);
    assert.equal(cold.entries.size, 0);
    assert.equal(cold.dirty, false);
    const sloc = cold.count(source);
    assert.ok(sloc > 0);
    assert.equal(cold.dirty, true);
    cold.save();

    const payload = JSON.parse(fs.readFileSync(cacheFile, "utf8"));
    assert.equal(payload.schemaVersion, 1);
    assert.match(payload.implementation, /^[a-f0-9]{64}$/u);
    assert.equal(Object.keys(payload.entries).length, 1);
    assert.equal(Object.values(payload.entries)[0], sloc);

    const warm = loadFormalCoverageSlocCache(repoRoot, env);
    assert.equal(warm.entries.size, 1);
    assert.equal(warm.count(source), sloc);
    assert.equal(warm.dirty, false);

    const writeOnly = loadFormalCoverageSlocCache(repoRoot, { ...env, XMATRIX_TEST_CONTENT_CACHE_MODE: "write-only" });
    assert.equal(writeOnly.entries.size, 0);
    assert.equal(writeOnly.count(source), sloc);
    assert.equal(writeOnly.dirty, true);

    fs.writeFileSync(cacheFile, JSON.stringify({ ...payload, schemaVersion: 2 }), "utf8");
    assert.equal(loadFormalCoverageSlocCache(repoRoot, env).entries.size, 0);
    fs.writeFileSync(cacheFile, JSON.stringify({ ...payload, implementation: "0".repeat(64) }), "utf8");
    assert.equal(loadFormalCoverageSlocCache(repoRoot, env).entries.size, 0);
    fs.writeFileSync(cacheFile, "{not-json", "utf8");
    assert.equal(loadFormalCoverageSlocCache(repoRoot, env).entries.size, 0);

    const altRoot = fs.mkdtempSync(path.join(os.tmpdir(), "xmatrix-formal-sloc-root-"));
    try {
      fs.mkdirSync(path.join(altRoot, "scripts/generated"), { recursive: true });
      fs.writeFileSync(path.join(altRoot, "scripts/generated/scripts_bundle.js"), "// replaced\n", "utf8");
      const alt = loadFormalCoverageSlocCache(altRoot, env);
      assert.ok(alt);
      assert.equal(alt.count(source), sloc);
    } finally {
      fs.rmSync(altRoot, { recursive: true, force: true });
    }
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("formal coverage core-mbt analysis cache reuses verified Z3/contract results and fails closed on drift, corruption, or write-only", () => {
  const mbtCacheDir = fs.mkdtempSync(path.join(os.tmpdir(), "xmatrix-formal-mbt-cache-"));
  const synthRoot = fs.mkdtempSync(path.join(os.tmpdir(), "xmatrix-formal-mbt-repo-"));
  const mbtCacheFile = path.join(mbtCacheDir, "formal-coverage-mbt.json");
  const env = { XMATRIX_TEST_CONTENT_CACHE_DIR: mbtCacheDir };
  try {
    fs.mkdirSync(path.join(synthRoot, "packages/core-mbt/mbt"), { recursive: true });
    fs.mkdirSync(path.join(synthRoot, "packages/core-mbt/src"), { recursive: true });
    fs.mkdirSync(path.join(synthRoot, "scripts/generated"), { recursive: true });
    fs.writeFileSync(
      path.join(synthRoot, "packages/core-mbt/mbt/sample.mbt"),
      [
        "///|",
        '#export_name("sampleInc")',
        "pub fn sample_inc(x : Int) -> Int where {",
        "  proof_require: x >= 0,",
        "  proof_ensure: res => res == x + 1,",
        "} {",
        "  x + 1",
        "}",
        "",
      ].join("\n"),
      "utf8",
    );
    fs.writeFileSync(path.join(synthRoot, "packages/core-mbt/mbt/core_test.mbt"), 'test "sample_inc" { assert_eq(sample_inc(1), 2) }\n', "utf8");
    fs.writeFileSync(path.join(synthRoot, "packages/core-mbt/src/index.ts"), "export function sampleInc(x: number) { return x + 1; }\n", "utf8");
    fs.writeFileSync(path.join(synthRoot, "scripts/generated/scripts_bundle.js"), "// bundle-v1\n", "utf8");
    fs.writeFileSync(path.join(synthRoot, "scripts/formal-coverage.mjs"), "// formal-v1\n", "utf8");
    fs.writeFileSync(path.join(synthRoot, "scripts/check-formal-verification-hygiene.mjs"), "// hygiene-v1\n", "utf8");
    fs.writeFileSync(path.join(synthRoot, "scripts/check-declarative-control-invariants.mjs"), "// decl-v1\n", "utf8");

    const coldCache = loadFormalCoverageMbtCache(synthRoot, env);
    assert.ok(coldCache);
    assert.equal(coldCache.hit, false);
    const mbtDir = path.join(synthRoot, "packages/core-mbt/mbt");
    const parsedPkg = parseMoonBitPackage(mbtDir);
    const contracts = analyzeContractCompleteness(parsedPkg, fs.readFileSync(path.join(mbtDir, "core_test.mbt"), "utf8"));
    const vacuity = checkPreconditionVacuity(parsedPkg);
    assert.equal(vacuity.z3Available, true);
    assert.equal(vacuity.checkedFunctions, 1);
    const entry = {
      contracts,
      vacuity,
      hygieneViolations: [],
      wiringMbtExports: [{ file: "sample.mbt", name: "sample_inc", exportName: "sampleInc", isTheoremLemma: false, calledInternally: false }],
    };
    coldCache.save(entry);
    const payload = JSON.parse(fs.readFileSync(mbtCacheFile, "utf8"));
    assert.equal(payload.schemaVersion, 1);

    const warmCache = loadFormalCoverageMbtCache(synthRoot, env);
    assert.ok(warmCache);
    assert.equal(warmCache.hit, true);
    assert.deepEqual(warmCache.get(), entry);

    const writeOnlyCache = loadFormalCoverageMbtCache(synthRoot, { ...env, XMATRIX_TEST_CONTENT_CACHE_MODE: "write-only" });
    assert.ok(writeOnlyCache);
    assert.equal(writeOnlyCache.hit, false);

    // Modifying a .mbt file must invalidate the digest immediately.
    fs.writeFileSync(path.join(synthRoot, "packages/core-mbt/mbt/core_test.mbt"), 'test "sample_inc" { assert_eq(sample_inc(2), 3) }\n', "utf8");
    assert.equal(loadFormalCoverageMbtCache(synthRoot, env).hit, false);
    fs.writeFileSync(path.join(synthRoot, "packages/core-mbt/mbt/core_test.mbt"), 'test "sample_inc" { assert_eq(sample_inc(1), 2) }\n', "utf8");
    assert.equal(loadFormalCoverageMbtCache(synthRoot, env).hit, true);

    fs.writeFileSync(mbtCacheFile, JSON.stringify({ ...payload, digest: "0".repeat(64) }), "utf8");
    assert.equal(loadFormalCoverageMbtCache(synthRoot, env).hit, false);
    fs.writeFileSync(mbtCacheFile, JSON.stringify({ ...payload, schemaVersion: 99 }), "utf8");
    assert.equal(loadFormalCoverageMbtCache(synthRoot, env).hit, false);
    fs.writeFileSync(mbtCacheFile, JSON.stringify({ ...payload, vacuity: { ...payload.vacuity, z3Available: false } }), "utf8");
    assert.equal(loadFormalCoverageMbtCache(synthRoot, env).hit, false);
    fs.writeFileSync(mbtCacheFile, "{broken-json", "utf8");
    assert.equal(loadFormalCoverageMbtCache(synthRoot, env).hit, false);
  } finally {
    fs.rmSync(synthRoot, { recursive: true, force: true });
    fs.rmSync(mbtCacheDir, { recursive: true, force: true });
  }
});
