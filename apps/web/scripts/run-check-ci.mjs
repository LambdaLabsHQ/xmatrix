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
const CACHE_SCHEMA_VERSION = 6;
const ABI_CACHE_FORMAT = "abi-v2";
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
const IFC_PROTOCOL_DECL_DIR = "packages/protocol/dist";
const IFC_CORE_MBT_DECL_DIR = "packages/core-mbt/dist";
const WEB_PACKAGE_NON_CONFIG_KEYS = new Set(["imports", "scripts"]);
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

function isPlainObject(value) {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function canonicalizeJsonValue(value) {
  if (Array.isArray(value)) return value.map(canonicalizeJsonValue);
  if (!isPlainObject(value)) return value;
  const out = {};
  for (const key of Object.keys(value).sort()) {
    out[key] = canonicalizeJsonValue(value[key]);
  }
  return out;
}

function isPureGeneratedImportTarget(target) {
  if (typeof target === "string") {
    return target.startsWith("./src/generated/") && !target.split(/[\\/]/u).includes("..");
  }
  if (!isPlainObject(target)) return false;
  const values = Object.values(target);
  return values.length > 0 && values.every((val) => isPureGeneratedImportTarget(val));
}

function readWebPackageImports(webDir) {
  const pkgPath = path.join(webDir, "package.json");
  if (!existsSync(pkgPath)) return { ok: true, imports: {} };
  try {
    const parsed = JSON.parse(readFileSync(pkgPath, "utf8"));
    if (!isPlainObject(parsed)) return { ok: false, imports: null };
    if (parsed.imports === undefined) return { ok: true, imports: {} };
    if (!isPlainObject(parsed.imports)) return { ok: false, imports: null };
    return { ok: true, imports: parsed.imports };
  } catch {
    return { ok: false, imports: null };
  }
}

function hashWebPackageImportsExact(webDir) {
  const pkgPath = path.join(webDir, "package.json");
  if (!existsSync(pkgPath)) return "missing";
  const raw = readFileSync(pkgPath);
  try {
    const parsed = JSON.parse(raw.toString("utf8"));
    if (!isPlainObject(parsed)) return `raw:${sha256Text(raw)}`;
    if (parsed.imports === undefined) return "none";
    return `json:${sha256Text(JSON.stringify(canonicalizeJsonValue(parsed.imports)))}`;
  } catch {
    return `raw:${sha256Text(raw)}`;
  }
}

function hashPackageJsonTransformed(hash, prefix, repoRoot, filePath, transformParsed) {
  const rel = path.relative(repoRoot, filePath).replaceAll("\\", "/");
  hash.update(`${prefix}:${rel}\0`);
  if (!existsSync(filePath)) {
    hash.update("<missing>\0");
    return;
  }
  const raw = readFileSync(filePath);
  try {
    const parsed = JSON.parse(raw.toString("utf8"));
    if (isPlainObject(parsed)) {
      hash.update(`${transformParsed(parsed)}\0`);
      return;
    }
  } catch {
    // fail closed to raw file contents on malformed JSON
  }
  hash.update("raw:");
  hash.update(raw);
  hash.update("\0");
}

function hashCanonicalPackageJson(hash, repoRoot, filePath, ignoredKeys = WEB_PACKAGE_NON_CONFIG_KEYS) {
  hashPackageJsonTransformed(hash, "pkg", repoRoot, filePath, (parsed) => {
    const filtered = {};
    for (const key of Object.keys(parsed).sort()) {
      if (ignoredKeys.has(key)) continue;
      filtered[key] = canonicalizeJsonValue(parsed[key]);
    }
    return `canonical:${JSON.stringify(filtered)}`;
  });
}

function hashNonGeneratedWebPackageImports(hash, repoRoot, filePath) {
  hashPackageJsonTransformed(hash, "pkg-imports", repoRoot, filePath, (parsed) => {
    if (parsed.imports === undefined) return "non-generated:{}";
    if (!isPlainObject(parsed.imports)) {
      return `non-object:${JSON.stringify(canonicalizeJsonValue(parsed.imports))}`;
    }
    const nonGenerated = {};
    for (const key of Object.keys(parsed.imports).sort()) {
      const val = parsed.imports[key];
      if (!isPureGeneratedImportTarget(val)) {
        nonGenerated[key] = canonicalizeJsonValue(val);
      }
    }
    return `non-generated:${JSON.stringify(nonGenerated)}`;
  });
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
    ...listCustomRuleFiles(webDir),
  ];
  hashFileEntries(hash, repoRoot, inputs);
  hashCanonicalPackageJson(hash, repoRoot, path.join(webDir, "package.json"));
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
    path.join(repoRoot, "scripts", "generated", "scripts_bundle.js"),
    ...HUB_BOUNDARY_FILES.map((rel) => path.join(repoRoot, rel)),
  ];
  hashFileEntries(hash, repoRoot, inputs);
  hashNonGeneratedWebPackageImports(hash, repoRoot, path.join(webDir, "package.json"));
  return hash.digest("hex");
}

function collectHashedFileSnapshot(repoRoot, schemaTag, filePaths) {
  const hashes = {};
  const combined = createHash("sha256");
  combined.update(`${schemaTag}:${CACHE_SCHEMA_VERSION}\n`);
  for (const filePath of filePaths) {
    const rel = path.relative(repoRoot, filePath).replaceAll("\\", "/");
    const fileHash = sha256File(filePath);
    hashes[rel] = fileHash;
    combined.update(`${rel}\0${fileHash}\0`);
  }
  return { hashes, fingerprint: combined.digest("hex") };
}

/** @testonly */
export function collectIfcProtocolDtsHashes({
  repoRoot = DEFAULT_REPO_ROOT,
} = {}) {
  const declFiles = [];
  walkDeclarationFiles(path.join(repoRoot, IFC_PROTOCOL_DECL_DIR), declFiles);
  declFiles.sort();
  const { hashes, fingerprint } = collectHashedFileSnapshot(repoRoot, "ifc-proto-schema", declFiles);
  return { hashes, protocolFingerprint: fingerprint };
}

/** @testonly */
export function collectIfcCoreMbtDtsHashes({
  repoRoot = DEFAULT_REPO_ROOT,
} = {}) {
  const declFiles = [];
  walkDeclarationFiles(path.join(repoRoot, IFC_CORE_MBT_DECL_DIR), declFiles);
  declFiles.sort();
  const { hashes, fingerprint } = collectHashedFileSnapshot(repoRoot, "ifc-core-mbt-schema", declFiles);
  return { hashes, coreMbtFingerprint: fingerprint };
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
  const { hashes, fingerprint } = collectHashedFileSnapshot(repoRoot, "ifc-web-schema", webSourceFiles);
  return { hashes, webFingerprint: fingerprint };
}

