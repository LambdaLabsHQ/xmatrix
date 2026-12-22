///|
pub(all) struct MbtHarnessTooOld {
  program : String
  version : String
  minimumVersion : String
}

///|
let login_detail_max : Int = 300

///|
let login_detail_raw_max : Int = 2048

///|
let login_code_max : Int = 2048

///|
let login_url_max : Int = 2048

///|
let login_user_code_max : Int = 64

///|
let output_tail_max : Int = 4096

///|
fn is_harness_id(s : String) -> Bool {
  is_lower_slug(s, 64, false)
}

///|
fn is_probe_status(s : String) -> Bool {
  s == "ok" ||
  s == "missing" ||
  s == "unsupported" ||
  s == "timeout" ||
  s == "failed" ||
  s == "unrecognized"
}

///|
fn is_auto_update_state(s : String) -> Bool {
  s == "enabled" || s == "disabled" || s == "unknown"
}

///|
fn is_harness_login_state(s : String) -> Bool {
  s == "signed_in" || s == "signed_out" || s == "unknown"
}

///|
fn is_harness_quota_access(s : String) -> Bool {
  s == "granted" || s == "not_granted" || s == "probes_off"
}

///|
fn is_harness_action_str(s : String) -> Bool {
  s == "install" ||
  s == "update" ||
  s == "uninstall" ||
  s == "auto_update_on" ||
  s == "auto_update_off" ||
  s == "refresh" ||
  s == "release" ||
  s == "login_start" ||
  s == "login_start_account" ||
  s == "login_finish" ||
  s == "login_cancel" ||
  s == "logout" ||
  s == "check" ||
  s == "quota_access_on" ||
  s == "quota_access_off" ||
  s == "quota_reset"
}

///|
fn is_harness_login_action_str(s : String) -> Bool {
  s == "login_start" ||
  s == "login_start_account" ||
  s == "login_finish" ||
  s == "login_cancel"
}

///|
#export_name("harnessItemObservedAtCore")
pub fn harness_item_observed_at_core(
  captured_at : String,
  observed_at : String?,
) -> Double {
  let captured = match parse_iso_ms(captured_at) {
    Some(ms) => ms
    None => 0.0 / 0.0
  }
  match observed_at {
    None => captured
    Some(obs_str) =>
      match parse_iso_ms(obs_str) {
        Some(obs) =>
          if !obs.is_nan() && !obs.is_inf() && obs > captured {
            obs
          } else {
            captured
          }
        None => captured
      }
  }
}

///|
fn is_opencode_model_id(s : String) -> Bool {
  let len = s.length()
  if len == 0 || len > 160 {
    return false
  }
  let mut slash_idx = -1
  for i = 0; i < len; i = i + 1 {
    let c = s.code_unit_at(i).to_int()
    if c == 0x2F {
      slash_idx = i
      break
    }
    let ok = is_ascii_lower(c) ||
      is_ascii_upper(c) ||
      is_ascii_digit(c) ||
      c == 0x5F ||
      c == 0x2E ||
      c == 0x2D
    if !ok {
      return false
    }
  }
  if slash_idx <= 0 || slash_idx + 1 >= len {
    return false
  }
  for i = slash_idx + 1; i < len; i = i + 1 {
    let c = s.code_unit_at(i).to_int()
    let ok = is_ascii_lower(c) ||
      is_ascii_upper(c) ||
      is_ascii_digit(c) ||
      c == 0x5F ||
      c == 0x2E ||
      c == 0x2F ||
      c == 0x3A ||
      c == 0x2B ||
      c == 0x2D
    if !ok {
      return false
    }
  }
  true
}

