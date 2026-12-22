///| Durable Memory cursor trail and live Agent Memory cursor projection onto
/// Flow document messages, deduplicated against inline embeds and PageEditCards.

///|
let max_trail_slices_per_message : Int = 6

///|
let timestamp_match_slack_ms : Double = 5000.0

///|
let discussion_head_slack_ms : Double = 60000.0

///|
priv struct TimedFlowMsg {
  id : String
  has_sent_ms : Bool
  sent_ms : Double
  has_edited_ms : Bool
  edited_ms : Double
  is_agent : Bool
  sender_instance_id : String
  can_own_memory : Bool
}

///|
priv struct TrailBucketItem {
  key : String
  page_id : String
  page_title : String
  block_id : String
  mut scope : String
  focus_texts : Array[String]
  live_cursor_indices : Array[Int]
  mut last_seen_at : String
}

///|
fn mct_target_key(page_id : String, block_id : String) -> String {
  let norm_page = vw_lower_ascii(vw_trim(page_id))
  let trimmed = vw_trim(block_id)
  if trimmed.length() > 0 { norm_page + "#" + trimmed } else { norm_page }
}

///|
fn normalize_section_key_set(arr : Array[Json]?) -> Map[String, Bool] {
  let set : Map[String, Bool] = Map([])
  match arr {
    Some(items) =>
      for item in items {
        match item {
          String(raw) => {
            let hash = vw_index_of(raw, "#", 0)
            if hash >= 0 {
              let k = mct_target_key(
                vw_slice(raw, 0, hash),
                vw_slice(raw, hash + 1, raw.length()),
              )
              set[k] = true
            }
          }
          _ => ()
        }
      }
    None => ()
  }
  set
}

///|
fn covers_timestamp(msg : TimedFlowMsg, ts : Double) -> Bool {
  if !msg.has_sent_ms {
    return false
  }
  let end_ms = if msg.has_edited_ms && msg.edited_ms > msg.sent_ms {
    msg.edited_ms
  } else {
    msg.sent_ms
  }
  ts >= msg.sent_ms - timestamp_match_slack_ms && ts <= end_ms + timestamp_match_slack_ms
}

///|
fn has_intervening_human(
  ts : Double,
  candidate_sent_ms : Double,
  timed : Array[TimedFlowMsg],
) -> Bool {
  for other in timed {
    if !other.is_agent &&
      other.has_sent_ms &&
      other.sent_ms > ts + timestamp_match_slack_ms &&
      other.sent_ms < candidate_sent_ms {
      return true
    }
  }
  false
}

///|
fn last_preceding_msg(candidates : Array[TimedFlowMsg], ts : Double) -> TimedFlowMsg? {
  for i = candidates.length() - 1; i >= 0; i = i - 1 {
    let item = candidates[i]
    if item.has_sent_ms && item.sent_ms < ts {
      return Some(item)
    }
  }
  None
}

