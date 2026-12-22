import { SpaceControlError } from "@xmatrix/db";
import type { AppConnectorCompletionDynamicSource, UpsertAppConnectorConnectionRequest } from "@xmatrix/protocol";
import type { Context, Hono } from "hono";
import { checkAppConnection } from "./app-connection-check";
import {
  buildGitHubAppInstallUrl,
  describeGitHubInstallation,
  githubConnectionInstallationIds,
  resolveAppConnectorCompletionOptions,
  type AppConnectorConnectionView,
} from "./app-connectors";
import {
  CONNECTED_APPS_NEED_MEMBER,
  DEFAULT_RECENT_APP_EXECUTIONS,
  MAX_RECENT_APP_EXECUTIONS,
  appCommand,
  connectionUseRefused,
  findAppConnection,
  listAppConnections,
  recentAppExecutions,
  recordGitHubInstallationLinks,
  upsertAppConnection,
} from "./apps";
import type { AuthUser } from "./auth";
import { startChannelAbout, type ChannelAboutStart } from "./channel-about";
import { connectorCredentialRepository } from "./connectors/credentials";
import { GITHUB_SIGNATURE, deliveryProven } from "./connectors/delivery-proof";
import { forgetConnectionGrant } from "./connectors/forget-grant";
import { grantFieldsForgottenOnDisconnect } from "./connectors/oauth";
import { armAppResultRetention } from "./connectors/result-retention";
import { appOrigin } from "./deployment-origins";
import { githubCatalogChanged } from "./github-catalog-events";
import { githubConnectAuthorizeUrl, githubConnectReturnUrl, githubGrant, githubGrantInstallationIds } from "./github-connect-authorization";
import { onPullRequestNamingBlocks } from "./github-pull-request-blocks";
import {
  MAX_INVITE_EMAILS_PER_REQUEST,
  jsonErrors,
  normalizeInviteEmails,
  productCommandId,
  requireAdmin,
  requireAuth,
  requireHumanAuth,
  sendSpaceInviteEmails,
  signGitHubAppState,
  spaceResponse,
  verifyGitHubAppState,
  type AdminInviteEmailRequest,
  type InviteEmailRequest,
} from "./index-shared";
import { githubEventArrived } from "./outside-events";
import { dispatchProductGitHubWebhook } from "./product-github-webhook-authority-adapter";
import { deploymentPinnedSpace, finishScheduledSpaceDeletion } from "./space-deletion-effects";
import { changeMembership, createSpaceInvite, deleteSpace, getChannel, listSpaceDeletions, restoreSpace } from "./spaces";
import type { Env } from "./types";

type MgmtContext = Context<{ Bindings: Env }>;
const PRIVATE_NO_STORE = { "cache-control": "private, no-store" };
const err = (c: MgmtContext, error: string, status: 400 | 401 | 403 | 404 | 409 | 500 | 503 = 400, code?: string) =>
  c.json({ error, ...(code ? { code } : {}) }, status);
const findGithubConnection = (env: Env, spaceId: string, actorUserId: string) =>
  findAppConnection(env, { spaceId, providerId: "github", actorUserId });

const ABOUT_NOT_STARTED: Record<Extract<ChannelAboutStart, { started: false }>["reason"], string> = {
  named: "This conversation already has a name",
  empty: "This conversation has nothing to summarize yet",
  no_machine: "No Agent's Machine in this Space can write the About now",
  in_flight: "The About of this conversation is already being written",
  current: "The About of this conversation is already up to date",
};

function stripGitHubInstallationMetadata(metadata: Record<string, unknown> | undefined): Record<string, unknown> {
  const { installationId: _installationId, installationIds: _installationIds, ...kept } = metadata ?? {};
  return kept;
}

function inviteEmailTargets(body: InviteEmailRequest): { emails: string[]; role: string } | { error: string } {
  const emails = normalizeInviteEmails(body.emails);
  if (emails.length === 0) return { error: "At least one valid email is required" };
  if (emails.length > MAX_INVITE_EMAILS_PER_REQUEST) {
    return { error: `At most ${MAX_INVITE_EMAILS_PER_REQUEST} invite emails can be sent per request` };
  }
  const role = body.role && ["admin", "member", "viewer"].includes(body.role) ? body.role : "member";
  return { emails, role };
}

