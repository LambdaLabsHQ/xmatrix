///|
priv struct AssetLookup {
  asset_paths : Array[String]
  by_lower_path : Map[String, String]
  by_lower_base : Map[String, Array[String]]
}

///|
priv struct NormalizedChatMessage {
  id : String
  author : String
  text : String
  timestamp_ms : Double
  timestamp_label : String
  parent_id : String?
  attachments : Array[String]
  order_index : Int
}

///|
priv struct ParsedJsonFileEntry {
  clean : String
  dir : String
  parsed_items : Array[Json]
}

///|
priv struct SlackChannelMeta {
  id : String
  name : String
  topic : String
  purpose : String
}

///|
priv struct SlackChannelBucket {
  dir : String
  files : Array[(String, String)]
}

///|
priv struct RaftHistoryBucket {
  dir : String
  container_id : String
  container_title : String
  raw_messages : Array[Map[String, Json]]
  mut paginated : Bool
}

///|
priv struct RaftThreadBucket {
  mut title : String
  msgs : Array[Json]
}

///|
fn is_non_binary_workspace_ext(path : String) -> Bool {
  for ext in [
    ".sqlite-wal", ".sqlite-shm", ".markdown", ".sqlite3", ".ndjson", ".sqlite",
    ".jsonl", ".json", ".csv", ".tsv", ".txt", ".md", ".db",
  ] {
    if ends_with_ci(path, ext) {
      return true
    }
  }
  false
}

///|
fn is_binary_asset_file(file : MbtWorkspaceImportRawFile) -> Bool {
  file.bytes is Some(_) && !is_non_binary_workspace_ext(file.path)
}

///|
fn is_workspace_image_ext(path : String) -> Bool {
  ends_with_ci(path, ".png") ||
  ends_with_ci(path, ".jpg") ||
  ends_with_ci(path, ".jpeg") ||
  ends_with_ci(path, ".gif") ||
  ends_with_ci(path, ".webp") ||
  ends_with_ci(path, ".svg") ||
  ends_with_ci(path, ".bmp") ||
  ends_with_ci(path, ".avif")
}

///|
fn is_json_ext(path : String) -> Bool {
  ends_with_ci(path, ".json") ||
  ends_with_ci(path, ".jsonl") ||
  ends_with_ci(path, ".ndjson")
}

///|
fn strip_json_ext(path : String) -> String {
  if ends_with_ci(path, ".ndjson") {
    substr(path, 0, path.length() - 7)
  } else if ends_with_ci(path, ".jsonl") {
    substr(path, 0, path.length() - 6)
  } else if ends_with_ci(path, ".json") {
    substr(path, 0, path.length() - 5)
  } else {
    path
  }
}

///|
fn build_asset_lookup(
  files : FixedArray[MbtWorkspaceImportRawFile],
) -> AssetLookup {
  let raw_paths : Array[String] = []
  let by_lower_path : Map[String, String] = Map([])
  let by_lower_base : Map[String, Array[String]] = Map([])
  for file in files {
    if !is_binary_asset_file(file) {
      continue
    }
    let clean = normalize_posix_path(file.path)
    if clean.length() == 0 {
      continue
    }
    raw_paths.push(clean)
    by_lower_path[to_lower_str(clean)] = clean
    let base = to_lower_str(basename_posix(clean))
    match by_lower_base.get(base) {
      Some(list) => list.push(clean)
      None => by_lower_base[base] = [clean]
    }
  }
  { asset_paths: dedup_sorted(raw_paths), by_lower_path, by_lower_base }
}

