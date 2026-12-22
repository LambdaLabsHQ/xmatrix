///| Tail runtime logic for `packages/protocol/src/page-document.ts`:
/// - ProseMirror JSON -> mdast JSON serialization (`inlineChildren`, `trimmed`, `mdBlocks`, `mdBlock`)
/// - Changed block section extraction, heading slug numbering, source span mapping
/// - `carryPageDocKnown` copy-run planning & hunk change offset shifting

///|
pub(all) struct MbtChangedSectionPair {
  id : String
  has_old : Bool
  old_text : String
  has_section : Bool
  section_text : String
}

///|
pub(all) struct MbtPageDocBlock {
  id : String
  title : String
  depth : Int32
  pos : Int32
}

///|
pub(all) struct MbtSourceSpanArrays {
  sources : FixedArray[Int32]
  ends : FixedArray[Int32]
}

///|
priv struct PmMark {
  name : String
  href : String
  title : String?
}

///|
fn pm_mark_eq(a : PmMark, b : PmMark) -> Bool {
  if a.name != b.name {
    return false
  }
  if a.name == "link" {
    return a.href == b.href && a.title == b.title
  }
  true
}

///|
fn parse_pm_marks(node : Map[String, Json]) -> (Array[PmMark], Bool) {
  let out : Array[PmMark] = []
  let seen : Map[String, Bool] = Map([])
  let mut has_code = false
  match obj_arr(node, "marks") {
    Some(arr) =>
      for i = 0; i < arr.length(); i = i + 1 {
        match arr[i] {
          Object(m) => {
            let name = obj_str(m, "type").unwrap_or("")
            if name == "code" {
              has_code = true
              continue
            }
            if name.length() == 0 || seen.get(name) is Some(_) {
              continue
            }
            seen[name] = true
            let (href, title) = match obj_obj(m, "attrs") {
              Some(attrs) => (obj_str(attrs, "href").unwrap_or(""), obj_str(attrs, "title"))
              None => ("", None)
            }
            out.push({ name, href, title })
          }
          _ => ()
        }
      }
    None => ()
  }
  (out, has_code)
}

///|
fn mark_list_contains(marks : Array[PmMark], target : PmMark) -> Bool {
  for i = 0; i < marks.length(); i = i + 1 {
    if pm_mark_eq(marks[i], target) {
      return true
    }
  }
  false
}

///|
fn pm_text_content(node : Map[String, Json]) -> String {
  let buf = StringBuilder()
  match obj_arr(node, "content") {
    Some(children) =>
      for i = 0; i < children.length(); i = i + 1 {
        match children[i] {
          Object(ch) =>
            match obj_str(ch, "text") {
              Some(t) => buf.write_string(t)
              None => buf.write_string(pm_text_content(ch))
            }
          _ => ()
        }
      }
    None => ()
  }
  buf.to_string()
}

///|
fn trim_leading_ascii_spaces(s : String) -> String {
  let len = s.length()
  let mut i = 0
  while i < len {
    let c = s.code_unit_at(i).to_int()
    if c == 0x20 || c == 0x09 {
      i += 1
    } else {
      break
    }
  }
  if i == 0 { s } else { tail_slice(s, i, len) }
}

///|
fn trim_trailing_ascii_spaces(s : String) -> String {
  let mut end = s.length()
  while end > 0 {
    let c = s.code_unit_at(end - 1).to_int()
    if c == 0x20 || c == 0x09 {
      end -= 1
    } else {
      break
    }
  }
  if end == s.length() { s } else { tail_slice(s, 0, end) }
}

