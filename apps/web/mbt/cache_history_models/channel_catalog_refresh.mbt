///| Pure lease assignment, catalog change coalescing, revision-watermark
/// gating, and message-window row-move planning for `channel-catalog-refresh.ts`.

///|
pub(all) struct MbtCatalogLeaseEntry {
  spaceId : String
  leaseId : Int
  reused : Bool
}

///|
pub(all) struct MbtCatalogLeasesPlan {
  unchanged : Bool
  key : String
  entries : FixedArray[MbtCatalogLeaseEntry]
  nextSerial : Int
}

///|
pub(all) struct MbtCatalogChangeDetail {
  kind : String
  channelId : String
  spaceId : String
  hasRevision : Bool
  revision : Double
  at : String
}

///|
pub(all) struct MbtObserveRevisionPlan {
  action : String
  nextWatermark : Double
  updateStaleRefetch : Bool
}

///|
pub(all) struct MbtCatalogMessageEvent {
  channelId : String
  at : String
}

///|
pub(all) struct MbtCatalogMoveEntry {
  channelId : String
  fromFallback : Bool
  fallbackIndex : Int
  nextOwnActivityAt : String
  updatedActivity : Bool
}

///|
pub(all) struct MbtCatalogMessageMovePlan {
  moves : FixedArray[MbtCatalogMoveEntry]
  lacking : Bool
}

///|
pub(all) struct MbtCommitResolvePlan {
  useHeld : Bool
  evictOldest : Bool
}

///|
#export_name("ccrNextCatalogLeases")
pub fn ccr_next_catalog_leases(
  held_key : String,
  held_session : String,
  held_space_ids : FixedArray[String],
  held_lease_ids : FixedArray[Int],
  session : String,
  space_ids : FixedArray[String],
  serial_start : Int,
) -> MbtCatalogLeasesPlan {
  let key = if space_ids.length() == 0 {
    ""
  } else {
    let buf = StringBuilder()
    buf.write_string(session)
    for i = 0; i < space_ids.length(); i = i + 1 {
      buf.write_char('\u{0000}')
      buf.write_string(space_ids[i])
    }
    buf.to_string()
  }
  if held_key == key {
    return { unchanged: true, key, entries: [], nextSerial: serial_start }
  }
  let kept : Map[String, Int] = Map([])
  if held_session == session {
    let n = if held_space_ids.length() < held_lease_ids.length() {
      held_space_ids.length()
    } else {
      held_lease_ids.length()
    }
    for i = 0; i < n; i = i + 1 {
      kept.set(held_space_ids[i], held_lease_ids[i])
    }
  }
  let mut serial = serial_start
  let entries : Array[MbtCatalogLeaseEntry] = []
  for i = 0; i < space_ids.length(); i = i + 1 {
    let sid = space_ids[i]
    match kept.get(sid) {
      Some(id) => entries.push({ spaceId: sid, leaseId: id, reused: true })
      None => {
        serial += 1
        entries.push({ spaceId: sid, leaseId: serial, reused: false })
      }
    }
  }
  {
    unchanged: false,
    key,
    entries: FixedArray::from_array(entries),
    nextSerial: serial,
  }
}

///|
#export_name("ccrCoalesceCatalogChanges")
pub fn ccr_coalesce_catalog_changes(
  details : FixedArray[MbtCatalogChangeDetail],
) -> FixedArray[MbtCatalogChangeDetail] {
  let mut has_rev = false
  let mut rev_idx = 0
  let mut rev_val = 0.0
  let mut has_struct = false
  let mut struct_idx = 0
  let per_channel_idx : Map[String, Int] = Map([])
  let per_channel_order : Array[String] = []

  for i = 0; i < details.length(); i = i + 1 {
    let d = details[i]
    if d.kind == "revision" && d.hasRevision {
      if !has_rev || d.revision > rev_val {
        has_rev = true
        rev_idx = i
        rev_val = d.revision
      }
    } else if (d.kind == "message" || d.kind == "presence") && d.channelId.length() > 0 {
      match per_channel_idx.get(d.channelId) {
        None => {
          per_channel_idx.set(d.channelId, i)
          per_channel_order.push(d.channelId)
        }
        Some(prev_i) => {
          let prev_kind = details[prev_i].kind
          if d.kind == "presence" || prev_kind == "message" {
            per_channel_idx.set(d.channelId, i)
          }
        }
      }
    } else if !has_struct {
      has_struct = true
      struct_idx = i
    }
  }

  let out : Array[MbtCatalogChangeDetail] = []
  if has_rev {
    out.push(details[rev_idx])
  }
  if has_struct {
    out.push(details[struct_idx])
  } else {
    for i = 0; i < per_channel_order.length(); i = i + 1 {
      let cid = per_channel_order[i]
      match per_channel_idx.get(cid) {
        Some(idx) => out.push(details[idx])
        None => ()
      }
    }
  }
  FixedArray::from_array(out)
}

