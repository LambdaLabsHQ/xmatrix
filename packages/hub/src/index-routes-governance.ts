import { spaceGovernanceParticipationDecision } from "@xmatrix/core-mbt";
import { PostgresGovernanceRepository } from "@xmatrix/db";
import type { Hono } from "hono";
import { authHasGitHubAccount } from "./auth-authority";
import { productCommandId } from "./index-shared";
import { createPostgresAuthorityDatabase } from "./postgres-authority-fleet";
import { hubRouter, NO_STORE, readJsonObject } from "./route-helpers";
import { changeMembership } from "./spaces";
import type { Env } from "./types";

/**
 * How an open project is run (docs/design/open-project-governance.md): its
 * owners open it and name its governance page; anyone with a linked GitHub
 * account joins it as a participant.
 */
function repository(env: Env): PostgresGovernanceRepository {
  return new PostgresGovernanceRepository(createPostgresAuthorityDatabase(env, {
    applicationName: "xmatrix-governance", statementTimeoutMs: 5_000,
    transactionTimeoutMs: 10_000, lockTimeoutMs: 2_000,
  }));
}

function governanceView(governance: Awaited<ReturnType<PostgresGovernanceRepository["read"]>>) {
  return { openParticipation: governance.openParticipation, governancePageId: governance.governancePageId };
}

export function registerGovernanceRoutes(app: Hono<{ Bindings: Env }>): void {
  const path = "/api/spaces/:spaceId/governance";
  const routes = hubRouter(app, { errors: "authority", headers: NO_STORE });

  // Public: an open project says so on its public pages.
  routes.get(path, { auth: "none" }, async ({ c }) =>
    governanceView(await repository(c.env).read({ requestId: crypto.randomUUID(), spaceId: c.req.param("spaceId") })));

  routes.put(path, { auth: "human" }, async ({ c, user }) => {
    const input = await readJsonObject(c);
    return governanceView(await repository(c.env).update({
      requestId: crypto.randomUUID(),
      spaceId: c.req.param("spaceId"),
      userId: user.id,
      ...(typeof input.openParticipation === "boolean" ? { openParticipation: input.openParticipation } : {}),
      ...(typeof input.governancePageId === "string" || input.governancePageId === null
        ? { governancePageId: input.governancePageId as string | null } : {}),
    }));
  });

  // Joining an open project: its owners consented by opening it, so the
  // membership is recorded as theirs to have granted.
  routes.post(`${path}/participation`, { auth: "human" }, async ({ c, user }) => {
    const spaceId = c.req.param("spaceId");
    const governance = await repository(c.env).read({ requestId: crypto.randomUUID(), spaceId });
    const role = await repository(c.env).roleOf({ requestId: crypto.randomUUID(), spaceId, userId: user.id });
    const hasGitHub = role || !governance.openParticipation ? true : await authHasGitHubAccount(c.env, user.id);
    const decision = spaceGovernanceParticipationDecision({
      existingRole: role,
      openParticipation: governance.openParticipation,
      hasGitHub,
    });
    if (decision === "keep_existing_role") return { role };
    if (decision === "deny_space_not_open") {
      return c.json({ error: "This project is not open to join", code: "space_not_open" }, 403);
    }
    if (decision === "deny_github_required") {
      return c.json({
        error: "Link your GitHub account in your profile to join an open project",
        code: "github_account_required",
      }, 403);
    }
    await changeMembership(c.env, {
      commandId: productCommandId(c.req.raw, "domain", `space-participate:${spaceId}:${user.id}`),
      actorUserId: governance.ownerUserId, at: new Date().toISOString(), kind: "space_member_put",
      spaceId, userId: user.id, role: "participant", email: user.email, name: user.name,
    });
    return { role: "participant" };
  });
}
