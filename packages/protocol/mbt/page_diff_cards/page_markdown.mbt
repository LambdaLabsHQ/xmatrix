///|
pub(all) struct RawMarkdownLine {
  line : String
  offset : Int
  end : Int
  prose : Bool
}

///|
pub(all) struct RawPageTitleLine {
  title : String
  start : Int
  end : Int
}

///|
pub(all) struct RawPageBlock {
  id : String
  title : String
  depth : Int
  start : Int
  end : Int
}

///|
pub(all) struct RawPageSection {
  start : Int
  end : Int
  title : String
  depth : Int
}

///|
pub(all) struct RawPageOutlineEntry {
  id : String
  title : String
  depth : Int
  chars : Int
}

///|
pub(all) struct RawPageMergeResult {
  ok : Bool
  text : String
  conflicts : Int
}

///|
pub(all) struct RawPageConvergingMergeResult {
  text : String
  overlaps : Int
}

///|
pub(all) struct RawPageLineDiffPart {
  kind : String
  lines : FixedArray[String]
}

///|
pub(all) struct RawPageChangeGist {
  block_id : String?
  gist : String?
}

///|
pub(all) struct RawPageEditSegment {
  text : String
  change : String?
}

///|
pub(all) struct RawPageEditGlimpse {
  block_id : String
  section : String
  kind : String
  segments : FixedArray[RawPageEditSegment]
  replaced_text : String?
}

///|
pub(all) struct RawPageEditWindow {
  prefix : Int
  suffix : Int
}

///|
pub(all) struct RawPageReferenceSpan {
  page_id : String
  block_id : String?
  has_revision : Bool
  revision : Int
  start : Int
  end : Int
  text : String
}

///|
pub(all) struct RawGitHubFileRef {
  repository : String
  path : String
  ref_name : String?
}

///|
pub(all) struct RawPageMedia {
  file : String
  content_hash : String
  mime_type : String
  video : Bool
}

///|
pub(all) struct RawPageFileAttachment {
  file : String
  content_hash : String
  mime_type : String
}

///|
fn has_js_line_terminator(s : String, start : Int) -> Bool {
  let n = s.length()
  for i = start; i < n; i = i + 1 {
    let c = s.code_unit_at(i).to_int()
    if c == 10 || c == 13 || c == 0x2028 || c == 0x2029 {
      return true
    }
  }
  false
}

///|
fn next_fence_state_internal(
  fence : String?,
  line : String,
) -> (String?, Bool) {
  let n = line.length()
  let mut i = 0
  while i < n && i < 3 && line.code_unit_at(i).to_int() == 32 {
    i = i + 1
  }
  if i >= n {
    return (fence, false)
  }
  let ch = line.code_unit_at(i).to_int()
  if ch != 96 && ch != 126 {
    return (fence, false)
  }
  let m_start = i
  while i < n && line.code_unit_at(i).to_int() == ch {
    i = i + 1
  }
  let m_len = i - m_start
  if m_len < 3 {
    return (fence, false)
  }
  // JS regex `(.*)` fails if tail contains \n, \r, \u2028, or \u2029
  if has_js_line_terminator(line, i) {
    return (fence, false)
  }
  let marker = line.unsafe_substring(start=m_start, end=i)
  let tail = line.unsafe_substring(start=i, end=n)
  match fence {
    None => {
      let opens = ch != 96 || index_of_code_unit(tail, 96, 0) < 0
      (if opens { Some(marker) } else { None }, true)
    }
    Some(cur) => {
      let cur_ch = cur.code_unit_at(0).to_int()
      if ch == cur_ch && m_len >= cur.length() && is_blank(tail) {
        (None, true)
      } else {
        (fence, true)
      }
    }
  }
}

///|
fn markdown_lines_arr(markdown : String) -> Array[RawMarkdownLine] {
  let raw_lines = split_lines_lf(markdown)
  let count = raw_lines.length()
  let out : Array[RawMarkdownLine] = []
  let mut offset = 0
  let mut fence : String? = None
  for idx = 0; idx < count; idx = idx + 1 {
    let line = raw_lines[idx]
    let end = offset + line.length() + (if idx < count - 1 { 1 } else { 0 })
    let (next_fence, is_fence) = next_fence_state_internal(fence, line)
    fence = next_fence
    let prose = match fence {
      None => !is_fence
      Some(_) => false
    }
    out.push({ line, offset, end, prose })
    offset = end
  }
  out
}

///|
#export_name("markdownLinesMbt")
pub fn markdown_lines_mbt(markdown : String) -> FixedArray[RawMarkdownLine] {
  FixedArray::from_array(markdown_lines_arr(markdown))
}

///|
fn heading_text_clean(raw : String) -> String {
  trim_js_ws_end(trim_end_char_set(trim_js_ws(raw), "#"))
}

///|
/// Matches `/^ {0,3}(#{1,6})(?:[ \t]+(.*)|[ \t]*)$/u`
fn match_atx_heading(line : String) -> (Int, String)? {
  let n = line.length()
  let mut i = 0
  while i < n && i < 3 && line.code_unit_at(i).to_int() == 32 {
    i = i + 1
  }
  let h_start = i
  while i < n && line.code_unit_at(i).to_int() == 35 {
    i = i + 1
  }
  let depth = i - h_start
  if depth < 1 || depth > 6 {
    return None
  }
  let ws_start = i
  while i < n &&
    (line.code_unit_at(i).to_int() == 32 || line.code_unit_at(i).to_int() == 9) {
    i = i + 1
  }
  if i == n {
    return Some((depth, ""))
  }
  if i == ws_start {
    return None
  }
  if has_js_line_terminator(line, i) {
    return None
  }
  Some((depth, line.unsafe_substring(start=i, end=n)))
}

///|
/// Matches `/^ {0,3}(=+|-+)[ \t]*$/u` -> returns 1 for '=', 2 for '-', 0 for no match
fn match_setext_underline(line : String) -> Int {
  let n = line.length()
  let mut i = 0
  while i < n && i < 3 && line.code_unit_at(i).to_int() == 32 {
    i = i + 1
  }
  if i >= n {
    return 0
  }
  let ch = line.code_unit_at(i).to_int()
  if ch != 61 && ch != 45 {
    return 0
  }
  while i < n && line.code_unit_at(i).to_int() == ch {
    i = i + 1
  }
  while i < n &&
    (line.code_unit_at(i).to_int() == 32 || line.code_unit_at(i).to_int() == 9) {
    i = i + 1
  }
  if i != n {
    return 0
  }
  if ch == 61 { 1 } else { 2 }
}

///|
/// Matches `/^(?: {4}|\t| {0,3}(?:>|#{1,6}(?:[ \t]|$)|[-+*][ \t]|\d{1,9}[.)][ \t]|(?:[*_-][ \t]*){3,}$))/u`
fn is_non_setext_line(line : String) -> Bool {
  let n = line.length()
  if n == 0 {
    return false
  }
  if line.code_unit_at(0).to_int() == 9 {
    return true
  }
  let mut spaces = 0
  while spaces < n && line.code_unit_at(spaces).to_int() == 32 {
    spaces = spaces + 1
  }
  if spaces >= 4 {
    return true
  }
  if spaces >= n {
    return false
  }
  let c = line.code_unit_at(spaces).to_int()
  if c == 62 {
    return true
  }
  // #{1,6}(?:[ \t]|$)
  if c == 35 {
    let mut k = spaces
    while k < n && line.code_unit_at(k).to_int() == 35 {
      k = k + 1
    }
    let cnt = k - spaces
    if cnt >= 1 && cnt <= 6 {
      if k == n ||
        line.code_unit_at(k).to_int() == 32 ||
        line.code_unit_at(k).to_int() == 9 {
        return true
      }
    }
  }
  // [-+*][ \t]
  if (c == 45 || c == 43 || c == 42) && spaces + 1 < n {
    let nc = line.code_unit_at(spaces + 1).to_int()
    if nc == 32 || nc == 9 {
      return true
    }
  }
  // \d{1,9}[.)][ \t]
  if is_ascii_digit(c) {
    let mut k = spaces
    while k < n && is_ascii_digit(line.code_unit_at(k).to_int()) {
      k = k + 1
    }
    let dlen = k - spaces
    if dlen >= 1 && dlen <= 9 && k + 1 < n {
      let sep = line.code_unit_at(k).to_int()
      let ws = line.code_unit_at(k + 1).to_int()
      if (sep == 46 || sep == 41) && (ws == 32 || ws == 9) {
        return true
      }
    }
  }
  // (?:[*_-][ \t]*){3,}$
  if c == 42 || c == 95 || c == 45 {
    let mut k = spaces
    let mut sym_count = 0
    let mut valid = true
    while k < n {
      let ch = line.code_unit_at(k).to_int()
      if ch == 42 || ch == 95 || ch == 45 {
        sym_count = sym_count + 1
        k = k + 1
        while k < n &&
          (line.code_unit_at(k).to_int() == 32 || line.code_unit_at(k).to_int() == 9) {
          k = k + 1
        }
      } else {
        valid = false
        break
      }
    }
    if valid && sym_count >= 3 {
      return true
    }
  }
  false
}

///|
#export_name("pageHeadingSlugMbt")
pub fn page_heading_slug_mbt(text : String) -> String {
  let stripped = strip_html_tags(to_lower_str(trim_js_ws(text)))
  let sb = StringBuilder()
  let n = stripped.length()
  let mut i = 0
  let mut out_len = 0
  while i < n && out_len < 180 {
    let (cp, step) = next_code_point(stripped, i)
    if is_js_ws_code(cp) {
      sb.write_char('-')
      out_len = out_len + 1
    } else if is_unicode_letter_cp(cp) ||
      is_unicode_number_cp(cp) ||
      cp == 95 ||
      cp == 45 {
      if out_len + step <= 180 {
        sb.write_string(stripped.unsafe_substring(start=i, end=i + step))
        out_len = out_len + step
      } else {
        break
      }
    }
    i = i + step
  }
  sb.to_string()
}

