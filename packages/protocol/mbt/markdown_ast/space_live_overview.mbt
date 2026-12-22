///|
let live_overview_created_by : String = "xmatrix-live-overview"

///|
let max_live_overview_document_blocks : Int = 12

///|
pub(all) struct RawLiveOverviewSourceBlock {
  message_id : String
  body : String
  is_quiet : Bool
  has_sent_at : Bool
  sent_at : String
  has_edited_at : Bool
  edited_at : String
  has_recalled_at : Bool
  has_parent_message_id : Bool
  sender_kind : String
  has_timestamp_ms : Bool
  timestamp_ms : Double
}

///|
pub(all) struct RawLiveOverviewDocumentBlock {
  message_id : String
  body : String
  updated_at : String
}

///|
pub(all) struct RawLiveOverviewDigestItem {
  topic : String
  tone : String
  figures : FixedArray[String]
  body : String
  channel_ids : FixedArray[String]
  page_ids : FixedArray[String]
}

///|
pub(all) struct RawLiveOverviewDigestCall {
  title : String
  text : String
  channel_id : String?
}

///|
pub(all) struct RawLiveOverviewDigest {
  lead : String?
  items : FixedArray[RawLiveOverviewDigestItem]
  top_call : RawLiveOverviewDigestCall?
  updated_at : String
}

///|
#export_name("isLiveOverviewChannel")
pub fn is_live_overview_channel(
  has_channel : Bool,
  channel_id : String,
  created_by : String,
  bound_channel_id : String,
) -> Bool {
  if !has_channel {
    return false
  }
  if created_by == live_overview_created_by {
    return true
  }
  let bound = trim_js_ws(bound_channel_id)
  channel_id.length() > 0 && bound.length() > 0 && channel_id == bound
}

///|
fn is_live_overview_content_block(block : RawLiveOverviewSourceBlock) -> Bool {
  if is_blank(block.body) {
    return false
  }
  if block.has_recalled_at {
    return false
  }
  if block.has_parent_message_id {
    return false
  }
  if block.sender_kind == "system" {
    return false
  }
  if block.is_quiet {
    return false
  }
  if starts_with_at(trim_js_ws_start(block.body), 0, "```comment") {
    return false
  }
  true
}

///|
#export_name("extractLiveOverviewDocumentBlocks")
pub fn extract_live_overview_document_blocks(
  blocks : FixedArray[RawLiveOverviewSourceBlock],
  fallback_updated_at : String,
) -> FixedArray[RawLiveOverviewDocumentBlock] {
  let out : Array[RawLiveOverviewDocumentBlock] = []
  let mut idx = 0
  for i = 0; i < blocks.length(); i = i + 1 {
    let block = blocks[i]
    if !is_live_overview_content_block(block) {
      continue
    }
    idx = idx + 1
    let trimmed_id = trim_js_ws(block.message_id)
    let message_id = if trimmed_id.length() > 0 {
      trimmed_id
    } else {
      "block-" + idx.to_string()
    }
    let updated_at = if block.has_edited_at {
      block.edited_at
    } else if block.has_sent_at {
      block.sent_at
    } else {
      fallback_updated_at
    }
    out.push({ message_id, body: block.body, updated_at })
    if out.length() >= max_live_overview_document_blocks {
      break
    }
  }
  FixedArray::from_array(out)
}

///|
fn is_ref_id_char(c : Int) -> Bool {
  (c >= 97 && c <= 122) ||
  (c >= 65 && c <= 90) ||
  (c >= 48 && c <= 57) ||
  c == 45
}

///|
fn match_channel_ref_at(s : String, pos : Int) -> (Int, String)? {
  // \bchannel:([a-z0-9-]{8,64})\b (case-insensitive)
  if !is_word_boundary(s, pos) || !starts_with_ci_at(s, pos, "channel:") {
    return None
  }
  let id_start = pos + 8
  let n = s.length()
  let mut run_end = id_start
  let max_end = if id_start + 64 < n { id_start + 64 } else { n }
  while run_end < max_end && is_ref_id_char(s.code_unit_at(run_end).to_int()) {
    run_end = run_end + 1
  }
  let mut k = run_end - id_start
  while k >= 8 {
    if is_word_boundary(s, id_start + k) {
      return Some(
        (id_start + k, s.unsafe_substring(start=id_start, end=id_start + k)),
      )
    }
    k = k - 1
  }
  None
}

