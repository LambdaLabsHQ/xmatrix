// Pure MoonBit converter from Notion REST API JSON payloads (rich text, nested blocks,
// page properties, databases & rows) into clean xMatrix Page Markdown, discovering
// `child_page` / `child_database` nodes and media attachment placeholders.

///|
pub(all) struct MbtDiscoveredChild {
  id : String
  kind : String
  title : String
  parentId : String
}

///|
pub(all) struct MbtApiMediaRef {
  placeholder : String
  kind : String
  sourceType : String
  url : String
  caption : String
  filename : String
}

///|
pub(all) struct MbtBlocksRenderResult {
  markdown : String
  discoveredChildren : FixedArray[MbtDiscoveredChild]
  mediaRefs : FixedArray[MbtApiMediaRef]
}

///|
fn parse_json_safe(raw : String) -> Json {
  let res : Result[Json, Error] = try Ok(@json.parse(raw)) catch {
    _ => Err(Failure::Failure("invalid json"))
  }
  match res {
    Ok(j) => j
    Err(_) => Json::null()
  }
}

///|
fn as_obj(v : Json) -> Map[String, Json] {
  match v {
    Object(m) => m
    _ => Map([])
  }
}

///|
fn as_obj_opt(v : Json?) -> Map[String, Json] {
  match v {
    Some(Object(m)) => m
    _ => Map([])
  }
}

///|
fn json_str(v : Json?) -> String {
  match v {
    Some(String(s)) => s
    _ => ""
  }
}

///|
fn json_bool_true(v : Json?) -> Bool {
  match v {
    Some(True) => true
    _ => false
  }
}

///|
fn json_num_str(v : Json?) -> String {
  match v {
    Some(Number(n, ..)) => n.to_string()
    _ => ""
  }
}

///|
fn rich_text_plain_from_json(items_opt : Json?) -> String {
  match items_opt {
    Some(Array(items)) => {
      let sb = StringBuilder()
      for raw in items {
        let r = as_obj(raw)
        let plain = json_str(r.get("plain_text"))
        if plain.length() > 0 {
          sb.write_string(plain)
        } else {
          sb.write_string(json_str(as_obj_opt(r.get("text")).get("content")))
        }
      }
      sb.to_string()
    }
    _ => ""
  }
}

///|
/// Extracts the display title from a Notion Page or Database API JSON payload.
#export_name("notionObjectTitleJson")
pub fn notion_object_title_json(obj_json : String) -> String {
  let obj = as_obj(parse_json_safe(obj_json))
  if json_str(obj.get("object")) == "database" {
    if obj.get("title") is Some(Array(_)) {
      return safe_notion_page_title(
        Some(rich_text_plain_from_json(obj.get("title"))),
        "Untitled Database",
      )
    }
  }
  let properties = as_obj_opt(obj.get("properties"))
  for _k, raw_prop in properties {
    let prop = as_obj(raw_prop)
    if json_str(prop.get("type")) == "title" &&
      prop.get("title") is Some(Array(_)) {
      return safe_notion_page_title(
        Some(rich_text_plain_from_json(prop.get("title"))),
        "Untitled",
      )
    }
  }
  if obj.get("title") is Some(Array(_)) {
    return safe_notion_page_title(
      Some(rich_text_plain_from_json(obj.get("title"))),
      "Untitled",
    )
  }
  "Untitled"
}

///|
/// Extracts the plain text from a Notion `rich_text` JSON array.
#export_name("notionRichTextPlainJson")
pub fn notion_rich_text_plain_json(items_json : String) -> String {
  rich_text_plain_from_json(Some(parse_json_safe(items_json)))
}

