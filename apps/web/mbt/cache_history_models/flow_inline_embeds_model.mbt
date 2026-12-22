///| Pure inline-embed reference parsers, URL normalization, cursor-anchor
/// paragraph matching, and deterministic two-pass paragraph embed placement
/// for `flow-inline-embeds-model.ts`.

///|
pub(all) struct MbtExtractedTextEmbedRefs {
  githubKeys : FixedArray[String]
  connectorProviders : FixedArray[String]
  urls : FixedArray[String]
}

///|
pub(all) struct MbtParagraphCursorInfo {
  offset : Int
  hasSourceEnd : Bool
  sourceEnd : Int
  textStart : Int
  textEnd : Int
  plainText : String
}

///|
pub(all) struct MbtParagraphEmbedInput {
  offset : Int
  hasSourceEnd : Bool
  sourceEnd : Int
  paraIndex : Int
  textStart : Int
  textEnd : Int
  plainText : String
  memoryKeys : FixedArray[String]
  pageIds : FixedArray[String]
  githubKeys : FixedArray[String]
  connectorProviders : FixedArray[String]
  urls : FixedArray[String]
}

///|
pub(all) struct MbtParagraphSlotPlan {
  paraIndex : Int
  memoryIndices : FixedArray[Int]
  editIndices : FixedArray[Int]
  githubIndices : FixedArray[Int]
  connectorIndices : FixedArray[Int]
}

///|
pub(all) struct MbtParagraphEmbedPlan {
  slots : FixedArray[MbtParagraphSlotPlan]
  unplacedMemoryIndices : FixedArray[Int]
  unplacedEditIndices : FixedArray[Int]
  unplacedGitHubIndices : FixedArray[Int]
  unplacedConnectorIndices : FixedArray[Int]
}

///|
fn is_ascii_alnum(c : UInt16) -> Bool {
  (c >= 48 && c <= 57) || (c >= 65 && c <= 90) || (c >= 97 && c <= 122)
}

///|
fn is_provider_char(c : UInt16) -> Bool {
  is_ascii_alnum(c) || c == 95 || c == 45
}

///|
fn is_repo_char(c : UInt16) -> Bool {
  is_ascii_alnum(c) || c == 95 || c == 46 || c == 45
}

///|
fn is_valid_provider_id(s : String) -> Bool {
  let len = s.length()
  if len == 0 || len > 64 {
    return false
  }
  if !is_ascii_alnum(s.code_unit_at(0)) {
    return false
  }
  for i = 1; i < len; i = i + 1 {
    if !is_provider_char(s.code_unit_at(i)) {
      return false
    }
  }
  true
}

///|
fn is_external_url_stop(c : UInt16) -> Bool {
  is_ascii_ws(c) ||
  c == 60 ||
  c == 62 ||
  c == 40 ||
  c == 41 ||
  c == 91 ||
  c == 93 ||
  c == 34 ||
  c == 39 ||
  c == 96
}

///|
fn is_trailing_url_punct(c : UInt16) -> Bool {
  c == 46 ||
  c == 44 ||
  c == 59 ||
  c == 58 ||
  c == 33 ||
  c == 63 ||
  c == 0x3002 ||
  c == 0xFF0C ||
  c == 0xFF1B ||
  c == 0xFF1A ||
  c == 0xFF01 ||
  c == 0xFF1F ||
  c == 0xFF09 ||
  c == 0x3011 ||
  c == 0x300F ||
  c == 0x300B
}

///|
fn match_ci_prefix(s : String, start : Int, lower_prefix : String) -> Bool {
  let plen = lower_prefix.length()
  if start + plen > s.length() {
    return false
  }
  for i = 0; i < plen; i = i + 1 {
    let c = s.code_unit_at(start + i)
    let lc = if c >= 65 && c <= 90 { c + 32 } else { c }
    if lc != lower_prefix.code_unit_at(i) {
      return false
    }
  }
  true
}

///|
fn match_http_prefix(s : String, start : Int) -> Int {
  if match_ci_prefix(s, start, "https://") {
    return 8
  }
  if match_ci_prefix(s, start, "http://") {
    return 7
  }
  0
}

