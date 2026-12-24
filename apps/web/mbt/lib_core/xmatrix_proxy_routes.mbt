///| Declarative xMatrix Web-to-Hub proxy route registry, method/header options,
/// query-parameter allowlisting, and Hub target URL resolution.

///|
pub(all) struct MbtKeyValue {
  key : String
  value : String
}

///|
pub(all) struct MbtProxyMethodMeta {
  methodName : String
  hasBodyFlag : Bool
  bodyFlag : Bool
  binaryBody : Bool
  fixedBody : String?
  requestHeaders : FixedArray[String]
  streamResponse : Bool
  responseHeaders : FixedArray[String]
  skipAuthorization : Bool
  hasMethodTarget : Bool
}

///|
pub(all) struct MbtProxyRouteMeta {
  routeId : Int
  pattern : String
  methods : FixedArray[MbtProxyMethodMeta]
  hasStaticTarget : Bool
  staticTarget : String
  webOnly : FixedArray[MbtKeyValue]
}

///|
pub(all) struct MbtProxyTargetResolution {
  ok : Bool
  route : String
  errorStatus : Int
  errorMessage : String
}

///|
priv enum TargetSpec {
  Static(String)
  Template(String)
  TemplatePick(String, Array[String])
  TemplateAllSearch(String)
  TemplateRawSearch(String)
  Subpath(String, Bool)
  Custom(String)
}

///|
priv struct RouteEntryDef {
  pattern : String
  methods : Array[MbtProxyMethodMeta]
  target : TargetSpec
  methodTargets : Array[(String, TargetSpec)]
  webOnly : Array[MbtKeyValue]
}

///|
let product_media_headers : FixedArray[String] = [
  "content-type", "content-length", "accept-ranges", "content-range", "cache-control",
  "etag", "content-security-policy", "content-disposition", "x-content-type-options",
  "referrer-policy", "x-xmatrix-attachment-id", "x-xmatrix-attachment-name",
  "x-xmatrix-attachment-version", "x-xmatrix-attachment-size", "x-xmatrix-content-hash",
]

///|
let public_history_headers : FixedArray[String] = [
  "content-type", "content-length", "cache-control", "x-robots-tag",
]

///|
let range_if_none_match : FixedArray[String] = ["range", "if-none-match"]

///|
let idempotency_header : FixedArray[String] = ["x-xmatrix-idempotency-key"]

///|
fn plain_method(name : String) -> MbtProxyMethodMeta {
  {
    methodName: name,
    hasBodyFlag: false,
    bodyFlag: false,
    binaryBody: false,
    fixedBody: None,
    requestHeaders: [],
    streamResponse: false,
    responseHeaders: [],
    skipAuthorization: false,
    hasMethodTarget: false,
  }
}

///|
fn method_with_target(name : String) -> MbtProxyMethodMeta {
  { ..plain_method(name), hasMethodTarget: true }
}

///|
fn method_body(name : String, body_flag : Bool) -> MbtProxyMethodMeta {
  { ..plain_method(name), hasBodyFlag: true, bodyFlag: body_flag }
}

///|
fn public_history_get() -> Array[MbtProxyMethodMeta] {
  [
    {
      ..plain_method("GET"),
      skipAuthorization: true,
      responseHeaders: public_history_headers,
    },
  ]
}

///|
fn kv(k : String, v : String) -> MbtKeyValue {
  { key: k, value: v }
}

///|
fn r_entry(
  pattern : String,
  methods : Array[MbtProxyMethodMeta],
  target : TargetSpec,
  web_only : Array[MbtKeyValue],
) -> RouteEntryDef {
  { pattern, methods, target, methodTargets: [], webOnly: web_only }
}

///|
fn r_entry_mt(
  pattern : String,
  methods : Array[MbtProxyMethodMeta],
  target : TargetSpec,
  method_targets : Array[(String, TargetSpec)],
  web_only : Array[MbtKeyValue],
) -> RouteEntryDef {
  { pattern, methods, target, methodTargets: method_targets, webOnly: web_only }
}

///|
fn api_tmpl(pattern : String) -> TargetSpec {
  TargetSpec::Template("/api/" + pattern)
}

///|
fn api_static(path : String) -> TargetSpec {
  TargetSpec::Static(path)
}

///|
fn api_pick(path : String, keys : Array[String]) -> TargetSpec {
  TargetSpec::TemplatePick(path, keys)
}

