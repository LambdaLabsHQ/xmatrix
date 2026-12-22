///|
/// Effect-as-Data planners for `postgresMessageAppend` and
/// `postgresMessageAcknowledge` in `postgres-message-authority.ts`.

///|
fn is_agent_instruction_message_kind(kind : String) -> Bool {
  kind == "xmatrix.switch-continuation" ||
  kind == "xmatrix.capacity-retry" ||
  kind == "xmatrix.system.page-co-write" ||
  kind == "xmatrix.system.norn-end-wake" ||
  kind == "xmatrix.system.connector-receipt-wake" ||
  kind == "xmatrix.agent.instruction"
}

///|
/// Validates and normalizes an append command before hitting PostgreSQL.
/// Expects `flags_json` with pre-evaluated protocol/connector checks:
/// `{ isQuestionnaireAnswer, hasAgentInboxWakeSpec, hasAppProvider,
///    hasValidAppPresentation, activityMessageKind, isSentAtValid,
///    importedHistory, sanitizedAppMetadata, resolveWorkTarget }`.
#export_name("planAppendPreflightJson")
pub fn plan_append_preflight_json(
  channel_id_raw : String,
  command_json : String,
  flags_json : String,
) -> MbtAuthorityDecision {
  let channel_id = match
    validate_bounded_text_opt(Some(json_str(channel_id_raw)), "channelId", 300) {
    Ok(v) => v
    Err(e) => return e
  }
  let cmd = match parse_json_obj(command_json) {
    Some(m) => m
    None =>
      return err_decision("invalid_command", 400, "commandId is invalid")
  }
  let flags = match parse_json_obj(flags_json) {
    Some(m) => m
    None => Map([])
  }
  let command_id = match
    validate_bounded_text_opt(cmd.get("commandId"), "commandId", 300) {
    Ok(v) => v
    Err(e) => return e
  }
  let message_id = match
    validate_bounded_text_opt(cmd.get("messageId"), "messageId", 300) {
    Ok(v) => v
    Err(e) => return e
  }
  let actor = match obj_get_obj(cmd, "principal") {
    Some(pm) =>
      match validate_principal_map(pm) {
        Ok(v) => v
        Err(e) => return e
      }
    None =>
      return err_decision("invalid_command", 400, "principal is invalid")
  }
  let actor_kind = match obj_get_str(actor, "kind") {
    Some(k) => k
    None => "user"
  }
  let actor_id = match obj_get_str(actor, "id") {
    Some(v) => v
    None => ""
  }
  if obj_get_bool_or(flags, "isQuestionnaireAnswer", false) {
    return err_decision(
      "invalid_command",
      400,
      "Answer the questionnaire on its card",
    )
  }
  let raw_msg_kind = match obj_get_str(cmd, "messageKind") {
    Some(k) => k
    None => ""
  }
  let inbox_prefix = match obj_get_str(flags, "agentInboxIdPrefix") {
    Some(p) => p
    None => "inbox:"
  }
  if obj_get_bool_or(flags, "isAgentInstructionKind", false) ||
    is_agent_instruction_message_kind(raw_msg_kind) ||
    starts_with_str(message_id, inbox_prefix) ||
    is_norn_ask_program_message_id(message_id) ||
    obj_get_bool_or(flags, "hasAgentInboxWakeSpec", false) {
    return err_decision(
      "invalid_command",
      400,
      "Runtime instructions belong in the Agent Inbox",
    )
  }
  let has_app_author_key = obj_has_key(cmd, "appAuthorId") &&
    !(match cmd.get("appAuthorId") { Some(Null) => true; _ => false })
  let app_author_id : String? = if has_app_author_key {
    match
      validate_bounded_text_opt(cmd.get("appAuthorId"), "appAuthorId", 300) {
      Ok(v) => Some(v)
      Err(e) => return e
    }
  } else {
    None
  }
  let has_run_proof = obj_is_truthy(cmd, "agentRunProof")
  let has_sender_id = obj_has_key(cmd, "senderId") &&
    !(match cmd.get("senderId") { Some(Null) => true; _ => false })
  let has_thread_copy = obj_is_truthy(cmd, "threadRootCopyAuthorKind")
  match app_author_id {
    Some(_) =>
      if !obj_get_bool_or(flags, "hasAppProvider", false) ||
        has_run_proof ||
        has_sender_id ||
        has_thread_copy {
        return err_decision(
          "invalid_command",
          400,
          "App message author is invalid",
        )
      }
    None => ()
  }
  let xmatrix_author = obj_get_bool_or(cmd, "xmatrixAuthor", false)
  if xmatrix_author &&
    (app_author_id is Some(_) ||
      has_run_proof ||
      has_sender_id ||
      has_thread_copy ||
      actor_kind != "user") {
    return err_decision(
      "invalid_command",
      400,
      "xMatrix message author is invalid",
    )
  }
  let imported = obj_get_obj(cmd, "importedAuthor")
  if imported is Some(_) &&
    (app_author_id is Some(_) ||
      xmatrix_author ||
      has_run_proof ||
      has_sender_id ||
      has_thread_copy ||
      actor_kind != "user") {
    return err_decision(
      "invalid_command",
      400,
      "Imported message author is invalid",
    )
  }
  if app_author_id is Some(_) &&
    !obj_get_bool_or(flags, "hasValidAppPresentation", false) {
    return err_decision(
      "invalid_app_message_presentation",
      400,
      "App-authored messages must declare a structured presentation (xmatrixEventCard, fact block, private receipt, or system_fact)",
    )
  }
  let mut has_presented_author = false
  let mut presented_kind = ""
  let mut presented_id = ""
  match app_author_id {
    Some(aid) => {
      has_presented_author = true
      presented_kind = "app"
      presented_id = aid
    }
    None =>
      if xmatrix_author {
        has_presented_author = true
        presented_kind = "system"
        presented_id = XMATRIX_SYSTEM_AUTHOR_ID
      } else {
        match imported {
          Some(imp) => {
            let imp_src = match obj_get_str(imp, "source") {
              Some(s) => s
              None => ""
            }
            let imp_id_raw = match obj_get_str(imp, "id") {
              Some(s) => s
              None => ""
            }
            let combined = imp_src + ":" + imp_id_raw
            let bounded_imp = match
              validate_bounded_text_opt(
                Some(json_str(combined)),
                "importedAuthor.id",
                300,
              ) {
              Ok(v) => v
              Err(e) => return e
            }
            has_presented_author = true
            presented_kind = "user"
            presented_id = bounded_imp
          }
          None => ()
        }
      }
  }
  let sender_kind = if has_presented_author {
    presented_kind
  } else {
    match obj_get_str(cmd, "threadRootCopyAuthorKind") {
      Some(k) => if k.length() > 0 { k } else { actor_kind }
      None => actor_kind
    }
  }
  let sender_id = if has_presented_author {
    presented_id
  } else if has_sender_id {
    match validate_bounded_text_opt(cmd.get("senderId"), "senderId", 300) {
      Ok(v) => v
      Err(e) => return e
    }
  } else {
    match validate_bounded_text_opt(Some(json_str(actor_id)), "senderId", 300) {
      Ok(v) => v
      Err(e) => return e
    }
  }
  let resolved_kind_raw = match obj_get_str(flags, "activityMessageKind") {
    Some(k) => if k.length() > 0 { k } else { "xmatrix.message.text" }
    None => "xmatrix.message.text"
  }
  let message_kind = match
    validate_bounded_text_opt(
      Some(json_str(resolved_kind_raw)),
      "messageKind",
      300,
    ) {
    Ok(v) => v
    Err(e) => return e
  }
  let body = match obj_get_str(cmd, "body") {
    Some(b) => b
    None =>
      return err_decision("invalid_command", 400, "message payload is invalid")
  }
  if !obj_get_bool_or(flags, "isSentAtValid", true) {
    return err_decision("invalid_command", 400, "message payload is invalid")
  }
  let raw_residual = obj_get_obj(cmd, "residual")
  let raw_app_meta = match raw_residual {
    Some(res) => obj_get_obj(res, "appMetadata")
    None => None
  }
  let has_system_notice_flag = match raw_app_meta {
    Some(m) => obj_get_bool_or(m, "xmatrixSystemNotice", false)
    None => false
  }
  let is_system_fact_notice = has_presented_author ||
    obj_get_bool_or(flags, "importedHistory", false) ||
    message_kind != "xmatrix.message.text" ||
    has_system_notice_flag
  let reply_to_message_id : String? = match raw_residual {
    Some(res) => obj_get_str(res, "replyToMessageId")
    None => None
  }
  let run_proof_out : Map[String, Json]? = match obj_get_obj(cmd, "agentRunProof") {
    Some(rp) => {
      let m : Map[String, Json] = Map([])
      match rp.get("runId") { Some(v) => m.set("runId", v); None => () }
      match rp.get("executionKey") { Some(v) => m.set("executionKey", v); None => () }
      match rp.get("instanceId") { Some(v) => m.set("instanceId", v); None => () }
      Some(m)
    }
    None => None
  }
  let out : Map[String, Json] = Map([])
  out.set("channelId", json_str(channel_id))
  out.set("commandId", json_str(command_id))
  out.set("messageId", json_str(message_id))
  out.set("actor", json_obj(actor))
  out.set("hasPresentedAuthor", json_bool(has_presented_author))
  if has_presented_author {
    out.set("presentedKind", json_str(presented_kind))
    out.set("presentedId", json_str(presented_id))
  }
  match app_author_id {
    Some(aid) => out.set("appAuthorId", json_str(aid))
    None => ()
  }
  out.set("xmatrixAuthor", json_bool(xmatrix_author))
  out.set("hasImportedAuthor", json_bool(imported is Some(_)))
  out.set("senderKind", json_str(sender_kind))
  out.set("senderId", json_str(sender_id))
  out.set("messageKind", json_str(message_kind))
  out.set("body", json_str(body))
  out.set("isSystemFactNotice", json_bool(is_system_fact_notice))
  out.set(
    "shouldCheckWorkTarget",
    json_bool(!has_presented_author && !has_thread_copy),
  )
  match reply_to_message_id {
    Some(r) => out.set("replyToMessageId", json_str(r))
    None => ()
  }
  match run_proof_out {
    Some(rp) => out.set("runProof", json_obj(rp))
    None => ()
  }
  ok_decision(stringify_json(json_obj(out)))
}

