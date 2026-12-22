///|
let google_auth_scope_prefix : String = "https://www.googleapis.com/auth/"

///|
let max_unexpected_scope_hints : Int = 4

///|
fn is_valid_oauth_provider(s : String) -> Bool {
  let len = s.length()
  if len < 1 || len > 40 {
    return false
  }
  for i = 0; i < len; i = i + 1 {
    let c = cu_at(s, i)
    let ok = (c >= 97 && c <= 122) ||
      (c >= 48 && c <= 57) ||
      c == 95 ||
      c == 45
    if !ok {
      return false
    }
  }
  true
}

///|
fn is_valid_scope_suffix(s : String) -> Bool {
  let len = s.length()
  if len < 1 || len > 64 {
    return false
  }
  for i = 0; i < len; i = i + 1 {
    let c = cu_at(s, i)
    let ok = (c >= 97 && c <= 122) ||
      (c >= 48 && c <= 57) ||
      c == 46 ||
      c == 95 ||
      c == 45
    if !ok {
      return false
    }
  }
  true
}

///|
fn is_valid_safe_scope_hint(s : String) -> Bool {
  s == "openid" ||
  s == "email" ||
  s == "profile" ||
  s == "unrecognized" ||
  is_valid_scope_suffix(s)
}

///|
fn safe_google_scope_hint(scope : String) -> String {
  if scope == "openid" || scope == "email" || scope == "profile" {
    return scope
  }
  if starts_with_at(scope, 0, google_auth_scope_prefix) {
    let suffix = sub_str(scope, google_auth_scope_prefix.length(), scope.length())
    if is_valid_scope_suffix(suffix) {
      return suffix
    }
  }
  "unrecognized"
}

///|
fn bounded_oauth_count(value : Int) -> Int {
  if value < 0 {
    0
  } else if value > 50 {
    50
  } else {
    value
  }
}

///|
fn split_ws_nonempty(s : String) -> Array[String] {
  let out : Array[String] = []
  let len = s.length()
  let mut i = 0
  while i < len {
    while i < len && is_js_space(cu_at(s, i)) {
      i = i + 1
    }
    let start = i
    while i < len && !is_js_space(cu_at(s, i)) {
      i = i + 1
    }
    if i > start {
      out.push(sub_str(s, start, i))
    }
  }
  out
}

///|
fn js_to_number_opt(val : Json?) -> Double? {
  match val {
    None => None
    Some(Null) => Some(0.0)
    Some(False) => Some(0.0)
    Some(True) => Some(1.0)
    Some(Number(n, ..)) => if is_finite_double(n) { Some(n) } else { None }
    Some(String(s)) => {
      let t = js_trim(s)
      if t.length() == 0 {
        return Some(0.0)
      }
      let parsed : Result[Json, _] = try Ok(@json.parse(t)) catch {
        _ => Err(())
      }
      match parsed {
        Ok(Number(n, ..)) => if is_finite_double(n) { Some(n) } else { None }
        _ => None
      }
    }
    Some(_) => None
  }
}

///|
fn is_valid_grant_reason(s : String) -> Bool {
  match s {
    "invalid_expires_in"
    | "invalid_token_type"
    | "missing_refresh_token"
    | "missing_scope"
    | "missing_required_scope"
    | "duplicate_scope"
    | "unexpected_scope" => true
    _ => false
  }
}

