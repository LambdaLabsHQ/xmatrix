///|
let max_safe_int_f : Double = 9007199254740991.0

///|
let min_safe_int_f : Double = -9007199254740991.0

///|
let sentinel_key : String = "\u{0000}$xm"

///|
fn is_safe_int(n : Double) -> Bool {
  !n.is_nan() &&
  !n.is_inf() &&
  n >= min_safe_int_f &&
  n <= max_safe_int_f &&
  n.trunc() == n
}

///|
fn is_non_neg_safe_int(n : Double) -> Bool {
  is_safe_int(n) && n >= 0.0
}

///|
fn is_pos_safe_int(n : Double) -> Bool {
  is_safe_int(n) && n >= 1.0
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
fn slice_str(s : String, start : Int, end : Int) -> String {
  if start == 0 && end == s.length() {
    s
  } else {
    s.unsafe_substring(start~, end~)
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
fn utf8_byte_length(s : String) -> Int {
  let len = s.length()
  let mut bytes = 0
  let mut i = 0
  while i < len {
    let cu = s.code_unit_at(i).to_int()
    if cu < 0x80 {
      bytes = bytes + 1
    } else if cu < 0x800 {
      bytes = bytes + 2
    } else if cu >= 0xD800 && cu <= 0xDBFF && i + 1 < len {
      let next = s.code_unit_at(i + 1).to_int()
      if next >= 0xDC00 && next <= 0xDFFF {
        bytes = bytes + 4
        i = i + 1
      } else {
        bytes = bytes + 3
      }
    } else {
      bytes = bytes + 3
    }
    i = i + 1
  }
  bytes
}

///|
fn is_lowercase_sha256(s : String) -> Bool {
  if s.length() != 64 {
    return false
  }
  for i = 0; i < 64; i = i + 1 {
    let c = s.code_unit_at(i).to_int()
    let ok = (c >= 0x30 && c <= 0x39) || (c >= 0x61 && c <= 0x66)
    if !ok {
      return false
    }
  }
  true
}

///|
fn has_cc_control(s : String) -> Bool {
  let len = s.length()
  for i = 0; i < len; i = i + 1 {
    let c = s.code_unit_at(i).to_int()
    if c <= 0x1F || (c >= 0x7F && c <= 0x9F) {
      return true
    }
  }
  false
}

///|
fn is_undefined_sentinel(j : Json) -> Bool {
  match j {
    Object(m) =>
      match m.get(sentinel_key) {
        Some(String("u")) => true
        _ => false
      }
    _ => false
  }
}

///|
fn is_plain_json_object(j : Json) -> Map[String, Json]? {
  match j {
    Object(m) => if m.contains(sentinel_key) { None } else { Some(m) }
    _ => None
  }
}

///|
fn parse_sentinel_root(raw : String) -> Json? {
  match (try Some(@json.parse(raw)) catch { _ => None }) {
    Some(Object(m)) => m.get("v")
    _ => None
  }
}

///|
fn get_opt_defined(m : Map[String, Json], key : String) -> Json? {
  match m.get(key) {
    None => None
    Some(v) => if is_undefined_sentinel(v) { None } else { Some(v) }
  }
}

///|
fn parse_ascii_digits(s : String, start : Int, count : Int) -> Int {
  let mut acc = 0
  for i = 0; i < count; i = i + 1 {
    let c = s.code_unit_at(start + i).to_int()
    if c < 0x30 || c > 0x39 {
      return -1
    }
    acc = acc * 10 + (c - 0x30)
  }
  acc
}

///|
fn is_leap_year(y : Int) -> Bool {
  (y % 4 == 0 && y % 100 != 0) || y % 400 == 0
}

///|
fn days_in_month(y : Int, m : Int) -> Int {
  if m == 2 {
    if is_leap_year(y) { 29 } else { 28 }
  } else if m == 4 || m == 6 || m == 9 || m == 11 {
    30
  } else {
    31
  }
}

///|
fn is_iso_timestamp_str(s : String) -> Bool {
  let len = s.length()
  if len < 10 || len > 64 {
    return false
  }
  if s.code_unit_at(4).to_int() != 0x2D || s.code_unit_at(7).to_int() != 0x2D {
    return false
  }
  let year = parse_ascii_digits(s, 0, 4)
  let month = parse_ascii_digits(s, 5, 2)
  let day = parse_ascii_digits(s, 8, 2)
  if year < 0 || month < 1 || month > 12 || day < 1 || day > days_in_month(year, month) {
    return false
  }
  if len == 10 {
    return true
  }
  let sep = s.code_unit_at(10).to_int()
  if sep != 0x54 && sep != 0x74 && sep != 0x20 {
    return false
  }
  if len < 16 || s.code_unit_at(13).to_int() != 0x3A {
    return false
  }
  let hour = parse_ascii_digits(s, 11, 2)
  let minute = parse_ascii_digits(s, 14, 2)
  if hour < 0 || hour > 23 || minute < 0 || minute > 59 {
    return false
  }
  let mut pos = 16
  if pos < len && s.code_unit_at(pos).to_int() == 0x3A {
    if pos + 3 > len {
      return false
    }
    let sec = parse_ascii_digits(s, pos + 1, 2)
    if sec < 0 || sec > 59 {
      return false
    }
    pos = pos + 3
    if pos < len && s.code_unit_at(pos).to_int() == 0x2E {
      pos = pos + 1
      let frac_start = pos
      while pos < len {
        let c = s.code_unit_at(pos).to_int()
        if c >= 0x30 && c <= 0x39 {
          pos = pos + 1
        } else {
          break
        }
      }
      if pos == frac_start {
        return false
      }
    }
  }
  if pos == len {
    return true
  }
  let tz = s.code_unit_at(pos).to_int()
  if tz == 0x5A || tz == 0x7A {
    return pos + 1 == len
  }
  if tz == 0x2B || tz == 0x2D {
    let rem = len - pos - 1
    if rem == 5 && s.code_unit_at(pos + 3).to_int() == 0x3A {
      let tzh = parse_ascii_digits(s, pos + 1, 2)
      let tzm = parse_ascii_digits(s, pos + 4, 2)
      return tzh >= 0 && tzh <= 23 && tzm >= 0 && tzm <= 59
    }
    if rem == 4 {
      let tzh = parse_ascii_digits(s, pos + 1, 2)
      let tzm = parse_ascii_digits(s, pos + 3, 2)
      return tzh >= 0 && tzh <= 23 && tzm >= 0 && tzm <= 59
    }
  }
  false
}

///|
fn upper_hex_char(nibble : Int) -> Char {
  if nibble < 10 {
    Int::unsafe_to_char(0x30 + nibble)
  } else {
    Int::unsafe_to_char(0x41 + (nibble - 10))
  }
}

///|
fn lower_hex_char(nibble : Int) -> Char {
  if nibble < 10 {
    Int::unsafe_to_char(0x30 + nibble)
  } else {
    Int::unsafe_to_char(0x61 + (nibble - 10))
  }
}

///|
fn write_pct_byte(buf : StringBuilder, b : Int) -> Unit {
  buf.write_char('%')
  buf.write_char(upper_hex_char((b >> 4) & 0xF))
  buf.write_char(upper_hex_char(b & 0xF))
}

///|
fn is_uri_component_unreserved(c : Int) -> Bool {
  (c >= 0x41 && c <= 0x5A) ||
  (c >= 0x61 && c <= 0x7A) ||
  (c >= 0x30 && c <= 0x39) ||
  c == 0x2D ||
  c == 0x5F ||
  c == 0x2E ||
  c == 0x21 ||
  c == 0x7E ||
  c == 0x2A ||
  c == 0x27 ||
  c == 0x28 ||
  c == 0x29
}

///|
fn encode_uri_component(s : String) -> String {
  let buf = StringBuilder()
  let len = s.length()
  let mut i = 0
  while i < len {
    let cu = s.code_unit_at(i).to_int()
    if cu < 0x80 {
      if is_uri_component_unreserved(cu) {
        buf.write_char(Int::unsafe_to_char(cu))
      } else {
        write_pct_byte(buf, cu)
      }
    } else if cu < 0x800 {
      write_pct_byte(buf, 0xC0 | (cu >> 6))
      write_pct_byte(buf, 0x80 | (cu & 0x3F))
    } else if cu >= 0xD800 && cu <= 0xDBFF {
      if i + 1 < len {
        let next = s.code_unit_at(i + 1).to_int()
        if next >= 0xDC00 && next <= 0xDFFF {
          let cp = 0x10000 + ((cu - 0xD800) << 10) + (next - 0xDC00)
          write_pct_byte(buf, 0xF0 | (cp >> 18))
          write_pct_byte(buf, 0x80 | ((cp >> 12) & 0x3F))
          write_pct_byte(buf, 0x80 | ((cp >> 6) & 0x3F))
          write_pct_byte(buf, 0x80 | (cp & 0x3F))
          i = i + 1
        } else {
          write_pct_byte(buf, 0xEF)
          write_pct_byte(buf, 0xBF)
          write_pct_byte(buf, 0xBD)
        }
      } else {
        write_pct_byte(buf, 0xEF)
        write_pct_byte(buf, 0xBF)
        write_pct_byte(buf, 0xBD)
      }
    } else if cu >= 0xDC00 && cu <= 0xDFFF {
      write_pct_byte(buf, 0xEF)
      write_pct_byte(buf, 0xBF)
      write_pct_byte(buf, 0xBD)
    } else {
      write_pct_byte(buf, 0xE0 | (cu >> 12))
      write_pct_byte(buf, 0x80 | ((cu >> 6) & 0x3F))
      write_pct_byte(buf, 0x80 | (cu & 0x3F))
    }
    i = i + 1
  }
  buf.to_string()
}