///|
fn match_page_ref_at(s : String, pos : Int) -> (Int, String)? {
  // \bpage:([a-z0-9-]{8,64})(?:#[^\s)）]*)? (case-insensitive)
  if !is_word_boundary(s, pos) || !starts_with_ci_at(s, pos, "page:") {
    return None
  }
  let id_start = pos + 5
  let n = s.length()
  let mut run_end = id_start
  let max_end = if id_start + 64 < n { id_start + 64 } else { n }
  while run_end < max_end && is_ref_id_char(s.code_unit_at(run_end).to_int()) {
    run_end = run_end + 1
  }
  if run_end - id_start < 8 {
    return None
  }
  let id = s.unsafe_substring(start=id_start, end=run_end)
  let mut end_pos = run_end
  if end_pos < n && s.code_unit_at(end_pos).to_int() == 35 {
    end_pos = end_pos + 1
    while end_pos < n {
      let c = s.code_unit_at(end_pos).to_int()
      if is_js_ws_code(c) || c == 41 || c == 0xFF09 {
        break
      }
      end_pos = end_pos + 1
    }
  }
  Some((end_pos, id))
}

///|
fn strip_backtick_spans(s : String) -> String {
  let n = s.length()
  if index_of_code_unit(s, 96, 0) < 0 {
    return s
  }
  let sb = StringBuilder()
  let mut i = 0
  while i < n {
    let c = s.code_unit_at(i).to_int()
    if c == 96 {
      if i + 1 < n && s.code_unit_at(i + 1).to_int() == 96 {
        sb.write_char('`')
        i = i + 1
        continue
      }
      let next = index_of_code_unit(s, 96, i + 1)
      if next < 0 {
        sb.write_string(s.unsafe_substring(start=i, end=n))
        break
      }
      sb.write_string(s.unsafe_substring(start=i + 1, end=next))
      i = next + 1
    } else {
      let next = index_of_code_unit(s, 96, i)
      if next < 0 {
        sb.write_string(s.unsafe_substring(start=i, end=n))
        break
      }
      sb.write_string(s.unsafe_substring(start=i, end=next))
      i = next
    }
  }
  sb.to_string()
}

///|
fn strip_double_delim_spans(s : String, delim : Int) -> String {
  let n = s.length()
  if index_of_code_unit(s, delim, 0) < 0 {
    return s
  }
  let sb = StringBuilder()
  let mut i = 0
  while i < n {
    let c = s.code_unit_at(i).to_int()
    if c == delim && i + 1 < n && s.code_unit_at(i + 1).to_int() == delim {
      if i + 2 < n && s.code_unit_at(i + 2).to_int() == delim {
        sb.write_string(s.unsafe_substring(start=i, end=i + 1))
        i = i + 1
        continue
      }
      let mut j = i + 2
      while j < n && s.code_unit_at(j).to_int() != delim {
        j = j + 1
      }
      if j > i + 2 &&
        j + 1 < n &&
        s.code_unit_at(j).to_int() == delim &&
        s.code_unit_at(j + 1).to_int() == delim {
        sb.write_string(s.unsafe_substring(start=i + 2, end=j))
        i = j + 2
      } else {
        sb.write_string(s.unsafe_substring(start=i, end=j))
        i = j
      }
    } else {
      let next = index_of_code_unit(s, delim, i + 1)
      if next < 0 {
        sb.write_string(s.unsafe_substring(start=i, end=n))
        break
      }
      sb.write_string(s.unsafe_substring(start=i, end=next))
      i = next
    }
  }
  sb.to_string()
}

///|
fn strip_refs(s : String) -> String {
  let n = s.length()
  let sb = StringBuilder()
  let mut emit_from = 0
  let mut i = 0
  while i < n {
    let c = to_ascii_lower(s.code_unit_at(i).to_int())
    if c == 99 {
      match match_channel_ref_at(s, i) {
        Some((end_pos, _)) => {
          if i > emit_from {
            sb.write_string(s.unsafe_substring(start=emit_from, end=i))
          }
          i = end_pos
          emit_from = end_pos
          continue
        }
        None => ()
      }
    } else if c == 112 {
      match match_page_ref_at(s, i) {
        Some((end_pos, _)) => {
          if i > emit_from {
            sb.write_string(s.unsafe_substring(start=emit_from, end=i))
          }
          i = end_pos
          emit_from = end_pos
          continue
        }
        None => ()
      }
    }
    i = i + 1
  }
  if emit_from == 0 {
    s
  } else {
    if emit_from < n {
      sb.write_string(s.unsafe_substring(start=emit_from, end=n))
    }
    sb.to_string()
  }
}

