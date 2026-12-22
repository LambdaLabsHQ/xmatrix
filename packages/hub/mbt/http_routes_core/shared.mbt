///|
/// Shared primitives, JSON helpers, and Effect-as-Data plan types for `http_routes_core`.

///|
const MAX_SAFE_INT_D : Double = 9007199254740991.0

///|
pub(all) struct RoutePlan {
  ok : Bool
  status : Int
  code : String
  error : String
  payload_json : String
}

///|
fn plan_ok(payload_json : String, status? : Int = 200) -> RoutePlan {
  { ok: true, status, code: "", error: "", payload_json }
}

///|
fn plan_ok_obj(obj : Map[String, Json], status? : Int = 200) -> RoutePlan {
  plan_ok(Json::object(obj).stringify(), status~)
}

///|
fn plan_err(status : Int, error : String, code? : String = "") -> RoutePlan {
  let obj : Map[String, Json] = Map([])
  obj.set("error", Json::string(error))
  if code.length() > 0 {
    obj.set("code", Json::string(code))
  }
  { ok: false, status, code, error, payload_json: Json::object(obj).stringify() }
}

///|
fn plan_err_obj(
  status : Int,
  error : String,
  code : String,
  obj : Map[String, Json],
) -> RoutePlan {
  { ok: false, status, code, error, payload_json: Json::object(obj).stringify() }
}

///|
fn cu_at(s : String, i : Int) -> Int {
  s.code_unit_at(i).to_int()
}

///|
fn sub_str(s : String, start : Int, end : Int) -> String {
  let len = s.length()
  let a = if start < 0 { 0 } else if start > len { len } else { start }
  let b = if end < a { a } else if end > len { len } else { end }
  if a == 0 && b == len {
    s
  } else if b <= a {
    ""
  } else {
    s.unsafe_substring(start=a, end=b)
  }
}

///|
fn is_js_ws(c : Int) -> Bool {
  c == 0x20 ||
  (c >= 0x09 && c <= 0x0D) ||
  c == 0x00A0 ||
  c == 0xFEFF ||
  c == 0x2028 ||
  c == 0x2029 ||
  c == 0x3000
}

///|
fn trim_str(s : String) -> String {
  let len = s.length()
  let mut a = 0
  while a < len && is_js_ws(cu_at(s, a)) {
    a = a + 1
  }
  let mut b = len
  while b > a && is_js_ws(cu_at(s, b - 1)) {
    b = b - 1
  }
  sub_str(s, a, b)
}

///|
fn to_ascii_lower(s : String) -> String {
  let sb = StringBuilder()
  let len = s.length()
  for i = 0; i < len; i = i + 1 {
    let cu = cu_at(s, i)
    if cu >= 0x41 && cu <= 0x5A {
      sb.write_char(Int::unsafe_to_char(cu + 32))
    } else {
      sb.write_string(sub_str(s, i, i + 1))
    }
  }
  sb.to_string()
}

///|
fn has_control_char(s : String) -> Bool {
  let len = s.length()
  for i = 0; i < len; i = i + 1 {
    let c = cu_at(s, i)
    if (c >= 0x00 && c <= 0x1F) || (c >= 0x7F && c <= 0x9F) {
      return true
    }
  }
  false
}

///|
fn is_lower_hex_char(c : Int) -> Bool {
  (c >= 0x30 && c <= 0x39) || (c >= 0x61 && c <= 0x66)
}

///|
fn is_lower_hex_exact(s : String, expected_len : Int) -> Bool {
  if s.length() != expected_len {
    return false
  }
  for i = 0; i < expected_len; i = i + 1 {
    if !is_lower_hex_char(cu_at(s, i)) {
      return false
    }
  }
  true
}

///|
fn is_canonical_uuid(s : String) -> Bool {
  if s.length() != 36 {
    return false
  }
  for i = 0; i < 36; i = i + 1 {
    let c = cu_at(s, i)
    if i == 8 || i == 13 || i == 18 || i == 23 {
      if c != 0x2D {
        return false
      }
    } else if !is_lower_hex_char(c) {
      return false
    }
  }
  true
}

///|
fn is_ascii_digits(s : String) -> Bool {
  let len = s.length()
  if len == 0 {
    return false
  }
  for i = 0; i < len; i = i + 1 {
    let c = cu_at(s, i)
    if c < 0x30 || c > 0x39 {
      return false
    }
  }
  true
}

///|
fn is_positive_int_str(s : String) -> Bool {
  let len = s.length()
  if len == 0 || cu_at(s, 0) < 0x31 || cu_at(s, 0) > 0x39 {
    return false
  }
  for i = 1; i < len; i = i + 1 {
    let c = cu_at(s, i)
    if c < 0x30 || c > 0x39 {
      return false
    }
  }
  true
}

