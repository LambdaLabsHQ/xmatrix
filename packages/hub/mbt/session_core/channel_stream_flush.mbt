///|
/// Channel Block Session: Agent stream state-machine planners, flush/tombstone/conflict
/// error classification, external-edit/disconnect planners, and notice payload builders.

///|
pub const BLOCK_STREAM_KEYFRAME_MS : Int = 1000

///|
pub const BLOCK_STREAM_KEYFRAME_REVS : Int = 24

///|
pub const AGENT_STREAM_INACTIVITY_TTL_MS : Int = 90000

///|
/// Whether the next streaming frame must carry the whole body instead of an append.
#export_name("blockStreamKeyframeDue")
pub fn block_stream_keyframe_due(
  since_keyframe_ms : Int,
  revs_since_keyframe : Int,
) -> Bool {
  since_keyframe_ms >= BLOCK_STREAM_KEYFRAME_MS ||
  revs_since_keyframe >= BLOCK_STREAM_KEYFRAME_REVS
}

///|
/// Whether a flush/tombstone error is permanent (non-retryable 4xx excluding 408/429,
/// explicit `retryable === false`, or fail-closed conflict).
#export_name("isPermanentFlushError")
pub fn is_permanent_flush_error(
  is_fail_closed_conflict : Bool,
  has_retryable : Bool,
  retryable : Bool,
  has_status : Bool,
  status : Int,
) -> Bool {
  if is_fail_closed_conflict {
    return true
  }
  if has_retryable {
    return !retryable
  }
  if has_status {
    return status >= 400 && status < 500 && status != 408 && status != 429
  }
  false
}

///|
/// Combine `baseBody` and `streamedText` according to stream `mode` (`"append"` vs others).
/// Caller applies `normalizeBlockBody` on the returned string when needed.
#export_name("combineAgentStreamBody")
pub fn combine_agent_stream_body(
  mode : String,
  base_body : String,
  streamed_text : String,
) -> String {
  if mode == "append" {
    let base_non_empty = js_trim(base_body).length() > 0
    let stream_non_empty = js_trim(streamed_text).length() > 0
    if base_non_empty && stream_non_empty {
      base_body + "\n\n" + streamed_text
    } else if base_non_empty {
      base_body
    } else {
      streamed_text
    }
  } else {
    streamed_text
  }
}

///|
/// Check whether an active Agent stream has exceeded its inactivity TTL.
#export_name("isAgentStreamExpired")
pub fn is_agent_stream_expired(now_ms : Double, last_activity_at : Double) -> Bool {
  now_ms - last_activity_at >= AGENT_STREAM_INACTIVITY_TTL_MS.to_double()
}

///|
/// Map `blockStreamDoOpPlan` string result into a structured guard response.
/// Input JSON: `{ loaded, plan }`
/// Output JSON: `{ decision: "apply"|"duplicate"|"reject", code?, error? }`
#export_name("evaluateAgentStreamGuardJson")
pub fn evaluate_agent_stream_guard_json(input_json : String) -> String {
  let root = match parse_json_obj_opt(input_json) {
    Some(m) => m
    None =>
      return "{\"decision\":\"reject\",\"code\":\"session_inactive\",\"error\":\"Block session is not loaded\"}"
  }
  if !j_get_bool(root, "loaded").unwrap_or(false) {
    return "{\"decision\":\"reject\",\"code\":\"session_inactive\",\"error\":\"Block session is not loaded\"}"
  }
  let plan = j_get_str(root, "plan").unwrap_or("apply")
  if plan == "reject_conflict" {
    return "{\"decision\":\"reject\",\"code\":\"block_stream_conflict\",\"error\":\"Another writer is currently streaming to this block\"}"
  }
  if plan == "reject_not_open" {
    return "{\"decision\":\"reject\",\"code\":\"block_stream_not_open\",\"error\":\"No active stream is open on this block\"}"
  }
  if plan == "ignore_duplicate_seq" {
    return "{\"decision\":\"duplicate\"}"
  }
  "{\"decision\":\"apply\"}"
}