///|
#export_name("pageTitleLineMbt")
pub fn page_title_line_mbt(markdown : String) -> RawPageTitleLine? {
  let entries = markdown_lines_arr(markdown)
  for entry in entries {
    if !entry.prose {
      continue
    }
    let line = entry.line
    let n = line.length()
    let mut i = 0
    while i < n && i < 3 && line.code_unit_at(i).to_int() == 32 {
      i = i + 1
    }
    if i >= n || line.code_unit_at(i).to_int() != 35 {
      continue
    }
    let after_hash = i + 1
    if after_hash == n {
      return Some({ title: "", start: entry.offset, end: entry.offset + n })
    }
    let sep = line.code_unit_at(after_hash).to_int()
    if sep == 32 || sep == 9 {
      let mut t_start = after_hash + 1
      while t_start < n &&
        (
          line.code_unit_at(t_start).to_int() == 32 ||
          line.code_unit_at(t_start).to_int() == 9
        ) {
        t_start = t_start + 1
      }
      let title = trim_end_char_set(
        line.unsafe_substring(start=t_start, end=n),
        " \t\r",
      )
      return Some({ title, start: entry.offset, end: entry.offset + n })
    }
  }
  None
}

///|
#export_name("sanitizePageTitleMbt")
pub fn sanitize_page_title_mbt(raw : String, stripped : String) -> String? {
  let cleaned = if stripped != raw {
    collapse_ws_and_trim(stripped)
  } else {
    trim_js_ws(raw)
  }
  if cleaned.length() > 0 { Some(cleaned) } else { None }
}

///|
fn page_blocks_arr(markdown : String) -> Array[RawPageBlock] {
  let blocks : Array[RawPageBlock] = []
  let seen : Map[String, Int] = Map([])
  let line_entries = markdown_lines_arr(markdown)
  let mut cur_idx = -1
  let mut i = 0
  while i < line_entries.length() {
    let entry = line_entries[i]
    let mut matched_title : String? = None
    let mut matched_depth = 0
    let mut matched_end = entry.end
    if entry.prose {
      match match_atx_heading(entry.line) {
        Some((d, raw_t)) => {
          matched_title = Some(heading_text_clean(raw_t))
          matched_depth = d
        }
        None =>
          if !is_blank(entry.line) &&
            !is_non_setext_line(entry.line) &&
            i + 1 < line_entries.length() &&
            line_entries[i + 1].prose {
            let ul_depth = match_setext_underline(line_entries[i + 1].line)
            if ul_depth > 0 {
              matched_title = Some(trim_js_ws(entry.line))
              matched_depth = ul_depth
              matched_end = line_entries[i + 1].end
              i = i + 1
            }
          }
      }
    }
    match matched_title {
      Some(title) => {
        if cur_idx >= 0 {
          let prev = blocks[cur_idx]
          blocks[cur_idx] = {
            id: prev.id,
            title: prev.title,
            depth: prev.depth,
            start: prev.start,
            end: entry.offset,
          }
        }
        let slug_raw = page_heading_slug_mbt(title)
        let base = if slug_raw.length() > 0 { slug_raw } else { "section" }
        let count = match seen.get(base) {
          Some(c) => c
          None => 0
        }
        seen.set(base, count + 1)
        let id = if count > 0 {
          base + "-" + count.to_string()
        } else {
          base
        }
        blocks.push({
          id,
          title,
          depth: matched_depth,
          start: entry.offset,
          end: matched_end,
        })
        cur_idx = blocks.length() - 1
      }
      None =>
        if cur_idx < 0 && !is_blank(entry.line) {
          blocks.push({
            id: "",
            title: "",
            depth: 0,
            start: 0,
            end: entry.end,
          })
          cur_idx = blocks.length() - 1
        }
    }
    if cur_idx >= 0 {
      let cur = blocks[cur_idx]
      blocks[cur_idx] = {
        id: cur.id,
        title: cur.title,
        depth: cur.depth,
        start: cur.start,
        end: matched_end,
      }
    }
    i = i + 1
  }
  blocks
}

///|
#export_name("pageBlocksMbt")
pub fn page_blocks_mbt(markdown : String) -> FixedArray[RawPageBlock] {
  FixedArray::from_array(page_blocks_arr(markdown))
}

///|
#export_name("pageRemovedSectionsMbt")
pub fn page_removed_sections_mbt(
  before : String,
  after : String,
) -> FixedArray[String] {
  let kept : Map[String, Bool] = Map([])
  for b in page_blocks_arr(after) {
    if b.depth == 1 || b.depth == 2 {
      kept.set(trim_js_ws(b.title), true)
    }
  }
  let out : Array[String] = []
  let emitted : Map[String, Bool] = Map([])
  for b in page_blocks_arr(before) {
    if b.depth == 1 || b.depth == 2 {
      let t = trim_js_ws(b.title)
      if !kept.contains(t) && !emitted.contains(t) {
        emitted.set(t, true)
        out.push(t)
      }
    }
  }
  FixedArray::from_array(out)
}

///|
fn page_section_from_blocks(
  blocks : Array[RawPageBlock],
  markdown_len : Int,
  index : Int,
) -> RawPageSection {
  let block = blocks[index]
  let mut sec_end = markdown_len
  for j = index + 1; j < blocks.length(); j = j + 1 {
    if block.depth == 0 || blocks[j].depth <= block.depth {
      sec_end = blocks[j].start
      break
    }
  }
  { start: block.start, end: sec_end, title: block.title, depth: block.depth }
}

///|
#export_name("pageSectionMbt")
pub fn page_section_mbt(markdown : String, id : String) -> RawPageSection? {
  let blocks = page_blocks_arr(markdown)
  for i = 0; i < blocks.length(); i = i + 1 {
    if blocks[i].id == id {
      return Some(page_section_from_blocks(blocks, markdown.length(), i))
    }
  }
  None
}

///|
#export_name("pageOutlineMbt")
pub fn page_outline_mbt(markdown : String) -> FixedArray[RawPageOutlineEntry] {
  let blocks = page_blocks_arr(markdown)
  let out : Array[RawPageOutlineEntry] = []
  let mlen = markdown.length()
  for i = 0; i < blocks.length(); i = i + 1 {
    let sec = page_section_from_blocks(blocks, mlen, i)
    let slice = markdown.unsafe_substring(start=sec.start, end=sec.end)
    out.push({
      id: blocks[i].id,
      title: blocks[i].title,
      depth: blocks[i].depth,
      chars: count_code_points(slice),
    })
  }
  FixedArray::from_array(out)
}

///|
#export_name("replacePageSectionAtMbt")
pub fn replace_page_section_at_mbt(
  markdown : String,
  sec_start : Int,
  sec_end : Int,
  tail_start_in_slice : Int,
  text : String,
) -> String {
  let tail = markdown.unsafe_substring(
    start=sec_start + tail_start_in_slice,
    end=sec_end,
  )
  let written = trim_end_char_set(text, " \t\r\n")
  let sep = if tail.length() > 0 {
    tail
  } else if sec_end < markdown.length() {
    "\n"
  } else {
    ""
  }
  markdown.unsafe_substring(start=0, end=sec_start) +
  written +
  sep +
  markdown.unsafe_substring(start=sec_end, end=markdown.length())
}

///|
#export_name("pageBlockAtMbt")
pub fn page_block_at_mbt(markdown : String, offset : Int) -> String {
  let mut id = ""
  for block in page_blocks_arr(markdown) {
    if block.start <= offset {
      id = block.id
    } else {
      break
    }
  }
  id
}

///|
#export_name("pageChangedBlocksMbt")
pub fn page_changed_blocks_mbt(
  before : String,
  after : String,
) -> FixedArray[String] {
  let a_map : Map[String, String] = Map([])
  let a_order : Array[String] = []
  for b in page_blocks_arr(before) {
    if !a_map.contains(b.id) {
      a_order.push(b.id)
    }
    a_map.set(b.id, before.unsafe_substring(start=b.start, end=b.end))
  }
  let b_map : Map[String, String] = Map([])
  let b_order : Array[String] = []
  for b in page_blocks_arr(after) {
    if !b_map.contains(b.id) {
      b_order.push(b.id)
    }
    b_map.set(b.id, after.unsafe_substring(start=b.start, end=b.end))
  }
  let changed : Array[String] = []
  let seen : Map[String, Bool] = Map([])
  for id in b_order {
    let a_val = a_map.get(id)
    let b_val = b_map.get(id)
    if a_val != b_val && !seen.contains(id) {
      seen.set(id, true)
      changed.push(id)
    }
  }
  for id in a_order {
    if !b_map.contains(id) && !seen.contains(id) {
      seen.set(id, true)
      changed.push(id)
    }
  }
  FixedArray::from_array(changed)
}

///|
#export_name("mergePageTextMbt")
pub fn merge_page_text_mbt(
  base : String,
  ours : String,
  theirs : String,
) -> RawPageMergeResult {
  if ours == theirs || theirs == base {
    return { ok: true, text: ours, conflicts: 0 }
  }
  if ours == base {
    return { ok: true, text: theirs, conflicts: 0 }
  }
  let regions = diff3_merge_strings(
    split_lines_keep_lf(ours),
    split_lines_keep_lf(base),
    split_lines_keep_lf(theirs),
  )
  let mut conflicts = 0
  let sb = StringBuilder()
  for r in regions {
    if r.is_ok {
      for line in r.ok {
        sb.write_string(line)
      }
    } else {
      conflicts = conflicts + 1
    }
  }
  if conflicts > 0 {
    { ok: false, text: "", conflicts }
  } else {
    { ok: true, text: sb.to_string(), conflicts: 0 }
  }
}

///|
fn is_merge_word_run_cp(cp : Int) -> Bool {
  (!is_cjk_cp(cp) && is_unicode_letter_cp(cp)) ||
  is_unicode_number_cp(cp) ||
  is_unicode_mark_cp(cp) ||
  cp == 95
}

///|
fn tokenize_merge_words(text : String) -> Array[String] {
  let out : Array[String] = []
  let n = text.length()
  let mut i = 0
  while i < n {
    let (cp, step) = next_code_point(text, i)
    if cp == 10 {
      out.push("\n")
      i = i + 1
    } else if is_js_ws_code(cp) {
      let start = i
      i = i + step
      while i < n {
        let (ncp, nstep) = next_code_point(text, i)
        if ncp == 10 || !is_js_ws_code(ncp) {
          break
        }
        i = i + nstep
      }
      out.push(text.unsafe_substring(start~, end=i))
    } else if is_cjk_cp(cp) {
      out.push(text.unsafe_substring(start=i, end=i + step))
      i = i + step
    } else if is_merge_word_run_cp(cp) {
      let start = i
      i = i + step
      while i < n {
        let (ncp, nstep) = next_code_point(text, i)
        if !is_merge_word_run_cp(ncp) {
          break
        }
        i = i + nstep
      }
      out.push(text.unsafe_substring(start~, end=i))
    } else {
      out.push(text.unsafe_substring(start=i, end=i + step))
      i = i + step
    }
  }
  out
}

