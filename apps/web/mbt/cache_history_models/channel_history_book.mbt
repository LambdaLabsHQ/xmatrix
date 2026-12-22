///| Pure revision-floor, commit-metadata, page-application, socket-update,
/// invalidation, flush-lifecycle, and compaction planners for `channel-history-book.ts`.

///|
pub(all) struct MbtHistoryBookCommitPlan {
  rejectedByFloor : Bool
  unchanged : Bool
  nextHasOlder : Bool
  nextHasRev : Bool
  nextRev : Double
  nextHasPending : Bool
  nextPending : Double
  nextHasHeadSeq : Bool
  nextHeadSeq : Double
  nextOlderUnverified : Bool
  nextProvisional : Bool
  nextHasProvRev : Bool
  nextProvRev : Double
}

///|
pub(all) struct MbtApplyPagePlan {
  action : String
  replaceThrough : Double
  hasResolvedHeadSeq : Bool
  resolvedHeadSeq : Double
}

///|
pub(all) struct MbtSocketUpdatePlan {
  apply : Bool
  advanceRev : Bool
  nextRev : Double
}

///|
pub(all) struct MbtInvalidatePlan {
  apply : Bool
  useRemaining : Bool
  hasPendingRev : Bool
  pendingRev : Double
}

///|
pub(all) struct MbtCompactChannelAction {
  index : Int
  needsTrim : Bool
}

///|
#export_name("chbHistoryRevisionFloor")
pub fn chb_history_revision_floor(
  has_content_rev : Bool,
  content_rev : Double,
  has_pending_rev : Bool,
  pending_rev : Double,
) -> MbtOptionalSafeInt {
  if has_content_rev {
    { valid: true, value: content_rev }
  } else if has_pending_rev {
    { valid: true, value: pending_rev }
  } else {
    { valid: false, value: 0.0 }
  }
}

///|
#export_name("chbCanAcceptDelta")
pub fn chb_can_accept_delta(
  held_has_pending : Bool,
  held_has_rev : Bool,
  held_rev : Double,
  base_has_rev : Bool,
  base_rev : Double,
  page_has_rev : Bool,
  page_rev : Double,
) -> Bool {
  if held_has_pending {
    return false
  }
  if base_has_rev != held_has_rev {
    return false
  }
  if base_has_rev && base_rev != held_rev {
    return false
  }
  if !base_has_rev {
    return true
  }
  page_has_rev && page_rev == base_rev
}

///|
#export_name("chbPlanCommitMeta")
pub fn chb_plan_commit_meta(
  has_held : Bool,
  held_has_rev : Bool,
  held_rev : Double,
  held_has_pending : Bool,
  held_pending : Double,
  held_has_older : Bool,
  held_has_head_seq : Bool,
  held_head_seq : Double,
  held_older_unverified : Bool,
  held_provisional : Bool,
  held_has_prov_rev : Bool,
  held_prov_rev : Double,
  is_replace : Bool,
  has_opt_older : Bool,
  opt_older : Bool,
  opt_rev_kind : Int,
  opt_rev : Double,
  has_opt_pending : Bool,
  opt_pending : Double,
  has_opt_head_seq : Bool,
  opt_head_seq : Double,
  has_opt_unverified : Bool,
  opt_unverified : Bool,
  opt_prov_kind : Int,
  has_opt_prov_rev : Bool,
  opt_prov_rev : Double,
  same_cursor : Bool,
  rows_unchanged : Bool,
) -> MbtHistoryBookCommitPlan {
  let floor = chb_history_revision_floor(
    held_has_rev,
    held_rev,
    held_has_pending,
    held_pending,
  )
  let rejected = has_held &&
    floor.valid &&
    (if opt_rev_kind == 2 { opt_rev < floor.value } else { is_replace })
  if rejected {
    return {
      rejectedByFloor: true,
      unchanged: true,
      nextHasOlder: held_has_older,
      nextHasRev: held_has_rev,
      nextRev: held_rev,
      nextHasPending: held_has_pending,
      nextPending: held_pending,
      nextHasHeadSeq: held_has_head_seq,
      nextHeadSeq: held_head_seq,
      nextOlderUnverified: held_older_unverified,
      nextProvisional: held_provisional,
      nextHasProvRev: held_has_prov_rev,
      nextProvRev: held_prov_rev,
    }
  }

  let next_older = if has_opt_older {
    opt_older
  } else if has_held {
    held_has_older
  } else {
    false
  }

  let next_has_rev = if opt_rev_kind == 1 {
    false
  } else if opt_rev_kind == 2 {
    true
  } else if is_replace {
    false
  } else {
    has_held && held_has_rev
  }
  let next_rev = if opt_rev_kind == 2 {
    let base = if has_held && held_has_rev { held_rev } else { 0.0 }
    if opt_rev > base { opt_rev } else { base }
  } else if next_has_rev {
    held_rev
  } else {
    0.0
  }

  let next_has_pending = !next_has_rev &&
    (has_opt_pending || (has_held && held_has_pending))
  let next_pending = if !next_has_rev {
    if has_opt_pending {
      opt_pending
    } else if has_held && held_has_pending {
      held_pending
    } else {
      0.0
    }
  } else {
    0.0
  }

  let next_has_head_seq = if has_opt_head_seq {
    true
  } else if is_replace {
    false
  } else {
    has_held && held_has_head_seq
  }
  let next_head_seq = if has_opt_head_seq {
    if is_replace {
      opt_head_seq
    } else {
      let base = if has_held && held_has_head_seq { held_head_seq } else { 0.0 }
      if opt_head_seq > base { opt_head_seq } else { base }
    }
  } else if next_has_head_seq {
    held_head_seq
  } else {
    0.0
  }

  let next_unverified = if has_opt_unverified {
    opt_unverified
  } else if is_replace {
    false
  } else {
    has_held && held_older_unverified
  }

  let next_provisional = if opt_prov_kind == 2 {
    true
  } else if opt_prov_kind == 1 {
    false
  } else if is_replace || opt_rev_kind != 0 {
    false
  } else {
    has_held && held_provisional
  }

  let next_has_prov_rev = next_provisional &&
    (has_opt_prov_rev || (has_held && held_has_prov_rev))
  let next_prov_rev = if next_provisional {
    if has_opt_prov_rev {
      opt_prov_rev
    } else if has_held && held_has_prov_rev {
      held_prov_rev
    } else {
      0.0
    }
  } else {
    0.0
  }

  let unchanged = has_held &&
    held_has_older == next_older &&
    held_has_rev == next_has_rev &&
    (!held_has_rev || held_rev == next_rev) &&
    held_has_pending == next_has_pending &&
    (!held_has_pending || held_pending == next_pending) &&
    held_has_head_seq == next_has_head_seq &&
    (!held_has_head_seq || held_head_seq == next_head_seq) &&
    held_older_unverified == next_unverified &&
    held_provisional == next_provisional &&
    held_has_prov_rev == next_has_prov_rev &&
    (!held_has_prov_rev || held_prov_rev == next_prov_rev) &&
    same_cursor &&
    rows_unchanged

  {
    rejectedByFloor: false,
    unchanged,
    nextHasOlder: next_older,
    nextHasRev: next_has_rev,
    nextRev: next_rev,
    nextHasPending: next_has_pending,
    nextPending: next_pending,
    nextHasHeadSeq: next_has_head_seq,
    nextHeadSeq: next_head_seq,
    nextOlderUnverified: next_unverified,
    nextProvisional: next_provisional,
    nextHasProvRev: next_has_prov_rev,
    nextProvRev: next_prov_rev,
  }
}

