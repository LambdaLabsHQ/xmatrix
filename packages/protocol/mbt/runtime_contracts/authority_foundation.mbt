///|
pub(all) struct UsageLimitResult {
  matched : Bool
  has_resets_at : Bool
  resets_at : String
}

///|
fn meta_trimmed_str(m : Map[String, Json], key : String) -> String? {
  match get_opt_str(m, key) {
    Some(s) => {
      let t = trim_js(s)
      if t.length() > 0 { Some(t) } else { None }
    }
    None => None
  }
}

///|
#export_name("agentAvatarUrlFromMetadataJson")
pub fn agent_avatar_url_from_metadata_json(
  metadata_json : String,
  agent_type : String?,
) -> String? {
  let meta_opt = match unwrap_sentinel_root(metadata_json) {
    Some(j) => as_plain_obj(j)
    None => None
  }
  match meta_opt {
    Some(m) => {
      match meta_trimmed_str(m, "avatarUrl") {
        Some(v) => return Some(v)
        None => ()
      }
      match meta_trimmed_str(m, "avatar_url") {
        Some(v) => return Some(v)
        None => ()
      }
    }
    None => ()
  }
  let candidates : Array[String] = []
  match meta_opt {
    Some(m) => {
      for k in ["presetId", "preset_id", "tool", "backend"] {
        match meta_trimmed_str(m, k) {
          Some(v) => candidates.push(v)
          None => ()
        }
      }
    }
    None => ()
  }
  match agent_type {
    Some(s) => {
      let t = trim_js(s)
      if t.length() > 0 {
        candidates.push(t)
      }
    }
    None => ()
  }
  for candidate in candidates {
    match find_avatar_for_candidate(candidate) {
      Some(url) => return Some(url)
      None => ()
    }
  }
  None
}

///|
#export_name("isLiveAgentStatusJson")
pub fn is_live_agent_status_json(raw_json : String) -> Bool {
  match unwrap_sentinel_root(raw_json) {
    Some(String("online" | "busy" | "idle")) => true
    _ => false
  }
}

///|
#export_name("isAgentStatusJson")
pub fn is_agent_status_json(raw_json : String) -> Bool {
  match unwrap_sentinel_root(raw_json) {
    Some(String("online" | "busy" | "idle" | "offline")) => true
    _ => false
  }
}

///|
#export_name("isAgentInstanceRestJson")
pub fn is_agent_instance_rest_json(raw_json : String) -> Bool {
  match unwrap_sentinel_root(raw_json) {
    Some(String("sleeping" | "interrupted" | "waking" | "wake_failed")) => true
    _ => false
  }
}

///|
#export_name("isAddressableAgentInstanceJson")
pub fn is_addressable_agent_instance_json(raw_json : String) -> Bool {
  match unwrap_sentinel_root(raw_json) {
    Some(j) =>
      match as_plain_obj(j) {
        Some(m) =>
          match m.get("status") {
            Some(String("online" | "busy" | "idle")) => true
            _ =>
              match m.get("rest") {
                Some(String("sleeping" | "interrupted" | "waking")) => true
                _ => false
              }
          }
        None => false
      }
    None => false
  }
}

///|
#export_name("isAgentInstanceOfflineReasonJson")
pub fn is_agent_instance_offline_reason_json(raw_json : String) -> Bool {
  match unwrap_sentinel_root(raw_json) {
    Some(String("machine_offline")) => true
    _ => false
  }
}

///|
#export_name("isChannelResidentInstanceJson")
pub fn is_channel_resident_instance_json(raw_json : String) -> Bool {
  match unwrap_sentinel_root(raw_json) {
    Some(j) =>
      match as_plain_obj(j) {
        Some(m) =>
          match m.get("status") {
            Some(String("online" | "busy" | "idle")) => true
            Some(String("offline")) =>
              match m.get("rest") {
                Some(
                  String("sleeping" | "interrupted" | "waking" | "wake_failed")
                ) => true
                _ =>
                  match m.get("offlineReason") {
                    Some(String("machine_offline")) => true
                    _ => false
                  }
              }
            _ => false
          }
        None => false
      }
    None => false
  }
}

///|
#export_name("isAgentTurnFailureLifecycle")
pub fn is_agent_turn_failure_lifecycle(
  layer : String?,
  status : String?,
  reason : String?,
) -> Bool {
  layer == Some("application") &&
  status == Some("failed") &&
  (
    reason == Some("turn_failed") ||
    reason == Some("usage_limited") ||
    reason == Some("harness_signed_out")
  )
}

///|
#export_name("isAgentUsageLimitLifecycle")
pub fn is_agent_usage_limit_lifecycle(
  layer : String?,
  status : String?,
  reason : String?,
) -> Bool {
  is_agent_turn_failure_lifecycle(layer, status, reason) &&
  reason == Some("usage_limited")
}

