import fs from "node:fs";
import ts from "typescript";
import { assert, path, test, withTempDir, writeFixtureFiles } from "./script-test-fixture.mjs";
import { unusedImports } from "./check-unused-imports.mjs";
import { duplicateCssRules } from "./check-css-duplicate-rules.mjs";
import { checkSqlMigrations, STRICT_FROM_MIGRATION } from "./check-sql-migrations.mjs";
import { checkModuleBoundaries } from "./check-module-boundaries.mjs";
import { compareToBudget, lifecycleShapes } from "./check-lifecycle-ratchet.mjs";
import { checkDbSqlSchema } from "./check-db-sql-schema.mjs";
import { checkProblemSurfaceSource } from "./check-problem-surface.mjs";
import {
  analyzeProgramHubWritePorts,
  checkHubTypecheckAndWritePorts,
  fingerprintHubTypecheckCache,
  resolveHubTypecheckCacheDir,
  resolveHubTypecheckCacheMode,
} from "./check-hub-db-write-ports.mjs";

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
      type UnknownAlias = unknown;
      export async function bypass(msg: PostgresMessageRepository, page: PostgresPageRepository, key: string) {
        const alias = msg; await alias.append({});
        const { edit } = page; await edit({});
        const { ...spread } = msg; void spread;
        await msg["append"]({});
        void msg[key as keyof PostgresMessageRepository];
        void (msg as any)[key];
        void (page as unknown);
        void (page as UnknownAlias);
      }
    `,
  });
  const badRules = new Set(bad.violations.map((v) => v.rule));
  assert.ok(badRules.has("unauthorized-write-port"));
  assert.ok(badRules.has("rest-destructure-write-port"));
  assert.ok(badRules.has("dynamic-write-port-access"));
  assert.ok(badRules.has("repository-cast-escape"));
  assert.ok(bad.violations.length >= 8);

  const good = await runFixture({
    "postgres-message-authority.ts": `import type { PostgresMessageRepository } from "../../../repo-stub";\nexport async function okWrite(msg: PostgresMessageRepository) { await msg.append({}); }`,
    "page-session-do.ts": `import type { PostgresPageRepository } from "../../../repo-stub";\nexport async function okPageEdit(page: PostgresPageRepository) { await page.edit({}); }`,
    "readonly-route.ts": `import type { PostgresMessageRepository, PostgresPageRepository } from "../../../repo-stub";\nexport async function okRead(msg: PostgresMessageRepository, page: PostgresPageRepository) { const tuple = [msg, page] as const; void tuple[0]; await msg.history({}); await page.read({}); }`,
  });
  assert.deepEqual(good.violations, []);
});

test("checkHubTypecheckAndWritePorts caches incrementally, fails closed on config drift, and catches .d.ts/type/write-port breaks", async () => {
  assert.equal(resolveHubTypecheckCacheDir({}, "/home/tester"), null);
  assert.equal(resolveHubTypecheckCacheDir({ XMATRIX_HUB_TYPECHECK_CACHE_DIR: "~/.cache/xmatrix/hub-typecheck" }, "/home/tester"), "/home/tester/.cache/xmatrix/hub-typecheck");
  assert.throws(() => resolveHubTypecheckCacheDir({ XMATRIX_HUB_TYPECHECK_CACHE_DIR: "/.cache/xmatrix/hub-typecheck" }, "/home/tester"), /Refusing root-relative/u);
  assert.equal(resolveHubTypecheckCacheMode({}), "read-write");
  assert.equal(resolveHubTypecheckCacheMode({ XMATRIX_HUB_TYPECHECK_CACHE_MODE: "write-only" }), "write-only");
  assert.throws(() => resolveHubTypecheckCacheMode({ XMATRIX_HUB_TYPECHECK_CACHE_MODE: "invalid" }), /Unsupported/u);

  await withTempDir("xmatrix-hub-typecheck-", async (dir) => {
    const cacheDir = path.join(dir, "cache");
    const repoStubSrc = [
      "export declare class PostgresMessageRepository { append(input: string): Promise<void>; history(): Promise<string[]>; }",
      "export declare function greet(name: string): string;",
    ].join("\n");
    await writeFixtureFiles(dir, {
      "tsconfig.base.json": JSON.stringify({
        compilerOptions: {
          target: "ES2022",
          module: "ESNext",
          moduleResolution: "bundler",
          strict: true,
          skipLibCheck: true,
          declaration: true,
        },
      }),
      "pnpm-lock.yaml": "lockfileVersion: '9.0'\n",
      "scripts/check-hub-db-write-ports.mjs": "// fixture\n",
      "packages/hub/package.json": JSON.stringify({ name: "@xmatrix/hub", private: true }),
      "packages/hub/tsconfig.json": JSON.stringify({
        extends: "../../tsconfig.base.json",
        compilerOptions: { outDir: "./dist", rootDir: "./src" },
        include: ["src/**/*"],
      }),
      "packages/dep/dist/index.d.ts": repoStubSrc,
      "packages/hub/src/postgres-message-authority.ts":
        'import { greet, type PostgresMessageRepository } from "../../dep/dist/index";\nexport async function writeOk(repo: PostgresMessageRepository) { await repo.append(greet("ok")); }\n',
      "packages/hub/src/route.ts":
        'import { greet, type PostgresMessageRepository } from "../../dep/dist/index";\nexport async function readOk(repo: PostgresMessageRepository) { void greet("hi"); return repo.history(); }\n',
    });

    // 1. Cold run populates buildinfo + meta without emitting packages/hub/dist.
    assert.equal(fingerprintHubTypecheckCache(cacheDir), "empty");
    const cold = checkHubTypecheckAndWritePorts({ rootDir: dir, cacheDir, cacheMode: "read-write" });
    assert.equal(cold.ok, true, cold.formattedDiagnostics);
    assert.equal(cold.cacheStatus, "miss");
    assert.equal(cold.filesScanned, 2);
    assert.equal(fs.existsSync(path.join(dir, "packages/hub/dist")), false);
    const fpAfterCold = fingerprintHubTypecheckCache(cacheDir);
    assert.notEqual(fpAfterCold, "empty");

    // 2. Warm unchanged run reuses cache and keeps deterministic fingerprint.
    const warm = checkHubTypecheckAndWritePorts({ rootDir: dir, cacheDir, cacheMode: "read-write" });
    assert.equal(warm.ok, true);
    assert.equal(warm.cacheStatus, "warm");
    assert.equal(fingerprintHubTypecheckCache(cacheDir), fpAfterCold);

    // 3. Breaking .d.ts signature change is caught immediately even with skipLibCheck: true.
    fs.writeFileSync(
      path.join(dir, "packages/dep/dist/index.d.ts"),
      repoStubSrc.replace("greet(name: string)", "greet(name: number)"),
    );
    const dtsBreak = checkHubTypecheckAndWritePorts({ rootDir: dir, cacheDir, cacheMode: "read-write" });
    assert.equal(dtsBreak.ok, false);
    assert.match(dtsBreak.formattedDiagnostics, /not assignable to parameter of type 'number'/u);
    fs.writeFileSync(path.join(dir, "packages/dep/dist/index.d.ts"), repoStubSrc);

    // 4. Unauthorized write-port escape on a warm program is still blocked and does not poison cache.
    const routePath = path.join(dir, "packages/hub/src/route.ts");
    const origRoute = fs.readFileSync(routePath, "utf8");
    fs.writeFileSync(
      routePath,
      'import type { PostgresMessageRepository } from "../../dep/dist/index";\nexport async function bad(repo: PostgresMessageRepository) { await repo.append("bypass"); }\n',
    );
    const portBreak = checkHubTypecheckAndWritePorts({ rootDir: dir, cacheDir, cacheMode: "read-write" });
    assert.equal(portBreak.ok, false);
    assert.equal(portBreak.violations[0]?.rule, "unauthorized-write-port");
    fs.writeFileSync(routePath, origRoute);

    // 5. Adding #mbt/* imports or editing scripts in packages/hub/package.json preserves cache warmth,
    //    while scripts/generated/scripts_bundle.js or config drift invalidates fail-closed.
    fs.writeFileSync(
      path.join(dir, "packages/hub/package.json"),
      JSON.stringify({
        name: "@xmatrix/hub",
        private: true,
        imports: { "#mbt/new_core": { types: "./src/generated/hub_bundle.d.ts", default: "./src/generated/hub_bundle.js" } },
        scripts: { check: "node check.mjs" },
      }),
    );
    const warmAfterImports = checkHubTypecheckAndWritePorts({ rootDir: dir, cacheDir, cacheMode: "read-write" });
    assert.equal(warmAfterImports.ok, true);
    assert.equal(warmAfterImports.cacheStatus, "warm");

    fs.mkdirSync(path.join(dir, "scripts/generated"), { recursive: true });
    fs.writeFileSync(path.join(dir, "scripts/generated/scripts_bundle.js"), "// updated solver\n");
    const driftedBundle = checkHubTypecheckAndWritePorts({ rootDir: dir, cacheDir, cacheMode: "read-write" });
    assert.equal(driftedBundle.ok, true);
    assert.equal(driftedBundle.cacheStatus, "invalidated");
    assert.equal(driftedBundle.invalidationReason, "config-fingerprint-mismatch");

    fs.writeFileSync(path.join(dir, "pnpm-lock.yaml"), "lockfileVersion: '9.1'\n");
    const drifted = checkHubTypecheckAndWritePorts({ rootDir: dir, cacheDir, cacheMode: "read-write" });
    assert.equal(drifted.ok, true);
    assert.equal(drifted.cacheStatus, "invalidated");
    assert.equal(drifted.invalidationReason, "config-fingerprint-mismatch");

    // 6. write-only mode discards stale cache before running and refreshes cleanly.
    const writeOnly = checkHubTypecheckAndWritePorts({ rootDir: dir, cacheDir, cacheMode: "write-only" });
    assert.equal(writeOnly.ok, true);
    assert.equal(writeOnly.cacheStatus, "write-only");
  });
});