///|
#export_name("chbPlanApplyPage")
pub fn chb_plan_apply_page(
  has_held : Bool,
  held_has_floor : Bool,
  held_has_rev : Bool,
  held_rev : Double,
  held_provisional : Bool,
  is_rebuild : Bool,
  has_content_rev : Bool,
  content_rev : Double,
  has_history_head_seq : Bool,
  history_head_seq : Double,
  newest_msg_seq : Double,
  has_coverage : Bool,
  coverage_head : Double,
  coverage_catalog : Double,
) -> MbtApplyPagePlan {
  if has_held && held_has_floor && !has_content_rev {
    return {
      action: "ignore",
      replaceThrough: 0.0,
      hasResolvedHeadSeq: false,
      resolvedHeadSeq: 0.0,
    }
  }
  let rebuild_cov = if is_rebuild && has_coverage { coverage_head } else { 0.0 }
  let replace_through = if has_history_head_seq {
    history_head_seq
  } else if newest_msg_seq > rebuild_cov {
    newest_msg_seq
  } else {
    rebuild_cov
  }
  let has_resolved_head_seq = has_history_head_seq || has_coverage
  let resolved_head_seq = if has_history_head_seq {
    history_head_seq
  } else if has_coverage {
    if replace_through > coverage_catalog { replace_through } else { coverage_catalog }
  } else {
    0.0
  }
  let should_replace = is_rebuild ||
    (
      has_held &&
      (
        held_provisional ||
        (has_content_rev && (!held_has_rev || content_rev > held_rev))
      )
    )
  {
    action: if should_replace { "commit_replace" } else { "merge_rows" },
    replaceThrough: replace_through,
    hasResolvedHeadSeq: has_resolved_head_seq,
    resolvedHeadSeq: resolved_head_seq,
  }
}

///|
#export_name("chbPlanWarmPage")
pub fn chb_plan_warm_page(
  has_held : Bool,
  held_provisional : Bool,
  held_has_rev : Bool,
  held_rev : Double,
  held_head_seq : Double,
  incoming_has_rev : Bool,
  incoming_rev : Double,
  incoming_head_seq : Double,
) -> String {
  if !has_held || held_provisional {
    return "commit_init"
  }
  if !held_has_rev ||
    !incoming_has_rev ||
    held_rev != incoming_rev ||
    held_head_seq > incoming_head_seq {
    return "reject"
  }
  "merge_missing"
}

