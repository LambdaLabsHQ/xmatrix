#!/usr/bin/env node
/**
 * Five-Dimensional Formal Verification Coverage (FVC) Engine for xMatrix.
 *
 * Thin I/O + Z3/Moon CLI shell delegating MoonBit package parsing, SMT-LIB2
 * vacuity translation, COI analysis, coverage summary parsing, ratchet
 * evaluation, and report formatting to `scripts/mbt/ci_and_gates_core`.
 */
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

import { stripComments, walkFiles } from "./check-declarative-control-invariants.mjs";
import { isProductionSourceCandidate, scanMoonBitFormalHygiene } from "./check-formal-verification-hygiene.mjs";
import { isCliMain } from "./cli-entrypoint.mjs";
import {
  formalAnalyzeContractCompletenessJson,
  formalBuildVacuityQueriesJson,
  formalCountExecutableSloc,
  formalEvaluateRatchetJson,
  formalFormatHumanReport,
  formalIsVendoredThirdPartyPath,
  formalParseMoonCoverageSummaryJson,
  formalParsePackageJson,
  formalParseZ3VacuityOutputJson,
} from "./generated/scripts_bundle.js";

export const COVERAGE_SKIP_DIRS = new Set([
  "node_modules", "dist", "generated", "_build", ".next", "target",
  "out", ".turbo", "vendor", "coverage", "artifacts",
]);
const SKIP_DIRS = COVERAGE_SKIP_DIRS;