///|
fn parse_opencode_model_ids(v : Json?) -> Array[String]? {
  let arr = match v {
    Some(Array(a)) => a
    _ => return None
  }
  if arr.length() > 4096 {
    return None
  }
  let out : Array[String] = []
  let buf = StringBuilder()
  buf.write_char('[')
  for i = 0; i < arr.length(); i = i + 1 {
    match arr[i] {
      String(s) => {
        if !is_opencode_model_id(s) {
          return None
        }
        if i > 0 {
          buf.write_char(',')
        }
        write_json_string(buf, s)
        out.push(s)
      }
      _ => return None
    }
  }
  buf.write_char(']')
  if buf.to_string().length() > 16384 {
    return None
  }
  Some(out)
}

///|
fn parse_optional_bounded_no_ctrl(
  obj : Map[String, Json],
  key : String,
  max_len : Int,
) -> (Bool, String?) {
  match obj_get(obj, key) {
    None => (true, None)
    Some(String(s)) =>
      if s.length() > 0 && s.length() <= max_len && !has_control_character(s) {
        (true, Some(s))
      } else {
        (false, None)
      }
    _ => (false, None)
  }
}

///|
fn parse_login_detail(
  v : Json?,
  shielded_surrogates : Bool,
) -> (Bool, String?) {
  match v {
    None => (true, None)
    Some(String(s)) => {
      if s.length() > login_detail_raw_max {
        return (false, None)
      }
      let line = collapse_ws_and_trim(
        replace_control_characters(s, " ", false),
      )
      let detail = slice_code_units_safe(
        replace_shielded_surrogates(line, shielded_surrogates),
        login_detail_max,
      )
      if detail.length() > 0 {
        (true, Some(detail))
      } else {
        (true, None)
      }
    }
    _ => (false, None)
  }
}

