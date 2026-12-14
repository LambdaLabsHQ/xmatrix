import {
  ADMIN_AUDIT_HUB_ROUTE,
  ADMIN_OPERATIONS_HUB_ROUTE,
  ADMIN_OVERVIEW_HUB_ROUTE,
  CHANNEL_CREATE_KEY_HEADER,
  HUB_ROUTES,
  SUPPORT_HANDOFF_PARTS,
  adminSpaceDetailHubRoute,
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
  forwardXMatrixRequest,
  pickSearchParams,
  proxyXMatrixRequest,
  withSearchParams,
} from "@/extension-app/hub-proxy";

type Method = "GET" | "HEAD" | "POST" | "PUT" | "PATCH" | "DELETE";
type Params = Record<string, string>;
type ForwardOpts = {
  body?: boolean;
  fixedBody?: string;
  requestHeaders?: readonly string[];
  streamResponse?: boolean;
  responseHeaders?: readonly string[];
  skipAuthorization?: boolean;
};
type RouteTarget =
  | string
  | ((params: Params, url: URL, rest: string[]) => string | Response);
type MethodConfig = ForwardOpts & { target?: RouteTarget };
type RouteSpec = readonly [
  pattern: string,
  methods: Partial<Record<Method, true | MethodConfig>>,
  target?: RouteTarget,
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

const ROUTES: readonly RouteSpec[] = [
  // Account deletion, auth & profile
  ["account-deletion", GP, HUB_ROUTES.account_deletion],
  ["account-deletion/cancel", P, HUB_ROUTES.account_deletion_cancel],
  ["account-deletion/close-space", P, HUB_ROUTES.account_deletion_close],
  ["account-deletion/leave-space", P, HUB_ROUTES.account_deletion_leave],
  ["account-deletion/status", P, HUB_ROUTES.account_deletion_status],
  ["app-sign-in/token", P, HUB_ROUTES.app_sign_in_token],
  ["assistant-memory", GP, HUB_ROUTES.assistant_memory],
  ["login", P, HUB_ROUTES.login],
  ["otp-verify", P, HUB_ROUTES.otp_verify],
  ["status", G, HUB_ROUTES.status],
  ["me", G, HUB_ROUTES.me],
  ["me/diagnostics", { GET: { target: picked(HUB_ROUTES.me_diagnostics, ["build"]) }, PUT: true }, HUB_ROUTES.me_diagnostics],
  ["me/codex-voice", { GET: true, PUT: true }, HUB_ROUTES.me_codex_voice],
  ["me/profile", { PATCH: true }, HUB_ROUTES.me_profile],
  ["me/sessions", G, HUB_ROUTES.me_sessions],
  ["me/sessions/revoke", P, HUB_ROUTES.me_session_revoke],
  ["me/sessions/revoke-others", P, HUB_ROUTES.me_sessions_revoke_others],
  ["me/signup-source", P, HUB_ROUTES.me_signup_source],

  // Admin
  ["admin/audit", G, picked(ADMIN_AUDIT_HUB_ROUTE, ["limit"])],
  ["admin/operations", G, ADMIN_OPERATIONS_HUB_ROUTE],
  ["admin/overview", G, picked(ADMIN_OVERVIEW_HUB_ROUTE, ["spaceLimit", "userLimit", "activityDays"])],
  ["admin/spaces/:spaceId", G, (p) => adminSpaceDetailHubRoute(p.spaceId)],
  ["admin/users/:userId", G, (p) => adminUserDetailHubRoute(p.userId)],

  // Agents, launches & traces
  ["agent-environments/commands", P, HUB_ROUTES.agent_environment_command],
  ["agent-environments/query", P, HUB_ROUTES.agent_environment_query],
  ["agent-instances", G, HUB_ROUTES.agent_instances],
  ["agent-instances/:instanceId/interrupt", P, (p, url) => {
    const spaceId = url.searchParams.get("spaceId")?.trim();
    const channelId = url.searchParams.get("channelId")?.trim();
    if (!spaceId || !channelId) return Response.json({ error: "spaceId and channelId are required" }, { status: 400 });
    return `${HUB_ROUTES.agent_instance(spaceId, channelId, p.instanceId)}/interrupt`;
  }],
  ["agent-instances/:instanceId", PaD, (p, url) => {
    const spaceId = url.searchParams.get("spaceId")?.trim();
    const channelId = url.searchParams.get("channelId")?.trim();
    if (!spaceId || !channelId) return Response.json({ error: "spaceId and channelId are required" }, { status: 400 });
    return HUB_ROUTES.agent_instance(spaceId, channelId, p.instanceId);
  }],
  ["agent-launches/:launchId/retry", P, (p) => HUB_ROUTES.agent_launch_retry(p.launchId)],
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
  ["channels/:channelId", PaD, (p) => HUB_ROUTES.channel(p.channelId)],
  ["channels/:channelId/agent-launches/query", P, (p) => HUB_ROUTES.channel_agent_launches(p.channelId)],
  ["channels/:channelId/agent-routing/plan", P, (p) => `/api/channels/${encodeURIComponent(p.channelId)}/agent-routing/plan`],
  ["channels/:channelId/agent-routing/dispatch", P, (p) => `/api/channels/${encodeURIComponent(p.channelId)}/agent-routing/dispatch`],
  ["channels/:channelId/annotations", {
    GET: { target: (p, url) => withSearchParams(HUB_ROUTES.channel_annotations(p.channelId), url.searchParams) },
    POST: true,
  }, (p) => HUB_ROUTES.channel_annotations(p.channelId)],
  ["channels/:channelId/annotations/:annotationId", D, (p) => HUB_ROUTES.channel_annotation(p.channelId, p.annotationId)],
  ["channels/:channelId/connector-action-requests", G, (p) => HUB_ROUTES.channel_connector_action_requests(p.channelId)],
  ["channels/:channelId/connector-action-requests/:requestId", P, (p) => HUB_ROUTES.channel_connector_action_request(p.channelId, p.requestId)],
  ["channels/:channelId/connector-results/query", P, (p) => HUB_ROUTES.channel_connector_results(p.channelId)],
  ["channels/:channelId/cross-space-read-grants/pending", G, (p) => HUB_ROUTES.channel_pending_cross_space_reads(p.channelId)],
  ["channels/:channelId/github-file", G, picked((p) => `/api/channels/${encodeURIComponent(p.channelId)}/github-file`, ["messageId", "href"])],
  ["channels/:channelId/sharing", G, (p) => `/api/channels/${encodeURIComponent(p.channelId)}/sharing`],
  ["channels/:channelId/publication", { PUT: true }, (p) => `/api/channels/${encodeURIComponent(p.channelId)}/publication`],
  ["channels/:channelId/suggest-only", { PUT: true }, (p) => `/api/channels/${encodeURIComponent(p.channelId)}/suggest-only`],
  ["channels/:channelId/guests", P, (p) => `/api/channels/${encodeURIComponent(p.channelId)}/guests`],
  ["channels/:channelId/guests/:email", D, (p) => `/api/channels/${encodeURIComponent(p.channelId)}/guests/${encodeURIComponent(p.email)}`],
  ["channels/:publicId/reader", G, (p) => HUB_ROUTES.channel_short_reader(p.publicId)],
  ["pages/:publicId/reader", G, (p) => HUB_ROUTES.page_short_reader(p.publicId)],
  ["pages/:publicId/reader/media/:file", { GET: { streamResponse: true, requestHeaders: ["range", "if-none-match"] } }, (p) => HUB_ROUTES.page_short_reader_media(p.publicId, p.file)],
  ["public/pages/:publicId/history", PUBLIC_HISTORY_GET, (p, url) => withSearchParams(`/api/public/pages/${encodeURIComponent(p.publicId)}/history`, url.searchParams)],
  ["public/pages/:publicId/revisions/:revision", PUBLIC_HISTORY_GET, (p) => `/api/public/pages/${encodeURIComponent(p.publicId)}/revisions/${encodeURIComponent(p.revision)}`],
  ["public/spaces/:spaceId/pages/:pageId/history", PUBLIC_HISTORY_GET, (p, url) => withSearchParams(`/api/public/spaces/${encodeURIComponent(p.spaceId)}/pages/${encodeURIComponent(p.pageId)}/history`, url.searchParams)],
  ["public/spaces/:spaceId/pages/:pageId/revisions/:revision", PUBLIC_HISTORY_GET, (p) => `/api/public/spaces/${encodeURIComponent(p.spaceId)}/pages/${encodeURIComponent(p.pageId)}/revisions/${encodeURIComponent(p.revision)}`],
  ["public/channels/:publicId/history", PUBLIC_HISTORY_GET, (p) => `/api/public/channels/${encodeURIComponent(p.publicId)}/history`],
  ["public/channels/:publicId/revisions/:revision", PUBLIC_HISTORY_GET, (p) => `/api/public/channels/${encodeURIComponent(p.publicId)}/revisions/${encodeURIComponent(p.revision)}`],
  ["public/spaces/:spaceId/channels/:channelId/history", PUBLIC_HISTORY_GET, (p) => `/api/public/spaces/${encodeURIComponent(p.spaceId)}/channels/${encodeURIComponent(p.channelId)}/history`],
  ["public/spaces/:spaceId/channels/:channelId/revisions/:revision", PUBLIC_HISTORY_GET, (p) => `/api/public/spaces/${encodeURIComponent(p.spaceId)}/channels/${encodeURIComponent(p.channelId)}/revisions/${encodeURIComponent(p.revision)}`],
  ["share/resolve/:kind/:publicId", G, (p) => HUB_ROUTES.share_resolve(p.kind === "channel" ? "channel" : "page", p.publicId)],
  ["spaces/:spaceId/channels/:channelId/reader", G, (p) => `/api/spaces/${encodeURIComponent(p.spaceId)}/channels/${encodeURIComponent(p.channelId)}/reader`],
  ["channels/:channelId/document/history", G, (p) => `/api/channels/${encodeURIComponent(p.channelId)}/document/history`],
  ["channels/:channelId/document/revisions/:revision", G, (p) => `/api/channels/${encodeURIComponent(p.channelId)}/document/revisions/${encodeURIComponent(p.revision)}`],
  ["channels/:channelId/history", { GET: { streamResponse: true } }, (p, url) => withSearchParams(HUB_ROUTES.channel_history(p.channelId), url.searchParams)],
  ["channels/:channelId/outline", G, (p) => HUB_ROUTES.channel_outline(p.channelId)],
  ["channels/:channelId/evaluation-traces", G, (p) => HUB_ROUTES.channel_evaluation_traces(p.channelId)],
  ["channels/:channelId/join", PNoBody, (p) => HUB_ROUTES.channel_join(p.channelId)],
  ["channels/:channelId/leave", PNoBody, (p) => HUB_ROUTES.channel_leave(p.channelId)],
  ["channels/:channelId/messages", P, (p) => HUB_ROUTES.channel_messages(p.channelId)],
  ["channels/:channelId/messages/:messageId", {
    PATCH: true,
    DELETE: {
      fixedBody: "{}",
      requestHeaders: ["x-xmatrix-idempotency-key"],
      target: picked((p) => HUB_ROUTES.channel_message(p.channelId, p.messageId), ["expectedEntityVersion", "permanent"]),
    },
  }, (p) => HUB_ROUTES.channel_message(p.channelId, p.messageId)],
  ["channels/:channelId/messages/:messageId/attachments", P, (p) => HUB_ROUTES.channel_message_attachments(p.channelId, p.messageId)],
  ["channels/:channelId/messages/:messageId/connector-result", G, (p) => HUB_ROUTES.channel_message_connector_result(p.channelId, p.messageId)],
  ["channels/:channelId/messages/:messageId/decision-evidence", { GET: { responseHeaders: ["content-disposition"] } }, (p, url) => {
    const forwarded = new URLSearchParams();
    for (const key of ["refId", "after"]) if (url.searchParams.has(key)) forwarded.set(key, url.searchParams.get(key)!);
    return withSearchParams(HUB_ROUTES.channel_message_decision_evidence(p.channelId, p.messageId), forwarded);
  }],
  ["channels/:channelId/messages/:messageId/launch-anyway", P, (p) => HUB_ROUTES.channel_message_launch_anyway(p.channelId, p.messageId)],
  ["channels/:channelId/messages/:messageId/launch-choice", P, (p) => HUB_ROUTES.channel_message_launch_choice(p.channelId, p.messageId)],
  ["channels/:channelId/messages/:messageId/reactions", P, (p) => HUB_ROUTES.channel_message_reactions(p.channelId, p.messageId)],
  ["channels/:channelId/messages/:messageId/revisions", G, picked((p) => HUB_ROUTES.channel_message_revisions(p.channelId, p.messageId), ["limit"])],
  ["channels/:channelId/messages/:messageId/settled-ops", G, picked((p) => HUB_ROUTES.channel_message_settled_ops(p.channelId, p.messageId), ["opIds"])],
  ["channels/:channelId/messages/:messageId/undo", P, (p) => HUB_ROUTES.channel_message_undo(p.channelId, p.messageId)],
  ["channels/:channelId/blocks/:blockId/yjs", P, (p) => HUB_ROUTES.channel_block_yjs(p.channelId, p.blockId)],
  ["channels/:channelId/collaborators/reconcile", P, (p) => HUB_ROUTES.channel_collaborators_reconcile(p.channelId)],
  ["channels/:channelId/document/comments/:commentId", P, (p) => HUB_ROUTES.channel_document_comment(p.channelId, p.commentId)],
  ["channels/:channelId/norn-requests/:requestRef/answer", P, (p) => HUB_ROUTES.channel_norn_request_answer(p.channelId, p.requestRef)],
  ["channels/:channelId/norn-requests/:requestRef/delegate", P, (p) => HUB_ROUTES.channel_norn_request_delegate(p.channelId, p.requestRef)],
  ["channels/:channelId/norn-requests/:requestRef/reclaim", P, (p) => HUB_ROUTES.channel_norn_request_reclaim(p.channelId, p.requestRef)],
  ["channels/:channelId/norn-requests/:requestRef/reopen", P, (p) => HUB_ROUTES.channel_norn_request_reopen(p.channelId, p.requestRef)],
  ["channels/:channelId/page-edits/query", P, (p) => HUB_ROUTES.channel_page_edits(p.channelId)],
  ["channels/:channelId/memory-cursor-trail", G, picked((p) => HUB_ROUTES.channel_memory_cursor_trail(p.channelId), ["limit"])],
  ["channels/:channelId/quota-retries/:retryId", GP, (p) => HUB_ROUTES.channel_quota_retry(p.channelId, p.retryId)],
  ["channels/:channelId/read", P, (p) => HUB_ROUTES.channel_read(p.channelId)],
  ["channels/:channelId/settings-cards/:messageId", GPu, (p, url) => `${HUB_ROUTES.channel_settings_card(p.channelId, p.messageId)}${url.search}`],
  ["channels/:channelId/support-handoffs", P, (p) => HUB_ROUTES.channel_support_handoffs(p.channelId)],
  ["channels/:channelId/transfer-proposals", P, (p) => HUB_ROUTES.channel_transfer_proposals(p.channelId)],
  ["messages/search", G, picked(HUB_ROUTES.message_search, ["spaceId", "query", "cursor", "channelId", "from"])],
  ["search/rerank", P, HUB_ROUTES.search_rerank],

  // CLI, connectors, migrations & setup
  ["apps/github/install", G, (_p, url) => {
    const modeParam = url.searchParams.get("mode");
    const mode = modeParam === "add" || modeParam === "manage" || modeParam === "install" || modeParam === "account" ? modeParam : undefined;
    return HUB_ROUTES.github_app_install(url.searchParams.get("spaceId") || "", {
      mode,
      installationId: url.searchParams.get("installationId") || undefined,
    });
  }],
  ["cli/device/approve", P, HUB_ROUTES.device_approve],
  ["cli/device/decline", P, HUB_ROUTES.device_decline],
  ["cli/device/describe", P, HUB_ROUTES.device_describe],
  ["cli/device/start", PNoBody, HUB_ROUTES.device_start],
  ["cli/device/token", P, HUB_ROUTES.device_token],
  ["cli/exchange-session", PNoBody, HUB_ROUTES.exchange_session],
  ["connectors/dingtalk/install/prepare", P, HUB_ROUTES.connector_dingtalk_install_prepare],
  ["connectors/oauth/complete", P, HUB_ROUTES.connector_oauth_complete],
  ["connectors/oauth/providers", G, picked(HUB_ROUTES.connector_oauth_providers, ["spaceId"])],
  ["connectors/wecom/install/prepare", P, HUB_ROUTES.connector_wecom_install_prepare],
  ["migrations/slack", P, HUB_ROUTES.migrations_slack],
  ["migrations/slack/oauth/approve", P, HUB_ROUTES.slack_oauth_approve],
  ["migrations/slack/oauth/start", P, HUB_ROUTES.slack_oauth_start],
  ["migrations/slack/oauth/token", P, HUB_ROUTES.slack_oauth_token],
  ["setup-intents", P, HUB_ROUTES.setup_intents],
  ["setup-intents/:intentId", G, (p) => HUB_ROUTES.setup_intent(p.intentId)],
  ["setup-intents/:intentId/approve", P, (p) => HUB_ROUTES.setup_intent_approve(p.intentId)],
  ["setup-intents/:intentId/decline", PNoBody, (p) => HUB_ROUTES.setup_intent_decline(p.intentId)],

  // Machines, workspaces, push, memory & observability
  ["machine-daemons", G, HUB_ROUTES.machine_daemons],
  ["machine-daemons/cli-update-check", P, HUB_ROUTES.machine_cli_update_check],
  ["machine-daemons/harness-actions", { GET: { target: picked(HUB_ROUTES.machine_harness_actions, ["machineId"]) }, POST: true }, HUB_ROUTES.machine_harness_actions],
  ["machine-daemons/harness-actions/:controlId", G, (p) => HUB_ROUTES.machine_harness_action(p.controlId)],
  ["machine-daemons/log-excerpts", P, HUB_ROUTES.machine_log_excerpts],
  ["machine-daemons/log-excerpts/:controlId", G, (p) => HUB_ROUTES.machine_log_excerpt(p.controlId)],
  ["machine-daemons/worktree-actions", { GET: { target: picked(HUB_ROUTES.machine_worktree_actions, ["machineId"]) }, POST: true }, HUB_ROUTES.machine_worktree_actions],
  ["machine-daemons/worktree-actions/:controlId", G, (p) => HUB_ROUTES.machine_worktree_action(p.controlId)],
  ["machines/:machineId", D, (p) => HUB_ROUTES.machine(p.machineId)],
  ["machines/:machineId/auto-assign", { PUT: true }, (p) => HUB_ROUTES.machine_auto_assign(p.machineId)],
  ["machines/:machineId/name", GPPu, (p) => HUB_ROUTES.machine_name(p.machineId)],
  ["machines/:machineId/resource-history", G, picked((p) => HUB_ROUTES.machine_resource_history(p.machineId), ["range"])],
  ["observable/desktop-daemon-failure", P, HUB_ROUTES.observable_desktop_daemon_failure],
  ["observable/events", G, (_p, url) => {
    const params = pickSearchParams(url.searchParams, ["limit", "since"]);
    for (const key of ["eventType", "channelId", "agentId"]) {
      for (const value of url.searchParams.getAll(key)) params.append(key, value);
    }
    return withSearchParams(HUB_ROUTES.observable_events, params);
  }],
  ["observable/onboarding-step", P, HUB_ROUTES.observable_onboarding_step],
  ["observable/startup-timing", P, HUB_ROUTES.observable_startup_timing],
  ["personal-space", P, HUB_ROUTES.personal_space],
  ["push/config", G, HUB_ROUTES.push_config],
  ["push/devices", P, HUB_ROUTES.push_devices],
  ["push/devices/:deviceId", D, (p) => HUB_ROUTES.push_device(p.deviceId)],
  ["shared-memory", { GET: { target: picked(HUB_ROUTES.shared_memory, ["key", "prefix", "limit"]) }, POST: true }, HUB_ROUTES.shared_memory],
  ["workspaces", { GET: true, POST: true, DELETE: { body: true } }, HUB_ROUTES.workspaces],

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
  ["space-deletions", G, HUB_ROUTES.space_deletions],
  ["space-invites/:token", G, (p) => HUB_ROUTES.space_invite(p.token)],
  ["space-invites/:token/accept", PNoBody, (p) => HUB_ROUTES.space_invite_accept(p.token)],
  ["spaces", GP, HUB_ROUTES.spaces],
  ["spaces/:spaceId", { GET: true, PATCH: true, DELETE: true }, (p) => HUB_ROUTES.space(p.spaceId)],
  ["spaces/:spaceId/admission-policy", { GET: true, PUT: true, DELETE: true }, (p) => HUB_ROUTES.space_admission_policy(p.spaceId)],
  ["spaces/:spaceId/agent-registrations", { GET: { streamResponse: true } }, (p, url) =>
    `${HUB_ROUTES.space_agent_registrations(p.spaceId)}${url.searchParams.get("quota") === "refresh" ? "?quota=refresh" : ""}`],
  ["spaces/:spaceId/agent-registrations/commands", P, (p) => HUB_ROUTES.space_agent_registration_command(p.spaceId)],
  ["spaces/:spaceId/agent-registrations/query", P, (p) => HUB_ROUTES.space_agent_registration_query(p.spaceId)],
  ["spaces/:spaceId/agent-registrations/profiles", P, (p) => HUB_ROUTES.space_harness_profile_command(p.spaceId)],
  ["spaces/:spaceId/app-connections", G, (p, url) => HUB_ROUTES.space_app_connections(p.spaceId, url.searchParams.get("channelId")?.trim() || undefined)],
  ["spaces/:spaceId/app-connections/cloudflare/logins", G, (p) => HUB_ROUTES.space_app_connection_cloudflare_logins(p.spaceId)],
  ["spaces/:spaceId/app-connections/cloudflare/logins/:loginId", D, (p) => HUB_ROUTES.space_app_connection_cloudflare_login(p.spaceId, p.loginId)],
  ["spaces/:spaceId/app-connections/dingtalk/install", GPPu, (p) => HUB_ROUTES.space_app_connection_dingtalk_install(p.spaceId)],
  ["spaces/:spaceId/app-connections/feishu/link", GPD, (p) => HUB_ROUTES.space_app_connection_feishu_link(p.spaceId)],
  ["spaces/:spaceId/app-connections/github/installations", GP, (p) => HUB_ROUTES.space_app_connection_github_installations(p.spaceId)],
  ["spaces/:spaceId/app-connections/github/installations/:installationId", D, (p) => HUB_ROUTES.space_app_connection_github_installation(p.spaceId, p.installationId)],
  ["spaces/:spaceId/app-connections/gmail/mailboxes", GPu, (p) => HUB_ROUTES.space_app_connection_gmail_mailboxes(p.spaceId)],
  ["spaces/:spaceId/app-connections/gmail/notifications", GP, (p) => HUB_ROUTES.space_app_connection_gmail_notifications(p.spaceId)],
  ["spaces/:spaceId/app-connections/google/picker", GP, (p) => HUB_ROUTES.space_app_connection_google_picker(p.spaceId)],
  ["spaces/:spaceId/app-connections/googlechat/link", GP, (p) => HUB_ROUTES.space_app_connection_googlechat_link(p.spaceId)],
  ["spaces/:spaceId/app-connections/sentry/install", P, (p) => HUB_ROUTES.space_app_connection_sentry_install(p.spaceId)],
  ["spaces/:spaceId/app-connections/stripe/accounts", G, picked((p) => HUB_ROUTES.space_app_connection_stripe_accounts(p.spaceId), ["after"])],
  ["spaces/:spaceId/app-connections/stripe/accounts/:accountId", DBoolBody, (p) => HUB_ROUTES.space_app_connection_stripe_account(p.spaceId, p.accountId)],
  ["spaces/:spaceId/app-connections/teams/link", GPD, (p) => HUB_ROUTES.space_app_connection_teams_link(p.spaceId)],
  ["spaces/:spaceId/app-connections/telegram/link", GPD, (p) => HUB_ROUTES.space_app_connection_telegram_link(p.spaceId)],
  ["spaces/:spaceId/app-connections/wecom/install", GPPu, (p) => HUB_ROUTES.space_app_connection_wecom_install(p.spaceId)],
  ["spaces/:spaceId/app-connections/x/accounts", GP, (p) => HUB_ROUTES.space_app_connection_x_accounts(p.spaceId)],
  ["spaces/:spaceId/app-connections/x/accounts/:accountId", DBoolBody, (p) => HUB_ROUTES.space_app_connection_x_account(p.spaceId, p.accountId)],
  ["spaces/:spaceId/app-connections/:providerId", PaD, (p) => HUB_ROUTES.space_app_connection(p.spaceId, p.providerId)],
  ["spaces/:spaceId/app-connections/:providerId/check", PNoBody, (p) => HUB_ROUTES.space_app_connection_check(p.spaceId, p.providerId)],
  ["spaces/:spaceId/app-connections/:providerId/completion", G, (p, url) => {
    const source = url.searchParams.get("source") as AppConnectorCompletionDynamicSource | null;
    const channelId = url.searchParams.get("channelId") || "";
    if (!source || !channelId) return Response.json({ error: "source and channelId are required" }, { status: 400 });
    return HUB_ROUTES.space_app_connection_completion(p.spaceId, p.providerId, source, channelId, url.searchParams.get("parent") || undefined);
  }],
  ["spaces/:spaceId/app-connections/:providerId/credentials", GPu, (p) => HUB_ROUTES.space_app_connection_credentials(p.spaceId, p.providerId)],
  ["spaces/:spaceId/app-connections/:providerId/oauth/start", P, (p) => HUB_ROUTES.space_app_connection_oauth_start(p.spaceId, p.providerId)],
  ["spaces/:spaceId/app-connections/:providerId/policies", GPu, (p) => HUB_ROUTES.space_app_connection_policies(p.spaceId, p.providerId)],
  ["spaces/:spaceId/app-executions", G, (p) => HUB_ROUTES.space_app_executions(p.spaceId)],
  ["spaces/:spaceId/app-executions/:executionId/retry", P, (p) => HUB_ROUTES.space_app_execution_retry(p.spaceId, p.executionId)],
  ["spaces/:spaceId/billing", G, (p) => HUB_ROUTES.space_billing(p.spaceId)],
  ["spaces/:spaceId/billing/apple", G, (p) => HUB_ROUTES.space_billing_apple(p.spaceId)],
  ["spaces/:spaceId/billing/apple/prepare", P, (p) => HUB_ROUTES.space_billing_apple_prepare(p.spaceId)],
  ["spaces/:spaceId/billing/apple/reconcile", P, (p) => HUB_ROUTES.space_billing_apple_reconcile(p.spaceId)],
  ["spaces/:spaceId/billing/checkout", P, (p) => HUB_ROUTES.space_billing_checkout(p.spaceId)],
  ["spaces/:spaceId/billing/credits/checkout", P, (p) => HUB_ROUTES.space_billing_credit_checkout(p.spaceId)],
  ["spaces/:spaceId/billing/credits/reconcile", P, (p) => HUB_ROUTES.space_billing_credit_reconcile(p.spaceId)],
  ["spaces/:spaceId/billing/portal", P, (p) => HUB_ROUTES.space_billing_portal(p.spaceId)],
  ["spaces/:spaceId/billing/reconcile", P, (p) => HUB_ROUTES.space_billing_reconcile(p.spaceId)],
  ["spaces/:spaceId/channel-about", P, (p) => HUB_ROUTES.space_channel_about(p.spaceId)],
  ["spaces/:spaceId/channel-transfers", G, (p, url) => `${HUB_ROUTES.space_channel_transfers(p.spaceId)}${url.search}`],
  ["spaces/:spaceId/channel-transfers/:proposalId/ack", P, (p) => HUB_ROUTES.channel_transfer_ack(p.spaceId, p.proposalId)],
  ["spaces/:spaceId/channel-view-preference", GPa, (p) => HUB_ROUTES.space_channel_view_preference(p.spaceId)],
  ["spaces/:spaceId/channels/:channelId/deletion", P, (p) => HUB_ROUTES.channel_deletion(p.spaceId, p.channelId)],
  ["spaces/:spaceId/cross-space-read-grants/:grantId", G, (p) => HUB_ROUTES.cross_space_read_grant(p.spaceId, p.grantId)],
  ["spaces/:spaceId/cross-space-read-grants/:grantId/decision", P, (p) => HUB_ROUTES.cross_space_read_grant_decision(p.spaceId, p.grantId)],
  ["spaces/:spaceId/faces/*", G, spaceSubpath(HUB_ROUTES.space_faces, true)],
  ["spaces/:spaceId/governance/*", GPPu, spaceSubpath(HUB_ROUTES.space_governance)],
  ["spaces/:spaceId/invite-emails", P, (p) => HUB_ROUTES.space_invite_emails(p.spaceId)],
  ["spaces/:spaceId/invites", P, (p) => HUB_ROUTES.space_invites(p.spaceId)],
  ["spaces/:spaceId/join", P, (p) => HUB_ROUTES.space_join(p.spaceId)],
  ["spaces/:spaceId/join-requests", G, (p) => HUB_ROUTES.space_join_requests(p.spaceId)],
  ["spaces/:spaceId/join-requests/:requestId/decide", P, (p) => HUB_ROUTES.space_join_request_decide(p.spaceId, p.requestId)],
  ["spaces/:spaceId/launch-preview", P, (p) => HUB_ROUTES.space_launch_preview(p.spaceId)],
  ["spaces/:spaceId/launch-targets", G, (p) => HUB_ROUTES.space_launch_targets(p.spaceId)],
  ["spaces/:spaceId/voice/codex/status", G, (p) => HUB_ROUTES.space_codex_voice_status(p.spaceId)],
  ["spaces/:spaceId/voice/codex/actions", P, (p) => HUB_ROUTES.space_codex_voice_actions(p.spaceId)],
  ["spaces/:spaceId/voice/codex/actions/:controlId", G, (p) => HUB_ROUTES.space_codex_voice_action(p.spaceId, p.controlId)],
  ["spaces/:spaceId/locale-preference", GPa, (p) => HUB_ROUTES.space_locale_preference(p.spaceId)],
  ["spaces/:spaceId/member-permissions", { PATCH: true }, (p) => HUB_ROUTES.space_member_permissions(p.spaceId)],
  ["spaces/:spaceId/members", P, (p) => HUB_ROUTES.space_members(p.spaceId)],
  ["spaces/:spaceId/members/:userId", D, (p) => HUB_ROUTES.space_member(p.spaceId, p.userId)],
  ["spaces/:spaceId/norn-programs/:programId", G, (p) => HUB_ROUTES.space_norn_program(p.spaceId, p.programId)],
  ["spaces/:spaceId/norn-requests", G, (p) => HUB_ROUTES.space_norn_requests(p.spaceId)],
  ["spaces/:spaceId/norn-requests/:requestRef", G, (p) => HUB_ROUTES.space_norn_request(p.spaceId, p.requestRef)],
  ["spaces/:spaceId/page-links/*", { GET: true, POST: true, PUT: true, DELETE: true }, spaceSubpath(HUB_ROUTES.space_page_links, true)],
  ["spaces/:spaceId/page-migration/*", { GET: true, PUT: true, POST: true, PATCH: true }, spaceSubpath(HUB_ROUTES.space_page_migration)],
  ["spaces/:spaceId/pages/*", {
    GET: { streamResponse: true, requestHeaders: ["range", "if-none-match"] },
    POST: true, PUT: true, PATCH: true, DELETE: true,
  }, spaceSubpath(HUB_ROUTES.space_pages, true)],
  ["spaces/:spaceId/restore", PNoBody, (p) => HUB_ROUTES.space_restore(p.spaceId)],
  ["spaces/:spaceId/secrets/*", { GET: true, PUT: true, DELETE: true }, (p, _url, rest) =>
    rest.length ? HUB_ROUTES.space_secret(p.spaceId, rest.join("/")) : HUB_ROUTES.space_secrets(p.spaceId)],
  ["spaces/:spaceId/support-handoffs/:grantId", G, (p) => HUB_ROUTES.support_handoff(p.spaceId, p.grantId)],
  ["spaces/:spaceId/support-handoffs/:grantId/replies", P, (p) => HUB_ROUTES.support_handoff_replies(p.spaceId, p.grantId)],
  ["spaces/:spaceId/support-handoffs/:grantId/revoke", P, (p) => HUB_ROUTES.support_handoff_revoke(p.spaceId, p.grantId)],
  ["spaces/:spaceId/support-handoffs/:grantId/:part", G, (p, url) => {
    const part = ((SUPPORT_HANDOFF_PARTS as readonly string[]).includes(p.part)
      ? p.part : encodeURIComponent(p.part)) as SupportHandoffPart;
    return withSearchParams(HUB_ROUTES.support_handoff_part(p.spaceId, p.grantId, part), pickSearchParams(url.searchParams, ["limit", "beforeSequence"]));
  }],
  ["spaces/:spaceId/welcome", P, (p) => HUB_ROUTES.space_welcome(p.spaceId)],
  ["spaces/:spaceId/standby-collaborator", P, (p) => HUB_ROUTES.space_standby_collaborator(p.spaceId)],
];

type CompiledSegment = { kind: "static"; value: string } | { kind: "param"; name: string } | { kind: "rest" };
type CompiledRoute = { segments: CompiledSegment[]; methods: RouteSpec[1]; target?: RouteTarget };
const RANK = { static: 0, param: 1, rest: 2 } as const;

const COMPILED: readonly CompiledRoute[] = ROUTES.map(([pattern, methods, target]) => ({
  segments: pattern.split("/").map((part): CompiledSegment =>
    part === "*" ? { kind: "rest" } : part.startsWith(":") ? { kind: "param", name: part.slice(1) } : { kind: "static", value: part }),
  methods,
  target,
})).sort((a, b) => {
  const len = Math.max(a.segments.length, b.segments.length);
  for (let i = 0; i < len; i += 1) {
    const x = a.segments[i], y = b.segments[i];
    if (!x || !y) return x ? 1 : -1;
    if (RANK[x.kind] !== RANK[y.kind]) return RANK[x.kind] - RANK[y.kind];
  }
  return 0;
});

function matchRoute(segments: readonly string[]): { route: CompiledRoute; params: Params; rest: string[] } | null {
  for (const route of COMPILED) {
    const params: Params = {};
    let rest: string[] = [];
    let matched = true;
    for (let i = 0; i < route.segments.length; i += 1) {
      const expected = route.segments[i];
      if (expected.kind === "rest") {
        rest = segments.slice(i);
        return { route, params, rest };
      }
      const actual = segments[i];
      if (actual === undefined || (expected.kind === "static" && expected.value !== actual)) {
        matched = false;
        break;
      }
      if (expected.kind === "param") params[expected.name] = actual;
    }
    if (matched && segments.length === route.segments.length) return { route, params, rest };
  }
  return null;
}

async function dispatch(method: Method, request: Request, context: { params: Promise<{ path: string[] }> }): Promise<Response> {
  const { path = [] } = await context.params;
  const hit = matchRoute(path);
  if (!hit) return new Response("Not found", { status: 404 });
  const entry = hit.route.methods[method];
  if (!entry) return new Response(null, { status: 405 });
  const opts = entry === true ? {} : entry;
  const target = opts.target ?? hit.route.target;
  if (!target) return new Response("Not found", { status: 404 });
  const resolved = typeof target === "function" ? target(hit.params, new URL(request.url), hit.rest) : target;
  if (resolved instanceof Response) return resolved;
  if (opts.fixedBody !== undefined) {
    return proxyXMatrixRequest({
      route: resolved,
      method,
      authorization: request.headers.get("authorization") || undefined,
      body: opts.fixedBody,
    });
  }
  const { fixedBody: _fixed, target: _target, ...forwardOpts } = opts;
  return forwardXMatrixRequest(request, { ...forwardOpts, method, route: resolved });
}

export const GET = (request: Request, context: { params: Promise<{ path: string[] }> }) => dispatch("GET", request, context);
export const HEAD = (request: Request, context: { params: Promise<{ path: string[] }> }) => dispatch("HEAD", request, context);
export const POST = (request: Request, context: { params: Promise<{ path: string[] }> }) => dispatch("POST", request, context);
export const PUT = (request: Request, context: { params: Promise<{ path: string[] }> }) => dispatch("PUT", request, context);
export const PATCH = (request: Request, context: { params: Promise<{ path: string[] }> }) => dispatch("PATCH", request, context);
export const DELETE = (request: Request, context: { params: Promise<{ path: string[] }> }) => dispatch("DELETE", request, context);
