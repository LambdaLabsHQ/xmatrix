///|
/// Out-of-order Yjs update prerequisite fixpoint solver, queue admission/compaction
/// planner, and post-sync persistence/broadcast routing for `ChannelBlockSession`.

///|
priv struct DecodedStructDep {
  client : Int64
  clock : Int64
  length : Int64
  origin : MarkIdTuple?
  right_origin : MarkIdTuple?
  parent : MarkIdTuple?
}

///|
priv struct ClientClockItem {
  clock : Int64
  length : Int64
  entry_idx : Int
}

///|
fn parse_struct_deps_list(raw : Json) -> Array[DecodedStructDep]? {
  match raw {
    Null => None
    Array(items) => {
      let out : Array[DecodedStructDep] = []
      for raw_s in items {
        let s = match j_obj(raw_s) {
          Some(m) => m
          None => continue
        }
        match (j_get_i64(s, "client"), j_get_i64(s, "clock")) {
          (Some(client), Some(clock)) => {
            let raw_len = j_get_i64(s, "length").unwrap_or(1L)
            let length = if raw_len > 0L { raw_len } else { 1L }
            out.push({
              client,
              clock,
              length,
              origin: match s.get("origin") {
                Some(v) => parse_mark_id_tuple(v)
                None => None
              },
              right_origin: match s.get("rightOrigin") {
                Some(v) => parse_mark_id_tuple(v)
                None => None
              },
              parent: match s.get("parent") {
                Some(v) => parse_mark_id_tuple(v)
                None => None
              },
            })
          }
          _ => ()
        }
      }
      Some(out)
    }
    _ => None
  }
}

///|
/// Fixpoint pruning solver (#210): iteratively drops ONLY entries with a missing
/// clock gap or unsatisfied origin/rightOrigin/parent, returning the maximal
/// unlockable subset of indices!
/// Input JSON: `{ entries: [null | [{ client, clock, length, origin, rightOrigin, parent }]], stateVector: [[client, clock], ...] }`
/// Output JSON: `{ unlockedIndices: [...], remainingIndices: [...] }`
#export_name("extractUnlockablePendingIndicesJson")
pub fn extract_unlockable_pending_indices_json(input_json : String) -> String {
  let root = match parse_json_obj_opt(input_json) {
    Some(m) => m
    None => return "{\"unlockedIndices\":[],\"remainingIndices\":[]}"
  }
  let raw_entries = match j_get_arr(root, "entries") {
    Some(a) => a
    None => return "{\"unlockedIndices\":[],\"remainingIndices\":[]}"
  }
  let n = raw_entries.length()
  if n == 0 {
    return "{\"unlockedIndices\":[],\"remainingIndices\":[]}"
  }
  let sv = parse_state_vector_map(root.get("stateVector")).unwrap_or(Map([]))
  let decoded : Array[Array[DecodedStructDep]?] = []
  let active : Map[Int, Bool] = Map([])
  for i = 0; i < n; i = i + 1 {
    let d = parse_struct_deps_list(raw_entries[i])
    if d is Some(_) {
      active[i] = true
    }
    decoded.push(d)
  }

  let mut changed = true
  while changed && active.length() > 0 {
    changed = false
    let by_client : Map[Int64, Array[ClientClockItem]] = Map([])
    for idx, _ in active {
      match decoded[idx] {
        Some(structs) =>
          for s in structs {
            let list = match by_client.get(s.client) {
              Some(l) => l
              None => {
                let l : Array[ClientClockItem] = []
                by_client[s.client] = l
                l
              }
            }
            list.push({ clock: s.clock, length: s.length, entry_idx: idx })
          }
        None => ()
      }
    }
    let projected : Map[Int64, Int64] = Map([])
    for c, k in sv {
      projected[c] = k
    }
    let blocked : Map[Int, Bool] = Map([])
    for client, items in by_client {
      items.sort_by(fn(a, b) { a.clock.compare(b.clock) })
      let mut cursor = projected.get(client).unwrap_or(0L)
      for it in items {
        if it.clock > cursor {
          blocked[it.entry_idx] = true
          continue
        }
        let end = it.clock + it.length
        if end > cursor {
          cursor = end
        }
      }
      projected[client] = cursor
    }
    for idx, _ in active {
      if blocked.contains(idx) {
        continue
      }
      match decoded[idx] {
        Some(structs) =>
          for s in structs {
            let orig_missing = match s.origin {
              Some(o) => projected.get(o.client).unwrap_or(0L) <= o.clock
              None => false
            }
            let rorig_missing = match s.right_origin {
              Some(ro) => projected.get(ro.client).unwrap_or(0L) <= ro.clock
              None => false
            }
            let parent_missing = match s.parent {
              Some(p) => projected.get(p.client).unwrap_or(0L) <= p.clock
              None => false
            }
            if orig_missing || rorig_missing || parent_missing {
              blocked[idx] = true
              break
            }
          }
        None => ()
      }
    }
    if blocked.length() > 0 {
      for idx, _ in blocked {
        active.remove(idx)
      }
      changed = true
    }
  }

  let unlocked : Array[Int] = []
  let remaining : Array[Int] = []
  for i = 0; i < n; i = i + 1 {
    if active.contains(i) {
      unlocked.push(i)
    } else {
      remaining.push(i)
    }
  }
  let res : Map[String, Json] = Map([])
  res["unlockedIndices"] = j_int_array(unlocked)
  res["remainingIndices"] = j_int_array(remaining)
  Json::object(res).stringify()
}

