///| Shared string, UTF-8/UTF-16, URI, numeric, and JSON utilities for `relay_and_lib_models`.

///|
fn is_ws_cu(cu : Int) -> Bool {
  cu == 32 ||
  cu == 9 ||
  cu == 10 ||
  cu == 13 ||
  cu == 11 ||
  cu == 12 ||
  cu == 0x00A0 ||
  cu == 0xFEFF
}

///|
fn rlm_trim(s : String) -> String {
  let n = s.length()
  let mut lo = 0
  while lo < n && is_ws_cu(s.code_unit_at(lo).to_int()) {
    lo += 1
  }
  let mut hi = n
  while hi > lo && is_ws_cu(s.code_unit_at(hi - 1).to_int()) {
    hi -= 1
  }
  if lo == 0 && hi == n {
    s
  } else {
    s.unsafe_substring(start=lo, end=hi)
  }
}

///|
fn rlm_lower(s : String) -> String {
  let n = s.length()
  let out = StringBuilder(capacity=n)
  for i = 0; i < n; i = i + 1 {
    let cu = s.code_unit_at(i).to_int()
    if cu >= 65 && cu <= 90 {
      out.write_char(Int::unsafe_to_char(cu + 32))
    } else {
      out.write_string(s.unsafe_substring(start=i, end=i + 1))
    }
  }
  out.to_string()
}

///|
fn rlm_upper(s : String) -> String {
  let n = s.length()
  let out = StringBuilder(capacity=n)
  for i = 0; i < n; i = i + 1 {
    let cu = s.code_unit_at(i).to_int()
    if cu >= 97 && cu <= 122 {
      out.write_char(Int::unsafe_to_char(cu - 32))
    } else {
      out.write_string(s.unsafe_substring(start=i, end=i + 1))
    }
  }
  out.to_string()
}