///|
fn build_route_defs() -> Array[RouteEntryDef] {
  let g = fn() { [plain_method("GET")] }
  let p = fn() { [plain_method("POST")] }
  let d = fn() { [plain_method("DELETE")] }
  let gp = fn() { [plain_method("GET"), plain_method("POST")] }
  let gpd = fn() { [plain_method("GET"), plain_method("POST"), plain_method("DELETE")] }
  let gpu = fn() { [plain_method("GET"), plain_method("PUT")] }
  let gppu = fn() { [plain_method("GET"), plain_method("POST"), plain_method("PUT")] }
  let gpa = fn() { [plain_method("GET"), plain_method("PATCH")] }
  let pad = fn() { [plain_method("PATCH"), plain_method("DELETE")] }
  let p_no_body = fn() { [method_body("POST", false)] }
  let d_bool_body = fn() { [method_body("DELETE", true)] }

  let w_none : Array[MbtKeyValue] = []
  let w_post = fn() { [kv("POST", "submission")] }
  let w_put = fn() { [kv("PUT", "submission")] }
  let w_patch = fn() { [kv("PATCH", "submission")] }
  let w_del = fn() { [kv("DELETE", "submission")] }
  let w_pad = fn() { [kv("PATCH", "submission"), kv("DELETE", "submission")] }
  let w_acct_p = fn() { [kv("POST", "account")] }
  let w_acct_g = fn() { [kv("GET", "account")] }
  let w_admin_g = fn() { [kv("GET", "administration")] }
  let w_admin_p = fn() { [kv("POST", "administration")] }
  let w_int_p = fn() { [kv("POST", "integration")] }
  let w_int_d = fn() { [kv("DELETE", "integration")] }
  let w_pub_g = fn() { [kv("GET", "public")] }

  [
    // Account deletion, auth & profile
    r_entry("account-deletion", gp(), api_static("/api/account-deletion"), [kv("GET", "account"), kv("POST", "account")]),
    r_entry("account-deletion/cancel", p(), api_static("/api/account-deletion/cancel"), w_acct_p()),
    r_entry("account-deletion/close-space", p(), api_static("/api/account-deletion/close-space"), w_acct_p()),
    r_entry("account-deletion/leave-space", p(), api_static("/api/account-deletion/leave-space"), w_acct_p()),
    r_entry("account-deletion/status", p(), api_static("/api/account-deletion/status"), w_acct_p()),
    r_entry("app-sign-in/token", p(), api_static("/api/auth/app/token"), w_acct_p()),
    r_entry("extension-sign-in/authorize", p(), api_static("/api/auth/extension/authorize"), w_acct_p()),
    r_entry("assistant-memory", gp(), api_static("/api/assistant-memory"), w_post()),
    r_entry("login", p(), api_static("/api/auth/cli/login"), w_acct_p()),
    r_entry("otp-verify", p(), api_static("/api/auth/cli/otp-verify"), w_acct_p()),
    r_entry("status", g(), api_static("/api/status"), w_pub_g()),
    r_entry("me", g(), api_static("/api/auth/me"), w_none),
    r_entry_mt("me/diagnostics", [method_with_target("GET"), plain_method("PUT")], api_static("/api/me/diagnostics"), [("GET", api_pick("/api/me/diagnostics", ["build"]))], w_put()),
    r_entry("me/codex-voice", gpu(), api_static("/api/me/codex-voice"), w_none),
    r_entry("me/profile", [plain_method("PATCH")], api_static("/api/me/profile"), w_patch()),
    r_entry("me/sessions", g(), api_static("/api/me/sessions"), w_acct_g()),
    r_entry("me/sessions/revoke", p(), api_static("/api/me/sessions/revoke"), w_acct_p()),
    r_entry("me/sessions/revoke-others", p(), api_static("/api/me/sessions/revoke-others"), w_acct_p()),
    r_entry("me/signup-source", p(), api_static("/api/me/signup-source"), w_post()),

    // Admin
    r_entry("admin/audit", g(), api_pick("/api/admin/audit", ["limit"]), w_admin_g()),
    r_entry("admin/operations", g(), api_static("/api/admin/operations"), w_admin_g()),
    r_entry("admin/overview", g(), api_pick("/api/admin/overview", ["spaceLimit", "userLimit", "activityDays"]), w_admin_g()),
    r_entry("admin/spaces/:spaceId", g(), api_tmpl("admin/spaces/:spaceId"), w_admin_g()),
    r_entry("admin/billing-grants", p(), api_static("/api/admin/billing-grants"), w_admin_p()),
    r_entry("admin/users/:userId", g(), api_tmpl("admin/users/:userId"), w_admin_g()),
    r_entry("admin/users/:userId/deletion", g(), api_tmpl("admin/users/:userId/deletion"), w_admin_g()),
    r_entry("admin/users/:userId/delete", p(), api_tmpl("admin/users/:userId/delete"), w_admin_p()),

    // Agents, launches & traces
    r_entry("agent-environments/commands", p(), api_static("/api/agent-environments/commands"), w_post()),
    r_entry("agent-environments/query", p(), api_static("/api/agent-environments/query"), w_none),
    r_entry("agent-instances", g(), api_static("/api/agent-instances"), w_none),
    r_entry("agent-instances/:instanceId/interrupt", p(), TargetSpec::Custom("agent_instance_interrupt"), w_post()),
    r_entry("agent-instances/:instanceId", pad(), TargetSpec::Custom("agent_instance"), w_pad()),
    r_entry("agent-launches/:launchId/retry", p(), api_tmpl("agent-launches/:launchId/retry"), w_post()),
    r_entry("trace/instances/:instanceId/events", g(), api_pick("/api/trace/instances/:instanceId/events", ["order", "limit", "since", "before", "waitMs"]), w_none),

    // Channels & messages
    r_entry_mt("channels", [
      { ..method_with_target("GET"), responseHeaders: ["content-type", "cache-control", "retry-after"] },
      { ..plain_method("POST"), requestHeaders: idempotency_header },
    ], api_static("/api/channels"), [("GET", TargetSpec::Custom("channels_get"))], w_none),
    r_entry("channels/page", [{ ..plain_method("GET"), streamResponse: true }], api_pick("/api/channels/page", ["spaceId", "view", "filter", "scopeChannelId", "query", "cursor", "includeCounts", "countsOnly"]), w_none),
    r_entry("channels/resolve", [{ ..plain_method("POST"), streamResponse: true }], api_static("/api/channels/resolve"), w_none),
    r_entry("channels/open", [{ ..plain_method("POST"), streamResponse: true }], api_static("/api/channels/open"), w_none),
    r_entry("channels/tails", [{ ..plain_method("POST"), streamResponse: true }], api_static("/api/channels/tails"), w_none),
    r_entry("channels/:channelId", pad(), api_tmpl("channels/:channelId"), w_pad()),
    r_entry("channels/:channelId/agent-launches/query", p(), api_tmpl("channels/:channelId/agent-launches/query"), w_none),
    r_entry("channels/:channelId/agent-routing/plan", p(), api_tmpl("channels/:channelId/agent-routing/plan"), w_post()),
    r_entry("channels/:channelId/agent-routing/dispatch", p(), api_tmpl("channels/:channelId/agent-routing/dispatch"), w_post()),
    r_entry_mt("channels/:channelId/annotations", [method_with_target("GET"), plain_method("POST")], api_tmpl("channels/:channelId/annotations"), [("GET", TargetSpec::TemplateAllSearch("/api/channels/:channelId/annotations"))], w_post()),
    r_entry("channels/:channelId/annotations/:annotationId", d(), api_tmpl("channels/:channelId/annotations/:annotationId"), w_del()),
    r_entry("channels/:channelId/connector-action-requests", g(), api_tmpl("channels/:channelId/connector-action-requests"), w_none),
    r_entry("channels/:channelId/connector-action-requests/:requestId", p(), api_tmpl("channels/:channelId/connector-action-requests/:requestId"), w_post()),
    r_entry("channels/:channelId/connector-results/query", p(), api_tmpl("channels/:channelId/connector-results/query"), w_none),
    r_entry("channels/:channelId/cross-space-read-grants/pending", g(), api_tmpl("channels/:channelId/cross-space-read-grants/pending"), w_none),
    r_entry_mt("channels/:channelId/executions/:bindingId/recover-reply", [method_with_target("GET"), plain_method("POST")], api_tmpl("channels/:channelId/executions/:bindingId/recover-reply"), [("GET", api_pick("/api/channels/:channelId/executions/:bindingId/recover-reply", ["requestId", "messageId"]))], w_post()),
    r_entry("channels/:channelId/github-file", g(), api_pick("/api/channels/:channelId/github-file", ["messageId", "href"]), w_none),
    r_entry("channels/:channelId/sharing", g(), api_tmpl("channels/:channelId/sharing"), w_none),
    r_entry("channels/:channelId/publication", [plain_method("PUT")], api_tmpl("channels/:channelId/publication"), w_put()),
    r_entry("channels/:channelId/suggest-only", [plain_method("PUT")], api_tmpl("channels/:channelId/suggest-only"), w_put()),
    r_entry("channels/:channelId/guests", p(), api_tmpl("channels/:channelId/guests"), w_post()),
    r_entry("channels/:channelId/guests/:email", d(), api_tmpl("channels/:channelId/guests/:email"), w_del()),
    r_entry("channels/:publicId/reader", g(), api_tmpl("channels/:publicId/reader"), w_none),
    r_entry("pages/:publicId/reader", g(), api_tmpl("pages/:publicId/reader"), w_none),
    r_entry("pages/:publicId/reader/media/:file", [{ ..plain_method("GET"), streamResponse: true, requestHeaders: range_if_none_match }], api_tmpl("pages/:publicId/reader/media/:file"), [kv("GET", "media")]),
    r_entry("public/pages/:publicId/history", public_history_get(), TargetSpec::TemplateAllSearch("/api/public/pages/:publicId/history"), w_pub_g()),
    r_entry("public/pages/:publicId/revisions/:revision", public_history_get(), api_tmpl("public/pages/:publicId/revisions/:revision"), w_pub_g()),
    r_entry("public/spaces/:spaceId/pages/:pageId/history", public_history_get(), TargetSpec::TemplateAllSearch("/api/public/spaces/:spaceId/pages/:pageId/history"), w_pub_g()),
    r_entry("public/spaces/:spaceId/pages/:pageId/revisions/:revision", public_history_get(), api_tmpl("public/spaces/:spaceId/pages/:pageId/revisions/:revision"), w_pub_g()),
    r_entry("public/channels/:publicId/history", public_history_get(), api_tmpl("public/channels/:publicId/history"), w_pub_g()),
    r_entry("public/channels/:publicId/revisions/:revision", public_history_get(), api_tmpl("public/channels/:publicId/revisions/:revision"), w_pub_g()),
    r_entry("public/spaces/:spaceId/channels/:channelId/history", public_history_get(), api_tmpl("public/spaces/:spaceId/channels/:channelId/history"), w_pub_g()),
    r_entry("public/spaces/:spaceId/channels/:channelId/revisions/:revision", public_history_get(), api_tmpl("public/spaces/:spaceId/channels/:channelId/revisions/:revision"), w_pub_g()),
    r_entry("share/resolve/:kind/:publicId", g(), TargetSpec::Custom("share_resolve"), w_none),
    r_entry("spaces/:spaceId/channels/:channelId/reader", g(), api_tmpl("spaces/:spaceId/channels/:channelId/reader"), w_none),
    r_entry("channels/:channelId/document/history", g(), api_tmpl("channels/:channelId/document/history"), w_none),
    r_entry("channels/:channelId/document/revisions/:revision", g(), api_tmpl("channels/:channelId/document/revisions/:revision"), w_none),
    r_entry("channels/:channelId/history", [{ ..plain_method("GET"), streamResponse: true }], TargetSpec::TemplateAllSearch("/api/channels/:channelId/history"), w_none),
    r_entry("channels/:channelId/outline", g(), api_tmpl("channels/:channelId/outline"), w_none),
    r_entry("channels/:channelId/evaluation-traces", g(), api_tmpl("channels/:channelId/evaluation-traces"), w_none),
    r_entry("channels/:channelId/join", p_no_body(), api_tmpl("channels/:channelId/join"), w_post()),
    r_entry("channels/:channelId/leave", p_no_body(), api_tmpl("channels/:channelId/leave"), w_post()),
    r_entry("channels/:channelId/space-flows", [plain_method("POST"), method_body("DELETE", true)], api_tmpl("channels/:channelId/space-flows"), [kv("POST", "submission"), kv("DELETE", "submission")]),
    r_entry("channels/:channelId/subscriptions", [plain_method("GET"), method_body("DELETE", true)], api_tmpl("channels/:channelId/subscriptions"), w_del()),
    r_entry("channels/:channelId/subscriptions/:relationId", d(), api_tmpl("channels/:channelId/subscriptions/:relationId"), w_del()),
    r_entry("channels/:channelId/messages", p(), api_tmpl("channels/:channelId/messages"), w_none),
    r_entry_mt("channels/:channelId/messages/:messageId", [
      { ..plain_method("PATCH"), requestHeaders: idempotency_header },
      { ..method_with_target("DELETE"), fixedBody: Some("{}"), requestHeaders: idempotency_header },
    ], api_tmpl("channels/:channelId/messages/:messageId"), [("DELETE", api_pick("/api/channels/:channelId/messages/:messageId", ["expectedEntityVersion", "permanent"]))], w_del()),
    r_entry("channels/:channelId/messages/:messageId/attachments", p(), api_tmpl("channels/:channelId/messages/:messageId/attachments"), w_post()),
    r_entry("channels/:channelId/messages/:messageId/connector-result", g(), api_tmpl("channels/:channelId/messages/:messageId/connector-result"), w_none),
    r_entry("channels/:channelId/messages/:messageId/decision-evidence", [{ ..plain_method("GET"), responseHeaders: ["content-disposition"] }], TargetSpec::Custom("decision_evidence"), w_none),
    r_entry("channels/:channelId/messages/:messageId/launch-anyway", p(), api_tmpl("channels/:channelId/messages/:messageId/launch-anyway"), w_post()),
    r_entry("channels/:channelId/messages/:messageId/launch-choice", p(), api_tmpl("channels/:channelId/messages/:messageId/launch-choice"), w_post()),
    r_entry("channels/:channelId/messages/:messageId/reactions", p(), api_tmpl("channels/:channelId/messages/:messageId/reactions"), w_post()),
    r_entry("channels/:channelId/messages/:messageId/revisions", g(), api_pick("/api/channels/:channelId/messages/:messageId/revisions", ["limit"]), w_none),
    r_entry("channels/:channelId/messages/:messageId/settled-ops", g(), api_pick("/api/channels/:channelId/messages/:messageId/settled-ops", ["opIds"]), w_none),
    r_entry("channels/:channelId/messages/:messageId/undo", p(), api_tmpl("channels/:channelId/messages/:messageId/undo"), w_post()),
    r_entry("channels/:channelId/blocks/:blockId/answer", p(), api_tmpl("channels/:channelId/blocks/:blockId/answer"), w_none),
    r_entry("channels/:channelId/blocks/:blockId/yjs", p(), api_tmpl("channels/:channelId/blocks/:blockId/yjs"), w_none),
    r_entry("channels/:channelId/collaborators/reconcile", p(), api_tmpl("channels/:channelId/collaborators/reconcile"), w_none),
    r_entry("channels/:channelId/document", g(), api_pick("/api/channels/:channelId/document", ["limit", "beforePosition", "beforeMessageId", "beforeCursor", "anchorBlockId", "focusBlockId"]), w_none),
    r_entry("channels/:channelId/document/append", p(), api_tmpl("channels/:channelId/document/append"), w_none),
    r_entry("channels/:channelId/document/append/receipt", p(), api_tmpl("channels/:channelId/document/append/receipt"), w_none),
    r_entry("channels/:channelId/document/patch", p(), api_tmpl("channels/:channelId/document/patch"), w_none),
    r_entry("channels/:channelId/document/cursor", p(), api_tmpl("channels/:channelId/document/cursor"), w_none),
    r_entry("channels/:channelId/document/session", p(), api_tmpl("channels/:channelId/document/session"), w_none),
    r_entry("channels/:channelId/document/media/:file", [{ ..plain_method("GET"), streamResponse: true, requestHeaders: range_if_none_match, responseHeaders: product_media_headers }], api_tmpl("channels/:channelId/document/media/:file"), w_none),
    r_entry("channels/:channelId/document/files/:file", [{ ..plain_method("GET"), streamResponse: true, requestHeaders: range_if_none_match, responseHeaders: product_media_headers }], api_tmpl("channels/:channelId/document/files/:file"), w_none),
    r_entry("channels/:channelId/document/comments", gp(), api_tmpl("channels/:channelId/document/comments"), w_none),
    r_entry("channels/:channelId/document/transactions", p(), api_tmpl("channels/:channelId/document/transactions"), w_none),
    r_entry("channels/:channelId/document/transactions/undo", p(), api_tmpl("channels/:channelId/document/transactions/undo"), w_none),
    r_entry("channels/:channelId/document/comments/:commentId/attachments/:attachmentId", [{ ..plain_method("GET"), streamResponse: true, responseHeaders: product_media_headers }], api_tmpl("channels/:channelId/document/comments/:commentId/attachments/:attachmentId"), w_none),
    r_entry("channels/:channelId/document/comments/:commentId", p(), api_tmpl("channels/:channelId/document/comments/:commentId"), w_none),
    r_entry("channels/:channelId/norn-requests/:requestRef/answer", p(), api_tmpl("channels/:channelId/norn-requests/:requestRef/answer"), w_none),
    r_entry("channels/:channelId/norn-requests/:requestRef/delegate", p(), api_tmpl("channels/:channelId/norn-requests/:requestRef/delegate"), w_post()),
    r_entry("channels/:channelId/norn-requests/:requestRef/reclaim", p(), api_tmpl("channels/:channelId/norn-requests/:requestRef/reclaim"), w_post()),
    r_entry("channels/:channelId/norn-requests/:requestRef/reopen", p(), api_tmpl("channels/:channelId/norn-requests/:requestRef/reopen"), w_post()),
    r_entry("channels/:channelId/page-edits/query", p(), api_tmpl("channels/:channelId/page-edits/query"), w_none),
    r_entry("channels/:channelId/memory-cursor-trail", g(), api_pick("/api/channels/:channelId/memory-cursor-trail", ["limit"]), w_none),
    r_entry("channels/:channelId/quota-retries/:retryId", gp(), api_tmpl("channels/:channelId/quota-retries/:retryId"), w_post()),
    r_entry("channels/:channelId/read", p(), api_tmpl("channels/:channelId/read"), w_none),
    r_entry("channels/:channelId/settings-cards/:messageId", gpu(), TargetSpec::TemplateRawSearch("/api/channels/:channelId/settings-cards/:messageId"), w_put()),
    r_entry("channels/:channelId/support-handoffs", p(), api_tmpl("channels/:channelId/support-handoffs"), w_post()),
    r_entry("channels/:channelId/transfer-proposals", p(), api_tmpl("channels/:channelId/transfer-proposals"), w_post()),
    r_entry("messages/search", g(), api_pick("/api/messages/search", ["spaceId", "query", "cursor", "channelId", "from"]), w_none),
    r_entry("search/rerank", p(), api_static("/api/search/rerank"), w_post()),

    // CLI, connectors, migrations & setup
    r_entry("apps/github/install", g(), TargetSpec::Custom("github_app_install"), [kv("GET", "integration")]),
    r_entry("cli/device/approve", p(), api_static("/api/auth/cli/device/approve"), w_acct_p()),
    r_entry("cli/device/decline", p(), api_static("/api/auth/cli/device/decline"), w_acct_p()),
    r_entry("cli/device/describe", p(), api_static("/api/auth/cli/device/describe"), w_acct_p()),
    r_entry("cli/device/start", p_no_body(), api_static("/api/auth/cli/device/start"), w_acct_p()),
    r_entry("cli/device/token", p(), api_static("/api/auth/cli/device/token"), w_acct_p()),
    r_entry("cli/exchange-session", p_no_body(), api_static("/api/auth/cli/exchange-session"), w_acct_p()),
    r_entry("connectors/dingtalk/install/prepare", p(), api_static("/api/connectors/dingtalk/install/prepare"), w_int_p()),
    r_entry("connectors/oauth/complete", p(), api_static("/api/connectors/oauth/complete"), w_int_p()),
    r_entry("connectors/oauth/providers", g(), api_pick("/api/connectors/oauth/providers", ["spaceId"]), w_none),
    r_entry("connectors/wecom/install/prepare", p(), api_static("/api/connectors/wecom/install/prepare"), w_int_p()),
    r_entry("migrations/slack", p(), api_static("/api/migrations/slack"), w_post()),
    r_entry("migrations/slack/oauth/approve", p(), api_static("/api/migrations/slack/oauth/approve"), w_post()),
    r_entry("migrations/slack/oauth/start", p(), api_static("/api/migrations/slack/oauth/start"), w_post()),
    r_entry("migrations/slack/oauth/token", p(), api_static("/api/migrations/slack/oauth/token"), w_post()),
    r_entry("migrations/notion/prepare", p(), api_static("/api/migrations/notion/prepare"), w_post()),
    r_entry("migrations/notion/discover", p(), api_static("/api/migrations/notion/discover"), w_int_p()),
    r_entry("migrations/notion/sync-pages", p(), api_static("/api/migrations/notion/sync-pages"), w_int_p()),
    r_entry("migrations/notion/import-batch", p(), api_static("/api/migrations/notion/import-batch"), w_post()),
    r_entry("migrations/notion/oauth/start", p(), api_static("/api/migrations/notion/oauth/start"), w_int_p()),
    r_entry("migrations/notion/oauth/complete", p(), api_static("/api/migrations/notion/oauth/complete"), w_int_p()),
    r_entry_mt("migrations/notion/media", [
      {
        ..method_with_target("POST"),
        binaryBody: true,
        requestHeaders: ["content-type", "x-xmatrix-space-id", "x-xmatrix-source-key", "x-xmatrix-parent-page-id", "x-xmatrix-filename"],
      },
    ], api_static("/api/migrations/notion/media"), [("POST", api_pick("/api/migrations/notion/media", ["spaceId", "sourceKey", "parentPageId", "filename"]))], [kv("POST", "media")]),
    r_entry("setup-intents", p(), api_static("/api/setup-intents"), w_post()),
    r_entry("setup-intents/:intentId", g(), api_tmpl("setup-intents/:intentId"), w_none),
    r_entry("setup-intents/:intentId/approve", p(), api_tmpl("setup-intents/:intentId/approve"), w_post()),
    r_entry("setup-intents/:intentId/decline", p_no_body(), api_tmpl("setup-intents/:intentId/decline"), w_post()),

    // Machines, workspaces, push, memory & observability
    r_entry("machine-daemons", g(), api_static("/api/machine-daemons"), w_none),
    r_entry("machine-daemons/cli-update-check", p(), api_static("/api/machine-daemons/cli-update-check"), w_post()),
    r_entry_mt("machine-daemons/harness-actions", [method_with_target("GET"), plain_method("POST")], api_static("/api/machine-daemons/harness-actions"), [("GET", api_pick("/api/machine-daemons/harness-actions", ["machineId"]))], w_post()),
    r_entry("machine-daemons/harness-actions/:controlId", g(), api_tmpl("machine-daemons/harness-actions/:controlId"), w_none),
    r_entry("machine-daemons/log-excerpts", p(), api_static("/api/machine-daemons/log-excerpts"), w_post()),
    r_entry("machine-daemons/log-excerpts/:controlId", g(), api_tmpl("machine-daemons/log-excerpts/:controlId"), w_none),
    r_entry_mt("machine-daemons/worktree-actions", [method_with_target("GET"), plain_method("POST")], api_static("/api/machine-daemons/worktree-actions"), [("GET", api_pick("/api/machine-daemons/worktree-actions", ["machineId"]))], w_post()),
    r_entry("machine-daemons/worktree-actions/:controlId", g(), api_tmpl("machine-daemons/worktree-actions/:controlId"), w_none),
    r_entry("machines/:machineId", d(), api_tmpl("machines/:machineId"), w_del()),
    r_entry("machines/:machineId/auto-assign", [plain_method("PUT")], api_tmpl("machines/:machineId/auto-assign"), w_put()),
    r_entry("machines/:machineId/rejoin", p(), api_tmpl("machines/:machineId/rejoin"), w_post()),
    r_entry("machines/:machineId/name", gppu(), api_tmpl("machines/:machineId/name"), [kv("POST", "submission"), kv("PUT", "submission")]),
    r_entry("machines/:machineId/resource-history", g(), api_pick("/api/machines/:machineId/resource-history", ["range"]), w_none),
    r_entry("observable/desktop-daemon-failure", p(), api_static("/api/observable/desktop-daemon-failure"), w_post()),
    r_entry("observable/events", g(), TargetSpec::Custom("observable_events"), w_none),
    r_entry("observable/onboarding-step", p(), api_static("/api/observable/onboarding-step"), w_post()),
    r_entry("observable/startup-timing", p(), api_static("/api/observable/startup-timing"), w_none),
    r_entry("observable/channel-switch-timing", p(), api_static("/api/observable/channel-switch-timing"), w_none),
    r_entry("personal-space", p(), api_static("/api/personal-space"), w_post()),
    r_entry("push/config", g(), api_static("/api/push/config"), w_none),
    r_entry("push/devices", p(), api_static("/api/push/devices"), w_none),
    r_entry("push/devices/:deviceId", d(), api_tmpl("push/devices/:deviceId"), w_del()),
    r_entry_mt("shared-memory", [method_with_target("GET"), plain_method("POST")], api_static("/api/shared-memory"), [("GET", api_pick("/api/shared-memory", ["key", "prefix", "limit"]))], w_post()),
    r_entry("workspaces", [plain_method("GET"), plain_method("POST"), method_body("DELETE", true)], api_static("/api/workspaces"), [kv("POST", "submission"), kv("DELETE", "submission")]),

    // Relay-v2 attachment metadata & multipart control
    r_entry("relay-v2/message-attachments/product-media", [{ ..plain_method("POST"), requestHeaders: ["range"], streamResponse: true, responseHeaders: product_media_headers }], api_static("/api/relay-v2/message-attachments/product-media"), w_none),
    r_entry("relay-v2/message-attachments/product-media/stream-ticket", p(), api_static("/api/relay-v2/message-attachments/product-media/stream-ticket"), w_none),
    r_entry("relay-v2/message-attachments/product-media/stream", [
      { ..plain_method("GET"), requestHeaders: range_if_none_match, streamResponse: true, skipAuthorization: true, responseHeaders: product_media_headers },
      { ..plain_method("HEAD"), requestHeaders: range_if_none_match, streamResponse: true, skipAuthorization: true, responseHeaders: product_media_headers },
    ], api_pick("/api/relay-v2/message-attachments/product-media/stream", ["ticket", "download"]), w_none),
    r_entry("relay-v2/private-r2/blob-refs", p(), api_static("/api/relay-v2/private-r2/blob-refs"), w_none),
    r_entry("relay-v2/private-r2/upload-intents", p(), api_static("/api/relay-v2/private-r2/upload-intents"), w_none),
    r_entry("relay-v2/private-r2/uploads/:intentId/multipart/complete/scope/:visibilityScopeId", p(), api_tmpl("relay-v2/private-r2/uploads/:intentId/multipart/complete/scope/:visibilityScopeId"), w_none),
    r_entry("relay-v2/private-r2/uploads/:intentId/multipart/scope/:visibilityScopeId", p(), api_tmpl("relay-v2/private-r2/uploads/:intentId/multipart/scope/:visibilityScopeId"), w_none),

    // Spaces, invites, billing, connectors, pages & support
    r_entry("space-deletions", g(), api_static("/api/space-deletions"), w_acct_g()),
    r_entry("space-invites/:token", g(), api_tmpl("space-invites/:token"), w_pub_g()),
    r_entry("space-invites/:token/accept", p_no_body(), api_tmpl("space-invites/:token/accept"), w_post()),
    r_entry("spaces", gp(), api_static("/api/spaces"), w_post()),
    r_entry("spaces/:spaceId", [plain_method("GET"), plain_method("PATCH"), plain_method("DELETE")], api_tmpl("spaces/:spaceId"), w_pad()),
    r_entry("spaces/:spaceId/admission-policy", [plain_method("GET"), plain_method("PUT"), plain_method("DELETE")], api_tmpl("spaces/:spaceId/admission-policy"), [kv("PUT", "submission"), kv("DELETE", "submission")]),
    r_entry("spaces/:spaceId/agent-registrations", [{ ..plain_method("GET"), streamResponse: true }], TargetSpec::Custom("space_agent_registrations"), w_none),
    r_entry("spaces/:spaceId/agent-registrations/commands", p(), api_tmpl("spaces/:spaceId/agent-registrations/commands"), w_post()),
    r_entry("spaces/:spaceId/agent-registrations/query", p(), api_tmpl("spaces/:spaceId/agent-registrations/query"), w_none),
    r_entry("spaces/:spaceId/agent-registrations/profiles", p(), api_tmpl("spaces/:spaceId/agent-registrations/profiles"), w_post()),
    r_entry("spaces/:spaceId/app-connections", g(), TargetSpec::Custom("space_app_connections"), w_none),
    r_entry("spaces/:spaceId/app-connections/cloudflare/logins", g(), api_tmpl("spaces/:spaceId/app-connections/cloudflare/logins"), w_none),
    r_entry("spaces/:spaceId/app-connections/cloudflare/logins/:loginId", d(), api_tmpl("spaces/:spaceId/app-connections/cloudflare/logins/:loginId"), w_int_d()),
    r_entry("spaces/:spaceId/app-connections/dingtalk/install", gppu(), api_tmpl("spaces/:spaceId/app-connections/dingtalk/install"), [kv("POST", "integration"), kv("PUT", "integration")]),
    r_entry("spaces/:spaceId/app-connections/feishu/link", gpd(), api_tmpl("spaces/:spaceId/app-connections/feishu/link"), [kv("POST", "integration"), kv("DELETE", "integration")]),
    r_entry("spaces/:spaceId/app-connections/github/installations", gp(), api_tmpl("spaces/:spaceId/app-connections/github/installations"), w_int_p()),
    r_entry("spaces/:spaceId/app-connections/github/installations/:installationId", d(), api_tmpl("spaces/:spaceId/app-connections/github/installations/:installationId"), w_int_d()),
    r_entry("spaces/:spaceId/app-connections/gmail/mailboxes", gpu(), api_tmpl("spaces/:spaceId/app-connections/gmail/mailboxes"), [kv("PUT", "integration")]),
    r_entry("spaces/:spaceId/app-connections/gmail/notifications", gp(), api_tmpl("spaces/:spaceId/app-connections/gmail/notifications"), w_int_p()),
    r_entry("spaces/:spaceId/app-connections/google/picker", gp(), api_tmpl("spaces/:spaceId/app-connections/google/picker"), [kv("GET", "integration"), kv("POST", "integration")]),
    r_entry("spaces/:spaceId/app-connections/googlechat/link", gp(), api_tmpl("spaces/:spaceId/app-connections/googlechat/link"), w_int_p()),
    r_entry("spaces/:spaceId/app-connections/sentry/install", p(), api_tmpl("spaces/:spaceId/app-connections/sentry/install"), w_int_p()),
    r_entry("spaces/:spaceId/app-connections/stripe/accounts", g(), api_pick("/api/spaces/:spaceId/app-connections/stripe/accounts", ["after"]), w_none),
    r_entry("spaces/:spaceId/app-connections/stripe/accounts/:accountId", d_bool_body(), api_tmpl("spaces/:spaceId/app-connections/stripe/accounts/:accountId"), w_int_d()),
    r_entry("spaces/:spaceId/app-connections/teams/link", gpd(), api_tmpl("spaces/:spaceId/app-connections/teams/link"), [kv("POST", "integration"), kv("DELETE", "integration")]),
    r_entry("spaces/:spaceId/app-connections/telegram/link", gpd(), api_tmpl("spaces/:spaceId/app-connections/telegram/link"), [kv("POST", "integration"), kv("DELETE", "integration")]),
    r_entry("spaces/:spaceId/app-connections/wecom/install", gppu(), api_tmpl("spaces/:spaceId/app-connections/wecom/install"), [kv("POST", "integration"), kv("PUT", "integration")]),
    r_entry("spaces/:spaceId/app-connections/x/accounts", gp(), api_tmpl("spaces/:spaceId/app-connections/x/accounts"), w_int_p()),
    r_entry("spaces/:spaceId/app-connections/x/accounts/:accountId", d_bool_body(), api_tmpl("spaces/:spaceId/app-connections/x/accounts/:accountId"), w_int_d()),
    r_entry("spaces/:spaceId/app-connections/:providerId", pad(), api_tmpl("spaces/:spaceId/app-connections/:providerId"), [kv("PATCH", "integration"), kv("DELETE", "integration")]),
    r_entry("spaces/:spaceId/app-connections/:providerId/check", p_no_body(), api_tmpl("spaces/:spaceId/app-connections/:providerId/check"), w_int_p()),
    r_entry("spaces/:spaceId/app-connections/:providerId/completion", g(), TargetSpec::Custom("space_app_completion"), w_none),
    r_entry("spaces/:spaceId/app-connections/:providerId/credentials", gpu(), api_tmpl("spaces/:spaceId/app-connections/:providerId/credentials"), [kv("GET", "integration"), kv("PUT", "integration")]),
    r_entry("spaces/:spaceId/app-connections/:providerId/oauth/start", p(), api_tmpl("spaces/:spaceId/app-connections/:providerId/oauth/start"), w_int_p()),
    r_entry("spaces/:spaceId/app-connections/:providerId/policies", gpu(), api_tmpl("spaces/:spaceId/app-connections/:providerId/policies"), [kv("PUT", "integration")]),
    r_entry("spaces/:spaceId/app-executions", g(), api_tmpl("spaces/:spaceId/app-executions"), w_none),
    r_entry("spaces/:spaceId/app-executions/:executionId/retry", p(), api_tmpl("spaces/:spaceId/app-executions/:executionId/retry"), w_post()),
    r_entry("spaces/:spaceId/billing", g(), api_tmpl("spaces/:spaceId/billing"), w_none),
    r_entry("spaces/:spaceId/billing/apple", g(), api_tmpl("spaces/:spaceId/billing/apple"), w_none),
    r_entry("spaces/:spaceId/billing/google-play", g(), api_tmpl("spaces/:spaceId/billing/google-play"), w_none),
    r_entry("spaces/:spaceId/billing/apple/prepare", p(), api_tmpl("spaces/:spaceId/billing/apple/prepare"), w_post()),
    r_entry("spaces/:spaceId/billing/google-play/prepare", p(), api_tmpl("spaces/:spaceId/billing/google-play/prepare"), w_post()),
    r_entry("spaces/:spaceId/billing/apple/reconcile", p(), api_tmpl("spaces/:spaceId/billing/apple/reconcile"), w_post()),
    r_entry("spaces/:spaceId/billing/google-play/reconcile", p(), api_tmpl("spaces/:spaceId/billing/google-play/reconcile"), w_post()),
    r_entry("spaces/:spaceId/billing/redeem", p(), api_tmpl("spaces/:spaceId/billing/redeem"), w_post()),
    r_entry("spaces/:spaceId/billing/checkout", p(), api_tmpl("spaces/:spaceId/billing/checkout"), w_post()),
    r_entry("spaces/:spaceId/billing/plan", p(), api_tmpl("spaces/:spaceId/billing/plan"), w_post()),
    r_entry("spaces/:spaceId/billing/credits/checkout", p(), api_tmpl("spaces/:spaceId/billing/credits/checkout"), w_post()),
    r_entry("spaces/:spaceId/billing/credits/reconcile", p(), api_tmpl("spaces/:spaceId/billing/credits/reconcile"), w_post()),
    r_entry("spaces/:spaceId/billing/ai-credits/checkout", p(), api_tmpl("spaces/:spaceId/billing/ai-credits/checkout"), w_post()),
    r_entry("spaces/:spaceId/billing/ai-credits/reconcile", p(), api_tmpl("spaces/:spaceId/billing/ai-credits/reconcile"), w_post()),
    r_entry("spaces/:spaceId/billing/portal", p(), api_tmpl("spaces/:spaceId/billing/portal"), w_post()),
    r_entry("spaces/:spaceId/billing/seats", p(), api_tmpl("spaces/:spaceId/billing/seats"), w_post()),
    r_entry("spaces/:spaceId/billing/reconcile", p(), api_tmpl("spaces/:spaceId/billing/reconcile"), w_post()),
    r_entry("spaces/:spaceId/channel-about", p(), api_tmpl("spaces/:spaceId/channel-about"), w_post()),
    r_entry("spaces/:spaceId/channel-transfers", g(), TargetSpec::TemplateRawSearch("/api/spaces/:spaceId/channel-transfers"), w_none),
    r_entry("spaces/:spaceId/channel-transfers/:proposalId/ack", p(), api_tmpl("spaces/:spaceId/channel-transfers/:proposalId/ack"), w_post()),
    r_entry("spaces/:spaceId/channel-view-preference", gpa(), api_tmpl("spaces/:spaceId/channel-view-preference"), w_patch()),
    r_entry("spaces/:spaceId/channels/:channelId/deletion", p(), api_tmpl("spaces/:spaceId/channels/:channelId/deletion"), w_post()),
    r_entry("spaces/:spaceId/containers/:containerId/blocks", g(), api_pick("/api/spaces/:spaceId/containers/:containerId/blocks", ["limit", "order"]), w_none),
    r_entry("spaces/:spaceId/containers/:containerId/blocks/:blockId", pad(), api_tmpl("spaces/:spaceId/containers/:containerId/blocks/:blockId"), w_pad()),
    r_entry("spaces/:spaceId/cross-space-read-grants/:grantId", g(), api_tmpl("spaces/:spaceId/cross-space-read-grants/:grantId"), w_none),
    r_entry("spaces/:spaceId/cross-space-read-grants/:grantId/decision", p(), api_tmpl("spaces/:spaceId/cross-space-read-grants/:grantId/decision"), w_post()),
    r_entry("spaces/:spaceId/faces/*", g(), TargetSpec::Subpath("/api/spaces/:spaceId/faces", true), w_none),
    r_entry("spaces/:spaceId/governance/*", gppu(), TargetSpec::Subpath("/api/spaces/:spaceId/governance", false), w_none),
    r_entry("spaces/:spaceId/invite-emails", p(), api_tmpl("spaces/:spaceId/invite-emails"), w_post()),
    r_entry("spaces/:spaceId/invites", p(), api_tmpl("spaces/:spaceId/invites"), w_post()),
    r_entry("spaces/:spaceId/join", p(), api_tmpl("spaces/:spaceId/join"), w_post()),
    r_entry("spaces/:spaceId/join-requests", g(), api_tmpl("spaces/:spaceId/join-requests"), w_none),
    r_entry("spaces/:spaceId/join-requests/:requestId/decide", p(), api_tmpl("spaces/:spaceId/join-requests/:requestId/decide"), w_post()),
    r_entry("spaces/:spaceId/launch-preview", p(), api_tmpl("spaces/:spaceId/launch-preview"), w_post()),
    r_entry("spaces/:spaceId/launch-targets", g(), api_tmpl("spaces/:spaceId/launch-targets"), w_none),
    r_entry("spaces/:spaceId/voice/codex/status", g(), api_tmpl("spaces/:spaceId/voice/codex/status"), w_none),
    r_entry("spaces/:spaceId/voice/codex/actions", p(), api_tmpl("spaces/:spaceId/voice/codex/actions"), w_none),
    r_entry("spaces/:spaceId/voice/codex/actions/:controlId", g(), api_tmpl("spaces/:spaceId/voice/codex/actions/:controlId"), w_none),
    r_entry("spaces/:spaceId/doc-ai/status", g(), api_tmpl("spaces/:spaceId/doc-ai/status"), w_none),
    r_entry("spaces/:spaceId/doc-ai/turns", [{ ..plain_method("POST"), streamResponse: true }], api_tmpl("spaces/:spaceId/doc-ai/turns"), w_none),
    r_entry("spaces/:spaceId/locale-preference", gpa(), api_tmpl("spaces/:spaceId/locale-preference"), w_patch()),
    r_entry("spaces/:spaceId/member-permissions", [plain_method("PATCH")], api_tmpl("spaces/:spaceId/member-permissions"), w_patch()),
    r_entry("spaces/:spaceId/members", p(), api_tmpl("spaces/:spaceId/members"), w_post()),
    r_entry("spaces/:spaceId/members/:userId", d(), api_tmpl("spaces/:spaceId/members/:userId"), w_del()),
    r_entry("spaces/:spaceId/norn-programs/:programId", g(), api_tmpl("spaces/:spaceId/norn-programs/:programId"), w_none),
    r_entry("spaces/:spaceId/norn-requests", g(), api_tmpl("spaces/:spaceId/norn-requests"), w_none),
    r_entry("spaces/:spaceId/norn-requests/:requestRef", g(), api_tmpl("spaces/:spaceId/norn-requests/:requestRef"), w_none),
    r_entry("spaces/:spaceId/page-links/*", [plain_method("GET"), plain_method("POST"), plain_method("PUT"), plain_method("DELETE")], TargetSpec::Subpath("/api/spaces/:spaceId/page-links", true), w_none),
    r_entry("spaces/:spaceId/page-migration/*", [plain_method("GET"), plain_method("PUT"), plain_method("POST"), plain_method("PATCH")], TargetSpec::Subpath("/api/spaces/:spaceId/page-migration", false), w_none),
    r_entry("spaces/:spaceId/pages/*", [
      { ..plain_method("GET"), streamResponse: true, requestHeaders: range_if_none_match },
      plain_method("POST"),
      plain_method("PUT"),
      plain_method("PATCH"),
      plain_method("DELETE"),
    ], TargetSpec::Subpath("/api/spaces/:spaceId/pages", true), w_none),
    r_entry("spaces/:spaceId/restore", p_no_body(), api_tmpl("spaces/:spaceId/restore"), w_post()),
    r_entry("spaces/:spaceId/secrets/*", [plain_method("GET"), plain_method("PUT"), plain_method("DELETE")], TargetSpec::Custom("space_secrets"), w_none),
    r_entry("spaces/:spaceId/support-handoffs/:grantId", g(), api_tmpl("spaces/:spaceId/support-handoffs/:grantId"), w_none),
    r_entry("spaces/:spaceId/support-handoffs/:grantId/replies", p(), api_tmpl("spaces/:spaceId/support-handoffs/:grantId/replies"), w_post()),
    r_entry("spaces/:spaceId/support-handoffs/:grantId/revoke", p(), api_tmpl("spaces/:spaceId/support-handoffs/:grantId/revoke"), w_post()),
    r_entry("spaces/:spaceId/support-handoffs/:grantId/:part", g(), TargetSpec::Custom("support_handoff_part"), w_none),
    r_entry("spaces/:spaceId/welcome", p(), api_tmpl("spaces/:spaceId/welcome"), w_post()),
    r_entry("spaces/:spaceId/standby-collaborator/prepare", p_no_body(), api_tmpl("spaces/:spaceId/standby-collaborator/prepare"), w_post()),
    r_entry("spaces/:spaceId/standby-collaborator", p(), api_tmpl("spaces/:spaceId/standby-collaborator"), w_post()),
  ]
}

