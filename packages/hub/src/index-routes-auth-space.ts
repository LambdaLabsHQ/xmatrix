import { adoptLegacyMachineIds } from "@xmatrix/db";
import {
  HUB_ROUTES,
  REPOSITORY_ACCESS_UNAVAILABLE,
  deriveHumanConnectionUrl,
  githubRepositoryReference,
  hasControlCharacter,
  parseAutoLaunchTags,
  repositoryAccessUnavailableDetail,
  sha256Hex,
  stableMachineDaemonId,
  withMachineSpawnHarness,
} from "@xmatrix/protocol";
import type { Context, Hono } from "hono";
import type { ContentfulStatusCode } from "hono/utils/http-status";
import { wakeAgentLaunchCoordinator } from "./agent-launch-coordinator-wake";
import { agentRunDelegationDenied } from "./agent-run-channel-delegation";
import { mintGitHubRepositoryToken } from "./app-connectors";
import { connectionUseRefused, getAppConnection } from "./apps";
import {
  InvalidAuthTokenError,
  hasBetterAuthConfig,
  mockAuthUserForToken,
  readBearerToken,
  verifyAuthToken,
  type AuthSession,
  type AuthUser,
} from "./auth";
import { admitAttempt, loginEmailAttemptLimits } from "./auth-attempt-limit";
import { SESSION_EXCHANGE_USER_MISMATCH } from "./auth-errors";
import { logAuthMetric } from "./auth-observability";
import { SESSION_LABELS, sessionLabel } from "./auth-sessions";
import {
  accessTokenSessionAlive,
  betterAuthHandlerErrorResponse,
  betterAuthRouteErrorStatus,
  createAuth,
  createBetterAuthSessionForUser,
  refreshBetterAuthSession,
  revokeBetterAuthSession,
  sendBetterAuthLoginOtp,
  verifyBetterAuthEmailOtp,
} from "./better-auth";
import { isTransientBetterAuthStatus } from "./better-auth-error-policy";
import { signMachineDaemonCredential, type MachineDaemonPrincipal } from "./connections/machine-daemon/auth";
import { crossSpaceRetryOwner } from "./cross-space-read";
import { appOrigin } from "./deployment-origins";
import { EMAIL_DELIVERY_CONFIGURATION_ERROR, EmailDeliveryConfigurationError, loginEmailErrorLog } from "./email-delivery";
import { failureResponse } from "./error-contract";
import { githubConnectReturnUrl, handoffGitHubConnectAuthorization, isGitHubConnectState } from "./github-connect-authorization";
import { githubRepositoryTokenRunRefusal, legacyUnboundRepositoryTokenEnabled } from "./github-repository-token-run-binding";
import { platformAdminForRequest } from "./index-routes-admin";
import { registerIndexRoutesAuthSpaceInstances } from "./index-routes-auth-space-instances";
import { registerIndexRoutesAuthSpaceManagement } from "./index-routes-auth-space-management";
import {
  applyMachineDaemonSpawnLaunchResult,
  dispatchMachineDaemonRunLifecycleReplica,
  machineSpawnRegistryEvidenceMatches,
} from "./index-routes-machine-daemon-admission";
import { registerMachineExecutionRoutes } from "./index-routes-machine-executions";
import { registerReplyRecoveryRoutes } from "./index-routes-reply-recovery";
import {
  LOGIN_RATE_LIMIT_PER_CLIENT,
  appendMachinePrincipal,
  authCorsPreflight,
  betterAuthRouteGroup,
  clientKey,
  getDeviceAuthBroker,
  hubOrigin,
  internalClientHeaders,
  jsonErrors,
  logBetterAuthHandlerMetrics,
  machineRouteIdentityMatches,
  parseCliRedirectUri,
  productCommandId,
  requestErrorResponse,
  requestFailure,
  requireAuth,
  requireHumanAuth,
  requireMachineDaemonAuth,
  withAuthCors,
} from "./index-shared";
import { launchTargetRepos } from "./launch-target-repositories";
import { machineDaemonControl } from "./machine-daemon-request";
import { machineHostnameObservation } from "./machine-hostname-observation";
import { listOwnerMachineDaemons, machineDaemonCommand, machineDatabase, machineRepository } from "./machines";
import { controlErrorResponse } from "./postgres-authority-http";
import { recordAgentLaunchStage } from "./postgres-observability";
import { listOwnerWorkspaces, workspaceRepository } from "./postgres-workspace-authority";
import { relayResponse } from "./private-response";
import { previewSpaceLaunch } from "./registration-launch-dispatch";
import { relayRuntimeCellNamed, relayRuntimeOwnerCellName, relayRuntimeSingleCell } from "./relay-authority-locator";
import { recordRunCheckout, runtimeRepository, updateAgentLaunch } from "./runtime";
import { RELAY_RUNTIME_MACHINE_DAEMON_WAIT_PATH } from "./runtime-transport/relay-runtime-product-paths";
import { getChannel, getSpace } from "./space-reads";
import type { Env } from "./types";
import { isXmatrixOwnedDirectory } from "./workspace-path-policy";

