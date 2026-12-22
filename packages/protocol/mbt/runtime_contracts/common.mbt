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
fn contains_sub(s : String, needle : String) -> Bool {
  find_sub(s, needle, 0) >= 0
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
fn utf8_byte_len(s : String) -> Int {
  let len = s.length()
  let mut bytes = 0
  let mut i = 0
  while i < len {
    let c = s.code_unit_at(i).to_int()
    if c <= 0x7F {
      bytes = bytes + 1
      i = i + 1
    } else if c <= 0x7FF {
      bytes = bytes + 2
      i = i + 1
    } else if c >= 0xD800 && c <= 0xDBFF && i + 1 < len {
      let low = s.code_unit_at(i + 1).to_int()
      if low >= 0xDC00 && low <= 0xDFFF {
        bytes = bytes + 4
        i = i + 2
        continue
      }
      bytes = bytes + 3
      i = i + 1
    } else {
      bytes = bytes + 3
      i = i + 1
    }
  }
  bytes
}

///|
fn is_uri_unreserved(c : Int) -> Bool {
  is_ascii_alnum(c) ||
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
fn hex_upper_char(n : Int) -> Char {
  if n < 10 {
    Int::unsafe_to_char(0x30 + n)
  } else {
    Int::unsafe_to_char(0x41 + (n - 10))
  }
}

///|
fn write_pct_byte(buf : StringBuilder, b : Int) -> Unit {
  buf.write_char('%')
  buf.write_char(hex_upper_char((b >> 4) & 0xF))
  buf.write_char(hex_upper_char(b & 0xF))
}

///|
fn encode_uri_component_utf8(s : String) -> String {
  let buf = StringBuilder()
  let len = s.length()
  let mut i = 0
  while i < len {
    let c = s.code_unit_at(i).to_int()
    if is_uri_unreserved(c) {
      buf.write_char(Int::unsafe_to_char(c))
      i = i + 1
    } else if c <= 0x7F {
      write_pct_byte(buf, c)
      i = i + 1
    } else if c <= 0x7FF {
      write_pct_byte(buf, 0xC0 | (c >> 6))
      write_pct_byte(buf, 0x80 | (c & 0x3F))
      i = i + 1
    } else if c >= 0xD800 && c <= 0xDBFF {
      if i + 1 < len {
        let low = s.code_unit_at(i + 1).to_int()
        if low >= 0xDC00 && low <= 0xDFFF {
          let cp = 0x10000 + ((c - 0xD800) << 10) + (low - 0xDC00)
          write_pct_byte(buf, 0xF0 | (cp >> 18))
          write_pct_byte(buf, 0x80 | ((cp >> 12) & 0x3F))
          write_pct_byte(buf, 0x80 | ((cp >> 6) & 0x3F))
          write_pct_byte(buf, 0x80 | (cp & 0x3F))
          i = i + 2
          continue
        }
      }
      write_pct_byte(buf, 0xEF)
      write_pct_byte(buf, 0xBF)
      write_pct_byte(buf, 0xBD)
      i = i + 1
    } else {
      write_pct_byte(buf, 0xE0 | (c >> 12))
      write_pct_byte(buf, 0x80 | ((c >> 6) & 0x3F))
      write_pct_byte(buf, 0x80 | (c & 0x3F))
      i = i + 1
    }
  }
  buf.to_string()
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
fn parse_digits_int(s : String, start : Int, count : Int) -> Int? {
  if start < 0 || start + count > s.length() {
    return None
  }
  let mut acc = 0
  for i = 0; i < count; i = i + 1 {
    let c = s.code_unit_at(start + i).to_int()
    if !is_ascii_digit(c) {
      return None
    }
    acc = acc * 10 + (c - 0x30)
  }
  Some(acc)
}

///|
fn is_leap_year(year : Int) -> Bool {
  (year % 4 == 0 && year % 100 != 0) || year % 400 == 0
}

///|
fn days_in_month(year : Int, month : Int) -> Int {
  match month {
    1 | 3 | 5 | 7 | 8 | 10 | 12 => 31
    4 | 6 | 9 | 11 => 30
    2 => if is_leap_year(year) { 29 } else { 28 }
    _ => 0
  }
}

///|
/// Days since 1970-01-01 using Howard Hinnant's civil-to-days algorithm.
fn days_from_civil(year : Int, month : Int, day : Int) -> Int64 {
  let y = (if month <= 2 { year - 1 } else { year }).to_int64()
  let era = (if y >= 0L { y } else { y - 399L }) / 400L
  let yoe = y - era * 400L
  let m = month.to_int64()
  let d = day.to_int64()
  let mp = m + (if m > 2L { -3L } else { 9L })
  let doy = (153L * mp + 2L) / 5L + d - 1L
  let doe = yoe * 365L + yoe / 4L - yoe / 100L + doy
  era * 146097L + doe - 719468L
}

///|
/// Civil (year, month, day) from days since 1970-01-01.
fn civil_from_days(z_in : Int64) -> (Int64, Int, Int) {
  let z = z_in + 719468L
  let era = (if z >= 0L { z } else { z - 146096L }) / 146097L
  let doe = z - era * 146097L
  let yoe = (doe - doe / 1460L + doe / 36524L - doe / 146096L) / 365L
  let y = yoe + era * 400L
  let doy = doe - (365L * yoe + yoe / 4L - yoe / 100L)
  let mp = (5L * doy + 2L) / 153L
  let d = doy - (153L * mp + 2L) / 5L + 1L
  let m = mp + (if mp < 10L { 3L } else { -9L })
  let year = y + (if m <= 2L { 1L } else { 0L })
  (year, m.to_int(), d.to_int())
}

///|
fn pad_int(val : Int, width : Int) -> String {
  let s = val.to_string()
  if s.length() >= width {
    return s
  }
  let buf = StringBuilder()
  for _i = 0; _i < width - s.length(); _i = _i + 1 {
    buf.write_char('0')
  }
  buf.write_string(s)
  buf.to_string()
}

///|
fn format_unix_seconds_iso(unix_sec : Int64) -> String {
  let day_sec = 86400L
  let days = if unix_sec >= 0L {
    unix_sec / day_sec
  } else {
    (unix_sec - day_sec + 1L) / day_sec
  }
  let rem = (unix_sec - days * day_sec).to_int()
  let hour = rem / 3600
  let minute = (rem % 3600) / 60
  let second = rem % 60
  let (year, month, day) = civil_from_days(days)
  let buf = StringBuilder()
  if year > 9999L {
    buf.write_char('+')
    let ys = year.to_string()
    for _i = 0; _i < 6 - ys.length(); _i = _i + 1 {
      buf.write_char('0')
    }
    buf.write_string(ys)
  } else {
    buf.write_string(pad_int(year.to_int(), 4))
  }
  buf.write_char('-')
  buf.write_string(pad_int(month, 2))
  buf.write_char('-')
  buf.write_string(pad_int(day, 2))
  buf.write_char('T')
  buf.write_string(pad_int(hour, 2))
  buf.write_char(':')
  buf.write_string(pad_int(minute, 2))
  buf.write_char(':')
  buf.write_string(pad_int(second, 2))
  buf.write_char('Z')
  buf.to_string()
}

///|
/// Strict bounded RFC3339 parser matching `rfc3339TimestampEpochNanoseconds`.
/// Returns `(epoch_ms, frac_ns)` where `0 <= frac_ns < 1_000_000_000`.
fn parse_rfc3339_instant(s : String) -> (Int64, Int)? {
  let len = s.length()
  if len < 20 || len > 64 || trim_js(s) != s {
    return None
  }
  if s.code_unit_at(4) != '-' || s.code_unit_at(7) != '-' {
    return None
  }
  let sep = s.code_unit_at(10).to_int()
  if sep != 0x54 && sep != 0x74 {
    return None
  }
  if s.code_unit_at(13) != ':' || s.code_unit_at(16) != ':' {
    return None
  }
  let year = match parse_digits_int(s, 0, 4) {
    Some(v) => v
    None => return None
  }
  let month = match parse_digits_int(s, 5, 2) {
    Some(v) => v
    None => return None
  }
  let day = match parse_digits_int(s, 8, 2) {
    Some(v) => v
    None => return None
  }
  let hour = match parse_digits_int(s, 11, 2) {
    Some(v) => v
    None => return None
  }
  let minute = match parse_digits_int(s, 14, 2) {
    Some(v) => v
    None => return None
  }
  let second = match parse_digits_int(s, 17, 2) {
    Some(v) => v
    None => return None
  }
  if month < 1 ||
    month > 12 ||
    day < 1 ||
    day > days_in_month(year, month) ||
    hour > 23 ||
    minute > 59 ||
    second > 59 {
    return None
  }
  let mut idx = 19
  let mut frac_ns = 0
  if idx < len && s.code_unit_at(idx) == '.' {
    idx = idx + 1
    let frac_start = idx
    let mut scale = 100_000_000
    while idx < len && is_ascii_digit(s.code_unit_at(idx).to_int()) {
      if idx - frac_start >= 9 {
        return None
      }
      frac_ns = frac_ns + (s.code_unit_at(idx).to_int() - 0x30) * scale
      scale = scale / 10
      idx = idx + 1
    }
    if idx == frac_start {
      return None
    }
  }
  if idx >= len {
    return None
  }
  let tz_c = s.code_unit_at(idx).to_int()
  let offset_min = if tz_c == 0x5A || tz_c == 0x7A {
    if idx + 1 != len {
      return None
    }
    0
  } else if tz_c == 0x2B || tz_c == 0x2D {
    if idx + 6 != len || s.code_unit_at(idx + 3) != ':' {
      return None
    }
    let oh = match parse_digits_int(s, idx + 1, 2) {
      Some(v) => v
      None => return None
    }
    let om = match parse_digits_int(s, idx + 4, 2) {
      Some(v) => v
      None => return None
    }
    if oh > 23 || om > 59 {
      return None
    }
    let sign = if tz_c == 0x2D { -1 } else { 1 }
    sign * (oh * 60 + om)
  } else {
    return None
  }
  let days = days_from_civil(year, month, day)
  let local_sec = days * 86400L +
    (hour * 3600 + minute * 60 + second).to_int64()
  let utc_sec = local_sec - offset_min.to_int64() * 60L
  let epoch_ms = utc_sec * 1000L
  let utc_days = if utc_sec >= 0L {
    utc_sec / 86400L
  } else {
    (utc_sec - 86399L) / 86400L
  }
  let (utc_year, _, _) = civil_from_days(utc_days)
  if utc_year < -9999L || utc_year > 9999L {
    return None
  }
  Some((epoch_ms, frac_ns))
}

///|
fn cmp_rfc3339_instant(a : (Int64, Int), b : (Int64, Int)) -> Int {
  let (ams, ans) = a
  let (bms, bns) = b
  if ams < bms {
    -1
  } else if ams > bms {
    1
  } else if ans < bns {
    -1
  } else if ans > bns {
    1
  } else {
    0
  }
}
