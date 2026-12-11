#!/usr/bin/env node
/**
 * Dual Coverage & Superimposed Coverage Engine for xMatrix (`pnpm run coverage:dual`).
 *
 * Computes BOTH verification metrics simultaneously and their exact non-double-counted union:
 *   1. Formal Verification Coverage (FVC): Z3-proved MoonBit core depth & breadth
 *      (non-vacuity, COI struct field constraints, zero tautologies, witness coverage,
 *      production wiring, formal SLOC share).
 *   2. Unit Test Coverage (UTC): native Node.js V8 coverage (`NODE_V8_COVERAGE`)
 *      collected across workspace unit test suites with full-repo denominator
 *      (unimported production files count honestly as 0% covered).
 *   3. Superimposed Coverage (F ∪ U):
 *        Superimposed % = (Formal_Verified_SLOC + Unit_Only_Covered_SLOC) / Total_Production_SLOC
 *        Formal Share   = Formal_Verified_SLOC / (Formal_Verified_SLOC + Pure_Candidate_SLOC)
 *
 * North Star target: 80-90% Superimposed Coverage, with 70-80% Formal Verification.
 *
 * Usage:
 *   node scripts/dual-coverage.mjs [--fast|--full] [--suites=a,b] [--json] [--markdown] [--check-ratchet]
 */
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

import { walkFiles } from "./check-declarative-control-invariants.mjs";
import { isProductionSourceCandidate } from "./check-formal-verification-hygiene.mjs";
import { isCliMain } from "./cli-entrypoint.mjs";
import {
  COVERAGE_SKIP_DIRS,
  collectFormalCoverageReport,
  countExecutableSloc,
  evaluateFormalRatchet,
  roundPct,
} from "./formal-coverage.mjs";

const SUITE_DEFINITIONS = {
  protocol: {
    pkgName: "@xmatrix/protocol",
    srcDir: "packages/protocol/src",
    distDir: "packages/protocol/dist",
    extRe: /\.(?:ts|tsx)$/u,
    buildCmd: ["pnpm", ["--filter", "@xmatrix/protocol", "build"]],
    testCmd: ["node", ["packages/protocol/scripts/run-tests.mjs"]],
    fast: true,
  },
  billing: {
    pkgName: "@xmatrix/billing",
    srcDir: "packages/billing/src",
    distDir: "packages/billing/dist",
    extRe: /\.(?:ts|tsx)$/u,
    buildCmd: ["pnpm", ["--filter", "@xmatrix/billing", "build"]],
    testCmd: ["pnpm", ["--filter", "@xmatrix/billing", "exec", "node", "--test", "test/*.test.mjs"]],
    fast: true,
  },
  "billing-official": {
    pkgName: "@xmatrix/billing-official",
    srcDir: "packages/billing-official/src",
    distDir: "packages/billing-official/dist",
    extRe: /\.(?:ts|tsx)$/u,
    buildCmd: ["pnpm", ["--filter", "@xmatrix/billing-official", "build"]],
    testCmd: ["pnpm", ["--filter", "@xmatrix/billing-official", "exec", "node", "--test", "test/official-billing.test.mjs"]],
    fast: true,
  },
  db: {
    pkgName: "@xmatrix/db",
    srcDir: "packages/db/src",
    distDir: "packages/db/dist",
    extRe: /\.(?:ts|tsx)$/u,
    buildCmd: ["pnpm", ["--filter", "@xmatrix/db", "build"]],
    testCmd: ["node", ["packages/db/scripts/package-tests.mjs"]],
    fast: true,
  },
  "decision-model": {
    pkgName: "@xmatrix/decision-model",
    srcDir: "packages/decision-model/src",
    distDir: "packages/decision-model/src",
    extRe: /\.(?:ts|tsx|mjs)$/u,
    buildCmd: null,
    testCmd: ["node", ["--test", "scripts/jev-evaluate.test.mjs"]],
    fast: true,
  },
  "chrome-extension": {
    pkgName: "@xmatrix/chrome-extension",
    srcDir: "apps/chrome-extension",
    distDir: "apps/chrome-extension",
    extRe: /\.(?:ts|tsx|js|mjs)$/u,
    buildCmd: null,
    testCmd: ["pnpm", ["--filter", "@xmatrix/chrome-extension", "test"]],
    fast: true,
  },
  desktop: {
    pkgName: "@xmatrix/desktop",
    srcDir: "apps/desktop/src",
    distDir: "apps/desktop/src",
    extRe: /\.(?:ts|tsx|cjs|mjs)$/u,
    buildCmd: null,
    testCmd: ["pnpm", ["--filter", "@xmatrix/desktop", "test"]],
    fast: true,
  },
  web: {
    pkgName: "@xmatrix/web",
    srcDir: "apps/web/src",
    distDir: "apps/web/src",
    extRe: /\.(?:ts|tsx)$/u,
    buildCmd: null,
    testCmd: ["pnpm", ["--filter", "@xmatrix/web", "test:ci"]],
    fast: true,
  },
  hub: {
    pkgName: "@xmatrix/hub",
    srcDir: "packages/hub/src",
    distDir: "packages/hub/src",
    extRe: /\.(?:ts|tsx)$/u,
    buildCmd: ["pnpm", ["--filter", "@xmatrix/protocol", "build"]],
    testCmd: ["pnpm", ["--filter", "@xmatrix/hub", "test:ci"]],
    fast: false,
  },
};

