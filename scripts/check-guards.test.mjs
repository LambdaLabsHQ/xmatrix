import ts from "typescript";
import { assert, path, test, withTempDir, writeFixtureFiles } from "./script-test-fixture.mjs";
import { unusedImports } from "./check-unused-imports.mjs";
import { duplicateCssRules } from "./check-css-duplicate-rules.mjs";
import { checkSqlMigrations, STRICT_FROM_MIGRATION } from "./check-sql-migrations.mjs";
import { checkModuleBoundaries } from "./check-module-boundaries.mjs";
import { compareToBudget, lifecycleShapes } from "./check-lifecycle-ratchet.mjs";
import { checkDbSqlSchema } from "./check-db-sql-schema.mjs";
import { checkProblemSurfaceSource } from "./check-problem-surface.mjs";
import { analyzeProgramHubWritePorts } from "./check-hub-db-write-ports.mjs";

test("check-unused-imports flags comment-only/unused imports while counting JSX, type positions, and re-exports", () => {
  const names = (fileName, lines) => unusedImports(fileName, lines.join("\n")).map((e) => e.name);
  assert.deepEqual(
    names("view.ts", [
      'import { Send, Copy as CopyIcon, type Reply } from "lucide-react";',
      'import * as React from "react";',
      'import Default from "./default";',
      "// Send is gone from this view.",
      "export const icon = CopyIcon;",
    ]),
    ["Send", "Reply", "React", "Default"],
  );
  assert.deepEqual(
    names("mark.tsx", [
      'import { Check } from "lucide-react";',
      'import type { Row } from "./row";',
      'import { helper } from "./helper";',
      "export { helper };",
      "export const Mark = (row: Row) => <Check aria-label={row.id} />;",
    ]),
    [],
  );
  assert.deepEqual(names("no-imports.ts", ["export const answer = 42;"]), []);
});

test("check-css-duplicate-rules flags identical rules in the same at-rule context while preserving line numbers", () => {
  const cases = [
    [[".glass {", "  background: red;", "}", "", ".glass {", "  background: red;", "}"], [1]],
    [[".glass { background: red; }", ".glass { background: blue; }"], []],
    [["@media (min-width: 768px) {", "  .glass { background: red; }", "}", "@media (max-width: 767px) {", "  .glass { background: red; }", "}"], []],
    [["/* a comment", "   spanning lines */", ".glass { background: red; }", "/* another", "   comment */", ".glass { background: red; }"], [3]],
  ];
  for (const [lines, expected] of cases) {
    assert.deepEqual(duplicateCssRules(lines.join("\n")).map((r) => r.line), expected);
  }
});

test("check-sql-migrations blocks locking DDL and accepts safe expand migrations >= STRICT_FROM_MIGRATION", async () => {
  const num = String(STRICT_FROM_MIGRATION).padStart(4, "0");
  await withTempDir("xmatrix-squawk-", async (dir) => {
    await writeFixtureFiles(dir, {
      [`${num}_expand_bad_lock.sql`]: [
        "ALTER TABLE data.messages ADD COLUMN bad_col TEXT NOT NULL;",
        "ALTER TABLE data.messages ALTER COLUMN body SET NOT NULL;",
        "CREATE INDEX idx_bad_non_concurrent ON data.messages (channel_id);",
      ].join("\n") + "\n",
    });
    const bad = checkSqlMigrations(dir);
    assert.equal(bad.strictExpandCount, 1);
    const rules = new Set(bad.findings.map((f) => f.rule_name));
    for (const rule of ["adding-required-field", "adding-not-nullable-field", "require-concurrent-index-creation"]) {
      assert.ok(rules.has(rule), `expected ${rule} in ${[...rules]}`);
    }
  });
  await withTempDir("xmatrix-squawk-", async (dir) => {
    await writeFixtureFiles(dir, {
      [`${num}_expand_safe_col.sql`]: "ALTER TABLE data.messages ADD COLUMN safe_col TEXT;\n",
    });
    const safe = checkSqlMigrations(dir);
    assert.equal(safe.strictExpandCount, 1);
    assert.deepEqual(safe.findings, []);
  });
});

