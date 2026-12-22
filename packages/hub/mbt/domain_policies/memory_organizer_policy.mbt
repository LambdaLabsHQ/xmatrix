///|
pub(all) struct MbtParsedMemoryOrganizerRequest {
  channelId : String
  spaceId : String
  throughSequence : Double
  throughContentRevision : Double
  phase : String
  targetPageId : String?
  nonce : String
  retried : Bool
}

///|
pub(all) struct MbtPreparedTriageAnswer {
  action : String
  pageId : String?
  title : String?
  body : String?
  summary : String?
  reason : String?
  parentPageId : String?
  hasTargetPage : Bool
  hasTitle : Bool
  hasNonEmptyBody : Bool
}

///|
pub(all) struct MbtMemorySectionUpdate {
  sectionId : String
  remove : Bool
  body : String
}

///|
pub(all) struct MbtPreparedReconcileAnswer {
  action : String
  updates : FixedArray[MbtMemorySectionUpdate]
  hasSectionUpdates : Bool
  hasNonEmptyBody : Bool
  reason : String?
  summary : String?
}

///|
pub(all) struct MbtMemoryTreePage {
  pageId : String
  parentPageId : String?
  title : String
  accessMode : String
  canEdit : Bool
  summary : String?
}

///|
pub(all) struct MbtMemoryLinkedPage {
  pageId : String
  title : String
  hasHeadRevision : Bool
  headRevision : Int
  updatedAt : String?
  readOnly : Bool
}

///|
pub(all) struct MbtPreparedCreateCheck {
  hasParentId : Bool
  parentValidAndCompatible : Bool
  spaceHasHierarchy : Bool
  hasDuplicatePage : Bool
  duplicatePageId : String?
}

///|
pub(all) struct MbtReconcileOutlineItem {
  id : String
  depth : Int
  title : String
  chars : Int
}

///|
pub(all) struct MbtReconcileBlockItem {
  id : String
  depth : Int
  title : String
  start : Int
  end : Int
  childIds : FixedArray[String]
}

///|
pub(all) struct MbtMatchedSectionBlock {
  id : String
  depth : Int
}

///|
pub(all) struct MbtFlowActivityWindow {
  firstActivityAtMs : Double
  lastActivityAtMs : Double
}

///|
#export_name("isMemoryOrganizerExcludedChannel")
pub fn is_memory_organizer_excluded_channel(
  createdBy : String?,
  spaceDreamScope : String?,
) -> Bool {
  match createdBy {
    Some(c) => if c == "space-dream" || c == "page-import" { return true }
    None => ()
  }
  match spaceDreamScope {
    Some(s) => trim_js(s).length() > 0
    None => false
  }
}

///|
fn strip_non_hex_lower(s : String) -> String {
  let buf = StringBuilder()
  let lower = s.to_lower()
  for i = 0; i < lower.length(); i = i + 1 {
    let c = lower.code_unit_at(i).to_int()
    if is_ascii_digit(c) || (c >= 0x61 && c <= 0x66) {
      buf.write_string(slice_str(lower, i, i + 1))
    }
  }
  buf.to_string()
}

///|
fn strip_hyphens(s : String) -> String {
  let buf = StringBuilder()
  for i = 0; i < s.length(); i = i + 1 {
    if s.code_unit_at(i).to_int() != 0x2D {
      buf.write_string(slice_str(s, i, i + 1))
    }
  }
  buf.to_string()
}

///|
fn trunc_nonneg_int64_str(v : Double) -> String {
  if !is_finite_double(v) || v <= 0.0 {
    return "0"
  }
  v.floor().to_int64().to_string()
}

