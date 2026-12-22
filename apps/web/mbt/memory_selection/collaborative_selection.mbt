///| Collaborative HAST selection styling, reading focus span extraction,
/// AST run extraction, selection span wrapping, leaf comment host enumeration,
/// and two-phase visual-line comment slot injection.

///|
let cs_reading_selection_alpha : Double = 0.15

///|
let cs_coedit_trace_alpha : Double = 0.12

///|
let cs_coedit_trace_underline_alpha : Double = 0.65

///|
let cs_reduction_anchor_alpha : Double = 0.13

///|
let cs_reduction_anchor_active_alpha : Double = 0.23

///|
let cs_reduction_anchor_underline_alpha : Double = 0.64

///|
let cs_reading_selection_fade_ms : Int = 650

///|
let cs_reading_max_clause_chars : Int = 72

///|
let cs_inline_comment_slot_tag : String = "xmatrix-comment-slot"

///|
pub(all) struct MbtWrapAndHostsResult {
  treeJson : String
  highlighted : Bool
  hostsJson : String
}

///|
fn cs_hex_digit_val(cu : Int) -> Int {
  if cu >= 48 && cu <= 57 {
    cu - 48
  } else if cu >= 65 && cu <= 70 {
    cu - 55
  } else if cu >= 97 && cu <= 102 {
    cu - 87
  } else {
    -1
  }
}

///|
#export_name("csSelectionBackground")
pub fn cs_selection_background(color : String, alpha : Double) -> String {
  let trimmed = trim_ws(color)
  if trimmed.length() > 0 && trimmed.code_unit_at(0).to_int() == 35 {
    let hex_len = trimmed.length() - 1
    if hex_len == 3 {
      let d0 = cs_hex_digit_val(trimmed.code_unit_at(1).to_int())
      let d1 = cs_hex_digit_val(trimmed.code_unit_at(2).to_int())
      let d2 = cs_hex_digit_val(trimmed.code_unit_at(3).to_int())
      if d0 >= 0 && d1 >= 0 && d2 >= 0 {
        let r = d0 * 17
        let g = d1 * 17
        let b = d2 * 17
        return "rgba(" +
          r.to_string() +
          ", " +
          g.to_string() +
          ", " +
          b.to_string() +
          ", " +
          alpha.to_string() +
          ")"
      }
    } else if hex_len == 6 {
      let d0 = cs_hex_digit_val(trimmed.code_unit_at(1).to_int())
      let d1 = cs_hex_digit_val(trimmed.code_unit_at(2).to_int())
      let d2 = cs_hex_digit_val(trimmed.code_unit_at(3).to_int())
      let d3 = cs_hex_digit_val(trimmed.code_unit_at(4).to_int())
      let d4 = cs_hex_digit_val(trimmed.code_unit_at(5).to_int())
      let d5 = cs_hex_digit_val(trimmed.code_unit_at(6).to_int())
      if d0 >= 0 && d1 >= 0 && d2 >= 0 && d3 >= 0 && d4 >= 0 && d5 >= 0 {
        let r = d0 * 16 + d1
        let g = d2 * 16 + d3
        let b = d4 * 16 + d5
        return "rgba(" +
          r.to_string() +
          ", " +
          g.to_string() +
          ", " +
          b.to_string() +
          ", " +
          alpha.to_string() +
          ")"
      }
    }
  }
  let pct = (alpha * 100.0 + 0.5).floor().to_int()
  let base = if trimmed.length() > 0 { trimmed } else { "#888888" }
  "color-mix(in srgb, " + base + " " + pct.to_string() + "%, transparent)"
}

///|
#export_name("csCommentAnchorStyle")
pub fn cs_comment_anchor_style(color : String, active : Bool) -> String {
  let bg = cs_selection_background(
    color,
    if active {
      cs_reduction_anchor_active_alpha
    } else {
      cs_reduction_anchor_alpha
    },
  )
  let underline = cs_selection_background(
    color,
    cs_reduction_anchor_underline_alpha,
  )
  "background-color: " +
  bg +
  "; border-bottom: 1px solid " +
  underline +
  "; border-radius: 2px;"
}

///|
fn cs_is_reading_lead_trim_cu(cu : Int) -> Bool {
  is_js_ws_cu(cu) ||
  cu == 42 ||
  cu == 96 ||
  cu == 95 ||
  cu == 126 ||
  cu == 35 ||
  cu == 62
}

///|
fn cs_is_reading_tail_trim_cu(cu : Int) -> Bool {
  is_js_ws_cu(cu) || cu == 42 || cu == 96 || cu == 95 || cu == 126
}

///|
fn cs_trim_reading_span(
  body : String,
  raw_start : Int,
  raw_end : Int,
) -> MbtTextRange? {
  let mut start = if raw_start > 0 { raw_start } else { 0 }
  let mut end = if raw_end < body.length() { raw_end } else { body.length() }
  while start < end && cs_is_reading_lead_trim_cu(body.code_unit_at(start).to_int()) {
    start = start + 1
  }
  while end > start &&
    cs_is_reading_tail_trim_cu(body.code_unit_at(end - 1).to_int()) {
    end = end - 1
  }
  if start < end {
    Some({ start, end })
  } else {
    None
  }
}

///|
fn cs_is_clause_break_cu(cu : Int) -> Bool {
  cu == 0x3002 ||
  cu == 0xFF01 ||
  cu == 0xFF1F ||
  cu == 46 ||
  cu == 33 ||
  cu == 63 ||
  cu == 59 ||
  cu == 0xFF1B
}

///|
fn cs_bound_reading_span(
  body : String,
  raw_start : Int,
  raw_end : Int,
  has_anchor : Bool,
  anchor_start : Int,
  anchor_end : Int,
) -> MbtTextRange? {
  let trimmed = match cs_trim_reading_span(body, raw_start, raw_end) {
    Some(r) => r
    None => return None
  }
  let mut start = trimmed.start
  let end = trimmed.end
  if end - start <= cs_reading_max_clause_chars {
    return Some(trimmed)
  }
  if has_anchor && anchor_end - start > cs_reading_max_clause_chars {
    let cand = anchor_start - 24
    if cand > start {
      start = cand
    }
  }
  let limit = if end < start + cs_reading_max_clause_chars {
    end
  } else {
    start + cs_reading_max_clause_chars
  }
  let search_start = start + 18
  let mut break_idx = -1
  if search_start < limit {
    for i = search_start; i < limit; i = i + 1 {
      if cs_is_clause_break_cu(body.code_unit_at(i).to_int()) {
        break_idx = i - search_start
        break
      }
    }
  }
  let cut = if break_idx >= 0 &&
    (!has_anchor || search_start + break_idx + 1 >= anchor_end) {
    search_start + break_idx + 1
  } else {
    limit
  }
  cs_trim_reading_span(body, start, cut)
}

///|
fn cs_is_table_divider_line(trimmed : String) -> Bool {
  let len = trimmed.length()
  if len == 0 {
    return false
  }
  let start = if trimmed.code_unit_at(0).to_int() == 124 { 1 } else { 0 }
  let end = if trimmed.code_unit_at(len - 1).to_int() == 124 {
    len - 1
  } else {
    len
  }
  if start >= end {
    return false
  }
  for i = start; i < end; i = i + 1 {
    let cu = trimmed.code_unit_at(i).to_int()
    if cu != 45 && cu != 58 && cu != 124 && !is_js_ws_cu(cu) {
      return false
    }
  }
  true
}

