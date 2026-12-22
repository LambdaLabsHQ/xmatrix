///| Shared string and number helpers for `page_editor_models`.

///|
fn pem_is_space_cu(cu : Int) -> Bool {
  cu == 32 ||
  cu == 9 ||
  cu == 10 ||
  cu == 13 ||
  cu == 11 ||
  cu == 12 ||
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
pub fn pem_trim(s : String) -> String {
  let n = s.length()
  let mut lo = 0
  while lo < n && pem_is_space_cu(s.code_unit_at(lo).to_int()) {
    lo += 1
  }
  let mut hi = n
  while hi > lo && pem_is_space_cu(s.code_unit_at(hi - 1).to_int()) {
    hi -= 1
  }
  if lo == 0 && hi == n {
    s
  } else {
    s.unsafe_substring(start=lo, end=hi)
  }
}

///|
pub fn pem_trim_end(s : String) -> String {
  let n = s.length()
  let mut hi = n
  while hi > 0 && pem_is_space_cu(s.code_unit_at(hi - 1).to_int()) {
    hi -= 1
  }
  if hi == n {
    s
  } else {
    s.unsafe_substring(start=0, end=hi)
  }
}

///|
pub fn pem_trim_start(s : String) -> String {
  let n = s.length()
  let mut lo = 0
  while lo < n && pem_is_space_cu(s.code_unit_at(lo).to_int()) {
    lo += 1
  }
  if lo == 0 {
    s
  } else {
    s.unsafe_substring(start=lo, end=n)
  }
}

///|
pub fn pem_starts_with(s : String, prefix : String) -> Bool {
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
pub fn pem_ends_with(s : String, suffix : String) -> Bool {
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
pub fn pem_index_of(haystack : String, needle : String, from : Int) -> Int {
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
pub fn pem_last_index_of(haystack : String, needle : String, from : Int) -> Int {
  let hlen = haystack.length()
  let nlen = needle.length()
  if nlen == 0 {
    return if from < hlen { from } else { hlen }
  }
  let start = if from < hlen { from } else { hlen - 1 }
  if start + nlen > hlen {
    return pem_last_index_of(haystack, needle, hlen - 1)
  }
  for i = start; i >= 0; i = i - 1 {
    let mut ok = true
    for j = 0; j < nlen; j = j + 1 {
      if haystack.code_unit_at(i + j) != needle.code_unit_at(j) {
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
pub fn pem_contains(haystack : String, needle : String) -> Bool {
  pem_index_of(haystack, needle, 0) >= 0
}

///|
pub fn pem_lower(s : String) -> String {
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
pub fn pem_starts_with_ci(s : String, prefix : String) -> Bool {
  pem_starts_with(pem_lower(s), pem_lower(prefix))
}

///|
pub fn pem_contains_ci(s : String, needle : String) -> Bool {
  pem_contains(pem_lower(s), pem_lower(needle))
}

///|
pub fn pem_abs_double(x : Double) -> Double {
  if x < 0.0 {
    -x
  } else {
    x
  }
}

///|
pub fn pem_max_double(a : Double, b : Double) -> Double {
  if a > b {
    a
  } else {
    b
  }
}

///|
pub fn pem_min_double(a : Double, b : Double) -> Double {
  if a < b {
    a
  } else {
    b
  }
}

///|
pub fn pem_max_int(a : Int, b : Int) -> Int {
  if a > b {
    a
  } else {
    b
  }
}

///|
pub fn pem_min_int(a : Int, b : Int) -> Int {
  if a < b {
    a
  } else {
    b
  }
}

///|
pub fn pem_compare_utf16(a : String, b : String) -> Int {
  let alen = a.length()
  let blen = b.length()
  let n = if alen < blen { alen } else { blen }
  for i = 0; i < n; i = i + 1 {
    let ac = a.code_unit_at(i).to_int()
    let bc = b.code_unit_at(i).to_int()
    if ac != bc {
      return if ac < bc { -1 } else { 1 }
    }
  }
  if alen == blen {
    0
  } else if alen < blen {
    -1
  } else {
    1
  }
}
