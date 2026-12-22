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
fn is_line_terminator(c : Int) -> Bool {
  c == 0x0A || c == 0x0D || c == 0x2028 || c == 0x2029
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
fn trim_end_js(s : String) -> String {
  let len = s.length()
  let mut end = len
  while end > 0 && is_js_ws(s.code_unit_at(end - 1).to_int()) {
    end = end - 1
  }
  slice_str(s, 0, end)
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
fn str_index_of_from(s : String, needle : String, from_idx : Int) -> Int {
  let slen = s.length()
  let nlen = needle.length()
  if nlen > slen {
    return -1
  }
  let start = if from_idx < 0 { 0 } else { from_idx }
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
fn str_last_index_of_char(s : String, target : Int) -> Int {
  let mut i = s.length() - 1
  while i >= 0 {
    if s.code_unit_at(i).to_int() == target {
      return i
    }
    i = i - 1
  }
  -1
}

///|
fn is_hex_char(c : Int) -> Bool {
  (c >= 0x30 && c <= 0x39) ||
  (c >= 0x41 && c <= 0x46) ||
  (c >= 0x61 && c <= 0x66)
}

///|
fn is_lower_hex_char(c : Int) -> Bool {
  (c >= 0x30 && c <= 0x39) || (c >= 0x61 && c <= 0x66)
}

///|
fn is_word_char(c : Int) -> Bool {
  (c >= 0x30 && c <= 0x39) ||
  (c >= 0x41 && c <= 0x5A) ||
  (c >= 0x61 && c <= 0x7A) ||
  c == 0x5F
}

///|
fn is_hex_sha_7_to_40(s : String) -> Bool {
  let len = s.length()
  if len < 7 || len > 40 {
    return false
  }
  for i = 0; i < len; i = i + 1 {
    if !is_hex_char(s.code_unit_at(i).to_int()) {
      return false
    }
  }
  true
}

///|
fn is_github_https_url(s : String) -> Bool {
  str_starts_with(s, "https://github.com/")
}

///|
fn is_https_url(s : String) -> Bool {
  str_starts_with(s, "https://")
}

///|
fn non_empty_fact_string_str(s : String) -> String? {
  let t = trim_js(s)
  if t.length() > 0 {
    Some(t)
  } else {
    None
  }
}

///|
fn bounded_github_fact_message_id(
  prefix : String,
  repository : String,
  suffix : String,
) -> String {
  let repo = trim_js(repository).to_lower()
  let raw_max = 200 - prefix.length() - suffix.length()
  let max_repo_len = if raw_max > 1 { raw_max } else { 1 }
  let full = prefix + slice_str(repo, 0, max_repo_len) + suffix
  slice_str(full, 0, 200)
}

///|
fn is_safe_integer_double(n : Double) -> Bool {
  !n.is_nan() && !n.is_inf() && n.floor() == n && n.abs() <= 9007199254740991.0
}

///|
fn format_safe_int_double(n : Double) -> String {
  if is_safe_integer_double(n) {
    n.to_int64().to_string()
  } else {
    n.to_string()
  }
}

///|
fn is_leap_year(y : Int) -> Bool {
  (y % 4 == 0 && y % 100 != 0) || y % 400 == 0
}

///|
fn days_in_month(y : Int, m : Int) -> Int {
  if m == 2 {
    if is_leap_year(y) {
      29
    } else {
      28
    }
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
fn parse_fixed_digits(s : String, pos : Int, count : Int) -> Int? {
  if pos + count > s.length() {
    return None
  }
  let mut acc = 0
  for i = 0; i < count; i = i + 1 {
    let c = s.code_unit_at(pos + i).to_int()
    if c < 0x30 || c > 0x39 {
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
        while pos < len {
          let c = s.code_unit_at(pos).to_int()
          if c >= 0x30 && c <= 0x39 {
            pos = pos + 1
          } else {
            break
          }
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
let js_sentinel_key : String = "\u0000$xm"

///|
fn j_is_sentinel(j : Json) -> Bool {
  match j {
    Object(m) => m.length() == 1 && m.contains(js_sentinel_key)
    _ => false
  }
}

///|
fn j_is_undef(j : Json) -> Bool {
  match j {
    Object(m) =>
      if m.length() == 1 {
        match m.get(js_sentinel_key) {
          Some(String(tag)) => tag == "u"
          _ => false
        }
      } else {
        false
      }
    _ => false
  }
}

///|
fn j_record(j : Json) -> Map[String, Json]? {
  match j {
    Object(m) => if j_is_sentinel(j) { None } else { Some(m) }
    _ => None
  }
}

///|
fn j_prop(m : Map[String, Json], key : String) -> Json? {
  match m.get(key) {
    Some(v) => if j_is_undef(v) { None } else { Some(v) }
    None => None
  }
}

///|
fn parse_wrapped_json(raw : String) -> Json? {
  if raw.length() == 0 {
    return None
  }
  let parsed : Result[Json, _] = try Ok(@json.parse(raw)) catch {
    _ => Err(())
  }
  match parsed {
    Ok(Object(wrapper)) =>
      match wrapper.get("v") {
        Some(v) => if j_is_undef(v) { None } else { Some(v) }
        None => None
      }
    _ => None
  }
}

///|
fn non_empty_fact_string_json(v : Json?) -> String? {
  match v {
    Some(String(s)) => non_empty_fact_string_str(s)
    _ => None
  }
}

///|
fn raw_string_json(v : Json?) -> String? {
  match v {
    Some(String(s)) => Some(s)
    _ => None
  }
}

///|
fn iso_fact_timestamp_json(v : Json?) -> String? {
  match non_empty_fact_string_json(v) {
    Some(trimmed) =>
      match parse_iso_ms(trimmed) {
        Some(_) => Some(trimmed)
        None => None
      }
    None => None
  }
}

///|
fn json_safe_int_double(v : Json?) -> Double? {
  match v {
    Some(Number(n, ..)) => if is_safe_integer_double(n) { Some(n) } else { None }
    _ => None
  }
}

///|
fn json_positive_safe_int_double(v : Json?) -> Double? {
  match json_safe_int_double(v) {
    Some(n) => if n > 0.0 { Some(n) } else { None }
    None => None
  }
}
