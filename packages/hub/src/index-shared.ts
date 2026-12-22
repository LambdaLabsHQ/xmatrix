import { PRIVATE_JSON_HEADERS, privateJsonResponse } from "./private-json-response";
import { unexpectedRequestFailureContext } from "./durable-object-request-failure";
import { internalCallerOf } from "./internal-caller";
import type { Context } from "hono";
import type { ContentfulStatusCode } from "hono/utils/http-status";
import { agentBillingReadRoute, BillingReadAccessDenied } from "./billing-read-access";
import { EmailDeliveryConfigurationError, sendEmail } from "./email-delivery";
import {
  parseRestrictedChannelContentScope, AGENT_RUN_PERMISSION_CHANNEL_ATTACHMENTS_WRITE,
  hmacBytes, timingSafeEqual, type AgentRunPermission, spaceVisibilityScope, type ChannelAppMention,
} from "@xmatrix/protocol";
import {
  buildInferredAppMentionJson, buildProductCommandIdMbt, buildSpaceInviteEmailJson,
  evaluateAgentRunHttpRouteMbt, extractRouteReportIdsJson,
  isLoopbackHostMbt, isValidBlobVisibilityScopeMbt, isValidRelayChannelIdMbt,
  matchKnownAppMentionMbt, mergeVaryHeaderMbt,
  normalizeInviteEmailsJson, parseLeadingAppMentionTokenMbt, planAuthCorsHeadersJson,
  planPrivateUploadScopeCheckMbt, planRelayR2PrivateErrorJson, planRequestFailureJson,
  resolveClientKeyMbt, trimHubOriginMbt,
} from "#mbt/runtime_transport_tail";
import { appOrigins, browserAuthBaseUrl, hubAuthOrigins } from "./deployment-origins";
import type { Env } from "./types";
import { getLocatedDurableObjectStub, relayRuntimeSingleCell } from "./relay-authority-locator";
import { LIVE_RUN_PRINCIPAL_FIELDS, liveRunIsAdmitted, snapshotLiveRunFromProductGateway } from "./live-run-admission";
import { getAppConnectorProvider } from "./app-connectors";
import { InvalidAuthTokenError, readBearerToken, verifySignedAuthTokenOnly, type AgentRunPrincipal, type AuthUser } from "./auth";
import { accountIdentityRevoked } from "./account-identity-status";
import { MachineDaemonCredentialError } from "./connections/machine-daemon/credential-failure";
export { betterAuthRouteGroup, logBetterAuthHandlerMetrics } from "./auth-observability";
import { verifyMachineDaemonCredential, type MachineDaemonPrincipal } from "./connections/machine-daemon/auth";
import type { RelayR2UploadPrincipal } from "./relay-r2-upload-private-api";
import { agentRunUploadScopeId } from "./agent-run-upload-scope";
import { base64UrlDecode, base64UrlEncodeValue } from "./relay-v2-primitives";
export { base64UrlDecode };
import { AgentRunDelegationError, requireAgentRunChannelDelegation } from "./agent-run-channel-delegation";
import { reportError, type ErrorReportContext } from "@xmatrix/protocol/error-reporting";
import { AgentChannelAccessError, ControlError } from "@xmatrix/db";
import { domainFailure, failureResponse, transientFailure, type RequestFailure } from "./error-contract";
import { shieldJson, unshieldValue } from "./mbt-json";
import { runtimeRepository } from "./runtime-repository";
import { getChannel, getSpace } from "./space-reads";
export { privateResponse } from "./private-response";
export { transientError } from "./error-contract";
export { readBoundedRequestBody } from "./request-body";

export const MAX_INVITE_EMAILS_PER_REQUEST = 100;
export const LOGIN_RATE_LIMIT_PER_CLIENT = 20;
export const CLIENT_METRIC_RATE_LIMIT = 60;
export const CLIENT_METRIC_RATE_WINDOW_MS = 60_000;
export const CLIENT_METRIC_RATE_MAX_PRINCIPALS = 10_000;
export const INSTANCE_ABANDON_RESULT_TIMEOUT_MS = 20_000;
export const clientMetricRateLimits = new Map<string, number[]>();
const ADMIN_TOKEN_MIN_LENGTH = 32;

export class AuthFailure extends Error { readonly name = "AuthFailure"; }
export class PermissionFailure extends Error { readonly name = "PermissionFailure"; }