///|
fn is_scoped_billing_refusal_lower(lower : String) -> Bool {
  contains_sub(lower, "add a payment method to continue")
}

///|
fn is_account_billing_refusal_lower(lower : String) -> Bool {
  contains_sub(lower, "insufficient balance") ||
  contains_sub(lower, "insufficient credits") ||
  contains_sub(lower, "credit balance is too low") ||
  contains_sub(lower, "余额不足") ||
  is_scoped_billing_refusal_lower(lower)
}

///|
fn has_api_key_is_invalid(lower : String) -> Bool {
  let slen = lower.length()
  let mut pos = find_sub(lower, "api key", 0)
  while pos >= 0 {
    let left_ok = pos == 0 || !is_ascii_word(lower.code_unit_at(pos - 1).to_int())
    let after = pos + 7
    let right_ok = after == slen || !is_ascii_word(lower.code_unit_at(after).to_int())
    if left_ok && right_ok {
      let max_end = if after + 40 < slen { after + 40 } else { slen }
      let mut j = after
      while j <= max_end {
        if j + 10 <= slen && starts_with_at(lower, j, "is invalid") {
          let l2 = j == 0 || !is_ascii_word(lower.code_unit_at(j - 1).to_int())
          let r2 = j + 10 == slen ||
            !is_ascii_word(lower.code_unit_at(j + 10).to_int())
          if l2 && r2 {
            return true
          }
        }
        if j < max_end && lower.code_unit_at(j) == '\n' {
          break
        }
        j = j + 1
      }
    }
    pos = find_sub(lower, "api key", pos + 1)
  }
  false
}

///|
#export_name("isHarnessCredentialRefusalError")
pub fn is_harness_credential_refusal_error(error : String?) -> Bool {
  let lower = match error {
    Some(s) => to_ascii_lower(s)
    None => return false
  }
  contains_sub(lower, "api error: 401") ||
  contains_sub(lower, "oauth session expired") ||
  contains_sub(lower, "oauth token has expired") ||
  contains_sub(lower, "not logged in") ||
  contains_sub(lower, "please run /login") ||
  contains_sub(lower, "run `claude /login`") ||
  contains_sub(lower, "invalid api key") ||
  contains_sub(lower, "missing api key") ||
  contains_sub(lower, "no api key for") ||
  contains_sub(lower, "authentication fails") ||
  contains_sub(lower, "authentication_error") ||
  contains_sub(lower, "authentication required") ||
  contains_sub(lower, "login required") ||
  contains_sub(lower, "401 unauthorized") ||
  has_api_key_is_invalid(lower)
}

///|
#export_name("isAccountBillingRefusalError")
pub fn is_account_billing_refusal_error(error : String?) -> Bool {
  match error {
    Some(s) => is_account_billing_refusal_lower(to_ascii_lower(s))
    None => false
  }
}

///|
#export_name("isScopedBillingRefusalError")
pub fn is_scoped_billing_refusal_error(error : String?) -> Bool {
  match error {
    Some(s) => is_scoped_billing_refusal_lower(to_ascii_lower(s))
    None => false
  }
}

///|
#export_name("agentUsageLimitFromError")
pub fn agent_usage_limit_from_error(error : String?) -> UsageLimitResult {
  let raw = match error {
    Some(s) => s
    None => return { matched: false, has_resets_at: false, resets_at: "" }
  }
  let lower = to_ascii_lower(raw)
  let limited = contains_sub(lower, "usage limit") ||
    contains_sub(lower, "usage_limit") ||
    contains_sub(lower, "usagelimitexceeded") ||
    contains_sub(lower, "hit your limit") ||
    contains_sub(lower, "hit your session limit") ||
    contains_sub(lower, "hit your weekly limit") ||
    contains_sub(lower, "insufficient_quota") ||
    contains_sub(lower, "exceeded your current quota") ||
    contains_sub(lower, "quota exceeded") ||
    contains_sub(lower, "exhausted your daily quota") ||
    contains_sub(lower, "resource_exhausted") ||
    contains_sub(lower, "resource exhausted") ||
    is_account_billing_refusal_lower(lower) ||
    (
      (contains_sub(lower, "limit reached") || contains_sub(lower, "quota reached")) &&
      contains_sub(lower, "reset")
    )
  if !limited {
    return { matched: false, has_resets_at: false, resets_at: "" }
  }
  let marker = "usage limit reached|"
  let idx = find_sub(raw, marker, 0)
  if idx >= 0 {
    let start = idx + marker.length()
    let mut end = start
    let mut secs = 0L
    while end < raw.length() &&
          end - start < 12 &&
          is_ascii_digit(raw.code_unit_at(end).to_int()) {
      secs = secs * 10L + (raw.code_unit_at(end).to_int() - 0x30).to_int64()
      end = end + 1
    }
    if end > start {
      return {
        matched: true,
        has_resets_at: true,
        resets_at: format_unix_seconds_iso(secs),
      }
    }
  }
  { matched: true, has_resets_at: false, resets_at: "" }
}