///|
fn join_strings(arr : Array[String]) -> String {
  let sb = StringBuilder()
  for s in arr {
    sb.write_string(s)
  }
  sb.to_string()
}

///|
fn starts_with_words(words : Array[String], prefix : Array[String]) -> Bool {
  if prefix.length() > words.length() {
    return false
  }
  for i = 0; i < prefix.length(); i = i + 1 {
    if words[i] != prefix[i] {
      return false
    }
  }
  true
}

///|
fn ends_with_words(words : Array[String], suffix : Array[String]) -> Bool {
  let offset = words.length() - suffix.length()
  if offset < 0 {
    return false
  }
  for i = 0; i < suffix.length(); i = i + 1 {
    if words[offset + i] != suffix[i] {
      return false
    }
  }
  true
}

///|
fn common_prefix_len_3(a : String, b : String, c : String) -> Int {
  let limit = min_int(a.length(), min_int(b.length(), c.length()))
  let mut i = 0
  while i < limit &&
    a.code_unit_at(i) == b.code_unit_at(i) &&
    b.code_unit_at(i) == c.code_unit_at(i) {
    i = i + 1
  }
  if i > 0 && is_high_surrogate(a.code_unit_at(i - 1).to_int()) {
    i = i - 1
  }
  i
}

///|
fn common_suffix_len_3(a : String, b : String, c : String) -> Int {
  let limit = min_int(a.length(), min_int(b.length(), c.length()))
  let mut i = 0
  while i < limit &&
    a.code_unit_at(a.length() - 1 - i) == b.code_unit_at(b.length() - 1 - i) &&
    b.code_unit_at(b.length() - 1 - i) == c.code_unit_at(c.length() - 1 - i) {
    i = i + 1
  }
  if i > 0 && is_low_surrogate(a.code_unit_at(a.length() - i).to_int()) {
    i = i - 1
  }
  i
}

///|
fn is_monotonic_extension(
  base : String,
  shorter : String,
  longer : String,
) -> Bool {
  if shorter.length() == 0 || longer.length() <= shorter.length() {
    return false
  }
  if base.length() > 0 &&
    (starts_with_at(longer, base, 0) || ends_with_str(longer, base)) {
    return false
  }
  if starts_with_at(longer, shorter, 0) && !starts_with_at(base, shorter, 0) {
    return true
  }
  if ends_with_str(longer, shorter) && !ends_with_str(base, shorter) {
    return true
  }
  false
}

///|
fn is_token_subsequence(
  needle : Array[String],
  haystack : Array[String],
) -> Bool {
  let mut j = 0
  let mut i = 0
  while i < haystack.length() && j < needle.length() {
    if haystack[i] == needle[j] {
      j = j + 1
    }
    i = i + 1
  }
  j == needle.length()
}

///|
fn is_anchored_insertion_subseq(
  shorter : Array[String],
  longer : Array[String],
) -> Bool {
  if shorter.length() == 0 || longer.length() <= shorter.length() {
    return false
  }
  let mut non_ws = 0
  for tok in shorter {
    if !is_blank(tok) {
      non_ws = non_ws + 1
    }
  }
  if non_ws < 2 {
    return false
  }
  let mut has_anchor = false
  let mut i = 0
  while i < shorter.length() && shorter[i] == longer[i] {
    if !is_blank(shorter[i]) {
      has_anchor = true
      break
    }
    i = i + 1
  }
  if !has_anchor {
    let mut k = 0
    while k < shorter.length() &&
      shorter[shorter.length() - 1 - k] == longer[longer.length() - 1 - k] {
      if !is_blank(shorter[shorter.length() - 1 - k]) {
        has_anchor = true
        break
      }
      k = k + 1
    }
  }
  has_anchor && is_token_subsequence(shorter, longer)
}

///|
fn resolve_monotonic_word_conflict(
  was : Array[String],
  mine : Array[String],
  other : Array[String],
) -> String? {
  let was_str = join_strings(was)
  let mine_str = join_strings(mine)
  let other_str = join_strings(other)
  if mine_str == other_str {
    return Some(mine_str)
  }
  if mine_str.length() == 0 || other_str.length() == 0 {
    return None
  }
  if was_str.length() > 0 {
    if starts_with_at(was_str, mine_str, 0) &&
      starts_with_at(mine_str, other_str, 0) {
      return Some(other_str)
    }
    if starts_with_at(was_str, other_str, 0) &&
      starts_with_at(other_str, mine_str, 0) {
      return Some(mine_str)
    }
    if ends_with_str(was_str, mine_str) && ends_with_str(mine_str, other_str) {
      return Some(other_str)
    }
    if ends_with_str(was_str, other_str) && ends_with_str(other_str, mine_str) {
      return Some(mine_str)
    }
  }
  let cp = common_prefix_len_3(was_str, mine_str, other_str)
  let w_mid = was_str.unsafe_substring(start=cp, end=was_str.length())
  let m_mid = mine_str.unsafe_substring(start=cp, end=mine_str.length())
  let t_mid = other_str.unsafe_substring(start=cp, end=other_str.length())
  let cs = common_suffix_len_3(w_mid, m_mid, t_mid)
  let w = w_mid.unsafe_substring(start=0, end=w_mid.length() - cs)
  let m = m_mid.unsafe_substring(start=0, end=m_mid.length() - cs)
  let t = t_mid.unsafe_substring(start=0, end=t_mid.length() - cs)
  let prefix = was_str.unsafe_substring(start=0, end=cp)
  let suffix = if cs > 0 {
    was_str.unsafe_substring(start=was_str.length() - cs, end=was_str.length())
  } else {
    ""
  }
  if is_monotonic_extension(w, m, t) {
    return Some(prefix + t + suffix)
  }
  if is_monotonic_extension(w, t, m) {
    return Some(prefix + m + suffix)
  }
  if w.length() == 0 {
    let m_tokens = tokenize_merge_words(m)
    let t_tokens = tokenize_merge_words(t)
    if is_anchored_insertion_subseq(m_tokens, t_tokens) {
      return Some(prefix + t + suffix)
    }
    if is_anchored_insertion_subseq(t_tokens, m_tokens) {
      return Some(prefix + m + suffix)
    }
  }
  None
}

///|
const MAX_WORD_MERGE_TOKENS_MBT : Int = 4000

///|
const MAX_WORD_MERGE_CHARS_MBT : Int = 24000

///|
/// prefer_mode: 0 = none, 1 = ours, 2 = theirs
fn merge_page_words_core(
  base : String,
  ours : String,
  theirs : String,
  prefer_mode : Int,
) -> (String, Int) {
  if ours == theirs || theirs == base {
    return (ours, 0)
  }
  if ours == base {
    return (theirs, 0)
  }
  let mut conflicts = 0
  let sb = StringBuilder()
  let line_regions = diff3_merge_strings(
    split_lines_keep_lf(ours),
    split_lines_keep_lf(base),
    split_lines_keep_lf(theirs),
  )
  for region in line_regions {
    if region.is_ok {
      for line in region.ok {
        sb.write_string(line)
      }
      continue
    }
    let a_text = join_strings(region.a)
    let o_text = join_strings(region.o)
    let b_text = join_strings(region.b)
    if a_text.length() + o_text.length() + b_text.length() >
      MAX_WORD_MERGE_CHARS_MBT {
      conflicts = conflicts + 1
      if prefer_mode == 1 {
        sb.write_string(a_text)
      } else if prefer_mode == 2 {
        sb.write_string(b_text)
      }
      continue
    }
    let a_words = tokenize_merge_words(a_text)
    let o_words = tokenize_merge_words(o_text)
    let b_words = tokenize_merge_words(b_text)
    if a_words.length() + o_words.length() + b_words.length() >
      MAX_WORD_MERGE_TOKENS_MBT {
      conflicts = conflicts + 1
      if prefer_mode == 1 {
        sb.write_string(a_text)
      } else if prefer_mode == 2 {
        sb.write_string(b_text)
      }
      continue
    }
    for words in diff3_merge_strings(a_words, o_words, b_words) {
      if words.is_ok {
        for w in words.ok {
          sb.write_string(w)
        }
        continue
      }
      match resolve_monotonic_word_conflict(words.o, words.a, words.b) {
        Some(resolved) => {
          sb.write_string(resolved)
          continue
        }
        None => ()
      }
      conflicts = conflicts + 1
      if prefer_mode == 0 {
        continue
      }
      let (kept, added) = if prefer_mode == 1 {
        (words.a, words.b)
      } else {
        (words.b, words.a)
      }
      if kept.length() > 0 && starts_with_words(added, words.o) {
        for w in kept {
          sb.write_string(w)
        }
        for idx = words.o.length(); idx < added.length(); idx = idx + 1 {
          sb.write_string(added[idx])
        }
      } else if kept.length() > 0 && ends_with_words(added, words.o) {
        let stop = added.length() - words.o.length()
        for idx = 0; idx < stop; idx = idx + 1 {
          sb.write_string(added[idx])
        }
        for w in kept {
          sb.write_string(w)
        }
      } else {
        for w in kept {
          sb.write_string(w)
        }
      }
    }
  }
  (sb.to_string(), conflicts)
}

///|
#export_name("mergePageWordsMbt")
pub fn merge_page_words_mbt(
  base : String,
  ours : String,
  theirs : String,
  prefer_mode : Int,
) -> RawPageMergeResult {
  let (text, conflicts) = merge_page_words_core(base, ours, theirs, prefer_mode)
  if prefer_mode == 0 && conflicts > 0 {
    { ok: false, text: "", conflicts }
  } else {
    { ok: true, text, conflicts: 0 }
  }
}

///|
fn has_balanced_fences(text : String) -> Bool {
  let mut fence : String? = None
  for raw in split_lines_lf(text) {
    let (next_fence, _) = next_fence_state_internal(fence, raw)
    fence = next_fence
  }
  match fence {
    None => true
    Some(_) => false
  }
}

