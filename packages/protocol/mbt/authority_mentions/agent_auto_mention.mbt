///|
pub(all) struct TagValidationResultMbt {
  ok : Bool
  error : String
  normalizedJson : String
}

///|
pub(all) struct AssignConditionResultMbt {
  ok : Bool
  field : String
  error : String
  tagsJson : String
}

///|
let unnamed_machine_const : String = "Registered machine"

///|
let auto_launch_fields_order : FixedArray[String] = [
  "repo", "pwd", "machine", "model", "effort", "harness", "launch", "parameters",
  "goal", "reuse",
]

///|
/// Exact BMP intervals matching `/[\s*\p{Ps}\p{Pe}\p{Pi}\p{Pf}"',;!、，。；：！？]/u`.
let condition_delimiter_ranges : FixedArray[Int] = [
  0x0009, 0x000D, 0x0020, 0x0022, 0x0027, 0x002A, 0x002C, 0x002C, 0x003B, 0x003B,
  0x005B, 0x005B, 0x005D, 0x005D, 0x007B, 0x007B, 0x007D, 0x007D, 0x00A0, 0x00A0,
  0x00AB, 0x00AB, 0x00BB, 0x00BB, 0x0F3A, 0x0F3D, 0x1680, 0x1680, 0x169B, 0x169C,
  0x2000, 0x200A, 0x2018, 0x201F, 0x2028, 0x2029, 0x202F, 0x202F, 0x2039, 0x203A,
  0x2045, 0x2046, 0x205F, 0x205F, 0x207D, 0x207E, 0x208D, 0x208E, 0x2308, 0x230B,
  0x2329, 0x232A, 0x2768, 0x2775, 0x27C5, 0x27C6, 0x27E6, 0x27EF, 0x2983, 0x2998,
  0x29D8, 0x29DB, 0x29FC, 0x29FD, 0x2E02, 0x2E05, 0x2E09, 0x2E0A, 0x2E0C, 0x2E0D,
  0x2E1C, 0x2E1D, 0x2E20, 0x2E29, 0x2E42, 0x2E42, 0x2E55, 0x2E5C, 0x3000, 0x3002,
  0x3008, 0x3011, 0x3014, 0x301B, 0x301D, 0x301F, 0xFD3E, 0xFD3F, 0xFE17, 0xFE18,
  0xFE35, 0xFE44, 0xFE47, 0xFE48, 0xFE59, 0xFE5E, 0xFEFF, 0xFEFF, 0xFF01, 0xFF01,
  0xFF08, 0xFF09, 0xFF0C, 0xFF0C, 0xFF1A, 0xFF1B, 0xFF1F, 0xFF1F, 0xFF3B, 0xFF3B,
  0xFF3D, 0xFF3D, 0xFF5B, 0xFF5B, 0xFF5D, 0xFF5D, 0xFF5F, 0xFF60, 0xFF62, 0xFF63,
]

///|
fn is_condition_delimiter_code(c : Int) -> Bool {
  if c < 0x0009 || c > 0xFF63 {
    return false
  }
  let mut lo = 0
  let mut hi = condition_delimiter_ranges.length() / 2 - 1
  while lo <= hi {
    let mid = (lo + hi) / 2
    let start = condition_delimiter_ranges[mid * 2]
    let end = condition_delimiter_ranges[mid * 2 + 1]
    if c < start {
      hi = mid - 1
    } else if c > end {
      lo = mid + 1
    } else {
      return true
    }
  }
  false
}

///|
fn is_condition_break_char(c : Int) -> Bool {
  c == 0x09 ||
  c == 0x20 ||
  c == 0x00A0 ||
  c == 0x1680 ||
  (c >= 0x2000 && c <= 0x200A) ||
  c == 0x202F ||
  c == 0x205F ||
  c == 0x3000
}

///|
#export_name("hasReuseSugarSuffix")
pub fn has_reuse_sugar_suffix(text : String) -> Bool {
  text.has_suffix("?")
}

///|
#export_name("launchReusePolicy")
pub fn launch_reuse_policy(reuse : String) -> String? {
  if reuse == "idle" || reuse == "any" {
    Some(reuse)
  } else {
    None
  }
}

