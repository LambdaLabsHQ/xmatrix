///|
/// Effect-as-Data pure state transitions, validation & pruning for `device-auth.ts`.

///|
const DEVICE_AUTH_TTL_MS : Double = 600000.0

///|
const DEVICE_AUTH_POLL_INTERVAL_SECONDS : Int = 5

///|
const SETUP_INTENT_TTL_MS : Double = 1800000.0

///|
const HOSTNAME_MAX : Int = 120

///|
const DECLINED_NOTICE_MS : Double = 120000.0

///|
const ATTEMPT_WINDOW_MS_DEFAULT : Double = 60000.0

///|
const MAX_ATTEMPT_WINDOW_MS_LIMIT : Double = 86400000.0

///|
const USER_CODE_ALPHABET : String = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"

///|
pub(all) struct DeviceAuthRoutePlan {
  action : String
  status : Int
  error : String
  rateScope : String
  rateLimit : Int
  rateError : String
  rateMetricRouteGroup : String
}

///|
#export_name("planDeviceAuthRouteMbt")
pub fn plan_device_auth_route(
  http_method : String,
  pathname : String,
) -> DeviceAuthRoutePlan {
  if http_method != "POST" {
    return {
      action: "error",
      status: 405,
      error: "Method not allowed",
      rateScope: "",
      rateLimit: 0,
      rateError: "",
      rateMetricRouteGroup: "",
    }
  }
  if pathname == "/internal/device-auth/start" {
    {
      action: "device_start",
      status: 200,
      error: "",
      rateScope: "start",
      rateLimit: 20,
      rateError: "Too many device login requests",
      rateMetricRouteGroup: "device_start",
    }
  } else if pathname == "/internal/setup-intent/create" {
    {
      action: "intent_create",
      status: 200,
      error: "",
      rateScope: "setup-intent",
      rateLimit: 20,
      rateError: "Too many setup requests",
      rateMetricRouteGroup: "",
    }
  } else if pathname == "/internal/setup-intent/read" {
    {
      action: "intent_read",
      status: 200,
      error: "",
      rateScope: "",
      rateLimit: 0,
      rateError: "",
      rateMetricRouteGroup: "",
    }
  } else if pathname == "/internal/setup-intent/approve" {
    {
      action: "intent_approve",
      status: 200,
      error: "",
      rateScope: "",
      rateLimit: 0,
      rateError: "",
      rateMetricRouteGroup: "",
    }
  } else if pathname == "/internal/setup-intent/decline" {
    {
      action: "intent_decline",
      status: 200,
      error: "",
      rateScope: "",
      rateLimit: 0,
      rateError: "",
      rateMetricRouteGroup: "",
    }
  } else if pathname == "/internal/setup-intent/machine" {
    {
      action: "intent_machine",
      status: 200,
      error: "",
      rateScope: "",
      rateLimit: 0,
      rateError: "",
      rateMetricRouteGroup: "",
    }
  } else if pathname == "/internal/device-auth/approve" {
    {
      action: "device_approve",
      status: 200,
      error: "",
      rateScope: "",
      rateLimit: 0,
      rateError: "",
      rateMetricRouteGroup: "",
    }
  } else if pathname == "/internal/device-auth/describe" {
    {
      action: "device_describe",
      status: 200,
      error: "",
      rateScope: "",
      rateLimit: 0,
      rateError: "",
      rateMetricRouteGroup: "",
    }
  } else if pathname == "/internal/device-auth/decline" {
    {
      action: "device_decline",
      status: 200,
      error: "",
      rateScope: "",
      rateLimit: 0,
      rateError: "",
      rateMetricRouteGroup: "",
    }
  } else if pathname == "/internal/device-auth/token" {
    {
      action: "device_token",
      status: 200,
      error: "",
      rateScope: "",
      rateLimit: 0,
      rateError: "",
      rateMetricRouteGroup: "",
    }
  } else if pathname == "/internal/attempts/admit" {
    {
      action: "attempts_admit",
      status: 200,
      error: "",
      rateScope: "",
      rateLimit: 0,
      rateError: "",
      rateMetricRouteGroup: "",
    }
  } else if pathname == "/internal/app-sign-in/start" {
    {
      action: "app_sign_in_start",
      status: 200,
      error: "",
      rateScope: "",
      rateLimit: 0,
      rateError: "",
      rateMetricRouteGroup: "",
    }
  } else if pathname == "/internal/app-sign-in/answer" {
    {
      action: "app_sign_in_answer",
      status: 200,
      error: "",
      rateScope: "",
      rateLimit: 0,
      rateError: "",
      rateMetricRouteGroup: "",
    }
  } else if pathname == "/internal/app-sign-in/authorize" {
    {
      action: "app_sign_in_authorize",
      status: 200,
      error: "",
      rateScope: "",
      rateLimit: 0,
      rateError: "",
      rateMetricRouteGroup: "",
    }
  } else if pathname == "/internal/app-sign-in/redeem" {
    {
      action: "app_sign_in_redeem",
      status: 200,
      error: "",
      rateScope: "app-sign-in",
      rateLimit: 120,
      rateError: "Too many sign-in attempts",
      rateMetricRouteGroup: "",
    }
  } else {
    {
      action: "error",
      status: 404,
      error: "Not found",
      rateScope: "",
      rateLimit: 0,
      rateError: "",
      rateMetricRouteGroup: "",
    }
  }
}

