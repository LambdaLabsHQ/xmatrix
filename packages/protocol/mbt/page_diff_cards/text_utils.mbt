///|
const MBT_JSON_SENTINEL_KEY : String = "\u0000$xm"

///|
fn is_js_ws_code(c : Int) -> Bool {
  (c >= 0x09 && c <= 0x0D) ||
  c == 0x20 ||
  c == 0xA0 ||
  c == 0x1680 ||
  (c >= 0x2000 && c <= 0x200A) ||
  c == 0x2028 ||
  c == 0x2029 ||
  c == 0x202F ||
  c == 0x205F ||
  c == 0x3000 ||
  c == 0xFEFF
}

///|
fn is_ascii_digit(c : Int) -> Bool {
  c >= 48 && c <= 57
}

///|
fn is_ascii_lower_hex(c : Int) -> Bool {
  (c >= 48 && c <= 57) || (c >= 97 && c <= 102)
}

///|
fn is_ascii_hex(c : Int) -> Bool {
  (c >= 48 && c <= 57) || (c >= 65 && c <= 70) || (c >= 97 && c <= 102)
}

///|
fn is_ascii_letter(c : Int) -> Bool {
  (c >= 65 && c <= 90) || (c >= 97 && c <= 122)
}

///|
fn is_ascii_alnum(c : Int) -> Bool {
  is_ascii_letter(c) || is_ascii_digit(c)
}

///|
fn is_ascii_word(c : Int) -> Bool {
  is_ascii_alnum(c) || c == 95
}

///|
fn is_high_surrogate(c : Int) -> Bool {
  c >= 0xD800 && c <= 0xDBFF
}

///|
fn is_low_surrogate(c : Int) -> Bool {
  c >= 0xDC00 && c <= 0xDFFF
}

///|
fn next_code_point(s : String, i : Int) -> (Int, Int) {
  let n = s.length()
  let cu = s.code_unit_at(i).to_int()
  if is_high_surrogate(cu) && i + 1 < n {
    let lo = s.code_unit_at(i + 1).to_int()
    if is_low_surrogate(lo) {
      let cp = 0x10000 + ((cu - 0xD800) << 10) + (lo - 0xDC00)
      return (cp, 2)
    }
  }
  (cu, 1)
}

///|
fn count_code_points(s : String) -> Int {
  let n = s.length()
  let mut i = 0
  let mut count = 0
  while i < n {
    let (_, step) = next_code_point(s, i)
    count = count + 1
    i = i + step
  }
  count
}

///|
fn is_cjk_cp(cp : Int) -> Bool {
  // Han
  (cp >= 0x4E00 && cp <= 0x9FFF) ||
  (cp >= 0x3400 && cp <= 0x4DBF) ||
  (cp >= 0x20000 && cp <= 0x2A6DF) ||
  (cp >= 0x2A700 && cp <= 0x2EBEF) ||
  (cp >= 0x30000 && cp <= 0x3134F) ||
  (cp >= 0xF900 && cp <= 0xFAFF) ||
  (cp >= 0x2F800 && cp <= 0x2FA1F) ||
  (cp >= 0x2E80 && cp <= 0x2FDF) ||
  cp == 0x3005 ||
  cp == 0x3007 ||
  (cp >= 0x3021 && cp <= 0x3029) ||
  (cp >= 0x3038 && cp <= 0x303B) ||
  // Hiragana
  (cp >= 0x3041 && cp <= 0x3096) ||
  (cp >= 0x309D && cp <= 0x309F) ||
  // Katakana
  (cp >= 0x30A1 && cp <= 0x30FA) ||
  (cp >= 0x30FD && cp <= 0x30FF) ||
  (cp >= 0x31F0 && cp <= 0x31FF) ||
  (cp >= 0xFF66 && cp <= 0xFF6F) ||
  (cp >= 0xFF71 && cp <= 0xFF9D) ||
  // Hangul
  (cp >= 0xAC00 && cp <= 0xD7A3) ||
  (cp >= 0x1100 && cp <= 0x11FF) ||
  (cp >= 0x3131 && cp <= 0x318E) ||
  (cp >= 0xA960 && cp <= 0xA97C) ||
  (cp >= 0xD7B0 && cp <= 0xD7FB)
}

