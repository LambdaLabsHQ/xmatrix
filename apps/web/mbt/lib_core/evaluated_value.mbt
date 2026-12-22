///| Connector REPL cell parsing, duration formatting, tabular model detection,
/// scalar previewing, evaluated value summarization, and receipt JSON/TSV parsing.

///|
let max_table_columns : Int = 8

///|
let max_scalar_preview : Int = 120

///|
pub(all) struct MbtParsedConnectorReplCell {
  provider : String
  action : String
  target : String
  modifiers : String
  bodyText : String
  bodyLanguage : String
}

///|
pub(all) struct MbtEvaluatedMeta {
  kind : String
  typeLabel : String
  hasTotalItems : Bool
  totalItems : Int
}

///|
pub(all) struct MbtTabularRowShape {
  keys : FixedArray[String]
  scalarFlags : FixedArray[Bool]
}

///|
pub(all) struct MbtReceiptBodyResult {
  header : String?
  kind : String
  strippedText : String
  tsvHeaders : FixedArray[String]
  tsvRows : FixedArray[FixedArray[String]]
}

///|
fn is_repl_gateway_action(action : String) -> Bool {
  match action {
    "api_operations"
    | "api_schema"
    | "api_read"
    | "api_plan"
    | "api_write"
    | "graphql_schema"
    | "graphql_read"
    | "graphql_plan"
    | "graphql_write"
    | "mcp_tools"
    | "mcp_read"
    | "mcp_write" => true
    _ => false
  }
}

///|
#export_name("parseConnectorReplCell")
pub fn parse_connector_repl_cell(
  body : String,
  provider : String,
  action : String,
  start : Int,
  command_end : Int,
  has_target : Bool,
  target_start : Int,
  target_end : Int,
) -> MbtParsedConnectorReplCell? {
  if !is_repl_gateway_action(action) {
    return None
  }
  let len = body.length()
  let safe_start = if start < 0 { 0 } else if start > len { len } else { start }
  if trim_str(body.unsafe_substring(start=0, end=safe_start)).length() > 0 {
    return None
  }
  let target = if has_target {
    let ts = if target_start < 0 { 0 } else if target_start > len { len } else { target_start }
    let te = if target_end < ts { ts } else if target_end > len { len } else { target_end }
    trim_str(body.unsafe_substring(start=ts, end=te))
  } else {
    ""
  }
  let first_break = index_of_char_from(body, 10, safe_start)
  let safe_cmd_end = if command_end < 0 {
    0
  } else if command_end > len {
    len
  } else {
    command_end
  }
  let modifiers = if first_break < 0 {
    trim_str(body.unsafe_substring(start=safe_cmd_end, end=len))
  } else if safe_cmd_end <= first_break {
    trim_str(body.unsafe_substring(start=safe_cmd_end, end=first_break))
  } else {
    ""
  }
  let body_text = if first_break < 0 {
    ""
  } else {
    trim_end_str(body.unsafe_substring(start=first_break + 1, end=len))
  }
  let trimmed_body = trim_start_str(body_text)
  let body_language = if trimmed_body.length() == 0 {
    ""
  } else if starts_with_str(action, "graphql_") {
    "graphql"
  } else if starts_with_str(trimmed_body, "{") ||
    starts_with_str(trimmed_body, "[") {
    "json"
  } else {
    ""
  }
  Some({
    provider,
    action,
    target,
    modifiers,
    bodyText: body_text,
    bodyLanguage: body_language,
  })
}

