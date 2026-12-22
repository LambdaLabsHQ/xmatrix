///|
fn hex_digit_val(c : Int) -> Int {
  if c >= 0x30 && c <= 0x39 {
    c - 0x30
  } else if c >= 0x41 && c <= 0x46 {
    c - 0x41 + 10
  } else if c >= 0x61 && c <= 0x66 {
    c - 0x61 + 10
  } else {
    -1
  }
}

///|
fn write_codepoint_utf16(buf : StringBuilder, code : Int) -> Unit {
  if code >= 0xD800 && code <= 0xDFFF {
    buf.write_char('\uFFFD')
  } else if code >= 0 && code <= 0x10FFFF {
    buf.write_char(code.unsafe_to_char())
  }
}

///|
fn decode_entities(text : String) -> String {
  if index_of_char_from(text, 0x26, 0) < 0 {
    return text
  }
  let len = text.length()
  let buf = StringBuilder()
  let mut cursor = 0
  let mut i = 0
  while i < len {
    if code_at(text, i) != 0x26 {
      i = i + 1
      continue
    }
    if i + 2 >= len {
      break
    }
    let c1 = code_at(text, i + 1)
    if c1 == 0x23 {
      let c2 = code_at(text, i + 2)
      if (c2 == 0x78 || c2 == 0x58) && i + 3 < len {
        let mut p = i + 3
        let mut acc = 0
        let mut digits = 0
        while p < len {
          let hv = hex_digit_val(code_at(text, p))
          if hv < 0 {
            break
          }
          acc = if acc > 0x110000 { 0x110001 } else { acc * 16 + hv }
          digits = digits + 1
          p = p + 1
        }
        if digits > 0 && p < len && code_at(text, p) == 0x3B {
          if i > cursor {
            buf.write_string(substr(text, cursor, i))
          }
          if acc <= 0x10FFFF {
            write_codepoint_utf16(buf, acc)
          } else {
            buf.write_string(substr(text, i, p + 1))
          }
          cursor = p + 1
          i = cursor
          continue
        }
      } else {
        let mut p = i + 2
        let mut acc = 0
        let mut digits = 0
        while p < len {
          let dc = code_at(text, p)
          if dc < 0x30 || dc > 0x39 {
            break
          }
          acc = if acc > 0x110000 { 0x110001 } else { acc * 10 + (dc - 0x30) }
          digits = digits + 1
          p = p + 1
        }
        if digits > 0 && p < len && code_at(text, p) == 0x3B {
          if i > cursor {
            buf.write_string(substr(text, cursor, i))
          }
          if acc <= 0x10FFFF {
            write_codepoint_utf16(buf, acc)
          } else {
            buf.write_string(substr(text, i, p + 1))
          }
          cursor = p + 1
          i = cursor
          continue
        }
      }
    } else {
      let mut matched_len = 0
      let mut repl = ""
      if starts_with_ci_at(text, "nbsp;", i + 1) {
        matched_len = 6
        repl = " "
      } else if starts_with_ci_at(text, "amp;", i + 1) {
        matched_len = 5
        repl = "&"
      } else if starts_with_ci_at(text, "lt;", i + 1) {
        matched_len = 4
        repl = "<"
      } else if starts_with_ci_at(text, "gt;", i + 1) {
        matched_len = 4
        repl = ">"
      } else if starts_with_ci_at(text, "quot;", i + 1) {
        matched_len = 6
        repl = "\""
      } else if starts_with_ci_at(text, "apos;", i + 1) {
        matched_len = 6
        repl = "'"
      }
      if matched_len > 0 {
        if i > cursor {
          buf.write_string(substr(text, cursor, i))
        }
        buf.write_string(repl)
        cursor = i + matched_len
        i = cursor
        continue
      }
    }
    i = i + 1
  }
  if cursor == 0 {
    text
  } else {
    if cursor < len {
      buf.write_string(slice_from(text, cursor))
    }
    buf.to_string()
  }
}

///|
fn is_tag_name_boundary_at(s : String, idx : Int) -> Bool {
  if idx < 0 || idx >= s.length() {
    return false
  }
  let c = code_at(s, idx)
  c == 0x3E ||
  c == 0x2F ||
  c == 0x20 ||
  c == 0x09 ||
  c == 0x0A ||
  c == 0x0D ||
  c == 0x0C
}

///|
fn find_closing_tag(
  lower : String,
  tag_name : String,
  from : Int,
) -> (Int, Int)? {
  let close_needle = "</" + tag_name
  let mut search_from = from
  let len = lower.length()
  while search_from < len {
    let hit = index_of_from(lower, close_needle, search_from)
    if hit < 0 {
      return None
    }
    let after_close = hit + close_needle.length()
    if is_tag_name_boundary_at(lower, after_close) {
      let gt = index_of_char_from(lower, 0x3E, after_close)
      if gt >= 0 {
        return Some((hit, gt))
      }
    }
    search_from = after_close
  }
  None
}

