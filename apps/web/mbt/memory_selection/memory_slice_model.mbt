///| Memory section slicing, prose block splitting, focus matching, lossless
/// save payload splicing, server-body reconciliation, heading stripping,
/// and resting transclusion preview compaction.

///|
let msm_default_section_slice_max_blocks : Int = 6

///|
let msm_default_focused_slice_max_blocks : Int = 5

///|
let msm_default_focused_context_blocks : Int = 1

///|
let msm_max_slice_soft_chars : Int = 1600

///|
let msm_compact_preview_char_limit : Int = 140

///|
pub(all) struct MbtSectionProseBlock {
  start : Int
  end : Int
  text : String
}

///|
pub(all) struct MbtTextRange {
  start : Int
  end : Int
}

///|
pub(all) struct MbtDiffFocusEntry {
  blockId : String
  kind : String
  plainText : String
}

///|
pub(all) struct MbtMemorySectionSlice {
  sectionId : String?
  sectionTitle : String?
  headingLine : String?
  headingIncludedInEdit : Bool
  markdown : String
  editableMarkdown : String
  sectionStart : Int
  sectionEnd : Int
  sliceStart : Int
  sliceEnd : Int
  omittedBefore : Int
  omittedAfter : Int
  isPartialPage : Bool
  isEmptyBody : Bool
}

///|
pub(all) struct MbtSliceWindowPrep {
  ready : Bool
  isEmptyBody : Bool
  emptySlice : MbtMemorySectionSlice?
  proseBlocks : FixedArray[MbtSectionProseBlock]
  headingLine : String?
  blockCount : Int
  focusStart : Int
  focusEnd : Int
  contextBlocks : Int
  maxBlocks : Int
}

///|
pub(all) struct MbtSliceSavePayload {
  sectionId : String?
  body : String
}

///|
pub(all) struct MbtAdvanceSliceResult {
  payload : MbtSliceSavePayload
  nextPageBody : String
  nextSlice : MbtMemorySectionSlice
}

///|
pub(all) struct MbtEditedGlimpseInput {
  blockId : String
  section : String
  kind : String
  lineText : String
}

///|
pub(all) struct MbtEditedMemorySliceTarget {
  blockId : String
  sectionTitle : String?
  focusTexts : FixedArray[String]
  hasNonRemoval : Bool
}

///|
pub(all) struct MbtCompactPreviewResult {
  text : String
  truncated : Bool
}

///|
fn msm_is_heading_line(line : String) -> Bool {
  let len = line.length()
  let mut i = 0
  while i < len && i < 3 && line.code_unit_at(i).to_int() == 32 {
    i = i + 1
  }
  let mut hashes = 0
  while i + hashes < len &&
    hashes < 6 &&
    line.code_unit_at(i + hashes).to_int() == 35 {
    hashes = hashes + 1
  }
  if hashes == 0 {
    return false
  }
  let after = i + hashes
  after == len ||
  line.code_unit_at(after).to_int() == 32 ||
  line.code_unit_at(after).to_int() == 9
}

///|
fn msm_parse_fence_open(line : String) -> (Int, Int) {
  let len = line.length()
  let mut i = 0
  while i < len && i < 3 && line.code_unit_at(i).to_int() == 32 {
    i = i + 1
  }
  if i >= len {
    return (0, 0)
  }
  let ch = line.code_unit_at(i).to_int()
  if ch != 96 && ch != 126 {
    return (0, 0)
  }
  let mut count = 0
  while i + count < len && line.code_unit_at(i + count).to_int() == ch {
    count = count + 1
  }
  if count >= 3 {
    (ch, count)
  } else {
    (0, 0)
  }
}

///|
fn msm_is_fence_close(line : String, fchar : Int, flen : Int) -> Bool {
  let len = line.length()
  let mut i = 0
  while i < len && i < 3 && line.code_unit_at(i).to_int() == 32 {
    i = i + 1
  }
  let mut count = 0
  while i + count < len && line.code_unit_at(i + count).to_int() == fchar {
    count = count + 1
  }
  if count < flen {
    return false
  }
  for j = i + count; j < len; j = j + 1 {
    let cu = line.code_unit_at(j).to_int()
    if cu != 32 && cu != 9 {
      return false
    }
  }
  true
}

///|
fn msm_is_top_level_list_item(line : String) -> Bool {
  let len = line.length()
  let mut i = 0
  if i < len && line.code_unit_at(i).to_int() == 32 {
    i = 1
  }
  if i >= len {
    return false
  }
  let cu = line.code_unit_at(i).to_int()
  if cu == 45 || cu == 42 || cu == 43 {
    let next = i + 1
    return next < len &&
      (
        line.code_unit_at(next).to_int() == 32 ||
        line.code_unit_at(next).to_int() == 9
      )
  }
  if is_ascii_digit_cu(cu) {
    let mut j = i
    while j < len && is_ascii_digit_cu(line.code_unit_at(j).to_int()) {
      j = j + 1
    }
    if j < len {
      let sep = line.code_unit_at(j).to_int()
      if (sep == 46 || sep == 41) && j + 1 < len {
        let ws = line.code_unit_at(j + 1).to_int()
        return ws == 32 || ws == 9
      }
    }
  }
  false
}

///|
fn msm_is_table_row(line : String) -> Bool {
  let len = line.length()
  let mut i = 0
  while i < len && i < 3 && line.code_unit_at(i).to_int() == 32 {
    i = i + 1
  }
  if i >= len || line.code_unit_at(i).to_int() != 124 {
    return false
  }
  let mut end = len
  while end > i {
    let cu = line.code_unit_at(end - 1).to_int()
    if cu == 32 || cu == 9 {
      end = end - 1
    } else {
      break
    }
  }
  end > i + 1 && line.code_unit_at(end - 1).to_int() == 124
}

