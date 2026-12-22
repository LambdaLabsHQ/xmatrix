///|
/// Effect-as-Data planners for `index-routes-channel-messages.ts`.

///|
fn parse_anchor_id_value(val : Json?) -> (Bool, String?) {
  match val {
    None => (true, None)
    Some(String(s)) => {
      let t = trim_str(s)
      if t.length() > 0 && t.length() <= 300 {
        (true, Some(t))
      } else {
        (false, None)
      }
    }
    _ => (false, None)
  }
}

///|
fn validate_placement_anchors_map(
  obj : Map[String, Json],
  require_one : Bool,
) -> RoutePlan {
  let (after_ok, after_id) = parse_anchor_id_value(obj.get("afterMessageId"))
  if !after_ok {
    return plan_err(400, "afterMessageId must be a non-empty bounded string")
  }
  let (under_ok, under_id) = parse_anchor_id_value(obj.get("underMessageId"))
  if !under_ok {
    return plan_err(400, "underMessageId must be a non-empty bounded string")
  }
  if after_id != None && under_id != None {
    return plan_err(400, "afterMessageId and underMessageId cannot both be set")
  }
  if require_one && after_id == None && under_id == None {
    return plan_err(400, "Exactly one of afterMessageId or underMessageId is required")
  }
  let out : Map[String, Json] = Map([])
  match after_id {
    Some(s) => out.set("afterMessageId", Json::string(s))
    None => ()
  }
  match under_id {
    Some(s) => out.set("underMessageId", Json::string(s))
    None => ()
  }
  plan_ok_obj(out)
}

///|
#export_name("parsePlacementAnchorsJson")
pub fn parse_placement_anchors_json(
  body_json : String,
  require_one : Bool,
) -> RoutePlan {
  let obj = parse_json_obj(body_json).unwrap_or(Map([]))
  validate_placement_anchors_map(obj, require_one)
}

///|
fn parse_expected_entity_version_val(val : Json?) -> RoutePlan {
  match val {
    None | Some(Null) => plan_ok("{}")
    Some(String("")) => plan_ok("{}")
    Some(Number(n, ..)) =>
      if is_safe_int_d(n) && n >= 1.0 {
        let out : Map[String, Json] = Map([])
        out.set("value", Json::number(n))
        plan_ok_obj(out)
      } else {
        plan_err(400, "expectedEntityVersion must be a positive integer")
      }
    Some(String(s)) =>
      if is_positive_int_str(s) {
        match parse_nonneg_int_str(s) {
          Some(v) =>
            if v >= 1L {
              let out : Map[String, Json] = Map([])
              out.set("value", j_num_i64(v))
              plan_ok_obj(out)
            } else {
              plan_err(400, "expectedEntityVersion must be a positive integer")
            }
          None => plan_err(400, "expectedEntityVersion must be a positive integer")
        }
      } else {
        plan_err(400, "expectedEntityVersion must be a positive integer")
      }
    _ => plan_err(400, "expectedEntityVersion must be a positive integer")
  }
}

///|
#export_name("normalizeAppendMessageBody")
pub fn normalize_append_message_body(
  raw_body_json : String,
  is_document : Bool,
) -> RoutePlan {
  let raw = match parse_json_obj(raw_body_json) {
    Some(o) => o
    None => return plan_err(400, "Message request must be a JSON object")
  }
  let normalized : Map[String, Json] = Map([])
  if is_document {
    let op_id = match j_get_str(raw, "opId") {
      Some(s) =>
        if trim_str(s).length() > 0 {
          s
        } else {
          return plan_err(
            400,
            "Expected a document append with opId and insertText",
            code="invalid_request",
          )
        }
      None =>
        return plan_err(
          400,
          "Expected a document append with opId and insertText",
          code="invalid_request",
        )
    }
    let insert_text = match j_get_str(raw, "insertText") {
      Some(s) => s
      None =>
        return plan_err(
          400,
          "Expected a document append with opId and insertText",
          code="invalid_request",
        )
    }
    for
      forbidden in [
        "clientMessageId",
        "body",
        "afterMessageId",
        "underMessageId",
        "replyToMessageId",
      ] {
      if j_has(raw, forbidden) {
        return plan_err(
          400,
          "Expected a document append with opId and insertText",
          code="invalid_request",
        )
      }
    }
    for entry in raw {
      let (k, v) = entry
      if k != "opId" &&
        k != "insertText" &&
        k != "afterBlockId" &&
        k != "underBlockId" &&
        k != "replyToBlockId" {
        normalized.set(k, v)
      }
    }
    normalized.set("clientMessageId", Json::string(op_id))
    normalized.set("body", Json::string(insert_text))
    match raw.get("afterBlockId") {
      Some(v) => normalized.set("afterMessageId", v)
      None => ()
    }
    match raw.get("underBlockId") {
      Some(v) => normalized.set("underMessageId", v)
      None => ()
    }
    match raw.get("replyToBlockId") {
      Some(v) => normalized.set("replyToMessageId", v)
      None => ()
    }
  } else {
    for entry in raw {
      let (k, v) = entry
      normalized.set(k, v)
    }
  }

  let allowed = [
    "afterMessageId",
    "awaitsResponse",
    "invocationSelections",
    "finalReplyExecutionId",
    "appMentions",
    "launch",
    "attachments",
    "body",
    "clientMessageId",
    "fold",
    "voiceHandoff",
    "metadata",
    "readThroughSequence",
    "replyToMessageId",
    "senderAgentId",
    "senderAgentInstanceId",
    "senderAgentName",
    "senderExecutionKey",
    "senderRunId",
    "summonIntents",
    "underMessageId",
  ]
  let unexpected : Array[String] = []
  for entry in normalized {
    let (k, _) = entry
    let mut found = false
    for a in allowed {
      if k == a {
        found = true
        break
      }
    }
    if !found {
      unexpected.push(k)
    }
  }
  if unexpected.length() > 0 {
    return plan_err(
      400,
      "Message request contains unexpected fields: " +
      join_strings(unexpected, ", "),
    )
  }
  plan_ok_obj(normalized)
}

