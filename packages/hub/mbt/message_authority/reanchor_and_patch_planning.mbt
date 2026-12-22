///|
/// Effect-as-Data planners for document patch operations, inline comment
/// reanchoring gates, edit/undo/history/batch-tail envelopes, evaluation trace
/// validation, and `channel-messages.ts` command/patch/move/delivery side-effect
/// orchestration.

///|
/// Validates and plans a single `edit` operation inside
/// `prepareDocumentPatchOperations`.
#export_name("planDocumentPatchEditOpJson")
pub fn plan_document_patch_edit_op_json(
  actor_kind : String,
  launch_not_false : Bool,
  operations_count : Int,
  has_invocation_selections : Bool,
  body_matches_incoming : Bool,
  bundle_body : String,
  next_body : String,
  added_summons_count : Int,
  force_record_rev : Bool,
  prepared_record_rev : Bool,
) -> String {
  let body_changed = next_body != bundle_body
  let include_invocation_selections = operations_count == 1 &&
    has_invocation_selections &&
    body_matches_incoming
  let launch_on_edit = actor_kind == "user" &&
    launch_not_false &&
    ((body_changed && added_summons_count > 0) || include_invocation_selections)
  let record_rev = force_record_rev || prepared_record_rev
  let out : Map[String, Json] = Map([])
  out.set("bodyChanged", json_bool(body_changed))
  out.set("includeInvocationSelections", json_bool(include_invocation_selections))
  out.set("launchOnEdit", json_bool(launch_on_edit))
  out.set("recordBlockRevision", json_bool(record_rev))
  stringify_json(json_obj(out))
}

///|
/// Validates version fencing and revision recording for a `recall` operation
/// inside `prepareDocumentPatchOperations`.
#export_name("planDocumentPatchRecallOp")
pub fn plan_document_patch_recall_op(
  expected_entity_version : Int,
  has_op_expected_version : Bool,
  op_expected_version : Int,
  force_record_rev : Bool,
  gate_record_rev : Bool,
) -> MbtAuthorityDecision {
  if has_op_expected_version && op_expected_version != expected_entity_version {
    return err_decision(
      "message_version_conflict",
      409,
      "Message version changed",
    )
  }
  let out : Map[String, Json] = Map([])
  out.set("recordBlockRevision", json_bool(force_record_rev || gate_record_rev))
  ok_decision(stringify_json(json_obj(out)))
}

///|
/// Resolves fallback sender snapshot and metadata for a `restore` operation
/// inside `prepareDocumentPatchOperations`.
#export_name("planDocumentPatchRestoreFieldsJson")
pub fn plan_document_patch_restore_fields_json(
  candidate_json : String,
  actor_kind : String,
  actor_id : String,
  actor_snapshot_json : String,
  xmatrix_snapshot_json : String,
  restored_at : String,
  force_record_rev : Bool,
  revisions_enabled : Bool,
) -> String {
  let cand = match parse_json_obj(candidate_json) {
    Some(m) => m
    None => Map([])
  }
  let sender_snapshot = match obj_get_obj(cand, "from") {
    Some(f) => json_obj(f)
    None =>
      match parse_json_obj(actor_snapshot_json) {
        Some(s) => json_obj(s)
        None =>
          match parse_json_obj(xmatrix_snapshot_json) {
            Some(xm) => json_obj(xm)
            None => json_obj(Map([]))
          }
      }
  }
  let sender_kind = match obj_get_str(cand, "senderKind") {
    Some(s) => s
    None => actor_kind
  }
  let sender_id = match obj_get_str(cand, "senderId") {
    Some(s) => s
    None => actor_id
  }
  let message_kind = match obj_get_str(cand, "messageKind") {
    Some(s) => s
    None => "xmatrix.message.text"
  }
  let sent_at = match obj_get_str(cand, "sentAt") {
    Some(s) => s
    None => restored_at
  }
  let out : Map[String, Json] = Map([])
  out.set("senderKind", json_str(sender_kind))
  out.set("senderId", json_str(sender_id))
  out.set("messageKind", json_str(message_kind))
  out.set("sentAt", json_str(sent_at))
  out.set("senderSnapshot", sender_snapshot)
  out.set("recordBlockRevision", json_bool(force_record_rev || revisions_enabled))
  stringify_json(json_obj(out))
}