///|
fn msm_is_indented_continuation(line : String) -> Bool {
  let len = line.length()
  if len == 0 {
    return false
  }
  let c0 = line.code_unit_at(0).to_int()
  if c0 == 9 {
    return true
  }
  len >= 2 &&
  (c0 == 32 || c0 == 9) &&
  (
    line.code_unit_at(1).to_int() == 32 ||
    line.code_unit_at(1).to_int() == 9
  )
}

///|
fn msm_strip_md_links(s : String) -> String {
  let len = s.length()
  let buf = StringBuilder()
  let mut i = 0
  while i < len {
    let cu = s.code_unit_at(i).to_int()
    let bracket_pos = if cu == 33 &&
      i + 1 < len &&
      s.code_unit_at(i + 1).to_int() == 91 {
      i + 1
    } else if cu == 91 {
      i
    } else {
      -1
    }
    if bracket_pos >= 0 {
      let mut close_b = bracket_pos + 1
      let mut valid_label = false
      while close_b < len {
        let c = s.code_unit_at(close_b).to_int()
        if c == 91 {
          break
        }
        if c == 93 {
          valid_label = true
          break
        }
        close_b = close_b + 1
      }
      if valid_label &&
        close_b + 1 < len &&
        s.code_unit_at(close_b + 1).to_int() == 40 {
        let mut close_p = close_b + 2
        let mut valid_url = false
        while close_p < len {
          let c = s.code_unit_at(close_p).to_int()
          if c == 40 {
            break
          }
          if c == 41 {
            valid_url = true
            break
          }
          close_p = close_p + 1
        }
        if valid_url {
          buf.write_string(s.unsafe_substring(start=bracket_pos + 1, end=close_b))
          i = close_p + 1
          continue
        }
      }
    }
    buf.write_string(s.unsafe_substring(start=i, end=i + 1))
    i = i + 1
  }
  buf.to_string()
}

///|
fn msm_strip_line_list_markers(s : String) -> String {
  let len = s.length()
  let buf = StringBuilder()
  let mut i = 0
  while i < len {
    let at_line_start = i == 0 || s.code_unit_at(i - 1).to_int() == 10
    if at_line_start {
      let mut j = i
      while j < len &&
        (s.code_unit_at(j).to_int() == 32 || s.code_unit_at(j).to_int() == 9) {
        j = j + 1
      }
      let mut marker_end = -1
      if j < len {
        let cu = s.code_unit_at(j).to_int()
        if cu == 45 || cu == 42 || cu == 43 {
          marker_end = j + 1
        } else if is_ascii_digit_cu(cu) {
          let mut d = j
          while d < len && is_ascii_digit_cu(s.code_unit_at(d).to_int()) {
            d = d + 1
          }
          if d < len &&
            (s.code_unit_at(d).to_int() == 46 || s.code_unit_at(d).to_int() == 41) {
            marker_end = d + 1
          }
        }
      }
      if marker_end > 0 && marker_end < len {
        let mut ws_end = marker_end
        while ws_end < len &&
          (
            s.code_unit_at(ws_end).to_int() == 32 ||
            s.code_unit_at(ws_end).to_int() == 9
          ) {
          ws_end = ws_end + 1
        }
        if ws_end > marker_end {
          buf.write_char(' ')
          i = ws_end
          continue
        }
      }
    }
    buf.write_string(s.unsafe_substring(start=i, end=i + 1))
    i = i + 1
  }
  buf.to_string()
}

///|
#export_name("msmNormalizeMemoryMatchText")
pub fn msm_normalize_memory_match_text(text : String) -> String {
  // 1. Strip backticks
  let s1_buf = StringBuilder()
  for i = 0; i < text.length(); i = i + 1 {
    if text.code_unit_at(i).to_int() != 96 {
      s1_buf.write_string(text.unsafe_substring(start=i, end=i + 1))
    }
  }
  // 2. Replace markdown links/images with label
  let s2 = msm_strip_md_links(s1_buf.to_string())
  // 3. Replace leading list item markers on each line with space
  let s3 = msm_strip_line_list_markers(s2)
  // 4-6. Strip [*_~], replace [>#] with space, collapse whitespace, trim, lowercase
  let out = StringBuilder()
  let mut in_ws = false
  for i = 0; i < s3.length(); i = i + 1 {
    let cu = s3.code_unit_at(i).to_int()
    if cu == 42 || cu == 95 || cu == 126 {
      continue
    }
    if cu == 62 || cu == 35 || is_js_ws_cu(cu) {
      if !in_ws {
        out.write_char(' ')
        in_ws = true
      }
    } else {
      out.write_string(s3.unsafe_substring(start=i, end=i + 1))
      in_ws = false
    }
  }
  to_ascii_lower(trim_ws(out.to_string()))
}

