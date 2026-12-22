import {
  getXMatrixProxyRouteMeta,
  resolveXMatrixProxyTarget,
} from "#mbt/lib_core";
import {
  adminSpaceDetailHubRoute,
  adminUserDeleteHubRoute,
  adminUserDeletionHubRoute,
  adminUserDetailHubRoute,
} from "@xmatrix/protocol";

export type Method = "GET" | "HEAD" | "POST" | "PUT" | "PATCH" | "DELETE";
export type Params = Record<string, string>;
type ForwardOpts = {
  body?: boolean;
  binaryBody?: boolean;
  fixedBody?: string;
  requestHeaders?: readonly string[];
  streamResponse?: boolean;
  responseHeaders?: readonly string[];
  skipAuthorization?: boolean;
};
export type RouteTarget =
  | string
  | ((params: Params, url: URL, rest: string[]) => string | Response);
type MethodConfig = ForwardOpts & { target?: RouteTarget };
// A method with no Hub transport must declare why it stays on the Web proxy.
// Catch-all handlers have individual operations, checked separately.
type WebReason = "account" | "administration" | "integration" | "media" | "public" | "submission";

export type RouteSpec = readonly [
  pattern: string,
  methods: Partial<Record<Method, true | MethodConfig>>,
  target?: RouteTarget,
  webOnly?: Partial<Record<Method, WebReason>>,
];

function makeTargetFn(routeId: number, methodName: string): RouteTarget {
  return (params, url, rest) => {
    const paramPairs = Object.entries(params).map(([key, value]) => ({ key, value }));
    const queryPairs: { key: string; value: string }[] = [];
    url.searchParams.forEach((value, key) => {
      queryPairs.push({ key, value });
    });
    const res = resolveXMatrixProxyTarget(routeId, methodName, paramPairs, queryPairs, url.search, rest);
    if (!res.ok) {
      return Response.json({ error: res.errorMessage }, { status: res.errorStatus });
    }
    return res.route;
  };
}

const ADMIN_PARAM_TARGETS: Partial<Record<string, RouteTarget>> = {
  "admin/spaces/:spaceId": (p) => adminSpaceDetailHubRoute(p.spaceId),
  "admin/users/:userId": (p) => adminUserDetailHubRoute(p.userId),
  "admin/users/:userId/deletion": (p) => adminUserDeletionHubRoute(p.userId),
  "admin/users/:userId/delete": (p) => adminUserDeleteHubRoute(p.userId),
};

function compileRouteSpec(pattern: string): RouteSpec {
  const meta = getXMatrixProxyRouteMeta(pattern);
  if (!meta) throw new Error(`Unknown xMatrix proxy route pattern: ${pattern}`);
  const methods: Partial<Record<Method, true | MethodConfig>> = {};
  for (const m of meta.methods) {
    const name = m.methodName as Method;
    const hasOpts =
      m.hasBodyFlag ||
      m.binaryBody ||
      m.fixedBody !== undefined ||
      m.requestHeaders.length > 0 ||
      m.streamResponse ||
      m.responseHeaders.length > 0 ||
      m.skipAuthorization ||
      m.hasMethodTarget;
    if (!hasOpts) {
      methods[name] = true;
    } else {
      const cfg: MethodConfig = {};
      if (m.hasBodyFlag) cfg.body = m.bodyFlag;
      if (m.binaryBody) cfg.binaryBody = true;
      if (m.fixedBody !== undefined) cfg.fixedBody = m.fixedBody;
      if (m.requestHeaders.length > 0) cfg.requestHeaders = [...m.requestHeaders];
      if (m.streamResponse) cfg.streamResponse = true;
      if (m.responseHeaders.length > 0) cfg.responseHeaders = [...m.responseHeaders];
      if (m.skipAuthorization) cfg.skipAuthorization = true;
      if (m.hasMethodTarget) cfg.target = makeTargetFn(meta.routeId, m.methodName);
      methods[name] = cfg;
    }
  }
  const target: RouteTarget = ADMIN_PARAM_TARGETS[pattern]
    ?? (meta.hasStaticTarget ? meta.staticTarget : makeTargetFn(meta.routeId, ""));
  if (meta.webOnly.length === 0) {
    return [pattern, methods, target];
  }
  const webOnly: Partial<Record<Method, WebReason>> = {};
  for (const entry of meta.webOnly) {
    webOnly[entry.key as Method] = entry.value as WebReason;
  }
  return [pattern, methods, target, webOnly];
}

