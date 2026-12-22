///|
fn is_js_ws(c : Int) -> Bool {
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
fn str_contains_char(s : String, target : Int) -> Bool {
  let len = s.length()
  for i = 0; i < len; i = i + 1 {
    if s.code_unit_at(i).to_int() == target {
      return true
    }
  }
  false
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
fn str_has_ws(s : String, from : Int) -> Bool {
  let len = s.length()
  let start = if from < 0 { 0 } else { from }
  for i = start; i < len; i = i + 1 {
    if is_js_ws(s.code_unit_at(i).to_int()) {
      return true
    }
  }
  false
}

///|
fn clamp_int(value : Int, lo : Int, hi : Int) -> Int {
  if value < lo {
    lo
  } else if value > hi {
    hi
  } else {
    value
  }
}

///|
fn max_int(a : Int, b : Int) -> Int {
  if a > b { a } else { b }
}

///|
fn min_int(a : Int, b : Int) -> Int {
  if a < b { a } else { b }
}

///|
fn is_ascii_digit(c : Int) -> Bool {
  c >= 0x30 && c <= 0x39
}

///|
fn is_ascii_hex(c : Int) -> Bool {
  is_ascii_digit(c) || (c >= 0x61 && c <= 0x66) || (c >= 0x41 && c <= 0x46)
}

///|
#export_name("normalizeDomSpaces")
pub fn normalize_dom_spaces(text : String) -> String {
  let len = text.length()
  let mut has_nbsp = false
  for i = 0; i < len; i = i + 1 {
    if text.code_unit_at(i).to_int() == 0x00A0 {
      has_nbsp = true
      break
    }
  }
  if !has_nbsp {
    return text
  }
  let buf = StringBuilder()
  for i = 0; i < len; i = i + 1 {
    if text.code_unit_at(i).to_int() == 0x00A0 {
      buf.write_char(' ')
    } else {
      buf.write_string(slice_str(text, i, i + 1))
    }
  }
  buf.to_string()
}

///|
fn fixed_str_contains(arr : FixedArray[String], target : String) -> Bool {
  for i = 0; i < arr.length(); i = i + 1 {
    if arr[i] == target {
      return true
    }
  }
  false
}

///|
fn fixed_str_index_of(arr : FixedArray[String], target : String) -> Int {
  for i = 0; i < arr.length(); i = i + 1 {
    if arr[i] == target {
      return i
    }
  }
  -1
}

///|
fn fixed_int_contains(arr : FixedArray[Int], target : Int) -> Bool {
  for i = 0; i < arr.length(); i = i + 1 {
    if arr[i] == target {
      return true
    }
  }
  false
}
