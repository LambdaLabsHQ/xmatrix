///|
/// Shared primitives, JSON helpers, encoders, date/number formatters, and
/// Effect-as-Data plan types for `connectors_core`.

///|
pub(all) struct PlanResult {
  ok : Bool
  status : Int
  code : String
  error : String
  payload_json : String
}

///|
fn plan_ok(payload_json : String, status? : Int = 200) -> PlanResult {
  { ok: true, status, code: "", error: "", payload_json }
}

///|
fn plan_ok_obj(obj : Map[String, Json], status? : Int = 200) -> PlanResult {
  plan_ok(Json::object(obj).stringify(), status~)
}

///|
fn plan_err(status : Int, error : String, code? : String = "") -> PlanResult {
  { ok: false, status, code, error, payload_json: "" }
}

///|
fn plan_err_obj(
  status : Int,
  error : String,
  code : String,
  obj : Map[String, Json],
) -> PlanResult {
  { ok: false, status, code, error, payload_json: Json::object(obj).stringify() }
}

///|
fn parse_json(raw : String) -> Json? {
  try Some(@json.parse(raw)) catch {
    _ => None
  }
}

///|
fn parse_json_obj(raw : String) -> Map[String, Json]? {
  match parse_json(raw) {
    Some(Object(m)) => Some(m)
    _ => None
  }
}

///|
fn j_str(m : Map[String, Json], k : String) -> String {
  match m.get(k) {
    Some(String(s)) => s
    _ => ""
  }
}

///|
fn j_str_opt(m : Map[String, Json], k : String) -> String? {
  match m.get(k) {
    Some(String(s)) => Some(s)
    _ => None
  }
}

///|
fn j_bool(m : Map[String, Json], k : String) -> Bool {
  match m.get(k) {
    Some(True) => true
    _ => false
  }
}

///|
fn j_bool_opt(m : Map[String, Json], k : String) -> Bool? {
  match m.get(k) {
    Some(True) => Some(true)
    Some(False) => Some(false)
    _ => None
  }
}

///|
fn j_num_opt(m : Map[String, Json], k : String) -> Double? {
  match m.get(k) {
    Some(Number(n, ..)) => Some(n)
    _ => None
  }
}

///|
fn j_int_opt(m : Map[String, Json], k : String) -> Int? {
  match m.get(k) {
    Some(Number(n, ..)) => {
      let i = n.to_int()
      if i.to_double() == n {
        Some(i)
      } else {
        None
      }
    }
    _ => None
  }
}

///|
fn j_arr(m : Map[String, Json], k : String) -> Array[Json] {
  match m.get(k) {
    Some(Array(a)) => a
    _ => []
  }
}

///|
fn j_obj(m : Map[String, Json], k : String) -> Map[String, Json] {
  match m.get(k) {
    Some(Object(o)) => o
    _ => Map([])
  }
}

///|
fn json_to_text(v : Json) -> String {
  match v {
    String(s) => trim_str(s)
    Number(n, repr~) =>
      if n != n || n - n != 0.0 {
        ""
      } else {
        match repr {
          Some(r) => r
          None => n.to_string()
        }
      }
    _ => ""
  }
}

///|
fn j_text(m : Map[String, Json], k : String) -> String {
  match m.get(k) {
    Some(v) => json_to_text(v)
    None => ""
  }
}

///|
fn json_str_array(arr : Array[String]) -> Json {
  let out : Array[Json] = []
  for s in arr {
    out.push(Json::string(s))
  }
  Json::array(out)
}

///|
fn str_array_to_fixed(arr : Array[String]) -> FixedArray[String] {
  FixedArray::makei(arr.length(), fn(i) { arr[i] })
}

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
fn is_ws(c : Int) -> Bool {
  c == 0x20 ||
  (c >= 0x09 && c <= 0x0D) ||
  c == 0x00A0 ||
  c == 0xFEFF ||
  c == 0x2028 ||
  c == 0x2029 ||
  c == 0x3000
}

///|
fn trim_str(s : String) -> String {
  let len = s.length()
  let mut a = 0
  while a < len && is_ws(cu_at(s, a)) {
    a = a + 1
  }
  let mut b = len
  while b > a && is_ws(cu_at(s, b - 1)) {
    b = b - 1
  }
  sub_str(s, a, b)
}

