import assert from "node:assert/strict";
import { mkdtemp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { execFileSync } from "node:child_process";
import {
  inspectPureGeneratedModules,
  isTestContentCacheDirty,
  partitionCachedTests,
  testContentCacheFingerprint,
  writeTestContentCachePlan,
} from "./test-content-cache.mjs";

async function setupFixture(t, files) {
  const root = await mkdtemp(path.join(os.tmpdir(), "xmatrix-test-cache-"));
  const cacheDir = path.join(root, ".cache");
  t.after(() => rm(root, { recursive: true, force: true }));
  await writeFile(path.join(root, "pnpm-lock.yaml"), "lockfileVersion: '9.0'\n");
  await mkdir(path.join(root, "scripts"), { recursive: true });
  await writeFile(path.join(root, "scripts/test-content-cache.mjs"), "// cache-v1\n");
  for (const [rel, body] of Object.entries(files)) {
    const abs = path.join(root, rel);
    await mkdir(path.dirname(abs), { recursive: true });
    await writeFile(abs, body);
  }
  return { root, env: { XMATRIX_TEST_CONTENT_CACHE_DIR: cacheDir } };
}

test("replays unchanged tests and invalidates strictly on direct or transitive edits", async (t) => {
  const { root, env } = await setupFixture(t, {
    "packages/hub/package.json": JSON.stringify({ name: "@xmatrix/hub" }),
    "packages/hub/src/alpha.ts": "export const alpha = 1;\n",
    "packages/hub/src/beta.ts": "import { alpha } from './alpha.js';\nexport const beta = alpha + 1;\n",
    "packages/hub/src/gamma.ts": "export const gamma = 42;\n",
    "packages/hub/test/beta.test.mjs": "import { beta } from '../src/beta.ts';\nconsole.log(beta);\n",
    "packages/hub/test/gamma.test.mjs": "import { gamma } from '../src/gamma.ts';\nconsole.log(gamma);\n",
  });
  const files = ["packages/hub/test/beta.test.mjs", "packages/hub/test/gamma.test.mjs"];

  const first = partitionCachedTests({ rootDir: root, scope: "hub", files, env });
  assert.deepEqual(first.cachedFiles, []);
  assert.deepEqual(first.uncachedFiles, files);
  first.recordPassed();

  const second = partitionCachedTests({ rootDir: root, scope: "hub", files, env });
  assert.deepEqual(second.cachedFiles, files);
  assert.deepEqual(second.uncachedFiles, []);

  // Mutate transitive dependency of beta.test.mjs only.
  await writeFile(path.join(root, "packages/hub/src/alpha.ts"), "export const alpha = 2;\n");
  const third = partitionCachedTests({ rootDir: root, scope: "hub", files, env });
  assert.deepEqual(third.cachedFiles, ["packages/hub/test/gamma.test.mjs"]);
  assert.deepEqual(third.uncachedFiles, ["packages/hub/test/beta.test.mjs"]);
});

test("fails closed when a test uses dynamic imports or PostgreSQL migrations change", async (t) => {
  const { root, env } = await setupFixture(t, {
    "packages/db/package.json": JSON.stringify({ name: "@xmatrix/db" }),
    "packages/db/migrations/0001.sql": "CREATE TABLE t(id int);\n",
    "packages/db/scripts/migrate.mjs": "import './online-index-migration.mjs';\nexport const migrate = 1;\n",
    "packages/db/scripts/online-index-migration.mjs": "export const online = false;\n",
    "packages/db/scripts/new-user-funnel.mjs": "export const report = 1;\n",
    "packages/hub/package.json": JSON.stringify({ name: "@xmatrix/hub" }),
    "packages/hub/src/dynamic-target.ts": "export const value = 1;\n",
    "packages/hub/test/dyn.test.mjs": "const p = './x'; await import(p);\n",
    "packages/hub/test/pg.test.mjs": "import pg from 'pg'; console.log(pg);\n",
  });
  const files = ["packages/hub/test/dyn.test.mjs", "packages/hub/test/pg.test.mjs"];

  const first = partitionCachedTests({ rootDir: root, scope: "hub", files, env });
  first.recordPassed();

  // Dynamic import test invalidates when any package src file changes.
  await writeFile(path.join(root, "packages/hub/src/dynamic-target.ts"), "export const value = 2;\n");
  const afterSrc = partitionCachedTests({ rootDir: root, scope: "hub", files, env });
  assert.deepEqual(afterSrc.uncachedFiles, ["packages/hub/test/dyn.test.mjs"]);
  assert.deepEqual(afterSrc.cachedFiles, ["packages/hub/test/pg.test.mjs"]);
  afterSrc.recordPassed();

  // Unrelated ops/analytics scripts under packages/db/scripts do not invalidate PG tests.
  await writeFile(path.join(root, "packages/db/scripts/new-user-funnel.mjs"), "export const report = 2;\n");
  const afterUnrelatedScript = partitionCachedTests({ rootDir: root, scope: "hub", files, env });
  assert.deepEqual(afterUnrelatedScript.cachedFiles, files);

  // The database is prepared by the CLI before the test imports anything.
  await writeFile(path.join(root, "packages/db/scripts/online-index-migration.mjs"), "export const online = true;");
  const afterHelper = partitionCachedTests({ rootDir: root, scope: "hub", files, env });
  assert.deepEqual(afterHelper.uncachedFiles, ["packages/hub/test/pg.test.mjs"]);
  afterHelper.recordPassed();

  await writeFile(path.join(root, "scripts/setup-test-postgres.sh"), "# new PostgreSQL version");
  const afterToolchain = partitionCachedTests({ rootDir: root, scope: "hub", files, env });
  assert.deepEqual(afterToolchain.uncachedFiles, ["packages/hub/test/pg.test.mjs"]);
  afterToolchain.recordPassed();

  // PG test invalidates when any migration changes.
  await writeFile(path.join(root, "packages/db/migrations/0001.sql"), "CREATE TABLE t(id bigint);\n");
  const afterMig = partitionCachedTests({ rootDir: root, scope: "hub", files, env });
  assert.deepEqual(afterMig.uncachedFiles, ["packages/hub/test/pg.test.mjs"]);
  assert.deepEqual(afterMig.cachedFiles, ["packages/hub/test/dyn.test.mjs"]);
});

test("PostgreSQL fixture replays only while the complete migration inputs stay unchanged", async (t) => {
  const fixture = "packages/db/test/postgres-database.fixture.mjs";
  const source = await readFile(new URL("../packages/db/test/postgres-database.fixture.mjs", import.meta.url), "utf8");
  const entry = "packages/db/test/example-postgres.test.mjs";
  const sql = "packages/db/migrations/0000_expand_test.sql";
  const helper = "packages/db/scripts/online-index-migration.mjs";
  const { root, env } = await setupFixture(t, {
    [entry]: "import { isolatedPostgres } from './postgres-database.fixture.mjs';",
    [fixture]: source,
    [sql]: "SELECT 1;",
    [helper]: "export const online = true;",
    "packages/db/package.json": JSON.stringify({ name: "@xmatrix/db" }),
    "packages/db/dist/index.js": "export const createAuthorityDatabase = () => {};",
    "packages/db/scripts/migrate.mjs": "import './online-index-migration.mjs';",
  });
  const plan = () => partitionCachedTests({ rootDir: root, scope: "hub-packages", files: [entry], env });
  plan().recordPassed();
  assert.deepEqual(plan().cachedFiles, [entry]);
  for (const file of [sql, helper, "packages/db/scripts/migrate.mjs"]) {
    await writeFile(path.join(root, file), "// changed");
    const edited = plan();
    assert.deepEqual(edited.uncachedFiles, [entry], file);
    edited.recordPassed();
    assert.deepEqual(plan().cachedFiles, [entry]);
  }
  const dynamic = "import { readFileSync } from 'node:fs';\nreadFileSync(process.env.INPUT);";
  await writeFile(path.join(root, fixture), source + "\n" + dynamic);
  assert.deepEqual(plan().uncacheableFiles, [entry]);
});

test("a destructured fs binding does not hide later reads on the same line", async (t) => {
  const files = ["scripts/read.test.mjs", "scripts/read.test.cjs"];
  const { root, env } = await setupFixture(t, {
    [files[0]]: "import { readFileSync } from 'node:fs'; readFileSync(process.env.INPUT);",
    [files[1]]: "const { readFileSync } = require('node:fs'); readFileSync(process.env.INPUT);",
  });
  const result = partitionCachedTests({ rootDir: root, scope: "node-scripts", files, env });
  assert.deepEqual(result.uncacheableFiles, files);
});

test("invalidates dependents when an imported @xmatrix/* workspace package changes", async (t) => {
  const { root, env } = await setupFixture(t, {
    "packages/protocol/package.json": JSON.stringify({ name: "@xmatrix/protocol" }),
    "packages/protocol/dist/index.js": "export const proto = 1;\n",
    "packages/hub/package.json": JSON.stringify({ name: "@xmatrix/hub" }),
    "packages/hub/test/uses-proto.test.mjs": "import { proto } from '@xmatrix/protocol'; console.log(proto);\n",
    "packages/hub/test/pure-local.test.mjs": "export const ok = 1;\n",
  });
  const files = ["packages/hub/test/uses-proto.test.mjs", "packages/hub/test/pure-local.test.mjs"];
  partitionCachedTests({ rootDir: root, scope: "hub", files, env }).recordPassed();

  await writeFile(path.join(root, "packages/protocol/dist/index.js"), "export const proto = 2;\n");
  const next = partitionCachedTests({ rootDir: root, scope: "hub", files, env });
  assert.deepEqual(next.uncachedFiles, ["packages/hub/test/uses-proto.test.mjs"]);
  assert.deepEqual(next.cachedFiles, ["packages/hub/test/pure-local.test.mjs"]);

  // write-only mode (used by main release trains) executes every test uncached
  // while still seeding the pass manifest for downstream pull requests.
  const writeOnly = partitionCachedTests({
    rootDir: root,
    scope: "hub",
    files,
    env: { ...env, XMATRIX_TEST_CONTENT_CACHE_MODE: "write-only" },
  });
  assert.deepEqual(writeOnly.cachedFiles, []);
  assert.deepEqual(writeOnly.uncachedFiles, files);
  writeOnly.recordPassed();
  const afterSeed = partitionCachedTests({ rootDir: root, scope: "hub", files, env });
  assert.deepEqual(afterSeed.cachedFiles, files);
  assert.deepEqual(afterSeed.uncachedFiles, []);
});

test("resolves pure re-export barrels by named import, follows export-* and #imports, and fails closed on namespace or non-barrel imports", async (t) => {
  const { root, env } = await setupFixture(t, {
    "packages/core-mbt/package.json": JSON.stringify({
      name: "@xmatrix/core-mbt",
      main: "./dist/index.js",
      imports: { "#mbt": { default: "./generated/core.js" } },
    }),
    "packages/core-mbt/generated/core.js": "export const mbtFn = () => 1;\n",
    "packages/core-mbt/src/index.ts": "import * as mbt from '#mbt';\nexport const coreHelper = () => mbt.mbtFn();\n",
    "packages/protocol/package.json": JSON.stringify({
      name: "@xmatrix/protocol",
      main: "./dist/index.js",
      exports: { ".": { default: "./dist/index.js" } },
      dependencies: { "@xmatrix/core-mbt": "workspace:*" },
    }),
    "packages/protocol/src/alpha.ts": "export function alphaFn() { return 1; }\nexport type AlphaType = { ok: boolean };\n",
    "packages/protocol/src/beta.ts": "import { coreHelper } from '@xmatrix/core-mbt';\nexport const betaFn = () => coreHelper();\n",
    "packages/protocol/src/index.ts": [
      "// Pure re-export barrel",
      "export * from './alpha.js';",
      "export { betaFn } from './beta.js';",
      "export * from '@xmatrix/core-mbt';",
      "",
    ].join("\n"),
    "packages/db/package.json": JSON.stringify({
      name: "@xmatrix/db",
      main: "./src/index.ts",
      dependencies: { "@xmatrix/protocol": "workspace:*" },
    }),
    "packages/db/migrations/0001.sql": "CREATE TABLE items(id int);\n",
    "packages/db/scripts/migrate.mjs": "export const apply = () => {};\n",
    "packages/db/src/store-alpha.ts": "import { alphaFn, type AlphaType } from '@xmatrix/protocol';\nexport const readAlpha = (): AlphaType => ({ ok: alphaFn() > 0 });\n",
    "packages/db/src/store-beta.ts": "import { betaFn } from '@xmatrix/protocol';\nexport const readBeta = () => betaFn();\n",
    "packages/db/src/index.ts": [
      "export { readAlpha } from './store-alpha.js';",
      "export { readBeta } from './store-beta.js';",
      "",
    ].join("\n"),
    "packages/db/test/alpha-postgres.test.mjs": "import { readAlpha } from '../dist/index.js';\nconsole.log(readAlpha());\n",
    "packages/db/test/beta-postgres.test.mjs": "import { readBeta } from '../dist/index.js';\nconsole.log(readBeta());\n",
    "packages/db/test/ns-postgres.test.mjs": "import * as db from '../dist/index.js';\nconsole.log(db);\n",
    "packages/db/test/migration-only-postgres.test.mjs": "import '../scripts/migrate.mjs';\n",
  });

  const files = [
    "packages/db/test/alpha-postgres.test.mjs",
    "packages/db/test/beta-postgres.test.mjs",
    "packages/db/test/ns-postgres.test.mjs",
    "packages/db/test/migration-only-postgres.test.mjs",
  ];

  partitionCachedTests({ rootDir: root, scope: "hub-packages", files, forcePostgres: true, env }).recordPassed();

  // Mutating core-mbt generated output invalidates beta (transitively imports core-mbt) and namespace fail-closed
  // test, but leaves alpha and migration-only tests cached.
  await writeFile(path.join(root, "packages/core-mbt/generated/core.js"), "export const mbtFn = () => 2;\n");
  const afterMbt = partitionCachedTests({ rootDir: root, scope: "hub-packages", files, forcePostgres: true, env });
  assert.deepEqual(afterMbt.uncachedFiles, [
    "packages/db/test/beta-postgres.test.mjs",
    "packages/db/test/ns-postgres.test.mjs",
  ]);
  assert.deepEqual(afterMbt.cachedFiles, [
    "packages/db/test/alpha-postgres.test.mjs",
    "packages/db/test/migration-only-postgres.test.mjs",
  ]);
  afterMbt.recordPassed();

  // Mutating protocol/src/alpha.ts invalidates alpha and namespace test only.
  await writeFile(path.join(root, "packages/protocol/src/alpha.ts"), "export function alphaFn() { return 2; }\nexport type AlphaType = { ok: boolean };\n");
  const afterAlpha = partitionCachedTests({ rootDir: root, scope: "hub-packages", files, forcePostgres: true, env });
  assert.deepEqual(afterAlpha.uncachedFiles, [
    "packages/db/test/alpha-postgres.test.mjs",
    "packages/db/test/ns-postgres.test.mjs",
  ]);
  assert.deepEqual(afterAlpha.cachedFiles, [
    "packages/db/test/beta-postgres.test.mjs",
    "packages/db/test/migration-only-postgres.test.mjs",
  ]);
  afterAlpha.recordPassed();

  // Mutating a PostgreSQL migration invalidates every forcePostgres test.
  await writeFile(path.join(root, "packages/db/migrations/0001.sql"), "CREATE TABLE items(id bigint);\n");
  const afterMigration = partitionCachedTests({ rootDir: root, scope: "hub-packages", files, forcePostgres: true, env });
  assert.deepEqual(afterMigration.uncachedFiles, files);
  assert.deepEqual(afterMigration.cachedFiles, []);
  afterMigration.recordPassed();

  // Adding an executable statement to a barrel disqualifies pure-barrel pruning and fails closed.
  await writeFile(
    path.join(root, "packages/db/src/index.ts"),
    "export const sideEffect = 1;\nexport { readAlpha } from './store-alpha.js';\nexport { readBeta } from './store-beta.js';\n",
  );
  const afterNonBarrel = partitionCachedTests({ rootDir: root, scope: "hub-packages", files, forcePostgres: true, env });
  assert.deepEqual(afterNonBarrel.uncachedFiles, [
    "packages/db/test/alpha-postgres.test.mjs",
    "packages/db/test/beta-postgres.test.mjs",
    "packages/db/test/ns-postgres.test.mjs",
  ]);
  assert.deepEqual(afterNonBarrel.cachedFiles, ["packages/db/test/migration-only-postgres.test.mjs"]);
});

test("ignores TypeScript import().Type queries, prunes destructured await imports, and keeps runtime Promise calls tracked", async (t) => {
  const { root, env } = await setupFixture(t, {
    "packages/protocol/package.json": JSON.stringify({
      name: "@xmatrix/protocol",
      main: "./dist/index.js",
      exports: { ".": { default: "./dist/index.js" } },
    }),
    "packages/protocol/src/alpha.ts": "export const alphaFn = () => 1;\nexport type AlphaType = { a: number };\n",
    "packages/protocol/src/beta.ts": "export const betaFn = () => 2;\nexport type BetaType = { b: number };\n",
    "packages/protocol/src/index.ts": [
      "export { alphaFn, type AlphaType } from './alpha.js';",
      "export { betaFn } from './beta.js';",
      "",
    ].join("\n"),
    "packages/db/package.json": JSON.stringify({
      name: "@xmatrix/db",
      version: "1.0.0",
      main: "./src/index.ts",
      dependencies: { "@xmatrix/protocol": "workspace:*" },
    }),
    "packages/db/src/type-query.ts": [
      "import { alphaFn } from '@xmatrix/protocol';",
      "export function run(x: unknown): import('@xmatrix/protocol').AlphaType {",
      "  return { a: alphaFn() + (x as import('@xmatrix/protocol').AlphaType).a };",
      "}",
      "",
    ].join("\n"),
    "packages/db/src/runtime-promise.ts": [
      "export function loadAll() {",
      "  return import('@xmatrix/protocol').then((m) => m.betaFn());",
      "}",
      "",
    ].join("\n"),
    "packages/db/src/inline-type-only.ts": [
      "import { type BetaType } from '../../protocol/src/beta.ts';",
      "export function describeBeta(x: BetaType): number { return x.b; }",
      "",
    ].join("\n"),
    "packages/db/src/side-effect-empty.ts": [
      "import {} from '../../protocol/src/beta.ts';",
      "export const sideEffectLoaded = true;",
      "",
    ].join("\n"),
    "packages/db/test/type-query.test.mjs": "import { run } from '../src/type-query.ts';\nconsole.log(run);\n",
    "packages/db/test/inline-type-only.test.mjs": "import { describeBeta } from '../src/inline-type-only.ts';\nconsole.log(describeBeta);\n",
    "packages/db/test/side-effect-empty.test.mjs": "import { sideEffectLoaded } from '../src/side-effect-empty.ts';\nconsole.log(sideEffectLoaded);\n",
    "packages/db/test/runtime-promise.test.mjs": "import { loadAll } from '../src/runtime-promise.ts';\nconsole.log(loadAll);\n",
    "packages/db/test/destructured.test.mjs": "const { alphaFn: fn } = await import('@xmatrix/protocol');\nconsole.log(fn);\n",
    "packages/db/test/destructured-rest.test.mjs": "const { alphaFn, ...rest } = await import('@xmatrix/protocol');\nconsole.log(alphaFn, rest);\n",
  });

  const files = [
    "packages/db/test/type-query.test.mjs",
    "packages/db/test/inline-type-only.test.mjs",
    "packages/db/test/side-effect-empty.test.mjs",
    "packages/db/test/runtime-promise.test.mjs",
    "packages/db/test/destructured.test.mjs",
    "packages/db/test/destructured-rest.test.mjs",
  ];
  partitionCachedTests({ rootDir: root, scope: "db-unit", files, env }).recordPassed();

  // Mutating beta.ts must NOT invalidate type-query.test.mjs, inline-type-only.test.mjs,
  // or destructured.test.mjs, while runtime `.then(...)`, side-effect `import {}`, and
  // `...rest` destructuring stay fail-closed.
  await writeFile(path.join(root, "packages/protocol/src/beta.ts"), "export const betaFn = () => 3;\nexport type BetaType = { b: number };\n");
  const afterBeta = partitionCachedTests({ rootDir: root, scope: "db-unit", files, env });
  assert.deepEqual(afterBeta.cachedFiles, [
    "packages/db/test/type-query.test.mjs",
    "packages/db/test/inline-type-only.test.mjs",
    "packages/db/test/destructured.test.mjs",
  ]);
  assert.deepEqual(afterBeta.uncachedFiles, [
    "packages/db/test/side-effect-empty.test.mjs",
    "packages/db/test/runtime-promise.test.mjs",
    "packages/db/test/destructured-rest.test.mjs",
  ]);
  afterBeta.recordPassed();

  // Release-commit `"version"` bumps on workspace package.json must not poison test hashes,
  // whereas structural manifest changes (like dependencies/exports) must invalidate.
  await writeFile(
    path.join(root, "packages/db/package.json"),
    JSON.stringify({
      name: "@xmatrix/db",
      version: "5.1.8-beta.1",
      main: "./src/index.ts",
      dependencies: { "@xmatrix/protocol": "workspace:*" },
    }),
  );
  const afterVersionBump = partitionCachedTests({ rootDir: root, scope: "db-unit", files, env });
  assert.deepEqual(afterVersionBump.cachedFiles, files);
  assert.deepEqual(afterVersionBump.uncachedFiles, []);

  await writeFile(
    path.join(root, "packages/db/package.json"),
    JSON.stringify({
      name: "@xmatrix/db",
      version: "5.1.8-beta.1",
      main: "./src/index.ts",
      dependencies: { "@xmatrix/protocol": "workspace:*", pg: "^8.0.0" },
    }),
  );
  const afterDepChange = partitionCachedTests({ rootDir: root, scope: "db-unit", files, env });
  assert.deepEqual(afterDepChange.uncachedFiles, files);
});

test("scopes pnpm-lock.yaml hashing per workspace and fails closed on global or unresolvable edits", async (t) => {
  const makeLockfile = ({ mermaidVer = "11.0.0", pgVer = "8.13.0", overrideLine = "" } = {}) => [
    "lockfileVersion: '9.0'",
    "",
    "settings:",
    "  autoInstallPeers: true",
    ...(overrideLine ? ["", "overrides:", `  ${overrideLine}`] : []),
    "",
    "importers:",
    "",
    "  .:",
    "    devDependencies:",
    "      tsx:",
    "        specifier: 4.19.0",
    "        version: 4.19.0",
    "",
    "  apps/web:",
    "    dependencies:",
    "      mermaid:",
    `        specifier: ^${mermaidVer}`,
    `        version: ${mermaidVer}`,
    "",
    "  packages/db:",
    "    dependencies:",
    "      pg:",
    `        specifier: ^${pgVer}`,
    `        version: ${pgVer}`,
    "",
    "packages:",
    "",
    "  tsx@4.19.0:",
    "    resolution: {integrity: sha512-tsx}",
    "",
    `  mermaid@${mermaidVer}:`,
    `    resolution: {integrity: sha512-mermaid-${mermaidVer}}`,
    "",
    `  pg@${pgVer}:`,
    `    resolution: {integrity: sha512-pg-${pgVer}}`,
    "",
    "snapshots:",
    "",
    "  tsx@4.19.0: {}",
    "",
    `  mermaid@${mermaidVer}: {}`,
    "",
    `  pg@${pgVer}: {}`,
    "",
  ].join("\n");

  const { root, env } = await setupFixture(t, {
    "pnpm-lock.yaml": makeLockfile(),
    "apps/web/package.json": JSON.stringify({ name: "@xmatrix/web" }),
    "apps/web/test/web.test.mjs": "export const w = 1;\n",
    "packages/db/package.json": JSON.stringify({ name: "@xmatrix/db" }),
    "packages/db/test/db.test.mjs": "export const d = 1;\n",
  });
  const files = ["apps/web/test/web.test.mjs", "packages/db/test/db.test.mjs"];
  partitionCachedTests({ rootDir: root, scope: "lock-test", files, env }).recordPassed();

  // Updating an apps/web-only dependency invalidates apps/web but leaves packages/db cached.
  await writeFile(path.join(root, "pnpm-lock.yaml"), makeLockfile({ mermaidVer: "11.1.0" }));
  const afterWebDep = partitionCachedTests({ rootDir: root, scope: "lock-test", files, env });
  assert.deepEqual(afterWebDep.uncachedFiles, ["apps/web/test/web.test.mjs"]);
  assert.deepEqual(afterWebDep.cachedFiles, ["packages/db/test/db.test.mjs"]);
  afterWebDep.recordPassed();

  // Updating a packages/db dependency invalidates packages/db but leaves apps/web cached.
  await writeFile(path.join(root, "pnpm-lock.yaml"), makeLockfile({ mermaidVer: "11.1.0", pgVer: "8.14.0" }));
  const afterDbDep = partitionCachedTests({ rootDir: root, scope: "lock-test", files, env });
  assert.deepEqual(afterDbDep.uncachedFiles, ["packages/db/test/db.test.mjs"]);
  assert.deepEqual(afterDbDep.cachedFiles, ["apps/web/test/web.test.mjs"]);
  afterDbDep.recordPassed();

  // Updating top-level overrides invalidates every workspace test (fail-closed).
  await writeFile(
    path.join(root, "pnpm-lock.yaml"),
    makeLockfile({ mermaidVer: "11.1.0", pgVer: "8.14.0", overrideLine: "undici: 7.0.0" }),
  );
  const afterOverride = partitionCachedTests({ rootDir: root, scope: "lock-test", files, env });
  assert.deepEqual(afterOverride.uncachedFiles, files);
  assert.deepEqual(afterOverride.cachedFiles, []);
});

test("resolves package-local @/ aliases and keeps skipOpaqueIo tests fail-closed", async (t) => {
  const { root, env } = await setupFixture(t, {
    "apps/web/package.json": JSON.stringify({ name: "@xmatrix/web" }),
    "apps/web/src/components/dashboard/typescript-require.cjs": "const fs = require('node:fs'); exports.install = () => fs.readFileSync;\n",
    "apps/web/src/lib/alpha.ts": "export const alpha = 1;\n",
    "apps/web/src/lib/ui/index.tsx": "export const ui = 1;\n",
    "apps/web/src/lib/consumer.ts": "import { alpha } from '@/lib/alpha';\nimport { ui } from '@/lib/ui';\nexport const v = alpha + ui;\n",
    "apps/web/src/lib/unrelated.ts": "export const u = 1;\n",
    "apps/web/src/lib/pure.test.cjs": "require('../components/dashboard/typescript-require.cjs').install();\nconst { v } = require('./consumer.ts');\nconsole.log(v);\n",
    "apps/web/src/lib/fs-reader.test.cjs": "const fs = require('node:fs');\nfs.readFileSync('docs/guide/foo.md', 'utf8');\n",
    "apps/web/src/lib/eval-ts.test.cjs": "const { evalTypeScriptModule } = require('../components/dashboard/typescript-require.cjs');\nevalTypeScriptModule('export const x = 1;');\n",
    "apps/web/src/lib/dyn-req.test.cjs": "const target = './unrelated.ts';\nrequire(target);\n",
  });
  const files = [
    "apps/web/src/lib/pure.test.cjs",
    "apps/web/src/lib/fs-reader.test.cjs",
    "apps/web/src/lib/eval-ts.test.cjs",
    "apps/web/src/lib/dyn-req.test.cjs",
  ];
  const opts = {
    rootDir: root,
    scope: "web-unit",
    files,
    skipOpaqueIo: true,
    ignoreOpaqueFiles: ["apps/web/src/components/dashboard/typescript-require.cjs"],
    env,
  };

  const first = partitionCachedTests(opts);
  assert.deepEqual(first.uncacheableFiles, [
    "apps/web/src/lib/fs-reader.test.cjs",
    "apps/web/src/lib/eval-ts.test.cjs",
    "apps/web/src/lib/dyn-req.test.cjs",
  ]);
  first.recordPassed();

  // Pure test replays from cache while opaque-IO tests always re-run.
  const second = partitionCachedTests(opts);
  assert.deepEqual(second.cachedFiles, ["apps/web/src/lib/pure.test.cjs"]);
  assert.deepEqual(second.uncachedFiles, [
    "apps/web/src/lib/fs-reader.test.cjs",
    "apps/web/src/lib/eval-ts.test.cjs",
    "apps/web/src/lib/dyn-req.test.cjs",
  ]);

  // Editing an unrelated file keeps pure.test.cjs cached.
  await writeFile(path.join(root, "apps/web/src/lib/unrelated.ts"), "export const u = 2;\n");
  assert.deepEqual(partitionCachedTests(opts).cachedFiles, ["apps/web/src/lib/pure.test.cjs"]);

  // Editing an @/-aliased TSX barrel dependency invalidates pure.test.cjs.
  await writeFile(path.join(root, "apps/web/src/lib/ui/index.tsx"), "export const ui = 2;\n");
  const afterAliasEdit = partitionCachedTests(opts);
  assert.deepEqual(afterAliasEdit.cachedFiles, []);
  assert.deepEqual(afterAliasEdit.uncachedFiles, files);
});

test("scopes script tests to exact repo assets, ignores fixture strings, and keeps whole-repo scanners fail-closed", async (t) => {
  const { root, env } = await setupFixture(t, {
    ".github/workflows/ci.yml": "name: CI\n",
    ".github/workflows/other.yml": "name: Other\n",
    "deploy/profiles/production.json": JSON.stringify({ name: "production" }),
    "packages/hub/wrangler.toml": "name = 'xmatrix-hub'\n",
    "apps/web/package.json": JSON.stringify({ name: "@xmatrix/web" }),
    "apps/web/public/install.sh": "#!/bin/sh\necho v1\n",
    "apps/web/src/lib/bridge.ts": "export const bridge = 1;\n",
    "scripts/unrelated.mjs": "export const unrelated = 1;\n",
    "scripts/deploy-helper.mjs": [
      "import path from 'node:path';",
      "const REPO_ROOT = path.resolve('.');",
      "export const profileDir = path.join(REPO_ROOT, 'deploy', 'profiles');",
      "export const hubCfg = 'packages/hub/wrangler.toml';",
      "",
    ].join("\n"),
    "scripts/ci-only.test.mjs": [
      "import { readFileSync } from 'node:fs';",
      "const wf = readFileSync(new URL('../.github/workflows/ci.yml', import.meta.url), 'utf8');",
      "console.log(wf);",
      "",
    ].join("\n"),
    "scripts/temp-readdir.test.mjs": [
      "import { mkdtempSync, readdirSync } from 'node:fs';",
      "import os from 'node:os';",
      "import path from 'node:path';",
      "const fixture = `import { ghost } from './does-not-exist.js'; console.log('unused import(s)');`;",
      "const fakeWorkflow = '.github/workflows/fake.yml';",
      "const dir = mkdtempSync(path.join(os.tmpdir(), 'tcc-'));",
      "export const entries = [readdirSync(dir), fixture, fakeWorkflow];",
      "",
    ].join("\n"),
    "scripts/deploy.test.mjs": "import { profileDir, hubCfg } from './deploy-helper.mjs';\nconsole.log(profileDir, hubCfg);\n",
    "scripts/install.test.mjs": [
      "import path from 'node:path';",
      "const rootDir = path.resolve('.');",
      "const script = path.join(rootDir, 'apps/web/public/install.sh');",
      "console.log(script);",
      "",
    ].join("\n"),
    "scripts/ifc.test.mjs": "const mod = loadTsModule('apps/web/src/lib/bridge.ts');\nconsole.log(mod);\n",
    "scripts/whole-repo.test.mjs": "scanWholeRepoDeclarativeInvariants('.');\n",
  });

  const files = [
    "scripts/ci-only.test.mjs",
    "scripts/temp-readdir.test.mjs",
    "scripts/deploy.test.mjs",
    "scripts/install.test.mjs",
    "scripts/ifc.test.mjs",
    "scripts/whole-repo.test.mjs",
  ];

  const first = partitionCachedTests({ rootDir: root, scope: "node-scripts", files, env });
  assert.deepEqual(first.uncacheableFiles, ["scripts/whole-repo.test.mjs"]);
  first.recordPassed();

  // Editing an unrelated workflow or unrelated script must NOT invalidate any of the cached script tests.
  await writeFile(path.join(root, ".github/workflows/other.yml"), "name: Other v2\n");
  await writeFile(path.join(root, "scripts/unrelated.mjs"), "export const unrelated = 2;\n");
  const afterUnrelated = partitionCachedTests({ rootDir: root, scope: "node-scripts", files, env });
  assert.deepEqual(afterUnrelated.cachedFiles, [
    "scripts/ci-only.test.mjs",
    "scripts/temp-readdir.test.mjs",
    "scripts/deploy.test.mjs",
    "scripts/install.test.mjs",
    "scripts/ifc.test.mjs",
  ]);
  assert.deepEqual(afterUnrelated.uncachedFiles, ["scripts/whole-repo.test.mjs"]);

  // Editing .github/workflows/ci.yml invalidates only ci-only.test.mjs (+ uncacheable whole-repo).
  await writeFile(path.join(root, ".github/workflows/ci.yml"), "name: CI v2\n");
  const afterCiYml = partitionCachedTests({ rootDir: root, scope: "node-scripts", files, env });
  assert.deepEqual(afterCiYml.uncachedFiles, ["scripts/ci-only.test.mjs", "scripts/whole-repo.test.mjs"]);
  afterCiYml.recordPassed();

  // Editing deploy/profiles/production.json or packages/hub/wrangler.toml invalidates only deploy.test.mjs.
  await writeFile(path.join(root, "deploy/profiles/production.json"), JSON.stringify({ name: "production", v: 2 }));
  const afterProfile = partitionCachedTests({ rootDir: root, scope: "node-scripts", files, env });
  assert.deepEqual(afterProfile.uncachedFiles, ["scripts/deploy.test.mjs", "scripts/whole-repo.test.mjs"]);
  afterProfile.recordPassed();

  await writeFile(path.join(root, "packages/hub/wrangler.toml"), "name = 'xmatrix-hub-v2'\n");
  const afterWrangler = partitionCachedTests({ rootDir: root, scope: "node-scripts", files, env });
  assert.deepEqual(afterWrangler.uncachedFiles, ["scripts/deploy.test.mjs", "scripts/whole-repo.test.mjs"]);
  afterWrangler.recordPassed();

  // Editing apps/web/public/install.sh invalidates only install.test.mjs.
  await writeFile(path.join(root, "apps/web/public/install.sh"), "#!/bin/sh\necho v2\n");
  const afterInstall = partitionCachedTests({ rootDir: root, scope: "node-scripts", files, env });
  assert.deepEqual(afterInstall.uncachedFiles, ["scripts/install.test.mjs", "scripts/whole-repo.test.mjs"]);
  afterInstall.recordPassed();

  // Editing apps/web/src/lib/bridge.ts invalidates only ifc.test.mjs.
  await writeFile(path.join(root, "apps/web/src/lib/bridge.ts"), "export const bridge = 2;\n");
  const afterBridge = partitionCachedTests({ rootDir: root, scope: "node-scripts", files, env });
  assert.deepEqual(afterBridge.uncachedFiles, ["scripts/ifc.test.mjs", "scripts/whole-repo.test.mjs"]);
});

test("trailing-slash rootDir produces identical hashes and precomputed planFile reuses and fails closed", async (t) => {
  const { root, env } = await setupFixture(t, {
    "packages/hub/package.json": JSON.stringify({ name: "@xmatrix/hub" }),
    "packages/hub/docs/spec.md": "spec v1\n",
    "packages/hub/src/alpha.ts": "export const alpha = 1;\n",
    "packages/hub/test/asset.test.mjs": "import { readFileSync } from 'node:fs';\nreadFileSync(new URL('../docs/spec.md', import.meta.url), 'utf8');\n",
    "packages/hub/test/alpha.test.mjs": "import { alpha } from '../src/alpha.ts';\nconsole.log(alpha);\n",
  });
  const files = ["packages/hub/test/asset.test.mjs", "packages/hub/test/alpha.test.mjs"];
  const withSlash = `${root}${path.sep}`;

  const normalizedPlan = partitionCachedTests({ rootDir: root, scope: "hub-files", files, env });
  const trailingSlashPlan = partitionCachedTests({ rootDir: withSlash, scope: "hub-files", files, env });
  for (const file of files) {
    assert.equal(
      trailingSlashPlan.hashes.get(file),
      normalizedPlan.hashes.get(file),
      `hash for ${file} must not depend on trailing slash in rootDir`,
    );
  }

  const planFile = path.join(root, "precomputed-plan.json");
  assert.equal(writeTestContentCachePlan(trailingSlashPlan, planFile), true);

  // Reusing the precomputed plan preserves the exact partition and records passing hashes.
  const reused = partitionCachedTests({ rootDir: root, scope: "hub-files", files, planFile, env });
  assert.deepEqual(reused.cachedFiles, []);
  assert.deepEqual(reused.uncachedFiles, files);
  reused.recordPassed();

  // Subsequent lookup with no changes hits the recorded cache for both files.
  const second = partitionCachedTests({ rootDir: withSlash, scope: "hub-files", files, env });
  assert.deepEqual(second.cachedFiles, files);
  assert.deepEqual(second.uncachedFiles, []);

  // Fail-closed: mismatched scope or file list ignores the stale plan file.
  const wrongScope = partitionCachedTests({ rootDir: root, scope: "other-scope", files, planFile, env });
  assert.equal(wrongScope.scope, "other-scope");
  assert.deepEqual(wrongScope.uncachedFiles, files);

  const subset = partitionCachedTests({ rootDir: root, scope: "hub-files", files: [files[0]], planFile, env });
  assert.deepEqual(subset.cachedFiles, [files[0]]);
  assert.deepEqual(subset.uncachedFiles, []);
});

test("loadTypescriptModule tracks static new URL targets precisely and fails closed on dynamic calls", async (t) => {
  const { root, env } = await setupFixture(t, {
    "packages/protocol/package.json": JSON.stringify({ name: "@xmatrix/protocol" }),
    "packages/protocol/src/alpha.ts": "export const alpha = 1;\n",
    "packages/protocol/src/beta.ts": "export const beta = 2;\n",
    "packages/protocol/test/load-typescript-module.mjs": [
      "import { pathToFileURL } from 'node:url';",
      "export async function loadTypescriptModule(sourceUrl) {",
      "  if (process.env.CI) return import(pathToFileURL(sourceUrl.pathname).href);",
      "  return import(`data:text/javascript;base64,${Buffer.from('export const x = 1;').toString('base64')}`);",
      "}",
      "",
    ].join("\n"),
    "packages/protocol/test/static.test.mjs": [
      "import { loadTypescriptModule } from './load-typescript-module.mjs';",
      "const mod = await loadTypescriptModule(",
      "  new URL('../src/alpha.ts', import.meta.url),",
      ");",
      "console.log(mod);",
      "",
    ].join("\n"),
    "packages/protocol/test/dynamic.test.mjs": [
      "import { loadTypescriptModule } from './load-typescript-module.mjs';",
      "const target = new URL('../src/alpha.ts', import.meta.url);",
      "const mod = await loadTypescriptModule(target);",
      "console.log(mod);",
      "",
    ].join("\n"),
  });
  const files = ["packages/protocol/test/static.test.mjs", "packages/protocol/test/dynamic.test.mjs"];
  partitionCachedTests({ rootDir: root, scope: "protocol-unit", files, env }).recordPassed();

  // Editing an unrelated protocol source file leaves the static-URL caller cached
  // while the dynamic caller fails closed and re-runs.
  await writeFile(path.join(root, "packages/protocol/src/beta.ts"), "export const beta = 3;\n");
  const afterBeta = partitionCachedTests({ rootDir: root, scope: "protocol-unit", files, env });
  assert.deepEqual(afterBeta.cachedFiles, ["packages/protocol/test/static.test.mjs"]);
  assert.deepEqual(afterBeta.uncachedFiles, ["packages/protocol/test/dynamic.test.mjs"]);
  afterBeta.recordPassed();

  // Editing the static URL's own target invalidates the static caller.
  await writeFile(path.join(root, "packages/protocol/src/alpha.ts"), "export const alpha = 2;\n");
  const afterAlpha = partitionCachedTests({ rootDir: root, scope: "protocol-unit", files, env });
  assert.deepEqual(afterAlpha.uncachedFiles, files);
});

test("package tests scanning cross-repo dirs via path.join(repoRoot, ...) invalidate when scanned files change", async (t) => {
  const { root, env } = await setupFixture(t, {
    "packages/protocol/package.json": JSON.stringify({ name: "@xmatrix/protocol" }),
    "packages/protocol/src/alpha.ts": "export const alpha = 1;\n",
    "apps/web/src/view.ts": "export const view = 'v1';\n",
    "packages/protocol/test/guardrail.test.mjs": [
      "import fs from 'node:fs';",
      "import path from 'node:path';",
      "import { fileURLToPath } from 'node:url';",
      "const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');",
      "const dirs = [path.join(repoRoot, 'packages/protocol/src'), path.join(repoRoot, 'apps/web/src')];",
      "console.log(fs.readdirSync(dirs[1]));",
      "",
    ].join("\n"),
    "packages/protocol/test/local.test.mjs": [
      "import { alpha } from '../src/alpha.ts';",
      "console.log(alpha);",
      "",
    ].join("\n"),
  });
  const files = ["packages/protocol/test/guardrail.test.mjs", "packages/protocol/test/local.test.mjs"];
  partitionCachedTests({ rootDir: root, scope: "protocol-unit", files, env }).recordPassed();

  // Editing apps/web/src must invalidate guardrail.test.mjs without invalidating local.test.mjs.
  await writeFile(path.join(root, "apps/web/src/view.ts"), "export const view = 'v2';\n");
  const afterWebEdit = partitionCachedTests({ rootDir: root, scope: "protocol-unit", files, env });
  assert.deepEqual(afterWebEdit.cachedFiles, ["packages/protocol/test/local.test.mjs"]);
  assert.deepEqual(afterWebEdit.uncachedFiles, ["packages/protocol/test/guardrail.test.mjs"]);
});

test("skipOpaqueIo resolves static fs/loader reads and pure tmpdir tests while failing closed on dynamic I/O", async (t) => {
  const { root, env } = await setupFixture(t, {
    "apps/web/package.json": JSON.stringify({ name: "@xmatrix/web" }),
    "apps/web/src/components/dashboard/typescript-require.cjs":
      "const fs = require('node:fs'); exports.loadTypeScriptModule = (p) => fs.readFileSync(p, 'utf8');\n",
    "apps/web/src/components/pages/page-editor.tsx":
      "export function makeReader(fn) { const readFile = { current: fn }; return readFile.current; }\n",
    "apps/web/src/components/dashboard/target.ts": "export const target = 1;\n",
    "apps/web/src/components/dashboard/helper-dep.ts": "export const dep = 1;\n",
    "apps/web/src/components/dashboard/loaded.ts":
      "import { dep } from './helper-dep.ts';\nexport const loaded = dep;\n",
    "apps/web/src/components/dashboard/unrelated.ts": "export const u = 1;\n",
    "apps/web/public/push-sw.js": "self.addEventListener('push', () => {});\n",
    "apps/web/scripts/tool.mjs":
      "import fs from 'node:fs';\nexport const check = (dir) => fs.existsSync(dir);\n",
    "apps/web/src/components/pages/editor.test.cjs":
      "const { makeReader } = require('./page-editor.tsx');\nconsole.log(makeReader);\n",
    "apps/web/src/components/dashboard/static-read.test.cjs": [
      "const fs = require('node:fs');",
      "const path = require('node:path');",
      "const read = (rel) => fs.readFileSync(path.join(__dirname, rel), 'utf8');",
      "const src = read('target.ts');",
      "const sw = fs.readFileSync(path.join(__dirname, '../../../public/push-sw.js'), 'utf8');",
      "console.log(src, sw);",
      "",
    ].join("\n"),
    "apps/web/src/components/dashboard/static-loader.test.cjs": [
      "const { loadTypeScriptModule } = require('./typescript-require.cjs');",
      "const mod = loadTypeScriptModule(__dirname + '/loaded.ts');",
      "console.log(mod);",
      "",
    ].join("\n"),
    "apps/web/scripts/tmpdir-only.test.mjs": [
      "import fs from 'node:fs';",
      "import os from 'node:os';",
      "import path from 'node:path';",
      "import { fileURLToPath } from 'node:url';",
      "import { check } from './tool.mjs';",
      "const TOOL = path.join(path.dirname(fileURLToPath(import.meta.url)), 'tool.mjs');",
      "const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'x-'));",
      "console.log(TOOL, check(dir), fs.existsSync(path.join(dir, 'a')));",
      "",
    ].join("\n"),
    "apps/web/src/components/dashboard/dynamic-read.test.cjs": [
      "const fs = require('node:fs');",
      "const path = require('node:path');",
      "const pick = (name) => fs.readFileSync(path.join(__dirname, name), 'utf8');",
      "const dynamicName = process.env.FILE || 'target.ts';",
      "console.log(pick(dynamicName));",
      "",
    ].join("\n"),
  });

  const files = [
    "apps/web/src/components/pages/editor.test.cjs",
    "apps/web/src/components/dashboard/static-read.test.cjs",
    "apps/web/src/components/dashboard/static-loader.test.cjs",
    "apps/web/scripts/tmpdir-only.test.mjs",
    "apps/web/src/components/dashboard/dynamic-read.test.cjs",
  ];
  const opts = {
    rootDir: root,
    scope: "web-unit",
    files,
    skipOpaqueIo: true,
    ignoreOpaqueFiles: [
      "apps/web/src/components/dashboard/typescript-require.cjs",
      "apps/web/scripts/tool.mjs",
    ],
    env,
  };

  const first = partitionCachedTests(opts);
  assert.deepEqual(first.uncacheableFiles, ["apps/web/src/components/dashboard/dynamic-read.test.cjs"]);
  first.recordPassed();

  // Unrelated edit keeps all four statically-bounded tests cached.
  await writeFile(path.join(root, "apps/web/src/components/dashboard/unrelated.ts"), "export const u = 2;\n");
  const afterUnrelated = partitionCachedTests(opts);
  assert.deepEqual(afterUnrelated.cachedFiles, files.slice(0, 4));
  assert.deepEqual(afterUnrelated.uncachedFiles, [files[4]]);

  // Editing static readFileSync target invalidates only static-read.test.cjs.
  await writeFile(path.join(root, "apps/web/public/push-sw.js"), "self.addEventListener('push', () => 1);\n");
  const afterSw = partitionCachedTests(opts);
  assert.deepEqual(afterSw.uncachedFiles, [files[1], files[4]]);
  afterSw.recordPassed();

  // Editing transitive import of loadTypeScriptModule target invalidates only static-loader.test.cjs.
  await writeFile(path.join(root, "apps/web/src/components/dashboard/helper-dep.ts"), "export const dep = 2;\n");
  const afterDep = partitionCachedTests(opts);
  assert.deepEqual(afterDep.uncachedFiles, [files[2], files[4]]);
  afterDep.recordPassed();

  // Editing the script tested by tmpdir-only.test.mjs invalidates only tmpdir-only.test.mjs.
  await writeFile(
    path.join(root, "apps/web/scripts/tool.mjs"),
    "import fs from 'node:fs';\nexport const check = (dir) => Boolean(fs.existsSync(dir));\n",
  );
  const afterTool = partitionCachedTests(opts);
  assert.deepEqual(afterTool.uncachedFiles, [files[3], files[4]]);
  afterTool.recordPassed();

  // Adding a repo-relative fs read to tmpdir-only.test.mjs fails closed if dynamic.
  await writeFile(
    path.join(root, "apps/web/scripts/tmpdir-only.test.mjs"),
    [
      "import fs from 'node:fs';",
      "import os from 'node:os';",
      "import path from 'node:path';",
      "import { check } from './tool.mjs';",
      "const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'x-'));",
      "console.log(check(dir), fs.readFileSync(process.env.ANY_FILE, 'utf8'));",
      "",
    ].join("\n"),
  );
  const afterDynamicTmp = partitionCachedTests(opts);
  assert.equal(afterDynamicTmp.uncacheableFiles.includes(files[3]), true);
});

test("pure generated ESM modules slice named imports by symbol closure and fail closed on impurity or namespace imports", async (t) => {
  const makeCoreJs = ({
    alphaBody = "return _M0FP27xmatrix4core10helper__fn(x) + 1;",
    betaRecNum = 10,
    betaRecVal = 42,
    helperBody = "return v * 2;",
    extraTopLevel = "",
    mutateVar = false,
  } = {}) => [
    "// Generated pure module fixture",
    "function _M0TP27xmatrix4core7Outcome(a, b) { this.a = a; this.b = b; }",
    "class $PanicError extends Error {}",
    `var _M0FP27xmatrix4core9beta__fnN6recordS${betaRecNum} = new _M0TP27xmatrix4core7Outcome(${betaRecVal}, true);`,
    `function _M0FP27xmatrix4core10helper__fn(v) { ${helperBody} }`,
    `function _M0FP27xmatrix4core8alpha__fn(x) { ${mutateVar ? `_M0FP27xmatrix4core9beta__fnN6recordS${betaRecNum} = new _M0TP27xmatrix4core7Outcome(0, false); ` : ""}${alphaBody} }`,
    `function _M0FP27xmatrix4core7beta__fn() { return _M0FP27xmatrix4core9beta__fnN6recordS${betaRecNum}; }`,
    extraTopLevel,
    "export { _M0FP27xmatrix4core8alpha__fn as alpha_fn, _M0FP27xmatrix4core7beta__fn as beta_fn };",
    "",
  ].filter(Boolean).join("\n");

  const { root, env } = await setupFixture(t, {
    "packages/core-mbt/package.json": JSON.stringify({
      name: "@xmatrix/core-mbt",
      exports: { ".": { default: "./dist/index.js" } },
      imports: { "#mbt": { default: "./generated/core.js" } },
    }),
    "packages/core-mbt/generated/core.js": makeCoreJs(),
    "packages/core-mbt/src/alpha.ts": "import { alpha_fn } from '#mbt';\nexport const runAlpha = (x: number) => alpha_fn(x);\n",
    "packages/core-mbt/src/beta.ts": "import { beta_fn } from '#mbt';\nexport const runBeta = () => beta_fn();\n",
    "packages/core-mbt/src/ns.ts": "import * as mbt from '#mbt';\nexport const runNs = () => mbt.beta_fn();\n",
    "packages/core-mbt/src/dyn-ns.ts": "import * as mbt from '#mbt';\nexport const runDynNs = () => Object.keys(mbt);\n",
    "packages/core-mbt/src/index.ts": [
      "export * from './alpha.js';",
      "export * from './beta.js';",
      "export * from './ns.js';",
      "export * from './dyn-ns.js';",
      "",
    ].join("\n"),
    "packages/protocol/package.json": JSON.stringify({
      name: "@xmatrix/protocol",
      dependencies: { "@xmatrix/core-mbt": "workspace:*" },
    }),
    "packages/protocol/test/alpha.test.mjs": "import { runAlpha } from '@xmatrix/core-mbt';\nconsole.log(runAlpha(1));\n",
    "packages/protocol/test/beta.test.mjs": "import { runBeta } from '@xmatrix/core-mbt';\nconsole.log(runBeta());\n",
    "packages/protocol/test/ns.test.mjs": "import { runNs } from '@xmatrix/core-mbt';\nconsole.log(runNs());\n",
    "packages/protocol/test/dyn-ns.test.mjs": "import { runDynNs } from '@xmatrix/core-mbt';\nconsole.log(runDynNs());\n",
  });

  const files = [
    "packages/protocol/test/alpha.test.mjs",
    "packages/protocol/test/beta.test.mjs",
    "packages/protocol/test/ns.test.mjs",
    "packages/protocol/test/dyn-ns.test.mjs",
  ];
  const coreJsPath = path.join(root, "packages/core-mbt/generated/core.js");

  partitionCachedTests({ rootDir: root, scope: "protocol-unit", files, env }).recordPassed();

  // 1. Changing alpha_fn AND renumbering beta_fn's compiler record suffix S10 -> S11
  // invalidates alpha and dynamic namespace-import dyn-ns, while keeping beta and
  // static dot-access namespace-import ns cached.
  await writeFile(coreJsPath, makeCoreJs({
    alphaBody: "return _M0FP27xmatrix4core10helper__fn(x) + 2;",
    betaRecNum: 11,
  }));
  const afterAlpha = partitionCachedTests({ rootDir: root, scope: "protocol-unit", files, env });
  assert.deepEqual(afterAlpha.cachedFiles, [
    "packages/protocol/test/beta.test.mjs",
    "packages/protocol/test/ns.test.mjs",
  ]);
  assert.deepEqual(afterAlpha.uncachedFiles, [
    "packages/protocol/test/alpha.test.mjs",
    "packages/protocol/test/dyn-ns.test.mjs",
  ]);
  afterAlpha.recordPassed();

  // 2. Changing transitive helper used by alpha_fn invalidates alpha and dyn-ns, not beta or ns.
  await writeFile(coreJsPath, makeCoreJs({
    alphaBody: "return _M0FP27xmatrix4core10helper__fn(x) + 2;",
    betaRecNum: 11,
    helperBody: "return v * 3;",
  }));
  const afterHelper = partitionCachedTests({ rootDir: root, scope: "protocol-unit", files, env });
  assert.deepEqual(afterHelper.cachedFiles, [
    "packages/protocol/test/beta.test.mjs",
    "packages/protocol/test/ns.test.mjs",
  ]);
  assert.deepEqual(afterHelper.uncachedFiles, [
    "packages/protocol/test/alpha.test.mjs",
    "packages/protocol/test/dyn-ns.test.mjs",
  ]);
  afterHelper.recordPassed();

  // 3. Changing beta_fn's record constant value invalidates beta, ns, and dyn-ns, not alpha.
  await writeFile(coreJsPath, makeCoreJs({
    alphaBody: "return _M0FP27xmatrix4core10helper__fn(x) + 2;",
    betaRecNum: 11,
    helperBody: "return v * 3;",
    betaRecVal: 99,
  }));
  const afterBetaVal = partitionCachedTests({ rootDir: root, scope: "protocol-unit", files, env });
  assert.deepEqual(afterBetaVal.cachedFiles, ["packages/protocol/test/alpha.test.mjs"]);
  assert.deepEqual(afterBetaVal.uncachedFiles, [
    "packages/protocol/test/beta.test.mjs",
    "packages/protocol/test/ns.test.mjs",
    "packages/protocol/test/dyn-ns.test.mjs",
  ]);
  afterBetaVal.recordPassed();

  // 4. Introducing a top-level var mutation fails closed and invalidates every importer.
  await writeFile(coreJsPath, makeCoreJs({
    alphaBody: "return _M0FP27xmatrix4core10helper__fn(x) + 2;",
    betaRecNum: 11,
    helperBody: "return v * 3;",
    betaRecVal: 99,
    mutateVar: true,
  }));
  const afterMutate = partitionCachedTests({ rootDir: root, scope: "protocol-unit", files, env });
  assert.deepEqual(afterMutate.cachedFiles, []);
  assert.deepEqual(afterMutate.uncachedFiles, files);
  afterMutate.recordPassed();

  // 5. Introducing a side-effectful top-level call fails closed and invalidates every importer.
  await writeFile(coreJsPath, makeCoreJs({
    alphaBody: "return _M0FP27xmatrix4core10helper__fn(x) + 2;",
    betaRecNum: 11,
    helperBody: "return v * 3;",
    betaRecVal: 99,
    extraTopLevel: "var sideEffect = _M0FP27xmatrix4core10helper__fn(1);",
  }));
  const afterSideEffect = partitionCachedTests({ rootDir: root, scope: "protocol-unit", files, env });
  assert.deepEqual(afterSideEffect.cachedFiles, []);
  assert.deepEqual(afterSideEffect.uncachedFiles, files);
});

test("resolves wildcard #mbt/* subpath imports to co-located generated MoonBit bundles with per-symbol closures", async (t) => {
  const { root, env } = await setupFixture(t, {
    "packages/hub/package.json": JSON.stringify({
      name: "@xmatrix/hub",
      imports: { "#mbt/*": { types: "./src/generated/*.d.ts", default: "./src/generated/*.js" } },
    }),
    "packages/hub/src/generated/planner.js": [
      "function _M0FPplanner5first(x) { return x + 1; }",
      "function _M0FPplanner6second(x) { return x + 10; }",
      "export { _M0FPplanner5first as firstPlan, _M0FPplanner6second as secondPlan }",
      "",
    ].join("\n"),
    "packages/hub/src/first.ts": "import { firstPlan } from '#mbt/planner';\nexport const execFirst = (n) => firstPlan(n);\n",
    "packages/hub/src/second.ts": "import { secondPlan } from '#mbt/planner';\nexport const execSecond = (n) => secondPlan(n);\n",
    "packages/hub/test/first.test.mjs": "import { execFirst } from '../src/first.ts';\nconsole.log(execFirst(1));\n",
    "packages/hub/test/second.test.mjs": "import { execSecond } from '../src/second.ts';\nconsole.log(execSecond(1));\n",
  });
  const hubTests = ["packages/hub/test/first.test.mjs", "packages/hub/test/second.test.mjs"];
  partitionCachedTests({ rootDir: root, scope: "hub-mbt", files: hubTests, env }).recordPassed();

  await writeFile(
    path.join(root, "packages/hub/src/generated/planner.js"),
    [
      "function _M0FPplanner5first(x) { return x + 1; }",
      "function _M0FPplanner6second(x) { return x + 20; }",
      "export { _M0FPplanner5first as firstPlan, _M0FPplanner6second as secondPlan }",
      "",
    ].join("\n"),
  );
  const next = partitionCachedTests({ rootDir: root, scope: "hub-mbt", files: hubTests, env });
  assert.deepEqual(next.cachedFiles, ["packages/hub/test/first.test.mjs"]);
  assert.deepEqual(next.uncachedFiles, ["packages/hub/test/second.test.mjs"]);
});

test("tracks canonical protocol corpus, TS/CJS loaders, Hub E2E/resources, DB migrate, and script fixture soundly while failing closed on drift", async (t) => {
  const { root, env } = await setupFixture(t, {
    "docs/guide/intro.md": "# Intro\n",
    "docs/releases/5.1.39/web.md": "# Web 5.1.39\n",
    "packages/protocol/package.json": JSON.stringify({ name: "@xmatrix/protocol" }),
    "packages/protocol/src/hex.ts": "export const hex = () => '00';\n",
    "packages/protocol/test/load-typescript-module.mjs": [
      'import { existsSync } from "node:fs";',
      'import { readFile } from "node:fs/promises";',
      "export async function loadTypescriptModule(sourceUrl) {",
      '  const distPath = ""; if (existsSync(distPath)) return {};',
      '  const source = await readFile(sourceUrl, "utf8");',
      '  const json = await readFile(new URL(specifier, sourceUrl), "utf8");',
      "  return { source, json };",
      "}",
    ].join("\n"),
    "packages/protocol/test/page-document-corpus.mjs": [
      'import { readdirSync, readFileSync, statSync } from "node:fs";',
      'const docsRoot = new URL("../../../docs/", import.meta.url);',
      "export function walk(dir) {",
      '  return readdirSync(dir).flatMap((name) => { const entry = new URL(name, dir); if (statSync(entry).isDirectory()) { if (name === "releases") return []; return []; } return [readFileSync(file, "utf8")]; });',
      "}",
    ].join("\n"),
    "packages/protocol/test/corpus.test.mjs": 'import { walk } from "./page-document-corpus.mjs";\nconsole.log(walk);\n',
    "packages/protocol/test/static-loader.test.mjs": 'import { loadTypescriptModule } from "./load-typescript-module.mjs";\nawait loadTypescriptModule(new URL("../src/hex.ts", import.meta.url));\n',
    "packages/protocol/test/dynamic-loader.test.mjs": 'import { loadTypescriptModule } from "./load-typescript-module.mjs";\nconst p = "../src/hex.ts";\nawait loadTypescriptModule(new URL(p, import.meta.url));\n',
    "packages/hub/package.json": JSON.stringify({ name: "@xmatrix/hub" }),
    "packages/hub/wrangler.test.toml": 'name = "hub-test"\n',
    "packages/hub/src/route.ts": "export const route = 1;\n",
    "packages/hub/test/support/commonjs-source-module.mjs": [
      'import { readFile } from "node:fs/promises";',
      "export async function loadCommonJsSourceModule(sourcefile) {",
      '  return readFile(sourcefile, "utf8");',
      "}",
    ].join("\n"),
    "packages/hub/test/hub-test-resources.mjs": [
      'import { readFileSync, readdirSync } from "node:fs";',
      'export const a = () => [readFileSync("/sys/fs/cgroup/memory.max", "utf8"), readFileSync("/proc/stat", "utf8"), readFileSync("/proc/pressure/cpu", "utf8"), readFileSync("/proc/meminfo", "utf8"), readdirSync(directory)];',
    ].join("\n"),
    "packages/hub/test/e2e-utils.mjs": [
      'import { existsSync } from "node:fs";',
      'import { a } from "./hub-test-resources.mjs";',
      "export const startHubWorker = () => existsSync(process.env.XMATRIX_HUB_PREBUNDLED_DEFAULT_ENTRY) && existsSync(process.env.XMATRIX_HUB_PREBUNDLED_DEFAULT_CONFIG) && a;",
    ].join("\n"),
    "packages/hub/test/static-cjs.test.mjs": 'import { loadCommonJsSourceModule } from "./support/commonjs-source-module.mjs";\nawait loadCommonJsSourceModule(new URL("../src/route.ts", import.meta.url));\n',
    "packages/hub/test/dynamic-cjs.test.mjs": 'import { loadCommonJsSourceModule } from "./support/commonjs-source-module.mjs";\nconst n = "route";\nawait loadCommonJsSourceModule(new URL("../src/" + n + ".ts", import.meta.url));\n',
    "packages/hub/test/sample.e2e.mjs": 'import { startHubWorker } from "./e2e-utils.mjs";\nconsole.log(startHubWorker);\n',
    "packages/db/package.json": JSON.stringify({ name: "@xmatrix/db" }),
    "packages/db/migrations/0000_init.sql": "CREATE TABLE t(id int);\n",
    "packages/db/scripts/migrate.mjs": [
      'import { readdir, readFile } from "node:fs/promises";',
      'const defaultDir = "packages/db/migrations";',
      'export async function loadMigrationManifest(directory = defaultDir) { const names = await readdir(directory); return Promise.all(names.map((name) => readFile(resolve(directory, name), "utf8"))); }',
    ].join("\n"),
    "packages/db/test/migrate-ok.test.mjs": 'import { loadMigrationManifest } from "../scripts/migrate.mjs";\nawait loadMigrationManifest();\n',
    "packages/db/test/migrate-bad.test.mjs": 'import path from "node:path";\nimport { loadMigrationManifest } from "../scripts/migrate.mjs";\nconst customDir = path.join(__dirname, "..");\nawait loadMigrationManifest(customDir);\n',
    ".github/workflows/ci.yml": "name: CI\n",
    "scripts/script-test-fixture.mjs": [
      'import fs from "node:fs";',
      'import path from "node:path";',
      'export const rootDir = path.resolve(".");',
      'export const readRepoFile = (relative) => fs.readFileSync(path.join(rootDir, relative), "utf8");',
      'export function finishDaemonHarness(workDir, callLog, result) { return fs.existsSync(callLog) ? fs.readFileSync(callLog, "utf8") : ""; }',
    ].join("\n"),
    "scripts/fixture-static.test.mjs": [
      'import { readFileSync, mkdtempSync } from "node:fs";',
      'import { tmpdir } from "node:os";',
      'import path from "node:path";',
      'import { readRepoFile } from "./script-test-fixture.mjs";',
      'const read = (file) => readFileSync(new URL(`../.github/workflows/${file}`, import.meta.url), "utf8");',
      'const wf = read("ci.yml");',
      'const dir = mkdtempSync(path.join(tmpdir(), "fx-"));',
      'const out = readFileSync(path.join(dir, "out.txt"), "utf8");',
      'console.log(readRepoFile(".github/workflows/ci.yml"), wf, out);',
    ].join("\n"),
    "scripts/fixture-dynamic.test.mjs": [
      'import { readRepoFile } from "./script-test-fixture.mjs";',
      'const target = ".github/workflows/ci.yml";',
      "console.log(readRepoFile(target));",
    ].join("\n"),
  });

  // 1. Protocol corpus + TS loader
  const protoFiles = [
    "packages/protocol/test/corpus.test.mjs",
    "packages/protocol/test/static-loader.test.mjs",
    "packages/protocol/test/dynamic-loader.test.mjs",
  ];
  const p1 = partitionCachedTests({ rootDir: root, scope: "proto-sound", files: protoFiles, env });
  assert.deepEqual(p1.uncacheableFiles, ["packages/protocol/test/dynamic-loader.test.mjs"]);
  p1.recordPassed();
  // Editing docs/releases/** must NOT invalidate corpus.test.mjs
  await writeFile(path.join(root, "docs/releases/5.1.39/web.md"), "# Web 5.1.39 updated\n");
  const pAfterReleaseDoc = partitionCachedTests({ rootDir: root, scope: "proto-sound", files: protoFiles, env });
  assert.deepEqual(pAfterReleaseDoc.cachedFiles, [
    "packages/protocol/test/corpus.test.mjs",
    "packages/protocol/test/static-loader.test.mjs",
  ]);
  // Editing docs/guide/intro.md MUST invalidate corpus.test.mjs (not static-loader.test.mjs)
  await writeFile(path.join(root, "docs/guide/intro.md"), "# Intro v2\n");
  const pAfterDoc = partitionCachedTests({ rootDir: root, scope: "proto-sound", files: protoFiles, env });
  assert.deepEqual(pAfterDoc.cachedFiles, ["packages/protocol/test/static-loader.test.mjs"]);
  assert.deepEqual(pAfterDoc.uncachedFiles, [
    "packages/protocol/test/corpus.test.mjs",
    "packages/protocol/test/dynamic-loader.test.mjs",
  ]);
  // Editing packages/protocol/src/hex.ts MUST invalidate static-loader.test.mjs
  await writeFile(path.join(root, "packages/protocol/src/hex.ts"), "export const hex = () => 'ff';\n");
  const pAfterHex = partitionCachedTests({ rootDir: root, scope: "proto-sound", files: protoFiles, env });
  assert.deepEqual(pAfterHex.cachedFiles, []);

  // 2. Hub CJS loader + E2E utils
  const hubFiles = [
    "packages/hub/test/static-cjs.test.mjs",
    "packages/hub/test/dynamic-cjs.test.mjs",
    "packages/hub/test/sample.e2e.mjs",
  ];
  const h1 = partitionCachedTests({ rootDir: root, scope: "hub-sound", files: hubFiles, env });
  assert.deepEqual(h1.uncacheableFiles, ["packages/hub/test/dynamic-cjs.test.mjs"]);
  h1.recordPassed();
  const h2 = partitionCachedTests({ rootDir: root, scope: "hub-sound", files: hubFiles, env });
  assert.deepEqual(h2.cachedFiles, [
    "packages/hub/test/static-cjs.test.mjs",
    "packages/hub/test/sample.e2e.mjs",
  ]);
  await writeFile(path.join(root, "packages/hub/src/route.ts"), "export const route = 2;\n");
  const h3 = partitionCachedTests({ rootDir: root, scope: "hub-sound", files: hubFiles, env });
  assert.deepEqual(h3.cachedFiles, []);

  // 3. DB migrate.mjs
  const dbFiles = [
    "packages/db/test/migrate-ok.test.mjs",
    "packages/db/test/migrate-bad.test.mjs",
  ];
  const d1 = partitionCachedTests({ rootDir: root, scope: "db-sound", files: dbFiles, env });
  assert.deepEqual(d1.uncacheableFiles, ["packages/db/test/migrate-bad.test.mjs"]);
  d1.recordPassed();
  const d2 = partitionCachedTests({ rootDir: root, scope: "db-sound", files: dbFiles, env });
  assert.deepEqual(d2.cachedFiles, ["packages/db/test/migrate-ok.test.mjs"]);
  await writeFile(path.join(root, "packages/db/migrations/0000_init.sql"), "CREATE TABLE t(id bigint);\n");
  const d3 = partitionCachedTests({ rootDir: root, scope: "db-sound", files: dbFiles, env });
  assert.deepEqual(d3.cachedFiles, []);

  // 4. Script fixture + mixed static/tmpdir test
  const scriptFiles = [
    "scripts/fixture-static.test.mjs",
    "scripts/fixture-dynamic.test.mjs",
  ];
  const s1 = partitionCachedTests({ rootDir: root, scope: "script-sound", files: scriptFiles, env });
  assert.deepEqual(s1.uncacheableFiles, ["scripts/fixture-dynamic.test.mjs"]);
  s1.recordPassed();
  const s2 = partitionCachedTests({ rootDir: root, scope: "script-sound", files: scriptFiles, env });
  assert.deepEqual(s2.cachedFiles, ["scripts/fixture-static.test.mjs"]);
  await writeFile(path.join(root, ".github/workflows/ci.yml"), "name: CI v2\n");
  const s3 = partitionCachedTests({ rootDir: root, scope: "script-sound", files: scriptFiles, env });
  assert.deepEqual(s3.cachedFiles, []);
});

test("postgres-migration.fixture.mjs and dingtalk-crossdb.fixture.mjs cache soundly and fail closed on drift", async (t) => {
  const { root, env } = await setupFixture(t, {
    "package.json": JSON.stringify({ name: "fixture-root", private: true }),
    "packages/db/package.json": JSON.stringify({ name: "@xmatrix/db" }),
    "packages/db/migrations/0001_init.sql": "CREATE TABLE a(id int);\n",
    "packages/db/test/postgres-migration.fixture.mjs": [
      'import { readFile } from "node:fs/promises";',
      "const MIGRATION_FILE_RE = /^[A-Za-z0-9_.-]+\\.sql$/u;",
      "export function readMigrationSql(filename) {",
      '  if (typeof filename !== "string" || !MIGRATION_FILE_RE.test(filename) || filename.includes("..")) throw new Error("bad");',
      '  return readFile(new URL(`../migrations/${filename}`, import.meta.url), "utf8");',
      "}",
    ].join("\n"),
    "packages/db/test/uses-mig.test.mjs": 'import { readMigrationSql } from "./postgres-migration.fixture.mjs";\nconsole.log(readMigrationSql);\n',
    "packages/db/test/dingtalk-crossdb.fixture.mjs": [
      'import { readFile } from "node:fs/promises";',
      "export const serversFile=process.env.XMATRIX_DINGTALK_CROSSDB_SERVERS;",
      "export async function crossFixture() { return JSON.parse(await readFile(serversFile,'utf8')); }",
    ].join("\n"),
    "packages/db/test/uses-crossdb.test.mjs": 'import { crossFixture } from "./dingtalk-crossdb.fixture.mjs";\nconsole.log(crossFixture);\n',
  });
  const files = [
    "packages/db/test/uses-mig.test.mjs",
    "packages/db/test/uses-crossdb.test.mjs",
  ];
  const r1 = partitionCachedTests({ rootDir: root, scope: "pg-fx", files, forcePostgres: true, env });
  assert.deepEqual(r1.uncacheableFiles, []);
  r1.recordPassed();
  const r2 = partitionCachedTests({ rootDir: root, scope: "pg-fx", files, forcePostgres: true, env });
  assert.deepEqual(r2.cachedFiles, files);

  // Editing any SQL migration invalidates both postgres tests.
  await writeFile(path.join(root, "packages/db/migrations/0001_init.sql"), "CREATE TABLE a(id bigint);\n");
  const r3 = partitionCachedTests({ rootDir: root, scope: "pg-fx", files, forcePostgres: true, env });
  assert.deepEqual(r3.cachedFiles, []);
  r3.recordPassed();

  // Drifting postgres-migration.fixture.mjs (removing filename guard) fails closed.
  await writeFile(
    path.join(root, "packages/db/test/postgres-migration.fixture.mjs"),
    'import { readFile } from "node:fs/promises";\nexport const readMigrationSql = (f) => readFile(new URL(`../migrations/${f}`, import.meta.url), "utf8");\n',
  );
  const r4 = partitionCachedTests({ rootDir: root, scope: "pg-fx", files, forcePostgres: true, env });
  assert.deepEqual(r4.uncacheableFiles, ["packages/db/test/uses-mig.test.mjs"]);

  // Drifting dingtalk-crossdb.fixture.mjs (adding a second readFile) fails closed.
  await writeFile(
    path.join(root, "packages/db/test/dingtalk-crossdb.fixture.mjs"),
    'import { readFile } from "node:fs/promises";\nexport const serversFile=process.env.XMATRIX_DINGTALK_CROSSDB_SERVERS;\nexport async function crossFixture(p) { return [await readFile(serversFile,\'utf8\'), await readFile(p,\'utf8\')]; }\n',
  );
  const r5 = partitionCachedTests({ rootDir: root, scope: "pg-fx", files, forcePostgres: true, env });
  assert.deepEqual(r5.uncacheableFiles, files);
});

test("consolidated MoonBit bundles slice per export across prototype.$tag, $reinterpret_view, $bytes_literal, random_seed, static Map, Ref writers, and compiler renumbering", async (t) => {
  const makeBundle = ({
    tag = 1,
    alphaConstrNum = 100,
    alphaText = "alpha-v1",
    genericName = "_M0MPC15array10FixedArray11from__arrayGsE",
    bytesLitNum = 0,
    writerBody = "_M0FP37xmatrix4test15preset__registry.val = next;",
    extraGlobalThis = false,
    badScratchUse = false,
    mutateBytes = false,
    mapEntriesVal = '"k1"',
  } = {}) => [
    "// Generated MoonBit consolidated bundle fixture",
    "var $reinterpret_view = new DataView(new ArrayBuffer(8));",
    "function $i64_reinterpret_f64(a) { $reinterpret_view.setBigUint64(0, BigInt.asUintN(64, a), false); return $reinterpret_view.getFloat64(0, false); }",
    `var $bytes_literal$${bytesLitNum} = new Uint8Array([1, 2, 3]);`,
    "function _M0DTPC14json4Json4Null() {}",
    `_M0DTPC14json4Json4Null.prototype.$tag = ${tag};`,
    "function _M0TPC13ref3Ref(v) { this.val = v; }",
    "function _M0MPB3Map3Map() { return {}; }",
    "function _M0MPB3Map3set(m, k, v) { m[k] = v; }",
    "var _M0FPB12random__seed = () => { const cryptoObj = globalThis.crypto; return cryptoObj ? 1 : 0; };",
    "var _M0FPB19int__to__string__js = (x, radix) => x.toString(radix);",
    "var _M0FPB18double__max__value = $i64_reinterpret_f64(9218868437227405311n);",
    "var _M0FPB4seed = _M0FPB12random__seed();",
    `var _M0FP37xmatrix4test5alphaN6constrS${alphaConstrNum} = ${JSON.stringify(alphaText)};`,
    `function ${genericName}(arr) { return arr; }`,
    `function _M0FP37xmatrix4test7entries() { return [{ _0: ${mapEntriesVal}, _1: "v1" }]; }`,
    "const _bind = [];",
    "const m = _M0MPB3Map3Map();",
    "const _bind$2 = _M0FP37xmatrix4test7entries();",
    "let _tmp = 0;",
    "while (true) { const i = _tmp; if (i < _bind$2.length) { _M0MPB3Map3set(m, _bind$2[i]._0, _bind$2[i]._1); _tmp = i + 1 | 0; continue; } else { break; } }",
    "var _M0FP37xmatrix4test10static__map = m;",
    "var _M0FP37xmatrix4test15preset__registry = new _M0TPC13ref3Ref([]);",
    `function _M0FP37xmatrix4test12write__preset(next) { ${writerBody} return 1; }`,
    "function _M0FP37xmatrix4test11read__preset() { return _M0FP37xmatrix4test15preset__registry.val; }",
    `function _M0FP37xmatrix4test5alpha(x) { let eval$$ = x; const window = 1; ${extraGlobalThis ? "void globalThis.foo; " : ""}${badScratchUse ? "void $reinterpret_view; " : ""}${mutateBytes ? `$bytes_literal$${bytesLitNum}.fill(0); ` : ""}return ${genericName}([_M0FP37xmatrix4test5alphaN6constrS${alphaConstrNum}, eval$$, window, $bytes_literal$${bytesLitNum}]); }`,
    "function _M0FP37xmatrix4test4beta() { return new _M0DTPC14json4Json4Null(); }",
    "export { _M0FP37xmatrix4test5alpha as alphaFn, _M0FP37xmatrix4test4beta as betaFn, _M0FP37xmatrix4test11read__preset as readPreset, _M0FP37xmatrix4test12write__preset as writePreset };",
    "",
  ].join("\n");

  const { root, env } = await setupFixture(t, {
    "packages/hub/package.json": JSON.stringify({
      name: "@xmatrix/hub",
      imports: {
        "#mbt/mod_a": { types: "./src/generated/hub_bundle.d.ts", default: "./src/generated/hub_bundle.js" },
        "#mbt/mod_b": { types: "./src/generated/hub_bundle.d.ts", default: "./src/generated/hub_bundle.js" },
      },
    }),
    "packages/hub/src/generated/hub_bundle.d.ts": [
      "export interface RoutePlan { status: number; }",
      "export function alphaFn(x: number): unknown;",
      "export function betaFn(): RoutePlan;",
      "export function readPreset(): unknown;",
      "export function writePreset(next: unknown): number;",
    ].join("\n"),
    "packages/hub/src/generated/hub_bundle.js": makeBundle(),
    "packages/hub/src/a.ts": "import * as mbt from '#mbt/mod_a';\nexport const runA = (x: number): mbt.RoutePlan => mbt.alphaFn(x) as mbt.RoutePlan;\n",
    "packages/hub/src/b.ts": "import { betaFn } from '#mbt/mod_b';\nexport const runB = () => betaFn();\n",
    "packages/hub/src/p.ts": "import { readPreset } from '#mbt/mod_b';\nexport const runP = () => readPreset();\n",
    "packages/hub/test/a.test.mjs": "import { runA } from '../src/a.ts';\nconsole.log(runA(1));\n",
    "packages/hub/test/b.test.mjs": "import { runB } from '../src/b.ts';\nconsole.log(runB());\n",
    "packages/hub/test/p.test.mjs": "import { runP } from '../src/p.ts';\nconsole.log(runP());\n",
  });

  const files = [
    "packages/hub/test/a.test.mjs",
    "packages/hub/test/b.test.mjs",
    "packages/hub/test/p.test.mjs",
  ];
  const bundlePath = path.join(root, "packages/hub/src/generated/hub_bundle.js");
  const pkgPath = path.join(root, "packages/hub/package.json");

  partitionCachedTests({ rootDir: root, scope: "mbt-bundle", files, env }).recordPassed();

  // 1. Compiler renumbering (N6constrS100->S999, $bytes_literal$0->$1, monomorphized generic rename)
  // AND adding a new unused `#mbt/mod_c` exact import in package.json keep ALL tests cached.
  await writeFile(bundlePath, makeBundle({
    alphaConstrNum: 999,
    genericName: "_M0MPC15array10FixedArray11from__arrayGRP9OtherTypeE",
    bytesLitNum: 1,
  }));
  await writeFile(pkgPath, JSON.stringify({
    name: "@xmatrix/hub",
    imports: {
      "#mbt/mod_a": { types: "./src/generated/hub_bundle.d.ts", default: "./src/generated/hub_bundle.js" },
      "#mbt/mod_b": { types: "./src/generated/hub_bundle.d.ts", default: "./src/generated/hub_bundle.js" },
      "#mbt/mod_c": { types: "./src/generated/hub_bundle.d.ts", default: "./src/generated/hub_bundle.js" },
    },
  }));
  const afterRenumber = partitionCachedTests({ rootDir: root, scope: "mbt-bundle", files, env });
  assert.deepEqual(afterRenumber.cachedFiles, files);
  assert.deepEqual(afterRenumber.uncachedFiles, []);

  // 2. Changing alpha's constant value invalidates ONLY a.test.mjs (even though a.ts uses `import * as mbt` + `mbt.RoutePlan` type!).
  await writeFile(bundlePath, makeBundle({
    alphaConstrNum: 999,
    alphaText: "alpha-v2",
    genericName: "_M0MPC15array10FixedArray11from__arrayGRP9OtherTypeE",
    bytesLitNum: 1,
  }));
  const afterAlphaText = partitionCachedTests({ rootDir: root, scope: "mbt-bundle", files, env });
  assert.deepEqual(afterAlphaText.cachedFiles, ["packages/hub/test/b.test.mjs", "packages/hub/test/p.test.mjs"]);
  assert.deepEqual(afterAlphaText.uncachedFiles, ["packages/hub/test/a.test.mjs"]);
  afterAlphaText.recordPassed();

  // 3. Changing prototype.$tag on Json.Null invalidates ONLY b.test.mjs.
  await writeFile(bundlePath, makeBundle({
    tag: 2,
    alphaConstrNum: 999,
    alphaText: "alpha-v2",
    genericName: "_M0MPC15array10FixedArray11from__arrayGRP9OtherTypeE",
    bytesLitNum: 1,
  }));
  const afterTag = partitionCachedTests({ rootDir: root, scope: "mbt-bundle", files, env });
  assert.deepEqual(afterTag.cachedFiles, ["packages/hub/test/a.test.mjs", "packages/hub/test/p.test.mjs"]);
  assert.deepEqual(afterTag.uncachedFiles, ["packages/hub/test/b.test.mjs"]);
  afterTag.recordPassed();

  // 4. Changing the writer of a MoonBit Ref cell invalidates readers (p.test.mjs) without invalidating unrelated exports (a, b).
  await writeFile(bundlePath, makeBundle({
    tag: 2,
    alphaConstrNum: 999,
    alphaText: "alpha-v2",
    genericName: "_M0MPC15array10FixedArray11from__arrayGRP9OtherTypeE",
    bytesLitNum: 1,
    writerBody: "_M0FP37xmatrix4test15preset__registry.val = [next];",
  }));
  const afterRefWrite = partitionCachedTests({ rootDir: root, scope: "mbt-bundle", files, env });
  assert.deepEqual(afterRefWrite.cachedFiles, ["packages/hub/test/a.test.mjs", "packages/hub/test/b.test.mjs"]);
  assert.deepEqual(afterRefWrite.uncachedFiles, ["packages/hub/test/p.test.mjs"]);
  afterRefWrite.recordPassed();

  // 5. Changing an eager top-level static Map initializer invalidates EVERY importer soundly.
  await writeFile(bundlePath, makeBundle({
    tag: 2,
    alphaConstrNum: 999,
    alphaText: "alpha-v2",
    genericName: "_M0MPC15array10FixedArray11from__arrayGRP9OtherTypeE",
    bytesLitNum: 1,
    writerBody: "_M0FP37xmatrix4test15preset__registry.val = [next];",
    mapEntriesVal: '"k2"',
  }));
  const afterEagerMap = partitionCachedTests({ rootDir: root, scope: "mbt-bundle", files, env });
  assert.deepEqual(afterEagerMap.cachedFiles, []);
  assert.deepEqual(afterEagerMap.uncachedFiles, files);
  afterEagerMap.recordPassed();

  // 6. Unauthorized globalThis access, $reinterpret_view misuse, or Uint8Array mutation all fail closed.
  for (const badOpts of [{ extraGlobalThis: true }, { badScratchUse: true }, { mutateBytes: true }]) {
    await writeFile(bundlePath, makeBundle({
      tag: 2,
      alphaConstrNum: 999,
      alphaText: "alpha-v2",
      genericName: "_M0MPC15array10FixedArray11from__arrayGRP9OtherTypeE",
      bytesLitNum: 1,
      writerBody: "_M0FP37xmatrix4test15preset__registry.val = [next];",
      mapEntriesVal: '"k2"',
      ...badOpts,
    }));
    const afterBad = partitionCachedTests({ rootDir: root, scope: "mbt-bundle", files, env });
    assert.deepEqual(afterBad.cachedFiles, []);
    assert.deepEqual(afterBad.uncachedFiles, files);
  }
});

test("verified Hub CJS loader preloadMbtFallbacks, multiline static import(), and import.meta.dirname stay scoped and fail closed on drift", async (t) => {
  const { root, env } = await setupFixture(t, {
    "package.json": JSON.stringify({ name: "root", private: true }),
    "pnpm-lock.yaml": "lockfileVersion: '9.0'\nimporters:\n  .:\n    dependencies: {}\n  packages/hub:\n    dependencies: {}\n  packages/protocol:\n    dependencies: {}\n",
    "packages/protocol/package.json": JSON.stringify({ name: "@xmatrix/protocol", exports: { ".": "./src/index.ts" } }),
    "packages/protocol/src/index.ts": "export const proto = 1;\n",
    "packages/hub/package.json": JSON.stringify({
      name: "@xmatrix/hub",
      imports: { "#mbt/alpha": "./src/generated/hub_bundle.js" },
    }),
    "packages/hub/src/generated/hub_bundle.js": "export function alphaFn() { return 1; }\nexport function betaFn() { return 2; }\n",
    "packages/hub/src/target.ts": 'import { alphaFn } from "#mbt/alpha";\nexport const val = () => alphaFn();\n',
    "packages/hub/src/unrelated.ts": "export const unrelated = 1;\n",
    "packages/hub/test/support/commonjs-source-module.mjs": [
      'import { readFile } from "node:fs/promises";',
      'import path from "node:path";',
      "async function preloadMbtFallbacks(sourcefile, source) {",
      "  const specs = new Set();",
      "  const re = /from\\s+[\"']([^\"']+)[\"']|require\\(\\s*[\"']([^\"']+)[\"']\\s*\\)/g;",
      "  for (const match of source.matchAll(re)) {",
      "    const spec = match[1] ?? match[2];",
      "    if (!spec) continue;",
      '    if (spec.startsWith("#mbt/") || spec === "./mbt-json" || spec === "../mbt-json" || spec.endsWith("/mbt-json")) {',
      "      specs.add(spec);",
      "    }",
      "  }",
      "  for (const spec of specs) {",
      '    if (spec.startsWith("#mbt/")) {',
      "      modPromise = import(spec);",
      "    } else {",
      '      const protocolMod = await import("@xmatrix/protocol");',
      "      void protocolMod;",
      "    }",
      "  }",
      "}",
      "export async function loadCommonJsSourceModule(sourcefile) {",
      '  return readFile(sourcefile, "utf8");',
      "}",
    ].join("\n"),
    "packages/hub/test/cjs-caller.test.mjs": 'import { loadCommonJsSourceModule } from "./support/commonjs-source-module.mjs";\nawait loadCommonJsSourceModule(new URL("../src/target.ts", import.meta.url));\n',
    "packages/hub/test/multiline-static.test.mjs": 'export async function run() {\n  const mod = await import(\n    "../src/target.ts"\n  );\n  return mod;\n}\n',
    "packages/hub/test/multiline-dynamic.test.mjs": 'export async function run(p) {\n  const mod = await import(\n    p\n  );\n  return mod;\n}\n',
    "packages/hub/test/meta-dirname.test.mjs": 'import { readFileSync } from "node:fs";\nimport { resolve } from "node:path";\nconst srcDir = resolve(import.meta.dirname, "../src");\nexport const txt = readFileSync(resolve(srcDir, "target.ts"), "utf8");\n',
  });
  const files = [
    "packages/hub/test/cjs-caller.test.mjs",
    "packages/hub/test/multiline-static.test.mjs",
    "packages/hub/test/multiline-dynamic.test.mjs",
    "packages/hub/test/meta-dirname.test.mjs",
  ];

  const first = partitionCachedTests({ rootDir: root, scope: "hub-cjs-verified", files, env });
  assert.deepEqual(first.uncacheableFiles, []);
  first.recordPassed();

  // 1. Editing an unrelated Hub source file invalidates ONLY the true dynamic import test,
  // NOT the verified CJS loader caller, multiline static import(), or import.meta.dirname test.
  await writeFile(path.join(root, "packages/hub/src/unrelated.ts"), "export const unrelated = 2;\n");
  const afterUnrelated = partitionCachedTests({ rootDir: root, scope: "hub-cjs-verified", files, env });
  assert.deepEqual(afterUnrelated.cachedFiles, [
    "packages/hub/test/cjs-caller.test.mjs",
    "packages/hub/test/multiline-static.test.mjs",
    "packages/hub/test/meta-dirname.test.mjs",
  ]);
  assert.deepEqual(afterUnrelated.uncachedFiles, ["packages/hub/test/multiline-dynamic.test.mjs"]);
  afterUnrelated.recordPassed();

  // 2. Editing the target's imported #mbt/alpha symbol invalidates cjs-caller & multiline-static,
  // while meta-dirname (which only reads target.ts text) stays cached.
  await writeFile(
    path.join(root, "packages/hub/src/generated/hub_bundle.js"),
    "export function alphaFn() { return 99; }\nexport function betaFn() { return 2; }\n",
  );
  const afterMbt = partitionCachedTests({ rootDir: root, scope: "hub-cjs-verified", files, env });
  assert.deepEqual(afterMbt.cachedFiles, ["packages/hub/test/meta-dirname.test.mjs"]);
  assert.deepEqual(afterMbt.uncachedFiles, [
    "packages/hub/test/cjs-caller.test.mjs",
    "packages/hub/test/multiline-static.test.mjs",
    "packages/hub/test/multiline-dynamic.test.mjs",
  ]);
  afterMbt.recordPassed();

  // 3. Adding an unverified dynamic import to commonjs-source-module.mjs fails closed:
  // cjs-caller falls back to hashing packages/hub/src and invalidates on unrelated edits.
  await writeFile(
    path.join(root, "packages/hub/test/support/commonjs-source-module.mjs"),
    [
      'import { readFile } from "node:fs/promises";',
      "export async function loadCommonJsSourceModule(sourcefile, extra) {",
      "  if (extra) await import(extra);",
      '  return readFile(sourcefile, "utf8");',
      "}",
    ].join("\n"),
  );
  const afterDrift = partitionCachedTests({ rootDir: root, scope: "hub-cjs-verified", files, env });
  afterDrift.recordPassed();
  await writeFile(path.join(root, "packages/hub/src/unrelated.ts"), "export const unrelated = 3;\n");
  const afterDriftUnrelated = partitionCachedTests({ rootDir: root, scope: "hub-cjs-verified", files, env });
  assert.ok(afterDriftUnrelated.uncachedFiles.includes("packages/hub/test/cjs-caller.test.mjs"));
});

test("static namespace imports on pure barrels slice by accessed member and fail closed on escapes", async (t) => {
  const { root, env } = await setupFixture(t, {
    "packages/protocol/package.json": JSON.stringify({ name: "@xmatrix/protocol", exports: { ".": "./dist/index.js" } }),
    "packages/protocol/src/index.ts": 'export * from "./alpha.js";\nexport * from "./beta.js";\n',
    "packages/protocol/src/alpha.ts": "export function alpha() { return 1; }\n",
    "packages/protocol/src/beta.ts": "export function beta() { return 2; }\n",
    "packages/hub/package.json": JSON.stringify({ name: "@xmatrix/hub" }),
    "packages/hub/test/ns-static.test.mjs": 'import * as proto from "@xmatrix/protocol";\nexport const v = proto.alpha();\n',
    "packages/hub/test/ns-escape.test.mjs": 'import * as proto from "@xmatrix/protocol";\nexport const v = Object.keys(proto);\n',
    "packages/hub/test/ns-dynamic.test.mjs": 'import * as proto from "@xmatrix/protocol";\nexport const v = (k) => proto[k];\n',
    "packages/hub/test/ns-shadow.test.mjs": 'import * as proto from "@xmatrix/protocol";\nconst f = () => { const proto = { alpha: 1 }; return proto.alpha; };\nexport { f };\n',
  });
  const files = [
    "packages/hub/test/ns-static.test.mjs",
    "packages/hub/test/ns-escape.test.mjs",
    "packages/hub/test/ns-dynamic.test.mjs",
    "packages/hub/test/ns-shadow.test.mjs",
  ];
  const first = partitionCachedTests({ rootDir: root, scope: "barrel-ns", files, env });
  first.recordPassed();

  // Editing beta.ts must NOT invalidate ns-static (which only accesses proto.alpha),
  // while escape, dynamic indexing, and shadowed namespace bindings fail closed.
  await writeFile(path.join(root, "packages/protocol/src/beta.ts"), "export function beta() { return 99; }\n");
  const afterBeta = partitionCachedTests({ rootDir: root, scope: "barrel-ns", files, env });
  assert.deepEqual(afterBeta.cachedFiles, ["packages/hub/test/ns-static.test.mjs"]);
  assert.deepEqual(afterBeta.uncachedFiles, [
    "packages/hub/test/ns-escape.test.mjs",
    "packages/hub/test/ns-dynamic.test.mjs",
    "packages/hub/test/ns-shadow.test.mjs",
  ]);
  afterBeta.recordPassed();

  // Editing alpha.ts invalidates all four.
  await writeFile(path.join(root, "packages/protocol/src/alpha.ts"), "export function alpha() { return 42; }\n");
  const afterAlpha = partitionCachedTests({ rootDir: root, scope: "barrel-ns", files, env });
  assert.deepEqual(afterAlpha.cachedFiles, []);
  assert.deepEqual(afterAlpha.uncachedFiles, files);
});

test("PostgreSQL migration script closure fails closed to packages/db/scripts on dynamic import", async (t) => {
  const { root, env } = await setupFixture(t, {
    "packages/db/package.json": JSON.stringify({ name: "@xmatrix/db" }),
    "packages/db/migrations/0001.sql": "CREATE TABLE t(id int);\n",
    "packages/db/scripts/migrate.mjs": "const p = './helper.mjs'; await import(p);\n",
    "packages/db/scripts/unrelated.mjs": "export const x = 1;\n",
    "packages/hub/package.json": JSON.stringify({ name: "@xmatrix/hub" }),
    "packages/hub/test/pg.test.mjs": "import pg from 'pg'; console.log(pg);\n",
  });
  const files = ["packages/hub/test/pg.test.mjs"];
  const first = partitionCachedTests({ rootDir: root, scope: "pg-fallback", files, env });
  first.recordPassed();

  // Because migrate.mjs has a dynamic import, cache falls back to hashing all of packages/db/scripts.
  await writeFile(path.join(root, "packages/db/scripts/unrelated.mjs"), "export const x = 2;\n");
  const afterUnrelated = partitionCachedTests({ rootDir: root, scope: "pg-fallback", files, env });
  assert.deepEqual(afterUnrelated.uncachedFiles, files);
});

test("release-commit-test-fixture tracks versionedPaths and caller scripts, failing closed on dynamic scripts or drift", async (t) => {
  const { root, env } = await setupFixture(t, {
    "version.json": '{"version":"1.0.0"}\n',
    "package.json": '{"name":"root","version":"1.0.0"}\n',
    "scripts/version.mjs": [
      'const canonicalVersionPath = "version.json";',
      'const packageJsonPaths = [];',
      'export const versionedPaths = [canonicalVersionPath, "package.json", ...packageJsonPaths];',
      "export function stampVersionText(f, t) { return t; }",
    ].join("\n"),
    "scripts/helper.mjs": "export const helperVersion = 1;\n",
    "scripts/spawned.mjs": 'import { helperVersion } from "./helper.mjs";\nexport const v = helperVersion;\n',
    "scripts/release-commit-test-fixture.mjs": [
      'import { readFileSync, writeFileSync } from "node:fs";',
      'import path from "node:path";',
      'import { stampVersionText, versionedPaths } from "./version.mjs";',
      "const repoRoot = '.';",
      "export function fixtureRepository({ scripts = [] } = {}) {",
      "  for (const file of [...versionedPaths, ...scripts]) {",
      '    writeFileSync(file, readFileSync(path.join(repoRoot, file), "utf8"));',
      "  }",
      '  const target = "x"; readFileSync(target, "utf8");',
      "  return { root: '.', stamp: () => stampVersionText };",
      "}",
    ].join("\n"),
    "scripts/static-caller.test.mjs": [
      'import { fixtureRepository } from "./release-commit-test-fixture.mjs";',
      'const scripts = ["spawned.mjs"].map((name) => `scripts/${name}`);',
      "const r = fixtureRepository({ scripts });",
      "void r;",
    ].join("\n"),
    "scripts/dynamic-caller.test.mjs": [
      'import { fixtureRepository } from "./release-commit-test-fixture.mjs";',
      "const dyn = [process.env.EXTRA];",
      "const r = fixtureRepository({ scripts: dyn });",
      "void r;",
    ].join("\n"),
    "scripts/unrelated.mjs": "export const u = 1;\n",
  });
  const files = ["scripts/static-caller.test.mjs", "scripts/dynamic-caller.test.mjs"];
  const first = partitionCachedTests({
    rootDir: root,
    scope: "release-fixture",
    files,
    ignoreOpaqueFiles: ["scripts/version.mjs"],
    env,
  });
  assert.deepEqual(first.uncacheableFiles, ["scripts/dynamic-caller.test.mjs"]);
  first.recordPassed();

  // Unrelated file edit keeps static-caller cached.
  await writeFile(path.join(root, "scripts/unrelated.mjs"), "export const u = 2;\n");
  const afterUnrelated = partitionCachedTests({
    rootDir: root,
    scope: "release-fixture",
    files,
    ignoreOpaqueFiles: ["scripts/version.mjs"],
    env,
  });
  assert.deepEqual(afterUnrelated.cachedFiles, ["scripts/static-caller.test.mjs"]);

  // Editing a versionedPaths manifest invalidates static-caller.
  await writeFile(path.join(root, "version.json"), '{"version":"1.0.1"}\n');
  const afterVersion = partitionCachedTests({
    rootDir: root,
    scope: "release-fixture",
    files,
    ignoreOpaqueFiles: ["scripts/version.mjs"],
    env,
  });
  assert.deepEqual(afterVersion.cachedFiles, []);
  afterVersion.recordPassed();

  // Editing a transitive import of a spawned script in `{ scripts }` invalidates static-caller.
  await writeFile(path.join(root, "scripts/helper.mjs"), "export const helperVersion = 2;\n");
  const afterHelper = partitionCachedTests({
    rootDir: root,
    scope: "release-fixture",
    files,
    ignoreOpaqueFiles: ["scripts/version.mjs"],
    env,
  });
  assert.deepEqual(afterHelper.cachedFiles, []);
  afterHelper.recordPassed();

  // Drifting release-commit-test-fixture.mjs fails closed.
  await writeFile(
    path.join(root, "scripts/release-commit-test-fixture.mjs"),
    'import { readFileSync } from "node:fs"; export function fixtureRepository() { return readFileSync(process.env.X, "utf8"); }\n',
  );
  const afterDrift = partitionCachedTests({
    rootDir: root,
    scope: "release-fixture",
    files: ["scripts/static-caller.test.mjs"],
    ignoreOpaqueFiles: ["scripts/version.mjs"],
    env,
  });
  assert.deepEqual(afterDrift.uncacheableFiles, ["scripts/static-caller.test.mjs"]);
});

test("readRepoFile assignment is not misclassified as an alias, and wholeRepoScan fails closed on entry tests", async (t) => {
  const { root, env } = await setupFixture(t, {
    "docs/sample.md": "# hello\n",
    "scripts/script-test-fixture.mjs": [
      'import fs from "node:fs";',
      'import path from "node:path";',
      "export const rootDir = '.';",
      'export const readRepoFile = (relative) => fs.readFileSync(path.join(rootDir, relative), "utf8");',
      'export const log = (callLog) => fs.existsSync(callLog) ? fs.readFileSync(callLog, "utf8") : "";',
    ].join("\n"),
    "scripts/guard-cli.mjs": [
      "export function checkPure(s) { return s.length; }",
      "export function scanWholeRepoGuard() { return []; }",
      "if (process.argv[1] === 'cli') scanWholeRepoGuard();",
    ].join("\n"),
    "scripts/read-value.test.mjs": [
      'import { readRepoFile } from "./script-test-fixture.mjs";',
      'import { checkPure } from "./guard-cli.mjs";',
      'const doc = readRepoFile("docs/sample.md");',
      "export const len = checkPure(doc);",
    ].join("\n"),
    "scripts/entry-whole-repo.test.mjs": [
      'import { scanWholeRepoGuard } from "./guard-cli.mjs";',
      "export const out = scanWholeRepoGuard();",
    ].join("\n"),
  });
  const files = ["scripts/read-value.test.mjs", "scripts/entry-whole-repo.test.mjs"];
  const first = partitionCachedTests({
    rootDir: root,
    scope: "read-repo-and-whole-scan",
    files,
    ignoreOpaqueFiles: ["scripts/guard-cli.mjs"],
    env,
  });
  // Entry test calling scanWholeRepo* ALWAYS stays uncacheable even when guard-cli.mjs is ignored;
  // unit test using `const doc = readRepoFile(...)` and pure export `checkPure` IS cacheable.
  assert.deepEqual(first.uncacheableFiles, ["scripts/entry-whole-repo.test.mjs"]);
  first.recordPassed();

  // Editing docs/sample.md invalidates scripts/read-value.test.mjs.
  await writeFile(path.join(root, "docs/sample.md"), "# updated\n");
  const afterDoc = partitionCachedTests({
    rootDir: root,
    scope: "read-repo-and-whole-scan",
    files: ["scripts/read-value.test.mjs"],
    ignoreOpaqueFiles: ["scripts/guard-cli.mjs"],
    env,
  });
  assert.deepEqual(afterDoc.cachedFiles, []);
});

test("hub-production-secrets tracks static protocol loads and fails closed on dynamic loads", async (t) => {
  const { root, env } = await setupFixture(t, {
    "packages/protocol/package.json": JSON.stringify({ name: "@xmatrix/protocol" }),
    "packages/protocol/src/gmail-watch-config.ts": "export function parseGmailWatchConfig() { return true; }\n",
    "packages/protocol/src/unrelated.ts": "export const u = 1;\n",
    "scripts/hub-production-secrets.mjs": [
      'import { existsSync } from "node:fs";',
      'import { createRequire } from "node:module";',
      'import path from "node:path";',
      "const nodeRequire = createRequire(import.meta.url);",
      "function loadProtocol(root, name) {",
      "  const dist = path.join(root, `packages/protocol/dist/${name}.js`);",
      "  return nodeRequire(existsSync(dist) ? dist : path.join(root, `packages/protocol/src/${name}.ts`));",
      "}",
      'export function build(root) { return loadProtocol(root, "gmail-watch-config"); }',
    ].join("\n"),
    "scripts/secrets.test.mjs": 'import { build } from "./hub-production-secrets.mjs"; void build;\n',
  });
  const files = ["scripts/secrets.test.mjs"];
  const first = partitionCachedTests({ rootDir: root, scope: "hub-secrets", files, env });
  assert.deepEqual(first.uncacheableFiles, []);
  first.recordPassed();

  // Unrelated protocol file does not invalidate.
  await writeFile(path.join(root, "packages/protocol/src/unrelated.ts"), "export const u = 2;\n");
  const afterUnrelated = partitionCachedTests({ rootDir: root, scope: "hub-secrets", files, env });
  assert.deepEqual(afterUnrelated.cachedFiles, files);

  // Editing the statically loaded protocol module invalidates.
  await writeFile(path.join(root, "packages/protocol/src/gmail-watch-config.ts"), "export function parseGmailWatchConfig() { return false; }\n");
  const afterProto = partitionCachedTests({ rootDir: root, scope: "hub-secrets", files, env });
  assert.deepEqual(afterProto.cachedFiles, []);
  afterProto.recordPassed();

  // Dynamic loadProtocol(root, dyn) fails closed.
  await writeFile(
    path.join(root, "scripts/hub-production-secrets.mjs"),
    [
      'import { existsSync } from "node:fs";',
      'import { createRequire } from "node:module";',
      'import path from "node:path";',
      "const nodeRequire = createRequire(import.meta.url);",
      "function loadProtocol(root, name) {",
      "  const dist = path.join(root, `packages/protocol/dist/${name}.js`);",
      "  return nodeRequire(existsSync(dist) ? dist : path.join(root, `packages/protocol/src/${name}.ts`));",
      "}",
      "export function build(root, dyn) { return loadProtocol(root, dyn); }",
    ].join("\n"),
  );
  const afterDyn = partitionCachedTests({ rootDir: root, scope: "hub-secrets", files, env });
  assert.deepEqual(afterDyn.uncacheableFiles, files);
});

test("test-telemetry/resources and unidirectional-ifc-redteam verify fail-closed on drift or mobile-browser mode", async (t) => {
  const { root, env } = await setupFixture(t, {
    "scripts/test-telemetry/resources.mjs": [
      'import { readdirSync, readFileSync } from "node:fs";',
      "export function sample(procRoot = '/proc', pid = 1) {",
      "  for (const entry of readdirSync(procRoot, { withFileTypes: true })) {",
      '    readFileSync(`${procRoot}/${entry.name}/stat`, "utf8");',
      "  }",
      '  readFileSync(`${procRoot}/${pid}/status`, "utf8");',
      "  readdirSync(`${procRoot}/${pid}/fd`);",
      '  for (const directory of ["/proc/self/fd", "/dev/fd"]) { readdirSync(directory); }',
      "}",
    ].join("\n"),
    "scripts/telemetry.test.mjs": 'import { sample } from "./test-telemetry/resources.mjs"; void sample;\n',
    "packages/core-mbt/package.json": JSON.stringify({ name: "@xmatrix/core-mbt", exports: { ".": "./dist/index.js" } }),
    "packages/core-mbt/dist/index.js": "export const core = 1;\n",
    "packages/protocol/package.json": JSON.stringify({ name: "@xmatrix/protocol", exports: { ".": "./dist/index.js" } }),
    "packages/protocol/src/index.ts": "export const proto = 1;\n",
    "apps/web/package.json": JSON.stringify({ name: "@xmatrix/web" }),
    "apps/web/src/components/dashboard/bridge.ts": "export const bridge = 1;\n",
    "apps/web/src/components/dashboard/live-block-editor.tsx": "export const editor = 1;\n",
    "apps/web/src/components/dashboard/workspace-message-row.tsx": "export const row = 1;\n",
    "scripts/unidirectional-ifc-redteam.test.mjs": [
      'import fs from "node:fs";',
      'import path from "node:path";',
      'import { createRequire } from "node:module";',
      'import { fileURLToPath } from "node:url";',
      'const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");',
      "const require = createRequire(import.meta.url);",
      'const ts = require(path.join(rootDir, "node_modules/typescript")); void ts;',
      "function loadTsModule(relPath) {",
      "  const abs = path.join(rootDir, relPath);",
      '  const src = fs.readFileSync(abs, "utf8");',
      '  const base = "";',
      '  if (fs.existsSync(`${base}.ts`)) return loadTsModule(path.relative(rootDir, `${base}.ts`));',
      '  if (fs.existsSync(`${base}.tsx`)) return loadTsModule(path.relative(rootDir, `${base}.tsx`));',
      '  if (fs.existsSync(`${base}.ts`)) return loadTsModule(path.relative(rootDir, `${base}.ts`));',
      "  if (fs.existsSync(base)) return webRequire(base);",
      '  void require(path.join(rootDir, "packages/core-mbt/dist/index.js"));',
      '  void require(path.join(rootDir, "packages/protocol/dist/index.js"));',
      "  return src;",
      "}",
      'void loadTsModule("apps/web/src/components/dashboard/bridge.ts");',
      'const liveEditorSrc = fs.readFileSync(path.join(rootDir, "apps/web/src/components/dashboard/live-block-editor.tsx"), "utf8");',
      'const msgRowSrc = fs.readFileSync(path.join(rootDir, "apps/web/src/components/dashboard/workspace-message-row.tsx"), "utf8");',
      "const cachedPlaywrightProbe = exe && fs.existsSync(exe) ? pw : null;",
      "if (!fs.existsSync(pw[engine].executablePath()) && !process.env.XMATRIX_REQUIRE_MOBILE_BROWSERS) {}",
      "const host = { readFile: (fileName) => files.get(fileName), };",
      "void [liveEditorSrc, msgRowSrc, cachedPlaywrightProbe, host];",
    ].join("\n"),
  });
  const files = ["scripts/telemetry.test.mjs", "scripts/unidirectional-ifc-redteam.test.mjs"];
  const first = partitionCachedTests({
    rootDir: root,
    scope: "verified-resources-and-redteam",
    files,
    env: { ...env, XMATRIX_REQUIRE_MOBILE_BROWSERS: "" },
  });
  assert.deepEqual(first.uncacheableFiles, []);
  first.recordPassed();

  // Editing loadTsModule target invalidates unidirectional-ifc-redteam.test.mjs while telemetry stays cached.
  await writeFile(path.join(root, "apps/web/src/components/dashboard/bridge.ts"), "export const bridge = 2;\n");
  const afterBridge = partitionCachedTests({
    rootDir: root,
    scope: "verified-resources-and-redteam",
    files,
    env: { ...env, XMATRIX_REQUIRE_MOBILE_BROWSERS: "" },
  });
  assert.deepEqual(afterBridge.cachedFiles, ["scripts/telemetry.test.mjs"]);
  assert.deepEqual(afterBridge.uncachedFiles, ["scripts/unidirectional-ifc-redteam.test.mjs"]);

  // XMATRIX_REQUIRE_MOBILE_BROWSERS=1 fails closed.
  const mobile = partitionCachedTests({
    rootDir: root,
    scope: "verified-resources-and-redteam",
    files: ["scripts/unidirectional-ifc-redteam.test.mjs"],
    env: { ...env, XMATRIX_REQUIRE_MOBILE_BROWSERS: "1" },
  });
  assert.deepEqual(mobile.uncacheableFiles, ["scripts/unidirectional-ifc-redteam.test.mjs"]);

  // Drifting resources.mjs fails closed.
  await writeFile(
    path.join(root, "scripts/test-telemetry/resources.mjs"),
    'import { readFileSync } from "node:fs"; export function sample() { return readFileSync(process.env.X, "utf8"); }\n',
  );
  const afterDrift = partitionCachedTests({
    rootDir: root,
    scope: "verified-resources-and-redteam",
    files: ["scripts/telemetry.test.mjs"],
    env,
  });
  assert.deepEqual(afterDrift.uncacheableFiles, ["scripts/telemetry.test.mjs"]);
});

test("template literal interpolations stay synchronized for nested templates, track inner calls, and fail closed on opaque I/O", async (t) => {
  const { root, env } = await setupFixture(t, {
    "packages/hub/package.json": JSON.stringify({ name: "@xmatrix/hub", type: "module" }),
    "packages/hub/src/generated/bundle.js": [
      "function _helperA(x) { return `prefix:${x}`; }",
      "function _helperB(cursor) {",
      "  const suffix = cursor ? ` Incomplete.${cursor.length > 0 ? ` Continue with cursor:${cursor}` : \"\"}` : \"\";",
      "  return `Result:${_helperA(suffix)}`;",
      "}",
      "function _helperC() { return 42; }",
      "var _decode = ((a, b) => function(bytes, keep) {",
      "  return (keep ? a : b).decode(bytes);",
      "})(",
      '  new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }),',
      '  new TextDecoder("utf-8", { fatal: true, ignoreBOM: false }),',
      ");",
      "function _usesDecode(bytes) { return _decode(bytes, true); }",
      "export { _helperB as formatList, _helperC as independentVal, _usesDecode as decodeUtf8 };",
    ].join("\n"),
    "packages/hub/test/list.test.mjs": 'import { formatList } from "../src/generated/bundle.js"; void formatList;\n',
    "packages/hub/test/indep.test.mjs": 'import { independentVal } from "../src/generated/bundle.js"; void independentVal;\n',
    "packages/hub/test/decode.test.mjs": 'import { decodeUtf8 } from "../src/generated/bundle.js"; void decodeUtf8;\n',
    "packages/hub/test/opaque-interp.test.mjs": [
      'import { readFileSync } from "node:fs";',
      'export const x = `val=${readFileSync(process.env.DYN_PATH, "utf8")}`;',
    ].join("\n"),
  });

  const files = [
    "packages/hub/test/list.test.mjs",
    "packages/hub/test/indep.test.mjs",
    "packages/hub/test/decode.test.mjs",
    "packages/hub/test/opaque-interp.test.mjs",
  ];
  const first = partitionCachedTests({ rootDir: root, scope: "tpl-interp", files, env });
  // Dynamic readFileSync inside `${...}` must fail closed as uncacheable.
  assert.deepEqual(first.uncacheableFiles, ["packages/hub/test/opaque-interp.test.mjs"]);
  first.recordPassed();

  // Editing _helperA (referenced ONLY inside `${_helperA(suffix)}`) must invalidate
  // list.test.mjs while leaving indep.test.mjs and decode.test.mjs cached (proving both
  // nested template literal parsing AND `${...}` dependency tracking).
  await writeFile(
    path.join(root, "packages/hub/src/generated/bundle.js"),
    [
      "function _helperA(x) { return `changed-prefix:${x}`; }",
      "function _helperB(cursor) {",
      "  const suffix = cursor ? ` Incomplete.${cursor.length > 0 ? ` Continue with cursor:${cursor}` : \"\"}` : \"\";",
      "  return `Result:${_helperA(suffix)}`;",
      "}",
      "function _helperC() { return 42; }",
      "var _decode = ((a, b) => function(bytes, keep) {",
      "  return (keep ? a : b).decode(bytes);",
      "})(",
      '  new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }),',
      '  new TextDecoder("utf-8", { fatal: true, ignoreBOM: false }),',
      ");",
      "function _usesDecode(bytes) { return _decode(bytes, true); }",
      "export { _helperB as formatList, _helperC as independentVal, _usesDecode as decodeUtf8 };",
    ].join("\n"),
  );
  const afterHelperA = partitionCachedTests({
    rootDir: root,
    scope: "tpl-interp",
    files: [
      "packages/hub/test/list.test.mjs",
      "packages/hub/test/indep.test.mjs",
      "packages/hub/test/decode.test.mjs",
    ],
    env,
  });
  assert.deepEqual(afterHelperA.cachedFiles, [
    "packages/hub/test/indep.test.mjs",
    "packages/hub/test/decode.test.mjs",
  ]);
  assert.deepEqual(afterHelperA.uncachedFiles, ["packages/hub/test/list.test.mjs"]);

  // Unknown TextDecoder option must fail closed (whole-file fallback invalidates all exports).
  await writeFile(
    path.join(root, "packages/hub/src/generated/bundle.js"),
    [
      "function _helperA(x) { return `changed-prefix:${x}`; }",
      "function _helperB(cursor) { return _helperA(cursor); }",
      "function _helperC() { return 42; }",
      "var _decode = ((a) => function(bytes) { return a.decode(bytes); })(",
      '  new TextDecoder("utf-8", { fatal: true, unknownOpt: true }),',
      ");",
      "function _usesDecode(bytes) { return _decode(bytes); }",
      "export { _helperB as formatList, _helperC as independentVal, _usesDecode as decodeUtf8 };",
    ].join("\n"),
  );
  const afterBadOpt = partitionCachedTests({
    rootDir: root,
    scope: "tpl-interp",
    files: ["packages/hub/test/indep.test.mjs", "packages/hub/test/decode.test.mjs"],
    env,
  });
  assert.deepEqual(afterBadOpt.cachedFiles, []);
  assert.deepEqual(afterBadOpt.uncachedFiles, [
    "packages/hub/test/indep.test.mjs",
    "packages/hub/test/decode.test.mjs",
  ]);
});

test("pnpm-lock.yaml patchedDependencies scopes per workspace closure and fails closed on unmapped keys", async (t) => {
  const makeLock = ({ webPatchHash, extraPatchLine = "" }) => [
    "lockfileVersion: '9.0'",
    "settings:",
    "  autoInstallPeers: true",
    "patchedDependencies:",
    `  web-only-pkg@1.0.0: ${webPatchHash}`,
    ...(extraPatchLine ? [extraPatchLine] : []),
    "importers:",
    "  .:",
    "    devDependencies: {}",
    "  apps/web:",
    "    dependencies:",
    "      web-only-pkg:",
    "        specifier: 1.0.0",
    `        version: 1.0.0(patch_hash=${webPatchHash})`,
    "  packages/hub:",
    "    dependencies:",
    "      hub-only-pkg:",
    "        specifier: 2.0.0",
    "        version: 2.0.0",
    "packages:",
    "  web-only-pkg@1.0.0:",
    "    resolution: {integrity: sha512-web}",
    "  hub-only-pkg@2.0.0:",
    "    resolution: {integrity: sha512-hub}",
    "snapshots:",
    `  web-only-pkg@1.0.0(patch_hash=${webPatchHash}): {}`,
    "  hub-only-pkg@2.0.0: {}",
    "",
  ].join("\n");

  const { root, env } = await setupFixture(t, {
    "pnpm-lock.yaml": makeLock({ webPatchHash: "aaaa1111" }),
    "apps/web/package.json": JSON.stringify({ name: "@xmatrix/web", type: "module" }),
    "apps/web/src/a.test.mjs": "export const w = 1;\n",
    "packages/hub/package.json": JSON.stringify({ name: "@xmatrix/hub", type: "module" }),
    "packages/hub/test/b.test.mjs": "export const h = 1;\n",
  });

  const files = ["apps/web/src/a.test.mjs", "packages/hub/test/b.test.mjs"];
  partitionCachedTests({ rootDir: root, scope: "lock-patch", files, env }).recordPassed();

  // Changing a web-only patch hash invalidates apps/web but leaves packages/hub cached.
  await writeFile(path.join(root, "pnpm-lock.yaml"), makeLock({ webPatchHash: "bbbb2222" }));
  const afterWebPatch = partitionCachedTests({ rootDir: root, scope: "lock-patch", files, env });
  assert.deepEqual(afterWebPatch.cachedFiles, ["packages/hub/test/b.test.mjs"]);
  assert.deepEqual(afterWebPatch.uncachedFiles, ["apps/web/src/a.test.mjs"]);
  afterWebPatch.recordPassed();

  // An unmapped patchedDependencies key (bare name without exact packages entry) fails closed globally.
  await writeFile(
    path.join(root, "pnpm-lock.yaml"),
    makeLock({ webPatchHash: "bbbb2222", extraPatchLine: "  unmapped-pkg: cccc3333" }),
  );
  const afterUnmapped = partitionCachedTests({ rootDir: root, scope: "lock-patch", files, env });
  assert.deepEqual(afterUnmapped.cachedFiles, []);
  assert.deepEqual(afterUnmapped.uncachedFiles, files);
});

test("production src pg imports do not taint pure unit tests with migrations while real PG tests stay tracked", async (t) => {
  const { root, env } = await setupFixture(t, {
    "packages/db/package.json": JSON.stringify({ name: "@xmatrix/db", type: "module", exports: { ".": "./src/index.ts" } }),
    "packages/db/migrations/0001_expand_init.sql": "CREATE TABLE data.t (id TEXT);\n",
    "packages/db/scripts/migrate.mjs": [
      'import { readdir, readFile } from "node:fs/promises";',
      'import { resolve } from "node:path";',
      'import { Client } from "pg";',
      'export async function loadMigrationManifest(directory) { for (const name of await readdir(directory)) await readFile(resolve(directory, name), "utf8"); return []; }',
      "export { Client };",
    ].join("\n"),
    "packages/db/src/client.ts": [
      'import { DatabaseError, type PoolClient } from "pg";',
      "export function isPgUnique(err: unknown): boolean { return err instanceof DatabaseError && err.code === '23505'; }",
      "export type { PoolClient };",
    ].join("\n"),
    "packages/db/src/index.ts": 'export { isPgUnique } from "./client.js";\n',
    "packages/hub/package.json": JSON.stringify({ name: "@xmatrix/hub", type: "module" }),
    "packages/hub/test/pure-unit.test.mjs": 'import { isPgUnique } from "@xmatrix/db"; export const ok = isPgUnique(null);\n',
    "packages/hub/test/real-pg.test.mjs": 'import { Client } from "pg"; import { isPgUnique } from "@xmatrix/db"; export { Client, isPgUnique };\n',
    "packages/hub/test/fixture-pg.test.mjs": 'import { isPgUnique } from "@xmatrix/db"; export const url = process.env.XMATRIX_TEST_POSTGRES_URL; export { isPgUnique };\n',
    "scripts/literal-fixture.test.mjs": [
      'import fs from "node:fs";',
      'import os from "node:os";',
      'import path from "node:path";',
      'const sample = { "apps/web/src/bad.ts": \'import { Pool } from "pg";\\n\', "packages/db/migrations/0001.sql": "CREATE TABLE t(id INT);" };',
      'export function run() { const dir = fs.mkdtempSync(path.join(os.tmpdir(), "x-")); return fs.existsSync(path.join(dir, "ok")) && Boolean(sample); }',
    ].join("\n"),
  });

  const files = [
    "packages/hub/test/pure-unit.test.mjs",
    "packages/hub/test/real-pg.test.mjs",
    "packages/hub/test/fixture-pg.test.mjs",
    "scripts/literal-fixture.test.mjs",
  ];
  const initial = partitionCachedTests({ rootDir: root, scope: "pg-scoping", files, env });
  assert.deepEqual(initial.uncacheableFiles, []);
  initial.recordPassed();

  // Adding a SQL migration invalidates real PG tests but leaves pure mocked unit tests and synthetic string-literal tests cached.
  await writeFile(path.join(root, "packages/db/migrations/0002_expand_col.sql"), "ALTER TABLE data.t ADD COLUMN x TEXT;\n");
  const afterMigration = partitionCachedTests({ rootDir: root, scope: "pg-scoping", files, env });
  assert.deepEqual(afterMigration.cachedFiles, [
    "packages/hub/test/pure-unit.test.mjs",
    "scripts/literal-fixture.test.mjs",
  ]);
  assert.deepEqual(afterMigration.uncachedFiles, [
    "packages/hub/test/real-pg.test.mjs",
    "packages/hub/test/fixture-pg.test.mjs",
  ]);
});

test("postgresDisabled skips live-PG harness hashing while keeping disk migration readers tracked and failing closed when PG env is set", async (t) => {
  const { root, env } = await setupFixture(t, {
    "packages/db/package.json": JSON.stringify({ name: "@xmatrix/db", type: "module" }),
    "packages/db/migrations/0001_expand_init.sql": "CREATE TABLE data.t (id TEXT);\n",
    "packages/db/scripts/migrate.mjs": [
      'import { readdir, readFile } from "node:fs/promises";',
      'import { resolve } from "node:path";',
      'import { Client } from "pg";',
      'export async function loadMigrationManifest(directory) { for (const name of await readdir(directory)) await readFile(resolve(directory, name), "utf8"); return []; }',
      "export { Client };",
    ].join("\n"),
    "packages/db/test/gated-unit.test.mjs": [
      'import { Client } from "pg";',
      "export const gated = Boolean(process.env.XMATRIX_TEST_POSTGRES_URL) && Boolean(Client);",
    ].join("\n"),
    "packages/db/test/migrations-reader.test.mjs": [
      'import { loadMigrationManifest } from "../scripts/migrate.mjs";',
      "export const run = () => loadMigrationManifest();",
    ].join("\n"),
  });

  const files = [
    "packages/db/test/gated-unit.test.mjs",
    "packages/db/test/migrations-reader.test.mjs",
  ];
  const noPgEnv = { ...env };
  delete noPgEnv.XMATRIX_TEST_POSTGRES_URL;
  delete noPgEnv.XMATRIX_REQUIRE_POSTGRES_TEST;

  const first = partitionCachedTests({ rootDir: root, scope: "db-pg-disabled", files, postgresDisabled: true, env: noPgEnv });
  assert.deepEqual(first.uncacheableFiles, []);
  first.recordPassed();

  // Editing migrations invalidates the explicit migrate.mjs disk reader, while the PG-gated unit test stays cached.
  await writeFile(path.join(root, "packages/db/migrations/0002_expand_col.sql"), "ALTER TABLE data.t ADD COLUMN y TEXT;\n");
  const afterMig = partitionCachedTests({ rootDir: root, scope: "db-pg-disabled", files, postgresDisabled: true, env: noPgEnv });
  assert.deepEqual(afterMig.cachedFiles, ["packages/db/test/gated-unit.test.mjs"]);
  assert.deepEqual(afterMig.uncachedFiles, ["packages/db/test/migrations-reader.test.mjs"]);

  // Fail closed: setting XMATRIX_TEST_POSTGRES_URL disables postgresDisabled and never reuses disabled-mode cache entries.
  const withPgEnv = { ...noPgEnv, XMATRIX_TEST_POSTGRES_URL: "postgres://localhost/test" };
  const afterPgEnabled = partitionCachedTests({ rootDir: root, scope: "db-pg-disabled", files, postgresDisabled: true, env: withPgEnv });
  assert.deepEqual(afterPgEnabled.cachedFiles, []);
  assert.deepEqual(afterPgEnabled.uncachedFiles, files);
});

test("CLI-only repoAssetDirs on ignored scripts do not taint library unit tests, while top-level repo roots and CLI callers fail closed", async (t) => {
  const { root, env } = await setupFixture(t, {
    "docs/releases/5.1.55/web.md": "- Release note.\n",
    "deploy/profiles/production.json": '{"name":"production"}\n',
    "scripts/release-notes-cli.mjs": [
      'import fs from "node:fs";',
      'import path from "node:path";',
      'import { fileURLToPath } from "node:url";',
      'export function validate(root, v) { return fs.existsSync(path.join(root, "docs/releases", v)); }',
      "if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {",
      '  const root = path.resolve(fileURLToPath(new URL("..", import.meta.url)));',
      '  validate(root, "5.1.55");',
      "}",
    ].join("\n"),
    "scripts/deploy-profile-cli.mjs": [
      'import fs from "node:fs";',
      'import path from "node:path";',
      'import { fileURLToPath } from "node:url";',
      'const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");',
      'export function loadProfile(name) { return fs.readFileSync(path.join(REPO_ROOT, "deploy/profiles", `${name}.json`), "utf8"); }',
    ].join("\n"),
    "scripts/pure-consumer.test.mjs": [
      'import { validate } from "./release-notes-cli.mjs";',
      'export const check = (tmp) => validate(tmp, "1.0.0");',
    ].join("\n"),
    "scripts/repo-root-caller.test.mjs": [
      'import path from "node:path";',
      'import { fileURLToPath } from "node:url";',
      'import { validate } from "./release-notes-cli.mjs";',
      'const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");',
      'export const check = () => validate(repoRoot, "5.1.55");',
    ].join("\n"),
    "scripts/cli-spawner.test.mjs": [
      'import { validate } from "./release-notes-cli.mjs";',
      'export const cliUrl = new URL("./release-notes-cli.mjs", import.meta.url);',
      "export { validate };",
    ].join("\n"),
    "scripts/top-level-root-consumer.test.mjs": [
      'import { loadProfile } from "./deploy-profile-cli.mjs";',
      'export const check = () => loadProfile("production");',
    ].join("\n"),
  });

  const ignoreOpaqueFiles = ["scripts/release-notes-cli.mjs", "scripts/deploy-profile-cli.mjs"];
  const files = [
    "scripts/pure-consumer.test.mjs",
    "scripts/repo-root-caller.test.mjs",
    "scripts/cli-spawner.test.mjs",
    "scripts/top-level-root-consumer.test.mjs",
  ];
  const initial = partitionCachedTests({ rootDir: root, scope: "cli-assets", files, ignoreOpaqueFiles, env });
  assert.deepEqual(initial.uncacheableFiles, []);
  initial.recordPassed();

  // Editing docs/releases/ must NOT invalidate pure-consumer.test.mjs or top-level-root-consumer.test.mjs,
  // while repo-root-caller.test.mjs and cli-spawner.test.mjs MUST fail closed and invalidate.
  await writeFile(path.join(root, "docs/releases/5.1.55/web.md"), "- Updated release note.\n");
  const afterReleaseNote = partitionCachedTests({ rootDir: root, scope: "cli-assets", files, ignoreOpaqueFiles, env });
  assert.deepEqual(afterReleaseNote.cachedFiles, [
    "scripts/pure-consumer.test.mjs",
    "scripts/top-level-root-consumer.test.mjs",
  ]);
  assert.deepEqual(afterReleaseNote.uncachedFiles, [
    "scripts/repo-root-caller.test.mjs",
    "scripts/cli-spawner.test.mjs",
  ]);
  afterReleaseNote.recordPassed();

  // Editing deploy/profiles/ MUST still invalidate top-level-root-consumer.test.mjs because REPO_ROOT is top-level.
  await writeFile(path.join(root, "deploy/profiles/production.json"), '{"name":"production","v":2}\n');
  const afterProfile = partitionCachedTests({ rootDir: root, scope: "cli-assets", files, ignoreOpaqueFiles, env });
  assert.deepEqual(afterProfile.uncachedFiles, ["scripts/top-level-root-consumer.test.mjs"]);
});

test("pure-generated export hash disk cache replays identically, hydrates new symbols, and fails closed on drift or corruption", async (t) => {
  const { root, env } = await setupFixture(t, {
    "packages/core/package.json": JSON.stringify({
      name: "@xmatrix/core",
      type: "module",
      exports: { ".": "./src/index.ts" },
    }),
    "packages/core/src/generated/bundle.js": [
      "function $alpha(x) { return x + 1; }",
      "function $beta(x) { return x + 2; }",
      "export { $alpha as alpha, $beta as beta };",
    ].join("\n"),
    "packages/core/src/a.ts": 'import { alpha } from "./generated/bundle.js";\nexport const useAlpha = (n: number) => alpha(n);\n',
    "packages/core/src/b.ts": 'import { beta } from "./generated/bundle.js";\nexport const useBeta = (n: number) => beta(n);\n',
    "packages/core/test/a.test.mjs": 'import { useAlpha } from "../src/a.ts";\nexport const v = useAlpha(1);\n',
    "packages/core/test/b.test.mjs": 'import { useBeta } from "../src/b.ts";\nexport const v = useBeta(1);\n',
  });
  const cacheDir = env.XMATRIX_TEST_CONTENT_CACHE_DIR;

  const pgCachePath = path.join(cacheDir, "pure-generated-exports.json");
  const coldA = partitionCachedTests({ rootDir: root, scope: "pg-a", files: ["packages/core/test/a.test.mjs"], env });
  assert.equal(coldA.hashes.size, 1);
  coldA.recordPassed();
  const persisted1 = JSON.parse(await readFile(pgCachePath, "utf8"));
  const entry1 = persisted1.files["packages/core/src/generated/bundle.js"];
  assert.equal(entry1.sliceable, true);
  assert.equal(typeof entry1.exportHashes.alpha, "string");
  assert.equal(entry1.exportHashes.beta, undefined);

  // Warm hit on `a.test.mjs` must match cold hash identically, and `b.test.mjs` lazily hydrates `beta`.
  const warmA = partitionCachedTests({ rootDir: root, scope: "pg-a", files: ["packages/core/test/a.test.mjs"], env });
  assert.deepEqual(warmA.cachedFiles, ["packages/core/test/a.test.mjs"]);
  assert.equal(warmA.hashes.get("packages/core/test/a.test.mjs"), coldA.hashes.get("packages/core/test/a.test.mjs"));

  const warmB = partitionCachedTests({ rootDir: root, scope: "pg-b", files: ["packages/core/test/b.test.mjs"], env });
  assert.equal(warmB.hashes.size, 1);
  warmB.recordPassed();
  const persisted2 = JSON.parse(await readFile(pgCachePath, "utf8"));
  assert.equal(typeof persisted2.files["packages/core/src/generated/bundle.js"].exportHashes.alpha, "string");
  assert.equal(typeof persisted2.files["packages/core/src/generated/bundle.js"].exportHashes.beta, "string");

  // Tampering with the disk cache (bad JSON or mismatched selfHash) fails closed and produces identical hashes.
  await writeFile(pgCachePath, "{not valid json");
  const afterCorrupt = partitionCachedTests({ rootDir: root, scope: "pg-a", files: ["packages/core/test/a.test.mjs"], env });
  assert.equal(afterCorrupt.hashes.get("packages/core/test/a.test.mjs"), coldA.hashes.get("packages/core/test/a.test.mjs"));

  // Editing only `$beta` in the bundle invalidates the disk entry via fileHash and only misses `b.test.mjs`.
  await writeFile(
    path.join(root, "packages/core/src/generated/bundle.js"),
    [
      "function $alpha(x) { return x + 1; }",
      "function $beta(x) { return x + 99; }",
      "export { $alpha as alpha, $beta as beta };",
    ].join("\n"),
  );
  const afterBetaEditA = partitionCachedTests({ rootDir: root, scope: "pg-a", files: ["packages/core/test/a.test.mjs"], env });
  assert.deepEqual(afterBetaEditA.cachedFiles, ["packages/core/test/a.test.mjs"]);
  const afterBetaEditB = partitionCachedTests({ rootDir: root, scope: "pg-b", files: ["packages/core/test/b.test.mjs"], env });
  assert.deepEqual(afterBetaEditB.uncachedFiles, ["packages/core/test/b.test.mjs"]);

  // writeOnly ignores stale disk hashes and refreshes them live.
  const writeOnlyEnv = { ...env, XMATRIX_TEST_CONTENT_CACHE_MODE: "write-only" };
  const writeOnlyPlan = partitionCachedTests({ rootDir: root, scope: "pg-a", files: ["packages/core/test/a.test.mjs"], env: writeOnlyEnv });
  assert.equal(writeOnlyPlan.hashes.get("packages/core/test/a.test.mjs"), coldA.hashes.get("packages/core/test/a.test.mjs"));

  // inspectPureGeneratedModules reuses and populates pure-generated-exports.json when cache dir is enabled.
  const inspect1 = inspectPureGeneratedModules(root, ["packages/core/src/generated/bundle.js"], { env });
  assert.deepEqual(inspect1, { "packages/core/src/generated/bundle.js": true });
  const inspect2 = inspectPureGeneratedModules(root, ["packages/core/src/generated/bundle.js"], { env });
  assert.deepEqual(inspect2, { "packages/core/src/generated/bundle.js": true });
  await writeFile(path.join(root, "packages/core/src/generated/bundle.js"), "export const x = eval('1');\n");
  const inspect3 = inspectPureGeneratedModules(root, ["packages/core/src/generated/bundle.js"], { env });
  assert.deepEqual(inspect3, { "packages/core/src/generated/bundle.js": false });
});

test("testContentCacheFingerprint and check-dirty CLI detect JSON cache updates and ignore tmp files", async (t) => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "xmatrix-tcc-fp-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  assert.equal(testContentCacheFingerprint(dir), "empty");
  assert.equal(isTestContentCacheDirty(dir, "empty").dirty, false);

  await writeFile(path.join(dir, "node-scripts.json"), '{"schemaVersion":4,"entries":{"a":"1"}}\n');
  const fp1 = testContentCacheFingerprint(dir);
  assert.notEqual(fp1, "empty");
  assert.equal(isTestContentCacheDirty(dir, fp1).dirty, false);

  // Staging .tmp files must not mark the cache dirty.
  await writeFile(path.join(dir, "node-scripts.json.123.tmp"), "partial");
  assert.equal(testContentCacheFingerprint(dir), fp1);

  await writeFile(path.join(dir, "node-scripts.json"), '{"schemaVersion":4,"entries":{"a":"1","b":"2"}}\n');
  const status = isTestContentCacheDirty(dir, fp1);
  assert.equal(status.dirty, true);
  assert.notEqual(status.after, fp1);

  const ghOut = path.join(dir, "gh-out.txt");
  execFileSync(
    process.execPath,
    [new URL("./test-content-cache.mjs", import.meta.url).pathname, "check-dirty", "--dir", dir, "--before", fp1, "--github-output"],
    { env: { ...process.env, GITHUB_OUTPUT: ghOut } },
  );
  const outText = await readFile(ghOut, "utf8");
  assert.match(outText, /^dirty=true$/mu);
  assert.match(outText, new RegExp(`^fingerprint=${status.after}$`, "mu"));
});