///|
#export_name("msmSplitSectionProseBlocks")
pub fn msm_split_section_prose_blocks(
  full_body : String,
  body_start : Int,
  body_end : Int,
) -> FixedArray[MbtSectionProseBlock] {
  let clamped_start = if body_start < 0 { 0 } else { body_start }
  let clamped_end = if body_end > full_body.length() {
    full_body.length()
  } else {
    body_end
  }
  if clamped_start >= clamped_end {
    return []
  }

  let blocks : Array[MbtSectionProseBlock] = []
  let mut cursor = clamped_start
  let mut current_start = -1
  let mut current_end = clamped_start
  // 0=none, 1=prose, 2=list, 3=table, 4=fence
  let mut current_kind = 0
  let mut fence_char = 0
  let mut fence_len = 0

  let flush = fn() {
    if current_start >= 0 && current_end > current_start {
      let text = trim_end_ws(
        full_body.unsafe_substring(start=current_start, end=current_end),
      )
      if text.length() > 0 {
        blocks.push({
          start: current_start,
          end: current_start + text.length(),
          text,
        })
      }
    }
    current_start = -1
    current_kind = 0
  }

  while cursor < clamped_end {
    let line_start = cursor
    let mut line_end = cursor
    while line_end < clamped_end && full_body.code_unit_at(line_end).to_int() != 10 {
      line_end = line_end + 1
    }
    if line_end < clamped_end {
      line_end = line_end + 1
    }
    cursor = line_end

    let mut no_nl_end = line_end
    if no_nl_end > line_start &&
      full_body.code_unit_at(no_nl_end - 1).to_int() == 10 {
      no_nl_end = no_nl_end - 1
    }
    if no_nl_end > line_start &&
      full_body.code_unit_at(no_nl_end - 1).to_int() == 13 {
      no_nl_end = no_nl_end - 1
    }
    let line_no_nl = full_body.unsafe_substring(start=line_start, end=no_nl_end)
    let trimmed = trim_ws(line_no_nl)

    if current_kind == 4 {
      current_end = line_end
      if msm_is_fence_close(line_no_nl, fence_char, fence_len) {
        flush()
      }
      continue
    }

    if trimmed.length() == 0 {
      flush()
      continue
    }

    let (fc, fl) = msm_parse_fence_open(line_no_nl)
    if fc != 0 {
      flush()
      current_start = line_start
      current_end = line_end
      current_kind = 4
      fence_char = fc
      fence_len = fl
      continue
    }

    if msm_is_heading_line(line_no_nl) {
      flush()
      current_start = line_start
      current_end = line_end
      current_kind = 1
      flush()
      continue
    }

    if msm_is_table_row(line_no_nl) {
      if current_kind != 3 {
        flush()
        current_start = line_start
        current_kind = 3
      }
      current_end = line_end
      continue
    }

    if msm_is_top_level_list_item(line_no_nl) {
      flush()
      current_start = line_start
      current_end = line_end
      current_kind = 2
      continue
    }

    if current_kind == 2 {
      if msm_is_indented_continuation(line_no_nl) {
        current_end = line_end
        continue
      }
      flush()
    } else if current_kind == 3 {
      flush()
    }

    if current_start < 0 {
      current_start = line_start
      current_kind = 1
    }
    current_end = line_end
  }

  flush()
  FixedArray::from_array(blocks)
}

///|
fn msm_find_focus_block_range(
  prose_blocks : FixedArray[MbtSectionProseBlock],
  focus_texts : FixedArray[String],
) -> (Bool, Int, Int) {
  let needles : Array[String] = []
  for i = 0; i < focus_texts.length(); i = i + 1 {
    let n = msm_normalize_memory_match_text(focus_texts[i])
    if n.length() >= 3 {
      needles.push(n)
    }
  }
  if needles.length() == 0 {
    return (false, 0, 0)
  }
  let mut first = -1
  let mut last = -1
  for i = 0; i < prose_blocks.length(); i = i + 1 {
    let haystack = msm_normalize_memory_match_text(prose_blocks[i].text)
    if haystack.length() == 0 {
      continue
    }
    let mut matched = false
    for j = 0; j < needles.length(); j = j + 1 {
      let needle = needles[j]
      if str_contains(haystack, needle) ||
        (haystack.length() >= 12 && str_contains(needle, haystack)) {
        matched = true
        break
      }
    }
    if matched {
      if first < 0 {
        first = i
      }
      last = i
    }
  }
  if first < 0 {
    (false, 0, 0)
  } else {
    (true, first, last)
  }
}

///|
#export_name("msmFindMemoryProseBlockRange")
pub fn msm_find_memory_prose_block_range(
  markdown : String,
  query_text : String,
) -> MbtTextRange? {
  let needle = msm_normalize_memory_match_text(query_text)
  if markdown.length() == 0 || needle.length() < 2 {
    return None
  }
  let prose_blocks = msm_split_section_prose_blocks(
    markdown,
    0,
    markdown.length(),
  )
  if prose_blocks.length() == 0 {
    return None
  }
  let mut has_best = false
  let mut best_start = 0
  let mut best_end = 0
  let mut best_score = 0.0
  for i = 0; i < prose_blocks.length(); i = i + 1 {
    let block = prose_blocks[i]
    let haystack = msm_normalize_memory_match_text(block.text)
    if haystack.length() == 0 {
      continue
    }
    if haystack == needle {
      return Some({ start: block.start, end: block.end })
    }
    let mut score = 0.0
    if str_contains(haystack, needle) {
      let denom = if haystack.length() > 1 { haystack.length() } else { 1 }
      score = 100.0 + needle.length().to_double() / denom.to_double()
    } else if haystack.length() >= 12 && str_contains(needle, haystack) {
      let denom = if needle.length() > 1 { needle.length() } else { 1 }
      score = 80.0 + haystack.length().to_double() / denom.to_double()
    }
    if score > 0.0 && (!has_best || score > best_score) {
      has_best = true
      best_start = block.start
      best_end = block.end
      best_score = score
    }
  }
  if has_best {
    Some({ start: best_start, end: best_end })
  } else {
    None
  }
}

///|
#export_name("msmResolveDiffFocusTexts")
pub fn msm_resolve_diff_focus_texts(
  entries : FixedArray[MbtDiffFocusEntry],
  has_target_section : Bool,
  target_section_id : String,
  has_clicked_index : Bool,
  clicked_index : Int,
) -> FixedArray[String] {
  if has_clicked_index &&
    clicked_index >= 0 &&
    clicked_index < entries.length() {
    let clicked = entries[clicked_index]
    if clicked.kind != "removed" {
      let txt = trim_ws(clicked.plainText)
      if txt.length() > 0 {
        return [txt]
      }
    }
  }
  let expected = if has_target_section { target_section_id } else { "" }
  let out : Array[String] = []
  for i = 0; i < entries.length(); i = i + 1 {
    let e = entries[i]
    if e.blockId == expected && e.kind != "removed" {
      let txt = trim_ws(e.plainText)
      if txt.length() > 0 {
        out.push(txt)
      }
    }
  }
  FixedArray::from_array(out)
}

