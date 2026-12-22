///|
/// Pure product message post-commit planning & notice formatting logic
/// (`packages/hub/src/product-message-post-commit.ts`).

///|
pub fn post_commit_channel_about_event(has_seq : Bool, seq : Double, is_final_reply : Bool) -> String {
  if !has_seq || !is_safe_integer_d(seq) || seq < 1.0 {
    return ""
  }
  if seq == 1.0 {
    return "first_message"
  }
  if is_final_reply {
    return "final_turn"
  }
  "new_message"
}

///|
pub fn post_commit_public_error_code(raw_code : String) -> String {
  let len = raw_code.length()
  if len < 1 || len > 80 {
    return ""
  }
  if !is_lower(raw_code.code_unit_at(0).to_int()) {
    return ""
  }
  for i = 1; i < len; i = i + 1 {
    let cu = raw_code.code_unit_at(i).to_int()
    if !is_lower(cu) && !is_digit(cu) && cu != 0x5F && cu != 0x2E && cu != 0x2D {
      return ""
    }
  }
  raw_code
}

///|
pub fn post_commit_unconfirmed_launch_notice(
  diagnostic_id : String,
  has_db : Bool,
  db_attempts : Int,
  db_definite : Bool,
  has_refusal : Bool,
  refusal_msg : String,
  error_code : String,
) -> String {
  if has_db {
    let tried = "xMatrix tried " + db_attempts.to_string() + " times"
    if db_definite {
      return "Agent launch failed: the xMatrix database did not respond in time (database_unavailable); " +
        tried + ". No Agent was started. Send the summon again. Diagnostic reference: " + diagnostic_id
    }
    return "Agent launch could not finish: the xMatrix database did not respond in time (database_unavailable); " +
      tried + ". Check which summons in this message started before sending it again. Diagnostic reference: " + diagnostic_id
  }
  let code = post_commit_public_error_code(error_code)
  if has_refusal && code.length() > 0 && refusal_msg.length() > 0 {
    return refusal_msg + " (" + code + ") Diagnostic reference: " + diagnostic_id
  }
  "The launch request could not be confirmed" +
  (if code.length() > 0 { " (" + code + ")" } else { "" }) +
  ". An Agent may already have been allocated. Check this message's launch status before submitting the message again. Diagnostic reference: " +
  diagnostic_id
}

///|
pub fn post_commit_control_finishes_before_response(
  refused : String,
  has_stop : Bool,
  has_interrupt : Bool,
  has_block_revision : Bool,
  controls_len : Int,
  collab_blocks_len : Int,
  launches_len : Int,
  reborn_len : Int,
  handoff_len : Int,
  is_x_durable : Bool,
) -> Bool {
  refused == "retired_control_syntax" ||
  refused == "retired_launch_syntax" ||
  has_stop ||
  has_interrupt ||
  has_block_revision ||
  controls_len > 0 ||
  collab_blocks_len > 0 ||
  launches_len > 0 ||
  reborn_len > 0 ||
  handoff_len > 0 ||
  is_x_durable
}

///|
pub fn post_commit_wakes_resting_instances(
  has_refused : Bool,
  has_stop : Bool,
  has_interrupt : Bool,
  has_block_revision : Bool,
  controls_len : Int,
  collab_whole_message : Bool,
  launches_len : Int,
  reborn_len : Int,
  handoff_len : Int,
) -> Bool {
  !has_refused &&
  !has_stop &&
  !has_interrupt &&
  !has_block_revision &&
  controls_len == 0 &&
  !collab_whole_message &&
  launches_len == 0 &&
  reborn_len == 0 &&
  handoff_len == 0
}

