///|
fn is_literal_mdast_node(typ : String) -> Bool {
  match typ {
    "code"
    | "inlineCode"
    | "blockquote"
    | "link"
    | "linkReference"
    | "image"
    | "imageReference"
    | "definition"
    | "html"
    | "delete"
    | "footnoteDefinition"
    | "footnoteReference" => true
    _ => false
  }
}

///|
fn is_horizontal_space(c : Int) -> Bool {
  c == 0x20 || c == 0x09
}

///|
fn is_emphasis_delim(c : Int) -> Bool {
  c == 0x2A || c == 0x5F
}

///|
fn all_emphasis_delimiters(body : String, start : Int, end : Int) -> Bool {
  if end <= start {
    return false
  }
  for i = start; i < end; i = i + 1 {
    if !is_emphasis_delim(body.code_unit_at(i).to_int()) {
      return false
    }
  }
  true
}

///|
#export_name("canHaveMarkdownLiteralOrEmphasis")
pub fn can_have_markdown_literal_or_emphasis(body : String) -> Bool {
  let len = body.length()
  if len == 0 {
    return false
  }
  let c0 = body.code_unit_at(0).to_int()
  if is_js_ws(c0) || c0 == 0x3E || c0 == 0x23 {
    return true
  }
  for i = 0; i < len; i = i + 1 {
    let c = body.code_unit_at(i).to_int()
    if c == 0x0D ||
      c == 0x0A ||
      c == 0x60 ||
      c == 0x7E ||
      c == 0x3C ||
      c == 0x5B ||
      c == 0x2A ||
      c == 0x5F ||
      c == 0x2E {
      return true
    }
    if c == 0x3A && starts_with_at(body, i, "://") {
      return true
    }
  }
  false
}

///|
fn node_pos_offsets(m : Map[String, Json]) -> (Int, Int)? {
  match m.get("position") {
    Some(Object(pm)) =>
      match (pm.get("start"), pm.get("end")) {
        (Some(Object(sm)), Some(Object(em))) =>
          match (sm.get("offset"), em.get("offset")) {
            (Some(Number(s, ..)), Some(Number(e, ..))) =>
              Some((s.to_int(), e.to_int()))
            _ => None
          }
        _ => None
      }
    _ => None
  }
}

///|
fn plain_autolink_text(m : Map[String, Json]) -> String? {
  if get_opt_str(m, "type") != Some("link") {
    return None
  }
  let url = match get_opt_str(m, "url") {
    Some(u) => u
    None => return None
  }
  let text = match m.get("children") {
    Some(Array(ch)) =>
      if ch.length() == 1 {
        match ch[0] {
          Object(cm) =>
            if get_opt_str(cm, "type") == Some("text") {
              get_opt_str(cm, "value")
            } else {
              None
            }
          _ => None
        }
      } else {
        None
      }
    _ => None
  }
  let t = match text {
    Some(v) => if v.length() > 0 { v } else { return None }
    None => return None
  }
  let is_http = (starts_with_ci_at(t, 0, "http://") ||
    starts_with_ci_at(t, 0, "https://")) &&
    url == t
  let is_www = starts_with_at(t, 0, "www.") && url == "http://" + t
  let is_mailto = url == "mailto:" + t
  if is_http || is_www || is_mailto {
    Some(t)
  } else {
    None
  }
}

///|
fn autolink_source_ranges(
  body : String,
  source : Map[String, Json],
) -> Array[(Int, Int)]? {
  let (start, end) = match node_pos_offsets(source) {
    Some(v) => v
    None => return None
  }
  let children = match source.get("children") {
    Some(Array(arr)) => arr
    _ => return None
  }
  let parts : Array[(String, Bool)] = []
  for child in children {
    match child {
      Object(cm) =>
        if get_opt_str(cm, "type") == Some("text") {
          match get_opt_str(cm, "value") {
            Some(v) => parts.push((v, false))
            None => return None
          }
        } else {
          match plain_autolink_text(cm) {
            Some(v) => parts.push((v, true))
            None => return None
          }
        }
      _ => return None
    }
  }
  let ranges : Array[(Int, Int)] = []
  let mut offset = start
  for entry in parts {
    let (part, is_link) = entry
    let child_start = offset
    let plen = part.length()
    let mut i = 0
    while i < plen {
      let ch = part.code_unit_at(i)
      if ch == '\r' || ch == '\n' {
        if ch == '\r' && i + 1 < plen && part.code_unit_at(i + 1) == '\n' {
          i = i + 1
        }
        while offset < end && is_horizontal_space(body.code_unit_at(offset).to_int()) {
          offset = offset + 1
        }
        if offset >= end {
          return None
        }
        if body.code_unit_at(offset) == '\r' {
          offset = offset +
            (if offset + 1 < end && body.code_unit_at(offset + 1) == '\n' { 2 } else { 1 })
        } else if body.code_unit_at(offset) == '\n' {
          offset = offset + 1
        } else {
          return None
        }
        while offset < end && is_horizontal_space(body.code_unit_at(offset).to_int()) {
          offset = offset + 1
        }
      } else {
        if offset >= end || body.code_unit_at(offset) != ch {
          return None
        }
        offset = offset + 1
      }
      i = i + 1
    }
    if is_link {
      ranges.push((child_start, offset))
    }
  }
  while offset < end && is_horizontal_space(body.code_unit_at(offset).to_int()) {
    offset = offset + 1
  }
  if offset == end {
    Some(ranges)
  } else {
    None
  }
}

