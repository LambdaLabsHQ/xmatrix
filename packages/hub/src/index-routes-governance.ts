import { spaceGovernanceParticipationDecision } from "@xmatrix/core-mbt";
import { PostgresGovernanceRepository } from "@xmatrix/db";
import type { Hono } from "hono";
import { authHasGitHubAccount } from "./auth-authority";
import { productCommandId } from "./index-shared";
import { createPostgresAuthorityDatabase } from "./postgres-authority-fleet";
import { hubRouter, NO_STORE, readJsonObject } from "./route-helpers";
import { changeMembership } from "./spaces";
import type { Env } from "./types";

function repository(env: Env): PostgresGovernanceRepository {
  return new PostgresGovernanceRepository(createPostgresAuthorityDatabase(env, {
    applicationName: "xmatrix-governance", statementTimeoutMs: 5_000,
    transactionTimeoutMs: 10_000, lockTimeoutMs: 2_000,
  }));
}

const governanceView = (g: { openParticipation: boolean; governancePageId: string | null }) => ({
  openParticipation: g.openParticipation, governancePageId: g.governancePageId,
});

export function registerGovernanceRoutes(app: Hono<{ Bindings: Env }>): void {
  const path = "/api/spaces/:spaceId/governance";
  const r = hubRouter(app, { errors: "authority", headers: NO_STORE });

  r.get(path, { auth: "none" }, async ({ c }) =>
    governanceView(await repository(c.env).read({ requestId: crypto.randomUUID(), spaceId: c.req.param("spaceId") })));

  r.put(path, { auth: "human" }, async ({ c, user }) => {
    const input = await readJsonObject(c);
    return governanceView(await repository(c.env).update({
      requestId: crypto.randomUUID(), spaceId: c.req.param("spaceId"), userId: user.id,
      ...(typeof input.openParticipation === "boolean" ? { openParticipation: input.openParticipation } : {}),
      ...(typeof input.governancePageId === "string" || input.governancePageId === null
        ? { governancePageId: input.governancePageId as string | null } : {}),
    }));
  });

  r.post(`${path}/participation`, { auth: "human" }, async ({ c, user }) => {
    const spaceId = c.req.param("spaceId");
    const repo = repository(c.env);
    const governance = await repo.read({ requestId: crypto.randomUUID(), spaceId });
    const role = await repo.roleOf({ requestId: crypto.randomUUID(), spaceId, userId: user.id });
    const hasGitHub = role || !governance.openParticipation ? true : await authHasGitHubAccount(c.env, user.id);
    const decision = spaceGovernanceParticipationDecision({
      existingRole: role, openParticipation: governance.openParticipation, hasGitHub,
    });
    if (decision === "keep_existing_role") return { role };
    if (decision === "deny_space_not_open") {
      return c.json({ error: "This project is not open to join", code: "space_not_open" }, 403);
    }
    if (decision === "deny_github_required") {
      return c.json({ error: "Link your GitHub account in your profile to join an open project", code: "github_account_required" }, 403);
    }
    await changeMembership(c.env, {
      commandId: productCommandId(c.req.raw, "domain", `space-participate:${spaceId}:${user.id}`),
      actorUserId: governance.ownerUserId, at: new Date().toISOString(), kind: "space_member_put",
      spaceId, userId: user.id, role: "participant", email: user.email, name: user.name,
    });
    return { role: "participant" };
  });
}
