///| Pure migration batching/session/traversal, workspace import path planning,
///| page tree ordering, and live session state machine models for:
///|   - `notion-migration-client.ts`
///|   - `workspace-import-client.ts`
///|   - `page-client.ts`
///|   - `page-live-session.ts`

///|
pub(all) struct MbtNotionSessionParsed {
  valid : Bool
  import_session : String
  has_workspace_id : Bool
  workspace_id : String
  has_workspace_name : Bool
  workspace_name : String
  saved_at : Double
}

///|
pub fn mp_parse_pending_notion_session(raw : String, now_ms : Double) -> MbtNotionSessionParsed {
  let empty : MbtNotionSessionParsed = {
    valid: false,
    import_session: "",
    has_workspace_id: false,
    workspace_id: "",
    has_workspace_name: false,
    workspace_name: "",
    saved_at: 0.0,
  }
  match rlm_parse_json_obj(raw) {
    None => empty
    Some(obj) => {
      let sess = match rlm_json_str(obj, "importSession") {
        Some(s) => if rlm_trim(s).length() > 0 { s } else { "" }
        None => ""
      }
      let saved_at = match rlm_json_num(obj, "savedAt") {
        Some(n) => n
        None => -1.0
      }
      if sess.length() == 0 || saved_at < 0.0 || now_ms - saved_at > 7200000.0 {
        return empty
      }
      let ws_id = rlm_json_str(obj, "workspaceId")
      let ws_name = rlm_json_str(obj, "workspaceName")
      {
        valid: true,
        import_session: sess,
        has_workspace_id: match ws_id { Some(_) => true; None => false },
        workspace_id: match ws_id { Some(v) => v; None => "" },
        has_workspace_name: match ws_name { Some(_) => true; None => false },
        workspace_name: match ws_name { Some(v) => v; None => "" },
        saved_at,
      }
    }
  }
}

///|
pub fn mp_build_wrap_source_key(parent_page_id : String, wrap_in_root_title : String) -> String {
  let title = rlm_trim(wrap_in_root_title)
  if title.length() == 0 {
    return ""
  }
  let parent = if parent_page_id.length() > 0 { parent_page_id } else { "top" }
  "notion-root:" + parent + ":" + rlm_lower(title)
}

///|
pub(all) struct MbtMigrationFinishSummary {
  phase : String
  detail : String
}

///|
pub fn mp_format_migration_finish(
  verb : String,
  failed_count : Int,
  created : Int,
  updated : Int,
  skipped : Int,
  unchanged : Int,
) -> MbtMigrationFinishSummary {
  let succeeded = created + updated + skipped + unchanged
  let phase = if failed_count > 0 && succeeded == 0 { "error" } else { "done" }
  let detail = if failed_count > 0 {
    verb + " with " + failed_count.to_string() + " failed item(s)"
  } else {
    verb +
    " " +
    created.to_string() +
    " created, " +
    updated.to_string() +
    " updated, " +
    (skipped + unchanged).to_string() +
    " skipped/unchanged"
  }
  { phase, detail }
}

///|
pub fn mp_plan_export_batch_sizes(
  est_bytes : FixedArray[Int],
  max_pages : Int,
  max_bytes : Int,
) -> FixedArray[Int] {
  let sizes : Array[Int] = []
  let mut cur_count = 0
  let mut cur_bytes = 0
  for i = 0; i < est_bytes.length(); i = i + 1 {
    let b = est_bytes[i]
    if cur_count >= max_pages || (cur_count > 0 && cur_bytes + b > max_bytes) {
      sizes.push(cur_count)
      cur_count = 0
      cur_bytes = 0
    }
    cur_count += 1
    cur_bytes += b
  }
  if cur_count > 0 {
    sizes.push(cur_count)
  }
  rlm_to_fixed_int(sizes)
}