///|
fn strip_dangerous_pass(html : String) -> String {
  let lower = to_lower_str(html)
  if !contains_str(lower, "<head") &&
    !contains_str(lower, "<script") &&
    !contains_str(lower, "<style") {
    return html
  }
  let tags = ["head", "script", "style"]
  let buf = StringBuilder()
  let mut copy_from = 0
  let mut search_from = 0
  let len = html.length()
  while search_from < len {
    let lt = index_of_char_from(lower, 0x3C, search_from)
    if lt < 0 {
      buf.write_string(slice_from(html, copy_from))
      copy_from = len
      break
    }
    let mut matched_tag = ""
    for tag in tags {
      if starts_with_at(lower, tag, lt + 1) &&
        is_tag_name_boundary_at(lower, lt + 1 + tag.length()) {
        matched_tag = tag
        break
      }
    }
    if matched_tag.length() == 0 {
      search_from = lt + 1
      continue
    }
    if lt > copy_from {
      buf.write_string(substr(html, copy_from, lt))
    }
    let open_end = index_of_char_from(
      lower,
      0x3E,
      lt + 1 + matched_tag.length(),
    )
    if open_end < 0 {
      copy_from = len
      break
    }
    match find_closing_tag(lower, matched_tag, open_end + 1) {
      Some((_, close_end)) => {
        copy_from = close_end + 1
        search_from = copy_from
      }
      None => {
        copy_from = len
        break
      }
    }
  }
  if copy_from < len {
    buf.write_string(slice_from(html, copy_from))
  }
  buf.to_string()
}

///|
fn strip_dangerous(html : String) -> String {
  let mut current = html
  for pass = 0; pass < 16; pass = pass + 1 {
    ignore(pass)
    let next = strip_dangerous_pass(current)
    if next == current {
      return current
    }
    current = next
  }
  current
}

///|
fn strip_html_tags(text : String) -> String {
  if index_of_char_from(text, 0x3C, 0) < 0 {
    return text
  }
  let buf = StringBuilder()
  let mut cursor = 0
  let len = text.length()
  while cursor < len {
    let lt = index_of_char_from(text, 0x3C, cursor)
    if lt < 0 {
      buf.write_string(slice_from(text, cursor))
      break
    }
    buf.write_string(substr(text, cursor, lt))
    let gt = index_of_char_from(text, 0x3E, lt + 1)
    if gt < 0 {
      break
    }
    cursor = gt + 1
  }
  buf.to_string()
}

///|
fn extract_xml_tag_contents(xml : String, tag_name : String) -> Array[String] {
  let lower = to_lower_str(xml)
  let lower_tag = to_lower_str(tag_name)
  let open_needle = "<" + lower_tag
  let results : Array[String] = []
  let mut cursor = 0
  let len = xml.length()
  while cursor < len {
    let open_start = index_of_from(lower, open_needle, cursor)
    if open_start < 0 {
      break
    }
    let after_name = open_start + open_needle.length()
    if !is_tag_name_boundary_at(lower, after_name) {
      cursor = after_name
      continue
    }
    let open_end = index_of_char_from(lower, 0x3E, after_name)
    if open_end < 0 {
      break
    }
    if code_at(xml, open_end - 1) == 0x2F {
      cursor = open_end + 1
      continue
    }
    match find_closing_tag(lower, lower_tag, open_end + 1) {
      Some((close_start, close_end)) => {
        results.push(substr(xml, open_end + 1, close_start))
        cursor = close_end + 1
      }
      None => break
    }
  }
  results
}

///|
fn strip_cdata(text : String) -> String {
  if !contains_str(text, "<![CDATA[") {
    return text
  }
  let buf = StringBuilder()
  let mut cursor = 0
  let len = text.length()
  while cursor < len {
    let start = index_of_from(text, "<![CDATA[", cursor)
    if start < 0 {
      buf.write_string(slice_from(text, cursor))
      break
    }
    let end = index_of_from(text, "]]>", start + 9)
    if end < 0 {
      buf.write_string(slice_from(text, cursor))
      break
    }
    buf.write_string(substr(text, cursor, start))
    buf.write_string(substr(text, start + 9, end))
    cursor = end + 3
  }
  buf.to_string()
}