///|
fn parse_github_url_at(
  s : String,
  start : Int,
  kind_seg : String,
) -> (String, String, Int)? {
  let scheme_len = match_http_prefix(s, start)
  if scheme_len == 0 {
    return None
  }
  let host_start = start + scheme_len
  if !match_ci_prefix(s, host_start, "github.com/") {
    return None
  }
  let owner_start = host_start + 11
  let len = s.length()
  let mut i = owner_start
  while i < len && is_repo_char(s.code_unit_at(i)) {
    i += 1
  }
  if i == owner_start || i >= len || s.code_unit_at(i) != 47 {
    return None
  }
  let repo_start = i + 1
  i = repo_start
  while i < len && is_repo_char(s.code_unit_at(i)) {
    i += 1
  }
  if i == repo_start || i >= len {
    return None
  }
  let repo_end = i
  if !match_ci_prefix(s, repo_end, kind_seg) {
    return None
  }
  let num_start = repo_end + kind_seg.length()
  if num_start >= len {
    return None
  }
  let first_digit = s.code_unit_at(num_start)
  if first_digit < 49 || first_digit > 57 {
    return None
  }
  i = num_start + 1
  while i < len {
    let d = s.code_unit_at(i)
    if d >= 48 && d <= 57 {
      i += 1
    } else {
      break
    }
  }
  let num_end = i
  if num_end < len {
    let next_c = s.code_unit_at(num_end)
    if next_c != 47 &&
      next_c != 63 &&
      next_c != 35 &&
      !is_ascii_ws(next_c) &&
      next_c != 41 &&
      next_c != 93 &&
      next_c != 62 {
      return None
    }
  }
  let repo = ascii_lower(s.unsafe_substring(start=owner_start, end=repo_end))
  let num = s.unsafe_substring(start=num_start, end=num_end)
  Some((repo, num, num_end))
}

///|
#export_name("fieParseConnectorEmbedHref")
pub fn fie_parse_connector_embed_href(href : String) -> String? {
  if !href.has_prefix("xmatrix:connector/") {
    return None
  }
  let provider = trim_str(href.unsafe_substring(start=18, end=href.length()))
  if is_valid_provider_id(provider) {
    Some(ascii_lower(provider))
  } else {
    None
  }
}

///|
#export_name("fieParseConnectorEmbedCode")
pub fn fie_parse_connector_embed_code(text : String) -> String? {
  let trimmed = trim_str(text)
  if !match_ci_prefix(trimmed, 0, "connector:") {
    return None
  }
  let provider = trimmed.unsafe_substring(start=10, end=trimmed.length())
  if is_valid_provider_id(provider) {
    Some(ascii_lower(provider))
  } else {
    None
  }
}

///|
#export_name("fieNormalizeEmbedUrl")
pub fn fie_normalize_embed_url(raw : String) -> String? {
  let t = trim_str(raw)
  let mut end = t.length()
  while end > 0 && is_trailing_url_punct(t.code_unit_at(end - 1)) {
    end -= 1
  }
  if end == 0 {
    return None
  }
  let s = t.unsafe_substring(start=0, end~)
  let scheme_len = match_http_prefix(s, 0)
  if scheme_len == 0 {
    return None
  }
  let is_https = scheme_len == 8
  let protocol = if is_https { "https:" } else { "http:" }
  let len = s.length()
  // Reject control chars or spaces inside URL
  for i = scheme_len; i < len; i = i + 1 {
    let c = s.code_unit_at(i)
    if c <= 32 || c == 60 || c == 62 {
      return None
    }
  }
  // Find end of authority (first '/', '?', '#')
  let mut auth_end = len
  for i = scheme_len; i < len; i = i + 1 {
    let c = s.code_unit_at(i)
    if c == 47 || c == 63 || c == 35 {
      auth_end = i
      break
    }
  }
  if auth_end <= scheme_len {
    return None
  }
  // Strip userinfo if present (`user@host`)
  let mut host_start = scheme_len
  for i = scheme_len; i < auth_end; i = i + 1 {
    if s.code_unit_at(i) == 64 {
      host_start = i + 1
    }
  }
  if host_start >= auth_end {
    return None
  }
  let mut host = ascii_lower(s.unsafe_substring(start=host_start, end=auth_end))
  // Strip default port `:443` / `:80`
  if is_https && host.has_suffix(":443") {
    host = host.unsafe_substring(start=0, end=host.length() - 4)
  } else if !is_https && host.has_suffix(":80") {
    host = host.unsafe_substring(start=0, end=host.length() - 3)
  }
  if host.length() == 0 {
    return None
  }
  // Split path / search / hash
  let mut hash_pos = len
  for i = auth_end; i < len; i = i + 1 {
    if s.code_unit_at(i) == 35 {
      hash_pos = i
      break
    }
  }
  let mut query_pos = hash_pos
  for i = auth_end; i < hash_pos; i = i + 1 {
    if s.code_unit_at(i) == 63 {
      query_pos = i
      break
    }
  }
  let raw_path = if auth_end < query_pos {
    s.unsafe_substring(start=auth_end, end=query_pos)
  } else {
    "/"
  }
  let mut path_end = raw_path.length()
  while path_end > 0 && raw_path.code_unit_at(path_end - 1) == 47 {
    path_end -= 1
  }
  let pathname = if path_end == 0 {
    "/"
  } else {
    raw_path.unsafe_substring(start=0, end=path_end)
  }
  let search = if query_pos < hash_pos {
    let q = s.unsafe_substring(start=query_pos, end=hash_pos)
    if q == "?" { "" } else { q }
  } else {
    ""
  }
  Some("\{protocol}//\{host}\{pathname}\{search}")
}