///|
/// Builds `effectiveAppMetadata`, `silent`, `effectiveResidual`,
/// `digestCommand`, `attachmentOwnerUserId`, and `workTargetRequest` after
/// `prepareAppend` returns.
#export_name("planAppendCommitJson")
pub fn plan_append_commit_json(input_json : String) -> MbtAuthorityDecision {
  let inp = match parse_json_obj(input_json) {
    Some(m) => m
    None =>
      return err_decision("invalid_command", 400, "append commit input is invalid")
  }
  let sanitized_meta = obj_get_obj(inp, "sanitizedAppMetadata")
  let has_work_target = obj_get_bool_or(inp, "hasResolvedWorkTarget", false)
  let work_target_value = match obj_get_str(inp, "workTargetMetadataValue") {
    Some(v) => v
    None => ""
  }
  let effective_meta : Map[String, Json]? = if has_work_target {
    let m = match sanitized_meta {
      Some(sm) => copy_obj_map(sm)
      None => Map([])
    }
    m.set(WORK_TARGET_INSTANCE_KEY, json_str(work_target_value))
    Some(m)
  } else {
    sanitized_meta
  }
  let has_voice_block = obj_get_bool_or(inp, "hasVoiceBlock", false)
  let has_voice_handoff = obj_get_bool_or(inp, "hasVoiceHandoff", false)
  let is_transcript = match effective_meta {
    Some(m) =>
      match obj_get_str(m, "xmatrixProvenance") {
        Some("system_fact") => has_voice_block
        _ => false
      }
    None => false
  }
  let message_kind = match obj_get_str(inp, "messageKind") {
    Some(k) => k
    None => "xmatrix.message.text"
  }
  let has_imported = obj_get_bool_or(inp, "hasImportedAuthor", false)
  let silent = has_imported ||
    is_transcript ||
    message_kind == CHANNEL_ACTIVITY_MESSAGE_KIND ||
    (message_kind == CHANNEL_QUIET_MESSAGE_KIND && !has_voice_handoff)
  let persisted_after_id : String? = obj_get_trimmed_str(inp, "afterMessageId")
  let raw_residual = obj_get_obj(inp, "rawResidual")
  let effective_residual : Map[String, Json]? = if raw_residual is None &&
    !has_work_target &&
    persisted_after_id is None {
    None
  } else {
    let base = match raw_residual {
      Some(rr) => copy_obj_map(rr)
      None => Map([])
    }
    match persisted_after_id {
      Some(aid) =>
        match obj_get_trimmed_str(base, "afterMessageId") {
          Some(_) => ()
          None => base.set("afterMessageId", json_str(aid))
        }
      None => ()
    }
    match effective_meta {
      Some(em) =>
        if em.length() > 0 {
          base.set("appMetadata", json_obj(em))
        } else {
          base.remove("appMetadata")
        }
      None => base.remove("appMetadata")
    }
    if base.length() > 0 { Some(base) } else { None }
  }
  let has_sealed_attachments = obj_get_bool_or(
    inp,
    "hasSealedAttachments",
    false,
  )
  let attachment_owner_user_id : String? = if has_sealed_attachments {
    let raw_owner : Json? = match inp.get("authorityRootUserId") {
      Some(v) =>
        match v {
          Null =>
            match obj_get_str(inp, "senderSnapshotUserId") {
              Some(u) => Some(json_str(u))
              None => Some(json_str(""))
            }
          _ => Some(v)
        }
      None =>
        match obj_get_str(inp, "senderSnapshotUserId") {
          Some(u) => Some(json_str(u))
          None => Some(json_str(""))
        }
    }
    match
      validate_bounded_text_opt(raw_owner, "attachmentOwnerUserId", 300) {
      Ok(v) => Some(v)
      Err(e) => return e
    }
  } else {
    None
  }
  let digest_cmd = match obj_get_obj(inp, "command") {
    Some(c) => {
      let stripped = copy_obj_map(c)
      stripped.remove("sealedAttachments")
      stripped.remove("resolvedAttentionTargets")
      stripped.remove("readThroughSequence")
      if obj_is_truthy(c, "agentRunProof") {
        stripped.remove("senderSnapshot")
      }
      stripped
    }
    None => Map([])
  }
  let out : Map[String, Json] = Map([])
  out.set("silent", json_bool(silent))
  out.set("certifyMessageAsk", json_bool(!silent))
  match effective_meta {
    Some(em) => out.set("effectiveAppMetadata", json_obj(em))
    None => ()
  }
  match effective_residual {
    Some(er) => out.set("effectiveResidual", json_obj(er))
    None => ()
  }
  match attachment_owner_user_id {
    Some(owner) => out.set("attachmentOwnerUserId", json_str(owner))
    None => ()
  }
  out.set("digestCommand", json_obj(digest_cmd))
  ok_decision(stringify_json(json_obj(out)))
}

