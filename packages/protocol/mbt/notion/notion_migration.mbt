// Pure, deterministic MoonBit core for Notion full-Space migration:
// - Notion UUID & URL normalization and export filename suffix stripping
// - Page title sanitization & 200-codepoint bounding
// - Topological tree planning with cycle breaking, orphan promotion, depth clamping & page budget
// - RFC 4180 CSV parsing & GFM Markdown table rendering
// - Notion export HTML cleanup (<aside>, <details>/<summary>), POSIX path normalization,
//   Markdown link rewriting (skipping fenced & inline code), and export hierarchy synthesis

///|
pub(all) struct MbtKeyValue {
  key : String
  value : String
}

///|
pub(all) struct MbtNotionIdSuffix {
  title : String
  notionId : String?
}

///|
pub(all) struct MbtMigrationTreeNodeInput {
  sourceKey : String
  parentSourceKey : String?
  title : String
  sourceKind : String?
}

///|
pub(all) struct MbtPlannedMigrationNode {
  sourceKey : String
  parentSourceKey : String?
  title : String
  sourceKind : String?
  effectiveParentSourceKey : String?
  depth : Int
  clampedFromDepth : Int?
}

///|
pub(all) struct MbtMigrationTreePlan {
  nodes : FixedArray[MbtPlannedMigrationNode]
  cyclesBroken : Int
  depthClampedCount : Int
  remainingBudget : Int
  exceedsPageLimit : Bool
}

///|
pub(all) struct MbtCsvTableResult {
  markdown : String
  rowCount : Int
  truncated : Bool
}

///|
pub(all) struct MbtAssetLinkOccurrence {
  start : Int
  end : Int
  resolvedPath : String
  label : String
  cleanLabel : String
}

///|
pub(all) struct MbtLinkRewriteResult {
  markdown : String
  referencedAssets : FixedArray[String]
  rewrittenLinks : Int
  assetOccurrences : FixedArray[MbtAssetLinkOccurrence]
}

///|
pub(all) struct MbtExportFileEntry {
  path : String
  text : String?
}

///|
pub(all) struct MbtParsedExportPage {
  sourceKey : String
  notionId : String?
  parentSourceKey : String?
  exportPath : String
  title : String
  rawBody : String
  sourceKind : String
  aliasPaths : FixedArray[String]
}

///|
pub(all) struct MbtParsedNotionExport {
  workspaceName : String
  pages : FixedArray[MbtParsedExportPage]
  assetPaths : FixedArray[String]
}

///|
fn is_js_ws_code(c : Int) -> Bool {
  c == 0x0020 ||
  (c >= 0x0009 && c <= 0x000D) ||
  c == 0x00A0 ||
  c == 0x1680 ||
  (c >= 0x2000 && c <= 0x200A) ||
  c == 0x2028 ||
  c == 0x2029 ||
  c == 0x202F ||
  c == 0x205F ||
  c == 0x3000 ||
  c == 0xFEFF
}

///|
fn code_at(s : String, i : Int) -> Int {
  s.code_unit_at(i).to_int()
}

///|
fn trim_js_ws_bounds(s : String) -> (Int, Int) {
  let len = s.length()
  let mut start = 0
  while start < len && is_js_ws_code(code_at(s, start)) {
    start = start + 1
  }
  let mut end = len
  while end > start && is_js_ws_code(code_at(s, end - 1)) {
    end = end - 1
  }
  (start, end)
}

///|
fn trim_js_ws(s : String) -> String {
  let (start, end) = trim_js_ws_bounds(s)
  if start == 0 && end == s.length() {
    s
  } else {
    s.unsafe_substring(start~, end~)
  }
}

///|
fn trim_js_ws_start(s : String) -> String {
  let len = s.length()
  let mut start = 0
  while start < len && is_js_ws_code(code_at(s, start)) {
    start = start + 1
  }
  if start == 0 {
    s
  } else {
    s.unsafe_substring(start~, end=len)
  }
}

///|
fn trim_js_ws_end(s : String) -> String {
  let len = s.length()
  let mut end = len
  while end > 0 && is_js_ws_code(code_at(s, end - 1)) {
    end = end - 1
  }
  if end == len {
    s
  } else {
    s.unsafe_substring(start=0, end~)
  }
}

///|
fn ascii_lower_code(c : Int) -> Int {
  if c >= 0x41 && c <= 0x5A {
    c + 32
  } else {
    c
  }
}

///|
fn unicode_lower_char(c : Char) -> Char {
  let code = c.to_int()
  if code >= 0x41 && code <= 0x5A {
    (code + 32).unsafe_to_char()
  } else if code < 0x80 {
    c
  } else if (code >= 0x00C0 && code <= 0x00D6) ||
    (code >= 0x00D8 && code <= 0x00DE) {
    (code + 32).unsafe_to_char()
  } else if code >= 0x0100 && code <= 0x012E && (code & 1) == 0 {
    (code + 1).unsafe_to_char()
  } else if code >= 0x0132 && code <= 0x0136 && (code & 1) == 0 {
    (code + 1).unsafe_to_char()
  } else if code >= 0x0139 && code <= 0x0147 && (code & 1) == 1 {
    (code + 1).unsafe_to_char()
  } else if code >= 0x014A && code <= 0x0176 && (code & 1) == 0 {
    (code + 1).unsafe_to_char()
  } else if code == 0x0178 {
    '\u00FF'
  } else if code >= 0x0179 && code <= 0x017D && (code & 1) == 1 {
    (code + 1).unsafe_to_char()
  } else if (code >= 0x0391 && code <= 0x03A1) ||
    (code >= 0x03A3 && code <= 0x03AB) {
    (code + 32).unsafe_to_char()
  } else if code == 0x0401 {
    '\u0451'
  } else if code >= 0x0410 && code <= 0x042F {
    (code + 32).unsafe_to_char()
  } else if code >= 0xFF21 && code <= 0xFF3A {
    (code + 32).unsafe_to_char()
  } else {
    c
  }
}

///|
fn unicode_to_lower(s : String) -> String {
  let mut changed = false
  for ch in s {
    if unicode_lower_char(ch) != ch {
      changed = true
      break
    }
  }
  if !changed {
    return s
  }
  let sb = StringBuilder()
  for ch in s {
    sb.write_char(unicode_lower_char(ch))
  }
  sb.to_string()
}

///|
fn is_hex_code(c : Int) -> Bool {
  (c >= 0x30 && c <= 0x39) ||
  (c >= 0x41 && c <= 0x46) ||
  (c >= 0x61 && c <= 0x66)
}

///|
fn hex_val(c : Int) -> Int {
  if c >= 0x30 && c <= 0x39 {
    c - 0x30
  } else if c >= 0x41 && c <= 0x46 {
    c - 0x41 + 10
  } else if c >= 0x61 && c <= 0x66 {
    c - 0x61 + 10
  } else {
    -1
  }
}

///|
fn format_hex32_uuid(hex_codes : FixedArray[Int]) -> String {
  let sb = StringBuilder()
  for i = 0; i < 32; i = i + 1 {
    if i == 8 || i == 12 || i == 16 || i == 20 {
      sb.write_char('-')
    }
    sb.write_char(ascii_lower_code(hex_codes[i]).unsafe_to_char())
  }
  sb.to_string()
}

///|
/// Normalizes a 32-hex Notion ID (with or without dashes) into canonical dashed lowercase UUID.
#export_name("normalizeNotionId")
pub fn normalize_notion_id(raw : String) -> String? {
  let (start, end) = trim_js_ws_bounds(raw)
  let buf = FixedArray::make(32, 0)
  let mut count = 0
  for i = start; i < end; i = i + 1 {
    let c = code_at(raw, i)
    if c == 0x2D {
      continue
    }
    if !is_hex_code(c) || count >= 32 {
      return None
    }
    buf[count] = c
    count = count + 1
  }
  if count != 32 {
    None
  } else {
    Some(format_hex32_uuid(buf))
  }
}

///|
fn is_valid_hostname(host : String) -> Bool {
  let len = host.length()
  if len == 0 || code_at(host, 0) == 0x2E {
    return false
  }
  let mut prev_dot = false
  for i = 0; i < len; i = i + 1 {
    let c = code_at(host, i)
    if c == 0x2E {
      if prev_dot {
        return false
      }
      prev_dot = true
    } else {
      prev_dot = false
      let ok = (c >= 0x61 && c <= 0x7A) ||
        (c >= 0x30 && c <= 0x39) ||
        c == 0x2D ||
        c == 0x5F
      if !ok {
        return false
      }
    }
  }
  true
}