///|
const MAX_PENDING_OOO_SLOTS : Int = 64

///|
const MAX_PENDING_OOO_BYTES : Int = 1048576

///|
/// Decide whether an incoming write frame should be deferred as out-of-order,
/// and if so, how to admit/compact it into the pending OOO queue (#195, #214).
/// Input JSON: `{ isDuplicate, existingClientIdx, existingClientBytes, queueLen, totalBytes, incomingBytes, mergedBytes }`
/// Output JSON: `{ action: "noop"|"compact_in_place"|"push_new"|"resync_cap", mutated: bool }`
#export_name("planOooQueueAdmissionJson")
pub fn plan_ooo_queue_admission_json(input_json : String) -> String {
  let root = match parse_json_obj_opt(input_json) {
    Some(m) => m
    None => return "{\"action\":\"noop\",\"mutated\":false}"
  }
  if j_get_bool(root, "isDuplicate").unwrap_or(false) {
    return "{\"action\":\"noop\",\"mutated\":false}"
  }
  let existing_idx = j_get_int(root, "existingClientIdx").unwrap_or(-1)
  let existing_bytes = j_get_int(root, "existingClientBytes").unwrap_or(0)
  let queue_len = j_get_int(root, "queueLen").unwrap_or(0)
  let total_bytes = j_get_int(root, "totalBytes").unwrap_or(0)
  let incoming_bytes = j_get_int(root, "incomingBytes").unwrap_or(0)
  let merged_bytes = j_get_int(root, "mergedBytes").unwrap_or(0)
  let (action, mutated) = if existing_idx != -1 {
    if total_bytes - existing_bytes + merged_bytes <= MAX_PENDING_OOO_BYTES {
      ("compact_in_place", true)
    } else {
      ("resync_cap", false)
    }
  } else if queue_len < MAX_PENDING_OOO_SLOTS &&
    total_bytes + incoming_bytes <= MAX_PENDING_OOO_BYTES {
    ("push_new", true)
  } else {
    ("resync_cap", false)
  }
  let res : Map[String, Json] = Map([])
  res["action"] = Json::string(action)
  res["mutated"] = Json::boolean(mutated)
  Json::object(res).stringify()
}

