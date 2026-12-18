#!/usr/bin/env node
// Runs `@xmatrix/web` TypeScript typechecking (`tsc --noEmit`) and ESLint
// alongside the production unidirectional IFC check with optional fail-closed
// incremental caching (`tsconfig.tsbuildinfo` + `.eslintcache`).
//
// When `XMATRIX_WEB_CHECK_CACHE_DIR` is set (hosted fast-tier PR `web-check`
// and `CI Cache Warm`), both tools reuse their incremental state only if the
// cache metadata matches the exact TypeScript/ESLint config, custom ESLint
// rules, workspace directory, and lockfile fingerprint. Any mismatch or
// `XMATRIX_WEB_CHECK_CACHE_MODE=write-only` discards stale state before running.
import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import {
  appendFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import os from "node:os";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

const SCRIPT_FILE = fileURLToPath(import.meta.url);
const DEFAULT_WEB_DIR = path.resolve(path.dirname(SCRIPT_FILE), "..");
const DEFAULT_REPO_ROOT = path.resolve(DEFAULT_WEB_DIR, "../..");
const CACHE_SCHEMA_VERSION = 3;
const META_FILENAME = "meta.json";
const TSBUILDINFO_FILENAME = "tsconfig.tsbuildinfo";
const ESLINTCACHE_FILENAME = ".eslintcache";
const IFC_PASS_FILENAME = "ifc-pass.json";
const IFC_DEPS_TMP_FILENAME = ".ifc-deps.tmp.json";
const VIRTUAL_DTS_DIRNAME = ".xmatrix-web-check-virtual-dts";
const CACHE_FILENAMES = [META_FILENAME, TSBUILDINFO_FILENAME, ESLINTCACHE_FILENAME, IFC_PASS_FILENAME];
const ESLINT_TARGET = "src/**/*.{ts,tsx}";
const HUB_BOUNDARY_FILES = [
  "packages/hub/src/channel-block-do-host.ts",
  "packages/hub/src/channel-block-session.ts",
  "packages/hub/src/channel-document-adapter.ts",
];
const IFC_DEP_DECL_DIRS = [
  "packages/protocol/dist",
  "packages/core-mbt/dist",
];
const OWNER_AND_RECEIPT_BASENAMES = new Set([
  "channel-history-book.ts",
  "channel-block-stream-store.ts",
  "channel-history-input.ts",
  "product-tail-cache.ts",
]);
const NON_TS_ASSET_SPEC_RE = /\.(?:css|scss|sass|less|svg|png|jpe?g|gif|webp|avif|ico|woff2?|ttf|eot)(?:\?.*)?$|\?(?:raw|url|inline)$/u;
const IFC_GLOBAL_OR_PRAGMA_RE = /\/\/\s*@xmatrix-pure\b|\bdeclare\s+(?:global|module)\b|__ifcLevel|\brequire\s*\(|\bimport\s*\(|\bchannel-history-(?:input|book)\b|\bchannel-block-stream-store\b|\bproduct-tail-cache\b|prosemirror|yjs/u;

/** @testonly */
export function resolveWebCheckCacheDir(env = process.env, home = os.homedir()) {
  const raw = env.XMATRIX_WEB_CHECK_CACHE_DIR?.trim();
  if (!raw) return null;
  if (/^\/\.cache(?:\/|$)/u.test(raw)) {
    throw new Error(
      `Refusing root-relative XMATRIX_WEB_CHECK_CACHE_DIR=${JSON.stringify(raw)} `
      + "(likely caused by an empty GitHub Actions `${{ env.HOME }}` expression; expand $HOME in bash or use ~/.cache/...)",
    );
  }
  if (raw === "~") return home;
  if (raw.startsWith("~/")) return path.join(home, raw.slice(2));
  return raw;
}

/** @testonly */
export function resolveWebCheckCacheMode(env = process.env) {
  const raw = env.XMATRIX_WEB_CHECK_CACHE_MODE?.trim().toLowerCase();
  if (!raw || raw === "read-write") return "read-write";
  if (raw === "write-only" || raw === "off") return raw;
  throw new Error(
    `Unsupported XMATRIX_WEB_CHECK_CACHE_MODE=${JSON.stringify(env.XMATRIX_WEB_CHECK_CACHE_MODE)} (expected read-write, write-only, or off)`,
  );
}

function listCustomRuleFiles(webDir) {
  const rulesDir = path.join(webDir, "eslint-rules");
  if (!existsSync(rulesDir)) return [];
  return readdirSync(rulesDir, { withFileTypes: true })
    .filter((entry) => entry.isFile() && /\.(?:mjs|cjs|js|json)$/u.test(entry.name) && !entry.name.includes(".test."))
    .map((entry) => path.join(rulesDir, entry.name))
    .sort();
}

function hashFileEntries(hash, repoRoot, filePaths) {
  for (const filePath of filePaths) {
    const rel = path.relative(repoRoot, filePath).replaceAll("\\", "/");
    hash.update(`file:${rel}\0`);
    if (existsSync(filePath)) {
      hash.update(readFileSync(filePath));
    } else {
      hash.update("<missing>");
    }
    hash.update("\0");
  }
}

/** @testonly */
export function computeWebCheckConfigFingerprint({
  repoRoot = DEFAULT_REPO_ROOT,
  webDir = DEFAULT_WEB_DIR,
} = {}) {
  const hash = createHash("sha256");
  hash.update(`schema:${CACHE_SCHEMA_VERSION}\n`);
  const inputs = [
    path.join(repoRoot, "tsconfig.base.json"),
    path.join(repoRoot, "pnpm-lock.yaml"),
    path.join(webDir, "tsconfig.json"),
    path.join(webDir, "eslint.config.mjs"),
    path.join(webDir, "package.json"),
    ...listCustomRuleFiles(webDir),
  ];
  hashFileEntries(hash, repoRoot, inputs);
  return hash.digest("hex");
}

/** @testonly */
export function fingerprintWebCheckCache(cacheDir) {
  if (!cacheDir || !existsSync(cacheDir)) return "empty";
  const present = CACHE_FILENAMES.filter((name) => existsSync(path.join(cacheDir, name)));
  if (present.length === 0) return "empty";
  const hash = createHash("sha256");
  for (const name of present) {
    hash.update(`${name}\0`);
    hash.update(readFileSync(path.join(cacheDir, name)));
    hash.update("\0");
  }
  return hash.digest("hex");
}

function clearCacheArtifacts(cacheDir) {
  for (const name of [...CACHE_FILENAMES, IFC_DEPS_TMP_FILENAME]) {
    rmSync(path.join(cacheDir, name), { force: true });
  }
}

function walkMatchingFiles(dir, predicate, out) {
  if (!existsSync(dir)) return;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === "node_modules" || entry.name === "dist" || entry.name === ".next" || entry.name === "generated") {
      continue;
    }
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walkMatchingFiles(fullPath, predicate, out);
    } else if (entry.isFile() && predicate(entry.name)) {
      out.push(fullPath);
    }
  }
}