///|
#export_name("boundAgentTurnFailureDetail")
pub fn bound_agent_turn_failure_detail(detail : String?) -> String {
  let raw = match detail {
    Some(s) => s
    None => return ""
  }
  let buf = StringBuilder()
  let mut in_ws = true
  let mut has_any = false
  let len = raw.length()
  for i = 0; i < len; i = i + 1 {
    let c = raw.code_unit_at(i).to_int()
    if is_js_ws(c) {
      in_ws = true
    } else {
      if in_ws && has_any {
        buf.write_char(' ')
      }
      buf.write_string(slice_str(raw, i, i + 1))
      in_ws = false
      has_any = true
    }
  }
  let compact = buf.to_string()
  if compact.length() == 0 {
    return ""
  }
  codepoint_slice(compact, 600)
}

///|
#export_name("formatAgentTurnFailureNoticeBody")
pub fn format_agent_turn_failure_notice_body(
  agent_name : String,
  safe_detail : String,
  status_lines : FixedArray[String],
) -> String {
  let trimmed_name = trim_js(agent_name)
  let name = if trimmed_name.length() > 0 { trimmed_name } else { "agent" }
  let detail = bound_agent_turn_failure_detail(Some(safe_detail))
  let buf = StringBuilder()
  if detail.length() > 0 {
    buf.write_string("xMatrix could not complete this ")
    buf.write_string(name)
    buf.write_string(" turn: ")
    buf.write_string(detail)
  } else {
    buf.write_string("xMatrix could not complete this ")
    buf.write_string(name)
    buf.write_string(" turn.\nThe harness supplied no error detail.")
  }
  for i = 0; i < status_lines.length(); i = i + 1 {
    buf.write_char('\n')
    buf.write_string(status_lines[i])
  }
  buf.to_string()
}

///|
#export_name("isActiveRunStatusJson")
pub fn is_active_run_status_json(raw_json : String) -> Bool {
  match unwrap_sentinel_root(raw_json) {
    Some(String("starting" | "running" | "stopping")) => true
    _ => false
  }
}

///|
#export_name("isTerminalRunStatusJson")
pub fn is_terminal_run_status_json(raw_json : String) -> Bool {
  match unwrap_sentinel_root(raw_json) {
    Some(String("stopped" | "failed" | "exited" | "completed")) => true
    _ => false
  }
}

///|
#export_name("isRunStatusJson")
pub fn is_run_status_json(raw_json : String) -> Bool {
  match unwrap_sentinel_root(raw_json) {
    Some(
      String(
        "starting" | "running" | "stopping" | "stopped" | "failed" | "exited" | "completed"
      )
    ) => true
    _ => false
  }
}

///|
#export_name("isSpaceSecretAccessJson")
pub fn is_space_secret_access_json(raw_json : String) -> Bool {
  match unwrap_sentinel_root(raw_json) {
    Some(String("auto" | "ask")) => true
    _ => false
  }
}

///|
fn is_secret_env_name(s : String) -> Bool {
  let len = s.length()
  if len == 0 || len > 120 {
    return false
  }
  let c0 = s.code_unit_at(0).to_int()
  if !(is_ascii_alpha(c0) || c0 == 0x5F) {
    return false
  }
  for i = 1; i < len; i = i + 1 {
    if !is_ascii_word(s.code_unit_at(i).to_int()) {
      return false
    }
  }
  true
}

///|
fn bounded_card_text(j : Json?, max_len : Int) -> String? {
  match j {
    Some(String(s)) => {
      if s.length() > max_len {
        return None
      }
      let t = trim_js(s)
      if t.length() > 0 { Some(t) } else { None }
    }
    _ => None
  }
}

///|
#export_name("parseSecretRequestCardJson")
pub fn parse_secret_request_card_json(raw_json : String) -> String? {
  let m = match unwrap_sentinel_root(raw_json) {
    Some(j) =>
      match as_plain_obj(j) {
        Some(obj) => obj
        None => return None
      }
    None => return None
  }
  let secret_ref = match bounded_card_text(m.get("secretRef"), 160) {
    Some(v) => v
    None => return None
  }
  let env_name = bounded_card_text(m.get("envName"), 120)
  match env_name {
    Some(ev) =>
      if !is_secret_env_name(ev) {
        return None
      }
    None => ()
  }
  let run_id = match bounded_card_text(m.get("runId"), 300) {
    Some(v) => v
    None => return None
  }
  let channel_id = match bounded_card_text(m.get("channelId"), 200) {
    Some(v) => v
    None => return None
  }
  let out : Map[String, Json] = Map([])
  out["secretRef"] = Json::string(secret_ref)
  match env_name {
    Some(ev) => out["envName"] = Json::string(ev)
    None => ()
  }
  match bounded_card_text(m.get("description"), 600) {
    Some(v) => out["description"] = Json::string(v)
    None => ()
  }
  match bounded_card_text(m.get("reason"), 600) {
    Some(v) => out["reason"] = Json::string(v)
    None => ()
  }
  match bounded_card_text(m.get("agentName"), 120) {
    Some(v) => out["agentName"] = Json::string(v)
    None => ()
  }
  out["runId"] = Json::string(run_id)
  out["channelId"] = Json::string(channel_id)
  Some(Json::object(out).stringify())
}