///|
fn pm_inline_children(node : Map[String, Json]) -> Array[Json] {
  let raw_children = obj_arr(node, "content").unwrap_or([])
  let parsed : Array[(Map[String, Json], Array[PmMark], Bool)] = []
  for i = 0; i < raw_children.length(); i = i + 1 {
    match raw_children[i] {
      Object(ch) => {
        let (marks, has_code) = parse_pm_marks(ch)
        parsed.push((ch, marks, has_code))
      }
      _ => ()
    }
  }

  let out : Array[Json] = []
  let stack_marks : Array[PmMark] = []
  let stack_children : Array[Array[Json]] = []
  let stack_nodes : Array[Map[String, Json]] = []

  fn append_node(item : Json) -> Unit {
    if stack_children.length() > 0 {
      stack_children[stack_children.length() - 1].push(item)
    } else {
      out.push(item)
    }
  }

  fn pop_stack_to(keep : Int) -> Unit {
    while stack_marks.length() > keep {
      let _ = stack_marks.pop()
      let chs = stack_children.pop().unwrap()
      let nd = stack_nodes.pop().unwrap()
      nd["children"] = j_arr(chs)
      append_node(j_obj(nd))
    }
  }

  for index = 0; index < parsed.length(); index = index + 1 {
    let (ch, marks, has_code) = parsed[index]
    let mut keep = 0
    while keep < stack_marks.length() && mark_list_contains(marks, stack_marks[keep]) {
      keep += 1
    }
    pop_stack_to(keep)

    let opening : Array[(PmMark, Int, Int)] = []
    for order = 0; order < marks.length(); order = order + 1 {
      let m = marks[order]
      let mut on_stack = false
      for s = 0; s < stack_marks.length(); s = s + 1 {
        if pm_mark_eq(stack_marks[s], m) {
          on_stack = true
          break
        }
      }
      if !on_stack {
        let mut run = 1
        while index + run < parsed.length() && mark_list_contains(parsed[index + run].1, m) {
          run += 1
        }
        opening.push((m, order, run))
      }
    }
    // Sort by run desc, then order asc.
    for i = 1; i < opening.length(); i = i + 1 {
      let cur = opening[i]
      let mut j = i
      while j > 0 {
        let prev = opening[j - 1]
        let prev_after = if prev.2 != cur.2 { prev.2 < cur.2 } else { prev.1 > cur.1 }
        if prev_after {
          opening[j] = prev
          j -= 1
        } else {
          break
        }
      }
      opening[j] = cur
    }
    for i = 0; i < opening.length(); i = i + 1 {
      let m = opening[i].0
      let wrapper : Map[String, Json] = Map([])
      if m.name == "link" {
        wrapper["type"] = j_str("link")
        wrapper["url"] = j_str(m.href)
        wrapper["title"] = match m.title {
          Some(t) => j_str(t)
          None => Json::null()
        }
      } else {
        let md_type = if m.name == "strong" {
          "strong"
        } else if m.name == "em" {
          "emphasis"
        } else {
          "delete"
        }
        wrapper["type"] = j_str(md_type)
      }
      stack_marks.push(m)
      stack_children.push([])
      stack_nodes.push(wrapper)
    }

    let ctype = obj_str(ch, "type").unwrap_or("")
    if ctype == "text" {
      let text = obj_str(ch, "text").unwrap_or("")
      let leaf : Map[String, Json] = Map([])
      leaf["type"] = j_str(if has_code { "inlineCode" } else { "text" })
      leaf["value"] = j_str(text)
      append_node(j_obj(leaf))
    } else if ctype == "hard_break" {
      let leaf : Map[String, Json] = Map([])
      leaf["type"] = j_str("break")
      append_node(j_obj(leaf))
    } else if ctype == "image" {
      let attrs = obj_obj(ch, "attrs").unwrap_or(Map([]))
      let leaf : Map[String, Json] = Map([])
      leaf["type"] = j_str("image")
      leaf["url"] = j_str(obj_str(attrs, "src").unwrap_or(""))
      leaf["alt"] = j_str(obj_str(attrs, "alt").unwrap_or(""))
      leaf["title"] = match obj_str(attrs, "title") {
        Some(t) => j_str(t)
        None => Json::null()
      }
      append_node(j_obj(leaf))
    } else if ctype == "markdown_inline" {
      let attrs = obj_obj(ch, "attrs").unwrap_or(Map([]))
      let leaf : Map[String, Json] = Map([])
      leaf["type"] = j_str("html")
      leaf["value"] = j_str(obj_str(attrs, "source").unwrap_or(""))
      append_node(j_obj(leaf))
    }
  }
  pop_stack_to(0)
  out
}

