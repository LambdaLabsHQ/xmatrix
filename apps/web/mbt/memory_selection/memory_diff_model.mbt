///| Rich-text Memory diff compaction, single-paragraph preview clipping,
/// removal folding, and revision summary awaiting logic.

///|
let mdm_fold_removed_min_chars : Int = 120

///|
let mdm_summary_await_window_ms : Double = 45000.0

///|
pub(all) struct MbtCompactRichDiffResult {
  docJson : String
  elidedChars : Int
}

///|
priv struct MdmCompactOptions {
  min_line_chars : Int
  lead_context : Int
  tail_context : Int
  bridge_side : Int
  min_saved_chars : Int
}

///|
fn mdm_is_textblock_type(node_type : String) -> Bool {
  node_type == "paragraph" ||
  node_type == "heading" ||
  node_type == "table_cell" ||
  node_type == "table_header"
}

///|
fn mdm_is_slug_char(s : String) -> Bool {
  if s.length() == 0 {
    return false
  }
  let cu = s.code_unit_at(0).to_int()
  if cu < 128 {
    is_ascii_alnum_cu(cu) || cu == 95 || cu == 45
  } else {
    !is_js_ws_cu(cu) &&
    cu != 0x3001 &&
    cu != 0x3002 &&
    cu != 0xFF0C &&
    cu != 0xFF1A &&
    cu != 0xFF1B &&
    cu != 0xFF01 &&
    cu != 0xFF1F &&
    cu != 0xFF08 &&
    cu != 0xFF09
  }
}

///|
fn mdm_match_uuid_at(chars : Array[String], pos : Int) -> Bool {
  if pos + 36 > chars.length() {
    return false
  }
  for k = 0; k < 36; k = k + 1 {
    let ch = chars[pos + k]
    if ch.length() != 1 {
      return false
    }
    let cu = ch.code_unit_at(0).to_int()
    if k == 8 || k == 13 || k == 18 || k == 23 {
      if cu != 45 {
        return false
      }
    } else if !is_ascii_hex_cu(cu) {
      return false
    }
  }
  true
}

///|
fn mdm_match_ci_word(
  chars : Array[String],
  pos : Int,
  word : String,
) -> Bool {
  let wlen = word.length()
  if pos + wlen > chars.length() {
    return false
  }
  for k = 0; k < wlen; k = k + 1 {
    let ch = chars[pos + k]
    if ch.length() != 1 {
      return false
    }
    if ascii_lower_cu(ch.code_unit_at(0).to_int()) !=
      word.code_unit_at(k).to_int() {
      return false
    }
  }
  true
}

///|
fn mdm_entity_ref_spans(chars : Array[String]) -> Array[(Int, Int)] {
  let spans : Array[(Int, Int)] = []
  let len = chars.length()
  let mut has_colon = false
  for i = 0; i < len; i = i + 1 {
    if chars[i] == ":" {
      has_colon = true
      break
    }
  }
  if !has_colon {
    return spans
  }
  let mut i = 0
  while i < len {
    let prefix_len = if mdm_match_ci_word(chars, i, "channel:") {
      8
    } else if mdm_match_ci_word(chars, i, "page:") {
      5
    } else {
      0
    }
    if prefix_len > 0 && mdm_match_uuid_at(chars, i + prefix_len) {
      let mut end = i + prefix_len + 36
      if end < len && chars[end] == "#" {
        let mut slug_end = end + 1
        while slug_end < len && mdm_is_slug_char(chars[slug_end]) {
          slug_end = slug_end + 1
        }
        if slug_end > end + 1 {
          end = slug_end
        }
      }
      spans.push((i, end))
      i = end
      continue
    }
    i = i + 1
  }
  spans
}

///|
fn mdm_is_ascii_word_char(s : String) -> Bool {
  s.length() == 1 && is_ascii_word_cu(s.code_unit_at(0).to_int())
}

///|
fn mdm_slice_leading_tail(chars : Array[String], keep : Int) -> (String, Int) {
  let len = chars.length()
  let mut start = if len - keep > 0 { len - keep } else { 0 }
  let spans = mdm_entity_ref_spans(chars)
  for i = 0; i < spans.length(); i = i + 1 {
    let (sp_start, sp_end) = spans[i]
    if start > sp_start && start < sp_end {
      start = sp_end
      break
    }
  }
  if start > 0 &&
    start < len &&
    mdm_is_ascii_word_char(chars[start - 1]) &&
    mdm_is_ascii_word_char(chars[start]) {
    let mut forward = start
    while forward < len - 6 && mdm_is_ascii_word_char(chars[forward]) {
      forward = forward + 1
    }
    if forward < len - 6 {
      start = forward
    }
  }
  (join_strings(chars, start, len), start)
}

