///|
fn is_knowledge_skip_dir(seg : String) -> Bool {
  seg == ".obsidian" ||
  seg == ".trash" ||
  seg == ".git" ||
  seg == "__MACOSX" ||
  seg == "node_modules" ||
  seg == ".DS_Store"
}

///|
fn visible_knowledge_files(
  files : FixedArray[MbtWorkspaceImportRawFile],
) -> Array[MbtWorkspaceImportRawFile] {
  let out : Array[MbtWorkspaceImportRawFile] = []
  for f in files {
    let clean = normalize_posix_path(f.path)
    if clean.length() == 0 {
      continue
    }
    let mut skip = false
    for seg in split_char(clean, 0x2F) {
      if is_knowledge_skip_dir(seg) {
        skip = true
        break
      }
    }
    if !skip {
      out.push({ path: clean, text: f.text, bytes: f.bytes })
    }
  }
  out
}

///|
fn extract_markdown_image_targets(body : String) -> Array[String] {
  let targets : Array[String] = []
  let len = body.length()
  let mut cursor = 0
  while cursor < len {
    let start = index_of_from(body, "![", cursor)
    if start < 0 {
      break
    }
    let mut alt_pos = start + 2
    let mut close_bracket = -1
    while alt_pos < len {
      let ch = code_at(body, alt_pos)
      if ch == 0x5D {
        close_bracket = alt_pos
        break
      }
      if ch == 0x5B {
        break
      }
      alt_pos = alt_pos + 1
    }
    if close_bracket < 0 {
      cursor = if alt_pos < len { alt_pos } else { len }
      continue
    }
    if close_bracket + 1 >= len || code_at(body, close_bracket + 1) != 0x28 {
      cursor = close_bracket + 1
      continue
    }
    let url_start = close_bracket + 2
    let mut url_end = url_start
    while url_end < len {
      let ch = code_at(body, url_end)
      if ch == 0x29 ||
        ch == 0x20 ||
        ch == 0x09 ||
        ch == 0x0A ||
        ch == 0x0D ||
        ch == 0x0C {
        break
      }
      url_end = url_end + 1
    }
    if url_end > url_start && url_end < len && code_at(body, url_end) == 0x29 {
      targets.push(substr(body, url_start, url_end))
      cursor = url_end + 1
    } else {
      cursor = if url_end > url_start { url_end } else { url_start }
    }
  }
  targets
}

///|
fn finish_knowledge_import(
  workspace_name : String,
  drafts : Array[DraftPage],
  asset_paths : Array[String],
  binaries : Array[MbtWorkspaceImportBinary],
  warnings : Array[String],
) -> MbtWorkspaceImportResult {
  let pages : Array[MbtWorkspaceImportPage] = []
  for page in drafts {
    let lower_aliases : Array[String] = []
    for a in page.alias_paths {
      lower_aliases.push(to_lower_str(a))
    }
    pages.push({
      sourceKey: page.source_key,
      parentSourceKey: page.parent_source_key,
      exportPath: page.export_path,
      title: page.title,
      rawBody: page.raw_body,
      sourceKind: page.source_kind,
      aliasPaths: FixedArray::from_array(dedup_preserve_order(lower_aliases)),
    })
  }
  let trimmed_ws = trim_js(workspace_name)
  {
    workspaceName: if trimmed_ws.length() > 0 {
      trimmed_ws
    } else {
      "Imported workspace"
    },
    pages: FixedArray::from_array(pages),
    assetPaths: FixedArray::from_array(dedup_preserve_order(asset_paths)),
    extractedBinaries: FixedArray::from_array(binaries),
    warnings: FixedArray::from_array(warnings),
  }
}

///|
fn parse_frontmatter_knowledge(text : String) -> (String?, String) {
  if !starts_with_str(text, "---\n") && !starts_with_str(text, "---\r\n") {
    return (None, text)
  }
  let end = index_of_from(text, "\n---", 3)
  if end < 0 {
    return (None, text)
  }
  let yaml = substr(text, 4, end)
  let title = extract_frontmatter_title_opt(yaml)
  let mut rest = slice_from(text, end + 4)
  if starts_with_str(rest, "\r\n") {
    rest = slice_from(rest, 2)
  } else if starts_with_str(rest, "\n") {
    rest = slice_from(rest, 1)
  }
  (title, rest)
}

///|
fn prefer_frontmatter_title(title : String?, body : String) -> String {
  let fm_title = match title {
    Some(t) => if t.length() > 0 { t } else { return body }
    None => return body
  }
  let trimmed = trim_start_js(body)
  if trimmed.length() < 2 ||
    code_at(trimmed, 0) != 0x23 ||
    (code_at(trimmed, 1) != 0x20 && code_at(trimmed, 1) != 0x09) {
    return body
  }
  let nl = index_of_char_from(trimmed, 0x0A, 0)
  let mut first_line = if nl < 0 { trimmed } else { substr(trimmed, 0, nl) }
  if ends_with_str(first_line, "\r") {
    first_line = substr(first_line, 0, first_line.length() - 1)
  }
  let h1_text = trim_js(slice_from(first_line, 1))
  if h1_text.length() == 0 || h1_text == trim_js(fm_title) {
    return body
  }
  let rest = if nl < 0 { "" } else { trim_start_js(slice_from(trimmed, nl + 1)) }
  trim_js("## \{h1_text}\n\n\{rest}")
}

