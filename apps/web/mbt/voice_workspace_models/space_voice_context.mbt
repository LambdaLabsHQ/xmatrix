///| Voice Space context formatters, realtime token estimator, bounded chunk
/// splitter, live page line differ, open-audience predicates, and fuzzy
/// Page/Channel target resolution.

///|
let max_read_item_chars : Int = 3400

///|
let max_directory_pages : Int = 100

///|
let max_directory_channels : Int = 40

///|
let max_live_diff_chars : Int = 3600

///|
let max_tool_result_chars : Int = 6400

///|
#export_name("svcIsOpenVoicePage")
pub fn svc_is_open_voice_page(access_mode : String) -> Bool {
  access_mode == "open"
}

///|
#export_name("svcIsOpenVoiceChannel")
pub fn svc_is_open_voice_channel(mode : String) -> Bool {
  mode == "open"
}

///|
#export_name("svcEstimateRealtimeTokens")
pub fn svc_estimate_realtime_tokens(text : String) -> Int {
  let len = text.length()
  let mut tokens = 0.0
  let mut i = 0
  while i < len {
    let cu = text.code_unit_at(i).to_int()
    if cu >= 0xD800 && cu <= 0xDBFF && i + 1 < len {
      let lo = text.code_unit_at(i + 1).to_int()
      if lo >= 0xDC00 && lo <= 0xDFFF {
        tokens += 1.5
        i += 2
        continue
      }
    }
    tokens += if cu > 0x7F { 1.5 } else { 0.35 }
    i += 1
  }
  tokens.ceil().to_int()
}

///|
#export_name("svcToMessageEntryJson")
pub fn svc_to_message_entry_json(
  msg_json : String,
  include_author_user_id : Bool,
  is_activity : Bool,
) -> String {
  let msg = match vw_parse_sentinel(msg_json) {
    Some(v) =>
      match vw_as_obj(v) {
        Some(o) => o
        None => return "null"
      }
    None => return "null"
  }
  let body = vw_trim(vw_get_str(msg, "body").unwrap_or(""))
  if body.length() == 0 {
    return "null"
  }
  let from_obj = vw_get_obj(msg, "from")
  let from_label = match from_obj {
    Some(f) => vw_get_str(f, "label").unwrap_or("")
    None => ""
  }
  let from_agent = match from_obj {
    Some(f) => vw_get_str(f, "agentName").unwrap_or("")
    None => ""
  }
  let from_kind = match from_obj {
    Some(f) => vw_get_str(f, "kind").unwrap_or("")
    None => ""
  }
  let raw_author = if from_label.length() > 0 {
    from_label
  } else if from_agent.length() > 0 {
    from_agent
  } else if from_kind.length() > 0 {
    from_kind
  } else {
    "member"
  }
  let author = vw_trim(raw_author)

  let author_user_id : String? = if include_author_user_id && from_kind == "user" {
    match from_obj {
      Some(f) => {
        let uid = vw_get_str(f, "userId").unwrap_or("")
        if uid.length() > 0 {
          Some(uid)
        } else {
          let ident = vw_get_str(f, "identityId").unwrap_or("")
          if vw_starts_with(ident, "user:") {
            Some(vw_slice(ident, 5, ident.length()))
          } else {
            None
          }
        }
      }
      None => None
    }
  } else {
    None
  }

  let msg_id = vw_get_str(msg, "messageId").unwrap_or("")
  let out : Map[String, Json] = Map([])
  out["id"] = Json::string(msg_id)
  match vw_get_num(msg, "sequence") {
    Some(seq) => out["sequence"] = Json::number(seq)
    None => ()
  }
  out["author"] = Json::string(author)
  match author_user_id {
    Some(uid) if uid.length() > 0 => out["authorUserId"] = Json::string(uid)
    _ => ()
  }
  if from_agent.length() > 0 {
    out["agentName"] = Json::string(from_agent)
  }
  match from_obj {
    Some(f) =>
      match vw_get_str(f, "instanceId") {
        Some(iid) if iid.length() > 0 => out["instanceId"] = Json::string(iid)
        _ => ()
      }
    None => ()
  }
  if from_kind.length() > 0 {
    out["kind"] = Json::string(from_kind)
  }
  out["body"] = Json::string(body)
  out["editedAt"] = vw_json_opt_str(vw_get_str(msg, "editedAt"))
  if is_activity {
    out["isActivity"] = Json::boolean(true)
  }
  if vw_starts_with(msg_id, "norn:") {
    out["isNornCard"] = Json::boolean(true)
  }
  Json::object(out).stringify()
}