///|
let cached_route_defs : Array[RouteEntryDef] = build_route_defs()

///|
let cached_route_index_by_pattern : Map[String, Int] = {
  let m : Map[String, Int] = Map([])
  for i in 0..<cached_route_defs.length() {
    m.set(cached_route_defs[i].pattern, i)
  }
  m
}

///|
pub fn get_xmatrix_proxy_route_meta(pattern : String) -> MbtProxyRouteMeta? {
  match cached_route_index_by_pattern.get(pattern) {
    Some(idx) => {
      let def = cached_route_defs[idx]
      let (has_static, static_target) = match def.target {
        TargetSpec::Static(s) => (true, s)
        _ => (false, "")
      }
      Some({
        routeId: idx,
        pattern: def.pattern,
        methods: FixedArray::from_array(def.methods),
        hasStaticTarget: has_static,
        staticTarget: static_target,
        webOnly: FixedArray::from_array(def.webOnly),
      })
    }
    None => None
  }
}

///|
fn lookup_kv(entries : FixedArray[MbtKeyValue], key : String) -> String? {
  for entry in entries {
    if entry.key == key {
      return Some(entry.value)
    }
  }
  None
}

///|
fn param_or_empty(params : FixedArray[MbtKeyValue], key : String) -> String {
  match lookup_kv(params, key) {
    Some(v) => v
    None => ""
  }
}