///|
#export_name("mergePageConvergingMbt")
pub fn merge_page_converging_mbt(
  base : String,
  ours : String,
  theirs : String,
  prefer_ours : Bool,
) -> RawPageConvergingMergeResult {
  let line_merge = merge_page_text_mbt(base, ours, theirs)
  if line_merge.ok {
    return { text: line_merge.text, overlaps: 0 }
  }
  let prefer_mode = if prefer_ours { 1 } else { 2 }
  let (merged_text, overlaps) = merge_page_words_core(
    base,
    ours,
    theirs,
    prefer_mode,
  )
  let final_text = if has_balanced_fences(ours) &&
    has_balanced_fences(theirs) &&
    !has_balanced_fences(merged_text) {
    if prefer_ours { ours } else { theirs }
  } else {
    merged_text
  }
  { text: final_text, overlaps }
}

///|
fn strip_trailing_lf(s : String) -> String {
  let n = s.length()
  if n > 0 && s.code_unit_at(n - 1).to_int() == 10 {
    s.unsafe_substring(start=0, end=n - 1)
  } else {
    s
  }
}

///|
#export_name("pageLineDiffMbt")
pub fn page_line_diff_mbt(
  before : String,
  after : String,
) -> FixedArray[RawPageLineDiffPart] {
  let out : Array[RawPageLineDiffPart] = []
  let push_part = fn(kind : String, arr : Array[String]) {
    if arr.length() > 0 {
      let cleaned : Array[String] = []
      for line in arr {
        cleaned.push(strip_trailing_lf(line))
      }
      out.push({ kind, lines: FixedArray::from_array(cleaned) })
    }
  }
  for part in diff_comm_strings(
    split_lines_keep_lf(before),
    split_lines_keep_lf(after),
  ) {
    if part.is_common {
      push_part("same", part.common)
    } else {
      push_part("removed", part.buffer1)
      push_part("added", part.buffer2)
    }
  }
  FixedArray::from_array(out)
}

///|
fn is_table_separator_line(trimmed : String) -> Bool {
  let n = trimmed.length()
  if n == 0 {
    return false
  }
  let mut i = 0
  if trimmed.code_unit_at(i).to_int() == 124 {
    i = i + 1
  }
  let mut cells = 0
  while i <= n {
    while i < n && is_js_ws_code(trimmed.code_unit_at(i).to_int()) {
      i = i + 1
    }
    if i == n {
      return cells > 0
    }
    if trimmed.code_unit_at(i).to_int() == 58 {
      i = i + 1
    }
    let d_start = i
    while i < n && trimmed.code_unit_at(i).to_int() == 45 {
      i = i + 1
    }
    if i - d_start < 3 {
      return false
    }
    if i < n && trimmed.code_unit_at(i).to_int() == 58 {
      i = i + 1
    }
    while i < n && is_js_ws_code(trimmed.code_unit_at(i).to_int()) {
      i = i + 1
    }
    cells = cells + 1
    if i == n {
      return true
    }
    if trimmed.code_unit_at(i).to_int() == 124 {
      i = i + 1
      if i == n {
        return true
      }
    } else {
      return false
    }
  }
  cells > 0
}

///|
fn strip_leading_blockquotes(s : String) -> String {
  let n = s.length()
  let mut i = 0
  while i < n && s.code_unit_at(i).to_int() == 62 {
    i = i + 1
    while i < n && is_js_ws_code(s.code_unit_at(i).to_int()) {
      i = i + 1
    }
  }
  if i == 0 { s } else { s.unsafe_substring(start=i, end=n) }
}

///|
fn strip_leading_list_marker(s : String) -> String {
  let n = s.length()
  if n == 0 {
    return s
  }
  let c = s.code_unit_at(0).to_int()
  let mut after_marker = -1
  if c == 45 || c == 42 || c == 43 {
    after_marker = 1
  } else if is_ascii_digit(c) {
    let mut k = 0
    while k < n && is_ascii_digit(s.code_unit_at(k).to_int()) {
      k = k + 1
    }
    if k < n &&
      (s.code_unit_at(k).to_int() == 46 || s.code_unit_at(k).to_int() == 41) {
      after_marker = k + 1
    }
  }
  if after_marker < 0 || after_marker >= n {
    return s
  }
  if !is_js_ws_code(s.code_unit_at(after_marker).to_int()) {
    return s
  }
  let mut i = after_marker
  while i < n && is_js_ws_code(s.code_unit_at(i).to_int()) {
    i = i + 1
  }
  // Optional task checkbox `\[[ xX]\]\s+`
  if i + 3 < n &&
    s.code_unit_at(i).to_int() == 91 &&
    (
      s.code_unit_at(i + 1).to_int() == 32 ||
      s.code_unit_at(i + 1).to_int() == 120 ||
      s.code_unit_at(i + 1).to_int() == 88
    ) &&
    s.code_unit_at(i + 2).to_int() == 93 &&
    is_js_ws_code(s.code_unit_at(i + 3).to_int()) {
    i = i + 3
    while i < n && is_js_ws_code(s.code_unit_at(i).to_int()) {
      i = i + 1
    }
  }
  s.unsafe_substring(start=i, end=n)
}

///|
/// Linear replacement of `!?\[([^\]]*)\]\([^)]*\)` -> `$1`
fn unwrap_md_links_linear(s : String) -> String {
  if index_of_code_unit(s, 91, 0) < 0 {
    return s
  }
  let n = s.length()
  let sb = StringBuilder()
  let mut i = 0
  while i < n {
    let c = s.code_unit_at(i).to_int()
    let bracket_at = if c == 33 && i + 1 < n && s.code_unit_at(i + 1).to_int() == 91 {
      i + 1
    } else if c == 91 {
      i
    } else {
      -1
    }
    if bracket_at >= 0 {
      let close_b = index_of_code_unit(s, 93, bracket_at + 1)
      if close_b >= 0 &&
        close_b + 1 < n &&
        s.code_unit_at(close_b + 1).to_int() == 40 {
        let close_p = index_of_code_unit(s, 41, close_b + 2)
        if close_p >= 0 {
          sb.write_string(s.unsafe_substring(start=bracket_at + 1, end=close_b))
          i = close_p + 1
          continue
        }
      }
    }
    sb.write_string(s.unsafe_substring(start=i, end=i + 1))
    i = i + 1
  }
  sb.to_string()
}

///|
fn strip_emphasis_tokens(s : String) -> String {
  let n = s.length()
  let sb = StringBuilder()
  let mut i = 0
  while i < n {
    let c = s.code_unit_at(i).to_int()
    if c == 42 || c == 96 {
      i = i + 1
      continue
    }
    if (c == 95 || c == 126) &&
      i + 1 < n &&
      s.code_unit_at(i + 1).to_int() == c {
      i = i + 2
      continue
    }
    sb.write_string(s.unsafe_substring(start=i, end=i + 1))
    i = i + 1
  }
  sb.to_string()
}

///|
fn plain_page_line(line : String) -> String {
  let mut text = trim_js_ws(line)
  if is_table_separator_line(text) {
    return ""
  }
  if text.length() > 0 && text.code_unit_at(0).to_int() == 124 {
    let start = 1
    let mut end = text.length()
    if end > start && text.code_unit_at(end - 1).to_int() == 124 {
      end = end - 1
    }
    let inner = text.unsafe_substring(start~, end~)
    let cells : Array[String] = []
    let mut pos = 0
    while pos <= inner.length() {
      let sep = index_of_code_unit(inner, 124, pos)
      let cell_end = if sep < 0 { inner.length() } else { sep }
      let cell = trim_js_ws(inner.unsafe_substring(start=pos, end=cell_end))
      if cell.length() > 0 {
        cells.push(cell)
      }
      if sep < 0 {
        break
      }
      pos = sep + 1
    }
    let sb = StringBuilder()
    for idx = 0; idx < cells.length(); idx = idx + 1 {
      if idx > 0 {
        sb.write_string(" · ")
      }
      sb.write_string(cells[idx])
    }
    text = sb.to_string()
  }
  let no_bq = strip_leading_blockquotes(text)
  let no_list = strip_leading_list_marker(no_bq)
  let unwrapped = unwrap_md_links_linear(no_list)
  let no_html = strip_html_tags_outside_inline_code(unwrapped)
  let no_emph = strip_emphasis_tokens(no_html)
  collapse_ws_and_trim(no_emph)
}

///|
const GIST_LENGTH_MBT : Int = 160

///|
#export_name("pageChangeGistMbt")
pub fn page_change_gist_mbt(
  before : String,
  after : String,
) -> RawPageChangeGist {
  let a = split_lines_keep_lf(before)
  let b = split_lines_keep_lf(after)
  let prose = markdown_lines_arr(after)
  for hunk in diff_indices_strings(a, b) {
    let stop = hunk.start2 + hunk.len2
    for idx = hunk.start2; idx < stop; idx = idx + 1 {
      if idx >= prose.length() {
        continue
      }
      let line = prose[idx]
      if !line.prose {
        continue
      }
      match match_atx_heading(line.line) {
        Some(_) => continue
        None => ()
      }
      let gist = plain_page_line(line.line)
      if gist.length() > 0 {
        let bounded = if gist.length() > GIST_LENGTH_MBT {
          gist.unsafe_substring(start=0, end=GIST_LENGTH_MBT)
        } else {
          gist
        }
        return {
          block_id: Some(page_block_at_mbt(after, line.offset)),
          gist: Some(bounded),
        }
      }
    }
  }
  let changed = page_changed_blocks_mbt(before, after)
  {
    block_id: if changed.length() > 0 { Some(changed[0]) } else { None },
    gist: None,
  }
}

///|
const EDIT_TOKENS_LIMIT_MBT : Int = 600

///|
fn is_edit_word_run_cp(cp : Int) -> Bool {
  (!is_cjk_cp(cp) && is_unicode_letter_cp(cp)) ||
  is_unicode_number_cp(cp) ||
  cp == 95
}

