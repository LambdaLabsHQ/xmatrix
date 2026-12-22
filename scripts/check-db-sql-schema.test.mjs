import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";

import { checkDbSqlSchema } from "./check-db-sql-schema.mjs";

function runTempCheck(migrations, sources) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "xmatrix-sql-schema-"));
  const migDir = path.join(dir, "packages", "db", "migrations");
  const srcDir = path.join(dir, "packages", "db", "src");
  fs.mkdirSync(migDir, { recursive: true });
  fs.mkdirSync(srcDir, { recursive: true });
  try {
    for (const [name, sql] of Object.entries(migrations)) {
      fs.writeFileSync(path.join(migDir, name), sql, "utf8");
    }
    for (const [name, code] of Object.entries(sources)) {
      fs.writeFileSync(path.join(srcDir, name), code, "utf8");
    }
    return checkDbSqlSchema({ rootDir: dir, migrationsDir: migDir, sourceDirs: [srcDir] });
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

test("checkDbSqlSchema detects dropped tables, misspelled tables, and unknown INSERT columns", () => {
  const res = runTempCheck(
    {
      "0001_expand_init.sql": [
        "CREATE TABLE data.messages (id TEXT PRIMARY KEY, body TEXT);",
        "CREATE TABLE data.legacy_old (id TEXT PRIMARY KEY);",
      ].join("\n"),
      "0002_expand_add_col.sql": "ALTER TABLE data.messages ADD COLUMN edited_at TIMESTAMPTZ;\n",
      "0003_contract_drop_legacy.sql": "DROP TABLE data.legacy_old;\n",
    },
    {
      "queries.ts": [
        'export const q1 = "SELECT id FROM data.legacy_old WHERE id = $1";',
        'export const q2 = "SELECT id FROM data.mesages WHERE id = $1";',
        'export const q3 = "INSERT INTO data.messages (id, body, nonexistent_col) VALUES ($1, $2, $3)";',
        'export const q4 = "INSERT INTO data.messages (id, body, edited_at) VALUES ($1, $2, $3)";',
      ].join("\n"),
    },
  );
  assert.equal(res.liveTables, 1);
  assert.equal(res.violations.length, 3);
  assert.ok(res.violations.some((v) => v.rule === "unknown-sql-table" && v.message.includes("data.legacy_old")));
  assert.ok(res.violations.some((v) => v.rule === "unknown-sql-table" && v.message.includes("data.mesages")));
  assert.ok(res.violations.some((v) => v.rule === "unknown-sql-insert-column" && v.message.includes("nonexistent_col")));
});

test("checkDbSqlSchema detects unknown UPDATE SET, ON CONFLICT, and DO UPDATE SET columns", () => {
  const res = runTempCheck(
    {
      "0001_expand_init.sql": "CREATE TABLE data.items (id TEXT PRIMARY KEY, name TEXT, version INT);\n",
    },
    {
      "mutations.ts": [
        'export const u1 = "UPDATE data.items SET name = $2, bad_col = $3 WHERE id = $1";',
        'export const u2 = "UPDATE data.items AS i SET (name, version) = ($2, $3) WHERE i.id = $1";',
        'export const i1 = "INSERT INTO data.items (id, name) VALUES ($1, $2) ON CONFLICT (missing_key) DO UPDATE SET bad_upsert = EXCLUDED.name";',
        'export const i2 = "INSERT INTO data.items (id, name, version) VALUES ($1, $2, 1) ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, version = data.items.version + 1";',
      ].join("\n"),
    },
  );
  assert.equal(res.violations.length, 3);
  assert.ok(res.violations.some((v) => v.rule === "unknown-sql-update-column" && v.message.includes("bad_col")));
  assert.ok(res.violations.some((v) => v.rule === "unknown-sql-conflict-column" && v.message.includes("missing_key")));
  assert.ok(res.violations.some((v) => v.rule === "unknown-sql-update-column" && v.message.includes("bad_upsert")));
});