///|
fn rich_text_to_markdown_from_json(
  items_opt : Json?,
  page_id_map : Map[String, String],
) -> String {
  match items_opt {
    Some(Array(items)) => {
      let sb = StringBuilder()
      for raw in items {
        let item = as_obj(raw)
        let item_type = json_str(item.get("type"))
        let annotations = as_obj_opt(item.get("annotations"))

        if item_type == "mention" {
          let mention = as_obj_opt(item.get("mention"))
          let m_type = json_str(mention.get("type"))
          if m_type == "page" || m_type == "database" {
            let raw_id = json_str(as_obj_opt(mention.get(m_type)).get("id"))
            match normalize_notion_id(raw_id) {
              Some(target_id) =>
                match page_id_map.get(target_id) {
                  Some(xmatrix_id) => {
                    sb.write_string("page:" + xmatrix_id)
                    continue
                  }
                  None => ()
                }
              None => ()
            }
          }
          if m_type == "date" {
            let d = as_obj_opt(mention.get("date"))
            let start = json_str(d.get("start"))
            let end = json_str(d.get("end"))
            if end.length() > 0 {
              sb.write_string(start + " \u{2192} " + end)
            } else if start.length() > 0 {
              sb.write_string(start)
            } else {
              sb.write_string(json_str(item.get("plain_text")))
            }
            continue
          }
          let plain = json_str(item.get("plain_text"))
          let href = json_str(item.get("href"))
          if href.length() > 0 {
            let lbl = if plain.length() > 0 { plain } else { href }
            sb.write_string("[" + lbl + "](" + href + ")")
          } else {
            sb.write_string(plain)
          }
          continue
        }

        if item_type == "equation" {
          let eq_expr = json_str(
            as_obj_opt(item.get("equation")).get("expression"),
          )
          let expr = if eq_expr.length() > 0 {
            eq_expr
          } else {
            json_str(item.get("plain_text"))
          }
          if expr.length() > 0 {
            sb.write_string("`" + expr + "`")
          }
          continue
        }

        let plain_t = json_str(item.get("plain_text"))
        let text = if plain_t.length() > 0 {
          plain_t
        } else {
          json_str(as_obj_opt(item.get("text")).get("content"))
        }
        if text.length() == 0 {
          continue
        }

        let trimmed_start = trim_js_ws_start(text)
        let leading_len = text.length() - trimmed_start.length()
        let leading = text.unsafe_substring(start=0, end=leading_len)
        let core = trim_js_ws_end(trimmed_start)
        if core.length() == 0 {
          sb.write_string(text)
          continue
        }
        let trailing = trimmed_start.unsafe_substring(
          start=core.length(),
          end=trimmed_start.length(),
        )

        let mut out = core
        if json_bool_true(annotations.get("code")) {
          out = if out.contains("`") {
            "`` " + out + " ``"
          } else {
            "`" + out + "`"
          }
        } else {
          if json_bool_true(annotations.get("bold")) {
            out = "**" + out + "**"
          }
          if json_bool_true(annotations.get("italic")) {
            out = "*" + out + "*"
          }
          if json_bool_true(annotations.get("strikethrough")) {
            out = "~~" + out + "~~"
          }
        }

        let item_href = json_str(item.get("href"))
        let href = if item_href.length() > 0 {
          item_href
        } else {
          json_str(
            as_obj_opt(as_obj_opt(item.get("text")).get("link")).get("url"),
          )
        }
        if href.length() > 0 {
          match extract_notion_id_from_url(href) {
            Some(notion_id) =>
              match page_id_map.get(notion_id) {
                Some(xmatrix_id) => out = out + " (page:" + xmatrix_id + ")"
                None => out = "[" + out + "](" + href + ")"
              }
            None => out = "[" + out + "](" + href + ")"
          }
        }

        sb.write_string(leading)
        sb.write_string(out)
        sb.write_string(trailing)
      }
      sb.to_string()
    }
    _ => ""
  }
}

///|
/// Converts a Notion `rich_text` JSON array into formatted Markdown with `page:<id>` rewriting.
#export_name("notionRichTextToMarkdownJson")
pub fn notion_rich_text_to_markdown_json(
  items_json : String,
  notion_id_entries : FixedArray[MbtKeyValue],
) -> String {
  let page_id_map = kv_array_to_map(notion_id_entries)
  rich_text_to_markdown_from_json(Some(parse_json_safe(items_json)), page_id_map)
}