///|
#export_name("validateAppendMessageGuards")
pub fn validate_append_message_guards(
  body_json : String,
  has_principal : Bool,
) -> RoutePlan {
  let body = parse_json_obj(body_json).unwrap_or(Map([]))
  if j_has(body, "invocationSelections") {
    let has_sender_agent = j_get_str(body, "senderAgentId").unwrap_or("").length() > 0 ||
      j_get_str(body, "senderAgentInstanceId").unwrap_or("").length() > 0
    if has_principal || has_sender_agent {
      return plan_err(
        403,
        "Agent invocation selections require a Human caller",
        code="invocation_selection_forbidden",
      )
    }
  }
  if j_has(body, "launch") && j_get_bool(body, "launch") == None {
    return plan_err(400, "launch must be a boolean")
  }
  let launch = j_get_bool(body, "launch") == Some(true) || j_has(body, "summonIntents")
  if j_has(body, "awaitsResponse") && j_get_bool(body, "awaitsResponse") == None {
    return plan_err(400, "awaitsResponse must be a boolean")
  }
  let placement = validate_placement_anchors_map(body, false)
  if !placement.ok {
    return placement
  }
  if j_has(body, "finalReplyExecutionId") {
    if !has_principal {
      return plan_err(403, "Final reply requires an authenticated Agent Run")
    }
    match j_get_str(body, "finalReplyExecutionId") {
      Some(s) =>
        if !is_canonical_uuid(s) {
          return plan_err(400, "Final reply requires a canonical execution UUID")
        }
      None => return plan_err(400, "Final reply requires a canonical execution UUID")
    }
  }
  let out : Map[String, Json] = Map([])
  out.set("launch", Json::boolean(launch))
  match parse_json_obj(placement.payload_json) {
    Some(p) => {
      match p.get("afterMessageId") {
        Some(v) => out.set("afterMessageId", v)
        None => ()
      }
      match p.get("underMessageId") {
        Some(v) => out.set("underMessageId", v)
        None => ()
      }
    }
    None => ()
  }
  plan_ok_obj(out)
}

///|
#export_name("resolveAttributedAgentRun")
pub fn resolve_attributed_agent_run(
  run_json : String,
  body_agent_name : String,
  body_instance_id : String,
  body_run_id : String,
  body_exec_key : String,
) -> RoutePlan {
  let run = match parse_json_obj(run_json) {
    Some(o) => o
    None => return plan_err(403, "Sender identity does not match a live Agent run")
  }
  let inst_id = j_get_trimmed(run, "instanceId")
  if inst_id.length() == 0 {
    return plan_err(403, "Agent message requires its exact live Instance identity")
  }
  let body_inst = trim_str(body_instance_id)
  if body_inst.length() > 0 && body_inst != inst_id {
    return plan_err(403, "Sender identity does not match a live Agent run")
  }
  let meta = j_get_obj(run, "metadata").unwrap_or(Map([]))
  let name_body = trim_str(body_agent_name)
  let name_meta = j_get_trimmed(meta, "agentName")
  let agent_name = if name_body.length() > 0 {
    name_body
  } else if name_meta.length() > 0 {
    name_meta
  } else {
    inst_id
  }
  let out : Map[String, Json] = Map([])
  out.set("instanceId", Json::string(inst_id))
  out.set("agentId", Json::string(inst_id))
  out.set("agentName", Json::string(agent_name))
  out.set("runId", Json::string(trim_str(body_run_id)))
  out.set("executionKey", Json::string(trim_str(body_exec_key)))
  plan_ok_obj(out)
}