///|
fn to_ascii_lower(s : String) -> String {
  let sb = StringBuilder()
  let len = s.length()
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
fn to_ascii_upper(s : String) -> String {
  let sb = StringBuilder()
  let len = s.length()
  for i = 0; i < len; i = i + 1 {
    let cu = cu_at(s, i)
    if cu >= 0x61 && cu <= 0x7A {
      sb.write_char(Int::unsafe_to_char(cu - 32))
    } else {
      sb.write_string(sub_str(s, i, i + 1))
    }
  }
  sb.to_string()
}

///|
fn is_ascii_digit(c : Int) -> Bool {
  c >= 0x30 && c <= 0x39
}

///|
fn is_ascii_alpha(c : Int) -> Bool {
  (c >= 0x41 && c <= 0x5A) || (c >= 0x61 && c <= 0x7A)
}

///|
fn is_ascii_alnum(c : Int) -> Bool {
  is_ascii_alpha(c) || is_ascii_digit(c)
}

///|
fn is_hex_lower(c : Int) -> Bool {
  is_ascii_digit(c) || (c >= 0x61 && c <= 0x66)
}

///|
fn is_hex_any(c : Int) -> Bool {
  is_hex_lower(c) || (c >= 0x41 && c <= 0x46)
}

///|
fn is_hex_exact(s : String, expected : Int, lower_only : Bool) -> Bool {
  if s.length() != expected {
    return false
  }
  for i = 0; i < expected; i = i + 1 {
    let c = cu_at(s, i)
    if lower_only {
      if !is_hex_lower(c) {
        return false
      }
    } else if !is_hex_any(c) {
      return false
    }
  }
  true
}

///|
fn is_uuid_format(s : String, lower_only : Bool) -> Bool {
  if s.length() != 36 {
    return false
  }
  for i = 0; i < 36; i = i + 1 {
    let c = cu_at(s, i)
    if i == 8 || i == 13 || i == 18 || i == 23 {
      if c != 0x2D {
        return false
      }
    } else if lower_only {
      if !is_hex_lower(c) {
        return false
      }
    } else if !is_hex_any(c) {
      return false
    }
  }
  true
}

///|
fn has_control_char(s : String) -> Bool {
  let len = s.length()
  for i = 0; i < len; i = i + 1 {
    let c = cu_at(s, i)
    if (c >= 0x00 && c <= 0x1F) || (c >= 0x7F && c <= 0x9F) {
      return true
    }
  }
  false
}

///|
fn has_cr_lf(s : String) -> Bool {
  let len = s.length()
  for i = 0; i < len; i = i + 1 {
    let c = cu_at(s, i)
    if c == 0x0A || c == 0x0D {
      return true
    }
  }
  false
}

///|
fn str_starts_with_at(s : String, prefix : String, at : Int) -> Bool {
  let plen = prefix.length()
  if at < 0 || at + plen > s.length() {
    return false
  }
  for i = 0; i < plen; i = i + 1 {
    if cu_at(s, at + i) != cu_at(prefix, i) {
      return false
    }
  }
  true
}

///|
fn str_index_of(s : String, needle : String, from : Int) -> Int {
  let slen = s.length()
  let nlen = needle.length()
  if nlen == 0 {
    return if from < 0 { 0 } else if from > slen { slen } else { from }
  }
  let start = if from < 0 { 0 } else { from }
  if start + nlen > slen {
    return -1
  }
  let limit = slen - nlen
  for i = start; i <= limit; i = i + 1 {
    if str_starts_with_at(s, needle, i) {
      return i
    }
  }
  -1
}

///|
fn str_contains(s : String, needle : String) -> Bool {
  str_index_of(s, needle, 0) >= 0
}

///|
fn split_ws(s : String) -> Array[String] {
  let out : Array[String] = []
  let len = s.length()
  let mut i = 0
  while i < len {
    while i < len && is_ws(cu_at(s, i)) {
      i = i + 1
    }
    let start = i
    while i < len && !is_ws(cu_at(s, i)) {
      i = i + 1
    }
    if i > start {
      out.push(sub_str(s, start, i))
    }
  }
  out
}

///|
fn split_char(s : String, sep : Int) -> Array[String] {
  let out : Array[String] = []
  let len = s.length()
  let mut start = 0
  for i = 0; i < len; i = i + 1 {
    if cu_at(s, i) == sep {
      out.push(sub_str(s, start, i))
      start = i + 1
    }
  }
  out.push(sub_str(s, start, len))
  out
}

///|
fn join_strings(items : Array[String], sep : String) -> String {
  let sb = StringBuilder()
  for i = 0; i < items.length(); i = i + 1 {
    if i > 0 {
      sb.write_string(sep)
    }
    sb.write_string(items[i])
  }
  sb.to_string()
}

///|
fn is_mention_follower(c : Int) -> Bool {
  is_ascii_alnum(c) || c == 0x5F || c >= 0xC0
}

///|
fn shield_delivery_text(value : String) -> String {
  let sb = StringBuilder()
  let len = value.length()
  for i = 0; i < len; i = i + 1 {
    let c = cu_at(value, i)
    if (c == 0x40 || c == 0xFF20) &&
      i + 1 < len &&
      is_mention_follower(cu_at(value, i + 1)) {
      sb.write_string("@\u{200B}")
    } else {
      sb.write_string(sub_str(value, i, i + 1))
    }
  }
  sb.to_string()
}

///|
fn one_line(value : String, maximum : Int) -> String {
  let sb = StringBuilder()
  let len = value.length()
  let mut in_ws = false
  let mut started = false
  for i = 0; i < len; i = i + 1 {
    let c = cu_at(value, i)
    if is_ws(c) {
      if started {
        in_ws = true
      }
    } else {
      if in_ws {
        sb.write_char(' ')
        in_ws = false
      }
      started = true
      if c == 0x60 {
        sb.write_char('\'')
      } else {
        sb.write_string(sub_str(value, i, i + 1))
      }
    }
  }
  let flat = shield_delivery_text(sb.to_string())
  if flat.length() > maximum {
    sub_str(flat, 0, maximum - 1) + "…"
  } else {
    flat
  }
}

///|
fn cell_str(value : String, max_len : Int) -> String {
  let clipped = if value.length() > max_len {
    sub_str(value, 0, max_len)
  } else {
    value
  }
  let sb = StringBuilder()
  let len = clipped.length()
  for i = 0; i < len; i = i + 1 {
    let c = cu_at(clipped, i)
    if c == 0x0A || c == 0x0D || c == 0x09 {
      sb.write_char(' ')
    } else {
      sb.write_string(sub_str(clipped, i, i + 1))
    }
  }
  sb.to_string()
}

///|
fn quote_retrieved_text(value : String, max_chars : Int) -> String {
  let body = if max_chars > 0 && value.length() > max_chars {
    sub_str(value, 0, max_chars) +
    "\n[Output truncated at " +
    max_chars.to_string() +
    " characters; some retrieved content is omitted.]"
  } else {
    value
  }
  let mut max_bt = 0
  let mut max_tl = 0
  let mut cur_bt = 0
  let mut cur_tl = 0
  let len = body.length()
  for i = 0; i < len; i = i + 1 {
    let c = cu_at(body, i)
    if c == 0x60 {
      cur_bt = cur_bt + 1
      if cur_bt > max_bt {
        max_bt = cur_bt
      }
      cur_tl = 0
    } else if c == 0x7E {
      cur_tl = cur_tl + 1
      if cur_tl > max_tl {
        max_tl = cur_tl
      }
      cur_bt = 0
    } else {
      cur_bt = 0
      cur_tl = 0
    }
  }
  let fence_ch = if max_bt <= max_tl { "`" } else { "~" }
  let min_run = if max_bt <= max_tl { max_bt } else { max_tl }
  let fence_len = if min_run + 1 > 3 { min_run + 1 } else { 3 }
  let sb = StringBuilder()
  for i = 0; i < fence_len; i = i + 1 {
    sb.write_string(fence_ch)
  }
  let fence = sb.to_string()
  fence + "\n" + body + "\n" + fence
}

///|
fn title_and_body(value : String) -> (String, String) {
  let len = value.length()
  let mut nl = -1
  for i = 0; i < len; i = i + 1 {
    let c = cu_at(value, i)
    if c == 0x0A || c == 0x0D {
      nl = i
      break
    }
  }
  if nl < 0 {
    let t = trim_str(value)
    return (if t.length() > 250 { sub_str(t, 0, 250) } else { t }, "")
  }
  let raw_title = trim_str(sub_str(value, 0, nl))
  let title = if raw_title.length() > 250 {
    sub_str(raw_title, 0, 250)
  } else {
    raw_title
  }
  let start = if cu_at(value, nl) == 0x0D &&
    nl + 1 < len &&
    cu_at(value, nl + 1) == 0x0A {
    nl + 2
  } else {
    nl + 1
  }
  let sb = StringBuilder()
  let mut i = start
  while i < len {
    let c = cu_at(value, i)
    if c == 0x0D && i + 1 < len && cu_at(value, i + 1) == 0x0A {
      sb.write_char('\n')
      i = i + 2
    } else {
      sb.write_string(sub_str(value, i, i + 1))
      i = i + 1
    }
  }
  (title, trim_str(sb.to_string()))
}

///|
fn parse_uint_str(s : String) -> Int? {
  let len = s.length()
  if len == 0 || len > 9 {
    return None
  }
  let mut acc = 0
  for i = 0; i < len; i = i + 1 {
    let c = cu_at(s, i)
    if !is_ascii_digit(c) {
      return None
    }
    acc = acc * 10 + (c - 0x30)
  }
  Some(acc)
}

///|
fn parse_double_str(s : String) -> Double? {
  let t = trim_str(s)
  if t.length() == 0 {
    return None
  }
  match parse_json(t) {
    Some(Number(n, ..)) => Some(n)
    _ => None
  }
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
    } else if cu >= 0xD800 &&
      cu <= 0xDBFF &&
      i + 1 < len &&
      cu_at(s, i + 1) >= 0xDC00 &&
      cu_at(s, i + 1) <= 0xDFFF {
      total = total + 4
      i = i + 2
    } else {
      total = total + 3
      i = i + 1
    }
  }
  total
}