///|
#export_name("ccrQueryCatalogRevision")
pub fn ccr_query_catalog_revision(page_revisions : FixedArray[Double]) -> Double {
  let len = page_revisions.length()
  if len == 0 {
    return 0.0
  }
  let mut min_rev = if is_safe_int_double(page_revisions[0]) {
    page_revisions[0]
  } else {
    0.0
  }
  for i = 1; i < len; i = i + 1 {
    let v = if is_safe_int_double(page_revisions[i]) {
      page_revisions[i]
    } else {
      0.0
    }
    if v < min_rev {
      min_rev = v
    }
  }
  min_rev
}

///|
#export_name("ccrPlanObserveRevision")
pub fn ccr_plan_observe_revision(
  revision : Double,
  current_watermark : Double,
  has_source : Bool,
  prev_stale_refetch : Double,
  is_source_search : Bool,
) -> MbtObserveRevisionPlan {
  if !is_safe_int_double(revision) || revision < 1.0 {
    return { action: "noop", nextWatermark: current_watermark, updateStaleRefetch: false }
  }
  if has_source {
    if revision >= current_watermark {
      return { action: "noop", nextWatermark: current_watermark, updateStaleRefetch: false }
    }
    if prev_stale_refetch < current_watermark {
      return {
        action: if is_source_search { "remove_source" } else { "invalidate_source" },
        nextWatermark: current_watermark,
        updateStaleRefetch: true,
      }
    }
    return { action: "noop", nextWatermark: current_watermark, updateStaleRefetch: false }
  }
  if revision <= current_watermark {
    return { action: "noop", nextWatermark: current_watermark, updateStaleRefetch: false }
  }
  { action: "advance_watermark", nextWatermark: revision, updateStaleRefetch: false }
}

///|
#export_name("ccrIsSearchCatalogQuery")
pub fn ccr_is_search_catalog_query(seg5 : String, seg6 : String) -> Bool {
  seg5 == "catalog" && seg6 == "search"
}

///|
#export_name("ccrIsConversationList")
pub fn ccr_is_conversation_list(
  seg6 : String,
  seg7 : String,
  seg8_is_null : Bool,
  seg9 : String,
) -> Bool {
  seg6 == "flat" && seg7 == "all" && seg8_is_null && seg9.length() == 0
}

///|
#export_name("ccrInConversationList")
pub fn ccr_in_conversation_list(
  channel_space_id : String,
  space_id : String,
  has_intake_of : Bool,
  intake_of_is_string : Bool,
  intake_of : String,
  has_viewer : Bool,
  viewer_id : String,
) -> Bool {
  if channel_space_id != space_id {
    return false
  }
  if !has_intake_of {
    return true
  }
  intake_of_is_string && has_viewer && intake_of == viewer_id
}