///|
fn is_empty_paren_filler(c : Int) -> Bool {
  is_js_ws_code(c) ||
  c == 0x00B7 || // ·
  c == 44 || // ,
  c == 0xFF0C || // ，
  c == 0x3001 || // 、
  c == 59 || // ;
  c == 0xFF1B || // ；
  c == 45 // -
}

///|
fn strip_empty_parens(s : String) -> String {
  let n = s.length()
  let sb = StringBuilder()
  let mut emit_from = 0
  let mut i = 0
  while i < n {
    let c = s.code_unit_at(i).to_int()
    if c == 40 || c == 0xFF08 {
      let mut j = i + 1
      while j < n && is_empty_paren_filler(s.code_unit_at(j).to_int()) {
        j = j + 1
      }
      if j < n &&
        (s.code_unit_at(j).to_int() == 41 || s.code_unit_at(j).to_int() == 0xFF09) {
        if i > emit_from {
          sb.write_string(s.unsafe_substring(start=emit_from, end=i))
        }
        i = j + 1
        emit_from = i
        continue
      }
      i = j
    } else {
      i = i + 1
    }
  }
  if emit_from == 0 {
    s
  } else {
    if emit_from < n {
      sb.write_string(s.unsafe_substring(start=emit_from, end=n))
    }
    sb.to_string()
  }
}

///|
fn strip_markdown_noise(text : String) -> String {
  let s1 = unwrap_markdown_links_mbt(text)
  let s2 = strip_backtick_spans(s1)
  let s3 = strip_double_delim_spans(s2, 42)
  let s4 = strip_double_delim_spans(s3, 95)
  let s5 = strip_refs(s4)
  let s6 = strip_empty_parens(s5)
  collapse_ws_and_trim(s6)
}

///|
fn extract_channel_refs(text : String, limit : Int) -> FixedArray[String] {
  let out : Array[String] = []
  let seen : Map[String, Bool] = Map([])
  let n = text.length()
  let mut i = 0
  while i < n && out.length() < limit {
    if to_ascii_lower(text.code_unit_at(i).to_int()) == 99 {
      match match_channel_ref_at(text, i) {
        Some((end_pos, id)) => {
          let val = trim_js_ws(id)
          if val.length() > 0 && !seen.contains(val) {
            seen.set(val, true)
            out.push(val)
          }
          i = end_pos
          continue
        }
        None => ()
      }
    }
    i = i + 1
  }
  FixedArray::from_array(out)
}

///|
fn extract_page_refs(text : String, limit : Int) -> FixedArray[String] {
  let out : Array[String] = []
  let seen : Map[String, Bool] = Map([])
  let n = text.length()
  let mut i = 0
  while i < n && out.length() < limit {
    if to_ascii_lower(text.code_unit_at(i).to_int()) == 112 {
      match match_page_ref_at(text, i) {
        Some((end_pos, id)) => {
          let val = trim_js_ws(id)
          if val.length() > 0 && !seen.contains(val) {
            seen.set(val, true)
            out.push(val)
          }
          i = end_pos
          continue
        }
        None => ()
      }
    }
    i = i + 1
  }
  FixedArray::from_array(out)
}

