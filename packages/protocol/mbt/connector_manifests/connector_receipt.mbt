///|
pub(all) struct MbtConnectorReceiptEntry {
  subject : String
  status : String?
  detail : String
  isPrivate : Bool
}

///|
let connector_receipt_heading : String = "App connector command status:"

///|
let private_connector_result_str : String = "Result: [hidden — private call]"

///|
let connector_receipt_fixes_key : String = "xmatrixConnectorFixes"

///|
#export_name("connectorReceiptMessageId")
pub fn connector_receipt_message_id(
  executionMessageId : String,
  appId : String,
) -> String {
  slice_str("system:" + executionMessageId + ":" + appId, 0, 200)
}

///|
#export_name("appResultRetentionDays")
pub fn app_result_retention_days(appId : String) -> Int? {
  for manifest in cached_all_manifests {
    if manifest.id == appId {
      return manifest.resultRetentionDays
    }
  }
  None
}

///|
fn format_retention_notice(days : Int) -> String {
  "The original result is deleted after " +
  days.to_string() +
  " days, and at once when the connection is disconnected. Whether records you keep from it comply with the provider's terms is your responsibility."
}

///|
#export_name("appResultRetentionNotice")
pub fn app_result_retention_notice(appId : String) -> String? {
  match app_result_retention_days(appId) {
    Some(days) => Some(format_retention_notice(days))
    None => None
  }
}

///|
fn scan_positive_days(s : String, start : Int) -> Int {
  if start >= s.length() {
    return -1
  }
  let first = s.code_unit_at(start).to_int()
  if first < 0x31 || first > 0x39 {
    return -1
  }
  let mut p = start + 1
  while p < s.length() {
    let c = s.code_unit_at(p).to_int()
    if c >= 0x30 && c <= 0x39 {
      p = p + 1
    } else {
      break
    }
  }
  p
}

///|
fn is_retention_notice_line(tail : String) -> Bool {
  let cur_prefix = "The original result is deleted after "
  let cur_suffix = " days, and at once when the connection is disconnected. Whether records you keep from it comply with the provider's terms is your responsibility."
  if str_starts_with(tail, cur_prefix) && str_ends_with(tail, cur_suffix) {
    let num_end = scan_positive_days(tail, cur_prefix.length())
    if num_end == tail.length() - cur_suffix.length() {
      return true
    }
  }
  let leg_prefix = "Under the provider's terms this result is deleted after "
  let leg_mid = " days, and at once when the connection is disconnected; "
  if str_starts_with(tail, leg_prefix) {
    let num_end = scan_positive_days(tail, leg_prefix.length())
    if num_end > 0 {
      let after_num = slice_str(tail, num_end, tail.length())
      if str_starts_with(after_num, leg_mid) {
        let rest = slice_str(after_num, leg_mid.length(), after_num.length())
        if rest == "do not copy it into Pages, memory or other lasting notes." {
          return true
        }
        let keep_prefix = "Pages, memory and other lasting notes may keep only "
        if str_starts_with(rest, keep_prefix) &&
          str_ends_with(rest, ".") &&
          rest.length() >= keep_prefix.length() + 2 {
          for i = keep_prefix.length(); i < rest.length() - 1; i = i + 1 {
            if is_line_terminator(rest.code_unit_at(i).to_int()) {
              return false
            }
          }
          return true
        }
      }
    }
  }
  false
}

///|
fn strip_trailing_retention_notice(line : String) -> String {
  let split = str_last_index_of_char(line, 0x0A)
  if split < 0 {
    return line
  }
  let tail = slice_str(line, split + 1, line.length())
  if is_retention_notice_line(tail) {
    slice_str(line, 0, split)
  } else {
    line
  }
}

///|
#export_name("connectorReceiptBody")
pub fn connector_receipt_body(lines : FixedArray[String]) -> String {
  let buf = StringBuilder()
  buf.write_string(connector_receipt_heading)
  for line in lines {
    buf.write_string("\n- ")
    let len = line.length()
    for i = 0; i < len; i = i + 1 {
      if line.code_unit_at(i).to_int() == 0x0A {
        buf.write_string("\n  ")
      } else {
        buf.write_string(slice_str(line, i, i + 1))
      }
    }
  }
  buf.to_string()
}

