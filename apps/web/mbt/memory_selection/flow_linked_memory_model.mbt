///| Flow-linked Memory entry ownership attribution and deduplication model.

///|
let flm_timestamp_match_slack_ms : Double = 5000.0

///|
let flm_discussion_head_slack_ms : Double = 60000.0

///|
pub(all) struct MbtTimedFlowMemoryMessage {
  id : String
  hasSentAtMs : Bool
  sentAtMs : Double
  hasEditedAtMs : Bool
  editedAtMs : Double
  isAgent : Bool
  senderInstanceId : String
  canOwnMemory : Bool
}

///|
pub(all) struct MbtEarliestMsResult {
  hasValue : Bool
  value : Double
}

///|
pub(all) struct MbtFlowMemoryEntryInput {
  pageId : String
  blockId : String
  hasQuote : Bool
  hasLinkTimeMs : Bool
  linkTimeMs : Double
  embeddedKey : String
}

///|
pub(all) struct MbtFlowMemoryBucket {
  messageId : String
  entryIndices : FixedArray[Int]
}

///|
pub(all) struct MbtFlowMemoryAssignResult {
  headerIndices : FixedArray[Int]
  buckets : FixedArray[MbtFlowMemoryBucket]
}

///|
fn flm_covers_timestamp(
  item : MbtTimedFlowMemoryMessage,
  timestamp_ms : Double,
) -> Bool {
  if !item.hasSentAtMs {
    return false
  }
  let end_ms = if item.hasEditedAtMs && item.editedAtMs > item.sentAtMs {
    item.editedAtMs
  } else {
    item.sentAtMs
  }
  timestamp_ms >= item.sentAtMs - flm_timestamp_match_slack_ms &&
  timestamp_ms <= end_ms + flm_timestamp_match_slack_ms
}

///|
fn flm_has_intervening_human_turn(
  timestamp_ms : Double,
  candidate_sent_at_ms : Double,
  timed : FixedArray[MbtTimedFlowMemoryMessage],
) -> Bool {
  for i = 0; i < timed.length(); i = i + 1 {
    let other = timed[i]
    if !other.isAgent &&
      other.hasSentAtMs &&
      other.sentAtMs > timestamp_ms + flm_timestamp_match_slack_ms &&
      other.sentAtMs < candidate_sent_at_ms {
      return true
    }
  }
  false
}

///|
fn flm_last_preceding_message(
  candidates : Array[MbtTimedFlowMemoryMessage],
  timestamp_ms : Double,
) -> MbtTimedFlowMemoryMessage? {
  for i = candidates.length() - 1; i >= 0; i = i - 1 {
    let item = candidates[i]
    if item.hasSentAtMs && item.sentAtMs < timestamp_ms {
      return Some(item)
    }
  }
  None
}

///|
#export_name("flmEarliestMessageMs")
pub fn flm_earliest_message_ms(
  timed : FixedArray[MbtTimedFlowMemoryMessage],
) -> MbtEarliestMsResult {
  let mut has_val = false
  let mut earliest = 0.0
  for i = 0; i < timed.length(); i = i + 1 {
    let item = timed[i]
    if item.hasSentAtMs && (!has_val || item.sentAtMs < earliest) {
      has_val = true
      earliest = item.sentAtMs
    }
  }
  { hasValue: has_val, value: earliest }
}