///| Trim trailing hard breaks and leading/trailing ASCII spaces on text nodes.
fn pm_trimmed_inlines(children : Array[Json]) -> Array[Json] {
  let arr : Array[Json] = []
  for i = 0; i < children.length(); i = i + 1 {
    arr.push(children[i])
  }
  while arr.length() > 0 {
    match arr[arr.length() - 1] {
      Object(m) =>
        if obj_str(m, "type") == Some("break") {
          let _ = arr.pop()
        } else {
          break
        }
      _ => break
    }
  }
  if arr.length() > 0 {
    match arr[0] {
      Object(m) =>
        if obj_str(m, "type") == Some("text") {
          let v = trim_leading_ascii_spaces(obj_str(m, "value").unwrap_or(""))
          let next : Map[String, Json] = Map([])
          next["type"] = j_str("text")
          next["value"] = j_str(v)
          arr[0] = j_obj(next)
        }
      _ => ()
    }
  }
  if arr.length() > 0 {
    let last_idx = arr.length() - 1
    match arr[last_idx] {
      Object(m) =>
        if obj_str(m, "type") == Some("text") {
          let v = trim_trailing_ascii_spaces(obj_str(m, "value").unwrap_or(""))
          let next : Map[String, Json] = Map([])
          next["type"] = j_str("text")
          next["value"] = j_str(v)
          arr[last_idx] = j_obj(next)
        }
      _ => ()
    }
  }
  let out : Array[Json] = []
  for i = 0; i < arr.length(); i = i + 1 {
    match arr[i] {
      Object(m) =>
        if obj_str(m, "type") == Some("text") && obj_str(m, "value").unwrap_or("").length() == 0 {
          continue
        } else {
          out.push(arr[i])
        }
      other => out.push(other)
    }
  }
  out
}

///|
fn pm_md_blocks(node : Map[String, Json]) -> Array[Json] {
  let out : Array[Json] = []
  match obj_arr(node, "content") {
    Some(children) =>
      for i = 0; i < children.length(); i = i + 1 {
        match children[i] {
          Object(ch) =>
            match pm_md_block(ch) {
              Some(b) => out.push(b)
              None => ()
            }
          _ => ()
        }
      }
    None => ()
  }
  out
}

