///| Pure view-model derivation, scope planning, Virtuoso firstItemIndex
/// anchoring, stable row keys, height estimation, and high-water exposure
/// for `timeline-view-model.ts`.

///|
pub(all) struct MbtPlaceholderRevEntry {
  id : String
  hasPrior : Bool
  sameRevision : Bool
  priorRecalled : Bool
  currentRecalled : Bool
  priorSummons : String
  currentSummons : String
}

///|
pub(all) struct MbtPlaceholderSelection {
  selectedIds : FixedArray[String]
  sameSummonsIds : FixedArray[String]
}

///|
pub(all) struct MbtVisibleRowItem {
  id : String
  isInvocationSource : Bool
  isEligibleAgent : Bool
  agentMessageId : String
  parentId : String
  parentIsInvocationSource : Bool
  isSecondaryFold : Bool
}

///|
pub(all) struct MbtVisibleRowScopes {
  invocationIds : FixedArray[String]
  agentIds : FixedArray[String]
}

///|
pub(all) struct MbtFirstItemIndexResult {
  prependedCount : Int
  nextFirstItemIndex : Int
}

///|
pub(all) struct MbtRowKeyInput {
  id : String
  hasConnectorCalls : Bool
  firstCallId : String
  lastCallId : String
}

///|
pub(all) struct MbtRowKeyPair {
  key : String
  value : String
}

///|
pub(all) struct MbtStableRowKeysResult {
  rowKeys : FixedArray[MbtRowKeyPair]
  nextByMember : FixedArray[MbtRowKeyPair]
}

///|
pub(all) struct MbtExposedSeqEntry {
  channelId : String
  sequence : Double
}

///|
pub(all) struct MbtChannelHighWater {
  channelId : String
  sequence : Double
}

///|
#export_name("tvmCompactInvocationBodyKey")
pub fn tvm_compact_invocation_body_key(body : String) -> String {
  let len = body.length()
  if len <= 48 {
    return body
  }
  let len_u = len.reinterpret_as_uint()
  let mut h1 : UInt = 0xdeadbeefU ^ len_u
  let mut h2 : UInt = 0x41c6ce57U ^ len_u
  for i = 0; i < len; i = i + 1 {
    let ch = body.code_unit_at(i).to_uint()
    h1 = (h1 ^ ch) * 2654435761U
    h2 = (h2 ^ ch) * 1597334677U
  }
  let next_h1 = ((h1 ^ (h1 >> 16)) * 2246822507U) ^
    ((h2 ^ (h2 >> 13)) * 3266489909U)
  let next_h2 = ((h2 ^ (h2 >> 16)) * 2246822507U) ^
    ((next_h1 ^ (next_h1 >> 13)) * 3266489909U)
  let hash53 = (next_h2 & 2097151U).to_int64() * 4294967296L + next_h1.to_int64()
  let len36 = int64_to_base36(len.to_int64())
  let hash36 = int64_to_base36(hash53)
  "\u{0000}\{len36}:\{hash36}"
}

///|
#export_name("tvmSelectInvocationPlaceholderIds")
pub fn tvm_select_invocation_placeholder_ids(
  entries : FixedArray[MbtPlaceholderRevEntry],
) -> MbtPlaceholderSelection {
  let selected : Array[String] = []
  let same_summons : Array[String] = []
  for i = 0; i < entries.length(); i = i + 1 {
    let e = entries[i]
    if !e.hasPrior {
      continue
    }
    if e.sameRevision {
      selected.push(e.id)
    } else if !e.priorRecalled &&
      !e.currentRecalled &&
      e.currentSummons.length() > 0 &&
      e.priorSummons == e.currentSummons {
      same_summons.push(e.id)
    }
  }
  {
    selectedIds: FixedArray::from_array(selected),
    sameSummonsIds: FixedArray::from_array(same_summons),
  }
}

