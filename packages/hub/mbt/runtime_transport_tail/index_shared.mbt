///|
/// Effect-as-Data pure helpers, route authorization, invite emails & mentions for `index-shared.ts`.

///|
#export_name("mergeVaryHeaderMbt")
pub fn merge_vary_header(existing : String, value : String) -> String {
  if existing.length() == 0 {
    return value
  }
  let seen : Map[String, Bool] = Map([])
  let ordered : Array[String] = []
  for part in split_by_char(existing, 0x2C) {
    let t = trim_str(part)
    if t.length() > 0 && !seen.contains(t) {
      seen.set(t, true)
      ordered.push(t)
    }
  }
  for part in split_by_char(value, 0x2C) {
    let t = trim_str(part)
    if t.length() > 0 && !seen.contains(t) {
      seen.set(t, true)
      ordered.push(t)
    }
  }
  join_strings(ordered, ", ")
}

///|
fn is_simple_email(s : String) -> Bool {
  let len = s.length()
  if len < 5 {
    return false
  }
  let mut at_idx = -1
  let mut dot_after_at = -1
  for i = 0; i < len; i = i + 1 {
    let c = cu_at(s, i)
    if is_js_ws(c) {
      return false
    }
    if c == 0x40 {
      if at_idx >= 0 {
        return false
      }
      at_idx = i
    } else if c == 0x2E && at_idx >= 0 {
      dot_after_at = i
    }
  }
  at_idx > 0 && dot_after_at > at_idx + 1 && dot_after_at < len - 1
}

///|
#export_name("normalizeInviteEmailsJson")
pub fn normalize_invite_emails_json(raw_json : String) -> String {
  let arr = match parse_json_arr(raw_json) {
    Some(a) => a
    None => return "[]"
  }
  let seen : Map[String, Bool] = Map([])
  let out : Array[Json] = []
  for item in arr {
    match item {
      String(s) => {
        let email = to_ascii_lower(trim_str(s))
        if is_simple_email(email) && !seen.contains(email) {
          seen.set(email, true)
          out.push(j_str(email))
        }
      }
      _ => ()
    }
  }
  j_arr(out).stringify()
}

///|
fn format_en_us_int(n : Int64) -> String {
  let raw = n.to_string()
  let len = raw.length()
  if len <= 3 {
    return raw
  }
  let sb = StringBuilder()
  let first_group = len % 3
  for i = 0; i < len; i = i + 1 {
    if i > 0 && (i - first_group) % 3 == 0 {
      sb.write_char(',')
    }
    sb.write_string(sub_str(raw, i, i + 1))
  }
  sb.to_string()
}

///|
#export_name("formatCountMbt")
pub fn format_count(has_value : Bool, value : Double, noun : String) -> String {
  if !has_value || value.is_nan() || value.is_inf() {
    return ""
  }
  let trunc = if value < 0.0 { 0L } else { value.to_int64() }
  let suffix = if trunc == 1L { "" } else { "s" }
  "\{format_en_us_int(trunc)} \{noun}\{suffix}"
}

///|
fn escape_html_str(s : String) -> String {
  let sb = StringBuilder()
  for i = 0; i < s.length(); i = i + 1 {
    let c = cu_at(s, i)
    if c == 0x26 {
      sb.write_string("&amp;")
    } else if c == 0x3C {
      sb.write_string("&lt;")
    } else if c == 0x3E {
      sb.write_string("&gt;")
    } else if c == 0x22 {
      sb.write_string("&quot;")
    } else {
      sb.write_string(sub_str(s, i, i + 1))
    }
  }
  sb.to_string()
}

