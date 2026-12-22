///| Shared low-level string, UTF-16 code unit, Unicode codepoint, and JSON helpers
/// for the `memory_selection` foreign library subpackage.

///|
fn ascii_lower_cu(cu : Int) -> Int {
  if cu >= 65 && cu <= 90 {
    cu + 32
  } else {
    cu
  }
}

///|
fn to_ascii_lower(s : String) -> String {
  let len = s.length()
  let buf = StringBuilder()
  for i = 0; i < len; i = i + 1 {
    let cu = s.code_unit_at(i).to_int()
    if cu >= 65 && cu <= 90 {
      buf.write_char(Int::unsafe_to_char(cu + 32))
    } else if cu >= 0xD800 && cu <= 0xDBFF && i + 1 < len {
      let lo = s.code_unit_at(i + 1).to_int()
      if lo >= 0xDC00 && lo <= 0xDFFF {
        let cp = 0x10000 + ((cu - 0xD800) << 10) + (lo - 0xDC00)
        buf.write_char(Int::unsafe_to_char(cp))
        continue i + 2
      } else {
        buf.write_string(s.unsafe_substring(start=i, end=i + 1))
      }
    } else {
      buf.write_string(s.unsafe_substring(start=i, end=i + 1))
    }
  }
  buf.to_string()
}

///|
fn is_js_ws_cu(cu : Int) -> Bool {
  cu == 32 ||
  cu == 9 ||
  cu == 10 ||
  cu == 13 ||
  cu == 11 ||
  cu == 12 ||
  cu == 0x00A0 ||
  cu == 0xFEFF ||
  cu == 0x1680 ||
  (cu >= 0x2000 && cu <= 0x200A) ||
  cu == 0x2028 ||
  cu == 0x2029 ||
  cu == 0x202F ||
  cu == 0x205F ||
  cu == 0x3000
}

///|
fn is_horizontal_space_cu(cu : Int) -> Bool {
  cu == 9 ||
  cu == 32 ||
  cu == 0x00A0 ||
  cu == 0x1680 ||
  (cu >= 0x2000 && cu <= 0x200A) ||
  cu == 0x202F ||
  cu == 0x205F ||
  cu == 0x3000
}

///|
fn trim_ws(s : String) -> String {
  let len = s.length()
  let mut start = 0
  while start < len && is_js_ws_cu(s.code_unit_at(start).to_int()) {
    start = start + 1
  }
  let mut end = len
  while end > start && is_js_ws_cu(s.code_unit_at(end - 1).to_int()) {
    end = end - 1
  }
  s.unsafe_substring(start~, end~)
}

///|
fn trim_start_ws(s : String) -> String {
  let len = s.length()
  let mut start = 0
  while start < len && is_js_ws_cu(s.code_unit_at(start).to_int()) {
    start = start + 1
  }
  s.unsafe_substring(start~, end=len)
}

///|
fn trim_end_ws(s : String) -> String {
  let mut end = s.length()
  while end > 0 && is_js_ws_cu(s.code_unit_at(end - 1).to_int()) {
    end = end - 1
  }
  s.unsafe_substring(start=0, end~)
}