///|
#export_name("tvmHeldScopeReuse")
pub fn tvm_held_scope_reuse(
  same_channel : Bool,
  prev_ids : FixedArray[String],
  next_ids : FixedArray[String],
) -> Bool {
  if !same_channel {
    return false
  }
  if next_ids.length() == 0 && prev_ids.length() > 0 {
    return false
  }
  let held : Map[String, Bool] = Map([])
  for i = 0; i < prev_ids.length(); i = i + 1 {
    held.set(prev_ids[i], true)
  }
  for i = 0; i < next_ids.length(); i = i + 1 {
    if !held.contains(next_ids[i]) {
      return false
    }
  }
  true
}

///|
#export_name("tvmSelectPrioritizedScopeIds")
pub fn tvm_select_prioritized_scope_ids(
  all_ids : FixedArray[String],
  visible_ids : FixedArray[String],
  previous_ids : FixedArray[String],
  prefetch_page_size : Int,
  limit : Int,
) -> FixedArray[String] {
  if all_ids.length() == 0 || limit <= 0 {
    return []
  }
  let valid : Map[String, Bool] = Map([])
  let unique_all : Array[String] = []
  for i = 0; i < all_ids.length(); i = i + 1 {
    let id = all_ids[i]
    if id.length() > 0 && !valid.contains(id) {
      valid.set(id, true)
      unique_all.push(id)
    }
  }
  let seen : Map[String, Bool] = Map([])
  let mut seen_count = 0
  let add = fn(id : String) {
    if seen_count >= limit || seen.contains(id) || !valid.contains(id) {
      return
    }
    seen.set(id, true)
    seen_count += 1
  }
  for i = 0; i < visible_ids.length(); i = i + 1 {
    add(visible_ids[i])
  }
  let prefetch_start = if unique_all.length() > prefetch_page_size {
    unique_all.length() - prefetch_page_size
  } else {
    0
  }
  for i = unique_all.length() - 1; i >= prefetch_start; i = i - 1 {
    add(unique_all[i])
  }
  for i = 0; i < previous_ids.length(); i = i + 1 {
    add(previous_ids[i])
  }
  let out : Array[String] = []
  for i = 0; i < unique_all.length(); i = i + 1 {
    let id = unique_all[i]
    if seen.contains(id) {
      out.push(id)
    }
  }
  FixedArray::from_array(out)
}

///|
#export_name("tvmCollectVisibleRowScopes")
pub fn tvm_collect_visible_row_scopes(
  items : FixedArray[MbtVisibleRowItem],
  valid_timeline_ids : FixedArray[String],
  max_invocation_ids : Int,
) -> MbtVisibleRowScopes {
  let valid : Map[String, Bool] = Map([])
  for i = 0; i < valid_timeline_ids.length(); i = i + 1 {
    valid.set(valid_timeline_ids[i], true)
  }
  let invocation_ids : Array[String] = []
  let seen_inv : Map[String, Bool] = Map([])
  let agent_ids : Array[String] = []
  let seen_agent : Map[String, Bool] = Map([])

  let add_inv = fn(id : String, is_src : Bool) {
    if !is_src ||
      invocation_ids.length() >= max_invocation_ids ||
      id.length() == 0 ||
      seen_inv.contains(id) ||
      !valid.contains(id) {
      return
    }
    seen_inv.set(id, true)
    invocation_ids.push(id)
  }

  let visit = fn(item : MbtVisibleRowItem) {
    add_inv(item.id, item.isInvocationSource)
    if item.isEligibleAgent &&
      item.agentMessageId.length() > 0 &&
      !seen_agent.contains(item.agentMessageId) &&
      valid.contains(item.agentMessageId) {
      seen_agent.set(item.agentMessageId, true)
      agent_ids.push(item.agentMessageId)
    }
    if item.parentId.length() > 0 {
      add_inv(item.parentId, item.parentIsInvocationSource)
    }
  }

  for i = 0; i < items.length(); i = i + 1 {
    if !items[i].isSecondaryFold {
      visit(items[i])
    }
  }
  for i = 0; i < items.length(); i = i + 1 {
    if items[i].isSecondaryFold {
      visit(items[i])
    }
  }

  {
    invocationIds: FixedArray::from_array(invocation_ids),
    agentIds: FixedArray::from_array(agent_ids),
  }
}

