///|
/// Shared string, UTF-8, validation, and JSON helpers for `agent_ports`.

///|
const MAX_SAFE_INT_DOUBLE : Double = 9007199254740991.0

///|
fn is_js_ws(c : Int) -> Bool {
  c == 0x20 ||
  c == 0x09 ||
  c == 0x0A ||
  c == 0x0D ||
  c == 0x0B ||
  c == 0x0C ||
  c == 0xA0 ||
  c == 0xFEFF ||
  c == 0x2028 ||
  c == 0x2029 ||
  (c >= 0x2000 && c <= 0x200A) ||
  c == 0x3000
}

///|
fn is_control_char(c : Int) -> Bool {
  (c >= 0x00 && c <= 0x1F) || (c >= 0x7F && c <= 0x9F)
}

///|
fn is_ascii_digit(c : Int) -> Bool {
  c >= 0x30 && c <= 0x39
}

///|
fn is_ascii_lower(c : Int) -> Bool {
  c >= 0x61 && c <= 0x7A
}

///|
fn is_ascii_upper(c : Int) -> Bool {
  c >= 0x41 && c <= 0x5A
}

///|
fn is_ascii_alnum(c : Int) -> Bool {
  is_ascii_lower(c) || is_ascii_upper(c) || is_ascii_digit(c)
}

///|
fn slice_str(s : String, start : Int, end : Int) -> String {
  let len = s.length()
  let a = if start < 0 { 0 } else if start > len { len } else { start }
  let b = if end < a { a } else if end > len { len } else { end }
  if a == 0 && b == len {
    s
  } else {
    s.unsafe_substring(start=a, end=b)
  }
}

///|
fn trim_js(s : String) -> String {
  let len = s.length()
  let mut start = 0
  while start < len && is_js_ws(s.code_unit_at(start).to_int()) {
    start = start + 1
  }
  let mut end = len
  while end > start && is_js_ws(s.code_unit_at(end - 1).to_int()) {
    end = end - 1
  }
  slice_str(s, start, end)
}

///|
fn to_ascii_lower(s : String) -> String {
  let buf = StringBuilder()
  let len = s.length()
  for i = 0; i < len; i = i + 1 {
    let cu = s.code_unit_at(i).to_int()
    if cu >= 0x41 && cu <= 0x5A {
      buf.write_char(Int::unsafe_to_char(cu + 32))
    } else {
      buf.write_string(slice_str(s, i, i + 1))
    }
  }
  buf.to_string()
}

///|
fn str_starts_with(s : String, prefix : String) -> Bool {
  let plen = prefix.length()
  if s.length() < plen {
    return false
  }
  for i = 0; i < plen; i = i + 1 {
    if s.code_unit_at(i) != prefix.code_unit_at(i) {
      return false
    }
  }
  true
}

///|
fn str_has_whitespace(s : String) -> Bool {
  let len = s.length()
  for i = 0; i < len; i = i + 1 {
    if is_js_ws(s.code_unit_at(i).to_int()) {
      return true
    }
  }
  false
}

///|
fn str_has_control_char(s : String) -> Bool {
  let len = s.length()
  for i = 0; i < len; i = i + 1 {
    if is_control_char(s.code_unit_at(i).to_int()) {
      return true
    }
  }
  false
}

///|
/// Counts Unicode code points (matching JS `[...value].length`), combining
/// valid UTF-16 surrogate pairs into one code point.
fn unicode_code_point_count(s : String) -> Int {
  let len = s.length()
  let mut count = 0
  let mut i = 0
  while i < len {
    let cu = s.code_unit_at(i).to_int()
    if cu >= 0xD800 && cu <= 0xDBFF && i + 1 < len {
      let next = s.code_unit_at(i + 1).to_int()
      if next >= 0xDC00 && next <= 0xDFFF {
        i = i + 2
        count = count + 1
        continue
      }
    }
    i = i + 1
    count = count + 1
  }
  count
}