///|
fn rlm_starts_with(s : String, prefix : String) -> Bool {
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
fn rlm_ends_with(s : String, suffix : String) -> Bool {
  let slen = s.length()
  let suflen = suffix.length()
  if slen < suflen {
    return false
  }
  let off = slen - suflen
  for i = 0; i < suflen; i = i + 1 {
    if s.code_unit_at(off + i) != suffix.code_unit_at(i) {
      return false
    }
  }
  true
}

///|
fn rlm_index_of(s : String, needle : String, from : Int) -> Int {
  let hlen = s.length()
  let nlen = needle.length()
  let start = if from < 0 { 0 } else { from }
  if nlen == 0 {
    return if start <= hlen { start } else { hlen }
  }
  if start + nlen > hlen {
    return -1
  }
  let first = needle.code_unit_at(0)
  let limit = hlen - nlen
  for i = start; i <= limit; i = i + 1 {
    if s.code_unit_at(i) == first {
      let mut ok = true
      for j = 1; j < nlen; j = j + 1 {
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
fn rlm_last_index_of_cu(s : String, target : Int) -> Int {
  let mut i = s.length() - 1
  while i >= 0 {
    if s.code_unit_at(i).to_int() == target {
      return i
    }
    i -= 1
  }
  -1
}

///|
fn rlm_split_cu(s : String, sep : Int) -> Array[String] {
  let out : Array[String] = []
  let n = s.length()
  let mut start = 0
  for i = 0; i < n; i = i + 1 {
    if s.code_unit_at(i).to_int() == sep {
      out.push(s.unsafe_substring(start~, end=i))
      start = i + 1
    }
  }
  out.push(s.unsafe_substring(start~, end=n))
  out
}

///|
fn rlm_cmp_str(a : String, b : String) -> Int {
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
fn rlm_is_safe_int(v : Double) -> Bool {
  if v.is_nan() || v.is_inf() {
    return false
  }
  v.trunc() == v && v >= -9007199254740991.0 && v <= 9007199254740991.0
}

///|
fn rlm_is_safe_count(v : Double, minimum : Double) -> Bool {
  rlm_is_safe_int(v) && v >= minimum
}

///|
fn rlm_parse_uint_str(s : String) -> Int {
  let n = s.length()
  if n == 0 || n > 9 {
    return -1
  }
  let mut acc = 0
  for i = 0; i < n; i = i + 1 {
    let c = s.code_unit_at(i).to_int()
    if c < 48 || c > 57 {
      return -1
    }
    acc = acc * 10 + (c - 48)
  }
  acc
}

///|
fn rlm_utf8_byte_len(s : String) -> Int {
  let n = s.length()
  let mut bytes = 0
  let mut i = 0
  while i < n {
    let cu = s.code_unit_at(i).to_int()
    if cu < 0x80 {
      bytes += 1
      i += 1
    } else if cu < 0x800 {
      bytes += 2
      i += 1
    } else if cu >= 0xD800 && cu <= 0xDBFF && i + 1 < n {
      let lo = s.code_unit_at(i + 1).to_int()
      if lo >= 0xDC00 && lo <= 0xDFFF {
        bytes += 4
        i += 2
      } else {
        bytes += 3
        i += 1
      }
    } else {
      bytes += 3
      i += 1
    }
  }
  bytes
}

///|
fn rlm_slice_code_units_safe(s : String, max_units : Int) -> String {
  if max_units <= 0 {
    return ""
  }
  let n = s.length()
  if n <= max_units {
    return s
  }
  let last = s.code_unit_at(max_units - 1).to_int()
  let end = if last >= 0xD800 && last <= 0xDBFF {
    max_units - 1
  } else {
    max_units
  }
  s.unsafe_substring(start=0, end~)
}

///|
fn rlm_hex_digit(v : Int) -> Char {
  if v < 10 {
    Int::unsafe_to_char(48 + v)
  } else {
    Int::unsafe_to_char(65 + (v - 10))
  }
}

///|
fn rlm_write_pct_byte(buf : StringBuilder, b : Int) -> Unit {
  buf.write_char('%')
  buf.write_char(rlm_hex_digit((b >> 4) & 0xF))
  buf.write_char(rlm_hex_digit(b & 0xF))
}

///|
fn rlm_is_uri_unreserved(cu : Int) -> Bool {
  (cu >= 65 && cu <= 90) ||
  (cu >= 97 && cu <= 122) ||
  (cu >= 48 && cu <= 57) ||
  cu == 45 ||
  cu == 95 ||
  cu == 46 ||
  cu == 33 ||
  cu == 126 ||
  cu == 42 ||
  cu == 39 ||
  cu == 40 ||
  cu == 41
}

///|
fn rlm_encode_uri_component(s : String) -> String {
  let n = s.length()
  let buf = StringBuilder(capacity=n)
  let mut i = 0
  while i < n {
    let cu = s.code_unit_at(i).to_int()
    if rlm_is_uri_unreserved(cu) {
      buf.write_char(Int::unsafe_to_char(cu))
      i += 1
    } else if cu < 0x80 {
      rlm_write_pct_byte(buf, cu)
      i += 1
    } else if cu < 0x800 {
      rlm_write_pct_byte(buf, 0xC0 | (cu >> 6))
      rlm_write_pct_byte(buf, 0x80 | (cu & 0x3F))
      i += 1
    } else if cu >= 0xD800 && cu <= 0xDBFF && i + 1 < n {
      let lo = s.code_unit_at(i + 1).to_int()
      let cp = 0x10000 + ((cu - 0xD800) << 10) + (lo - 0xDC00)
      rlm_write_pct_byte(buf, 0xF0 | (cp >> 18))
      rlm_write_pct_byte(buf, 0x80 | ((cp >> 12) & 0x3F))
      rlm_write_pct_byte(buf, 0x80 | ((cp >> 6) & 0x3F))
      rlm_write_pct_byte(buf, 0x80 | (cp & 0x3F))
      i += 2
    } else {
      rlm_write_pct_byte(buf, 0xE0 | (cu >> 12))
      rlm_write_pct_byte(buf, 0x80 | ((cu >> 6) & 0x3F))
      rlm_write_pct_byte(buf, 0x80 | (cu & 0x3F))
      i += 1
    }
  }
  buf.to_string()
}

///|
fn rlm_parse_json_obj(raw : String) -> Map[String, Json]? {
  let parsed = try Some(@json.parse(raw)) catch { _ => None }
  match parsed {
    Some(Object(map)) => Some(map)
    _ => None
  }
}

///|
fn rlm_json_str(obj : Map[String, Json], key : String) -> String? {
  match obj.get(key) {
    Some(String(s)) => Some(s)
    _ => None
  }
}

///|
fn rlm_json_num(obj : Map[String, Json], key : String) -> Double? {
  match obj.get(key) {
    Some(Number(n, ..)) => Some(n)
    _ => None
  }
}

///|
fn rlm_json_obj(obj : Map[String, Json], key : String) -> Map[String, Json]? {
  match obj.get(key) {
    Some(Object(m)) => Some(m)
    _ => None
  }
}

///|
fn rlm_json_arr(obj : Map[String, Json], key : String) -> Array[Json]? {
  match obj.get(key) {
    Some(Array(a)) => Some(a)
    _ => None
  }
}

///|
fn rlm_to_fixed_str(arr : Array[String]) -> FixedArray[String] {
  FixedArray::makei(arr.length(), fn(i) { arr[i] })
}

///|
fn rlm_to_fixed_int(arr : Array[Int]) -> FixedArray[Int] {
  FixedArray::makei(arr.length(), fn(i) { arr[i] })
}
