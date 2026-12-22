///|
/// Effect-as-Data planners for `index-routes-channel-inline-comments.ts`.

///|
#export_name("planInlineMessagePrecheck")
pub fn plan_inline_message_precheck(
  has_principal : Bool,
  has_instance_id : Bool,
  has_raw_say_marker : Bool,
  has_final_id : Bool,
  final_id : String,
) -> RoutePlan {
  if has_principal && has_raw_say_marker {
    return plan_err(
      400,
      "Refusing raw \u{27E6}say\u{27E7} reply markers in inline comment body.",
      code="raw_say_marker_in_message_body",
    )
  }
  if has_final_id {
    if !has_principal {
      return plan_err(403, "Final reply requires an authenticated Agent Run")
    }
    if !is_canonical_uuid(final_id) {
      return plan_err(400, "Final reply requires a canonical execution UUID")
    }
  }
  if has_principal && !has_instance_id {
    return plan_err(403, "Agent message requires its exact live Instance identity")
  }
  plan_ok("{}")
}

///|
#export_name("planInlineCommandOptions")
pub fn plan_inline_command_options(
  has_run : Bool,
  has_final_id : Bool,
  final_id : String,
  has_raw_say_marker : Bool,
) -> RoutePlan {
  if has_final_id && (!has_run || !is_canonical_uuid(final_id)) {
    return plan_err(
      403,
      "Final reply requires an authenticated Run execution",
      code="invalid_final_reply",
    )
  }
  if has_run && has_raw_say_marker {
    return plan_err(
      400,
      "Raw reply markers cannot be embedded in comments",
      code="invalid_request",
    )
  }
  plan_ok("{}")
}

///|
#export_name("parseOptionalInlineRequestJson")
pub fn parse_optional_inline_request_json(
  raw_text : String,
  invalid_message : String,
) -> RoutePlan {
  let trimmed = trim_str(raw_text)
  if trimmed.length() == 0 {
    return plan_ok("{\"hasValue\":false}")
  }
  match parse_json_opt(raw_text) {
    Some(val) => {
      let out : Map[String, Json] = Map([])
      out.set("hasValue", Json::boolean(true))
      out.set("value", val)
      plan_ok_obj(out)
    }
    None => plan_err(400, invalid_message, code="invalid_request")
  }
}

///|
#export_name("buildInlineAppendCommandJson")
pub fn build_inline_append_command_json(input_json : String) -> String {
  let obj = match parse_json_obj(input_json) {
    Some(o) => o
    None => return "{}"
  }
  let cmd : Map[String, Json] = Map([])
  for k in ["commandId", "messageId", "channelId", "body", "principal"] {
    match obj.get(k) {
      Some(v) => cmd.set(k, v)
      None => ()
    }
  }
  let after_id = j_get_str(obj, "afterMessageId")
  match after_id {
    Some(s) =>
      if s.length() > 0 {
        cmd.set("afterMessageId", Json::string(s))
        let res : Map[String, Json] = Map([])
        res.set("afterMessageId", Json::string(s))
        cmd.set("residual", Json::object(res))
      }
    None => ()
  }
  match j_get_str(obj, "underMessageId") {
    Some(s) => if s.length() > 0 { cmd.set("underMessageId", Json::string(s)) }
    None => ()
  }
  match j_get_str(obj, "finalForExecutionId") {
    Some(s) =>
      if s.length() > 0 {
        cmd.set("finalReplyExecutionId", Json::string(s))
      }
    None => ()
  }
  if j_get_bool(obj, "wait") == Some(true) {
    cmd.set("awaitsResponse", Json::boolean(true))
  }
  if j_get_bool(obj, "launch") == Some(true) {
    cmd.set("launch", Json::boolean(true))
  }
  match j_get_obj(obj, "agentRun") {
    Some(run) => {
      let agent_id = j_get_str(run, "agentId").unwrap_or("")
      let agent_name = j_get_str(run, "agentName").unwrap_or("")
      let owner_user_id = j_get_str(run, "ownerUserId").unwrap_or("")
      let run_id = j_get_str(run, "runId").unwrap_or("")
      let exec_key = j_get_str(run, "executionKey").unwrap_or("")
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
          snap.set("userId", Json::string(owner_user_id))
          snap.set("instanceId", Json::string(inst_id))
          cmd.set("senderSnapshot", Json::object(snap))
        }
      }
      let proof : Map[String, Json] = Map([])
      proof.set("runId", Json::string(run_id))
      proof.set("executionKey", Json::string(exec_key))
      proof.set("instanceId", Json::string(inst_id))
      cmd.set("agentRunProof", Json::object(proof))
    }
    None => {
      let user_id = j_get_str(obj, "authUserId").unwrap_or("")
      let sender_name = j_get_str(obj, "senderName").unwrap_or("")
      let email = j_get_str(obj, "authUserEmail").unwrap_or("")
      let snap : Map[String, Json] = Map([])
      snap.set("identityId", Json::string("user:" + user_id))
      snap.set("kind", Json::string("user"))
      snap.set("userId", Json::string(user_id))
      snap.set("label", Json::string(sender_name))
      snap.set("name", Json::string(sender_name))
      snap.set("email", Json::string(email))
      match j_get_str(obj, "avatarUrl") {
        Some(a) => snap.set("avatarUrl", Json::string(a))
        None => ()
      }
      cmd.set("senderSnapshot", Json::object(snap))
    }
  }
  Json::object(cmd).stringify()
}