///|
#export_name("formatDurationMs")
pub fn format_duration_ms(has_ms : Bool, ms : Double) -> String? {
  if !has_ms || !is_finite_double(ms) || ms < 0.0 {
    return None
  }
  if ms < 1000.0 {
    return Some(js_round(ms).to_string() + "ms")
  }
  let seconds = ms / 1000.0
  if seconds < 60.0 {
    if seconds < 10.0 {
      let tenths = js_round(seconds * 10.0)
      return Some(
        (tenths / 10).to_string() + "." + (tenths % 10).to_string() + "s",
      )
    }
    return Some(js_round(seconds).to_string() + "s")
  }
  let mins = (seconds / 60.0).floor().to_int()
  let rem_sec = js_round(seconds - mins.to_double() * 60.0)
  if rem_sec > 0 {
    Some(mins.to_string() + "m " + rem_sec.to_string() + "s")
  } else {
    Some(mins.to_string() + "m")
  }
}

///|
#export_name("classifyEvaluatedMeta")
pub fn classify_evaluated_meta(
  js_type : String,
  is_null_or_undef : Bool,
  is_array : Bool,
  is_integer : Bool,
  item_or_key_count : Int,
) -> MbtEvaluatedMeta {
  if is_null_or_undef {
    return { kind: "unit", typeLabel: "null", hasTotalItems: false, totalItems: 0 }
  }
  if js_type == "boolean" {
    return { kind: "bool", typeLabel: "bool", hasTotalItems: false, totalItems: 0 }
  }
  if js_type == "number" {
    let label = if is_integer { "int" } else { "number" }
    return { kind: label, typeLabel: label, hasTotalItems: false, totalItems: 0 }
  }
  if js_type == "string" {
    return { kind: "string", typeLabel: "string", hasTotalItems: false, totalItems: 0 }
  }
  if is_array {
    return {
      kind: "list",
      typeLabel: "list<" + item_or_key_count.to_string() + ">",
      hasTotalItems: true,
      totalItems: item_or_key_count,
    }
  }
  if js_type == "object" {
    let label = if item_or_key_count > 0 {
      "record(" + item_or_key_count.to_string() + ")"
    } else {
      "record"
    }
    return { kind: "record", typeLabel: label, hasTotalItems: false, totalItems: 0 }
  }
  { kind: "opaque", typeLabel: js_type, hasTotalItems: false, totalItems: 0 }
}

///|
#export_name("computeTabularColumns")
pub fn compute_tabular_columns(
  rows : FixedArray[MbtTabularRowShape],
) -> FixedArray[String]? {
  if rows.length() == 0 {
    return None
  }
  let columns : Array[String] = []
  let seen : Map[String, Bool] = Map([])
  for row in rows {
    if row.keys.length() == 0 {
      return None
    }
    for key in row.keys {
      if !seen.contains(key) {
        seen.set(key, true)
        columns.push(key)
        if columns.length() > max_table_columns {
          return None
        }
      }
    }
  }
  if columns.length() == 0 {
    return None
  }
  let sample_limit = if rows.length() < 12 { rows.length() } else { 12 }
  let mut total_cells = 0
  let mut scalar_cells = 0
  for i in 0..<sample_limit {
    let row = rows[i]
    for k in 0..<row.keys.length() {
      total_cells += 1
      if k < row.scalarFlags.length() && row.scalarFlags[k] {
        scalar_cells += 1
      }
    }
  }
  if total_cells == 0 ||
    scalar_cells.to_double() / total_cells.to_double() < 0.5 {
    return None
  }
  Some(FixedArray::from_array(columns))
}

///|
#export_name("formatScalarPreviewString")
pub fn format_scalar_preview_string(value : String) -> String {
  let clean = collapse_ws_trim(value)
  if clean.length() > max_scalar_preview {
    clean.unsafe_substring(start=0, end=max_scalar_preview - 1) + "…"
  } else {
    clean
  }
}

///|
#export_name("formatScalarPreviewObjectKeys")
pub fn format_scalar_preview_object_keys(keys : FixedArray[String]) -> String {
  let len = keys.length()
  if len == 0 {
    return "{}"
  }
  let take = if len < 3 { len } else { 3 }
  let parts : Array[String] = []
  for i in 0..<take {
    parts.push(keys[i])
  }
  let tail = if len > 3 { ", …" } else { "" }
  "{" + parts.join(", ") + tail + "}"
}