type AuthSpaceContext = Context<{ Bindings: Env }>;
const NO_STORE = { "cache-control": "no-store" };
const PRIVATE_NO_STORE = { "cache-control": "private, no-store" };

async function metricJson(
  c: AuthSpaceContext,
  routeGroup: string,
  status: ContentfulStatusCode,
  outcome: string,
  payload: Record<string, unknown>,
  extra?: { authProvider?: "better-auth" | "mock"; userId?: string },
): Promise<Response> {
  await logAuthMetric({ routeGroup, status, outcome, ...extra });
  return c.json(payload, status);
}

function err(c: AuthSpaceContext, error: string, status: ContentfulStatusCode = 400, headers?: Record<string, string>) {
  return c.json({ error }, status, headers);
}

async function dispatchLifecycle(
  c: AuthSpaceContext,
  principal: MachineDaemonPrincipal,
  outcome: { requestId: string; connectionEpoch: number },
  eventType: string,
  channelId: string,
  body: Record<string, unknown>,
  stopPurpose?: unknown,
) {
  return dispatchMachineDaemonRunLifecycleReplica({
    env: c.env, request: c.req.raw, principal, requestId: outcome.requestId,
    eventType, channelId, connectionEpoch: outcome.connectionEpoch, body,
    ...(stopPurpose !== undefined ? { stopPurpose } : {}),
  });
}

async function completeDaemonResult(
  c: AuthSpaceContext,
  principal: MachineDaemonPrincipal,
  internalPath: string,
  body: Record<string, unknown>,
  opts: { commandPrefix: string; eventType?: string; payload: Record<string, unknown> },
) {
  appendMachinePrincipal(new URL(internalPath, c.req.url), principal);
  const requestId = typeof body.requestId === "string" ? body.requestId : "";
  if (!requestId) return c.json({ error: "requestId is required" }, 400);
  const connectionEpoch = Number((body.relayLease as Record<string, unknown> | undefined)?.daemonEpoch);
  if (!machineSpawnRegistryEvidenceMatches(opts.payload, connectionEpoch)) {
    return c.json({ error: "Machine Daemon registry evidence does not match the command lease" }, 400);
  }
  const completed = await machineDaemonControl(c.env, principal, {
    commandId: `${opts.commandPrefix}:${requestId}`,
    action: "complete",
    controlId: requestId,
    eventType: opts.eventType,
    success: body.ok !== false,
    payload: opts.payload,
    relayLease: body.relayLease,
    connectionEpoch,
  });
  return { requestId, connectionEpoch, completed };
}

function boundedString(value: unknown, maxLength: number, checkControl = false): string | undefined {
  const normalized = typeof value === "string" ? value.trim() : "";
  if (!normalized || normalized.length > maxLength || (checkControl && hasControlCharacter(normalized))) return undefined;
  return normalized;
}

async function issuedSessionResponse(
  c: AuthSpaceContext,
  session: AuthSession,
  metrics: readonly { routeGroup: string; outcome: string }[],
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
  if (!machineRouteIdentityMatches(principal, {
    machineId: requestUrl.searchParams.get("machineId"),
    hostId: requestUrl.searchParams.get("hostId"),
  })) {
    return c.json({ error: "Machine Daemon credential does not match requested machine" }, 403);
  }
  appendMachinePrincipal(internalUrl, principal);
  return { principal, internalUrl, requestUrl, connectionEpoch: Number(requestUrl.searchParams.get("connectionEpoch")) };
}

function requestLocation(request: Request): string | undefined {
  const cf = (request as Request & { cf?: { city?: unknown; country?: unknown } }).cf;
  const place = [cf?.city, cf?.country].filter((part): part is string => typeof part === "string" && part.length > 0);
  return place.length ? place.join(", ") : undefined;
}