///|
fn split_into_bounded_blocks(header : String, text : String, max_chars : Int) -> Array[String] {
  let trimmed = vw_trim(text)
  if trimmed.length() == 0 {
    return []
  }
  let raw_limit = max_chars - header.length() - 4
  let limit = if raw_limit > 400 { raw_limit } else { 400 }
  if trimmed.length() <= limit {
    return [header + "\n" + trimmed]
  }
  let chunks : Array[String] = []
  let mut remaining = trimmed
  let mut part = 1
  let min_cut = (limit.to_double() * 0.45).floor().to_int()
  while remaining.length() > 0 {
    let mut cut = if remaining.length() <= limit {
      remaining.length()
    } else {
      vw_last_index_of_cu(remaining, 0x0A, limit)
    }
    if cut < min_cut {
      cut = limit
    }
    let slice = vw_trim(vw_slice(remaining, 0, cut))
    remaining = vw_trim(vw_slice(remaining, cut, remaining.length()))
    if slice.length() > 0 {
      let suffix = if remaining.length() > 0 || part > 1 {
        " (part " + part.to_string() + ")"
      } else {
        ""
      }
      chunks.push(header + suffix + "\n" + slice)
      part += 1
    }
  }
  chunks
}

///|
priv struct DirPage {
  page_id : String
  parent_page_id : String?
  title : String
  position : String
}

///|
fn repeat_indent(times : Int) -> String {
  let buf = StringBuilder()
  for _i = 0; _i < times; _i = _i + 1 {
    buf.write_string("  ")
  }
  buf.to_string()
}

///|
#export_name("svcFormatSpaceDirectoryJson")
pub fn svc_format_space_directory_json(input_json : String) -> String {
  let root = match vw_parse_sentinel(input_json) {
    Some(v) =>
      match vw_as_obj(v) {
        Some(o) => o
        None => return ""
      }
    None => return ""
  }
  let raw_space_name = vw_get_str(root, "spaceName").unwrap_or("")
  let space_name = if raw_space_name.length() > 0 { raw_space_name } else { "Workspace" }
  let lines : Array[String] = ["[xMatrix Space Directory] Space: \"" + space_name + "\""]

  match vw_get_obj(root, "activeSurface") {
    Some(surf) => {
      let sk = vw_get_str(surf, "kind").unwrap_or("space")
      let kind_label = if sk == "channel" {
        "Channel"
      } else if sk == "page" {
        "Page"
      } else {
        "Space overview"
      }
      let title = vw_get_str(surf, "title").unwrap_or("")
      let id = vw_get_str(surf, "id").unwrap_or("")
      lines.push("Current view: " + kind_label + " \"" + title + "\" (id: " + id + ")")
    }
    None => ()
  }

  let pages_raw = vw_get_arr(root, "pages").unwrap_or([])
  let pages : Array[DirPage] = []
  let known_ids : Map[String, Bool] = Map([])
  for item in pages_raw {
    match vw_as_obj(item) {
      Some(m) => {
        let pid = vw_get_str(m, "pageId").unwrap_or("")
        known_ids[pid] = true
        pages.push({
          page_id: pid,
          parent_page_id: vw_get_str(m, "parentPageId"),
          title: vw_get_str(m, "title").unwrap_or(""),
          position: vw_get_str(m, "position").unwrap_or(""),
        })
      }
      None => ()
    }
  }

  if pages.length() > 0 {
    lines.push("Pages (" + pages.length().to_string() + "):")
    let root_children : Array[DirPage] = []
    let children_by_parent : Map[String, Array[DirPage]] = Map([])
    for p in pages {
      match p.parent_page_id {
        Some(ppid) if ppid.length() > 0 && known_ids.contains(ppid) =>
          match children_by_parent.get(ppid) {
            Some(list) => list.push(p)
            None => children_by_parent[ppid] = [p]
          }
        _ => root_children.push(p)
      }
    }
    let sort_pages = fn(list : Array[DirPage]) {
      list.sort_by(fn(a, b) {
        let c = vw_cmp_locale(a.position, b.position)
        if c != 0 { c } else { vw_cmp_locale(a.title, b.title) }
      })
    }
    sort_pages(root_children)
    for _, list in children_by_parent {
      sort_pages(list)
    }
    let mut emitted = 0
    fn visit(list : Array[DirPage], depth : Int) -> Unit {
      for page in list {
        if emitted >= max_directory_pages {
          return
        }
        let d = if depth + 1 < 5 { depth + 1 } else { 5 }
        let title = if page.title.length() > 0 { page.title } else { "Untitled" }
        lines.push(
          repeat_indent(d) +
          "- " +
          vw_compact_text(title, 80) +
          " [page:" +
          page.page_id +
          "]",
        )
        emitted += 1
        match children_by_parent.get(page.page_id) {
          Some(kids) => visit(kids, depth + 1)
          None => ()
        }
      }
    }
    visit(root_children, 0)
    if pages.length() > emitted {
      lines.push("  … (+" + (pages.length() - emitted).to_string() + " more pages)")
    }
  } else {
    lines.push("Pages: (none loaded yet; call [[list_space]] to refresh)")
  }

  let channels_raw = vw_get_arr(root, "channels").unwrap_or([])
  if channels_raw.length() > 0 {
    lines.push("Channels (" + channels_raw.length().to_string() + "):")
    let limit = if channels_raw.length() < max_directory_channels {
      channels_raw.length()
    } else {
      max_directory_channels
    }
    for i = 0; i < limit; i = i + 1 {
      match vw_as_obj(channels_raw[i]) {
        Some(ch) => {
          let id = vw_get_str(ch, "id").unwrap_or("")
          let name = vw_get_str(ch, "name").unwrap_or("")
          let label = if name.length() > 0 { name } else { id }
          let topic = vw_get_str(ch, "topic").unwrap_or("")
          let summary = vw_get_str(ch, "summary").unwrap_or("")
          let note_src = if topic.length() > 0 { topic } else { summary }
          let note = vw_compact_text(note_src, 72)
          let suffix = if note.length() > 0 { " — " + note } else { "" }
          lines.push("  - #" + vw_compact_text(label, 64) + " [channel:" + id + "]" + suffix)
        }
        None => ()
      }
    }
    if channels_raw.length() > max_directory_channels {
      lines.push(
        "  … (+" + (channels_raw.length() - max_directory_channels).to_string() + " more channels)",
      )
    }
  }

  vw_slice(vw_join(lines, "\n"), 0, max_read_item_chars)
}