///|
fn resolve_owner_message_id(
  has_ts : Bool,
  ts : Double,
  timed : Array[TimedFlowMsg],
  last_message_id : String?,
  actor_kind : String,
  actor_id : String,
  has_older_messages : Bool,
  has_window_start : Bool,
  window_start_ms : Double,
) -> String? {
  let last_id = match last_message_id {
    Some(id) => id
    None => return None
  }
  let owner_msgs : Array[TimedFlowMsg] = []
  let mut last_in_owners = false
  for item in timed {
    if item.can_own_memory {
      owner_msgs.push(item)
      if item.id == last_id {
        last_in_owners = true
      }
    }
  }
  if owner_msgs.length() == 0 {
    return if timed.length() == 0 && !has_older_messages { Some(last_id) } else { None }
  }
  let fallback_last_id = if last_in_owners {
    last_id
  } else {
    owner_msgs[owner_msgs.length() - 1].id
  }
  let before_loaded_window = has_older_messages &&
    (!has_ts || (has_window_start && ts < window_start_ms - timestamp_match_slack_ms))

  let trimmed_actor_id = vw_trim(actor_id)
  if actor_kind == "agent" && trimmed_actor_id.length() > 0 {
    let same_inst : Array[TimedFlowMsg] = []
    for item in owner_msgs {
      if item.is_agent && item.sender_instance_id == trimmed_actor_id {
        same_inst.push(item)
      }
    }
    if same_inst.length() > 0 {
      if has_ts {
        for item in same_inst {
          if covers_timestamp(item, ts) {
            return Some(item.id)
          }
        }
        if before_loaded_window {
          return None
        }
        for item in same_inst {
          if item.has_sent_ms && item.sent_ms >= ts - timestamp_match_slack_ms {
            let prior = last_preceding_msg(same_inst, ts)
            if has_intervening_human(ts, item.sent_ms, timed) {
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
      return Some(same_inst[same_inst.length() - 1].id)
    }
    if has_older_messages {
      return None
    }
  }

  if has_ts {
    for item in owner_msgs {
      if item.is_agent && covers_timestamp(item, ts) {
        return Some(item.id)
      }
    }
    for item in owner_msgs {
      if covers_timestamp(item, ts) {
        return Some(item.id)
      }
    }
    if before_loaded_window {
      return None
    }
    let agent_msgs : Array[TimedFlowMsg] = []
    for item in owner_msgs {
      if item.is_agent {
        agent_msgs.push(item)
      }
    }
    for item in agent_msgs {
      if item.has_sent_ms && item.sent_ms >= ts - timestamp_match_slack_ms {
        let prior = last_preceding_msg(agent_msgs, ts)
        if has_intervening_human(ts, item.sent_ms, timed) {
          match prior {
            Some(p) => return Some(p.id)
            None => if has_older_messages { return None }
          }
        }
        return Some(item.id)
      }
    }
    for item in owner_msgs {
      if item.has_sent_ms && item.sent_ms >= ts - timestamp_match_slack_ms {
        let prior = last_preceding_msg(agent_msgs, ts)
        match prior {
          Some(p) if !item.is_agent && item.sent_ms - ts > discussion_head_slack_ms =>
            return Some(p.id)
          _ => return Some(item.id)
        }
      }
    }
  }
  if before_loaded_window {
    return None
  }
  Some(fallback_last_id)
}

///|
fn bucket_item_to_json(item : TrailBucketItem) -> Json {
  let m : Map[String, Json] = Map([])
  m["key"] = Json::string(item.key)
  m["pageId"] = Json::string(item.page_id)
  m["pageTitle"] = Json::string(item.page_title)
  m["blockId"] = Json::string(item.block_id)
  m["activity"] = Json::string("updated")
  m["scope"] = Json::string(item.scope)
  let ft : Array[Json] = []
  for s in item.focus_texts {
    ft.push(Json::string(s))
  }
  m["focusTexts"] = Json::array(ft)
  let ci : Array[Json] = []
  for idx in item.live_cursor_indices {
    ci.push(Json::number(idx.to_double()))
  }
  m["liveCursorIndices"] = Json::array(ci)
  m["lastSeenAt"] = Json::string(item.last_seen_at)
  Json::object(m)
}

///|
fn arr_contains_str(arr : Array[String], s : String) -> Bool {
  for item in arr {
    if item == s {
      return true
    }
  }
  false
}

///|
#export_name("mctProjectJson")
pub fn mct_project_json(input_json : String) -> String {
  let root = match vw_parse_sentinel(input_json) {
    Some(v) =>
      match vw_as_obj(v) {
        Some(o) => o
        None => return "{}"
      }
    None => return "{}"
  }
  let has_older = vw_get_bool(root, "hasOlderMessages").unwrap_or(false)
  let exclude_page_id = vw_get_str(root, "excludePageId")
  let normalized_embedded = normalize_section_key_set(vw_get_arr(root, "embeddedSectionKeys"))
  let normalized_edited = normalize_section_key_set(vw_get_arr(root, "editedSectionKeys"))

  let edited_whole_pages : Map[String, Bool] = Map([])
  match vw_get_arr(root, "editedWholePageIds") {
    Some(arr) =>
      for item in arr {
        match item {
          String(pid) => edited_whole_pages[pid] = true
          _ => ()
        }
      }
    None => ()
  }

  let edited_pages_by_msg : Map[String, Map[String, Bool]] = Map([])
  match vw_get_obj(root, "editedPageIdsByMessage") {
    Some(map_obj) =>
      for msg_id, val in map_obj {
        match val {
          Array(pids) => {
            let s : Map[String, Bool] = Map([])
            for p in pids {
              match p {
                String(pid) => s[pid] = true
                _ => ()
              }
            }
            edited_pages_by_msg[msg_id] = s
          }
          _ => ()
        }
      }
    None => ()
  }

  let known_page_titles : Map[String, String] = Map([])
  match vw_get_obj(root, "pageTitleLookup") {
    Some(obj) =>
      for pid, val in obj {
        match val {
          String(t) => known_page_titles[pid] = t
          _ => ()
        }
      }
    None => ()
  }

  let timed : Array[TimedFlowMsg] = []
  let active_msg_ids : Array[String] = []
  let mut has_window_start = false
  let mut window_start_ms = 0.0
  match vw_get_arr(root, "messages") {
    Some(arr) =>
      for item in arr {
        match vw_as_obj(item) {
          Some(m) => {
            if vw_get_bool(m, "recalled").unwrap_or(false) {
              continue
            }
            let id = vw_get_str(m, "id").unwrap_or("")
            let (has_sent, sent_ms) = match vw_get_num(m, "sentAtMs") {
              Some(n) => (true, n)
              None => (false, 0.0)
            }
            let (has_edited, edited_ms) = match vw_get_num(m, "editedAtMs") {
              Some(n) => (true, n)
              None => (false, 0.0)
            }
            if has_sent && (!has_window_start || sent_ms < window_start_ms) {
              has_window_start = true
              window_start_ms = sent_ms
            }
            active_msg_ids.push(id)
            timed.push({
              id,
              has_sent_ms: has_sent,
              sent_ms,
              has_edited_ms: has_edited,
              edited_ms,
              is_agent: vw_get_bool(m, "isAgent").unwrap_or(false),
              sender_instance_id: vw_get_str(m, "senderInstanceId").unwrap_or(""),
              can_own_memory: vw_get_bool(m, "canOwnMemory").unwrap_or(true),
            })
          }
          None => ()
        }
      }
    None => ()
  }
  let last_message_id : String? = if active_msg_ids.length() > 0 {
    Some(active_msg_ids[active_msg_ids.length() - 1])
  } else {
    None
  }

  let trail_entries = vw_get_arr(root, "trailEntries").unwrap_or([])
  for item in trail_entries {
    match vw_as_obj(item) {
      Some(m) => {
        let pid = vw_get_str(m, "pageId").unwrap_or("")
        let title = vw_get_str(m, "pageTitle").unwrap_or("")
        if pid.length() > 0 && title.length() > 0 {
          known_page_titles[pid] = title
        }
      }
      None => ()
    }
  }

  let trail_covered : Map[String, Bool] = Map([])
  let trail_covered_order : Array[String] = []
  let add_covered = fn(pid : String) {
    if !trail_covered.contains(pid) {
      trail_covered[pid] = true
      trail_covered_order.push(pid)
    }
  }

  let updated_keys : Map[String, Bool] = Map([])
  let updated_keys_order : Array[String] = []
  let focus_by_target : Map[String, Array[String]] = Map([])
  let focus_target_order : Array[String] = []
  let slices_by_msg : Map[String, Array[TrailBucketItem]] = Map([])
  let slices_index_by_msg : Map[String, Map[String, Int]] = Map([])
  let msg_bucket_order : Array[String] = []

  for item in trail_entries {
    let m = match vw_as_obj(item) {
      Some(o) => o
      None => continue
    }
    let page_id = vw_get_str(m, "pageId").unwrap_or("")
    if page_id.length() == 0 || exclude_page_id == Some(page_id) {
      continue
    }
    if vw_get_str(m, "verb").unwrap_or("") != "editing" {
      continue
    }
    let trimmed_block = vw_trim(vw_get_str(m, "blockId").unwrap_or(""))
    let key = mct_target_key(page_id, trimmed_block)
    let focus_text = vw_get_str(m, "focusText").unwrap_or("")

    if trimmed_block.length() > 0 {
      if !updated_keys.contains(key) {
        updated_keys[key] = true
        updated_keys_order.push(key)
      }
      if focus_text.length() > 0 {
        match focus_by_target.get(key) {
          Some(list) =>
            if !arr_contains_str(list, focus_text) && list.length() < 4 {
              list.push(focus_text)
            }
          None => {
            focus_by_target[key] = [focus_text]
            focus_target_order.push(key)
          }
        }
      }
    }

    let (has_ts, ts) = match vw_get_num(m, "createdAtMs") {
      Some(n) => (true, n)
      None => (false, 0.0)
    }
    let owner_id = match
      resolve_owner_message_id(
        has_ts,
        ts,
        timed,
        last_message_id,
        vw_get_str(m, "actorKind").unwrap_or(""),
        vw_get_str(m, "actorId").unwrap_or(""),
        has_older,
        has_window_start,
        window_start_ms,
      ) {
      Some(oid) => oid
      None => continue
    }

    if trimmed_block.length() > 0 && normalized_embedded.contains(key) {
      add_covered(page_id)
      continue
    }
    let edited_in_owner = match edited_pages_by_msg.get(owner_id) {
      Some(pset) => pset.contains(page_id)
      None => false
    }
    if normalized_edited.contains(key) ||
      edited_in_owner ||
      (trimmed_block.length() == 0 && edited_whole_pages.contains(page_id)) {
      add_covered(page_id)
      continue
    }

    add_covered(page_id)
    let (bucket_list, bucket_idx) = match (slices_by_msg.get(owner_id), slices_index_by_msg.get(owner_id)) {
      (Some(bl), Some(bi)) => (bl, bi)
      _ => {
        let bl : Array[TrailBucketItem] = []
        let bi : Map[String, Int] = Map([])
        slices_by_msg[owner_id] = bl
        slices_index_by_msg[owner_id] = bi
        msg_bucket_order.push(owner_id)
        (bl, bi)
      }
    }
    let scope = vw_get_str(m, "scope").unwrap_or("section")
    let created_at = vw_get_str(m, "createdAt").unwrap_or("")
    match bucket_idx.get(key) {
      None => {
        if bucket_list.length() >= max_trail_slices_per_message {
          continue
        }
        let fts : Array[String] = if focus_text.length() > 0 { [focus_text] } else { [] }
        bucket_idx[key] = bucket_list.length()
        bucket_list.push({
          key,
          page_id,
          page_title: vw_get_str(m, "pageTitle").unwrap_or(""),
          block_id: trimmed_block,
          scope,
          focus_texts: fts,
          live_cursor_indices: [],
          last_seen_at: created_at,
        })
      }
      Some(pos) => {
        let existing = bucket_list[pos]
        existing.scope = scope
        if focus_text.length() > 0 &&
          !arr_contains_str(existing.focus_texts, focus_text) &&
          existing.focus_texts.length() < 4 {
          existing.focus_texts.push(focus_text)
        }
        if vw_cmp_cu(created_at, existing.last_seen_at) > 0 {
          existing.last_seen_at = created_at
        }
      }
    }
  }

  let last_slice_by_target : Map[String, TrailBucketItem] = Map([])
  for mid in active_msg_ids {
    match slices_by_msg.get(mid) {
      Some(items) =>
        for item in items {
          last_slice_by_target[item.key] = item
        }
      None => ()
    }
  }

  let active_live_list : Array[TrailBucketItem] = []
  let active_live_idx : Map[String, Int] = Map([])
  let cursors_by_target : Map[String, Array[Int]] = Map([])
  let cursors_target_order : Array[String] = []

  let live_cursors = vw_get_arr(root, "liveMemoryCursors").unwrap_or([])
  for i = 0; i < live_cursors.length(); i = i + 1 {
    let m = match vw_as_obj(live_cursors[i]) {
      Some(o) => o
      None => continue
    }
    let page_id = vw_get_str(m, "pageId").unwrap_or("")
    if page_id.length() == 0 || exclude_page_id == Some(page_id) {
      continue
    }
    let verb = vw_get_str(m, "verb").unwrap_or("")
    if verb != "editing" && verb != "writing" {
      continue
    }
    let block_id = vw_get_str(m, "blockId").unwrap_or("")
    let trimmed_block = vw_trim(block_id)
    let key = mct_target_key(page_id, block_id)
    let norm_page = vw_lower_ascii(vw_trim(page_id))

    let placed = match last_slice_by_target.get(key) {
      Some(p) => Some(p)
      None => last_slice_by_target.get(norm_page)
    }
    match placed {
      Some(p) => {
        p.live_cursor_indices.push(i)
        continue
      }
      None => ()
    }
    if trimmed_block.length() > 0 && normalized_embedded.contains(key) {
      match cursors_by_target.get(key) {
        Some(list) => list.push(i)
        None => {
          cursors_by_target[key] = [i]
          cursors_target_order.push(key)
        }
      }
      continue
    }
    if normalized_edited.contains(key) ||
      (trimmed_block.length() == 0 && edited_whole_pages.contains(page_id)) {
      continue
    }
    match active_live_idx.get(key) {
      Some(pos) => active_live_list[pos].live_cursor_indices.push(i)
      None => {
        let obj_text = vw_get_str(m, "object").unwrap_or("")
        let fts : Array[String] = if obj_text.length() > 0 { [obj_text] } else { [] }
        active_live_idx[key] = active_live_list.length()
        active_live_list.push({
          key,
          page_id,
          page_title: known_page_titles.get(page_id).unwrap_or(""),
          block_id,
          scope: if block_id.length() > 0 { "section" } else { "full" },
          focus_texts: fts,
          live_cursor_indices: [i],
          last_seen_at: vw_get_str(m, "sinceIso").unwrap_or(""),
        })
      }
    }
  }

  let slices_out : Map[String, Json] = Map([])
  for mid in msg_bucket_order {
    match slices_by_msg.get(mid) {
      Some(items) if items.length() > 0 => {
        let arr : Array[Json] = []
        for it in items {
          arr.push(bucket_item_to_json(it))
        }
        slices_out[mid] = Json::array(arr)
      }
      _ => ()
    }
  }
  let live_out : Array[Json] = []
  for it in active_live_list {
    live_out.push(bucket_item_to_json(it))
  }
  let covered_out : Array[Json] = []
  for pid in trail_covered_order {
    covered_out.push(Json::string(pid))
  }
  let updated_out : Array[Json] = []
  for k in updated_keys_order {
    updated_out.push(Json::string(k))
  }
  let focus_out : Map[String, Json] = Map([])
  for k in focus_target_order {
    match focus_by_target.get(k) {
      Some(list) => {
        let arr : Array[Json] = []
        for s in list {
          arr.push(Json::string(s))
        }
        focus_out[k] = Json::array(arr)
      }
      None => ()
    }
  }
  let cursors_out : Map[String, Json] = Map([])
  for k in cursors_target_order {
    match cursors_by_target.get(k) {
      Some(list) => {
        let arr : Array[Json] = []
        for idx in list {
          arr.push(Json::number(idx.to_double()))
        }
        cursors_out[k] = Json::array(arr)
      }
      None => ()
    }
  }

  let res : Map[String, Json] = Map([])
  res["slicesByMessageId"] = Json::object(slices_out)
  res["activeLiveItems"] = Json::array(live_out)
  res["trailCoveredPageIds"] = Json::array(covered_out)
  res["updatedTargetKeys"] = Json::array(updated_out)
  res["focusTextsByTargetKey"] = Json::object(focus_out)
  res["activeCursorIndicesByTargetKey"] = Json::object(cursors_out)
  Json::object(res).stringify()
}
