///|
/// Core string, UTF-8, JSON, and canonicalization utilities shared across all
/// `message_authority` MoonBit modules.
/// Every helper here is intentionally lean and used by production code paths.

///|
pub(all) struct MbtAuthorityDecision {
  ok : Bool
  code : String
  status : Int
  message : String
  retryable : Bool
  reason : String?
  detailsJson : String?
  payloadJson : String
}

///|
fn ok_decision(payload_json : String) -> MbtAuthorityDecision {
  {
    ok: true,
    code: "",
    status: 200,
    message: "",
    retryable: false,
    reason: None,
    detailsJson: None,
    payloadJson: payload_json,
  }
}

///|
fn err_decision(
  code : String,
  status : Int,
  message : String,
  retryable? : Bool = false,
  reason? : String? = None,
  details_json? : String? = None,
) -> MbtAuthorityDecision {
  {
    ok: false,
    code,
    status,
    message,
    retryable,
    reason,
    detailsJson: details_json,
    payloadJson: "",
  }
}

///|
fn cu_at(s : String, i : Int) -> Int {
  s.code_unit_at(i).to_int()
}

///|
fn slice_str(s : String, start : Int, end : Int) -> String {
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
  c == 0x1680 ||
  (c >= 0x2000 && c <= 0x200A) ||
  c == 0x2028 ||
  c == 0x2029 ||
  c == 0x202F ||
  c == 0x205F ||
  c == 0x3000 ||
  c == 0xFEFF
}

///|
fn trim_js(s : String) -> String {
  let len = s.length()
  let mut start = 0
  while start < len && is_js_ws(cu_at(s, start)) {
    start = start + 1
  }
  let mut end = len
  while end > start && is_js_ws(cu_at(s, end - 1)) {
    end = end - 1
  }
  slice_str(s, start, end)
}

///|
fn ascii_lower(s : String) -> String {
  let len = s.length()
  let mut changed = false
  for i = 0; i < len; i = i + 1 {
    let c = cu_at(s, i)
    if c >= 65 && c <= 90 {
      changed = true
      break
    }
  }
  if !changed {
    return s
  }
  let sb = StringBuilder()
  for i = 0; i < len; i = i + 1 {
    let c = cu_at(s, i)
    if c >= 65 && c <= 90 {
      sb.write_char(Int::unsafe_to_char(c + 32))
    } else {
      sb.write_string(slice_str(s, i, i + 1))
    }
  }
  sb.to_string()
}