///|
fn match_figure_at(s : String, pos : Int) -> Int {
  let n = s.length()
  let c0 = s.code_unit_at(pos).to_int()
  // Alt 1: ~?\$[\d,.]+(?:[kKmM]|\/[a-z]+)?
  let dollar_pos = if c0 == 126 { pos + 1 } else { pos }
  if dollar_pos < n && s.code_unit_at(dollar_pos).to_int() == 36 {
    let mut j = dollar_pos + 1
    while j < n {
      let c = s.code_unit_at(j).to_int()
      if is_ascii_digit(c) || c == 44 || c == 46 {
        j = j + 1
      } else {
        break
      }
    }
    if j > dollar_pos + 1 {
      if j < n {
        let sc = s.code_unit_at(j).to_int()
        if sc == 107 || sc == 75 || sc == 109 || sc == 77 {
          return j + 1
        }
        if sc == 47 && j + 1 < n {
          let mut k = j + 1
          while k < n {
            let lc = s.code_unit_at(k).to_int()
            if lc >= 97 && lc <= 122 {
              k = k + 1
            } else {
              break
            }
          }
          if k > j + 1 {
            return k
          }
        }
      }
      return j
    }
  }
  if !is_word_boundary(s, pos) {
    return -1
  }
  // Alt 2: \bv?\d+\.\d+\.\d+(?:-[a-z0-9.]+)?\b
  let ver_d1 = if c0 == 118 { pos + 1 } else { pos }
  if ver_d1 < n && is_ascii_digit(s.code_unit_at(ver_d1).to_int()) {
    let mut j = ver_d1 + 1
    while j < n && is_ascii_digit(s.code_unit_at(j).to_int()) {
      j = j + 1
    }
    if j + 1 < n &&
      s.code_unit_at(j).to_int() == 46 &&
      is_ascii_digit(s.code_unit_at(j + 1).to_int()) {
      j = j + 2
      while j < n && is_ascii_digit(s.code_unit_at(j).to_int()) {
        j = j + 1
      }
      if j + 1 < n &&
        s.code_unit_at(j).to_int() == 46 &&
        is_ascii_digit(s.code_unit_at(j + 1).to_int()) {
        j = j + 2
        while j < n && is_ascii_digit(s.code_unit_at(j).to_int()) {
          j = j + 1
        }
        let base_end = j
        if base_end < n && s.code_unit_at(base_end).to_int() == 45 {
          let mut k = base_end + 1
          while k < n {
            let pc = s.code_unit_at(k).to_int()
            if (pc >= 97 && pc <= 122) || is_ascii_digit(pc) || pc == 46 {
              k = k + 1
            } else {
              break
            }
          }
          let mut try_end = k
          while try_end > base_end + 1 {
            if is_word_boundary(s, try_end) {
              return try_end
            }
            try_end = try_end - 1
          }
        }
        if is_word_boundary(s, base_end) {
          return base_end
        }
      }
    }
  }
  if !is_ascii_digit(c0) {
    return -1
  }
  // Alt 3: \b\d+(?:\.\d+)?%
  let mut d_end = pos + 1
  while d_end < n && is_ascii_digit(s.code_unit_at(d_end).to_int()) {
    d_end = d_end + 1
  }
  let mut pct_end = d_end
  if pct_end + 1 < n &&
    s.code_unit_at(pct_end).to_int() == 46 &&
    is_ascii_digit(s.code_unit_at(pct_end + 1).to_int()) {
    pct_end = pct_end + 2
    while pct_end < n && is_ascii_digit(s.code_unit_at(pct_end).to_int()) {
      pct_end = pct_end + 1
    }
  }
  if pct_end < n && s.code_unit_at(pct_end).to_int() == 37 {
    return pct_end + 1
  }
  // Alt 4: \b\d+\/\d+\b
  if d_end + 1 < n &&
    s.code_unit_at(d_end).to_int() == 47 &&
    is_ascii_digit(s.code_unit_at(d_end + 1).to_int()) {
    let mut r_end = d_end + 2
    while r_end < n && is_ascii_digit(s.code_unit_at(r_end).to_int()) {
      r_end = r_end + 1
    }
    if is_word_boundary(s, r_end) {
      return r_end
    }
  }
  // Alt 5: \b\d{1,2}-\d{2}\b
  let d_len = d_end - pos
  if (d_len == 1 || d_len == 2) &&
    d_end + 2 < n &&
    s.code_unit_at(d_end).to_int() == 45 &&
    is_ascii_digit(s.code_unit_at(d_end + 1).to_int()) &&
    is_ascii_digit(s.code_unit_at(d_end + 2).to_int()) &&
    is_word_boundary(s, d_end + 3) {
    return d_end + 3
  }
  -1
}

///|
fn extract_figures(text : String, limit : Int) -> FixedArray[String] {
  let out : Array[String] = []
  let seen : Map[String, Bool] = Map([])
  let n = text.length()
  let mut i = 0
  while i < n && out.length() < limit {
    let end_pos = match_figure_at(text, i)
    if end_pos > i {
      let val = trim_js_ws(text.unsafe_substring(start=i, end=end_pos))
      if val.length() > 0 && !seen.contains(val) {
        seen.set(val, true)
        out.push(val)
      }
      i = end_pos
    } else {
      i = i + 1
    }
  }
  FixedArray::from_array(out)
}