///|
#export_name("flmResolveOwnerMessageId")
pub fn flm_resolve_owner_message_id(
  has_timestamp : Bool,
  timestamp_ms : Double,
  timed : FixedArray[MbtTimedFlowMemoryMessage],
  last_message_id : String?,
  actor_kind : String,
  actor_id : String,
  has_older_messages : Bool,
  has_explicit_window_start : Bool,
  has_window_start_ms : Bool,
  window_start_ms : Double,
) -> String? {
  let last_id = match last_message_id {
    Some(s) if s.length() > 0 => s
    _ => return None
  }
  let owner_messages : Array[MbtTimedFlowMemoryMessage] = []
  let mut last_id_in_owners = false
  for i = 0; i < timed.length(); i = i + 1 {
    let item = timed[i]
    if item.canOwnMemory {
      owner_messages.push(item)
      if item.id == last_id {
        last_id_in_owners = true
      }
    }
  }
  if owner_messages.length() == 0 {
    return if timed.length() == 0 && !has_older_messages {
      Some(last_id)
    } else {
      None
    }
  }
  let fallback_last_id = if last_id_in_owners {
    last_id
  } else {
    owner_messages[owner_messages.length() - 1].id
  }
  let (eff_has_win, eff_win_start) = if has_explicit_window_start {
    (has_window_start_ms, window_start_ms)
  } else {
    let e = flm_earliest_message_ms(timed)
    (e.hasValue, e.value)
  }
  let before_loaded_window = has_older_messages &&
    (
      !has_timestamp ||
      (eff_has_win && timestamp_ms < eff_win_start - flm_timestamp_match_slack_ms)
    )

  let trimmed_actor = trim_ws(actor_id)
  if actor_kind == "agent" && trimmed_actor.length() > 0 {
    let same_instance : Array[MbtTimedFlowMemoryMessage] = []
    for i = 0; i < owner_messages.length(); i = i + 1 {
      let item = owner_messages[i]
      if item.isAgent && item.senderInstanceId == trimmed_actor {
        same_instance.push(item)
      }
    }
    if same_instance.length() > 0 {
      if has_timestamp {
        for i = 0; i < same_instance.length(); i = i + 1 {
          if flm_covers_timestamp(same_instance[i], timestamp_ms) {
            return Some(same_instance[i].id)
          }
        }
        if before_loaded_window {
          return None
        }
        for i = 0; i < same_instance.length(); i = i + 1 {
          let item = same_instance[i]
          if item.hasSentAtMs &&
            item.sentAtMs >= timestamp_ms - flm_timestamp_match_slack_ms {
            let prior = flm_last_preceding_message(same_instance, timestamp_ms)
            if flm_has_intervening_human_turn(timestamp_ms, item.sentAtMs, timed) {
              match prior {
                Some(p) => return Some(p.id)
                None => if has_older_messages { return None }
              }
            }
            return Some(item.id)
          }
        }
      }
      if before_loaded_window {
        return None
      }
      return Some(same_instance[same_instance.length() - 1].id)
    }
    if has_older_messages {
      return None
    }
  }

  if has_timestamp {
    for i = 0; i < owner_messages.length(); i = i + 1 {
      let item = owner_messages[i]
      if item.isAgent && flm_covers_timestamp(item, timestamp_ms) {
        return Some(item.id)
      }
    }
    for i = 0; i < owner_messages.length(); i = i + 1 {
      let item = owner_messages[i]
      if flm_covers_timestamp(item, timestamp_ms) {
        return Some(item.id)
      }
    }
    if before_loaded_window {
      return None
    }
    let agent_messages : Array[MbtTimedFlowMemoryMessage] = []
    for i = 0; i < owner_messages.length(); i = i + 1 {
      if owner_messages[i].isAgent {
        agent_messages.push(owner_messages[i])
      }
    }
    for i = 0; i < agent_messages.length(); i = i + 1 {
      let item = agent_messages[i]
      if item.hasSentAtMs &&
        item.sentAtMs >= timestamp_ms - flm_timestamp_match_slack_ms {
        let prior = flm_last_preceding_message(agent_messages, timestamp_ms)
        if flm_has_intervening_human_turn(timestamp_ms, item.sentAtMs, timed) {
          match prior {
            Some(p) => return Some(p.id)
            None => if has_older_messages { return None }
          }
        }
        return Some(item.id)
      }
    }
    for i = 0; i < owner_messages.length(); i = i + 1 {
      let item = owner_messages[i]
      if item.hasSentAtMs &&
        item.sentAtMs >= timestamp_ms - flm_timestamp_match_slack_ms {
        let prior = flm_last_preceding_message(agent_messages, timestamp_ms)
        match prior {
          Some(p) =>
            if !item.isAgent &&
              item.sentAtMs - timestamp_ms > flm_discussion_head_slack_ms {
              return Some(p.id)
            }
          None => ()
        }
        return Some(item.id)
      }
    }
  }

  if before_loaded_window {
    return None
  }
  Some(fallback_last_id)
}

