///|
pub(all) struct UnescapePreprocessResult {
  lines : FixedArray[String]
  escaped_indices : FixedArray[Int]
}

///|
#export_name("pageDocOriginalOffsets")
pub fn page_doc_original_offsets(markdown : String) -> FixedArray[Int] {
  let len = markdown.length()
  let out : Array[Int] = []
  let mut i = 0
  while i <= len {
    out.push(i)
    if i < len &&
      markdown.code_unit_at(i) == '\r' &&
      i + 1 < len &&
      markdown.code_unit_at(i + 1) == '\n' {
      i = i + 2
    } else {
      i = i + 1
    }
  }
  FixedArray::from_array(out)
}

///|
fn is_fence_open_prefix(source : String, start : Int, end : Int) -> Bool {
  let mut i = start
  let mut sp = 0
  while i < end && sp < 3 && source.code_unit_at(i) == ' ' {
    i = i + 1
    sp = sp + 1
  }
  if i + 3 > end {
    return false
  }
  let c = source.code_unit_at(i)
  if c != '`' && c != '~' {
    return false
  }
  source.code_unit_at(i + 1) == c && source.code_unit_at(i + 2) == c
}

///|
#export_name("computePageSourceTextSpans")
pub fn compute_page_source_text_spans(
  source : String,
  node_type : String,
  start_pos : Int,
  end_pos : Int,
  text : String,
  fenced : Bool,
  decoded_refs_json : String,
) -> FixedArray[Int] {
  let ref_map : Map[String, String] = Map([])
  match parse_json_opt(decoded_refs_json) {
    Some(Object(m)) =>
      for k, v in m {
        match v {
          String(s) => ref_map[k] = s
          _ => ()
        }
      }
    _ => ()
  }
  let mut at = start_pos
  let end = end_pos
  if fenced && is_fence_open_prefix(source, at, end) {
    let nl = find_sub(source, "\n", at)
    at = if nl >= 0 { nl + 1 } else { end }
  }
  if node_type == "inlineCode" {
    while at < end && source.code_unit_at(at) == '`' {
      at = at + 1
    }
    let mut last_end = end
    while last_end > at && source.code_unit_at(last_end - 1) == '`' {
      last_end = last_end - 1
    }
    let last_len = last_end - at
    if last_len == text.length() + 2 {
      let first_c = source.code_unit_at(at)
      let last_c = source.code_unit_at(last_end - 1)
      if (first_c == ' ' || first_c == '\n') && (last_c == ' ' || last_c == '\n') {
        at = at + 1
      }
    }
  }
  let spans : Array[Int] = []
  let tlen = text.length()
  let mut i = 0
  while i < tlen {
    if node_type == "text" && at < end && source.code_unit_at(at) == '&' {
      let mlen = match_char_ref_len(source, at)
      if mlen > 0 && at + mlen <= end {
        let raw_ref = slice_str(source, at, at + mlen)
        match ref_map.get(raw_ref) {
          Some(decoded) =>
            if decoded != raw_ref && starts_with_at(text, i, decoded) {
              for _u = 0; _u < decoded.length(); _u = _u + 1 {
                spans.push(at)
                spans.push(at + mlen)
              }
              i = i + decoded.length()
              at = at + mlen
              continue
            }
          None => ()
        }
      }
    }
    let ch = text.code_unit_at(i)
    while at < end && source.code_unit_at(at) != ch {
      at = at + 1
    }
    if at == end {
      spans.push(-1)
      spans.push(-1)
    } else {
      spans.push(at)
      spans.push(at + 1)
      at = at + 1
    }
    i = i + 1
  }
  FixedArray::from_array(spans)
}

