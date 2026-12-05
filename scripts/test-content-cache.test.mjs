import assert from "node:assert/strict";
import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { partitionCachedTests } from "./test-content-cache.mjs";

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
    "packages/db/scripts/migrate.mjs": "export const migrate = 1;\n",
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

  // PG test invalidates when any migration changes.
  await writeFile(path.join(root, "packages/db/migrations/0001.sql"), "CREATE TABLE t(id bigint);\n");
  const afterMig = partitionCachedTests({ rootDir: root, scope: "hub", files, env });
  assert.deepEqual(afterMig.uncachedFiles, ["packages/hub/test/pg.test.mjs"]);
  assert.deepEqual(afterMig.cachedFiles, ["packages/hub/test/dyn.test.mjs"]);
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
