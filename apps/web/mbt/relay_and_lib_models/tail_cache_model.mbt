///| Pure admission, budgeting, eviction, key formatting, and snapshot projection
///| models for `product-tail-cache.ts` and `product-tail-cache-store.ts`.

///|
pub(all) struct MbtTailAdmissionDecision {
  decision : String
  reason : String
}

///|
fn check_local_integrity(
  schema_version : Double,
  entry_user_id : String,
  entry_channel_id : String,
  applied_content_revision : Double,
  channel_id : String,
  user_id : String,
) -> MbtTailAdmissionDecision? {
  if schema_version != 2.0 {
    return Some({ decision: "purge", reason: "schema_version" })
  }
  if user_id.length() == 0 || entry_user_id != user_id {
    return Some({ decision: "purge", reason: "user_mismatch" })
  }
  if channel_id.length() == 0 || entry_channel_id != channel_id {
    return Some({ decision: "purge", reason: "channel_binding_changed" })
  }
  if !rlm_is_safe_count(applied_content_revision, 0.0) {
    return Some({ decision: "purge", reason: "applied_revision_invalid" })
  }
  None
}

///|
fn is_window_consistent(
  message_ids : FixedArray[String],
  sequences : FixedArray[Double],
  tail_sequence : Double,
) -> Bool {
  let n = message_ids.length()
  if n == 0 || n != sequences.length() {
    return false
  }
  let mut prev = 0.0
  for i = 0; i < n; i = i + 1 {
    let seq = sequences[i]
    if message_ids[i].length() == 0 || !rlm_is_safe_count(seq, 1.0) || seq <= prev {
      return false
    }
    prev = seq
  }
  prev == tail_sequence
}

///|
pub fn tc_decide_provisional_admission(
  schema_version : Double,
  entry_user_id : String,
  entry_channel_id : String,
  applied_content_revision : Double,
  tail_sequence : Double,
  message_ids : FixedArray[String],
  sequences : FixedArray[Double],
  channel_id : String,
  user_id : String,
) -> MbtTailAdmissionDecision {
  match check_local_integrity(schema_version, entry_user_id, entry_channel_id, applied_content_revision, channel_id, user_id) {
    Some(err) => return err
    None => ()
  }
  if !is_window_consistent(message_ids, sequences, tail_sequence) {
    return { decision: "purge", reason: "inconsistent_window" }
  }
  { decision: "provisional", reason: "" }
}

///|
pub fn tc_decide_admission(
  schema_version : Double,
  entry_user_id : String,
  entry_channel_id : String,
  applied_content_revision : Double,
  tail_sequence : Double,
  message_ids : FixedArray[String],
  sequences : FixedArray[Double],
  binding_channel_id : String,
  has_content_revision : Bool,
  binding_content_revision : Double,
  has_head_sequence : Bool,
  binding_head_sequence : Double,
  user_id : String,
) -> MbtTailAdmissionDecision {
  match check_local_integrity(schema_version, entry_user_id, entry_channel_id, applied_content_revision, binding_channel_id, user_id) {
    Some(err) => return err
    None => ()
  }
  if !has_content_revision {
    return { decision: "closed", reason: "content_revision_unknown" }
  }
  if applied_content_revision > binding_content_revision {
    return { decision: "purge", reason: "content_revision_regressed" }
  }
  if applied_content_revision < binding_content_revision {
    return { decision: "purge", reason: "content_revision_moved" }
  }
  if !is_window_consistent(message_ids, sequences, tail_sequence) {
    return { decision: "purge", reason: "inconsistent_window" }
  }
  if !has_head_sequence {
    return { decision: "closed", reason: "head_unknown" }
  }
  if !rlm_is_safe_count(binding_head_sequence, 0.0) {
    return { decision: "purge", reason: "head_invalid" }
  }
  if tail_sequence > binding_head_sequence {
    return { decision: "purge", reason: "head_regressed" }
  }
  { decision: "open", reason: "" }
}

///|
pub(all) struct MbtTailWindowPlan {
  valid : Bool
  selected_indices : FixedArray[Int]
  trimmed_for_budget : Bool
  window_bytes : Int
  tail_sequence : Double
}