///|
/// Build a `HumanChannelBlockStateMessage` JSON frame for streaming/persisted/abandoned status.
fn build_state_frame_obj(
  channel_id : String,
  block_id : String,
  entity_version : Int,
  live_rev : Int,
  status : String,
  body_opt : String?,
  base_live_rev_opt : Int?,
  append_opt : String?,
  from_opt : Json?,
  placement_opt : Json?,
  since_opt : Int64?,
) -> Map[String, Json] {
  let m : Map[String, Json] = Map([])
  m["type"] = Json::string("channel_block_state")
  m["channelId"] = Json::string(channel_id)
  m["blockId"] = Json::string(block_id)
  m["entityVersion"] = j_int_val(entity_version)
  m["liveRev"] = j_int_val(live_rev)
  m["status"] = Json::string(status)
  match body_opt {
    Some(b) => m["body"] = Json::string(b)
    None => ()
  }
  match (base_live_rev_opt, append_opt) {
    (Some(blr), Some(ap)) => {
      m["baseLiveRev"] = j_int_val(blr)
      m["append"] = Json::string(ap)
    }
    _ => ()
  }
  if status == "streaming" && entity_version == 0 {
    match from_opt {
      Some(Null) | None => ()
      Some(v) => m["from"] = v
    }
    match placement_opt {
      Some(Null) | None => ()
      Some(v) => m["placement"] = v
    }
    match since_opt {
      Some(s) => m["since"] = j_i64_val(s)
      None => ()
    }
  }
  m
}

///|
/// Effect-as-Data planner for `openAgentStream`.
/// Input JSON: `{ channelId, blockId, currentEntityVersion, currentLiveRev, committedBody, hasActive, activeMode, activeStreamedText, activeBaseBody, activeEntityVersion, activeSince, activeFrom, activePlacement, mode, ownerId, authorLabel, initialText, hasBaseBody, baseBody, hasExpectedVersion, expectedEntityVersion, hasMinLiveRev, minLiveRev, hasInitialSeq, initialSeq, hasSince, since, from, placement, nowMs, normalizedNewBaseBody, nextLiveRev, computedBody }`
#export_name("planAgentStreamOpenJson")
pub fn plan_agent_stream_open_json(input_json : String) -> String {
  let root = match parse_json_obj_opt(input_json) {
    Some(m) => m
    None => return "{\"ok\":false,\"code\":\"invalid_input\",\"error\":\"Invalid open input\"}"
  }
  let has_active = j_get_bool(root, "hasActive").unwrap_or(false)
  let mode = j_get_str(root, "mode").unwrap_or("replace")
  let initial_text = j_get_str(root, "initialText").unwrap_or("")
  if has_active {
    let active_mode = j_get_str(root, "activeMode").unwrap_or("")
    let active_text = j_get_str(root, "activeStreamedText").unwrap_or("")
    if active_mode != mode || !starts_with_str(initial_text, active_text) {
      return "{\"ok\":false,\"resetLastSeq\":true,\"code\":\"block_stream_prefix_mismatch\",\"error\":\"Reopen with the full current draft\"}"
    }
  }
  let cur_ver = j_get_int(root, "currentEntityVersion").unwrap_or(0)
  let has_base_body = j_get_bool(root, "hasBaseBody").unwrap_or(false)
  if !has_active && mode != "create" && cur_ver > 0 {
    match j_get_safe_i64(root, "expectedEntityVersion") {
      Some(exp_ver) => {
        let cur_v64 = cur_ver.to_int64()
        if exp_ver >= 1L &&
          (exp_ver > cur_v64 || (exp_ver < cur_v64 && !has_base_body)) {
          let err = "Block version conflict (expected v" +
            exp_ver.to_string() +
            ", current v" +
            cur_ver.to_string() +
            ")"
          let res : Map[String, Json] = Map([])
          res["ok"] = Json::boolean(false)
          res["code"] = Json::string("block_stream_version_conflict")
          res["error"] = Json::string(err)
          return Json::object(res).stringify()
        }
      }
      None => ()
    }
  }
  let cur_live_rev = j_get_int(root, "currentLiveRev").unwrap_or(0)
  let min_live_rev = match j_get_safe_i64(root, "minLiveRev") {
    Some(v) => if v >= 0L { v.to_int() } else { 0 }
    None => 0
  }
  let live_rev_seed = if cur_live_rev > min_live_rev {
    cur_live_rev
  } else {
    min_live_rev
  }
  let stream_ver = if has_active {
    j_get_int(root, "activeEntityVersion").unwrap_or(cur_ver)
  } else {
    cur_ver
  }
  let now_ms = j_get_i64(root, "nowMs").unwrap_or(0L)
  let since = if has_active {
    j_get_i64(root, "activeSince").unwrap_or(now_ms)
  } else {
    j_get_i64(root, "since").unwrap_or(now_ms)
  }
  let author_label_raw = j_get_str(root, "authorLabel").unwrap_or("")
  let author_label = if author_label_raw.length() > 0 {
    author_label_raw
  } else {
    "agent"
  }
  let base_body_source = if has_active {
    "active"
  } else if mode == "create" {
    "empty"
  } else if has_base_body {
    "input"
  } else {
    "committed"
  }
  let initial_seq = j_get_int(root, "initialSeq").unwrap_or(0)
  let res : Map[String, Json] = Map([])
  res["ok"] = Json::boolean(true)
  res["liveRevSeed"] = j_int_val(live_rev_seed)
  res["streamEntityVersion"] = j_int_val(stream_ver)
  res["since"] = j_i64_val(since)
  res["authorLabel"] = Json::string(author_label)
  res["baseBodySource"] = Json::string(base_body_source)
  res["lastSeq"] = j_int_val(initial_seq)
  Json::object(res).stringify()
}

