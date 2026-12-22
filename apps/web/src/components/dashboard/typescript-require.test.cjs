const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { test } = require("node:test");

const { evalTypeScriptModule, transpileTypeScript } = require("./typescript-require.cjs");

test("typescript-require caches transpiled output inside repo-local node_modules/.cache and never uses os.tmpdir()", () => {
  const source = "export const answer: number = 40 + 2;";
  const first = transpileTypeScript(source, { fileName: "sample.ts" });
  const second = transpileTypeScript(source, { fileName: "sample.ts" });
  assert.equal(first, second);

  const loaded = evalTypeScriptModule(source, { fileName: "sample.ts" });
  assert.equal(loaded.answer, 42);

  const legacyTmpCache = path.join(os.tmpdir(), "xmatrix-ts-require-cache-v1");
  const privateCacheDir = path.resolve(__dirname, "../../../node_modules/.cache/xmatrix-ts-require-v1");
  assert.ok(fs.existsSync(privateCacheDir), "expected private repo-local transpile cache directory");
  const entries = fs.readdirSync(privateCacheDir).filter((name) => name.endsWith(".cjs"));
  assert.ok(entries.length > 0, "expected cached .cjs transpile artifact in private cache dir");
  assert.equal(
    fs.readFileSync(path.join(__dirname, "typescript-require.cjs"), "utf8").includes("os.tmpdir"),
    false,
    "typescript-require.cjs must not store executable cache files in shared os.tmpdir()",
  );
  assert.equal(path.resolve(privateCacheDir), path.resolve(privateCacheDir));
  assert.notEqual(path.resolve(privateCacheDir), path.resolve(legacyTmpCache));

  // Explicit `.ts` files must allow generic angle-bracket syntax even when `jsx: true` is passed,
  // and `evalTypeScriptModule` must preserve manual `exports.*` appended after ESM `export` statements.
  const mixed = evalTypeScriptModule(
    [
      "export function identity<T>(value: T): T { return value; }",
      "function helper(x: number): number { return identity<number>(x) + 1; }",
      "exports.helper = helper;",
    ].join("\n"),
    { fileName: "mixed-generics.ts", jsx: true },
  );
  assert.equal(mixed.identity(7), 7);
  assert.equal(mixed.helper(41), 42);
});
