#!/usr/bin/env node
/**
 * Dual Coverage & Superimposed Coverage Engine for xMatrix (`pnpm run coverage:dual`).
 *
 * Thin CLI + TypeScript AST + V8 runner shell delegating VLQ source-map decoding,
 * V8 coverage projection/merging, MoonBit line-masking, superimposed math,
 * ratchet checks, and Markdown reporting to `scripts/mbt/ci_and_gates_core`.
 */
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

import ts from "typescript";

import { walkFiles } from "./check-declarative-control-invariants.mjs";
import { isProductionSourceCandidate } from "./check-formal-verification-hygiene.mjs";
import { isCliMain } from "./cli-entrypoint.mjs";
import {
  COVERAGE_SKIP_DIRS,
  collectFormalCoverageReport,
  evaluateFormalRatchet,
  isVendoredThirdPartyPath,
  roundPct,
} from "./formal-coverage.mjs";
import {
  dualComputeMoonBitMask,
  dualComputeSuperimposedJson,
  dualDecodeSourceMapTriples,
  dualEvaluateRatchetJson,
  dualFormatMarkdownReport,
  dualIsBytePreservingStripTypes,
  dualParseCliArgsJson,
  dualProjectDirectCoverageJson,
  dualProjectSourceMappedJson,
} from "./generated/scripts_bundle.js";

const UNMEASURED_NATIVE_MODULES = [
  { pkgName: "@xmatrix/cli-rs", srcDir: "packages/cli-rs/src", tier: "Native (Rust)", reason: "cargo-llvm-cov not yet wired into dual-coverage" },
  { pkgName: "@xmatrix/ios", srcDir: "apps/ios", tier: "Native (Swift)", reason: "Xcode llvm-cov requires macOS runner" },
  { pkgName: "@xmatrix/android", srcDir: "apps/android", tier: "Native (Kotlin)", reason: "JaCoCo/Kover not yet wired into dual-coverage" },
];

const SUITE_DEFINITIONS = {
  "core-mbt-bridge": { pkgName: "@xmatrix/core-mbt (bridge)", srcDir: "packages/core-mbt/src", distDir: "packages/core-mbt/dist", extRe: /\.(?:ts|tsx)$/u, buildCmd: ["pnpm", ["--filter", "@xmatrix/core-mbt", "build"]], testCmd: null, fast: false },
  protocol: { pkgName: "@xmatrix/protocol", srcDir: "packages/protocol/src", mbtDir: "packages/protocol/mbt", distDir: "packages/protocol/dist", extRe: /\.(?:ts|tsx)$/u, buildCmd: ["pnpm", ["--filter", "@xmatrix/protocol", "build"]], testCmd: ["node", ["packages/protocol/scripts/run-tests.mjs"]], fast: true },
  billing: { pkgName: "@xmatrix/billing", srcDir: "packages/billing/src", mbtDir: "packages/billing/mbt", distDir: "packages/billing/dist", extRe: /\.(?:ts|tsx)$/u, buildCmd: ["pnpm", ["--filter", "@xmatrix/billing", "build"]], testCmd: ["pnpm", ["--filter", "@xmatrix/billing", "exec", "node", "--test", "test/*.test.mjs"]], fast: true },
  "billing-official": { pkgName: "@xmatrix/billing-official", srcDir: "packages/billing-official/src", mbtDir: "packages/billing-official/mbt", distDir: "packages/billing-official/dist", extRe: /\.(?:ts|tsx)$/u, buildCmd: ["pnpm", ["--filter", "@xmatrix/billing-official", "build"]], testCmd: ["pnpm", ["--filter", "@xmatrix/billing-official", "exec", "node", "--test", "test/official-billing.test.mjs"]], fast: true },
  db: { pkgName: "@xmatrix/db", srcDir: "packages/db/src", mbtDir: "packages/db/mbt", distDir: "packages/db/dist", extRe: /\.(?:ts|tsx)$/u, buildCmd: ["pnpm", ["--filter", "@xmatrix/db", "build"]], testCmd: ["node", ["packages/db/scripts/package-tests.mjs"]], fast: true },
  "decision-model": { pkgName: "@xmatrix/decision-model", srcDir: "packages/decision-model/src", mbtDir: "packages/decision-model/mbt", distDir: "packages/decision-model/src", extRe: /\.(?:ts|tsx|mjs)$/u, buildCmd: null, testCmd: ["node", ["--test", "scripts/jev-evaluate.test.mjs"]], fast: true },
  "chrome-extension": { pkgName: "@xmatrix/chrome-extension", srcDir: "apps/chrome-extension", mbtDir: "apps/chrome-extension/mbt", distDir: "apps/chrome-extension", extRe: /\.(?:ts|tsx|js|mjs)$/u, buildCmd: null, testCmd: ["pnpm", ["--filter", "@xmatrix/chrome-extension", "test"]], fast: true },
  desktop: { pkgName: "@xmatrix/desktop", srcDir: "apps/desktop/src", mbtDir: "apps/desktop/mbt", distDir: "apps/desktop/src", extRe: /\.(?:ts|tsx|cjs|mjs)$/u, buildCmd: null, testCmd: ["pnpm", ["--filter", "@xmatrix/desktop", "test"]], fast: true },
  web: { pkgName: "@xmatrix/web", srcDir: "apps/web/src", mbtDir: "apps/web/mbt", distDir: "apps/web/src", extRe: /\.(?:ts|tsx)$/u, buildCmd: null, testCmd: ["pnpm", ["--filter", "@xmatrix/web", "test:ci"]], fast: true },
  hub: { pkgName: "@xmatrix/hub", srcDir: "packages/hub/src", mbtDir: "packages/hub/mbt", distDir: "packages/hub/src", extRe: /\.(?:ts|tsx)$/u, buildCmd: ["pnpm", ["--filter", "@xmatrix/protocol", "build"]], testCmd: ["pnpm", ["--filter", "@xmatrix/hub", "test:ci"]], fast: false },
};