///|
fn resolve_local_asset_path(
  hint : String,
  lookup : AssetLookup,
  preferred_dir : String,
) -> String? {
  let without_scheme = if starts_with_ci_at(hint, "file://", 0) {
    slice_from(hint, 7)
  } else {
    hint
  }
  let cleaned = normalize_posix_path(without_scheme)
  if cleaned.length() == 0 {
    return None
  }
  let lower_cleaned = to_lower_str(cleaned)
  match lookup.by_lower_path.get(lower_cleaned) {
    Some(direct) => return Some(direct)
    None => ()
  }
  if preferred_dir.length() > 0 {
    let combined = normalize_posix_path("\{preferred_dir}/\{cleaned}")
    match lookup.by_lower_path.get(to_lower_str(combined)) {
      Some(rel_hit) => return Some(rel_hit)
      None => ()
    }
  }
  let base = to_lower_str(basename_posix(cleaned))
  match lookup.by_lower_base.get(base) {
    None => None
    Some(matches) =>
      if matches.length() == 0 {
        None
      } else if matches.length() == 1 {
        Some(matches[0])
      } else if contains_str(cleaned, "/") {
        let suffix = "/" + lower_cleaned
        let suffix_matches : Array[String] = []
        for candidate in matches {
          if ends_with_str(to_lower_str(candidate), suffix) {
            suffix_matches.push(candidate)
          }
        }
        if suffix_matches.length() == 1 {
          Some(suffix_matches[0])
        } else {
          None
        }
      } else {
        None
      }
  }
}

///|
fn resolve_asset_by_id_hint(
  id_hint : String,
  name : String,
  lookup : AssetLookup,
) -> String? {
  let id_lower = to_lower_str(id_hint)
  let base_lower = to_lower_str(basename_posix(name))
  let exact_segment : Array[String] = []
  let mid_seg = "/\{id_lower}/"
  let start_seg = "\{id_lower}/"
  for candidate in lookup.asset_paths {
    let lower = to_lower_str(candidate)
    if contains_str(lower, mid_seg) ||
      starts_with_str(lower, start_seg) ||
      contains_str(basename_posix(lower), id_lower) {
      exact_segment.push(candidate)
    }
  }
  let pool : Array[String] = if exact_segment.length() > 0 {
    exact_segment
  } else {
    let fallback : Array[String] = []
    for candidate in lookup.asset_paths {
      if contains_str(to_lower_str(candidate), id_lower) {
        fallback.push(candidate)
      }
    }
    fallback
  }
  if pool.length() == 1 {
    return Some(pool[0])
  }
  if pool.length() > 1 && base_lower.length() > 0 {
    let named : Array[String] = []
    for candidate in pool {
      if to_lower_str(basename_posix(candidate)) == base_lower {
        named.push(candidate)
      }
    }
    if named.length() == 1 {
      return Some(named[0])
    }
  }
  None
}

///|
fn format_attachment_markdown(
  raw : Json,
  page_dir : String,
  lookup : AssetLookup,
) -> Array[String] {
  let list = match as_json_array(raw) {
    Some(arr) => arr
    None => return []
  }
  let lines : Array[String] = []
  for item in list {
    match item {
      String(s) => {
        let local_opt = resolve_local_asset_path(s, lookup, page_dir)
        let target = match local_opt {
          Some(loc) => relative_posix_or_to(page_dir, loc)
          None => s
        }
        let raw_name = basename_posix(
          match local_opt {
            Some(loc) => loc
            None => s
          },
        )
        let name = if raw_name.length() > 0 { raw_name } else { "attachment" }
        let is_img = is_workspace_image_ext(name)
        lines.push(
          if is_img { "![\{name}](\{target})" } else { "[\{name}](\{target})" },
        )
      }
      Object(rec) => {
        let raw_name = first_string(
          Some(rec),
          ["name", "title", "filename", "fileName", "original_name"],
        )
        let name = if raw_name.length() > 0 { raw_name } else { "attachment" }
        let path_hint = first_string(
          Some(rec),
          [
            "local_path", "localPath", "path", "file_path", "filePath", "storagePath",
            "relativePath",
          ],
        )
        let id_hint = first_string(
          Some(rec),
          ["id", "file_id", "attachmentId"],
        )
        let url = first_string(
          Some(rec),
          ["url_private_download", "url_private", "permalink", "url", "href"],
        )
        let local_opt : String? = if path_hint.length() > 0 {
          match resolve_local_asset_path(path_hint, lookup, page_dir) {
            Some(h) => Some(h)
            None =>
              if id_hint.length() > 0 {
                match resolve_asset_by_id_hint(id_hint, name, lookup) {
                  Some(h) => Some(h)
                  None => resolve_local_asset_path(name, lookup, page_dir)
                }
              } else {
                resolve_local_asset_path(name, lookup, page_dir)
              }
          }
        } else if id_hint.length() > 0 {
          match resolve_asset_by_id_hint(id_hint, name, lookup) {
            Some(h) => Some(h)
            None => resolve_local_asset_path(name, lookup, page_dir)
          }
        } else {
          resolve_local_asset_path(name, lookup, page_dir)
        }
        let target = match local_opt {
          Some(loc) => relative_posix_or_to(page_dir, loc)
          None => url
        }
        let ext_check = match local_opt {
          Some(loc) => loc
          None => name
        }
        let is_img = is_workspace_image_ext(ext_check)
        if target.length() > 0 {
          lines.push(
            if is_img && local_opt is Some(_) {
              "![\{name}](\{target})"
            } else {
              "[\{name}](\{target})"
            },
          )
        } else {
          lines.push("Attachment: \{name}")
        }
      }
      _ => ()
    }
  }
  lines
}

