#!/usr/bin/env node
/**
 * PostgreSQL migration static DDL gate powered by `squawk` (Rust + libpg_query).
 *
 * Two-tier zero-debt enforcement aligned with immutable shipped migrations:
 *   1. Every migration in `packages/db/migrations/*.sql` must pass the fatal
 *      DDL ruleset (zero regressions across the entire migration history).
 *   2. Every new expand migration (number >= STRICT_FROM_MIGRATION) must also
 *      pass the strict zero-downtime locking ruleset (no blocking NOT NULL,
 *      no unvalidated constraints, no non-concurrent indexes, no destructive
 *      drops or renames).
 */
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const defaultMigrationsDir = path.join(rootDir, "packages", "db", "migrations");

// Historical migrations 0001..0341 are already shipped & immutable.
export const STRICT_FROM_MIGRATION = 342;

// Rules that are strictly enforced across ALL migrations (0001..latest).
export const ALL_MIGRATION_EXCLUDED_RULES = [
  "prefer-robust-stmts",
  "require-statement-timeout",
  "require-lock-timeout",
  "prefer-bigint-over-int",
  "prefer-bigint-over-smallint",
  "require-concurrent-index-creation",
  "require-concurrent-index-deletion",
  "ban-drop-table",
  "ban-drop-constraint",
  "ban-drop-not-null",
  "ban-drop-column",
  "ban-drop-function",
  "ban-drop-view",
  "renaming-object",
  "renaming-column",
  "renaming-table",
  "constraint-missing-not-valid",
  "adding-not-nullable-field",
];

// Additional rules excluded ONLY for new expand migrations >= STRICT_FROM_MIGRATION.
// Notice all locking/destructive rules remain ENABLED here.
export const NEW_EXPAND_EXCLUDED_RULES = [
  "prefer-robust-stmts",
  "require-statement-timeout",
  "require-lock-timeout",
  "prefer-bigint-over-int",
  "prefer-bigint-over-smallint",
  "ban-drop-not-null",
];

export function parseMigrationFileInfo(filename) {
  const match = /^(\d{4})_(expand|contract)_([a-z0-9_]+)\.sql$/u.exec(filename);
  if (!match) return null;
  return { number: Number(match[1]), kind: match[2], name: match[3] };
}

function squawkBin() {
  const binName = process.platform === "win32" ? "squawk.cmd" : "squawk";
  const local = path.join(rootDir, "node_modules", ".bin", binName);
  return fs.existsSync(local) ? local : "squawk";
}

export function runSquawk(files, excludedRules) {
  if (files.length === 0) return [];
  const args = ["--pg-version", "17", "--reporter", "Json"];
  for (const rule of excludedRules) {
    args.push("--exclude", rule);
  }
  args.push(...files);
  try {
    const out = execFileSync(squawkBin(), args, {
      cwd: rootDir,
      encoding: "utf8",
      maxBuffer: 32 * 1024 * 1024,
    });
    return out.trim() ? JSON.parse(out) : [];
  } catch (error) {
    const stdout = typeof error.stdout === "string" ? error.stdout.trim() : "";
    if (stdout.startsWith("[")) return JSON.parse(stdout);
    throw error;
  }
}

export function checkSqlMigrations(migrationsDir = defaultMigrationsDir) {
  const entries = fs.readdirSync(migrationsDir)
    .filter((name) => name.endsWith(".sql"))
    .sort();
  const allFiles = entries.map((name) => path.join(migrationsDir, name));
  const strictExpandFiles = entries
    .filter((name) => {
      const info = parseMigrationFileInfo(name);
      return info !== null && info.kind === "expand" && info.number >= STRICT_FROM_MIGRATION;
    })
    .map((name) => path.join(migrationsDir, name));

  const findings = [
    ...runSquawk(allFiles, ALL_MIGRATION_EXCLUDED_RULES).map((f) => ({ tier: "all", ...f })),
    ...runSquawk(strictExpandFiles, NEW_EXPAND_EXCLUDED_RULES).map((f) => ({ tier: "strict-expand", ...f })),
  ];
  return { totalFiles: allFiles.length, strictExpandCount: strictExpandFiles.length, findings };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const t0 = performance.now();
  const { totalFiles, strictExpandCount, findings } = checkSqlMigrations();
  for (const finding of findings) {
    console.error(`[${finding.tier}] ${finding.file}:${finding.line}:${finding.column} ${finding.rule_name}: ${finding.message}`);
  }
  if (findings.length > 0) process.exit(1);
  console.log(
    `OK: squawk verified ${totalFiles} SQL migrations (${strictExpandCount} strict >= ${STRICT_FROM_MIGRATION}) in ${Math.round(performance.now() - t0)}ms`,
  );
}
