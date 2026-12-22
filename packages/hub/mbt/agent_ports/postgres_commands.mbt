///|
/// Effect-as-Data command & payload builders for `PostgresAgentInstancePort`.
/// Every pure command construction, validation, envelope check, and recovery
/// decision lives here; TS executes only the returned effect payloads against PG/DO.

///|
#export_name("buildBlockStreamOpenPlanJson")
pub fn build_block_stream_open_plan_json(
  reg : BlockStreamRegistry,
  session_json : String,
  parsed_json : String,
  now_ms : Double,
) -> String {
  let sess = parse_json_obj(session_json).unwrap_or(Map([]))
  let principal = json_get_obj(sess, "principal").unwrap_or(Map([]))
  let run = json_get_obj(sess, "run").unwrap_or(Map([]))
  let pres = json_get_obj(sess, "presentation").unwrap_or(Map([]))
  let parsed = parse_json_obj(parsed_json).unwrap_or(Map([]))
  let instance_id = json_get_str(run, "instanceId").unwrap_or("")
  let agent_id = json_get_str(principal, "agentId").unwrap_or("")
  let agent_name = json_get_str(principal, "agentName").unwrap_or("")
  let owner_user_id = json_get_str(principal, "ownerUserId").unwrap_or("")
  let space_id = json_get_str(principal, "spaceId").unwrap_or("")
  let channel_inst_id = json_get_str(run, "channelInstanceId").unwrap_or("")
  let channel_id = json_get_str(parsed, "channelId").unwrap_or("")
  let block_id = json_get_str(parsed, "blockId").unwrap_or("")
  let mode = json_get_str(parsed, "mode").unwrap_or("create")
  let author_label = agent_stream_author_label(agent_name, channel_inst_id)
  let sender_str = build_agent_stream_sender_json(
    agent_id,
    agent_name,
    owner_user_id,
    instance_id,
    channel_inst_id,
    json_get_str(pres, "gitBranch").unwrap_or(""),
    json_get_str(pres, "model").unwrap_or(""),
    json_get_str(pres, "effort").unwrap_or(""),
  )
  let sender_val = parse_json_safe(sender_str).unwrap_or(json_obj(Map([])))
  let prep = block_stream_prepare_open(reg, instance_id, block_id, mode, now_ms)
  let stream_principal : Map[String, Json] = Map([])
  stream_principal["kind"] = json_str("agent")
  stream_principal["id"] = json_str(agent_id)
  stream_principal["agentSpaceId"] = json_str(space_id)
  stream_principal["label"] = json_str(author_label)
  stream_principal["actorSnapshot"] = sender_val
  let req : Map[String, Json] = Map([])
  req["channelId"] = json_str(channel_id)
  req["blockId"] = json_str(block_id)
  req["ownerId"] = json_str(instance_id)
  req["authorLabel"] = json_str(author_label)
  req["mode"] = json_str(mode)
  match parsed.get("initialText") {
    Some(String(s)) => req["initialText"] = json_str(s)
    _ => ()
  }
  match parsed.get("baseBody") {
    Some(String(s)) => req["baseBody"] = json_str(s)
    _ => ()
  }
  match parsed.get("expectedEntityVersion") {
    Some(Number(n, ..)) => req["expectedEntityVersion"] = json_num(n)
    _ => ()
  }
  match parsed.get("placement") {
    Some(Object(p)) => req["placement"] = json_obj(p)
    _ => ()
  }
  if mode == "create" {
    req["from"] = sender_val
    req["since"] = json_num(prep.since)
  }
  if prep.minLiveRev > 0 {
    req["minLiveRev"] = json_int(prep.minLiveRev)
  }
  req["principal"] = json_obj(stream_principal)
  let out : Map[String, Json] = Map([])
  out["openRequest"] = json_obj(req)
  out["authorLabel"] = json_str(author_label)
  out["senderJson"] = json_str(if mode == "create" { sender_str } else { "" })
  out["principalJson"] = json_str(json_stringify(json_obj(stream_principal)))
  out["hasSince"] = json_bool(prep.hasSince)
  out["since"] = json_num(prep.since)
  out["minLiveRev"] = json_int(prep.minLiveRev)
  json_stringify(json_obj(out))
}