///|
/// Plans which children to assemble in `preserveLiveEmptyParagraphs`.
/// Encodes each output child as:
/// - `>= 0`: `target.child(op)`
/// - `-(idx + 1)` (in `-1..-999999999`): `before.child(idx)`
/// - `-1000000000`: create a fresh empty paragraph
#export_name("planPreserveLiveEmptyParagraphs")
pub fn plan_preserve_live_empty_paragraphs(
  before_empty : FixedArray[Bool],
  target_empty : FixedArray[Bool],
  before_keys : FixedArray[String],
  target_keys : FixedArray[String],
) -> FixedArray[Int] {
  let blen = before_empty.length()
  let tlen = target_empty.length()
  let mut b_end = blen
  while b_end > 0 && before_empty[b_end - 1] {
    b_end = b_end - 1
  }
  let trailing_empty = blen - b_end
  let mut t_end = tlen
  while t_end > 0 && target_empty[t_end - 1] {
    t_end = t_end - 1
  }
  let target_trailing_empty = tlen - t_end

  let leading : Array[Int] = []
  let mut b_start = 0
  let mut t_start = 0
  while b_start < b_end && t_start < t_end {
    if before_empty[b_start] {
      if target_empty[t_start] {
        t_start = t_start + 1
      }
      leading.push(-(b_start + 1))
      b_start = b_start + 1
      continue
    }
    if before_keys[b_start] == target_keys[t_start] {
      leading.push(t_start)
      b_start = b_start + 1
      t_start = t_start + 1
    } else {
      break
    }
  }
  while b_start < b_end && before_empty[b_start] {
    if t_start < t_end && target_empty[t_start] {
      t_start = t_start + 1
    }
    leading.push(-(b_start + 1))
    b_start = b_start + 1
  }

  let trailing_rev : Array[Int] = []
  while b_end > b_start && t_end > t_start {
    if before_empty[b_end - 1] {
      if target_empty[t_end - 1] {
        t_end = t_end - 1
      }
      trailing_rev.push(-b_end)
      b_end = b_end - 1
      continue
    }
    if before_keys[b_end - 1] == target_keys[t_end - 1] {
      trailing_rev.push(t_end - 1)
      b_end = b_end - 1
      t_end = t_end - 1
    } else {
      break
    }
  }
  while b_end > b_start && before_empty[b_end - 1] {
    if t_end > t_start && target_empty[t_end - 1] {
      t_end = t_end - 1
    }
    trailing_rev.push(-b_end)
    b_end = b_end - 1
  }

  let out : Array[Int] = []
  for x in leading {
    out.push(x)
  }
  for i = t_start; i < t_end; i = i + 1 {
    out.push(i)
  }
  for i = trailing_rev.length() - 1; i >= 0; i = i - 1 {
    out.push(trailing_rev[i])
  }
  let final_trailing = if trailing_empty > target_trailing_empty {
    trailing_empty
  } else {
    target_trailing_empty
  }
  for _i = 0; _i < final_trailing; _i = _i + 1 {
    out.push(-1000000000)
  }
  FixedArray::from_array(out)
}

///|
fn fence_marker_char(line : String) -> Int {
  let len = line.length()
  let mut i = 0
  while i < len && is_js_ws(line.code_unit_at(i).to_int()) {
    i = i + 1
  }
  if i + 3 > len {
    return 0
  }
  let c = line.code_unit_at(i).to_int()
  if (c == 0x60 || c == 0x7E) &&
    line.code_unit_at(i + 1).to_int() == c &&
    line.code_unit_at(i + 2).to_int() == c {
    c
  } else {
    0
  }
}

///|
fn is_math_fence_line(line : String) -> Bool {
  trim_js(line) == "$$"
}

///|
fn is_single_line_math_block(line : String) -> Bool {
  let t = trim_js(line)
  t.length() >= 5 &&
  starts_with_at(t, 0, "$$") &&
  t.code_unit_at(2) != '$' &&
  starts_with_at(t, t.length() - 2, "$$")
}

