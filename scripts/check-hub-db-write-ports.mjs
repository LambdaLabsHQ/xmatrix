#!/usr/bin/env node
/**
 * TypeScript TypeChecker symbol-provenance write-port closure gate and unified
 * incremental Hub typechecker (`scripts/check-hub-db-write-ports.mjs`).
 *
 * Thin TS AST/TypeChecker + FS shell delegating write-port policy tables,
 * violation evaluation, cache path/mode/meta validation to `scripts/mbt/ci_and_gates_core`.
 */
import { createHash, randomBytes } from "node:crypto";
import { appendFileSync, mkdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import os from "node:os";
import { basename, dirname, join, relative, resolve } from "node:path";
import { argv, env as processEnv, exit, pid } from "node:process";
import { fileURLToPath } from "node:url";
import ts from "typescript";

import {
  hwpEvaluateAccessEventsJson,
  hwpEvaluateCacheMetaJson,
  hwpGetWritePortPoliciesJson,
  hwpResolveCacheDirJson,
  hwpResolveCacheModeJson,
} from "./generated/scripts_bundle.js";

const HUB_REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const CACHE_SCHEMA_VERSION = 2;
const META_FILENAME = "meta.json";
const TSBUILDINFO_FILENAME = "tsconfig.tsbuildinfo";
const CACHE_FILENAMES = [META_FILENAME, TSBUILDINFO_FILENAME];
const HUB_PACKAGE_NON_CONFIG_KEYS = new Set(["imports", "scripts"]);

const policies = JSON.parse(hwpGetWritePortPoliciesJson());
export const MESSAGE_REPO_WRITE_PORTS = new Map(policies.message);
export const PAGE_REPO_WRITE_PORTS = new Map(policies.page);

const REPOSITORY_CLASSES = new Set(["PostgresMessageRepository", "PostgresPageRepository"]);
const ALL_MUTATING_METHOD_NAMES = new Set([...MESSAGE_REPO_WRITE_PORTS.keys(), ...PAGE_REPO_WRITE_PORTS.keys()]);

const parseMbtEnvelope = (raw) => {
  const envelope = JSON.parse(raw);
  if (!envelope.ok) throw new Error(envelope.error);
  return envelope.value;
};

function resolveRepositoryClass(type, seen = new Set()) {
  if (!type || seen.has(type)) return null;
  seen.add(type);
  const sym = type.getSymbol?.() ?? type.aliasSymbol;
  if (sym && REPOSITORY_CLASSES.has(sym.name)) return sym.name;
  if (type.isUnionOrIntersection?.()) {
    for (const member of type.types) {
      const hit = resolveRepositoryClass(member, seen);
      if (hit) return hit;
    }
  }
  for (const base of type.getBaseTypes?.() ?? []) {
    const hit = resolveRepositoryClass(base, seen);
    if (hit) return hit;
  }
  return null;
}

const lineOf = (sf, node) => sf.getLineAndCharacterOfPosition(node.getStart(sf)).line + 1;

function bindingElementPropName(el) {
  if (el.propertyName) {
    return ts.isIdentifier(el.propertyName) || ts.isStringLiteral(el.propertyName) ? el.propertyName.text : null;
  }
  return ts.isIdentifier(el.name) ? el.name.text : null;
}

function typeNodeMayResolveToAnyOrUnknown(typeNode) {
  const isConst = ts.isTypeReferenceNode(typeNode) && ts.isIdentifier(typeNode.typeName) && typeNode.typeName.text === "const";
  return (
    typeNode.kind === ts.SyntaxKind.AnyKeyword ||
    typeNode.kind === ts.SyntaxKind.UnknownKeyword ||
    (ts.isTypeReferenceNode(typeNode) && !isConst) ||
    ts.isTypeQueryNode(typeNode) ||
    ts.isIndexedAccessTypeNode(typeNode) ||
    ts.isConditionalTypeNode(typeNode) ||
    ts.isParenthesizedTypeNode(typeNode) ||
    ts.isUnionTypeNode(typeNode) ||
    ts.isIntersectionTypeNode(typeNode) ||
    ts.isImportTypeNode(typeNode)
  );
}

export function analyzeProgramHubWritePorts(program, hubSrcDir) {
  const checker = program.getTypeChecker();
  const normalizedHubSrc = resolve(hubSrcDir).replaceAll("\\", "/");
  const events = [];
  let filesScanned = 0;

  for (const sf of program.getSourceFiles()) {
    if (sf.isDeclarationFile) continue;
    const abs = resolve(sf.fileName).replaceAll("\\", "/");
    if (!abs.startsWith(`${normalizedHubSrc}/`)) continue;
    const rel = abs.slice(normalizedHubSrc.length + 1);
    if (rel.startsWith("vendor/") || /\.(?:test|spec|e2e)\./u.test(rel)) continue;
    filesScanned += 1;

    function visit(node) {
      if (ts.isPropertyAccessExpression(node) && ALL_MUTATING_METHOD_NAMES.has(node.name.text)) {
        const repoClass = resolveRepositoryClass(checker.getTypeAtLocation(node.expression));
        if (repoClass) events.push({ kind: "member", rel, line: lineOf(sf, node), repoClass, member: node.name.text });
      } else if (ts.isElementAccessExpression(node)) {
        const arg = node.argumentExpression;
        if (ts.isStringLiteral(arg) || ts.isNoSubstitutionTemplateLiteral(arg)) {
          if (ALL_MUTATING_METHOD_NAMES.has(arg.text)) {
            const repoClass = resolveRepositoryClass(checker.getTypeAtLocation(node.expression));
            if (repoClass) events.push({ kind: "member", rel, line: lineOf(sf, node), repoClass, member: arg.text });
          }
        } else if (!ts.isNumericLiteral(arg)) {
          const repoClass = resolveRepositoryClass(checker.getTypeAtLocation(node.expression));
          if (repoClass) events.push({ kind: "dynamic-bracket", rel, line: lineOf(sf, node), repoClass });
        }
      } else if (ts.isVariableDeclaration(node) && ts.isObjectBindingPattern(node.name) && node.initializer) {
        const relevant = node.name.elements.some((el) => el.dotDotDotToken || ALL_MUTATING_METHOD_NAMES.has(bindingElementPropName(el)));
        if (relevant) {
          const repoClass = resolveRepositoryClass(checker.getTypeAtLocation(node.initializer));
          if (repoClass) {
            for (const el of node.name.elements) {
              if (el.dotDotDotToken) events.push({ kind: "rest-destructure", rel, line: lineOf(sf, el), repoClass });
              else {
                const prop = bindingElementPropName(el);
                if (prop) events.push({ kind: "member", rel, line: lineOf(sf, el), repoClass, member: prop });
              }
            }
          }
        }
      } else if (ts.isAsExpression(node) || ts.isTypeAssertionExpression(node)) {
        const tn = node.type;
        const isWidening =
          tn.kind === ts.SyntaxKind.AnyKeyword ||
          tn.kind === ts.SyntaxKind.UnknownKeyword ||
          (typeNodeMayResolveToAnyOrUnknown(tn) && Boolean(checker.getTypeFromTypeNode(tn).flags & (ts.TypeFlags.Any | ts.TypeFlags.Unknown)));
        if (isWidening) {
          const repoClass = resolveRepositoryClass(checker.getTypeAtLocation(node.expression));
          if (repoClass) events.push({ kind: "cast-escape", rel, line: lineOf(sf, node), repoClass });
        }
      }
      ts.forEachChild(node, visit);
    }
    visit(sf);
  }
  return { filesScanned, violations: JSON.parse(hwpEvaluateAccessEventsJson(JSON.stringify(events))) };
}

export function resolveHubTypecheckCacheDir(env = processEnv, home = os.homedir()) {
  return parseMbtEnvelope(hwpResolveCacheDirJson(env.XMATRIX_HUB_TYPECHECK_CACHE_DIR ?? "", home));
}

export function resolveHubTypecheckCacheMode(env = processEnv) {
  return parseMbtEnvelope(hwpResolveCacheModeJson(env.XMATRIX_HUB_TYPECHECK_CACHE_MODE ?? ""));
}

function readFileOrNull(filePath, encoding) {
  try {
    return encoding ? readFileSync(filePath, encoding) : readFileSync(filePath);
  } catch (error) {
    if (error && typeof error === "object" && (error.code === "ENOENT" || error.code === "ENOTDIR")) return null;
    throw error;
  }
}

function isExistingFile(filePath) {
  try {
    return statSync(filePath).isFile();
  } catch (error) {
    if (error && typeof error === "object" && (error.code === "ENOENT" || error.code === "ENOTDIR")) return false;
    throw error;
  }
}

function writeCacheFileAtomically(filePath, content) {
  const tempPath = join(dirname(filePath), `.${basename(filePath)}.${pid}.${randomBytes(6).toString("hex")}.tmp`);
  try {
    writeFileSync(tempPath, content, { encoding: "utf8", flag: "wx" });
    renameSync(tempPath, filePath);
  } catch (error) {
    rmSync(tempPath, { force: true });
    throw error;
  }
}

function stringifyCanonicalPackageJson(raw, ignoredKeys) {
  try {
    const parsed = JSON.parse(raw.toString("utf8"));
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      const replacer = (key, val) => {
        if (!val || typeof val !== "object" || Array.isArray(val)) return val;
        return Object.fromEntries(
          Object.keys(val)
            .filter((k) => key !== "" || !ignoredKeys.has(k))
            .sort()
            .map((k) => [k, val[k]]),
        );
      };
      return `canonical:${JSON.stringify(parsed, replacer)}`;
    }
  } catch {
    // fail closed to raw bytes on malformed JSON
  }
  return null;
}