///|
#export_name("normalizeDeviceUserCodeMbt")
pub fn normalize_device_user_code(value : String) -> String {
  let t = trim_str(value)
  let sb = StringBuilder()
  for i = 0; i < t.length(); i = i + 1 {
    let c = cu_at(t, i)
    if (c >= 0x30 && c <= 0x39) || (c >= 0x41 && c <= 0x5A) {
      sb.write_char(Int::unsafe_to_char(c))
    } else if c >= 0x61 && c <= 0x7A {
      sb.write_char(Int::unsafe_to_char(c - 32))
    }
  }
  sb.to_string()
}

///|
#export_name("formatUserCodeFromBytesMbt")
pub fn format_user_code_from_bytes(bytes : FixedArray[Int]) -> String {
  let sb = StringBuilder()
  let n = if bytes.length() < 8 { bytes.length() } else { 8 }
  for i = 0; i < n; i = i + 1 {
    if i == 4 {
      sb.write_char('-')
    }
    let idx = bytes[i] & 31
    sb.write_string(sub_str(USER_CODE_ALPHABET, idx, idx + 1))
  }
  sb.to_string()
}

///|
fn sanitize_bounded_text(value : Json?) -> String {
  match value {
    Some(String(s)) => {
      let sb = StringBuilder()
      for i = 0; i < s.length(); i = i + 1 {
        let c = cu_at(s, i)
        if !((c >= 0x00 && c <= 0x1F) || c == 0x7F) {
          sb.write_string(sub_str(s, i, i + 1))
        }
      }
      sub_str(trim_str(sb.to_string()), 0, HOSTNAME_MAX)
    }
    _ => ""
  }
}