///|
fn is_unicode_letter_cp(cp : Int) -> Bool {
  if cp < 128 {
    return is_ascii_letter(cp)
  }
  if is_cjk_cp(cp) {
    return true
  }
  cp == 0x00AA ||
  cp == 0x00B5 ||
  cp == 0x00BA ||
  (cp >= 0x00C0 && cp <= 0x00D6) ||
  (cp >= 0x00D8 && cp <= 0x00F6) ||
  (cp >= 0x00F8 && cp <= 0x02FF) ||
  (cp >= 0x0370 && cp <= 0x0377) ||
  (cp >= 0x037A && cp <= 0x037D) ||
  cp == 0x037F ||
  cp == 0x0386 ||
  (cp >= 0x0388 && cp <= 0x038A) ||
  cp == 0x038C ||
  (cp >= 0x038E && cp <= 0x03A1) ||
  (cp >= 0x03A3 && cp <= 0x03FF) ||
  (cp >= 0x0400 && cp <= 0x0481) ||
  (cp >= 0x048A && cp <= 0x052F) ||
  (cp >= 0x0531 && cp <= 0x0587) ||
  (cp >= 0x05D0 && cp <= 0x05EA) ||
  (cp >= 0x0620 && cp <= 0x064A) ||
  (cp >= 0x066E && cp <= 0x06D3) ||
  (cp >= 0x0904 && cp <= 0x0939) ||
  (cp >= 0x0E01 && cp <= 0x0E30) ||
  (cp >= 0x0E32 && cp <= 0x0E33) ||
  (cp >= 0x0E40 && cp <= 0x0E46) ||
  (cp >= 0x1E00 && cp <= 0x1FFF) ||
  (cp >= 0xFF21 && cp <= 0xFF3A) ||
  (cp >= 0xFF41 && cp <= 0xFF5A)
}

///|
fn is_unicode_number_cp(cp : Int) -> Bool {
  if cp < 128 {
    return is_ascii_digit(cp)
  }
  cp == 0x00B2 ||
  cp == 0x00B3 ||
  cp == 0x00B9 ||
  (cp >= 0x00BC && cp <= 0x00BE) ||
  (cp >= 0x0660 && cp <= 0x0669) ||
  (cp >= 0x06F0 && cp <= 0x06F9) ||
  (cp >= 0x0966 && cp <= 0x096F) ||
  (cp >= 0x2150 && cp <= 0x2189) ||
  (cp >= 0xFF10 && cp <= 0xFF19)
}

///|
fn is_unicode_mark_cp(cp : Int) -> Bool {
  (cp >= 0x0300 && cp <= 0x036F) ||
  (cp >= 0x0483 && cp <= 0x0489) ||
  (cp >= 0x0591 && cp <= 0x05BD) ||
  (cp >= 0x064B && cp <= 0x065F) ||
  (cp >= 0x1AB0 && cp <= 0x1AFF) ||
  (cp >= 0x1DC0 && cp <= 0x1DFF) ||
  (cp >= 0x20D0 && cp <= 0x20FF) ||
  (cp >= 0xFE20 && cp <= 0xFE2F)
}

///|
fn to_lower_ascii_latin1_cp(cp : Int) -> Int {
  if cp >= 65 && cp <= 90 {
    cp + 32
  } else if (cp >= 0x00C0 && cp <= 0x00D6) || (cp >= 0x00D8 && cp <= 0x00DE) {
    cp + 32
  } else {
    cp
  }
}

///|
fn to_lower_str(s : String) -> String {
  let n = s.length()
  let mut changed = false
  let mut i = 0
  while i < n {
    let c = s.code_unit_at(i).to_int()
    if to_lower_ascii_latin1_cp(c) != c {
      changed = true
      break
    }
    i = i + 1
  }
  if !changed {
    return s
  }
  let sb = StringBuilder()
  let mut j = 0
  while j < n {
    let c = s.code_unit_at(j).to_int()
    let lc = to_lower_ascii_latin1_cp(c)
    if lc != c {
      sb.write_char(lc.unsafe_to_char())
    } else {
      sb.write_string(s.unsafe_substring(start=j, end=j + 1))
    }
    j = j + 1
  }
  sb.to_string()
}

///|
fn trim_js_ws_end(s : String) -> String {
  let n = s.length()
  let mut end = n
  while end > 0 && is_js_ws_code(s.code_unit_at(end - 1).to_int()) {
    end = end - 1
  }
  if end == n {
    s
  } else {
    s.unsafe_substring(start=0, end~)
  }
}