///|
fn format_property_value_from_json(
  raw_prop : Json?,
  page_id_map : Map[String, String],
) -> String {
  let prop = as_obj_opt(raw_prop)
  let prop_type = json_str(prop.get("type"))
  match prop_type {
    "title" => trim_js_ws(rich_text_plain_from_json(prop.get("title")))
    "rich_text" =>
      trim_js_ws(
        rich_text_to_markdown_from_json(prop.get("rich_text"), page_id_map),
      )
    "number" => json_num_str(prop.get("number"))
    "select" => json_str(as_obj_opt(prop.get("select")).get("name"))
    "status" => json_str(as_obj_opt(prop.get("status")).get("name"))
    "multi_select" =>
      match prop.get("multi_select") {
        Some(Array(arr)) => {
          let parts : Array[String] = []
          for opt in arr {
            let name = json_str(as_obj(opt).get("name"))
            if name.length() > 0 {
              parts.push(name)
            }
          }
          join_strings(parts, ", ")
        }
        _ => ""
      }
    "date" => {
      let d = as_obj_opt(prop.get("date"))
      let start = json_str(d.get("start"))
      let end = json_str(d.get("end"))
      if end.length() > 0 {
        start + " \u{2192} " + end
      } else {
        start
      }
    }
    "checkbox" => if json_bool_true(prop.get("checkbox")) { "Yes" } else { "No" }
    "url" => {
      let u = json_str(prop.get("url"))
      if u.length() > 0 {
        "[" + u + "](" + u + ")"
      } else {
        ""
      }
    }
    "email" => json_str(prop.get("email"))
    "phone_number" => json_str(prop.get("phone_number"))
    "people" =>
      match prop.get("people") {
        Some(Array(arr)) => {
          let parts : Array[String] = []
          for u in arr {
            let uo = as_obj(u)
            let name = json_str(uo.get("name"))
            let val = if name.length() > 0 {
              name
            } else {
              json_str(uo.get("id"))
            }
            if val.length() > 0 {
              parts.push(val)
            }
          }
          join_strings(parts, ", ")
        }
        _ => ""
      }
    "relation" =>
      match prop.get("relation") {
        Some(Array(arr)) => {
          let parts : Array[String] = []
          for rel in arr {
            let raw_id = json_str(as_obj(rel).get("id"))
            match normalize_notion_id(raw_id) {
              Some(id) =>
                match page_id_map.get(id) {
                  Some(mapped) => parts.push("page:" + mapped)
                  None => parts.push(id)
                }
              None => ()
            }
          }
          join_strings(parts, ", ")
        }
        _ => ""
      }
    "files" =>
      match prop.get("files") {
        Some(Array(arr)) => {
          let parts : Array[String] = []
          for f in arr {
            let file = as_obj(f)
            let raw_name = json_str(file.get("name"))
            let name = if raw_name.length() > 0 { raw_name } else { "file" }
            let ext_url = json_str(as_obj_opt(file.get("external")).get("url"))
            let url = if ext_url.length() > 0 {
              ext_url
            } else {
              json_str(as_obj_opt(file.get("file")).get("url"))
            }
            let rendered = if url.length() > 0 {
              "[" + name + "](" + url + ")"
            } else {
              name
            }
            if rendered.length() > 0 {
              parts.push(rendered)
            }
          }
          join_strings(parts, ", ")
        }
        _ => ""
      }
    "created_time" => json_str(prop.get("created_time"))
    "last_edited_time" => json_str(prop.get("last_edited_time"))
    "created_by" => json_str(as_obj_opt(prop.get("created_by")).get("name"))
    "last_edited_by" =>
      json_str(as_obj_opt(prop.get("last_edited_by")).get("name"))
    "unique_id" => {
      let uid = as_obj_opt(prop.get("unique_id"))
      let prefix = json_str(uid.get("prefix"))
      let num = json_num_str(uid.get("number"))
      if prefix.length() > 0 && num.length() > 0 {
        prefix + "-" + num
      } else {
        num
      }
    }
    "formula" => {
      let f = as_obj_opt(prop.get("formula"))
      let ft = json_str(f.get("type"))
      match ft {
        "string" => json_str(f.get("string"))
        "number" => json_num_str(f.get("number"))
        "boolean" => if json_bool_true(f.get("boolean")) { "Yes" } else { "No" }
        "date" => json_str(as_obj_opt(f.get("date")).get("start"))
        _ => ""
      }
    }
    "rollup" => {
      let r = as_obj_opt(prop.get("rollup"))
      let rt = json_str(r.get("type"))
      match rt {
        "number" => json_num_str(r.get("number"))
        "date" => json_str(as_obj_opt(r.get("date")).get("start"))
        "array" =>
          match r.get("array") {
            Some(Array(arr)) => {
              let parts : Array[String] = []
              for item in arr {
                let fmt = format_property_value_from_json(
                  Some(item),
                  page_id_map,
                )
                if fmt.length() > 0 {
                  parts.push(fmt)
                }
              }
              join_strings(parts, ", ")
            }
            _ => ""
          }
        _ => ""
      }
    }
    _ => ""
  }
}