///|
fn cs_reading_line_prefix_len(line : String) -> Int {
  let len = line.length()
  let mut i = 0
  while i < len && is_js_ws_cu(line.code_unit_at(i).to_int()) {
    i = i + 1
  }
  if i >= len {
    return 0
  }
  let c0 = line.code_unit_at(i).to_int()
  // #{1,6}\s+
  if c0 == 35 {
    let mut h = 0
    while i + h < len && h < 6 && line.code_unit_at(i + h).to_int() == 35 {
      h = h + 1
    }
    let mut ws = i + h
    while ws < len && is_js_ws_cu(line.code_unit_at(ws).to_int()) {
      ws = ws + 1
    }
    if ws > i + h {
      return ws
    }
  }
  // >\s*
  if c0 == 62 {
    let mut ws = i + 1
    while ws < len && is_js_ws_cu(line.code_unit_at(ws).to_int()) {
      ws = ws + 1
    }
    return ws
  }
  // [-*+]\s+(?:\[[ xX]\]\s+)?
  if c0 == 45 || c0 == 42 || c0 == 43 {
    let mut ws = i + 1
    while ws < len && is_js_ws_cu(line.code_unit_at(ws).to_int()) {
      ws = ws + 1
    }
    if ws > i + 1 {
      if ws + 2 < len &&
        line.code_unit_at(ws).to_int() == 91 &&
        (
          line.code_unit_at(ws + 1).to_int() == 32 ||
          line.code_unit_at(ws + 1).to_int() == 120 ||
          line.code_unit_at(ws + 1).to_int() == 88
        ) &&
        line.code_unit_at(ws + 2).to_int() == 93 {
        let mut ws2 = ws + 3
        while ws2 < len && is_js_ws_cu(line.code_unit_at(ws2).to_int()) {
          ws2 = ws2 + 1
        }
        if ws2 > ws + 3 {
          return ws2
        }
      }
      return ws
    }
  }
  // \d+\.\s+
  if is_ascii_digit_cu(c0) {
    let mut d = i
    while d < len && is_ascii_digit_cu(line.code_unit_at(d).to_int()) {
      d = d + 1
    }
    if d < len && line.code_unit_at(d).to_int() == 46 {
      let mut ws = d + 1
      while ws < len && is_js_ws_cu(line.code_unit_at(ws).to_int()) {
        ws = ws + 1
      }
      if ws > d + 1 {
        return ws
      }
    }
  }
  0
}

///|
#export_name("csExtractReadingFocusRange")
pub fn cs_extract_reading_focus_range(
  body : String,
  actor_name : String,
) -> MbtTextRange? {
  if trim_ws(body).length() == 0 {
    return None
  }
  let mut clean_actor = trim_ws(actor_name)
  let mut at_end = 0
  while at_end < clean_actor.length() &&
    clean_actor.code_unit_at(at_end).to_int() == 64 {
    at_end = at_end + 1
  }
  if at_end > 0 {
    clean_actor = clean_actor.unsafe_substring(
      start=at_end,
      end=clean_actor.length(),
    )
  }
  if clean_actor.length() > 0 {
    let colon = str_index_of(clean_actor, ":", 0)
    let needles : Array[String] = ["@" + clean_actor]
    if colon > 0 {
      let base = clean_actor.unsafe_substring(start=0, end=colon)
      if base != clean_actor {
        needles.push("@" + base)
      }
    }
    let lower_body = to_ascii_lower(body)
    for n = 0; n < needles.length(); n = n + 1 {
      let needle = needles[n]
      let idx = str_index_of(lower_body, to_ascii_lower(needle), 0)
      if idx < 0 {
        continue
      }
      let line_start = str_last_index_of_cu(body, 10, idx) + 1
      let next_nl = str_index_of(body, "\n", idx + needle.length())
      let line_end = if next_nl < 0 { body.length() } else { next_nl }
      match
        cs_bound_reading_span(
          body,
          line_start,
          line_end,
          true,
          idx,
          idx + needle.length(),
        ) {
        Some(span) => return Some(span)
        None => ()
      }
    }
  }

  let lines = split_lines_lf(body)
  let mut offset = 0
  let mut in_fence = false
  for i = 0; i < lines.length(); i = i + 1 {
    let line = lines[i]
    let line_start = offset
    let line_end = line_start + line.length()
    offset = line_end + 1
    let trimmed = trim_ws(line)
    if str_starts_with_at(trimmed, "```", 0) ||
      str_starts_with_at(trimmed, "~~~", 0) {
      in_fence = !in_fence
      continue
    }
    if in_fence || trimmed.length() == 0 || cs_is_table_divider_line(trimmed) {
      continue
    }
    let pref = cs_reading_line_prefix_len(line)
    match cs_bound_reading_span(body, line_start + pref, line_end, false, 0, 0) {
      Some(span) => return Some(span)
      None => ()
    }
  }
  None
}

///|
#export_name("csNormalizeRawOffsetForLf")
pub fn cs_normalize_raw_offset_for_lf(raw : String, offset : Int) -> Int {
  let clamped = if offset < 0 {
    0
  } else if offset > raw.length() {
    raw.length()
  } else {
    offset
  }
  let mut crlf_count = 0
  for i = 0; i < clamped; i = i + 1 {
    if raw.code_unit_at(i).to_int() == 13 &&
      i + 1 < raw.length() &&
      raw.code_unit_at(i + 1).to_int() == 10 {
      crlf_count = crlf_count + 1
    }
  }
  clamped - crlf_count
}

///|
fn cs_pos_offsets(node : Map[String, Json]) -> (Bool, Int, Int) {
  let pos = match json_get_object(node, "position") {
    Some(p) => p
    None => return (false, 0, 0)
  }
  let start_num = match json_get_object(pos, "start") {
    Some(st) => json_get_number(st, "offset")
    None => None
  }
  let end_num = match json_get_object(pos, "end") {
    Some(en) => json_get_number(en, "offset")
    None => None
  }
  match (start_num, end_num) {
    (Some(s), Some(e)) => (true, s.to_int(), e.to_int())
    _ => (false, 0, 0)
  }
}

///|
fn cs_slice_text_node_obj(
  node : Map[String, Json],
  text : String,
  from : Int,
  to : Int,
) -> Map[String, Json] {
  let value = text.unsafe_substring(start=from, end=to)
  let out : Map[String, Json] = Map([])
  out.set("type", Json::string("text"))
  out.set("value", Json::string(value))
  let (has_pos, s_off, e_off) = cs_pos_offsets(node)
  if has_pos && e_off - s_off == text.length() {
    let pos = json_get_object(node, "position").unwrap()
    let next_start : Map[String, Json] = Map([])
    match json_get_object(pos, "start") {
      Some(st) => st.each(fn(k, v) { next_start.set(k, v) })
      None => ()
    }
    next_start.set("offset", Json::number((s_off + from).to_double()))
    let next_end : Map[String, Json] = Map([])
    match json_get_object(pos, "end") {
      Some(en) => en.each(fn(k, v) { next_end.set(k, v) })
      None => ()
    }
    next_end.set("offset", Json::number((s_off + to).to_double()))
    let next_pos : Map[String, Json] = Map([])
    next_pos.set("start", Json::object(next_start))
    next_pos.set("end", Json::object(next_end))
    out.set("position", Json::object(next_pos))
  }
  out
}

///|
#export_name("csSliceHastTextNodeJson")
pub fn cs_slice_hast_text_node_json(
  node_json : String,
  text : String,
  from : Int,
  to : Int,
) -> String {
  let node = match parse_json_safe(node_json) {
    Some(Json::Object(m)) => m
    _ => Map([])
  }
  Json::object(cs_slice_text_node_obj(node, text, from, to)).stringify()
}

///|
fn cs_collect_visible_text_into(
  node : Map[String, Json],
  buf : StringBuilder,
) -> Unit {
  match json_get_array(node, "children") {
    Some(children) =>
      for i = 0; i < children.length(); i = i + 1 {
        match children[i] {
          Json::Object(c) =>
            if json_get_string(c, "type").unwrap_or("") == "text" {
              match json_get_string(c, "value") {
                Some(v) => buf.write_string(v)
                None => ()
              }
            } else {
              cs_collect_visible_text_into(c, buf)
            }
          _ => ()
        }
      }
    None => ()
  }
}

