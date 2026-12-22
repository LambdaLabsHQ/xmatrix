///|
pub(all) struct HubTransportRouteEntry {
  httpMethod : String
  transport : String
  path : String
}

///|
priv struct IndexedHubRoute {
  http_method : String
  transport : String
  parts : Array[String]
}

///|
let hub_transport_route_table : FixedArray[(String, String, String)] = [
  ("GET", "read", "auth/me"),
  ("GET", "read", "assistant-memory"),
  ("GET", "read", "me/codex-voice"),
  ("GET", "read", "push/config"),
  ("GET", "read", "agent-instances"),
  ("GET", "read", "trace/instances/:instanceId/events"),
  ("GET", "read", "shared-memory"),
  ("GET", "read", "workspaces"),
  ("GET", "read", "observable/events"),
  ("GET", "read", "machine-daemons"),
  ("GET", "read", "machine-daemons/harness-actions"),
  ("GET", "read", "machine-daemons/harness-actions/:controlId"),
  ("GET", "read", "machine-daemons/log-excerpts/:controlId"),
  ("GET", "read", "machine-daemons/worktree-actions"),
  ("GET", "read", "machine-daemons/worktree-actions/:controlId"),
  ("GET", "read", "machines/:machineId/name"),
  ("GET", "read", "machines/:machineId/resource-history"),
  ("GET", "read", "channels"),
  ("GET", "read", "channels/page"),
  ("GET", "read", "channels/:channelId/history"),
  ("GET", "read", "channels/:channelId/outline"),
  ("GET", "read", "channels/:channelId/annotations"),
  ("GET", "read", "channels/:channelId/github-file"),
  ("GET", "read", "channels/:channelId/subscriptions"),
  ("GET", "read", "channels/:channelId/sharing"),
  ("GET", "read", "channels/:channelId/reader"),
  ("GET", "read", "channels/:channelId/document"),
  ("GET", "read", "channels/:channelId/document/media/:file"),
  ("GET", "read", "channels/:channelId/document/files/:file"),
  ("GET", "read", "channels/:channelId/document/comments"),
  (
    "GET",
    "read",
    "channels/:channelId/document/comments/:commentId/attachments/:attachmentId",
  ),
  ("GET", "read", "channels/:channelId/document/history"),
  ("GET", "read", "channels/:channelId/document/revisions/:number"),
  ("GET", "read", "channels/:channelId/cross-space-read-grants/pending"),
  ("GET", "read", "channels/:channelId/connector-action-requests"),
  ("GET", "read", "channels/:channelId/evaluation-traces"),
  ("GET", "read", "channels/:channelId/memory-cursor-trail"),
  ("GET", "read", "channels/:channelId/messages/:messageId/revisions"),
  ("GET", "read", "channels/:channelId/messages/:messageId/settled-ops"),
  ("GET", "read", "channels/:channelId/messages/:messageId/connector-result"),
  ("GET", "read", "channels/:channelId/messages/:messageId/decision-evidence"),
  ("GET", "read", "channels/:channelId/quota-retries/:retryId"),
  ("GET", "read", "channels/:channelId/settings-cards/:messageId"),
  ("GET", "read", "channels/:channelId/executions/:bindingId/recover-reply"),
  ("GET", "read", "messages/search"),
  ("GET", "read", "connectors/oauth/providers"),
  ("GET", "read", "setup-intents/:intentId"),
  ("GET", "read", "pages/:publicId/reader"),
  ("GET", "read", "share/resolve/channel/:publicId"),
  ("GET", "read", "share/resolve/page/:publicId"),
  ("GET", "read", "spaces"),
  ("GET", "read", "spaces/:spaceId"),
  ("GET", "read", "spaces/:spaceId/admission-policy"),
  ("GET", "read", "spaces/:spaceId/channel-view-preference"),
  ("GET", "read", "spaces/:spaceId/locale-preference"),
  ("GET", "read", "spaces/:spaceId/agent-registrations"),
  ("GET", "read", "spaces/:spaceId/launch-targets"),
  ("GET", "read", "spaces/:spaceId/billing"),
  ("GET", "read", "spaces/:spaceId/billing/apple"),
  ("GET", "read", "spaces/:spaceId/billing/google-play"),
  ("GET", "read", "spaces/:spaceId/app-connections"),
  ("GET", "read", "spaces/:spaceId/app-connections/cloudflare/logins"),
  ("GET", "read", "spaces/:spaceId/app-connections/dingtalk/install"),
  ("GET", "read", "spaces/:spaceId/app-connections/feishu/link"),
  ("GET", "read", "spaces/:spaceId/app-connections/github/installations"),
  ("GET", "read", "spaces/:spaceId/app-connections/gmail/mailboxes"),
  ("GET", "read", "spaces/:spaceId/app-connections/gmail/notifications"),
  ("GET", "read", "spaces/:spaceId/app-connections/googlechat/link"),
  ("GET", "read", "spaces/:spaceId/app-connections/stripe/accounts"),
  ("GET", "read", "spaces/:spaceId/app-connections/teams/link"),
  ("GET", "read", "spaces/:spaceId/app-connections/telegram/link"),
  ("GET", "read", "spaces/:spaceId/app-connections/wecom/install"),
  ("GET", "read", "spaces/:spaceId/app-connections/x/accounts"),
  ("GET", "read", "spaces/:spaceId/app-connections/:providerId/completion"),
  ("GET", "read", "spaces/:spaceId/app-connections/:providerId/policies"),
  ("GET", "read", "spaces/:spaceId/app-executions"),
  ("GET", "read", "spaces/:spaceId/norn-requests"),
  ("GET", "read", "spaces/:spaceId/norn-requests/:requestRef"),
  ("GET", "read", "spaces/:spaceId/norn-programs/:programId"),
  ("GET", "read", "spaces/:spaceId/channel-transfers"),
  ("GET", "read", "spaces/:spaceId/channels/:channelId/reader"),
  ("GET", "read", "spaces/:spaceId/containers/:containerId/blocks"),
  ("GET", "read", "spaces/:spaceId/cross-space-read-grants/:grantId"),
  ("GET", "read", "spaces/:spaceId/governance"),
  ("GET", "read", "spaces/:spaceId/join-requests"),
  ("GET", "read", "spaces/:spaceId/secrets"),
  ("GET", "read", "spaces/:spaceId/support-handoffs/:grantId"),
  ("GET", "read", "spaces/:spaceId/support-handoffs/:grantId/:part"),
  ("GET", "read", "spaces/:spaceId/voice/codex/status"),
  ("GET", "read", "spaces/:spaceId/voice/codex/actions/:controlId"),
  ("GET", "read", "spaces/:spaceId/page-migration"),
  ("GET", "read", "spaces/:spaceId/page-migration/import/repositories"),
  ("GET", "read", "spaces/:spaceId/page-links"),
  ("GET", "read", "spaces/:spaceId/page-links/agents"),
  ("GET", "read", "spaces/:spaceId/faces"),
  ("GET", "read", "spaces/:spaceId/pages"),
  ("GET", "read", "spaces/:spaceId/pages/overview/dream"),
  ("GET", "read", "spaces/:spaceId/pages/overview/live"),
  ("GET", "read", "spaces/:spaceId/pages/:pageId"),
  ("GET", "read", "spaces/:spaceId/pages/:pageId/awareness"),
  ("GET", "read", "spaces/:spaceId/pages/:pageId/blame"),
  ("GET", "read", "spaces/:spaceId/pages/:pageId/automations"),
  ("GET", "read", "spaces/:spaceId/pages/:pageId/suggestions"),
  ("GET", "read", "spaces/:spaceId/pages/:pageId/read"),
  ("GET", "read", "spaces/:spaceId/pages/:pageId/comments"),
  ("GET", "read", "spaces/:spaceId/pages/:pageId/programs"),
  ("GET", "read", "spaces/:spaceId/pages/:pageId/recent-changes"),
  ("GET", "read", "spaces/:spaceId/pages/:pageId/revisions/:number/moment"),
  ("GET", "read", "spaces/:spaceId/pages/:pageId/changes"),
  ("GET", "read", "spaces/:spaceId/pages/:pageId/sharing"),
  ("GET", "read", "spaces/:spaceId/pages/:pageId/reader"),
  ("GET", "read", "spaces/:spaceId/pages/:pageId/github-file"),
  ("GET", "read", "spaces/:spaceId/pages/:pageId/history"),
  ("POST", "read", "secret-requests/status"),
  ("POST", "read", "agent-environments/query"),
  ("POST", "read", "spaces/:spaceId/agent-registrations/query"),
  ("POST", "read", "channels/resolve"),
  ("POST", "read", "channels/open"),
  ("POST", "read", "channels/tails"),
  ("POST", "read", "channels/:channelId/agent-launches/query"),
  ("POST", "read", "channels/:channelId/connector-results/query"),
  ("POST", "read", "channels/:channelId/page-edits/query"),
  ("POST", "command", "observable/startup-timing"),
  ("POST", "command", "observable/channel-switch-timing"),
  ("POST", "command", "push/devices"),
  ("POST", "command", "channels"),
  ("POST", "command", "channels/:channelId/read"),
  ("POST", "command", "channels/:channelId/messages"),
  ("PATCH", "command", "channels/:channelId/messages/:messageId"),
  ("POST", "command", "channels/:channelId/blocks/:blockId/answer"),
  ("POST", "command", "channels/:channelId/blocks/:blockId/yjs"),
  ("POST", "command", "channels/:channelId/document/append"),
  ("POST", "command", "channels/:channelId/document/append/receipt"),
  ("POST", "command", "channels/:channelId/document/session"),
  ("POST", "command", "channels/:channelId/document/transactions"),
  ("POST", "command", "channels/:channelId/document/transactions/undo"),
  ("POST", "command", "channels/:channelId/document/comments"),
  ("POST", "command", "channels/:channelId/document/comments/:commentId"),
  ("POST", "command", "channels/:channelId/document/patch"),
  ("POST", "command", "channels/:channelId/document/cursor"),
  ("POST", "command", "channels/:channelId/collaborators/reconcile"),
  ("POST", "command", "channels/:channelId/norn-requests/:requestRef/answer"),
  ("POST", "command", "spaces/:spaceId/pages/:pageId/live"),
  ("POST", "command", "spaces/:spaceId/pages/overview/briefing"),
  ("PUT", "command", "spaces/:spaceId/pages/overview/seen"),
  ("PUT", "command", "spaces/:spaceId/pages/:pageId/read"),
  ("PUT", "command", "me/codex-voice"),
  ("POST", "command", "spaces/:spaceId/voice/codex/actions"),
  ("POST", "command", "relay-v2/message-attachments/product-media"),
  (
    "POST",
    "command",
    "relay-v2/message-attachments/product-media/stream-ticket",
  ),
  ("POST", "command", "relay-v2/private-r2/upload-intents"),
  ("POST", "command", "relay-v2/private-r2/blob-refs"),
  ("GET", "stream", "relay-v2/message-attachments/product-media/stream"),
  ("HEAD", "stream", "relay-v2/message-attachments/product-media/stream"),
  ("GET", "direct", "me/diagnostics"),
  ("PUT", "direct", "relay-v2/private-r2/uploads/:intentId/scope/:scopeId"),
  (
    "POST",
    "direct",
    "relay-v2/private-r2/uploads/:intentId/multipart/scope/:scopeId",
  ),
  (
    "PUT",
    "direct",
    "relay-v2/private-r2/uploads/:intentId/multipart/parts/:positive/scope/:scopeId",
  ),
  (
    "POST",
    "direct",
    "relay-v2/private-r2/uploads/:intentId/multipart/complete/scope/:scopeId",
  ),
]

