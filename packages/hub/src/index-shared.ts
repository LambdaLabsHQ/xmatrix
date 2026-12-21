import { PRIVATE_JSON_HEADERS, privateJsonResponse } from "./private-json-response";
import { unexpectedRequestFailureContext } from "./durable-object-request-failure";
import { internalCallerOf } from "./internal-caller";
import type { Context } from "hono";
import type { ContentfulStatusCode } from "hono/utils/http-status";
import { agentBillingReadRoute, BillingReadAccessDenied } from "./billing-read-access";
import { EmailDeliveryConfigurationError, escapeHtml, sendEmail } from "./email-delivery";
import {
  parseRestrictedChannelContentScope,
  AGENT_RUN_PERMISSION_CHANNEL_ATTACHMENTS_WRITE,
  HUB_ROUTES,
  hmacBytes,
  timingSafeEqual,
  type AgentRunPermission,
  spaceVisibilityScope,
  trimEnd,
} from "@xmatrix/protocol";
import type {
  ChannelAppMention,
} from "@xmatrix/protocol";
import { appOrigins, browserAuthBaseUrl, hubAuthOrigins } from "./deployment-origins";
import type { Env } from "./types";
import { relayRuntimeSingleCell } from "./relay-authority-locator";
import {
  LIVE_RUN_PRINCIPAL_FIELDS,
  liveRunIsAdmitted,
  snapshotLiveRunFromProductGateway,
} from "./live-run-admission";
import {
  getAppConnectorProvider,
} from "./app-connectors";
import {
  InvalidAuthTokenError,
  readBearerToken,
  verifySignedAuthTokenOnly,
  type AgentRunPrincipal,
  type AuthUser,
} from "./auth";
import { accountIdentityRevoked } from "./account-identity-status";
import { MachineDaemonCredentialError } from "./connections/machine-daemon/credential-failure";
export { betterAuthRouteGroup, logBetterAuthHandlerMetrics } from "./auth-observability";
import {
  machineDaemonCommandPrincipal,
  verifyMachineDaemonCredential,
  type MachineDaemonPrincipal,
} from "./connections/machine-daemon/auth";
import {
  RELAY_R2_BLOB_REF_PATH,
  RELAY_R2_BLOB_REF_RELEASE_PATH,
  RELAY_R2_UPLOAD_INTENT_PATH,
  type RelayR2UploadPrincipal,
} from "./relay-r2-upload-private-api";
import {
  RELAY_V2_MESSAGE_ATTACHMENT_PRODUCT_MEDIA_PATH,
} from "./relay-r2-private-api";
import { agentRunUploadScopeId } from "./agent-run-upload-scope";
import { base64UrlEncodeValue } from "./relay-v2-primitives";
import { AgentRunDelegationError, requireAgentRunChannelDelegation } from "./agent-run-channel-delegation";
import { reportError, type ErrorReportContext } from "@xmatrix/protocol/error-reporting";
import { AgentChannelAccessError, ControlError } from "@xmatrix/db";
import { domainFailure, failureResponse, transientFailure, type RequestFailure } from "./error-contract";
import { machineDaemonCommand } from "./machines";
import { machineRunLifecycleReport } from "./machine-run-lifecycle-report";
import { runtimeRepository } from "./runtime";
import { getChannel, getSpace } from "./spaces";
export { privateResponse } from "./private-response";
export { transientError } from "./error-contract";

