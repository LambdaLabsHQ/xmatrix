import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { isolatedPostgres } from "./postgres-database.fixture.mjs";

const MIGRATION_FILE_RE = /^[A-Za-z0-9_.-]+\.sql$/u;

// Reads a validated SQL migration file strictly inside `packages/db/migrations/`.
// `scripts/test-content-cache.mjs` structurally verifies this fixture and hashes
// the entire `packages/db/migrations/` directory for every transitive importer.
export function readMigrationSql(filename) {
  if (typeof filename !== "string" || !MIGRATION_FILE_RE.test(filename) || filename.includes("..")) {
    throw new Error(`Invalid migration filename: ${String(filename)}`);
  }
  return readFile(new URL(`../migrations/${filename}`, import.meta.url), "utf8");
}

export async function applyTestMigrations(client, files, rewrite) {
  for (const file of files) await client.query(rewrite(await readMigrationSql(file)));
}

/** The isolated current schema plus one migration source tested for replay safety. */
export async function migrationFixture(prefix, migration) {
  const isolated = await isolatedPostgres(prefix, { freshMigration: true });
  try {
    assert.ok(isolated.applied.applied.includes(migration));
    const source = await readMigrationSql(`${migration}.sql`);
    return { ...isolated, source };
  } catch (error) { await isolated.close(); throw error; }
}
