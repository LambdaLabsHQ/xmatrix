///|
/// Effect-as-Data planners for `channel-block-do-host.ts`:
/// - Alarm retry backoff calculation
/// - `buildBlockStreamCreateCommand` residual & placement builder
/// - Route dispatch & request payload validation across ticket/sync/submit-edit/stream-*/close
/// - Dormant reload drift computation (feeds `@xmatrix/core-mbt` `blockSessionDormantReloadAction`)
/// - Socket message & post-flush alarm state transitions
/// - Stream-close create live-delivery & post-commit payload planning

///|
const CB_UNNOTIFIED_SETTLE_MS : Int = 6000

///|
const CB_ALARM_RETRY_MAX_ATTEMPTS : Int = 6

///|
const CB_INLINE_STATE_LIMIT_BYTES : Int = 65536

///|
#export_name("channelBlockAlarmRetryDelayMs")
pub fn channel_block_alarm_retry_delay_ms(attempt_index : Double) -> Int {
  let floored = attempt_index.floor().to_int()
  let clamped = int_min(int_max(0, floored), CB_ALARM_RETRY_MAX_ATTEMPTS - 1)
  CB_UNNOTIFIED_SETTLE_MS * pow2_int(clamped)
}

///|
#export_name("channelBlockRouteRequest")
pub fn channel_block_route_request(method_str : String, pathname : String) -> String {
  if pathname == "/ws-channel-block" {
    return "ws"
  }
  if method_str != "POST" {
    return "not_found"
  }
  match pathname {
    "/internal/channel-block/ticket" => "ticket"
    "/internal/channel-block/sync" => "sync"
    "/internal/channel-block/sync-meta" => "sync_meta"
    "/internal/channel-block/submit-edit" => "submit_edit"
    "/internal/channel-block/stream-open" => "stream_open"
    "/internal/channel-block/stream-delta" => "stream_delta"
    "/internal/channel-block/stream-close" => "stream_close"
    "/internal/channel-block/stream-abort" => "stream_abort"
    "/internal/channel-block/close" => "close"
    _ => "not_found"
  }
}

///|
#export_name("buildBlockStreamCreateCommandJson")
pub fn build_block_stream_create_command_json(input_json : String) -> String {
  let obj = match parse_json_obj(input_json) {
    Some(o) => o
    None => return "{}"
  }
  let base_cmd = json_obj_opt(obj, "baseCommand").unwrap_or(Map([]))
  let converged_body = json_str_opt(obj, "convergedBody").unwrap_or("")
  let existing_residual = json_obj_opt(base_cmd, "residual").unwrap_or(Map([]))
  let placement = json_obj_opt(obj, "placement")
  let p_after = match placement {
    Some(pl) => json_nonempty_str(pl, "afterMessageId").unwrap_or("")
    None => ""
  }
  let p_under = match placement {
    Some(pl) => json_nonempty_str(pl, "underMessageId").unwrap_or("")
    None => ""
  }
  let p_reply = match placement {
    Some(pl) => json_nonempty_str(pl, "replyToMessageId").unwrap_or("")
    None => ""
  }
  let merged_residual = copy_json_obj(existing_residual)
  if p_reply.length() > 0 {
    merged_residual["replyToMessageId"] = j_str(p_reply)
  }
  if p_after.length() > 0 {
    merged_residual["afterMessageId"] = j_str(p_after)
  }
  let out = copy_json_obj(base_cmd)
  out["body"] = j_str(converged_body)
  if p_after.length() > 0 {
    out["afterMessageId"] = j_str(p_after)
  }
  if p_under.length() > 0 {
    out["underMessageId"] = j_str(p_under)
  }
  if merged_residual.length() > 0 {
    out["residual"] = j_obj(merged_residual)
  }
  to_json_str(j_obj(out))
}