export const LOOPBACK_HOSTS = new Set(["127.0.0.1", "localhost", "::1", "[::1]"]);
export const MAX_INVITE_EMAILS_PER_REQUEST = 100;
export const LOGIN_RATE_LIMIT_PER_CLIENT = 20;
export const CLIENT_METRIC_RATE_LIMIT = 60;
export const CLIENT_METRIC_RATE_WINDOW_MS = 60_000;
export const CLIENT_METRIC_RATE_MAX_PRINCIPALS = 10_000;
export const AUTH_CORS_ALLOW_METHODS = "GET, POST, OPTIONS";
export const AUTH_CORS_ALLOW_HEADERS = "authorization, content-type";
export const INSTANCE_ABANDON_RESULT_TIMEOUT_MS = 20_000;
export const clientMetricRateLimits = new Map<string, number[]>();
export class AuthFailure extends Error {
  readonly name = "AuthFailure";
}
export class PermissionFailure extends Error {
  readonly name = "PermissionFailure";
}
export { readBoundedRequestBody } from "./request-body";
export type InviteEmailRequest = {
  emails?: string[];
  role?: "admin" | "member" | "viewer";
  workspaceName?: string;
  channelCount?: number;
  messageCount?: number;
  historyMode?: "free" | "all";
};
export type AdminInviteEmailRequest = InviteEmailRequest & {
  spaceId?: string;
  source?: string;
  nameIncludes?: string;
};
export type SpaceInviteEmailPayload = {
  inviteUrl: string;
  spaceName: string;
  role: string;
  workspaceName?: string;
  channelCount?: number;
  messageCount?: number;
  historyMode?: "free" | "all";
};
export function hubOrigin(request: Request, env?: Pick<Env, "HUB_URL">): string {
  const configured = trimEnd(env?.HUB_URL?.trim() ?? "", "/");
  if (configured) return configured;
  const url = new URL(request.url);
  return `${url.protocol}//${url.host}`;
}
/** Connector URLs retain the request origin fallback for deployments without an explicit Hub URL. */
export function connectorHubOrigin(env: Pick<Env, "HUB_URL">, request: Request): string {
  return hubOrigin(request, env);
}
export function normalizeOrigin(value: string): string | null {
  try {
    return new URL(value).origin;
  } catch {
    return null;
  }
}
export function authCorsOrigin(request: Request, env: Env): string | null {
  const origin = request.headers.get("origin");
  if (!origin) {
    return null;
  }

  const normalizedOrigin = normalizeOrigin(origin);
  if (!normalizedOrigin) {
    return null;
  }

  const allowedOrigins = new Set(
    [...appOrigins(env), browserAuthBaseUrl(env), ...hubAuthOrigins(env)]
      .map((value) => normalizeOrigin(value))
      .filter((value): value is string => Boolean(value))
  );

  return allowedOrigins.has(normalizedOrigin) ? normalizedOrigin : null;
}
export function appendVary(headers: Headers, value: string) {
  const existing = headers.get("vary");
  if (!existing) {
    headers.set("vary", value);
    return;
  }

  const values = new Set(
    existing
      .split(",")
      .map((part) => part.trim())
      .filter(Boolean)
  );
  for (const part of value.split(",")) {
    const trimmed = part.trim();
    if (trimmed) values.add(trimmed);
  }
  headers.set("vary", Array.from(values).join(", "));
}
export function setAuthCorsHeaders(headers: Headers, request: Request, env: Env) {
  const origin = authCorsOrigin(request, env);
  if (!origin) {
    return;
  }

  headers.set("access-control-allow-origin", origin);
  headers.set("access-control-allow-credentials", "true");
  headers.set("access-control-allow-methods", AUTH_CORS_ALLOW_METHODS);
  headers.set(
    "access-control-allow-headers",
    request.headers.get("access-control-request-headers") || AUTH_CORS_ALLOW_HEADERS
  );
  headers.set("access-control-max-age", "86400");
  appendVary(headers, "Origin, Access-Control-Request-Headers");
}
export function authCorsPreflight(request: Request, env: Env): Response {
  const headers = new Headers();
  setAuthCorsHeaders(headers, request, env);
  return new Response(null, { status: 204, headers });
}
export function withAuthCors(response: Response, request: Request, env: Env): Response {
  const headers = new Headers(response.headers);
  setAuthCorsHeaders(headers, request, env);
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}
export function normalizeInviteEmails(emails: unknown): string[] {
  if (!Array.isArray(emails)) {
    return [];
  }

  const unique = new Set<string>();
  for (const value of emails) {
    if (typeof value !== "string") {
      continue;
    }
    const email = value.trim().toLowerCase();
    if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      unique.add(email);
    }
  }

  return Array.from(unique);
}
export function formatCount(value: number | undefined, noun: string): string | null {
  if (!Number.isFinite(value)) {
    return null;
  }

  const count = Math.max(0, Math.trunc(value as number));
  return `${count.toLocaleString("en-US")} ${noun}${count === 1 ? "" : "s"}`;
}
export function buildSpaceInviteEmail(payload: SpaceInviteEmailPayload) {
  const workspaceName = payload.workspaceName?.trim() || payload.spaceName;
  const subject = `${workspaceName} Slack 已迁移到 xMatrix`;
  const channelLine = formatCount(payload.channelCount, "channel");
  const messageLine = formatCount(payload.messageCount, "message");
  const stats = [channelLine, messageLine].filter(Boolean).join(" and ");
  const historyLine =
    payload.historyMode === "all"
      ? "完整历史消息已导入。"
      : payload.historyMode === "free"
        ? "已按 Slack Free 可见范围导入历史消息。"
        : "历史消息已导入。";

  const text = [
    `${workspaceName} Slack 已迁移到 xMatrix。`,
    stats ? `已导入 ${stats}。` : historyLine,
    stats ? historyLine : "",
    "",
    `加入空间：${payload.inviteUrl}`,
    "",
    "如果你没有预期收到这封邮件，可以直接忽略。",
  ]
    .filter((line, index, lines) => line || lines[index - 1])
    .join("\n");

  const safeWorkspace = escapeHtml(workspaceName);
  const safeSpaceName = escapeHtml(payload.spaceName);
  const safeInviteUrl = escapeHtml(payload.inviteUrl);
  const safeStats = stats ? escapeHtml(`已导入 ${stats}。`) : "";
  const safeHistoryLine = escapeHtml(historyLine);

  const html = `<!doctype html>
<html>
  <body style="margin:0;background:#f6f7f9;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;color:#172033;">
    <div style="display:none;max-height:0;overflow:hidden;">${safeWorkspace} Slack 已迁移到 xMatrix。</div>
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#f6f7f9;padding:32px 16px;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;background:#ffffff;border:1px solid #e4e7ec;border-radius:12px;overflow:hidden;">
            <tr>
              <td style="padding:28px 32px 18px;border-bottom:1px solid #eef0f3;">
                <div style="font-size:15px;font-weight:700;color:#111827;">xMatrix</div>
              </td>
            </tr>
            <tr>
              <td style="padding:32px;">
                <h1 style="margin:0 0 14px;font-size:24px;line-height:1.25;color:#111827;">${safeWorkspace} Slack 已迁移到 xMatrix</h1>
                <p style="margin:0 0 12px;font-size:15px;line-height:1.6;color:#344054;">你被邀请加入 <strong>${safeSpaceName}</strong> 空间。</p>
                ${safeStats ? `<p style="margin:0 0 12px;font-size:15px;line-height:1.6;color:#344054;">${safeStats}</p>` : ""}
                <p style="margin:0 0 24px;font-size:15px;line-height:1.6;color:#344054;">${safeHistoryLine}</p>
                <a href="${safeInviteUrl}" style="display:inline-block;background:#111827;color:#ffffff;text-decoration:none;border-radius:8px;padding:12px 18px;font-size:15px;font-weight:600;">加入 xMatrix 空间</a>
                <p style="margin:24px 0 0;font-size:13px;line-height:1.6;color:#667085;">如果按钮打不开，复制这个链接到浏览器：<br><a href="${safeInviteUrl}" style="color:#175cd3;word-break:break-all;">${safeInviteUrl}</a></p>
              </td>
            </tr>
          </table>
          <div style="max-width:560px;margin:16px auto 0;font-size:12px;line-height:1.5;color:#667085;text-align:left;">你收到这封邮件，是因为 ${safeWorkspace} 的 Slack 工作区正在迁移到 xMatrix。</div>
        </td>
      </tr>
    </table>
  </body>
</html>`;

  return { subject, text, html };
}
export function base64UrlDecode(value: string): string {
  const padded = value.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(value.length / 4) * 4, "=");
  return atob(padded);
}