///|
#export_name("csCollectVisibleHastTextJson")
pub fn cs_collect_visible_hast_text_json(node_json : String) -> String {
  let node = match parse_json_safe(node_json) {
    Some(Json::Object(m)) => m
    _ => return ""
  }
  let buf = StringBuilder()
  cs_collect_visible_text_into(node, buf)
  buf.to_string()
}

///|
fn cs_count_leading_backticks(
  raw_source : String?,
  start : Int,
  end : Int,
) -> Int {
  let raw = match raw_source {
    Some(s) => s
    None => return 1
  }
  if start < 0 || end <= start || end > raw.length() {
    return 1
  }
  let mut ticks = 0
  while start + ticks < end && raw.code_unit_at(start + ticks).to_int() == 96 {
    ticks = ticks + 1
  }
  ticks
}

///|
fn cs_collect_runs_rec(
  node : Map[String, Json],
  runs : Array[Json],
  code_elems : Array[Json],
  cursor : Array[Int],
  raw_source : String?,
  inherited_code_id : Int,
  inherited_has_raw : Bool,
  inherited_raw_start : Int,
  inherited_raw_end : Int,
) -> Unit {
  let children = match json_get_array(node, "children") {
    Some(arr) => arr
    None => return
  }
  let mut next_code_id = inherited_code_id
  let mut next_has_raw = inherited_has_raw
  let mut next_raw_start = inherited_raw_start
  let mut next_raw_end = inherited_raw_end

  if json_get_string(node, "type").unwrap_or("") == "element" {
    let tag = json_get_string(node, "tagName").unwrap_or("")
    let (has_pos, el_start, el_end) = cs_pos_offsets(node)
    if tag == "pre" && has_pos && el_end > el_start {
      match raw_source {
        Some(raw) => {
          let buf = StringBuilder()
          cs_collect_visible_text_into(node, buf)
          let code_text = buf.to_string()
          if code_text.length() > 0 {
            let idx = str_index_of(raw, code_text, el_start)
            next_code_id = -1
            next_has_raw = true
            if idx >= el_start && idx + code_text.length() <= el_end {
              next_raw_start = idx
              next_raw_end = idx + code_text.length()
            } else {
              next_raw_start = el_start
              next_raw_end = el_end
            }
          }
        }
        None => ()
      }
    } else if tag == "code" && has_pos && el_end > el_start {
      let cid = code_elems.length()
      let ticks = cs_count_leading_backticks(raw_source, el_start, el_end)
      let cobj : Map[String, Json] = Map([])
      cobj.set("id", Json::number(cid.to_double()))
      cobj.set("elStart", Json::number(el_start.to_double()))
      cobj.set("elEnd", Json::number(el_end.to_double()))
      cobj.set("ticks", Json::number(ticks.to_double()))
      code_elems.push(Json::object(cobj))
      next_code_id = cid
    }
  }

  for i = 0; i < children.length(); i = i + 1 {
    let child = match children[i] {
      Json::Object(m) => m
      _ => continue
    }
    if json_get_string(child, "type").unwrap_or("") == "text" {
      match json_get_string(child, "value") {
        Some(v) => {
          let r_start = cursor[0]
          let r_end = r_start + v.length()
          cursor[0] = r_end
          let (own_pos, own_start, own_end) = cs_pos_offsets(child)
          let robj : Map[String, Json] = Map([])
          robj.set("renderedStart", Json::number(r_start.to_double()))
          robj.set("renderedEnd", Json::number(r_end.to_double()))
          robj.set("hasOwnPos", Json::boolean(own_pos))
          robj.set("ownStart", Json::number(own_start.to_double()))
          robj.set("ownEnd", Json::number(own_end.to_double()))
          robj.set("codeElemId", Json::number(next_code_id.to_double()))
          robj.set("hasInheritedRaw", Json::boolean(next_has_raw))
          robj.set("inheritedStart", Json::number(next_raw_start.to_double()))
          robj.set("inheritedEnd", Json::number(next_raw_end.to_double()))
          runs.push(Json::object(robj))
        }
        None => ()
      }
    } else {
      cs_collect_runs_rec(
        child,
        runs,
        code_elems,
        cursor,
        raw_source,
        next_code_id,
        next_has_raw,
        next_raw_start,
        next_raw_end,
      )
    }
  }
}

///|
#export_name("csExtractRunsAndCodeSpansJson")
pub fn cs_extract_runs_and_code_spans_json(
  tree_json : String,
  raw_source : String?,
) -> String {
  let root = match parse_json_safe(tree_json) {
    Some(Json::Object(m)) => m
    _ => {
      let empty : Map[String, Json] = Map([])
      empty.set("renderedText", Json::string(""))
      empty.set("runs", Json::array([]))
      empty.set("codeElems", Json::array([]))
      return Json::object(empty).stringify()
    }
  }
  let buf = StringBuilder()
  cs_collect_visible_text_into(root, buf)
  let runs : Array[Json] = []
  let code_elems : Array[Json] = []
  let cursor : Array[Int] = [0]
  cs_collect_runs_rec(root, runs, code_elems, cursor, raw_source, -1, false, 0, 0)
  let out : Map[String, Json] = Map([])
  out.set("renderedText", Json::string(buf.to_string()))
  out.set("runs", Json::array(runs))
  out.set("codeElems", Json::array(code_elems))
  Json::object(out).stringify()
}

///|
priv struct CsMappedRange {
  start : Int
  end : Int
  color : String
  actor_id : String?
  actor_kind : String?
  label : String?
  kind : String
  comment_id : String?
  active : Bool
  fading : Bool
}

///|
fn cs_parse_mapped_ranges(json_str : String) -> Array[CsMappedRange] {
  let out : Array[CsMappedRange] = []
  match parse_json_safe(json_str) {
    Some(Json::Array(arr)) =>
      for i = 0; i < arr.length(); i = i + 1 {
        match arr[i] {
          Json::Object(m) => {
            let start = json_get_number(m, "start").unwrap_or(0.0).to_int()
            let end = json_get_number(m, "end").unwrap_or(0.0).to_int()
            let color = json_get_string(m, "color").unwrap_or("")
            let actor_id = json_get_string(m, "actorId")
            let actor_kind = json_get_string(m, "actorKind")
            let label = json_get_string(m, "label")
            let kind = json_get_string(m, "kind").unwrap_or("selection")
            let comment_id = json_get_string(m, "commentId")
            let active = json_get_bool(m, "active").unwrap_or(false)
            let fading = json_get_bool(m, "fading").unwrap_or(false)
            out.push({
              start,
              end,
              color,
              actor_id,
              actor_kind,
              label,
              kind,
              comment_id,
              active,
              fading,
            })
          }
          _ => ()
        }
      }
    _ => ()
  }
  out
}