///|
#export_name("buildInlinePostCommitPlanJson")
pub fn build_inline_post_commit_plan_json(input_json : String) -> String {
  let obj = match parse_json_obj(input_json) {
    Some(o) => o
    None => return "{}"
  }
  let committed = j_get_obj(obj, "committed").unwrap_or(Map([]))
  let sequence = match j_get_num(committed, "sequence") {
    Some(n) => n
    None => 0.0
  }
  let live : Map[String, Json] = Map([])
  for k in ["channelId", "messageId", "body"] {
    match obj.get(k) {
      Some(v) => live.set(k, v)
      None => ()
    }
  }
  live.set("sequence", Json::number(sequence))
  match j_get_str(committed, "position") {
    Some(p) => live.set("position", Json::string(p))
    None => ()
  }
  match j_get_str(committed, "parentMessageId") {
    Some(p) => live.set("parentMessageId", Json::string(p))
    None => ()
  }
  match j_get_str(obj, "afterMessageId") {
    Some(a) => if a.length() > 0 { live.set("afterMessageId", Json::string(a)) }
    None => ()
  }
  match j_get_obj(obj, "publicationEvidence") {
    Some(ev) =>
      for entry in ev {
        let (k, v) = entry
        live.set(k, v)
      }
    None => ()
  }
  match j_get_obj(obj, "committedSender") {
    Some(s) => live.set("from", Json::object(s))
    None => {
      let fb : Map[String, Json] = Map([])
      let has_agent = j_get_bool(obj, "hasPrincipal") == Some(true)
      let agent_id = j_get_str(obj, "agentId").unwrap_or("")
      let user_id = j_get_str(obj, "authUserId").unwrap_or("")
      let agent_name = j_get_str(obj, "agentName").unwrap_or("")
      let sender_name = j_get_str(obj, "senderName").unwrap_or("")
      let actor_uid = j_get_str(obj, "actorUserId").unwrap_or("")
      let email = j_get_str(obj, "authUserEmail").unwrap_or("")
      fb.set(
        "identityId",
        Json::string(
          if agent_id.length() > 0 { agent_id } else { "user:" + user_id },
        ),
      )
      fb.set("kind", Json::string(if has_agent { "agent" } else { "user" }))
      fb.set(
        "label",
        Json::string(
          if agent_name.length() > 0 { agent_name } else { sender_name },
        ),
      )
      fb.set("userId", Json::string(actor_uid))
      fb.set("email", Json::string(email))
      live.set("from", Json::object(fb))
    }
  }
  match committed.get("committedAt") {
    Some(v) => live.set("sentAt", v)
    None => ()
  }
  match obj.get("messageId") {
    Some(v) => live.set("clientMessageId", v)
    None => ()
  }

  let post : Map[String, Json] = Map([])
  for
    k in [
      "channelId",
      "messageId",
      "body",
      "actorUserId",
      "senderKind",
      "senderId",
      "committedAt",
    ] {
    match obj.get(k) {
      Some(v) => post.set(k, v)
      None => ()
    }
  }
  post.set("sequence", Json::number(sequence))
  match j_get_str(obj, "agentInstanceId") {
    Some(s) => if s.length() > 0 { post.set("senderInstanceId", Json::string(s)) }
    None => ()
  }
  match j_get_str(obj, "senderRunId") {
    Some(s) => if s.length() > 0 { post.set("senderRunId", Json::string(s)) }
    None => ()
  }
  match obj.get("replyOrigin") {
    Some(Null) | None => ()
    Some(v) => post.set("replyOrigin", v)
  }
  match obj.get("workTarget") {
    Some(Null) | None => ()
    Some(v) => post.set("workTarget", v)
  }
  if j_get_bool(obj, "hasFinalForExecutionId") == Some(true) {
    post.set("isFinalReply", Json::boolean(true))
  }

  let out : Map[String, Json] = Map([])
  out.set("sequence", Json::number(sequence))
  out.set("liveDeliveryPayload", Json::object(live))
  out.set("postCommitPayload", Json::object(post))
  Json::object(out).stringify()
}

