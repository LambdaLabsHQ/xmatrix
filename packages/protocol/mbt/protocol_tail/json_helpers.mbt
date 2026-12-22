///| Shared sentinel-JSON unwrapping, UTF-16 string helpers, and ISO-8601 date
/// utilities for `packages/protocol/mbt/protocol_tail`.

///|
const TAIL_JSON_SENTINEL : String = "\u0000$xm"

///|
fn is_tail_sentinel(j : Json) -> Bool {
  match j {
    Object(m) => m.length() == 1 && m.get(TAIL_JSON_SENTINEL) is Some(_)
    _ => false
  }
}

///| Unwrap `{ "v": ... }` emitted by TS `encodeMbtSentinelJson`.
fn unwrap_sentinel_json(raw : String) -> Json? {
  if raw.length() == 0 {
    return None
  }
  let parsed = @json.parse(raw) catch { _ => return None }
  match parsed {
    Object(m) =>
      match m.get("v") {
        Some(v) => if is_tail_sentinel(v) { None } else { Some(v) }
        None => None
      }
    _ => None
  }
}

///| Parse a plain JSON string directly (not sentinel-wrapped).
fn parse_raw_json(raw : String) -> Json? {
  if raw.length() == 0 {
    return None
  }
  Some(@json.parse(raw)) catch {
    _ => None
  }
}

///| Extract a Json object field, filtering out sentinel placeholders.
fn obj_get(m : Map[String, Json], key : String) -> Json? {
  match m.get(key) {
    Some(v) => if is_tail_sentinel(v) { None } else { Some(v) }
    None => None
  }
}

///| Extract a string field from a Json object.
fn obj_str(m : Map[String, Json], key : String) -> String? {
  match obj_get(m, key) {
    Some(String(s)) => Some(s)
    _ => None
  }
}

///| Extract a trimmed non-empty string field from a Json object.
fn obj_trimmed_str(m : Map[String, Json], key : String) -> String? {
  match obj_str(m, key) {
    Some(s) => {
      let t = trim_tail_ws(s)
      if t.length() > 0 { Some(t) } else { None }
    }
    None => None
  }
}

///| Extract a boolean field from a Json object.
fn obj_bool(m : Map[String, Json], key : String) -> Bool? {
  match obj_get(m, key) {
    Some(True) => Some(true)
    Some(False) => Some(false)
    _ => None
  }
}

///| Extract a finite number field from a Json object.
fn obj_num(m : Map[String, Json], key : String) -> Double? {
  match obj_get(m, key) {
    Some(Number(n, ..)) => Some(n)
    _ => None
  }
}

///| Extract an array field from a Json object.
fn obj_arr(m : Map[String, Json], key : String) -> Array[Json]? {
  match obj_get(m, key) {
    Some(Array(a)) => Some(a)
    _ => None
  }
}

///| Extract a nested object field from a Json object.
fn obj_obj(m : Map[String, Json], key : String) -> Map[String, Json]? {
  match obj_get(m, key) {
    Some(Object(o)) => Some(o)
    _ => None
  }
}

///| UTF-16 code unit slice helper (surrogate-pair safe).
fn tail_slice(s : String, start : Int, end : Int) -> String {
  let len = s.length()
  let a = if start < 0 { 0 } else if start > len { len } else { start }
  let b = if end < a { a } else if end > len { len } else { end }
  if a == 0 && b == len {
    s
  } else {
    s.unsafe_substring(start=a, end=b)
  }
}