test("check-module-boundaries catches cross-layer imports, src reach-ins, and cycles, while passing clean layers", async () => {
  await withTempDir("xmatrix-mod-bounds-", async (repo) => {
    await writeFixtureFiles(repo, {
      "packages/core-mbt/src/a.ts": 'import { x } from "@xmatrix/protocol";\nexport const a = x;\n',
      "apps/web/src/bad.ts": 'import { Pool } from "pg";\nimport { foo } from "../../../packages/hub/src/foo.js";\nexport { Pool, foo };\n',
      "apps/web/src/dynamic-bad.ts": 'export async function load() { return import("@xmatrix/db"); }\nexport type T = import("@xmatrix/hub").Env;\n',
      "packages/hub/src/foo.ts": "export const foo = 1;\n",
      "packages/protocol/src/c1.ts": 'import { c2 } from "./c2.js";\nexport const c1 = c2;\n',
      "packages/protocol/src/c2.ts": 'import { c1 } from "./c1.js";\nexport const c2 = c1;\n',
      "packages/protocol/src/type-only-a.ts": 'import type { TypeB } from "./type-only-b.js";\nexport interface TypeA { b?: TypeB }\n',
      "packages/protocol/src/type-only-b.ts": 'import type { TypeA } from "./type-only-a.js";\nexport interface TypeB { a?: TypeA }\n',
    });
    const violations = checkModuleBoundaries(repo).violations;
    const rules = new Set(violations.map((v) => v.rule));
    for (const rule of ["core-mbt-pure-leaf", "web-no-server-authority", "no-cross-package-src-reach-in", "no-circular-in-core-and-protocol"]) {
      assert.ok(rules.has(rule));
    }
    assert.ok(violations.some((v) => v.file === "apps/web/src/dynamic-bad.ts" && v.specifier === "@xmatrix/db"));
    assert.ok(violations.some((v) => v.file === "apps/web/src/dynamic-bad.ts" && v.specifier === "@xmatrix/hub"));
    assert.ok(!violations.some((v) => v.file.includes("type-only-")));
  });
  await withTempDir("xmatrix-mod-bounds-", async (repo) => {
    await writeFixtureFiles(repo, {
      "packages/core-mbt/src/leaf.ts": "export const leaf = 1;\n",
      "packages/protocol/src/proto.ts": 'import { leaf } from "@xmatrix/core-mbt";\nexport const p = leaf;\n',
      "packages/db/src/store.ts": 'import { p } from "@xmatrix/protocol";\nexport const s = p;\n',
      "packages/hub/src/index.ts": 'import { s } from "@xmatrix/db";\nexport const h = s;\n',
      "apps/web/src/main.ts": 'import { p } from "@xmatrix/protocol";\nexport const w = p;\n',
    });
    assert.deepEqual(checkModuleBoundaries(repo).violations, []);
  });
});

test("check-lifecycle-ratchet counts eventAsState, moduleState, rawStorage (ignoring comments/strings) and compares budgets", () => {
  assert.equal(
    lifecycleShapes([
      "const [mentionInsertRequest, setMentionInsertRequest] = useState<Request | null>(null);",
      "const handledMentionInsertRequestIdRef = useRef<number | null>(null);",
      'const [draft, setDraft] = useState("");',
      "const fieldRef = useRef(null);",
    ].join("\n")).eventAsState,
    2,
  );
  assert.equal(
    lifecycleShapes([
      "let openedPassage: Passage | null = null;",
      "export let serial = 0;",
      "const latestRevisions = new Map<string, number>();",
      "const written: Set<string> = new Set();",
      'const GENERIC_CODES = new Set(["a", "b"]);',
      "const perClient = new WeakMap<QueryClient, Map<string, number>>();",
      "function read() { let count = 0; const seen = new Set<string>(); return count + seen.size; }",
    ].join("\n")).moduleState,
    4,
  );
  assert.deepEqual(
    lifecycleShapes([
      "window.localStorage.setItem(KEY, value);",
      "const kept = sessionStorage.getItem(KEY);",
      "// localStorage.getItem(KEY) was read here before.",
      'const hint = "let x = localStorage.getItem(key)";',
      "/*",
      "let old = 1;",
      "*/",
    ].join("\n")),
    { eventAsState: 0, moduleState: 0, rawStorage: 2 },
  );
  const budget = { eventAsState: {}, moduleState: { "a.ts": 2, "b.ts": 1 }, rawStorage: {} };
  const counts = { eventAsState: {}, moduleState: { "a.ts": 3, "new.ts": 1 }, rawStorage: {} };
  const { over, under } = compareToBudget(counts, budget);
  assert.deepEqual(over.map((e) => [e.file, e.found, e.allowed]), [["a.ts", 3, 2], ["new.ts", 1, 0]]);
  assert.deepEqual(under.map((e) => [e.file, e.found, e.allowed]), [["b.ts", 0, 1]]);
  assert.deepEqual(compareToBudget(budget, budget), { over: [], under: [] });
});