///|
#export_name("buildBlockStreamReopenRequestJson")
pub fn build_block_stream_reopen_request_json(
  owner_id : String,
  channel_id : String,
  block_id : String,
  author_label : String,
  mode : String,
  initial_text : String,
  has_initial_seq : Bool,
  initial_seq : Int,
  has_base_body : Bool,
  base_body : String,
  has_expected_ver : Bool,
  expected_ver : Int,
  placement_json : String,
  from_json : String,
  has_since : Bool,
  since : Double,
  min_live_rev : Int,
  principal_json : String,
) -> String {
  let req : Map[String, Json] = Map([])
  req["channelId"] = json_str(channel_id)
  req["blockId"] = json_str(block_id)
  req["ownerId"] = json_str(owner_id)
  req["authorLabel"] = json_str(author_label)
  req["mode"] = json_str(mode)
  req["initialText"] = json_str(initial_text)
  map_set_opt_int(req, "initialSeq", has_initial_seq, initial_seq)
  if has_base_body {
    req["baseBody"] = json_str(base_body)
  }
  map_set_opt_int(req, "expectedEntityVersion", has_expected_ver, expected_ver)
  if placement_json.length() > 0 {
    match parse_json_safe(placement_json) {
      Some(v) => req["placement"] = v
      None => ()
    }
  }
  if from_json.length() > 0 {
    match parse_json_safe(from_json) {
      Some(v) => req["from"] = v
      None => ()
    }
  }
  map_set_opt_num(req, "since", has_since, since)
  if min_live_rev > 0 {
    req["minLiveRev"] = json_int(min_live_rev)
  }
  if principal_json.length() > 0 {
    match parse_json_safe(principal_json) {
      Some(v) => req["principal"] = v
      None => ()
    }
  }
  json_stringify(json_obj(req))
}

