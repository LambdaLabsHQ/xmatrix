///|
pub(all) struct GateError {
  ok : Bool
  code : String
  status : Int32
  message : String
  retryable : Bool
}

///|
pub(all) struct JsonGateResult {
  ok : Bool
  json : String
  code : String
  status : Int32
  message : String
  retryable : Bool
}

///|
fn gate_ok() -> GateError {
  { ok: true, code: "", status: 200, message: "", retryable: false }
}

///|
fn gate_err(
  code : String,
  status : Int32,
  message : String,
  retryable? : Bool = false,
) -> GateError {
  { ok: false, code, status, message, retryable }
}

///|
fn jgate_ok(json : String) -> JsonGateResult {
  { ok: true, json, code: "", status: 200, message: "", retryable: false }
}

///|
fn jgate_err(
  code : String,
  status : Int32,
  message : String,
  retryable? : Bool = false,
) -> JsonGateResult {
  { ok: false, json: "", code, status, message, retryable }
}

///|
fn is_js_ws(c : Int) -> Bool {
  c == 0x20 ||
  c == 0x09 ||
  c == 0x0A ||
  c == 0x0D ||
  c == 0x0B ||
  c == 0x0C ||
  c == 0xA0 ||
  c == 0x1680 ||
  c == 0x2028 ||
  c == 0x2029 ||
  c == 0x202F ||
  c == 0x205F ||
  c == 0x3000 ||
  c == 0xFEFF ||
  (c >= 0x2000 && c <= 0x200A)
}

///|
fn is_ascii_digit(c : Int) -> Bool {
  c >= 0x30 && c <= 0x39
}

///|
fn is_ascii_alpha(c : Int) -> Bool {
  (c >= 0x41 && c <= 0x5A) || (c >= 0x61 && c <= 0x7A)
}

///|
fn is_ascii_alnum(c : Int) -> Bool {
  is_ascii_digit(c) || is_ascii_alpha(c)
}

///|
fn is_ascii_hex_lower(c : Int) -> Bool {
  is_ascii_digit(c) || (c >= 0x61 && c <= 0x66)
}

///|
fn is_ident_char(c : Int) -> Bool {
  is_ascii_alnum(c) || c == 0x5F || c == 0x2D
}

///|
fn is_word_char(c : Int) -> Bool {
  is_ascii_alnum(c) || c == 0x5F
}

