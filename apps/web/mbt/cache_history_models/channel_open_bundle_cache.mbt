///| Pure planners and revision/cache gates for `channel-open-bundle-cache.ts`.

///|
pub(all) struct MbtOpeningFrameVisitNext {
  changed : Bool
  channelId : String?
  visitId : Int
  wasProvisional : Bool
  hasHead : Bool
  headSequence : Double
  hasRev : Bool
  contentRevision : Double
}

///|
pub(all) struct MbtOptionalSafeInt {
  valid : Bool
  value : Double
}

///|
pub(all) struct MbtParsedPageRevKey {
  valid : Bool
  pageId : String
  revision : Double
}

///|
pub(all) struct MbtMergeKeyedItem {
  fromNext : Bool
  index : Int
}

///|
pub(all) struct MbtBundledLaunchesPlan {
  canMergeExisting : Bool
  mergedSourceIds : FixedArray[String]
}

///|
pub(all) struct MbtBundledPageEditsSeedPlan {
  accept : Bool
  canMergeExisting : Bool
  mergedMessageIds : FixedArray[String]
}

///|
pub(all) struct MbtPageEditsQueryAction {
  action : String
  requestedIds : FixedArray[String]
}

///|
pub(all) struct MbtReadBundledPageEditsPlan {
  hit : Bool
  matchingEditIndices : FixedArray[Int]
}

///|
pub(all) struct MbtPageRevRef {
  pageId : String
  revision : Int
}

///|
pub(all) struct MbtPersistedBundleRefsPlan {
  summaryPageIds : FixedArray[String]
  docPageIds : FixedArray[String]
  revRefs : FixedArray[MbtPageRevRef]
}

///|
pub(all) struct MbtDiskBundleAdmissionPlan {
  admitAny : Bool
  includeLinkedPages : Bool
  includeMemoryCursorTrail : Bool
  includePageSummaries : Bool
  includeEvaluationTraces : Bool
  includePageEdits : Bool
  includeAgentLaunches : Bool
  includePageDocuments : Bool
  includePageRevisions : Bool
}

///|
#export_name("cobcAdvanceOpeningFrameVisit")
pub fn cobc_advance_opening_frame_visit(
  prev_channel_id : String?,
  prev_visit_id : Int,
  prev_was_provisional : Bool,
  prev_has_head : Bool,
  prev_head : Double,
  prev_has_rev : Bool,
  prev_rev : Double,
  channel_id : String?,
  is_provisional : Bool,
  live_has_head : Bool,
  live_head : Double,
  live_has_rev : Bool,
  live_rev : Double,
) -> MbtOpeningFrameVisitNext {
  if prev_channel_id != channel_id {
    return {
      changed: true,
      channelId: channel_id,
      visitId: prev_visit_id + 1,
      wasProvisional: is_provisional,
      hasHead: live_has_head,
      headSequence: live_head,
      hasRev: live_has_rev,
      contentRevision: live_rev,
    }
  }
  let provisional_promoted = prev_was_provisional && !is_provisional
  let initially_unresolved = !prev_has_head &&
    !prev_has_rev &&
    (live_has_head || live_has_rev)
  if provisional_promoted || initially_unresolved {
    return {
      changed: true,
      channelId: prev_channel_id,
      visitId: prev_visit_id,
      wasProvisional: is_provisional,
      hasHead: live_has_head,
      headSequence: live_head,
      hasRev: live_has_rev,
      contentRevision: live_rev,
    }
  }
  {
    changed: false,
    channelId: prev_channel_id,
    visitId: prev_visit_id,
    wasProvisional: prev_was_provisional,
    hasHead: prev_has_head,
    headSequence: prev_head,
    hasRev: prev_has_rev,
    contentRevision: prev_rev,
  }
}

///|
#export_name("cobcBundledPageEditsTtlMs")
pub fn cobc_bundled_page_edits_ttl_ms(
  has_revision : Bool,
  versioned_ttl_ms : Double,
  unversioned_ttl_ms : Double,
) -> Double {
  if has_revision { versioned_ttl_ms } else { unversioned_ttl_ms }
}