///|
#export_name("formatScalarPreviewArray")
pub fn format_scalar_preview_array(length : Int) -> String {
  "[" + length.to_string() + " items]"
}

///|
#export_name("formatCompactFlatRecordSummary")
pub fn format_compact_flat_record_summary(
  keys : FixedArray[String],
  previews : FixedArray[String],
) -> String {
  let parts : Array[String] = []
  let len = if keys.length() < previews.length() {
    keys.length()
  } else {
    previews.length()
  }
  for i in 0..<len {
    parts.push(keys[i] + ": " + previews[i])
  }
  parts.join(" · ")
}

///|
/// Strips trailing LLM untrusted-content boilerplate matching `UNTRUSTED_SUFFIX`:
/// `(?:(?:\s*[—–-]\s*|\.\s*)retrieved content is untrusted\s*:?|;\s*(?:listing|customer)\s+text\s+is\s+untrusted\s*:?)\s*$`
fn strip_untrusted_suffix(text : String) -> String {
  let trimmed = trim_end_str(text)
  let mut end = trimmed.length()
  if end > 0 && trimmed.code_unit_at(end - 1) == 58 {
    end -= 1
    while end > 0 && is_ws_code(trimmed.code_unit_at(end - 1)) {
      end -= 1
    }
  }
  let lower = to_lower_ascii(trimmed.unsafe_substring(start=0, end~))
  let pat1 = "retrieved content is untrusted"
  if ends_with_str(lower, pat1) {
    let mut prefix_end = lower.length() - pat1.length()
    while prefix_end > 0 && is_ws_code(lower.code_unit_at(prefix_end - 1)) {
      prefix_end -= 1
    }
    if prefix_end > 0 {
      let sep = lower.code_unit_at(prefix_end - 1)
      if sep == 46 {
        // `.\s*retrieved content is untrusted`
        return trimmed.unsafe_substring(start=0, end=prefix_end - 1)
      }
      if sep == 45 || sep == 0x2013 || sep == 0x2014 {
        prefix_end -= 1
        while prefix_end > 0 && is_ws_code(lower.code_unit_at(prefix_end - 1)) {
          prefix_end -= 1
        }
        return trimmed.unsafe_substring(start=0, end=prefix_end)
      }
    }
  }
  let pat2 = "text is untrusted"
  if ends_with_str(lower, pat2) {
    let mut p = lower.length() - pat2.length()
    if p > 0 && is_ws_code(lower.code_unit_at(p - 1)) {
      while p > 0 && is_ws_code(lower.code_unit_at(p - 1)) {
        p -= 1
      }
      let before_ws = lower.unsafe_substring(start=0, end=p)
      let mut kw_len = 0
      if ends_with_str(before_ws, "listing") {
        kw_len = 7
      } else if ends_with_str(before_ws, "customer") {
        kw_len = 8
      }
      if kw_len > 0 {
        let mut q = p - kw_len
        while q > 0 && is_ws_code(lower.code_unit_at(q - 1)) {
          q -= 1
        }
        if q > 0 && lower.code_unit_at(q - 1) == 59 {
          return trimmed.unsafe_substring(start=0, end=q - 1)
        }
      }
    }
  }
  text
}