///|
fn merge_sorted_ranges(raw : Array[(Int, Int)]) -> Array[(Int, Int)] {
  // Insertion sort by start
  for i = 1; i < raw.length(); i = i + 1 {
    let key = raw[i]
    let mut j = i - 1
    while j >= 0 && raw[j].0 > key.0 {
      raw[j + 1] = raw[j]
      j = j - 1
    }
    raw[j + 1] = key
  }
  let merged : Array[(Int, Int)] = []
  for r in raw {
    if merged.length() > 0 {
      let last_idx = merged.length() - 1
      let prev = merged[last_idx]
      if r.0 <= prev.1 {
        let new_end = if r.1 > prev.1 { r.1 } else { prev.1 }
        merged[last_idx] = (prev.0, new_end)
        continue
      }
    }
    merged.push(r)
  }
  merged
}

///|
fn append_launch_ranges(ranges : Array[(Int, Int)], launch_json : String) -> Unit {
  match parse_json_opt(launch_json) {
    Some(Array(items)) =>
      for item in items {
        match item {
          Object(m) =>
            match (m.get("start"), m.get("end")) {
              (Some(Number(s, ..)), Some(Number(e, ..))) =>
                ranges.push((s.to_int(), e.to_int()))
              _ => ()
            }
          _ => ()
        }
      }
    _ => ()
  }
}

///|
fn serialize_context_json(
  ranges : Array[(Int, Int)],
  open_edges : Map[Int, Int],
  close_edges : Map[Int, Int],
) -> String {
  let r_arr : Array[Json] = []
  for r in ranges {
    let obj : Map[String, Json] = Map([])
    obj["start"] = Json::number(r.0.to_double())
    obj["end"] = Json::number(r.1.to_double())
    r_arr.push(Json::object(obj))
  }
  let o_arr : Array[Json] = []
  for k, v in open_edges {
    o_arr.push(Json::array([Json::number(k.to_double()), Json::number(v.to_double())]))
  }
  let c_arr : Array[Json] = []
  for k, v in close_edges {
    c_arr.push(Json::array([Json::number(k.to_double()), Json::number(v.to_double())]))
  }
  let out : Map[String, Json] = Map([])
  out["nonOperationalRanges"] = Json::array(r_arr)
  out["emphasisOpenEdges"] = Json::array(o_arr)
  out["emphasisCloseEdges"] = Json::array(c_arr)
  Json::object(out).stringify()
}

///|
#export_name("mergeLaunchRangesOnlyJson")
pub fn merge_launch_ranges_only_json(launch_ranges_json : String) -> String {
  let ranges : Array[(Int, Int)] = []
  append_launch_ranges(ranges, launch_ranges_json)
  let merged = merge_sorted_ranges(ranges)
  serialize_context_json(merged, Map([]), Map([]))
}