///|
/// Formats a single Notion page property JSON value for Markdown display or database tables.
#export_name("formatNotionPropertyValueJson")
pub fn format_notion_property_value_json(
  prop_json : String,
  notion_id_entries : FixedArray[MbtKeyValue],
) -> String {
  let page_id_map = kv_array_to_map(notion_id_entries)
  format_property_value_from_json(Some(parse_json_safe(prop_json)), page_id_map)
}

///|
/// Renders non-title properties of a Notion database row page as a concise Markdown metadata block.
#export_name("notionPagePropertiesToMarkdownJson")
pub fn notion_page_properties_to_markdown_json(
  page_json : String,
  notion_id_entries : FixedArray[MbtKeyValue],
) -> String {
  let page_id_map = kv_array_to_map(notion_id_entries)
  let page = as_obj(parse_json_safe(page_json))
  let properties = as_obj_opt(page.get("properties"))
  let lines : Array[String] = []
  for name, raw_prop in properties {
    let prop = as_obj(raw_prop)
    if json_str(prop.get("type")) == "title" {
      continue
    }
    let formatted = trim_js_ws(
      format_property_value_from_json(Some(raw_prop), page_id_map),
    )
    if formatted.length() == 0 {
      continue
    }
    lines.push("- **" + name + "**: " + formatted)
  }
  join_strings(lines, "\n")
}

///|
/// Converts a Notion Database schema + queried rows JSON into a Markdown table with `page:<rowId>` links.
#export_name("notionDatabaseToMarkdownJson")
pub fn notion_database_to_markdown_json(
  database_json : String,
  rows_json : String,
  notion_id_entries : FixedArray[MbtKeyValue],
) -> String {
  let page_id_map = kv_array_to_map(notion_id_entries)
  let database = as_obj(parse_json_safe(database_json))
  let rows = match parse_json_safe(rows_json) {
    Array(arr) => arr
    _ => []
  }

  let desc = trim_js_ws(
    rich_text_to_markdown_from_json(database.get("description"), page_id_map),
  )
  let schema_props = as_obj_opt(database.get("properties"))
  let prop_names : Array[String] = []
  let mut found_title : String? = None
  for name, raw_schema in schema_props {
    prop_names.push(name)
    if found_title is None && json_str(as_obj(raw_schema).get("type")) == "title" {
      found_title = Some(name)
    }
  }
  let title_prop_name = match found_title {
    Some(t) => t
    None => if prop_names.length() > 0 { prop_names[0] } else { "Name" }
  }
  let ordered_columns : Array[String] = [title_prop_name]
  for name in prop_names {
    if name != title_prop_name {
      ordered_columns.push(name)
    }
  }

  let parts : Array[String] = []
  if desc.length() > 0 {
    parts.push(desc)
  }
  if rows.length() == 0 {
    parts.push("_(No rows in this database)_")
    return join_strings(parts, "\n\n")
  }

  let escaped_cols : Array[String] = []
  let dividers : Array[String] = []
  for col in ordered_columns {
    escaped_cols.push(escape_table_cell(col))
    dividers.push("---")
  }
  let lines : Array[String] = [
    "| " + join_strings(escaped_cols, " | ") + " |",
    "| " + join_strings(dividers, " | ") + " |",
  ]

  for raw_row in rows {
    let row = as_obj(raw_row)
    let row_xmatrix_id : String? = match
      normalize_notion_id(json_str(row.get("id"))) {
      Some(rnid) => page_id_map.get(rnid)
      None => None
    }
    let row_props = as_obj_opt(row.get("properties"))
    let cells : Array[String] = []
    for idx = 0; idx < ordered_columns.length(); idx = idx + 1 {
      let col = ordered_columns[idx]
      if idx == 0 {
        match row_xmatrix_id {
          Some(xid) => {
            cells.push("page:" + xid)
            continue
          }
          None => ()
        }
      }
      cells.push(
        escape_table_cell(
          format_property_value_from_json(row_props.get(col), page_id_map),
        ),
      )
    }
    lines.push("| " + join_strings(cells, " | ") + " |")
  }

  parts.push(join_strings(lines, "\n"))
  join_strings(parts, "\n\n")
}

