import { createHash, hash } from "node:crypto";
import { appendFileSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, statSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

import { argumentValue, runCliMain } from "./cli-entrypoint.mjs";

const CACHE_SCHEMA_VERSION = 4;
const PURE_GENERATED_CACHE_FILENAME = "pure-generated-exports.json";
const PURE_GENERATED_CACHE_SCHEMA_VERSION = 1;
const IMPL_FILE_PATH = fileURLToPath(import.meta.url);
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
const READ_REPO_ALIAS_RE = /\b(?:const|let|var)\s+([A-Za-z_$][A-Za-z0-9_$]*)\s*=\s*readRepoFile\b(?!\s*\()/gu;
const PATH_JOIN_ROOT_RE = /(?:\bpath\.)?(?:join|resolve)\s*\(\s*(rootDir|repoRoot|repositoryRoot|REPO_ROOT|root)\s*,([^)\n]+)/gu;
const ROOT_FROM_META_RE = /\b(?:const|let|var)\s+root\s*=\s*[^;\n]*import\.meta\.url/u;
const LOAD_TS_MODULE_RE = /\bloadTsModule\s*\(\s*["']([^"']+)["']\s*\)/gu;
const LOAD_TYPESCRIPT_MODULE_CALL_RE = /\bloadTypescriptModule\s*\(/gu;
const STATIC_URL_ARG_RE = /^\s*new\s+URL\(\s*["'][^"']+["']\s*,\s*import\.meta\.url\s*,?\s*\)\s*,?\s*\)/u;
const GITHUB_LITERAL_RE = /["']((?:\.\.\/)*\.github\/[A-Za-z0-9_./-]*[A-Za-z0-9_-])["']/gu;
const WRANGLER_LITERAL_RE = /["']((?:packages|apps)\/[A-Za-z0-9_./-]*wrangler[A-Za-z0-9_.-]*\.(?:toml|jsonc))["']/gu;
const SCRIPT_NAME_LITERAL_RE = /["']([A-Za-z0-9_.-]+\.(?:mjs|js|sh))["']/gu;
const CJS_SOURCE_RE = /compileCommonJsSourceModule\s*\([^,]+,\s*["']([^"']+)["']/gu;
const DYNAMIC_IMPORT_RE = /\bimport\s*\(\s*(?!["'\s])/gu;
const DYNAMIC_REQUIRE_RE = /\brequire\s*\(\s*(?!["'\s])/u;
const OPAQUE_IO_ALWAYS_RE = /\b(?:readFileSync|readdirSync|existsSync|statSync|lstatSync|globSync|evalTypeScriptModule|loadTypeScriptModule)\b/u;
const OPAQUE_READFILE_CALL_RE = /\breadFile\s*\(/u;
const HAS_FS_IMPORT_RE = /(?:from|require\s*\()\s*["'](?:node:)?fs(?:\/promises)?["']|\b(?:fs(?:\s*\.\s*promises)?|fsp)\s*\.\s*readFile\b/u;
const WORKSPACE_SHELL_FIXTURE_REL = "apps/web/src/components/dashboard/workspace-shell-source-fixture.cjs";
const SOURCE_SCAN_FIXTURE_REL = "apps/web/src/components/dashboard/source-scan-fixture.cjs";
const PROTOCOL_TS_LOADER_REL = "packages/protocol/test/load-typescript-module.mjs";
const PROTOCOL_DOC_CORPUS_REL = "packages/protocol/test/page-document-corpus.mjs";
const HUB_CJS_LOADER_REL = "packages/hub/test/support/commonjs-source-module.mjs";
const HUB_E2E_UTILS_REL = "packages/hub/test/e2e-utils.mjs";
const HUB_TEST_RESOURCES_REL = "packages/hub/test/hub-test-resources.mjs";
const DB_MIGRATE_SCRIPT_REL = "packages/db/scripts/migrate.mjs";
const DB_POSTGRES_MIGRATION_FIXTURE_REL = "packages/db/test/postgres-migration.fixture.mjs";
const DB_DINGTALK_CROSSDB_FIXTURE_REL = "packages/db/test/dingtalk-crossdb.fixture.mjs";
const SCRIPT_TEST_FIXTURE_REL = "scripts/script-test-fixture.mjs";
const RELEASE_COMMIT_FIXTURE_REL = "scripts/release-commit-test-fixture.mjs";
const TEST_TELEMETRY_RESOURCES_REL = "scripts/test-telemetry/resources.mjs";
const HUB_PRODUCTION_SECRETS_REL = "scripts/hub-production-secrets.mjs";
const HTTPS_ENFORCEMENT_TEST_REL = "scripts/https-enforcement.test.mjs";
const UNIDIRECTIONAL_IFC_REDTEAM_TEST_REL = "scripts/unidirectional-ifc-redteam.test.mjs";
const WORKERD_OR_FULL_HUB_RE = /\b(?:startHubWorker|startPgHubWorker|startMockUserHubWorker|startJwtPgHubWorker|startGitHubUserWorker|startInProcessHub|createInProcessHub|unstable_dev)\b|index-scoped-authority-test|wrangler\.test\.toml|in-process-hub/u;
const POSTGRES_HARNESS_RE = /\b(?:XMATRIX_TEST_POSTGRES_URL|XMATRIX_REQUIRE_POSTGRES_TEST|isolatedPostgres|spaceSecretFixture|inTestTransaction)\b/u;
const PG_DRIVER_IMPORT_RE = /(?:^[ \t]*import\s+(?:type\s+)?[^;"'`]*?\bfrom\s+["']pg["']|^[ \t]*(?:const|let|var)\s+[^=\n]+=\s*require\(\s*["']pg["']\s*\))/mu;
const MIGRATION_DIR_REF_RE = /packages\/db\/migrations/u;
const PRODUCTION_SRC_FILE_RE = /^(?:packages|apps)\/[^/]+\/src\//u;
const REPO_ROOT_BINDING_RE = /\b(?:const|let|var)\s+(?:root|repoRoot|rootDir|repositoryRoot|REPO_ROOT)\s*=\s*[^;\n]*(?:import\.meta\.(?:url|dirname)|__dirname)/u;
const REPO_ROOT_IMPORT_RE = /\bimport\s*\{[^}]*\b(?:rootDir|repoRoot|REPO_ROOT)\b[^}]*\}\s*from\s*["']\.\/(?:script-test-fixture|repository-paths)\.mjs["']/u;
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

function writeJsonAtomic(filePath, value) {
  mkdirSync(path.dirname(filePath), { recursive: true });
  const tmp = `${filePath}.${process.pid}.tmp`;
  writeFileSync(tmp, JSON.stringify(value), "utf8");
  renameSync(tmp, filePath);
}

function saveTestContentCache(cacheFile, entriesMap) {
  if (!cacheFile) return;
  try {
    const sortedEntries = Object.fromEntries(
      [...entriesMap.entries()].sort((a, b) => a[0].localeCompare(b[0])),
    );
    writeJsonAtomic(cacheFile, {
      schemaVersion: CACHE_SCHEMA_VERSION,
      entries: sortedEntries,
    });
  } catch {
    // Best-effort cache write; never fail a passing test run on cache I/O.
  }
}

function loadPureGeneratedExportCache(cacheFile, expectedSelfHash) {
  const entries = new Map();
  if (!cacheFile || !expectedSelfHash || !existsSync(cacheFile)) return entries;
  try {
    const parsed = JSON.parse(readFileSync(cacheFile, "utf8"));
    if (
      parsed?.schemaVersion !== PURE_GENERATED_CACHE_SCHEMA_VERSION
      || parsed?.cacheSchemaVersion !== CACHE_SCHEMA_VERSION
      || parsed?.selfHash !== expectedSelfHash
      || typeof parsed.files !== "object"
      || !parsed.files
    ) {
      return entries;
    }
    for (const [rel, raw] of Object.entries(parsed.files)) {
      if (!raw || typeof raw !== "object" || typeof raw.fileHash !== "string" || raw.fileHash.length !== 64) {
        continue;
      }
      if (raw.sliceable !== true) continue;
      if (!Array.isArray(raw.exportNames) || raw.exportNames.length === 0) continue;
      if (!raw.exportNames.every((name) => typeof name === "string" && name.length > 0)) continue;
      const exportHashes = Object.create(null);
      if (raw.exportHashes && typeof raw.exportHashes === "object") {
        let validHashes = true;
        for (const [sym, digest] of Object.entries(raw.exportHashes)) {
          if (typeof digest !== "string" || digest.length !== 64) {
            validHashes = false;
            break;
          }
          exportHashes[sym] = digest;
        }
        if (!validHashes) continue;
      }
      entries.set(rel, {
        fileHash: raw.fileHash,
        sliceable: true,
        exportNames: raw.exportNames,
        exportHashes,
      });
    }
  } catch {
    return new Map();
  }
  return entries;
}

function savePureGeneratedExportCache(cacheFile, expectedSelfHash, updatesMap) {
  if (!cacheFile || !expectedSelfHash || !updatesMap || updatesMap.size === 0) return;
  try {
    mkdirSync(path.dirname(cacheFile), { recursive: true });
    // Merge with any fresh sibling entries written by concurrent scopes sharing the same cache dir.
    const merged = loadPureGeneratedExportCache(cacheFile, expectedSelfHash);
    for (const [rel, update] of updatesMap.entries()) {
      const prev = merged.get(rel);
      if (prev && prev.fileHash === update.fileHash) {
        const mergedHashes = { ...prev.exportHashes, ...update.exportHashes };
        merged.set(rel, {
          fileHash: update.fileHash,
          sliceable: true,
          exportNames: update.exportNames,
          exportHashes: mergedHashes,
        });
      } else {
        merged.set(rel, {
          fileHash: update.fileHash,
          sliceable: true,
          exportNames: update.exportNames,
          exportHashes: { ...update.exportHashes },
        });
      }
    }
    const sortedFiles = {};
    for (const [rel, entry] of [...merged.entries()].sort((a, b) => a[0].localeCompare(b[0]))) {
      const sortedHashes = {};
      for (const [sym, digest] of Object.entries(entry.exportHashes).sort((a, b) => a[0].localeCompare(b[0]))) {
        sortedHashes[sym] = digest;
      }
      sortedFiles[rel] = {
        fileHash: entry.fileHash,
        sliceable: true,
        exportNames: entry.exportNames,
        exportHashes: sortedHashes,
      };
    }
    writeJsonAtomic(cacheFile, {
      schemaVersion: PURE_GENERATED_CACHE_SCHEMA_VERSION,
      cacheSchemaVersion: CACHE_SCHEMA_VERSION,
      selfHash: expectedSelfHash,
      files: sortedFiles,
    });
  } catch {
    // Best-effort cache write; never fail a passing test run on cache I/O.
  }
}

function maskPreservingNewlines(text) {
  if (!text) return "";
  if (!text.includes("\n")) return " ".repeat(text.length);
  return text.split("\n").map((line) => " ".repeat(line.length)).join("\n");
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

function stripJsBoth(source, { keepModuleSpecifiers = true } = {}) {
  const commentChunks = [];
  const maskedChunks = [];
  let i = 0;
  const len = source.length;
  // Track brace depth inside active template literal `${...}` interpolations so
  // nested template literals stay synchronized and expressions remain visible to
  // identifier/call scanners while static template text is masked 1:1.
  const templateBraceStack = [];
  const lastNonSpaceCharCode = () => {
    for (let k = maskedChunks.length - 1; k >= 0; k -= 1) {
      const chunk = maskedChunks[k];
      for (let j = chunk.length - 1; j >= 0; j -= 1) {
        const c = chunk.charCodeAt(j);
        if (c !== 32 && c !== 9 && c !== 10 && c !== 13 && c !== 12 && c !== 11 && c !== 0xa0) {
          return c;
        }
      }
    }
    return -1;
  };
  const recentPrefix = () => {
    let acc = "";
    for (let k = maskedChunks.length - 1; k >= 0 && acc.length < 96; k -= 1) {
      acc = maskedChunks[k] + acc;
    }
    return acc.slice(-96);
  };
  const canKeepQuotedLiteral = () => {
    if (!keepModuleSpecifiers) return false;
    // `isModuleSpecifierContext` can only match after `from`, `import`, `(`, or `,`.
    const last = lastNonSpaceCharCode();
    if (last !== 109 && last !== 116 && last !== 40 && last !== 44) return false;
    return isModuleSpecifierContext(recentPrefix());
  };
  const canStartRegexHere = () => {
    const last = lastNonSpaceCharCode();
    if (last === -1) return true;
    if (
      last === 40 || last === 44 || last === 61 || last === 58 || last === 59
      || last === 91 || last === 123 || last === 125 || last === 33 || last === 38
      || last === 124 || last === 63 || last === 43 || last === 45 || last === 42
      || last === 37 || last === 94 || last === 126 || last === 60 || last === 62
    ) {
      return true;
    }
    // Only keywords ending in n/e/w/f/d/t/o (return/in, case/delete/else, throw, typeof/of, void/yield, await, do) can precede a regex literal.
    if (last !== 110 && last !== 101 && last !== 119 && last !== 102 && last !== 100 && last !== 116 && last !== 111) {
      return false;
    }
    return canStartRegexLiteral(recentPrefix());
  };
  const scanTemplateText = () => {
    const textStart = i;
    while (i < len) {
      const c = source.charCodeAt(i);
      if (c === 92) {
        i = Math.min(len, i + 2);
        continue;
      }
      if (c === 96) {
        const text = source.slice(textStart, i);
        commentChunks.push(text, "`");
        maskedChunks.push(maskPreservingNewlines(text), "`");
        i += 1;
        return;
      }
      if (c === 36 && source.charCodeAt(i + 1) === 123) {
        const text = source.slice(textStart, i);
        commentChunks.push(text, "${");
        maskedChunks.push(maskPreservingNewlines(text), "${");
        i += 2;
        templateBraceStack.push(0);
        return;
      }
      i += 1;
    }
    const text = source.slice(textStart, len);
    commentChunks.push(text);
    maskedChunks.push(maskPreservingNewlines(text));
  };
  while (i < len) {
    const ch = source.charCodeAt(i);
    if (ch === 39 || ch === 34) {
      const end = skipQuotedLiteral(source, i, ch);
      const raw = source.slice(i, end);
      commentChunks.push(raw);
      const keep = canKeepQuotedLiteral();
      maskedChunks.push(keep ? raw : `${raw[0]}${maskPreservingNewlines(raw.slice(1, -1))}${raw[raw.length - 1]}`);
      i = end;
      continue;
    }
    if (ch === 96) {
      commentChunks.push("`");
      maskedChunks.push("`");
      i += 1;
      scanTemplateText();
      continue;
    }
    if (templateBraceStack.length > 0) {
      if (ch === 123) {
        templateBraceStack[templateBraceStack.length - 1] += 1;
        commentChunks.push("{");
        maskedChunks.push("{");
        i += 1;
        continue;
      }
      if (ch === 125) {
        if (templateBraceStack[templateBraceStack.length - 1] === 0) {
          templateBraceStack.pop();
          commentChunks.push("}");
          maskedChunks.push("}");
          i += 1;
          scanTemplateText();
          continue;
        }
        templateBraceStack[templateBraceStack.length - 1] -= 1;
        commentChunks.push("}");
        maskedChunks.push("}");
        i += 1;
        continue;
      }
    }
    if (ch === 47) {
      const next = source.charCodeAt(i + 1);
      if (next === 47) {
        const start = i;
        i += 2;
        while (i < len && source.charCodeAt(i) !== 10) i += 1;
        const masked = maskPreservingNewlines(source.slice(start, i));
        commentChunks.push(masked);
        maskedChunks.push(masked);
        continue;
      }
      if (next === 42) {
        const start = i;
        i += 2;
        while (i < len && !(source.charCodeAt(i) === 42 && source.charCodeAt(i + 1) === 47)) i += 1;
        i = Math.min(len, i + 2);
        const masked = maskPreservingNewlines(source.slice(start, i));
        commentChunks.push(masked);
        maskedChunks.push(masked);
        continue;
      }
      if (canStartRegexHere()) {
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
        commentChunks.push(raw);
        maskedChunks.push(maskPreservingNewlines(raw));
        continue;
      }
    }
    const start = i;
    i += 1;
    while (i < len) {
      const c = source.charCodeAt(i);
      if (c === 39 || c === 34 || c === 96 || c === 47) break;
      if (templateBraceStack.length > 0 && (c === 123 || c === 125)) break;
      i += 1;
    }
    const seg = source.slice(start, i);
    commentChunks.push(seg);
    maskedChunks.push(seg);
  }
  return {
    commentStripped: commentChunks.join(""),
    stripped: maskedChunks.join(""),
  };
}

function stripJsComments(source) {
  if (!source.includes("//") && !source.includes("/*")) return source;
  return stripJsBoth(source).commentStripped;
}

function hasRawOpaqueIo(stripped) {
  return OPAQUE_IO_ALWAYS_RE.test(stripped)
    || DYNAMIC_REQUIRE_RE.test(stripped)
    || (HAS_FS_IMPORT_RE.test(stripped) && OPAQUE_READFILE_CALL_RE.test(stripped));
}

function findMatchingDelim(text, openIdx, openChar, closeChar) {
  let depth = 0;
  let i = openIdx;
  const len = text.length;
  while (i < len) {
    const ch = text.charCodeAt(i);
    if (ch === 39 || ch === 34 || ch === 96) {
      i = skipQuotedLiteral(text, i, ch);
      continue;
    }
    if (text[i] === openChar) depth += 1;
    else if (text[i] === closeChar) {
      depth -= 1;
      if (depth === 0) return i;
    }
    i += 1;
  }
  return -1;
}

function splitTopLevelArgs(inner) {
  const args = [];
  let start = 0;
  let depthParen = 0;
  let depthBracket = 0;
  let depthBrace = 0;
  let i = 0;
  const len = inner.length;
  while (i < len) {
    const ch = inner.charCodeAt(i);
    if (ch === 39 || ch === 34 || ch === 96) {
      i = skipQuotedLiteral(inner, i, ch);
      continue;
    }
    if (ch === 40) depthParen += 1;
    else if (ch === 41) depthParen -= 1;
    else if (ch === 91) depthBracket += 1;
    else if (ch === 93) depthBracket -= 1;
    else if (ch === 123) depthBrace += 1;
    else if (ch === 125) depthBrace -= 1;
    else if (ch === 44 && depthParen === 0 && depthBracket === 0 && depthBrace === 0) {
      args.push(inner.slice(start, i).trim());
      start = i + 1;
    }
    i += 1;
  }
  const tail = inner.slice(start).trim();
  if (tail) args.push(tail);
  return args;
}

function extractCallArgsAfter(text, afterIdx) {
  const after = text.slice(afterIdx, afterIdx + 32);
  const openRel = /^\s*\(/u.exec(after);
  if (!openRel) return null;
  const openIdx = afterIdx + openRel[0].length - 1;
  const closeIdx = findMatchingDelim(text, openIdx, "(", ")");
  if (closeIdx === -1) return null;
  return splitTopLevelArgs(text.slice(openIdx + 1, closeIdx));
}

function parsePureStringLiteral(raw) {
  const trimmed = raw.trim();
  if (trimmed.length < 2) return null;
  const q = trimmed[0];
  if ((q !== "\"" && q !== "'" && q !== "`") || trimmed[trimmed.length - 1] !== q) return null;
  if (skipQuotedLiteral(trimmed, 0, trimmed.charCodeAt(0)) !== trimmed.length) return null;
  const body = trimmed.slice(1, -1);
  if (q === "`" && body.includes("${")) return null;
  if (body.includes("\\")) return null;
  return body;
}

function parsePureStringArrayLiteral(raw) {
  let trimmed = raw.trim();
  const freezeMatch = /^Object\s*\.\s*freeze\s*\(([\s\S]*)\)$/u.exec(trimmed);
  if (freezeMatch) trimmed = freezeMatch[1].trim();
  if (!trimmed.startsWith("[") || !trimmed.endsWith("]")) return null;
  if (findMatchingDelim(trimmed, 0, "[", "]") !== trimmed.length - 1) return null;
  const inner = trimmed.slice(1, -1).trim();
  if (!inner) return [];
  const items = [];
  for (const part of splitTopLevelArgs(inner)) {
    const lit = parsePureStringLiteral(part);
    if (lit === null) return null;
    items.push(lit);
  }
  return items;
}

function unwrapParens(raw) {
  let s = raw.trim();
  while (s.startsWith("(") && s.endsWith(")") && findMatchingDelim(s, 0, "(", ")") === s.length - 1) {
    s = s.slice(1, -1).trim();
  }
  return s;
}

function extractConstAssignments(commentStripped) {
  const assignments = [];
  const declRe = /\bconst\s+([A-Za-z_$][A-Za-z0-9_$]*)\s*=\s*/gu;
  let match;
  while ((match = declRe.exec(commentStripped)) !== null) {
    const name = match[1];
    const start = match.index + match[0].length;
    let i = start;
    let depthParen = 0;
    let depthBracket = 0;
    let depthBrace = 0;
    const len = commentStripped.length;
    while (i < len) {
      const ch = commentStripped.charCodeAt(i);
      if (ch === 39 || ch === 34 || ch === 96) {
        i = skipQuotedLiteral(commentStripped, i, ch);
        continue;
      }
      if (ch === 40) depthParen += 1;
      else if (ch === 41) depthParen -= 1;
      else if (ch === 91) depthBracket += 1;
      else if (ch === 93) depthBracket -= 1;
      else if (ch === 123) depthBrace += 1;
      else if (ch === 125) depthBrace -= 1;
      else if (depthParen === 0 && depthBracket === 0 && depthBrace === 0 && (ch === 59 || ch === 10)) {
        // Stop at `;` or end-of-line unless continuation operator follows.
        if (ch === 59) break;
        let j = i + 1;
        while (j < len) {
          const nc = commentStripped.charCodeAt(j);
          if (nc !== 32 && nc !== 9 && nc !== 13 && nc !== 10) break;
          j += 1;
        }
        const nextCh = j < len ? commentStripped.charCodeAt(j) : 0;
        if (nextCh !== 46 && nextCh !== 43 && nextCh !== 63) break;
      }
      i += 1;
    }
    const expr = commentStripped.slice(start, i).trim();
    if (expr) assignments.push({ name, expr, start: match.index, end: i });
  }
  return assignments;
}

function isInsideImportOrRequireDestructure(commentStripped, idx) {
  // Only the identifier between the braces declares a binding. Another
  // occurrence on the same line can be a read whose input we must track.
  const before = commentStripped.slice(Math.max(0, idx - 320), idx);
  const after = commentStripped.slice(idx, Math.min(commentStripped.length, idx + 320));
  if (/\bimport\s+\{[^{}]*$/u.test(before) && /^[^{}]*\}\s*from\s+["']/u.test(after)) return true;
  if (/\b(?:const|let|var)\s+\{[^{}]*$/u.test(before) && /^[^{}]*\}\s*=\s*require\s*\(/u.test(after)) return true;
  return false;
}

function hasUnsafeDynamicImport(codeStripped, commentStripped, { allowVerifiedHubCjsLoader = false } = {}) {
  DYNAMIC_IMPORT_RE.lastIndex = 0;
  const matches = [];
  let match;
  while ((match = DYNAMIC_IMPORT_RE.exec(codeStripped)) !== null) {
    const rawTail = commentStripped.slice(match.index);
    if (/^\bimport\s*\(\s*(?:`data:|pathToFileURL\s*\()/u.test(rawTail)) {
      continue;
    }
    matches.push(rawTail);
  }
  if (matches.length === 0) return false;
  if (allowVerifiedHubCjsLoader && matches.length === 1) {
    // `packages/hub/test/support/commonjs-source-module.mjs` preloads only
    // `#mbt/*` and `*/mbt-json` specifiers parsed statically from the loaded
    // `sourcefile` (which `verifyStaticModuleLoader` already adds to each
    // caller's `relativeImports`, so target `#mbt/*` and `mbt-json` deps are
    // tracked per caller). Fail closed if any other dynamic `import(...)` or
    // relaxed specifier filter appears.
    const verifiedMbtLoader = /^\bimport\s*\(\s*spec\s*\)/u.test(matches[0])
      && /\bif\s*\(\s*spec\.startsWith\("#mbt\/"\)\s*\)\s*\{\s*modPromise\s*=\s*import\s*\(\s*spec\s*\)\s*;\s*\}/u.test(commentStripped)
      && /\bif\s*\(\s*spec\.startsWith\("#mbt\/"\)\s*\|\|\s*spec\s*===\s*"\.\/mbt-json"\s*\|\|\s*spec\s*===\s*"\.\.\/mbt-json"\s*\|\|\s*spec\.endsWith\("\/mbt-json"\)\s*\)\s*\{\s*specs\.add\(\s*spec\s*\)\s*;\s*\}/u.test(commentStripped)
      && /\bfor\s*\(\s*const\s+match\s+of\s+source\.matchAll\(\s*re\s*\)\s*\)/u.test(commentStripped)
      && /\bawait\s+import\(\s*"@xmatrix\/protocol"\s*\)/u.test(commentStripped);
    if (verifiedMbtLoader) return false;
  }
  return true;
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

      const importers = parseBlockMap(sections.get("importers"));
      const packages = parseBlockMap(sections.get("packages"));
      const snapshots = parseBlockMap(sections.get("snapshots"));
      const patchedDependencies = new Map();
      const globalParts = [];
      for (const [name, secLines] of [...sections.entries()].sort((a, b) => a[0].localeCompare(b[0]))) {
        if (name === "importers" || name === "packages" || name === "snapshots") continue;
        if (name === "patchedDependencies" && /^patchedDependencies:\s*$/u.test(secLines[0] ?? "")) {
          const entries = [];
          let curEntry = null;
          let wellFormed = true;
          for (let i = 1; i < secLines.length; i += 1) {
            const line = secLines[i];
            if (!line.trim()) continue;
            const key = splitTwoSpaceYamlKey(line);
            if (key !== null) {
              if (curEntry !== null) entries.push(curEntry);
              curEntry = { key, lines: [line] };
            } else if (curEntry !== null && line.startsWith("    ")) {
              curEntry.lines.push(line);
            } else {
              wellFormed = false;
              break;
            }
          }
          if (curEntry !== null) entries.push(curEntry);
          if (wellFormed) {
            const unmapped = [];
            for (const entry of entries) {
              const block = entry.lines.join("\n");
              if (packages.has(entry.key) && !patchedDependencies.has(entry.key)) {
                patchedDependencies.set(entry.key, block);
              } else {
                unmapped.push(block);
              }
            }
            if (unmapped.length > 0) {
              globalParts.push(`patchedDependencies:\n${unmapped.join("\n")}`);
            }
            continue;
          }
        }
        globalParts.push(secLines.join("\n"));
      }
      parsed = {
        globalHeaderHash: hash("sha256", globalParts.join("\n---\n")),
        importers,
        packages,
        snapshots,
        patchedDependencies,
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
    for (const pk of [...visitedPkgs].sort()) {
      parts.push(`pkg:${pk}\n${parsed.packages.get(pk)}`);
      const patched = parsed.patchedDependencies.get(pk);
      if (patched !== undefined) parts.push(`patch:${pk}\n${patched}`);
    }
    for (const sk of [...visitedSnaps].sort()) parts.push(`snap:${sk}\n${parsed.snapshots.get(sk)}`);
    const digest = hash("sha256", parts.join("\n---\n"));
    scopeHashCache.set(cacheKey, digest);
    return digest;
  };
}

function createTestHasher(rawRootDir, { env = process.env, pureGeneratedCacheFile = null, writeOnly = false } = {}) {
  const rootDir = path.resolve(rawRootDir);
  const fileHashCache = new Map();
  const textSourceCache = new Map();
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
  const pureGeneratedCache = new Map();
  const exportedNamesCache = new Map();
  const resolveRelCache = new Map();
  const resolveAliasCache = new Map();
  const pathKindCache = new Map();
  let pureGeneratedDiskEntries = null;
  let pureGeneratedDiskUpdates = null;
  let pureGeneratedCacheDirty = false;
  let pureGeneratedSelfHash = null;

  function getPathKind(absPath) {
    const cached = pathKindCache.get(absPath);
    if (cached !== undefined) return cached;
    let kind = "none";
    try {
      const st = statSync(absPath);
      if (st.isFile()) kind = "file";
      else if (st.isDirectory()) kind = "dir";
    } catch {
      // Missing path.
    }
    pathKindCache.set(absPath, kind);
    return kind;
  }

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
        if (getPathKind(candidate) === "file") return candidate;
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
          const importsPatterns = [];
          if (pkg.imports && typeof pkg.imports === "object") {
            for (const [key, val] of Object.entries(pkg.imports)) {
              const rawTarget = extractExportTargetPath(val);
              if (!rawTarget) continue;
              const starIdx = key.indexOf("*");
              if (starIdx !== -1 && key.indexOf("*", starIdx + 1) === -1 && rawTarget.includes("*")) {
                importsPatterns.push({
                  prefix: key.slice(0, starIdx),
                  suffix: key.slice(starIdx + 1),
                  targetTemplate: rawTarget,
                });
                continue;
              }
              const target = resolvePackageEntry(pkgDir, rawTarget);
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
            importsPatterns,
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

  function readSourceUtf8(absPath) {
    if (textSourceCache.has(absPath)) return textSourceCache.get(absPath);
    try {
      const buf = readFileSync(absPath);
      if (!fileHashCache.has(absPath)) {
        fileHashCache.set(absPath, hash("sha256", buf));
      }
      const text = buf.toString("utf8");
      textSourceCache.set(absPath, text);
      return text;
    } catch {
      if (!fileHashCache.has(absPath)) fileHashCache.set(absPath, "missing");
      textSourceCache.set(absPath, null);
      return null;
    }
  }

  function ensurePureGeneratedDiskCache() {
    if (!pureGeneratedCacheFile) return;
    if (pureGeneratedSelfHash !== null) return;
    const repoSelf = hashFile(path.join(rootDir, "scripts/test-content-cache.mjs"));
    const implSelf = hashFile(IMPL_FILE_PATH);
    pureGeneratedSelfHash = `${repoSelf}:${implSelf}`;
    pureGeneratedDiskEntries = writeOnly
      ? new Map()
      : loadPureGeneratedExportCache(pureGeneratedCacheFile, pureGeneratedSelfHash);
    pureGeneratedDiskUpdates = new Map();
  }

  function hashDirectory(absDir, { excludeTests = false, excludeTopLevelDirs = null } = {}) {
    const excludeTopKey = excludeTopLevelDirs?.length ? excludeTopLevelDirs.join(",") : "";
    const key = `${absDir}|${excludeTests ? "notest" : "all"}|${excludeTopKey}`;
    const cached = dirHashCache.get(key);
    if (cached !== undefined) return cached;
    if (!existsSync(absDir)) {
      dirHashCache.set(key, "missing");
      return "missing";
    }
    const excludeTopSet = excludeTopLevelDirs?.length ? new Set(excludeTopLevelDirs) : null;
    const collected = [];
    const walk = (dir) => {
      for (const entry of readdirSync(dir, { withFileTypes: true })) {
        if (IGNORED_DIRS.has(entry.name)) continue;
        if (dir === absDir && excludeTopSet?.has(entry.name)) continue;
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

  function hashPackageManifest(absPath, { excludeExactImports = false } = {}) {
    const cacheKey = excludeExactImports ? `${absPath}|no-exact-imports` : absPath;
    const cached = manifestHashCache.get(cacheKey);
    if (cached !== undefined) return cached;
    try {
      const parsed = JSON.parse(readFileSync(absPath, "utf8"));
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        const normalized = { ...parsed };
        delete normalized.version;
        if (
          excludeExactImports
          && normalized.imports
          && typeof normalized.imports === "object"
          && !Array.isArray(normalized.imports)
        ) {
          const wildcardImports = {};
          for (const [key, value] of Object.entries(normalized.imports)) {
            if (key.includes("*")) wildcardImports[key] = value;
          }
          if (Object.keys(wildcardImports).length > 0) {
            normalized.imports = wildcardImports;
          } else {
            delete normalized.imports;
          }
        }
        const digest = hash("sha256", JSON.stringify(normalized));
        manifestHashCache.set(cacheKey, digest);
        return digest;
      }
    } catch {
      // Fall through to raw file hash.
    }
    const raw = hashFile(absPath);
    manifestHashCache.set(cacheKey, raw);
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
    const key = `${ownerDir}|${specifier}`;
    const cached = resolveAliasCache.get(key);
    if (cached !== undefined) return cached;
    const clean = specifier.slice(2).split("?")[0].split("#")[0];
    const absResolved = path.resolve(ownerDir, "src", clean);
    const found = resolvePathWithExtensions(absResolved, clean);
    const ownerMeta = workspaceByDir.get(ownerDir);
    const result = found
      ? { kind: "file", target: found, pkgName: ownerMeta?.name ?? null }
      : { kind: "unresolved", target: null, pkgName: null };
    resolveAliasCache.set(key, result);
    return result;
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
      const exactTarget = ownerMeta?.importsMap.get(specifier) ?? null;
      let target = exactTarget;
      if (!target && ownerMeta?.importsPatterns?.length) {
        for (const pat of ownerMeta.importsPatterns) {
          if (
            specifier.length > pat.prefix.length + pat.suffix.length
            && specifier.startsWith(pat.prefix)
            && specifier.endsWith(pat.suffix)
          ) {
            const wild = specifier.slice(pat.prefix.length, specifier.length - pat.suffix.length);
            target = resolvePackageEntry(ownerMeta.dir, pat.targetTemplate.replaceAll("*", wild));
            if (target) break;
          }
        }
      }
      const subpathImport = exactTarget && ownerMeta
        ? `${ownerMeta.name}:${specifier}=>${relPosix(exactTarget)}`
        : null;
      return target
        ? { kind: "file", target, pkgName: ownerMeta.name, subpathImport }
        : { kind: "unresolved", target: null, pkgName: null, subpathImport: null };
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
    const rawSource = readSourceUtf8(absFile);
    if (rawSource === null) {
      barrelCache.set(absFile, null);
      return null;
    }
    if (!rawSource.includes("export") || !rawSource.includes("from")) {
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

  const PURE_GEN_HARD_DISALLOWED_RE = /(?<![A-Za-z0-9_$.])(?:import|require|eval|Function|Proxy|Reflect|process|delete|with)(?![A-Za-z0-9_$])|(?<![A-Za-z0-9_$.])Object\s*\.\s*(?:defineProperty|defineProperties|assign|setPrototypeOf)(?![A-Za-z0-9_$])|(?<![A-Za-z0-9_$.])export\s+(?:default|\*)/u;
  const PURE_GEN_REINTERPRET_FN_RE = /^\$(?:i64|f64|i32|f32)_reinterpret_(?:f64|i64|f32|i32)$/u;
  const PURE_GEN_TEXT_DECODER_IIFE_RE = /^\(\s*\([^()]*\)\s*=>\s*function\s*\([^()]*\)\s*\{[\s\S]*\}\s*\)\s*\(([\s\S]*)\)$/u;
  const PURE_GEN_TEXT_DECODER_ARG_RE = /^new\s+TextDecoder\s*\(\s*(?:"\s*"|'\s*'|\s*)(?:,\s*\{\s*(?:(?:fatal|ignoreBOM)\s*:\s*(?:true|false)(?:\s*,\s*(?:fatal|ignoreBOM)\s*:\s*(?:true|false))*\s*,?\s*)?\}\s*)?\)$/u;
  const PURE_GEN_UINT8_ARRAY_RE = /^new\s+Uint8Array\s*\(\s*(?:\[\s*(?:-?\d+(?:\s*,\s*-?\d+)*)?\s*\])?\s*\)$/u;

  const PURE_GEN_IMPURE_INIT_RE = /(?:(?<![=!<>])=(?![=>])|\+\+|--|\bfunction\b|=>|\bawait\b|\byield\b)/u;

  function classifyPureGeneratedValueInit(rhsStripped) {
    const trimmed = rhsStripped?.trim() ?? "";
    if (!trimmed || PURE_GEN_IMPURE_INIT_RE.test(trimmed)) return null;
    // Strip `new <Ident>(` constructor calls; no other call expressions are allowed
    // for side-effect-free constant initializers.
    const withoutNew = trimmed.replace(/\bnew\s+[A-Za-z_$][A-Za-z0-9_$]*\s*\(/gu, "(");
    if (!/(?<![A-Za-z0-9_$])[A-Za-z_$][A-Za-z0-9_$]*\s*\(/u.test(withoutNew)) {
      return "const";
    }
    // Reject member method calls (e.g. `foo.bar()`) in eager top-level initializers;
    // only direct calls to verified local functions and `new <LocalCtor>(...)` are permitted.
    if (!/\.[A-Za-z_$][A-Za-z0-9_$]*\s*\(/u.test(trimmed)) {
      return "eager-call";
    }
    return null;
  }

  function isPureGeneratedFunctionVarInit(rhsStripped) {
    const trimmed = rhsStripped?.trim() ?? "";
    if (!trimmed) return false;
    if (/^\([^()]*\)\s*=>/u.test(trimmed)) return true;
    if (/^function\s*\([^()]*\)\s*\{[\s\S]*\}$/u.test(trimmed)) return true;
    const iifeMatch = PURE_GEN_TEXT_DECODER_IIFE_RE.exec(trimmed);
    if (iifeMatch) {
      // Split outer arguments at top-level commas (outside `{}` / `()`).
      const argsStr = iifeMatch[1];
      const args = [];
      let depth = 0;
      let start = 0;
      for (let i = 0; i < argsStr.length; i += 1) {
        const ch = argsStr[i];
        if (ch === "(" || ch === "{" || ch === "[") depth += 1;
        else if (ch === ")" || ch === "}" || ch === "]") depth -= 1;
        else if (ch === "," && depth === 0) {
          const piece = argsStr.slice(start, i).trim();
          if (piece) args.push(piece);
          start = i + 1;
        }
      }
      const tail = argsStr.slice(start).trim();
      if (tail) args.push(tail);
      if (args.length > 0 && args.every((arg) => PURE_GEN_TEXT_DECODER_ARG_RE.test(arg))) {
        return true;
      }
    }
    return false;
  }

  function scanTopLevelStatementEnd(stripped, start) {
    const len = stripped.length;
    let scan = start;
    let pDepth = 0;
    let bDepth = 0;
    let kDepth = 0;
    while (scan < len) {
      const ch = stripped[scan];
      if (ch === "(") pDepth += 1;
      else if (ch === ")") pDepth -= 1;
      else if (ch === "{") bDepth += 1;
      else if (ch === "}") bDepth -= 1;
      else if (ch === "[") kDepth += 1;
      else if (ch === "]") kDepth -= 1;
      else if (ch === "," && pDepth === 0 && bDepth === 0 && kDepth === 0) return -1;
      else if (ch === ";" && pDepth === 0 && bDepth === 0 && kDepth === 0) return scan;
      if (pDepth < 0 || bDepth < 0 || kDepth < 0) return -1;
      scan += 1;
    }
    return -1;
  }

  function parsePureGeneratedModuleLive(absFile, rawSource) {
    const { commentStripped, stripped } = stripJsBoth(rawSource, { keepModuleSpecifiers: false });
    if (!/\bexport\s*\{/u.test(stripped) || PURE_GEN_HARD_DISALLOWED_RE.test(stripped)) {
      return null;
    }

    const decls = new Map();
    const exportsMap = new Map();
    const initBlockLocalNames = new Set();
    const len = stripped.length;
    let pos = 0;

    const skipWsAndSemicolons = () => {
      while (pos < len) {
        const ch = stripped[pos];
        if (ch === " " || ch === "\t" || ch === "\r" || ch === "\n" || ch === ";") {
          pos += 1;
        } else {
          break;
        }
      }
    };

    const failClosed = () => null;

    const recordDecl = (kind, name, start, end, extra = null) => {
      decls.set(name, {
        kind,
        name,
        start,
        end,
        text: commentStripped.slice(start, end),
        stripped: stripped.slice(start, end),
        protoTag: undefined,
        eagerInit: false,
        isInitBlock: false,
        tokens: null,
        ...extra,
      });
    };

    const fnRe = /function\s+([A-Za-z_$][A-Za-z0-9_$]*)\s*\(/uy;
    const clsRe = /class\s+([A-Za-z_$][A-Za-z0-9_$]*)(?:\s+extends\s+Error)?\s*\{/uy;
    const protoTagRe = /([A-Za-z_$][A-Za-z0-9_$]*)\.prototype\.\$tag\s*=\s*(-?\d+)\s*;/uy;
    const mapInitHeadRe = /const\s+([A-Za-z_$][A-Za-z0-9_$]*)\s*=\s*\[\s*\]\s*;/uy;
    const constBindRe = /const\s+([A-Za-z_$][A-Za-z0-9_$]*)\s*=/uy;
    const letZeroRe = /let\s+([A-Za-z_$][A-Za-z0-9_$]*)\s*=\s*0\s*;/uy;
    const whileTrueRe = /while\s*\(\s*true\s*\)\s*\{/uy;
    const varAssignLocalRe = /var\s+([A-Za-z_$][A-Za-z0-9_$]*)\s*=\s*([A-Za-z_$][A-Za-z0-9_$]*)\s*;/uy;
    const varRe = /(var|const)\s+([A-Za-z_$][A-Za-z0-9_$]*)\s*=/uy;
    const expRe = /export\s*\{/uy;

    while (pos < len) {
      skipWsAndSemicolons();
      if (pos >= len) break;

      fnRe.lastIndex = pos;
      const fnMatch = fnRe.exec(stripped);
      if (fnMatch) {
        const name = fnMatch[1];
        if (decls.has(name)) return failClosed();
        const openParen = pos + fnMatch[0].length - 1;
        const closeParen = findMatchingDelim(stripped, openParen, "(", ")");
        if (closeParen === -1) return failClosed();
        let braceIdx = closeParen + 1;
        while (braceIdx < len && /\s/u.test(stripped[braceIdx])) braceIdx += 1;
        if (stripped[braceIdx] !== "{") return failClosed();
        const closeBrace = findMatchingDelim(stripped, braceIdx, "{", "}");
        if (closeBrace === -1) return failClosed();
        recordDecl("function", name, pos, closeBrace + 1);
        pos = closeBrace + 1;
        continue;
      }

      clsRe.lastIndex = pos;
      const clsMatch = clsRe.exec(stripped);
      if (clsMatch) {
        const name = clsMatch[1];
        if (decls.has(name)) return failClosed();
        const openBrace = pos + clsMatch[0].length - 1;
        const closeBrace = findMatchingDelim(stripped, openBrace, "{", "}");
        if (closeBrace === -1) return failClosed();
        const bodyStripped = stripped.slice(openBrace + 1, closeBrace);
        if (/\bstatic\b/u.test(bodyStripped)) return failClosed();
        recordDecl("class", name, pos, closeBrace + 1);
        pos = closeBrace + 1;
        continue;
      }

      protoTagRe.lastIndex = pos;
      const protoTagMatch = protoTagRe.exec(stripped);
      if (protoTagMatch) {
        const ctorName = protoTagMatch[1];
        const tagValue = protoTagMatch[2];
        const ctorDecl = decls.get(ctorName);
        if (!ctorDecl || ctorDecl.kind !== "function" || ctorDecl.protoTag !== undefined) {
          return failClosed();
        }
        ctorDecl.protoTag = tagValue;
        pos += protoTagMatch[0].length;
        continue;
      }

      // Recognize MoonBit's top-level static Map eager-init block:
      //   const _bind = [];
      //   const m = _M0MPB3Map3Map...(...);
      //   [const _bind$N = ...;]*
      //   let _tmp = 0;
      //   while (true) { ... }
      //   var _M0FP... = m;
      mapInitHeadRe.lastIndex = pos;
      const mapHeadMatch = mapInitHeadRe.exec(stripped);
      if (mapHeadMatch) {
        const blockStart = pos;
        let cur = pos + mapHeadMatch[0].length;
        const blockLocals = new Set([mapHeadMatch[1]]);
        const skipLocalWs = () => {
          while (cur < len && /\s/u.test(stripped[cur])) cur += 1;
        };
        let mapVarName = null;
        let parsedMapBlock = false;
        while (cur < len) {
          skipLocalWs();
          constBindRe.lastIndex = cur;
          const cb = constBindRe.exec(stripped);
          if (cb) {
            const bindName = cb[1];
            const semiIdx = scanTopLevelStatementEnd(stripped, cur + cb[0].length);
            if (semiIdx === -1) break;
            const rhs = stripped.slice(cur + cb[0].length, semiIdx).trim();
            if (PURE_GEN_IMPURE_INIT_RE.test(rhs)) {
              break;
            }
            if (!mapVarName) mapVarName = bindName;
            blockLocals.add(bindName);
            cur = semiIdx + 1;
            continue;
          }
          letZeroRe.lastIndex = cur;
          const lz = letZeroRe.exec(stripped);
          if (lz && mapVarName) {
            const idxVar = lz[1];
            blockLocals.add(idxVar);
            cur += lz[0].length;
            skipLocalWs();
            whileTrueRe.lastIndex = cur;
            const wt = whileTrueRe.exec(stripped);
            if (!wt) break;
            const openBrace = cur + wt[0].length - 1;
            const closeBrace = findMatchingDelim(stripped, openBrace, "{", "}");
            if (closeBrace === -1) break;
            cur = closeBrace + 1;
            skipLocalWs();
            varAssignLocalRe.lastIndex = cur;
            const va = varAssignLocalRe.exec(stripped);
            if (!va || va[2] !== mapVarName) break;
            const targetName = va[1];
            if (decls.has(targetName)) break;
            const blockEnd = cur + va[0].length;
            // Ensure temporary names do not collide with declared globals.
            let collides = false;
            for (const localName of blockLocals) {
              if (decls.has(localName) || initBlockLocalNames.has(localName)) {
                collides = true;
                break;
              }
            }
            if (collides) break;
            for (const localName of blockLocals) initBlockLocalNames.add(localName);
            recordDecl("var", targetName, blockStart, blockEnd, {
              rhsText: commentStripped.slice(blockStart, blockEnd),
              rhsStripped: stripped.slice(blockStart, blockEnd),
              eagerInit: true,
              isInitBlock: true,
              blockLocals,
            });
            pos = blockEnd;
            parsedMapBlock = true;
          }
          break;
        }
        if (parsedMapBlock) continue;
        return failClosed();
      }

      varRe.lastIndex = pos;
      const varMatch = varRe.exec(stripped);
      if (varMatch) {
        const name = varMatch[2];
        if (decls.has(name)) return failClosed();
        const rhsStart = pos + varMatch[0].length;
        const semiIdx = scanTopLevelStatementEnd(stripped, rhsStart);
        if (semiIdx === -1) return failClosed();
        const rhsText = commentStripped.slice(rhsStart, semiIdx).trim();
        const rhsStripped = stripped.slice(rhsStart, semiIdx).trim();
        if (
          name === "$reinterpret_view"
          && /^new\s+DataView\s*\(\s*new\s+ArrayBuffer\s*\(\s*8\s*\)\s*\)$/u.test(rhsStripped)
        ) {
          recordDecl("scratch-view", name, pos, semiIdx + 1, { rhsText, rhsStripped });
        } else if (isPureGeneratedFunctionVarInit(rhsStripped)) {
          recordDecl("function-var", name, pos, semiIdx + 1, { rhsText, rhsStripped });
        } else {
          const initKind = classifyPureGeneratedValueInit(rhsStripped);
          if (!initKind) return failClosed();
          recordDecl("var", name, pos, semiIdx + 1, {
            rhsText,
            rhsStripped,
            eagerInit: initKind === "eager-call",
          });
        }
        pos = semiIdx + 1;
        continue;
      }

      expRe.lastIndex = pos;
      const expMatch = expRe.exec(stripped);
      if (expMatch) {
        const openBrace = pos + expMatch[0].length - 1;
        const closeBrace = findMatchingDelim(stripped, openBrace, "{", "}");
        if (closeBrace === -1) return failClosed();
        const inner = stripped.slice(openBrace + 1, closeBrace);
        for (const rawItem of inner.split(",")) {
          const trimmed = rawItem.trim();
          if (!trimmed) continue;
          const itemMatch = /^([A-Za-z_$][A-Za-z0-9_$]*)(?:\s+as\s+([A-Za-z_$][A-Za-z0-9_$]*))?$/u.exec(trimmed);
          if (!itemMatch) return failClosed();
          const local = itemMatch[1];
          const exported = itemMatch[2] ?? local;
          if (exportsMap.has(exported)) return failClosed();
          exportsMap.set(exported, local);
        }
        pos = closeBrace + 1;
        continue;
      }

      return failClosed();
    }

    if (exportsMap.size === 0) return failClosed();
    for (const local of exportsMap.values()) {
      if (!decls.has(local)) return failClosed();
    }

    // Verify `globalThis` only appears as `globalThis.crypto` inside `_M0FPB12random__seed`,
    // and `window` only appears when locally shadowed inside a function declaration.
    const globalThisRe = /(?<![A-Za-z0-9_$.])globalThis(?![A-Za-z0-9_$])/gu;
    const windowRe = /(?<![A-Za-z0-9_$.])window(?![A-Za-z0-9_$])/gu;
    const localWindowDeclRe = /(?<![A-Za-z0-9_$.])(?:const|let|var)\s+window(?![A-Za-z0-9_$])/u;
    const fnParamWindowRe = /^function\s+[A-Za-z_$][A-Za-z0-9_$]*\s*\([^)]*(?<![A-Za-z0-9_$])window(?![A-Za-z0-9_$])/u;
    for (const d of decls.values()) {
      globalThisRe.lastIndex = 0;
      let gm;
      while ((gm = globalThisRe.exec(d.stripped)) !== null) {
        if (d.name !== "_M0FPB12random__seed" || d.kind !== "function-var") return failClosed();
        const after = d.stripped.slice(gm.index + 10, gm.index + 24);
        if (!/^\.crypto(?![A-Za-z0-9_$])\s*(?!=[^=])/u.test(after)) return failClosed();
      }
      windowRe.lastIndex = 0;
      if (windowRe.test(d.stripped)) {
        if (
          (d.kind !== "function" && d.kind !== "function-var")
          || (!localWindowDeclRe.test(d.stripped) && !fnParamWindowRe.test(d.stripped))
        ) {
          return failClosed();
        }
      }
    }

    // Verify all `new Ctor(...)` and eager call targets in top-level var initializers,
    // and collect immutable top-level bindings for mutation checking.
    const varDecls = [];
    const refCellVarNames = new Set();
    const refCellWriters = new Map();
    const uint8VarNames = new Set();
    const hasScratchView = decls.has("$reinterpret_view");
    for (const d of decls.values()) {
      if (d.kind === "function-var") {
        varDecls.push(d);
        continue;
      }
      if (d.kind !== "var") continue;
      varDecls.push(d);
      if (!d.isInitBlock) {
        if (/^(?:new\s+_M0TP(?:B|C13ref)3Ref[A-Za-z0-9_$]*\s*\(|\{\s*val\s*:)/u.test(d.rhsStripped)) {
          refCellVarNames.add(d.name);
        }
        if (PURE_GEN_UINT8_ARRAY_RE.test(d.rhsStripped)) {
          uint8VarNames.add(d.name);
        } else {
          const newRe = /\bnew\s+([A-Za-z_$][A-Za-z0-9_$]*)\s*\(/gu;
          let nm;
          while ((nm = newRe.exec(d.rhsStripped)) !== null) {
            const ctor = decls.get(nm[1]);
            if (!ctor || (ctor.kind !== "function" && ctor.kind !== "class")) return failClosed();
          }
        }
        if (d.eagerInit) {
          const callRe = /(?<![A-Za-z0-9_$.])([A-Za-z_$][A-Za-z0-9_$]*)\s*\(/gu;
          let cm;
          while ((cm = callRe.exec(d.rhsStripped)) !== null) {
            const calleeName = cm[1];
            const before = d.rhsStripped.slice(Math.max(0, cm.index - 8), cm.index);
            if (/\bnew\s+$/u.test(before)) continue;
            const callee = decls.get(calleeName);
            if (!callee || (callee.kind !== "function" && callee.kind !== "function-var")) {
              return failClosed();
            }
          }
        }
      } else {
        // Verify init block only calls declared local functions/constructors (never unknown globals).
        const callRe = /(?<![A-Za-z0-9_$.])([A-Za-z_$][A-Za-z0-9_$]*)\s*\(/gu;
        let cm;
        while ((cm = callRe.exec(d.rhsStripped)) !== null) {
          const calleeName = cm[1];
          if (calleeName === "if" || calleeName === "while" || calleeName === "for") continue;
          const callee = decls.get(calleeName);
          if (!callee || (callee.kind !== "function" && callee.kind !== "function-var" && callee.kind !== "class")) {
            return failClosed();
          }
        }
      }
    }

    if (varDecls.length > 0 || hasScratchView || initBlockLocalNames.size > 0) {
      const immutableNameSet = new Set(varDecls.map((d) => d.name));
      const idRe = /(?<![A-Za-z0-9_$])[A-Za-z_$][A-Za-z0-9_$]*(?![A-Za-z0-9_$])/gu;
      for (const d of decls.values()) {
        if (d.kind !== "function" && d.kind !== "function-var" && d.kind !== "class" && !d.isInitBlock) {
          continue;
        }
        idRe.lastIndex = 0;
        let im;
        while ((im = idRe.exec(d.stripped)) !== null) {
          const name = im[0];
          const prevChar = im.index > 0 ? d.stripped[im.index - 1] : "";
          if (prevChar === ".") continue;
          if (hasScratchView && name === "$reinterpret_view") {
            if (d.kind !== "function" || !PURE_GEN_REINTERPRET_FN_RE.test(d.name)) {
              return failClosed();
            }
            continue;
          }
          if (initBlockLocalNames.has(name) && (!d.isInitBlock || !d.blockLocals.has(name))) {
            const localBindRe = new RegExp(`(?<![A-Za-z0-9_$.])(?:const|let|var)\\s+${name.replace(/\$/gu, "\\$")}(?![A-Za-z0-9_$])`, "u");
            const paramBindRe = new RegExp(`^function\\s+[A-Za-z_$][A-Za-z0-9_$]*\\s*\\([^)]*(?<![A-Za-z0-9_$])${name.replace(/\$/gu, "\\$")}(?![A-Za-z0-9_$])`, "u");
            if ((d.kind !== "function" && d.kind !== "function-var") || (!localBindRe.test(d.stripped) && !paramBindRe.test(d.stripped))) {
              return failClosed();
            }
          }
          if (!immutableNameSet.has(name)) continue;
          // Allow the declaration's own `var <name> = ...` / `var <target> = m;` header.
          if ((d.kind === "function-var" || d.isInitBlock) && name === d.name) {
            const declBefore = d.stripped.slice(Math.max(0, im.index - 8), im.index);
            if (/(?:var|const)\s+$/u.test(declBefore)) continue;
          }
          const before = d.stripped.slice(Math.max(0, im.index - 4), im.index);
          if (/(?:\+\+|--)\s*$/u.test(before)) return failClosed();
          const after = d.stripped.slice(im.index + name.length, im.index + name.length + 48);
          if (/^\s*(?:\+\+|--|(?:[+\-*/%&|^]|<<|>>|>>>|\?\?|&&|\|\|)?=(?![=>]))/u.test(after)) {
            return failClosed();
          }
          if (/^\s*(?:\.[A-Za-z_$][A-Za-z0-9_$]*|\[[^\]]+\])+\s*(?:\+\+|--|(?:[+\-*/%&|^]|<<|>>|>>>|\?\?|&&|\|\|)?=(?![=>]))/u.test(after)) {
            // MoonBit mutable Ref cells (`{ val: ... }` / `new _M0TPB3Ref...`) are sound to slice
            // as long as every reader/writer transitively includes all writers of that Ref cell.
            if (refCellVarNames.has(name) && /^\s*\.\s*val\s*=(?![=>])/u.test(after)) {
              let writers = refCellWriters.get(name);
              if (!writers) {
                writers = new Set();
                refCellWriters.set(name, writers);
              }
              writers.add(d.name);
              continue;
            }
            return failClosed();
          }
          if (uint8VarNames.has(name) && /^\s*\.\s*(?:set|fill|copyWithin|reverse|sort)\s*\(/u.test(after)) {
            return failClosed();
          }
        }
      }
    }

    const alphaRenameable = (d) => d.kind === "function" || d.kind === "function-var" || d.kind === "var";

    function getDeclTokens(d) {
      if (d.tokens !== null) return d.tokens;
      const chunks = [];
      const idRe = /(?<![A-Za-z0-9_$])[A-Za-z_$][A-Za-z0-9_$]*(?![A-Za-z0-9_$])/gu;
      let last = 0;
      let m;
      while ((m = idRe.exec(d.stripped)) !== null) {
        const name = m[0];
        if (!decls.has(name)) continue;
        if (m.index > 0 && d.stripped[m.index - 1] === ".") continue;
        if (d.isInitBlock && d.blockLocals.has(name)) continue;
        if (m.index > last) chunks.push(d.text.slice(last, m.index));
        chunks.push({ ref: name });
        last = m.index + name.length;
      }
      if (last < d.text.length) chunks.push(d.text.slice(last));
      d.tokens = chunks;
      return chunks;
    }

    function canonicalizeSubgraph(rootNames) {
      const idMap = new Map();
      const queue = [];
      const visited = new Set();
      let nextId = 0;

      const register = (name) => {
        if (!visited.has(name)) {
          visited.add(name);
          const d = decls.get(name);
          if (d && alphaRenameable(d)) {
            idMap.set(name, `$D${nextId}`);
            nextId += 1;
          }
          queue.push(name);
        }
        return idMap.get(name) ?? name;
      };

      for (const root of rootNames) register(root);

      const hasher = createHash("sha256");
      for (let qi = 0; qi < queue.length; qi += 1) {
        if (qi > 0) hasher.update("\n---\n");
        const sym = queue[qi];
        const d = decls.get(sym);
        if (!d) return null;
        const canonSym = idMap.get(sym) ?? sym;
        hasher.update(canonSym);
        hasher.update(":");
        const tokens = getDeclTokens(d);
        for (const tok of tokens) {
          if (typeof tok === "string") hasher.update(tok);
          else hasher.update(register(tok.ref));
        }
        const writers = refCellWriters.get(sym);
        if (writers) {
          for (const writerName of writers) register(writerName);
        }
        if (d.protoTag !== undefined) {
          hasher.update(`\n#tag:${d.protoTag}`);
        }
      }
      return hasher.digest("hex");
    }

    let moduleInitDigest = null;
    const getModuleInitDigest = () => {
      if (moduleInitDigest !== null) return moduleInitDigest;
      const eagerRoots = [];
      for (const d of decls.values()) {
        if (d.eagerInit) eagerRoots.push(d.name);
      }
      moduleInitDigest = eagerRoots.length > 0 ? (canonicalizeSubgraph(eagerRoots) ?? "invalid") : "none";
      return moduleInitDigest;
    };

    const symbolHashCache = new Map();

    function hashExport(exportedName) {
      if (symbolHashCache.has(exportedName)) return symbolHashCache.get(exportedName);
      const rootInternal = exportsMap.get(exportedName);
      if (!rootInternal) return null;
      const bodyDigest = canonicalizeSubgraph([rootInternal]);
      if (!bodyDigest) return null;
      const initDigest = getModuleInitDigest();
      const digest = hash("sha256", `export:${exportedName}\ninit:${initDigest}\nbody:${bodyDigest}`);
      symbolHashCache.set(exportedName, digest);
      return digest;
    }

    return { exportsMap, hashExport, hasExportedType: createExportedTypeChecker(absFile) };
  }

  function createExportedTypeChecker(absFile) {
    let exportedTypeNames = null;
    return (typeName) => {
      if (exportedTypeNames === null) {
        exportedTypeNames = new Set();
        const dtsPath = absFile.replace(/\.m?js$/u, ".d.ts");
        try {
          const dtsSource = readFileSync(dtsPath, "utf8");
          for (const tm of dtsSource.matchAll(/\bexport\s+(?:type|interface)\s+([A-Za-z_$][A-Za-z0-9_$]*)\b/gu)) {
            exportedTypeNames.add(tm[1]);
          }
        } catch {
          // No sibling .d.ts; leave empty so unknown properties fail closed.
        }
      }
      return exportedTypeNames.has(typeName);
    };
  }

  function analyzePureGeneratedModule(absFile) {
    if (pureGeneratedCache.has(absFile)) return pureGeneratedCache.get(absFile);
    if (!/\.(?:m?js)$/u.test(absFile)) {
      pureGeneratedCache.set(absFile, null);
      return null;
    }
    ensurePureGeneratedDiskCache();
    const rel = relPosix(absFile);
    const diskEntry = pureGeneratedDiskEntries?.get(rel);
    if (diskEntry) {
      const currentFileHash = hashFile(absFile);
      if (currentFileHash === diskEntry.fileHash && diskEntry.sliceable) {
        const exportsSet = new Set(diskEntry.exportNames);
        const exportHashes = diskEntry.exportHashes;
        let hydrated = null;
        let hydratedAttempted = false;
        const hasExportedType = createExportedTypeChecker(absFile);
        const info = {
          exportsMap: exportsSet,
          hasExportedType,
          hashExport(exportedName) {
            if (!exportsSet.has(exportedName)) return null;
            const hit = exportHashes[exportedName];
            if (typeof hit === "string" && hit.length === 64) return hit;
            if (!hydratedAttempted) {
              hydratedAttempted = true;
              const rawSource = readSourceUtf8(absFile);
              if (rawSource !== null) hydrated = parsePureGeneratedModuleLive(absFile, rawSource);
            }
            if (!hydrated) return null;
            const digest = hydrated.hashExport(exportedName);
            if (digest) {
              exportHashes[exportedName] = digest;
              if (pureGeneratedDiskUpdates) {
                pureGeneratedDiskUpdates.set(rel, {
                  fileHash: currentFileHash,
                  sliceable: true,
                  exportNames: diskEntry.exportNames,
                  exportHashes,
                });
                pureGeneratedCacheDirty = true;
              }
            }
            return digest;
          },
        };
        pureGeneratedCache.set(absFile, info);
        return info;
      }
    }

    const rawSource = readSourceUtf8(absFile);
    if (rawSource === null || !/\bexport\s*\{/u.test(rawSource)) {
      pureGeneratedCache.set(absFile, null);
      return null;
    }
    const live = parsePureGeneratedModuleLive(absFile, rawSource);
    if (!live) {
      pureGeneratedCache.set(absFile, null);
      return null;
    }
    if (pureGeneratedDiskUpdates) {
      const currentFileHash = hashFile(absFile);
      const exportNames = [...live.exportsMap.keys()];
      const exportHashes = Object.create(null);
      const recordEntry = () => {
        pureGeneratedDiskUpdates.set(rel, {
          fileHash: currentFileHash,
          sliceable: true,
          exportNames,
          exportHashes,
        });
        pureGeneratedCacheDirty = true;
      };
      recordEntry();
      const origHashExport = live.hashExport;
      const wrapped = {
        exportsMap: live.exportsMap,
        hasExportedType: live.hasExportedType,
        hashExport(exportedName) {
          const digest = origHashExport(exportedName);
          if (digest && exportHashes[exportedName] !== digest) {
            exportHashes[exportedName] = digest;
            recordEntry();
          }
          return digest;
        },
      };
      pureGeneratedCache.set(absFile, wrapped);
      return wrapped;
    }
    pureGeneratedCache.set(absFile, live);
    return live;
  }

  function analyzeFile(absFile) {
    const cached = fileAnalysisCache.get(absFile);
    if (cached) return cached;
    const source = readSourceUtf8(absFile);
    if (source === null) {
      const empty = {
        relativeImports: [],
        symbolImports: [],
        subpathImports: [],
        workspaceImports: [],
        workspaceManifests: [],
        repoAssetFiles: [],
        repoAssetDirs: [],
        repoAssetDirsNoTest: [],
        repoAssetDocsCorpus: false,
        unresolvedRelative: true,
        dynamicImport: false,
        opaqueIo: false,
        pureTmpdirTest: false,
        cliOnlyRepoAssets: false,
        refsRepoRoot: false,
        fullHub: false,
        postgres: false,
        migrationDirRef: false,
        wholeRepoScan: false,
      };
      fileAnalysisCache.set(absFile, empty);
      return empty;
    }
    const { commentStripped, stripped } = stripJsBoth(source);
    const relativeImports = new Set();
    const symbolImportsMap = new Map();
    const subpathImports = new Set();
    const workspaceImports = new Set();
    const workspaceManifests = new Set();
    const repoAssetFiles = new Set();
    const repoAssetDirs = new Set();
    const repoAssetDirsNoTest = new Set();
    let repoAssetDocsCorpus = false;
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
      if (resolved.subpathImport) subpathImports.add(resolved.subpathImport);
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
      if (namedSymbols !== null && namedSymbols.length > 0) {
        const pureGen = analyzePureGeneratedModule(resolved.target);
        if (pureGen && namedSymbols.every((sym) => pureGen.exportsMap.has(sym))) {
          let symSet = symbolImportsMap.get(resolved.target);
          if (!symSet) {
            symSet = new Set();
            symbolImportsMap.set(resolved.target, symSet);
          }
          for (const sym of namedSymbols) symSet.add(sym);
          return;
        }
      }
      relativeImports.add(resolved.target);
    };

    const addNamedClauseTarget = (spec, namedClause) => {
      const resolved = resolveSpecifier(absFile, spec);
      if (!namedClause) {
        addTarget(resolved, null);
        return;
      }
      const namedSymbols = parseNamedList(namedClause);
      // `import { type Foo } from "./mod"` erases completely at emit time;
      // preserve side-effect `import {} from "./mod"` (empty braces).
      if (namedSymbols.length === 0 && namedClause.slice(1, -1).trim().length > 0) return;
      addTarget(resolved, namedSymbols);
    };

    const isTypeScript = /\.(?:[cm]?tsx?)$/u.test(absFile);
    let codeOnlyStripped = null;
    const extractStaticNamespaceSymbols = (starClause, matchStart, matchEnd, resolved) => {
      const aliasMatch = /^\*\s+as\s+([A-Za-z_$][A-Za-z0-9_$]*)$/u.exec(starClause.trim());
      if (!aliasMatch || resolved.kind !== "file") return null;
      const barrel = analyzeBarrel(resolved.target);
      const validBarrel = barrel && !barrel.hasUnresolvedExport ? barrel : null;
      const pureGen = validBarrel ? null : analyzePureGeneratedModule(resolved.target);
      if (!validBarrel && !pureGen) return null;
      if (codeOnlyStripped === null) {
        // Mask preserved module-specifier string literals (e.g. `"#mbt/..."`, `"@xmatrix/core-mbt"`)
        // so namespace aliases like `mbt` do not falsely match inside import path strings.
        codeOnlyStripped = stripped.replace(/(["'])(?:\\.|(?!\1)[^\\\n])*\1/gu, (m) => " ".repeat(m.length));
      }
      const alias = aliasMatch[1];
      const escapedAlias = alias.replace(/\$/gu, "\\$");
      const aliasRe = new RegExp(`(?<![A-Za-z0-9_$.])${escapedAlias}(?![A-Za-z0-9_$])`, "gu");
      const memberSymbols = new Set();
      let am;
      while ((am = aliasRe.exec(codeOnlyStripped)) !== null) {
        if (am.index >= matchStart && am.index < matchEnd) continue;
        // Skip object literal property keys (`{ mbt: value }`), not ternary (`cond ? mbt : x`).
        const after = codeOnlyStripped.slice(am.index + alias.length);
        const before = codeOnlyStripped.slice(Math.max(0, am.index - 24), am.index);
        if (/^\s*:(?!:)/u.test(after) && /[{,]\s*$/u.test(before)) continue;
        // Fail closed on shadowing declarations (`const mbt = ...`).
        if (/(?:^|[^.\w$])(?:const|let|var|function|class)\s+$/u.test(before)) return null;
        const propMatch = /^\s*\.\s*([A-Za-z_$][A-Za-z0-9_$]*)/u.exec(after);
        if (!propMatch) return null;
        const prop = propMatch[1];
        if (validBarrel) {
          if (!validBarrel.symbolToTargets.has(prop)) return null;
        } else if (!pureGen.exportsMap.has(prop)) {
          const afterProp = after.slice(propMatch[0].length);
          if (
            isTypeScript
            && pureGen.hasExportedType?.(prop)
            && !/^\s*[(.[]/u.test(afterProp)
          ) {
            continue;
          }
          return null;
        }
        memberSymbols.add(prop);
      }
      return memberSymbols.size > 0 ? [...memberSymbols] : null;
    };

    ESM_IMPORT_RE.lastIndex = 0;
    let match;
    while ((match = ESM_IMPORT_RE.exec(stripped)) !== null) {
      const [, typeOnly, starClause, namedOnly, defaultOrMixed, spec] = match;
      if (typeOnly) continue;
      if (starClause && !namedOnly && !defaultOrMixed) {
        const resolved = resolveSpecifier(absFile, spec);
        const nsSymbols = extractStaticNamespaceSymbols(starClause, match.index, match.index + match[0].length, resolved);
        addTarget(resolved, nsSymbols);
        continue;
      }
      addNamedClauseTarget(spec, namedOnly && !starClause && !defaultOrMixed ? namedOnly : null);
    }

    ESM_EXPORT_FROM_RE.lastIndex = 0;
    while ((match = ESM_EXPORT_FROM_RE.exec(stripped)) !== null) {
      const [, typeOnly, starClause, namedClause, spec] = match;
      if (typeOnly) continue;
      addNamedClauseTarget(spec, namedClause && !starClause ? namedClause : null);
    }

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

    const resolveExistingFileInRepo = (absTarget) => {
      const resolved = path.resolve(absTarget);
      if (!resolved.startsWith(`${rootDir}${path.sep}`)) return null;
      const rel = relPosix(resolved);
      if (rel.split("/").includes("node_modules")) return null;
      return getPathKind(resolved) === "file" ? resolved : null;
    };

    const resolveExistingDirInRepo = (absTarget) => {
      const resolved = path.resolve(absTarget);
      if (resolved !== rootDir && !resolved.startsWith(`${rootDir}${path.sep}`)) return null;
      if (resolved === rootDir) return null;
      const rel = relPosix(resolved);
      if (rel.split("/").includes("node_modules")) return null;
      return getPathKind(resolved) === "dir" ? resolved : null;
    };

    const buildStaticPathEnv = () => {
      const pathEnv = new Map([
        ["__dirname", path.dirname(absFile)],
        ["__filename", absFile],
      ]);
      if ([...relativeImports].some((t) => relPosix(t) === SCRIPT_TEST_FIXTURE_REL) && /\brootDir\b/u.test(stripped)) {
        pathEnv.set("rootDir", rootDir);
      }
      const urlDirVars = new Set();
      const stringArrayEnv = new Map();
      const assignments = extractConstAssignments(commentStripped);

      const evalExpr = (rawExpr, depth = 0) => {
        if (!rawExpr || depth > 8) return null;
        const expr = unwrapParens(rawExpr);
        if (!expr) return null;
        if (expr === "import.meta.url" || expr === "import.meta.filename") return absFile;
        if (expr === "import.meta.dirname") return path.dirname(absFile);
        if (/^[A-Za-z_$][A-Za-z0-9_$]*$/u.test(expr)) {
          return pathEnv.get(expr) ?? null;
        }
        const tplMatch = /^`\$\{([A-Za-z_$][A-Za-z0-9_$]*)\}([^`$]+)`$/u.exec(expr);
        if (tplMatch) {
          const base = pathEnv.get(tplMatch[1]);
          if (!base || tplMatch[2].includes("\\")) return null;
          return path.resolve(base, tplMatch[2].replace(/^\/+/u, ""));
        }
        const addMatch = /^([A-Za-z_$][A-Za-z0-9_$]*)\s*\+\s*(["'][^"']+["'])$/u.exec(expr);
        if (addMatch) {
          const base = pathEnv.get(addMatch[1]);
          const suffix = parsePureStringLiteral(addMatch[2]);
          if (!base || suffix === null) return null;
          return path.resolve(base, suffix.replace(/^\/+/u, ""));
        }
        const callMatch = /^(?:new\s+URL|(?:(?:[A-Za-z_$][A-Za-z0-9_$]*|require\s*\(\s*["'](?:node:)?(?:path|url)["']\s*\))\s*\.\s*)?(?:join|resolve|dirname|fileURLToPath)|require\s*\.\s*resolve)\s*\(/u.exec(expr);
        if (!callMatch) return null;
        const openIdx = callMatch[0].length - 1;
        const closeIdx = findMatchingDelim(expr, openIdx, "(", ")");
        if (closeIdx !== expr.length - 1) return null;
        const inner = expr.slice(openIdx + 1, closeIdx);
        const args = splitTopLevelArgs(inner);
        const calleeHead = callMatch[0].slice(0, -1).trim();

        if (/^new\s+URL$/u.test(calleeHead)) {
          if (args.length !== 2) return null;
          const lit = parsePureStringLiteral(args[0]);
          if (lit === null || lit.startsWith("/") || /^[a-zA-Z][a-zA-Z0-9+.-]*:/u.test(lit)) return null;
          const clean = lit.split("?")[0].split("#")[0];
          const baseArg = unwrapParens(args[1]);
          let baseDir = null;
          if (baseArg === "import.meta.url") {
            baseDir = path.dirname(absFile);
          } else {
            const baseVal = evalExpr(baseArg, depth + 1);
            if (!baseVal) return null;
            if (urlDirVars.has(baseArg) || resolveExistingDirInRepo(baseVal)) {
              baseDir = baseVal;
            } else {
              baseDir = path.dirname(baseVal);
            }
          }
          return path.resolve(baseDir, clean);
        }
        if (/require\s*\.\s*resolve$/u.test(calleeHead)) {
          if (args.length !== 1) return null;
          const lit = parsePureStringLiteral(args[0]);
          if (lit === null || (!lit.startsWith("./") && !lit.startsWith("../"))) return null;
          return resolveRelativeImport(absFile, lit);
        }
        if (calleeHead.endsWith("fileURLToPath")) {
          return args.length === 1 ? evalExpr(args[0], depth + 1) : null;
        }
        if (calleeHead.endsWith("dirname")) {
          if (args.length !== 1) return null;
          const target = evalExpr(args[0], depth + 1);
          return target ? path.dirname(target) : null;
        }
        if (/(?:^|\.)(?:join|resolve)$/u.test(calleeHead)) {
          if (args.length < 2) return null;
          const base = evalExpr(args[0], depth + 1);
          if (!base) return null;
          const segs = [];
          for (let k = 1; k < args.length; k += 1) {
            const lit = parsePureStringLiteral(args[k]);
            if (lit === null) return null;
            segs.push(lit);
          }
          return calleeHead.endsWith("resolve")
            ? path.resolve(base, ...segs)
            : path.resolve(path.join(base, ...segs));
        }
        return null;
      };

      for (const item of assignments) {
        const arr = parsePureStringArrayLiteral(item.expr);
        if (arr !== null) {
          stringArrayEnv.set(item.name, arr);
          continue;
        }
        // Support `const X = ["a", "b"].map((p) => \`prefix${p}suffix\`)`.
        const mapExpr = /^([\s\S]+?)\.\s*map\s*\(\s*\(?\s*([A-Za-z_$][A-Za-z0-9_$]*)\s*\)?\s*=>\s*`([^`$]*)\$\{([A-Za-z_$][A-Za-z0-9_$]*)\}([^`$]*)`\s*\)$/u.exec(unwrapParens(item.expr));
        if (mapExpr && mapExpr[2] === mapExpr[4]) {
          const baseArr = parsePureStringArrayLiteral(mapExpr[1]);
          if (baseArr !== null) {
            stringArrayEnv.set(item.name, baseArr.map((v) => `${mapExpr[3]}${v}${mapExpr[5]}`));
          }
        }
      }
      for (let pass = 0; pass < 4; pass += 1) {
        let changed = false;
        for (const item of assignments) {
          if (pathEnv.has(item.name)) continue;
          const val = evalExpr(item.expr);
          if (val) {
            pathEnv.set(item.name, val);
            if (/^new\s+URL\s*\(\s*["'][^"']*\/["']/u.test(unwrapParens(item.expr))) {
              urlDirVars.add(item.name);
            }
            changed = true;
          }
        }
        if (!changed) break;
      }
      return { pathEnv, urlDirVars, stringArrayEnv, assignments, evalExpr };
    };

    const verifyFixtureCallers = () => {
      const forEachTrackedCall = (callRe, onArgs, scanText = stripped) => {
        let m;
        while ((m = callRe.exec(scanText)) !== null) {
          if (isInsideImportOrRequireDestructure(commentStripped, m.index)) continue;
          const before = scanText.slice(Math.max(0, m.index - 24), m.index);
          if (/\bfunction\s*$/u.test(before)) continue;
          const openIdx = m.index + m[0].length - 1;
          const closeIdx = findMatchingDelim(commentStripped, openIdx, "(", ")");
          if (closeIdx === -1) return false;
          const args = splitTopLevelArgs(commentStripped.slice(openIdx + 1, closeIdx));
          if (!onArgs(args, m)) return false;
        }
        return true;
      };

      const importsShellFixture = [...relativeImports].some((t) => relPosix(t) === WORKSPACE_SHELL_FIXTURE_REL);
      if (importsShellFixture) {
        if (!forEachTrackedCall(/\b(loadWorkspaceShellModuleMap|loadWorkspaceShellSource)\s*\(/gu, (args, m) => {
          if (args.length > 0 && unwrapParens(args[0]) !== "__dirname") return false;
          if (m[1] === "loadWorkspaceShellSource" && args.length > 1) return false;
          if (args.length > 2) return false;
          if (args.length === 2) {
            const extraList = parsePureStringArrayLiteral(args[1]);
            if (extraList === null) return false;
            for (const extraRel of extraList) {
              const target = resolveExistingFileInRepo(path.resolve(path.dirname(absFile), extraRel));
              if (!target) return false;
              repoAssetFiles.add(target);
            }
          }
          return true;
        }, commentStripped)) return false;
      }

      const importsScanFixture = [...relativeImports].some((t) => relPosix(t) === SOURCE_SCAN_FIXTURE_REL);
      if (importsScanFixture) {
        if (/\bsourceFiles\b/u.test(stripped)) return false;
        const webSrcDir = path.join(rootDir, "apps/web/src");
        const dashDir = path.join(rootDir, "apps/web/src/components/dashboard");
        if (/\bwebSourceTree\b/u.test(commentStripped)) {
          const aliasMatch = /\bconst\s+([A-Za-z_$][A-Za-z0-9_$]*)\s*=\s*webSourceTree\s*\(\s*\)\s*\.\s*readRelative\b/u.exec(commentStripped);
          if (aliasMatch) {
            const aliasName = aliasMatch[1];
            const treeCalls = commentStripped.match(/\bwebSourceTree\s*\(/gu) ?? [];
            if (treeCalls.length !== 1) return false;
            const useRe = new RegExp(`\\b${aliasName}\\b`, "gu");
            let um;
            while ((um = useRe.exec(stripped)) !== null) {
              if (um.index >= aliasMatch.index && um.index <= aliasMatch.index + aliasMatch[0].length) continue;
              const prevChar = stripped[um.index - 1] ?? "";
              if (prevChar === ".") continue;
              const after = commentStripped.slice(um.index + aliasName.length, um.index + aliasName.length + 32);
              const openRel = /^\s*\(/u.exec(after);
              if (!openRel) return false;
              const openIdx = um.index + aliasName.length + openRel[0].length - 1;
              const closeIdx = findMatchingDelim(commentStripped, openIdx, "(", ")");
              if (closeIdx === -1) return false;
              const args = splitTopLevelArgs(commentStripped.slice(openIdx + 1, closeIdx));
              if (args.length !== 1) return false;
              const lit = parsePureStringLiteral(args[0]);
              if (lit === null) return false;
              const target = resolveExistingFileInRepo(path.resolve(webSrcDir, lit));
              if (!target) return false;
              repoAssetFiles.add(target);
            }
          } else {
            if (/\breadRelative\b/u.test(commentStripped)) return false;
            repoAssetDirsNoTest.add(webSrcDir);
          }
        }
        if (/\breadDashboardSource\b/u.test(commentStripped)) {
          const { stringArrayEnv } = buildStaticPathEnv();
          const useRe = /\breadDashboardSource\b/gu;
          let um;
          while ((um = useRe.exec(commentStripped)) !== null) {
            if (isInsideImportOrRequireDestructure(commentStripped, um.index)) continue;
            const after = commentStripped.slice(um.index + "readDashboardSource".length, um.index + "readDashboardSource".length + 32);
            const openRel = /^\s*\(/u.exec(after);
            if (!openRel) return false;
            const openIdx = um.index + "readDashboardSource".length + openRel[0].length - 1;
            const closeIdx = findMatchingDelim(commentStripped, openIdx, "(", ")");
            if (closeIdx === -1) return false;
            const args = splitTopLevelArgs(commentStripped.slice(openIdx + 1, closeIdx));
            if (args.length !== 1) return false;
            const lit = parsePureStringLiteral(args[0]);
            if (lit !== null) {
              const target = resolveExistingFileInRepo(path.resolve(dashDir, lit));
              if (!target) return false;
              repoAssetFiles.add(target);
              continue;
            }
            const ident = unwrapParens(args[0]);
            if (!/^[A-Za-z_$][A-Za-z0-9_$]*$/u.test(ident)) return false;
            const before = commentStripped.slice(Math.max(0, um.index - 600), um.index);
            const forOfMatch = new RegExp(`for\\s*\\(\\s*const\\s+${ident}\\s+of\\s+([A-Za-z_$][A-Za-z0-9_$]*)\\s*\\)[^{]*\\{[^}]*$`, "u").exec(before);
            const mapMatch = new RegExp(`(\\[[^\\]]*\\])\\s*\\.\\s*map\\s*\\(\\s*\\(?\\s*${ident}\\s*\\)?\\s*=>\\s*$`, "u").exec(before);
            let list = null;
            if (forOfMatch) list = stringArrayEnv.get(forOfMatch[1]) ?? null;
            else if (mapMatch) list = parsePureStringArrayLiteral(mapMatch[1]);
            if (!list || list.length === 0) return false;
            for (const item of list) {
              const target = resolveExistingFileInRepo(path.resolve(dashDir, item));
              if (!target) return false;
              repoAssetFiles.add(target);
            }
          }
        }
      }

      const resolveForOfStringList = (ident, callIdx, stringArrayEnv) => {
        const before = commentStripped.slice(Math.max(0, callIdx - 600), callIdx);
        const forVar = new RegExp(`for\\s*\\(\\s*const\\s+${ident}\\s+of\\s+([A-Za-z_$][A-Za-z0-9_$]*)\\s*\\)`, "u").exec(before);
        if (forVar) return stringArrayEnv.get(forVar[1]) ?? null;
        const forLit = new RegExp(`for\\s*\\(\\s*const\\s+${ident}\\s+of\\s*(\\[[^\\]]*\\])\\s*\\)`, "u").exec(before);
        return forLit ? parsePureStringArrayLiteral(forLit[1]) : null;
      };

      const verifyStaticModuleLoader = (loaderRel, callRe, { exactOneArg, allowStringLiteral }) => {
        if (relFile === loaderRel || ![...relativeImports].some((t) => relPosix(t) === loaderRel)) return true;
        const { evalExpr } = buildStaticPathEnv();
        return forEachTrackedCall(callRe, (args) => {
          if (exactOneArg ? args.length !== 1 : args.length === 0) return false;
          const lit = allowStringLiteral ? parsePureStringLiteral(args[0]) : null;
          const targetVal = lit !== null ? path.resolve(path.dirname(absFile), lit) : evalExpr(args[0]);
          const existing = targetVal ? resolveExistingFileInRepo(targetVal) : null;
          if (!existing) return false;
          relativeImports.add(existing);
          return true;
        });
      };

      if (!verifyStaticModuleLoader(PROTOCOL_TS_LOADER_REL, /\bloadTypescriptModule\s*\(/gu, { exactOneArg: true, allowStringLiteral: false })) {
        return false;
      }
      if (!verifyStaticModuleLoader(HUB_CJS_LOADER_REL, /\b(?:compileCommonJsSourceModule|loadCommonJsSourceModule)\s*\(/gu, { exactOneArg: false, allowStringLiteral: true })) {
        return false;
      }

      const importsDbMigrate = [...relativeImports].some((t) => relPosix(t) === DB_MIGRATE_SCRIPT_REL);
      if (importsDbMigrate && relFile !== DB_MIGRATE_SCRIPT_REL) {
        const { pathEnv } = buildStaticPathEnv();
        if (!forEachTrackedCall(/\bloadMigrationManifest\s*\(/gu, (args) => {
          if (args.length === 0) return true;
          if (args.length > 1) return false;
          const arg0 = unwrapParens(args[0]);
          const rootIdent = /^[A-Za-z_$][A-Za-z0-9_$]*/u.exec(arg0)?.[0] ?? "";
          return Boolean(
            rootIdent
            && rootIdent !== "process"
            && rootIdent !== "__dirname"
            && rootIdent !== "__filename"
            && !pathEnv.has(rootIdent)
            && !/import\.meta\.url/u.test(arg0),
          );
        })) return false;
      }

      const importsReleaseCommitFixture = [...relativeImports].some((t) => relPosix(t) === RELEASE_COMMIT_FIXTURE_REL);
      if (importsReleaseCommitFixture && relFile !== RELEASE_COMMIT_FIXTURE_REL) {
        const { stringArrayEnv } = buildStaticPathEnv();
        if (!forEachTrackedCall(/\bfixtureRepository\s*\(/gu, (args) => {
          if (args.length === 0) return true;
          if (args.length !== 1) return false;
          const arg0 = unwrapParens(args[0]);
          const objMatch = /^\{\s*scripts(?:\s*:\s*([\s\S]+?))?\s*,?\s*\}$/u.exec(arg0);
          if (!objMatch) return false;
          const scriptsExpr = objMatch[1] ? unwrapParens(objMatch[1]) : "scripts";
          const list = parsePureStringArrayLiteral(scriptsExpr)
            ?? (/^[A-Za-z_$][A-Za-z0-9_$]*$/u.test(scriptsExpr) ? stringArrayEnv.get(scriptsExpr) : null);
          if (!list) return false;
          for (const rel of list) {
            const target = resolveExistingFileInRepo(path.resolve(rootDir, rel));
            if (!target) return false;
            if (/\.(?:[cm]?[jt]sx?)$/u.test(target)) relativeImports.add(target);
            else repoAssetFiles.add(target);
          }
          return true;
        })) return false;
      }

      const importsScriptFixture = [...relativeImports].some((t) => relPosix(t) === SCRIPT_TEST_FIXTURE_REL);
      if (importsScriptFixture && relFile !== SCRIPT_TEST_FIXTURE_REL && /\breadRepoFile\b/u.test(stripped)) {
        const { stringArrayEnv } = buildStaticPathEnv();
        const helperSpans = [];
        const trackedFns = new Set(["readRepoFile"]);
        const aliasRe = /\b(?:const|let|var)\s+([A-Za-z_$][A-Za-z0-9_$]*)\s*=\s*readRepoFile\b(?!\s*\()/gu;
        let am;
        while ((am = aliasRe.exec(stripped)) !== null) {
          trackedFns.add(am[1]);
          helperSpans.push([am.index, am.index + am[0].length]);
        }
        const wrapperRe = /\bconst\s+([A-Za-z_$][A-Za-z0-9_$]*)\s*=\s*\(\s*([A-Za-z_$][A-Za-z0-9_$]*)\s*\)\s*=>\s*(?:[A-Za-z_$][A-Za-z0-9_$.]*\s*\(\s*)?readRepoFile\s*\(\s*([A-Za-z_$][A-Za-z0-9_$]*)\s*\)\s*\)?/gu;
        let wm;
        while ((wm = wrapperRe.exec(stripped)) !== null) {
          if (wm[2] !== wm[3]) continue;
          trackedFns.add(wm[1]);
          helperSpans.push([wm.index, wm.index + wm[0].length]);
        }
        const inSpan = (idx) => helperSpans.some(([s, e]) => idx >= s && idx < e);
        const resolveStaticRepoRel = (lit) => {
          const target = resolveExistingFileInRepo(path.resolve(rootDir, lit));
          if (!target) return false;
          if (/\.(?:[cm]?[jt]sx?)$/u.test(target)) relativeImports.add(target);
          else repoAssetFiles.add(target);
          return true;
        };
        for (const fnName of trackedFns) {
          const useRe = new RegExp(`\\b${fnName}\\b`, "gu");
          let um;
          while ((um = useRe.exec(stripped)) !== null) {
            if (inSpan(um.index) || isInsideImportOrRequireDestructure(commentStripped, um.index)) continue;
            if ((stripped[um.index - 1] ?? "") === ".") continue;
            const args = extractCallArgsAfter(commentStripped, um.index + fnName.length);
            if (!args || args.length !== 1) return false;
            const lit = parsePureStringLiteral(args[0]);
            if (lit !== null) {
              if (!resolveStaticRepoRel(lit)) return false;
              continue;
            }
            const rawArg = unwrapParens(args[0]);
            const tpl = /^`([^`$]*)\$\{([A-Za-z_$][A-Za-z0-9_$]*)\}([^`$]*)`$/u.exec(rawArg);
            const ident = tpl ? tpl[2] : (/^[A-Za-z_$][A-Za-z0-9_$]*$/u.test(rawArg) ? rawArg : null);
            const list = ident ? resolveForOfStringList(ident, um.index, stringArrayEnv) : null;
            if (!list || list.length === 0) return false;
            for (const item of list) {
              const relTarget = tpl ? `${tpl[1]}${item}${tpl[3]}` : item;
              if (!resolveStaticRepoRel(relTarget)) return false;
            }
          }
        }
      }
      return true;
    };

    const resolveStaticOpaqueIo = () => {
      const countNonImportFsCalls = () => {
        const re = /\b(?:readFileSync|readdirSync|readFile|readdir|existsSync|statSync|lstatSync|globSync|evalTypeScriptModule|loadTypeScriptModule)\b/gu;
        let count = 0;
        let m;
        while ((m = re.exec(stripped)) !== null) {
          if (isInsideImportOrRequireDestructure(commentStripped, m.index)) continue;
          const before = stripped.slice(Math.max(0, m.index - 24), m.index);
          if (/\bfunction\s*$/u.test(before)) continue;
          count += 1;
        }
        return count;
      };

      if (relFile === WORKSPACE_SHELL_FIXTURE_REL) {
        const { assignments } = buildStaticPathEnv();
        const reqDecl = assignments.find((a) => a.name === "REQUIRED_SHELL_MODULES");
        const requiredList = reqDecl ? parsePureStringArrayLiteral(reqDecl.expr) : null;
        if (!requiredList || requiredList.length === 0) return false;
        const fsMatches = commentStripped.match(/\b(?:readFileSync|readdirSync|readFile|existsSync|statSync|lstatSync|globSync|evalTypeScriptModule|loadTypeScriptModule)\b/gu) ?? [];
        if (fsMatches.length !== 2) return false;
        if (!commentStripped.includes("fs.existsSync(full)") || !commentStripped.includes("fs.readFileSync(full, \"utf8\")")) {
          return false;
        }
        for (const name of requiredList) {
          const target = resolveExistingFileInRepo(path.resolve(path.dirname(absFile), name));
          if (!target) return false;
          repoAssetFiles.add(target);
        }
        return true;
      }

      if (relFile === SOURCE_SCAN_FIXTURE_REL) {
        const fsMatches = commentStripped.match(/\b(?:readFileSync|readdirSync|readFile|existsSync|statSync|lstatSync|globSync|evalTypeScriptModule|loadTypeScriptModule)\b/gu) ?? [];
        return fsMatches.length === 3 && !DYNAMIC_REQUIRE_RE.test(stripped);
      }

      if (relFile === PROTOCOL_DOC_CORPUS_REL) {
        if (
          countNonImportFsCalls() === 3
          && commentStripped.includes('new URL("../../../docs/", import.meta.url)')
          && commentStripped.includes('name === "releases"')
          && commentStripped.includes("readdirSync(dir)")
          && commentStripped.includes("statSync(entry)")
          && commentStripped.includes('readFileSync(file, "utf8")')
        ) {
          repoAssetDirs.delete(path.join(rootDir, "docs"));
          repoAssetDocsCorpus = true;
          return true;
        }
        return false;
      }

      if (relFile === PROTOCOL_TS_LOADER_REL) {
        return (
          countNonImportFsCalls() === 3
          && commentStripped.includes("existsSync(distPath)")
          && commentStripped.includes('readFile(sourceUrl, "utf8")')
          && commentStripped.includes('readFile(new URL(specifier, sourceUrl), "utf8")')
          && !DYNAMIC_REQUIRE_RE.test(stripped)
        );
      }

      if (relFile === HUB_CJS_LOADER_REL) {
        return (
          countNonImportFsCalls() === 1
          && commentStripped.includes('readFile(sourcefile, "utf8")')
          && !DYNAMIC_REQUIRE_RE.test(stripped)
        );
      }

      if (relFile === HUB_TEST_RESOURCES_REL) {
        return (
          countNonImportFsCalls() === 5
          && commentStripped.includes('"/sys/fs/cgroup/memory.max"')
          && commentStripped.includes('readFileSync("/proc/stat", "utf8")')
          && commentStripped.includes('readFileSync("/proc/pressure/cpu", "utf8")')
          && commentStripped.includes('readFileSync("/proc/meminfo", "utf8")')
          && commentStripped.includes("readdirSync(directory)")
          && !DYNAMIC_REQUIRE_RE.test(stripped)
        );
      }

      if (relFile === HUB_E2E_UTILS_REL) {
        return (
          countNonImportFsCalls() === 2
          && commentStripped.includes("existsSync(process.env.XMATRIX_HUB_PREBUNDLED_DEFAULT_ENTRY)")
          && commentStripped.includes("existsSync(process.env.XMATRIX_HUB_PREBUNDLED_DEFAULT_CONFIG)")
          && WORKERD_OR_FULL_HUB_RE.test(source)
          && !DYNAMIC_REQUIRE_RE.test(stripped)
        );
      }

      if (relFile === DB_MIGRATE_SCRIPT_REL || relFile === DB_POSTGRES_MIGRATION_FIXTURE_REL) {
        const verified = relFile === DB_MIGRATE_SCRIPT_REL
          ? (
              countNonImportFsCalls() === 2
              && commentStripped.includes("readdir(directory)")
              && commentStripped.includes('readFile(resolve(directory, name), "utf8")')
              && (
                POSTGRES_HARNESS_RE.test(source)
                || PG_DRIVER_IMPORT_RE.test(commentStripped)
                || MIGRATION_DIR_REF_RE.test(source)
              )
            )
          : (
              countNonImportFsCalls() === 1
              && commentStripped.includes("MIGRATION_FILE_RE = /^[A-Za-z0-9_.-]+\\.sql$/u")
              && commentStripped.includes('!MIGRATION_FILE_RE.test(filename) || filename.includes("..")')
              && commentStripped.includes('readFile(new URL(`../migrations/${filename}`, import.meta.url), "utf8")')
            );
        if (!verified || DYNAMIC_REQUIRE_RE.test(stripped)) return false;
        repoAssetDirs.add(path.join(rootDir, "packages/db/migrations"));
        return true;
      }

      if (relFile === DB_DINGTALK_CROSSDB_FIXTURE_REL) {
        return (
          countNonImportFsCalls() === 1
          && commentStripped.includes("serversFile=process.env.XMATRIX_DINGTALK_CROSSDB_SERVERS")
          && commentStripped.includes("readFile(serversFile,'utf8')")
          && !DYNAMIC_REQUIRE_RE.test(stripped)
        );
      }

      if (relFile === SCRIPT_TEST_FIXTURE_REL) {
        return (
          countNonImportFsCalls() === 3
          && commentStripped.includes('fs.readFileSync(path.join(rootDir, relative), "utf8")')
          && commentStripped.includes("fs.existsSync(callLog)")
          && commentStripped.includes('fs.readFileSync(callLog, "utf8")')
          && !DYNAMIC_REQUIRE_RE.test(stripped)
        );
      }

      if (relFile === RELEASE_COMMIT_FIXTURE_REL) {
        if (
          countNonImportFsCalls() !== 2
          || !commentStripped.includes("for (const file of [...versionedPaths, ...scripts])")
          || !commentStripped.includes('readFileSync(path.join(repoRoot, file), "utf8")')
          || !commentStripped.includes('readFileSync(target, "utf8")')
          || DYNAMIC_REQUIRE_RE.test(stripped)
        ) {
          return false;
        }
        // Resolve every entry of `versionedPaths` statically from `scripts/version.mjs`; fail closed on drift.
        const versionAbs = path.join(rootDir, "scripts/version.mjs");
        if (getPathKind(versionAbs) !== "file") return false;
        const versionStripped = stripJsComments(readFileSync(versionAbs, "utf8"));
        const vAssigns = extractConstAssignments(versionStripped);
        const strMap = new Map();
        const arrMap = new Map();
        for (const a of vAssigns) {
          const s = parsePureStringLiteral(a.expr);
          if (s !== null) strMap.set(a.name, s);
          const arr = parsePureStringArrayLiteral(a.expr);
          if (arr !== null) arrMap.set(a.name, arr);
        }
        const vpDecl = vAssigns.find((a) => a.name === "versionedPaths");
        if (!vpDecl) return false;
        const vpTrim = vpDecl.expr.trim();
        if (!vpTrim.startsWith("[") || !vpTrim.endsWith("]")) return false;
        if (findMatchingDelim(vpTrim, 0, "[", "]") !== vpTrim.length - 1) return false;
        const resolvedVersioned = [];
        for (const item of splitTopLevelArgs(vpTrim.slice(1, -1))) {
          if (item.startsWith("...")) {
            const arrName = item.slice(3).trim();
            const arr = arrMap.get(arrName);
            if (!arr) return false;
            resolvedVersioned.push(...arr);
          } else {
            const lit = parsePureStringLiteral(item) ?? strMap.get(item.trim()) ?? null;
            if (lit === null) return false;
            resolvedVersioned.push(lit);
          }
        }
        if (resolvedVersioned.length === 0) return false;
        for (const rel of resolvedVersioned) {
          const target = resolveExistingFileInRepo(path.resolve(rootDir, rel));
          if (!target) return false;
          repoAssetFiles.add(target);
        }
        return true;
      }

      if (relFile === TEST_TELEMETRY_RESOURCES_REL) {
        return (
          countNonImportFsCalls() === 5
          && commentStripped.includes("readdirSync(procRoot, { withFileTypes: true })")
          && commentStripped.includes('readFileSync(`${procRoot}/${entry.name}/stat`, "utf8")')
          && commentStripped.includes('readFileSync(`${procRoot}/${pid}/status`, "utf8")')
          && commentStripped.includes("readdirSync(`${procRoot}/${pid}/fd`)")
          && commentStripped.includes('for (const directory of ["/proc/self/fd", "/dev/fd"])')
          && commentStripped.includes("readdirSync(directory)")
          && !DYNAMIC_REQUIRE_RE.test(stripped)
        );
      }

      if (relFile === HUB_PRODUCTION_SECRETS_REL) {
        if (
          countNonImportFsCalls() !== 1
          || !commentStripped.includes("function loadProtocol(root, name)")
          || !commentStripped.includes("const dist = path.join(root, `packages/protocol/dist/${name}.js`);")
          || !commentStripped.includes("return nodeRequire(existsSync(dist) ? dist : path.join(root, `packages/protocol/src/${name}.ts`));")
          || DYNAMIC_REQUIRE_RE.test(stripped)
        ) {
          return false;
        }
        const callRe = /\bloadProtocol\s*\(/gu;
        let lm;
        let seenCalls = 0;
        while ((lm = callRe.exec(commentStripped)) !== null) {
          const before = commentStripped.slice(Math.max(0, lm.index - 16), lm.index);
          if (/\bfunction\s*$/u.test(before)) continue;
          const args = extractCallArgsAfter(commentStripped, lm.index + "loadProtocol".length);
          if (!args || args.length !== 2) return false;
          const nameLit = parsePureStringLiteral(args[1]);
          if (nameLit === null) return false;
          const target = resolveExistingFileInRepo(path.join(rootDir, "packages/protocol/src", `${nameLit}.ts`));
          if (!target) return false;
          relativeImports.add(target);
          seenCalls += 1;
        }
        return seenCalls > 0;
      }

      if (relFile === HTTPS_ENFORCEMENT_TEST_REL) {
        // `scripts/https-enforcement.test.mjs` mounts a static subset of Hub redirect,
        // Web worker runtime, and Web route helpers into an os.tmpdir() fixture.
        // Verify exact fs call inventory and add every copied JS/TS module to
        // `relativeImports` so transitive imports (`@xmatrix/protocol`, `#mbt/*`,
        // `apps/web/src/generated`) are hashed fail-closed.
        if (
          countNonImportFsCalls() !== 5
          || !commentStripped.includes('readFile(new URL("../packages/hub/src/https-redirect.ts", import.meta.url), "utf8")')
          || !commentStripped.includes('readFile(new URL("../apps/web/package.json", import.meta.url), "utf8")')
          || !commentStripped.includes('readFile(new URL("../version.json", import.meta.url))')
          || !commentStripped.includes('existsSync(new URL("../packages/protocol/dist/hub-transport.js", import.meta.url))')
          || !commentStripped.includes('readFile(new URL(`../apps/web/${file}`, import.meta.url))')
          || !commentStripped.includes('for (const file of ["app-shell-route.ts", "xmatrix-proxy-routes.ts", "xmatrix-proxy-handlers.ts"])')
          || !commentStripped.includes('cp(fileURLToPath(new URL(`../apps/web/src/lib/${file}`, import.meta.url))')
          || !commentStripped.includes('cp(fileURLToPath(new URL("../apps/web/worker", import.meta.url))')
          || DYNAMIC_REQUIRE_RE.test(stripped)
        ) {
          return false;
        }
        const cpCalls = commentStripped.match(/\bcp\s*\(/gu) ?? [];
        if (cpCalls.length !== 2) return false;
        const { stringArrayEnv } = buildStaticPathEnv();
        const workerModules = stringArrayEnv.get("workerModules");
        if (!workerModules || workerModules.length === 0) return false;
        // `URL_TEMPLATE_PREFIX_RE` matches `new URL(\`../apps/web/${file}\`, ...)` and sweeps
        // the entire `apps/web/` directory (pulling in unrelated configs like `vite.config.mjs`).
        // Replace that broad sweep with the exact statically verified files and `apps/web/worker/`.
        const webDirAbs = path.join(rootDir, "apps/web");
        repoAssetDirs.delete(webDirAbs);
        for (const existing of relativeImports) {
          if (path.dirname(existing) === webDirAbs) relativeImports.delete(existing);
        }
        const staticModules = [
          "packages/hub/src/https-redirect.ts",
          "packages/protocol/src/hub-transport.ts",
          "apps/web/src/lib/app-shell-route.ts",
          "apps/web/src/lib/xmatrix-proxy-routes.ts",
          "apps/web/src/lib/xmatrix-proxy-handlers.ts",
          ...workerModules.map((name) => `apps/web/${name}`),
        ];
        for (const rel of staticModules) {
          const target = resolveExistingFileInRepo(path.join(rootDir, rel));
          if (!target) return false;
          relativeImports.add(target);
        }
        for (const rel of ["apps/web/package.json", "version.json"]) {
          const target = resolveExistingFileInRepo(path.join(rootDir, rel));
          if (!target) return false;
          repoAssetFiles.add(target);
        }
        const workerDir = resolveExistingDirInRepo(path.join(rootDir, "apps/web/worker"));
        if (!workerDir) return false;
        repoAssetDirsNoTest.add(workerDir);
        const walkWorkerModules = (dir) => {
          for (const entry of readdirSync(dir, { withFileTypes: true })) {
            if (IGNORED_DIRS.has(entry.name)) continue;
            if (/\.test\.|\.spec\.|\.e2e\./u.test(entry.name)) continue;
            const full = path.join(dir, entry.name);
            if (entry.isDirectory()) walkWorkerModules(full);
            else if (entry.isFile() && /\.(?:[cm]?[jt]s)$/u.test(entry.name)) {
              relativeImports.add(full);
            }
          }
        };
        walkWorkerModules(workerDir);
        return true;
      }

      if (relFile === UNIDIRECTIONAL_IFC_REDTEAM_TEST_REL) {
        // Fail closed when live mobile browsers are required (runner browser binary state).
        if (env.XMATRIX_REQUIRE_MOBILE_BROWSERS) return false;
        if (
          countNonImportFsCalls() !== 10
          || !commentStripped.includes("function loadTsModule(relPath)")
          || !commentStripped.includes('const src = fs.readFileSync(abs, "utf8");')
          || !commentStripped.includes('if (fs.existsSync(`${base}.ts`)) return loadTsModule(path.relative(rootDir, `${base}.ts`));')
          || !commentStripped.includes('if (fs.existsSync(`${base}.tsx`)) return loadTsModule(path.relative(rootDir, `${base}.tsx`));')
          || !commentStripped.includes('if (fs.existsSync(base)) return webRequire(base);')
          || !commentStripped.includes("cachedPlaywrightProbe = exe && fs.existsSync(exe) ? pw : null;")
          || !commentStripped.includes("if (!fs.existsSync(pw[engine].executablePath()) && !process.env.XMATRIX_REQUIRE_MOBILE_BROWSERS)")
          || !commentStripped.includes("readFile: (fileName) => files.get(fileName),")
        ) {
          return false;
        }
        // Verify exact `require(...)` inventory (only lockfile-pinned tools, core-mbt, and protocol).
        const reqCalls = [];
        const reqRe = /\brequire\s*\(/gu;
        let rm2;
        while ((rm2 = reqRe.exec(stripped)) !== null) {
          const prev = stripped.slice(Math.max(0, rm2.index - 12), rm2.index);
          if (/(?:create|local|web|const\s+)$/u.test(prev) || stripped[rm2.index - 1] === ".") continue;
          const args = extractCallArgsAfter(commentStripped, rm2.index + "require".length);
          if (!args || args.length !== 1) return false;
          reqCalls.push(unwrapParens(args[0]));
        }
        const expectedReqs = new Set([
          'path.join(rootDir, "node_modules/typescript")',
          'path.join(rootDir, "packages/core-mbt/dist/index.js")',
          'path.join(rootDir, "packages/protocol/dist/index.js")',
          'path.join(rootDir, "apps/web/node_modules/@playwright/test")',
          'path.join(rootDir, "node_modules/.pnpm/node_modules/esbuild")',
        ]);
        if (reqCalls.length === 0 || !reqCalls.every((arg) => expectedReqs.has(arg))) {
          return false;
        }
        workspaceManifests.add("@xmatrix/web");
        for (const wsPkg of ["@xmatrix/core-mbt", "@xmatrix/protocol"]) {
          const entry = workspaceExportMap.get(wsPkg);
          if (entry?.target) relativeImports.add(entry.target);
          else workspaceImports.add(wsPkg);
        }
        // Track every static `loadTsModule("...")` target as a relative JS/TS import
        // (transitively walking `@/`, relative, `#mbt/*`, and workspace imports).
        const loadCallRe = /\bloadTsModule\s*\(/gu;
        let lm;
        let loadedCount = 0;
        while ((lm = loadCallRe.exec(commentStripped)) !== null) {
          const before = commentStripped.slice(Math.max(0, lm.index - 16), lm.index);
          if (/\bfunction\s*$/u.test(before)) continue;
          const args = extractCallArgsAfter(commentStripped, lm.index + "loadTsModule".length);
          if (!args || args.length !== 1) return false;
          const arg0 = unwrapParens(args[0]);
          if (arg0 === 'path.relative(rootDir, `${base}.ts`)' || arg0 === 'path.relative(rootDir, `${base}.tsx`)') {
            continue;
          }
          const lit = parsePureStringLiteral(arg0);
          if (lit === null) return false;
          const target = resolveExistingFileInRepo(path.join(rootDir, lit));
          if (!target) return false;
          relativeImports.add(target);
          loadedCount += 1;
        }
        if (loadedCount === 0) return false;
        // Verify the remaining static `fs.readFileSync(...)` calls outside `loadTsModule`.
        const { evalExpr } = buildStaticPathEnv();
        const rfRe = /\breadFileSync\s*\(/gu;
        let rfm;
        let extraReads = 0;
        while ((rfm = rfRe.exec(commentStripped)) !== null) {
          const args = extractCallArgsAfter(commentStripped, rfm.index + "readFileSync".length);
          if (!args || args.length === 0) return false;
          const arg0 = unwrapParens(args[0]);
          if (arg0 === "abs") continue;
          const targetVal = evalExpr(arg0);
          const existing = targetVal ? resolveExistingFileInRepo(targetVal) : null;
          if (!existing) return false;
          repoAssetFiles.add(existing);
          extraReads += 1;
        }
        return extraReads === 2;
      }

      if (/\bevalTypeScriptModule\b/u.test(stripped)) return false;

      const { pathEnv, urlDirVars, stringArrayEnv, evalExpr } = buildStaticPathEnv();
      const tracksEvaluatedTs = /\b(?:transpileTypeScript|new\s+Function|vm\s*\.)\b/u.test(stripped);
      const recordStaticFile = (target, asModule = false) => {
        if (asModule || (tracksEvaluatedTs && /\.(?:[cm]?[jt]sx?)$/u.test(target))) {
          relativeImports.add(target);
        } else {
          repoAssetFiles.add(target);
        }
      };

      // Recognize simple top-level single-statement reader helpers:
      //   const read = (rel) => fs.readFileSync(path.join(BASE, rel), "utf8");
      //   const read = (...parts) => fs.readFileSync(path.join(BASE, ...parts), "utf8");
      //   const read = (file) => [parse(]readFileSync(new URL(`prefix${file}`, import.meta.url), "utf8")[)];
      const helperSpans = [];
      const localFiles = [];
      const localModules = [];
      const localDirs = [];
      const scannedDirVars = new Set();

      const registerStaticReaderHelper = (fnName, declStart, declEnd, allowMultiArgs, resolveLits) => {
        const useRe = new RegExp(`\\b${fnName}\\b`, "gu");
        let um;
        const helperTargets = [];
        while ((um = useRe.exec(stripped)) !== null) {
          if (um.index >= declStart && um.index < declEnd) continue;
          if ((stripped[um.index - 1] ?? "") === ".") continue;
          const args = extractCallArgsAfter(commentStripped, um.index + fnName.length);
          if (!args || args.length === 0 || (!allowMultiArgs && args.length !== 1)) return;
          const lits = [];
          for (const arg of args) {
            const lit = parsePureStringLiteral(arg);
            if (lit === null) return;
            lits.push(lit);
          }
          const existing = resolveExistingFileInRepo(resolveLits(lits));
          if (!existing) return;
          helperTargets.push(existing);
        }
        if (helperTargets.length > 0) {
          helperSpans.push([declStart, declEnd]);
          for (const t of helperTargets) localFiles.push(t);
        }
      };

      const helperRe = /\bconst\s+([A-Za-z_$][A-Za-z0-9_$]*)\s*=\s*\(\s*(\.\.\.)?([A-Za-z_$][A-Za-z0-9_$]*)\s*\)\s*=>\s*(?:fs\s*\.\s*)?readFileSync\s*\(\s*(?:path\s*\.\s*)?(join|resolve)\s*\(\s*([A-Za-z_$][A-Za-z0-9_$]*)\s*,\s*(\.\.\.)?([A-Za-z_$][A-Za-z0-9_$]*)\s*\)(?:\s*,\s*["'][^"']+["'])?\s*\)/gu;
      let hm;
      while ((hm = helperRe.exec(commentStripped)) !== null) {
        const [, fnName, rest1, param1, joinKind, baseVar, rest2, param2] = hm;
        if (param1 !== param2 || Boolean(rest1) !== Boolean(rest2)) continue;
        const basePath = pathEnv.get(baseVar);
        if (!basePath) continue;
        registerStaticReaderHelper(fnName, hm.index, hm.index + hm[0].length, Boolean(rest1), (lits) =>
          joinKind === "resolve" ? path.resolve(basePath, ...lits) : path.resolve(path.join(basePath, ...lits)));
      }

      const urlHelperRe = /\bconst\s+([A-Za-z_$][A-Za-z0-9_$]*)\s*=\s*\(\s*([A-Za-z_$][A-Za-z0-9_$]*)\s*\)\s*=>\s*(?:[A-Za-z_$][A-Za-z0-9_$.]*\s*\(\s*)?(?:fs\s*\.\s*)?readFileSync\s*\(\s*new\s+URL\s*\(\s*`([^`$]*)\$\{([A-Za-z_$][A-Za-z0-9_$]*)\}([^`$]*)`\s*,\s*import\.meta\.url\s*\)(?:\s*,\s*["'][^"']+["'])?\s*\)\s*\)?/gu;
      let uhm;
      while ((uhm = urlHelperRe.exec(commentStripped)) !== null) {
        const [, fnName, param1, prefix, param2, suffix] = uhm;
        if (param1 !== param2) continue;
        registerStaticReaderHelper(fnName, uhm.index, uhm.index + uhm[0].length, false, ([lit]) =>
          path.resolve(path.dirname(absFile), `${prefix}${lit}${suffix}`));
      }

      const urlBaseHelperRe = /\bconst\s+([A-Za-z_$][A-Za-z0-9_$]*)\s*=\s*\(\s*([A-Za-z_$][A-Za-z0-9_$]*)\s*\)\s*=>\s*(?:[A-Za-z_$][A-Za-z0-9_$.]*\s*\(\s*)?(?:fs\s*\.\s*)?readFileSync\s*\(\s*new\s+URL\s*\(\s*([A-Za-z_$][A-Za-z0-9_$]*)\s*,\s*([A-Za-z_$][A-Za-z0-9_$]*)\s*\)(?:\s*,\s*["'][^"']+["'])?\s*\)\s*\)?/gu;
      let ubm;
      while ((ubm = urlBaseHelperRe.exec(commentStripped)) !== null) {
        const [, fnName, param1, param2, baseVar] = ubm;
        if (param1 !== param2) continue;
        const basePath = pathEnv.get(baseVar);
        if (!basePath) continue;
        const baseDir = (urlDirVars.has(baseVar) || resolveExistingDirInRepo(basePath))
          ? basePath
          : path.dirname(basePath);
        registerStaticReaderHelper(fnName, ubm.index, ubm.index + ubm[0].length, false, ([lit]) =>
          path.resolve(baseDir, lit));
      }

      const inHelperSpan = (idx) => helperSpans.some(([s, e]) => idx >= s && idx < e);

      // Pure os.tmpdir() fixture tests (and tests combining static repo reads with
      // mkdtemp/withTempDir/fixtureRepository temp paths): every fs.* call must EITHER
      // resolve to a static repo file/dir (hashed in repoAssetFiles/repoAssetDirs) OR
      // inspect a local temp path not rooted in pathEnv / process / __dirname / __filename.
      const hasTmpdirCreation =
        /\bmkdtemp(?:Sync)?\s*\(\s*(?:path\s*\.\s*)?join\s*\(\s*(?:os\s*\.\s*)?tmpdir\s*\(\s*\)/u.test(commentStripped)
        || /\bwithTempDir\s*\(/u.test(stripped)
        || (/\bfixtureRepository\s*\(/u.test(stripped) && [...relativeImports].some((t) => relPosix(t) === RELEASE_COMMIT_FIXTURE_REL));

      // Helper to expand a `for (const v of STATIC_ARRAY)` or `[...].map((v) => ...)` binding
      // for a single loop variable inside `new URL(\`prefix${v}suffix\`, import.meta.url)` or `path.join(BASE, ..., v)`.
      const resolveStaticLoopValues = (varName, callIdx) => {
        const before = commentStripped.slice(Math.max(0, callIdx - 1200), callIdx);
        const forVar = new RegExp(`for\\s*\\(\\s*const\\s+${varName}\\s+of\\s+([A-Za-z_$][A-Za-z0-9_$]*)\\s*\\)`, "gu");
        let lastFor = null;
        let m;
        while ((m = forVar.exec(before)) !== null) lastFor = m;
        if (lastFor && stringArrayEnv.has(lastFor[1])) return stringArrayEnv.get(lastFor[1]);
        const forLit = new RegExp(`for\\s*\\(\\s*const\\s+${varName}\\s+of\\s*(\\[[^\\]]*\\])\\s*\\)`, "gu");
        let lastLit = null;
        while ((m = forLit.exec(before)) !== null) lastLit = m;
        if (lastLit) return parsePureStringArrayLiteral(lastLit[1]);
        const mapLit = new RegExp(`(\\[[^\\]]*\\])\\s*\\.\\s*map\\s*\\(\\s*\\(?\\s*${varName}\\s*\\)?\\s*=>\\s*(?:(?:fs|fsp)\\s*\\.\\s*)?$`, "u").exec(before);
        if (mapLit) return parsePureStringArrayLiteral(mapLit[1]);
        return null;
      };

      const expandStaticLoopPaths = (rawArg, callIdx) => {
        const arg = unwrapParens(rawArg);
        // Pattern 1: new URL(`prefix${v}suffix`, import.meta.url) or new URL(v, import.meta.url | BASE)
        const urlTpl = /^new\s+URL\s*\(\s*`([^`$]*)\$\{([A-Za-z_$][A-Za-z0-9_$]*)\}([^`$]*)`\s*,\s*import\.meta\.url\s*\)$/u.exec(arg);
        if (urlTpl) {
          const vals = resolveStaticLoopValues(urlTpl[2], callIdx);
          if (!vals || vals.length === 0) return null;
          return vals.map((v) => path.resolve(path.dirname(absFile), `${urlTpl[1]}${v}${urlTpl[3]}`));
        }
        const urlDirect = /^new\s+URL\s*\(\s*([A-Za-z_$][A-Za-z0-9_$]*)\s*,\s*(import\.meta\.url|[A-Za-z_$][A-Za-z0-9_$]*)\s*\)$/u.exec(arg);
        if (urlDirect) {
          const vals = resolveStaticLoopValues(urlDirect[1], callIdx);
          if (!vals || vals.length === 0) return null;
          const baseDir = urlDirect[2] === "import.meta.url"
            ? path.dirname(absFile)
            : (() => {
                const bv = pathEnv.get(urlDirect[2]);
                if (!bv) return null;
                return (urlDirVars.has(urlDirect[2]) || resolveExistingDirInRepo(bv)) ? bv : path.dirname(bv);
              })();
          if (!baseDir) return null;
          return vals.map((v) => path.resolve(baseDir, v));
        }
        // Pattern 2: path.join(BASE, "lit"..., loopVar)
        const joinCall = /^(?:path\s*\.\s*)?(join|resolve)\s*\(([\s\S]*)\)$/u.exec(arg);
        if (joinCall) {
          const jArgs = splitTopLevelArgs(joinCall[2]);
          if (jArgs.length >= 2) {
            const base = evalExpr(jArgs[0]);
            const last = unwrapParens(jArgs[jArgs.length - 1]);
            if (base && /^[A-Za-z_$][A-Za-z0-9_$]*$/u.test(last) && !pathEnv.has(last)) {
              const midLits = [];
              let ok = true;
              for (let k = 1; k < jArgs.length - 1; k += 1) {
                const lit = parsePureStringLiteral(jArgs[k]);
                if (lit === null) {
                  ok = false;
                  break;
                }
                midLits.push(lit);
              }
              if (ok) {
                const vals = resolveStaticLoopValues(last, callIdx);
                if (vals && vals.length > 0) {
                  return vals.map((v) => joinCall[1] === "resolve"
                    ? path.resolve(base, ...midLits, v)
                    : path.resolve(path.join(base, ...midLits, v)));
                }
              }
            }
          }
        }
        return null;
      };

      if (
        /\.test\./u.test(relFile)
        && hasTmpdirCreation
        && !/\bloadTypeScriptModule\b/u.test(stripped)
        && !DYNAMIC_REQUIRE_RE.test(stripped)
      ) {
        let allTmpOrStatic = true;
        let hasStaticRepoTarget = false;
        const tmpLocalFiles = [];
        const tmpLocalDirs = [];
        // Track any static repo files bound in pathEnv (e.g. spawned .sh/.mjs scripts).
        for (const [varName, boundPath] of pathEnv.entries()) {
          if (varName === "__dirname" || varName === "__filename") continue;
          if (boundPath === rootDir || boundPath === path.dirname(absFile)) continue;
          if (relativeImports.has(boundPath)) continue;
          const existingFile = resolveExistingFileInRepo(boundPath);
          if (existingFile) {
            tmpLocalFiles.push(existingFile);
            hasStaticRepoTarget = true;
            continue;
          }
          const existingDir = resolveExistingDirInRepo(boundPath);
          if (existingDir) {
            // Only keep going if the dir binding is never used with unresolved fs calls (checked below).
            hasStaticRepoTarget = true;
            continue;
          }
          allTmpOrStatic = false;
          break;
        }
        if (allTmpOrStatic) {
          const isSafeTempExpr = (cand) => {
            const trimmed = unwrapParens(cand);
            if (!/^[A-Za-z_$][A-Za-z0-9_$]*(?:\.[A-Za-z_$][A-Za-z0-9_$]*)*$/u.test(trimmed)) return false;
            const rootIdent = trimmed.split(".")[0];
            if (
              rootIdent === "process"
              || rootIdent === "globalThis"
              || rootIdent === "global"
              || rootIdent === "__dirname"
              || rootIdent === "__filename"
              || pathEnv.has(rootIdent)
              || pathEnv.has(trimmed)
            ) {
              return false;
            }
            return true;
          };
          const isSafeTempPathArg = (rawArg) => {
            const firstArg = unwrapParens(rawArg);
            if (isSafeTempExpr(firstArg)) return true;
            const tplMatch = /^`\$\{([A-Za-z_$][A-Za-z0-9_$.]*)\}(?:[^`$]|\$\{[A-Za-z_$][A-Za-z0-9_$.]*\})*`$/u.exec(firstArg);
            if (tplMatch && isSafeTempExpr(tplMatch[1])) return true;
            const joinMatch = /^(?:path\s*\.\s*)?(?:join|resolve)\s*\(([\s\S]*)\)$/u.exec(firstArg);
            if (joinMatch) {
              const jArgs = splitTopLevelArgs(joinMatch[1]);
              if (jArgs.length >= 2) {
                const base = unwrapParens(jArgs[0]);
                const isSafeTempPart = (rawPart) => {
                  const u = unwrapParens(rawPart);
                  if (parsePureStringLiteral(u) !== null || isSafeTempExpr(u) || /^`[^`]*`$/u.test(u)) return true;
                  const spreadSplit = /^\.\.\.\s*(`[^`]*`|[A-Za-z_$][A-Za-z0-9_$.]*)\s*\.\s*split\s*\(\s*["'][^"']+["']\s*\)$/u.exec(u);
                  if (spreadSplit) {
                    return spreadSplit[1].startsWith("`") || isSafeTempExpr(spreadSplit[1]);
                  }
                  return false;
                };
                if (isSafeTempExpr(base) && jArgs.slice(1).every(isSafeTempPart)) {
                  return true;
                }
              }
            }
            return false;
          };

          const fsCallRe = /\b(readFileSync|readdirSync|readFile|readdir|existsSync|statSync|lstatSync|globSync)\b/gu;
          let fm;
          while ((fm = fsCallRe.exec(stripped)) !== null) {
            if (inHelperSpan(fm.index) || isInsideImportOrRequireDestructure(commentStripped, fm.index)) continue;
            const kind = fm[1];
            if ((kind === "readFile" || kind === "readdir") && !HAS_FS_IMPORT_RE.test(stripped)) continue;
            const before = stripped.slice(Math.max(0, fm.index - 24), fm.index);
            if (/\bfunction\s*$/u.test(before)) continue;
            const args = extractCallArgsAfter(commentStripped, fm.index + kind.length);
            if (!args) {
              if (kind === "readFile" || kind === "readdir") continue;
              allTmpOrStatic = false;
              break;
            }
            if (args.length === 0) {
              allTmpOrStatic = false;
              break;
            }
            const firstArg = unwrapParens(args[0]);
            // Case 1: statically resolved repo file or dir.
            const targetVal = evalExpr(firstArg);
            if (targetVal) {
              if (kind === "readdirSync" || kind === "readdir") {
                const existingDir = resolveExistingDirInRepo(targetVal);
                if (!existingDir) {
                  allTmpOrStatic = false;
                  break;
                }
                tmpLocalDirs.push(existingDir);
                hasStaticRepoTarget = true;
                continue;
              }
              const existingFile = resolveExistingFileInRepo(targetVal);
              if (existingFile) {
                tmpLocalFiles.push(existingFile);
                hasStaticRepoTarget = true;
                continue;
              }
              allTmpOrStatic = false;
              break;
            }
            // Case 2: static loop over repo files/dirs.
            const expanded = expandStaticLoopPaths(firstArg, fm.index);
            if (expanded && expanded.length > 0) {
              if (kind === "readdirSync" || kind === "readdir") {
                if (expanded.every((d) => resolveExistingDirInRepo(d))) {
                  for (const d of expanded) tmpLocalDirs.push(resolveExistingDirInRepo(d));
                  hasStaticRepoTarget = true;
                  continue;
                }
              } else if (expanded.every((f) => resolveExistingFileInRepo(f))) {
                for (const f of expanded) tmpLocalFiles.push(resolveExistingFileInRepo(f));
                hasStaticRepoTarget = true;
                continue;
              }
            }
            // Case 3: pure temp-dir path (strictly not rooted in pathEnv / process / __dirname),
            // or pinned runtime binary (`process.execPath`, already bound via `node:${process.versions.node}`),
            // or constant system tool existence probe (`existsSync("/bin/bash")`).
            if (
              isSafeTempPathArg(firstArg)
              || (kind === "readFileSync" && firstArg === "process.execPath")
              || (kind === "existsSync" && firstArg === '"/bin/bash"')
            ) {
              continue;
            }
            allTmpOrStatic = false;
            break;
          }
        }
        if (allTmpOrStatic) {
          for (const f of localFiles) recordStaticFile(f, false);
          for (const f of tmpLocalFiles) recordStaticFile(f, false);
          for (const d of tmpLocalDirs) repoAssetDirs.add(d);
          return { ok: true, pureTmpdirTest: !hasStaticRepoTarget && localFiles.length === 0 };
        }
      }

      // Fail closed on statSync/lstatSync/existsSync/globSync outside pure-tmpdir tests.
      if (/\b(?:existsSync|statSync|lstatSync|globSync)\b/u.test(stripped)) return false;

      // Pass 1: verify every readdirSync / readdir call resolves to a static repo directory.
      const readdirRe = /\b(readdirSync|readdir)\b/gu;
      let rm;
      while ((rm = readdirRe.exec(commentStripped)) !== null) {
        if (isInsideImportOrRequireDestructure(commentStripped, rm.index)) continue;
        if (rm[1] === "readdir" && !HAS_FS_IMPORT_RE.test(stripped)) continue;
        const args = extractCallArgsAfter(commentStripped, rm.index + rm[0].length);
        if (!args || args.length === 0) return false;
        const dirArg = unwrapParens(args[0]);
        const dirVal = evalExpr(dirArg);
        const existingDir = dirVal ? resolveExistingDirInRepo(dirVal) : null;
        if (existingDir) {
          localDirs.push(existingDir);
          if (/^[A-Za-z_$][A-Za-z0-9_$]*$/u.test(dirArg)) scannedDirVars.add(dirArg);
          continue;
        }
        // Check if `dirArg` was bound to a template `new URL(\`...${loopVar}...\`, import.meta.url)` inside a static loop.
        const loopDirExpr = /^[A-Za-z_$][A-Za-z0-9_$]*$/u.test(dirArg)
          ? commentStripped.slice(Math.max(0, rm.index - 240), rm.index).match(new RegExp(`\\bconst\\s+${dirArg}\\s*=\\s*([^;\\n]+)`, "u"))?.[1]
          : dirArg;
        const expandedDirs = loopDirExpr ? expandStaticLoopPaths(loopDirExpr, rm.index) : null;
        if (expandedDirs && expandedDirs.length > 0 && expandedDirs.every((d) => resolveExistingDirInRepo(d))) {
          for (const d of expandedDirs) localDirs.push(resolveExistingDirInRepo(d));
          if (/^[A-Za-z_$][A-Za-z0-9_$]*$/u.test(dirArg)) scannedDirVars.add(dirArg);
          continue;
        }
        return false;
      }

      // Pass 2: verify every readFileSync / readFile / loadTypeScriptModule call.
      const readCallRe = /\b(readFileSync|readFile|loadTypeScriptModule)\b/gu;
      let cm;
      while ((cm = readCallRe.exec(commentStripped)) !== null) {
        if (inHelperSpan(cm.index) || isInsideImportOrRequireDestructure(commentStripped, cm.index)) continue;
        const kind = cm[1];
        if (kind === "readFile" && !HAS_FS_IMPORT_RE.test(stripped)) continue;
        const before = commentStripped.slice(Math.max(0, cm.index - 24), cm.index);
        if (/\bfunction\s*$/u.test(before)) continue;
        const args = extractCallArgsAfter(commentStripped, cm.index + kind.length);
        if (!args) {
          if (kind === "readFile") continue;
          return false;
        }
        if (args.length === 0) return false;
        const arg0 = unwrapParens(args[0]);
        if (kind === "readFileSync" && arg0 === "0") continue;
        const targetVal = evalExpr(arg0);
        if (targetVal) {
          const existing = resolveExistingFileInRepo(targetVal);
          if (!existing) return false;
          if (kind === "loadTypeScriptModule") localModules.push(existing);
          else localFiles.push(existing);
          continue;
        }
        const expandedFiles = expandStaticLoopPaths(arg0, cm.index);
        if (expandedFiles && expandedFiles.length > 0 && expandedFiles.every((f) => resolveExistingFileInRepo(f))) {
          for (const f of expandedFiles) {
            const existing = resolveExistingFileInRepo(f);
            if (kind === "loadTypeScriptModule") localModules.push(existing);
            else localFiles.push(existing);
          }
          continue;
        }
        // Allow reads anchored inside an already-hashed scanned directory (e.g. path.join(src, file) or new URL(file, root)).
        if (kind !== "loadTypeScriptModule" && scannedDirVars.size > 0) {
          const joinDirMatch = /^(?:path\s*\.\s*)?(?:join|resolve)\s*\(\s*([A-Za-z_$][A-Za-z0-9_$]*)\s*,\s*[A-Za-z_$][A-Za-z0-9_$]*\s*\)$/u.exec(arg0);
          const urlDirMatch = /^new\s+URL\s*\(\s*[A-Za-z_$][A-Za-z0-9_$]*\s*,\s*([A-Za-z_$][A-Za-z0-9_$]*)\s*\)$/u.exec(arg0);
          const matchedVar = joinDirMatch?.[1] ?? urlDirMatch?.[1] ?? null;
          if (matchedVar && scannedDirVars.has(matchedVar)) continue;
        }
        return false;
      }

      // Pass 3: verify every dynamic require(...) resolves statically.
      const dynReqRe = /\brequire\s*\(/gu;
      let dm;
      while ((dm = dynReqRe.exec(commentStripped)) !== null) {
        const openIdx = dm.index + dm[0].length - 1;
        const closeIdx = findMatchingDelim(commentStripped, openIdx, "(", ")");
        if (closeIdx === -1) return false;
        const args = splitTopLevelArgs(commentStripped.slice(openIdx + 1, closeIdx));
        if (args.length !== 1) return false;
        if (parsePureStringLiteral(args[0]) !== null) continue;
        const targetVal = evalExpr(args[0]);
        const existing = targetVal ? resolveExistingFileInRepo(targetVal) : null;
        if (!existing) return false;
        localModules.push(existing);
      }

      for (const f of localFiles) recordStaticFile(f, false);
      for (const m of localModules) recordStaticFile(m, true);
      for (const d of localDirs) repoAssetDirs.add(d);
      return true;
    };

    const rawOpaque = hasRawOpaqueIo(stripped);
    let opaqueIo = false;
    let pureTmpdirTest = false;
    if (relFile !== "scripts/test-content-cache.mjs") {
      if (rawOpaque) {
        const res = resolveStaticOpaqueIo();
        if (res && typeof res === "object") {
          opaqueIo = !res.ok;
          pureTmpdirTest = Boolean(res.pureTmpdirTest);
        } else {
          opaqueIo = !res;
        }
      }
      if (!opaqueIo && !verifyFixtureCallers()) {
        opaqueIo = true;
      }
    }

    const hasTopLevelRepoRootBinding = () => {
      if (REPO_ROOT_IMPORT_RE.test(commentStripped) || /\bprocess\s*\.\s*cwd\s*\(/u.test(stripped)) {
        return true;
      }
      // Scan top-level statements (brace depth 0) so repo-root bindings
      // scoped strictly inside CLI entry points (`function main()` or
      // `if (process.argv[1] ...)`) do not taint pure library importers.
      let depth = 0;
      let topLevel = "";
      for (let i = 0; i < stripped.length; i += 1) {
        const ch = stripped[i];
        if (ch === "{") {
          depth += 1;
          topLevel += " ";
          continue;
        }
        if (ch === "}") {
          depth = Math.max(0, depth - 1);
          topLevel += " ";
          continue;
        }
        topLevel += depth === 0 ? ch : " ";
      }
      return REPO_ROOT_BINDING_RE.test(topLevel);
    };

    const isProductionSource = PRODUCTION_SRC_FILE_RE.test(relFile);
    const refsRepoRoot = (
      REPO_ROOT_BINDING_RE.test(commentStripped)
      || REPO_ROOT_IMPORT_RE.test(commentStripped)
      || /\bprocess\s*\.\s*cwd\s*\(/u.test(stripped)
    );
    const cliOnlyRepoAssets = (
      relFile.startsWith("scripts/")
      && (repoAssetDirs.size > 0 || repoAssetFiles.size > 0 || repoAssetDirsNoTest.size > 0 || repoAssetDocsCorpus)
      && !hasTopLevelRepoRootBinding()
    );

    const analysis = {
      relativeImports: [...relativeImports],
      symbolImports: [...symbolImportsMap.entries()].map(([target, syms]) => ({
        target,
        symbols: [...syms].sort(),
      })),
      subpathImports: [...subpathImports].sort(),
      workspaceImports: [...workspaceImports].sort(),
      workspaceManifests: [...workspaceManifests].sort(),
      repoAssetFiles: [...repoAssetFiles].sort(),
      repoAssetDirs: [...repoAssetDirs].sort(),
      repoAssetDirsNoTest: [...repoAssetDirsNoTest].sort(),
      repoAssetDocsCorpus,
      unresolvedRelative,
      dynamicImport: hasUnsafeDynamicImport(stripped, commentStripped, {
        allowVerifiedHubCjsLoader: relFile === HUB_CJS_LOADER_REL,
      }),
      opaqueIo,
      pureTmpdirTest,
      cliOnlyRepoAssets,
      refsRepoRoot,
      fullHub: WORKERD_OR_FULL_HUB_RE.test(source),
      postgres: POSTGRES_HARNESS_RE.test(source) || (!isProductionSource && PG_DRIVER_IMPORT_RE.test(commentStripped)),
      migrationDirRef: MIGRATION_DIR_REF_RE.test(source),
      wholeRepoScan: WHOLE_REPO_SCAN_RE.test(stripped) || GIT_LS_FILES_RE.test(commentStripped),
    };
    fileAnalysisCache.set(absFile, analysis);
    return analysis;
  }

  const lockfilePath = path.join(rootDir, "pnpm-lock.yaml");
  const globalLockHash = hashFile(lockfilePath);
  const hashLockfileForImporters = createLockfileHasher(lockfilePath, globalLockHash);
  const selfHash = hashFile(path.join(rootDir, "scripts/test-content-cache.mjs"));

  let postgresMigrationScriptsCache;
  function getPostgresMigrationScriptClosure() {
    if (postgresMigrationScriptsCache !== undefined) return postgresMigrationScriptsCache;
    const migrateAbs = path.join(rootDir, DB_MIGRATE_SCRIPT_REL);
    if (!existsSync(migrateAbs)) {
      postgresMigrationScriptsCache = null;
      return null;
    }
    const files = new Set();
    const stack = [migrateAbs];
    while (stack.length > 0) {
      const current = stack.pop();
      if (files.has(current)) continue;
      files.add(current);
      const analysis = analyzeFile(current);
      if (analysis.unresolvedRelative || analysis.dynamicImport) {
        postgresMigrationScriptsCache = null;
        return null;
      }
      for (const target of analysis.relativeImports) {
        if (!files.has(target)) stack.push(target);
      }
    }
    postgresMigrationScriptsCache = [...files];
    return postgresMigrationScriptsCache;
  }

  function computeTestInputHash(
    testRelPath,
    { extraFiles = [], forcePostgres = false, postgresDisabled = false, skipOpaqueIo = true, ignoreOpaqueFiles = [] } = {},
  ) {
    const absEntry = path.resolve(rootDir, testRelPath);
    const effectivePostgresDisabled = Boolean(
      postgresDisabled
      && !forcePostgres
      && !env.XMATRIX_TEST_POSTGRES_URL?.trim()
      && env.XMATRIX_REQUIRE_POSTGRES_TEST !== "true",
    );
    const ignoreOpaqueSet = skipOpaqueIo && ignoreOpaqueFiles.length > 0
      ? new Set(ignoreOpaqueFiles.map((file) => toPosix(file)))
      : null;
    const visited = new Set();
    const visitedSymbols = new Map();
    const queue = [absEntry];
    const workspacePkgs = new Set();
    const workspaceManifests = new Set();
    const subpathImports = new Set();
    const fallbackDirs = new Set();
    const repoAssetFiles = new Set();
    const repoAssetDirs = new Set();
    const repoAssetDirsNoTest = new Set();
    let needsDocsCorpus = false;
    let needsFullHub = testRelPath.endsWith(".e2e.mjs");
    let needsPostgres = forcePostgres;
    let needsRepoMeta = false;
    let entryIsPureTmpdir = false;
    let entryRefsRepoRoot = false;
    let entrySourceForUrlProbe = "";

    while (queue.length > 0) {
      const current = queue.pop();
      if (visited.has(current)) continue;
      visited.add(current);
      if (!/\.(?:[cm]?[jt]sx?)$/u.test(current)) continue;
      const ownerDir = owningPackageDir(current);
      const ownerMeta = ownerDir ? workspaceByDir.get(ownerDir) : null;
      if (ownerMeta) workspaceManifests.add(ownerMeta.name);
      const analysis = analyzeFile(current);
      if (current === absEntry) {
        if (analysis.pureTmpdirTest) entryIsPureTmpdir = true;
        if (analysis.refsRepoRoot) entryRefsRepoRoot = true;
        entrySourceForUrlProbe = readSourceUtf8(current) ?? "";
      }
      const isIgnoredOpaque = Boolean(ignoreOpaqueSet?.has(relPosix(current)));
      if (analysis.wholeRepoScan && (current === absEntry || !isIgnoredOpaque)) {
        return null;
      }
      if (skipOpaqueIo && analysis.opaqueIo && !isIgnoredOpaque) {
        return null;
      }
      for (const relTarget of analysis.relativeImports) {
        if (!visited.has(relTarget)) queue.push(relTarget);
      }
      for (const symImp of analysis.symbolImports ?? []) {
        if (visited.has(symImp.target)) continue;
        const targetOwnerDir = owningPackageDir(symImp.target);
        const targetOwnerMeta = targetOwnerDir ? workspaceByDir.get(targetOwnerDir) : null;
        if (targetOwnerMeta) workspaceManifests.add(targetOwnerMeta.name);
        let symSet = visitedSymbols.get(symImp.target);
        if (!symSet) {
          symSet = new Set();
          visitedSymbols.set(symImp.target, symSet);
        }
        for (const sym of symImp.symbols) symSet.add(sym);
      }
      for (const pkg of analysis.workspaceImports) workspacePkgs.add(pkg);
      for (const pkg of analysis.workspaceManifests) workspaceManifests.add(pkg);
      for (const subImp of analysis.subpathImports ?? []) subpathImports.add(subImp);
      const entrySpawnsCurrentViaMetaUrl = Boolean(
        current !== absEntry
        && analysis.cliOnlyRepoAssets
        && entrySourceForUrlProbe
        && new RegExp(`new\\s+URL\\(\\s*["'][^"']*${path.basename(current).replace(/[.*+?^${}()|[\]\\]/gu, "\\$&")}["']\\s*,\\s*import\\.meta\\.url\\s*\\)`, "u").test(entrySourceForUrlProbe),
      );
      const skipIgnoredScriptAssets = Boolean(
        isIgnoredOpaque
        && (
          entryIsPureTmpdir
          || (analysis.cliOnlyRepoAssets && !entryRefsRepoRoot && !entrySpawnsCurrentViaMetaUrl)
        ),
      );
      if (!skipIgnoredScriptAssets) {
        for (const assetFile of analysis.repoAssetFiles) repoAssetFiles.add(assetFile);
        for (const assetDir of analysis.repoAssetDirs) repoAssetDirs.add(assetDir);
        for (const assetDir of analysis.repoAssetDirsNoTest) repoAssetDirsNoTest.add(assetDir);
        if (analysis.repoAssetDocsCorpus) needsDocsCorpus = true;
      }
      if (analysis.fullHub) needsFullHub = true;
      if (analysis.postgres && !effectivePostgresDisabled) needsPostgres = true;
      if (
        analysis.migrationDirRef
        && !((current === absEntry && analysis.pureTmpdirTest) || skipIgnoredScriptAssets)
      ) {
        repoAssetDirs.add(path.join(rootDir, "packages/db/migrations"));
      }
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
      `pg-mode:${effectivePostgresDisabled ? "disabled" : "enabled"}`,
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

    const sortedSymbolFiles = [...visitedSymbols.keys()]
      .filter((file) => !visited.has(file))
      .sort();
    for (const file of sortedSymbolFiles) {
      const pureGen = analyzePureGeneratedModule(file);
      if (!pureGen) {
        parts.push(filePart(file));
        continue;
      }
      const rel = relPosix(file);
      let allHashed = true;
      const symParts = [];
      for (const sym of [...visitedSymbols.get(file)].sort()) {
        const digest = pureGen.hashExport(sym);
        if (!digest) {
          allHashed = false;
          break;
        }
        symParts.push(`sym:${rel}#${sym}=${digest}`);
      }
      if (allHashed) {
        for (const sp of symParts) parts.push(sp);
      } else {
        parts.push(filePart(file));
      }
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
      // PostgreSQL setup runs `packages/db/scripts/migrate.mjs` out of process.
      // Track its transitive local import closure (failing closed to the whole
      // `packages/db/scripts` directory if `migrate.mjs` is missing or dynamic)
      // so edits to unrelated ops/analytics scripts do not invalidate every PG test.
      const migrationScripts = getPostgresMigrationScriptClosure();
      if (migrationScripts) {
        for (const scriptFile of migrationScripts) repoAssetFiles.add(scriptFile);
      } else {
        repoAssetDirs.add(path.join(rootDir, "packages/db/scripts"));
      }
      for (const input of ["run-auto-routing-repro.mjs", "setup-test-postgres.sh", "test-postgres-apt.conf", "test-postgres-tools.mjs"]) {
        repoAssetFiles.add(path.join(rootDir, "scripts", input));
      }
    }
    for (const assetFile of [...repoAssetFiles].sort()) {
      parts.push(`asset-file:${relPosix(assetFile)}=${hashFile(assetFile)}`);
    }
    for (const assetDir of [...repoAssetDirs].sort()) {
      parts.push(`asset-dir:${relPosix(assetDir)}=${hashDirectory(assetDir)}`);
    }
    for (const assetDir of [...repoAssetDirsNoTest].sort()) {
      parts.push(`asset-dir-notest:${relPosix(assetDir)}=${hashDirectory(assetDir, { excludeTests: true })}`);
    }
    if (needsDocsCorpus) {
      parts.push(`asset-dir-docs-corpus:docs=${hashDirectory(path.join(rootDir, "docs"), { excludeTopLevelDirs: ["releases"] })}`);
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

    const excludeExactImports = fallbackDirs.size === 0 && !needsRepoMeta && !needsFullHub;
    for (const pkg of [...workspaceManifests].sort()) {
      const meta = workspaceMap.get(pkg);
      if (meta) {
        parts.push(`pkg-manifest:${pkg}=${hashPackageManifest(meta.manifestPath, { excludeExactImports })}`);
      }
    }
    if (excludeExactImports) {
      for (const subImp of [...subpathImports].sort()) {
        parts.push(`pkg-import:${subImp}`);
      }
    }

    for (const pkg of [...workspacePkgs].sort()) {
      parts.push(`ws:${pkg}=${hashWorkspacePackage(pkg)}`);
    }

    return hash("sha256", parts.join("\n"));
  }

  return {
    computeTestInputHash,
    isPureGeneratedModuleSliceable: (relPath) => Boolean(analyzePureGeneratedModule(path.resolve(rootDir, relPath))),
    flushPureGeneratedCache() {
      if (pureGeneratedCacheDirty && pureGeneratedCacheFile && pureGeneratedSelfHash) {
        savePureGeneratedExportCache(pureGeneratedCacheFile, pureGeneratedSelfHash, pureGeneratedDiskUpdates);
        pureGeneratedCacheDirty = false;
      }
    },
  };
}

export function inspectPureGeneratedModules(rootDir, relPaths, { env = process.env } = {}) {
  const rawDir = env.XMATRIX_TEST_CONTENT_CACHE_DIR?.trim();
  const cacheEnabled = Boolean(
    rawDir
    && rawDir !== "off"
    && rawDir !== "0"
    && env.XMATRIX_TEST_CONTENT_CACHE !== "0"
    && env.XMATRIX_TEST_CONTENT_CACHE !== "false",
  );
  const pureGeneratedCacheFile = cacheEnabled
    ? path.join(expandHome(rawDir), PURE_GENERATED_CACHE_FILENAME)
    : null;
  const writeOnly = env.XMATRIX_TEST_CONTENT_CACHE_MODE === "write-only";
  const hasher = createTestHasher(rootDir, { env, pureGeneratedCacheFile, writeOnly });
  const results = Object.fromEntries(
    relPaths.map((relPath) => [toPosix(relPath), hasher.isPureGeneratedModuleSliceable(relPath)]),
  );
  hasher.flushPureGeneratedCache();
  return results;
}

/**
 * Pure content fingerprint of `.json` cache files currently inside `directory`
 * (ignoring atomic `.tmp` staging files). Returns `"empty"` when absent or
 * empty, or the SHA-256 hex digest of sorted `(filename, contentSha256)` pairs
 * so CI saves `test-pass-cache` only when entries were actually added/updated.
 */
export function testContentCacheFingerprint(directory) {
  const dir = directory ? expandHome(directory) : "";
  if (!dir || !existsSync(dir)) return "empty";
  const names = readdirSync(dir, { withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name.endsWith(".json"))
    .map((entry) => entry.name)
    .sort();
  if (names.length === 0) return "empty";
  const hasher = createHash("sha256");
  for (const name of names) {
    hasher.update(name).update("\0");
    hasher.update(readFileSync(path.join(dir, name))).update("\0");
  }
  return hasher.digest("hex");
}

/**
 * Reports whether `directory` changed relative to `beforeFingerprint`.
 * An empty directory is never dirty.
 */
export function isTestContentCacheDirty(directory, beforeFingerprint = "") {
  const prior = String(beforeFingerprint ?? "").trim();
  const current = testContentCacheFingerprint(directory);
  return {
    dirty: current !== "empty" && (!prior || current !== prior),
    before: prior,
    after: current,
  };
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
  postgresDisabled = false,
  skipOpaqueIo = true,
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
  const pureGeneratedCacheFile = path.join(path.dirname(cacheFile), PURE_GENERATED_CACHE_FILENAME);
  const hasher = createTestHasher(rootDir, { env, pureGeneratedCacheFile, writeOnly });
  const hashes = new Map();
  const cachedFiles = [];
  const uncachedFiles = [];
  const uncacheableFiles = [];
  for (const file of files) {
    const key = toPosix(file);
    const digest = hasher.computeTestInputHash(key, {
      extraFiles,
      forcePostgres,
      postgresDisabled,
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
  hasher.flushPureGeneratedCache();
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

runCliMain(import.meta.url, async () => {
  const argv = process.argv.slice(2);
  const cmd = argv[0];
  const dir = argumentValue(argv, "--dir") || path.join(os.homedir(), ".cache", "xmatrix", "test-pass-cache");
  const writeGithubOutput = argv.includes("--github-output") && Boolean(process.env.GITHUB_OUTPUT);
  const writeOutputs = (lines) => {
    if (writeGithubOutput) appendFileSync(process.env.GITHUB_OUTPUT, `${lines.join("\n")}\n`, "utf8");
  };
  if (cmd === "fingerprint") {
    const fp = testContentCacheFingerprint(dir);
    writeOutputs([`fingerprint=${fp}`]);
    console.log(fp);
    return;
  }
  if (cmd === "check-dirty") {
    const res = isTestContentCacheDirty(dir, argumentValue(argv, "--before") ?? "");
    writeOutputs([`dirty=${res.dirty}`, `fingerprint=${res.after}`]);
    console.log(`[test-pass-cache] dirty=${res.dirty} (${res.before.slice(0, 12) || "none"} -> ${res.after.slice(0, 12)})`);
    return;
  }
  throw new Error(
    "Usage: node scripts/test-content-cache.mjs <fingerprint|check-dirty --before <fp>> [--dir <path>] [--github-output]",
  );
});