///|
/// Effect-as-Data planner for `applyAgentStreamDelta`.
/// Input JSON: `{ channelId, blockId, entityVersion, prevLiveRev, nextLiveRev, hasLastSeq, lastSeq, incomingSeq, prevAgentBody, nextAgentBody, lastKeyframeAt, lastKeyframeLiveRev, nowMs, from, placement, since }`
/// Output JSON: `{ ok, code?, error?, updateKeyframe, stateFrame }`
#export_name("planAgentStreamDeltaJson")
pub fn plan_agent_stream_delta_json(input_json : String) -> String {
  let root = match parse_json_obj_opt(input_json) {
    Some(m) => m
    None => return "{\"ok\":false,\"code\":\"block_stream_gap\",\"error\":\"Missing stream prefix\"}"
  }
  let has_last_seq = j_get_bool(root, "hasLastSeq").unwrap_or(false)
  let last_seq = j_get_int(root, "lastSeq").unwrap_or(0)
  let incoming_seq = j_get_int(root, "incomingSeq").unwrap_or(0)
  if !has_last_seq || incoming_seq != last_seq + 1 {
    return "{\"ok\":false,\"code\":\"block_stream_gap\",\"error\":\"Missing stream prefix\"}"
  }
  let channel_id = j_get_str(root, "channelId").unwrap_or("")
  let block_id = j_get_str(root, "blockId").unwrap_or("")
  let entity_version = j_get_int(root, "entityVersion").unwrap_or(0)
  let prev_live_rev = j_get_int(root, "prevLiveRev").unwrap_or(0)
  let next_live_rev = j_get_int(root, "nextLiveRev").unwrap_or(1)
  let prev_body = j_get_str(root, "prevAgentBody").unwrap_or("")
  let next_body = j_get_str(root, "nextAgentBody").unwrap_or("")
  let last_kf_at = j_get_i64(root, "lastKeyframeAt").unwrap_or(0L)
  let last_kf_rev = j_get_int(root, "lastKeyframeLiveRev").unwrap_or(0)
  let now_ms = j_get_i64(root, "nowMs").unwrap_or(0L)
  let is_pure_suffix = starts_with_str(next_body, prev_body) &&
    next_body.length() > prev_body.length()
  let since_kf_ms = (now_ms - last_kf_at).to_int()
  let revs_since_kf = next_live_rev - last_kf_rev
  let keyframe_due = is_pure_suffix &&
    block_stream_keyframe_due(since_kf_ms, revs_since_kf)
  let send_full = !is_pure_suffix || keyframe_due
  let frame = if send_full {
    build_state_frame_obj(
      channel_id,
      block_id,
      entity_version,
      next_live_rev,
      "streaming",
      Some(next_body),
      None,
      None,
      root.get("from"),
      root.get("placement"),
      j_get_i64(root, "since"),
    )
  } else {
    let suffix = sub_str(next_body, prev_body.length(), next_body.length())
    build_state_frame_obj(
      channel_id,
      block_id,
      entity_version,
      next_live_rev,
      "streaming",
      None,
      Some(prev_live_rev),
      Some(suffix),
      root.get("from"),
      root.get("placement"),
      j_get_i64(root, "since"),
    )
  }
  let res : Map[String, Json] = Map([])
  res["ok"] = Json::boolean(true)
  res["updateKeyframe"] = Json::boolean(send_full)
  res["stateFrame"] = Json::object(frame)
  Json::object(res).stringify()
}

