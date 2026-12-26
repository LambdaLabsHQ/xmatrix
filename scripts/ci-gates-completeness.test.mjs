import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import ts from "typescript";
import { fileURLToPath } from "node:url";

import { checkHistoryBookPorts } from "./check-history-book-ports.mjs";
import { inspectPureGeneratedModules, partitionCachedTests } from "./test-content-cache.mjs";

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

test("every root check:* and *:check script in package.json is wired into scripts/ci.mjs", () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, "package.json"), "utf8"));
  const ciSrc = fs.readFileSync(path.join(REPO_ROOT, "scripts/ci.mjs"), "utf8");
  // Local/release-only scripts that intentionally do not run as standalone PR CI lanes.
  const exempt = new Set([
    "check",
    "check:ast-grep:test", // sub-step already executed inside check:ast-grep
    "check:unidirectional-ifc", // runs inside apps/web/scripts/run-check-ci.mjs (web-check job)
    "version:check-order", // runs on release train tags
    "lint:check", // runs via oxlint in ci.mjs
  ]);
  const missing = [];
  for (const [name, cmd] of Object.entries(pkg.scripts || {})) {
    if (!(name.startsWith("check:") || name.endsWith(":check"))) continue;
    if (exempt.has(name)) continue;
    const directScript = typeof cmd === "string" ? /node\s+([^\s]+)/u.exec(cmd)?.[1] : undefined;
    const wiredByName = ciSrc.includes(`"${name}"`);
    const wiredByScript = Boolean(directScript && ciSrc.includes(directScript));
    if (!wiredByName && !wiredByScript) {
      missing.push(`${name} (${cmd})`);
    }
  }
  assert.deepEqual(missing, [], `Root check scripts missing from scripts/ci.mjs: ${missing.join(", ")}`);
});

test("check-history-book-ports rejects any/unknown casts and Reflect.get bypasses", (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "xmatrix-history-ports-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const dashDir = path.join(dir, "dashboard");
  fs.mkdirSync(dashDir, { recursive: true });
  const ownerFile = path.join(dashDir, "channel-history-book.ts");
  const bypassFile = path.join(dashDir, "unauthorized-bypass.ts");
  fs.writeFileSync(ownerFile, `export function createHistoryBook() {
    return {
      get() { return null; },
      applyPage(_id: string) {},
    };
  }\n`);
  fs.writeFileSync(bypassFile, `import { createHistoryBook } from "./channel-history-book";
  export function bad(book: ReturnType<typeof createHistoryBook>) {
    (book as any).applyPage("c1");
    const leaked: unknown = book;
    void leaked;
    Reflect.get(book, "applyPage");
  }\n`);
  const program = ts.createProgram([ownerFile, bypassFile], {
    target: ts.ScriptTarget.ES2022,
    module: ts.ModuleKind.ESNext,
    moduleResolution: ts.ModuleResolutionKind.Bundler,
    lib: ["lib.es2022.d.ts"],
    types: [],
    noEmit: true,
    skipLibCheck: true,
  });
  const errors = checkHistoryBookPorts(program).filter((e) => e.file.endsWith("unauthorized-bypass.ts"));
  assert.ok(errors.some((e) => /cast HistoryBook to any\/unknown/u.test(e.message)), `expected cast rejection, got ${JSON.stringify(errors)}`);
  assert.ok(errors.some((e) => /widen HistoryBook into an any\/unknown binding/u.test(e.message)), `expected binding widening rejection, got ${JSON.stringify(errors)}`);
  assert.ok(errors.some((e) => /reflectively access HistoryBook write ports/u.test(e.message)), `expected Reflect.get rejection, got ${JSON.stringify(errors)}`);
});

test("test-content-cache defaults to fail-closed for opaque I/O and non-script whole-repo scanners", () => {
  const result = partitionCachedTests({
    rootDir: REPO_ROOT,
    scope: "protocol-unit",
    files: [
      "packages/protocol/test/live-document-boundaries.test.mjs",
      "packages/protocol/test/agent-avatar.test.mjs",
      "packages/protocol/test/canonical-json.test.mjs",
    ],
    env: { ...process.env, XMATRIX_TEST_CONTENT_CACHE_DIR: "/tmp/xmatrix-tcc-completeness-test" },
  });
  assert.deepEqual(result.uncacheableFiles.sort(), [
    "packages/protocol/test/agent-avatar.test.mjs",
    "packages/protocol/test/canonical-json.test.mjs",
    "packages/protocol/test/live-document-boundaries.test.mjs",
  ]);
});

test("all consolidated MoonBit generated bundles stay sliceable per export in test-content-cache", () => {
  const bundles = [
    "packages/core-mbt/generated/core.js",
    "packages/db/src/generated/db_bundle.js",
    "packages/hub/src/generated/hub_bundle.js",
    "packages/protocol/src/generated/protocol_bundle.js",
    "apps/web/src/generated/web_bundle.js",
    "scripts/generated/scripts_bundle.js",
  ];
  const results = inspectPureGeneratedModules(REPO_ROOT, bundles);
  const failed = bundles.filter((bundle) => !results[bundle]);
  assert.deepEqual(
    failed,
    [],
    `Generated MoonBit bundle(s) silently fell back to whole-file hashing: ${failed.join(", ")}`,
  );
});