///|
fn tokenize_edit_tokens(text : String) -> Array[String] {
  let out : Array[String] = []
  let n = text.length()
  let mut i = 0
  while i < n {
    let (cp, step) = next_code_point(text, i)
    if is_cjk_cp(cp) {
      out.push(text.unsafe_substring(start=i, end=i + step))
      i = i + step
    } else if is_edit_word_run_cp(cp) {
      let start = i
      i = i + step
      while i < n {
        let (ncp, nstep) = next_code_point(text, i)
        if !is_edit_word_run_cp(ncp) {
          break
        }
        i = i + nstep
      }
      out.push(text.unsafe_substring(start~, end=i))
    } else if is_js_ws_code(cp) {
      let start = i
      i = i + step
      while i < n {
        let (ncp, nstep) = next_code_point(text, i)
        if !is_js_ws_code(ncp) {
          break
        }
        i = i + nstep
      }
      out.push(text.unsafe_substring(start~, end=i))
    } else {
      out.push(text.unsafe_substring(start=i, end=i + step))
      i = i + step
    }
  }
  out
}

///|
fn content_tokens_arr(text : String) -> Array[String] {
  let out : Array[String] = []
  for tok in tokenize_edit_tokens(text) {
    if !is_blank(tok) {
      out.push(tok)
    }
  }
  out
}

///|
fn edit_window_internal(a : Array[String], b : Array[String]) -> (Int, Int) {
  let shorter = min_int(a.length(), b.length())
  let mut prefix = 0
  let mut suffix = 0
  while prefix < shorter && a[prefix] == b[prefix] {
    prefix = prefix + 1
  }
  while prefix + suffix < shorter &&
    a[a.length() - 1 - suffix] == b[b.length() - 1 - suffix] {
    suffix = suffix + 1
  }
  (prefix, suffix)
}

///|
#export_name("pageEditWindowMbt")
pub fn page_edit_window_mbt(
  a : FixedArray[String],
  b : FixedArray[String],
) -> RawPageEditWindow {
  let shorter = min_int(a.length(), b.length())
  let mut prefix = 0
  let mut suffix = 0
  while prefix < shorter && a[prefix] == b[prefix] {
    prefix = prefix + 1
  }
  while prefix + suffix < shorter &&
    a[a.length() - 1 - suffix] == b[b.length() - 1 - suffix] {
    suffix = suffix + 1
  }
  { prefix, suffix }
}

///|
fn is_bridge_stop_punct_code(c : Int) -> Bool {
  c == 0x3002 || // 。
  c == 0xFF01 || // ！
  c == 0xFF1F || // ？
  c == 0xFF1B || // ；
  c == 46 || // .
  c == 33 || // !
  c == 63 || // ?
  c == 59 || // ;
  c == 58 || // :
  c == 10 // \n
}

///|
fn has_bridge_stop_punct(s : String) -> Bool {
  for i = 0; i < s.length(); i = i + 1 {
    if is_bridge_stop_punct_code(s.code_unit_at(i).to_int()) {
      return true
    }
  }
  false
}

///|
fn count_non_ws_code_points(s : String) -> Int {
  let n = s.length()
  let mut i = 0
  let mut count = 0
  while i < n {
    let (cp, step) = next_code_point(s, i)
    if !is_js_ws_code(cp) {
      count = count + 1
    }
    i = i + step
  }
  count
}

///|
fn trim_common_boundary_spaces(
  removed : String,
  added : String,
) -> (String, String, String, String) {
  let mut r = removed
  let mut a = added
  let lead_sb = StringBuilder()
  while r.length() > 0 &&
    a.length() > 0 &&
    r.code_unit_at(0).to_int() == 32 &&
    a.code_unit_at(0).to_int() == 32 {
    lead_sb.write_char(' ')
    r = r.unsafe_substring(start=1, end=r.length())
    a = a.unsafe_substring(start=1, end=a.length())
  }
  let mut trail_count = 0
  while r.length() > 0 &&
    a.length() > 0 &&
    r.code_unit_at(r.length() - 1).to_int() == 32 &&
    a.code_unit_at(a.length() - 1).to_int() == 32 {
    trail_count = trail_count + 1
    r = r.unsafe_substring(start=0, end=r.length() - 1)
    a = a.unsafe_substring(start=0, end=a.length() - 1)
  }
  let trail_sb = StringBuilder()
  for _k = 0; _k < trail_count; _k = _k + 1 {
    trail_sb.write_char(' ')
  }
  (lead_sb.to_string(), r, a, trail_sb.to_string())
}

///|
fn push_edit_seg(
  out : Array[RawPageEditSegment],
  text : String,
  change : String?,
) -> Unit {
  if text.length() == 0 {
    return
  }
  if out.length() > 0 && out[out.length() - 1].change == change {
    let last = out[out.length() - 1]
    out[out.length() - 1] = { text: last.text + text, change }
  } else {
    out.push({ text, change })
  }
}

///|
fn coalesce_edit_segments(
  raw : Array[RawPageEditSegment],
) -> Array[RawPageEditSegment] {
  if raw.length() < 3 {
    return raw
  }
  let is_foldable_bridge = fn(index : Int) -> Bool {
    if index <= 0 || index >= raw.length() - 1 {
      return false
    }
    let seg = raw[index]
    match seg.change {
      Some(_) => return false
      None => ()
    }
    let prev = raw[index - 1]
    let next = raw[index + 1]
    match (prev.change, next.change) {
      (Some(pc), Some(nc)) => {
        if has_bridge_stop_punct(seg.text) {
          return false
        }
        let non_ws_len = count_non_ws_code_points(seg.text)
        if non_ws_len > 2 || count_code_points(seg.text) > 4 {
          return false
        }
        if non_ws_len == 0 {
          let prev_has_pair = index >= 2 &&
            (match raw[index - 2].change {
              Some(p2) => p2 != pc
              None => false
            })
          let next_has_pair = index + 2 < raw.length() &&
            (match raw[index + 2].change {
              Some(n2) => n2 != nc
              None => false
            })
          return pc == nc || prev_has_pair || next_has_pair
        }
        true
      }
      _ => false
    }
  }

  let out : Array[RawPageEditSegment] = []
  let mut i = 0
  while i < raw.length() {
    let seg = raw[i]
    match seg.change {
      None => {
        push_edit_seg(out, seg.text, None)
        i = i + 1
        continue
      }
      Some(_) => ()
    }
    let mut end = i
    while end < raw.length() {
      match raw[end].change {
        Some(_) => {
          end = end + 1
          continue
        }
        None =>
          if is_foldable_bridge(end) {
            end = end + 1
            continue
          } else {
            break
          }
      }
    }
    let mut has_bridge = false
    for k = i; k < end; k = k + 1 {
      if raw[k].change is None {
        has_bridge = true
        break
      }
    }
    if !has_bridge {
      for k = i; k < end; k = k + 1 {
        push_edit_seg(out, raw[k].text, raw[k].change)
      }
    } else {
      let rem_sb = StringBuilder()
      let add_sb = StringBuilder()
      let mut has_rem = false
      let mut has_add = false
      for k = i; k < end; k = k + 1 {
        let part = raw[k]
        match part.change {
          Some("removed") => {
            rem_sb.write_string(part.text)
            has_rem = true
          }
          Some("added") => {
            add_sb.write_string(part.text)
            has_add = true
          }
          _ => {
            rem_sb.write_string(part.text)
            add_sb.write_string(part.text)
          }
        }
      }
      if has_rem && has_add {
        let (lead, rem, add, trail) = trim_common_boundary_spaces(
          rem_sb.to_string(),
          add_sb.to_string(),
        )
        push_edit_seg(out, lead, None)
        push_edit_seg(out, rem, Some("removed"))
        push_edit_seg(out, add, Some("added"))
        push_edit_seg(out, trail, None)
      } else if has_rem {
        push_edit_seg(out, rem_sb.to_string(), Some("removed"))
      } else if has_add {
        push_edit_seg(out, add_sb.to_string(), Some("added"))
      }
    }
    i = end
  }
  out
}

///|
fn line_segments_internal(
  before : String,
  after : String,
) -> Array[RawPageEditSegment] {
  let a = tokenize_edit_tokens(before)
  let b = tokenize_edit_tokens(after)
  let (prefix, suffix) = edit_window_internal(a, b)
  let old_mid = slice_strings(a, prefix, a.length() - suffix)
  let now_mid = slice_strings(b, prefix, b.length() - suffix)
  let within_budget = max_int(old_mid.length(), now_mid.length()) <=
    EDIT_TOKENS_LIMIT_MBT
  let segments : Array[RawPageEditSegment] = []
  push_edit_seg(segments, join_strings(slice_strings(b, 0, prefix)), None)
  if within_budget {
    for part in diff_comm_strings(old_mid, now_mid) {
      if part.is_common {
        push_edit_seg(segments, join_strings(part.common), None)
      } else {
        push_edit_seg(segments, join_strings(part.buffer1), Some("removed"))
        push_edit_seg(segments, join_strings(part.buffer2), Some("added"))
      }
    }
  } else {
    push_edit_seg(segments, join_strings(old_mid), Some("removed"))
    push_edit_seg(segments, join_strings(now_mid), Some("added"))
  }
  push_edit_seg(
    segments,
    join_strings(slice_strings(b, b.length() - suffix, b.length())),
    None,
  )
  coalesce_edit_segments(segments)
}

///|
fn lcs_similarity(a : Array[String], b : Array[String]) -> Double {
  if a.length() == 0 || b.length() == 0 {
    return 0.0
  }
  let (prefix, suffix) = edit_window_internal(a, b)
  let within_budget = max_int(a.length(), b.length()) - prefix - suffix <=
    EDIT_TOKENS_LIMIT_MBT
  let mut kept = 0
  if within_budget {
    let old_mid = slice_strings(a, prefix, a.length() - suffix)
    let now_mid = slice_strings(b, prefix, b.length() - suffix)
    for part in diff_comm_strings(old_mid, now_mid) {
      if part.is_common {
        kept = kept + part.common.length()
      }
    }
  }
  (prefix + suffix + kept).to_double() / min_int(a.length(), b.length()).to_double()
}

