///|
/// Effect-as-Data planners for `runtime-transport/agent-channel-history.ts`:
/// - History limit, sequence, channel binding, query & page-window validation
/// - Join & replay cursor planning and observability/truncation calculation
/// - Edit catch-up watermark initialization, entry gating, editor normalization,
///   intermediate update collection, and wake-candidate planning
/// - `channel_joined` truncation/count patching

///|
const ACH_MAX_HISTORY_MESSAGES : Int = 100

///|
const ACH_MAX_READ_MESSAGES : Int = 50

///|
const ACH_DEFAULT_CATCHUP_LIMIT : Int = 50

///|
const ACH_EDIT_CLOCK_SKEW_MS : Double = 10000.0

///|
const ACH_MAX_HISTORY_WINDOW_BYTES : Int = 1048576

///|
#export_name("agentHistoryValidateLimit")
pub fn agent_history_validate_limit(value : Double, allow_zero : Bool) -> String {
  let min_val = if allow_zero { 0 } else { 1 }
  if !is_safe_integer_double(value) || value < min_val.to_double() ||
    value > ACH_MAX_HISTORY_MESSAGES.to_double() {
    "Channel history limit must be between " +
    min_val.to_string() +
    " and " +
    ACH_MAX_HISTORY_MESSAGES.to_string()
  } else {
    ""
  }
}

///|
#export_name("agentHistoryValidateSequence")
pub fn agent_history_validate_sequence(
  is_number : Bool,
  value : Double,
  field : String,
) -> String {
  if !is_number || !is_safe_integer_double(value) || value < 0.0 {
    field + " is invalid"
  } else {
    ""
  }
}

///|
#export_name("agentHistoryValidateBinding")
pub fn agent_history_validate_binding(
  channel_id : String,
  principal_channel_id : String,
  run_channel_id : String,
) -> String {
  if channel_id != principal_channel_id || channel_id != run_channel_id {
    "Channel history is outside the run binding"
  } else {
    ""
  }
}