///|
fn msm_cap_max_blocks_by_char_budget(
  prose_blocks : FixedArray[MbtSectionProseBlock],
  focus_start : Int,
  focus_end : Int,
  requested_max_blocks : Int,
) -> Int {
  let focus_span = focus_end - focus_start + 1
  let min_cap = if requested_max_blocks < focus_span {
    requested_max_blocks
  } else {
    focus_span
  }
  let min_required = if min_cap > 1 { min_cap } else { 1 }
  let mut total_chars = 0
  let mut count = 0
  let mut i = focus_start
  while i < prose_blocks.length() && count < requested_max_blocks {
    let len = prose_blocks[i].text.length()
    if count >= min_required && total_chars + len > msm_max_slice_soft_chars {
      break
    }
    total_chars = total_chars + len
    count = count + 1
    i = i + 1
  }
  let capped = if requested_max_blocks < count {
    requested_max_blocks
  } else {
    count
  }
  if capped > 1 { capped } else { 1 }
}

///|
#export_name("msmPrepareSectionSlice")
pub fn msm_prepare_section_slice(
  body : String,
  is_preamble : Bool,
  block_id : String,
  block_title : String,
  block_depth : Int,
  block_start : Int,
  block_end : Int,
  section_start : Int,
  section_end : Int,
  focus_texts : FixedArray[String],
  has_max_blocks : Bool,
  max_blocks : Int,
  has_context_blocks : Bool,
  context_blocks : Int,
) -> MbtSliceWindowPrep {
  let trimmed_full_len = trim_end_ws(body).length()
  if is_preamble {
    let prose_blocks = msm_split_section_prose_blocks(body, block_start, block_end)
    if prose_blocks.length() == 0 {
      return {
        ready: false,
        isEmptyBody: false,
        emptySlice: None,
        proseBlocks: [],
        headingLine: None,
        blockCount: 0,
        focusStart: 0,
        focusEnd: 0,
        contextBlocks: 0,
        maxBlocks: 0,
      }
    }
    let (has_focus, f_start, f_end) = if focus_texts.length() > 0 {
      msm_find_focus_block_range(prose_blocks, focus_texts)
    } else {
      (false, 0, 0)
    }
    let base_max = if has_max_blocks {
      max_blocks
    } else if has_focus {
      msm_default_focused_slice_max_blocks
    } else {
      msm_default_section_slice_max_blocks
    }
    let eff_max = msm_cap_max_blocks_by_char_budget(
      prose_blocks,
      f_start,
      f_end,
      base_max,
    )
    let ctx_blocks = if has_context_blocks {
      context_blocks
    } else if has_focus {
      msm_default_focused_context_blocks
    } else {
      eff_max
    }
    return {
      ready: true,
      isEmptyBody: false,
      emptySlice: None,
      proseBlocks: prose_blocks,
      headingLine: None,
      blockCount: prose_blocks.length(),
      focusStart: f_start,
      focusEnd: f_end,
      contextBlocks: ctx_blocks,
      maxBlocks: eff_max,
    }
  }

  let raw_heading_block = body.unsafe_substring(start=block_start, end=block_end)
  let nl_in_block = str_index_of(raw_heading_block, "\n", 0)
  let heading_line_end = if nl_in_block >= 0 {
    block_start + nl_in_block + 1
  } else {
    block_end
  }
  let mut first_end = heading_line_end
  if first_end > block_start && body.code_unit_at(first_end - 1).to_int() == 10 {
    first_end = first_end - 1
  }
  if first_end > block_start && body.code_unit_at(first_end - 1).to_int() == 13 {
    first_end = first_end - 1
  }
  let first_line = body.unsafe_substring(start=block_start, end=first_end)
  let heading_line : String? = if msm_is_heading_line(first_line) {
    Some(first_line)
  } else {
    None
  }

  let mut prose_blocks = msm_split_section_prose_blocks(
    body,
    heading_line_end,
    block_end,
  )
  if prose_blocks.length() == 0 &&
    block_depth >= 2 &&
    section_end > block_end &&
    focus_texts.length() == 0 {
    prose_blocks = msm_split_section_prose_blocks(
      body,
      heading_line_end,
      section_end,
    )
  }

  if prose_blocks.length() == 0 {
    let heading_only = trim_end_ws(
      body.unsafe_substring(start=block_start, end=block_end),
    )
    let slice_end = block_start + heading_only.length()
    return {
      ready: true,
      isEmptyBody: true,
      emptySlice: Some({
        sectionId: Some(block_id),
        sectionTitle: Some(block_title),
        headingLine: heading_line,
        headingIncludedInEdit: true,
        markdown: heading_only,
        editableMarkdown: heading_only,
        sectionStart: section_start,
        sectionEnd: section_end,
        sliceStart: block_start,
        sliceEnd: slice_end,
        omittedBefore: 0,
        omittedAfter: 0,
        isPartialPage: section_start > 0 || slice_end < trimmed_full_len,
        isEmptyBody: true,
      }),
      proseBlocks: [],
      headingLine: heading_line,
      blockCount: 0,
      focusStart: 0,
      focusEnd: 0,
      contextBlocks: 0,
      maxBlocks: 0,
    }
  }

  let (has_focus, f_start, f_end) = if focus_texts.length() > 0 {
    msm_find_focus_block_range(prose_blocks, focus_texts)
  } else {
    (false, 0, 0)
  }
  let base_max = if has_max_blocks {
    max_blocks
  } else if has_focus {
    msm_default_focused_slice_max_blocks
  } else {
    msm_default_section_slice_max_blocks
  }
  let eff_max = msm_cap_max_blocks_by_char_budget(
    prose_blocks,
    f_start,
    f_end,
    base_max,
  )
  let ctx_blocks = if has_context_blocks {
    context_blocks
  } else if has_focus {
    msm_default_focused_context_blocks
  } else {
    eff_max
  }
  {
    ready: true,
    isEmptyBody: false,
    emptySlice: None,
    proseBlocks: prose_blocks,
    headingLine: heading_line,
    blockCount: prose_blocks.length(),
    focusStart: f_start,
    focusEnd: f_end,
    contextBlocks: ctx_blocks,
    maxBlocks: eff_max,
  }
}