const DEFAULT_REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const moonBitGeneratedMapLinesCache = new Map();

/** @testonly */
export function decodeSourceMapSegments(mappings, lineLengths, targetSourceIdx = 0) {
  const triples = dualDecodeSourceMapTriples(
    mappings,
    lineLengths,
    targetSourceIdx !== null,
    targetSourceIdx ?? 0,
  );
  const segments = [];
  for (let i = 0; i < triples.length; i += 3) {
    segments.push({ genOffset: triples[i], srcIdx: triples[i + 1], origLine: triples[i + 2] });
  }
  return segments;
}

function resolveSourceMapTargetPath(executedAbsPath, rawSource) {
  if (!rawSource || typeof rawSource !== "string") return null;
  if (rawSource.startsWith("file://")) {
    try {
      return fileURLToPath(rawSource);
    } catch {
      return null;
    }
  }
  return path.resolve(path.dirname(executedAbsPath), rawSource);
}

function getGeneratedSourceMapLineSetForMbt(filePath) {
  if (!filePath || typeof filePath !== "string" || !filePath.endsWith(".mbt")) return null;
  const absMbt = path.isAbsolute(filePath) ? path.normalize(filePath) : path.resolve(DEFAULT_REPO_ROOT, filePath);
  const normPosix = absMbt.replace(/\\/gu, "/");
  const mbtMarkerIdx = normPosix.indexOf("/mbt/");
  if (mbtMarkerIdx === -1) return null;
  const pkgDir = absMbt.slice(0, mbtMarkerIdx);
  const srcGenDir = path.join(pkgDir, "src", "generated");
  const genDir = fs.existsSync(srcGenDir) ? srcGenDir : path.join(pkgDir, "generated");

  let byMbtAbs = moonBitGeneratedMapLinesCache.get(genDir);
  if (!byMbtAbs) {
    byMbtAbs = new Map();
    if (fs.existsSync(genDir)) {
      for (const name of fs.readdirSync(genDir)) {
        if (!name.endsWith(".js.map")) continue;
        const jsPath = path.join(genDir, name.slice(0, -4));
        const mapPath = path.join(genDir, name);
        if (!fs.existsSync(jsPath)) continue;
        try {
          const map = JSON.parse(fs.readFileSync(mapPath, "utf8"));
          if (!Array.isArray(map.sources) || typeof map.mappings !== "string") continue;
          const lineLengths = fs.readFileSync(jsPath, "utf8").split("\n").map((l) => l.length);
          const triples = dualDecodeSourceMapTriples(map.mappings, lineLengths, false, 0);
          const resolvedSources = map.sources.map((raw) => resolveSourceMapTargetPath(jsPath, raw));
          for (let i = 0; i < triples.length; i += 3) {
            const origAbs = resolvedSources[triples[i + 1]];
            if (!origAbs || !origAbs.endsWith(".mbt")) continue;
            let set = byMbtAbs.get(origAbs);
            if (!set) {
              set = new Set();
              byMbtAbs.set(origAbs, set);
            }
            set.add(triples[i + 2]);
          }
        } catch {
          // Ignore unreadable map files and fall back fail-closed.
        }
      }
    }
    moonBitGeneratedMapLinesCache.set(genDir, byMbtAbs);
  }
  return byMbtAbs.get(absMbt) ?? null;
}