///|
#export_name("buildBlockStreamClosePayloadJson")
pub fn build_block_stream_close_payload_json(
  session_json : String,
  parsed_json : String,
  presentation_snapshot_json : String,
  app_metadata_json : String,
  create_command_id : String,
  edit_command_id : String,
) -> String {
  let sess = parse_json_obj(session_json).unwrap_or(Map([]))
  let principal = json_get_obj(sess, "principal").unwrap_or(Map([]))
  let run = json_get_obj(sess, "run").unwrap_or(Map([]))
  let pres = json_get_obj(sess, "presentation").unwrap_or(Map([]))
  let parsed = parse_json_obj(parsed_json).unwrap_or(Map([]))
  let agent_id = json_get_str(principal, "agentId").unwrap_or("")
  let agent_name = json_get_str(principal, "agentName").unwrap_or("")
  let owner_user_id = json_get_str(principal, "ownerUserId").unwrap_or("")
  let space_id = json_get_str(principal, "spaceId").unwrap_or("")
  let run_id = json_get_str(principal, "runId").unwrap_or("")
  let execution_key = json_get_str(principal, "executionKey").unwrap_or("")
  let instance_id = json_get_str(run, "instanceId").unwrap_or("")
  let channel_inst_id = json_get_str(run, "channelInstanceId").unwrap_or("")
  let channel_id = json_get_str(parsed, "channelId").unwrap_or("")
  let block_id = json_get_str(parsed, "blockId").unwrap_or("")
  let sender_str = build_agent_stream_sender_json(
    agent_id,
    agent_name,
    owner_user_id,
    instance_id,
    channel_inst_id,
    json_get_str(pres, "gitBranch").unwrap_or(""),
    json_get_str(pres, "model").unwrap_or(""),
    json_get_str(pres, "effort").unwrap_or(""),
  )
  let sender_map = parse_json_obj(sender_str).unwrap_or(Map([]))
  let snapshot_map : Map[String, Json] = Map([])
  for k, v in sender_map {
    snapshot_map[k] = v
  }
  match parse_json_obj(presentation_snapshot_json) {
    Some(pm) =>
      for k, v in pm {
        snapshot_map[k] = v
      }
    None => ()
  }
  let write_proof : Map[String, Json] = Map([])
  write_proof["runId"] = json_str(run_id)
  write_proof["instanceId"] = json_str(instance_id)
  write_proof["executionKey"] = json_str(execution_key)
  let cmd_principal : Map[String, Json] = Map([])
  cmd_principal["kind"] = json_str("agent")
  cmd_principal["id"] = json_str(agent_id)
  cmd_principal["agentSpaceId"] = json_str(space_id)
  cmd_principal["writeProof"] = json_obj(write_proof)
  let run_proof : Map[String, Json] = Map([])
  run_proof["runId"] = json_str(run_id)
  run_proof["executionKey"] = json_str(execution_key)
  run_proof["instanceId"] = json_str(instance_id)
  let create_cmd : Map[String, Json] = Map([])
  create_cmd["commandId"] = json_str(create_command_id)
  create_cmd["messageId"] = json_str(block_id)
  create_cmd["channelId"] = json_str(channel_id)
  create_cmd["principal"] = json_obj(cmd_principal)
  create_cmd["agentRunProof"] = json_obj(run_proof)
  create_cmd["senderSnapshot"] = json_obj(snapshot_map)
  match parsed.get("finalReplyExecutionId") {
    Some(String(s)) => if s.length() > 0 { create_cmd["finalReplyExecutionId"] = json_str(s) }
    _ => ()
  }
  match parsed.get("readThroughSequence") {
    Some(Number(n, ..)) => create_cmd["readThroughSequence"] = json_num(n)
    _ => ()
  }
  match parsed.get("wait") {
    Some(True) => create_cmd["awaitsResponse"] = json_bool(true)
    Some(False) => create_cmd["awaitsResponse"] = json_bool(false)
    _ => ()
  }
  match parsed.get("launch") {
    Some(True) => create_cmd["launch"] = json_bool(true)
    Some(False) => create_cmd["launch"] = json_bool(false)
    _ => ()
  }
  match parsed.get("attachments") {
    Some(Array(a)) => create_cmd["attachments"] = json_arr(a)
    _ => ()
  }
  match parse_json_obj(app_metadata_json) {
    Some(am) =>
      if am.length() > 0 {
        let residual : Map[String, Json] = Map([])
        residual["appMetadata"] = json_obj(am)
        create_cmd["residual"] = json_obj(residual)
      }
    None => ()
  }
  let edit_cmd : Map[String, Json] = Map([])
  edit_cmd["commandId"] = json_str(edit_command_id)
  edit_cmd["messageId"] = json_str(block_id)
  edit_cmd["channelId"] = json_str(channel_id)
  edit_cmd["actorSnapshot"] = json_obj(snapshot_map)
  edit_cmd["principal"] = json_obj(cmd_principal)
  let close_payload : Map[String, Json] = Map([])
  close_payload["channelId"] = json_str(channel_id)
  close_payload["blockId"] = json_str(block_id)
  close_payload["ownerId"] = json_str(instance_id)
  match parsed.get("finalBody") {
    Some(String(s)) => close_payload["finalBody"] = json_str(s)
    _ => ()
  }
  close_payload["actorUserId"] = json_str(owner_user_id)
  close_payload["senderInstanceId"] = json_str(instance_id)
  close_payload["senderRunId"] = json_str(run_id)
  close_payload["fallbackSender"] = json_obj(sender_map)
  close_payload["createCommand"] = json_obj(create_cmd)
  close_payload["editCommand"] = json_obj(edit_cmd)
  json_stringify(json_obj(close_payload))
}

