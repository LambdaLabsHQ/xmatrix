///|
fn cu_at(s : String, i : Int) -> Int {
  s.code_unit_at(i).to_int()
}

///|
fn sub_str(s : String, start : Int, end : Int) -> String {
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
fn is_js_space(cu : Int) -> Bool {
  cu == 0x20 ||
  (cu >= 0x09 && cu <= 0x0D) ||
  cu == 0x00A0 ||
  cu == 0x1680 ||
  (cu >= 0x2000 && cu <= 0x200A) ||
  cu == 0x2028 ||
  cu == 0x2029 ||
  cu == 0x202F ||
  cu == 0x205F ||
  cu == 0x3000 ||
  cu == 0xFEFF
}

///|
fn js_trim(s : String) -> String {
  let len = s.length()
  let mut a = 0
  while a < len && is_js_space(cu_at(s, a)) {
    a = a + 1
  }
  let mut b = len
  while b > a && is_js_space(cu_at(s, b - 1)) {
    b = b - 1
  }
  sub_str(s, a, b)
}

///|
fn js_trim_start(s : String) -> String {
  let len = s.length()
  let mut a = 0
  while a < len && is_js_space(cu_at(s, a)) {
    a = a + 1
  }
  sub_str(s, a, len)
}

///|
fn ascii_lower(s : String) -> String {
  let len = s.length()
  let mut changed = false
  for i = 0; i < len; i = i + 1 {
    let c = cu_at(s, i)
    if c >= 65 && c <= 90 {
      changed = true
      break
    }
  }
  if !changed {
    return s
  }
  let sb = StringBuilder()
  for i = 0; i < len; i = i + 1 {
    let c = cu_at(s, i)
    if c >= 65 && c <= 90 {
      sb.write_char(Int::unsafe_to_char(c + 32))
    } else {
      sb.write_string(sub_str(s, i, i + 1))
    }
  }
  sb.to_string()
}

///|
fn ascii_upper(s : String) -> String {
  let len = s.length()
  let mut changed = false
  for i = 0; i < len; i = i + 1 {
    let c = cu_at(s, i)
    if c >= 97 && c <= 122 {
      changed = true
      break
    }
  }
  if !changed {
    return s
  }
  let sb = StringBuilder()
  for i = 0; i < len; i = i + 1 {
    let c = cu_at(s, i)
    if c >= 97 && c <= 122 {
      sb.write_char(Int::unsafe_to_char(c - 32))
    } else {
      sb.write_string(sub_str(s, i, i + 1))
    }
  }
  sb.to_string()
}

///|
fn is_ascii_alpha(c : Int) -> Bool {
  (c >= 65 && c <= 90) || (c >= 97 && c <= 122)
}

///|
fn is_ascii_digit(c : Int) -> Bool {
  c >= 48 && c <= 57
}

///|
fn is_ascii_alnum(c : Int) -> Bool {
  is_ascii_alpha(c) || is_ascii_digit(c)
}

///|
fn hex_digit_val(c : Int) -> Int {
  if c >= 48 && c <= 57 {
    c - 48
  } else if c >= 65 && c <= 70 {
    c - 55
  } else if c >= 97 && c <= 102 {
    c - 87
  } else {
    -1
  }
}

///|
fn starts_with_at(s : String, pos : Int, prefix : String) -> Bool {
  let plen = prefix.length()
  if pos < 0 || pos + plen > s.length() {
    return false
  }
  for i = 0; i < plen; i = i + 1 {
    if cu_at(s, pos + i) != cu_at(prefix, i) {
      return false
    }
  }
  true
}

///|
fn index_of_str(s : String, needle : String, from : Int) -> Int {
  let slen = s.length()
  let nlen = needle.length()
  if nlen == 0 {
    return if from < 0 { 0 } else if from > slen { slen } else { from }
  }
  let start = if from < 0 { 0 } else { from }
  let limit = slen - nlen
  if start > limit {
    return -1
  }
  let first = cu_at(needle, 0)
  for i = start; i <= limit; i = i + 1 {
    if cu_at(s, i) == first {
      let mut ok = true
      for j = 1; j < nlen; j = j + 1 {
        if cu_at(s, i + j) != cu_at(needle, j) {
          ok = false
          break
        }
      }
      if ok {
        return i
      }
    }
  }
  -1
}

///|
fn index_of_char(s : String, target : Int, from : Int) -> Int {
  let len = s.length()
  for i = from; i < len; i = i + 1 {
    if cu_at(s, i) == target {
      return i
    }
  }
  -1
}

///|
fn join_strings(items : Array[String], sep : String) -> String {
  let n = items.length()
  if n == 0 {
    return ""
  }
  if n == 1 {
    return items[0]
  }
  let sb = StringBuilder()
  for i = 0; i < n; i = i + 1 {
    if i > 0 {
      sb.write_string(sep)
    }
    sb.write_string(items[i])
  }
  sb.to_string()
}

///|
fn compare_strings(a : String, b : String) -> Int {
  let alen = a.length()
  let blen = b.length()
  let min_len = if alen < blen { alen } else { blen }
  for i = 0; i < min_len; i = i + 1 {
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
fn utf8_byte_length(s : String) -> Int {
  let len = s.length()
  let mut bytes = 0
  let mut i = 0
  while i < len {
    let cu = cu_at(s, i)
    if cu < 0x80 {
      bytes = bytes + 1
      i = i + 1
    } else if cu < 0x800 {
      bytes = bytes + 2
      i = i + 1
    } else if cu >= 0xD800 &&
      cu <= 0xDBFF &&
      i + 1 < len &&
      cu_at(s, i + 1) >= 0xDC00 &&
      cu_at(s, i + 1) <= 0xDFFF {
      bytes = bytes + 4
      i = i + 2
    } else {
      bytes = bytes + 3
      i = i + 1
    }
  }
  bytes
}

///|
fn pad_int(n : Int, width : Int) -> String {
  let raw = n.to_string()
  if raw.length() >= width {
    return raw
  }
  let sb = StringBuilder()
  for i = raw.length(); i < width; i = i + 1 {
    sb.write_char('0')
  }
  sb.write_string(raw)
  sb.to_string()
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
fn days_from_civil(y_in : Int, m : Int, d : Int) -> Int {
  let y = if m <= 2 { y_in - 1 } else { y_in }
  let era = if y >= 0 { y / 400 } else { (y - 399) / 400 }
  let yoe = y - era * 400
  let mp = if m > 2 { m - 3 } else { m + 9 }
  let doy = (153 * mp + 2) / 5 + d - 1
  let doe = yoe * 365 + yoe / 4 - yoe / 100 + doy
  era * 146097 + doe - 719468
}

///|
fn format_ymd_from_days(days : Int) -> String {
  let (year, month, day) = civil_from_days(days)
  let year_str = if year < 0 {
    "-" + pad_int(-year, 6)
  } else if year > 9999 {
    "+" + pad_int(year, 6)
  } else {
    pad_int(year, 4)
  }
  year_str + "-" + pad_int(month, 2) + "-" + pad_int(day, 2)
}

///|
fn format_iso_ms(ms : Double) -> String {
  let day_ms = 86400000.0
  let days_f = (ms / day_ms).floor()
  let rem = (ms - days_f * day_ms).to_int()
  let ymd = format_ymd_from_days(days_f.to_int())
  let hour = rem / 3600000
  let rem1 = rem % 3600000
  let minute = rem1 / 60000
  let rem2 = rem1 % 60000
  let second = rem2 / 1000
  let millis = rem2 % 1000
  ymd +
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
fn parse_fixed_digits(s : String, pos : Int, count : Int) -> Int? {
  if pos + count > s.length() {
    return None
  }
  let mut acc = 0
  for i = 0; i < count; i = i + 1 {
    let c = cu_at(s, pos + i)
    if c < 48 || c > 57 {
      return None
    }
    acc = acc * 10 + (c - 48)
  }
  Some(acc)
}

///|
fn is_leap_year(y : Int) -> Bool {
  (y % 4 == 0 && y % 100 != 0) || y % 400 == 0
}

///|
fn days_in_month(y : Int, m : Int) -> Int {
  match m {
    1 | 3 | 5 | 7 | 8 | 10 | 12 => 31
    4 | 6 | 9 | 11 => 30
    2 => if is_leap_year(y) { 29 } else { 28 }
    _ => 0
  }
}

///|
fn parse_iso_datetime_ms(raw : String) -> Double? {
  let s = js_trim(raw)
  let len = s.length()
  if len == 10 && cu_at(s, 4) == 45 && cu_at(s, 7) == 45 {
    match
      (
        parse_fixed_digits(s, 0, 4),
        parse_fixed_digits(s, 5, 2),
        parse_fixed_digits(s, 8, 2),
      ) {
      (Some(year), Some(month), Some(day)) => {
        if month < 1 || month > 12 || day < 1 || day > 31 {
          return None
        }
        return Some(days_from_civil(year, month, day).to_double() * 86400000.0)
      }
      _ => return None
    }
  }
  if len < 20 ||
    cu_at(s, 4) != 45 ||
    cu_at(s, 7) != 45 ||
    (cu_at(s, 10) != 84 && cu_at(s, 10) != 116) ||
    cu_at(s, 13) != 58 ||
    cu_at(s, 16) != 58 {
    return None
  }
  match
    (
      parse_fixed_digits(s, 0, 4),
      parse_fixed_digits(s, 5, 2),
      parse_fixed_digits(s, 8, 2),
      parse_fixed_digits(s, 11, 2),
      parse_fixed_digits(s, 14, 2),
      parse_fixed_digits(s, 17, 2),
    ) {
    (
      Some(year),
      Some(month),
      Some(day),
      Some(hour),
      Some(minute),
      Some(second),
    ) => {
      if month < 1 ||
        month > 12 ||
        day < 1 ||
        day > 31 ||
        hour > 24 ||
        minute > 59 ||
        second > 59 ||
        (hour == 24 && (minute != 0 || second != 0)) {
        return None
      }
      let mut pos = 19
      let mut millis = 0
      if pos < len && cu_at(s, pos) == 46 {
        pos = pos + 1
        let frac_start = pos
        let mut scale = 100
        while pos < len && is_ascii_digit(cu_at(s, pos)) {
          if scale > 0 {
            millis = millis + (cu_at(s, pos) - 48) * scale
            scale = scale / 10
          }
          pos = pos + 1
        }
        if pos == frac_start {
          return None
        }
      }
      if hour == 24 && millis != 0 {
        return None
      }
      let tz_offset_ms = if pos == len - 1 &&
        (cu_at(s, pos) == 90 || cu_at(s, pos) == 122) {
        0.0
      } else if pos + 6 == len &&
        (cu_at(s, pos) == 43 || cu_at(s, pos) == 45) &&
        cu_at(s, pos + 3) == 58 {
        match (parse_fixed_digits(s, pos + 1, 2), parse_fixed_digits(s, pos + 4, 2)) {
          (Some(oh), Some(om)) => {
            if oh > 23 || om > 59 {
              return None
            }
            let sign = if cu_at(s, pos) == 43 { 1.0 } else { -1.0 }
            sign * ((oh * 60 + om) * 60000).to_double()
          }
          _ => return None
        }
      } else {
        return None
      }
      let days = days_from_civil(year, month, day)
      Some(
        days.to_double() * 86400000.0 +
        ((hour * 3600 + minute * 60 + second) * 1000 + millis).to_double() -
        tz_offset_ms,
      )
    }
    _ => None
  }
}

///|
fn is_finite_double(n : Double) -> Bool {
  !n.is_nan() && !n.is_inf()
}

///|
fn is_safe_int_double(n : Double) -> Bool {
  is_finite_double(n) &&
  n.floor() == n &&
  n >= -9007199254740991.0 &&
  n <= 9007199254740991.0
}

///|
fn parse_json_opt(raw : String) -> Json? {
  if raw.length() == 0 {
    return None
  }
  let parsed : Result[Json, _] = try Ok(@json.parse(raw)) catch { _ => Err(()) }
  match parsed {
    Ok(v) => Some(v)
    Err(_) => None
  }
}

///|
let mbt_json_sentinel_key : String = "\u{0000}$xm"

///|
fn sentinel_tag(j : Json) -> String? {
  match j {
    Object(m) =>
      if m.length() == 1 {
        match m.get(mbt_json_sentinel_key) {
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
fn unwrap_sentinel_envelope(raw : String) -> Json? {
  match parse_json_opt(raw) {
    Some(Object(m)) => m.get("v")
    _ => None
  }
}

///|
fn is_sentinel_undefined(j : Json) -> Bool {
  sentinel_tag(j) == Some("u")
}

///|
fn j_obj(j : Json) -> Map[String, Json]? {
  match j {
    Object(m) => if sentinel_tag(j) is Some(_) { None } else { Some(m) }
    _ => None
  }
}

///|
fn j_get_str(m : Map[String, Json], key : String) -> String? {
  match m.get(key) {
    Some(String(s)) => Some(s)
    _ => None
  }
}

///|
fn j_get_bool(m : Map[String, Json], key : String) -> Bool? {
  match m.get(key) {
    Some(True) => Some(true)
    Some(False) => Some(false)
    _ => None
  }
}

///|
fn j_get_num(m : Map[String, Json], key : String) -> Double? {
  match m.get(key) {
    Some(Number(n, ..)) => Some(n)
    _ => None
  }
}

///|
fn j_get_arr(m : Map[String, Json], key : String) -> Array[Json]? {
  match m.get(key) {
    Some(Array(a)) => Some(a)
    _ => None
  }
}

///|
fn j_get_obj(m : Map[String, Json], key : String) -> Map[String, Json]? {
  match m.get(key) {
    Some(v) => j_obj(v)
    _ => None
  }
}

///|
fn clone_json_map(m : Map[String, Json]) -> Map[String, Json] {
  let out : Map[String, Json] = Map([])
  for k, v in m {
    out[k] = v
  }
  out
}

///|
fn parse_int64_strict(s : String) -> Int64? {
  let len = s.length()
  if len == 0 {
    return None
  }
  let mut i = 0
  let mut neg = false
  if cu_at(s, 0) == 45 {
    neg = true
    i = 1
  }
  if i >= len {
    return None
  }
  let mut acc : Int64 = 0L
  while i < len {
    let c = cu_at(s, i)
    if c < 48 || c > 57 {
      return None
    }
    let d = (c - 48).to_int64()
    if acc > 922337203685477580L {
      return None
    }
    acc = acc * 10L + d
    i = i + 1
  }
  Some(if neg { -acc } else { acc })
}