function isCompileTimeOnlyAstNode(node) {
  if (
    node.kind === ts.SyntaxKind.ImportDeclaration ||
    node.kind === ts.SyntaxKind.ImportEqualsDeclaration ||
    node.kind === ts.SyntaxKind.InterfaceDeclaration ||
    node.kind === ts.SyntaxKind.TypeAliasDeclaration ||
    node.kind === ts.SyntaxKind.TypeParameter ||
    node.kind === ts.SyntaxKind.EmptyStatement ||
    node.kind === ts.SyntaxKind.EndOfFileToken ||
    ts.isTypeNode(node)
  ) {
    return true;
  }
  if (node.kind === ts.SyntaxKind.JsxText && node.containsOnlyTriviaWhiteSpaces) return true;
  if (node.kind === ts.SyntaxKind.ExportSpecifier && node.isTypeOnly) return true;
  if (node.kind === ts.SyntaxKind.ExportDeclaration) {
    if (node.isTypeOnly) return true;
    if (
      node.exportClause &&
      ts.isNamedExports(node.exportClause) &&
      node.exportClause.elements.length > 0 &&
      node.exportClause.elements.every((el) => el.isTypeOnly)
    ) {
      return true;
    }
  }
  if (ts.canHaveModifiers(node) && ts.getModifiers(node)?.some((m) => m.kind === ts.SyntaxKind.DeclareKeyword)) {
    return true;
  }
  return false;
}

function scriptKindForFile(filePath, isTypeScript) {
  if (typeof filePath === "string") {
    if (filePath.endsWith(".tsx")) return ts.ScriptKind.TSX;
    if (filePath.endsWith(".ts")) return ts.ScriptKind.TS;
    if (filePath.endsWith(".jsx")) return ts.ScriptKind.JSX;
    if (/\.(?:js|mjs|cjs)$/u.test(filePath)) return ts.ScriptKind.JS;
  }
  return isTypeScript ? ts.ScriptKind.TSX : ts.ScriptKind.JS;
}

/** @testonly */
export function computeRuntimeExecutableLineMask(sourceText, isTypeScript = true, filePath = "") {
  if (typeof filePath === "string" && filePath.endsWith(".mbt")) {
    const mapped = getGeneratedSourceMapLineSetForMbt(filePath);
    const rawMask = dualComputeMoonBitMask(sourceText, mapped ? [...mapped] : []);
    const mask = Uint8Array.from(rawMask);
    let total = 0;
    for (let i = 0; i < mask.length; i += 1) total += mask[i];
    return { mask, total };
  }
  const lineCount = sourceText.split("\n").length;
  const mask = new Uint8Array(lineCount);
  const sf = ts.createSourceFile(
    filePath || (isTypeScript ? "source.tsx" : "source.mjs"),
    sourceText,
    ts.ScriptTarget.Latest,
    true,
    scriptKindForFile(filePath, isTypeScript),
  );
  function visit(node) {
    if (isCompileTimeOnlyAstNode(node)) return;
    if (node.kind !== ts.SyntaxKind.SourceFile && node.kind !== ts.SyntaxKind.Block) {
      const pos = node.getStart(sf, false);
      if (pos >= 0 && pos < sourceText.length) {
        const { line } = sf.getLineAndCharacterOfPosition(pos);
        if (line >= 0 && line < lineCount) mask[line] = 1;
      }
    }
    ts.forEachChild(node, visit);
  }
  visit(sf);
  let total = 0;
  for (let i = 0; i < lineCount; i += 1) total += mask[i];
  return { mask, total };
}