///|
fn format_query_pairs(pairs : Array[(String, String)]) -> String {
  if pairs.length() == 0 {
    return ""
  }
  let parts : Array[String] = []
  for pair in pairs {
    let (k, v) = pair
    parts.push(encode_form_component(k) + "=" + encode_form_component(v))
  }
  parts.join("&")
}

///|
fn with_query_pairs(base : String, pairs : Array[(String, String)]) -> String {
  let q = format_query_pairs(pairs)
  if q.length() > 0 {
    base + "?" + q
  } else {
    base
  }
}

///|
fn pick_query_pairs(
  query : FixedArray[MbtKeyValue],
  keys : Array[String],
) -> Array[(String, String)] {
  let out : Array[(String, String)] = []
  for key in keys {
    match lookup_kv(query, key) {
      Some(v) if v.length() > 0 => out.push((key, v))
      _ => ()
    }
  }
  out
}

///|
fn render_path_template(
  tmpl : String,
  params : FixedArray[MbtKeyValue],
) -> String {
  let buf = StringBuilder()
  let len = tmpl.length()
  let mut i = 0
  while i < len {
    if tmpl.code_unit_at(i) == 58 {
      let start = i + 1
      let mut end = start
      while end < len && is_ident_char(tmpl.code_unit_at(end)) {
        end += 1
      }
      let key = tmpl.unsafe_substring(start~, end~)
      buf.write_string(encode_uri_component_str(param_or_empty(params, key)))
      i = end
    } else {
      buf.write_char(Int::unsafe_to_char(tmpl.code_unit_at(i).to_int()))
      i += 1
    }
  }
  buf.to_string()
}