///|
fn string_to_utf8_bytes(s : String) -> Array[Int] {
  let out : Array[Int] = []
  let len = s.length()
  let mut i = 0
  while i < len {
    let cu = cu_at(s, i)
    if cu < 0x80 {
      out.push(cu)
      i = i + 1
    } else if cu < 0x800 {
      out.push(0xC0 | (cu >> 6))
      out.push(0x80 | (cu & 0x3F))
      i = i + 1
    } else if cu >= 0xD800 &&
      cu <= 0xDBFF &&
      i + 1 < len &&
      cu_at(s, i + 1) >= 0xDC00 &&
      cu_at(s, i + 1) <= 0xDFFF {
      let lo = cu_at(s, i + 1)
      let cp = 0x10000 + ((cu - 0xD800) << 10) + (lo - 0xDC00)
      out.push(0xF0 | (cp >> 18))
      out.push(0x80 | ((cp >> 12) & 0x3F))
      out.push(0x80 | ((cp >> 6) & 0x3F))
      out.push(0x80 | (cp & 0x3F))
      i = i + 2
    } else {
      out.push(0xE0 | (cu >> 12))
      out.push(0x80 | ((cu >> 6) & 0x3F))
      out.push(0x80 | (cu & 0x3F))
      i = i + 1
    }
  }
  out
}