///|
#export_name("fieParseGitHubPullRequestUrlKey")
pub fn fie_parse_github_pr_url_key(url : String) -> String? {
  let trimmed = trim_str(url)
  match parse_github_url_at(trimmed, 0, "/pull/") {
    Some((repo, num, end_pos)) => {
      if end_pos < trimmed.length() {
        let next_c = trimmed.code_unit_at(end_pos)
        if next_c != 47 && next_c != 63 && next_c != 35 {
          return None
        }
      }
      Some("pr:\{repo}#\{num}")
    }
    None => None
  }
}

///|
#export_name("fieParseGitHubWorkflowRunUrlKey")
pub fn fie_parse_github_run_url_key(url : String) -> String? {
  let trimmed = trim_str(url)
  match parse_github_url_at(trimmed, 0, "/actions/runs/") {
    Some((_, num, end_pos)) => {
      if end_pos < trimmed.length() {
        let next_c = trimmed.code_unit_at(end_pos)
        if next_c != 47 && next_c != 63 && next_c != 35 {
          return None
        }
      }
      Some("run:\{num}")
    }
    None => None
  }
}

///|
#export_name("fieParseGitHubRunMessageId")
pub fn fie_parse_github_run_message_id(message_id : String) -> String? {
  if !match_ci_prefix(message_id, 0, "app:github:run:") {
    return None
  }
  let len = message_id.length()
  let start = 15
  if start >= len {
    return None
  }
  let first = message_id.code_unit_at(start)
  if first < 49 || first > 57 {
    return None
  }
  let mut i = start + 1
  while i < len {
    let c = message_id.code_unit_at(i)
    if c >= 48 && c <= 57 {
      i += 1
    } else {
      break
    }
  }
  if i >= len || message_id.code_unit_at(i) != 58 {
    return None
  }
  let num = message_id.unsafe_substring(start~, end=i)
  Some("run:\{num}")
}