///|
fn extract_attr(tag : String, name : String) -> String {
  let lower_name = to_lower_str(name)
  let nlen = lower_name.length()
  let tlen = tag.length()
  if nlen == 0 || tlen < nlen + 2 {
    return ""
  }
  let mut i = 0
  while i + nlen < tlen {
    if (i == 0 || !is_ascii_word(code_at(tag, i - 1))) &&
      starts_with_ci_at(tag, lower_name, i) {
      let mut p = i + nlen
      while p < tlen && is_js_ws(code_at(tag, p)) {
        p = p + 1
      }
      if p < tlen && code_at(tag, p) == 0x3D {
        p = p + 1
        while p < tlen && is_js_ws(code_at(tag, p)) {
          p = p + 1
        }
        if p < tlen {
          let q = code_at(tag, p)
          if q == 0x22 || q == 0x27 {
            let close_q = index_of_char_from(tag, q, p + 1)
            if close_q >= 0 {
              return decode_entities(substr(tag, p + 1, close_q))
            }
          } else {
            let val_start = p
            while p < tlen &&
                  !is_js_ws(code_at(tag, p)) &&
                  code_at(tag, p) != 0x3E {
              p = p + 1
            }
            if p > val_start {
              return decode_entities(substr(tag, val_start, p))
            }
          }
        }
      }
    }
    i = i + 1
  }
  ""
}

///|
fn has_word_ci(s : String, lower_word : String) -> Bool {
  let wlen = lower_word.length()
  let slen = s.length()
  if wlen == 0 || slen < wlen {
    return false
  }
  for i = 0; i <= slen - wlen; i = i + 1 {
    if (i == 0 || !is_ascii_word(code_at(s, i - 1))) &&
      starts_with_ci_at(s, lower_word, i) &&
      (i + wlen == slen || !is_ascii_word(code_at(s, i + wlen))) {
      return true
    }
  }
  false
}

///|
fn attr_equals_ci_optional_quotes(
  attrs : String,
  lower_name : String,
  lower_val : String,
) -> Bool {
  let nlen = lower_name.length()
  let alen = attrs.length()
  let mut i = 0
  while i + nlen < alen {
    if (i == 0 || !is_ascii_word(code_at(attrs, i - 1))) &&
      starts_with_ci_at(attrs, lower_name, i) {
      let mut p = i + nlen
      while p < alen && is_js_ws(code_at(attrs, p)) {
        p = p + 1
      }
      if p < alen && code_at(attrs, p) == 0x3D {
        p = p + 1
        while p < alen && is_js_ws(code_at(attrs, p)) {
          p = p + 1
        }
        if p < alen && (code_at(attrs, p) == 0x22 || code_at(attrs, p) == 0x27) {
          p = p + 1
        }
        if starts_with_ci_at(attrs, lower_val, p) {
          return true
        }
      }
    }
    i = i + 1
  }
  false
}

///|
fn replace_single_tag_ci(
  src : String,
  lower_tag : String,
  on_tag : (String, String) -> String,
) -> String {
  let needle = "<" + lower_tag
  let nlen = needle.length()
  let lower = to_lower_str(src)
  let first = index_of_from(lower, needle, 0)
  if first < 0 {
    return src
  }
  let len = src.length()
  let buf = StringBuilder()
  let mut cursor = 0
  let mut hit = first
  while hit >= 0 {
    let after_name = hit + nlen
    if after_name < len && !is_ascii_word(code_at(lower, after_name)) {
      let gt = index_of_char_from(src, 0x3E, after_name)
      if gt < 0 {
        break
      }
      if hit > cursor {
        buf.write_string(substr(src, cursor, hit))
      }
      let full = substr(src, hit, gt + 1)
      let attrs = substr(src, after_name, gt)
      buf.write_string(on_tag(full, attrs))
      cursor = gt + 1
      hit = index_of_from(lower, needle, cursor)
    } else {
      hit = index_of_from(lower, needle, after_name)
    }
  }
  if cursor == 0 {
    src
  } else {
    if cursor < len {
      buf.write_string(slice_from(src, cursor))
    }
    buf.to_string()
  }
}

///|
fn replace_paired_tag_ci(
  src : String,
  lower_tag : String,
  on_pair : (String, String, String) -> String,
) -> String {
  let open_needle = "<" + lower_tag
  let close_needle = "</" + lower_tag + ">"
  let olen = open_needle.length()
  let clen = close_needle.length()
  let lower = to_lower_str(src)
  let first = index_of_from(lower, open_needle, 0)
  if first < 0 {
    return src
  }
  let len = src.length()
  let buf = StringBuilder()
  let mut cursor = 0
  let mut hit = first
  while hit >= 0 {
    let after_name = hit + olen
    if after_name < len && !is_ascii_word(code_at(lower, after_name)) {
      let gt = index_of_char_from(src, 0x3E, after_name)
      if gt < 0 {
        break
      }
      let close_pos = index_of_from(lower, close_needle, gt + 1)
      if close_pos < 0 {
        break
      }
      if hit > cursor {
        buf.write_string(substr(src, cursor, hit))
      }
      let open_tag = substr(src, hit, gt + 1)
      let attrs = substr(src, after_name, gt)
      let inner = substr(src, gt + 1, close_pos)
      buf.write_string(on_pair(open_tag, attrs, inner))
      cursor = close_pos + clen
      hit = index_of_from(lower, open_needle, cursor)
    } else {
      hit = index_of_from(lower, open_needle, after_name)
    }
  }
  if cursor == 0 {
    src
  } else {
    if cursor < len {
      buf.write_string(slice_from(src, cursor))
    }
    buf.to_string()
  }
}

