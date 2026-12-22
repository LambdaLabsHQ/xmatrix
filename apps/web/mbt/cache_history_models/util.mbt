///| Shared pure string, integer, and ordering utilities for `cache_history_models`.

///|
fn is_ascii_ws(c : UInt16) -> Bool {
  c == 32 || c == 9 || c == 10 || c == 13 || c == 11 || c == 12 || c == 0xFEFF || c == 0x00A0
}

///|
fn trim_str(s : String) -> String {
  let len = s.length()
  let mut start = 0
  while start < len && is_ascii_ws(s.code_unit_at(start)) {
    start += 1
  }
  let mut end = len
  while end > start && is_ascii_ws(s.code_unit_at(end - 1)) {
    end -= 1
  }
  if start == 0 && end == len {
    s
  } else {
    s.unsafe_substring(start~, end~)
  }
}

///|
fn ascii_lower(s : String) -> String {
  let len = s.length()
  let mut needs = false
  for i = 0; i < len; i = i + 1 {
    let c = s.code_unit_at(i)
    if c >= 65 && c <= 90 {
      needs = true
      break
    }
  }
  if !needs {
    return s
  }
  let buf = StringBuilder(capacity=len)
  for i = 0; i < len; i = i + 1 {
    let c = s.code_unit_at(i)
    let mapped = if c >= 65 && c <= 90 { c + 32 } else { c }
    buf.write_char(Int::unsafe_to_char(mapped.to_int()))
  }
  buf.to_string()
}

///|
fn is_safe_int_double(v : Double) -> Bool {
  if v.is_nan() || v.is_inf() {
    return false
  }
  v.trunc() == v && v >= -9007199254740991.0 && v <= 9007199254740991.0
}

///|
fn parse_positive_int_str(s : String) -> Int {
  let len = s.length()
  if len == 0 || len > 9 {
    return -1
  }
  let mut acc = 0
  for i = 0; i < len; i = i + 1 {
    let c = s.code_unit_at(i)
    if c < 48 || c > 57 {
      return -1
    }
    acc = acc * 10 + (c.to_int() - 48)
  }
  if acc > 0 { acc } else { -1 }
}

///|
fn str_cmp_code_units(a : String, b : String) -> Int {
  let la = a.length()
  let lb = b.length()
  let n = if la < lb { la } else { lb }
  for i = 0; i < n; i = i + 1 {
    let ca = a.code_unit_at(i)
    let cb = b.code_unit_at(i)
    if ca != cb {
      return if ca < cb { -1 } else { 1 }
    }
  }
  if la < lb { -1 } else if la > lb { 1 } else { 0 }
}

///|
fn int64_to_base36(value : Int64) -> String {
  if value == 0L {
    return "0"
  }
  let digits = "0123456789abcdefghijklmnopqrstuvwxyz"
  let rev : Array[UInt16] = []
  let mut n = value
  while n > 0L {
    let rem = (n % 36L).to_int()
    rev.push(digits.code_unit_at(rem))
    n = n / 36L
  }
  let buf = StringBuilder(capacity=rev.length())
  for i = rev.length() - 1; i >= 0; i = i - 1 {
    buf.write_char(Int::unsafe_to_char(rev[i].to_int()))
  }
  buf.to_string()
}

///|
fn collapse_whitespace(s : String) -> String {
  let len = s.length()
  let buf = StringBuilder(capacity=len)
  let mut in_ws = false
  let mut started = false
  for i = 0; i < len; i = i + 1 {
    let c = s.code_unit_at(i)
    if is_ascii_ws(c) {
      if started {
        in_ws = true
      }
    } else {
      if in_ws {
        buf.write_char(' ')
        in_ws = false
      }
      started = true
      buf.write_char(Int::unsafe_to_char(c.to_int()))
    }
  }
  buf.to_string()
}