///|
fn utf8_bytes_to_string(bytes : Array[Int]) -> String {
  let sb = StringBuilder()
  let len = bytes.length()
  let mut i = 0
  while i < len {
    let b0 = bytes[i] & 0xFF
    if b0 < 0x80 {
      sb.write_char(Int::unsafe_to_char(b0))
      i = i + 1
    } else if (b0 & 0xE0) == 0xC0 && i + 1 < len {
      let b1 = bytes[i + 1] & 0xFF
      if (b1 & 0xC0) == 0x80 {
        let cp = ((b0 & 0x1F) << 6) | (b1 & 0x3F)
        if cp >= 0x80 {
          sb.write_char(Int::unsafe_to_char(cp))
        } else {
          sb.write_char('\u{FFFD}')
        }
        i = i + 2
      } else {
        sb.write_char('\u{FFFD}')
        i = i + 1
      }
    } else if (b0 & 0xF0) == 0xE0 && i + 2 < len {
      let b1 = bytes[i + 1] & 0xFF
      let b2 = bytes[i + 2] & 0xFF
      if (b1 & 0xC0) == 0x80 && (b2 & 0xC0) == 0x80 {
        let cp = ((b0 & 0x0F) << 12) | ((b1 & 0x3F) << 6) | (b2 & 0x3F)
        if cp >= 0x800 && !(cp >= 0xD800 && cp <= 0xDFFF) {
          sb.write_char(Int::unsafe_to_char(cp))
        } else {
          sb.write_char('\u{FFFD}')
        }
        i = i + 3
      } else {
        sb.write_char('\u{FFFD}')
        i = i + 1
      }
    } else if (b0 & 0xF8) == 0xF0 && i + 3 < len {
      let b1 = bytes[i + 1] & 0xFF
      let b2 = bytes[i + 2] & 0xFF
      let b3 = bytes[i + 3] & 0xFF
      if (b1 & 0xC0) == 0x80 && (b2 & 0xC0) == 0x80 && (b3 & 0xC0) == 0x80 {
        let cp = ((b0 & 0x07) << 18) |
          ((b1 & 0x3F) << 12) |
          ((b2 & 0x3F) << 6) |
          (b3 & 0x3F)
        if cp >= 0x10000 && cp <= 0x10FFFF {
          sb.write_char(Int::unsafe_to_char(cp))
        } else {
          sb.write_char('\u{FFFD}')
        }
        i = i + 4
      } else {
        sb.write_char('\u{FFFD}')
        i = i + 1
      }
    } else {
      sb.write_char('\u{FFFD}')
      i = i + 1
    }
  }
  sb.to_string()
}

