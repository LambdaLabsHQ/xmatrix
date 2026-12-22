///| Pure `pageSchema` JSON AST -> `SelectionHastNode` bridge (HAST JSON emitter).

///|
pub(all) struct MbtAttachmentPlace {
  kind : String
  hashValue : String
  numValue : Int
}

///|
pub(all) struct MbtPageJsonToHastResult {
  hastJson : String
  picturedNumbers : FixedArray[Int]
  picturedHashes : FixedArray[String]
  nornRunCount : Int
}

///|
let pdh_streaming_pending_link_href : String = "xmatrix-streaming-link:pending"

///|
let pdh_diff_elided_tag : String = "xmatrix-diff-elided"

///|
/// Matches `/^attachment:([1-9][0-9]*)$/u` and returns the parsed positive integer, or `-1`.
fn pdh_parse_attachment_place_num(src : String) -> Int {
  if !str_starts_with_at(src, "attachment:", 0) {
    return -1
  }
  let len = src.length()
  if len <= 11 {
    return -1
  }
  let first = src.code_unit_at(11).to_int()
  if first < 49 || first > 57 {
    return -1
  }
  let mut n = first - 48
  for i = 12; i < len; i = i + 1 {
    let cu = src.code_unit_at(i).to_int()
    if !is_ascii_digit_cu(cu) {
      return -1
    }
    n = n * 10 + (cu - 48)
  }
  n
}

///|
/// Matches `/^xmatrix:connector\/[a-z0-9][a-z0-9_-]{0,63}$/iu`
fn pdh_is_connector_embed_url(url : String) -> Bool {
  if !str_starts_with_ci(url, "xmatrix:connector/") {
    return false
  }
  let rest_len = url.length() - 18
  if rest_len < 1 || rest_len > 64 {
    return false
  }
  if !is_ascii_alnum_cu(url.code_unit_at(18).to_int()) {
    return false
  }
  for i = 19; i < url.length(); i = i + 1 {
    let cu = url.code_unit_at(i).to_int()
    if !is_ascii_alnum_cu(cu) && cu != 95 && cu != 45 {
      return false
    }
  }
  true
}

///|
fn pdh_is_safe_url_scheme(scheme : String) -> Bool {
  let lower = to_ascii_lower(scheme)
  lower == "http" ||
  lower == "https" ||
  lower == "irc" ||
  lower == "ircs" ||
  lower == "mailto" ||
  lower == "xmpp"
}

///|
#export_name("pdhAttachmentPlaceFromSrc")
pub fn pdh_attachment_place_from_src(
  src : String,
  media_hash : String?,
) -> MbtAttachmentPlace {
  match media_hash {
    Some(h) if h.length() > 0 =>
      return { kind: "hash", hashValue: src, numValue: 0 }
    _ => ()
  }
  let num = pdh_parse_attachment_place_num(src)
  if num > 0 {
    { kind: "number", hashValue: "", numValue: num }
  } else {
    { kind: "none", hashValue: "", numValue: 0 }
  }
}

///|
#export_name("pdhMessageUrlTransform")
pub fn pdh_message_url_transform(
  url : String,
  is_media_hash : Bool,
  is_valid_github_ref : Bool,
) -> String {
  if pdh_parse_attachment_place_num(url) > 0 || is_media_hash {
    return url
  }
  if is_valid_github_ref {
    return url
  }
  if pdh_is_connector_embed_url(url) {
    return url
  }
  let colon = str_index_of(url, ":", 0)
  if colon < 0 {
    return url
  }
  let slash = str_index_of(url, "/", 0)
  let question = str_index_of(url, "?", 0)
  let hash = str_index_of(url, "#", 0)
  if (slash >= 0 && slash < colon) ||
    (question >= 0 && question < colon) ||
    (hash >= 0 && hash < colon) {
    return url
  }
  if pdh_is_safe_url_scheme(url.unsafe_substring(start=0, end=colon)) {
    url
  } else {
    ""
  }
}