///|
fn extract_url_pathname_for_media(url : String) -> String? {
  let len = url.length()
  if len == 0 {
    return None
  }
  // Scheme: `^[A-Za-z][A-Za-z0-9+.-]*:`
  let c0 = code_at(url, 0)
  if !((c0 >= 0x41 && c0 <= 0x5A) || (c0 >= 0x61 && c0 <= 0x7A)) {
    return None
  }
  let mut colon = -1
  for i = 1; i < len; i = i + 1 {
    let c = code_at(url, i)
    if c == 0x3A {
      colon = i
      break
    }
    let ok = (c >= 0x41 && c <= 0x5A) ||
      (c >= 0x61 && c <= 0x7A) ||
      (c >= 0x30 && c <= 0x39) ||
      c == 0x2B ||
      c == 0x2D ||
      c == 0x2E
    if !ok {
      return None
    }
  }
  if colon < 0 {
    return None
  }
  let mut pos = colon + 1
  if pos + 1 < len && code_at(url, pos) == 0x2F && code_at(url, pos + 1) == 0x2F {
    pos = pos + 2
    let auth_start = pos
    while pos < len {
      let c = code_at(url, pos)
      if c == 0x2F || c == 0x3F || c == 0x23 {
        break
      }
      if c <= 0x20 || c == 0x7F {
        return None
      }
      pos = pos + 1
    }
    if pos == auth_start {
      return None
    }
    if pos >= len || code_at(url, pos) == 0x3F || code_at(url, pos) == 0x23 {
      return Some("/")
    }
  }
  let path_start = pos
  while pos < len {
    let c = code_at(url, pos)
    if c == 0x3F || c == 0x23 {
      break
    }
    pos = pos + 1
  }
  Some(url.unsafe_substring(start=path_start, end=pos))
}

///|
priv struct MediaInfo {
  source_type : String
  url : String
  filename : String
}

///|
fn media_url_and_name(
  content : Map[String, Json],
  kind : String,
) -> MediaInfo? {
  let ctype = json_str(content.get("type"))
  let source_type = if ctype == "file" || ctype == "external" {
    ctype
  } else {
    return None
  }
  let payload = as_obj_opt(content.get(source_type))
  let url = trim_js_ws(json_str(payload.get("url")))
  if url.length() == 0 {
    return None
  }
  let explicit_name = trim_js_ws(json_str(content.get("name")))
  let mut filename = explicit_name
  if filename.length() == 0 {
    filename = match extract_url_pathname_for_media(url) {
      Some(pathname) => {
        let mut last_non_empty = ""
        for seg in pathname.split("/") {
          if seg.length() > 0 {
            last_non_empty = seg.to_owned()
          }
        }
        decode_uri_component_opt(last_non_empty).unwrap_or("")
      }
      None => ""
    }
  }
  let final_name = if filename.length() > 0 { filename } else { kind }
  Some({ source_type, url, filename: final_name })
}

