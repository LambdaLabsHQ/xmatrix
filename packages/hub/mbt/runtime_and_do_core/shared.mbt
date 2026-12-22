///|
/// Shared string, UTF-8, numeric, and JSON helpers for `runtime_and_do_core`.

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
fn utf8_byte_length(s : String) -> Int {
  let len = s.length()
  let mut total = 0
  let mut i = 0
  while i < len {
    let cu = s.code_unit_at(i).to_int()
    if cu < 0x80 {
      total = total + 1
    } else if cu < 0x800 {
      total = total + 2
    } else if cu >= 0xD800 && cu <= 0xDBFF && i + 1 < len {
      let next = s.code_unit_at(i + 1).to_int()
      if next >= 0xDC00 && next <= 0xDFFF {
        total = total + 4
        i = i + 1
      } else {
        total = total + 3
      }
    } else {
      total = total + 3
    }
    i = i + 1
  }
  total
}

///|
fn normalize_lf_trim(s : String) -> String {
  let buf = StringBuilder()
  let len = s.length()
  let mut i = 0
  while i < len {
    let cu = s.code_unit_at(i).to_int()
    if cu == 0x0D {
      buf.write_char('\n')
      if i + 1 < len && s.code_unit_at(i + 1).to_int() == 0x0A {
        i = i + 1
      }
    } else {
      buf.write_string(slice_str(s, i, i + 1))
    }
    i = i + 1
  }
  trim_js(buf.to_string())
}

///|
fn is_safe_integer_double(v : Double) -> Bool {
  if v != v {
    return false
  }
  if v < -MAX_SAFE_INT_DOUBLE || v > MAX_SAFE_INT_DOUBLE {
    return false
  }
  v.trunc() == v
}

///|
fn bounded_id_str(raw : String, max_len : Int) -> String? {
  let trimmed = trim_js(raw)
  if trimmed.length() == 0 || trimmed.length() > max_len {
    None
  } else {
    Some(trimmed)
  }
}

///|
fn bounded_principal_id_str(raw : String) -> String? {
  let trimmed = trim_js(raw)
  if trimmed.length() == 0 || utf8_byte_length(trimmed) > 200 {
    None
  } else {
    Some(trimmed)
  }
}

///|
fn parse_json_opt(raw : String) -> Json? {
  try @json.parse(raw) catch {
    _ => None
  } noraise {
    v => Some(v)
  }
}

///|
fn parse_json_obj(raw : String) -> Map[String, Json]? {
  match parse_json_opt(raw) {
    Some(Json::Object(m)) => Some(m)
    _ => None
  }
}

///|
fn parse_json_arr(raw : String) -> Array[Json]? {
  match parse_json_opt(raw) {
    Some(Json::Array(a)) => Some(a)
    _ => None
  }
}

///|
fn json_str_opt(m : Map[String, Json], key : String) -> String? {
  match m.get(key) {
    Some(Json::String(s)) => Some(s)
    _ => None
  }
}

///|
fn json_nonempty_str(m : Map[String, Json], key : String) -> String? {
  match m.get(key) {
    Some(Json::String(s)) => {
      let t = trim_js(s)
      if t.length() > 0 { Some(t) } else { None }
    }
    _ => None
  }
}

///|
fn json_bool_opt(m : Map[String, Json], key : String) -> Bool? {
  match m.get(key) {
    Some(Json::True) => Some(true)
    Some(Json::False) => Some(false)
    _ => None
  }
}

///|
fn json_bool_or(m : Map[String, Json], key : String, fallback : Bool) -> Bool {
  match json_bool_opt(m, key) {
    Some(b) => b
    None => fallback
  }
}

///|
fn json_num_opt(m : Map[String, Json], key : String) -> Double? {
  match m.get(key) {
    Some(Json::Number(n, ..)) => Some(n)
    _ => None
  }
}

///|
fn json_safe_int_opt(m : Map[String, Json], key : String) -> Double? {
  match json_num_opt(m, key) {
    Some(n) => if is_safe_integer_double(n) { Some(n) } else { None }
    None => None
  }
}

///|
fn json_obj_opt(m : Map[String, Json], key : String) -> Map[String, Json]? {
  match m.get(key) {
    Some(Json::Object(o)) => Some(o)
    _ => None
  }
}

///|
fn json_arr_opt(m : Map[String, Json], key : String) -> Array[Json]? {
  match m.get(key) {
    Some(Json::Array(a)) => Some(a)
    _ => None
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
fn j_num(n : Double) -> Json {
  Json::number(n)
}

///|
fn j_int(n : Int) -> Json {
  Json::number(n.to_double())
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
fn to_json_str(v : Json) -> String {
  v.stringify()
}

///|
fn copy_json_obj(m : Map[String, Json]) -> Map[String, Json] {
  let out : Map[String, Json] = Map([])
  m.each(fn(k, v) { out[k] = v })
  out
}

///|
fn is_exact_keys(m : Map[String, Json], expected : Array[String]) -> Bool {
  if m.length() != expected.length() {
    return false
  }
  for k in expected {
    if !m.contains(k) {
      return false
    }
  }
  true
}

///|
fn str_array_contains(arr : Array[String], needle : String) -> Bool {
  for item in arr {
    if item == needle {
      return true
    }
  }
  false
}

///|
fn pow2_int(exp : Int) -> Int {
  let mut r = 1
  for i = 0; i < exp; i = i + 1 {
    r = r * 2
  }
  r
}

///|
fn int_min(a : Int, b : Int) -> Int {
  if a < b { a } else { b }
}

///|
fn int_max(a : Int, b : Int) -> Int {
  if a > b { a } else { b }
}

///|
fn double_max(a : Double, b : Double) -> Double {
  if a > b { a } else { b }
}

///|
fn double_min(a : Double, b : Double) -> Double {
  if a < b { a } else { b }
}