///|
fn strip_last_ext_in_basename(path : String) -> String {
  let slash = last_index_of_char(path, 0x2F)
  let dot = last_index_of_char(path, 0x2E)
  if dot > slash && dot + 1 < path.length() {
    substr(path, 0, dot)
  } else {
    path
  }
}

///|
fn stem_title(path : String) -> String {
  let base = basename_posix(path)
  let dot = last_index_of_char(base, 0x2E)
  let stripped = if dot >= 0 && dot + 1 < base.length() {
    substr(base, 0, dot)
  } else {
    base
  }
  replace_all_str(stripped, "+", " ")
}

///|
fn slash_segment_count(path : String) -> Int {
  let mut count = 1
  for i = 0; i < path.length(); i = i + 1 {
    if code_at(path, i) == 0x2F {
      count = count + 1
    }
  }
  count
}

///|
fn remember_path(
  index : Map[String, String],
  key : String,
  path : String,
) -> Unit {
  match index.get(key) {
    None => index[key] = path
    Some(current) => {
      let p_segs = slash_segment_count(path)
      let c_segs = slash_segment_count(current)
      if p_segs < c_segs || (p_segs == c_segs && path < current) {
        index[key] = path
      }
    }
  }
}

///|
fn resolve_by_suffix(index : Map[String, String], key : String) -> String? {
  let suffix = "/" + key
  let mut best : String? = None
  for candidate, path in index {
    if candidate != key && !ends_with_str(candidate, suffix) {
      continue
    }
    match best {
      None => best = Some(path)
      Some(b) =>
        if slash_segment_count(path) < slash_segment_count(b) {
          best = Some(path)
        }
    }
  }
  best
}

///|
fn resolve_local_first(
  index : Map[String, String],
  from_dir : String,
  key : String,
) -> String? {
  let mut dir = to_lower_str(from_dir)
  while dir.length() > 0 {
    match index.get("\{dir}/\{key}") {
      Some(hit) => return Some(hit)
      None => ()
    }
    let slash = last_index_of_char(dir, 0x2F)
    dir = if slash >= 0 { substr(dir, 0, slash) } else { "" }
  }
  None
}

///|
fn is_all_ascii_digits(s : String) -> Bool {
  if s.length() == 0 {
    return false
  }
  for i = 0; i < s.length(); i = i + 1 {
    let c = code_at(s, i)
    if c < 0x30 || c > 0x39 {
      return false
    }
  }
  true
}

///|
fn is_knowledge_image_ext(path : String) -> Bool {
  ends_with_ci(path, ".png") ||
  ends_with_ci(path, ".jpg") ||
  ends_with_ci(path, ".jpeg") ||
  ends_with_ci(path, ".gif") ||
  ends_with_ci(path, ".webp") ||
  ends_with_ci(path, ".svg")
}

///|
fn rewrite_wikilinks(
  body : String,
  note_by_stem : Map[String, String],
  from_file : String,
) -> String {
  if !contains_str(body, "[[") {
    return body
  }
  let from_dir = dirname_posix(from_file)
  let buf = StringBuilder()
  let mut cursor = 0
  let len = body.length()
  while cursor < len {
    let open = index_of_from(body, "[[", cursor)
    if open < 0 {
      buf.write_string(slice_from(body, cursor))
      break
    }
    let is_embed = open > cursor && code_at(body, open - 1) == 0x21
    let token_start = if is_embed { open - 1 } else { open }
    let first_close = index_of_char_from(body, 0x5D, open + 2)
    if first_close < 0 {
      buf.write_string(slice_from(body, cursor))
      break
    }
    if first_close + 1 >= len || code_at(body, first_close + 1) != 0x5D {
      buf.write_string(substr(body, cursor, first_close + 1))
      cursor = first_close + 1
      continue
    }
    let inner = substr(body, open + 2, first_close)
    let pipe_idx = index_of_char_from(inner, 0x7C, 0)
    let target_and_heading = if pipe_idx >= 0 {
      substr(inner, 0, pipe_idx)
    } else {
      inner
    }
    let alias_opt : String? = if pipe_idx >= 0 {
      Some(slice_from(inner, pipe_idx + 1))
    } else {
      None
    }
    let hash_idx = index_of_char_from(target_and_heading, 0x23, 0)
    let target = if hash_idx >= 0 {
      substr(target_and_heading, 0, hash_idx)
    } else {
      target_and_heading
    }
    let heading_opt : String? = if hash_idx >= 0 {
      Some(slice_from(target_and_heading, hash_idx + 1))
    } else {
      None
    }
    if target.length() == 0 {
      buf.write_string(substr(body, cursor, first_close + 2))
      cursor = first_close + 2
      continue
    }
    buf.write_string(substr(body, cursor, token_start))
    let raw = replace_all_str(trim_js(target), "\\", "/")
    let sized = match alias_opt {
      Some(a) => is_embed && is_all_ascii_digits(trim_js(a))
      None => false
    }
    let file_label = basename_posix(raw)
    let label = if sized {
      trim_js(file_label)
    } else {
      match alias_opt {
        Some(a) => {
          let ta = trim_js(a)
          trim_js(if ta.length() > 0 { ta } else { file_label })
        }
        None => trim_js(file_label)
      }
    }
    let key = to_lower_str(raw)
    let resolved_opt : String? = match
      resolve_local_first(note_by_stem, from_dir, key) {
      Some(h) => Some(h)
      None =>
        match note_by_stem.get(key) {
          Some(h) => Some(h)
          None =>
            match resolve_by_suffix(note_by_stem, key) {
              Some(h) => Some(h)
              None =>
                if contains_str(raw, "/") {
                  None
                } else {
                  note_by_stem.get(to_lower_str(stem_title(key)))
                }
            }
        }
    }
    let path = match resolved_opt {
      Some(abs_p) => relative_to_dot(from_dir, abs_p)
      None => raw
    }
    let anchor = match heading_opt {
      Some(h) => {
        let th = trim_js(h)
        if th.length() > 0 {
          "#" + replace_all_str(th, " ", "%20")
        } else {
          ""
        }
      }
      None => ""
    }
    if is_embed && is_knowledge_image_ext(raw) {
      buf.write_string("![\{label}](\{path}\{anchor})")
    } else {
      buf.write_string("[\{label}](\{path}\{anchor})")
    }
    cursor = first_close + 2
  }
  buf.to_string()
}