///|
const HEX_UPPER : String = "0123456789ABCDEF"

///|
fn hex_byte_upper(b : Int) -> String {
  let hi = (b >> 4) & 0xF
  let lo = b & 0xF
  sub_str(HEX_UPPER, hi, hi + 1) + sub_str(HEX_UPPER, lo, lo + 1)
}

///|
fn url_encode_component(s : String) -> String {
  let bytes = string_to_utf8_bytes(s)
  let sb = StringBuilder()
  for b in bytes {
    if is_ascii_alnum(b) ||
      b == 0x2D ||
      b == 0x5F ||
      b == 0x2E ||
      b == 0x21 ||
      b == 0x7E ||
      b == 0x2A ||
      b == 0x27 ||
      b == 0x28 ||
      b == 0x29 {
      sb.write_char(Int::unsafe_to_char(b))
    } else {
      sb.write_char('%')
      sb.write_string(hex_byte_upper(b))
    }
  }
  sb.to_string()
}

///|
const B64_STD : String = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/"

///|
fn base64_encode_bytes(bytes : Array[Int], url_safe : Bool) -> String {
  let sb = StringBuilder()
  let len = bytes.length()
  let mut i = 0
  while i < len {
    let b0 = bytes[i] & 0xFF
    let has1 = i + 1 < len
    let has2 = i + 2 < len
    let b1 = if has1 { bytes[i + 1] & 0xFF } else { 0 }
    let b2 = if has2 { bytes[i + 2] & 0xFF } else { 0 }
    let n = (b0 << 16) | (b1 << 8) | b2
    let c0 = (n >> 18) & 0x3F
    let c1 = (n >> 12) & 0x3F
    let c2 = (n >> 6) & 0x3F
    let c3 = n & 0x3F
    let emit = fn(idx : Int) {
      let ch = cu_at(B64_STD, idx)
      if url_safe && ch == 0x2B {
        sb.write_char('-')
      } else if url_safe && ch == 0x2F {
        sb.write_char('_')
      } else {
        sb.write_char(Int::unsafe_to_char(ch))
      }
    }
    emit(c0)
    emit(c1)
    if has1 {
      emit(c2)
    } else if !url_safe {
      sb.write_char('=')
    }
    if has2 {
      emit(c3)
    } else if !url_safe {
      sb.write_char('=')
    }
    i = i + 3
  }
  sb.to_string()
}

