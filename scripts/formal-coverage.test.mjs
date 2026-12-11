import assert from "node:assert/strict";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import {
  checkPreconditionVacuity,
  collectFormalCoverageReport,
  evaluateFormalRatchet,
  parseMoonCoverageSummary,
} from "./formal-coverage.mjs";
import { generateMutantsForSource, selectStratifiedMutants } from "./formal-mutation-coverage.mjs";
import { computeFileLineCoverage, computeSuperimposedCoverage } from "./dual-coverage.mjs";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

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

test("computeSuperimposedCoverage forms exact non-double-counted F U U union and gates formal credit on proof hygiene", () => {
  const cleanFormal = {
    hygieneViolations: [],
    contracts: { tautologyEnsures: [] },
    vacuity: { vacuousFunctions: [] },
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

  // If vacuity or tautology fails, formal SLOC receives zero credit (fail closed).
  const vacuousFormal = {
    ...cleanFormal,
    vacuity: { vacuousFunctions: ["bad.mbt:f"] },
  };
  const failClosed = computeSuperimposedCoverage(vacuousFormal, unit);
  assert.equal(failClosed.formalVerifiedGatePassed, false);
  assert.equal(failClosed.formalVerifiedSloc, 0);
  assert.equal(failClosed.superimposedCoveredSloc, 150);
});

test("whole-repo formal verification coverage has zero tautologies, 100% struct COI, and zero Z3 UNSAT preconditions", () => {
  const report = collectFormalCoverageReport(repoRoot, { withWitness: false });
  assert.equal(report.hygieneViolations.length, 0);
  assert.equal(report.contracts.tautologyEnsures.length, 0);
  assert.equal(report.contracts.structFieldConstraintPct, 100);
  assert.equal(report.contracts.publicWitnessPct, 100);
  if (report.vacuity.z3Available) {
    assert.deepEqual(report.vacuity.vacuousFunctions, []);
    assert.ok(report.vacuity.checkedFunctions >= 170);
  }
  const ratchetFailures = evaluateFormalRatchet(report, {
    formal: {
      maxTautologyEnsures: 0,
      minStructFieldConstraintPct: 100,
      minFunctionalContractPct: 100,
      minPublicWitnessPct: 100,
      maxOrphanExports: 32,
      minWitnessBranchCoveragePct: 75,
    },
  });
  assert.deepEqual(ratchetFailures, []);
});