///|
#export_name("agentHistoryBuildQueryJson")
pub fn agent_history_build_query_json(
  message_json : String,
  before_pos_valid : Bool,
  after_pos_valid : Bool,
  before_ms_valid : Bool,
) -> String {
  let out : Map[String, Json] = Map([])
  let err = fn(msg : String) -> String {
    out["ok"] = j_bool(false)
    out["error"] = j_str(msg)
    to_json_str(j_obj(out))
  }
  let msg = match parse_json_obj(message_json) {
    Some(o) => o
    None => return err("Invalid channel history request")
  }
  let limit_val = match msg.get("limit") {
    Some(Json::Number(n, ..)) => n
    Some(_) => -1.0
    None => 50.0
  }
  let lim_err = agent_history_validate_limit(limit_val, false)
  if lim_err.length() > 0 {
    return err(lim_err)
  }
  let order = match msg.get("order") {
    Some(Json::String(s)) => s
    Some(_) => "invalid"
    None => "sequence"
  }
  if order != "sequence" && order != "position" {
    return err("order must be sequence or position")
  }
  let has_before = msg.contains("before")
  let has_before_seq = msg.contains("beforeSequence")
  let has_after_seq = msg.contains("afterSequence")
  let has_before_pos = msg.contains("beforePosition")
  let has_after_pos = msg.contains("afterPosition")
  let has_before_mid = msg.contains("beforeMessageId")
  let has_after_mid = msg.contains("afterMessageId")
  let mut selected = 0
  if has_before { selected = selected + 1 }
  if has_before_seq { selected = selected + 1 }
  if has_after_seq { selected = selected + 1 }
  if has_before_pos { selected = selected + 1 }
  if has_after_pos { selected = selected + 1 }
  if selected > 1 {
    return err("Channel history accepts only one cursor bound")
  }
  let query : Map[String, Json] = Map([])
  query["limit"] = j_num(limit_val)
  if order == "position" {
    if has_before || has_before_seq || has_after_seq {
      return err("Position order requires position cursors")
    }
    if (has_before_mid && !has_before_pos) || (has_after_mid && !has_after_pos) {
      return err("Position tie-breaker requires matching position cursor")
    }
    query["order"] = j_str("position")
    if has_before_pos {
      if !before_pos_valid {
        return err("beforePosition is invalid")
      }
      query["beforePosition"] = j_str(json_str_opt(msg, "beforePosition").unwrap_or(""))
      if has_before_mid {
        match json_nonempty_str(msg, "beforeMessageId") {
          Some(mid) => query["beforeMessageId"] = j_str(mid)
          None => return err("beforeMessageId is invalid")
        }
      }
    } else if has_after_pos {
      if !after_pos_valid {
        return err("afterPosition is invalid")
      }
      query["afterPosition"] = j_str(json_str_opt(msg, "afterPosition").unwrap_or(""))
      if has_after_mid {
        match json_nonempty_str(msg, "afterMessageId") {
          Some(mid) => query["afterMessageId"] = j_str(mid)
          None => return err("afterMessageId is invalid")
        }
      }
    }
    out["ok"] = j_bool(true)
    out["query"] = j_obj(query)
    return to_json_str(j_obj(out))
  }
  if has_before_pos || has_after_pos || has_before_mid || has_after_mid {
    return err("Position cursors require order=position")
  }
  if has_after_seq {
    let (is_n, v) = match json_num_opt(msg, "afterSequence") {
      Some(n) => (true, n)
      None => (false, 0.0)
    }
    let e = agent_history_validate_sequence(is_n, v, "afterSequence")
    if e.length() > 0 { return err(e) }
    query["afterSequence"] = j_num(v)
  } else if has_before_seq {
    let (is_n, v) = match json_num_opt(msg, "beforeSequence") {
      Some(n) => (true, n)
      None => (false, 0.0)
    }
    let e = agent_history_validate_sequence(is_n, v, "beforeSequence")
    if e.length() > 0 { return err(e) }
    query["beforeSequence"] = j_num(v)
  } else if has_before {
    if !before_ms_valid {
      return err("before is invalid")
    }
    query["before"] = j_str(json_str_opt(msg, "before").unwrap_or(""))
  }
  out["ok"] = j_bool(true)
  out["query"] = j_obj(query)
  to_json_str(j_obj(out))
}

///|
#export_name("agentHistoryPlanJoinJson")
pub fn agent_history_plan_join_json(
  requested_limit : Int,
  has_client_after : Bool,
  client_after : Double,
  has_socket_cursor : Bool,
  socket_cursor : Double,
  tail : Double,
  acked_floor : Double,
) -> String {
  let out : Map[String, Json] = Map([])
  let sock = if has_socket_cursor { socket_cursor } else { 0.0 }
  if has_client_after && requested_limit > 0 {
    let stored = double_max(sock, acked_floor)
    let eff = double_max(client_after, stored)
    out["action"] = j_str("join_after_replay")
    out["mode"] = j_str("afterSequence")
    out["limit"] = j_int(requested_limit)
    out["requestedAfter"] = j_num(client_after)
    out["effectiveAfter"] = j_num(eff)
    out["setCursorBefore"] = j_bool(false)
    return to_json_str(j_obj(out))
  }
  if requested_limit == 0 {
    if !has_client_after && !has_socket_cursor && acked_floor == 0.0 {
      out["action"] = j_str("return_joined_only")
      return to_json_str(j_obj(out))
    }
    let stored = double_max(sock, acked_floor)
    let clamped_client = double_min(if has_client_after { client_after } else { 0.0 }, tail)
    let eff = double_max(clamped_client, stored)
    out["action"] = j_str("join_after_replay")
    out["mode"] = j_str("join_catchup")
    out["limit"] = j_int(ACH_DEFAULT_CATCHUP_LIMIT)
    out["requestedAfter"] = j_num(if has_client_after { client_after } else { stored })
    out["effectiveAfter"] = j_num(eff)
    out["setCursorBefore"] = j_bool(true)
    out["cursorBefore"] = j_num(eff)
    return to_json_str(j_obj(out))
  }
  if acked_floor > 0.0 {
    out["action"] = j_str("acked_catchup")
    out["mode"] = j_str("join_catchup")
    out["limit"] = j_int(requested_limit)
    out["requestedAfter"] = j_num(acked_floor)
    out["effectiveAfter"] = j_num(acked_floor)
    out["cursorAfter"] = j_num(acked_floor)
    return to_json_str(j_obj(out))
  }
  out["action"] = j_str("join_birth")
  out["mode"] = j_str("join_birth")
  out["limit"] = j_int(requested_limit)
  out["requestedAfter"] = j_num(0.0)
  out["effectiveAfter"] = j_num(0.0)
  out["cursorAfter"] = j_num(tail)
  to_json_str(j_obj(out))
}

