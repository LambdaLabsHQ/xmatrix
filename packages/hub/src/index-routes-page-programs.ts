import { PageControlError, PostgresPageRepository } from "@xmatrix/db";
import type { Hono } from "hono";
import { requestErrorStatus } from "./index-shared";
import { adoptPageProgramLibraries, pageProgramPreview, pageProgramStatus } from "./norn-page-programs";
import { createPostgresAuthorityDatabase } from "./postgres-authority-fleet";
import { hubRouter, NO_STORE, readJsonObject, type HubContext } from "./route-helpers";
import type { RunPrincipal } from "./run-principal";
import type { Env } from "./types";

/**
 * A page's programs are its `norn run` blocks (docs/architecture/norn-host.md).
 * Whoever can read the page reads how each one stands.
 */

/** A page request's failure as its response; a repository's typed refusal by its status and code. */
export function pageRequestFailure(error: unknown): Response {
  const { status, code, detail } = error as { status?: unknown; code?: unknown; detail?: unknown };
  if (typeof status === "number" && status >= 400 && status < 500 && typeof code === "string") {
    return Response.json({ error: (error as Error).message, code, ...(detail ? { detail } : {}) }, { status });
  }
  return Response.json({ error: (error as Error).message }, { status: requestErrorStatus(error) });
}

async function readAuthorizedPage(c: HubContext, principal: RunPrincipal) {
  const spaceId = c.req.param("spaceId")!, pageId = c.req.param("pageId")!;
  const pages = new PostgresPageRepository(createPostgresAuthorityDatabase(c.env, {
    applicationName: "xmatrix-page-automations", statementTimeoutMs: 5_000,
    transactionTimeoutMs: 10_000, lockTimeoutMs: 2_000,
  }));
  const { page } = await pages.read({ requestId: crypto.randomUUID(), spaceId, pageId, principal });
  return { spaceId, pageId, page };
}

export function registerPageProgramRoutes(app: Hono<{ Bindings: Env }>): void {
  const routes = hubRouter(app, { headers: NO_STORE, errors: (_c, error) => pageRequestFailure(error) });

  // How each `norn run` block of the page stands. Reading the page as the caller is the access check.
  routes.get("/api/spaces/:spaceId/pages/:pageId/programs", { auth: "principal" }, async ({ c, principal }) => {
    const { spaceId, pageId, page } = await readAuthorizedPage(c, principal);
    return { programs: await pageProgramStatus(c.env, { spaceId, pageId, body: page.body, principal }) };
  });

  // Read-only preview of a proposed Page edit and v1-to-v2 ledger migration readiness.
  routes.post("/api/spaces/:spaceId/pages/:pageId/programs/preview", { auth: "principal" }, async ({ c, principal }) => {
    const { spaceId, pageId, page } = await readAuthorizedPage(c, principal);
    const payload = await readJsonObject(c);
    const proposedBody = typeof payload.body === "string" ? payload.body : undefined;
    return { previews: await pageProgramPreview(c.env, { spaceId, pageId, currentBody: page.body, proposedBody, principal }) };
  });

  // Explicitly adopts updated Space libraries (`norn 1 lib`) into running programs on this Page.
  routes.post("/api/spaces/:spaceId/pages/:pageId/programs/adopt", { auth: "principal" }, async ({ c, user, principal }) => {
    const { spaceId, pageId, page } = await readAuthorizedPage(c, principal);
    if (!page.canEdit) throw new PageControlError("page_edit_forbidden", 403);
    const payload = await readJsonObject(c);
    const names = Array.isArray(payload.names)
      ? payload.names.filter((name): name is string => typeof name === "string" && name.trim().length > 0)
      : undefined;
    const userId = user.agentRun?.ownerUserId ?? user.id;
    return adoptPageProgramLibraries(c.env, { spaceId, pageId, userId, ...(names?.length ? { names } : {}) });
  });
}