///|
fn pm_md_block(node : Map[String, Json]) -> Json? {
  let ntype = obj_str(node, "type").unwrap_or("")
  let attrs = obj_obj(node, "attrs").unwrap_or(Map([]))
  match ntype {
    "paragraph" => {
      let m : Map[String, Json] = Map([])
      m["type"] = j_str("paragraph")
      m["children"] = j_arr(pm_trimmed_inlines(pm_inline_children(node)))
      Some(j_obj(m))
    }
    "heading" => {
      let m : Map[String, Json] = Map([])
      m["type"] = j_str("heading")
      m["depth"] = j_int(obj_num(attrs, "level").unwrap_or(1.0).to_int())
      m["children"] = j_arr(pm_trimmed_inlines(pm_inline_children(node)))
      Some(j_obj(m))
    }
    "horizontal_rule" => {
      let m : Map[String, Json] = Map([])
      m["type"] = j_str("thematicBreak")
      Some(j_obj(m))
    }
    "blockquote" => {
      let m : Map[String, Json] = Map([])
      m["type"] = j_str("blockquote")
      m["children"] = j_arr(pm_md_blocks(node))
      Some(j_obj(m))
    }
    "code_block" => {
      let raw_lang = obj_str(attrs, "language").unwrap_or("")
      let mut sp = -1
      for i = 0; i < raw_lang.length(); i = i + 1 {
        if raw_lang.code_unit_at(i).to_int() == 0x20 {
          sp = i
          break
        }
      }
      let lang = if sp < 0 { raw_lang } else { tail_slice(raw_lang, 0, sp) }
      let meta = if sp < 0 { "" } else { tail_slice(raw_lang, sp + 1, raw_lang.length()) }
      let m : Map[String, Json] = Map([])
      m["type"] = j_str("code")
      m["lang"] = if lang.length() > 0 { j_str(lang) } else { Json::null() }
      m["meta"] = if meta.length() > 0 { j_str(meta) } else { Json::null() }
      m["value"] = j_str(pm_text_content(node))
      Some(j_obj(m))
    }
    "markdown" => {
      let m : Map[String, Json] = Map([])
      m["type"] = j_str("html")
      m["value"] = j_str(pm_text_content(node))
      Some(j_obj(m))
    }
    "bullet_list" | "ordered_list" => {
      let tight = obj_bool(attrs, "tight").unwrap_or(true)
      let items : Array[Json] = []
      match obj_arr(node, "content") {
        Some(children) =>
          for i = 0; i < children.length(); i = i + 1 {
            match children[i] {
              Object(item) => {
                let iattrs = obj_obj(item, "attrs").unwrap_or(Map([]))
                let li : Map[String, Json] = Map([])
                li["type"] = j_str("listItem")
                li["spread"] = j_bool(!tight)
                li["checked"] = match obj_bool(iattrs, "checked") {
                  Some(b) => j_bool(b)
                  None => Json::null()
                }
                li["children"] = j_arr(pm_md_blocks(item))
                items.push(j_obj(li))
              }
              _ => ()
            }
          }
        None => ()
      }
      let m : Map[String, Json] = Map([])
      m["type"] = j_str("list")
      if ntype == "ordered_list" {
        m["ordered"] = j_bool(true)
        m["start"] = j_int(obj_num(attrs, "order").unwrap_or(1.0).to_int())
      } else {
        m["ordered"] = j_bool(false)
      }
      m["spread"] = j_bool(!tight)
      m["children"] = j_arr(items)
      Some(j_obj(m))
    }
    "table" => {
      let rows : Array[Json] = []
      let align : Array[Json] = []
      match obj_arr(node, "content") {
        Some(row_nodes) =>
          for r = 0; r < row_nodes.length(); r = r + 1 {
            match row_nodes[r] {
              Object(row) => {
                let cells : Array[Json] = []
                match obj_arr(row, "content") {
                  Some(cell_nodes) =>
                    for c = 0; c < cell_nodes.length(); c = c + 1 {
                      match cell_nodes[c] {
                        Object(cell) => {
                          if r == 0 {
                            let cattrs = obj_obj(cell, "attrs").unwrap_or(Map([]))
                            align.push(
                              match obj_str(cattrs, "align") {
                                Some(a) => j_str(a)
                                None => Json::null()
                              },
                            )
                          }
                          let tc : Map[String, Json] = Map([])
                          tc["type"] = j_str("tableCell")
                          tc["children"] = j_arr(pm_trimmed_inlines(pm_inline_children(cell)))
                          cells.push(j_obj(tc))
                        }
                        _ => ()
                      }
                    }
                  None => ()
                }
                let tr : Map[String, Json] = Map([])
                tr["type"] = j_str("tableRow")
                tr["children"] = j_arr(cells)
                rows.push(j_obj(tr))
              }
              _ => ()
            }
          }
        None => ()
      }
      let m : Map[String, Json] = Map([])
      m["type"] = j_str("table")
      m["align"] = j_arr(align)
      m["children"] = j_arr(rows)
      Some(j_obj(m))
    }
    _ => None
  }
}

///| Convert ProseMirror `doc` or single block JSON into mdast `root` JSON (or `""` if unsupported block).
pub fn page_doc_pm_to_mdast_json(pm_json : String) -> String {
  match parse_raw_json(pm_json) {
    Some(Object(node)) => {
      let ntype = obj_str(node, "type").unwrap_or("")
      let children : Array[Json] = if ntype == "doc" {
        pm_md_blocks(node)
      } else {
        match pm_md_block(node) {
          Some(b) => [b]
          None => return ""
        }
      }
      let root : Map[String, Json] = Map([])
      root["type"] = j_str("root")
      root["children"] = j_arr(children)
      j_obj(root).stringify()
    }
    _ => ""
  }
}