///|
#export_name("buildMemoryOrganizerRequestId")
pub fn build_memory_organizer_request_id(
  channelId : String,
  spaceId : String,
  throughSequence : Double,
  throughContentRevision : Double,
  targetPageId : String?,
  nonce : String?,
  fallbackUuid : String,
  retry : Bool,
) -> String {
  let seq = trunc_nonneg_int64_str(throughSequence)
  let rev = trunc_nonneg_int64_str(throughContentRevision)
  let suffix = if retry { ":retry" } else { "" }
  match targetPageId {
    Some(pid) =>
      if pid.length() > 0 {
        let base_nonce = match nonce {
          Some(n) => n
          None => fallbackUuid
        }
        let raw_hex = strip_non_hex_lower(base_nonce)
        let clean_nonce = if raw_hex.length() >= 8 {
          slice_str(raw_hex, 0, 12)
        } else {
          slice_str(strip_hyphens(fallbackUuid), 0, 12)
        }
        return "memory-organizer:" + channelId + ":" + spaceId + ":" + seq + ":r" + rev + ":p:" + pid + ":" + clean_nonce + suffix
      }
    None => ()
  }
  let n = match nonce {
    Some(v) => v
    None => fallbackUuid
  }
  "memory-organizer:" + channelId + ":" + spaceId + ":" + seq + ":r" + rev + ":" + n + suffix
}

///|
fn is_valid_mo_nonce(s : String) -> Bool {
  let len = s.length()
  if len < 8 || len > 36 {
    return false
  }
  for i = 0; i < len; i = i + 1 {
    let c = s.code_unit_at(i).to_int()
    if !is_ascii_digit(c) && !(c >= 0x61 && c <= 0x66) && c != 0x2D {
      return false
    }
  }
  true
}

///|
fn is_valid_mo_digits(s : String) -> Bool {
  let len = s.length()
  if len < 1 || len > 12 {
    return false
  }
  for i = 0; i < len; i = i + 1 {
    if !is_ascii_digit(s.code_unit_at(i).to_int()) {
      return false
    }
  }
  true
}

///|
#export_name("memoryOrganizerRequest")
pub fn memory_organizer_request(
  requestId : String,
) -> MbtParsedMemoryOrganizerRequest? {
  if !str_starts_with(requestId, "memory-organizer:") {
    return None
  }
  let parts = split_char(requestId, 0x3A)
  let mut count = parts.length()
  let mut retried = false
  if count > 0 && parts[count - 1] == "retry" {
    retried = true
    count = count - 1
  }
  if count != 6 && count != 8 {
    return None
  }
  let channel_id = parts[1]
  let space_id = parts[2]
  let seq_str = parts[3]
  let rev_raw = parts[4]
  if channel_id.length() < 1 || channel_id.length() > 100 ||
    space_id.length() < 1 || space_id.length() > 100 ||
    !is_valid_mo_digits(seq_str) ||
    !str_starts_with(rev_raw, "r") {
    return None
  }
  let rev_str = slice_str(rev_raw, 1, rev_raw.length())
  if !is_valid_mo_digits(rev_str) {
    return None
  }
  let seq_val = parse_nonneg_int64(seq_str).to_double()
  let rev_val = parse_nonneg_int64(rev_str).to_double()
  if count == 8 {
    if parts[5] != "p" {
      return None
    }
    let target_page_id = parts[6]
    let nonce = parts[7]
    if target_page_id.length() < 1 || target_page_id.length() > 64 || !is_valid_mo_nonce(nonce) {
      return None
    }
    return Some({
      channelId: channel_id,
      spaceId: space_id,
      throughSequence: seq_val,
      throughContentRevision: rev_val,
      phase: "reconcile",
      targetPageId: Some(target_page_id),
      nonce,
      retried,
    })
  }
  let nonce = parts[5]
  if !is_valid_mo_nonce(nonce) {
    return None
  }
  Some({
    channelId: channel_id,
    spaceId: space_id,
    throughSequence: seq_val,
    throughContentRevision: rev_val,
    phase: "triage",
    targetPageId: None,
    nonce,
    retried,
  })
}

///|
#export_name("extractJsonObjectString")
pub fn extract_json_object_string(raw : String) -> String? {
  let trimmed = trim_js(raw)
  let candidate = if trimmed.length() >= 6 &&
    str_starts_with(trimmed, "```") &&
    str_ends_with(trimmed, "```") {
    let after_fence = slice_str(trimmed, 3, trimmed.length() - 3)
    if after_fence.length() >= 4 && slice_str(after_fence, 0, 4).to_lower() == "json" {
      trim_js(slice_str(after_fence, 4, after_fence.length()))
    } else {
      trim_js(after_fence)
    }
  } else {
    trimmed
  }
  let start = str_index_of_char_from(candidate, 0x7B, 0)
  let end = str_last_index_of_char(candidate, 0x7D)
  if start < 0 || end <= start {
    return None
  }
  let slice = slice_str(candidate, start, end + 1)
  try {
    match @json.parse(slice) {
      Object(_) => Some(slice)
      _ => None
    }
  } catch {
    _ => None
  }
}