///|
fn str_index_of(haystack : String, needle : String, from : Int) -> Int {
  let hlen = haystack.length()
  let nlen = needle.length()
  let start = if from < 0 { 0 } else { from }
  if nlen == 0 {
    return if start <= hlen { start } else { hlen }
  }
  if start + nlen > hlen {
    return -1
  }
  let first = needle.code_unit_at(0)
  for i = start; i <= hlen - nlen; i = i + 1 {
    if haystack.code_unit_at(i) == first {
      let mut ok = true
      for j = 1; j < nlen; j = j + 1 {
        if haystack.code_unit_at(i + j) != needle.code_unit_at(j) {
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
fn str_last_index_of_cu(s : String, target : Int, max_idx : Int) -> Int {
  let limit = if max_idx >= s.length() { s.length() - 1 } else { max_idx }
  for i = limit; i >= 0; i = i - 1 {
    if s.code_unit_at(i).to_int() == target {
      return i
    }
  }
  -1
}

///|
fn str_starts_with_at(s : String, prefix : String, offset : Int) -> Bool {
  let plen = prefix.length()
  if offset < 0 || offset + plen > s.length() {
    return false
  }
  for i = 0; i < plen; i = i + 1 {
    if s.code_unit_at(offset + i) != prefix.code_unit_at(i) {
      return false
    }
  }
  true
}

///|
fn str_starts_with_ci(s : String, prefix : String) -> Bool {
  let plen = prefix.length()
  if plen > s.length() {
    return false
  }
  for i = 0; i < plen; i = i + 1 {
    if ascii_lower_cu(s.code_unit_at(i).to_int()) !=
      ascii_lower_cu(prefix.code_unit_at(i).to_int()) {
      return false
    }
  }
  true
}

///|
fn str_contains(haystack : String, needle : String) -> Bool {
  str_index_of(haystack, needle, 0) >= 0
}

///|
fn str_contains_ci(haystack : String, needle_lower : String) -> Bool {
  str_contains(to_ascii_lower(haystack), needle_lower)
}

///|
fn normalize_crlf(s : String) -> String {
  let len = s.length()
  let mut has_cr = false
  for i = 0; i < len; i = i + 1 {
    if s.code_unit_at(i).to_int() == 13 {
      has_cr = true
      break
    }
  }
  if !has_cr {
    return s
  }
  let buf = StringBuilder()
  let mut i = 0
  while i < len {
    let cu = s.code_unit_at(i).to_int()
    if cu == 13 {
      buf.write_char('\n')
      if i + 1 < len && s.code_unit_at(i + 1).to_int() == 10 {
        i = i + 2
      } else {
        i = i + 1
      }
    } else {
      buf.write_string(s.unsafe_substring(start=i, end=i + 1))
      i = i + 1
    }
  }
  buf.to_string()
}

///|
fn is_ascii_letter_cu(cu : Int) -> Bool {
  (cu >= 65 && cu <= 90) || (cu >= 97 && cu <= 122)
}

///|
fn is_ascii_digit_cu(cu : Int) -> Bool {
  cu >= 48 && cu <= 57
}

///|
fn is_ascii_alnum_cu(cu : Int) -> Bool {
  is_ascii_letter_cu(cu) || is_ascii_digit_cu(cu)
}

///|
fn is_ascii_hex_cu(cu : Int) -> Bool {
  is_ascii_digit_cu(cu) || (cu >= 65 && cu <= 70) || (cu >= 97 && cu <= 102)
}

///|
fn is_ascii_word_cu(cu : Int) -> Bool {
  is_ascii_alnum_cu(cu) || cu == 95
}

///|
fn is_ascii_punct_cu(cu : Int) -> Bool {
  (cu >= 33 && cu <= 47) ||
  (cu >= 58 && cu <= 64) ||
  (cu >= 91 && cu <= 96) ||
  (cu >= 123 && cu <= 126)
}

///|
fn is_undefined_sentinel(j : Json) -> Bool {
  match j {
    Json::Object(m) =>
      m.length() == 1 && m.get("\u{0000}$xm") == Some(Json::string("u"))
    _ => false
  }
}

///|
fn strip_undefined_sentinels(j : Json) -> Json {
  match j {
    Json::Object(m) => {
      let out : Map[String, Json] = Map([])
      m.each(fn(k, v) {
        if !is_undefined_sentinel(v) {
          out.set(k, strip_undefined_sentinels(v))
        }
      })
      Json::object(out)
    }
    Json::Array(arr) => {
      let out : Array[Json] = []
      for i = 0; i < arr.length(); i = i + 1 {
        let item = arr[i]
        out.push(
          if is_undefined_sentinel(item) {
            Json::null()
          } else {
            strip_undefined_sentinels(item)
          },
        )
      }
      Json::array(out)
    }
    other => other
  }
}

///|
fn parse_json_safe(raw : String) -> Json? {
  let parsed = try @json.parse(raw) catch {
    _ => return None
  } noraise {
    v => v
  }
  let unwrapped = match parsed {
    Json::Object(m) if m.length() == 1 =>
      match m.get("v") {
        Some(inner) =>
          if is_undefined_sentinel(inner) {
            return None
          } else {
            inner
          }
        None => parsed
      }
    _ => parsed
  }
  Some(strip_undefined_sentinels(unwrapped))
}

///|
fn json_get_string(obj : Map[String, Json], key : String) -> String? {
  match obj.get(key) {
    Some(Json::String(s)) => Some(s)
    _ => None
  }
}

///|
fn json_get_number(obj : Map[String, Json], key : String) -> Double? {
  match obj.get(key) {
    Some(Json::Number(n, ..)) => Some(n)
    _ => None
  }
}

///|
fn json_get_bool(obj : Map[String, Json], key : String) -> Bool? {
  match obj.get(key) {
    Some(Json::True) => Some(true)
    Some(Json::False) => Some(false)
    _ => None
  }
}

///|
fn json_get_array(obj : Map[String, Json], key : String) -> Array[Json]? {
  match obj.get(key) {
    Some(Json::Array(arr)) => Some(arr)
    _ => None
  }
}

///|
fn json_get_object(obj : Map[String, Json], key : String) -> Map[String, Json]? {
  match obj.get(key) {
    Some(Json::Object(m)) => Some(m)
    _ => None
  }
}

///|
fn split_lines_lf(s : String) -> Array[String] {
  let out : Array[String] = []
  let len = s.length()
  let mut start = 0
  for i = 0; i < len; i = i + 1 {
    if s.code_unit_at(i).to_int() == 10 {
      out.push(s.unsafe_substring(start~, end=i))
      start = i + 1
    }
  }
  out.push(s.unsafe_substring(start~, end=len))
  out
}

///|
/// Splits a JS UTF-16 string into codepoint segments (mirroring JS `[...str]` / `Array.from(str)`),
/// keeping surrogate pairs together and lone surrogates intact as single elements.
fn split_codepoints(s : String) -> Array[String] {
  let out : Array[String] = []
  let len = s.length()
  let mut i = 0
  while i < len {
    let cu = s.code_unit_at(i).to_int()
    if cu >= 0xD800 && cu <= 0xDBFF && i + 1 < len {
      let lo = s.code_unit_at(i + 1).to_int()
      if lo >= 0xDC00 && lo <= 0xDFFF {
        out.push(s.unsafe_substring(start=i, end=i + 2))
        i = i + 2
        continue
      }
    }
    out.push(s.unsafe_substring(start=i, end=i + 1))
    i = i + 1
  }
  out
}

///|
fn join_strings(parts : Array[String], start : Int, end : Int) -> String {
  let buf = StringBuilder()
  for i = start; i < end; i = i + 1 {
    buf.write_string(parts[i])
  }
  buf.to_string()
}

///|
fn cmp_ascii_lex(a : String, b : String) -> Int {
  let alen = a.length()
  let blen = b.length()
  let min_len = if alen < blen { alen } else { blen }
  for i = 0; i < min_len; i = i + 1 {
    let ca = a.code_unit_at(i).to_int()
    let cb = b.code_unit_at(i).to_int()
    if ca != cb {
      return ca - cb
    }
  }
  alen - blen
}
