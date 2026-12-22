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

const UNMEASURED_NATIVE_MODULES = [
  {
    pkgName: "@xmatrix/cli-rs",
    srcDir: "packages/cli-rs/src",
    tier: "Native (Rust)",
    reason: "cargo-llvm-cov not yet wired into dual-coverage",
  },
  {
    pkgName: "@xmatrix/ios",
    srcDir: "apps/ios",
    tier: "Native (Swift)",
    reason: "Xcode llvm-cov requires macOS runner",
  },
  {
    pkgName: "@xmatrix/android",
    srcDir: "apps/android",
    tier: "Native (Kotlin)",
    reason: "JaCoCo/Kover not yet wired into dual-coverage",
  },
];

const SUITE_DEFINITIONS = {
  "core-mbt-bridge": {
    pkgName: "@xmatrix/core-mbt (bridge)",
    srcDir: "packages/core-mbt/src",
    distDir: "packages/core-mbt/dist",
    extRe: /\.(?:ts|tsx)$/u,
    buildCmd: ["pnpm", ["--filter", "@xmatrix/core-mbt", "build"]],
    testCmd: null, // Exercised by protocol/web/hub consumer suites
    fast: false,
  },
  protocol: {
    pkgName: "@xmatrix/protocol",
    srcDir: "packages/protocol/src",
    mbtDir: "packages/protocol/mbt",
    distDir: "packages/protocol/dist",
    extRe: /\.(?:ts|tsx)$/u,
    buildCmd: ["pnpm", ["--filter", "@xmatrix/protocol", "build"]],
    testCmd: ["node", ["packages/protocol/scripts/run-tests.mjs"]],
    fast: true,
  },
  billing: {
    pkgName: "@xmatrix/billing",
    srcDir: "packages/billing/src",
    mbtDir: "packages/billing/mbt",
    distDir: "packages/billing/dist",
    extRe: /\.(?:ts|tsx)$/u,
    buildCmd: ["pnpm", ["--filter", "@xmatrix/billing", "build"]],
    testCmd: ["pnpm", ["--filter", "@xmatrix/billing", "exec", "node", "--test", "test/*.test.mjs"]],
    fast: true,
  },
  "billing-official": {
    pkgName: "@xmatrix/billing-official",
    srcDir: "packages/billing-official/src",
    mbtDir: "packages/billing-official/mbt",
    distDir: "packages/billing-official/dist",
    extRe: /\.(?:ts|tsx)$/u,
    buildCmd: ["pnpm", ["--filter", "@xmatrix/billing-official", "build"]],
    testCmd: ["pnpm", ["--filter", "@xmatrix/billing-official", "exec", "node", "--test", "test/official-billing.test.mjs"]],
    fast: true,
  },
  db: {
    pkgName: "@xmatrix/db",
    srcDir: "packages/db/src",
    mbtDir: "packages/db/mbt",
    distDir: "packages/db/dist",
    extRe: /\.(?:ts|tsx)$/u,
    buildCmd: ["pnpm", ["--filter", "@xmatrix/db", "build"]],
    testCmd: ["node", ["packages/db/scripts/package-tests.mjs"]],
    fast: true,
  },
  "decision-model": {
    pkgName: "@xmatrix/decision-model",
    srcDir: "packages/decision-model/src",
    mbtDir: "packages/decision-model/mbt",
    distDir: "packages/decision-model/src",
    extRe: /\.(?:ts|tsx|mjs)$/u,
    buildCmd: null,
    testCmd: ["node", ["--test", "scripts/jev-evaluate.test.mjs"]],
    fast: true,
  },
  "chrome-extension": {
    pkgName: "@xmatrix/chrome-extension",
    srcDir: "apps/chrome-extension",
    mbtDir: "apps/chrome-extension/mbt",
    distDir: "apps/chrome-extension",
    extRe: /\.(?:ts|tsx|js|mjs)$/u,
    buildCmd: null,
    testCmd: ["pnpm", ["--filter", "@xmatrix/chrome-extension", "test"]],
    fast: true,
  },
  desktop: {
    pkgName: "@xmatrix/desktop",
    srcDir: "apps/desktop/src",
    mbtDir: "apps/desktop/mbt",
    distDir: "apps/desktop/src",
    extRe: /\.(?:ts|tsx|cjs|mjs)$/u,
    buildCmd: null,
    testCmd: ["pnpm", ["--filter", "@xmatrix/desktop", "test"]],
    fast: true,
  },
  web: {
    pkgName: "@xmatrix/web",
    srcDir: "apps/web/src",
    mbtDir: "apps/web/mbt",
    distDir: "apps/web/src",
    extRe: /\.(?:ts|tsx)$/u,
    buildCmd: null,
    testCmd: ["pnpm", ["--filter", "@xmatrix/web", "test:ci"]],
    fast: true,
  },
  hub: {
    pkgName: "@xmatrix/hub",
    srcDir: "packages/hub/src",
    mbtDir: "packages/hub/mbt",
    distDir: "packages/hub/src",
    extRe: /\.(?:ts|tsx)$/u,
    buildCmd: ["pnpm", ["--filter", "@xmatrix/protocol", "build"]],
    testCmd: ["pnpm", ["--filter", "@xmatrix/hub", "test:ci"]],
    fast: false,
  },
};

