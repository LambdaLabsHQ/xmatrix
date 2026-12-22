///|
/// Effect-as-Data planners for `index-routes-auth-space.ts`.

///|
fn is_valid_simple_email(email : String) -> Bool {
  let len = email.length()
  if len == 0 {
    return false
  }
  let mut at_pos = -1
  let mut dot_after_at = -1
  for i = 0; i < len; i = i + 1 {
    let c = cu_at(email, i)
    if is_js_ws(c) {
      return false
    }
    if c == 0x40 {
      if at_pos >= 0 {
        return false
      }
      at_pos = i
    } else if c == 0x2E && at_pos >= 0 {
      dot_after_at = i
    }
  }
  at_pos > 0 && dot_after_at > at_pos + 1 && dot_after_at < len - 1
}

///|
fn is_github_reason_code(s : String) -> Bool {
  let len = s.length()
  if len < 8 || len > 87 || !starts_with_str(s, "github_") {
    return false
  }
  for i = 7; i < len; i = i + 1 {
    let c = cu_at(s, i)
    let ok = (c >= 0x61 && c <= 0x7A) || (c >= 0x30 && c <= 0x39) || c == 0x5F
    if !ok {
      return false
    }
  }
  true
}

///|
fn is_github_transient_api_reason(s : String) -> Bool {
  if s == "github_api_429" {
    return true
  }
  if s.length() == 14 && starts_with_str(s, "github_api_5") {
    let d1 = cu_at(s, 12)
    let d2 = cu_at(s, 13)
    return d1 >= 0x30 && d1 <= 0x39 && d2 >= 0x30 && d2 <= 0x39
  }
  false
}

///|
#export_name("buildRootHealthPayload")
pub fn build_root_health_payload(
  version_id_raw : String,
  tag_raw : String,
  hub_url : String,
  relay_url : String,
) -> String {
  let version_id = trim_str(version_id_raw)
  let tag = trim_str(tag_raw)
  let deployment : Map[String, Json] = Map([])
  deployment.set(
    "versionId",
    if version_id.length() > 0 { Json::string(version_id) } else { Json::null() },
  )
  deployment.set(
    "revision",
    if is_lower_hex_exact(tag, 40) { Json::string(tag) } else { Json::null() },
  )
  let out : Map[String, Json] = Map([])
  out.set("status", Json::string("ok"))
  out.set("service", Json::string("xmatrix-hub"))
  out.set("version", Json::string("0.6.0"))
  out.set("deployment", Json::object(deployment))
  out.set("hubUrl", Json::string(hub_url))
  out.set("relayUrl", Json::string(relay_url))
  Json::object(out).stringify()
}

///|
#export_name("buildCliLoginRedirectUrl")
pub fn build_cli_login_redirect_url(
  app_origin : String,
  redirect_uri : String,
  state : String,
  hub_url : String,
) -> String {
  let base = if ends_with_str(app_origin, "/") {
    sub_str(app_origin, 0, app_origin.length() - 1)
  } else {
    app_origin
  }
  base +
  "/login?cli_callback=" +
  url_encode_component(redirect_uri) +
  "&cli_state=" +
  url_encode_component(state) +
  "&cli_hub=" +
  url_encode_component(hub_url)
}

///|
#export_name("validateLoginEmailRequest")
pub fn validate_login_email_request(body_json : String) -> RoutePlan {
  let email = match parse_json_obj(body_json) {
    Some(obj) => j_get_trimmed(obj, "email")
    None => ""
  }
  if !is_valid_simple_email(email) {
    return plan_err(400, "A valid email is required")
  }
  let out : Map[String, Json] = Map([])
  out.set("email", Json::string(email))
  plan_ok_obj(out)
}