///| Check JS whitespace code unit.
fn is_tail_ws(c : Int) -> Bool {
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

///| Trim JS whitespace from both ends of a string.
fn trim_tail_ws(s : String) -> String {
  let len = s.length()
  let mut start = 0
  while start < len && is_tail_ws(s.code_unit_at(start).to_int()) {
    start += 1
  }
  let mut end = len
  while end > start && is_tail_ws(s.code_unit_at(end - 1).to_int()) {
    end -= 1
  }
  if start == 0 && end == len {
    s
  } else {
    tail_slice(s, start, end)
  }
}

///| Lowercase ASCII characters in a string (surrogate-pair safe).
fn ascii_lower(s : String) -> String {
  let len = s.length()
  let mut has_upper = false
  for i = 0; i < len; i = i + 1 {
    let c = s.code_unit_at(i).to_int()
    if c >= 0x41 && c <= 0x5A {
      has_upper = true
      break
    }
  }
  if !has_upper {
    return s
  }
  let buf = StringBuilder(capacity=len)
  let mut seg_start = 0
  for i = 0; i < len; i = i + 1 {
    let c = s.code_unit_at(i).to_int()
    if c >= 0x41 && c <= 0x5A {
      if i > seg_start {
        buf.write_string(s.unsafe_substring(start=seg_start, end=i))
      }
      buf.write_char((c + 32).unsafe_to_char())
      seg_start = i + 1
    }
  }
  if seg_start < len {
    buf.write_string(s.unsafe_substring(start=seg_start, end=len))
  }
  buf.to_string()
}

///| Zero-pad a non-negative integer to `width` ASCII digits.
fn pad_digits(v : Int, width : Int) -> String {
  let s = v.to_string()
  if s.length() >= width {
    return s
  }
  let buf = StringBuilder(capacity=width)
  for _i = s.length(); _i < width; _i = _i + 1 {
    buf.write_char('0')
  }
  buf.write_string(s)
  buf.to_string()
}

///| Convert days since 1970-01-01 to `(year, month, day)`.
fn civil_from_days(z_in : Int) -> (Int, Int, Int) {
  let z = z_in + 719468
  let era = if z >= 0 { z / 146097 } else { (z - 146096) / 146097 }
  let doe = z - era * 146097
  let yoe = (doe - doe / 1460 + doe / 36524 - doe / 146096) / 365
  let y = yoe + era * 400
  let doy = doe - (365 * yoe + yoe / 4 - yoe / 100)
  let mp = (5 * doy + 2) / 153
  let d = doy - (153 * mp + 2) / 5 + 1
  let m = if mp < 10 { mp + 3 } else { mp - 9 }
  let year = if m <= 2 { y + 1 } else { y }
  (year, m, d)
}

///| Format epoch ms as `new Date(ms).toISOString()` (`YYYY-MM-DDTHH:mm:ss.sssZ`).
fn format_iso_ms(ms : Double) -> String {
  let floored = ms.floor().to_int64()
  let total_sec = if floored >= 0L {
    floored / 1000L
  } else {
    (floored - 999L) / 1000L
  }
  let rem_ms = (floored - total_sec * 1000L).to_int()
  let days = if total_sec >= 0L {
    total_sec / 86400L
  } else {
    (total_sec - 86399L) / 86400L
  }
  let rem_sec = (total_sec - days * 86400L).to_int()
  let (year, month, day) = civil_from_days(days.to_int())
  let hour = rem_sec / 3600
  let minute = (rem_sec % 3600) / 60
  let second = rem_sec % 60
  pad_digits(year, 4) +
  "-" +
  pad_digits(month, 2) +
  "-" +
  pad_digits(day, 2) +
  "T" +
  pad_digits(hour, 2) +
  ":" +
  pad_digits(minute, 2) +
  ":" +
  pad_digits(second, 2) +
  "." +
  pad_digits(rem_ms, 3) +
  "Z"
}

///| Build a Json string value.
fn j_str(s : String) -> Json {
  Json::string(s)
}

///| Build a Json number value from Double.
fn j_num(n : Double) -> Json {
  Json::number(n)
}

///| Build a Json number value from Int.
fn j_int(n : Int) -> Json {
  Json::number(n.to_double())
}

///| Build a Json bool value.
fn j_bool(b : Bool) -> Json {
  Json::boolean(b)
}

///| Build a Json object from a Map.
fn j_obj(m : Map[String, Json]) -> Json {
  Json::object(m)
}

///| Build a Json array from an Array.
fn j_arr(a : Array[Json]) -> Json {
  Json::array(a)
}

///| Wrap a MoonBit Json object as sentinel JSON (`{"v": ...}`) for sibling package calls.
fn wrap_as_sentinel_json(v : Json) -> String {
  let m : Map[String, Json] = Map([])
  m["v"] = v
  Json::object(m).stringify()
}