///|
fn collect_paired_tags_ci(src : String, lower_tag : String) -> Array[String] {
  let open_needle = "<" + lower_tag
  let close_needle = "</" + lower_tag + ">"
  let olen = open_needle.length()
  let clen = close_needle.length()
  let lower = to_lower_str(src)
  let out : Array[String] = []
  let len = src.length()
  let mut hit = index_of_from(lower, open_needle, 0)
  while hit >= 0 {
    let after_name = hit + olen
    if after_name < len && !is_ascii_word(code_at(lower, after_name)) {
      let gt = index_of_char_from(src, 0x3E, after_name)
      if gt < 0 {
        break
      }
      let close_pos = index_of_from(lower, close_needle, gt + 1)
      if close_pos < 0 {
        break
      }
      out.push(substr(src, hit, close_pos + clen))
      hit = index_of_from(lower, open_needle, close_pos + clen)
    } else {
      hit = index_of_from(lower, open_needle, after_name)
    }
  }
  out
}

///|
fn collect_paired_tag_inners_ci(
  src : String,
  lower_tag : String,
) -> Array[String] {
  let open_needle = "<" + lower_tag
  let close_needle = "</" + lower_tag + ">"
  let olen = open_needle.length()
  let clen = close_needle.length()
  let lower = to_lower_str(src)
  let out : Array[String] = []
  let len = src.length()
  let mut hit = index_of_from(lower, open_needle, 0)
  while hit >= 0 {
    let after_name = hit + olen
    if after_name < len && !is_ascii_word(code_at(lower, after_name)) {
      let gt = index_of_char_from(src, 0x3E, after_name)
      if gt < 0 {
        break
      }
      let close_pos = index_of_from(lower, close_needle, gt + 1)
      if close_pos < 0 {
        break
      }
      out.push(substr(src, gt + 1, close_pos))
      hit = index_of_from(lower, open_needle, close_pos + clen)
    } else {
      hit = index_of_from(lower, open_needle, after_name)
    }
  }
  out
}

///|
fn replace_br_or_hr_ci(
  src : String,
  lower_tag : String,
  replacement : String,
) -> String {
  let needle = "<" + lower_tag
  let nlen = needle.length()
  let lower = to_lower_str(src)
  let first = index_of_from(lower, needle, 0)
  if first < 0 {
    return src
  }
  let len = src.length()
  let buf = StringBuilder()
  let mut cursor = 0
  let mut hit = first
  while hit >= 0 {
    let mut p = hit + nlen
    while p < len && is_js_ws(code_at(src, p)) {
      p = p + 1
    }
    if p < len && code_at(src, p) == 0x2F {
      p = p + 1
    }
    if p < len && code_at(src, p) == 0x3E {
      if hit > cursor {
        buf.write_string(substr(src, cursor, hit))
      }
      buf.write_string(replacement)
      cursor = p + 1
      hit = index_of_from(lower, needle, cursor)
    } else {
      hit = index_of_from(lower, needle, hit + nlen)
    }
  }
  if cursor == 0 {
    src
  } else {
    if cursor < len {
      buf.write_string(slice_from(src, cursor))
    }
    buf.to_string()
  }
}

///|
fn is_panel_attrs(attrs : String) -> Bool {
  let lower = to_lower_str(attrs)
  if contains_str(lower, "ac:name=\"info\"") ||
    contains_str(lower, "ac:name='info'") {
    return true
  }
  let mut pos = 0
  while pos < lower.length() {
    let hit = index_of_from(lower, "class=", pos)
    if hit < 0 {
      break
    }
    let q_pos = hit + 6
    if q_pos < lower.length() {
      let q = code_at(lower, q_pos)
      if q == 0x22 || q == 0x27 {
        let end_q = index_of_char_from(lower, q, q_pos + 1)
        if end_q >= 0 {
          if contains_str(substr(lower, q_pos + 1, end_q), "panel") {
            return true
          }
          pos = end_q + 1
          continue
        }
      }
    }
    pos = hit + 6
  }
  false
}