///|
#export_name("planAttemptAdmitJson")
pub fn plan_attempt_admit_json(
  body_json : String,
  default_window_ms : Double,
  max_window_ms : Double,
) -> String {
  let obj = parse_json_obj(body_json).unwrap_or(Map([]))
  let limits = match obj_arr(obj, "limits") {
    Some(a) if a.length() > 0 => a
    _ =>
      return "{\"ok\":false,\"status\":400,\"error\":\"limits must name each counter and its allowance\"}"
  }
  let keys : Array[Json] = []
  for item in limits {
    match item {
      Object(lm) => {
        let key = obj_str_or(lm, "key", "")
        let max_v = match obj_num(lm, "max") {
          Some(n) if is_safe_int_double(n) && n > 0.0 => n
          _ =>
            return "{\"ok\":false,\"status\":400,\"error\":\"limits must name each counter and its allowance\"}"
        }
        ignore(max_v)
        if key.length() == 0 {
          return "{\"ok\":false,\"status\":400,\"error\":\"limits must name each counter and its allowance\"}"
        }
        match obj_get(lm, "windowMs") {
          None | Some(Null) => keys.push(j_str("attempts:\{key}"))
          Some(Number(w, ..)) =>
            if is_safe_int_double(w) && w > 0.0 && w <= max_window_ms {
              if w == default_window_ms {
                keys.push(j_str("attempts:\{key}"))
              } else {
                keys.push(j_str("attempts:\{w.to_int64()}ms:\{key}"))
              }
            } else {
              return "{\"ok\":false,\"status\":400,\"error\":\"limits must name each counter and its allowance\"}"
            }
          _ =>
            return "{\"ok\":false,\"status\":400,\"error\":\"limits must name each counter and its allowance\"}"
        }
      }
      _ =>
        return "{\"ok\":false,\"status\":400,\"error\":\"limits must name each counter and its allowance\"}"
    }
  }
  let out : Map[String, Json] = Map([])
  out.set("ok", j_bool(true))
  out.set("keys", j_arr(keys))
  j_obj(out).stringify()
}

///|
#export_name("attemptWindowOfStorageKeyMbt")
pub fn attempt_window_of_storage_key(
  storage_key : String,
  default_window_ms : Double,
  max_window_ms : Double,
) -> Double {
  if !starts_with(storage_key, "attempts:") {
    return default_window_ms
  }
  let rest = sub_str(storage_key, 9, storage_key.length())
  let colon = index_of_char(rest, 0x3A, 0)
  if colon < 3 || sub_str(rest, colon - 2, colon) != "ms" {
    return default_window_ms
  }
  let digits = sub_str(rest, 0, colon - 2)
  match parse_nonneg_int_str(digits) {
    Some(n) => {
      let d = n.to_double()
      if d < max_window_ms {
        d
      } else {
        max_window_ms
      }
    }
    None => default_window_ms
  }
}

///|
#export_name("planDeviceStartSessionJson")
pub fn plan_device_start_session_json(
  body_json : String,
  client_location : String,
  device_code : String,
  user_code : String,
  created_at_iso : String,
  expires_at_iso : String,
) -> String {
  let obj = parse_json_obj(body_json).unwrap_or(Map([]))
  let session : Map[String, Json] = Map([])
  session.set("deviceCode", j_str(device_code))
  session.set("userCode", j_str(user_code))
  session.set("status", j_str("pending"))
  session.set("createdAt", j_str(created_at_iso))
  session.set("expiresAt", j_str(expires_at_iso))
  session.set("interval", j_int(DEVICE_AUTH_POLL_INTERVAL_SECONDS))
  let hostname = sanitize_bounded_text(obj_get(obj, "hostname"))
  if hostname.length() > 0 {
    session.set("hostname", j_str(hostname))
  }
  let platform = sanitize_bounded_text(obj_get(obj, "platform"))
  if platform.length() > 0 {
    session.set("platform", j_str(platform))
  }
  let requested_from = sanitize_bounded_text(
    if client_location.length() > 0 {
      Some(j_str(client_location))
    } else {
      None
    },
  )
  if requested_from.length() > 0 {
    session.set("requestedFrom", j_str(requested_from))
  }
  let has_setup_intent_field = match obj_get(obj, "setupIntentId") {
    Some(_) => true
    None => false
  }
  let setup_intent_id = obj_str_or(obj, "setupIntentId", "")
  let out : Map[String, Json] = Map([])
  out.set("session", j_obj(session))
  out.set("hasSetupIntentField", j_bool(has_setup_intent_field))
  out.set("setupIntentId", j_str(setup_intent_id))
  out.set("expiresIn", j_int((DEVICE_AUTH_TTL_MS / 1000.0).to_int()))
  out.set("interval", j_int(DEVICE_AUTH_POLL_INTERVAL_SECONDS))
  j_obj(out).stringify()
}