///| Compute changed/added/removed section pairs between two page markdown versions.
pub fn page_doc_changed_block_sections(
  before : String,
  after : String,
) -> FixedArray[MbtChangedSectionPair] {
  let a_blocks = @page_diff_cards.page_blocks_mbt(before)
  let b_blocks = @page_diff_cards.page_blocks_mbt(after)
  let a_map : Map[String, String] = Map([])
  let a_order : Array[String] = []
  for i = 0; i < a_blocks.length(); i = i + 1 {
    let b = a_blocks[i]
    if a_map.get(b.id) is None {
      a_order.push(b.id)
    }
    a_map[b.id] = tail_slice(before, b.start.to_int(), b.end.to_int())
  }
  let b_seen : Map[String, Bool] = Map([])
  let out : Array[MbtChangedSectionPair] = []
  for i = 0; i < b_blocks.length(); i = i + 1 {
    let b = b_blocks[i]
    let sec = tail_slice(after, b.start.to_int(), b.end.to_int())
    b_seen[b.id] = true
    match a_map.get(b.id) {
      Some(old) =>
        if old != sec {
          out.push({
            id: b.id,
            has_old: true,
            old_text: old,
            has_section: true,
            section_text: sec,
          })
        }
      None =>
        out.push({
          id: b.id,
          has_old: false,
          old_text: "",
          has_section: true,
          section_text: sec,
        })
    }
  }
  for i = 0; i < a_order.length(); i = i + 1 {
    let id = a_order[i]
    if b_seen.get(id) is None {
      out.push({
        id,
        has_old: false,
        old_text: "",
        has_section: false,
        section_text: "",
      })
    }
  }
  FixedArray::from_array(out)
}

///| Disambiguate duplicate heading slugs (`base`, `base-1`, ...) into `PageDocBlock[]`.
pub fn page_doc_number_headings(
  bases : FixedArray[String],
  titles : FixedArray[String],
  depths : FixedArray[Int32],
  positions : FixedArray[Int32],
) -> FixedArray[MbtPageDocBlock] {
  let seen : Map[String, Int] = Map([])
  FixedArray::makei(bases.length(), fn(i) {
    let base = bases[i]
    let count = seen.get(base).unwrap_or(0)
    seen[base] = count + 1
    let id = if count > 0 { base + "-" + count.to_string() } else { base }
    { id, title: titles[i], depth: depths[i], pos: positions[i] }
  })
}

///| Map inline node source spans through optional CRLF offset table into `sources`/`ends` arrays.
pub fn page_doc_map_source_spans(
  doc_size : Int32,
  inline_pos : FixedArray[Int32],
  inline_sizes : FixedArray[Int32],
  raw_spans : FixedArray[Int32],
  has_crlf : Bool,
  orig_offsets : FixedArray[Int32],
) -> MbtSourceSpanArrays {
  let n = doc_size.to_int() + 1
  let sources = FixedArray::make(n, -1)
  let ends = FixedArray::make(n, -1)
  let raw_len = raw_spans.length()
  let mut next = 0
  fn map_off(off : Int) -> Int {
    if !has_crlf {
      off
    } else if off >= 0 && off < orig_offsets.length() {
      orig_offsets[off].to_int()
    } else {
      -1
    }
  }
  for i = 0; i < inline_pos.length(); i = i + 1 {
    let pos = inline_pos[i].to_int()
    let sz = inline_sizes[i].to_int()
    let mut at = pos
    while at < pos + sz && next + 1 < raw_len {
      sources[at] = map_off(raw_spans[next].to_int())
      ends[at] = map_off(raw_spans[next + 1].to_int())
      next += 2
      at += 1
    }
  }
  { sources, ends }
}

///| Offset `PageDocChange[]` positions by `+delta`.
pub fn page_doc_offset_changes_json(changes_json : String, delta : Int32) -> String {
  let d = delta.to_double()
  let out : Array[Json] = []
  match parse_raw_json(changes_json) {
    Some(Array(arr)) =>
      for i = 0; i < arr.length(); i = i + 1 {
        match arr[i] {
          Object(m) => {
            let next : Map[String, Json] = Map([])
            for k, v in m {
              next[k] = v
            }
            if obj_str(m, "kind") == Some("added") {
              next["from"] = j_num(obj_num(m, "from").unwrap_or(0.0) + d)
              next["to"] = j_num(obj_num(m, "to").unwrap_or(0.0) + d)
            } else {
              next["at"] = j_num(obj_num(m, "at").unwrap_or(0.0) + d)
            }
            out.push(j_obj(next))
          }
          other => out.push(other)
        }
      }
    _ => ()
  }
  j_arr(out).stringify()
}