function inviteRole(value: unknown): "admin" | "member" | "viewer" {
  const role = value === undefined ? "member" : value;
  if (role !== "admin" && role !== "member" && role !== "viewer") {
    throw new SpaceControlError("invalid_invite_role", 400, "invite role is invalid");
  }
  return role;
}

async function createAndEmailInvite(
  c: MgmtContext,
  input: { spaceId: string; actorUserId: string; admin: boolean; body: InviteEmailRequest },
): Promise<Response> {
  const targets = inviteEmailTargets(input.body);
  if ("error" in targets) return c.json({ error: targets.error }, 400);
  const created = await createSpaceInvite(c.env, {
    commandId: productCommandId(c.req.raw, "create-space-invite"),
    spaceId: input.spaceId, actorUserId: input.actorUserId, role: inviteRole(targets.role),
    admin: input.admin, maxUses: 1, requiresApproval: false,
  });
  if (!created.invite) return c.json({ error: "Failed to create invite" }, 500);
  const invite = created.invite as { token: string; spaceName: string; role: string };
  const inviteUrl = `${appOrigin(c.env)}/spaces/invite/${encodeURIComponent(invite.token)}`;
  const result = await sendSpaceInviteEmails(c.env, targets.emails, {
    inviteUrl, spaceName: invite.spaceName, role: invite.role, workspaceName: input.body.workspaceName,
    channelCount: input.body.channelCount, messageCount: input.body.messageCount, historyMode: input.body.historyMode,
  });
  return c.json({ invite: { ...invite, url: inviteUrl }, sent: result.sent, failed: result.failed });
}

