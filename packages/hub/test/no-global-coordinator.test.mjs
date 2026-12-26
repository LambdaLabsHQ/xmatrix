import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import ts from "typescript";
import { HUB_ENVIRONMENT_DOC, renderHubEnvironmentDoc } from "../scripts/hub-environment-doc.ts";

/**
 * Static Hub architecture & Worker-bundle invariants:
 * 1. Work belongs to the entity it concerns (docs/architecture/entity-coordinators.md):
 *    no new constant-named Durable Object coordinators.
 * 2. No internal dynamic `await import("./...")` in Hub sources.
 * 3. No module-level isolate-shared Promise variables across Worker packages.
 * 4. docs/operations/hub-environment.md stays in sync with the environment catalog.
 */
const REPOSITORY = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
const HUB_SRC = path.join(REPOSITORY, "packages/hub/src");
const WORKER_ROOTS = ["packages/hub/src", "packages/db/src", "packages/protocol/src"];

const REVIEWED_COORDINATORS = new Map([
  ['"default"', "Device authorization broker: one OAuth device flow table by nature."],
  ["RELAY_CONTROL_PLANE_RETIREMENT_MANIFEST_OBJECT_NAME", "Immutable retirement manifest; read-only, holds no work."],
  ["RELAY_RANK_AUTHORITY_DIRECTORY_OBJECT_NAME", "Rank authority directory: a lookup table, holds no work."],
  ["RELAY_RUNTIME_SINGLE_CELL_NAME", "Runtime single cell: known global, tracked separately; not a work coordinator."],
]);

const PROMISE_NAMES = new Set(["Promise", "PromiseLike"]);

const tsSourcesCache = new Map();
function readTsSources(dir) {
  let cached = tsSourcesCache.get(dir);
  if (!cached) {
    cached = (async () => {
      const files = (await readdir(dir, { recursive: true }))
        .filter((file) => /\.tsx?$/u.test(file) && !file.endsWith(".d.ts"))
        .map((file) => path.join(dir, file));
      return Promise.all(files.map(async (file) => ({ file, text: await readFile(file, "utf8") })));
    })();
    tsSourcesCache.set(dir, cached);
  }
  return cached;
}

