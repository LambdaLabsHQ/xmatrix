///|
pub(all) struct MbtJsonParseResult {
  ok : Bool
  value : String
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
fn trim_start_js(s : String) -> String {
  let len = s.length()
  let mut start = 0
  while start < len && is_js_ws(s.code_unit_at(start).to_int()) {
    start = start + 1
  }
  slice_str(s, start, len)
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
fn is_ascii_lower_hex(c : Int) -> Bool {
  is_ascii_digit(c) || (c >= 0x61 && c <= 0x66)
}

///|
fn is_ascii_hex(c : Int) -> Bool {
  is_ascii_lower_hex(c) || (c >= 0x41 && c <= 0x46)
}

///|
fn has_control_character(s : String) -> Bool {
  for i = 0; i < s.length(); i = i + 1 {
    let c = s.code_unit_at(i).to_int()
    if c < 0x20 || c == 0x7F {
      return true
    }
  }
  false
}

///|
fn replace_control_characters(
  s : String,
  replacement : String,
  keep_tab_nl : Bool,
) -> String {
  let len = s.length()
  let buf = StringBuilder()
  let mut chunk_start = 0
  for i = 0; i < len; i = i + 1 {
    let c = s.code_unit_at(i).to_int()
    let is_ctrl = c < 0x20 || c == 0x7F
    let keep = keep_tab_nl && (c == 0x09 || c == 0x0A)
    if is_ctrl && !keep {
      if i > chunk_start {
        buf.write_string(slice_str(s, chunk_start, i))
      }
      if replacement.length() > 0 {
        buf.write_string(replacement)
      }
      chunk_start = i + 1
    }
  }
  if chunk_start == 0 {
    s
  } else {
    if chunk_start < len {
      buf.write_string(slice_str(s, chunk_start, len))
    }
    buf.to_string()
  }
}

///|
fn collapse_ws_and_trim(s : String) -> String {
  let len = s.length()
  let buf = StringBuilder()
  let mut in_ws = true
  let mut has_any = false
  for i = 0; i < len; i = i + 1 {
    let c = s.code_unit_at(i).to_int()
    if is_js_ws(c) {
      in_ws = true
    } else {
      if in_ws && has_any {
        buf.write_char(' ')
      }
      in_ws = false
      has_any = true
      buf.write_string(slice_str(s, i, i + 1))
    }
  }
  buf.to_string()
}

///|
fn replace_shielded_surrogates(s : String, unshield_surrogates : Bool) -> String {
  if !unshield_surrogates {
    return s
  }
  let len = s.length()
  let buf = StringBuilder()
  let mut chunk_start = 0
  for i = 0; i < len; i = i + 1 {
    let c = s.code_unit_at(i).to_int()
    if c >= 0xE000 && c <= 0xE7FF {
      if i > chunk_start {
        buf.write_string(slice_str(s, chunk_start, i))
      }
      buf.write_char('\uFFFD')
      chunk_start = i + 1
    }
  }
  if chunk_start == 0 {
    s
  } else {
    if chunk_start < len {
      buf.write_string(slice_str(s, chunk_start, len))
    }
    buf.to_string()
  }
}

///|
fn slice_code_units_safe(s : String, max_units : Int) -> String {
  if max_units <= 0 {
    return ""
  }
  if s.length() <= max_units {
    return s
  }
  let mut cut = max_units
  let last = s.code_unit_at(cut - 1).to_int()
  if last >= 0xD800 && last <= 0xDBFF {
    let next = s.code_unit_at(cut).to_int()
    if next >= 0xDC00 && next <= 0xDFFF {
      cut = cut - 1
    }
  }
  slice_str(s, 0, cut)
}

///|
fn sanitize_single_line(s : String, max_chars : Int) -> String? {
  let len = s.length()
  let buf = StringBuilder()
  let mut in_ws = true
  let mut has_any = false
  for i = 0; i < len; i = i + 1 {
    let c = s.code_unit_at(i).to_int()
    let is_cc = c < 0x20 || (c >= 0x7F && c <= 0x9F)
    if is_cc || is_js_ws(c) {
      in_ws = true
    } else {
      if in_ws && has_any {
        buf.write_char(' ')
      }
      in_ws = false
      has_any = true
      buf.write_string(slice_str(s, i, i + 1))
    }
  }
  let cleaned = buf.to_string()
  if cleaned.length() == 0 {
    return None
  }
  let keep = if max_chars > 1 { max_chars - 1 } else { 1 }
  let clen = cleaned.length()
  let mut cp_count = 0
  let mut cut_offset = 0
  let mut i = 0
  while i < clen {
    let c = cleaned.code_unit_at(i).to_int()
    let step = if c >= 0xD800 && c <= 0xDBFF && i + 1 < clen {
      let next = cleaned.code_unit_at(i + 1).to_int()
      if next >= 0xDC00 && next <= 0xDFFF { 2 } else { 1 }
    } else {
      1
    }
    cp_count = cp_count + 1
    i = i + step
    if cp_count == keep {
      cut_offset = i
    }
    if cp_count > max_chars {
      return Some(slice_str(cleaned, 0, cut_offset) + "…")
    }
  }
  Some(cleaned)
}

///|
fn is_lower_slug(
  s : String,
  max_len : Int,
  allow_underscore : Bool,
) -> Bool {
  let len = s.length()
  if len == 0 || len > max_len {
    return false
  }
  if !is_ascii_lower(s.code_unit_at(0).to_int()) {
    return false
  }
  for i = 1; i < len; i = i + 1 {
    let c = s.code_unit_at(i).to_int()
    let ok = is_ascii_lower(c) ||
      is_ascii_digit(c) ||
      c == 0x2D ||
      (allow_underscore && c == 0x5F)
    if !ok {
      return false
    }
  }
  true
}

///|
fn is_hex_dash_36(s : String, start : Int) -> Bool {
  if s.length() - start != 36 {
    return false
  }
  for i = start; i < s.length(); i = i + 1 {
    let c = s.code_unit_at(i).to_int()
    if !is_ascii_lower_hex(c) && c != 0x2D {
      return false
    }
  }
  true
}

///|
fn is_strict_uuid(s : String) -> Bool {
  if s.length() != 36 {
    return false
  }
  for i = 0; i < 36; i = i + 1 {
    let c = s.code_unit_at(i).to_int()
    if i == 8 || i == 13 || i == 18 || i == 23 {
      if c != 0x2D {
        return false
      }
    } else if !is_ascii_lower_hex(c) {
      return false
    }
  }
  true
}

///|
fn is_voice_reference_char(c : Int) -> Bool {
  is_ascii_lower(c) ||
  is_ascii_upper(c) ||
  is_ascii_digit(c) ||
  c == 0x2E ||
  c == 0x5F ||
  c == 0x3A ||
  c == 0x2D
}

///|
fn is_voice_reference(s : String) -> Bool {
  let len = s.length()
  if len == 0 || len > 128 {
    return false
  }
  for i = 0; i < len; i = i + 1 {
    if !is_voice_reference_char(s.code_unit_at(i).to_int()) {
      return false
    }
  }
  true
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
fn obj_get(m : Map[String, Json], key : String) -> Json? {
  match m.get(key) {
    Some(v) => if is_undef_sentinel(v) { None } else { Some(v) }
    None => None
  }
}

///|
fn as_safe_int(j : Json, min_v : Double, max_v : Double) -> Int64? {
  match j {
    Number(d, ..) =>
      if d >= min_v &&
        d <= max_v &&
        d.floor() == d &&
        d >= -9007199254740991.0 &&
        d <= 9007199254740991.0 {
        Some(d.to_int64())
      } else {
        None
      }
    _ => None
  }
}

///|
fn hex_nibble_lower(n : Int) -> Char {
  if n < 10 {
    Int::unsafe_to_char(0x30 + n)
  } else {
    Int::unsafe_to_char(0x61 + (n - 10))
  }
}

///|
fn write_json_string(buf : StringBuilder, s : String) -> Unit {
  buf.write_char('"')
  let len = s.length()
  let mut chunk_start = 0
  for i = 0; i < len; i = i + 1 {
    let c = s.code_unit_at(i).to_int()
    if c == 0x22 || c == 0x5C || c < 0x20 {
      if i > chunk_start {
        buf.write_string(slice_str(s, chunk_start, i))
      }
      if c == 0x22 {
        buf.write_string("\\\"")
      } else if c == 0x5C {
        buf.write_string("\\\\")
      } else if c == 0x08 {
        buf.write_string("\\b")
      } else if c == 0x0C {
        buf.write_string("\\f")
      } else if c == 0x0A {
        buf.write_string("\\n")
      } else if c == 0x0D {
        buf.write_string("\\r")
      } else if c == 0x09 {
        buf.write_string("\\t")
      } else {
        buf.write_string("\\u00")
        buf.write_char(hex_nibble_lower((c >> 4) & 0xF))
        buf.write_char(hex_nibble_lower(c & 0xF))
      }
      chunk_start = i + 1
    }
  }
  if chunk_start < len {
    buf.write_string(slice_str(s, chunk_start, len))
  }
  buf.write_char('"')
}

///|
fn write_json_value(buf : StringBuilder, j : Json) -> Unit {
  match j {
    Null => buf.write_string("null")
    True => buf.write_string("true")
    False => buf.write_string("false")
    Number(d, repr~) =>
      match repr {
        Some(r) => buf.write_string(r)
        None => buf.write_string(d.to_string())
      }
    String(s) => write_json_string(buf, s)
    Array(items) => {
      buf.write_char('[')
      for i = 0; i < items.length(); i = i + 1 {
        if i > 0 {
          buf.write_char(',')
        }
        let item = items[i]
        match item {
          Object(m) =>
            if is_sentinel_obj(m) {
              buf.write_string("null")
            } else {
              write_json_value(buf, item)
            }
          _ => write_json_value(buf, item)
        }
      }
      buf.write_char(']')
    }
    Object(m) => {
      buf.write_char('{')
      let mut first = true
      for k, v in m {
        if is_undef_sentinel(v) {
          continue
        }
        if !first {
          buf.write_char(',')
        }
        first = false
        write_json_string(buf, k)
        buf.write_char(':')
        write_json_value(buf, v)
      }
      buf.write_char('}')
    }
  }
}

///|
fn json_stringify_js(j : Json) -> String {
  let buf = StringBuilder()
  write_json_value(buf, j)
  buf.to_string()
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
fn is_strict_utc_timestamp(s : String) -> Bool {
  let len = s.length()
  if len < 20 || len > 30 {
    return false
  }
  if s.code_unit_at(4).to_int() != 0x2D ||
    s.code_unit_at(7).to_int() != 0x2D ||
    s.code_unit_at(10).to_int() != 0x54 ||
    s.code_unit_at(13).to_int() != 0x3A ||
    s.code_unit_at(16).to_int() != 0x3A ||
    s.code_unit_at(len - 1).to_int() != 0x5A {
    return false
  }
  let checks : FixedArray[(Int, Int)] = [
    (0, 4),
    (5, 2),
    (8, 2),
    (11, 2),
    (14, 2),
    (17, 2),
  ]
  for pair in checks {
    if parse_fixed_digits(s, pair.0, pair.1) is None {
      return false
    }
  }
  if len == 20 {
    return true
  }
  if s.code_unit_at(19).to_int() != 0x2E {
    return false
  }
  let frac_len = len - 21
  if frac_len < 1 || frac_len > 9 {
    return false
  }
  for i = 20; i < len - 1; i = i + 1 {
    if !is_ascii_digit(s.code_unit_at(i).to_int()) {
      return false
    }
  }
  true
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

///|
fn format_utc_yyyy_mm_dd_hh_mm(ms : Double) -> String {
  let total_sec = (ms / 1000.0).floor().to_int64()
  let days = if total_sec >= 0L {
    total_sec / 86400L
  } else {
    (total_sec - 86399L) / 86400L
  }
  let rem_sec = (total_sec - days * 86400L).to_int()
  let (year, month, day) = civil_from_days(days.to_int())
  let hour = rem_sec / 3600
  let minute = (rem_sec % 3600) / 60
  pad_digits(year, 4) +
  "-" +
  pad_digits(month, 2) +
  "-" +
  pad_digits(day, 2) +
  " " +
  pad_digits(hour, 2) +
  ":" +
  pad_digits(minute, 2)
}

///|
fn machine_tag_selects(
  tag : String,
  machine_id : String,
  machine_name : String?,
) -> Bool {
  if tag == machine_id {
    return true
  }
  match machine_name {
    Some(raw) => {
      let name = trim_js(raw)
      name.length() > 0 && name != "Registered machine" && tag == name
    }
    None => false
  }
}