///|
/// Exact UTF-8 byte length of a UTF-16 JS string (matching TextEncoder / protocol utf8ByteLength).
fn utf8_byte_length(s : String) -> Int {
  let len = s.length()
  let mut bytes = 0
  let mut i = 0
  while i < len {
    let cu = s.code_unit_at(i).to_int()
    if cu < 0x80 {
      bytes = bytes + 1
      i = i + 1
    } else if cu < 0x800 {
      bytes = bytes + 2
      i = i + 1
    } else if cu >= 0xD800 && cu <= 0xDBFF && i + 1 < len {
      let next = s.code_unit_at(i + 1).to_int()
      if next >= 0xDC00 && next <= 0xDFFF {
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
fn bounded_text_str(value : String, limit : Int) -> Bool {
  let len = value.length()
  len > 0 && len <= limit && value == trim_js(value)
}

///|
fn bounded_single_line_str(value : String, limit : Int) -> Bool {
  value.length() > 0 &&
  value == trim_js(value) &&
  unicode_code_point_count(value) <= limit &&
  !str_has_control_char(value)
}

///|
fn is_valid_card_request_id(s : String) -> Bool {
  let len = s.length()
  if len < 1 || len > 160 {
    return false
  }
  for i = 0; i < len; i = i + 1 {
    let c = s.code_unit_at(i).to_int()
    if !is_ascii_alnum(c) && c != 0x5F && c != 0x2D {
      return false
    }
  }
  true
}

///|
fn is_valid_activity_message_id(s : String) -> Bool {
  let len = s.length()
  if len < 1 || len > 160 {
    return false
  }
  for i = 0; i < len; i = i + 1 {
    let c = s.code_unit_at(i).to_int()
    if !is_ascii_alnum(c) && c != 0x2E && c != 0x5F && c != 0x2D {
      return false
    }
  }
  true
}

///|
fn sanitize_parameter_label(label : String) -> String {
  let buf = StringBuilder()
  let len = label.length()
  for i = 0; i < len; i = i + 1 {
    let cu = label.code_unit_at(i).to_int()
    if cu == 0x40 || cu == 0xFF20 || cu == 0x60 || cu == 0x0D || cu == 0x0A {
      buf.write_char(' ')
    } else {
      buf.write_string(slice_str(label, i, i + 1))
    }
  }
  let trimmed = trim_js(buf.to_string())
  if trimmed.length() > 0 {
    trimmed
  } else {
    "The agent"
  }
}

///|
fn replace_at_signs_fullwidth(s : String) -> String {
  let buf = StringBuilder()
  let len = s.length()
  for i = 0; i < len; i = i + 1 {
    let cu = s.code_unit_at(i).to_int()
    if cu == 0x40 || cu == 0xFF20 {
      buf.write_char('\u{FE6B}')
    } else {
      buf.write_string(slice_str(s, i, i + 1))
    }
  }
  buf.to_string()
}

///|
fn is_finite_double(n : Double) -> Bool {
  !n.is_nan() && !n.is_inf()
}

///|
fn is_safe_integer_double(n : Double) -> Bool {
  is_finite_double(n) &&
  n.floor() == n &&
  n >= -MAX_SAFE_INT_DOUBLE &&
  n <= MAX_SAFE_INT_DOUBLE
}

///|
fn is_safe_nonneg_int_double(n : Double) -> Bool {
  is_safe_integer_double(n) && n >= 0.0
}

///|
fn is_safe_pos_int_double(n : Double) -> Bool {
  is_safe_integer_double(n) && n >= 1.0
}

///|
fn is_live_agent_status_str(status : String) -> Bool {
  status == "online" || status == "busy" || status == "idle"
}

///|
fn is_active_working_verb(verb : String) -> Bool {
  verb == "reading" ||
  verb == "thinking" ||
  verb == "editing" ||
  verb == "writing" ||
  verb == "tool" ||
  verb == "waiting"
}

///|
fn parse_json_safe(raw : String) -> Json? {
  try @json.parse(raw) catch {
    _ => None
  } noraise {
    val => Some(val)
  }
}

///|
fn parse_json_obj(raw : String) -> Map[String, Json]? {
  match parse_json_safe(raw) {
    Some(Object(map)) => Some(map)
    _ => None
  }
}

///|
fn parse_json_arr(raw : String) -> Array[Json]? {
  match parse_json_safe(raw) {
    Some(Array(arr)) => Some(arr)
    _ => None
  }
}

///|
fn json_get_str(obj : Map[String, Json], key : String) -> String? {
  match obj.get(key) {
    Some(String(s)) => Some(s)
    _ => None
  }
}

///|
fn json_get_trimmed_nonempty(obj : Map[String, Json], key : String) -> String? {
  match json_get_str(obj, key) {
    Some(s) => {
      let t = trim_js(s)
      if t.length() > 0 { Some(t) } else { None }
    }
    None => None
  }
}

///|
fn json_get_num(obj : Map[String, Json], key : String) -> Double? {
  match obj.get(key) {
    Some(Number(n, ..)) => if is_finite_double(n) { Some(n) } else { None }
    _ => None
  }
}

///|
fn json_get_bool(obj : Map[String, Json], key : String) -> Bool? {
  match obj.get(key) {
    Some(True) => Some(true)
    Some(False) => Some(false)
    _ => None
  }
}

///|
fn json_get_obj(obj : Map[String, Json], key : String) -> Map[String, Json]? {
  match obj.get(key) {
    Some(Object(m)) => Some(m)
    _ => None
  }
}

///|
fn json_is_absent_or_null(obj : Map[String, Json], key : String) -> Bool {
  match obj.get(key) {
    None => true
    Some(Null) => true
    _ => false
  }
}

///|
fn json_num(n : Double) -> Json {
  Json::number(n)
}

///|
fn json_int(n : Int) -> Json {
  Json::number(n.to_double())
}

///|
fn json_str(s : String) -> Json {
  Json::string(s)
}

///|
fn json_bool(b : Bool) -> Json {
  Json::boolean(b)
}

///|
fn json_obj(m : Map[String, Json]) -> Json {
  Json::object(m)
}

///|
fn json_arr(a : Array[Json]) -> Json {
  Json::array(a)
}

///|
fn json_stringify(j : Json) -> String {
  j.stringify()
}

///|
fn map_set_opt_str(m : Map[String, Json], key : String, v : String?) -> Unit {
  match v {
    Some(s) => m[key] = json_str(s)
    None => ()
  }
}

///|
fn map_set_nonempty_str(m : Map[String, Json], key : String, v : String) -> Unit {
  if v.length() > 0 {
    m[key] = json_str(v)
  }
}

///|
fn map_set_opt_num(
  m : Map[String, Json],
  key : String,
  has_v : Bool,
  v : Double,
) -> Unit {
  if has_v {
    m[key] = json_num(v)
  }
}

///|
fn map_set_opt_int(
  m : Map[String, Json],
  key : String,
  has_v : Bool,
  v : Int,
) -> Unit {
  if has_v {
    m[key] = json_int(v)
  }
}

///|
fn map_set_opt_bool(
  m : Map[String, Json],
  key : String,
  has_v : Bool,
  v : Bool,
) -> Unit {
  if has_v {
    m[key] = json_bool(v)
  }
}

///|
fn to_fixed_str_array(arr : Array[String]) -> FixedArray[String] {
  FixedArray::from_array(arr)
}

///|
fn fixed_str_contains(arr : FixedArray[String], target : String) -> Bool {
  for i = 0; i < arr.length(); i = i + 1 {
    if arr[i] == target {
      return true
    }
  }
  false
}

///|
fn merge_unique_strings(
  base : FixedArray[String],
  extra : FixedArray[String],
) -> FixedArray[String] {
  if extra.length() == 0 {
    return base
  }
  let seen : Map[String, Bool] = Map([])
  let out : Array[String] = []
  for i = 0; i < base.length(); i = i + 1 {
    let s = base[i]
    if !seen.contains(s) {
      seen[s] = true
      out.push(s)
    }
  }
  for i = 0; i < extra.length(); i = i + 1 {
    let s = extra[i]
    if !seen.contains(s) {
      seen[s] = true
      out.push(s)
    }
  }
  to_fixed_str_array(out)
}

///|
fn json_keys_all_allowed(
  obj : Map[String, Json],
  allowed : FixedArray[String],
) -> Bool {
  for k, _ in obj {
    if !fixed_str_contains(allowed, k) {
      return false
    }
  }
  true
}

///|
fn truncate_str(s : String, max_len : Int) -> String {
  if s.length() <= max_len {
    s
  } else {
    slice_str(s, 0, max_len)
  }
}
