#!/usr/bin/env node
/**
 * Fast TypeScript AST architectural module-boundary & acyclicity gate
 * (`scripts/check-module-boundaries.mjs`).
 *
 * Uses `ts.preProcessFile` to scan every production TS/JS module under
 * `packages/<pkg>/src` and `apps/<app>/src` in ~1s and enforces:
 *   1. Layered package DAG (P0#1 / P1#5):
 *      - `packages/core-mbt/src` stays a pure verified leaf.
 *      - `packages/protocol/src` never imports `db`, `hub`, `pg`, `react`, or apps.
 *      - `packages/db/src` never imports `hub` or apps.
 *      - `apps/web/src`, `apps/desktop/src`, `apps/chrome-extension/src` never
 *        import server authority (`@xmatrix/db`, `@xmatrix/hub`, `pg`).
 *   2. No cross-package internal `src/` reach-in (`../packages/<other>/src/...`).
 *   3. Acyclic module graphs for `packages/core-mbt/src` and `packages/protocol/src`
 *      (with explicit zero-expansion allowlist for the two existing `page-document.ts`
 *      barrel re-export cycles so zero new cycles can enter).
 */
import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";
import ts from "typescript";
import {
  isStaticCacheReadOnly,
  openStaticFileCache,
  resolveStaticCacheDir,
  sha256Text,
} from "./static-file-cache.mjs";

const defaultRootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

const SOURCE_EXT_RE = /\.(?:ts|tsx|mts|cts|js|jsx|mjs|cjs)$/u;
const TEST_OR_GENERATED_RE = /(?:^|\/)(?:dist|node_modules|generated|test|tests|e2e|__tests__|vendor|playwright)\/|\.(?:test|spec|e2e|d)\./u;

const PACKAGE_BOUNDARY_RULES = [
  {
    id: "core-mbt-pure-leaf",
    fromPrefix: "packages/core-mbt/src/",
    forbiddenSpecifiers: [
      /^@xmatrix\/(?:protocol|db|hub|billing|billing-official|decision-model|web|desktop|chrome-extension)(?:\/|$)/u,
      /^pg(?:\/|$)/u,
      /^react(?:\/|$)/u,
    ],
    message: "packages/core-mbt/src must remain a pure verified leaf package.",
  },
  {
    id: "protocol-runtime-agnostic",
    fromPrefix: "packages/protocol/src/",
    forbiddenSpecifiers: [
      /^@xmatrix\/(?:db|hub|web|desktop|chrome-extension)(?:\/|$)/u,
      /^pg(?:\/|$)/u,
      /^react(?:\/|$)/u,
    ],
    message: "packages/protocol/src must remain runtime-agnostic and never depend on db, hub, pg, react, or apps.",
  },
  {
    id: "db-no-hub-or-apps",
    fromPrefix: "packages/db/src/",
    forbiddenSpecifiers: [
      /^@xmatrix\/(?:hub|web|desktop|chrome-extension)(?:\/|$)/u,
    ],
    message: "packages/db/src must never depend upward on Hub or client apps.",
  },
  {
    id: "web-no-server-authority",
    fromPrefix: "apps/web/src/",
    forbiddenSpecifiers: [
      /^@xmatrix\/(?:db|hub)(?:\/|$)/u,
      /^pg(?:\/|$)/u,
    ],
    message: "P0#1/P1#5: apps/web/src must never import server authority (@xmatrix/db, @xmatrix/hub, or pg).",
  },
  {
    id: "desktop-no-server-authority",
    fromPrefix: "apps/desktop/src/",
    forbiddenSpecifiers: [
      /^@xmatrix\/(?:db|hub)(?:\/|$)/u,
      /^pg(?:\/|$)/u,
    ],
    message: "P0#1/P1#5: apps/desktop/src must never import server authority (@xmatrix/db, @xmatrix/hub, or pg).",
  },
  {
    id: "extension-no-server-authority",
    fromPrefix: "apps/chrome-extension/src/",
    forbiddenSpecifiers: [
      /^@xmatrix\/(?:db|hub)(?:\/|$)/u,
      /^pg(?:\/|$)/u,
    ],
    message: "P0#1/P1#5: apps/chrome-extension/src must never import server authority (@xmatrix/db, @xmatrix/hub, or pg).",
  },
];