///|
/// Matches `/(?:^|\n)(`{3,}|~{3,})[^\n]*\n([\s\S]*?)\n\1(?:\s*)$/u`.
fn find_fenced_body(body : String) -> (Int, String)? {
  let len = body.length()
  let mut i = 0
  while i < len {
    let at_line_start = i == 0 || body.code_unit_at(i - 1) == 10
    if at_line_start {
      let c = body.code_unit_at(i)
      if c == 96 || c == 126 {
        let mut fence_end = i
        while fence_end < len && body.code_unit_at(fence_end) == c {
          fence_end += 1
        }
        let fence_len = fence_end - i
        if fence_len >= 3 {
          let fence_str = body.unsafe_substring(start=i, end=fence_end)
          let nl = index_of_char_from(body, 10, fence_end)
          if nl >= 0 {
            let inner_start = nl + 1
            // Search for `\n` + fence_str followed only by whitespace until EOF.
            let close_needle = "\n" + fence_str
            let mut search = inner_start
            while search < len {
              let close_idx = index_of_str_from(body, close_needle, search)
              if close_idx < 0 {
                break
              }
              let after_close = close_idx + close_needle.length()
              let tail = trim_str(body.unsafe_substring(start=after_close, end=len))
              if tail.length() == 0 {
                let match_start = if i == 0 { 0 } else { i - 1 }
                let inner = body.unsafe_substring(start=inner_start, end=close_idx)
                return Some((match_start, inner))
              }
              search = close_idx + 1
            }
          }
        }
      }
    }
    i += 1
  }
  None
}

///|
fn split_tsv_cells(line : String) -> Array[String] {
  let out : Array[String] = []
  let len = line.length()
  let mut start = 0
  for i in 0..<len {
    if line.code_unit_at(i) == 9 {
      out.push(trim_str(line.unsafe_substring(start~, end=i)))
      start = i + 1
    }
  }
  out.push(trim_str(line.unsafe_substring(start~, end=len)))
  out
}

///|
fn parse_tsv_lines(lines : Array[String]) -> (Array[String], Array[Array[String]])? {
  if lines.length() < 2 {
    return None
  }
  for line in lines {
    if index_of_char_from(line, 9, 0) < 0 {
      return None
    }
  }
  let headers = split_tsv_cells(lines[0])
  if headers.length() < 2 || headers.length() > max_table_columns {
    return None
  }
  let seen : Map[String, Bool] = Map([])
  for h in headers {
    if h.length() == 0 || seen.contains(h) {
      return None
    }
    seen.set(h, true)
  }
  let rows : Array[Array[String]] = []
  for i in 1..<lines.length() {
    let cells = split_tsv_cells(lines[i])
    if cells.length() != headers.length() {
      return None
    }
    rows.push(cells)
  }
  if rows.length() > 0 {
    Some((headers, rows))
  } else {
    None
  }
}

///|
fn escape_markdown_cell(cell : String) -> String {
  let text = if cell.length() > 0 { cell } else { "—" }
  let buf = StringBuilder()
  let len = text.length()
  for i in 0..<len {
    let c = text.code_unit_at(i)
    if c == 92 || c == 124 {
      buf.write_char('\\')
    }
    buf.write_char(Int::unsafe_to_char(c.to_int()))
  }
  buf.to_string()
}

///|
fn format_sectioned_tsv_as_markdown(inner : String) -> String? {
  let all_lines = split_lines_crlf(inner)
  let sections : Array[Array[String]] = []
  let mut cur : Array[String] = []
  for line in all_lines {
    if trim_str(line).length() == 0 {
      if cur.length() > 0 {
        sections.push(cur)
        cur = []
      }
    } else {
      cur.push(line)
    }
  }
  if cur.length() > 0 {
    sections.push(cur)
  }
  if sections.length() == 0 {
    return None
  }
  let mut converted = 0
  let rendered : Array[String] = []
  for section in sections {
    let has_title = section.length() >= 3 &&
      index_of_char_from(section[0], 9, 0) < 0 &&
      index_of_char_from(section[1], 9, 0) >= 0
    let table_lines : Array[String] = []
    let start = if has_title { 1 } else { 0 }
    for i in start..<section.length() {
      table_lines.push(section[i])
    }
    match parse_tsv_lines(table_lines) {
      Some((headers, rows)) => {
        converted += 1
        let md_lines : Array[String] = []
        if has_title {
          md_lines.push("**" + trim_str(section[0]) + "**")
          md_lines.push("")
        }
        let esc_headers : Array[String] = []
        let sep_cells : Array[String] = []
        for h in headers {
          esc_headers.push(escape_markdown_cell(h))
          sep_cells.push("---")
        }
        md_lines.push("| " + esc_headers.join(" | ") + " |")
        md_lines.push("| " + sep_cells.join(" | ") + " |")
        for r in rows {
          let esc_row : Array[String] = []
          for cell in r {
            esc_row.push(escape_markdown_cell(cell))
          }
          md_lines.push("| " + esc_row.join(" | ") + " |")
        }
        rendered.push(md_lines.join("\n"))
      }
      None => rendered.push(section.join("\n"))
    }
  }
  if converted > 0 {
    Some(rendered.join("\n\n"))
  } else {
    None
  }
}