///|
#export_name("channelBlockPlanPersistStateJson")
pub fn channel_block_plan_persist_state_json(
  encoded_bytes : Int,
  prev_count : Int,
  has_prev_gen : Bool,
  prev_gen : String,
  next_gen : String,
) -> String {
  let out : Map[String, Json] = Map([])
  let chunked = encoded_bytes > CB_INLINE_STATE_LIMIT_BYTES
  out["chunked"] = j_bool(chunked)
  let delete_prev = prev_count > 0 && has_prev_gen && (!chunked || prev_gen != next_gen)
  out["deletePrev"] = j_bool(delete_prev)
  to_json_str(j_obj(out))
}

///|
#export_name("channelBlockComputeDormantDriftJson")
pub fn channel_block_compute_dormant_drift_json(
  persisted_entity_version : Double,
  persisted_dirty : Bool,
  persisted_unnotified : Bool,
  has_last_notified_body : Bool,
  last_notified_body : String,
  persisted_committed_body : String,
  head_entity_version : Double,
  head_body : String,
) -> String {
  let is_stale_version = head_entity_version > persisted_entity_version
  let norm_committed = normalize_lf_trim(persisted_committed_body)
  let has_persisted_unnotified = persisted_unnotified ||
    (has_last_notified_body && normalize_lf_trim(last_notified_body) != norm_committed)
  let is_clean_body_drift = !persisted_dirty &&
    !has_persisted_unnotified &&
    normalize_lf_trim(head_body) != norm_committed
  let out : Map[String, Json] = Map([])
  out["isStaleVersion"] = j_bool(is_stale_version)
  out["isCleanBodyDrift"] = j_bool(is_clean_body_drift)
  to_json_str(j_obj(out))
}

///|
#export_name("channelBlockValidateTicketJson")
pub fn channel_block_validate_ticket_json(body_json : String) -> String {
  let out : Map[String, Json] = Map([])
  let obj = match parse_json_obj(body_json) {
    Some(o) => o
    None => {
      out["ok"] = j_bool(false)
      return to_json_str(j_obj(out))
    }
  }
  let ticket = json_str_opt(obj, "ticket").unwrap_or("")
  let channel_id = json_str_opt(obj, "channelId").unwrap_or("")
  let block_id = json_str_opt(obj, "blockId").unwrap_or("")
  let principal_id = match json_obj_opt(obj, "principal") {
    Some(p) => json_str_opt(p, "id").unwrap_or("")
    None => ""
  }
  if ticket.length() == 0 || channel_id.length() == 0 || block_id.length() == 0 ||
    principal_id.length() == 0 {
    out["ok"] = j_bool(false)
    return to_json_str(j_obj(out))
  }
  out["ok"] = j_bool(true)
  out["canEdit"] = j_bool(json_bool_or(obj, "canEdit", false))
  let mut has_head = false
  match json_obj_opt(obj, "head") {
    Some(h) => {
      match (json_str_opt(h, "body"), json_num_opt(h, "entityVersion")) {
        (Some(body_str), Some(ev)) => {
          has_head = true
          out["headBody"] = j_str(body_str)
          out["headEntityVersion"] = j_num(ev)
          match json_str_opt(h, "document") {
            Some(doc) => out["headDocument"] = j_str(doc)
            None => ()
          }
          if json_bool_or(h, "hasAttachments", false) {
            out["headHasAttachments"] = j_bool(true)
          }
        }
        _ => ()
      }
    }
    None => ()
  }
  out["hasHead"] = j_bool(has_head)
  to_json_str(j_obj(out))
}