///|
fn claim_source_key(used : Map[String, Bool], base : String) -> String {
  let mut key = base
  let mut suffix = 2
  while used.contains(key) {
    key = "\{base}#\{suffix}"
    suffix = suffix + 1
  }
  used[key] = true
  key
}

///|
fn finalize_workspace_import(
  source_id : String,
  workspace_name : String,
  drafts : Array[DraftPage],
  asset_paths : Array[String],
  warnings : Array[String],
) -> MbtWorkspaceImportResult {
  let used_keys : Map[String, Bool] = Map([])
  let pages : Array[MbtWorkspaceImportPage] = []
  for draft in drafts {
    let source_key = claim_source_key(used_keys, draft.source_key)
    let lower_aliases : Array[String] = []
    for a in draft.alias_paths {
      lower_aliases.push(to_lower_str(a))
    }
    pages.push({
      sourceKey: source_key,
      parentSourceKey: draft.parent_source_key,
      exportPath: draft.export_path,
      title: safe_title(draft.title, "Untitled"),
      rawBody: trim_js(draft.raw_body),
      sourceKind: draft.source_kind,
      aliasPaths: FixedArray::from_array(dedup_preserve_order(lower_aliases)),
    })
  }
  {
    workspaceName: safe_title(workspace_name, "\{source_id} Workspace"),
    pages: FixedArray::from_array(pages),
    assetPaths: FixedArray::from_array(dedup_sorted(asset_paths)),
    extractedBinaries: [],
    warnings: FixedArray::from_array(warnings),
  }
}

///|
fn ensure_workspace_folder(
  prefix : String,
  by_lower : Map[String, String],
  drafts : Array[DraftPage],
  folder_path : String,
) -> String? {
  let clean = normalize_posix_path(folder_path)
  if clean.length() == 0 {
    return None
  }
  let lower = to_lower_str(clean)
  match by_lower.get(lower) {
    Some(existing) => return Some(existing)
    None => ()
  }
  let parent_key = ensure_workspace_folder(
    prefix,
    by_lower,
    drafts,
    dirname_posix(clean),
  )
  let source_key = "\{prefix}:folder:\{lower}"
  by_lower[lower] = source_key
  drafts.push({
    source_key,
    parent_source_key: parent_key,
    export_path: "\{clean}/index.md",
    title: basename_posix(clean),
    raw_body: "",
    source_kind: "folder",
    alias_paths: [clean],
  })
  Some(source_key)
}