///|
fn match_receipt_status_at(s : String, pos : Int) -> String? {
  let rest = slice_str(s, pos, s.length())
  let candidates : FixedArray[String] = [
    "completed", "failed", "blocked", "denied", "queued", "ignored",
  ]
  for st in candidates {
    if str_starts_with(rest, st) {
      let after = pos + st.length()
      if after == s.length() {
        return Some(st)
      }
      let ch = s.code_unit_at(after).to_int()
      if ch == 0x3B || ch == 0x2E {
        return Some(st)
      }
    }
  }
  None
}

///|
fn match_receipt_line(s : String) -> (String, String, String)? {
  let len = s.length()
  let mut first_line_end = len
  for i = 0; i < len; i = i + 1 {
    if is_line_terminator(s.code_unit_at(i).to_int()) {
      first_line_end = i
      break
    }
  }
  for idx = 1; idx < first_line_end; idx = idx + 1 {
    if s.code_unit_at(idx).to_int() == 0x20 {
      match match_receipt_status_at(s, idx + 1) {
        Some(status) => {
          let subj_end = if idx >= 2 && s.code_unit_at(idx - 1).to_int() == 0x3A {
            idx - 1
          } else {
            idx
          }
          let after_st = idx + 1 + status.length()
          let detail = if after_st >= len {
            ""
          } else {
            let d_start = if after_st + 1 < len &&
              s.code_unit_at(after_st + 1).to_int() == 0x20 {
              after_st + 2
            } else {
              after_st + 1
            }
            slice_str(s, d_start, len)
          }
          return Some((slice_str(s, 0, subj_end), status, detail))
        }
        None => ()
      }
    }
  }
  None
}

///|
fn names_statement(line : String) -> Bool {
  match match_receipt_line(line) {
    Some((subject, _, _)) => {
      for manifest in cached_all_manifests {
        if subject == manifest.name ||
          str_starts_with(subject, manifest.name + " ") {
          return true
        }
      }
      false
    }
    None => false
  }
}

///|
fn receipt_subject(subject : String) -> String {
  for manifest in cached_all_manifests {
    let prefix = manifest.name + " "
    if str_starts_with(subject, prefix) {
      let action_id = slice_str(subject, prefix.length(), subject.length())
      for action in manifest.actions {
        if action.id == action_id {
          return action.label
        }
      }
      return subject
    }
  }
  subject
}

///|
fn split_crlf_lines(s : String) -> Array[String] {
  let out : Array[String] = []
  let len = s.length()
  let mut start = 0
  let mut i = 0
  while i < len {
    let c = s.code_unit_at(i).to_int()
    if c == 0x0A {
      out.push(slice_str(s, start, i))
      i = i + 1
      start = i
    } else if c == 0x0D && i + 1 < len && s.code_unit_at(i + 1).to_int() == 0x0A {
      out.push(slice_str(s, start, i))
      i = i + 2
      start = i
    } else {
      i = i + 1
    }
  }
  out.push(slice_str(s, start, len))
  out
}

///|
fn strip_detail_trailing_dot(raw : String) -> String {
  let len = raw.length()
  if len >= 2 && raw.code_unit_at(len - 1).to_int() == 0x2E {
    let prev = raw.code_unit_at(len - 2).to_int()
    if prev == 0x5D || prev == 0x29 || is_word_char(prev) {
      return slice_str(raw, 0, len - 1)
    }
  }
  raw
}

