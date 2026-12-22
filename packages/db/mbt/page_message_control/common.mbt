///|
fn is_js_ws(c : Int) -> Bool {
  c == 0x20 ||
  c == 0x09 ||
  c == 0x0A ||
  c == 0x0D ||
  c == 0x0B ||
  c == 0x0C ||
  c == 0xA0 ||
  c == 0x1680 ||
  c == 0x2028 ||
  c == 0x2029 ||
  c == 0x202F ||
  c == 0x205F ||
  c == 0x3000 ||
  c == 0xFEFF ||
  (c >= 0x2000 && c <= 0x200A)
}

///|
fn is_ascii_digit(c : Int) -> Bool {
  c >= 0x30 && c <= 0x39
}

///|
fn is_ascii_hex_lower(c : Int) -> Bool {
  is_ascii_digit(c) || (c >= 0x61 && c <= 0x66)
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
fn collapse_ws(s : String) -> String {
  let len = s.length()
  let buf = StringBuilder(capacity=len)
  let mut in_ws = true
  let mut pending_space = false
  for i = 0; i < len; i = i + 1 {
    let c = s.code_unit_at(i).to_int()
    if is_js_ws(c) {
      if !in_ws {
        pending_space = true
      }
      in_ws = true
    } else {
      if pending_space {
        buf.write_char(' ')
        pending_space = false
      }
      buf.write_string(slice_str(s, i, i + 1))
      in_ws = false
    }
  }
  buf.to_string()
}

///|
fn code_point_count(s : String) -> Int {
  let len = s.length()
  let mut count = 0
  let mut i = 0
  while i < len {
    let c = s.code_unit_at(i).to_int()
    if c >= 0xD800 && c <= 0xDBFF && i + 1 < len {
      let next = s.code_unit_at(i + 1).to_int()
      if next >= 0xDC00 && next <= 0xDFFF {
        i = i + 2
        count = count + 1
        continue
      }
    }
    i = i + 1
    count = count + 1
  }
  count
}

///|
fn utf8_byte_len(s : String) -> Int {
  let len = s.length()
  let mut bytes = 0
  let mut i = 0
  while i < len {
    let c = s.code_unit_at(i).to_int()
    if c < 0x80 {
      bytes = bytes + 1
      i = i + 1
    } else if c < 0x800 {
      bytes = bytes + 2
      i = i + 1
    } else if c >= 0xD800 && c <= 0xDBFF && i + 1 < len {
      let next = s.code_unit_at(i + 1).to_int()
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

///|
fn has_ctrl_char(s : String) -> Bool {
  let len = s.length()
  for i = 0; i < len; i = i + 1 {
    let c = s.code_unit_at(i).to_int()
    if c < 0x20 || c == 0x7F {
      return true
    }
  }
  false
}

///|
fn ascii_to_lower(s : String) -> String {
  let len = s.length()
  let buf = StringBuilder(capacity=len)
  for i = 0; i < len; i = i + 1 {
    let c = s.code_unit_at(i).to_int()
    if c >= 0x41 && c <= 0x5A {
      buf.write_char(Int::unsafe_to_char(c + 32))
    } else {
      buf.write_string(slice_str(s, i, i + 1))
    }
  }
  buf.to_string()
}

///|
fn ascii_to_upper(s : String) -> String {
  let len = s.length()
  let buf = StringBuilder(capacity=len)
  for i = 0; i < len; i = i + 1 {
    let c = s.code_unit_at(i).to_int()
    if c >= 0x61 && c <= 0x7A {
      buf.write_char(Int::unsafe_to_char(c - 32))
    } else {
      buf.write_string(slice_str(s, i, i + 1))
    }
  }
  buf.to_string()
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
fn str_contains(haystack : String, needle : String) -> Bool {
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
fn is_safe_int(v : Double) -> Bool {
  v == v &&
  v >= -9007199254740991.0 &&
  v <= 9007199254740991.0 &&
  v.floor() == v
}

///|
fn is_hex_lower_64(s : String) -> Bool {
  if s.length() != 64 {
    return false
  }
  for i = 0; i < 64; i = i + 1 {
    if !is_ascii_hex_lower(s.code_unit_at(i).to_int()) {
      return false
    }
  }
  true
}

///|
fn is_uuid_lower_or_dash_36(s : String) -> Bool {
  if s.length() != 36 {
    return false
  }
  for i = 0; i < 36; i = i + 1 {
    let c = s.code_unit_at(i).to_int()
    if !(is_ascii_hex_lower(c) || c == 0x2D) {
      return false
    }
  }
  true
}

///|
fn is_positive_digits(s : String) -> Bool {
  let len = s.length()
  if len == 0 {
    return false
  }
  let first = s.code_unit_at(0).to_int()
  if first < 0x31 || first > 0x39 {
    return false
  }
  for i = 1; i < len; i = i + 1 {
    if !is_ascii_digit(s.code_unit_at(i).to_int()) {
      return false
    }
  }
  true
}

///|
fn is_nonneg_digits(s : String) -> Bool {
  let len = s.length()
  if len == 0 {
    return false
  }
  for i = 0; i < len; i = i + 1 {
    if !is_ascii_digit(s.code_unit_at(i).to_int()) {
      return false
    }
  }
  true
}

///|
fn parse_uint_str(s : String) -> Double {
  let mut acc = 0.0
  let len = s.length()
  for i = 0; i < len; i = i + 1 {
    acc = acc * 10.0 + (s.code_unit_at(i).to_int() - 0x30).to_double()
  }
  acc
}

///|
fn parse_json_obj(raw : String) -> Map[String, Json]? {
  if raw.length() == 0 {
    return None
  }
  let parsed = @json.parse(raw) catch { _ => return None }
  match parsed {
    Object(m) => Some(m)
    _ => None
  }
}

///|
fn parse_json_arr(raw : String) -> Array[Json]? {
  if raw.length() == 0 {
    return None
  }
  let parsed = @json.parse(raw) catch { _ => return None }
  match parsed {
    Array(a) => Some(a)
    _ => None
  }
}

///|
fn j_str(m : Map[String, Json], key : String) -> String? {
  match m.get(key) {
    Some(String(s)) => Some(s)
    _ => None
  }
}

///|
fn j_str_or(m : Map[String, Json], key : String, fallback : String) -> String {
  match m.get(key) {
    Some(String(s)) => s
    _ => fallback
  }
}

///|
fn j_num(m : Map[String, Json], key : String) -> Double? {
  match m.get(key) {
    Some(Number(n, ..)) => Some(n)
    Some(String(s)) =>
      if is_nonneg_digits(s) {
        Some(parse_uint_str(s))
      } else {
        None
      }
    _ => None
  }
}

///|
fn j_bool(m : Map[String, Json], key : String) -> Bool {
  match m.get(key) {
    Some(True) => true
    _ => false
  }
}

///|
fn j_obj(m : Map[String, Json], key : String) -> Map[String, Json]? {
  match m.get(key) {
    Some(Object(o)) => Some(o)
    _ => None
  }
}

///|
fn j_arr(m : Map[String, Json], key : String) -> Array[Json]? {
  match m.get(key) {
    Some(Array(a)) => Some(a)
    _ => None
  }
}

///|
fn fixed_from_array(items : Array[String]) -> FixedArray[String] {
  FixedArray::makei(items.length(), fn(i) { items[i] })
}

///|
fn fixed_int_from_array(items : Array[Int]) -> FixedArray[Int] {
  FixedArray::makei(items.length(), fn(i) { items[i] })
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
fn array_str_contains(arr : Array[String], target : String) -> Bool {
  for i = 0; i < arr.length(); i = i + 1 {
    if arr[i] == target {
      return true
    }
  }
  false
}

///|
fn dedupe_strings(items : FixedArray[String]) -> Array[String] {
  let seen : Map[String, Bool] = Map([])
  let out : Array[String] = []
  for i = 0; i < items.length(); i = i + 1 {
    let v = items[i]
    if !seen.contains(v) {
      seen[v] = true
      out.push(v)
    }
  }
  out
}

///|
fn str_set_from_fixed(items : FixedArray[String]) -> Map[String, Bool] {
  let m : Map[String, Bool] = Map([])
  for i = 0; i < items.length(); i = i + 1 {
    m[items[i]] = true
  }
  m
}

///|
fn clamp_int(v : Int, min_v : Int, max_v : Int) -> Int {
  if v < min_v {
    min_v
  } else if v > max_v {
    max_v
  } else {
    v
  }
}

///|
fn starts_with_at_sign(s : String) -> Bool {
  if s.length() == 0 {
    return false
  }
  let c = s.code_unit_at(0).to_int()
  c == 0x40 || c == 0xFF20
}

///|
fn is_valid_guest_email(raw : String) -> String? {
  let email = ascii_to_lower(trim_js(raw))
  let len = email.length()
  if len < 3 || len > 320 {
    return None
  }
  let mut at_pos = -1
  let mut dot_after_at = -1
  for i = 0; i < len; i = i + 1 {
    let c = email.code_unit_at(i).to_int()
    if is_js_ws(c) {
      return None
    }
    if c == 0x40 {
      if at_pos >= 0 {
        return None
      }
      at_pos = i
    } else if c == 0x2E && at_pos >= 0 {
      dot_after_at = i
    }
  }
  if at_pos <= 0 || dot_after_at <= at_pos + 1 || dot_after_at >= len - 1 {
    return None
  }
  Some(email)
}

///|
fn is_open_to_every_member_map(
  by_id : Map[String, Map[String, Json]],
  page_id : String,
  max_depth : Int,
) -> Bool {
  let mut cur = by_id.get(page_id)
  let mut depth = 0
  while cur is Some(row) {
    if j_str_or(row, "access_mode", "") == "restricted" || depth > max_depth {
      return false
    }
    depth = depth + 1
    cur = match j_str(row, "parent_page_id") {
      Some(pid) => if pid.length() > 0 { by_id.get(pid) } else { None }
      None => None
    }
  }
  by_id.contains(page_id)
}

///|
fn shared_through_map(
  by_id : Map[String, Map[String, Json]],
  page_id : String,
  guest_set : Map[String, Bool],
  max_depth : Int,
) -> String? {
  if guest_set.length() == 0 {
    return None
  }
  let mut cur = by_id.get(page_id)
  let mut depth = 0
  while cur is Some(row) && depth <= max_depth {
    let cid = j_str_or(row, "page_id", "")
    if guest_set.contains(cid) {
      return Some(cid)
    }
    if j_str_or(row, "access_mode", "") == "restricted" {
      return None
    }
    depth = depth + 1
    cur = match j_str(row, "parent_page_id") {
      Some(pid) => if pid.length() > 0 { by_id.get(pid) } else { None }
      None => None
    }
  }
  None
}

///|
fn is_public_map(
  by_id : Map[String, Map[String, Json]],
  page_id : String,
  max_depth : Int,
) -> Bool {
  match by_id.get(page_id) {
    Some(row) =>
      match row.get("published_at") {
        Some(String(s)) =>
          s.length() > 0 && is_open_to_every_member_map(by_id, page_id, max_depth)
        _ => false
      }
    None => false
  }
}

///|
fn json_stringify_obj(m : Map[String, Json]) -> String {
  Json::object(m).stringify()
}

///|
fn json_stringify_arr(a : Array[Json]) -> String {
  Json::array(a).stringify()
}