const IO_OR_UI_IMPORT_RE =
  /from\s+["'](?:react|react-dom|next\/|node:|pg|ws|ioredis|electron|@playwright|@opentelemetry|@sentry|lucide-react|prosemirror-|@tiptap\/|radix-ui|@radix-ui\/)/u;
const IO_OR_UI_RUNTIME_RE =
  /\b(?:fetch\s*\(|document\.|window\.|localStorage|sessionStorage|indexedDB|process\.env|fs\.|child_process|WebSocket|EventSource|SQL|CREATE\s+TABLE|SELECT\s+[\s\S]{0,60}\s+FROM)\b/u;

export function isVendoredThirdPartyPath(fullPath) {
  return formalIsVendoredThirdPartyPath(fullPath);
}

export function buildProverEnv() {
  const home = process.env.HOME || "";
  const moonHome = process.env.MOON_HOME || path.join(home, ".moon");
  const extraPaths = [
    path.join(moonHome, "bin"),
    path.join(home, ".moon/bin"),
    path.join(home, ".cache/xmatrix/z3"),
    path.join(home, ".local/bin"),
  ].filter(Boolean);
  return {
    ...process.env,
    MOON_HOME: moonHome,
    PATH: [...extraPaths, process.env.PATH || ""].join(path.delimiter),
  };
}

export function countExecutableSloc(source) {
  return formalCountExecutableSloc(source);
}

function serializeParsedPkg(parsedPkg) {
  return JSON.stringify({
    files: parsedPkg.files,
    structs: Object.fromEntries(parsedPkg.structs.entries()),
    constants: Object.fromEntries((parsedPkg.constants || new Map()).entries()),
    functions: parsedPkg.functions,
  });
}

export function parseMoonBitPackage(mbtDir) {
  const files = walkFiles(mbtDir, (name) => name.endsWith(".mbt") && name !== "core_test.mbt", SKIP_DIRS).sort();
  const fileSources = new Map();
  const entries = files.map((full) => {
    const file = path.basename(full);
    const source = fs.readFileSync(full, "utf8");
    fileSources.set(file, source);
    return { file, source };
  });
  const parsed = JSON.parse(formalParsePackageJson(JSON.stringify(entries)));
  return {
    files: parsed.files,
    fileSources,
    structs: new Map(Object.entries(parsed.structs)),
    constants: new Map(Object.entries(parsed.constants)),
    functions: parsed.functions,
  };
}

export function checkPreconditionVacuity(parsedPkg, { env = buildProverEnv() } = {}) {
  const plan = JSON.parse(formalBuildVacuityQueriesJson(serializeParsedPkg(parsedPkg)));
  const { constrainedFunctions, queries, skipped } = plan;
  if (queries.length === 0) {
    return {
      z3Available: true,
      constrainedFunctions,
      checkedFunctions: 0,
      satFunctions: 0,
      vacuousFunctions: [],
      unknownFunctions: [],
      skippedFunctions: skipped,
    };
  }
  const script = `${queries.map((q) => q.smt).join("\n")}\n`;
  let stdout = "";
  try {
    stdout = execFileSync("z3", ["-in"], {
      input: script,
      encoding: "utf8",
      env,
      maxBuffer: 16 * 1024 * 1024,
    });
  } catch (err) {
    if (err && err.code === "ENOENT") {
      return {
        z3Available: false,
        constrainedFunctions,
        checkedFunctions: 0,
        satFunctions: 0,
        vacuousFunctions: [],
        unknownFunctions: [],
        skippedFunctions: skipped,
      };
    }
    throw err;
  }
  return JSON.parse(
    formalParseZ3VacuityOutputJson(
      queries.map((q) => q.id),
      stdout,
      constrainedFunctions,
      skipped,
    ),
  );
}

export function analyzeContractCompleteness(parsedPkg, testSource) {
  return JSON.parse(formalAnalyzeContractCompletenessJson(serializeParsedPkg(parsedPkg), testSource));
}

function buildWiringMbtExports(parsedPkg) {
  const allMbtClean = [...parsedPkg.fileSources.values()]
    .map((src) => stripComments(src).replace(/#export_name\("[^"]+"\)/gu, ""))
    .join("\n");
  const mbtExports = [];
  for (const fn of parsedPkg.functions) {
    if (!fn.exportName) continue;
    mbtExports.push({
      file: fn.file,
      name: fn.name,
      exportName: fn.exportName,
      isTheoremLemma: Boolean(fn.isTheoremLemma),
      calledInternally: (allMbtClean.match(new RegExp(`\\b${fn.name}\\b`, "gu")) || []).length > 1,
    });
  }
  return mbtExports;
}

function analyzeProductionWiring(repoRoot, parsedPkgOrExports) {
  const bridgeDir = path.join(repoRoot, "packages/core-mbt/src");
  const bridgeFiles = walkFiles(bridgeDir, (name) => name.endsWith(".ts") && !name.endsWith(".d.ts"), SKIP_DIRS);
  const indexSrc = bridgeFiles.map((file) => fs.readFileSync(file, "utf8")).join("\n");
  const mbtExports = Array.isArray(parsedPkgOrExports)
    ? parsedPkgOrExports
    : buildWiringMbtExports(parsedPkgOrExports);

  const wiredInIndex = [];
  const internalHelpers = [];
  const theoremLemmas = [];
  const orphanExports = [];
  for (const fn of mbtExports) {
    if (new RegExp(`\\b${fn.exportName}\\b`, "u").test(indexSrc)) {
      wiredInIndex.push(`${fn.file}:${fn.exportName}`);
    } else if (fn.isTheoremLemma) {
      theoremLemmas.push(`${fn.file}:${fn.exportName}`);
    } else if (fn.calledInternally) {
      internalHelpers.push(`${fn.file}:${fn.exportName}`);
    } else {
      orphanExports.push(`${fn.file}:${fn.exportName}`);
    }
  }

  const tsExports = [...new Set([...indexSrc.matchAll(/export\s+(?:function|const)\s+([a-zA-Z0-9_]+)/gu)].map((m) => m[1]))];
  const prodTsFiles = ["packages", "apps"].flatMap((root) =>
    walkFiles(
      path.join(repoRoot, root),
      (name, full) => isProductionSourceCandidate(name, full, /\.(?:ts|tsx|mjs|cjs|js)$/u) && !full.includes("/packages/core-mbt/"),
      SKIP_DIRS,
    ),
  );
  const usedTsExports = new Set();
  let prodFilesImportingCoreMbt = 0;
  for (const full of prodTsFiles) {
    const src = fs.readFileSync(full, "utf8");
    if (!src.includes("@xmatrix/core-mbt")) continue;
    prodFilesImportingCoreMbt += 1;
    for (const exp of tsExports) {
      if (new RegExp(`\\b${exp}\\b`, "u").test(src)) usedTsExports.add(exp);
    }
  }
  const nonTheoremExports = wiredInIndex.length + internalHelpers.length + orphanExports.length;
  return {
    totalMbtExports: nonTheoremExports + theoremLemmas.length,
    wiredInIndexCount: wiredInIndex.length,
    internalHelperCount: internalHelpers.length,
    theoremLemmaCount: theoremLemmas.length,
    orphanExports,
    activeExportPct: nonTheoremExports ? roundPct((wiredInIndex.length + internalHelpers.length) / nonTheoremExports) : 100,
    tsExportCount: tsExports.length,
    tsUsedInProdCount: usedTsExports.size,
    unusedTsExports: tsExports.filter((exp) => !usedTsExports.has(exp)),
    prodFilesImportingCoreMbt,
    totalProdTsFiles: prodTsFiles.length,
  };
}

function collectMoonWitnessCoverage(repoRoot, { env = buildProverEnv() } = {}) {
  const mbtDir = path.join(repoRoot, "packages/core-mbt/mbt");
  execFileSync("moon", ["coverage", "clean"], { cwd: mbtDir, env, stdio: "pipe" });
  execFileSync("moon", ["test", "--enable-coverage"], { cwd: mbtDir, env, stdio: "pipe" });
  const summary = execFileSync("moon", ["coverage", "report", "-f", "summary"], { cwd: mbtDir, env, encoding: "utf8" });
  return parseMoonCoverageSummary(summary);
}

export function parseMoonCoverageSummary(rawText) {
  return JSON.parse(formalParseMoonCoverageSummaryJson(rawText));
}

function checkGeneratedArtifactsInSync(repoRoot, env) {
  const mbtDir = path.join(repoRoot, "packages/core-mbt/mbt");
  const generatedDir = path.join(repoRoot, "packages/core-mbt/generated");
  const buildOutDir = path.join(mbtDir, "_build/js/release/build");
  execFileSync("moon", ["build", "--target", "js", "--release"], { cwd: mbtDir, env, stdio: ["ignore", "pipe", "pipe"] });
  const drifted = [];
  for (const name of ["core.js", "core.d.ts", "moonbit.d.ts"]) {
    let expected = fs.readFileSync(path.join(buildOutDir, name), "utf8").replace(/\r\n/gu, "\n");
    if (name === "core.js" || name === "core.d.ts") {
      expected = `// Generated from packages/core-mbt/mbt via \`node scripts/verify-moonbit.mjs --write\`. Do not edit by hand.\n${expected}`;
    }
    const dstPath = path.join(generatedDir, name);
    const existing = fs.existsSync(dstPath) ? fs.readFileSync(dstPath, "utf8").replace(/\r\n/gu, "\n") : null;
    if (existing !== expected) drifted.push(`packages/core-mbt/generated/${name}`);
  }
  return drifted;
}

function runMoonProveCheck(repoRoot, { env = buildProverEnv() } = {}) {
  const mbtDir = path.join(repoRoot, "packages/core-mbt/mbt");
  const startedAt = Date.now();
  try {
    const stdout = execFileSync("moon", ["prove", "--deny-warn"], { cwd: mbtDir, env, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    const match = stdout.match(/(\d+)\s+goals?\s+proved/u);
    const driftedArtifacts = checkGeneratedArtifactsInSync(repoRoot, env);
    return {
      executed: true,
      passed: true,
      artifactsInSync: driftedArtifacts.length === 0,
      driftedArtifacts,
      goalsProved: match ? Number(match[1]) : 0,
      durationMs: Date.now() - startedAt,
      error: null,
    };
  } catch (err) {
    return {
      executed: true,
      passed: false,
      artifactsInSync: false,
      driftedArtifacts: [],
      goalsProved: 0,
      durationMs: Date.now() - startedAt,
      error: err?.stderr?.toString?.() || err?.message || "moon prove failed",
    };
  }
}

const SLOC_CACHE_FILENAME = "formal-coverage-sloc.json";
const SLOC_CACHE_SCHEMA_VERSION = 1;
const MBT_ANALYSIS_CACHE_FILENAME = "formal-coverage-mbt.json";
const MBT_ANALYSIS_CACHE_SCHEMA_VERSION = 1;

function resolveFormalCacheFile(filename, env) {
  const rawDir = env.XMATRIX_TEST_CONTENT_CACHE_DIR?.trim();
  if (
    !rawDir
    || rawDir === "off"
    || rawDir === "0"
    || env.XMATRIX_TEST_CONTENT_CACHE === "0"
    || env.XMATRIX_TEST_CONTENT_CACHE === "false"
  ) {
    return null;
  }
  const dir = rawDir.startsWith("~/") ? path.join(os.homedir(), rawDir.slice(2)) : path.resolve(rawDir);
  return { file: path.join(dir, filename), writeOnly: env.XMATRIX_TEST_CONTENT_CACHE_MODE === "write-only" };
}

function readJsonCacheBestEffort(file, writeOnly) {
  if (writeOnly || !fs.existsSync(file)) return null;
  try {
    return JSON.parse(fs.readFileSync(file, "utf8"));
  } catch {
    return null;
  }
}

function writeJsonAtomicBestEffort(file, payload) {
  try {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    const tmp = `${file}.${process.pid}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(payload), "utf8");
    fs.renameSync(tmp, file);
  } catch {
    // Best-effort cache write; never fail a passing coverage check on cache I/O.
  }
}

function probeZ3Version(env) {
  try {
    return execFileSync("z3", ["--version"], { encoding: "utf8", env, stdio: ["ignore", "pipe", "pipe"] }).trim();
  } catch {
    return null;
  }
}

function computeCoreMbtAnalysisDigest(repoRoot, env) {
  const z3Version = probeZ3Version(env);
  if (!z3Version) return null;
  const mbtDir = path.join(repoRoot, "packages/core-mbt/mbt");
  const mbtFiles = walkFiles(mbtDir, (name) => name.endsWith(".mbt"), SKIP_DIRS).sort();
  if (mbtFiles.length === 0) return null;
  const hasher = createHash("sha256");
  hasher.update(`schema:${MBT_ANALYSIS_CACHE_SCHEMA_VERSION}\0z3:${z3Version}\0`);
  for (const rel of [
    "scripts/generated/scripts_bundle.js",
    "scripts/formal-coverage.mjs",
    "scripts/check-formal-verification-hygiene.mjs",
    "scripts/check-declarative-control-invariants.mjs",
  ]) {
    hasher.update(`tool:${rel}\0`).update(fs.readFileSync(path.join(repoRoot, rel))).update("\0");
  }
  for (const full of mbtFiles) {
    const rel = path.relative(repoRoot, full).replace(/\\/gu, "/");
    hasher.update(`mbt:${rel}\0`).update(fs.readFileSync(full)).update("\0");
  }
  return hasher.digest("hex");
}

/**
 * Fail-closed content-addressed cache for the pure `packages/core-mbt/mbt/`
 * parse, contract completeness, Z3 precondition vacuity, and hygiene checks.
 * Bound to every `.mbt` file (including `core_test.mbt`), the prover/checker
 * scripts, and `z3 --version`. Write-only runs (release trains) and any drift
 * or corruption always recompute cold. Production wiring and codebase SLOC are
 * never cached here and continue to scan the live repository every run.
 */
export function loadFormalCoverageMbtCache(repoRoot, env = process.env) {
  const target = resolveFormalCacheFile(MBT_ANALYSIS_CACHE_FILENAME, env);
  if (!target) return null;
  let digest;
  try {
    digest = computeCoreMbtAnalysisDigest(repoRoot, buildProverEnv());
  } catch {
    return null;
  }
  if (!digest) return null;
  const { file, writeOnly } = target;
  let cached = null;
  const parsed = readJsonCacheBestEffort(file, writeOnly);
  if (
    parsed?.schemaVersion === MBT_ANALYSIS_CACHE_SCHEMA_VERSION
    && parsed?.digest === digest
    && parsed?.contracts && typeof parsed.contracts === "object"
    && parsed?.vacuity && typeof parsed.vacuity === "object"
    && parsed.vacuity.z3Available === true
    && Array.isArray(parsed?.hygieneViolations)
    && Array.isArray(parsed?.wiringMbtExports)
  ) {
    cached = {
      contracts: parsed.contracts,
      vacuity: parsed.vacuity,
      hygieneViolations: parsed.hygieneViolations,
      wiringMbtExports: parsed.wiringMbtExports,
    };
  }
  return {
    file,
    digest,
    hit: cached !== null,
    get() {
      return cached;
    },
    save(entry) {
      if (!entry?.vacuity?.z3Available) return;
      if (cached !== null && fs.existsSync(file)) return;
      writeJsonAtomicBestEffort(file, {
        schemaVersion: MBT_ANALYSIS_CACHE_SCHEMA_VERSION,
        digest,
        contracts: entry.contracts,
        vacuity: entry.vacuity,
        hygieneViolations: entry.hygieneViolations,
        wiringMbtExports: entry.wiringMbtExports,
      });
    },
  };
}

/**
 * Content-addressed per-file executable SLOC cache stored in the same
 * GitHub-hosted test-pass-cache directory as other test caches. The raw
 * source digest is the key and the namespace includes the compiled SLOC
 * counter, so a changed counter or corrupt entry fails closed to recompute.
 * Write-only runs (release trains) do not trust existing entries.
 */
export function loadFormalCoverageSlocCache(repoRoot, env = process.env) {
  const target = resolveFormalCacheFile(SLOC_CACHE_FILENAME, env);
  if (!target) return null;
  let implementation;
  try {
    implementation = createHash("sha256")
      .update(fs.readFileSync(path.join(repoRoot, "scripts/generated/scripts_bundle.js")))
      .digest("hex");
  } catch {
    return null;
  }
  const { file, writeOnly } = target;
  const entries = new Map();
  const parsed = readJsonCacheBestEffort(file, writeOnly);
  if (
    parsed?.schemaVersion === SLOC_CACHE_SCHEMA_VERSION
    && parsed?.implementation === implementation
    && parsed?.entries
    && typeof parsed.entries === "object"
    && !Array.isArray(parsed.entries)
  ) {
    for (const [digest, value] of Object.entries(parsed.entries)) {
      if (/^[a-f0-9]{64}$/u.test(digest) && typeof value === "number" && Number.isFinite(value) && value >= 0) {
        entries.set(digest, value);
      }
    }
  }
  let dirty = false;
  const cache = {
    file,
    entries,
    count(source) {
      const digest = createHash("sha256").update(source).digest("hex");
      const cached = entries.get(digest);
      if (cached !== undefined) return cached;
      const sloc = countExecutableSloc(source);
      entries.set(digest, sloc);
      dirty = true;
      return sloc;
    },
    save() {
      if (!dirty && fs.existsSync(file)) return;
      writeJsonAtomicBestEffort(file, {
        schemaVersion: SLOC_CACHE_SCHEMA_VERSION,
        implementation,
        entries: Object.fromEntries([...entries.entries()].sort(([left], [right]) => left.localeCompare(right))),
      });
    },
  };
  Object.defineProperty(cache, "dirty", { get: () => dirty });
  return cache;
}

function analyzeCodebaseFormalShare(repoRoot, slocCache = null) {
  const countSloc = slocCache ? (source) => slocCache.count(source) : countExecutableSloc;
  const packages = [
    { name: "@xmatrix/core-mbt", dir: "packages/core-mbt/mbt", extRe: /\.mbt$/u, formal: true },
    { name: "@xmatrix/core-mbt (bridge)", dir: "packages/core-mbt/src", extRe: /\.(?:ts|tsx)$/u, formal: false },
    { name: "@xmatrix/protocol", dir: "packages/protocol/src", mbtDir: "packages/protocol/mbt", extRe: /\.(?:ts|tsx)$/u, formal: false },
    { name: "@xmatrix/hub", dir: "packages/hub/src", mbtDir: "packages/hub/mbt", extRe: /\.(?:ts|tsx)$/u, formal: false },
    { name: "@xmatrix/db", dir: "packages/db/src", mbtDir: "packages/db/mbt", extRe: /\.(?:ts|tsx)$/u, formal: false },
    { name: "@xmatrix/billing", dir: "packages/billing/src", mbtDir: "packages/billing/mbt", extRe: /\.(?:ts|tsx)$/u, formal: false },
    { name: "@xmatrix/billing-official", dir: "packages/billing-official/src", mbtDir: "packages/billing-official/mbt", extRe: /\.(?:ts|tsx)$/u, formal: false },
    { name: "@xmatrix/decision-model", dir: "packages/decision-model/src", mbtDir: "packages/decision-model/mbt", extRe: /\.(?:ts|tsx|mjs)$/u, formal: false },
    { name: "@xmatrix/web", dir: "apps/web/src", mbtDir: "apps/web/mbt", extRe: /\.(?:ts|tsx)$/u, formal: false },
    { name: "@xmatrix/desktop", dir: "apps/desktop/src", mbtDir: "apps/desktop/mbt", extRe: /\.(?:ts|tsx|cjs|mjs)$/u, formal: false },
    { name: "@xmatrix/chrome-extension", dir: "apps/chrome-extension", mbtDir: "apps/chrome-extension/mbt", extRe: /\.(?:ts|tsx|js|mjs)$/u, formal: false },
  ];

  let formalSloc = 0;
  let applicationMbtSloc = 0;
  let pureCandidateSloc = 0;
  let shellSloc = 0;
  const byPackage = {};
  const pureCandidates = [];

  for (const pkg of packages) {
    const absDir = path.join(repoRoot, pkg.dir);
    const files = fs.existsSync(absDir)
      ? walkFiles(absDir, (name, full) => name !== "core_test.mbt" && !isVendoredThirdPartyPath(full) && isProductionSourceCandidate(name, full, pkg.extRe), SKIP_DIRS)
      : [];
    const mbtFiles = pkg.mbtDir && fs.existsSync(path.join(repoRoot, pkg.mbtDir))
      ? walkFiles(path.join(repoRoot, pkg.mbtDir), (name, full) => name.endsWith(".mbt") && !name.endsWith("_test.mbt") && !name.endsWith("_wbtest.mbt") && name !== "core_test.mbt" && !isVendoredThirdPartyPath(full), SKIP_DIRS)
      : [];
    if (files.length === 0 && mbtFiles.length === 0) continue;

    let pkgFormal = 0;
    let pkgAppMbt = 0;
    let pkgPure = 0;
    let pkgShell = 0;
    for (const full of files) {
      const rel = path.relative(repoRoot, full).replace(/\\/gu, "/");
      const src = fs.readFileSync(full, "utf8");
      const sloc = countSloc(src);
      if (sloc === 0) continue;
      if (pkg.formal) {
        pkgFormal += sloc;
      } else {
        const isStaticData = /\/(?:i18n|locales|translations)\//u.test(rel) || rel.endsWith(".catalog.ts") || /\/docs\/guide\//u.test(rel);
        const isUiOrIo = isStaticData || full.endsWith(".tsx") || IO_OR_UI_IMPORT_RE.test(src) || IO_OR_UI_RUNTIME_RE.test(src);
        if (isUiOrIo) pkgShell += sloc;
        else {
          pkgPure += sloc;
          pureCandidates.push({ file: rel, pkg: pkg.name, sloc });
        }
      }
    }
    for (const full of mbtFiles) pkgAppMbt += countSloc(fs.readFileSync(full, "utf8"));
    formalSloc += pkgFormal;
    applicationMbtSloc += pkgAppMbt;
    pureCandidateSloc += pkgPure;
    shellSloc += pkgShell;
    byPackage[pkg.name] = {
      files: files.length + mbtFiles.length,
      formalSloc: pkgFormal,
      applicationMbtSloc: pkgAppMbt,
      pureCandidateSloc: pkgPure,
      shellSloc: pkgShell,
      totalSloc: pkgFormal + pkgAppMbt + pkgPure + pkgShell,
    };
  }
  const moonbitTotalSloc = formalSloc + applicationMbtSloc;
  const totalSloc = moonbitTotalSloc + pureCandidateSloc + shellSloc;
  const formalizableSloc = moonbitTotalSloc + pureCandidateSloc;
  pureCandidates.sort((a, b) => b.sloc - a.sloc);
  return {
    formalSloc,
    applicationMbtSloc,
    moonbitTotalSloc,
    pureCandidateSloc,
    shellSloc,
    totalSloc,
    formalWholeRepoPct: totalSloc ? roundPct(formalSloc / totalSloc) : 0,
    formalOfPureLogicPct: formalizableSloc ? roundPct(formalSloc / formalizableSloc) : 0,
    moonbitWholeRepoPct: totalSloc ? roundPct(moonbitTotalSloc / totalSloc) : 0,
    moonbitOfPureLogicPct: formalizableSloc ? roundPct(moonbitTotalSloc / formalizableSloc) : 0,
    byPackage,
    topPureCandidates: pureCandidates.slice(0, 15),
  };
}

export function roundPct(ratio) {
  return Math.round(ratio * 1000) / 10;
}

export function collectFormalCoverageReport(
  repoRoot,
  { withWitness = false, withProve = false, slocCache = null, mbtCache = null } = {},
) {
  const cachedMbt = mbtCache?.get?.() ?? null;
  let contracts;
  let vacuity;
  let hygieneViolations;
  let wiringMbtExports;
  if (cachedMbt) {
    ({ contracts, vacuity, hygieneViolations, wiringMbtExports } = cachedMbt);
  } else {
    const mbtDir = path.join(repoRoot, "packages/core-mbt/mbt");
    const testSrc = fs.readFileSync(path.join(mbtDir, "core_test.mbt"), "utf8");
    const parsedPkg = parseMoonBitPackage(mbtDir);
    contracts = analyzeContractCompleteness(parsedPkg, testSrc);
    vacuity = checkPreconditionVacuity(parsedPkg);
    hygieneViolations = [];
    const structFieldsMap = new Map([...parsedPkg.structs.entries()].map(([k, fields]) => [k, fields.map((f) => f.name)]));
    for (const [fileName, src] of parsedPkg.fileSources.entries()) {
      hygieneViolations.push(...scanMoonBitFormalHygiene(src, `packages/core-mbt/mbt/${fileName}`, structFieldsMap));
    }
    wiringMbtExports = buildWiringMbtExports(parsedPkg);
    mbtCache?.save?.({ contracts, vacuity, hygieneViolations, wiringMbtExports });
  }
  const wiring = analyzeProductionWiring(repoRoot, wiringMbtExports);
  const codebase = analyzeCodebaseFormalShare(repoRoot, slocCache);
  return {
    schemaVersion: 1,
    generatedAt: new Date().toISOString(),
    contracts,
    vacuity,
    wiring,
    witness: withWitness ? collectMoonWitnessCoverage(repoRoot) : null,
    prove: withProve ? runMoonProveCheck(repoRoot) : null,
    codebase,
    hygieneViolations,
  };
}

export function evaluateFormalRatchet(report, ratchet, { requireZ3 = false, requireProve = false } = {}) {
  return JSON.parse(
    formalEvaluateRatchetJson(JSON.stringify(report), JSON.stringify(ratchet), requireZ3, requireProve),
  );
}

function main() {
  const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
  const args = new Set(process.argv.slice(2));
  const jsonOut = args.has("--json");
  const withWitness = args.has("--with-witness");
  const withProve = args.has("--with-prove");
  const checkRatchet = args.has("--check-ratchet");
  const slocCache = loadFormalCoverageSlocCache(repoRoot);
  const mbtCache = loadFormalCoverageMbtCache(repoRoot);
  const report = collectFormalCoverageReport(repoRoot, { withWitness, withProve, slocCache, mbtCache });
  slocCache?.save();
  if (jsonOut) process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
  else console.log(formalFormatHumanReport(JSON.stringify(report)));

  if (checkRatchet) {
    const ratchetPath = path.join(repoRoot, "scripts", "coverage-ratchet.json");
    if (!fs.existsSync(ratchetPath)) {
      console.error(`Missing coverage ratchet baseline: ${ratchetPath}`);
      process.exit(1);
    }
    const ratchet = JSON.parse(fs.readFileSync(ratchetPath, "utf8"));
    const failures = evaluateFormalRatchet(report, ratchet, {
      requireZ3: withWitness || withProve || Boolean(process.env.CI),
      requireProve: withProve,
    });
    if (report.vacuity.z3Available && report.vacuity.checkedFunctions < 180) {
      failures.push(
        `Z3 vacuity checked functions below floor: ${report.vacuity.checkedFunctions} < 180`,
      );
    }
    if (failures.length > 0) {
      console.error("\nFormal verification coverage ratchet failed:");
      for (const failure of failures) console.error(`  - ${failure}`);
      process.exit(1);
    }
    if (!jsonOut) console.log("OK: Formal verification coverage meets all ratchet thresholds.");
  }
}

if (isCliMain(import.meta.url)) {
  main();
}