///|
#export_name("buildDeviceDescribeJson")
pub fn build_device_describe_json(session_json : String) -> String {
  let s = parse_json_obj(session_json).unwrap_or(Map([]))
  let out : Map[String, Json] = Map([])
  out.set("createdAt", j_str(obj_str_or(s, "createdAt", "")))
  let h = obj_str_or(s, "hostname", "")
  if h.length() > 0 {
    out.set("hostname", j_str(h))
  }
  let p = obj_str_or(s, "platform", "")
  if p.length() > 0 {
    out.set("platform", j_str(p))
  }
  let r = obj_str_or(s, "requestedFrom", "")
  if r.length() > 0 {
    out.set("requestedFrom", j_str(r))
  }
  j_obj(out).stringify()
}

///|
#export_name("computeDeclinedExpiryMsMbt")
pub fn compute_declined_expiry_ms(
  session_expires_ms : Double,
  now_ms : Double,
) -> Double {
  let cap = now_ms + DECLINED_NOTICE_MS
  if session_expires_ms < cap {
    session_expires_ms
  } else {
    cap
  }
}

///|
#export_name("isValidHexIdMbt")
pub fn is_valid_hex_id(value : String, exact_len : Int) -> Bool {
  is_lower_hex_exact(value, exact_len)
}

///|
#export_name("stripSetupIntentDeviceCodeJson")
pub fn strip_setup_intent_device_code_json(intent_json : String) -> String {
  let obj = parse_json_obj(intent_json).unwrap_or(Map([]))
  let out = clone_map(obj)
  out.remove("deviceCode")
  j_obj(out).stringify()
}

///|
#export_name("buildSetupIntentReadJson")
pub fn build_setup_intent_read_json(
  intent_json : String,
  has_active_terminal : Bool,
  terminal_json : String,
) -> String {
  let intent = parse_json_obj(intent_json).unwrap_or(Map([]))
  let pub_intent = clone_map(intent)
  pub_intent.remove("deviceCode")
  let out : Map[String, Json] = Map([])
  out.set("intent", j_obj(pub_intent))
  if has_active_terminal {
    let t = parse_json_obj(terminal_json).unwrap_or(Map([]))
    let term : Map[String, Json] = Map([])
    term.set("userCode", j_str(obj_str_or(t, "userCode", "")))
    let h = obj_str_or(t, "hostname", "")
    if h.length() > 0 {
      term.set("hostname", j_str(h))
    }
    let p = obj_str_or(t, "platform", "")
    if p.length() > 0 {
      term.set("platform", j_str(p))
    }
    term.set("approved", j_bool(obj_str_or(t, "status", "") == "approved"))
    let signed_in = match obj_get(t, "issuedSession") {
      Some(Object(_)) => true
      _ => false
    }
    term.set("signedIn", j_bool(signed_in))
    out.set("terminal", j_obj(term))
  }
  j_obj(out).stringify()
}

///|
#export_name("planSetupIntentCreateJson")
pub fn plan_setup_intent_create_json(
  body_json : String,
  intent_id : String,
  created_at_iso : String,
  expires_at_iso : String,
) -> String {
  let obj = parse_json_obj(body_json).unwrap_or(Map([]))
  let owner = obj_str_or(obj, "ownerUserId", "")
  let space = obj_str_or(obj, "spaceId", "")
  if owner.length() == 0 || space.length() == 0 {
    return "{\"ok\":false,\"status\":400,\"error\":\"ownerUserId and spaceId are required\"}"
  }
  let intent : Map[String, Json] = Map([])
  intent.set("intentId", j_str(intent_id))
  intent.set("ownerUserId", j_str(owner))
  intent.set("spaceId", j_str(space))
  intent.set("createdAt", j_str(created_at_iso))
  intent.set("expiresAt", j_str(expires_at_iso))
  let out : Map[String, Json] = Map([])
  out.set("ok", j_bool(true))
  out.set("intent", j_obj(intent))
  out.set("ttlMs", j_num(SETUP_INTENT_TTL_MS))
  j_obj(out).stringify()
}