///|
fn pdh_parse_string_map(json_str : String) -> Map[String, String] {
  let out : Map[String, String] = Map([])
  match parse_json_safe(json_str) {
    Some(Json::Object(m)) =>
      m.each(fn(k, v) {
        match v {
          Json::String(s) => out.set(k, s)
          _ => ()
        }
      })
    _ => ()
  }
  out
}

///|
fn pdh_parse_string_set(json_str : String) -> Map[String, Bool] {
  let out : Map[String, Bool] = Map([])
  match parse_json_safe(json_str) {
    Some(Json::Array(arr)) =>
      for i = 0; i < arr.length(); i = i + 1 {
        match arr[i] {
          Json::String(s) => out.set(s, true)
          _ => ()
        }
      }
    _ => ()
  }
  out
}

///|
fn pdh_is_attachment_picture_row_obj(
  node : Map[String, Json],
  media_hashes : Map[String, String],
) -> Bool {
  if json_get_string(node, "type").unwrap_or("") != "paragraph" {
    return false
  }
  let content = match json_get_array(node, "content") {
    Some(arr) if arr.length() > 0 => arr
    _ => return false
  }
  let mut pictures = 0
  for i = 0; i < content.length(); i = i + 1 {
    let child = match content[i] {
      Json::Object(m) => m
      _ => return false
    }
    let ctype = json_get_string(child, "type").unwrap_or("")
    if ctype == "image" {
      let src = match json_get_object(child, "attrs") {
        Some(attrs) => json_get_string(attrs, "src")
        None => None
      }
      match src {
        Some(s) => {
          let mh = media_hashes.get(s)
          let place = pdh_attachment_place_from_src(s, mh)
          if place.kind != "none" {
            pictures = pictures + 1
            continue
          }
          return false
        }
        None => return false
      }
    } else if ctype == "hard_break" {
      continue
    } else if ctype == "text" {
      let txt = json_get_string(child, "text").unwrap_or("")
      if trim_ws(txt).length() == 0 {
        continue
      }
      return false
    } else {
      return false
    }
  }
  pictures > 0
}

///|
#export_name("pdhIsAttachmentPictureRowJson")
pub fn pdh_is_attachment_picture_row_json(
  node_json : String,
  media_hashes_json : String,
) -> Bool {
  let node = match parse_json_safe(node_json) {
    Some(Json::Object(m)) => m
    _ => return false
  }
  let media_hashes = pdh_parse_string_map(media_hashes_json)
  pdh_is_attachment_picture_row_obj(node, media_hashes)
}

///|
priv struct PdhContext {
  allow_pending_streaming_link : Bool
  media_hashes : Map[String, String]
  valid_github_urls : Map[String, Bool]
  lone_ref_urls : Map[String, Bool]
  norn_run_infos : Map[String, Bool]
  pictured_numbers : Array[Int]
  pictured_hashes : Array[String]
  mut norn_run_count : Int
}

///|
fn pdh_to_position_json(node : Map[String, Json]) -> Json? {
  match json_get_object(node, "sourceSpan") {
    Some(span) =>
      match (json_get_number(span, "start"), json_get_number(span, "end")) {
        (Some(st), Some(en)) => {
          let s_obj : Map[String, Json] = Map([])
          s_obj.set("offset", Json::number(st))
          let e_obj : Map[String, Json] = Map([])
          e_obj.set("offset", Json::number(en))
          let pos : Map[String, Json] = Map([])
          pos.set("start", Json::object(s_obj))
          pos.set("end", Json::object(e_obj))
          Some(Json::object(pos))
        }
        _ => None
      }
    None => None
  }
}

///|
fn pdh_marks_equal(a : Map[String, Json], b : Map[String, Json]) -> Bool {
  let ta = json_get_string(a, "type").unwrap_or("")
  let tb = json_get_string(b, "type").unwrap_or("")
  if ta != tb {
    return false
  }
  if ta == "link" {
    let aa = json_get_object(a, "attrs")
    let ba = json_get_object(b, "attrs")
    let ah = match aa {
      Some(m) => m.get("href")
      None => None
    }
    let bh = match ba {
      Some(m) => m.get("href")
      None => None
    }
    let at = match aa {
      Some(m) => m.get("title")
      None => None
    }
    let bt = match ba {
      Some(m) => m.get("title")
      None => None
    }
    return ah == bh && at == bt
  }
  true
}