/**
 * Compute per-line execution coverage from V8 coverage dumps for one JS/TS file.
 *
 * `functionDumps` is an array of per-process `entry.functions` arrays. Within a
 * single process dump, V8 ranges form a nested tree (the top-level module range
 * has count=1 while uncalled inner functions/branches have narrower count=0
 * ranges that punch holes in the parent). Across separate worker dumps, line
 * counts merge via `max` (exact union of executions).
 */
/** @testonly */
export function computeFileLineCoverage(sourceText, functionDumps) {
  const lines = sourceText.split("\n");
  const lineStarts = Array.from({ length: lines.length }, () => 0);
  let offset = 0;
  for (let i = 0; i < lines.length; i += 1) {
    lineStarts[i] = offset;
    offset += lines[i].length + 1;
  }

  function offsetToLine(pos) {
    let lo = 0;
    let hi = lineStarts.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (lineStarts[mid] <= pos) lo = mid;
      else hi = mid - 1;
    }
    return lo;
  }

  // Normalize single-dump input (`entry.functions`) vs multi-dump (`[entry1.functions, ...]`).
  const dumps =
    Array.isArray(functionDumps) &&
    functionDumps.length > 0 &&
    !Array.isArray(functionDumps[0])
      ? [functionDumps]
      : (functionDumps || []);

  const mergedLineCounts = new Int32Array(lines.length).fill(-1);
  const fnCoveredByKey = new Map();

  for (const functionsList of dumps) {
    const dumpRanges = [];
    for (const fn of functionsList || []) {
      if (!fn.ranges || fn.ranges.length === 0) continue;
      const root = fn.ranges[0];
      const key = `${fn.functionName || ""}@${root.startOffset}:${root.endOffset}`;
      const isHit = fn.ranges.some((r) => r.count > 0);
      if (fn.functionName) {
        fnCoveredByKey.set(key, Boolean(fnCoveredByKey.get(key)) || isHit);
      }
      for (const r of fn.ranges) dumpRanges.push(r);
    }

    // Sort widest-to-narrowest (tie-break: lower count last so 0-holes punch through).
    dumpRanges.sort((a, b) => {
      const spanDiff = (b.endOffset - b.startOffset) - (a.endOffset - a.startOffset);
      if (spanDiff !== 0) return spanDiff;
      return b.count - a.count;
    });

    const dumpLineCounts = new Int32Array(lines.length).fill(-1);
    for (const r of dumpRanges) {
      if (r.endOffset <= r.startOffset) continue;
      const startLine = offsetToLine(r.startOffset);
      const endLine = offsetToLine(Math.max(r.startOffset, r.endOffset - 1));
      for (let ln = startLine; ln <= endLine; ln += 1) {
        dumpLineCounts[ln] = r.count;
      }
    }

    for (let ln = 0; ln < lines.length; ln += 1) {
      if (dumpLineCounts[ln] >= 0) {
        mergedLineCounts[ln] = Math.max(mergedLineCounts[ln], dumpLineCounts[ln]);
      }
    }
  }

  let coveredLines = 0;
  let executableLines = 0;
  for (let ln = 0; ln < lines.length; ln += 1) {
    const trimmed = lines[ln].trim();
    if (!trimmed || trimmed.startsWith("//") || trimmed.startsWith("/*") || trimmed.startsWith("*")) continue;
    if (trimmed === "{" || trimmed === "}" || trimmed === "};" || trimmed === ");") continue;
    if (trimmed.startsWith("import ") || trimmed.startsWith("export type ")) continue;
    if (mergedLineCounts[ln] >= 0) {
      executableLines += 1;
      if (mergedLineCounts[ln] > 0) coveredLines += 1;
    }
  }

  let coveredFns = 0;
  for (const hit of fnCoveredByKey.values()) {
    if (hit) coveredFns += 1;
  }

  return { coveredLines, executableLines, coveredFns, totalFns: fnCoveredByKey.size };
}

