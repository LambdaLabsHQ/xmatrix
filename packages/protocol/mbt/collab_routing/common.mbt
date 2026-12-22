///| Shared O(n) string, UTF-16/UTF-8, validation, JSON sentinel decoding,
/// ISO-8601/RFC3339 timestamp, and sorting utilities for `@xmatrix/protocol`.

///|
const MBT_JSON_SENTINEL : String = "\u0000$xm"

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
fn is_ascii_letter(c : Int) -> Bool {
  is_ascii_upper(c) || is_ascii_lower(c)
}

///|
fn is_ascii_alnum(c : Int) -> Bool {
  is_ascii_letter(c) || is_ascii_digit(c)
}

///|
fn is_horizontal_space(c : Int) -> Bool {
  c == 0x20 || c == 0x09
}

///|
fn is_control_char(c : Int) -> Bool {
  (c >= 0x00 && c <= 0x1F) || (c >= 0x7F && c <= 0x9F)
}

///|
fn is_disallowed_diff_control_char(c : Int) -> Bool {
  (c >= 0x00 && c <= 0x08) ||
  (c >= 0x0B && c <= 0x1F) ||
  (c >= 0x7F && c <= 0x9F)
}

///|
fn has_control_char(s : String) -> Bool {
  let len = s.length()
  for i = 0; i < len; i = i + 1 {
    if is_control_char(s.code_unit_at(i).to_int()) {
      return true
    }
  }
  false
}