///|
/// Effect-as-Data planner for `openAgentStream` stateFrame construction.
#export_name("buildStreamingStateFrameJson")
pub fn build_streaming_state_frame_json(input_json : String) -> String {
  let root = match parse_json_obj_opt(input_json) {
    Some(m) => m
    None => return "{}"
  }
  let frame = build_state_frame_obj(
    j_get_str(root, "channelId").unwrap_or(""),
    j_get_str(root, "blockId").unwrap_or(""),
    j_get_int(root, "entityVersion").unwrap_or(0),
    j_get_int(root, "liveRev").unwrap_or(0),
    j_get_str(root, "status").unwrap_or("streaming"),
    j_get_str(root, "body"),
    j_get_int(root, "baseLiveRev"),
    j_get_str(root, "append"),
    root.get("from"),
    root.get("placement"),
    j_get_i64(root, "since"),
  )
  Json::object(frame).stringify()
}

///|
/// Pre-commit validation for `closeAgentStream`: checks prefix mismatch when `lastSeq === null`
/// and determines whether human edits moved past `stream.baseBody`.
/// Input JSON: `{ hasLastSeq, streamedText, hasFinalBody, finalBody, isCreate, streamMode, streamBaseBody, canonicalStreamBase, safeLocalForCommit }`
/// Output JSON: `{ ok, code?, error?, finalStreamedText, humanMovedPastBase, mergeStrategy: "target"|"append_local"|"three_way_merge" }`
#export_name("planAgentStreamClosePreJson")
pub fn plan_agent_stream_close_pre_json(input_json : String) -> String {
  let root = match parse_json_obj_opt(input_json) {
    Some(m) => m
    None => return "{\"ok\":false,\"code\":\"invalid_input\",\"error\":\"Invalid close input\"}"
  }
  let has_last_seq = j_get_bool(root, "hasLastSeq").unwrap_or(true)
  let streamed_text = j_get_str(root, "streamedText").unwrap_or("")
  let has_final_body = j_get_bool(root, "hasFinalBody").unwrap_or(false)
  let final_body = j_get_str(root, "finalBody").unwrap_or("")
  if !has_last_seq &&
    (!has_final_body || !starts_with_str(final_body, js_trim_end(streamed_text))) {
    return "{\"ok\":false,\"code\":\"block_stream_prefix_mismatch\",\"error\":\"Reopen with the full current draft\"}"
  }
  let final_streamed = if has_final_body { final_body } else { streamed_text }
  let is_create = j_get_bool(root, "isCreate").unwrap_or(false)
  let stream_mode = j_get_str(root, "streamMode").unwrap_or("replace")
  let stream_base = j_get_str(root, "streamBaseBody").unwrap_or("")
  let canonical_base = j_get_str(root, "canonicalStreamBase").unwrap_or(
    stream_base,
  )
  let safe_local = j_get_str(root, "safeLocalForCommit").unwrap_or("")
  let human_moved = !is_create &&
    safe_local != stream_base &&
    safe_local != canonical_base
  let merge_strategy = if !human_moved {
    "target"
  } else if stream_mode == "append" {
    "append_local"
  } else {
    "three_way_merge"
  }
  let res : Map[String, Json] = Map([])
  res["ok"] = Json::boolean(true)
  res["finalStreamedText"] = Json::string(final_streamed)
  res["humanMovedPastBase"] = Json::boolean(human_moved)
  res["mergeStrategy"] = Json::string(merge_strategy)
  Json::object(res).stringify()
}

