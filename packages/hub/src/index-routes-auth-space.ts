import type { Context, Hono } from "hono";
import type { ContentfulStatusCode } from "hono/utils/http-status";
import * as mbt from "#mbt/http_routes_core";
import { shieldJson, unshieldValue } from "./mbt-json";
import { failureResponse } from "./error-contract";
import { relayResponse } from "./private-response";
import { crossSpaceRetryOwner } from "./cross-space-read";
import { agentRunDelegationDenied } from "./agent-run-channel-delegation";
import { relayRuntimeCellNamed, relayRuntimeOwnerCellName, relayRuntimeSingleCell } from "./relay-authority-locator";
import {
  HUB_ROUTES, REPOSITORY_ACCESS_UNAVAILABLE, deriveHumanConnectionUrl, githubRepositoryReference,
  parseAutoLaunchTags, repositoryAccessUnavailableDetail, stableMachineDaemonId, withMachineSpawnHarness, sha256Hex,
} from "@xmatrix/protocol";
import { admitAttempt, loginEmailAttemptLimits } from "./auth-attempt-limit";
import { launchTargetRepos } from "./launch-target-repositories";
import type { Env } from "./types";
import { platformAdminForRequest } from "./index-routes-admin";
import { recordAgentLaunchStage } from "./postgres-observability";
import { mintGitHubRepositoryToken } from "./app-connectors";
import { listOwnerWorkspaces, workspaceRepository } from "./postgres-workspace-authority";
import { isXmatrixOwnedDirectory } from "./workspace-path-policy";
import { listOwnerMachineDaemons, machineDaemonCommand, machineDatabase, machineRepository } from "./machines";
import { recordRunCheckout, runtimeRepository, updateAgentLaunch } from "./runtime";
import { controlErrorResponse } from "./postgres-authority-http";
import { githubRepositoryTokenRunRefusal, legacyUnboundRepositoryTokenEnabled } from "./github-repository-token-run-binding";
import { adoptLegacyMachineIds } from "@xmatrix/db";
import { hasBetterAuthConfig, InvalidAuthTokenError, mockAuthUserForToken, readBearerToken, verifyAuthToken, type AuthSession, type AuthUser } from "./auth";
import { accessTokenSessionAlive, betterAuthHandlerErrorResponse, betterAuthRouteErrorStatus, createAuth, createBetterAuthSessionForUser, refreshBetterAuthSession, revokeBetterAuthSession, sendBetterAuthLoginOtp, verifyBetterAuthEmailOtp } from "./better-auth";
import { EMAIL_DELIVERY_CONFIGURATION_ERROR, EmailDeliveryConfigurationError, loginEmailErrorLog } from "./email-delivery";
import { logAuthMetric } from "./auth-observability";
import { SESSION_EXCHANGE_USER_MISMATCH } from "./auth-errors";
import { isTransientBetterAuthStatus } from "./better-auth-error-policy";
import { machineHostnameObservation } from "./machine-hostname-observation";
import { signMachineDaemonCredential } from "./connections/machine-daemon/auth";
import { applyMachineDaemonSpawnLaunchResult, dispatchMachineDaemonRunLifecycleReplica, machineSpawnRegistryEvidenceMatches } from "./index-routes-machine-daemon-admission";
import { RELAY_RUNTIME_MACHINE_DAEMON_WAIT_PATH } from "./runtime-transport/relay-runtime-product-paths";
import {
  LOGIN_RATE_LIMIT_PER_CLIENT, hubOrigin, betterAuthRouteGroup, logBetterAuthHandlerMetrics, authCorsPreflight,
  withAuthCors, parseCliRedirectUri, requireAuth, requireMachineDaemonAuth, machineRouteIdentityMatches,
  appendMachinePrincipal, requireHumanAuth, requestFailure, productCommandId, clientKey, internalClientHeaders,
  getDeviceAuthBroker, jsonErrors, requestErrorResponse,
} from "./index-shared";
import { machineDaemonControl } from "./machine-daemon-request";
import { appOrigin } from "./deployment-origins";
import { registerIndexRoutesAuthSpaceInstances } from "./index-routes-auth-space-instances";
import { registerIndexRoutesAuthSpaceManagement } from "./index-routes-auth-space-management";
import { handoffGitHubConnectAuthorization, githubConnectReturnUrl, isGitHubConnectState } from "./github-connect-authorization";
import { registerMachineExecutionRoutes } from "./index-routes-machine-executions";
import { SESSION_LABELS, sessionLabel } from "./auth-sessions";
import { registerReplyRecoveryRoutes } from "./index-routes-reply-recovery";
import { wakeAgentLaunchCoordinator } from "./agent-launch-coordinator-wake";
import { connectionUseRefused, getAppConnection } from "./apps";
import { previewSpaceLaunch } from "./registration-launch-dispatch";
import { getChannel, getSpace } from "./space-reads";

