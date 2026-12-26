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
 *   3. Every `UPDATE <schema>.<table> SET col = ...` and `ON CONFLICT (...)` /
 *      `DO UPDATE SET col = ...` target column exists on that live table.
 *
 * Runs offline in <500ms with zero live PostgreSQL instance required.
 */
import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { argv, exit } from "node:process";
import { fileURLToPath } from "node:url";
import ts from "typescript";

import { walkFiles } from "./check-declarative-control-invariants.mjs";
import {
  isStaticCacheReadOnly,
  openStaticFileCache,
  resolveStaticCacheDir,
  sha256Text,
} from "./static-file-cache.mjs";

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const CONSTRAINT_KW = /^(?:CONSTRAINT|PRIMARY|UNIQUE|CHECK|FOREIGN|EXCLUDE)\b/iu;
const SKIP_DIRS = new Set(["vendor", "dist", "test", "tests", "node_modules"]);
// Sound pre-screen: every checked SQL statement references a schema-qualified
// `control.*` or `data.*` object, so files containing neither prefix cannot
// produce any table/column reference.
const SCHEMA_QUALIFIED_CANDIDATE_RE = /(?:control|data)\./iu;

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

const SET_TERMINATOR_RE = /^(?:FROM|WHERE|RETURNING|ORDER|LIMIT|GROUP|HAVING|UNION|INTERSECT|EXCEPT)\b/iu;

function scanSqlUntil(sql, startIdx, stopOnSetTerminator, stopOnSemicolon = true) {
  let depth = 0;
  let inStr = false;
  for (let i = startIdx; i < sql.length; i += 1) {
    const ch = sql[i];
    if (ch === "'") {
      inStr = !inStr;
      continue;
    }
    if (inStr) continue;
    if (ch === "(") {
      depth += 1;
    } else if (ch === ")") {
      if (depth === 0) return sql.slice(startIdx, i);
      depth -= 1;
    } else if (depth === 0) {
      if (stopOnSemicolon && ch === ";") return sql.slice(startIdx, i);
      if (stopOnSetTerminator && /\s/u.test(ch) && SET_TERMINATOR_RE.test(sql.slice(i + 1))) {
        return sql.slice(startIdx, i);
      }
    }
  }
  return stopOnSemicolon ? sql.slice(startIdx) : "";
}

const extractCreateBody = (sql, openParenIdx) =>
  sql[openParenIdx] === "(" ? scanSqlUntil(sql, openParenIdx + 1, false, false) : "";
const extractSetClause = (sql, startIdx) => scanSqlUntil(sql, startIdx, true);
const extractStatementTail = (sql, startIdx) => scanSqlUntil(sql, startIdx, false);

function extractSetColumns(setClause) {
  const cols = [];
  for (const rawAssign of splitTopLevelCommas(setClause)) {
    const item = rawAssign.trim();
    if (!item || !item.includes("=")) continue;
    const tuple = /^\(([^()]+)\)\s*=/u.exec(item);
    if (tuple) {
      for (const rawCol of tuple[1].split(",")) {
        const col = rawCol.trim().replace(/^"|"$/gu, "").toLowerCase();
        if (/^[a-z_][a-z0-9_]*$/u.test(col)) cols.push(col);
      }
      continue;
    }
    const single = /^"?([a-z_][a-z0-9_]*)"?\s*=/iu.exec(item);
    if (single) cols.push(single[1].toLowerCase());
  }
  return cols;
}

