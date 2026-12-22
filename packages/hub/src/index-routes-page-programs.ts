import { PageControlError, PostgresPageRepository } from "@xmatrix/db";
import type { Hono } from "hono";
import { requestErrorStatus } from "./index-shared";
import { adoptPageProgramLibraries, pageProgramPreview, pageProgramStatus } from "./norn-page-programs";
import { createPostgresAuthorityDatabase } from "./postgres-authority-fleet";
import { hubRouter, NO_STORE, ownerUserIdOf, readJsonObject, stringList, type HubContext } from "./route-helpers";
import type { RunPrincipal } from "./run-principal";
import type { Env } from "./types";

export function pageRequestFailure(error: unknown): Response {
  const { status, code, detail } = error as { status?: unknown; code?: unknown; detail?: unknown };
  if (typeof status === "number" && status >= 400 && status < 500 && typeof code === "string") {
    return Response.json({ error: (error as Error).message, code, ...(detail ? { detail } : {}) }, { status });
  }
  return Response.json({ error: (error as Error).message }, { status: requestErrorStatus(error) });
}

async function readAuthorizedPage(c: HubContext, principal: RunPrincipal) {
  const spaceId = c.req.param("spaceId")!;
  const pageId = c.req.param("pageId")!;
  const pages = new PostgresPageRepository(createPostgresAuthorityDatabase(c.env, {
    applicationName: "xmatrix-page-automations", statementTimeoutMs: 5_000,
    transactionTimeoutMs: 10_000, lockTimeoutMs: 2_000,
  }));
  const { page } = await pages.read({ requestId: crypto.randomUUID(), spaceId, pageId, principal });
  return { spaceId, pageId, page };
}

export function registerPageProgramRoutes(app: Hono<{ Bindings: Env }>): void {
  const base = "/api/spaces/:spaceId/pages/:pageId/programs";
  const r = hubRouter(app, { headers: NO_STORE, errors: (_c, error) => pageRequestFailure(error) });

  r.get(base, { auth: "principal" }, async ({ c, principal }) => {
    const { spaceId, pageId, page } = await readAuthorizedPage(c, principal);
    return { programs: await pageProgramStatus(c.env, { spaceId, pageId, body: page.body, principal }) };
  });

  r.post(`${base}/preview`, { auth: "principal" }, async ({ c, principal }) => {
    const { spaceId, pageId, page } = await readAuthorizedPage(c, principal);
    const payload = await readJsonObject(c);
    const proposedBody = typeof payload.body === "string" ? payload.body : undefined;
    return { previews: await pageProgramPreview(c.env, { spaceId, pageId, currentBody: page.body, proposedBody, principal }) };
  });

  r.post(`${base}/adopt`, { auth: "principal" }, async ({ c, user, principal }) => {
    const { spaceId, pageId, page } = await readAuthorizedPage(c, principal);
    if (!page.canEdit) throw new PageControlError("page_edit_forbidden", 403);
    const names = stringList((await readJsonObject(c)).names).filter((name) => name.trim().length > 0);
    return adoptPageProgramLibraries(c.env, {
      spaceId, pageId, userId: ownerUserIdOf(user), ...(names.length ? { names } : {}),
    });
  });
}