///|
fn cs_wrap_range_span(
  inner : Map[String, Json],
  range : CsMappedRange,
) -> Map[String, Json] {
  let is_reading = range.kind == "reading"
  let is_coedit = range.kind == "coedit"
  let is_anchor = range.kind == "anchor"
  let bg = if is_reading {
    if range.fading {
      "transparent"
    } else {
      cs_selection_background(range.color, cs_reading_selection_alpha)
    }
  } else if is_coedit {
    cs_selection_background(range.color, cs_coedit_trace_alpha)
  } else {
    cs_selection_background(range.color, 0.22)
  }
  let style = if is_reading {
    "background-color: " +
    bg +
    "; border-radius: 2px; transition: background-color " +
    cs_reading_selection_fade_ms.to_string() +
    "ms ease-out;"
  } else if is_coedit {
    "background-color: " +
    bg +
    "; border-bottom: 1.5px solid " +
    cs_selection_background(range.color, cs_coedit_trace_underline_alpha) +
    "; border-radius: 2px;"
  } else if is_anchor {
    cs_comment_anchor_style(range.color, range.active)
  } else {
    "background-color: " + bg + "; border-radius: 2px;"
  }

  let cls : Array[Json] = [Json::string("app-collaborative-selection")]
  if is_coedit {
    cls.push(Json::string("app-coedit-inline-trace"))
  } else if is_anchor {
    cls.push(Json::string("app-reduction-anchor"))
  }
  let props : Map[String, Json] = Map([])
  props.set("className", Json::array(cls))
  props.set("dataCollaborativeSelection", Json::string("true"))
  if is_reading {
    props.set("dataReadingSelection", Json::string("true"))
  }
  if is_coedit {
    props.set("dataCoeditTrace", Json::string("true"))
  }
  if is_anchor {
    props.set("dataReductionAnchor", Json::string("true"))
    match range.comment_id {
      Some(cid) if cid.length() > 0 =>
        props.set("dataCommentId", Json::string(cid))
      _ => ()
    }
    if range.active {
      props.set("dataCommentActive", Json::string("true"))
    }
  }
  props.set("dataSelectionColor", Json::string(range.color))
  match range.actor_id {
    Some(aid) if aid.length() > 0 =>
      props.set("dataSelectionActorId", Json::string(aid))
    _ => ()
  }
  match range.actor_kind {
    Some(ak) if ak.length() > 0 =>
      props.set("dataSelectionActorKind", Json::string(ak))
    _ => ()
  }
  match range.label {
    Some(lbl) if lbl.length() > 0 => {
      props.set("dataSelectionLabel", Json::string(lbl))
      if is_coedit {
        props.set("title", Json::string("Edited by " + lbl))
      } else if is_anchor {
        props.set("title", Json::string(lbl + " 的评论"))
      }
    }
    _ => ()
  }
  props.set("style", Json::string(style))
  let el : Map[String, Json] = Map([])
  el.set("type", Json::string("element"))
  el.set("tagName", Json::string("span"))
  el.set("properties", Json::object(props))
  el.set("children", Json::array([Json::object(inner)]))
  el
}

///|
fn cs_wrap_visit(
  node : Map[String, Json],
  mapped_ranges : Array[CsMappedRange],
  state : Array[Int], // [offset, highlighted]
) -> Unit {
  let children = match json_get_array(node, "children") {
    Some(arr) => arr
    None => return
  }
  let next_children : Array[Json] = []
  for idx = 0; idx < children.length(); idx = idx + 1 {
    let child = match children[idx] {
      Json::Object(m) => m
      other => {
        next_children.push(other)
        continue
      }
    }
    if json_get_string(child, "type").unwrap_or("") == "text" {
      match json_get_string(child, "value") {
        Some(text) => {
          let node_start = state[0]
          let node_end = node_start + text.length()
          state[0] = node_end
          let overlapping : Array[CsMappedRange] = []
          for r = 0; r < mapped_ranges.length(); r = r + 1 {
            let rg = mapped_ranges[r]
            if rg.start < node_end && rg.end > node_start {
              overlapping.push(rg)
            }
          }
          if overlapping.length() == 0 {
            next_children.push(children[idx])
            continue
          }
          let cut_set : Map[Int, Bool] = Map([])
          cut_set.set(node_start, true)
          cut_set.set(node_end, true)
          let cuts : Array[Int] = [node_start, node_end]
          for r = 0; r < overlapping.length(); r = r + 1 {
            let rg = overlapping[r]
            if rg.start > node_start &&
              rg.start < node_end &&
              cut_set.get(rg.start) != Some(true) {
              cut_set.set(rg.start, true)
              cuts.push(rg.start)
            }
            if rg.end > node_start &&
              rg.end < node_end &&
              cut_set.get(rg.end) != Some(true) {
              cut_set.set(rg.end, true)
              cuts.push(rg.end)
            }
          }
          cuts.sort()
          for c = 0; c < cuts.length() - 1; c = c + 1 {
            let seg_start = cuts[c]
            let seg_end = cuts[c + 1]
            if seg_end <= seg_start {
              continue
            }
            let local_from = seg_start - node_start
            let local_to = seg_end - node_start
            let covering : Array[CsMappedRange] = []
            for r = 0; r < overlapping.length(); r = r + 1 {
              let rg = overlapping[r]
              if rg.start <= seg_start && rg.end >= seg_end {
                covering.push(rg)
              }
            }
            let mut wrapped = cs_slice_text_node_obj(
              child,
              text,
              local_from,
              local_to,
            )
            if covering.length() == 0 {
              next_children.push(Json::object(wrapped))
              continue
            }
            for r = 0; r < covering.length(); r = r + 1 {
              wrapped = cs_wrap_range_span(wrapped, covering[r])
            }
            state[1] = 1
            next_children.push(Json::object(wrapped))
          }
          continue
        }
        None => ()
      }
    }
    cs_wrap_visit(child, mapped_ranges, state)
    next_children.push(Json::object(child))
  }
  node.set("children", Json::array(next_children))
}

///|
fn cs_is_leaf_comment_block(tag : String) -> Bool {
  tag == "p" ||
  tag == "h1" ||
  tag == "h2" ||
  tag == "h3" ||
  tag == "h4" ||
  tag == "h5" ||
  tag == "h6" ||
  tag == "pre" ||
  tag == "tr"
}

///|
fn cs_is_container_comment_block(tag : String) -> Bool {
  tag == "ul" ||
  tag == "ol" ||
  tag == "blockquote" ||
  tag == "div" ||
  tag == "section" ||
  tag == "details"
}

///|
fn cs_collect_comment_ids(
  node : Map[String, Json],
  out : Array[String],
  seen : Map[String, Bool],
  skip_containers : Bool,
) -> Unit {
  if json_get_string(node, "type").unwrap_or("") == "element" {
    let tag = json_get_string(node, "tagName").unwrap_or("")
    if skip_containers && cs_is_container_comment_block(tag) {
      return
    }
    match json_get_object(node, "properties") {
      Some(props) =>
        match json_get_string(props, "dataCommentId") {
          Some(id) if id.length() > 0 =>
            if seen.get(id) != Some(true) {
              seen.set(id, true)
              out.push(id)
            }
          _ => ()
        }
      None => ()
    }
  }
  match json_get_array(node, "children") {
    Some(children) =>
      for i = 0; i < children.length(); i = i + 1 {
        match children[i] {
          Json::Object(c) => cs_collect_comment_ids(c, out, seen, skip_containers)
          _ => ()
        }
      }
    None => ()
  }
}

///|
fn cs_is_non_whitespace_inline(node : Map[String, Json]) -> Bool {
  if json_get_string(node, "type").unwrap_or("") == "text" {
    match json_get_string(node, "value") {
      Some(v) => trim_ws(v).length() > 0
      None => false
    }
  } else {
    true
  }
}

///|
fn cs_node_raw_bounds(node : Map[String, Json]) -> (Bool, Int, Int) {
  let (has_pos, s, e) = cs_pos_offsets(node)
  if has_pos && e > s {
    (true, s, e)
  } else {
    (false, 0, 0)
  }
}

///|
fn cs_tight_inline_bounds_visit(
  node : Map[String, Json],
  state : Array[Int], // [has, min_start, max_end]
) -> Unit {
  if !cs_is_non_whitespace_inline(node) {
    return
  }
  let (has_own, s, e) = cs_node_raw_bounds(node)
  if has_own {
    if state[0] == 0 {
      state[0] = 1
      state[1] = s
      state[2] = e
    } else {
      if s < state[1] {
        state[1] = s
      }
      if e > state[2] {
        state[2] = e
      }
    }
    return
  }
  match json_get_array(node, "children") {
    Some(children) =>
      for i = 0; i < children.length(); i = i + 1 {
        match children[i] {
          Json::Object(c) => cs_tight_inline_bounds_visit(c, state)
          _ => ()
        }
      }
    None => ()
  }
}

///|
fn cs_tight_inline_raw_bounds(nodes : Array[Json]) -> (Bool, Int, Int) {
  let state : Array[Int] = [0, 0, 0]
  for i = 0; i < nodes.length(); i = i + 1 {
    match nodes[i] {
      Json::Object(m) => cs_tight_inline_bounds_visit(m, state)
      _ => ()
    }
  }
  if state[0] == 1 && state[2] > state[1] {
    (true, state[1], state[2])
  } else {
    (false, 0, 0)
  }
}