test("check-db-sql-schema detects dropped tables, misspelled tables, and unknown INSERT columns", async () => {
  await withTempDir("xmatrix-sql-schema-", async (dir) => {
    await writeFixtureFiles(dir, {
      "packages/db/migrations/0001_expand_init.sql": [
        "CREATE TABLE data.messages (id TEXT PRIMARY KEY, body TEXT);",
        "CREATE TABLE data.legacy_old (id TEXT PRIMARY KEY);",
      ].join("\n"),
      "packages/db/migrations/0002_expand_add_col.sql": "ALTER TABLE data.messages ADD COLUMN edited_at TIMESTAMPTZ;\n",
      "packages/db/migrations/0003_contract_drop_legacy.sql": "DROP TABLE data.legacy_old;\n",
      "packages/db/src/no-sql.ts": "export const plain = 'SELECT 1';\n",
      "packages/db/src/queries.ts": [
        'export const q1 = "SELECT id FROM data.legacy_old WHERE id = $1";',
        'export const q2 = "SELECT id FROM data.mesages WHERE id = $1";',
        'export const q3 = "INSERT INTO data.messages (id, body, nonexistent_col) VALUES ($1, $2, $3)";',
        'export const q4 = "INSERT INTO data.messages (id, body, edited_at) VALUES ($1, $2, $3)";',
        'export const u1 = "UPDATE data.messages SET body = $2, bad_col = $3 WHERE id = $1";',
        'export const u2 = "UPDATE data.messages AS m SET (body, edited_at) = ($2, $3) WHERE m.id = $1";',
        'export const i1 = "INSERT INTO data.messages (id, body) VALUES ($1, $2) ON CONFLICT (missing_key) DO UPDATE SET bad_upsert = EXCLUDED.body";',
        'export const i2 = "INSERT INTO data.messages (id, body) VALUES ($1, $2) ON CONFLICT (id) DO UPDATE SET body = EXCLUDED.body";',
      ].join("\n"),
    });
    const res = checkDbSqlSchema({
      rootDir: dir,
      migrationsDir: path.join(dir, "packages/db/migrations"),
      sourceDirs: [path.join(dir, "packages/db/src")],
    });
    assert.equal(res.liveTables, 1);
    assert.equal(res.violations.length, 6);
    for (const [rule, needle] of [
      ["unknown-sql-table", "data.legacy_old"],
      ["unknown-sql-table", "data.mesages"],
      ["unknown-sql-insert-column", "nonexistent_col"],
      ["unknown-sql-update-column", "bad_col"],
      ["unknown-sql-conflict-column", "missing_key"],
      ["unknown-sql-update-column", "bad_upsert"],
    ]) {
      assert.ok(res.violations.some((v) => v.rule === rule && v.message.includes(needle)));
    }
  });
});