///|
#export_name("shapeInlineThreadUpdateResponse")
pub fn shape_inline_thread_update_response(
  result_json : String,
  action : String,
  to_target : String,
) -> RoutePlan {
  let result = match parse_json_obj(result_json) {
    Some(o) => o
    None => return plan_err(500, "Invalid thread update result")
  }
  let comment = match j_get_obj(result, "comment") {
    Some(c) => c
    None => return plan_err(500, "Missing comment")
  }
  let comment_id = j_get_str(comment, "id").unwrap_or("")
  let start_block_id = j_get_str(comment, "startBlockId").unwrap_or("")
  let reply_id = j_get_str(comment, "replyId").unwrap_or("")
  let mut ref_obj : Map[String, Json]? = None
  if reply_id.length() > 0 {
    match j_get_arr(comment, "replies") {
      Some(replies) =>
        for item in replies {
          match item {
            Object(r) =>
              if j_get_str(r, "id") == Some(reply_id) {
                let m : Map[String, Json] = Map([])
                m.set("messageId", Json::string(reply_id))
                m.set("commentMessageId", Json::string(comment_id))
                m.set("targetMessageId", Json::string(start_block_id))
                match r.get("body") {
                  Some(b) => m.set("body", b)
                  None => ()
                }
                ref_obj = Some(m)
                break
              }
            _ => ()
          }
        }
      None => ()
    }
  }
  let shaped_comment : Map[String, Json] = Map([])
  for entry in comment {
    let (k, v) = entry
    shaped_comment.set(k, v)
  }
  shaped_comment.set("messageId", Json::string(comment_id))
  shaped_comment.set("targetMessageId", Json::string(start_block_id))

  let body : Map[String, Json] = Map([])
  body.set("ok", Json::boolean(true))
  for entry in result {
    let (k, v) = entry
    body.set(k, v)
  }
  body.set("comment", Json::object(shaped_comment))
  match ref_obj {
    Some(r) =>
      if action == "reply" {
        body.set("reply", Json::object(r))
      } else {
        body.set("noteReply", Json::object(r))
      }
    None => ()
  }
  if action == "crystallize" {
    body.set(
      "mode",
      Json::string(if to_target == "self" { "self" } else { "delegated" }),
    )
    if to_target.length() > 0 {
      body.set("resolver", Json::string(to_target))
    }
  }
  plan_ok_obj(body, status=if action == "reply" { 201 } else { 200 })
}

///|
#export_name("scopeCrystallizeFinalId")
pub fn scope_crystallize_final_id(
  final_id : String,
  channel_id : String,
  run_channel_id : String,
) -> String {
  if final_id.length() > 0 && channel_id == run_channel_id {
    final_id
  } else {
    ""
  }
}

///|
#export_name("shapeInlineCrystallizeResponse")
pub fn shape_inline_crystallize_response(
  is_delegated : Bool,
  comment_summary_json : String,
  resolver : String,
  effective_launch : Bool,
  has_reply : Bool,
  reply_message_id : String,
  reply_sequence : Double,
) -> String {
  let out : Map[String, Json] = Map([])
  out.set("ok", Json::boolean(true))
  out.set("mode", Json::string(if is_delegated { "delegated" } else { "self" }))
  match parse_json_opt(comment_summary_json) {
    Some(c) => out.set("comment", c)
    None => ()
  }
  if is_delegated {
    out.set(
      "resolver",
      Json::string(if resolver.length() > 0 { resolver } else { "auto" }),
    )
    out.set("launch", Json::boolean(effective_launch))
    let trig : Map[String, Json] = Map([])
    trig.set("messageId", Json::string(reply_message_id))
    trig.set("sequence", Json::number(reply_sequence))
    out.set("triggerMessage", Json::object(trig))
  } else if has_reply {
    let note : Map[String, Json] = Map([])
    note.set("messageId", Json::string(reply_message_id))
    note.set("sequence", Json::number(reply_sequence))
    out.set("noteReply", Json::object(note))
  }
  Json::object(out).stringify()
}