///|
fn is_machine_uuid(s : String) -> Bool {
  if s.length() != 36 {
    return false
  }
  for i = 0; i < 36; i = i + 1 {
    let c = s.code_unit_at(i).to_int()
    if i == 8 || i == 13 || i == 18 || i == 23 {
      if c != 0x2D {
        return false
      }
    } else if !is_ascii_hex(c) {
      return false
    }
  }
  true
}

///|
#export_name("machineLaunchTagValue")
pub fn machine_launch_tag_value(machine_id : String) -> String {
  if machine_id.has_prefix("machine:") {
    let value = slice_str(machine_id, 8, machine_id.length())
    if is_machine_uuid(value) {
      return value
    }
  }
  machine_id
}

///|
#export_name("machineMentionValue")
pub fn machine_mention_value(machine_id : String, machine_name : String) -> String {
  let name = trim_js(machine_name)
  if name.length() == 0 ||
    name == unnamed_machine_const ||
    name.length() > 160 ||
    is_machine_uuid(name) ||
    has_control_char(name) {
    machine_id
  } else {
    name
  }
}

///|
#export_name("machineTagSelects")
pub fn machine_tag_selects(
  tag : String,
  machine_id : String,
  has_name : Bool,
  machine_name : String,
) -> Bool {
  if tag == machine_id {
    return true
  }
  if !has_name {
    return false
  }
  let name = trim_js(machine_name)
  name.length() > 0 && name != unnamed_machine_const && tag == name
}

///|
#export_name("quoteConditionValue")
pub fn quote_condition_value(value : String) -> String {
  let len = value.length()
  let mut needs_quote = false
  for i = 0; i < len; i = i + 1 {
    if is_condition_delimiter_code(value.code_unit_at(i).to_int()) {
      needs_quote = true
      break
    }
  }
  if !needs_quote {
    return value
  }
  let buf = StringBuilder()
  buf.write_char('"')
  for i = 0; i < len; i = i + 1 {
    let c = value.code_unit_at(i).to_int()
    if c == 0x22 {
      buf.write_string("\"\"")
    } else {
      buf.write_string(slice_str(value, i, i + 1))
    }
  }
  buf.write_char('"')
  buf.to_string()
}

///|
#export_name("decodeConditionValue")
pub fn decode_condition_value(source : String) -> String {
  let len = source.length()
  if len >= 2 && source.code_unit_at(0).to_int() == 0x22 {
    // source.slice(1, -1).replaceAll('""', '"').replaceAll('\\"', '"')
    let inner = slice_str(source, 1, len - 1)
    let pass1 = StringBuilder()
    let mut i = 0
    while i < inner.length() {
      if inner.code_unit_at(i).to_int() == 0x22 &&
        i + 1 < inner.length() &&
        inner.code_unit_at(i + 1).to_int() == 0x22 {
        pass1.write_char('"')
        i = i + 2
      } else {
        pass1.write_string(slice_str(inner, i, i + 1))
        i = i + 1
      }
    }
    let s1 = pass1.to_string()
    let pass2 = StringBuilder()
    let mut j = 0
    while j < s1.length() {
      if s1.code_unit_at(j).to_int() == 0x5C &&
        j + 1 < s1.length() &&
        s1.code_unit_at(j + 1).to_int() == 0x22 {
        pass2.write_char('"')
        j = j + 2
      } else {
        pass2.write_string(slice_str(s1, j, j + 1))
        j = j + 1
      }
    }
    return pass2.to_string()
  }
  if len >= 2 && source.code_unit_at(0).to_int() == 0x27 {
    let inner = slice_str(source, 1, len - 1)
    let out = StringBuilder()
    let mut i = 0
    while i < inner.length() {
      if inner.code_unit_at(i).to_int() == 0x5C &&
        i + 1 < inner.length() &&
        inner.code_unit_at(i + 1).to_int() == 0x27 {
        out.write_char('\'')
        i = i + 2
      } else {
        out.write_string(slice_str(inner, i, i + 1))
        i = i + 1
      }
    }
    return out.to_string()
  }
  source
}

///|
let authority_param_keywords : FixedArray[String] = [
  "permission", "approv", "auth", "bypass", "unsafe", "yolo", "execute", "shell",
  "terminal", "spawn", "subagent", "sandbox", "secret", "credential", "token",
  "environment", "developer", "instruction", "command", "hook", "plugin", "mcp",
  "access", "network", "trust", "security", "system", "tools", "filesystem",
  "multiagent", "delegate", "cyber",
]