export function registerIndexRoutesAuthSpaceManagement(app: Hono<{ Bindings: Env }>): void {
  const authed = (
    method: "get" | "post" | "patch" | "delete",
    path: string,
    handler: (c: MgmtContext, authUser: AuthUser) => Promise<Response>,
    humanOnly = false,
  ) => app[method](path, (c) => jsonErrors(c, async () => {
    const raw = await requireAuth(c.req.raw, c.env);
    return handler(c, humanOnly ? requireHumanAuth(raw) : raw);
  }));

  authed("post", "/api/spaces/:spaceId/channel-about", async (c, authUser) => {
    const spaceId = c.req.param("spaceId")!;
    const body = (await c.req.json().catch(() => ({}))) as { channelId?: unknown };
    const channelId = typeof body.channelId === "string" && body.channelId.trim().length > 0 && body.channelId.trim().length <= 180
      ? body.channelId.trim() : undefined;
    if (!spaceId || !channelId) return err(c, "Channel About requires valid Space and Channel ids");
    await getChannel(c.env, { channelId, spaceId, principal: { kind: "user", id: authUser.id } });
    const result = await startChannelAbout(c.env, { channelId, spaceId, forceName: true });
    if (!result.started) return err(c, ABOUT_NOT_STARTED[result.reason], 409, "channel_about_not_started");
    return c.json({ accepted: true });
  });

  authed("delete", "/api/spaces/:spaceId", async (c, authUser) => {
    const spaceId = c.req.param("spaceId")!;
    if (deploymentPinnedSpace(c.env, spaceId)) {
      return err(c, "This Space is pinned by the deployment and cannot be deleted", 403, "space_pinned");
    }
    const result = await deleteSpace(c.env, {
      commandId: productCommandId(c.req.raw, "domain"), actorUserId: authUser.id, at: new Date().toISOString(), spaceId,
    });
    const deletion = await finishScheduledSpaceDeletion({
      env: c.env, spaceId, actorUserId: authUser.id, result, waitUntil: (work) => c.executionCtx.waitUntil(work),
    });
    return c.json({ ok: true, deletion });
  }, true);

  authed("post", "/api/spaces/:spaceId/restore", async (c, authUser) => {
    const spaceId = c.req.param("spaceId")!;
    await restoreSpace(c.env, {
      commandId: productCommandId(c.req.raw, "domain"), actorUserId: authUser.id, at: new Date().toISOString(), spaceId,
    });
    return c.json({ ok: true, spaceId });
  }, true);

  authed("get", "/api/space-deletions", async (c, authUser) =>
    c.json({ deletions: await listSpaceDeletions(c.env, authUser.id) }, 200, PRIVATE_NO_STORE),
  true);

  authed("get", "/api/spaces/:spaceId/app-connections", async (c, authUser) => {
    const channelId = c.req.query("channelId")?.trim();
    return c.json({
      connections: await listAppConnections(c.env, {
        spaceId: c.req.param("spaceId")!, actorUserId: authUser.id, ...(channelId ? { channelId } : {}),
      }),
    });
  });

  authed("get", "/api/spaces/:spaceId/app-connections/:providerId/completion", async (c, authUser) => {
    const source = c.req.query("source")?.trim() as AppConnectorCompletionDynamicSource | undefined;
    if (source !== "github-organizations" && source !== "github-repositories") {
      return err(c, "Unsupported connector completion source");
    }
    const providerId = c.req.param("providerId")!.trim().toLowerCase();
    const listed = await listAppConnections(c.env, { spaceId: c.req.param("spaceId")!, actorUserId: authUser.id, use: true })
      .catch((error: unknown) => { if (connectionUseRefused(error)) return undefined; throw error; });
    if (!listed) return err(c, CONNECTED_APPS_NEED_MEMBER, 403);
    const connection = (listed as unknown as AppConnectorConnectionView[]).find((candidate) => candidate.providerId === providerId);
    if (!connection) return err(c, "App connection not found", 404);
    try {
      const options = await resolveAppConnectorCompletionOptions(c.env, connection, source, c.req.query("parent")?.trim());
      return c.json({ source, options });
    } catch (error) {
      return err(c, error instanceof Error ? error.message : "Connector completion failed", 409);
    }
  });

  authed("get", "/api/spaces/:spaceId/app-executions", async (c, authUser) => {
    const rawLimit = c.req.query("limit");
    let limit = DEFAULT_RECENT_APP_EXECUTIONS;
    if (rawLimit !== undefined && rawLimit !== "") {
      const parsed = /^\d+$/u.test(rawLimit) ? Number.parseInt(rawLimit, 10) : NaN;
      if (!Number.isSafeInteger(parsed) || parsed < 1) return err(c, "limit must be a positive integer");
      limit = Math.min(parsed, MAX_RECENT_APP_EXECUTIONS);
    }
    return c.json({ executions: await recentAppExecutions(c.env, { spaceId: c.req.param("spaceId")!, actorUserId: authUser.id, limit }) });
  });

  authed("get", "/api/apps/github/install", async (c, authUser) => {
    const spaceId = c.req.query("spaceId")?.trim();
    const modeQuery = c.req.query("mode")?.trim();
    let installationId = c.req.query("installationId")?.trim() || undefined;
    if (!spaceId) return err(c, "spaceId is required");
    const missing = (["GITHUB_APP_ID", "GITHUB_APP_CLIENT_ID", "GITHUB_APP_CLIENT_SECRET", "GITHUB_APP_PRIVATE_KEY", "GITHUB_APP_SLUG"] as const)
      .filter((key) => !c.env[key]?.trim());
    if (missing.length > 0) return err(c, `GitHub App is not configured: ${missing.join(", ")} unset`, 503);
    await connectorCredentialRepository(c.env).authorizeAdmin({ requestId: crypto.randomUUID(), spaceId, actorUserId: authUser.id });

    let mode: "add" | "manage" | "install" | "account" =
      modeQuery === "add" || modeQuery === "manage" || modeQuery === "install" || modeQuery === "account" ? modeQuery : "install";
    const listedConnections = await listAppConnections(c.env, { spaceId, actorUserId: authUser.id }).catch(() => null);
    if (listedConnections) {
      const githubConnection = (listedConnections as Array<{ providerId?: string; status?: string; metadata?: Record<string, unknown> }>)
        .find((connection) => connection.providerId === "github");
      const retainedIds = githubConnection && githubConnection.status !== "disconnected"
        ? githubConnectionInstallationIds(githubConnection) : [];
      if (!modeQuery) mode = retainedIds.length > 0 ? "manage" : "install";
      if (mode === "manage") {
        if (installationId && !retainedIds.includes(installationId)) return err(c, "installationId is not linked to this space");
        if (!installationId) installationId = retainedIds[0];
      } else {
        installationId = undefined;
      }
    } else if (mode === "manage" && !installationId) {
      return err(c, "No GitHub installation is available to manage", 409);
    }
    if (mode === "install" || mode === "add") {
      return c.json({ url: await githubConnectAuthorizeUrl(c.env, { spaceId, userId: authUser.id }), mode });
    }
    const state = await signGitHubAppState(
      { spaceId, userId: authUser.id, nonce: crypto.randomUUID(), expiresAt: Date.now() + 10 * 60_000 },
      c.env.GITHUB_APP_CLIENT_SECRET!.trim(),
    );
    const install = await buildGitHubAppInstallUrl(c.env, {
      appSlug: c.env.GITHUB_APP_SLUG!.trim(), state, mode: mode === "account" ? "add" : mode, installationId,
    });
    return c.json({ url: install.url, mode });
  }, true);

  app.get("/api/apps/github/setup", async (c) => {
    const clientSecret = c.env.GITHUB_APP_CLIENT_SECRET?.trim();
    if (!clientSecret) return err(c, "GitHub App callback is not configured", 503);
    try {
      const payload = await verifyGitHubAppState(c.req.query("state") || "", clientSecret);
      const spaceId = typeof payload?.spaceId === "string" ? payload.spaceId : "";
      const userId = typeof payload?.userId === "string" ? payload.userId : "";
      if (!spaceId || !userId || (payload && "purpose" in payload)) {
        return c.redirect(githubConnectReturnUrl(c.env, "failed"), 302);
      }
      const setupAction = c.req.query("setup_action") || "";
      const installationId = c.req.query("installation_id") || "";
      const appsRedirect = (status: "failed" | "cancelled" | "pending") => githubConnectReturnUrl(c.env, status, { spaceId });
      if (setupAction === "request") return c.redirect(appsRedirect("pending"), 302);
      if (setupAction !== "install" && setupAction !== "update") return c.redirect(appsRedirect("cancelled"), 302);
      if (!installationId) return c.redirect(appsRedirect("failed"), 302);
      return c.redirect(await githubConnectAuthorizeUrl(c.env, { spaceId, userId, installation: { id: installationId, setupAction } }), 302);
    } catch {
      return c.redirect(githubConnectReturnUrl(c.env, "failed"), 302);
    }
  });

  app.post("/api/apps/github/webhook", async (c) => {
    const secret = c.env.GITHUB_WEBHOOK_SECRET?.trim();
    if (!secret) return err(c, "GitHub webhook is not configured", 503);
    const body = await c.req.text();
    if (!await deliveryProven(GITHUB_SIGNATURE, c.req.raw.headers, body, secret)) {
      return err(c, "Invalid GitHub webhook signature", 401);
    }
    const event = c.req.header("x-github-event") || "unknown";
    const delivery = c.req.header("x-github-delivery") || crypto.randomUUID();
    let payload: unknown;
    try { payload = JSON.parse(body || "{}"); }
    catch { return err(c, "Invalid GitHub webhook JSON"); }
    if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
      return err(c, "Invalid GitHub webhook payload");
    }
    const record = payload as Record<string, unknown>;
    await githubCatalogChanged(c.env, event, record);
    if (event === "pull_request") {
      await onPullRequestNamingBlocks(c.env, record).catch((error: unknown) => console.error("pull request block handling failed", error));
    }
    await githubEventArrived(c.env, event, record).catch((error: unknown) => console.error("GitHub event did not reach its programs", error));
    return c.json(await dispatchProductGitHubWebhook({ env: c.env, event, delivery, payload: record }));
  });

  authed("patch", "/api/spaces/:spaceId/app-connections/:providerId", async (c, authUser) => {
    const spaceId = c.req.param("spaceId")!;
    const rawProviderId = c.req.param("providerId")!;
    const providerId = rawProviderId.trim().toLowerCase();
    const body = (await c.req.json().catch(() => ({}))) as UpsertAppConnectorConnectionRequest;
    if (body && typeof body === "object" && "metadataAppend" in body) return err(c, "metadataAppend is not accepted here");
    if (providerId !== "github" && body.status !== "disconnected" && body.status !== "error") {
      return err(c, "Save the app's credentials and check it to connect");
    }
    if (providerId === "github" && (body.status === "disconnected" || body.metadata !== undefined)) {
      const stored = await findGithubConnection(c.env, spaceId, authUser.id);
      if (body.status === "disconnected") {
        body.metadata = stripGitHubInstallationMetadata(stored?.metadata as Record<string, unknown> | undefined);
      } else {
        const storedIds = new Set(stored ? githubConnectionInstallationIds(stored) : []);
        const sentIds = new Set(githubConnectionInstallationIds({ metadata: body.metadata as Record<string, unknown> }));
        if (sentIds.size !== storedIds.size || [...sentIds].some((id) => !storedIds.has(id))) {
          return err(c, "GitHub installations are linked only by installing the GitHub App");
        }
      }
    }
    if (body.status === "disconnected" && grantFieldsForgottenOnDisconnect(providerId)
        && await findAppConnection(c.env, { spaceId, providerId, actorUserId: authUser.id })) {
      await forgetConnectionGrant(c.env, { spaceId, providerId, actorUserId: authUser.id });
    }
    const saved = await upsertAppConnection(c.env, {
      commandId: productCommandId(c.req.raw, "upsert-app-connection"), spaceId, providerId: rawProviderId,
      actorUserId: authUser.id, body: body as unknown as Record<string, unknown>,
    });
    if (body.status === "disconnected") await armAppResultRetention(c.env, spaceId, providerId);
    return c.json(saved);
  });

  authed("get", "/api/spaces/:spaceId/app-connections/github/installations", async (c, authUser) => {
    const spaceId = c.req.param("spaceId")!;
    const stored = await findGithubConnection(c.env, spaceId, authUser.id);
    const linkedIds = stored && stored.status !== "disconnected" ? githubConnectionInstallationIds(stored) : [];
    const describe = (installationId: string) => describeGitHubInstallation(c.env, installationId).catch(() => undefined);
    const confirmed = new Set((stored?.githubLinks ?? []).map((link) => link.installationId));
    const linked = await Promise.all(linkedIds.map(async (installationId) => ({
      ...(await describe(installationId) ?? { installationId, login: `Installation ${installationId}`, type: "Unavailable" }),
      confirmed: confirmed.has(installationId),
    })));
    const granted = await githubGrantInstallationIds(c.env, c.req.query("grant")?.trim(), { spaceId, userId: authUser.id });
    const available = (await Promise.all((granted ?? []).filter((id) => !linkedIds.includes(id)).map(describe)))
      .filter((account) => account !== undefined);
    return c.json({ linked, available, authorized: granted !== undefined }, 200, PRIVATE_NO_STORE);
  });

  authed("post", "/api/spaces/:spaceId/app-connections/github/installations", async (c, authUser) => {
    const spaceId = c.req.param("spaceId")!;
    const body = (await c.req.json().catch(() => ({}))) as { installationId?: unknown; grant?: unknown };
    const installationId = typeof body.installationId === "string" ? body.installationId.trim() : "";
    if (!/^[1-9][0-9]{0,19}$/u.test(installationId)) return err(c, "installationId is invalid");
    const granted = await githubGrant(c.env, typeof body.grant === "string" ? body.grant.trim() : undefined, { spaceId, userId: authUser.id });
    if (!granted) return err(c, "Connect GitHub again to choose accounts", 409);
    if (!granted.installationIds.includes(installationId)) {
      return err(c, "Only its own account, or an owner of its organization, links this installation", 403);
    }
    if (!await linkGitHubInstallation(c.env, spaceId, authUser.id, installationId, granted.githubUserId)) {
      return err(c, "GitHub installation could not be linked", 409);
    }
    return c.json({ connection: await findGithubConnection(c.env, spaceId, authUser.id) });
  });

  authed("delete", "/api/spaces/:spaceId/app-connections/github/installations/:installationId", async (c, authUser) => {
    const spaceId = c.req.param("spaceId")!;
    const installationId = c.req.param("installationId")!.trim();
    const stored = await findGithubConnection(c.env, spaceId, authUser.id);
    const linkedIds = stored ? githubConnectionInstallationIds(stored) : [];
    if (!stored || !linkedIds.includes(installationId)) return err(c, "installationId is not linked to this space", 404);
    const remaining = linkedIds.filter((id) => id !== installationId);
    const kept = stripGitHubInstallationMetadata(stored.metadata as Record<string, unknown> | undefined);
    return c.json(await upsertAppConnection(c.env, {
      commandId: productCommandId(c.req.raw, "unlink-github-installation"), spaceId, providerId: "github", actorUserId: authUser.id,
      body: {
        providerId: "github",
        metadata: remaining.length > 0 ? { ...kept, installationIds: remaining } : kept,
        ...(remaining.length > 0 ? {} : { status: "disconnected" }),
      },
    }));
  });

  authed("post", "/api/spaces/:spaceId/app-connections/:providerId/check", async (c, authUser) =>
    c.json(await checkAppConnection(c.env, {
      spaceId: c.req.param("spaceId")!, providerId: c.req.param("providerId")!, userId: authUser.id,
      commandId: productCommandId(c.req.raw, "finalize-app-connection-check"),
    })),
  );

  authed("delete", "/api/spaces/:spaceId/app-connections/:providerId", async (c, authUser) =>
    c.json(await appCommand(c.env, "delete", {
      commandId: productCommandId(c.req.raw, "delete-app-connection"), spaceId: c.req.param("spaceId")!,
      providerId: c.req.param("providerId")!, principal: { kind: "user", id: authUser.id },
    })),
  );

  authed("post", "/api/spaces/:spaceId/members", async (c, authUser) => {
    const spaceId = c.req.param("spaceId")!;
    const body = (await c.req.json().catch(() => ({}))) as { userId?: unknown; role?: unknown; email?: unknown; name?: unknown; avatarUrl?: unknown };
    if (typeof body.userId !== "string" || !body.userId.trim()) return err(c, "userId is required");
    const role = body.role ?? "member";
    if (role !== "admin" && role !== "member" && role !== "viewer" && role !== "participant") {
      return err(c, "role is invalid", 400, "invalid_command");
    }
    await changeMembership(c.env, {
      commandId: productCommandId(c.req.raw, "domain", `space-member-put:${spaceId}:${body.userId}`),
      actorUserId: authUser.id, at: new Date().toISOString(), kind: "space_member_put", spaceId, userId: body.userId.trim(), role,
      ...(typeof body.email === "string" ? { email: body.email } : {}),
      ...(typeof body.name === "string" ? { name: body.name } : {}),
      ...(typeof body.avatarUrl === "string" ? { avatarUrl: body.avatarUrl } : {}),
    });
    return spaceResponse(c, spaceId, authUser.id);
  });

  authed("delete", "/api/spaces/:spaceId/members/:userId", async (c, authUser) => {
    const spaceId = c.req.param("spaceId")!;
    const userId = c.req.param("userId")!;
    await changeMembership(c.env, {
      commandId: productCommandId(c.req.raw, "domain", `space-member-remove:${spaceId}:${userId}`),
      actorUserId: authUser.id, at: new Date().toISOString(), kind: "space_member_remove", spaceId, userId,
    });
    return spaceResponse(c, spaceId, authUser.id);
  });

  authed("post", "/api/spaces/:spaceId/invites", async (c, authUser) => {
    const body = (await c.req.json().catch(() => ({}))) as Record<string, unknown>;
    return c.json(await createSpaceInvite(c.env, {
      commandId: productCommandId(c.req.raw, "create-space-invite"),
      spaceId: c.req.param("spaceId")!, actorUserId: authUser.id, role: inviteRole(body.role), admin: false,
      ...(body.expiresInHours === undefined ? {} : { expiresInHours: Number(body.expiresInHours) }),
      maxUses: body.maxUses === undefined || body.maxUses === null ? 1 : body.maxUses === "unlimited" ? null : Number(body.maxUses),
      requiresApproval: body.requiresApproval === true,
    }));
  });

  authed("post", "/api/spaces/:spaceId/invite-emails", async (c, authUser) =>
    createAndEmailInvite(c, {
      spaceId: c.req.param("spaceId")!, actorUserId: authUser.id, admin: false,
      body: (await c.req.json().catch(() => ({}))) as InviteEmailRequest,
    }),
  );

  app.post("/api/admin/space-invite-emails", (c) => jsonErrors(c, async () => {
    requireAdmin(c.req.raw, c.env);
    const body = (await c.req.json().catch(() => ({}))) as AdminInviteEmailRequest;
    const targets = inviteEmailTargets(body);
    if ("error" in targets) return c.json({ error: targets.error }, 400);
    if (!body.spaceId) return c.json({ error: "spaceId is required after Relay authority activation" }, 400);
    return createAndEmailInvite(c, { spaceId: body.spaceId, actorUserId: `admin:${body.spaceId}`, admin: true, body });
  }));
}