///|
fn ensure_knowledge_folders(
  prefix : String,
  drafts : Array[DraftPage],
  by_path : Map[String, String],
  dir : String,
) -> String? {
  if dir.length() == 0 {
    return None
  }
  let lower_dir = to_lower_str(dir)
  match by_path.get(lower_dir) {
    Some(existing) => return Some(existing)
    None => ()
  }
  let parent = dirname_posix(dir)
  let parent_key = if parent.length() > 0 {
    ensure_knowledge_folders(prefix, drafts, by_path, parent)
  } else {
    None
  }
  let source_key = "\{prefix}folder:\{dir}"
  by_path[lower_dir] = source_key
  drafts.push({
    source_key,
    parent_source_key: parent_key,
    export_path: dir,
    title: stem_title(dir),
    raw_body: "",
    source_kind: "folder",
    alias_paths: [dir],
  })
  Some(source_key)
}

///|
fn tag_text(xml : String, tag : String) -> String? {
  let found = extract_xml_tag_contents(xml, tag)
  if found.length() > 0 {
    Some(trim_js(decode_entities(strip_cdata(found[0]))))
  } else {
    None
  }
}

///|
fn extract_enex_content(note : String) -> String {
  let lower = to_lower_str(note)
  let open_start = index_of_from(lower, "<content", 0)
  if open_start < 0 {
    return ""
  }
  let open_end = index_of_char_from(note, 0x3E, open_start)
  if open_end < 0 {
    return ""
  }
  let close_start = index_of_from(lower, "</content>", open_end + 1)
  if close_start < 0 {
    return ""
  }
  let inner = trim_js(substr(note, open_end + 1, close_start))
  if starts_with_str(inner, "<![CDATA[") && ends_with_str(inner, "]]>") {
    substr(inner, 9, inner.length() - 3)
  } else {
    decode_entities(inner)
  }
}

///|
fn extract_en_export_notebook(xml : String) -> String? {
  let lower = to_lower_str(xml)
  let hit = index_of_from(lower, "<en-export", 0)
  if hit < 0 {
    return None
  }
  let after = hit + 10
  if after >= xml.length() || is_ascii_word(code_at(lower, after)) {
    return None
  }
  let gt = index_of_char_from(xml, 0x3E, after)
  if gt < 0 {
    return None
  }
  let val = extract_attr(substr(xml, hit, gt + 1), "exported-from")
  if val.length() > 0 {
    Some(val)
  } else {
    None
  }
}

///|
fn xml_text_collapsed(node : String) -> String {
  collapse_js_ws_trimmed(decode_entities(strip_html_tags(node)))
}

///|
fn plain_runs_docx(xml : String) -> String {
  let parts : Array[String] = []
  for inner in collect_paired_tag_inners_ci(xml, "w:t") {
    parts.push(decode_entities(inner))
  }
  join_strs(parts, "")
}

///|
fn docx_media_href(
  target : String,
  prefix : String,
  page_dir : String,
) -> String {
  let mut cleaned = replace_all_str(target, "\\", "/")
  if starts_with_str(cleaned, "/") {
    cleaned = slice_from(cleaned, 1)
  }
  let already_placed = starts_with_str(cleaned, prefix + "/") ||
    slash_segment_count(cleaned) > 2
  let absolute = if already_placed {
    normalize_posix_path(cleaned)
  } else {
    normalize_posix_path("\{prefix}/\{cleaned}")
  }
  if page_dir.length() > 0 {
    relative_to_dot(page_dir, absolute)
  } else {
    absolute
  }
}

///|
fn remove_paired_tags_ci(src : String, lower_tag : String) -> String {
  replace_paired_tag_ci(src, lower_tag, fn(_o, _a, _i) { "" })
}