///|
fn tidy_table_delimiter_line(line : String) -> String? {
  let len = line.length()
  let mut i = 0
  while i < len && is_js_ws(line.code_unit_at(i).to_int()) {
    i = i + 1
  }
  while i < len && line.code_unit_at(i) == '>' {
    i = i + 1
    while i < len && is_js_ws(line.code_unit_at(i).to_int()) {
      i = i + 1
    }
  }
  if i >= len || line.code_unit_at(i) != '|' {
    return None
  }
  let prefix = slice_str(line, 0, i)
  let mut end = len
  while end > i && is_js_ws(line.code_unit_at(end - 1).to_int()) {
    end = end - 1
  }
  if end <= i + 1 || line.code_unit_at(end - 1) != '|' {
    return None
  }
  // Parse one or more cells separated by '|'
  let cells : Array[String] = []
  let mut pos = i + 1
  while pos < end {
    let mut bar = pos
    while bar < end && line.code_unit_at(bar) != '|' {
      bar = bar + 1
    }
    if bar >= end {
      return None
    }
    let cell = trim_js(slice_str(line, pos, bar))
    let clen = cell.length()
    if clen == 0 {
      return None
    }
    let mut cidx = 0
    let left_colon = cell.code_unit_at(0) == ':'
    if left_colon {
      cidx = 1
    }
    let mut dash_count = 0
    while cidx < clen && cell.code_unit_at(cidx) == '-' {
      dash_count = dash_count + 1
      cidx = cidx + 1
    }
    if dash_count == 0 {
      return None
    }
    let right_colon = cidx < clen && cell.code_unit_at(cidx) == ':'
    if right_colon {
      cidx = cidx + 1
    }
    if cidx != clen {
      return None
    }
    let cbuf = StringBuilder()
    cbuf.write_char(' ')
    if left_colon {
      cbuf.write_char(':')
    }
    cbuf.write_string("---")
    if right_colon {
      cbuf.write_char(':')
    }
    cbuf.write_char(' ')
    cells.push(cbuf.to_string())
    pos = bar + 1
  }
  if cells.length() == 0 {
    return None
  }
  let out = StringBuilder()
  out.write_string(prefix)
  out.write_char('|')
  for ci = 0; ci < cells.length(); ci = ci + 1 {
    if ci > 0 {
      out.write_char('|')
    }
    out.write_string(cells[ci])
  }
  out.write_char('|')
  Some(out.to_string())
}

///|
fn has_ascii_punct_escape(line : String) -> Bool {
  let len = line.length()
  for i = 0; i + 1 < len; i = i + 1 {
    if line.code_unit_at(i) == '\\' && is_ascii_punct(line.code_unit_at(i + 1).to_int()) {
      return true
    }
  }
  false
}

///|
#export_name("pageDocLineRunsFlat")
pub fn page_doc_line_runs_flat(lines : FixedArray[String]) -> FixedArray[Int] {
  let runs : Array[Int] = []
  let mut fence = 0
  let mut in_math = false
  let mut start = 0
  let len = lines.length()
  for index = 0; index <= len; index = index + 1 {
    if index < len {
      let line = lines[index]
      let marker = if in_math { 0 } else { fence_marker_char(line) }
      if marker != 0 {
        if fence == 0 {
          fence = marker
        } else if marker == fence {
          fence = 0
        }
      } else if fence == 0 && is_math_fence_line(line) {
        in_math = !in_math
      }
      if fence == 0 && !in_math && trim_js(line).length() == 0 {
        if index > start {
          runs.push(start)
          runs.push(index)
        }
        start = index + 1
      }
    } else if index > start {
      runs.push(start)
      runs.push(index)
    }
  }
  FixedArray::from_array(runs)
}