///|
#export_name("cobcCanApplySidecars")
pub fn cobc_can_apply_sidecars(
  has_held : Bool,
  held_rev : Double,
  has_incoming : Bool,
  incoming_rev : Double,
) -> Bool {
  if !has_held {
    return true
  }
  if !has_incoming {
    return false
  }
  incoming_rev >= held_rev
}

///|
#export_name("cobcShouldRecordSidecarRevision")
pub fn cobc_should_record_sidecar_revision(
  has_held : Bool,
  held_rev : Double,
  incoming_rev : Double,
) -> Bool {
  !(has_held && held_rev >= incoming_rev)
}

///|
#export_name("cobcNormalizeContentRevision")
pub fn cobc_normalize_content_revision(
  has_value : Bool,
  value : Double,
) -> MbtOptionalSafeInt {
  if has_value && is_safe_int_double(value) && value >= 0.0 {
    { valid: true, value }
  } else {
    { valid: false, value: 0.0 }
  }
}

///|
#export_name("cobcParsePageRevisionKey")
pub fn cobc_parse_page_revision_key(
  key : String,
  doc_page_id : String,
  doc_head_revision : Double,
) -> MbtParsedPageRevKey {
  let len = key.length()
  let mut sep = -1
  for i = len - 1; i >= 0; i = i - 1 {
    if key.code_unit_at(i) == 58 {
      sep = i
      break
    }
  }
  let page_id = if sep > 0 { key.unsafe_substring(start=0, end=sep) } else { doc_page_id }
  let parsed_rev = if sep > 0 {
    parse_positive_int_str(key.unsafe_substring(start=sep + 1, end=len))
  } else {
    -1
  }
  let revision = if parsed_rev > 0 {
    parsed_rev.to_double()
  } else {
    doc_head_revision
  }
  if page_id.length() == 0 ||
    doc_page_id != page_id ||
    !is_safe_int_double(revision) ||
    revision <= 0.0 {
    return { valid: false, pageId: "", revision: 0.0 }
  }
  { valid: true, pageId: page_id, revision }
}

///|
#export_name("cobcMergeKeyedOrder")
pub fn cobc_merge_keyed_order(
  prev_keys : FixedArray[String],
  next_keys : FixedArray[String],
) -> FixedArray[MbtMergeKeyedItem] {
  let out : Array[MbtMergeKeyedItem] = []
  let idx_by_key : Map[String, Int] = Map([])
  for i = 0; i < prev_keys.length(); i = i + 1 {
    let k = prev_keys[i]
    match idx_by_key.get(k) {
      Some(pos) => out[pos] = { fromNext: false, index: i }
      None => {
        idx_by_key.set(k, out.length())
        out.push({ fromNext: false, index: i })
      }
    }
  }
  for i = 0; i < next_keys.length(); i = i + 1 {
    let k = next_keys[i]
    match idx_by_key.get(k) {
      Some(pos) => out[pos] = { fromNext: true, index: i }
      None => {
        idx_by_key.set(k, out.length())
        out.push({ fromNext: true, index: i })
      }
    }
  }
  FixedArray::from_array(out)
}

///|
#export_name("cobcMergeUniqueStrings")
pub fn cobc_merge_unique_strings(
  prev : FixedArray[String],
  next : FixedArray[String],
) -> FixedArray[String] {
  let seen : Map[String, Bool] = Map([])
  let out : Array[String] = []
  for i = 0; i < prev.length(); i = i + 1 {
    let s = prev[i]
    if !seen.contains(s) {
      seen.set(s, true)
      out.push(s)
    }
  }
  for i = 0; i < next.length(); i = i + 1 {
    let s = next[i]
    if !seen.contains(s) {
      seen.set(s, true)
      out.push(s)
    }
  }
  FixedArray::from_array(out)
}

///|
#export_name("cobcPlanBundledLaunchesUpdate")
pub fn cobc_plan_bundled_launches_update(
  now : Double,
  ttl_ms : Double,
  has_existing : Bool,
  existing_received_at : Double,
  existing_has_rev : Bool,
  existing_rev : Double,
  existing_source_ids : FixedArray[String],
  incoming_has_rev : Bool,
  incoming_rev : Double,
  incoming_source_ids : FixedArray[String],
) -> MbtBundledLaunchesPlan {
  let fresh = has_existing && now - existing_received_at <= ttl_ms
  let can_merge = fresh &&
    (!incoming_has_rev || !existing_has_rev || incoming_rev == existing_rev)
  let base_ids : FixedArray[String] = if can_merge { existing_source_ids } else { [] }
  {
    canMergeExisting: can_merge,
    mergedSourceIds: cobc_merge_unique_strings(base_ids, incoming_source_ids),
  }
}

