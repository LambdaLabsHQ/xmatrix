import { hash } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, statSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import process from "node:process";

const CACHE_SCHEMA_VERSION = 4;
const IGNORED_DIRS = new Set([
  ".git",
  ".astro",
  ".cache",
  "dist",
  ".turbo",
  ".wrangler",
  "node_modules",
  "target",
  "coverage",
  "_build",
]);

const ESM_IMPORT_RE = /\bimport\s+(?:(type)\s+)?(?:(\*\s+as\s+[A-Za-z_$][A-Za-z0-9_$]*)|(\{[^}]*\})|([A-Za-z_$][A-Za-z0-9_$]*(?:\s*,\s*(?:\*\s+as\s+[A-Za-z_$][A-Za-z0-9_$]*|\{[^}]*\}))?))?\s*(?:from\s+)?["']([^"']+)["']/gu;
const ESM_EXPORT_FROM_RE = /\bexport\s+(?:(type)\s+)?(?:(\*(?:\s+as\s+[A-Za-z_$][A-Za-z0-9_$]*)?)|(\{[^}]*\}))\s*from\s*["']([^"']+)["']/gu;
const CALL_IMPORT_RE = /(import|require)\s*\(\s*["']([^"']+)["']/gu;
const URL_ASSET_RE = /new\s+URL\(\s*["']([^"']+)["']\s*,\s*import\.meta\.url\s*\)/gu;
const URL_ROOT_ASSET_RE = /new\s+URL\(\s*["']([^"']+)["']\s*,\s*(?:root|repoRoot|rootDir|REPO_ROOT)\s*\)/gu;
const URL_TEMPLATE_PREFIX_RE = /new\s+URL\(\s*`([^`$]+)\$\{[^`]*`\s*,\s*import\.meta\.url\s*\)/gu;
const READ_REPO_FILE_RE = /\breadRepoFile\s*\(\s*["']([^"']+)["']\s*\)/gu;
const READ_REPO_ALIAS_RE = /\b(?:const|let|var)\s+([A-Za-z_$][A-Za-z0-9_$]*)\s*=\s*readRepoFile\b/gu;
const PATH_JOIN_ROOT_RE = /(?:\bpath\.)?(?:join|resolve)\s*\(\s*(rootDir|repoRoot|repositoryRoot|REPO_ROOT|root)\s*,([^)\n]+)/gu;
const ROOT_FROM_META_RE = /\b(?:const|let|var)\s+root\s*=\s*[^;\n]*import\.meta\.url/u;
const LOAD_TS_MODULE_RE = /\bloadTsModule\s*\(\s*["']([^"']+)["']\s*\)/gu;
const LOAD_TYPESCRIPT_MODULE_CALL_RE = /\bloadTypescriptModule\s*\(/gu;
const STATIC_URL_ARG_RE = /^\s*new\s+URL\(\s*["'][^"']+["']\s*,\s*import\.meta\.url\s*,?\s*\)\s*,?\s*\)/u;
const GITHUB_LITERAL_RE = /["']((?:\.\.\/)*\.github\/[A-Za-z0-9_./-]*[A-Za-z0-9_-])["']/gu;
const WRANGLER_LITERAL_RE = /["']((?:packages|apps)\/[A-Za-z0-9_./-]*wrangler[A-Za-z0-9_.-]*\.(?:toml|jsonc))["']/gu;
const SCRIPT_NAME_LITERAL_RE = /["']([A-Za-z0-9_.-]+\.(?:mjs|js|sh))["']/gu;
const CJS_SOURCE_RE = /compileCommonJsSourceModule\s*\([^,]+,\s*["']([^"']+)["']/gu;
const DYNAMIC_IMPORT_RE = /\bimport\s*\(\s*(?!["'])/gu;
const DYNAMIC_REQUIRE_RE = /\brequire\s*\(\s*(?!["'])/u;
const OPAQUE_IO_RE = /\b(?:readFileSync|readdirSync|readFile|existsSync|statSync|lstatSync|globSync|evalTypeScriptModule|loadTypeScriptModule)\b/u;
const WORKERD_OR_FULL_HUB_RE = /\b(?:startHubWorker|startPgHubWorker|startMockUserHubWorker|startJwtPgHubWorker|startGitHubUserWorker|startInProcessHub|createInProcessHub|unstable_dev)\b|index-scoped-authority-test|wrangler\.test\.toml|in-process-hub/u;
const POSTGRES_OR_MIGRATION_RE = /\b(?:XMATRIX_TEST_POSTGRES_URL|XMATRIX_REQUIRE_POSTGRES_TEST|isolatedPostgres|spaceSecretFixture|inTestTransaction)\b|from\s+["']pg["']|packages\/db\/migrations/u;
const WHOLE_REPO_SCAN_RE = /\b(?:scanWholeRepo\w*|scanRepo\w*|collectFormalCoverageReport)\s*\(/u;
const GIT_LS_FILES_RE = /\bgit\s+ls-files\b/u;
const EXPORT_DECL_RE = /\bexport\s+(?:declare\s+)?(?:async\s+)?(?:function|const|let|var|class|enum|type|interface)\s+([A-Za-z_$][A-Za-z0-9_$]*)/gu;
const EXPORT_LOCAL_LIST_RE = /\bexport\s+(?:type\s+)?\{([^}]+)\}(?!\s*from\b)/gu;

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
  "/index.tsx",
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

function maskPreservingNewlines(text) {
  let out = "";
  for (let i = 0; i < text.length; i += 1) {
    out += text.charCodeAt(i) === 10 ? "\n" : " ";
  }
  return out;
}

function skipQuotedLiteral(source, start, quote) {
  const len = source.length;
  let i = start + 1;
  while (i < len) {
    const c = source.charCodeAt(i);
    if (c === 92) {
      i += 2;
      continue;
    }
    if (c === quote) {
      return i + 1;
    }
    i += 1;
  }
  return len;
}

function isModuleSpecifierContext(prefix) {
  return /(?:^|[^\w$])(?:from|import)\s*$/u.test(prefix)
    || /(?:^|[^\w$.])(?:import|require)\s*\(\s*$/u.test(prefix)
    || /\bnew\s+URL\s*\(\s*$/u.test(prefix)
    || /\bcompileCommonJsSourceModule\s*\([^,]+,\s*$/u.test(prefix);
}

function canStartRegexLiteral(prefix) {
  const trimmed = prefix.trimEnd();
  if (!trimmed) return true;
  const last = trimmed.charCodeAt(trimmed.length - 1);
  if (
    last === 40 || last === 44 || last === 61 || last === 58 || last === 59
    || last === 91 || last === 123 || last === 125 || last === 33 || last === 38
    || last === 124 || last === 63 || last === 43 || last === 45 || last === 42
    || last === 37 || last === 94 || last === 126 || last === 60 || last === 62
  ) {
    return true;
  }
  return /(?:^|[^\w$])(?:return|case|throw|typeof|void|delete|in|of|yield|await|else|do)\s*$/u.test(trimmed);
}

function stripJsSource(source, { maskStrings = false } = {}) {
  if (!maskStrings && !source.includes("//") && !source.includes("/*")) return source;
  const chunks = [];
  let i = 0;
  const len = source.length;
  const recentPrefix = () => {
    let acc = "";
    for (let k = chunks.length - 1; k >= 0 && acc.length < 96; k -= 1) {
      acc = chunks[k] + acc;
    }
    return acc.slice(-96);
  };
  while (i < len) {
    const ch = source.charCodeAt(i);
    if (ch === 39 || ch === 34 || ch === 96) {
      const end = skipQuotedLiteral(source, i, ch);
      const raw = source.slice(i, end);
      if (!maskStrings) {
        chunks.push(raw);
      } else if (ch === 96) {
        chunks.push(`\`${maskPreservingNewlines(raw.slice(1, -1))}\``);
      } else {
        const keep = isModuleSpecifierContext(recentPrefix());
        chunks.push(keep ? raw : `${raw[0]}${maskPreservingNewlines(raw.slice(1, -1))}${raw[raw.length - 1]}`);
      }
      i = end;
      continue;
    }
    if (ch === 47) {
      const next = source.charCodeAt(i + 1);
      if (next === 47) {
        const start = i;
        i += 2;
        while (i < len && source.charCodeAt(i) !== 10) i += 1;
        chunks.push(maskPreservingNewlines(source.slice(start, i)));
        continue;
      }
      if (next === 42) {
        const start = i;
        i += 2;
        while (i < len && !(source.charCodeAt(i) === 42 && source.charCodeAt(i + 1) === 47)) i += 1;
        i = Math.min(len, i + 2);
        chunks.push(maskPreservingNewlines(source.slice(start, i)));
        continue;
      }
      if (canStartRegexLiteral(recentPrefix())) {
        const start = i;
        i += 1;
        let inClass = false;
        while (i < len) {
          const c = source.charCodeAt(i);
          if (c === 92) {
            i += 2;
            continue;
          }
          if (c === 91) inClass = true;
          else if (c === 93) inClass = false;
          else if (c === 47 && !inClass) {
            i += 1;
            break;
          } else if (c === 10) {
            break;
          }
          i += 1;
        }
        const raw = source.slice(start, i);
        chunks.push(maskStrings ? maskPreservingNewlines(raw) : raw);
        continue;
      }
    }
    const start = i;
    i += 1;
    while (i < len) {
      const c = source.charCodeAt(i);
      if (c === 39 || c === 34 || c === 96 || c === 47) break;
      i += 1;
    }
    chunks.push(source.slice(start, i));
  }
  return chunks.join("");
}

function stripJsComments(source) {
  return stripJsSource(source, { maskStrings: false });
}

function stripJsCommentsAndOpaqueStrings(source) {
  return stripJsSource(source, { maskStrings: true });
}

function hasUnsafeDynamicImport(codeStripped, commentStripped) {
  DYNAMIC_IMPORT_RE.lastIndex = 0;
  let match;
  while ((match = DYNAMIC_IMPORT_RE.exec(codeStripped)) !== null) {
    const rawTail = commentStripped.slice(match.index);
    if (/^\bimport\s*\(\s*(?:`data:|pathToFileURL\s*\()/u.test(rawTail)) {
      continue;
    }
    return true;
  }
  return false;
}

function isWhitespaceOrSemicolons(text) {
  for (let i = 0; i < text.length; i += 1) {
    const code = text.charCodeAt(i);
    if (code !== 32 && code !== 9 && code !== 10 && code !== 13 && code !== 59) {
      return false;
    }
  }
  return true;
}

function extractExportTargetPath(entry) {
  if (typeof entry === "string") return entry;
  if (entry && typeof entry === "object") {
    for (const key of ["import", "default", "node", "types"]) {
      const resolved = extractExportTargetPath(entry[key]);
      if (resolved) return resolved;
    }
  }
  return null;
}

function parseNamedList(bracedBlock, { pickExported = false } = {}) {
  const inner = bracedBlock.slice(1, -1);
  const names = [];
  for (const raw of inner.split(",")) {
    const normalized = raw.replace(/\s+/gu, " ").trim();
    if (!normalized) continue;
    if (normalized.startsWith("type ")) continue;
    const parts = normalized.split(" as ");
    const name = (pickExported ? (parts[1] ?? parts[0]) : parts[0]).trim();
    if (name) names.push(name);
  }
  return names;
}

function parseDestructuredImportNames(bracedBlock) {
  if (bracedBlock.includes("...") || bracedBlock.includes("[")) return null;
  const inner = bracedBlock.slice(1, -1);
  const names = [];
  for (const raw of inner.split(",")) {
    const trimmed = raw.trim();
    if (!trimmed) continue;
    const keyPart = trimmed.split(":")[0].split("=")[0].trim();
    if (!/^[A-Za-z_$][A-Za-z0-9_$]*$/u.test(keyPart)) return null;
    names.push(keyPart);
  }
  return names.length > 0 ? names : null;
}

function unquoteYamlScalar(raw) {
  const trimmed = raw.trim();
  if (trimmed.length >= 2 && trimmed.startsWith("'") && trimmed.endsWith("'")) {
    return trimmed.slice(1, -1).replaceAll("''", "'");
  }
  if (trimmed.length >= 2 && trimmed.startsWith("\"") && trimmed.endsWith("\"")) {
    return trimmed.slice(1, -1);
  }
  return trimmed;
}

function splitTwoSpaceYamlKey(line) {
  if (!line.startsWith("  ") || line.startsWith("   ") || line.trim() === "") return null;
  const rest = line.slice(2);
  if (rest.startsWith("'")) {
    const end = rest.indexOf("':", 1);
    return end === -1 ? null : rest.slice(1, end).replaceAll("''", "'");
  }
  if (rest.startsWith("\"")) {
    const end = rest.indexOf("\":", 1);
    return end === -1 ? null : rest.slice(1, end);
  }
  const idx = rest.indexOf(":");
  return idx === -1 ? null : rest.slice(0, idx).trim();
}

function createLockfileHasher(lockfilePath, globalLockHash) {
  const scopeHashCache = new Map();
  let parsed = null;
  try {
    const text = readFileSync(lockfilePath, "utf8");
    const lines = text.split(/\r?\n/u);
    const sections = new Map();
    let curSection = null;
    let curLines = [];
    for (const line of lines) {
      if (/^[a-zA-Z0-9_.-]+:/u.test(line)) {
        if (curSection !== null) sections.set(curSection, curLines);
        curSection = line.slice(0, line.indexOf(":"));
        curLines = [line];
      } else if (curSection !== null) {
        curLines.push(line);
      }
    }
    if (curSection !== null) sections.set(curSection, curLines);
    const versionLines = sections.get("lockfileVersion");
    if (
      versionLines?.length
      && /^lockfileVersion:\s*['"]?9\.0['"]?\s*$/u.test(versionLines[0])
      && sections.has("importers")
      && sections.has("packages")
      && sections.has("snapshots")
    ) {
      const parseBlockMap = (sectionLines) => {
        const map = new Map();
        let curKey = null;
        let buf = [];
        for (let i = 1; i < sectionLines.length; i += 1) {
          const line = sectionLines[i];
          const key = splitTwoSpaceYamlKey(line);
          if (key !== null) {
            if (curKey !== null) map.set(curKey, buf.join("\n"));
            curKey = key;
            buf = [line];
          } else if (curKey !== null) {
            buf.push(line);
          }
        }
        if (curKey !== null) map.set(curKey, buf.join("\n"));
        return map;
      };

      const globalParts = [];
      for (const [name, secLines] of [...sections.entries()].sort((a, b) => a[0].localeCompare(b[0]))) {
        if (name === "importers" || name === "packages" || name === "snapshots") continue;
        globalParts.push(secLines.join("\n"));
      }
      parsed = {
        globalHeaderHash: hash("sha256", globalParts.join("\n---\n")),
        importers: parseBlockMap(sections.get("importers")),
        packages: parseBlockMap(sections.get("packages")),
        snapshots: parseBlockMap(sections.get("snapshots")),
        importerDepsCache: new Map(),
        snapshotDepsCache: new Map(),
      };
    }
  } catch {
    parsed = null;
  }

  function extractImporterDeps(impKey, rawBlock) {
    const cached = parsed.importerDepsCache.get(impKey);
    if (cached !== undefined) return cached;
    const deps = [];
    const blkLines = rawBlock.split("\n");
    let inDepGroup = false;
    let curDep = null;
    for (let i = 1; i < blkLines.length; i += 1) {
      const l = blkLines[i];
      if (!l.trim()) continue;
      if (/^    [a-zA-Z]+:\s*(?:\{\})?$/u.test(l)) {
        if (curDep !== null) return null;
        const g = l.trim().slice(0, l.trim().indexOf(":"));
        inDepGroup = g === "dependencies" || g === "devDependencies" || g === "optionalDependencies";
        curDep = null;
        continue;
      }
      if (!inDepGroup) continue;
      if (l.startsWith("      ") && !l.startsWith("       ")) {
        if (curDep !== null) return null;
        const colon = l.lastIndexOf(":");
        if (colon === -1) return null;
        curDep = unquoteYamlScalar(l.slice(6, colon));
      } else if (curDep !== null && l.startsWith("        version:")) {
        deps.push({ name: curDep, version: unquoteYamlScalar(l.slice("        version:".length)) });
        curDep = null;
      }
    }
    if (curDep !== null) return null;
    parsed.importerDepsCache.set(impKey, deps);
    return deps;
  }

  function extractSnapshotDeps(snapKey, rawBlock) {
    const cached = parsed.snapshotDepsCache.get(snapKey);
    if (cached !== undefined) return cached;
    const deps = [];
    const blkLines = rawBlock.split("\n");
    let inDepGroup = false;
    for (let i = 1; i < blkLines.length; i += 1) {
      const l = blkLines[i];
      if (!l.trim()) continue;
      if (/^    [a-zA-Z]+:/u.test(l)) {
        const g = l.trim().slice(0, l.trim().indexOf(":"));
        inDepGroup = g === "dependencies" || g === "optionalDependencies";
        continue;
      }
      if (!inDepGroup) continue;
      if (l.startsWith("      ") && !l.startsWith("       ")) {
        const rest = l.slice(6);
        let name;
        let version;
        if (rest.startsWith("'")) {
          const end = rest.indexOf("':", 1);
          if (end === -1) return null;
          name = rest.slice(1, end).replaceAll("''", "'");
          version = unquoteYamlScalar(rest.slice(end + 2));
        } else if (rest.startsWith("\"")) {
          const end = rest.indexOf("\":", 1);
          if (end === -1) return null;
          name = rest.slice(1, end);
          version = unquoteYamlScalar(rest.slice(end + 2));
        } else {
          const idx = rest.indexOf(":");
          if (idx === -1) return null;
          name = rest.slice(0, idx).trim();
          version = unquoteYamlScalar(rest.slice(idx + 1));
        }
        deps.push({ name, version });
      }
    }
    parsed.snapshotDepsCache.set(snapKey, deps);
    return deps;
  }

  function resolveSnapshotKey(name, version) {
    if (parsed.snapshots.has(version)) return version;
    const combined = `${name}@${version}`;
    if (parsed.snapshots.has(combined)) return combined;
    return null;
  }

  function snapshotToPackageKey(snapKey) {
    if (parsed.packages.has(snapKey)) return snapKey;
    const parenIdx = snapKey.indexOf("(");
    if (parenIdx !== -1) {
      const base = snapKey.slice(0, parenIdx);
      if (parsed.packages.has(base)) return base;
    }
    return null;
  }

  return function hashLockfileForImporters(importerKeys) {
    if (!parsed) return globalLockHash;
    const sortedRoots = [...new Set([".", ...importerKeys])].sort();
    const cacheKey = sortedRoots.join("\0");
    const cached = scopeHashCache.get(cacheKey);
    if (cached !== undefined) return cached;

    const failClosed = () => {
      scopeHashCache.set(cacheKey, globalLockHash);
      return globalLockHash;
    };
    const visitedImporters = new Set();
    const visitedSnaps = new Set();
    const visitedPkgs = new Set();
    const impQueue = [...sortedRoots];
    const snapQueue = [];

    const enqueueSnapshot = (name, version) => {
      const sk = resolveSnapshotKey(name, version);
      if (!sk) return false;
      if (!visitedSnaps.has(sk)) snapQueue.push(sk);
      return true;
    };

    while (impQueue.length > 0) {
      const imp = impQueue.pop();
      if (visitedImporters.has(imp)) continue;
      const blk = parsed.importers.get(imp);
      if (!blk) return failClosed();
      visitedImporters.add(imp);
      const deps = extractImporterDeps(imp, blk);
      if (!deps) return failClosed();
      for (const { name, version } of deps) {
        if (version.startsWith("link:")) {
          const target = path.posix.normalize(path.posix.join(imp === "." ? "" : imp, version.slice(5))) || ".";
          if (!visitedImporters.has(target)) impQueue.push(target);
        } else if (!enqueueSnapshot(name, version)) {
          return failClosed();
        }
      }
    }

    while (snapQueue.length > 0) {
      const sk = snapQueue.pop();
      if (visitedSnaps.has(sk)) continue;
      visitedSnaps.add(sk);
      const pk = snapshotToPackageKey(sk);
      if (!pk) return failClosed();
      visitedPkgs.add(pk);
      const deps = extractSnapshotDeps(sk, parsed.snapshots.get(sk));
      if (!deps) return failClosed();
      for (const { name, version } of deps) {
        if (!version.startsWith("link:") && !enqueueSnapshot(name, version)) {
          return failClosed();
        }
      }
    }

    const parts = [`hdr:${parsed.globalHeaderHash}`];
    for (const imp of [...visitedImporters].sort()) parts.push(`imp:${imp}\n${parsed.importers.get(imp)}`);
    for (const pk of [...visitedPkgs].sort()) parts.push(`pkg:${pk}\n${parsed.packages.get(pk)}`);
    for (const sk of [...visitedSnaps].sort()) parts.push(`snap:${sk}\n${parsed.snapshots.get(sk)}`);
    const digest = hash("sha256", parts.join("\n---\n"));
    scopeHashCache.set(cacheKey, digest);
    return digest;
  };
}

function createTestHasher(rawRootDir) {
  const rootDir = path.resolve(rawRootDir);
  const fileHashCache = new Map();
  const manifestHashCache = new Map();
  const relPosixCache = new Map();
  const filePartCache = new Map();
  const ownerDirCache = new Map();
  const dirHashCache = new Map();
  const workspaceMap = new Map();
  const workspaceByDir = new Map();
  const workspaceExportMap = new Map();
  const workspaceHashCache = new Map();
  const fileAnalysisCache = new Map();
  const barrelCache = new Map();
  const exportedNamesCache = new Map();
  const resolveRelCache = new Map();

  function relPosix(absPath) {
    const cached = relPosixCache.get(absPath);
    if (cached !== undefined) return cached;
    const rel = toPosix(path.relative(rootDir, absPath));
    relPosixCache.set(absPath, rel);
    return rel;
  }

  function filePart(absPath) {
    const cached = filePartCache.get(absPath);
    if (cached !== undefined) return cached;
    const line = `f:${relPosix(absPath)}=${hashFile(absPath)}`;
    filePartCache.set(absPath, line);
    return line;
  }

  function resolveCandidateFile(baseCandidates) {
    for (const base of baseCandidates) {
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

  function mapDistPathToSrc(absPath) {
    const rel = toPosix(path.relative(rootDir, absPath));
    const match = /^((?:packages|apps)\/[^/]+)\/dist\/(.+)$/u.exec(rel);
    if (!match) return [];
    const srcBase = path.join(rootDir, match[1], "src", match[2]);
    const cands = [];
    if (srcBase.endsWith(".js")) {
      cands.push(`${srcBase.slice(0, -3)}.ts`, `${srcBase.slice(0, -3)}.tsx`);
    } else if (srcBase.endsWith(".mjs")) {
      cands.push(`${srcBase.slice(0, -4)}.mts`);
    }
    cands.push(srcBase);
    return cands;
  }

  function resolvePackageEntry(pkgDir, rawTarget) {
    if (!rawTarget || typeof rawTarget !== "string") return null;
    const absTarget = path.resolve(pkgDir, rawTarget);
    const candidates = [...mapDistPathToSrc(absTarget), absTarget];
    if (absTarget.endsWith(".js")) {
      candidates.push(`${absTarget.slice(0, -3)}.ts`, `${absTarget.slice(0, -3)}.tsx`);
    } else if (absTarget.endsWith(".mjs")) {
      candidates.push(`${absTarget.slice(0, -4)}.mts`);
    }
    return resolveCandidateFile(candidates);
  }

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
          const importsMap = new Map();
          if (pkg.imports && typeof pkg.imports === "object") {
            for (const [key, val] of Object.entries(pkg.imports)) {
              const target = resolvePackageEntry(pkgDir, extractExportTargetPath(val));
              if (target) importsMap.set(key, target);
            }
          }
          const meta = {
            name: pkg.name,
            dir: pkgDir,
            relDir: toPosix(path.relative(rootDir, pkgDir)),
            manifestPath: pkgJsonPath,
            deps: Object.keys({ ...pkg.dependencies, ...pkg.devDependencies })
              .filter((dep) => dep.startsWith("@xmatrix/")),
            importsMap,
          };
          workspaceMap.set(pkg.name, meta);
          workspaceByDir.set(pkgDir, meta);

          if (pkg.exports && typeof pkg.exports === "object") {
            for (const [subpath, val] of Object.entries(pkg.exports)) {
              if (subpath.includes("*")) continue;
              const spec = subpath === "." ? pkg.name : `${pkg.name}/${subpath.replace(/^\.\//u, "")}`;
              const resolved = resolvePackageEntry(pkgDir, extractExportTargetPath(val));
              if (resolved) workspaceExportMap.set(spec, { target: resolved, pkgName: pkg.name });
            }
          }
          if (!workspaceExportMap.has(pkg.name) && typeof pkg.main === "string") {
            const resolved = resolvePackageEntry(pkgDir, pkg.main);
            if (resolved) workspaceExportMap.set(pkg.name, { target: resolved, pkgName: pkg.name });
          }
          if (!workspaceExportMap.has(pkg.name)) {
            const fallbackEntry = resolvePackageEntry(pkgDir, "./src/index.ts")
              ?? resolvePackageEntry(pkgDir, "./dist/index.js");
            if (fallbackEntry) workspaceExportMap.set(pkg.name, { target: fallbackEntry, pkgName: pkg.name });
          }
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

  function hashPackageManifest(absPath) {
    const cached = manifestHashCache.get(absPath);
    if (cached !== undefined) return cached;
    try {
      const parsed = JSON.parse(readFileSync(absPath, "utf8"));
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        const normalized = { ...parsed };
        delete normalized.version;
        const digest = hash("sha256", JSON.stringify(normalized));
        manifestHashCache.set(absPath, digest);
        return digest;
      }
    } catch {
      // Fall through to raw file hash.
    }
    const raw = hashFile(absPath);
    manifestHashCache.set(absPath, raw);
    return raw;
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
      `manifest:${hashPackageManifest(path.join(meta.dir, "package.json"))}`,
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

  function resolvePathWithExtensions(absResolved, cleanSpec) {
    const candidates = [...mapDistPathToSrc(absResolved), absResolved];
    if (cleanSpec.endsWith(".js")) {
      candidates.push(`${absResolved.slice(0, -3)}.ts`, `${absResolved.slice(0, -3)}.tsx`);
    } else if (cleanSpec.endsWith(".mjs")) {
      candidates.push(`${absResolved.slice(0, -4)}.mts`);
    }
    return resolveCandidateFile(candidates);
  }

  function resolveRelativeImport(fromFile, specifier) {
    const key = `${fromFile}|${specifier}`;
    const cached = resolveRelCache.get(key);
    if (cached !== undefined) return cached;
    const baseDir = path.dirname(fromFile);
    const clean = specifier.split("?")[0].split("#")[0];
    const absResolved = path.resolve(baseDir, clean);
    const found = resolvePathWithExtensions(absResolved, clean);
    resolveRelCache.set(key, found);
    return found;
  }

  function resolvePackageSrcAlias(fromFile, specifier) {
    const ownerDir = owningPackageDir(fromFile);
    if (!ownerDir) return { kind: "unresolved", target: null, pkgName: null };
    const clean = specifier.slice(2).split("?")[0].split("#")[0];
    const absResolved = path.resolve(ownerDir, "src", clean);
    const found = resolvePathWithExtensions(absResolved, clean);
    const ownerMeta = workspaceByDir.get(ownerDir);
    return found
      ? { kind: "file", target: found, pkgName: ownerMeta?.name ?? null }
      : { kind: "unresolved", target: null, pkgName: null };
  }

  function owningPackageDir(absFile) {
    if (ownerDirCache.has(absFile)) return ownerDirCache.get(absFile);
    const rel = relPosix(absFile);
    const match = /^((?:packages|apps)\/[^/]+)\//u.exec(rel);
    const dir = match ? path.join(rootDir, match[1]) : null;
    ownerDirCache.set(absFile, dir);
    return dir;
  }

  function resolveSpecifier(fromFile, specifier) {
    if (specifier.startsWith("./") || specifier.startsWith("../")) {
      const target = resolveRelativeImport(fromFile, specifier);
      return target ? { kind: "file", target, pkgName: null } : { kind: "unresolved", target: null, pkgName: null };
    }
    if (specifier.startsWith("@/")) {
      return resolvePackageSrcAlias(fromFile, specifier);
    }
    if (specifier.startsWith("#")) {
      const ownerDir = owningPackageDir(fromFile);
      const ownerMeta = ownerDir ? workspaceByDir.get(ownerDir) : null;
      const target = ownerMeta?.importsMap.get(specifier) ?? null;
      return target ? { kind: "file", target, pkgName: ownerMeta.name } : { kind: "unresolved", target: null, pkgName: null };
    }
    if (specifier.startsWith("@xmatrix/")) {
      const exact = workspaceExportMap.get(specifier);
      if (exact) return { kind: "file", target: exact.target, pkgName: exact.pkgName };
      const pkgName = specifier.split("/").slice(0, 2).join("/");
      return { kind: "workspace", target: null, pkgName };
    }
    return { kind: "external", target: null, pkgName: null };
  }

  function collectExportedNames(absFile, stack = new Set()) {
    const cached = exportedNamesCache.get(absFile);
    if (cached) return cached;
    if (stack.has(absFile)) return new Set();
    stack.add(absFile);
    const names = new Set();
    let source = "";
    try {
      source = stripJsComments(readFileSync(absFile, "utf8"));
    } catch {
      stack.delete(absFile);
      return names;
    }
    EXPORT_DECL_RE.lastIndex = 0;
    let match;
    while ((match = EXPORT_DECL_RE.exec(source)) !== null) {
      names.add(match[1]);
    }
    EXPORT_LOCAL_LIST_RE.lastIndex = 0;
    while ((match = EXPORT_LOCAL_LIST_RE.exec(source)) !== null) {
      for (const name of parseNamedList(`{${match[1]}}`, { pickExported: true })) {
        names.add(name);
      }
    }
    ESM_EXPORT_FROM_RE.lastIndex = 0;
    while ((match = ESM_EXPORT_FROM_RE.exec(source)) !== null) {
      const [, typeOnly, starClause, namedClause, spec] = match;
      if (typeOnly) continue;
      if (namedClause) {
        for (const name of parseNamedList(namedClause, { pickExported: true })) {
          names.add(name);
        }
      } else if (starClause) {
        const asMatch = /^\*\s+as\s+([A-Za-z_$][A-Za-z0-9_$]*)$/u.exec(starClause.trim());
        if (asMatch) {
          names.add(asMatch[1]);
        } else {
          const resolved = resolveSpecifier(absFile, spec);
          if (resolved.kind === "file") {
            for (const name of collectExportedNames(resolved.target, stack)) {
              names.add(name);
            }
          }
        }
      }
    }
    stack.delete(absFile);
    exportedNamesCache.set(absFile, names);
    return names;
  }

  function analyzeBarrel(absFile, stack = new Set()) {
    if (barrelCache.has(absFile)) return barrelCache.get(absFile);
    if (stack.has(absFile)) return null;
    if (!/\.(?:[cm]?[jt]s)$/u.test(absFile)) {
      barrelCache.set(absFile, null);
      return null;
    }
    let rawSource = "";
    try {
      rawSource = readFileSync(absFile, "utf8");
    } catch {
      barrelCache.set(absFile, null);
      return null;
    }
    const stripped = stripJsComments(rawSource);
    ESM_EXPORT_FROM_RE.lastIndex = 0;
    const statements = [];
    let remainder = "";
    let lastIndex = 0;
    let match;
    while ((match = ESM_EXPORT_FROM_RE.exec(stripped)) !== null) {
      remainder += stripped.slice(lastIndex, match.index);
      lastIndex = match.index + match[0].length;
      statements.push({
        typeOnly: Boolean(match[1]),
        starClause: match[2] ?? null,
        namedClause: match[3] ?? null,
        spec: match[4],
      });
    }
    remainder += stripped.slice(lastIndex);
    if (statements.length === 0 || !isWhitespaceOrSemicolons(remainder)) {
      barrelCache.set(absFile, null);
      return null;
    }

    stack.add(absFile);
    const symbolToTargets = new Map();
    const allTargets = new Set();
    let hasUnresolvedExport = false;

    const addSymbolTarget = (symbol, target) => {
      let set = symbolToTargets.get(symbol);
      if (!set) {
        set = new Set();
        symbolToTargets.set(symbol, set);
      }
      set.add(target);
    };

    for (const stmt of statements) {
      if (stmt.typeOnly) continue;
      const resolved = resolveSpecifier(absFile, stmt.spec);
      if (resolved.kind !== "file") {
        hasUnresolvedExport = true;
        continue;
      }
      const target = resolved.target;
      const nested = analyzeBarrel(target, stack);
      if (nested && !nested.hasUnresolvedExport) {
        for (const t of nested.allTargets) allTargets.add(t);
      } else {
        allTargets.add(target);
      }
      if (stmt.namedClause) {
        const inner = stmt.namedClause.slice(1, -1);
        for (const raw of inner.split(",")) {
          const normalized = raw.replace(/\s+/gu, " ").trim();
          if (!normalized || normalized.startsWith("type ")) continue;
          const parts = normalized.split(" as ");
          const orig = parts[0].trim();
          const exported = (parts[1] ?? parts[0]).trim();
          if (!orig || !exported) continue;
          if (nested && !nested.hasUnresolvedExport && nested.symbolToTargets.has(orig)) {
            for (const t of nested.symbolToTargets.get(orig)) addSymbolTarget(exported, t);
          } else {
            addSymbolTarget(exported, target);
          }
        }
      } else if (stmt.starClause) {
        const asMatch = /^\*\s+as\s+([A-Za-z_$][A-Za-z0-9_$]*)$/u.exec(stmt.starClause.trim());
        if (asMatch) {
          addSymbolTarget(asMatch[1], target);
        } else if (nested && !nested.hasUnresolvedExport) {
          for (const [sym, targets] of nested.symbolToTargets.entries()) {
            for (const t of targets) addSymbolTarget(sym, t);
          }
        } else {
          for (const sym of collectExportedNames(target)) {
            addSymbolTarget(sym, target);
          }
        }
      }
    }

    stack.delete(absFile);
    const info = { symbolToTargets, allTargets: [...allTargets], hasUnresolvedExport };
    barrelCache.set(absFile, info);
    return info;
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
        workspaceManifests: [],
        repoAssetFiles: [],
        repoAssetDirs: [],
        unresolvedRelative: true,
        dynamicImport: false,
        opaqueIo: false,
        fullHub: false,
        postgres: false,
        wholeRepoScan: false,
      };
      fileAnalysisCache.set(absFile, empty);
      return empty;
    }
    const commentStripped = stripJsComments(source);
    const stripped = stripJsCommentsAndOpaqueStrings(source);
    const relativeImports = new Set();
    const workspaceImports = new Set();
    const workspaceManifests = new Set();
    const repoAssetFiles = new Set();
    const repoAssetDirs = new Set();
    let unresolvedRelative = false;

    const recordExistingRepoTarget = (absTarget, { allowRootDir = false, filesOnly = false, shallowWorkspaceRoot = false } = {}) => {
      const resolved = path.resolve(absTarget);
      if (resolved !== rootDir && !resolved.startsWith(`${rootDir}${path.sep}`)) return false;
      if (resolved === rootDir && !allowRootDir) return false;
      const rel = relPosix(resolved);
      if (rel.split("/").includes("node_modules")) return false;
      try {
        const st = statSync(resolved);
        if (st.isFile()) {
          if (/\.(?:[cm]?[jt]sx?)$/u.test(resolved)) {
            relativeImports.add(resolved);
          } else {
            repoAssetFiles.add(resolved);
          }
          return true;
        }
        if (st.isDirectory() && !filesOnly) {
          if (shallowWorkspaceRoot && workspaceByDir.has(resolved)) {
            for (const entry of readdirSync(resolved, { withFileTypes: true })) {
              if (!entry.isFile() || /\.(?:test|spec|e2e)\./u.test(entry.name)) continue;
              const child = path.join(resolved, entry.name);
              if (/\.(?:[cm]?js)$/u.test(child)) relativeImports.add(child);
              else repoAssetFiles.add(child);
            }
            return true;
          }
          repoAssetDirs.add(resolved);
          return true;
        }
      } catch {
        // Ignore non-existent fixture paths.
      }
      return false;
    };

    const addTarget = (resolved, namedSymbols = null) => {
      if (resolved.kind === "unresolved") {
        unresolvedRelative = true;
        return;
      }
      if (resolved.kind === "workspace") {
        workspaceImports.add(resolved.pkgName);
        return;
      }
      if (resolved.kind !== "file") return;
      if (resolved.pkgName) workspaceManifests.add(resolved.pkgName);
      const barrel = analyzeBarrel(resolved.target);
      if (barrel && !barrel.hasUnresolvedExport && namedSymbols !== null) {
        const resolvedTargets = [];
        let allMatched = true;
        for (const sym of namedSymbols) {
          const targets = barrel.symbolToTargets.get(sym);
          if (targets && targets.size > 0) {
            for (const t of targets) resolvedTargets.push(t);
          } else {
            allMatched = false;
            break;
          }
        }
        if (allMatched) {
          for (const t of resolvedTargets) relativeImports.add(t);
          return;
        }
      }
      if (barrel && !barrel.hasUnresolvedExport) {
        for (const t of barrel.allTargets) relativeImports.add(t);
        return;
      }
      relativeImports.add(resolved.target);
    };

    ESM_IMPORT_RE.lastIndex = 0;
    let match;
    while ((match = ESM_IMPORT_RE.exec(stripped)) !== null) {
      const [, typeOnly, starClause, namedOnly, defaultOrMixed, spec] = match;
      if (typeOnly) continue;
      const resolved = resolveSpecifier(absFile, spec);
      if (namedOnly && !starClause && !defaultOrMixed) {
        addTarget(resolved, parseNamedList(namedOnly));
      } else {
        addTarget(resolved, null);
      }
    }

    ESM_EXPORT_FROM_RE.lastIndex = 0;
    while ((match = ESM_EXPORT_FROM_RE.exec(stripped)) !== null) {
      const [, typeOnly, starClause, namedClause, spec] = match;
      if (typeOnly) continue;
      const resolved = resolveSpecifier(absFile, spec);
      if (namedClause && !starClause) {
        addTarget(resolved, parseNamedList(namedClause));
      } else {
        addTarget(resolved, null);
      }
    }

    const isTypeScript = /\.(?:[cm]?tsx?)$/u.test(absFile);
    CALL_IMPORT_RE.lastIndex = 0;
    while ((match = CALL_IMPORT_RE.exec(stripped)) !== null) {
      const callKind = match[1];
      const spec = match[2];
      const before = stripped.slice(Math.max(0, match.index - 500), match.index);
      const after = stripped.slice(match.index + match[0].length);
      // Skip TypeScript compile-time type-query expressions (`import("...").TypeName`),
      // which erase completely at emit time and cannot be runtime Promise calls.
      if (
        isTypeScript
        && callKind === "import"
        && !/\bawait\s*$/u.test(before)
        && /^\s*\)\s*\.\s*(?!(?:then|catch|finally)\b)[A-Za-z_$][A-Za-z0-9_$]*/u.test(after)
      ) {
        continue;
      }
      const destructRe = callKind === "import"
        ? /(?:const|let|var)\s*(\{[^{}]*\})\s*=\s*await\s*$/u
        : /(?:const|let|var)\s*(\{[^{}]*\})\s*=\s*$/u;
      const destructMatch = /^\s*\)(?:\s*(?:;|\r?\n|$))/u.test(after) ? destructRe.exec(before) : null;
      const destructNames = destructMatch ? parseDestructuredImportNames(destructMatch[1]) : null;
      addTarget(resolveSpecifier(absFile, spec), destructNames);
    }

    URL_ASSET_RE.lastIndex = 0;
    while ((match = URL_ASSET_RE.exec(stripped)) !== null) {
      const spec = match[1].split("?")[0].split("#")[0];
      if (!spec || spec.startsWith("/") || /^[a-zA-Z][a-zA-Z0-9+.-]*:/u.test(spec)) continue;
      const absUrlTarget = path.resolve(path.dirname(absFile), spec);
      if (!recordExistingRepoTarget(absUrlTarget)) {
        const fileMatch = resolvePathWithExtensions(absUrlTarget, spec);
        if (fileMatch) addTarget({ kind: "file", target: fileMatch, pkgName: null }, null);
      }
    }

    CJS_SOURCE_RE.lastIndex = 0;
    while ((match = CJS_SOURCE_RE.exec(stripped)) !== null) {
      addTarget(resolveSpecifier(absFile, match[1]), null);
    }

    const relFile = relPosix(absFile);
    // `loadTypescriptModule(...)` resolves its target via `URL_ASSET_RE` when
    // called with a static `new URL("...", import.meta.url)`. Fail closed if
    // any caller passes a dynamic expression so the content cache stays sound.
    if (relFile !== "packages/protocol/test/load-typescript-module.mjs") {
      LOAD_TYPESCRIPT_MODULE_CALL_RE.lastIndex = 0;
      while ((match = LOAD_TYPESCRIPT_MODULE_CALL_RE.exec(stripped)) !== null) {
        const before = stripped.slice(Math.max(0, match.index - 24), match.index);
        if (/\bfunction\s*$/u.test(before)) continue;
        const tail = stripped.slice(match.index + match[0].length);
        if (!STATIC_URL_ARG_RE.test(tail)) {
          unresolvedRelative = true;
          break;
        }
      }
    }
    if (relFile !== "scripts/test-content-cache.mjs") {
      const hasRepoRootBinding = ROOT_FROM_META_RE.test(commentStripped);
      const hasLoadTsModule = /\bloadTsModule\s*\(/u.test(commentStripped);

      URL_ROOT_ASSET_RE.lastIndex = 0;
      while ((match = URL_ROOT_ASSET_RE.exec(commentStripped)) !== null) {
        const clean = match[1].split("?")[0].split("#")[0];
        if (clean && !clean.startsWith("/") && !/^[a-zA-Z][a-zA-Z0-9+.-]*:/u.test(clean)) {
          recordExistingRepoTarget(path.resolve(rootDir, clean));
        }
      }

      PATH_JOIN_ROOT_RE.lastIndex = 0;
      while ((match = PATH_JOIN_ROOT_RE.exec(commentStripped)) !== null) {
        const rootVar = match[1];
        if (rootVar === "root" && !hasRepoRootBinding) continue;
        const argsTail = match[2];
        const rawArgs = argsTail.split(",");
        const segments = [];
        for (const rawArg of rawArgs) {
          const lit = /^\s*["']([^"']+)["']\s*$/u.exec(rawArg);
          if (!lit) break;
          segments.push(lit[1]);
        }
        if (segments.length > 0) {
          const joined = path.resolve(rootDir, ...segments);
          if (hasLoadTsModule && segments.length < rawArgs.length && relPosix(joined) === "apps/web/src") {
            continue;
          }
          recordExistingRepoTarget(joined);
        }
      }

      if (relFile.startsWith("scripts/")) {
        URL_TEMPLATE_PREFIX_RE.lastIndex = 0;
        while ((match = URL_TEMPLATE_PREFIX_RE.exec(commentStripped)) !== null) {
          const rawPrefix = match[1];
          const slashIdx = rawPrefix.lastIndexOf("/");
          if (slashIdx !== -1) {
            const dirPrefix = rawPrefix.slice(0, slashIdx + 1);
            recordExistingRepoTarget(path.resolve(path.dirname(absFile), dirPrefix), { shallowWorkspaceRoot: true });
          }
        }

        READ_REPO_FILE_RE.lastIndex = 0;
        while ((match = READ_REPO_FILE_RE.exec(commentStripped)) !== null) {
          recordExistingRepoTarget(path.resolve(rootDir, match[1]));
        }
        READ_REPO_ALIAS_RE.lastIndex = 0;
        while ((match = READ_REPO_ALIAS_RE.exec(commentStripped)) !== null) {
          const aliasRe = new RegExp(`\\b${match[1]}\\s*\\(\\s*["']([^"']+)["']\\s*\\)`, "gu");
          let aliasMatch;
          while ((aliasMatch = aliasRe.exec(commentStripped)) !== null) {
            recordExistingRepoTarget(path.resolve(rootDir, aliasMatch[1]));
          }
        }

        LOAD_TS_MODULE_RE.lastIndex = 0;
        while ((match = LOAD_TS_MODULE_RE.exec(commentStripped)) !== null) {
          recordExistingRepoTarget(path.resolve(rootDir, match[1]));
        }

        GITHUB_LITERAL_RE.lastIndex = 0;
        while ((match = GITHUB_LITERAL_RE.exec(commentStripped)) !== null) {
          const cleaned = match[1].replace(/^(?:\.\.\/)+/u, "");
          recordExistingRepoTarget(path.resolve(rootDir, cleaned), { filesOnly: true });
        }

        WRANGLER_LITERAL_RE.lastIndex = 0;
        while ((match = WRANGLER_LITERAL_RE.exec(commentStripped)) !== null) {
          recordExistingRepoTarget(path.resolve(rootDir, match[1]), { filesOnly: true });
        }

        if (commentStripped.includes("`scripts/${")) {
          SCRIPT_NAME_LITERAL_RE.lastIndex = 0;
          while ((match = SCRIPT_NAME_LITERAL_RE.exec(commentStripped)) !== null) {
            recordExistingRepoTarget(path.resolve(rootDir, "scripts", match[1]), { filesOnly: true });
          }
        }

        // Tests that walk `.github/workflows` and dynamically read listed scripts from `root`
        // (such as `sparse-checkout-imports.test.mjs`) depend on non-test scripts as well.
        if (hasRepoRootBinding && repoAssetDirs.has(path.join(rootDir, ".github/workflows")) && /\breadFileSync\s*\(\s*(?:path\.)?join\s*\(\s*root\s*,/u.test(commentStripped)) {
          repoAssetDirs.add(path.join(rootDir, "scripts"));
        }
      }
    }

    const analysis = {
      relativeImports: [...relativeImports],
      workspaceImports: [...workspaceImports].sort(),
      workspaceManifests: [...workspaceManifests].sort(),
      repoAssetFiles: [...repoAssetFiles].sort(),
      repoAssetDirs: [...repoAssetDirs].sort(),
      unresolvedRelative,
      dynamicImport: hasUnsafeDynamicImport(stripped, source),
      opaqueIo: OPAQUE_IO_RE.test(stripped) || DYNAMIC_REQUIRE_RE.test(stripped),
      fullHub: WORKERD_OR_FULL_HUB_RE.test(source),
      postgres: POSTGRES_OR_MIGRATION_RE.test(source),
      wholeRepoScan: relFile.startsWith("scripts/")
        && (WHOLE_REPO_SCAN_RE.test(stripped) || GIT_LS_FILES_RE.test(commentStripped)),
    };
    fileAnalysisCache.set(absFile, analysis);
    return analysis;
  }

  const lockfilePath = path.join(rootDir, "pnpm-lock.yaml");
  const globalLockHash = hashFile(lockfilePath);
  const hashLockfileForImporters = createLockfileHasher(lockfilePath, globalLockHash);
  const selfHash = hashFile(path.join(rootDir, "scripts/test-content-cache.mjs"));

  function computeTestInputHash(
    testRelPath,
    { extraFiles = [], forcePostgres = false, skipOpaqueIo = false, ignoreOpaqueFiles = [] } = {},
  ) {
    const absEntry = path.resolve(rootDir, testRelPath);
    const ignoreOpaqueSet = skipOpaqueIo && ignoreOpaqueFiles.length > 0
      ? new Set(ignoreOpaqueFiles.map((file) => toPosix(file)))
      : null;
    const visited = new Set();
    const queue = [absEntry];
    const workspacePkgs = new Set();
    const workspaceManifests = new Set();
    const fallbackDirs = new Set();
    const repoAssetFiles = new Set();
    const repoAssetDirs = new Set();
    let needsFullHub = testRelPath.endsWith(".e2e.mjs");
    let needsPostgres = forcePostgres;
    let needsRepoMeta = false;
    const isScriptEntry = toPosix(path.relative(rootDir, absEntry)).startsWith("scripts/");

    while (queue.length > 0) {
      const current = queue.pop();
      if (visited.has(current)) continue;
      visited.add(current);
      if (!/\.(?:[cm]?[jt]sx?)$/u.test(current)) continue;
      const ownerDir = owningPackageDir(current);
      const ownerMeta = ownerDir ? workspaceByDir.get(ownerDir) : null;
      if (ownerMeta) workspaceManifests.add(ownerMeta.name);
      const analysis = analyzeFile(current);
      if (isScriptEntry && analysis.wholeRepoScan) {
        return null;
      }
      if (skipOpaqueIo && analysis.opaqueIo && !ignoreOpaqueSet?.has(relPosix(current))) {
        return null;
      }
      for (const relTarget of analysis.relativeImports) {
        if (!visited.has(relTarget)) queue.push(relTarget);
      }
      for (const pkg of analysis.workspaceImports) workspacePkgs.add(pkg);
      for (const pkg of analysis.workspaceManifests) workspaceManifests.add(pkg);
      for (const assetFile of analysis.repoAssetFiles) repoAssetFiles.add(assetFile);
      for (const assetDir of analysis.repoAssetDirs) repoAssetDirs.add(assetDir);
      if (analysis.fullHub) needsFullHub = true;
      if (analysis.postgres) needsPostgres = true;
      if (analysis.unresolvedRelative || analysis.dynamicImport) {
        if (ownerDir) fallbackDirs.add(ownerDir);
        else needsRepoMeta = true;
      }
    }

    const sortedExtraFiles = [...extraFiles].sort();
    for (const extra of sortedExtraFiles) {
      const absExtra = path.resolve(rootDir, extra);
      const extraOwnerDir = owningPackageDir(absExtra);
      const extraOwnerMeta = extraOwnerDir ? workspaceByDir.get(extraOwnerDir) : null;
      if (extraOwnerMeta) workspaceManifests.add(extraOwnerMeta.name);
    }

    const touchedImporters = new Set();
    for (const pkg of workspaceManifests) {
      const meta = workspaceMap.get(pkg);
      if (meta) touchedImporters.add(meta.relDir);
    }
    for (const pkg of workspacePkgs) {
      const meta = workspaceMap.get(pkg);
      if (meta) touchedImporters.add(meta.relDir);
    }
    if (needsFullHub) {
      touchedImporters.add("packages/hub");
      for (const pkg of ["@xmatrix/db", "@xmatrix/protocol", "@xmatrix/core-mbt", "@xmatrix/billing", "@xmatrix/billing-official"]) {
        const meta = workspaceMap.get(pkg);
        if (meta) touchedImporters.add(meta.relDir);
      }
    }
    if (needsPostgres) touchedImporters.add("packages/db");

    const lockHash = needsRepoMeta
      ? globalLockHash
      : hashLockfileForImporters(touchedImporters);

    const parts = [
      `v:${CACHE_SCHEMA_VERSION}`,
      `node:${process.versions.node}`,
      `lock:${lockHash}`,
      `cache-impl:${selfHash}`,
      `entry:${toPosix(testRelPath)}`,
    ];

    for (const extra of sortedExtraFiles) {
      const absExtra = path.resolve(rootDir, extra);
      parts.push(`extra:${toPosix(extra)}=${hashFile(absExtra)}`);
    }

    const sortedVisited = [...visited].sort();
    for (const file of sortedVisited) {
      parts.push(filePart(file));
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
    }
    for (const assetFile of [...repoAssetFiles].sort()) {
      parts.push(`asset-file:${relPosix(assetFile)}=${hashFile(assetFile)}`);
    }
    for (const assetDir of [...repoAssetDirs].sort()) {
      parts.push(`asset-dir:${relPosix(assetDir)}=${hashDirectory(assetDir)}`);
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

    for (const pkg of [...workspaceManifests].sort()) {
      const meta = workspaceMap.get(pkg);
      if (meta) parts.push(`pkg-manifest:${pkg}=${hashPackageManifest(meta.manifestPath)}`);
    }

    for (const pkg of [...workspacePkgs].sort()) {
      parts.push(`ws:${pkg}=${hashWorkspacePackage(pkg)}`);
    }

    return hash("sha256", parts.join("\n"));
  }

  return { computeTestInputHash };
}

export function writeTestContentCachePlan(plan, planFile) {
  if (!plan?.enabled || !planFile) return false;
  try {
    mkdirSync(path.dirname(planFile), { recursive: true });
    const payload = JSON.stringify({
      schemaVersion: CACHE_SCHEMA_VERSION,
      scope: plan.scope ?? "",
      cacheFile: plan.cacheFile,
      files: [...plan.cachedFiles, ...plan.uncachedFiles],
      cachedFiles: plan.cachedFiles,
      uncachedFiles: plan.uncachedFiles,
      uncacheableFiles: plan.uncacheableFiles,
      hashes: Object.fromEntries(plan.hashes.entries()),
    });
    const tmp = `${planFile}.${process.pid}.tmp`;
    writeFileSync(tmp, payload, "utf8");
    renameSync(tmp, planFile);
    return true;
  } catch {
    return false;
  }
}

function buildPartitionResult({ scope, cacheFile, hashes, cachedFiles, uncachedFiles, uncacheableFiles, existingEntries }) {
  return {
    enabled: true,
    scope,
    cacheFile,
    hashes,
    cachedFiles,
    uncachedFiles,
    uncacheableFiles,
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

function loadPrecomputedTestContentCachePlan(planFile, { scope, cacheFile, files, writeOnly }) {
  if (!planFile || writeOnly || !existsSync(planFile)) return null;
  try {
    const parsed = JSON.parse(readFileSync(planFile, "utf8"));
    if (
      parsed?.schemaVersion !== CACHE_SCHEMA_VERSION
      || parsed.scope !== scope
      || parsed.cacheFile !== cacheFile
      || !Array.isArray(parsed.cachedFiles)
      || !Array.isArray(parsed.uncachedFiles)
      || !Array.isArray(parsed.uncacheableFiles)
      || typeof parsed.hashes !== "object"
      || !parsed.hashes
    ) {
      return null;
    }
    const expectedKeys = new Set(files.map((file) => toPosix(file)));
    const plannedFiles = [...parsed.cachedFiles, ...parsed.uncachedFiles];
    if (plannedFiles.length !== files.length) return null;
    for (const file of plannedFiles) {
      if (typeof file !== "string" || !expectedKeys.has(toPosix(file))) return null;
    }
    const hashes = new Map();
    for (const [key, digest] of Object.entries(parsed.hashes)) {
      if (typeof digest === "string" && digest.length === 64) {
        hashes.set(key, digest);
      }
    }
    return buildPartitionResult({
      scope,
      cacheFile,
      hashes,
      cachedFiles: parsed.cachedFiles,
      uncachedFiles: parsed.uncachedFiles,
      uncacheableFiles: parsed.uncacheableFiles,
      existingEntries: loadTestContentCache(cacheFile),
    });
  } catch {
    return null;
  }
}

export function partitionCachedTests({
  rootDir,
  scope,
  files,
  extraFiles = [],
  forcePostgres = false,
  skipOpaqueIo = false,
  ignoreOpaqueFiles = [],
  planFile = "",
  env = process.env,
}) {
  const cacheFile = resolveTestContentCacheFile(scope, env);
  if (!cacheFile) {
    return {
      enabled: false,
      scope,
      cacheFile: null,
      hashes: new Map(),
      cachedFiles: [],
      uncachedFiles: [...files],
      uncacheableFiles: [],
      existingEntries: new Map(),
      recordPassed() {},
    };
  }
  const writeOnly = env.XMATRIX_TEST_CONTENT_CACHE_MODE === "write-only";
  const precomputed = loadPrecomputedTestContentCachePlan(planFile, {
    scope,
    cacheFile,
    files,
    writeOnly,
  });
  if (precomputed) return precomputed;
  const existingEntries = writeOnly ? new Map() : loadTestContentCache(cacheFile);
  const hasher = createTestHasher(rootDir);
  const hashes = new Map();
  const cachedFiles = [];
  const uncachedFiles = [];
  const uncacheableFiles = [];
  for (const file of files) {
    const key = toPosix(file);
    const digest = hasher.computeTestInputHash(key, {
      extraFiles,
      forcePostgres,
      skipOpaqueIo,
      ignoreOpaqueFiles,
    });
    if (digest === null) {
      uncacheableFiles.push(file);
      uncachedFiles.push(file);
      continue;
    }
    hashes.set(key, digest);
    if (!writeOnly && existingEntries.get(key) === digest) {
      cachedFiles.push(file);
    } else {
      uncachedFiles.push(file);
    }
  }
  return buildPartitionResult({
    scope,
    cacheFile,
    hashes,
    cachedFiles,
    uncachedFiles,
    uncacheableFiles,
    existingEntries,
  });
}