///|
fn mo_non_empty_json_string(j : Json?, max_len : Int) -> String? {
  match j {
    Some(String(s)) => {
      let t = trim_js(s)
      if t.length() == 0 || t.length() > max_len { None } else { Some(t) }
    }
    _ => None
  }
}

///|
fn mo_clean_page_ref(j : Json?) -> String? {
  let raw = match mo_non_empty_json_string(j, 140) {
    Some(s) => s
    None => return None
  }
  let cleaned = if raw.length() >= 5 && slice_str(raw, 0, 5).to_lower() == "page:" {
    trim_js(slice_str(raw, 5, raw.length()))
  } else {
    raw
  }
  let lower = cleaned.to_lower()
  if cleaned.length() == 0 || lower == "root" || lower == "null" || cleaned.length() > 128 {
    None
  } else {
    Some(cleaned)
  }
}

///|
#export_name("prepareMemoryOrganizerAnswer")
pub fn prepare_memory_organizer_answer(raw : String) -> MbtPreparedTriageAnswer? {
  let slice = match extract_json_object_string(raw) {
    Some(s) => s
    None => return None
  }
  let obj = parse_json_obj_or_empty(slice)
  let raw_action = match obj.get("action") {
    Some(String(a)) => a
    _ => return None
  }
  let action = if raw_action == "update_section" { "update_page" } else { raw_action }
  if action != "skip" && action != "update_page" && action != "create_page" {
    return None
  }
  let page_id = mo_clean_page_ref(obj.get("pageId"))
  let title = mo_non_empty_json_string(obj.get("title"), 160)
  let body = mo_non_empty_json_string(obj.get("body"), 32000)
  let summary = mo_non_empty_json_string(obj.get("summary"), 240)
  let reason = mo_non_empty_json_string(obj.get("reason"), 240)
  let parent_page_id = mo_clean_page_ref(obj.get("parentPageId"))
  Some({
    action,
    pageId: page_id,
    title,
    body,
    summary,
    reason,
    parentPageId: parent_page_id,
    hasTargetPage: page_id is Some(_),
    hasTitle: title is Some(_),
    hasNonEmptyBody: body is Some(_),
  })
}

///|
#export_name("prepareMemoryOrganizerReconcileAnswer")
pub fn prepare_memory_organizer_reconcile_answer(
  raw : String,
) -> MbtPreparedReconcileAnswer? {
  let slice = match extract_json_object_string(raw) {
    Some(s) => s
    None => return None
  }
  let obj = parse_json_obj_or_empty(slice)
  let raw_action = match obj.get("action") {
    Some(String(a)) => a
    _ => return None
  }
  if raw_action != "skip" && raw_action != "apply_sections" && raw_action != "update_section" {
    return None
  }
  let reason = mo_non_empty_json_string(obj.get("reason"), 240)
  let summary = mo_non_empty_json_string(obj.get("summary"), 240)
  let updates : Array[MbtMemorySectionUpdate] = []
  let seen : Map[String, Bool] = Map([])
  fn push_update(item : Map[String, Json]) -> Unit {
    if updates.length() >= 8 {
      return
    }
    let section_id = match mo_non_empty_json_string(item.get("sectionId"), 128) {
      Some(id) => id
      None => return
    }
    let dedup_key = section_id.to_lower()
    if dedup_key != "new" && seen.contains(dedup_key) {
      return
    }
    if json_bool_val(item, "remove") {
      if dedup_key == "new" {
        return
      }
      seen[dedup_key] = true
      updates.push({ sectionId: section_id, remove: true, body: "" })
      return
    }
    let body = match mo_non_empty_json_string(item.get("body"), 24000) {
      Some(b) => b
      None => return
    }
    if dedup_key != "new" {
      seen[dedup_key] = true
    }
    updates.push({ sectionId: section_id, remove: false, body })
  }
  if raw_action == "apply_sections" {
    match obj.get("updates") {
      Some(Array(arr)) =>
        for i = 0; i < arr.length(); i = i + 1 {
          match arr[i] {
            Object(m) => push_update(m)
            _ => ()
          }
        }
      _ => ()
    }
  } else if raw_action == "update_section" {
    push_update(obj)
  }
  let has_updates = updates.length() > 0
  Some({
    action: if raw_action == "skip" { "skip" } else { "apply_sections" },
    updates: FixedArray::from_array(updates),
    hasSectionUpdates: has_updates,
    hasNonEmptyBody: has_updates,
    reason,
    summary,
  })
}