///|
fn extract_docx_pstyle(paragraph : String) -> String {
  let lower = to_lower_str(paragraph)
  let hit = index_of_from(lower, "<w:pstyle", 0)
  if hit < 0 {
    return ""
  }
  let after = hit + 9
  if after >= paragraph.length() || is_ascii_word(code_at(lower, after)) {
    return ""
  }
  let gt = index_of_char_from(paragraph, 0x3E, after)
  if gt < 0 {
    return ""
  }
  extract_attr(substr(paragraph, hit, gt + 1), "w:val")
}

///|
fn parse_heading_style_level(style : String) -> Int? {
  if style.length() == 8 && starts_with_ci_at(style, "heading", 0) {
    let d = code_at(style, 7)
    if d >= 0x30 && d <= 0x39 {
      return Some(d - 0x30)
    }
  }
  None
}

///|
fn has_tag_open_ci(xml : String, lower_tag : String) -> Bool {
  let lower = to_lower_str(xml)
  let needle = "<" + lower_tag
  let nlen = needle.length()
  let mut hit = index_of_from(lower, needle, 0)
  while hit >= 0 {
    let after = hit + nlen
    if after == lower.length() || !is_ascii_word(code_at(lower, after)) {
      return true
    }
    hit = index_of_from(lower, needle, after)
  }
  false
}

///|
fn read_u16_le(bytes : Bytes, offset : Int) -> Int {
  byte_at_or_zero(bytes, offset) | (byte_at_or_zero(bytes, offset + 1) << 8)
}

///|
fn read_u32_le_i64(bytes : Bytes, offset : Int) -> Int64 {
  let b0 = byte_at_or_zero(bytes, offset).to_int64()
  let b1 = byte_at_or_zero(bytes, offset + 1).to_int64()
  let b2 = byte_at_or_zero(bytes, offset + 2).to_int64()
  let b3 = byte_at_or_zero(bytes, offset + 3).to_int64()
  b0 | (b1 << 8) | (b2 << 16) | (b3 << 24)
}

///|
fn read_zip_stored(bytes : Bytes) -> Array[(String, Bytes)]? {
  let files : Array[(String, Bytes)] = []
  let by_index : Map[String, Int] = Map([])
  let total = bytes.length()
  let mut offset = 0
  while offset + 30 <= total {
    let sig = read_u32_le_i64(bytes, offset)
    if sig != 0x04034B50L {
      break
    }
    let comp_method = read_u16_le(bytes, offset + 8)
    let comp_size_i64 = read_u32_le_i64(bytes, offset + 18)
    let name_len = read_u16_le(bytes, offset + 26)
    let extra_len = read_u16_le(bytes, offset + 28)
    if comp_method != 0 {
      return None
    }
    let data_start = offset + 30 + name_len + extra_len
    if comp_size_i64 < 0L ||
      offset + 30 + name_len > total ||
      data_start.to_int64() + comp_size_i64 > total.to_int64() {
      break
    }
    let comp_size = comp_size_i64.to_int()
    let name = normalize_posix_path(
      @utf8.decode_lossy(bytes[offset + 30:offset + 30 + name_len]),
    )
    let data = slice_bytes_copy(bytes, data_start, comp_size)
    match by_index.get(name) {
      Some(idx) => files[idx] = (name, data)
      None => {
        by_index[name] = files.length()
        files.push((name, data))
      }
    }
    offset = data_start + comp_size
  }
  if files.length() > 0 {
    Some(files)
  } else {
    None
  }
}

///|
fn escape_docs_csv_cell(cell : String) -> String {
  let buf = StringBuilder()
  let len = cell.length()
  let mut i = 0
  while i < len {
    let c = code_at(cell, i)
    if c == 0x5C || c == 0x7C {
      buf.write_char('\\')
      buf.write_string(substr(cell, i, i + 1))
      i = i + 1
    } else if c == 0x0D || c == 0x0A {
      while i < len && (code_at(cell, i) == 0x0D || code_at(cell, i) == 0x0A) {
        i = i + 1
      }
      buf.write_string("<br>")
    } else {
      buf.write_string(substr(cell, i, i + 1))
      i = i + 1
    }
  }
  buf.to_string()
}

///|
#export_name("extractFrontmatterTitle")
pub fn extract_frontmatter_title(yaml : String) -> String? {
  extract_frontmatter_title_opt(yaml)
}

///|
#export_name("extractFirstMarkdownH1")
pub fn extract_first_markdown_h1(markdown : String) -> MbtMarkdownH1Result? {
  extract_first_markdown_h1_opt(markdown)
}

///|
#export_name("htmlToMarkdown")
pub fn html_to_markdown(html : String) -> String {
  convert_html_to_markdown(html)
}

