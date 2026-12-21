import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import ts from "typescript";

import { analyzeProgramHubWritePorts } from "./check-hub-db-write-ports.mjs";

function runFixture(files) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "xmatrix-hub-ports-"));
  try {
    const hubSrc = path.join(dir, "packages", "hub", "src");
    const repoStub = path.join(dir, "repo-stub.d.ts");
    fs.writeFileSync(
      repoStub,
      [
        "export declare class PostgresMessageRepository {",
        "  append(input: unknown): Promise<void>;",
        "  history(input: unknown): Promise<unknown[]>;",
        "}",
        "export declare class PostgresPageRepository {",
        "  edit(input: unknown): Promise<void>;",
        "  read(input: unknown): Promise<unknown>;",
        "}",
      ].join("\n"),
      "utf8",
    );
    const fileNames = [repoStub];
    for (const [rel, content] of Object.entries(files)) {
      const full = path.join(hubSrc, rel);
      fs.mkdirSync(path.dirname(full), { recursive: true });
      fs.writeFileSync(full, content, "utf8");
      fileNames.push(full);
    }
    const program = ts.createProgram(fileNames, {
      target: ts.ScriptTarget.ES2022,
      module: ts.ModuleKind.ESNext,
      strict: true,
      noEmit: true,
      skipLibCheck: true,
    });
    return analyzeProgramHubWritePorts(program, hubSrc);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

test("check-hub-db-write-ports blocks unauthorized direct, aliased, destructured, bracket, and cast writes", () => {
  const result = runFixture({
    "rogue-route.ts": `
      import type { PostgresMessageRepository, PostgresPageRepository } from "../../../repo-stub";
      export async function bypass(msg: PostgresMessageRepository, page: PostgresPageRepository, key: string) {
        const alias = msg;
        await alias.append({});
        const { edit } = page;
        await edit({});
        await msg["append"]({});
        void (msg as any)[key];
        void (page as unknown);
      }
    `,
  });
  const rules = new Set(result.violations.map((v) => v.rule));
  assert.ok(rules.has("unauthorized-write-port"), `expected unauthorized-write-port in ${[...rules]}`);
  assert.ok(rules.has("repository-cast-escape"), `expected repository-cast-escape in ${[...rules]}`);
  assert.ok(result.violations.length >= 5, `expected >=5 violations, got ${result.violations.length}`);
});

test("check-hub-db-write-ports allows authorized single-writer owners and read-only methods", () => {
  const result = runFixture({
    "postgres-message-authority.ts": `
      import type { PostgresMessageRepository } from "../../../repo-stub";
      export async function okWrite(msg: PostgresMessageRepository) { await msg.append({}); }
    `,
    "page-session-do.ts": `
      import type { PostgresPageRepository } from "../../../repo-stub";
      export async function okPageEdit(page: PostgresPageRepository) { await page.edit({}); }
    `,
    "readonly-route.ts": `
      import type { PostgresMessageRepository, PostgresPageRepository } from "../../../repo-stub";
      export async function okRead(msg: PostgresMessageRepository, page: PostgresPageRepository) {
        await msg.history({});
        await page.read({});
      }
    `,
  });
  assert.deepEqual(result.violations, []);
});