const VLQ_CHAR_CODE_TO_INT = (() => {
  const table = new Int8Array(128).fill(-1);
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
  for (let i = 0; i < alphabet.length; i += 1) {
    table[alphabet.charCodeAt(i)] = i;
  }
  return table;
})();

/**
 * Decode a Source Map v3 `mappings` string together with generated JS `lineLengths`
 * into an ordered array of `{ genOffset, srcIdx, origLine }` segments (0-indexed).
 * Pass `targetSourceIdx = null` to decode all sources in a single linear pass.
 */
/** @testonly */
export function decodeSourceMapSegments(mappings, lineLengths, targetSourceIdx = 0) {
  const genLineStarts = new Int32Array(lineLengths.length);
  let off = 0;
  for (let i = 0; i < lineLengths.length; i += 1) {
    genLineStarts[i] = off;
    off += lineLengths[i] + 1;
  }

  const segments = [];
  let genLine = 0;
  let genCol = 0;
  let srcIdx = 0;
  let origLine = 0;
  let origCol = 0;
  let i = 0;
  const len = mappings.length;

  function readVlq() {
    let result = 0;
    let shift = 0;
    while (i < len) {
      const code = mappings.charCodeAt(i);
      const digit = code < 128 ? VLQ_CHAR_CODE_TO_INT[code] : -1;
      if (digit < 0) return null;
      i += 1;
      const cont = (digit & 32) !== 0;
      result += (digit & 31) << shift;
      shift += 5;
      if (!cont) break;
    }
    const neg = (result & 1) === 1;
    const val = result >> 1;
    return neg ? -val : val;
  }

  while (i < len) {
    const ch = mappings.charCodeAt(i);
    if (ch === 59) {
      // ';'
      genLine += 1;
      genCol = 0;
      i += 1;
      continue;
    }
    if (ch === 44) {
      // ','
      i += 1;
      continue;
    }
    const dGenCol = readVlq();
    if (dGenCol === null) break;
    genCol += dGenCol;
    if (i < len) {
      const nextCh = mappings.charCodeAt(i);
      if (nextCh !== 44 && nextCh !== 59) {
        const dSrc = readVlq();
        const dOrigLine = readVlq();
        const dOrigCol = readVlq();
        if (dSrc === null || dOrigLine === null || dOrigCol === null) break;
        srcIdx += dSrc;
        origLine += dOrigLine;
        origCol += dOrigCol;
        if (i < len) {
          const nameCh = mappings.charCodeAt(i);
          if (nameCh !== 44 && nameCh !== 59) {
            readVlq(); // optional name index
          }
        }
        if ((targetSourceIdx === null || srcIdx === targetSourceIdx) && genLine < genLineStarts.length) {
          segments.push({
            genOffset: genLineStarts[genLine] + genCol,
            srcIdx,
            origLine,
          });
        }
      }
    }
  }
  return segments;
}

function lowerBoundSegment(segments, targetOffset) {
  let lo = 0;
  let hi = segments.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (segments[mid].genOffset < targetOffset) lo = mid + 1;
    else hi = mid;
  }
  return lo;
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
  if (node.kind === ts.SyntaxKind.JsxText && node.containsOnlyTriviaWhiteSpaces) {
    return true;
  }
  if (node.kind === ts.SyntaxKind.ExportSpecifier && node.isTypeOnly) {
    return true;
  }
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
  if (ts.canHaveModifiers(node)) {
    const mods = ts.getModifiers(node);
    if (mods?.some((m) => m.kind === ts.SyntaxKind.DeclareKeyword)) {
      return true;
    }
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

/**
 * Compute the exact static mask of runtime-executable lines for a JS/TS/TSX source file
 * using the official TypeScript AST (`ts.createSourceFile`). Pure function of `sourceText`:
 * completely invariant to optional semicolons, blank lines, bundler tree-shaking, or which
 * test suites ran (`--fast` vs `--full`). Excludes comments, blank lines, lone punctuation,
 * `import` declarations, and compile-time-only TypeScript `interface`/`type`/`declare` nodes.
 */
function countBraceDeltaOutsideStrings(line) {
  let delta = 0;
  let inStr = false;
  let quote = "";
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (inStr) {
      if (ch === "\\") {
        i += 1;
      } else if (ch === quote) {
        inStr = false;
      }
      continue;
    }
    if (ch === "/" && line[i + 1] === "/") break;
    if (ch === '"' || ch === "'") {
      inStr = true;
      quote = ch;
    } else if (ch === "{") {
      delta += 1;
    } else if (ch === "}") {
      delta -= 1;
    }
  }
  return delta;
}

