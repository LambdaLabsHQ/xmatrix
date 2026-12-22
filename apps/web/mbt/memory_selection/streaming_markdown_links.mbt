///| Stabilizes incomplete Markdown inline links (`[label](partial-url`) while a
/// Channel block is actively streaming so long URLs never wrap onto an extra
/// line and snap back when the closing `)` arrives.

///|
let streaming_pending_link_href : String = "xmatrix-streaming-link:pending"

///|
pub(all) struct MbtStabilizedStreamingLinks {
  text : String
  stabilized : Bool
}

///|
fn sml_is_followed_by_blank_line(text : String, newline_idx : Int) -> Bool {
  let len = text.length()
  let mut j = newline_idx + 1
  while j < len {
    let cu = text.code_unit_at(j).to_int()
    if cu == 32 || cu == 9 || cu == 13 {
      j = j + 1
    } else {
      break
    }
  }
  j < len && text.code_unit_at(j).to_int() == 10
}

///|
fn sml_find_line_end(text : String, from : Int) -> Int {
  let len = text.length()
  let mut i = from
  while i < len {
    if text.code_unit_at(i).to_int() == 10 {
      return i
    }
    i = i + 1
  }
  len
}

///|
fn sml_count_backticks(text : String, pos : Int) -> Int {
  let len = text.length()
  let mut end = pos
  while end < len && text.code_unit_at(end).to_int() == 96 {
    end = end + 1
  }
  end - pos
}

///|
fn sml_find_inline_code_span_end(
  text : String,
  start : Int,
  tick_len : Int,
) -> Int {
  let len = text.length()
  let mut i = start + tick_len
  while i < len {
    let ch = text.code_unit_at(i).to_int()
    if ch == 10 {
      if sml_is_followed_by_blank_line(text, i) {
        return -1
      }
      i = i + 1
      continue
    }
    if ch == 96 {
      let run = sml_count_backticks(text, i)
      if run == tick_len {
        return i + run
      }
      i = i + run
      continue
    }
    i = i + 1
  }
  -1
}

///|
fn sml_is_preceded_by_unescaped_bang(text : String, open_bracket : Int) -> Bool {
  if open_bracket <= 0 || text.code_unit_at(open_bracket - 1).to_int() != 33 {
    return false
  }
  let mut slashes = 0
  let mut i = open_bracket - 2
  while i >= 0 && text.code_unit_at(i).to_int() == 92 {
    slashes = slashes + 1
    i = i - 1
  }
  slashes % 2 == 0
}

///|
fn sml_find_matching_close_bracket(text : String, open_bracket : Int) -> Int {
  let len = text.length()
  let mut depth = 1
  let mut i = open_bracket + 1
  while i < len {
    let ch = text.code_unit_at(i).to_int()
    if ch == 92 &&
      i + 1 < len &&
      is_ascii_punct_cu(text.code_unit_at(i + 1).to_int()) {
      i = i + 2
      continue
    }
    if ch == 96 {
      let run = sml_count_backticks(text, i)
      let span_end = sml_find_inline_code_span_end(text, i, run)
      i = if span_end != -1 { span_end } else { i + run }
      continue
    }
    if ch == 10 {
      if sml_is_followed_by_blank_line(text, i) {
        return -1
      }
      i = i + 1
      continue
    }
    if ch == 91 {
      depth = depth + 1
    } else if ch == 93 {
      depth = depth - 1
      if depth == 0 {
        return i
      }
    }
    i = i + 1
  }
  -1
}

///|
fn sml_is_closing_fence(
  line : String,
  fence_char_cu : Int,
  fence_len : Int,
) -> Bool {
  let len = line.length()
  let mut i = 0
  while i < len && i < 3 && line.code_unit_at(i).to_int() == 32 {
    i = i + 1
  }
  let mut count = 0
  while i + count < len && line.code_unit_at(i + count).to_int() == fence_char_cu {
    count = count + 1
  }
  if count < fence_len {
    return false
  }
  for j = i + count; j < len; j = j + 1 {
    let ch = line.code_unit_at(j).to_int()
    if ch != 32 && ch != 9 {
      return false
    }
  }
  true
}

