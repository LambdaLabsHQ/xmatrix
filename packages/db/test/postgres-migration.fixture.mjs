import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { isolatedPostgres } from "./postgres-database.fixture.mjs";

// Only tests that select individual SQL files need these dynamic reads.
// Keep them outside the common database fixture so those callers always run.
export async function applyTestMigrations(client, files, rewrite) {
  for (const file of files) await client.query(rewrite(
    await readFile(new URL(`../migrations/${file}`, import.meta.url), "utf8")));
}

/** The isolated current schema plus one migration source tested for replay safety. */
export async function migrationFixture(prefix, migration) {
  const isolated = await isolatedPostgres(prefix, { freshMigration: true });
  try {
    assert.ok(isolated.applied.applied.includes(migration));
    const source = await readFile(new URL(`../migrations/${migration}.sql`, import.meta.url), "utf8");
    return { ...isolated, source };
  } catch (error) { await isolated.close(); throw error; }
}
