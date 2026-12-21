#!/usr/bin/env node
/**
 * Offline migration-derived PostgreSQL SQL schema verifier (`scripts/check-db-sql-schema.mjs`).
 *
 * Replays every SQL migration in `packages/db/migrations/*.sql` in order to
 * construct the authoritative live schema catalog (`control.*` and `data.*`
 * tables, views, and columns), then parses all production TypeScript files in
 * `packages/db/src` and `packages/hub/src` to statically verify:
 *   1. Every schema-qualified SQL table reference (`FROM`, `JOIN`, `INTO`,
 *      `UPDATE`, `TABLE`) targets a live table or view (catches typos and
 *      references to dropped/retired tables).
 *   2. Every `INSERT INTO <schema>.<table> (col1, col2, ...)` column exists
 *      on that live table.
 *
 * Runs offline in <500ms with zero live PostgreSQL instance required.
 */
import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const defaultRootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const CONSTRAINT_KW = /^(?:CONSTRAINT|PRIMARY|UNIQUE|CHECK|FOREIGN|EXCLUDE)\b/iu;
const SKIP_DIRS = new Set(["vendor", "dist", "test", "tests", "node_modules"]);

function stripSqlComments(sql) {
  return sql.replace(/--[^\n]*/gu, "").replace(/\/\*[\s\S]*?\*\//gu, "");
}

function splitTopLevelCommas(body) {
  const parts = [];
  let cur = "";
  let depth = 0;
  let inStr = false;
  for (let i = 0; i < body.length; i += 1) {
    const ch = body[i];
    if (ch === "'") {
      inStr = !inStr;
      cur += ch;
      continue;
    }
    if (!inStr) {
      if (ch === "(") depth += 1;
      else if (ch === ")") depth -= 1;
      else if (ch === "," && depth === 0) {
        parts.push(cur);
        cur = "";
        continue;
      }
    }
    cur += ch;
  }
  if (cur.trim()) parts.push(cur);
  return parts;
}

function extractCreateBody(sql, openParenIdx) {
  let depth = 0;
  let inStr = false;
  let begin = -1;
  for (let i = openParenIdx; i < sql.length; i += 1) {
    const ch = sql[i];
    if (ch === "'") {
      inStr = !inStr;
      continue;
    }
    if (inStr) continue;
    if (ch === "(") {
      if (depth === 0) begin = i + 1;
      depth += 1;
    } else if (ch === ")") {
      depth -= 1;
      if (depth === 0 && begin !== -1) return sql.slice(begin, i);
    }
  }
  return "";
}

export function buildSchemaFromMigrations(migrationsDir) {
  const schema = new Map(); // tableName -> Set<string> | null (null = view)
  const files = fs.readdirSync(migrationsDir).filter((f) => f.endsWith(".sql")).sort();

  for (const file of files) {
    const raw = stripSqlComments(fs.readFileSync(path.join(migrationsDir, file), "utf8"));

    for (const m of raw.matchAll(
      /\bCREATE\s+(?:UNLOGGED\s+)?TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?((?:control|data)\.[a-z_][a-z0-9_]*)\s*\(/giu,
    )) {
      const table = m[1].toLowerCase();
      const cols = schema.get(table) ?? new Set();
      const body = extractCreateBody(raw, m.index + m[0].length - 1);
      for (const part of splitTopLevelCommas(body)) {
        const trimmed = part.trim();
        if (!trimmed || CONSTRAINT_KW.test(trimmed)) continue;
        const cm = /^"?([a-z_][a-z0-9_]*)"?\s+/iu.exec(trimmed);
        if (cm) cols.add(cm[1].toLowerCase());
      }
      schema.set(table, cols);
    }

    for (const m of raw.matchAll(
      /\bCREATE\s+(?:OR\s+REPLACE\s+)?(?:MATERIALIZED\s+)?VIEW\s+(?:IF\s+NOT\s+EXISTS\s+)?((?:control|data)\.[a-z_][a-z0-9_]*)/giu,
    )) {
      const view = m[1].toLowerCase();
      if (!schema.has(view)) schema.set(view, null);
    }

    for (const stmt of raw.split(";")) {
      const am = /\bALTER\s+TABLE\s+(?:IF\s+EXISTS\s+)?(?:ONLY\s+)?((?:control|data)\.[a-z_][a-z0-9_]*)\b([\s\S]*)/iu.exec(stmt);
      if (am) {
        const table = am[1].toLowerCase();
        const rest = am[2];
        const renTable = /^\s*RENAME\s+TO\s+([a-z_][a-z0-9_]*)/iu.exec(rest);
        if (renTable) {
          const next = `${table.split(".")[0]}.${renTable[1].toLowerCase()}`;
          schema.set(next, schema.get(table) ?? new Set());
          schema.delete(table);
          continue;
        }
        const cols = schema.get(table);
        if (cols) {
          for (const addm of rest.matchAll(
            /\bADD\s+(?:COLUMN\s+)?(?:IF\s+NOT\s+EXISTS\s+)?"?([a-z_][a-z0-9_]*)"?\s+(?!CONSTRAINT\b)/giu,
          )) {
            const col = addm[1].toLowerCase();
            if (!["constraint", "primary", "unique", "check", "foreign"].includes(col)) {
              cols.add(col);
            }
          }
          for (const dropm of rest.matchAll(/\bDROP\s+COLUMN\s+(?:IF\s+EXISTS\s+)?"?([a-z_][a-z0-9_]*)"?/giu)) {
            cols.delete(dropm[1].toLowerCase());
          }
          for (const renc of rest.matchAll(
            /\bRENAME\s+(?:COLUMN\s+)?"?([a-z_][a-z0-9_]*)"?\s+TO\s+"?([a-z_][a-z0-9_]*)"?/giu,
          )) {
            cols.delete(renc[1].toLowerCase());
            cols.add(renc[2].toLowerCase());
          }
        }
      }

      for (const dm of stmt.matchAll(
        /\bDROP\s+(?:TABLE|VIEW|MATERIALIZED\s+VIEW)\s+(?:IF\s+EXISTS\s+)?((?:control|data)\.[a-z_][a-z0-9_]*)/giu,
      )) {
        schema.delete(dm[1].toLowerCase());
      }
    }
  }

  return schema;
}

function walkTsFiles(dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (!SKIP_DIRS.has(entry.name)) walkTsFiles(full, out);
    } else if (entry.isFile() && /\.(?:ts|tsx)$/u.test(entry.name) && !/\.(?:test|spec|d)\./u.test(entry.name)) {
      out.push(full);
    }
  }
  return out;
}