///|
fn replace_panels(src : String) -> String {
  let lower = to_lower_str(src)
  if !contains_str(lower, "panel") && !contains_str(lower, "ac:structured-macro") {
    return src
  }
  let len = src.length()
  let buf = StringBuilder()
  let mut cursor = 0
  let mut i = 0
  while i < len {
    let lt = index_of_char_from(lower, 0x3C, i)
    if lt < 0 {
      break
    }
    let mut tag_len = 0
    if starts_with_at(lower, "ac:structured-macro", lt + 1) &&
      lt + 20 < len &&
      !is_ascii_word(code_at(lower, lt + 20)) {
      tag_len = 19
    } else if starts_with_at(lower, "div", lt + 1) &&
      lt + 4 < len &&
      !is_ascii_word(code_at(lower, lt + 4)) {
      tag_len = 3
    }
    if tag_len == 0 {
      i = lt + 1
      continue
    }
    let gt = index_of_char_from(src, 0x3E, lt + 1 + tag_len)
    if gt < 0 {
      break
    }
    let attrs = substr(src, lt + 1 + tag_len, gt)
    if !is_panel_attrs(attrs) {
      i = lt + 1 + tag_len
      continue
    }
    let close_div = index_of_from(lower, "</div>", gt + 1)
    let close_ac = index_of_from(lower, "</ac:structured-macro>", gt + 1)
    let (close_pos, close_len) = if close_div >= 0 &&
      (close_ac < 0 || close_div < close_ac) {
      (close_div, 6)
    } else if close_ac >= 0 {
      (close_ac, 22)
    } else {
      (-1, 0)
    }
    if close_pos < 0 {
      break
    }
    if lt > cursor {
      buf.write_string(substr(src, cursor, lt))
    }
    let inner = substr(src, gt + 1, close_pos)
    let formatted = replace_all_str(
      trim_js(inline_html_to_md(inner)),
      "\n",
      "\n> ",
    )
    buf.write_string("\n\n> " + formatted + "\n\n")
    cursor = close_pos + close_len
    i = cursor
  }
  if cursor == 0 {
    src
  } else {
    if cursor < len {
      buf.write_string(slice_from(src, cursor))
    }
    buf.to_string()
  }
}

///|
fn replace_headings_html(src : String) -> String {
  let lower = to_lower_str(src)
  if index_of_from(lower, "<h", 0) < 0 {
    return src
  }
  let no_close : FixedArray[Bool] = FixedArray::make(7, false)
  let len = src.length()
  let buf = StringBuilder()
  let mut cursor = 0
  let mut hit = index_of_from(lower, "<h", 0)
  while hit >= 0 {
    if hit + 3 < len {
      let d = code_at(lower, hit + 2)
      if d >= 0x31 && d <= 0x36 && !is_ascii_word(code_at(lower, hit + 3)) {
        let level = d - 0x30
        if !no_close[level] {
          let gt = index_of_char_from(src, 0x3E, hit + 3)
          if gt < 0 {
            break
          }
          let close_tag = "</h\{level}>"
          let close_pos = index_of_from(lower, close_tag, gt + 1)
          if close_pos < 0 {
            no_close[level] = true
            hit = index_of_from(lower, "<h", hit + 3)
            continue
          }
          if hit > cursor {
            buf.write_string(substr(src, cursor, hit))
          }
          let inner = substr(src, gt + 1, close_pos)
          let text = trim_js(inline_html_to_md(inner))
          buf.write_string("\n\n" + repeat_str("#", level) + " " + text + "\n\n")
          cursor = close_pos + 5
          hit = index_of_from(lower, "<h", cursor)
          continue
        }
      }
    }
    hit = index_of_from(lower, "<h", hit + 2)
  }
  if cursor == 0 {
    src
  } else {
    if cursor < len {
      buf.write_string(slice_from(src, cursor))
    }
    buf.to_string()
  }
}

///|
fn replace_dual_inline_tag_ci(
  src : String,
  tag_a : String,
  tag_b : String,
  wrap : String,
) -> String {
  let lower = to_lower_str(src)
  if !contains_str(lower, "<" + tag_a) && !contains_str(lower, "<" + tag_b) {
    return src
  }
  let mut no_close_a = false
  let mut no_close_b = false
  let len = src.length()
  let buf = StringBuilder()
  let mut cursor = 0
  let mut i = 0
  while i < len {
    let lt = index_of_char_from(lower, 0x3C, i)
    if lt < 0 {
      break
    }
    let mut matched = ""
    if !no_close_a &&
      starts_with_at(lower, tag_a, lt + 1) &&
      lt + 1 + tag_a.length() < len &&
      !is_ascii_word(code_at(lower, lt + 1 + tag_a.length())) {
      matched = tag_a
    } else if !no_close_b &&
      starts_with_at(lower, tag_b, lt + 1) &&
      lt + 1 + tag_b.length() < len &&
      !is_ascii_word(code_at(lower, lt + 1 + tag_b.length())) {
      matched = tag_b
    }
    if matched.length() == 0 {
      i = lt + 1
      continue
    }
    let gt = index_of_char_from(src, 0x3E, lt + 1 + matched.length())
    if gt < 0 {
      break
    }
    let close_needle = "</" + matched + ">"
    let close_pos = index_of_from(lower, close_needle, gt + 1)
    if close_pos < 0 {
      if matched == tag_a {
        no_close_a = true
      } else {
        no_close_b = true
      }
      i = lt + 1 + matched.length()
      continue
    }
    if lt > cursor {
      buf.write_string(substr(src, cursor, lt))
    }
    let inner = substr(src, gt + 1, close_pos)
    buf.write_string(wrap + trim_js(inline_html_to_md(inner)) + wrap)
    cursor = close_pos + close_needle.length()
    i = cursor
  }
  if cursor == 0 {
    src
  } else {
    if cursor < len {
      buf.write_string(slice_from(src, cursor))
    }
    buf.to_string()
  }
}

