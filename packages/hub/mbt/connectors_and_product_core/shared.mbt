///|
/// Shared string, ASCII validation, UTF-8, date, TSV, and JSON helpers for `connectors_and_product_core`.

///|
const MAX_SAFE_INT_D : Double = 9007199254740991.0

///|
const DAY_MS_D : Double = 86400000.0

///|
fn is_js_ws(c : Int) -> Bool {
  c == 0x20 ||
  c == 0x09 ||
  c == 0x0A ||
  c == 0x0D ||
  c == 0x0B ||
  c == 0x0C ||
  c == 0xA0 ||
  c == 0xFEFF ||
  c == 0x2028 ||
  c == 0x2029 ||
  (c >= 0x2000 && c <= 0x200A) ||
  c == 0x3000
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
fn trim_start_js(s : String) -> String {
  let len = s.length()
  let mut start = 0
  while start < len && is_js_ws(s.code_unit_at(start).to_int()) {
    start = start + 1
  }
  slice_str(s, start, len)
}

///|
fn ascii_lower(s : String) -> String {
  let buf = StringBuilder()
  let len = s.length()
  for i = 0; i < len; i = i + 1 {
    let cu = s.code_unit_at(i).to_int()
    if cu >= 0x41 && cu <= 0x5A {
      buf.write_char(Int::unsafe_to_char(cu + 32))
    } else {
      buf.write_string(slice_str(s, i, i + 1))
    }
  }
  buf.to_string()
}

///|
fn ascii_upper(s : String) -> String {
  let buf = StringBuilder()
  let len = s.length()
  for i = 0; i < len; i = i + 1 {
    let cu = s.code_unit_at(i).to_int()
    if cu >= 0x61 && cu <= 0x7A {
      buf.write_char(Int::unsafe_to_char(cu - 32))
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
fn str_ends_with(s : String, suffix : String) -> Bool {
  let slen = s.length()
  let flen = suffix.length()
  if slen < flen {
    return false
  }
  let offset = slen - flen
  for i = 0; i < flen; i = i + 1 {
    if s.code_unit_at(offset + i) != suffix.code_unit_at(i) {
      return false
    }
  }
  true
}

///|
fn str_index_of(s : String, needle : String, from : Int) -> Int {
  let slen = s.length()
  let nlen = needle.length()
  let start = if from < 0 { 0 } else { from }
  if nlen == 0 {
    return if start <= slen { start } else { -1 }
  }
  if start + nlen > slen {
    return -1
  }
  let limit = slen - nlen
  for i = start; i <= limit; i = i + 1 {
    let mut matched = true
    for j = 0; j < nlen; j = j + 1 {
      if s.code_unit_at(i + j) != needle.code_unit_at(j) {
        matched = false
        break
      }
    }
    if matched {
      return i
    }
  }
  -1
}

///|
fn str_contains(s : String, needle : String) -> Bool {
  str_index_of(s, needle, 0) >= 0
}

///|
fn str_replace_once(s : String, target : String, repl : String) -> String {
  let idx = str_index_of(s, target, 0)
  if idx < 0 {
    s
  } else {
    slice_str(s, 0, idx) + repl + slice_str(s, idx + target.length(), s.length())
  }
}

///|
fn split_char(s : String, sep : Int) -> Array[String] {
  let out : Array[String] = []
  let len = s.length()
  let mut start = 0
  for i = 0; i < len; i = i + 1 {
    if s.code_unit_at(i).to_int() == sep {
      out.push(slice_str(s, start, i))
      start = i + 1
    }
  }
  out.push(slice_str(s, start, len))
  out
}

///|
fn split_ws_nonempty(s : String) -> Array[String] {
  let out : Array[String] = []
  let len = s.length()
  let mut i = 0
  while i < len {
    while i < len && is_js_ws(s.code_unit_at(i).to_int()) {
      i = i + 1
    }
    let start = i
    while i < len && !is_js_ws(s.code_unit_at(i).to_int()) {
      i = i + 1
    }
    if i > start {
      out.push(slice_str(s, start, i))
    }
  }
  out
}

///|
fn split_lines(s : String) -> Array[String] {
  let out : Array[String] = []
  let len = s.length()
  let mut start = 0
  let mut i = 0
  while i < len {
    let cu = s.code_unit_at(i).to_int()
    if cu == 0x0A {
      out.push(slice_str(s, start, i))
      start = i + 1
    } else if cu == 0x0D {
      out.push(slice_str(s, start, i))
      if i + 1 < len && s.code_unit_at(i + 1).to_int() == 0x0A {
        i = i + 1
      }
      start = i + 1
    }
    i = i + 1
  }
  out.push(slice_str(s, start, len))
  out
}

///|
fn join_strings(parts : Array[String], sep : String) -> String {
  let buf = StringBuilder()
  for i = 0; i < parts.length(); i = i + 1 {
    if i > 0 {
      buf.write_string(sep)
    }
    buf.write_string(parts[i])
  }
  buf.to_string()
}

///|
fn utf8_byte_length(s : String) -> Int {
  let len = s.length()
  let mut total = 0
  let mut i = 0
  while i < len {
    let cu = s.code_unit_at(i).to_int()
    if cu < 0x80 {
      total = total + 1
    } else if cu < 0x800 {
      total = total + 2
    } else if cu >= 0xD800 && cu <= 0xDBFF && i + 1 < len {
      let next = s.code_unit_at(i + 1).to_int()
      if next >= 0xDC00 && next <= 0xDFFF {
        total = total + 4
        i = i + 1
      } else {
        total = total + 3
      }
    } else {
      total = total + 3
    }
    i = i + 1
  }
  total
}

///|
fn codepoint_count(s : String) -> Int {
  let len = s.length()
  let mut count = 0
  let mut i = 0
  while i < len {
    let cu = s.code_unit_at(i).to_int()
    if cu >= 0xD800 && cu <= 0xDBFF && i + 1 < len {
      let next = s.code_unit_at(i + 1).to_int()
      if next >= 0xDC00 && next <= 0xDFFF {
        i = i + 1
      }
    }
    count = count + 1
    i = i + 1
  }
  count
}

///|
fn is_digit(c : Int) -> Bool {
  c >= 0x30 && c <= 0x39
}

///|
fn is_upper(c : Int) -> Bool {
  c >= 0x41 && c <= 0x5A
}

///|
fn is_lower(c : Int) -> Bool {
  c >= 0x61 && c <= 0x7A
}

///|
fn is_alpha(c : Int) -> Bool {
  is_upper(c) || is_lower(c)
}

///|
fn is_alnum(c : Int) -> Bool {
  is_alpha(c) || is_digit(c)
}

///|
fn is_hex_lower(c : Int) -> Bool {
  is_digit(c) || (c >= 0x61 && c <= 0x66)
}

///|
fn is_hex_any(c : Int) -> Bool {
  is_hex_lower(c) || (c >= 0x41 && c <= 0x46)
}

///|
fn is_digits_bounded(s : String, min_len : Int, max_len : Int) -> Bool {
  let len = s.length()
  if len < min_len || len > max_len {
    return false
  }
  for i = 0; i < len; i = i + 1 {
    if !is_digit(s.code_unit_at(i).to_int()) {
      return false
    }
  }
  true
}

///|
fn is_hex_lower_len(s : String, exact_len : Int) -> Bool {
  if s.length() != exact_len {
    return false
  }
  for i = 0; i < exact_len; i = i + 1 {
    if !is_hex_lower(s.code_unit_at(i).to_int()) {
      return false
    }
  }
  true
}

///|
fn is_uuid_ci(s : String) -> Bool {
  if s.length() != 36 {
    return false
  }
  for i = 0; i < 36; i = i + 1 {
    let cu = s.code_unit_at(i).to_int()
    if i == 8 || i == 13 || i == 18 || i == 23 {
      if cu != 0x2D {
        return false
      }
    } else if !is_hex_any(cu) {
      return false
    }
  }
  true
}

///|
fn is_ascii_control(c : Int) -> Bool {
  c < 0x20 || (c >= 0x7F && c <= 0x9F)
}

///|
fn is_safe_integer_d(v : Double) -> Bool {
  if v != v {
    return false
  }
  if v < -MAX_SAFE_INT_D || v > MAX_SAFE_INT_D {
    return false
  }
  v.trunc() == v
}

///|
fn parse_int_strict(s : String) -> Int? {
  let len = s.length()
  if len == 0 || len > 9 {
    return None
  }
  let mut acc = 0
  for i = 0; i < len; i = i + 1 {
    let cu = s.code_unit_at(i).to_int()
    if !is_digit(cu) {
      return None
    }
    acc = acc * 10 + (cu - 0x30)
  }
  Some(acc)
}

///|
fn parse_number_or_zero(raw : String) -> Double {
  let t = trim_js(raw)
  if t.length() == 0 {
    return 0.0
  }
  match parse_json_opt(t) {
    Some(Json::Number(n, ..)) => if n == n { n } else { 0.0 }
    _ => 0.0
  }
}

///|
fn format_fixed_digits(value : Double, decimals : Int) -> String {
  if value != value {
    return "0"
  }
  let neg = value < 0.0
  let abs_v = if neg { -value } else { value }
  let scale = if decimals == 1 { 10.0 } else { 100.0 }
  let rounded = (abs_v * scale + 0.5).floor()
  let scaled_int = rounded.to_int64()
  let div : Int64 = if decimals == 1 { 10L } else { 100L }
  let whole = scaled_int / div
  let frac = scaled_int % div
  let sign = if neg && scaled_int != 0L { "-" } else { "" }
  if decimals == 1 {
    sign + whole.to_string() + "." + frac.to_string()
  } else {
    let frac_str = if frac < 10L {
      "0" + frac.to_string()
    } else {
      frac.to_string()
    }
    sign + whole.to_string() + "." + frac_str
  }
}

///|
fn format_num_smart(v : Double) -> String {
  if is_safe_integer_d(v) {
    v.to_int64().to_string()
  } else {
    format_fixed_digits(v, 2)
  }
}

///|
fn pad2(n : Int) -> String {
  if n < 10 { "0" + n.to_string() } else { n.to_string() }
}

///|
fn pad4(n : Int) -> String {
  if n < 10 {
    "000" + n.to_string()
  } else if n < 100 {
    "00" + n.to_string()
  } else if n < 1000 {
    "0" + n.to_string()
  } else {
    n.to_string()
  }
}

///|
fn is_leap_year(year : Int) -> Bool {
  (year % 4 == 0 && year % 100 != 0) || year % 400 == 0
}

///|
fn days_in_month(year : Int, month : Int) -> Int {
  if month == 2 {
    if is_leap_year(year) { 29 } else { 28 }
  } else if month == 4 || month == 6 || month == 9 || month == 11 {
    30
  } else {
    31
  }
}

///|
fn is_valid_iso_date(s : String) -> Bool {
  if s.length() != 10 || s.code_unit_at(4).to_int() != 0x2D || s.code_unit_at(7).to_int() != 0x2D {
    return false
  }
  match (parse_int_strict(slice_str(s, 0, 4)), parse_int_strict(slice_str(s, 5, 7)), parse_int_strict(slice_str(s, 8, 10))) {
    (Some(y), Some(m), Some(d)) =>
      m >= 1 && m <= 12 && d >= 1 && d <= days_in_month(y, m)
    _ => false
  }
}

///|
/// Civil date from UTC epoch milliseconds (Howard Hinnant algorithm).
fn utc_ymd_from_ms(ms : Double) -> (Int, Int, Int) {
  let days = (ms / DAY_MS_D).floor().to_int64()
  let z = days + 719468L
  let era = (if z >= 0L { z } else { z - 146096L }) / 146097L
  let doe = z - era * 146097L
  let yoe = (doe - doe / 1460L + doe / 36524L - doe / 146096L) / 365L
  let y = yoe + era * 400L
  let doy = doe - (365L * yoe + yoe / 4L - yoe / 100L)
  let mp = (5L * doy + 2L) / 153L
  let d = (doy - (153L * mp + 2L) / 5L + 1L).to_int()
  let m = (mp + (if mp < 10L { 3L } else { -9L })).to_int()
  let year = (y + (if m <= 2 { 1L } else { 0L })).to_int()
  (year, m, d)
}

///|
fn iso_date_utc(ms : Double) -> String {
  let (y, m, d) = utc_ymd_from_ms(ms)
  pad4(y) + "-" + pad2(m) + "-" + pad2(d)
}

///|
fn prev_month_ym(ms : Double, months_back : Int) -> String {
  let (y, m, _) = utc_ymd_from_ms(ms)
  let total = y * 12 + (m - 1) - months_back
  let ny = total / 12
  let rem = total % 12
  let (fy, fm) = if rem < 0 { (ny - 1, rem + 12 + 1) } else { (ny, rem + 1) }
  pad4(fy) + "-" + pad2(fm)
}

///|
fn cell_text(v : Json?) -> String {
  let raw = match v {
    None | Some(Json::Null) => ""
    Some(Json::String(s)) => s
    Some(Json::True) => "true"
    Some(Json::False) => "false"
    Some(Json::Number(n, ..)) =>
      if is_safe_integer_d(n) { n.to_int64().to_string() } else { n.to_string() }
    Some(other) => other.stringify()
  }
  let sliced = if raw.length() > 300 { slice_str(raw, 0, 300) } else { raw }
  let buf = StringBuilder()
  for i = 0; i < sliced.length(); i = i + 1 {
    let cu = sliced.code_unit_at(i).to_int()
    if cu == 0x0D || cu == 0x0A || cu == 0x09 {
      buf.write_char(' ')
    } else {
      buf.write_string(slice_str(sliced, i, i + 1))
    }
  }
  buf.to_string()
}

///|
fn cell_str(raw : String) -> String {
  cell_text(Some(Json::string(raw)))
}

///|
fn quote_retrieved_text(value : String, max_chars : Int) -> String {
  let text = if max_chars > 0 && value.length() > max_chars {
    slice_str(value, 0, max_chars) +
    "\n[Output truncated at " +
    max_chars.to_string() +
    " characters; some retrieved content is omitted.]"
  } else {
    value
  }
  let mut max_bt = 0
  let mut cur_bt = 0
  let mut max_ti = 0
  let mut cur_ti = 0
  for i = 0; i < text.length(); i = i + 1 {
    let cu = text.code_unit_at(i).to_int()
    if cu == 0x60 {
      cur_bt = cur_bt + 1
      if cur_bt > max_bt { max_bt = cur_bt }
      cur_ti = 0
    } else if cu == 0x7E {
      cur_ti = cur_ti + 1
      if cur_ti > max_ti { max_ti = cur_ti }
      cur_bt = 0
    } else {
      cur_bt = 0
      cur_ti = 0
    }
  }
  let use_bt = max_bt <= max_ti
  let min_run = if use_bt { max_bt } else { max_ti }
  let fence_len = if min_run + 1 > 3 { min_run + 1 } else { 3 }
  let ch = if use_bt { '`' } else { '~' }
  let buf = StringBuilder()
  for i = 0; i < fence_len; i = i + 1 {
    buf.write_char(ch)
  }
  let fence = buf.to_string()
  fence + "\n" + text + "\n" + fence
}

///|
fn parse_keyed_options(input : String, allowed_keys : Array[String], usage : String) -> Result[Map[String, String], String] {
  let out : Map[String, String] = Map([])
  let words = split_ws_nonempty(input)
  for word in words {
    let parts = split_char(word, 0x3D) // '='
    if parts.length() != 2 {
      return Err(usage)
    }
    let key = parts[0]
    let val = parts[1]
    if key.length() == 0 || val.length() == 0 || !str_arr_contains(allowed_keys, key) || out.contains(key) {
      return Err(usage)
    }
    out[key] = val
  }
  Ok(out)
}

///|
fn parse_tsv_chunks(chunks : Array[String]) -> (Array[String], Array[Array[String]]) {
  let mut columns : Array[String] = []
  let rows : Array[Array[String]] = []
  for tsv in chunks {
    let lines = split_lines(tsv)
    if lines.length() == 0 {
      continue
    }
    let raw_header = split_char(lines[0], 0x09)
    let header : Array[String] = []
    let mut any_nonempty = false
    for h in raw_header {
      let t = trim_js(h)
      if t.length() > 0 { any_nonempty = true }
      header.push(t)
    }
    if columns.length() == 0 && any_nonempty {
      columns = header
    }
    for i = 1; i < lines.length(); i = i + 1 {
      let line = lines[i]
      if trim_js(line).length() == 0 {
        continue
      }
      rows.push(split_char(line, 0x09))
    }
  }
  (columns, rows)
}

///|
fn col_index(columns : Array[String], candidates : Array[String]) -> Int {
  let lower_cols : Array[String] = []
  for c in columns {
    lower_cols.push(ascii_lower(c))
  }
  for name in candidates {
    let target = ascii_lower(name)
    for i = 0; i < lower_cols.length(); i = i + 1 {
      if lower_cols[i] == target {
        return i
      }
    }
  }
  -1
}

///|
fn add_count_map(m : Map[String, Double], key : String, delta : Double) -> Unit {
  let cleaned = trim_js(key)
  if cleaned.length() == 0 || delta == 0.0 {
    return
  }
  let prev = match m.get(cleaned) {
    Some(v) => v
    None => 0.0
  }
  m[cleaned] = prev + delta
}

///|
fn sorted_count_entries(m : Map[String, Double], positive_only : Bool) -> Array[(String, Double)] {
  let items : Array[(String, Double)] = []
  m.each(fn(k, v) {
    if !positive_only || v > 0.0 {
      items.push((k, v))
    }
  })
  items.sort_by(fn(a, b) {
    if a.1 > b.1 { -1 } else if a.1 < b.1 { 1 } else { 0 }
  })
  items
}

///|
fn encode_uri_component_ascii(s : String) -> String {
  let hex = "0123456789ABCDEF"
  let buf = StringBuilder()
  let len = s.length()
  let mut i = 0
  while i < len {
    let cu = s.code_unit_at(i).to_int()
    if cu < 0x80 && (is_alnum(cu) || cu == 0x2D || cu == 0x5F || cu == 0x2E || cu == 0x21 || cu == 0x7E || cu == 0x2A || cu == 0x27 || cu == 0x28 || cu == 0x29) {
      buf.write_char(Int::unsafe_to_char(cu))
    } else {
      let bytes : Array[Int] = []
      if cu < 0x80 {
        bytes.push(cu)
      } else if cu < 0x800 {
        bytes.push(0xC0 | (cu >> 6))
        bytes.push(0x80 | (cu & 0x3F))
      } else if cu >= 0xD800 && cu <= 0xDBFF && i + 1 < len {
        let next = s.code_unit_at(i + 1).to_int()
        if next >= 0xDC00 && next <= 0xDFFF {
          let cp = 0x10000 + ((cu - 0xD800) << 10) + (next - 0xDC00)
          bytes.push(0xF0 | (cp >> 18))
          bytes.push(0x80 | ((cp >> 12) & 0x3F))
          bytes.push(0x80 | ((cp >> 6) & 0x3F))
          bytes.push(0x80 | (cp & 0x3F))
          i = i + 1
        } else {
          bytes.push(0xE0 | (cu >> 12))
          bytes.push(0x80 | ((cu >> 6) & 0x3F))
          bytes.push(0x80 | (cu & 0x3F))
        }
      } else {
        bytes.push(0xE0 | (cu >> 12))
        bytes.push(0x80 | ((cu >> 6) & 0x3F))
        bytes.push(0x80 | (cu & 0x3F))
      }
      for b in bytes {
        buf.write_char('%')
        buf.write_char(Int::unsafe_to_char(hex.code_unit_at((b >> 4) & 0xF).to_int()))
        buf.write_char(Int::unsafe_to_char(hex.code_unit_at(b & 0xF).to_int()))
      }
    }
    i = i + 1
  }
  buf.to_string()
}

///|
fn escape_html(s : String) -> String {
  let buf = StringBuilder()
  for i = 0; i < s.length(); i = i + 1 {
    let cu = s.code_unit_at(i).to_int()
    if cu == 0x26 {
      buf.write_string("&amp;")
    } else if cu == 0x3C {
      buf.write_string("&lt;")
    } else if cu == 0x3E {
      buf.write_string("&gt;")
    } else if cu == 0x22 {
      buf.write_string("&quot;")
    } else if cu == 0x27 {
      buf.write_string("&#39;")
    } else {
      buf.write_string(slice_str(s, i, i + 1))
    }
  }
  buf.to_string()
}

///|
fn parse_json_opt(raw : String) -> Json? {
  try @json.parse(raw) catch {
    _ => None
  } noraise {
    v => Some(v)
  }
}

///|
fn parse_json_obj(raw : String) -> Map[String, Json]? {
  match parse_json_opt(raw) {
    Some(Json::Object(m)) => Some(m)
    _ => None
  }
}

///|
fn parse_json_arr(raw : String) -> Array[Json]? {
  match parse_json_opt(raw) {
    Some(Json::Array(a)) => Some(a)
    _ => None
  }
}

///|
fn json_str_opt(m : Map[String, Json], key : String) -> String? {
  match m.get(key) {
    Some(Json::String(s)) => Some(s)
    _ => None
  }
}

///|
fn json_text_val(v : Json?) -> String {
  match v {
    Some(Json::String(s)) => s
    Some(Json::Number(n, ..)) =>
      if is_safe_integer_d(n) { n.to_int64().to_string() } else { n.to_string() }
    _ => ""
  }
}

///|
fn json_text(m : Map[String, Json], key : String) -> String {
  json_text_val(m.get(key))
}

///|
fn json_nonempty_str(m : Map[String, Json], key : String) -> String? {
  match m.get(key) {
    Some(Json::String(s)) => {
      let t = trim_js(s)
      if t.length() > 0 { Some(t) } else { None }
    }
    _ => None
  }
}

///|
fn json_bool_opt(m : Map[String, Json], key : String) -> Bool? {
  match m.get(key) {
    Some(Json::True) => Some(true)
    Some(Json::False) => Some(false)
    _ => None
  }
}

///|
fn json_bool_or(m : Map[String, Json], key : String, fallback : Bool) -> Bool {
  match json_bool_opt(m, key) {
    Some(b) => b
    None => fallback
  }
}

///|
fn json_num_opt(m : Map[String, Json], key : String) -> Double? {
  match m.get(key) {
    Some(Json::Number(n, ..)) => Some(n)
    _ => None
  }
}

///|
fn json_obj_opt(m : Map[String, Json], key : String) -> Map[String, Json]? {
  match m.get(key) {
    Some(Json::Object(o)) => Some(o)
    _ => None
  }
}

///|
fn json_obj_or_empty(v : Json?) -> Map[String, Json] {
  match v {
    Some(Json::Object(o)) => o
    _ => Map([])
  }
}

///|
fn json_arr_opt(m : Map[String, Json], key : String) -> Array[Json]? {
  match m.get(key) {
    Some(Json::Array(a)) => Some(a)
    _ => None
  }
}

///|
fn j_str(s : String) -> Json {
  Json::string(s)
}

///|
fn j_bool(b : Bool) -> Json {
  Json::boolean(b)
}

///|
fn j_num(n : Double) -> Json {
  Json::number(n)
}

///|
fn j_int(n : Int) -> Json {
  Json::number(n.to_double())
}

///|
fn j_obj(m : Map[String, Json]) -> Json {
  Json::object(m)
}

///|
fn j_arr(a : Array[Json]) -> Json {
  Json::array(a)
}

///|
fn to_json_str(v : Json) -> String {
  v.stringify()
}

///|
fn ok_json(data : Map[String, Json]) -> String {
  data["ok"] = j_bool(true)
  to_json_str(j_obj(data))
}

///|
fn err_json(msg : String) -> String {
  let out : Map[String, Json] = Map([])
  out["ok"] = j_bool(false)
  out["error"] = j_str(msg)
  to_json_str(j_obj(out))
}

///|
fn err_status_json(status : Int, msg : String) -> String {
  let out : Map[String, Json] = Map([])
  out["ok"] = j_bool(false)
  out["status"] = j_int(status)
  out["error"] = j_str(msg)
  to_json_str(j_obj(out))
}

///|
fn str_arr_contains(arr : Array[String], needle : String) -> Bool {
  for item in arr {
    if item == needle {
      return true
    }
  }
  false
}

///|
fn is_exact_keys(m : Map[String, Json], expected : Array[String]) -> Bool {
  if m.length() != expected.length() {
    return false
  }
  for k in expected {
    if !m.contains(k) {
      return false
    }
  }
  true
}

///|
fn int_min(a : Int, b : Int) -> Int {
  if a < b { a } else { b }
}

///|
fn int_max(a : Int, b : Int) -> Int {
  if a > b { a } else { b }
}

///|
fn double_max(a : Double, b : Double) -> Double {
  if a > b { a } else { b }
}

///|
fn double_min(a : Double, b : Double) -> Double {
  if a < b { a } else { b }
}