///|
fn ensure_workspace_group(
  prefix : String,
  group_keys : Map[String, String],
  drafts : Array[DraftPage],
  group_name : String,
  parent_key : String?,
) -> String? {
  let clean = trim_js(group_name)
  if clean.length() == 0 {
    return parent_key
  }
  let p_str = match parent_key {
    Some(pk) => pk
    None => ""
  }
  let key = "\{p_str}:\{to_lower_str(clean)}"
  match group_keys.get(key) {
    Some(existing) => return Some(existing)
    None => ()
  }
  let source_key = "\{prefix}:group:\{key}"
  group_keys[key] = source_key
  drafts.push({
    source_key,
    parent_source_key: parent_key,
    export_path: "\{clean}/index.md",
    title: clean,
    raw_body: "",
    source_kind: "folder",
    alias_paths: [],
  })
  Some(source_key)
}

///|
fn parse_workspace_md_frontmatter(body : String) -> (Bool, String, String) {
  let yaml_start = if starts_with_str(body, "---\r\n") {
    5
  } else if starts_with_str(body, "---\n") {
    4
  } else {
    -1
  }
  if yaml_start < 0 {
    return (false, "", body)
  }
  // Match `/^---\r?\n([\s\S]*?)\r?\n---\r?\n?/u`
  let hit = if starts_with_str(slice_from(body, yaml_start), "\r\n---") {
    yaml_start + 1
  } else if starts_with_str(slice_from(body, yaml_start), "\n---") {
    yaml_start
  } else {
    index_of_from(body, "\n---", yaml_start)
  }
  if hit < 0 {
    return (false, "", body)
  }
  let yaml_end = if hit > yaml_start && code_at(body, hit - 1) == 0x0D {
    hit - 1
  } else {
    hit
  }
  let yaml = substr(body, yaml_start, yaml_end)
  let mut rest_pos = hit + 4
  if rest_pos < body.length() && code_at(body, rest_pos) == 0x0D {
    rest_pos = rest_pos + 1
  }
  if rest_pos < body.length() && code_at(body, rest_pos) == 0x0A {
    rest_pos = rest_pos + 1
  }
  (true, yaml, slice_from(body, rest_pos))
}

///|
fn append_markdown_files_as_pages(
  prefix : String,
  files : FixedArray[MbtWorkspaceImportRawFile],
  drafts : Array[DraftPage],
  folder_by_lower : Map[String, String],
) -> Unit {
  let md_files : Array[(String, String)] = []
  for f in files {
    if is_md_path(f.path) {
      match f.text {
        Some(t) => md_files.push((f.path, t))
        None => ()
      }
    }
  }
  md_files.sort_by(fn(a, b) { compare_locale_like(a.0, b.0) })
  for entry in md_files {
    let (raw_path, raw_text) = entry
    let clean = normalize_posix_path(raw_path)
    let dir = dirname_posix(clean)
    let parent_source_key = ensure_workspace_folder(
      prefix, folder_by_lower, drafts, dir,
    )
    let mut body = if raw_text.length() > 0 && code_at(raw_text, 0) == 0xFEFF {
      slice_from(raw_text, 1)
    } else {
      raw_text
    }
    let mut title = strip_md_ext(basename_posix(clean))
    let (has_fm, yaml, after_fm) = parse_workspace_md_frontmatter(body)
    if has_fm {
      match extract_frontmatter_title_opt(yaml) {
        Some(fm_title) => title = fm_title
        None => ()
      }
      body = after_fm
    } else {
      match extract_first_markdown_h1_opt(body) {
        Some(h1) => {
          title = h1.title
          body = h1.withoutLine
        }
        None => ()
      }
    }
    drafts.push({
      source_key: "\{prefix}:md:\{to_lower_str(clean)}",
      parent_source_key,
      export_path: clean,
      title,
      raw_body: trim_js(body),
      source_kind: "page",
      alias_paths: [clean],
    })
  }
}

