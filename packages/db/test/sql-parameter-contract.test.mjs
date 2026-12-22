import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { readdir, readFile } from "node:fs/promises";
import test from "node:test";
import ts from "typescript";

import { extractStaticNamedQueries } from "../scripts/sql-prepare-audit.mjs";

function statements(source) {
  const found = [];
  const fragments = new Map();
  const syntax = ts.createSourceFile("statement.ts", source, ts.ScriptTarget.Latest, true);
  for (const statement of syntax.statements) {
    if (!ts.isVariableStatement(statement) || !(statement.declarationList.flags & ts.NodeFlags.Const)) continue;
    for (const declaration of statement.declarationList.declarations) {
      const value = declaration.initializer;
      if (!ts.isIdentifier(declaration.name) || !value) continue;
      if (ts.isNoSubstitutionTemplateLiteral(value) || ts.isStringLiteral(value)) {
        fragments.set(declaration.name.text, value.text);
      } else if (ts.isTemplateExpression(value)) {
        const text = value.head.text + value.templateSpans.map((span) =>
          (ts.isIdentifier(span.expression) ? (fragments.get(span.expression.text) ?? "") : "") + span.literal.text,
        ).join("");
        fragments.set(declaration.name.text, text);
      }
    }
  }
  const pattern = /name:\s*["'`]([A-Za-z0-9_]+)["'`],?\s*\n([\s\S]*?)values:\s*\[/gu;
  for (const match of source.matchAll(pattern)) {
    const [, name, body] = match;
    if (!/text:/u.test(body)) continue;
    const expanded = body.replace(/\$\{([A-Za-z_$][\w$]*)\}/gu,
      (expression, key) => fragments.get(key) ?? expression);
    const referenced = new Set([...expanded.matchAll(/\$(\d+)/gu)].map((value) => Number(value[1])));
    if (referenced.size === 0) continue;
    const line = source.slice(0, match.index).split("\n").length;
    found.push({ name, line, referenced });
  }
  return found;
}

test("every SQL statement references each placeholder up to its highest index and detects refactor gaps", () => {
  const directory = new URL("../src/", import.meta.url);
  const unreferenced = [];
  for (const file of readdirSync(directory).filter((entry) => entry.endsWith(".ts"))) {
    const source = readFileSync(new URL(file, directory), "utf8");
    for (const statement of statements(source)) {
      const highest = Math.max(...statement.referenced);
      for (let index = 1; index <= highest; index += 1) {
        if (statement.referenced.has(index)) continue;
        unreferenced.push(`${file}:${statement.line} ${statement.name} never uses $${index}`);
      }
    }
  }
  assert.deepEqual(unreferenced, []);

  // Regression: predicate refactor dropping a placeholder.
  const [regressed] = statements(`
      const rows = await transaction.query({
        name: "channel_authorized_id_list_v2",
        text: \`SELECT c.channel_id FROM data.channels c
          WHERE c.space_id = $1 AND c.channel_id > $4
            AND \${predicate({ principalKindSql: "$5", principalIdSql: "$2" })}
          ORDER BY c.channel_id LIMIT $6\`,
        values: [spaceId, principalId, role, cursor, kind, limit + 1],
      });`);
  assert.deepEqual([regressed.name, regressed.referenced.has(3), Math.max(...regressed.referenced)],
    ["channel_authorized_id_list_v2", false, 6]);

  // Regression: literal SQL fragments contribute placeholders without hiding gaps.
  const [fragment] = statements([
    'const BINDING = `FROM bindings WHERE app=$1 AND installation=$3`;',
    'tx.query({ name: "binding_page_v1",',
    '  text: `SELECT id ${BINDING} AND id>$4`, values: [app, unused, installation, after] });',
  ].join("\n"));
  assert.deepEqual([...fragment.referenced].sort(), [1, 3, 4]);
  assert.equal(fragment.referenced.has(2), false);
});

test("no statement assigns a text-cast parameter to a timestamp column and prepare audit extracts static SQL", async () => {
  const directory = new URL("../src/", import.meta.url);
  const offenders = [];
  for (const file of (await readdir(directory, { recursive: true })).filter((name) => name.endsWith(".ts"))) {
    const source = await readFile(new URL(file, directory), "utf8");
    for (const statement of source.matchAll(/`([^`]*\b(?:UPDATE|INSERT)\b[^`]*)`/gu)) {
      const sql = statement[1];
      for (const [, parameter] of sql.matchAll(/\$(\d+)::text/gu)) {
        if (new RegExp(`\\b\\w+_at\\s*=\\s*\\$${parameter}(?![\\d:])`, "u").test(sql)) {
          offenders.push(`${file}:${source.slice(0, statement.index).split("\n").length} $${parameter}`);
        }
      }
    }
  }
  assert.deepEqual(offenders, []);

  const audited = extractStaticNamedQueries(`
    query({ name: "static_v1", text: \`SELECT * FROM data.messages WHERE message_id=$1\` });
    query({ name: "joined_v1", text: "SELECT " + "1" });
    query({ name: "dynamic_v1", text: \`SELECT ${"${column}"} FROM data.messages\` });
  `, "fixture.ts");
  assert.deepEqual(audited.queries.map(({ name, text, line }) => ({ name, text, line })), [
    { name: "static_v1", text: "SELECT * FROM data.messages WHERE message_id=$1", line: 2 },
    { name: "joined_v1", text: "SELECT 1", line: 3 },
  ]);
  assert.equal(audited.dynamic, 1);
});
