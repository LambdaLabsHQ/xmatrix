///|
const SENTINEL_KEY : String = "\u0000$xm"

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
fn is_ascii_alpha(c : Int) -> Bool {
  is_ascii_lower(c) || is_ascii_upper(c)
}

///|
fn is_ascii_alnum(c : Int) -> Bool {
  is_ascii_alpha(c) || is_ascii_digit(c)
}

///|
fn is_ascii_word(c : Int) -> Bool {
  is_ascii_alnum(c) || c == 0x5F
}

///|
fn is_lower_hex(c : Int) -> Bool {
  is_ascii_digit(c) || (c >= 0x61 && c <= 0x66)
}

///|
fn ascii_lower_char(c : Int) -> Int {
  if is_ascii_upper(c) {
    c + 32
  } else {
    c
  }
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
fn to_ascii_lower(s : String) -> String {
  let len = s.length()
  let mut needs = false
  for i = 0; i < len; i = i + 1 {
    if is_ascii_upper(s.code_unit_at(i).to_int()) {
      needs = true
      break
    }
  }
  if !needs {
    return s
  }
  let buf = StringBuilder()
  for i = 0; i < len; i = i + 1 {
    let c = s.code_unit_at(i).to_int()
    if is_ascii_upper(c) {
      buf.write_char(Int::unsafe_to_char(c + 32))
    } else {
      buf.write_string(slice_str(s, i, i + 1))
    }
  }
  buf.to_string()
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
fn has_unicode_cc(s : String) -> Bool {
  let len = s.length()
  for i = 0; i < len; i = i + 1 {
    let c = s.code_unit_at(i).to_int()
    if c < 0x20 || (c >= 0x7F && c <= 0x9F) {
      return true
    }
  }
  false
}

///|
fn starts_with_at(s : String, pos : Int, needle : String) -> Bool {
  let nlen = needle.length()
  if pos < 0 || pos + nlen > s.length() {
    return false
  }
  for i = 0; i < nlen; i = i + 1 {
    if s.code_unit_at(pos + i) != needle.code_unit_at(i) {
      return false
    }
  }
  true
}

///|
fn starts_with_ci_at(s : String, pos : Int, needle_lower : String) -> Bool {
  let nlen = needle_lower.length()
  if pos < 0 || pos + nlen > s.length() {
    return false
  }
  for i = 0; i < nlen; i = i + 1 {
    if ascii_lower_char(s.code_unit_at(pos + i).to_int()) !=
      needle_lower.code_unit_at(i).to_int() {
      return false
    }
  }
  true
}

///|
fn find_sub(s : String, needle : String, from : Int) -> Int {
  let slen = s.length()
  let nlen = needle.length()
  if nlen == 0 {
    return from
  }
  let limit = slen - nlen
  for i = from; i <= limit; i = i + 1 {
    if starts_with_at(s, i, needle) {
      return i
    }
  }
  -1
}

///|
fn codepoint_count(s : String) -> Int {
  let len = s.length()
  let mut i = 0
  let mut count = 0
  while i < len {
    let c = s.code_unit_at(i).to_int()
    if c >= 0xD800 && c <= 0xDBFF && i + 1 < len {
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
fn codepoint_slice(s : String, max_cps : Int) -> String {
  let len = s.length()
  let mut i = 0
  let mut count = 0
  while i < len && count < max_cps {
    let c = s.code_unit_at(i).to_int()
    if c >= 0xD800 && c <= 0xDBFF && i + 1 < len {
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
  slice_str(s, 0, i)
}

///|
fn normalize_lf(s : String) -> String {
  let len = s.length()
  let mut has_cr = false
  for i = 0; i < len; i = i + 1 {
    if s.code_unit_at(i) == '\r' {
      has_cr = true
      break
    }
  }
  if !has_cr {
    return s
  }
  let buf = StringBuilder()
  let mut i = 0
  while i < len {
    let c = s.code_unit_at(i)
    if c == '\r' {
      buf.write_char('\n')
      if i + 1 < len && s.code_unit_at(i + 1) == '\n' {
        i = i + 2
      } else {
        i = i + 1
      }
    } else {
      buf.write_string(slice_str(s, i, i + 1))
      i = i + 1
    }
  }
  buf.to_string()
}

///|
fn bytewise_cmp(a : String, b : String) -> Int {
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
  if alen < blen {
    -1
  } else if alen > blen {
    1
  } else {
    0
  }
}

///|
fn parse_json_opt(raw : String) -> Json? {
  if raw.length() == 0 {
    return None
  }
  try @json.parse(raw) catch {
    _ => None
  } noraise {
    v => Some(v)
  }
}

///|
fn is_sentinel_kind(j : Json, kind : String) -> Bool {
  match j {
    Object(m) =>
      if m.length() == 1 {
        match m.get(SENTINEL_KEY) {
          Some(String(k)) => k == kind
          _ => false
        }
      } else {
        false
      }
    _ => false
  }
}

///|
fn is_any_sentinel(j : Json) -> Bool {
  match j {
    Object(m) => m.length() == 1 && m.contains(SENTINEL_KEY)
    _ => false
  }
}

///|
fn unwrap_sentinel_root(raw : String) -> Json? {
  match parse_json_opt(raw) {
    Some(Object(m)) =>
      match m.get("v") {
        Some(v) => Some(v)
        None => None
      }
    _ => None
  }
}

///|
fn as_plain_obj(j : Json) -> Map[String, Json]? {
  if is_any_sentinel(j) {
    return None
  }
  match j {
    Object(m) => Some(m)
    _ => None
  }
}

///|
fn get_opt_str(m : Map[String, Json], key : String) -> String? {
  match m.get(key) {
    Some(String(s)) => Some(s)
    _ => None
  }
}

///|
fn is_undef_or_null(j : Json?) -> Bool {
  match j {
    None => true
    Some(Null) => true
    Some(v) => is_sentinel_kind(v, "u")
  }
}

///|
fn is_safe_int_double(d : Double) -> Bool {
  if d != d {
    return false
  }
  let max_safe = 9007199254740991.0
  if d > max_safe || d < -max_safe {
    return false
  }
  d.floor() == d
}

///|
fn is_ascii_punct(c : Int) -> Bool {
  (c >= 0x21 && c <= 0x2F) ||
  (c >= 0x3A && c <= 0x40) ||
  (c >= 0x5B && c <= 0x60) ||
  (c >= 0x7B && c <= 0x7E)
}