function constantCoordinatorNames(text) {
  const source = ts.createSourceFile("coordinator.ts", text, ts.ScriptTarget.Latest, false);
  const names = [];
  const visit = (node) => {
    if (ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression) && node.expression.name.text === "idFromName") {
      let arg = node.arguments[0];
      while (arg && ts.isParenthesizedExpression(arg)) arg = arg.expression;
      if (arg && (ts.isStringLiteral(arg) || ts.isNoSubstitutionTemplateLiteral(arg))) names.push(JSON.stringify(arg.text));
      else if (arg && ts.isIdentifier(arg) && /^[A-Z][A-Z0-9_]{2,}$/u.test(arg.text)) names.push(arg.text);
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return names;
}

function isolateSharedPromises(text) {
  const source = ts.createSourceFile("module.ts", text, ts.ScriptTarget.Latest, false);
  const localTypes = new Map();
  for (const stmt of source.statements) {
    if (ts.isTypeAliasDeclaration(stmt) || ts.isInterfaceDeclaration(stmt)) localTypes.set(stmt.name.text, stmt);
  }
  const holdsPromise = (node, seen) => {
    if (ts.isFunctionTypeNode(node) || ts.isConstructorTypeNode(node) || ts.isMethodSignature(node)
      || ts.isCallSignatureDeclaration(node) || ts.isConstructSignatureDeclaration(node)) return false;
    if (ts.isTypeReferenceNode(node) && ts.isIdentifier(node.typeName)) {
      const name = node.typeName.text;
      if (PROMISE_NAMES.has(name)) return true;
      const local = localTypes.get(name);
      if (local && !seen.has(name) && holdsPromise(local, seen.add(name))) return true;
    }
    return ts.forEachChild(node, (child) => holdsPromise(child, seen) || undefined) ?? false;
  };
  const found = [];
  for (const stmt of source.statements) {
    if (!ts.isVariableStatement(stmt)) continue;
    for (const decl of stmt.declarationList.declarations) {
      let init = decl.initializer;
      while (init && (ts.isAsExpression(init) || ts.isParenthesizedExpression(init) || ts.isSatisfiesExpression(init))) {
        init = init.expression;
      }
      const types = [decl.type, ...(init && ts.isNewExpression(init) ? init.typeArguments ?? [] : [])].filter(Boolean);
      if (types.some((t) => holdsPromise(t, new Set()))) {
        found.push(`${decl.name.getText(source)}: ${types.map((t) => t.getText(source)).join(", ")}`);
      }
    }
  }
  return found;
}

test("no Durable Object is addressed by a new constant name", async () => {
  assert.deepEqual(constantCoordinatorNames('namespace.idFromName(JSON.stringify([ref.spaceId, ref.requestId]))'), []);
  assert.deepEqual(constantCoordinatorNames('namespace.idFromName("upload:" + requestId)'), []);
  assert.deepEqual(constantCoordinatorNames('namespace.idFromName("global"); namespace.idFromName((GLOBAL_OBJECT_NAME))'), ['"global"', "GLOBAL_OBJECT_NAME"]);

  const found = [];
  for (const { file, text } of await readTsSources(HUB_SRC)) {
    if (!text.includes("idFromName")) continue;
    for (const name of constantCoordinatorNames(text)) {
      if (!REVIEWED_COORDINATORS.has(name)) found.push(`${path.relative(HUB_SRC, file)}: ${name}`);
    }
  }
  assert.deepEqual(found, [], "A constant-named Durable Object is a global coordinator; own the work per entity instead");
});

test("Hub source loads internal modules statically and docs/operations/hub-environment.md matches the catalog", async () => {
  const offenders = [];
  for (const { file, text } of await readTsSources(HUB_SRC)) {
    if (/\bawait\s+import\(\s*["']\.{1,2}\//u.test(text)) offenders.push(path.relative(HUB_SRC, file));
  }
  assert.deepEqual(offenders, []);
  assert.equal(
    await readFile(HUB_ENVIRONMENT_DOC, "utf8"),
    renderHubEnvironmentDoc(),
    "run `pnpm --filter @xmatrix/hub env:doc` and commit the result",
  );
});

test("no Worker module keeps a module-level Promise where another request can await it", async () => {
  assert.deepEqual(isolateSharedPromises(`
    const files = new Map<string, { at: number; file: Promise<string> }>();
    type TokenState = { token?: string; pending?: Promise<string> };
    const tokens = new Map<string, TokenState>();
    let key: Promise<CryptoKey> | undefined;
    const kept = new SettledCache<string, CryptoKey>(8);
    const names = new Set(["a"]);
    function local() { const inFlight = new Map<string, Promise<string>>(); return inFlight; }
    class Repository { private readonly names = new Map<string, Promise<string>>(); }
    interface Port { read(id: string): Promise<string>; write: (id: string) => Promise<void> }
    const PORT: Port = { read: async id => id, write: async () => {} };
  `), [
    "files: string, { at: number; file: Promise<string> }",
    "tokens: string, TokenState",
    "key: Promise<CryptoKey> | undefined",
  ]);

  const found = [];
  const rootLists = await Promise.all(WORKER_ROOTS.map((root) => readTsSources(path.join(REPOSITORY, root))));
  for (const list of rootLists) {
    for (const { file, text } of list) {
      if (!text.includes("Promise")) continue;
      for (const variable of isolateSharedPromises(text)) {
        found.push(`${path.relative(REPOSITORY, file)}: ${variable}`);
      }
    }
  }
  assert.deepEqual(found, [], "keep settled values in a SettledCache (@xmatrix/protocol); share an in-flight promise only inside the request that created it");
});
