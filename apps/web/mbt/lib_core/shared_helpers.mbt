///| Shared pure string, ASCII, UTF-16/UTF-8, and numeric helpers for `lib_core`.

///|
fn is_ws_code(code : UInt16) -> Bool {
  code == 32 ||
  code == 9 ||
  code == 10 ||
  code == 13 ||
  code == 11 ||
  code == 12 ||
  code == 0x00A0 ||
  code == 0xFEFF
}

///|
fn trim_start_str(s : String) -> String {
  let len = s.length()
  let mut start = 0
  while start < len && is_ws_code(s.code_unit_at(start)) {
    start += 1
  }
  if start == 0 {
    s
  } else {
    s.unsafe_substring(start~, end=len)
  }
}

///|
fn trim_end_str(s : String) -> String {
  let len = s.length()
  let mut end = len
  while end > 0 && is_ws_code(s.code_unit_at(end - 1)) {
    end -= 1
  }
  if end == len {
    s
  } else {
    s.unsafe_substring(start=0, end~)
  }
}

///|
fn trim_str(s : String) -> String {
  let len = s.length()
  let mut start = 0
  while start < len && is_ws_code(s.code_unit_at(start)) {
    start += 1
  }
  let mut end = len
  while end > start && is_ws_code(s.code_unit_at(end - 1)) {
    end -= 1
  }
  if start == 0 && end == len {
    s
  } else {
    s.unsafe_substring(start~, end~)
  }
}

///|
fn to_lower_ascii(s : String) -> String {
  let len = s.length()
  let mut has_upper = false
  for i in 0..<len {
    let c = s.code_unit_at(i)
    if c >= 65 && c <= 90 {
      has_upper = true
      break
    }
  }
  if !has_upper {
    return s
  }
  let buf = StringBuilder()
  for i in 0..<len {
    let c = s.code_unit_at(i)
    if c >= 65 && c <= 90 {
      buf.write_char(Int::unsafe_to_char(c.to_int() + 32))
    } else {
      buf.write_char(Int::unsafe_to_char(c.to_int()))
    }
  }
  buf.to_string()
}

///|
fn starts_with_str(s : String, prefix : String) -> Bool {
  let plen = prefix.length()
  if s.length() < plen {
    return false
  }
  for i in 0..<plen {
    if s.code_unit_at(i) != prefix.code_unit_at(i) {
      return false
    }
  }
  true
}

///|
fn ends_with_str(s : String, suffix : String) -> Bool {
  let slen = suffix.length()
  let len = s.length()
  if len < slen {
    return false
  }
  let offset = len - slen
  for i in 0..<slen {
    if s.code_unit_at(offset + i) != suffix.code_unit_at(i) {
      return false
    }
  }
  true
}

///|
fn starts_with_ci(s : String, prefix_lower : String) -> Bool {
  let plen = prefix_lower.length()
  if s.length() < plen {
    return false
  }
  for i in 0..<plen {
    let mut c = s.code_unit_at(i)
    if c >= 65 && c <= 90 {
      c = (c.to_int() + 32).to_uint16()
    }
    if c != prefix_lower.code_unit_at(i) {
      return false
    }
  }
  true
}

///|
fn index_of_char_from(s : String, target : UInt16, start : Int) -> Int {
  let len = s.length()
  for i in start..<len {
    if s.code_unit_at(i) == target {
      return i
    }
  }
  -1
}

///|
fn last_index_of_char(s : String, target : UInt16) -> Int {
  let mut i = s.length() - 1
  while i >= 0 {
    if s.code_unit_at(i) == target {
      return i
    }
    i -= 1
  }
  -1
}