///|
fn match_needs_decision_at(s : String, i : Int, require_your : Bool) -> Bool {
  let n = s.length()
  if !starts_with_ci_at(s, i, "need") {
    return false
  }
  let mut j = i + 4
  if j < n && to_ascii_lower(s.code_unit_at(j).to_int()) == 115 {
    j = j + 1
  }
  let ws1 = j
  while j < n && is_js_ws_code(s.code_unit_at(j).to_int()) {
    j = j + 1
  }
  if j == ws1 {
    return false
  }
  let mut ok_your = !require_your
  if starts_with_ci_at(s, j, "your") {
    let mut k = j + 4
    let ws2 = k
    while k < n && is_js_ws_code(s.code_unit_at(k).to_int()) {
      k = k + 1
    }
    if k > ws2 {
      j = k
      ok_your = true
    }
  }
  ok_your &&
  (
    starts_with_ci_at(s, j, "decision") ||
    starts_with_ci_at(s, j, "call") ||
    starts_with_ci_at(s, j, "input")
  )
}

///|
fn match_action_at(s : String, i : Int) -> Bool {
  let n = s.length()
  if !starts_with_ci_at(s, i, "action") {
    return false
  }
  let mut j = i + 6
  while j < n && is_js_ws_code(s.code_unit_at(j).to_int()) {
    j = j + 1
  }
  j > i + 6 &&
  (starts_with_ci_at(s, j, "item") || starts_with_ci_at(s, j, "needed"))
}

///|
fn is_decision_cjk_at(s : String, i : Int, c : Int) -> Bool {
  match c {
    0x9700 =>
      starts_with_at(s, i, "需要你决定") || starts_with_at(s, i, "需要你确认")
    0x5F85 =>
      starts_with_at(s, i, "待决定") ||
      starts_with_at(s, i, "待确认") ||
      starts_with_at(s, i, "待处理") ||
      starts_with_at(s, i, "待决策") ||
      starts_with_at(s, i, "待拍板")
    0x62CD => starts_with_at(s, i, "拍板")
    _ => false
  }
}