///|
#export_name("buildSpaceInviteEmailJson")
pub fn build_space_invite_email_json(payload_json : String) -> String {
  let obj = parse_json_obj(payload_json).unwrap_or(Map([]))
  let space_name = obj_str_or(obj, "spaceName", "")
  let invite_url = obj_str_or(obj, "inviteUrl", "")
  let ws_trimmed = trim_str(obj_str_or(obj, "workspaceName", ""))
  let workspace_name = if ws_trimmed.length() > 0 {
    ws_trimmed
  } else {
    space_name
  }
  let subject = "\{workspace_name} Slack 已迁移到 xMatrix"
  let ch_line = match obj_num(obj, "channelCount") {
    Some(n) => format_count(true, n, "channel")
    None => ""
  }
  let msg_line = match obj_num(obj, "messageCount") {
    Some(n) => format_count(true, n, "message")
    None => ""
  }
  let stats = if ch_line.length() > 0 && msg_line.length() > 0 {
    "\{ch_line} and \{msg_line}"
  } else if ch_line.length() > 0 {
    ch_line
  } else {
    msg_line
  }
  let history_mode = obj_str_or(obj, "historyMode", "")
  let history_line = if history_mode == "all" {
    "完整历史消息已导入。"
  } else if history_mode == "free" {
    "已按 Slack Free 可见范围导入历史消息。"
  } else {
    "历史消息已导入。"
  }

  let raw_lines : Array[String] = [
    "\{workspace_name} Slack 已迁移到 xMatrix。",
    if stats.length() > 0 { "已导入 \{stats}。" } else { history_line },
    if stats.length() > 0 { history_line } else { "" },
    "",
    "加入空间：\{invite_url}",
    "",
    "如果你没有预期收到这封邮件，可以直接忽略。",
  ]
  let kept_lines : Array[String] = []
  for i = 0; i < raw_lines.length(); i = i + 1 {
    if raw_lines[i].length() > 0 || (i > 0 && raw_lines[i - 1].length() > 0) {
      kept_lines.push(raw_lines[i])
    }
  }
  let text = join_strings(kept_lines, "\n")

  let safe_ws = escape_html_str(workspace_name)
  let safe_space = escape_html_str(space_name)
  let safe_url = escape_html_str(invite_url)
  let safe_stats = if stats.length() > 0 {
    escape_html_str("已导入 \{stats}。")
  } else {
    ""
  }
  let safe_history = escape_html_str(history_line)
  let stats_p = if safe_stats.length() > 0 {
    "<p style=\"margin:0 0 12px;font-size:15px;line-height:1.6;color:#344054;\">\{safe_stats}</p>"
  } else {
    ""
  }
  let html = "<!doctype html>\n<html>\n  <body style=\"margin:0;background:#f6f7f9;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;color:#172033;\">\n    <div style=\"display:none;max-height:0;overflow:hidden;\">\{safe_ws} Slack 已迁移到 xMatrix。</div>\n    <table role=\"presentation\" width=\"100%\" cellspacing=\"0\" cellpadding=\"0\" style=\"background:#f6f7f9;padding:32px 16px;\">\n      <tr>\n        <td align=\"center\">\n          <table role=\"presentation\" width=\"100%\" cellspacing=\"0\" cellpadding=\"0\" style=\"max-width:560px;background:#ffffff;border:1px solid #e4e7ec;border-radius:12px;overflow:hidden;\">\n            <tr>\n              <td style=\"padding:28px 32px 18px;border-bottom:1px solid #eef0f3;\">\n                <div style=\"font-size:15px;font-weight:700;color:#111827;\">xMatrix</div>\n              </td>\n            </tr>\n            <tr>\n              <td style=\"padding:32px;\">\n                <h1 style=\"margin:0 0 14px;font-size:24px;line-height:1.25;color:#111827;\">\{safe_ws} Slack 已迁移到 xMatrix</h1>\n                <p style=\"margin:0 0 12px;font-size:15px;line-height:1.6;color:#344054;\">你被邀请加入 <strong>\{safe_space}</strong> 空间。</p>\n                \{stats_p}\n                <p style=\"margin:0 0 24px;font-size:15px;line-height:1.6;color:#344054;\">\{safe_history}</p>\n                <a href=\"\{safe_url}\" style=\"display:inline-block;background:#111827;color:#ffffff;text-decoration:none;border-radius:8px;padding:12px 18px;font-size:15px;font-weight:600;\">加入 xMatrix 空间</a>\n                <p style=\"margin:24px 0 0;font-size:13px;line-height:1.6;color:#667085;\">如果按钮打不开，复制这个链接到浏览器：<br><a href=\"\{safe_url}\" style=\"color:#175cd3;word-break:break-all;\">\{safe_url}</a></p>\n              </td>\n            </tr>\n          </table>\n          <div style=\"max-width:560px;margin:16px auto 0;font-size:12px;line-height:1.5;color:#667085;text-align:left;\">你收到这封邮件，是因为 \{safe_ws} 的 Slack 工作区正在迁移到 xMatrix。</div>\n        </td>\n      </tr>\n    </table>\n  </body>\n</html>"
  let out : Map[String, Json] = Map([])
  out.set("subject", j_str(subject))
  out.set("text", j_str(text))
  out.set("html", j_str(html))
  j_obj(out).stringify()
}