export function computeHubTypecheckConfigFingerprint({ rootDir = HUB_REPO_ROOT } = {}) {
  const hash = createHash("sha256");
  hash.update(`schema:${CACHE_SCHEMA_VERSION}\nts:${ts.version}\n`);
  for (const filePath of [
    join(rootDir, "tsconfig.base.json"),
    join(rootDir, "pnpm-lock.yaml"),
    join(rootDir, "packages", "hub", "tsconfig.json"),
    join(rootDir, "scripts", "check-hub-db-write-ports.mjs"),
    join(rootDir, "scripts", "generated", "scripts_bundle.js"),
  ]) {
    hash.update(`file:${relative(rootDir, filePath).replaceAll("\\", "/")}\0`);
    hash.update(readFileOrNull(filePath) ?? "<missing>");
    hash.update("\0");
  }
  const hubPkgPath = join(rootDir, "packages", "hub", "package.json");
  hash.update("pkg:packages/hub/package.json\0");
  const pkgRaw = readFileOrNull(hubPkgPath);
  const canonical = pkgRaw === null ? "<missing>" : stringifyCanonicalPackageJson(pkgRaw, HUB_PACKAGE_NON_CONFIG_KEYS);
  hash.update(canonical ?? Buffer.concat([Buffer.from("raw:"), pkgRaw]));
  hash.update("\0");
  return hash.digest("hex");
}

