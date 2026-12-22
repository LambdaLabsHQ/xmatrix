///|
#export_name("validateAppendSenderAndFinalReply")
pub fn validate_append_sender_and_final_reply(
  sender_kind : String,
  sender_id : String,
  principal_kind : String,
  principal_id : String,
  has_run_proof : Bool,
  final_reply_exec_id : String?,
) -> GateError {
  if sender_kind != "user" &&
    sender_kind != "agent" &&
    sender_kind != "app" &&
    sender_kind != "system" {
    return gate_err("invalid_command", 400, "senderKind is invalid")
  }
  match final_reply_exec_id {
    Some(fid) => {
      if !is_uuid_lower_36(fid) {
        return gate_err(
          "invalid_final_reply",
          400,
          "Final reply requires a canonical execution UUID",
        )
      }
      if !has_run_proof ||
        principal_kind != "agent" ||
        sender_kind != "agent" ||
        sender_id != principal_id {
        return gate_err(
          "final_reply_requires_run",
          403,
          "Final reply requires its authenticated Agent Run",
        )
      }
    }
    None => ()
  }
  gate_ok()
}

///|
#export_name("validateAppendAttentionTargetsJson")
pub fn validate_append_attention_targets_json(
  targets_json : String,
  max_targets : Int32,
) -> JsonGateResult {
  let arr = match parse_json_arr(targets_json) {
    Some(a) => a
    None => return jgate_ok("[]")
  }
  let seen : Map[String, String] = Map([])
  let order : Array[String] = []
  for item in arr {
    let m = match item {
      Object(o) => o
      _ =>
        return jgate_err(
          "invalid_attention_target",
          400,
          "Attention target is invalid",
        )
    }
    let subj = json_get_str(m, "subjectId").unwrap_or("")
    let kind = json_get_str(m, "kind").unwrap_or("")
    let valid_prefix = (str_starts_with(subj, "user:") && subj.length() > 5) ||
      (str_starts_with(subj, "agent:") && subj.length() > 6)
    if !valid_prefix || (kind != "mention" && kind != "broadcast") {
      return jgate_err(
        "invalid_attention_target",
        400,
        "Attention target is invalid",
      )
    }
    if !seen.contains(subj) {
      order.push(subj)
    }
    seen[subj] = kind
  }
  if order.length() > max_targets.to_int() {
    return jgate_err(
      "attention_target_limit_exceeded",
      400,
      "Attention targets exceed 1000",
    )
  }
  let out : Array[Json] = []
  for subj in order {
    out.push(jarr([jstr(subj), jstr(seen.get(subj).unwrap_or("mention"))]))
  }
  jgate_ok(jarr(out).stringify())
}

///|
#export_name("validateDingtalkEffectAppend")
pub fn validate_dingtalk_effect_append(
  principal_kind : String,
  sender_kind : String,
  sender_id : String,
  has_run_proof : Bool,
  has_final_reply : Bool,
  has_invocation_selections : Bool,
  has_attachments : Bool,
  has_reply_to : Bool,
  has_attention_targets : Bool,
  message_kind : String,
  message_id : String,
  command_id : String,
) -> GateError {
  if principal_kind != "user" ||
    sender_kind != "app" ||
    sender_id != "dingtalk" ||
    has_run_proof ||
    has_final_reply ||
    has_invocation_selections ||
    has_attachments ||
    has_reply_to ||
    has_attention_targets ||
    message_kind != "xmatrix.message.text" ||
    message_id != command_id {
    gate_err("invalid_command", 400, "Invalid DingTalk effect message")
  } else {
    gate_ok()
  }
}

///|
#export_name("checkSequenceReservation")
pub fn check_sequence_reservation(
  channel_id : String,
  res_channel_id : String?,
  res_sequence : Double,
  expected_sequence : Double,
  res_state : String?,
  res_fact_digest : String?,
  expected_record_digest : String,
) -> GateError {
  if res_channel_id != Some(channel_id) ||
    res_sequence != expected_sequence ||
    (res_state == Some("committed") && res_fact_digest != Some(expected_record_digest)) {
    gate_err(
      "message_sequence_reservation_invalid",
      409,
      "Message sequence reservation is unavailable",
    )
  } else {
    gate_ok()
  }
}

///|
pub(all) struct AgentAppendMembership {
  owner_is_member : Bool
  caller_may_launch : Bool
}