///|
fn pdh_make_element(
  tag : String,
  props : Map[String, Json],
  children : Array[Json],
  pos : Json?,
) -> Map[String, Json] {
  let el : Map[String, Json] = Map([])
  el.set("type", Json::string("element"))
  el.set("tagName", Json::string(tag))
  match pos {
    Some(p) => el.set("position", p)
    None => ()
  }
  el.set("properties", Json::object(props))
  el.set("children", Json::array(children))
  el
}

///|
fn pdh_make_text(value : String, pos : Json?) -> Json {
  let obj : Map[String, Json] = Map([])
  obj.set("type", Json::string("text"))
  obj.set("value", Json::string(value))
  match pos {
    Some(p) => obj.set("position", p)
    None => ()
  }
  Json::object(obj)
}

///|
fn pdh_mark_to_element(
  mark : Map[String, Json],
  ctx : PdhContext,
) -> (Map[String, Json], Array[Json]) {
  let mtype = json_get_string(mark, "type").unwrap_or("")
  let children : Array[Json] = []
  let props : Map[String, Json] = Map([])
  match mtype {
    "inserted" => (pdh_make_element("ins", props, children, None), children)
    "deleted" => (pdh_make_element("del", props, children, None), children)
    "link" => {
      let attrs = json_get_object(mark, "attrs")
      let raw_href = match attrs {
        Some(a) => json_get_string(a, "href").unwrap_or("")
        None => ""
      }
      if ctx.allow_pending_streaming_link &&
        raw_href == pdh_streaming_pending_link_href {
        props.set("dataStreamingLink", Json::string("pending"))
        return (pdh_make_element("a", props, children, None), children)
      }
      let href = if ctx.lone_ref_urls.get(raw_href) == Some(true) {
        raw_href
      } else {
        pdh_message_url_transform(
          raw_href,
          ctx.media_hashes.get(raw_href) is Some(_),
          ctx.valid_github_urls.get(raw_href) == Some(true),
        )
      }
      if href.length() > 0 {
        props.set("href", Json::string(href))
      }
      match attrs {
        Some(a) =>
          match json_get_string(a, "title") {
            Some(t) if t.length() > 0 => props.set("title", Json::string(t))
            _ => ()
          }
        None => ()
      }
      (pdh_make_element("a", props, children, None), children)
    }
    "strong" => (pdh_make_element("strong", props, children, None), children)
    "em" => (pdh_make_element("em", props, children, None), children)
    "strike" => (pdh_make_element("s", props, children, None), children)
    _ => (pdh_make_element("code", props, children, None), children)
  }
}

///|
fn pdh_add_change_prop(
  node : Map[String, Json],
  props : Map[String, Json],
) -> Unit {
  match json_get_object(node, "attrs") {
    Some(attrs) =>
      match json_get_string(attrs, "change") {
        Some(chg) if chg.length() > 0 =>
          props.set("dataChange", Json::string(chg))
        _ => ()
      }
    None => ()
  }
}

///|
fn pdh_extract_language_token(raw_info : String) -> String {
  let trimmed = trim_ws(raw_info)
  let mut end = 0
  while end < trimmed.length() {
    let cu = trimmed.code_unit_at(end).to_int()
    if is_ascii_alnum_cu(cu) || cu == 95 || cu == 43 || cu == 45 {
      end = end + 1
    } else {
      break
    }
  }
  trimmed.unsafe_substring(start=0, end~)
}