///|
#export_name("parseConnectorReceipt")
pub fn parse_connector_receipt(
  body : String,
) -> FixedArray[MbtConnectorReceiptEntry]? {
  let raw_lines = split_crlf_lines(trim_js(body))
  if raw_lines.length() < 2 ||
    trim_js(raw_lines[0]) != connector_receipt_heading ||
    !str_starts_with(raw_lines[1], "- ") {
    return None
  }
  let lines : Array[String] = []
  let mut in_list = false
  for idx = 1; idx < raw_lines.length(); idx = idx + 1 {
    let line = raw_lines[idx]
    let item : String? = if str_starts_with(line, "- ") {
      Some(slice_str(line, 2, line.length()))
    } else {
      None
    }
    let opens_list = lines.length() > 0 &&
      (in_list || str_ends_with(trim_end_js(lines[lines.length() - 1]), ":"))
    in_list = match item {
      Some(it) => opens_list && !names_statement(trim_js(it))
      None => false
    }
    match item {
      Some(it) =>
        if !in_list {
          lines.push(it)
        } else {
          let last = lines.length() - 1
          let cont = if str_starts_with(line, "  ") {
            slice_str(line, 2, line.length())
          } else {
            line
          }
          lines[last] = lines[last] + "\n" + cont
        }
      None => {
        let last = lines.length() - 1
        let cont = if str_starts_with(line, "  ") {
          slice_str(line, 2, line.length())
        } else {
          line
        }
        lines[last] = lines[last] + "\n" + cont
      }
    }
  }
  if lines.length() > 0 {
    let last = lines.length() - 1
    lines[last] = strip_trailing_retention_notice(lines[last])
  }
  let entries : Array[MbtConnectorReceiptEntry] = []
  for line in lines {
    let trimmed = trim_js(line)
    match match_receipt_line(trimmed) {
      Some((subj, status, detail_raw)) => {
        let detail = strip_detail_trailing_dot(trim_js(detail_raw))
        let is_priv = detail == private_connector_result_str
        entries.push({
          subject: receipt_subject(subj),
          status: Some(status),
          detail: if is_priv { "" } else { detail },
          isPrivate: is_priv,
        })
      }
      None =>
        entries.push({
          subject: "",
          status: None,
          detail: trimmed,
          isPrivate: false,
        })
    }
  }
  Some(FixedArray::from_array(entries))
}

///|
fn is_bullet_char(c : Int) -> Bool {
  c == 0x2D || c == 0x2022
}

///|
#export_name("connectorReceiptPreview")
pub fn connector_receipt_preview(preview : String) -> String? {
  if !str_starts_with(preview, connector_receipt_heading) {
    return None
  }
  let s0 = trim_js(
    slice_str(preview, connector_receipt_heading.length(), preview.length()),
  )
  let s1 = if s0.length() >= 2 &&
    is_bullet_char(s0.code_unit_at(0).to_int()) &&
    s0.code_unit_at(1).to_int() == 0x20 {
    slice_str(s0, 2, s0.length())
  } else {
    s0
  }
  let len = s1.length()
  let mut cut = len
  let mut i = 0
  while i < len {
    if is_js_ws(s1.code_unit_at(i).to_int()) {
      let mut j = i + 1
      while j < len && is_js_ws(s1.code_unit_at(j).to_int()) {
        j = j + 1
      }
      if j + 2 < len &&
        is_bullet_char(s1.code_unit_at(j).to_int()) &&
        s1.code_unit_at(j + 1).to_int() == 0x20 &&
        !is_js_ws(s1.code_unit_at(j + 2).to_int()) {
        cut = i
        break
      }
      i = j
    } else {
      i = i + 1
    }
  }
  let first = slice_str(s1, 0, cut)
  match match_receipt_line(first) {
    Some((subj, status, _)) => {
      let cap = slice_str(status, 0, 1).to_upper() +
        slice_str(status, 1, status.length())
      Some(receipt_subject(subj) + " · " + cap)
    }
    None => Some(first)
  }
}

///|
fn is_fix_id(s : String) -> Bool {
  let len = s.length()
  if len < 1 || len > 240 {
    return false
  }
  for i = 0; i < len; i = i + 1 {
    let c = s.code_unit_at(i).to_int()
    let ok = (c >= 0x41 && c <= 0x5A) ||
      (c >= 0x61 && c <= 0x7A) ||
      (c >= 0x30 && c <= 0x39) ||
      c == 0x2E ||
      c == 0x5F ||
      c == 0x3A ||
      c == 0x2D
    if !ok {
      return false
    }
  }
  true
}