const DEFAULT_REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const moonBitGeneratedMapLinesCache = new Map();

function getGeneratedSourceMapLineSetForMbt(filePath) {
  if (!filePath || typeof filePath !== "string" || !filePath.endsWith(".mbt")) return null;
  const absMbt = path.isAbsolute(filePath) ? path.normalize(filePath) : path.resolve(DEFAULT_REPO_ROOT, filePath);
  const normPosix = absMbt.replace(/\\/gu, "/");
  const mbtMarkerIdx = normPosix.indexOf("/mbt/");
  if (mbtMarkerIdx === -1) return null;
  const pkgDir = absMbt.slice(0, mbtMarkerIdx);
  const genDir = path.join(pkgDir, "src", "generated");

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
          const segs = decodeSourceMapSegments(map.mappings, lineLengths, null);
          const resolvedSources = map.sources.map((raw) => resolveSourceMapTargetPath(jsPath, raw));
          for (const seg of segs) {
            const origAbs = resolvedSources[seg.srcIdx];
            if (!origAbs || !origAbs.endsWith(".mbt")) continue;
            let set = byMbtAbs.get(origAbs);
            if (!set) {
              set = new Set();
              byMbtAbs.set(origAbs, set);
            }
            set.add(seg.origLine);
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

function computeMoonBitExecutableLineMask(sourceText, filePath = "") {
  const lines = sourceText.split("\n");
  const mask = new Uint8Array(lines.length);
  let inFnSig = false;
  let fnBodyDepth = 0;

  for (let i = 0; i < lines.length; i += 1) {
    const trimmed = lines[i].trim();
    if (!trimmed || trimmed.startsWith("//") || trimmed.startsWith("#")) continue;

    if (fnBodyDepth === 0 && !inFnSig) {
      if (/^(?:pub(?:\([^)]*\))?\s+)?fn\b/u.test(trimmed)) {
        const delta = countBraceDeltaOutsideStrings(trimmed);
        if (delta > 0) {
          fnBodyDepth = delta;
        } else {
          inFnSig = true;
        }
      }
      continue;
    }

    if (inFnSig) {
      const delta = countBraceDeltaOutsideStrings(trimmed);
      if (delta > 0) {
        fnBodyDepth = delta;
        inFnSig = false;
      }
      continue;
    }

    const delta = countBraceDeltaOutsideStrings(trimmed);
    const isStructuralOnly =
      /^[}\]),;]+$/u.test(trimmed) ||
      /^\}\s*else(?:\s+if\b.*)?\s*\{$/u.test(trimmed) ||
      /^else\s*\{$/u.test(trimmed);
    if (!isStructuralOnly) {
      mask[i] = 1;
    }
    fnBodyDepth = Math.max(0, fnBodyDepth + delta);
  }

  const mappedLines = getGeneratedSourceMapLineSetForMbt(filePath);
  if (mappedLines && mappedLines.size > 0) {
    for (let i = 0; i < lines.length; i += 1) {
      if (mask[i] === 1 && !mappedLines.has(i)) {
        mask[i] = 0;
      }
    }
  }

  let total = 0;
  for (let i = 0; i < lines.length; i += 1) total += mask[i];
  return { mask, total };
}

/** @testonly */
export function computeRuntimeExecutableLineMask(sourceText, isTypeScript = true, filePath = "") {
  if (typeof filePath === "string" && filePath.endsWith(".mbt")) {
    return computeMoonBitExecutableLineMask(sourceText, filePath);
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
    if (mask[ln] === 1 && mergedLineCounts[ln] > 0) {
      coveredLines += 1;
    }
  }
  let coveredFns = 0;
  for (const hit of fnCoveredByKey.values()) {
    if (hit) coveredFns += 1;
  }
  return { coveredLines, executableLines: total, coveredFns, totalFns: fnCoveredByKey.size };
}

function collectSortedDumpRanges(functionsList, fnCoveredByKey) {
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
  return dumpRanges;
}

function normalizeFunctionDumps(functionDumps) {
  if (Array.isArray(functionDumps) && functionDumps.length > 0 && !Array.isArray(functionDumps[0])) {
    return [functionDumps];
  }
  return functionDumps || [];
}