///|
#export_name("planAppSignInStartJson")
pub fn plan_app_sign_in_start_json(
  body_json : String,
  flow_id : String,
  created_at_iso : String,
  expires_at_iso : String,
) -> String {
  let obj = parse_json_obj(body_json).unwrap_or(Map([]))
  match (obj_str(obj, "challenge"), obj_str(obj, "redirectUri"), obj_str(obj, "state")) {
    (Some(challenge), Some(redirect_uri), Some(state)) => {
      let flow : Map[String, Json] = Map([])
      flow.set("flowId", j_str(flow_id))
      flow.set("challenge", j_str(challenge))
      flow.set("redirectUri", j_str(redirect_uri))
      flow.set("state", j_str(state))
      flow.set("createdAt", j_str(created_at_iso))
      flow.set("expiresAt", j_str(expires_at_iso))
      let out : Map[String, Json] = Map([])
      out.set("ok", j_bool(true))
      out.set("flow", j_obj(flow))
      j_obj(out).stringify()
    }
    _ =>
      "{\"ok\":false,\"status\":400,\"error\":\"challenge, redirectUri and state are required\"}"
  }
}

///|
#export_name("planPruneDeviceAuthKeysJson")
pub fn plan_prune_device_auth_keys_json(input_json : String) -> String {
  let input = match parse_json_obj(input_json) {
    Some(m) => m
    None => return "{\"expiredKeys\":[]}"
  }
  let now_ms = obj_num(input, "nowMs").unwrap_or(0.0)
  let default_win = obj_num(input, "defaultWindowMs").unwrap_or(
    ATTEMPT_WINDOW_MS_DEFAULT,
  )
  let max_win = obj_num(input, "maxWindowMs").unwrap_or(
    MAX_ATTEMPT_WINDOW_MS_LIMIT,
  )
  let expired : Array[Json] = []

  match obj_arr(input, "expirableEntries") {
    Some(entries) =>
      for e in entries {
        match e {
          Object(em) =>
            if obj_num(em, "expiresAtMs").unwrap_or(0.0) <= now_ms {
              expired.push(j_str(obj_str_or(em, "key", "")))
              let extra = obj_str_or(em, "extraKey", "")
              if extra.length() > 0 {
                expired.push(j_str(extra))
              }
            }
          _ => ()
        }
      }
    None => ()
  }

  let attempts = obj_arr(input, "attemptEntries").unwrap_or([])
  let mut next_cursor = ""
  if attempts.length() == 128 {
    match attempts[127] {
      Object(last) => next_cursor = obj_str_or(last, "key", "")
      _ => ()
    }
  }
  for a in attempts {
    match a {
      Object(am) => {
        let key = obj_str_or(am, "key", "")
        let last_ts = obj_num(am, "lastAttemptMs").unwrap_or(0.0)
        let win = attempt_window_of_storage_key(key, default_win, max_win)
        if last_ts <= now_ms - win {
          expired.push(j_str(key))
        }
      }
      _ => ()
    }
  }

  match obj_arr(input, "legacyKeys") {
    Some(lks) =>
      for lk in lks {
        match lk {
          String(k) => expired.push(j_str(k))
          _ => ()
        }
      }
    None => ()
  }

  let out : Map[String, Json] = Map([])
  out.set("expiredKeys", j_arr(expired))
  out.set("hasNextCursor", j_bool(next_cursor.length() > 0))
  out.set("nextCursor", j_str(next_cursor))
  j_obj(out).stringify()
}