///|
fn starts_with_str(s : String, prefix : String) -> Bool {
  let plen = prefix.length()
  if s.length() < plen {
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
fn starts_with_ci(s : String, prefix_lower : String) -> Bool {
  let plen = prefix_lower.length()
  if s.length() < plen {
    return false
  }
  for i = 0; i < plen; i = i + 1 {
    let mut c = cu_at(s, i)
    if c >= 65 && c <= 90 {
      c = c + 32
    }
    if c != cu_at(prefix_lower, i) {
      return false
    }
  }
  true
}

///|
fn index_of_str(s : String, needle : String, from_idx : Int) -> Int {
  let slen = s.length()
  let nlen = needle.length()
  if nlen == 0 {
    return if from_idx < 0 { 0 } else if from_idx > slen { slen } else { from_idx }
  }
  if nlen > slen {
    return -1
  }
  let start = if from_idx < 0 { 0 } else { from_idx }
  let limit = slen - nlen
  for i = start; i <= limit; i = i + 1 {
    let mut ok = true
    for j = 0; j < nlen; j = j + 1 {
      if cu_at(s, i + j) != cu_at(needle, j) {
        ok = false
        break
      }
    }
    if ok {
      return i
    }
  }
  -1
}

///|
fn collapse_ws_to_space(s : String) -> String {
  let len = s.length()
  let sb = StringBuilder()
  let mut in_ws = false
  for i = 0; i < len; i = i + 1 {
    let c = cu_at(s, i)
    if is_js_ws(c) {
      if !in_ws {
        sb.write_char(' ')
        in_ws = true
      }
    } else {
      in_ws = false
      sb.write_string(slice_str(s, i, i + 1))
    }
  }
  sb.to_string()
}

///|
/// Exact UTF-8 byte length matching TextEncoder / Buffer.byteLength on UTF-16 JS strings.
/// Handles surrogate pairs (4 bytes), lone surrogates (3 bytes as U+FFFD), and BMP ranges.
fn utf8_byte_len(s : String) -> Int {
  let len = s.length()
  let mut bytes = 0
  let mut i = 0
  while i < len {
    let c = cu_at(s, i)
    if c < 0x80 {
      bytes = bytes + 1
      i = i + 1
    } else if c < 0x800 {
      bytes = bytes + 2
      i = i + 1
    } else if c >= 0xD800 && c <= 0xDBFF && i + 1 < len {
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
fn is_safe_int_double(d : Double) -> Bool {
  if d.is_nan() || d.is_inf() {
    return false
  }
  let floored = d.floor()
  if floored != d {
    return false
  }
  d >= -9007199254740991.0 && d <= 9007199254740991.0
}

///|
fn is_nonneg_safe_int(d : Double) -> Bool {
  is_safe_int_double(d) && d >= 0.0
}

///|
fn parse_finite_double(raw : String) -> Double? {
  let t = trim_js(raw)
  if t.length() == 0 {
    return Some(0.0)
  }
  let mut norm = t
  if cu_at(norm, 0) == 0x2B {
    norm = slice_str(norm, 1, norm.length())
    if norm.length() == 0 {
      return None
    }
  }
  // Strip redundant leading zeros before digits (e.g. "007" -> "7") so JSON number grammar matches JS Number().
  let neg = cu_at(norm, 0) == 0x2D
  let start = if neg { 1 } else { 0 }
  let mut nz = start
  while nz + 1 < norm.length() &&
    cu_at(norm, nz) == 0x30 &&
    cu_at(norm, nz + 1) >= 0x30 &&
    cu_at(norm, nz + 1) <= 0x39 {
    nz = nz + 1
  }
  if nz > start {
    let body = slice_str(norm, nz, norm.length())
    norm = if neg { "-" + body } else { body }
  }
  match parse_json_safe(norm) {
    Some(Number(n, ..)) => if n.is_nan() || n.is_inf() { None } else { Some(n) }
    _ => None
  }
}

///|
fn parse_json_safe(raw : String) -> Json? {
  if raw.length() == 0 {
    return None
  }
  try {
    Some(@json.parse(raw))
  } catch {
    _ => None
  }
}

///|
fn as_json_obj(j : Json?) -> Map[String, Json]? {
  match j {
    Some(Object(m)) => Some(m)
    _ => None
  }
}

///|
fn parse_json_obj(raw : String) -> Map[String, Json]? {
  as_json_obj(parse_json_safe(raw))
}

///|
fn as_json_arr(j : Json?) -> Array[Json]? {
  match j {
    Some(Array(a)) => Some(a)
    _ => None
  }
}

///|
fn parse_json_arr(raw : String) -> Array[Json]? {
  as_json_arr(parse_json_safe(raw))
}

///|
fn obj_get(m : Map[String, Json], key : String) -> Json? {
  m.get(key)
}

///|
fn obj_has_key(m : Map[String, Json], key : String) -> Bool {
  m.contains(key)
}

///|
fn obj_get_str(m : Map[String, Json], key : String) -> String? {
  match m.get(key) {
    Some(String(s)) => Some(s)
    _ => None
  }
}

///|
fn obj_get_trimmed_str(m : Map[String, Json], key : String) -> String? {
  match obj_get_str(m, key) {
    Some(s) => {
      let t = trim_js(s)
      if t.length() > 0 { Some(t) } else { None }
    }
    None => None
  }
}

///|
fn obj_get_bool(m : Map[String, Json], key : String) -> Bool? {
  match m.get(key) {
    Some(True) => Some(true)
    Some(False) => Some(false)
    _ => None
  }
}

///|
fn obj_get_bool_or(m : Map[String, Json], key : String, fallback : Bool) -> Bool {
  match obj_get_bool(m, key) {
    Some(b) => b
    None => fallback
  }
}

///|
fn obj_get_num(m : Map[String, Json], key : String) -> Double? {
  match m.get(key) {
    Some(Number(n, ..)) => Some(n)
    _ => None
  }
}

///|
fn obj_get_obj(m : Map[String, Json], key : String) -> Map[String, Json]? {
  match m.get(key) {
    Some(Object(sub)) => Some(sub)
    _ => None
  }
}

///|
fn obj_get_arr(m : Map[String, Json], key : String) -> Array[Json]? {
  match m.get(key) {
    Some(Array(arr)) => Some(arr)
    _ => None
  }
}

///|
fn obj_is_truthy(m : Map[String, Json], key : String) -> Bool {
  match m.get(key) {
    None => false
    Some(Null) => false
    Some(False) => false
    Some(String(s)) => s.length() > 0
    Some(Number(n, ..)) => n != 0.0 && !n.is_nan()
    _ => true
  }
}

///|
fn copy_obj_map(src : Map[String, Json]) -> Map[String, Json] {
  let out : Map[String, Json] = Map([])
  src.each(fn(k, v) { out.set(k, v) })
  out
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
fn json_num(n : Double) -> Json {
  Json::number(n)
}

///|
fn json_int(n : Int) -> Json {
  Json::number(n.to_double())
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
fn stringify_json(j : Json) -> String {
  j.stringify()
}

///|
/// Deterministic lexicographically key-sorted JSON serialization for semantic
/// equality comparisons (matching `canonicalJson` in `relay-v2-primitives.ts`).
fn canonical_json_str(j : Json) -> String {
  let sb = StringBuilder()
  write_canonical_json(j, sb)
  sb.to_string()
}

///|
fn write_canonical_json(j : Json, sb : StringBuilder) -> Unit {
  match j {
    Null => sb.write_string("null")
    True => sb.write_string("true")
    False => sb.write_string("false")
    Number(_, ..) => sb.write_string(j.stringify())
    String(_) => sb.write_string(j.stringify())
    Array(items) => {
      sb.write_char('[')
      for i = 0; i < items.length(); i = i + 1 {
        if i > 0 {
          sb.write_char(',')
        }
        write_canonical_json(items[i], sb)
      }
      sb.write_char(']')
    }
    Object(map) => {
      let keys : Array[String] = []
      map.each(fn(k, _) { keys.push(k) })
      keys.sort()
      sb.write_char('{')
      for i = 0; i < keys.length(); i = i + 1 {
        if i > 0 {
          sb.write_char(',')
        }
        let k = keys[i]
        sb.write_string(Json::string(k).stringify())
        sb.write_char(':')
        match map.get(k) {
          Some(v) => write_canonical_json(v, sb)
          None => sb.write_string("null")
        }
      }
      sb.write_char('}')
    }
  }
}

///|
fn validate_bounded_text_opt(
  raw : Json?,
  field : String,
  max_bytes : Int,
) -> Result[String, MbtAuthorityDecision] {
  match raw {
    Some(String(s)) => {
      let normalized = trim_js(s)
      if normalized.length() == 0 || utf8_byte_len(normalized) > max_bytes {
        Err(err_decision("invalid_command", 400, field + " is invalid"))
      } else {
        Ok(normalized)
      }
    }
    _ => Err(err_decision("invalid_command", 400, field + " is invalid"))
  }
}

///|
fn str_array_to_fixed(arr : Array[String]) -> FixedArray[String] {
  FixedArray::makei(arr.length(), fn(i) { arr[i] })
}

///|
fn json_str_array(items : Array[String]) -> Json {
  let out : Array[Json] = []
  for i = 0; i < items.length(); i = i + 1 {
    out.push(json_str(items[i]))
  }
  json_arr(out)
}