/**
 * Resolve a V8 `file://` URL back to its canonical repository source path when a `.map`
 * file maps `dist/foo.js` -> `src/foo.ts`.
 */
function resolveCanonicalSourcePath(repoRoot, filePath) {
  const mapPath = `${filePath}.map`;
  if (fs.existsSync(mapPath)) {
    try {
      const map = JSON.parse(fs.readFileSync(mapPath, "utf8"));
      if (Array.isArray(map.sources) && map.sources.length === 1) {
        const resolved = path.resolve(path.dirname(filePath), map.sources[0]);
        if (fs.existsSync(resolved)) {
          return path.relative(repoRoot, resolved).replace(/\\/gu, "/");
        }
      }
    } catch {
      // Fall back to the executed path if source map is unreadable.
    }
  }
  return path.relative(repoRoot, filePath).replace(/\\/gu, "/");
}

/**
 * Merge all V8 JSON coverage dumps produced in `covDir` for files belonging to `repoRoot`.
 */
function aggregateV8CoverageDir(repoRoot, covDir) {
  const byExecutedPath = new Map();
  if (!fs.existsSync(covDir)) return new Map();

  for (const name of fs.readdirSync(covDir)) {
    if (!name.endsWith(".json")) continue;
    let payload;
    try {
      payload = JSON.parse(fs.readFileSync(path.join(covDir, name), "utf8"));
    } catch {
      continue;
    }
    for (const entry of payload.result || []) {
      if (!entry.url || !entry.url.startsWith("file://")) continue;
      let absPath;
      try {
        absPath = fileURLToPath(entry.url);
      } catch {
        continue;
      }
      if (!absPath.startsWith(repoRoot)) continue;
      if (absPath.includes("/node_modules/") || absPath.includes("/.next/")) continue;
      if (!fs.existsSync(absPath)) continue;

      if (!byExecutedPath.has(absPath)) byExecutedPath.set(absPath, []);
      byExecutedPath.get(absPath).push(entry.functions || []);
    }
  }

  const byCanonicalRel = new Map();
  for (const [absPath, functionDumps] of byExecutedPath.entries()) {
    const srcText = fs.readFileSync(absPath, "utf8");
    const stats = computeFileLineCoverage(srcText, functionDumps);
    const canonical = resolveCanonicalSourcePath(repoRoot, absPath);
    const prev = byCanonicalRel.get(canonical);
    if (!prev || stats.coveredLines > prev.coveredLines) {
      byCanonicalRel.set(canonical, stats);
    }
  }
  return byCanonicalRel;
}

function collectPackageProductionFiles(repoRoot, suite) {
  const absDir = path.join(repoRoot, suite.srcDir);
  if (!fs.existsSync(absDir)) return [];
  return walkFiles(
    absDir,
    (name, full) => isProductionSourceCandidate(name, full, suite.extRe),
    COVERAGE_SKIP_DIRS,
  ).map((full) => path.relative(repoRoot, full).replace(/\\/gu, "/"));
}

