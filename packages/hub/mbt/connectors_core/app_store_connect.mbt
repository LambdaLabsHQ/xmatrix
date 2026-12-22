///|
/// Pure App Store Connect API validation, JSON:API parsing, relationship
/// snapshot verification, cursor codec, error formatting, and webhook sync
/// planning for `packages/hub/src/connectors/app-store-connect-api.ts`.

///|
const ASC_TOKEN_SECONDS : Int = 600

///|
const ASC_MAX_CURSOR_BYTES : Int = 1024

///|
const ASC_MAX_PROBLEM : Int = 900

///|
fn is_asc_key_id(s : String) -> Bool {
  let len = s.length()
  if len < 8 || len > 20 {
    return false
  }
  for i = 0; i < len; i = i + 1 {
    let c = cu_at(s, i)
    if !((c >= 0x41 && c <= 0x5A) || is_ascii_digit(c)) {
      return false
    }
  }
  true
}

///|
fn is_asc_issuer_id(s : String) -> Bool {
  if s.length() != 36 {
    return false
  }
  for i = 0; i < 36; i = i + 1 {
    let c = cu_at(s, i)
    if !(is_hex_any(c) || c == 0x2D) {
      return false
    }
  }
  true
}

///|
fn is_asc_rel_type(s : String) -> Bool {
  let len = s.length()
  if len < 1 || len > 100 || !is_ascii_alpha(cu_at(s, 0)) {
    return false
  }
  for i = 1; i < len; i = i + 1 {
    if !is_ascii_alnum(cu_at(s, i)) {
      return false
    }
  }
  true
}

///|
fn is_asc_rel_id(s : String) -> Bool {
  let len = s.length()
  if len < 1 || len > 200 || !is_ascii_alnum(cu_at(s, 0)) {
    return false
  }
  for i = 1; i < len; i = i + 1 {
    let c = cu_at(s, i)
    if !(is_ascii_alnum(c) ||
      c == 0x2E ||
      c == 0x5F ||
      c == 0x7E ||
      c == 0x2D) {
      return false
    }
  }
  true
}

///|
fn is_asc_cursor_token(s : String) -> Bool {
  let len = s.length()
  if len < 1 || len > 1400 {
    return false
  }
  for i = 0; i < len; i = i + 1 {
    let c = cu_at(s, i)
    if !(is_ascii_alnum(c) || c == 0x5F || c == 0x2D) {
      return false
    }
  }
  true
}

///|
fn asc_resource_from_json(v : Json) -> Map[String, Json]? {
  match v {
    Object(row) => {
      let id = match row.get("id") {
        Some(String(s)) if s.length() > 0 => s
        _ => return None
      }
      let typ = match row.get("type") {
        Some(String(s)) => s
        _ => return None
      }
      let attrs = j_obj(row, "attributes")
      let rels = j_obj(row, "relationships")
      Some(
        Map([
          ("id", Json::string(id)),
          ("type", Json::string(typ)),
          ("attributes", Json::object(attrs)),
          ("relationships", Json::object(rels)),
        ]),
      )
    }
    _ => None
  }
}

///|
pub fn asc_validate_credentials(
  key_id_raw : String,
  issuer_id_raw : String,
  has_private_key : Bool,
) -> PlanResult {
  let key_id = trim_str(key_id_raw)
  let issuer_id = trim_str(issuer_id_raw)
  if !is_asc_key_id(key_id) ||
    !has_private_key ||
    (issuer_id.length() > 0 && !is_asc_issuer_id(issuer_id)) {
    return plan_err(
      401,
      "Save the App Store Connect API key first: Key ID, the .p8 private key, and the Issuer ID for a team key",
      code="remedy",
    )
  }
  plan_ok_obj(
    Map([("keyId", Json::string(key_id)), ("issuerId", Json::string(issuer_id))]),
  )
}

///|
pub fn asc_build_jwt_unsigned(
  key_id : String,
  issuer_id : String,
  now_seconds : Int,
) -> String {
  let header = Json::object(
    Map([
      ("alg", Json::string("ES256")),
      ("kid", Json::string(key_id)),
      ("typ", Json::string("JWT")),
    ]),
  ).stringify()
  let claims : Map[String, Json] = Map([])
  if issuer_id.length() > 0 {
    claims.set("iss", Json::string(issuer_id))
  } else {
    claims.set("sub", Json::string("user"))
  }
  claims.set("iat", Json::number((now_seconds - 30).to_double()))
  claims.set("exp", Json::number((now_seconds + ASC_TOKEN_SECONDS).to_double()))
  claims.set("aud", Json::string("appstoreconnect-v1"))
  base64url_encode_utf8(header) +
  "." +
  base64url_encode_utf8(Json::object(claims).stringify())
}