///|
#export_name("extractOperationalContextFromAstJson")
pub fn extract_operational_context_from_ast_json(
  body : String,
  ast_json : String,
  launch_ranges_json : String,
) -> String {
  let root = match parse_json_opt(ast_json) {
    Some(Object(m)) => m
    _ => return serialize_context_json([(0, body.length())], Map([]), Map([]))
  }
  let ranges : Array[(Int, Int)] = []
  let open_edges : Map[Int, Int] = Map([])
  let close_edges : Map[Int, Int] = Map([])
  let recovered_sources : Map[Int, Bool] = Map([])

  // Stack items: (node, source, source_id, is_direct_child_of_source)
  let pending : Array[(Map[String, Json], Map[String, Json], Int, Bool)] = [
    (root, root, 0, false),
  ]
  let mut next_source_id = 1

  while pending.length() > 0 {
    let (node, source, source_id, is_direct_child) = pending.pop().unwrap()
    let ntype = match get_opt_str(node, "type") {
      Some(t) => t
      None => ""
    }
    let pos_opt = node_pos_offsets(node)
    if is_literal_mdast_node(ntype) {
      match pos_opt {
        Some((s, e)) => ranges.push((s, e))
        None => {
          if ntype == "link" && is_direct_child {
            if recovered_sources.contains(source_id) {
              continue
            }
            match autolink_source_ranges(body, source) {
              Some(rec) => {
                recovered_sources[source_id] = true
                for r in rec {
                  ranges.push(r)
                }
                continue
              }
              None => ()
            }
          }
          return serialize_context_json([(0, body.length())], Map([]), Map([]))
        }
      }
    } else {
      match (pos_opt, node.get("children")) {
        (Some((s, e)), Some(Array(ch))) =>
          if (ntype == "strong" || ntype == "emphasis") && ch.length() > 0 {
            match ch[0] {
              Object(first_m) =>
                match node_pos_offsets(first_m) {
                  Some((inner_s, _)) =>
                    if inner_s > s && all_emphasis_delimiters(body, s, inner_s) {
                      open_edges[inner_s] = s
                    }
                  None => ()
                }
              _ => ()
            }
            match ch[ch.length() - 1] {
              Object(last_m) =>
                match node_pos_offsets(last_m) {
                  Some((_, inner_e)) =>
                    if inner_e < e && all_emphasis_delimiters(body, inner_e, e) {
                      close_edges[inner_e] = e
                    }
                  None => ()
                }
              _ => ()
            }
          }
        _ => ()
      }
      match node.get("children") {
        Some(Array(ch)) => {
          let (child_src, child_src_id, direct) = match pos_opt {
            Some(_) => {
              let sid = next_source_id
              next_source_id = next_source_id + 1
              (node, sid, true)
            }
            None => (source, source_id, false)
          }
          for idx = ch.length() - 1; idx >= 0; idx = idx - 1 {
            match ch[idx] {
              Object(cm) => pending.push((cm, child_src, child_src_id, direct))
              _ => ()
            }
          }
        }
        _ => ()
      }
    }
  }
  append_launch_ranges(ranges, launch_ranges_json)
  let merged = merge_sorted_ranges(ranges)
  serialize_context_json(merged, open_edges, close_edges)
}

///|
#export_name("isOperationalMentionStart")
pub fn is_operational_mention_start(
  start : Int,
  range_starts : FixedArray[Int],
  range_ends : FixedArray[Int],
) -> Bool {
  let mut low = 0
  let mut high = range_starts.length()
  while low < high {
    let mid = (low + high) / 2
    if range_starts[mid] <= start {
      low = mid + 1
    } else {
      high = mid
    }
  }
  low == 0 || start >= range_ends[low - 1]
}

///|
/// Resolves the peeled position for an AST open boundary before `start`.
/// Returns:
/// - `-1`: invalid emphasis boundary (reject)
/// - `0`: start of string (valid)
/// - `> 0`: caller checks `isMentionBaseOpenChar(codePointBefore(body, pos))`
#export_name("resolveAstOpenBoundaryPos")
pub fn resolve_ast_open_boundary_pos(
  body : String,
  start : Int,
  open_keys : FixedArray[Int],
  open_vals : FixedArray[Int],
) -> Int {
  if start <= 0 {
    return 0
  }
  if !is_emphasis_delim(body.code_unit_at(start - 1).to_int()) {
    return start
  }
  let mut pos = start
  while pos > 0 {
    let mut found = -1
    for i = 0; i < open_keys.length(); i = i + 1 {
      if open_keys[i] == pos {
        found = open_vals[i]
        break
      }
    }
    if found >= 0 {
      pos = found
    } else {
      break
    }
  }
  if pos == start {
    return -1
  }
  if pos > 0 && is_emphasis_delim(body.code_unit_at(pos - 1).to_int()) {
    return -1
  }
  pos
}