function runUnitCoverageSuites(repoRoot, suiteNames) {
  const covDir = fs.mkdtempSync(path.join(os.tmpdir(), "xmatrix-v8-cov-"));
  const suiteResults = {};

  try {
    for (const key of suiteNames) {
      const suite = SUITE_DEFINITIONS[key];
      if (!suite) continue;
      const startedAt = Date.now();
      if (process.stderr.isTTY || process.env.XMATRIX_COVERAGE_PROGRESS === "1") {
        process.stderr.write(`[dual-coverage] running ${suite.pkgName}...\n`);
      }
      if (suite.buildCmd) {
        spawnSync(suite.buildCmd[0], suite.buildCmd[1], {
          cwd: repoRoot,
          env: process.env,
          stdio: "pipe",
          timeout: 120_000,
        });
      }
      const res = spawnSync(suite.testCmd[0], suite.testCmd[1], {
        cwd: repoRoot,
        env: {
          ...process.env,
          NODE_V8_COVERAGE: covDir,
        },
        stdio: "pipe",
        timeout: 180_000,
      });
      const durationMs = Date.now() - startedAt;
      if (process.stderr.isTTY || process.env.XMATRIX_COVERAGE_PROGRESS === "1") {
        process.stderr.write(
          `[dual-coverage] finished ${suite.pkgName} (exit=${res.status ?? 1}) in ${(durationMs / 1000).toFixed(1)}s\n`,
        );
      }
      suiteResults[key] = {
        pkgName: suite.pkgName,
        exitCode: res.status ?? 1,
        durationMs,
      };
    }

    const v8Map = aggregateV8CoverageDir(repoRoot, covDir);
    const byPackage = {};
    let totalUnitCoveredSloc = 0;
    let totalUnitExecutableSloc = 0;
    let totalCoveredFns = 0;
    let totalFns = 0;

    for (const [key, suite] of Object.entries(SUITE_DEFINITIONS)) {
      const prodFiles = collectPackageProductionFiles(repoRoot, suite);
      let pkgCovered = 0;
      let pkgTotal = 0;
      let pkgFilesCovered = 0;
      let pkgFnsCovered = 0;
      let pkgFnsTotal = 0;

      for (const rel of prodFiles) {
        const abs = path.join(repoRoot, rel);
        const sloc = countExecutableSloc(fs.readFileSync(abs, "utf8"));
        if (sloc === 0) continue;
        const cov = v8Map.get(rel);
        if (cov && cov.executableLines > 0) {
          const ratio = Math.min(1, cov.coveredLines / cov.executableLines);
          pkgCovered += Math.round(sloc * ratio);
          pkgTotal += sloc;
          if (cov.coveredLines > 0) pkgFilesCovered += 1;
          pkgFnsCovered += cov.coveredFns;
          pkgFnsTotal += cov.totalFns;
        } else {
          pkgTotal += sloc;
        }
      }

      const ran = Boolean(suiteResults[key]);
      byPackage[suite.pkgName] = {
        suite: key,
        executed: ran,
        exitCode: suiteResults[key]?.exitCode ?? null,
        durationMs: suiteResults[key]?.durationMs ?? 0,
        prodFiles: prodFiles.length,
        filesTouchedByUnitTests: pkgFilesCovered,
        coveredSloc: pkgCovered,
        totalSloc: pkgTotal,
        lineCoveragePct: pkgTotal ? roundPct(pkgCovered / pkgTotal) : 0,
        coveredFns: pkgFnsCovered,
        totalFns: pkgFnsTotal,
      };
      totalUnitCoveredSloc += pkgCovered;
      totalUnitExecutableSloc += pkgTotal;
      totalCoveredFns += pkgFnsCovered;
      totalFns += pkgFnsTotal;
    }

    return {
      suitesExecuted: suiteNames,
      suiteResults,
      coveredSloc: totalUnitCoveredSloc,
      totalSloc: totalUnitExecutableSloc,
      lineCoveragePct: totalUnitExecutableSloc ? roundPct(totalUnitCoveredSloc / totalUnitExecutableSloc) : 0,
      coveredFns: totalCoveredFns,
      totalFns,
      byPackage,
    };
  } finally {
    fs.rmSync(covDir, { recursive: true, force: true });
  }
}