///|
#export_name("isLoopbackHostMbt")
pub fn is_loopback_host(hostname : String) -> Bool {
  let h = to_ascii_lower(hostname)
  h == "127.0.0.1" || h == "localhost" || h == "::1" || h == "[::1]"
}

///|
fn path_segments(path : String) -> Array[String]? {
  if !starts_with(path, "/") {
    return None
  }
  let segs = split_by_char(sub_str(path, 1, path.length()), 0x2F)
  for s in segs {
    if s.length() == 0 {
      return None
    }
  }
  Some(segs)
}

///|
fn is_positive_part_number(s : String) -> Bool {
  let len = s.length()
  if len == 0 {
    return false
  }
  let first = cu_at(s, 0)
  if first < 0x31 || first > 0x39 {
    return false
  }
  for i = 1; i < len; i = i + 1 {
    let c = cu_at(s, i)
    if c < 0x30 || c > 0x39 {
      return false
    }
  }
  true
}

///|
fn match_agent_run_exact(m : String, path : String) -> Bool {
  if m == "GET" {
    if path == "/api/me/diagnostics" ||
      path == "/api/settings-requests/status" ||
      path == "/api/connectors/usage" ||
      path == "/api/norn/requests" ||
      path == "/api/admin/billing-grants/candidate" ||
      path == "/api/spaces" ||
      path == "/api/machine-daemons" ||
      path == "/api/agent-instances" ||
      path == "/api/channels" ||
      path == "/api/workspaces" ||
      path == "/api/automations" ||
      path == "/api/admin/internal-email-addresses" {
      return true
    }
  } else if m == "POST" {
    if path == "/api/workspaces" ||
      path == "/api/automations" ||
      path == "/api/admin/internal-email-addresses" ||
      path == "/api/invocations/diagnostics" ||
      path == "/api/agent-runs/turn-timing" ||
      path == "/api/browser/read" ||
      path == "/api/secrets" ||
      path == "/api/run-secrets" ||
      path == "/api/secret-requests" ||
      path == "/api/harness-sign-in-requests" ||
      path == "/api/settings-requests" ||
      path == "/api/machine-daemons/harness-actions" ||
      path == "/api/connectors/call" ||
      path == "/api/norn/requests/answer" ||
      path == "/api/norn/requests/delegate" ||
      path == "/api/norn/requests/call-off" ||
      path == "/api/norn/requests/ask" ||
      path == "/api/ai/jev/evaluate" ||
      path == "/api/admin/billing-grants" ||
      path == "/api/cross-space-read/requests" ||
      path == "/api/channels" ||
      path == "/api/cli/commands/run" ||
      path == "/api/relay-v2/message-attachments/product-media" {
      return true
    }
  } else if m == "DELETE" {
    if path == "/api/admin/internal-email-addresses" {
      return true
    }
  }
  false
}