///|
#export_name("channelBlockValidateSyncJson")
pub fn channel_block_validate_sync_json(is_meta_only : Bool, body_json : String) -> String {
  let out : Map[String, Json] = Map([])
  let obj = match parse_json_obj(body_json) {
    Some(o) => o
    None => {
      out["ok"] = j_bool(false)
      return to_json_str(j_obj(out))
    }
  }
  let cid = json_str_opt(obj, "channelId").unwrap_or("")
  let bid = json_str_opt(obj, "blockId").unwrap_or("")
  let has_ver = json_num_opt(obj, "entityVersion") is Some(_)
  let has_body = json_str_opt(obj, "body") is Some(_)
  if cid.length() == 0 || bid.length() == 0 || (!is_meta_only && (!has_ver || !has_body)) {
    out["ok"] = j_bool(false)
    return to_json_str(j_obj(out))
  }
  out["ok"] = j_bool(true)
  out["authorLabel"] = match json_str_opt(obj, "authorLabel") {
    Some(a) if a.length() > 0 => j_str(a)
    _ => j_str("external")
  }
  to_json_str(j_obj(out))
}

///|
#export_name("channelBlockValidateStreamOpenJson")
pub fn channel_block_validate_stream_open_json(payload_json : String) -> String {
  let out : Map[String, Json] = Map([])
  let obj = match parse_json_obj(payload_json) {
    Some(o) => o
    None => {
      out["ok"] = j_bool(false)
      out["error"] = j_str("Invalid block stream open payload")
      return to_json_str(j_obj(out))
    }
  }
  let cid = json_str_opt(obj, "channelId").unwrap_or("")
  let bid = json_str_opt(obj, "blockId").unwrap_or("")
  let oid = json_str_opt(obj, "ownerId").unwrap_or("")
  let mode = json_str_opt(obj, "mode").unwrap_or("")
  if cid.length() == 0 || bid.length() == 0 || oid.length() == 0 ||
    (mode != "create" && mode != "replace" && mode != "append") {
    out["ok"] = j_bool(false)
    out["error"] = j_str("Invalid block stream open payload")
    return to_json_str(j_obj(out))
  }
  if mode != "create" {
    let pid = match json_obj_opt(obj, "principal") {
      Some(p) => json_str_opt(p, "id").unwrap_or("")
      None => ""
    }
    if pid.length() == 0 {
      out["ok"] = j_bool(false)
      out["error"] = j_str("Principal required for edit stream")
      return to_json_str(j_obj(out))
    }
  }
  let opts : Map[String, Json] = Map([])
  opts["ownerId"] = j_str(oid)
  opts["authorLabel"] = match json_str_opt(obj, "authorLabel") {
    Some(a) if a.length() > 0 => j_str(a)
    _ => j_str("agent")
  }
  opts["mode"] = j_str(mode)
  match json_str_opt(obj, "initialText") {
    Some(s) => opts["initialText"] = j_str(s)
    None => ()
  }
  match json_str_opt(obj, "baseBody") {
    Some(s) => opts["baseBody"] = j_str(s)
    None => ()
  }
  match json_safe_int_opt(obj, "expectedEntityVersion") {
    Some(v) if v >= 1.0 => opts["expectedEntityVersion"] = j_num(v)
    _ => ()
  }
  match obj.get("placement") {
    Some(v) if v != Json::null() && v != Json::boolean(false) => opts["placement"] = v
    _ => ()
  }
  match obj.get("from") {
    Some(v) if v != Json::null() && v != Json::boolean(false) => opts["from"] = v
    _ => ()
  }
  match json_num_opt(obj, "since") {
    Some(v) => opts["since"] = j_num(v)
    None => ()
  }
  match json_num_opt(obj, "minLiveRev") {
    Some(v) => opts["minLiveRev"] = j_num(v)
    None => ()
  }
  match json_safe_int_opt(obj, "initialSeq") {
    Some(v) if v > 0.0 => opts["initialSeq"] = j_num(v)
    _ => ()
  }
  out["ok"] = j_bool(true)
  out["mode"] = j_str(mode)
  out["options"] = j_obj(opts)
  to_json_str(j_obj(out))
}