///|
fn is_mo_title_strip_char(c : Int) -> Bool {
  is_js_ws(c) || c == 0x2D || c == 0x5F || c == 0x2014 || c == 0x2013 ||
  c == 0x3A || c == 0xFF1A || c == 0x7C || c == 0xFF5C || c == 0x2F ||
  c == 0xFF0F || c == 0x28 || c == 0x29 || c == 0xFF08 || c == 0xFF09 ||
  c == 0x3010 || c == 0x3011 || c == 0x5B || c == 0x5D || c == 0x300C ||
  c == 0x300D || c == 0x300E || c == 0x300F || c == 0x2E || c == 0x2C ||
  c == 0xFF0C || c == 0x3002 || c == 0x21 || c == 0x3F || c == 0xFF01 ||
  c == 0xFF1F || c == 0x23
}

///|
#export_name("normalizeMemoryOrganizerTitle")
pub fn normalize_memory_organizer_title(title : String) -> String {
  let lower = title.to_lower()
  let buf = StringBuilder()
  let len = lower.length()
  let mut i = 0
  while i < len {
    let c = lower.code_unit_at(i).to_int()
    if !is_mo_title_strip_char(c) {
      if c >= 0xD800 && c <= 0xDBFF && i + 1 < len {
        let next = lower.code_unit_at(i + 1).to_int()
        if next >= 0xDC00 && next <= 0xDFFF {
          buf.write_string(slice_str(lower, i, i + 2))
          i = i + 2
          continue
        }
      }
      buf.write_string(slice_str(lower, i, i + 1))
    }
    i = i + 1
  }
  trim_js(buf.to_string())
}

///|
fn split_code_point_strings(s : String) -> Array[String] {
  let out : Array[String] = []
  let len = s.length()
  let mut i = 0
  while i < len {
    let c = s.code_unit_at(i).to_int()
    if c >= 0xD800 && c <= 0xDBFF && i + 1 < len {
      let next = s.code_unit_at(i + 1).to_int()
      if next >= 0xDC00 && next <= 0xDFFF {
        out.push(slice_str(s, i, i + 2))
        i = i + 2
        continue
      }
    }
    out.push(slice_str(s, i, i + 1))
    i = i + 1
  }
  out
}

///|
fn title_bigram_similarity(a : String, b : String) -> Double {
  if a.length() == 0 || b.length() == 0 {
    return 0.0
  }
  if a == b {
    return 1.0
  }
  let ca = split_code_point_strings(a)
  let cb = split_code_point_strings(b)
  if ca.length() < 2 || cb.length() < 2 {
    return 0.0
  }
  let set_a : Map[String, Bool] = Map([])
  let set_b : Map[String, Bool] = Map([])
  let mut size_a = 0
  for i = 0; i < ca.length() - 1; i = i + 1 {
    let g = ca[i] + ca[i + 1]
    if !set_a.contains(g) {
      set_a[g] = true
      size_a = size_a + 1
    }
  }
  let mut size_b = 0
  for i = 0; i < cb.length() - 1; i = i + 1 {
    let g = cb[i] + cb[i + 1]
    if !set_b.contains(g) {
      set_b[g] = true
      size_b = size_b + 1
    }
  }
  let mut overlap = 0
  for g, _ in set_a {
    if set_b.contains(g) {
      overlap = overlap + 1
    }
  }
  let union = size_a + size_b - overlap
  if union > 0 { overlap.to_double() / union.to_double() } else { 0.0 }
}

