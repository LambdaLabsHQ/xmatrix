///| Shared UTF-16 string, whitespace, JSON sentinel decoding, and math helpers
/// for `xmatrix/web_mbt/voice_workspace_models`.

///|
fn vw_is_ws(c : Int) -> Bool {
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
fn vw_slice(s : String, start : Int, end : Int) -> String {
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
fn vw_trim(s : String) -> String {
  let len = s.length()
  let mut start = 0
  while start < len && vw_is_ws(s.code_unit_at(start).to_int()) {
    start += 1
  }
  let mut end = len
  while end > start && vw_is_ws(s.code_unit_at(end - 1).to_int()) {
    end -= 1
  }
  vw_slice(s, start, end)
}

///|
fn vw_trim_end(s : String) -> String {
  let mut end = s.length()
  while end > 0 && vw_is_ws(s.code_unit_at(end - 1).to_int()) {
    end -= 1
  }
  vw_slice(s, 0, end)
}

///|
fn vw_lower_ascii(s : String) -> String {
  let len = s.length()
  let buf = StringBuilder()
  let mut changed = false
  for i = 0; i < len; i = i + 1 {
    let c = s.code_unit_at(i).to_int()
    if c >= 0x41 && c <= 0x5A {
      changed = true
      buf.write_char(Int::unsafe_to_char(c + 32))
    } else {
      buf.write_string(vw_slice(s, i, i + 1))
    }
  }
  if changed { buf.to_string() } else { s }
}

///|
fn vw_collapse_ws(s : String) -> String {
  let len = s.length()
  let buf = StringBuilder()
  let mut in_ws = true
  for i = 0; i < len; i = i + 1 {
    let c = s.code_unit_at(i).to_int()
    if vw_is_ws(c) {
      in_ws = true
    } else {
      if in_ws && !buf.is_empty() {
        buf.write_char(' ')
      }
      in_ws = false
      buf.write_string(vw_slice(s, i, i + 1))
    }
  }
  buf.to_string()
}

///|
fn vw_clip_text(raw : String, max_chars : Int) -> String {
  let clean = vw_trim(raw)
  if clean.length() <= max_chars {
    return clean
  }
  let cut = if max_chars - 1 > 1 { max_chars - 1 } else { 1 }
  vw_slice(clean, 0, cut) + "…"
}

///|
fn vw_compact_text(raw : String, max_chars : Int) -> String {
  let normalized = vw_collapse_ws(raw)
  if normalized.length() <= max_chars {
    return normalized
  }
  let cut = if max_chars - 1 > 1 { max_chars - 1 } else { 1 }
  vw_slice(normalized, 0, cut) + "…"
}

///|
fn vw_starts_with(s : String, prefix : String) -> Bool {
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
fn vw_index_of(s : String, needle : String, from : Int) -> Int {
  let slen = s.length()
  let nlen = needle.length()
  let start = if from < 0 { 0 } else { from }
  if nlen == 0 {
    return if start <= slen { start } else { -1 }
  }
  if start + nlen > slen {
    return -1
  }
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
fn vw_last_index_of_cu(s : String, target : Int, max_pos : Int) -> Int {
  let len = s.length()
  let mut i = if max_pos >= len { len - 1 } else { max_pos }
  while i >= 0 {
    if s.code_unit_at(i).to_int() == target {
      return i
    }
    i -= 1
  }
  -1
}

///|
fn vw_contains(s : String, needle : String) -> Bool {
  vw_index_of(s, needle, 0) >= 0
}

///|
fn vw_is_digit(c : Int) -> Bool {
  c >= 0x30 && c <= 0x39
}

///|
fn vw_is_hex(c : Int) -> Bool {
  vw_is_digit(c) || (c >= 0x61 && c <= 0x66) || (c >= 0x41 && c <= 0x46)
}

///|
fn vw_is_alnum(c : Int) -> Bool {
  vw_is_digit(c) || (c >= 0x61 && c <= 0x7A) || (c >= 0x41 && c <= 0x5A)
}

///|
fn vw_is_finite(x : Double) -> Bool {
  !x.is_nan() && !x.is_inf()
}

///|
fn vw_is_safe_nonneg_int(x : Double) -> Bool {
  vw_is_finite(x) && x >= 0.0 && x <= 9007199254740991.0 && x.floor() == x
}

///|
fn vw_is_safe_int(x : Double) -> Bool {
  vw_is_finite(x) &&
  x >= -9007199254740991.0 &&
  x <= 9007199254740991.0 &&
  x.floor() == x
}

///|
fn vw_round(x : Double) -> Double {
  (x + 0.5).floor()
}

///|
fn vw_cmp_cu(a : String, b : String) -> Int {
  let alen = a.length()
  let blen = b.length()
  let n = if alen < blen { alen } else { blen }
  for i = 0; i < n; i = i + 1 {
    let ca = a.code_unit_at(i).to_int()
    let cb = b.code_unit_at(i).to_int()
    if ca != cb {
      return if ca < cb { -1 } else { 1 }
    }
  }
  if alen == blen { 0 } else if alen < blen { -1 } else { 1 }
}

///|
fn vw_cmp_locale(a : String, b : String) -> Int {
  let c = vw_cmp_cu(vw_lower_ascii(a), vw_lower_ascii(b))
  if c != 0 { c } else { vw_cmp_cu(a, b) }
}

///|
fn vw_join(parts : Array[String], sep : String) -> String {
  let len = parts.length()
  if len == 0 {
    return ""
  }
  let buf = StringBuilder()
  for i = 0; i < len; i = i + 1 {
    if i > 0 {
      buf.write_string(sep)
    }
    buf.write_string(parts[i])
  }
  buf.to_string()
}

///|
fn vw_is_sentinel_obj(m : Map[String, Json]) -> Bool {
  m.length() == 1 && m.contains("\u0000$xm")
}

///|
fn vw_is_undef_sentinel(j : Json) -> Bool {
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
fn vw_parse_sentinel(raw : String) -> Json? {
  if raw.length() == 0 {
    return None
  }
  let parsed : Json = @json.parse(raw) catch { _ => return None }
  match parsed {
    Object(m) =>
      match m.get("v") {
        Some(v) => if vw_is_undef_sentinel(v) { None } else { Some(v) }
        None => None
      }
    _ => None
  }
}

///|
fn vw_as_obj(j : Json) -> Map[String, Json]? {
  match j {
    Object(m) => if vw_is_sentinel_obj(m) { None } else { Some(m) }
    _ => None
  }
}

///|
fn vw_get_str(m : Map[String, Json], key : String) -> String? {
  match m.get(key) {
    Some(String(s)) => Some(s)
    _ => None
  }
}

///|
fn vw_get_num(m : Map[String, Json], key : String) -> Double? {
  match m.get(key) {
    Some(Number(n, ..)) => if vw_is_finite(n) { Some(n) } else { None }
    _ => None
  }
}

///|
fn vw_get_bool(m : Map[String, Json], key : String) -> Bool? {
  match m.get(key) {
    Some(True) => Some(true)
    Some(False) => Some(false)
    _ => None
  }
}

///|
fn vw_get_arr(m : Map[String, Json], key : String) -> Array[Json]? {
  match m.get(key) {
    Some(Array(arr)) => Some(arr)
    _ => None
  }
}

///|
fn vw_get_obj(m : Map[String, Json], key : String) -> Map[String, Json]? {
  match m.get(key) {
    Some(v) => vw_as_obj(v)
    None => None
  }
}

///|
fn vw_json_opt_str(v : String?) -> Json {
  match v {
    Some(s) => Json::string(s)
    None => Json::null()
  }
}