///|
#export_name("diagnoseGoogleGrantValidationJson")
pub fn diagnose_google_grant_validation_json(
  provider_id : String,
  initial : Bool,
  primary_scope : String,
  payload_sentinel_json : String,
  allowed_scopes_json : String,
  required_scopes_json : String,
) -> String {
  let payload = match unwrap_sentinel_envelope(payload_sentinel_json) {
    Some(v) => j_obj(v).unwrap_or(Map([]))
    None => Map([])
  }
  let allowed_set : Map[String, Bool] = Map([])
  match parse_json_opt(allowed_scopes_json) {
    Some(Array(arr)) =>
      for item in arr {
        if item is String(s) {
          allowed_set[s] = true
        }
      }
    _ => ()
  }
  let required_list : Array[String] = []
  match parse_json_opt(required_scopes_json) {
    Some(Array(arr)) =>
      for item in arr {
        if item is String(s) {
          required_list.push(s)
        }
      }
    _ => ()
  }

  let expires_state = match js_to_number_opt(payload.get("expires_in")) {
    None => "invalid"
    Some(n) =>
      if n <= 0.0 {
        "non_positive"
      } else if n > 86400.0 {
        "too_long"
      } else {
        "valid"
      }
  }

  let token_type_state = match j_get_str(payload, "token_type") {
    Some(s) =>
      if s.length() == 0 {
        "missing"
      } else if ascii_lower(s) == "bearer" {
        "bearer"
      } else {
        "other"
      }
    None => "missing"
  }

  let refresh_state = match j_get_str(payload, "refresh_token") {
    Some(s) => if s.length() > 0 { "present" } else { "missing" }
    None => "missing"
  }

  let scope_val = payload.get("scope")
  let scope_defined = match scope_val {
    None => false
    Some(v) => !is_sentinel_undefined(v)
  }
  let scope_is_string = match scope_val {
    Some(String(_)) => true
    _ => false
  }
  let raw_scopes = match scope_val {
    Some(String(s)) => split_ws_nonempty(s)
    _ => []
  }

  let check_scopes = initial || scope_defined
  let raw_scope_set : Map[String, Bool] = Map([])
  let mut has_duplicates = false
  let unexpected_raw : Array[String] = []
  for sc in raw_scopes {
    if raw_scope_set.contains(sc) {
      has_duplicates = true
    } else {
      raw_scope_set[sc] = true
    }
    if check_scopes && !allowed_set.contains(sc) {
      unexpected_raw.push(sc)
    }
  }
  if !check_scopes {
    has_duplicates = false
  }

  let enforce_all_required = initial || provider_id != "googlesearchconsole"
  let req_set : Map[String, Bool] = Map([])
  let req_order : Array[String] = []
  req_set[primary_scope] = true
  req_order.push(primary_scope)
  if enforce_all_required {
    for r in required_list {
      if !req_set.contains(r) {
        req_set[r] = true
        req_order.push(r)
      }
    }
  }
  let mut missing_required_count = 0
  if check_scopes {
    for r in req_order {
      if !raw_scope_set.contains(r) {
        missing_required_count = missing_required_count + 1
      }
    }
  }

  let reasons : Array[String] = []
  if expires_state != "valid" {
    reasons.push("invalid_expires_in")
  }
  if token_type_state != "bearer" {
    reasons.push("invalid_token_type")
  }
  if initial && refresh_state != "present" {
    reasons.push("missing_refresh_token")
  }
  if check_scopes {
    if !scope_is_string || raw_scopes.length() == 0 {
      reasons.push("missing_scope")
    } else if missing_required_count > 0 {
      reasons.push("missing_required_scope")
    }
    if has_duplicates {
      reasons.push("duplicate_scope")
    }
    if unexpected_raw.length() > 0 {
      reasons.push("unexpected_scope")
    }
  }
  if reasons.length() == 0 {
    return ""
  }

  let hint_seen : Map[String, Bool] = Map([])
  let unexpected_scopes : Array[Json] = []
  for sc in unexpected_raw {
    if unexpected_scopes.length() >= max_unexpected_scope_hints {
      break
    }
    let hint = safe_google_scope_hint(sc)
    if !hint_seen.contains(hint) {
      hint_seen[hint] = true
      unexpected_scopes.push(Json::string(hint))
    }
  }

  let granular = initial &&
    reasons.length() == 1 &&
    reasons[0] == "missing_required_scope" &&
    raw_scopes.length() > 0 &&
    unexpected_raw.length() == 0 &&
    !has_duplicates &&
    refresh_state == "present" &&
    token_type_state == "bearer" &&
    expires_state == "valid"

  let reasons_json : Array[Json] = []
  for r in reasons {
    reasons_json.push(Json::string(r))
  }

  let out : Map[String, Json] = Map([])
  out["providerId"] = Json::string(
    if is_valid_oauth_provider(provider_id) { provider_id } else { "unknown" },
  )
  out["phase"] = Json::string(if initial { "initial" } else { "refresh" })
  out["reasons"] = Json::array(reasons_json)
  out["tokenType"] = Json::string(token_type_state)
  out["expiresIn"] = Json::string(expires_state)
  out["refreshToken"] = Json::string(refresh_state)
  out["grantedScopeCount"] = Json::number(
    bounded_oauth_count(raw_scopes.length()).to_double(),
  )
  out["missingRequiredCount"] = Json::number(
    bounded_oauth_count(missing_required_count).to_double(),
  )
  out["unexpectedScopeCount"] = Json::number(
    bounded_oauth_count(unexpected_raw.length()).to_double(),
  )
  out["unexpectedScopes"] = Json::array(unexpected_scopes)
  out["granularConsentIncomplete"] = Json::boolean(granular)
  Json::object(out).stringify()
}

///|
#export_name("buildOAuthDiagnosticPayloadJson")
pub fn build_oauth_diagnostic_payload_json(
  provider_id : String,
  has_diagnostic : Bool,
  diagnostic_json : String,
) -> String {
  let safe_provider = if is_valid_oauth_provider(provider_id) {
    provider_id
  } else {
    "unknown"
  }
  let payload : Map[String, Json] = Map([])
  payload["provider"] = Json::string(safe_provider)
  if !has_diagnostic {
    return Json::object(payload).stringify()
  }
  match parse_json_opt(diagnostic_json) {
    Some(Object(dm)) => {
      match dm.get("phase") {
        Some(v) => payload["phase"] = v
        None => ()
      }
      match dm.get("reasons") {
        Some(v) => payload["reasons"] = v
        None => ()
      }
      match dm.get("tokenType") {
        Some(v) => payload["tokenType"] = v
        None => ()
      }
      match dm.get("expiresIn") {
        Some(v) => payload["expiresIn"] = v
        None => ()
      }
      match dm.get("refreshToken") {
        Some(v) => payload["refreshToken"] = v
        None => ()
      }
      match dm.get("grantedScopeCount") {
        Some(v) => payload["grantedScopes"] = v
        None => ()
      }
      match dm.get("missingRequiredCount") {
        Some(v) => payload["missingRequired"] = v
        None => ()
      }
      match dm.get("unexpectedScopeCount") {
        Some(v) => payload["unexpectedCount"] = v
        None => ()
      }
      match j_get_arr(dm, "unexpectedScopes") {
        Some(arr) =>
          if arr.length() > 0 {
            payload["unexpectedScopes"] = Json::array(arr)
          }
        None => ()
      }
    }
    _ => ()
  }
  Json::object(payload).stringify()
}