///|
fn pdh_convert_inline_nodes(
  nodes_opt : Array[Json]?,
  ctx : PdhContext,
  in_blockquote : Bool,
) -> Array[Json] {
  let nodes = match nodes_opt {
    Some(arr) if arr.length() > 0 => arr
    _ => return []
  }
  let out : Array[Json] = []
  let stack_marks : Array[Map[String, Json]] = []
  let stack_children : Array[Array[Json]] = []
  let append = fn(child : Json) {
    let slen = stack_children.length()
    if slen > 0 {
      stack_children[slen - 1].push(child)
    } else {
      out.push(child)
    }
  }

  for i = 0; i < nodes.length(); i = i + 1 {
    let node = match nodes[i] {
      Json::Object(m) => m
      _ => continue
    }
    let mut has_code_mark = false
    let outer_marks : Array[Map[String, Json]] = []
    match json_get_array(node, "marks") {
      Some(marr) =>
        for m = 0; m < marr.length(); m = m + 1 {
          match marr[m] {
            Json::Object(mk) =>
              if json_get_string(mk, "type").unwrap_or("") == "code" {
                has_code_mark = true
              } else {
                outer_marks.push(mk)
              }
            _ => ()
          }
        }
      None => ()
    }

    let mut keep = 0
    while keep < stack_marks.length() &&
      keep < outer_marks.length() &&
      pdh_marks_equal(stack_marks[keep], outer_marks[keep]) {
      keep = keep + 1
    }
    while stack_marks.length() > keep {
      ignore(stack_marks.pop())
      ignore(stack_children.pop())
    }
    while stack_marks.length() < outer_marks.length() {
      let mark = outer_marks[stack_marks.length()]
      let (el, el_children) = pdh_mark_to_element(mark, ctx)
      append(Json::object(el))
      stack_marks.push(mark)
      stack_children.push(el_children)
    }

    let pos = pdh_to_position_json(node)
    let ntype = json_get_string(node, "type").unwrap_or("")
    if ntype == "diff_elided" {
      let chars = match json_get_object(node, "attrs") {
        Some(a) =>
          match json_get_number(a, "chars") {
            Some(n) => n.to_int().to_string()
            None => "0"
          }
        None => "0"
      }
      let props : Map[String, Json] = Map([])
      props.set("dataElidedChars", Json::string(chars))
      append(Json::object(pdh_make_element(pdh_diff_elided_tag, props, [], None)))
      continue
    }
    if ntype == "text" {
      let value = json_get_string(node, "text").unwrap_or("")
      if has_code_mark {
        let code_children : Array[Json] = if value.length() > 0 {
          [pdh_make_text(value, None)]
        } else {
          []
        }
        append(Json::object(pdh_make_element("code", Map([]), code_children, pos)))
      } else if value.length() > 0 {
        append(pdh_make_text(value, pos))
      }
      continue
    }
    if ntype == "image" {
      let attrs = json_get_object(node, "attrs")
      let raw_src = match attrs {
        Some(a) => json_get_string(a, "src").unwrap_or("")
        None => ""
      }
      let transformed = pdh_message_url_transform(
        raw_src,
        ctx.media_hashes.get(raw_src) is Some(_),
        ctx.valid_github_urls.get(raw_src) == Some(true),
      )
      let place = pdh_attachment_place_from_src(
        transformed,
        ctx.media_hashes.get(transformed),
      )
      let alt = match attrs {
        Some(a) => json_get_string(a, "alt").unwrap_or("")
        None => ""
      }
      if in_blockquote && place.kind != "none" {
        append(pdh_make_text("![" + alt + "](" + raw_src + ")", pos))
        continue
      }
      if place.kind == "number" {
        ctx.pictured_numbers.push(place.numValue)
      } else if place.kind == "hash" {
        match ctx.media_hashes.get(place.hashValue) {
          Some(h) => ctx.pictured_hashes.push(h)
          None => ()
        }
      }
      let props : Map[String, Json] = Map([])
      props.set("src", Json::string(transformed))
      props.set("alt", Json::string(alt))
      match attrs {
        Some(a) =>
          match json_get_string(a, "title") {
            Some(t) if t.length() > 0 => props.set("title", Json::string(t))
            _ => ()
          }
        None => ()
      }
      append(Json::object(pdh_make_element("img", props, [], pos)))
      continue
    }
    if ntype == "hard_break" {
      append(Json::object(pdh_make_element("br", Map([]), [], pos)))
      continue
    }
    if ntype == "markdown_inline" {
      let source = match json_get_object(node, "attrs") {
        Some(a) => json_get_string(a, "source").unwrap_or("")
        None => ""
      }
      let props : Map[String, Json] = Map([])
      props.set("dataMarkdown", Json::string(""))
      let children : Array[Json] = if source.length() > 0 {
        [pdh_make_text(source, None)]
      } else {
        []
      }
      append(Json::object(pdh_make_element("code", props, children, pos)))
    }
  }
  out
}

