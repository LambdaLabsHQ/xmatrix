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
  let len = s.length()
  let buf = StringBuilder()
  let mut changed = false
  for i = 0; i < len; i = i + 1 {
    let c = s.code_unit_at(i).to_int()
    if c >= 0x41 && c <= 0x5A {
      changed = true
      buf.write_char(Int::unsafe_to_char(c + 32))
    } else {
      buf.write_string(slice_str(s, i, i + 1))
    }
  }
  if changed {
    buf.to_string()
  } else {
    s
  }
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
fn str_index_of(s : String, needle : String, from : Int) -> Int {
  let slen = s.length()
  let nlen = needle.length()
  let start = if from < 0 { 0 } else { from }
  if nlen == 0 {
    return if start <= slen { start } else { -1 }
  }
  if start + nlen > slen {
    return -1
  }
  let limit = slen - nlen
  for i = start; i <= limit; i = i + 1 {
    let mut matched = true
    for j = 0; j < nlen; j = j + 1 {
      if s.code_unit_at(i + j) != needle.code_unit_at(j) {
        matched = false
        break
      }
    }
    if matched {
      return i
    }
  }
  -1
}

///|
fn is_ascii_digit(c : Int) -> Bool {
  c >= 0x30 && c <= 0x39
}

///|
fn is_ascii_hex(c : Int) -> Bool {
  is_ascii_digit(c) || (c >= 0x61 && c <= 0x66) || (c >= 0x41 && c <= 0x46)
}

///|
fn is_ascii_alpha(c : Int) -> Bool {
  (c >= 0x61 && c <= 0x7A) || (c >= 0x41 && c <= 0x5A)
}

///|
fn is_finite_double(x : Double) -> Bool {
  !x.is_nan() && !x.is_inf()
}

///|
fn js_round(x : Double) -> Double {
  (x + 0.5).floor()
}

///|
fn round_to(value : Double, digits : Int) -> Double {
  let mut factor = 1.0
  for _i = 0; _i < digits; _i = _i + 1 {
    factor = factor * 10.0
  }
  js_round(value * factor) / factor
}

///|
fn compare_str_code_units(a : String, b : String) -> Int {
  let alen = a.length()
  let blen = b.length()
  let n = if alen < blen { alen } else { blen }
  for i = 0; i < n; i = i + 1 {
    let ca = a.code_unit_at(i).to_int()
    let cb = b.code_unit_at(i).to_int()
    if ca != cb {
      return if ca < cb { -1 } else { 1 }
    }
  }
  if alen == blen {
    0
  } else if alen < blen {
    -1
  } else {
    1
  }
}

///|
fn compare_str_locale_like(a : String, b : String) -> Int {
  let cmp = compare_str_code_units(to_ascii_lower(a), to_ascii_lower(b))
  if cmp != 0 {
    cmp
  } else {
    compare_str_code_units(a, b)
  }
}

///|
fn is_sentinel_obj(m : Map[String, Json]) -> Bool {
  m.length() == 1 && m.contains("\u0000$xm")
}

///|
fn is_undef_sentinel(j : Json) -> Bool {
  match j {
    Object(m) =>
      if m.length() == 1 {
        match m.get("\u0000$xm") {
          Some(String("u")) => true
          _ => false
        }
      } else {
        false
      }
    _ => false
  }
}

///|
fn parse_sentinel_root(raw : String) -> Json? {
  if raw.length() == 0 {
    return None
  }
  let parsed : Json = @json.parse(raw) catch { _ => return None }
  match parsed {
    Object(m) =>
      match m.get("v") {
        Some(v) => if is_undef_sentinel(v) { None } else { Some(v) }
        None => None
      }
    _ => None
  }
}

///|
fn as_plain_obj(j : Json) -> Map[String, Json]? {
  match j {
    Object(m) => if is_sentinel_obj(m) { None } else { Some(m) }
    _ => None
  }
}

///|
fn obj_get_str(m : Map[String, Json], key : String) -> String? {
  match m.get(key) {
    Some(String(s)) => Some(s)
    _ => None
  }
}

///|
fn obj_get_num(m : Map[String, Json], key : String) -> Double? {
  match m.get(key) {
    Some(Number(n, ..)) => if is_finite_double(n) { Some(n) } else { None }
    _ => None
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
fn obj_get_arr(m : Map[String, Json], key : String) -> Array[Json]? {
  match m.get(key) {
    Some(Array(arr)) => Some(arr)
    _ => None
  }
}

///|
fn obj_get_obj(m : Map[String, Json], key : String) -> Map[String, Json]? {
  match m.get(key) {
    Some(v) => as_plain_obj(v)
    None => None
  }
}

///|
fn json_opt_str(v : String?) -> Json {
  match v {
    Some(s) => Json::string(s)
    None => Json::null()
  }
}

///|
fn json_opt_num(v : Double?) -> Json {
  match v {
    Some(n) => Json::number(n)
    None => Json::null()
  }
}

///|
fn json_opt_bool(v : Bool?) -> Json {
  match v {
    Some(b) => Json::boolean(b)
    None => Json::null()
  }
}


///|
fn format_num_clean(n : Double) -> String {
  let rounded = js_round(n)
  if (n - rounded).abs() < 0.0000001 && n.abs() < 9007199254740991.0 {
    rounded.to_int64().to_string()
  } else {
    n.to_string()
  }
}

///|
fn strip_leading_at(s : String) -> String {
  if s.length() > 0 {
    let c = s.code_unit_at(0).to_int()
    if c == 0x40 || c == 0xFF20 {
      return slice_str(s, 1, s.length())
    }
  }
  s
}

///|
fn parse_positive_int_digits(s : String, start : Int, end : Int) -> Int? {
  if end <= start || end - start > 9 {
    return None
  }
  let first = s.code_unit_at(start).to_int()
  if first < 0x31 || first > 0x39 {
    return None
  }
  let mut acc = 0
  for i = start; i < end; i = i + 1 {
    let c = s.code_unit_at(i).to_int()
    if !is_ascii_digit(c) {
      return None
    }
    acc = acc * 10 + (c - 0x30)
  }
  Some(acc)
}
