import { PostgresPageMigrationRepository } from "@xmatrix/db";
import type { Hono } from "hono";
import { launchTargetRepos } from "./launch-target-repositories";
import { startPageImport } from "./page-import";
import { createPostgresAuthorityDatabase } from "./postgres-authority-fleet";
import { hubRouter, NO_STORE, plainObject, readJsonObject, stringList, trimmedString, type HubContext } from "./route-helpers";
import { runPrincipalOf, type RunPrincipal } from "./run-principal";
import type { Env } from "./types";

function repository(env: Env): PostgresPageMigrationRepository {
  return new PostgresPageMigrationRepository(createPostgresAuthorityDatabase(env, {
    applicationName: "xmatrix-page-migration", statementTimeoutMs: 20_000,
    transactionTimeoutMs: 60_000, lockTimeoutMs: 5_000,
  }));
}

function titles(value: unknown): Record<string, string> {
  const obj = plainObject(value);
  return obj ? Object.fromEntries(Object.entries(obj).filter((e): e is [string, string] => typeof e[1] === "string")) : {};
}

export function registerPageMigrationRoutes(app: Hono<{ Bindings: Env }>): void {
  const path = "/api/spaces/:spaceId/page-migration";
  const r = hubRouter(app, { errors: "authority", headers: NO_STORE });
  const req = (c: HubContext, principal: RunPrincipal) => ({
    requestId: crypto.randomUUID(), spaceId: c.req.param("spaceId")!, principal,
  });

  r.get(path, { auth: "principal" }, ({ c, principal }) => repository(c.env).get(req(c, principal)));

  r.get(`${path}/import/repositories`, { auth: "human" }, async ({ c, user }) => {
    await repository(c.env).get(req(c, runPrincipalOf(user)));
    return launchTargetRepos(c.env, c.req.param("spaceId"), user.id);
  });

  r.post(`${path}/import`, { auth: "human" }, async ({ c, user }) => {
    const migration = await repository(c.env).get(req(c, runPrincipalOf(user)));
    if (migration.state === "applied") {
      return c.json({ error: "This Space already runs on pages", code: "page_migration_applied" }, 409);
    }
    const input = await readJsonObject(c);
    return startPageImport(c.env, { spaceId: c.req.param("spaceId"), userId: user.id, repository: trimmedString(input.repository) ?? "" });
  });

  r.put(`${path}/draft`, { auth: "principal" }, async ({ c, principal }) => {
    const input = await readJsonObject(c);
    return repository(c.env).submit({ ...req(c, principal), version: Number(input.version), draft: input.draft });
  });

  r.patch(`${path}/draft`, { auth: "human" }, async ({ c, user }) => {
    const input = await readJsonObject(c);
    return repository(c.env).revise({
      ...req(c, { kind: "user", id: user.id }), version: Number(input.version),
      drop: stringList(input.drop), titles: titles(input.titles),
    });
  });

  r.post(`${path}/apply`, { auth: "principal" }, async ({ c, principal }) =>
    repository(c.env).apply({ ...req(c, principal), version: Number((await readJsonObject(c)).version) }));
}