///|
#export_name("ccrPlanMessageQueryMoves")
pub fn ccr_plan_message_query_moves(
  messages : FixedArray[MbtCatalogMessageEvent],
  listed_ids : FixedArray[String],
  listed_own_activity_at : FixedArray[String],
  initial_first_id : String,
  is_flat : Bool,
  is_conversations : Bool,
  has_pages : Bool,
  awaited_ids : FixedArray[String],
  fallback_channel_ids : FixedArray[String],
  fallback_in_list : FixedArray[Bool],
  fallback_activity_at : FixedArray[String],
) -> MbtCatalogMessageMovePlan {
  let listed : Map[String, String] = Map([])
  for i = 0; i < listed_ids.length(); i = i + 1 {
    let at = if i < listed_own_activity_at.length() {
      listed_own_activity_at[i]
    } else {
      ""
    }
    listed.set(listed_ids[i], at)
  }
  let awaited : Map[String, Bool] = Map([])
  for i = 0; i < awaited_ids.length(); i = i + 1 {
    awaited.set(awaited_ids[i], true)
  }
  let fallback_idx : Map[String, Int] = Map([])
  for i = 0; i < fallback_channel_ids.length(); i = i + 1 {
    fallback_idx.set(fallback_channel_ids[i], i)
  }

  let moved_order : Array[String] = []
  let moved_entry : Map[String, MbtCatalogMoveEntry] = Map([])
  let mut first_id = initial_first_id
  let mut lacking = false

  for i = 0; i < messages.length(); i = i + 1 {
    let msg = messages[i]
    let cid = msg.channelId
    let at = msg.at

    let existing_moved = moved_entry.get(cid)
    let existing_listed = listed.get(cid)
    let mut entry : MbtCatalogMoveEntry? = None

    match existing_moved {
      Some(m) => {
        if at.length() > 0 && m.nextOwnActivityAt.length() > 0 && at < m.nextOwnActivityAt {
          continue
        }
        let next_at = if at.length() > 0 && at != m.nextOwnActivityAt {
          at
        } else {
          m.nextOwnActivityAt
        }
        let changed_at = next_at != m.nextOwnActivityAt
        if cid == first_id && !changed_at {
          continue
        }
        entry = Some({
          channelId: cid,
          fromFallback: m.fromFallback,
          fallbackIndex: m.fallbackIndex,
          nextOwnActivityAt: next_at,
          updatedActivity: m.updatedActivity || changed_at,
        })
      }
      None =>
        match existing_listed {
          Some(found_at) => {
            if at.length() > 0 && found_at.length() > 0 && at < found_at {
              continue
            }
            let updated_act = at.length() > 0 && at != found_at
            let next_at = if updated_act { at } else { found_at }
            if cid == first_id && !updated_act {
              continue
            }
            entry = Some({
              channelId: cid,
              fromFallback: false,
              fallbackIndex: -1,
              nextOwnActivityAt: next_at,
              updatedActivity: updated_act,
            })
          }
          None => {
            let can_use_fallback = is_conversations && has_pages
            let fb_idx = if can_use_fallback {
              fallback_idx.get(cid).unwrap_or(-1)
            } else {
              -1
            }
            let valid_fb = fb_idx >= 0 &&
              fb_idx < fallback_in_list.length() &&
              fallback_in_list[fb_idx]
            if !valid_fb {
              if is_flat && !(is_conversations && has_pages && awaited.contains(cid)) {
                lacking = true
              }
              continue
            }
            let fb_at = if at.length() > 0 {
              at
            } else if fb_idx < fallback_activity_at.length() {
              fallback_activity_at[fb_idx]
            } else {
              ""
            }
            entry = Some({
              channelId: cid,
              fromFallback: true,
              fallbackIndex: fb_idx,
              nextOwnActivityAt: fb_at,
              updatedActivity: true,
            })
          }
        }
    }

    match entry {
      Some(e) => {
        // Move `cid` to end of `moved_order` (Map delete+set semantics)
        if moved_entry.contains(cid) {
          let filtered : Array[String] = []
          for j = 0; j < moved_order.length(); j = j + 1 {
            if moved_order[j] != cid {
              filtered.push(moved_order[j])
            }
          }
          moved_order.clear()
          for j = 0; j < filtered.length(); j = j + 1 {
            moved_order.push(filtered[j])
          }
        }
        moved_order.push(cid)
        moved_entry.set(cid, e)
        first_id = cid
      }
      None => ()
    }
  }

  let moves : Array[MbtCatalogMoveEntry] = []
  for i = 0; i < moved_order.length(); i = i + 1 {
    match moved_entry.get(moved_order[i]) {
      Some(e) => moves.push(e)
      None => ()
    }
  }
  { moves: FixedArray::from_array(moves), lacking }
}

///|
#export_name("ccrPlanResolveChunks")
pub fn ccr_plan_resolve_chunks(
  unknown_ids : FixedArray[String],
  limit : Int,
) -> FixedArray[FixedArray[String]] {
  let seen : Map[String, Bool] = Map([])
  let unique : Array[String] = []
  for i = 0; i < unknown_ids.length(); i = i + 1 {
    let id = unknown_ids[i]
    if id.length() > 0 && !seen.contains(id) {
      seen.set(id, true)
      unique.push(id)
    }
  }
  let chunk_size = if limit < 1 { 1 } else { limit }
  let chunks : Array[FixedArray[String]] = []
  let mut i = 0
  while i < unique.length() {
    let end = if i + chunk_size < unique.length() {
      i + chunk_size
    } else {
      unique.length()
    }
    let chunk : Array[String] = []
    for j = i; j < end; j = j + 1 {
      chunk.push(unique[j])
    }
    chunks.push(FixedArray::from_array(chunk))
    i = end
  }
  FixedArray::from_array(chunks)
}

///|
#export_name("ccrPlanCommitResolve")
pub fn ccr_plan_commit_resolve(
  has_held : Bool,
  held_generation : Int,
  generation : Int,
  fresh : Bool,
  committed_size : Int,
  max_size : Int,
) -> MbtCommitResolvePlan {
  if has_held && held_generation > generation {
    return { useHeld: !fresh, evictOldest: false }
  }
  { useHeld: false, evictOldest: committed_size >= max_size }
}