///|
/// Finalizes `postgresMessageAppend` result: attaches `billingNotice.userId`,
/// attaches `workTarget`, and builds the inline media hydration record.
#export_name("finalizeAppendResultJson")
pub fn finalize_append_result_json(
  result_json : String,
  actor_kind : String,
  actor_id : String,
  run_owner_user_id : String?,
  work_target_json : String,
  message_id : String,
  channel_id : String,
  body : String,
) -> String {
  let result = match parse_json_obj(result_json) {
    Some(m) => copy_obj_map(m)
    None => Map([])
  }
  match obj_get_obj(result, "billingNotice") {
    Some(bn) => {
      let notice_user_id : String? = if actor_kind == "user" {
        Some(actor_id)
      } else {
        match run_owner_user_id {
          Some(u) => if u.length() > 0 { Some(u) } else { None }
          None => None
        }
      }
      match notice_user_id {
        Some(uid) => {
          let next_bn = copy_obj_map(bn)
          next_bn.set("userId", json_str(uid))
          result.set("billingNotice", json_obj(next_bn))
        }
        None => result.remove("billingNotice")
      }
    }
    None => ()
  }
  match parse_json_obj(work_target_json) {
    Some(wt) => result.set("workTarget", json_obj(wt))
    None => ()
  }
  let media_rec : Map[String, Json] = Map([])
  let resolved_msg_id = match result.get("messageId") {
    Some(Null) | None => json_str(message_id)
    Some(v) => v
  }
  media_rec.set("messageId", resolved_msg_id)
  media_rec.set("channelId", json_str(channel_id))
  media_rec.set("body", json_str(body))
  let atts = match obj_get_arr(result, "attachments") {
    Some(a) => json_arr(a)
    None => json_arr([])
  }
  media_rec.set("attachments", atts)
  let out : Map[String, Json] = Map([])
  out.set("appendResult", json_obj(result))
  out.set("mediaRecord", json_obj(media_rec))
  stringify_json(json_obj(out))
}