///|
#export_name("tvmResolveNextFirstItemIndex")
pub fn tvm_resolve_next_first_item_index(
  same_channel : Bool,
  prev_item_ids : FixedArray[String],
  prev_member_keys : FixedArray[FixedArray[String]],
  next_item_ids : FixedArray[String],
  next_member_keys : FixedArray[FixedArray[String]],
  current_first_item_index : Int,
  default_index : Int,
) -> MbtFirstItemIndexResult {
  if !same_channel {
    return { prependedCount: 0, nextFirstItemIndex: default_index }
  }
  let prev_len = prev_item_ids.length()
  let next_len = next_item_ids.length()
  if prev_len == 0 || next_len == 0 {
    return { prependedCount: 0, nextFirstItemIndex: current_first_item_index }
  }
  let first_prev_id = prev_item_ids[0]
  let mut exact_offset = -1
  for i = 0; i < next_len; i = i + 1 {
    if next_item_ids[i] == first_prev_id {
      exact_offset = i
      break
    }
  }
  if exact_offset > 0 && exact_offset + prev_len <= next_len {
    let mut all_match = true
    for i = 0; i < prev_len; i = i + 1 {
      if next_item_ids[exact_offset + i] != prev_item_ids[i] {
        all_match = false
        break
      }
    }
    if all_match {
      let prepended = if exact_offset < current_first_item_index {
        exact_offset
      } else {
        current_first_item_index
      }
      return {
        prependedCount: prepended,
        nextFirstItemIndex: current_first_item_index - prepended,
      }
    }
  }

  let next_index_by_key : Map[String, Int] = Map([])
  for row_idx = 0; row_idx < next_member_keys.length(); row_idx = row_idx + 1 {
    let keys = next_member_keys[row_idx]
    for j = 0; j < keys.length(); j = j + 1 {
      let k = keys[j]
      if !next_index_by_key.contains(k) {
        next_index_by_key.set(k, row_idx)
      }
    }
  }

  let matched_prev : Array[Int] = []
  let matched_next : Array[Int] = []
  let matched_shift : Array[Int] = []
  for prev_idx = 0; prev_idx < prev_len; prev_idx = prev_idx + 1 {
    let mut found_idx = -1
    if prev_idx < prev_member_keys.length() {
      let keys = prev_member_keys[prev_idx]
      for j = 0; j < keys.length(); j = j + 1 {
        match next_index_by_key.get(keys[j]) {
          Some(cand) => {
            found_idx = cand
            break
          }
          None => ()
        }
      }
    } else {
      match next_index_by_key.get(prev_item_ids[prev_idx]) {
        Some(cand) => found_idx = cand
        None => ()
      }
    }
    if found_idx >= 0 {
      matched_prev.push(prev_idx)
      matched_next.push(found_idx)
      matched_shift.push(found_idx - prev_idx)
    }
  }

  let matched_len = matched_prev.length()
  let all_survived = matched_len == prev_len
  let majority_survived = matched_len >= 2 && matched_len * 2 >= prev_len
  if !all_survived && !majority_survived {
    return { prependedCount: 0, nextFirstItemIndex: current_first_item_index }
  }
  if matched_prev[0] == 0 && matched_next[0] == 0 {
    return { prependedCount: 0, nextFirstItemIndex: current_first_item_index }
  }

  let shift_counts : Map[Int, Int] = Map([])
  let shift_earliest : Map[Int, Int] = Map([])
  let distinct_shifts : Array[Int] = []
  for i = 0; i < matched_len; i = i + 1 {
    let sh = matched_shift[i]
    if sh <= 0 {
      continue
    }
    match shift_counts.get(sh) {
      Some(c) => shift_counts.set(sh, c + 1)
      None => {
        shift_counts.set(sh, 1)
        shift_earliest.set(sh, matched_prev[i])
        distinct_shifts.push(sh)
      }
    }
  }
  let mut best_shift = 0
  let mut best_count = 0
  let mut best_earliest = 2147483647
  for i = 0; i < distinct_shifts.length(); i = i + 1 {
    let sh = distinct_shifts[i]
    let cnt = shift_counts.get(sh).unwrap_or(0)
    let earliest = shift_earliest.get(sh).unwrap_or(2147483647)
    if cnt > best_count || (cnt == best_count && earliest < best_earliest) {
      best_shift = sh
      best_count = cnt
      best_earliest = earliest
    }
  }
  if best_shift <= 0 || (!all_survived && best_count < 2) {
    return { prependedCount: 0, nextFirstItemIndex: current_first_item_index }
  }
  let prepended = if best_shift < current_first_item_index {
    best_shift
  } else {
    current_first_item_index
  }
  {
    prependedCount: prepended,
    nextFirstItemIndex: current_first_item_index - prepended,
  }
}