///|
fn mdm_slice_trailing_head(chars : Array[String], keep : Int) -> (String, Int) {
  let len = chars.length()
  let mut end = if keep < len { keep } else { len }
  let spans = mdm_entity_ref_spans(chars)
  for i = 0; i < spans.length(); i = i + 1 {
    let (sp_start, sp_end) = spans[i]
    if end > sp_start && end < sp_end {
      end = sp_start
      break
    }
  }
  if end < len &&
    end > 6 &&
    mdm_is_ascii_word_char(chars[end - 1]) &&
    mdm_is_ascii_word_char(chars[end]) {
    let mut back = end
    while back > 6 && mdm_is_ascii_word_char(chars[back - 1]) {
      back = back - 1
    }
    if back > 6 {
      end = back
    }
  }
  (join_strings(chars, 0, end), len - end)
}

///|
fn mdm_node_type(node : Map[String, Json]) -> String {
  json_get_string(node, "type").unwrap_or("")
}

///|
fn mdm_is_changed_inline(node : Map[String, Json]) -> Bool {
  match json_get_array(node, "marks") {
    Some(marks) => {
      for i = 0; i < marks.length(); i = i + 1 {
        match marks[i] {
          Json::Object(m) => {
            let t = json_get_string(m, "type").unwrap_or("")
            if t == "inserted" || t == "deleted" {
              return true
            }
          }
          _ => ()
        }
      }
      false
    }
    None => false
  }
}

///|
fn mdm_is_atomic_inline(node : Map[String, Json]) -> Bool {
  if mdm_node_type(node) != "text" {
    return true
  }
  match json_get_array(node, "marks") {
    Some(marks) => {
      for i = 0; i < marks.length(); i = i + 1 {
        match marks[i] {
          Json::Object(m) => {
            let t = json_get_string(m, "type").unwrap_or("")
            if t == "code" || t == "link" {
              return true
            }
          }
          _ => ()
        }
      }
      false
    }
    None => false
  }
}

///|
fn mdm_inline_node_char_len(node : Map[String, Json]) -> Int {
  let nt = mdm_node_type(node)
  if nt == "text" {
    split_codepoints(json_get_string(node, "text").unwrap_or("")).length()
  } else if nt == "markdown_inline" {
    let src = match json_get_object(node, "attrs") {
      Some(attrs) => json_get_string(attrs, "source").unwrap_or("")
      None => ""
    }
    split_codepoints(src).length()
  } else {
    1
  }
}

///|
fn mdm_inline_nodes_char_len(nodes : Array[Map[String, Json]]) -> Int {
  let mut total = 0
  for i = 0; i < nodes.length(); i = i + 1 {
    total = total + mdm_inline_node_char_len(nodes[i])
  }
  total
}

///|
fn mdm_clone_with_text(
  node : Map[String, Json],
  new_text : String,
) -> Map[String, Json] {
  let copy : Map[String, Json] = Map([])
  node.each(fn(k, v) { copy.set(k, v) })
  copy.set("text", Json::string(new_text))
  copy
}

///|
fn mdm_clone_with_content(
  node : Map[String, Json],
  new_content : Array[Json],
) -> Map[String, Json] {
  let copy : Map[String, Json] = Map([])
  node.each(fn(k, v) { copy.set(k, v) })
  copy.set("content", Json::array(new_content))
  copy
}

///|
fn mdm_make_elided_node(saved : Int) -> Map[String, Json] {
  let attrs : Map[String, Json] = Map([])
  attrs.set("chars", Json::number(saved.to_double()))
  let obj : Map[String, Json] = Map([])
  obj.set("type", Json::string("diff_elided"))
  obj.set("attrs", Json::object(attrs))
  obj
}

