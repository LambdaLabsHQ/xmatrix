import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";

import { checkSqlMigrations, STRICT_FROM_MIGRATION } from "./check-sql-migrations.mjs";

function makeTempMigrations(files) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "xmatrix-squawk-"));
  for (const [name, sql] of Object.entries(files)) {
    fs.writeFileSync(path.join(dir, name), sql, "utf8");
  }
  return dir;
}

test("checkSqlMigrations blocks locking DDL in new expand migrations >= STRICT_FROM_MIGRATION", () => {
  const num = String(STRICT_FROM_MIGRATION).padStart(4, "0");
  const dir = makeTempMigrations({
    [`${num}_expand_bad_lock.sql`]: [
      "ALTER TABLE data.messages ADD COLUMN bad_col TEXT NOT NULL;",
      "ALTER TABLE data.messages ALTER COLUMN body SET NOT NULL;",
      "CREATE INDEX idx_bad_non_concurrent ON data.messages (channel_id);",
    ].join("\n") + "\n",
  });
  try {
    const result = checkSqlMigrations(dir);
    assert.equal(result.strictExpandCount, 1);
    const rules = new Set(result.findings.map((f) => f.rule_name));
    assert.ok(rules.has("adding-required-field"), `expected adding-required-field in ${[...rules]}`);
    assert.ok(rules.has("adding-not-nullable-field"), `expected adding-not-nullable-field in ${[...rules]}`);
    assert.ok(rules.has("require-concurrent-index-creation"), `expected require-concurrent-index-creation in ${[...rules]}`);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("checkSqlMigrations accepts a safe expand migration >= STRICT_FROM_MIGRATION", () => {
  const num = String(STRICT_FROM_MIGRATION).padStart(4, "0");
  const dir = makeTempMigrations({
    [`${num}_expand_safe_col.sql`]: "ALTER TABLE data.messages ADD COLUMN safe_col TEXT;\n",
  });
  try {
    const result = checkSqlMigrations(dir);
    assert.equal(result.strictExpandCount, 1);
    assert.deepEqual(result.findings, []);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