///|
fn parse_harness_inventory_item_json(
  entry : Json,
  ids : Map[String, Bool],
  shielded_surrogates : Bool,
) -> (String, String)? {
  let item = match as_plain_obj(entry) {
    Some(m) => m
    None => return None
  }
  let id = match obj_get(item, "id") {
    Some(String(s)) =>
      if is_harness_id(s) && !ids.contains(s) { s } else { return None }
    _ => return None
  }
  let installed = match obj_get(item, "installed") {
    Some(True) => true
    Some(False) => false
    _ => return None
  }
  let probe_status = match obj_get(item, "probeStatus") {
    Some(String(s)) => if is_probe_status(s) { s } else { return None }
    _ => return None
  }
  let auto_update = match obj_get(item, "autoUpdate") {
    None => None
    Some(String(s)) => if is_auto_update_state(s) { Some(s) } else { return None }
    _ => return None
  }
  let login = match obj_get(item, "login") {
    None => None
    Some(String(s)) =>
      if is_harness_login_state(s) { Some(s) } else { return None }
    _ => return None
  }
  let quota_access = match obj_get(item, "quotaAccess") {
    None => None
    Some(String(s)) =>
      if is_harness_quota_access(s) { Some(s) } else { return None }
    _ => return None
  }
  let (ok_path, path_val) = parse_optional_bounded_no_ctrl(item, "path", 4096)
  if !ok_path {
    return None
  }
  let (ok_ver, version_val) = parse_optional_bounded_no_ctrl(
    item,
    "version",
    128,
  )
  if !ok_ver {
    return None
  }
  let (ok_latest, latest_ver_val) = parse_optional_bounded_no_ctrl(
    item,
    "latestVersion",
    128,
  )
  if !ok_latest {
    return None
  }
  let (ok_acct, login_acct_val) = parse_optional_bounded_no_ctrl(
    item,
    "loginAccount",
    160,
  )
  if !ok_acct {
    return None
  }
  let (ok_detail, login_detail_val) = parse_login_detail(
    obj_get(item, "loginDetail"),
    shielded_surrogates,
  )
  if !ok_detail {
    return None
  }
  if (!installed && (path_val is Some(_) || version_val is Some(_))) ||
    (probe_status == "ok" && (!installed || version_val is None)) ||
    (probe_status == "missing" && installed) {
    return None
  }
  let model_ids = if installed && id == "opencode" {
    parse_opencode_model_ids(obj_get(item, "modelIds"))
  } else {
    None
  }
  ids[id] = true

  let buf = StringBuilder()
  buf.write_string("{\"id\":")
  write_json_string(buf, id)
  buf.write_string(",\"installed\":")
  buf.write_string(if installed { "true" } else { "false" })
  buf.write_string(",\"probeStatus\":")
  write_json_string(buf, probe_status)
  match model_ids {
    Some(mids) => {
      buf.write_string(",\"modelIds\":[")
      for i = 0; i < mids.length(); i = i + 1 {
        if i > 0 {
          buf.write_char(',')
        }
        write_json_string(buf, mids[i])
      }
      buf.write_char(']')
    }
    None => ()
  }
  match path_val {
    Some(s) => {
      buf.write_string(",\"path\":")
      write_json_string(buf, s)
    }
    None => ()
  }
  match version_val {
    Some(s) => {
      buf.write_string(",\"version\":")
      write_json_string(buf, s)
    }
    None => ()
  }
  match latest_ver_val {
    Some(s) => {
      buf.write_string(",\"latestVersion\":")
      write_json_string(buf, s)
    }
    None => ()
  }
  match auto_update {
    Some(s) => {
      buf.write_string(",\"autoUpdate\":")
      write_json_string(buf, s)
    }
    None => ()
  }
  match login {
    Some(s) => {
      buf.write_string(",\"login\":")
      write_json_string(buf, s)
    }
    None => ()
  }
  match login_acct_val {
    Some(s) =>
      if installed && login != Some("signed_out") {
        buf.write_string(",\"loginAccount\":")
        write_json_string(buf, s)
      }
    None => ()
  }
  match login_detail_val {
    Some(s) =>
      if login == Some("signed_out") {
        buf.write_string(",\"loginDetail\":")
        write_json_string(buf, s)
      }
    None => ()
  }
  match quota_access {
    Some(s) => {
      buf.write_string(",\"quotaAccess\":")
      write_json_string(buf, s)
    }
    None => ()
  }
  if quota_access == Some("granted") {
    match obj_get(item, "quotaSignIn") {
      Some(String("expired")) => buf.write_string(",\"quotaSignIn\":\"expired\"")
      _ => ()
    }
  }
  match obj_get(item, "observedAt") {
    Some(String(obs)) =>
      if is_strict_utc_timestamp(obs) && parse_iso_ms(obs) is Some(_) {
        buf.write_string(",\"observedAt\":")
        write_json_string(buf, obs)
      }
    _ => ()
  }
  buf.write_char('}')
  Some((id, buf.to_string()))
}

///|
fn parse_harness_inventory_from_json(
  j : Json,
  shielded_surrogates : Bool,
) -> String? {
  let input = match as_plain_obj(j) {
    Some(m) => m
    None => return None
  }
  match obj_get(input, "schemaVersion") {
    Some(Number(d, ..)) => if d != 1.0 { return None }
    _ => return None
  }
  let captured_at = match obj_get(input, "capturedAt") {
    Some(String(s)) =>
      if is_strict_utc_timestamp(s) && parse_iso_ms(s) is Some(_) {
        s
      } else {
        return None
      }
    _ => return None
  }
  let raw_items = match obj_get(input, "items") {
    Some(Array(a)) => if a.length() <= 64 { a } else { return None }
    _ => return None
  }
  let ids : Map[String, Bool] = Map([])
  let buf = StringBuilder()
  buf.write_string("{\"schemaVersion\":1,\"capturedAt\":")
  write_json_string(buf, captured_at)
  buf.write_string(",\"items\":[")
  for i = 0; i < raw_items.length(); i = i + 1 {
    let (_, item_json) = match
      parse_harness_inventory_item_json(raw_items[i], ids, shielded_surrogates) {
      Some(pair) => pair
      None => return None
    }
    if i > 0 {
      buf.write_char(',')
    }
    buf.write_string(item_json)
  }
  buf.write_string("]}")
  let result = buf.to_string()
  if result.length() <= 24576 {
    Some(result)
  } else {
    None
  }
}