///|
#export_name("chbPlanSocketUpdate")
pub fn chb_plan_socket_update(
  has_held : Bool,
  same_channel : Bool,
  held_has_floor : Bool,
  held_floor : Double,
  held_has_rev : Bool,
  held_rev : Double,
  incoming_has_rev : Bool,
  incoming_rev : Double,
  has_edit : Bool,
  has_prior : Bool,
  same_body : Bool,
) -> MbtSocketUpdatePlan {
  if !has_held || !same_channel {
    return { apply: false, advanceRev: false, nextRev: 0.0 }
  }
  if incoming_has_rev && held_has_floor && incoming_rev < held_floor {
    return { apply: false, advanceRev: false, nextRev: 0.0 }
  }
  let contiguous = held_has_rev && incoming_has_rev && incoming_rev == held_rev + 1.0
  if !has_edit && (!contiguous || (has_prior && !same_body)) {
    return { apply: false, advanceRev: false, nextRev: 0.0 }
  }
  { apply: true, advanceRev: contiguous, nextRev: if contiguous { incoming_rev } else { 0.0 } }
}

///|
#export_name("chbPlanInvalidate")
pub fn chb_plan_invalidate(
  has_held : Bool,
  removal_has_rev : Bool,
  removal_rev : Double,
  held_has_floor : Bool,
  held_floor : Double,
  remaining_len : Int,
  held_has_older : Bool,
) -> MbtInvalidatePlan {
  if !has_held {
    return { apply: false, useRemaining: false, hasPendingRev: false, pendingRev: 0.0 }
  }
  if removal_has_rev && held_has_floor && removal_rev < held_floor {
    return { apply: false, useRemaining: false, hasPendingRev: false, pendingRev: 0.0 }
  }
  let has_pending = removal_has_rev || held_has_floor
  let pending = if removal_has_rev {
    removal_rev
  } else if held_has_floor {
    held_floor
  } else {
    0.0
  }
  {
    apply: true,
    useRemaining: remaining_len > 0 || !held_has_older,
    hasPendingRev: has_pending,
    pendingRev: pending,
  }
}

///|
#export_name("chbCanProjectFlush")
pub fn chb_can_project_flush(
  has_row : Bool,
  recalled_or_deleted : Bool,
  has_row_ver : Bool,
  row_ver : Double,
  version : Double,
  same_body : Bool,
) -> Bool {
  if !has_row || recalled_or_deleted {
    return false
  }
  let effective_ver = if has_row_ver { row_ver } else { 0.0 }
  if version < effective_ver {
    return false
  }
  if has_row_ver && version == row_ver && !same_body {
    return false
  }
  true
}

///|
#export_name("chbPlanSettleFlush")
pub fn chb_plan_settle_flush(
  has_change : Bool,
  is_saving : Bool,
  has_op_id : Bool,
  op_id : String,
  change_flush_id : String,
  has_failure : Bool,
  has_saved : Bool,
  change_recalled : Bool,
  saved_recalled : Bool,
  rebased_matches_saved : Bool,
) -> String {
  if !has_change || !is_saving {
    return "noop"
  }
  if has_op_id {
    if op_id.length() == 0 || change_flush_id != op_id {
      return "noop"
    }
  } else if !has_failure {
    return "noop"
  }
  if has_failure {
    return "fail_explicit"
  }
  if !has_saved || (if change_recalled { !saved_recalled } else { !rebased_matches_saved }) {
    return "fail_conflict"
  }
  "forget"
}

///|
#export_name("chbPlanCompactOrder")
pub fn chb_plan_compact_order(
  ids : FixedArray[String],
  pinned_id : String,
  cached_ats : FixedArray[Double],
  msg_counts : FixedArray[Int],
  max_channels : Int,
  max_messages : Int,
) -> FixedArray[MbtCompactChannelAction] {
  let n = ids.length()
  let indices : Array[Int] = []
  for i = 0; i < n; i = i + 1 {
    indices.push(i)
  }
  // Stable insertion sort: pinned first, then descending cachedAt
  for i = 1; i < indices.length(); i = i + 1 {
    let key = indices[i]
    let key_pin = if pinned_id.length() > 0 && ids[key] == pinned_id { 1 } else { 0 }
    let key_at = cached_ats[key]
    let mut j = i - 1
    while j >= 0 {
      let cur = indices[j]
      let cur_pin = if pinned_id.length() > 0 && ids[cur] == pinned_id { 1 } else { 0 }
      let cur_at = cached_ats[cur]
      let key_before = key_pin > cur_pin || (key_pin == cur_pin && key_at > cur_at)
      if key_before {
        indices[j + 1] = cur
        j -= 1
      } else {
        break
      }
    }
    indices[j + 1] = key
  }
  let take = if indices.length() < max_channels { indices.length() } else { max_channels }
  let out : Array[MbtCompactChannelAction] = []
  for i = 0; i < take; i = i + 1 {
    let idx = indices[i]
    let is_pinned = pinned_id.length() > 0 && ids[idx] == pinned_id
    out.push({ index: idx, needsTrim: !is_pinned && msg_counts[idx] > max_messages })
  }
  FixedArray::from_array(out)
}