///|
fn index_of_str_from(s : String, needle : String, start : Int) -> Int {
  let nlen = needle.length()
  let slen = s.length()
  if nlen == 0 {
    return start
  }
  let limit = slen - nlen
  if limit < start {
    return -1
  }
  let first = needle.code_unit_at(0)
  for i in start..<=limit {
    if s.code_unit_at(i) == first {
      let mut ok = true
      for j in 1..<nlen {
        if s.code_unit_at(i + j) != needle.code_unit_at(j) {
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
fn last_index_of_str(s : String, needle : String) -> Int {
  let nlen = needle.length()
  let slen = s.length()
  if nlen == 0 || nlen > slen {
    return -1
  }
  let first = needle.code_unit_at(0)
  let mut i = slen - nlen
  while i >= 0 {
    if s.code_unit_at(i) == first {
      let mut ok = true
      for j in 1..<nlen {
        if s.code_unit_at(i + j) != needle.code_unit_at(j) {
          ok = false
          break
        }
      }
      if ok {
        return i
      }
    }
    i -= 1
  }
  -1
}

///|
fn collapse_ws_trim(s : String) -> String {
  let len = s.length()
  let buf = StringBuilder()
  let mut in_ws = true
  let mut has_any = false
  for i in 0..<len {
    let c = s.code_unit_at(i)
    if is_ws_code(c) {
      if !in_ws {
        in_ws = true
      }
    } else {
      if in_ws && has_any {
        buf.write_char(' ')
      }
      buf.write_char(Int::unsafe_to_char(c.to_int()))
      in_ws = false
      has_any = true
    }
  }
  buf.to_string()
}

///|
fn split_lines_crlf(s : String) -> Array[String] {
  let out : Array[String] = []
  let len = s.length()
  let mut start = 0
  let mut i = 0
  while i < len {
    let c = s.code_unit_at(i)
    if c == 13 {
      out.push(s.unsafe_substring(start~, end=i))
      if i + 1 < len && s.code_unit_at(i + 1) == 10 {
        i += 2
      } else {
        i += 1
      }
      start = i
    } else if c == 10 {
      out.push(s.unsafe_substring(start~, end=i))
      i += 1
      start = i
    } else {
      i += 1
    }
  }
  out.push(s.unsafe_substring(start~, end=len))
  out
}

///|
fn normalize_crlf(s : String) -> String {
  if index_of_char_from(s, 13, 0) < 0 {
    return s
  }
  let len = s.length()
  let buf = StringBuilder()
  let mut i = 0
  while i < len {
    let c = s.code_unit_at(i)
    if c == 13 && i + 1 < len && s.code_unit_at(i + 1) == 10 {
      buf.write_char('\n')
      i += 2
    } else {
      buf.write_char(Int::unsafe_to_char(c.to_int()))
      i += 1
    }
  }
  buf.to_string()
}

///|
fn is_ascii_digit(c : UInt16) -> Bool {
  c >= 48 && c <= 57
}

///|
fn is_ascii_alpha(c : UInt16) -> Bool {
  (c >= 65 && c <= 90) || (c >= 97 && c <= 122)
}

///|
fn is_ident_start(c : UInt16) -> Bool {
  is_ascii_alpha(c) || c == 95
}

///|
fn is_ident_char(c : UInt16) -> Bool {
  is_ascii_alpha(c) || is_ascii_digit(c) || c == 95
}

///|
fn hex_upper_digit(n : Int) -> Char {
  if n < 10 {
    Int::unsafe_to_char(48 + n)
  } else {
    Int::unsafe_to_char(55 + n)
  }
}

///|
fn write_pct_byte(buf : StringBuilder, byte_val : Int) -> Unit {
  buf.write_char('%')
  buf.write_char(hex_upper_digit((byte_val >> 4) & 0xF))
  buf.write_char(hex_upper_digit(byte_val & 0xF))
}

///|
fn is_uri_component_unreserved(cp : Int) -> Bool {
  (cp >= 65 && cp <= 90) ||
  (cp >= 97 && cp <= 122) ||
  (cp >= 48 && cp <= 57) ||
  cp == 45 || // -
  cp == 95 || // _
  cp == 46 || // .
  cp == 33 || // !
  cp == 126 || // ~
  cp == 42 || // *
  cp == 39 || // '
  cp == 40 || // (
  cp == 41 // )
}

///|
/// Exact ECMA-262 `encodeURIComponent` implementation.
fn encode_uri_component_str(s : String) -> String {
  let len = s.length()
  let buf = StringBuilder()
  let mut i = 0
  while i < len {
    let cu = s.code_unit_at(i).to_int()
    let cp = if cu >= 0xD800 && cu <= 0xDBFF && i + 1 < len {
      let lo = s.code_unit_at(i + 1).to_int()
      if lo >= 0xDC00 && lo <= 0xDFFF {
        i += 2
        0x10000 + ((cu - 0xD800) << 10) + (lo - 0xDC00)
      } else {
        i += 1
        cu
      }
    } else {
      i += 1
      cu
    }
    if is_uri_component_unreserved(cp) {
      buf.write_char(Int::unsafe_to_char(cp))
    } else if cp < 0x80 {
      write_pct_byte(buf, cp)
    } else if cp < 0x800 {
      write_pct_byte(buf, 0xC0 | (cp >> 6))
      write_pct_byte(buf, 0x80 | (cp & 0x3F))
    } else if cp < 0x10000 {
      write_pct_byte(buf, 0xE0 | (cp >> 12))
      write_pct_byte(buf, 0x80 | ((cp >> 6) & 0x3F))
      write_pct_byte(buf, 0x80 | (cp & 0x3F))
    } else {
      write_pct_byte(buf, 0xF0 | (cp >> 18))
      write_pct_byte(buf, 0x80 | ((cp >> 12) & 0x3F))
      write_pct_byte(buf, 0x80 | ((cp >> 6) & 0x3F))
      write_pct_byte(buf, 0x80 | (cp & 0x3F))
    }
  }
  buf.to_string()
}

///|
/// Encodes a query parameter component matching `URLSearchParams` (spaces as `+`).
fn encode_form_component(s : String) -> String {
  let encoded = encode_uri_component_str(s)
  let len = encoded.length()
  let buf = StringBuilder()
  let mut i = 0
  while i < len {
    let c = encoded.code_unit_at(i)
    if c == 37 &&
      i + 2 < len &&
      encoded.code_unit_at(i + 1) == 50 &&
      encoded.code_unit_at(i + 2) == 48 {
      buf.write_char('+')
      i += 3
    } else if c == 33 {
      buf.write_string("%21")
      i += 1
    } else if c == 39 {
      buf.write_string("%27")
      i += 1
    } else if c == 40 {
      buf.write_string("%28")
      i += 1
    } else if c == 41 {
      buf.write_string("%29")
      i += 1
    } else if c == 126 {
      buf.write_string("%7E")
      i += 1
    } else {
      buf.write_char(Int::unsafe_to_char(c.to_int()))
      i += 1
    }
  }
  buf.to_string()
}

///|
fn u32_to_base36(value : UInt) -> String {
  let alphabet = "0123456789abcdefghijklmnopqrstuvwxyz"
  if value == 0U {
    return "0"
  }
  let digits : Array[Char] = []
  let mut n = value
  while n > 0U {
    let rem = (n % 36U).reinterpret_as_int()
    digits.push(Int::unsafe_to_char(alphabet.code_unit_at(rem).to_int()))
    n = n / 36U
  }
  let buf = StringBuilder()
  let mut i = digits.length() - 1
  while i >= 0 {
    buf.write_char(digits[i])
    i -= 1
  }
  buf.to_string()
}

///|
fn int64_to_base36(value : Int64) -> String {
  let alphabet = "0123456789abcdefghijklmnopqrstuvwxyz"
  if value == 0L {
    return "0"
  }
  let neg = value < 0L
  let mut n = if neg { -value } else { value }
  let digits : Array[Char] = []
  while n > 0L {
    let rem = (n % 36L).to_int()
    digits.push(Int::unsafe_to_char(alphabet.code_unit_at(rem).to_int()))
    n = n / 36L
  }
  let buf = StringBuilder()
  if neg {
    buf.write_char('-')
  }
  let mut i = digits.length() - 1
  while i >= 0 {
    buf.write_char(digits[i])
    i -= 1
  }
  buf.to_string()
}

///|
/// Parse a strict decimal number matching `-?\d+(\.\d+)?` or `\d*\.\d+` / `\d+\.?`.
fn parse_decimal_strict(s : String) -> (Bool, Double) {
  let len = s.length()
  if len == 0 {
    return (false, 0.0)
  }
  let mut i = 0
  let mut neg = false
  if s.code_unit_at(0) == 45 {
    neg = true
    i = 1
  }
  if i >= len {
    return (false, 0.0)
  }
  let mut int_part = 0.0
  let mut frac_part = 0.0
  let mut frac_scale = 0.1
  let mut seen_dot = false
  let mut digits = 0
  while i < len {
    let c = s.code_unit_at(i)
    if is_ascii_digit(c) {
      let d = (c.to_int() - 48).to_double()
      if !seen_dot {
        int_part = int_part * 10.0 + d
      } else {
        frac_part = frac_part + d * frac_scale
        frac_scale = frac_scale * 0.1
      }
      digits += 1
    } else if c == 46 && !seen_dot {
      seen_dot = true
    } else {
      return (false, 0.0)
    }
    i += 1
  }
  if digits == 0 {
    return (false, 0.0)
  }
  let v = int_part + frac_part
  let signed = if neg { -v } else { v }
  if signed.is_nan() || signed.is_inf() {
    (false, 0.0)
  } else {
    (true, signed)
  }
}

///|
fn js_round(x : Double) -> Int {
  (x + 0.5).floor().to_int()
}

///|
fn is_finite_double(x : Double) -> Bool {
  !x.is_nan() && !x.is_inf()
}