///|
pub fn mp_default_workspace_name(
  webkit_rel_path : String,
  file_name : String,
  fallback : String,
) -> String {
  let rel = rlm_trim(webkit_rel_path)
  let slash = rlm_index_of(rel, "/", 0)
  if slash > 0 {
    let root = rlm_trim(rel.unsafe_substring(start=0, end=slash))
    if root.length() > 0 {
      return root
    }
  }
  let lower = rlm_lower(file_name)
  let exts : FixedArray[String] = [
    ".markdown", ".sqlite3", ".sqlite", ".jsonl", ".docx", ".enex", ".html", ".json", ".htm", ".zip", ".csv", ".txt", ".md", ".db",
  ]
  let mut stem = file_name
  for i = 0; i < exts.length(); i = i + 1 {
    if rlm_ends_with(lower, exts[i]) {
      stem = file_name.unsafe_substring(start=0, end=file_name.length() - exts[i].length())
      break
    }
  }
  // Strip trailing `-Part-<digits>` case-insensitively.
  let lower_stem = rlm_lower(stem)
  let part_idx = rlm_last_index_of_cu(lower_stem, 45)
  if part_idx >= 5 {
    let before = lower_stem.unsafe_substring(start=part_idx - 5, end=part_idx + 1)
    let after = lower_stem.unsafe_substring(start=part_idx + 1, end=lower_stem.length())
    if before == "-part-" && rlm_parse_uint_str(after) >= 0 {
      stem = stem.unsafe_substring(start=0, end=part_idx - 5)
    }
  }
  let clean = rlm_trim(stem)
  if clean.length() > 0 { clean } else { fallback }
}

///|
pub fn mp_should_skip_import_path(clean_path : String) -> Bool {
  if clean_path.length() == 0 {
    return true
  }
  let segs = rlm_split_cu(clean_path, 47)
  for i = 0; i < segs.length(); i = i + 1 {
    let s = segs[i]
    if s == "__MACOSX" || s == ".DS_Store" || s == ".git" {
      return true
    }
  }
  false
}

///|
pub fn mp_is_import_text_path(clean_path : String) -> Bool {
  let lower = rlm_lower(clean_path)
  let exts : FixedArray[String] = [
    ".md", ".markdown", ".txt", ".csv", ".tsv", ".html", ".htm", ".enex", ".xml", ".json", ".jsonl", ".ndjson", ".yaml", ".yml",
  ]
  for i = 0; i < exts.length(); i = i + 1 {
    if rlm_ends_with(lower, exts[i]) {
      return true
    }
  }
  false
}

///|
fn disambiguate_path(path : String, seen_lower : Map[String, Bool]) -> String {
  if !seen_lower.contains(rlm_lower(path)) {
    return path
  }
  let slash = rlm_last_index_of_cu(path, 47)
  let dir = if slash >= 0 { path.unsafe_substring(start=0, end=slash + 1) } else { "" }
  let file = if slash >= 0 { path.unsafe_substring(start=slash + 1, end=path.length()) } else { path }
  let dot = rlm_last_index_of_cu(file, 46)
  let stem = if dot > 0 { file.unsafe_substring(start=0, end=dot) } else { file }
  let ext = if dot > 0 { file.unsafe_substring(start=dot, end=file.length()) } else { "" }
  let mut n = 2
  while true {
    let cand = dir + stem + " (" + n.to_string() + ")" + ext
    if !seen_lower.contains(rlm_lower(cand)) {
      return cand
    }
    n += 1
  }
  path
}

///|
pub fn mp_plan_bucket_entry_paths(
  bucket_is_zip : FixedArray[Bool],
  bucket_stems : FixedArray[String],
  bucket_counts : FixedArray[Int],
  flat_paths : FixedArray[String],
) -> FixedArray[String] {
  let num_buckets = bucket_counts.length()
  let path_bucket_count : Map[String, Int] = Map([])
  let mut offset = 0
  for b = 0; b < num_buckets; b = b + 1 {
    let count = bucket_counts[b]
    let unique_in_bucket : Map[String, Bool] = Map([])
    for j = 0; j < count; j = j + 1 {
      let lp = rlm_lower(flat_paths[offset + j])
      if !unique_in_bucket.contains(lp) {
        unique_in_bucket[lp] = true
        let prev = match path_bucket_count.get(lp) { Some(c) => c; None => 0 }
        path_bucket_count[lp] = prev + 1
      }
    }
    offset += count
  }
  let used_prefixes : Map[String, Bool] = Map([])
  let seen_final : Map[String, Bool] = Map([])
  let resolved : Array[String] = []
  offset = 0
  for b = 0; b < num_buckets; b = b + 1 {
    let count = bucket_counts[b]
    let mut has_collision = false
    for j = 0; j < count; j = j + 1 {
      let lp = rlm_lower(flat_paths[offset + j])
      match path_bucket_count.get(lp) {
        Some(c) => if c > 1 { has_collision = true; break }
        None => ()
      }
    }
    let mut zip_prefix = ""
    if bucket_is_zip[b] && has_collision {
      let base_stem = if bucket_stems[b].length() > 0 { bucket_stems[b] } else { "archive" }
      let mut cand = base_stem
      let mut n = 2
      while used_prefixes.contains(rlm_lower(cand)) {
        cand = base_stem + " (" + n.to_string() + ")"
        n += 1
      }
      used_prefixes[rlm_lower(cand)] = true
      zip_prefix = cand
    }
    for j = 0; j < count; j = j + 1 {
      let orig = flat_paths[offset + j]
      let cand_path = if zip_prefix.length() > 0 { zip_prefix + "/" + orig } else { orig }
      let final_path = disambiguate_path(cand_path, seen_final)
      seen_final[rlm_lower(final_path)] = true
      resolved.push(final_path)
    }
    offset += count
  }
  rlm_to_fixed_str(resolved)
}