///|
fn match_channel_pattern(m : String, segs : Array[String]) -> Bool {
  let n = segs.length()
  if n < 3 {
    return false
  }
  if n == 3 {
    return m == "PATCH"
  }
  let s3 = segs[3]
  if m == "GET" {
    if n == 4 {
      return s3 == "metadata-history" ||
        s3 == "memory" ||
        s3 == "page-space" ||
        s3 == "pages" ||
        s3 == "history" ||
        s3 == "launch-context" ||
        s3 == "github-file" ||
        s3 == "subscriptions" ||
        s3 == "document"
    }
    if s3 == "document" {
      if n == 5 && (segs[4] == "comments" || segs[4] == "history") {
        return true
      }
      if n == 6 && segs[4] == "revisions" {
        return true
      }
      if n == 8 && segs[4] == "comments" && segs[6] == "attachments" {
        return true
      }
    }
    if s3 == "messages" &&
      n == 6 &&
      (segs[5] == "decision-evidence" || segs[5] == "moves") {
      return true
    }
    return false
  }
  if m == "POST" {
    if n == 4 {
      return s3 == "metadata-restore" ||
        s3 == "join" ||
        s3 == "leave" ||
        s3 == "messages" ||
        s3 == "page-output" ||
        s3 == "pre-review" ||
        s3 == "page-writeback" ||
        s3 == "pull-requests" ||
        s3 == "workflow-runs" ||
        s3 == "space-flows" ||
        s3 == "inline-comments"
    }
    if n == 5 &&
      (
        (s3 == "messages" && segs[4] == "receipt") ||
        (s3 == "collaborators" && segs[4] == "reconcile") ||
        (
          s3 == "document" &&
          (
            segs[4] == "append" ||
            segs[4] == "patch" ||
            segs[4] == "cursor" ||
            segs[4] == "transactions" ||
            segs[4] == "comments"
          )
        )
      ) {
      return true
    }
    if n == 6 {
      if s3 == "inline-comments" &&
        (segs[5] == "replies" || segs[5] == "crystallize") {
        return true
      }
      if s3 == "document" &&
        (
          (segs[4] == "append" && segs[5] == "receipt") ||
          (segs[4] == "transactions" && segs[5] == "undo") ||
          segs[4] == "comments"
        ) {
        return true
      }
      if s3 == "messages" && (segs[5] == "reactions" || segs[5] == "move") {
        return true
      }
    }
    if n == 7 && s3 == "messages" && segs[5] == "move" && segs[6] == "revert" {
      return true
    }
    return false
  }
  if m == "DELETE" {
    if n == 4 &&
      (
        s3 == "space-flows" ||
        s3 == "pull-requests" ||
        s3 == "workflow-runs" ||
        s3 == "subscriptions"
      ) {
      return true
    }
    if n == 5 && (s3 == "subscriptions" || s3 == "memory" || s3 == "messages") {
      return true
    }
    return false
  }
  if m == "PATCH" {
    if n == 5 && (s3 == "inline-comments" || s3 == "messages") {
      return true
    }
    return false
  }
  if m == "PUT" {
    return n == 5 && s3 == "memory"
  }
  false
}

///|
fn match_space_pages_pattern(m : String, segs : Array[String]) -> Bool {
  let n = segs.length()
  if n == 4 {
    return m == "GET" || m == "POST"
  }
  if n == 5 {
    return m == "GET" || m == "PUT" || m == "PATCH" || m == "DELETE"
  }
  let s5 = segs[5]
  if s5 == "automations" {
    if n == 6 || n == 7 {
      return true
    }
    if n == 8 {
      let s7 = segs[7]
      return s7 == "pause" || s7 == "resume" || s7 == "run" || s7 == "reference"
    }
    return false
  }
  if m == "GET" {
    if n == 6 {
      return s5 == "history" ||
        s5 == "recent-changes" ||
        s5 == "awareness" ||
        s5 == "changes" ||
        s5 == "programs" ||
        s5 == "comments" ||
        s5 == "github-file" ||
        s5 == "claims"
    }
    return n == 7 && s5 == "media"
  }
  if m == "POST" {
    if n == 6 && (s5 == "live" || s5 == "purge" || s5 == "comments" || s5 == "claims") {
      return true
    }
    if n == 8 && s5 == "revisions" && segs[7] == "promote" {
      return true
    }
    if n == 8 && s5 == "comments" && (segs[7] == "replies" || segs[7] == "crystallize") {
      return true
    }
    return false
  }
  if m == "PUT" {
    return n == 6 && (s5 == "publication" || s5 == "summary")
  }
  if m == "PATCH" {
    return n == 7 && s5 == "comments"
  }
  if m == "DELETE" {
    return n == 7 && s5 == "claims"
  }
  false
}