test("statement: 'single_read' transactions across packages/db/src and packages/hub/src execute at most one tx.query call per path", () => {
  const roots = [
    path.join(REPO_ROOT, "packages/db/src"),
    path.join(REPO_ROOT, "packages/hub/src"),
  ];
  const violations = [];
  const walk = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.isFile() && entry.name.endsWith(".ts") && !entry.name.endsWith(".d.ts")) {
        const src = fs.readFileSync(full, "utf8");
        if (!src.includes("single_read")) continue;
        const sf = ts.createSourceFile(full, src, ts.ScriptTarget.ES2022, false);
        const visit = (node) => {
          if (ts.isCallExpression(node) && node.arguments.length >= 2) {
            const arg0 = node.arguments[0];
            const arg1 = node.arguments[1];
            if (
              ts.isObjectLiteralExpression(arg0)
              && (ts.isArrowFunction(arg1) || ts.isFunctionExpression(arg1))
              && arg0.properties.some(
                (prop) =>
                  ts.isPropertyAssignment(prop)
                  && ts.isIdentifier(prop.name)
                  && prop.name.text === "statement"
                  && ts.isStringLiteral(prop.initializer)
                  && prop.initializer.text === "single_read",
              )
            ) {
              const param = arg1.parameters[0];
              if (param && ts.isIdentifier(param.name)) {
                const txName = param.name.text;
                // Count direct `.query(` calls on `txName` in top-level sequential statements
                // (mutually exclusive if/else returns are fine; sequential calls in the same block are not).
                const countMaxQueries = (n) => {
                  if (!n) return 0;
                  if (ts.isCallExpression(n) && ts.isPropertyAccessExpression(n.expression)
                    && ts.isIdentifier(n.expression.expression) && n.expression.expression.text === txName
                    && n.expression.name.text === "query") {
                    return 1;
                  }
                  if (ts.isIfStatement(n)) {
                    const condCount = countMaxQueries(n.expression);
                    const thenCount = countMaxQueries(n.thenStatement);
                    const elseCount = countMaxQueries(n.elseStatement);
                    return condCount + Math.max(thenCount, elseCount);
                  }
                  if (ts.isConditionalExpression(n)) {
                    return countMaxQueries(n.condition) + Math.max(countMaxQueries(n.whenTrue), countMaxQueries(n.whenFalse));
                  }
                  if (ts.isSwitchStatement(n)) {
                    let best = 0;
                    for (const clause of n.caseBlock.clauses) {
                      let clauseCount = 0;
                      for (const st of clause.statements) clauseCount += countMaxQueries(st);
                      best = Math.max(best, clauseCount);
                    }
                    return countMaxQueries(n.expression) + best;
                  }
                  if (ts.isFunctionLike(n) && n !== arg1) return 0;
                  let sum = 0;
                  ts.forEachChild(n, (child) => { sum += countMaxQueries(child); });
                  return sum;
                };
                const maxQueries = countMaxQueries(arg1.body);
                if (maxQueries > 1) {
                  const line = sf.getLineAndCharacterOfPosition(node.getStart(sf)).line + 1;
                  violations.push(`${path.relative(REPO_ROOT, full)}:${line} executes up to ${maxQueries} ${txName}.query() calls inside statement: "single_read"`);
                }
              }
            }
          }
          ts.forEachChild(node, visit);
        };
        visit(sf);
      }
    }
  };
  for (const root of roots) walk(root);
  assert.deepEqual(violations, [], `Multi-query single_read violations:\n${violations.join("\n")}`);
});

test("database failure classification has a single canonical source in packages/db/src/database-failure-classification.ts", () => {
  const hubErrorSrc = fs.readFileSync(path.join(REPO_ROOT, "packages/hub/src/postgres-error-classification.ts"), "utf8");
  const hubObsSrc = fs.readFileSync(path.join(REPO_ROOT, "packages/hub/src/postgres-observability.ts"), "utf8");
  const hubRuntimeSrc = fs.readFileSync(path.join(REPO_ROOT, "packages/hub/src/runtime-transport/runtime-database-failure.ts"), "utf8");
  const dbClientSrc = fs.readFileSync(path.join(REPO_ROOT, "packages/db/src/client.ts"), "utf8");
  const dbBreakerSrc = fs.readFileSync(path.join(REPO_ROOT, "packages/db/src/connectivity-breaker.ts"), "utf8");

  assert.doesNotMatch(hubErrorSrc, /const\s+RETRYABLE_NETWORK_CODES\s*=/u);
  assert.doesNotMatch(hubObsSrc, /const\s+TRANSIENT_ERROR_CODES\s*=\s*new\s+Set/u);
  assert.doesNotMatch(hubRuntimeSrc, /const\s+PROVIDER_REASONS\s*=/u);
  assert.doesNotMatch(dbClientSrc, /const\s+DRIVER_ERROR_CODES\s*=/u);
  assert.doesNotMatch(dbBreakerSrc, /const\s+CONNECTIVITY_CODES\s*=/u);
});