///|
fn trim_js_ws(s : String) -> String {
  let n = s.length()
  let mut start = 0
  while start < n && is_js_ws_code(s.code_unit_at(start).to_int()) {
    start = start + 1
  }
  let mut end = n
  while end > start && is_js_ws_code(s.code_unit_at(end - 1).to_int()) {
    end = end - 1
  }
  if start == 0 && end == n {
    s
  } else {
    s.unsafe_substring(start~, end~)
  }
}

///|
fn is_blank(s : String) -> Bool {
  let n = s.length()
  let mut i = 0
  while i < n {
    if !is_js_ws_code(s.code_unit_at(i).to_int()) {
      return false
    }
    i = i + 1
  }
  true
}

///|
fn trim_end_char_set(s : String, chars : String) -> String {
  let mut end = s.length()
  let clen = chars.length()
  while end > 0 {
    let cu = s.code_unit_at(end - 1)
    let mut found = false
    for j = 0; j < clen; j = j + 1 {
      if chars.code_unit_at(j) == cu {
        found = true
        break
      }
    }
    if !found {
      break
    }
    end = end - 1
  }
  if end == s.length() {
    s
  } else {
    s.unsafe_substring(start=0, end~)
  }
}

///|
fn trim_bounded_str(s : String, max_len : Int) -> String? {
  let trimmed = trim_js_ws(s)
  if trimmed.length() == 0 {
    None
  } else if trimmed.length() > max_len {
    Some(trimmed.unsafe_substring(start=0, end=max_len))
  } else {
    Some(trimmed)
  }
}

///|
fn collapse_ws_and_trim(s : String) -> String {
  let n = s.length()
  let sb = StringBuilder()
  let mut i = 0
  let mut pending_space = false
  let mut wrote_any = false
  while i < n {
    let c = s.code_unit_at(i).to_int()
    if is_js_ws_code(c) {
      if wrote_any {
        pending_space = true
      }
      i = i + 1
    } else {
      if pending_space {
        sb.write_char(' ')
        pending_space = false
      }
      let start = i
      i = i + 1
      while i < n && !is_js_ws_code(s.code_unit_at(i).to_int()) {
        i = i + 1
      }
      sb.write_string(s.unsafe_substring(start~, end=i))
      wrote_any = true
    }
  }
  sb.to_string()
}

///|
fn starts_with_at(s : String, prefix : String, at : Int) -> Bool {
  let plen = prefix.length()
  if at < 0 || at + plen > s.length() {
    return false
  }
  for i = 0; i < plen; i = i + 1 {
    if s.code_unit_at(at + i) != prefix.code_unit_at(i) {
      return false
    }
  }
  true
}

///|
fn ends_with_str(s : String, suffix : String) -> Bool {
  let slen = suffix.length()
  let n = s.length()
  if slen > n {
    return false
  }
  starts_with_at(s, suffix, n - slen)
}