///|
fn match_space_pattern(m : String, segs : Array[String]) -> Bool {
  let n = segs.length()
  if n < 4 {
    return false
  }
  let s3 = segs[3]
  if s3 == "pages" {
    return match_space_pages_pattern(m, segs)
  }
  if s3 == "containers" {
    if m == "GET" && n == 6 && (segs[5] == "blocks" || segs[5] == "block-events") {
      return true
    }
    if m == "GET" && n == 7 && segs[5] == "blocks" {
      return true
    }
    if m == "POST" && n == 7 && segs[5] == "blocks" && segs[6] == "place" {
      return true
    }
    if m == "POST" && n == 8 && segs[5] == "blocks" && segs[7] == "move" {
      return true
    }
    if (m == "PATCH" || m == "DELETE") && n == 7 && segs[5] == "blocks" {
      return true
    }
    return false
  }
  if s3 == "page-links" {
    if n == 4 {
      return m == "GET" || m == "POST" || m == "DELETE"
    }
    if n == 6 && m == "POST" && segs[5] == "crystallize" {
      return true
    }
    if n == 6 && m == "PUT" && segs[5] == "resolution" {
      return true
    }
    return false
  }
  if s3 == "page-migration" {
    if n == 4 && m == "GET" {
      return true
    }
    if n == 5 && m == "POST" && segs[4] == "apply" {
      return true
    }
    if n == 5 && m == "PUT" && segs[4] == "draft" {
      return true
    }
    return false
  }
  if s3 == "agent-registrations" {
    if n == 4 && m == "GET" {
      return true
    }
    if n == 5 &&
      m == "POST" &&
      (segs[4] == "commands" || segs[4] == "query" || segs[4] == "profiles") {
      return true
    }
    return false
  }
  if s3 == "support-handoffs" {
    if m == "GET" && n == 5 {
      return true
    }
    if m == "GET" &&
      n == 6 &&
      (segs[5] == "messages" || segs[5] == "diagnostics" || segs[5] == "logs") {
      return true
    }
    if m == "POST" && n == 6 && segs[5] == "replies" {
      return true
    }
    return false
  }
  if m == "GET" {
    if n == 4 && s3 == "launch-targets" {
      return true
    }
    if n == 5 && s3 == "cross-space-read-grants" {
      return true
    }
    return false
  }
  if m == "POST" {
    if n == 6 && s3 == "blocks" && segs[5] == "transfer-home" {
      return true
    }
    if n == 8 &&
      s3 == "channels" &&
      segs[5] == "agent-instances" &&
      segs[7] == "interrupt" {
      return true
    }
  }
  false
}

///|
fn match_attachment_write_route(m : String, path : String, segs : Array[String]) -> Bool {
  if m == "POST" {
    if path == "/api/relay-v2/private-r2/upload-intents" ||
      path == "/api/relay-v2/private-r2/blob-refs" ||
      path == "/api/relay-v2/private-r2/blob-refs/release" {
      return true
    }
    if segs.length() == 6 &&
      segs[0] == "api" &&
      segs[1] == "channels" &&
      segs[3] == "messages" &&
      segs[5] == "attachments" {
      return true
    }
  }
  if segs.length() < 5 ||
    segs[0] != "api" ||
    segs[1] != "relay-v2" ||
    segs[2] != "private-r2" ||
    segs[3] != "uploads" {
    return false
  }
  // Optional trailing `/scope/<id>`
  let mut end = segs.length()
  if end >= 7 && segs[end - 2] == "scope" {
    end = end - 2
  }
  if m == "PUT" {
    if end == 5 {
      return true
    }
    if end == 6 && segs[5] == "staging" {
      return true
    }
    if end == 8 &&
      segs[5] == "multipart" &&
      segs[6] == "parts" &&
      is_positive_part_number(segs[7]) {
      return true
    }
    return false
  }
  if m == "POST" {
    if end == 6 && (segs[5] == "verify" || segs[5] == "multipart") {
      return true
    }
    if end == 7 && segs[5] == "multipart" && segs[6] == "complete" {
      return true
    }
  }
  false
}