///|
/// Validates and builds the `postgresMessageAcknowledge` fields and digest payload.
#export_name("planAcknowledgeJson")
pub fn plan_acknowledge_json(
  channel_id : String,
  actor_json : String,
  input_json : String,
) -> MbtAuthorityDecision {
  let inp = match parse_json_obj(input_json) {
    Some(m) => m
    None =>
      return err_decision("invalid_command", 400, "acknowledge input is invalid")
  }
  let actor = match parse_json_obj(actor_json) {
    Some(m) => m
    None =>
      return err_decision("invalid_command", 400, "principal is invalid")
  }
  let has_seq = obj_has_key(inp, "sequence") &&
    !(match inp.get("sequence") { Some(Null) => true; _ => false })
  let seq_num : Double? = if has_seq {
    match inp.get("sequence") {
      Some(Number(n, ..)) => Some(n)
      Some(String(s)) => parse_finite_double(s)
      _ => None
    }
  } else {
    None
  }
  let has_msg_id = obj_has_key(inp, "messageId") &&
    !(match inp.get("messageId") { Some(Null) => true; _ => false })
  let msg_id : String? = if has_msg_id {
    match validate_bounded_text_opt(inp.get("messageId"), "messageId", 300) {
      Ok(v) => Some(v)
      Err(e) => return e
    }
  } else {
    None
  }
  let fresh_ink_seen_at = obj_get_str(inp, "freshInkSeenAt")
  let fresh_ink_seen_blocks = obj_get_obj(inp, "freshInkSeenBlocks")
  let responded = obj_get_bool_or(inp, "responded", false)
  let responded_msg_id = obj_get_str(inp, "respondedMessageId")
  let opt_fields : Map[String, Json] = Map([])
  if responded {
    opt_fields.set("responded", json_bool(true))
  }
  match responded_msg_id {
    Some(rmid) => opt_fields.set("respondedMessageId", json_str(rmid))
    None => ()
  }
  match fresh_ink_seen_at {
    Some(f) => opt_fields.set("freshInkSeenAt", json_str(f))
    None => ()
  }
  match fresh_ink_seen_blocks {
    Some(fb) => opt_fields.set("freshInkSeenBlocks", json_obj(fb))
    None => ()
  }
  let digest_obj = copy_obj_map(opt_fields)
  digest_obj.set("channelId", json_str(channel_id))
  digest_obj.set("principal", json_obj(actor))
  if has_seq {
    match seq_num {
      Some(n) => digest_obj.set("sequence", json_num(n))
      None => digest_obj.set("sequence", Json::null())
    }
  }
  match msg_id {
    Some(mid) => digest_obj.set("messageId", json_str(mid))
    None => ()
  }
  let out : Map[String, Json] = Map([])
  out.set("hasSequence", json_bool(has_seq))
  match seq_num {
    Some(n) => out.set("sequence", json_num(n))
    None => ()
  }
  match msg_id {
    Some(mid) => out.set("messageId", json_str(mid))
    None => ()
  }
  out.set("optionalFields", json_obj(opt_fields))
  out.set("digestPayload", json_obj(digest_obj))
  ok_decision(stringify_json(json_obj(out)))
}