///|
#export_name("msmFinalizeSectionSlice")
pub fn msm_finalize_section_slice(
  body : String,
  is_preamble : Bool,
  block_id : String,
  block_title : String,
  block_start : Int,
  section_start : Int,
  section_end : Int,
  heading_line : String?,
  prose_blocks : FixedArray[MbtSectionProseBlock],
  start_block : Int,
  end_block : Int,
  omitted_before : Int,
  omitted_after : Int,
) -> MbtMemorySectionSlice {
  let trimmed_full_len = trim_end_ws(body).length()
  if is_preamble {
    let slice_start = prose_blocks[start_block].start
    let slice_end = prose_blocks[end_block].end
    let slice_text = trim_end_ws(
      body.unsafe_substring(start=slice_start, end=slice_end),
    )
    return {
      sectionId: None,
      sectionTitle: None,
      headingLine: None,
      headingIncludedInEdit: false,
      markdown: slice_text,
      editableMarkdown: slice_text,
      sectionStart: section_start,
      sectionEnd: section_end,
      sliceStart: slice_start,
      sliceEnd: slice_end,
      omittedBefore: omitted_before,
      omittedAfter: omitted_after,
      isPartialPage: slice_start > 0 || slice_end < trimmed_full_len,
      isEmptyBody: false,
    }
  }
  let heading_included = omitted_before == 0
  let slice_start = if heading_included {
    block_start
  } else {
    prose_blocks[start_block].start
  }
  let slice_end = prose_blocks[end_block].end
  let editable = trim_end_ws(
    body.unsafe_substring(start=slice_start, end=slice_end),
  )
  {
    sectionId: Some(block_id),
    sectionTitle: Some(block_title),
    headingLine: heading_line,
    headingIncludedInEdit: heading_included,
    markdown: editable,
    editableMarkdown: editable,
    sectionStart: section_start,
    sectionEnd: section_end,
    sliceStart: slice_start,
    sliceEnd: slice_end,
    omittedBefore: omitted_before,
    omittedAfter: omitted_after,
    isPartialPage: section_start > 0 ||
    slice_end < trimmed_full_len ||
    omitted_before > 0 ||
    omitted_after > 0,
    isEmptyBody: false,
  }
}

///|
#export_name("msmFormatSectionForSave")
pub fn msm_format_section_for_save(
  heading_line : String?,
  edited_text : String,
) -> String {
  let normalized = trim_end_ws(normalize_crlf(edited_text))
  let hline = match heading_line {
    Some(h) if h.length() > 0 => h
    _ => return normalized + "\n"
  }
  let trimmed_start = trim_start_ws(normalized)
  let nl = str_index_of(trimmed_start, "\n", 0)
  let first_line = if nl >= 0 {
    trimmed_start.unsafe_substring(start=0, end=nl)
  } else {
    trimmed_start
  }
  if msm_is_heading_line(first_line) {
    return normalized + "\n"
  }
  if normalized.length() > 0 {
    hline + "\n\n" + normalized + "\n"
  } else {
    hline + "\n"
  }
}

///|
#export_name("msmBuildSavePayload")
pub fn msm_build_save_payload(
  page_body : String,
  slice : MbtMemorySectionSlice,
  edited_text : String,
) -> MbtSliceSavePayload {
  let normalized = trim_end_ws(normalize_crlf(edited_text))
  match slice.sectionId {
    None => {
      let prefix = page_body.unsafe_substring(start=0, end=slice.sliceStart)
      let suffix = page_body.unsafe_substring(
        start=slice.sliceEnd,
        end=page_body.length(),
      )
      let combined = prefix + normalized + suffix
      let body = if combined.length() > 0 &&
        combined.code_unit_at(combined.length() - 1).to_int() == 10 {
        combined
      } else {
        combined + "\n"
      }
      { sectionId: None, body }
    }
    Some(sec_id) =>
      if slice.headingIncludedInEdit {
        let replacement = trim_end_ws(
          msm_format_section_for_save(slice.headingLine, normalized),
        )
        let suffix = trim_end_ws(
          page_body.unsafe_substring(start=slice.sliceEnd, end=slice.sectionEnd),
        )
        let next_section = if trim_ws(suffix).length() > 0 {
          replacement + "\n\n" + trim_start_ws(suffix) + "\n"
        } else {
          replacement + "\n"
        }
        { sectionId: Some(sec_id), body: next_section }
      } else {
        let prefix = page_body.unsafe_substring(
          start=slice.sectionStart,
          end=slice.sliceStart,
        )
        let suffix = page_body.unsafe_substring(
          start=slice.sliceEnd,
          end=slice.sectionEnd,
        )
        let combined = trim_end_ws(prefix + normalized + suffix)
        { sectionId: Some(sec_id), body: combined + "\n" }
      }
  }
}