///|
#export_name("evaluateAgentAppendMembershipJson")
pub fn evaluate_agent_append_membership_json(
  members_json : String,
  owner_user_id : String,
  actor_user_id : String,
) -> AgentAppendMembership {
  let members = parse_json_arr(members_json).unwrap_or([])
  let mut owner_is_member = false
  let mut caller_may_launch = false
  for item in members {
    let m = match item {
      Object(o) => o
      _ => continue
    }
    let uid = json_as_str(m.get("user_id"))
    let role = json_as_str(m.get("role"))
    if uid == owner_user_id {
      owner_is_member = true
    }
    if uid == actor_user_id &&
      (role == "owner" ||
        role == "admin" ||
        role == "member" ||
        (role == "participant" && actor_user_id == owner_user_id)) {
      caller_may_launch = true
    }
  }
  { owner_is_member, caller_may_launch }
}

///|
pub(all) struct CrossChannelAgentDecision {
  ok : Bool
  code : String
  status : Int32
  message : String
  detail : String
}

///|
#export_name("validateCrossChannelAgentAppend")
pub fn validate_cross_channel_agent_append(
  key_space_id : String,
  space_id : String,
  has_execution_cancellation : Bool,
  source_agent_ok : Bool,
  source_owner_ok : Bool,
  target_agent_ok : Bool,
  target_owner_ok : Bool,
) -> CrossChannelAgentDecision {
  if key_space_id != space_id {
    return {
      ok: false,
      code: "agent_run_forbidden",
      status: 403,
      message: "agent_run_forbidden",
      detail: "cross_space",
    }
  }
  if has_execution_cancellation {
    return {
      ok: false,
      code: "agent_run_forbidden",
      status: 403,
      message: "agent_run_forbidden",
      detail: "execution_cancelled",
    }
  }
  if !source_agent_ok || !source_owner_ok || !target_agent_ok || !target_owner_ok {
    return {
      ok: false,
      code: "channel_not_found",
      status: 404,
      message: "channel_not_found",
      detail: "",
    }
  }
  { ok: true, code: "", status: 200, message: "", detail: "" }
}

///|
#export_name("canCertifyMessageAsk")
pub fn can_certify_message_ask(
  certify : Bool,
  sender_kind : String,
  message_kind : String,
  principal_kind : String,
  principal_id : String,
  sender_id : String,
  has_attention_body : Bool,
  attention_body : String,
  has_invocation_targets : Bool,
  has_user_attention : Bool,
  has_attachments : Bool,
) -> Bool {
  certify &&
  sender_kind == "user" &&
  message_kind == "xmatrix.message.text" &&
  principal_kind == "user" &&
  principal_id == sender_id &&
  has_attention_body &&
  !has_invocation_targets &&
  !has_user_attention &&
  (trim_js(attention_body).length() > 0 || has_attachments)
}

///|
#export_name("projectSenderIdentityRowJson")
pub fn project_sender_identity_row_json(
  kind : String,
  row_json : String,
  has_row : Bool,
) -> JsonGateResult {
  if !has_row {
    return jgate_err(
      "message_sender_unavailable",
      409,
      "Message sender is unavailable",
    )
  }
  let row = match parse_json_obj(row_json) {
    Some(o) => o
    None =>
      return jgate_err(
        "message_sender_unavailable",
        409,
        "Message sender is unavailable",
      )
  }
  let out : Map[String, Json] = Map([])
  if kind == "user" {
    out["kind"] = jstr("user")
    out["id"] = jstr(json_as_str(row.get("user_id")))
    out["email"] = norn_opt_str(row, "email")
    out["displayName"] = norn_opt_str(row, "display_name")
    out["avatarUrl"] = norn_opt_str(row, "avatar_url")
    out["version"] = jnum(json_as_num(row.get("version")).unwrap_or(0.0))
  } else {
    out["kind"] = jstr("agent")
    out["id"] = jstr(json_as_str(row.get("instance_id")))
    out["name"] = jstr(json_as_str(row.get("name")))
    out["runtime"] = jstr(json_as_str(row.get("runtime")))
    out["ownerUserId"] = jstr(json_as_str(row.get("owner_user_id")))
    out["ownerEmail"] = norn_opt_str(row, "owner_email")
    out["metadata"] = match row.get("metadata_json") {
      Some(Object(m)) => jobj(m)
      _ => jobj(Map([]))
    }
    out["version"] = jnum(json_as_num(row.get("version")).unwrap_or(0.0))
  }
  jgate_ok(jobj(out).stringify())
}