///|
fn mdm_take_inline_prefix(
  nodes : Array[Map[String, Json]],
  limit : Int,
  allow_exact_topic_break : Bool,
) -> (Array[Map[String, Json]], Int) {
  let kept : Array[Map[String, Json]] = []
  let mut remaining = limit
  let mut consumed = 0
  for i = 0; i < nodes.length(); i = i + 1 {
    if remaining <= 0 {
      break
    }
    let node = nodes[i]
    let len = mdm_inline_node_char_len(node)
    if len <= remaining {
      kept.push(node)
      remaining = remaining - len
      consumed = consumed + len
      continue
    }
    if mdm_node_type(node) == "text" &&
      (!mdm_is_atomic_inline(node) || allow_exact_topic_break) {
      let chars = split_codepoints(json_get_string(node, "text").unwrap_or(""))
      let sliced = if allow_exact_topic_break {
        let take_n = if remaining < chars.length() {
          remaining
        } else {
          chars.length()
        }
        join_strings(chars, 0, take_n)
      } else {
        mdm_slice_trailing_head(chars, remaining).0
      }
      if sliced.length() > 0 {
        kept.push(mdm_clone_with_text(node, sliced))
        consumed = consumed + split_codepoints(sliced).length()
      }
      break
    }
    if consumed == 0 && len <= remaining + 12 {
      kept.push(node)
      consumed = consumed + len
    }
    break
  }
  (kept, consumed)
}

///|
fn mdm_take_inline_suffix(
  nodes : Array[Map[String, Json]],
  limit : Int,
) -> (Array[Map[String, Json]], Int) {
  let rev : Array[Map[String, Json]] = []
  let mut remaining = limit
  let mut consumed = 0
  for i = nodes.length() - 1; i >= 0; i = i - 1 {
    if remaining <= 0 {
      break
    }
    let node = nodes[i]
    let len = mdm_inline_node_char_len(node)
    if len <= remaining {
      rev.push(node)
      remaining = remaining - len
      consumed = consumed + len
      continue
    }
    if mdm_node_type(node) == "text" && !mdm_is_atomic_inline(node) {
      let chars = split_codepoints(json_get_string(node, "text").unwrap_or(""))
      let sliced = mdm_slice_leading_tail(chars, remaining).0
      if sliced.length() > 0 {
        rev.push(mdm_clone_with_text(node, sliced))
        consumed = consumed + split_codepoints(sliced).length()
      }
      break
    }
    if consumed == 0 && len <= remaining + 12 {
      rev.push(node)
      consumed = consumed + len
    }
    break
  }
  let out : Array[Map[String, Json]] = []
  for i = rev.length() - 1; i >= 0; i = i - 1 {
    out.push(rev[i])
  }
  (out, consumed)
}

///|
fn mdm_topic_prefix_length(nodes : Array[Map[String, Json]]) -> Int {
  let mut offset = 0
  for i = 0; i < nodes.length(); i = i + 1 {
    if offset >= 28 {
      return 0
    }
    let node = nodes[i]
    if mdm_node_type(node) != "text" {
      offset = offset + mdm_inline_node_char_len(node)
      continue
    }
    let chars = split_codepoints(json_get_string(node, "text").unwrap_or(""))
    for j = 0; j < chars.length() && offset + j < 28; j = j + 1 {
      if offset + j >= 2 && (chars[j] == "：" || chars[j] == ":") {
        return offset + j + 1
      }
    }
    offset = offset + chars.length()
  }
  0
}

///|
fn mdm_extract_node_objs(arr : Array[Json]) -> Array[Map[String, Json]] {
  let out : Array[Map[String, Json]] = []
  for i = 0; i < arr.length(); i = i + 1 {
    match arr[i] {
      Json::Object(m) => out.push(m)
      _ => ()
    }
  }
  out
}

///|
fn mdm_push_all(
  dst : Array[Map[String, Json]],
  src : Array[Map[String, Json]],
) -> Unit {
  for i = 0; i < src.length(); i = i + 1 {
    dst.push(src[i])
  }
}