///|
fn parse_nonneg_int_str(s : String) -> Int64? {
  if !is_ascii_digits(s) {
    return None
  }
  let mut acc : Int64 = 0L
  let len = s.length()
  for i = 0; i < len; i = i + 1 {
    let d = (cu_at(s, i) - 0x30).to_int64()
    if acc > (9007199254740991L - d) / 10L {
      return None
    }
    acc = acc * 10L + d
  }
  Some(acc)
}

///|
fn parse_int_prefix(s : String) -> Int? {
  let trimmed = trim_str(s)
  let len = trimmed.length()
  if len == 0 {
    return None
  }
  let mut i = 0
  let mut neg = false
  let first = cu_at(trimmed, 0)
  if first == 0x2D {
    neg = true
    i = 1
  } else if first == 0x2B {
    i = 1
  }
  if i >= len || cu_at(trimmed, i) < 0x30 || cu_at(trimmed, i) > 0x39 {
    return None
  }
  let mut acc : Int64 = 0L
  while i < len {
    let c = cu_at(trimmed, i)
    if c < 0x30 || c > 0x39 {
      break
    }
    let d = (c - 0x30).to_int64()
    if acc > 214748364L {
      return None
    }
    acc = acc * 10L + d
    i = i + 1
  }
  let signed = if neg { -acc } else { acc }
  if signed < -2147483648L || signed > 2147483647L {
    return None
  }
  Some(signed.to_int())
}

///|
fn starts_with_str(s : String, prefix : String) -> Bool {
  let plen = prefix.length()
  if plen > s.length() {
    return false
  }
  for i = 0; i < plen; i = i + 1 {
    if cu_at(s, i) != cu_at(prefix, i) {
      return false
    }
  }
  true
}

///|
fn ends_with_str(s : String, suffix : String) -> Bool {
  let slen = suffix.length()
  let len = s.length()
  if slen > len {
    return false
  }
  let offset = len - slen
  for i = 0; i < slen; i = i + 1 {
    if cu_at(s, offset + i) != cu_at(suffix, i) {
      return false
    }
  }
  true
}

///|
fn split_ws_nonempty(s : String) -> Array[String] {
  let out : Array[String] = []
  let len = s.length()
  let mut i = 0
  while i < len {
    while i < len && is_js_ws(cu_at(s, i)) {
      i = i + 1
    }
    let start = i
    while i < len && !is_js_ws(cu_at(s, i)) {
      i = i + 1
    }
    if i > start {
      out.push(sub_str(s, start, i))
    }
  }
  out
}

///|
fn split_char(s : String, sep : Int) -> Array[String] {
  let out : Array[String] = []
  let len = s.length()
  let mut start = 0
  for i = 0; i < len; i = i + 1 {
    if cu_at(s, i) == sep {
      out.push(sub_str(s, start, i))
      start = i + 1
    }
  }
  out.push(sub_str(s, start, len))
  out
}

///|
fn join_strings(parts : Array[String], sep : String) -> String {
  let len = parts.length()
  if len == 0 {
    return ""
  }
  let sb = StringBuilder()
  for i = 0; i < len; i = i + 1 {
    if i > 0 {
      sb.write_string(sep)
    }
    sb.write_string(parts[i])
  }
  sb.to_string()
}