export type InviteEmailRequest = {
  emails?: string[]; role?: "admin" | "member" | "viewer"; workspaceName?: string;
  channelCount?: number; messageCount?: number; historyMode?: "free" | "all";
};
export type AdminInviteEmailRequest = InviteEmailRequest & { spaceId?: string; source?: string; nameIncludes?: string };
export type SpaceInviteEmailPayload = {
  inviteUrl: string; spaceName: string; role: string; workspaceName?: string;
  channelCount?: number; messageCount?: number; historyMode?: "free" | "all";
};

export function hubOrigin(request: Request, env?: Pick<Env, "HUB_URL">): string {
  const configured = trimHubOriginMbt(env?.HUB_URL ?? "");
  if (configured) return configured;
  const url = new URL(request.url);
  return `${url.protocol}//${url.host}`;
}

export function connectorHubOrigin(env: Pick<Env, "HUB_URL">, request: Request): string { return hubOrigin(request, env); }
export function normalizeOrigin(value: string): string | null { try { return new URL(value).origin; } catch { return null; } }

export function authCorsOrigin(request: Request, env: Env): string | null {
  const origin = request.headers.get("origin");
  const normalizedOrigin = origin ? normalizeOrigin(origin) : null;
  if (!normalizedOrigin) return null;
  const allowed = new Set(
    [...appOrigins(env), browserAuthBaseUrl(env), ...hubAuthOrigins(env)]
      .map(normalizeOrigin).filter((v): v is string => Boolean(v)),
  );
  return allowed.has(normalizedOrigin) ? normalizedOrigin : null;
}

export function appendVary(headers: Headers, value: string) { headers.set("vary", mergeVaryHeaderMbt(headers.get("vary") ?? "", value)); }

export function setAuthCorsHeaders(headers: Headers, request: Request, env: Env) {
  const plan = JSON.parse(planAuthCorsHeadersJson(
    authCorsOrigin(request, env) ?? "", request.headers.get("access-control-request-headers") ?? "", headers.get("vary") ?? "",
  )) as { apply: false } | { apply: true; origin: string; allowMethods: string; allowHeaders: string; maxAge: string; vary: string };
  if (!plan.apply) return;
  headers.set("access-control-allow-origin", plan.origin);
  headers.set("access-control-allow-credentials", "true");
  headers.set("access-control-allow-methods", plan.allowMethods);
  headers.set("access-control-allow-headers", plan.allowHeaders);
  headers.set("access-control-max-age", plan.maxAge);
  headers.set("vary", plan.vary);
}

export function authCorsPreflight(request: Request, env: Env): Response {
  const headers = new Headers();
  setAuthCorsHeaders(headers, request, env);
  return new Response(null, { status: 204, headers });
}

export function withAuthCors(response: Response, request: Request, env: Env): Response {
  const headers = new Headers(response.headers);
  setAuthCorsHeaders(headers, request, env);
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
}

export function normalizeInviteEmails(emails: unknown): string[] {
  if (!Array.isArray(emails)) return [];
  const enc = shieldJson(emails);
  return unshieldValue(JSON.parse(normalizeInviteEmailsJson(enc.json)) as string[], enc.shielded);
}

export function buildSpaceInviteEmail(payload: SpaceInviteEmailPayload) {
  const enc = shieldJson(payload);
  return unshieldValue(JSON.parse(buildSpaceInviteEmailJson(enc.json)) as { subject: string; text: string; html: string }, enc.shielded);
}

export async function signGitHubAppState(payload: Record<string, unknown>, secret: string): Promise<string> {
  const encodedPayload = base64UrlEncodeValue(JSON.stringify(payload));
  return `${encodedPayload}.${base64UrlEncodeValue(await hmacBytes("SHA-256", secret, encodedPayload))}`;
}

export async function verifyGitHubAppState(state: string, secret: string): Promise<Record<string, unknown> | undefined> {
  const [encodedPayload, signature] = state.split(".");
  if (!encodedPayload || !signature) return undefined;
  const parsed = JSON.parse(base64UrlDecode(encodedPayload)) as Record<string, unknown>;
  if (!timingSafeEqual(await signGitHubAppState(parsed, secret), state)) return undefined;
  return (typeof parsed.expiresAt === "number" ? parsed.expiresAt : 0) >= Date.now() ? parsed : undefined;
}

export async function sendSpaceInviteEmails(env: Env, emails: string[], payload: SpaceInviteEmailPayload) {
  if (!env.SEND_EMAIL) throw new EmailDeliveryConfigurationError({ providerMessage: "Cloudflare Email Sending binding SEND_EMAIL is not configured" });
  const message = buildSpaceInviteEmail(payload);
  const sent: string[] = [];
  const failed: Array<{ email: string; error: string }> = [];
  for (const email of emails) {
    try { await sendEmail(env, email, message); sent.push(email); }
    catch (error) { failed.push({ email, error: error instanceof Error ? error.message : "Failed to send email" }); }
  }
  return { sent, failed };
}