///|
#export_name("parseHarnessInventoryJson")
pub fn parse_harness_inventory_json(
  raw : String,
  shielded_surrogates : Bool,
) -> String? {
  match parse_sentinel_root(raw) {
    Some(v) => parse_harness_inventory_from_json(v, shielded_surrogates)
    None => None
  }
}

///|
#export_name("validHarnessLoginCode")
pub fn valid_harness_login_code(value : String) -> Bool {
  trim_js(value).length() > 0 &&
  value.length() <= login_code_max &&
  !has_control_character(value)
}

///|
#export_name("parseHarnessActionRequestJson")
pub fn parse_harness_action_request_json(raw : String) -> MbtJsonParseResult {
  let root = match parse_sentinel_root(raw) {
    Some(v) => v
    None => return { ok: false, value: "Invalid harness action request" }
  }
  let input = match as_plain_obj(root) {
    Some(m) => m
    None => return { ok: false, value: "Invalid harness action request" }
  }
  let request_id = match obj_get(input, "requestId") {
    Some(String(s)) =>
      if str_starts_with(s, "harness:") && is_hex_dash_36(s, 8) {
        s
      } else {
        return { ok: false, value: "Invalid harness action request" }
      }
    _ => return { ok: false, value: "Invalid harness action request" }
  }
  let preset_id = match obj_get(input, "presetId") {
    Some(String(s)) =>
      if is_harness_id(s) {
        s
      } else {
        return { ok: false, value: "Invalid harness action request" }
      }
    _ => return { ok: false, value: "Invalid harness action request" }
  }
  let action = match obj_get(input, "action") {
    Some(String(s)) =>
      if is_harness_action_str(s) {
        s
      } else {
        return { ok: false, value: "Invalid harness action request" }
      }
    _ => return { ok: false, value: "Invalid harness action request" }
  }
  let code = match obj_get(input, "code") {
    None => None
    Some(String(s)) =>
      if action == "login_finish" && valid_harness_login_code(s) {
        Some(s)
      } else {
        return { ok: false, value: "Invalid harness action request" }
      }
    _ => return { ok: false, value: "Invalid harness action request" }
  }
  let buf = StringBuilder()
  buf.write_string("{\"requestId\":")
  write_json_string(buf, request_id)
  buf.write_string(",\"presetId\":")
  write_json_string(buf, preset_id)
  buf.write_string(",\"action\":")
  write_json_string(buf, action)
  match code {
    Some(c) => {
      buf.write_string(",\"code\":")
      write_json_string(buf, c)
    }
    None => ()
  }
  buf.write_char('}')
  { ok: true, value: buf.to_string() }
}

///|
fn is_valid_https_uri(s : String) -> Bool {
  if !str_starts_with(s, "https://") || s.length() <= 8 {
    return false
  }
  for i = 8; i < s.length(); i = i + 1 {
    if is_js_ws(s.code_unit_at(i).to_int()) {
      return false
    }
  }
  true
}

