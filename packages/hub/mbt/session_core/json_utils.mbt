///|
/// Shared JSON, string, integer, and canonical-equality utilities for `session_core`.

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
fn is_js_space(cu : Int) -> Bool {
  cu == 0x20 ||
  (cu >= 0x09 && cu <= 0x0D) ||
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
fn js_trim(s : String) -> String {
  let len = s.length()
  let mut a = 0
  while a < len && is_js_space(cu_at(s, a)) {
    a = a + 1
  }
  let mut b = len
  while b > a && is_js_space(cu_at(s, b - 1)) {
    b = b - 1
  }
  sub_str(s, a, b)
}

///|
fn js_trim_end(s : String) -> String {
  let mut b = s.length()
  while b > 0 && is_js_space(cu_at(s, b - 1)) {
    b = b - 1
  }
  sub_str(s, 0, b)
}

///|
fn starts_with_str(s : String, prefix : String) -> Bool {
  let plen = prefix.length()
  if plen > s.length() {
    return false
  }
  for i = 0; i < plen; i = i + 1 {
    if cu_at(s, i) != cu_at(prefix, i) {
      return false
    }
  }
  true
}

///|
fn replace_all_str(s : String, needle : String, replacement : String) -> String {
  let nlen = needle.length()
  if nlen == 0 {
    return s
  }
  let slen = s.length()
  if nlen > slen {
    return s
  }
  let sb = StringBuilder()
  let mut i = 0
  let mut changed = false
  while i <= slen - nlen {
    let mut matched = true
    for j = 0; j < nlen; j = j + 1 {
      if cu_at(s, i + j) != cu_at(needle, j) {
        matched = false
        break
      }
    }
    if matched {
      sb.write_string(replacement)
      i = i + nlen
      changed = true
    } else {
      sb.write_string(sub_str(s, i, i + 1))
      i = i + 1
    }
  }
  if !changed {
    return s
  }
  if i < slen {
    sb.write_string(sub_str(s, i, slen))
  }
  sb.to_string()
}

///|
fn join_strings(parts : Array[String], sep : String) -> String {
  let len = parts.length()
  if len == 0 {
    return ""
  }
  if len == 1 {
    return parts[0]
  }
  let sb = StringBuilder()
  for i = 0; i < len; i = i + 1 {
    if i > 0 {
      sb.write_string(sep)
    }
    sb.write_string(parts[i])
  }
  sb.to_string()
}

///|
fn parse_json_opt(raw : String) -> Json? {
  try Some(@json.parse(raw)) catch { _ => None }
}

///|
fn parse_json_obj_opt(raw : String) -> Map[String, Json]? {
  match parse_json_opt(raw) {
    Some(Object(m)) => Some(m)
    _ => None
  }
}

///|
fn j_obj(val : Json) -> Map[String, Json]? {
  match val {
    Object(m) => Some(m)
    _ => None
  }
}

///|
fn j_arr(val : Json) -> Array[Json]? {
  match val {
    Array(a) => Some(a)
    _ => None
  }
}

///|
fn j_str(val : Json) -> String? {
  match val {
    String(s) => Some(s)
    _ => None
  }
}

///|
fn j_bool(val : Json) -> Bool? {
  match val {
    True => Some(true)
    False => Some(false)
    _ => None
  }
}

///|
fn j_i64(val : Json) -> Int64? {
  match val {
    Number(n, ..) => Some(n.to_int64())
    _ => None
  }
}

///|
fn j_safe_i64(val : Json) -> Int64? {
  match val {
    Number(n, ..) =>
      if n.floor() == n && n >= -9007199254740991.0 && n <= 9007199254740991.0 {
        Some(n.to_int64())
      } else {
        None
      }
    _ => None
  }
}

///|
fn j_int(val : Json) -> Int? {
  match val {
    Number(n, ..) => Some(n.to_int())
    _ => None
  }
}

///|
fn j_get_str(m : Map[String, Json], key : String) -> String? {
  match m.get(key) {
    Some(String(s)) => Some(s)
    _ => None
  }
}

///|
fn j_get_bool(m : Map[String, Json], key : String) -> Bool? {
  match m.get(key) {
    Some(True) => Some(true)
    Some(False) => Some(false)
    _ => None
  }
}

///|
fn j_get_i64(m : Map[String, Json], key : String) -> Int64? {
  match m.get(key) {
    Some(Number(n, ..)) => Some(n.to_int64())
    _ => None
  }
}

///|
fn j_get_safe_i64(m : Map[String, Json], key : String) -> Int64? {
  match m.get(key) {
    Some(v) => j_safe_i64(v)
    None => None
  }
}

///|
fn j_get_int(m : Map[String, Json], key : String) -> Int? {
  match m.get(key) {
    Some(Number(n, ..)) => Some(n.to_int())
    _ => None
  }
}

///|
fn j_get_arr(m : Map[String, Json], key : String) -> Array[Json]? {
  match m.get(key) {
    Some(Array(a)) => Some(a)
    _ => None
  }
}

///|
fn j_get_obj(m : Map[String, Json], key : String) -> Map[String, Json]? {
  match m.get(key) {
    Some(Object(o)) => Some(o)
    _ => None
  }
}

///|
fn j_has_key(m : Map[String, Json], key : String) -> Bool {
  match m.get(key) {
    Some(_) => true
    None => false
  }
}

///|
fn j_i64_val(v : Int64) -> Json {
  Json::number(v.to_double())
}

///|
fn j_int_val(v : Int) -> Json {
  Json::number(v.to_double())
}

///|
fn j_str_array(items : Array[String]) -> Json {
  let out : Array[Json] = []
  for item in items {
    out.push(Json::string(item))
  }
  Json::array(out)
}

///|
fn j_int_array(items : Array[Int]) -> Json {
  let out : Array[Json] = []
  for item in items {
    out.push(j_int_val(item))
  }
  Json::array(out)
}

///|
fn j_i64_array(items : Array[Int64]) -> Json {
  let out : Array[Json] = []
  for item in items {
    out.push(j_i64_val(item))
  }
  Json::array(out)
}

///|
fn j_copy_obj(src : Map[String, Json]) -> Map[String, Json] {
  let out : Map[String, Json] = Map([])
  for k, v in src {
    out[k] = v
  }
  out
}

///|
fn json_stringify_equal(a : Json, b : Json) -> Bool {
  a.stringify() == b.stringify()
}

///|
fn sorted_string_keys(m : Map[String, Json]) -> Array[String] {
  let keys : Array[String] = []
  for k, _ in m {
    keys.push(k)
  }
  keys.sort_by(fn(a, b) { a.compare(b) })
  keys
}

///|
fn sorted_attrs_json(m : Map[String, Json]) -> Json {
  if m.length() == 0 {
    return Json::null()
  }
  let keys = sorted_string_keys(m)
  let out : Map[String, Json] = Map([])
  for k in keys {
    match m.get(k) {
      Some(v) => out[k] = v
      None => ()
    }
  }
  Json::object(out)
}

///|
fn parse_state_vector_map(val : Json?) -> Map[Int64, Int64]? {
  match val {
    Some(Array(pairs)) => {
      let out : Map[Int64, Int64] = Map([])
      for item in pairs {
        match item {
          Array(pair) =>
            if pair.length() == 2 {
              match (j_i64(pair[0]), j_i64(pair[1])) {
                (Some(c), Some(k)) => out[c] = k
                _ => ()
              }
            }
          _ => ()
        }
      }
      Some(out)
    }
    Some(Object(obj)) => {
      let out : Map[Int64, Int64] = Map([])
      for ks, v in obj {
        match (parse_i64_str(ks), j_i64(v)) {
          (Some(c), Some(k)) => out[c] = k
          _ => ()
        }
      }
      Some(out)
    }
    _ => None
  }
}

///|
fn parse_i64_str(s : String) -> Int64? {
  let len = s.length()
  if len == 0 {
    return None
  }
  let mut i = 0
  let mut neg = false
  if cu_at(s, 0) == 45 {
    neg = true
    i = 1
    if len == 1 {
      return None
    }
  }
  let mut acc : Int64 = 0L
  while i < len {
    let c = cu_at(s, i)
    if c < 48 || c > 57 {
      return None
    }
    acc = acc * 10L + (c - 48).to_int64()
    i = i + 1
  }
  Some(if neg { -acc } else { acc })
}

///|
fn max_i64(a : Int64, b : Int64) -> Int64 {
  if a > b { a } else { b }
}

///|
fn min_i64(a : Int64, b : Int64) -> Int64 {
  if a < b { a } else { b }
}

///|
fn mark_key_i64(client : Int64, clock : Int64) -> String {
  client.to_string() + ":" + clock.to_string()
}

///|
fn parse_string_array_opt(val : Json?) -> Array[String] {
  let out : Array[String] = []
  match val {
    Some(Array(items)) =>
      for item in items {
        match item {
          String(s) => out.push(s)
          _ => ()
        }
      }
    _ => ()
  }
  out
}

///|
fn parse_string_set_opt(val : Json?) -> Map[String, Bool] {
  let out : Map[String, Bool] = Map([])
  match val {
    Some(Array(items)) =>
      for item in items {
        match item {
          String(s) => out[s] = true
          _ => ()
        }
      }
    _ => ()
  }
  out
}

///|
fn utf8_byte_length(s : String) -> Int {
  let len = s.length()
  let mut bytes = 0
  let mut i = 0
  while i < len {
    let cu = cu_at(s, i)
    if cu < 0x80 {
      bytes = bytes + 1
      i = i + 1
    } else if cu < 0x800 {
      bytes = bytes + 2
      i = i + 1
    } else if cu >= 0xD800 && cu <= 0xDBFF && i + 1 < len {
      let next = cu_at(s, i + 1)
      if next >= 0xDC00 && next <= 0xDFFF {
        bytes = bytes + 4
        i = i + 2
      } else {
        bytes = bytes + 3
        i = i + 1
      }
    } else {
      bytes = bytes + 3
      i = i + 1
    }
  }
  bytes
}
