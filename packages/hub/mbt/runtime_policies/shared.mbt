///|
fn cu_at(s : String, i : Int) -> Int {
  s.code_unit_at(i).to_int()
}

///|
fn is_js_ws(c : Int) -> Bool {
  c == 0x20 ||
  (c >= 0x09 && c <= 0x0D) ||
  c == 0xA0 ||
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
fn slice_str(s : String, start : Int, end : Int) -> String {
  let len = s.length()
  let a = if start < 0 { 0 } else if start > len { len } else { start }
  let b = if end < a { a } else if end > len { len } else { end }
  if a == 0 && b == len {
    s
  } else if b <= a {
    ""
  } else {
    s.unsafe_substring(start=a, end=b)
  }
}

///|
fn trim_js(s : String) -> String {
  let len = s.length()
  let mut start = 0
  while start < len && is_js_ws(cu_at(s, start)) {
    start = start + 1
  }
  let mut end = len
  while end > start && is_js_ws(cu_at(s, end - 1)) {
    end = end - 1
  }
  slice_str(s, start, end)
}

///|
fn collapse_ws_trim(s : String) -> String {
  let trimmed = trim_js(s)
  let len = trimmed.length()
  if len == 0 {
    return ""
  }
  let buf = StringBuilder()
  let mut i = 0
  let mut in_ws = false
  while i < len {
    let c = cu_at(trimmed, i)
    if is_js_ws(c) {
      if !in_ws {
        buf.write_char(' ')
        in_ws = true
      }
      i = i + 1
    } else {
      in_ws = false
      buf.write_string(slice_str(trimmed, i, i + 1))
      i = i + 1
    }
  }
  buf.to_string()
}

///|
fn str_starts_with_at(s : String, pos : Int, prefix : String) -> Bool {
  let plen = prefix.length()
  if pos < 0 || pos + plen > s.length() {
    return false
  }
  for i = 0; i < plen; i = i + 1 {
    if s.code_unit_at(pos + i) != prefix.code_unit_at(i) {
      return false
    }
  }
  true
}

///|
fn str_starts_with(s : String, prefix : String) -> Bool {
  str_starts_with_at(s, 0, prefix)
}

///|
fn str_ends_with(s : String, suffix : String) -> Bool {
  let slen = suffix.length()
  let len = s.length()
  if len < slen {
    return false
  }
  str_starts_with_at(s, len - slen, suffix)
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
    if str_starts_with_at(s, i, needle) {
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
fn str_last_index_of_char(s : String, target : Int) -> Int {
  let mut i = s.length() - 1
  while i >= 0 {
    if cu_at(s, i) == target {
      return i
    }
    i = i - 1
  }
  -1
}

///|
fn split_char(s : String, sep : Int) -> Array[String] {
  let out : Array[String] = []
  let len = s.length()
  let mut start = 0
  for i = 0; i < len; i = i + 1 {
    if cu_at(s, i) == sep {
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
fn ascii_to_lower(s : String) -> String {
  let len = s.length()
  let buf = StringBuilder()
  for i = 0; i < len; i = i + 1 {
    let c = cu_at(s, i)
    if is_ascii_upper(c) {
      buf.write_char(Int::unsafe_to_char(c + 32))
    } else {
      buf.write_string(slice_str(s, i, i + 1))
    }
  }
  buf.to_string()
}

///|
fn ascii_to_upper(s : String) -> String {
  let len = s.length()
  let buf = StringBuilder()
  for i = 0; i < len; i = i + 1 {
    let c = cu_at(s, i)
    if is_ascii_lower(c) {
      buf.write_char(Int::unsafe_to_char(c - 32))
    } else {
      buf.write_string(slice_str(s, i, i + 1))
    }
  }
  buf.to_string()
}

///|
fn utf8_byte_length(s : String) -> Int {
  let len = s.length()
  let mut bytes = 0
  let mut i = 0
  while i < len {
    let c = cu_at(s, i)
    if c <= 0x7F {
      bytes = bytes + 1
      i = i + 1
    } else if c <= 0x7FF {
      bytes = bytes + 2
      i = i + 1
    } else if c >= 0xD800 && c <= 0xDBFF && i + 1 < len {
      let next = cu_at(s, i + 1)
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
fn parse_nonneg_int(s : String) -> Int {
  let len = s.length()
  if len == 0 || len > 9 {
    return -1
  }
  let mut acc = 0
  for i = 0; i < len; i = i + 1 {
    let c = cu_at(s, i)
    if !is_ascii_digit(c) {
      return -1
    }
    acc = acc * 10 + (c - 0x30)
  }
  acc
}

///|
fn is_finite_double(v : Double) -> Bool {
  v == v && v != 1.0 / 0.0 && v != -1.0 / 0.0
}

///|
fn is_safe_nonneg_int_double(v : Double) -> Bool {
  is_finite_double(v) && v >= 0.0 && v <= 9007199254740991.0 && v.floor() == v
}

///|
fn is_safe_pos_int_double(v : Double) -> Bool {
  is_finite_double(v) && v >= 1.0 && v <= 9007199254740991.0 && v.floor() == v
}

///|
fn clamp_nonneg_duration(v : Double) -> Double {
  if is_finite_double(v) && v >= 0.0 {
    v
  } else {
    0.0
  }
}

///|
fn compare_strings_lex(a : String, b : String) -> Int {
  let alen = a.length()
  let blen = b.length()
  let limit = if alen < blen { alen } else { blen }
  for i = 0; i < limit; i = i + 1 {
    let ca = cu_at(a, i)
    let cb = cu_at(b, i)
    if ca != cb {
      return if ca < cb { -1 } else { 1 }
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
fn parse_iso_timestamp_ms(raw : String) -> Double {
  let s = trim_js(raw)
  let len = s.length()
  if len < 10 {
    return 0.0 / 0.0
  }
  if cu_at(s, 4) != 0x2D || cu_at(s, 7) != 0x2D {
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
  let sep = cu_at(s, 10)
  if sep != 0x54 && sep != 0x74 && sep != 0x20 {
    return 0.0 / 0.0
  }
  if len < 16 || cu_at(s, 13) != 0x3A {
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
  if pos < len && cu_at(s, pos) == 0x3A {
    if pos + 3 > len {
      return 0.0 / 0.0
    }
    second = parse_nonneg_int(slice_str(s, pos + 1, pos + 3))
    if second < 0 || second > 59 {
      return 0.0 / 0.0
    }
    pos = pos + 3
    if pos < len && cu_at(s, pos) == 0x2E {
      pos = pos + 1
      let frac_start = pos
      while pos < len && is_ascii_digit(cu_at(s, pos)) {
        pos = pos + 1
      }
      let frac_len = pos - frac_start
      if frac_len == 0 {
        return 0.0 / 0.0
      }
      let d0 = cu_at(s, frac_start) - 0x30
      let d1 = if frac_len >= 2 { cu_at(s, frac_start + 1) - 0x30 } else { 0 }
      let d2 = if frac_len >= 3 { cu_at(s, frac_start + 2) - 0x30 } else { 0 }
      ms = d0 * 100 + d1 * 10 + d2
    }
  }
  let mut tz_offset_ms = 0L
  if pos < len {
    let tz = cu_at(s, pos)
    if tz == 0x5A || tz == 0x7A {
      if pos + 1 != len {
        return 0.0 / 0.0
      }
    } else if tz == 0x2B || tz == 0x2D {
      let sign = if tz == 0x2B { 1L } else { -1L }
      if pos + 6 != len || cu_at(s, pos + 3) != 0x3A {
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

///|
fn parse_json_opt(raw : String) -> Json? {
  if raw.length() == 0 {
    return None
  }
  let parsed : Result[Json, _] = try Ok(@json.parse(raw)) catch {
    _ => Err(())
  }
  match parsed {
    Ok(v) => Some(v)
    Err(_) => None
  }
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
fn hex_digit_upper(n : Int) -> Char {
  if n < 10 {
    Int::unsafe_to_char(0x30 + n)
  } else {
    Int::unsafe_to_char(0x41 + (n - 10))
  }
}

///|
fn write_json_string(buf : StringBuilder, s : String) -> Unit {
  buf.write_char('"')
  let len = s.length()
  for i = 0; i < len; i = i + 1 {
    let c = cu_at(s, i)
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
    } else if c < 0x20 {
      buf.write_string("\\u00")
      buf.write_char(hex_digit_lower((c >> 4) & 0xF))
      buf.write_char(hex_digit_lower(c & 0xF))
    } else {
      buf.write_string(slice_str(s, i, i + 1))
    }
  }
  buf.write_char('"')
}

///|
fn json_string_literal(s : String) -> String {
  let buf = StringBuilder()
  write_json_string(buf, s)
  buf.to_string()
}

///|
fn write_json_value(buf : StringBuilder, j : Json, sort_keys : Bool) -> Unit {
  match j {
    Null => buf.write_string("null")
    True => buf.write_string("true")
    False => buf.write_string("false")
    Number(n, ..) =>
      if !is_finite_double(n) {
        buf.write_string("null")
      } else {
        buf.write_string(Json::number(n).stringify())
      }
    String(s) => write_json_string(buf, s)
    Array(arr) => {
      buf.write_char('[')
      for i = 0; i < arr.length(); i = i + 1 {
        if i > 0 {
          buf.write_char(',')
        }
        write_json_value(buf, arr[i], sort_keys)
      }
      buf.write_char(']')
    }
    Object(m) => {
      buf.write_char('{')
      let keys : Array[String] = []
      for k, _ in m {
        keys.push(k)
      }
      if sort_keys {
        sort_strings_lex(keys)
      }
      for i = 0; i < keys.length(); i = i + 1 {
        if i > 0 {
          buf.write_char(',')
        }
        let k = keys[i]
        write_json_string(buf, k)
        buf.write_char(':')
        write_json_value(buf, m[k], sort_keys)
      }
      buf.write_char('}')
    }
  }
}

///|
fn canonical_json_stringify(j : Json) -> String {
  let buf = StringBuilder()
  write_json_value(buf, j, true)
  buf.to_string()
}

///|
fn compact_json_stringify(j : Json) -> String {
  let buf = StringBuilder()
  write_json_value(buf, j, false)
  buf.to_string()
}

///|
fn write_indent(buf : StringBuilder, spaces : Int) -> Unit {
  for i = 0; i < spaces; i = i + 1 {
    buf.write_char(' ')
  }
}

///|
fn write_json_pretty(buf : StringBuilder, j : Json, level : Int) -> Unit {
  match j {
    Array(arr) =>
      if arr.length() == 0 {
        buf.write_string("[]")
      } else {
        buf.write_string("[\n")
        for i = 0; i < arr.length(); i = i + 1 {
          if i > 0 {
            buf.write_string(",\n")
          }
          write_indent(buf, (level + 1) * 2)
          write_json_pretty(buf, arr[i], level + 1)
        }
        buf.write_char('\n')
        write_indent(buf, level * 2)
        buf.write_char(']')
      }
    Object(m) => {
      let keys : Array[String] = []
      for k, _ in m {
        keys.push(k)
      }
      if keys.length() == 0 {
        buf.write_string("{}")
      } else {
        buf.write_string("{\n")
        for i = 0; i < keys.length(); i = i + 1 {
          if i > 0 {
            buf.write_string(",\n")
          }
          let k = keys[i]
          write_indent(buf, (level + 1) * 2)
          write_json_string(buf, k)
          buf.write_string(": ")
          write_json_pretty(buf, m[k], level + 1)
        }
        buf.write_char('\n')
        write_indent(buf, level * 2)
        buf.write_char('}')
      }
    }
    _ => write_json_value(buf, j, false)
  }
}

///|
fn pretty_json_stringify(j : Json) -> String {
  let buf = StringBuilder()
  write_json_pretty(buf, j, 0)
  buf.to_string()
}

///|
fn longest_run_of_char(s : String, target : Int) -> Int {
  let len = s.length()
  let mut best = 0
  let mut i = 0
  while i < len {
    if cu_at(s, i) == target {
      let start = i
      while i < len && cu_at(s, i) == target {
        i = i + 1
      }
      let run = i - start
      if run > best {
        best = run
      }
    } else {
      i = i + 1
    }
  }
  best
}

///|
fn quote_retrieved_text_mbt(value : String) -> String {
  let backticks = longest_run_of_char(value, 0x60)
  let tildes = longest_run_of_char(value, 0x7E)
  let ch = if backticks <= tildes { '`' } else { '~' }
  let min_run = if backticks < tildes { backticks } else { tildes }
  let count = if min_run + 1 > 3 { min_run + 1 } else { 3 }
  let buf = StringBuilder()
  for i = 0; i < count; i = i + 1 {
    buf.write_char(ch)
  }
  let fence = buf.to_string()
  fence + "\n" + value + "\n" + fence
}