///|
fn sorted_json_text_files(
  files : FixedArray[MbtWorkspaceImportRawFile],
) -> Array[(String, String)] {
  let out : Array[(String, String)] = []
  for f in files {
    if is_json_ext(f.path) {
      match f.text {
        Some(t) => out.push((f.path, t))
        None => ()
      }
    }
  }
  out.sort_by(fn(a, b) { compare_locale_like(a.0, b.0) })
  out
}

///|
fn sorted_csv_text_files(
  files : FixedArray[MbtWorkspaceImportRawFile],
) -> Array[(String, String)] {
  let out : Array[(String, String)] = []
  for f in files {
    if ends_with_ci(f.path, ".csv") {
      match f.text {
        Some(t) => out.push((f.path, t))
        None => ()
      }
    }
  }
  out.sort_by(fn(a, b) { compare_locale_like(a.0, b.0) })
  out
}

///|
fn parsed_json_files(
  files : FixedArray[MbtWorkspaceImportRawFile],
) -> Array[ParsedJsonFileEntry] {
  let out : Array[ParsedJsonFileEntry] = []
  for pair in sorted_json_text_files(files) {
    let clean = normalize_posix_path(pair.0)
    out.push({
      clean,
      dir: dirname_posix(clean),
      parsed_items: parse_json_or_jsonl(pair.1),
    })
  }
  out
}

///|
fn compare_chat_messages(
  a : NormalizedChatMessage,
  b : NormalizedChatMessage,
) -> Int {
  if a.timestamp_ms < b.timestamp_ms {
    -1
  } else if a.timestamp_ms > b.timestamp_ms {
    1
  } else if a.order_index < b.order_index {
    -1
  } else if a.order_index > b.order_index {
    1
  } else {
    0
  }
}

///|
fn emit_threaded_message(
  msg : NormalizedChatMessage,
  quote_prefix : String,
  replies_by_parent : Map[String, Array[NormalizedChatMessage]],
  sections : Array[String],
) -> Unit {
  let header = if msg.timestamp_label.length() > 0 {
    "**\{msg.author}** (\{msg.timestamp_label})"
  } else {
    "**\{msg.author}**"
  }
  let lines : Array[String] = ["\{quote_prefix}\{header}"]
  if msg.text.length() > 0 {
    for line in split_lines(msg.text) {
      lines.push("\{quote_prefix}\{line}")
    }
  }
  for att in msg.attachments {
    lines.push("\{quote_prefix}\{att}")
  }
  sections.push(join_strs(lines, "\n"))
  if msg.id.length() > 0 {
    match replies_by_parent.get(msg.id) {
      Some(children) =>
        if children.length() > 0 {
          children.sort_by(compare_chat_messages)
          let next_prefix = if quote_prefix.length() > 0 {
            "\{quote_prefix}> "
          } else {
            "> "
          }
          for child in children {
            emit_threaded_message(
              child, next_prefix, replies_by_parent, sections,
            )
          }
        }
      None => ()
    }
  }
}

///|
fn render_threaded_timeline_markdown(
  messages : Array[NormalizedChatMessage],
) -> String {
  let ordered : Array[NormalizedChatMessage] = []
  for m in messages {
    ordered.push(m)
  }
  ordered.sort_by(compare_chat_messages)
  let by_id : Map[String, Bool] = Map([])
  for msg in ordered {
    if msg.id.length() > 0 {
      by_id[msg.id] = true
    }
  }
  let replies_by_parent : Map[String, Array[NormalizedChatMessage]] = Map([])
  let roots : Array[NormalizedChatMessage] = []
  for msg in ordered {
    match msg.parent_id {
      Some(pid) =>
        if pid.length() > 0 && pid != msg.id && by_id.contains(pid) {
          match replies_by_parent.get(pid) {
            Some(bucket) => bucket.push(msg)
            None => replies_by_parent[pid] = [msg]
          }
        } else {
          roots.push(msg)
        }
      None => roots.push(msg)
    }
  }
  let sections : Array[String] = []
  for root in roots {
    emit_threaded_message(root, "", replies_by_parent, sections)
  }
  join_strs(sections, "\n\n")
}