export async function linkGitHubInstallation(
  env: Env, spaceId: string, userId: string, installationId: string, githubUserId: number,
): Promise<boolean> {
  let hasExistingConnection = false;
  let reconnectMetadata: Record<string, unknown> | undefined;
  const listedExisting = await listAppConnections(env, { spaceId, actorUserId: userId }).catch(() => null);
  if (listedExisting) {
    const existingGithub = (listedExisting as Array<{ providerId?: string; status?: string; scopes?: string[]; metadata?: Record<string, unknown> }>)
      .find((connection) => connection.providerId === "github");
    hasExistingConnection = Boolean(
      existingGithub && (githubConnectionInstallationIds(existingGithub).length > 0 || (existingGithub.scopes?.length ?? 0) > 0),
    );
    if (existingGithub?.status === "disconnected") {
      reconnectMetadata = stripGitHubInstallationMetadata(existingGithub.metadata);
    }
  }
  const body: UpsertAppConnectorConnectionRequest = {
    providerId: "github", providerName: "GitHub", status: "configured", authMode: "oauth",
    secretRefs: ["GITHUB_APP_ID", "GITHUB_APP_CLIENT_ID", "GITHUB_APP_CLIENT_SECRET", "GITHUB_APP_PRIVATE_KEY", "GITHUB_WEBHOOK_SECRET"],
    ...(!hasExistingConnection ? { scopes: ["metadata:read", "issues:read"], capabilities: ["github.metadata.read", "github.issues.read"] } : {}),
    ...(reconnectMetadata ? { metadata: reconnectMetadata } : {}),
  };
  const appended = await upsertAppConnection(env, {
    commandId: `github-setup:${crypto.randomUUID()}`, spaceId, providerId: "github", actorUserId: userId,
    body: { ...body, metadataAppend: { installationIds: installationId } } as unknown as Record<string, unknown>,
  }).then(() => true, () => false);
  const linked = appended && (await recordGitHubInstallationLinks(env, {
    spaceId, actorUserId: userId, githubUserId, installationIds: [installationId],
  }).catch(() => [] as string[])).includes(installationId);
  if (linked) {
    await checkAppConnection(env, {
      spaceId, providerId: "github", userId, commandId: `github-link-check:${crypto.randomUUID()}`,
    }).catch(() => undefined);
  }
  return linked;
}

export async function confirmGitHubInstallations(
  env: Env, spaceId: string, userId: string, githubUserId: number, installationIds: string[],
): Promise<void> {
  if (installationIds.length === 0) return;
  await recordGitHubInstallationLinks(env, { spaceId, actorUserId: userId, githubUserId, installationIds });
}