///|
pub fn post_commit_plan_rejection_notices_json(
  items_json : String,
  agentless : Bool,
  sender_kind : String,
  message_id : String,
  quota_retry_kind : String,
  machine_offline_kind : String,
  launch_rejection_kind : String,
) -> String {
  let items = parse_json_arr(items_json).unwrap_or([])
  let seen_keys : Map[String, Bool] = Map([])
  let ordered : Array[(String, String, Map[String, Json]?)] = []
  for raw in items {
    let item = json_obj_or_empty(Some(raw))
    if json_bool_or(item, "mentionOnly", false) { continue }
    let orig_code = json_str_opt(item, "origCode").unwrap_or("")
    if agentless && orig_code == "registration_not_found" { continue }
    let code = json_str_opt(item, "resolvedCode").unwrap_or("registration_launch_rejected")
    let reason = json_str_opt(item, "reason").unwrap_or("")
    let source_mention = json_str_opt(item, "sourceMention").unwrap_or("")
    let quota_retry_id = json_str_opt(item, "quotaRetryId").unwrap_or("")
    let selection_index = match json_num_opt(item, "selectionIndex") {
      Some(n) => n.to_int()
      None => 0
    }
    let body = "Agent launch failed: " + reason + " (" + code + ")"
    let notice_body = if quota_retry_id.length() > 0 {
      body + "\n\n" + source_mention + "\nRequest " + (selection_index + 1).to_string()
    } else {
      body
    }
    let key = to_json_str(j_arr([j_str(notice_body), if source_mention.length() > 0 { j_str(source_mention) } else { Json::null() }]))
    if seen_keys.contains(key) { continue }
    seen_keys[key] = true
    let specialized = code == "registration_daemon_offline" || code == "registration_quota_exhausted"
    let offline_val = item.get("offline")
    let has_offline = match offline_val { Some(Json::Array(a)) => a.length() > 0; _ => false }
    let meta : Map[String, Json]? = if quota_retry_id.length() > 0 {
      let m : Map[String, Json] = Map([])
      m["kind"] = j_str(quota_retry_kind)
      m["xmatrixQuotaRetryId"] = j_str(quota_retry_id)
      if source_mention.length() > 0 { m["sourceMention"] = j_str(source_mention) }
      Some(m)
    } else if has_offline {
      let m : Map[String, Json] = Map([])
      m["kind"] = j_str(machine_offline_kind)
      m["offline"] = offline_val.unwrap()
      if source_mention.length() > 0 { m["sourceMention"] = j_str(source_mention) }
      Some(m)
    } else if specialized {
      None
    } else {
      let m : Map[String, Json] = Map([])
      m["kind"] = j_str(launch_rejection_kind)
      m["code"] = j_str(code)
      if source_mention.length() > 0 { m["sourceMention"] = j_str(source_mention) }
      Some(m)
    }
    ordered.push((notice_body, source_mention, meta))
  }
  let issued : Map[String, Bool] = Map([])
  let out : Array[Json] = []
  for entry in ordered {
    let (body, source_mention, meta) = entry
    let disambiguate = if issued.contains(body) && source_mention.length() > 0 { source_mention } else { "" }
    issued[body] = true
    let row : Map[String, Json] = Map([])
    row["sourceMessageId"] = j_str(message_id)
    row["body"] = j_str(body)
    if disambiguate.length() > 0 { row["receiptTarget"] = j_str(disambiguate) }
    if sender_kind != "system" { row["replyToMessageId"] = j_str(message_id) }
    match meta { Some(m) => row["metadata"] = j_obj(m); None => () }
    out.push(j_obj(row))
  }
  to_json_str(j_arr(out))
}