function summarizeLineCounts(sourceText, mergedLineCounts, fnCoveredByKey, isTypeScript = true, filePath = "") {
  const { mask, total } = computeRuntimeExecutableLineMask(sourceText, isTypeScript, filePath);
  let coveredLines = 0;
  for (let ln = 0; ln < mask.length; ln += 1) {
    if (mask[ln] === 1 && mergedLineCounts[ln] > 0) coveredLines += 1;
  }
  let coveredFns = 0;
  for (const hit of fnCoveredByKey.values()) {
    if (hit) coveredFns += 1;
  }
  return { coveredLines, executableLines: total, coveredFns, totalFns: fnCoveredByKey.size };
}

function mergeCountsInto(target, incoming) {
  for (let i = 0; i < incoming.length && i < target.length; i += 1) {
    if (incoming[i] > target[i]) target[i] = incoming[i];
  }
}

function mergeFnEntries(targetMap, entries) {
  for (const [k, hit] of entries) {
    targetMap.set(k, Boolean(targetMap.get(k)) || hit);
  }
}

/** @testonly */
export function computeSourceMappedLineCoverage(
  origSourceText,
  functionDumps,
  { mappings, lineLengths, sourceIdx = 0, filePath = "" },
) {
  const lineCount = origSourceText.split("\n").length;
  const projected = JSON.parse(
    dualProjectSourceMappedJson(mappings, lineLengths, true, sourceIdx, [lineCount], JSON.stringify(functionDumps || [])),
  );
  const merged = Int32Array.from(projected.srcLineCounts[0] || []);
  const fnMap = new Map();
  mergeFnEntries(fnMap, projected.fnCovered || []);
  return summarizeLineCounts(origSourceText, merged, fnMap, !filePath.endsWith(".mbt"), filePath);
}

/** @testonly */
export function computeFileLineCoverage(sourceText, functionDumps) {
  const lineLengths = sourceText.split("\n").map((l) => l.length);
  const projected = JSON.parse(dualProjectDirectCoverageJson(lineLengths, JSON.stringify(functionDumps || [])));
  const merged = Int32Array.from(projected.lineCounts || []);
  const fnMap = new Map();
  mergeFnEntries(fnMap, projected.fnCovered || []);
  return summarizeLineCounts(sourceText, merged, fnMap);
}