///|
fn cs_make_host_json(
  index : Int,
  ids : Array[String],
  has_pos : Bool,
  start : Int,
  end : Int,
) -> Json {
  let obj : Map[String, Json] = Map([])
  obj.set("index", Json::number(index.to_double()))
  obj.set("highlightedIds", Json::array(ids.map(fn(s) { Json::string(s) })))
  obj.set("hasPos", Json::boolean(has_pos))
  obj.set("start", Json::number(start.to_double()))
  obj.set("end", Json::number(end.to_double()))
  Json::object(obj)
}

///|
fn cs_collect_hosts_rec(
  node : Map[String, Json],
  hosts : Array[Json],
) -> Unit {
  let children = match json_get_array(node, "children") {
    Some(arr) if arr.length() > 0 => arr
    _ => return
  }
  let is_li = json_get_string(node, "type").unwrap_or("") == "element" &&
    json_get_string(node, "tagName").unwrap_or("") == "li"
  if is_li {
    let mut own_ids : Array[String] = []
    let mut own_seen : Map[String, Bool] = Map([])
    let mut own_buf : Array[Json] = []
    let flush = fn() {
      if own_buf.length() == 0 {
        return
      }
      let mut has_vis = own_ids.length() > 0
      if !has_vis {
        for k = 0; k < own_buf.length(); k = k + 1 {
          match own_buf[k] {
            Json::Object(m) if cs_is_non_whitespace_inline(m) => {
              has_vis = true
              break
            }
            _ => ()
          }
        }
      }
      if has_vis {
        let (hp, st, en) = cs_tight_inline_raw_bounds(own_buf)
        hosts.push(cs_make_host_json(hosts.length(), own_ids, hp, st, en))
      }
      own_ids = []
      own_seen = Map([])
      own_buf = []
    }
    for i = 0; i < children.length(); i = i + 1 {
      let child = match children[i] {
        Json::Object(m) => m
        _ => {
          own_buf.push(children[i])
          continue
        }
      }
      let ctype = json_get_string(child, "type").unwrap_or("")
      let ctag = json_get_string(child, "tagName").unwrap_or("")
      if ctype == "element" && cs_is_leaf_comment_block(ctag) {
        flush()
        let cids : Array[String] = []
        let cseen : Map[String, Bool] = Map([])
        cs_collect_comment_ids(child, cids, cseen, false)
        let (ohp, ost, oen) = cs_node_raw_bounds(child)
        let (hp, st, en) = if ohp || ctag != "tr" {
          (ohp, ost, oen)
        } else {
          cs_tight_inline_raw_bounds(
            json_get_array(child, "children").unwrap_or([]),
          )
        }
        hosts.push(cs_make_host_json(hosts.length(), cids, hp, st, en))
        continue
      }
      if ctype == "element" &&
        (cs_is_container_comment_block(ctag) || ctag == "table") {
        flush()
        cs_collect_hosts_rec(child, hosts)
        continue
      }
      cs_collect_comment_ids(child, own_ids, own_seen, true)
      own_buf.push(children[i])
    }
    flush()
    return
  }

  for i = 0; i < children.length(); i = i + 1 {
    let child = match children[i] {
      Json::Object(m) => m
      _ => continue
    }
    let ctype = json_get_string(child, "type").unwrap_or("")
    let ctag = json_get_string(child, "tagName").unwrap_or("")
    if ctype == "element" && cs_is_leaf_comment_block(ctag) {
      let cids : Array[String] = []
      let cseen : Map[String, Bool] = Map([])
      cs_collect_comment_ids(child, cids, cseen, false)
      let (ohp, ost, oen) = cs_node_raw_bounds(child)
      let (hp, st, en) = if ohp || ctag != "tr" {
        (ohp, ost, oen)
      } else {
        cs_tight_inline_raw_bounds(
          json_get_array(child, "children").unwrap_or([]),
        )
      }
      hosts.push(cs_make_host_json(hosts.length(), cids, hp, st, en))
      continue
    }
    cs_collect_hosts_rec(child, hosts)
  }
}

///|
#export_name("csWrapSelectionsAndCollectHostsJson")
pub fn cs_wrap_selections_and_collect_hosts_json(
  tree_json : String,
  mapped_ranges_json : String,
) -> MbtWrapAndHostsResult {
  let root = match parse_json_safe(tree_json) {
    Some(Json::Object(m)) => m
    _ => return { treeJson: tree_json, highlighted: false, hostsJson: "[]" }
  }
  let mapped_ranges = cs_parse_mapped_ranges(mapped_ranges_json)
  let state : Array[Int] = [0, 0]
  if mapped_ranges.length() > 0 {
    cs_wrap_visit(root, mapped_ranges, state)
  }
  let hosts : Array[Json] = []
  cs_collect_hosts_rec(root, hosts)
  {
    treeJson: Json::object(root).stringify(),
    highlighted: state[1] == 1,
    hostsJson: Json::array(hosts).stringify(),
  }
}

///|
fn cs_collect_anchor_end_offsets(
  node : Map[String, Json],
  cursor : Array[Int],
  out : Map[String, Int],
  skip_containers : Bool,
) -> Unit {
  if json_get_string(node, "type").unwrap_or("") == "text" {
    match json_get_string(node, "value") {
      Some(v) => cursor[0] = cursor[0] + v.length()
      None => ()
    }
    return
  }
  let is_el = json_get_string(node, "type").unwrap_or("") == "element"
  if is_el &&
    skip_containers &&
    cs_is_container_comment_block(json_get_string(node, "tagName").unwrap_or("")) {
    return
  }
  match json_get_array(node, "children") {
    Some(children) =>
      for i = 0; i < children.length(); i = i + 1 {
        match children[i] {
          Json::Object(c) =>
            cs_collect_anchor_end_offsets(c, cursor, out, skip_containers)
          _ => ()
        }
      }
    None => ()
  }
  if is_el {
    match json_get_object(node, "properties") {
      Some(props) =>
        match json_get_string(props, "dataCommentId") {
          Some(id) if id.length() > 0 => out.set(id, cursor[0])
          _ => ()
        }
      None => ()
    }
  }
}

///|
fn cs_parse_ids_by_host(json_str : String) -> Map[Int, Array[String]] {
  let out : Map[Int, Array[String]] = Map([])
  match parse_json_safe(json_str) {
    Some(Json::Object(m)) =>
      m.each(fn(k, v) {
        let host_idx = cs_parse_int_simple(k)
        match v {
          Json::Array(arr) => {
            let ids : Array[String] = []
            for i = 0; i < arr.length(); i = i + 1 {
              match arr[i] {
                Json::String(s) => ids.push(s)
                _ => ()
              }
            }
            out.set(host_idx, ids)
          }
          _ => ()
        }
      })
    _ => ()
  }
  out
}

///|
fn cs_parse_int_simple(s : String) -> Int {
  let mut n = 0
  for i = 0; i < s.length(); i = i + 1 {
    let cu = s.code_unit_at(i).to_int()
    if is_ascii_digit_cu(cu) {
      n = n * 10 + (cu - 48)
    }
  }
  n
}