///|
#export_name("pageDocProtectedInlineSpansFlat")
pub fn page_doc_protected_inline_spans_flat(line : String) -> FixedArray[Int] {
  let spans : Array[Int] = []
  let len = line.length()
  let mut at = 0
  while at < len {
    let ch = line.code_unit_at(at)
    if ch == '\\' {
      at = at + 2
      continue
    }
    if ch == '`' {
      let mut end_ticks = at
      while end_ticks < len && line.code_unit_at(end_ticks) == '`' {
        end_ticks = end_ticks + 1
      }
      let ticks = slice_str(line, at, end_ticks)
      let close = find_sub(line, ticks, end_ticks)
      if close >= 0 {
        spans.push(at)
        spans.push(close + ticks.length())
        at = close + ticks.length()
        continue
      }
      at = end_ticks
      continue
    }
    if ch == '$' {
      let is_double = at + 1 < len &&
        line.code_unit_at(at + 1) == '$' &&
        (at + 2 >= len || line.code_unit_at(at + 2) != '$')
      let delim_len = if is_double { 2 } else { 1 }
      if !is_double && at + 1 < len && line.code_unit_at(at + 1) == '$' {
        while at < len && line.code_unit_at(at) == '$' {
          at = at + 1
        }
        continue
      }
      let mut cursor = at + delim_len
      let mut backslashes = 0
      let mut found_end = -1
      while cursor < len {
        if line.code_unit_at(cursor) == '$' && backslashes % 2 == 0 {
          if is_double {
            if cursor + 1 < len &&
              line.code_unit_at(cursor + 1) == '$' &&
              (cursor + 2 >= len || line.code_unit_at(cursor + 2) != '$') {
              found_end = cursor + 2
              break
            }
          } else {
            found_end = cursor + 1
            break
          }
        }
        backslashes = if line.code_unit_at(cursor) == '\\' {
          backslashes + 1
        } else {
          0
        }
        cursor = cursor + 1
      }
      if found_end > at + delim_len {
        spans.push(at)
        spans.push(found_end)
        at = found_end
        continue
      }
    }
    at = at + 1
  }
  FixedArray::from_array(spans)
}

///|
#export_name("pageDocIsOffsetProtected")
pub fn page_doc_is_offset_protected(
  spans_flat : FixedArray[Int],
  offset : Int,
) -> Bool {
  let len = spans_flat.length()
  let mut i = 0
  while i + 1 < len {
    let s = spans_flat[i]
    let e = spans_flat[i + 1]
    if offset >= s && offset < e {
      return true
    }
    if s > offset {
      break
    }
    i = i + 2
  }
  false
}

///|
fn is_plain_escaped_char(c : Int) -> Bool {
  match c {
    0x21
    | 0x22
    | 0x25
    | 0x26
    | 0x27
    | 0x28
    | 0x29
    | 0x2B
    | 0x2C
    | 0x2E
    | 0x2F
    | 0x3A
    | 0x3B
    | 0x3D
    | 0x3F
    | 0x40
    | 0x5E
    | 0x5F
    | 0x7B
    | 0x7D
    | 0x7E => true
    _ => false
  }
}

///|
fn is_markup_escape_char(c : Int) -> Bool {
  match c {
    0x2A
    | 0x5F
    | 0x3C
    | 0x3E
    | 0x60
    | 0x23
    | 0x5B
    | 0x5D
    | 0x7C
    | 0x5C
    | 0x24
    | 0x2D => true
    _ => false
  }
}

///|
fn strip_unprotected_escapes_mode(line : String, drop_all : Bool) -> String {
  let spans = page_doc_protected_inline_spans_flat(line)
  let buf = StringBuilder()
  let len = line.length()
  let mut at = 0
  while at < len {
    if at + 1 < len &&
      line.code_unit_at(at) == '\\' &&
      !page_doc_is_offset_protected(spans, at) {
      let next_c = line.code_unit_at(at + 1).to_int()
      let should_drop = if drop_all {
        is_ascii_punct(next_c)
      } else {
        is_plain_escaped_char(next_c)
      }
      if should_drop {
        buf.write_string(slice_str(line, at + 1, at + 2))
        at = at + 2
        continue
      }
    }
    buf.write_string(slice_str(line, at, at + 1))
    at = at + 1
  }
  buf.to_string()
}