///|
#export_name("prepareMemoryOrganizerCreate")
pub fn prepare_memory_organizer_create(
  flowMode : String?,
  parentPageId : String?,
  title : String,
  treePages : FixedArray[MbtMemoryTreePage],
  linkedPages : FixedArray[MbtMemoryLinkedPage],
  hasFlowFirstActivityMs : Bool,
  flowFirstActivityMs : Double,
) -> MbtPreparedCreateCheck {
  let mut space_has_hierarchy = false
  let mut parent_valid = false
  let flow_is_closed = match flowMode {
    Some(m) => m == "closed"
    None => false
  }
  for i = 0; i < treePages.length(); i = i + 1 {
    let page = treePages[i]
    if page.parentPageId is Some(_) {
      space_has_hierarchy = true
    }
    match parentPageId {
      Some(pid) =>
        if page.pageId == pid {
          parent_valid = page.canEdit && (flow_is_closed || page.accessMode != "restricted")
        }
      None => ()
    }
  }
  let norm_new = normalize_memory_organizer_title(title)
  let mut duplicate_id : String? = None
  if norm_new.length() >= 2 {
    for i = 0; i < treePages.length(); i = i + 1 {
      if normalize_memory_organizer_title(treePages[i].title) == norm_new {
        duplicate_id = Some(treePages[i].pageId)
        break
      }
    }
  }
  if duplicate_id is None {
    for i = 0; i < linkedPages.length(); i = i + 1 {
      let linked = linkedPages[i]
      if linked.readOnly {
        continue
      }
      let norm_linked = normalize_memory_organizer_title(linked.title)
      if norm_new.length() >= 2 && norm_linked.length() >= 2 {
        let min_len = if norm_new.length() < norm_linked.length() {
          norm_new.length()
        } else {
          norm_linked.length()
        }
        let contained = min_len >= 6 &&
          (str_contains(norm_new, norm_linked) || str_contains(norm_linked, norm_new))
        if contained || title_bigram_similarity(norm_new, norm_linked) >= 0.6 {
          duplicate_id = Some(linked.pageId)
          break
        }
      }
      if hasFlowFirstActivityMs && linked.hasHeadRevision && linked.headRevision == 1 {
        match linked.updatedAt {
          Some(ua) => {
            let upd_ms = parse_iso_timestamp_ms(ua)
            if is_finite_double(upd_ms) && upd_ms >= flowFirstActivityMs - 60000.0 {
              duplicate_id = Some(linked.pageId)
              break
            }
          }
          None => ()
        }
      }
    }
  }
  {
    hasParentId: parentPageId is Some(_),
    parentValidAndCompatible: parent_valid,
    spaceHasHierarchy: space_has_hierarchy,
    hasDuplicatePage: duplicate_id is Some(_),
    duplicatePageId: duplicate_id,
  }
}

///|
fn mo_clip_summary(text : String?) -> String {
  let raw = match text {
    Some(t) => t
    None => return ""
  }
  // Collapse whitespace runs to single spaces and trim
  let buf = StringBuilder()
  let mut in_ws = false
  let mut started = false
  for i = 0; i < raw.length(); i = i + 1 {
    let c = raw.code_unit_at(i).to_int()
    if is_js_ws(c) {
      if started {
        in_ws = true
      }
    } else {
      if in_ws {
        buf.write_char(' ')
        in_ws = false
      }
      started = true
      buf.write_string(slice_str(raw, i, i + 1))
    }
  }
  let compact = buf.to_string()
  if compact.length() == 0 {
    return ""
  }
  let (clipped, rem) = clip_code_points(compact, 72)
  if rem > 0 { clipped + "…" } else { clipped }
}

///|
fn repeat_two_spaces(depth : Int) -> String {
  let buf = StringBuilder()
  for i = 0; i < depth; i = i + 1 {
    buf.write_string("  ")
  }
  buf.to_string()
}