///|
fn contains_ascii_substr(haystack_lower : String, needle : String) -> Bool {
  let hlen = haystack_lower.length()
  let nlen = needle.length()
  if nlen > hlen {
    return false
  }
  let first = needle.code_unit_at(0).to_int()
  for i = 0; i <= hlen - nlen; i = i + 1 {
    if haystack_lower.code_unit_at(i).to_int() == first {
      let mut ok = true
      for j = 1; j < nlen; j = j + 1 {
        if haystack_lower.code_unit_at(i + j).to_int() !=
          needle.code_unit_at(j).to_int() {
          ok = false
          break
        }
      }
      if ok {
        return true
      }
    }
  }
  false
}

///|
fn is_param_id_chars(s : String) -> Bool {
  let len = s.length()
  if len < 1 || len > 64 || !is_ascii_alpha(s.code_unit_at(0).to_int()) {
    return false
  }
  for i = 1; i < len; i = i + 1 {
    let c = s.code_unit_at(i).to_int()
    if !(is_ascii_alnum(c) || c == 0x5F || c == 0x2E || c == 0x2D) {
      return false
    }
  }
  true
}

///|
fn is_harness_parameter_id_internal(s : String) -> Bool {
  if !is_param_id_chars(s) {
    return false
  }
  let lower = to_ascii_lower(s)
  for i = 0; i < authority_param_keywords.length(); i = i + 1 {
    if contains_ascii_substr(lower, authority_param_keywords[i]) {
      return false
    }
  }
  if contains_ascii_substr(lower, "model") &&
    lower != "model" &&
    lower != "models" {
    return false
  }
  true
}

///|
fn utf8_byte_length(s : String) -> Int {
  let len = s.length()
  let mut bytes = 0
  let mut i = 0
  while i < len {
    let c = s.code_unit_at(i).to_int()
    if c <= 0x7F {
      bytes = bytes + 1
      i = i + 1
    } else if c <= 0x7FF {
      bytes = bytes + 2
      i = i + 1
    } else if c >= 0xD800 && c <= 0xDBFF && i + 1 < len {
      let lo = s.code_unit_at(i + 1).to_int()
      if lo >= 0xDC00 && lo <= 0xDFFF {
        bytes = bytes + 4
        i = i + 2
      } else {
        bytes = bytes + 3
        i = i + 1
      }
    } else {
      bytes = bytes + 3
      i = i + 1
    }
  }
  bytes
}

///|
fn is_valid_param_value_text(s : String) -> Bool {
  s.length() > 0 &&
  utf8_byte_length(s) <= 160 &&
  s == trim_js(s) &&
  !has_unicode_cc(s)
}

///|
fn parse_harness_param_values_map(raw : String) -> Map[String, String]? {
  let map = match parse_json_opt(raw) {
    Some(Object(m)) => m
    _ => return None
  }
  if map.length() > 32 {
    return None
  }
  let out : Map[String, String] = Map([])
  let mut ok = true
  map.each(fn(id, val) {
    if !ok {
      return
    }
    let lower_id = to_ascii_lower(id)
    if !is_harness_parameter_id_internal(id) ||
      lower_id == "model" ||
      lower_id == "models" ||
      lower_id == "effort" ||
      lower_id == "reasoning_effort" {
      ok = false
      return
    }
    match val {
      String(selected) => {
        if !is_valid_param_value_text(selected) {
          ok = false
          return
        }
        let lower_val = to_ascii_lower(selected)
        let normalized = if id == "fast" &&
          (lower_val == "true" || lower_val == "false") {
          if lower_val == "true" { "on" } else { "off" }
        } else {
          selected
        }
        out.set(id, normalized)
      }
      _ => ok = false
    }
  })
  if !ok {
    return None
  }
  Some(out)
}

///|
fn is_condition_field_name(s : String) -> Bool {
  if s == "repo" ||
    s == "pwd" ||
    s == "machine" ||
    s == "model" ||
    s == "effort" ||
    s == "harness" ||
    s == "launch" ||
    s == "goal" ||
    s == "reuse" ||
    s == "fast" {
    return true
  }
  if s.has_prefix("param.") {
    return is_param_id_chars(slice_str(s, 6, s.length()))
  }
  false
}

