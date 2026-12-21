/**
 * Browser bearer transport. The app, the same-origin Worker and Hub CORS use
 * this same method/path decision. It never grants access to a resource.
 *
 * Only reads can try another transport after an ambiguous network failure.
 * Commands may obtain a new session after a definite refusal, but a lost
 * response does not mean the command was never committed.
 */
export const EDGE_HUB_PROXY_PREFIX = "/_hub";
export const EDGE_HUB_PROXY_HEADER = "x-xmatrix-edge-hub-proxy";

type Method = "GET" | "HEAD" | "POST" | "PATCH" | "PUT";
type Transport = "read" | "command" | "direct" | "stream";
type Rule = readonly [Method, Transport, string];

// A parameter matches one nonempty segment. No prefix or catch-all grants.
export const HUB_TRANSPORT_ROUTES: readonly Rule[] = [
  ["GET", "read", "auth/me"],
  ["GET", "read", "assistant-memory"],
  ["GET", "read", "me/codex-voice"],
  ["GET", "read", "push/config"],
  ["GET", "read", "agent-instances"],
  ["GET", "read", "trace/instances/:instanceId/events"],
  ["GET", "read", "shared-memory"],
  ["GET", "read", "workspaces"],
  ["GET", "read", "observable/events"],
  ["GET", "read", "machine-daemons"],
  ["GET", "read", "machine-daemons/harness-actions"],
  ["GET", "read", "machine-daemons/harness-actions/:controlId"],
  ["GET", "read", "machine-daemons/log-excerpts/:controlId"],
  ["GET", "read", "machine-daemons/worktree-actions"],
  ["GET", "read", "machine-daemons/worktree-actions/:controlId"],
  ["GET", "read", "machines/:machineId/name"],
  ["GET", "read", "machines/:machineId/resource-history"],
  ["GET", "read", "channels"],
  ["GET", "read", "channels/page"],
  ["GET", "read", "channels/:channelId/history"],
  ["GET", "read", "channels/:channelId/outline"],
  ["GET", "read", "channels/:channelId/annotations"],
  ["GET", "read", "channels/:channelId/github-file"],
  ["GET", "read", "channels/:channelId/subscriptions"],
  ["GET", "read", "channels/:channelId/sharing"],
  ["GET", "read", "channels/:channelId/reader"],
  ["GET", "read", "channels/:channelId/document"],
  ["GET", "read", "channels/:channelId/document/media/:file"],
  ["GET", "read", "channels/:channelId/document/files/:file"],
  ["GET", "read", "channels/:channelId/document/comments"],
  ["GET", "read", "channels/:channelId/document/comments/:commentId/attachments/:attachmentId"],
  ["GET", "read", "channels/:channelId/document/history"],
  ["GET", "read", "channels/:channelId/document/revisions/:number"],
  ["GET", "read", "channels/:channelId/cross-space-read-grants/pending"],
  ["GET", "read", "channels/:channelId/connector-action-requests"],
  ["GET", "read", "channels/:channelId/evaluation-traces"],
  ["GET", "read", "channels/:channelId/memory-cursor-trail"],
  ["GET", "read", "channels/:channelId/messages/:messageId/revisions"],
  ["GET", "read", "channels/:channelId/messages/:messageId/settled-ops"],
  ["GET", "read", "channels/:channelId/messages/:messageId/connector-result"],
  ["GET", "read", "channels/:channelId/messages/:messageId/decision-evidence"],
  ["GET", "read", "channels/:channelId/quota-retries/:retryId"],
  ["GET", "read", "channels/:channelId/settings-cards/:messageId"],
  ["GET", "read", "channels/:channelId/executions/:bindingId/recover-reply"],
  ["GET", "read", "messages/search"],
  ["GET", "read", "connectors/oauth/providers"],
  ["GET", "read", "setup-intents/:intentId"],
  ["GET", "read", "pages/:publicId/reader"],
  ["GET", "read", "share/resolve/channel/:publicId"],
  ["GET", "read", "share/resolve/page/:publicId"],
  ["GET", "read", "spaces"],
  ["GET", "read", "spaces/:spaceId"],
  ["GET", "read", "spaces/:spaceId/admission-policy"],
  ["GET", "read", "spaces/:spaceId/channel-view-preference"],
  ["GET", "read", "spaces/:spaceId/locale-preference"],
  ["GET", "read", "spaces/:spaceId/agent-registrations"],
  ["GET", "read", "spaces/:spaceId/launch-targets"],
  ["GET", "read", "spaces/:spaceId/billing"],
  ["GET", "read", "spaces/:spaceId/billing/apple"],
  ["GET", "read", "spaces/:spaceId/billing/google-play"],
  ["GET", "read", "spaces/:spaceId/app-connections"],
  ["GET", "read", "spaces/:spaceId/app-connections/cloudflare/logins"],
  ["GET", "read", "spaces/:spaceId/app-connections/dingtalk/install"],
  ["GET", "read", "spaces/:spaceId/app-connections/feishu/link"],
  ["GET", "read", "spaces/:spaceId/app-connections/github/installations"],
  ["GET", "read", "spaces/:spaceId/app-connections/gmail/mailboxes"],
  ["GET", "read", "spaces/:spaceId/app-connections/gmail/notifications"],
  ["GET", "read", "spaces/:spaceId/app-connections/googlechat/link"],
  ["GET", "read", "spaces/:spaceId/app-connections/stripe/accounts"],
  ["GET", "read", "spaces/:spaceId/app-connections/teams/link"],
  ["GET", "read", "spaces/:spaceId/app-connections/telegram/link"],
  ["GET", "read", "spaces/:spaceId/app-connections/wecom/install"],
  ["GET", "read", "spaces/:spaceId/app-connections/x/accounts"],
  ["GET", "read", "spaces/:spaceId/app-connections/:providerId/completion"],
  ["GET", "read", "spaces/:spaceId/app-connections/:providerId/policies"],
  ["GET", "read", "spaces/:spaceId/app-executions"],
  ["GET", "read", "spaces/:spaceId/norn-requests"],
  ["GET", "read", "spaces/:spaceId/norn-requests/:requestRef"],
  ["GET", "read", "spaces/:spaceId/norn-programs/:programId"],
  ["GET", "read", "spaces/:spaceId/channel-transfers"],
  ["GET", "read", "spaces/:spaceId/channels/:channelId/reader"],
  ["GET", "read", "spaces/:spaceId/containers/:containerId/blocks"],
  ["GET", "read", "spaces/:spaceId/cross-space-read-grants/:grantId"],
  ["GET", "read", "spaces/:spaceId/governance"],
  ["GET", "read", "spaces/:spaceId/join-requests"],
  ["GET", "read", "spaces/:spaceId/secrets"],
  ["GET", "read", "spaces/:spaceId/support-handoffs/:grantId"],
  ["GET", "read", "spaces/:spaceId/support-handoffs/:grantId/:part"],
  ["GET", "read", "spaces/:spaceId/voice/codex/status"],
  ["GET", "read", "spaces/:spaceId/voice/codex/actions/:controlId"],
  ["GET", "read", "spaces/:spaceId/page-migration"],
  ["GET", "read", "spaces/:spaceId/page-migration/import/repositories"],
  ["GET", "read", "spaces/:spaceId/page-links"],
  ["GET", "read", "spaces/:spaceId/page-links/agents"],
  ["GET", "read", "spaces/:spaceId/faces"],
  ["GET", "read", "spaces/:spaceId/pages"],
  ["GET", "read", "spaces/:spaceId/pages/overview/dream"],
  ["GET", "read", "spaces/:spaceId/pages/overview/live"],
  ["GET", "read", "spaces/:spaceId/pages/:pageId"],
  ["GET", "read", "spaces/:spaceId/pages/:pageId/awareness"],
  ["GET", "read", "spaces/:spaceId/pages/:pageId/blame"],
  ["GET", "read", "spaces/:spaceId/pages/:pageId/automations"],
  ["GET", "read", "spaces/:spaceId/pages/:pageId/suggestions"],
  ["GET", "read", "spaces/:spaceId/pages/:pageId/read"],
  ["GET", "read", "spaces/:spaceId/pages/:pageId/comments"],
  ["GET", "read", "spaces/:spaceId/pages/:pageId/programs"],
  ["GET", "read", "spaces/:spaceId/pages/:pageId/recent-changes"],
  ["GET", "read", "spaces/:spaceId/pages/:pageId/revisions/:number/moment"],
  ["GET", "read", "spaces/:spaceId/pages/:pageId/changes"],
  ["GET", "read", "spaces/:spaceId/pages/:pageId/sharing"],
  ["GET", "read", "spaces/:spaceId/pages/:pageId/reader"],
  ["GET", "read", "spaces/:spaceId/pages/:pageId/github-file"],
  ["GET", "read", "spaces/:spaceId/pages/:pageId/history"],

  ["POST", "read", "secret-requests/status"],
  ["POST", "read", "agent-environments/query"],
  ["POST", "read", "spaces/:spaceId/agent-registrations/query"],
  ["POST", "read", "channels/resolve"],
  ["POST", "read", "channels/open"],
  ["POST", "read", "channels/tails"],
  ["POST", "read", "channels/:channelId/agent-launches/query"],
  ["POST", "read", "channels/:channelId/connector-results/query"],
  ["POST", "read", "channels/:channelId/page-edits/query"],

  ["POST", "command", "observable/startup-timing"],
  ["POST", "command", "observable/channel-switch-timing"],
  ["POST", "command", "push/devices"],
  ["POST", "command", "channels"],
  ["POST", "command", "channels/:channelId/read"],
  ["POST", "command", "channels/:channelId/messages"],
  ["PATCH", "command", "channels/:channelId/messages/:messageId"],
  ["POST", "command", "channels/:channelId/blocks/:blockId/answer"],
  ["POST", "command", "channels/:channelId/blocks/:blockId/yjs"],
  ["POST", "command", "channels/:channelId/document/append"],
  ["POST", "command", "channels/:channelId/document/append/receipt"],
  ["POST", "command", "channels/:channelId/document/session"],
  ["POST", "command", "channels/:channelId/document/transactions"],
  ["POST", "command", "channels/:channelId/document/transactions/undo"],
  ["POST", "command", "channels/:channelId/document/comments"],
  ["POST", "command", "channels/:channelId/document/comments/:commentId"],
  ["POST", "command", "channels/:channelId/document/patch"],
  ["POST", "command", "channels/:channelId/document/cursor"],
  ["POST", "command", "channels/:channelId/collaborators/reconcile"],
  ["POST", "command", "channels/:channelId/norn-requests/:requestRef/answer"],
  ["POST", "command", "spaces/:spaceId/pages/:pageId/live"],
  ["POST", "command", "spaces/:spaceId/pages/overview/briefing"],
  ["PUT", "command", "spaces/:spaceId/pages/overview/seen"],
  ["PUT", "command", "spaces/:spaceId/pages/:pageId/read"],
  ["PUT", "command", "me/codex-voice"],
  ["POST", "command", "spaces/:spaceId/voice/codex/actions"],
  ["POST", "command", "relay-v2/message-attachments/product-media"],
  ["POST", "command", "relay-v2/message-attachments/product-media/stream-ticket"],
  ["POST", "command", "relay-v2/private-r2/upload-intents"],
  ["POST", "command", "relay-v2/private-r2/blob-refs"],

  // Signed URLs select their own transport and never gain an implicit bearer.
  ["GET", "stream", "relay-v2/message-attachments/product-media/stream"],
  ["HEAD", "stream", "relay-v2/message-attachments/product-media/stream"],
  // These require the client's connection or a streaming upload to the Hub.
  ["GET", "direct", "me/diagnostics"],
  ["PUT", "direct", "relay-v2/private-r2/uploads/:intentId/scope/:scopeId"],
  ["POST", "direct", "relay-v2/private-r2/uploads/:intentId/multipart/scope/:scopeId"],
  ["PUT", "direct", "relay-v2/private-r2/uploads/:intentId/multipart/parts/:positive/scope/:scopeId"],
  ["POST", "direct", "relay-v2/private-r2/uploads/:intentId/multipart/complete/scope/:scopeId"],
];

