///|
fn is_js_ws(c : Int) -> Bool {
  c == 0x20 ||
  c == 0x09 ||
  c == 0x0A ||
  c == 0x0D ||
  c == 0x0B ||
  c == 0x0C ||
  c == 0xA0 ||
  c == 0xFEFF ||
  c == 0x2028 ||
  c == 0x2029 ||
  (c >= 0x2000 && c <= 0x200A) ||
  c == 0x3000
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
fn is_hex_char(c : Int) -> Bool {
  is_ascii_digit(c) || (c >= 0x61 && c <= 0x66) || (c >= 0x41 && c <= 0x46)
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
  if nlen == 0 {
    return if from_idx < 0 { 0 } else if from_idx > slen { slen } else { from_idx }
  }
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
fn str_index_of_char_from(s : String, target : Int, from_idx : Int) -> Int {
  let len = s.length()
  let start = if from_idx < 0 { 0 } else { from_idx }
  for i = start; i < len; i = i + 1 {
    if s.code_unit_at(i).to_int() == target {
      return i
    }
  }
  -1
}

///|
fn str_contains(s : String, needle : String) -> Bool {
  str_index_of_from(s, needle, 0) >= 0
}

///|
fn split_char(s : String, sep : Int) -> Array[String] {
  let out : Array[String] = []
  let len = s.length()
  let mut start = 0
  for i = 0; i < len; i = i + 1 {
    if s.code_unit_at(i).to_int() == sep {
      out.push(slice_str(s, start, i))
      start = i + 1
    }
  }
  out.push(slice_str(s, start, len))
  out
}

///|
fn join_strs(parts : Array[String], sep : String) -> String {
  let buf = StringBuilder()
  for i = 0; i < parts.length(); i = i + 1 {
    if i > 0 {
      buf.write_string(sep)
    }
    buf.write_string(parts[i])
  }
  buf.to_string()
}

///|
fn utf8_byte_length(s : String) -> Int {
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
fn clip_code_points(s : String, max_cp : Int) -> (String, Int) {
  let len = s.length()
  let mut cp = 0
  let mut i = 0
  let mut cut = -1
  while i < len {
    let c = s.code_unit_at(i).to_int()
    let step = if c >= 0xD800 && c <= 0xDBFF && i + 1 < len {
      let n = s.code_unit_at(i + 1).to_int()
      if n >= 0xDC00 && n <= 0xDFFF { 2 } else { 1 }
    } else {
      1
    }
    if cp == max_cp {
      cut = i
    }
    cp = cp + 1
    i = i + step
  }
  if cut >= 0 {
    (slice_str(s, 0, cut), cp - max_cp)
  } else {
    (s, 0)
  }
}

///|
fn parse_nonneg_int(s : String) -> Int {
  let len = s.length()
  if len == 0 || len > 9 {
    return -1
  }
  let mut acc = 0
  for i = 0; i < len; i = i + 1 {
    let c = s.code_unit_at(i).to_int()
    if !is_ascii_digit(c) {
      return -1
    }
    acc = acc * 10 + (c - 0x30)
  }
  acc
}

///|
fn parse_nonneg_int64(s : String) -> Int64 {
  let len = s.length()
  if len == 0 || len > 15 {
    return -1L
  }
  let mut acc = 0L
  for i = 0; i < len; i = i + 1 {
    let c = s.code_unit_at(i).to_int()
    if !is_ascii_digit(c) {
      return -1L
    }
    acc = acc * 10L + (c - 0x30).to_int64()
  }
  acc
}

///|
fn is_finite_double(v : Double) -> Bool {
  v == v && v != (1.0 / 0.0) && v != (-1.0 / 0.0)
}

///|
fn is_safe_nonneg_int_double(v : Double) -> Bool {
  is_finite_double(v) && v >= 0.0 && v <= 9007199254740991.0 && v.floor() == v
}

///|
fn hex_digit_lower(n : Int) -> Char {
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
  let mut i = 0
  while i < len {
    let c = s.code_unit_at(i).to_int()
    if c == 0x22 {
      buf.write_string("\\\"")
      i = i + 1
    } else if c == 0x5C {
      buf.write_string("\\\\")
      i = i + 1
    } else if c == 0x08 {
      buf.write_string("\\b")
      i = i + 1
    } else if c == 0x0C {
      buf.write_string("\\f")
      i = i + 1
    } else if c == 0x0A {
      buf.write_string("\\n")
      i = i + 1
    } else if c == 0x0D {
      buf.write_string("\\r")
      i = i + 1
    } else if c == 0x09 {
      buf.write_string("\\t")
      i = i + 1
    } else if c < 0x20 {
      buf.write_string("\\u00")
      buf.write_char(hex_digit_lower((c >> 4) & 0xF))
      buf.write_char(hex_digit_lower(c & 0xF))
      i = i + 1
    } else if c >= 0xD800 && c <= 0xDBFF && i + 1 < len {
      let next = s.code_unit_at(i + 1).to_int()
      if next >= 0xDC00 && next <= 0xDFFF {
        buf.write_string(slice_str(s, i, i + 2))
        i = i + 2
      } else {
        buf.write_string(slice_str(s, i, i + 1))
        i = i + 1
      }
    } else {
      buf.write_string(slice_str(s, i, i + 1))
      i = i + 1
    }
  }
  buf.write_char('"')
}

///|
fn to_fixed_array(arr : Array[String]) -> FixedArray[String] {
  FixedArray::from_array(arr)
}

///|
fn ascii_to_upper(s : String) -> String {
  let len = s.length()
  let buf = StringBuilder()
  for i = 0; i < len; i = i + 1 {
    let c = s.code_unit_at(i).to_int()
    if c >= 0x61 && c <= 0x7A {
      buf.write_char(Int::unsafe_to_char(c - 32))
    } else {
      buf.write_string(slice_str(s, i, i + 1))
    }
  }
  buf.to_string()
}

///|
fn replace_underscores_with_spaces(s : String) -> String {
  let len = s.length()
  let buf = StringBuilder()
  for i = 0; i < len; i = i + 1 {
    let c = s.code_unit_at(i).to_int()
    if c == 0x5F {
      buf.write_char(' ')
    } else {
      buf.write_string(slice_str(s, i, i + 1))
    }
  }
  buf.to_string()
}

///|
fn first_line_of(s : String) -> String {
  let len = s.length()
  for i = 0; i < len; i = i + 1 {
    let c = s.code_unit_at(i).to_int()
    if c == 0x0A || c == 0x0D {
      return slice_str(s, 0, i)
    }
  }
  s
}

///|
fn compare_strings_lex(a : String, b : String) -> Int {
  let alen = a.length()
  let blen = b.length()
  let limit = if alen < blen { alen } else { blen }
  for i = 0; i < limit; i = i + 1 {
    let ca = a.code_unit_at(i).to_int()
    let cb = b.code_unit_at(i).to_int()
    if ca != cb {
      return if ca < cb { -1 } else { 1 }
    }
  }
  if alen < blen { -1 } else if alen > blen { 1 } else { 0 }
}

///|
fn sort_strings_lex(items : Array[String]) -> Unit {
  let n = items.length()
  for i = 1; i < n; i = i + 1 {
    let key = items[i]
    let mut j = i - 1
    while j >= 0 && compare_strings_lex(items[j], key) > 0 {
      items[j + 1] = items[j]
      j = j - 1
    }
    items[j + 1] = key
  }
}

///|
fn days_from_civil(y : Int, m : Int, d : Int) -> Int64 {
  let yr = (if m <= 2 { y - 1 } else { y }).to_int64()
  let era = if yr >= 0L { yr / 400L } else { (yr - 399L) / 400L }
  let yoe = yr - era * 400L
  let mp = (if m > 2 { m - 3 } else { m + 9 }).to_int64()
  let doy = (153L * mp + 2L) / 5L + (d - 1).to_int64()
  let doe = yoe * 365L + yoe / 4L - yoe / 100L + doy
  era * 146097L + doe - 719468L
}

///|
fn days_in_month(y : Int, m : Int) -> Int {
  if m == 2 {
    let leap = (y % 4 == 0 && y % 100 != 0) || y % 400 == 0
    if leap { 29 } else { 28 }
  } else if m == 4 || m == 6 || m == 9 || m == 11 {
    30
  } else {
    31
  }
}

///|
/// Parses an ISO-8601 / RFC-3339 timestamp string into epoch milliseconds (as Double, NaN on invalid).
/// Handles YYYY-MM-DD, YYYY-MM-DDTHH:MM(:SS(.fff...)?)?(Z|[+-]HH:MM).
fn parse_iso_timestamp_ms(raw : String) -> Double {
  let s = trim_js(raw)
  let len = s.length()
  if len < 10 {
    return 0.0 / 0.0
  }
  if s.code_unit_at(4).to_int() != 0x2D || s.code_unit_at(7).to_int() != 0x2D {
    return 0.0 / 0.0
  }
  let year = parse_nonneg_int(slice_str(s, 0, 4))
  let month = parse_nonneg_int(slice_str(s, 5, 7))
  let day = parse_nonneg_int(slice_str(s, 8, 10))
  if year < 0 || month < 1 || month > 12 || day < 1 || day > days_in_month(year, month) {
    return 0.0 / 0.0
  }
  if len == 10 {
    return (days_from_civil(year, month, day) * 86400000L).to_double()
  }
  let sep = s.code_unit_at(10).to_int()
  if sep != 0x54 && sep != 0x74 && sep != 0x20 {
    return 0.0 / 0.0
  }
  if len < 16 || s.code_unit_at(13).to_int() != 0x3A {
    return 0.0 / 0.0
  }
  let hour = parse_nonneg_int(slice_str(s, 11, 13))
  let minute = parse_nonneg_int(slice_str(s, 14, 16))
  if hour < 0 || hour > 23 || minute < 0 || minute > 59 {
    return 0.0 / 0.0
  }
  let mut pos = 16
  let mut second = 0
  let mut ms = 0
  if pos < len && s.code_unit_at(pos).to_int() == 0x3A {
    if pos + 3 > len {
      return 0.0 / 0.0
    }
    second = parse_nonneg_int(slice_str(s, pos + 1, pos + 3))
    if second < 0 || second > 59 {
      return 0.0 / 0.0
    }
    pos = pos + 3
    if pos < len && s.code_unit_at(pos).to_int() == 0x2E {
      pos = pos + 1
      let frac_start = pos
      while pos < len && is_ascii_digit(s.code_unit_at(pos).to_int()) {
        pos = pos + 1
      }
      let frac_len = pos - frac_start
      if frac_len == 0 {
        return 0.0 / 0.0
      }
      let d0 = s.code_unit_at(frac_start).to_int() - 0x30
      let d1 = if frac_len >= 2 { s.code_unit_at(frac_start + 1).to_int() - 0x30 } else { 0 }
      let d2 = if frac_len >= 3 { s.code_unit_at(frac_start + 2).to_int() - 0x30 } else { 0 }
      ms = d0 * 100 + d1 * 10 + d2
    }
  }
  let mut tz_offset_ms = 0L
  if pos < len {
    let tz = s.code_unit_at(pos).to_int()
    if tz == 0x5A || tz == 0x7A {
      if pos + 1 != len {
        return 0.0 / 0.0
      }
    } else if tz == 0x2B || tz == 0x2D {
      let sign = if tz == 0x2B { 1L } else { -1L }
      if pos + 6 != len || s.code_unit_at(pos + 3).to_int() != 0x3A {
        return 0.0 / 0.0
      }
      let tz_h = parse_nonneg_int(slice_str(s, pos + 1, pos + 3))
      let tz_m = parse_nonneg_int(slice_str(s, pos + 4, pos + 6))
      if tz_h < 0 || tz_h > 23 || tz_m < 0 || tz_m > 59 {
        return 0.0 / 0.0
      }
      tz_offset_ms = sign * ((tz_h * 60 + tz_m).to_int64() * 60000L)
    } else {
      return 0.0 / 0.0
    }
  }
  let total_ms = days_from_civil(year, month, day) * 86400000L +
    hour.to_int64() * 3600000L +
    minute.to_int64() * 60000L +
    second.to_int64() * 1000L +
    ms.to_int64() -
    tz_offset_ms
  total_ms.to_double()
}
