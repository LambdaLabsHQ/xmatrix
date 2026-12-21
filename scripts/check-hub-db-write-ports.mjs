#!/usr/bin/env node
/**
 * TypeScript TypeChecker symbol-provenance write-port closure gate for
 * Hub -> PostgreSQL single-writer boundaries (`scripts/check-hub-db-write-ports.mjs`).
 *
 * Uses the real TypeScript Compiler API (`ts.createProgram` + `ts.TypeChecker`)
 * to enforce closed write ownership across `packages/hub/src/**` for both
 * `PostgresMessageRepository` and `PostgresPageRepository`:
 *   1. Every mutating method may be accessed ONLY by its authorized owner module(s).
 *   2. Rejects escape hatches on repository instances:
 *      - destructuring unauthorized mutating methods (`const { append } = repo`)
 *      - bracket/computed property access (`repo["append"]`, `repo[key]`)
 *      - type-assertion widening (`repo as any`, `repo as unknown`)
 */
import { dirname, join, resolve } from "node:path";
import { argv, exit } from "node:process";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const HUB_REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");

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

    function checkMemberAccess(repoClass, memberName, node) {
      const policy = REPOSITORY_POLICIES.get(repoClass);
      const allowed = policy?.get(memberName);
      if (!allowed) return;
      if (!allowed.includes(rel)) {
        violations.push({
          file: `packages/hub/src/${rel}`,
          line: lineOf(sf, node),
          rule: "unauthorized-write-port",
          message: `${repoClass}.${memberName} is closed to [${allowed.join(", ")}]; unauthorized access in ${rel}.`,
        });
      }
    }

    function visit(node) {
      // 1. Direct property access: repo.append, repo.edit, etc.
      if (ts.isPropertyAccessExpression(node)) {
        const repoClass = resolveRepositoryClass(checker.getTypeAtLocation(node.expression));
        if (repoClass) {
          checkMemberAccess(repoClass, node.name.text, node);
        }
      }

      // 2. Computed/bracket access on a repository instance: repo["append"] or repo[key].
      if (ts.isElementAccessExpression(node)) {
        const repoClass = resolveRepositoryClass(checker.getTypeAtLocation(node.expression));
        if (repoClass) {
          const arg = node.argumentExpression;
          if (ts.isStringLiteral(arg) || ts.isNoSubstitutionTemplateLiteral(arg)) {
            checkMemberAccess(repoClass, arg.text, node);
          } else {
            violations.push({
              file: `packages/hub/src/${rel}`,
              line: lineOf(sf, node),
              rule: "dynamic-write-port-access",
              message: `Dynamic bracket access on ${repoClass} is forbidden (bypasses static write-port closure).`,
            });
          }
        }
      }

      // 3. Destructuring a repository instance: const { append } = repo.
      if (ts.isVariableDeclaration(node) && ts.isObjectBindingPattern(node.name) && node.initializer) {
        const repoClass = resolveRepositoryClass(checker.getTypeAtLocation(node.initializer));
        if (repoClass) {
          for (const el of node.name.elements) {
            if (el.dotDotDotToken) {
              violations.push({
                file: `packages/hub/src/${rel}`,
                line: lineOf(sf, el),
                rule: "rest-destructure-write-port",
                message: `Rest-destructuring ${repoClass} is forbidden (bypasses static write-port closure).`,
              });
              continue;
            }
            const propName = el.propertyName
              ? (ts.isIdentifier(el.propertyName) || ts.isStringLiteral(el.propertyName) ? el.propertyName.text : null)
              : (ts.isIdentifier(el.name) ? el.name.text : null);
            if (propName) checkMemberAccess(repoClass, propName, el);
          }
        }
      }

      // 4. Widening type assertions on repository instances: (repo as any) / (repo as unknown).
      if (ts.isAsExpression(node) || ts.isTypeAssertionExpression(node)) {
        const repoClass = resolveRepositoryClass(checker.getTypeAtLocation(node.expression));
        if (repoClass) {
          const targetType = checker.getTypeAtLocation(node);
          if (targetType.flags & (ts.TypeFlags.Any | ts.TypeFlags.Unknown)) {
            violations.push({
              file: `packages/hub/src/${rel}`,
              line: lineOf(sf, node),
              rule: "repository-cast-escape",
              message: `Casting ${repoClass} to any/unknown is forbidden (bypasses static write-port closure).`,
            });
          }
        }
      }

      ts.forEachChild(node, visit);
    }

    visit(sf);
  }

  return { filesScanned, violations };
}

export function checkHubDbWritePorts(rootDir = HUB_REPO_ROOT) {
  const hubDir = join(rootDir, "packages", "hub");
  const cfgPath = join(hubDir, "tsconfig.json");
  const read = ts.readConfigFile(cfgPath, ts.sys.readFile);
  if (read.error) {
    throw new Error(ts.flattenDiagnosticMessageText(read.error.messageText, "\n"));
  }
  const parsed = ts.parseJsonConfigFileContent(read.config, ts.sys, hubDir);
  const program = ts.createProgram(parsed.fileNames, { ...parsed.options, noEmit: true });
  return analyzeProgramHubWritePorts(program, join(hubDir, "src"));
}

function runCli() {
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
