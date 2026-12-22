///|
pub(all) struct SyncStartupBootPlan {
  should_run : Bool
  boot_target_id : String
}

///|
#export_name("tailPlanSyncStartupBoot")
pub fn tail_plan_sync_startup_boot(
  has_mobile_fixture : Bool,
  has_window : Bool,
  view : String,
  sync_user_id : String,
  opening_channel_id : String,
  catalog_ids : FixedArray[String],
  resolved_opening_id : String,
) -> SyncStartupBootPlan {
  if has_mobile_fixture || !has_window || view != "messages" || sync_user_id.length() == 0 || catalog_ids.length() == 0 {
    return { should_run: false, boot_target_id: "" }
  }
  let target = if opening_channel_id.length() > 0 && fixed_str_contains(catalog_ids, opening_channel_id) {
    opening_channel_id
  } else {
    resolved_opening_id
  }
  if target.length() == 0 || !fixed_str_contains(catalog_ids, target) {
    return { should_run: false, boot_target_id: "" }
  }
  { should_run: true, boot_target_id: target }
}

///|
pub(all) struct Render1BootPlan {
  should_check : Bool
  boot_target_id : String
  boot_key : String
}

///|
#export_name("tailPlanRender1Boot")
pub fn tail_plan_render1_boot(
  has_mobile_fixture : Bool,
  has_window : Bool,
  sync_user_id : String,
  selected_channel_id : String,
  opening_channel_id : String,
  resolved_opening_id : String,
  prev_boot_key : String,
  in_history_book : Bool,
) -> Render1BootPlan {
  if has_mobile_fixture || !has_window || sync_user_id.length() == 0 {
    return { should_check: false, boot_target_id: "", boot_key: "" }
  }
  let target = if selected_channel_id.length() > 0 {
    selected_channel_id
  } else if opening_channel_id.length() > 0 {
    opening_channel_id
  } else {
    resolved_opening_id
  }
  if target.length() == 0 {
    return { should_check: false, boot_target_id: "", boot_key: "" }
  }
  let boot_key = sync_user_id + ":" + target
  if prev_boot_key == boot_key || in_history_book {
    return { should_check: false, boot_target_id: target, boot_key }
  }
  { should_check: true, boot_target_id: target, boot_key }
}

///|
pub(all) struct PreAuthResetPlan {
  clear_store_before_close : Bool
  close_page_store : Bool
  clear_cached_catalog : Bool
}

///|
#export_name("tailPlanPreAuthReset")
pub fn tail_plan_pre_auth_reset(
  has_prev_store : Bool,
  prev_user_id : String,
  next_user_id : String,
  last_catalog_user_id : String,
) -> PreAuthResetPlan {
  let user_changed = prev_user_id != next_user_id
  let clear_store_before_close = has_prev_store &&
    prev_user_id.length() > 0 &&
    user_changed
  let clear_cached_catalog = (prev_user_id.length() > 0 && next_user_id.length() == 0) ||
    (next_user_id.length() > 0 && last_catalog_user_id != next_user_id)
  { clear_store_before_close, close_page_store: user_changed, clear_cached_catalog }
}

///|
#export_name("tailComputeMaxSequence")
pub fn tail_compute_max_sequence(sequences : FixedArray[Int]) -> Int {
  let mut max_seq = 0
  for i = 0; i < sequences.length(); i = i + 1 {
    if sequences[i] > max_seq {
      max_seq = sequences[i]
    }
  }
  max_seq
}

///|
#export_name("tailSelectSnapshotPreloadIndices")
pub fn tail_select_snapshot_preload_indices(
  channel_ids : FixedArray[String],
  cached_ats : FixedArray[Double],
  eligible : FixedArray[Bool],
  current_selected_id : String,
  max_count : Int,
) -> FixedArray[Int] {
  let n = min_int(channel_ids.length(), min_int(cached_ats.length(), eligible.length()))
  let mut count = 0
  for i = 0; i < n; i = i + 1 {
    if eligible[i] {
      count = count + 1
    }
  }
  if count == 0 || max_count <= 0 {
    return FixedArray::make(0, 0)
  }
  let indices = FixedArray::make(count, 0)
  let mut k = 0
  for i = 0; i < n; i = i + 1 {
    if eligible[i] {
      indices[k] = i
      k = k + 1
    }
  }
  // Simple insertion sort: small candidate count, preserves stability
  for i = 1; i < count; i = i + 1 {
    let cur = indices[i]
    let cur_selected = channel_ids[cur] == current_selected_id
    let cur_at = cached_ats[cur]
    let mut j = i - 1
    while j >= 0 {
      let prev = indices[j]
      let prev_selected = channel_ids[prev] == current_selected_id
      let prev_at = cached_ats[prev]
      let cur_before_prev = if cur_selected != prev_selected {
        cur_selected
      } else {
        cur_at > prev_at
      }
      if cur_before_prev {
        indices[j + 1] = prev
        j = j - 1
      } else {
        break
      }
    }
    indices[j + 1] = cur
  }
  let out_len = min_int(count, max_count)
  let out = FixedArray::make(out_len, 0)
  for i = 0; i < out_len; i = i + 1 {
    out[i] = indices[i]
  }
  out
}