/** @testonly */
export function computeIfcInputFingerprint({
  repoRoot = DEFAULT_REPO_ROOT,
  webDir = DEFAULT_WEB_DIR,
} = {}) {
  const baseFingerprint = computeIfcBaseFingerprint({ repoRoot, webDir });
  const { protocolFingerprint } = collectIfcProtocolDtsHashes({ repoRoot });
  const { coreMbtFingerprint } = collectIfcCoreMbtDtsHashes({ repoRoot });
  const { webFingerprint } = collectIfcWebSourceHashes({ repoRoot, webDir });
  return sha256Text(
    `${CACHE_SCHEMA_VERSION}\0${baseFingerprint}\0${protocolFingerprint}\0${coreMbtFingerprint}\0${webFingerprint}`,
  );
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
    import("../../../scripts/check-unidirectional-ifc.mjs"),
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
function resolveRelativeDtsSpecifier(spec, fromFile) {
  if (!spec.startsWith(".")) return null;
  const candidateBase = path.resolve(path.dirname(fromFile), spec);
  const stripped = candidateBase.replace(/\.(?:[cm]?js|jsx)$/u, "");
  const candidates = [
    `${stripped}.d.ts`,
    `${stripped}.d.mts`,
    `${stripped}.d.cts`,
    path.join(candidateBase, "index.d.ts"),
    candidateBase,
  ];
  for (const c of candidates) {
    if (existsSync(c) && /\.(?:d\.ts|d\.mts|d\.cts)$/u.test(c)) {
      return path.resolve(c);
    }
  }
  return null;
}

function isNonReferencePropertyOrLabelIdentifier(ts, node, parent) {
  if (!parent) return false;
  return (
    (ts.isPropertyAccessExpression(parent) && parent.name === node)
    || (ts.isQualifiedName(parent) && parent.right === node)
    || (ts.isPropertyAssignment(parent) && parent.name === node)
    || (ts.isPropertySignature(parent) && parent.name === node)
    || (ts.isPropertyDeclaration(parent) && parent.name === node)
    || (ts.isMethodDeclaration(parent) && parent.name === node)
    || (ts.isMethodSignature(parent) && parent.name === node)
    || (ts.isGetAccessorDeclaration(parent) && parent.name === node)
    || (ts.isSetAccessorDeclaration(parent) && parent.name === node)
    || (ts.isEnumMember(parent) && parent.name === node)
    || (ts.isLabeledStatement(parent) && parent.label === node)
    || (ts.isBreakOrContinueStatement(parent) && parent.label === node)
    || (ts.isJsxAttribute(parent) && parent.name === node)
  );
}

function collectAstImportUsageBySpecifier(ts, sf, { trackStaticNamespaceAccess = false } = {}) {
  // Returns Map<specifierText, Set<string> | null> (null = opaque/namespace/star/default/dynamic)
  const usage = new Map();
  const namespaceImports = trackStaticNamespaceAccess ? new Map() : null;
  const markOpaque = (spec) => {
    if (spec) usage.set(spec, null);
  };
  const addName = (spec, name) => {
    if (!spec) return;
    if (usage.has(spec) && usage.get(spec) === null) return;
    let set = usage.get(spec);
    if (!set) {
      set = new Set();
      usage.set(spec, set);
    }
    set.add(name);
  };
  const leftmostEntityName = (entity) => {
    let cur = entity;
    while (cur && ts.isQualifiedName(cur)) cur = cur.left;
    return cur && ts.isIdentifier(cur) ? cur.text : null;
  };
  function visit(node) {
    if (ts.isImportDeclaration(node) && ts.isStringLiteral(node.moduleSpecifier)) {
      const spec = node.moduleSpecifier.text;
      const clause = node.importClause;
      if (!clause) {
        markOpaque(spec);
      } else {
        if (clause.name) addName(spec, "default");
        if (clause.namedBindings) {
          if (ts.isNamespaceImport(clause.namedBindings)) {
            if (namespaceImports) {
              const nsName = clause.namedBindings.name.text;
              if (namespaceImports.has(nsName)) {
                namespaceImports.get(nsName).opaque = true;
                markOpaque(spec);
              } else {
                namespaceImports.set(nsName, {
                  spec,
                  declNode: clause.namedBindings.name,
                  props: new Set(),
                  opaque: false,
                });
              }
            } else {
              markOpaque(spec);
            }
          } else if (ts.isNamedImports(clause.namedBindings)) {
            for (const el of clause.namedBindings.elements) {
              addName(spec, (el.propertyName ?? el.name).text);
            }
          }
        } else if (!clause.name) {
          markOpaque(spec);
        }
      }
      return;
    }
    if (ts.isExportDeclaration(node) && node.moduleSpecifier && ts.isStringLiteral(node.moduleSpecifier)) {
      const spec = node.moduleSpecifier.text;
      const ec = node.exportClause;
      if (!ec || ts.isNamespaceExport(ec)) {
        markOpaque(spec);
      } else if (ts.isNamedExports(ec)) {
        for (const el of ec.elements) {
          addName(spec, (el.propertyName ?? el.name).text);
        }
      } else {
        markOpaque(spec);
      }
      return;
    }
    if (ts.isImportTypeNode(node)) {
      if (ts.isLiteralTypeNode(node.argument) && ts.isStringLiteral(node.argument.literal)) {
        const spec = node.argument.literal.text;
        const left = leftmostEntityName(node.qualifier);
        if (left) addName(spec, left);
        else markOpaque(spec);
      }
    } else if (ts.isExternalModuleReference(node) && ts.isStringLiteral(node.expression)) {
      markOpaque(node.expression.text);
    } else if (ts.isCallExpression(node)) {
      if (
        (node.expression.kind === ts.SyntaxKind.ImportKeyword
          || (ts.isIdentifier(node.expression) && node.expression.text === "require"))
        && node.arguments.length > 0
        && ts.isStringLiteral(node.arguments[0])
      ) {
        markOpaque(node.arguments[0].text);
      }
    }
    ts.forEachChild(node, visit);
  }
  visit(sf);
  if (namespaceImports && namespaceImports.size > 0) {
    const visitNamespaceRefs = (node, parent) => {
      if (ts.isIdentifier(node)) {
        const entry = namespaceImports.get(node.text);
        if (entry && !entry.opaque && node !== entry.declNode) {
          if (parent && ts.isPropertyAccessExpression(parent) && parent.expression === node) {
            entry.props.add(parent.name.text);
          } else if (parent && ts.isQualifiedName(parent) && parent.left === node) {
            entry.props.add(parent.right.text);
          } else if (!isNonReferencePropertyOrLabelIdentifier(ts, node, parent)) {
            entry.opaque = true;
          }
        }
      }
      ts.forEachChild(node, (child) => visitNamespaceRefs(child, node));
    };
    visitNamespaceRefs(sf, null);
    for (const entry of namespaceImports.values()) {
      if (entry.opaque || entry.props.size === 0) {
        markOpaque(entry.spec);
      } else {
        for (const prop of entry.props) addName(entry.spec, prop);
      }
    }
  }
  return usage;
}

function statementHasModifier(ts, node, kind) {
  const mods = ts.canHaveModifiers?.(node) ? ts.getModifiers(node) : node.modifiers;
  return Boolean(mods?.some((m) => m.kind === kind));
}

function isGlobalOrAmbientModuleDeclaration(ts, node) {
  return (
    ts.isModuleDeclaration(node)
    && (
      Boolean(node.flags & ts.NodeFlags.GlobalAugmentation)
      || (ts.isIdentifier(node.name) && node.name.text === "global")
      || ts.isStringLiteral(node.name)
    )
  );
}

function isNamedDeclarationStatement(ts, stmt) {
  return (
    ts.isFunctionDeclaration(stmt)
    || ts.isClassDeclaration(stmt)
    || ts.isInterfaceDeclaration(stmt)
    || ts.isTypeAliasDeclaration(stmt)
    || ts.isEnumDeclaration(stmt)
    || ts.isModuleDeclaration(stmt)
  );
}

function getDtsExportedNames(ts, sf, rel, resolveSpec, sfByRel, namesCache, visiting) {
  if (namesCache.has(rel)) return namesCache.get(rel);
  if (visiting.has(rel)) return null;
  visiting.add(rel);
  const names = new Set();
  let ok = true;
  for (const stmt of sf.statements) {
    if (ts.isExportAssignment(stmt) || isGlobalOrAmbientModuleDeclaration(ts, stmt)) {
      ok = false;
      break;
    }
    if (ts.isExportDeclaration(stmt)) {
      if (stmt.moduleSpecifier) {
        if (!ts.isStringLiteral(stmt.moduleSpecifier)) {
          ok = false;
          break;
        }
        const targetRel = resolveSpec(stmt.moduleSpecifier.text, sf);
        if (!targetRel || !sfByRel.has(targetRel)) {
          ok = false;
          break;
        }
        if (!stmt.exportClause) {
          const sub = getDtsExportedNames(ts, sfByRel.get(targetRel), targetRel, resolveSpec, sfByRel, namesCache, visiting);
          if (!sub) {
            ok = false;
            break;
          }
          for (const n of sub) {
            if (n !== "default") names.add(n);
          }
        } else if (ts.isNamespaceExport(stmt.exportClause)) {
          names.add(stmt.exportClause.name.text);
        } else if (ts.isNamedExports(stmt.exportClause)) {
          for (const el of stmt.exportClause.elements) names.add(el.name.text);
        } else {
          ok = false;
          break;
        }
      } else if (stmt.exportClause && ts.isNamedExports(stmt.exportClause)) {
        for (const el of stmt.exportClause.elements) names.add(el.name.text);
      } else {
        ok = false;
        break;
      }
      continue;
    }
    if (!statementHasModifier(ts, stmt, ts.SyntaxKind.ExportKeyword)) continue;
    if (statementHasModifier(ts, stmt, ts.SyntaxKind.DefaultKeyword)) {
      names.add("default");
      continue;
    }
    if (ts.isVariableStatement(stmt)) {
      for (const decl of stmt.declarationList.declarations) {
        if (ts.isIdentifier(decl.name)) names.add(decl.name.text);
        else {
          ok = false;
          break;
        }
      }
      if (!ok) break;
    } else if (isNamedDeclarationStatement(ts, stmt)) {
      if (stmt.name && ts.isIdentifier(stmt.name)) names.add(stmt.name.text);
      else {
        ok = false;
        break;
      }
    } else {
      ok = false;
      break;
    }
  }
  visiting.delete(rel);
  const result = ok ? names : null;
  namesCache.set(rel, result);
  return result;
}

function analyzePureDtsBarrel(ts, sf, rel, resolveSpec, sfByRel, barrelCache, namesCache, visiting) {
  if (barrelCache.has(rel)) return barrelCache.get(rel);
  if (visiting.has(rel) || !sf?.isDeclarationFile || sf.statements.length === 0) {
    barrelCache.set(rel, null);
    return null;
  }
  visiting.add(rel);
  const map = new Map(); // exportedName -> Set<`${originRel}#${origName}`>
  const addOrigin = (name, originEntry) => {
    let set = map.get(name);
    if (!set) {
      set = new Set();
      map.set(name, set);
    }
    set.add(originEntry);
  };
  let ok = true;
  for (const stmt of sf.statements) {
    if (
      !ts.isExportDeclaration(stmt)
      || !stmt.moduleSpecifier
      || !ts.isStringLiteral(stmt.moduleSpecifier)
    ) {
      ok = false;
      break;
    }
    if (stmt.exportClause && ts.isNamespaceExport(stmt.exportClause)) {
      ok = false;
      break;
    }
    const targetRel = resolveSpec(stmt.moduleSpecifier.text, sf);
    const targetSf = targetRel ? sfByRel.get(targetRel) : null;
    if (!targetRel || !targetSf || !targetSf.isDeclarationFile) {
      ok = false;
      break;
    }
    const subBarrel = analyzePureDtsBarrel(ts, targetSf, targetRel, resolveSpec, sfByRel, barrelCache, namesCache, visiting);
    if (stmt.exportClause && ts.isNamedExports(stmt.exportClause)) {
      for (const el of stmt.exportClause.elements) {
        const origName = (el.propertyName ?? el.name).text;
        const exportedName = el.name.text;
        if (subBarrel) {
          const origins = subBarrel.get(origName);
          if (!origins || origins.size === 0) {
            ok = false;
            break;
          }
          for (const orig of origins) addOrigin(exportedName, orig);
        } else {
          addOrigin(exportedName, `${targetRel}#${origName}`);
        }
      }
      if (!ok) break;
    } else if (!stmt.exportClause) {
      if (subBarrel) {
        for (const [name, origins] of subBarrel.entries()) {
          if (name === "default") continue;
          for (const orig of origins) addOrigin(name, orig);
        }
      } else {
        const subNames = getDtsExportedNames(ts, targetSf, targetRel, resolveSpec, sfByRel, namesCache, new Set());
        if (!subNames) {
          ok = false;
          break;
        }
        for (const name of subNames) {
          if (name !== "default") addOrigin(name, `${targetRel}#${name}`);
        }
      }
    } else {
      ok = false;
      break;
    }
  }
  visiting.delete(rel);
  const result = ok && map.size > 0 ? map : null;
  barrelCache.set(rel, result);
  return result;
}

function originFileFromSymbolRef(ref) {
  const idx = ref.indexOf("#");
  return idx >= 0 ? ref.slice(0, idx) : ref;
}

function buildDtsBarrelMaps(ts, sfByRel, isBarrelCandidate, resolveSpec) {
  const barrelCache = new Map();
  const namesCache = new Map();
  const barrelMaps = new Map();
  for (const [rel, sf] of sfByRel.entries()) {
    if (!isBarrelCandidate(rel, sf)) continue;
    const map = analyzePureDtsBarrel(ts, sf, rel, resolveSpec, sfByRel, barrelCache, namesCache, new Set());
    if (map) barrelMaps.set(rel, map);
  }
  return barrelMaps;
}

function expandSingleSymbolThroughBarrels(targetRel, symName, barrelMaps) {
  const barrelMap = barrelMaps?.get(targetRel);
  if (!barrelMap || !symName || symName === "*") {
    return { refs: [`${targetRel}#${symName || "*"}`], missing: false };
  }
  const origins = barrelMap.get(symName);
  if (origins && origins.size > 0) {
    return { refs: [...origins].sort(), missing: false };
  }
  return { refs: [`${targetRel}#*`], missing: true };
}

function expandDepsThroughBarrels(resolvedTargetRels, usageByTargetRel, barrelMaps) {
  const expandedDeps = new Set();
  const expandedSymDeps = new Set();
  const extraUnresolved = [];
  const barrelBindings = [];
  for (const targetRel of resolvedTargetRels) {
    const barrelMap = barrelMaps?.get(targetRel);
    const usedNames = usageByTargetRel?.get(targetRel);
    if (barrelMap && usedNames && usedNames.size > 0) {
      const sortedNames = [...usedNames].sort();
      for (const name of sortedNames) {
        const origins = barrelMap.get(name);
        if (origins && origins.size > 0) {
          const sortedOrigins = [...origins].sort();
          for (const orig of sortedOrigins) {
            expandedSymDeps.add(orig);
            expandedDeps.add(originFileFromSymbolRef(orig));
          }
          barrelBindings.push(`${targetRel}#${name}=${sortedOrigins.join(",")}`);
        } else {
          expandedDeps.add(targetRel);
          expandedSymDeps.add(`${targetRel}#*`);
          extraUnresolved.push(`barrel-missing:${targetRel}#${name}`);
        }
      }
    } else if (usedNames && usedNames.size > 0) {
      expandedDeps.add(targetRel);
      for (const name of [...usedNames].sort()) {
        expandedSymDeps.add(`${targetRel}#${name}`);
      }
    } else {
      expandedDeps.add(targetRel);
      expandedSymDeps.add(`${targetRel}#*`);
    }
  }
  return {
    deps: [...expandedDeps].sort(),
    symDeps: [...expandedSymDeps].sort(),
    extraUnresolved,
    barrelHash: barrelBindings.length > 0 ? sha256Text(barrelBindings.sort().join("\n")) : null,
  };
}

function buildWorkspaceDtsGraphState(ts, repoRoot) {
  const normalizedRepoRoot = path.resolve(repoRoot);
  const toRel = (abs) => path.relative(normalizedRepoRoot, abs).replaceAll("\\", "/");
  const sfByRel = new Map();
  const loadDeclDir = (relDir) => {
    const distDir = path.join(normalizedRepoRoot, relDir);
    const indexPath = path.join(distDir, "index.d.ts");
    if (!existsSync(indexPath)) return null;
    const declFiles = [];
    walkDeclarationFiles(distDir, declFiles);
    declFiles.sort();
    for (const abs of declFiles) {
      const rel = toRel(abs);
      sfByRel.set(rel, ts.createSourceFile(abs, readFileSync(abs, "utf8"), ts.ScriptTarget.Latest, true));
    }
    return toRel(indexPath);
  };
  const protoIndexRel = loadDeclDir(IFC_PROTOCOL_DECL_DIR);
  const coreIndexRel = loadDeclDir(IFC_CORE_MBT_DECL_DIR);
  const externalPkgEntryBySpec = new Map();
  if (coreIndexRel) externalPkgEntryBySpec.set("@xmatrix/core-mbt", coreIndexRel);
  const resolveSpec = (spec, fromSf) => {
    if (externalPkgEntryBySpec.has(spec)) return externalPkgEntryBySpec.get(spec);
    const abs = resolveRelativeDtsSpecifier(spec, fromSf.fileName);
    return abs ? toRel(abs) : null;
  };
  const barrelMaps = buildDtsBarrelMaps(ts, sfByRel, (_rel, sf) => !isSourceFileGlobalScope(ts, sf), resolveSpec);
  const internalDeps = new Map();
  for (const [rel, sf] of sfByRel.entries()) {
    const deps = new Set();
    const usage = collectAstImportUsageBySpecifier(ts, sf);
    for (const spec of usage.keys()) {
      const targetRel = resolveSpec(spec, sf);
      if (targetRel && sfByRel.has(targetRel)) deps.add(targetRel);
    }
    internalDeps.set(rel, deps);
  }
  const readSubpathExports = (pkgRelPath, pkgPrefix) => {
    const map = new Map();
    const pkgJsonPath = path.join(normalizedRepoRoot, pkgRelPath);
    if (!existsSync(pkgJsonPath)) return map;
    try {
      const pkg = JSON.parse(readFileSync(pkgJsonPath, "utf8"));
      for (const [expKey, expVal] of Object.entries(pkg?.exports ?? {})) {
        if (!expKey.startsWith("./")) continue;
        const typesRel = typeof expVal === "string" ? expVal : expVal?.types;
        if (typeof typesRel !== "string") continue;
        const abs = path.resolve(path.dirname(pkgJsonPath), typesRel);
        const rel = toRel(abs);
        if (sfByRel.has(rel)) map.set(`${pkgPrefix}/${expKey.slice(2)}`, rel);
      }
    } catch {
      // ignore invalid package.json -> fail closed on subpath imports
    }
    return map;
  };
  return {
    normalizedRepoRoot,
    protoIndexRel,
    protoIndexBarrel: protoIndexRel ? (barrelMaps.get(protoIndexRel) ?? null) : null,
    coreIndexRel,
    coreIndexBarrel: coreIndexRel ? (barrelMaps.get(coreIndexRel) ?? null) : null,
    barrelMaps,
    internalDeps,
    sfByRel,
    protoSubpathToDtsRel: readSubpathExports("packages/protocol/package.json", "@xmatrix/protocol"),
    coreSubpathToDtsRel: readSubpathExports("packages/core-mbt/package.json", "@xmatrix/core-mbt"),
    resolveSpec,
  };
}

function finalizeWatchedWorkspaceDts(ts, state, dirPrefix, seedDts, seedSymbolRefs, bindings) {
  const closure = new Set(seedDts);
  const queue = [...seedDts];
  while (queue.length > 0) {
    const cur = queue.pop();
    for (const dep of state.internalDeps.get(cur) ?? []) {
      if (dep.startsWith(dirPrefix) && !closure.has(dep)) {
        closure.add(dep);
        queue.push(dep);
      }
    }
  }
  const printer = ts.createPrinter({ removeComments: true });
  const starExportResolver = createStarExportResolver(
    ts,
    state.barrelMaps,
    state.sfByRel,
    state.resolveSpec,
    (_rel, sf) => isSourceFileGlobalScope(ts, sf),
  );
  const symbolAbiCache = new Map();
  const getSymbolAbi = (fileRel) => {
    if (symbolAbiCache.has(fileRel)) return symbolAbiCache.get(fileRel);
    const sf = state.sfByRel.get(fileRel);
    if (!sf) {
      symbolAbiCache.set(fileRel, null);
      return null;
    }
    const resolveSpecFn = (spec) => {
      const resolved = state.resolveSpec(spec, sf);
      if (resolved) return resolved;
      if (!spec.startsWith(".")) return `ext:${spec}`;
      return null;
    };
    const abi = extractDtsSymbolAbi(ts, sf, sf.text, resolveSpecFn, state.barrelMaps, printer, starExportResolver);
    symbolAbiCache.set(fileRel, abi);
    return abi;
  };

  const symbolHashes = {};
  const visitedRefs = new Set();
  const refQueue = [...seedSymbolRefs].sort();
  const enqueueRef = (ref) => {
    if (!visitedRefs.has(ref)) {
      visitedRefs.add(ref);
      refQueue.push(ref);
    }
  };
  for (const ref of refQueue) visitedRefs.add(ref);

  const markWildcard = (fileRel, sf) => {
    symbolHashes[`${fileRel}#*`] = sha256Text(sf.text);
    for (const dep of state.internalDeps.get(fileRel) ?? []) {
      if (dep.startsWith(dirPrefix)) enqueueRef(`${dep}#*`);
    }
  };

  while (refQueue.length > 0) {
    const ref = refQueue.pop();
    const hashIdx = ref.indexOf("#");
    const fileRel = hashIdx >= 0 ? ref.slice(0, hashIdx) : ref;
    const symName = hashIdx >= 0 ? ref.slice(hashIdx + 1) : "*";
    if (!fileRel.startsWith(dirPrefix)) continue;
    const sf = state.sfByRel.get(fileRel);
    if (!sf) {
      symbolHashes[`${fileRel}#*`] = "missing";
      continue;
    }
    if (symName === "*") {
      markWildcard(fileRel, sf);
      continue;
    }
    const abi = getSymbolAbi(fileRel);
    if (!abi || !(symName in abi.exportHashes)) {
      markWildcard(fileRel, sf);
      continue;
    }
    const deps = abi.exportDeps?.[symName] ?? [];
    symbolHashes[ref] = sha256Text(`${abi.exportHashes[symName]}\0${deps.join(",")}`);
    for (const depRef of deps) {
      if (originFileFromSymbolRef(depRef).startsWith(dirPrefix)) {
        enqueueRef(depRef);
      }
    }
  }

  return {
    files: [...closure].filter((rel) => rel.startsWith(dirPrefix)).sort(),
    bindingHash: bindings.length > 0 ? sha256Text([...new Set(bindings)].sort().join("\n")) : "none",
    symbolHashes,
  };
}

function recordSubpathUsage(subpathRel, usedNames, seedDts, seedSymbolRefs) {
  seedDts.add(subpathRel);
  if (usedNames && usedNames.size > 0) {
    for (const name of [...usedNames].sort()) seedSymbolRefs.add(`${subpathRel}#${name}`);
  } else {
    seedSymbolRefs.add(`${subpathRel}#*`);
  }
}

function createStarExportResolver(ts, barrelMaps, sfByRel, resolveSpec, isExcluded) {
  const namesCache = new Map();
  return (targetRel) => {
    const barrelMap = barrelMaps.get(targetRel);
    if (barrelMap) {
      const out = new Map();
      for (const [name, refs] of barrelMap.entries()) {
        if (name === "default") continue;
        out.set(name, [...refs].sort());
      }
      return out;
    }
    const targetSf = sfByRel.get(targetRel);
    if (!targetSf?.isDeclarationFile || isExcluded(targetRel, targetSf)) return null;
    const names = getDtsExportedNames(ts, targetSf, targetRel, resolveSpec, sfByRel, namesCache, new Set());
    if (!names) return null;
    const out = new Map();
    for (const name of names) {
      if (name === "default") continue;
      out.set(name, [`${targetRel}#${name}`]);
    }
    return out;
  };
}

function flatObjectEqual(a, b) {
  if (a === b) return true;
  if (!a || !b || typeof a !== "object" || typeof b !== "object") return false;
  const aKeys = Object.keys(a);
  const bKeys = Object.keys(b);
  if (aKeys.length !== bKeys.length) return false;
  for (const key of aKeys) {
    if (a[key] !== b[key]) return false;
  }
  return true;
}

function collectWatchedImports(ts, repoRoot, watchedRelFiles, markers) {
  const entries = [];
  for (const rel of watchedRelFiles) {
    const abs = path.join(repoRoot, rel);
    if (!existsSync(abs)) return null;
    const text = readFileSync(abs, "utf8");
    if (!markers.some((m) => text.includes(m))) continue;
    const sf = ts.createSourceFile(abs, text, ts.ScriptTarget.Latest, true);
    entries.push(collectAstImportUsageBySpecifier(ts, sf));
  }
  return entries;
}

function recordBarrelOrigins(origins, seedDts, seedSymbolRefs, bindings, bindingLabel) {
  const sortedOriginRefs = [...origins].sort();
  const sortedOrigins = [...new Set(sortedOriginRefs.map(originFileFromSymbolRef))].sort();
  for (const orig of sortedOrigins) seedDts.add(orig);
  for (const ref of sortedOriginRefs) seedSymbolRefs.add(ref);
  bindings.push(`${bindingLabel}=${sortedOrigins.join(",")}`);
}

function runWatchedWorkspaceDtsCollection(ts, repoRoot, watchedRelFiles, { dirPrefix, markers, isReady, handleSpecifier }) {
  const state = buildWorkspaceDtsGraphState(ts, repoRoot);
  if (!isReady(state)) return "*";
  const usages = collectWatchedImports(ts, state.normalizedRepoRoot, watchedRelFiles, markers);
  if (!usages) return "*";
  const seedDts = new Set();
  const seedSymbolRefs = new Set();
  const bindings = [];
  for (const usage of usages) {
    for (const [spec, usedNames] of usage.entries()) {
      if (!handleSpecifier(state, spec, usedNames, seedDts, seedSymbolRefs, bindings)) return "*";
    }
  }
  return finalizeWatchedWorkspaceDts(ts, state, dirPrefix, seedDts, seedSymbolRefs, bindings);
}

/** @testonly */
export function computeWatchedProtocolDts(ts, repoRoot, watchedRelFiles) {
  return runWatchedWorkspaceDtsCollection(ts, repoRoot, watchedRelFiles, {
    dirPrefix: `${IFC_PROTOCOL_DECL_DIR}/`,
    markers: ["@xmatrix/protocol"],
    isReady: (state) => Boolean(state.protoIndexBarrel),
    handleSpecifier: (state, spec, usedNames, seedDts, seedSymbolRefs, bindings) => {
      if (spec !== "@xmatrix/protocol" && !spec.startsWith("@xmatrix/protocol/")) return true;
      if (spec === "@xmatrix/protocol") {
        if (usedNames === null) return false;
        for (const name of [...usedNames].sort()) {
          const origins = state.protoIndexBarrel.get(name);
          if (!origins || origins.size === 0) return false;
          recordBarrelOrigins(origins, seedDts, seedSymbolRefs, bindings, name);
        }
        return true;
      }
      const subpathRel = state.protoSubpathToDtsRel.get(spec);
      if (!subpathRel) return false;
      recordSubpathUsage(subpathRel, usedNames, seedDts, seedSymbolRefs);
      bindings.push(`subpath:${spec}=${subpathRel}`);
      return true;
    },
  });
}

/** @testonly */
export function computeWatchedCoreMbtDts(ts, repoRoot, watchedRelFiles) {
  const corePrefix = `${IFC_CORE_MBT_DECL_DIR}/`;
  return runWatchedWorkspaceDtsCollection(ts, repoRoot, watchedRelFiles, {
    dirPrefix: corePrefix,
    markers: ["@xmatrix/core-mbt", "@xmatrix/protocol"],
    isReady: (state) => Boolean(state.coreIndexRel),
    handleSpecifier: (state, spec, usedNames, seedDts, seedSymbolRefs, bindings) => {
      if (spec === "@xmatrix/core-mbt") {
        if (usedNames === null) return false;
        for (const name of [...usedNames].sort()) {
          if (state.coreIndexBarrel) {
            const origins = state.coreIndexBarrel.get(name);
            if (!origins || origins.size === 0) return false;
            recordBarrelOrigins(origins, seedDts, seedSymbolRefs, bindings, `core:${name}`);
          } else {
            seedDts.add(state.coreIndexRel);
            seedSymbolRefs.add(`${state.coreIndexRel}#${name}`);
            bindings.push(`core:${name}=${state.coreIndexRel}`);
          }
        }
        return true;
      }
      if (spec.startsWith("@xmatrix/core-mbt/")) {
        const subpathRel = state.coreSubpathToDtsRel.get(spec);
        if (!subpathRel) return false;
        recordSubpathUsage(subpathRel, usedNames, seedDts, seedSymbolRefs);
        bindings.push(`core-subpath:${spec}=${subpathRel}`);
        return true;
      }
      if (spec === "@xmatrix/protocol" && state.protoIndexRel) {
        if (usedNames === null || !state.protoIndexBarrel) return false;
        for (const name of [...usedNames].sort()) {
          const origins = state.protoIndexBarrel.get(name);
          if (!origins || origins.size === 0) return false;
          const coreRefs = [...origins].filter((ref) => originFileFromSymbolRef(ref).startsWith(corePrefix));
          if (coreRefs.length === 0) continue;
          recordBarrelOrigins(coreRefs, seedDts, seedSymbolRefs, bindings, `via-proto:${name}`);
        }
        return true;
      }
      if (spec.startsWith("@xmatrix/protocol/") && state.protoIndexRel) {
        const subpathRel = state.protoSubpathToDtsRel.get(spec);
        if (!subpathRel) return false;
        const visited = new Set([subpathRel]);
        const stack = [subpathRel];
        while (stack.length > 0) {
          const cur = stack.pop();
          for (const dep of state.internalDeps.get(cur) ?? []) {
            if (visited.has(dep)) continue;
            visited.add(dep);
            if (dep.startsWith(corePrefix)) {
              seedDts.add(dep);
              seedSymbolRefs.add(`${dep}#*`);
              bindings.push(`via-proto-subpath:${spec}=${dep}`);
            } else {
              stack.push(dep);
            }
          }
        }
      }
      return true;
    },
  });
}

/** @testonly */
export async function evaluateIfcPassCache(cacheState, {
  repoRoot = DEFAULT_REPO_ROOT,
  webDir = DEFAULT_WEB_DIR,
  baseFingerprint,
  inputFingerprint,
  webFileHashes,
  protocolDtsHashes,
  coreMbtDtsHashes,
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
  const importRootExports = parsed.importRootExports && typeof parsed.importRootExports === "object"
    ? parsed.importRootExports
    : null;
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
  const diffDtsSnapshots = (currentHashes, cachedHashes) => {
    const changed = [];
    if (cachedHashes) {
      for (const rel of Object.keys(cachedHashes)) {
        if (!(rel in currentHashes)) return null;
      }
      for (const [rel, hash] of Object.entries(currentHashes)) {
        if (!(rel in cachedHashes)) return null;
        if (cachedHashes[rel] !== hash) changed.push(rel);
      }
    } else if (Object.keys(currentHashes).length > 0) {
      return null;
    }
    return changed;
  };
  // Check protocol and core-mbt `.d.ts` changes fail-closed against watched symbols.
  const currentProtoHashes = protocolDtsHashes ?? collectIfcProtocolDtsHashes({ repoRoot: normalizedRepoRoot }).hashes;
  const cachedProtoHashes = parsed.protocolDtsHashes && typeof parsed.protocolDtsHashes === "object"
    ? parsed.protocolDtsHashes
    : null;
  const changedProtoDts = diffDtsSnapshots(currentProtoHashes, cachedProtoHashes);
  if (changedProtoDts === null) return null;

  const currentCoreMbtHashes = coreMbtDtsHashes ?? collectIfcCoreMbtDtsHashes({ repoRoot: normalizedRepoRoot }).hashes;
  const cachedCoreMbtHashes = parsed.coreMbtDtsHashes && typeof parsed.coreMbtDtsHashes === "object"
    ? parsed.coreMbtDtsHashes
    : null;
  const changedCoreMbtDts = diffDtsSnapshots(currentCoreMbtHashes, cachedCoreMbtHashes);
  if (changedCoreMbtDts === null) return null;

  if (changedOrAdded.length === 0 && changedProtoDts.length === 0 && changedCoreMbtDts.length === 0) {
    return { ...parsed, hitKind: "exact" };
  }
  const matchers = await loadIfcFastMatchers();
  const verifyScopedDtsChanges = (changedList, cachedWatched, computeNext) => {
    if (changedList.length === 0) return true;
    if (
      !cachedWatched
      || cachedWatched === "*"
      || !Array.isArray(cachedWatched.files)
      || typeof cachedWatched.bindingHash !== "string"
    ) {
      return false;
    }
    const watchedDtsSet = new Set(cachedWatched.files);
    const cachedSymbolHashes = cachedWatched.symbolHashes && typeof cachedWatched.symbolHashes === "object"
      ? cachedWatched.symbolHashes
      : null;
    let touchedWatched = false;
    for (const rel of changedList) {
      const text = readFileSync(path.join(normalizedRepoRoot, rel), "utf8");
      for (const re of matchers.textRegexes) {
        if (re.test(text)) return false;
      }
      if (watchedDtsSet.has(rel)) {
        if (!cachedSymbolHashes || `${rel}#*` in cachedSymbolHashes) return false;
        touchedWatched = true;
      }
    }
    const nextWatched = computeNext();
    if (
      nextWatched === "*"
      || nextWatched.bindingHash !== cachedWatched.bindingHash
      || !arraysEqual(nextWatched.files, cachedWatched.files)
    ) {
      return false;
    }
    if (touchedWatched && !flatObjectEqual(nextWatched.symbolHashes, cachedSymbolHashes)) {
      return false;
    }
    return true;
  };
  if (
    !verifyScopedDtsChanges(changedProtoDts, parsed.watchedProtocolDts, () =>
      computeWatchedProtocolDts(matchers.ts, normalizedRepoRoot, [...watchedSet]))
  ) {
    return null;
  }
  if (
    !verifyScopedDtsChanges(changedCoreMbtDts, parsed.watchedCoreMbtDts, () =>
      computeWatchedCoreMbtDts(matchers.ts, normalizedRepoRoot, [...watchedSet]))
  ) {
    return null;
  }
  let webPkgImports = null;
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
    let astUsage = null;
    for (const imp of pre.importedFiles ?? []) {
      const spec = imp.fileName;
      if (!spec || NON_TS_ASSET_SPEC_RE.test(spec)) continue;
      if (spec.startsWith("#")) {
        if (!webPkgImports) webPkgImports = readWebPackageImports(normalizedWebDir);
        if (!webPkgImports.ok || !isPureGeneratedImportTarget(webPkgImports.imports[spec])) {
          return null;
        }
        continue;
      }
      if (!spec.startsWith(".") && !spec.startsWith("@/")) continue;
      const resolved = resolveLocalWebSpecifier(spec, abs, normalizedWebDir);
      if (resolved === undefined) return null; // unresolved local import -> fail-closed
      if (resolved !== null) {
        const resolvedRel = path.relative(normalizedRepoRoot, resolved).replaceAll("\\", "/");
        if (!importRootSet.has(resolvedRel)) continue;
        const rootExports = importRootExports?.[resolvedRel];
        if (!Array.isArray(rootExports)) return null;
        if (!astUsage) {
          const sf = matchers.ts.createSourceFile(abs, text, matchers.ts.ScriptTarget.Latest, true);
          astUsage = collectAstImportUsageBySpecifier(matchers.ts, sf);
        }
        const usedNames = astUsage.get(spec);
        if (!usedNames || usedNames.size === 0) return null; // opaque/wildcard/default/unresolved usage -> fail closed
        const rootExportSet = new Set(rootExports);
        for (const name of usedNames) {
          if (rootExportSet.has(name)) return null;
        }
      }
    }
  }
  return {
    ...parsed,
    hitKind: "scoped",
    changedCount: changedOrAdded.length + changedProtoDts.length + changedCoreMbtDts.length,
  };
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
  return sf.statements.some((stmt) => isGlobalOrAmbientModuleDeclaration(ts, stmt));
}

function resolveSpecRelForProgram(ts, program, spec, fromFileName, sf, options, host, resolutionCache, toRel) {
  let resolved;
  if (sf && typeof program.getResolvedModuleFromModuleSpecifier === "function") {
    for (const imp of sf.imports ?? []) {
      if (imp.text === spec) {
        resolved = program.getResolvedModuleFromModuleSpecifier(imp, sf)?.resolvedModule?.resolvedFileName;
        if (resolved) break;
      }
    }
  }
  if (!resolved) {
    resolved = ts.resolveModuleName(spec, fromFileName, options, host, resolutionCache)?.resolvedModule?.resolvedFileName;
  }
  return resolved ? toRel(path.resolve(resolved)) : null;
}

function mergeTargetUsage(usageByTargetRel, targetRel, names) {
  if (!usageByTargetRel.has(targetRel)) {
    usageByTargetRel.set(targetRel, names === null ? null : new Set(names));
    return;
  }
  const existing = usageByTargetRel.get(targetRel);
  if (existing === null) return;
  if (names === null) {
    usageByTargetRel.set(targetRel, null);
    return;
  }
  for (const name of names) existing.add(name);
}

function collectSourceFileDeps(ts, program, sf, options, host, resolutionCache, barrelMaps, toRel, skipSymbolAst = false) {
  const rawTargets = new Set();
  const unresolved = new Set();
  const usageByTargetRel = new Map();
  const astUsage = !skipSymbolAst && !sf.fileName.endsWith(".json")
    ? collectAstImportUsageBySpecifier(ts, sf, { trackStaticNamespaceAccess: true })
    : null;
  for (const imp of sf.imports ?? []) {
    const spec = imp.text;
    if (typeof spec !== "string" || !spec) continue;
    let resolved = typeof program.getResolvedModuleFromModuleSpecifier === "function"
      ? program.getResolvedModuleFromModuleSpecifier(imp, sf)?.resolvedModule?.resolvedFileName
      : undefined;
    if (!resolved) {
      resolved = ts.resolveModuleName(spec, sf.fileName, options, host, resolutionCache)?.resolvedModule?.resolvedFileName;
    }
    if (resolved) {
      const targetRel = toRel(path.resolve(resolved));
      rawTargets.add(targetRel);
      if (astUsage) {
        const specUsage = astUsage.has(spec) ? astUsage.get(spec) : null;
        mergeTargetUsage(usageByTargetRel, targetRel, specUsage);
      }
    } else {
      unresolved.add(spec);
    }
  }
  for (const ref of sf.referencedFiles ?? []) {
    const targetRel = toRel(path.resolve(path.dirname(sf.fileName), ref.fileName));
    rawTargets.add(targetRel);
    usageByTargetRel.set(targetRel, null);
  }
  for (const typeRef of sf.typeReferenceDirectives ?? []) {
    const r = ts.resolveTypeReferenceDirective(typeRef.fileName, sf.fileName, options, host)?.resolvedTypeReferenceDirective?.resolvedFileName;
    if (r) {
      const targetRel = toRel(path.resolve(r));
      rawTargets.add(targetRel);
      usageByTargetRel.set(targetRel, null);
    } else {
      unresolved.add(`types:${typeRef.fileName}`);
    }
  }
  if (skipSymbolAst) {
    return {
      deps: [...rawTargets].sort(),
      symDeps: [],
      unresolved: [...unresolved].sort(),
      barrelHash: null,
    };
  }
  const expanded = expandDepsThroughBarrels(rawTargets, usageByTargetRel, barrelMaps);
  for (const u of expanded.extraUnresolved) unresolved.add(u);
  return {
    deps: expanded.deps,
    symDeps: expanded.symDeps,
    unresolved: [...unresolved].sort(),
    barrelHash: expanded.barrelHash,
  };
}

function leftmostEntityName(ts, entity) {
  let cur = entity;
  while (cur && ts.isQualifiedName(cur)) cur = cur.left;
  return cur && ts.isIdentifier(cur) ? cur.text : null;
}

/**
 * Extracts comment-stripped per-export symbol ABI hashes and external symbol
 * dependencies from a clean modular `.d.ts` SourceFile. Fails closed
 * (`exportHashes: null, exportDeps: null`) on any directive, global/ambient
 * augmentation, `export *`, `export =`, side-effect import, unresolved
 * specifier, or unrecognized statement so callers fall back to file-level ABI.
 */
function extractDtsSymbolAbi(
  ts,
  dtsSf,
  dtsText,
  resolveDtsSpec,
  barrelMaps,
  printer,
  starExportResolver = null,
) {
  if (
    (dtsSf.parseDiagnostics?.length ?? 0) > 0
    || /^\s*\/\/\/\s*<reference\b/mu.test(dtsText)
    || /@ts-(?:ignore|expect-error|nocheck|check)\b/u.test(dtsText)
    || isSourceFileGlobalScope(ts, dtsSf)
  ) {
    return null;
  }

  const importBindings = new Map(); // localName -> { deps: string[], isTypeOnly: boolean }
  const declsByName = new Map(); // localName -> number[]
  const exportedDirect = new Set();
  const localExports = new Map(); // expName -> Array<{ local: string, isTypeOnly: boolean }>
  const directReexports = new Map(); // expName -> Array<{ deps: string[], isTypeOnly: boolean, isNamespace: boolean }>
  const declStmtIndices = [];

  const addDecl = (name, idx) => {
    let arr = declsByName.get(name);
    if (!arr) {
      arr = [];
      declsByName.set(name, arr);
    }
    arr.push(idx);
  };
  const addLocalExport = (expName, entry) => {
    let arr = localExports.get(expName);
    if (!arr) {
      arr = [];
      localExports.set(expName, arr);
    }
    arr.push(entry);
  };
  const addDirectReexport = (expName, entry) => {
    let arr = directReexports.get(expName);
    if (!arr) {
      arr = [];
      directReexports.set(expName, arr);
    }
    arr.push(entry);
  };

  for (let idx = 0; idx < dtsSf.statements.length; idx += 1) {
    const stmt = dtsSf.statements[idx];
    if (ts.isImportDeclaration(stmt)) {
      if (!ts.isStringLiteral(stmt.moduleSpecifier) || !stmt.importClause) return null;
      const targetRel = resolveDtsSpec(stmt.moduleSpecifier.text);
      if (!targetRel) return null;
      const clause = stmt.importClause;
      const clauseTypeOnly = Boolean(clause.isTypeOnly);
      if (clause.name) {
        const exp = expandSingleSymbolThroughBarrels(targetRel, "default", barrelMaps);
        if (exp.missing) return null;
        importBindings.set(clause.name.text, { deps: exp.refs, isTypeOnly: clauseTypeOnly });
      }
      if (clause.namedBindings) {
        if (ts.isNamespaceImport(clause.namedBindings)) {
          importBindings.set(clause.namedBindings.name.text, { deps: [`${targetRel}#*`], isTypeOnly: clauseTypeOnly });
        } else if (ts.isNamedImports(clause.namedBindings)) {
          for (const el of clause.namedBindings.elements) {
            const origName = (el.propertyName ?? el.name).text;
            const exp = expandSingleSymbolThroughBarrels(targetRel, origName, barrelMaps);
            if (exp.missing) return null;
            importBindings.set(el.name.text, {
              deps: exp.refs,
              isTypeOnly: clauseTypeOnly || Boolean(el.isTypeOnly),
            });
          }
        } else {
          return null;
        }
      }
      continue;
    }

    if (ts.isExportDeclaration(stmt)) {
      const stmtTypeOnly = Boolean(stmt.isTypeOnly);
      if (stmt.moduleSpecifier) {
        if (!ts.isStringLiteral(stmt.moduleSpecifier)) return null;
        const targetRel = resolveDtsSpec(stmt.moduleSpecifier.text);
        if (!targetRel) return null;
        const ec = stmt.exportClause;
        if (!ec) {
          const starEntries = starExportResolver?.(targetRel);
          if (!starEntries) return null;
          for (const [expName, refs] of starEntries.entries()) {
            if (expName === "default") continue;
            addDirectReexport(expName, {
              deps: refs,
              isTypeOnly: stmtTypeOnly,
              isNamespace: false,
            });
          }
        } else if (ts.isNamespaceExport(ec)) {
          addDirectReexport(ec.name.text, {
            deps: [`${targetRel}#*`],
            isTypeOnly: stmtTypeOnly,
            isNamespace: true,
          });
        } else if (ts.isNamedExports(ec)) {
          for (const el of ec.elements) {
            const origName = (el.propertyName ?? el.name).text;
            const exp = expandSingleSymbolThroughBarrels(targetRel, origName, barrelMaps);
            if (exp.missing) return null;
            addDirectReexport(el.name.text, {
              deps: exp.refs,
              isTypeOnly: stmtTypeOnly || Boolean(el.isTypeOnly),
              isNamespace: false,
            });
          }
        } else {
          return null;
        }
      } else {
        const ec = stmt.exportClause;
        if (!ec || !ts.isNamedExports(ec)) return null;
        for (const el of ec.elements) {
          addLocalExport(el.name.text, {
            local: (el.propertyName ?? el.name).text,
            isTypeOnly: stmtTypeOnly || Boolean(el.isTypeOnly),
          });
        }
      }
      continue;
    }

    if (ts.isExportAssignment(stmt)) {
      if (stmt.isExportEquals) return null;
      addDecl("default", idx);
      exportedDirect.add("default");
      declStmtIndices.push(idx);
      continue;
    }

    const isExported = statementHasModifier(ts, stmt, ts.SyntaxKind.ExportKeyword);
    const isDefault = statementHasModifier(ts, stmt, ts.SyntaxKind.DefaultKeyword);
    if (ts.isVariableStatement(stmt)) {
      const names = [];
      for (const decl of stmt.declarationList.declarations) {
        if (!ts.isIdentifier(decl.name)) return null;
        names.push(decl.name.text);
      }
      for (const name of names) {
        addDecl(name, idx);
        if (isExported) exportedDirect.add(name);
      }
      declStmtIndices.push(idx);
      continue;
    }
    if (isNamedDeclarationStatement(ts, stmt)) {
      if (ts.isModuleDeclaration(stmt) && (isGlobalOrAmbientModuleDeclaration(ts, stmt) || !ts.isIdentifier(stmt.name))) {
        return null;
      }
      if (isExported && isDefault) {
        addDecl("default", idx);
        exportedDirect.add("default");
        if (stmt.name && ts.isIdentifier(stmt.name)) addDecl(stmt.name.text, idx);
      } else if (stmt.name && ts.isIdentifier(stmt.name)) {
        addDecl(stmt.name.text, idx);
        if (isExported) exportedDirect.add(stmt.name.text);
      } else {
        return null;
      }
      declStmtIndices.push(idx);
      continue;
    }

    return null;
  }

  // Collect identifier references, import("spec").Qual external deps, and comment-stripped text per declaration statement.
  const stmtIdents = new Map();
  const stmtExtDeps = new Map();
  const stmtPrinted = new Map();
  for (const idx of declStmtIndices) {
    const stmt = dtsSf.statements[idx];
    const idents = new Set();
    const extDeps = new Set();
    let stmtOk = true;
    const visit = (node) => {
      if (!stmtOk) return;
      if (ts.isModuleDeclaration(node) && isGlobalOrAmbientModuleDeclaration(ts, node)) {
        stmtOk = false;
        return;
      }
      if (ts.isIdentifier(node)) {
        idents.add(node.text);
      } else if (ts.isImportTypeNode(node)) {
        if (!ts.isLiteralTypeNode(node.argument) || !ts.isStringLiteral(node.argument.literal)) {
          stmtOk = false;
          return;
        }
        const targetRel = resolveDtsSpec(node.argument.literal.text);
        if (!targetRel) {
          stmtOk = false;
          return;
        }
        const left = leftmostEntityName(ts, node.qualifier);
        const exp = expandSingleSymbolThroughBarrels(targetRel, left ?? "*", barrelMaps);
        if (exp.missing) {
          stmtOk = false;
          return;
        }
        for (const ref of exp.refs) extDeps.add(ref);
      }
      ts.forEachChild(node, visit);
    };
    visit(stmt);
    if (!stmtOk) return null;
    stmtIdents.set(idx, idents);
    stmtExtDeps.set(idx, extDeps);
    stmtPrinted.set(idx, printer.printNode(ts.EmitHint.Unspecified, stmt, dtsSf));
  }

  const allExportedNames = [...new Set([
    ...exportedDirect,
    ...localExports.keys(),
    ...directReexports.keys(),
  ])].sort();

  const exportHashes = {};
  const exportDeps = {};
  for (const expName of allExportedNames) {
    const visitedStmts = new Set();
    const visitedNames = new Set();
    const usedImports = new Set();
    const extDeps = new Set();

    const visitName = (name) => {
      if (visitedNames.has(name)) return;
      visitedNames.add(name);
      const imp = importBindings.get(name);
      if (imp) {
        usedImports.add(`${name}:${imp.isTypeOnly ? "T" : "V"}:${imp.deps.join(",")}`);
        for (const ref of imp.deps) extDeps.add(ref);
      }
      const indices = declsByName.get(name);
      if (indices) {
        for (const idx of indices) {
          if (visitedStmts.has(idx)) continue;
          visitedStmts.add(idx);
          for (const ref of stmtExtDeps.get(idx) ?? []) extDeps.add(ref);
          for (const ident of stmtIdents.get(idx) ?? []) {
            if (declsByName.has(ident) || importBindings.has(ident)) {
              visitName(ident);
            }
          }
        }
      }
    };

    if (exportedDirect.has(expName)) visitName(expName);
    const localCanonicals = [];
    for (const entry of localExports.get(expName) ?? []) {
      localCanonicals.push(`${entry.isTypeOnly ? "T" : "V"}:${entry.local}`);
      visitName(entry.local);
    }
    const reexportCanonicals = [];
    for (const entry of directReexports.get(expName) ?? []) {
      reexportCanonicals.push(`${entry.isTypeOnly ? "T" : "V"}:${entry.isNamespace ? "*" : "N"}:${entry.deps.join(",")}`);
      for (const ref of entry.deps) extDeps.add(ref);
    }

    const parts = [
      ...([...visitedStmts].sort((a, b) => a - b).map((idx) => stmtPrinted.get(idx))),
      ...([...usedImports].sort().map((s) => `I:${s}`)),
      ...(localCanonicals.sort().map((s) => `L:${s}`)),
      ...(reexportCanonicals.sort().map((s) => `R:${s}`)),
    ];
    exportHashes[expName] = sha256Text(parts.join("\n\0\n"));
    const sortedDeps = [...extDeps].sort();
    if (sortedDeps.length > 0) {
      exportDeps[expName] = sortedDeps;
    }
  }

  return { exportHashes, exportDeps };
}

function extractDtsAbiDeps(
  ts,
  dtsText,
  sourceFileName,
  options,
  host,
  resolutionCache,
  barrelMaps,
  toRel,
  printer,
  starExportResolver = null,
) {
  const pre = ts.preProcessFile(dtsText, true, false);
  if ((pre.ambientExternalModules?.length ?? 0) > 0) {
    return { ok: false, affectsGlobal: true, deps: [], barrelHash: null, exportHashes: null, exportDeps: null };
  }
  const specs = new Set();
  for (const imp of pre.importedFiles ?? []) specs.add(imp.fileName);
  const dtsSf = ts.createSourceFile(`${sourceFileName}.d.ts`, dtsText, ts.ScriptTarget.Latest, true);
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
  if (affectsGlobal) {
    return { ok: false, affectsGlobal: true, deps: [], barrelHash: null, exportHashes: null, exportDeps: null };
  }
  const hasBarrels = Boolean(barrelMaps && barrelMaps.size > 0);
  const astUsage = hasBarrels ? collectAstImportUsageBySpecifier(ts, dtsSf) : null;
  const rawTargets = new Set();
  const usageByTargetRel = new Map();
  for (const ref of pre.referencedFiles ?? []) {
    const targetRel = toRel(path.resolve(path.dirname(sourceFileName), ref.fileName));
    rawTargets.add(targetRel);
    if (hasBarrels && barrelMaps.has(targetRel)) usageByTargetRel.set(targetRel, null);
  }
  for (const typeRef of pre.typeReferenceDirectives ?? []) {
    const r = ts.resolveTypeReferenceDirective(typeRef.fileName, sourceFileName, options, host)?.resolvedTypeReferenceDirective?.resolvedFileName;
    if (!r) return { ok: false, affectsGlobal: false, deps: [], barrelHash: null, exportHashes: null, exportDeps: null };
    const targetRel = toRel(path.resolve(r));
    rawTargets.add(targetRel);
    if (hasBarrels && barrelMaps.has(targetRel)) usageByTargetRel.set(targetRel, null);
  }
  for (const spec of specs) {
    const r = ts.resolveModuleName(spec, sourceFileName, options, host, resolutionCache)?.resolvedModule?.resolvedFileName;
    if (!r) return { ok: false, affectsGlobal: false, deps: [], barrelHash: null, exportHashes: null, exportDeps: null };
    const targetRel = toRel(path.resolve(r));
    rawTargets.add(targetRel);
    if (hasBarrels && barrelMaps.has(targetRel)) {
      const specUsage = astUsage?.has(spec) ? astUsage.get(spec) : null;
      mergeTargetUsage(usageByTargetRel, targetRel, specUsage);
    }
  }
  let deps;
  let barrelHash = null;
  if (!hasBarrels) {
    deps = [...rawTargets].sort();
  } else {
    const expanded = expandDepsThroughBarrels(rawTargets, usageByTargetRel, barrelMaps);
    if (expanded.extraUnresolved.length > 0) {
      return { ok: false, affectsGlobal: false, deps: [], barrelHash: null, exportHashes: null, exportDeps: null };
    }
    deps = expanded.deps;
    barrelHash = expanded.barrelHash;
  }
  const resolveDtsSpec = (spec) => {
    const r = ts.resolveModuleName(spec, sourceFileName, options, host, resolutionCache)?.resolvedModule?.resolvedFileName;
    return r ? toRel(path.resolve(r)) : null;
  };
  const symbolAbi = (
    (pre.referencedFiles?.length ?? 0) === 0
    && (pre.typeReferenceDirectives?.length ?? 0) === 0
    && (pre.libReferenceDirectives?.length ?? 0) === 0
    && !/\.(?:[cm]?js|jsx)$/u.test(sourceFileName)
  )
    ? extractDtsSymbolAbi(
        ts,
        dtsSf,
        dtsText,
        resolveDtsSpec,
        barrelMaps,
        printer,
        starExportResolver,
      )
    : null;
  return {
    ok: true,
    affectsGlobal: false,
    deps,
    barrelHash,
    exportHashes: symbolAbi?.exportHashes ?? null,
    exportDeps: symbolAbi?.exportDeps ?? null,
  };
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
      || parsed?.format !== ABI_CACHE_FORMAT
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

function depMatchesChangedSymbol(depKey, changedFile, changedSym) {
  const idx = depKey.indexOf("#");
  if (idx < 0) return depKey === changedFile;
  const depFile = depKey.slice(0, idx);
  if (depFile !== changedFile) return false;
  const depSym = depKey.slice(idx + 1);
  if (changedSym === "*") return true;
  if (changedSym === "__ns__") return depSym === "*";
  return depSym === "*" || depSym === changedSym;
}

function diffFileAbiSymbols(rel, prev, abi) {
  if (!prev || !prev.dtsOk || !abi.dtsOk || !prev.exportHashes || !abi.exportHashes) {
    const changed = !prev
      || !prev.dtsOk
      || !abi.dtsOk
      || prev.dtsHash !== abi.dtsHash
      || (prev.dtsBarrelHash ?? null) !== (abi.dtsBarrelHash ?? null)
      || !arraysEqual(prev.dtsDeps, abi.dtsDeps);
    return changed ? [`${rel}#*`] : [];
  }
  const changed = [];
  const prevKeys = Object.keys(prev.exportHashes);
  const nextKeys = Object.keys(abi.exportHashes);
  const allKeys = new Set([...prevKeys, ...nextKeys]);
  for (const sym of allKeys) {
    if (
      prev.exportHashes[sym] !== abi.exportHashes[sym]
      || !arraysEqual(prev.exportDeps?.[sym] ?? [], abi.exportDeps?.[sym] ?? [])
    ) {
      changed.push(`${rel}#${sym}`);
    }
  }
  if (prevKeys.length !== nextKeys.length || prevKeys.some((k) => !(k in abi.exportHashes))) {
    changed.push(`${rel}#__ns__`);
  }
  return changed;
}

/**
 * Runs fail-closed incremental Web typechecking with symbol-level,
 * comment-stripped `.d.ts` ABI-gated invalidation while preserving exact
 * `tsc --noEmit` diagnostics parity.
 *
 * TypeScript 5.9's `createEmitAndSemanticDiagnosticsBuilderProgram` under
 * `isolatedModules: true` + `emitDeclarationOnly: true` resets every direct
 * importer's signature to its raw source version inside
 * `handleDtsMayChangeOfReferencingExportOfAffectedFile`, forcing a full
 * transitive re-check (220+ files) whenever any shared file changes an export,
 * even when none of its direct importers change their `.d.ts` or re-export it.
 *
 * Instead, this helper persists each file's source hash, resolved symbol deps,
 * comment-stripped per-export `.d.ts` ABI hashes (`exportHashes`), and per-
 * export `.d.ts` symbol dependencies (`exportDeps`) in memory (never writing
 * `.d.ts` files to disk). On warm runs, editing one export or a JSDoc comment
 * in a multi-export module invalidates only consumers of the affected exported
 * symbol(s), stopping propagation whenever a direct importer's exported symbol
 * signatures are unchanged and do not reference any changed symbol. Any global
 * or ambient augmentation, declaration-emit diagnostic (e.g. TS4023),
 * unresolved `.d.ts` specifier, `export *`, or compiler-option/TS-version
 * change fails closed.
 *
 * @testonly
 */
export async function runIncrementalTypecheck({
  webDir = DEFAULT_WEB_DIR,
  tsBuildInfoPath,
  onProgramReady = null,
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
  const optionsHash = hashCompilerOptions(options);
  const { cache, reason: cacheMissReason } = loadAbiTypecheckCache(normalizedBuildInfoPath, {
    tsVersion: ts.version,
    webDir: normalizedWebDir,
    optionsHash,
  });
  const toRel = (abs) => path.relative(normalizedWebDir, abs).replaceAll("\\", "/");
  const isNodeModuleRel = (rel) => rel.includes("node_modules/");
  const currentRootFiles = parsed.fileNames.map((fileName) => toRel(path.resolve(fileName))).sort();
  const pkgImportsHash = hashWebPackageImportsExact(normalizedWebDir);

  const collectExternalDeclFiles = (dirs) => {
    const out = [];
    for (const relDir of dirs) {
      walkDeclarationFiles(path.resolve(normalizedWebDir, relDir), out);
    }
    return [...new Set(out.map((abs) => toRel(path.resolve(abs))))].sort();
  };

  // Fail-closed 0-change pre-program fast-path: when root file list, `package.json#imports`,
  // external `.d.ts` directory listings, and SHA-256 content hashes of every cached program
  // file are identical (with no non-asset unresolved imports), skip `ts.createProgram`.
  if (
    cache
    && parsed.errors.length === 0
    && Array.isArray(cache.rootFiles)
    && cache.pkgImportsHash === pkgImportsHash
    && Array.isArray(cache.externalDeclDirs)
    && Array.isArray(cache.externalDeclFiles)
    && typeof cache.checkableTotal === "number"
    && arraysEqual(currentRootFiles, cache.rootFiles)
    && arraysEqual(collectExternalDeclFiles(cache.externalDeclDirs), cache.externalDeclFiles)
  ) {
    let allIdentical = true;
    for (const [rel, prev] of Object.entries(cache.files)) {
      if (
        prev?.unresolved?.some(
          (spec) => !NON_TS_ASSET_SPEC_RE.test(spec) && (spec.startsWith(".") || spec.startsWith("@/") || spec.startsWith("#")),
        )
      ) {
        allIdentical = false;
        break;
      }
      const abs = path.resolve(normalizedWebDir, rel);
      if (!existsSync(abs) || sha256File(abs) !== prev?.version) {
        allIdentical = false;
        break;
      }
    }
    if (allIdentical) {
      return {
        ok: true,
        diagnostics: [],
        formatted: "",
        stats: {
          mode: "incremental",
          fullReason: null,
          checkedCount: 0,
          totalCount: cache.checkableTotal,
          abiChangedCount: 0,
          fastPath: true,
        },
      };
    }
  }

  const host = ts.createCompilerHost(options);
  host.writeFile = () => {};
  const resolutionCache = ts.createModuleResolutionCache(
    normalizedWebDir,
    (fileName) => host.getCanonicalFileName(fileName),
    options,
  );
  host.getModuleResolutionCache = () => resolutionCache;

  const program = ts.createProgram(parsed.fileNames, options, host, undefined, parsed.errors, parsed.projectReferences);
  const preGlobalDiagnostics = [
    ...parsed.errors,
    ...program.getConfigFileParsingDiagnostics(),
    ...program.getOptionsDiagnostics(),
  ];
  if (preGlobalDiagnostics.length > 0) {
    if (onProgramReady) await onProgramReady(program);
    return {
      ok: false,
      diagnostics: preGlobalDiagnostics,
      formatted: formatTsDiagnostics(ts, preGlobalDiagnostics, normalizedWebDir),
    };
  }

  const printer = ts.createPrinter({ removeComments: true });
  const sfByRel = new Map();
  const isDefaultLibByRel = new Map();
  const affectsGlobalByRel = new Map();
  const currentMeta = new Map();
  const reverseDeps = new Map();
  const reverseSymDeps = new Map();
  const sourceFiles = program.getSourceFiles();
  let fullReason = cache ? null : cacheMissReason;

  for (const sf of sourceFiles) {
    const abs = path.resolve(sf.fileName);
    const rel = toRel(abs);
    sfByRel.set(rel, sf);
    isDefaultLibByRel.set(rel, program.isSourceFileDefaultLibrary(sf));
    affectsGlobalByRel.set(rel, isSourceFileGlobalScope(ts, sf));
  }

  const resolveProgramSpec = (spec, fromSf) =>
    resolveSpecRelForProgram(ts, program, spec, fromSf.fileName, fromSf, options, host, resolutionCache, toRel);
  const barrelMaps = buildDtsBarrelMaps(
    ts,
    sfByRel,
    (rel, sf) => sf.isDeclarationFile && !isDefaultLibByRel.get(rel) && !isNodeModuleRel(rel) && !affectsGlobalByRel.get(rel),
    resolveProgramSpec,
  );
  const resolveStarExportTarget = createStarExportResolver(
    ts,
    barrelMaps,
    sfByRel,
    resolveProgramSpec,
    (rel) => isDefaultLibByRel.get(rel) || affectsGlobalByRel.get(rel),
  );

  for (const sf of sourceFiles) {
    const abs = path.resolve(sf.fileName);
    const rel = toRel(abs);
    const version = sha256Text(sf.text);
    const affectsGlobal = affectsGlobalByRel.get(rel);
    const isDefaultLib = isDefaultLibByRel.get(rel);
    const isDts = sf.isDeclarationFile;
    const isJson = abs.endsWith(".json");
    const isNm = isNodeModuleRel(rel);
    const { deps: relDeps, symDeps: relSymDeps, unresolved, barrelHash } = collectSourceFileDeps(
      ts,
      program,
      sf,
      options,
      host,
      resolutionCache,
      barrelMaps,
      toRel,
      isNm,
    );
    currentMeta.set(rel, {
      abs,
      rel,
      version,
      deps: relDeps,
      symDeps: relSymDeps,
      unresolved,
      barrelHash,
      isDts,
      isJson,
      isDefaultLib,
      isNm,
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
    for (const symDep of relSymDeps) {
      let set = reverseSymDeps.get(symDep);
      if (!set) {
        set = new Set();
        reverseSymDeps.set(symDep, set);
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
      const fallback = {
        dtsHash: null,
        dtsDeps: [],
        dtsBarrelHash: null,
        dtsOk: false,
        affectsGlobal: true,
        exportHashes: null,
        exportDeps: null,
      };
      computedAbi.set(rel, fallback);
      return fallback;
    }
    if (meta.isDts) {
      const hasUnresolvedNonAsset = meta.unresolved.some((spec) => !NON_TS_ASSET_SPEC_RE.test(spec));
      const dtsOk = !hasUnresolvedNonAsset;
      const resolveDtsSpec = (spec) => {
        const r = ts.resolveModuleName(spec, sf.fileName, options, host, resolutionCache)?.resolvedModule?.resolvedFileName;
        return r ? toRel(path.resolve(r)) : null;
      };
      const symbolAbi = dtsOk && !meta.isDefaultLib && !meta.isNm && !meta.affectsGlobal
        ? extractDtsSymbolAbi(
            ts,
            sf,
            sf.text,
            resolveDtsSpec,
            barrelMaps,
            printer,
            resolveStarExportTarget,
          )
        : null;
      const res = {
        dtsHash: meta.version,
        dtsDeps: meta.deps,
        dtsBarrelHash: meta.barrelHash,
        dtsOk,
        affectsGlobal: meta.affectsGlobal,
        exportHashes: symbolAbi?.exportHashes ?? null,
        exportDeps: symbolAbi?.exportDeps ?? null,
      };
      computedAbi.set(rel, res);
      return res;
    }
    if (meta.isJson) {
      const res = {
        dtsHash: meta.version,
        dtsDeps: [],
        dtsBarrelHash: null,
        dtsOk: true,
        affectsGlobal: false,
        exportHashes: null,
        exportDeps: null,
      };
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
      const res = {
        dtsHash: null,
        dtsDeps: meta.deps,
        dtsBarrelHash: meta.barrelHash,
        dtsOk: false,
        affectsGlobal: meta.affectsGlobal,
        exportHashes: null,
        exportDeps: null,
      };
      computedAbi.set(rel, res);
      return res;
    }
    const extracted = extractDtsAbiDeps(
      ts,
      dtsText,
      sf.fileName,
      options,
      host,
      resolutionCache,
      barrelMaps,
      toRel,
      printer,
      resolveStarExportTarget,
    );
    const res = extracted.ok
      ? {
          dtsHash: sha256Text(dtsText),
          dtsDeps: extracted.deps,
          dtsBarrelHash: extracted.barrelHash,
          dtsOk: true,
          affectsGlobal: meta.affectsGlobal || extracted.affectsGlobal,
          exportHashes: extracted.exportHashes,
          exportDeps: extracted.exportDeps,
        }
      : {
          dtsHash: null,
          dtsDeps: meta.deps,
          dtsBarrelHash: meta.barrelHash,
          dtsOk: false,
          affectsGlobal: meta.affectsGlobal || extracted.affectsGlobal,
          exportHashes: null,
          exportDeps: null,
        };
    computedAbi.set(rel, res);
    return res;
  };

  const changedFiles = new Set();
  const needsCheck = new Set();
  const abiChangedFiles = new Set();
  const changedSymbols = new Set();
  const diffedFiles = new Set();
  let removedAnyFile = false;

  if (!fullReason) {
    // Detect removed files (fail closed on removed global-scope files).
    for (const [rel, prev] of Object.entries(cache.files)) {
      if (!currentMeta.has(rel)) {
        removedAnyFile = true;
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
        || (prev.barrelHash ?? null) !== (meta.barrelHash ?? null)
        || !arraysEqual(prev.deps, meta.deps)
        || (!meta.isNm && !arraysEqual(prev.symDeps ?? [], meta.symDeps))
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
    const enqueueSymbol = (symKey) => {
      if (changedSymbols.has(symKey)) return;
      changedSymbols.add(symKey);
      const hashIdx = symKey.indexOf("#");
      abiChangedFiles.add(hashIdx >= 0 ? symKey.slice(0, hashIdx) : symKey);
      queue.push(symKey);
    };

    for (const rel of changedFiles) {
      needsCheck.add(rel);
      diffedFiles.add(rel);
      const prev = cache.files[rel];
      const abi = computeDtsAbi(rel);
      const symKeys = diffFileAbiSymbols(rel, prev, abi);
      if (symKeys.length > 0) {
        if (abi.affectsGlobal) {
          fullReason = `abi-global:${rel}`;
          break;
        }
        for (const k of symKeys) enqueueSymbol(k);
      }
    }

    while (!fullReason && queue.length > 0) {
      const symKey = queue.pop();
      const hashIdx = symKey.indexOf("#");
      const x = symKey.slice(0, hashIdx);
      const sym = symKey.slice(hashIdx + 1);
      let affected;
      if (sym === "*") {
        affected = reverseDeps.get(x) ?? [];
      } else if (sym === "__ns__") {
        affected = reverseSymDeps.get(`${x}#*`) ?? [];
      } else {
        const direct = reverseSymDeps.get(symKey);
        const wild = reverseSymDeps.get(`${x}#*`);
        if (direct && wild) {
          affected = new Set([...direct, ...wild]);
        } else {
          affected = direct ?? wild ?? [];
        }
      }

      for (const b of affected) {
        needsCheck.add(b);
        const prevB = cache.files[b];
        const metaB = currentMeta.get(b);
        if (changedSymbols.has(`${b}#*`)) continue;
        const abiB = computeDtsAbi(b);
        if (!prevB || !prevB.dtsOk || !abiB.dtsOk || !prevB.exportHashes || !abiB.exportHashes) {
          if (metaB?.affectsGlobal || abiB.affectsGlobal) {
            fullReason = `abi-global:${b}`;
            break;
          }
          enqueueSymbol(`${b}#*`);
          continue;
        }
        if (!diffedFiles.has(b)) {
          diffedFiles.add(b);
          const directChanged = diffFileAbiSymbols(b, prevB, abiB);
          if (directChanged.length > 0 && (metaB?.affectsGlobal || abiB.affectsGlobal)) {
            fullReason = `abi-global:${b}`;
            break;
          }
          for (const k of directChanged) enqueueSymbol(k);
        }
        for (const expName of Object.keys(abiB.exportHashes)) {
          if (changedSymbols.has(`${b}#${expName}`)) continue;
          const nextExpDeps = abiB.exportDeps?.[expName] ?? [];
          const prevExpDeps = prevB.exportDeps?.[expName] ?? [];
          if (
            nextExpDeps.some((d) => depMatchesChangedSymbol(d, x, sym))
            || prevExpDeps.some((d) => depMatchesChangedSymbol(d, x, sym))
          ) {
            if (metaB?.affectsGlobal || abiB.affectsGlobal) {
              fullReason = `abi-global:${b}`;
              break;
            }
            enqueueSymbol(`${b}#${expName}`);
          }
        }
        if (fullReason) break;
      }
    }
  }

  const checkableTotal = sourceFiles.filter((sf) => !sf.isDeclarationFile && !sf.fileName.endsWith(".json")).length;
  const skipLibCheck = Boolean(options.skipLibCheck);
  const diagnostics = [];
  let checkedCount = 0;

  if (fullReason || changedFiles.size > 0) {
    diagnostics.push(...program.getGlobalDiagnostics());
  }

  if (diagnostics.length === 0) {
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
  }

  if (diagnostics.length > 0) {
    if (onProgramReady) await onProgramReady(program);
    return {
      ok: false,
      diagnostics,
      formatted: formatTsDiagnostics(ts, diagnostics, normalizedWebDir),
      stats: {
        mode: fullReason ? "full" : "incremental",
        fullReason,
        checkedCount,
        totalCount: checkableTotal,
        abiChangedCount: abiChangedFiles.size,
      },
    };
  }

  // Skip rewriting tsbuildinfo when no files changed, were added, or were removed
  // and the fast-path metadata is already present and up to date.
  const externalDeclDirCandidates = new Set();
  if (existsSync(path.join(normalizedWebDir, "src", "generated"))) {
    externalDeclDirCandidates.add("src/generated");
  }
  for (const [rel, meta] of currentMeta.entries()) {
    if (!meta.isDts || meta.isNm || meta.isDefaultLib || !rel.startsWith("../")) continue;
    externalDeclDirCandidates.add(path.posix.dirname(rel));
  }
  const externalDeclDirs = [...externalDeclDirCandidates]
    .sort()
    .filter((dir, _idx, arr) => !arr.some((other) => other !== dir && dir.startsWith(`${other}/`)));
  const externalDeclFiles = collectExternalDeclFiles(externalDeclDirs);
  const metaNeedsWrite = !cache
    || !arraysEqual(cache.rootFiles, currentRootFiles)
    || cache.pkgImportsHash !== pkgImportsHash
    || !arraysEqual(cache.externalDeclDirs, externalDeclDirs)
    || !arraysEqual(cache.externalDeclFiles, externalDeclFiles)
    || cache.checkableTotal !== checkableTotal;

  if (fullReason || changedFiles.size > 0 || removedAnyFile || metaNeedsWrite) {
    const nextFiles = {};
    for (const [rel, meta] of currentMeta.entries()) {
      const prev = fullReason ? null : cache.files[rel];
      const mustRefreshAbi = fullReason || changedFiles.has(rel) || abiChangedFiles.has(rel) || computedAbi.has(rel) || !prev;
      const abi = mustRefreshAbi
        ? computeDtsAbi(rel)
        : {
            dtsHash: prev.dtsHash,
            dtsDeps: prev.dtsDeps,
            dtsBarrelHash: prev.dtsBarrelHash ?? null,
            dtsOk: prev.dtsOk,
            exportHashes: prev.exportHashes ?? null,
            exportDeps: prev.exportDeps ?? null,
          };
      nextFiles[rel] = {
        version: meta.version,
        deps: meta.deps,
        ...(meta.isNm ? {} : { symDeps: meta.symDeps }),
        ...(meta.unresolved.length > 0 ? { unresolved: meta.unresolved } : {}),
        ...(meta.barrelHash ? { barrelHash: meta.barrelHash } : {}),
        ...(meta.affectsGlobal ? { affectsGlobal: true } : {}),
        ...(meta.isDefaultLib ? { isDefaultLib: true } : {}),
        dtsHash: abi.dtsHash,
        dtsDeps: abi.dtsDeps,
        ...(abi.dtsBarrelHash ? { dtsBarrelHash: abi.dtsBarrelHash } : {}),
        dtsOk: abi.dtsOk,
        ...(abi.exportHashes ? { exportHashes: abi.exportHashes } : {}),
        ...(abi.exportDeps && Object.keys(abi.exportDeps).length > 0 ? { exportDeps: abi.exportDeps } : {}),
      };
    }

    mkdirSync(path.dirname(normalizedBuildInfoPath), { recursive: true });
    writeFileSync(
      normalizedBuildInfoPath,
      `${JSON.stringify({
        schemaVersion: CACHE_SCHEMA_VERSION,
        format: ABI_CACHE_FORMAT,
        tsVersion: ts.version,
        webDir: normalizedWebDir,
        optionsHash,
        rootFiles: currentRootFiles,
        pkgImportsHash,
        externalDeclDirs,
        externalDeclFiles,
        checkableTotal,
        files: nextFiles,
      })}\n`,
    );
  }

  if (onProgramReady) await onProgramReady(program);

  return {
    ok: true,
    diagnostics: [],
    formatted: "",
    stats: {
      mode: fullReason ? "full" : "incremental",
      fullReason,
      checkedCount,
      totalCount: checkableTotal,
      abiChangedCount: abiChangedFiles.size,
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

function formatIncrementalTscSummary(stats) {
  if (!stats) return "";
  const detail = stats.mode === "full"
    ? `full (${stats.fullReason}), ${stats.checkedCount}/${stats.totalCount} files`
    : stats.fastPath
      ? `incremental 0/${stats.totalCount} files (fast-path)`
      : `incremental ${stats.checkedCount}/${stats.totalCount} files (${stats.abiChangedCount} abi-changed)`;
  return `[web-check:tsc] ${detail}\n`;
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
      process.stdout.write(formatIncrementalTscSummary(result.stats));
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
  // Launch ESLint immediately so its startup overlaps fingerprint hashing and
  // in-process TypeScript/IFC execution on a separate core.
  const eslintPromise = cacheState.enabled
    ? execTool("eslint", invocations.eslint, DEFAULT_WEB_DIR)
    : null;

  const ifcBaseFingerprint = cacheState.enabled
    ? computeIfcBaseFingerprint({ repoRoot: DEFAULT_REPO_ROOT, webDir: DEFAULT_WEB_DIR })
    : null;
  const ifcProtocolSnapshot = cacheState.enabled
    ? collectIfcProtocolDtsHashes({ repoRoot: DEFAULT_REPO_ROOT })
    : null;
  const ifcCoreMbtSnapshot = cacheState.enabled
    ? collectIfcCoreMbtDtsHashes({ repoRoot: DEFAULT_REPO_ROOT })
    : null;
  const ifcWebSnapshot = cacheState.enabled
    ? collectIfcWebSourceHashes({ repoRoot: DEFAULT_REPO_ROOT, webDir: DEFAULT_WEB_DIR })
    : null;
  const ifcInputFingerprint = cacheState.enabled && ifcBaseFingerprint && ifcProtocolSnapshot && ifcCoreMbtSnapshot && ifcWebSnapshot
    ? sha256Text(
        `${CACHE_SCHEMA_VERSION}\0${ifcBaseFingerprint}\0${ifcProtocolSnapshot.protocolFingerprint}\0${ifcCoreMbtSnapshot.coreMbtFingerprint}\0${ifcWebSnapshot.webFingerprint}`,
      )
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
        protocolDtsHashes: ifcProtocolSnapshot.hashes,
        coreMbtDtsHashes: ifcCoreMbtSnapshot.hashes,
      })
    : null;

  let results;
  if (cacheState.enabled) {
    let ifcResult = null;
    if (cachedIfcPass) {
      const label = cachedIfcPass.hitKind === "scoped"
        ? `cached-scoped, ${cachedIfcPass.changedCount} non-watched`
        : "cached";
      ifcResult = {
        name: "ifc",
        code: 0,
        signal: null,
        elapsedMs: 0,
        stdout: `${cachedIfcPass.summary} (${label})\n`,
        stderr: "",
        cached: true,
        cacheLabel: cachedIfcPass.hitKind === "scoped" ? "cached-scoped" : "cached",
      };
    }

    let sharedIfcElapsedMs = 0;
    const tscStartedAt = Date.now();
    const tscRun = await runIncrementalTypecheck({
      webDir: DEFAULT_WEB_DIR,
      tsBuildInfoPath: cacheState.tsBuildInfoPath,
      onProgramReady: cachedIfcPass
        ? null
        : async (program) => {
            const ifcStartedAt = Date.now();
            const { runRepoCheck } = await import("../../../scripts/check-unidirectional-ifc.mjs");
            const out = runRepoCheck({
              program,
              depsOutPath: ifcDepsTmpPath,
              exitOnFailure: false,
              quiet: true,
            });
            sharedIfcElapsedMs = Date.now() - ifcStartedAt;
            ifcResult = {
              name: "ifc",
              code: out.ok ? 0 : 1,
              signal: null,
              elapsedMs: sharedIfcElapsedMs,
              stdout: out.stdout,
              stderr: out.stderr,
              sharedProgram: true,
            };
          },
    });
    const tscResult = {
      name: "tsc",
      code: tscRun.ok ? 0 : 1,
      signal: null,
      elapsedMs: Math.max(0, Date.now() - tscStartedAt - sharedIfcElapsedMs),
      stdout: formatIncrementalTscSummary(tscRun.stats),
      stderr: tscRun.formatted || "",
    };

    // If incremental typecheck took the 0-change fast-path (no ts.Program built)
    // while IFC missed (e.g. only Hub boundary files or IFC scripts changed),
    // run IFC standalone.
    if (!ifcResult) {
      const ifcStartedAt = Date.now();
      const { runRepoCheck } = await import("../../../scripts/check-unidirectional-ifc.mjs");
      const out = runRepoCheck({
        depsOutPath: ifcDepsTmpPath,
        exitOnFailure: false,
        quiet: true,
      });
      ifcResult = {
        name: "ifc",
        code: out.ok ? 0 : 1,
        signal: null,
        elapsedMs: Date.now() - ifcStartedAt,
        stdout: out.stdout,
        stderr: out.stderr,
      };
    }

    const eslintResult = await eslintPromise;
    results = [tscResult, eslintResult, ifcResult];
  } else {
    results = await Promise.all(Object.entries(invocations).map(([name, command]) =>
      execTool(name, command, DEFAULT_WEB_DIR),
    ));
  }

  for (const result of results) {
    if (result.stdout) process.stdout.write(result.stdout);
    if (result.stderr) process.stderr.write(result.stderr);
  }

  const totalSec = ((Date.now() - startedAt) / 1000).toFixed(1);
  const timings = results
    .map((result) => `${result.name}=${result.cached ? (result.cacheLabel ?? "cached") : `${(result.elapsedMs / 1000).toFixed(1)}s${result.sharedProgram ? "(shared)" : ""}`}`)
    .join(" ");
  console.log(
    `[web-check] ${timings} wall=${totalSec}s (cache=${cacheState.enabled ? cacheState.reason : "off"})`,
  );

  const failed = results.some(result => result.code !== 0);
  if (!failed && cacheState.enabled) {
    const ifcResult = results.find(result => result.name === "ifc");
    if (ifcResult && !ifcResult.cached && ifcInputFingerprint && ifcBaseFingerprint && ifcProtocolSnapshot && ifcCoreMbtSnapshot && ifcWebSnapshot) {
      const summaryLine = ifcResult.stdout.trim().split("\n").pop() || "OK: Unidirectional IFC + Purity gate passed.";
      const extra = {
        baseFingerprint: ifcBaseFingerprint,
        protocolDtsHashes: ifcProtocolSnapshot.hashes,
        coreMbtDtsHashes: ifcCoreMbtSnapshot.hashes,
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
            if (parsedDeps?.importRootExports && typeof parsedDeps.importRootExports === "object") {
              extra.importRootExports = parsedDeps.importRootExports;
            }
            const hasProto = Object.keys(ifcProtocolSnapshot.hashes).length > 0;
            const hasCoreMbt = Object.keys(ifcCoreMbtSnapshot.hashes).length > 0;
            if (hasProto || hasCoreMbt) {
              const { default: ts } = await import("typescript");
              const watchedList = Object.keys(watchedHashes);
              if (hasProto) {
                extra.watchedProtocolDts = computeWatchedProtocolDts(ts, DEFAULT_REPO_ROOT, watchedList);
              }
              if (hasCoreMbt) {
                extra.watchedCoreMbtDts = computeWatchedCoreMbtDts(ts, DEFAULT_REPO_ROOT, watchedList);
              }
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
