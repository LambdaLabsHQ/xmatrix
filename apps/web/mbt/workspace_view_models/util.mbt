///| Compact shared helpers for `workspace_view_models`.

///|
fn wvm_is_space_cu(cu : Int) -> Bool {
  cu == 0x20 || cu == 0x09 || cu == 0x0A || cu == 0x0D || cu == 0x0B || cu == 0x0C || cu == 0x00A0
}

///|
fn wvm_trim(s : String) -> String {
  let n = s.length()
  let mut lo = 0
  while lo < n && wvm_is_space_cu(s.code_unit_at(lo).to_int()) {
    lo += 1
  }
  let mut hi = n
  while hi > lo && wvm_is_space_cu(s.code_unit_at(hi - 1).to_int()) {
    hi -= 1
  }
  if lo == 0 && hi == n {
    s
  } else {
    s.unsafe_substring(start=lo, end=hi)
  }
}

///|
fn wvm_ascii_lower(s : String) -> String {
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
fn wvm_opt_non_empty(s : String?) -> Bool {
  match s {
    Some(v) => v.length() > 0
    None => false
  }
}

///|
fn wvm_opt_trimmed(s : String?) -> String {
  match s {
    Some(v) => wvm_trim(v)
    None => ""
  }
}

///|
fn wvm_clamp_double(val : Double, lo : Double, hi : Double) -> Double {
  let bound_hi = if hi < lo { lo } else { hi }
  if val < lo {
    lo
  } else if val > bound_hi {
    bound_hi
  } else {
    val
  }
}

///|
fn wvm_abs_double(v : Double) -> Double {
  if v < 0.0 {
    -v
  } else {
    v
  }
}

///|
fn wvm_strip_ws(s : String) -> String {
  let n = s.length()
  let out = StringBuilder(capacity=n)
  for i = 0; i < n; i = i + 1 {
    let cu = s.code_unit_at(i).to_int()
    if !wvm_is_space_cu(cu) {
      out.write_string(s.unsafe_substring(start=i, end=i + 1))
    }
  }
  out.to_string()
}

///|
fn wvm_collapse_spaces(s : String) -> String {
  let trimmed = wvm_trim(s)
  let n = trimmed.length()
  let out = StringBuilder(capacity=n)
  let mut in_space = false
  for i = 0; i < n; i = i + 1 {
    let cu = trimmed.code_unit_at(i).to_int()
    if wvm_is_space_cu(cu) {
      if !in_space {
        out.write_char(' ')
        in_space = true
      }
    } else {
      out.write_string(trimmed.unsafe_substring(start=i, end=i + 1))
      in_space = false
    }
  }
  out.to_string()
}

///|
fn wvm_strip_leading_at(s : String) -> String {
  let n = s.length()
  let mut i = 0
  while i < n && s.code_unit_at(i).to_int() == 64 {
    i += 1
  }
  if i == 0 {
    s
  } else {
    s.unsafe_substring(start=i, end=n)
  }
}

///|
fn wvm_is_admin_role(role : String?) -> Bool {
  match role {
    Some(r) => r == "owner" || r == "admin"
    None => false
  }
}

///|
fn wvm_ends_with_ws(s : String) -> Bool {
  let n = s.length()
  n > 0 && wvm_is_space_cu(s.code_unit_at(n - 1).to_int())
}

///|
fn wvm_contains_str(haystack : String, needle : String) -> Bool {
  let hlen = haystack.length()
  let nlen = needle.length()
  if nlen == 0 {
    return true
  }
  if nlen > hlen {
    return false
  }
  let limit = hlen - nlen
  for i = 0; i <= limit; i = i + 1 {
    let mut matched = true
    for j = 0; j < nlen; j = j + 1 {
      if haystack.code_unit_at(i + j) != needle.code_unit_at(j) {
        matched = false
        break
      }
    }
    if matched {
      return true
    }
  }
  false
}

///|
fn wvm_starts_with(s : String, prefix : String) -> Bool {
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
fn wvm_ends_with(s : String, suffix : String) -> Bool {
  let slen = s.length()
  let suflen = suffix.length()
  if slen < suflen {
    return false
  }
  let offset = slen - suflen
  for i = 0; i < suflen; i = i + 1 {
    if s.code_unit_at(offset + i) != suffix.code_unit_at(i) {
      return false
    }
  }
  true
}

///|
fn wvm_is_positive_int_str(s : String) -> Bool {
  let n = s.length()
  if n == 0 {
    return false
  }
  let first = s.code_unit_at(0).to_int()
  if first < 49 || first > 57 {
    return false
  }
  for i = 1; i < n; i = i + 1 {
    let cu = s.code_unit_at(i).to_int()
    if cu < 48 || cu > 57 {
      return false
    }
  }
  true
}