///|
#export_name("pageDocDropPlainEscapes")
pub fn page_doc_drop_plain_escapes(line : String) -> String {
  strip_unprotected_escapes_mode(line, false)
}

///|
#export_name("pageDocDropAllUnprotectedEscapes")
pub fn page_doc_drop_all_unprotected_escapes(line : String) -> String {
  strip_unprotected_escapes_mode(line, true)
}

///|
#export_name("pageDocIsMarkupEscapeAt")
pub fn page_doc_is_markup_escape_at(line : String, at : Int) -> Bool {
  at >= 0 &&
  at + 1 < line.length() &&
  line.code_unit_at(at) == '\\' &&
  is_markup_escape_char(line.code_unit_at(at + 1).to_int())
}

///|
#export_name("pageDocBlockKey")
pub fn page_doc_block_key(line : String) -> String {
  let len = line.length()
  let mut i = 0
  while i < len && i < 3 && line.code_unit_at(i) == ' ' {
    i = i + 1
  }
  if i < len {
    let c = line.code_unit_at(i)
    if c == '#' {
      let mut h = i
      while h < len && h - i < 6 && line.code_unit_at(h) == '#' {
        h = h + 1
      }
      if h < len && line.code_unit_at(h) == ' ' {
        return slice_str(line, 0, h + 1)
      }
    } else if (c == '-' || c == '*' || c == '+') &&
      i + 1 < len &&
      line.code_unit_at(i + 1) == ' ' {
      return slice_str(line, 0, i + 2)
    } else if is_ascii_digit(c.to_int()) {
      let mut d = i
      while d < len && d - i < 9 && is_ascii_digit(line.code_unit_at(d).to_int()) {
        d = d + 1
      }
      if d + 1 < len &&
        (line.code_unit_at(d) == '.' || line.code_unit_at(d) == ')') &&
        line.code_unit_at(d + 1) == ' ' {
        return slice_str(line, 0, d + 2)
      }
    } else if c == '>' {
      return slice_str(line, 0, i + 1)
    } else if c == '`' || c == '~' {
      let mut f = i
      while f < len && line.code_unit_at(f) == c {
        f = f + 1
      }
      if f - i >= 3 {
        return slice_str(line, 0, f)
      }
    }
  }
  if trim_js(line).length() > 0 { "text" } else { "blank" }
}

///|
fn is_link_or_footnote_def(line : String) -> Bool {
  let len = line.length()
  let mut i = 0
  while i < len && i < 3 && line.code_unit_at(i) == ' ' {
    i = i + 1
  }
  if i >= len || line.code_unit_at(i) != '[' {
    return false
  }
  let mut j = i + 1
  if j < len && line.code_unit_at(j) == '^' {
    j = j + 1
  }
  let label_start = j
  while j < len && line.code_unit_at(j) != ']' {
    j = j + 1
  }
  if j == label_start || j >= len || line.code_unit_at(j) != ']' {
    return false
  }
  j = j + 1
  while j < len && is_js_ws(line.code_unit_at(j).to_int()) {
    j = j + 1
  }
  j < len && line.code_unit_at(j) == ':'
}

///|
#export_name("pageDocRunAllowsLocal")
pub fn page_doc_run_allows_local(
  lines : FixedArray[String],
  start : Int,
  end : Int,
) -> Bool {
  for index = start; index < end; index = index + 1 {
    let line = lines[index]
    if fence_marker_char(line) != 0 ||
      is_math_fence_line(line) ||
      is_link_or_footnote_def(line) {
      return false
    }
  }
  true
}

