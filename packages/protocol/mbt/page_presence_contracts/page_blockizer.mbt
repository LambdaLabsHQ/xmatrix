///|
fn trim_outer_newlines(s : String) -> String {
  let len = s.length()
  let mut start = 0
  while start < len && s.code_unit_at(start) == '\n' {
    start = start + 1
  }
  let mut end = len
  while end > start && s.code_unit_at(end - 1) == '\n' {
    end = end - 1
  }
  slice_str(s, start, end)
}

///|
fn enclosing_section_slug(
  sections : Array[(Int, String, Int)],
  offset : Int,
) -> String {
  let mut slug = ""
  for s in sections {
    if s.0 <= offset {
      slug = s.1
    } else {
      break
    }
  }
  slug
}

///|
#export_name("splitPageMarkdownToBlocksJson")
pub fn split_page_markdown_to_blocks_json(
  normalized : String,
  children_json : String,
  sections_json : String,
) -> String {
  if trim_js(normalized).length() == 0 {
    return "[]"
  }
  let sections : Array[(Int, String, Int)] = []
  let heading_by_offset : Map[Int, (String, Int)] = Map([])
  match parse_json_opt(sections_json) {
    Some(Array(items)) =>
      for item in items {
        match item {
          Object(m) => {
            let st = match m.get("start") {
              Some(Number(d, ..)) => d.to_int()
              _ => 0
            }
            let id = match get_opt_str(m, "id") {
              Some(v) => v
              None => ""
            }
            let depth = match m.get("depth") {
              Some(Number(d, ..)) => d.to_int()
              _ => 0
            }
            sections.push((st, id, depth))
            if depth > 0 {
              heading_by_offset[st] = (id, depth)
            }
          }
          _ => ()
        }
      }
    _ => ()
  }
  let blocks : Array[Json] = []
  let mut cursor = 0

  let push_raw_gap = fn(from : Int, to : Int) -> Unit {
    if to <= from {
      return
    }
    let raw = slice_str(normalized, from, to)
    let trimmed = trim_outer_newlines(raw)
    if trim_js(trimmed).length() == 0 {
      return
    }
    let mut lead = 0
    while lead < raw.length() && raw.code_unit_at(lead) == '\n' {
      lead = lead + 1
    }
    let start = from + lead
    let end = start + trimmed.length()
    let obj : Map[String, Json] = Map([])
    obj["index"] = Json::number(blocks.length().to_double())
    obj["nodeType"] = Json::string("raw")
    obj["body"] = Json::string(trimmed)
    obj["depth"] = Json::number(0.0)
    obj["headingSlug"] = Json::null()
    obj["sectionSlug"] = Json::string(enclosing_section_slug(sections, start))
    obj["nornKind"] = Json::null()
    obj["nornName"] = Json::null()
    obj["start"] = Json::number(start.to_double())
    obj["end"] = Json::number(end.to_double())
    blocks.push(Json::object(obj))
  }

  match parse_json_opt(children_json) {
    Some(Array(children)) =>
      for child in children {
        match child {
          Object(cm) => {
            let start = match cm.get("start") {
              Some(Number(d, ..)) => d.to_int()
              _ => -1
            }
            let end = match cm.get("end") {
              Some(Number(d, ..)) => d.to_int()
              _ => -1
            }
            if start < 0 || end < start {
              continue
            }
            if start > cursor {
              push_raw_gap(cursor, start)
            }
            let body = slice_str(normalized, start, end)
            let node_type = match get_opt_str(cm, "type") {
              Some(t) => t
              None => "unknown"
            }
            let matched_h = heading_by_offset.get(start)
            let depth = if node_type == "heading" {
              match matched_h {
                Some((_, d)) => d
                None =>
                  match cm.get("depth") {
                    Some(Number(d, ..)) => d.to_int()
                    _ => 1
                  }
              }
            } else {
              0
            }
            let heading_slug : String? = match matched_h {
              Some((id, _)) => Some(id)
              None => None
            }
            let section_slug = match heading_slug {
              Some(id) => id
              None => enclosing_section_slug(sections, start)
            }
            let norn_kind = get_opt_str(cm, "nornKind")
            let norn_name = get_opt_str(cm, "nornName")
            let obj : Map[String, Json] = Map([])
            obj["index"] = Json::number(blocks.length().to_double())
            obj["nodeType"] = Json::string(node_type)
            obj["body"] = Json::string(body)
            obj["depth"] = Json::number(depth.to_double())
            obj["headingSlug"] = match heading_slug {
              Some(id) => Json::string(id)
              None => Json::null()
            }
            obj["sectionSlug"] = Json::string(section_slug)
            obj["nornKind"] = match norn_kind {
              Some(k) => Json::string(k)
              None => Json::null()
            }
            obj["nornName"] = match norn_name {
              Some(n) => Json::string(n)
              None => Json::null()
            }
            obj["start"] = Json::number(start.to_double())
            obj["end"] = Json::number(end.to_double())
            blocks.push(Json::object(obj))
            if end > cursor {
              cursor = end
            }
          }
          _ => ()
        }
      }
    _ => ()
  }
  if cursor < normalized.length() {
    push_raw_gap(cursor, normalized.length())
  }
  Json::array(blocks).stringify()
}

///|
#export_name("normalizePageMarkdownLf")
pub fn normalize_page_markdown_lf(markdown : String) -> String {
  normalize_lf(markdown)
}