///|
fn pdh_collect_child_text(node : Map[String, Json]) -> String {
  let buf = StringBuilder()
  match json_get_array(node, "content") {
    Some(arr) =>
      for i = 0; i < arr.length(); i = i + 1 {
        match arr[i] {
          Json::Object(c) =>
            buf.write_string(json_get_string(c, "text").unwrap_or(""))
          _ => ()
        }
      }
    None => ()
  }
  buf.to_string()
}

///|
fn pdh_convert_block_node(
  node : Map[String, Json],
  ctx : PdhContext,
  is_top_level : Bool,
  in_blockquote : Bool,
) -> Json? {
  let pos = pdh_to_position_json(node)
  let props : Map[String, Json] = Map([])
  pdh_add_change_prop(node, props)
  let ntype = json_get_string(node, "type").unwrap_or("")
  let content = json_get_array(node, "content")
  match ntype {
    "paragraph" => {
      if !in_blockquote &&
        pdh_is_attachment_picture_row_obj(node, ctx.media_hashes) {
        props.set("dataPictureRow", Json::string("true"))
      }
      let children = pdh_convert_inline_nodes(content, ctx, in_blockquote)
      Some(Json::object(pdh_make_element("p", props, children, pos)))
    }
    "heading" => {
      let raw_level = match json_get_object(node, "attrs") {
        Some(a) =>
          match json_get_number(a, "level") {
            Some(n) => n.to_int()
            None => 1
          }
        None => 1
      }
      let level = if raw_level >= 1 && raw_level <= 6 { raw_level } else { 1 }
      let children = pdh_convert_inline_nodes(content, ctx, in_blockquote)
      Some(
        Json::object(
          pdh_make_element("h" + level.to_string(), props, children, pos),
        ),
      )
    }
    "horizontal_rule" =>
      Some(Json::object(pdh_make_element("hr", props, [], pos)))
    "blockquote" => {
      let children = pdh_convert_block_nodes(content, ctx, false, true)
      Some(Json::object(pdh_make_element("blockquote", props, children, pos)))
    }
    "code_block" => {
      let raw_info = match json_get_object(node, "attrs") {
        Some(a) => trim_ws(json_get_string(a, "language").unwrap_or(""))
        None => ""
      }
      let language = pdh_extract_language_token(raw_info)
      let code_text = pdh_collect_child_text(node)
      if language.length() > 0 {
        props.set("dataLanguage", Json::string(language))
      }
      if is_top_level && ctx.norn_run_infos.get(raw_info) == Some(true) {
        let idx = ctx.norn_run_count
        ctx.norn_run_count = idx + 1
        props.set("dataNornRunIndex", Json::string(idx.to_string()))
      }
      let code_children : Array[Json] = if code_text.length() > 0 {
        [pdh_make_text(code_text, None)]
      } else {
        []
      }
      let code_el = Json::object(pdh_make_element("code", Map([]), code_children, None))
      Some(Json::object(pdh_make_element("pre", props, [code_el], pos)))
    }
    "bullet_list" | "table_row" => {
      let tag = if ntype == "bullet_list" { "ul" } else { "tr" }
      let children = pdh_convert_block_nodes(content, ctx, false, in_blockquote)
      Some(Json::object(pdh_make_element(tag, props, children, pos)))
    }
    "ordered_list" => {
      let order = match json_get_object(node, "attrs") {
        Some(a) =>
          match json_get_number(a, "order") {
            Some(n) => n.to_int()
            None => 1
          }
        None => 1
      }
      if order != 1 {
        props.set("start", Json::number(order.to_double()))
      }
      let children = pdh_convert_block_nodes(content, ctx, false, in_blockquote)
      Some(Json::object(pdh_make_element("ol", props, children, pos)))
    }
    "list_item" => {
      match json_get_object(node, "attrs") {
        Some(a) =>
          match json_get_bool(a, "checked") {
            Some(true) => props.set("dataChecked", Json::string("true"))
            Some(false) => props.set("dataChecked", Json::string("false"))
            None => ()
          }
        None => ()
      }
      let children = pdh_convert_block_nodes(content, ctx, false, in_blockquote)
      Some(Json::object(pdh_make_element("li", props, children, pos)))
    }
    "table" => {
      let rows = pdh_convert_block_nodes(content, ctx, false, in_blockquote)
      let tbody = Json::object(pdh_make_element("tbody", Map([]), rows, None))
      Some(Json::object(pdh_make_element("table", props, [tbody], pos)))
    }
    "table_header" | "table_cell" => {
      let tag = if ntype == "table_header" { "th" } else { "td" }
      match json_get_object(node, "attrs") {
        Some(a) =>
          match json_get_string(a, "align") {
            Some(al) if al.length() > 0 =>
              props.set("dataAlign", Json::string(al))
            _ => ()
          }
        None => ()
      }
      let children = pdh_convert_inline_nodes(content, ctx, in_blockquote)
      Some(Json::object(pdh_make_element(tag, props, children, pos)))
    }
    "markdown" => {
      let text = pdh_collect_child_text(node)
      props.set("dataMarkdown", Json::string(""))
      let children : Array[Json] = if text.length() > 0 {
        [pdh_make_text(text, None)]
      } else {
        []
      }
      Some(Json::object(pdh_make_element("pre", props, children, pos)))
    }
    _ => None
  }
}