// Existing barrel re-export cycles in packages/protocol/src/page-document.ts.
// Frozen allowlist: zero new cycles may be introduced anywhere in core-mbt or protocol.
const KNOWN_CYCLE_KEYS = new Set([
  "packages/protocol/src/document-passage.ts->packages/protocol/src/page-document.ts",
  "packages/protocol/src/page-doc-diff.ts->packages/protocol/src/page-document.ts",
]);

function walkSourceFiles(dir, rootDir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    const rel = path.relative(rootDir, full).replaceAll("\\", "/");
    if (entry.isDirectory()) {
      if (TEST_OR_GENERATED_RE.test(`${rel}/`)) continue;
      walkSourceFiles(full, rootDir, out);
    } else if (entry.isFile() && SOURCE_EXT_RE.test(entry.name) && !TEST_OR_GENERATED_RE.test(rel)) {
      out.push({ full, rel });
    }
  }
  return out;
}

function packageOwnerOf(rel) {
  const match = /^((?:packages|apps)\/[^/]+)\//u.exec(rel);
  return match ? match[1] : null;
}

function resolveRelativeModule(fromFull, specifier, rootDir) {
  const base = path.resolve(path.dirname(fromFull), specifier);
  const candidates = [];
  if (/\.(?:js|mjs|cjs|jsx)$/u.test(base)) {
    const stem = base.replace(/\.(?:js|mjs|cjs|jsx)$/u, "");
    candidates.push(`${stem}.ts`, `${stem}.tsx`, `${stem}.mts`, `${stem}.cts`, base);
  } else {
    candidates.push(
      base,
      `${base}.ts`, `${base}.tsx`, `${base}.mts`, `${base}.js`, `${base}.mjs`,
      path.join(base, "index.ts"), path.join(base, "index.tsx"), path.join(base, "index.js"),
    );
  }
  for (const candidate of candidates) {
    if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
      return path.relative(rootDir, candidate).replaceAll("\\", "/");
    }
  }
  return null;
}

export function extractImports(sourceText, fileName = "file.ts") {
  const sf = ts.createSourceFile(fileName, sourceText, ts.ScriptTarget.Latest, false);
  const refs = [];
  for (const stmt of sf.statements) {
    if (ts.isImportDeclaration(stmt) && ts.isStringLiteral(stmt.moduleSpecifier)) {
      const clause = stmt.importClause;
      const isTypeOnly = Boolean(
        clause?.isTypeOnly
        || (!clause?.name && clause?.namedBindings && ts.isNamedImports(clause.namedBindings)
            && clause.namedBindings.elements.length > 0
            && clause.namedBindings.elements.every((el) => el.isTypeOnly)),
      );
      refs.push({ specifier: stmt.moduleSpecifier.text, isTypeOnly });
    } else if (ts.isExportDeclaration(stmt) && stmt.moduleSpecifier && ts.isStringLiteral(stmt.moduleSpecifier)) {
      const isTypeOnly = Boolean(
        stmt.isTypeOnly
        || (stmt.exportClause && ts.isNamedExports(stmt.exportClause)
            && stmt.exportClause.elements.length > 0
            && stmt.exportClause.elements.every((el) => el.isTypeOnly)),
      );
      refs.push({ specifier: stmt.moduleSpecifier.text, isTypeOnly });
    }
  }
  // Also catch dynamic `import("...")` and `require("...")` calls.
  function visitDynamic(node) {
    if (
      ts.isCallExpression(node)
      && node.arguments.length >= 1
      && ts.isStringLiteral(node.arguments[0])
      && (node.expression.kind === ts.SyntaxKind.ImportKeyword
          || (ts.isIdentifier(node.expression) && node.expression.text === "require"))
    ) {
      refs.push({ specifier: node.arguments[0].text, isTypeOnly: false });
    }
    ts.forEachChild(node, visitDynamic);
  }
  visitDynamic(sf);
  return refs;
}

function extractAllSpecifiersFast(sourceText) {
  const { importedFiles } = ts.preProcessFile(sourceText, true, true);
  return importedFiles.map((entry) => ({ specifier: entry.fileName, isTypeOnly: false }));
}