export function checkDbSqlSchema({
  rootDir = defaultRootDir,
  migrationsDir = path.join(rootDir, "packages", "db", "migrations"),
  sourceDirs = [
    path.join(rootDir, "packages", "db", "src"),
    path.join(rootDir, "packages", "hub", "src"),
  ],
} = {}) {
  const schema = buildSchemaFromMigrations(migrationsDir);
  const files = sourceDirs.flatMap((dir) => walkTsFiles(dir));
  const violations = [];
  let tableRefsChecked = 0;
  let insertColumnsChecked = 0;

  for (const full of files) {
    const rel = path.relative(rootDir, full).replaceAll("\\", "/");
    const sf = ts.createSourceFile(full, fs.readFileSync(full, "utf8"), ts.ScriptTarget.Latest, true);

    function visit(node) {
      let text = null;
      let isPrefixFragment = false;
      if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) {
        text = node.text;
      } else if (ts.isTemplateHead(node) || ts.isTemplateMiddle(node)) {
        text = node.text;
        isPrefixFragment = true;
      } else if (ts.isTemplateTail(node)) {
        text = node.text;
      }

      if (text && /\b(?:FROM|JOIN|INTO|UPDATE|TABLE)\s+(?:ONLY\s+)?(?:control|data)\./iu.test(text)) {
        const line = sf.getLineAndCharacterOfPosition(node.getStart(sf)).line + 1;
        for (const m of text.matchAll(
          /\b(?:FROM|JOIN|INTO|UPDATE|TABLE)\s+(?:ONLY\s+)?((?:control|data)\.[a-z_][a-z0-9_]*)\b/giu,
        )) {
          const matchEnd = m.index + m[0].length;
          // Skip incomplete identifier prefixes directly preceding `${...}` in a template literal.
          if (isPrefixFragment && matchEnd === text.length) continue;
          const ref = m[1].toLowerCase();
          tableRefsChecked += 1;
          if (!schema.has(ref)) {
            violations.push({
              file: rel,
              line,
              rule: "unknown-sql-table",
              message: `SQL references unknown or dropped table/view '${ref}'.`,
            });
          }
        }

        if (!isPrefixFragment) {
          for (const m of text.matchAll(
            /\bINSERT\s+INTO\s+((?:control|data)\.[a-z_][a-z0-9_]*)\s*\(([^()]+)\)/giu,
          )) {
            const table = m[1].toLowerCase();
            const cols = schema.get(table);
            if (!cols) continue;
            for (const rawCol of m[2].split(",")) {
              const col = rawCol.trim().replace(/^"|"$/gu, "").toLowerCase();
              if (!col) continue;
              insertColumnsChecked += 1;
              if (!cols.has(col)) {
                violations.push({
                  file: rel,
                  line,
                  rule: "unknown-sql-insert-column",
                  message: `INSERT INTO '${table}' references unknown column '${col}'.`,
                });
              }
            }
          }
        }
      }

      ts.forEachChild(node, visit);
    }

    visit(sf);
  }

  return {
    liveTables: schema.size,
    tableRefsChecked,
    insertColumnsChecked,
    violations,
  };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const t0 = performance.now();
  const res = checkDbSqlSchema();
  for (const v of res.violations) {
    console.error(`[${v.rule}] ${v.file}:${v.line}: ${v.message}`);
  }
  if (res.violations.length > 0) process.exit(1);
  console.log(
    `OK: SQL schema verified (${res.liveTables} tables/views, ${res.tableRefsChecked} table refs, ${res.insertColumnsChecked} INSERT cols) in ${Math.round(performance.now() - t0)}ms`,
  );
}
