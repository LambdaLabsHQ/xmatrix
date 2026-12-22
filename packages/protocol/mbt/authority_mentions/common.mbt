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
fn is_ascii_hex(c : Int) -> Bool {
  is_ascii_digit(c) || (c >= 0x61 && c <= 0x66) || (c >= 0x41 && c <= 0x46)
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
fn trim_end_char(s : String, ch : Int) -> String {
  let mut end = s.length()
  while end > 0 && s.code_unit_at(end - 1).to_int() == ch {
    end = end - 1
  }
  slice_str(s, 0, end)
}

///|
fn has_control_char(s : String) -> Bool {
  let len = s.length()
  for i = 0; i < len; i = i + 1 {
    let c = s.code_unit_at(i).to_int()
    if c < 0x20 || c == 0x7F {
      return true
    }
  }
  false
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
fn starts_with_ascii_ci(s : String, pos : Int, prefix_lower : String) -> Bool {
  let plen = prefix_lower.length()
  if pos + plen > s.length() {
    return false
  }
  for i = 0; i < plen; i = i + 1 {
    if ascii_lower_char(s.code_unit_at(pos + i).to_int()) !=
      prefix_lower.code_unit_at(i).to_int() {
      return false
    }
  }
  true
}

///|
fn ends_with_ascii_ci(s : String, suffix_lower : String) -> Bool {
  let slen = suffix_lower.length()
  let len = s.length()
  if len < slen {
    return false
  }
  starts_with_ascii_ci(s, len - slen, suffix_lower)
}

///|
fn is_sha256_hex(s : String) -> Bool {
  if s.length() != 64 {
    return false
  }
  for i = 0; i < 64; i = i + 1 {
    if !is_lower_hex(s.code_unit_at(i).to_int()) {
      return false
    }
  }
  true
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
fn days_from_civil(year : Int, month : Int, day : Int) -> Int {
  let y = if month <= 2 { year - 1 } else { year }
  let era = if y >= 0 { y / 400 } else { (y - 399) / 400 }
  let yoe = y - era * 400
  let mp = if month > 2 { month - 3 } else { month + 9 }
  let doy = (153 * mp + 2) / 5 + day - 1
  let doe = yoe * 365 + yoe / 4 - yoe / 100 + doy
  era * 146097 + doe - 719468
}

///|
fn civil_from_days(z_in : Int) -> (Int, Int, Int) {
  let z = z_in + 719468
  let era = if z >= 0 { z / 146097 } else { (z - 146096) / 146097 }
  let doe = z - era * 146097
  let yoe = (doe - doe / 1460 + doe / 36524 - doe / 146096) / 365
  let y = yoe + era * 400
  let doy = doe - (365 * yoe + yoe / 4 - yoe / 100)
  let mp = (5 * doy + 2) / 153
  let d = doy - (153 * mp + 2) / 5 + 1
  let m = if mp < 10 { mp + 3 } else { mp - 9 }
  let year = if m <= 2 { y + 1 } else { y }
  (year, m, d)
}

///|
fn parse_fixed_digits(s : String, pos : Int, count : Int) -> Int? {
  if pos + count > s.length() {
    return None
  }
  let mut acc = 0
  for i = 0; i < count; i = i + 1 {
    let c = s.code_unit_at(pos + i).to_int()
    if !is_ascii_digit(c) {
      return None
    }
    acc = acc * 10 + (c - 0x30)
  }
  Some(acc)
}

///|
fn parse_iso_ms(raw : String) -> Double? {
  let s = trim_js(raw)
  let len = s.length()
  if len < 4 {
    return None
  }
  let mut pos = 0
  let mut year_sign = 1
  let first = s.code_unit_at(0).to_int()
  let year_digits = if first == 0x2B || first == 0x2D {
    if first == 0x2D {
      year_sign = -1
    }
    pos = 1
    6
  } else {
    4
  }
  let raw_year = match parse_fixed_digits(s, pos, year_digits) {
    Some(v) => v
    None => return None
  }
  if year_sign == -1 && raw_year == 0 {
    return None
  }
  let year = raw_year * year_sign
  pos = pos + year_digits
  let mut month = 1
  let mut day = 1
  if pos < len && s.code_unit_at(pos).to_int() == 0x2D {
    pos = pos + 1
    month = match parse_fixed_digits(s, pos, 2) {
      Some(m) => m
      None => return None
    }
    if month < 1 || month > 12 {
      return None
    }
    pos = pos + 2
    if pos < len && s.code_unit_at(pos).to_int() == 0x2D {
      pos = pos + 1
      day = match parse_fixed_digits(s, pos, 2) {
        Some(d) => d
        None => return None
      }
      if day < 1 || day > days_in_month(year, month) {
        return None
      }
      pos = pos + 2
    }
  }
  let mut hour = 0
  let mut minute = 0
  let mut second = 0
  let mut millis = 0
  let mut offset_minutes = 0
  if pos < len {
    let sep = s.code_unit_at(pos).to_int()
    if sep != 0x54 && sep != 0x74 && sep != 0x20 {
      return None
    }
    pos = pos + 1
    hour = match parse_fixed_digits(s, pos, 2) {
      Some(h) => h
      None => return None
    }
    pos = pos + 2
    if pos >= len || s.code_unit_at(pos).to_int() != 0x3A {
      return None
    }
    pos = pos + 1
    minute = match parse_fixed_digits(s, pos, 2) {
      Some(m) => m
      None => return None
    }
    pos = pos + 2
    if minute > 59 {
      return None
    }
    if pos < len && s.code_unit_at(pos).to_int() == 0x3A {
      pos = pos + 1
      second = match parse_fixed_digits(s, pos, 2) {
        Some(sec) => sec
        None => return None
      }
      if second > 59 {
        return None
      }
      pos = pos + 2
      if pos < len &&
        (
          s.code_unit_at(pos).to_int() == 0x2E ||
          s.code_unit_at(pos).to_int() == 0x2C
        ) {
        pos = pos + 1
        let frac_start = pos
        while pos < len && is_ascii_digit(s.code_unit_at(pos).to_int()) {
          pos = pos + 1
        }
        if pos == frac_start {
          return None
        }
        let d0 = s.code_unit_at(frac_start).to_int() - 0x30
        let d1 = if frac_start + 1 < pos {
          s.code_unit_at(frac_start + 1).to_int() - 0x30
        } else {
          0
        }
        let d2 = if frac_start + 2 < pos {
          s.code_unit_at(frac_start + 2).to_int() - 0x30
        } else {
          0
        }
        millis = d0 * 100 + d1 * 10 + d2
      }
    }
    if hour > 24 || (hour == 24 && (minute != 0 || second != 0 || millis != 0)) {
      return None
    }
    if pos < len {
      let tz = s.code_unit_at(pos).to_int()
      if tz == 0x5A || tz == 0x7A {
        pos = pos + 1
      } else if tz == 0x2B || tz == 0x2D {
        let tz_sign = if tz == 0x2B { 1 } else { -1 }
        pos = pos + 1
        let oh = match parse_fixed_digits(s, pos, 2) {
          Some(v) => v
          None => return None
        }
        pos = pos + 2
        if oh > 23 {
          return None
        }
        let mut om = 0
        if pos < len && s.code_unit_at(pos).to_int() == 0x3A {
          pos = pos + 1
          om = match parse_fixed_digits(s, pos, 2) {
            Some(v) => v
            None => return None
          }
          pos = pos + 2
        } else if pos + 2 <= len {
          om = match parse_fixed_digits(s, pos, 2) {
            Some(v) => v
            None => return None
          }
          pos = pos + 2
        }
        if om > 59 {
          return None
        }
        offset_minutes = tz_sign * (oh * 60 + om)
      } else {
        return None
      }
    }
  }
  if pos != len {
    return None
  }
  let days = days_from_civil(year, month, day)
  let day_ms = days.to_double() * 86400000.0
  let time_ms = ((hour * 3600 + minute * 60 + second) * 1000 + millis).to_double()
  let total_ms = day_ms + time_ms - offset_minutes.to_double() * 60000.0
  if total_ms.abs() > 8640000000000000.0 {
    None
  } else {
    Some(total_ms)
  }
}

///|
fn pad_int(n : Int, width : Int) -> String {
  let raw = n.to_string()
  if raw.length() >= width {
    return raw
  }
  let buf = StringBuilder()
  for i = raw.length(); i < width; i = i + 1 {
    buf.write_char('0')
  }
  buf.write_string(raw)
  buf.to_string()
}

///|
fn format_iso_ms(ms : Double) -> String {
  let day_ms = 86400000.0
  let days_d = (ms / day_ms).floor()
  let rem = (ms - days_d * day_ms).to_int()
  let (year, month, day) = civil_from_days(days_d.to_int())
  let hour = rem / 3600000
  let minute = (rem % 3600000) / 60000
  let second = (rem % 60000) / 1000
  let millis = rem % 1000
  let year_str = if year >= 0 && year <= 9999 {
    pad_int(year, 4)
  } else if year < 0 {
    "-" + pad_int(-year, 6)
  } else {
    "+" + pad_int(year, 6)
  }
  year_str +
  "-" +
  pad_int(month, 2) +
  "-" +
  pad_int(day, 2) +
  "T" +
  pad_int(hour, 2) +
  ":" +
  pad_int(minute, 2) +
  ":" +
  pad_int(second, 2) +
  "." +
  pad_int(millis, 3) +
  "Z"
}

///|
let mbt_json_sentinel_key : String = "\u0000$xm"

///|
fn is_undefined_sentinel(v : Json) -> Bool {
  match v {
    Object(map) =>
      map.length() == 1 &&
      (match map.get(mbt_json_sentinel_key) {
        Some(String("u")) => true
        _ => false
      })
    _ => false
  }
}

///|
fn is_plain_json_object(v : Json) -> Map[String, Json]? {
  match v {
    Object(map) =>
      if map.length() == 1 && map.contains(mbt_json_sentinel_key) {
        None
      } else {
        Some(map)
      }
    _ => None
  }
}

///|
fn parse_json_opt(raw : String) -> Json? {
  try Some(@json.parse(raw)) catch {
    _ => None
  }
}

///|
fn unwrap_sentinel_envelope(raw : String) -> Json? {
  if raw.length() == 0 {
    return None
  }
  match parse_json_opt(raw) {
    Some(Object(env)) => env.get("v")
    _ => None
  }
}
