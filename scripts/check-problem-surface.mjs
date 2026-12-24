#!/usr/bin/env node
/**
 * Compile-time AST guard for the problem-surface non-leakage boundary.
 *
 * `OpaqueErrorCode` / `OpaqueFailureReason` in `@xmatrix/protocol` make `tsc`
 * reject direct rendering of typed error codes at compile time. This script
 * closes the remaining static escape hatches across `apps/web/src/**` and
 * `packages/protocol/src/**`:
 *
 *   1. Forbids `rawErrorCodeForTransport` / `rawFailureReasonForTransport` in
 *      `apps/web/src/**` (those are strictly for protocol/DB/Hub/tests).
 *   2. Restricts `detailsErrorCodeText` in `apps/web/src/**` to explicitly
 *      sanctioned folded-Details / diagnostic-log components, and forbids
 *      passing it to `title` / `aria-label` attributes.
 *   3. Forbids escape-hatch unboxing (`as string`, `as unknown as string`,
 *      `String(...)`) of `.restReason`, `.errorCode`, `.failureCode`,
 *      `.stopFailureCode`, `.failureReason`, `rejection.code`, `preview.code`,
 *      or matching local identifiers in `apps/web/src/**`.
 *   4. Forbids direct JSX text or `title=` / `aria-label=` rendering of raw
 *      `.restReason`, `.errorCode`, `.failureCode`, `.stopFailureCode`, or
 *      `wakeFailureReason` in `apps/web/src/**`.
 *   5. Forbids `Cause (${...})` parenthesized error-code interpolation in
 *      `packages/protocol/src/**` and `apps/web/src/**`.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";
import {
  isStaticCacheReadOnly,
  openStaticFileCache,
  resolveStaticCacheDir,
  sha256Text,
} from "./static-file-cache.mjs";

export const DETAILS_ALLOWLIST = new Set([
  "apps/web/src/components/dashboard/channel-details-agents.tsx",
  "apps/web/src/components/dashboard/machine-offline-notice.tsx",
  "apps/web/src/components/dashboard/invocation-inspector-panel.tsx",
  "apps/web/src/components/dashboard/problem-card.tsx",
  "apps/web/src/components/dashboard/routing-decision-board.tsx",
  "apps/web/src/components/dashboard/startup-failure-problem.tsx",
  "apps/web/src/components/dashboard/support-handoff-card.tsx",
  "apps/web/src/components/dashboard/workspace-shell-recovered.tsx",
]);

const TRANSPORT_UNBOXERS = new Set([
  "rawErrorCodeForTransport",
  "rawFailureReasonForTransport",
]);

const SENSITIVE_PROPS = new Set([
  "restReason",
  "errorCode",
  "failureCode",
  "stopFailureCode",
  "failureReason",
]);

const SENSITIVE_IDENTIFIERS = new Set([
  "restReason",
  "wakeFailureReason",
  "errorCode",
  "failureCode",
  "stopFailureCode",
]);

const SENSITIVE_CODE_OWNERS = new Set(["rejection", "preview"]);
const FORBIDDEN_JSX_ATTRS = new Set(["title", "aria-label"]);
const SKIPPED = /(?:\.test\.|\.spec\.|\.d\.ts$)/u;
// Sound pre-screen: every AST rule below requires at least one of these
// tokens (or a template literal containing `Cause (`). Skipping files with
// zero matches avoids parsing ~97% of clean files without weakening any rule.
const WEB_CANDIDATE_RE =
  /Cause\s*\(|rawErrorCodeForTransport|rawFailureReasonForTransport|detailsErrorCodeText|restReason|wakeFailureReason|errorCode|failureCode|stopFailureCode|failureReason|\b(?:rejection|preview)\b/u;
const PROTOCOL_CANDIDATE_RE = /Cause\s*\(/u;

function unwrapParens(node) {
  let cur = node;
  while (ts.isParenthesizedExpression(cur)) cur = cur.expression;
  return cur;
}

function isSensitiveCodeExpr(node) {
  const expr = unwrapParens(node);
  if (ts.isIdentifier(expr)) return SENSITIVE_IDENTIFIERS.has(expr.text);
  if (ts.isPropertyAccessExpression(expr)) {
    const prop = expr.name.text;
    if (SENSITIVE_PROPS.has(prop)) return true;
    if (prop === "code" && ts.isIdentifier(expr.expression) && SENSITIVE_CODE_OWNERS.has(expr.expression.text)) {
      return true;
    }
  }
  return false;
}

function isAsStringCast(node) {
  if (!ts.isAsExpression(node)) return false;
  return node.type.kind === ts.SyntaxKind.StringKeyword;
}

function innerOfCast(node) {
  let cur = unwrapParens(node);
  while (ts.isAsExpression(cur)) cur = unwrapParens(cur.expression);
  return cur;
}

function lineOf(sf, pos) {
  return sf.getLineAndCharacterOfPosition(pos).line + 1;
}

function containsCallTo(node, name) {
  let found = false;
  function walk(n) {
    if (found) return;
    if (ts.isCallExpression(n) && ts.isIdentifier(n.expression) && n.expression.text === name) {
      found = true;
      return;
    }
    ts.forEachChild(n, walk);
  }
  walk(node);
  return found;
}

/** Inspect one source file and return a list of violations. */
export function checkProblemSurfaceSource(relPath, text) {
  const normalized = relPath.split(path.sep).join("/");
  const isWeb = normalized.startsWith("apps/web/src/");
  const isProtocol = normalized.startsWith("packages/protocol/src/");
  if (!isWeb && !isProtocol) return [];
  if (isWeb ? !WEB_CANDIDATE_RE.test(text) : !PROTOCOL_CANDIDATE_RE.test(text)) {
    return [];
  }

  const kind = normalized.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS;
  const sf = ts.createSourceFile(normalized, text, ts.ScriptTarget.Latest, true, kind);
  const violations = [];
  const report = (node, rule, detail) => {
    violations.push({ file: normalized, line: lineOf(sf, node.getStart(sf)), rule, detail });
  };

  function visit(node) {
    // Rule 5: forbid `Cause (${...})` bare code parenthetical in protocol & web.
    if (ts.isTemplateExpression(node) && /(?:^|\s)Cause\s*\($/u.test(node.head.text)) {
      report(node, "no-cause-parenthesized-code", "Do not interpolate raw error codes into `Cause (${code})`; keep codes in Details.");
    }

    if (isWeb) {
      // Rule 1 & 2: restricted calls.
      if (ts.isCallExpression(node) && ts.isIdentifier(node.expression)) {
        const callee = node.expression.text;
        if (TRANSPORT_UNBOXERS.has(callee)) {
          report(node, "no-transport-unbox-in-web", `\`${callee}\` is forbidden in apps/web/src; use failureReasonCopy / launchFailureCopy / rebornFailureCopy / routingFailureCopy.`);
        } else if (callee === "detailsErrorCodeText" && !DETAILS_ALLOWLIST.has(normalized)) {
          report(node, "details-only-allowlist", "`detailsErrorCodeText` may only be called inside sanctioned folded-Details components.");
        } else if (callee === "String" && node.arguments.length === 1 && isSensitiveCodeExpr(node.arguments[0])) {
          report(node, "no-string-unbox", "Do not unbox an opaque error code or failure reason with `String(...)` in Web UI.");
        }
      }

      // Rule 3: forbid `as string` / `as unknown as string` escape hatches on sensitive expressions.
      if (isAsStringCast(node) && isSensitiveCodeExpr(innerOfCast(node))) {
        report(node, "no-as-string-escape", "Do not bypass `OpaqueErrorCode` / `OpaqueFailureReason` with `as string`.");
      }

      // Rule 4a: forbid direct JSX child rendering of raw sensitive expressions.
      if (ts.isJsxExpression(node) && node.expression && !ts.isJsxAttribute(node.parent)) {
        if (isSensitiveCodeExpr(node.expression)) {
          report(node, "no-raw-code-in-jsx", "Do not render a raw error code or failure reason directly in JSX.");
        }
      }

      // Rule 4b: forbid sensitive expressions or `detailsErrorCodeText` inside `title=` / `aria-label=`.
      if (ts.isJsxAttribute(node) && ts.isIdentifier(node.name) && FORBIDDEN_JSX_ATTRS.has(node.name.text)) {
        if (node.initializer && ts.isJsxExpression(node.initializer) && node.initializer.expression) {
          if (isSensitiveCodeExpr(node.initializer.expression)) {
            report(node, "no-raw-code-in-tooltip", `Do not pass a raw error code or failure reason to \`${node.name.text}\`.`);
          } else if (containsCallTo(node.initializer.expression, "detailsErrorCodeText")) {
            report(node, "no-details-code-in-tooltip", `Do not expose \`detailsErrorCodeText\` in \`${node.name.text}\`; keep it in folded Details.`);
          }
        }
      }
    }

    ts.forEachChild(node, visit);
  }

  visit(sf);
  return violations;
}

function collectSourceFiles(rootDir) {
  if (!fs.existsSync(rootDir)) return [];
  const entries = fs.readdirSync(rootDir, { recursive: true, withFileTypes: true });
  return entries
    .filter((ent) => ent.isFile() && /\.tsx?$/u.test(ent.name))
    .map((ent) => path.join(ent.parentPath ?? rootDir, ent.name))
    .filter((full) => !/(?:^|[\\/])(?:node_modules|dist|\.next)(?:[\\/]|$)/u.test(full) && !SKIPPED.test(full));
}

export function checkProblemSurfaceTree(repoRoot, {
  cacheDir = resolveStaticCacheDir(),
  readOnly = isStaticCacheReadOnly(),
} = {}) {
  const files = [
    ...collectSourceFiles(path.join(repoRoot, "apps/web/src")),
    ...collectSourceFiles(path.join(repoRoot, "packages/protocol/src")),
  ].sort();
  const cache = openStaticFileCache({
    scriptPath: fileURLToPath(import.meta.url),
    name: "problem-surface",
    cacheDir,
    readOnly,
    extraParts: [ts.version],
  });
  const violations = [];
  for (const file of files) {
    const rel = path.relative(repoRoot, file).split(path.sep).join("/");
    const text = fs.readFileSync(file, "utf8");
    const digest = cache.enabled ? sha256Text(text) : null;
    if (digest && cache.cached.get(rel)?.sha256 === digest) {
      cache.nextEntries.set(rel, { sha256: digest });
      continue;
    }
    const fileViolations = checkProblemSurfaceSource(rel, text);
    if (fileViolations.length === 0) {
      if (digest) cache.nextEntries.set(rel, { sha256: digest });
    } else {
      violations.push(...fileViolations);
    }
  }
  if (violations.length === 0) cache.save();
  return { fileCount: files.length, violations };
}

function main() {
  const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
  const { fileCount, violations } = checkProblemSurfaceTree(repoRoot);
  if (violations.length > 0) {
    for (const v of violations) {
      console.error(`${v.file}:${v.line}: [${v.rule}] ${v.detail}`);
    }
    process.exitCode = 1;
    return;
  }
  console.log(`OK: problem-surface AST guard passed (${fileCount} files checked, 0 bare-code leaks)`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