///|
#export_name("isConditionSummonText")
pub fn is_condition_summon_text(text : String) -> Bool {
  let len = text.length()
  if len < 3 || !is_at_sign(text.code_unit_at(0).to_int()) {
    return false
  }
  let mut colon = -1
  for i = 1; i < len; i = i + 1 {
    let c = text.code_unit_at(i).to_int()
    if c == 0x3A {
      colon = i
      break
    }
    if is_js_ws(c) {
      return false
    }
  }
  if colon <= 1 {
    return false
  }
  is_condition_field_name(slice_str(text, 1, colon))
}

///|
#export_name("autoLaunchSummonPrefixLen")
pub fn auto_launch_summon_prefix_len(text : String) -> Int {
  let len = text.length()
  if len < 5 || !is_at_sign(text.code_unit_at(0).to_int()) {
    return -1
  }
  if !starts_with_ascii_ci(text, 1, "auto") {
    return -1
  }
  if len >= 6 && text.code_unit_at(5).to_int() == 0x3F {
    6
  } else {
    5
  }
}

///|
#export_name("checkTrailingConditionError")
pub fn check_trailing_condition_error(slice : String) -> String? {
  let len = slice.length()
  let mut pos = 0
  while pos < len && is_condition_break_char(slice.code_unit_at(pos).to_int()) {
    pos = pos + 1
  }
  if pos == 0 || pos >= len {
    return None
  }
  let mut colon = -1
  for i = pos; i < len; i = i + 1 {
    let c = slice.code_unit_at(i).to_int()
    if c == 0x3A {
      colon = i
      break
    }
    if is_js_ws(c) {
      return None
    }
  }
  if colon <= pos {
    return None
  }
  let field = slice_str(slice, pos, colon)
  if is_condition_field_name(field) || field.has_prefix("param.") {
    return Some("Invalid launch parameter value.")
  }
  if field == "mode" || field == "oneshot" {
    return Some(
      "This lifecycle option was removed. A launched Agent stays available for follow-up messages.",
    )
  }
  None
}

///|
fn is_preview_launch_field(key : String) -> Bool {
  key == "repo" ||
  key == "pwd" ||
  key == "machine" ||
  key == "model" ||
  key == "effort" ||
  key == "harness" ||
  key == "parameters" ||
  key == "goal" ||
  key == "reuse"
}

///|
fn tags_map_to_json(tags : Map[String, String]) -> String {
  let obj : Map[String, Json] = Map([])
  tags.each(fn(k, v) { obj.set(k, Json::string(v)) })
  Json::object(obj).stringify()
}

