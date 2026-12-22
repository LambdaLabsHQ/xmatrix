///|
/// Shared UTF-16 string, ASCII parsing, URL encoding, UTF-8 byte length,
/// ISO-8601 timestamp parsing, and JSON utilities for `routes_orchestration`.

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
fn js_trim_end(s : String) -> String {
  let mut b = s.length()
  while b > 0 && is_js_space(cu_at(s, b - 1)) {
    b = b - 1
  }
  sub_str(s, 0, b)
}

///|
fn to_ascii_lower(s : String) -> String {
  let len = s.length()
  let mut needs = false
  for i = 0; i < len; i = i + 1 {
    let cu = cu_at(s, i)
    if cu >= 0x41 && cu <= 0x5A {
      needs = true
      break
    }
  }
  if !needs {
    return s
  }
  let sb = StringBuilder()
  for i = 0; i < len; i = i + 1 {
    let cu = cu_at(s, i)
    if cu >= 0x41 && cu <= 0x5A {
      sb.write_char(Int::unsafe_to_char(cu + 32))
    } else {
      sb.write_string(sub_str(s, i, i + 1))
    }
  }
  sb.to_string()
}

///|
fn is_ascii_alpha(cu : Int) -> Bool {
  (cu >= 0x41 && cu <= 0x5A) || (cu >= 0x61 && cu <= 0x7A)
}

///|
fn is_ascii_digit(cu : Int) -> Bool {
  cu >= 0x30 && cu <= 0x39
}

///|
fn is_ascii_alnum(cu : Int) -> Bool {
  is_ascii_alpha(cu) || is_ascii_digit(cu)
}

///|
fn is_word_cu(cu : Int) -> Bool {
  is_ascii_alnum(cu) || cu == 0x5F
}

///|
fn is_gh_name_cu(cu : Int) -> Bool {
  is_ascii_alnum(cu) || cu == 0x5F || cu == 0x2E || cu == 0x2D
}

///|
fn starts_with_str(s : String, prefix : String) -> Bool {
  let plen = prefix.length()
  if plen > s.length() {
    return false
  }
  for i = 0; i < plen; i = i + 1 {
    if cu_at(s, i) != cu_at(prefix, i) {
      return false
    }
  }
  true
}

///|
fn ends_with_str(s : String, suffix : String) -> Bool {
  let slen = s.length()
  let suflen = suffix.length()
  if suflen > slen {
    return false
  }
  let off = slen - suflen
  for i = 0; i < suflen; i = i + 1 {
    if cu_at(s, off + i) != cu_at(suffix, i) {
      return false
    }
  }
  true
}

///|
fn index_of_str_from(s : String, needle : String, start : Int) -> Int {
  let nlen = needle.length()
  let slen = s.length()
  if nlen == 0 {
    return if start < 0 { 0 } else if start > slen { slen } else { start }
  }
  if nlen > slen {
    return -1
  }
  let from = if start < 0 { 0 } else { start }
  let limit = slen - nlen
  for i = from; i <= limit; i = i + 1 {
    let mut ok = true
    for j = 0; j < nlen; j = j + 1 {
      if cu_at(s, i + j) != cu_at(needle, j) {
        ok = false
        break
      }
    }
    if ok {
      return i
    }
  }
  -1
}

///|
fn index_of_str(s : String, needle : String) -> Int {
  index_of_str_from(s, needle, 0)
}