///|
/// Effect-as-Data planner for `rollbackActiveAgentStream`.
/// Input JSON: `{ channelId, blockId, unpersisted, clientsCount, currentEntityVersion, streamEntityVersion, nextLiveRev, committedBody }`
/// Output JSON: `{ nextLiveRev, shouldHibernate, stateFrame }`
#export_name("planAgentStreamRollbackJson")
pub fn plan_agent_stream_rollback_json(input_json : String) -> String {
  let root = match parse_json_obj_opt(input_json) {
    Some(m) => m
    None => return "{\"nextLiveRev\":0,\"shouldHibernate\":false,\"stateFrame\":{}}"
  }
  let channel_id = j_get_str(root, "channelId").unwrap_or("")
  let block_id = j_get_str(root, "blockId").unwrap_or("")
  let unpersisted = j_get_bool(root, "unpersisted").unwrap_or(false)
  let clients_count = j_get_int(root, "clientsCount").unwrap_or(0)
  let cur_ver = j_get_int(root, "currentEntityVersion").unwrap_or(0)
  let stream_ver = j_get_int(root, "streamEntityVersion").unwrap_or(0)
  let next_live_rev = j_get_int(root, "nextLiveRev").unwrap_or(1)
  let committed_body = j_get_str(root, "committedBody").unwrap_or("")
  if unpersisted {
    let frame = build_state_frame_obj(
      channel_id,
      block_id,
      0,
      next_live_rev,
      "abandoned",
      None,
      None,
      None,
      None,
      None,
      None,
    )
    let res : Map[String, Json] = Map([])
    res["nextLiveRev"] = j_int_val(next_live_rev)
    res["shouldHibernate"] = Json::boolean(clients_count == 0)
    res["stateFrame"] = Json::object(frame)
    return Json::object(res).stringify()
  }
  let rollback_live_rev = if cur_ver > stream_ver { 0 } else { next_live_rev }
  let frame = build_state_frame_obj(
    channel_id,
    block_id,
    cur_ver,
    rollback_live_rev,
    "persisted",
    Some(committed_body),
    None,
    None,
    None,
    None,
    None,
  )
  let res : Map[String, Json] = Map([])
  res["nextLiveRev"] = j_int_val(rollback_live_rev)
  res["shouldHibernate"] = Json::boolean(false)
  res["stateFrame"] = Json::object(frame)
  Json::object(res).stringify()
}

