#!/usr/bin/env node
/**
 * TypeScript TypeChecker symbol-provenance write-port closure gate and unified
 * incremental Hub typechecker (`scripts/check-hub-db-write-ports.mjs`).
 *
 * Uses the real TypeScript Compiler API (`ts.createProgram` /
 * `ts.createIncrementalProgram` + `ts.TypeChecker`) to enforce closed write
 * ownership across `packages/hub/src/**` for both `PostgresMessageRepository`
 * and `PostgresPageRepository`:
 *   1. Every mutating method may be accessed ONLY by its authorized owner module(s).
 *   2. Rejects escape hatches on repository instances:
 *      - destructuring unauthorized mutating methods (`const { append } = repo`)
 *      - bracket/computed property access (`repo["append"]`, `repo[key]`)
 *      - type-assertion widening (`repo as any`, `repo as unknown`)
 *
 * When invoked with `--typecheck`, validates `packages/hub/tsconfig.json`
 * (`noEmit: true`) and runs write-port closure on the exact same `ts.Program`
 * with optional fail-closed incremental caching (`XMATRIX_HUB_TYPECHECK_CACHE_DIR`).
 */
import { createHash, randomBytes } from "node:crypto";
import {
  appendFileSync,
  mkdirSync,
  readFileSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import os from "node:os";
import { basename, dirname, join, relative, resolve } from "node:path";
import { argv, env as processEnv, exit, pid } from "node:process";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const HUB_REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const CACHE_SCHEMA_VERSION = 1;
const META_FILENAME = "meta.json";
const TSBUILDINFO_FILENAME = "tsconfig.tsbuildinfo";
const CACHE_FILENAMES = [META_FILENAME, TSBUILDINFO_FILENAME];

const MSG_AUTH = "postgres-message-authority.ts";
const PAGE_DO = "page-session-do.ts";
const PAGE_ROUTES = "index-routes-pages.ts";

// Every mutating method of PostgresMessageRepository and its sole authorized caller(s) in packages/hub/src/.
export const MESSAGE_REPO_WRITE_PORTS = new Map([
  ["append", [MSG_AUTH]],
  ["edit", [MSG_AUTH]],
  ["prepareAppend", [MSG_AUTH]],
  ["reconcileAppend", [MSG_AUTH]],
  ["reserveAppendSequence", [MSG_AUTH]],
  ["updatePrepared", [MSG_AUTH]],
  ["applyDocumentPatchBatch", [MSG_AUTH]],
  ["applyDocumentPatchBatchInTx", [MSG_AUTH]],
  ["undoBlockRevision", [MSG_AUTH]],
  ["moveMessage", [MSG_AUTH]],
  ["revertMessageMove", [MSG_AUTH]],
  ["mutateCollection", [MSG_AUTH]],
  ["settleQuestionnaire", [MSG_AUTH]],
  ["annotateAsSystem", [MSG_AUTH]],
  ["patchSystemAnnotation", [MSG_AUTH]],
  ["repairSenderSnapshots", [MSG_AUTH]],
  ["tombstone", [MSG_AUTH]],
  ["acknowledge", [MSG_AUTH]],
  ["lockDocumentRevisionInTx", ["channel-document-comments-store.ts", "document-transactions.ts"]],
]);

// Every mutating method of PostgresPageRepository and its authorized owner module(s) in packages/hub/src/.
export const PAGE_REPO_WRITE_PORTS = new Map([
  ["edit", [PAGE_DO]],
  ["remove", [PAGE_DO]],
  ["reopenCoWriting", [PAGE_DO]],
  ["editInTransaction", ["document-transactions.ts"]],
  ["importNotionPages", ["notion-migration.ts"]],
  ["create", [PAGE_ROUTES, "index-routes-page-git.ts", "memory-organizer.ts"]],
  ["update", [PAGE_ROUTES, "space-dream.ts"]],
  ["promote", [PAGE_ROUTES]],
  ["purge", [PAGE_ROUTES]],
  ["publish", [PAGE_ROUTES]],
  ["addGuests", [PAGE_ROUTES]],
  ["removeGuest", [PAGE_ROUTES]],
  ["unlink", [PAGE_ROUTES]],
  ["unlinkPage", [PAGE_ROUTES]],
  ["createComment", [PAGE_ROUTES]],
  ["replyComment", [PAGE_ROUTES]],
  ["updateComment", [PAGE_ROUTES]],
  ["endCoWriting", [PAGE_ROUTES]],
  ["setSummary", [PAGE_ROUTES]],
  ["markOverviewSeen", [PAGE_ROUTES]],
  ["markRead", [PAGE_ROUTES]],
  ["markResultHandled", [PAGE_ROUTES]],
  ["reviewSuggestions", [PAGE_ROUTES]],
  ["recordSummary", ["page-summary-answer.ts"]],
  ["recordCursorTrail", [PAGE_ROUTES, "page-session-client.ts"]],
  ["startCoWriting", [PAGE_ROUTES, "page-change-delivery.ts"]],
  ["startDream", ["space-dream.ts"]],
  ["recordDream", ["space-dream.ts"]],
  ["setDreamProposalState", ["space-dream.ts"]],
  ["startBriefing", ["page-briefing.ts"]],
  ["recordBriefing", ["page-briefing.ts"]],
  ["noteBriefingReader", ["page-briefing.ts"]],
  ["takeBriefingReader", ["page-briefing.ts"]],
  ["briefingReaderDueAt", ["page-briefing.ts"]],
  ["linkReferences", ["product-message-post-commit.ts"]],
  ["link", [
    "github-pre-review.ts",
    PAGE_ROUTES,
    "memory-organizer.ts",
    "norn-branches.ts",
    "norn-page-programs.ts",
    "page-change-delivery.ts",
    "space-dream.ts",
  ]],
]);

const REPOSITORY_POLICIES = new Map([
  ["PostgresMessageRepository", MESSAGE_REPO_WRITE_PORTS],
  ["PostgresPageRepository", PAGE_REPO_WRITE_PORTS],
]);

const ALL_MUTATING_METHOD_NAMES = new Set([
  ...MESSAGE_REPO_WRITE_PORTS.keys(),
  ...PAGE_REPO_WRITE_PORTS.keys(),
]);

function resolveRepositoryClass(type, seen = new Set()) {
  if (!type || seen.has(type)) return null;
  seen.add(type);
  const sym = type.getSymbol?.() ?? type.aliasSymbol;
  if (sym && REPOSITORY_POLICIES.has(sym.name)) return sym.name;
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

function lineOf(sf, node) {
  return sf.getLineAndCharacterOfPosition(node.getStart(sf)).line + 1;
}

function bindingElementPropName(el) {
  if (el.propertyName) {
    return ts.isIdentifier(el.propertyName) || ts.isStringLiteral(el.propertyName)
      ? el.propertyName.text
      : null;
  }
  return ts.isIdentifier(el.name) ? el.name.text : null;
}

function isConstTypeNode(typeNode) {
  return (
    ts.isTypeReferenceNode(typeNode)
    && ts.isIdentifier(typeNode.typeName)
    && typeNode.typeName.text === "const"
  );
}

function typeNodeMayResolveToAnyOrUnknown(typeNode) {
  return (
    typeNode.kind === ts.SyntaxKind.AnyKeyword
    || typeNode.kind === ts.SyntaxKind.UnknownKeyword
    || (ts.isTypeReferenceNode(typeNode) && !isConstTypeNode(typeNode))
    || ts.isTypeQueryNode(typeNode)
    || ts.isIndexedAccessTypeNode(typeNode)
    || ts.isConditionalTypeNode(typeNode)
    || ts.isParenthesizedTypeNode(typeNode)
    || ts.isUnionTypeNode(typeNode)
    || ts.isIntersectionTypeNode(typeNode)
    || ts.isImportTypeNode(typeNode)
  );
}

export function analyzeProgramHubWritePorts(program, hubSrcDir) {
  const checker = program.getTypeChecker();
  const normalizedHubSrc = resolve(hubSrcDir).replaceAll("\\", "/");
  const violations = [];
  let filesScanned = 0;

  for (const sf of program.getSourceFiles()) {
    if (sf.isDeclarationFile) continue;
    const abs = resolve(sf.fileName).replaceAll("\\", "/");
    if (!abs.startsWith(`${normalizedHubSrc}/`)) continue;
    const rel = abs.slice(normalizedHubSrc.length + 1);
    if (rel.startsWith("vendor/") || /\.(?:test|spec|e2e)\./u.test(rel)) continue;
    filesScanned += 1;

    function addViolation(node, rule, message) {
      violations.push({
        file: `packages/hub/src/${rel}`,
        line: lineOf(sf, node),
        rule,
        message,
      });
    }

    function checkMemberAccess(repoClass, memberName, node) {
      const policy = REPOSITORY_POLICIES.get(repoClass);
      const allowed = policy?.get(memberName);
      if (!allowed) return;
      if (!allowed.includes(rel)) {
        addViolation(
          node,
          "unauthorized-write-port",
          `${repoClass}.${memberName} is closed to [${allowed.join(", ")}]; unauthorized access in ${rel}.`,
        );
      }
    }

    function visit(node) {
      // 1. Direct property access: repo.append, repo.edit, etc.
      // Equivalent pre-screen: non-mutating property names can never trip a write-port rule.
      if (ts.isPropertyAccessExpression(node)) {
        if (ALL_MUTATING_METHOD_NAMES.has(node.name.text)) {
          const repoClass = resolveRepositoryClass(checker.getTypeAtLocation(node.expression));
          if (repoClass) {
            checkMemberAccess(repoClass, node.name.text, node);
          }
        }
      } else if (ts.isElementAccessExpression(node)) {
        // 2. Computed/bracket access on a repository instance: repo["append"] or repo[key].
        const arg = node.argumentExpression;
        const isStaticString = ts.isStringLiteral(arg) || ts.isNoSubstitutionTemplateLiteral(arg);
        if (isStaticString) {
          if (ALL_MUTATING_METHOD_NAMES.has(arg.text)) {
            const repoClass = resolveRepositoryClass(checker.getTypeAtLocation(node.expression));
            if (repoClass) {
              checkMemberAccess(repoClass, arg.text, node);
            }
          }
        } else if (!ts.isNumericLiteral(arg)) {
          const repoClass = resolveRepositoryClass(checker.getTypeAtLocation(node.expression));
          if (repoClass) {
            addViolation(
              node,
              "dynamic-write-port-access",
              `Dynamic bracket access on ${repoClass} is forbidden (bypasses static write-port closure).`,
            );
          }
        }
      } else if (ts.isVariableDeclaration(node) && ts.isObjectBindingPattern(node.name) && node.initializer) {
        // 3. Destructuring a repository instance: const { append } = repo.
        let relevant = false;
        for (const el of node.name.elements) {
          if (el.dotDotDotToken) {
            relevant = true;
            break;
          }
          const propName = bindingElementPropName(el);
          if (propName && ALL_MUTATING_METHOD_NAMES.has(propName)) {
            relevant = true;
            break;
          }
        }
        if (relevant) {
          const repoClass = resolveRepositoryClass(checker.getTypeAtLocation(node.initializer));
          if (repoClass) {
            for (const el of node.name.elements) {
              if (el.dotDotDotToken) {
                addViolation(
                  el,
                  "rest-destructure-write-port",
                  `Rest-destructuring ${repoClass} is forbidden (bypasses static write-port closure).`,
                );
                continue;
              }
              const propName = bindingElementPropName(el);
              if (propName) checkMemberAccess(repoClass, propName, el);
            }
          }
        }
      } else if (ts.isAsExpression(node) || ts.isTypeAssertionExpression(node)) {
        // 4. Widening type assertions on repository instances: (repo as any) / (repo as unknown).
        // Check target type first so non-any/unknown assertions avoid resolving `node.expression`.
        const typeNode = node.type;
        const isDirectAnyOrUnknown =
          typeNode.kind === ts.SyntaxKind.AnyKeyword
          || typeNode.kind === ts.SyntaxKind.UnknownKeyword;
        const isWideningTarget =
          isDirectAnyOrUnknown
          || (
            typeNodeMayResolveToAnyOrUnknown(typeNode)
            && Boolean(checker.getTypeFromTypeNode(typeNode).flags & (ts.TypeFlags.Any | ts.TypeFlags.Unknown))
          );
        if (isWideningTarget) {
          const repoClass = resolveRepositoryClass(checker.getTypeAtLocation(node.expression));
          if (repoClass) {
            addViolation(
              node,
              "repository-cast-escape",
              `Casting ${repoClass} to any/unknown is forbidden (bypasses static write-port closure).`,
            );
          }
        }
      }

      ts.forEachChild(node, visit);
    }

    visit(sf);
  }

  return { filesScanned, violations };
}

export function resolveHubTypecheckCacheDir(env = processEnv, home = os.homedir()) {
  const raw = env.XMATRIX_HUB_TYPECHECK_CACHE_DIR?.trim();
  if (!raw) return null;
  if (/^\/\.cache(?:\/|$)/u.test(raw)) {
    throw new Error(
      `Refusing root-relative XMATRIX_HUB_TYPECHECK_CACHE_DIR=${JSON.stringify(raw)} `
      + "(likely caused by an empty GitHub Actions `${{ env.HOME }}` expression; expand $HOME in bash or use ~/.cache/...)",
    );
  }
  if (raw === "~") return home;
  if (raw.startsWith("~/")) return join(home, raw.slice(2));
  return raw;
}

export function resolveHubTypecheckCacheMode(env = processEnv) {
  const raw = env.XMATRIX_HUB_TYPECHECK_CACHE_MODE?.trim().toLowerCase();
  if (!raw || raw === "read-write") return "read-write";
  if (raw === "write-only" || raw === "off") return raw;
  throw new Error(
    `Unsupported XMATRIX_HUB_TYPECHECK_CACHE_MODE=${JSON.stringify(env.XMATRIX_HUB_TYPECHECK_CACHE_MODE)} (expected read-write, write-only, or off)`,
  );
}

function readFileOrNull(filePath, encoding) {
  try {
    return encoding ? readFileSync(filePath, encoding) : readFileSync(filePath);
  } catch (error) {
    if (error && typeof error === "object" && (error.code === "ENOENT" || error.code === "ENOTDIR")) {
      return null;
    }
    throw error;
  }
}

function isExistingFile(filePath) {
  try {
    return statSync(filePath).isFile();
  } catch (error) {
    if (error && typeof error === "object" && (error.code === "ENOENT" || error.code === "ENOTDIR")) {
      return false;
    }
    throw error;
  }
}

function writeCacheFileAtomically(filePath, content) {
  const tempPath = join(
    dirname(filePath),
    `.${basename(filePath)}.${pid}.${randomBytes(6).toString("hex")}.tmp`,
  );
  try {
    writeFileSync(tempPath, content, { encoding: "utf8", flag: "wx" });
    renameSync(tempPath, filePath);
  } catch (error) {
    rmSync(tempPath, { force: true });
    throw error;
  }
}

export function computeHubTypecheckConfigFingerprint({ rootDir = HUB_REPO_ROOT } = {}) {
  const hash = createHash("sha256");
  hash.update(`schema:${CACHE_SCHEMA_VERSION}\n`);
  hash.update(`ts:${ts.version}\n`);
  const inputs = [
    join(rootDir, "tsconfig.base.json"),
    join(rootDir, "pnpm-lock.yaml"),
    join(rootDir, "packages", "hub", "tsconfig.json"),
    join(rootDir, "packages", "hub", "package.json"),
    join(rootDir, "scripts", "check-hub-db-write-ports.mjs"),
  ];
  for (const filePath of inputs) {
    const rel = relative(rootDir, filePath).replaceAll("\\", "/");
    hash.update(`file:${rel}\0`);
    hash.update(readFileOrNull(filePath) ?? "<missing>");
    hash.update("\0");
  }
  return hash.digest("hex");
}

export function fingerprintHubTypecheckCache(cacheDir) {
  if (!cacheDir) return "empty";
  const entries = [];
  for (const name of CACHE_FILENAMES) {
    const content = readFileOrNull(join(cacheDir, name));
    if (content !== null) entries.push({ name, content });
  }
  if (entries.length === 0) return "empty";
  const digest = createHash("sha256");
  for (const { name, content } of entries) {
    digest.update(name).update("\0").update(content).update("\0");
  }
  return digest.digest("hex");
}

function clearHubTypecheckCache(cacheDir) {
  for (const name of CACHE_FILENAMES) {
    rmSync(join(cacheDir, name), { force: true });
  }
}

function parseHubTsConfig(rootDir) {
  const hubDir = resolve(rootDir, "packages", "hub");
  const cfgPath = join(hubDir, "tsconfig.json");
  const read = ts.readConfigFile(cfgPath, ts.sys.readFile);
  if (read.error) {
    throw new Error(ts.flattenDiagnosticMessageText(read.error.messageText, "\n"));
  }
  const parsed = ts.parseJsonConfigFileContent(read.config, ts.sys, hubDir, undefined, cfgPath);
  return { hubDir, cfgPath, parsed };
}

function createHubCompilerHost(options, hubDir, incremental) {
  const host = incremental
    ? ts.createIncrementalCompilerHost(options)
    : ts.createCompilerHost(options);
  host.getCurrentDirectory = () => hubDir;
  return host;
}

function formatTsDiagnostics(diagnostics, rootDir) {
  const formatHost = {
    getCurrentDirectory: () => resolve(rootDir),
    getCanonicalFileName: (fileName) => (ts.sys.useCaseSensitiveFileNames ? fileName : fileName.toLowerCase()),
    getNewLine: () => "\n",
  };
  return ts.formatDiagnostics(diagnostics, formatHost).trim();
}

export function checkHubDbWritePorts(rootDir = HUB_REPO_ROOT) {
  const { hubDir, parsed } = parseHubTsConfig(rootDir);
  const options = { ...parsed.options, noEmit: true };
  const host = createHubCompilerHost(options, hubDir, false);
  const program = ts.createProgram({ rootNames: parsed.fileNames, options, host });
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
    if (cacheMode === "write-only") {
      clearHubTypecheckCache(resolvedCacheDir);
      cacheStatus = "write-only";
    } else {
      const rawMeta = isExistingFile(buildInfoPath) ? readFileOrNull(metaPath, "utf8") : null;
      if (rawMeta === null) {
        clearHubTypecheckCache(resolvedCacheDir);
        cacheStatus = "miss";
      } else {
        try {
          const meta = JSON.parse(rawMeta);
          if (meta?.schemaVersion !== CACHE_SCHEMA_VERSION) {
            invalidationReason = "schema-mismatch";
          } else if (meta?.tsVersion !== ts.version) {
            invalidationReason = "ts-version-mismatch";
          } else if (meta?.hubDir !== hubDir) {
            invalidationReason = "hub-dir-mismatch";
          } else if (meta?.cacheDir !== resolvedCacheDir) {
            invalidationReason = "cache-dir-mismatch";
          } else if (meta?.configFingerprint !== configFingerprint) {
            invalidationReason = "config-fingerprint-mismatch";
          } else {
            cacheStatus = "warm";
          }
        } catch {
          invalidationReason = "corrupt-meta";
        }
        if (invalidationReason) {
          clearHubTypecheckCache(resolvedCacheDir);
          cacheStatus = "invalidated";
        }
      }
    }
  }

  const options = useCache
    ? { ...parsed.options, noEmit: true, incremental: true, tsBuildInfoFile: buildInfoPath }
    : { ...parsed.options, noEmit: true };
  const host = createHubCompilerHost(options, hubDir, useCache);

  const startedAt = Date.now();
  const incProgram = useCache
    ? ts.createIncrementalProgram({ rootNames: parsed.fileNames, options, host })
    : null;
  const program = incProgram ? incProgram.getProgram() : ts.createProgram({ rootNames: parsed.fileNames, options, host });

  const diagnostics = incProgram
    ? ts.getPreEmitDiagnostics(incProgram)
    : ts.getPreEmitDiagnostics(program);
  const typecheckMs = Date.now() - startedAt;

  if (diagnostics.length > 0) {
    return {
      ok: false,
      cacheStatus,
      invalidationReason,
      diagnostics,
      formattedDiagnostics: formatTsDiagnostics(diagnostics, rootDir),
      filesScanned: 0,
      violations: [],
      typecheckMs,
      writePortsMs: 0,
    };
  }

  const portsStartedAt = Date.now();
  const writePorts = analyzeProgramHubWritePorts(program, join(hubDir, "src"));
  const writePortsMs = Date.now() - portsStartedAt;

  if (writePorts.violations.length > 0) {
    return {
      ok: false,
      cacheStatus,
      invalidationReason,
      diagnostics: [],
      formattedDiagnostics: "",
      filesScanned: writePorts.filesScanned,
      violations: writePorts.violations,
      typecheckMs,
      writePortsMs,
    };
  }

  if (useCache && incProgram) {
    mkdirSync(resolvedCacheDir, { recursive: true });
    incProgram.emit();
    const nextMeta = `${JSON.stringify({
      schemaVersion: CACHE_SCHEMA_VERSION,
      tsVersion: ts.version,
      hubDir,
      cacheDir: resolvedCacheDir,
      configFingerprint,
    })}\n`;
    if (readFileOrNull(metaPath, "utf8") !== nextMeta) {
      writeCacheFileAtomically(metaPath, nextMeta);
    }
  }

  return {
    ok: true,
    cacheStatus,
    invalidationReason,
    diagnostics: [],
    formattedDiagnostics: "",
    filesScanned: writePorts.filesScanned,
    violations: [],
    typecheckMs,
    writePortsMs,
  };
}

function parseFlagValue(args, flag) {
  const index = args.indexOf(flag);
  if (index === -1) return null;
  return args[index + 1] ?? null;
}

function writeGithubOutput(entries) {
  const outputPath = processEnv.GITHUB_OUTPUT;
  if (!outputPath) return;
  const lines = Object.entries(entries).map(([k, v]) => `${k}=${v}`).join("\n");
  appendFileSync(outputPath, `${lines}\n`, "utf8");
}

function runCli() {
  const args = argv.slice(2);
  if (args.includes("--fingerprint")) {
    const dir = parseFlagValue(args, "--dir");
    if (!dir) throw new Error("--fingerprint requires --dir <path>");
    const fingerprint = fingerprintHubTypecheckCache(dir);
    if (args.includes("--github-output")) {
      writeGithubOutput({ fingerprint });
    } else {
      console.log(fingerprint);
    }
    return;
  }

  if (args.includes("--check-dirty")) {
    const dir = parseFlagValue(args, "--dir");
    if (!dir) throw new Error("--check-dirty requires --dir <path>");
    const before = parseFlagValue(args, "--before") ?? "";
    const fingerprint = fingerprintHubTypecheckCache(dir);
    const dirty = fingerprint !== "empty" && fingerprint !== before;
    if (args.includes("--github-output")) {
      writeGithubOutput({ dirty: String(dirty), fingerprint });
    } else {
      console.log(`dirty=${dirty} fingerprint=${fingerprint}`);
    }
    return;
  }

  if (args.includes("--typecheck")) {
    const outcome = checkHubTypecheckAndWritePorts();
    if (outcome.formattedDiagnostics) {
      console.error(outcome.formattedDiagnostics);
    }
    for (const entry of outcome.violations) {
      console.error(`[${entry.rule}] ${entry.file}:${entry.line}: ${entry.message}`);
    }
    if (!outcome.ok) exit(1);
    const cacheNote = outcome.invalidationReason
      ? `${outcome.cacheStatus}:${outcome.invalidationReason}`
      : outcome.cacheStatus;
    console.log(
      `OK: Hub typecheck (${outcome.typecheckMs}ms, cache=${cacheNote}) and DB write-port closure (${outcome.writePortsMs}ms across ${outcome.filesScanned} Hub source files) verified`,
    );
    return;
  }

  const startedAt = Date.now();
  const outcome = checkHubDbWritePorts();
  for (const entry of outcome.violations) {
    console.error(`[${entry.rule}] ${entry.file}:${entry.line}: ${entry.message}`);
  }
  if (outcome.violations.length > 0) exit(1);
  console.log(
    `OK: Hub/DB write-port closure verified across ${outcome.filesScanned} Hub source files in ${Date.now() - startedAt}ms`,
  );
}

if (argv[1] && resolve(argv[1]) === fileURLToPath(import.meta.url)) {
  runCli();
}