export function buildSchemaFromMigrations(migrationsDir) {
  const schema = new Map(); // tableName -> Set<string> | null (null = view)
  const files = readdirSync(migrationsDir).filter((f) => f.endsWith(".sql")).sort();

  for (const file of files) {
    const raw = stripSqlComments(readFileSync(join(migrationsDir, file), "utf8"));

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

function hashMigrationsDir(migrationsDir) {
  const h = createHash("sha256");
  const files = readdirSync(migrationsDir).filter((f) => f.endsWith(".sql")).sort();
  for (const file of files) {
    h.update(file);
    h.update("\0");
    h.update(readFileSync(join(migrationsDir, file)));
    h.update("\0");
  }
  return h.digest("hex");
}

export function checkDbSqlSchema({
  rootDir = REPO_ROOT,
  migrationsDir = join(rootDir, "packages", "db", "migrations"),
  sourceDirs = [
    join(rootDir, "packages", "db", "src"),
    join(rootDir, "packages", "hub", "src"),
  ],
  cacheDir = resolveStaticCacheDir(),
  readOnly = isStaticCacheReadOnly(),
} = {}) {
  const schema = buildSchemaFromMigrations(migrationsDir);
  const isProdTs = (name) => /\.(?:ts|tsx)$/u.test(name) && !/\.(?:test|spec|d)\./u.test(name);
  const files = sourceDirs.flatMap((dir) => walkFiles(dir, isProdTs, SKIP_DIRS));
  const cache = openStaticFileCache({
    scriptPath: fileURLToPath(import.meta.url),
    name: "db-sql-schema",
    cacheDir,
    readOnly,
    extraParts: [ts.version, hashMigrationsDir(migrationsDir)],
  });
  const violations = [];
  let tableRefsChecked = 0;
  let insertColumnsChecked = 0;
  let updateColumnsChecked = 0;
  let conflictColumnsChecked = 0;

  for (const full of files) {
    const sourceText = readFileSync(full, "utf8");
    if (!SCHEMA_QUALIFIED_CANDIDATE_RE.test(sourceText)) continue;
    const rel = relative(rootDir, full).replaceAll("\\", "/");
    const digest = cache.enabled ? sha256Text(sourceText) : null;
    const hit = digest ? cache.cached.get(rel) : null;
    if (
      hit &&
      hit.sha256 === digest &&
      Number.isInteger(hit.tableRefsChecked) &&
      Number.isInteger(hit.insertColumnsChecked) &&
      Number.isInteger(hit.updateColumnsChecked) &&
      Number.isInteger(hit.conflictColumnsChecked)
    ) {
      tableRefsChecked += hit.tableRefsChecked;
      insertColumnsChecked += hit.insertColumnsChecked;
      updateColumnsChecked += hit.updateColumnsChecked;
      conflictColumnsChecked += hit.conflictColumnsChecked;
      cache.nextEntries.set(rel, hit);
      continue;
    }

    const sf = ts.createSourceFile(full, sourceText, ts.ScriptTarget.Latest, true);
    const fileViolations = [];
    let fileTableRefs = 0;
    let fileInsertCols = 0;
    let fileUpdateCols = 0;
    let fileConflictCols = 0;

    const checkSetCols = (table, cols, setClause, line, rule) => {
      for (const col of extractSetColumns(setClause)) {
        fileUpdateCols += 1;
        if (!cols.has(col)) {
          fileViolations.push({
            file: rel,
            line,
            rule,
            message: `UPDATE '${table}' SET references unknown column '${col}'.`,
          });
        }
      }
    };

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
          fileTableRefs += 1;
          if (!schema.has(ref)) {
            fileViolations.push({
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
              fileInsertCols += 1;
              if (!cols.has(col)) {
                fileViolations.push({
                  file: rel,
                  line,
                  rule: "unknown-sql-insert-column",
                  message: `INSERT INTO '${table}' references unknown column '${col}'.`,
                });
              }
            }
            const stmtTail = extractStatementTail(text, m.index + m[0].length);
            const conflictMatch = /\bON\s+CONFLICT\s*\(([^()]+)\)/iu.exec(stmtTail);
            if (conflictMatch) {
              for (const rawTarget of conflictMatch[1].split(",")) {
                const token = rawTarget.trim().split(/\s+/u)[0]?.replace(/^"|"$/gu, "").toLowerCase() ?? "";
                if (!token || !/^[a-z_][a-z0-9_]*$/u.test(token)) continue;
                fileConflictCols += 1;
                if (!cols.has(token)) {
                  fileViolations.push({
                    file: rel,
                    line,
                    rule: "unknown-sql-conflict-column",
                    message: `ON CONFLICT on '${table}' references unknown column '${token}'.`,
                  });
                }
              }
            }
            const doUpdateMatch = /\bDO\s+UPDATE\s+SET\s+/iu.exec(stmtTail);
            if (doUpdateMatch) {
              const setClause = extractSetClause(stmtTail, doUpdateMatch.index + doUpdateMatch[0].length);
              checkSetCols(table, cols, setClause, line, "unknown-sql-update-column");
            }
          }

          for (const m of text.matchAll(
            /\bUPDATE\s+(?:ONLY\s+)?((?:control|data)\.[a-z_][a-z0-9_]*)\b(?:\s+(?:AS\s+)?(?!SET\b)[a-z_][a-z0-9_]*)?\s+SET\s+/giu,
          )) {
            const table = m[1].toLowerCase();
            const cols = schema.get(table);
            if (!cols) continue;
            const setClause = extractSetClause(text, m.index + m[0].length);
            checkSetCols(table, cols, setClause, line, "unknown-sql-update-column");
          }
        }
      }

      ts.forEachChild(node, visit);
    }

    visit(sf);
    tableRefsChecked += fileTableRefs;
    insertColumnsChecked += fileInsertCols;
    updateColumnsChecked += fileUpdateCols;
    conflictColumnsChecked += fileConflictCols;
    if (fileViolations.length === 0) {
      if (digest) {
        cache.nextEntries.set(rel, {
          sha256: digest,
          tableRefsChecked: fileTableRefs,
          insertColumnsChecked: fileInsertCols,
          updateColumnsChecked: fileUpdateCols,
          conflictColumnsChecked: fileConflictCols,
        });
      }
    } else {
      violations.push(...fileViolations);
    }
  }

  if (violations.length === 0) cache.save();

  return {
    liveTables: schema.size,
    tableRefsChecked,
    insertColumnsChecked,
    updateColumnsChecked,
    conflictColumnsChecked,
    violations,
  };
}

const invokedDirectly = argv[1] && resolve(argv[1]) === fileURLToPath(import.meta.url);
if (invokedDirectly) {
  const startMs = Date.now();
  const report = checkDbSqlSchema();
  if (report.violations.length) {
    report.violations.forEach((item) => console.error(`[${item.rule}] ${item.file}:${item.line}: ${item.message}`));
    exit(1);
  }
  console.log(
    `OK: SQL schema verified (${report.liveTables} tables/views, ${report.tableRefsChecked} table refs, ${report.insertColumnsChecked} INSERT cols, ${report.updateColumnsChecked} UPDATE cols, ${report.conflictColumnsChecked} ON CONFLICT cols) in ${Date.now() - startMs}ms`,
  );
}