///|
/// Map a `BlockFlushReason` to flush policy flags (`commitReason`, `allowTombstoneEmpty`, `deferEmptyWhileEditing`).
/// Input JSON: `{ reason, hasAttachments, hasTombstonePort }`
/// Output JSON: `{ commitReason, allowTombstoneEmpty, deferEmptyWhileEditing }`
#export_name("planFlushPolicyJson")
pub fn plan_flush_policy_json(input_json : String) -> String {
  let root = match parse_json_obj_opt(input_json) {
    Some(m) => m
    None =>
      return "{\"commitReason\":\"pause\",\"allowTombstoneEmpty\":false,\"deferEmptyWhileEditing\":true}"
  }
  let reason = j_get_str(root, "reason").unwrap_or("pause")
  let has_attachments = j_get_bool(root, "hasAttachments").unwrap_or(false)
  let has_tombstone_port = j_get_bool(root, "hasTombstonePort").unwrap_or(false)
  let allow_tombstone = !has_attachments &&
    has_tombstone_port &&
    (
      reason == "blur" ||
      reason == "shortcut" ||
      reason == "navigate" ||
      reason == "disconnect"
    )
  let defer_empty = reason == "pause" || reason == "idle"
  let commit_reason = if reason == "pause" ||
    reason == "blur" ||
    reason == "shortcut" {
    reason
  } else if reason == "disconnect" {
    "blur"
  } else {
    "pause"
  }
  let res : Map[String, Json] = Map([])
  res["commitReason"] = Json::string(commit_reason)
  res["allowTombstoneEmpty"] = Json::boolean(allow_tombstone)
  res["deferEmptyWhileEditing"] = Json::boolean(defer_empty)
  Json::object(res).stringify()
}

///|
/// Effect-as-Data planner for handling `performFlush` commit errors (conflict rollback,
/// settled opId clearing, permanent vs transient classification, unicast vs broadcast error notice).
/// Input JSON: `{ code, message, hasRetryable, retryable, hasStatus, status, settledIds, effectiveRecoveryOpIds, hasCurrentEntityVersion, currentEntityVersion, epochUnchanged, body, preConflictBaseBody, serverCurrentBody, initiatorConnectionId, lastEditorConnectionId }`
/// Output JSON: `{ outcome, isFailClosedConflict, advanceEntityVersion, nextEntityVersion, clearSettledOpIds, shouldRollbackDoc, rollbackTarget, errorNotice, delivery: "unicast"|"broadcast"|"none", targetConnectionId }`
#export_name("planFlushCommitErrorJson")
pub fn plan_flush_commit_error_json(input_json : String) -> String {
  let root = match parse_json_obj_opt(input_json) {
    Some(m) => m
    None =>
      return "{\"outcome\":\"transient_error\",\"isFailClosedConflict\":false,\"advanceEntityVersion\":false,\"nextEntityVersion\":0,\"clearSettledOpIds\":[],\"shouldRollbackDoc\":false,\"rollbackTarget\":\"\",\"errorNotice\":{\"type\":\"error\",\"code\":\"commit_failed\",\"message\":\"Failed to save block edit\"},\"delivery\":\"broadcast\",\"targetConnectionId\":\"\"}"
  }
  let code_raw = j_get_str(root, "code").unwrap_or("")
  let code = if code_raw.length() > 0 { code_raw } else { "commit_failed" }
  let msg_raw = j_get_str(root, "message").unwrap_or("")
  let message = if msg_raw.length() > 0 {
    msg_raw
  } else {
    "Failed to save block edit"
  }
  let has_retryable = j_get_bool(root, "hasRetryable").unwrap_or(false)
  let retryable = j_get_bool(root, "retryable").unwrap_or(false)
  let has_status = j_get_bool(root, "hasStatus").unwrap_or(false)
  let status = j_get_int(root, "status").unwrap_or(0)
  let settled_ids = parse_string_array_opt(root.get("settledIds"))
  let effective_ids = parse_string_array_opt(root.get("effectiveRecoveryOpIds"))
  let is_fail_closed = code == "recovery_op_already_settled" ||
    code == "edit_conflict_unmerged"
  let is_permanent = is_permanent_flush_error(
    is_fail_closed,
    has_retryable,
    retryable,
    has_status,
    status,
  )
  let outcome = if is_permanent { "permanent_error" } else { "transient_error" }
  let has_cur_ver = j_get_bool(root, "hasCurrentEntityVersion").unwrap_or(false)
  let cur_ver = j_get_int(root, "currentEntityVersion").unwrap_or(0)
  let advance_ver = is_fail_closed && has_cur_ver
  let clear_ids = if is_fail_closed && code == "recovery_op_already_settled" {
    if settled_ids.length() > 0 { settled_ids } else { effective_ids }
  } else {
    []
  }
  let epoch_unchanged = j_get_bool(root, "epochUnchanged").unwrap_or(false)
  let should_rollback = is_fail_closed && epoch_unchanged
  let body = j_get_str(root, "body").unwrap_or("")
  let pre_conflict_base = j_get_str(root, "preConflictBaseBody").unwrap_or("")
  let server_current = j_get_str(root, "serverCurrentBody").unwrap_or(
    pre_conflict_base,
  )

  let notice : Map[String, Json] = Map([])
  notice["type"] = Json::string("error")
  notice["code"] = Json::string(code)
  notice["message"] = Json::string(message)
  if settled_ids.length() > 0 {
    notice["settledRecoveryOpIds"] = j_str_array(settled_ids)
  }
  if is_fail_closed {
    notice["rejectedIncomingBody"] = Json::string(body)
    notice["baseBody"] = Json::string(pre_conflict_base)
    notice["currentBody"] = Json::string(server_current)
  }

  let init_conn = j_get_str(root, "initiatorConnectionId").unwrap_or("")
  let last_conn = j_get_str(root, "lastEditorConnectionId").unwrap_or("")
  let target_conn = if init_conn.length() > 0 { init_conn } else { last_conn }
  let delivery = if target_conn.length() > 0 {
    "unicast"
  } else if !is_fail_closed {
    "broadcast"
  } else {
    "none"
  }

  let res : Map[String, Json] = Map([])
  res["outcome"] = Json::string(outcome)
  res["isFailClosedConflict"] = Json::boolean(is_fail_closed)
  res["advanceEntityVersion"] = Json::boolean(advance_ver)
  res["nextEntityVersion"] = j_int_val(cur_ver)
  res["clearSettledOpIds"] = j_str_array(clear_ids)
  res["shouldRollbackDoc"] = Json::boolean(should_rollback)
  res["rollbackTarget"] = Json::string(server_current)
  res["errorNotice"] = Json::object(notice)
  res["delivery"] = Json::string(delivery)
  res["targetConnectionId"] = Json::string(target_conn)
  Json::object(res).stringify()
}