export async function signGitHubAppState(payload: Record<string, unknown>, secret: string): Promise<string> {
  const encodedPayload = base64UrlEncodeValue(JSON.stringify(payload));
  const signature = await hmacBytes("SHA-256", secret, encodedPayload);
  return `${encodedPayload}.${base64UrlEncodeValue(signature)}`;
}

export async function verifyGitHubAppState(state: string, secret: string): Promise<Record<string, unknown> | undefined> {
  const [encodedPayload, signature] = state.split(".");
  if (!encodedPayload || !signature) return undefined;
  const expected = await signGitHubAppState(JSON.parse(base64UrlDecode(encodedPayload)), secret);
  if (!timingSafeEqual(expected, state)) return undefined;
  const payload = JSON.parse(base64UrlDecode(encodedPayload)) as Record<string, unknown>;
  const expiresAt = typeof payload.expiresAt === "number" ? payload.expiresAt : 0;
  return expiresAt >= Date.now() ? payload : undefined;
}

export async function sendSpaceInviteEmails(
  env: Env,
  emails: string[],
  payload: SpaceInviteEmailPayload
) {
  if (!env.SEND_EMAIL) {
    throw new EmailDeliveryConfigurationError({
      providerMessage: "Cloudflare Email Sending binding SEND_EMAIL is not configured",
    });
  }

  const message = buildSpaceInviteEmail(payload);
  const sent: string[] = [];
  const failed: Array<{ email: string; error: string }> = [];

  for (const email of emails) {
    try {
      await sendEmail(env, email, message);
      sent.push(email);
    } catch (error) {
      failed.push({
        email,
        error: error instanceof Error ? error.message : "Failed to send email",
      });
    }
  }

  return { sent, failed };
}

export function parseCliRedirectUri(value: string | null): URL | null {
  if (!value) {
    return null;
  }

  try {
    const redirectUrl = new URL(value);
    const host = redirectUrl.hostname.toLowerCase();
    if (redirectUrl.protocol !== "http:" || !LOOPBACK_HOSTS.has(host)) {
      return null;
    }

    return redirectUrl;
  } catch {
    return null;
  }
}

export async function requireAuth(request: Request, env: Env) {
  const auth = await requireSignedAuthWithRevocation(request, env);
  await auth.assertNotRevoked();
  return auth.user;
}

/**
 * Verifies the signed bearer token + route policy synchronously/locally and
 * starts the PostgreSQL account revocation check in parallel. Callers MUST
 * await `assertNotRevoked()` before emitting any response (fail-closed),
 * overlapping revocation with read-only DB work to save one serial PG RTT.
 */