///|
#export_name("formatMemoryOrganizerTree")
pub fn format_memory_organizer_tree(
  pages : FixedArray[MbtMemoryTreePage],
  maxBytes : Int,
  maxPages : Int,
) -> String {
  if pages.length() == 0 {
    return "(no existing Memory pages)"
  }
  let limit = if maxPages < pages.length() { maxPages } else { pages.length() }
  let by_id : Map[String, Bool] = Map([])
  for i = 0; i < pages.length(); i = i + 1 {
    by_id[pages[i].pageId] = true
  }
  let children_by_parent : Map[String, Array[Int]] = Map([])
  let root_key = "\u{0000}__root__"
  for i = 0; i < pages.length(); i = i + 1 {
    let page = pages[i]
    let pkey = match page.parentPageId {
      Some(pid) =>
        if pid.length() > 0 && by_id.contains(pid) && pid != page.pageId { pid } else { root_key }
      None => root_key
    }
    match children_by_parent.get(pkey) {
      Some(list) => list.push(i)
      None => children_by_parent[pkey] = [i]
    }
  }
  let ordered_idx : Array[Int] = []
  let ordered_depth : Array[Int] = []
  let visited : Map[String, Bool] = Map([])
  fn walk(parent_key : String, depth : Int) -> Unit {
    match children_by_parent.get(parent_key) {
      None => ()
      Some(children) =>
        for k = 0; k < children.length(); k = k + 1 {
          let idx = children[k]
          let child = pages[idx]
          if visited.contains(child.pageId) {
            continue
          }
          visited[child.pageId] = true
          ordered_idx.push(idx)
          ordered_depth.push(depth)
          if ordered_idx.length() >= limit {
            return
          }
          if depth < 8 {
            walk(child.pageId, depth + 1)
          }
          if ordered_idx.length() >= limit {
            return
          }
        }
    }
  }
  walk(root_key, 0)
  for i = 0; i < pages.length(); i = i + 1 {
    if ordered_idx.length() >= limit {
      break
    }
    let page = pages[i]
    if !visited.contains(page.pageId) {
      visited[page.pageId] = true
      ordered_idx.push(i)
      ordered_depth.push(0)
    }
  }
  fn render_all(with_summaries : Bool) -> String {
    let lines : Array[String] = []
    for i = 0; i < ordered_idx.length(); i = i + 1 {
      let page = pages[ordered_idx[i]]
      let indent = repeat_two_spaces(ordered_depth[i])
      let summ = if with_summaries { mo_clip_summary(page.summary) } else { "" }
      let suffix = if summ.length() > 0 { " — " + summ } else { "" }
      lines.push(indent + "- " + page.pageId + " | " + page.accessMode + " | " + page.title + suffix)
    }
    join_strs(lines, "\n")
  }
  let with_summaries = render_all(true)
  if utf8_byte_length(with_summaries) <= maxBytes {
    return with_summaries
  }
  let title_only = render_all(false)
  if utf8_byte_length(title_only) <= maxBytes {
    return title_only
  }
  // Stable insertion sort by depth ascending (BFS order)
  let bfs_pos : Array[Int] = []
  for i = 0; i < ordered_idx.length(); i = i + 1 {
    bfs_pos.push(i)
  }
  for i = 1; i < bfs_pos.length(); i = i + 1 {
    let key_pos = bfs_pos[i]
    let key_depth = ordered_depth[key_pos]
    let mut j = i - 1
    while j >= 0 && ordered_depth[bfs_pos[j]] > key_depth {
      bfs_pos[j + 1] = bfs_pos[j]
      j = j - 1
    }
    bfs_pos[j + 1] = key_pos
  }
  let kept : Array[String] = []
  let mut bytes = 0
  for i = 0; i < bfs_pos.length(); i = i + 1 {
    let pos = bfs_pos[i]
    let page = pages[ordered_idx[pos]]
    let line = repeat_two_spaces(ordered_depth[pos]) + "- " + page.pageId + " | " + page.accessMode + " | " + page.title
    let size = utf8_byte_length(line) + 1
    if bytes + size > maxBytes && kept.length() > 0 {
      break
    }
    kept.push(line)
    bytes = bytes + size
  }
  join_strs(kept, "\n")
}