///|
#export_name("parseObsidianExportMbt")
pub fn parse_obsidian_export_mbt(
  files : FixedArray[MbtWorkspaceImportRawFile],
  default_workspace_name : String,
) -> MbtWorkspaceImportResult {
  let entries = visible_knowledge_files(files)
  let notes : Array[MbtWorkspaceImportRawFile] = []
  let assets : Array[String] = []
  for file in entries {
    if is_md_path(file.path) {
      if file.text is Some(_) {
        notes.push(file)
      }
    } else {
      assets.push(file.path)
    }
  }
  let note_by_stem : Map[String, String] = Map([])
  for note in notes {
    remember_path(note_by_stem, to_lower_str(note.path), note.path)
    remember_path(
      note_by_stem,
      to_lower_str(strip_md_ext(note.path)),
      note.path,
    )
    remember_path(note_by_stem, to_lower_str(stem_title(note.path)), note.path)
  }
  for asset in entries {
    if is_md_path(asset.path) {
      continue
    }
    remember_path(note_by_stem, to_lower_str(asset.path), asset.path)
    remember_path(
      note_by_stem,
      to_lower_str(strip_last_ext_in_basename(asset.path)),
      asset.path,
    )
    remember_path(
      note_by_stem,
      to_lower_str(stem_title(asset.path)),
      asset.path,
    )
  }

  let drafts : Array[DraftPage] = []
  let by_path : Map[String, String] = Map([])
  let titles : Map[String, Int] = Map([])
  for note in notes {
    let dir = dirname_posix(note.path)
    let parent = ensure_knowledge_folders("obsidian:", drafts, by_path, dir)
    let raw_text = match note.text {
      Some(t) => t
      None => ""
    }
    let (fm_title, fm_body) = parse_frontmatter_knowledge(raw_text)
    let base_title = match fm_title {
      Some(t) => if t.length() > 0 { t } else { stem_title(note.path) }
      None => stem_title(note.path)
    }
    let title_key = to_lower_str(base_title)
    let seen = match titles.get(title_key) {
      Some(n) => n
      None => 0
    }
    titles[title_key] = seen + 1
    let title = if seen == 0 { base_title } else { "\{base_title} (\{seen + 1})" }
    let source_key = "obsidian:\{note.path}"
    by_path[to_lower_str(note.path)] = source_key
    let rewritten = trim_js(rewrite_wikilinks(fm_body, note_by_stem, note.path))
    drafts.push({
      source_key,
      parent_source_key: parent,
      export_path: note.path,
      title,
      raw_body: prefer_frontmatter_title(fm_title, rewritten),
      source_kind: "page",
      alias_paths: [note.path, strip_md_ext(note.path)],
    })
  }

  let workspace_name = if notes.length() > 0 {
    let first_seg = split_char(notes[0].path, 0x2F)[0]
    let prefix = first_seg + "/"
    let mut all_under = first_seg.length() > 0 && !contains_str(first_seg, ".")
    if all_under {
      for n in notes {
        if !starts_with_str(n.path, prefix) {
          all_under = false
          break
        }
      }
    }
    if all_under {
      first_seg
    } else {
      default_workspace_name
    }
  } else {
    default_workspace_name
  }

  finish_knowledge_import(workspace_name, drafts, assets, [], [])
}

///|
#export_name("parseEvernoteExportMbt")
pub fn parse_evernote_export_mbt(
  files : FixedArray[MbtWorkspaceImportRawFile],
  default_workspace_name : String,
) -> MbtWorkspaceImportResult {
  let enex : Array[(String, String)] = []
  for file in visible_knowledge_files(files) {
    if ends_with_ci(file.path, ".enex") {
      match file.text {
        Some(t) => if t.length() > 0 { enex.push((file.path, t)) }
        None => ()
      }
    }
  }
  let drafts : Array[DraftPage] = []
  let binaries_map : Map[String, Bytes] = Map([])
  let assets : Array[String] = []
  let warnings : Array[String] = []
  let title_counts : Map[String, Int] = Map([])
  let mut workspace = default_workspace_name

  for entry in enex {
    let (file_path, file_text) = entry
    match extract_en_export_notebook(file_text) {
      Some(nb) =>
        if workspace == default_workspace_name {
          workspace = nb
        } else if enex.length() == 1 {
          workspace = stem_title(file_path)
        }
      None =>
        if enex.length() == 1 {
          workspace = stem_title(file_path)
        }
    }
    let notes = extract_xml_tag_contents(file_text, "note")
    let file_dir = dirname_posix(file_path)
    for note in notes {
      let title_raw = match tag_text(note, "title") {
        Some(t) => if t.length() > 0 { t } else { "Untitled" }
        None => "Untitled"
      }
      let title_key = to_lower_str(title_raw)
      let seen = match title_counts.get(title_key) {
        Some(n) => n
        None => 0
      }
      title_counts[title_key] = seen + 1
      let title = if seen == 0 {
        title_raw
      } else {
        "\{title_raw} (\{seen + 1})"
      }
      let content = extract_enex_content(note)
      let tags : Array[String] = []
      for raw_tag in extract_xml_tag_contents(note, "tag") {
        tags.push(decode_entities(trim_js(raw_tag)))
      }
      let resources = extract_xml_tag_contents(note, "resource")
      let by_hash : Map[String, (String, String)] = Map([])
      for idx = 0; idx < resources.length(); idx = idx + 1 {
        let resource = resources[idx]
        let data_arr = extract_xml_tag_contents(resource, "data")
        let data_str = if data_arr.length() > 0 { data_arr[0] } else { "" }
        let bytes = decode_base64(data_str)
        let hash = md5_hex(bytes)
        let mime = match tag_text(resource, "mime") {
          Some(m) => m
          None => "application/octet-stream"
        }
        let file_name = match tag_text(resource, "file-name") {
          Some(fn_raw) =>
            if fn_raw.length() > 0 {
              fn_raw
            } else {
              "resource-\{idx + 1}"
            }
          None => "resource-\{idx + 1}"
        }
        let res_path = normalize_posix_path(
          "\{file_dir}/\{substr(hash, 0, 12)}/\{file_name}",
        )
        binaries_map[res_path] = bytes
        assets.push(res_path)
        by_hash[hash] = (res_path, mime)
      }

      let media_replaced = replace_single_tag_ci(content, "en-media", fn(
        full_tag,
        _attrs,
      ) {
        let hash = to_lower_str(extract_attr(full_tag, "hash"))
        match by_hash.get(hash) {
          None => ""
          Some((res_path, res_mime)) => {
            let is_img = starts_with_str(res_mime, "image/")
            let raw_name = basename_posix(res_path)
            let name = if raw_name.length() > 0 { raw_name } else { "file" }
            let href = relative_to_dot(file_dir, res_path)
            if is_img {
              "![\{name}](\{href})"
            } else {
              "[\{name}](\{href})"
            }
          }
        }
      })
      let mut body = convert_html_to_markdown(media_replaced)
      if tags.length() > 0 {
        body = trim_js("\{body}\n\nTags: " + join_strs(tags, ", "))
      }
      let export_path = "\{file_path}#\{title}"
      drafts.push({
        source_key: "evernote:\{file_path}:\{title}",
        parent_source_key: None,
        export_path,
        title,
        raw_body: body,
        source_kind: "page",
        alias_paths: [to_lower_str(export_path), title],
      })
    }
    if notes.length() == 0 {
      warnings.push("No notes in \{file_path}")
    }
  }

  let binaries : Array[MbtWorkspaceImportBinary] = []
  for p, b in binaries_map {
    binaries.push({ path: p, bytes: b })
  }
  finish_knowledge_import(workspace, drafts, assets, binaries, warnings)
}