///|
#export_name("validateAgentAppendIdentity")
pub fn validate_agent_append_identity(
  has_principal : Bool,
  principal_instance_id : String,
  body_instance_id : String,
  has_attributed_agent : Bool,
  has_raw_say_marker : Bool,
) -> RoutePlan {
  let effective_inst = if has_principal {
    if principal_instance_id.length() > 0 {
      principal_instance_id
    } else {
      trim_str(body_instance_id)
    }
  } else {
    ""
  }
  if has_principal && effective_inst.length() == 0 {
    return plan_err(403, "Agent message requires its exact live Instance identity")
  }
  if (has_principal || has_attributed_agent) && has_raw_say_marker {
    return plan_err(
      400,
      "Refusing raw \u{27E6}say\u{27E7} reply markers in message body: write \u{27E6}say\u{27E7} \u{2026} \u{27E6}/say\u{27E7} directly in your output instead of passing markers to a send command.",
      code="raw_say_marker_in_message_body",
    )
  }
  let out : Map[String, Json] = Map([])
  out.set("agentInstanceId", Json::string(effective_inst))
  plan_ok_obj(out)
}

///|
#export_name("planSpaceFlowSubscription")
pub fn plan_space_flow_subscription(
  channel_id : String,
  has_forced_enabled : Bool,
  forced_enabled : Bool,
  body_json : String,
  default_source : String,
) -> RoutePlan {
  if channel_id.length() == 0 {
    return plan_err(400, "channelId is required", code="invalid_channel_id")
  }
  let body = parse_json_obj(body_json).unwrap_or(Map([]))
  let enabled = if has_forced_enabled {
    forced_enabled
  } else if !j_has(body, "enabled") {
    true
  } else {
    match j_get_bool(body, "enabled") {
      Some(b) => b
      None =>
        return plan_err(
          400,
          "enabled must be a boolean",
          code="invalid_space_flow_subscription",
        )
    }
  }
  let raw_source = to_ascii_lower(j_get_trimmed(body, "source"))
  let source = if raw_source.length() == 0 { default_source } else { raw_source }
  if source != "flows" && source != "pages" {
    return plan_err(
      400,
      "source must be flows or pages",
      code="invalid_space_flow_subscription",
    )
  }
  let action = if enabled { "subscribe" } else { "unsubscribe" }
  let out : Map[String, Json] = Map([])
  out.set("enabled", Json::boolean(enabled))
  out.set("source", Json::string(source))
  out.set("action", Json::string(action))
  out.set(
    "subscription",
    Json::string(if enabled { "subscribed" } else { "unsubscribed" }),
  )
  plan_ok_obj(out)
}

///|
#export_name("validateMessageEditBody")
pub fn validate_message_edit_body(
  body_json : String,
  principal_kind : String,
  has_raw_say_marker : Bool,
) -> RoutePlan {
  let body = parse_json_obj(body_json).unwrap_or(Map([]))
  match body.get("fold") {
    None | Some(Null) | Some(Object(_)) => ()
    _ => return plan_err(400, "fold must be an object or null")
  }
  let mut expected_ver : Int64? = None
  if j_has(body, "expectedEntityVersion") {
    match j_get_safe_int(body, "expectedEntityVersion") {
      Some(v) =>
        if v >= 1L {
          expected_ver = Some(v)
        } else {
          return plan_err(400, "expectedEntityVersion must be a positive integer")
        }
      None => return plan_err(400, "expectedEntityVersion must be a positive integer")
    }
  }
  if j_has(body, "voiceTranscript") {
    let valid_vt = principal_kind == "user" &&
      j_get_str(body, "voiceTranscript") != None &&
      !j_has(body, "body") &&
      !j_has(body, "invocationSelections") &&
      expected_ver != None
    if !valid_vt {
      return plan_err(400, "Invalid voice transcript checkpoint")
    }
  }
  if principal_kind == "agent" && has_raw_say_marker {
    return plan_err(
      400,
      "Refusing raw \u{27E6}say\u{27E7} reply markers in message body: write \u{27E6}say edit:<messageId>\u{27E7} \u{2026} \u{27E6}/say\u{27E7} directly in your output.",
      code="raw_say_marker_in_message_body",
    )
  }
  let out : Map[String, Json] = Map([])
  match expected_ver {
    Some(v) => out.set("expectedEntityVersion", j_num_i64(v))
    None => ()
  }
  let src_exec = j_get_trimmed(body, "sourceExecutionId")
  if src_exec.length() > 0 {
    out.set("sourceExecutionId", Json::string(sub_str(src_exec, 0, 300)))
  }
  plan_ok_obj(out)
}