///|
fn bag_similarity(a : Array[String], b : Array[String]) -> Double {
  if a.length() == 0 || b.length() == 0 {
    return 0.0
  }
  if a.length() > EDIT_TOKENS_LIMIT_MBT || b.length() > EDIT_TOKENS_LIMIT_MBT {
    return 0.0
  }
  let counts : Map[String, Int] = Map([])
  for tok in a {
    let c = match counts.get(tok) {
      Some(v) => v
      None => 0
    }
    counts.set(tok, c + 1)
  }
  let mut shared = 0
  for tok in b {
    match counts.get(tok) {
      Some(left) =>
        if left > 0 {
          shared = shared + 1
          counts.set(tok, left - 1)
        }
      None => ()
    }
  }
  shared.to_double() / min_int(a.length(), b.length()).to_double()
}

///|
#export_name("leadTopicMbt")
pub fn lead_topic_mbt(text : String) -> String {
  let n = text.length()
  let mut colon = -1
  let limit = min_int(n, 61)
  for i = 0; i < limit; i = i + 1 {
    let c = text.code_unit_at(i).to_int()
    if c == 58 || c == 0xFF1A {
      colon = i
      break
    }
  }
  if colon <= 0 || colon > 60 {
    return ""
  }
  let head = text.unsafe_substring(start=0, end=colon)
  // Strip parenthetical tags `[（(][^）)]*[）)]`
  let sb = StringBuilder()
  let hlen = head.length()
  let mut i = 0
  while i < hlen {
    let c = head.code_unit_at(i).to_int()
    if c == 40 || c == 0xFF08 {
      let mut j = i + 1
      while j < hlen {
        let jc = head.code_unit_at(j).to_int()
        if jc == 41 || jc == 0xFF09 {
          break
        }
        j = j + 1
      }
      if j < hlen {
        i = j + 1
        continue
      }
    }
    sb.write_string(head.unsafe_substring(start=i, end=i + 1))
    i = i + 1
  }
  let raw = collapse_ws_and_trim(sb.to_string())
  let len = count_code_points(raw)
  if len >= 3 && len <= 30 { raw } else { "" }
}

///|
#export_name("topicsAlikeMbt")
pub fn topics_alike_mbt(a_topic : String, b_topic : String) -> Bool {
  if a_topic.length() == 0 || b_topic.length() == 0 {
    return false
  }
  if a_topic == b_topic {
    return true
  }
  if starts_with_at(a_topic, b_topic, 0) || starts_with_at(b_topic, a_topic, 0) {
    return true
  }
  let a_tokens = content_tokens_arr(a_topic)
  let b_tokens = content_tokens_arr(b_topic)
  min_int(a_tokens.length(), b_tokens.length()) >= 3 &&
  bag_similarity(a_tokens, b_tokens) >= 0.55
}

///|
fn unchanged_char_ratio(segments : Array[RawPageEditSegment]) -> Double {
  let mut kept = 0
  let mut total = 0
  for seg in segments {
    let len = count_non_ws_code_points(seg.text)
    total = total + len
    if seg.change is None {
      kept = kept + len
    }
  }
  if total == 0 { 1.0 } else { kept.to_double() / total.to_double() }
}

///|
fn is_hr_line(line : String) -> Bool {
  let t = trim_js_ws(line)
  let n = t.length()
  if n < 3 {
    return false
  }
  let ch = t.code_unit_at(0).to_int()
  if ch != 45 && ch != 42 && ch != 95 {
    return false
  }
  for i = 1; i < n; i = i + 1 {
    if t.code_unit_at(i).to_int() != ch {
      return false
    }
  }
  true
}

///|
fn shown_line_internal(line : String) -> String {
  match match_atx_heading(line) {
    Some((_, raw_t)) => heading_text_clean(raw_t)
    None => if is_hr_line(line) { "" } else { plain_page_line(line) }
  }
}

///|
priv struct GlimpseHunkLine {
  uid : Int
  hunk_index : Int
  local_index : Int
  offset : Int
  text : String
  heading : Bool
  block_id : String
  section : String
  tokens : Array[String]
  topic : String
}

///|
priv struct GlimpseMatchPair {
  was : GlimpseHunkLine
  now : GlimpseHunkLine
  lcs : Double
  score : Double
  distance : Int
}

///|
fn section_at_blocks(
  blocks : Array[RawPageBlock],
  offset : Int,
) -> (String, String) {
  let mut bid = ""
  let mut sec = ""
  for b in blocks {
    if b.start <= offset {
      bid = b.id
      sec = b.title
    }
  }
  (bid, sec)
}

///|
fn score_glimpse_candidate(
  was : GlimpseHunkLine,
  now : GlimpseHunkLine,
  allow_cross_hunk : Bool,
) -> GlimpseMatchPair? {
  if was.heading != now.heading {
    return None
  }
  if was.text == now.text {
    return Some({
      was,
      now,
      lcs: 1.0,
      score: 2.0,
      distance: abs_int(was.local_index - now.local_index),
    })
  }
  let min_tokens = min_int(was.tokens.length(), now.tokens.length())
  if min_tokens == 0 {
    return None
  }
  let lcs = lcs_similarity(was.tokens, now.tokens)
  let bag = bag_similarity(was.tokens, now.tokens)
  let same_topic = topics_alike_mbt(was.topic, now.topic)
  let matches_in_place = lcs >= 0.5
  let matches_rewrite = if !allow_cross_hunk {
    min_tokens >= 8 && (bag >= 0.45 || (same_topic && bag >= 0.32))
  } else {
    min_tokens >= 8 && (bag >= 0.52 || (same_topic && bag >= 0.4))
  }
  if !matches_in_place && !matches_rewrite {
    return None
  }
  let base_score = if lcs >= bag { lcs } else { bag }
  let score = base_score + (if same_topic { 0.08 } else { 0.0 })
  let distance = if was.hunk_index == now.hunk_index {
    abs_int(was.local_index - now.local_index)
  } else {
    abs_int(was.offset - now.offset)
  }
  Some({ was, now, lcs, score, distance })
}

///|
#export_name("pageEditGlimpsesMbt")
pub fn page_edit_glimpses_mbt(
  before : String,
  after : String,
) -> FixedArray[RawPageEditGlimpse] {
  let old_lines = markdown_lines_arr(before)
  let new_lines = markdown_lines_arr(after)
  let old_blocks = page_blocks_arr(before)
  let new_blocks = page_blocks_arr(after)
  let hunks = diff_indices_strings(
    split_lines_keep_lf(before),
    split_lines_keep_lf(after),
  )
  let taken_all : Array[GlimpseHunkLine] = []
  let added_all : Array[GlimpseHunkLine] = []
  let hunk_taken : Array[Array[GlimpseHunkLine]] = []
  let hunk_added : Array[Array[GlimpseHunkLine]] = []
  let mut next_uid = 0

  for hi = 0; hi < hunks.length(); hi = hi + 1 {
    let h = hunks[hi]
    let taken : Array[GlimpseHunkLine] = []
    let mut local_idx = 0
    for idx = h.start1; idx < h.start1 + h.len1 && idx < old_lines.length(); idx = idx + 1 {
      let ml = old_lines[idx]
      if !ml.prose {
        continue
      }
      let txt = shown_line_internal(ml.line)
      if txt.length() == 0 {
        continue
      }
      let (bid, sec) = section_at_blocks(old_blocks, ml.offset)
      let is_hdg = !(match_atx_heading(ml.line) is None)
      let item : GlimpseHunkLine = {
        uid: next_uid,
        hunk_index: hi,
        local_index: local_idx,
        offset: ml.offset,
        text: txt,
        heading: is_hdg,
        block_id: bid,
        section: sec,
        tokens: content_tokens_arr(txt),
        topic: lead_topic_mbt(txt),
      }
      next_uid = next_uid + 1
      local_idx = local_idx + 1
      taken.push(item)
      taken_all.push(item)
    }
    let added : Array[GlimpseHunkLine] = []
    local_idx = 0
    for idx = h.start2; idx < h.start2 + h.len2 && idx < new_lines.length(); idx = idx + 1 {
      let ml = new_lines[idx]
      if !ml.prose {
        continue
      }
      let txt = shown_line_internal(ml.line)
      if txt.length() == 0 {
        continue
      }
      let (bid, sec) = section_at_blocks(new_blocks, ml.offset)
      let is_hdg = !(match_atx_heading(ml.line) is None)
      let item : GlimpseHunkLine = {
        uid: next_uid,
        hunk_index: hi,
        local_index: local_idx,
        offset: ml.offset,
        text: txt,
        heading: is_hdg,
        block_id: bid,
        section: sec,
        tokens: content_tokens_arr(txt),
        topic: lead_topic_mbt(txt),
      }
      next_uid = next_uid + 1
      local_idx = local_idx + 1
      added.push(item)
      added_all.push(item)
    }
    hunk_taken.push(taken)
    hunk_added.push(added)
  }

  let paired_taken : Map[Int, Bool] = Map([])
  let pair_by_added : Map[Int, GlimpseMatchPair] = Map([])
  let assign_best = fn(candidates : Array[GlimpseMatchPair]) {
    candidates.sort_by(fn(a, b) {
      if b.score > a.score {
        1
      } else if b.score < a.score {
        -1
      } else {
        a.distance - b.distance
      }
    })
    for pair in candidates {
      if paired_taken.contains(pair.was.uid) ||
        pair_by_added.contains(pair.now.uid) {
        continue
      }
      paired_taken.set(pair.was.uid, true)
      pair_by_added.set(pair.now.uid, pair)
    }
  }

  for hi = 0; hi < hunks.length(); hi = hi + 1 {
    let cands : Array[GlimpseMatchPair] = []
    for was in hunk_taken[hi] {
      for now in hunk_added[hi] {
        match score_glimpse_candidate(was, now, false) {
          Some(m) => cands.push(m)
          None => ()
        }
      }
    }
    assign_best(cands)
  }

  let cross_cands : Array[GlimpseMatchPair] = []
  for was in taken_all {
    if paired_taken.contains(was.uid) {
      continue
    }
    for now in added_all {
      if pair_by_added.contains(now.uid) || was.block_id != now.block_id {
        continue
      }
      match score_glimpse_candidate(was, now, true) {
        Some(m) => cross_cands.push(m)
        None => ()
      }
    }
  }
  assign_best(cross_cands)

  let glimpses : Array[RawPageEditGlimpse] = []
  for hi = 0; hi < hunks.length(); hi = hi + 1 {
    for was in hunk_taken[hi] {
      if paired_taken.contains(was.uid) {
        continue
      }
      glimpses.push({
        block_id: was.block_id,
        section: was.section,
        kind: "removed",
        segments: FixedArray::from_array([
          { text: was.text, change: Some("removed") },
        ]),
        replaced_text: None,
      })
    }
    for now in hunk_added[hi] {
      match pair_by_added.get(now.uid) {
        None => {
          if now.heading {
            continue
          }
          glimpses.push({
            block_id: now.block_id,
            section: now.section,
            kind: "added",
            segments: FixedArray::from_array([
              { text: now.text, change: Some("added") },
            ]),
            replaced_text: None,
          })
        }
        Some(pair) => {
          if pair.was.text == now.text {
            continue
          }
          let segs = line_segments_internal(pair.was.text, now.text)
          let max_len = max_int(
            count_code_points(pair.was.text),
            count_code_points(now.text),
          )
          let is_heavy = pair.lcs < 0.5 ||
            (max_len >= 90 && unchanged_char_ratio(segs) < 0.45)
          if is_heavy {
            glimpses.push({
              block_id: now.block_id,
              section: now.section,
              kind: "changed",
              segments: FixedArray::from_array([
                { text: now.text, change: Some("added") },
              ]),
              replaced_text: Some(pair.was.text),
            })
          } else {
            glimpses.push({
              block_id: now.block_id,
              section: now.section,
              kind: "changed",
              segments: FixedArray::from_array(segs),
              replaced_text: None,
            })
          }
        }
      }
    }
  }
  FixedArray::from_array(glimpses)
}