///|
#export_name("channelBlockValidateSubmitEditJson")
pub fn channel_block_validate_submit_edit_json(payload_json : String) -> String {
  let out : Map[String, Json] = Map([])
  let obj = match parse_json_obj(payload_json) {
    Some(o) => o
    None => {
      out["ok"] = j_bool(false)
      return to_json_str(j_obj(out))
    }
  }
  let cid = json_str_opt(obj, "channelId").unwrap_or("")
  let bid = json_str_opt(obj, "blockId").unwrap_or("")
  let cmd = json_obj_opt(obj, "command")
  let has_body = match cmd {
    Some(c) => json_str_opt(c, "body") is Some(_)
    None => false
  }
  if cid.length() == 0 || bid.length() == 0 || !has_body {
    out["ok"] = j_bool(false)
    return to_json_str(j_obj(out))
  }
  out["ok"] = j_bool(true)
  out["authorLabel"] = match json_str_opt(obj, "authorLabel") {
    Some(a) if a.length() > 0 => j_str(a)
    _ => j_str("external")
  }
  to_json_str(j_obj(out))
}

///|
#export_name("channelBlockMergeRecoveryOpIdsJson")
pub fn channel_block_merge_recovery_op_ids_json(
  cmd_ids_json : String,
  folded_ids_json : String,
) -> String {
  let seen : Map[String, Bool] = Map([])
  let out : Array[Json] = []
  for raw in [cmd_ids_json, folded_ids_json] {
    match parse_json_arr(raw) {
      Some(arr) =>
        for item in arr {
          match item {
            Json::String(s) =>
              if !seen.contains(s) {
                seen[s] = true
                out.push(j_str(s))
              }
            _ => ()
          }
        }
      None => ()
    }
  }
  to_json_str(j_arr(out))
}