///|
#export_name("planDeviceApproveGateResponseJson")
pub fn plan_device_approve_gate_response_json(
  stage : String,
  gate_status : Int,
  has_declined : Bool,
) -> String {
  let out : Map[String, Json] = Map([])
  if stage == "pre" {
    if gate_status == 410 {
      out.set("blocked", j_bool(true))
      out.set("status", j_int(410))
      out.set("outcome", j_str(if has_declined { "declined" } else { "expired" }))
      out.set(
        "error",
        j_str(
          if has_declined {
            "This sign-in request was declined"
          } else {
            "Device login request expired"
          },
        ),
      )
      return j_obj(out).stringify()
    }
    if gate_status == 403 {
      out.set("blocked", j_bool(true))
      out.set("status", j_int(403))
      out.set("outcome", j_str("code_mismatch"))
      out.set("error", j_str("Device login verification code mismatch"))
      return j_obj(out).stringify()
    }
  } else {
    if gate_status == 404 {
      out.set("blocked", j_bool(true))
      out.set("status", j_int(404))
      out.set("outcome", j_str("setup_intent_owner_mismatch"))
      out.set("error", j_str("Setup request not found"))
      return j_obj(out).stringify()
    }
    if gate_status == 409 {
      out.set("blocked", j_bool(true))
      out.set("status", j_int(409))
      out.set("outcome", j_str("already_approved_other_user"))
      out.set(
        "error",
        j_str("This device login request has already been approved by another account"),
      )
      return j_obj(out).stringify()
    }
  }
  "{\"blocked\":false}"
}

///|
#export_name("planSetupIntentAttachErrorJson")
pub fn plan_setup_intent_attach_error_json(attach_status : Int) -> String {
  if attach_status == 404 {
    "{\"blocked\":true,\"status\":404,\"outcome\":\"unknown_setup_intent\",\"code\":\"setup_intent_expired\",\"error\":\"This setup command has expired. Copy a fresh one from xMatrix.\"}"
  } else if attach_status == 409 {
    "{\"blocked\":true,\"status\":409,\"outcome\":\"setup_intent_busy\",\"code\":\"setup_intent_busy\",\"error\":\"Another terminal is already waiting for approval with this command.\"}"
  } else {
    "{\"blocked\":false}"
  }
}

///|
#export_name("planWaitingRequestErrorJson")
pub fn plan_waiting_request_error_json(wait_status : Int) -> String {
  if wait_status == 404 {
    "{\"blocked\":true,\"status\":404,\"code\":\"unknown_device_code\",\"error\":\"Unknown device code\"}"
  } else if wait_status == 409 {
    "{\"blocked\":true,\"status\":409,\"code\":\"device_login_approved\",\"error\":\"This sign-in request was already approved\"}"
  } else {
    "{\"blocked\":false}"
  }
}

///|
#export_name("planAppSignInAuthorizeJson")
pub fn plan_app_sign_in_authorize_json(
  challenge_valid : Bool,
  state_valid : Bool,
  challenge : String,
  state : String,
  user_json : String,
  session_label_in : String,
  extension_label : String,
  app_label : String,
  callback_uri : String,
  flow_id : String,
  code : String,
  created_at_iso : String,
  expires_at_iso : String,
) -> String {
  let user = parse_json_obj(user_json)
  let valid_user = match user {
    Some(u) =>
      obj_str_or(u, "id", "").length() > 0 &&
      obj_str_or(u, "email", "").length() > 0
    None => false
  }
  if !challenge_valid || !state_valid || !valid_user {
    return "{\"ok\":false,\"status\":400,\"error\":\"challenge, state, and user are required\"}"
  }
  let label = if session_label_in == extension_label {
    extension_label
  } else {
    app_label
  }
  let flow : Map[String, Json] = Map([])
  flow.set("flowId", j_str(flow_id))
  flow.set("challenge", j_str(challenge))
  flow.set("redirectUri", j_str(callback_uri))
  flow.set("state", j_str(state))
  flow.set("createdAt", j_str(created_at_iso))
  flow.set("answeredAt", j_str(created_at_iso))
  flow.set("expiresAt", j_str(expires_at_iso))
  flow.set("code", j_str(code))
  flow.set("user", j_obj(user.unwrap()))
  flow.set("sessionLabel", j_str(label))
  let out : Map[String, Json] = Map([])
  out.set("ok", j_bool(true))
  out.set("flow", j_obj(flow))
  j_obj(out).stringify()
}