///|
#export_name("svcFormatChannelContentJson")
pub fn svc_format_channel_content_json(input_json : String) -> FixedArray[String] {
  let root = match vw_parse_sentinel(input_json) {
    Some(v) =>
      match vw_as_obj(v) {
        Some(o) => o
        None => return []
      }
    None => return []
  }
  let msgs_raw = vw_get_arr(root, "messages").unwrap_or([])
  let n = msgs_raw.length()
  if n == 0 {
    return []
  }
  let channel_id = vw_get_str(root, "channelId").unwrap_or("")
  let channel_title = vw_get_str(root, "channelTitle").unwrap_or("")
  let token_budget = vw_get_num(root, "tokenBudget").unwrap_or(2400.0).to_int()
  let max_item_chars = vw_get_num(root, "maxItemChars").unwrap_or(max_read_item_chars.to_double()).to_int()

  let header = "[xMatrix Channel Content] \"" +
    channel_title +
    "\" (channel:" +
    channel_id +
    ", " +
    n.to_string() +
    " messages)"
  let full_blocks : Array[String] = []
  let mut used_tokens = svc_estimate_realtime_tokens(header)
  let mut oldest_included = n

  for i = n - 1; i >= 0; i = i - 1 {
    match vw_as_obj(msgs_raw[i]) {
      Some(m) => {
        let raw_body = vw_get_str(m, "body").unwrap_or("")
        let body = if raw_body.length() <= 2200 {
          raw_body
        } else {
          vw_slice(raw_body, 0, 2199) + "…"
        }
        let seq = match vw_get_num(m, "sequence") {
          Some(s) => s.to_int()
          None => i + 1
        }
        let author = vw_get_str(m, "author").unwrap_or("")
        let edited = match vw_get_str(m, "editedAt") {
          Some(e) if e.length() > 0 => " (edited)"
          _ => ""
        }
        let formatted = "#" + seq.to_string() + " [" + author + "]" + edited + ":\n" + body
        let cost = svc_estimate_realtime_tokens(formatted) + 6
        if full_blocks.length() > 0 && used_tokens + cost > token_budget {
          break
        }
        full_blocks.push(formatted)
        used_tokens += cost
        oldest_included = i
      }
      None => ()
    }
  }
  full_blocks.rev_in_place()

  let sections : Array[String] = []
  if oldest_included > 0 {
    let outline : Array[String] = [
      "Earlier messages overview (1.." +
      oldest_included.to_string() +
      " of " +
      n.to_string() +
      "):",
    ]
    let rem_raw = token_budget - used_tokens
    let remaining_budget = if rem_raw > 250 { rem_raw } else { 250 }
    let mut outline_tokens = svc_estimate_realtime_tokens(outline[0])
    for i = 0; i < oldest_included; i = i + 1 {
      match vw_as_obj(msgs_raw[i]) {
        Some(m) => {
          let seq = match vw_get_num(m, "sequence") {
            Some(s) => s.to_int()
            None => i + 1
          }
          let author = vw_get_str(m, "author").unwrap_or("")
          let raw_body = vw_get_str(m, "body").unwrap_or("")
          let line = "  #" + seq.to_string() + " [" + author + "]: " + vw_compact_text(raw_body, 110)
          let line_cost = svc_estimate_realtime_tokens(line) + 2
          if outline_tokens + line_cost > remaining_budget {
            outline.push(
              "  … (" +
              (oldest_included - i).to_string() +
              " more earlier messages; call [[read_channel:" +
              channel_id +
              "]] if needed)",
            )
            break
          }
          outline.push(line)
          outline_tokens += line_cost
        }
        None => ()
      }
    }
    sections.push(vw_join(outline, "\n"))
  }
  sections.push(vw_join(full_blocks, "\n\n"))
  let blocks = split_into_bounded_blocks(header, vw_join(sections, "\n\n"), max_item_chars)
  FixedArray::makei(blocks.length(), fn(i) { blocks[i] })
}