///|
#export_name("cobcPlanBundledPageEditsSeed")
pub fn cobc_plan_bundled_page_edits_seed(
  now : Double,
  unversioned_ttl_ms : Double,
  versioned_ttl_ms : Double,
  has_existing : Bool,
  existing_received_at : Double,
  existing_has_rev : Bool,
  existing_rev : Double,
  existing_message_ids : FixedArray[String],
  incoming_has_rev : Bool,
  incoming_rev : Double,
  incoming_message_ids : FixedArray[String],
) -> MbtBundledPageEditsSeedPlan {
  let existing_ttl = cobc_bundled_page_edits_ttl_ms(
    existing_has_rev,
    versioned_ttl_ms,
    unversioned_ttl_ms,
  )
  let fresh = has_existing &&
    now >= existing_received_at &&
    now - existing_received_at <= existing_ttl
  if !incoming_has_rev && fresh && existing_has_rev {
    return { accept: false, canMergeExisting: false, mergedMessageIds: [] }
  }
  if incoming_has_rev && fresh && existing_has_rev && incoming_rev < existing_rev {
    return { accept: false, canMergeExisting: false, mergedMessageIds: [] }
  }
  let can_merge = fresh &&
    incoming_has_rev == existing_has_rev &&
    (!incoming_has_rev || incoming_rev == existing_rev)
  let base_ids : FixedArray[String] = if can_merge { existing_message_ids } else { [] }
  {
    accept: true,
    canMergeExisting: can_merge,
    mergedMessageIds: cobc_merge_unique_strings(base_ids, incoming_message_ids),
  }
}

///|
#export_name("cobcPlanPageEditsQueryAction")
pub fn cobc_plan_page_edits_query_action(
  after_channel : FixedArray[String],
  has_normalized_rev : Bool,
  normalized_rev : Double,
  covered_ids : FixedArray[String],
) -> MbtPageEditsQueryAction {
  let target_rev_tag = if has_normalized_rev {
    "rev:\{normalized_rev.to_int64()}"
  } else {
    "rev:unversioned"
  }
  let has_rev_tag = after_channel.length() > 0 && after_channel[0].has_prefix("rev:")
  let matches_revision = if has_rev_tag {
    after_channel[0] == target_rev_tag
  } else {
    !has_normalized_rev
  }
  if !matches_revision {
    return { action: "skip", requestedIds: [] }
  }
  let start = if has_rev_tag { 1 } else { 0 }
  let req_len = after_channel.length() - start
  if req_len <= 0 {
    return { action: "remove", requestedIds: [] }
  }
  let covered : Map[String, Bool] = Map([])
  for i = 0; i < covered_ids.length(); i = i + 1 {
    covered.set(covered_ids[i], true)
  }
  let requested : Array[String] = []
  for i = start; i < after_channel.length(); i = i + 1 {
    let id = after_channel[i]
    if !covered.contains(id) {
      return { action: "remove", requestedIds: [] }
    }
    requested.push(id)
  }
  { action: "update", requestedIds: FixedArray::from_array(requested) }
}

///|
#export_name("cobcCanReadBundledLaunches")
pub fn cobc_can_read_bundled_launches(
  now : Double,
  ttl_ms : Double,
  received_at : Double,
  cached_source_ids : FixedArray[String],
  requested_source_ids : FixedArray[String],
) -> Bool {
  if requested_source_ids.length() == 0 || now - received_at > ttl_ms {
    return false
  }
  let covered : Map[String, Bool] = Map([])
  for i = 0; i < cached_source_ids.length(); i = i + 1 {
    covered.set(cached_source_ids[i], true)
  }
  for i = 0; i < requested_source_ids.length(); i = i + 1 {
    if !covered.contains(requested_source_ids[i]) {
      return false
    }
  }
  true
}