///|
/// Matches `^[ ]{0,3}(`{3,}|~{3,})(.*)$` and validates CommonMark info string rule.
fn sml_parse_opening_fence(line : String) -> (Int, Int) {
  let len = line.length()
  let mut i = 0
  while i < len && i < 3 && line.code_unit_at(i).to_int() == 32 {
    i = i + 1
  }
  if i >= len {
    return (0, 0)
  }
  let first = line.code_unit_at(i).to_int()
  if first != 96 && first != 126 {
    return (0, 0)
  }
  let mut count = 0
  while i + count < len && line.code_unit_at(i + count).to_int() == first {
    count = count + 1
  }
  if count < 3 {
    return (0, 0)
  }
  if first == 96 {
    for j = i + count; j < len; j = j + 1 {
      if line.code_unit_at(j).to_int() == 96 {
        return (0, 0)
      }
    }
  }
  (first, count)
}

///|
/// Matches `/^[a-z0-9.-]+\.[a-z]{2,}(?:\/|$)/iu`
fn sml_is_domain_like(token : String) -> Bool {
  let len = token.length()
  let mut i = 0
  let mut last_dot = -1
  while i < len {
    let cu = token.code_unit_at(i).to_int()
    if cu == 47 {
      break
    }
    if cu == 46 {
      last_dot = i
      i = i + 1
      continue
    }
    if is_ascii_alnum_cu(cu) || cu == 45 {
      i = i + 1
      continue
    }
    return false
  }
  if last_dot <= 0 {
    return false
  }
  let tld_len = i - (last_dot + 1)
  if tld_len < 2 {
    return false
  }
  for j = last_dot + 1; j < i; j = j + 1 {
    if !is_ascii_letter_cu(token.code_unit_at(j).to_int()) {
      return false
    }
  }
  true
}

///|
fn sml_looks_like_link_destination_prefix(token : String) -> Bool {
  if token.length() == 0 {
    return false
  }
  if str_starts_with_ci(token, "http:") ||
    str_starts_with_ci(token, "https:") ||
    str_starts_with_ci(token, "mailto:") ||
    str_starts_with_ci(token, "irc:") ||
    str_starts_with_ci(token, "ircs:") ||
    str_starts_with_ci(token, "xmpp:") ||
    str_starts_with_ci(token, "page:") ||
    str_starts_with_ci(token, "channel:") ||
    str_starts_with_ci(token, "xmatrix:") ||
    str_starts_with_ci(token, "attachment:") {
    return true
  }
  let first = token.code_unit_at(0).to_int()
  if first == 47 || first == 35 || first == 63 {
    return true
  }
  if str_starts_with_at(token, "./", 0) || str_starts_with_at(token, "../", 0) {
    return true
  }
  if str_contains(token, "://") {
    return true
  }
  sml_is_domain_like(token)
}

///|
fn sml_is_plausible_streaming_link_destination(
  raw_dest : String,
  at_end_of_text : Bool,
) -> Bool {
  let len = raw_dest.length()
  if len == 0 {
    return at_end_of_text
  }
  if raw_dest.code_unit_at(0).to_int() == 60 {
    return true
  }
  let mut space_idx = -1
  for i = 0; i < len; i = i + 1 {
    let code = raw_dest.code_unit_at(i).to_int()
    if code < 0x20 || code == 0x7f {
      return false
    }
    if code == 32 || code == 9 {
      space_idx = i
      break
    }
  }
  if space_idx == -1 {
    return at_end_of_text || sml_looks_like_link_destination_prefix(raw_dest)
  }
  let url_part = raw_dest.unsafe_substring(start=0, end=space_idx)
  if !sml_looks_like_link_destination_prefix(url_part) {
    return false
  }
  let rest = trim_start_ws(raw_dest.unsafe_substring(start=space_idx, end=len))
  if rest.length() == 0 {
    return true
  }
  let c0 = rest.code_unit_at(0).to_int()
  c0 == 34 || c0 == 39
}

