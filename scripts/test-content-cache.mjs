import { hash } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, statSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import process from "node:process";

const CACHE_SCHEMA_VERSION = 1;
const IGNORED_DIRS = new Set([
  ".git",
  ".next",
  ".open-next",
  ".turbo",
  ".wrangler",
  "node_modules",
  "target",
  "coverage",
  "_build",
]);

const STATIC_IMPORT_RE = /(?:from\s+|import\s*\(\s*|require\s*\(\s*)["']([^"']+)["']/gu;
const URL_ASSET_RE = /new\s+URL\(\s*["']([^"']+)["']\s*,\s*import\.meta\.url\s*\)/gu;
const CJS_SOURCE_RE = /compileCommonJsSourceModule\s*\([^,]+,\s*["']([^"']+)["']/gu;
const DYNAMIC_IMPORT_RE = /\bimport\s*\(\s*(?!["'])/u;
const WORKERD_OR_FULL_HUB_RE = /\b(?:startHubWorker|startPgHubWorker|startMockUserHubWorker|startJwtPgHubWorker|startGitHubUserWorker|startInProcessHub|createInProcessHub|unstable_dev)\b|index-scoped-authority-test|wrangler\.test\.toml|in-process-hub/u;
const POSTGRES_OR_MIGRATION_RE = /\b(?:XMATRIX_TEST_POSTGRES_URL|XMATRIX_REQUIRE_POSTGRES_TEST|isolatedPostgres|spaceSecretFixture|inTestTransaction)\b|from\s+["']pg["']|packages\/db\/migrations/u;
const REPO_META_RE = /\.github\/|workflows\/ci\.yml|turbo\.json|git\s+ls-files|readdirSync\s*\(/u;

const RELATIVE_EXTENSIONS = [
  "",
  ".ts",
  ".mts",
  ".tsx",
  ".js",
  ".mjs",
  ".cjs",
  ".json",
  ".md",
  "/index.ts",
  "/index.mts",
  "/index.js",
  "/index.mjs",
];

function toPosix(p) {
  return p.replaceAll("\\", "/");
}

function expandHome(raw) {
  if (!raw) return "";
  return raw.startsWith("~/") ? path.join(os.homedir(), raw.slice(2)) : path.resolve(raw);
}

function resolveTestContentCacheFile(scope, env = process.env) {
  const rawDir = env.XMATRIX_TEST_CONTENT_CACHE_DIR?.trim();
  if (!rawDir || rawDir === "off" || rawDir === "0") return null;
  if (env.XMATRIX_TEST_CONTENT_CACHE === "0" || env.XMATRIX_TEST_CONTENT_CACHE === "false") return null;
  const dir = expandHome(rawDir);
  return path.join(dir, `${scope}.json`);
}

function loadTestContentCache(cacheFile) {
  const entries = new Map();
  if (!cacheFile || !existsSync(cacheFile)) return entries;
  try {
    const parsed = JSON.parse(readFileSync(cacheFile, "utf8"));
    if (parsed?.schemaVersion !== CACHE_SCHEMA_VERSION || typeof parsed.entries !== "object" || !parsed.entries) {
      return entries;
    }
    for (const [key, value] of Object.entries(parsed.entries)) {
      if (typeof value === "string" && value.length === 64) {
        entries.set(key, value);
      }
    }
  } catch {
    return new Map();
  }
  return entries;
}

function saveTestContentCache(cacheFile, entriesMap) {
  if (!cacheFile) return;
  try {
    mkdirSync(path.dirname(cacheFile), { recursive: true });
    const sortedEntries = Object.fromEntries(
      [...entriesMap.entries()].sort((a, b) => a[0].localeCompare(b[0])),
    );
    const payload = JSON.stringify({
      schemaVersion: CACHE_SCHEMA_VERSION,
      entries: sortedEntries,
    });
    const tmp = `${cacheFile}.${process.pid}.tmp`;
    writeFileSync(tmp, payload, "utf8");
    renameSync(tmp, cacheFile);
  } catch {
    // Best-effort cache write; never fail a passing test run on cache I/O.
  }
}

function createTestHasher(rootDir) {
  const fileHashCache = new Map();
  const dirHashCache = new Map();
  const workspaceMap = new Map();
  const workspaceHashCache = new Map();
  const fileAnalysisCache = new Map();

  // Discover workspace packages once (`packages/*` and `apps/*`).
  for (const parent of ["packages", "apps"]) {
    const base = path.join(rootDir, parent);
    if (!existsSync(base)) continue;
    for (const entry of readdirSync(base, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue;
      const pkgDir = path.join(base, entry.name);
      const pkgJsonPath = path.join(pkgDir, "package.json");
      if (!existsSync(pkgJsonPath)) continue;
      try {
        const pkg = JSON.parse(readFileSync(pkgJsonPath, "utf8"));
        if (typeof pkg.name === "string") {
          workspaceMap.set(pkg.name, {
            dir: pkgDir,
            relDir: toPosix(path.relative(rootDir, pkgDir)),
            deps: Object.keys({ ...pkg.dependencies, ...pkg.devDependencies })
              .filter((dep) => dep.startsWith("@xmatrix/")),
          });
        }
      } catch {
        // Ignore malformed manifests.
      }
    }
  }

  function hashFile(absPath) {
    const cached = fileHashCache.get(absPath);
    if (cached !== undefined) return cached;
    try {
      const digest = hash("sha256", readFileSync(absPath));
      fileHashCache.set(absPath, digest);
      return digest;
    } catch {
      fileHashCache.set(absPath, "missing");
      return "missing";
    }
  }

  function hashDirectory(absDir, { excludeTests = false } = {}) {
    const key = `${absDir}|${excludeTests ? "notest" : "all"}`;
    const cached = dirHashCache.get(key);
    if (cached !== undefined) return cached;
    if (!existsSync(absDir)) {
      dirHashCache.set(key, "missing");
      return "missing";
    }
    const collected = [];
    const walk = (dir) => {
      for (const entry of readdirSync(dir, { withFileTypes: true })) {
        if (IGNORED_DIRS.has(entry.name)) continue;
        if (excludeTests && (entry.name === "test" || entry.name === "e2e" || /\.test\.|\.spec\.|\.e2e\./u.test(entry.name))) {
          continue;
        }
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) walk(full);
        else if (entry.isFile()) collected.push(full);
      }
    };
    walk(absDir);
    collected.sort();
    const parts = collected.map((file) => `${toPosix(path.relative(rootDir, file))}:${hashFile(file)}`);
    const digest = hash("sha256", parts.join("\n"));
    dirHashCache.set(key, digest);
    return digest;
  }

  function hashWorkspacePackage(pkgName, stack = new Set()) {
    const cached = workspaceHashCache.get(pkgName);
    if (cached !== undefined) return cached;
    const meta = workspaceMap.get(pkgName);
    if (!meta) return "external";
    if (stack.has(pkgName)) return "cycle";
    stack.add(pkgName);
    const parts = [
      `pkg:${pkgName}`,
      `manifest:${hashFile(path.join(meta.dir, "package.json"))}`,
      `src:${hashDirectory(path.join(meta.dir, "src"), { excludeTests: true })}`,
      `dist:${hashDirectory(path.join(meta.dir, "dist"), { excludeTests: true })}`,
      `generated:${hashDirectory(path.join(meta.dir, "generated"))}`,
    ];
    for (const dep of meta.deps.sort()) {
      parts.push(`dep:${dep}=${hashWorkspacePackage(dep, stack)}`);
    }
    stack.delete(pkgName);
    const digest = hash("sha256", parts.join("\n"));
    workspaceHashCache.set(pkgName, digest);
    return digest;
  }

  function resolveRelativeImport(fromFile, specifier) {
    const baseDir = path.dirname(fromFile);
    const clean = specifier.split("?")[0].split("#")[0];
    const candidates = [path.resolve(baseDir, clean)];
    if (clean.endsWith(".js")) {
      candidates.push(path.resolve(baseDir, `${clean.slice(0, -3)}.ts`));
      candidates.push(path.resolve(baseDir, `${clean.slice(0, -3)}.tsx`));
    } else if (clean.endsWith(".mjs")) {
      candidates.push(path.resolve(baseDir, `${clean.slice(0, -4)}.mts`));
    }
    for (const base of candidates) {
      for (const ext of RELATIVE_EXTENSIONS) {
        const candidate = `${base}${ext}`;
        try {
          if (statSync(candidate).isFile()) return candidate;
        } catch {
          // Try next candidate.
        }
      }
    }
    return null;
  }

  function owningPackageDir(absFile) {
    const rel = toPosix(path.relative(rootDir, absFile));
    const match = /^((?:packages|apps)\/[^/]+)\//u.exec(rel);
    return match ? path.join(rootDir, match[1]) : null;
  }

  function analyzeFile(absFile) {
    const cached = fileAnalysisCache.get(absFile);
    if (cached) return cached;
    let source = "";
    try {
      source = readFileSync(absFile, "utf8");
    } catch {
      const empty = {
        relativeImports: [],
        workspaceImports: [],
        unresolvedRelative: true,
        dynamicImport: false,
        fullHub: false,
        postgres: false,
        repoMeta: false,
      };
      fileAnalysisCache.set(absFile, empty);
      return empty;
    }
    const relativeImports = [];
    const workspaceImports = new Set();
    let unresolvedRelative = false;

    const handleSpecifier = (spec) => {
      if (spec.startsWith("./") || spec.startsWith("../")) {
        const resolved = resolveRelativeImport(absFile, spec);
        if (resolved) relativeImports.push(resolved);
        else unresolvedRelative = true;
      } else if (spec.startsWith("@xmatrix/")) {
        const pkgName = spec.split("/").slice(0, 2).join("/");
        workspaceImports.add(pkgName);
      }
    };

    for (const re of [STATIC_IMPORT_RE, URL_ASSET_RE, CJS_SOURCE_RE]) {
      re.lastIndex = 0;
      let match;
      while ((match = re.exec(source)) !== null) {
        handleSpecifier(match[1]);
      }
    }

    const analysis = {
      relativeImports,
      workspaceImports: [...workspaceImports].sort(),
      unresolvedRelative,
      dynamicImport: DYNAMIC_IMPORT_RE.test(source),
      fullHub: WORKERD_OR_FULL_HUB_RE.test(source),
      postgres: POSTGRES_OR_MIGRATION_RE.test(source),
      repoMeta: REPO_META_RE.test(source),
    };
    fileAnalysisCache.set(absFile, analysis);
    return analysis;
  }

  const globalLockHash = hashFile(path.join(rootDir, "pnpm-lock.yaml"));
  const selfHash = hashFile(path.join(rootDir, "scripts/test-content-cache.mjs"));

  function computeTestInputHash(testRelPath, { extraFiles = [], forcePostgres = false } = {}) {
    const absEntry = path.resolve(rootDir, testRelPath);
    const visited = new Set();
    const queue = [absEntry];
    const workspacePkgs = new Set();
    const fallbackDirs = new Set();
    let needsFullHub = testRelPath.endsWith(".e2e.mjs");
    let needsPostgres = forcePostgres;
    let needsRepoMeta = false;

    while (queue.length > 0) {
      const current = queue.pop();
      if (visited.has(current)) continue;
      visited.add(current);
      if (!/\.(?:[cm]?[jt]sx?)$/u.test(current)) continue;
      const analysis = analyzeFile(current);
      for (const relTarget of analysis.relativeImports) {
        if (!visited.has(relTarget)) queue.push(relTarget);
      }
      for (const pkg of analysis.workspaceImports) workspacePkgs.add(pkg);
      if (analysis.fullHub) needsFullHub = true;
      if (analysis.postgres) needsPostgres = true;
      if (analysis.repoMeta && toPosix(path.relative(rootDir, absEntry)).startsWith("scripts/")) {
        needsRepoMeta = true;
      }
      if (analysis.unresolvedRelative || analysis.dynamicImport) {
        const owner = owningPackageDir(current);
        if (owner) fallbackDirs.add(owner);
        else needsRepoMeta = true;
      }
    }

    const parts = [
      `v:${CACHE_SCHEMA_VERSION}`,
      `node:${process.versions.node}`,
      `lock:${globalLockHash}`,
      `cache-impl:${selfHash}`,
      `entry:${toPosix(testRelPath)}`,
    ];

    for (const extra of [...extraFiles].sort()) {
      const absExtra = path.resolve(rootDir, extra);
      parts.push(`extra:${toPosix(extra)}=${hashFile(absExtra)}`);
    }

    const sortedVisited = [...visited].sort();
    for (const file of sortedVisited) {
      parts.push(`f:${toPosix(path.relative(rootDir, file))}=${hashFile(file)}`);
    }

    if (needsFullHub) {
      parts.push(`hub-src:${hashDirectory(path.join(rootDir, "packages/hub/src"), { excludeTests: true })}`);
      parts.push(`hub-wrangler:${hashFile(path.join(rootDir, "packages/hub/wrangler.test.toml"))}`);
      for (const pkg of ["@xmatrix/db", "@xmatrix/protocol", "@xmatrix/core-mbt", "@xmatrix/billing", "@xmatrix/billing-official"]) {
        workspacePkgs.add(pkg);
      }
    }
    if (needsPostgres) {
      parts.push(`pg-migrations:${hashDirectory(path.join(rootDir, "packages/db/migrations"))}`);
      parts.push(`pg-migrate:${hashFile(path.join(rootDir, "packages/db/scripts/migrate.mjs"))}`);
      workspacePkgs.add("@xmatrix/db");
    }
    if (needsRepoMeta) {
      parts.push(`github:${hashDirectory(path.join(rootDir, ".github"))}`);
      parts.push(`scripts:${hashDirectory(path.join(rootDir, "scripts"), { excludeTests: true })}`);
      parts.push(`root-pkg:${hashFile(path.join(rootDir, "package.json"))}`);
      parts.push(`turbo:${hashFile(path.join(rootDir, "turbo.json"))}`);
    }

    for (const dir of [...fallbackDirs].sort()) {
      parts.push(`fallback-src:${toPosix(path.relative(rootDir, dir))}/src=${hashDirectory(path.join(dir, "src"), { excludeTests: true })}`);
      parts.push(`fallback-support:${toPosix(path.relative(rootDir, dir))}/test/support=${hashDirectory(path.join(dir, "test/support"))}`);
    }

    for (const pkg of [...workspacePkgs].sort()) {
      parts.push(`ws:${pkg}=${hashWorkspacePackage(pkg)}`);
    }

    return hash("sha256", parts.join("\n"));
  }

  return { computeTestInputHash };
}

export function partitionCachedTests({
  rootDir,
  scope,
  files,
  extraFiles = [],
  forcePostgres = false,
  env = process.env,
}) {
  const cacheFile = resolveTestContentCacheFile(scope, env);
  if (!cacheFile) {
    return {
      enabled: false,
      cacheFile: null,
      hashes: new Map(),
      cachedFiles: [],
      uncachedFiles: [...files],
      existingEntries: new Map(),
      recordPassed() {},
    };
  }
  const writeOnly = env.XMATRIX_TEST_CONTENT_CACHE_MODE === "write-only";
  const existingEntries = writeOnly ? new Map() : loadTestContentCache(cacheFile);
  const hasher = createTestHasher(rootDir);
  const hashes = new Map();
  const cachedFiles = [];
  const uncachedFiles = [];
  for (const file of files) {
    const key = toPosix(file);
    const digest = hasher.computeTestInputHash(key, { extraFiles, forcePostgres });
    hashes.set(key, digest);
    if (!writeOnly && existingEntries.get(key) === digest) {
      cachedFiles.push(file);
    } else {
      uncachedFiles.push(file);
    }
  }
  return {
    enabled: true,
    cacheFile,
    hashes,
    cachedFiles,
    uncachedFiles,
    existingEntries,
    recordPassed(passedFiles = uncachedFiles) {
      const next = new Map(existingEntries);
      for (const file of passedFiles) {
        const key = toPosix(file);
        const digest = hashes.get(key);
        if (digest) next.set(key, digest);
      }
      saveTestContentCache(cacheFile, next);
    },
  };
}