///|
/// Decides whether `reanchorTargetInlineComments` should scan the database.
#export_name("shouldScanInlineComments")
pub fn should_scan_inline_comments(
  previous_body : String,
  next_body : String,
  prev_is_comment : Bool,
  next_is_comment : Bool,
) -> Bool {
  previous_body.length() > 0 &&
  previous_body != next_body &&
  !prev_is_comment &&
  !next_is_comment
}

///|
/// Decides whether a parsed inline comment row should be reanchored for
/// `target_message_id`.
#export_name("shouldReanchorInlineComment")
pub fn should_reanchor_inline_comment(
  parsed_exists : Bool,
  parsed_target_message_id : String,
  target_message_id : String,
  parsed_status : String,
  has_range : Bool,
) -> Bool {
  parsed_exists &&
  parsed_target_message_id == target_message_id &&
  parsed_status != "resolved" &&
  has_range
}

///|
/// Enriches `recovery_op_already_settled` error details with authoritative
/// current block state.
#export_name("buildRecoveryOpConflictDetailsJson")
pub fn build_recovery_op_conflict_details_json(
  existing_details_json : String,
  current_entity_version : Int,
  current_body : String,
  rejected_incoming_body : String,
) -> String {
  let details = match parse_json_obj(existing_details_json) {
    Some(m) => copy_obj_map(m)
    None => Map([])
  }
  details.set("currentEntityVersion", json_int(current_entity_version))
  details.set("currentBody", json_str(current_body))
  details.set("rejectedIncomingBody", json_str(rejected_incoming_body))
  stringify_json(json_obj(details))
}

///|
/// Builds the canonical response envelope for `postgresMessageHistory`.
#export_name("buildHistoryResponseMetaJson")
pub fn build_history_response_meta_json(
  channel_id : String,
  base_has_more : Bool,
  selected_count : Int,
  candidates_count : Int,
  history_head_sequence : Double,
  content_revision : Double,
  principal_acked_sequence_json : String,
  fresh_ink_read_state_json : String,
) -> String {
  let out : Map[String, Json] = Map([])
  out.set("channelId", json_str(channel_id))
  out.set("hasMore", json_bool(base_has_more || selected_count < candidates_count))
  out.set("historyHeadSequence", json_num(history_head_sequence))
  let ca : Map[String, Json] = Map([])
  ca.set("protocolVersion", json_int(1))
  ca.set("contentRevision", json_num(content_revision))
  out.set("contentAuthority", json_obj(ca))
  match parse_json_safe(principal_acked_sequence_json) {
    Some(v) => out.set("principalAckedSequence", v)
    None => ()
  }
  match parse_json_obj(fresh_ink_read_state_json) {
    Some(fi) => out.set("principalFreshInkReadState", json_obj(fi))
    None => ()
  }
  let full : Map[String, Json] = Map([])
  let sources : Array[Json] = [
    json_str("postgres-authority"),
    json_str("immutable-payload-objects"),
  ]
  full.set("sources", json_arr(sources))
  full.set("independentOfLongLivedProjection", json_bool(true))
  full.set("admissibleForSteadyState", json_bool(true))
  full.set("canCompleteWithoutLongLivedProjection", json_bool(true))
  out.set("fullHistory", json_obj(full))
  stringify_json(json_obj(out))
}