///|
fn replace_control_chars(s : String, replacement : String) -> String {
  let len = s.length()
  let buf = StringBuilder()
  let mut changed = false
  for i = 0; i < len; i = i + 1 {
    let c = s.code_unit_at(i).to_int()
    if is_control_char(c) {
      changed = true
      buf.write_string(replacement)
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
  let mut end = s.length()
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
fn index_of_char(s : String, target : Int, from : Int) -> Int {
  let len = s.length()
  let mut i = if from < 0 { 0 } else { from }
  while i < len {
    if s.code_unit_at(i).to_int() == target {
      return i
    }
    i = i + 1
  }
  -1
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
fn same_ci(a : String, b : String) -> Bool {
  to_ascii_lower(trim_js(a)) == to_ascii_lower(trim_js(b))
}

///|
fn opt_str_or_empty(s : String?) -> String {
  match s {
    Some(v) => v
    None => ""
  }
}

///|
fn split_lines_crlf(text : String) -> Array[String] {
  let out : Array[String] = []
  let len = text.length()
  let mut start = 0
  let mut i = 0
  while i < len {
    let c = text.code_unit_at(i).to_int()
    if c == 0x0A {
      out.push(slice_str(text, start, i))
      start = i + 1
      i = i + 1
    } else if c == 0x0D {
      out.push(slice_str(text, start, i))
      if i + 1 < len && text.code_unit_at(i + 1).to_int() == 0x0A {
        start = i + 2
        i = i + 2
      } else {
        start = i + 1
        i = i + 1
      }
    } else {
      i = i + 1
    }
  }
  out.push(slice_str(text, start, len))
  out
}

///|
fn join_strings(items : Array[String], sep : String) -> String {
  let len = items.length()
  if len == 0 {
    return ""
  }
  let buf = StringBuilder()
  for i = 0; i < len; i = i + 1 {
    if i > 0 {
      buf.write_string(sep)
    }
    buf.write_string(items[i])
  }
  buf.to_string()
}

///|
fn codepoint_count(s : String) -> Int {
  let len = s.length()
  let mut count = 0
  let mut i = 0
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
fn is_hex64(s : String) -> Bool {
  if s.length() != 64 {
    return false
  }
  for i = 0; i < 64; i = i + 1 {
    let c = s.code_unit_at(i).to_int()
    if !((c >= 0x30 && c <= 0x39) || (c >= 0x61 && c <= 0x66)) {
      return false
    }
  }
  true
}

///|
fn is_positive_int_str(s : String, max_digits : Int) -> Bool {
  let len = s.length()
  if len == 0 || len > max_digits {
    return false
  }
  let first = s.code_unit_at(0).to_int()
  if first < 0x31 || first > 0x39 {
    return false
  }
  for i = 1; i < len; i = i + 1 {
    if !is_ascii_digit(s.code_unit_at(i).to_int()) {
      return false
    }
  }
  true
}

///|
fn parse_positive_int_digits(s : String, max_digits : Int) -> Int {
  if !is_positive_int_str(s, max_digits) {
    return -1
  }
  let mut acc = 0
  let len = s.length()
  for i = 0; i < len; i = i + 1 {
    acc = acc * 10 + (s.code_unit_at(i).to_int() - 0x30)
  }
  acc
}

///|
fn is_lower_snake_code(s : String, max_len : Int) -> Bool {
  let len = s.length()
  if len == 0 || len > max_len {
    return false
  }
  if !is_ascii_lower(s.code_unit_at(0).to_int()) {
    return false
  }
  for i = 1; i < len; i = i + 1 {
    let c = s.code_unit_at(i).to_int()
    if !(is_ascii_lower(c) || is_ascii_digit(c) || c == 0x5F) {
      return false
    }
  }
  true
}

///|
fn is_lower_underscore_only(s : String, max_len : Int) -> Bool {
  let len = s.length()
  if len == 0 || len > max_len {
    return false
  }
  for i = 0; i < len; i = i + 1 {
    let c = s.code_unit_at(i).to_int()
    if !(is_ascii_lower(c) || c == 0x5F) {
      return false
    }
  }
  true
}

///|
fn is_utc_timestamp_shape(s : String) -> Bool {
  let len = s.length()
  if len < 12 || len > 40 {
    return false
  }
  if s.code_unit_at(len - 1).to_int() != 0x5A {
    return false
  }
  is_ascii_digit(s.code_unit_at(0).to_int()) &&
  is_ascii_digit(s.code_unit_at(1).to_int()) &&
  is_ascii_digit(s.code_unit_at(2).to_int()) &&
  is_ascii_digit(s.code_unit_at(3).to_int()) &&
  s.code_unit_at(4).to_int() == 0x2D &&
  is_ascii_digit(s.code_unit_at(5).to_int()) &&
  is_ascii_digit(s.code_unit_at(6).to_int()) &&
  s.code_unit_at(7).to_int() == 0x2D &&
  is_ascii_digit(s.code_unit_at(8).to_int()) &&
  is_ascii_digit(s.code_unit_at(9).to_int()) &&
  s.code_unit_at(10).to_int() == 0x54
}

///|
fn sort_strings_inplace(arr : Array[String]) -> Unit {
  let n = arr.length()
  for i = 1; i < n; i = i + 1 {
    let key = arr[i]
    let mut j = i - 1
    while j >= 0 && arr[j] > key {
      arr[j + 1] = arr[j]
      j = j - 1
    }
    arr[j + 1] = key
  }
}

///|
fn dedup_sorted_strings(items : Array[String]) -> FixedArray[String] {
  sort_strings_inplace(items)
  let out : Array[String] = []
  for i = 0; i < items.length(); i = i + 1 {
    if i == 0 || items[i] != items[i - 1] {
      out.push(items[i])
    }
  }
  FixedArray::from_array(out)
}

///|
fn array_contains_str(items : FixedArray[String], target : String) -> Bool {
  for i = 0; i < items.length(); i = i + 1 {
    if items[i] == target {
      return true
    }
  }
  false
}

///|
fn array_contains_str_ci(items : FixedArray[String], target : String) -> Bool {
  let wanted = to_ascii_lower(trim_js(target))
  for i = 0; i < items.length(); i = i + 1 {
    if to_ascii_lower(trim_js(items[i])) == wanted {
      return true
    }
  }
  false
}

///|
fn is_harness_param_id_mbt(id : String) -> Bool {
  let len = id.length()
  if len == 0 || len > 64 {
    return false
  }
  if !is_ascii_lower(id.code_unit_at(0).to_int()) {
    return false
  }
  for i = 1; i < len; i = i + 1 {
    let c = id.code_unit_at(i).to_int()
    if !(is_ascii_lower(c) || is_ascii_digit(c) || c == 0x5F || c == 0x2D) {
      return false
    }
  }
  true
}

///|
fn is_safe_int_double(x : Double) -> Bool {
  if x != x || x > 9007199254740991.0 || x < -9007199254740991.0 {
    return false
  }
  x.floor() == x
}

///|
fn is_finite_double(x : Double) -> Bool {
  x == x && x != 1.0 / 0.0 && x != -1.0 / 0.0
}

// ---------------------------------------------------------------------------
// JSON sentinel decoding & helpers (paired with `encodeMbtSentinelJson`)
// ---------------------------------------------------------------------------

///|
fn json_sentinel_tag(j : Json) -> String? {
  match j {
    Object(m) =>
      if m.length() == 1 {
        match m.get(MBT_JSON_SENTINEL) {
          Some(String(tag)) => Some(tag)
          _ => None
        }
      } else {
        None
      }
    _ => None
  }
}

///|
fn json_is_undefined(j : Json) -> Bool {
  match json_sentinel_tag(j) {
    Some("u") => true
    _ => false
  }
}

///|
fn json_is_plain_object(j : Json) -> Bool {
  match j {
    Object(_) => json_sentinel_tag(j) is None
    _ => false
  }
}

///|
fn parse_sentinel_envelope(raw : String) -> Json? {
  if raw.length() == 0 {
    return None
  }
  let parsed : Json = @json.parse(raw) catch { _ => return None }
  match parsed {
    Object(m) => m.get("v")
    _ => None
  }
}

///|
fn json_as_obj(j : Json) -> Map[String, Json]? {
  if !json_is_plain_object(j) {
    return None
  }
  match j {
    Object(m) => Some(m)
    _ => None
  }
}

///|
fn json_obj_get(m : Map[String, Json], key : String) -> Json? {
  match m.get(key) {
    Some(v) => if json_is_undefined(v) { None } else { Some(v) }
    None => None
  }
}

///|
fn json_obj_has_key(m : Map[String, Json], key : String) -> Bool {
  m.contains(key)
}

///|
fn json_obj_only_keys(m : Map[String, Json], allowed : FixedArray[String]) -> Bool {
  for k, _ in m {
    if !array_contains_str(allowed, k) {
      return false
    }
  }
  true
}

///|
fn json_as_str(j : Json) -> String? {
  match j {
    String(s) => Some(s)
    _ => None
  }
}

///|
fn json_as_num(j : Json) -> Double? {
  match j {
    Number(n, ..) => Some(n)
    _ => None
  }
}

///|
fn json_as_bool(j : Json) -> Bool? {
  match j {
    True => Some(true)
    False => Some(false)
    _ => None
  }
}

///|
fn json_as_arr(j : Json) -> Array[Json]? {
  match j {
    Array(a) => Some(a)
    _ => None
  }
}

///|
fn json_get_str(m : Map[String, Json], key : String) -> String? {
  match json_obj_get(m, key) {
    Some(v) => json_as_str(v)
    None => None
  }
}

///|
fn json_get_num(m : Map[String, Json], key : String) -> Double? {
  match json_obj_get(m, key) {
    Some(v) => json_as_num(v)
    None => None
  }
}

///|
fn json_get_bool(m : Map[String, Json], key : String) -> Bool? {
  match json_obj_get(m, key) {
    Some(v) => json_as_bool(v)
    None => None
  }
}

///|
fn json_get_arr(m : Map[String, Json], key : String) -> Array[Json]? {
  match json_obj_get(m, key) {
    Some(v) => json_as_arr(v)
    None => None
  }
}

///|
fn json_get_obj(m : Map[String, Json], key : String) -> Map[String, Json]? {
  match json_obj_get(m, key) {
    Some(v) => json_as_obj(v)
    None => None
  }
}

///|
fn json_str_array(items : Array[String]) -> Json {
  Json::array(items.map(fn(s) { Json::string(s) }))
}

// ---------------------------------------------------------------------------
// Calendar, ISO-8601, and strict RFC3339 timestamp parsing / formatting
// ---------------------------------------------------------------------------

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
fn parse_fixed_digits(s : String, start : Int, count : Int) -> Int? {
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
fn pad_digits(n : Int, width : Int) -> String {
  let raw = n.to_string()
  if raw.length() >= width {
    return raw
  }
  let buf = StringBuilder()
  for _i = raw.length(); _i < width; _i = _i + 1 {
    buf.write_char('0')
  }
  buf.write_string(raw)
  buf.to_string()
}

///| Parse ISO-8601 instant into epoch ms (matching JS `Date.parse` for ISO forms).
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
        (s.code_unit_at(pos).to_int() == 0x2E || s.code_unit_at(pos).to_int() == 0x2C) {
        pos = pos + 1
        let frac_start = pos
        while pos < len && is_ascii_digit(s.code_unit_at(pos).to_int()) {
          pos = pos + 1
        }
        if pos == frac_start {
          return None
        }
        let d0 = s.code_unit_at(frac_start).to_int() - 0x30
        let d1 = if frac_start + 1 < pos { s.code_unit_at(frac_start + 1).to_int() - 0x30 } else { 0 }
        let d2 = if frac_start + 2 < pos { s.code_unit_at(frac_start + 2).to_int() - 0x30 } else { 0 }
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

///| Format epoch ms as JS `new Date(ms).toISOString()` (`YYYY-MM-DDTHH:mm:ss.sssZ`).
fn format_iso_ms(ms : Double) -> String {
  let floored = ms.floor().to_int64()
  let total_sec = if floored >= 0L {
    floored / 1000L
  } else {
    (floored - 999L) / 1000L
  }
  let rem_ms = (floored - total_sec * 1000L).to_int()
  let days = if total_sec >= 0L {
    total_sec / 86400L
  } else {
    (total_sec - 86399L) / 86400L
  }
  let rem_sec = (total_sec - days * 86400L).to_int()
  let (year, month, day) = civil_from_days(days.to_int())
  let hour = rem_sec / 3600
  let minute = (rem_sec % 3600) / 60
  let second = rem_sec % 60
  let year_str = if year >= 0 && year <= 9999 {
    pad_digits(year, 4)
  } else if year < 0 {
    "-" + pad_digits(-year, 6)
  } else {
    "+" + pad_digits(year, 6)
  }
  year_str +
  "-" +
  pad_digits(month, 2) +
  "-" +
  pad_digits(day, 2) +
  "T" +
  pad_digits(hour, 2) +
  ":" +
  pad_digits(minute, 2) +
  ":" +
  pad_digits(second, 2) +
  "." +
  pad_digits(rem_ms, 3) +
  "Z"
}

///| Strict bounded RFC3339 instant matching `rfc3339TimestampEpochNanoseconds`.
/// Returns `(epoch_ms, frac_ns)` where `frac_ns` is `0..999_999_999`.
fn parse_rfc3339_instant(s : String) -> (Double, Int)? {
  let len = s.length()
  if len < 20 || len > 64 || trim_js(s) != s {
    return None
  }
  let year = match parse_fixed_digits(s, 0, 4) { Some(v) => v; None => return None }
  if s.code_unit_at(4).to_int() != 0x2D { return None }
  let month = match parse_fixed_digits(s, 5, 2) { Some(v) => v; None => return None }
  if s.code_unit_at(7).to_int() != 0x2D { return None }
  let day = match parse_fixed_digits(s, 8, 2) { Some(v) => v; None => return None }
  let sep = s.code_unit_at(10).to_int()
  if sep != 0x54 && sep != 0x74 { return None }
  let hour = match parse_fixed_digits(s, 11, 2) { Some(v) => v; None => return None }
  if s.code_unit_at(13).to_int() != 0x3A { return None }
  let minute = match parse_fixed_digits(s, 14, 2) { Some(v) => v; None => return None }
  if s.code_unit_at(16).to_int() != 0x3A { return None }
  let second = match parse_fixed_digits(s, 17, 2) { Some(v) => v; None => return None }
  if month < 1 || month > 12 || day < 1 || day > days_in_month(year, month) ||
    hour > 23 || minute > 59 || second > 59 {
    return None
  }
  let mut pos = 19
  let mut frac_ns = 0
  if pos < len && s.code_unit_at(pos).to_int() == 0x2E {
    pos = pos + 1
    let fstart = pos
    while pos < len && is_ascii_digit(s.code_unit_at(pos).to_int()) {
      pos = pos + 1
    }
    let fcount = pos - fstart
    if fcount < 1 || fcount > 9 {
      return None
    }
    let mut scale = 100000000
    for i = 0; i < fcount; i = i + 1 {
      frac_ns = frac_ns + (s.code_unit_at(fstart + i).to_int() - 0x30) * scale
      scale = scale / 10
    }
  }
  if pos >= len {
    return None
  }
  let tz = s.code_unit_at(pos).to_int()
  let mut offset_min = 0
  if tz == 0x5A || tz == 0x7A {
    pos = pos + 1
  } else if tz == 0x2B || tz == 0x2D {
    let sign = if tz == 0x2D { -1 } else { 1 }
    pos = pos + 1
    let oh = match parse_fixed_digits(s, pos, 2) { Some(v) => v; None => return None }
    pos = pos + 2
    if pos >= len || s.code_unit_at(pos).to_int() != 0x3A { return None }
    pos = pos + 1
    let om = match parse_fixed_digits(s, pos, 2) { Some(v) => v; None => return None }
    pos = pos + 2
    if oh > 23 || om > 59 { return None }
    offset_min = sign * (oh * 60 + om)
  } else {
    return None
  }
  if pos != len {
    return None
  }
  let days = days_from_civil(year, month, day)
  let epoch_ms = days.to_double() * 86400000.0 +
    (hour * 3600 + minute * 60 + second).to_double() * 1000.0 -
    offset_min.to_double() * 60000.0
  if !is_safe_int_double(epoch_ms) {
    return None
  }
  let total_sec = (epoch_ms / 1000.0).floor().to_int64()
  let utc_days = if total_sec >= 0L { total_sec / 86400L } else { (total_sec - 86399L) / 86400L }
  let (utc_year, _, _) = civil_from_days(utc_days.to_int())
  if utc_year < -9999 || utc_year > 9999 {
    return None
  }
  Some((epoch_ms, frac_ns))
}

///| Compare two RFC3339 instants `(ms, frac_ns)`: returns -1, 0, or 1.
fn cmp_rfc3339(a : (Double, Int), b : (Double, Int)) -> Int {
  if a.0 < b.0 { -1 }
  else if a.0 > b.0 { 1 }
  else if a.1 < b.1 { -1 }
  else if a.1 > b.1 { 1 }
  else { 0 }
}
