#!/usr/bin/env node
/**
 * Builds, tests, and formally verifies `packages/core-mbt` via MoonBit (`moon prove` + Z3),
 * and synchronizes or drift-checks the deterministic ESM output under `packages/core-mbt/generated/`.
 *
 * Modes:
 *   --write : compile, prove, test, and write `packages/core-mbt/generated/core.mjs` + `.d.ts`
 *   --check : compile, prove, test, and fail if `packages/core-mbt/generated/` drifts from `.mbt` source
 */
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

import {
  analyzeContractCompleteness,
  buildProverEnv,
  checkPreconditionVacuity,
  parseMoonBitPackage,
  parseMoonCoverageSummary,
} from "./formal-coverage.mjs";
import {
  discoverCoLocatedMoonBitPackages,
  verifyOrBuildCoLocatedMoonBitPackage,
} from "./moonbit-build-lib.mjs";

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const mbtDir = path.join(rootDir, "packages/core-mbt/mbt");
const generatedDir = path.join(rootDir, "packages/core-mbt/generated");
const buildOutDir = path.join(mbtDir, "_build/js/release/build");

const ARTIFACTS = [
  ["core.js", "core.js"],
  ["core.d.ts", "core.d.ts"],
  ["moonbit.d.ts", "moonbit.d.ts"],
];

function runMoon(args) {
  execFileSync("moon", args, {
    cwd: mbtDir,
    env: buildProverEnv(),
    stdio: "inherit",
  });
}

function normalizeText(raw) {
  return raw.replace(/\r\n/gu, "\n");
}

function main() {
  const writeMode = process.argv.includes("--write");
  const checkMode = process.argv.includes("--check") || !writeMode;

  runMoon(["check", "--deny-warn"]);
  runMoon(["coverage", "clean"]);
  runMoon(["test", "--enable-coverage"]);
  const covSummaryRaw = execFileSync("moon", ["coverage", "report", "-f", "summary"], {
    cwd: mbtDir,
    env: buildProverEnv(),
    encoding: "utf8",
  });
  const witness = parseMoonCoverageSummary(covSummaryRaw);
  runMoon(["prove", "--deny-warn"]);

  // Verify formal coverage invariants (non-vacuity via Z3, struct field COI, witness ratchet).
  const parsedPkg = parseMoonBitPackage(mbtDir);
  const testSrc = fs.readFileSync(path.join(mbtDir, "core_test.mbt"), "utf8");
  const contracts = analyzeContractCompleteness(parsedPkg, testSrc);
  const vacuity = checkPreconditionVacuity(parsedPkg, { env: buildProverEnv() });
  const ratchetPath = path.join(rootDir, "scripts", "coverage-ratchet.json");
  if (fs.existsSync(ratchetPath)) {
    const ratchet = JSON.parse(fs.readFileSync(ratchetPath, "utf8"));
    const f = ratchet.formal;
    const errs = [];
    if (contracts.tautologyEnsures.length > f.maxTautologyEnsures) {
      errs.push(`tautology postconditions=${contracts.tautologyEnsures.length} > max ${f.maxTautologyEnsures}`);
    }
    if (contracts.structFieldConstraintPct < f.minStructFieldConstraintPct) {
      errs.push(`struct COI=${contracts.structFieldConstraintPct}% < min ${f.minStructFieldConstraintPct}%`);
    }
    if (contracts.publicWitnessPct < f.minPublicWitnessPct) {
      errs.push(`public witness=${contracts.publicWitnessPct}% < min ${f.minPublicWitnessPct}%`);
    }
    if (!vacuity.z3Available) {
      errs.push("Z3 solver unavailable for vacuity check (fail closed)");
    } else if (
      vacuity.vacuousFunctions.length > 0 ||
      vacuity.unknownFunctions.length > 0 ||
      vacuity.skippedFunctions.length > 0 ||
      vacuity.satFunctions !== vacuity.constrainedFunctions
    ) {
      errs.push(
        `precondition non-vacuity failed: sat=${vacuity.satFunctions}/${vacuity.constrainedFunctions} unsat=[${vacuity.vacuousFunctions.join(",")}] unknown=[${vacuity.unknownFunctions.join(",")}] skipped=[${vacuity.skippedFunctions.join(",")}]`,
      );
    }
    if (witness.branchCoveragePct < f.minWitnessBranchCoveragePct) {
      errs.push(`witness branch coverage=${witness.branchCoveragePct}% < min ${f.minWitnessBranchCoveragePct}%`);
    }
    if (errs.length > 0) {
      console.error("Formal verification coverage ratchet failed inside moon:check:");
      for (const e of errs) console.error(`  - ${e}`);
      process.exit(1);
    }
  }
  console.log(
    `Formal coverage: contracts=${contracts.functionalContractPct}% | struct-COI=${contracts.structFieldConstraintPct}% | vacuity=${vacuity.satFunctions}/${vacuity.checkedFunctions} SAT | witness=${witness.coveredBranches}/${witness.totalBranches} (${witness.branchCoveragePct}%)`,
  );

  runMoon(["build", "--target", "js", "--release"]);

  fs.mkdirSync(generatedDir, { recursive: true });
  const drifted = [];
  for (const [srcName, dstName] of ARTIFACTS) {
    const srcPath = path.join(buildOutDir, srcName);
    const dstPath = path.join(generatedDir, dstName);
    let content = normalizeText(fs.readFileSync(srcPath, "utf8"));
    if (dstName === "core.js") {
      content = `// Generated from packages/core-mbt/mbt via \`node scripts/verify-moonbit.mjs --write\`. Do not edit by hand.\n${content}`;
    } else if (dstName === "core.d.ts") {
      content = `// Generated from packages/core-mbt/mbt via \`node scripts/verify-moonbit.mjs --write\`. Do not edit by hand.\n${content}`;
    }
    if (writeMode) {
      fs.writeFileSync(dstPath, content, "utf8");
    } else if (checkMode) {
      const existing = fs.existsSync(dstPath) ? normalizeText(fs.readFileSync(dstPath, "utf8")) : null;
      if (existing !== content) drifted.push(path.relative(rootDir, dstPath));
    }
  }

  const coLocated = discoverCoLocatedMoonBitPackages(rootDir);
  const proverEnv = buildProverEnv();
  for (const pkgInfo of coLocated) {
    const res = verifyOrBuildCoLocatedMoonBitPackage(rootDir, pkgInfo, {
      writeMode,
      env: proverEnv,
    });
    drifted.push(...res.drifted);
    console.log(
      `MoonBit domain package ${pkgInfo.relMbtDir}: ${res.packageCount} foreign_library bundle(s) ${writeMode ? "built" : "verified"}.`,
    );
  }

  if (drifted.length > 0) {
    console.error("MoonBit generated artifacts are out of date:");
    for (const file of drifted) console.error(`  - ${file}`);
    console.error("Run `pnpm run moon:build` to regenerate MoonBit artifacts.");
    process.exit(1);
  }

  console.log(
    writeMode
      ? `OK: MoonBit core proved and ${1 + coLocated.length} MoonBit module root(s) updated.`
      : `OK: MoonBit core proved and ${1 + coLocated.length} MoonBit module root(s) verified with zero drift.`,
  );
}

main();