/** Only relative Web proxy paths are candidates. Keep the original URL for cookie renewal. */
export function webProxyHubPath(url: string): string | undefined {
  if (url === "/api/secret-requests/status") return url;
  if (!url.startsWith("/api/xmatrix/")) return undefined;
  const route = url.slice("/api/xmatrix/".length);
  return route === "me" || route.startsWith("me?") ? `/api/auth/${route}` : `/api/${route}`;
}

// Index by resource and length so a request only visits routes in its
// own family. All templates have a static first segment.
type Candidate = { method: Method; transport: Transport; parts: string[] };
const byFamily = new Map<string, Candidate[]>();
for (const [method, transport, path] of HUB_TRANSPORT_ROUTES) {
  const parts = path.split("/");
  const key = `${parts[0]}/${parts.length}`;
  const bucket = byFamily.get(key) ?? [];
  bucket.push({ method, transport, parts });
  byFamily.set(key, bucket);
}

export function matchesHubTransportSegment(segment: string, actual: string): boolean {
  if (!segment.startsWith(":")) return segment === actual;
  if (segment === ":positive") return /^[1-9][0-9]*$/u.test(actual);
  if (segment === ":number") return /^[0-9]+$/u.test(actual);
  return actual.length > 0;
}

function matchingRoutes(pathname: string): Candidate[] {
  if (!pathname.startsWith("/api/")) return [];
  const parts = pathname.slice(5).split("/");
  const candidates = byFamily.get(`${parts[0]}/${parts.length}`);
  return candidates?.filter((route) => route.parts.every((segment, i) => matchesHubTransportSegment(segment, parts[i]))) ?? [];
}

export function hubTransport(method: string, pathname: string): Transport | undefined {
  return matchingRoutes(pathname).find((rule) => rule.method === method)?.transport;
}

export function isEdgeHubRouteAllowed(method: string, pathname: string): boolean {
  const transport = hubTransport(method, pathname);
  return transport !== undefined && transport !== "direct";
}

export function directHubMethods(pathname: string): string[] {
  return matchingRoutes(pathname).map((rule) => rule.method);
}
