#!/usr/bin/env node
/**
 * Measures MoonBit vs TS/JS line & file share across the workspace toward the 70%+ target.
 *
 * Uses `git ls-files` over the live working tree with the repository's canonical exclusions
 * (generated outputs, third-party vendor/snapshots, `.d.ts` declarations, SQL migrations,
 * Markdown docs, and lockfiles) so both production and test migration progress are measured
 * reproducibly without counting generated artifacts.
 */
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

import { isCliMain } from "./cli-entrypoint.mjs";

const defaultRootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

const TS_JS_EXTENSIONS = new Set([
  ".ts",
  ".tsx",
  ".js",
  ".jsx",
  ".mjs",
  ".cjs",
  ".mts",
  ".cts",
]);

export function isExcludedFromShareCount(relPath) {
  const rel = relPath.replace(/\\/gu, "/");
  if (
    rel === "pnpm-lock.yaml" ||
    rel.endsWith("/Cargo.lock") ||
    rel === "Cargo.lock" ||
    rel.endsWith(".md") ||
    rel.endsWith(".d.ts") ||
    rel.endsWith(".snap") ||
    rel.endsWith("timing-history.json") ||
    rel.endsWith("package-lock.json") ||
    rel.startsWith("docs/") ||
    rel.startsWith("dist/") ||
    rel.startsWith("vendor/")
  ) {
    return true;
  }
  return (
    rel.includes("/dist/") ||
    rel.includes("/migrations/") ||
    rel.includes("/generated/") ||
    rel.includes("/_build/") ||
    rel.includes("/vendor/") ||
    rel.includes("/snapshot/") ||
    rel.includes("/snapshots/")
  );
}

export function isTestSourcePath(relPath) {
  const rel = relPath.replace(/\\/gu, "/");
  const base = path.posix.basename(rel);
  if (
    base.includes(".test.") ||
    base.includes(".spec.") ||
    base.includes(".e2e.") ||
    base.endsWith("_test.mbt") ||
    base.endsWith("_wbtest.mbt") ||
    base.startsWith("test_") ||
    base.startsWith("tests_") ||
    base.startsWith("test-") ||
    base.includes("-test.")
  ) {
    return true;
  }
  const parts = rel.split("/");
  return parts.some((p) =>
    p === "test" || p === "tests" || p === "__tests__" || p === "e2e" || p === "e2e-tests",
  );
}

function countFileLines(absPath) {
  const buf = fs.readFileSync(absPath);
  if (buf.length === 0) return 0;
  // Skip binary files containing NUL bytes (matches `git grep -I`).
  if (buf.includes(0)) return -1;
  let lines = 0;
  for (let i = 0; i < buf.length; i += 1) {
    if (buf[i] === 0x0a) lines += 1;
  }
  if (buf[buf.length - 1] !== 0x0a) lines += 1;
  return lines;
}

function bucketForPath(relPath) {
  const parts = relPath.split("/");
  if ((parts[0] === "apps" || parts[0] === "packages") && parts.length >= 2) {
    return `${parts[0]}/${parts[1]}`;
  }
  return parts[0];
}

function round2(ratio) {
  return Math.round(ratio * 10000) / 100;
}