///|
fn split_slash(path : String) -> Array[String] {
  let out : Array[String] = []
  let len = path.length()
  let mut start = 0
  for i = 0; i < len; i = i + 1 {
    if path.code_unit_at(i).to_int() == 0x2F {
      out.push(slice_str(path, start, i))
      start = i + 1
    }
  }
  out.push(slice_str(path, start, len))
  out
}

///|
let hub_transport_by_family : Map[String, Array[IndexedHubRoute]] = build_hub_transport_index()

///|
fn build_hub_transport_index() -> Map[String, Array[IndexedHubRoute]] {
  let index : Map[String, Array[IndexedHubRoute]] = Map([])
  for i = 0; i < hub_transport_route_table.length(); i = i + 1 {
    let (http_method, transport, path) = hub_transport_route_table[i]
    let parts = split_slash(path)
    let key = parts[0] + "/" + parts.length().to_string()
    let bucket = match index.get(key) {
      Some(existing) => existing
      None => {
        let created : Array[IndexedHubRoute] = []
        index.set(key, created)
        created
      }
    }
    bucket.push({ http_method, transport, parts })
  }
  index
}

///|
#export_name("hubTransportRoutes")
pub fn hub_transport_routes() -> FixedArray[HubTransportRouteEntry] {
  FixedArray::makei(hub_transport_route_table.length(), fn(i) {
    let (http_method, transport, path) = hub_transport_route_table[i]
    { httpMethod: http_method, transport, path }
  })
}