///|
#export_name("formatPageForReconcile")
pub fn format_page_for_reconcile(
  pageId : String,
  title : String,
  accessMode : String,
  body : String,
  outline : FixedArray[MbtReconcileOutlineItem],
  blocks : FixedArray[MbtReconcileBlockItem],
  maxBytes : Int,
) -> String {
  let header_lines : Array[String] = [
    "Target Memory page: " + pageId + " | " + accessMode + " | " + title,
    "Section outline (use exact sectionId when updating or removing):",
  ]
  if outline.length() > 0 {
    for i = 0; i < outline.length(); i = i + 1 {
      let e = outline[i]
      let eid = if e.id.length() > 0 { e.id } else { "(preamble)" }
      let etitle = if e.title.length() > 0 { e.title } else { "(preamble)" }
      header_lines.push("- id=\"" + eid + "\" | depth=" + e.depth.to_string() + " | \"" + etitle + "\" (" + e.chars.to_string() + " chars)")
    }
  } else {
    header_lines.push("- (no headings yet)")
  }
  header_lines.push("")
  let header = join_strs(header_lines, "\n")
  let full_doc = header + "Current page markdown (complete):\n" + body
  if utf8_byte_length(full_doc) <= maxBytes {
    return full_doc
  }
  let raw_budget = maxBytes - utf8_byte_length(header) - 200
  let budget = if raw_budget > 2000 { raw_budget } else { 2000 }
  let denom = if blocks.length() > 1 { blocks.length() } else { 1 }
  let raw_per = budget / denom / 2
  let per_section_chars = if raw_per > 240 { raw_per } else { 240 }
  let excerpts : Array[String] = []
  let mut used_bytes = 0
  for i = 0; i < blocks.length(); i = i + 1 {
    let blk = blocks[i]
    let raw = trim_js(slice_str(body, blk.start, blk.end))
    let (clipped_str, truncated_cp) = clip_code_points(raw, per_section_chars)
    let clipped = if truncated_cp > 0 {
      clipped_str + "\n… (truncated " + truncated_cp.to_string() + " chars)"
    } else {
      clipped_str
    }
    let child_note = if blk.childIds.length() > 0 {
      let c_arr : Array[String] = []
      for k = 0; k < blk.childIds.length(); k = k + 1 {
        c_arr.push(blk.childIds[k])
      }
      " (subtree includes subsections: " + join_strs(c_arr, ", ") + ")"
    } else {
      ""
    }
    let bid = if blk.id.length() > 0 { blk.id } else { "(preamble)" }
    let entry = "[sectionId=\"" + bid + "\"" + child_note + "]\n" + clipped
    let size = utf8_byte_length(entry) + 2
    if used_bytes + size > budget && excerpts.length() > 0 {
      break
    }
    excerpts.push(entry)
    used_bytes = used_bytes + size
  }
  header + "Current page sections (bounded preview across all sections):\n" + join_strs(excerpts, "\n\n")
}

///|
fn mo_first_heading_title(section_body : String) -> String? {
  let first_line = first_line_of(trim_start_js(section_body))
  let len = first_line.length()
  let mut hashes = 0
  while hashes < len && hashes < 6 && first_line.code_unit_at(hashes).to_int() == 0x23 {
    hashes = hashes + 1
  }
  if hashes < 2 || hashes >= len || !is_js_ws(first_line.code_unit_at(hashes).to_int()) {
    return None
  }
  let mut p = hashes
  while p < len && is_js_ws(first_line.code_unit_at(p).to_int()) {
    p = p + 1
  }
  let mut end = len
  while end > p && first_line.code_unit_at(end - 1).to_int() == 0x23 {
    end = end - 1
  }
  let heading = trim_js(slice_str(first_line, p, end))
  if heading.length() > 0 { Some(heading) } else { None }
}