///|
/// Effect-as-Data planner for `settleSessionLifecycle` post-await hibernation guard.
/// Input JSON: `{ clientsCount, hasActiveAgentStream, lastFlushOutcome, dirty, unnotifiedCommit, mode }`
/// `mode`: "after_flush" | "after_persist"
#export_name("shouldHibernateAfterSettle")
pub fn should_hibernate_after_settle(
  clients_count : Int,
  has_active_agent_stream : Bool,
  last_flush_outcome : String,
  dirty : Bool,
  unnotified_commit : Bool,
  after_flush : Bool,
) -> Bool {
  if clients_count != 0 || has_active_agent_stream {
    return false
  }
  if after_flush {
    let still_needs_retry = last_flush_outcome == "transient_error" &&
      (dirty || unnotified_commit)
    !still_needs_retry
  } else {
    !dirty && !unnotified_commit
  }
}

///|
/// Build a `ChannelBlockYjsNotice` JSON string for `session`, `committed`, `external_sync`, `error`, or `closed`.
#export_name("buildChannelBlockNoticeJson")
pub fn build_channel_block_notice_json(input_json : String) -> String {
  let root = match parse_json_obj_opt(input_json) {
    Some(m) => m
    None => return "{}"
  }
  let kind = j_get_str(root, "type").unwrap_or("")
  let out : Map[String, Json] = Map([])
  out["type"] = Json::string(kind)
  match kind {
    "session" => {
      out["channelId"] = Json::string(j_get_str(root, "channelId").unwrap_or(""))
      out["blockId"] = Json::string(j_get_str(root, "blockId").unwrap_or(""))
      out["canEdit"] = Json::boolean(j_get_bool(root, "canEdit").unwrap_or(false))
      out["entityVersion"] = j_int_val(
        j_get_int(root, "entityVersion").unwrap_or(0),
      )
      out["crdtEpoch"] = Json::string(j_get_str(root, "crdtEpoch").unwrap_or(""))
    }
    "external_sync" => {
      out["blockId"] = Json::string(j_get_str(root, "blockId").unwrap_or(""))
      out["entityVersion"] = j_int_val(
        j_get_int(root, "entityVersion").unwrap_or(0),
      )
      let raw_author = j_get_str(root, "authorLabel").unwrap_or("")
      out["authorLabel"] = Json::string(
        if raw_author.length() > 0 { raw_author } else { "external" },
      )
      out["hadConflict"] = Json::boolean(
        j_get_bool(root, "hadConflict").unwrap_or(false),
      )
    }
    "committed" => {
      out["blockId"] = Json::string(j_get_str(root, "blockId").unwrap_or(""))
      out["entityVersion"] = j_int_val(
        j_get_int(root, "entityVersion").unwrap_or(0),
      )
      out["body"] = Json::string(j_get_str(root, "body").unwrap_or(""))
      out["editedAt"] = Json::string(j_get_str(root, "editedAt").unwrap_or(""))
      match j_get_obj(root, "editedBy") {
        Some(eb) => out["editedBy"] = Json::object(eb)
        None => ()
      }
      match j_get_arr(root, "wokenInstanceIds") {
        Some(arr) => if arr.length() > 0 { out["wokenInstanceIds"] = Json::array(arr) }
        None => ()
      }
      match j_get_arr(root, "settledRecoveryOpIds") {
        Some(arr) =>
          if arr.length() > 0 { out["settledRecoveryOpIds"] = Json::array(arr) }
        None => ()
      }
    }
    "closed" =>
      out["reason"] = Json::string(
        j_get_str(root, "reason").unwrap_or("deleted"),
      )
    "error" => {
      out["code"] = Json::string(j_get_str(root, "code").unwrap_or("error"))
      out["message"] = Json::string(j_get_str(root, "message").unwrap_or(""))
    }
    _ => ()
  }
  Json::object(out).stringify()
}