///|
fn inline_html_to_md(html : String) -> String {
  if index_of_char_from(html, 0x3C, 0) < 0 ||
    index_of_char_from(html, 0x3E, 0) < 0 {
    return html
  }
  let mut src = html
  src = replace_paired_tag_ci(src, "code", fn(_open, _attrs, inner) {
    "`" + decode_entities(strip_html_tags(inner)) + "`"
  })
  src = replace_dual_inline_tag_ci(src, "strong", "b", "**")
  src = replace_dual_inline_tag_ci(src, "em", "i", "*")
  src = replace_paired_tag_ci(src, "a", fn(open_tag, _attrs, inner) {
    let href = extract_attr(open_tag, "href")
    let raw_label = trim_js(inline_html_to_md(inner))
    let label = if raw_label.length() > 0 { raw_label } else { href }
    if href.length() > 0 {
      "[\{label}](\{href})"
    } else {
      label
    }
  })
  src = replace_single_tag_ci(src, "img", fn(full_tag, _attrs) {
    let src_attr = extract_attr(full_tag, "src")
    let raw_alt = extract_attr(full_tag, "alt")
    let alt = if raw_alt.length() > 0 { raw_alt } else { "image" }
    if src_attr.length() > 0 {
      "![\{alt}](\{src_attr})"
    } else {
      ""
    }
  })
  src
}

///|
priv struct ListTagTok {
  kind : String
  is_close : Bool
  valid : Bool
  start : Int
  inner_start : Int
  end : Int
}

///|
fn list_to_markdown(inner : String, ordered : Bool, depth : Int) -> String {
  let items : Array[String] = []
  let pad = repeat_str("  ", depth)
  let li_bodies = collect_paired_tag_inners_ci(inner, "li")
  let mut index = 1
  for body in li_bodies {
    let marker = if ordered { "\{index}." } else { "-" }
    let text = trim_js(strip_html_tags(inline_html_to_md(body)))
    let lines = split_char(text, 0x0A)
    let first = if lines.length() > 0 { lines[0] } else { "" }
    items.push("\{pad}\{marker} \{first}")
    for k = 1; k < lines.length(); k = k + 1 {
      let trimmed = trim_js(lines[k])
      if trimmed.length() > 0 {
        items.push("\{pad}  \{trimmed}")
      }
    }
    index = index + 1
  }
  join_strs(items, "\n")
}

///|
fn replace_innermost_lists_pass(src : String) -> (String, Bool) {
  let lower = to_lower_str(src)
  if !contains_str(lower, "<ul") && !contains_str(lower, "<ol") {
    return (src, false)
  }
  let toks : Array[ListTagTok] = []
  let len = src.length()
  let mut i = 0
  while i < len {
    let lt = index_of_char_from(lower, 0x3C, i)
    if lt < 0 {
      break
    }
    if lt + 3 < len && code_at(lower, lt + 1) == 0x2F {
      let kind = if starts_with_at(lower, "ul", lt + 2) {
        "ul"
      } else if starts_with_at(lower, "ol", lt + 2) {
        "ol"
      } else {
        ""
      }
      if kind.length() > 0 &&
        (lt + 4 == len || !is_ascii_word(code_at(lower, lt + 4))) {
        if lt + 4 < len && code_at(lower, lt + 4) == 0x3E {
          toks.push({
            kind,
            is_close: true,
            valid: true,
            start: lt,
            inner_start: lt,
            end: lt + 5,
          })
          i = lt + 5
          continue
        } else {
          toks.push({
            kind,
            is_close: true,
            valid: false,
            start: lt,
            inner_start: lt,
            end: lt + 4,
          })
          i = lt + 4
          continue
        }
      }
    } else if lt + 2 < len {
      let kind = if starts_with_at(lower, "ul", lt + 1) {
        "ul"
      } else if starts_with_at(lower, "ol", lt + 1) {
        "ol"
      } else {
        ""
      }
      if kind.length() > 0 &&
        (lt + 3 == len || !is_ascii_word(code_at(lower, lt + 3))) {
        let gt = index_of_char_from(src, 0x3E, lt + 3)
        if gt >= 0 {
          toks.push({
            kind,
            is_close: false,
            valid: true,
            start: lt,
            inner_start: gt + 1,
            end: gt + 1,
          })
        } else {
          toks.push({
            kind,
            is_close: false,
            valid: false,
            start: lt,
            inner_start: lt + 3,
            end: lt + 3,
          })
        }
        i = lt + 3
        continue
      }
    }
    i = lt + 1
  }

  let buf = StringBuilder()
  let mut cursor = 0
  let mut replaced = false
  let mut t = 0
  while t + 1 < toks.length() {
    let a = toks[t]
    let b = toks[t + 1]
    if !a.is_close &&
      a.valid &&
      b.is_close &&
      b.valid &&
      a.kind == b.kind &&
      a.inner_start <= b.start {
      if a.start > cursor {
        buf.write_string(substr(src, cursor, a.start))
      }
      let inner = substr(src, a.inner_start, b.start)
      buf.write_string("\n" + list_to_markdown(inner, a.kind == "ol", 0) + "\n")
      cursor = b.end
      replaced = true
      t = t + 2
    } else {
      t = t + 1
    }
  }
  if !replaced {
    return (src, false)
  }
  if cursor < len {
    buf.write_string(slice_from(src, cursor))
  }
  (buf.to_string(), true)
}