///|
pub(all) struct MbtDocxPathsPlan {
  valid : Bool
  doc_index : Int
  rels_index : Int
  page_dir : String
  storage_media_prefix : String
  media_indices : FixedArray[Int]
  media_target_paths : FixedArray[String]
}

///|
pub fn mp_plan_docx_media(
  clean_path : String,
  entry_paths : FixedArray[String],
) -> MbtDocxPathsPlan {
  let mut doc_idx = -1
  let mut rels_idx = -1
  for i = 0; i < entry_paths.length(); i = i + 1 {
    let lp = rlm_lower(entry_paths[i])
    if lp == "word/document.xml" {
      doc_idx = i
    } else if lp == "word/_rels/document.xml.rels" {
      rels_idx = i
    }
  }
  if doc_idx < 0 {
    return {
      valid: false,
      doc_index: -1,
      rels_index: -1,
      page_dir: "",
      storage_media_prefix: "",
      media_indices: [],
      media_target_paths: [],
    }
  }
  let last_slash = rlm_last_index_of_cu(clean_path, 47)
  let dir_prefix = if last_slash >= 0 { clean_path.unsafe_substring(start=0, end=last_slash) } else { "" }
  let raw_file = if last_slash >= 0 {
    clean_path.unsafe_substring(start=last_slash + 1, end=clean_path.length())
  } else {
    clean_path
  }
  let file_base = if rlm_ends_with(rlm_lower(raw_file), ".docx") {
    raw_file.unsafe_substring(start=0, end=raw_file.length() - 5)
  } else {
    raw_file
  }
  let rel_media_prefix = file_base + "__media"
  let storage_media_prefix = if dir_prefix.length() > 0 {
    dir_prefix + "/" + rel_media_prefix
  } else {
    rel_media_prefix
  }
  let media_indices : Array[Int] = []
  let media_paths : Array[String] = []
  for i = 0; i < entry_paths.length(); i = i + 1 {
    let ep = entry_paths[i]
    if rlm_starts_with(rlm_lower(ep), "word/media/") {
      let sub = ep.unsafe_substring(start=5, end=ep.length())
      media_indices.push(i)
      media_paths.push(storage_media_prefix + "/" + sub)
    }
  }
  {
    valid: true,
    doc_index: doc_idx,
    rels_index: rels_idx,
    page_dir: dir_prefix,
    storage_media_prefix,
    media_indices: rlm_to_fixed_int(media_indices),
    media_target_paths: rlm_to_fixed_str(media_paths),
  }
}