///|
#export_name("parseDocxXmlToMarkdownMbt")
pub fn parse_docx_xml_to_markdown_mbt(
  document_xml : String,
  rels_xml : String,
  media_prefix : String,
  page_dir : String,
  media_paths : FixedArray[String],
) -> String {
  let rels : Map[String, String] = Map([])
  if rels_xml.length() > 0 {
    let _ = replace_single_tag_ci(rels_xml, "relationship", fn(full_tag, _a) {
      let id = extract_attr(full_tag, "Id")
      let target = extract_attr(full_tag, "Target")
      if id.length() > 0 && target.length() > 0 {
        rels[id] = target
      }
      ""
    })
  }
  let prefix = if media_prefix.length() > 0 { media_prefix } else { "word" }
  let tables = collect_paired_tags_ci(document_xml, "w:tbl")
  let without_tables = remove_paired_tags_ci(document_xml, "w:tbl")
  let paragraphs = collect_paired_tags_ci(without_tables, "w:p")
  let lines : Array[String] = []

  for paragraph in paragraphs {
    let style = extract_docx_pstyle(paragraph)
    let heading_opt = parse_heading_style_level(style)
    let chunks : Array[String] = []

    if has_tag_open_ci(paragraph, "w:hyperlink") {
      let lower_p = to_lower_str(paragraph)
      let open_needle = "<w:hyperlink"
      let close_needle = "</w:hyperlink>"
      let mut cursor = 0
      let mut hit = index_of_from(lower_p, open_needle, 0)
      let parts : Array[String] = []
      let plen = paragraph.length()
      while hit >= 0 {
        let after = hit + open_needle.length()
        if after < plen && !is_ascii_word(code_at(lower_p, after)) {
          let gt = index_of_char_from(paragraph, 0x3E, after)
          if gt < 0 {
            break
          }
          let close_pos = index_of_from(lower_p, close_needle, gt + 1)
          if close_pos < 0 {
            break
          }
          parts.push(plain_runs_docx(substr(paragraph, cursor, hit)))
          let open_tag = substr(paragraph, hit, gt + 1)
          let r_id = extract_attr(open_tag, "r:id")
          let id = if r_id.length() > 0 {
            r_id
          } else {
            extract_attr(open_tag, "id")
          }
          let href = match rels.get(id) {
            Some(target) => target
            None => id
          }
          let run_label = plain_runs_docx(substr(paragraph, gt + 1, close_pos))
          let label = if run_label.length() > 0 { run_label } else { href }
          parts.push(
            if href.length() > 0 { "[\{label}](\{href})" } else { label },
          )
          cursor = close_pos + close_needle.length()
          hit = index_of_from(lower_p, open_needle, cursor)
        } else {
          hit = index_of_from(lower_p, open_needle, after)
        }
      }
      parts.push(plain_runs_docx(slice_from(paragraph, cursor)))
      chunks.push(join_strs(parts, ""))
    } else {
      let lower_p = to_lower_str(paragraph)
      let plen = paragraph.length()
      let mut i = 0
      while i < plen {
        let lt = index_of_char_from(lower_p, 0x3C, i)
        if lt < 0 {
          break
        }
        if starts_with_at(lower_p, "a:blip", lt + 1) &&
          lt + 7 < plen &&
          !is_ascii_word(code_at(lower_p, lt + 7)) {
          let gt = index_of_char_from(paragraph, 0x3E, lt + 7)
          if gt < 0 {
            break
          }
          let open_tag = substr(paragraph, lt, gt + 1)
          let id = extract_attr(open_tag, "r:embed")
          let rel = match rels.get(id) {
            Some(r) => r
            None => ""
          }
          let file_name = basename_posix(rel)
          let mut listed = ""
          if id.length() > 0 {
            for item in media_paths {
              if contains_str(item, id) {
                listed = item
                break
              }
            }
          }
          if listed.length() == 0 && file_name.length() > 0 {
            let slash_fn = "/" + file_name
            for item in media_paths {
              if ends_with_str(item, slash_fn) || ends_with_str(item, file_name) {
                listed = item
                break
              }
            }
          }
          let target = if listed.length() > 0 { listed } else { rel }
          let path = if target.length() > 0 {
            docx_media_href(target, prefix, page_dir)
          } else {
            ""
          }
          let raw_name = basename_posix(path)
          let name = if raw_name.length() > 0 { raw_name } else { "image" }
          chunks.push(if path.length() > 0 { "![\{name}](\{path})" } else { "" })
          i = gt + 1
          continue
        } else if starts_with_at(lower_p, "w:t", lt + 1) &&
          lt + 4 < plen &&
          !is_ascii_word(code_at(lower_p, lt + 4)) {
          let gt = index_of_char_from(paragraph, 0x3E, lt + 4)
          if gt < 0 {
            break
          }
          let close_pos = index_of_from(lower_p, "</w:t>", gt + 1)
          if close_pos < 0 {
            break
          }
          chunks.push(decode_entities(substr(paragraph, gt + 1, close_pos)))
          i = close_pos + 6
          continue
        }
        i = lt + 1
      }
    }

    let mut line = collapse_js_ws_trimmed(join_strs(chunks, ""))
    if line.length() == 0 {
      continue
    }
    let is_num = has_tag_open_ci(paragraph, "w:numpr")
    match heading_opt {
      Some(lvl) => line = repeat_str("#", lvl) + " " + line
      None => if is_num { line = "- " + line }
    }
    lines.push(line)
  }

  for table in tables {
    let rows : Array[Array[String]] = []
    for tr_inner in collect_paired_tag_inners_ci(table, "w:tr") {
      let row_cells : Array[String] = []
      for tc_inner in collect_paired_tag_inners_ci(tr_inner, "w:tc") {
        row_cells.push(xml_text_collapsed(tc_inner))
      }
      rows.push(row_cells)
    }
    if rows.length() == 0 {
      continue
    }
    let table_md = format_padded_md_table(rows)
    if table_md.length() > 0 {
      lines.push(table_md)
    }
  }

  trim_js(join_strs(lines, "\n\n"))
}