///|
fn replace_innermost_lists(html : String) -> String {
  let mut src = html
  for guard_idx = 0; guard_idx < 20; guard_idx = guard_idx + 1 {
    ignore(guard_idx)
    let (next, changed) = replace_innermost_lists_pass(src)
    if !changed {
      break
    }
    src = next
  }
  src
}

///|
fn escape_html_table_cell(text : String) -> String {
  let buf = StringBuilder()
  let len = text.length()
  for i = 0; i < len; i = i + 1 {
    let c = code_at(text, i)
    if c == 0x5C || c == 0x7C {
      buf.write_char('\\')
      buf.write_string(substr(text, i, i + 1))
    } else if c == 0x0A {
      buf.write_char(' ')
    } else {
      buf.write_string(substr(text, i, i + 1))
    }
  }
  trim_js(buf.to_string())
}

///|
fn collect_th_or_td_inners(row_html : String) -> Array[String] {
  let lower = to_lower_str(row_html)
  let out : Array[String] = []
  let len = row_html.length()
  let mut i = 0
  while i < len {
    let lt = index_of_char_from(lower, 0x3C, i)
    if lt < 0 {
      break
    }
    if lt + 3 < len && code_at(lower, lt + 1) == 0x74 {
      let c2 = code_at(lower, lt + 2)
      if (c2 == 0x68 || c2 == 0x64) && !is_ascii_word(code_at(lower, lt + 3)) {
        let gt = index_of_char_from(row_html, 0x3E, lt + 3)
        if gt < 0 {
          break
        }
        let close_th = index_of_from(lower, "</th>", gt + 1)
        let close_td = index_of_from(lower, "</td>", gt + 1)
        let close_pos = if close_th >= 0 && (close_td < 0 || close_th < close_td) {
          close_th
        } else {
          close_td
        }
        if close_pos < 0 {
          break
        }
        out.push(substr(row_html, gt + 1, close_pos))
        i = close_pos + 5
        continue
      }
    }
    i = lt + 1
  }
  out
}

///|
fn format_padded_md_table(rows : Array[Array[String]]) -> String {
  if rows.length() == 0 {
    return ""
  }
  let mut width = 0
  for r in rows {
    if r.length() > width {
      width = r.length()
    }
  }
  if width == 0 {
    return ""
  }
  let norm : Array[Array[String]] = []
  for r in rows {
    let padded : Array[String] = []
    for c = 0; c < width; c = c + 1 {
      padded.push(if c < r.length() { r[c] } else { "" })
    }
    norm.push(padded)
  }
  let seps : Array[String] = []
  for c = 0; c < width; c = c + 1 {
    ignore(c)
    seps.push("---")
  }
  let lines : Array[String] = [
    "| " + join_strs(norm[0], " | ") + " |",
    "| " + join_strs(seps, " | ") + " |",
  ]
  for r = 1; r < norm.length(); r = r + 1 {
    lines.push("| " + join_strs(norm[r], " | ") + " |")
  }
  join_strs(lines, "\n")
}

///|
fn table_to_markdown(inner : String) -> String {
  let rows : Array[Array[String]] = []
  for tr_inner in collect_paired_tag_inners_ci(inner, "tr") {
    let cells : Array[String] = []
    for cell_inner in collect_th_or_td_inners(tr_inner) {
      cells.push(
        escape_html_table_cell(strip_html_tags(inline_html_to_md(cell_inner))),
      )
    }
    if cells.length() > 0 {
      rows.push(cells)
    }
  }
  format_padded_md_table(rows)
}

///|
fn clean_markdown_spacing(text : String) -> String {
  let raw_lines = split_char(text, 0x0A)
  let buf = StringBuilder()
  let mut consec_newlines = 0
  for idx = 0; idx < raw_lines.length(); idx = idx + 1 {
    let line = raw_lines[idx]
    let mut end = line.length()
    while end > 0 {
      let c = code_at(line, end - 1)
      if c == 0x20 || c == 0x09 {
        end = end - 1
      } else {
        break
      }
    }
    let cleaned_line = substr(line, 0, end)
    if idx > 0 {
      consec_newlines = consec_newlines + 1
      if consec_newlines <= 2 {
        buf.write_char('\n')
      }
    }
    if cleaned_line.length() > 0 {
      consec_newlines = 0
      buf.write_string(cleaned_line)
    }
  }
  trim_js(buf.to_string())
}