///|
fn valid_bounded_oauth_count_json(val : Json?) -> Int? {
  match val {
    Some(Number(n, ..)) =>
      if is_safe_int_double(n) && n >= 0.0 && n <= 50.0 {
        Some(n.to_int())
      } else {
        None
      }
    _ => None
  }
}

///|
fn extract_oauth_failure_metadata_from_raw(raw : String) -> Array[String] {
  if raw.length() == 0 || raw.length() > 2048 {
    return []
  }
  let data = match parse_json_opt(raw) {
    Some(Object(m)) => m
    _ => return []
  }
  let provider = match j_get_str(data, "provider") {
    Some(p) => if is_valid_oauth_provider(p) { p } else { return [] }
    None => return []
  }
  let fields : Array[String] = ["provider=" + provider]
  let has_phase = match data.get("phase") {
    None => false
    Some(v) => !is_sentinel_undefined(v)
  }
  let has_reasons = match data.get("reasons") {
    None => false
    Some(v) => !is_sentinel_undefined(v)
  }
  if has_phase || has_reasons {
    let phase = match j_get_str(data, "phase") {
      Some("initial") => "initial"
      Some("refresh") => "refresh"
      _ => return []
    }
    let reasons_arr = match j_get_arr(data, "reasons") {
      Some(a) =>
        if a.length() == 0 || a.length() > 7 {
          return []
        } else {
          a
        }
      None => return []
    }
    let reasons_strs : Array[String] = []
    for item in reasons_arr {
      match item {
        String(r) =>
          if is_valid_grant_reason(r) {
            reasons_strs.push(r)
          } else {
            return []
          }
        _ => return []
      }
    }
    let token_type = match j_get_str(data, "tokenType") {
      Some("bearer") => "bearer"
      Some("other") => "other"
      Some("missing") => "missing"
      _ => return []
    }
    let expires_in = match j_get_str(data, "expiresIn") {
      Some("valid") => "valid"
      Some("non_positive") => "non_positive"
      Some("too_long") => "too_long"
      Some("invalid") => "invalid"
      _ => return []
    }
    let refresh_token = match j_get_str(data, "refreshToken") {
      Some("present") => "present"
      Some("missing") => "missing"
      _ => return []
    }
    let granted = match valid_bounded_oauth_count_json(data.get("grantedScopes")) {
      Some(n) => n
      None => return []
    }
    let missing_req = match
      valid_bounded_oauth_count_json(data.get("missingRequired")) {
      Some(n) => n
      None => return []
    }
    let unexpected = match
      valid_bounded_oauth_count_json(data.get("unexpectedCount")) {
      Some(n) => n
      None => return []
    }
    fields.push("phase=" + phase)
    fields.push("reasons=" + join_strings(reasons_strs, ","))
    fields.push("token_type=" + token_type)
    fields.push("expires_in=" + expires_in)
    fields.push("refresh_token=" + refresh_token)
    fields.push("granted_scopes=" + granted.to_string())
    fields.push("missing_required=" + missing_req.to_string())
    fields.push("unexpected=" + unexpected.to_string())

    match data.get("unexpectedScopes") {
      None => ()
      Some(v) =>
        if !is_sentinel_undefined(v) {
          match v {
            Array(arr) => {
              if arr.length() == 0 || arr.length() > max_unexpected_scope_hints {
                return []
              }
              let hints : Array[String] = []
              for item in arr {
                match item {
                  String(h) =>
                    if is_valid_safe_scope_hint(h) {
                      hints.push(h)
                    } else {
                      return []
                    }
                  _ => return []
                }
              }
              fields.push("unexpected_scopes=" + join_strings(hints, ","))
            }
            _ => return []
          }
        }
    }
  }
  ["Connector OAuth callback failure: " + join_strings(fields, " \u{00b7} ")]
}

///|
#export_name("connectorOAuthFailureMetadataJson")
pub fn connector_oauth_failure_metadata_json(
  extra_sentinel_json : String,
) -> String {
  let extra = match unwrap_sentinel_envelope(extra_sentinel_json) {
    Some(v) => j_obj(v).unwrap_or(Map([]))
    None => Map([])
  }
  let lines = match j_get_str(extra, "connector_oauth_failure") {
    Some(raw) => extract_oauth_failure_metadata_from_raw(raw)
    None => []
  }
  let out : Array[Json] = []
  for l in lines {
    out.push(Json::string(l))
  }
  Json::array(out).stringify()
}