/** @testonly */
export function aggregateV8CoverageDir(repoRoot, covDir) {
  const byExecutedUrl = new Map();
  const sourceMapCacheByUrl = new Map();
  if (!fs.existsSync(covDir)) return { byCanonicalRel: new Map(), unmappedFiles: [] };

  for (const name of fs.readdirSync(covDir)) {
    if (!name.endsWith(".json")) continue;
    let payload;
    try {
      payload = JSON.parse(fs.readFileSync(path.join(covDir, name), "utf8"));
    } catch {
      continue;
    }
    for (const [url, entry] of Object.entries(payload["source-map-cache"] || {})) {
      if (entry?.data?.mappings && Array.isArray(entry.lineLengths)) sourceMapCacheByUrl.set(url, entry);
    }
    for (const entry of payload.result || []) {
      if (!entry.url || !entry.url.startsWith("file://")) continue;
      let absPath;
      try {
        absPath = fileURLToPath(entry.url);
      } catch {
        continue;
      }
      if (absPath.includes("/node_modules/") || absPath.includes("/.next/")) continue;
      const inRepo = absPath.startsWith(repoRoot);
      if (!inRepo && !sourceMapCacheByUrl.has(entry.url)) continue;
      if (inRepo && !fs.existsSync(absPath)) continue;
      if (!byExecutedUrl.has(entry.url)) byExecutedUrl.set(entry.url, { absPath, inRepo, dumps: [] });
      byExecutedUrl.get(entry.url).dumps.push(entry.functions || []);
    }
  }

  const byCanonicalState = new Map();
  const unmappedFiles = [];

  function getCanonicalState(canonical, absFile) {
    let st = byCanonicalState.get(canonical);
    if (!st) {
      const text = fs.readFileSync(absFile, "utf8");
      st = { text, mergedLineCounts: new Int32Array(text.split("\n").length).fill(-1), fnCoveredByKey: new Map() };
      byCanonicalState.set(canonical, st);
    }
    return st;
  }

  function applyBundleSourceMap(absPath, sources, mappings, lineLengths, dumps) {
    const srcStates = sources.map((raw) => {
      const origAbs = resolveSourceMapTargetPath(absPath, raw);
      if (!origAbs || !origAbs.startsWith(repoRoot) || origAbs.includes("/node_modules/") || !fs.existsSync(origAbs)) {
        return null;
      }
      return getCanonicalState(path.relative(repoRoot, origAbs).replace(/\\/gu, "/"), origAbs);
    });
    if (!srcStates.some(Boolean)) return false;
    const origLineCounts = srcStates.map((st) => (st ? st.mergedLineCounts.length : 0));
    const projected = JSON.parse(
      dualProjectSourceMappedJson(mappings, lineLengths, false, 0, origLineCounts, JSON.stringify(dumps)),
    );
    if (projected.segmentCount === 0) return false;
    for (let sIdx = 0; sIdx < srcStates.length; sIdx += 1) {
      if (srcStates[sIdx]) mergeCountsInto(srcStates[sIdx].mergedLineCounts, projected.srcLineCounts[sIdx] || []);
    }
    if (sources.length === 1 && srcStates[0]) mergeFnEntries(srcStates[0].fnCoveredByKey, projected.fnCovered || []);
    return true;
  }

  function applyDirectFileCoverage(canonical, absFile, dumps) {
    const st = getCanonicalState(canonical, absFile);
    const lineLengths = st.text.split("\n").map((l) => l.length);
    const projected = JSON.parse(dualProjectDirectCoverageJson(lineLengths, JSON.stringify(dumps)));
    mergeCountsInto(st.mergedLineCounts, projected.lineCounts || []);
    mergeFnEntries(st.fnCoveredByKey, projected.fnCovered || []);
  }

  for (const [url, { absPath, inRepo, dumps }] of byExecutedUrl.entries()) {
    const v8Sm = sourceMapCacheByUrl.get(url);
    if (v8Sm && Array.isArray(v8Sm.data?.sources)) {
      applyBundleSourceMap(absPath, v8Sm.data.sources, v8Sm.data.mappings, v8Sm.lineLengths, dumps);
      continue;
    }
    if (!inRepo) continue;
    const relExec = path.relative(repoRoot, absPath).replace(/\\/gu, "/");
    const isTsSource = /\.(?:ts|tsx)$/u.test(absPath);
    if (!isTsSource && fs.existsSync(`${absPath}.map`)) {
      let mappedAny = false;
      try {
        const map = JSON.parse(fs.readFileSync(`${absPath}.map`, "utf8"));
        if (Array.isArray(map.sources) && typeof map.mappings === "string") {
          const lineLengths = fs.readFileSync(absPath, "utf8").split("\n").map((l) => l.length);
          mappedAny = applyBundleSourceMap(absPath, map.sources, map.mappings, lineLengths, dumps);
        }
      } catch {
        mappedAny = false;
      }
      if (!mappedAny) unmappedFiles.push(relExec);
    } else if (!isTsSource) {
      applyDirectFileCoverage(relExec, absPath, dumps);
    } else {
      const rawText = fs.readFileSync(absPath, "utf8");
      if (dualIsBytePreservingStripTypes(url, rawText.length, JSON.stringify(dumps))) {
        applyDirectFileCoverage(relExec, absPath, dumps);
      } else {
        unmappedFiles.push(relExec);
      }
    }
  }

  const byCanonicalRel = new Map();
  for (const [canonical, st] of byCanonicalState.entries()) {
    const stats = summarizeLineCounts(st.text, st.mergedLineCounts, st.fnCoveredByKey, /\.(?:ts|tsx)$/u.test(canonical), canonical);
    if (stats.executableLines > 0) byCanonicalRel.set(canonical, stats);
  }
  return { byCanonicalRel, unmappedFiles: unmappedFiles.sort() };
}

function collectPackageProductionFiles(repoRoot, suite) {
  const results = [];
  const absDir = path.join(repoRoot, suite.srcDir);
  if (fs.existsSync(absDir)) {
    results.push(
      ...walkFiles(absDir, (name, full) => !isVendoredThirdPartyPath(full) && isProductionSourceCandidate(name, full, suite.extRe), COVERAGE_SKIP_DIRS)
        .map((full) => path.relative(repoRoot, full).replace(/\\/gu, "/")),
    );
  }
  if (suite.mbtDir && fs.existsSync(path.join(repoRoot, suite.mbtDir))) {
    results.push(
      ...walkFiles(
        path.join(repoRoot, suite.mbtDir),
        (name, full) => name.endsWith(".mbt") && !name.endsWith("_test.mbt") && !name.endsWith("_wbtest.mbt") && name !== "core_test.mbt" && !isVendoredThirdPartyPath(full),
        COVERAGE_SKIP_DIRS,
      ).map((full) => path.relative(repoRoot, full).replace(/\\/gu, "/")),
    );
  }
  return results;
}

