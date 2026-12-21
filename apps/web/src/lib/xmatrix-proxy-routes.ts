import {
  ADMIN_AUDIT_HUB_ROUTE,
  ADMIN_BILLING_GRANTS_HUB_ROUTE,
  ADMIN_OPERATIONS_HUB_ROUTE,
  ADMIN_OVERVIEW_HUB_ROUTE,
  CHANNEL_CREATE_KEY_HEADER,
  HUB_ROUTES,
  SUPPORT_HANDOFF_PARTS,
  adminSpaceDetailHubRoute,
  adminUserDeleteHubRoute,
  adminUserDeletionHubRoute,
  adminUserDetailHubRoute,
  type AppConnectorCompletionDynamicSource,
  type SupportHandoffPart,
} from "@xmatrix/protocol";
import {
  RELAY_V2_BLOB_REF_PATH,
  RELAY_V2_BLOB_UPLOAD_INTENT_PATH,
  RELAY_V2_MESSAGE_ATTACHMENT_PRODUCT_MEDIA_PATH,
  RELAY_V2_MESSAGE_ATTACHMENT_PRODUCT_MEDIA_STREAM_PATH,
  RELAY_V2_MESSAGE_ATTACHMENT_PRODUCT_MEDIA_STREAM_TICKET_PATH,
  relayV2BlobUploadPaths,
} from "@xmatrix/protocol/relay-v2/message-attachment";
import {
  pickSearchParams,
  withSearchParams,
} from "./xmatrix-proxy-handlers.ts";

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
const WEB_DELETE = { DELETE: "submission" } as const;
const WEB_PATCH = { PATCH: "submission" } as const;
const WEB_POST = { POST: "submission" } as const;
const WEB_PUT = { PUT: "submission" } as const;

export type RouteSpec = readonly [
  pattern: string,
  methods: Partial<Record<Method, true | MethodConfig>>,
  target?: RouteTarget,
  webOnly?: Partial<Record<Method, WebReason>>,
];

const G: Partial<Record<Method, true>> = { GET: true };
const P: Partial<Record<Method, true>> = { POST: true };
const D: Partial<Record<Method, true>> = { DELETE: true };
const GP: Partial<Record<Method, true>> = { GET: true, POST: true };
const GPD: Partial<Record<Method, true>> = { GET: true, POST: true, DELETE: true };
const GPu: Partial<Record<Method, true>> = { GET: true, PUT: true };
const GPPu: Partial<Record<Method, true>> = { GET: true, POST: true, PUT: true };
const GPa: Partial<Record<Method, true>> = { GET: true, PATCH: true };
const PaD: Partial<Record<Method, true>> = { PATCH: true, DELETE: true };
const PNoBody: Partial<Record<Method, MethodConfig>> = { POST: { body: false } };
const DBoolBody: Partial<Record<Method, MethodConfig>> = { DELETE: { body: true } };

const picked = (
  base: string | ((params: Params) => string),
  keys: readonly string[],
): RouteTarget => (params, url) =>
  withSearchParams(typeof base === "function" ? base(params) : base, pickSearchParams(url.searchParams, keys));

const spaceSubpath = (
  build: (spaceId: string, subpath: string) => string,
  search = false,
): RouteTarget => (params, url, rest) =>
  `${build(params.spaceId, rest.map(encodeURIComponent).join("/"))}${search ? url.search : ""}`;

const PRODUCT_MEDIA_HEADERS = [
  "content-type", "content-length", "accept-ranges", "content-range", "cache-control", "etag",
  "content-security-policy", "content-disposition",
  "x-content-type-options", "referrer-policy", "x-xmatrix-attachment-id", "x-xmatrix-attachment-name",
  "x-xmatrix-attachment-version", "x-xmatrix-attachment-size", "x-xmatrix-content-hash",
] as const;

const PUBLIC_HISTORY_GET: Partial<Record<Method, MethodConfig>> = {
  GET: {
    skipAuthorization: true,
    responseHeaders: ["content-type", "content-length", "cache-control", "x-robots-tag"],
  },
};

const PRODUCT_MEDIA_STREAM_HEADERS = PRODUCT_MEDIA_HEADERS;

