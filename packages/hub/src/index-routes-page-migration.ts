import { PostgresPageMigrationRepository } from "@xmatrix/db";
import type { Hono } from "hono";
import { createPostgresAuthorityDatabase } from "./postgres-authority-fleet";
import { runPrincipalOf } from "./run-principal";
import { launchTargetRepos } from "./launch-target-repositories";
import { startPageImport } from "./page-import";
import { hubRouter, NO_STORE, readJsonObject, stringList, trimmedString } from "./route-helpers";
import type { Env } from "./types";

/**
 * A Space's move to pages (docs/design/pages-and-conversations-migration.md §3):
 * an Agent Run of a Space owner or admin reads and submits a drafted page tree;
 * an owner or admin reviews it and drops or renames pages; they apply it, or a
 * Run of theirs does on an owner's or admin's message. Routes
 * only name the principal; authorization lives in the repository.
 */
function repository(env: Env): PostgresPageMigrationRepository {
  return new PostgresPageMigrationRepository(createPostgresAuthorityDatabase(env, {
    applicationName: "xmatrix-page-migration", statementTimeoutMs: 20_000,
    transactionTimeoutMs: 60_000, lockTimeoutMs: 5_000,
  }));
}

function titles(value: unknown): Record<string, string> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  return Object.fromEntries(Object.entries(value).filter((entry): entry is [string, string] =>
    typeof entry[1] === "string"));
}

export function registerPageMigrationRoutes(app: Hono<{ Bindings: Env }>): void {
  const path = "/api/spaces/:spaceId/page-migration";
  const routes = hubRouter(app, { errors: "authority", headers: NO_STORE });

  routes.get(path, { auth: "principal" }, ({ c, principal }) =>
    repository(c.env).get({ requestId: crypto.randomUUID(), spaceId: c.req.param("spaceId"), principal }));

  // Import onboarding: the Space's repositories to start from, and starting.
  // Both are an owner's or admin's, which reading the migration checks.
  routes.get(`${path}/import/repositories`, { auth: "human" }, async ({ c, user }) => {
    const spaceId = c.req.param("spaceId");
    await repository(c.env).get({ requestId: crypto.randomUUID(), spaceId, principal: runPrincipalOf(user) });
    return launchTargetRepos(c.env, spaceId, user.id);
  });

  routes.post(`${path}/import`, { auth: "human" }, async ({ c, user }) => {
    const spaceId = c.req.param("spaceId");
    const migration = await repository(c.env).get({
      requestId: crypto.randomUUID(),
      spaceId,
      principal: runPrincipalOf(user),
    });
    if (migration.state === "applied") {
      return c.json({ error: "This Space already runs on pages", code: "page_migration_applied" }, 409);
    }
    const input = await readJsonObject(c);
    return startPageImport(c.env, {
      spaceId,
      userId: user.id,
      repository: trimmedString(input.repository) ?? "",
    });
  });

  routes.put(`${path}/draft`, { auth: "principal" }, async ({ c, principal }) => {
    const input = await readJsonObject(c);
    return repository(c.env).submit({
      requestId: crypto.randomUUID(),
      spaceId: c.req.param("spaceId"),
      principal,
      version: Number(input.version),
      draft: input.draft,
    });
  });

  routes.patch(`${path}/draft`, { auth: "human" }, async ({ c, user }) => {
    const input = await readJsonObject(c);
    return repository(c.env).revise({
      requestId: crypto.randomUUID(),
      spaceId: c.req.param("spaceId"),
      principal: { kind: "user", id: user.id },
      version: Number(input.version),
      drop: stringList(input.drop),
      titles: titles(input.titles),
    });
  });

  routes.post(`${path}/apply`, { auth: "principal" }, async ({ c, principal }) => {
    const input = await readJsonObject(c);
    return repository(c.env).apply({
      requestId: crypto.randomUUID(),
      spaceId: c.req.param("spaceId"),
      principal,
      version: Number(input.version),
    });
  });
}