function projectV8DumpsOntoDirectLines(sourceText, functionDumps, mergedLineCounts, fnCoveredByKey) {
  const lines = sourceText.split("\n");
  const lineStarts = new Int32Array(lines.length);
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
  const dumpLineCounts = new Int32Array(lines.length);
  for (const functionsList of normalizeFunctionDumps(functionDumps)) {
    const dumpRanges = collectSortedDumpRanges(functionsList, fnCoveredByKey);
    dumpLineCounts.fill(-1);
    for (const r of dumpRanges) {
      if (r.endOffset <= r.startOffset) continue;
      const startLine = offsetToLine(r.startOffset);
      const endLine = offsetToLine(Math.max(r.startOffset, r.endOffset - 1));
      for (let ln = startLine; ln <= endLine; ln += 1) {
        dumpLineCounts[ln] = r.count;
      }
    }
    for (let ln = 0; ln < lines.length; ln += 1) {
      if (dumpLineCounts[ln] > mergedLineCounts[ln]) {
        mergedLineCounts[ln] = dumpLineCounts[ln];
      }
    }
  }
}

function projectV8DumpsOntoSegments(segments, dumps, onSegmentHit, onFnMap = null) {
  const segCounts = new Int32Array(segments.length);
  for (const functionsList of normalizeFunctionDumps(dumps)) {
    const fnMap = new Map();
    const dumpRanges = collectSortedDumpRanges(functionsList, fnMap);
    segCounts.fill(-1);
    for (const r of dumpRanges) {
      if (r.endOffset <= r.startOffset) continue;
      const startIdx = lowerBoundSegment(segments, r.startOffset);
      const endIdx = lowerBoundSegment(segments, r.endOffset);
      for (let s = startIdx; s < endIdx; s += 1) {
        segCounts[s] = r.count;
      }
    }
    for (let s = 0; s < segments.length; s += 1) {
      const cnt = segCounts[s];
      if (cnt >= 0) onSegmentHit(segments[s], cnt);
    }
    if (onFnMap) onFnMap(fnMap);
  }
}

/**
 * Compute exact original-source line coverage by projecting V8 generated-JS byte
 * offsets through a Source Map v3 (`mappings` + generated `lineLengths`).
 * Shares the exact same `projectV8DumpsOntoSegments` engine as production aggregation.
 */
/** @testonly */
export function computeSourceMappedLineCoverage(
  origSourceText,
  functionDumps,
  { mappings, lineLengths, sourceIdx = 0, filePath = "" },
) {
  const segments = decodeSourceMapSegments(mappings, lineLengths, sourceIdx);
  const lineCount = origSourceText.split("\n").length;
  const mergedLineCounts = new Int32Array(lineCount).fill(-1);
  const fnCoveredByKey = new Map();
  projectV8DumpsOntoSegments(
    segments,
    functionDumps,
    (seg, cnt) => {
      if (seg.origLine >= 0 && seg.origLine < lineCount && cnt > mergedLineCounts[seg.origLine]) {
        mergedLineCounts[seg.origLine] = cnt;
      }
    },
    (fnMap) => {
      for (const [k, hit] of fnMap.entries()) {
        fnCoveredByKey.set(k, Boolean(fnCoveredByKey.get(k)) || hit);
      }
    },
  );
  return summarizeLineCounts(origSourceText, mergedLineCounts, fnCoveredByKey, !filePath.endsWith(".mbt"), filePath);
}

/**
 * Compute per-line execution coverage from V8 coverage dumps for one directly-executed JS/TS file.
 * Shares the exact same `projectV8DumpsOntoDirectLines` engine as production aggregation.
 */
/** @testonly */
export function computeFileLineCoverage(sourceText, functionDumps) {
  const lineCount = sourceText.split("\n").length;
  const mergedLineCounts = new Int32Array(lineCount).fill(-1);
  const fnCoveredByKey = new Map();
  projectV8DumpsOntoDirectLines(sourceText, functionDumps, mergedLineCounts, fnCoveredByKey);
  return summarizeLineCounts(sourceText, mergedLineCounts, fnCoveredByKey);
}