///|
fn is_notion_host(hostname : String) -> Bool {
  let host = hostname.to_lower()
  if !is_valid_hostname(host) {
    return false
  }
  host == "notion.so" ||
  host == "www.notion.so" ||
  host == "notion.site" ||
  host == "www.notion.site" ||
  (host.length() > 12 && host.has_suffix(".notion.site")) ||
  host == "app.notion.com" ||
  host == "www.app.notion.com"
}

///|
fn parse_http_url_host_and_path(raw : String) -> (String, String)? {
  let s = trim_js_ws(raw)
  let len = s.length()
  let mut pos = 0
  if len >= 8 &&
    s.unsafe_substring(start=0, end=6).equal_ignore_ascii_case("https:") {
    pos = 6
  } else if len >= 7 &&
    s.unsafe_substring(start=0, end=5).equal_ignore_ascii_case("http:") {
    pos = 5
  } else {
    return None
  }
  while pos < len && (code_at(s, pos) == 0x2F || code_at(s, pos) == 0x5C) {
    pos = pos + 1
  }
  // Must have had at least one slash after `http:` / `https:` (WHATWG special URLs accept `//` or `/`, standard `//`).
  if pos <= 6 && code_at(s, pos - 1) != 0x2F && code_at(s, pos - 1) != 0x5C {
    return None
  }
  let auth_start = pos
  while pos < len {
    let c = code_at(s, pos)
    if c == 0x2F || c == 0x5C || c == 0x3F || c == 0x23 {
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
  let authority = s.unsafe_substring(start=auth_start, end=pos)
  let hostport = match authority.rev_find("@") {
    Some(at_idx) =>
      authority.unsafe_substring(start=at_idx + 1, end=authority.length())
    None => authority
  }
  if hostport.length() == 0 {
    return None
  }
  let hostname = match hostport.find(":") {
    Some(colon_idx) => {
      let port_str = hostport.unsafe_substring(
        start=colon_idx + 1,
        end=hostport.length(),
      )
      for j = 0; j < port_str.length(); j = j + 1 {
        let pc = code_at(port_str, j)
        if pc < 0x30 || pc > 0x39 {
          return None
        }
      }
      hostport.unsafe_substring(start=0, end=colon_idx)
    }
    None => hostport
  }
  if hostname.length() == 0 {
    return None
  }
  if pos >= len || code_at(s, pos) == 0x3F || code_at(s, pos) == 0x23 {
    return Some((hostname, "/"))
  }
  let path_start = pos
  while pos < len {
    let c = code_at(s, pos)
    if c == 0x3F || c == 0x23 {
      break
    }
    pos = pos + 1
  }
  Some((hostname, s.unsafe_substring(start=path_start, end=pos)))
}

///|
/// Extracts a Notion UUID from a `notion.so` / `notion.site` URL if present.
#export_name("extractNotionIdFromUrl")
pub fn extract_notion_id_from_url(url : String) -> String? {
  match parse_http_url_host_and_path(url) {
    None => None
    Some((hostname, pathname)) => {
      if !is_notion_host(hostname) {
        return None
      }
      let plen = pathname.length()
      let mut run_start = 0
      let mut run_len = 0
      for i = 0; i < plen; i = i + 1 {
        if is_hex_code(code_at(pathname, i)) {
          if run_len == 0 {
            run_start = i
          }
          run_len = run_len + 1
          if run_len == 32 {
            return normalize_notion_id(
              pathname.unsafe_substring(start=run_start, end=run_start + 32),
            )
          }
        } else {
          run_len = 0
        }
      }
      None
    }
  }
}

///|
/// Deterministic seed for `notionMigratedPageId(spaceId, sourceKey)`.
#export_name("notionMigratedPageSeed")
pub fn notion_migrated_page_seed(
  space_id : String,
  source_key : String,
) -> String {
  "xmatrix-notion-migration:" + space_id + ":" + source_key
}

///|
/// Deterministic seed for `notionMigrationSpaceId(ownerUserId, importKey)`.
#export_name("notionMigrationSpaceSeed")
pub fn notion_migration_space_seed(
  owner_user_id : String,
  import_key : String,
) -> String {
  "xmatrix-notion-space:" + owner_user_id + ":" + import_key
}

///|
/// Strips Notion's trailing 32-hex export suffix from a filename or directory segment.
#export_name("stripNotionIdSuffix")
pub fn strip_notion_id_suffix(raw_segment : String) -> MbtNotionIdSuffix {
  let trimmed = trim_js_ws(raw_segment)
  let tlen = trimmed.length()
  if tlen > 32 {
    let sep = code_at(trimmed, tlen - 33)
    if sep == 0x2D || sep == 0x5F || is_js_ws_code(sep) {
      let mut all_hex = true
      let buf = FixedArray::make(32, 0)
      for i = 0; i < 32; i = i + 1 {
        let c = code_at(trimmed, tlen - 32 + i)
        if !is_hex_code(c) {
          all_hex = false
          break
        }
        buf[i] = c
      }
      if all_hex {
        let notion_id = format_hex32_uuid(buf)
        let cleaned = trim_js_ws(
          trimmed.unsafe_substring(start=0, end=tlen - 33),
        )
        let title = if cleaned.length() == 0 { "Untitled" } else { cleaned }
        return { title, notionId: Some(notion_id) }
      }
    }
  }
  match normalize_notion_id(trimmed) {
    Some(pure) => { title: "Untitled", notionId: Some(pure) }
    None => {
      let title = if trimmed.length() == 0 { "Untitled" } else { trimmed }
      { title, notionId: None }
    }
  }
}

///|
fn find_code_from_str(s : String, from : Int, target : Int) -> Int {
  let len = s.length()
  for i = from; i < len; i = i + 1 {
    if code_at(s, i) == target {
      return i
    }
  }
  -1
}

///|
fn find_image_open_from(s : String, from : Int) -> Int {
  let limit = s.length() - 1
  for i = from; i < limit; i = i + 1 {
    if code_at(s, i) == 0x21 && code_at(s, i + 1) == 0x5B {
      return i
    }
  }
  -1
}

///|
/// Linear-time O(n) replacement of `![alt](url)` with `" "` matching `@xmatrix/core-mbt`'s
/// `replaceMarkdownBracketTargets(text, { isImage: true, allowEmptyLabel: true, replace: () => " " })`.
fn strip_markdown_images(text : String) -> String {
  let len = text.length()
  if len < 5 {
    return text
  }
  let sb = StringBuilder()
  let mut cursor = 0
  let mut scan = 0
  let mut close_b = -1
  let mut close_p = -1
  while scan < len {
    let hit = find_image_open_from(text, scan)
    if hit == -1 {
      break
    }
    let label_start = hit + 2
    let next_b = if close_b < label_start {
      find_code_from_str(text, label_start, 0x5D)
    } else {
      close_b
    }
    if next_b == -1 {
      break
    }
    close_b = next_b
    if next_b + 1 < len && code_at(text, next_b + 1) == 0x28 {
      let url_start = next_b + 2
      let next_p = if close_p < url_start {
        find_code_from_str(text, url_start, 0x29)
      } else {
        close_p
      }
      if next_p == -1 {
        break
      }
      close_p = next_p
      if next_p > url_start {
        if hit > cursor {
          sb.write_string(text.unsafe_substring(start=cursor, end=hit))
        }
        sb.write_char(' ')
        cursor = next_p + 1
        scan = cursor
        continue
      }
    }
    scan = label_start
  }
  if cursor == 0 {
    text
  } else {
    if cursor < len {
      sb.write_string(text.unsafe_substring(start=cursor, end=len))
    }
    sb.to_string()
  }
}

///|
fn collapse_js_ws_and_trim(s : String) -> String {
  let (start, end) = trim_js_ws_bounds(s)
  if start >= end {
    return ""
  }
  let sb = StringBuilder()
  let mut in_ws = false
  for i = start; i < end; i = i + 1 {
    let c = code_at(s, i)
    if is_js_ws_code(c) {
      if !in_ws {
        sb.write_char(' ')
        in_ws = true
      }
    } else {
      in_ws = false
      sb.write_string(s.unsafe_substring(start=i, end=i + 1))
    }
  }
  sb.to_string()
}

///|
fn sanitize_page_title_str(raw : String?) -> String? {
  match raw {
    None => None
    Some(s) => {
      let stripped = strip_markdown_images(s)
      let cleaned = if stripped != s {
        collapse_js_ws_and_trim(stripped)
      } else {
        trim_js_ws(s)
      }
      if cleaned.length() > 0 {
        Some(cleaned)
      } else {
        None
      }
    }
  }
}

///|
fn truncate_code_points_200(s : String) -> String {
  let len = s.length()
  if len <= 200 {
    return s
  }
  let mut i = 0
  let mut cp = 0
  while i < len && cp < 200 {
    let c = code_at(s, i)
    if c >= 0xD800 && c <= 0xDBFF && i + 1 < len {
      let c2 = code_at(s, i + 1)
      if c2 >= 0xDC00 && c2 <= 0xDFFF {
        i = i + 2
      } else {
        i = i + 1
      }
    } else {
      i = i + 1
    }
    cp = cp + 1
  }
  if i == len {
    s
  } else {
    s.unsafe_substring(start=0, end=i)
  }
}

///|
/// Sanitizes a Notion page title to match xMatrix Page title constraints (1..200 code points).
#export_name("safeNotionPageTitle")
pub fn safe_notion_page_title(title : String?, fallback : String) -> String {
  match sanitize_page_title_str(title) {
    Some(normalized) => truncate_code_points_200(normalized)
    None => {
      let fb = sanitize_page_title_str(Some(fallback)).unwrap_or("Untitled")
      truncate_code_points_200(fb)
    }
  }
}

///|
/// Synchronous topological tree planner (parents strictly before children, deterministic cycle
/// breaking, orphan promotion, depth clamping, and page budget calculation).
#export_name("planNotionMigrationTreeSync")
pub fn plan_notion_migration_tree_sync(
  items : FixedArray[MbtMigrationTreeNodeInput],
  existing_page_count : Int,
  max_pages : Int,
  parent_depth : Int,
  max_depth : Int,
  wrap_in_root_title : String?,
  wrap_source_key : String?,
) -> MbtMigrationTreePlan {
  let base_depth = if parent_depth > 0 { parent_depth } else { 0 }
  let unique : Map[String, MbtMigrationTreeNodeInput] = Map([])
  let ordered_keys : Array[String] = []

  let wrap_title_trimmed = match wrap_in_root_title {
    Some(wt) => {
      let t = trim_js_ws(wt)
      if t.length() > 0 {
        Some(t)
      } else {
        None
      }
    }
    None => None
  }

  let wrap_key : String? = match wrap_title_trimmed {
    Some(wt) => {
      let custom_wk = match wrap_source_key {
        Some(wk) => {
          let t = trim_js_ws(wk)
          if t.length() > 0 {
            Some(t)
          } else {
            None
          }
        }
        None => None
      }
      let wk = match custom_wk {
        Some(k) => k
        None => "notion-root:" + unicode_to_lower(wt)
      }
      unique[wk] = {
        sourceKey: wk,
        parentSourceKey: None,
        title: safe_notion_page_title(Some(wt), "Notion Import"),
        sourceKind: Some("folder"),
      }
      ordered_keys.push(wk)
      Some(wk)
    }
    None => None
  }

  for i = 0; i < items.length(); i = i + 1 {
    let item = items[i]
    let key = trim_js_ws(item.sourceKey)
    if key.length() == 0 || unique.contains(key) {
      continue
    }
    let parent_sk = match item.parentSourceKey {
      Some(p) => {
        let tp = trim_js_ws(p)
        if tp.length() > 0 {
          Some(tp)
        } else {
          None
        }
      }
      None => None
    }
    unique[key] = {
      sourceKey: key,
      parentSourceKey: parent_sk,
      title: safe_notion_page_title(Some(item.title), "Untitled"),
      sourceKind: item.sourceKind,
    }
    ordered_keys.push(key)
  }

  // Resolve parent edges strictly within the selected set; orphans promote to wrap_key or None.
  let parent_of : Map[String, String?] = Map([])
  for key in ordered_keys {
    if Some(key) == wrap_key {
      parent_of[key] = None
      continue
    }
    let node = unique[key]
    match node.parentSourceKey {
      Some(candidate) =>
        if candidate != key && unique.contains(candidate) {
          parent_of[key] = Some(candidate)
        } else {
          parent_of[key] = wrap_key
        }
      None => parent_of[key] = wrap_key
    }
  }

  // Break any parent cycles deterministically (preserving insertion order).
  let mut cycles_broken = 0
  let state : Map[String, Int] = Map([])
  for key in ordered_keys {
    if state.get(key) == Some(2) {
      continue
    }
    let chain : Array[String] = []
    let mut current : String? = Some(key)
    while current is Some(curr) {
      let st = state.get(curr).unwrap_or(0)
      if st == 2 {
        break
      }
      if st == 1 {
        let breaker = chain[chain.length() - 1]
        parent_of[breaker] = if Some(breaker) == wrap_key {
          None
        } else {
          wrap_key
        }
        cycles_broken = cycles_broken + 1
        break
      }
      state[curr] = 1
      chain.push(curr)
      current = parent_of.get(curr).unwrap_or(None)
    }
    for visited in chain {
      state[visited] = 2
    }
  }

  // Build children adjacency in deterministic insertion order.
  let root_children : Array[String] = []
  let children_of : Map[String, Array[String]] = Map([])
  for key in ordered_keys {
    match parent_of.get(key).unwrap_or(None) {
      None => root_children.push(key)
      Some(p) =>
        match children_of.get(p) {
          Some(list) => list.push(key)
          None => children_of[p] = [key]
        }
    }
  }

  let planned : Array[MbtPlannedMigrationNode] = []
  let mut depth_clamped_count = 0

  fn visit(
    key : String,
    effective_parent : String?,
    natural_depth : Int,
    deepest_allowed_key : String?,
  ) -> Unit {
    let node = unique[key]
    let clamped = natural_depth > max_depth
    let final_parent = if clamped {
      deepest_allowed_key
    } else {
      effective_parent
    }
    let final_depth = if clamped { max_depth } else { natural_depth }
    if clamped {
      depth_clamped_count = depth_clamped_count + 1
    }
    planned.push({
      sourceKey: node.sourceKey,
      parentSourceKey: node.parentSourceKey,
      title: node.title,
      sourceKind: node.sourceKind,
      effectiveParentSourceKey: final_parent,
      depth: final_depth,
      clampedFromDepth: if clamped {
        Some(natural_depth)
      } else {
        None
      },
    })
    let next_allowed_anchor = if final_depth < max_depth {
      Some(key)
    } else {
      match deepest_allowed_key {
        Some(_) => deepest_allowed_key
        None => final_parent
      }
    }
    match children_of.get(key) {
      Some(kids) =>
        for child_key in kids {
          visit(child_key, Some(key), natural_depth + 1, next_allowed_anchor)
        }
      None => ()
    }
  }

  for root_key in root_children {
    visit(root_key, None, base_depth + 1, None)
  }

  let clamped_existing = if existing_page_count > 0 {
    existing_page_count
  } else {
    0
  }
  let raw_budget = max_pages - clamped_existing
  let remaining_budget = if raw_budget > 0 { raw_budget } else { 0 }

  {
    nodes: FixedArray::from_array(planned),
    cyclesBroken: cycles_broken,
    depthClampedCount: depth_clamped_count,
    remainingBudget: remaining_budget,
    exceedsPageLimit: planned.length() > remaining_budget,
  }
}

///|
fn row_has_non_empty(row : Array[String]) -> Bool {
  for cell in row {
    if cell.length() > 0 {
      return true
    }
  }
  false
}

///|
/// RFC 4180 CSV parser supporting UTF-8 BOM, quoted fields, escaped quotes, and multiline cells.
#export_name("parseCsvRows")
pub fn parse_csv_rows(input : String) -> FixedArray[FixedArray[String]] {
  let text = if input.length() > 0 && code_at(input, 0) == 0xFEFF {
    input.unsafe_substring(start=1, end=input.length())
  } else {
    input
  }
  let len = text.length()
  let rows : Array[FixedArray[String]] = []
  let mut row : Array[String] = []
  let mut cell = StringBuilder()
  let mut cell_len = 0
  let mut in_quotes = false
  let mut i = 0

  while i < len {
    let ch = code_at(text, i)
    if in_quotes {
      if ch == 0x22 {
        if i + 1 < len && code_at(text, i + 1) == 0x22 {
          cell.write_char('"')
          cell_len = cell_len + 1
          i = i + 2
        } else {
          in_quotes = false
          i = i + 1
        }
      } else {
        cell.write_string(text.unsafe_substring(start=i, end=i + 1))
        cell_len = cell_len + 1
        i = i + 1
      }
      continue
    }
    if ch == 0x22 && cell_len == 0 {
      in_quotes = true
      i = i + 1
    } else if ch == 0x2C {
      row.push(cell.to_string())
      cell = StringBuilder()
      cell_len = 0
      i = i + 1
    } else if ch == 0x0D || ch == 0x0A {
      if ch == 0x0D && i + 1 < len && code_at(text, i + 1) == 0x0A {
        i = i + 2
      } else {
        i = i + 1
      }
      row.push(cell.to_string())
      cell = StringBuilder()
      cell_len = 0
      if row_has_non_empty(row) {
        rows.push(FixedArray::from_array(row))
      }
      row = []
    } else {
      cell.write_string(text.unsafe_substring(start=i, end=i + 1))
      cell_len = cell_len + 1
      i = i + 1
    }
  }

  if cell_len > 0 || row.length() > 0 {
    row.push(cell.to_string())
    if row_has_non_empty(row) {
      rows.push(FixedArray::from_array(row))
    }
  }
  FixedArray::from_array(rows)
}

///|
fn escape_table_cell(value : String) -> String {
  let len = value.length()
  let sb = StringBuilder()
  let mut i = 0
  while i < len {
    let c = code_at(value, i)
    if c == 0x0D && i + 1 < len && code_at(value, i + 1) == 0x0A {
      sb.write_string("<br>")
      i = i + 2
    } else if c == 0x0A {
      sb.write_string("<br>")
      i = i + 1
    } else if c == 0x5C || c == 0x7C {
      sb.write_char('\\')
      sb.write_char(c.unsafe_to_char())
      i = i + 1
    } else {
      sb.write_string(value.unsafe_substring(start=i, end=i + 1))
      i = i + 1
    }
  }
  trim_js_ws(sb.to_string())
}

///|
fn kv_array_to_map(entries : FixedArray[MbtKeyValue]) -> Map[String, String] {
  let m : Map[String, String] = Map([])
  for i = 0; i < entries.length(); i = i + 1 {
    let e = entries[i]
    m[e.key] = e.value
  }
  m
}

///|
fn join_strings(items : Array[String], sep : String) -> String {
  let sb = StringBuilder()
  for i = 0; i < items.length(); i = i + 1 {
    if i > 0 {
      sb.write_string(sep)
    }
    sb.write_string(items[i])
  }
  sb.to_string()
}

///|
/// Converts a Notion database CSV into a GFM Markdown table, optionally linking rows to child pages.
#export_name("csvToMarkdownTable")
pub fn csv_to_markdown_table(
  csv : String,
  row_page_ids : FixedArray[MbtKeyValue],
  max_rows : Int,
) -> MbtCsvTableResult {
  let rows = parse_csv_rows(csv)
  if rows.length() == 0 {
    return { markdown: "_(Empty database)_", rowCount: 0, truncated: false }
  }
  let has_row_links = row_page_ids.length() > 0
  let row_map = if has_row_links {
    kv_array_to_map(row_page_ids)
  } else {
    Map([])
  }
  let header_row = rows[0]
  let col_count = header_row.length()
  let headers : Array[String] = []
  let dividers : Array[String] = []
  for idx = 0; idx < col_count; idx = idx + 1 {
    let esc = escape_table_cell(header_row[idx])
    headers.push(
      if esc.length() > 0 {
        esc
      } else {
        "Column " + (idx + 1).to_string()
      },
    )
    dividers.push("---")
  }

  let data_count = rows.length() - 1
  let clamped_max = if max_rows < 0 { 0 } else { max_rows }
  let shown_count = if data_count < clamped_max {
    data_count
  } else {
    clamped_max
  }

  let lines : Array[String] = [
    "| " + join_strings(headers, " | ") + " |",
    "| " + join_strings(dividers, " | ") + " |",
  ]

  for r = 0; r < shown_count; r = r + 1 {
    let raw_row = rows[r + 1]
    let cells : Array[String] = []
    for col = 0; col < col_count; col = col + 1 {
      let raw_cell = if col < raw_row.length() {
        trim_js_ws(raw_row[col])
      } else {
        ""
      }
      if col == 0 && raw_cell.length() > 0 && has_row_links {
        match row_map.get(unicode_to_lower(raw_cell)) {
          Some(linked_id) => {
            cells.push("page:" + linked_id)
            continue
          }
          None => ()
        }
      }
      cells.push(escape_table_cell(raw_cell))
    }
    lines.push("| " + join_strings(cells, " | ") + " |")
  }

  let truncated = data_count > shown_count
  if truncated {
    lines.push("")
    lines.push(
      "_Showing " +
      shown_count.to_string() +
      " of " +
      data_count.to_string() +
      " rows._",
    )
  }

  { markdown: join_strings(lines, "\n"), rowCount: data_count, truncated }
}

///|
priv struct FenceTracker {
  mut active : Bool
  mut marker : Int
}

///|
fn update_fence_state(trimmed : String, fence : FenceTracker) -> Bool {
  if trimmed.length() < 3 {
    return false
  }
  let c0 = code_at(trimmed, 0)
  if c0 != 0x60 && c0 != 0x7E {
    return false
  }
  if code_at(trimmed, 1) != c0 || code_at(trimmed, 2) != c0 {
    return false
  }
  if !fence.active {
    fence.active = true
    fence.marker = c0
  } else if c0 == fence.marker {
    fence.active = false
  }
  true
}

///|
fn replace_crlf_with_lf(s : String) -> String {
  if !s.contains("\r\n") {
    return s
  }
  s.replace_all(old="\r\n", new="\n")
}

///|
fn split_lines_lf(s : String) -> Array[String] {
  let out : Array[String] = []
  for part in s.split("\n") {
    out.push(part.to_owned())
  }
  out
}

///|
fn collapse_blank_lines(s : String) -> String {
  let len = s.length()
  if !s.contains("\n\n\n") {
    return s
  }
  let sb = StringBuilder()
  let mut nl_run = 0
  for i = 0; i < len; i = i + 1 {
    let c = code_at(s, i)
    if c == 0x0A {
      nl_run = nl_run + 1
      if nl_run <= 2 {
        sb.write_char('\n')
      }
    } else {
      nl_run = 0
      sb.write_string(s.unsafe_substring(start=i, end=i + 1))
    }
  }
  sb.to_string()
}

///|
fn match_details_summary_line(trimmed : String) -> String? {
  // Matches `/^<details>\s*<summary>(.*?)<\/summary>\s*$/iu` on an already-trimmed line.
  let len = trimmed.length()
  if len < 28 {
    return None
  }
  if !trimmed.unsafe_substring(start=0, end=9).equal_ignore_ascii_case("<details>") {
    return None
  }
  let mut p = 9
  while p < len && is_js_ws_code(code_at(trimmed, p)) {
    p = p + 1
  }
  if p + 19 > len {
    return None
  }
  if !trimmed.unsafe_substring(start=p, end=p + 9).equal_ignore_ascii_case("<summary>") {
    return None
  }
  if !trimmed
    .unsafe_substring(start=len - 10, end=len)
    .equal_ignore_ascii_case("</summary>") {
    return None
  }
  Some(trim_js_ws(trimmed.unsafe_substring(start=p + 9, end=len - 10)))
}

///|
fn match_inline_summary_line(trimmed : String) -> String? {
  // Matches `/^<summary>(.*?)<\/summary>$/iu` on an already-trimmed line.
  let len = trimmed.length()
  if len < 19 {
    return None
  }
  if !trimmed.unsafe_substring(start=0, end=9).equal_ignore_ascii_case("<summary>") {
    return None
  }
  if !trimmed
    .unsafe_substring(start=len - 10, end=len)
    .equal_ignore_ascii_case("</summary>") {
    return None
  }
  Some(trim_js_ws(trimmed.unsafe_substring(start=9, end=len - 10)))
}

///|
/// Cleans Notion export HTML fragments (`<aside>` callouts, `<details>` toggles) into clean Markdown.
#export_name("cleanNotionExportMarkdown")
pub fn clean_notion_export_markdown(markdown : String) -> String {
  let no_bom = if markdown.length() > 0 && code_at(markdown, 0) == 0xFEFF {
    markdown.unsafe_substring(start=1, end=markdown.length())
  } else {
    markdown
  }
  let lines = split_lines_lf(replace_crlf_with_lf(no_bom))
  let out : Array[String] = []
  let fence : FenceTracker = { active: false, marker: 0 }
  let mut in_aside = false

  for line in lines {
    let trimmed = trim_js_ws(line)
    let toggled = update_fence_state(trimmed, fence)
    if toggled || fence.active {
      out.push(line)
      continue
    }
    if trimmed == "<aside>" {
      in_aside = true
      continue
    }
    if trimmed == "</aside>" {
      in_aside = false
      out.push("")
      continue
    }
    if in_aside {
      out.push(if trimmed.length() > 0 { "> " + line } else { ">" })
      continue
    }
    match match_details_summary_line(trimmed) {
      Some(summary) => {
        out.push("**" + summary + "**")
        out.push("")
        continue
      }
      None => ()
    }
    if trimmed == "<details>" || trimmed == "</details>" {
      continue
    }
    match match_inline_summary_line(trimmed) {
      Some(summary) => {
        out.push("**" + summary + "**")
        out.push("")
        continue
      }
      None => ()
    }
    out.push(line)
  }

  trim_js_ws(collapse_blank_lines(join_strings(out, "\n")))
}

///|
/// Normalizes a relative POSIX export path (collapsing `.` and `..` and converting backslashes).
#export_name("normalizeNotionPosixPath")
pub fn normalize_notion_posix_path(path : String) -> String {
  let normalized_slashes = if path.contains("\\") {
    path.replace_all(old="\\", new="/")
  } else {
    path
  }
  let stack : Array[String] = []
  for raw_part in normalized_slashes.split("/") {
    let part = raw_part.to_owned()
    if part.length() == 0 || part == "." {
      continue
    }
    if part == ".." {
      ignore(stack.pop())
    } else {
      stack.push(part)
    }
  }
  join_strings(stack, "/")
}

///|
fn dirname_posix(path : String) -> String {
  match path.rev_find("/") {
    Some(idx) => path.unsafe_substring(start=0, end=idx)
    None => ""
  }
}

///|
fn basename_posix(path : String) -> String {
  match path.rev_find("/") {
    Some(idx) => path.unsafe_substring(start=idx + 1, end=path.length())
    None => path
  }
}

///|
fn decode_percent_byte(s : String, pos : Int) -> Int {
  if pos + 2 >= s.length() || code_at(s, pos) != 0x25 {
    return -1
  }
  let hi = hex_val(code_at(s, pos + 1))
  let lo = hex_val(code_at(s, pos + 2))
  if hi < 0 || lo < 0 {
    -1
  } else {
    (hi << 4) | lo
  }
}

///|
/// Exact RFC 3629 / ECMA-262 `decodeURIComponent` implementation.
fn decode_uri_component_opt(s : String) -> String? {
  if !s.contains("%") {
    return Some(s)
  }
  let len = s.length()
  let sb = StringBuilder()
  let mut i = 0
  while i < len {
    let c = code_at(s, i)
    if c != 0x25 {
      sb.write_string(s.unsafe_substring(start=i, end=i + 1))
      i = i + 1
      continue
    }
    let b0 = decode_percent_byte(s, i)
    if b0 < 0 {
      return None
    }
    if b0 < 0x80 {
      sb.write_char(b0.unsafe_to_char())
      i = i + 3
    } else if b0 >= 0xC2 && b0 <= 0xDF {
      let b1 = decode_percent_byte(s, i + 3)
      if b1 < 0x80 || b1 > 0xBF {
        return None
      }
      let cp = ((b0 & 0x1F) << 6) | (b1 & 0x3F)
      sb.write_char(cp.unsafe_to_char())
      i = i + 6
    } else if b0 >= 0xE0 && b0 <= 0xEF {
      let b1 = decode_percent_byte(s, i + 3)
      let b2 = decode_percent_byte(s, i + 6)
      if b1 < 0x80 || b1 > 0xBF || b2 < 0x80 || b2 > 0xBF {
        return None
      }
      if (b0 == 0xE0 && b1 < 0xA0) || (b0 == 0xED && b1 > 0x9F) {
        return None
      }
      let cp = ((b0 & 0x0F) << 12) | ((b1 & 0x3F) << 6) | (b2 & 0x3F)
      sb.write_char(cp.unsafe_to_char())
      i = i + 9
    } else if b0 >= 0xF0 && b0 <= 0xF4 {
      let b1 = decode_percent_byte(s, i + 3)
      let b2 = decode_percent_byte(s, i + 6)
      let b3 = decode_percent_byte(s, i + 9)
      if b1 < 0x80 ||
        b1 > 0xBF ||
        b2 < 0x80 ||
        b2 > 0xBF ||
        b3 < 0x80 ||
        b3 > 0xBF {
        return None
      }
      if (b0 == 0xF0 && b1 < 0x90) || (b0 == 0xF4 && b1 > 0x8F) {
        return None
      }
      let cp = ((b0 & 0x07) << 18) |
        ((b1 & 0x3F) << 12) |
        ((b2 & 0x3F) << 6) |
        (b3 & 0x3F)
      sb.write_char(cp.unsafe_to_char())
      i = i + 12
    } else {
      return None
    }
  }
  Some(sb.to_string())
}

///|
fn safe_decode_uri(value : String) -> String {
  decode_uri_component_opt(value).unwrap_or(value)
}

///|
fn strip_optional_link_title(trimmed_target : String) -> String {
  let len = trimmed_target.length()
  for i = 1; i < len; i = i + 1 {
    if code_at(trimmed_target, i) == 0x22 &&
      is_js_ws_code(code_at(trimmed_target, i - 1)) {
      return trim_js_ws_end(trimmed_target.unsafe_substring(start=0, end=i))
    }
  }
  trimmed_target
}

///|
fn strip_outer_angle_brackets(s : String) -> String {
  let len = s.length()
  if len == 0 {
    return s
  }
  let start = if code_at(s, 0) == 0x3C { 1 } else { 0 }
  let end = if len > start && code_at(s, len - 1) == 0x3E {
    len - 1
  } else {
    len
  }
  if start == 0 && end == len {
    s
  } else {
    s.unsafe_substring(start~, end~)
  }
}

///|
fn is_unicode_letter_char(c : Char) -> Bool {
  if c.is_ascii_alphabetic() {
    return true
  }
  if c < '\u{00AA}' {
    return false
  }
  c
  is ('\u00AA'
  | '\u00B5'
  | '\u00BA'
  | '\u00C0'..='\u00D6'
  | '\u00D8'..='\u00F6'
  | '\u00F8'..='\u02C1'
  | '\u02C6'..='\u02D1'
  | '\u02E0'..='\u02E4'
  | '\u02EC'
  | '\u02EE'
  | '\u0370'..='\u0374'
  | '\u0376'..='\u0377'
  | '\u037A'..='\u037D'
  | '\u037F'
  | '\u0386'
  | '\u0388'..='\u038A'
  | '\u038C'
  | '\u038E'..='\u03A1'
  | '\u03A3'..='\u03F5'
  | '\u03F7'..='\u0481'
  | '\u048A'..='\u052F'
  | '\u0531'..='\u0556'
  | '\u0559'
  | '\u0560'..='\u0588'
  | '\u05D0'..='\u05EA'
  | '\u05EF'..='\u05F2'
  | '\u0620'..='\u064A'
  | '\u066E'..='\u066F'
  | '\u0671'..='\u06D3'
  | '\u06D5'
  | '\u06E5'..='\u06E6'
  | '\u06EE'..='\u06EF'
  | '\u06FA'..='\u06FC'
  | '\u06FF'
  | '\u0710'
  | '\u0712'..='\u072F'
  | '\u074D'..='\u07A5'
  | '\u07B1'
  | '\u07CA'..='\u07EA'
  | '\u0800'..='\u0815'
  | '\u0840'..='\u0858'
  | '\u08A0'..='\u08C9'
  | '\u0904'..='\u0939'
  | '\u093D'
  | '\u0950'
  | '\u0958'..='\u0961'
  | '\u0971'..='\u0980'
  | '\u0985'..='\u09B9'
  | '\u0A05'..='\u0A39'
  | '\u0A85'..='\u0AB9'
  | '\u0B05'..='\u0B39'
  | '\u0B85'..='\u0BB9'
  | '\u0C05'..='\u0C39'
  | '\u0C85'..='\u0CB9'
  | '\u0D05'..='\u0D3A'
  | '\u0D85'..='\u0DC6'
  | '\u0E01'..='\u0E30'
  | '\u0E32'..='\u0E33'
  | '\u0E40'..='\u0E46'
  | '\u0E81'..='\u0EB0'
  | '\u0F40'..='\u0F6C'
  | '\u1000'..='\u102A'
  | '\u10A0'..='\u10FA'
  | '\u1100'..='\u1248'
  | '\u13A0'..='\u166C'
  | '\u16A0'..='\u16EA'
  | '\u1780'..='\u17B3'
  | '\u1820'..='\u1878'
  | '\u1D00'..='\u1DBF'
  | '\u1E00'..='\u1FBC'
  | '\u2071'
  | '\u207F'
  | '\u2090'..='\u209C'
  | '\u2C00'..='\u2DFF'
  | '\u3005'..='\u3006'
  | '\u3031'..='\u3035'
  | '\u303B'..='\u303C'
  | '\u3041'..='\u3096'
  | '\u309D'..='\u309F'
  | '\u30A1'..='\u30FA'
  | '\u30FC'..='\u30FF'
  | '\u3105'..='\u312F'
  | '\u3131'..='\u318E'
  | '\u31A0'..='\u31BF'
  | '\u31F0'..='\u31FF'
  | '\u3400'..='\u4DBF'
  | '\u4E00'..='\u9FFF'
  | '\uA000'..='\uA48C'
  | '\uA4D0'..='\uA60C'
  | '\uA640'..='\uA66E'
  | '\uA722'..='\uA7FF'
  | '\uAC00'..='\uD7A3'
  | '\uF900'..='\uFAFF'
  | '\uFB00'..='\uFD3D'
  | '\uFE70'..='\uFEFC'
  | '\uFF21'..='\uFF3A'
  | '\uFF41'..='\uFF5A'
  | '\uFF66'..='\uFFDC'
  | '\u{10000}'..='\u{109FF}'
  | '\u{20000}'..='\u{2FA1F}'
  | '\u{30000}'..='\u{323AF}')
}

///|
fn is_safe_anchor(anchor : String) -> Bool {
  if anchor.length() == 0 {
    return false
  }
  let mut count = 0
  for ch in anchor {
    count = count + 1
    if count > 120 {
      return false
    }
    if ch != '_' &&
      ch != '-' &&
      !is_unicode_letter_char(ch) &&
      !ch.is_numeric() {
      return false
    }
  }
  count >= 1
}

///|
fn format_rewritten_page_link(
  label : String,
  page_id : String,
  anchor : String,
  title_by_page_id : Map[String, String],
) -> String {
  let safe_anchor = if is_safe_anchor(anchor) { "#" + anchor } else { "" }
  let token = "page:" + page_id + safe_anchor
  let trimmed_label = trim_js_ws(label)
  let target_title = match title_by_page_id.get(page_id) {
    Some(t) => trim_js_ws(t)
    None => ""
  }
  if trimmed_label.length() == 0 ||
    target_title.length() == 0 ||
    unicode_to_lower(trimmed_label) == unicode_to_lower(target_title) {
    token
  } else {
    trimmed_label + " (" + token + ")"
  }
}

///|
fn find_substring_from(s : String, needle : String, from : Int) -> Int {
  let slen = s.length()
  let nlen = needle.length()
  if from + nlen > slen {
    return -1
  }
  let view = s.unsafe_view(start=from, end=slen)
  match view.find(needle) {
    Some(rel) => from + rel
    None => -1
  }
}

///|
fn has_md_or_markdown_ext_ci(path : String) -> Int {
  let len = path.length()
  if len >= 3 &&
    path.unsafe_substring(start=len - 3, end=len).equal_ignore_ascii_case(".md") {
    3
  } else if len >= 9 &&
    path
    .unsafe_substring(start=len - 9, end=len)
    .equal_ignore_ascii_case(".markdown") {
    9
  } else {
    0
  }
}

///|
fn has_csv_ext_ci(path : String) -> Bool {
  let len = path.length()
  len >= 4 &&
  path.unsafe_substring(start=len - 4, end=len).equal_ignore_ascii_case(".csv")
}

///|
fn doc_ext_len_ci(file_name : String) -> Int {
  let md_len = has_md_or_markdown_ext_ci(file_name)
  if md_len > 0 {
    md_len
  } else if has_csv_ext_ci(file_name) {
    4
  } else {
    0
  }
}

///|
fn strip_trailing_all_ci(stem : String) -> String {
  let len = stem.length()
  if len >= 4 &&
    stem.unsafe_substring(start=len - 4, end=len).equal_ignore_ascii_case("_all") {
    stem.unsafe_substring(start=0, end=len - 4)
  } else {
    stem
  }
}

///|
/// Rewrites internal Notion links (relative `.md`/`.csv` paths and `notion.so` URLs) into native
/// `page:<pageId>` tokens and records local asset link spans in linear O(n) time, skipping fenced
/// code blocks and inline code spans.
#export_name("rewriteNotionMarkdownLinksCore")
pub fn rewrite_notion_markdown_links_core(
  markdown : String,
  current_path : String,
  export_path_entries : FixedArray[MbtKeyValue],
  notion_id_entries : FixedArray[MbtKeyValue],
  title_by_page_id_entries : FixedArray[MbtKeyValue],
) -> MbtLinkRewriteResult {
  let base_dir = dirname_posix(current_path)
  let export_path_map = kv_array_to_map(export_path_entries)
  let notion_id_map = kv_array_to_map(notion_id_entries)
  let title_map = kv_array_to_map(title_by_page_id_entries)

  let referenced_assets : Array[String] = []
  let seen_assets : Map[String, Bool] = Map([])
  let asset_occurrences : Array[MbtAssetLinkOccurrence] = []
  let mut rewritten_links = 0

  let out = StringBuilder()
  let mut out_offset = 0

  fn append_out(chunk : String) -> Unit {
    if chunk.length() > 0 {
      out.write_string(chunk)
      out_offset = out_offset + chunk.length()
    }
  }

  fn handle_link_match(
    full : String,
    label : String,
    raw_target : String,
  ) -> Unit {
    let trimmed_target = strip_outer_angle_brackets(trim_js_ws(raw_target))
    let target = trim_js_ws(strip_optional_link_title(trimmed_target))
    if target.length() == 0 ||
      target.has_prefix("#") ||
      target.has_prefix("mailto:") ||
      target.has_prefix("xmatrix:") {
      append_out(full)
      return
    }

    let (path_part, anchor_part) = match target.find("#") {
      Some(h) =>
        (
          target.unsafe_substring(start=0, end=h),
          trim_js_ws(target.unsafe_substring(start=h + 1, end=target.length())),
        )
      None => (target, "")
    }

    // 1. External Notion URL pointing to an imported page
    let is_http = (
        target.length() >= 7 &&
        target
        .unsafe_substring(start=0, end=7)
        .equal_ignore_ascii_case("http://")
      ) ||
      (
        target.length() >= 8 &&
        target
        .unsafe_substring(start=0, end=8)
        .equal_ignore_ascii_case("https://")
      )
    if is_http {
      match extract_notion_id_from_url(target) {
        Some(notion_id) =>
          match notion_id_map.get(notion_id) {
            Some(target_page_id) => {
              rewritten_links = rewritten_links + 1
              append_out(
                format_rewritten_page_link(
                  label, target_page_id, anchor_part, title_map,
                ),
              )
              return
            }
            None => ()
          }
        None => ()
      }
      append_out(full)
      return
    }

    // 2. Relative export path
    let decoded_path = safe_decode_uri(path_part)
    let joined = if base_dir.length() > 0 {
      base_dir + "/" + decoded_path
    } else {
      decoded_path
    }
    let resolved = normalize_notion_posix_path(joined)
    let lower_resolved = unicode_to_lower(resolved)

    // 2a. Internal page / database link
    match export_path_map.get(lower_resolved) {
      Some(by_path) => {
        rewritten_links = rewritten_links + 1
        append_out(
          format_rewritten_page_link(label, by_path, anchor_part, title_map),
        )
        return
      }
      None => ()
    }

    let file_name = basename_posix(resolved)
    let ext_len = doc_ext_len_ci(file_name)
    if ext_len > 0 {
      let stem_no_ext = file_name.unsafe_substring(
        start=0,
        end=file_name.length() - ext_len,
      )
      let stem = strip_trailing_all_ci(stem_no_ext)
      match strip_notion_id_suffix(stem).notionId {
        Some(path_notion_id) =>
          match notion_id_map.get(path_notion_id) {
            Some(by_id) => {
              rewritten_links = rewritten_links + 1
              append_out(
                format_rewritten_page_link(label, by_id, anchor_part, title_map),
              )
              return
            }
            None => ()
          }
        None => ()
      }
    }

    // 2b. Local asset / attachment
    if !seen_assets.contains(resolved) {
      seen_assets[resolved] = true
      referenced_assets.push(resolved)
    }
    let trimmed_lbl = trim_js_ws(label)
    let clean_label = if trimmed_lbl.length() > 0 {
      trimmed_lbl
    } else {
      basename_posix(resolved)
    }
    let span_start = out_offset
    append_out(full)
    asset_occurrences.push({
      start: span_start,
      end: out_offset,
      resolvedPath: resolved,
      label,
      cleanLabel: clean_label,
    })
  }

  fn rewrite_segment(segment : String) -> Unit {
    let slen = segment.length()
    let mut cursor = 0
    let mut i = 0
    let mut cached_close_b = -1
    let mut cached_inner_open = -1
    let mut cached_close_p = -1

    while i < slen {
      if code_at(segment, i) != 0x5B {
        i = i + 1
        continue
      }
      let close_b = if cached_close_b >= i + 1 {
        cached_close_b
      } else {
        find_code_from_str(segment, i + 1, 0x5D)
      }
      if close_b < 0 {
        break
      }
      cached_close_b = close_b

      let inner_open = if cached_inner_open >= i + 1 {
        cached_inner_open
      } else {
        find_code_from_str(segment, i + 1, 0x5B)
      }
      if inner_open >= 0 {
        cached_inner_open = inner_open
      }
      if inner_open >= 0 && inner_open < close_b {
        i = inner_open
        continue
      }
      if close_b + 1 >= slen || code_at(segment, close_b + 1) != 0x28 {
        i = close_b + 1
        continue
      }
      let close_p = if cached_close_p >= close_b + 2 {
        cached_close_p
      } else {
        find_code_from_str(segment, close_b + 2, 0x29)
      }
      if close_p < 0 {
        break
      }
      cached_close_p = close_p

      if close_p == close_b + 2 {
        i = close_p + 1
        continue
      }

      let start = if i > cursor && code_at(segment, i - 1) == 0x21 {
        i - 1
      } else {
        i
      }
      let full = segment.unsafe_substring(start~, end=close_p + 1)
      let label = segment.unsafe_substring(start=i + 1, end=close_b)
      let raw_target = segment.unsafe_substring(start=close_b + 2, end=close_p)
      if start > cursor {
        append_out(segment.unsafe_substring(start=cursor, end=start))
      }
      handle_link_match(full, label, raw_target)
      cursor = close_p + 1
      i = cursor
    }
    if cursor == 0 {
      append_out(segment)
    } else if cursor < slen {
      append_out(segment.unsafe_substring(start=cursor, end=slen))
    }
  }

  fn rewrite_outside_inline_code(line : String) -> Unit {
    if !line.contains("`") {
      rewrite_segment(line)
      return
    }
    let llen = line.length()
    let mut cursor = 0
    let mut i = 0
    while i < llen {
      if code_at(line, i) != 0x60 {
        i = i + 1
        continue
      }
      let mut tick_end = i
      while tick_end < llen && code_at(line, tick_end) == 0x60 {
        tick_end = tick_end + 1
      }
      let fence_str = line.unsafe_substring(start=i, end=tick_end)
      let close = find_substring_from(line, fence_str, tick_end)
      if close < 0 {
        break
      }
      rewrite_segment(line.unsafe_substring(start=cursor, end=i))
      let after_close = close + fence_str.length()
      append_out(line.unsafe_substring(start=i, end=after_close))
      cursor = after_close
      i = cursor
    }
    rewrite_segment(line.unsafe_substring(start=cursor, end=llen))
  }

  let lines = split_lines_lf(markdown)
  let fence : FenceTracker = { active: false, marker: 0 }
  for idx = 0; idx < lines.length(); idx = idx + 1 {
    if idx > 0 {
      append_out("\n")
    }
    let line = lines[idx]
    let toggled = update_fence_state(trim_js_ws(line), fence)
    if toggled || fence.active {
      append_out(line)
    } else {
      rewrite_outside_inline_code(line)
    }
  }

  {
    markdown: out.to_string(),
    referencedAssets: FixedArray::from_array(referenced_assets),
    rewrittenLinks: rewritten_links,
    assetOccurrences: FixedArray::from_array(asset_occurrences),
  }
}

///|
fn strip_leading_h1(markdown : String) -> (String?, String) {
  // Matches `const trimmed = markdown.trimStart(); const match = /^#\s+([^\n]+)(?:\n|$)/u.exec(trimmed);`
  let trimmed = trim_js_ws_start(markdown)
  let len = trimmed.length()
  if len < 3 || code_at(trimmed, 0) != 0x23 || !is_js_ws_code(code_at(trimmed, 1)) {
    return (None, trimmed)
  }
  let mut ws_end = 1
  while ws_end < len && is_js_ws_code(code_at(trimmed, ws_end)) {
    ws_end = ws_end + 1
  }
  if ws_end < len && code_at(trimmed, ws_end) != 0x0A {
    let nl = find_code_from_str(trimmed, ws_end, 0x0A)
    let line_end = if nl >= 0 { nl } else { len }
    let h1 = trim_js_ws(trimmed.unsafe_substring(start=ws_end, end=line_end))
    let match_end = if nl >= 0 { nl + 1 } else { len }
    let rest = trim_js_ws_start(
      trimmed.unsafe_substring(start=match_end, end=len),
    )
    return (Some(h1), rest)
  }
  // Backtrack greedy `\s+` if whitespace ran into `\n` or EOF so `([^\n]+)` gets >= 1 non-`\n` char if possible.
  let mut pos = 1
  while pos < len && is_js_ws_code(code_at(trimmed, pos)) {
    pos = pos + 1
  }
  // Find first line starting after index 1 that has at least 1 non-`\n` char after at least 1 `\s`.
  let first_nl = find_code_from_str(trimmed, 1, 0x0A)
  if first_nl > 2 {
    // `#` + >= 2 non-`\n` whitespace chars before `\n`: `\s+` matches up to `first_nl - 1`, `([^\n]+)` matches `[first_nl - 1 .. first_nl]`.
    let h1 = trim_js_ws(
      trimmed.unsafe_substring(start=first_nl - 1, end=first_nl),
    )
    let rest = trim_js_ws_start(
      trimmed.unsafe_substring(start=first_nl + 1, end=len),
    )
    return (Some(h1), rest)
  }
  if first_nl < 0 && len >= 3 {
    let h1 = trim_js_ws(trimmed.unsafe_substring(start=len - 1, end=len))
    return (Some(h1), "")
  }
  (None, trimmed)
}

///|
fn has_ignored_macos_segment(path : String) -> Bool {
  for seg in path.split("/") {
    if seg == "__MACOSX" || seg == ".DS_Store" {
      return true
    }
  }
  false
}

///|
fn first_slash_segment(path : String) -> String {
  match path.find("/") {
    Some(idx) => path.unsafe_substring(start=0, end=idx)
    None => path
  }
}

///|
fn compare_path_locale_like(a : String, b : String) -> Int {
  let cmp_ci = a.compare_ignore_ascii_case(b)
  if cmp_ci != 0 {
    cmp_ci
  } else {
    // In `localeCompare`, lowercase sorts before uppercase ('a' < 'A').
    let min_len = if a.length() < b.length() { a.length() } else { b.length() }
    for i = 0; i < min_len; i = i + 1 {
      let ca = code_at(a, i)
      let cb = code_at(b, i)
      if ca != cb {
        let la = ascii_lower_code(ca)
        let lb = ascii_lower_code(cb)
        if la == lb {
          // Higher ASCII code is lowercase ('a'=97 > 'A'=65), which comes first in localeCompare.
          return if ca > cb { -1 } else { 1 }
        }
        return if ca < cb { -1 } else { 1 }
      }
    }
    a.lexical_compare(b)
  }
}

///|
priv struct TextFileEntry {
  path : String
  text : String
}

///|
priv struct CsvCanonicalEntry {
  mut path : String
  mut text : String
  aliases : Array[String]
  mut is_all : Bool
}

///|
priv struct FolderOwner {
  source_key : String
  kind : String
}

///|
priv struct RawExportPage {
  source_key : String
  notion_id : String?
  dir_path : String
  folder_owned : String
  export_path : String
  title : String
  mut raw_body : String
  source_kind : String
  alias_paths : Array[String]
}

///|
/// Parses a flat list of Notion Markdown & CSV export entries into a clean page hierarchy + asset index.
#export_name("parseNotionExportEntries")
pub fn parse_notion_export_entries(
  entries : FixedArray[MbtExportFileEntry],
  default_workspace_name : String,
) -> MbtParsedNotionExport {
  let cleaned : Array[MbtExportFileEntry] = []
  for i = 0; i < entries.length(); i = i + 1 {
    let e = entries[i]
    let norm_path = normalize_notion_posix_path(e.path)
    if norm_path.length() > 0 && !has_ignored_macos_segment(norm_path) {
      cleaned.push({ path: norm_path, text: e.text })
    }
  }

  let mut workspace_name = default_workspace_name
  let top_segments : Array[String] = []
  let seen_top : Map[String, Bool] = Map([])
  for entry in cleaned {
    let top = first_slash_segment(entry.path)
    if !seen_top.contains(top) {
      seen_top[top] = true
      top_segments.push(top)
    }
  }

  let normalized_entries : Array[MbtExportFileEntry] = if top_segments.length() ==
    1 {
    let sole = top_segments[0]
    let mut all_nested = true
    for entry in cleaned {
      if !entry.path.contains("/") {
        all_nested = false
        break
      }
    }
    if all_nested {
      let stripped_root = strip_notion_id_suffix(sole).title
      let is_export_prefix = stripped_root.length() >= 7 &&
        stripped_root
        .unsafe_substring(start=0, end=7)
        .equal_ignore_ascii_case("export-")
      if stripped_root.length() > 0 && !is_export_prefix {
        workspace_name = stripped_root
      }
      let sliced : Array[MbtExportFileEntry] = []
      let cut = sole.length() + 1
      for entry in cleaned {
        sliced.push({
          path: entry.path.unsafe_substring(start=cut, end=entry.path.length()),
          text: entry.text,
        })
      }
      sliced
    } else {
      cleaned
    }
  } else {
    cleaned
  }

  let md_entries : Array[TextFileEntry] = []
  let csv_entries : Array[TextFileEntry] = []
  let asset_paths : Array[String] = []

  for entry in normalized_entries {
    if has_md_or_markdown_ext_ci(entry.path) > 0 {
      match entry.text {
        Some(t) => md_entries.push({ path: entry.path, text: t })
        None => asset_paths.push(entry.path)
      }
    } else if has_csv_ext_ci(entry.path) {
      match entry.text {
        Some(t) => csv_entries.push({ path: entry.path, text: t })
        None => asset_paths.push(entry.path)
      }
    } else {
      asset_paths.push(entry.path)
    }
  }

  // Deduplicate `<base>_all.csv` vs `<base>.csv`: prefer `_all.csv` and record the other as an alias path.
  let csv_by_canonical : Map[String, CsvCanonicalEntry] = Map([])
  for entry in csv_entries {
    let plen = entry.path.length()
    let is_all = plen >= 8 &&
      entry.path
      .unsafe_substring(start=plen - 8, end=plen)
      .equal_ignore_ascii_case("_all.csv")
    let canonical = if is_all {
      unicode_to_lower(
        entry.path.unsafe_substring(start=0, end=plen - 8) + ".csv",
      )
    } else {
      unicode_to_lower(entry.path)
    }
    let lower_path = unicode_to_lower(entry.path)
    match csv_by_canonical.get(canonical) {
      None =>
        csv_by_canonical[canonical] = {
          path: entry.path,
          text: entry.text,
          aliases: [lower_path],
          is_all,
        }
      Some(existing) =>
        if is_all && !existing.is_all {
          existing.path = entry.path
          existing.text = entry.text
          existing.aliases.push(lower_path)
          existing.is_all = true
        } else {
          existing.aliases.push(lower_path)
        }
    }
  }

  let page_by_folder_path : Map[String, FolderOwner] = Map([])
  let raw_pages : Array[RawExportPage] = []
  let used_source_keys : Map[String, Bool] = Map([])

  fn unique_source_key(notion_id : String?, fallback_path : String) -> String {
    let base = match notion_id {
      Some(nid) => "notion:" + nid
      None => "notion-path:" + unicode_to_lower(fallback_path)
    }
    if !used_source_keys.contains(base) {
      used_source_keys[base] = true
      return base
    }
    let disambiguated = "notion-path:" + unicode_to_lower(fallback_path)
    used_source_keys[disambiguated] = true
    disambiguated
  }

  // 1. Register Markdown pages
  md_entries.sort_by((a, b) => compare_path_locale_like(a.path, b.path))
  for entry in md_entries {
    let dir_path = dirname_posix(entry.path)
    let file_name = basename_posix(entry.path)
    let ext_len = has_md_or_markdown_ext_ci(file_name)
    let base_name = file_name.unsafe_substring(
      start=0,
      end=file_name.length() - ext_len,
    )
    let suffix_res = strip_notion_id_suffix(base_name)
    let cleaned_md = clean_notion_export_markdown(entry.text)
    let (h1_opt, rest) = strip_leading_h1(cleaned_md)
    let raw_title = match h1_opt {
      Some(h1) => if h1.length() > 0 { h1 } else { suffix_res.title }
      None => suffix_res.title
    }
    let title = safe_notion_page_title(Some(raw_title), "Untitled")
    let source_key = unique_source_key(suffix_res.notionId, entry.path)
    let folder_owned = if dir_path.length() > 0 {
      dir_path + "/" + base_name
    } else {
      base_name
    }
    page_by_folder_path[unicode_to_lower(folder_owned)] = {
      source_key,
      kind: "page",
    }
    raw_pages.push({
      source_key,
      notion_id: suffix_res.notionId,
      dir_path,
      folder_owned,
      export_path: entry.path,
      title,
      raw_body: rest,
      source_kind: "page",
      alias_paths: [unicode_to_lower(entry.path)],
    })
  }

  // 2. Register CSV database pages
  let csv_canon_list : Array[CsvCanonicalEntry] = []
  for _k, v in csv_by_canonical {
    csv_canon_list.push(v)
  }
  csv_canon_list.sort_by((a, b) => compare_path_locale_like(a.path, b.path))

  for entry in csv_canon_list {
    let dir_path = dirname_posix(entry.path)
    let file_name = basename_posix(entry.path)
    let cut_ext = if file_name.length() >= 8 &&
      file_name
      .unsafe_substring(start=file_name.length() - 8, end=file_name.length())
      .equal_ignore_ascii_case("_all.csv") {
      8
    } else {
      4
    }
    let base_name = file_name.unsafe_substring(
      start=0,
      end=file_name.length() - cut_ext,
    )
    let suffix_res = strip_notion_id_suffix(base_name)
    let folder_owned = if dir_path.length() > 0 {
      dir_path + "/" + base_name
    } else {
      base_name
    }
    let lower_owned = unicode_to_lower(folder_owned)
    if page_by_folder_path.contains(lower_owned) {
      let mut attached = false
      for p in raw_pages {
        if unicode_to_lower(p.folder_owned) == lower_owned {
          for al in entry.aliases {
            p.alias_paths.push(al)
          }
          let table_md = csv_to_markdown_table(
            entry.text,
            FixedArray::from_array([]),
            500,
          ).markdown
          p.raw_body = if p.raw_body.length() > 0 {
            p.raw_body + "\n\n" + table_md
          } else {
            table_md
          }
          attached = true
          break
        }
      }
      if attached {
        continue
      }
    }
    let source_key = unique_source_key(suffix_res.notionId, entry.path)
    page_by_folder_path[lower_owned] = { source_key, kind: "database" }
    let aliases_copy : Array[String] = []
    for al in entry.aliases {
      aliases_copy.push(al)
    }
    raw_pages.push({
      source_key,
      notion_id: suffix_res.notionId,
      dir_path,
      folder_owned,
      export_path: entry.path,
      title: safe_notion_page_title(Some(suffix_res.title), "Database"),
      raw_body: entry.text,
      source_kind: "database",
      alias_paths: aliases_copy,
    })
  }

  // 3. Synthesize missing intermediate folder pages
  let folder_pages : Map[String, MbtParsedExportPage] = Map([])
  fn ensure_folder(folder_path : String) -> String? {
    if folder_path.length() == 0 {
      return None
    }
    let lower = unicode_to_lower(folder_path)
    match page_by_folder_path.get(lower) {
      Some(direct) => return Some(direct.source_key)
      None => ()
    }
    match folder_pages.get(lower) {
      Some(existing_synth) => return Some(existing_synth.sourceKey)
      None => ()
    }
    let parent_folder = dirname_posix(folder_path)
    let parent_sk = ensure_folder(parent_folder)
    let seg = basename_posix(folder_path)
    let suffix_res = strip_notion_id_suffix(seg)
    let source_key = unique_source_key(
      suffix_res.notionId,
      "folder:" + folder_path,
    )
    page_by_folder_path[lower] = { source_key, kind: "folder" }
    folder_pages[lower] = {
      sourceKey: source_key,
      notionId: suffix_res.notionId,
      parentSourceKey: parent_sk,
      exportPath: folder_path,
      title: safe_notion_page_title(Some(suffix_res.title), "Untitled"),
      rawBody: "",
      sourceKind: "folder",
      aliasPaths: FixedArray::from_array([]),
    }
    Some(source_key)
  }

  let all_pages : Array[MbtParsedExportPage] = []
  let finalized : Array[MbtParsedExportPage] = []
  for page in raw_pages {
    let parent_owner = if page.dir_path.length() > 0 {
      page_by_folder_path.get(unicode_to_lower(page.dir_path))
    } else {
      None
    }
    let parent_sk = match parent_owner {
      Some(owner) => Some(owner.source_key)
      None => ensure_folder(page.dir_path)
    }
    let final_kind = match parent_owner {
      Some(owner) =>
        if page.source_kind == "page" && owner.kind == "database" {
          "database_row"
        } else {
          page.source_kind
        }
      None => page.source_kind
    }
    finalized.push({
      sourceKey: page.source_key,
      notionId: page.notion_id,
      parentSourceKey: parent_sk,
      exportPath: page.export_path,
      title: page.title,
      rawBody: page.raw_body,
      sourceKind: final_kind,
      aliasPaths: FixedArray::from_array(page.alias_paths),
    })
  }

  for _k, fp in folder_pages {
    all_pages.push(fp)
  }
  for fp in finalized {
    all_pages.push(fp)
  }

  asset_paths.sort_by((a, b) => a.lexical_compare(b))

  {
    workspaceName: workspace_name,
    pages: FixedArray::from_array(all_pages),
    assetPaths: FixedArray::from_array(asset_paths),
  }
}