///|
pub fn tc_plan_message_window(
  content_revision : Double,
  message_ids : FixedArray[String],
  sequences : FixedArray[Double],
  encoded_item_bytes : FixedArray[Int],
  message_limit : Int,
  channel_budget_bytes : Int,
) -> MbtTailWindowPlan {
  if !rlm_is_safe_count(content_revision, 0.0) {
    return { valid: false, selected_indices: [], trimmed_for_budget: false, window_bytes: 0, tail_sequence: 0.0 }
  }
  let valid_idx : Array[Int] = []
  let n = message_ids.length()
  for i = 0; i < n; i = i + 1 {
    if message_ids[i].length() > 0 && rlm_is_safe_count(sequences[i], 1.0) {
      valid_idx.push(i)
    }
  }
  // Stable sort by sequence ascending.
  let len = valid_idx.length()
  for i = 1; i < len; i = i + 1 {
    let cur = valid_idx[i]
    let cur_seq = sequences[cur]
    let mut j = i - 1
    while j >= 0 && sequences[valid_idx[j]] > cur_seq {
      valid_idx[j + 1] = valid_idx[j]
      j -= 1
    }
    valid_idx[j + 1] = cur
  }
  // Deduplicate adjacent identical sequences (keep first, matching JS filter).
  let deduped : Array[Int] = []
  for i = 0; i < len; i = i + 1 {
    if i == 0 || sequences[valid_idx[i]] != sequences[valid_idx[i - 1]] {
      deduped.push(valid_idx[i])
    }
  }
  let start_slice = if deduped.length() > message_limit { deduped.length() - message_limit } else { 0 }
  let mut trimmed = start_slice > 0
  let cand_len = deduped.length() - start_slice
  let mut window_start = cand_len
  let mut window_bytes = 2
  let mut idx = cand_len - 1
  while idx >= 0 {
    let orig_i = deduped[start_slice + idx]
    let item_bytes = encoded_item_bytes[orig_i]
    let sep_bytes = if window_start < cand_len { 1 } else { 0 }
    if window_bytes + sep_bytes + item_bytes > channel_budget_bytes {
      trimmed = true
      break
    }
    window_bytes += sep_bytes + item_bytes
    window_start = idx
    idx -= 1
  }
  let kept_count = cand_len - window_start
  if kept_count <= 0 {
    return { valid: false, selected_indices: [], trimmed_for_budget: trimmed, window_bytes: 0, tail_sequence: 0.0 }
  }
  let selected = FixedArray::makei(kept_count, fn(k) { deduped[start_slice + window_start + k] })
  let tail_seq = sequences[selected[kept_count - 1]]
  { valid: true, selected_indices: selected, trimmed_for_budget: trimmed, window_bytes, tail_sequence: tail_seq }
}

///|
pub fn tc_select_open_bundle_tier(
  full_bytes : Int,
  without_traces_bytes : Int,
  without_launches_bytes : Int,
  budget_bytes : Int,
) -> String {
  if full_bytes <= budget_bytes {
    "full"
  } else if without_traces_bytes <= budget_bytes {
    "without_traces"
  } else if without_launches_bytes <= budget_bytes {
    "without_launches"
  } else {
    "omit"
  }
}

///|
pub fn tc_plan_eviction(
  channel_ids : FixedArray[String],
  encoded_bytes : FixedArray[Double],
  last_access_at : FixedArray[Double],
  total_budget_bytes : Double,
) -> FixedArray[String] {
  let n = channel_ids.length()
  let mut total = 0.0
  for i = 0; i < n; i = i + 1 {
    total += encoded_bytes[i]
  }
  if total <= total_budget_bytes {
    return []
  }
  let order : Array[Int] = Array::makei(n, fn(i) { i })
  for i = 1; i < n; i = i + 1 {
    let cur = order[i]
    let cur_ts = last_access_at[cur]
    let mut j = i - 1
    while j >= 0 && last_access_at[order[j]] > cur_ts {
      order[j + 1] = order[j]
      j -= 1
    }
    order[j + 1] = cur
  }
  let evictions : Array[String] = []
  for i = 0; i < n; i = i + 1 {
    if total <= total_budget_bytes {
      break
    }
    let idx = order[i]
    evictions.push(channel_ids[idx])
    total -= encoded_bytes[idx]
  }
  rlm_to_fixed_str(evictions)
}

///|
pub fn tc_plan_trim_keys_by_timestamp(
  keys : FixedArray[String],
  timestamps : FixedArray[Double],
  max_entries : Int,
) -> FixedArray[String] {
  let n = keys.length()
  if n <= max_entries {
    return []
  }
  let order : Array[Int] = Array::makei(n, fn(i) { i })
  for i = 1; i < n; i = i + 1 {
    let cur = order[i]
    let cur_ts = timestamps[cur]
    let mut j = i - 1
    while j >= 0 && timestamps[order[j]] > cur_ts {
      order[j + 1] = order[j]
      j -= 1
    }
    order[j + 1] = cur
  }
  let excess = n - max_entries
  FixedArray::makei(excess, fn(i) { keys[order[i]] })
}

///|
pub fn tc_db_name(hub_origin : String, user_id : String, client_profile_id : String) -> String {
  "xmatrix-product-tail-cache:" + hub_origin + "|" + user_id + "|" + client_profile_id
}

///|
pub fn tc_page_doc_key(space_id : String, page_id : String) -> String {
  space_id + "\u0000" + page_id
}

///|
pub fn tc_page_revision_key(space_id : String, page_id : String, revision : Int) -> String {
  space_id + "\u0000" + page_id + "\u0000" + revision.to_string()
}