///|
fn infer_tone(section_heading : String, line_text : String) -> String {
  let s = section_heading + " " + line_text
  let n = s.length()
  let mut found_win = false
  let mut found_shift = false
  for i = 0; i < n; i = i + 1 {
    let raw = s.code_unit_at(i).to_int()
    if raw < 0x80 {
      match to_ascii_lower(raw) {
        97 => if starts_with_ci_at(s, i, "alert") { return "risk" }
        98 => if starts_with_ci_at(s, i, "blocker") { return "risk" }
        99 => if starts_with_ci_at(s, i, "critical") { return "risk" }
        100 => if starts_with_ci_at(s, i, "decision") { return "risk" }
        102 => {
          if starts_with_ci_at(s, i, "failed") {
            return "risk"
          }
          if !found_win && starts_with_ci_at(s, i, "fixed") {
            found_win = true
          }
        }
        105 =>
          if !found_shift && starts_with_ci_at(s, i, "in progress") {
            found_shift = true
          }
        108 =>
          if !found_win && starts_with_ci_at(s, i, "launched") {
            found_win = true
          }
        109 =>
          if !found_win && starts_with_ci_at(s, i, "merged") {
            found_win = true
          }
        110 => if match_needs_decision_at(s, i, true) { return "risk" }
        111 => if starts_with_ci_at(s, i, "outage") { return "risk" }
        112 =>
          if !found_shift &&
            (
              starts_with_ci_at(s, i, "pending") ||
              starts_with_ci_at(s, i, "planning")
            ) {
            found_shift = true
          }
        114 => {
          if starts_with_ci_at(s, i, "risk") {
            return "risk"
          }
          if !found_win && starts_with_ci_at(s, i, "resolved") {
            found_win = true
          }
          if !found_shift &&
            (
              starts_with_ci_at(s, i, "recent progress") ||
              starts_with_ci_at(s, i, "review")
            ) {
            found_shift = true
          }
        }
        115 =>
          if !found_win && starts_with_ci_at(s, i, "shipped") {
            found_win = true
          }
        118 =>
          if !found_win && starts_with_ci_at(s, i, "verified") {
            found_win = true
          }
        _ => ()
      }
    } else if raw >= 0x4E00 {
      if is_decision_cjk_at(s, i, raw) {
        return "risk"
      }
      match raw {
        0x5B89 => if starts_with_at(s, i, "安全核实") { return "risk" }
        0x622A => if starts_with_at(s, i, "截止") { return "risk" }
        0x5C3D => if starts_with_at(s, i, "尽快") { return "risk" }
        0x963B => if starts_with_at(s, i, "阻塞") { return "risk" }
        0x544A => if starts_with_at(s, i, "告警") { return "risk" }
        0x6545 => if starts_with_at(s, i, "故障") { return "risk" }
        0x5F02 => if starts_with_at(s, i, "异常") { return "risk" }
        0x8BEF => if starts_with_at(s, i, "误拦") { return "risk" }
        0x5230 => if starts_with_at(s, i, "到期") { return "risk" }
        0x98CE => if starts_with_at(s, i, "风险") { return "risk" }
        0x505C => if starts_with_at(s, i, "停续") { return "risk" }
        0x8017 => if starts_with_at(s, i, "耗尽") { return "risk" }
        0x4E0D => if starts_with_at(s, i, "不可用") { return "risk" }
        0x5DF2 =>
          if !found_win &&
            (
              starts_with_at(s, i, "已落地") ||
              starts_with_at(s, i, "已上线") ||
              starts_with_at(s, i, "已发布") ||
              starts_with_at(s, i, "已通过") ||
              starts_with_at(s, i, "已修复") ||
              starts_with_at(s, i, "已验") ||
              starts_with_at(s, i, "已就绪")
            ) {
            found_win = true
          }
        0x95ED => if !found_win && starts_with_at(s, i, "闭环") { found_win = true }
        0x5168 =>
          if !found_win && starts_with_at(s, i, "全量上线") {
            found_win = true
          }
        0x63A8 =>
          if !found_shift && starts_with_at(s, i, "推进中") {
            found_shift = true
          }
        0x8FD1 =>
          if !found_shift && starts_with_at(s, i, "近期进展") {
            found_shift = true
          }
        0x8FDB =>
          if !found_shift && starts_with_at(s, i, "进行中") {
            found_shift = true
          }
        0x5F85 =>
          if !found_shift &&
            (
              starts_with_at(s, i, "待验") ||
              starts_with_at(s, i, "待审") ||
              starts_with_at(s, i, "待定")
            ) {
            found_shift = true
          }
        0x9009 =>
          if !found_shift && starts_with_at(s, i, "选型") {
            found_shift = true
          }
        0x6392 =>
          if !found_shift && starts_with_at(s, i, "排期") {
            found_shift = true
          }
        0x8DDF =>
          if !found_shift && starts_with_at(s, i, "跟进") {
            found_shift = true
          }
        _ => ()
      }
    }
  }
  if found_win {
    "win"
  } else if found_shift {
    "shift"
  } else {
    "note"
  }
}

///|
fn is_decision_heading(heading : String) -> Bool {
  let n = heading.length()
  for i = 0; i < n; i = i + 1 {
    let raw = heading.code_unit_at(i).to_int()
    if raw < 0x80 {
      match to_ascii_lower(raw) {
        100 => if starts_with_ci_at(heading, i, "decision") { return true }
        110 => if match_needs_decision_at(heading, i, false) { return true }
        97 => if match_action_at(heading, i) { return true }
        _ => ()
      }
    } else if is_decision_cjk_at(heading, i, raw) {
      return true
    }
  }
  false
}

///|
fn extract_heading_text(trimmed : String) -> String? {
  let n = trimmed.length()
  let mut hashes = 0
  while hashes < 3 && hashes < n && trimmed.code_unit_at(hashes).to_int() == 35 {
    hashes = hashes + 1
  }
  if hashes > 0 &&
    hashes < n &&
    is_js_ws_code(trimmed.code_unit_at(hashes).to_int()) {
    let mut start = hashes + 1
    while start < n && is_js_ws_code(trimmed.code_unit_at(start).to_int()) {
      start = start + 1
    }
    return if start < n {
      Some(trimmed.unsafe_substring(start~, end=n))
    } else {
      None
    }
  }
  if starts_with_at(trimmed, 0, "**") &&
    ends_with_str(trimmed, "**") &&
    n > 4 &&
    n <= 64 {
    let inner = trim_js_ws(trimmed.unsafe_substring(start=2, end=n - 2))
    if inner.length() > 0 && index_of_code_unit(inner, 42, 0) < 0 {
      return Some(inner)
    }
  }
  None
}