///|
#export_name("buildAppendAsRunCommandJson")
pub fn build_append_as_run_command_json(
  command_id : String,
  message_id : String,
  channel_id : String,
  body : String,
  message_kind : String,
  after_message_id : String,
  under_message_id : String,
  agent_id : String,
  run_id : String,
  execution_key : String,
  instance_id : String,
  sender_snapshot_json : String,
  residual_json : String,
  waits_on_user_ids : FixedArray[String],
) -> String {
  let out : Map[String, Json] = Map([])
  out["commandId"] = json_str(command_id)
  out["messageId"] = json_str(message_id)
  out["channelId"] = json_str(channel_id)
  out["body"] = json_str(body)
  map_set_nonempty_str(out, "messageKind", message_kind)
  map_set_nonempty_str(out, "afterMessageId", after_message_id)
  map_set_nonempty_str(out, "underMessageId", under_message_id)
  let principal : Map[String, Json] = Map([])
  principal["kind"] = json_str("agent")
  principal["id"] = json_str(agent_id)
  out["principal"] = json_obj(principal)
  let proof : Map[String, Json] = Map([])
  proof["runId"] = json_str(run_id)
  proof["executionKey"] = json_str(execution_key)
  proof["instanceId"] = json_str(instance_id)
  out["agentRunProof"] = json_obj(proof)
  out["senderSnapshot"] = parse_json_safe(sender_snapshot_json).unwrap_or(json_obj(Map([])))
  if residual_json.length() > 0 {
    match parse_json_obj(residual_json) {
      Some(r) => if r.length() > 0 { out["residual"] = json_obj(r) }
      None => ()
    }
  }
  if waits_on_user_ids.length() > 0 {
    let arr : Array[Json] = []
    for i = 0; i < waits_on_user_ids.length(); i = i + 1 {
      arr.push(json_str(waits_on_user_ids[i]))
    }
    out["waitsOnUserIds"] = json_arr(arr)
  }
  json_stringify(json_obj(out))
}

///|
#export_name("buildStallNoticePayloadsJson")
pub fn build_stall_notice_payloads_json(
  channel_id : String,
  instance_id : String,
  owner_user_id : String,
  notice_id : String,
  update_notice_id : String,
  update_command_id : String,
  append_command_id : String,
  address : String,
  body : String,
  since_millis : Double,
  last_since_millis : Double,
  minutes : Int,
  stalled_turns : Int,
  reply_to_message_id : String,
  sender_snapshot_json : String,
) -> String {
  let app_meta : Map[String, Json] = Map([])
  app_meta["source"] = json_str("turn_stalled")
  app_meta["instanceId"] = json_str(instance_id)
  app_meta["address"] = json_str(address)
  app_meta["stalledSinceMillis"] = json_num(since_millis)
  app_meta["stalledMinutes"] = json_int(minutes)
  app_meta["stalledTurns"] = json_int(stalled_turns)
  let principal : Map[String, Json] = Map([])
  principal["kind"] = json_str("user")
  principal["id"] = json_str(owner_user_id)
  let update_payload : Map[String, Json] = Map([])
  update_payload["commandId"] = json_str(update_command_id)
  update_payload["channelId"] = json_str(channel_id)
  update_payload["messageId"] = json_str(update_notice_id)
  update_payload["principal"] = json_obj(principal)
  update_payload["source"] = json_str("turn_stalled")
  update_payload["instanceId"] = json_str(instance_id)
  update_payload["body"] = json_str(body)
  update_payload["appMetadata"] = json_obj(app_meta)
  let append_meta : Map[String, Json] = Map([])
  append_meta["xmatrixProvenance"] = json_str("system_fact")
  append_meta["xmatrixSystemNotice"] = json_bool(true)
  for k, v in app_meta {
    append_meta[k] = v
  }
  let make_append = fn(include_reply : Bool) -> Json {
    let res : Map[String, Json] = Map([])
    if include_reply && reply_to_message_id.length() > 0 {
      res["replyToMessageId"] = json_str(reply_to_message_id)
    }
    res["appMetadata"] = json_obj(append_meta)
    let cmd : Map[String, Json] = Map([])
    cmd["commandId"] = json_str(append_command_id)
    cmd["messageId"] = json_str(notice_id)
    cmd["channelId"] = json_str(channel_id)
    cmd["body"] = json_str(body)
    cmd["messageKind"] = json_str("xmatrix.system.runtime-failure")
    cmd["principal"] = json_obj(principal)
    cmd["senderSnapshot"] = parse_json_safe(sender_snapshot_json).unwrap_or(json_obj(Map([])))
    cmd["residual"] = json_obj(res)
    json_obj(cmd)
  }
  let make_state = fn(id : String) -> Json {
    let st : Map[String, Json] = Map([])
    st["noticeId"] = json_str(id)
    st["channelId"] = json_str(channel_id)
    st["firstSinceMillis"] = json_num(since_millis)
    st["lastSinceMillis"] = json_num(last_since_millis)
    map_set_nonempty_str(st, "lastReplyToMessageId", reply_to_message_id)
    st["stalledTurns"] = json_int(stalled_turns)
    st["body"] = json_str(body)
    st["appMetadata"] = json_obj(app_meta)
    json_obj(st)
  }
  let out : Map[String, Json] = Map([])
  out["updatePayload"] = json_obj(update_payload)
  out["appendWithReply"] = make_append(true)
  out["appendWithoutReply"] = make_append(false)
  out["updatedStateJson"] = json_str(json_stringify(make_state(update_notice_id)))
  out["appendedStateJson"] = json_str(json_stringify(make_state(notice_id)))
  json_stringify(json_obj(out))
}