///|
fn cs_collect_splittable_rec(
  node : Map[String, Json],
  ids_by_host : Map[Int, Array[String]],
  cursor : Array[Int],
  out : Array[Json],
) -> Unit {
  let children = match json_get_array(node, "children") {
    Some(arr) if arr.length() > 0 => arr
    _ => return
  }
  let is_li = json_get_string(node, "type").unwrap_or("") == "element" &&
    json_get_string(node, "tagName").unwrap_or("") == "li"
  if is_li {
    let mut own_ids : Array[String] = []
    let mut own_seen : Map[String, Bool] = Map([])
    let mut own_buf : Array[Json] = []
    let flush = fn() {
      if own_buf.length() == 0 {
        return
      }
      let mut has_vis = own_ids.length() > 0
      if !has_vis {
        for k = 0; k < own_buf.length(); k = k + 1 {
          match own_buf[k] {
            Json::Object(m) if cs_is_non_whitespace_inline(m) => {
              has_vis = true
              break
            }
            _ => ()
          }
        }
      }
      if has_vis {
        let h_idx = cursor[0]
        cursor[0] = h_idx + 1
        match ids_by_host.get(h_idx) {
          Some(fresh) if fresh.length() > 0 => {
            let off : Array[Int] = [0]
            let ends : Map[String, Int] = Map([])
            for k = 0; k < own_buf.length(); k = k + 1 {
              match own_buf[k] {
                Json::Object(m) =>
                  cs_collect_anchor_end_offsets(m, off, ends, true)
                _ => ()
              }
            }
            let ends_obj : Map[String, Json] = Map([])
            ends.each(fn(k, v) { ends_obj.set(k, Json::number(v.to_double())) })
            let rec : Map[String, Json] = Map([])
            rec.set("hostIndex", Json::number(h_idx.to_double()))
            rec.set("totalLen", Json::number(off[0].to_double()))
            rec.set("anchorEnds", Json::object(ends_obj))
            out.push(Json::object(rec))
          }
          _ => ()
        }
      }
      own_ids = []
      own_seen = Map([])
      own_buf = []
    }
    for i = 0; i < children.length(); i = i + 1 {
      let child = match children[i] {
        Json::Object(m) => m
        _ => {
          own_buf.push(children[i])
          continue
        }
      }
      let ctype = json_get_string(child, "type").unwrap_or("")
      let ctag = json_get_string(child, "tagName").unwrap_or("")
      if ctype == "element" && cs_is_leaf_comment_block(ctag) {
        flush()
        let h_idx = cursor[0]
        cursor[0] = h_idx + 1
        if ctag == "p" {
          match ids_by_host.get(h_idx) {
            Some(fresh) if fresh.length() > 0 => {
              let off : Array[Int] = [0]
              let ends : Map[String, Int] = Map([])
              cs_collect_anchor_end_offsets(child, off, ends, false)
              let ends_obj : Map[String, Json] = Map([])
              ends.each(fn(k, v) { ends_obj.set(k, Json::number(v.to_double())) })
              let rec : Map[String, Json] = Map([])
              rec.set("hostIndex", Json::number(h_idx.to_double()))
              rec.set("totalLen", Json::number(off[0].to_double()))
              rec.set("anchorEnds", Json::object(ends_obj))
              out.push(Json::object(rec))
            }
            _ => ()
          }
        }
        continue
      }
      if ctype == "element" &&
        (cs_is_container_comment_block(ctag) || ctag == "table") {
        flush()
        cs_collect_splittable_rec(child, ids_by_host, cursor, out)
        continue
      }
      cs_collect_comment_ids(child, own_ids, own_seen, true)
      own_buf.push(children[i])
    }
    flush()
    return
  }

  for i = 0; i < children.length(); i = i + 1 {
    let child = match children[i] {
      Json::Object(m) => m
      _ => continue
    }
    let ctype = json_get_string(child, "type").unwrap_or("")
    let ctag = json_get_string(child, "tagName").unwrap_or("")
    if ctype == "element" && cs_is_leaf_comment_block(ctag) {
      let h_idx = cursor[0]
      cursor[0] = h_idx + 1
      if ctag == "p" {
        match ids_by_host.get(h_idx) {
          Some(fresh) if fresh.length() > 0 => {
            let off : Array[Int] = [0]
            let ends : Map[String, Int] = Map([])
            cs_collect_anchor_end_offsets(child, off, ends, false)
            let ends_obj : Map[String, Json] = Map([])
            ends.each(fn(k, v) { ends_obj.set(k, Json::number(v.to_double())) })
            let rec : Map[String, Json] = Map([])
            rec.set("hostIndex", Json::number(h_idx.to_double()))
            rec.set("totalLen", Json::number(off[0].to_double()))
            rec.set("anchorEnds", Json::object(ends_obj))
            out.push(Json::object(rec))
          }
          _ => ()
        }
      }
      continue
    }
    cs_collect_splittable_rec(child, ids_by_host, cursor, out)
  }
}

///|
#export_name("csCollectSplittableHostAnchorEndsJson")
pub fn cs_collect_splittable_host_anchor_ends_json(
  tree_json : String,
  ids_by_host_json : String,
) -> String {
  let root = match parse_json_safe(tree_json) {
    Some(Json::Object(m)) => m
    _ => return "[]"
  }
  let ids_by_host = cs_parse_ids_by_host(ids_by_host_json)
  let cursor : Array[Int] = [0]
  let out : Array[Json] = []
  cs_collect_splittable_rec(root, ids_by_host, cursor, out)
  Json::array(out).stringify()
}

///|
fn cs_hast_visible_length(node : Map[String, Json]) -> Int {
  if json_get_string(node, "type").unwrap_or("") == "text" {
    return json_get_string(node, "value").unwrap_or("").length()
  }
  match json_get_array(node, "children") {
    Some(children) => {
      let mut total = 0
      for i = 0; i < children.length(); i = i + 1 {
        match children[i] {
          Json::Object(c) => total = total + cs_hast_visible_length(c)
          _ => ()
        }
      }
      total
    }
    None => 0
  }
}

///|
fn cs_clone_shallow_with_children(
  node : Map[String, Json],
  new_children : Array[Json],
) -> Map[String, Json] {
  let copy : Map[String, Json] = Map([])
  node.each(fn(k, v) {
    if k == "properties" {
      match v {
        Json::Object(pm) => {
          let pcopy : Map[String, Json] = Map([])
          pm.each(fn(pk, pv) { pcopy.set(pk, pv) })
          copy.set("properties", Json::object(pcopy))
        }
        _ => copy.set(k, v)
      }
    } else {
      copy.set(k, v)
    }
  })
  copy.set("children", Json::array(new_children))
  copy
}

///|
fn cs_split_hast_nodes_at_offset(
  nodes : Array[Json],
  cut_offset : Int,
) -> (Array[Json], Array[Json]) {
  let left : Array[Json] = []
  let right : Array[Json] = []
  let mut offset = 0
  for i = 0; i < nodes.length(); i = i + 1 {
    let node = match nodes[i] {
      Json::Object(m) => m
      other => {
        if offset <= cut_offset {
          left.push(other)
        } else {
          right.push(other)
        }
        continue
      }
    }
    let len = cs_hast_visible_length(node)
    if len == 0 {
      if offset == cut_offset &&
        json_get_string(node, "type").unwrap_or("") == "element" &&
        json_get_string(node, "tagName").unwrap_or("") == "br" {
        continue
      }
      if offset <= cut_offset {
        left.push(nodes[i])
      } else {
        right.push(nodes[i])
      }
      continue
    }
    let end = offset + len
    if end <= cut_offset {
      left.push(nodes[i])
    } else if offset >= cut_offset {
      right.push(nodes[i])
    } else if json_get_string(node, "type").unwrap_or("") == "text" {
      match json_get_string(node, "value") {
        Some(v) => {
          let local_cut = cut_offset - offset
          left.push(Json::object(cs_slice_text_node_obj(node, v, 0, local_cut)))
          right.push(
            Json::object(cs_slice_text_node_obj(node, v, local_cut, v.length())),
          )
        }
        None => left.push(nodes[i])
      }
    } else {
      match json_get_array(node, "children") {
        Some(ch) => {
          let (sl, sr) = cs_split_hast_nodes_at_offset(ch, cut_offset - offset)
          if sl.length() > 0 {
            left.push(Json::object(cs_clone_shallow_with_children(node, sl)))
          }
          if sr.length() > 0 {
            right.push(Json::object(cs_clone_shallow_with_children(node, sr)))
          }
        }
        None => left.push(nodes[i])
      }
    }
    offset = end
  }
  (left, right)
}