export function parseCliRedirectUri(value: string | null): URL | null {
  if (!value) return null;
  try { const u = new URL(value); return u.protocol === "http:" && isLoopbackHostMbt(u.hostname) ? u : null; } catch { return null; }
}

export async function requireAuth(request: Request, env: Env) {
  const auth = await requireSignedAuthWithRevocation(request, env);
  await auth.assertNotRevoked();
  return auth.user;
}

export async function requireSignedAuthWithRevocation(
  request: Request, env: Env,
): Promise<{ readonly user: AuthUser; readonly assertNotRevoked: () => Promise<void> }> {
  const internal = internalCallerOf(request);
  if (internal) return { user: internal, assertNotRevoked: async () => {} };
  const token = readBearerToken(request.headers.get("authorization"));
  if (!token) throw new AuthFailure("Missing bearer token");
  let user: AuthUser;
  let skipRevocationCheck = false;
  try { ({ user, skipRevocationCheck } = await verifySignedAuthTokenOnly(token, env)); }
  catch (error) { if (error instanceof InvalidAuthTokenError) throw new AuthFailure(error.message); throw error; }
  if (user.agentRun && !agentRunHttpRouteAllowed(request, user.agentRun)) {
    throw new AuthFailure("This API is not available to Agent run principals");
  }
  if (skipRevocationCheck) return { user, assertNotRevoked: async () => {} };
  const revocationPromise = accountIdentityRevoked(env, user.agentRun?.ownerUserId ?? user.id).then(
    (revoked) => ({ ok: true as const, revoked }), (error: unknown) => ({ ok: false as const, error }),
  );
  return {
    user,
    assertNotRevoked: async () => {
      const outcome = await revocationPromise;
      if (!outcome.ok) throw outcome.error;
      if (outcome.revoked) throw new AuthFailure("Invalid or expired auth token");
    },
  };
}

export async function requireMachineDaemonAuth(request: Request, env: Env): Promise<MachineDaemonPrincipal> {
  const token = readBearerToken(request.headers.get("authorization"));
  if (!token) throw new AuthFailure("Missing Machine Daemon bearer credential");
  try { return await verifyMachineDaemonCredential(token, env); }
  catch (error) { if (!(error instanceof MachineDaemonCredentialError)) throw error; throw new AuthFailure("Invalid or expired Machine Daemon credential"); }
}

export function machineRouteIdentityMatches(principal: MachineDaemonPrincipal, values: { machineId?: unknown; hostId?: unknown }): boolean {
  const requested = typeof values.machineId === "string" ? values.machineId.trim() : "";
  return !requested || requested === principal.machineId;
}

export function appendMachinePrincipal(url: URL, principal: MachineDaemonPrincipal) {
  url.searchParams.set("userId", principal.ownerUserId);
  url.searchParams.set("email", principal.ownerEmail);
  url.searchParams.set("machineId", principal.machineId);
  url.searchParams.set("hostId", principal.hostId);
  if (principal.hostName) url.searchParams.set("hostName", principal.hostName);
}

export function agentRunHttpRouteAllowed(request: Request, principal: AgentRunPrincipal): boolean {
  if (agentBillingReadRoute(request, principal)) return true;
  const verdict = evaluateAgentRunHttpRouteMbt(
    request.method, new URL(request.url).pathname, Boolean(principal.permissions?.includes(AGENT_RUN_PERMISSION_CHANNEL_ATTACHMENTS_WRITE)),
  );
  if (verdict === "allow") return true;
  if (verdict.startsWith("check_transfer:")) {
    try { return decodeURIComponent(verdict.slice("check_transfer:".length)) === principal.channelId; } catch { return false; }
  }
  return false;
}

export function requireHumanAuth(user: AuthUser): AuthUser {
  if (user.agentRun) throw new AuthFailure("A human session is required");
  return user;
}

export async function requireAgentRunPermission(env: Env, user: AuthUser, permission: AgentRunPermission, channelId?: string): Promise<AgentRunPrincipal> {
  const principal = user.agentRun;
  if (!principal || !principal.permissions.includes(permission)) throw new PermissionFailure("This Agent Run does not have the required persistent permission");
  if (channelId !== undefined && channelId !== principal.channelId) throw new PermissionFailure("Agent Run permission is limited to its birth channel");
  await requireRunStillAdmitted(env, principal, "Agent Run permission is no longer active");
  return principal;
}