async function deviceAuthResponse(
  c: AuthSpaceContext,
  action: "start" | "approve" | "token" | "describe" | "decline",
  authorization?: string,
): Promise<Response> {
  const location = action === "start" ? requestLocation(c.req.raw) : undefined;
  const response = await getDeviceAuthBroker(c.env).fetch(new Request(new URL(`/internal/device-auth/${action}`, c.req.url).toString(), {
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

async function parseMachineDaemonRepoBody(c: AuthSpaceContext) {
  const body = (await c.req.json().catch(() => ({}))) as Record<string, unknown>;
  const str = (key: string) => (typeof body[key] === "string" ? (body[key] as string).trim() : "");
  return {
    channelId: str("channelId"), repository: str("repository"),
    runId: str("runId"), executionKey: str("executionKey"),
    deferCheckoutRecord: body.deferCheckoutRecord === true,
  };
}

async function loadDaemonRun(env: Env, principal: MachineDaemonPrincipal, runId: string) {
  return runtimeRepository(env).getRun({
    requestId: crypto.randomUUID(), runId, actorUserId: principal.ownerUserId, requireExecutionAccess: true,
  }).catch(controlErrorResponse);
}

export function registerIndexRoutesAuthSpace(app: Hono<{ Bindings: Env }>): void {
  registerMachineExecutionRoutes(app);
  registerReplyRecoveryRoutes(app);

  app.get("/", (c) => {
    const tag = c.env.CF_VERSION_METADATA?.tag?.trim() || "";
    const canonicalHub = hubOrigin(c.req.raw, c.env);
    return c.json({
      status: "ok", service: "xmatrix-hub", version: "0.6.0",
      deployment: { versionId: c.env.CF_VERSION_METADATA?.id?.trim() || null, revision: /^[0-9a-f]{40}$/u.test(tag) ? tag : null },
      hubUrl: canonicalHub, relayUrl: deriveHumanConnectionUrl(canonicalHub),
    });
  });

  app.get(HUB_ROUTES.login, (c) => {
    const redirectUrl = parseCliRedirectUri(c.req.query("redirect_uri") ?? null);
    if (!redirectUrl) return c.json({ error: "A valid loopback redirect_uri is required" }, 400);
    const loginUrl = new URL("/login", appOrigin(c.env));
    loginUrl.searchParams.set("cli_callback", redirectUrl.toString());
    loginUrl.searchParams.set("cli_state", c.req.query("state") || crypto.randomUUID());
    loginUrl.searchParams.set("cli_hub", hubOrigin(c.req.raw, c.env));
    return c.redirect(loginUrl.toString(), 302);
  });

  app.post(HUB_ROUTES.login, async (c) => {
    const body = (await c.req.json<{ email?: string; name?: string }>().catch(() => ({}))) as { email?: string };
    const email = body.email?.trim();
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return metricJson(c, "login_code_send", 400, "bad_email", { error: "A valid email is required" });
    }
    if (!await admitAttempt(c.env, [
      { key: `login:client:${await sha256Hex(clientKey(c.req.raw))}`, max: LOGIN_RATE_LIMIT_PER_CLIENT },
      ...await loginEmailAttemptLimits(email),
    ])) {
      return metricJson(c, "login_code_send", 429, "rate_limited", { error: "Too many login attempts. Try again later." });
    }
    try {
      await sendBetterAuthLoginOtp(c.env, email);
    } catch (error) {
      console.error("Failed to send login code", { routeGroup: "login_code_send", authProvider: "better-auth", error: loginEmailErrorLog(error) });
      if (error instanceof EmailDeliveryConfigurationError) {
        return metricJson(
          c, "login_code_send", 503, EMAIL_DELIVERY_CONFIGURATION_ERROR,
          { error: "Email delivery is not configured for login codes.", code: EMAIL_DELIVERY_CONFIGURATION_ERROR },
          { authProvider: "better-auth" },
        );
      }
      const status = betterAuthRouteErrorStatus(error);
      return metricJson(
        c, "login_code_send", status, isTransientBetterAuthStatus(status) ? "temporarily_unavailable" : "failed",
        { error: status >= 500 ? "Email delivery is temporarily unavailable." : "Failed to send login code" },
        { authProvider: "better-auth" },
      );
    }
    return metricJson(
      c, "login_code_send", 200, "sent",
      { success: true, message: "Check your email for the verification code" },
      { authProvider: "better-auth" },
    );
  });

  for (const [route, action] of [
    [HUB_ROUTES.device_start, "start"], [HUB_ROUTES.device_token, "token"],
    [HUB_ROUTES.device_describe, "describe"], [HUB_ROUTES.device_decline, "decline"],
  ] as const) {
    app.post(route, (c) => deviceAuthResponse(c, action));
  }
  app.post(HUB_ROUTES.device_approve, async (c) => {
    const authorization = c.req.header("authorization");
    if (!readBearerToken(authorization)) return metricJson(c, "device_approve", 401, "missing_token", { error: "Missing bearer token" });
    return deviceAuthResponse(c, "approve", authorization);
  });

  app.post(HUB_ROUTES.sign_out, async (c) => {
    const body = (await c.req.json<{ refreshToken?: unknown }>().catch(() => ({}))) as { refreshToken?: unknown };
    const refreshToken = typeof body.refreshToken === "string" ? body.refreshToken.trim() : "";
    if (!refreshToken) return err(c, "Refresh token is required");
    try {
      await revokeBetterAuthSession(c.env, refreshToken);
    } catch (error) {
      const failure = requestFailure(error);
      await logAuthMetric({ routeGroup: "sign_out", status: failure.status, outcome: "revoke_failed" });
      return failureResponse(failure);
    }
    return metricJson(c, "sign_out", 200, "revoked", { ok: true });
  });

  app.post(HUB_ROUTES.exchange_session, async (c) => {
    const token = readBearerToken(c.req.header("authorization"));
    if (!token) return metricJson(c, "exchange_session", 401, "missing_token", { error: "Missing bearer token" });
    let authUser: AuthUser;
    try {
      authUser = await verifyAuthToken(token, c.env);
      if (!await accessTokenSessionAlive(c.env, token)) throw new InvalidAuthTokenError();
    } catch (error) {
      const failure = requestFailure(error);
      await logAuthMetric({
        routeGroup: "exchange_session", status: failure.status,
        outcome: failure.status === 401 ? "invalid_token" : "verification_unavailable",
      });
      return failureResponse(failure);
    }
    if (mockAuthUserForToken(token, c.env)) {
      const canonicalHub = hubOrigin(c.req.raw, c.env);
      return metricJson(c, "session_created", 200, "exchange_session", {
        token, authProvider: "mock", user: authUser, hubUrl: canonicalHub, relayUrl: deriveHumanConnectionUrl(canonicalHub),
      }, { authProvider: "mock", userId: authUser.id });
    }
    try {
      const session = await createBetterAuthSessionForUser(c.env, authUser, sessionLabel(SESSION_LABELS.cli, c.req.header("user-agent")));
      return await issuedSessionResponse(c, session, [{ routeGroup: "session_created", outcome: "exchange_session" }]);
    } catch (error) {
      const message = error instanceof Error ? error.message : "Failed to exchange session";
      console.error("Failed to exchange CLI session", { routeGroup: "exchange_session", error: message });
      const isMismatch = message === SESSION_EXCHANGE_USER_MISMATCH;
      return metricJson(
        c, "exchange_session", isMismatch ? 409 : 500,
        isMismatch ? "session_exchange_user_mismatch" : "session_create_failed",
        { error: isMismatch ? message : "Failed to exchange session" },
        { userId: authUser.id },
      );
    }
  });

  app.post(HUB_ROUTES.otp_verify, async (c) => {
    const body = (await c.req.json<{ email?: string; token?: string }>().catch(() => ({}))) as { email?: string; token?: string };
    const email = body.email?.trim();
    const token = body.token?.trim();
    if (!email || !token) return metricJson(c, "otp_verify", 400, "bad_request", { error: "Email and OTP token are required" });
    try {
      const session = await verifyBetterAuthEmailOtp(c.env, email, token);
      return await issuedSessionResponse(c, session, [
        { routeGroup: "session_created", outcome: "otp_verify" },
        { routeGroup: "otp_verify", outcome: "verified" },
      ]);
    } catch (error) {
      const status = betterAuthRouteErrorStatus(error, 401);
      const transient = isTransientBetterAuthStatus(status);
      return metricJson(
        c, "otp_verify", status, transient ? "temporarily_unavailable" : "invalid_code",
        { error: transient ? "Authentication service is temporarily unavailable." : ((error as Error).message || "Invalid verification code") },
        { authProvider: "better-auth" },
      );
    }
  });

  app.post(HUB_ROUTES.refresh, async (c) => {
    const body = (await c.req.json<{ refreshToken?: string }>().catch(() => ({}))) as { refreshToken?: string };
    const refreshToken = body.refreshToken?.trim();
    if (!refreshToken) return metricJson(c, "refresh", 400, "bad_request", { error: "Refresh token is required" });
    try {
      const session = await refreshBetterAuthSession(c.env, refreshToken);
      return await issuedSessionResponse(c, session, [{ routeGroup: "session_reused", outcome: "refresh" }]);
    } catch (error) {
      const status = betterAuthRouteErrorStatus(error, 401);
      const transient = isTransientBetterAuthStatus(status);
      return metricJson(c, "refresh", status, transient ? "temporarily_unavailable" : "invalid_refresh", {
        error: transient ? "Authentication service is temporarily unavailable." : ((error as Error).message || "Failed to refresh session"),
        ...(transient ? { retryable: true } : {}),
      });
    }
  });

  app.get(HUB_ROUTES.me, (c) => jsonErrors(c, async () => {
    const authUser = await requireAuth(c.req.raw, c.env);
    const platformAdmin = await platformAdminForRequest(authUser, c.env);
    const canonicalHub = hubOrigin(c.req.raw, c.env);
    return c.json({
      user: authUser, hubUrl: canonicalHub, relayUrl: deriveHumanConnectionUrl(canonicalHub),
      capabilities: { platformAdmin },
    });
  }));

  app.all("/api/auth/*", async (c) => {
    if (c.req.method === "OPTIONS") return authCorsPreflight(c.req.raw, c.env);
    if (!hasBetterAuthConfig(c.env)) {
      await logAuthMetric({ routeGroup: betterAuthRouteGroup(c.req.path, 503), status: 503, outcome: "not_configured", authProvider: "better-auth" });
      return withAuthCors(c.json({ error: "Better Auth is not configured" }, 503), c.req.raw, c.env);
    }
    if (c.req.path === "/api/auth/callback/github" && isGitHubConnectState(c.req.query("state"))) {
      return handoffGitHubConnectAuthorization(c.env, c.req.raw).catch(() => c.redirect(githubConnectReturnUrl(c.env, "failed"), 302));
    }
    let response: Response;
    try {
      response = await createAuth(c.env).handler(c.req.raw);
    } catch (error) {
      console.error("Better Auth request failed", {
        routeGroup: betterAuthRouteGroup(c.req.path),
        error: error instanceof Error ? error.message : String(error),
      });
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
      .filter((ws) => typeof ws.canonicalCwd !== "string" || !isXmatrixOwnedDirectory(ws.canonicalCwd));
    const repos = await launchTargetRepos(c.env, spaceId, actingUserId);
    return c.json({ spaceId, ...repos, workspaces }, 200, PRIVATE_NO_STORE);
  }));

  app.post("/api/spaces/:spaceId/launch-preview", (c) => jsonErrors(c, async () => {
    const authUser = requireHumanAuth(await requireAuth(c.req.raw, c.env));
    const spaceId = c.req.param("spaceId");
    const raw = (await c.req.json().catch(() => null)) as Record<string, unknown> | null;
    if (!raw || typeof raw !== "object" || Array.isArray(raw)
        || Object.keys(raw).some((key) => !["body", "channelId", "askToStart", "tags"].includes(key))) {
      return err(c, "Invalid launch preview request");
    }
    if (typeof raw.body !== "string" || !raw.body.trim() || raw.body.length > 16_000) {
      return err(c, "body must be a non-empty string up to 16000 characters");
    }
    if (raw.channelId !== undefined && !boundedString(raw.channelId, 300, true)) {
      return err(c, "channelId must be a valid channel id");
    }
    if (raw.askToStart !== undefined && typeof raw.askToStart !== "boolean") return err(c, "askToStart must be a boolean");
    let tags;
    try { tags = parseAutoLaunchTags(raw.tags); }
    catch (error) { return err(c, error instanceof Error ? error.message : "Invalid launch tags"); }
    await getSpace(c.env, { spaceId, principal: { kind: "user", id: authUser.id } });
    return c.json(await previewSpaceLaunch(c.env, {
      actorUserId: authUser.id, spaceId, body: raw.body,
      ...(typeof raw.channelId === "string" ? { channelId: raw.channelId.trim() } : {}),
      ...(Object.keys(tags).length ? { tags } : {}),
      ...(raw.askToStart === true ? { askToStart: true } : {}),
    }), 200, PRIVATE_NO_STORE);
  }));

  app.get(HUB_ROUTES.machine_daemons, (c) => jsonErrors(c, async () => {
    const authUser = await requireAuth(c.req.raw, c.env);
    return c.json({ daemons: await listOwnerMachineDaemons(machineRepository(c.env), authUser.agentRun?.ownerUserId || authUser.id) });
  }));

  app.post(HUB_ROUTES.machine_daemon_credentials, (c) => jsonErrors(c, async () => {
    const owner = requireHumanAuth(await requireAuth(c.req.raw, c.env));
    const body = (await c.req.json().catch(() => ({}))) as Record<string, unknown>;
    const machineId = boundedString(body.machineId, 160, true);
    if (!machineId) return err(c, "machineId is required and must be a bounded identifier");
    const observations = machineObservations(c, body);
    if (observations instanceof Response) return observations;
    const { hostId, hostName, hostname } = observations;
    let adoptedMachineIds: string[] = [];
    if (Array.isArray(body.legacyMachineIds) && body.legacyMachineIds.length) {
      const adopted = await adoptLegacyMachineIds(machineDatabase(c.env), {
        requestId: crypto.randomUUID(), ownerUserId: owner.id, machineId,
        legacyMachineIds: body.legacyMachineIds, daemonId: stableMachineDaemonId,
      });
      adoptedMachineIds = [...adopted.adopted, ...adopted.reused];
    }
    const enrollKey = ["enroll", owner.id, machineId, hostId, hostName || "", hostname || ""].join(":");
    const enrolled = await machineDaemonCommand(c.env, {
      commandId: productCommandId(c.req.raw, "machine-daemon-control", enrollKey),
      action: "enroll", ownerUserId: owner.id, ownerEmail: owner.email, machineId, hostId, hostName, hostname,
      payload: { source: "credential-issuance" }, metadata: {}, capabilities: [], principal: { kind: "user", id: owner.id },
    });
    const enrolledDaemon = enrolled.daemon;
    if (!enrolledDaemon || typeof enrolledDaemon !== "object" || Array.isArray(enrolledDaemon)) {
      throw new Error("Authority returned an invalid enrolled Machine Daemon");
    }
    const daemonRecord = enrolledDaemon as Record<string, unknown>;
    const daemon = { ...daemonRecord, connectedAt: typeof daemonRecord.connectedAt === "string" ? daemonRecord.connectedAt : "" };
    const credential = await signMachineDaemonCredential(c.env, { ownerUserId: owner.id, ownerEmail: owner.email, machineId, hostId, hostName });
    return c.json({ credential, expiresInSeconds: 30 * 60, daemon, adoptedMachineIds });
  }));

  app.post(HUB_ROUTES.machine_daemon_migration_fence, (c) => jsonErrors(c, async () => {
    const owner = requireHumanAuth(await requireAuth(c.req.raw, c.env));
    const body = await c.req.json<Record<string, unknown>>();
    const machineId = boundedString(body.machineId, 160);
    const observations = machineObservations(c, body);
    if (observations instanceof Response) return observations;
    const { hostId, hostname } = observations;
    const artifactSha256 = boundedString(body.artifactSha256, 64);
    const transactionId = boundedString(body.transactionId, 200);
    const transactionNonce = boundedString(body.transactionNonce, 512);
    const fence = body.fence === true;
    const sourceConnectionEpoch = body.sourceConnectionEpoch;
    if (!machineId || !artifactSha256 || !transactionId || !transactionNonce
        || !/^[0-9a-f]{64}$/u.test(artifactSha256) || transactionNonce.length < 32
        || (fence && (!Number.isSafeInteger(sourceConnectionEpoch) || Number(sourceConnectionEpoch) < 1))) {
      return err(c, "Bridge migration request is invalid");
    }
    return c.json(await machineDaemonCommand(c.env, {
      commandId: productCommandId(c.req.raw, "machine-daemon-control", `${fence ? "migration-fence" : "migration-preflight"}:${transactionId}`),
      action: fence ? "migration_fence" : "migration_preflight", ownerUserId: owner.id, ownerEmail: owner.email,
      machineId, hostId, hostname,
      payload: { artifactSha256, transactionId, transactionNonce, ...(fence ? { sourceConnectionEpoch } : {}) },
      metadata: {}, capabilities: [], principal: { kind: "user", id: owner.id },
    }));
  }));

  app.get(HUB_ROUTES.machine_daemon_workspaces, (c) => jsonErrors(c, async () => {
    const principal = await requireMachineDaemonAuth(c.req.raw, c.env);
    return c.json({ workspaces: await listOwnerWorkspaces(workspaceRepository(c.env), principal.ownerUserId) });
  }));

  app.post(HUB_ROUTES.machine_daemon_github_repository_token, (c) => jsonErrors(c, async () => {
    const principal = await requireMachineDaemonAuth(c.req.raw, c.env);
    const { channelId, repository, runId, executionKey, deferCheckoutRecord } = await parseMachineDaemonRepoBody(c);
    if (!channelId) return err(c, "channelId is required");
    const target = githubRepositoryReference(repository);
    if (!target) return err(c, "repository must be owner/repo");
    if (runId || executionKey) {
      if (!runId || !executionKey) return err(c, "runId and executionKey are required together");
      const runResult = await loadDaemonRun(c.env, principal, runId);
      if (runResult instanceof Response) return err(c, "github_repository_token_run_unavailable", 403, NO_STORE);
      const refusal = githubRepositoryTokenRunRefusal(runResult.run as Record<string, unknown>, principal, {
        channelId, runId, executionKey, repository: target,
      });
      if (refusal) return err(c, refusal, 403, NO_STORE);
    } else if (!legacyUnboundRepositoryTokenEnabled(c.env)) {
      return err(c, "github_repository_token_requires_run", 403, NO_STORE);
    }
    const { channel } = await getChannel(c.env, { channelId, principal: { kind: "user", id: principal.ownerUserId } });
    const spaceId = (channel as { spaceId?: unknown }).spaceId;
    if (typeof spaceId !== "string" || !spaceId) return err(c, "channel is not bound to a Space", 409);

    const refuse = (reason: string) => c.json({
      code: REPOSITORY_ACCESS_UNAVAILABLE, error: repositoryAccessUnavailableDetail(`${target.owner}/${target.repo}`, reason),
    }, 409, NO_STORE);
    const usable = (await getAppConnection(c.env, {
      connectionId: `${spaceId}:github`, actorUserId: principal.ownerUserId, channelId, use: true, allowMissing: true,
    }).catch((error: unknown) => {
      if (connectionUseRefused(error)) return undefined;
      throw error;
    })) as { connection: { status?: unknown } | null } | undefined;
    if (!usable) return err(c, "github_repository_token_requires_member", 403, NO_STORE);
    if (!usable.connection) return refuse("github_not_connected");
    if (usable.connection.status !== "configured") return refuse("github_connection_not_configured");
    try {
      const grant = await mintGitHubRepositoryToken(c.env, usable.connection as any, target.owner, target.repo);
      if (runId && !deferCheckoutRecord) {
        const shown = recordRunCheckout(c.env, { runId, executionKey, actorUserId: principal.ownerUserId, repository: `${target.owner}/${target.repo}` });
        try { c.executionCtx.waitUntil(shown); } catch { await shown; }
      }
      return c.json(grant, 200, NO_STORE);
    } catch (error) {
      const reason = error instanceof Error ? error.message : "github_repository_token_failed";
      if (!/^github_[a-z0-9_]{1,80}$/u.test(reason) || /^github_api_(?:429|5\d\d)$/u.test(reason)) {
        return err(c, /^github_[a-z0-9_]{1,80}$/u.test(reason) ? reason : "github_repository_token_failed", 503, NO_STORE);
      }
      return refuse(reason);
    }
  }));

  app.post(HUB_ROUTES.machine_daemon_run_checkout, (c) => jsonErrors(c, async () => {
    const principal = await requireMachineDaemonAuth(c.req.raw, c.env);
    const { channelId, repository, runId, executionKey } = await parseMachineDaemonRepoBody(c);
    if (!channelId || !runId || !executionKey || !repository || repository.length > 300 || hasControlCharacter(repository)) {
      return err(c, "channelId, runId, executionKey, and repository are required");
    }
    const runResult = await loadDaemonRun(c.env, principal, runId);
    if (runResult instanceof Response) return err(c, "run_checkout_unavailable", 403, NO_STORE);
    const runRecord = runResult.run as Record<string, unknown>;
    const metadata = runRecord.metadata && typeof runRecord.metadata === "object" && !Array.isArray(runRecord.metadata)
      ? (runRecord.metadata as Record<string, unknown>) : {};
    if (runRecord.channelId !== channelId || (runRecord.status !== "starting" && runRecord.status !== "running")
        || metadata.executionKey !== executionKey || metadata.machineId !== principal.machineId) {
      return err(c, "run_checkout_forbidden", 403, NO_STORE);
    }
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
    const claimControl = async () => {
      const claimed = await machineDaemonControl(c.env, principal, {
        commandId: `daemon-claim-control:${principal.ownerUserId}:${principal.machineId}:${crypto.randomUUID()}`,
        action: "claim", connectionEpoch, payload: {},
        commandTypes: ["spawn", "stop", "cleanup", "request_resolve", ...(requestUrl.searchParams.get("replyRecovery") === "1" ? ["recover_reply"] : [])],
      });
      return ((claimed.commands as Array<{ payload: unknown }> | undefined) || []).map((item) => withMachineSpawnHarness(item.payload));
    };
    let commands = await claimControl();
    const boundedWaitMs = Math.min(25_000, Math.max(1, Number(waitMs) || 25_000));
    if (commands.length === 0 && waitMode === "signal_v1") {
      const ownerCell = relayRuntimeOwnerCellName(principal.ownerUserId);
      await (ownerCell ? relayRuntimeCellNamed(c.env, ownerCell) : relayRuntimeSingleCell(c.env)).fetch(new Request(
        `https://relay-runtime${RELAY_RUNTIME_MACHINE_DAEMON_WAIT_PATH}`, {
          method: "POST", headers: { "content-type": "application/json" },
          body: JSON.stringify({ ownerUserId: principal.ownerUserId, machineId: principal.machineId, hostId: principal.hostId, waitMs: boundedWaitMs }),
        },
      )).catch(() => undefined);
      commands = await claimControl();
    }
    return c.json({ commands });
  }));

  app.post(HUB_ROUTES.daemon_command_lease_renew, async (c) => {
    let admissionStarted: number | undefined;
    try {
      const principal = await requireMachineDaemonAuth(c.req.raw, c.env);
      const body = (await c.req.json().catch(() => ({}))) as Record<string, unknown>;
      const requestId = typeof body.requestId === "string" ? body.requestId.trim() : "";
      if (!requestId) return c.json({ error: "requestId is required" }, 400);
      const launchId = typeof body.launchId === "string" ? body.launchId.trim() : "";
      const channelId = typeof body.channelId === "string" ? body.channelId.trim() : "";
      if ((launchId && !channelId) || (channelId && !launchId)) {
        return c.json({ error: "launchId and channelId must be supplied together" }, 400);
      }
      if (launchId) admissionStarted = performance.now();
      const relayLease = body.relayLease as Record<string, unknown> | undefined;
      const renewed = await machineDaemonControl(c.env, principal, {
        commandId: `daemon-renew:${crypto.randomUUID()}`, action: "renew", controlId: requestId,
        leaseMs: 60_000, payload: {}, relayLease, connectionEpoch: Number(relayLease?.daemonEpoch),
      });
      if (launchId && channelId) {
        await updateAgentLaunch(c.env, { launchId, channelId, actorUserId: principal.ownerUserId, state: "admitted" });
        recordAgentLaunchStage({ env: c.env, stage: "daemon_admit", outcome: "ok", durationMs: performance.now() - admissionStarted! });
      }
      return c.json({ ok: true, leaseUntil: renewed.leaseUntil });
    } catch (error) {
      if (admissionStarted !== undefined) {
        recordAgentLaunchStage({ env: c.env, stage: "daemon_admit", outcome: "error", durationMs: performance.now() - admissionStarted });
      }
      return requestErrorResponse(c, error);
    }
  });

  app.post(HUB_ROUTES.daemon_spawn_result, (c) => jsonErrors(c, async () => {
    const principal = await requireMachineDaemonAuth(c.req.raw, c.env);
    const body = (await c.req.json().catch(() => ({}))) as Record<string, unknown>;
    const payload = { ...body, type: "machine_spawn_result" };
    const outcome = await completeDaemonResult(c, principal, "/internal/daemon/spawn-result", body, {
      commandPrefix: "daemon-complete-spawn", eventType: "machine_spawn_result", payload,
    });
    if (outcome instanceof Response) return outcome;
    const lifecycleChannelId = typeof outcome.completed.runLifecycleChannelId === "string"
      ? outcome.completed.runLifecycleChannelId : typeof body.channelId === "string" ? body.channelId : "";
    if (lifecycleChannelId && typeof body.runId === "string" && body.runId) {
      await dispatchLifecycle(c, principal, outcome, "machine_spawn_result", lifecycleChannelId, payload);
    }
    await applyMachineDaemonSpawnLaunchResult({ env: c.env, principal, body: payload });
    return c.json({ ok: true });
  }));

  app.post(HUB_ROUTES.daemon_control_result, (c) => jsonErrors(c, async () => {
    const principal = await requireMachineDaemonAuth(c.req.raw, c.env);
    const body = (await c.req.json().catch(() => ({}))) as Record<string, unknown>;
    if (!machineRouteIdentityMatches(principal, body)) {
      return err(c, "Machine Daemon credential does not match control result machine", 403);
    }
    const eventType = typeof body.type === "string" ? body.type : "";
    const outcome = await completeDaemonResult(c, principal, "/internal/daemon/control-result", body, {
      commandPrefix: "daemon-complete-control", eventType: eventType || undefined, payload: body,
    });
    if (outcome instanceof Response) return outcome;
    const { completed } = outcome;
    const runLifecycleChannelId = typeof completed.runLifecycleChannelId === "string" ? completed.runLifecycleChannelId : "";
    const runId = typeof body.runId === "string" ? body.runId : "";
    await applyMachineDaemonSpawnLaunchResult({ env: c.env, principal, body });
    if (runLifecycleChannelId && runId && eventType === "machine_spawn_result") {
      await dispatchLifecycle(c, principal, outcome, eventType, runLifecycleChannelId, body);
    }
    if (completed.runTerminalReportRecorded === true) {
      if (runLifecycleChannelId) await wakeAgentLaunchCoordinator(c.env, runLifecycleChannelId, ["runTerminal", "reborn"]);
    } else if (runLifecycleChannelId && runId && (eventType === "machine_run_exited" || eventType === "machine_stop_result")) {
      await dispatchLifecycle(c, principal, outcome, eventType, runLifecycleChannelId, body, completed.runLifecycleStopPurpose);
      if (eventType === "machine_stop_result" && completed.runLifecycleStopPurpose === "reborn-predecessor") {
        await wakeAgentLaunchCoordinator(c.env, runLifecycleChannelId, ["reborn"]);
      } else if (eventType === "machine_stop_result") {
        await wakeAgentLaunchCoordinator(c.env, runLifecycleChannelId, ["registrationStop"]).catch(() => undefined);
      }
    }
    return c.json({ ok: true });
  }));

  registerIndexRoutesAuthSpaceInstances(app);
  registerIndexRoutesAuthSpaceManagement(app);
}