///|
fn is_uuid_at(s : String, pos : Int) -> Bool {
  if pos + 36 > s.length() {
    return false
  }
  for k = 0; k < 36; k = k + 1 {
    let c = s.code_unit_at(pos + k).to_int()
    if k == 8 || k == 13 || k == 18 || k == 23 {
      if c != 45 {
        return false
      }
    } else if !is_ascii_hex(c) {
      return false
    }
  }
  true
}

///|
fn is_page_token_ci_at(s : String, pos : Int) -> Bool {
  if pos + 4 > s.length() {
    return false
  }
  to_lower_ascii_latin1_cp(s.code_unit_at(pos).to_int()) == 112 &&
  to_lower_ascii_latin1_cp(s.code_unit_at(pos + 1).to_int()) == 97 &&
  to_lower_ascii_latin1_cp(s.code_unit_at(pos + 2).to_int()) == 103 &&
  to_lower_ascii_latin1_cp(s.code_unit_at(pos + 3).to_int()) == 101
}

///|
#export_name("pageReferencesInMbt")
pub fn page_references_in_mbt(body : String) -> FixedArray[String] {
  let out : Array[String] = []
  let seen : Map[String, Bool] = Map([])
  let n = body.length()
  let mut i = 0
  while i + 41 <= n && out.length() < 10 {
    let c = body.code_unit_at(i).to_int()
    if (c == 63 || c == 38) &&
      i + 42 <= n &&
      is_page_token_ci_at(body, i + 1) &&
      body.code_unit_at(i + 5).to_int() == 61 &&
      is_uuid_at(body, i + 6) {
      let id = to_lower_str(body.unsafe_substring(start=i + 6, end=i + 42))
      if !seen.contains(id) {
        seen.set(id, true)
        out.push(id)
      }
      i = i + 42
      continue
    }
    if (i == 0 || !is_ascii_word(body.code_unit_at(i - 1).to_int())) &&
      is_page_token_ci_at(body, i) &&
      body.code_unit_at(i + 4).to_int() == 58 &&
      is_uuid_at(body, i + 5) {
      let id = to_lower_str(body.unsafe_substring(start=i + 5, end=i + 41))
      if !seen.contains(id) {
        seen.set(id, true)
        out.push(id)
      }
      i = i + 41
      continue
    }
    i = i + 1
  }
  FixedArray::from_array(out)
}

///|
#export_name("pageReferenceTokenMbt")
pub fn page_reference_token_mbt(page_id : String, block_id : String) -> String {
  page_ref_token_internal(page_id, block_id)
}

///|
fn is_block_slug_cp(cp : Int) -> Bool {
  is_unicode_letter_cp(cp) || is_unicode_number_cp(cp) || cp == 95 || cp == 45
}

///|
#export_name("pageReferenceSpansMbt")
pub fn page_reference_spans_mbt(text : String) -> FixedArray[RawPageReferenceSpan] {
  let out : Array[RawPageReferenceSpan] = []
  let n = text.length()
  let mut i = 0
  while i + 41 <= n {
    if (i == 0 || !is_ascii_word(text.code_unit_at(i - 1).to_int())) &&
      is_page_token_ci_at(text, i) &&
      text.code_unit_at(i + 4).to_int() == 58 &&
      is_uuid_at(text, i + 5) {
      let start = i
      let page_id = to_lower_str(text.unsafe_substring(start=i + 5, end=i + 41))
      let mut pos = i + 41
      let mut block_id : String? = None
      if pos < n && text.code_unit_at(pos).to_int() == 35 {
        let slug_start = pos + 1
        let mut slug_pos = slug_start
        let mut slug_cps = 0
        while slug_pos < n && slug_cps < 180 {
          let (cp, step) = next_code_point(text, slug_pos)
          if !is_block_slug_cp(cp) {
            break
          }
          slug_pos = slug_pos + step
          slug_cps = slug_cps + 1
        }
        if slug_pos > slug_start {
          block_id = Some(text.unsafe_substring(start=slug_start, end=slug_pos))
          pos = slug_pos
        }
      }
      let mut has_rev = false
      let mut rev = 0
      let mut rev_pos = pos
      while rev_pos < n && is_js_ws_code(text.code_unit_at(rev_pos).to_int()) {
        rev_pos = rev_pos + 1
      }
      if rev_pos + 3 < n &&
        text.code_unit_at(rev_pos).to_int() == 40 &&
        to_lower_ascii_latin1_cp(text.code_unit_at(rev_pos + 1).to_int()) == 114 {
        let d_start = rev_pos + 2
        let mut d_pos = d_start
        while d_pos < n && is_ascii_digit(text.code_unit_at(d_pos).to_int()) {
          d_pos = d_pos + 1
        }
        if d_pos > d_start &&
          d_pos < n &&
          text.code_unit_at(d_pos).to_int() == 41 {
          match parse_non_neg_safe_int_str(
            text.unsafe_substring(start=d_start, end=d_pos),
          ) {
            Some(rnum) => {
              has_rev = true
              rev = rnum
              pos = d_pos + 1
            }
            None => ()
          }
        }
      }
      out.push({
        page_id,
        block_id,
        has_revision: has_rev,
        revision: rev,
        start,
        end: pos,
        text: text.unsafe_substring(start~, end=pos),
      })
      i = pos
      continue
    }
    i = i + 1
  }
  FixedArray::from_array(out)
}

///|
fn is_valid_github_owner(s : String) -> Bool {
  let n = s.length()
  if n < 1 || n > 39 {
    return false
  }
  if !is_ascii_alnum(s.code_unit_at(0).to_int()) {
    return false
  }
  for i = 1; i < n; i = i + 1 {
    let c = s.code_unit_at(i).to_int()
    if !is_ascii_alnum(c) && c != 45 {
      return false
    }
  }
  true
}

///|
fn is_valid_github_repo(s : String) -> Bool {
  let n = s.length()
  if n < 1 || n > 100 || s == "." || s == ".." {
    return false
  }
  for i = 0; i < n; i = i + 1 {
    let c = s.code_unit_at(i).to_int()
    if !is_ascii_alnum(c) && c != 46 && c != 95 && c != 45 {
      return false
    }
  }
  true
}

///|
fn is_valid_github_ref(s : String) -> Bool {
  let n = s.length()
  if n < 1 || n > 250 {
    return false
  }
  for i = 0; i < n; i = i + 1 {
    let c = s.code_unit_at(i).to_int()
    if !is_ascii_alnum(c) && c != 46 && c != 95 && c != 47 && c != 45 {
      return false
    }
  }
  let mut pos = 0
  while pos <= n {
    let slash = index_of_code_unit(s, 47, pos)
    let end = if slash < 0 { n } else { slash }
    let part = s.unsafe_substring(start=pos, end~)
    if part.length() == 0 || part == ".." {
      return false
    }
    if slash < 0 {
      break
    }
    pos = slash + 1
  }
  true
}

///|
#export_name("validateGitHubFileRefMbt")
pub fn validate_github_file_ref_mbt(
  owner : String,
  repo : String,
  path_parts : FixedArray[String],
  ref_name : String?,
) -> RawGitHubFileRef? {
  if !is_valid_github_owner(owner) || !is_valid_github_repo(repo) {
    return None
  }
  if path_parts.length() == 0 {
    return None
  }
  let sb = StringBuilder()
  for i = 0; i < path_parts.length(); i = i + 1 {
    let part = path_parts[i]
    if part.length() == 0 || part == "." || part == ".." {
      return None
    }
    for j = 0; j < part.length(); j = j + 1 {
      if part.code_unit_at(j).to_int() < 0x20 {
        return None
      }
    }
    if i > 0 {
      sb.write_char('/')
    }
    sb.write_string(part)
  }
  let joined = sb.to_string()
  if joined.length() > 500 {
    return None
  }
  match ref_name {
    Some(r) => if !is_valid_github_ref(r) { return None }
    None => ()
  }
  Some({ repository: owner + "/" + repo, path: joined, ref_name })
}