export async function requireLiveAgentRun(env: Env, user: AuthUser): Promise<AgentRunPrincipal> {
  if (!user.agentRun) throw new PermissionFailure("A live Agent Run is required");
  await requireRunStillAdmitted(env, user.agentRun, "Agent Run is no longer active");
  return user.agentRun;
}

async function requireRunStillAdmitted(env: Env, principal: AgentRunPrincipal, inactive: string): Promise<void> {
  const runResult = await runtimeRepository(env).getRun({
    requestId: crypto.randomUUID(), runId: principal.runId, actorUserId: principal.ownerUserId,
  }).catch(() => undefined);
  if (!runResult || !liveRunIsAdmitted(
    snapshotLiveRunFromProductGateway(runResult.run as Record<string, unknown>),
    { agentId: principal.agentId, channelId: principal.channelId, executionKey: principal.executionKey, machineId: principal.machineId, hostId: principal.hostId, instanceId: principal.instanceId },
    LIVE_RUN_PRINCIPAL_FIELDS,
  )) {
    throw new PermissionFailure(inactive);
  }
}

export async function privateUploadAuthorization(env: Env, user: AuthUser, requestedScopeId?: string): Promise<{ principal: RelayR2UploadPrincipal; expectedScopeId?: string }> {
  if (!user.agentRun) return { principal: { kind: "user", id: user.id } };
  const principal = await requireAgentRunPermission(env, user, AGENT_RUN_PERMISSION_CHANNEL_ATTACHMENTS_WRITE);
  if (requestedScopeId) {
    const check = planPrivateUploadScopeCheckMbt(requestedScopeId, spaceVisibilityScope(principal.spaceId));
    if (check === "invalid") throw new PermissionFailure("Blob visibility scope is invalid");
    try { await requireAgentRunChannelDelegation(env, principal, [check.slice(3) || undefined]); }
    catch (error) {
      if (error instanceof AgentRunDelegationError || error instanceof AgentChannelAccessError) throw new PermissionFailure("This Agent Run cannot write to that Channel");
      throw error;
    }
    return { principal: { kind: "agent", id: principal.agentId }, expectedScopeId: requestedScopeId };
  }
  const channel = await getChannel(env, { channelId: principal.channelId, principal: { kind: "user", id: principal.ownerUserId } })
    .then(({ channel: found }) => found as Record<string, unknown>, () => undefined);
  return { principal: { kind: "agent", id: principal.agentId }, expectedScopeId: agentRunUploadScopeId(principal.channelId, channel) };
}

export function actorUserId(user: AuthUser): string { return user.agentRun?.ownerUserId || user.id; }

export function requireAdmin(request: Request, env: Env) {
  const expected = env.XMATRIX_ADMIN_TOKEN?.trim() ?? "";
  const token = readBearerToken(request.headers.get("authorization"));
  if (expected.length < ADMIN_TOKEN_MIN_LENGTH || !token || !timingSafeEqual(token, expected)) throw new AuthFailure("Missing or invalid admin token");
}

export function relayR2PrivateErrorResponse(error: unknown, context?: () => ErrorReportContext): Response {
  const failure = requestFailure(error, context);
  if (error instanceof ControlError) return failureResponse(failure, PRIVATE_JSON_HEADERS);
  const plan = JSON.parse(planRelayR2PrivateErrorJson(
    failure.status, String(failure.body.error ?? ""), typeof failure.body.reference === "string" ? failure.body.reference : "",
  )) as { status: number; body: Record<string, unknown> };
  return plan.status === 401 || plan.status === 403
    ? privateJsonResponse(plan.body, plan.status)
    : failureResponse({ ...failure, body: plan.body as RequestFailure["body"] }, PRIVATE_JSON_HEADERS);
}

export function requestErrorStatus(error: unknown): ContentfulStatusCode { return requestFailure(error).status as ContentfulStatusCode; }

export function requestFailure(error: unknown, context?: () => ErrorReportContext): RequestFailure {
  if (error instanceof ControlError) return domainFailure(error);
  const message = (error as Error | undefined)?.message ?? "";
  if (error instanceof AuthFailure || message === "Invalid or expired auth token") return JSON.parse(planRequestFailureJson("auth", message, "")) as RequestFailure;
  if (error instanceof PermissionFailure || error instanceof BillingReadAccessDenied) return JSON.parse(planRequestFailureJson("permission", message, "")) as RequestFailure;
  const transient = transientFailure(error, context);
  if (transient) return transient;
  const reference = reportError(error, unexpectedRequestFailureContext(error, context));
  return JSON.parse(planRequestFailureJson("internal", "", reference ?? "")) as RequestFailure;
}