///|
#export_name("channelBlockPlanStreamCloseCreateJson")
pub fn channel_block_plan_stream_close_create_json(
  channel_id : String,
  block_id : String,
  published_body : String,
  committed_json : String,
  create_cmd_json : String,
  placement_json : String,
  has_committed_sender : Bool,
  committed_sender_json : String,
  fallback_sender_json : String,
  evidence_json : String,
  actor_user_id : String,
  sender_instance_id : String,
  sender_run_id : String,
) -> String {
  let committed = parse_json_obj(committed_json).unwrap_or(Map([]))
  let create_cmd = parse_json_obj(create_cmd_json).unwrap_or(Map([]))
  let placement = parse_json_obj(placement_json).unwrap_or(Map([]))
  let residual = json_obj_opt(create_cmd, "residual").unwrap_or(Map([]))
  let app_meta = json_obj_opt(residual, "appMetadata")
  let after_id = match json_nonempty_str(placement, "afterMessageId") {
    Some(s) => s
    None => json_nonempty_str(residual, "afterMessageId").unwrap_or("")
  }
  let entity_ver = match json_num_opt(committed, "entityVersion") {
    Some(v) if v >= 1.0 => v
    _ => 1.0
  }
  let seq = json_num_opt(committed, "sequence").unwrap_or(0.0)
  let live : Map[String, Json] = Map([])
  live["channelId"] = j_str(channel_id)
  live["messageId"] = j_str(block_id)
  live["sequence"] = j_num(seq)
  live["entityVersion"] = j_num(entity_ver)
  match json_str_opt(committed, "position") {
    Some(p) => live["position"] = j_str(p)
    None => ()
  }
  match json_str_opt(committed, "parentMessageId") {
    Some(p) => live["parentMessageId"] = j_str(p)
    None => ()
  }
  if after_id.length() > 0 {
    live["afterMessageId"] = j_str(after_id)
  }
  match parse_json_obj(evidence_json) {
    Some(ev) => ev.each(fn(k, v) { live[k] = v })
    None => ()
  }
  live["body"] = j_str(published_body)
  let sender_json = if has_committed_sender { committed_sender_json } else { fallback_sender_json }
  match parse_json_opt(sender_json) {
    Some(s) if s != Json::null() => live["from"] = s
    _ => ()
  }
  match committed.get("committedAt") {
    Some(ts) => live["sentAt"] = ts
    None => ()
  }
  live["clientMessageId"] = j_str(block_id)
  match json_str_opt(placement, "replyToMessageId") {
    Some(r) if r.length() > 0 => live["replyToMessageId"] = j_str(r)
    _ => ()
  }
  match app_meta {
    Some(am) if am.length() > 0 => live["metadata"] = j_obj(am)
    _ => ()
  }
  let has_attachments = match json_arr_opt(committed, "attachments") {
    Some(a) if a.length() > 0 => {
      live["attachments"] = j_arr(a)
      true
    }
    _ => false
  }
  let out : Map[String, Json] = Map([])
  out["liveMessage"] = j_obj(live)
  out["entityVersion"] = j_num(entity_ver)
  out["sequence"] = j_num(seq)
  let principal = json_obj_opt(create_cmd, "principal")
  let p_kind = match principal {
    Some(p) => json_str_opt(p, "kind").unwrap_or("")
    None => ""
  }
  let p_id = match principal {
    Some(p) => json_str_opt(p, "id").unwrap_or("")
    None => ""
  }
  let should_post_commit = actor_user_id.length() > 0 &&
    (p_kind == "user" || p_kind == "agent") &&
    p_id.length() > 0
  out["shouldPostCommit"] = j_bool(should_post_commit)
  if should_post_commit {
    let pc : Map[String, Json] = Map([])
    pc["channelId"] = j_str(channel_id)
    pc["messageId"] = j_str(block_id)
    pc["body"] = j_str(published_body)
    pc["actorUserId"] = j_str(actor_user_id)
    pc["senderKind"] = j_str(p_kind)
    pc["senderId"] = j_str(p_id)
    if sender_instance_id.length() > 0 {
      pc["senderInstanceId"] = j_str(sender_instance_id)
    }
    if sender_run_id.length() > 0 {
      pc["senderRunId"] = j_str(sender_run_id)
    }
    pc["sequence"] = j_num(seq)
    if json_bool_opt(create_cmd, "launch") == Some(false) {
      pc["skipFirstMessageAutoStart"] = j_bool(true)
    }
    let reused = json_bool_opt(committed, "reused") == Some(true)
    if !reused && !create_cmd.contains("invocationSelections") {
      pc["hasInvocationSelections"] = j_bool(false)
    }
    if has_attachments {
      match json_arr_opt(committed, "attachments") {
        Some(a) => pc["attachments"] = j_arr(a)
        None => ()
      }
    }
    out["postCommit"] = j_obj(pc)
  }
  to_json_str(j_obj(out))
}

///|
#export_name("channelBlockPlanSocketMessageAlarm")
pub fn channel_block_plan_socket_message_alarm(
  epoch_changed : Bool,
  has_pending_edits : Bool,
  has_unnotified_commit : Bool,
  has_incomplete_decl : Bool,
) -> String {
  if has_pending_edits {
    if epoch_changed {
      "schedule_idle_reset"
    } else {
      "schedule_idle"
    }
  } else if has_unnotified_commit && !has_incomplete_decl {
    "schedule_unnotified"
  } else {
    "clear"
  }
}