///|
/// Effect-as-Data planner for `applyExternalMetadata`.
#export_name("planExternalMetadataJson")
pub fn plan_external_metadata_json(input_json : String) -> String {
  let root = match parse_json_obj_opt(input_json) {
    Some(m) => m
    None =>
      return "{\"changed\":false,\"advanceVersion\":false,\"nextEntityVersion\":0,\"updateAttachments\":false,\"nextHasAttachments\":false}"
  }
  let cur_ver = j_get_int(root, "currentEntityVersion").unwrap_or(0)
  let cur_att = j_get_bool(root, "currentHasAttachments").unwrap_or(false)
  let has_in_ver = j_get_bool(root, "hasInputVersion").unwrap_or(false)
  let in_ver = j_get_int(root, "inputVersion").unwrap_or(0)
  let has_in_att = j_get_bool(root, "hasInputAttachments").unwrap_or(false)
  let in_att = j_get_bool(root, "inputAttachments").unwrap_or(false)
  let adv = has_in_ver && in_ver > cur_ver
  let upd_att = has_in_att && in_att != cur_att
  let res : Map[String, Json] = Map([])
  res["changed"] = Json::boolean(adv || upd_att)
  res["advanceVersion"] = Json::boolean(adv)
  res["nextEntityVersion"] = j_int_val(if adv { in_ver } else { cur_ver })
  res["updateAttachments"] = Json::boolean(upd_att)
  res["nextHasAttachments"] = Json::boolean(if upd_att { in_att } else { cur_att })
  Json::object(res).stringify()
}