///|
pub fn tc_sync_startup_catalog_key(user_id : String, space_id : String) -> String {
  let suffix = if space_id.length() > 0 { space_id } else { "__all__" }
  "xmatrix-startup-catalog-mirror:v1:" + user_id + ":" + suffix
}

///|
pub fn tc_sync_startup_tail_key(user_id : String, channel_id : String) -> String {
  "xmatrix-startup-tail-mirror:v1:" + user_id + ":" + channel_id
}

///|
pub fn tc_crossed_eviction_bucket(prev_count : Int, added : Int, bucket_size : Int) -> Bool {
  if added <= 0 || bucket_size <= 0 {
    return false
  }
  (prev_count + added) / bucket_size > prev_count / bucket_size
}

///|
pub fn tc_validate_sync_tail_mirror_json(raw : String, user_id : String, channel_id : String) -> String {
  match rlm_parse_json_obj(raw) {
    None => "corrupt"
    Some(obj) => {
      let ver_ok = match rlm_json_num(obj, "schemaVersion") {
        Some(v) => v == 2.0
        None => false
      }
      let uid_ok = match rlm_json_str(obj, "userId") {
        Some(u) => u == user_id
        None => false
      }
      let cid_ok = match rlm_json_str(obj, "channelId") {
        Some(c) => c == channel_id
        None => false
      }
      let msgs_ok = match rlm_json_arr(obj, "messages") {
        Some(_) => true
        None => false
      }
      if !ver_ok || !uid_ok || !cid_ok || !msgs_ok {
        return "corrupt"
      }
      match rlm_json_obj(obj, "openBundle") {
        Some(bundle) => {
          let has_docs = match rlm_json_arr(bundle, "pageDocIds") {
            Some(a) => a.length() > 0
            None => false
          }
          let has_revs = match rlm_json_arr(bundle, "pageRevisionRefs") {
            Some(a) => a.length() > 0
            None => false
          }
          if has_docs || has_revs {
            return "defer_to_idb"
          }
        }
        None => ()
      }
      "valid"
    }
  }
}

///|
pub fn tc_dedupe_non_empty_strings(items : FixedArray[String], max_items : Int) -> FixedArray[String] {
  let out : Array[String] = []
  let seen : Map[String, Bool] = Map([])
  for i = 0; i < items.length(); i = i + 1 {
    let s = items[i]
    if s.length() > 0 && !seen.contains(s) {
      seen[s] = true
      out.push(s)
      if max_items > 0 && out.length() >= max_items {
        break
      }
    }
  }
  rlm_to_fixed_str(out)
}

///|
pub fn tc_extract_mirror_timestamp(raw : String) -> Double {
  match rlm_parse_json_obj(raw) {
    None => 0.0
    Some(obj) =>
      match rlm_json_num(obj, "lastAccessAt") {
        Some(n) => if n.is_nan() || n.is_inf() { 0.0 } else { n }
        None =>
          match rlm_json_num(obj, "cachedAt") {
            Some(n) => if n.is_nan() || n.is_inf() { 0.0 } else { n }
            None => 0.0
          }
      }
  }
}

///|
pub fn tc_filter_keys_by_prefix(keys : FixedArray[String], prefix : String) -> FixedArray[String] {
  let out : Array[String] = []
  for i = 0; i < keys.length(); i = i + 1 {
    if rlm_starts_with(keys[i], prefix) {
      out.push(keys[i])
    }
  }
  rlm_to_fixed_str(out)
}

///|
pub(all) struct MbtSpaceCatalogPartition {
  changed : Bool
  kept_indices : FixedArray[Int]
  removed_channel_ids : FixedArray[String]
}

///|
pub fn tc_partition_catalog_by_space(
  channel_ids : FixedArray[String],
  space_ids : FixedArray[String],
  target_space_id : String,
) -> MbtSpaceCatalogPartition {
  let kept : Array[Int] = []
  let removed : Array[String] = []
  for i = 0; i < channel_ids.length(); i = i + 1 {
    if space_ids[i] == target_space_id {
      removed.push(channel_ids[i])
    } else {
      kept.push(i)
    }
  }
  {
    changed: removed.length() > 0,
    kept_indices: rlm_to_fixed_int(kept),
    removed_channel_ids: rlm_to_fixed_str(removed),
  }
}

///|
pub fn tc_dedupe_revision_ref_indices(
  page_ids : FixedArray[String],
  revisions : FixedArray[Double],
  max_items : Int,
) -> FixedArray[Int] {
  let out : Array[Int] = []
  let seen : Map[String, Bool] = Map([])
  for i = 0; i < page_ids.length(); i = i + 1 {
    let pid = page_ids[i]
    let rev = revisions[i]
    if pid.length() > 0 && rlm_is_safe_count(rev, 1.0) {
      let key = pid + ":" + rev.to_int().to_string()
      if !seen.contains(key) {
        seen[key] = true
        out.push(i)
        if max_items > 0 && out.length() >= max_items {
          break
        }
      }
    }
  }
  rlm_to_fixed_int(out)
}