///|
#export_name("buildStallRecoveryCommandJson")
pub fn build_stall_recovery_command_json(
  state : PostgresPortState,
  instance_id : String,
  owner_user_id : String,
  command_id_prefix : String,
  recovered_at : String,
) -> String {
  let raw = postgres_port_state_take_stall_notice(state, instance_id)
  if raw.length() == 0 {
    return ""
  }
  let active = match parse_json_obj(raw) {
    Some(m) => m
    None => return ""
  }
  let body = json_get_str(active, "body").unwrap_or("")
  let app_meta = match json_get_obj(active, "appMetadata") {
    Some(m) => m
    None => return ""
  }
  if body.length() == 0 {
    return ""
  }
  let notice_id = json_get_str(active, "noticeId").unwrap_or("")
  let channel_id = json_get_str(active, "channelId").unwrap_or("")
  let next_meta : Map[String, Json] = Map([])
  for k, v in app_meta {
    next_meta[k] = v
  }
  next_meta["xmatrixStallRecoveredAt"] = json_str(recovered_at)
  let principal : Map[String, Json] = Map([])
  principal["kind"] = json_str("user")
  principal["id"] = json_str(owner_user_id)
  let out : Map[String, Json] = Map([])
  out["commandId"] = json_str(command_id_prefix)
  out["channelId"] = json_str(channel_id)
  out["messageId"] = json_str(notice_id)
  out["principal"] = json_obj(principal)
  out["source"] = json_str("turn_stalled")
  out["instanceId"] = json_str(instance_id)
  out["body"] = json_str(body)
  out["appMetadata"] = json_obj(next_meta)
  json_stringify(json_obj(out))
}

///|
#export_name("buildActivityAppendPayloadsJson")
pub fn build_activity_append_payloads_json(
  message_id : String,
  channel_id : String,
  activity_line : String,
  message_kind : String,
  provenance : String,
  activity_json : String,
  effective_after : String,
  explicit_under : String,
) -> String {
  let activity_val = parse_json_safe(activity_json).unwrap_or(json_obj(Map([])))
  let app_meta : Map[String, Json] = Map([])
  app_meta["xmatrixProvenance"] = json_str(provenance)
  app_meta["xmatrixActivity"] = activity_val
  let base_res : Map[String, Json] = Map([])
  base_res["appMetadata"] = json_obj(app_meta)
  map_set_nonempty_str(base_res, "afterMessageId", effective_after)
  let fallback_res : Map[String, Json] = Map([])
  fallback_res["appMetadata"] = json_obj(app_meta)
  let out : Map[String, Json] = Map([])
  out["messageId"] = json_str(message_id)
  out["channelId"] = json_str(channel_id)
  out["body"] = json_str(activity_line)
  out["messageKind"] = json_str(message_kind)
  out["baseResidualJson"] = json_str(json_stringify(json_obj(base_res)))
  out["fallbackResidualJson"] = json_str(json_stringify(json_obj(fallback_res)))
  map_set_nonempty_str(out, "afterMessageId", effective_after)
  map_set_nonempty_str(out, "underMessageId", explicit_under)
  json_stringify(json_obj(out))
}