/**
 * Combine Formal Verification Coverage (F) and Unit Test Coverage (U) into exact
 * non-double-counted Superimposed Coverage (F ∪ U).
 */
/** @testonly */
export function computeSuperimposedCoverage(formalReport, unitReport) {
  const formalVerified =
    formalReport.hygieneViolations.length === 0 &&
    formalReport.contracts.tautologyEnsures.length === 0 &&
    formalReport.vacuity.vacuousFunctions.length === 0;

  const formalSloc = formalVerified ? formalReport.codebase.formalSloc : 0;
  const nonFormalSloc = unitReport.totalSloc;
  const totalInScopeSloc = formalReport.codebase.formalSloc + nonFormalSloc;

  // Unit coverage is measured on non-formal packages, so Formal and Unit-Only are disjoint by construction.
  const unitOnlyCoveredSloc = unitReport.coveredSloc;
  const superimposedCoveredSloc = formalSloc + unitOnlyCoveredSloc;
  const pureFormalizableSloc = formalReport.codebase.formalSloc + formalReport.codebase.pureCandidateSloc;

  return {
    formalVerifiedGatePassed: formalVerified,
    totalInScopeSloc,
    formalVerifiedSloc: formalSloc,
    unitOnlyCoveredSloc,
    superimposedCoveredSloc,
    uncoveredSloc: Math.max(0, totalInScopeSloc - superimposedCoveredSloc),
    formalCoveragePct: totalInScopeSloc ? roundPct(formalSloc / totalInScopeSloc) : 0,
    unitCoveragePct: totalInScopeSloc ? roundPct(unitOnlyCoveredSloc / totalInScopeSloc) : 0,
    superimposedCoveragePct: totalInScopeSloc ? roundPct(superimposedCoveredSloc / totalInScopeSloc) : 0,
    formalShareOfCoveredPct: superimposedCoveredSloc ? roundPct(formalSloc / superimposedCoveredSloc) : 0,
    formalShareOfPureLogicPct: pureFormalizableSloc ? roundPct(formalSloc / pureFormalizableSloc) : 0,
    northStar: {
      targetSuperimposedPctRange: [80, 90],
      targetFormalSharePctRange: [70, 80],
    },
  };
}