///|
pub fn post_commit_plan_launch_gate_json(input_json : String) -> String {
  let inp = parse_json_obj(input_json).unwrap_or(Map([]))
  let refused = json_str_opt(inp, "refused").unwrap_or("")
  if json_bool_or(inp, "hasStop", false) ||
    json_bool_or(inp, "hasInterrupt", false) ||
    json_bool_or(inp, "hasBlockRevision", false) ||
    json_num_opt(inp, "controlsLen").unwrap_or(0.0) > 0.0 ||
    json_bool_or(inp, "collabWholeMessage", false) ||
    refused == "message_too_long" ||
    refused == "retired_control_syntax" {
    let out : Map[String, Json] = Map([])
    out["action"] = j_str("skip")
    return to_json_str(j_obj(out))
  }
  let lifecycle_count = json_num_opt(inp, "lifecycleCount").unwrap_or(0.0)
  let launches_len = json_num_opt(inp, "launchesLen").unwrap_or(0.0)
  let rem_inst = json_num_opt(inp, "remainingInstanceMentions").unwrap_or(0.0)
  if lifecycle_count > 0.0 && launches_len == 0.0 && rem_inst == 0.0 {
    let out : Map[String, Json] = Map([])
    out["action"] = j_str("skip")
    return to_json_str(j_obj(out))
  }
  if json_bool_or(inp, "hasRetiredLaunch", false) {
    let out : Map[String, Json] = Map([])
    out["action"] = j_str("retired_notice")
    return to_json_str(j_obj(out))
  }
  let direct_mention = json_bool_or(inp, "directMention", false)
  let sender_kind = json_str_opt(inp, "senderKind").unwrap_or("")
  let seq = json_num_opt(inp, "sequence").unwrap_or(-1.0)
  if !direct_mention && sender_kind != "user" && seq != 1.0 {
    let out : Map[String, Json] = Map([])
    out["action"] = j_str("skip")
    return to_json_str(j_obj(out))
  }
  let out : Map[String, Json] = Map([])
  out["action"] = j_str("proceed")
  out["recordCommitStage"] = j_bool(lifecycle_count == 0.0)
  out["runRegistration"] = j_bool(direct_mention || json_bool_or(inp, "hasInvocationSelections", true))
  to_json_str(j_obj(out))
}

///|
pub fn post_commit_plan_resting_wake_json(
  wakes_resting : Bool,
  has_work_target : Bool,
  work_target_mode : String,
  target_instance_id : String,
  message_id : String,
) -> String {
  if !wakes_resting {
    let out : Map[String, Json] = Map([])
    out["wake"] = j_bool(false)
    return to_json_str(j_obj(out))
  }
  let should_all = !has_work_target || work_target_mode == "all_live"
  let should_one = has_work_target && work_target_mode == "resting" && target_instance_id.length() > 0
  if !should_all && !should_one {
    let out : Map[String, Json] = Map([])
    out["wake"] = j_bool(false)
    return to_json_str(j_obj(out))
  }
  let cmd_raw = "resting-wake:" + message_id
  let cmd_id = if cmd_raw.length() > 200 { slice_str(cmd_raw, 0, 200) } else { cmd_raw }
  let out : Map[String, Json] = Map([])
  out["wake"] = j_bool(true)
  out["commandId"] = j_str(cmd_id)
  if should_one { out["targetInstanceId"] = j_str(target_instance_id) }
  to_json_str(j_obj(out))
}

///|
pub fn post_commit_plan_post_launch_fallback_json(input_json : String) -> String {
  let inp = parse_json_obj(input_json).unwrap_or(Map([]))
  let sel_count = json_num_opt(inp, "selectionCount").unwrap_or(0.0)
  let direct = json_bool_or(inp, "directMention", false)
  let voice = json_bool_or(inp, "voiceHandoff", false)
  if sel_count > 0.0 || direct || voice {
    let out : Map[String, Json] = Map([])
    out["earlyReturn"] = j_bool(true)
    out["returnValue"] = j_bool(sel_count > 0.0)
    return to_json_str(j_obj(out))
  }
  let has_seq = json_bool_or(inp, "hasSequence", false)
  let seq = json_num_opt(inp, "sequence").unwrap_or(0.0)
  let sender_kind = json_str_opt(inp, "senderKind").unwrap_or("")
  let has_connector = json_bool_or(inp, "hasConnector", false)
  let check_welcome = (!has_seq || seq != 1.0) && sender_kind == "user" && !has_connector
  let wt_mode = json_str_opt(inp, "workTargetMode").unwrap_or("none")
  let auto_summon = !json_bool_or(inp, "skipFirstMessageAutoStart", false) &&
    (!has_seq || seq <= 5.0) &&
    wt_mode == "none" &&
    json_bool_or(inp, "isAutoSummonCandidate", false)
  let ask_action = sender_kind == "user" && !has_connector
  let out : Map[String, Json] = Map([])
  out["earlyReturn"] = j_bool(false)
  out["checkWelcome"] = j_bool(check_welcome)
  out["autoSummon"] = j_bool(auto_summon)
  out["askAction"] = j_bool(ask_action)
  to_json_str(j_obj(out))
}

