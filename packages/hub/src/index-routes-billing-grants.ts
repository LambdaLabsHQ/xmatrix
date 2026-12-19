/** Operators issue account-bound codes. Only a signed-in human can redeem one. */
import { grantCodeDigest, grantCodeEmail, newGrantCode } from "./billing-grant-code";
import { appOrigin } from "./deployment-origins";
import { sendEmail } from "./email-delivery";
import type { Hono } from "hono";
import { BillingControlError, BILLING_GRANT_DAILY_LIMIT, BILLING_GRANT_DAYS, PostgresBillingGrantRepository, PostgresBillingRepository } from "@xmatrix/db";
import { ADMIN_BILLING_GRANTS_HUB_ROUTE, type AdminAuditAction } from "@xmatrix/protocol";

import { bearerMatchesSecret } from "./admin-operator-token";
import { recordAdminAudit } from "./admin-audit";
import { authDirectoryEmails, authDirectoryUserIdBy } from "./auth-authority";
import { internalAddress, listedInternalAddresses } from "./internal-accounts";
import { platformAdminForRequest } from "./index-routes-admin";
import { PermissionFailure, jsonErrors, readBoundedRequestBody, requireAuth, requireLiveAgentRun } from "./index-shared";
import { createPostgresAuthorityDatabase } from "./postgres-authority-fleet";
import { POSTGRES_AUTHORITY_TIMEOUTS, controlErrorResponse, postgresAuthorityShardId } from "./postgres-authority-http";
import { readPostgresAdminUserDetail } from "./postgres-admin-user-detail";
import type { Env } from "./types";

export const BILLING_GRANT_CANDIDATE_ROUTE = "/api/admin/billing-grants/candidate";
/** The audit actor recorded when the grant credential, not a person, makes the call. */
export const BILLING_GRANT_TOKEN_ACTOR = "operator-token:billing-grant";
const MAX_GRANT_REQUEST_BYTES = 4_096;
const PRIVATE = { "cache-control": "private, no-store" };

export async function grantRecipient(env: Env, userId: string): Promise<string> {
  const email = (await authDirectoryEmails(env, [userId])).get(userId);
  if (!email) throw new BillingControlError("billing_grant_user_not_found", 404, "No registered email for this account");
  if (internalAddress(env, email, await listedInternalAddresses(env))) throw new BillingControlError(
    "billing_grant_internal_account", 409, "Operator and QA accounts cannot receive complimentary Pro");
  return email;
}

export function grantRepositories(env: Env) {
  const database = createPostgresAuthorityDatabase(env, {
    applicationName: "xmatrix-hub-billing-grants", ...POSTGRES_AUTHORITY_TIMEOUTS,
  });
  const billing = new PostgresBillingRepository(database, postgresAuthorityShardId(env, "billing"));
  return { grants: new PostgresBillingGrantRepository(database, billing), billing };
}

/** The grant credential, or a signed-in platform operator; recorded before anything is read or given. */
export async function grantOperator(
  request: Request, env: Env, action: AdminAuditAction, target: { kind: string; id: string }, humanOnly = false,
): Promise<string> {
  let actor: { actorUserId: string; actorEmail?: string };
  if (!humanOnly && await bearerMatchesSecret(request, env.BILLING_GRANT_OPERATOR_TOKEN)) {
    actor = { actorUserId: BILLING_GRANT_TOKEN_ACTOR };
  } else {
    const user = await requireAuth(request, env);
    if (user.agentRun) {
      if (humanOnly) throw new PermissionFailure("Only a human platform admin can view a code");
      // The one place an Agent Run acts on operator authority: a live Run whose
      // owner is a platform operator may judge feedback and grant, so the
      // operator is not asked to hand it a credential. The ledger's caps bind
      // it exactly as they bind the operator.
      const run = await requireLiveAgentRun(env, user);
      const owner = run.ownerUserId;
      const ownerEmail = (await authDirectoryEmails(env, [owner]).catch(() => new Map<string, string>())).get(owner);
      if (!(await platformAdminForRequest({ id: owner, email: ownerEmail ?? "" }, env))) {
        throw new PermissionFailure("Only an Agent Run owned by a platform admin can issue Pro codes");
      }
      actor = { actorUserId: `agent-run:${run.runId}`, ...(ownerEmail ? { actorEmail: ownerEmail } : {}) };
    } else {
      if (!(await platformAdminForRequest(user, env))) throw new PermissionFailure("Platform admin permission is required");
      actor = { actorUserId: user.id, ...(user.email ? { actorEmail: user.email } : {}) };
    }
  }
  await recordAdminAudit(env, { ...actor, action, targetKind: target.kind, targetId: target.id.slice(0, 300) });
  return actor.actorEmail ? `${actor.actorUserId} <${actor.actorEmail}>` : actor.actorUserId;
}

