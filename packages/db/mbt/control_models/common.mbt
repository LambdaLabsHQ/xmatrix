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
fn is_ascii_hex_lower(c : Int) -> Bool {
  is_ascii_digit(c) || (c >= 0x61 && c <= 0x66)
}

///|
fn is_ascii_hex_any(c : Int) -> Bool {
  is_ascii_hex_lower(c) || (c >= 0x41 && c <= 0x46)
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
fn str_contains(haystack : String, needle : String) -> Bool {
  let hlen = haystack.length()
  let nlen = needle.length()
  if nlen == 0 {
    return true
  }
  if nlen > hlen {
    return false
  }
  let limit = hlen - nlen
  for i = 0; i <= limit; i = i + 1 {
    let mut matched = true
    for j = 0; j < nlen; j = j + 1 {
      if haystack.code_unit_at(i + j) != needle.code_unit_at(j) {
        matched = false
        break
      }
    }
    if matched {
      return true
    }
  }
  false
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
fn is_finite(v : Double) -> Bool {
  v - v == 0.0
}

///|
fn is_hex_lower_64(s : String) -> Bool {
  if s.length() != 64 {
    return false
  }
  for i = 0; i < 64; i = i + 1 {
    if !is_ascii_hex_lower(s.code_unit_at(i).to_int()) {
      return false
    }
  }
  true
}

///|
fn is_uuid_36(s : String) -> Bool {
  if s.length() != 36 {
    return false
  }
  for i = 0; i < 36; i = i + 1 {
    let c = s.code_unit_at(i).to_int()
    if i == 8 || i == 13 || i == 18 || i == 23 {
      if c != 0x2D {
        return false
      }
    } else if !is_ascii_hex_any(c) {
      return false
    }
  }
  true
}

///|
fn is_digits_1_to_20(s : String) -> Bool {
  let len = s.length()
  if len < 1 || len > 20 {
    return false
  }
  for i = 0; i < len; i = i + 1 {
    if !is_ascii_digit(s.code_unit_at(i).to_int()) {
      return false
    }
  }
  true
}

///|
fn snake_case_ascii(field : String) -> String {
  let len = field.length()
  let buf = StringBuilder(capacity=len + 4)
  for i = 0; i < len; i = i + 1 {
    let c = field.code_unit_at(i).to_int()
    if c >= 0x41 && c <= 0x5A {
      buf.write_char('_')
      buf.write_char(Int::unsafe_to_char(c + 32))
    } else {
      buf.write_string(slice_str(field, i, i + 1))
    }
  }
  buf.to_string()
}

///|
fn parse_json_obj(raw : String) -> Map[String, Json]? {
  if raw.length() == 0 {
    return None
  }
  let parsed = @json.parse(raw) catch { _ => return None }
  match parsed {
    Object(m) => Some(m)
    _ => None
  }
}

///|
fn parse_json_arr(raw : String) -> Array[Json]? {
  if raw.length() == 0 {
    return None
  }
  let parsed = @json.parse(raw) catch { _ => return None }
  match parsed {
    Array(a) => Some(a)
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
fn json_has_non_null(m : Map[String, Json], key : String) -> Bool {
  match m.get(key) {
    Some(Null) | None => false
    Some(_) => true
  }
}

///|
fn arr_contains_str(arr : Array[String], value : String) -> Bool {
  for i = 0; i < arr.length(); i = i + 1 {
    if arr[i] == value {
      return true
    }
  }
  false
}

///|
fn fixed_contains_str(arr : FixedArray[String], value : String) -> Bool {
  for i = 0; i < arr.length(); i = i + 1 {
    if arr[i] == value {
      return true
    }
  }
  false
}

///|
fn str_compare_lex(a : String, b : String) -> Int {
  let alen = a.length()
  let blen = b.length()
  let min_len = if alen < blen { alen } else { blen }
  for i = 0; i < min_len; i = i + 1 {
    let ca = a.code_unit_at(i).to_int()
    let cb = b.code_unit_at(i).to_int()
    if ca < cb {
      return -1
    }
    if ca > cb {
      return 1
    }
  }
  if alen < blen { -1 } else if alen > blen { 1 } else { 0 }
}

///|
fn sort_strings_lex(arr : Array[String]) -> Array[String] {
  let out : Array[String] = []
  for i = 0; i < arr.length(); i = i + 1 {
    out.push(arr[i])
  }
  out.sort_by(str_compare_lex)
  out
}

///|
pub(all) struct ControlGateResult {
  ok : Bool
  error_code : String?
  error_status : Int
  error_message : String?
  detail_json : String?
}

///|
fn gate_ok() -> ControlGateResult {
  {
    ok: true,
    error_code: None,
    error_status: 200,
    error_message: None,
    detail_json: None,
  }
}

///|
fn gate_err(
  code : String,
  status : Int,
  message : String,
  detail_json? : String? = None,
) -> ControlGateResult {
  {
    ok: false,
    error_code: Some(code),
    error_status: status,
    error_message: Some(message),
    detail_json,
  }
}