// Canonical route pattern table (kept in literal `["<pattern>", ...]` form for static parity checks).
const ROUTE_PATTERNS: readonly (readonly [string, number])[] = [
  ["account-deletion", 0],
  ["account-deletion/cancel", 0],
  ["account-deletion/close-space", 0],
  ["account-deletion/leave-space", 0],
  ["account-deletion/status", 0],
  ["app-sign-in/token", 0],
  ["extension-sign-in/authorize", 0],
  ["assistant-memory", 0],
  ["login", 0],
  ["otp-verify", 0],
  ["status", 0],
  ["me", 0],
  ["me/diagnostics", 0],
  ["me/codex-voice", 0],
  ["me/profile", 0],
  ["me/sessions", 0],
  ["me/sessions/revoke", 0],
  ["me/sessions/revoke-others", 0],
  ["me/signup-source", 0],
  ["admin/audit", 0],
  ["admin/operations", 0],
  ["admin/overview", 0],
  ["admin/spaces/:spaceId", 0],
  ["admin/billing-grants", 0],
  ["admin/users/:userId", 0],
  ["admin/users/:userId/deletion", 0],
  ["admin/users/:userId/delete", 0],
  ["agent-environments/commands", 0],
  ["agent-environments/query", 0],
  ["agent-instances", 0],
  ["agent-instances/:instanceId/interrupt", 0],
  ["agent-instances/:instanceId", 0],
  ["agent-launches/:launchId/retry", 0],
  ["trace/instances/:instanceId/events", 0],
  ["channels", 0],
  ["channels/page", 0],
  ["channels/resolve", 0],
  ["channels/open", 0],
  ["channels/tails", 0],
  ["channels/:channelId", 0],
  ["channels/:channelId/agent-launches/query", 0],
  ["channels/:channelId/agent-routing/plan", 0],
  ["channels/:channelId/agent-routing/dispatch", 0],
  ["channels/:channelId/annotations", 0],
  ["channels/:channelId/annotations/:annotationId", 0],
  ["channels/:channelId/connector-action-requests", 0],
  ["channels/:channelId/connector-action-requests/:requestId", 0],
  ["channels/:channelId/connector-results/query", 0],
  ["channels/:channelId/cross-space-read-grants/pending", 0],
  ["channels/:channelId/executions/:bindingId/recover-reply", 0],
  ["channels/:channelId/github-file", 0],
  ["channels/:channelId/sharing", 0],
  ["channels/:channelId/publication", 0],
  ["channels/:channelId/suggest-only", 0],
  ["channels/:channelId/guests", 0],
  ["channels/:channelId/guests/:email", 0],
  ["channels/:publicId/reader", 0],
  ["pages/:publicId/reader", 0],
  ["pages/:publicId/reader/media/:file", 0],
  ["public/pages/:publicId/history", 0],
  ["public/pages/:publicId/revisions/:revision", 0],
  ["public/spaces/:spaceId/pages/:pageId/history", 0],
  ["public/spaces/:spaceId/pages/:pageId/revisions/:revision", 0],
  ["public/channels/:publicId/history", 0],
  ["public/channels/:publicId/revisions/:revision", 0],
  ["public/spaces/:spaceId/channels/:channelId/history", 0],
  ["public/spaces/:spaceId/channels/:channelId/revisions/:revision", 0],
  ["share/resolve/:kind/:publicId", 0],
  ["spaces/:spaceId/channels/:channelId/reader", 0],
  ["channels/:channelId/document/history", 0],
  ["channels/:channelId/document/revisions/:revision", 0],
  ["channels/:channelId/history", 0],
  ["channels/:channelId/outline", 0],
  ["channels/:channelId/evaluation-traces", 0],
  ["channels/:channelId/join", 0],
  ["channels/:channelId/leave", 0],
  ["channels/:channelId/space-flows", 0],
  ["channels/:channelId/subscriptions", 0],
  ["channels/:channelId/subscriptions/:relationId", 0],
  ["channels/:channelId/messages", 0],
  ["channels/:channelId/messages/:messageId", 0],
  ["channels/:channelId/messages/:messageId/attachments", 0],
  ["channels/:channelId/messages/:messageId/connector-result", 0],
  ["channels/:channelId/messages/:messageId/decision-evidence", 0],
  ["channels/:channelId/messages/:messageId/launch-anyway", 0],
  ["channels/:channelId/messages/:messageId/launch-choice", 0],
  ["channels/:channelId/messages/:messageId/reactions", 0],
  ["channels/:channelId/messages/:messageId/revisions", 0],
  ["channels/:channelId/messages/:messageId/settled-ops", 0],
  ["channels/:channelId/messages/:messageId/undo", 0],
  ["channels/:channelId/blocks/:blockId/answer", 0],
  ["channels/:channelId/blocks/:blockId/yjs", 0],
  ["channels/:channelId/collaborators/reconcile", 0],
  ["channels/:channelId/document", 0],
  ["channels/:channelId/document/append", 0],
  ["channels/:channelId/document/append/receipt", 0],
  ["channels/:channelId/document/patch", 0],
  ["channels/:channelId/document/cursor", 0],
  ["channels/:channelId/document/session", 0],
  ["channels/:channelId/document/media/:file", 0],
  ["channels/:channelId/document/files/:file", 0],
  ["channels/:channelId/document/comments", 0],
  ["channels/:channelId/document/transactions", 0],
  ["channels/:channelId/document/transactions/undo", 0],
  ["channels/:channelId/document/comments/:commentId/attachments/:attachmentId", 0],
  ["channels/:channelId/document/comments/:commentId", 0],
  ["channels/:channelId/norn-requests/:requestRef/answer", 0],
  ["channels/:channelId/norn-requests/:requestRef/delegate", 0],
  ["channels/:channelId/norn-requests/:requestRef/reclaim", 0],
  ["channels/:channelId/norn-requests/:requestRef/reopen", 0],
  ["channels/:channelId/page-edits/query", 0],
  ["channels/:channelId/memory-cursor-trail", 0],
  ["channels/:channelId/quota-retries/:retryId", 0],
  ["channels/:channelId/read", 0],
  ["channels/:channelId/settings-cards/:messageId", 0],
  ["channels/:channelId/support-handoffs", 0],
  ["channels/:channelId/transfer-proposals", 0],
  ["messages/search", 0],
  ["search/rerank", 0],
  ["apps/github/install", 0],
  ["cli/device/approve", 0],
  ["cli/device/decline", 0],
  ["cli/device/describe", 0],
  ["cli/device/start", 0],
  ["cli/device/token", 0],
  ["cli/exchange-session", 0],
  ["connectors/dingtalk/install/prepare", 0],
  ["connectors/oauth/complete", 0],
  ["connectors/oauth/providers", 0],
  ["connectors/wecom/install/prepare", 0],
  ["migrations/slack", 0],
  ["migrations/slack/oauth/approve", 0],
  ["migrations/slack/oauth/start", 0],
  ["migrations/slack/oauth/token", 0],
  ["migrations/notion/prepare", 0],
  ["migrations/notion/discover", 0],
  ["migrations/notion/sync-pages", 0],
  ["migrations/notion/import-batch", 0],
  ["migrations/notion/oauth/start", 0],
  ["migrations/notion/oauth/complete", 0],
  ["migrations/notion/media", 0],
  ["setup-intents", 0],
  ["setup-intents/:intentId", 0],
  ["setup-intents/:intentId/approve", 0],
  ["setup-intents/:intentId/decline", 0],
  ["machine-daemons", 0],
  ["machine-daemons/cli-update-check", 0],
  ["machine-daemons/harness-actions", 0],
  ["machine-daemons/harness-actions/:controlId", 0],
  ["machine-daemons/log-excerpts", 0],
  ["machine-daemons/log-excerpts/:controlId", 0],
  ["machine-daemons/worktree-actions", 0],
  ["machine-daemons/worktree-actions/:controlId", 0],
  ["machines/:machineId", 0],
  ["machines/:machineId/auto-assign", 0],
  ["machines/:machineId/rejoin", 0],
  ["machines/:machineId/name", 0],
  ["machines/:machineId/resource-history", 0],
  ["observable/desktop-daemon-failure", 0],
  ["observable/events", 0],
  ["observable/onboarding-step", 0],
  ["observable/startup-timing", 0],
  ["observable/channel-switch-timing", 0],
  ["personal-space", 0],
  ["push/config", 0],
  ["push/devices", 0],
  ["push/devices/:deviceId", 0],
  ["shared-memory", 0],
  ["workspaces", 0],
  ["relay-v2/message-attachments/product-media", 0],
  ["relay-v2/message-attachments/product-media/stream-ticket", 0],
  ["relay-v2/message-attachments/product-media/stream", 0],
  ["relay-v2/private-r2/blob-refs", 0],
  ["relay-v2/private-r2/upload-intents", 0],
  ["relay-v2/private-r2/uploads/:intentId/multipart/complete/scope/:visibilityScopeId", 0],
  ["relay-v2/private-r2/uploads/:intentId/multipart/scope/:visibilityScopeId", 0],
  ["space-deletions", 0],
  ["space-invites/:token", 0],
  ["space-invites/:token/accept", 0],
  ["spaces", 0],
  ["spaces/:spaceId", 0],
  ["spaces/:spaceId/admission-policy", 0],
  ["spaces/:spaceId/agent-registrations", 0],
  ["spaces/:spaceId/agent-registrations/commands", 0],
  ["spaces/:spaceId/agent-registrations/query", 0],
  ["spaces/:spaceId/agent-registrations/profiles", 0],
  ["spaces/:spaceId/app-connections", 0],
  ["spaces/:spaceId/app-connections/cloudflare/logins", 0],
  ["spaces/:spaceId/app-connections/cloudflare/logins/:loginId", 0],
  ["spaces/:spaceId/app-connections/dingtalk/install", 0],
  ["spaces/:spaceId/app-connections/feishu/link", 0],
  ["spaces/:spaceId/app-connections/github/installations", 0],
  ["spaces/:spaceId/app-connections/github/installations/:installationId", 0],
  ["spaces/:spaceId/app-connections/gmail/mailboxes", 0],
  ["spaces/:spaceId/app-connections/gmail/notifications", 0],
  ["spaces/:spaceId/app-connections/google/picker", 0],
  ["spaces/:spaceId/app-connections/googlechat/link", 0],
  ["spaces/:spaceId/app-connections/sentry/install", 0],
  ["spaces/:spaceId/app-connections/stripe/accounts", 0],
  ["spaces/:spaceId/app-connections/stripe/accounts/:accountId", 0],
  ["spaces/:spaceId/app-connections/teams/link", 0],
  ["spaces/:spaceId/app-connections/telegram/link", 0],
  ["spaces/:spaceId/app-connections/wecom/install", 0],
  ["spaces/:spaceId/app-connections/x/accounts", 0],
  ["spaces/:spaceId/app-connections/x/accounts/:accountId", 0],
  ["spaces/:spaceId/app-connections/:providerId", 0],
  ["spaces/:spaceId/app-connections/:providerId/check", 0],
  ["spaces/:spaceId/app-connections/:providerId/completion", 0],
  ["spaces/:spaceId/app-connections/:providerId/credentials", 0],
  ["spaces/:spaceId/app-connections/:providerId/oauth/start", 0],
  ["spaces/:spaceId/app-connections/:providerId/policies", 0],
  ["spaces/:spaceId/app-executions", 0],
  ["spaces/:spaceId/app-executions/:executionId/retry", 0],
  ["spaces/:spaceId/billing", 0],
  ["spaces/:spaceId/billing/apple", 0],
  ["spaces/:spaceId/billing/google-play", 0],
  ["spaces/:spaceId/billing/apple/prepare", 0],
  ["spaces/:spaceId/billing/google-play/prepare", 0],
  ["spaces/:spaceId/billing/apple/reconcile", 0],
  ["spaces/:spaceId/billing/google-play/reconcile", 0],
  ["spaces/:spaceId/billing/redeem", 0],
  ["spaces/:spaceId/billing/checkout", 0],
  ["spaces/:spaceId/billing/credits/checkout", 0],
  ["spaces/:spaceId/billing/credits/reconcile", 0],
  ["spaces/:spaceId/billing/portal", 0],
  ["spaces/:spaceId/billing/reconcile", 0],
  ["spaces/:spaceId/channel-about", 0],
  ["spaces/:spaceId/channel-transfers", 0],
  ["spaces/:spaceId/channel-transfers/:proposalId/ack", 0],
  ["spaces/:spaceId/channel-view-preference", 0],
  ["spaces/:spaceId/channels/:channelId/deletion", 0],
  ["spaces/:spaceId/containers/:containerId/blocks", 0],
  ["spaces/:spaceId/containers/:containerId/blocks/:blockId", 0],
  ["spaces/:spaceId/cross-space-read-grants/:grantId", 0],
  ["spaces/:spaceId/cross-space-read-grants/:grantId/decision", 0],
  ["spaces/:spaceId/faces/*", 0],
  ["spaces/:spaceId/governance/*", 0],
  ["spaces/:spaceId/invite-emails", 0],
  ["spaces/:spaceId/invites", 0],
  ["spaces/:spaceId/join", 0],
  ["spaces/:spaceId/join-requests", 0],
  ["spaces/:spaceId/join-requests/:requestId/decide", 0],
  ["spaces/:spaceId/launch-preview", 0],
  ["spaces/:spaceId/launch-targets", 0],
  ["spaces/:spaceId/voice/codex/status", 0],
  ["spaces/:spaceId/voice/codex/actions", 0],
  ["spaces/:spaceId/voice/codex/actions/:controlId", 0],
  ["spaces/:spaceId/locale-preference", 0],
  ["spaces/:spaceId/member-permissions", 0],
  ["spaces/:spaceId/members", 0],
  ["spaces/:spaceId/members/:userId", 0],
  ["spaces/:spaceId/norn-programs/:programId", 0],
  ["spaces/:spaceId/norn-requests", 0],
  ["spaces/:spaceId/norn-requests/:requestRef", 0],
  ["spaces/:spaceId/page-links/*", 0],
  ["spaces/:spaceId/page-migration/*", 0],
  ["spaces/:spaceId/pages/*", 0],
  ["spaces/:spaceId/restore", 0],
  ["spaces/:spaceId/secrets/*", 0],
  ["spaces/:spaceId/support-handoffs/:grantId", 0],
  ["spaces/:spaceId/support-handoffs/:grantId/replies", 0],
  ["spaces/:spaceId/support-handoffs/:grantId/revoke", 0],
  ["spaces/:spaceId/support-handoffs/:grantId/:part", 0],
  ["spaces/:spaceId/welcome", 0],
  ["spaces/:spaceId/standby-collaborator/prepare", 0],
  ["spaces/:spaceId/standby-collaborator", 0],
];

export const ROUTES: readonly RouteSpec[] = ROUTE_PATTERNS.map(([pattern]) => compileRouteSpec(pattern));