///|
fn validate_tags_map(
  tags : Map[String, String],
  has_resolved_harness : Bool,
  resolved_harness : String,
) -> TagValidationResultMbt {
  let mut err_msg = ""
  tags.each(fn(key, value) {
    if err_msg.length() > 0 {
      return
    }
    let limit = if key == "pwd" ||
      key == "repo" ||
      key == "parameters" ||
      key == "goal" {
      4000
    } else {
      160
    }
    if trim_js(value).length() == 0 ||
      value.length() > limit ||
      has_control_char(value) {
      err_msg = "Invalid launch parameter value."
    }
  })
  if err_msg.length() > 0 {
    return { ok: false, error: err_msg, normalizedJson: "" }
  }
  match tags.get("parameters") {
    Some(p_str) =>
      if p_str.length() > 0 {
        if parse_harness_param_values_map(p_str) is None {
          return {
            ok: false,
            error: "Invalid harness parameter values",
            normalizedJson: "",
          }
        }
      }
    None => ()
  }
  let has_repo = match tags.get("repo") {
    Some(r) => r.length() > 0
    None => false
  }
  let has_pwd = match tags.get("pwd") {
    Some(p) => p.length() > 0
    None => false
  }
  if has_repo && has_pwd {
    return {
      ok: false,
      error: "Choose either a repository or a directory.",
      normalizedJson: "",
    }
  }
  match tags.get("repo") {
    Some(r) =>
      if r.length() > 0 {
        match repo_summon_reference(r) {
          Some(canon) =>
            if canon != r {
              return {
                ok: false,
                error: "Use a canonical repository reference without credentials.",
                normalizedJson: "",
              }
            }
          None =>
            return {
              ok: false,
              error: "Use a canonical repository reference without credentials.",
              normalizedJson: "",
            }
        }
      }
    None => ()
  }
  match tags.get("pwd") {
    Some(p) =>
      if p.length() > 0 && !is_absolute_local_path(p) {
        return {
          ok: false,
          error: "Choose a registered absolute directory.",
          normalizedJson: "",
        }
      }
    None => ()
  }
  match tags.get("machine") {
    Some(m) =>
      if m.length() > 0 && is_machine_uuid(m) {
        tags.set("machine", "machine:" + to_ascii_lower(m))
      }
    None => ()
  }
  match tags.get("harness") {
    Some(h) =>
      if h.length() > 0 {
        if !has_resolved_harness || resolved_harness.length() == 0 {
          return { ok: false, error: "Unknown harness.", normalizedJson: "" }
        }
        tags.set("harness", resolved_harness)
      }
    None => ()
  }
  match tags.get("launch") {
    Some(l) =>
      if l.length() > 0 && l != "force" {
        return {
          ok: false,
          error: "Launch must be force.",
          normalizedJson: "",
        }
      }
    None => ()
  }
  match tags.get("reuse") {
    Some(r) =>
      if r.length() > 0 && r != "idle" && r != "any" {
        return {
          ok: false,
          error: "Reuse must be idle or any.",
          normalizedJson: "",
        }
      }
    None => ()
  }
  { ok: true, error: "", normalizedJson: tags_map_to_json(tags) }
}

///|
#export_name("validateAutoLaunchTagsJson")
pub fn validate_auto_launch_tags_json(
  tags_json : String,
  has_resolved_harness : Bool,
  resolved_harness : String,
) -> TagValidationResultMbt {
  let raw_map = match parse_json_opt(tags_json) {
    Some(Object(m)) => m
    _ =>
      return {
        ok: false,
        error: "Invalid launch parameter value.",
        normalizedJson: "",
      }
  }
  let tags : Map[String, String] = Map([])
  let mut bad = false
  raw_map.each(fn(k, v) {
    match v {
      String(s) => tags.set(k, s)
      _ => bad = true
    }
  })
  if bad {
    return {
      ok: false,
      error: "Invalid launch parameter value.",
      normalizedJson: "",
    }
  }
  validate_tags_map(tags, has_resolved_harness, resolved_harness)
}

///|
#export_name("parseAutoLaunchTagsJson")
pub fn parse_auto_launch_tags_json(
  raw_envelope : String,
  has_resolved_harness : Bool,
  resolved_harness : String,
) -> TagValidationResultMbt {
  let root = match unwrap_sentinel_envelope(raw_envelope) {
    Some(v) => v
    None =>
      return {
        ok: false,
        error: "Launch tags must be an object.",
        normalizedJson: "",
      }
  }
  if is_undefined_sentinel(root) {
    return { ok: true, error: "", normalizedJson: "{}" }
  }
  let map = match is_plain_json_object(root) {
    Some(m) => m
    None =>
      return {
        ok: false,
        error: "Launch tags must be an object.",
        normalizedJson: "",
      }
  }
  let tags : Map[String, String] = Map([])
  let mut invalid = false
  map.each(fn(k, v) {
    if invalid || is_undefined_sentinel(v) {
      return
    }
    if !is_preview_launch_field(k) {
      invalid = true
      return
    }
    match v {
      String(s) => tags.set(k, s)
      _ => invalid = true
    }
  })
  if invalid {
    return {
      ok: false,
      error: "Invalid launch parameter value.",
      normalizedJson: "",
    }
  }
  validate_tags_map(tags, has_resolved_harness, resolved_harness)
}