function isBytePreservingStripTypes(url, rawLen, functionDumps) {
  let maxEnd = 0;
  for (const fns of functionDumps) {
    for (const fn of fns) {
      for (const r of fn.ranges || []) {
        if (r.endOffset > maxEnd) maxEnd = r.endOffset;
      }
    }
  }
  const footerWithNl = `\n//# sourceURL=${url}\n`.length;
  const footerNoTrail = `\n//# sourceURL=${url}`.length;
  return (
    maxEnd === rawLen ||
    maxEnd === rawLen + footerWithNl ||
    maxEnd === rawLen + footerNoTrail
  );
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

/**
 * Merge all V8 JSON coverage dumps produced in `covDir` for files belonging to `repoRoot`.
 * Uses Source Map v3 VLQ projection whenever available — including prebundled files in
 * `os.tmpdir()` (e.g. Hub's `prebundle-worker.mjs`) whose inline source map points back
 * inside `repoRoot`. Marks transpiled `.ts`/`.tsx` files without source maps as `unmapped`
 * (fail closed, 0 lines credited).
 */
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
    const smCache = payload["source-map-cache"] || {};
    for (const [url, entry] of Object.entries(smCache)) {
      if (entry?.data?.mappings && Array.isArray(entry.lineLengths)) {
        sourceMapCacheByUrl.set(url, entry);
      }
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
      const hasSm = sourceMapCacheByUrl.has(entry.url);
      if (!inRepo && !hasSm) continue;
      if (inRepo && !fs.existsSync(absPath)) continue;

      if (!byExecutedUrl.has(entry.url)) {
        byExecutedUrl.set(entry.url, { absPath, inRepo, dumps: [] });
      }
      byExecutedUrl.get(entry.url).dumps.push(entry.functions || []);
    }
  }

  const byCanonicalState = new Map();
  const unmappedFiles = [];

  function getCanonicalState(canonical, absFile) {
    let st = byCanonicalState.get(canonical);
    if (!st) {
      const text = fs.readFileSync(absFile, "utf8");
      const lineCount = text.split("\n").length;
      st = {
        text,
        mergedLineCounts: new Int32Array(lineCount).fill(-1),
        fnCoveredByKey: new Map(),
      };
      byCanonicalState.set(canonical, st);
    }
    return st;
  }

  function applyBundleSourceMap(absPath, sources, mappings, lineLengths, dumps) {
    const srcStates = Array.from({ length: sources.length }, () => null);
    let anyInRepo = false;
    for (let sIdx = 0; sIdx < sources.length; sIdx += 1) {
      const origAbs = resolveSourceMapTargetPath(absPath, sources[sIdx]);
      if (!origAbs || !origAbs.startsWith(repoRoot) || origAbs.includes("/node_modules/")) continue;
      if (!fs.existsSync(origAbs)) continue;
      const canonical = path.relative(repoRoot, origAbs).replace(/\\/gu, "/");
      srcStates[sIdx] = getCanonicalState(canonical, origAbs);
      anyInRepo = true;
    }
    if (!anyInRepo) return false;

    const segments = decodeSourceMapSegments(mappings, lineLengths, null);
    if (segments.length === 0) return false;

    // Project all V8 dumps in a single pass across all bundle sources using the shared projection engine.
    projectV8DumpsOntoSegments(
      segments,
      dumps,
      (seg, cnt) => {
        const st = srcStates[seg.srcIdx];
        if (!st) return;
        if (seg.origLine >= 0 && seg.origLine < st.mergedLineCounts.length && cnt > st.mergedLineCounts[seg.origLine]) {
          st.mergedLineCounts[seg.origLine] = cnt;
        }
      },
      sources.length === 1 && srcStates[0]
        ? (fnMap) => {
            for (const [k, hit] of fnMap.entries()) {
              srcStates[0].fnCoveredByKey.set(k, Boolean(srcStates[0].fnCoveredByKey.get(k)) || hit);
            }
          }
        : null,
    );
    return true;
  }

  function applyDirectFileCoverage(canonical, absFile, dumps) {
    const st = getCanonicalState(canonical, absFile);
    projectV8DumpsOntoDirectLines(st.text, dumps, st.mergedLineCounts, st.fnCoveredByKey);
  }

  for (const [url, { absPath, inRepo, dumps }] of byExecutedUrl.entries()) {
    const v8Sm = sourceMapCacheByUrl.get(url);

    if (v8Sm && Array.isArray(v8Sm.data?.sources)) {
      // Case 1: In-memory transpiled TS/TSX or temp-dir prebundle with V8 inline source map.
      applyBundleSourceMap(absPath, v8Sm.data.sources, v8Sm.data.mappings, v8Sm.lineLengths, dumps);
      continue;
    }

    if (!inRepo) continue;
    const relExec = path.relative(repoRoot, absPath).replace(/\\/gu, "/");
    const isTsSource = /\.(?:ts|tsx)$/u.test(absPath);

    if (!isTsSource && fs.existsSync(`${absPath}.map`)) {
      // Case 2: Compiled `dist/*.js` with sibling `.js.map` (exact VLQ projection onto `src/*.ts`).
      let mappedAny = false;
      try {
        const map = JSON.parse(fs.readFileSync(`${absPath}.map`, "utf8"));
        if (Array.isArray(map.sources) && typeof map.mappings === "string") {
          const genText = fs.readFileSync(absPath, "utf8");
          const lineLengths = genText.split("\n").map((l) => l.length);
          mappedAny = applyBundleSourceMap(absPath, map.sources, map.mappings, lineLengths, dumps);
        }
      } catch {
        mappedAny = false;
      }
      if (!mappedAny) unmappedFiles.push(relExec);
    } else if (!isTsSource) {
      // Case 3: Native JS/MJS/CJS executed directly.
      applyDirectFileCoverage(relExec, absPath, dumps);
    } else {
      // Case 4: `.ts`/`.tsx` without a source map: allow ONLY byte-preserving Node `--experimental-strip-types`.
      const rawText = fs.readFileSync(absPath, "utf8");
      if (isBytePreservingStripTypes(url, rawText.length, dumps)) {
        applyDirectFileCoverage(relExec, absPath, dumps);
      } else {
        unmappedFiles.push(relExec);
      }
    }
  }

  const byCanonicalRel = new Map();
  for (const [canonical, st] of byCanonicalState.entries()) {
    const isTs = /\.(?:ts|tsx)$/u.test(canonical);
    const stats = summarizeLineCounts(st.text, st.mergedLineCounts, st.fnCoveredByKey, isTs, canonical);
    if (stats.executableLines > 0) {
      byCanonicalRel.set(canonical, stats);
    }
  }
  return { byCanonicalRel, unmappedFiles: unmappedFiles.sort() };
}