///|
#export_name("classifyBetterAuthRouteError")
pub fn classify_better_auth_route_error(
  kind : String,
  status : Int,
  message : String,
  is_email_config_err : Bool,
  is_transient : Bool,
  email_config_code : String,
  user_mismatch_msg : String,
) -> String {
  let out : Map[String, Json] = Map([])
  let body : Map[String, Json] = Map([])
  if kind == "login_code_send" {
    if is_email_config_err {
      out.set("status", j_num_int(503))
      out.set("outcome", Json::string(email_config_code))
      body.set(
        "error",
        Json::string("Email delivery is not configured for login codes."),
      )
      body.set("code", Json::string(email_config_code))
    } else {
      out.set("status", j_num_int(status))
      out.set(
        "outcome",
        Json::string(if is_transient { "temporarily_unavailable" } else { "failed" }),
      )
      body.set(
        "error",
        Json::string(
          if status >= 500 {
            "Email delivery is temporarily unavailable."
          } else {
            "Failed to send login code"
          },
        ),
      )
    }
  } else if kind == "exchange_session" {
    if message == user_mismatch_msg {
      out.set("status", j_num_int(409))
      out.set("outcome", Json::string("session_exchange_user_mismatch"))
      body.set("error", Json::string(message))
    } else {
      out.set("status", j_num_int(500))
      out.set("outcome", Json::string("session_create_failed"))
      body.set("error", Json::string("Failed to exchange session"))
    }
  } else if kind == "otp_verify" {
    out.set("status", j_num_int(status))
    out.set(
      "outcome",
      Json::string(if is_transient { "temporarily_unavailable" } else { "invalid_code" }),
    )
    body.set(
      "error",
      Json::string(
        if is_transient {
          "Authentication service is temporarily unavailable."
        } else if message.length() > 0 {
          message
        } else {
          "Invalid verification code"
        },
      ),
    )
  } else {
    out.set("status", j_num_int(status))
    out.set(
      "outcome",
      Json::string(if is_transient { "temporarily_unavailable" } else { "invalid_refresh" }),
    )
    body.set(
      "error",
      Json::string(
        if is_transient {
          "Authentication service is temporarily unavailable."
        } else if message.length() > 0 {
          message
        } else {
          "Failed to refresh session"
        },
      ),
    )
    if is_transient {
      body.set("retryable", Json::boolean(true))
    }
  }
  out.set("body", Json::object(body))
  Json::object(out).stringify()
}

///|
#export_name("formatRequestLocation")
pub fn format_request_location(city : String, country : String) -> String {
  if city.length() > 0 && country.length() > 0 {
    city + ", " + country
  } else if city.length() > 0 {
    city
  } else {
    country
  }
}

///|
#export_name("validateLaunchPreviewRequest")
pub fn validate_launch_preview_request(body_json : String) -> RoutePlan {
  let raw = match parse_json_obj(body_json) {
    Some(o) => o
    None => return plan_err(400, "Invalid launch preview request")
  }
  if has_disallowed_key(raw, ["body", "channelId", "askToStart", "tags"]) {
    return plan_err(400, "Invalid launch preview request")
  }
  let body_text = match j_get_str(raw, "body") {
    Some(s) => s
    None => return plan_err(400, "body must be a non-empty string up to 16000 characters")
  }
  if trim_str(body_text).length() == 0 || body_text.length() > 16000 {
    return plan_err(400, "body must be a non-empty string up to 16000 characters")
  }
  let out : Map[String, Json] = Map([])
  out.set("body", Json::string(body_text))
  if j_has(raw, "channelId") {
    match j_get_str(raw, "channelId") {
      Some(cid) => {
        let trimmed = trim_str(cid)
        if trimmed.length() == 0 || cid.length() > 300 || has_control_char(cid) {
          return plan_err(400, "channelId must be a valid channel id")
        }
        out.set("channelId", Json::string(trimmed))
      }
      None => return plan_err(400, "channelId must be a valid channel id")
    }
  }
  if j_has(raw, "askToStart") {
    match j_get_bool(raw, "askToStart") {
      Some(v) => if v { out.set("askToStart", Json::boolean(true)) }
      None => return plan_err(400, "askToStart must be a boolean")
    }
  }
  plan_ok_obj(out)
}