function walkDeclarationFiles(dir, out) {
  if (!existsSync(dir)) return;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walkDeclarationFiles(fullPath, out);
    } else if (entry.isFile() && entry.name.endsWith(".d.ts")) {
      out.push(fullPath);
    }
  }
}

function sha256Text(text) {
  return createHash("sha256").update(text).digest("hex");
}

function sha256File(filePath) {
  return createHash("sha256").update(readFileSync(filePath)).digest("hex");
}

function arraysEqual(a, b) {
  if (a === b) return true;
  if (!a || !b || a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

/** @testonly */
export function computeIfcBaseFingerprint({
  repoRoot = DEFAULT_REPO_ROOT,
  webDir = DEFAULT_WEB_DIR,
} = {}) {
  const hash = createHash("sha256");
  hash.update(`ifc-base-schema:${CACHE_SCHEMA_VERSION}\n`);
  const inputs = [
    path.join(repoRoot, "tsconfig.base.json"),
    path.join(repoRoot, "pnpm-lock.yaml"),
    path.join(webDir, "tsconfig.json"),
    path.join(repoRoot, "scripts", "check-unidirectional-ifc.mjs"),
    path.join(repoRoot, "scripts", "check-history-book-ports.mjs"),
    ...HUB_BOUNDARY_FILES.map((rel) => path.join(repoRoot, rel)),
  ];
  const declFiles = [];
  for (const relDir of IFC_DEP_DECL_DIRS) {
    walkDeclarationFiles(path.join(repoRoot, relDir), declFiles);
  }
  declFiles.sort();
  hashFileEntries(hash, repoRoot, [...inputs, ...declFiles]);
  return hash.digest("hex");
}

/** @testonly */
export function collectIfcWebSourceHashes({
  repoRoot = DEFAULT_REPO_ROOT,
  webDir = DEFAULT_WEB_DIR,
} = {}) {
  const webSourceFiles = [];
  walkMatchingFiles(
    path.join(webDir, "src"),
    (name) => /\.(?:ts|tsx)$/u.test(name) && !name.endsWith(".d.ts") && !/\.test\./u.test(name),
    webSourceFiles,
  );
  webSourceFiles.sort();
  const hashes = {};
  const combined = createHash("sha256");
  combined.update(`ifc-web-schema:${CACHE_SCHEMA_VERSION}\n`);
  for (const filePath of webSourceFiles) {
    const rel = path.relative(repoRoot, filePath).replaceAll("\\", "/");
    const fileHash = sha256File(filePath);
    hashes[rel] = fileHash;
    combined.update(`${rel}\0${fileHash}\0`);
  }
  return { hashes, webFingerprint: combined.digest("hex") };
}

/** @testonly */
export function computeIfcInputFingerprint({
  repoRoot = DEFAULT_REPO_ROOT,
  webDir = DEFAULT_WEB_DIR,
} = {}) {
  const baseFingerprint = computeIfcBaseFingerprint({ repoRoot, webDir });
  const { webFingerprint } = collectIfcWebSourceHashes({ repoRoot, webDir });
  return sha256Text(`${CACHE_SCHEMA_VERSION}\0${baseFingerprint}\0${webFingerprint}`);
}

function resolveLocalWebSpecifier(spec, fromFile, webDir) {
  let candidateBase = null;
  if (spec.startsWith("@/")) {
    candidateBase = path.join(webDir, "src", spec.slice(2));
  } else if (spec.startsWith(".")) {
    candidateBase = path.resolve(path.dirname(fromFile), spec);
  } else {
    return null; // external package
  }
  const stripped = candidateBase.replace(/\.(?:[cm]?js|jsx)$/u, "");
  const candidates = [
    candidateBase,
    `${candidateBase}.ts`,
    `${candidateBase}.tsx`,
    `${stripped}.ts`,
    `${stripped}.tsx`,
    path.join(candidateBase, "index.ts"),
    path.join(candidateBase, "index.tsx"),
    `${candidateBase}.mts`,
    `${candidateBase}.cts`,
    `${candidateBase}.d.ts`,
    `${candidateBase}.json`,
  ];
  for (const c of candidates) {
    if (existsSync(c)) {
      return path.resolve(c);
    }
  }
  return undefined; // unresolved local specifier
}

let cachedIfcFastMatchers = null;
async function loadIfcFastMatchers() {
  if (cachedIfcFastMatchers) return cachedIfcFastMatchers;
  const [{ default: ts }, ifcMod] = await Promise.all([
    import("typescript"),
    import(path.resolve(DEFAULT_REPO_ROOT, "scripts/check-unidirectional-ifc.mjs")),
  ]);
  const identAlternation = [
    ...ifcMod.DOMAIN_WRITE_METHODS,
    ...ifcMod.WRITE_CAPABILITY_FUNCTIONS,
    ...ifcMod.UNCONDITIONAL_STREAM_PROJECTION_HOOKS,
  ].join("|");
  const extraWriteOrHookRe = new RegExp(`\\b(?:${identAlternation})\\b`, "u");
  cachedIfcFastMatchers = {
    ts,
    boundaryBasenames: ifcMod.EDITOR_HUB_BOUNDARY_BASENAMES,
    textRegexes: [
      IFC_GLOBAL_OR_PRAGMA_RE,
      ifcMod.DOWNSTREAM_TYPE_RE,
      ifcMod.WRITE_CAPABILITY_TYPE_RE,
      ifcMod.PROSEMIRROR_TX_TYPE_RE,
      ifcMod.YJS_DOC_TYPE_RE,
      extraWriteOrHookRe,
    ],
  };
  return cachedIfcFastMatchers;
}

/** @testonly */
export function readIfcPassCache(cacheState, inputFingerprint) {
  if (!cacheState?.enabled || !cacheState.reused || !cacheState.ifcPassPath || !existsSync(cacheState.ifcPassPath)) {
    return null;
  }
  try {
    const parsed = JSON.parse(readFileSync(cacheState.ifcPassPath, "utf8"));
    if (
      parsed?.schemaVersion === CACHE_SCHEMA_VERSION
      && parsed?.webDir === cacheState.webDir
      && parsed?.inputFingerprint === inputFingerprint
      && typeof parsed?.summary === "string"
    ) {
      return parsed;
    }
  } catch {
    // fail closed on corrupt cache
  }
  return null;
}

/**
 * Evaluates the fail-closed IFC pass cache. Returns the cached pass entry when
 * either:
 *   1. The full input fingerprint matches exactly, OR
 *   2. The base fingerprint (configs, lockfile, scripts, Hub boundaries, workspace
 *      `.d.ts`) and every watched file from the last passing run are unchanged, no
 *      Web production file was removed, and every added/modified non-watched file
 *      passes a conservative fail-closed predicate (no `@xmatrix-pure` pragma, no
 *      downstream/write-capability/stream-hook markers, no global/ambient
 *      augmentation, no dynamic import/require, no boundary/owner basename, and no
 *      local import/export resolving to a watched file or left unresolved).
 *
 * @testonly
 */
export async function evaluateIfcPassCache(cacheState, {
  repoRoot = DEFAULT_REPO_ROOT,
  webDir = DEFAULT_WEB_DIR,
  baseFingerprint,
  inputFingerprint,
  webFileHashes,
} = {}) {
  if (!cacheState?.enabled || !cacheState.reused || !cacheState.ifcPassPath || !existsSync(cacheState.ifcPassPath)) {
    return null;
  }
  let parsed;
  try {
    parsed = JSON.parse(readFileSync(cacheState.ifcPassPath, "utf8"));
  } catch {
    return null;
  }
  if (
    parsed?.schemaVersion !== CACHE_SCHEMA_VERSION
    || parsed?.webDir !== cacheState.webDir
    || typeof parsed?.summary !== "string"
  ) {
    return null;
  }
  if (parsed.inputFingerprint === inputFingerprint) {
    return { ...parsed, hitKind: "exact" };
  }
  if (
    !baseFingerprint
    || parsed.baseFingerprint !== baseFingerprint
    || !parsed.watchedHashes
    || typeof parsed.watchedHashes !== "object"
    || !parsed.allWebHashes
    || typeof parsed.allWebHashes !== "object"
    || !webFileHashes
  ) {
    return null;
  }
  const normalizedRepoRoot = path.resolve(repoRoot);
  const normalizedWebDir = path.resolve(webDir);
  const watchedEntries = Object.entries(parsed.watchedHashes);
  if (watchedEntries.length === 0) return null;
  const watchedSet = new Set();
  for (const [rel, expectedHash] of watchedEntries) {
    watchedSet.add(rel);
    const currentHash = webFileHashes[rel];
    if (currentHash !== undefined) {
      if (currentHash !== expectedHash) return null;
    } else {
      const abs = path.join(normalizedRepoRoot, rel);
      if (!existsSync(abs) || sha256File(abs) !== expectedHash) return null;
    }
  }
  // If `importRoots` is recorded, only imports targeting taint/port-propagating
  // roots (active IFC files, seeds, closed-port reachable files, owners/receipts)
  // force a cache miss; helper files watched only for callee summary edits cannot
  // taint a new importer. Fall back to the full `watchedSet` when omitted.
  const importRootSet = Array.isArray(parsed.importRoots) && parsed.importRoots.length > 0
    ? new Set(parsed.importRoots)
    : watchedSet;
  // Any removed Web production file misses fail-closed (could alter module resolution).
  for (const rel of Object.keys(parsed.allWebHashes)) {
    if (!(rel in webFileHashes)) return null;
  }
  const changedOrAdded = [];
  for (const [rel, hash] of Object.entries(webFileHashes)) {
    if (parsed.allWebHashes[rel] !== hash) {
      changedOrAdded.push(rel);
    }
  }
  if (changedOrAdded.length === 0) {
    return { ...parsed, hitKind: "exact" };
  }
  const matchers = await loadIfcFastMatchers();
  for (const rel of changedOrAdded) {
    const base = path.basename(rel);
    if (matchers.boundaryBasenames.has(base) || OWNER_AND_RECEIPT_BASENAMES.has(base)) {
      return null;
    }
    const abs = path.join(normalizedRepoRoot, rel);
    const text = readFileSync(abs, "utf8");
    for (const re of matchers.textRegexes) {
      if (re.test(text)) return null;
    }
    const pre = matchers.ts.preProcessFile(text, true, true);
    if ((pre.ambientExternalModules?.length ?? 0) > 0 || (pre.referencedFiles?.length ?? 0) > 0) {
      return null;
    }
    for (const imp of pre.importedFiles ?? []) {
      const spec = imp.fileName;
      if (!spec || NON_TS_ASSET_SPEC_RE.test(spec)) continue;
      if (!spec.startsWith(".") && !spec.startsWith("@/")) continue;
      const resolved = resolveLocalWebSpecifier(spec, abs, normalizedWebDir);
      if (resolved === undefined) return null; // unresolved local import -> fail-closed
      if (resolved !== null) {
        const resolvedRel = path.relative(normalizedRepoRoot, resolved).replaceAll("\\", "/");
        if (importRootSet.has(resolvedRel)) return null;
      }
    }
  }
  return { ...parsed, hitKind: "scoped", changedCount: changedOrAdded.length };
}

/** @testonly */
export function writeIfcPassCache(cacheState, inputFingerprint, summary, extra = {}) {
  if (!cacheState?.enabled || !cacheState.ifcPassPath) return false;
  mkdirSync(cacheState.cacheDir, { recursive: true });
  writeFileSync(
    cacheState.ifcPassPath,
    `${JSON.stringify({
      schemaVersion: CACHE_SCHEMA_VERSION,
      webDir: cacheState.webDir,
      inputFingerprint,
      summary: summary.trim(),
      ...extra,
    }, null, 2)}\n`,
  );
  return true;
}

/** @testonly */
export function prepareWebCheckCache({
  cacheDir,
  mode = "read-write",
  repoRoot = DEFAULT_REPO_ROOT,
  webDir = DEFAULT_WEB_DIR,
}) {
  if (!cacheDir || mode === "off") {
    return { enabled: false, reused: false, reason: "disabled" };
  }
  mkdirSync(cacheDir, { recursive: true });
  const normalizedWebDir = path.resolve(webDir);
  const configFingerprint = computeWebCheckConfigFingerprint({ repoRoot, webDir: normalizedWebDir });
  const metaPath = path.join(cacheDir, META_FILENAME);
  const tsBuildInfoPath = path.join(cacheDir, TSBUILDINFO_FILENAME);
  const eslintCachePath = path.join(cacheDir, ESLINTCACHE_FILENAME);
  const ifcPassPath = path.join(cacheDir, IFC_PASS_FILENAME);

  let reused = false;
  let reason = "cold";
  if (mode === "write-only") {
    clearCacheArtifacts(cacheDir);
    reason = "write-only";
  } else if (!existsSync(metaPath)) {
    clearCacheArtifacts(cacheDir);
    reason = "missing-meta";
  } else {
    try {
      const meta = JSON.parse(readFileSync(metaPath, "utf8"));
      if (
        meta?.schemaVersion === CACHE_SCHEMA_VERSION
        && meta?.configFingerprint === configFingerprint
        && meta?.webDir === normalizedWebDir
      ) {
        reused = existsSync(tsBuildInfoPath) || existsSync(eslintCachePath) || existsSync(ifcPassPath);
        reason = reused ? "warm" : "empty";
      } else {
        clearCacheArtifacts(cacheDir);
        reason = "stale-meta";
      }
    } catch {
      clearCacheArtifacts(cacheDir);
      reason = "corrupt-meta";
    }
  }

  return {
    enabled: true,
    reused,
    reason,
    cacheDir,
    metaPath,
    tsBuildInfoPath,
    eslintCachePath,
    ifcPassPath,
    configFingerprint,
    webDir: normalizedWebDir,
  };
}

/** @testonly */
export function writeWebCheckCacheMeta(cacheState) {
  if (!cacheState?.enabled) return false;
  mkdirSync(cacheState.cacheDir, { recursive: true });
  writeFileSync(
    cacheState.metaPath,
    `${JSON.stringify({
      schemaVersion: CACHE_SCHEMA_VERSION,
      configFingerprint: cacheState.configFingerprint,
      webDir: cacheState.webDir,
    }, null, 2)}\n`,
  );
  return true;
}

function formatTsDiagnostics(ts, diagnostics, cwd) {
  return ts.formatDiagnostics(diagnostics, {
    getCanonicalFileName: (fileName) => fileName,
    getCurrentDirectory: () => cwd,
    getNewLine: () => "\n",
  });
}

function isSourceFileGlobalScope(ts, sf) {
  if (sf.fileName.endsWith(".json")) return false;
  if (!ts.isExternalModule(sf)) return true;
  if ((sf.moduleAugmentations?.length ?? 0) > 0) return true;
  for (const stmt of sf.statements) {
    if (ts.isModuleDeclaration(stmt)) {
      if (
        (stmt.flags & ts.NodeFlags.GlobalAugmentation)
        || (ts.isIdentifier(stmt.name) && stmt.name.text === "global")
        || ts.isStringLiteral(stmt.name)
      ) {
        return true;
      }
    }
  }
  return false;
}

function collectSourceFileDeps(ts, program, sf, options, host, resolutionCache) {
  const deps = new Set();
  const unresolved = new Set();
  for (const imp of sf.imports ?? []) {
    const spec = imp.text;
    if (typeof spec !== "string" || !spec) continue;
    let resolved = typeof program.getResolvedModuleFromModuleSpecifier === "function"
      ? program.getResolvedModuleFromModuleSpecifier(imp, sf)?.resolvedModule?.resolvedFileName
      : undefined;
    if (!resolved) {
      resolved = ts.resolveModuleName(spec, sf.fileName, options, host, resolutionCache)?.resolvedModule?.resolvedFileName;
    }
    if (resolved) deps.add(path.resolve(resolved));
    else unresolved.add(spec);
  }
  for (const ref of sf.referencedFiles ?? []) {
    deps.add(path.resolve(path.dirname(sf.fileName), ref.fileName));
  }
  for (const typeRef of sf.typeReferenceDirectives ?? []) {
    const r = ts.resolveTypeReferenceDirective(typeRef.fileName, sf.fileName, options, host)?.resolvedTypeReferenceDirective?.resolvedFileName;
    if (r) deps.add(path.resolve(r));
    else unresolved.add(`types:${typeRef.fileName}`);
  }
  return {
    deps: [...deps].sort(),
    unresolved: [...unresolved].sort(),
  };
}

function extractDtsAbiDeps(ts, dtsText, sourceFileName, options, host, resolutionCache) {
  const pre = ts.preProcessFile(dtsText, true, false);
  if ((pre.ambientExternalModules?.length ?? 0) > 0) {
    return { ok: false, affectsGlobal: true, deps: [] };
  }
  const specs = new Set();
  for (const imp of pre.importedFiles ?? []) specs.add(imp.fileName);
  const dtsSf = ts.createSourceFile(`${sourceFileName}.d.ts`, dtsText, ts.ScriptTarget.Latest, false);
  let affectsGlobal = false;
  function visit(node) {
    if (affectsGlobal) return;
    if (ts.isModuleDeclaration(node)) {
      if (
        (node.flags & ts.NodeFlags.GlobalAugmentation)
        || (ts.isIdentifier(node.name) && node.name.text === "global")
        || ts.isStringLiteral(node.name)
      ) {
        affectsGlobal = true;
        return;
      }
    } else if (ts.isImportTypeNode(node)) {
      if (ts.isLiteralTypeNode(node.argument) && ts.isStringLiteral(node.argument.literal)) {
        specs.add(node.argument.literal.text);
      } else {
        affectsGlobal = true;
        return;
      }
    } else if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) {
      if (node.moduleSpecifier && ts.isStringLiteral(node.moduleSpecifier)) {
        specs.add(node.moduleSpecifier.text);
      }
    } else if (ts.isExternalModuleReference(node) && ts.isStringLiteral(node.expression)) {
      specs.add(node.expression.text);
    }
    ts.forEachChild(node, visit);
  }
  visit(dtsSf);
  if (affectsGlobal) return { ok: false, affectsGlobal: true, deps: [] };
  const resolved = new Set();
  for (const ref of pre.referencedFiles ?? []) {
    resolved.add(path.resolve(path.dirname(sourceFileName), ref.fileName));
  }
  for (const typeRef of pre.typeReferenceDirectives ?? []) {
    const r = ts.resolveTypeReferenceDirective(typeRef.fileName, sourceFileName, options, host)?.resolvedTypeReferenceDirective?.resolvedFileName;
    if (!r) return { ok: false, affectsGlobal: false, deps: [] };
    resolved.add(path.resolve(r));
  }
  for (const spec of specs) {
    const r = ts.resolveModuleName(spec, sourceFileName, options, host, resolutionCache)?.resolvedModule?.resolvedFileName;
    if (!r) return { ok: false, affectsGlobal: false, deps: [] };
    resolved.add(path.resolve(r));
  }
  return { ok: true, affectsGlobal: false, deps: [...resolved].sort() };
}

function hashCompilerOptions(options) {
  const entries = Object.entries(options)
    .filter(([key, value]) => key !== "configFilePath" && value !== undefined)
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  return sha256Text(JSON.stringify(entries));
}

function loadAbiTypecheckCache(tsBuildInfoPath, { tsVersion, webDir, optionsHash }) {
  if (!existsSync(tsBuildInfoPath)) return { cache: null, reason: "missing-cache" };
  try {
    const parsed = JSON.parse(readFileSync(tsBuildInfoPath, "utf8"));
    if (
      parsed?.schemaVersion !== CACHE_SCHEMA_VERSION
      || parsed?.format !== "abi-v1"
      || parsed?.tsVersion !== tsVersion
      || parsed?.webDir !== webDir
      || parsed?.optionsHash !== optionsHash
      || !parsed?.files
      || typeof parsed.files !== "object"
    ) {
      return { cache: null, reason: "stale-header" };
    }
    return { cache: parsed, reason: null };
  } catch {
    return { cache: null, reason: "corrupt-cache" };
  }
}

/**
 * Runs fail-closed incremental Web typechecking with `.d.ts` ABI-gated
 * invalidation while preserving exact `tsc --noEmit` diagnostics parity.
 *
 * TypeScript 5.9's `createEmitAndSemanticDiagnosticsBuilderProgram` under
 * `isolatedModules: true` + `emitDeclarationOnly: true` resets every direct
 * importer's signature to its raw source version inside
 * `handleDtsMayChangeOfReferencingExportOfAffectedFile`, forcing a full
 * transitive re-check (220+ files) whenever any shared file changes an export,
 * even when none of its direct importers change their `.d.ts` or re-export it.
 *
 * Instead, this helper persists each file's source hash, resolved source deps,
 * emitted `.d.ts` hash, and resolved `.d.ts` ABI deps (`dtsDeps`) in memory
 * (never writing `.d.ts` files to disk). On warm runs, invalidation stops at
 * any direct importer `B` whose emitted `.d.ts` is clean (`dtsOk`), byte-for-
 * byte unchanged, and does not reference any ABI-changed file. Any global or
 * ambient augmentation, declaration-emit diagnostic (e.g. TS4023), unresolved
 * `.d.ts` specifier, or compiler-option/TS-version change fails closed.
 *
 * @testonly
 */
export async function runIncrementalTypecheck({
  webDir = DEFAULT_WEB_DIR,
  tsBuildInfoPath,
}) {
  // Lazy-load TypeScript so lightweight `--fingerprint` / `--check-dirty` CLI
  // hooks stay ~40ms instead of paying ~400ms to load the compiler.
  const { default: ts } = await import("typescript");
  const normalizedWebDir = path.resolve(webDir);
  const normalizedBuildInfoPath = path.resolve(tsBuildInfoPath);
  const configPath = path.join(normalizedWebDir, "tsconfig.json");
  const readResult = ts.readConfigFile(configPath, ts.sys.readFile);
  if (readResult.error) {
    return {
      ok: false,
      diagnostics: [readResult.error],
      formatted: formatTsDiagnostics(ts, [readResult.error], normalizedWebDir),
    };
  }
  const parsed = ts.parseJsonConfigFileContent(
    readResult.config,
    ts.sys,
    normalizedWebDir,
    {
      noEmit: false,
      emitDeclarationOnly: true,
      declaration: true,
      declarationMap: false,
      sourceMap: false,
      incremental: false,
      outDir: path.join(normalizedWebDir, VIRTUAL_DTS_DIRNAME),
    },
    configPath,
  );
  const options = parsed.options;
  const host = ts.createCompilerHost(options);
  host.writeFile = () => {};
  const resolutionCache = ts.createModuleResolutionCache(
    normalizedWebDir,
    (fileName) => host.getCanonicalFileName(fileName),
    options,
  );
  host.getModuleResolutionCache = () => resolutionCache;

  const program = ts.createProgram(parsed.fileNames, options, host, undefined, parsed.errors, parsed.projectReferences);
  const sharedDiagnostics = [
    ...parsed.errors,
    ...program.getConfigFileParsingDiagnostics(),
    ...program.getOptionsDiagnostics(),
    ...program.getGlobalDiagnostics(),
  ];
  if (sharedDiagnostics.length > 0) {
    return {
      ok: false,
      diagnostics: sharedDiagnostics,
      formatted: formatTsDiagnostics(ts, sharedDiagnostics, normalizedWebDir),
    };
  }

  const optionsHash = hashCompilerOptions(options);
  const { cache, reason: cacheMissReason } = loadAbiTypecheckCache(normalizedBuildInfoPath, {
    tsVersion: ts.version,
    webDir: normalizedWebDir,
    optionsHash,
  });

  const toRel = (abs) => path.relative(normalizedWebDir, abs).replaceAll("\\", "/");
  const sfByRel = new Map();
  const currentMeta = new Map();
  const reverseDeps = new Map();
  const sourceFiles = program.getSourceFiles();
  let fullReason = cache ? null : cacheMissReason;

  for (const sf of sourceFiles) {
    const abs = path.resolve(sf.fileName);
    const rel = toRel(abs);
    sfByRel.set(rel, sf);
    const version = sha256Text(sf.text);
    const affectsGlobal = isSourceFileGlobalScope(ts, sf);
    const isDefaultLib = program.isSourceFileDefaultLibrary(sf);
    const isDts = sf.isDeclarationFile;
    const isJson = abs.endsWith(".json");
    const { deps, unresolved } = collectSourceFileDeps(ts, program, sf, options, host, resolutionCache);
    const relDeps = deps.map(toRel);
    currentMeta.set(rel, {
      abs,
      rel,
      version,
      deps: relDeps,
      unresolved,
      isDts,
      isJson,
      isDefaultLib,
      affectsGlobal,
    });
    for (const depRel of relDeps) {
      let set = reverseDeps.get(depRel);
      if (!set) {
        set = new Set();
        reverseDeps.set(depRel, set);
      }
      set.add(rel);
    }
  }

  const computedAbi = new Map();
  const computeDtsAbi = (rel) => {
    if (computedAbi.has(rel)) return computedAbi.get(rel);
    const meta = currentMeta.get(rel);
    const sf = sfByRel.get(rel);
    if (!meta || !sf) {
      const fallback = { dtsHash: null, dtsDeps: [], dtsOk: false, affectsGlobal: true };
      computedAbi.set(rel, fallback);
      return fallback;
    }
    if (meta.isDts) {
      const hasUnresolvedNonAsset = meta.unresolved.some((spec) => !NON_TS_ASSET_SPEC_RE.test(spec));
      const res = {
        dtsHash: meta.version,
        dtsDeps: meta.deps,
        dtsOk: !hasUnresolvedNonAsset,
        affectsGlobal: meta.affectsGlobal,
      };
      computedAbi.set(rel, res);
      return res;
    }
    if (meta.isJson) {
      const res = { dtsHash: meta.version, dtsDeps: [], dtsOk: true, affectsGlobal: false };
      computedAbi.set(rel, res);
      return res;
    }
    let dtsText = null;
    let dtsCount = 0;
    const emitRes = program.emit(
      sf,
      (fileName, text) => {
        if (/\.(?:d\.ts|d\.mts|d\.cts)$/u.test(fileName)) {
          dtsText = text;
          dtsCount += 1;
        }
      },
      undefined,
      true,
    );
    if (emitRes.emitSkipped || dtsCount !== 1 || dtsText === null || emitRes.diagnostics.length > 0) {
      const res = { dtsHash: null, dtsDeps: meta.deps, dtsOk: false, affectsGlobal: meta.affectsGlobal };
      computedAbi.set(rel, res);
      return res;
    }
    const extracted = extractDtsAbiDeps(ts, dtsText, sf.fileName, options, host, resolutionCache);
    const res = extracted.ok
      ? {
          dtsHash: sha256Text(dtsText),
          dtsDeps: extracted.deps.map(toRel),
          dtsOk: true,
          affectsGlobal: meta.affectsGlobal || extracted.affectsGlobal,
        }
      : {
          dtsHash: null,
          dtsDeps: meta.deps,
          dtsOk: false,
          affectsGlobal: meta.affectsGlobal || extracted.affectsGlobal,
        };
    computedAbi.set(rel, res);
    return res;
  };

  const changedFiles = new Set();
  const needsCheck = new Set();
  const abiChanged = new Set();

  if (!fullReason) {
    // Detect removed files (fail closed on removed global-scope files).
    for (const [rel, prev] of Object.entries(cache.files)) {
      if (!currentMeta.has(rel)) {
        if (prev?.affectsGlobal || prev?.isDefaultLib) {
          fullReason = `removed-global:${rel}`;
          break;
        }
        // Any remaining importer already has changed `deps`, and we add its cached reverse edges defensively.
        for (const [otherRel, otherPrev] of Object.entries(cache.files)) {
          if (currentMeta.has(otherRel) && otherPrev?.deps?.includes(rel)) {
            changedFiles.add(otherRel);
          }
        }
      }
    }
  }

  if (!fullReason) {
    for (const [rel, meta] of currentMeta.entries()) {
      const prev = cache.files[rel];
      if (!prev) {
        if (meta.affectsGlobal || meta.isDefaultLib) {
          fullReason = `added-global:${rel}`;
          break;
        }
        changedFiles.add(rel);
      } else if (
        prev.version !== meta.version
        || Boolean(prev.affectsGlobal) !== Boolean(meta.affectsGlobal)
        || !arraysEqual(prev.deps, meta.deps)
        || !arraysEqual(prev.unresolved ?? [], meta.unresolved)
      ) {
        if (meta.isDefaultLib || Boolean(prev.affectsGlobal) !== Boolean(meta.affectsGlobal)) {
          fullReason = `changed-global:${rel}`;
          break;
        }
        changedFiles.add(rel);
      }
    }
  }

  if (!fullReason && changedFiles.size > 0) {
    const queue = [];
    for (const rel of changedFiles) {
      needsCheck.add(rel);
      const prev = cache.files[rel];
      const abi = computeDtsAbi(rel);
      const changed = !prev
        || !prev.dtsOk
        || !abi.dtsOk
        || prev.dtsHash !== abi.dtsHash
        || !arraysEqual(prev.dtsDeps, abi.dtsDeps);
      if (changed) {
        if (abi.affectsGlobal) {
          fullReason = `abi-global:${rel}`;
          break;
        }
        abiChanged.add(rel);
        queue.push(rel);
      }
    }
    while (!fullReason && queue.length > 0) {
      const x = queue.pop();
      for (const b of reverseDeps.get(x) ?? []) {
        needsCheck.add(b);
        if (abiChanged.has(b)) continue;
        const prev = cache.files[b];
        const metaB = currentMeta.get(b);
        if (!prev || !prev.dtsOk || prev.dtsDeps.includes(x)) {
          if (metaB?.affectsGlobal) {
            fullReason = `abi-global:${b}`;
            break;
          }
          abiChanged.add(b);
          queue.push(b);
          continue;
        }
        const abiB = computeDtsAbi(b);
        if (!abiB.dtsOk || abiB.dtsHash !== prev.dtsHash || !arraysEqual(abiB.dtsDeps, prev.dtsDeps)) {
          if (abiB.affectsGlobal) {
            fullReason = `abi-global:${b}`;
            break;
          }
          abiChanged.add(b);
          queue.push(b);
        }
      }
    }
  }

  const checkableTotal = sourceFiles.filter((sf) => !sf.isDeclarationFile && !sf.fileName.endsWith(".json")).length;
  const skipLibCheck = Boolean(options.skipLibCheck);
  const diagnostics = [];
  let checkedCount = 0;

  if (fullReason) {
    diagnostics.push(
      ...program.getSyntacticDiagnostics(),
      ...program.getSemanticDiagnostics(),
    );
    checkedCount = checkableTotal;
  } else {
    for (const rel of needsCheck) {
      const sf = sfByRel.get(rel);
      if (!sf) continue;
      if (skipLibCheck && sf.isDeclarationFile) continue;
      if (sf.fileName.endsWith(".json")) continue;
      checkedCount += 1;
      diagnostics.push(
        ...program.getSyntacticDiagnostics(sf),
        ...program.getSemanticDiagnostics(sf),
      );
    }
  }

  if (diagnostics.length > 0) {
    return {
      ok: false,
      diagnostics,
      formatted: formatTsDiagnostics(ts, diagnostics, normalizedWebDir),
      stats: {
        mode: fullReason ? "full" : "incremental",
        fullReason,
        checkedCount,
        totalCount: checkableTotal,
        abiChangedCount: abiChanged.size,
      },
    };
  }

  // Persist the ABI cache only when typechecking succeeded.
  const nextFiles = {};
  for (const [rel, meta] of currentMeta.entries()) {
    const prev = fullReason ? null : cache.files[rel];
    const mustRefreshAbi = fullReason || changedFiles.has(rel) || abiChanged.has(rel) || computedAbi.has(rel) || !prev;
    const abi = mustRefreshAbi
      ? computeDtsAbi(rel)
      : { dtsHash: prev.dtsHash, dtsDeps: prev.dtsDeps, dtsOk: prev.dtsOk };
    nextFiles[rel] = {
      version: meta.version,
      deps: meta.deps,
      ...(meta.unresolved.length > 0 ? { unresolved: meta.unresolved } : {}),
      ...(meta.affectsGlobal ? { affectsGlobal: true } : {}),
      ...(meta.isDefaultLib ? { isDefaultLib: true } : {}),
      dtsHash: abi.dtsHash,
      dtsDeps: abi.dtsDeps,
      dtsOk: abi.dtsOk,
    };
  }

  mkdirSync(path.dirname(normalizedBuildInfoPath), { recursive: true });
  writeFileSync(
    normalizedBuildInfoPath,
    `${JSON.stringify({
      schemaVersion: CACHE_SCHEMA_VERSION,
      format: "abi-v1",
      tsVersion: ts.version,
      webDir: normalizedWebDir,
      optionsHash,
      files: nextFiles,
    })}\n`,
  );

  return {
    ok: true,
    diagnostics: [],
    formatted: "",
    stats: {
      mode: fullReason ? "full" : "incremental",
      fullReason,
      checkedCount,
      totalCount: checkableTotal,
      abiChangedCount: abiChanged.size,
    },
  };
}

/** @testonly */
export function buildCheckToolInvocations({ webDir = DEFAULT_WEB_DIR, cacheState }) {
  const tscBin = path.join(webDir, "node_modules", "typescript", "bin", "tsc");
  const eslintBin = path.join(webDir, "node_modules", "eslint", "bin", "eslint.js");
  const eslintArgs = cacheState?.enabled
    ? ["--cache", "--cache-strategy", "content", "--cache-location", cacheState.eslintCachePath, ESLINT_TARGET]
    : [ESLINT_TARGET];
  return {
    tsc: cacheState?.enabled
      ? {
          command: process.execPath,
          args: [
            SCRIPT_FILE,
            "--typecheck",
            "--web-dir",
            path.resolve(webDir),
            "--tsbuildinfo",
            cacheState.tsBuildInfoPath,
          ],
        }
      : { command: process.execPath, args: [tscBin, "--noEmit"] },
    eslint: { command: process.execPath, args: [eslintBin, ...eslintArgs] },
    ifc: {
      command: process.execPath,
      args: cacheState?.enabled
        ? [
            path.resolve(webDir, "../../scripts/check-unidirectional-ifc.mjs"),
            "--deps-out",
            path.join(cacheState.cacheDir, IFC_DEPS_TMP_FILENAME),
          ]
        : [path.resolve(webDir, "../../scripts/check-unidirectional-ifc.mjs")],
    },
  };
}

function execTool(name, { command, args }, cwd) {
  const startedAt = Date.now();
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      cwd,
      env: process.env,
      stdio: ["ignore", "pipe", "pipe"],
    });
    const stdoutChunks = [];
    const stderrChunks = [];
    child.stdout.on("data", (chunk) => stdoutChunks.push(chunk));
    child.stderr.on("data", (chunk) => stderrChunks.push(chunk));
    child.on("error", reject);
    child.on("close", (code, signal) => {
      resolve({
        name,
        code: code ?? (signal ? 1 : 0),
        signal,
        elapsedMs: Date.now() - startedAt,
        stdout: Buffer.concat(stdoutChunks).toString("utf8"),
        stderr: Buffer.concat(stderrChunks).toString("utf8"),
      });
    });
  });
}