function collectPackageProductionFiles(repoRoot, suite) {
  const results = [];
  const absDir = path.join(repoRoot, suite.srcDir);
  if (fs.existsSync(absDir)) {
    results.push(
      ...walkFiles(
        absDir,
        (name, full) =>
          !isVendoredThirdPartyPath(full) && isProductionSourceCandidate(name, full, suite.extRe),
        COVERAGE_SKIP_DIRS,
      ).map((full) => path.relative(repoRoot, full).replace(/\\/gu, "/")),
    );
  }
  if (suite.mbtDir) {
    const absMbt = path.join(repoRoot, suite.mbtDir);
    if (fs.existsSync(absMbt)) {
      results.push(
        ...walkFiles(
          absMbt,
          (name, full) =>
            name.endsWith(".mbt") &&
            !name.endsWith("_test.mbt") &&
            !name.endsWith("_wbtest.mbt") &&
            name !== "core_test.mbt" &&
            !isVendoredThirdPartyPath(full),
          COVERAGE_SKIP_DIRS,
        ).map((full) => path.relative(repoRoot, full).replace(/\\/gu, "/")),
      );
    }
  }
  return results;
}

function resolveTestPostgresBin() {
  const candidates = [];
  if (process.env.XMATRIX_TEST_POSTGRES_BIN?.trim()) {
    candidates.push(process.env.XMATRIX_TEST_POSTGRES_BIN.trim());
  }
  const cacheRoot =
    process.env.XMATRIX_TEST_POSTGRES_CACHE ||
    path.join(os.homedir(), ".cache", "xmatrix-test-postgres");
  if (fs.existsSync(cacheRoot)) {
    for (const ent of fs.readdirSync(cacheRoot)) {
      if (ent.startsWith(".")) continue;
      const entryDir = path.join(cacheRoot, ent);
      if (fs.existsSync(path.join(entryDir, ".complete"))) {
        candidates.push(path.join(entryDir, "bin"));
      }
    }
  }
  const requiredTools = ["initdb", "pg_ctl", "createdb", "psql"];
  for (const binDir of candidates) {
    if (requiredTools.every((t) => fs.existsSync(path.join(binDir, t)))) {
      return binDir;
    }
  }
  return null;
}