///|
#export_name("findMatchingMemorySectionBlock")
pub fn find_matching_memory_section_block(
  blockIds : FixedArray[String],
  blockDepths : FixedArray[Int],
  blockTitles : FixedArray[String],
  sectionId : String,
  sectionBody : String?,
) -> MbtMatchedSectionBlock? {
  let n = blockIds.length()
  for i = 0; i < n; i = i + 1 {
    if blockIds[i] == sectionId {
      return Some({ id: blockIds[i], depth: blockDepths[i] })
    }
  }
  let norm_q = trim_js(sectionId).to_lower()
  for i = 0; i < n; i = i + 1 {
    if blockIds[i].to_lower() == norm_q || trim_js(blockTitles[i]).to_lower() == norm_q {
      return Some({ id: blockIds[i], depth: blockDepths[i] })
    }
  }
  match sectionBody {
    Some(body) =>
      match mo_first_heading_title(body) {
        Some(heading) => {
          let norm_h = normalize_memory_organizer_title(heading)
          if norm_h.length() >= 2 {
            for i = 0; i < n; i = i + 1 {
              if blockDepths[i] >= 2 && normalize_memory_organizer_title(blockTitles[i]) == norm_h {
                return Some({ id: blockIds[i], depth: blockDepths[i] })
              }
            }
          }
        }
        None => ()
      }
    None => ()
  }
  None
}

///|
#export_name("removePageSectionSlice")
pub fn remove_page_section_slice(
  markdown : String,
  start : Int,
  end : Int,
  depth : Int,
) -> String? {
  if depth <= 1 {
    return None
  }
  let before = trim_end_js(slice_str(markdown, 0, start))
  let after = trim_start_js(slice_str(markdown, end, markdown.length()))
  if before.length() == 0 && after.length() == 0 {
    return None
  }
  let joined = if before.length() > 0 && after.length() > 0 {
    before + "\n\n" + after + "\n"
  } else {
    (if before.length() > 0 { before } else { after }) + "\n"
  }
  if joined != markdown { Some(joined) } else { None }
}

///|
#export_name("isH1MarkdownBody")
pub fn is_h1_markdown_body(body : String) -> Bool {
  let s = trim_start_js(body)
  let len = s.length()
  if len < 3 || s.code_unit_at(0).to_int() != 0x23 || !is_js_ws(s.code_unit_at(1).to_int()) {
    return false
  }
  let mut p = 1
  while p < len && is_js_ws(s.code_unit_at(p).to_int()) {
    p = p + 1
  }
  p < len
}

///|
#export_name("appendH2MemorySection")
pub fn append_h2_memory_section(current : String, body : String) -> String? {
  let trimmed = trim_js(body)
  let len = trimmed.length()
  if len < 4 ||
    trimmed.code_unit_at(0).to_int() != 0x23 ||
    trimmed.code_unit_at(1).to_int() != 0x23 ||
    !is_js_ws(trimmed.code_unit_at(2).to_int()) {
    return None
  }
  let mut p = 2
  while p < len && is_js_ws(trimmed.code_unit_at(p).to_int()) {
    p = p + 1
  }
  if p >= len {
    return None
  }
  let base = trim_end_js(current)
  let appended = if base.length() > 0 { base + "\n\n" + trimmed + "\n" } else { trimmed + "\n" }
  if appended != current { Some(appended) } else { None }
}

///|
#export_name("flowActivityWindow")
pub fn flow_activity_window(
  sentAts : FixedArray[String],
  editedAts : FixedArray[String],
) -> MbtFlowActivityWindow {
  let n = sentAts.length()
  let mut first_ms = 0.0
  let mut last_ms = 0.0
  for i = 0; i < n; i = i + 1 {
    let s_raw = sentAts[i]
    let e_raw = if i < editedAts.length() { editedAts[i] } else { "" }
    let s_ms = if s_raw.length() > 0 { parse_iso_timestamp_ms(s_raw) } else { 0.0 / 0.0 }
    let e_ms = if e_raw.length() > 0 { parse_iso_timestamp_ms(e_raw) } else { 0.0 / 0.0 }
    let valid_s = if is_finite_double(s_ms) && s_ms > 0.0 { s_ms } else { 0.0 }
    let valid_e = if is_finite_double(e_ms) && e_ms > 0.0 { e_ms } else { 0.0 }
    let activity = if valid_s > valid_e { valid_s } else { valid_e }
    if valid_s > 0.0 && (first_ms == 0.0 || valid_s < first_ms) {
      first_ms = valid_s
    }
    if activity > last_ms {
      last_ms = activity
    }
  }
  { firstActivityAtMs: first_ms, lastActivityAtMs: last_ms }
}