///|
#export_name("parseSecretAccessRequestCardJson")
pub fn parse_secret_access_request_card_json(raw_json : String) -> String? {
  let m = match unwrap_sentinel_root(raw_json) {
    Some(j) =>
      match as_plain_obj(j) {
        Some(obj) => obj
        None => return None
      }
    None => return None
  }
  let refs : Array[String] = []
  let seen : Map[String, Bool] = Map([])
  match m.get("secretRefs") {
    Some(Array(items)) => {
      if items.length() == 0 || items.length() > 100 {
        return None
      }
      for item in items {
        match bounded_card_text(Some(item), 160) {
          Some(v) => {
            if seen.contains(v) {
              return None
            }
            seen[v] = true
            refs.push(v)
          }
          None => return None
        }
      }
    }
    _ => return None
  }
  let run_id = match bounded_card_text(m.get("runId"), 300) {
    Some(v) => v
    None => return None
  }
  let channel_id = match bounded_card_text(m.get("channelId"), 200) {
    Some(v) => v
    None => return None
  }
  let refs_json : Array[Json] = []
  for r in refs {
    refs_json.push(Json::string(r))
  }
  let out : Map[String, Json] = Map([])
  out["secretRefs"] = Json::array(refs_json)
  match bounded_card_text(m.get("reason"), 600) {
    Some(v) => out["reason"] = Json::string(v)
    None => ()
  }
  match bounded_card_text(m.get("agentName"), 120) {
    Some(v) => out["agentName"] = Json::string(v)
    None => ()
  }
  out["runId"] = Json::string(run_id)
  out["channelId"] = Json::string(channel_id)
  Some(Json::object(out).stringify())
}

///|
#export_name("mentionCommandCompletionSchemaJson")
pub fn mention_command_completion_schema_json() -> String {
  "{\"id\":\"mention\",\"token\":\"@\",\"label\":\"Mention\",\"next\":{\"delimiter\":\"\",\"source\":\"mention-targets\"}}"
}

///|
#export_name("agentInstanceCommandCompletionSchemaJson")
pub fn agent_instance_command_completion_schema_json() -> String {
  "[{\"id\":\"model\",\"token\":\"/model\",\"label\":\"Switch model\",\"description\":\"Switch this live instance to another reported model.\",\"action\":\"agent-model-switch\",\"next\":{\"delimiter\":\" \",\"source\":\"agent-models\"}},{\"id\":\"effort\",\"token\":\"/effort\",\"label\":\"Switch effort\",\"description\":\"Switch this live instance to another reported reasoning effort.\",\"action\":\"agent-effort-switch\",\"next\":{\"delimiter\":\" \",\"source\":\"agent-efforts\"}},{\"id\":\"goal\",\"token\":\"/goal\",\"label\":\"Goal\",\"description\":\"Type a new goal or choose a goal control command.\",\"action\":\"agent-goal-set\",\"next\":{\"delimiter\":\" \",\"freeform\":true,\"nodes\":[{\"id\":\"replace\",\"token\":\"replace\",\"label\":\"Replace goal\",\"description\":\"Replace the current goal with a new objective.\",\"action\":\"agent-goal-replace\",\"trailingDelimiter\":\" \"},{\"id\":\"resume\",\"token\":\"resume\",\"label\":\"Resume goal\",\"description\":\"Resume the current goal.\",\"action\":\"agent-goal-resume\",\"trailingDelimiter\":\" \"},{\"id\":\"pause\",\"token\":\"pause\",\"label\":\"Pause goal\",\"description\":\"Pause the current goal.\",\"action\":\"agent-goal-pause\",\"trailingDelimiter\":\" \"},{\"id\":\"status\",\"token\":\"status\",\"label\":\"Goal status\",\"description\":\"Show the current goal status.\",\"action\":\"agent-goal-status\",\"trailingDelimiter\":\" \"},{\"id\":\"clear\",\"token\":\"clear\",\"label\":\"Clear goal\",\"description\":\"Clear the current goal.\",\"action\":\"agent-goal-clear\",\"trailingDelimiter\":\" \"}]}}]"
}