///|
#export_name("msmAdvanceSliceAfterSave")
pub fn msm_advance_slice_after_save(
  page_body : String,
  slice : MbtMemorySectionSlice,
  edited_text : String,
) -> MbtAdvanceSliceResult {
  let payload = msm_build_save_payload(page_body, slice, edited_text)
  let normalized = trim_end_ws(normalize_crlf(edited_text))
  let replacement = if slice.sectionId is Some(_) && slice.headingIncludedInEdit {
    trim_end_ws(msm_format_section_for_save(slice.headingLine, normalized))
  } else {
    normalized
  }
  let delta = replacement.length() - (slice.sliceEnd - slice.sliceStart)

  match slice.sectionId {
    None =>
      {
        payload,
        nextPageBody: payload.body,
        nextSlice: {
          sectionId: None,
          sectionTitle: slice.sectionTitle,
          headingLine: slice.headingLine,
          headingIncludedInEdit: slice.headingIncludedInEdit,
          markdown: replacement,
          editableMarkdown: replacement,
          sectionStart: slice.sectionStart,
          sectionEnd: slice.sectionEnd + delta,
          sliceStart: slice.sliceStart,
          sliceEnd: slice.sliceStart + replacement.length(),
          omittedBefore: slice.omittedBefore,
          omittedAfter: slice.omittedAfter,
          isPartialPage: slice.isPartialPage,
          isEmptyBody: slice.isEmptyBody,
        },
      }
    Some(_) => {
      let tail = page_body.unsafe_substring(
        start=slice.sectionEnd,
        end=page_body.length(),
      )
      let tail_starts_nl = tail.length() > 0 &&
        tail.code_unit_at(0).to_int() == 10
      let body_ends_2nl = payload.body.length() >= 2 &&
        payload.body.code_unit_at(payload.body.length() - 1).to_int() == 10 &&
        payload.body.code_unit_at(payload.body.length() - 2).to_int() == 10
      let sep = if tail.length() > 0 && !tail_starts_nl && !body_ends_2nl {
        "\n"
      } else {
        ""
      }
      let next_page_body = page_body.unsafe_substring(
          start=0,
          end=slice.sectionStart,
        ) +
        payload.body +
        sep +
        tail
      {
        payload,
        nextPageBody: next_page_body,
        nextSlice: {
          sectionId: slice.sectionId,
          sectionTitle: slice.sectionTitle,
          headingLine: slice.headingLine,
          headingIncludedInEdit: slice.headingIncludedInEdit,
          markdown: replacement,
          editableMarkdown: replacement,
          sectionStart: slice.sectionStart,
          sectionEnd: slice.sectionStart + payload.body.length(),
          sliceStart: slice.sliceStart,
          sliceEnd: slice.sliceStart + replacement.length(),
          omittedBefore: slice.omittedBefore,
          omittedAfter: slice.omittedAfter,
          isPartialPage: slice.isPartialPage,
          isEmptyBody: slice.isEmptyBody,
        },
      }
    }
  }
}

///|
fn msm_closest_substring_index(
  haystack : String,
  needle : String,
  preferred_offset : Int,
) -> Int {
  if needle.length() == 0 {
    return -1
  }
  let mut best = -1
  let mut best_dist = 2147483647
  let mut from = 0
  while from <= haystack.length() - needle.length() {
    let idx = str_index_of(haystack, needle, from)
    if idx < 0 {
      break
    }
    let diff = idx - preferred_offset
    let dist = if diff < 0 { -diff } else { diff }
    if dist < best_dist {
      best = idx
      best_dist = dist
    }
    from = idx + 1
  }
  best
}

///|
fn msm_find_first_heading_offset(body : String) -> Int {
  let len = body.length()
  let mut pos = 0
  while pos < len {
    let mut nl = pos
    while nl < len && body.code_unit_at(nl).to_int() != 10 {
      nl = nl + 1
    }
    let mut line_end = nl
    if line_end > pos && body.code_unit_at(line_end - 1).to_int() == 13 {
      line_end = line_end - 1
    }
    if msm_is_heading_line(body.unsafe_substring(start=pos, end=line_end)) {
      return pos
    }
    pos = nl + 1
  }
  -1
}

///|
#export_name("msmReconcileSlice")
pub fn msm_reconcile_slice(
  server_body : String,
  expected_page_body : String,
  next_slice : MbtMemorySectionSlice,
  has_sec : Bool,
  sec_start : Int,
  sec_end : Int,
) -> MbtMemorySectionSlice? {
  if server_body == expected_page_body {
    return Some(next_slice)
  }
  let needle = next_slice.editableMarkdown
  match next_slice.sectionId {
    Some(_) => {
      if !has_sec {
        return None
      }
      let sec_text = server_body.unsafe_substring(start=sec_start, end=sec_end)
      let pref_diff = next_slice.sliceStart - next_slice.sectionStart
      let preferred_rel = if pref_diff > 0 { pref_diff } else { 0 }
      let rel_idx = msm_closest_substring_index(sec_text, needle, preferred_rel)
      if rel_idx < 0 {
        return None
      }
      Some({
        sectionId: next_slice.sectionId,
        sectionTitle: next_slice.sectionTitle,
        headingLine: next_slice.headingLine,
        headingIncludedInEdit: next_slice.headingIncludedInEdit,
        markdown: next_slice.markdown,
        editableMarkdown: next_slice.editableMarkdown,
        sectionStart: sec_start,
        sectionEnd: sec_end,
        sliceStart: sec_start + rel_idx,
        sliceEnd: sec_start + rel_idx + needle.length(),
        omittedBefore: next_slice.omittedBefore,
        omittedAfter: next_slice.omittedAfter,
        isPartialPage: next_slice.isPartialPage,
        isEmptyBody: next_slice.isEmptyBody,
      })
    }
    None => {
      let idx = msm_closest_substring_index(
        server_body,
        needle,
        next_slice.sliceStart,
      )
      if idx < 0 {
        return None
      }
      let first_heading = msm_find_first_heading_offset(server_body)
      let preamble_end = if first_heading >= 0 {
        first_heading
      } else {
        server_body.length()
      }
      let slice_end = idx + needle.length()
      let sec_end_val = if preamble_end > slice_end {
        preamble_end
      } else {
        slice_end
      }
      Some({
        sectionId: None,
        sectionTitle: next_slice.sectionTitle,
        headingLine: next_slice.headingLine,
        headingIncludedInEdit: next_slice.headingIncludedInEdit,
        markdown: next_slice.markdown,
        editableMarkdown: next_slice.editableMarkdown,
        sectionStart: 0,
        sectionEnd: sec_end_val,
        sliceStart: idx,
        sliceEnd: slice_end,
        omittedBefore: next_slice.omittedBefore,
        omittedAfter: next_slice.omittedAfter,
        isPartialPage: next_slice.isPartialPage,
        isEmptyBody: next_slice.isEmptyBody,
      })
    }
  }
}