export function checkModuleBoundaries(rootDir = defaultRootDir, {
  cacheDir = resolveStaticCacheDir(),
  readOnly = isStaticCacheReadOnly(),
} = {}) {
  const roots = ["packages", "apps"];
  const files = [];
  for (const top of roots) {
    const topDir = path.join(rootDir, top);
    if (!fs.existsSync(topDir)) continue;
    for (const entry of fs.readdirSync(topDir, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue;
      walkSourceFiles(path.join(topDir, entry.name, "src"), rootDir, files);
    }
  }

  const cache = openStaticFileCache({
    scriptPath: fileURLToPath(import.meta.url),
    name: "module-boundaries",
    cacheDir,
    readOnly,
    extraParts: [ts.version],
  });
  const violations = [];
  const graph = new Map();

  for (const { full, rel } of files) {
    const text = fs.readFileSync(full, "utf8");
    const checkCycles = rel.startsWith("packages/core-mbt/src/") || rel.startsWith("packages/protocol/src/");
    const digest = cache.enabled ? sha256Text(text) : null;
    const hit = digest ? cache.cached.get(rel) : null;
    // `isTypeOnly` is only needed for runtime cycle exclusion in core-mbt and
    // protocol. All other layers check boundary rules and src/ reach-ins on
    // every import/re-export/dynamic import/require via fast `ts.preProcessFile`.
    let imports;
    if (hit && hit.sha256 === digest && hit.checkCycles === checkCycles && Array.isArray(hit.imports)) {
      imports = hit.imports;
    } else {
      imports = checkCycles ? extractImports(text, rel) : extractAllSpecifiersFast(text);
    }
    if (digest) {
      cache.nextEntries.set(rel, { sha256: digest, checkCycles, imports });
    }
    const owner = packageOwnerOf(rel);
    const runtimeEdges = [];

    for (const { specifier, isTypeOnly } of imports) {
      for (const rule of PACKAGE_BOUNDARY_RULES) {
        if (!rel.startsWith(rule.fromPrefix)) continue;
        if (rule.forbiddenSpecifiers.some((re) => re.test(specifier))) {
          violations.push({
            rule: rule.id,
            file: rel,
            specifier,
            message: rule.message,
          });
        }
      }

      if (specifier.startsWith(".")) {
        const resolved = resolveRelativeModule(full, specifier, rootDir);
        if (resolved) {
          if (checkCycles && !isTypeOnly) runtimeEdges.push(resolved);
          const targetOwner = packageOwnerOf(resolved);
          if (owner && targetOwner && owner !== targetOwner && resolved.startsWith(`${targetOwner}/src/`)) {
            violations.push({
              rule: "no-cross-package-src-reach-in",
              file: rel,
              specifier,
              message: `Do not reach into ${targetOwner}/src/ via relative path (${resolved}); import via its workspace package entrypoint.`,
            });
          }
        }
      }
    }

    if (checkCycles) {
      graph.set(rel, runtimeEdges);
    }
  }

  // Detect cycles in packages/core-mbt/src and packages/protocol/src via DFS.
  const state = new Map(); // 0=unvisited, 1=visiting, 2=done
  const stack = [];
  const reportedCycles = new Set();

  function dfs(node) {
    state.set(node, 1);
    stack.push(node);
    for (const next of graph.get(node) ?? []) {
      if (!graph.has(next)) continue;
      const st = state.get(next) ?? 0;
      if (st === 1) {
        const idx = stack.indexOf(next);
        const cycle = stack.slice(idx);
        const canonical = [...cycle].sort().join("->");
        if (!KNOWN_CYCLE_KEYS.has(canonical) && !reportedCycles.has(canonical)) {
          reportedCycles.add(canonical);
          violations.push({
            rule: "no-circular-in-core-and-protocol",
            file: node,
            specifier: next,
            message: `Circular dependency detected: ${[...cycle, next].join(" -> ")}`,
          });
        }
      } else if (st === 0) {
        dfs(next);
      }
    }
    stack.pop();
    state.set(node, 2);
  }

  for (const node of [...graph.keys()].sort()) {
    if ((state.get(node) ?? 0) === 0) dfs(node);
  }

  if (violations.length === 0) cache.save();

  return { filesChecked: files.length, violations };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const started = Date.now();
  const result = checkModuleBoundaries();
  if (result.violations.length > 0) {
    for (const v of result.violations) {
      console.error(`[${v.rule}] ${v.file} -> ${v.specifier}: ${v.message}`);
    }
    process.exit(1);
  }
  const ms = Date.now() - started;
  console.log(`OK: module boundaries & acyclicity verified across ${result.filesChecked} production files in ${ms}ms`);
}