function resolveTestPostgresBin() {
  const candidates = process.env.XMATRIX_TEST_POSTGRES_BIN?.trim() ? [process.env.XMATRIX_TEST_POSTGRES_BIN.trim()] : [];
  const cacheRoot = process.env.XMATRIX_TEST_POSTGRES_CACHE || path.join(os.homedir(), ".cache", "xmatrix-test-postgres");
  if (fs.existsSync(cacheRoot)) {
    for (const ent of fs.readdirSync(cacheRoot)) {
      if (!ent.startsWith(".") && fs.existsSync(path.join(cacheRoot, ent, ".complete"))) {
        candidates.push(path.join(cacheRoot, ent, "bin"));
      }
    }
  }
  const required = ["initdb", "pg_ctl", "createdb", "psql"];
  return candidates.find((binDir) => required.every((t) => fs.existsSync(path.join(binDir, t)))) ?? null;
}

function runUnitCoverageSuites(repoRoot, suiteNames) {
  const rootCovDir = fs.mkdtempSync(path.join(os.tmpdir(), "xmatrix-v8-cov-"));
  const mergedPassingDir = path.join(rootCovDir, "_passing");
  fs.mkdirSync(mergedPassingDir, { recursive: true });
  const suiteResults = {};
  const pgBin = resolveTestPostgresBin();
  const showProgress = process.stderr.isTTY || process.env.XMATRIX_COVERAGE_PROGRESS === "1";

  try {
    let dumpIndex = 0;
    for (const key of suiteNames) {
      const suite = SUITE_DEFINITIONS[key];
      if (!suite || !suite.testCmd) {
        suiteResults[key] = { pkgName: suite?.pkgName ?? key, exitCode: 1, unrunnable: true, durationMs: 0 };
        continue;
      }
      const suiteCovDir = path.join(rootCovDir, key);
      fs.mkdirSync(suiteCovDir, { recursive: true });
      const startedAt = Date.now();
      if (showProgress) process.stderr.write(`[dual-coverage] running ${suite.pkgName}...\n`);
      if (suite.buildCmd) {
        const buildRes = spawnSync(suite.buildCmd[0], suite.buildCmd[1], { cwd: repoRoot, env: process.env, stdio: "pipe", timeout: 120_000 });
        if ((buildRes.status ?? 1) !== 0) {
          suiteResults[key] = { pkgName: suite.pkgName, exitCode: buildRes.status ?? 1, buildFailed: true, durationMs: Date.now() - startedAt };
          continue;
        }
      }
      const env = { ...process.env, NODE_V8_COVERAGE: suiteCovDir, ...(pgBin ? { XMATRIX_TEST_POSTGRES_BIN: pgBin } : {}) };
      const res = spawnSync(suite.testCmd[0], suite.testCmd[1], { cwd: repoRoot, env, stdio: "pipe", timeout: key === "hub" ? 600_000 : 180_000 });
      let exitCode = res.status ?? 1;
      if (exitCode === 0 && suite.mbtDir && fs.existsSync(path.join(repoRoot, suite.mbtDir, "moon.mod"))) {
        const homeMoon = path.join(os.homedir(), ".moon", "bin", "moon");
        const moonRes = spawnSync(fs.existsSync(homeMoon) ? homeMoon : "moon", ["test", "--target", "js"], { cwd: path.join(repoRoot, suite.mbtDir), env, stdio: "pipe", timeout: 120_000 });
        if (!(moonRes.error && moonRes.error.code === "ENOENT") && (moonRes.status ?? 1) !== 0) exitCode = moonRes.status ?? 1;
      }
      const durationMs = Date.now() - startedAt;
      if (showProgress) process.stderr.write(`[dual-coverage] finished ${suite.pkgName} (exit=${exitCode}) in ${(durationMs / 1000).toFixed(1)}s\n`);
      suiteResults[key] = { pkgName: suite.pkgName, exitCode, durationMs };
      if (exitCode === 0) {
        for (const f of fs.readdirSync(suiteCovDir)) {
          if (f.endsWith(".json")) fs.renameSync(path.join(suiteCovDir, f), path.join(mergedPassingDir, `${dumpIndex++}-${f}`));
        }
      }
    }

    const { byCanonicalRel: v8Map, unmappedFiles } = aggregateV8CoverageDir(repoRoot, mergedPassingDir);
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
        const { total: sloc } = computeRuntimeExecutableLineMask(fs.readFileSync(path.join(repoRoot, rel), "utf8"), /\.(?:ts|tsx)$/u.test(rel), rel);
        if (sloc === 0) continue;
        pkgTotal += sloc;
        const cov = v8Map.get(rel);
        if (cov) {
          pkgCovered += Math.min(cov.coveredLines, sloc);
          if (cov.coveredLines > 0) pkgFilesCovered += 1;
          pkgFnsCovered += cov.coveredFns;
          pkgFnsTotal += cov.totalFns;
        }
      }
      byPackage[suite.pkgName] = {
        suite: key,
        executed: Boolean(suiteResults[key]),
        exitCode: suiteResults[key]?.exitCode ?? null,
        durationMs: suiteResults[key]?.durationMs ?? 0,
        prodFiles: prodFiles.length,
        filesTouchedByUnitTests: pkgFilesCovered,
        coveredSloc: pkgCovered,
        totalSloc: pkgTotal,
        lineCoveragePct: pkgTotal ? roundPct(pkgCovered / pkgTotal) : 0,
        meets60Pct: pkgTotal > 0 && pkgCovered * 100 >= pkgTotal * 60,
        target60GapSloc: Math.max(0, Math.ceil((pkgTotal * 60) / 100) - pkgCovered),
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
      unmappedFiles,
      coveredSloc: totalUnitCoveredSloc,
      totalSloc: totalUnitExecutableSloc,
      lineCoveragePct: totalUnitExecutableSloc ? roundPct(totalUnitCoveredSloc / totalUnitExecutableSloc) : 0,
      coveredFns: totalCoveredFns,
      totalFns,
      byPackage,
    };
  } finally {
    fs.rmSync(rootCovDir, { recursive: true, force: true });
  }
}