///|
fn cs_split_hast_nodes_at_offsets(
  nodes : Array[Json],
  sorted_offsets : Array[Int],
) -> Array[Array[Json]] {
  let segments : Array[Array[Json]] = []
  let mut remaining = nodes
  let mut consumed = 0
  for i = 0; i < sorted_offsets.length(); i = i + 1 {
    let off = sorted_offsets[i]
    let diff = off - consumed
    let local_cut = if diff > 0 { diff } else { 0 }
    let (left, right) = cs_split_hast_nodes_at_offset(remaining, local_cut)
    segments.push(left)
    remaining = right
    consumed = off
  }
  segments.push(remaining)
  segments
}

///|
fn cs_count_row_columns(row : Map[String, Json]) -> Int {
  let children = match json_get_array(row, "children") {
    Some(arr) => arr
    None => return 0
  }
  let mut cols = 0
  for i = 0; i < children.length(); i = i + 1 {
    let cell = match children[i] {
      Json::Object(m) => m
      _ => continue
    }
    if json_get_string(cell, "type").unwrap_or("") != "element" {
      continue
    }
    let tag = json_get_string(cell, "tagName").unwrap_or("")
    if tag != "th" && tag != "td" {
      continue
    }
    let span = match json_get_object(cell, "properties") {
      Some(props) => {
        let raw_opt = match props.get("colSpan") {
          Some(v) => Some(v)
          None => props.get("colspan")
        }
        match raw_opt {
          Some(Json::Number(n, ..)) if n > 0.0 => n.floor().to_int()
          Some(Json::String(s)) => {
            let parsed = cs_parse_int_simple(s)
            if parsed > 0 { parsed } else { 1 }
          }
          _ => 1
        }
      }
      None => 1
    }
    cols = cols + span
  }
  cols
}

///|
fn cs_count_table_columns_rec(node : Map[String, Json], max_cols : Array[Int]) -> Unit {
  let children = match json_get_array(node, "children") {
    Some(arr) => arr
    None => return
  }
  for i = 0; i < children.length(); i = i + 1 {
    let child = match children[i] {
      Json::Object(m) => m
      _ => continue
    }
    if json_get_string(child, "type").unwrap_or("") != "element" {
      continue
    }
    let tag = json_get_string(child, "tagName").unwrap_or("")
    if tag == "tr" {
      let cols = cs_count_row_columns(child)
      if cols > max_cols[0] {
        max_cols[0] = cols
      }
    } else if tag == "thead" || tag == "tbody" || tag == "tfoot" {
      cs_count_table_columns_rec(child, max_cols)
    }
  }
}

///|
fn cs_count_table_columns(table : Map[String, Json]) -> Int {
  let max_cols : Array[Int] = [0]
  cs_count_table_columns_rec(table, max_cols)
  if max_cols[0] > 1 { max_cols[0] } else { 1 }
}

///|
fn cs_make_comment_slot_node(
  ids : Array[String],
  table_row_col_span : Int,
) -> Map[String, Json] {
  let joined = StringBuilder()
  for i = 0; i < ids.length(); i = i + 1 {
    if i > 0 {
      joined.write_char(',')
    }
    joined.write_string(ids[i])
  }
  let props : Map[String, Json] = Map([])
  props.set("dataCommentIds", Json::string(joined.to_string()))
  if table_row_col_span > 0 {
    props.set("dataTableRowColspan", Json::string(table_row_col_span.to_string()))
  }
  let el : Map[String, Json] = Map([])
  el.set("type", Json::string("element"))
  el.set("tagName", Json::string(cs_inline_comment_slot_tag))
  el.set("properties", Json::object(props))
  el.set("children", Json::array([]))
  el
}

///|
priv struct CsHostSplitPlan {
  split_buckets : Map[Int, Array[String]]
  sorted_offsets : Array[Int]
  after_ids : Array[String]
}

///|
fn cs_parse_split_plans(json_str : String) -> Map[Int, CsHostSplitPlan] {
  let out : Map[Int, CsHostSplitPlan] = Map([])
  match parse_json_safe(json_str) {
    Some(Json::Object(m)) =>
      m.each(fn(k, v) {
        let host_idx = cs_parse_int_simple(k)
        match v {
          Json::Object(pm) => {
            let buckets : Map[Int, Array[String]] = Map([])
            let offsets : Array[Int] = []
            match json_get_object(pm, "splitBuckets") {
              Some(bm) =>
                bm.each(fn(ok, ov) {
                  let off = cs_parse_int_simple(ok)
                  match ov {
                    Json::Array(arr) => {
                      let ids : Array[String] = []
                      for i = 0; i < arr.length(); i = i + 1 {
                        match arr[i] {
                          Json::String(s) => ids.push(s)
                          _ => ()
                        }
                      }
                      buckets.set(off, ids)
                      offsets.push(off)
                    }
                    _ => ()
                  }
                })
              None => ()
            }
            offsets.sort()
            let after : Array[String] = []
            match json_get_array(pm, "afterIds") {
              Some(arr) =>
                for i = 0; i < arr.length(); i = i + 1 {
                  match arr[i] {
                    Json::String(s) => after.push(s)
                    _ => ()
                  }
                }
              None => ()
            }
            out.set(host_idx, {
              split_buckets: buckets,
              sorted_offsets: offsets,
              after_ids: after,
            })
          }
          _ => ()
        }
      })
    _ => ()
  }
  out
}

///|
fn cs_emit_block_with_slots(
  block_node : Map[String, Json],
  fresh : Array[String],
  host_idx : Int,
  split_plans : Map[Int, CsHostSplitPlan],
  split_group_seq : Array[Int],
  target : Array[Json],
  table_col_span : Int,
) -> Unit {
  if fresh.length() == 0 {
    target.push(Json::object(block_node))
    return
  }
  let tag = json_get_string(block_node, "tagName").unwrap_or("")
  let row_col_span = if tag == "tr" {
    let rc = if table_col_span > 0 {
      table_col_span
    } else {
      cs_count_row_columns(block_node)
    }
    if rc > 1 { rc } else { 1 }
  } else {
    0
  }
  if tag != "p" {
    target.push(Json::object(block_node))
    target.push(Json::object(cs_make_comment_slot_node(fresh, row_col_span)))
    return
  }
  let plan = match split_plans.get(host_idx) {
    Some(p) if p.sorted_offsets.length() > 0 => p
    _ => {
      target.push(Json::object(block_node))
      target.push(Json::object(cs_make_comment_slot_node(fresh, 0)))
      return
    }
  }
  let ch = match json_get_array(block_node, "children") {
    Some(arr) => arr
    None => {
      target.push(Json::object(block_node))
      target.push(Json::object(cs_make_comment_slot_node(fresh, 0)))
      return
    }
  }
  let group_id = "g" + split_group_seq[0].to_string()
  split_group_seq[0] = split_group_seq[0] + 1
  let segments = cs_split_hast_nodes_at_offsets(ch, plan.sorted_offsets)
  for i = 0; i < segments.length(); i = i + 1 {
    if segments[i].length() > 0 {
      let part = cs_clone_shallow_with_children(block_node, segments[i])
      let props : Map[String, Json] = Map([])
      match json_get_object(part, "properties") {
        Some(pm) => pm.each(fn(k, v) { props.set(k, v) })
        None => ()
      }
      props.set("dataCommentSplitGroup", Json::string(group_id))
      props.set(
        "dataCommentSplitPart",
        Json::string(if i == 0 { "first" } else { "cont" }),
      )
      part.set("properties", Json::object(props))
      target.push(Json::object(part))
    }
    if i < plan.sorted_offsets.length() {
      let ids = plan.split_buckets.get(plan.sorted_offsets[i]).unwrap()
      target.push(Json::object(cs_make_comment_slot_node(ids, 0)))
    }
  }
  if plan.after_ids.length() > 0 {
    target.push(Json::object(cs_make_comment_slot_node(plan.after_ids, 0)))
  }
}