///|
fn is_local_boundary_line(line : String) -> Bool {
  let len = line.length()
  if len == 0 {
    return false
  }
  let c = line.code_unit_at(0)
  if c == '#' {
    let mut h = 0
    while h < len && h < 6 && line.code_unit_at(h) == '#' {
      h = h + 1
    }
    return h < len && line.code_unit_at(h) == ' '
  }
  if (c == '-' || c == '*' || c == '+') && len >= 2 && line.code_unit_at(1) == ' ' {
    return true
  }
  if is_ascii_digit(c.to_int()) {
    let mut d = 0
    while d < len && d < 9 && is_ascii_digit(line.code_unit_at(d).to_int()) {
      d = d + 1
    }
    return d + 1 < len &&
      (line.code_unit_at(d) == '.' || line.code_unit_at(d) == ')') &&
      line.code_unit_at(d + 1) == ' '
  }
  false
}

///|
#export_name("pageDocSpanStarts")
pub fn page_doc_span_starts(
  lines : FixedArray[String],
  run_start : Int,
  run_end : Int,
) -> FixedArray[Int] {
  let out : FixedArray[Int] = FixedArray::make(run_end, 0)
  let mut cur = run_start
  for index = run_start; index < run_end; index = index + 1 {
    if index > run_start && is_local_boundary_line(lines[index]) {
      cur = index
    }
    out[index] = cur
  }
  out
}

///|
#export_name("pageDocPreprocessUnescapeLines")
pub fn page_doc_preprocess_unescape_lines(
  lines : FixedArray[String],
) -> UnescapePreprocessResult {
  let out_lines : Array[String] = []
  let escaped : Array[Int] = []
  let mut fence = 0
  let mut in_math = false
  for index = 0; index < lines.length(); index = index + 1 {
    let line = lines[index]
    let marker = if in_math { 0 } else { fence_marker_char(line) }
    if marker != 0 {
      if fence == 0 {
        fence = marker
      } else if marker == fence {
        fence = 0
      }
      out_lines.push(line)
      continue
    }
    if fence != 0 {
      out_lines.push(line)
      continue
    }
    if is_math_fence_line(line) {
      in_math = !in_math
      out_lines.push(line)
      continue
    }
    if in_math || is_single_line_math_block(line) {
      out_lines.push(line)
      continue
    }
    match tidy_table_delimiter_line(line) {
      Some(tidied) => out_lines.push(tidied)
      None => {
        if has_ascii_punct_escape(line) {
          escaped.push(index)
        }
        out_lines.push(line)
      }
    }
  }
  {
    lines: FixedArray::from_array(out_lines),
    escaped_indices: FixedArray::from_array(escaped),
  }
}

///|
#export_name("canSerializeTopLevelBlocksIndependently")
pub fn can_serialize_top_level_blocks_independently(
  type_names : FixedArray[String],
) -> Bool {
  if type_names.length() < 2 {
    return false
  }
  let mut prev = ""
  for i = 0; i < type_names.length(); i = i + 1 {
    let name = type_names[i]
    if name == "markdown" {
      return false
    }
    let is_list = name == "bullet_list" || name == "ordered_list"
    let prev_list = prev == "bullet_list" || prev == "ordered_list"
    if is_list && prev_list {
      return false
    }
    if name == "blockquote" && prev == "blockquote" {
      return false
    }
    prev = name
  }
  true
}

///|
#export_name("pageDocBlockAtIndex")
pub fn page_doc_block_at_index(positions : FixedArray[Int], pos : Int) -> Int {
  let len = positions.length()
  if len == 0 || pos < positions[0] {
    return -1
  }
  let mut lo = 0
  let mut hi = len - 1
  while lo < hi {
    let mid = (lo + hi + 1) / 2
    if positions[mid] <= pos {
      lo = mid
    } else {
      hi = mid - 1
    }
  }
  lo
}