/** @testonly */
export function computeSuperimposedCoverage(formalReport, unitReport) {
  return JSON.parse(dualComputeSuperimposedJson(JSON.stringify(formalReport), JSON.stringify(unitReport)));
}

function main() {
  const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
  const fastSuites = Object.entries(SUITE_DEFINITIONS).filter(([, d]) => Boolean(d.testCmd) && d.fast).map(([n]) => n);
  const fullSuites = Object.entries(SUITE_DEFINITIONS).filter(([, d]) => Boolean(d.testCmd)).map(([n]) => n);
  const opts = JSON.parse(dualParseCliArgsJson(process.argv.slice(2), fastSuites, fullSuites));
  if (!opts.ok) {
    console.error(opts.error);
    process.exit(1);
  }
  const formal = collectFormalCoverageReport(repoRoot, { withWitness: true, withProve: true });
  const unit = runUnitCoverageSuites(repoRoot, opts.selectedSuites);
  const superimposed = computeSuperimposedCoverage(formal, unit);
  const unmeasuredModules = UNMEASURED_NATIVE_MODULES
    .filter((m) => fs.existsSync(path.join(repoRoot, m.srcDir)))
    .map((m) => ({ ...m, status: "unmeasured" }));
  const report = { schemaVersion: 1, generatedAt: new Date().toISOString(), mode: opts.mode, formal, unit, superimposed, unmeasuredModules };

  if (opts.json) process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
  else console.log(dualFormatMarkdownReport(JSON.stringify(report)));

  if (opts.checkRatchet) {
    const ratchet = JSON.parse(fs.readFileSync(path.join(repoRoot, "scripts", "coverage-ratchet.json"), "utf8"));
    const formalFailures = evaluateFormalRatchet(formal, ratchet, { requireZ3: true, requireProve: true });
    const failures = JSON.parse(
      dualEvaluateRatchetJson(JSON.stringify(report), JSON.stringify(ratchet), opts.mode, opts.isPartialSubset, JSON.stringify(formalFailures)),
    );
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