test("check-problem-surface rejects raw code leaks and allows folded Details unboxing in allowlisted files", () => {
  const badWeb = `
    import { rawErrorCodeForTransport, detailsErrorCodeText } from "@xmatrix/protocol";
    export function Bad({ instance, rejection }: any) {
      const a = rawErrorCodeForTransport(rejection.code);
      const b = instance.restReason as unknown as string;
      const c = String(rejection.code);
      const d = detailsErrorCodeText(rejection.code);
      return <p title={instance.restReason}>{instance.restReason}{a}{b}{c}{d}</p>;
    }
  `;
  const rules = checkProblemSurfaceSource("apps/web/src/components/dashboard/bad.tsx", badWeb).map((v) => v.rule);
  for (const rule of ["no-transport-unbox-in-web", "no-as-string-escape", "no-string-unbox", "details-only-allowlist", "no-raw-code-in-tooltip", "no-raw-code-in-jsx"]) {
    assert.ok(rules.includes(rule));
  }
  assert.deepEqual(
    checkProblemSurfaceSource(
      "apps/web/src/components/dashboard/channel-details-agents.tsx",
      `import { detailsErrorCodeText } from "@xmatrix/protocol";\nexport function Row({ code }: any) { return <p title={detailsErrorCodeText(code)}>hello</p>; }`,
    ).map((v) => v.rule),
    ["no-details-code-in-tooltip"],
  );
  assert.deepEqual(
    checkProblemSurfaceSource("packages/protocol/src/agent-routing.ts", "export const f = (code: string) => `Cause (${code}): bad`;").map((v) => v.rule),
    ["no-cause-parenthesized-code"],
  );
  const good = `
    import { detailsErrorCodeText, failureReasonCopy } from "@xmatrix/protocol";
    export function Row({ instance }: any) {
      const copy = failureReasonCopy(instance.restReason, "zh");
      return <div><p title={copy.primary}>{copy.primary}</p>{copy.code && <details><summary>Details</summary><p>{detailsErrorCodeText(copy.code)}</p></details>}</div>;
    }
  `;
  assert.deepEqual(checkProblemSurfaceSource("apps/web/src/components/dashboard/channel-details-agents.tsx", good), []);
  assert.deepEqual(checkProblemSurfaceSource("apps/web/src/components/dashboard/clean.tsx", "export const Clean = () => <span>ok</span>;"), []);
  assert.deepEqual(checkProblemSurfaceSource("packages/protocol/src/clean.ts", "export const ok = true;"), []);
});

test("check-hub-db-write-ports blocks unauthorized write escapes and allows single-writer owners and reads", async () => {
  const repoStubSrc = [
    "export declare class PostgresMessageRepository { append(input: unknown): Promise<void>; history(input: unknown): Promise<unknown[]>; }",
    "export declare class PostgresPageRepository { edit(input: unknown): Promise<void>; read(input: unknown): Promise<unknown>; }",
  ].join("\n");
  const runFixture = async (files) =>
    withTempDir("xmatrix-hub-ports-", async (dir) => {
      const hubSrc = path.join(dir, "packages/hub/src");
      await writeFixtureFiles(dir, {
        "repo-stub.d.ts": repoStubSrc,
        ...Object.fromEntries(Object.entries(files).map(([rel, src]) => [`packages/hub/src/${rel}`, src])),
      });
      const fileNames = [path.join(dir, "repo-stub.d.ts"), ...Object.keys(files).map((rel) => path.join(hubSrc, rel))];
      const program = ts.createProgram(fileNames, {
        target: ts.ScriptTarget.ES2022,
        module: ts.ModuleKind.ESNext,
        strict: true,
        noEmit: true,
        skipLibCheck: true,
      });
      return analyzeProgramHubWritePorts(program, hubSrc);
    });

  const bad = await runFixture({
    "rogue-route.ts": `
      import type { PostgresMessageRepository, PostgresPageRepository } from "../../../repo-stub";
      export async function bypass(msg: PostgresMessageRepository, page: PostgresPageRepository, key: string) {
        const alias = msg; await alias.append({});
        const { edit } = page; await edit({});
        await msg["append"]({});
        void (msg as any)[key];
        void (page as unknown);
      }
    `,
  });
  const badRules = new Set(bad.violations.map((v) => v.rule));
  assert.ok(badRules.has("unauthorized-write-port"));
  assert.ok(badRules.has("repository-cast-escape"));
  assert.ok(bad.violations.length >= 5);

  const good = await runFixture({
    "postgres-message-authority.ts": `import type { PostgresMessageRepository } from "../../../repo-stub";\nexport async function okWrite(msg: PostgresMessageRepository) { await msg.append({}); }`,
    "page-session-do.ts": `import type { PostgresPageRepository } from "../../../repo-stub";\nexport async function okPageEdit(page: PostgresPageRepository) { await page.edit({}); }`,
    "readonly-route.ts": `import type { PostgresMessageRepository, PostgresPageRepository } from "../../../repo-stub";\nexport async function okRead(msg: PostgresMessageRepository, page: PostgresPageRepository) { await msg.history({}); await page.read({}); }`,
  });
  assert.deepEqual(good.violations, []);
});
