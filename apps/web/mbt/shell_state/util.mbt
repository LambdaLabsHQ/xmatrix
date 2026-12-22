///| Shared string, validation, numeric, and JSON helpers for `shell_state`.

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
  if start == 0 && end == len {
    s
  } else {
    s.unsafe_substring(start~, end~)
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
    } else {
      buf.write_string(s.unsafe_substring(start=i, end=i + 1))
    }
  }
  buf.to_string()
}

///|
fn starts_with_ascii_ci(s : String, prefix_lower : String) -> Bool {
  let plen = prefix_lower.length()
  if s.length() < plen {
    return false
  }
  for i = 0; i < plen; i = i + 1 {
    let cu = s.code_unit_at(i).to_int()
    let lo = if cu >= 65 && cu <= 90 { cu + 32 } else { cu }
    if lo != prefix_lower.code_unit_at(i).to_int() {
      return false
    }
  }
  true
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
fn str_last_index_of_cu(s : String, target : Int) -> Int {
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
fn strip_leading_at(s : String) -> String {
  let trimmed = trim_ws(s)
  let len = trimmed.length()
  let mut start = 0
  while start < len {
    let cu = trimmed.code_unit_at(start).to_int()
    if cu == 64 || cu == 0xFF20 {
      start = start + 1
    } else {
      break
    }
  }
  trimmed.unsafe_substring(start~, end=len)
}

///|
fn strip_leading_hashes(s : String) -> String {
  let trimmed = trim_ws(s)
  let len = trimmed.length()
  let mut start = 0
  while start < len && trimmed.code_unit_at(start).to_int() == 35 {
    start = start + 1
  }
  trim_ws(trimmed.unsafe_substring(start~, end=len))
}

///|
fn parse_positive_int_strict(raw : String) -> Int {
  let s = trim_ws(raw)
  let len = s.length()
  if len == 0 || len > 9 {
    return -1
  }
  let first = s.code_unit_at(0).to_int()
  if first < 49 || first > 57 {
    return -1
  }
  let mut value = first - 48
  for i = 1; i < len; i = i + 1 {
    let cu = s.code_unit_at(i).to_int()
    if cu < 48 || cu > 57 {
      return -1
    }
    value = value * 10 + (cu - 48)
  }
  value
}

///|
fn extract_trailing_ordinal(target : String) -> Int {
  let colon = str_last_index_of_cu(target, 58)
  if colon < 0 || colon + 1 >= target.length() {
    return -1
  }
  let suffix = target.unsafe_substring(start=colon + 1, end=target.length())
  parse_positive_int_strict(suffix)
}

///|
fn is_hex_cu(cu : Int) -> Bool {
  (cu >= 48 && cu <= 57) || (cu >= 65 && cu <= 70) || (cu >= 97 && cu <= 102)
}

///|
fn is_uuid_string(s : String) -> Bool {
  if s.length() != 36 {
    return false
  }
  for i = 0; i < 36; i = i + 1 {
    let cu = s.code_unit_at(i).to_int()
    if i == 8 || i == 13 || i == 18 || i == 23 {
      if cu != 45 {
        return false
      }
    } else if !is_hex_cu(cu) {
      return false
    }
  }
  true
}

///|
fn max_double(a : Double, b : Double) -> Double {
  if a >= b { a } else { b }
}

///|
fn max_double3(a : Double, b : Double, c : Double) -> Double {
  max_double(max_double(a, b), c)
}

///|
fn max_double4(a : Double, b : Double, c : Double, d : Double) -> Double {
  max_double(max_double(a, b), max_double(c, d))
}

///|
fn is_safe_nonneg_int_double(v : Double) -> Bool {
  v >= 0.0 && v <= 9007199254740991.0 && v.floor() == v
}

///|
fn array_contains_str(arr : FixedArray[String], target : String) -> Bool {
  for i = 0; i < arr.length(); i = i + 1 {
    if arr[i] == target {
      return true
    }
  }
  false
}

///|
fn buf_contains_str(arr : Array[String], target : String) -> Bool {
  for i = 0; i < arr.length(); i = i + 1 {
    if arr[i] == target {
      return true
    }
  }
  false
}

///|
fn to_fixed_str_array(arr : Array[String]) -> FixedArray[String] {
  FixedArray::makei(arr.length(), fn(i) { arr[i] })
}

///|
fn to_fixed_int_array(arr : Array[Int]) -> FixedArray[Int] {
  FixedArray::makei(arr.length(), fn(i) { arr[i] })
}

///|
fn dedup_non_empty_strings(items : FixedArray[String]) -> FixedArray[String] {
  let out : Array[String] = []
  for i = 0; i < items.length(); i = i + 1 {
    let s = items[i]
    if s.length() > 0 && !buf_contains_str(out, s) {
      out.push(s)
    }
  }
  to_fixed_str_array(out)
}

///|
fn json_escape_string(s : String) -> String {
  let buf = StringBuilder()
  buf.write_char('"')
  let len = s.length()
  for i = 0; i < len; i = i + 1 {
    let cu = s.code_unit_at(i).to_int()
    if cu == 34 {
      buf.write_string("\\\"")
    } else if cu == 92 {
      buf.write_string("\\\\")
    } else if cu == 8 {
      buf.write_string("\\b")
    } else if cu == 12 {
      buf.write_string("\\f")
    } else if cu == 10 {
      buf.write_string("\\n")
    } else if cu == 13 {
      buf.write_string("\\r")
    } else if cu == 9 {
      buf.write_string("\\t")
    } else if cu < 32 {
      buf.write_string("\\u00")
      let hi = (cu >> 4) & 15
      let lo = cu & 15
      buf.write_char(Int::unsafe_to_char(if hi < 10 { 48 + hi } else { 87 + hi }))
      buf.write_char(Int::unsafe_to_char(if lo < 10 { 48 + lo } else { 87 + lo }))
    } else {
      buf.write_string(s.unsafe_substring(start=i, end=i + 1))
    }
  }
  buf.write_char('"')
  buf.to_string()
}

///|
fn json_encode_str_array(items : FixedArray[String]) -> String {
  let buf = StringBuilder()
  buf.write_char('[')
  for i = 0; i < items.length(); i = i + 1 {
    if i > 0 {
      buf.write_char(',')
    }
    buf.write_string(json_escape_string(items[i]))
  }
  buf.write_char(']')
  buf.to_string()
}

///|
fn make_json_tuple_key(parts : FixedArray[String]) -> String {
  json_encode_str_array(parts)
}

///|
fn is_permanent_http_outbox_refusal(isApiError : Bool, status : Int) -> Bool {
  isApiError &&
  status >= 400 &&
  status < 500 &&
  status != 401 &&
  status != 408 &&
  status != 429
}