///|
#export_name("listPageNornRunNamesFromBlocksJson")
pub fn list_page_norn_run_names_from_blocks_json(
  blocks_json : String,
) -> FixedArray[String] {
  let out : Array[String] = []
  let seen : Map[String, Bool] = Map([])
  match parse_json_opt(blocks_json) {
    Some(Array(items)) =>
      for item in items {
        match item {
          Object(m) =>
            if get_opt_str(m, "nornKind") == Some("run") {
              match get_opt_str(m, "nornName") {
                Some(nm) =>
                  if nm.length() > 0 && !seen.contains(nm) {
                    seen[nm] = true
                    out.push(nm)
                  }
                None => ()
              }
            }
          _ => ()
        }
      }
    _ => ()
  }
  FixedArray::from_array(out)
}

///|
#export_name("pageProseLengthInRangeFromBlocksJson")
pub fn page_prose_length_in_range_from_blocks_json(
  blocks_json : String,
  norm_len : Int,
  start : Int,
  end : Int,
) -> Int {
  let lo = if start > 0 { start } else { 0 }
  let hi = if end < norm_len { end } else { norm_len }
  if hi <= lo {
    return 0
  }
  let mut total = 0
  match parse_json_opt(blocks_json) {
    Some(Array(items)) =>
      for item in items {
        match item {
          Object(m) => {
            if get_opt_str(m, "nornKind") is Some(_) {
              continue
            }
            let bs = match m.get("start") {
              Some(Number(d, ..)) => d.to_int()
              _ => 0
            }
            let be = match m.get("end") {
              Some(Number(d, ..)) => d.to_int()
              _ => 0
            }
            let from = if bs > lo { bs } else { lo }
            let to = if be < hi { be } else { hi }
            if to > from {
              total = total + (to - from)
            }
          }
          _ => ()
        }
      }
    _ => ()
  }
  total
}

///|
#export_name("measurePageWriteBudgetFromSizesJson")
pub fn measure_page_write_budget_from_sizes_json(
  before_page_chars : Int,
  after_page_chars : Int,
  before_sections_json : String,
  after_sections_json : String,
) -> String {
  let section_hard = 15000
  let section_soft = 8000
  let page_hard = 32000
  let page_soft = 20000
  let page_sig_growth = 1000

  let before_map : Map[String, Int] = Map([])
  match parse_json_opt(before_sections_json) {
    Some(Array(items)) =>
      for item in items {
        match item {
          Object(m) =>
            match (get_opt_str(m, "id"), m.get("chars")) {
              (Some(id), Some(Number(d, ..))) => before_map[id] = d.to_int()
              _ => ()
            }
          _ => ()
        }
      }
    _ => ()
  }

  let mut section_hard_growth = false
  let mut has_hard_section = false
  let mut hard_id = ""
  let mut hard_title = ""
  let mut hard_before = 0
  let mut hard_after = 0
  let soft_sections : Array[Json] = []
  let mut any_soft_over = false

  match parse_json_opt(after_sections_json) {
    Some(Array(items)) =>
      for item in items {
        match item {
          Object(m) => {
            let id = match get_opt_str(m, "id") {
              Some(v) => v
              None => ""
            }
            let title = match get_opt_str(m, "title") {
              Some(v) => v
              None => ""
            }
            let chars = match m.get("chars") {
              Some(Number(d, ..)) => d.to_int()
              _ => 0
            }
            let prior = match before_map.get(id) {
              Some(v) => v
              None => 0
            }
            let grew = chars > prior
            if grew && chars > section_hard {
              section_hard_growth = true
              if !has_hard_section || chars > hard_after {
                has_hard_section = true
                hard_id = id
                hard_title = title
                hard_before = prior
                hard_after = chars
              }
            }
            if grew && chars > section_soft {
              any_soft_over = true
              let so : Map[String, Json] = Map([])
              so["id"] = Json::string(id)
              so["title"] = Json::string(title)
              so["chars"] = Json::number(chars.to_double())
              soft_sections.push(Json::object(so))
            }
          }
          _ => ()
        }
      }
    _ => ()
  }

  let page_net_grew = after_page_chars > before_page_chars
  let page_delta = after_page_chars - before_page_chars
  let page_after_over_hard = after_page_chars > page_hard
  let page_growth_significant = page_delta >= page_sig_growth || any_soft_over
  let soft_warn = (page_net_grew && after_page_chars > page_soft) ||
    soft_sections.length() > 0

  let out : Map[String, Json] = Map([])
  out["beforePageChars"] = Json::number(before_page_chars.to_double())
  out["afterPageChars"] = Json::number(after_page_chars.to_double())
  out["pageNetGrew"] = Json::boolean(page_net_grew)
  out["pageAfterOverHard"] = Json::boolean(page_after_over_hard)
  out["pageGrowthSignificant"] = Json::boolean(page_growth_significant)
  out["sectionHardGrowth"] = Json::boolean(section_hard_growth)
  out["softWarn"] = Json::boolean(soft_warn)
  if has_hard_section {
    let hs : Map[String, Json] = Map([])
    hs["id"] = Json::string(hard_id)
    hs["title"] = Json::string(hard_title)
    hs["before"] = Json::number(hard_before.to_double())
    hs["after"] = Json::number(hard_after.to_double())
    out["hardSection"] = Json::object(hs)
  }
  out["softSections"] = Json::array(soft_sections)
  Json::object(out).stringify()
}