///|
#export_name("msmExtractEditedSlices")
pub fn msm_extract_edited_slices(
  glimpses : FixedArray[MbtEditedGlimpseInput],
) -> FixedArray[MbtEditedMemorySliceTarget] {
  let order : Array[String] = []
  let titles : Map[String, String?] = Map([])
  let texts : Map[String, Array[String]] = Map([])
  let non_rem : Map[String, Bool] = Map([])

  for i = 0; i < glimpses.length(); i = i + 1 {
    let g = glimpses[i]
    let key = g.blockId
    if texts.get(key) is None {
      order.push(key)
      titles.set(
        key,
        if g.section.length() > 0 { Some(g.section) } else { None },
      )
      texts.set(key, [])
      non_rem.set(key, false)
    }
    if g.kind != "removed" {
      non_rem.set(key, true)
      let trimmed = trim_ws(g.lineText)
      if trimmed.length() > 0 {
        texts.get(key).unwrap().push(trimmed)
      }
    }
  }

  FixedArray::makei(order.length(), fn(i) {
    let key = order[i]
    {
      blockId: key,
      sectionTitle: titles.get(key).unwrap(),
      focusTexts: FixedArray::from_array(texts.get(key).unwrap()),
      hasNonRemoval: non_rem.get(key).unwrap(),
    }
  })
}

///|
#export_name("msmStripRedundantLeadingHeading")
pub fn msm_strip_redundant_leading_heading(
  markdown : String,
  page_title : String,
  section_title : String?,
) -> String {
  let no_bom = if markdown.length() > 0 &&
    markdown.code_unit_at(0).to_int() == 0xFEFF {
    markdown.unsafe_substring(start=1, end=markdown.length())
  } else {
    markdown
  }
  let trimmed = trim_start_ws(no_bom)
  let len = trimmed.length()
  let mut i = 0
  while i < len && i < 3 && trimmed.code_unit_at(i).to_int() == 32 {
    i = i + 1
  }
  let mut level = 0
  while i + level < len &&
    level < 6 &&
    trimmed.code_unit_at(i + level).to_int() == 35 {
    level = level + 1
  }
  if level == 0 {
    return markdown
  }
  let after_hash = i + level
  let mut ws_end = after_hash
  while ws_end < len &&
    (
      trimmed.code_unit_at(ws_end).to_int() == 32 ||
      trimmed.code_unit_at(ws_end).to_int() == 9
    ) {
    ws_end = ws_end + 1
  }
  if ws_end == after_hash {
    return markdown
  }
  let mut line_end = ws_end
  while line_end < len && trimmed.code_unit_at(line_end).to_int() != 10 {
    line_end = line_end + 1
  }
  let mut content_end = line_end
  if content_end > ws_end &&
    trimmed.code_unit_at(content_end - 1).to_int() == 13 {
    content_end = content_end - 1
  }
  // Strip optional closing ` #+`
  let mut h_end = content_end
  while h_end > ws_end &&
    (
      trimmed.code_unit_at(h_end - 1).to_int() == 32 ||
      trimmed.code_unit_at(h_end - 1).to_int() == 9
    ) {
    h_end = h_end - 1
  }
  let mut trail_hash = h_end
  while trail_hash > ws_end && trimmed.code_unit_at(trail_hash - 1).to_int() == 35 {
    trail_hash = trail_hash - 1
  }
  if trail_hash < h_end &&
    trail_hash > ws_end &&
    (
      trimmed.code_unit_at(trail_hash - 1).to_int() == 32 ||
      trimmed.code_unit_at(trail_hash - 1).to_int() == 9
    ) {
    content_end = trail_hash
  }
  let heading_text = trim_ws(trimmed.unsafe_substring(start=ws_end, end=content_end))
  if heading_text.length() == 0 {
    return markdown
  }
  let expected = match section_title {
    Some(st) if st.length() > 0 => trim_ws(st)
    _ => if level == 1 { trim_ws(page_title) } else { "" }
  }
  if expected.length() == 0 ||
    to_ascii_lower(heading_text) != to_ascii_lower(expected) {
    return markdown
  }
  let mut rem_start = if line_end < len { line_end + 1 } else { len }
  while rem_start < len {
    let cu = trimmed.code_unit_at(rem_start).to_int()
    if cu == 13 || cu == 10 {
      rem_start = rem_start + 1
    } else {
      break
    }
  }
  if rem_start < len {
    trimmed.unsafe_substring(start=rem_start, end=len)
  } else {
    markdown
  }
}