///|
#export_name("projectThreadRootRowJson")
pub fn project_thread_root_row_json(
  row_json : String,
  has_row : Bool,
  sent_at : String?,
  edited_at : String?,
) -> JsonGateResult {
  let unavail = fn() {
    jgate_err(
      "thread_root_unavailable",
      409,
      "Thread root is no longer a live supported message in the parent Channel",
    )
  }
  if !has_row {
    return unavail()
  }
  let row = match parse_json_obj(row_json) {
    Some(o) => o
    None => return unavail()
  }
  let recalled = match row.get("recalled_at") {
    None | Some(Null) => false
    _ => true
  }
  let author_kind = json_as_str(row.get("author_kind"))
  let msg_kind = json_is_truthy_str(row.get("message_kind"))
  if recalled || (author_kind != "user" && author_kind != "agent") || msg_kind is None {
    return unavail()
  }
  let out : Map[String, Json] = Map([])
  out["messageId"] = jstr(json_as_str(row.get("message_id")))
  out["channelId"] = jstr(json_as_str(row.get("channel_id")))
  out["sequence"] = jnum(json_as_num(row.get("timeline_sequence")).unwrap_or(0.0))
  out["authorKind"] = jstr(author_kind)
  out["authorId"] = jstr(json_as_str(row.get("author_id")))
  out["messageKind"] = jstr(msg_kind.unwrap_or(""))
  out["entityVersion"] = jnum(json_as_num(row.get("entity_version")).unwrap_or(0.0))
  out["sentAt"] = match sent_at {
    Some(s) => jstr(s)
    None => jnull()
  }
  match edited_at {
    Some(s) => out["editedAt"] = jstr(s)
    None => ()
  }
  out["payloadKind"] = row.get("payload_kind").unwrap_or(jnull())
  out["payloadSchemaVersion"] = row.get("payload_schema_version").unwrap_or(jnull())
  out["bodyHash"] = row.get("body_hash").unwrap_or(jnull())
  out["senderSnapshotDigest"] = row.get("sender_snapshot_digest").unwrap_or(jnull())
  out["recordDigest"] = row.get("record_digest").unwrap_or(jnull())
  out["recordEncodedBytes"] = match row.get("record_encoded_bytes") {
    None | Some(Null) => jnull()
    Some(v) => jnum(json_as_num(Some(v)).unwrap_or(0.0))
  }
  out["searchRankSeq"] = row.get("search_rank_sequence").unwrap_or(jnull())
  match json_is_truthy_str(row.get("payload_bundle_base64")) {
    Some(b) => out["payloadBundleBase64"] = jstr(b)
    None => ()
  }
  jgate_ok(jobj(out).stringify())
}