///|
#export_name("validateMachineDaemonCredRequest")
pub fn validate_machine_daemon_cred_request(
  body_json : String,
  owner_id : String,
  host_id : String,
  host_name : String,
  hostname : String,
) -> RoutePlan {
  let raw = match parse_json_obj(body_json) {
    Some(o) => o
    None => return plan_err(400, "machineId is required and must be a bounded identifier")
  }
  let machine_id = j_get_trimmed(raw, "machineId")
  if machine_id.length() == 0 || machine_id.length() > 160 || has_control_char(machine_id) {
    return plan_err(400, "machineId is required and must be a bounded identifier")
  }
  let enroll_key = "enroll:" +
    owner_id +
    ":" +
    machine_id +
    ":" +
    host_id +
    ":" +
    host_name +
    ":" +
    hostname
  let out : Map[String, Json] = Map([])
  out.set("machineId", Json::string(machine_id))
  out.set("enrollKey", Json::string(enroll_key))
  plan_ok_obj(out)
}

///|
#export_name("normalizeEnrolledDaemonJson")
pub fn normalize_enrolled_daemon_json(daemon_json : String) -> RoutePlan {
  let obj = match parse_json_obj(daemon_json) {
    Some(o) => o
    None => return plan_err(500, "Authority returned an invalid enrolled Machine Daemon")
  }
  let out : Map[String, Json] = Map([])
  for entry in obj {
    let (k, v) = entry
    out.set(k, v)
  }
  match j_get_str(obj, "connectedAt") {
    Some(s) => out.set("connectedAt", Json::string(s))
    None => out.set("connectedAt", Json::string(""))
  }
  plan_ok_obj(out)
}

///|
#export_name("validateMachineDaemonMigrationFence")
pub fn validate_machine_daemon_migration_fence(body_json : String) -> RoutePlan {
  let raw = match parse_json_obj(body_json) {
    Some(o) => o
    None => return plan_err(400, "Bridge migration request is invalid")
  }
  let bounded = fn(key : String, max : Int) -> String {
    match j_get_str(raw, key) {
      Some(s) => {
        let t = trim_str(s)
        if t.length() > 0 && s.length() <= max { t } else { "" }
      }
      None => ""
    }
  }
  let machine_id = bounded("machineId", 160)
  let sha = bounded("artifactSha256", 64)
  let tx_id = bounded("transactionId", 200)
  let tx_nonce = bounded("transactionNonce", 512)
  let fence = j_get_bool(raw, "fence") == Some(true)
  if machine_id.length() == 0 ||
    !is_lower_hex_exact(sha, 64) ||
    tx_id.length() == 0 ||
    tx_nonce.length() < 32 {
    return plan_err(400, "Bridge migration request is invalid")
  }
  let payload : Map[String, Json] = Map([])
  payload.set("artifactSha256", Json::string(sha))
  payload.set("transactionId", Json::string(tx_id))
  payload.set("transactionNonce", Json::string(tx_nonce))
  if fence {
    match j_get_safe_int(raw, "sourceConnectionEpoch") {
      Some(ep) =>
        if ep < 1L {
          return plan_err(400, "Bridge migration request is invalid")
        } else {
          payload.set("sourceConnectionEpoch", j_num_i64(ep))
        }
      None => return plan_err(400, "Bridge migration request is invalid")
    }
  }
  let out : Map[String, Json] = Map([])
  out.set("machineId", Json::string(machine_id))
  out.set(
    "action",
    Json::string(if fence { "migration_fence" } else { "migration_preflight" }),
  )
  out.set(
    "commandSuffix",
    Json::string(
      (if fence { "migration-fence:" } else { "migration-preflight:" }) + tx_id,
    ),
  )
  out.set("payload", Json::object(payload))
  plan_ok_obj(out)
}