///|
#export_name("agentHistoryPlanReplayJson")
pub fn agent_history_plan_replay_json(
  requested_limit : Int,
  has_client_after : Bool,
  client_after : Double,
  has_socket_cursor : Bool,
  socket_cursor : Double,
  acked_floor : Double,
) -> String {
  let out : Map[String, Json] = Map([])
  if !has_client_after && !has_socket_cursor && acked_floor == 0.0 {
    out["empty"] = j_bool(true)
    return to_json_str(j_obj(out))
  }
  let c = if has_client_after { client_after } else { 0.0 }
  let s = if has_socket_cursor { socket_cursor } else { 0.0 }
  let eff = double_max(c, double_max(s, acked_floor))
  let req_after = if has_client_after {
    client_after
  } else if has_socket_cursor {
    socket_cursor
  } else {
    acked_floor
  }
  out["empty"] = j_bool(false)
  out["limit"] = j_int(if requested_limit == 0 { ACH_DEFAULT_CATCHUP_LIMIT } else { requested_limit })
  out["requestedAfter"] = j_num(req_after)
  out["effectiveAfter"] = j_num(eff)
  to_json_str(j_obj(out))
}

///|
#export_name("agentHistoryValidatePageJson")
pub fn agent_history_validate_page_json(
  channel_id : String,
  limit : Int,
  order : String,
  messages_meta_json : String,
  position_order_valid : Bool,
  byte_length : Int,
) -> String {
  let arr = parse_json_arr(messages_meta_json).unwrap_or([])
  if arr.length() > limit {
    return "Channel history limit exceeded"
  }
  let mut prior = -1.0
  for item in arr {
    match item {
      Json::Object(m) => {
        if json_str_opt(m, "channelId").unwrap_or("") != channel_id {
          return "Channel history message is outside the channel"
        }
        let (is_n, seq) = match json_num_opt(m, "sequence") {
          Some(n) => (true, n)
          None => (false, 0.0)
        }
        let seq_err = agent_history_validate_sequence(is_n, seq, "message.sequence")
        if seq_err.length() > 0 {
          return seq_err
        }
        if order != "position" {
          if seq <= prior {
            return "Channel history message ordering is invalid"
          }
          prior = seq
        }
      }
      _ => return "Channel history message is outside the channel"
    }
  }
  if order == "position" && !position_order_valid {
    return "Channel history message ordering is invalid"
  }
  if byte_length > ACH_MAX_HISTORY_WINDOW_BYTES {
    return "Channel history window exceeds its byte bound"
  }
  ""
}

///|
#export_name("agentHistoryPatchJoinedFrameJson")
pub fn agent_history_patch_joined_frame_json(
  joined_json : String,
  edit_frame_count : Int,
  truncated : Bool,
  has_next_cursor : Bool,
  next_cursor_json : String,
) -> String {
  let obj = match parse_json_obj(joined_json) {
    Some(o) => o
    None => return joined_json
  }
  if json_str_opt(obj, "type").unwrap_or("") != "channel_joined" {
    return joined_json
  }
  let out = copy_json_obj(obj)
  if truncated {
    out.remove("serverTime")
    if edit_frame_count > 0 {
      out["pendingEditCatchupCount"] = j_int(edit_frame_count)
    }
    if has_next_cursor {
      match parse_json_opt(next_cursor_json) {
        Some(c) if c != Json::null() => out["editCatchupCursor"] = c
        _ => ()
      }
    }
  } else if edit_frame_count > 0 {
    out["pendingEditCatchupCount"] = j_int(edit_frame_count)
  }
  to_json_str(j_obj(out))
}