///|
fn mdm_compact_inline_content(
  nodes : Array[Map[String, Json]],
  opts : MdmCompactOptions,
) -> (Array[Map[String, Json]], Int) {
  let mut total_chars = 0
  let mut has_changed = false
  for i = 0; i < nodes.length(); i = i + 1 {
    total_chars = total_chars + mdm_inline_node_char_len(nodes[i])
    if mdm_is_changed_inline(nodes[i]) {
      has_changed = true
    }
  }
  if !has_changed || total_chars < opts.min_line_chars {
    return (nodes, 0)
  }

  let run_changed : Array[Bool] = []
  let run_nodes : Array[Array[Map[String, Json]]] = []
  for i = 0; i < nodes.length(); i = i + 1 {
    let chg = mdm_is_changed_inline(nodes[i])
    let rlen = run_changed.length()
    if rlen > 0 && run_changed[rlen - 1] == chg {
      run_nodes[rlen - 1].push(nodes[i])
    } else {
      run_changed.push(chg)
      run_nodes.push([nodes[i]])
    }
  }

  let mut first_changed = -1
  let mut last_changed = -1
  for i = 0; i < run_changed.length(); i = i + 1 {
    if run_changed[i] {
      if first_changed < 0 {
        first_changed = i
      }
      last_changed = i
    }
  }

  let out : Array[Map[String, Json]] = []
  let mut elided_chars = 0

  for i = 0; i < run_changed.length(); i = i + 1 {
    let rnodes = run_nodes[i]
    if run_changed[i] {
      mdm_push_all(out, rnodes)
      continue
    }
    let run_len = mdm_inline_nodes_char_len(rnodes)
    if i < first_changed {
      let topic_len = mdm_topic_prefix_length(rnodes)
      let keep_topic = topic_len > 0 &&
        run_len - topic_len - opts.lead_context >= opts.min_saved_chars
      if keep_topic {
        let (topic_kept, topic_consumed) = mdm_take_inline_prefix(
          rnodes,
          topic_len,
          true,
        )
        let (tail_kept, tail_consumed) = mdm_take_inline_suffix(
          rnodes,
          opts.lead_context,
        )
        let saved = run_len - topic_consumed - tail_consumed
        if saved >= opts.min_saved_chars {
          mdm_push_all(out, topic_kept)
          out.push(mdm_make_elided_node(saved))
          mdm_push_all(out, tail_kept)
          elided_chars = elided_chars + saved
          continue
        }
      } else if run_len > opts.lead_context + opts.min_saved_chars {
        let (tail_kept, tail_consumed) = mdm_take_inline_suffix(
          rnodes,
          opts.lead_context,
        )
        let saved = run_len - tail_consumed
        if saved >= opts.min_saved_chars {
          out.push(mdm_make_elided_node(saved))
          mdm_push_all(out, tail_kept)
          elided_chars = elided_chars + saved
          continue
        }
      }
      mdm_push_all(out, rnodes)
    } else if i > last_changed {
      if run_len > opts.tail_context + opts.min_saved_chars {
        let (head_kept, head_consumed) = mdm_take_inline_prefix(
          rnodes,
          opts.tail_context,
          false,
        )
        let saved = run_len - head_consumed
        if saved >= opts.min_saved_chars {
          mdm_push_all(out, head_kept)
          out.push(mdm_make_elided_node(saved))
          elided_chars = elided_chars + saved
          continue
        }
      }
      mdm_push_all(out, rnodes)
    } else {
      if run_len > opts.bridge_side * 2 + opts.min_saved_chars {
        let (head_kept, head_consumed) = mdm_take_inline_prefix(
          rnodes,
          opts.bridge_side,
          false,
        )
        let (tail_kept, tail_consumed) = mdm_take_inline_suffix(
          rnodes,
          opts.bridge_side,
        )
        let saved = run_len - head_consumed - tail_consumed
        if saved >= opts.min_saved_chars {
          mdm_push_all(out, head_kept)
          out.push(mdm_make_elided_node(saved))
          mdm_push_all(out, tail_kept)
          elided_chars = elided_chars + saved
          continue
        }
      }
      mdm_push_all(out, rnodes)
    }
  }
  (out, elided_chars)
}

///|
fn mdm_walk_compact(
  node : Map[String, Json],
  opts : MdmCompactOptions,
) -> (Map[String, Json], Int) {
  let content = match json_get_array(node, "content") {
    Some(arr) if arr.length() > 0 => arr
    _ => return (node, 0)
  }
  let nt = mdm_node_type(node)
  if mdm_is_textblock_type(nt) {
    let inline_objs = mdm_extract_node_objs(content)
    let (compacted, elided) = mdm_compact_inline_content(inline_objs, opts)
    if elided > 0 {
      let json_arr = compacted.map(fn(m) { Json::object(m) })
      return (mdm_clone_with_content(node, json_arr), elided)
    }
    return (node, 0)
  }
  let mut total_elided = 0
  let next_content : Array[Json] = []
  let mut changed = false
  for i = 0; i < content.length(); i = i + 1 {
    match content[i] {
      Json::Object(child) => {
        let (next_child, child_elided) = mdm_walk_compact(child, opts)
        if child_elided > 0 {
          total_elided = total_elided + child_elided
          changed = true
          next_content.push(Json::object(next_child))
        } else {
          next_content.push(content[i])
        }
      }
      other => next_content.push(other)
    }
  }
  if changed {
    (mdm_clone_with_content(node, next_content), total_elided)
  } else {
    (node, 0)
  }
}

