///|
/// Shared JSON, string, and Effect-as-Data helpers for `runtime_transport_tail`.

///|
const MAX_SAFE_INT_D : Double = 9007199254740991.0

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
fn trim_start_str(s : String) -> String {
  let len = s.length()
  let mut a = 0
  while a < len && is_js_ws(cu_at(s, a)) {
    a = a + 1
  }
  sub_str(s, a, len)
}

///|
fn trim_end_char(s : String, target : Int) -> String {
  let mut b = s.length()
  while b > 0 && cu_at(s, b - 1) == target {
    b = b - 1
  }
  sub_str(s, 0, b)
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
fn is_lower_hex_exact(s : String, expected_len : Int) -> Bool {
  if s.length() != expected_len {
    return false
  }
  for i = 0; i < expected_len; i = i + 1 {
    let c = cu_at(s, i)
    let ok = (c >= 0x30 && c <= 0x39) || (c >= 0x61 && c <= 0x66)
    if !ok {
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
fn parse_nonneg_int_str(s : String) -> Int64? {
  if !is_ascii_digits(s) {
    return None
  }
  let mut acc : Int64 = 0L
  for i = 0; i < s.length(); i = i + 1 {
    let d = (cu_at(s, i) - 0x30).to_int64()
    if acc > (9007199254740991L - d) / 10L {
      return None
    }
    acc = acc * 10L + d
  }
  Some(acc)
}

///|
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
fn parse_json_arr(raw : String) -> Array[Json]? {
  match parse_json_opt(raw) {
    Some(Array(a)) => Some(a)
    _ => None
  }
}

///|
fn obj_get(obj : Map[String, Json], key : String) -> Json? {
  obj.get(key)
}

///|
fn obj_str(obj : Map[String, Json], key : String) -> String? {
  match obj.get(key) {
    Some(String(s)) => Some(s)
    _ => None
  }
}

///|
fn obj_str_or(obj : Map[String, Json], key : String, fallback : String) -> String {
  match obj.get(key) {
    Some(String(s)) => s
    _ => fallback
  }
}

///|
fn obj_trimmed_nonempty(obj : Map[String, Json], key : String) -> String? {
  match obj.get(key) {
    Some(String(s)) => {
      let t = trim_str(s)
      if t.length() > 0 {
        Some(t)
      } else {
        None
      }
    }
    _ => None
  }
}

///|
fn obj_bool(obj : Map[String, Json], key : String) -> Bool? {
  match obj.get(key) {
    Some(True) => Some(true)
    Some(False) => Some(false)
    _ => None
  }
}

///|
fn obj_bool_or(obj : Map[String, Json], key : String, fallback : Bool) -> Bool {
  match obj_bool(obj, key) {
    Some(b) => b
    None => fallback
  }
}

///|
fn obj_num(obj : Map[String, Json], key : String) -> Double? {
  match obj.get(key) {
    Some(Number(n, ..)) => Some(n)
    _ => None
  }
}

///|
fn obj_arr(obj : Map[String, Json], key : String) -> Array[Json]? {
  match obj.get(key) {
    Some(Array(a)) => Some(a)
    _ => None
  }
}

///|
fn obj_obj(obj : Map[String, Json], key : String) -> Map[String, Json]? {
  match obj.get(key) {
    Some(Object(m)) => Some(m)
    _ => None
  }
}

///|
fn is_safe_int_double(n : Double) -> Bool {
  !n.is_nan() &&
  !n.is_inf() &&
  n >= -MAX_SAFE_INT_D &&
  n <= MAX_SAFE_INT_D &&
  n.floor() == n
}

///|
fn obj_safe_int(obj : Map[String, Json], key : String) -> Int? {
  match obj_num(obj, key) {
    Some(n) =>
      if is_safe_int_double(n) && n >= -2147483648.0 && n <= 2147483647.0 {
        Some(n.to_int())
      } else {
        None
      }
    None => None
  }
}

///|
fn j_str(s : String) -> Json {
  Json::string(s)
}

///|
fn j_bool(b : Bool) -> Json {
  Json::boolean(b)
}

///|
fn j_int(n : Int) -> Json {
  Json::number(n.to_double())
}

///|
fn j_num(n : Double) -> Json {
  Json::number(n)
}

///|
fn j_obj(m : Map[String, Json]) -> Json {
  Json::object(m)
}

///|
fn j_arr(a : Array[Json]) -> Json {
  Json::array(a)
}

///|
fn json_arr_to_str_array(arr : Array[Json]) -> Array[String] {
  let out : Array[String] = []
  for item in arr {
    match item {
      String(s) => out.push(s)
      _ => ()
    }
  }
  out
}

///|
fn index_of_char(s : String, target : Int, from : Int) -> Int {
  let len = s.length()
  for i = from; i < len; i = i + 1 {
    if cu_at(s, i) == target {
      return i
    }
  }
  -1
}

///|
fn split_by_char(s : String, sep : Int) -> Array[String] {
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
fn join_strings(items : Array[String], sep : String) -> String {
  let sb = StringBuilder()
  for i = 0; i < items.length(); i = i + 1 {
    if i > 0 {
      sb.write_string(sep)
    }
    sb.write_string(items[i])
  }
  sb.to_string()
}

///|
fn clone_map(m : Map[String, Json]) -> Map[String, Json] {
  let out : Map[String, Json] = Map([])
  for k, v in m {
    out.set(k, v)
  }
  out
}

///|
fn starts_with(s : String, prefix : String) -> Bool {
  if s.length() < prefix.length() {
    return false
  }
  sub_str(s, 0, prefix.length()) == prefix
}

///|
fn ends_with(s : String, suffix : String) -> Bool {
  if s.length() < suffix.length() {
    return false
  }
  sub_str(s, s.length() - suffix.length(), s.length()) == suffix
}

///|
fn collapse_whitespace(s : String) -> String {
  let sb = StringBuilder()
  let len = s.length()
  let mut in_ws = false
  let mut started = false
  for i = 0; i < len; i = i + 1 {
    let c = cu_at(s, i)
    if is_js_ws(c) {
      if started {
        in_ws = true
      }
    } else {
      if in_ws {
        sb.write_char(' ')
        in_ws = false
      }
      sb.write_string(sub_str(s, i, i + 1))
      started = true
    }
  }
  sb.to_string()
}