///|
pub fn asc_parse_resource(raw_json : String) -> String {
  match parse_json(raw_json) {
    Some(v) =>
      match asc_resource_from_json(v) {
        Some(res) => Json::object(res).stringify()
        None => ""
      }
    None => ""
  }
}

///|
pub fn asc_related_id(row_json : String, name : String) -> String {
  let row = match parse_json_obj(row_json) {
    Some(v) => v
    None => return ""
  }
  let rels = j_obj(row, "relationships")
  let rel = j_obj(rels, name)
  let data = j_obj(rel, "data")
  j_text(data, "id")
}

///|
pub fn asc_related_ids(row_json : String, name : String) -> FixedArray[String] {
  let out : Array[String] = []
  match parse_json_obj(row_json) {
    Some(row) => {
      let rels = j_obj(row, "relationships")
      let rel = j_obj(rels, name)
      for item in j_arr(rel, "data") {
        match item {
          Object(obj) => {
            let id = j_text(obj, "id")
            if id.length() > 0 {
              out.push(id)
            }
          }
          _ => ()
        }
      }
    }
    None => ()
  }
  str_array_to_fixed(out)
}

///|
pub fn asc_validate_relationship_snapshot(raw_json : String) -> PlanResult {
  let incomplete_msg = "Apple did not return a complete, unambiguous relationship snapshot; inspect the full relationship before planning a write"
  let rel = match parse_json_obj(raw_json) {
    Some(v) => v
    None => return plan_err(502, incomplete_msg)
  }
  match rel.get("links") {
    None | Some(Object(_)) => ()
    _ => return plan_err(502, incomplete_msg)
  }
  match rel.get("meta") {
    None => ()
    Some(Object(meta_obj)) =>
      match meta_obj.get("paging") {
        None | Some(Object(_)) => ()
        _ => return plan_err(502, incomplete_msg)
      }
    _ => return plan_err(502, incomplete_msg)
  }
  let data = match rel.get("data") {
    Some(v) => v
    None => return plan_err(502, incomplete_msg)
  }
  let links_obj = j_obj(rel, "links")
  match links_obj.get("next") {
    None | Some(Null) => ()
    _ => return plan_err(502, incomplete_msg)
  }
  let rows : Array[Json] = match data {
    Null => []
    Array(arr) => arr
    other => [other]
  }
  let paging_obj = j_obj(j_obj(rel, "meta"), "paging")
  match paging_obj.get("total") {
    None => ()
    Some(Number(n, ..)) => {
      let ni = n.to_int()
      if ni.to_double() != n || ni != rows.length() {
        return plan_err(502, incomplete_msg)
      }
    }
    _ => return plan_err(502, incomplete_msg)
  }
  let seen : Map[String, Bool] = Map([])
  for item in rows {
    let row = match item {
      Object(o) => o
      _ => return plan_err(502, incomplete_msg)
    }
    let typ = match row.get("type") {
      Some(String(s)) if is_asc_rel_type(s) => s
      _ => return plan_err(502, incomplete_msg)
    }
    let id = match row.get("id") {
      Some(String(s)) if is_asc_rel_id(s) => s
      _ => return plan_err(502, incomplete_msg)
    }
    let key = typ + ":" + id
    if seen.contains(key) {
      return plan_err(502, incomplete_msg)
    }
    seen.set(key, true)
  }
  plan_ok(data.stringify())
}

///|
pub fn asc_format_problem(payload_json : String, quiet : Bool) -> String {
  let payload = match parse_json_obj(payload_json) {
    Some(v) => v
    None => return ""
  }
  let errors = j_arr(payload, "errors")
  if quiet {
    let codes : Array[String] = []
    for err in errors {
      match err {
        Object(eobj) => {
          let code = j_text(eobj, "code")
          if code.length() > 0 {
            codes.push(code)
            if codes.length() >= 3 {
              break
            }
          }
        }
        _ => ()
      }
    }
    return join_strings(codes, "; ")
  }
  let seen : Map[String, Bool] = Map([])
  let lines : Array[String] = []
  let add_line = fn(s : String) {
    if s.length() > 0 && !seen.contains(s) {
      seen.set(s, true)
      lines.push(s)
    }
  }
  for err in errors {
    match err {
      Object(eobj) => {
        let primary = {
          let d = j_text(eobj, "detail")
          if d.length() > 0 {
            d
          } else {
            let t = j_text(eobj, "title")
            if t.length() > 0 { t } else { j_text(eobj, "code") }
          }
        }
        add_line(primary)
        let assoc = j_obj(j_obj(eobj, "meta"), "associatedErrors")
        for _, val in assoc {
          match val {
            Array(list) =>
              for rel in list {
                match rel {
                  Object(robj) => {
                    let rd = j_text(robj, "detail")
                    let rline = if rd.length() > 0 {
                      rd
                    } else {
                      j_text(robj, "title")
                    }
                    add_line(rline)
                  }
                  _ => ()
                }
              }
            _ => ()
          }
        }
      }
      _ => ()
    }
  }
  if lines.length() == 0 {
    ""
  } else {
    one_line(join_strings(lines, "; "), ASC_MAX_PROBLEM)
  }
}