///|
#export_name("mdmCompactRichDiffDocJson")
pub fn mdm_compact_rich_diff_doc_json(
  doc_json : String,
  min_line_chars : Int,
  lead_context : Int,
  tail_context : Int,
  bridge_side : Int,
  min_saved_chars : Int,
) -> MbtCompactRichDiffResult {
  let root = match parse_json_safe(doc_json) {
    Some(Json::Object(m)) => m
    _ => return { docJson: doc_json, elidedChars: 0 }
  }
  let opts : MdmCompactOptions = {
    min_line_chars,
    lead_context,
    tail_context,
    bridge_side,
    min_saved_chars,
  }
  let (next_doc, total_elided) = mdm_walk_compact(root, opts)
  { docJson: Json::object(next_doc).stringify(), elidedChars: total_elided }
}

///|
fn mdm_first_preview_inline_nodes(
  node : Map[String, Json],
) -> Array[Map[String, Json]]? {
  let nt = mdm_node_type(node)
  let content = json_get_array(node, "content")
  if mdm_is_textblock_type(nt) {
    match content {
      Some(arr) if arr.length() > 0 => return Some(mdm_extract_node_objs(arr))
      _ => ()
    }
  }
  if nt == "code_block" {
    let raw_buf = StringBuilder()
    match content {
      Some(arr) =>
        for i = 0; i < arr.length(); i = i + 1 {
          match arr[i] {
            Json::Object(c) =>
              raw_buf.write_string(json_get_string(c, "text").unwrap_or(""))
            _ => ()
          }
        }
      None => ()
    }
    let lines = split_lines_lf(raw_buf.to_string())
    for i = 0; i < lines.length(); i = i + 1 {
      let trimmed = trim_ws(lines[i])
      if trimmed.length() > 0 {
        let mark : Map[String, Json] = Map([])
        mark.set("type", Json::string("code"))
        let tnode : Map[String, Json] = Map([])
        tnode.set("type", Json::string("text"))
        tnode.set("text", Json::string(trimmed))
        tnode.set("marks", Json::array([Json::object(mark)]))
        return Some([tnode])
      }
    }
    return None
  }
  if nt == "table" {
    let rows = match content {
      Some(arr) => mdm_extract_node_objs(arr)
      None => []
    }
    if rows.length() == 0 {
      return None
    }
    let mut target_row = rows[0]
    for r = 1; r < rows.length(); r = r + 1 {
      let cells = match json_get_array(rows[r], "content") {
        Some(arr) => mdm_extract_node_objs(arr)
        None => []
      }
      let mut row_changed = false
      for c = 0; c < cells.length(); c = c + 1 {
        let cell = cells[c]
        let has_attr_change = match json_get_object(cell, "attrs") {
          Some(attrs) =>
            match attrs.get("change") {
              Some(Json::String(s)) => s.length() > 0
              Some(Json::True) => true
              _ => false
            }
          None => false
        }
        if has_attr_change {
          row_changed = true
          break
        }
        match json_get_array(cell, "content") {
          Some(cc) => {
            let cobjs = mdm_extract_node_objs(cc)
            for k = 0; k < cobjs.length(); k = k + 1 {
              if mdm_is_changed_inline(cobjs[k]) {
                row_changed = true
                break
              }
            }
          }
          None => ()
        }
        if row_changed {
          break
        }
      }
      if row_changed {
        target_row = rows[r]
        break
      }
    }
    let cells = match json_get_array(target_row, "content") {
      Some(arr) if arr.length() > 0 => mdm_extract_node_objs(arr)
      _ => return None
    }
    let joined : Array[Map[String, Json]] = []
    for idx = 0; idx < cells.length(); idx = idx + 1 {
      let cell_content = match json_get_array(cells[idx], "content") {
        Some(arr) if arr.length() > 0 => mdm_extract_node_objs(arr)
        _ => continue
      }
      if joined.length() > 0 && idx > 0 {
        let sep : Map[String, Json] = Map([])
        sep.set("type", Json::string("text"))
        sep.set("text", Json::string(" · "))
        joined.push(sep)
      }
      mdm_push_all(joined, cell_content)
    }
    return if joined.length() > 0 { Some(joined) } else { None }
  }
  match content {
    Some(arr) => {
      let children = mdm_extract_node_objs(arr)
      for i = 0; i < children.length(); i = i + 1 {
        match mdm_first_preview_inline_nodes(children[i]) {
          Some(found) => return Some(found)
          None => ()
        }
      }
    }
    None => ()
  }
  None
}