export function routeReportContext(c: Context): ErrorReportContext {
  return { operation: `${c.req.method} ${c.req.routePath}`, ids: JSON.parse(extractRouteReportIdsJson(JSON.stringify(c.req.param() ?? {}))) as Record<string, string> };
}

export function requestErrorResponse(c: Context, error: unknown): Response {
  const failure = requestFailure(error, () => routeReportContext(c));
  return c.json(failure.body, failure.status as ContentfulStatusCode, failure.headers);
}

export async function jsonErrors(c: Context, work: () => Promise<Response>): Promise<Response> {
  try { return await work(); } catch (error) { return requestErrorResponse(c, error); }
}

export async function spaceResponse(c: Context<{ Bindings: Env }>, spaceId: string, userId: string): Promise<Response> {
  return c.json({ space: await getSpace(c.env, { spaceId, principal: { kind: "user", id: userId } }) });
}

export function requireBlobVisibilityScope(visibilityScopeId: string): void {
  try { if (parseRestrictedChannelContentScope(visibilityScopeId)) return; } catch { throw new PermissionFailure("Blob visibility scope is invalid"); }
  if (!isValidBlobVisibilityScopeMbt(visibilityScopeId)) throw new PermissionFailure("Blob visibility scope is invalid");
}

export async function relayVisibilityScopeIdFromRequest(request: Request): Promise<string> {
  let value: unknown;
  try { value = (await request.clone().json() as Record<string, unknown>).visibilityScopeId; } catch { throw new PermissionFailure("Blob visibility scope is invalid"); }
  if (typeof value !== "string") throw new PermissionFailure("Blob visibility scope is invalid");
  return value;
}

export async function relayChannelIdFromRequest(request: Request): Promise<string> {
  let value: unknown;
  try { value = (await request.clone().json() as Record<string, unknown>).channelId; } catch { throw new PermissionFailure("Channel authority route is invalid"); }
  if (typeof value !== "string" || !isValidRelayChannelIdMbt(value)) throw new PermissionFailure("Channel authority route is invalid");
  return value;
}

export function getRelayRuntime(env: Env) { return relayRuntimeSingleCell(env); }

export function productCommandId(request: Request, family: string, stableId?: string): string {
  return buildProductCommandIdMbt(family, stableId ?? "", request.headers.get("x-xmatrix-idempotency-key") ?? "", request.headers.get("x-request-id") ?? "", crypto.randomUUID());
}

export function inferLeadingAppConnectorMention(body: string): { body: string; mention: ChannelAppMention } | undefined {
  const leading = parseLeadingAppMentionTokenMbt(body);
  if (!leading.found) return undefined;
  const provider = getAppConnectorProvider(leading.appId);
  if (!provider) return undefined;
  const action = leading.actionId ? provider.actions.find((c) => c.id.toLowerCase() === leading.actionId) : undefined;
  return JSON.parse(buildInferredAppMentionJson(
    leading.canonicalToken, provider.id, provider.name, provider.status, leading.actionId, action?.label ?? "", leading.shieldedBody,
  )) as { body: string; mention: ChannelAppMention };
}

export function shieldKnownLeadingAppMention(body: string, appMentions: ChannelAppMention[]): string {
  const leading = parseLeadingAppMentionTokenMbt(body);
  if (!leading.found || !getAppConnectorProvider(leading.appId)) return body;
  return matchKnownAppMentionMbt(leading.appId, leading.actionId, JSON.stringify(appMentions)) ? leading.shieldedBody : body;
}

export function channelAppMentionsForPublicMessage(
  body: string | undefined, appMentions: ChannelAppMention[] | undefined,
): { body: string | undefined; appMentions: ChannelAppMention[] | undefined } {
  if (appMentions?.length && body) return { body: shieldKnownLeadingAppMention(body, appMentions), appMentions };
  if (appMentions?.length || !body) return { body, appMentions };
  const inferred = inferLeadingAppConnectorMention(body);
  return inferred ? { body: inferred.body, appMentions: [inferred.mention] } : { body, appMentions };
}

export function clientKey(request: Request): string {
  return resolveClientKeyMbt(request.headers.get("cf-connecting-ip") ?? "", request.headers.get("x-forwarded-for") ?? "");
}

export function internalClientHeaders(request: Request, headers?: HeadersInit): HeadersInit { return { ...headers, "x-client-key": clientKey(request) }; }
export function getDeviceAuthBroker(env: Env) { return getLocatedDurableObjectStub(env.DEVICE_AUTH, "default", env); }
