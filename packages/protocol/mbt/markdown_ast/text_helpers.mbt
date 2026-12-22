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
fn trim_js_ws_start(s : String) -> String {
  let n = s.length()
  let mut start = 0
  while start < n && is_js_ws_code(s.code_unit_at(start).to_int()) {
    start = start + 1
  }
  if start == 0 {
    s
  } else {
    s.unsafe_substring(start~, end=n)
  }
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
fn truncate_code_points(s : String, max : Int) -> String {
  let n = s.length()
  if n <= max {
    return s
  }
  let mut cp_count = 0
  let mut cut_u16 = 0
  let mut i = 0
  while i < n {
    let cu = s.code_unit_at(i).to_int()
    let step = if cu >= 0xD800 &&
      cu <= 0xDBFF &&
      i + 1 < n &&
      s.code_unit_at(i + 1).to_int() >= 0xDC00 &&
      s.code_unit_at(i + 1).to_int() <= 0xDFFF {
      2
    } else {
      1
    }
    cp_count = cp_count + 1
    if cp_count == max - 1 {
      cut_u16 = i + step
    }
    if cp_count > max {
      return s.unsafe_substring(start=0, end=cut_u16) + "…"
    }
    i = i + step
  }
  s
}

///|
fn normalize_crlf(s : String) -> String {
  let n = s.length()
  let mut first_cr = -1
  let mut i = 0
  while i < n {
    if s.code_unit_at(i).to_int() == 13 {
      first_cr = i
      break
    }
    i = i + 1
  }
  if first_cr < 0 {
    return s
  }
  let sb = StringBuilder()
  let mut emit_from = 0
  let mut pos = first_cr
  while pos < n {
    if s.code_unit_at(pos).to_int() == 13 {
      if pos > emit_from {
        sb.write_string(s.unsafe_substring(start=emit_from, end=pos))
      }
      sb.write_char('\n')
      if pos + 1 < n && s.code_unit_at(pos + 1).to_int() == 10 {
        pos = pos + 2
      } else {
        pos = pos + 1
      }
      emit_from = pos
    } else {
      pos = pos + 1
    }
  }
  if emit_from < n {
    sb.write_string(s.unsafe_substring(start=emit_from, end=n))
  }
  sb.to_string()
}

///|
fn is_ascii_digit(c : Int) -> Bool {
  c >= 48 && c <= 57
}

///|
fn is_ascii_word(c : Int) -> Bool {
  (c >= 65 && c <= 90) ||
  (c >= 97 && c <= 122) ||
  (c >= 48 && c <= 57) ||
  c == 95
}

///|
fn is_word_boundary(s : String, pos : Int) -> Bool {
  let left = pos > 0 && is_ascii_word(s.code_unit_at(pos - 1).to_int())
  let right = pos < s.length() && is_ascii_word(s.code_unit_at(pos).to_int())
  left != right
}

///|
fn to_ascii_lower(c : Int) -> Int {
  if c >= 65 && c <= 90 {
    c + 32
  } else {
    c
  }
}

///|
fn starts_with_at(s : String, pos : Int, prefix : String) -> Bool {
  let plen = prefix.length()
  if pos + plen > s.length() {
    return false
  }
  let mut i = 0
  while i < plen {
    if s.code_unit_at(pos + i).to_int() != prefix.code_unit_at(i).to_int() {
      return false
    }
    i = i + 1
  }
  true
}

///|
fn ends_with_str(s : String, suffix : String) -> Bool {
  let slen = suffix.length()
  if slen > s.length() {
    return false
  }
  starts_with_at(s, s.length() - slen, suffix)
}

///|
fn starts_with_ci_at(s : String, pos : Int, lower_ascii : String) -> Bool {
  let plen = lower_ascii.length()
  if pos + plen > s.length() {
    return false
  }
  let mut i = 0
  while i < plen {
    if to_ascii_lower(s.code_unit_at(pos + i).to_int()) !=
      lower_ascii.code_unit_at(i).to_int() {
      return false
    }
    i = i + 1
  }
  true
}

///|
fn index_of_code_unit(s : String, target : Int, from : Int) -> Int {
  let n = s.length()
  let mut i = from
  while i < n {
    if s.code_unit_at(i).to_int() == target {
      return i
    }
    i = i + 1
  }
  -1
}

///|
fn unwrap_markdown_links_mbt(text : String) -> String {
  let len = text.length()
  if index_of_code_unit(text, 0x5B, 0) < 0 {
    return text
  }
  let sb = StringBuilder()
  let mut emit_from = 0
  let mut scan = 0
  let mut close_b = -1
  let mut close_p = -1
  while scan < len {
    let hit = index_of_code_unit(text, 0x5B, scan)
    if hit < 0 {
      break
    }
    let label_start = hit + 1
    let next_b = if close_b < label_start {
      index_of_code_unit(text, 0x5D, label_start)
    } else {
      close_b
    }
    if next_b < 0 {
      break
    }
    if next_b > label_start &&
      next_b + 1 < len &&
      text.code_unit_at(next_b + 1).to_int() == 0x28 {
      let url_start = next_b + 2
      let next_p = if close_p < url_start {
        index_of_code_unit(text, 0x29, url_start)
      } else {
        close_p
      }
      if next_p < 0 {
        break
      }
      if next_p > url_start {
        if hit > emit_from {
          sb.write_string(text.unsafe_substring(start=emit_from, end=hit))
        }
        sb.write_string(text.unsafe_substring(start=label_start, end=next_b))
        emit_from = next_p + 1
        scan = next_p + 1
        close_b = next_b
        close_p = next_p
        continue
      }
      scan = label_start
      close_b = next_b
      close_p = next_p
    } else {
      scan = label_start
      close_b = next_b
    }
  }
  if emit_from == 0 {
    text
  } else {
    if emit_from < len {
      sb.write_string(text.unsafe_substring(start=emit_from, end=len))
    }
    sb.to_string()
  }
}