///|
#export_name("planIntentMachineValidationMbt")
pub fn plan_intent_machine_validation(
  has_machine_id : Bool,
  machine_id : String,
  terminal_approved : Bool,
) -> String {
  if !has_machine_id || machine_id.length() == 0 || machine_id.length() > 200 {
    return "{\"ok\":false,\"status\":400,\"error\":\"machineId is required\"}"
  }
  if !terminal_approved {
    return "{\"ok\":false,\"status\":409,\"error\":\"This setup request has no approved terminal\"}"
  }
  "{\"ok\":true}"
}

///|
#export_name("planDeviceTokenStepJson")
pub fn plan_device_token_step_json(
  has_device_code : Bool,
  rate_limited : Bool,
  has_session : Bool,
  expired : Bool,
  has_declined : Bool,
  session_json : String,
  now_iso : String,
) -> String {
  let out : Map[String, Json] = Map([])
  if !has_device_code {
    out.set("kind", j_str("response"))
    out.set("status", j_int(400))
    out.set("noStore", j_bool(false))
    out.set("metricRoute", j_str("device_token"))
    out.set("metricOutcome", j_str("bad_request"))
    let body : Map[String, Json] = Map([])
    body.set("error", j_str("deviceCode is required"))
    out.set("body", j_obj(body))
    return j_obj(out).stringify()
  }
  if rate_limited {
    out.set("kind", j_str("response"))
    out.set("status", j_int(429))
    out.set("noStore", j_bool(false))
    out.set("metricRoute", j_str("device_token"))
    out.set("metricOutcome", j_str("rate_limited"))
    let body : Map[String, Json] = Map([])
    body.set("error", j_str("Too many device token polls"))
    out.set("body", j_obj(body))
    return j_obj(out).stringify()
  }
  if !has_session {
    out.set("kind", j_str("response"))
    out.set("status", j_int(404))
    out.set("noStore", j_bool(false))
    out.set("metricRoute", j_str("device_token"))
    out.set("metricOutcome", j_str("unknown_code"))
    let body : Map[String, Json] = Map([])
    body.set("error", j_str("Unknown device code"))
    body.set("code", j_str("unknown_device_code"))
    out.set("body", j_obj(body))
    return j_obj(out).stringify()
  }
  if expired {
    out.set("kind", j_str("response"))
    out.set("status", j_int(200))
    out.set("noStore", j_bool(true))
    out.set("deleteSession", j_bool(!has_declined))
    out.set("metricRoute", j_str("device_token_expired"))
    out.set("metricOutcome", j_str(if has_declined { "declined" } else { "expired" }))
    let body : Map[String, Json] = Map([])
    body.set("status", j_str("expired"))
    body.set(
      "error",
      j_str(
        if has_declined {
          "This sign-in was declined in the browser."
        } else {
          "Device login request expired"
        },
      ),
    )
    out.set("body", j_obj(body))
    return j_obj(out).stringify()
  }
  let session = parse_json_obj(session_json).unwrap_or(Map([]))
  let next_session = clone_map(session)
  next_session.set("lastPolledAt", j_str(now_iso))
  let is_approved = obj_str_or(session, "status", "") == "approved" &&
    obj_obj(session, "user") is Some(_)
  if !is_approved {
    out.set("kind", j_str("pending"))
    out.set("nextSession", j_obj(next_session))
    out.set("status", j_int(200))
    out.set("noStore", j_bool(true))
    out.set("metricRoute", j_str("device_token_pending"))
    out.set("metricOutcome", j_str("pending"))
    let body : Map[String, Json] = Map([])
    body.set("status", j_str("pending"))
    body.set("interval", obj_get(session, "interval").unwrap_or(j_int(5)))
    body.set("userCode", obj_get(session, "userCode").unwrap_or(j_str("")))
    body.set("expiresAt", obj_get(session, "expiresAt").unwrap_or(j_str("")))
    out.set("body", j_obj(body))
    return j_obj(out).stringify()
  }
  out.set("kind", j_str("redeem"))
  out.set("nextSession", j_obj(next_session))
  j_obj(out).stringify()
}