///|
pub fn asc_encode_cursor(search : String) -> String {
  if search.length() == 0 || search.length() > ASC_MAX_CURSOR_BYTES {
    ""
  } else {
    base64url_encode_utf8(search)
  }
}

///|
pub fn asc_decode_cursor(cursor : String) -> PlanResult {
  if !is_asc_cursor_token(cursor) {
    return plan_err(400, "Invalid App Store Connect pagination cursor")
  }
  let bytes = match base64url_decode_bytes(cursor) {
    Some(b) => b
    None => return plan_err(400, "Invalid App Store Connect pagination cursor")
  }
  let decoded = utf8_bytes_to_string(bytes)
  if !str_starts_with_at(decoded, "?", 0) ||
    decoded.length() > ASC_MAX_CURSOR_BYTES ||
    has_cr_lf(decoded) ||
    str_contains(decoded, "#") {
    return plan_err(400, "Invalid App Store Connect pagination cursor")
  }
  plan_ok(decoded)
}

///|
pub fn asc_format_error_message(
  status : Int,
  problem : String,
  fallback : String,
  is_report : Bool,
) -> String {
  if is_report {
    let hint = if status == 403 {
      " (reports need an API key with the Sales, Finance or Admin role)"
    } else {
      ""
    }
    let detail = if problem.length() > 0 { ": " + problem } else { "" }
    "App Store Connect returned " + status.to_string() + detail + hint
  } else {
    let hint = if status == 401 {
      " (check the Issuer ID, Key ID and private key, and that the key is still active)"
    } else if status == 403 {
      " (the API key's role does not allow this)"
    } else {
      ""
    }
    if problem.length() > 0 {
      "App Store Connect returned " + status.to_string() + ": " + problem + hint
    } else {
      fallback + hint
    }
  }
}

///|
pub fn asc_freeze_app_input(
  app_json : String,
  input_json : String,
  extra_preview_json : String,
) -> String {
  let app = match parse_json_obj(app_json) {
    Some(v) => v
    None => Map([])
  }
  let input = match parse_json_obj(input_json) {
    Some(v) => v
    None => Map([])
  }
  let extra = match parse_json_obj(extra_preview_json) {
    Some(v) => v
    None => Map([])
  }
  let attrs = j_obj(app, "attributes")
  let input_app = j_str(input, "app")
  let raw_bundle = j_text(attrs, "bundleId")
  let bundle_id = if raw_bundle.length() > 0 { raw_bundle } else { input_app }
  let raw_name = one_line(j_text(attrs, "name"), 120)
  let app_name = if raw_name.length() > 0 { raw_name } else { input_app }
  let app_id = j_str(app, "id")
  let preview : Map[String, Json] = Map([
    ("app", Json::string(app_name + " (" + bundle_id + ")")),
    ("appleAppId", Json::string(app_id)),
  ])
  for k, v in extra {
    preview.set(k, v)
  }
  let out : Map[String, Json] = Map([])
  for k, v in input {
    out.set(k, v)
  }
  out.set("frozenAppId", Json::string(app_id))
  out.set("frozenBundleId", Json::string(bundle_id))
  out.set("preview", Json::string(Json::object(preview).stringify()))
  Json::object(out).stringify()
}