///|
#export_name("webProxyHubPath")
pub fn web_proxy_hub_path(url : String) -> String? {
  if url == "/api/secret-requests/status" {
    return Some(url)
  }
  if !url.has_prefix("/api/xmatrix/") {
    return None
  }
  let route = slice_str(url, 13, url.length())
  if route == "me" || route.has_prefix("me?") {
    Some("/api/auth/" + route)
  } else {
    Some("/api/" + route)
  }
}

///|
fn is_positive_digits(s : String) -> Bool {
  let len = s.length()
  if len == 0 {
    return false
  }
  let first = s.code_unit_at(0).to_int()
  if first < 0x31 || first > 0x39 {
    return false
  }
  for i = 1; i < len; i = i + 1 {
    if !is_ascii_digit(s.code_unit_at(i).to_int()) {
      return false
    }
  }
  true
}

///|
fn is_all_digits(s : String) -> Bool {
  let len = s.length()
  if len == 0 {
    return false
  }
  for i = 0; i < len; i = i + 1 {
    if !is_ascii_digit(s.code_unit_at(i).to_int()) {
      return false
    }
  }
  true
}

///|
#export_name("matchesHubTransportSegment")
pub fn matches_hub_transport_segment(segment : String, actual : String) -> Bool {
  if !segment.has_prefix(":") {
    return segment == actual
  }
  if segment == ":positive" {
    return is_positive_digits(actual)
  }
  if segment == ":number" {
    return is_all_digits(actual)
  }
  actual.length() > 0
}