///|
fn msm_is_table_divider_row(trimmed : String) -> Bool {
  let len = trimmed.length()
  if len == 0 {
    return false
  }
  let mut i = if trimmed.code_unit_at(0).to_int() == 124 { 1 } else { 0 }
  let end = if len > 0 && trimmed.code_unit_at(len - 1).to_int() == 124 {
    len - 1
  } else {
    len
  }
  let mut pipes = 0
  let mut seg_len = 0
  while i < end {
    let cu = trimmed.code_unit_at(i).to_int()
    if cu == 124 {
      if seg_len == 0 {
        return false
      }
      pipes = pipes + 1
      seg_len = 0
    } else if is_js_ws_cu(cu) || cu == 58 || cu == 45 {
      seg_len = seg_len + 1
    } else {
      return false
    }
    i = i + 1
  }
  pipes >= 1 && seg_len > 0
}

///|
fn msm_strip_preview_line(trimmed : String) -> String {
  let mut s = trimmed
  // Strip leading heading hashes
  let mut h = 0
  while h < s.length() && h < 6 && s.code_unit_at(h).to_int() == 35 {
    h = h + 1
  }
  if h > 0 && h < s.length() && is_js_ws_cu(s.code_unit_at(h).to_int()) {
    let mut ws = h
    while ws < s.length() && is_js_ws_cu(s.code_unit_at(ws).to_int()) {
      ws = ws + 1
    }
    s = s.unsafe_substring(start=ws, end=s.length())
  }
  // Strip leading list marker
  if s.length() > 0 {
    let c0 = s.code_unit_at(0).to_int()
    let mut after_m = -1
    if c0 == 45 || c0 == 42 || c0 == 43 {
      after_m = 1
    } else if is_ascii_digit_cu(c0) {
      let mut d = 0
      while d < s.length() && is_ascii_digit_cu(s.code_unit_at(d).to_int()) {
        d = d + 1
      }
      if d < s.length() &&
        (s.code_unit_at(d).to_int() == 46 || s.code_unit_at(d).to_int() == 41) {
        after_m = d + 1
      }
    }
    if after_m > 0 &&
      after_m < s.length() &&
      is_js_ws_cu(s.code_unit_at(after_m).to_int()) {
      let mut ws = after_m
      while ws < s.length() && is_js_ws_cu(s.code_unit_at(ws).to_int()) {
        ws = ws + 1
      }
      s = s.unsafe_substring(start=ws, end=s.length())
    }
  }
  // Strip leading `> `
  if s.length() > 0 && s.code_unit_at(0).to_int() == 62 {
    let start = if s.length() > 1 && is_js_ws_cu(s.code_unit_at(1).to_int()) {
      2
    } else {
      1
    }
    s = s.unsafe_substring(start~, end=s.length())
  }
  s = msm_strip_md_links(s)
  // Strip [*_~`], replace `|` with ` · `, collapse ws
  let buf = StringBuilder()
  let mut in_ws = false
  for i = 0; i < s.length(); i = i + 1 {
    let cu = s.code_unit_at(i).to_int()
    if cu == 42 || cu == 95 || cu == 126 || cu == 96 {
      continue
    }
    if cu == 124 {
      if !in_ws {
        buf.write_char(' ')
      }
      buf.write_string("· ")
      in_ws = true
      continue
    }
    if is_js_ws_cu(cu) {
      if !in_ws {
        buf.write_char(' ')
        in_ws = true
      }
    } else {
      buf.write_string(s.unsafe_substring(start=i, end=i + 1))
      in_ws = false
    }
  }
  let mut clean = trim_ws(buf.to_string())
  // Strip leading/trailing `· ` runs
  while clean.length() > 0 && clean.code_unit_at(0).to_int() == 0x00B7 {
    clean = trim_start_ws(clean.unsafe_substring(start=1, end=clean.length()))
  }
  while clean.length() > 0 &&
    clean.code_unit_at(clean.length() - 1).to_int() == 0x00B7 {
    clean = trim_end_ws(clean.unsafe_substring(start=0, end=clean.length() - 1))
  }
  trim_ws(clean)
}

///|
#export_name("msmCompactPreviewText")
pub fn msm_compact_preview_text(markdown : String) -> MbtCompactPreviewResult {
  let raw = trim_ws(normalize_crlf(markdown))
  if raw.length() == 0 {
    return { text: "", truncated: false }
  }
  let raw_lines = split_lines_lf(raw)
  let mut has_block_structure = false
  let mut non_empty_count = 0
  let cleaned_lines : Array[String] = []
  for i = 0; i < raw_lines.length(); i = i + 1 {
    let line = raw_lines[i]
    let (fc, _) = msm_parse_fence_open(line)
    if fc != 0 || msm_is_table_row(line) {
      has_block_structure = true
    }
    let trimmed = trim_ws(line)
    if trimmed.length() > 0 {
      non_empty_count = non_empty_count + 1
    } else {
      continue
    }
    if str_starts_with_at(trimmed, "```", 0) ||
      str_starts_with_at(trimmed, "~~~", 0) {
      continue
    }
    if msm_is_table_divider_row(trimmed) {
      continue
    }
    let stripped = msm_strip_preview_line(trimmed)
    if stripped.length() > 0 {
      cleaned_lines.push(stripped)
    }
  }
  let joined = StringBuilder()
  for i = 0; i < cleaned_lines.length(); i = i + 1 {
    if i > 0 {
      joined.write_string(" · ")
    }
    joined.write_string(cleaned_lines[i])
  }
  // Collapse whitespace
  let jstr = joined.to_string()
  let out = StringBuilder()
  let mut in_ws = false
  for i = 0; i < jstr.length(); i = i + 1 {
    let cu = jstr.code_unit_at(i).to_int()
    if is_js_ws_cu(cu) {
      if !in_ws {
        out.write_char(' ')
        in_ws = true
      }
    } else {
      out.write_string(jstr.unsafe_substring(start=i, end=i + 1))
      in_ws = false
    }
  }
  let text = trim_ws(out.to_string())
  let truncated = has_block_structure ||
    non_empty_count > 2 ||
    text.length() > msm_compact_preview_char_limit
  { text, truncated }
}