export function collectMoonBitShareReport(repoRoot = defaultRootDir, { targetPct = 70, trackedFiles = null } = {}) {
  const files =
    trackedFiles ??
    execFileSync("git", ["ls-files", "-co", "--exclude-standard", "-z"], {
      cwd: repoRoot,
      encoding: "utf8",
      maxBuffer: 64 * 1024 * 1024,
    })
      .split("\0")
      .filter(Boolean);

  const totals = {
    tsJsProdFiles: 0,
    tsJsProdLines: 0,
    tsJsTestFiles: 0,
    tsJsTestLines: 0,
    mbtProdFiles: 0,
    mbtProdLines: 0,
    mbtTestFiles: 0,
    mbtTestLines: 0,
  };
  const byBucket = new Map();

  for (const rawRel of files) {
    const rel = rawRel.replace(/\\/gu, "/");
    if (isExcludedFromShareCount(rel)) continue;
    const ext = path.posix.extname(rel).toLowerCase();
    const isTsJs = TS_JS_EXTENSIONS.has(ext);
    const isMbt = ext === ".mbt";
    if (!isTsJs && !isMbt) continue;

    const abs = path.join(repoRoot, rel);
    if (!fs.existsSync(abs) || !fs.statSync(abs).isFile()) continue;
    const lines = countFileLines(abs);
    if (lines < 0) continue;

    const testFile = isTestSourcePath(rel);
    const bucketKey = bucketForPath(rel);
    if (!byBucket.has(bucketKey)) {
      byBucket.set(bucketKey, {
        bucket: bucketKey,
        tsJsProdLines: 0,
        tsJsTestLines: 0,
        mbtProdLines: 0,
        mbtTestLines: 0,
      });
    }
    const b = byBucket.get(bucketKey);

    if (isTsJs) {
      if (testFile) {
        totals.tsJsTestFiles += 1;
        totals.tsJsTestLines += lines;
        b.tsJsTestLines += lines;
      } else {
        totals.tsJsProdFiles += 1;
        totals.tsJsProdLines += lines;
        b.tsJsProdLines += lines;
      }
    } else if (testFile) {
      totals.mbtTestFiles += 1;
      totals.mbtTestLines += lines;
      b.mbtTestLines += lines;
    } else {
      totals.mbtProdFiles += 1;
      totals.mbtProdLines += lines;
      b.mbtProdLines += lines;
    }
  }

  const prodScopeLines = totals.tsJsProdLines + totals.mbtProdLines;
  const testScopeLines = totals.tsJsTestLines + totals.mbtTestLines;
  const allScopeLines = prodScopeLines + testScopeLines;
  const mbtAllLines = totals.mbtProdLines + totals.mbtTestLines;

  const prodSharePct = prodScopeLines > 0 ? round2(totals.mbtProdLines / prodScopeLines) : 0;
  const testSharePct = testScopeLines > 0 ? round2(totals.mbtTestLines / testScopeLines) : 0;
  const allSharePct = allScopeLines > 0 ? round2(mbtAllLines / allScopeLines) : 0;
  const targetRatio = targetPct / 100;
  const prodLinesNeededAtConstantTotal = Math.max(
    0,
    Math.ceil(prodScopeLines * targetRatio - totals.mbtProdLines),
  );

  const buckets = [...byBucket.values()]
    .map((entry) => {
      const bProd = entry.tsJsProdLines + entry.mbtProdLines;
      const bAll = bProd + entry.tsJsTestLines + entry.mbtTestLines;
      return {
        ...entry,
        prodScopeLines: bProd,
        allScopeLines: bAll,
        prodSharePct: bProd > 0 ? round2(entry.mbtProdLines / bProd) : 0,
        allSharePct: bAll > 0 ? round2((entry.mbtProdLines + entry.mbtTestLines) / bAll) : 0,
      };
    })
    .sort((a, b) => b.prodScopeLines - a.prodScopeLines);

  return {
    targetPct,
    totals: {
      ...totals,
      prodScopeLines,
      testScopeLines,
      allScopeLines,
      mbtAllLines,
      prodSharePct,
      testSharePct,
      allSharePct,
      meetsProdTarget: prodSharePct >= targetPct,
      meetsAllTarget: allSharePct >= targetPct,
      prodLinesNeededAtConstantTotal,
    },
    buckets,
  };
}

export function formatMoonBitShareMarkdown(report) {
  const t = report.totals;
  const lines = [
    "## MoonBit Share in TS/JS + MoonBit Scope",
    "",
    "| Scope | MoonBit Lines | TS/JS Lines | Total Lines | MoonBit % | Target |",
    "| --- | ---: | ---: | ---: | ---: | ---: |",
    `| **Production** | ${t.mbtProdLines.toLocaleString()} (${t.mbtProdFiles} files) | ${t.tsJsProdLines.toLocaleString()} (${t.tsJsProdFiles} files) | ${t.prodScopeLines.toLocaleString()} | **${t.prodSharePct.toFixed(2)}%** | **≥${report.targetPct}%** |`,
    `| **Tests** | ${t.mbtTestLines.toLocaleString()} (${t.mbtTestFiles} files) | ${t.tsJsTestLines.toLocaleString()} (${t.tsJsTestFiles} files) | ${t.testScopeLines.toLocaleString()} | **${t.testSharePct.toFixed(2)}%** | — |`,
    `| **All (Prod + Test)** | ${t.mbtAllLines.toLocaleString()} | ${(t.tsJsProdLines + t.tsJsTestLines).toLocaleString()} | ${t.allScopeLines.toLocaleString()} | **${t.allSharePct.toFixed(2)}%** | **≥${report.targetPct}%** |`,
    "",
    "### By Workspace Package / App (Production)",
    "",
    "| Package | MoonBit Prod | TS/JS Prod | Prod Total | MoonBit % |",
    "| --- | ---: | ---: | ---: | ---: |",
  ];
  for (const b of report.buckets) {
    if (b.prodScopeLines === 0) continue;
    lines.push(
      `| \`${b.bucket}\` | ${b.mbtProdLines.toLocaleString()} | ${b.tsJsProdLines.toLocaleString()} | ${b.prodScopeLines.toLocaleString()} | ${b.prodSharePct.toFixed(2)}% |`,
    );
  }
  return lines.join("\n");
}

if (isCliMain(import.meta.url)) {
  const asJson = process.argv.includes("--json");
  const report = collectMoonBitShareReport(defaultRootDir);
  if (asJson) {
    process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
  } else {
    process.stdout.write(`${formatMoonBitShareMarkdown(report)}\n`);
  }
}