export function registerIndexRoutesBillingGrants(app: Hono<{ Bindings: Env }>): void {
  /* Who a piece of feedback belongs to, by email or xMatrix handle: their user id, the Spaces they own with
     plan and activity, and any grant they already received. */
  app.get(BILLING_GRANT_CANDIDATE_ROUTE, (c) => jsonErrors(c, async () => {
    const email = c.req.query("email")?.trim() ?? "";
    const handle = c.req.query("handle")?.trim() ?? "";
    const userIdQuery = c.req.query("userId")?.trim() ?? "";
    if ((!email && !handle && !userIdQuery) || email.length > 320 || handle.length > 320 || userIdQuery.length > 300) {
      return c.json({ error: "Pass email, handle or userId", code: "invalid_billing_grant" }, 400, PRIVATE);
    }
    await grantOperator(c.req.raw, c.env, "billing-grant.read", userIdQuery ? { kind: "user", id: userIdQuery }
      : email ? { kind: "email", id: email } : { kind: "handle", id: handle });
    const userId = userIdQuery ||
      await authDirectoryUserIdBy(c.env, email ? "email" : "handle", email || handle);
    if (!userId) return c.json({ error: "No registered user", code: "billing_grant_user_not_found" }, 404, PRIVATE);
    const now = new Date().toISOString();
    const [detail, grant, emails] = await Promise.all([
      readPostgresAdminUserDetail(c.env, userId, now),
      grantRepositories(c.env).grants.read(crypto.randomUUID(), userId),
      authDirectoryEmails(c.env, [userId]).catch(() => new Map<string, string>()),
    ]);
    return c.json({
      userId,
      internal: internalAddress(c.env, emails.get(userId) ?? email, await listedInternalAddresses(c.env)),
      email: emails.get(userId) ?? (email || undefined),
      grant,
      rules: { days: BILLING_GRANT_DAYS, perPerson: 1, perUtcDay: BILLING_GRANT_DAILY_LIMIT },
      ownedSpaces: detail.spaces.filter((space) => space.role === "owner").map((space) => ({
        spaceId: space.spaceId, name: space.name, members: space.members, messages: space.messages,
        ...(space.billing ? { billing: space.billing } : {}),
      })),
    }, 200, PRIVATE);
  }));

  // No legacy Space-targeted request may silently turn into outbound mail.
  app.post(ADMIN_BILLING_GRANTS_HUB_ROUTE, (c) => jsonErrors(c, async () => {
    const buffer = await readBoundedRequestBody(c.req.raw, MAX_GRANT_REQUEST_BYTES);
    const invalid = () => c.json({ error: "Use billing grant issue with a recipient and reference, without a Space.",
      code: "invalid_billing_grant" }, 400, PRIVATE);
    if (!buffer) return invalid();
    let body: Record<string, unknown>;
    try {
      const parsed: unknown = JSON.parse(new TextDecoder().decode(buffer));
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return invalid();
      body = parsed as Record<string, unknown>;
    } catch { return invalid(); }
    const target = typeof body.userId === "string" ? body.userId.trim() : "";
    const address = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    const manual = body.delivery === "manual";
    if (Boolean(target) === Boolean(address) || target.length > 300 || address.length > 320 || "spaceId" in body ||
        (!manual && body.delivery !== "email") ||
        (body.resend !== undefined && typeof body.resend !== "boolean")) return invalid();
    const actor = await grantOperator(c.req.raw, c.env, "billing-grant.issue",
      { kind: manual ? "pro-code-manual" : "pro-code-email", id: target || "by-email" }, manual);
    try {
      const userId = target || await authDirectoryUserIdBy(c.env, "email", address);
      if (!userId) return c.json({ error: "No registered account", code: "billing_grant_user_not_found" }, 404, PRIVATE);
      const email = await grantRecipient(c.env, userId);
      if (address && email.toLowerCase() !== address) return invalid();
      const code = newGrantCode();
      const digest = await grantCodeDigest(code);
      const { grants } = grantRepositories(c.env);
      const requestId = crypto.randomUUID();
      const { grant, send } = await grants.issue({
        requestId, userId, reference: body.reference, reason: body.reason, actor, digest, resend: body.resend === true,
      });
      if (!send) return c.json({ grant, replayed: true }, 200, PRIVATE);
      if (manual) return c.json({ grant, replayed: false, code }, 201, PRIVATE);
      try {
        await sendEmail(c.env, email, grantCodeEmail(code, appOrigin(c.env)));
      } catch {
        return c.json({ code: "billing_code_email_failed",
          error: "Delivery unconfirmed. Wait one minute and issue again with --resend." }, 503, PRIVATE);
      }
      const sent = await grants.markSent(requestId, grant.grantId, digest);
      return c.json({ grant: sent, replayed: false }, 201, PRIVATE);
    } catch (error) {
      return controlErrorResponse(error);
    }
  }));
}