///|
fn cs_emit_tight_li_with_slots(
  inline_nodes : Array[Json],
  fresh : Array[String],
  host_idx : Int,
  split_plans : Map[Int, CsHostSplitPlan],
  target : Array[Json],
) -> Unit {
  if fresh.length() == 0 {
    for i = 0; i < inline_nodes.length(); i = i + 1 {
      target.push(inline_nodes[i])
    }
    return
  }
  let plan = match split_plans.get(host_idx) {
    Some(p) if p.sorted_offsets.length() > 0 && inline_nodes.length() > 0 => p
    _ => {
      for i = 0; i < inline_nodes.length(); i = i + 1 {
        target.push(inline_nodes[i])
      }
      target.push(Json::object(cs_make_comment_slot_node(fresh, 0)))
      return
    }
  }
  let segments = cs_split_hast_nodes_at_offsets(inline_nodes, plan.sorted_offsets)
  for i = 0; i < segments.length(); i = i + 1 {
    for k = 0; k < segments[i].length(); k = k + 1 {
      target.push(segments[i][k])
    }
    if i < plan.sorted_offsets.length() {
      let ids = plan.split_buckets.get(plan.sorted_offsets[i]).unwrap()
      target.push(Json::object(cs_make_comment_slot_node(ids, 0)))
    }
  }
  if plan.after_ids.length() > 0 {
    target.push(Json::object(cs_make_comment_slot_node(plan.after_ids, 0)))
  }
}

///|
fn cs_emit_leaf_block(
  child : Map[String, Json],
  ids_by_host : Map[Int, Array[String]],
  split_plans : Map[Int, CsHostSplitPlan],
  host_cursor : Array[Int],
  split_group_seq : Array[Int],
  target : Array[Json],
  table_col_span : Int,
) -> Unit {
  let h_idx = host_cursor[0]
  host_cursor[0] = h_idx + 1
  let ids = ids_by_host.get(h_idx).unwrap_or([])
  let ctag = json_get_string(child, "tagName").unwrap_or("")
  if ctag == "p" && ids.length() > 0 {
    let orig_json = Json::object(child)
    let copy : Map[String, Json] = Map([])
    child.each(fn(k, v) { copy.set(k, v) })
    copy.set("paragraphEnd", Json::null())
    cs_emit_block_with_slots(
      copy,
      ids,
      h_idx,
      split_plans,
      split_group_seq,
      target,
      table_col_span,
    )
    if target.length() > 0 {
      match target[target.length() - 1] {
        Json::Object(last_m) => last_m.set("paragraphEnd", orig_json)
        _ => ()
      }
    }
  } else {
    cs_emit_block_with_slots(
      child,
      ids,
      h_idx,
      split_plans,
      split_group_seq,
      target,
      table_col_span,
    )
  }
}

///|
fn cs_emit_slots_rec(
  node : Map[String, Json],
  ids_by_host : Map[Int, Array[String]],
  split_plans : Map[Int, CsHostSplitPlan],
  host_cursor : Array[Int],
  split_group_seq : Array[Int],
  enclosing_table_col_span : Int,
) -> Unit {
  let children = match json_get_array(node, "children") {
    Some(arr) if arr.length() > 0 => arr
    _ => return
  }
  let ntype = json_get_string(node, "type").unwrap_or("")
  let ntag = json_get_string(node, "tagName").unwrap_or("")
  let next_col_span = if ntype == "element" && ntag == "table" {
    cs_count_table_columns(node)
  } else {
    enclosing_table_col_span
  }
  let next_children : Array[Json] = []

  if ntype == "element" && ntag == "li" {
    let mut own_ids : Array[String] = []
    let mut own_seen : Map[String, Bool] = Map([])
    let mut own_buf : Array[Json] = []
    let flush = fn() {
      if own_buf.length() == 0 {
        return
      }
      let mut has_vis = own_ids.length() > 0
      if !has_vis {
        for k = 0; k < own_buf.length(); k = k + 1 {
          match own_buf[k] {
            Json::Object(m) if cs_is_non_whitespace_inline(m) => {
              has_vis = true
              break
            }
            _ => ()
          }
        }
      }
      if has_vis {
        let h_idx = host_cursor[0]
        host_cursor[0] = h_idx + 1
        let ids = ids_by_host.get(h_idx).unwrap_or([])
        cs_emit_tight_li_with_slots(own_buf, ids, h_idx, split_plans, next_children)
      } else {
        for k = 0; k < own_buf.length(); k = k + 1 {
          next_children.push(own_buf[k])
        }
      }
      own_ids = []
      own_seen = Map([])
      own_buf = []
    }
    for i = 0; i < children.length(); i = i + 1 {
      let child = match children[i] {
        Json::Object(m) => m
        _ => {
          own_buf.push(children[i])
          continue
        }
      }
      let ctype = json_get_string(child, "type").unwrap_or("")
      let ctag = json_get_string(child, "tagName").unwrap_or("")
      if ctype == "element" && cs_is_leaf_comment_block(ctag) {
        flush()
        cs_emit_leaf_block(
          child,
          ids_by_host,
          split_plans,
          host_cursor,
          split_group_seq,
          next_children,
          next_col_span,
        )
        continue
      }
      if ctype == "element" && cs_is_container_comment_block(ctag) {
        flush()
        cs_emit_slots_rec(
          child,
          ids_by_host,
          split_plans,
          host_cursor,
          split_group_seq,
          next_col_span,
        )
        next_children.push(Json::object(child))
        continue
      }
      if ctype == "element" && ctag == "table" {
        flush()
        cs_emit_slots_rec(
          child,
          ids_by_host,
          split_plans,
          host_cursor,
          split_group_seq,
          0,
        )
        next_children.push(Json::object(child))
        continue
      }
      cs_collect_comment_ids(child, own_ids, own_seen, true)
      own_buf.push(children[i])
    }
    flush()
    node.set("children", Json::array(next_children))
    return
  }

  for i = 0; i < children.length(); i = i + 1 {
    let child = match children[i] {
      Json::Object(m) => m
      other => {
        next_children.push(other)
        continue
      }
    }
    let ctype = json_get_string(child, "type").unwrap_or("")
    let ctag = json_get_string(child, "tagName").unwrap_or("")
    if ctype == "element" && cs_is_leaf_comment_block(ctag) {
      cs_emit_leaf_block(
        child,
        ids_by_host,
        split_plans,
        host_cursor,
        split_group_seq,
        next_children,
        next_col_span,
      )
      continue
    }
    cs_emit_slots_rec(
      child,
      ids_by_host,
      split_plans,
      host_cursor,
      split_group_seq,
      next_col_span,
    )
    next_children.push(Json::object(child))
  }
  node.set("children", Json::array(next_children))
}

///|
#export_name("csEmitInlineCommentSlotsJson")
pub fn cs_emit_inline_comment_slots_json(
  tree_json : String,
  ids_by_host_json : String,
  unowned_ids_json : String,
  split_plans_json : String,
) -> String {
  let root = match parse_json_safe(tree_json) {
    Some(Json::Object(m)) => m
    _ => return tree_json
  }
  let ids_by_host = cs_parse_ids_by_host(ids_by_host_json)
  let split_plans = cs_parse_split_plans(split_plans_json)
  let host_cursor : Array[Int] = [0]
  let split_group_seq : Array[Int] = [0]
  cs_emit_slots_rec(root, ids_by_host, split_plans, host_cursor, split_group_seq, 0)

  let unowned : Array[String] = []
  match parse_json_safe(unowned_ids_json) {
    Some(Json::Array(arr)) =>
      for i = 0; i < arr.length(); i = i + 1 {
        match arr[i] {
          Json::String(s) => unowned.push(s)
          _ => ()
        }
      }
    _ => ()
  }
  if unowned.length() > 0 {
    match json_get_array(root, "children") {
      Some(children) => {
        let next : Array[Json] = []
        for i = 0; i < children.length(); i = i + 1 {
          next.push(children[i])
        }
        next.push(Json::object(cs_make_comment_slot_node(unowned, 0)))
        root.set("children", Json::array(next))
      }
      None => ()
    }
  }
  Json::object(root).stringify()
}