function formatMarkdownReport(report) {
  const f = report.formal;
  const u = report.unit;
  const s = report.superimposed;
  const rows = [
    "## xMatrix Dual Coverage Report (Formal Verification ∪ Unit Testing)",
    "",
    "| Metric | Current | North Star Target |",
    "| --- | ---: | ---: |",
    `| **Superimposed Coverage (\`F ∪ U\`)** | **${s.superimposedCoveragePct}%** (${s.superimposedCoveredSloc.toLocaleString()} / ${s.totalInScopeSloc.toLocaleString()} SLOC) | **80–90%** |`,
    `| Formal Verification Coverage (\`F\`, whole-repo) | ${s.formalCoveragePct}% (${s.formalVerifiedSloc.toLocaleString()} SLOC) | **70–80%** (of core/pure logic) |`,
    `| Formal Verification Share of Pure Logic | ${s.formalShareOfPureLogicPct}% (${f.codebase.formalSloc.toLocaleString()} / ${(f.codebase.formalSloc + f.codebase.pureCandidateSloc).toLocaleString()} SLOC) | **70–80%** |`,
    `| Unit Test Coverage (\`U\`, V8 non-formal) | ${u.lineCoveragePct}% (${u.coveredSloc.toLocaleString()} / ${u.totalSloc.toLocaleString()} SLOC) | Fill I/O & integration shell |`,
    `| \`core-mbt\` Functional Contract Rate | ${f.contracts.functionalContractPct}% (${f.contracts.functionalProvedFunctions}/${f.contracts.totalFunctions}) | **100%** |`,
    `| \`core-mbt\` Struct Field COI Coverage | ${f.contracts.structFieldConstraintPct}% (${f.contracts.constrainedStructFields}/${f.contracts.totalStructFields}) | **100%** |`,
    `| \`core-mbt\` Z3 Precondition Non-Vacuity | ${f.vacuity.satFunctions}/${f.vacuity.checkedFunctions} SAT (${f.vacuity.vacuousFunctions.length} UNSAT) | **0 UNSAT** |`,
    `| \`core-mbt\` Witness Branch Coverage | ${f.witness ? `${f.witness.branchCoveragePct}% (${f.witness.coveredBranches}/${f.witness.totalBranches})` : "not run"} | **≥90%** |`,
    "",
    "### Per-Package Coverage Breakdown",
    "",
    "| Package | Tier | Executed | Covered SLOC | Total SLOC | Coverage % |",
    "| --- | --- | :---: | ---: | ---: | ---: |",
    `| \`@xmatrix/core-mbt\` | Formal (Z3) | yes | ${f.codebase.formalSloc.toLocaleString()} | ${f.codebase.formalSloc.toLocaleString()} | ${s.formalVerifiedGatePassed ? "100.0%" : "0.0%"} |`,
  ];

  for (const [pkgName, data] of Object.entries(u.byPackage)) {
    rows.push(
      `| \`${pkgName}\` | Unit (V8) | ${data.executed ? (data.exitCode === 0 ? "pass" : `exit ${data.exitCode}`) : "skipped"} | ${data.coveredSloc.toLocaleString()} | ${data.totalSloc.toLocaleString()} | ${data.lineCoveragePct}% |`,
    );
  }
  return rows.join("\n");
}

function parseCliArgs(argv) {
  let mode = "fast";
  let suites = null;
  let json = false;
  let markdown = false;
  let checkRatchet = false;
  for (const arg of argv) {
    if (arg === "--full") mode = "full";
    else if (arg === "--fast") mode = "fast";
    else if (arg === "--json") json = true;
    else if (arg === "--markdown") markdown = true;
    else if (arg === "--check-ratchet") checkRatchet = true;
    else if (arg.startsWith("--suites=")) {
      suites = arg.slice("--suites=".length).split(",").map((s) => s.trim()).filter(Boolean);
    }
  }
  const selectedSuites =
    suites ||
    Object.entries(SUITE_DEFINITIONS)
      .filter(([, def]) => mode === "full" || def.fast)
      .map(([name]) => name);
  return { mode, selectedSuites, json, markdown, checkRatchet };
}

function main() {
  const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
  const opts = parseCliArgs(process.argv.slice(2));
  const formal = collectFormalCoverageReport(repoRoot, { withWitness: true });
  const unit = runUnitCoverageSuites(repoRoot, opts.selectedSuites);
  const superimposed = computeSuperimposedCoverage(formal, unit);
  const report = {
    schemaVersion: 1,
    generatedAt: new Date().toISOString(),
    mode: opts.mode,
    formal,
    unit,
    superimposed,
  };

  if (opts.json) {
    process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
  } else if (opts.markdown) {
    console.log(formatMarkdownReport(report));
  } else {
    console.log(formatMarkdownReport(report));
  }

  if (opts.checkRatchet) {
    const ratchetPath = path.join(repoRoot, "scripts", "coverage-ratchet.json");
    const ratchet = JSON.parse(fs.readFileSync(ratchetPath, "utf8"));
    const failures = evaluateFormalRatchet(formal, ratchet);
    if (ratchet.dual && superimposed.superimposedCoveragePct < ratchet.dual.minSuperimposedFastPct) {
      failures.push(
        `superimposed coverage: ${superimposed.superimposedCoveragePct}% < min ${ratchet.dual.minSuperimposedFastPct}%`,
      );
    }
    if (failures.length > 0) {
      console.error("\nDual coverage ratchet failed:");
      for (const failure of failures) console.error(`  - ${failure}`);
      process.exit(1);
    }
  }
}

if (isCliMain(import.meta.url)) {
  main();
}