///|
#export_name("parseMachineDaemonRepoBody")
pub fn parse_machine_daemon_repo_body(body_json : String) -> String {
  let obj = parse_json_obj(body_json).unwrap_or(Map([]))
  let out : Map[String, Json] = Map([])
  out.set("channelId", Json::string(j_get_trimmed(obj, "channelId")))
  out.set("repository", Json::string(j_get_trimmed(obj, "repository")))
  out.set("runId", Json::string(j_get_trimmed(obj, "runId")))
  out.set("executionKey", Json::string(j_get_trimmed(obj, "executionKey")))
  out.set(
    "deferCheckoutRecord",
    Json::boolean(j_get_bool(obj, "deferCheckoutRecord") == Some(true)),
  )
  Json::object(out).stringify()
}

///|
#export_name("planGithubRepoTokenRequest")
pub fn plan_github_repo_token_request(
  channel_id : String,
  has_target : Bool,
  run_id : String,
  execution_key : String,
  legacy_enabled : Bool,
) -> RoutePlan {
  if channel_id.length() == 0 {
    return plan_err(400, "channelId is required")
  }
  if !has_target {
    return plan_err(400, "repository must be owner/repo")
  }
  if run_id.length() > 0 || execution_key.length() > 0 {
    if run_id.length() == 0 || execution_key.length() == 0 {
      return plan_err(400, "runId and executionKey are required together")
    }
    return plan_ok("{\"mode\":\"run_bound\"}")
  }
  if !legacy_enabled {
    return plan_err(403, "github_repository_token_requires_run")
  }
  plan_ok("{\"mode\":\"legacy\"}")
}

///|
#export_name("classifyGithubMintError")
pub fn classify_github_mint_error(reason : String) -> RoutePlan {
  let valid_code = is_github_reason_code(reason)
  if !valid_code || is_github_transient_api_reason(reason) {
    return plan_err(
      503,
      if valid_code { reason } else { "github_repository_token_failed" },
    )
  }
  let out : Map[String, Json] = Map([])
  out.set("reason", Json::string(reason))
  plan_ok_obj(out)
}

///|
#export_name("validateRunCheckoutRequest")
pub fn validate_run_checkout_request(
  channel_id : String,
  run_id : String,
  execution_key : String,
  repository : String,
) -> RoutePlan {
  if channel_id.length() == 0 ||
    run_id.length() == 0 ||
    execution_key.length() == 0 ||
    repository.length() == 0 ||
    repository.length() > 300 ||
    has_control_char(repository) {
    return plan_err(
      400,
      "channelId, runId, executionKey, and repository are required",
    )
  }
  plan_ok("{}")
}

///|
#export_name("checkRunCheckoutBinding")
pub fn check_run_checkout_binding(
  run_json : String,
  channel_id : String,
  execution_key : String,
  machine_id : String,
) -> RoutePlan {
  let run = match parse_json_obj(run_json) {
    Some(o) => o
    None => return plan_err(403, "run_checkout_forbidden")
  }
  let status = j_get_str(run, "status").unwrap_or("")
  let meta = j_get_obj(run, "metadata").unwrap_or(Map([]))
  if j_get_str(run, "channelId") != Some(channel_id) ||
    (status != "starting" && status != "running") ||
    j_get_str(meta, "executionKey") != Some(execution_key) ||
    j_get_str(meta, "machineId") != Some(machine_id) {
    return plan_err(403, "run_checkout_forbidden")
  }
  plan_ok("{}")
}

///|
#export_name("planDaemonControlPoll")
pub fn plan_daemon_control_poll(
  wait_ms_raw : String,
  wait_mode_raw : String,
  reply_recovery_raw : String,
) -> String {
  let types : Array[String] = ["spawn", "stop", "cleanup", "request_resolve"]
  if reply_recovery_raw == "1" {
    types.push("recover_reply")
  }
  let parsed_wait = match parse_int_prefix(wait_ms_raw) {
    Some(n) => if n <= 0 { 25000 } else if n > 25000 { 25000 } else { n }
    None => 25000
  }
  let out : Map[String, Json] = Map([])
  out.set("commandTypes", j_str_arr(types))
  out.set("boundedWaitMs", j_num_int(parsed_wait))
  out.set("shouldWait", Json::boolean(wait_mode_raw == "signal_v1"))
  Json::object(out).stringify()
}