///|
fn is_generic_doc_ext(path : String) -> Bool {
  ends_with_ci(path, ".md") ||
  ends_with_ci(path, ".markdown") ||
  ends_with_ci(path, ".txt") ||
  ends_with_ci(path, ".html") ||
  ends_with_ci(path, ".htm") ||
  ends_with_ci(path, ".csv")
}

///|
fn strip_generic_doc_ext(path : String) -> String {
  for ext in [".markdown", ".docx", ".html", ".csv", ".txt", ".htm", ".md"] {
    if ends_with_ci(path, ext) {
      return substr(path, 0, path.length() - ext.length())
    }
  }
  path
}

///|
#export_name("parseGenericDocsExportMbt")
pub fn parse_generic_docs_export_mbt(
  files : FixedArray[MbtWorkspaceImportRawFile],
  default_workspace_name : String,
) -> MbtWorkspaceImportResult {
  let entries = visible_knowledge_files(files)
  let expanded : Array[MbtWorkspaceImportRawFile] = []
  let binaries_map : Map[String, Bytes] = Map([])
  let warnings : Array[String] = []

  for file in entries {
    if ends_with_ci(file.path, ".docx") && file.text is None {
      match file.bytes {
        Some(raw_bytes) =>
          match read_zip_stored(raw_bytes) {
            None => {
              warnings.push(
                "\{file.path} is a compressed .docx; pass word/document.xml or an uncompressed zip",
              )
              continue
            }
            Some(unzipped) => {
              let base = substr(file.path, 0, file.path.length() - 5)
              for pair in unzipped {
                let (name, entry_bytes) = pair
                let path = "\{base}/\{name}"
                if ends_with_ci(name, ".xml") || ends_with_ci(name, ".rels") {
                  expanded.push({
                    path,
                    text: Some(@utf8.decode_lossy(entry_bytes[:])),
                    bytes: None,
                  })
                } else if !ends_with_str(name, "/") {
                  binaries_map[path] = entry_bytes
                  expanded.push({ path, text: None, bytes: Some(entry_bytes) })
                }
              }
              continue
            }
          }
        None => ()
      }
    }
    expanded.push(file)
  }

  let drafts : Array[DraftPage] = []
  let by_path : Map[String, String] = Map([])
  let assets : Array[String] = []
  for k, _ in binaries_map {
    assets.push(k)
  }
  let title_counts : Map[String, Int] = Map([])
  let doc_files : Array[MbtWorkspaceImportRawFile] = []
  let is_doc_idx : FixedArray[Bool] = FixedArray::make(expanded.length(), false)

  for idx = 0; idx < expanded.length(); idx = idx + 1 {
    let file = expanded[idx]
    let ok = is_generic_doc_ext(file.path) ||
      (ends_with_ci(file.path, ".docx") && file.text is Some(_)) ||
      ends_with_ci(file.path, "word/document.xml")
    if ok {
      is_doc_idx[idx] = true
      doc_files.push(file)
    }
  }

  let stems : Map[String, String] = Map([])
  for file in doc_files {
    remember_path(stems, to_lower_str(stem_title(file.path)), file.path)
    remember_path(stems, to_lower_str(file.path), file.path)
    remember_path(
      stems,
      to_lower_str(strip_generic_doc_ext(file.path)),
      file.path,
    )
  }

  for file in doc_files {
    let mut body = match file.text {
      Some(t) => t
      None => ""
    }
    let mut title = stem_title(file.path)
    if ends_with_ci(file.path, ".csv") {
      let raw_rows = parse_csv_rows(body)
      let rows : Array[Array[String]] = []
      for row in raw_rows {
        let escaped_row : Array[String] = []
        for cell in row {
          escaped_row.push(escape_docs_csv_cell(cell))
        }
        rows.push(escaped_row)
      }
      if rows.length() > 0 {
        body = format_padded_md_table(rows)
      }
    } else if ends_with_ci(file.path, ".html") ||
      ends_with_ci(file.path, ".htm") {
      let h1s = extract_xml_tag_contents(body, "h1")
      if h1s.length() > 0 {
        let h1_text = trim_js(decode_entities(strip_html_tags(h1s[0])))
        if h1_text.length() > 0 {
          title = h1_text
        }
      }
      body = convert_html_to_markdown(body)
    } else if ends_with_ci(file.path, "document.xml") {
      let mut rels_text = ""
      for item in expanded {
        if ends_with_str(item.path, "word/_rels/document.xml.rels") {
          match item.text {
            Some(t) => {
              rels_text = t
              break
            }
            None => ()
          }
        }
      }
      let media : Array[String] = []
      for p, _ in binaries_map {
        if contains_str(p, "/word/media/") {
          media.push(p)
        }
      }
      let docx_page = if ends_with_ci(file.path, "/word/document.xml") {
        substr(file.path, 0, file.path.length() - 18) + ".docx"
      } else {
        file.path
      }
      body = parse_docx_xml_to_markdown_mbt(
        body,
        rels_text,
        dirname_posix(file.path),
        dirname_posix(docx_page),
        FixedArray::from_array(media),
      )
      match extract_first_markdown_h1_opt(body) {
        Some(h) => title = h.title
        None => ()
      }
    } else if ends_with_ci(file.path, ".docx") {
      match extract_first_markdown_h1_opt(body) {
        Some(h) => title = h.title
        None => ()
      }
    } else if is_md_path(file.path) {
      let (fm_title, fm_body) = parse_frontmatter_knowledge(body)
      match fm_title {
        Some(t) => if t.length() > 0 { title = t }
        None => ()
      }
      body = prefer_frontmatter_title(
        fm_title,
        rewrite_wikilinks(fm_body, stems, file.path),
      )
    }

    let raw_dir = dirname_posix(file.path)
    let clean_dir = if ends_with_str(raw_dir, "/word") {
      substr(raw_dir, 0, raw_dir.length() - 5)
    } else {
      raw_dir
    }
    let parent = ensure_knowledge_folders("docs:", drafts, by_path, clean_dir)
    let title_key = to_lower_str(title)
    let seen = match title_counts.get(title_key) {
      Some(n) => n
      None => 0
    }
    title_counts[title_key] = seen + 1
    let unique_title = if seen == 0 { title } else { "\{title} (\{seen + 1})" }
    drafts.push({
      source_key: "docs:\{file.path}",
      parent_source_key: parent,
      export_path: file.path,
      title: unique_title,
      raw_body: trim_js(body),
      source_kind: "page",
      alias_paths: [file.path, stem_title(file.path)],
    })
    for img_target in extract_markdown_image_targets(body) {
      if !contains_str(img_target, "://") {
        assets.push(img_target)
      }
    }
  }

  for idx = 0; idx < expanded.length(); idx = idx + 1 {
    let file = expanded[idx]
    if file.bytes is Some(_) &&
      !binaries_map.contains(file.path) &&
      !is_doc_idx[idx] {
      assets.push(file.path)
    }
  }

  let binaries : Array[MbtWorkspaceImportBinary] = []
  for p, b in binaries_map {
    binaries.push({ path: p, bytes: b })
  }
  finish_knowledge_import(
    default_workspace_name,
    drafts,
    assets,
    binaries,
    warnings,
  )
}
