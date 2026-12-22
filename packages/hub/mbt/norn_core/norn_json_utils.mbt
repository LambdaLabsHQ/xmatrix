///|
fn cu_at(s : String, i : Int) -> Int {
  s.code_unit_at(i).to_int()
}

///|
fn sub_str(s : String, start : Int, end : Int) -> String {
  let len = s.length()
  let a = if start < 0 { 0 } else if start > len { len } else { start }
  let b = if end < a { a } else if end > len { len } else { end }
  if a == 0 && b == len { s } else if b <= a { "" } else { s.unsafe_substring(start=a, end=b) }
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
fn ascii_lower(s : String) -> String {
  let len = s.length()
  let mut changed = false
  for i = 0; i < len; i = i + 1 {
    let c = cu_at(s, i)
    if c >= 65 && c <= 90 {
      changed = true
      break
    }
  }
  if !changed {
    return s
  }
  let sb = StringBuilder()
  for i = 0; i < len; i = i + 1 {
    let c = cu_at(s, i)
    if c >= 65 && c <= 90 {
      sb.write_char(Int::unsafe_to_char(c + 32))
    } else {
      sb.write_string(sub_str(s, i, i + 1))
    }
  }
  sb.to_string()
}

///|
fn ascii_upper(s : String) -> String {
  let len = s.length()
  let mut changed = false
  for i = 0; i < len; i = i + 1 {
    let c = cu_at(s, i)
    if c >= 97 && c <= 122 {
      changed = true
      break
    }
  }
  if !changed {
    return s
  }
  let sb = StringBuilder()
  for i = 0; i < len; i = i + 1 {
    let c = cu_at(s, i)
    if c >= 97 && c <= 122 {
      sb.write_char(Int::unsafe_to_char(c - 32))
    } else {
      sb.write_string(sub_str(s, i, i + 1))
    }
  }
  sb.to_string()
}

///|
fn is_ascii_alpha(c : Int) -> Bool {
  (c >= 65 && c <= 90) || (c >= 97 && c <= 122)
}

///|
fn is_ascii_digit(c : Int) -> Bool {
  c >= 48 && c <= 57
}

///|
fn is_ascii_alnum(c : Int) -> Bool {
  is_ascii_alpha(c) || is_ascii_digit(c)
}

///|
fn is_word_char(c : Int) -> Bool {
  is_ascii_alnum(c) || c == 95
}

///|
fn starts_with_at(s : String, pos : Int, prefix : String) -> Bool {
  let plen = prefix.length()
  if pos < 0 || pos + plen > s.length() {
    return false
  }
  for i = 0; i < plen; i = i + 1 {
    if cu_at(s, pos + i) != cu_at(prefix, i) {
      return false
    }
  }
  true
}

///|
fn starts_with_ci(s : String, prefix_lower : String) -> Bool {
  let plen = prefix_lower.length()
  if s.length() < plen {
    return false
  }
  for i = 0; i < plen; i = i + 1 {
    let mut c = cu_at(s, i)
    if c >= 65 && c <= 90 {
      c = c + 32
    }
    if c != cu_at(prefix_lower, i) {
      return false
    }
  }
  true
}

///|
fn ends_with_str(s : String, suffix : String) -> Bool {
  let slen = s.length()
  let nlen = suffix.length()
  if nlen > slen {
    return false
  }
  starts_with_at(s, slen - nlen, suffix)
}

///|
fn index_of_char(s : String, target : Int, from : Int) -> Int {
  let len = s.length()
  for i = from; i < len; i = i + 1 {
    if cu_at(s, i) == target {
      return i
    }
  }
  -1
}

///|
fn split_lines_crlf(s : String) -> Array[String] {
  let out : Array[String] = []
  let len = s.length()
  let mut start = 0
  let mut i = 0
  while i < len {
    let c = cu_at(s, i)
    if c == 13 && i + 1 < len && cu_at(s, i + 1) == 10 {
      out.push(sub_str(s, start, i))
      i = i + 2
      start = i
    } else if c == 10 {
      out.push(sub_str(s, start, i))
      i = i + 1
      start = i
    } else {
      i = i + 1
    }
  }
  out.push(sub_str(s, start, len))
  out
}

///|
fn split_lines_lf(s : String) -> Array[String] {
  let out : Array[String] = []
  let len = s.length()
  let mut start = 0
  for i = 0; i < len; i = i + 1 {
    if cu_at(s, i) == 10 {
      out.push(sub_str(s, start, i))
      start = i + 1
    }
  }
  out.push(sub_str(s, start, len))
  out
}

///|
fn normalize_crlf(s : String) -> String {
  let len = s.length()
  let mut has_cr = false
  for i = 0; i < len - 1; i = i + 1 {
    if cu_at(s, i) == 13 && cu_at(s, i + 1) == 10 {
      has_cr = true
      break
    }
  }
  if !has_cr {
    return s
  }
  let sb = StringBuilder()
  let mut i = 0
  while i < len {
    if cu_at(s, i) == 13 && i + 1 < len && cu_at(s, i + 1) == 10 {
      sb.write_char('\n')
      i = i + 2
    } else {
      sb.write_string(sub_str(s, i, i + 1))
      i = i + 1
    }
  }
  sb.to_string()
}

///|
fn collapse_ws_trimmed(s : String) -> String {
  let trimmed = js_trim(s)
  let len = trimmed.length()
  if len == 0 {
    return ""
  }
  let sb = StringBuilder()
  let mut i = 0
  let mut chunk_start = 0
  let mut changed = false
  while i < len {
    let c = cu_at(trimmed, i)
    if is_js_space(c) {
      if c == 0x20 && i + 1 < len && !is_js_space(cu_at(trimmed, i + 1)) {
        i = i + 1
      } else {
        changed = true
        if i > chunk_start {
          sb.write_string(sub_str(trimmed, chunk_start, i))
        }
        sb.write_char(' ')
        i = i + 1
        while i < len && is_js_space(cu_at(trimmed, i)) {
          i = i + 1
        }
        chunk_start = i
      }
    } else {
      i = i + 1
    }
  }
  if !changed {
    return trimmed
  }
  if len > chunk_start {
    sb.write_string(sub_str(trimmed, chunk_start, len))
  }
  sb.to_string()
}

///|
fn strip_markdown_inline_chars(s : String) -> String {
  let len = s.length()
  let sb = StringBuilder()
  for i = 0; i < len; i = i + 1 {
    let c = cu_at(s, i)
    // strip ` * _ [ ]
    if c == 96 || c == 42 || c == 95 || c == 91 || c == 93 {
      continue
    }
    sb.write_string(sub_str(s, i, i + 1))
  }
  js_trim(sb.to_string())
}

///|
fn repeat_str(ch : Char, count : Int) -> String {
  let sb = StringBuilder()
  for i = 0; i < count; i = i + 1 {
    sb.write_char(ch)
  }
  sb.to_string()
}

///|
fn fence_text(body : String) -> String {
  let len = body.length()
  let mut max_run = 0
  let mut i = 0
  while i < len {
    if cu_at(body, i) == 96 {
      let start = i
      while i < len && cu_at(body, i) == 96 {
        i = i + 1
      }
      let run = i - start
      if run > max_run {
        max_run = run
      }
    } else {
      i = i + 1
    }
  }
  let ticks_len = if max_run + 1 > 3 { max_run + 1 } else { 3 }
  let ticks = repeat_str('`', ticks_len)
  ticks + "text\n" + body + "\n" + ticks
}

///|
fn join_strings(items : Array[String], sep : String) -> String {
  let n = items.length()
  if n == 0 {
    return ""
  }
  if n == 1 {
    return items[0]
  }
  let sb = StringBuilder()
  for i = 0; i < n; i = i + 1 {
    if i > 0 {
      sb.write_string(sep)
    }
    sb.write_string(items[i])
  }
  sb.to_string()
}

///|
fn compare_strings(a : String, b : String) -> Int {
  let alen = a.length()
  let blen = b.length()
  let min_len = if alen < blen { alen } else { blen }
  for i = 0; i < min_len; i = i + 1 {
    let ca = cu_at(a, i)
    let cb = cu_at(b, i)
    if ca != cb {
      return if ca < cb { -1 } else { 1 }
    }
  }
  if alen < blen {
    -1
  } else if alen > blen {
    1
  } else {
    0
  }
}

///|
fn pad_int(n : Int, width : Int) -> String {
  let raw = n.to_string()
  if raw.length() >= width {
    return raw
  }
  let sb = StringBuilder()
  for i = raw.length(); i < width; i = i + 1 {
    sb.write_char('0')
  }
  sb.write_string(raw)
  sb.to_string()
}

///|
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

///|
fn days_from_civil(y_in : Int, m : Int, d : Int) -> Int {
  let y = if m <= 2 { y_in - 1 } else { y_in }
  let era = if y >= 0 { y / 400 } else { (y - 399) / 400 }
  let yoe = y - era * 400
  let mp = if m > 2 { m - 3 } else { m + 9 }
  let doy = (153 * mp + 2) / 5 + d - 1
  let doe = yoe * 365 + yoe / 4 - yoe / 100 + doy
  era * 146097 + doe - 719468
}

///|
fn format_iso_ms(ms : Double) -> String {
  let day_ms = 86400000.0
  let days_f = (ms / day_ms).floor()
  let rem = (ms - days_f * day_ms).to_int()
  let (year, month, day) = civil_from_days(days_f.to_int())
  let hour = rem / 3600000
  let rem1 = rem % 3600000
  let minute = rem1 / 60000
  let rem2 = rem1 % 60000
  let second = rem2 / 1000
  let millis = rem2 % 1000
  let year_str = if year < 0 {
    "-" + pad_int(-year, 6)
  } else if year > 9999 {
    "+" + pad_int(year, 6)
  } else {
    pad_int(year, 4)
  }
  year_str +
  "-" +
  pad_int(month, 2) +
  "-" +
  pad_int(day, 2) +
  "T" +
  pad_int(hour, 2) +
  ":" +
  pad_int(minute, 2) +
  ":" +
  pad_int(second, 2) +
  "." +
  pad_int(millis, 3) +
  "Z"
}

///|
fn parse_fixed_digits(s : String, pos : Int, count : Int) -> Int? {
  if pos + count > s.length() {
    return None
  }
  let mut acc = 0
  for i = 0; i < count; i = i + 1 {
    let c = cu_at(s, pos + i)
    if c < 48 || c > 57 {
      return None
    }
    acc = acc * 10 + (c - 48)
  }
  Some(acc)
}

///|
fn parse_iso_utc_ms(raw : String) -> Double? {
  let s = js_trim(raw)
  let len = s.length()
  if len < 20 || cu_at(s, 4) != 45 || cu_at(s, 7) != 45 || cu_at(s, 10) != 84 || cu_at(s, 13) != 58 || cu_at(s, 16) != 58 {
    return None
  }
  match (parse_fixed_digits(s, 0, 4), parse_fixed_digits(s, 5, 2), parse_fixed_digits(s, 8, 2), parse_fixed_digits(s, 11, 2), parse_fixed_digits(s, 14, 2), parse_fixed_digits(s, 17, 2)) {
    (Some(year), Some(month), Some(day), Some(hour), Some(minute), Some(second)) => {
      let mut pos = 19
      let mut millis = 0
      if pos < len && cu_at(s, pos) == 46 {
        pos = pos + 1
        let mut scale = 100
        while pos < len && is_ascii_digit(cu_at(s, pos)) {
          if scale > 0 {
            millis = millis + (cu_at(s, pos) - 48) * scale
            scale = scale / 10
          }
          pos = pos + 1
        }
      }
      if pos >= len || cu_at(s, pos) != 90 {
        return None
      }
      let days = days_from_civil(year, month, day)
      Some(days.to_double() * 86400000.0 + ((hour * 3600 + minute * 60 + second) * 1000 + millis).to_double())
    }
    _ => None
  }
}

///|
fn parse_int64_str(raw : String) -> Int64? {
  let s = js_trim(raw)
  let len = s.length()
  if len == 0 {
    return None
  }
  let mut i = 0
  let mut neg = false
  if cu_at(s, 0) == 45 {
    neg = true
    i = 1
  } else if cu_at(s, 0) == 43 {
    i = 1
  }
  if i >= len {
    return None
  }
  let mut acc : Int64 = 0L
  while i < len {
    let c = cu_at(s, i)
    if c < 48 || c > 57 {
      return None
    }
    let d = (c - 48).to_int64()
    if acc > 922337203685477580L {
      return None
    }
    acc = acc * 10L + d
    i = i + 1
  }
  Some(if neg { -acc } else { acc })
}

///|
fn parse_double_str(raw : String) -> Double? {
  let s = js_trim(raw)
  if s.length() == 0 {
    return None
  }
  let parsed : Result[Json, _] = try Ok(@json.parse(s)) catch { _ => Err(()) }
  match parsed {
    Ok(Number(n, ..)) => Some(n)
    _ => None
  }
}

///|
fn parse_json_opt(raw : String) -> Json? {
  if raw.length() == 0 {
    return None
  }
  let parsed : Result[Json, _] = try Ok(@json.parse(raw)) catch { _ => Err(()) }
  match parsed {
    Ok(v) => Some(v)
    Err(_) => None
  }
}

///|
fn j_obj(j : Json) -> Map[String, Json]? {
  match j {
    Object(m) => Some(m)
    _ => None
  }
}

///|
fn j_str(j : Json) -> String? {
  match j {
    String(s) => Some(s)
    _ => None
  }
}

///|
fn j_num(j : Json) -> Double? {
  match j {
    Number(n, ..) => Some(n)
    _ => None
  }
}

///|
fn j_get(m : Map[String, Json], key : String) -> Json? {
  match m.get(key) {
    Some(Null) => None
    Some(v) => Some(v)
    None => None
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
fn j_get_num(m : Map[String, Json], key : String) -> Double? {
  match m.get(key) {
    Some(Number(n, ..)) => Some(n)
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
fn j_str_arr(m : Map[String, Json], key : String) -> Array[String] {
  let out : Array[String] = []
  match j_get_arr(m, key) {
    Some(arr) =>
      for item in arr {
        if item is String(s) {
          out.push(s)
        }
      }
    None => ()
  }
  out
}

///|
fn format_duration_ms_str(raw : String) -> String {
  match parse_int64_str(raw) {
    Some(ms) =>
      if ms != 0L {
        if ms % 604800000L == 0L {
          (ms / 604800000L).to_string() + "w"
        } else if ms % 86400000L == 0L {
          (ms / 86400000L).to_string() + "d"
        } else if ms % 3600000L == 0L {
          (ms / 3600000L).to_string() + "h"
        } else if ms % 60000L == 0L {
          (ms / 60000L).to_string() + "m"
        } else {
          ms.to_string() + "ms"
        }
      } else {
        "0ms"
      }
    None => raw + "ms"
  }
}

///|
fn norn_value_show(val : Json) -> String {
  let m = match j_obj(val) {
    Some(o) => o
    None => return ""
  }
  let typ = match j_get_str(m, "type") {
    Some(t) => t
    None => return ""
  }
  match typ {
    "unit" => "()"
    "bool" =>
      match j_get_bool(m, "value") {
        Some(true) => "true"
        _ => "false"
      }
    "string" | "int" | "float" => j_get_str(m, "value").unwrap_or("")
    "time" => {
      let ms = match j_get_str(m, "value") {
        Some(raw) => parse_double_str(raw).unwrap_or(0.0)
        None => 0.0
      }
      format_iso_ms(ms)
    }
    "duration" => format_duration_ms_str(j_get_str(m, "value").unwrap_or("0"))
    "participant" => {
      let name = j_get_str(m, "name").unwrap_or("")
      if name == "anyOf" {
        let labels = j_get_obj(m, "labels").unwrap_or(Map([]))
        let of_str = match labels.get("of") {
          Some(v) => norn_value_show(v)
          None => ""
        }
        match labels.get("except") {
          Some(ex) =>
            match ex {
              Null => "anyOf(" + of_str + ")"
              _ => "anyOf(" + of_str + ", ~except=" + norn_value_show(ex) + ")"
            }
          None => "anyOf(" + of_str + ")"
        }
      } else {
        match j_get_str(m, "instance") {
          Some(inst) => "@" + name + ":" + inst
          None => "@" + name
        }
      }
    }
    "ref" =>
      j_get_str(m, "kind").unwrap_or("") +
      "\"" +
      j_get_str(m, "value").unwrap_or("") +
      "\""
    "variant" => {
      let name = j_get_str(m, "name").unwrap_or("")
      let args = j_get_arr(m, "args").unwrap_or([])
      if args.length() == 0 {
        name
      } else {
        let parts : Array[String] = []
        for a in args {
          parts.push(norn_value_show(a))
        }
        name + "(" + join_strings(parts, ", ") + ")"
      }
    }
    "list" => {
      let vals = j_get_arr(m, "values").unwrap_or([])
      let parts : Array[String] = []
      for v in vals {
        parts.push(norn_value_show(v))
      }
      "[" + join_strings(parts, ", ") + "]"
    }
    "tuple" => {
      let vals = j_get_arr(m, "values").unwrap_or([])
      let parts : Array[String] = []
      for v in vals {
        parts.push(norn_value_show(v))
      }
      "(" + join_strings(parts, ", ") + ")"
    }
    "record" => {
      let fields = j_get_obj(m, "fields").unwrap_or(Map([]))
      let parts : Array[String] = []
      for k, v in fields {
        parts.push(k + ": " + norn_value_show(v))
      }
      "{" + join_strings(parts, ", ") + "}"
    }
    "closure" | "builtin" => "<function>"
    "request" => "<request " + j_get_str(m, "id").unwrap_or("") + ">"
    "source" =>
      "<" +
      j_get_str(m, "kind").unwrap_or("") +
      " " +
      j_get_str(m, "name").unwrap_or("") +
      ">"
    "opaque" =>
      "<" +
      j_get_str(m, "library").unwrap_or("") +
      "." +
      j_get_str(m, "typeName").unwrap_or("") +
      ">"
    _ => ""
  }
}

///|
fn unwrap_answered_json(val : Json) -> Json {
  match j_obj(val) {
    Some(m) =>
      if j_get_str(m, "type") == Some("variant") &&
        j_get_str(m, "name") == Some("Answered") {
        match j_get_arr(m, "args") {
          Some(args) => if args.length() == 1 { args[0] } else { val }
          None => val
        }
      } else {
        val
      }
    None => val
  }
}

///|
fn compact_type_label(val : Json) -> String {
  let m = match j_obj(val) {
    Some(o) => o
    None => return ""
  }
  let typ = match j_get_str(m, "type") {
    Some(t) => t
    None => return ""
  }
  match typ {
    "unit" => "unit"
    "bool" => "bool"
    "int" => "int"
    "float" => "float"
    "string" => "string"
    "time" => "time"
    "duration" => "duration"
    "participant" => "participant"
    "ref" => j_get_str(m, "kind").unwrap_or("ref")
    "list" =>
      "list<" + j_get_arr(m, "values").unwrap_or([]).length().to_string() + ">"
    "tuple" =>
      "tuple<" + j_get_arr(m, "values").unwrap_or([]).length().to_string() + ">"
    "record" => {
      let count = j_get_obj(m, "fields").unwrap_or(Map([])).length()
      if count > 0 {
        "record(" + count.to_string() + ")"
      } else {
        "record"
      }
    }
    "variant" => {
      let name = j_get_str(m, "name").unwrap_or("")
      let args = j_get_arr(m, "args").unwrap_or([])
      if args.length() > 0 {
        name + "(\u{2026})"
      } else {
        name
      }
    }
    "opaque" =>
      j_get_str(m, "library").unwrap_or("") +
      "." +
      j_get_str(m, "typeName").unwrap_or("")
    "closure" | "builtin" => "fn"
    "request" => "request"
    "source" => j_get_str(m, "kind").unwrap_or("source")
    _ => typ
  }
}

///|
fn format_norn_reply_value_json(val : Json) -> String {
  match j_obj(val) {
    Some(m) => {
      let typ = j_get_str(m, "type").unwrap_or("")
      if typ == "string" {
        return j_get_str(m, "value").unwrap_or("")
      }
      if typ == "record" {
        match j_get_obj(m, "fields") {
          Some(fields) =>
            if fields.length() == 1 {
              match fields.get("text") {
                Some(Object(tm)) =>
                  if j_get_str(tm, "type") == Some("string") {
                    return j_get_str(tm, "value").unwrap_or("")
                  }
                _ => ()
              }
            }
          None => ()
        }
      }
      norn_value_show(val)
    }
    None => ""
  }
}

///|
fn norn_text_val(s : String) -> Json {
  let m : Map[String, Json] = Map([])
  m["type"] = Json::string("string")
  m["value"] = Json::string(s)
  Json::object(m)
}

///|
fn norn_unit_val() -> Json {
  let m : Map[String, Json] = Map([])
  m["type"] = Json::string("unit")
  Json::object(m)
}

///|
fn norn_bool_val(b : Bool) -> Json {
  let m : Map[String, Json] = Map([])
  m["type"] = Json::string("bool")
  m["value"] = Json::boolean(b)
  Json::object(m)
}

///|
fn norn_variant_val(name : String, args : Array[Json]) -> Json {
  let m : Map[String, Json] = Map([])
  m["type"] = Json::string("variant")
  m["name"] = Json::string(name)
  m["args"] = Json::array(args)
  Json::object(m)
}

///|
fn plain_json_to_norn_value(raw : Json) -> Json {
  match raw {
    Null => norn_unit_val()
    True => norn_bool_val(true)
    False => norn_bool_val(false)
    Number(n, ..) => {
      let m : Map[String, Json] = Map([])
      if n.floor() == n && n >= -9007199254740991.0 && n <= 9007199254740991.0 {
        m["type"] = Json::string("int")
        let s = if n == 0.0 {
          "0"
        } else {
          n.to_int64().to_string()
        }
        m["value"] = Json::string(s)
      } else {
        m["type"] = Json::string("float")
        m["value"] = Json::string(n.to_string())
      }
      Json::object(m)
    }
    String(s) => norn_text_val(s)
    Array(items) => {
      let vals : Array[Json] = []
      for item in items {
        vals.push(plain_json_to_norn_value(item))
      }
      let m : Map[String, Json] = Map([])
      m["type"] = Json::string("list")
      m["values"] = Json::array(vals)
      Json::object(m)
    }
    Object(obj) => {
      let fields : Map[String, Json] = Map([])
      for k, v in obj {
        fields[k] = plain_json_to_norn_value(v)
      }
      let m : Map[String, Json] = Map([])
      m["type"] = Json::string("record")
      m["fields"] = Json::object(fields)
      Json::object(m)
    }
  }
}