///|
#export_name("tvmHasNonTailRowStructureChange")
pub fn tvm_has_non_tail_row_structure_change(
  same_channel : Bool,
  prev_item_ids : FixedArray[String],
  next_item_ids : FixedArray[String],
) -> Bool {
  if !same_channel || prev_item_ids.length() == 0 || next_item_ids.length() == 0 {
    return false
  }
  let shared = if prev_item_ids.length() < next_item_ids.length() {
    prev_item_ids.length()
  } else {
    next_item_ids.length()
  }
  for i = 0; i < shared; i = i + 1 {
    if prev_item_ids[i] != next_item_ids[i] {
      return true
    }
  }
  false
}

///|
#export_name("tvmAssignStableTimelineRowKeys")
pub fn tvm_assign_stable_timeline_row_keys(
  rows : FixedArray[MbtRowKeyInput],
  prev_member_ids : FixedArray[String],
  prev_member_keys : FixedArray[String],
) -> MbtStableRowKeysResult {
  let prev_map : Map[String, String] = Map([])
  let prev_len = if prev_member_ids.length() < prev_member_keys.length() {
    prev_member_ids.length()
  } else {
    prev_member_keys.length()
  }
  for i = 0; i < prev_len; i = i + 1 {
    prev_map.set(prev_member_ids[i], prev_member_keys[i])
  }
  let row_keys : Array[MbtRowKeyPair] = []
  let claimed : Map[String, Bool] = Map([])
  let next_by_member : Array[MbtRowKeyPair] = []

  for i = 0; i < rows.length(); i = i + 1 {
    let row = rows[i]
    if !row.hasConnectorCalls {
      row_keys.push({ key: row.id, value: row.id })
      claimed.set(row.id, true)
    }
  }
  for i = 0; i < rows.length(); i = i + 1 {
    let row = rows[i]
    if !row.hasConnectorCalls {
      continue
    }
    let candidate = match prev_map.get(row.firstCallId) {
      Some(k) => Some(k)
      None => prev_map.get(row.lastCallId)
    }
    let key = match candidate {
      Some(c) if !claimed.contains(c) => c
      _ =>
        if !claimed.contains(row.id) {
          row.id
        } else {
          let base = "\{row.id}:\{row.lastCallId}"
          let mut k = base
          let mut suffix = 1
          while claimed.contains(k) {
            k = "\{base}:\{suffix}"
            suffix += 1
          }
          k
        }
    }
    claimed.set(key, true)
    row_keys.push({ key: row.id, value: key })
    next_by_member.push({ key: row.firstCallId, value: key })
    if row.lastCallId != row.firstCallId {
      next_by_member.push({ key: row.lastCallId, value: key })
    }
  }
  {
    rowKeys: FixedArray::from_array(row_keys),
    nextByMember: FixedArray::from_array(next_by_member),
  }
}