///|
#export_name("agentHistoryPlanReplayMetricsJson")
pub fn agent_history_plan_replay_metrics_json(
  query_mode : String,
  query_limit : Int,
  frame_count : Int,
  page_sequences_json : String,
  has_frame_seq : Bool,
  max_frame_seq : Double,
  tail : Double,
  metric_mode : String,
  requested_after : Double,
  effective_after : Double,
) -> String {
  let seqs = parse_json_arr(page_sequences_json).unwrap_or([])
  let mut valid_count = 0
  let mut max_page_seq = 0.0
  for item in seqs {
    match item {
      Json::Number(n, ..) if is_safe_integer_double(n) => {
        if valid_count == 0 || n > max_page_seq {
          max_page_seq = n
        }
        valid_count = valid_count + 1
      }
      _ => ()
    }
  }
  let read_limit = int_min(query_limit, ACH_MAX_READ_MESSAGES)
  let seen_through = if query_mode == "after" && valid_count >= read_limit && valid_count > 0 {
    max_page_seq
  } else {
    tail
  }
  let replayed_seq = if has_frame_seq { max_frame_seq } else { effective_after }
  let truncated = frame_count >= query_limit && tail > replayed_seq
  let obs : Map[String, Json] = Map([])
  obs["mode"] = j_str(metric_mode)
  obs["limit"] = j_int(query_limit)
  obs["entryCount"] = j_int(frame_count)
  obs["afterSequence"] = j_num(requested_after)
  obs["cursorSequence"] = j_num(effective_after)
  obs["effectiveAfterSequence"] = j_num(effective_after)
  obs["replayedSequence"] = j_num(replayed_seq)
  obs["tailSequence"] = j_num(tail)
  obs["truncated"] = j_bool(truncated)
  let out : Map[String, Json] = Map([])
  out["seenThrough"] = j_num(seen_through)
  out["observability"] = j_obj(obs)
  to_json_str(j_obj(out))
}

///|
#export_name("agentHistoryPlanEditCatchupInitJson")
pub fn agent_history_plan_edit_catchup_init_json(
  effective_after : Double,
  has_head_rev : Bool,
  head_rev : Double,
  has_initial_cursor : Bool,
  initial_cursor_ms : Double,
  has_client_after_rev : Bool,
  client_after_rev : Double,
  has_client_edited_after : Bool,
  client_edited_after_ms : Double,
  has_fallback_since : Bool,
  fallback_since_ms : Double,
  has_snapshot_from_seq : Bool,
  snapshot_from_seq : Double,
  has_edited_versions : Bool,
) -> String {
  let out : Map[String, Json] = Map([])
  if effective_after <= 0.0 {
    out["skip"] = j_bool(true)
    return to_json_str(j_obj(out))
  }
  let valid_rev = has_client_after_rev && is_safe_integer_double(client_after_rev) && client_after_rev >= 0.0
  if !has_initial_cursor && valid_rev && has_head_rev && head_rev <= client_after_rev {
    out["skip"] = j_bool(true)
    return to_json_str(j_obj(out))
  }
  let (has_since, exact_since_ms) = if has_client_edited_after {
    (true, client_edited_after_ms)
  } else if has_fallback_since {
    (true, fallback_since_ms)
  } else if has_initial_cursor {
    (true, initial_cursor_ms)
  } else {
    (false, 0.0)
  }
  if !has_since {
    out["skip"] = j_bool(true)
    return to_json_str(j_obj(out))
  }
  let valid_snap = has_client_edited_after &&
    has_snapshot_from_seq &&
    is_safe_integer_double(snapshot_from_seq) &&
    snapshot_from_seq >= 0.0
  let query_since_ms = if has_client_edited_after {
    double_max(0.0, exact_since_ms - ACH_EDIT_CLOCK_SKEW_MS)
  } else {
    exact_since_ms
  }
  out["skip"] = j_bool(false)
  out["hasExplicitSnapshot"] = j_bool(has_client_edited_after)
  out["exactSinceMs"] = j_num(exact_since_ms)
  out["querySinceMs"] = j_num(query_since_ms)
  out["hasSnapshotFromSeq"] = j_bool(valid_snap)
  if valid_snap {
    out["snapshotFromSeq"] = j_num(snapshot_from_seq)
  }
  out["useEditedVersions"] = j_bool(has_client_edited_after && has_edited_versions)
  to_json_str(j_obj(out))
}