///|
#export_name("proposedValueStr")
pub fn proposed_value_str(value : String) -> String? {
  let trimmed = trim_js(value)
  let len = trimmed.length()
  if len == 0 || len > 200 {
    return None
  }
  for i = 0; i < len; i = i + 1 {
    let c = trimmed.code_unit_at(i).to_int()
    if (c >= 0x00 && c <= 0x1F) || c == 0x7F {
      return None
    }
  }
  Some(trimmed)
}

///|
#export_name("proposedValueJson")
pub fn proposed_value_json(rawJson : String) -> String? {
  match parse_wrapped_json(rawJson) {
    Some(String(s)) => proposed_value_str(s)
    _ => None
  }
}

///|
fn parse_single_fix_record(fix : Map[String, Json]) -> Json? {
  let provider_id = match raw_string_json(j_prop(fix, "providerId")) {
    Some(p) => p
    None => return None
  }
  let mut found_manifest : MbtConnectorManifest? = None
  for m in cached_all_manifests {
    if m.id == provider_id {
      found_manifest = Some(m)
      break
    }
  }
  let manifest = match found_manifest {
    Some(m) => m
    None => return None
  }
  let action_id = match raw_string_json(j_prop(fix, "actionId")) {
    Some(a) => if is_fix_id(a) { a } else { return None }
    None => return None
  }
  let remedy = match j_prop(fix, "remedy") {
    Some(v) =>
      match j_record(v) {
        Some(rm) => rm
        None => return None
      }
    None => return None
  }
  let exec_prop = j_prop(fix, "executionId")
  let exec_opt : String? = match exec_prop {
    Some(String(eid)) => if is_fix_id(eid) { Some(eid) } else { return None }
    Some(_) => return None
    None => None
  }
  let remedy_kind = match raw_string_json(j_prop(remedy, "kind")) {
    Some(k) => k
    None => return None
  }
  if remedy_kind == "reconnect" {
    let out : Map[String, Json] = Map([])
    out["providerId"] = Json::string(manifest.id)
    out["actionId"] = Json::string(action_id)
    match exec_opt {
      Some(eid) => out["executionId"] = Json::string(eid)
      None => ()
    }
    let rem_out : Map[String, Json] = Map([])
    rem_out["kind"] = Json::string("reconnect")
    out["remedy"] = Json::object(rem_out)
    return Some(Json::object(out))
  }
  if remedy_kind != "credential" {
    return None
  }
  let target_field_id = match raw_string_json(j_prop(remedy, "field")) {
    Some(f) => f
    None => return None
  }
  let creds = match manifest.credentials {
    Some(arr) => arr
    None => return None
  }
  let mut found_field : MbtConnectorCredential? = None
  for c in creds {
    if c.id == target_field_id {
      found_field = Some(c)
      break
    }
  }
  let field = match found_field {
    Some(f) => f
    None => return None
  }
  if field.generated || field.managed {
    return None
  }
  let out : Map[String, Json] = Map([])
  out["providerId"] = Json::string(manifest.id)
  out["actionId"] = Json::string(action_id)
  match exec_opt {
    Some(eid) => out["executionId"] = Json::string(eid)
    None => ()
  }
  let rem_out : Map[String, Json] = Map([])
  rem_out["kind"] = Json::string("credential")
  rem_out["field"] = Json::string(field.id)
  out["remedy"] = Json::object(rem_out)
  if field.plain {
    match raw_string_json(j_prop(fix, "proposed")) {
      Some(prop_raw) =>
        match proposed_value_str(prop_raw) {
          Some(p) => out["proposed"] = Json::string(p)
          None => ()
        }
      None => ()
    }
  }
  Some(Json::object(out))
}