///|
#export_name("cobcPlanReadBundledPageEdits")
pub fn cobc_plan_read_bundled_page_edits(
  now : Double,
  unversioned_ttl_ms : Double,
  versioned_ttl_ms : Double,
  cached_received_at : Double,
  cached_has_rev : Bool,
  cached_rev : Double,
  cached_message_ids : FixedArray[String],
  cached_edit_message_ids : FixedArray[String],
  requested_message_ids : FixedArray[String],
  expected_has_rev : Bool,
  expected_rev : Double,
) -> MbtReadBundledPageEditsPlan {
  if requested_message_ids.length() == 0 {
    return { hit: false, matchingEditIndices: [] }
  }
  if expected_has_rev {
    if !cached_has_rev || cached_rev != expected_rev {
      return { hit: false, matchingEditIndices: [] }
    }
  } else if cached_has_rev {
    return { hit: false, matchingEditIndices: [] }
  }
  let ttl_ms = cobc_bundled_page_edits_ttl_ms(
    expected_has_rev,
    versioned_ttl_ms,
    unversioned_ttl_ms,
  )
  if now < cached_received_at || now - cached_received_at > ttl_ms {
    return { hit: false, matchingEditIndices: [] }
  }
  let covered : Map[String, Bool] = Map([])
  for i = 0; i < cached_message_ids.length(); i = i + 1 {
    covered.set(cached_message_ids[i], true)
  }
  let requested : Map[String, Bool] = Map([])
  for i = 0; i < requested_message_ids.length(); i = i + 1 {
    let id = requested_message_ids[i]
    if !covered.contains(id) {
      return { hit: false, matchingEditIndices: [] }
    }
    requested.set(id, true)
  }
  let indices : Array[Int] = []
  for i = 0; i < cached_edit_message_ids.length(); i = i + 1 {
    if requested.contains(cached_edit_message_ids[i]) {
      indices.push(i)
    }
  }
  { hit: true, matchingEditIndices: FixedArray::from_array(indices) }
}

///|
#export_name("cobcPlanPrefetchEditSnapshots")
pub fn cobc_plan_prefetch_edit_snapshots(
  candidate_page_ids : FixedArray[String],
  candidate_revisions : FixedArray[Int],
  cached_keys : FixedArray[String],
  max_count : Int,
) -> FixedArray[MbtPageRevRef] {
  let cached : Map[String, Bool] = Map([])
  for i = 0; i < cached_keys.length(); i = i + 1 {
    cached.set(cached_keys[i], true)
  }
  let seen : Map[String, Bool] = Map([])
  let out : Array[MbtPageRevRef] = []
  let len = if candidate_page_ids.length() < candidate_revisions.length() {
    candidate_page_ids.length()
  } else {
    candidate_revisions.length()
  }
  for i = 0; i < len && out.length() < max_count; i = i + 1 {
    let page_id = candidate_page_ids[i]
    let rev = candidate_revisions[i]
    let key = "\{page_id}:\{rev}"
    if seen.contains(key) || cached.contains(key) {
      continue
    }
    seen.set(key, true)
    out.push({ pageId: page_id, revision: rev })
  }
  FixedArray::from_array(out)
}

///|
#export_name("cobcPlanMissingEmbedPageIds")
pub fn cobc_plan_missing_embed_page_ids(
  candidate_page_ids : FixedArray[String],
  cached_page_ids : FixedArray[String],
  max_count : Int,
) -> FixedArray[String] {
  let cached : Map[String, Bool] = Map([])
  for i = 0; i < cached_page_ids.length(); i = i + 1 {
    cached.set(cached_page_ids[i], true)
  }
  let seen : Map[String, Bool] = Map([])
  let out : Array[String] = []
  for i = 0; i < candidate_page_ids.length() && out.length() < max_count; i = i + 1 {
    let page_id = candidate_page_ids[i]
    if seen.contains(page_id) {
      continue
    }
    seen.set(page_id, true)
    if !cached.contains(page_id) {
      out.push(page_id)
    }
  }
  FixedArray::from_array(out)
}