///|
/// Returns: "allow" | "deny" | "check_transfer:<encodedChannelId>"
#export_name("evaluateAgentRunHttpRouteMbt")
pub fn evaluate_agent_run_http_route(
  http_method : String,
  path : String,
  has_attachment_write_perm : Bool,
) -> String {
  if match_agent_run_exact(http_method, path) {
    return "allow"
  }
  let segs = match path_segments(path) {
    Some(s) => s
    None => return "deny"
  }
  let n = segs.length()
  if n >= 2 && segs[0] == "api" {
    if segs[1] == "channels" && match_channel_pattern(http_method, segs) {
      return "allow"
    }
    if segs[1] == "spaces" && match_space_pattern(http_method, segs) {
      return "allow"
    }
    if http_method == "GET" &&
      n == 4 &&
      segs[1] == "machine-daemons" &&
      segs[2] == "harness-actions" {
      return "allow"
    }
    if http_method == "POST" &&
      n == 5 &&
      segs[1] == "admin" &&
      segs[2] == "email-campaigns" &&
      segs[4] == "send" {
      return "allow"
    }
    if segs[1] == "automations" {
      if n == 3 &&
        (http_method == "GET" || http_method == "PATCH" || http_method == "DELETE") {
        return "allow"
      }
      if n == 4 &&
        http_method == "POST" &&
        (segs[3] == "pause" || segs[3] == "resume") {
        return "allow"
      }
    }
    if http_method == "POST" &&
      n == 4 &&
      segs[1] == "channels" &&
      segs[3] == "transfer-proposals" {
      return "check_transfer:\{segs[2]}"
    }
  }
  if has_attachment_write_perm &&
    match_attachment_write_route(http_method, path, segs) {
    return "allow"
  }
  "deny"
}

///|
#export_name("isValidBlobVisibilityScopeMbt")
pub fn is_valid_blob_visibility_scope(scope : String) -> Bool {
  let sep = index_of_char(scope, 0x3A, 0)
  if sep <= 0 {
    return false
  }
  let kind = sub_str(scope, 0, sep)
  let rest = sub_str(scope, sep + 1, scope.length())
  (kind == "channel" || kind == "space") &&
  rest.length() > 0 &&
  rest.length() <= 200 &&
  rest == trim_str(rest)
}

///|
#export_name("isValidRelayChannelIdMbt")
pub fn is_valid_relay_channel_id(value : String) -> Bool {
  value.length() > 0 && value.length() <= 200 && value == trim_str(value)
}

///|
#export_name("buildProductCommandIdMbt")
pub fn build_product_command_id(
  family : String,
  stable_id : String,
  idempotency_key : String,
  request_id : String,
  fallback_uuid : String,
) -> String {
  let s_trimmed = trim_str(stable_id)
  let idem = trim_str(idempotency_key)
  let req = trim_str(request_id)
  let caller_key = if idem.length() > 0 { idem } else { req }
  let suffix = if s_trimmed.length() > 0 {
    s_trimmed
  } else if caller_key.length() > 0 {
    sub_str(caller_key, 0, 120)
  } else {
    fallback_uuid
  }
  sub_str("product:\{family}:\{suffix}", 0, 200)
}

///|
fn is_invisible_format_char(c : Int) -> Bool {
  (c >= 0x200B && c <= 0x200D) || c == 0xFEFF
}

///|
fn is_mention_ident_char(c : Int) -> Bool {
  (c >= 0x41 && c <= 0x5A) ||
  (c >= 0x61 && c <= 0x7A) ||
  (c >= 0x30 && c <= 0x39) ||
  c == 0x2E ||
  c == 0x5F ||
  c == 0x2D
}

///|
#export_name("shieldLeadingMentionTokenMbt")
pub fn shield_leading_mention_token(token : String) -> String {
  if token.length() > 0 && cu_at(token, 0) == 0x40 {
    "@\u{200B}\{sub_str(token, 1, token.length())}"
  } else {
    token
  }
}

///|
#export_name("legacyAppConnectorActionLabelMbt")
pub fn legacy_app_connector_action_label(
  app_id : String,
  action_id : String,
) -> String {
  if app_id != "github" {
    return ""
  }
  if action_id == "issue_to_channel" {
    "Issue to channel"
  } else if action_id == "issue_to_thread" {
    "Issue to thread"
  } else {
    ""
  }
}

///|
pub(all) struct LeadingAppMentionParsed {
  found : Bool
  appId : String
  actionId : String
  canonicalToken : String
  shieldedBody : String
}