///|
fn matches_catchup_sender_obj(
  editor : Map[String, Json],
  sender : Map[String, Json]?,
) -> Bool {
  let s = match sender {
    Some(o) => o
    None => return false
  }
  let kind = json_str_opt(editor, "kind").unwrap_or("")
  if json_str_opt(s, "kind").unwrap_or("") != kind {
    return false
  }
  if kind == "user" {
    let uid = json_str_opt(editor, "userId").unwrap_or("")
    if uid.length() == 0 { return false }
    json_str_opt(s, "userId").unwrap_or("") == uid ||
    json_str_opt(s, "identityId").unwrap_or("") == "user:" + uid
  } else if kind == "agent" {
    let e_inst = json_str_opt(editor, "instanceId").unwrap_or("")
    let s_inst = json_str_opt(s, "instanceId").unwrap_or("")
    if e_inst.length() > 0 && s_inst.length() > 0 {
      return s_inst == e_inst
    }
    let eid = json_str_opt(editor, "identityId").unwrap_or("")
    if eid.length() == 0 { return false }
    let sid = json_str_opt(s, "identityId").unwrap_or("")
    sid == eid || sid == "agent:" + eid
  } else {
    false
  }
}

///|
fn normalize_edited_by_obj(
  raw : Map[String, Json],
  msg_edited_by : Map[String, Json]?,
  msg_from : Map[String, Json]?,
) -> Map[String, Json] {
  let existing = json_nonempty_str(raw, "label")
  let is_raw_fallback = match existing {
    Some(lbl) =>
      lbl == json_str_opt(raw, "userId").unwrap_or("") ||
      lbl == json_str_opt(raw, "identityId").unwrap_or("")
    None => false
  }
  if existing is Some(_) && !is_raw_fallback {
    return raw
  }
  let matched = if matches_catchup_sender_obj(raw, msg_edited_by) {
    msg_edited_by
  } else if matches_catchup_sender_obj(raw, msg_from) {
    msg_from
  } else {
    None
  }
  let matched_lbl = match matched {
    Some(m) => json_nonempty_str(m, "label")
    None => None
  }
  let candidates : Array[String?] = [
    json_nonempty_str(raw, "name"),
    json_nonempty_str(raw, "instanceLabel"),
    json_nonempty_str(raw, "agentName"),
    matched_lbl,
    existing,
    json_nonempty_str(raw, "email"),
    json_nonempty_str(raw, "instanceId"),
    json_nonempty_str(raw, "identityId"),
    json_nonempty_str(raw, "userId"),
  ]
  let mut label = json_str_opt(raw, "kind").unwrap_or("")
  for cand in candidates {
    match cand {
      Some(s) => {
        label = s
        break
      }
      None => ()
    }
  }
  let out = copy_json_obj(raw)
  out["label"] = j_str(label)
  out
}

///|
#export_name("agentHistoryNormalizeEditedByJson")
pub fn agent_history_normalize_edited_by_json(
  raw_json : String,
  msg_edited_by_json : String,
  msg_from_json : String,
) -> String {
  let raw = match parse_json_obj(raw_json) {
    Some(o) => o
    None => return "null"
  }
  let normalized = normalize_edited_by_obj(
    raw,
    parse_json_obj(msg_edited_by_json),
    parse_json_obj(msg_from_json),
  )
  to_json_str(j_obj(normalized))
}