export function fingerprintHubTypecheckCache(cacheDir) {
  if (!cacheDir) return "empty";
  const entries = CACHE_FILENAMES.map((name) => ({ name, content: readFileOrNull(join(cacheDir, name)) })).filter((e) => e.content !== null);
  if (entries.length === 0) return "empty";
  const digest = createHash("sha256");
  for (const { name, content } of entries) digest.update(name).update("\0").update(content).update("\0");
  return digest.digest("hex");
}

function parseHubTsConfig(rootDir) {
  const hubDir = resolve(rootDir, "packages", "hub");
  const cfgPath = join(hubDir, "tsconfig.json");
  const read = ts.readConfigFile(cfgPath, ts.sys.readFile);
  if (read.error) throw new Error(ts.flattenDiagnosticMessageText(read.error.messageText, "\n"));
  return { hubDir, parsed: ts.parseJsonConfigFileContent(read.config, ts.sys, hubDir, undefined, cfgPath) };
}

function createHubCompilerHost(options, hubDir, incremental) {
  const host = incremental ? ts.createIncrementalCompilerHost(options) : ts.createCompilerHost(options);
  host.getCurrentDirectory = () => hubDir;
  return host;
}

export function checkHubDbWritePorts(rootDir = HUB_REPO_ROOT) {
  const { hubDir, parsed } = parseHubTsConfig(rootDir);
  const options = { ...parsed.options, noEmit: true };
  const program = ts.createProgram({ rootNames: parsed.fileNames, options, host: createHubCompilerHost(options, hubDir, false) });
  return analyzeProgramHubWritePorts(program, join(hubDir, "src"));
}