type AuthSpaceContext = Context<{ Bindings: Env }>;
const NO_STORE = { "cache-control": "no-store" };
const PRIVATE_NO_STORE = { "cache-control": "private, no-store" };

async function issuedSessionResponse(
  c: AuthSpaceContext, session: AuthSession, metrics: readonly { routeGroup: string; outcome: string }[],
): Promise<Response> {
  for (const metric of metrics) {
    await logAuthMetric({ ...metric, status: 200, authProvider: session.authProvider, userId: session.user.id });
  }
  const canonicalHub = hubOrigin(c.req.raw, c.env);
  return c.json({
    token: session.token, refreshToken: session.refreshToken, authProvider: session.authProvider,
    user: session.user, hubUrl: canonicalHub, relayUrl: deriveHumanConnectionUrl(canonicalHub),
  });
}

async function machineDaemonPoll(c: AuthSpaceContext, internalPath: string) {
  const principal = await requireMachineDaemonAuth(c.req.raw, c.env);
  const internalUrl = new URL(internalPath, c.req.url);
  const requestUrl = new URL(c.req.url);
  if (!machineRouteIdentityMatches(principal, { machineId: requestUrl.searchParams.get("machineId"), hostId: requestUrl.searchParams.get("hostId") })) {
    return c.json({ error: "Machine Daemon credential does not match requested machine" }, 403);
  }
  appendMachinePrincipal(internalUrl, principal);
  return { principal, internalUrl, requestUrl, connectionEpoch: Number(requestUrl.searchParams.get("connectionEpoch")) };
}

async function deviceAuthResponse(
  c: AuthSpaceContext, action: "start" | "approve" | "token" | "describe" | "decline", authorization?: string,
): Promise<Response> {
  const internalUrl = new URL(`/internal/device-auth/${action}`, c.req.url);
  const cf = action === "start" ? (c.req.raw as Request & { cf?: { city?: unknown; country?: unknown } }).cf : undefined;
  const location = cf ? mbt.formatRequestLocation(typeof cf.city === "string" ? cf.city : "", typeof cf.country === "string" ? cf.country : "") || undefined : undefined;
  const response = await getDeviceAuthBroker(c.env).fetch(new Request(internalUrl.toString(), {
    method: "POST",
    headers: internalClientHeaders(c.req.raw, { ...(authorization ? { authorization } : {}), ...(location ? { "x-client-location": location } : {}) }),
    body: await c.req.text(),
  }));
  return relayResponse(response, NO_STORE);
}

function machineObservations(c: AuthSpaceContext, body: Parameters<typeof machineHostnameObservation>[0]) {
  try { return machineHostnameObservation(body); }
  catch (error) { return c.json({ error: (error as Error).message }, 400); }
}

function authPlanError(c: AuthSpaceContext, plan: { status: number; payload_json: string }, headers?: Record<string, string>) {
  return c.json(JSON.parse(plan.payload_json), plan.status as ContentfulStatusCode, headers);
}

async function replyClassifiedAuthError(
  c: AuthSpaceContext,
  kind: "login_code_send" | "exchange_session" | "otp_verify" | "refresh",
  status: number,
  message: string,
  opts: { isEmailCfg?: boolean; isTransient?: boolean; authProvider?: string; userId?: string } = {},
): Promise<Response> {
  const cls = JSON.parse(mbt.classifyBetterAuthRouteError(
    kind, status, message, Boolean(opts.isEmailCfg), Boolean(opts.isTransient),
    EMAIL_DELIVERY_CONFIGURATION_ERROR, SESSION_EXCHANGE_USER_MISMATCH,
  )) as { status: ContentfulStatusCode; outcome: string; body: Record<string, unknown> };
  await logAuthMetric({
    routeGroup: kind, status: cls.status, outcome: cls.outcome,
    ...(opts.authProvider ? { authProvider: opts.authProvider } : {}),
    ...(opts.userId ? { userId: opts.userId } : {}),
  });
  return c.json(cls.body, cls.status);
}