///|
fn ok_route(route : String) -> MbtProxyTargetResolution {
  { ok: true, route, errorStatus: 0, errorMessage: "" }
}

///|
fn err_route(status : Int, message : String) -> MbtProxyTargetResolution {
  { ok: false, route: "", errorStatus: status, errorMessage: message }
}

///|
fn eval_custom_target(
  name : String,
  params : FixedArray[MbtKeyValue],
  query : FixedArray[MbtKeyValue],
  rest : FixedArray[String],
) -> MbtProxyTargetResolution {
  match name {
    "agent_instance_interrupt" | "agent_instance" => {
      let space_id = trim_str(param_or_empty(query, "spaceId"))
      let channel_id = trim_str(param_or_empty(query, "channelId"))
      if space_id.length() == 0 || channel_id.length() == 0 {
        return err_route(400, "spaceId and channelId are required")
      }
      let base = "/api/spaces/" +
        encode_uri_component_str(space_id) +
        "/channels/" +
        encode_uri_component_str(channel_id) +
        "/agent-instances/" +
        encode_uri_component_str(param_or_empty(params, "instanceId"))
      ok_route(
        if name == "agent_instance_interrupt" {
          base + "/interrupt"
        } else {
          base
        },
      )
    }
    "channels_get" => {
      let pairs = pick_query_pairs(query, ["spaceId"])
      match lookup_kv(query, "catalogSyncToken") {
        Some(token) if token.length() > 0 && token.length() <= 8192 =>
          pairs.push(("catalogSyncToken", token))
        _ => ()
      }
      ok_route(with_query_pairs("/api/channels", pairs))
    }
    "share_resolve" => {
      let kind = if param_or_empty(params, "kind") == "channel" {
        "channel"
      } else {
        "page"
      }
      ok_route(
        "/api/share/resolve/" +
        kind +
        "/" +
        encode_uri_component_str(param_or_empty(params, "publicId")),
      )
    }
    "decision_evidence" => {
      let pairs : Array[(String, String)] = []
      for key in ["refId", "after"] {
        match lookup_kv(query, key) {
          Some(v) => pairs.push((key, v))
          None => ()
        }
      }
      let base = render_path_template(
        "/api/channels/:channelId/messages/:messageId/decision-evidence",
        params,
      )
      ok_route(with_query_pairs(base, pairs))
    }
    "github_app_install" => {
      let pairs : Array[(String, String)] = [
        ("spaceId", param_or_empty(query, "spaceId")),
      ]
      let mode = param_or_empty(query, "mode")
      if mode == "add" ||
        mode == "manage" ||
        mode == "install" ||
        mode == "account" {
        pairs.push(("mode", mode))
      }
      let inst_id = param_or_empty(query, "installationId")
      if inst_id.length() > 0 {
        pairs.push(("installationId", inst_id))
      }
      ok_route("/api/apps/github/install?" + format_query_pairs(pairs))
    }
    "observable_events" => {
      let pairs = pick_query_pairs(query, ["limit", "since"])
      for key in ["eventType", "channelId", "agentId"] {
        for entry in query {
          if entry.key == key {
            pairs.push((key, entry.value))
          }
        }
      }
      ok_route(with_query_pairs("/api/observable/events", pairs))
    }
    "space_agent_registrations" => {
      let base = render_path_template(
        "/api/spaces/:spaceId/agent-registrations",
        params,
      )
      let suffix = if param_or_empty(query, "quota") == "refresh" {
        "?quota=refresh"
      } else {
        ""
      }
      ok_route(base + suffix)
    }
    "space_app_connections" => {
      let base = render_path_template(
        "/api/spaces/:spaceId/app-connections",
        params,
      )
      let ch = trim_str(param_or_empty(query, "channelId"))
      let suffix = if ch.length() > 0 {
        "?channelId=" + encode_uri_component_str(ch)
      } else {
        ""
      }
      ok_route(base + suffix)
    }
    "space_app_completion" => {
      let source = param_or_empty(query, "source")
      let channel_id = param_or_empty(query, "channelId")
      if source.length() == 0 || channel_id.length() == 0 {
        return err_route(400, "source and channelId are required")
      }
      let parent = param_or_empty(query, "parent")
      let base = render_path_template(
        "/api/spaces/:spaceId/app-connections/:providerId/completion",
        params,
      )
      let parent_q = if parent.length() > 0 {
        "&parent=" + encode_uri_component_str(parent)
      } else {
        ""
      }
      ok_route(
        base +
        "?source=" +
        encode_uri_component_str(source) +
        "&channelId=" +
        encode_uri_component_str(channel_id) +
        parent_q,
      )
    }
    "space_secrets" => {
      let base = render_path_template("/api/spaces/:spaceId/secrets", params)
      if rest.length() == 0 {
        ok_route(base)
      } else {
        let segs : Array[String] = []
        for seg in rest {
          segs.push(seg)
        }
        let joined = segs.join("/")
        ok_route(base + "/" + encode_uri_component_str(joined))
      }
    }
    "support_handoff_part" => {
      let raw_part = param_or_empty(params, "part")
      let part = if raw_part == "messages" ||
        raw_part == "diagnostics" ||
        raw_part == "logs" {
        raw_part
      } else {
        encode_uri_component_str(raw_part)
      }
      let base = render_path_template(
          "/api/spaces/:spaceId/support-handoffs/:grantId/",
          params,
        ) +
        part
      ok_route(with_query_pairs(base, pick_query_pairs(query, ["limit", "beforeSequence"])))
    }
    _ => err_route(404, "Not found")
  }
}