///|
fn extract_lead_line(trimmed : String) -> String? {
  if starts_with_at(trimmed, 0, ">") {
    let mut i = 0
    let n = trimmed.length()
    while i < n && trimmed.code_unit_at(i).to_int() == 62 {
      i = i + 1
    }
    let rest = trim_js_ws(trimmed.unsafe_substring(start=i, end=n))
    return if rest.length() > 0 { Some(strip_markdown_noise(rest)) } else { None }
  }
  if starts_with_at(trimmed, 0, "#") ||
    starts_with_at(trimmed, 0, "```") ||
    trimmed == "---" ||
    trimmed == "***" {
    return None
  }
  let plain = strip_markdown_noise(trimmed)
  if plain.length() >= 8 {
    Some(plain)
  } else {
    None
  }
}

///|
fn extract_bullet_text(trimmed : String) -> String? {
  let n = trimmed.length()
  if n < 2 {
    return None
  }
  let c0 = trimmed.code_unit_at(0).to_int()
  if (c0 != 45 && c0 != 42) || !is_js_ws_code(trimmed.code_unit_at(1).to_int()) {
    return None
  }
  let rest = trim_js_ws(trimmed.unsafe_substring(start=2, end=n))
  if rest.length() > 0 {
    Some(rest)
  } else {
    None
  }
}

///|
fn is_bold_topic_sep(c : Int) -> Bool {
  c == 0xFF1A || c == 58 || c == 0x2014 || c == 0x2013 || c == 45
}

///|
fn extract_bold_topic(raw_bullet : String) -> (String, String)? {
  if !starts_with_at(raw_bullet, 0, "**") {
    return None
  }
  let n = raw_bullet.length()
  let mut close = -1
  let mut i = 2
  while i + 1 < n {
    if raw_bullet.code_unit_at(i).to_int() == 42 &&
      raw_bullet.code_unit_at(i + 1).to_int() == 42 {
      close = i
      break
    }
    i = i + 1
  }
  if close <= 2 || close - 2 > 80 {
    return None
  }
  let topic = raw_bullet.unsafe_substring(start=2, end=close)
  if index_of_code_unit(topic, 42, 0) >= 0 {
    return None
  }
  let after_close = close + 2
  let mut idx = after_close
  while idx < n && is_js_ws_code(raw_bullet.code_unit_at(idx).to_int()) {
    idx = idx + 1
  }
  if idx < n && is_bold_topic_sep(raw_bullet.code_unit_at(idx).to_int()) {
    idx = idx + 1
    while idx < n && is_js_ws_code(raw_bullet.code_unit_at(idx).to_int()) {
      idx = idx + 1
    }
    return Some((topic, raw_bullet.unsafe_substring(start=idx, end=n)))
  }
  if idx > after_close {
    Some((topic, raw_bullet.unsafe_substring(start=idx, end=n)))
  } else {
    None
  }
}

///|
fn extract_colon_topic(plain_bullet : String) -> (String, String)? {
  let n = plain_bullet.length()
  let limit = if n < 49 { n } else { 49 }
  let mut colon = -1
  for i = 0; i < limit; i = i + 1 {
    let ch = plain_bullet.code_unit_at(i).to_int()
    if ch == 0xFF1A || ch == 58 {
      colon = i
      break
    }
  }
  if colon < 2 || colon > 48 {
    return None
  }
  let body = trim_js_ws(plain_bullet.unsafe_substring(start=colon + 1, end=n))
  if body.length() > 0 {
    Some((trim_js_ws(plain_bullet.unsafe_substring(start=0, end=colon)), body))
  } else {
    None
  }
}