///|
fn last_index_of_cu(s : String, target : Int) -> Int {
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
fn replace_all_str(s : String, needle : String, replacement : String) -> String {
  let nlen = needle.length()
  if nlen == 0 || nlen > s.length() {
    return s
  }
  let slen = s.length()
  let sb = StringBuilder()
  let mut i = 0
  let mut changed = false
  while i <= slen - nlen {
    let mut matched = true
    for j = 0; j < nlen; j = j + 1 {
      if cu_at(s, i + j) != cu_at(needle, j) {
        matched = false
        break
      }
    }
    if matched {
      sb.write_string(replacement)
      i = i + nlen
      changed = true
    } else {
      sb.write_string(sub_str(s, i, i + 1))
      i = i + 1
    }
  }
  if !changed {
    return s
  }
  if i < slen {
    sb.write_string(sub_str(s, i, slen))
  }
  sb.to_string()
}

///|
fn join_strings(parts : Array[String], sep : String) -> String {
  let len = parts.length()
  if len == 0 {
    return ""
  }
  if len == 1 {
    return parts[0]
  }
  let sb = StringBuilder()
  for i = 0; i < len; i = i + 1 {
    if i > 0 {
      sb.write_string(sep)
    }
    sb.write_string(parts[i])
  }
  sb.to_string()
}

///|
fn split_by_cu(s : String, delim : Int) -> Array[String] {
  let out : Array[String] = []
  let len = s.length()
  let mut start = 0
  for i = 0; i < len; i = i + 1 {
    if cu_at(s, i) == delim {
      out.push(sub_str(s, start, i))
      start = i + 1
    }
  }
  out.push(sub_str(s, start, len))
  out
}

///|
fn parse_pos_int_str(s : String) -> Int? {
  let len = s.length()
  if len == 0 || cu_at(s, 0) == 0x30 {
    return None
  }
  let mut acc : Int64 = 0L
  for i = 0; i < len; i = i + 1 {
    let cu = cu_at(s, i)
    if !is_ascii_digit(cu) {
      return None
    }
    acc = acc * 10L + (cu - 0x30).to_int64()
    if acc > 2147483647L {
      return None
    }
  }
  Some(acc.to_int())
}

///|
fn parse_safe_pos_int_double(s : String) -> Double? {
  let len = s.length()
  if len == 0 || cu_at(s, 0) == 0x30 {
    return None
  }
  let mut acc : Int64 = 0L
  for i = 0; i < len; i = i + 1 {
    let cu = cu_at(s, i)
    if !is_ascii_digit(cu) {
      return None
    }
    if acc > 900719925474099L {
      return None
    }
    acc = acc * 10L + (cu - 0x30).to_int64()
    if acc > 9007199254740991L {
      return None
    }
  }
  Some(acc.to_double())
}

///|
fn utf8_byte_length(s : String) -> Int {
  let len = s.length()
  let mut total = 0
  let mut i = 0
  while i < len {
    let cu = cu_at(s, i)
    if cu < 0x80 {
      total = total + 1
      i = i + 1
    } else if cu < 0x800 {
      total = total + 2
      i = i + 1
    } else if cu >= 0xD800 && cu <= 0xDBFF && i + 1 < len {
      let next = cu_at(s, i + 1)
      if next >= 0xDC00 && next <= 0xDFFF {
        total = total + 4
        i = i + 2
      } else {
        total = total + 3
        i = i + 1
      }
    } else {
      total = total + 3
      i = i + 1
    }
  }
  total
}

///|
fn hex_upper(n : Int) -> Char {
  let d = n & 0x0F
  if d < 10 {
    Int::unsafe_to_char(0x30 + d)
  } else {
    Int::unsafe_to_char(0x41 + (d - 10))
  }
}

///|
fn write_pct_byte(sb : StringBuilder, b : Int) -> Unit {
  sb.write_char('%')
  sb.write_char(hex_upper((b >> 4) & 0x0F))
  sb.write_char(hex_upper(b & 0x0F))
}

///|
fn encode_uri_component(s : String) -> String {
  let sb = StringBuilder()
  let len = s.length()
  let mut i = 0
  while i < len {
    let cu = cu_at(s, i)
    let unescaped = is_ascii_alnum(cu) ||
      cu == 0x2D ||
      cu == 0x5F ||
      cu == 0x2E ||
      cu == 0x21 ||
      cu == 0x7E ||
      cu == 0x2A ||
      cu == 0x27 ||
      cu == 0x28 ||
      cu == 0x29
    if unescaped {
      sb.write_char(Int::unsafe_to_char(cu))
      i = i + 1
    } else if cu < 0x80 {
      write_pct_byte(sb, cu)
      i = i + 1
    } else if cu < 0x800 {
      write_pct_byte(sb, 0xC0 | (cu >> 6))
      write_pct_byte(sb, 0x80 | (cu & 0x3F))
      i = i + 1
    } else if cu >= 0xD800 && cu <= 0xDBFF && i + 1 < len {
      let next = cu_at(s, i + 1)
      if next >= 0xDC00 && next <= 0xDFFF {
        let cp = 0x10000 + ((cu - 0xD800) << 10) + (next - 0xDC00)
        write_pct_byte(sb, 0xF0 | (cp >> 18))
        write_pct_byte(sb, 0x80 | ((cp >> 12) & 0x3F))
        write_pct_byte(sb, 0x80 | ((cp >> 6) & 0x3F))
        write_pct_byte(sb, 0x80 | (cp & 0x3F))
        i = i + 2
      } else {
        write_pct_byte(sb, 0xEF)
        write_pct_byte(sb, 0xBF)
        write_pct_byte(sb, 0xBD)
        i = i + 1
      }
    } else {
      write_pct_byte(sb, 0xE0 | (cu >> 12))
      write_pct_byte(sb, 0x80 | ((cu >> 6) & 0x3F))
      write_pct_byte(sb, 0x80 | (cu & 0x3F))
      i = i + 1
    }
  }
  sb.to_string()
}

///|
fn parse_fixed_digits(s : String, start : Int, count : Int) -> Int? {
  if start + count > s.length() {
    return None
  }
  let mut acc = 0
  for i = 0; i < count; i = i + 1 {
    let cu = cu_at(s, start + i)
    if !is_ascii_digit(cu) {
      return None
    }
    acc = acc * 10 + (cu - 0x30)
  }
  Some(acc)
}

///|
fn days_from_civil(y0 : Int, m : Int, d : Int) -> Int64 {
  let y = if m <= 2 { y0 - 1 } else { y0 }
  let era = if y >= 0 { y / 400 } else { (y - 399) / 400 }
  let yoe = y - era * 400
  let mp = if m > 2 { m - 3 } else { m + 9 }
  let doy = (153 * mp + 2) / 5 + d - 1
  let doe = yoe * 365 + yoe / 4 - yoe / 100 + doy
  era.to_int64() * 146097L + doe.to_int64() - 719468L
}

///|
fn parse_iso_ms(raw : String) -> Double? {
  let s = js_trim(raw)
  let len = s.length()
  if len < 10 {
    return None
  }
  if cu_at(s, 4) != 0x2D || cu_at(s, 7) != 0x2D {
    return None
  }
  let (year, month, day) = match
    (
      parse_fixed_digits(s, 0, 4),
      parse_fixed_digits(s, 5, 2),
      parse_fixed_digits(s, 8, 2),
    ) {
    (Some(y), Some(m), Some(d)) => (y, m, d)
    _ => return None
  }
  if month < 1 || month > 12 || day < 1 || day > 31 {
    return None
  }
  let mut hour = 0
  let mut min = 0
  let mut sec = 0
  let mut ms = 0
  let mut tz_min = 0
  if len > 10 {
    let sep = cu_at(s, 10)
    if sep != 0x54 && sep != 0x74 && sep != 0x20 {
      return None
    }
    if len < 16 || cu_at(s, 13) != 0x3A {
      return None
    }
    match (parse_fixed_digits(s, 11, 2), parse_fixed_digits(s, 14, 2)) {
      (Some(h), Some(mi)) => {
        hour = h
        min = mi
      }
      _ => return None
    }
    let mut pos = 16
    if pos < len && cu_at(s, pos) == 0x3A {
      match parse_fixed_digits(s, pos + 1, 2) {
        Some(sc) => {
          sec = sc
          pos = pos + 3
        }
        None => return None
      }
      if pos < len && cu_at(s, pos) == 0x2E {
        pos = pos + 1
        let mut mul = 100
        let mut digits = 0
        while pos < len && is_ascii_digit(cu_at(s, pos)) {
          if mul > 0 {
            ms = ms + (cu_at(s, pos) - 0x30) * mul
            mul = mul / 10
          }
          digits = digits + 1
          pos = pos + 1
        }
        if digits == 0 {
          return None
        }
      }
    }
    if pos < len {
      let tz = cu_at(s, pos)
      if tz == 0x5A || tz == 0x7A {
        if pos + 1 != len {
          return None
        }
      } else if tz == 0x2B || tz == 0x2D {
        let sign = if tz == 0x2B { 1 } else { -1 }
        let rest = len - (pos + 1)
        if rest == 5 && cu_at(s, pos + 3) == 0x3A {
          match (parse_fixed_digits(s, pos + 1, 2), parse_fixed_digits(s, pos + 4, 2)) {
            (Some(oh), Some(om)) => tz_min = sign * (oh * 60 + om)
            _ => return None
          }
        } else if rest == 4 {
          match (parse_fixed_digits(s, pos + 1, 2), parse_fixed_digits(s, pos + 3, 2)) {
            (Some(oh), Some(om)) => tz_min = sign * (oh * 60 + om)
            _ => return None
          }
        } else {
          return None
        }
      } else {
        return None
      }
    }
  }
  let days = days_from_civil(year, month, day)
  let total_sec = days * 86400L +
    hour.to_int64() * 3600L +
    min.to_int64() * 60L +
    sec.to_int64() -
    tz_min.to_int64() * 60L
  Some((total_sec * 1000L + ms.to_int64()).to_double())
}

///|
fn format_utc_yyyy_mm_dd_hh_mm(ms_f : Double) -> String {
  let total_sec = (ms_f / 1000.0).floor().to_int64()
  let mut days = total_sec / 86400L
  let mut rem = total_sec - days * 86400L
  if rem < 0L {
    rem = rem + 86400L
    days = days - 1L
  }
  let z = days + 719468L
  let era = (if z >= 0L { z } else { z - 146096L }) / 146097L
  let doe = (z - era * 146097L).to_int()
  let yoe = (doe - doe / 1460 + doe / 36524 - doe / 146096) / 365
  let y0 = yoe + era.to_int() * 400
  let doy = doe - (365 * yoe + yoe / 4 - yoe / 100)
  let mp = (5 * doy + 2) / 153
  let d = doy - (153 * mp + 2) / 5 + 1
  let m = if mp < 10 { mp + 3 } else { mp - 9 }
  let y = if m <= 2 { y0 + 1 } else { y0 }
  let hour = (rem / 3600L).to_int()
  let min = ((rem % 3600L) / 60L).to_int()
  let pad2 = fn(n : Int) -> String {
    if n < 10 { "0" + n.to_string() } else { n.to_string() }
  }
  let pad4 = fn(n : Int) -> String {
    let s = n.to_string()
    if s.length() == 1 {
      "000" + s
    } else if s.length() == 2 {
      "00" + s
    } else if s.length() == 3 {
      "0" + s
    } else {
      s
    }
  }
  pad4(y) + "-" + pad2(m) + "-" + pad2(d) + " " + pad2(hour) + ":" + pad2(min)
}

///|
fn parse_json_opt(raw : String) -> Json? {
  try Some(@json.parse(raw)) catch {
    _ => None
  }
}

///|
fn parse_json_obj_opt(raw : String) -> Map[String, Json]? {
  match parse_json_opt(raw) {
    Some(Object(m)) => Some(m)
    _ => None
  }
}

///|
fn j_obj(val : Json) -> Map[String, Json]? {
  match val {
    Object(m) => Some(m)
    _ => None
  }
}

///|
fn j_str(val : Json) -> String? {
  match val {
    String(s) => Some(s)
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
fn j_get_nonempty_str(m : Map[String, Json], key : String) -> String? {
  match j_get_str(m, key) {
    Some(s) => {
      let t = js_trim(s)
      if t.length() > 0 { Some(t) } else { None }
    }
    None => None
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
fn j_get_int(m : Map[String, Json], key : String) -> Int? {
  match j_get_num(m, key) {
    Some(n) => {
      let i = n.to_int()
      if i.to_double() == n { Some(i) } else { None }
    }
    None => None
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
fn j_get_obj(m : Map[String, Json], key : String) -> Map[String, Json]? {
  match m.get(key) {
    Some(Object(o)) => Some(o)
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
fn j_set_opt_str(m : Map[String, Json], key : String, val : String?) -> Unit {
  match val {
    Some(s) => m[key] = Json::string(s)
    None => ()
  }
}

///|
fn j_set_opt_num(m : Map[String, Json], key : String, val : Double?) -> Unit {
  match val {
    Some(n) => m[key] = Json::number(n)
    None => ()
  }
}

///|
fn j_set_opt_bool(m : Map[String, Json], key : String, val : Bool?) -> Unit {
  match val {
    Some(b) => m[key] = Json::boolean(b)
    None => ()
  }
}

///|
fn j_str_array(items : Array[String]) -> Json {
  let out : Array[Json] = []
  for s in items {
    out.push(Json::string(s))
  }
  Json::array(out)
}

///|
fn j_read_str_array(val : Json?) -> Array[String] {
  let out : Array[String] = []
  match val {
    Some(Array(items)) =>
      for item in items {
        match j_str(item) {
          Some(s) => out.push(s)
          None => ()
        }
      }
    _ => ()
  }
  out
}

///|
fn str_array_contains(arr : Array[String], needle : String) -> Bool {
  for s in arr {
    if s == needle {
      return true
    }
  }
  false
}

///|
fn fixed_str_array(arr : Array[String]) -> FixedArray[String] {
  FixedArray::makei(arr.length(), fn(i) { arr[i] })
}

///|
fn js_str_cmp(a : String, b : String) -> Int {
  let al = a.length()
  let bl = b.length()
  let n = if al < bl { al } else { bl }
  for i = 0; i < n; i = i + 1 {
    let ca = cu_at(a, i)
    let cb = cu_at(b, i)
    if ca != cb {
      return if ca < cb { -1 } else { 1 }
    }
  }
  if al < bl { -1 } else if al > bl { 1 } else { 0 }
}

///|
fn ascii_case_cmp(a : String, b : String) -> Int {
  let la = to_ascii_lower(a)
  let lb = to_ascii_lower(b)
  let c = js_str_cmp(la, lb)
  if c != 0 { c } else { js_str_cmp(a, b) }
}