///|
#export_name("validateHttpAppendReceiptJson")
pub fn validate_http_append_receipt_json(
  row_json : String,
  space_id : String,
  channel_id : String,
  message_id : String,
  principal_id : String,
  has_run_proof : Bool,
  run_proof_instance_id : String?,
  expected_body_hash : String?,
  observed_at : String,
) -> JsonGateResult {
  let base_with_status = fn(status : String) -> JsonGateResult {
    let out : Map[String, Json] = Map([])
    out["schemaVersion"] = jnum(1.0)
    out["channelId"] = jstr(channel_id)
    out["messageId"] = jstr(message_id)
    out["observedAt"] = jstr(observed_at)
    out["status"] = jstr(status)
    jgate_ok(jobj(out).stringify())
  }
  let row = match parse_json_obj(row_json) {
    Some(o) => o
    None =>
      return jgate_err(
        "receipt_unavailable",
        503,
        "Message receipt could not be read",
        retryable=true,
      )
  }
  let receipt = match row.get("receipt") {
    None | Some(Null) =>
      return base_with_status(
        if json_get_bool(row, "message_exists") {
          "receipt_unavailable"
        } else {
          "not_found"
        },
      )
    Some(Object(o)) => o
    Some(_) => return base_with_status("receipt_unavailable")
  }
  let publication = match json_get_obj(row, "publication") {
    Some(o) => o
    None => return base_with_status("receipt_unavailable")
  }
  let sender = json_get_obj(receipt, "senderSnapshot").unwrap_or(Map([]))
  let sender_kind = json_get_str(sender, "kind").unwrap_or("")
  let sender_id = if sender_kind == "agent" {
    match json_get_str(sender, "agentId") {
      Some(s) => s
      None => json_get_str(sender, "identityId").unwrap_or("")
    }
  } else {
    json_get_str(sender, "userId").unwrap_or("")
  }
  let sender_instance_id = json_get_str(sender, "instanceId")
  if json_get_str(receipt, "channelId") != Some(channel_id) ||
    json_get_str(receipt, "messageId") != Some(message_id) ||
    json_get_str(receipt, "spaceId") != Some(space_id) ||
    (has_run_proof &&
      (sender_kind != "agent" ||
        sender_id != principal_id ||
        sender_instance_id != run_proof_instance_id)) {
    return base_with_status("receipt_unavailable")
  }
  let body_hash = json_get_str(receipt, "bodyHash").unwrap_or("")
  let seq = json_get_num(receipt, "sequence").unwrap_or(0.0)
  let pub_seq = json_as_num(publication.get("sequence")).unwrap_or(-1.0)
  if (sender_kind != "user" && sender_kind != "agent") ||
    sender_id.length() == 0 ||
    !is_hex_lower_n(body_hash, 64) ||
    !is_safe_int(seq) ||
    seq < 1.0 ||
    json_get_str(publication, "bodyHash") != Some(body_hash) ||
    pub_seq != seq ||
    json_get_str(publication, "senderKind") != Some(sender_kind) ||
    json_get_str(publication, "senderId") != Some(sender_id) {
    return base_with_status("receipt_unavailable")
  }
  match expected_body_hash {
    Some(ebh) =>
      if ebh != body_hash {
        return jgate_err(
          "idempotency_conflict",
          409,
          "This message id was committed with different content",
        )
      }
    None => ()
  }
  let sender_out : Map[String, Json] = Map([])
  sender_out["kind"] = jstr(sender_kind)
  sender_out["id"] = jstr(sender_id)
  match sender_instance_id {
    Some(iid) => sender_out["instanceId"] = jstr(iid)
    None => ()
  }
  let out : Map[String, Json] = Map([])
  out["schemaVersion"] = jnum(1.0)
  out["channelId"] = jstr(channel_id)
  out["messageId"] = jstr(message_id)
  out["observedAt"] = jstr(observed_at)
  out["status"] = jstr("committed")
  out["sequence"] = jnum(seq)
  out["bodyHash"] = jstr(body_hash)
  match json_get_str(receipt, "agentSendFingerprint") {
    Some(fp) =>
      if is_hex_lower_n(fp, 64) {
        out["agentSendFingerprint"] = jstr(fp)
      }
    None => ()
  }
  out["sender"] = jobj(sender_out)
  jgate_ok(jobj(out).stringify())
}

///|
#export_name("decideMoveMessagePrechecks")
pub fn decide_move_message_prechecks(
  message_id : String,
  target_id : String,
  mode : String,
  child_ids : FixedArray[String],
  has_resolved_parent : Bool,
) -> GateError {
  if target_id == message_id {
    return gate_err(
      "invalid_position_target",
      400,
      "Cannot move a block relative to itself",
    )
  }
  for cid in child_ids {
    if cid == target_id {
      return gate_err(
        "invalid_position_target",
        400,
        "Cannot move a block relative to one of its own child blocks",
      )
    }
  }
  if mode == "under" && child_ids.length() > 0 {
    return gate_err(
      "cannot_nest_parent_block",
      400,
      "Cannot move a block that has child blocks under another block (nesting is capped at one level); move it with after:<targetId> instead",
    )
  }
  if child_ids.length() > 0 && has_resolved_parent {
    return gate_err(
      "cannot_nest_parent_block",
      400,
      "Cannot move a block that has child blocks inside another block's children (nesting is capped at one level); move it with after:<topLevelBlockId> instead",
    )
  }
  gate_ok()
}

///|
#export_name("clampMessageMoveListLimit")
pub fn clamp_message_move_list_limit(limit : Double, has_limit : Bool) -> Int32 {
  let raw = if has_limit && limit == limit {
    limit.trunc().to_int()
  } else {
    50
  }
  if raw < 1 { 1 } else if raw > 200 { 200 } else { raw }
}