///|
fn eval_target_spec(
  spec : TargetSpec,
  params : FixedArray[MbtKeyValue],
  query : FixedArray[MbtKeyValue],
  raw_search : String,
  rest : FixedArray[String],
) -> MbtProxyTargetResolution {
  match spec {
    TargetSpec::Static(s) => ok_route(s)
    TargetSpec::Template(tmpl) => ok_route(render_path_template(tmpl, params))
    TargetSpec::TemplatePick(tmpl, keys) =>
      ok_route(
        with_query_pairs(
          render_path_template(tmpl, params),
          pick_query_pairs(query, keys),
        ),
      )
    TargetSpec::TemplateAllSearch(tmpl) => {
      let pairs : Array[(String, String)] = []
      for entry in query {
        pairs.push((entry.key, entry.value))
      }
      ok_route(with_query_pairs(render_path_template(tmpl, params), pairs))
    }
    TargetSpec::TemplateRawSearch(tmpl) =>
      ok_route(render_path_template(tmpl, params) + raw_search)
    TargetSpec::Subpath(tmpl, with_search) => {
      let base = render_path_template(tmpl, params)
      let enc_parts : Array[String] = []
      for seg in rest {
        enc_parts.push(encode_uri_component_str(seg))
      }
      let subpath = enc_parts.join("/")
      let full = if subpath.length() > 0 { base + "/" + subpath } else { base }
      ok_route(if with_search { full + raw_search } else { full })
    }
    TargetSpec::Custom(name) => eval_custom_target(name, params, query, rest)
  }
}

///|
pub fn resolve_xmatrix_proxy_target(
  route_id : Int,
  method_name : String,
  params : FixedArray[MbtKeyValue],
  query : FixedArray[MbtKeyValue],
  raw_search : String,
  rest : FixedArray[String],
) -> MbtProxyTargetResolution {
  if route_id < 0 || route_id >= cached_route_defs.length() {
    return err_route(404, "Not found")
  }
  let def = cached_route_defs[route_id]
  if method_name.length() > 0 {
    for mt in def.methodTargets {
      let (m, spec) = mt
      if m == method_name {
        return eval_target_spec(spec, params, query, raw_search, rest)
      }
    }
  }
  eval_target_spec(def.target, params, query, raw_search, rest)
}
