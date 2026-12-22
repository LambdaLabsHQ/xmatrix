///|
let mbt_json_sentinel_key : String = "\u{0000}$xm"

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
fn is_ascii_hex_lower(c : Int) -> Bool {
  is_ascii_digit(c) || (c >= 0x61 && c <= 0x66)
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
fn ascii_to_upper(s : String) -> String {
  let len = s.length()
  let buf = StringBuilder(capacity=len)
  for i = 0; i < len; i = i + 1 {
    let c = s.code_unit_at(i).to_int()
    if is_ascii_lower(c) {
      buf.write_char(Int::unsafe_to_char(c - 32))
    } else {
      buf.write_string(slice_str(s, i, i + 1))
    }
  }
  buf.to_string()
}

///|
fn ascii_to_lower(s : String) -> String {
  let len = s.length()
  let buf = StringBuilder(capacity=len)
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
fn utf8_byte_length(s : String) -> Int {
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
fn is_finite_double(v : Double) -> Bool {
  v - v == 0.0
}

///|
fn is_safe_int_double(v : Double) -> Bool {
  v == v &&
  v >= -9007199254740991.0 &&
  v <= 9007199254740991.0 &&
  v.floor() == v
}

///|
fn pad_left_zeros(s : String, width : Int) -> String {
  if s.length() >= width {
    return s
  }
  let buf = StringBuilder(capacity=width)
  for i = s.length(); i < width; i = i + 1 {
    buf.write_char('0')
  }
  buf.write_string(s)
  buf.to_string()
}

///|
fn format_iso_utc_millis(ms : Double) -> String {
  let total_ms = ms.to_int64()
  let rem_ms = (total_ms % 1000L + 1000L) % 1000L
  let total_sec = (total_ms - rem_ms) / 1000L
  let sec = (total_sec % 60L + 60L) % 60L
  let total_min = (total_sec - sec) / 60L
  let min = (total_min % 60L + 60L) % 60L
  let total_hr = (total_min - min) / 60L
  let hr = (total_hr % 24L + 24L) % 24L
  let days = (total_hr - hr) / 24L

  let z = days + 719468L
  let era = (if z >= 0L { z } else { z - 146096L }) / 146097L
  let doe = z - era * 146097L
  let yoe = (doe - doe / 1460L + doe / 36524L - doe / 146096L) / 365L
  let y0 = yoe + era * 400L
  let doy = doe - (365L * yoe + yoe / 4L - yoe / 100L)
  let mp = (5L * doy + 2L) / 153L
  let d = doy - (153L * mp + 2L) / 5L + 1L
  let m = if mp < 10L { mp + 3L } else { mp - 9L }
  let y = if m <= 2L { y0 + 1L } else { y0 }

  let buf = StringBuilder(capacity=24)
  buf.write_string(pad_left_zeros(y.to_string(), 4))
  buf.write_char('-')
  buf.write_string(pad_left_zeros(m.to_string(), 2))
  buf.write_char('-')
  buf.write_string(pad_left_zeros(d.to_string(), 2))
  buf.write_char('T')
  buf.write_string(pad_left_zeros(hr.to_string(), 2))
  buf.write_char(':')
  buf.write_string(pad_left_zeros(min.to_string(), 2))
  buf.write_char(':')
  buf.write_string(pad_left_zeros(sec.to_string(), 2))
  buf.write_char('.')
  buf.write_string(pad_left_zeros(rem_ms.to_string(), 3))
  buf.write_char('Z')
  buf.to_string()
}

///|
fn postgres_json_text(value : String, replace_pua_surrogates : Bool) -> String {
  let len = value.length()
  let buf = StringBuilder(capacity=len)
  let mut chunk_start = 0
  let mut i = 0
  while i < len {
    let code = value.code_unit_at(i).to_int()
    if code == 0 {
      buf.write_string(slice_str(value, chunk_start, i))
      chunk_start = i + 1
      i = i + 1
    } else if replace_pua_surrogates && code >= 0xE000 && code <= 0xE7FF {
      buf.write_string(slice_str(value, chunk_start, i))
      buf.write_char('\u{FFFD}')
      chunk_start = i + 1
      i = i + 1
    } else if code >= 0xD800 && code <= 0xDBFF {
      let next = if i + 1 < len {
        value.code_unit_at(i + 1).to_int()
      } else {
        0
      }
      if next >= 0xDC00 && next <= 0xDFFF {
        i = i + 2
      } else {
        buf.write_string(slice_str(value, chunk_start, i))
        buf.write_char('\u{FFFD}')
        chunk_start = i + 1
        i = i + 1
      }
    } else if code >= 0xDC00 && code <= 0xDFFF {
      buf.write_string(slice_str(value, chunk_start, i))
      buf.write_char('\u{FFFD}')
      chunk_start = i + 1
      i = i + 1
    } else {
      i = i + 1
    }
  }
  if chunk_start == 0 {
    return value
  }
  buf.write_string(slice_str(value, chunk_start, len))
  buf.to_string()
}

///|
fn json_is_any_sentinel(j : Json) -> Bool {
  match j {
    Object(m) => m.length() == 1 && m.contains(mbt_json_sentinel_key)
    _ => false
  }
}

///|
fn json_is_sentinel_undefined(j : Json) -> Bool {
  match j {
    Object(m) =>
      if m.length() == 1 {
        match m.get(mbt_json_sentinel_key) {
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
fn json_unwrap_envelope(raw : String) -> Json? {
  if raw.length() == 0 {
    return None
  }
  let parsed = @json.parse(raw) catch { _ => return None }
  match parsed {
    Object(m) => m.get("v")
    _ => None
  }
}

///|
fn json_as_plain_object(j : Json) -> Map[String, Json]? {
  match j {
    Object(m) => if json_is_any_sentinel(j) { None } else { Some(m) }
    _ => None
  }
}

///|
fn json_as_safe_int(j : Json) -> Double? {
  match j {
    Number(n, ..) => if is_safe_int_double(n) { Some(n) } else { None }
    _ => None
  }
}

///|
fn json_number_int(n : Int) -> Json {
  Json::number(n.to_double())
}