///|
fn utf8_byte_len(s : String) -> Int {
  let len = s.length()
  let mut bytes = 0
  let mut i = 0
  while i < len {
    let cu = cu_at(s, i)
    if cu < 0x80 {
      bytes = bytes + 1
      i = i + 1
    } else if cu < 0x800 {
      bytes = bytes + 2
      i = i + 1
    } else if cu >= 0xD800 && cu <= 0xDBFF && i + 1 < len {
      let next = cu_at(s, i + 1)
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
fn is_safe_int_d(n : Double) -> Bool {
  !n.is_nan() && !n.is_inf() && n.floor() == n && n >= -MAX_SAFE_INT_D && n <= MAX_SAFE_INT_D
}

///|
fn parse_json_opt(raw : String) -> Json? {
  try Some(@json.parse(raw)) catch {
    _ => None
  }
}

///|
fn parse_json_obj(raw : String) -> Map[String, Json]? {
  match parse_json_opt(raw) {
    Some(Object(m)) => Some(m)
    _ => None
  }
}

///|
fn j_get_str(m : Map[String, Json], key : String) -> String? {
  match m.get(key) {
    Some(String(s)) => Some(s)
    _ => None
  }
}

///|
fn j_get_trimmed(m : Map[String, Json], key : String) -> String {
  match j_get_str(m, key) {
    Some(s) => trim_str(s)
    None => ""
  }
}

///|
fn j_get_bool(m : Map[String, Json], key : String) -> Bool? {
  match m.get(key) {
    Some(True) => Some(true)
    Some(False) => Some(false)
    _ => None
  }
}

///|
fn j_get_num(m : Map[String, Json], key : String) -> Double? {
  match m.get(key) {
    Some(Number(n, ..)) => Some(n)
    _ => None
  }
}

///|
fn j_get_safe_int(m : Map[String, Json], key : String) -> Int64? {
  match m.get(key) {
    Some(Number(n, ..)) =>
      if is_safe_int_d(n) {
        Some(n.to_int64())
      } else {
        None
      }
    _ => None
  }
}

///|
fn j_get_obj(m : Map[String, Json], key : String) -> Map[String, Json]? {
  match m.get(key) {
    Some(Object(o)) => Some(o)
    _ => None
  }
}

///|
fn j_get_arr(m : Map[String, Json], key : String) -> Array[Json]? {
  match m.get(key) {
    Some(Array(a)) => Some(a)
    _ => None
  }
}

///|
fn j_has(m : Map[String, Json], key : String) -> Bool {
  match m.get(key) {
    Some(_) => true
    None => false
  }
}

///|
fn j_num_i64(v : Int64) -> Json {
  Json::number(v.to_double())
}

///|
fn j_num_int(v : Int) -> Json {
  Json::number(v.to_double())
}

///|
fn j_str_arr(items : Array[String]) -> Json {
  let out : Array[Json] = []
  for item in items {
    out.push(Json::string(item))
  }
  Json::array(out)
}

///|
fn has_disallowed_key(m : Map[String, Json], allowed : Array[String]) -> Bool {
  for entry in m {
    let (k, _) = entry
    let mut ok = false
    for a in allowed {
      if k == a {
        ok = true
        break
      }
    }
    if !ok {
      return true
    }
  }
  false
}

///|
fn url_encode_component(s : String) -> String {
  let hex = "0123456789ABCDEF"
  let sb = StringBuilder()
  let len = s.length()
  let mut i = 0
  while i < len {
    let cu = cu_at(s, i)
    // Unreserved URI characters per JS encodeURIComponent:
    // A-Z a-z 0-9 - _ . ! ~ * ' ( )
    let unreserved = (cu >= 0x41 && cu <= 0x5A) ||
      (cu >= 0x61 && cu <= 0x7A) ||
      (cu >= 0x30 && cu <= 0x39) ||
      cu == 0x2D ||
      cu == 0x5F ||
      cu == 0x2E ||
      cu == 0x21 ||
      cu == 0x7E ||
      cu == 0x2A ||
      cu == 0x27 ||
      cu == 0x28 ||
      cu == 0x29
    if unreserved {
      sb.write_string(sub_str(s, i, i + 1))
      i = i + 1
    } else {
      // Encode code point as UTF-8 bytes
      let mut cp = cu
      if cu >= 0xD800 && cu <= 0xDBFF && i + 1 < len {
        let lo = cu_at(s, i + 1)
        if lo >= 0xDC00 && lo <= 0xDFFF {
          cp = 0x10000 + ((cu - 0xD800) << 10) + (lo - 0xDC00)
          i = i + 2
        } else {
          i = i + 1
        }
      } else {
        i = i + 1
      }
      let bytes : Array[Int] = []
      if cp < 0x80 {
        bytes.push(cp)
      } else if cp < 0x800 {
        bytes.push(0xC0 | (cp >> 6))
        bytes.push(0x80 | (cp & 0x3F))
      } else if cp < 0x10000 {
        bytes.push(0xE0 | (cp >> 12))
        bytes.push(0x80 | ((cp >> 6) & 0x3F))
        bytes.push(0x80 | (cp & 0x3F))
      } else {
        bytes.push(0xF0 | (cp >> 18))
        bytes.push(0x80 | ((cp >> 12) & 0x3F))
        bytes.push(0x80 | ((cp >> 6) & 0x3F))
        bytes.push(0x80 | (cp & 0x3F))
      }
      for b in bytes {
        sb.write_char('%')
        let hi = (b >> 4) & 0xF
        let lo = b & 0xF
        sb.write_string(sub_str(hex, hi, hi + 1))
        sb.write_string(sub_str(hex, lo, lo + 1))
      }
    }
  }
  sb.to_string()
}

///|
fn first_ws_subprotocol_ticket(
  upgrade_header : String,
  protocol_header : String,
  prefix : String,
  expected_err : String,
) -> RoutePlan {
  let parts = split_char(protocol_header, 0x2C)
  let first = if parts.length() > 0 { trim_str(parts[0]) } else { "" }
  if upgrade_header != "websocket" || !starts_with_str(first, prefix) {
    return plan_err(426, expected_err)
  }
  let out : Map[String, Json] = Map([])
  out.set("ticket", Json::string(sub_str(first, prefix.length(), first.length())))
  plan_ok_obj(out)
}