///|
#export_name("fieExtractTextEmbedRefs")
pub fn fie_extract_text_embed_refs(
  body : String,
  include_connector_refs : Bool,
) -> MbtExtractedTextEmbedRefs {
  let gh_seen : Map[String, Bool] = Map([])
  let gh_out : Array[String] = []
  let conn_seen : Map[String, Bool] = Map([])
  let conn_out : Array[String] = []
  let url_seen : Map[String, Bool] = Map([])
  let url_out : Array[String] = []

  let add_gh = fn(k : String) {
    if !gh_seen.contains(k) {
      gh_seen.set(k, true)
      gh_out.push(k)
    }
  }
  let add_conn = fn(p : String) {
    if !conn_seen.contains(p) {
      conn_seen.set(p, true)
      conn_out.push(p)
    }
  }
  let add_url = fn(u : String) {
    if !url_seen.contains(u) {
      url_seen.set(u, true)
      url_out.push(u)
    }
  }

  let len = body.length()
  let mut i = 0
  while i < len {
    let c = body.code_unit_at(i)
    // Check `http://` or `https://`
    if c == 104 || c == 72 {
      let scheme_len = match_http_prefix(body, i)
      if scheme_len > 0 {
        match parse_github_url_at(body, i, "/pull/") {
          Some((repo, num, _)) => add_gh("pr:\{repo}#\{num}")
          None => ()
        }
        match parse_github_url_at(body, i, "/actions/runs/") {
          Some((_, num, _)) => add_gh("run:\{num}")
          None => ()
        }
        let mut end = i + scheme_len
        while end < len && !is_external_url_stop(body.code_unit_at(end)) {
          end += 1
        }
        let raw_url = body.unsafe_substring(start=i, end~)
        match fie_normalize_embed_url(raw_url) {
          Some(norm) => add_url(norm)
          None => ()
        }
        i = end
        continue
      }
    }
    if include_connector_refs {
      // Check `xmatrix:connector/<provider>`
      if (c == 120 || c == 88) && match_ci_prefix(body, i, "xmatrix:connector/") {
        let pstart = i + 18
        if pstart < len && is_ascii_alnum(body.code_unit_at(pstart)) {
          let mut pend = pstart + 1
          while pend < len && is_provider_char(body.code_unit_at(pend)) {
            pend += 1
          }
          let plen = pend - pstart
          if plen <= 64 {
            add_conn(ascii_lower(body.unsafe_substring(start=pstart, end=pend)))
          }
          i = pend
          continue
        }
      }
      // Check `` `connector:<provider>` ``
      if c == 96 && match_ci_prefix(body, i + 1, "connector:") {
        let pstart = i + 11
        if pstart < len && is_ascii_alnum(body.code_unit_at(pstart)) {
          let mut pend = pstart + 1
          while pend < len && is_provider_char(body.code_unit_at(pend)) {
            pend += 1
          }
          let plen = pend - pstart
          if plen <= 64 && pend < len && body.code_unit_at(pend) == 96 {
            add_conn(ascii_lower(body.unsafe_substring(start=pstart, end=pend)))
            i = pend + 1
            continue
          }
        }
      }
    }
    i += 1
  }

  {
    githubKeys: FixedArray::from_array(gh_out),
    connectorProviders: FixedArray::from_array(conn_out),
    urls: FixedArray::from_array(url_out),
  }
}

///|
#export_name("fieCollapsePlainText")
pub fn fie_collapse_plain_text(raw : String) -> String {
  collapse_whitespace(raw)
}

///|
fn resolve_cursor_anchor_idx(
  paragraphs : FixedArray[MbtParagraphEmbedInput],
  excerpt : String,
  has_char_offset : Bool,
  raw_char_offset : Double,
) -> Int {
  let len = paragraphs.length()
  if len == 0 {
    return -1
  }
  let valid_offset = has_char_offset &&
    !raw_char_offset.is_nan() &&
    !raw_char_offset.is_inf()
  let char_offset = if valid_offset {
    if raw_char_offset < 0.0 { 0.0 } else { raw_char_offset }
  } else {
    0.0
  }
  let measure_pos = fn(p : MbtParagraphEmbedInput) -> Double {
    if p.hasSourceEnd { p.offset.to_double() } else { p.textStart.to_double() }
  }

  if excerpt.length() > 0 {
    let matches : Array[Int] = []
    for i = 0; i < len; i = i + 1 {
      let text = paragraphs[i].plainText
      if text.length() == 0 {
        continue
      }
      if text.contains(excerpt) || (text.length() >= 16 && excerpt.contains(text)) {
        matches.push(i)
      }
    }
    if matches.length() == 1 {
      return matches[0]
    }
    if matches.length() > 1 {
      if !valid_offset {
        return matches[0]
      }
      let mut best = matches[0]
      let mut best_dist = (measure_pos(paragraphs[best]) - char_offset).abs()
      for i = 1; i < matches.length(); i = i + 1 {
        let idx = matches[i]
        let dist = (measure_pos(paragraphs[idx]) - char_offset).abs()
        if dist < best_dist {
          best = idx
          best_dist = dist
        }
      }
      return best
    }
  }

  if !valid_offset {
    return -1
  }

  if paragraphs[0].hasSourceEnd {
    for i = 0; i < len; i = i + 1 {
      let p = paragraphs[i]
      let hi = if p.hasSourceEnd { p.sourceEnd } else { p.offset }
      if char_offset >= p.offset.to_double() && char_offset <= hi.to_double() {
        return i
      }
    }
    let mut preceding = 0
    for i = 0; i < len; i = i + 1 {
      if paragraphs[i].offset.to_double() <= char_offset {
        preceding = i
      } else {
        break
      }
    }
    return preceding
  }

  for i = 0; i < len; i = i + 1 {
    let p = paragraphs[i]
    if char_offset >= p.textStart.to_double() && char_offset <= p.textEnd.to_double() {
      return i
    }
  }
  let mut preceding = 0
  for i = 0; i < len; i = i + 1 {
    if paragraphs[i].textStart.to_double() <= char_offset {
      preceding = i
    } else {
      break
    }
  }
  preceding
}

