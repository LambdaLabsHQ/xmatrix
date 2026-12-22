///| Shared JSON, string, and numeric helpers for `component_engines`.

///|
fn ce_parse_obj(raw : String) -> Map[String, Json] {
  let parsed : Json = @json.parse(raw) catch { _ => return Map([]) }
  match parsed {
    Object(m) => m
    _ => Map([])
  }
}

///|
fn ce_str(m : Map[String, Json], key : String, def : String) -> String {
  match m.get(key) {
    Some(String(s)) => s
    _ => def
  }
}

///|
fn ce_opt_str(m : Map[String, Json], key : String) -> String? {
  match m.get(key) {
    Some(String(s)) => Some(s)
    _ => None
  }
}

///|
fn ce_num(m : Map[String, Json], key : String, def : Double) -> Double {
  match m.get(key) {
    Some(Number(n, ..)) => if n == n { n } else { def }
    _ => def
  }
}

///|
fn ce_opt_num(m : Map[String, Json], key : String) -> Double? {
  match m.get(key) {
    Some(Number(n, ..)) => if n == n { Some(n) } else { None }
    _ => None
  }
}

///|
fn ce_int(m : Map[String, Json], key : String, def : Int) -> Int {
  match m.get(key) {
    Some(Number(n, ..)) => if n == n { n.to_int() } else { def }
    _ => def
  }
}

///|
fn ce_bool(m : Map[String, Json], key : String, def : Bool) -> Bool {
  match m.get(key) {
    Some(True) => true
    Some(False) => false
    _ => def
  }
}

///|
fn ce_arr(m : Map[String, Json], key : String) -> Array[Json] {
  match m.get(key) {
    Some(Array(a)) => a
    _ => []
  }
}

///|
fn ce_obj(m : Map[String, Json], key : String) -> Map[String, Json] {
  match m.get(key) {
    Some(Object(o)) => o
    _ => Map([])
  }
}

///|
fn ce_str_arr(m : Map[String, Json], key : String) -> Array[String] {
  let out : Array[String] = []
  for item in ce_arr(m, key) {
    match item {
      String(s) => out.push(s)
      _ => ()
    }
  }
  out
}

///|
fn ce_str_map(m : Map[String, Json], key : String) -> Map[String, String] {
  let out : Map[String, String] = Map([])
  for k, v in ce_obj(m, key) {
    match v {
      String(s) => out.set(k, s)
      _ => ()
    }
  }
  out
}

///|
fn ce_is_space_cu(cu : Int) -> Bool {
  cu == 32 || cu == 9 || cu == 10 || cu == 13 || cu == 11 || cu == 12 || cu == 0x00A0
}

///|
fn ce_trim(s : String) -> String {
  let n = s.length()
  let mut lo = 0
  while lo < n && ce_is_space_cu(s.code_unit_at(lo).to_int()) {
    lo += 1
  }
  let mut hi = n
  while hi > lo && ce_is_space_cu(s.code_unit_at(hi - 1).to_int()) {
    hi -= 1
  }
  if lo == 0 && hi == n {
    s
  } else {
    s.unsafe_substring(start=lo, end=hi)
  }
}

///|
fn ce_lower(s : String) -> String {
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
fn ce_starts_with(s : String, prefix : String) -> Bool {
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
fn ce_ends_with(s : String, suffix : String) -> Bool {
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
fn ce_index_of(haystack : String, needle : String, from : Int) -> Int {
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
fn ce_contains(haystack : String, needle : String) -> Bool {
  ce_index_of(haystack, needle, 0) >= 0
}

///|
fn ce_abs(v : Double) -> Double {
  if v < 0.0 { -v } else { v }
}

///|
fn ce_max(a : Double, b : Double) -> Double {
  if a >= b { a } else { b }
}

///|
fn ce_min(a : Double, b : Double) -> Double {
  if a <= b { a } else { b }
}

///|
fn ce_clamp(v : Double, lo : Double, hi : Double) -> Double {
  if v < lo { lo } else if v > hi { hi } else { v }
}

///|
fn ce_parse_double_prefix(raw : String) -> Double? {
  let s = ce_trim(raw)
  let n = s.length()
  if n == 0 {
    return None
  }
  let mut i = 0
  let mut neg = false
  let first = s.code_unit_at(0).to_int()
  if first == 45 {
    neg = true
    i = 1
  } else if first == 43 {
    i = 1
  }
  let mut int_part = 0.0
  let mut digits = 0
  while i < n {
    let cu = s.code_unit_at(i).to_int()
    if cu >= 48 && cu <= 57 {
      int_part = int_part * 10.0 + (cu - 48).to_double()
      digits += 1
      i += 1
    } else {
      break
    }
  }
  let mut frac_part = 0.0
  let mut frac_scale = 0.1
  if i < n && s.code_unit_at(i).to_int() == 46 {
    i += 1
    while i < n {
      let cu = s.code_unit_at(i).to_int()
      if cu >= 48 && cu <= 57 {
        frac_part = frac_part + (cu - 48).to_double() * frac_scale
        frac_scale = frac_scale * 0.1
        digits += 1
        i += 1
      } else {
        break
      }
    }
  }
  if digits == 0 {
    return None
  }
  let mut val = int_part + frac_part
  if i < n && (s.code_unit_at(i).to_int() == 101 || s.code_unit_at(i).to_int() == 69) {
    let exp_start = i + 1
    let mut j = exp_start
    let mut exp_neg = false
    if j < n {
      let c = s.code_unit_at(j).to_int()
      if c == 45 {
        exp_neg = true
        j += 1
      } else if c == 43 {
        j += 1
      }
    }
    let mut exp_val = 0
    let mut exp_digits = 0
    while j < n {
      let cu = s.code_unit_at(j).to_int()
      if cu >= 48 && cu <= 57 {
        if exp_val < 400 {
          exp_val = exp_val * 10 + (cu - 48)
        }
        exp_digits += 1
        j += 1
      } else {
        break
      }
    }
    if exp_digits > 0 {
      let mut pow10 = 1.0
      for k = 0; k < exp_val; k = k + 1 {
        pow10 = pow10 * 10.0
      }
      val = if exp_neg { val / pow10 } else { val * pow10 }
    }
  }
  Some(if neg { -val } else { val })
}

///|
fn ce_json_int_arr(arr : Array[Int]) -> Json {
  let out : Array[Json] = []
  for v in arr {
    out.push(Json::number(v.to_double()))
  }
  Json::array(out)
}

///|
fn ce_json_str_arr(arr : Array[String]) -> Json {
  let out : Array[Json] = []
  for v in arr {
    out.push(Json::string(v))
  }
  Json::array(out)
}