///|
#export_name("stabilizeStreamingMarkdownLinks")
pub fn stabilize_streaming_markdown_links(
  markdown : String,
) -> MbtStabilizedStreamingLinks {
  let len = markdown.length()
  if len == 0 ||
    !str_contains(markdown, "](") ||
    str_contains(markdown, streaming_pending_link_href) {
    return { text: markdown, stabilized: false }
  }

  let out = StringBuilder()
  let mut last_copy = 0
  let mut stabilized = false
  let mut fence_char = 0
  let mut fence_len = 0
  let mut i = 0

  while i < len {
    let at_line_start = i == 0 || markdown.code_unit_at(i - 1).to_int() == 10
    if at_line_start {
      let line_end = sml_find_line_end(markdown, i)
      let raw_end = if line_end > i &&
        markdown.code_unit_at(line_end - 1).to_int() == 13 {
        line_end - 1
      } else {
        line_end
      }
      let raw_line = markdown.unsafe_substring(start=i, end=raw_end)

      if fence_char != 0 {
        if sml_is_closing_fence(raw_line, fence_char, fence_len) {
          fence_char = 0
          fence_len = 0
        }
        i = if line_end < len { line_end + 1 } else { line_end }
        continue
      }

      let (fc, fl) = sml_parse_opening_fence(raw_line)
      if fc != 0 {
        fence_char = fc
        fence_len = fl
        i = if line_end < len { line_end + 1 } else { line_end }
        continue
      }
    }

    let ch = markdown.code_unit_at(i).to_int()
    if ch == 92 &&
      i + 1 < len &&
      is_ascii_punct_cu(markdown.code_unit_at(i + 1).to_int()) {
      i = i + 2
      continue
    }
    if ch == 96 {
      let run = sml_count_backticks(markdown, i)
      let span_end = sml_find_inline_code_span_end(markdown, i, run)
      i = if span_end != -1 { span_end } else { i + run }
      continue
    }
    if ch == 91 {
      if sml_is_preceded_by_unescaped_bang(markdown, i) {
        i = i + 1
        continue
      }
      let close_bracket = sml_find_matching_close_bracket(markdown, i)
      if close_bracket == -1 ||
        close_bracket + 1 >= len ||
        markdown.code_unit_at(close_bracket + 1).to_int() != 40 {
        i = i + 1
        continue
      }
      let dest_start = close_bracket + 2
      let mut pos = dest_start
      let mut paren_depth = 1
      let mut in_angle = false
      let mut quote_char = 0
      let mut prev_was_space = false

      while pos < len {
        let c = markdown.code_unit_at(pos).to_int()
        if c == 10 || c == 13 {
          break
        }
        if c == 92 &&
          pos + 1 < len &&
          is_ascii_punct_cu(markdown.code_unit_at(pos + 1).to_int()) {
          pos = pos + 2
          prev_was_space = false
          continue
        }
        if pos == dest_start && c == 60 {
          in_angle = true
          pos = pos + 1
          prev_was_space = false
          continue
        }
        if in_angle {
          if c == 62 {
            in_angle = false
          }
          pos = pos + 1
          prev_was_space = false
          continue
        }
        if quote_char != 0 {
          if c == quote_char {
            quote_char = 0
          }
          pos = pos + 1
          prev_was_space = false
          continue
        }
        if prev_was_space && (c == 34 || c == 39) {
          quote_char = c
          pos = pos + 1
          prev_was_space = false
          continue
        }
        if c == 40 {
          paren_depth = paren_depth + 1
        } else if c == 41 {
          paren_depth = paren_depth - 1
          if paren_depth == 0 {
            break
          }
        }
        prev_was_space = c == 32 || c == 9
        pos = pos + 1
      }

      if paren_depth == 0 {
        i = pos + 1
        continue
      }

      let label = markdown.unsafe_substring(start=i + 1, end=close_bracket)
      let raw_dest = markdown.unsafe_substring(start=dest_start, end=pos)
      let at_end_of_text = pos == len
      if trim_ws(label).length() > 0 &&
        sml_is_plausible_streaming_link_destination(raw_dest, at_end_of_text) {
        out.write_string(markdown.unsafe_substring(start=last_copy, end=dest_start))
        out.write_string(streaming_pending_link_href)
        out.write_char(')')
        last_copy = pos
        stabilized = true
        i = pos
        continue
      }

      i = dest_start
      continue
    }

    i = i + 1
  }

  if !stabilized {
    return { text: markdown, stabilized: false }
  }
  out.write_string(markdown.unsafe_substring(start=last_copy, end=len))
  { text: out.to_string(), stabilized: true }
}