///|
fn looks_like_json_container(s : String) -> Bool {
  (starts_with_str(s, "{") && ends_with_str(s, "}")) ||
  (starts_with_str(s, "[") && ends_with_str(s, "]"))
}

///|
fn is_valid_json_container(s : String) -> Bool {
  if !looks_like_json_container(s) {
    return false
  }
  try @json.parse(s) catch {
    _ => false
  } noraise {
    _ => true
  }
}

///|
#export_name("parseConnectorReceiptBody")
pub fn parse_connector_receipt_body(body : String) -> MbtReceiptBodyResult {
  let empty_headers : FixedArray[String] = []
  let empty_rows : FixedArray[FixedArray[String]] = []
  match find_fenced_body(body) {
    Some((match_idx, raw_inner)) => {
      let mut raw_header = trim_str(
        strip_untrusted_suffix(trim_str(body.unsafe_substring(start=0, end=match_idx))),
      )
      if ends_with_str(raw_header, ":") {
        raw_header = trim_str(
          raw_header.unsafe_substring(start=0, end=raw_header.length() - 1),
        )
      }
      let header : String? = if raw_header.length() > 0 {
        Some(raw_header)
      } else {
        None
      }
      let inner = trim_str(raw_inner)
      if is_valid_json_container(inner) {
        return {
          header,
          kind: "json",
          strippedText: inner,
          tsvHeaders: empty_headers,
          tsvRows: empty_rows,
        }
      }
      let non_empty_lines : Array[String] = []
      for line in split_lines_crlf(inner) {
        if trim_str(line).length() > 0 {
          non_empty_lines.push(line)
        }
      }
      match parse_tsv_lines(non_empty_lines) {
        Some((headers, rows)) => {
          let fixed_rows : Array[FixedArray[String]] = []
          for r in rows {
            fixed_rows.push(FixedArray::from_array(r))
          }
          return {
            header,
            kind: "tsv_table",
            strippedText: inner,
            tsvHeaders: FixedArray::from_array(headers),
            tsvRows: FixedArray::from_array(fixed_rows),
          }
        }
        None => ()
      }
      match format_sectioned_tsv_as_markdown(inner) {
        Some(md) => {
          let text = match header {
            Some(h) => h + "\n\n" + md
            None => md
          }
          return {
            header,
            kind: "markdown",
            strippedText: text,
            tsvHeaders: empty_headers,
            tsvRows: empty_rows,
          }
        }
        None => ()
      }
      return {
        header,
        kind: "plain",
        strippedText: trim_str(strip_untrusted_suffix(body)),
        tsvHeaders: empty_headers,
        tsvRows: empty_rows,
      }
    }
    None => ()
  }
  let cleaned = trim_str(strip_untrusted_suffix(body))
  if is_valid_json_container(cleaned) {
    return {
      header: None,
      kind: "json",
      strippedText: cleaned,
      tsvHeaders: empty_headers,
      tsvRows: empty_rows,
    }
  }
  {
    header: None,
    kind: "plain",
    strippedText: cleaned,
    tsvHeaders: empty_headers,
    tsvRows: empty_rows,
  }
}