export const ROUTES: readonly RouteSpec[] = [
  // Account deletion, auth & profile
  ["account-deletion", GP, HUB_ROUTES.account_deletion, { GET: "account", POST: "account" }],
  ["account-deletion/cancel", P, HUB_ROUTES.account_deletion_cancel, { POST: "account" }],
  ["account-deletion/close-space", P, HUB_ROUTES.account_deletion_close, { POST: "account" }],
  ["account-deletion/leave-space", P, HUB_ROUTES.account_deletion_leave, { POST: "account" }],
  ["account-deletion/status", P, HUB_ROUTES.account_deletion_status, { POST: "account" }],
  ["app-sign-in/token", P, HUB_ROUTES.app_sign_in_token, { POST: "account" }],
  ["extension-sign-in/authorize", P, HUB_ROUTES.extension_sign_in_authorize, { POST: "account" }],
  ["assistant-memory", GP, HUB_ROUTES.assistant_memory, WEB_POST],
  ["login", P, HUB_ROUTES.login, { POST: "account" }],
  ["otp-verify", P, HUB_ROUTES.otp_verify, { POST: "account" }],
  ["status", G, HUB_ROUTES.status, { GET: "public" }],
  ["me", G, HUB_ROUTES.me],
  ["me/diagnostics", { GET: { target: picked(HUB_ROUTES.me_diagnostics, ["build"]) }, PUT: true }, HUB_ROUTES.me_diagnostics, WEB_PUT],
  ["me/codex-voice", { GET: true, PUT: true }, HUB_ROUTES.me_codex_voice],
  ["me/profile", { PATCH: true }, HUB_ROUTES.me_profile, WEB_PATCH],
  ["me/sessions", G, HUB_ROUTES.me_sessions, { GET: "account" }],
  ["me/sessions/revoke", P, HUB_ROUTES.me_session_revoke, { POST: "account" }],
  ["me/sessions/revoke-others", P, HUB_ROUTES.me_sessions_revoke_others, { POST: "account" }],
  ["me/signup-source", P, HUB_ROUTES.me_signup_source, WEB_POST],

  // Admin
  ["admin/audit", G, picked(ADMIN_AUDIT_HUB_ROUTE, ["limit"]), { GET: "administration" }],
  ["admin/operations", G, ADMIN_OPERATIONS_HUB_ROUTE, { GET: "administration" }],
  ["admin/overview", G, picked(ADMIN_OVERVIEW_HUB_ROUTE, ["spaceLimit", "userLimit", "activityDays"]), { GET: "administration" }],
  ["admin/spaces/:spaceId", G, (p) => adminSpaceDetailHubRoute(p.spaceId), { GET: "administration" }],
  ["admin/billing-grants", P, ADMIN_BILLING_GRANTS_HUB_ROUTE, { POST: "administration" }],
  ["admin/users/:userId", G, (p) => adminUserDetailHubRoute(p.userId), { GET: "administration" }],
  ["admin/users/:userId/deletion", G, (p) => adminUserDeletionHubRoute(p.userId), { GET: "administration" }],
  ["admin/users/:userId/delete", P, (p) => adminUserDeleteHubRoute(p.userId), { POST: "administration" }],

  // Agents, launches & traces
  ["agent-environments/commands", P, HUB_ROUTES.agent_environment_command, WEB_POST],
  ["agent-environments/query", P, HUB_ROUTES.agent_environment_query],
  ["agent-instances", G, HUB_ROUTES.agent_instances],
  ["agent-instances/:instanceId/interrupt", P, (p, url) => {
    const spaceId = url.searchParams.get("spaceId")?.trim();
    const channelId = url.searchParams.get("channelId")?.trim();
    if (!spaceId || !channelId) return Response.json({ error: "spaceId and channelId are required" }, { status: 400 });
    return `${HUB_ROUTES.agent_instance(spaceId, channelId, p.instanceId)}/interrupt`;
  }, WEB_POST],
  ["agent-instances/:instanceId", PaD, (p, url) => {
    const spaceId = url.searchParams.get("spaceId")?.trim();
    const channelId = url.searchParams.get("channelId")?.trim();
    if (!spaceId || !channelId) return Response.json({ error: "spaceId and channelId are required" }, { status: 400 });
    return HUB_ROUTES.agent_instance(spaceId, channelId, p.instanceId);
  }, { PATCH: "submission", DELETE: "submission" }],
  ["agent-launches/:launchId/retry", P, (p) => HUB_ROUTES.agent_launch_retry(p.launchId), WEB_POST],
  ["trace/instances/:instanceId/events", G, picked((p) => HUB_ROUTES.trace_instance_events(p.instanceId), ["order", "limit", "since", "before", "waitMs"])],

  // Channels & messages
  ["channels", {
    GET: {
      responseHeaders: ["content-type", "cache-control", "retry-after"],
      target: (_p, url) => {
        const params = pickSearchParams(url.searchParams, ["spaceId"]);
        const token = url.searchParams.get("catalogSyncToken");
        if (token && token.length <= 8_192) params.set("catalogSyncToken", token);
        return withSearchParams(HUB_ROUTES.channels, params);
      },
    },
    POST: { requestHeaders: [CHANNEL_CREATE_KEY_HEADER] },
  }, HUB_ROUTES.channels],
  ["channels/page", { GET: { streamResponse: true } }, picked(HUB_ROUTES.channel_catalog_page, ["spaceId", "view", "filter", "scopeChannelId", "query", "cursor", "includeCounts", "countsOnly"])],
  ["channels/resolve", { POST: { streamResponse: true } }, HUB_ROUTES.channel_catalog_resolve],
  ["channels/open", { POST: { streamResponse: true } }, HUB_ROUTES.channel_open],
  ["channels/tails", { POST: { streamResponse: true } }, HUB_ROUTES.channel_tails],
  ["channels/:channelId", PaD, (p) => HUB_ROUTES.channel(p.channelId), { PATCH: "submission", DELETE: "submission" }],
  ["channels/:channelId/agent-launches/query", P, (p) => HUB_ROUTES.channel_agent_launches(p.channelId)],
  ["channels/:channelId/agent-routing/plan", P, (p) => `/api/channels/${encodeURIComponent(p.channelId)}/agent-routing/plan`, WEB_POST],
  ["channels/:channelId/agent-routing/dispatch", P, (p) => `/api/channels/${encodeURIComponent(p.channelId)}/agent-routing/dispatch`, WEB_POST],
  ["channels/:channelId/annotations", {
    GET: { target: (p, url) => withSearchParams(HUB_ROUTES.channel_annotations(p.channelId), url.searchParams) },
    POST: true,
  }, (p) => HUB_ROUTES.channel_annotations(p.channelId), WEB_POST],
  ["channels/:channelId/annotations/:annotationId", D, (p) => HUB_ROUTES.channel_annotation(p.channelId, p.annotationId), WEB_DELETE],
  ["channels/:channelId/connector-action-requests", G, (p) => HUB_ROUTES.channel_connector_action_requests(p.channelId)],
  ["channels/:channelId/connector-action-requests/:requestId", P, (p) => HUB_ROUTES.channel_connector_action_request(p.channelId, p.requestId), WEB_POST],
  ["channels/:channelId/connector-results/query", P, (p) => HUB_ROUTES.channel_connector_results(p.channelId)],
  ["channels/:channelId/cross-space-read-grants/pending", G, (p) => HUB_ROUTES.channel_pending_cross_space_reads(p.channelId)],
  ["channels/:channelId/executions/:bindingId/recover-reply", {
    GET: { target: picked((p) => HUB_ROUTES.channel_reply_recovery(p.channelId, p.bindingId), ["requestId", "messageId"]) },
    POST: true,
  }, (p) => HUB_ROUTES.channel_reply_recovery(p.channelId, p.bindingId), WEB_POST],
  ["channels/:channelId/github-file", G, picked((p) => `/api/channels/${encodeURIComponent(p.channelId)}/github-file`, ["messageId", "href"])],
  ["channels/:channelId/sharing", G, (p) => `/api/channels/${encodeURIComponent(p.channelId)}/sharing`],
  ["channels/:channelId/publication", { PUT: true }, (p) => `/api/channels/${encodeURIComponent(p.channelId)}/publication`, WEB_PUT],
  ["channels/:channelId/suggest-only", { PUT: true }, (p) => `/api/channels/${encodeURIComponent(p.channelId)}/suggest-only`, WEB_PUT],
  ["channels/:channelId/guests", P, (p) => `/api/channels/${encodeURIComponent(p.channelId)}/guests`, WEB_POST],
  ["channels/:channelId/guests/:email", D, (p) => `/api/channels/${encodeURIComponent(p.channelId)}/guests/${encodeURIComponent(p.email)}`, WEB_DELETE],
  ["channels/:publicId/reader", G, (p) => HUB_ROUTES.channel_short_reader(p.publicId)],
  ["pages/:publicId/reader", G, (p) => HUB_ROUTES.page_short_reader(p.publicId)],
  ["pages/:publicId/reader/media/:file", { GET: { streamResponse: true, requestHeaders: ["range", "if-none-match"] } }, (p) => HUB_ROUTES.page_short_reader_media(p.publicId, p.file), { GET: "media" }],
  ["public/pages/:publicId/history", PUBLIC_HISTORY_GET, (p, url) => withSearchParams(`/api/public/pages/${encodeURIComponent(p.publicId)}/history`, url.searchParams), { GET: "public" }],
  ["public/pages/:publicId/revisions/:revision", PUBLIC_HISTORY_GET, (p) => `/api/public/pages/${encodeURIComponent(p.publicId)}/revisions/${encodeURIComponent(p.revision)}`, { GET: "public" }],
  ["public/spaces/:spaceId/pages/:pageId/history", PUBLIC_HISTORY_GET, (p, url) => withSearchParams(`/api/public/spaces/${encodeURIComponent(p.spaceId)}/pages/${encodeURIComponent(p.pageId)}/history`, url.searchParams), { GET: "public" }],
  ["public/spaces/:spaceId/pages/:pageId/revisions/:revision", PUBLIC_HISTORY_GET, (p) => `/api/public/spaces/${encodeURIComponent(p.spaceId)}/pages/${encodeURIComponent(p.pageId)}/revisions/${encodeURIComponent(p.revision)}`, { GET: "public" }],
  ["public/channels/:publicId/history", PUBLIC_HISTORY_GET, (p) => `/api/public/channels/${encodeURIComponent(p.publicId)}/history`, { GET: "public" }],
  ["public/channels/:publicId/revisions/:revision", PUBLIC_HISTORY_GET, (p) => `/api/public/channels/${encodeURIComponent(p.publicId)}/revisions/${encodeURIComponent(p.revision)}`, { GET: "public" }],
  ["public/spaces/:spaceId/channels/:channelId/history", PUBLIC_HISTORY_GET, (p) => `/api/public/spaces/${encodeURIComponent(p.spaceId)}/channels/${encodeURIComponent(p.channelId)}/history`, { GET: "public" }],
  ["public/spaces/:spaceId/channels/:channelId/revisions/:revision", PUBLIC_HISTORY_GET, (p) => `/api/public/spaces/${encodeURIComponent(p.spaceId)}/channels/${encodeURIComponent(p.channelId)}/revisions/${encodeURIComponent(p.revision)}`, { GET: "public" }],
  ["share/resolve/:kind/:publicId", G, (p) => HUB_ROUTES.share_resolve(p.kind === "channel" ? "channel" : "page", p.publicId)],
  ["spaces/:spaceId/channels/:channelId/reader", G, (p) => `/api/spaces/${encodeURIComponent(p.spaceId)}/channels/${encodeURIComponent(p.channelId)}/reader`],
  ["channels/:channelId/document/history", G, (p) => `/api/channels/${encodeURIComponent(p.channelId)}/document/history`],
  ["channels/:channelId/document/revisions/:revision", G, (p) => `/api/channels/${encodeURIComponent(p.channelId)}/document/revisions/${encodeURIComponent(p.revision)}`],
  ["channels/:channelId/history", { GET: { streamResponse: true } }, (p, url) => withSearchParams(HUB_ROUTES.channel_history(p.channelId), url.searchParams)],
  ["channels/:channelId/outline", G, (p) => HUB_ROUTES.channel_outline(p.channelId)],
  ["channels/:channelId/evaluation-traces", G, (p) => HUB_ROUTES.channel_evaluation_traces(p.channelId)],
  ["channels/:channelId/join", PNoBody, (p) => HUB_ROUTES.channel_join(p.channelId), WEB_POST],
  ["channels/:channelId/leave", PNoBody, (p) => HUB_ROUTES.channel_leave(p.channelId), WEB_POST],
  ["channels/:channelId/space-flows", { POST: true, DELETE: { body: true } }, (p) => HUB_ROUTES.channel_space_flows(p.channelId), { POST: "submission", DELETE: "submission" }],
  ["channels/:channelId/subscriptions", { GET: true, DELETE: { body: true } }, (p) => HUB_ROUTES.channel_subscriptions(p.channelId), WEB_DELETE],
  ["channels/:channelId/subscriptions/:relationId", D, (p) => HUB_ROUTES.channel_subscription(p.channelId, p.relationId), WEB_DELETE],
  ["channels/:channelId/messages", P, (p) => HUB_ROUTES.channel_messages(p.channelId)],
  ["channels/:channelId/messages/:messageId", {
    PATCH: { requestHeaders: ["x-xmatrix-idempotency-key"] },
    DELETE: {
      fixedBody: "{}",
      requestHeaders: ["x-xmatrix-idempotency-key"],
      target: picked((p) => HUB_ROUTES.channel_message(p.channelId, p.messageId), ["expectedEntityVersion", "permanent"]),
    },
  }, (p) => HUB_ROUTES.channel_message(p.channelId, p.messageId), WEB_DELETE],
  ["channels/:channelId/messages/:messageId/attachments", P, (p) => HUB_ROUTES.channel_message_attachments(p.channelId, p.messageId), WEB_POST],
  ["channels/:channelId/messages/:messageId/connector-result", G, (p) => HUB_ROUTES.channel_message_connector_result(p.channelId, p.messageId)],
  ["channels/:channelId/messages/:messageId/decision-evidence", { GET: { responseHeaders: ["content-disposition"] } }, (p, url) => {
    const forwarded = new URLSearchParams();
    for (const key of ["refId", "after"]) if (url.searchParams.has(key)) forwarded.set(key, url.searchParams.get(key)!);
    return withSearchParams(HUB_ROUTES.channel_message_decision_evidence(p.channelId, p.messageId), forwarded);
  }],
  ["channels/:channelId/messages/:messageId/launch-anyway", P, (p) => HUB_ROUTES.channel_message_launch_anyway(p.channelId, p.messageId), WEB_POST],
  ["channels/:channelId/messages/:messageId/launch-choice", P, (p) => HUB_ROUTES.channel_message_launch_choice(p.channelId, p.messageId), WEB_POST],
  ["channels/:channelId/messages/:messageId/reactions", P, (p) => HUB_ROUTES.channel_message_reactions(p.channelId, p.messageId), WEB_POST],
  ["channels/:channelId/messages/:messageId/revisions", G, picked((p) => HUB_ROUTES.channel_message_revisions(p.channelId, p.messageId), ["limit"])],
  ["channels/:channelId/messages/:messageId/settled-ops", G, picked((p) => HUB_ROUTES.channel_message_settled_ops(p.channelId, p.messageId), ["opIds"])],
  ["channels/:channelId/messages/:messageId/undo", P, (p) => HUB_ROUTES.channel_message_undo(p.channelId, p.messageId), WEB_POST],
  ["channels/:channelId/blocks/:blockId/answer", P, (p) => HUB_ROUTES.channel_block_answer(p.channelId, p.blockId)],
  ["channels/:channelId/blocks/:blockId/yjs", P, (p) => HUB_ROUTES.channel_block_yjs(p.channelId, p.blockId)],
  ["channels/:channelId/collaborators/reconcile", P, (p) => HUB_ROUTES.channel_collaborators_reconcile(p.channelId)],
  ["channels/:channelId/document", G, picked(p => HUB_ROUTES.channel_document(p.channelId), ["limit", "beforePosition", "beforeMessageId", "beforeCursor", "anchorBlockId", "focusBlockId"])],
  ["channels/:channelId/document/append", P, p => HUB_ROUTES.channel_document(p.channelId) + "/append"],
  ["channels/:channelId/document/append/receipt", P, p => HUB_ROUTES.channel_document(p.channelId) + "/append/receipt"],
  ["channels/:channelId/document/patch", P, p => HUB_ROUTES.channel_document(p.channelId) + "/patch"],
  ["channels/:channelId/document/cursor", P, p => HUB_ROUTES.channel_document(p.channelId) + "/cursor"],
  ["channels/:channelId/document/session", P, (p) => HUB_ROUTES.channel_document_session(p.channelId)],
  ["channels/:channelId/document/media/:file", { GET: { streamResponse: true, requestHeaders: ["range", "if-none-match"], responseHeaders: PRODUCT_MEDIA_HEADERS } }, (p) => HUB_ROUTES.channel_document_media(p.channelId, p.file)],
  ["channels/:channelId/document/files/:file", { GET: { streamResponse: true, requestHeaders: ["range", "if-none-match"], responseHeaders: PRODUCT_MEDIA_HEADERS } }, (p) => HUB_ROUTES.channel_document_file(p.channelId, p.file)],
  ["channels/:channelId/document/comments", GP, (p) => HUB_ROUTES.channel_document_comments(p.channelId)],
  ["channels/:channelId/document/transactions", P, (p) => HUB_ROUTES.channel_document_transactions(p.channelId)],
  ["channels/:channelId/document/transactions/undo", P, (p) => HUB_ROUTES.channel_document_transactions_undo(p.channelId)],
  ["channels/:channelId/document/comments/:commentId/attachments/:attachmentId", { GET: { streamResponse: true, responseHeaders: PRODUCT_MEDIA_HEADERS } },
    p => HUB_ROUTES.channel_document_comment_attachment(p.channelId, p.commentId, p.attachmentId)],
  ["channels/:channelId/document/comments/:commentId", P, (p) => HUB_ROUTES.channel_document_comment(p.channelId, p.commentId)],
  ["channels/:channelId/norn-requests/:requestRef/answer", P, (p) => HUB_ROUTES.channel_norn_request_answer(p.channelId, p.requestRef)],
  ["channels/:channelId/norn-requests/:requestRef/delegate", P, (p) => HUB_ROUTES.channel_norn_request_delegate(p.channelId, p.requestRef), WEB_POST],
  ["channels/:channelId/norn-requests/:requestRef/reclaim", P, (p) => HUB_ROUTES.channel_norn_request_reclaim(p.channelId, p.requestRef), WEB_POST],
  ["channels/:channelId/norn-requests/:requestRef/reopen", P, (p) => HUB_ROUTES.channel_norn_request_reopen(p.channelId, p.requestRef), WEB_POST],
  ["channels/:channelId/page-edits/query", P, (p) => HUB_ROUTES.channel_page_edits(p.channelId)],
  ["channels/:channelId/memory-cursor-trail", G, picked((p) => HUB_ROUTES.channel_memory_cursor_trail(p.channelId), ["limit"])],
  ["channels/:channelId/quota-retries/:retryId", GP, (p) => HUB_ROUTES.channel_quota_retry(p.channelId, p.retryId), WEB_POST],
  ["channels/:channelId/read", P, (p) => HUB_ROUTES.channel_read(p.channelId)],
  ["channels/:channelId/settings-cards/:messageId", GPu, (p, url) => `${HUB_ROUTES.channel_settings_card(p.channelId, p.messageId)}${url.search}`, WEB_PUT],
  ["channels/:channelId/support-handoffs", P, (p) => HUB_ROUTES.channel_support_handoffs(p.channelId), WEB_POST],
  ["channels/:channelId/transfer-proposals", P, (p) => HUB_ROUTES.channel_transfer_proposals(p.channelId), WEB_POST],
  ["messages/search", G, picked(HUB_ROUTES.message_search, ["spaceId", "query", "cursor", "channelId", "from"])],
  ["search/rerank", P, HUB_ROUTES.search_rerank, WEB_POST],

  // CLI, connectors, migrations & setup
  ["apps/github/install", G, (_p, url) => {
    const modeParam = url.searchParams.get("mode");
    const mode = modeParam === "add" || modeParam === "manage" || modeParam === "install" || modeParam === "account" ? modeParam : undefined;
    return HUB_ROUTES.github_app_install(url.searchParams.get("spaceId") || "", {
      mode,
      installationId: url.searchParams.get("installationId") || undefined,
    });
  }, { GET: "integration" }],
  ["cli/device/approve", P, HUB_ROUTES.device_approve, { POST: "account" }],
  ["cli/device/decline", P, HUB_ROUTES.device_decline, { POST: "account" }],
  ["cli/device/describe", P, HUB_ROUTES.device_describe, { POST: "account" }],
  ["cli/device/start", PNoBody, HUB_ROUTES.device_start, { POST: "account" }],
  ["cli/device/token", P, HUB_ROUTES.device_token, { POST: "account" }],
  ["cli/exchange-session", PNoBody, HUB_ROUTES.exchange_session, { POST: "account" }],
  ["connectors/dingtalk/install/prepare", P, HUB_ROUTES.connector_dingtalk_install_prepare, { POST: "integration" }],
  ["connectors/oauth/complete", P, HUB_ROUTES.connector_oauth_complete, { POST: "integration" }],
  ["connectors/oauth/providers", G, picked(HUB_ROUTES.connector_oauth_providers, ["spaceId"])],
  ["connectors/wecom/install/prepare", P, HUB_ROUTES.connector_wecom_install_prepare, { POST: "integration" }],
  ["migrations/slack", P, HUB_ROUTES.migrations_slack, WEB_POST],
  ["migrations/slack/oauth/approve", P, HUB_ROUTES.slack_oauth_approve, WEB_POST],
  ["migrations/slack/oauth/start", P, HUB_ROUTES.slack_oauth_start, WEB_POST],
  ["migrations/slack/oauth/token", P, HUB_ROUTES.slack_oauth_token, WEB_POST],
  ["migrations/notion/prepare", P, HUB_ROUTES.migrations_notion_prepare, WEB_POST],
  ["migrations/notion/discover", P, HUB_ROUTES.migrations_notion_discover, { POST: "integration" }],
  ["migrations/notion/sync-pages", P, HUB_ROUTES.migrations_notion_sync_pages, { POST: "integration" }],
  ["migrations/notion/import-batch", P, HUB_ROUTES.migrations_notion_import_batch, WEB_POST],
  ["migrations/notion/oauth/start", P, HUB_ROUTES.migrations_notion_oauth_start, { POST: "integration" }],
  ["migrations/notion/oauth/complete", P, HUB_ROUTES.migrations_notion_oauth_complete, { POST: "integration" }],
  ["migrations/notion/media", {
    POST: {
      binaryBody: true,
      requestHeaders: ["content-type", "x-xmatrix-space-id", "x-xmatrix-source-key", "x-xmatrix-parent-page-id", "x-xmatrix-filename"],
      target: picked(HUB_ROUTES.migrations_notion_media, ["spaceId", "sourceKey", "parentPageId", "filename"]),
    },
  }, HUB_ROUTES.migrations_notion_media, { POST: "media" }],
  ["setup-intents", P, HUB_ROUTES.setup_intents, WEB_POST],
  ["setup-intents/:intentId", G, (p) => HUB_ROUTES.setup_intent(p.intentId)],
  ["setup-intents/:intentId/approve", P, (p) => HUB_ROUTES.setup_intent_approve(p.intentId), WEB_POST],
  ["setup-intents/:intentId/decline", PNoBody, (p) => HUB_ROUTES.setup_intent_decline(p.intentId), WEB_POST],

  // Machines, workspaces, push, memory & observability
  ["machine-daemons", G, HUB_ROUTES.machine_daemons],
  ["machine-daemons/cli-update-check", P, HUB_ROUTES.machine_cli_update_check, WEB_POST],
  ["machine-daemons/harness-actions", { GET: { target: picked(HUB_ROUTES.machine_harness_actions, ["machineId"]) }, POST: true }, HUB_ROUTES.machine_harness_actions, WEB_POST],
  ["machine-daemons/harness-actions/:controlId", G, (p) => HUB_ROUTES.machine_harness_action(p.controlId)],
  ["machine-daemons/log-excerpts", P, HUB_ROUTES.machine_log_excerpts, WEB_POST],
  ["machine-daemons/log-excerpts/:controlId", G, (p) => HUB_ROUTES.machine_log_excerpt(p.controlId)],
  ["machine-daemons/worktree-actions", { GET: { target: picked(HUB_ROUTES.machine_worktree_actions, ["machineId"]) }, POST: true }, HUB_ROUTES.machine_worktree_actions, WEB_POST],
  ["machine-daemons/worktree-actions/:controlId", G, (p) => HUB_ROUTES.machine_worktree_action(p.controlId)],
  ["machines/:machineId", D, (p) => HUB_ROUTES.machine(p.machineId), WEB_DELETE],
  ["machines/:machineId/auto-assign", { PUT: true }, (p) => HUB_ROUTES.machine_auto_assign(p.machineId), WEB_PUT],
  ["machines/:machineId/rejoin", P, (p) => HUB_ROUTES.machine_rejoin(p.machineId), WEB_POST],
  ["machines/:machineId/name", GPPu, (p) => HUB_ROUTES.machine_name(p.machineId), { POST: "submission", PUT: "submission" }],
  ["machines/:machineId/resource-history", G, picked((p) => HUB_ROUTES.machine_resource_history(p.machineId), ["range"])],
  ["observable/desktop-daemon-failure", P, HUB_ROUTES.observable_desktop_daemon_failure, WEB_POST],
  ["observable/events", G, (_p, url) => {
    const params = pickSearchParams(url.searchParams, ["limit", "since"]);
    for (const key of ["eventType", "channelId", "agentId"]) {
      for (const value of url.searchParams.getAll(key)) params.append(key, value);
    }
    return withSearchParams(HUB_ROUTES.observable_events, params);
  }],
  ["observable/onboarding-step", P, HUB_ROUTES.observable_onboarding_step, WEB_POST],
  ["observable/startup-timing", P, HUB_ROUTES.observable_startup_timing],
  ["observable/channel-switch-timing", P, HUB_ROUTES.observable_channel_switch_timing],
  ["personal-space", P, HUB_ROUTES.personal_space, WEB_POST],
  ["push/config", G, HUB_ROUTES.push_config],
  ["push/devices", P, HUB_ROUTES.push_devices],
  ["push/devices/:deviceId", D, (p) => HUB_ROUTES.push_device(p.deviceId), WEB_DELETE],
  ["shared-memory", { GET: { target: picked(HUB_ROUTES.shared_memory, ["key", "prefix", "limit"]) }, POST: true }, HUB_ROUTES.shared_memory, WEB_POST],
  ["workspaces", { GET: true, POST: true, DELETE: { body: true } }, HUB_ROUTES.workspaces, { POST: "submission", DELETE: "submission" }],

  // Relay-v2 attachment metadata & multipart control
  ["relay-v2/message-attachments/product-media", {
    POST: { requestHeaders: ["range"], streamResponse: true, responseHeaders: PRODUCT_MEDIA_HEADERS },
  }, RELAY_V2_MESSAGE_ATTACHMENT_PRODUCT_MEDIA_PATH],
  ["relay-v2/message-attachments/product-media/stream-ticket", P, RELAY_V2_MESSAGE_ATTACHMENT_PRODUCT_MEDIA_STREAM_TICKET_PATH],
  ["relay-v2/message-attachments/product-media/stream", {
    GET: { requestHeaders: ["range", "if-none-match"], streamResponse: true, skipAuthorization: true, responseHeaders: PRODUCT_MEDIA_STREAM_HEADERS },
    HEAD: { requestHeaders: ["range", "if-none-match"], streamResponse: true, skipAuthorization: true, responseHeaders: PRODUCT_MEDIA_STREAM_HEADERS },
  }, picked(RELAY_V2_MESSAGE_ATTACHMENT_PRODUCT_MEDIA_STREAM_PATH, ["ticket", "download"])],
  ["relay-v2/private-r2/blob-refs", P, RELAY_V2_BLOB_REF_PATH],
  ["relay-v2/private-r2/upload-intents", P, RELAY_V2_BLOB_UPLOAD_INTENT_PATH],
  ["relay-v2/private-r2/uploads/:intentId/multipart/complete/scope/:visibilityScopeId", P, (p) => relayV2BlobUploadPaths(p.intentId, p.visibilityScopeId).complete],
  ["relay-v2/private-r2/uploads/:intentId/multipart/scope/:visibilityScopeId", P, (p) => relayV2BlobUploadPaths(p.intentId, p.visibilityScopeId).multipart],

  // Spaces, invites, billing, connectors, pages & support
  ["space-deletions", G, HUB_ROUTES.space_deletions, { GET: "account" }],
  ["space-invites/:token", G, (p) => HUB_ROUTES.space_invite(p.token), { GET: "public" }],
  ["space-invites/:token/accept", PNoBody, (p) => HUB_ROUTES.space_invite_accept(p.token), WEB_POST],
  ["spaces", GP, HUB_ROUTES.spaces, WEB_POST],
  ["spaces/:spaceId", { GET: true, PATCH: true, DELETE: true }, (p) => HUB_ROUTES.space(p.spaceId), { PATCH: "submission", DELETE: "submission" }],
  ["spaces/:spaceId/admission-policy", { GET: true, PUT: true, DELETE: true }, (p) => HUB_ROUTES.space_admission_policy(p.spaceId), { PUT: "submission", DELETE: "submission" }],
  ["spaces/:spaceId/agent-registrations", { GET: { streamResponse: true } }, (p, url) =>
    `${HUB_ROUTES.space_agent_registrations(p.spaceId)}${url.searchParams.get("quota") === "refresh" ? "?quota=refresh" : ""}`],
  ["spaces/:spaceId/agent-registrations/commands", P, (p) => HUB_ROUTES.space_agent_registration_command(p.spaceId), WEB_POST],
  ["spaces/:spaceId/agent-registrations/query", P, (p) => HUB_ROUTES.space_agent_registration_query(p.spaceId)],
  ["spaces/:spaceId/agent-registrations/profiles", P, (p) => HUB_ROUTES.space_harness_profile_command(p.spaceId), WEB_POST],
  ["spaces/:spaceId/app-connections", G, (p, url) => HUB_ROUTES.space_app_connections(p.spaceId, url.searchParams.get("channelId")?.trim() || undefined)],
  ["spaces/:spaceId/app-connections/cloudflare/logins", G, (p) => HUB_ROUTES.space_app_connection_cloudflare_logins(p.spaceId)],
  ["spaces/:spaceId/app-connections/cloudflare/logins/:loginId", D, (p) => HUB_ROUTES.space_app_connection_cloudflare_login(p.spaceId, p.loginId), { DELETE: "integration" }],
  ["spaces/:spaceId/app-connections/dingtalk/install", GPPu, (p) => HUB_ROUTES.space_app_connection_dingtalk_install(p.spaceId), { POST: "integration", PUT: "integration" }],
  ["spaces/:spaceId/app-connections/feishu/link", GPD, (p) => HUB_ROUTES.space_app_connection_feishu_link(p.spaceId), { POST: "integration", DELETE: "integration" }],
  ["spaces/:spaceId/app-connections/github/installations", GP, (p) => HUB_ROUTES.space_app_connection_github_installations(p.spaceId), { POST: "integration" }],
  ["spaces/:spaceId/app-connections/github/installations/:installationId", D, (p) => HUB_ROUTES.space_app_connection_github_installation(p.spaceId, p.installationId), { DELETE: "integration" }],
  ["spaces/:spaceId/app-connections/gmail/mailboxes", GPu, (p) => HUB_ROUTES.space_app_connection_gmail_mailboxes(p.spaceId), { PUT: "integration" }],
  ["spaces/:spaceId/app-connections/gmail/notifications", GP, (p) => HUB_ROUTES.space_app_connection_gmail_notifications(p.spaceId), { POST: "integration" }],
  ["spaces/:spaceId/app-connections/google/picker", GP, (p) => HUB_ROUTES.space_app_connection_google_picker(p.spaceId), { GET: "integration", POST: "integration" }],
  ["spaces/:spaceId/app-connections/googlechat/link", GP, (p) => HUB_ROUTES.space_app_connection_googlechat_link(p.spaceId), { POST: "integration" }],
  ["spaces/:spaceId/app-connections/sentry/install", P, (p) => HUB_ROUTES.space_app_connection_sentry_install(p.spaceId), { POST: "integration" }],
  ["spaces/:spaceId/app-connections/stripe/accounts", G, picked((p) => HUB_ROUTES.space_app_connection_stripe_accounts(p.spaceId), ["after"])],
  ["spaces/:spaceId/app-connections/stripe/accounts/:accountId", DBoolBody, (p) => HUB_ROUTES.space_app_connection_stripe_account(p.spaceId, p.accountId), { DELETE: "integration" }],
  ["spaces/:spaceId/app-connections/teams/link", GPD, (p) => HUB_ROUTES.space_app_connection_teams_link(p.spaceId), { POST: "integration", DELETE: "integration" }],
  ["spaces/:spaceId/app-connections/telegram/link", GPD, (p) => HUB_ROUTES.space_app_connection_telegram_link(p.spaceId), { POST: "integration", DELETE: "integration" }],
  ["spaces/:spaceId/app-connections/wecom/install", GPPu, (p) => HUB_ROUTES.space_app_connection_wecom_install(p.spaceId), { POST: "integration", PUT: "integration" }],
  ["spaces/:spaceId/app-connections/x/accounts", GP, (p) => HUB_ROUTES.space_app_connection_x_accounts(p.spaceId), { POST: "integration" }],
  ["spaces/:spaceId/app-connections/x/accounts/:accountId", DBoolBody, (p) => HUB_ROUTES.space_app_connection_x_account(p.spaceId, p.accountId), { DELETE: "integration" }],
  ["spaces/:spaceId/app-connections/:providerId", PaD, (p) => HUB_ROUTES.space_app_connection(p.spaceId, p.providerId), { PATCH: "integration", DELETE: "integration" }],
  ["spaces/:spaceId/app-connections/:providerId/check", PNoBody, (p) => HUB_ROUTES.space_app_connection_check(p.spaceId, p.providerId), { POST: "integration" }],
  ["spaces/:spaceId/app-connections/:providerId/completion", G, (p, url) => {
    const source = url.searchParams.get("source") as AppConnectorCompletionDynamicSource | null;
    const channelId = url.searchParams.get("channelId") || "";
    if (!source || !channelId) return Response.json({ error: "source and channelId are required" }, { status: 400 });
    return HUB_ROUTES.space_app_connection_completion(p.spaceId, p.providerId, source, channelId, url.searchParams.get("parent") || undefined);
  }],
  ["spaces/:spaceId/app-connections/:providerId/credentials", GPu, (p) => HUB_ROUTES.space_app_connection_credentials(p.spaceId, p.providerId), { GET: "integration", PUT: "integration" }],
  ["spaces/:spaceId/app-connections/:providerId/oauth/start", P, (p) => HUB_ROUTES.space_app_connection_oauth_start(p.spaceId, p.providerId), { POST: "integration" }],
  ["spaces/:spaceId/app-connections/:providerId/policies", GPu, (p) => HUB_ROUTES.space_app_connection_policies(p.spaceId, p.providerId), { PUT: "integration" }],
  ["spaces/:spaceId/app-executions", G, (p) => HUB_ROUTES.space_app_executions(p.spaceId)],
  ["spaces/:spaceId/app-executions/:executionId/retry", P, (p) => HUB_ROUTES.space_app_execution_retry(p.spaceId, p.executionId), WEB_POST],
  ["spaces/:spaceId/billing", G, (p) => HUB_ROUTES.space_billing(p.spaceId)],
  ["spaces/:spaceId/billing/apple", G, (p) => HUB_ROUTES.space_billing_apple(p.spaceId)],
  ["spaces/:spaceId/billing/google-play", G, (p) => HUB_ROUTES.space_billing_google_play(p.spaceId)],
  ["spaces/:spaceId/billing/apple/prepare", P, (p) => HUB_ROUTES.space_billing_apple_prepare(p.spaceId), WEB_POST],
  ["spaces/:spaceId/billing/google-play/prepare", P, (p) => HUB_ROUTES.space_billing_google_play_prepare(p.spaceId), WEB_POST],
  ["spaces/:spaceId/billing/apple/reconcile", P, (p) => HUB_ROUTES.space_billing_apple_reconcile(p.spaceId), WEB_POST],
  ["spaces/:spaceId/billing/google-play/reconcile", P, (p) => HUB_ROUTES.space_billing_google_play_reconcile(p.spaceId), WEB_POST],
  ["spaces/:spaceId/billing/redeem", P, (p) => HUB_ROUTES.space_billing_redeem(p.spaceId), WEB_POST],
  ["spaces/:spaceId/billing/checkout", P, (p) => HUB_ROUTES.space_billing_checkout(p.spaceId), WEB_POST],
  ["spaces/:spaceId/billing/credits/checkout", P, (p) => HUB_ROUTES.space_billing_credit_checkout(p.spaceId), WEB_POST],
  ["spaces/:spaceId/billing/credits/reconcile", P, (p) => HUB_ROUTES.space_billing_credit_reconcile(p.spaceId), WEB_POST],
  ["spaces/:spaceId/billing/portal", P, (p) => HUB_ROUTES.space_billing_portal(p.spaceId), WEB_POST],
  ["spaces/:spaceId/billing/reconcile", P, (p) => HUB_ROUTES.space_billing_reconcile(p.spaceId), WEB_POST],
  ["spaces/:spaceId/channel-about", P, (p) => HUB_ROUTES.space_channel_about(p.spaceId), WEB_POST],
  ["spaces/:spaceId/channel-transfers", G, (p, url) => `${HUB_ROUTES.space_channel_transfers(p.spaceId)}${url.search}`],
  ["spaces/:spaceId/channel-transfers/:proposalId/ack", P, (p) => HUB_ROUTES.channel_transfer_ack(p.spaceId, p.proposalId), WEB_POST],
  ["spaces/:spaceId/channel-view-preference", GPa, (p) => HUB_ROUTES.space_channel_view_preference(p.spaceId), WEB_PATCH],
  ["spaces/:spaceId/channels/:channelId/deletion", P, (p) => HUB_ROUTES.channel_deletion(p.spaceId, p.channelId), WEB_POST],
  ["spaces/:spaceId/containers/:containerId/blocks", G,
    picked((p) => HUB_ROUTES.container_blocks(p.spaceId, p.containerId), ["limit", "order"])],
  ["spaces/:spaceId/containers/:containerId/blocks/:blockId", PaD, (p) =>
    HUB_ROUTES.container_block(p.spaceId, p.containerId, p.blockId), { PATCH: "submission", DELETE: "submission" }],
  ["spaces/:spaceId/cross-space-read-grants/:grantId", G, (p) => HUB_ROUTES.cross_space_read_grant(p.spaceId, p.grantId)],
  ["spaces/:spaceId/cross-space-read-grants/:grantId/decision", P, (p) => HUB_ROUTES.cross_space_read_grant_decision(p.spaceId, p.grantId), WEB_POST],
  ["spaces/:spaceId/faces/*", G, spaceSubpath(HUB_ROUTES.space_faces, true)],
  ["spaces/:spaceId/governance/*", GPPu, spaceSubpath(HUB_ROUTES.space_governance)],
  ["spaces/:spaceId/invite-emails", P, (p) => HUB_ROUTES.space_invite_emails(p.spaceId), WEB_POST],
  ["spaces/:spaceId/invites", P, (p) => HUB_ROUTES.space_invites(p.spaceId), WEB_POST],
  ["spaces/:spaceId/join", P, (p) => HUB_ROUTES.space_join(p.spaceId), WEB_POST],
  ["spaces/:spaceId/join-requests", G, (p) => HUB_ROUTES.space_join_requests(p.spaceId)],
  ["spaces/:spaceId/join-requests/:requestId/decide", P, (p) => HUB_ROUTES.space_join_request_decide(p.spaceId, p.requestId), WEB_POST],
  ["spaces/:spaceId/launch-preview", P, (p) => HUB_ROUTES.space_launch_preview(p.spaceId), WEB_POST],
  ["spaces/:spaceId/launch-targets", G, (p) => HUB_ROUTES.space_launch_targets(p.spaceId)],
  ["spaces/:spaceId/voice/codex/status", G, (p) => HUB_ROUTES.space_codex_voice_status(p.spaceId)],
  ["spaces/:spaceId/voice/codex/actions", P, (p) => HUB_ROUTES.space_codex_voice_actions(p.spaceId)],
  ["spaces/:spaceId/voice/codex/actions/:controlId", G, (p) => HUB_ROUTES.space_codex_voice_action(p.spaceId, p.controlId)],
  ["spaces/:spaceId/locale-preference", GPa, (p) => HUB_ROUTES.space_locale_preference(p.spaceId), WEB_PATCH],
  ["spaces/:spaceId/member-permissions", { PATCH: true }, (p) => HUB_ROUTES.space_member_permissions(p.spaceId), WEB_PATCH],
  ["spaces/:spaceId/members", P, (p) => HUB_ROUTES.space_members(p.spaceId), WEB_POST],
  ["spaces/:spaceId/members/:userId", D, (p) => HUB_ROUTES.space_member(p.spaceId, p.userId), WEB_DELETE],
  ["spaces/:spaceId/norn-programs/:programId", G, (p) => HUB_ROUTES.space_norn_program(p.spaceId, p.programId)],
  ["spaces/:spaceId/norn-requests", G, (p) => HUB_ROUTES.space_norn_requests(p.spaceId)],
  ["spaces/:spaceId/norn-requests/:requestRef", G, (p) => HUB_ROUTES.space_norn_request(p.spaceId, p.requestRef)],
  ["spaces/:spaceId/page-links/*", { GET: true, POST: true, PUT: true, DELETE: true }, spaceSubpath(HUB_ROUTES.space_page_links, true)],
  ["spaces/:spaceId/page-migration/*", { GET: true, PUT: true, POST: true, PATCH: true }, spaceSubpath(HUB_ROUTES.space_page_migration)],
  ["spaces/:spaceId/pages/*", {
    GET: { streamResponse: true, requestHeaders: ["range", "if-none-match"] },
    POST: true, PUT: true, PATCH: true, DELETE: true,
  }, spaceSubpath(HUB_ROUTES.space_pages, true)],
  ["spaces/:spaceId/restore", PNoBody, (p) => HUB_ROUTES.space_restore(p.spaceId), WEB_POST],
  ["spaces/:spaceId/secrets/*", { GET: true, PUT: true, DELETE: true }, (p, _url, rest) =>
    rest.length ? HUB_ROUTES.space_secret(p.spaceId, rest.join("/")) : HUB_ROUTES.space_secrets(p.spaceId)],
  ["spaces/:spaceId/support-handoffs/:grantId", G, (p) => HUB_ROUTES.support_handoff(p.spaceId, p.grantId)],
  ["spaces/:spaceId/support-handoffs/:grantId/replies", P, (p) => HUB_ROUTES.support_handoff_replies(p.spaceId, p.grantId), WEB_POST],
  ["spaces/:spaceId/support-handoffs/:grantId/revoke", P, (p) => HUB_ROUTES.support_handoff_revoke(p.spaceId, p.grantId), WEB_POST],
  ["spaces/:spaceId/support-handoffs/:grantId/:part", G, (p, url) => {
    const part = ((SUPPORT_HANDOFF_PARTS as readonly string[]).includes(p.part)
      ? p.part : encodeURIComponent(p.part)) as SupportHandoffPart;
    return withSearchParams(HUB_ROUTES.support_handoff_part(p.spaceId, p.grantId, part), pickSearchParams(url.searchParams, ["limit", "beforeSequence"]));
  }],
  ["spaces/:spaceId/welcome", P, (p) => HUB_ROUTES.space_welcome(p.spaceId), WEB_POST],
  ["spaces/:spaceId/standby-collaborator/prepare", PNoBody, (p) => HUB_ROUTES.space_standby_prepare(p.spaceId), WEB_POST],
  ["spaces/:spaceId/standby-collaborator", P, (p) => HUB_ROUTES.space_standby_collaborator(p.spaceId), WEB_POST],
];