///|
fn index_of_str(haystack : String, needle : String, from : Int) -> Int {
  let hlen = haystack.length()
  let nlen = needle.length()
  if nlen == 0 {
    return if from < 0 { 0 } else if from > hlen { hlen } else { from }
  }
  let start = if from < 0 { 0 } else { from }
  if start + nlen > hlen {
    return -1
  }
  let first = needle.code_unit_at(0)
  let limit = hlen - nlen
  for i = start; i <= limit; i = i + 1 {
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
fn index_of_code_unit(s : String, target : Int, from : Int) -> Int {
  let n = s.length()
  let start = if from < 0 { 0 } else { from }
  for i = start; i < n; i = i + 1 {
    if s.code_unit_at(i).to_int() == target {
      return i
    }
  }
  -1
}

///|
fn split_lines_lf(s : String) -> Array[String] {
  let out : Array[String] = []
  let n = s.length()
  let mut start = 0
  for i = 0; i < n; i = i + 1 {
    if s.code_unit_at(i).to_int() == 10 {
      out.push(s.unsafe_substring(start~, end=i))
      start = i + 1
    }
  }
  out.push(s.unsafe_substring(start~, end=n))
  out
}

///|
fn split_lines_crlf(s : String) -> Array[String] {
  let out : Array[String] = []
  let n = s.length()
  let mut start = 0
  let mut i = 0
  while i < n {
    let c = s.code_unit_at(i).to_int()
    if c == 10 {
      let end = if i > start && s.code_unit_at(i - 1).to_int() == 13 {
        i - 1
      } else {
        i
      }
      out.push(s.unsafe_substring(start~, end~))
      start = i + 1
    }
    i = i + 1
  }
  out.push(s.unsafe_substring(start~, end=n))
  out
}

///|
fn split_lines_keep_lf(text : String) -> Array[String] {
  let out : Array[String] = []
  let n = text.length()
  if n == 0 {
    return out
  }
  let mut start = 0
  for i = 0; i < n; i = i + 1 {
    if text.code_unit_at(i).to_int() == 10 {
      out.push(text.unsafe_substring(start~, end=i + 1))
      start = i + 1
    }
  }
  if start < n {
    out.push(text.unsafe_substring(start~, end=n))
  }
  out
}

///|
fn strip_html_tags(html : String) -> String {
  let n = html.length()
  let first = index_of_code_unit(html, 60, 0)
  if first < 0 {
    return html
  }
  let sb = StringBuilder()
  let mut index = 0
  while index < n {
    let open = index_of_code_unit(html, 60, index)
    if open < 0 {
      break
    }
    let end = if starts_with_at(html, "<!--", open) {
      let comment_end = index_of_str(html, "-->", open + 4)
      if comment_end >= 0 {
        comment_end + 3
      } else {
        let gt = index_of_code_unit(html, 62, open + 1)
        if gt >= 0 { gt + 1 } else { 0 }
      }
    } else {
      let gt = index_of_code_unit(html, 62, open + 1)
      if gt >= 0 { gt + 1 } else { 0 }
    }
    if end == 0 {
      break
    }
    if open > index {
      sb.write_string(html.unsafe_substring(start=index, end=open))
    }
    index = end
  }
  if index < n {
    sb.write_string(html.unsafe_substring(start=index, end=n))
  }
  sb.to_string()
}

///|
fn strip_html_tags_outside_inline_code(text : String) -> String {
  if index_of_code_unit(text, 96, 0) < 0 {
    return strip_html_tags(text)
  }
  let n = text.length()
  let sb = StringBuilder()
  let mut i = 0
  let mut plain_start = 0
  while i < n {
    if text.code_unit_at(i).to_int() != 96 {
      i = i + 1
      continue
    }
    let mut tick_end = i
    while tick_end < n && text.code_unit_at(tick_end).to_int() == 96 {
      tick_end = tick_end + 1
    }
    let ticks = text.unsafe_substring(start=i, end=tick_end)
    let close = index_of_str(text, ticks, tick_end)
    if close < 0 {
      i = tick_end
      continue
    }
    if i > plain_start {
      sb.write_string(
        strip_html_tags(text.unsafe_substring(start=plain_start, end=i)),
      )
    }
    sb.write_string(text.unsafe_substring(start=tick_end, end=close))
    i = close + ticks.length()
    plain_start = i
  }
  if plain_start < n {
    sb.write_string(
      strip_html_tags(text.unsafe_substring(start=plain_start, end=n)),
    )
  }
  sb.to_string()
}

///|
fn is_sentinel_undefined(v : Json) -> Bool {
  match v {
    Object(m) =>
      match m.get(MBT_JSON_SENTINEL_KEY) {
        Some(String("u")) => true
        _ => false
      }
    _ => false
  }
}

///|
fn parse_sentinel_envelope(raw_json : String) -> Json? {
  if raw_json.length() == 0 {
    return None
  }
  let parsed = @json.parse(raw_json) catch { _ => return None }
  match parsed {
    Object(m) => m.get("v")
    _ => None
  }
}

///|
fn json_plain_obj(v : Json) -> Map[String, Json]? {
  match v {
    Object(m) =>
      if m.contains(MBT_JSON_SENTINEL_KEY) {
        None
      } else {
        Some(m)
      }
    _ => None
  }
}

///|
fn parse_non_neg_safe_int_str(s : String) -> Int? {
  let n = s.length()
  if n == 0 || n > 9 {
    return None
  }
  let mut acc = 0
  for i = 0; i < n; i = i + 1 {
    let c = s.code_unit_at(i).to_int()
    if !is_ascii_digit(c) {
      return None
    }
    acc = acc * 10 + (c - 48)
  }
  Some(acc)
}

///|
fn min_int(a : Int, b : Int) -> Int {
  if a < b { a } else { b }
}

///|
fn max_int(a : Int, b : Int) -> Int {
  if a > b { a } else { b }
}

///|
fn abs_int(a : Int) -> Int {
  if a < 0 { -a } else { a }
}