///|
#export_name("buildAuthRunBindingJson")
pub fn build_auth_run_binding_json(
  run_json : String,
  metadata_json : String,
  instance_status : String,
  has_connection_version : Bool,
  connection_version : Int,
  has_refresh_seq : Bool,
  refresh_seq : Int,
  refresh_conn_version : Int,
  repo_ref : String,
  initial_join_since : String,
  initial_join_watermark_json : String,
) -> String {
  let val = parse_json_obj(run_json).unwrap_or(Map([]))
  let meta = parse_json_obj(metadata_json).unwrap_or(Map([]))
  let run_id = trim_js(
    match json_get_str(val, "runId") {
      Some(s) => s
      None => json_get_str(val, "id").unwrap_or("")
    },
  )
  let instance_id = trim_js(json_get_str(val, "instanceId").unwrap_or(""))
  let exec_key = trim_js(json_get_str(meta, "executionKey").unwrap_or(""))
  let channel_id = trim_js(json_get_str(val, "channelId").unwrap_or(""))
  let machine_id = trim_js(json_get_str(meta, "machineId").unwrap_or(""))
  let status = json_get_str(val, "status").unwrap_or("")
  let make_err = fn(kind : String, msg : String) -> String {
    let e : Map[String, Json] = Map([])
    e["ok"] = json_bool(false)
    e["errorKind"] = json_str(kind)
    e["errorMessage"] = json_str(msg)
    json_stringify(json_obj(e))
  }
  if run_id.length() == 0 {
    return make_err("required", "run.runId is required")
  }
  if instance_id.length() == 0 {
    return make_err("required", "run.instanceId is required")
  }
  if exec_key.length() == 0 {
    return make_err("required", "run.metadata.executionKey is required")
  }
  if channel_id.length() == 0 {
    return make_err("required", "run.channelId is required")
  }
  if machine_id.length() == 0 {
    return make_err("required", "run.metadata.machineId is required")
  }
  if !validate_live_run_status(status) {
    return make_err("client", "agent_run_not_live")
  }
  if !validate_live_instance_status(instance_status) {
    return make_err("client", "agent_instance_not_live")
  }
  let channel_inst_id = match val.get("channelInstanceId") {
    Some(String(s)) => trim_js(s)
    Some(Number(n, ..)) => trim_js(n.to_int().to_string())
    _ => ""
  }
  let cwd = match json_get_trimmed_nonempty(meta, "cwd") {
    Some(s) => s
    None => json_get_trimmed_nonempty(meta, "canonicalCwd").unwrap_or("")
  }
  let run_out : Map[String, Json] = Map([])
  run_out["runId"] = json_str(run_id)
  run_out["agentId"] = json_str(instance_id)
  run_out["instanceId"] = json_str(instance_id)
  run_out["executionKey"] = json_str(exec_key)
  run_out["channelId"] = json_str(channel_id)
  run_out["machineId"] = json_str(machine_id)
  run_out["hostId"] = json_str(json_get_str(meta, "hostId").unwrap_or(""))
  run_out["status"] = json_str(status)
  run_out["instanceStatus"] = json_str(instance_status)
  map_set_opt_int(run_out, "connectionVersion", has_connection_version, connection_version)
  if has_refresh_seq && has_connection_version && refresh_conn_version == connection_version {
    run_out["presenceSequence"] = json_int(refresh_seq)
  }
  map_set_nonempty_str(run_out, "channelInstanceId", channel_inst_id)
  map_set_nonempty_str(run_out, "cwd", cwd)
  map_set_nonempty_str(run_out, "repository", repo_ref)
  map_set_nonempty_str(run_out, "initialJoinSince", initial_join_since)
  if initial_join_watermark_json.length() > 0 {
    match parse_json_safe(initial_join_watermark_json) {
      Some(w) => run_out["initialJoinWatermark"] = w
      None => ()
    }
  }
  let out : Map[String, Json] = Map([])
  out["ok"] = json_bool(true)
  out["run"] = json_obj(run_out)
  json_stringify(json_obj(out))
}