///|
#export_name("shapeMessageEditContentJson")
pub fn shape_message_edit_content_json(
  payload_json : String,
  fallback_body : String,
) -> String {
  let payload = parse_json_obj(payload_json).unwrap_or(Map([]))
  let committed_body = match j_get_str(payload, "body") {
    Some(s) => s
    None => trim_str(fallback_body)
  }
  let content : Map[String, Json] = Map([])
  match payload.get("from") {
    Some(Null) | None => ()
    Some(v) => content.set("from", v)
  }
  match j_get_num(payload, "entityVersion") {
    Some(n) => content.set("entityVersion", Json::number(n))
    None => ()
  }
  for k in ["position", "parentMessageId"] {
    match j_get_str(payload, k) {
      Some(s) => content.set(k, Json::string(s))
      None => ()
    }
  }
  match payload.get("editedBy") {
    Some(Null) | None => ()
    Some(v) => content.set("editedBy", v)
  }
  for k in ["attachments", "wokenInstanceIds", "settledRecoveryOpIds"] {
    match j_get_arr(payload, k) {
      Some(a) => content.set(k, Json::array(a))
      None => ()
    }
  }
  content.set("body", Json::string(committed_body))
  let sent_at = match j_get_str(payload, "sentAt") {
    Some(s) => Json::string(s)
    None => payload.get("editedAt").unwrap_or(Json::null())
  }
  content.set("sentAt", sent_at)
  match payload.get("editedAt") {
    Some(v) => content.set("editedAt", v)
    None => ()
  }
  let out : Map[String, Json] = Map([])
  out.set("committedBody", Json::string(committed_body))
  out.set("content", Json::object(content))
  Json::object(out).stringify()
}

///|
#export_name("expandSettledOpIds")
pub fn expand_settled_op_ids(raw_params : FixedArray[String]) -> FixedArray[String] {
  let out : Array[String] = []
  for chunk in raw_params {
    for part in split_char(chunk, 0x2C) {
      let trimmed = trim_str(part)
      if trimmed.length() > 0 {
        out.push(trimmed)
      }
    }
  }
  FixedArray::from_array(out)
}

///|
#export_name("validateBlockYjsRequest")
pub fn validate_block_yjs_request(
  is_agent : Bool,
  body_json : String,
  expected_fragment : String,
) -> RoutePlan {
  if is_agent {
    return plan_err(
      403,
      "Agents edit channel blocks through PATCH /messages/:messageId",
      code="agent_yjs_forbidden",
    )
  }
  let body = parse_json_obj(body_json).unwrap_or(Map([]))
  if j_has(body, "document") && j_get_str(body, "document") != Some(expected_fragment) {
    return plan_err(
      409,
      "This block editor is out of date; reload to keep editing",
      code="channel_block_client_outdated",
    )
  }
  plan_ok("{}")
}

///|
#export_name("validateBlockYjsWsUpgrade")
pub fn validate_block_yjs_ws_upgrade(
  upgrade_header : String,
  protocol_header : String,
  prefix : String,
) -> RoutePlan {
  first_ws_subprotocol_ticket(
    upgrade_header,
    protocol_header,
    prefix,
    "Expected a channel block Yjs WebSocket",
  )
}

///|
#export_name("validateMoveMessageRequest")
pub fn validate_move_message_request(
  raw_body_json : String,
  query_expected_version : String,
  is_revert : Bool,
) -> RoutePlan {
  let parsed = parse_json_obj(raw_body_json)
  if !is_revert && parsed == None {
    return plan_err(400, "Move request must be a JSON object")
  }
  let body = parsed.unwrap_or(Map([]))
  let out : Map[String, Json] = Map([])
  if !is_revert {
    let placement = validate_placement_anchors_map(body, true)
    if !placement.ok {
      return placement
    }
    match parse_json_obj(placement.payload_json) {
      Some(p) => {
        match p.get("afterMessageId") {
          Some(v) => out.set("afterMessageId", v)
          None => ()
        }
        match p.get("underMessageId") {
          Some(v) => out.set("underMessageId", v)
          None => ()
        }
      }
      None => ()
    }
  }
  let ver_val = match body.get("expectedEntityVersion") {
    Some(v) => Some(v)
    None =>
      if query_expected_version.length() > 0 {
        Some(Json::string(query_expected_version))
      } else {
        None
      }
  }
  let ver_plan = parse_expected_entity_version_val(ver_val)
  if !ver_plan.ok {
    return ver_plan
  }
  match parse_json_obj(ver_plan.payload_json) {
    Some(v) =>
      match v.get("value") {
        Some(num) => out.set("expectedEntityVersion", num)
        None => ()
      }
    None => ()
  }
  plan_ok_obj(out)
}