///|
/// Resolves the peeled position for an AST close boundary after `end`.
/// Returns:
/// - `-1`: invalid emphasis boundary (reject)
/// - `body.length()`: end of string (valid)
/// - `< body.length()`: caller checks `isMentionBaseCloseBoundary(body, pos)`
#export_name("resolveAstCloseBoundaryPos")
pub fn resolve_ast_close_boundary_pos(
  body : String,
  end : Int,
  close_keys : FixedArray[Int],
  close_vals : FixedArray[Int],
) -> Int {
  let len = body.length()
  if end >= len {
    return len
  }
  if !is_emphasis_delim(body.code_unit_at(end).to_int()) {
    return end
  }
  let mut pos = end
  while pos < len {
    let mut found = -1
    for i = 0; i < close_keys.length(); i = i + 1 {
      if close_keys[i] == pos {
        found = close_vals[i]
        break
      }
    }
    if found >= 0 {
      pos = found
    } else {
      break
    }
  }
  if pos == end {
    return -1
  }
  if pos < len && is_emphasis_delim(body.code_unit_at(pos).to_int()) {
    return -1
  }
  pos
}

///|
fn match_char_ref_len(raw : String, pos : Int) -> Int {
  let len = raw.length()
  if pos >= len || raw.code_unit_at(pos) != '&' {
    return 0
  }
  let mut i = pos + 1
  if i >= len {
    return 0
  }
  if raw.code_unit_at(i) == '#' {
    i = i + 1
    if i >= len {
      return 0
    }
    let c = raw.code_unit_at(i).to_int()
    if c == 0x78 || c == 0x58 {
      i = i + 1
      let dstart = i
      while i < len &&
            i - dstart < 6 &&
            (
              is_ascii_digit(raw.code_unit_at(i).to_int()) ||
              (raw.code_unit_at(i).to_int() >= 0x61 &&
              raw.code_unit_at(i).to_int() <= 0x66) ||
              (raw.code_unit_at(i).to_int() >= 0x41 &&
              raw.code_unit_at(i).to_int() <= 0x46)
            ) {
        i = i + 1
      }
      if i > dstart && i < len && raw.code_unit_at(i) == ';' {
        return i + 1 - pos
      }
      return 0
    } else {
      let dstart = i
      while i < len && i - dstart < 7 && is_ascii_digit(raw.code_unit_at(i).to_int()) {
        i = i + 1
      }
      if i > dstart && i < len && raw.code_unit_at(i) == ';' {
        return i + 1 - pos
      }
      return 0
    }
  } else {
    let nstart = i
    while i < len &&
          i - nstart < 31 &&
          is_ascii_alnum(raw.code_unit_at(i).to_int()) {
      i = i + 1
    }
    if i > nstart && i < len && raw.code_unit_at(i) == ';' {
      return i + 1 - pos
    }
    return 0
  }
}

///|
#export_name("literalMentionSourceOffsetsJson")
pub fn literal_mention_source_offsets_json(
  raw : String,
  rendered : String,
  decoded_refs_json : String,
) -> String? {
  let mut has_at = false
  for i = 0; i < rendered.length(); i = i + 1 {
    let c = rendered.code_unit_at(i).to_int()
    if c == 0x40 || c == 0xFF20 {
      has_at = true
      break
    }
  }
  if !has_at {
    return Some("[]")
  }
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
  let buf = StringBuilder()
  let pairs : Array[Json] = []
  let mut rendered_len = 0
  let rlen = raw.length()
  let mut index = 0
  while index < rlen {
    let c = raw.code_unit_at(index).to_int()
    let mut piece = slice_str(raw, index, index + 1)
    let mut step = 1
    if c == 0x5C && index + 1 < rlen && is_ascii_punct(raw.code_unit_at(index + 1).to_int()) {
      piece = slice_str(raw, index + 1, index + 2)
      step = 2
    } else if c == 0x26 {
      let mlen = match_char_ref_len(raw, index)
      if mlen > 0 {
        let token = slice_str(raw, index, index + mlen)
        piece = match ref_map.get(token) {
          Some(d) => d
          None => token
        }
        step = mlen
      }
    } else if c == 0x0D {
      piece = "\n"
      step = if index + 1 < rlen && raw.code_unit_at(index + 1) == '\n' { 2 } else { 1 }
    } else if c == 0x00 {
      piece = "\uFFFD"
    } else if c == 0x40 || c == 0xFF20 {
      pairs.push(
        Json::array([
          Json::number(rendered_len.to_double()),
          Json::number(index.to_double()),
        ]),
      )
    }
    buf.write_string(piece)
    rendered_len = rendered_len + piece.length()
    index = index + step
  }
  if buf.to_string() == rendered {
    Some(Json::array(pairs).stringify())
  } else {
    None
  }
}