///|
#export_name("cobcPlanPersistedBundleRefs")
pub fn cobc_plan_persisted_bundle_refs(
  link_page_ids : FixedArray[String],
  link_needs_doc : FixedArray[Bool],
  trail_page_ids : FixedArray[String],
  trail_needs_doc : FixedArray[Bool],
  edit_page_ids : FixedArray[String],
  edit_rev_page_ids : FixedArray[String],
  edit_revs : FixedArray[Int],
  msg_page_ids : FixedArray[String],
  msg_needs_doc : FixedArray[Bool],
  max_revs : Int,
) -> MbtPersistedBundleRefsPlan {
  let summary_seen : Map[String, Bool] = Map([])
  let summary_out : Array[String] = []
  let doc_seen : Map[String, Bool] = Map([])
  let doc_out : Array[String] = []
  let rev_seen : Map[String, Bool] = Map([])
  let rev_out : Array[MbtPageRevRef] = []

  let add_summary = fn(id : String) {
    if !summary_seen.contains(id) {
      summary_seen.set(id, true)
      summary_out.push(id)
    }
  }
  let add_doc = fn(id : String) {
    if !doc_seen.contains(id) {
      doc_seen.set(id, true)
      doc_out.push(id)
    }
  }
  let add_rev = fn(page_id : String, rev : Int) {
    if page_id.length() == 0 || rev < 1 || rev_out.length() >= max_revs {
      return
    }
    let key = "\{page_id}:\{rev}"
    if !rev_seen.contains(key) {
      rev_seen.set(key, true)
      rev_out.push({ pageId: page_id, revision: rev })
    }
  }

  for i = 0; i < link_page_ids.length(); i = i + 1 {
    let id = link_page_ids[i]
    add_summary(id)
    if i < link_needs_doc.length() && link_needs_doc[i] {
      add_doc(id)
    }
  }
  for i = 0; i < trail_page_ids.length(); i = i + 1 {
    let id = trail_page_ids[i]
    add_summary(id)
    if i < trail_needs_doc.length() && trail_needs_doc[i] {
      add_doc(id)
    }
  }
  for i = 0; i < edit_page_ids.length(); i = i + 1 {
    let id = edit_page_ids[i]
    add_summary(id)
    add_doc(id)
  }
  let rev_len = if edit_rev_page_ids.length() < edit_revs.length() {
    edit_rev_page_ids.length()
  } else {
    edit_revs.length()
  }
  for i = 0; i < rev_len; i = i + 1 {
    add_rev(edit_rev_page_ids[i], edit_revs[i])
  }
  for i = 0; i < msg_page_ids.length(); i = i + 1 {
    let id = msg_page_ids[i]
    add_summary(id)
    if i < msg_needs_doc.length() && msg_needs_doc[i] {
      add_doc(id)
    }
  }
  {
    summaryPageIds: FixedArray::from_array(summary_out),
    docPageIds: FixedArray::from_array(doc_out),
    revRefs: FixedArray::from_array(rev_out),
  }
}

///|
#export_name("cobcPlanDiskOpenBundleAdmission")
pub fn cobc_plan_disk_open_bundle_admission(
  admit_channel_metadata : Bool,
  admit_window_sidecars : Bool,
  admit_immutable_revisions : Bool,
  admit_page_documents : Bool,
  has_linked_pages : Bool,
  has_memory_cursor_trail : Bool,
  has_page_summaries : Bool,
  has_evaluation_traces : Bool,
  has_page_edits : Bool,
  has_agent_launches : Bool,
  has_page_documents : Bool,
  has_page_revisions : Bool,
) -> MbtDiskBundleAdmissionPlan {
  let admit_any = admit_channel_metadata ||
    admit_window_sidecars ||
    admit_immutable_revisions ||
    admit_page_documents
  {
    admitAny: admit_any,
    includeLinkedPages: admit_channel_metadata && has_linked_pages,
    includeMemoryCursorTrail: admit_channel_metadata && has_memory_cursor_trail,
    includePageSummaries: admit_channel_metadata && has_page_summaries,
    includeEvaluationTraces: admit_channel_metadata && has_evaluation_traces,
    includePageEdits: admit_window_sidecars && has_page_edits,
    includeAgentLaunches: admit_window_sidecars && has_agent_launches,
    includePageDocuments: admit_page_documents && has_page_documents,
    includePageRevisions: admit_immutable_revisions && has_page_revisions,
  }
}