export function checkHubTypecheckAndWritePorts({
  rootDir = HUB_REPO_ROOT,
  cacheDir = resolveHubTypecheckCacheDir(),
  cacheMode = resolveHubTypecheckCacheMode(),
} = {}) {
  const { hubDir, parsed } = parseHubTsConfig(rootDir);
  const useCache = Boolean(cacheDir) && cacheMode !== "off";
  const resolvedCacheDir = useCache ? resolve(cacheDir) : null;
  const buildInfoPath = resolvedCacheDir ? join(resolvedCacheDir, TSBUILDINFO_FILENAME) : null;
  const metaPath = resolvedCacheDir ? join(resolvedCacheDir, META_FILENAME) : null;
  const configFingerprint = useCache ? computeHubTypecheckConfigFingerprint({ rootDir }) : null;

  let cacheStatus = "disabled";
  let invalidationReason = null;
  if (useCache) {
    const rawMeta = isExistingFile(buildInfoPath) ? readFileOrNull(metaPath, "utf8") : null;
    const evalRes = JSON.parse(hwpEvaluateCacheMetaJson(
      cacheMode, isExistingFile(buildInfoPath), rawMeta !== null, rawMeta ?? "",
      CACHE_SCHEMA_VERSION, ts.version, hubDir, resolvedCacheDir, configFingerprint,
    ));
    cacheStatus = evalRes.cacheStatus;
    invalidationReason = evalRes.invalidationReason;
    if (evalRes.clearCache) {
      for (const name of CACHE_FILENAMES) rmSync(join(resolvedCacheDir, name), { force: true });
    }
  }

  const options = useCache
    ? { ...parsed.options, noEmit: true, incremental: true, tsBuildInfoFile: buildInfoPath }
    : { ...parsed.options, noEmit: true };
  const host = createHubCompilerHost(options, hubDir, useCache);
  const startedAt = Date.now();
  const incProgram = useCache ? ts.createIncrementalProgram({ rootNames: parsed.fileNames, options, host }) : null;
  const program = incProgram ? incProgram.getProgram() : ts.createProgram({ rootNames: parsed.fileNames, options, host });
  const diagnostics = ts.getPreEmitDiagnostics(incProgram ?? program);
  const typecheckMs = Date.now() - startedAt;

  if (diagnostics.length > 0) {
    const formattedDiagnostics = ts.formatDiagnostics(diagnostics, {
      getCurrentDirectory: () => resolve(rootDir),
      getCanonicalFileName: (f) => (ts.sys.useCaseSensitiveFileNames ? f : f.toLowerCase()),
      getNewLine: () => "\n",
    }).trim();
    return { ok: false, cacheStatus, invalidationReason, diagnostics, formattedDiagnostics, filesScanned: 0, violations: [], typecheckMs, writePortsMs: 0 };
  }

  const portsStartedAt = Date.now();
  const writePorts = analyzeProgramHubWritePorts(program, join(hubDir, "src"));
  const writePortsMs = Date.now() - portsStartedAt;
  if (writePorts.violations.length > 0) {
    return { ok: false, cacheStatus, invalidationReason, diagnostics: [], formattedDiagnostics: "", filesScanned: writePorts.filesScanned, violations: writePorts.violations, typecheckMs, writePortsMs };
  }

  if (useCache && incProgram) {
    mkdirSync(resolvedCacheDir, { recursive: true });
    incProgram.emit();
    const nextMeta = `${JSON.stringify({ schemaVersion: CACHE_SCHEMA_VERSION, tsVersion: ts.version, hubDir, cacheDir: resolvedCacheDir, configFingerprint })}\n`;
    if (readFileOrNull(metaPath, "utf8") !== nextMeta) writeCacheFileAtomically(metaPath, nextMeta);
  }
  return { ok: true, cacheStatus, invalidationReason, diagnostics: [], formattedDiagnostics: "", filesScanned: writePorts.filesScanned, violations: [], typecheckMs, writePortsMs };
}