///|
#export_name("buildHistoryObservableEventJson")
pub fn build_history_observable_event_json(
  event_id : String,
  owner_user_id : String,
  agent_id : String,
  agent_name : String,
  channel_id : String,
  metadata_json : String,
  timestamp : String,
) -> String {
  let ev : Map[String, Json] = Map([])
  ev["id"] = json_str(event_id)
  ev["type"] = json_str("channel_history_replayed")
  ev["workspaceUserId"] = json_str(owner_user_id)
  ev["agentId"] = json_str(agent_id)
  ev["agentName"] = json_str(agent_name)
  ev["channelId"] = json_str(channel_id)
  ev["metadata"] = parse_json_safe(metadata_json).unwrap_or(json_obj(Map([])))
  ev["timestamp"] = json_str(timestamp)
  let body : Map[String, Json] = Map([])
  body["userId"] = json_str(owner_user_id)
  body["event"] = json_obj(ev)
  json_stringify(json_obj(body))
}

///|
#export_name("buildParameterControlResultEntryJson")
pub fn build_parameter_control_result_entry_json(
  channel_id : String,
  space_id : String,
  source_message_id : String,
  instance_id : String,
  notice_text : String,
) -> String {
  let note : Map[String, Json] = Map([])
  note["text"] = json_str(notice_text)
  note["code"] = json_str("parameter_control")
  let entry : Map[String, Json] = Map([])
  entry["note"] = json_obj(note)
  let out : Map[String, Json] = Map([])
  out["channelId"] = json_str(channel_id)
  out["spaceId"] = json_str(space_id)
  out["messageId"] = json_str(trim_js(source_message_id))
  out["key"] = json_str(truncate_str("parameter-control:" + instance_id, 120))
  out["entry"] = json_obj(entry)
  json_stringify(json_obj(out))
}

///|
#export_name("buildWithdrawQuestionCommandJson")
pub fn build_withdraw_question_command_json(
  channel_id : String,
  card_message_id : String,
  instance_id : String,
  interrupted : Bool,
) -> String {
  let settlement : Map[String, Json] = Map([])
  settlement["state"] = json_str("cancelled")
  if interrupted {
    settlement["reason"] = json_str("interrupted")
  }
  let out : Map[String, Json] = Map([])
  out["channelId"] = json_str(channel_id)
  out["messageId"] = json_str(card_message_id)
  out["settlement"] = json_obj(settlement)
  out["askedByInstanceId"] = json_str(instance_id)
  json_stringify(json_obj(out))
}

///|
#export_name("buildUnregisterTransitionJson")
pub fn build_unregister_transition_json(
  command_id : String,
  actor_user_id : String,
  at : String,
  space_id : String,
  channel_id : String,
  instance_id : String,
  expected_version : Int,
  terminal : Bool,
) -> String {
  let out : Map[String, Json] = Map([])
  out["commandId"] = json_str(command_id)
  out["actorUserId"] = json_str(actor_user_id)
  out["at"] = json_str(at)
  out["kind"] = json_str("instance_transition")
  out["spaceId"] = json_str(space_id)
  out["channelId"] = json_str(channel_id)
  out["instanceId"] = json_str(instance_id)
  out["expectedVersion"] = json_int(expected_version)
  out["status"] = json_str("offline")
  out["terminal"] = json_bool(terminal)
  json_stringify(json_obj(out))
}