///|
pub fn mp_order_page_children(
  page_ids : FixedArray[String],
  parent_ids : FixedArray[String],
  positions : FixedArray[String],
) -> FixedArray[Int] {
  let n = page_ids.length()
  let known : Map[String, Bool] = Map([])
  for i = 0; i < n; i = i + 1 {
    known[page_ids[i]] = true
  }
  // Effective parent key ("" for root).
  let eff_parent : Array[String] = Array::makei(n, fn(i) {
    let p = parent_ids[i]
    if p.length() > 0 && known.contains(p) { p } else { "" }
  })
  let order : Array[Int] = Array::makei(n, fn(i) { i })
  for i = 1; i < n; i = i + 1 {
    let cur = order[i]
    let cur_par = eff_parent[cur]
    let cur_pos = positions[cur]
    let cur_id = page_ids[cur]
    let mut j = i - 1
    while j >= 0 {
      let prev = order[j]
      let p_cmp = rlm_cmp_str(eff_parent[prev], cur_par)
      let greater = if p_cmp != 0 {
        p_cmp > 0
      } else {
        let pos_cmp = rlm_cmp_str(positions[prev], cur_pos)
        if pos_cmp != 0 {
          pos_cmp > 0
        } else {
          rlm_cmp_str(page_ids[prev], cur_id) > 0
        }
      }
      if !greater {
        break
      }
      order[j + 1] = prev
      j -= 1
    }
    order[j + 1] = cur
  }
  rlm_to_fixed_int(order)
}

///|
pub fn mp_session_can_transmit_sync(
  connected : Bool,
  awaiting_epoch_check : Bool,
  lineage_reset : Bool,
  access_revoked : Bool,
) -> Bool {
  connected && !awaiting_epoch_check && !lineage_reset && !access_revoked
}

///|
pub fn mp_session_can_park(
  destroyed : Bool,
  leaving : Bool,
  access_revoked : Bool,
  lineage_reset : Bool,
  has_page_id : Bool,
  is_making : Bool,
  made_handoff_pending : Bool,
) -> Bool {
  !destroyed &&
  !leaving &&
  !access_revoked &&
  !lineage_reset &&
  has_page_id &&
  !is_making &&
  !made_handoff_pending
}

///|
pub fn mp_session_close_action(close_code : Int, lineage_reset_code : Int) -> String {
  if close_code == lineage_reset_code {
    "lineage_reset"
  } else if close_code == 4003 || close_code == 4004 {
    "access_revoked"
  } else {
    "reconnect"
  }
}

///|
pub fn mp_session_verified_epoch_action(
  has_current_epoch : Bool,
  current_epoch : String,
  has_notice_epoch : Bool,
  notice_epoch : String,
) -> String {
  if !has_notice_epoch || notice_epoch.length() == 0 {
    "keep"
  } else if has_current_epoch && current_epoch != notice_epoch {
    "lineage_reset"
  } else {
    "set_epoch"
  }
}

///|
pub fn mp_session_user_changed(
  cur_id : String,
  cur_name : String,
  cur_color : String,
  next_id : String,
  next_name : String,
  next_color : String,
) -> Bool {
  cur_id != next_id || cur_name != next_name || cur_color != next_color
}

///|
pub fn mp_should_retry_make(has_page_id : Bool, now_ms : Double, retry_at : Double) -> Bool {
  !has_page_id && now_ms >= retry_at
}

///|
pub(all) struct MbtDiscoveredChildrenPlan {
  enqueue_indices : FixedArray[Int]
  warnings : FixedArray[String]
}

///|
pub fn mp_plan_discovered_children(
  child_ids : FixedArray[String],
  child_titles : FixedArray[String],
  already_enqueued : FixedArray[Bool],
  current_queue_len : Int,
  max_remaining : Int,
  max_pages : Int,
) -> MbtDiscoveredChildrenPlan {
  let indices : Array[Int] = []
  let warnings : Array[String] = []
  let seen : Map[String, Bool] = Map([])
  let mut qlen = current_queue_len
  for i = 0; i < child_ids.length(); i = i + 1 {
    let cid = child_ids[i]
    if already_enqueued[i] || seen.contains(cid) {
      continue
    }
    seen[cid] = true
    if qlen >= max_remaining {
      warnings.push(
        "Reached Space " +
        max_pages.to_string() +
        "-page ceiling; omitted additional discovered child \"" +
        child_titles[i] +
        "\"",
      )
      continue
    }
    indices.push(i)
    qlen += 1
  }
  { enqueue_indices: rlm_to_fixed_int(indices), warnings: rlm_to_fixed_str(warnings) }
}

///|
pub fn mp_check_import_limits(count : Int, total_bytes : Double, max_entries : Int, max_bytes : Double) -> String {
  if count > max_entries {
    "Import exceeds the " + max_entries.to_string() + " file safety limit"
  } else if total_bytes > max_bytes {
    "Import exceeds the 512 MiB unpacked safety limit"
  } else {
    ""
  }
}