///|
pub fn post_commit_build_norn_refusal_wake_json(
  message_id : String,
  committed_at : String,
  sender_kind : String,
  sender_instance_id : String,
  requester_key : String,
) -> String {
  if sender_kind != "agent" || sender_instance_id.length() == 0 {
    let out : Map[String, Json] = Map([])
    out["wake"] = j_bool(false)
    return to_json_str(j_obj(out))
  }
  let suffix = if committed_at.length() > 0 { ":" + committed_at } else { "" }
  let raw_key = "norn-start-refused:" + message_id + suffix
  let key = if raw_key.length() > 200 { slice_str(raw_key, 0, 200) } else { raw_key }
  let end_wake : Map[String, Json] = Map([])
  end_wake["version"] = j_int(1)
  end_wake["sourceMessageId"] = j_str(message_id)
  end_wake["kind"] = j_str("start_refused")
  let meta : Map[String, Json] = Map([])
  meta["xmatrixProvenance"] = j_str("system_fact")
  meta["xmatrixSystemNotice"] = j_bool(true)
  meta[requester_key] = j_str(sender_instance_id)
  meta["xmatrixNornEndWake"] = j_obj(end_wake)
  let out : Map[String, Json] = Map([])
  out["wake"] = j_bool(true)
  out["key"] = j_str(key)
  out["metadata"] = j_obj(meta)
  to_json_str(j_obj(out))
}

///|
pub fn post_commit_build_first_summon_cmd_json(
  channel_id : String,
  message_id : String,
  summon_message_id : String,
  actor_user_id : String,
  harness : String,
  declaration : String,
) -> String {
  let decl_trimmed = trim_js(declaration)
  let body = if decl_trimmed.length() > 0 { decl_trimmed } else { "@" + harness }
  let raw_cmd = "first-message-summon:" + message_id
  let cmd_id = if raw_cmd.length() > 200 { slice_str(raw_cmd, 0, 200) } else { raw_cmd }
  let principal : Map[String, Json] = Map([])
  principal["kind"] = j_str("user")
  principal["id"] = j_str(actor_user_id)
  let cmd : Map[String, Json] = Map([])
  cmd["commandId"] = j_str(cmd_id)
  cmd["messageId"] = j_str(summon_message_id)
  cmd["channelId"] = j_str(channel_id)
  cmd["body"] = j_str(body)
  cmd["principal"] = j_obj(principal)
  cmd["launch"] = j_bool(true)
  cmd["afterMessageId"] = j_str(message_id)
  let out : Map[String, Json] = Map([])
  out["body"] = j_str(body)
  out["command"] = j_obj(cmd)
  to_json_str(j_obj(out))
}

///|
pub fn post_commit_diff_string_arrays_json(prev_json : String, next_json : String) -> String {
  let prev_set : Map[String, Bool] = Map([])
  for item in parse_json_arr(prev_json).unwrap_or([]) {
    match item { Json::String(s) => prev_set[s] = true; _ => () }
  }
  let added : Array[Json] = []
  for item in parse_json_arr(next_json).unwrap_or([]) {
    match item {
      Json::String(s) if !prev_set.contains(s) => added.push(j_str(s))
      _ => ()
    }
  }
  to_json_str(j_arr(added))
}