function runUnitCoverageSuites(repoRoot, suiteNames) {
  const rootCovDir = fs.mkdtempSync(path.join(os.tmpdir(), "xmatrix-v8-cov-"));
  const mergedPassingDir = path.join(rootCovDir, "_passing");
  fs.mkdirSync(mergedPassingDir, { recursive: true });
  const suiteResults = {};
  const pgBin = resolveTestPostgresBin();

  try {
    let dumpIndex = 0;
    for (const key of suiteNames) {
      const suite = SUITE_DEFINITIONS[key];
      if (!suite || !suite.testCmd) {
        suiteResults[key] = {
          pkgName: suite?.pkgName ?? key,
          exitCode: 1,
          unrunnable: true,
          durationMs: 0,
        };
        continue;
      }
      const suiteCovDir = path.join(rootCovDir, key);
      fs.mkdirSync(suiteCovDir, { recursive: true });
      const startedAt = Date.now();
      if (process.stderr.isTTY || process.env.XMATRIX_COVERAGE_PROGRESS === "1") {
        process.stderr.write(`[dual-coverage] running ${suite.pkgName}...\n`);
      }
      if (suite.buildCmd) {
        const buildRes = spawnSync(suite.buildCmd[0], suite.buildCmd[1], {
          cwd: repoRoot,
          env: process.env,
          stdio: "pipe",
          timeout: 120_000,
        });
        const buildExit = buildRes.status ?? 1;
        if (buildExit !== 0) {
          const durationMs = Date.now() - startedAt;
          if (process.stderr.isTTY || process.env.XMATRIX_COVERAGE_PROGRESS === "1") {
            process.stderr.write(
              `[dual-coverage] build failed for ${suite.pkgName} (exit=${buildExit}) in ${(durationMs / 1000).toFixed(1)}s\n`,
            );
          }
          suiteResults[key] = {
            pkgName: suite.pkgName,
            exitCode: buildExit,
            buildFailed: true,
            durationMs,
          };
          continue;
        }
      }
      const env = {
        ...process.env,
        NODE_V8_COVERAGE: suiteCovDir,
        ...(pgBin ? { XMATRIX_TEST_POSTGRES_BIN: pgBin } : {}),
      };
      const res = spawnSync(suite.testCmd[0], suite.testCmd[1], {
        cwd: repoRoot,
        env,
        stdio: "pipe",
        timeout: key === "hub" ? 600_000 : 180_000,
      });
      let exitCode = res.status ?? 1;
      if (exitCode === 0 && suite.mbtDir) {
        const absMbtMod = path.join(repoRoot, suite.mbtDir, "moon.mod");
        if (fs.existsSync(absMbtMod)) {
          const homeMoon = path.join(os.homedir(), ".moon", "bin", "moon");
          const moonBin = fs.existsSync(homeMoon) ? homeMoon : "moon";
          const moonRes = spawnSync(moonBin, ["test", "--target", "js"], {
            cwd: path.join(repoRoot, suite.mbtDir),
            env,
            stdio: "pipe",
            timeout: 120_000,
          });
          if (moonRes.error && moonRes.error.code === "ENOENT") {
            // Hosted jobs without Moon toolchain keep TS/JS V8 coverage only.
          } else if ((moonRes.status ?? 1) !== 0) {
            exitCode = moonRes.status ?? 1;
          }
        }
      }
      const durationMs = Date.now() - startedAt;
      if (process.stderr.isTTY || process.env.XMATRIX_COVERAGE_PROGRESS === "1") {
        process.stderr.write(
          `[dual-coverage] finished ${suite.pkgName} (exit=${exitCode}) in ${(durationMs / 1000).toFixed(1)}s\n`,
        );
      }
      suiteResults[key] = {
        pkgName: suite.pkgName,
        exitCode,
        durationMs,
      };
      // Fail closed: ONLY passing suites (`exitCode === 0`) contribute V8 coverage dumps.
      if (exitCode === 0) {
        for (const f of fs.readdirSync(suiteCovDir)) {
          if (!f.endsWith(".json")) continue;
          fs.renameSync(
            path.join(suiteCovDir, f),
            path.join(mergedPassingDir, `${dumpIndex++}-${f}`),
          );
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
        const abs = path.join(repoRoot, rel);
        const isTs = /\.(?:ts|tsx)$/u.test(rel);
        const { total: sloc } = computeRuntimeExecutableLineMask(fs.readFileSync(abs, "utf8"), isTs, rel);
        if (sloc === 0) continue;
        // Static runtime-executable denominator is 100% invariant to whether the file was
        // imported/executed (`--fast` vs `--full`), and `coveredLines` is strictly a subset.
        pkgTotal += sloc;
        const cov = v8Map.get(rel);
        if (cov) {
          pkgCovered += Math.min(cov.coveredLines, sloc);
          if (cov.coveredLines > 0) pkgFilesCovered += 1;
          pkgFnsCovered += cov.coveredFns;
          pkgFnsTotal += cov.totalFns;
        }
      }

      const ran = Boolean(suiteResults[key]);
      const meets60Pct = pkgTotal > 0 && pkgCovered * 100 >= pkgTotal * 60;
      const target60GapSloc = Math.max(0, Math.ceil((pkgTotal * 60) / 100) - pkgCovered);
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
        meets60Pct,
        target60GapSloc,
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

/**
 * Combine Formal Verification Coverage (F) and Unit Test Coverage (U) into exact
 * non-double-counted Superimposed Coverage (F ∪ U).
 *
 * Fail-closed gate: Formal SLOC receives credit ONLY when:
 *   - zero hygiene violations & zero tautology ensures & zero unconstrained struct fields
 *   - Z3 solver was actually available and verified 100% of constrained preconditions SAT
 *     (0 UNSAT, 0 unknown, 0 skipped)
 *   - `moon prove --deny-warn` passed on the current source tree
 */
/** @testonly */
export function computeSuperimposedCoverage(formalReport, unitReport) {
  const v = formalReport.vacuity;
  const formalVerified =
    formalReport.hygieneViolations.length === 0 &&
    formalReport.contracts.tautologyEnsures.length === 0 &&
    (formalReport.contracts.unconstrainedStructFields?.length ?? 0) === 0 &&
    v.z3Available === true &&
    v.vacuousFunctions.length === 0 &&
    (v.unknownFunctions?.length ?? 0) === 0 &&
    (v.skippedFunctions?.length ?? 0) === 0 &&
    v.satFunctions === (v.constrainedFunctions ?? v.checkedFunctions ?? v.satFunctions) &&
    formalReport.prove?.passed === true &&
    formalReport.prove?.artifactsInSync === true;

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
    "| Package | Tier | Executed | Covered SLOC | Total SLOC | Coverage % | ≥60% (unrounded) |",
    "| --- | --- | :---: | ---: | ---: | ---: | :---: |",
    `| \`@xmatrix/core-mbt\` | Formal (Z3) | yes | ${s.formalVerifiedSloc.toLocaleString()} | ${f.codebase.formalSloc.toLocaleString()} | ${s.formalVerifiedGatePassed ? "100.0%" : "0.0%"} | ${s.formalVerifiedGatePassed ? "yes" : "no"} |`,
  ];

  for (const [pkgName, data] of Object.entries(u.byPackage)) {
    const status = data.meets60Pct ? "yes" : `no (-${data.target60GapSloc.toLocaleString()})`;
    rows.push(
      `| \`${pkgName}\` | Unit (V8) | ${data.executed ? (data.exitCode === 0 ? "pass" : `exit ${data.exitCode}`) : "skipped"} | ${data.coveredSloc.toLocaleString()} | ${data.totalSloc.toLocaleString()} | ${data.lineCoveragePct}% | ${status} |`,
    );
  }
  for (const mod of report.unmeasuredModules || []) {
    rows.push(
      `| \`${mod.pkgName}\` | ${mod.tier} | unmeasured | — | — | unmeasured | unmeasured (${mod.reason}) |`,
    );
  }
  return rows.join("\n");
}

function collectUnmeasuredNativeModules(repoRoot) {
  return UNMEASURED_NATIVE_MODULES.filter((m) => fs.existsSync(path.join(repoRoot, m.srcDir))).map(
    (m) => ({
      pkgName: m.pkgName,
      srcDir: m.srcDir,
      tier: m.tier,
      status: "unmeasured",
      reason: m.reason,
    }),
  );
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
      const parsed = arg.slice("--suites=".length).split(",").map((s) => s.trim()).filter(Boolean);
      if (parsed.length === 0) {
        console.error("Error: --suites requires at least one suite name (empty or comma-only list rejected).");
        process.exit(1);
      }
      suites = parsed;
    }
  }
  const selectedSuites =
    suites ||
    Object.entries(SUITE_DEFINITIONS)
      .filter(([, def]) => Boolean(def.testCmd) && (mode === "full" || def.fast))
      .map(([name]) => name);
  return { mode, selectedSuites, isPartialSubset: Boolean(suites), json, markdown, checkRatchet };
}

function main() {
  const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
  const opts = parseCliArgs(process.argv.slice(2));
  const formal = collectFormalCoverageReport(repoRoot, { withWitness: true, withProve: true });
  const unit = runUnitCoverageSuites(repoRoot, opts.selectedSuites);
  const superimposed = computeSuperimposedCoverage(formal, unit);
  const unmeasuredModules = collectUnmeasuredNativeModules(repoRoot);
  const report = {
    schemaVersion: 1,
    generatedAt: new Date().toISOString(),
    mode: opts.mode,
    formal,
    unit,
    superimposed,
    unmeasuredModules,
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
    const failures = evaluateFormalRatchet(formal, ratchet, { requireZ3: true, requireProve: true });
    if (!superimposed.formalVerifiedGatePassed) {
      failures.push("formal verification fail-closed credit gate did not pass");
    }
    for (const [suiteKey, res] of Object.entries(unit.suiteResults)) {
      if (res.exitCode !== 0) {
        failures.push(`unit suite '${suiteKey}' failed with exit=${res.exitCode}`);
      }
    }
    if (!opts.isPartialSubset && ratchet.dual) {
      const minGlobalPct =
        opts.mode === "full"
          ? (ratchet.dual.minSuperimposedFullPct ?? ratchet.dual.minSuperimposedFastPct)
          : ratchet.dual.minSuperimposedFastPct;
      if (
        typeof minGlobalPct === "number" &&
        (superimposed.totalInScopeSloc === 0 ||
          superimposed.superimposedCoveredSloc * 100 < superimposed.totalInScopeSloc * minGlobalPct)
      ) {
        failures.push(
          `superimposed coverage (${opts.mode}): ${superimposed.superimposedCoveredSloc}/${superimposed.totalInScopeSloc} (${superimposed.superimposedCoveragePct}%) < min ${minGlobalPct}% (unrounded)`,
        );
      }
    }
    const pkgFloors =
      opts.mode === "full"
        ? (ratchet.dual?.minByPackageFull ?? ratchet.dual?.minByPackage)
        : (ratchet.dual?.minByPackageFast ?? ratchet.dual?.minByPackage);
    if (pkgFloors) {
      for (const [pkgName, minPct] of Object.entries(pkgFloors)) {
        const pkg = unit.byPackage[pkgName];
        if (!pkg || !pkg.executed) continue;
        if (pkg.totalSloc === 0 || pkg.coveredSloc * 100 < pkg.totalSloc * minPct) {
          failures.push(
            `package '${pkgName}' coverage: ${pkg.coveredSloc}/${pkg.totalSloc} (${pkg.lineCoveragePct}%) < min ${minPct}% (unrounded)`,
          );
        }
      }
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