///|
/// Builds the `edit-message` mutation return envelope combining `editResult`,
/// `candidate` fields, `editedMessage`, and optional `reanchoredCommentMessages`.
#export_name("buildEditMutationEnvelopeJson")
pub fn build_edit_mutation_envelope_json(
  edit_result_json : String,
  candidate_json : String,
  edited_message_json : String,
  space_id : String,
  previous_body : String,
) -> String {
  let out = match parse_json_obj(edit_result_json) {
    Some(m) => copy_obj_map(m)
    None => Map([])
  }
  let cand = match parse_json_obj(candidate_json) {
    Some(m) => m
    None => Map([])
  }
  let edited = match parse_json_obj(edited_message_json) {
    Some(m) => m
    None => Map([])
  }
  let sent_at = match obj_get_str(cand, "sentAt") { Some(s) => s; None => "" }
  out.set("sentAt", json_str(sent_at))
  match obj_get_str(cand, "position") {
    Some(p) => if p.length() > 0 { out.set("position", json_str(p)) }
    None => ()
  }
  match obj_get_str(cand, "parentMessageId") {
    Some(p) => if p.length() > 0 { out.set("parentMessageId", json_str(p)) }
    None => ()
  }
  match edited.get("from") { Some(f) => out.set("from", f); None => () }
  if obj_is_truthy(edited, "editedBy") {
    match edited.get("editedBy") { Some(eb) => out.set("editedBy", eb); None => () }
  }
  match obj_get_arr(edited, "attachments") {
    Some(atts) => out.set("attachments", json_arr(atts))
    None => ()
  }
  out.set("fanoutSpaceId", json_str(space_id))
  out.set("previousBody", json_str(previous_body))
  out.set("editedMessage", json_obj(edited))
  stringify_json(json_obj(out))
}

///|
/// Extracts `agentMessageIds` for empty `pageEdits` on a batch channel tail
/// when `hasPageEdits === false`.
#export_name("extractBatchTailAgentMessageIds")
pub fn extract_batch_tail_agent_message_ids(
  messages_json : String,
) -> FixedArray[String] {
  let msgs = match parse_json_arr(messages_json) {
    Some(a) => a
    None => return FixedArray::make(0, "")
  }
  let ids : Array[String] = []
  for i = 0; i < msgs.length(); i = i + 1 {
    let entry = match msgs[i] {
      Object(m) => m
      _ => continue
    }
    let is_agent = match obj_get_obj(entry, "from") {
      Some(f) => obj_get_str(f, "kind") == Some("agent")
      None => false
    }
    if !is_agent {
      continue
    }
    match obj_get_str(entry, "messageId") {
      Some(mid) => if mid.length() > 0 { ids.push(mid) }
      None => ()
    }
  }
  str_array_to_fixed(ids)
}

///|
/// Validates `postgresUpsertChannelEvaluationTrace` bounded fields and builds
/// the bounded `requestId`.
#export_name("planEvaluationTraceUpsertJson")
pub fn plan_evaluation_trace_upsert_json(
  command_id_or_uuid : String,
  evaluation_id_raw : String,
  actor_instance_id_raw : String,
  actor_name_raw : String,
) -> MbtAuthorityDecision {
  let eval_id = match
    validate_bounded_text_opt(
      Some(json_str(evaluation_id_raw)),
      "evaluationId",
      300,
    ) {
    Ok(v) => v
    Err(e) => return e
  }
  let inst_id = match
    validate_bounded_text_opt(
      Some(json_str(actor_instance_id_raw)),
      "actorInstanceId",
      300,
    ) {
    Ok(v) => v
    Err(e) => return e
  }
  let actor_name = match
    validate_bounded_text_opt(Some(json_str(actor_name_raw)), "actorName", 200) {
    Ok(v) => v
    Err(e) => return e
  }
  let out : Map[String, Json] = Map([])
  out.set("requestId", json_str(build_bounded_request_id("eval-trace-upsert", command_id_or_uuid, 200)))
  out.set("evaluationId", json_str(eval_id))
  out.set("actorInstanceId", json_str(inst_id))
  out.set("actorName", json_str(actor_name))
  ok_decision(stringify_json(json_obj(out)))
}