///|
#export_name("extractLiveOverviewDigest")
pub fn extract_live_overview_digest(
  blocks : FixedArray[RawLiveOverviewSourceBlock],
  fallback_updated_at : String,
) -> RawLiveOverviewDigest? {
  let content_blocks : Array[RawLiveOverviewSourceBlock] = []
  for i = 0; i < blocks.length(); i = i + 1 {
    if is_live_overview_content_block(blocks[i]) {
      content_blocks.push(blocks[i])
    }
  }
  if content_blocks.length() == 0 {
    return None
  }
  let mut latest_ms = 0.0
  let mut updated_at = fallback_updated_at
  let mut explicit_lead : String? = None
  let items : Array[RawLiveOverviewDigestItem] = []
  let mut top_call : RawLiveOverviewDigestCall? = None

  for b = 0; b < content_blocks.length(); b = b + 1 {
    let block = content_blocks[b]
    let candidate_at = if block.has_edited_at {
      block.edited_at
    } else if block.has_sent_at {
      block.sent_at
    } else {
      ""
    }
    if candidate_at.length() > 0 &&
      block.has_timestamp_ms &&
      block.timestamp_ms >= latest_ms {
      latest_ms = block.timestamp_ms
      updated_at = candidate_at
    }

    let mut current_heading = ""
    let body_str = block.body
    let blen = body_str.length()
    let mut line_start = 0
    while line_start <= blen {
      let mut line_end = line_start
      while line_end < blen && body_str.code_unit_at(line_end).to_int() != 10 {
        line_end = line_end + 1
      }
      let next_start = line_end + 1
      if line_end > line_start &&
        body_str.code_unit_at(line_end - 1).to_int() == 13 {
        line_end = line_end - 1
      }
      let trimmed = trim_js_ws(
        body_str.unsafe_substring(start=line_start, end=line_end),
      )
      line_start = next_start
      if trimmed.length() == 0 {
        continue
      }
      match extract_heading_text(trimmed) {
        Some(heading_text) => {
          current_heading = strip_markdown_noise(heading_text)
          continue
        }
        None => ()
      }
      match extract_bullet_text(trimmed) {
        None => {
          if explicit_lead is None && items.length() == 0 && top_call is None {
            match extract_lead_line(trimmed) {
              Some(candidate_lead) =>
                explicit_lead = Some(truncate_code_points(candidate_lead, 180))
              None => ()
            }
          }
          continue
        }
        Some(raw_bullet) => {
          let channel_ids = extract_channel_refs(raw_bullet, 3)
          let page_ids = extract_page_refs(raw_bullet, 3)
          let figures = extract_figures(raw_bullet, 2)
          let (raw_topic, raw_body) = match extract_bold_topic(raw_bullet) {
            Some((bt, bb)) => (strip_markdown_noise(bt), strip_markdown_noise(bb))
            None => {
              let plain_bullet = strip_markdown_noise(raw_bullet)
              match extract_colon_topic(plain_bullet) {
                Some((ct, cb)) => (ct, cb)
                None =>
                  (
                    if current_heading.length() > 0 {
                      current_heading
                    } else {
                      "Update"
                    },
                    plain_bullet,
                  )
              }
            }
          }
          let topic = truncate_code_points(raw_topic, 48)
          let body = truncate_code_points(raw_body, 220)
          if topic.length() == 0 && body.length() == 0 {
            continue
          }
          if top_call is None && is_decision_heading(current_heading) {
            top_call = Some({
              title: if topic.length() > 0 {
                topic
              } else {
                truncate_code_points(body, 48)
              },
              text: if body.length() > 0 { body } else { topic },
              channel_id: if channel_ids.length() > 0 {
                Some(channel_ids[0])
              } else {
                None
              },
            })
          }
          if items.length() < 4 {
            items.push({
              topic: if topic.length() > 0 { topic } else { "Update" },
              tone: infer_tone(current_heading, raw_bullet),
              figures,
              body: if body.length() > 0 { body } else { topic },
              channel_ids,
              page_ids,
            })
          }
        }
      }
    }
  }

  if items.length() == 0 && top_call is None {
    let first_plain = strip_markdown_noise(content_blocks[0].body)
    if first_plain.length() == 0 {
      return None
    }
    return Some({
      lead: Some(truncate_code_points(first_plain, 180)),
      items: [],
      top_call: None,
      updated_at,
    })
  }

  let lead : String? = match explicit_lead {
    Some(l) => Some(l)
    None =>
      if items.length() > 0 {
        match top_call {
          Some(tc) =>
            Some(truncate_code_points(tc.title + "：" + tc.text, 180))
          None => {
            let p0 = if items[0].figures.length() > 0 {
              items[0].topic + "（" + items[0].figures[0] + "）"
            } else {
              items[0].topic
            }
            let lead_head = if items.length() >= 2 {
              let p1 = if items[1].figures.length() > 0 {
                items[1].topic + "（" + items[1].figures[0] + "）"
              } else {
                items[1].topic
              }
              p0 + " · " + p1
            } else {
              p0
            }
            Some(truncate_code_points(lead_head + " — " + items[0].body, 180))
          }
        }
      } else {
        None
      }
  }

  let sliced_len = if items.length() > 3 { 3 } else { items.length() }
  let final_items = FixedArray::makei(sliced_len, fn(idx) { items[idx] })
  Some({ lead, items: final_items, top_call, updated_at })
}