///|
#export_name("assignConditionFieldJson")
pub fn assign_condition_field_json(
  raw_key : String,
  raw_value : String,
  tags_json : String,
) -> AssignConditionResultMbt {
  let raw_map = match parse_json_opt(tags_json) {
    Some(Object(m)) => m
    _ =>
      return {
        ok: false,
        field: "",
        error: "Invalid harness parameters.",
        tagsJson: tags_json,
      }
  }
  let tags : Map[String, String] = Map([])
  raw_map.each(fn(k, v) {
    match v {
      String(s) => tags.set(k, s)
      _ => ()
    }
  })
  let parameter : String? = if raw_key.has_prefix("param.") {
    Some(slice_str(raw_key, 6, raw_key.length()))
  } else if raw_key == "fast" {
    Some("fast")
  } else {
    None
  }
  let field = match parameter {
    Some(_) => "parameters"
    None => raw_key
  }
  let selected_params : Map[String, String] = match tags.get("parameters") {
    Some(p_str) =>
      if p_str.length() > 0 {
        match parse_harness_param_values_map(p_str) {
          Some(m) => m
          None =>
            return {
              ok: false,
              field,
              error: "Invalid harness parameters.",
              tagsJson: tags_json,
            }
        }
      } else {
        Map([])
      }
    None => Map([])
  }
  match parameter {
    Some(param_id) => {
      if !is_harness_parameter_id_internal(param_id) {
        return {
          ok: false,
          field,
          error: "Invalid harness parameter.",
          tagsJson: tags_json,
        }
      }
      if selected_params.contains(param_id) {
        return {
          ok: false,
          field,
          error: "Each launch parameter can appear only once.",
          tagsJson: tags_json,
        }
      }
      let decoded = decode_condition_value(raw_value)
      selected_params.set(param_id, decoded)
      let p_obj : Map[String, Json] = Map([])
      selected_params.each(fn(k, v) { p_obj.set(k, Json::string(v)) })
      tags.set("parameters", Json::object(p_obj).stringify())
    }
    None => {
      if tags.contains(field) {
        return {
          ok: false,
          field,
          error: "Each launch parameter can appear only once.",
          tagsJson: tags_json,
        }
      }
      tags.set(field, decode_condition_value(raw_value))
    }
  }
  { ok: true, field, error: "", tagsJson: tags_map_to_json(tags) }
}

///|
#export_name("formatAutoLaunchMentionJson")
pub fn format_auto_launch_mention_json(
  tags_json : String,
  direct_harness_id : String,
) -> String {
  let raw_map = match parse_json_opt(tags_json) {
    Some(Object(m)) => m
    _ => Map([])
  }
  let buf = StringBuilder()
  if direct_harness_id.length() > 0 {
    buf.write_char('@')
    buf.write_string(direct_harness_id)
  } else {
    buf.write_string("@auto")
  }
  for i = 0; i < auto_launch_fields_order.length(); i = i + 1 {
    let key = auto_launch_fields_order[i]
    if key == "harness" && direct_harness_id.length() > 0 {
      continue
    }
    match raw_map.get(key) {
      Some(String(val)) =>
        if key == "parameters" {
          if val.length() > 0 {
            match parse_harness_param_values_map(val) {
              Some(pmap) =>
                pmap.each(fn(id, pval) {
                  buf.write_string(" param.")
                  buf.write_string(id)
                  buf.write_char(':')
                  buf.write_string(quote_condition_value(pval))
                })
              None => ()
            }
          }
        } else {
          let formatted_val = if key == "machine" {
            machine_launch_tag_value(val)
          } else {
            val
          }
          buf.write_char(' ')
          buf.write_string(key)
          buf.write_char(':')
          buf.write_string(quote_condition_value(formatted_val))
        }
      _ => ()
    }
  }
  buf.to_string()
}

///|
#export_name("formatHandoffMentionJson")
pub fn format_handoff_mention_json(
  source_address : String,
  tags_json : String,
  direct_harness_id : String,
  has_harness_tag : Bool,
  condition_first : Bool,
) -> String {
  let trimmed = trim_js(source_address)
  let source = if trimmed.length() > 0 &&
    is_at_sign(trimmed.code_unit_at(0).to_int()) {
    slice_str(trimmed, 1, trimmed.length())
  } else {
    trimmed
  }
  let successor = format_auto_launch_mention_json(tags_json, direct_harness_id)
  let target = if condition_first &&
    !has_harness_tag &&
    successor.has_prefix("@auto ") {
    "@" + slice_str(successor, 6, successor.length())
  } else {
    successor
  }
  "@" + source + ":handoff:" + target
}