///|
fn parse_login_progress_json(
  v : Json,
  action : String,
) -> Result[String, String] {
  let input = match as_plain_obj(v) {
    Some(m) => m
    None => return Err("Harness login progress is invalid")
  }
  if !is_harness_login_action_str(action) {
    return Err("Harness login progress is invalid")
  }
  let state = match obj_get(input, "state") {
    Some(String(s)) =>
      if s == "awaiting_user" ||
        s == "signed_in" ||
        s == "failed" ||
        s == "cancelled" {
        s
      } else {
        return Err("Harness login progress is invalid")
      }
    _ => return Err("Harness login progress is invalid")
  }
  let flow = match obj_get(input, "flow") {
    None => None
    Some(String(s)) =>
      if s == "device_code" || s == "url_paste_code" {
        Some(s)
      } else {
        return Err("Harness login progress is invalid")
      }
    _ => return Err("Harness login progress is invalid")
  }
  let uri = match obj_get(input, "verificationUri") {
    None => None
    Some(String(s)) =>
      if state == "awaiting_user" &&
        s.length() <= login_url_max &&
        !has_control_character(s) &&
        is_valid_https_uri(s) {
        Some(s)
      } else {
        return Err("Harness login URL is invalid")
      }
    _ => return Err("Harness login URL is invalid")
  }
  let user_code = match obj_get(input, "userCode") {
    None => None
    Some(String(s)) =>
      if state == "awaiting_user" &&
        s.length() > 0 &&
        s.length() <= login_user_code_max &&
        !has_control_character(s) {
        Some(s)
      } else {
        return Err("Harness login code is invalid")
      }
    _ => return Err("Harness login code is invalid")
  }
  if state == "awaiting_user" && uri is None {
    return Err("Harness login is missing its URL")
  }
  let buf = StringBuilder()
  buf.write_string("{\"state\":")
  write_json_string(buf, state)
  match flow {
    Some(f) => {
      buf.write_string(",\"flow\":")
      write_json_string(buf, f)
    }
    None => ()
  }
  match uri {
    Some(u) => {
      buf.write_string(",\"verificationUri\":")
      write_json_string(buf, u)
    }
    None => ()
  }
  match user_code {
    Some(c) => {
      buf.write_string(",\"userCode\":")
      write_json_string(buf, c)
    }
    None => ()
  }
  buf.write_char('}')
  Ok(buf.to_string())
}

///|
#export_name("harnessOutputTail")
pub fn harness_output_tail(value : String) -> String {
  let cleaned = replace_control_characters(value, "", true)
  if cleaned.length() > output_tail_max {
    slice_str(cleaned, cleaned.length() - output_tail_max, cleaned.length())
  } else {
    cleaned
  }
}