///|
#export_name("tailShouldApplyPeerSnapshotMessages")
pub fn tail_should_apply_peer_snapshot_messages(
  local_has_rev : Bool,
  local_rev : Int,
  peer_has_rev : Bool,
  peer_rev : Int,
  message_count : Int,
) -> Bool {
  if message_count <= 0 {
    return false
  }
  let peer_stale = local_has_rev && (!peer_has_rev || peer_rev < local_rev)
  !peer_stale
}

///|
#export_name("tailFilterNewPeerOutgoingIndices")
pub fn tail_filter_new_peer_outgoing_indices(
  incoming_user_ids : FixedArray[String],
  incoming_client_ids : FixedArray[String],
  target_user_id : String,
  confirmed_ids : FixedArray[String],
  existing_ids : FixedArray[String],
) -> FixedArray[Int] {
  let n = min_int(incoming_user_ids.length(), incoming_client_ids.length())
  let mut count = 0
  for i = 0; i < n; i = i + 1 {
    let cid = incoming_client_ids[i]
    if incoming_user_ids[i] == target_user_id &&
      !fixed_str_contains(confirmed_ids, cid) &&
      !fixed_str_contains(existing_ids, cid) {
      count = count + 1
    }
  }
  let out = FixedArray::make(count, 0)
  let mut idx = 0
  for i = 0; i < n; i = i + 1 {
    let cid = incoming_client_ids[i]
    if incoming_user_ids[i] == target_user_id &&
      !fixed_str_contains(confirmed_ids, cid) &&
      !fixed_str_contains(existing_ids, cid) {
      out[idx] = i
      idx = idx + 1
    }
  }
  out
}

///|
fn outgoing_status_rank(status : String) -> Int {
  if status == "failed" {
    2
  } else if status == "unconfirmed" {
    1
  } else {
    0
  }
}

///|
pub(all) struct OutgoingUpsertMergePlan {
  mode : String
  replace_index : Int
  merged_status : String
  has_merged_error : Bool
  merged_error : String
  keep_existing_attachments : Bool
}

///|
#export_name("tailPlanOutgoingUpsertMerge")
pub fn tail_plan_outgoing_upsert_merge(
  existing_ids : FixedArray[String],
  existing_statuses : FixedArray[String],
  existing_errors : FixedArray[String],
  existing_has_attachments : FixedArray[Bool],
  incoming_id : String,
  incoming_status : String,
  incoming_error : String,
) -> OutgoingUpsertMergePlan {
  let idx = fixed_str_index_of(existing_ids, incoming_id)
  if idx < 0 {
    return {
      mode: "append",
      replace_index: -1,
      merged_status: incoming_status,
      has_merged_error: incoming_error.length() > 0,
      merged_error: incoming_error,
      keep_existing_attachments: false,
    }
  }
  let ex_status = existing_statuses[idx]
  let ex_err = existing_errors[idx]
  let merged_status = if outgoing_status_rank(ex_status) > outgoing_status_rank(incoming_status) {
    ex_status
  } else {
    incoming_status
  }
  let merged_error = if merged_status == ex_status && ex_err.length() > 0 {
    ex_err
  } else if incoming_error.length() > 0 {
    incoming_error
  } else {
    ex_err
  }
  {
    mode: "replace",
    replace_index: idx,
    merged_status,
    has_merged_error: merged_error.length() > 0,
    merged_error,
    keep_existing_attachments: existing_has_attachments[idx],
  }
}

///|
#export_name("tailPlanStaleStampInvalidations")
pub fn tail_plan_stale_stamp_invalidations(
  stamp_channel_ids : FixedArray[String],
  stamp_revs : FixedArray[Int],
  has_resolved_channel : FixedArray[Bool],
  has_resolved_rev : FixedArray[Bool],
  resolved_revs : FixedArray[Int],
) -> FixedArray[String] {
  let n = min_int(
    stamp_channel_ids.length(),
    min_int(
      stamp_revs.length(),
      min_int(
        has_resolved_channel.length(),
        min_int(has_resolved_rev.length(), resolved_revs.length()),
      ),
    ),
  )
  let mut count = 0
  for i = 0; i < n; i = i + 1 {
    if has_resolved_channel[i] && has_resolved_rev[i] && resolved_revs[i] != stamp_revs[i] {
      count = count + 1
    }
  }
  let out = FixedArray::make(count, "")
  let mut k = 0
  for i = 0; i < n; i = i + 1 {
    if has_resolved_channel[i] && has_resolved_rev[i] && resolved_revs[i] != stamp_revs[i] {
      out[k] = stamp_channel_ids[i]
      k = k + 1
    }
  }
  out
}