///|
/// Decide post-sync state transition (`dirty`, `editEpoch` bump, `persist`) after
/// processing a Yjs SYNC write frame.
/// Input JSON: `{ isWriteUpdate, hasDiff, matchesCommitted, dirty, revokedGrew, candidatesChanged, oooChanged }`
/// Output JSON: `{ action: "mark_dirty"|"clear_dirty_and_persist"|"persist_meta_only"|"noop" }`
#export_name("planPostSyncWriteTransitionJson")
pub fn plan_post_sync_write_transition_json(input_json : String) -> String {
  let root = match parse_json_obj_opt(input_json) {
    Some(m) => m
    None => return "{\"action\":\"noop\"}"
  }
  let is_write = j_get_bool(root, "isWriteUpdate").unwrap_or(false)
  if !is_write {
    return "{\"action\":\"noop\"}"
  }
  let has_diff = j_get_bool(root, "hasDiff").unwrap_or(false)
  let matches_committed = j_get_bool(root, "matchesCommitted").unwrap_or(true)
  let dirty = j_get_bool(root, "dirty").unwrap_or(false)
  let revoked_grew = j_get_bool(root, "revokedGrew").unwrap_or(false)
  let candidates_changed = j_get_bool(root, "candidatesChanged").unwrap_or(
    false,
  )
  let ooo_changed = j_get_bool(root, "oooChanged").unwrap_or(false)
  let action = if has_diff {
    if !matches_committed {
      "mark_dirty"
    } else if dirty || revoked_grew || candidates_changed || ooo_changed {
      "clear_dirty_and_persist"
    } else {
      "noop"
    }
  } else if candidates_changed || ooo_changed {
    "persist_meta_only"
  } else {
    "noop"
  }
  let res : Map[String, Json] = Map([])
  res["action"] = Json::string(action)
  Json::object(res).stringify()
}

///|
/// Decide whether an incoming sync write frame should check out-of-order deferral,
/// whether to buffer broadcasts for revocation filtering, and how to route captured broadcasts.
#export_name("planSyncFrameFlagsJson")
pub fn plan_sync_frame_flags_json(input_json : String) -> String {
  let root = match parse_json_obj_opt(input_json) {
    Some(m) => m
    None =>
      return "{\"checkOooDefer\":false,\"bufferForRevocation\":false,\"persistDeferred\":false,\"atomicBroadcast\":false,\"resyncPendingClients\":false}"
  }
  let is_write = j_get_bool(root, "isWriteUpdate").unwrap_or(false)
  let has_raw = j_get_bool(root, "hasRawUpdate").unwrap_or(false)
  let frame_candidates = j_get_int(root, "frameCandidatesLen").unwrap_or(0)
  let frame_deleted = j_get_int(root, "frameDeletedLen").unwrap_or(0)
  let ooo_len = j_get_int(root, "oooLen").unwrap_or(0)
  let revoked_len = j_get_int(root, "revokedLen").unwrap_or(0)
  let pending_cands_len = j_get_int(root, "pendingCandidatesLen").unwrap_or(0)
  let has_unlocked = j_get_bool(root, "hasUnlockedMerged").unwrap_or(false)
  let cands_before = j_get_int(root, "pendingCandidatesBefore").unwrap_or(0)
  let ooo_before = j_get_int(root, "oooBefore").unwrap_or(0)
  let ooo_mutated = j_get_bool(root, "oooMutated").unwrap_or(false)
  let excised_any = j_get_bool(root, "excisedAny").unwrap_or(false)
  let drained_any = j_get_bool(root, "drainedAny").unwrap_or(false)
  let resync_count = j_get_int(root, "resyncClientsCount").unwrap_or(0)

  let check_ooo = has_raw &&
    (frame_candidates > 0 || frame_deleted > 0 || ooo_len > 0)
  let buffer_for_rev = is_write &&
    (revoked_len > 0 || pending_cands_len > 0 || ooo_len > 0 || has_unlocked)
  let persist_deferred = pending_cands_len != cands_before ||
    ooo_len != ooo_before ||
    ooo_mutated
  let atomic_broadcast = excised_any || drained_any
  let resync_pending = resync_count > 0 && (drained_any || ooo_len == 0)

  let res : Map[String, Json] = Map([])
  res["checkOooDefer"] = Json::boolean(check_ooo)
  res["bufferForRevocation"] = Json::boolean(buffer_for_rev)
  res["persistDeferred"] = Json::boolean(persist_deferred)
  res["atomicBroadcast"] = Json::boolean(atomic_broadcast)
  res["resyncPendingClients"] = Json::boolean(resync_pending)
  Json::object(res).stringify()
}