///|
#export_name("pageDocRemovedTextFromTokens")
pub fn page_doc_removed_text_from_tokens(texts : FixedArray[String]) -> String {
  let buf = StringBuilder()
  let mut in_ws = false
  for t_idx = 0; t_idx < texts.length(); t_idx = t_idx + 1 {
    let s = texts[t_idx]
    for i = 0; i < s.length(); i = i + 1 {
      let c = s.code_unit_at(i).to_int()
      if is_js_ws(c) {
        if !in_ws {
          buf.write_char(' ')
          in_ws = true
        }
      } else {
        buf.write_string(slice_str(s, i, i + 1))
        in_ws = false
      }
    }
  }
  buf.to_string()
}

///|
#export_name("pageDocTrimCommonStringSpan")
pub fn page_doc_trim_common_string_span(
  a : FixedArray[String],
  b : FixedArray[String],
) -> CommonAffixResult {
  let alen = a.length()
  let blen = b.length()
  let min_len = if alen < blen { alen } else { blen }
  let mut prefix = 0
  while prefix < min_len && a[prefix] == b[prefix] {
    prefix = prefix + 1
  }
  let mut suffix = 0
  while prefix + suffix < min_len && a[alen - 1 - suffix] == b[blen - 1 - suffix] {
    suffix = suffix + 1
  }
  { prefix, suffix }
}

///|
#export_name("pageDocMergeWordHunksFlat")
pub fn page_doc_merge_word_hunks_flat(
  raw_hunks_flat : FixedArray[Int],
  prefix : Int,
  b_sep : FixedArray[Bool],
  b_texts : FixedArray[String],
) -> FixedArray[Int] {
  let out : Array[Int] = []
  let mut i = 0
  while i + 3 < raw_hunks_flat.length() {
    let b1_start = prefix + raw_hunks_flat[i]
    let b1_len = raw_hunks_flat[i + 1]
    let b2_start = prefix + raw_hunks_flat[i + 2]
    let b2_len = raw_hunks_flat[i + 3]
    if out.length() >= 4 {
      let base = out.length() - 4
      let last_b2_end = out[base + 2] + out[base + 3]
      let mut only_space = true
      for k = last_b2_end; k < b2_start; k = k + 1 {
        if b_sep[k] || trim_js(b_texts[k]).length() > 0 {
          only_space = false
          break
        }
      }
      if only_space {
        out[base + 1] = b1_start + b1_len - out[base]
        out[base + 3] = b2_start + b2_len - out[base + 2]
        i = i + 4
        continue
      }
    }
    out.push(b1_start)
    out.push(b1_len)
    out.push(b2_start)
    out.push(b2_len)
    i = i + 4
  }
  FixedArray::from_array(out)
}