///|
#export_name("connectorReceiptFixesOfJson")
pub fn connector_receipt_fixes_of_json(metadataJson : String) -> String {
  let out : Array[Json] = []
  match parse_wrapped_json(metadataJson) {
    Some(v) =>
      match j_record(v) {
        Some(root) =>
          match j_prop(root, connector_receipt_fixes_key) {
            Some(Array(items)) => {
              let limit = if items.length() < 8 { items.length() } else { 8 }
              for i = 0; i < limit; i = i + 1 {
                match j_record(items[i]) {
                  Some(fix_rec) =>
                    match parse_single_fix_record(fix_rec) {
                      Some(parsed) => out.push(parsed)
                      None => ()
                    }
                  None => ()
                }
              }
            }
            _ => ()
          }
        None => ()
      }
    None => ()
  }
  Json::array(out).stringify()
}

///|
#export_name("settingAddress")
pub fn setting_address(
  providerId : String,
  remedyKind : String,
  remedyField : String?,
) -> String {
  let suffix = if remedyKind == "credential" {
    match remedyField {
      Some(f) => f
      None => "connect"
    }
  } else {
    "connect"
  }
  "connector:" + providerId + "/" + suffix
}

///|
fn is_provider_slug(s : String) -> Bool {
  let len = s.length()
  if len < 1 || len > 80 {
    return false
  }
  for i = 0; i < len; i = i + 1 {
    let c = s.code_unit_at(i).to_int()
    let ok = (c >= 0x61 && c <= 0x7A) || (c >= 0x30 && c <= 0x39) || c == 0x2D
    if !ok {
      return false
    }
  }
  true
}

///|
fn is_setting_field_slug(s : String) -> Bool {
  let len = s.length()
  if len < 1 || len > 80 {
    return false
  }
  for i = 0; i < len; i = i + 1 {
    if !is_word_char(s.code_unit_at(i).to_int()) {
      return false
    }
  }
  true
}

///|
#export_name("settingAddressFixJson")
pub fn setting_address_fix_json(address : String) -> String? {
  let trimmed = trim_js(address)
  let prefix = "connector:"
  if !str_starts_with(trimmed, prefix) {
    return None
  }
  let rest = slice_str(trimmed, prefix.length(), trimmed.length())
  let slash = str_index_of_from(rest, "/", 0)
  if slash <= 0 {
    return None
  }
  let provider = slice_str(rest, 0, slash)
  let field = slice_str(rest, slash + 1, rest.length())
  if !is_provider_slug(provider) || !is_setting_field_slug(field) {
    return None
  }
  let rem : Map[String, Json] = Map([])
  if field == "connect" {
    rem["kind"] = Json::string("reconnect")
  } else {
    rem["kind"] = Json::string("credential")
    rem["field"] = Json::string(field)
  }
  let fix : Map[String, Json] = Map([])
  fix["providerId"] = Json::string(provider)
  fix["actionId"] = Json::string("settings")
  fix["remedy"] = Json::object(rem)
  match parse_single_fix_record(fix) {
    Some(j) => Some(j.stringify())
    None => None
  }
}

///|
#export_name("connectorFixSettled")
pub fn connector_fix_settled(
  remedyKind : String,
  remedyField : String?,
  hasConnection : Bool,
  status : String,
  lastCheckedAt : String?,
  hasCredentialFields : Bool,
  credentialFields : FixedArray[String],
  askedAt : String,
) -> Bool {
  if !hasConnection || status != "configured" {
    return false
  }
  let checked_str = match lastCheckedAt {
    Some(s) => if s.length() > 0 { s } else { return false }
    None => return false
  }
  let checked_ms = match parse_iso_ms(checked_str) {
    Some(ms) => ms
    None => 0.0 / 0.0
  }
  let asked_ms = match parse_iso_ms(askedAt) {
    Some(ms) => ms
    None => 0.0 / 0.0
  }
  if checked_ms <= asked_ms {
    return false
  }
  if remedyKind != "credential" || !hasCredentialFields {
    return true
  }
  let target = match remedyField {
    Some(f) => f
    None => return false
  }
  for f in credentialFields {
    if f == target {
      return true
    }
  }
  false
}