///|
fn base64_encode_utf8(s : String) -> String {
  base64_encode_bytes(string_to_utf8_bytes(s), false)
}

///|
fn base64url_encode_utf8(s : String) -> String {
  base64_encode_bytes(string_to_utf8_bytes(s), true)
}

///|
fn b64_val(c : Int) -> Int {
  if c >= 0x41 && c <= 0x5A {
    c - 0x41
  } else if c >= 0x61 && c <= 0x7A {
    c - 0x61 + 26
  } else if c >= 0x30 && c <= 0x39 {
    c - 0x30 + 52
  } else if c == 0x2B || c == 0x2D {
    62
  } else if c == 0x2F || c == 0x5F {
    63
  } else {
    -1
  }
}

///|
fn base64url_decode_bytes(s : String) -> Array[Int]? {
  let clean : Array[Int] = []
  let len = s.length()
  for i = 0; i < len; i = i + 1 {
    let c = cu_at(s, i)
    if c == 0x3D || is_ws(c) {
      continue
    }
    let v = b64_val(c)
    if v < 0 {
      return None
    }
    clean.push(v)
  }
  let clen = clean.length()
  if clen % 4 == 1 {
    return None
  }
  let out : Array[Int] = []
  let mut i = 0
  while i < clen {
    let a = clean[i]
    let b = clean[i + 1]
    out.push((a << 2) | (b >> 4))
    if i + 2 < clen {
      let c = clean[i + 2]
      out.push(((b & 0x0F) << 4) | (c >> 2))
      if i + 3 < clen {
        let d = clean[i + 3]
        out.push(((c & 0x03) << 6) | d)
      }
    }
    i = i + 4
  }
  Some(out)
}

///|
fn is_valid_email_part(s : String) -> Bool {
  let len = s.length()
  if len == 0 {
    return false
  }
  for i = 0; i < len; i = i + 1 {
    let c = cu_at(s, i)
    if is_ws(c) ||
      c == 0x40 ||
      c == 0x3C ||
      c == 0x3E ||
      c == 0x28 ||
      c == 0x29 ||
      c == 0x2C ||
      c == 0x3B ||
      c == 0x3A ||
      c == 0x22 ||
      c == 0x5C ||
      c == 0x5B ||
      c == 0x5D {
      return false
    }
  }
  true
}

///|
fn is_valid_email(s : String, max_len : Int) -> Bool {
  let len = s.length()
  if len == 0 || len > max_len {
    return false
  }
  let at = str_index_of(s, "@", 0)
  if at <= 0 || at >= len - 1 {
    return false
  }
  let local_part = sub_str(s, 0, at)
  let domain_part = sub_str(s, at + 1, len)
  if !is_valid_email_part(local_part) || !is_valid_email_part(domain_part) {
    return false
  }
  let dot = str_index_of(domain_part, ".", 0)
  dot > 0 && dot < domain_part.length() - 1
}

///|
fn is_domain_label(label : String) -> Bool {
  let len = label.length()
  if len == 0 || len > 63 {
    return false
  }
  let first = cu_at(label, 0)
  let last = cu_at(label, len - 1)
  if !((first >= 0x61 && first <= 0x7A) || is_ascii_digit(first)) ||
    !((last >= 0x61 && last <= 0x7A) || is_ascii_digit(last)) {
    return false
  }
  for i = 1; i < len - 1; i = i + 1 {
    let c = cu_at(label, i)
    if !((c >= 0x61 && c <= 0x7A) || is_ascii_digit(c) || c == 0x2D) {
      return false
    }
  }
  true
}

///|
fn is_valid_domain(s : String, max_tld : Int) -> Bool {
  let parts = split_char(s, 0x2E)
  if parts.length() < 2 {
    return false
  }
  for i = 0; i < parts.length() - 1; i = i + 1 {
    if !is_domain_label(parts[i]) {
      return false
    }
  }
  let tld = parts[parts.length() - 1]
  if tld.length() < 2 || tld.length() > max_tld {
    return false
  }
  for i = 0; i < tld.length(); i = i + 1 {
    let c = cu_at(tld, i)
    if !(c >= 0x61 && c <= 0x7A) {
      return false
    }
  }
  true
}