///|
#export_name("fiePlanParagraphEmbeds")
pub fn fie_plan_paragraph_embeds(
  paragraphs : FixedArray[MbtParagraphEmbedInput],
  memory_keys : FixedArray[String],
  edit_page_ids_lower : FixedArray[String],
  edit_message_ids : FixedArray[String],
  edit_anchor_has : FixedArray[Bool],
  edit_anchor_block_ids : FixedArray[String],
  edit_anchor_excerpts : FixedArray[String],
  edit_anchor_has_offset : FixedArray[Bool],
  edit_anchor_offsets : FixedArray[Double],
  github_keys_by_item : FixedArray[FixedArray[String]],
  conn_providers_by_item : FixedArray[FixedArray[String]],
  conn_urls_by_item : FixedArray[FixedArray[String]],
) -> MbtParagraphEmbedPlan {
  let mem_len = memory_keys.length()
  let edit_len = edit_page_ids_lower.length()
  let gh_len = github_keys_by_item.length()
  let conn_len = conn_providers_by_item.length()
  let para_len = paragraphs.length()

  let placed_mem = FixedArray::make(mem_len, false)
  let placed_edit = FixedArray::make(edit_len, false)
  let placed_gh = FixedArray::make(gh_len, false)
  let placed_conn = FixedArray::make(conn_len, false)

  let slot_mem : Array[Array[Int]] = []
  let slot_edit : Array[Array[Int]] = []
  let slot_gh : Array[Array[Int]] = []
  let slot_conn : Array[Array[Int]] = []
  for _i = 0; _i < para_len; _i = _i + 1 {
    slot_mem.push([])
    slot_edit.push([])
    slot_gh.push([])
    slot_conn.push([])
  }

  for para_idx = 0; para_idx < para_len; para_idx = para_idx + 1 {
    let para = paragraphs[para_idx]

    if para.memoryKeys.length() > 0 {
      let set : Map[String, Bool] = Map([])
      for j = 0; j < para.memoryKeys.length(); j = j + 1 {
        set.set(para.memoryKeys[j], true)
      }
      for i = 0; i < mem_len; i = i + 1 {
        if !placed_mem[i] && set.contains(memory_keys[i]) {
          placed_mem[i] = true
          slot_mem[para_idx].push(i)
        }
      }
    }

    if para.pageIds.length() > 0 {
      let set : Map[String, Bool] = Map([])
      for j = 0; j < para.pageIds.length(); j = j + 1 {
        set.set(para.pageIds[j], true)
      }
      for i = 0; i < edit_len; i = i + 1 {
        if !placed_edit[i] && set.contains(edit_page_ids_lower[i]) {
          placed_edit[i] = true
          slot_edit[para_idx].push(i)
        }
      }
    }

    if para.githubKeys.length() > 0 {
      let set : Map[String, Bool] = Map([])
      for j = 0; j < para.githubKeys.length(); j = j + 1 {
        set.set(para.githubKeys[j], true)
      }
      for i = 0; i < gh_len; i = i + 1 {
        if placed_gh[i] {
          continue
        }
        let keys = github_keys_by_item[i]
        let mut hit = false
        for k = 0; k < keys.length(); k = k + 1 {
          if set.contains(keys[k]) {
            hit = true
            break
          }
        }
        if hit {
          placed_gh[i] = true
          slot_gh[para_idx].push(i)
        }
      }
    }

    if para.connectorProviders.length() > 0 || para.urls.length() > 0 {
      let prov_set : Map[String, Bool] = Map([])
      for j = 0; j < para.connectorProviders.length(); j = j + 1 {
        prov_set.set(para.connectorProviders[j], true)
      }
      let url_set : Map[String, Bool] = Map([])
      for j = 0; j < para.urls.length(); j = j + 1 {
        url_set.set(para.urls[j], true)
      }
      for i = 0; i < conn_len; i = i + 1 {
        if placed_conn[i] {
          continue
        }
        let provs = conn_providers_by_item[i]
        let mut hit = false
        for k = 0; k < provs.length(); k = k + 1 {
          if prov_set.contains(provs[k]) {
            hit = true
            break
          }
        }
        if !hit && i < conn_urls_by_item.length() {
          let urls = conn_urls_by_item[i]
          for k = 0; k < urls.length(); k = k + 1 {
            if url_set.contains(urls[k]) {
              hit = true
              break
            }
          }
        }
        if hit {
          placed_conn[i] = true
          slot_conn[para_idx].push(i)
        }
      }
    }
  }

  // Pass 2: Cursor-anchored unplaced PageEdits
  for i = 0; i < edit_len; i = i + 1 {
    if placed_edit[i] || i >= edit_anchor_has.length() || !edit_anchor_has[i] {
      continue
    }
    let msg_id = if i < edit_message_ids.length() { edit_message_ids[i] } else { "" }
    let block_id = if i < edit_anchor_block_ids.length() { edit_anchor_block_ids[i] } else { "" }
    if msg_id.length() > 0 && block_id != msg_id {
      continue
    }
    let excerpt = if i < edit_anchor_excerpts.length() { edit_anchor_excerpts[i] } else { "" }
    let has_off = i < edit_anchor_has_offset.length() && edit_anchor_has_offset[i]
    let off = if i < edit_anchor_offsets.length() { edit_anchor_offsets[i] } else { 0.0 }
    let target = resolve_cursor_anchor_idx(paragraphs, excerpt, has_off, off)
    if target >= 0 {
      placed_edit[i] = true
      slot_edit[target].push(i)
    }
  }

  let slots : Array[MbtParagraphSlotPlan] = []
  for para_idx = 0; para_idx < para_len; para_idx = para_idx + 1 {
    if slot_mem[para_idx].length() == 0 &&
      slot_edit[para_idx].length() == 0 &&
      slot_gh[para_idx].length() == 0 &&
      slot_conn[para_idx].length() == 0 {
      continue
    }
    slots.push({
      paraIndex: para_idx,
      memoryIndices: FixedArray::from_array(slot_mem[para_idx]),
      editIndices: FixedArray::from_array(slot_edit[para_idx]),
      githubIndices: FixedArray::from_array(slot_gh[para_idx]),
      connectorIndices: FixedArray::from_array(slot_conn[para_idx]),
    })
  }

  let unplaced_mem : Array[Int] = []
  for i = 0; i < mem_len; i = i + 1 {
    if !placed_mem[i] {
      unplaced_mem.push(i)
    }
  }
  let unplaced_edit : Array[Int] = []
  for i = 0; i < edit_len; i = i + 1 {
    if !placed_edit[i] {
      unplaced_edit.push(i)
    }
  }
  let unplaced_gh : Array[Int] = []
  for i = 0; i < gh_len; i = i + 1 {
    if !placed_gh[i] {
      unplaced_gh.push(i)
    }
  }
  let unplaced_conn : Array[Int] = []
  for i = 0; i < conn_len; i = i + 1 {
    if !placed_conn[i] {
      unplaced_conn.push(i)
    }
  }

  {
    slots: FixedArray::from_array(slots),
    unplacedMemoryIndices: FixedArray::from_array(unplaced_mem),
    unplacedEditIndices: FixedArray::from_array(unplaced_edit),
    unplacedGitHubIndices: FixedArray::from_array(unplaced_gh),
    unplacedConnectorIndices: FixedArray::from_array(unplaced_conn),
  }
}

///|
#export_name("fieBuildSlotKey")
pub fn fie_build_slot_key(
  edit_page_ids : FixedArray[String],
  memory_keys : FixedArray[String],
  github_first_keys : FixedArray[String],
  connector_group_ids : FixedArray[String],
) -> String {
  let parts : Array[String] = []
  for i = 0; i < edit_page_ids.length(); i = i + 1 {
    parts.push("edit:\{edit_page_ids[i]}")
  }
  for i = 0; i < memory_keys.length(); i = i + 1 {
    parts.push("mem:\{memory_keys[i]}")
  }
  for i = 0; i < github_first_keys.length(); i = i + 1 {
    let k = github_first_keys[i]
    parts.push(if k.length() > 0 { "gh:\{k}" } else { "gh:slip" })
  }
  for i = 0; i < connector_group_ids.length(); i = i + 1 {
    parts.push("conn:\{connector_group_ids[i]}")
  }
  let buf = StringBuilder()
  for i = 0; i < parts.length(); i = i + 1 {
    if i > 0 {
      buf.write_char('|')
    }
    buf.write_string(parts[i])
  }
  buf.to_string()
}
