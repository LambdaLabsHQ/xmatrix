///| Shared string helpers for `protocol_models`.

///|
fn pm_is_space_cu(cu : Int) -> Bool {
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
fn pm_trim(s : String) -> String {
  let n = s.length()
  let mut lo = 0
  while lo < n && pm_is_space_cu(s.code_unit_at(lo).to_int()) {
    lo += 1
  }
  let mut hi = n
  while hi > lo && pm_is_space_cu(s.code_unit_at(hi - 1).to_int()) {
    hi -= 1
  }
  if lo == 0 && hi == n {
    s
  } else {
    s.unsafe_substring(start=lo, end=hi)
  }
}

///|
fn pm_lower_ascii(s : String) -> String {
  let out = StringBuilder(capacity=s.length())
  for i = 0; i < s.length(); i = i + 1 {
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
fn pm_upper_ascii(s : String) -> String {
  let out = StringBuilder(capacity=s.length())
  for i = 0; i < s.length(); i = i + 1 {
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
fn pm_is_digit(cu : Int) -> Bool {
  cu >= 48 && cu <= 57
}

///|
fn pm_is_ascii_alnum_lower(cu : Int) -> Bool {
  (cu >= 48 && cu <= 57) || (cu >= 97 && cu <= 122)
}

///|
fn pm_is_letter_lower(cu : Int) -> Bool {
  cu >= 97 && cu <= 122
}

///|
fn pm_is_hex_lower(cu : Int) -> Bool {
  (cu >= 48 && cu <= 57) || (cu >= 97 && cu <= 102)
}

///|
fn pm_contains_char(s : String, target : Int) -> Bool {
  for i = 0; i < s.length(); i = i + 1 {
    if s.code_unit_at(i).to_int() == target {
      return true
    }
  }
  false
}

///|
fn pm_compare_utf16(a : String, b : String) -> Int {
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