///|
/// Converts a tree of Notion API blocks (as JSON) into Markdown while recording child pages/databases and media refs.
#export_name("notionBlocksToMarkdownJson")
pub fn notion_blocks_to_markdown_json(
  blocks_json : String,
  parent_notion_id : String,
  notion_id_entries : FixedArray[MbtKeyValue],
) -> MbtBlocksRenderResult {
  let page_id_map = kv_array_to_map(notion_id_entries)
  let top_blocks = match parse_json_safe(blocks_json) {
    Array(arr) => arr
    _ => []
  }
  let discovered_children : Array[MbtDiscoveredChild] = []
  let media_refs : Array[MbtApiMediaRef] = []
  let mut media_counter = 0

  fn render_list(items : Array[Json], indent : Int) -> String {
    let lines : Array[String] = []
    let pad = "  ".repeat(indent)
    let mut numbered_index = 0

    for raw_block in items {
      let block = as_obj(raw_block)
      if json_bool_true(block.get("archived")) ||
        json_bool_true(block.get("in_trash")) {
        continue
      }
      let block_type = json_str(block.get("type"))
      let content = as_obj_opt(block.get(block_type))
      let text = rich_text_to_markdown_from_json(
        content.get("rich_text"),
        page_id_map,
      )

      if block_type != "numbered_list_item" {
        numbered_index = 0
      }

      fn render_children(child_indent : Int) -> String {
        match block.get("children") {
          Some(Array(kids)) =>
            if kids.length() > 0 {
              render_list(kids, child_indent)
            } else {
              ""
            }
          _ => ""
        }
      }

      fn push_block_with_children(line_opt : String?) -> Unit {
        match line_opt {
          Some(line) => lines.push(line)
          None => ()
        }
        let sub = render_children(indent)
        if sub.length() > 0 {
          lines.push(sub)
        }
        if indent == 0 {
          lines.push("")
        }
      }

      match block_type {
        "paragraph" =>
          push_block_with_children(
            if text.length() > 0 {
              Some(pad + text)
            } else {
              None
            },
          )
        "heading_1" | "heading_2" | "heading_3" => {
          let hashes = if block_type == "heading_1" {
            "##"
          } else if block_type == "heading_2" {
            "###"
          } else {
            "####"
          }
          let h_text = if text.length() > 0 { text } else { "Untitled" }
          push_block_with_children(Some(pad + hashes + " " + h_text))
        }
        "bulleted_list_item" => {
          lines.push(pad + "- " + text)
          let sub = render_children(indent + 1)
          if sub.length() > 0 {
            lines.push(sub)
          }
        }
        "numbered_list_item" => {
          numbered_index = numbered_index + 1
          lines.push(pad + numbered_index.to_string() + ". " + text)
          let sub = render_children(indent + 1)
          if sub.length() > 0 {
            lines.push(sub)
          }
        }
        "to_do" => {
          let checked = if json_bool_true(content.get("checked")) {
            "x"
          } else {
            " "
          }
          lines.push(pad + "- [" + checked + "] " + text)
          let sub = render_children(indent + 1)
          if sub.length() > 0 {
            lines.push(sub)
          }
        }
        "toggle" => {
          let t_text = if text.length() > 0 { text } else { "Details" }
          lines.push(pad + "**" + t_text + "**")
          let sub = render_children(indent + 1)
          if sub.length() > 0 {
            lines.push(sub)
          }
          if indent == 0 {
            lines.push("")
          }
        }
        "quote" | "callout" => {
          let icon = if block_type == "callout" {
            as_obj_opt(content.get("icon"))
          } else {
            Map([])
          }
          let emoji = if json_str(icon.get("type")) == "emoji" {
            json_str(icon.get("emoji")) + " "
          } else {
            ""
          }
          let quote_text = emoji + text
          for ql in split_lines_lf(quote_text) {
            lines.push(pad + "> " + ql)
          }
          let sub = render_children(indent)
          if sub.length() > 0 {
            for sl in split_lines_lf(sub) {
              lines.push(pad + "> " + sl)
            }
          }
          if indent == 0 {
            lines.push("")
          }
        }
        "code" => {
          let raw_lang = json_str(content.get("language"))
          let lang = if raw_lang.equal_ignore_ascii_case("plain text") {
            ""
          } else {
            raw_lang
          }
          let code = rich_text_plain_from_json(content.get("rich_text"))
          let caption = trim_js_ws(
            rich_text_to_markdown_from_json(content.get("caption"), page_id_map),
          )
          lines.push(pad + "```" + lang)
          lines.push(code)
          lines.push(pad + "```")
          if caption.length() > 0 {
            lines.push(pad + "_" + caption + "_")
          }
          if indent == 0 {
            lines.push("")
          }
        }
        "equation" => {
          let expr = json_str(content.get("expression"))
          if expr.length() > 0 {
            lines.push(pad + "```math")
            lines.push(expr)
            lines.push(pad + "```")
          }
          if indent == 0 {
            lines.push("")
          }
        }
        "divider" => {
          lines.push(pad + "---")
          if indent == 0 {
            lines.push("")
          }
        }
        "table" => {
          let table_rows : Array[Map[String, Json]] = []
          match block.get("children") {
            Some(Array(kids)) =>
              for child in kids {
                let co = as_obj(child)
                if json_str(co.get("type")) == "table_row" {
                  table_rows.push(co)
                }
              }
            _ => ()
          }
          if table_rows.length() > 0 {
            let matrix : Array[Array[String]] = []
            let mut col_count = 1
            for row in table_rows {
              let row_cells : Array[String] = []
              match as_obj_opt(row.get("table_row")).get("cells") {
                Some(Array(cells)) =>
                  for cell in cells {
                    row_cells.push(
                      escape_table_cell(
                        rich_text_to_markdown_from_json(Some(cell), page_id_map),
                      ),
                    )
                  }
                _ => ()
              }
              if row_cells.length() > col_count {
                col_count = row_cells.length()
              }
              matrix.push(row_cells)
            }
            fn normalize_row(r : Array[String]) -> Array[String] {
              let out : Array[String] = []
              for idx = 0; idx < col_count; idx = idx + 1 {
                out.push(if idx < r.length() { r[idx] } else { "" })
              }
              out
            }

            let header = normalize_row(matrix[0])
            let dividers : Array[String] = []
            for _i = 0; _i < col_count; _i = _i + 1 {
              dividers.push("---")
            }
            lines.push(pad + "| " + join_strings(header, " | ") + " |")
            lines.push(pad + "| " + join_strings(dividers, " | ") + " |")
            for r_idx = 1; r_idx < matrix.length(); r_idx = r_idx + 1 {
              let norm = normalize_row(matrix[r_idx])
              lines.push(pad + "| " + join_strings(norm, " | ") + " |")
            }
            if indent == 0 {
              lines.push("")
            }
          }
        }
        "column_list" | "column" | "synced_block" => {
          let sub = render_children(indent)
          if sub.length() > 0 {
            lines.push(sub)
          }
          if indent == 0 {
            lines.push("")
          }
        }
        "child_page" | "child_database" => {
          let child_id = normalize_notion_id(json_str(block.get("id")))
          let fallback = if block_type == "child_database" {
            "Database"
          } else {
            "Untitled"
          }
          let child_title = safe_notion_page_title(
            Some(json_str(content.get("title"))),
            fallback,
          )
          match child_id {
            Some(cid) => {
              discovered_children.push({
                id: cid,
                kind: if block_type == "child_database" {
                  "database"
                } else {
                  "page"
                },
                title: child_title,
                parentId: parent_notion_id,
              })
              match page_id_map.get(cid) {
                Some(mapped) => lines.push(pad + "- page:" + mapped)
                None => lines.push(pad + "- " + child_title)
              }
            }
            None => lines.push(pad + "- " + child_title)
          }
        }
        "link_to_page" => {
          let pid = json_str(content.get("page_id"))
          let raw_tid = if pid.length() > 0 {
            pid
          } else {
            json_str(content.get("database_id"))
          }
          match normalize_notion_id(raw_tid) {
            Some(tid) =>
              match page_id_map.get(tid) {
                Some(mapped) => lines.push(pad + "page:" + mapped)
                None => ()
              }
            None => ()
          }
          if indent == 0 {
            lines.push("")
          }
        }
        "bookmark" | "embed" | "link_preview" => {
          let url = trim_js_ws(json_str(content.get("url")))
          let caption = trim_js_ws(
            rich_text_to_markdown_from_json(content.get("caption"), page_id_map),
          )
          if url.length() > 0 {
            let lbl = if caption.length() > 0 { caption } else { url }
            lines.push(pad + "[" + lbl + "](" + url + ")")
          }
          if indent == 0 {
            lines.push("")
          }
        }
        "image" | "video" | "file" | "pdf" | "audio" => {
          let info = media_url_and_name(content, block_type)
          let caption = trim_js_ws(
            rich_text_to_markdown_from_json(content.get("caption"), page_id_map),
          )
          match info {
            Some(inf) => {
              media_counter = media_counter + 1
              let placeholder = "__XMATRIX_NOTION_MEDIA_" +
                media_counter.to_string() +
                "__"
              media_refs.push({
                placeholder,
                kind: block_type,
                sourceType: inf.source_type,
                url: inf.url,
                caption,
                filename: inf.filename,
              })
              lines.push(pad + placeholder)
            }
            None => ()
          }
          if indent == 0 {
            lines.push("")
          }
        }
        "table_of_contents" | "breadcrumb" => ()
        _ => {
          if text.length() > 0 {
            lines.push(pad + text)
          }
          let sub = render_children(indent)
          if sub.length() > 0 {
            lines.push(sub)
          }
        }
      }
    }

    trim_js_ws_end(collapse_blank_lines(join_strings(lines, "\n")))
  }

  {
    markdown: trim_js_ws(render_list(top_blocks, 0)),
    discoveredChildren: FixedArray::from_array(discovered_children),
    mediaRefs: FixedArray::from_array(media_refs),
  }
}