///|
#export_name("svcFormatPageContent")
pub fn svc_format_page_content(
  page_id : String,
  page_title : String,
  markdown : String,
  token_budget : Int,
  max_item_chars : Int,
) -> FixedArray[String] {
  let trimmed = vw_trim(markdown)
  if trimmed.length() == 0 {
    return []
  }
  let header = "[xMatrix Page Content] \"" + page_title + "\" (page:" + page_id + ")"
  let est = svc_estimate_realtime_tokens(trimmed)
  let bounded = if est > token_budget {
    let denom = if est > 1 { est } else { 1 }
    let raw_approx = (trimmed.length().to_double() *
      (token_budget.to_double() / denom.to_double()) *
      0.92).floor().to_int()
    let approx = if raw_approx > 400 { raw_approx } else { 400 }
    vw_trim(vw_slice(trimmed, 0, approx)) + "\n\n… (page truncated to fit live voice budget)"
  } else {
    trimmed
  }
  let blocks = split_into_bounded_blocks(header, bounded, max_item_chars)
  FixedArray::makei(blocks.length(), fn(i) { blocks[i] })
}

///|
fn split_trimmed_nonempty_lines(s : String) -> Array[String] {
  let out : Array[String] = []
  let len = s.length()
  let mut start = 0
  for i = 0; i <= len; i = i + 1 {
    let at_end = i == len
    let is_nl = !at_end && s.code_unit_at(i).to_int() == 0x0A
    if at_end || is_nl {
      let mut end = i
      if end > start && s.code_unit_at(end - 1).to_int() == 0x0D {
        end -= 1
      }
      let line = vw_trim(vw_slice(s, start, end))
      if line.length() > 0 {
        out.push(line)
      }
      start = i + 1
    }
  }
  out
}

///|
#export_name("svcDiffPageDocument")
pub fn svc_diff_page_document(
  has_previous : Bool,
  previous_text : String,
  next_text : String,
  page_title : String,
) -> String? {
  let next_clean = vw_trim(next_text)
  if next_clean.length() == 0 || !has_previous {
    return None
  }
  let prev_clean = vw_trim(previous_text)
  if prev_clean == next_clean {
    return None
  }
  let prev_set : Map[String, Bool] = Map([])
  for l in split_trimmed_nonempty_lines(prev_clean) {
    prev_set[l] = true
  }
  let added : Array[String] = []
  for l in split_trimmed_nonempty_lines(next_clean) {
    if !prev_set.contains(l) {
      added.push(l)
      if added.length() >= 16 {
        break
      }
    }
  }
  if added.length() == 0 {
    return Some(
      "[Live Page Update] \"" +
      page_title +
      "\": content was shortened or removed (now " +
      next_clean.length().to_string() +
      " chars).",
    )
  }
  let full = "[Live Page Update] \"" + page_title + "\" updated lines:\n" + vw_join(added, "\n")
  Some(vw_slice(full, 0, max_live_diff_chars))
}