///|
#export_name("validateDeleteMessageQuery")
pub fn validate_delete_message_query(
  permanent_param : String,
  expected_version_param : String,
) -> RoutePlan {
  let permanent = permanent_param == "true"
  let ver_plan = if expected_version_param.length() > 0 {
    parse_expected_entity_version_val(Some(Json::string(expected_version_param)))
  } else {
    plan_ok("{}")
  }
  if !ver_plan.ok {
    return ver_plan
  }
  let out : Map[String, Json] = Map([])
  out.set("permanent", Json::boolean(permanent))
  out.set(
    "commandKind",
    Json::string(if permanent { "delete-message" } else { "recall-message" }),
  )
  match parse_json_obj(ver_plan.payload_json) {
    Some(v) =>
      match v.get("value") {
        Some(num) => out.set("expectedEntityVersion", num)
        None => ()
      }
    None => ()
  }
  plan_ok_obj(out)
}

///|
#export_name("parsePositiveIntQuery")
pub fn parse_positive_int_query(raw : String) -> Int {
  match parse_int_prefix(raw) {
    Some(n) => if n >= 1 { n } else { 0 }
    None => 0
  }
}

///|
#export_name("buildAppendCommandJson")
pub fn build_append_command_json(input_json : String) -> String {
  let obj = parse_json_obj(input_json).unwrap_or(Map([]))
  let body = j_get_obj(obj, "body").unwrap_or(Map([]))
  let app_meta : Map[String, Json] = Map([])
  for k in ["callerMetadata", "voiceMetadata"] {
    match j_get_obj(obj, k) {
      Some(m) =>
        for entry in m {
          let (ek, ev) = entry
          app_meta.set(ek, ev)
        }
      None => ()
    }
  }
  if j_get_bool(obj, "transcript") == Some(true) {
    app_meta.set("xmatrixProvenance", Json::string("system_fact"))
  }
  match j_get_obj(obj, "normalizedFold") {
    Some(f) =>
      match j_get_str(obj, "foldMetadataKey") {
        Some(fk) => app_meta.set(fk, Json::object(f))
        None => ()
      }
    None => ()
  }
  match obj.get("mcpApplication") {
    Some(Null) | None => ()
    Some(v) => app_meta.set("xmatrixMcpApplication", v)
  }
  match j_get_arr(obj, "appMentions") {
    Some(a) => if a.length() > 0 { app_meta.set("appMentions", Json::array(a)) }
    None => ()
  }

  let residual : Map[String, Json] = Map([])
  match j_get_str(body, "replyToMessageId") {
    Some(r) => if r.length() > 0 { residual.set("replyToMessageId", Json::string(r)) }
    None => ()
  }
  match j_get_str(obj, "afterMessageId") {
    Some(a) => if a.length() > 0 { residual.set("afterMessageId", Json::string(a)) }
    None => ()
  }
  if app_meta.length() > 0 {
    residual.set("appMetadata", Json::object(app_meta))
  }

  let cmd : Map[String, Json] = Map([])
  for k in ["commandId", "messageId", "channelId", "messageBody", "appendPrincipal"] {
    match obj.get(k) {
      Some(v) =>
        cmd.set(
          if k == "messageBody" {
            "body"
          } else if k == "appendPrincipal" {
            "principal"
          } else {
            k
          },
          v,
        )
      None => ()
    }
  }
  match j_get_str(obj, "afterMessageId") {
    Some(a) => if a.length() > 0 { cmd.set("afterMessageId", Json::string(a)) }
    None => ()
  }
  match j_get_str(obj, "underMessageId") {
    Some(u) => if u.length() > 0 { cmd.set("underMessageId", Json::string(u)) }
    None => ()
  }
  match body.get("invocationSelections") {
    Some(v) => cmd.set("invocationSelections", v)
    None => ()
  }
  match obj.get("finalReplyVoiceAction") {
    Some(Null) | None => ()
    Some(v) => cmd.set("finalReplyVoiceAction", v)
  }
  match body.get("finalReplyExecutionId") {
    Some(v) => cmd.set("finalReplyExecutionId", v)
    None => ()
  }
  if j_get_bool(body, "awaitsResponse") == Some(true) {
    cmd.set("awaitsResponse", Json::boolean(true))
  }
  if j_get_bool(obj, "launch") == Some(true) {
    cmd.set("launch", Json::boolean(true))
  }
  match body.get("readThroughSequence") {
    Some(Number(n, ..)) => cmd.set("readThroughSequence", Json::number(n))
    _ => ()
  }
  match j_get_obj(obj, "principal") {
    Some(p) => {
      let agent_id = j_get_str(p, "agentId").unwrap_or("")
      let agent_name = j_get_str(p, "agentName").unwrap_or("")
      let owner_id = j_get_str(p, "ownerUserId").unwrap_or("")
      let inst_id = j_get_str(obj, "agentInstanceId").unwrap_or("")
      match j_get_obj(obj, "liveMessagePresentation") {
        Some(pres) => cmd.set("senderSnapshot", Json::object(pres))
        None => {
          let snap : Map[String, Json] = Map([])
          snap.set("identityId", Json::string(agent_id))
          snap.set("kind", Json::string("agent"))
          snap.set("agentId", Json::string(agent_id))
          snap.set("label", Json::string(agent_name))
          snap.set("name", Json::string(agent_name))
          snap.set("agentName", Json::string(agent_name))
          snap.set("email", Json::string(""))
          snap.set("userId", Json::string(owner_id))
          snap.set("instanceId", Json::string(inst_id))
          cmd.set("senderSnapshot", Json::object(snap))
        }
      }
      let proof : Map[String, Json] = Map([])
      proof.set("runId", p.get("runId").unwrap_or(Json::string("")))
      proof.set("executionKey", p.get("executionKey").unwrap_or(Json::string("")))
      proof.set("instanceId", Json::string(inst_id))
      cmd.set("agentRunProof", Json::object(proof))
    }
    None =>
      match j_get_obj(obj, "attributedAgent") {
        Some(a) => {
          let snap : Map[String, Json] = Map([])
          snap.set("identityId", a.get("agentId").unwrap_or(Json::string("")))
          snap.set("kind", Json::string("agent"))
          snap.set("agentId", a.get("agentId").unwrap_or(Json::string("")))
          snap.set("label", a.get("agentName").unwrap_or(Json::string("")))
          snap.set("name", a.get("agentName").unwrap_or(Json::string("")))
          snap.set("agentName", a.get("agentName").unwrap_or(Json::string("")))
          snap.set("userId", obj.get("authUserId").unwrap_or(Json::string("")))
          snap.set("email", obj.get("authUserEmail").unwrap_or(Json::string("")))
          snap.set("instanceId", a.get("instanceId").unwrap_or(Json::string("")))
          cmd.set("senderSnapshot", Json::object(snap))
        }
        None => {
          let uid = j_get_str(obj, "authUserId").unwrap_or("")
          let sname = j_get_str(obj, "senderName").unwrap_or("")
          let snap : Map[String, Json] = Map([])
          snap.set("identityId", Json::string("user:" + uid))
          snap.set("kind", Json::string("user"))
          snap.set("userId", Json::string(uid))
          snap.set("label", Json::string(sname))
          snap.set("name", Json::string(sname))
          snap.set("email", obj.get("authUserEmail").unwrap_or(Json::string("")))
          match j_get_str(obj, "avatarUrl") {
            Some(av) => snap.set("avatarUrl", Json::string(av))
            None => ()
          }
          cmd.set("senderSnapshot", Json::object(snap))
        }
      }
  }
  if residual.length() > 0 {
    cmd.set("residual", Json::object(residual))
  }
  match body.get("attachments") {
    Some(v) => cmd.set("attachments", v)
    None => ()
  }

  let out : Map[String, Json] = Map([])
  out.set("appMetadata", Json::object(app_meta))
  out.set("appendCommand", Json::object(cmd))
  Json::object(out).stringify()
}