///|
fn mdm_wrap_preview_paragraph(nodes : Array[Map[String, Json]]) -> String {
  let p : Map[String, Json] = Map([])
  p.set("type", Json::string("paragraph"))
  p.set("content", Json::array(nodes.map(fn(m) { Json::object(m) })))
  let doc : Map[String, Json] = Map([])
  doc.set("type", Json::string("doc"))
  doc.set("content", Json::array([Json::object(p)]))
  Json::object(doc).stringify()
}

///|
#export_name("mdmClipRichDiffPreviewDocJson")
pub fn mdm_clip_rich_diff_preview_doc_json(
  doc_json : String,
  lead_chars : Int,
) -> String {
  let root = match parse_json_safe(doc_json) {
    Some(Json::Object(m)) => m
    _ => return mdm_wrap_preview_paragraph([])
  }
  let raw = match mdm_first_preview_inline_nodes(root) {
    Some(nodes) if nodes.length() > 0 => nodes
    _ => return mdm_wrap_preview_paragraph([])
  }
  let mut first_change_idx = -1
  for i = 0; i < raw.length(); i = i + 1 {
    if mdm_is_changed_inline(raw[i]) {
      first_change_idx = i
      break
    }
  }
  if first_change_idx <= 0 {
    return mdm_wrap_preview_paragraph(raw)
  }
  let leading : Array[Map[String, Json]] = []
  for i = 0; i < first_change_idx; i = i + 1 {
    leading.push(raw[i])
  }
  if mdm_inline_nodes_char_len(leading) <= lead_chars {
    return mdm_wrap_preview_paragraph(raw)
  }
  let (tail_kept, _) = mdm_take_inline_suffix(leading, lead_chars)
  let out : Array[Map[String, Json]] = []
  let ell : Map[String, Json] = Map([])
  ell.set("type", Json::string("text"))
  ell.set("text", Json::string("…"))
  out.push(ell)
  mdm_push_all(out, tail_kept)
  for i = first_change_idx; i < raw.length(); i = i + 1 {
    out.push(raw[i])
  }
  mdm_wrap_preview_paragraph(out)
}

///|
#export_name("mdmShouldFoldRemovedRichDiff")
pub fn mdm_should_fold_removed_rich_diff(
  kind : String,
  plain_text : String,
) -> Bool {
  if kind != "removed" {
    return false
  }
  split_codepoints(plain_text).length() >= mdm_fold_removed_min_chars
}

///|
#export_name("mdmFormatFoldedTextPreview")
pub fn mdm_format_folded_text_preview(
  text : String,
  max_chars : Int,
) -> String {
  let buf = StringBuilder()
  let len = text.length()
  let mut in_ws = false
  for i = 0; i < len; i = i + 1 {
    let cu = text.code_unit_at(i).to_int()
    if is_js_ws_cu(cu) {
      if !in_ws {
        buf.write_char(' ')
        in_ws = true
      }
    } else {
      buf.write_string(text.unsafe_substring(start=i, end=i + 1))
      in_ws = false
    }
  }
  let clean = trim_ws(buf.to_string())
  let chars = split_codepoints(clean)
  if chars.length() <= max_chars {
    return clean
  }
  let limit = if max_chars < 0 { 0 } else { max_chars }
  trim_end_ws(join_strings(chars, 0, limit)) + "…"
}

///|
#export_name("mdmShouldAwaitRevisionSummary")
pub fn mdm_should_await_revision_summary(
  activity : String,
  has_doc : Bool,
  has_revision_result : Bool,
  summary_revision : Int,
  head_revision : Int,
  has_created_ms : Bool,
  created_ms : Double,
  now_ms : Double,
) -> Bool {
  if activity != "updated" || !has_doc {
    return false
  }
  if has_revision_result {
    return false
  }
  if summary_revision >= head_revision {
    return false
  }
  if !has_created_ms {
    return false
  }
  let age_ms = now_ms - created_ms
  age_ms >= -5000.0 && age_ms < mdm_summary_await_window_ms
}