function writeGithubOutputs(pairs) {
  const outputPath = process.env.GITHUB_OUTPUT;
  if (!outputPath) return;
  const lines = Object.entries(pairs).map(([key, value]) => `${key}=${value}`);
  appendFileSync(outputPath, `${lines.join("\n")}\n`);
}

function parseFlagValue(argv, flag) {
  const index = argv.indexOf(flag);
  return index >= 0 && index + 1 < argv.length ? argv[index + 1] : null;
}

async function main(argv = process.argv.slice(2)) {
  const cacheDir = parseFlagValue(argv, "--dir") ?? resolveWebCheckCacheDir();
  const useGithubOutput = argv.includes("--github-output");

  if (argv.includes("--typecheck")) {
    const webDir = parseFlagValue(argv, "--web-dir") ?? DEFAULT_WEB_DIR;
    const tsBuildInfoPath = parseFlagValue(argv, "--tsbuildinfo");
    if (!tsBuildInfoPath) {
      throw new Error("--typecheck requires --tsbuildinfo <path>");
    }
    const result = await runIncrementalTypecheck({ webDir, tsBuildInfoPath });
    if (result.stats) {
      const detail = result.stats.mode === "full"
        ? `full (${result.stats.fullReason}), ${result.stats.checkedCount}/${result.stats.totalCount} files`
        : `incremental ${result.stats.checkedCount}/${result.stats.totalCount} files (${result.stats.abiChangedCount} abi-changed)`;
      process.stdout.write(`[web-check:tsc] ${detail}\n`);
    }
    if (result.formatted) {
      process.stderr.write(result.formatted);
    }
    process.exit(result.ok ? 0 : 1);
  }

  if (argv.includes("--fingerprint")) {
    const fingerprint = fingerprintWebCheckCache(cacheDir);
    if (useGithubOutput) writeGithubOutputs({ fingerprint });
    else console.log(fingerprint);
    return;
  }

  if (argv.includes("--check-dirty")) {
    const before = parseFlagValue(argv, "--before") ?? "";
    const fingerprint = fingerprintWebCheckCache(cacheDir);
    const dirty = fingerprint !== "empty" && fingerprint !== before;
    if (useGithubOutput) writeGithubOutputs({ fingerprint, dirty: String(dirty) });
    else console.log(JSON.stringify({ before, fingerprint, dirty }));
    return;
  }

  const mode = resolveWebCheckCacheMode();
  const cacheState = prepareWebCheckCache({
    cacheDir,
    mode,
    repoRoot: DEFAULT_REPO_ROOT,
    webDir: DEFAULT_WEB_DIR,
  });
  const invocations = buildCheckToolInvocations({ webDir: DEFAULT_WEB_DIR, cacheState });

  const startedAt = Date.now();
  const ifcBaseFingerprint = cacheState.enabled
    ? computeIfcBaseFingerprint({ repoRoot: DEFAULT_REPO_ROOT, webDir: DEFAULT_WEB_DIR })
    : null;
  const ifcWebSnapshot = cacheState.enabled
    ? collectIfcWebSourceHashes({ repoRoot: DEFAULT_REPO_ROOT, webDir: DEFAULT_WEB_DIR })
    : null;
  const ifcInputFingerprint = cacheState.enabled && ifcBaseFingerprint && ifcWebSnapshot
    ? sha256Text(`${CACHE_SCHEMA_VERSION}\0${ifcBaseFingerprint}\0${ifcWebSnapshot.webFingerprint}`)
    : null;
  const ifcDepsTmpPath = cacheState.enabled ? path.join(cacheState.cacheDir, IFC_DEPS_TMP_FILENAME) : null;
  if (ifcDepsTmpPath) rmSync(ifcDepsTmpPath, { force: true });

  const cachedIfcPass = mode === "read-write" && ifcInputFingerprint
    ? await evaluateIfcPassCache(cacheState, {
        repoRoot: DEFAULT_REPO_ROOT,
        webDir: DEFAULT_WEB_DIR,
        baseFingerprint: ifcBaseFingerprint,
        inputFingerprint: ifcInputFingerprint,
        webFileHashes: ifcWebSnapshot.hashes,
      })
    : null;

  const results = await Promise.all(Object.entries(invocations).map(([name, command]) => {
    if (name === "ifc" && cachedIfcPass) {
      const label = cachedIfcPass.hitKind === "scoped"
        ? `cached-scoped, ${cachedIfcPass.changedCount} non-watched`
        : "cached";
      return Promise.resolve({
        name,
        code: 0,
        signal: null,
        elapsedMs: 0,
        stdout: `${cachedIfcPass.summary} (${label})\n`,
        stderr: "",
        cached: true,
        cacheLabel: cachedIfcPass.hitKind === "scoped" ? "cached-scoped" : "cached",
      });
    }
    return execTool(name, command, DEFAULT_WEB_DIR);
  }));

  for (const result of results) {
    if (result.stdout) process.stdout.write(result.stdout);
    if (result.stderr) process.stderr.write(result.stderr);
  }

  const totalSec = ((Date.now() - startedAt) / 1000).toFixed(1);
  const timings = results
    .map((result) => `${result.name}=${result.cached ? (result.cacheLabel ?? "cached") : `${(result.elapsedMs / 1000).toFixed(1)}s`}`)
    .join(" ");
  console.log(
    `[web-check] ${timings} wall=${totalSec}s (cache=${cacheState.enabled ? cacheState.reason : "off"})`,
  );

  const failed = results.some(result => result.code !== 0);
  if (!failed && cacheState.enabled) {
    const ifcResult = results.find(result => result.name === "ifc");
    if (ifcResult && !ifcResult.cached && ifcInputFingerprint && ifcBaseFingerprint && ifcWebSnapshot) {
      const summaryLine = ifcResult.stdout.trim().split("\n").pop() || "OK: Unidirectional IFC + Purity gate passed.";
      const extra = {
        baseFingerprint: ifcBaseFingerprint,
        allWebHashes: ifcWebSnapshot.hashes,
      };
      if (ifcDepsTmpPath && existsSync(ifcDepsTmpPath)) {
        try {
          const parsedDeps = JSON.parse(readFileSync(ifcDepsTmpPath, "utf8"));
          if (Array.isArray(parsedDeps?.watchedFiles) && parsedDeps.watchedFiles.length > 0) {
            const watchedHashes = {};
            for (const rel of parsedDeps.watchedFiles) {
              if (ifcWebSnapshot.hashes[rel] !== undefined) {
                watchedHashes[rel] = ifcWebSnapshot.hashes[rel];
              } else {
                const abs = path.join(DEFAULT_REPO_ROOT, rel);
                if (existsSync(abs)) watchedHashes[rel] = sha256File(abs);
              }
            }
            extra.watchedHashes = watchedHashes;
            if (Array.isArray(parsedDeps?.importRoots) && parsedDeps.importRoots.length > 0) {
              extra.importRoots = parsedDeps.importRoots;
            }
          }
        } catch {
          // fail closed: omit watchedHashes so next run requires exact match
        }
      }
      writeIfcPassCache(cacheState, ifcInputFingerprint, summaryLine, extra);
    }
    writeWebCheckCacheMeta(cacheState);
  }
  if (ifcDepsTmpPath) rmSync(ifcDepsTmpPath, { force: true });
  process.exit(failed ? 1 : 0);
}

if (process.argv[1] && path.resolve(process.argv[1]) === SCRIPT_FILE) {
  await main();
}