///|
#export_name("channelBlockPlanAlarmPostFlushJson")
pub fn channel_block_plan_alarm_post_flush_json(
  action : String,
  outcome : String,
  has_pending_edits : Bool,
  has_unnotified_commit : Bool,
  has_incomplete_decl : Bool,
  epoch_changed : Bool,
  retries : Int,
  active_clients_before : Int,
  current_clients_after : Int,
  has_active_agent_stream : Bool,
) -> String {
  let out : Map[String, Json] = Map([])
  if outcome == "transient_error" && (has_pending_edits || has_unnotified_commit) {
    if retries < CB_ALARM_RETRY_MAX_ATTEMPTS {
      out["step"] = j_str("retry_backoff")
      out["nextRetries"] = j_int(retries + 1)
      out["delayMs"] = j_int(channel_block_alarm_retry_delay_ms(retries.to_double()))
      return to_json_str(j_obj(out))
    }
    out["step"] = j_str("exhausted_retries")
    out["hibernate"] = j_bool(active_clients_before == 0)
    return to_json_str(j_obj(out))
  }
  if outcome == "committed" && has_pending_edits && epoch_changed {
    out["step"] = j_str("reschedule_idle")
    return to_json_str(j_obj(out))
  }
  if outcome == "committed" && !has_pending_edits && has_unnotified_commit && !has_incomplete_decl {
    out["step"] = j_str("reschedule_unnotified")
    out["delayMs"] = j_int(CB_UNNOTIFIED_SETTLE_MS)
    return to_json_str(j_obj(out))
  }
  let should_hibernate = current_clients_after == 0 &&
    !has_active_agent_stream &&
    (action == "flush_dirty_and_hibernate" || action == "flush_unnotified_and_hibernate")
  out["step"] = j_str("finish")
  out["hibernate"] = j_bool(should_hibernate)
  to_json_str(j_obj(out))
}

///|
#export_name("channelBlockBuildCommandId")
pub fn channel_block_build_tombstone_command_id(
  command_kind : String,
  caller_command_id : String,
  block_id : String,
  uuid : String,
) -> String {
  let trimmed = trim_js(caller_command_id)
  if trimmed.length() > 0 {
    slice_str("product:" + command_kind + ":" + slice_str(trimmed, 0, 120), 0, 200)
  } else {
    "yjs-tombstone:" + block_id + ":" + uuid
  }
}

///|
#export_name("channelBlockFormatSubmitEditErrorJson")
pub fn channel_block_format_submit_edit_error_json(
  err_json : String,
  fallback_message : String,
) -> String {
  let e = parse_json_obj(err_json).unwrap_or(Map([]))
  let out : Map[String, Json] = Map([])
  out["status"] = j_num(json_num_opt(e, "status").unwrap_or(500.0))
  out["code"] = j_str(json_str_opt(e, "code").unwrap_or("edit_failed"))
  out["message"] = j_str(json_str_opt(e, "message").unwrap_or(fallback_message))
  out["retryable"] = j_bool(json_bool_opt(e, "retryable") == Some(true))
  match json_str_opt(e, "reason") {
    Some(r) => out["detail"] = j_str(r)
    None =>
      match e.get("detail") {
        Some(d) => out["detail"] = d
        None => ()
      }
  }
  match json_obj_opt(e, "details") {
    Some(d) => out["details"] = j_obj(d)
    None => ()
  }
  let res : Map[String, Json] = Map([])
  res["handled"] = j_bool(true)
  res["error"] = j_obj(out)
  to_json_str(j_obj(res))
}

///|
#export_name("channelBlockFormatCommitReceiptJson")
pub fn channel_block_format_commit_receipt_json(receipt_json : String, now_iso : String) -> String {
  let r = parse_json_obj(receipt_json).unwrap_or(Map([]))
  let out : Map[String, Json] = Map([])
  out["entityVersion"] = j_num(json_num_opt(r, "entityVersion").unwrap_or(0.0))
  out["editedAt"] = j_str(json_str_opt(r, "editedAt").unwrap_or(now_iso))
  match json_str_opt(r, "body") {
    Some(b) => out["body"] = j_str(b)
    None => ()
  }
  match json_obj_opt(r, "editedBy") {
    Some(eb) => out["editedBy"] = j_obj(eb)
    None => ()
  }
  match json_arr_opt(r, "wokenInstanceIds") {
    Some(w) => out["wokenInstanceIds"] = j_arr(w)
    None => ()
  }
  match json_arr_opt(r, "settledRecoveryOpIds") {
    Some(s) => out["settledRecoveryOpIds"] = j_arr(s)
    None => ()
  }
  to_json_str(j_obj(out))
}