///|
#export_name("validateDaemonLeaseRenew")
pub fn validate_daemon_lease_renew(body_json : String) -> RoutePlan {
  let body = parse_json_obj(body_json).unwrap_or(Map([]))
  let request_id = j_get_trimmed(body, "requestId")
  if request_id.length() == 0 {
    return plan_err(400, "requestId is required")
  }
  let launch_id = j_get_trimmed(body, "launchId")
  let channel_id = j_get_trimmed(body, "channelId")
  if (launch_id.length() > 0 && channel_id.length() == 0) ||
    (channel_id.length() > 0 && launch_id.length() == 0) {
    return plan_err(400, "launchId and channelId must be supplied together")
  }
  let out : Map[String, Json] = Map([])
  out.set("requestId", Json::string(request_id))
  out.set("launchId", Json::string(launch_id))
  out.set("channelId", Json::string(channel_id))
  plan_ok_obj(out)
}

///|
#export_name("planDaemonControlResultPost")
pub fn plan_daemon_control_result_post(
  body_json : String,
  completed_json : String,
  is_spawn_route : Bool,
) -> String {
  let body = parse_json_obj(body_json).unwrap_or(Map([]))
  let completed = parse_json_obj(completed_json).unwrap_or(Map([]))
  let completed_ch = j_get_str(completed, "runLifecycleChannelId").unwrap_or("")
  let body_ch = j_get_str(body, "channelId").unwrap_or("")
  let run_id = j_get_str(body, "runId").unwrap_or("")
  let event_type = if is_spawn_route {
    "machine_spawn_result"
  } else {
    j_get_str(body, "type").unwrap_or("")
  }
  let out : Map[String, Json] = Map([])
  let mut dispatch_kind = "none"
  let mut dispatch_channel = ""
  let mut wake_channel = ""
  let wake_reasons : Array[String] = []
  let mut wake_best_effort = false

  if is_spawn_route {
    let ch = if completed_ch.length() > 0 { completed_ch } else { body_ch }
    if ch.length() > 0 && run_id.length() > 0 {
      dispatch_kind = "spawn"
      dispatch_channel = ch
    }
  } else {
    let mut spawn_replica_ch = ""
    if completed_ch.length() > 0 && run_id.length() > 0 && event_type == "machine_spawn_result" {
      spawn_replica_ch = completed_ch
    }
    out.set("spawnReplicaChannelId", Json::string(spawn_replica_ch))
    if j_get_bool(completed, "runTerminalReportRecorded") == Some(true) {
      if completed_ch.length() > 0 {
        wake_channel = completed_ch
        wake_reasons.push("runTerminal")
        wake_reasons.push("reborn")
      }
    } else if completed_ch.length() > 0 &&
      run_id.length() > 0 &&
      (event_type == "machine_run_exited" || event_type == "machine_stop_result") {
      dispatch_kind = "terminal"
      dispatch_channel = completed_ch
      if event_type == "machine_stop_result" {
        wake_channel = completed_ch
        if j_get_str(completed, "runLifecycleStopPurpose") == Some("reborn-predecessor") {
          wake_reasons.push("reborn")
        } else {
          wake_reasons.push("registrationStop")
          wake_best_effort = true
        }
      }
    }
  }

  out.set("dispatchKind", Json::string(dispatch_kind))
  out.set("dispatchChannelId", Json::string(dispatch_channel))
  out.set("eventType", Json::string(event_type))
  out.set("wakeChannelId", Json::string(wake_channel))
  out.set("wakeReasons", j_str_arr(wake_reasons))
  out.set("wakeBestEffort", Json::boolean(wake_best_effort))
  Json::object(out).stringify()
}