///|
#export_name("buildDeviceTokenApprovedJson")
pub fn build_device_token_approved_json(
  issued_session_json : String,
  hub_url : String,
  relay_url : String,
) -> String {
  let s = parse_json_obj(issued_session_json).unwrap_or(Map([]))
  let out : Map[String, Json] = Map([])
  out.set("status", j_str("approved"))
  out.set("token", obj_get(s, "token").unwrap_or(j_str("")))
  match obj_get(s, "refreshToken") {
    Some(v) => out.set("refreshToken", v)
    None => ()
  }
  out.set("authProvider", obj_get(s, "authProvider").unwrap_or(j_str("")))
  out.set("user", obj_get(s, "user").unwrap_or(j_obj(Map([]))))
  out.set("hubUrl", j_str(hub_url))
  out.set("relayUrl", j_str(relay_url))
  j_obj(out).stringify()
}

///|
#export_name("planAppSignInAnswerJson")
pub fn plan_app_sign_in_answer_json(
  has_flow : Bool,
  flow_json : String,
  flow_expires_ms : Double,
  now_ms : Double,
  now_iso : String,
  code_expires_iso : String,
  has_user : Bool,
  user_json : String,
  generated_code : String,
) -> String {
  if !has_flow {
    return "{\"ok\":false,\"status\":404,\"code\":\"app_sign_in_ended\",\"error\":\"This sign-in has ended\"}"
  }
  let flow = parse_json_obj(flow_json).unwrap_or(Map([]))
  if flow_expires_ms <= now_ms || obj_str_or(flow, "answeredAt", "").length() > 0 {
    return "{\"ok\":false,\"status\":404,\"code\":\"app_sign_in_ended\",\"error\":\"This sign-in has ended\"}"
  }
  let answered = clone_map(flow)
  answered.set("answeredAt", j_str(now_iso))
  let resp : Map[String, Json] = Map([])
  resp.set("redirectUri", obj_get(flow, "redirectUri").unwrap_or(j_str("")))
  resp.set("state", obj_get(flow, "state").unwrap_or(j_str("")))
  let mut code_out = ""
  if has_user {
    match parse_json_obj(user_json) {
      Some(u) if obj_str_or(u, "id", "").length() > 0 => {
        code_out = generated_code
        answered.set("code", j_str(generated_code))
        answered.set("user", j_obj(u))
        answered.set("expiresAt", j_str(code_expires_iso))
        resp.set("code", j_str(generated_code))
      }
      _ => ()
    }
  }
  let out : Map[String, Json] = Map([])
  out.set("ok", j_bool(true))
  out.set("answered", j_obj(answered))
  out.set("code", j_str(code_out))
  out.set("response", j_obj(resp))
  j_obj(out).stringify()
}

///|
#export_name("planDeviceStartResponseJson")
pub fn plan_device_start_response_json(
  device_code : String,
  user_code : String,
  verification_uri : String,
  verification_uri_complete : String,
  expires_in : Int,
  interval : Int,
) -> String {
  let out : Map[String, Json] = Map([])
  out.set("deviceCode", j_str(device_code))
  out.set("userCode", j_str(user_code))
  out.set("verificationUri", j_str(verification_uri))
  out.set("verificationUriComplete", j_str(verification_uri_complete))
  out.set("expiresIn", j_int(expires_in))
  out.set("interval", j_int(interval))
  j_obj(out).stringify()
}