///|
#export_name("parseLeadingAppMentionTokenMbt")
pub fn parse_leading_app_mention_token(body : String) -> LeadingAppMentionParsed {
  let empty : LeadingAppMentionParsed = {
    found: false,
    appId: "",
    actionId: "",
    canonicalToken: "",
    shieldedBody: "",
  }
  let trimmed = trim_str(body)
  let len = trimmed.length()
  let mut i = 0
  while i < len && is_invisible_format_char(cu_at(trimmed, i)) {
    i = i + 1
  }
  if i >= len {
    return empty
  }
  let at_cu = cu_at(trimmed, i)
  if at_cu != 0x40 && at_cu != 0xFF20 {
    return empty
  }
  i = i + 1
  while i < len && is_invisible_format_char(cu_at(trimmed, i)) {
    i = i + 1
  }
  let app_start = i
  while i < len && is_mention_ident_char(cu_at(trimmed, i)) {
    i = i + 1
  }
  if i == app_start {
    return empty
  }
  let app_id = to_ascii_lower(trim_str(sub_str(trimmed, app_start, i)))
  let mut action_id = ""
  if i < len && cu_at(trimmed, i) == 0x3A {
    let mut j = i + 1
    while j < len && is_mention_ident_char(cu_at(trimmed, j)) {
      j = j + 1
    }
    if j > i + 1 {
      action_id = to_ascii_lower(trim_str(sub_str(trimmed, i + 1, j)))
      i = j
    }
  }
  let mut param_tail = ""
  if i < len && cu_at(trimmed, i) == 0x3A {
    let tail_start = i
    while i < len && !is_js_ws(cu_at(trimmed, i)) {
      i = i + 1
    }
    param_tail = sub_str(trimmed, tail_start, i)
  }
  if i < len && !is_js_ws(cu_at(trimmed, i)) {
    return empty
  }
  let rest = trim_start_str(sub_str(trimmed, i, len))
  let canonical = if action_id.length() > 0 {
    "@\{app_id}:\{action_id}"
  } else {
    "@\{app_id}"
  }
  let shielded_prefix = shield_leading_mention_token(canonical)
  let shielded_body = if rest.length() > 0 {
    "\{shielded_prefix}\{param_tail} \{rest}"
  } else {
    "\{shielded_prefix}\{param_tail}"
  }
  {
    found: true,
    appId: app_id,
    actionId: action_id,
    canonicalToken: canonical,
    shieldedBody: shielded_body,
  }
}

///|
#export_name("resolveClientKeyMbt")
pub fn resolve_client_key(
  cf_connecting_ip : String,
  x_forwarded_for : String,
) -> String {
  if cf_connecting_ip.length() > 0 {
    return cf_connecting_ip
  }
  let comma = index_of_char(x_forwarded_for, 0x2C, 0)
  let first = if comma >= 0 {
    sub_str(x_forwarded_for, 0, comma)
  } else {
    x_forwarded_for
  }
  let trimmed = trim_str(first)
  if trimmed.length() > 0 {
    trimmed
  } else {
    "unknown"
  }
}

///|
#export_name("extractRouteReportIdsJson")
pub fn extract_route_report_ids_json(params_json : String) -> String {
  let obj = parse_json_obj(params_json).unwrap_or(Map([]))
  let out : Map[String, Json] = Map([])
  for k, v in obj {
    if ends_with(k, "Id") {
      match v {
        String(s) if s.length() <= 200 => out.set(k, j_str(s))
        _ => ()
      }
    }
  }
  j_obj(out).stringify()
}

///|
#export_name("trimHubOriginMbt")
pub fn trim_hub_origin(configured : String) -> String {
  trim_end_char(trim_str(configured), 0x2F)
}

///|
#export_name("planAuthCorsHeadersJson")
pub fn plan_auth_cors_headers_json(
  allowed_origin : String,
  request_headers : String,
  existing_vary : String,
) -> String {
  if allowed_origin.length() == 0 {
    return "{\"apply\":false}"
  }
  let allow_headers = if request_headers.length() > 0 {
    request_headers
  } else {
    "authorization, content-type"
  }
  let vary = merge_vary_header(existing_vary, "Origin, Access-Control-Request-Headers")
  let out : Map[String, Json] = Map([])
  out.set("apply", j_bool(true))
  out.set("origin", j_str(allowed_origin))
  out.set("allowMethods", j_str("GET, POST, OPTIONS"))
  out.set("allowHeaders", j_str(allow_headers))
  out.set("maxAge", j_str("86400"))
  out.set("vary", j_str(vary))
  j_obj(out).stringify()
}

