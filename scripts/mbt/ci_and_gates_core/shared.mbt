///|
fn is_ascii_ws(c : Int) -> Bool {
  c == 0x20 || c == 0x09 || c == 0x0A || c == 0x0D || c == 0x0B || c == 0x0C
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
fn is_ident_start(c : Int) -> Bool {
  is_ascii_alpha(c) || c == 0x5F
}

///|
fn is_ident_part(c : Int) -> Bool {
  is_ascii_alpha(c) || is_ascii_digit(c) || c == 0x5F
}

///|
fn is_hex_lower_or_digit(c : Int) -> Bool {
  is_ascii_digit(c) || (c >= 0x61 && c <= 0x66)
}

///|
fn is_hex_char(c : Int) -> Bool {
  is_hex_lower_or_digit(c) || (c >= 0x41 && c <= 0x46)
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
fn trim_str(s : String) -> String {
  let len = s.length()
  let mut start = 0
  while start < len && is_ascii_ws(s.code_unit_at(start).to_int()) {
    start = start + 1
  }
  let mut end = len
  while end > start && is_ascii_ws(s.code_unit_at(end - 1).to_int()) {
    end = end - 1
  }
  slice_str(s, start, end)
}

///|
fn to_lower_ascii(s : String) -> String {
  let buf = StringBuilder()
  let len = s.length()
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
fn to_upper_ascii(s : String) -> String {
  let buf = StringBuilder()
  let len = s.length()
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
fn parse_json_safe(raw : String) -> Json? {
  try {
    Some(@json.parse(raw))
  } catch {
    _ => None
  }
}

///|
fn j_obj(j : Json) -> Map[String, Json]? {
  match j {
    Object(m) => Some(m)
    _ => None
  }
}

///|
fn j_arr(j : Json) -> Array[Json]? {
  match j {
    Array(a) => Some(a)
    _ => None
  }
}

///|
fn j_str(j : Json) -> String? {
  match j {
    String(s) => Some(s)
    _ => None
  }
}

///|
fn j_bool(j : Json) -> Bool? {
  match j {
    True => Some(true)
    False => Some(false)
    _ => None
  }
}

///|
fn j_num(j : Json) -> Double? {
  match j {
    Number(n, ..) => Some(n)
    _ => None
  }
}

///|
fn obj_get_str(m : Map[String, Json], k : String, fallback : String) -> String {
  match m.get(k) {
    Some(String(s)) => s
    _ => fallback
  }
}

///|
fn obj_get_bool(m : Map[String, Json], k : String, fallback : Bool) -> Bool {
  match m.get(k) {
    Some(True) => true
    Some(False) => false
    _ => fallback
  }
}

///|
fn obj_get_int(m : Map[String, Json], k : String, fallback : Int) -> Int {
  match m.get(k) {
    Some(Number(n, ..)) => n.to_int()
    _ => fallback
  }
}

///|
fn obj_get_int64(m : Map[String, Json], k : String, fallback : Int64) -> Int64 {
  match m.get(k) {
    Some(Number(n, ..)) => n.to_int64()
    _ => fallback
  }
}

///|
fn obj_get_str_array(m : Map[String, Json], k : String) -> Array[String] {
  let out : Array[String] = []
  match m.get(k) {
    Some(Array(items)) =>
      for item in items {
        match item {
          String(s) => out.push(s)
          _ => ()
        }
      }
    _ => ()
  }
  out
}

///|
fn json_str_array(items : Array[String]) -> Json {
  let arr : Array[Json] = []
  for item in items {
    arr.push(Json::string(item))
  }
  Json::array(arr)
}

///|
fn round_pct_ratio(num : Int, den : Int) -> Double {
  if den <= 0 {
    return 0.0
  }
  let scaled = (num.to_double() * 1000.0 / den.to_double() + 0.5).floor()
  scaled / 10.0
}

///|
fn round_pct_default(num : Int, den : Int, empty_val : Double) -> Double {
  if den <= 0 {
    return empty_val
  }
  round_pct_ratio(num, den)
}

///|
fn sort_strings(items : Array[String]) -> Array[String] {
  let out : Array[String] = []
  for item in items {
    out.push(item)
  }
  out.sort_by(fn(a, b) { a.compare(b) })
  out
}

///|
fn normalize_lf(raw : String) -> String {
  let buf = StringBuilder()
  let len = raw.length()
  let mut i = 0
  while i < len {
    let c = raw.code_unit_at(i).to_int()
    if c == 0x0D && i + 1 < len && raw.code_unit_at(i + 1).to_int() == 0x0A {
      buf.write_char('\n')
      i = i + 2
    } else {
      buf.write_string(slice_str(raw, i, i + 1))
      i = i + 1
    }
  }
  buf.to_string()
}

///|
fn strip_line_and_block_comments(source : String) -> String {
  let buf = StringBuilder()
  let len = source.length()
  let mut i = 0
  while i < len {
    let c = source.code_unit_at(i).to_int()
    if c == 0x2F && i + 1 < len && source.code_unit_at(i + 1).to_int() == 0x2F {
      i = i + 2
      while i < len && source.code_unit_at(i).to_int() != 0x0A {
        i = i + 1
      }
      continue
    }
    if c == 0x2F && i + 1 < len && source.code_unit_at(i + 1).to_int() == 0x2A {
      i = i + 2
      while i + 1 < len &&
            !(source.code_unit_at(i).to_int() == 0x2A &&
            source.code_unit_at(i + 1).to_int() == 0x2F) {
        if source.code_unit_at(i).to_int() == 0x0A {
          buf.write_char('\n')
        }
        i = i + 1
      }
      if i + 1 < len {
        i = i + 2
      } else {
        i = len
      }
      continue
    }
    if c == 0x22 || c == 0x27 {
      let quote = c
      buf.write_string(slice_str(source, i, i + 1))
      i = i + 1
      while i < len {
        let ch = source.code_unit_at(i).to_int()
        if ch == 0x5C && i + 1 < len {
          buf.write_string(slice_str(source, i, i + 2))
          i = i + 2
          continue
        }
        buf.write_string(slice_str(source, i, i + 1))
        i = i + 1
        if ch == quote {
          break
        }
      }
      continue
    }
    buf.write_string(slice_str(source, i, i + 1))
    i = i + 1
  }
  buf.to_string()
}

///|
fn find_matching_delim(
  source : String,
  open_idx : Int,
  open_ch : Int,
  close_ch : Int,
) -> Int {
  let len = source.length()
  let mut depth = 0
  let mut i = open_idx
  while i < len {
    let c = source.code_unit_at(i).to_int()
    if c == 0x2F && i + 1 < len && source.code_unit_at(i + 1).to_int() == 0x2F {
      while i < len && source.code_unit_at(i).to_int() != 0x0A {
        i = i + 1
      }
      continue
    }
    if c == 0x22 {
      i = i + 1
      while i < len {
        let sc = source.code_unit_at(i).to_int()
        if sc == 0x5C {
          i = i + 2
          continue
        }
        i = i + 1
        if sc == 0x22 {
          break
        }
      }
      continue
    }
    if c == open_ch {
      depth = depth + 1
    } else if c == close_ch {
      depth = depth - 1
      if depth == 0 {
        return i
      }
    }
    i = i + 1
  }
  -1
}

///|
fn has_word(haystack : String, word : String) -> Bool {
  let wlen = word.length()
  let hlen = haystack.length()
  if wlen == 0 || wlen > hlen {
    return false
  }
  let mut pos = 0
  while pos <= hlen - wlen {
    let idx = str_index_of_from(haystack, word, pos)
    if idx < 0 {
      return false
    }
    let left_ok = idx == 0 || !is_ident_part(haystack.code_unit_at(idx - 1).to_int())
    let right_ok = idx + wlen == hlen ||
      !is_ident_part(haystack.code_unit_at(idx + wlen).to_int())
    if left_ok && right_ok {
      return true
    }
    pos = idx + 1
  }
  false
}

///|
fn count_word_occurrences(haystack : String, word : String) -> Int {
  let wlen = word.length()
  let hlen = haystack.length()
  if wlen == 0 || wlen > hlen {
    return 0
  }
  let mut count = 0
  let mut pos = 0
  while pos <= hlen - wlen {
    let idx = str_index_of_from(haystack, word, pos)
    if idx < 0 {
      break
    }
    let left_ok = idx == 0 || !is_ident_part(haystack.code_unit_at(idx - 1).to_int())
    let right_ok = idx + wlen == hlen ||
      !is_ident_part(haystack.code_unit_at(idx + wlen).to_int())
    if left_ok && right_ok {
      count = count + 1
    }
    pos = idx + 1
  }
  count
}

///|
fn count_lines_before(source : String, idx : Int) -> Int {
  let limit = if idx > source.length() { source.length() } else { idx }
  let mut line = 1
  for i = 0; i < limit; i = i + 1 {
    if source.code_unit_at(i).to_int() == 0x0A {
      line = line + 1
    }
  }
  line
}