///|
#export_name("parseHarnessActionResultJson")
pub fn parse_harness_action_result_json(
  raw : String,
  issued_preset_id : String,
  issued_action : String,
  shielded_surrogates : Bool,
) -> MbtJsonParseResult {
  let mismatch = "Harness action result differs from the issued request"
  let root = match parse_sentinel_root(raw) {
    Some(v) => v
    None => return { ok: false, value: mismatch }
  }
  let input = match as_plain_obj(root) {
    Some(m) => m
    None => return { ok: false, value: mismatch }
  }
  match obj_get(input, "presetId") {
    Some(String(s)) => if s != issued_preset_id { return { ok: false, value: mismatch } }
    _ => return { ok: false, value: mismatch }
  }
  match obj_get(input, "action") {
    Some(String(s)) => if s != issued_action { return { ok: false, value: mismatch } }
    _ => return { ok: false, value: mismatch }
  }
  let status = match obj_get(input, "status") {
    Some(String(s)) =>
      if s == "succeeded" || s == "failed" || s == "unsupported" {
        s
      } else {
        return { ok: false, value: mismatch }
      }
    _ => return { ok: false, value: mismatch }
  }
  let exit_code = match obj_get(input, "exitCode") {
    None => None
    Some(v) =>
      match as_safe_int(v, -9007199254740991.0, 9007199254740991.0) {
        Some(n) => Some(n)
        None => return { ok: false, value: mismatch }
      }
  }
  let output_tail = match obj_get(input, "outputTail") {
    None => None
    Some(String(s)) =>
      if s.length() <= output_tail_max {
        Some(harness_output_tail(s))
      } else {
        return { ok: false, value: mismatch }
      }
    _ => return { ok: false, value: mismatch }
  }
  let item_json = match obj_get(input, "item") {
    None => None
    Some(item_val) => {
      let ids : Map[String, Bool] = Map([])
      match parse_harness_inventory_item_json(item_val, ids, shielded_surrogates) {
        Some((id, json_str)) => {
          // Matches wrapper size check: `{"schemaVersion":1,"capturedAt":"1970-01-01T00:00:00Z","items":[...]}` <= 24576
          if id != issued_preset_id || json_str.length() + 67 > 24576 {
            return { ok: false, value: "Harness action result item is invalid" }
          }
          Some(json_str)
        }
        None =>
          return { ok: false, value: "Harness action result item is invalid" }
      }
    }
  }
  let inventory_json = match obj_get(input, "inventory") {
    None => None
    Some(inv_val) =>
      if issued_action != "refresh" {
        return { ok: false, value: "Harness action result inventory is invalid" }
      } else {
        match parse_harness_inventory_from_json(inv_val, shielded_surrogates) {
          Some(s) => Some(s)
          None =>
            return {
              ok: false,
              value: "Harness action result inventory is invalid",
            }
        }
      }
  }
  let login_json = match obj_get(input, "login") {
    None => None
    Some(login_val) =>
      match parse_login_progress_json(login_val, issued_action) {
        Ok(s) => Some(s)
        Err(e) => return { ok: false, value: e }
      }
  }

  let buf = StringBuilder()
  buf.write_string("{\"presetId\":")
  write_json_string(buf, issued_preset_id)
  buf.write_string(",\"action\":")
  write_json_string(buf, issued_action)
  buf.write_string(",\"status\":")
  write_json_string(buf, status)
  match exit_code {
    Some(n) => {
      buf.write_string(",\"exitCode\":")
      buf.write_string(n.to_string())
    }
    None => ()
  }
  match output_tail {
    Some(s) => {
      buf.write_string(",\"outputTail\":")
      write_json_string(buf, s)
    }
    None => ()
  }
  match item_json {
    Some(s) => {
      buf.write_string(",\"item\":")
      buf.write_string(s)
    }
    None => ()
  }
  match inventory_json {
    Some(s) => {
      buf.write_string(",\"inventory\":")
      buf.write_string(s)
    }
    None => ()
  }
  match login_json {
    Some(s) => {
      buf.write_string(",\"login\":")
      buf.write_string(s)
    }
    None => ()
  }
  buf.write_char('}')
  { ok: true, value: buf.to_string() }
}

///|
#export_name("harnessActionAvailableCore")
pub fn harness_action_available_core(
  has_install : Bool,
  has_update : Bool,
  has_uninstall : Bool,
  has_login : Bool,
  has_account_login : Bool,
  has_logout : Bool,
  quota_read : String,
  quota_reset : Bool,
  auto_update_behavior : String,
  has_auto_update_controls : Bool,
  action : String,
) -> Bool {
  if action == "refresh" || action == "check" {
    true
  } else if action == "install" {
    has_install
  } else if action == "release" || action == "update" {
    has_update
  } else if action == "uninstall" {
    has_uninstall
  } else if action == "login_start_account" {
    has_login && has_account_login
  } else if action == "login_start" ||
    action == "login_finish" ||
    action == "login_cancel" {
    has_login
  } else if action == "logout" {
    has_logout
  } else if action == "quota_access_on" || action == "quota_access_off" {
    quota_read == "sign_in_grant"
  } else if action == "quota_reset" {
    quota_reset
  } else if action == "auto_update_on" || action == "auto_update_off" {
    has_auto_update_controls ||
    (
      (
        auto_update_behavior == "notify" ||
        auto_update_behavior == "manual" ||
        auto_update_behavior == "unknown"
      ) &&
      has_update
    )
  } else {
    false
  }
}