export function registerIndexRoutesAuthSpace(app: Hono<{ Bindings: Env }>): void {
  registerMachineExecutionRoutes(app);
  registerReplyRecoveryRoutes(app);

  app.get("/", (c) => {
    const canonicalHub = hubOrigin(c.req.raw, c.env);
    return c.json(JSON.parse(mbt.buildRootHealthPayload(
      c.env.CF_VERSION_METADATA?.id ?? "", c.env.CF_VERSION_METADATA?.tag ?? "",
      canonicalHub, deriveHumanConnectionUrl(canonicalHub),
    )));
  });

  app.get(HUB_ROUTES.login, (c) => {
    const redirectUrl = parseCliRedirectUri(c.req.query("redirect_uri") ?? null);
    if (!redirectUrl) return c.json({ error: "A valid loopback redirect_uri is required" }, 400);
    return c.redirect(mbt.buildCliLoginRedirectUrl(
      appOrigin(c.env), redirectUrl.toString(), c.req.query("state") || crypto.randomUUID(), hubOrigin(c.req.raw, c.env),
    ), 302);
  });

  app.post(HUB_ROUTES.login, async (c) => {
    const raw = shieldJson(await c.req.json().catch(() => ({})));
    const emailPlan = mbt.validateLoginEmailRequest(raw.json);
    if (!emailPlan.ok) {
      await logAuthMetric({ routeGroup: "login_code_send", status: 400, outcome: "bad_email" });
      return authPlanError(c, emailPlan);
    }
    const { email } = unshieldValue(JSON.parse(emailPlan.payload_json), raw.shielded) as { email: string };
    const client = clientKey(c.req.raw);
    if (!await admitAttempt(c.env, [
      { key: `login:client:${await sha256Hex(client)}`, max: LOGIN_RATE_LIMIT_PER_CLIENT },
      ...await loginEmailAttemptLimits(email),
    ])) {
      await logAuthMetric({ routeGroup: "login_code_send", status: 429, outcome: "rate_limited" });
      return c.json({ error: "Too many login attempts. Try again later." }, 429);
    }
    try {
      await sendBetterAuthLoginOtp(c.env, email);
    } catch (error) {
      console.error("Failed to send login code", { routeGroup: "login_code_send", authProvider: "better-auth", error: loginEmailErrorLog(error) });
      const status = betterAuthRouteErrorStatus(error);
      return replyClassifiedAuthError(c, "login_code_send", status, "", {
        isEmailCfg: error instanceof EmailDeliveryConfigurationError, isTransient: isTransientBetterAuthStatus(status), authProvider: "better-auth",
      });
    }
    await logAuthMetric({ routeGroup: "login_code_send", status: 200, outcome: "sent", authProvider: "better-auth" });
    return c.json({ success: true, message: "Check your email for the verification code" });
  });

  app.post(HUB_ROUTES.device_start, async (c) => deviceAuthResponse(c, "start"));
  app.post(HUB_ROUTES.device_approve, async (c) => {
    const authorization = c.req.header("authorization");
    if (!readBearerToken(authorization)) { await logAuthMetric({ routeGroup: "device_approve", status: 401, outcome: "missing_token" }); return c.json({ error: "Missing bearer token" }, 401); }
    return deviceAuthResponse(c, "approve", authorization);
  });
  app.post(HUB_ROUTES.device_token, async (c) => deviceAuthResponse(c, "token"));
  app.post(HUB_ROUTES.device_describe, async (c) => deviceAuthResponse(c, "describe"));
  app.post(HUB_ROUTES.device_decline, async (c) => deviceAuthResponse(c, "decline"));
  app.post(HUB_ROUTES.sign_out, async (c) => {
    const body = (await c.req.json<{ refreshToken?: unknown }>().catch(() => ({}))) as { refreshToken?: unknown };
    const refreshToken = typeof body.refreshToken === "string" ? body.refreshToken.trim() : "";
    if (!refreshToken) return c.json({ error: "Refresh token is required" }, 400);
    try { await revokeBetterAuthSession(c.env, refreshToken); }
    catch (error) { const f = requestFailure(error); await logAuthMetric({ routeGroup: "sign_out", status: f.status, outcome: "revoke_failed" }); return failureResponse(f); }
    await logAuthMetric({ routeGroup: "sign_out", status: 200, outcome: "revoked" });
    return c.json({ ok: true });
  });
  app.post(HUB_ROUTES.exchange_session, async (c) => {
    const token = readBearerToken(c.req.header("authorization"));
    if (!token) { await logAuthMetric({ routeGroup: "exchange_session", status: 401, outcome: "missing_token" }); return c.json({ error: "Missing bearer token" }, 401); }
    let authUser: AuthUser;
    try { authUser = await verifyAuthToken(token, c.env); if (!await accessTokenSessionAlive(c.env, token)) throw new InvalidAuthTokenError(); }
    catch (error) { const f = requestFailure(error); await logAuthMetric({ routeGroup: "exchange_session", status: f.status, outcome: f.status === 401 ? "invalid_token" : "verification_unavailable" }); return failureResponse(f); }
    if (mockAuthUserForToken(token, c.env)) {
      await logAuthMetric({ routeGroup: "session_created", status: 200, outcome: "exchange_session", authProvider: "mock", userId: authUser.id });
      const canonicalHub = hubOrigin(c.req.raw, c.env);
      return c.json({ token, authProvider: "mock", user: authUser, hubUrl: canonicalHub, relayUrl: deriveHumanConnectionUrl(canonicalHub) });
    }
    try { return await issuedSessionResponse(c, await createBetterAuthSessionForUser(c.env, authUser, sessionLabel(SESSION_LABELS.cli, c.req.header("user-agent"))), [{ routeGroup: "session_created", outcome: "exchange_session" }]); }
    catch (error) {
      const message = error instanceof Error ? error.message : "Failed to exchange session";
      console.error("Failed to exchange CLI session", { routeGroup: "exchange_session", error: message });
      return replyClassifiedAuthError(c, "exchange_session", 500, message, { userId: authUser.id });
    }
  });
  app.post(HUB_ROUTES.otp_verify, async (c) => {
    const body = (await c.req.json<{ email?: string; token?: string }>().catch(() => ({}))) as { email?: string; token?: string };
    const email = body.email?.trim(), token = body.token?.trim();
    if (!email || !token) { await logAuthMetric({ routeGroup: "otp_verify", status: 400, outcome: "bad_request" }); return c.json({ error: "Email and OTP token are required" }, 400); }
    try { return await issuedSessionResponse(c, await verifyBetterAuthEmailOtp(c.env, email, token), [{ routeGroup: "session_created", outcome: "otp_verify" }, { routeGroup: "otp_verify", outcome: "verified" }]); }
    catch (error) { const status = betterAuthRouteErrorStatus(error, 401); return replyClassifiedAuthError(c, "otp_verify", status, (error as Error).message || "", { isTransient: isTransientBetterAuthStatus(status), authProvider: "better-auth" }); }
  });
  app.post(HUB_ROUTES.refresh, async (c) => {
    const refreshToken = ((await c.req.json<{ refreshToken?: string }>().catch(() => ({}))) as { refreshToken?: string }).refreshToken?.trim();
    if (!refreshToken) { await logAuthMetric({ routeGroup: "refresh", status: 400, outcome: "bad_request" }); return c.json({ error: "Refresh token is required" }, 400); }
    try { return await issuedSessionResponse(c, await refreshBetterAuthSession(c.env, refreshToken), [{ routeGroup: "session_reused", outcome: "refresh" }]); }
    catch (error) { const status = betterAuthRouteErrorStatus(error, 401); return replyClassifiedAuthError(c, "refresh", status, (error as Error).message || "", { isTransient: isTransientBetterAuthStatus(status) }); }
  });
  app.get(HUB_ROUTES.me, (c) => jsonErrors(c, async () => {
    const authUser = await requireAuth(c.req.raw, c.env), platformAdmin = await platformAdminForRequest(authUser, c.env), canonicalHub = hubOrigin(c.req.raw, c.env);
    return c.json({ user: authUser, hubUrl: canonicalHub, relayUrl: deriveHumanConnectionUrl(canonicalHub), capabilities: { platformAdmin } });
  }));

  app.all("/api/auth/*", async (c) => {
    if (c.req.method === "OPTIONS") return authCorsPreflight(c.req.raw, c.env);
    if (!hasBetterAuthConfig(c.env)) {
      await logAuthMetric({ routeGroup: betterAuthRouteGroup(c.req.path, 503), status: 503, outcome: "not_configured", authProvider: "better-auth" });
      return withAuthCors(c.json({ error: "Better Auth is not configured" }, 503), c.req.raw, c.env);
    }
    if (c.req.path === "/api/auth/callback/github" && isGitHubConnectState(c.req.query("state"))) {
      return await handoffGitHubConnectAuthorization(c.env, c.req.raw).catch(() => c.redirect(githubConnectReturnUrl(c.env, "failed"), 302));
    }
    let response: Response;
    try { response = await createAuth(c.env).handler(c.req.raw); }
    catch (error) {
      console.error("Better Auth request failed", { routeGroup: betterAuthRouteGroup(c.req.path), error: error instanceof Error ? error.message : String(error) });
      response = betterAuthHandlerErrorResponse(error);
    }
    await logBetterAuthHandlerMetrics(c.req.path, response);
    return withAuthCors(response, c.req.raw, c.env);
  });

  app.get("/api/spaces/:spaceId/launch-targets", (c) => jsonErrors(c, async () => {
    const authUser = await requireAuth(c.req.raw, c.env);
    const spaceId = c.req.param("spaceId");
    const run = authUser.agentRun;
    if (run) {
      const denied = await agentRunDelegationDenied(c.env, run, []);
      if (denied) return denied;
      if (spaceId !== run.spaceId) {
        const granted = await crossSpaceRetryOwner(c.env, run, { spaceId }, c.json({ error: "Space not found" }, 404));
        if (granted instanceof Response) return granted;
      }
    }
    const actingUserId = run ? run.ownerUserId : authUser.id;
    await getSpace(c.env, { spaceId, principal: { kind: "user", id: actingUserId } });
    const workspaces = (await listOwnerWorkspaces(workspaceRepository(c.env), actingUserId))
      .filter(workspace => typeof workspace.canonicalCwd !== "string" || !isXmatrixOwnedDirectory(workspace.canonicalCwd));
    const repos = await launchTargetRepos(c.env, spaceId, actingUserId);
    return c.json({ spaceId, ...repos, workspaces }, 200, PRIVATE_NO_STORE);
  }));

  app.post("/api/spaces/:spaceId/launch-preview", (c) => jsonErrors(c, async () => {
    const authUser = requireHumanAuth(await requireAuth(c.req.raw, c.env));
    const spaceId = c.req.param("spaceId");
    const raw = await c.req.json().catch(() => null) as Record<string, unknown> | null;
    const sh = shieldJson(raw);
    const plan = mbt.validateLaunchPreviewRequest(sh.json);
    if (!plan.ok) return authPlanError(c, plan);
    const validated = unshieldValue(JSON.parse(plan.payload_json), sh.shielded) as { body: string; channelId?: string; askToStart?: boolean };
    let tags;
    try { tags = parseAutoLaunchTags(raw?.tags); }
    catch (error) { return c.json({ error: error instanceof Error ? error.message : "Invalid launch tags" }, 400); }
    await getSpace(c.env, { spaceId, principal: { kind: "user", id: authUser.id } });
    const result = await previewSpaceLaunch(c.env, {
      actorUserId: authUser.id, spaceId, body: validated.body,
      ...(validated.channelId ? { channelId: validated.channelId } : {}),
      ...(Object.keys(tags).length ? { tags } : {}),
      ...(validated.askToStart === true ? { askToStart: true } : {}),
    });
    return c.json(result, 200, PRIVATE_NO_STORE);
  }));

  app.get(HUB_ROUTES.machine_daemons, (c) => jsonErrors(c, async () => {
    const authUser = await requireAuth(c.req.raw, c.env);
    return c.json({ daemons: await listOwnerMachineDaemons(machineRepository(c.env), authUser.agentRun?.ownerUserId || authUser.id) });
  }));

  app.post(HUB_ROUTES.machine_daemon_credentials, (c) => jsonErrors(c, async () => {
    const owner = requireHumanAuth(await requireAuth(c.req.raw, c.env));
    const body = (await c.req.json().catch(() => ({}))) as { machineId?: unknown; hostId?: unknown; hostName?: unknown; hostname?: unknown; legacyMachineIds?: unknown };
    const preCheck = mbt.validateMachineDaemonCredRequest(shieldJson(body).json, owner.id, "", "", "");
    if (!preCheck.ok) return authPlanError(c, preCheck);
    const observations = machineObservations(c, body);
    if (observations instanceof Response) return observations;
    const { hostId, hostName, hostname } = observations;
    const plan = mbt.validateMachineDaemonCredRequest(shieldJson(body).json, owner.id, hostId, hostName || "", hostname || "");
    const { machineId, enrollKey } = JSON.parse(plan.payload_json) as { machineId: string; enrollKey: string };
    let adoptedMachineIds: string[] = [];
    if (Array.isArray(body.legacyMachineIds) && body.legacyMachineIds.length) {
      const adopted = await adoptLegacyMachineIds(machineDatabase(c.env), {
        requestId: crypto.randomUUID(), ownerUserId: owner.id, machineId, legacyMachineIds: body.legacyMachineIds, daemonId: stableMachineDaemonId,
      });
      adoptedMachineIds = [...adopted.adopted, ...adopted.reused];
    }
    const enrolled = await machineDaemonCommand(c.env, {
      commandId: productCommandId(c.req.raw, "machine-daemon-control", enrollKey),
      action: "enroll", ownerUserId: owner.id, ownerEmail: owner.email, machineId, hostId, hostName, hostname,
      payload: { source: "credential-issuance" }, metadata: {}, capabilities: [], principal: { kind: "user", id: owner.id },
    });
    const normDaemon = mbt.normalizeEnrolledDaemonJson(shieldJson(enrolled.daemon).json);
    if (!normDaemon.ok) throw new Error(normDaemon.error);
    const credential = await signMachineDaemonCredential(c.env, { ownerUserId: owner.id, ownerEmail: owner.email, machineId, hostId, hostName });
    return c.json({ credential, expiresInSeconds: 30 * 60, daemon: JSON.parse(normDaemon.payload_json), adoptedMachineIds });
  }));

  app.post(HUB_ROUTES.machine_daemon_migration_fence, (c) => jsonErrors(c, async () => {
    const owner = requireHumanAuth(await requireAuth(c.req.raw, c.env));
    const body = await c.req.json<Record<string, unknown>>();
    const observations = machineObservations(c, body);
    if (observations instanceof Response) return observations;
    const { hostId, hostname } = observations;
    const plan = mbt.validateMachineDaemonMigrationFence(shieldJson(body).json);
    if (!plan.ok) return authPlanError(c, plan);
    const { machineId, action, commandSuffix, payload } = JSON.parse(plan.payload_json) as {
      machineId: string; action: "migration_fence" | "migration_preflight"; commandSuffix: string; payload: Record<string, unknown>;
    };
    return c.json(await machineDaemonCommand(c.env, {
      commandId: productCommandId(c.req.raw, "machine-daemon-control", commandSuffix),
      action, ownerUserId: owner.id, ownerEmail: owner.email, machineId, hostId, hostname,
      payload, metadata: {}, capabilities: [], principal: { kind: "user", id: owner.id },
    }));
  }));

  app.get(HUB_ROUTES.machine_daemon_workspaces, (c) => jsonErrors(c, async () => {
    const principal = await requireMachineDaemonAuth(c.req.raw, c.env);
    return c.json({ workspaces: await listOwnerWorkspaces(workspaceRepository(c.env), principal.ownerUserId) });
  }));

  const parseRepoBody = async (c: { req: { json: () => Promise<unknown> } }) =>
    JSON.parse(mbt.parseMachineDaemonRepoBody(shieldJson(await c.req.json().catch(() => ({}))).json)) as {
      channelId: string; repository: string; runId: string; executionKey: string; deferCheckoutRecord: boolean;
    };

  app.post(HUB_ROUTES.machine_daemon_github_repository_token, (c) => jsonErrors(c, async () => {
    const principal = await requireMachineDaemonAuth(c.req.raw, c.env);
    const { channelId, repository, runId, executionKey, deferCheckoutRecord } = await parseRepoBody(c);
    const target = githubRepositoryReference(repository);
    const plan = mbt.planGithubRepoTokenRequest(channelId, Boolean(target), runId, executionKey, legacyUnboundRepositoryTokenEnabled(c.env));
    if (!plan.ok) return authPlanError(c, plan, plan.status === 403 ? NO_STORE : undefined);
    if (runId) {
      const runResult = await runtimeRepository(c.env).getRun({
        requestId: crypto.randomUUID(), runId, actorUserId: principal.ownerUserId, requireExecutionAccess: true,
      }).catch(controlErrorResponse);
      if (runResult instanceof Response) return c.json({ error: "github_repository_token_run_unavailable" }, 403, NO_STORE);
      const refusal = githubRepositoryTokenRunRefusal(runResult.run as Record<string, unknown>, principal, { channelId, runId, executionKey, repository: target! });
      if (refusal) return c.json({ error: refusal }, 403, NO_STORE);
    }
    const { channel } = await getChannel(c.env, { channelId, principal: { kind: "user", id: principal.ownerUserId } });
    const spaceId = (channel as { spaceId?: unknown }).spaceId;
    if (typeof spaceId !== "string" || !spaceId) return c.json({ error: "channel is not bound to a Space" }, 409);
    const refuse = (reason: string) => c.json({ code: REPOSITORY_ACCESS_UNAVAILABLE, error: repositoryAccessUnavailableDetail(`${target!.owner}/${target!.repo}`, reason) }, 409, NO_STORE);
    const usable = await getAppConnection(c.env, { connectionId: `${spaceId}:github`, actorUserId: principal.ownerUserId, channelId, use: true, allowMissing: true })
      .catch((error: unknown) => { if (connectionUseRefused(error)) return undefined; throw error; }) as { connection: { status?: unknown } | null } | undefined;
    if (!usable) return c.json({ error: "github_repository_token_requires_member" }, 403, NO_STORE);
    if (!usable.connection) return refuse("github_not_connected");
    if (usable.connection.status !== "configured") return refuse("github_connection_not_configured");
    try {
      const grant = await mintGitHubRepositoryToken(c.env, usable.connection as any, target!.owner, target!.repo);
      if (runId && !deferCheckoutRecord) {
        const shown = recordRunCheckout(c.env, { runId, executionKey, actorUserId: principal.ownerUserId, repository: `${target!.owner}/${target!.repo}` });
        try { c.executionCtx.waitUntil(shown); } catch { await shown; }
      }
      return c.json(grant, 200, NO_STORE);
    } catch (error) {
      const cls = mbt.classifyGithubMintError(error instanceof Error ? error.message : "github_repository_token_failed");
      return cls.ok ? refuse(JSON.parse(cls.payload_json).reason) : authPlanError(c, cls, NO_STORE);
    }
  }));

  app.post(HUB_ROUTES.machine_daemon_run_checkout, (c) => jsonErrors(c, async () => {
    const principal = await requireMachineDaemonAuth(c.req.raw, c.env);
    const { channelId, repository, runId, executionKey } = await parseRepoBody(c);
    const reqPlan = mbt.validateRunCheckoutRequest(channelId, runId, executionKey, repository);
    if (!reqPlan.ok) return authPlanError(c, reqPlan);
    const runResult = await runtimeRepository(c.env).getRun({
      requestId: crypto.randomUUID(), runId, actorUserId: principal.ownerUserId, requireExecutionAccess: true,
    }).catch(controlErrorResponse);
    if (runResult instanceof Response) return c.json({ error: "run_checkout_unavailable" }, 403, NO_STORE);
    const bindPlan = mbt.checkRunCheckoutBinding(shieldJson(runResult.run).json, channelId, executionKey, principal.machineId);
    if (!bindPlan.ok) return authPlanError(c, bindPlan, NO_STORE);
    const github = githubRepositoryReference(repository);
    const normalizedRepo = github ? `${github.owner}/${github.repo}` : repository;
    await recordRunCheckout(c.env, { runId, executionKey, actorUserId: principal.ownerUserId, repository: normalizedRepo });
    return c.json({ ok: true, repository: normalizedRepo }, 200, NO_STORE);
  }));

  app.get(HUB_ROUTES.daemon_spawn_intents, (c) => jsonErrors(c, async () => {
    const poll = await machineDaemonPoll(c, "/internal/daemon/spawn-intents");
    if (poll instanceof Response) return poll;
    const claimed = await machineDaemonControl(c.env, poll.principal, {
      commandId: `daemon-claim-spawn:${poll.principal.ownerUserId}:${poll.principal.machineId}:${crypto.randomUUID()}`,
      action: "claim", connectionEpoch: poll.connectionEpoch, commandTypes: ["spawn"], payload: {},
    });
    return c.json({ intents: ((claimed.commands as Array<{ payload: unknown }> | undefined) || []).map((item) => item.payload) });
  }));

  app.get(HUB_ROUTES.daemon_control, (c) => jsonErrors(c, async () => {
    const poll = await machineDaemonPoll(c, "/internal/daemon/control");
    if (poll instanceof Response) return poll;
    const { principal, internalUrl, requestUrl, connectionEpoch } = poll;
    const waitMs = requestUrl.searchParams.get("waitMs");
    const waitMode = requestUrl.searchParams.get("waitMode");
    if (waitMs) internalUrl.searchParams.set("waitMs", waitMs);
    if (waitMode) internalUrl.searchParams.set("waitMode", waitMode);
    const plan = JSON.parse(mbt.planDaemonControlPoll(waitMs ?? "", waitMode ?? "", requestUrl.searchParams.get("replyRecovery") ?? "")) as {
      commandTypes: string[]; boundedWaitMs: number; shouldWait: boolean;
    };
    const claimControl = () => machineDaemonControl(c.env, principal, {
      commandId: `daemon-claim-control:${principal.ownerUserId}:${principal.machineId}:${crypto.randomUUID()}`,
      action: "claim", connectionEpoch, commandTypes: plan.commandTypes, payload: {},
    });
    let commands = (((await claimControl()).commands as Array<{ payload: unknown }> | undefined) || []).map((item) => withMachineSpawnHarness(item.payload));
    if (commands.length === 0 && plan.shouldWait) {
      const ownerCell = relayRuntimeOwnerCellName(principal.ownerUserId);
      await (ownerCell ? relayRuntimeCellNamed(c.env, ownerCell) : relayRuntimeSingleCell(c.env)).fetch(new Request(
        `https://relay-runtime${RELAY_RUNTIME_MACHINE_DAEMON_WAIT_PATH}`, {
          method: "POST", headers: { "content-type": "application/json" },
          body: JSON.stringify({ ownerUserId: principal.ownerUserId, machineId: principal.machineId, hostId: principal.hostId, waitMs: plan.boundedWaitMs }),
        })).catch(() => undefined);
      commands = (((await claimControl()).commands as Array<{ payload: unknown }> | undefined) || []).map((item) => withMachineSpawnHarness(item.payload));
    }
    return c.json({ commands });
  }));

  app.post(HUB_ROUTES.daemon_command_lease_renew, async (c) => {
    let admissionStarted: number | undefined;
    try {
      const principal = await requireMachineDaemonAuth(c.req.raw, c.env);
      const body = (await c.req.json().catch(() => ({}))) as Record<string, unknown>;
      const plan = mbt.validateDaemonLeaseRenew(shieldJson(body).json);
      if (!plan.ok) return authPlanError(c, plan);
      const { requestId, launchId, channelId } = JSON.parse(plan.payload_json) as { requestId: string; launchId: string; channelId: string };
      if (launchId) admissionStarted = performance.now();
      const relayLease = body.relayLease as Record<string, unknown> | undefined;
      const renewed = await machineDaemonControl(c.env, principal, {
        commandId: `daemon-renew:${crypto.randomUUID()}`, action: "renew", controlId: requestId, leaseMs: 60_000,
        payload: {}, relayLease, connectionEpoch: Number(relayLease?.daemonEpoch),
      });
      if (launchId && channelId) {
        await updateAgentLaunch(c.env, { launchId, channelId, actorUserId: principal.ownerUserId, state: "admitted" });
        recordAgentLaunchStage({ env: c.env, stage: "daemon_admit", outcome: "ok", durationMs: performance.now() - admissionStarted! });
      }
      return c.json({ ok: true, leaseUntil: renewed.leaseUntil });
    } catch (error) {
      if (admissionStarted !== undefined) recordAgentLaunchStage({ env: c.env, stage: "daemon_admit", outcome: "error", durationMs: performance.now() - admissionStarted });
      return requestErrorResponse(c, error);
    }
  });

  const handleDaemonResult = async (c: AuthSpaceContext, isSpawn: boolean): Promise<Response> => {
    const principal = await requireMachineDaemonAuth(c.req.raw, c.env);
    appendMachinePrincipal(new URL(isSpawn ? "/internal/daemon/spawn-result" : "/internal/daemon/control-result", c.req.url), principal);
    const body = (await c.req.json().catch(() => ({}))) as Record<string, unknown>;
    if (!isSpawn && !machineRouteIdentityMatches(principal, body)) {
      return c.json({ error: "Machine Daemon credential does not match control result machine" }, 403);
    }
    const requestId = typeof body.requestId === "string" ? body.requestId : "";
    if (!requestId) return c.json({ error: "requestId is required" }, 400);
    const payload = isSpawn ? { ...body, type: "machine_spawn_result" } : body;
    const eventType = isSpawn ? "machine_spawn_result" : (typeof body.type === "string" ? body.type : "");
    const connectionEpoch = Number((body.relayLease as Record<string, unknown> | undefined)?.daemonEpoch);
    if (!machineSpawnRegistryEvidenceMatches(payload, connectionEpoch)) {
      return c.json({ error: "Machine Daemon registry evidence does not match the command lease" }, 400);
    }
    const completed = await machineDaemonControl(c.env, principal, {
      commandId: `${isSpawn ? "daemon-complete-spawn" : "daemon-complete-control"}:${requestId}`,
      action: "complete", controlId: requestId, eventType: eventType || undefined,
      success: body.ok !== false, payload, relayLease: body.relayLease, connectionEpoch,
    });
    const post = JSON.parse(mbt.planDaemonControlResultPost(shieldJson(payload).json, shieldJson(completed).json, isSpawn)) as {
      dispatchKind: string; dispatchChannelId: string; eventType: string; spawnReplicaChannelId?: string;
      wakeChannelId: string; wakeReasons: ("runTerminal" | "reborn" | "registrationStop")[]; wakeBestEffort: boolean;
    };
    if (isSpawn) {
      if (post.dispatchKind === "spawn") {
        await dispatchMachineDaemonRunLifecycleReplica({
          env: c.env, request: c.req.raw, principal, requestId, eventType: "machine_spawn_result",
          channelId: post.dispatchChannelId, connectionEpoch, body: payload,
        });
      }
      await applyMachineDaemonSpawnLaunchResult({ env: c.env, principal, body: payload });
    } else {
      await applyMachineDaemonSpawnLaunchResult({ env: c.env, principal, body });
      if (post.spawnReplicaChannelId) {
        await dispatchMachineDaemonRunLifecycleReplica({
          env: c.env, request: c.req.raw, principal, requestId, eventType: post.eventType,
          channelId: post.spawnReplicaChannelId, connectionEpoch, body,
        });
      }
      if (post.dispatchKind === "terminal") {
        await dispatchMachineDaemonRunLifecycleReplica({
          env: c.env, request: c.req.raw, principal, requestId, eventType: post.eventType,
          channelId: post.dispatchChannelId, connectionEpoch, body, stopPurpose: completed.runLifecycleStopPurpose,
        });
      }
      if (post.wakeChannelId && post.wakeReasons.length > 0) {
        const wake = wakeAgentLaunchCoordinator(c.env, post.wakeChannelId, post.wakeReasons);
        await (post.wakeBestEffort ? wake.catch(() => undefined) : wake);
      }
    }
    return c.json({ ok: true });
  };

  app.post(HUB_ROUTES.daemon_spawn_result, async (c) => {
    try { return await handleDaemonResult(c, true); }
    catch (error) { return requestErrorResponse(c, error); }
  });
  app.post(HUB_ROUTES.daemon_control_result, (c) => jsonErrors(c, () => handleDaemonResult(c, false)));

  registerIndexRoutesAuthSpaceInstances(app);
  registerIndexRoutesAuthSpaceManagement(app);
}