///|
#export_name("pageDocBuildWordHunkChangesJson")
pub fn page_doc_build_word_hunk_changes_json(
  a_texts : FixedArray[String],
  b_texts : FixedArray[String],
  b_froms : FixedArray[Int],
  b_tos : FixedArray[Int],
  b_seps : FixedArray[Bool],
  merged_hunks_flat : FixedArray[Int],
) -> String {
  let changes : Array[Json] = []
  let mut hi = 0
  while hi + 3 < merged_hunks_flat.length() {
    let taken_start = merged_hunks_flat[hi]
    let taken_len = merged_hunks_flat[hi + 1]
    let put_start = merged_hunks_flat[hi + 2]
    let put_len = merged_hunks_flat[hi + 3]
    hi = hi + 4

    let put_idx : Array[Int] = []
    for k = put_start; k < put_start + put_len; k = k + 1 {
      if !b_seps[k] {
        put_idx.push(k)
      }
    }
    let mut ps = 0
    let mut pe = put_idx.length()
    while ps < pe {
      let idx = put_idx[ps]
      if trim_js(b_texts[idx]).length() == 0 &&
        b_tos[idx] - b_froms[idx] == b_texts[idx].length() {
        ps = ps + 1
      } else {
        break
      }
    }
    while pe > ps {
      let idx = put_idx[pe - 1]
      if trim_js(b_texts[idx]).length() == 0 &&
        b_tos[idx] - b_froms[idx] == b_texts[idx].length() {
        pe = pe - 1
      } else {
        break
      }
    }
    let ranges : Array[(Int, Int, String)] = []
    for p = ps; p < pe; p = p + 1 {
      let idx = put_idx[p]
      let f = b_froms[idx]
      let t = b_tos[idx]
      let txt = b_texts[idx]
      if ranges.length() > 0 {
        let last_i = ranges.length() - 1
        let prev = ranges[last_i]
        if prev.1 == f {
          ranges[last_i] = (prev.0, t, prev.2 + txt)
          continue
        }
      }
      ranges.push((f, t, txt))
    }
    for r in ranges {
      if trim_js(r.2).length() > 0 || r.1 - r.0 > r.2.length() {
        let obj : Map[String, Json] = Map([])
        obj["kind"] = Json::string("added")
        obj["from"] = Json::number(r.0.to_double())
        obj["to"] = Json::number(r.1.to_double())
        obj["block"] = Json::boolean(false)
        changes.push(Json::object(obj))
      }
    }
    let taken_arr : Array[String] = []
    for k = taken_start; k < taken_start + taken_len; k = k + 1 {
      taken_arr.push(a_texts[k])
    }
    let rem_text = page_doc_removed_text_from_tokens(FixedArray::from_array(taken_arr))
    let rem_trimmed = trim_js(rem_text)
    if rem_trimmed.length() > 0 {
      let put_arr : Array[String] = []
      for p = ps; p < pe; p = p + 1 {
        put_arr.push(b_texts[put_idx[p]])
      }
      let put_rem = trim_js(
        page_doc_removed_text_from_tokens(FixedArray::from_array(put_arr)),
      )
      if rem_trimmed != put_rem {
        let at = if put_start > 0 { b_tos[put_start - 1] } else { b_froms[0] }
        let obj : Map[String, Json] = Map([])
        obj["kind"] = Json::string("removed")
        obj["at"] = Json::number(at.to_double())
        obj["text"] = Json::string(if pe > ps { rem_trimmed } else { rem_text })
        obj["block"] = Json::boolean(false)
        changes.push(Json::object(obj))
      }
    }
  }
  Json::array(changes).stringify()
}

///|
#export_name("planPageDocHunksFlat")
pub fn plan_page_doc_hunks_flat(
  raw_hunks_flat : FixedArray[Int],
  now_pos : FixedArray[Int],
  now_size : FixedArray[Int],
  prefix_pos : Int,
  max_hunks : Int,
) -> FixedArray[Int] {
  // Emits 5 ints per offered hunk: [takenStart, takenLen, putStart, putLen, at]
  let out : Array[Int] = []
  let mut count = 0
  let mut i = 0
  while i + 3 < raw_hunks_flat.length() && count < max_hunks {
    let taken_start = raw_hunks_flat[i]
    let taken_len = raw_hunks_flat[i + 1]
    let put_start = raw_hunks_flat[i + 2]
    let put_len = raw_hunks_flat[i + 3]
    i = i + 4
    let mut at = if taken_start > 0 {
      now_pos[taken_start - 1] + now_size[taken_start - 1]
    } else {
      prefix_pos
    }
    let paired = if taken_len < put_len { taken_len } else { put_len }
    for idx = 0; idx < paired && count < max_hunks; idx = idx + 1 {
      out.push(taken_start + idx)
      out.push(1)
      out.push(put_start + idx)
      out.push(1)
      out.push(at)
      count = count + 1
      at = now_pos[taken_start + idx] + now_size[taken_start + idx]
    }
    if (taken_len > paired || put_len > paired) && count < max_hunks {
      out.push(taken_start + paired)
      out.push(taken_len - paired)
      out.push(put_start + paired)
      out.push(put_len - paired)
      out.push(at)
      count = count + 1
    }
  }
  FixedArray::from_array(out)
}