///|
#export_name("flmAssignEntries")
pub fn flm_assign_entries(
  entries : FixedArray[MbtFlowMemoryEntryInput],
  timed : FixedArray[MbtTimedFlowMemoryMessage],
  edited_page_ids : FixedArray[String],
  referenced_page_ids : FixedArray[String],
  embedded_section_keys : FixedArray[String],
  exclude_page_id : String?,
  has_older_messages : Bool,
) -> MbtFlowMemoryAssignResult {
  let edited_set : Map[String, Bool] = Map([])
  for i = 0; i < edited_page_ids.length(); i = i + 1 {
    edited_set.set(edited_page_ids[i], true)
  }
  let referenced_set : Map[String, Bool] = Map([])
  for i = 0; i < referenced_page_ids.length(); i = i + 1 {
    referenced_set.set(referenced_page_ids[i], true)
  }
  let embedded_set : Map[String, Bool] = Map([])
  for i = 0; i < embedded_section_keys.length(); i = i + 1 {
    embedded_set.set(embedded_section_keys[i], true)
  }

  let earliest = flm_earliest_message_ms(timed)
  let mut has_first_msg_time = false
  let mut first_msg_time = 0.0
  for i = 0; i < timed.length(); i = i + 1 {
    if timed[i].hasSentAtMs {
      has_first_msg_time = true
      first_msg_time = timed[i].sentAtMs
      break
    }
  }
  let last_msg_id : String? = if timed.length() > 0 {
    Some(timed[timed.length() - 1].id)
  } else {
    None
  }

  let header_indices : Array[Int] = []
  let bucket_order : Array[String] = []
  let bucket_map : Map[String, Array[Int]] = Map([])

  for idx = 0; idx < entries.length(); idx = idx + 1 {
    let entry = entries[idx]
    if entry.pageId.length() == 0 {
      continue
    }
    match exclude_page_id {
      Some(ex) if entry.pageId == ex => continue
      _ => ()
    }
    if !entry.hasQuote && edited_set.get(entry.pageId) == Some(true) {
      continue
    }
    let trimmed_block = trim_ws(entry.blockId)
    if !entry.hasQuote {
      if trimmed_block.length() > 0 {
        if embedded_set.get(entry.embeddedKey) == Some(true) {
          continue
        }
      } else if referenced_set.get(entry.pageId) == Some(true) {
        continue
      }
    }
    if last_msg_id is None {
      header_indices.push(idx)
      continue
    }
    if entry.hasQuote &&
      entry.hasLinkTimeMs &&
      has_first_msg_time &&
      entry.linkTimeMs <= first_msg_time + flm_discussion_head_slack_ms {
      header_indices.push(idx)
      continue
    }
    match
      flm_resolve_owner_message_id(
        entry.hasLinkTimeMs,
        entry.linkTimeMs,
        timed,
        last_msg_id,
        "",
        "",
        has_older_messages,
        true,
        earliest.hasValue,
        earliest.value,
      ) {
      Some(target_id) =>
        match bucket_map.get(target_id) {
          Some(arr) => arr.push(idx)
          None => {
            bucket_order.push(target_id)
            bucket_map.set(target_id, [idx])
          }
        }
      None => ()
    }
  }

  let buckets = FixedArray::makei(bucket_order.length(), fn(i) {
    let mid = bucket_order[i]
    let arr = bucket_map.get(mid).unwrap()
    { messageId: mid, entryIndices: FixedArray::from_array(arr) }
  })
  { headerIndices: FixedArray::from_array(header_indices), buckets }
}