///|
pub fn post_commit_plan_message_dispatch_json(input_json : String) -> String {
  let inp = parse_json_obj(input_json).unwrap_or(Map([]))
  let out : Map[String, Json] = Map([])
  if json_bool_or(inp, "voiceHandoff", false) {
    out["mode"] = j_str("voice")
    return to_json_str(j_obj(out))
  }
  let mk = json_str_opt(inp, "messageKind").unwrap_or("")
  if mk.length() > 0 && mk != "xmatrix.message.text" {
    out["mode"] = j_str("skip")
    return to_json_str(j_obj(out))
  }
  let sender_kind = json_str_opt(inp, "senderKind").unwrap_or("")
  let has_seq = json_bool_or(inp, "hasSequence", false)
  let seq = json_num_opt(inp, "sequence").unwrap_or(0.0)
  let page_refs_len = json_num_opt(inp, "pageRefsLen").unwrap_or(0.0)
  let has_block_rev = json_bool_or(inp, "hasBlockRevision", false)
  let about_kind = post_commit_channel_about_event(has_seq, seq, json_bool_or(inp, "isFinalReply", false))
  out["mode"] = j_str("normal")
  out["firstReply"] = j_bool(sender_kind == "agent" && json_str_opt(inp, "senderRunId").unwrap_or("").length() > 0)
  out["linkPageRefs"] = j_bool(page_refs_len > 0.0)
  out["attachPage"] = j_bool(page_refs_len == 0.0 && sender_kind == "user" && has_seq && seq <= 3.0)
  out["crossChannelReply"] = j_bool(json_bool_or(inp, "hasReplyOrigin", false))
  out["runConnector"] = j_bool(sender_kind != "system" && !has_block_rev && json_bool_or(inp, "hasConnectorCommands", false))
  out["blockRevision"] = j_bool(has_block_rev)
  out["nornRun"] = j_bool(json_bool_or(inp, "hasNornRun", false))
  out["aboutKind"] = j_str(about_kind)
  out["nameDiscussion"] = j_bool(about_kind.length() > 0 && has_seq && seq == 1.0)
  out["retiredControl"] = j_bool(json_str_opt(inp, "refused").unwrap_or("") == "retired_control_syntax")
  out["retiredControlReply"] = j_bool(sender_kind != "system")
  out["inlineCollab"] = j_bool(sender_kind == "user" && json_str_opt(inp, "actorUserId").unwrap_or("").length() > 0 && json_num_opt(inp, "collabBlocksLen").unwrap_or(0.0) > 0.0)
  to_json_str(j_obj(out))
}

///|
pub fn post_commit_plan_edit_dispatch_json(input_json : String) -> String {
  let inp = parse_json_obj(input_json).unwrap_or(Map([]))
  let msg_id = json_str_opt(inp, "messageId").unwrap_or("")
  let edited_at = json_str_opt(inp, "editedAt").unwrap_or("")
  let has_rej = json_bool_or(inp, "hasLaunchRejections", false)
  let out : Map[String, Json] = Map([])
  out["launchRejections"] = j_bool(has_rej)
  out["inlineCollab"] = j_bool(json_num_opt(inp, "prevCollabLen").unwrap_or(0.0) > 0.0 || json_num_opt(inp, "nextCollabLen").unwrap_or(0.0) > 0.0)
  out["editRequestId"] = j_str("edit:" + msg_id + ":" + edited_at)
  out["birthplace"] = j_bool(json_bool_or(inp, "hasBirthplace", false))
  out["birthplaceRequestId"] = j_str("birthplace-edit:" + msg_id + ":" + edited_at)
  out["nornSync"] = j_bool(json_bool_or(inp, "nextNorn", false) || json_bool_or(inp, "prevNorn", false))
  out["retiredControl"] = j_bool(json_str_opt(inp, "nextRefused").unwrap_or("") == "retired_control_syntax" && json_str_opt(inp, "prevRefused").unwrap_or("") != "retired_control_syntax")
  out["autoSummon"] = j_bool(!has_rej && json_num_opt(inp, "wokenCount").unwrap_or(0.0) == 0.0 && json_num_opt(inp, "summonMentionsLen").unwrap_or(0.0) == 0.0 && json_bool_or(inp, "isAutoSummonCandidate", false))
  to_json_str(j_obj(out))
}