function parseFlagValue(args, flag) {
  const index = args.indexOf(flag);
  return index === -1 ? null : (args[index + 1] ?? null);
}

function writeGithubOutput(entries) {
  if (!processEnv.GITHUB_OUTPUT) return;
  appendFileSync(processEnv.GITHUB_OUTPUT, `${Object.entries(entries).map(([k, v]) => `${k}=${v}`).join("\n")}\n`, "utf8");
}

function runCli() {
  const args = argv.slice(2);
  if (args.includes("--fingerprint")) {
    const dir = parseFlagValue(args, "--dir");
    if (!dir) throw new Error("--fingerprint requires --dir <path>");
    const fingerprint = fingerprintHubTypecheckCache(dir);
    if (args.includes("--github-output")) writeGithubOutput({ fingerprint });
    else console.log(fingerprint);
    return;
  }
  if (args.includes("--check-dirty")) {
    const dir = parseFlagValue(args, "--dir");
    if (!dir) throw new Error("--check-dirty requires --dir <path>");
    const fingerprint = fingerprintHubTypecheckCache(dir);
    const dirty = fingerprint !== "empty" && fingerprint !== (parseFlagValue(args, "--before") ?? "");
    if (args.includes("--github-output")) writeGithubOutput({ dirty: String(dirty), fingerprint });
    else console.log(`dirty=${dirty} fingerprint=${fingerprint}`);
    return;
  }
  if (args.includes("--typecheck")) {
    const outcome = checkHubTypecheckAndWritePorts();
    if (outcome.formattedDiagnostics) console.error(outcome.formattedDiagnostics);
    for (const e of outcome.violations) console.error(`[${e.rule}] ${e.file}:${e.line}: ${e.message}`);
    if (!outcome.ok) exit(1);
    const cacheNote = outcome.invalidationReason ? `${outcome.cacheStatus}:${outcome.invalidationReason}` : outcome.cacheStatus;
    console.log(`OK: Hub typecheck (${outcome.typecheckMs}ms, cache=${cacheNote}) and DB write-port closure (${outcome.writePortsMs}ms across ${outcome.filesScanned} Hub source files) verified`);
    return;
  }
  const startedAt = Date.now();
  const outcome = checkHubDbWritePorts();
  for (const e of outcome.violations) console.error(`[${e.rule}] ${e.file}:${e.line}: ${e.message}`);
  if (outcome.violations.length > 0) exit(1);
  console.log(`OK: Hub/DB write-port closure verified across ${outcome.filesScanned} Hub source files in ${Date.now() - startedAt}ms`);
}

if (argv[1] && resolve(argv[1]) === fileURLToPath(import.meta.url)) {
  runCli();
}