///|
fn is_lookup_open_quote(c : Int) -> Bool {
  c == 0x22 ||
  c == 0x27 ||
  c == 0x300C ||
  c == 0x300E ||
  c == 0x300A ||
  c == 0x23 ||
  c == 0x28
}

///|
fn is_lookup_close_quote(c : Int) -> Bool {
  c == 0x22 ||
  c == 0x27 ||
  c == 0x300D ||
  c == 0x300F ||
  c == 0x300B ||
  c == 0x29
}

///|
fn normalize_lookup(raw : String) -> String {
  let trimmed = vw_trim(raw)
  let len = trimmed.length()
  let mut start = 0
  while start < len && is_lookup_open_quote(trimmed.code_unit_at(start).to_int()) {
    start += 1
  }
  let mut end = len
  while end > start && is_lookup_close_quote(trimmed.code_unit_at(end - 1).to_int()) {
    end -= 1
  }
  let stripped = vw_slice(trimmed, start, end)
  let lowered = vw_lower_ascii(stripped)
  let without_prefix = if vw_starts_with(lowered, "page") {
    let mut p = 4
    while p < lowered.length() && vw_is_ws(lowered.code_unit_at(p).to_int()) {
      p += 1
    }
    if p < lowered.length() && lowered.code_unit_at(p).to_int() == 0x3A {
      p += 1
      while p < lowered.length() && vw_is_ws(lowered.code_unit_at(p).to_int()) {
        p += 1
      }
      vw_slice(lowered, p, lowered.length())
    } else {
      lowered
    }
  } else if vw_starts_with(lowered, "channel") {
    let mut p = 7
    while p < lowered.length() && vw_is_ws(lowered.code_unit_at(p).to_int()) {
      p += 1
    }
    if p < lowered.length() && lowered.code_unit_at(p).to_int() == 0x3A {
      p += 1
      while p < lowered.length() && vw_is_ws(lowered.code_unit_at(p).to_int()) {
        p += 1
      }
      vw_slice(lowered, p, lowered.length())
    } else {
      lowered
    }
  } else {
    lowered
  }
  vw_collapse_ws(without_prefix)
}

///|
#export_name("svcResolveVoiceTargetIndex")
pub fn svc_resolve_voice_target_index(
  query : String,
  ids : FixedArray[String],
  names : FixedArray[String],
  strip_hash : Bool,
) -> Int {
  let raw_needle = normalize_lookup(query)
  let needle = if strip_hash && raw_needle.length() > 0 && raw_needle.code_unit_at(0).to_int() == 0x23 {
    vw_slice(raw_needle, 1, raw_needle.length())
  } else {
    raw_needle
  }
  if needle.length() == 0 {
    return -1
  }
  let n = ids.length()
  for i = 0; i < n; i = i + 1 {
    if vw_lower_ascii(ids[i]) == needle {
      return i
    }
  }
  for i = 0; i < n; i = i + 1 {
    if normalize_lookup(names[i]) == needle {
      return i
    }
  }
  for i = 0; i < n; i = i + 1 {
    if vw_contains(normalize_lookup(names[i]), needle) {
      return i
    }
  }
  for i = 0; i < n; i = i + 1 {
    let name = normalize_lookup(names[i])
    if name.length() >= 2 && vw_contains(needle, name) {
      return i
    }
  }
  -1
}

///|
#export_name("svcFormatToolReadResult")
pub fn svc_format_tool_read_result(label : String, blocks : FixedArray[String]) -> String {
  if blocks.length() == 0 {
    return label + ": (empty)"
  }
  let parts : Array[String] = []
  for i = 0; i < blocks.length(); i = i + 1 {
    parts.push(blocks[i])
  }
  vw_slice(label + "\n" + vw_join(parts, "\n\n"), 0, max_tool_result_chars)
}