///|
#export_name("agentHistoryIsExcludedEditorJson")
pub fn agent_history_is_excluded_editor_json(
  editor_json : String,
  session_instance_id : String,
  session_agent_id : String,
  session_owner_user_id : String,
  session_agent_name : String,
) -> Bool {
  let ed = match parse_json_obj(editor_json) {
    Some(o) => o
    None => return false
  }
  let kind = json_str_opt(ed, "kind").unwrap_or("")
  if kind == "app" || kind == "system" {
    return true
  }
  if kind != "agent" {
    return false
  }
  match json_nonempty_str(ed, "instanceId") {
    Some(iid) => return iid == session_instance_id
    None => ()
  }
  let eid = json_str_opt(ed, "identityId").unwrap_or("")
  eid == session_agent_id ||
  eid == "agent:" + session_agent_id ||
  (json_str_opt(ed, "userId").unwrap_or("") == session_owner_user_id &&
    json_str_opt(ed, "agentName").unwrap_or("") == session_agent_name)
}

///|
#export_name("agentHistoryPlanEditEntryGateJson")
pub fn agent_history_plan_edit_entry_gate_json(
  has_seq : Bool,
  seq : Double,
  effective_after : Double,
  current_ver : Double,
  has_recorded_ver : Bool,
  recorded_ver : Double,
  has_snapshot_from_seq : Bool,
  snapshot_from_seq : Double,
  has_explicit_snapshot : Bool,
  edited_at_valid : Bool,
  edited_at_ms : Double,
  exact_since_ms : Double,
  query_since_ms : Double,
  is_own_relay : Bool,
  latest_editor_allowed : Bool,
  has_notifying_edits : Bool,
) -> String {
  let out : Map[String, Json] = Map([])
  if has_seq && seq > effective_after {
    out["skip"] = j_bool(true)
    return to_json_str(j_obj(out))
  }
  let mut has_seen = false
  let mut seen_ver = 0.0
  if has_snapshot_from_seq && has_seq && seq >= snapshot_from_seq {
    seen_ver = if has_recorded_ver { recorded_ver } else { 1.0 }
    has_seen = true
    if current_ver <= seen_ver {
      out["skip"] = j_bool(true)
      return to_json_str(j_obj(out))
    }
  } else if has_recorded_ver {
    if current_ver <= recorded_ver {
      out["skip"] = j_bool(true)
      return to_json_str(j_obj(out))
    }
    has_seen = true
    seen_ver = recorded_ver
  } else {
    let use_strict = !has_explicit_snapshot || has_snapshot_from_seq
    let cutoff = if use_strict { exact_since_ms } else { query_since_ms }
    let too_old = !edited_at_valid ||
      (if use_strict { edited_at_ms <= cutoff } else { edited_at_ms < cutoff })
    if too_old {
      out["skip"] = j_bool(true)
      return to_json_str(j_obj(out))
    }
  }
  if is_own_relay || (!latest_editor_allowed && !has_notifying_edits) {
    out["skip"] = j_bool(true)
    return to_json_str(j_obj(out))
  }
  out["skip"] = j_bool(false)
  out["hasSeenVersion"] = j_bool(has_seen)
  if has_seen {
    out["seenVersion"] = j_num(seen_ver)
  }
  out["useStrictOccurredCutoff"] = j_bool(!has_seen && (!has_explicit_snapshot || has_snapshot_from_seq))
  to_json_str(j_obj(out))
}

///|
#export_name("agentHistoryIsUnseenCandidate")
pub fn agent_history_is_unseen_candidate(
  candidate_ver : Double,
  has_seen_ver : Bool,
  seen_ver : Double,
  occurred_ms_valid : Bool,
  occurred_ms : Double,
  exact_since_ms : Double,
  use_strict_cutoff : Bool,
) -> Bool {
  if has_seen_ver && candidate_ver <= seen_ver {
    return false
  }
  if use_strict_cutoff && occurred_ms_valid && occurred_ms <= exact_since_ms {
    return false
  }
  true
}