///| Plan unchanged-unit copy triples `[from, to, len, ...]` for `carryPageDocKnown`.
pub fn page_doc_plan_carry_unit_copies(
  old_unit_pos : FixedArray[Int32],
  old_unit_sizes : FixedArray[Int32],
  now_unit_pos : FixedArray[Int32],
  hunks_flat : FixedArray[Int32],
  prefix : Int32,
) -> FixedArray[Int32] {
  let out : Array[Int32] = []
  let p = prefix.to_int()
  let mut old_unit = 0
  let mut new_unit = 0
  fn keep_until(until : Int) -> Unit {
    while old_unit < until {
      out.push(old_unit_pos[old_unit])
      out.push(now_unit_pos[new_unit])
      out.push(old_unit_sizes[old_unit])
      old_unit += 1
      new_unit += 1
    }
  }
  keep_until(p)
  let mut i = 0
  while i + 3 < hunks_flat.length() {
    let r_start = hunks_flat[i].to_int()
    let r_len = hunks_flat[i + 1].to_int()
    let a_start = hunks_flat[i + 2].to_int()
    let a_len = hunks_flat[i + 3].to_int()
    keep_until(p + r_start)
    old_unit = p + r_start + r_len
    new_unit = p + a_start + a_len
    i += 4
  }
  keep_until(old_unit_pos.length())
  FixedArray::from_array(out)
}

///| Plan unchanged-token copy triples `[from, to, len, ...]` inside a changed hunk of `carryPageDocKnown`.
pub fn page_doc_plan_carry_token_copies(
  a_from : FixedArray[Int32],
  a_to : FixedArray[Int32],
  b_from : FixedArray[Int32],
  hunks_flat : FixedArray[Int32],
) -> FixedArray[Int32] {
  let out : Array[Int32] = []
  let mut old_tok = 0
  let mut new_tok = 0
  fn keep_until(until : Int) -> Unit {
    while old_tok < until {
      out.push(a_from[old_tok])
      out.push(b_from[new_tok])
      out.push(a_to[old_tok] - a_from[old_tok])
      old_tok += 1
      new_tok += 1
    }
  }
  let mut i = 0
  while i + 3 < hunks_flat.length() {
    let r_start = hunks_flat[i].to_int()
    let r_len = hunks_flat[i + 1].to_int()
    let a_start = hunks_flat[i + 2].to_int()
    let a_len = hunks_flat[i + 3].to_int()
    keep_until(r_start)
    old_tok = r_start + r_len
    new_tok = a_start + a_len
    i += 4
  }
  keep_until(a_from.length())
  FixedArray::from_array(out)
}

///| Check whether live empty paragraphs need preservation and return the preservation plan (empty if no-op).
pub fn page_doc_plan_preserve_empty_checked(
  before_empty : FixedArray[Bool],
  target_empty : FixedArray[Bool],
  before_keys : FixedArray[String],
  target_keys : FixedArray[String],
) -> FixedArray[Int32] {
  let mut before_has_content = false
  let mut before_has_empty = false
  for i = 0; i < before_empty.length(); i = i + 1 {
    if before_empty[i] {
      before_has_empty = true
    } else {
      before_has_content = true
    }
  }
  if !before_has_content || !before_has_empty {
    return []
  }
  let mut target_has_content = false
  for i = 0; i < target_empty.length(); i = i + 1 {
    if !target_empty[i] {
      target_has_content = true
      break
    }
  }
  if !target_has_content {
    return []
  }
  @page_presence_contracts.plan_preserve_live_empty_paragraphs(
    before_empty,
    target_empty,
    before_keys,
    target_keys,
  )
}