///|
#export_name("planRelayR2PrivateErrorJson")
pub fn plan_relay_r2_private_error_json(
  status : Int,
  error_msg : String,
  reference : String,
) -> String {
  let out : Map[String, Json] = Map([])
  if status == 401 || status == 403 {
    out.set("status", j_int(status))
    let body : Map[String, Json] = Map([])
    body.set("error", j_str(error_msg))
    body.set("code", j_str(if status == 401 { "not_authenticated" } else { "forbidden" }))
    out.set("body", j_obj(body))
    return j_obj(out).stringify()
  }
  let transient = status == 503
  out.set("status", j_int(status))
  let body : Map[String, Json] = Map([])
  body.set(
    "error",
    j_str(
      if transient {
        "Stored files are briefly unavailable; try again"
      } else {
        "Stored files could not be read"
      },
    ),
  )
  body.set("code", j_str("private_storage_unavailable"))
  body.set("retryable", j_bool(transient))
  if reference.length() > 0 {
    body.set("reference", j_str(reference))
  }
  out.set("body", j_obj(body))
  j_obj(out).stringify()
}

///|
#export_name("planPrivateUploadScopeCheckMbt")
pub fn plan_private_upload_scope_check(
  requested_scope_id : String,
  expected_space_scope : String,
) -> String {
  let closed_channel = if starts_with(requested_scope_id, "channel:") {
    sub_str(requested_scope_id, 8, requested_scope_id.length())
  } else {
    ""
  }
  if requested_scope_id != expected_space_scope && closed_channel.length() == 0 {
    "invalid"
  } else {
    "ok:\{closed_channel}"
  }
}

///|
#export_name("matchKnownAppMentionMbt")
pub fn match_known_app_mention(
  app_id : String,
  action_id : String,
  mentions_json : String,
) -> Bool {
  let arr = parse_json_arr(mentions_json).unwrap_or([])
  for item in arr {
    match item {
      Object(m) => {
        let m_app = to_ascii_lower(trim_str(obj_str_or(m, "appId", "")))
        let m_act = to_ascii_lower(trim_str(obj_str_or(m, "actionId", "")))
        if m_app == app_id && m_act == action_id {
          return true
        }
      }
      _ => ()
    }
  }
  false
}

///|
#export_name("planRequestFailureJson")
pub fn plan_request_failure_json(
  kind : String,
  message : String,
  reference : String,
) -> String {
  let body : Map[String, Json] = Map([])
  let out : Map[String, Json] = Map([])
  if kind == "auth" {
    out.set("status", j_int(401))
    body.set("error", j_str(message))
  } else if kind == "permission" {
    out.set("status", j_int(403))
    body.set("error", j_str(message))
  } else {
    out.set("status", j_int(500))
    body.set("error", j_str("Internal error"))
    body.set("code", j_str("internal_error"))
    body.set("retryable", j_bool(false))
    if reference.length() > 0 {
      body.set("reference", j_str(reference))
    }
  }
  out.set("body", j_obj(body))
  out.set("headers", j_obj(Map([])))
  j_obj(out).stringify()
}

///|
#export_name("buildInferredAppMentionJson")
pub fn build_inferred_app_mention_json(
  canonical_token : String,
  provider_id : String,
  provider_name : String,
  provider_status : String,
  action_id : String,
  action_label : String,
  shielded_body : String,
) -> String {
  let effective_label = if action_label.length() > 0 {
    action_label
  } else {
    legacy_app_connector_action_label(provider_id, action_id)
  }
  let mention : Map[String, Json] = Map([])
  mention.set("token", j_str(canonical_token))
  mention.set("appId", j_str(provider_id))
  mention.set("appName", j_str(provider_name))
  mention.set("status", j_str(provider_status))
  if action_id.length() > 0 {
    mention.set("actionId", j_str(action_id))
  }
  if effective_label.length() > 0 {
    mention.set("actionLabel", j_str(effective_label))
  }
  let out : Map[String, Json] = Map([])
  out.set("body", j_str(shielded_body))
  out.set("mention", j_obj(mention))
  j_obj(out).stringify()
}