///|
fn is_upper_alnum_str(s : String) -> Bool {
  if s.length() == 0 {
    return false
  }
  for i = 0; i < s.length(); i = i + 1 {
    let c = code_at(s, i)
    if !((c >= 0x41 && c <= 0x5A) || (c >= 0x30 && c <= 0x39)) {
      return false
    }
  }
  true
}

///|
fn decode_slack_entities_single_pass(text : String) -> String {
  if index_of_char_from(text, 0x26, 0) < 0 {
    return text
  }
  let len = text.length()
  let buf = StringBuilder()
  let mut cursor = 0
  let mut i = 0
  while i < len {
    if code_at(text, i) == 0x26 {
      if starts_with_at(text, "amp;", i + 1) {
        if i > cursor {
          buf.write_string(substr(text, cursor, i))
        }
        buf.write_char('&')
        cursor = i + 5
        i = cursor
        continue
      } else if starts_with_at(text, "lt;", i + 1) {
        if i > cursor {
          buf.write_string(substr(text, cursor, i))
        }
        buf.write_char('<')
        cursor = i + 4
        i = cursor
        continue
      } else if starts_with_at(text, "gt;", i + 1) {
        if i > cursor {
          buf.write_string(substr(text, cursor, i))
        }
        buf.write_char('>')
        cursor = i + 4
        i = cursor
        continue
      }
    }
    i = i + 1
  }
  if cursor == 0 {
    text
  } else {
    if cursor < len {
      buf.write_string(slice_from(text, cursor))
    }
    buf.to_string()
  }
}

///|
fn format_slack_mrkdwn(
  text : String,
  user_name_by_id : Map[String, String],
  channel_link_by_id : Map[String, (String, String)],
) -> String {
  let replaced_angles = if index_of_char_from(text, 0x3C, 0) < 0 {
    text
  } else {
    let len = text.length()
    let buf = StringBuilder()
    let mut cursor = 0
    let mut i = 0
    while i < len {
      let lt = index_of_char_from(text, 0x3C, i)
      if lt < 0 {
        break
      }
      let gt = index_of_char_from(text, 0x3E, lt + 1)
      if gt < 0 {
        break
      }
      let inner = substr(text, lt + 1, gt)
      // Ensure no nested `<` inside token
      let nested_lt = index_of_char_from(inner, 0x3C, 0)
      if nested_lt >= 0 {
        i = lt + 1 + nested_lt
        continue
      }
      let mut repl_opt : String? = None
      if starts_with_str(inner, "!") {
        let pipe = index_of_char_from(inner, 0x7C, 1)
        let tag = if pipe >= 0 {
          substr(inner, 1, pipe)
        } else {
          slice_from(inner, 1)
        }
        if (tag == "here" || tag == "channel" || tag == "everyone") &&
          (pipe < 0 || pipe + 1 < inner.length()) {
          repl_opt = Some("@\{tag}")
        }
      } else if starts_with_str(inner, "@") {
        let pipe = index_of_char_from(inner, 0x7C, 1)
        let id = if pipe >= 0 {
          substr(inner, 1, pipe)
        } else {
          slice_from(inner, 1)
        }
        let label = if pipe >= 0 { slice_from(inner, pipe + 1) } else { "" }
        if is_upper_alnum_str(id) && (pipe < 0 || label.length() > 0) {
          let resolved = match user_name_by_id.get(id) {
            Some(u) => if u.length() > 0 { u } else if label.length() > 0 { label } else { id }
            None => if label.length() > 0 { label } else { id }
          }
          repl_opt = Some("@\{resolved}")
        }
      } else if starts_with_str(inner, "#") {
        let pipe = index_of_char_from(inner, 0x7C, 1)
        let id = if pipe >= 0 {
          substr(inner, 1, pipe)
        } else {
          slice_from(inner, 1)
        }
        let label = if pipe >= 0 { slice_from(inner, pipe + 1) } else { "" }
        if is_upper_alnum_str(id) && (pipe < 0 || label.length() > 0) {
          match channel_link_by_id.get(id) {
            Some((ch_name, rel_path)) => {
              let disp = if label.length() > 0 { label } else { ch_name }
              repl_opt = Some("[#\{disp}](\{rel_path})")
            }
            None => {
              let disp = if label.length() > 0 { label } else { id }
              repl_opt = Some("#\{disp}")
            }
          }
        }
      } else if starts_with_str(inner, "http://") ||
        starts_with_str(inner, "https://") {
        let pipe = index_of_char_from(inner, 0x7C, 0)
        if pipe >= 0 {
          let url = substr(inner, 0, pipe)
          let label = slice_from(inner, pipe + 1)
          if label.length() > 0 && url.length() > 8 {
            repl_opt = Some("[\{label}](\{url})")
          }
        } else if inner.length() > 8 {
          repl_opt = Some(inner)
        }
      }

      match repl_opt {
        Some(repl) => {
          if lt > cursor {
            buf.write_string(substr(text, cursor, lt))
          }
          buf.write_string(repl)
          cursor = gt + 1
          i = cursor
        }
        None => i = lt + 1
      }
    }
    if cursor == 0 {
      text
    } else {
      if cursor < len {
        buf.write_string(slice_from(text, cursor))
      }
      buf.to_string()
    }
  }
  decode_slack_entities_single_pass(replaced_angles)
}