///|
fn is_public_ipv4(host : String) -> Bool {
  let parts = split_char(host, 0x2E)
  if parts.length() != 4 {
    return false
  }
  let nums : Array[Int] = []
  for p in parts {
    if p.length() == 0 || p.length() > 3 {
      return false
    }
    match parse_uint_str(p) {
      Some(n) if n >= 0 && n <= 255 => nums.push(n)
      _ => return false
    }
  }
  let a = nums[0]
  let b = nums[1]
  if a == 0 || a == 10 || a == 127 || a >= 224 {
    return false
  }
  if a == 100 && b >= 64 && b <= 127 {
    return false
  }
  if (a == 169 && b == 254) || (a == 192 && b == 168) {
    return false
  }
  !(a == 172 && b >= 16 && b <= 31)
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
/// Civil date to days since 1970-01-01 (Howard Hinnant algorithm).
fn ymd_to_days(y : Int, m : Int, d : Int) -> Int {
  let yr = if m <= 2 { y - 1 } else { y }
  let era = if yr >= 0 { yr / 400 } else { (yr - 399) / 400 }
  let yoe = yr - era * 400
  let mp = if m > 2 { m - 3 } else { m + 9 }
  let doy = (153 * mp + 2) / 5 + d - 1
  let doe = yoe * 365 + yoe / 4 - yoe / 100 + doy
  era * 146097 + doe - 719468
}

///|
/// Days since 1970-01-01 to civil (year, month, day).
fn days_to_ymd(z_in : Int) -> (Int, Int, Int) {
  let z = z_in + 719468
  let era = if z >= 0 { z / 146097 } else { (z - 146096) / 146097 }
  let doe = z - era * 146097
  let yoe = (doe - doe / 1460 + doe / 36524 - doe / 146096) / 365
  let y = yoe + era * 400
  let doy = doe - (365 * yoe + yoe / 4 - yoe / 100)
  let mp = (5 * doy + 2) / 153
  let d = doy - (153 * mp + 2) / 5 + 1
  let m = if mp < 10 { mp + 3 } else { mp - 9 }
  let yr = if m <= 2 { y + 1 } else { y }
  (yr, m, d)
}

///|
fn pad_digits(n : Int, width : Int) -> String {
  let s = n.to_string()
  if s.length() >= width {
    return s
  }
  let sb = StringBuilder()
  for i = 0; i < width - s.length(); i = i + 1 {
    sb.write_char('0')
  }
  sb.write_string(s)
  sb.to_string()
}

///|
fn format_ymd(y : Int, m : Int, d : Int) -> String {
  pad_digits(y, 4) + "-" + pad_digits(m, 2) + "-" + pad_digits(d, 2)
}

///|
fn parse_iso_ymd(s : String) -> (Int, Int, Int)? {
  if s.length() != 10 || cu_at(s, 4) != 0x2D || cu_at(s, 7) != 0x2D {
    return None
  }
  let y = match parse_uint_str(sub_str(s, 0, 4)) {
    Some(v) => v
    None => return None
  }
  let m = match parse_uint_str(sub_str(s, 5, 7)) {
    Some(v) => v
    None => return None
  }
  let d = match parse_uint_str(sub_str(s, 8, 10)) {
    Some(v) => v
    None => return None
  }
  if m < 1 || m > 12 || d < 1 || d > days_in_month(y, m) {
    return None
  }
  Some((y, m, d))
}

///|
fn format_iso_utc_ms(ms : Double, with_millis : Bool) -> String {
  let total_ms = ms.floor().to_int64()
  let day_ms : Int64 = 86400000L
  let mut days = total_ms / day_ms
  let mut rem = total_ms % day_ms
  if rem < 0L {
    rem = rem + day_ms
    days = days - 1L
  }
  let (y, m, d) = days_to_ymd(days.to_int())
  let rem_i = rem.to_int()
  let hh = rem_i / 3600000
  let mm = rem_i % 3600000 / 60000
  let ss = rem_i % 60000 / 1000
  let millis = rem_i % 1000
  let base = format_ymd(y, m, d) +
    "T" +
    pad_digits(hh, 2) +
    ":" +
    pad_digits(mm, 2) +
    ":" +
    pad_digits(ss, 2)
  if with_millis {
    base + "." + pad_digits(millis, 3) + "Z"
  } else {
    base + "Z"
  }
}

///|
fn parse_iso_ts_ms(s : String) -> Double? {
  let len = s.length()
  if len != 20 && len != 25 {
    return None
  }
  let (y, m, d) = match parse_iso_ymd(sub_str(s, 0, 10)) {
    Some(v) => v
    None => return None
  }
  if cu_at(s, 10) != 0x54 || cu_at(s, 13) != 0x3A || cu_at(s, 16) != 0x3A {
    return None
  }
  let hh = match parse_uint_str(sub_str(s, 11, 13)) {
    Some(v) if v <= 23 => v
    _ => return None
  }
  let mm = match parse_uint_str(sub_str(s, 14, 16)) {
    Some(v) if v <= 59 => v
    _ => return None
  }
  let ss = match parse_uint_str(sub_str(s, 17, 19)) {
    Some(v) if v <= 59 => v
    _ => return None
  }
  let mut tz_offset_sec = 0
  if len == 20 {
    if cu_at(s, 19) != 0x5A {
      return None
    }
  } else {
    let sign_c = cu_at(s, 19)
    let sign = if sign_c == 0x2B {
      1
    } else if sign_c == 0x2D {
      -1
    } else {
      return None
    }
    if cu_at(s, 22) != 0x3A {
      return None
    }
    let tzh = match parse_uint_str(sub_str(s, 20, 22)) {
      Some(v) if v <= 23 => v
      _ => return None
    }
    let tzm = match parse_uint_str(sub_str(s, 23, 25)) {
      Some(v) if v <= 59 => v
      _ => return None
    }
    tz_offset_sec = sign * (tzh * 3600 + tzm * 60)
  }
  let days = ymd_to_days(y, m, d).to_int64()
  let sec = days * 86400L +
    (hh * 3600 + mm * 60 + ss - tz_offset_sec).to_int64()
  Some((sec * 1000L).to_double())
}

///|
fn format_fixed(v : Double, decimals : Int) -> String {
  let neg = v < 0.0
  let abs_v = if neg { -v } else { v }
  let mut scale = 1.0
  for i = 0; i < decimals; i = i + 1 {
    scale = scale * 10.0
  }
  let scaled = (abs_v * scale + 0.500000000001).floor().to_int64()
  let scale_i = scale.to_int64()
  let whole = scaled / scale_i
  let frac = scaled % scale_i
  let sign = if neg && scaled != 0L { "-" } else { "" }
  if decimals <= 0 {
    sign + whole.to_string()
  } else {
    sign + whole.to_string() + "." + pad_digits(frac.to_int(), decimals)
  }
}

///|
fn format_int_commas(n : Int64) -> String {
  let neg = n < 0L
  let abs_s = if neg { (-n).to_string() } else { n.to_string() }
  let len = abs_s.length()
  let sb = StringBuilder()
  if neg {
    sb.write_char('-')
  }
  for i = 0; i < len; i = i + 1 {
    if i > 0 && (len - i) % 3 == 0 {
      sb.write_char(',')
    }
    sb.write_string(sub_str(abs_s, i, i + 1))
  }
  sb.to_string()
}

///|
fn parse_keyed_options(
  input : String,
  allowed : Array[String],
  usage : String,
) -> Result[Map[String, String], String] {
  let options : Map[String, String] = Map([])
  for word in split_ws(input) {
    let parts = split_char(word, 0x3D)
    if parts.length() != 2 {
      return Err(usage)
    }
    let key = parts[0]
    let value = parts[1]
    if key.length() == 0 || value.length() == 0 {
      return Err(usage)
    }
    let mut known = false
    for k in allowed {
      if k == key {
        known = true
        break
      }
    }
    if !known || options.contains(key) {
      return Err(usage)
    }
    options.set(key, value)
  }
  Ok(options)
}