///|
fn open_tag_letter_mask(src : String) -> Int {
  let len = src.length()
  let mut mask = 0
  let mut i = 0
  while i + 1 < len {
    let lt = index_of_char_from(src, 0x3C, i)
    if lt < 0 || lt + 1 >= len {
      break
    }
    let ch = lower_code_unit(code_at(src, lt + 1))
    if ch >= 0x61 && ch <= 0x7A {
      mask = mask | (1 << (ch - 0x61))
    }
    i = lt + 1
  }
  mask
}

///|
fn has_tag_initial(mask : Int, lower_letter : Int) -> Bool {
  (mask & (1 << (lower_letter - 0x61))) != 0
}

///|
fn convert_html_to_markdown(html : String) -> String {
  let raw_mask = open_tag_letter_mask(html)
  let stripped = if has_tag_initial(raw_mask, 0x68) ||
    has_tag_initial(raw_mask, 0x73) {
    strip_dangerous(html)
  } else {
    html
  }
  let mut src = normalize_lf(stripped)
  if index_of_char_from(src, 0x3C, 0) < 0 ||
    index_of_char_from(src, 0x3E, 0) < 0 {
    return clean_markdown_spacing(decode_entities(strip_html_tags(src)))
  }
  let mut mask = if stripped == html { raw_mask } else { open_tag_letter_mask(src) }
  if has_tag_initial(mask, 0x65) {
    src = replace_single_tag_ci(src, "en-todo", fn(_full, attrs) {
      let checked = attr_equals_ci_optional_quotes(attrs, "checked", "true")
      if checked {
        "\n- [x] "
      } else {
        "\n- [ ] "
      }
    })
  }
  if has_tag_initial(mask, 0x69) {
    src = replace_single_tag_ci(src, "input", fn(_full, attrs) {
      if !attr_equals_ci_optional_quotes(attrs, "type", "checkbox") {
        return ""
      }
      if has_word_ci(attrs, "checked") {
        "\n- [x] "
      } else {
        "\n- [ ] "
      }
    })
  }
  if has_tag_initial(mask, 0x62) {
    src = replace_br_or_hr_ci(src, "br", "\n")
  }
  if has_tag_initial(mask, 0x68) {
    src = replace_br_or_hr_ci(src, "hr", "\n\n---\n\n")
    src = replace_headings_html(src)
  }
  if has_tag_initial(mask, 0x61) || has_tag_initial(mask, 0x64) {
    src = replace_panels(src)
  }
  if has_tag_initial(mask, 0x62) {
    src = replace_paired_tag_ci(src, "blockquote", fn(_open, _attrs, inner) {
      let text = trim_js(convert_html_to_markdown(inner))
      let quoted : Array[String] = []
      for line in split_char(text, 0x0A) {
        quoted.push("> " + line)
      }
      "\n\n" + join_strs(quoted, "\n") + "\n\n"
    })
  }
  if has_tag_initial(mask, 0x70) {
    src = replace_paired_tag_ci(src, "pre", fn(_open, _attrs, inner) {
      let raw_code = decode_entities(strip_html_tags(inner))
      let code = if ends_with_str(raw_code, "\n") {
        substr(raw_code, 0, raw_code.length() - 1)
      } else {
        raw_code
      }
      "\n\n```\n" + code + "\n```\n\n"
    })
  }
  if has_tag_initial(mask, 0x74) {
    src = replace_paired_tag_ci(src, "table", fn(_open, _attrs, inner) {
      "\n\n" + table_to_markdown(inner) + "\n\n"
    })
  }
  if has_tag_initial(mask, 0x75) || has_tag_initial(mask, 0x6F) {
    src = replace_innermost_lists(src)
  }
  mask = open_tag_letter_mask(src)
  if has_tag_initial(mask, 0x70) {
    src = replace_paired_tag_ci(src, "p", fn(_open, _attrs, inner) {
      "\n\n" + trim_js(inline_html_to_md(inner)) + "\n\n"
    })
  }
  if has_tag_initial(mask, 0x64) {
    src = replace_paired_tag_ci(src, "div", fn(_open, _attrs, inner) {
      "\n" + trim_js(inline_html_to_md(inner)) + "\n"
    })
  }
  if has_tag_initial(mask, 0x6C) {
    src = replace_paired_tag_ci(src, "li", fn(_open, _attrs, inner) {
      "\n- " + trim_js(inline_html_to_md(inner)) + "\n"
    })
  }
  let text = decode_entities(strip_html_tags(inline_html_to_md(src)))
  clean_markdown_spacing(text)
}