///|
fn parse_version_segments(raw : String) -> Array[Double]? {
  let s = trim_js(raw)
  let len = s.length()
  if len == 0 {
    return None
  }
  let mut i = if s.code_unit_at(0).to_int() == 0x76 { 1 } else { 0 }
  if i >= len || !is_ascii_digit(s.code_unit_at(i).to_int()) {
    return None
  }
  let segments : Array[Double] = []
  while segments.length() < 4 {
    let mut num = 0.0
    let start = i
    while i < len && is_ascii_digit(s.code_unit_at(i).to_int()) {
      num = num * 10.0 + (s.code_unit_at(i).to_int() - 0x30).to_double()
      i = i + 1
    }
    if i == start {
      return None
    }
    segments.push(num)
    if segments.length() < 4 &&
      i + 1 < len &&
      s.code_unit_at(i).to_int() == 0x2E &&
      is_ascii_digit(s.code_unit_at(i + 1).to_int()) {
      i = i + 1
    } else {
      break
    }
  }
  Some(segments)
}

///|
#export_name("compareHarnessVersions")
pub fn compare_harness_versions(left : String, right : String) -> Int? {
  let a = match parse_version_segments(left) {
    Some(v) => v
    None => return None
  }
  let b = match parse_version_segments(right) {
    Some(v) => v
    None => return None
  }
  let max_len = if a.length() > b.length() { a.length() } else { b.length() }
  for i = 0; i < max_len; i = i + 1 {
    let av = if i < a.length() { a[i] } else { 0.0 }
    let bv = if i < b.length() { b[i] } else { 0.0 }
    if av < bv {
      return Some(-1)
    }
    if av > bv {
      return Some(1)
    }
  }
  Some(0)
}

///|
#export_name("harnessTooOldCore")
pub fn harness_too_old_core(
  min_program : String,
  min_version : String,
  version : String,
) -> MbtHarnessTooOld? {
  if version.length() == 0 {
    return None
  }
  if compare_harness_versions(version, min_version) != Some(-1) {
    return None
  }
  Some({ program: min_program, version, minimumVersion: min_version })
}

///|
#export_name("harnessDisplayVersion")
pub fn harness_display_version(version : String) -> String {
  let len = version.length()
  let mut i = len
  while i > 0 && is_ascii_hex(version.code_unit_at(i - 1).to_int()) {
    i = i - 1
  }
  let hex_len = len - i
  if hex_len >= 6 && i > 0 && version.code_unit_at(i - 1).to_int() == 0x2D {
    slice_str(version, 0, i - 1)
  } else {
    version
  }
}

///|
#export_name("harnessTooOldSentenceCore")
pub fn harness_too_old_sentence_core(
  program : String,
  version : String,
  minimum_version : String,
  machine_name : String?,
) -> String {
  let loc = match machine_name {
    Some(m) => if m.length() > 0 { " on " + m } else { "" }
    None => ""
  }
  program +
  loc +
  " is " +
  harness_display_version(version) +
  ", too old for xMatrix, which needs " +
  minimum_version +
  " or later."
}

///|
fn arg_needs_quoting(arg : String) -> Bool {
  for i = 0; i < arg.length(); i = i + 1 {
    let c = arg.code_unit_at(i).to_int()
    if is_js_ws(c) || c == 0x22 || c == 0x27 || c == 0x60 {
      return true
    }
  }
  false
}

///|
#export_name("harnessCommandLabelCore")
pub fn harness_command_label_core(
  command : String,
  args : FixedArray[String],
) -> String {
  let buf = StringBuilder()
  buf.write_string(command)
  for arg in args {
    buf.write_char(' ')
    if arg_needs_quoting(arg) {
      write_json_string(buf, arg)
    } else {
      buf.write_string(arg)
    }
  }
  buf.to_string()
}

///|
#export_name("harnessCommandLineCore")
pub fn harness_command_line_core(
  command : String,
  args : FixedArray[String],
) -> String {
  if command == "powershell" {
    for i = 0; i < args.length(); i = i + 1 {
      if args[i] == "-Command" {
        if i + 1 < args.length() {
          return args[i + 1]
        }
        break
      }
    }
  } else if (command == "bash" || command == "sh") &&
    args.length() >= 2 &&
    args[0] == "-c" {
    return args[1]
  }
  harness_command_label_core(command, args)
}