///|
pub fn asc_plan_webhook_sync(input_json : String) -> PlanResult {
  let m = match parse_json_obj(input_json) {
    Some(v) => v
    None => return plan_err(400, "Invalid webhook sync input")
  }
  let space_id = j_str(m, "spaceId")
  let subscribed = j_bool(m, "subscribed")
  let app_id = j_str(m, "appId")
  let bundle_id = to_ascii_lower(j_str(m, "bundleId"))
  let ingress_url = j_str(m, "ingressUrl")
  let webhook_secret = j_str(m, "webhookSecret")
  let target_name = "xMatrix · " + space_id
  let matching_ids : Array[String] = []
  for item in j_arr(m, "hooks") {
    match item {
      Object(hook) => {
        let attrs = j_obj(hook, "attributes")
        if j_text(attrs, "name") == target_name {
          let id = j_str(hook, "id")
          if id.length() > 0 {
            matching_ids.push(id)
          }
        }
      }
      _ => ()
    }
  }
  if !subscribed {
    return plan_ok_obj(
      Map([
        ("deleteIds", json_str_array(matching_ids)),
        ("action", Json::string("none")),
      ]),
    )
  }
  if webhook_secret.length() == 0 {
    return plan_err(
      409,
      "The connection has no webhook secret; save its credentials again",
    )
  }
  let sep = if str_contains(ingress_url, "?") { "&" } else { "?" }
  let mut is_numeric_app_id = app_id.length() >= 1 && app_id.length() <= 20
  if is_numeric_app_id {
    for i = 0; i < app_id.length(); i = i + 1 {
      if !is_ascii_digit(cu_at(app_id, i)) {
        is_numeric_app_id = false
        break
      }
    }
  }
  let url = ingress_url +
    sep +
    "app=" +
    url_encode_component(bundle_id) +
    (if is_numeric_app_id { "&id=" + app_id } else { "" })
  let events = json_str_array([
    "APP_STORE_VERSION_APP_VERSION_STATE_UPDATED",
    "BUILD_UPLOAD_STATE_UPDATED",
    "BUILD_BETA_DETAIL_EXTERNAL_BUILD_STATE_UPDATED",
    "BETA_FEEDBACK_SCREENSHOT_SUBMISSION_CREATED",
    "BETA_FEEDBACK_CRASH_SUBMISSION_CREATED",
  ])
  let attributes = Json::object(
    Map([
      ("enabled", Json::boolean(true)),
      ("eventTypes", events),
      ("name", Json::string(target_name)),
      ("secret", Json::string(webhook_secret)),
      ("url", Json::string(url)),
    ]),
  )
  let delete_ids : Array[String] = []
  for i = 1; i < matching_ids.length(); i = i + 1 {
    delete_ids.push(matching_ids[i])
  }
  let out : Map[String, Json] = Map([
    ("deleteIds", json_str_array(delete_ids)),
    ("attributes", attributes),
  ])
  if matching_ids.length() > 0 {
    out.set("action", Json::string("patch"))
    out.set("currentId", Json::string(matching_ids[0]))
  } else {
    out.set("action", Json::string("post"))
  }
  plan_ok_obj(out)
}

///|
pub fn asc_validate_url_parts(
  expected_origin : String,
  actual_origin : String,
  pathname : String,
  has_userinfo_or_hash : Bool,
  require_version : Bool,
  page_label : String,
) -> PlanResult {
  if actual_origin != expected_origin || has_userinfo_or_hash {
    return plan_err(
      502,
      "App Store Connect returned a " + page_label + " outside its API",
    )
  }
  if require_version {
    let ok_ver = pathname.length() >= 4 &&
      str_starts_with_at(pathname, "/v", 0) &&
      cu_at(pathname, 2) >= 0x31 &&
      cu_at(pathname, 2) <= 0x39 &&
      cu_at(pathname, 3) == 0x2F
    if !ok_ver {
      return plan_err(
        502,
        "App Store Connect returned a " + page_label + " outside its API",
      )
    }
  }
  plan_ok("{}")
}

///|
pub fn asc_process_page_response(
  response_json : String,
  max_page_size : Int,
  page_label : String,
) -> PlanResult {
  let resp = parse_json_obj(response_json).unwrap_or(Map([]))
  let data = match resp.get("data") {
    Some(Array(a)) if max_page_size <= 0 || a.length() <= max_page_size => a
    _ => return plan_err(502, "App Store Connect did not return a list")
  }
  let rows : Array[Json] = []
  for raw in data {
    match asc_resource_from_json(raw) {
      Some(r) => rows.push(Json::object(r))
      None => ()
    }
  }
  let included : Array[Json] = []
  for raw in j_arr(resp, "included") {
    match asc_resource_from_json(raw) {
      Some(r) => included.push(Json::object(r))
      None => ()
    }
  }
  let links = j_obj(resp, "links")
  let next_link = match links.get("next") {
    None | Some(Null) => ""
    Some(String(s)) => trim_str(s)
    _ =>
      return plan_err(
        502,
        "App Store Connect returned an invalid " + page_label + " link",
      )
  }
  plan_ok_obj(
    Map([
      ("rows", Json::array(rows)),
      ("included", Json::array(included)),
      ("nextLink", Json::string(next_link)),
    ]),
  )
}