///|
fn has_control_char(s : String) -> Bool {
  let len = s.length()
  for i = 0; i < len; i = i + 1 {
    let c = s.code_unit_at(i).to_int()
    if c <= 0x1F || c == 0x7F {
      return true
    }
  }
  false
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
fn ascii_to_lower(s : String) -> String {
  let len = s.length()
  let buf = StringBuilder(capacity=len)
  for i = 0; i < len; i = i + 1 {
    let c = s.code_unit_at(i).to_int()
    if c >= 0x41 && c <= 0x5A {
      buf.write_char(Int::unsafe_to_char(c + 32))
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
fn str_ends_with(s : String, suffix : String) -> Bool {
  let slen = suffix.length()
  let len = s.length()
  if len < slen {
    return false
  }
  let offset = len - slen
  for i = 0; i < slen; i = i + 1 {
    if s.code_unit_at(offset + i) != suffix.code_unit_at(i) {
      return false
    }
  }
  true
}

///|
fn utf8_byte_len(s : String) -> Int {
  let len = s.length()
  let mut bytes = 0
  let mut i = 0
  while i < len {
    let c = s.code_unit_at(i).to_int()
    if c < 0x80 {
      bytes = bytes + 1
      i = i + 1
    } else if c < 0x800 {
      bytes = bytes + 2
      i = i + 1
    } else if c >= 0xD800 && c <= 0xDBFF && i + 1 < len {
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
fn is_safe_int(v : Double) -> Bool {
  v == v &&
  v >= -9007199254740991.0 &&
  v <= 9007199254740991.0 &&
  v.floor() == v
}

///|
fn is_hex_lower_n(s : String, n : Int) -> Bool {
  if s.length() != n {
    return false
  }
  for i = 0; i < n; i = i + 1 {
    if !is_ascii_hex_lower(s.code_unit_at(i).to_int()) {
      return false
    }
  }
  true
}

///|
fn is_uuid_lower_36(s : String) -> Bool {
  if s.length() != 36 {
    return false
  }
  for i = 0; i < 36; i = i + 1 {
    let c = s.code_unit_at(i).to_int()
    if i == 8 || i == 13 || i == 18 || i == 23 {
      if c != 0x2D {
        return false
      }
    } else if !is_ascii_hex_lower(c) {
      return false
    }
  }
  true
}

///|
fn is_pos_int_digits(s : String, max_len : Int) -> Bool {
  let len = s.length()
  if len < 1 || len > max_len {
    return false
  }
  let c0 = s.code_unit_at(0).to_int()
  if c0 < 0x31 || c0 > 0x39 {
    return false
  }
  for i = 1; i < len; i = i + 1 {
    if !is_ascii_digit(s.code_unit_at(i).to_int()) {
      return false
    }
  }
  true
}

///|
let mbt_json_sentinel_key : String = "\u0000$xm"

///|
fn is_sentinel_obj(m : Map[String, Json]) -> Bool {
  m.length() == 1 && m.contains(mbt_json_sentinel_key)
}

///|
fn clean_sentinel_json(v : Json) -> Json {
  match v {
    Object(m) => {
      if is_sentinel_obj(m) {
        return v
      }
      let out : Map[String, Json] = Map([])
      for k, val in m {
        match val {
          Object(sub) =>
            if sub.length() == 1 && sub.get(mbt_json_sentinel_key) == Some(jstr("u")) {
              continue
            } else {
              out[k] = clean_sentinel_json(val)
            }
          _ => out[k] = clean_sentinel_json(val)
        }
      }
      jobj(out)
    }
    Array(a) => jarr(a.map(clean_sentinel_json))
    _ => v
  }
}

///|
fn parse_json_any(raw : String) -> Json? {
  if raw.length() == 0 {
    return None
  }
  let parsed = @json.parse(raw) catch { _ => return None }
  let unwrapped = match parsed {
    Object(env) =>
      if env.length() == 1 {
        match env.get("v") {
          Some(inner) => inner
          None => parsed
        }
      } else {
        parsed
      }
    _ => parsed
  }
  match unwrapped {
    Object(m) =>
      if is_sentinel_obj(m) {
        None
      } else {
        Some(clean_sentinel_json(unwrapped))
      }
    _ => Some(clean_sentinel_json(unwrapped))
  }
}

///|
fn parse_json_obj(raw : String) -> Map[String, Json]? {
  match parse_json_any(raw) {
    Some(Object(m)) => Some(m)
    _ => None
  }
}

///|
fn parse_json_arr(raw : String) -> Array[Json]? {
  match parse_json_any(raw) {
    Some(Array(a)) => Some(a)
    _ => None
  }
}

///|
fn json_get_str(m : Map[String, Json], key : String) -> String? {
  match m.get(key) {
    Some(String(s)) => Some(s)
    _ => None
  }
}

///|
fn json_get_nonempty_trimmed(m : Map[String, Json], key : String) -> String? {
  match json_get_str(m, key) {
    Some(s) => {
      let t = trim_js(s)
      if t.length() > 0 { Some(t) } else { None }
    }
    None => None
  }
}

///|
fn json_get_bool(m : Map[String, Json], key : String) -> Bool {
  match m.get(key) {
    Some(True) => true
    _ => false
  }
}

///|
fn json_get_num(m : Map[String, Json], key : String) -> Double? {
  match m.get(key) {
    Some(Number(n, ..)) => Some(n)
    _ => None
  }
}

///|
fn json_get_obj(m : Map[String, Json], key : String) -> Map[String, Json]? {
  match m.get(key) {
    Some(Object(o)) => Some(o)
    _ => None
  }
}

///|
fn json_get_arr(m : Map[String, Json], key : String) -> Array[Json]? {
  match m.get(key) {
    Some(Array(a)) => Some(a)
    _ => None
  }
}

///|
fn json_as_str(v : Json?) -> String {
  match v {
    Some(String(s)) => s
    Some(Number(n, ..)) =>
      if is_safe_int(n) {
        n.to_int64().to_string()
      } else {
        n.to_string()
      }
    Some(True) => "true"
    Some(False) => "false"
    _ => ""
  }
}

///|
fn json_as_num(v : Json?) -> Double? {
  match v {
    Some(Number(n, ..)) => Some(n)
    Some(String(s)) => parse_double_ascii(trim_js(s))
    _ => None
  }
}

///|
fn parse_double_ascii(s : String) -> Double? {
  let len = s.length()
  if len == 0 {
    return None
  }
  let mut idx = 0
  let mut neg = false
  let first = s.code_unit_at(0).to_int()
  if first == 0x2D {
    neg = true
    idx = 1
  } else if first == 0x2B {
    idx = 1
  }
  if idx >= len {
    return None
  }
  let mut val = 0.0
  let mut digits = 0
  while idx < len {
    let c = s.code_unit_at(idx).to_int()
    if !is_ascii_digit(c) {
      return None
    }
    val = val * 10.0 + (c - 0x30).to_double()
    digits = digits + 1
    idx = idx + 1
  }
  if digits == 0 {
    None
  } else if neg {
    Some(-val)
  } else {
    Some(val)
  }
}

///|
fn json_is_truthy_str(v : Json?) -> String? {
  match v {
    Some(String(s)) => if s.length() > 0 { Some(s) } else { None }
    Some(Number(n, ..)) =>
      if n != 0.0 && n == n {
        Some(json_as_str(v))
      } else {
        None
      }
    Some(True) => Some("true")
    _ => None
  }
}

///|
fn sort_strings_asc(arr : Array[String]) -> Unit {
  arr.sort_by(fn(a, b) {
    if a < b { -1 } else if a > b { 1 } else { 0 }
  })
}

///|
fn dedupe_sorted_strings(items : Array[String]) -> Array[String] {
  let seen : Map[String, Bool] = Map([])
  let out : Array[String] = []
  for item in items {
    if !seen.contains(item) {
      seen[item] = true
      out.push(item)
    }
  }
  sort_strings_asc(out)
  out
}

///|
fn dedupe_preserve_order(items : Array[String]) -> Array[String] {
  let seen : Map[String, Bool] = Map([])
  let out : Array[String] = []
  for item in items {
    if !seen.contains(item) {
      seen[item] = true
      out.push(item)
    }
  }
  out
}

///|
fn jstr(s : String) -> Json {
  Json::string(s)
}

///|
fn jnum(v : Double) -> Json {
  Json::number(v)
}

///|
fn jbool(v : Bool) -> Json {
  Json::boolean(v)
}

///|
fn jobj(m : Map[String, Json]) -> Json {
  Json::object(m)
}

///|
fn jarr(a : Array[Json]) -> Json {
  Json::array(a)
}

///|
fn jnull() -> Json {
  Json::null()
}