///|
fn normalize_raft_messages(
  rows : Array[Json],
  page_dir : String,
  lookup : AssetLookup,
) -> Array[NormalizedChatMessage] {
  let out : Array[NormalizedChatMessage] = []
  let seen : Map[String, Bool] = Map([])
  let mut idx = 0
  for raw in rows {
    let rec = match as_json_object(raw) {
      Some(m) => m
      None => continue
    }
    let sender_rec = match as_json_object(json_get(Some(rec), "sender")) {
      Some(s) => Some(s)
      None => as_json_object(json_get(Some(rec), "author"))
    }
    let mut author = first_string(sender_rec, ["name", "displayName", "handle"])
    if author.length() == 0 {
      author = first_string(
        Some(rec),
        ["senderName", "sender_name", "authorName"],
      )
    }
    if author.length() == 0 {
      author = first_string(sender_rec, ["id"])
    }
    if author.length() == 0 {
      author = first_string(Some(rec), ["sender", "author", "role"])
    }
    if author.length() == 0 {
      author = "Unknown"
    }
    let text = extract_text_content(
      json_first_present(Some(rec), ["text", "content", "body", "markdown"]),
    )
    let id = first_string(Some(rec), ["id", "messageId", "message_id"])
    let thread_rec = as_json_object(json_get(Some(rec), "thread"))
    let mut pid_str = first_string(
      Some(rec),
      ["replyTo", "reply_to", "parentId", "parent_id", "parentMessageId"],
    )
    if pid_str.length() == 0 {
      pid_str = first_string(thread_rec, ["parentMessageId", "rootMessageId"])
    }
    let parent_id : String? = if pid_str.length() > 0 {
      Some(pid_str)
    } else {
      None
    }
    let ts_raw = json_first_present(
      Some(rec),
      ["createdAt", "created_at", "timestamp", "ts"],
    )
    let attachments = format_attachment_markdown(
      json_first_present(Some(rec), ["attachments", "files"]),
      page_dir,
      lookup,
    )
    if text.length() == 0 && attachments.length() == 0 {
      continue
    }
    if id.length() > 0 {
      if seen.contains(id) {
        continue
      }
      seen[id] = true
    }
    out.push({
      id,
      author,
      text,
      timestamp_ms: parse_timestamp_ms_json(ts_raw),
      timestamp_label: format_utc_timestamp_json(ts_raw),
      parent_id,
      attachments,
      order_index: idx,
    })
    idx = idx + 1
  }
  out
}