///|
#export_name("tvmEstimateTimelineRowHeight")
pub fn tvm_estimate_timeline_row_height(
  recalled : Bool,
  is_work_activity : Bool,
  is_folded_or_connector : Bool,
  github_slip_visible_count : Int,
  body : String,
  attachment_count : Int,
) -> Int {
  if recalled {
    return 32
  }
  if is_work_activity {
    return 26
  }
  if is_folded_or_connector {
    return 38
  }
  if github_slip_visible_count > 0 {
    let extra = github_slip_visible_count - 1
    let clamped_extra = if extra > 4 { 4 } else { extra }
    return 96 + clamped_extra * 32
  }
  let len = body.length()
  let mut lines = 0
  let mut line_len = 0
  for i = 0; i < len; i = i + 1 {
    if body.code_unit_at(i) == 10 {
      lines += if line_len <= 46 { 1 } else { (line_len + 45) / 46 }
      line_len = 0
    } else {
      line_len += 1
    }
  }
  lines += if line_len <= 46 { 1 } else { (line_len + 45) / 46 }
  let raw = 28 + lines * 22 + attachment_count * 160
  if raw < 44 { 44 } else if raw > 960 { 960 } else { raw }
}

///|
#export_name("tvmComputeExposedHighWater")
pub fn tvm_compute_exposed_high_water(
  entries : FixedArray[MbtExposedSeqEntry],
  fallback_channel_id : String,
) -> FixedArray[MbtChannelHighWater] {
  let hw : Map[String, Double] = Map([])
  let order : Array[String] = []
  for i = 0; i < entries.length(); i = i + 1 {
    let e = entries[i]
    let cid = if e.channelId.length() > 0 { e.channelId } else { fallback_channel_id }
    if cid.length() == 0 || e.sequence.is_nan() || e.sequence.is_inf() || e.sequence <= 0.0 {
      continue
    }
    match hw.get(cid) {
      Some(prev) =>
        if e.sequence > prev {
          hw.set(cid, e.sequence)
        }
      None => {
        hw.set(cid, e.sequence)
        order.push(cid)
      }
    }
  }
  let out : Array[MbtChannelHighWater] = []
  for i = 0; i < order.length(); i = i + 1 {
    let cid = order[i]
    out.push({ channelId: cid, sequence: hw.get(cid).unwrap_or(0.0) })
  }
  FixedArray::from_array(out)
}

///|
#export_name("tvmMessageAnchorId")
pub fn tvm_message_anchor_id(message_id : String) -> String? {
  if message_id.length() > 0 { Some("message:\{message_id}") } else { None }
}

///|
#export_name("tvmMessageCopyText")
pub fn tvm_message_copy_text(
  body : String,
  is_event : Bool,
  author : String,
) -> String {
  if is_event && author != "xMatrix" { "\{author} - \{body}" } else { body }
}

///|
#export_name("tvmReactionReactorsSummary")
pub fn tvm_reaction_reactors_summary(
  reactor_identity_ids : FixedArray[String],
  reactor_labels : FixedArray[String],
  current_user_identity_id : String,
) -> String {
  let n = if reactor_identity_ids.length() < reactor_labels.length() {
    reactor_identity_ids.length()
  } else {
    reactor_labels.length()
  }
  if n == 0 {
    return ""
  }
  let names : Array[String] = []
  for i = 0; i < n; i = i + 1 {
    let label = if reactor_identity_ids[i] == current_user_identity_id {
      "You"
    } else {
      reactor_labels[i]
    }
    names.push(label)
  }
  if n == 1 {
    return names[0]
  }
  let buf = StringBuilder()
  for i = 0; i < n - 1; i = i + 1 {
    if i > 0 {
      buf.write_string(", ")
    }
    buf.write_string(names[i])
  }
  buf.write_string(" and ")
  buf.write_string(names[n - 1])
  buf.to_string()
}

///|
#export_name("tvmAttachmentCopyLabel")
pub fn tvm_attachment_copy_label(
  name : String,
  failed : Bool,
  copied : Bool,
) -> String {
  let prefix = if failed {
    "Could not copy"
  } else if copied {
    "Copied"
  } else {
    "Copy"
  }
  "\{prefix} \{name}"
}