///|
#export_name("extractGitHubFileRawLinksMbt")
pub fn extract_github_file_raw_links_mbt(markdown : String) -> FixedArray[String] {
  let out : Array[String] = []
  let scheme = "xmatrix:github-file/"
  for entry in markdown_lines_arr(markdown) {
    if !entry.prose {
      continue
    }
    let line = entry.line
    // Mask inline `...` code spans with spaces (matching line.replace(/`[^`]*`/gu, ...))
    let sb = StringBuilder()
    let n = line.length()
    let mut i = 0
    while i < n {
      if line.code_unit_at(i).to_int() == 96 {
        let close = index_of_code_unit(line, 96, i + 1)
        if close >= 0 {
          for _k = i; _k <= close; _k = _k + 1 {
            sb.write_char(' ')
          }
          i = close + 1
          continue
        }
      }
      sb.write_string(line.unsafe_substring(start=i, end=i + 1))
      i = i + 1
    }
    let masked = sb.to_string()
    let mlen = masked.length()
    let mut pos = 0
    while pos < mlen {
      let at = index_of_str(masked, "](" + scheme, pos)
      if at < 0 {
        break
      }
      let url_start = at + 2
      let mut url_end = url_start + scheme.length()
      while url_end < mlen {
        let c = masked.code_unit_at(url_end).to_int()
        if c == 41 || is_js_ws_code(c) {
          break
        }
        url_end = url_end + 1
      }
      let mut close_pos = url_end
      if close_pos < mlen && is_js_ws_code(masked.code_unit_at(close_pos).to_int()) {
        while close_pos < mlen && is_js_ws_code(masked.code_unit_at(close_pos).to_int()) {
          close_pos = close_pos + 1
        }
        if close_pos < mlen && masked.code_unit_at(close_pos).to_int() == 34 {
          let end_q = index_of_code_unit(masked, 34, close_pos + 1)
          if end_q >= 0 {
            close_pos = end_q + 1
          } else {
            pos = url_end
            continue
          }
        }
      }
      if close_pos < mlen &&
        masked.code_unit_at(close_pos).to_int() == 41 &&
        url_end > url_start + scheme.length() {
        out.push(masked.unsafe_substring(start=url_start, end=url_end))
        pos = close_pos + 1
      } else {
        pos = url_start + scheme.length()
      }
    }
  }
  FixedArray::from_array(out)
}

///|
fn is_sha256_hex(s : String) -> Bool {
  if s.length() != 64 {
    return false
  }
  for i = 0; i < 64; i = i + 1 {
    if !is_ascii_lower_hex(s.code_unit_at(i).to_int()) {
      return false
    }
  }
  true
}

///|
fn parse_hash_dot_ext(file : String) -> (String, String)? {
  let n = file.length()
  if n < 67 || n > 70 || file.code_unit_at(64).to_int() != 46 {
    return None
  }
  for i = 0; i < 64; i = i + 1 {
    if !is_ascii_lower_hex(file.code_unit_at(i).to_int()) {
      return None
    }
  }
  for i = 65; i < n; i = i + 1 {
    let c = file.code_unit_at(i).to_int()
    if !(is_ascii_digit(c) || (c >= 97 && c <= 122)) {
      return None
    }
  }
  Some(
    (
      file.unsafe_substring(start=0, end=64),
      file.unsafe_substring(start=65, end=n),
    ),
  )
}

///|
fn page_file_mime_for_ext(ext : String) -> String? {
  match ext {
    "pdf" => Some("application/pdf")
    "txt" => Some("text/plain")
    "md" => Some("text/markdown")
    "csv" => Some("text/csv")
    "json" => Some("application/json")
    "zip" => Some("application/zip")
    "mp3" => Some("audio/mpeg")
    "m4a" => Some("audio/mp4")
    "aac" => Some("audio/aac")
    "wav" => Some("audio/wav")
    "flac" => Some("audio/flac")
    "ogg" => Some("audio/ogg")
    "weba" => Some("audio/webm")
    "doc" => Some("application/msword")
    "docx" =>
      Some(
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      )
    "xls" => Some("application/vnd.ms-excel")
    "xlsx" =>
      Some("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")
    "ppt" => Some("application/vnd.ms-powerpoint")
    "pptx" =>
      Some(
        "application/vnd.openxmlformats-officedocument.presentationml.presentation",
      )
    "bin" => Some("application/octet-stream")
    _ => None
  }
}

///|
fn page_file_ext_for_bare_mime(bare : String) -> String? {
  match bare {
    "application/pdf" => Some("pdf")
    "text/plain" => Some("txt")
    "text/markdown" => Some("md")
    "text/csv" => Some("csv")
    "application/json" => Some("json")
    "application/zip" => Some("zip")
    "audio/mpeg" => Some("mp3")
    "audio/mp4" => Some("m4a")
    "audio/aac" => Some("aac")
    "audio/wav" => Some("wav")
    "audio/flac" => Some("flac")
    "audio/ogg" => Some("ogg")
    "audio/webm" => Some("weba")
    "application/msword" => Some("doc")
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document" =>
      Some("docx")
    "application/vnd.ms-excel" => Some("xls")
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" =>
      Some("xlsx")
    "application/vnd.ms-powerpoint" => Some("ppt")
    "application/vnd.openxmlformats-officedocument.presentationml.presentation" =>
      Some("pptx")
    "application/octet-stream" => Some("bin")
    _ => None
  }
}

///|
#export_name("pageFileEntryMbt")
pub fn page_file_entry_mbt(file : String) -> RawPageFileAttachment? {
  match parse_hash_dot_ext(file) {
    None => None
    Some((hash, ext)) =>
      match page_file_mime_for_ext(ext) {
        None => None
        Some(mime_type) => Some({ file, content_hash: hash, mime_type })
      }
  }
}

///|
#export_name("pageFileReferenceMbt")
pub fn page_file_reference_mbt(
  scheme : String,
  content_hash : String,
  mime_type : String,
  filename : String,
  ext_from_mime_helper : String,
) -> String? {
  if !is_sha256_hex(content_hash) {
    return None
  }
  let trimmed_name = trim_js_ws(filename)
  let mut dot = -1
  let mut k = trimmed_name.length() - 1
  while k >= 0 {
    if trimmed_name.code_unit_at(k).to_int() == 46 {
      dot = k
      break
    }
    k = k - 1
  }
  if dot >= 0 {
    let ext_raw = to_lower_str(
      trimmed_name.unsafe_substring(start=dot + 1, end=trimmed_name.length()),
    )
    if ext_raw.length() >= 2 && ext_raw.length() <= 5 {
      let mut all_valid = true
      for j = 0; j < ext_raw.length(); j = j + 1 {
        let c = ext_raw.code_unit_at(j).to_int()
        if !(is_ascii_digit(c) || (c >= 97 && c <= 122)) {
          all_valid = false
          break
        }
      }
      if all_valid && !(page_file_mime_for_ext(ext_raw) is None) {
        return Some(scheme + content_hash + "." + ext_raw)
      }
    }
  }
  if ext_from_mime_helper.length() > 0 &&
    !(page_file_mime_for_ext(ext_from_mime_helper) is None) {
    return Some(scheme + content_hash + "." + ext_from_mime_helper)
  }
  let semi = index_of_code_unit(mime_type, 59, 0)
  let bare_raw = if semi >= 0 {
    mime_type.unsafe_substring(start=0, end=semi)
  } else {
    mime_type
  }
  let bare = to_lower_str(trim_js_ws(bare_raw))
  match page_file_ext_for_bare_mime(bare) {
    Some(ext) => Some(scheme + content_hash + "." + ext)
    None => Some(scheme + content_hash + ".bin")
  }
}

///|
#export_name("extractSchemeHashFilesMbt")
pub fn extract_scheme_hash_files_mbt(
  markdown : String,
  scheme : String,
) -> FixedArray[String] {
  let out : Array[String] = []
  let seen : Map[String, Bool] = Map([])
  let n = markdown.length()
  let slen = scheme.length()
  let mut pos = 0
  while pos < n {
    let at = index_of_str(markdown, scheme, pos)
    if at < 0 {
      break
    }
    let f_start = at + slen
    if f_start + 67 <= n {
      let mut f_end = f_start + 65
      while f_end < n && f_end < f_start + 70 {
        let c = markdown.code_unit_at(f_end).to_int()
        if is_ascii_digit(c) || (c >= 97 && c <= 122) {
          f_end = f_end + 1
        } else {
          break
        }
      }
      let cand = markdown.unsafe_substring(start=f_start, end=f_end)
      match parse_hash_dot_ext(cand) {
        Some(_) => {
          if !seen.contains(cand) {
            seen.set(cand, true)
            out.push(cand)
          }
          pos = f_end
          continue
        }
        None => ()
      }
    }
    pos = f_start
  }
  FixedArray::from_array(out)
}

///|
#export_name("parseHashDotExtMbt")
pub fn parse_hash_dot_ext_mbt(file : String) -> RawPageMedia? {
  match parse_hash_dot_ext(file) {
    None => None
    Some((hash, ext)) =>
      Some({ file, content_hash: hash, mime_type: ext, video: false })
  }
}

///|
#export_name("isSha256HexMbt")
pub fn is_sha256_hex_mbt(s : String) -> Bool {
  is_sha256_hex(s)
}

///|
const DUP_MIN_BASE_CHARS : Int = 2048

///|
const DUP_MIN_LINE_CHARS : Int = 20

///|
const DUP_MIN_UNIQUE_LINES : Int = 8

///|
#export_name("isDuplicatedFullPageCorruptionMbt")
pub fn is_duplicated_full_page_corruption_mbt(
  base : String,
  live : String,
) -> Bool {
  let min_live = (base.length().to_double() * 1.75).floor().to_int()
  if base.length() < DUP_MIN_BASE_CHARS || live.length() < min_live {
    return false
  }
  let base_counts : Map[String, Int] = Map([])
  let base_order : Array[String] = []
  for raw in split_lines_crlf(base) {
    let line = trim_js_ws(raw)
    if line.length() < DUP_MIN_LINE_CHARS {
      continue
    }
    match base_counts.get(line) {
      Some(c) => base_counts.set(line, c + 1)
      None => {
        base_order.push(line)
        base_counts.set(line, 1)
      }
    }
  }
  let unique_lines : Array[String] = []
  for line in base_order {
    match base_counts.get(line) {
      Some(1) => unique_lines.push(line)
      _ => ()
    }
  }
  if unique_lines.length() < DUP_MIN_UNIQUE_LINES {
    return false
  }
  let live_counts : Map[String, Int] = Map([])
  for raw in split_lines_crlf(live) {
    let line = trim_js_ws(raw)
    if line.length() < DUP_MIN_LINE_CHARS || !base_counts.contains(line) {
      continue
    }
    let c = match live_counts.get(line) {
      Some(v) => v
      None => 0
    }
    live_counts.set(line, c + 1)
  }
  let mut duplicated = 0
  for line in unique_lines {
    match live_counts.get(line) {
      Some(c) => if c >= 2 { duplicated = duplicated + 1 }
      None => ()
    }
  }
  duplicated * 5 >= unique_lines.length() * 4
}