///|
/// Plans `channelMessageCommand` edit-message context: extracts `actorUserId`,
/// `editingAgentInstanceId`, `editedBody`, `prevBody`, `storedPrevBody`,
/// `editedMessageId`, `entityVersion`, `editedSequence`, and whether to
/// resolve presence, dispatch launches, or sync Yjs.
#export_name("planChannelEditCommandContextJson")
pub fn plan_channel_edit_command_context_json(
  input_json : String,
  edited_json : String,
  stored_previous_body : String,
  has_edit_scope : Bool,
  scope_has_exact : Bool,
  scope_has_broadcast : Bool,
) -> String {
  let inp = match parse_json_obj(input_json) {
    Some(m) => m
    None => Map([])
  }
  let edited = match parse_json_obj(edited_json) {
    Some(m) => m
    None => Map([])
  }
  let principal = obj_get_obj(inp, "principal")
  let principal_kind = match principal {
    Some(p) => match obj_get_str(p, "kind") { Some(k) => k; None => "" }
    None => ""
  }
  let actor_user_id : String? = if principal_kind == "user" {
    match principal {
      Some(p) => obj_get_str(p, "id")
      None => None
    }
  } else {
    None
  }
  let editing_agent_instance_id : String? = if principal_kind == "agent" {
    match obj_get_obj(edited, "editedBy") {
      Some(eb) => obj_get_trimmed_str(eb, "instanceId")
      None => None
    }
  } else {
    None
  }
  let edited_body = match obj_get_str(edited, "body") { Some(s) => s; None => "" }
  let prev_body = match obj_get_str(edited, "previousBody") {
    Some(s) => s
    None => stored_previous_body
  }
  let edited_msg_id = match obj_get_str(edited, "messageId") {
    Some(s) => s
    None => ""
  }
  let entity_ver = match obj_get_num(edited, "entityVersion") {
    Some(n) => n
    None => 1.0
  }
  let out : Map[String, Json] = Map([])
  match actor_user_id {
    Some(u) => out.set("actorUserId", json_str(u))
    None => ()
  }
  match editing_agent_instance_id {
    Some(id) => out.set("editingAgentInstanceId", json_str(id))
    None => ()
  }
  out.set("editedBody", json_str(edited_body))
  out.set("prevBody", json_str(prev_body))
  out.set("editedMessageId", json_str(edited_msg_id))
  out.set("entityVersion", json_num(entity_ver))
  match obj_get_num(edited, "sequence") {
    Some(seq) => out.set("editedSequence", json_num(seq))
    None => ()
  }
  out.set(
    "shouldComputeAddedSummons",
    json_bool(has_edit_scope && actor_user_id is Some(_)),
  )
  out.set(
    "shouldResolvePresence",
    json_bool(has_edit_scope && scope_has_exact && !scope_has_broadcast),
  )
  out.set(
    "skipLaunchDispatch",
    json_bool(obj_get_bool_or(inp, "skipLaunchDispatch", false)),
  )
  out.set("skipYjsSync", json_bool(obj_get_bool_or(inp, "skipYjsSync", false)))
  stringify_json(json_obj(out))
}

///|
/// Decides whether `channelMessageCommand` should run post-mutation Yjs
/// metadata sync (`syncLiveChannelBlockMeta`) and whether `hasAttachments` is set.
#export_name("planChannelCommandMetaSyncJson")
pub fn plan_channel_command_meta_sync_json(
  family : String,
  receipt_json : String,
  skip_yjs_sync : Bool,
) -> String {
  let is_meta_family = family == "message-attachment" ||
    family == "message-reaction" ||
    family == "message-annotation" ||
    family == "document-comment-annotation" ||
    family == "message-rich-reply-app-metadata"
  if !is_meta_family || skip_yjs_sync {
    return "{\"shouldSync\":false}"
  }
  let rec = match parse_json_obj(receipt_json) {
    Some(m) => m
    None => return "{\"shouldSync\":false}"
  }
  let block_id = match obj_get_str(rec, "messageId") {
    Some(s) => s
    None => return "{\"shouldSync\":false}"
  }
  let out : Map[String, Json] = Map([])
  out.set("shouldSync", json_bool(true))
  out.set("blockId", json_str(block_id))
  match obj_get_num(rec, "entityVersion") {
    Some(ev) => out.set("entityVersion", json_num(ev))
    None => ()
  }
  if family == "message-attachment" {
    match obj_get_arr(rec, "attachments") {
      Some(atts) => out.set("hasAttachments", json_bool(atts.length() > 0))
      None => ()
    }
  }
  stringify_json(json_obj(out))
}