///|
pub(all) struct CommitHydratedGuardPlan {
  can_commit : Bool
  should_hydrate_bundle : Bool
  catalog_revision : Int
  catalog_head_seq : Int
}

///|
#export_name("tailPlanCommitHydratedGuard")
pub fn tail_plan_commit_hydrated_guard(
  has_current_held : Bool,
  current_held_provisional : Bool,
  active_user_id : String,
  target_user_id : String,
  has_current_channel : Bool,
  has_current_rev : Bool,
  current_rev : Int,
  entry_rev : Int,
  has_catalog_head_seq : Bool,
  catalog_head_seq : Int,
  entry_tail_seq : Int,
) -> CommitHydratedGuardPlan {
  if (has_current_held && !current_held_provisional) ||
    active_user_id != target_user_id ||
    !has_current_channel ||
    (has_current_rev && current_rev != entry_rev) {
    return {
      can_commit: false,
      should_hydrate_bundle: false,
      catalog_revision: 0,
      catalog_head_seq: 0,
    }
  }
  {
    can_commit: true,
    should_hydrate_bundle: !current_held_provisional,
    catalog_revision: if has_current_rev { current_rev } else { entry_rev },
    catalog_head_seq: if has_catalog_head_seq { catalog_head_seq } else { entry_tail_seq },
  }
}

///|
pub(all) struct PostHydrationUiPlan {
  clear_loading : Bool
  bump_tick : Bool
}

///|
#export_name("tailPlanPostHydrationUi")
pub fn tail_plan_post_hydration_ui(
  hydrated : Bool,
  selected_channel_id : String,
  history_channel_id : String,
  selected_is_provisional : Bool,
  selected_message_count : Int,
) -> PostHydrationUiPlan {
  if !hydrated {
    return { clear_loading: false, bump_tick: false }
  }
  let clear_loading = selected_channel_id.length() > 0 &&
    (history_channel_id == selected_channel_id || selected_is_provisional) &&
    selected_message_count > 0
  { clear_loading, bump_tick: true }
}

///|
pub(all) struct EvictCachedChannelPlan {
  valid : Bool
  found_in_cache : Bool
  resolved_space_id : String
}

///|
#export_name("tailPlanEvictCachedChannel")
pub fn tail_plan_evict_cached_channel(
  channel_id : String,
  explicit_space_id : String,
  cached_channel_ids : FixedArray[String],
  cached_space_ids : FixedArray[String],
) -> EvictCachedChannelPlan {
  if channel_id.length() == 0 {
    return { valid: false, found_in_cache: false, resolved_space_id: "" }
  }
  let idx = fixed_str_index_of(cached_channel_ids, channel_id)
  let found_in_cache = idx >= 0
  let resolved_space_id = if explicit_space_id.length() > 0 {
    explicit_space_id
  } else if found_in_cache && idx < cached_space_ids.length() {
    cached_space_ids[idx]
  } else {
    ""
  }
  { valid: true, found_in_cache, resolved_space_id }
}

///|
#export_name("tailPlanCatalogSyncAction")
pub fn tail_plan_catalog_sync_action(
  live_channels_len : Int,
  has_authoritative : Bool,
  has_requested_space : Bool,
  requested_space_len : Int,
  cached_catalog_len : Int,
) -> String {
  if live_channels_len > 0 && has_authoritative {
    "put_authoritative"
  } else if has_requested_space && requested_space_len > 0 {
    "merge_space"
  } else if cached_catalog_len > 0 {
    "set_cached"
  } else {
    "noop"
  }
}

///|
#export_name("tailPlanCandidateAdmissionAction")
pub fn tail_plan_candidate_admission_action(
  decision : String,
  has_existing : Bool,
  existing_provisional : Bool,
) -> String {
  if decision == "closed" {
    "skip_closed"
  } else if decision == "purge" {
    "purge"
  } else if has_existing && !existing_provisional {
    "skip_non_provisional"
  } else {
    "commit"
  }
}

///|
#export_name("tailHasPageBundleRefs")
pub fn tail_has_page_bundle_refs(
  has_space_id : Bool,
  doc_id_count : Int,
  rev_ref_count : Int,
) -> Bool {
  has_space_id && (doc_id_count > 0 || rev_ref_count > 0)
}