///|
fn pdh_convert_block_nodes(
  nodes_opt : Array[Json]?,
  ctx : PdhContext,
  is_top_level : Bool,
  in_blockquote : Bool,
) -> Array[Json] {
  let nodes = match nodes_opt {
    Some(arr) if arr.length() > 0 => arr
    _ => return []
  }
  let out : Array[Json] = []
  for i = 0; i < nodes.length(); i = i + 1 {
    match nodes[i] {
      Json::Object(m) =>
        match pdh_convert_block_node(m, ctx, is_top_level, in_blockquote) {
          Some(converted) => out.push(converted)
          None => ()
        }
      _ => ()
    }
  }
  out
}

///|
#export_name("pdhPageJsonToHastJson")
pub fn pdh_page_json_to_hast_json(
  doc_json : String,
  allow_pending_streaming_link : Bool,
  initial_norn_run_count : Int,
  media_hashes_json : String,
  valid_github_urls_json : String,
  lone_ref_urls_json : String,
  norn_run_infos_json : String,
) -> MbtPageJsonToHastResult {
  let ctx : PdhContext = {
    allow_pending_streaming_link,
    media_hashes: pdh_parse_string_map(media_hashes_json),
    valid_github_urls: pdh_parse_string_set(valid_github_urls_json),
    lone_ref_urls: pdh_parse_string_set(lone_ref_urls_json),
    norn_run_infos: pdh_parse_string_set(norn_run_infos_json),
    pictured_numbers: [],
    pictured_hashes: [],
    norn_run_count: initial_norn_run_count,
  }
  let content = match parse_json_safe(doc_json) {
    Some(Json::Object(m)) => json_get_array(m, "content")
    _ => None
  }
  let children = pdh_convert_block_nodes(content, ctx, true, false)
  let root : Map[String, Json] = Map([])
  root.set("type", Json::string("root"))
  root.set("children", Json::array(children))
  {
    hastJson: Json::object(root).stringify(),
    picturedNumbers: FixedArray::from_array(ctx.pictured_numbers),
    picturedHashes: FixedArray::from_array(ctx.pictured_hashes),
    nornRunCount: ctx.norn_run_count,
  }
}