///|
fn matching_hub_routes(pathname : String) -> Array[IndexedHubRoute] {
  if !pathname.has_prefix("/api/") {
    return []
  }
  let parts = split_slash(slice_str(pathname, 5, pathname.length()))
  let key = parts[0] + "/" + parts.length().to_string()
  let candidates = match hub_transport_by_family.get(key) {
    Some(list) => list
    None => return []
  }
  let matched : Array[IndexedHubRoute] = []
  for i = 0; i < candidates.length(); i = i + 1 {
    let route = candidates[i]
    let mut ok = true
    for j = 0; j < route.parts.length(); j = j + 1 {
      if !matches_hub_transport_segment(route.parts[j], parts[j]) {
        ok = false
        break
      }
    }
    if ok {
      matched.push(route)
    }
  }
  matched
}

///|
#export_name("hubTransport")
pub fn hub_transport(http_method : String, pathname : String) -> String? {
  let routes = matching_hub_routes(pathname)
  for i = 0; i < routes.length(); i = i + 1 {
    if routes[i].http_method == http_method {
      return Some(routes[i].transport)
    }
  }
  None
}

///|
#export_name("isEdgeHubRouteAllowed")
pub fn is_edge_hub_route_allowed(
  http_method : String,
  pathname : String,
) -> Bool {
  match hub_transport(http_method, pathname) {
    Some(transport) => transport != "direct"
    None => false
  }
}

///|
#export_name("directHubMethods")
pub fn direct_hub_methods(pathname : String) -> FixedArray[String] {
  let routes = matching_hub_routes(pathname)
  FixedArray::makei(routes.length(), fn(i) { routes[i].http_method })
}