///|
/// Plans `channelMessageMove` update list and Yjs metadata sync descriptors
/// from `movedMessage` and `movedChildren`.
#export_name("planChannelMoveUpdatesJson")
pub fn plan_channel_move_updates_json(
  moved_message_json : String,
  moved_children_json : String,
) -> String {
  let updates : Array[Json] = []
  let yjs_targets : Array[Json] = []
  let push_valid = fn(m : Map[String, Json]) {
    updates.push(json_obj(m))
    match (obj_get_str(m, "messageId"), obj_get_num(m, "entityVersion")) {
      (Some(mid), Some(ev)) => {
        let t : Map[String, Json] = Map([])
        t.set("blockId", json_str(mid))
        t.set("entityVersion", json_num(ev))
        yjs_targets.push(json_obj(t))
      }
      _ => ()
    }
  }
  match parse_json_obj(moved_message_json) {
    Some(mm) => push_valid(mm)
    None => ()
  }
  match parse_json_arr(moved_children_json) {
    Some(arr) =>
      for i = 0; i < arr.length(); i = i + 1 {
        match arr[i] {
          Object(child) => push_valid(child)
          _ => ()
        }
      }
    None => ()
  }
  let out : Map[String, Json] = Map([])
  out.set("updates", json_arr(updates))
  out.set("yjsTargets", json_arr(yjs_targets))
  stringify_json(json_obj(out))
}

///|
/// Builds the per-cell delivery JSON payload for `deliverChannelMessage`.
#export_name("buildDeliveryShareRequestJson")
pub fn build_delivery_share_request_json(
  delivered_payload_json : String,
  share_owner : String,
  share_human : Bool,
  share_instances : Bool,
  notification_json : String,
  open_questions_json : String,
  has_open_questions : Bool,
  allow_fallback_wake : Bool,
) -> String {
  let req = match parse_json_obj(delivered_payload_json) {
    Some(m) => copy_obj_map(m)
    None => Map([])
  }
  if has_open_questions && share_instances {
    match parse_json_obj(open_questions_json) {
      Some(oq) => req.set("openQuestionsByInstance", json_obj(oq))
      None => ()
    }
  }
  if allow_fallback_wake {
    req.set("reportLiveDeliveryInventory", json_bool(true))
  }
  req.set(
    "recipientUserIds",
    if share_human { json_arr([json_str(share_owner)]) } else { json_arr([]) },
  )
  if share_human {
    match parse_json_obj(notification_json) {
      Some(notif) => req.set("recipientNotifications", json_arr([json_obj(notif)]))
      None => ()
    }
  }
  req.set("instances", json_bool(share_instances))
  stringify_json(json_obj(req))
}

///|
/// Builds the fallback targeted delivery payload when zero work was delivered
/// in `deliverChannelMessage`, stripping `deliveryKind` and stamping
/// `WORK_TARGET_INSTANCE_KEY` with the chosen fallback instance ID.
#export_name("buildFallbackWorkPayloadJson")
pub fn build_fallback_work_payload_json(
  delivered_payload_json : String,
  sanitized_metadata_json : String,
  fallback_instance_id : String,
) -> String {
  let out = match parse_json_obj(delivered_payload_json) {
    Some(m) => copy_obj_map(m)
    None => Map([])
  }
  out.remove("deliveryKind")
  let meta = match parse_json_obj(sanitized_metadata_json) {
    Some(m) => copy_obj_map(m)
    None => Map([])
  }
  meta.set(WORK_TARGET_INSTANCE_KEY, json_str(fallback_instance_id))
  out.set("metadata", json_obj(meta))
  stringify_json(json_obj(out))
}

///|
/// Plans `markCardAnswered` post-ack read-broadcast fields from the ack result.
#export_name("planMarkCardAnsweredResultJson")
pub fn plan_mark_card_answered_result_json(result_json : String) -> String {
  let res = match parse_json_obj(result_json) {
    Some(m) => m
    None => return "{\"shouldPublish\":false}"
  }
  if !obj_get_bool_or(res, "responded", false) {
    return "{\"shouldPublish\":false}"
  }
  let out : Map[String, Json] = Map([])
  out.set("shouldPublish", json_bool(true))
  match obj_get_num(res, "ackedSequence") {
    Some(seq) => out.set("readSequence", json_num(seq))
    None => out.set("readSequence", json_int(0))
  }
  match obj_get_obj(res, "attention") {
    Some(att) => out.set("attention", json_obj(att))
    None => ()
  }
  stringify_json(json_obj(out))
}