///|
#export_name("buildAppendCommitPlanJson")
pub fn build_append_commit_plan_json(input_json : String) -> String {
  let obj = parse_json_obj(input_json).unwrap_or(Map([]))
  let committed = j_get_obj(obj, "committed").unwrap_or(Map([]))
  let body = j_get_obj(obj, "body").unwrap_or(Map([]))
  let app_meta = j_get_obj(obj, "appMetadata").unwrap_or(Map([]))
  let channel_id = j_get_str(obj, "channelId").unwrap_or("")
  let message_id = j_get_str(obj, "messageId").unwrap_or("")
  let msg_body = j_get_str(obj, "messageBody").unwrap_or("")
  let seq = j_get_num(committed, "sequence").unwrap_or(0.0)
  let sender_agent_id = j_get_str(obj, "senderAgentId").unwrap_or("")
  let sender_agent_name = j_get_str(obj, "senderAgentName").unwrap_or("")
  let auth_uid = j_get_str(obj, "authUserId").unwrap_or("")
  let auth_name = j_get_str(obj, "authUserName").unwrap_or("")
  let auth_email = j_get_str(obj, "authUserEmail").unwrap_or("")
  let actor_uid = j_get_str(obj, "actorUserId").unwrap_or("")

  let sender : Map[String, Json] = Map([])
  sender.set(
    "identityId",
    Json::string(if sender_agent_id.length() > 0 { sender_agent_id } else { "user:" + auth_uid }),
  )
  sender.set("kind", Json::string(if sender_agent_id.length() > 0 { "agent" } else { "user" }))
  sender.set(
    "label",
    Json::string(
      if sender_agent_name.length() > 0 {
        sender_agent_name
      } else if auth_name.length() > 0 {
        auth_name
      } else {
        auth_email
      },
    ),
  )
  sender.set("userId", Json::string(actor_uid))
  sender.set("email", Json::string(auth_email))

  let placement : Map[String, Json] = Map([])
  match j_get_str(committed, "position") {
    Some(p) => placement.set("position", Json::string(p))
    None => ()
  }
  match j_get_str(committed, "parentMessageId") {
    Some(p) => placement.set("parentMessageId", Json::string(p))
    None => ()
  }
  match j_get_str(obj, "afterMessageId") {
    Some(a) => if a.length() > 0 { placement.set("afterMessageId", Json::string(a)) }
    None => ()
  }

  let pub_ev = j_get_obj(obj, "publicationEvidence").unwrap_or(Map([]))
  let committed_sender = j_get_obj(obj, "committedSender")
  let committed_atts = j_get_arr(committed, "attachments")
  let has_atts = match committed_atts {
    Some(a) => a.length() > 0
    None => false
  }

  let live : Map[String, Json] = Map([])
  live.set("channelId", Json::string(channel_id))
  live.set("messageId", Json::string(message_id))
  live.set("sequence", Json::number(seq))
  for entry in placement {
    let (k, v) = entry
    live.set(k, v)
  }
  for entry in pub_ev {
    let (k, v) = entry
    live.set(k, v)
  }
  live.set("body", Json::string(msg_body))
  live.set(
    "from",
    match committed_sender {
      Some(cs) => Json::object(cs)
      None => Json::object(sender)
    },
  )
  match committed.get("committedAt") {
    Some(v) => live.set("sentAt", v)
    None => ()
  }
  live.set("clientMessageId", Json::string(message_id))
  match j_get_str(body, "replyToMessageId") {
    Some(r) => if r.length() > 0 { live.set("replyToMessageId", Json::string(r)) }
    None => ()
  }
  if app_meta.length() > 0 {
    live.set("metadata", Json::object(app_meta))
  }
  if has_atts {
    match committed_atts {
      Some(a) => live.set("attachments", Json::array(a))
      None => ()
    }
  }

  let post : Map[String, Json] = Map([])
  post.set("channelId", Json::string(channel_id))
  post.set("messageId", Json::string(message_id))
  post.set("body", Json::string(msg_body))
  post.set("actorUserId", Json::string(actor_uid))
  post.set("senderKind", obj.get("senderKind").unwrap_or(Json::string("user")))
  post.set("senderId", obj.get("senderId").unwrap_or(Json::string("")))
  match j_get_str(obj, "senderInstanceId") {
    Some(s) => if s.length() > 0 { post.set("senderInstanceId", Json::string(s)) }
    None => ()
  }
  post.set("committedAt", obj.get("postCommitAt").unwrap_or(Json::string("")))
  match j_get_str(obj, "senderRunId") {
    Some(s) => if s.length() > 0 { post.set("senderRunId", Json::string(s)) }
    None => ()
  }
  post.set("sequence", Json::number(seq))
  let is_voice = j_get_bool(obj, "isVoice") == Some(true)
  if j_get_bool(body, "launch") == Some(false) || is_voice {
    post.set("skipFirstMessageAutoStart", Json::boolean(true))
  }
  if is_voice {
    post.set("voiceHandoff", Json::boolean(true))
  }
  if j_get_bool(committed, "reused") != Some(true) && !j_has(body, "invocationSelections") {
    post.set("hasInvocationSelections", Json::boolean(false))
  }
  if has_atts {
    match committed_atts {
      Some(a) => post.set("attachments", Json::array(a))
      None => ()
    }
  }
  match obj.get("replyOrigin") {
    Some(Null) | None => ()
    Some(v) => post.set("replyOrigin", v)
  }
  match obj.get("workTarget") {
    Some(Null) | None => ()
    Some(v) => post.set("workTarget", v)
  }
  if j_get_str(body, "finalReplyExecutionId").unwrap_or("").length() > 0 {
    post.set("isFinalReply", Json::boolean(true))
  }

  let resp_from : Map[String, Json] = Map([])
  match committed_sender {
    Some(cs) =>
      for entry in cs {
        let (k, v) = entry
        resp_from.set(k, v)
      }
    None => {
      for entry in sender {
        let (k, v) = entry
        resp_from.set(k, v)
      }
      if sender_agent_name.length() > 0 {
        resp_from.set("agentName", Json::string(sender_agent_name))
      }
      if sender_agent_id.length() == 0 {
        match j_get_str(obj, "authAvatarUrl") {
          Some(av) => if av.length() > 0 { resp_from.set("avatarUrl", Json::string(av)) }
          None => ()
        }
      }
    }
  }
  let msg_obj : Map[String, Json] = Map([])
  msg_obj.set("messageId", Json::string(message_id))
  msg_obj.set("channelId", Json::string(channel_id))
  match committed.get("sequence") {
    Some(v) => msg_obj.set("sequence", v)
    None => ()
  }
  for entry in placement {
    let (k, v) = entry
    msg_obj.set(k, v)
  }
  for entry in pub_ev {
    let (k, v) = entry
    msg_obj.set(k, v)
  }
  match committed.get("changeSeq") {
    Some(v) => msg_obj.set("changeSeq", v)
    None => ()
  }
  let cid = j_get_trimmed(body, "clientMessageId")
  if cid.length() > 0 {
    msg_obj.set("clientMessageId", Json::string(cid))
  }
  msg_obj.set("from", Json::object(resp_from))
  msg_obj.set("body", Json::string(msg_body))
  match committed.get("committedAt") {
    Some(v) => msg_obj.set("sentAt", v)
    None => ()
  }
  match body.get("replyToMessageId") {
    Some(v) => msg_obj.set("replyToMessageId", v)
    None => ()
  }
  match obj.get("appMentions") {
    Some(v) => msg_obj.set("appMentions", v)
    None => ()
  }
  match obj.get("voiceMetadata") {
    Some(Null) | None =>
      match body.get("metadata") {
        Some(v) => msg_obj.set("metadata", v)
        None => ()
      }
    Some(v) => msg_obj.set("metadata", v)
  }
  if has_atts {
    match committed_atts {
      Some(a) => msg_obj.set("attachments", Json::array(a))
      None => ()
    }
  }

  let resp : Map[String, Json] = Map([])
  if j_get_bool(obj, "isDocument") == Some(true) {
    resp.set("ok", Json::boolean(true))
    match body.get("clientMessageId") {
      Some(v) => resp.set("opId", v)
      None => ()
    }
    resp.set("blockId", Json::string(message_id))
    match committed.get("contentRevision") {
      Some(v) => resp.set("newRevision", v)
      None => ()
    }
    resp.set("reused", Json::boolean(j_get_bool(committed, "reused") == Some(true)))
    let blk : Map[String, Json] = Map([])
    blk.set("blockId", Json::string(message_id))
    blk.set("body", Json::string(msg_body))
    blk.set("entityVersion", committed.get("entityVersion").unwrap_or(j_num_int(1)))
    match committed.get("sequence") {
      Some(v) => blk.set("sequence", v)
      None => ()
    }
    for entry in placement {
      let (k, v) = entry
      blk.set(k, v)
    }
    resp.set("updatedBlocks", Json::array([Json::object(blk)]))
  }
  resp.set("message", Json::object(msg_obj))

  let out : Map[String, Json] = Map([])
  out.set(
    "shouldDeliverLive",
    Json::boolean(!is_voice || j_get_bool(committed, "reused") != Some(true)),
  )
  out.set("liveDeliveryPayload", Json::object(live))
  out.set("postCommitPayload", Json::object(post))
  out.set("response", Json::object(resp))
  Json::object(out).stringify()
}