export async function requireSignedAuthWithRevocation(
  request: Request,
  env: Env,
): Promise<{ readonly user: AuthUser; readonly assertNotRevoked: () => Promise<void> }> {
  const internal = internalCallerOf(request);
  if (internal) return { user: internal, assertNotRevoked: async () => {} };
  const token = readBearerToken(request.headers.get("authorization"));
  if (!token) throw new AuthFailure("Missing bearer token");
  let user: AuthUser;
  let skipRevocationCheck = false;
  try {
    ({ user, skipRevocationCheck } = await verifySignedAuthTokenOnly(token, env));
  } catch (error) {
    if (error instanceof InvalidAuthTokenError) throw new AuthFailure(error.message);
    throw error;
  }
  if (user.agentRun && !agentRunHttpRouteAllowed(request, user.agentRun)) {
    throw new AuthFailure("This API is not available to Agent run principals");
  }
  if (skipRevocationCheck) return { user, assertNotRevoked: async () => {} };
  const ownerId = user.agentRun?.ownerUserId ?? user.id;
  // Attach rejection handler immediately so early route errors never trigger unhandledRejection.
  const revocationPromise = accountIdentityRevoked(env, ownerId).then(
    (revoked) => ({ ok: true as const, revoked }),
    (error: unknown) => ({ ok: false as const, error }),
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

export async function requireMachineDaemonAuth(
  request: Request,
  env: Env
): Promise<MachineDaemonPrincipal> {
  const token = readBearerToken(request.headers.get("authorization"));
  if (!token) throw new AuthFailure("Missing Machine Daemon bearer credential");
  try {
    return await verifyMachineDaemonCredential(token, env);
  } catch (error) {
    // An unavailable revocation check leaves the credential undecided.
    if (!(error instanceof MachineDaemonCredentialError)) throw error;
    throw new AuthFailure("Invalid or expired Machine Daemon credential");
  }
}

export function machineRouteIdentityMatches(
  principal: MachineDaemonPrincipal,
  values: { machineId?: unknown; hostId?: unknown }
): boolean {
  const requestedMachineId = typeof values.machineId === "string" ? values.machineId.trim() : "";
  return (
    (!requestedMachineId || requestedMachineId === principal.machineId)
  );
}

export function appendMachinePrincipal(url: URL, principal: MachineDaemonPrincipal) {
  url.searchParams.set("userId", principal.ownerUserId);
  url.searchParams.set("email", principal.ownerEmail);
  url.searchParams.set("machineId", principal.machineId);
  url.searchParams.set("hostId", principal.hostId);
  if (principal.hostName) url.searchParams.set("hostName", principal.hostName);
}

type AgentRunRouteRule = readonly [methods: readonly string[] | null, match: string | RegExp];

const AGENT_RUN_EXACT_ROUTES: readonly AgentRunRouteRule[] = [
  [["GET"], HUB_ROUTES.me_diagnostics],
  [["GET"], HUB_ROUTES.settings_request_status],
  [["GET"], HUB_ROUTES.connector_usage],
  [["GET"], HUB_ROUTES.norn_requests],
  [["GET"], "/api/admin/billing-grants/candidate"],
  [["GET"], HUB_ROUTES.spaces],
  [["GET"], HUB_ROUTES.machine_daemons],
  [["GET"], HUB_ROUTES.agent_instances],
  [["GET"], "/api/channels"],
  [["GET", "POST"], HUB_ROUTES.workspaces],
  [["GET", "POST"], HUB_ROUTES.automations],
  [["GET", "POST", "DELETE"], "/api/admin/internal-email-addresses"],
  [["POST"], "/api/invocations/diagnostics"],
  [["POST"], HUB_ROUTES.agent_run_turn_timing],
  [["POST"], HUB_ROUTES.browser_read],
  [["POST"], HUB_ROUTES.secrets],
  [["POST"], HUB_ROUTES.run_secrets],
  [["POST"], HUB_ROUTES.secret_requests],
  [["POST"], HUB_ROUTES.harness_sign_in_requests],
  [["POST"], HUB_ROUTES.settings_requests],
  [["POST"], HUB_ROUTES.machine_harness_actions],
  [["POST"], HUB_ROUTES.connector_call],
  [["POST"], HUB_ROUTES.norn_request_answer],
  [["POST"], HUB_ROUTES.norn_request_delegate],
  [["POST"], HUB_ROUTES.norn_request_call_off],
  [["POST"], HUB_ROUTES.norn_request_ask],
  [["POST"], "/api/ai/jev/evaluate"],
  [["POST"], "/api/admin/billing-grants"],
  [["POST"], HUB_ROUTES.cross_space_read_requests],
  [["POST"], HUB_ROUTES.channels],
  [["POST"], "/api/cli/commands/run"],
  [["POST"], RELAY_V2_MESSAGE_ATTACHMENT_PRODUCT_MEDIA_PATH],
];

const AGENT_RUN_PATTERN_ROUTES: readonly AgentRunRouteRule[] = [
  [["GET"], /^\/api\/channels\/[^/]+\/(?:metadata-history|memory|page-space|pages|history|launch-context|github-file|subscriptions|document(?:\/(?:comments(?:\/[^/]+\/attachments\/[^/]+)?|history|revisions\/[^/]+))?)$/u],
  [["GET"], /^\/api\/channels\/[^/]+\/messages\/[^/]+\/(?:decision-evidence|moves)$/u],
  [["GET"], /^\/api\/spaces\/[^/]+\/pages(?:\/[^/]+(?:\/history|\/recent-changes|\/awareness|\/changes|\/programs|\/comments|\/github-file|\/media\/[^/]+)?)?$/u],
  [["GET"], /^\/api\/spaces\/[^/]+\/containers\/[^/]+\/(?:blocks(?:\/(?:search|[^/]+))?|block-events)$/u],
  [["GET"], /^\/api\/spaces\/[^/]+\/(?:page-migration|launch-targets|agent-registrations)$/u],
  [["GET"], /^\/api\/spaces\/[^/]+\/cross-space-read-grants\/[^/]+$/u],
  [["GET"], /^\/api\/spaces\/[^/]+\/support-handoffs\/[^/]+(?:\/(?:messages|diagnostics|logs))?$/u],
  [["GET"], /^\/api\/machine-daemons\/harness-actions\/[^/]+$/u],
  [["POST"], /^\/api\/channels\/[^/]+\/(?:metadata-restore|join|leave|messages|messages\/receipt|page-output|pre-review|page-writeback|pull-requests|workflow-runs|space-flows|collaborators\/reconcile|inline-comments(?:\/[^/]+\/(?:replies|crystallize))?|document\/(?:append(?:\/receipt)?|patch|cursor|transactions(?:\/undo)?|comments(?:\/[^/]+)?))$/u],
  [["DELETE"], /^\/api\/channels\/[^/]+\/(?:space-flows|pull-requests|workflow-runs|subscriptions(?:\/[^/]+)?)$/u],
  [["POST"], /^\/api\/channels\/[^/]+\/messages\/[^/]+\/(?:reactions|move(?:\/revert)?)$/u],
  [["POST"], /^\/api\/admin\/email-campaigns\/[^/]+\/send$/u],
  [["POST"], /^\/api\/spaces\/[^/]+\/(?:pages|page-migration\/apply|page-links\/[^/]+\/crystallize|agent-registrations\/(?:commands|query|profiles))$/u],
  [["POST"], /^\/api\/spaces\/[^/]+\/containers\/[^/]+\/blocks\/(?:place|[^/]+\/move)$/u],
  [["POST"], /^\/api\/spaces\/[^/]+\/blocks\/[^/]+\/transfer-home$/u],
  [["POST"], /^\/api\/spaces\/[^/]+\/channels\/[^/]+\/agent-instances\/[^/]+\/interrupt$/u],
  [["POST"], /^\/api\/spaces\/[^/]+\/pages\/[^/]+\/(?:live|revisions\/[^/]+\/promote|purge|comments(?:\/[^/]+\/(?:replies|crystallize))?)$/u],
  [["POST"], /^\/api\/spaces\/[^/]+\/support-handoffs\/[^/]+\/replies$/u],
  [["POST"], /^\/api\/automations\/[^/]+\/(?:pause|resume)$/u],
  [["PUT"], /^\/api\/spaces\/[^/]+\/(?:pages\/[^/]+\/(?:publication|summary)|page-links\/[^/]+\/resolution|page-migration\/draft)$/u],
  [["PATCH"], /^\/api\/channels\/[^/]+$/u],
  [["PATCH"], /^\/api\/channels\/[^/]+\/inline-comments\/[^/]+$/u],
  [["PATCH"], /^\/api\/spaces\/[^/]+\/pages\/[^/]+\/comments\/[^/]+$/u],
  [["DELETE"], /^\/api\/spaces\/[^/]+\/pages\/[^/]+\/claims\/[^/]+$/u],
  [["GET", "POST"], /^\/api\/spaces\/[^/]+\/pages\/[^/]+\/claims$/u],
  [["PUT", "DELETE"], /^\/api\/channels\/[^/]+\/memory\/[^/]+$/u],
  [["PATCH", "DELETE"], /^\/api\/channels\/[^/]+\/messages\/[^/]+$/u],
  [["PATCH", "DELETE"], /^\/api\/spaces\/[^/]+\/containers\/[^/]+\/blocks\/[^/]+$/u],
  [["PUT", "PATCH", "DELETE"], /^\/api\/spaces\/[^/]+\/pages\/[^/]+$/u],
  [["GET", "POST", "DELETE"], /^\/api\/spaces\/[^/]+\/page-links$/u],
  [["GET", "PATCH", "DELETE"], /^\/api\/automations\/[^/]+$/u],
  // Retired schedule routes answer every method identically (index-routes-automation.ts).
  [null, /^\/api\/spaces\/[^/]+\/pages\/[^/]+\/automations(?:\/[^/]+(?:\/(?:pause|resume|run|reference))?)?$/u],
];

const AGENT_RUN_ATTACHMENT_WRITE_ROUTES: readonly AgentRunRouteRule[] = [
  [["PUT"], /^\/api\/relay-v2\/private-r2\/uploads\/[^/]+(?:\/staging|\/multipart\/parts\/[1-9][0-9]*)?(?:\/scope\/[^/]+)?$/u],
  [["POST"], RELAY_R2_UPLOAD_INTENT_PATH],
  [["POST"], RELAY_R2_BLOB_REF_PATH],
  [["POST"], RELAY_R2_BLOB_REF_RELEASE_PATH],
  [["POST"], /^\/api\/relay-v2\/private-r2\/uploads\/[^/]+\/(?:verify|multipart|multipart\/complete)(?:\/scope\/[^/]+)?$/u],
  [["POST"], /^\/api\/channels\/[^/]+\/messages\/[^/]+\/attachments$/u],
];

function matchesAgentRunRule(method: string, path: string, [methods, match]: AgentRunRouteRule): boolean {
  if (methods && !methods.includes(method)) return false;
  return typeof match === "string" ? path === match : match.test(path);
}

export function agentRunHttpRouteAllowed(
  request: Request,
  principal: AgentRunPrincipal,
): boolean {
  if (agentBillingReadRoute(request, principal)) return true;
  const { method } = request;
  const path = new URL(request.url).pathname;
  if (AGENT_RUN_EXACT_ROUTES.some((rule) => matchesAgentRunRule(method, path, rule))) return true;
  if (AGENT_RUN_PATTERN_ROUTES.some((rule) => matchesAgentRunRule(method, path, rule))) return true;
  if (method === "POST") {
    const transfer = /^\/api\/channels\/([^/]+)\/transfer-proposals$/u.exec(path);
    if (transfer) {
      try { return decodeURIComponent(transfer[1]) === principal.channelId; } catch { return false; }
    }
  }
  return principal.permissions.includes(AGENT_RUN_PERMISSION_CHANNEL_ATTACHMENTS_WRITE) &&
    AGENT_RUN_ATTACHMENT_WRITE_ROUTES.some((rule) => matchesAgentRunRule(method, path, rule));
}

export function requireHumanAuth(user: AuthUser): AuthUser {
  if (user.agentRun) throw new AuthFailure("A human session is required");
  return user;
}

export async function requireAgentRunPermission(
  env: Env,
  user: AuthUser,
  permission: AgentRunPermission,
  channelId?: string,
): Promise<AgentRunPrincipal> {
  const principal = user.agentRun;
  if (!principal || !principal.permissions.includes(permission)) {
    throw new PermissionFailure("This Agent Run does not have the required persistent permission");
  }
  if (channelId !== undefined && channelId !== principal.channelId) {
    throw new PermissionFailure("Agent Run permission is limited to its birth channel");
  }

  await requireRunStillAdmitted(env, principal, "Agent Run permission is no longer active");

  return principal;
}

/** Revalidate a run-scoped Agent without introducing a new Profile permission. */
export async function requireLiveAgentRun(
  env: Env,
  user: AuthUser,
): Promise<AgentRunPrincipal> {
  const principal = user.agentRun;
  if (!principal) throw new PermissionFailure("A live Agent Run is required");
  await requireRunStillAdmitted(env, principal, "Agent Run is no longer active");
  return principal;
}

/** The Run behind a token must still be the live execution it was minted for. */
async function requireRunStillAdmitted(
  env: Env,
  principal: AgentRunPrincipal,
  inactive: string,
): Promise<void> {
  const runResult = await runtimeRepository(env).getRun({ requestId: crypto.randomUUID(), runId: principal.runId,
    actorUserId: principal.ownerUserId }).catch(() => undefined);
  if (!runResult) throw new PermissionFailure(inactive);
  const run = runResult.run as Record<string, unknown>;
  if (!liveRunIsAdmitted(
    snapshotLiveRunFromProductGateway(run),
    {
      agentId: principal.agentId,
      channelId: principal.channelId,
      executionKey: principal.executionKey,
      machineId: principal.machineId,
      hostId: principal.hostId,
      instanceId: principal.instanceId,
    },
    LIVE_RUN_PRINCIPAL_FIELDS,
  )) {
    throw new PermissionFailure(inactive);
  }
}

/**
 * An Agent Run uploads into the visibility scope of any Channel it may write
 * to, as a person would: its own Space's open Channels share the Space scope,
 * and a closed Channel's scope needs the exact Run's access to that Channel.
 * Without a named scope the upload stays in its own Channel's scope.
 */
export async function privateUploadAuthorization(
  env: Env,
  user: AuthUser,
  requestedScopeId?: string,
): Promise<{
  principal: RelayR2UploadPrincipal;
  expectedScopeId?: string;
}> {
  if (!user.agentRun) {
    return { principal: { kind: "user", id: user.id } };
  }
  const principal = await requireAgentRunPermission(
    env,
    user,
    AGENT_RUN_PERMISSION_CHANNEL_ATTACHMENTS_WRITE,
  );
  if (requestedScopeId) {
    const closedChannelId = requestedScopeId.startsWith("channel:") ? requestedScopeId.slice("channel:".length) : "";
    if (requestedScopeId !== spaceVisibilityScope(principal.spaceId) && !closedChannelId) {
      throw new PermissionFailure("Blob visibility scope is invalid");
    }
    try {
      await requireAgentRunChannelDelegation(env, principal, [closedChannelId || undefined]);
    } catch (error) {
      if (error instanceof AgentRunDelegationError || error instanceof AgentChannelAccessError) {
        throw new PermissionFailure("This Agent Run cannot write to that Channel");
      }
      throw error;
    }
    return { principal: { kind: "agent", id: principal.agentId }, expectedScopeId: requestedScopeId };
  }
  const channel = await getChannel(env, { channelId: principal.channelId,
    principal: { kind: "user", id: principal.ownerUserId } })
    .then(({ channel: found }) => found as Record<string, unknown>, () => undefined);
  return {
    principal: { kind: "agent", id: principal.agentId },
    expectedScopeId: agentRunUploadScopeId(principal.channelId, channel),
  };
}

export function actorUserId(user: AuthUser): string {
  return user.agentRun?.ownerUserId || user.id;
}

/** The legacy admin bearer: compared in constant time, and refused outright
 *  when the deployment's token is missing or too short to resist guessing. */
export function requireAdmin(request: Request, env: Env) {
  const expected = env.XMATRIX_ADMIN_TOKEN?.trim() ?? "";
  const token = readBearerToken(request.headers.get("authorization"));
  if (expected.length < ADMIN_TOKEN_MIN_LENGTH || !token || !timingSafeEqual(token, expected)) {
    throw new AuthFailure("Missing or invalid admin token");
  }
}

const ADMIN_TOKEN_MIN_LENGTH = 32;

export function relayR2PrivateErrorResponse(error: unknown, context?: () => ErrorReportContext): Response {
  const failure = requestFailure(error, context);
  // A domain rejection keeps its own status and code; only an outage is the storage being unavailable.
  if (error instanceof ControlError) return failureResponse(failure, PRIVATE_JSON_HEADERS);
  if (failure.status === 401 || failure.status === 403) {
    return privateJsonResponse({ error: failure.body.error,
      code: failure.status === 401 ? "not_authenticated" : "forbidden" }, failure.status);
  }
  const transient = failure.status === 503;
  return failureResponse({ ...failure, body: {
    error: transient ? "Stored files are briefly unavailable; try again" : "Stored files could not be read",
    code: "private_storage_unavailable", retryable: transient,
    ...(typeof failure.body.reference === "string" ? { reference: failure.body.reference } : {}),
  } }, PRIVATE_JSON_HEADERS);
}

export function requestErrorStatus(error: unknown): ContentfulStatusCode {
  return requestFailure(error).status as ContentfulStatusCode;
}

/**
 * A failure under the Hub's one error contract: a domain rejection under its
 * own status and code, a refused session under its message, an outage as a
 * retryable 503, and anything else as an internal error whose detail stays in
 * the report.
 */
export function requestFailure(error: unknown, context?: () => ErrorReportContext): RequestFailure {
  if (error instanceof ControlError) return domainFailure(error);
  const message = (error as Error | undefined)?.message ?? "";
  if (error instanceof AuthFailure || message === "Invalid or expired auth token") {
    return { status: 401, body: { error: message }, headers: {} };
  }
  if (error instanceof PermissionFailure || error instanceof BillingReadAccessDenied) {
    return { status: 403, body: { error: message }, headers: {} };
  }
  // An outage the driver or runtime says a replay can survive; a defect stays a reported 500.
  const transient = transientFailure(error, context);
  if (transient) return transient;
  // Every failure answered as a 500 is unexpected; it is reported with what the
  // route was doing, and the answer quotes the report so a person can cite it.
  const reference = reportError(error, unexpectedRequestFailureContext(error, context));
  return { status: 500, body: { error: "Internal error", code: "internal_error", retryable: false,
    ...(reference ? { reference } : {}) }, headers: {} };
}

/** What a route was doing: its template and the opaque ids in its path, never its body. */
export function routeReportContext(c: Context): ErrorReportContext {
  const ids = Object.fromEntries(Object.entries(c.req.param() as Record<string, string>)
    .filter(([name, value]) => name.endsWith("Id") && typeof value === "string" && value.length <= 200));
  return { operation: `${c.req.method} ${c.req.routePath}`, ids };
}

/** A route's failure as JSON under `requestFailure`. */
export function requestErrorResponse(c: Context, error: unknown): Response {
  const failure = requestFailure(error, () => routeReportContext(c));
  return c.json(failure.body, failure.status as ContentfulStatusCode, failure.headers);
}

/** Runs a route's work, answering its failures, thrown or rejected, as `requestErrorResponse`. */
export async function jsonErrors(c: Context, work: () => Promise<Response>): Promise<Response> {
  try {
    return await work();
  } catch (error) {
    return requestErrorResponse(c, error);
  }
}

/** A daemon's identity on a command or report it sends about its own Machine. */
function machineDaemonIdentity(principal: MachineDaemonPrincipal) {
  return {
    ownerUserId: principal.ownerUserId, ownerEmail: principal.ownerEmail,
    machineId: principal.machineId, hostId: principal.hostId, hostName: principal.hostName,
    metadata: {}, capabilities: [], principal: machineDaemonCommandPrincipal(principal),
  };
}

/** A Machine Daemon control command carrying the daemon's identity. */
export function machineDaemonControl(env: Env, principal: MachineDaemonPrincipal, command: Record<string, unknown>) {
  return machineDaemonCommand(env, { ...command, ...machineDaemonIdentity(principal) });
}

/** A Run lifecycle event the daemon reports, carrying its identity, recorded on the Run's Space shard. */
export function machineDaemonLifecycleReport(env: Env, principal: MachineDaemonPrincipal, report: Record<string, unknown>) {
  return machineRunLifecycleReport(env, { ...report, ...machineDaemonIdentity(principal) });
}

/** The Space as the user now sees it, answered as `{ space }`. */
export async function spaceResponse(c: Context<{ Bindings: Env }>, spaceId: string, userId: string): Promise<Response> {
  return c.json({ space: await getSpace(c.env, { spaceId, principal: { kind: "user", id: userId } }) });
}

/**
 * Blob visibility scopes are server-defined (`channel:*`, `space:*` or a
 * restricted Channel content scope); a malformed or caller-invented scope is
 * refused before any blob authority sees it.
 */
export function requireBlobVisibilityScope(visibilityScopeId: string): void {
  try {
    if (parseRestrictedChannelContentScope(visibilityScopeId)) return;
  } catch { throw new PermissionFailure("Blob visibility scope is invalid"); }
  const separator = visibilityScopeId.indexOf(":");
  const kind = separator > 0 ? visibilityScopeId.slice(0, separator) : "";
  const scopeId = separator > 0 ? visibilityScopeId.slice(separator + 1) : "";
  if (!scopeId || scopeId.length > 200 || scopeId !== scopeId.trim() || (kind !== "channel" && kind !== "space")) {
    throw new PermissionFailure("Blob visibility scope is invalid");
  }
}

export async function relayVisibilityScopeIdFromRequest(request: Request): Promise<string> {
  let value: unknown;
  try {
    value = (await request.clone().json() as Record<string, unknown>).visibilityScopeId;
  } catch {
    throw new PermissionFailure("Blob visibility scope is invalid");
  }
  if (typeof value !== "string") throw new PermissionFailure("Blob visibility scope is invalid");
  return value;
}

/**
 * Product-media requests intentionally name only the Channel, message, and
 * attachment. The visibility scope is server authority selected after the
 * attachment binding is read, so it must never become a required client
 * field merely to choose the owning Authority before that read.
 */
export async function relayChannelIdFromRequest(request: Request): Promise<string> {
  let value: unknown;
  try {
    value = (await request.clone().json() as Record<string, unknown>).channelId;
  } catch {
    throw new PermissionFailure("Channel authority route is invalid");
  }
  if (typeof value !== "string" || !value || value.length > 200 || value !== value.trim()) {
    throw new PermissionFailure("Channel authority route is invalid");
  }
  return value;
}

export function getRelayRuntime(env: Env) {
  return relayRuntimeSingleCell(env);
}

export function productCommandId(
  request: Request,
  family: string,
  stableId?: string,
): string {
  const callerKey = request.headers.get("x-xmatrix-idempotency-key")?.trim()
    || request.headers.get("x-request-id")?.trim();
  const suffix = stableId?.trim() || callerKey?.slice(0, 120) || crypto.randomUUID();
  return `product:${family}:${suffix}`.slice(0, 200);
}

export function hasMeaningfulProductField(
  input: Record<string, unknown>,
  field: string,
): boolean {
  const value = input[field];
  if (value === undefined || value === null || value === "") return false;
  if (Array.isArray(value)) return value.length > 0;
  if (typeof value === "object") return Object.keys(value as Record<string, unknown>).length > 0;
  return true;
}

/**
 * The `@app[:action]` token leading a message, past invisible format
 * characters, and the message rewritten with that token canonical and shielded.
 */
function leadingAppMentionToken(body: string): {
  appId: string;
  actionId: string;
  canonicalToken: string;
  shieldedBody: string;
} | undefined {
  const trimmed = body.trim();
  const leadingFormatChars = trimmed.match(/^[\u200B-\u200D\uFEFF]*/u)?.[0] || "";
  const withoutLeadingFormatChars = trimmed.slice(leadingFormatChars.length);
  const match = withoutLeadingFormatChars.match(/^[@＠][\u200B-\u200D\uFEFF]*([A-Za-z0-9._-]+)(?::([A-Za-z0-9._-]+))?((?::\S*)?)(?:\s+|$)/u);
  if (!match) return undefined;
  const appId = match[1].trim().toLowerCase();
  const actionId = match[2]?.trim().toLowerCase() || "";
  const canonicalToken = `@${appId}${actionId ? `:${actionId}` : ""}`;
  const parameterTail = match[3] || "";
  const rest = withoutLeadingFormatChars.slice(match[0].length).trimStart();
  return {
    appId,
    actionId,
    canonicalToken,
    shieldedBody: `${shieldLeadingMentionToken(canonicalToken)}${parameterTail}${rest ? ` ${rest}` : ""}`,
  };
}

export function inferLeadingAppConnectorMention(body: string): { body: string; mention: ChannelAppMention } | undefined {
  const leading = leadingAppMentionToken(body);
  if (!leading) {
    return undefined;
  }

  const { appId, actionId, canonicalToken } = leading;
  const provider = getAppConnectorProvider(appId);
  if (!provider) {
    return undefined;
  }
  const action = actionId ? provider.actions.find((candidate) => candidate.id.toLowerCase() === actionId) : undefined;
  return {
    body: leading.shieldedBody,
    mention: {
      token: canonicalToken,
      appId: provider.id,
      appName: provider.name,
      status: provider.status,
      actionId: actionId || undefined,
      actionLabel: action?.label || legacyAppConnectorActionLabel(appId, actionId),
    },
  };
}

export function shieldLeadingMentionToken(token: string): string {
  return token.replace(/^@/, "@\u200B");
}

export function legacyAppConnectorActionLabel(appId: string, actionId: string): string | undefined {
  if (appId !== "github") return undefined;
  if (actionId === "issue_to_channel") return "Issue to channel";
  if (actionId === "issue_to_thread") return "Issue to thread";
  return undefined;
}

export function shieldKnownLeadingAppMention(body: string, appMentions: ChannelAppMention[]): string {
  const leading = leadingAppMentionToken(body);
  if (!leading) {
    return body;
  }

  const { appId, actionId } = leading;
  const hasMatchingAppMention = appMentions.some((mention) => {
    return mention.appId.trim().toLowerCase() === appId &&
      (mention.actionId?.trim().toLowerCase() || "") === actionId &&
      Boolean(getAppConnectorProvider(appId));
  });
  if (!hasMatchingAppMention) {
    return body;
  }
  return leading.shieldedBody;
}

export function channelAppMentionsForPublicMessage(
  body: string | undefined,
  appMentions: ChannelAppMention[] | undefined
): { body: string | undefined; appMentions: ChannelAppMention[] | undefined } {
  if (appMentions?.length && body) {
    return { body: shieldKnownLeadingAppMention(body, appMentions), appMentions };
  }
  if (appMentions?.length || !body) {
    return { body, appMentions };
  }
  const inferred = inferLeadingAppConnectorMention(body);
  if (!inferred) {
    return { body, appMentions };
  }
  return { body: inferred.body, appMentions: [inferred.mention] };
}

export function clientKey(request: Request): string {
  return (
    request.headers.get("cf-connecting-ip") ||
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    "unknown"
  );
}

export function internalClientHeaders(request: Request, headers?: HeadersInit): HeadersInit {
  return {
    ...headers,
    "x-client-key": clientKey(request),
  };
}

export function getDeviceAuthBroker(env: Env) {
  const id = env.DEVICE_AUTH.idFromName("default");
  return env.DEVICE_AUTH.get(id);
}
