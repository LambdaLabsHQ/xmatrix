///|
/// Effect-as-Data orchestration planners for `upsertChannelAppFact`,
/// `deliverDocumentPatchBatchSideEffects`, `postgresMessageAppend`,
/// `postgresMessageMutation`, and `postgresBatchChannelHistoryTails`.

///|
/// Classifies an error caught during `upsertChannelAppFact` append attempt:
/// returns `"fallback_tail"`, `"retry"`, or `"rethrow"`.
#export_name("classifyAppFactAppendError")
pub fn classify_app_fact_append_error(
  is_authority_error : Bool,
  error_code : String,
  has_placement : Bool,
  attempt : Int,
) -> String {
  if !is_authority_error {
    return "rethrow"
  }
  if error_code == "invalid_position_target" && has_placement {
    return "fallback_tail"
  }
  if (error_code == "idempotency_conflict" || error_code == "message_exists") &&
    attempt == 0 {
    return "retry"
  }
  "rethrow"
}

///|
/// Decides whether `upsertChannelAppFact` should schedule channel-about refresh
/// and with which event kind (`"none"`, `"edit"`, `"first_message"`, `"new_message"`).
#export_name("planAppFactAboutScheduleKind")
pub fn plan_app_fact_about_schedule_kind(
  schedule_about : Bool,
  include_activity_provenance : Bool,
  is_terminal : Bool,
  mode : String,
  has_valid_sequence : Bool,
  sequence : Int,
) -> String {
  if !schedule_about || (include_activity_provenance && !is_terminal) {
    return "none"
  }
  if mode == "edited" {
    return "edit"
  }
  if !has_valid_sequence || sequence < 1 {
    return "none"
  }
  if sequence == 1 { "first_message" } else { "new_message" }
}

///|
/// Builds the initial live delivery payload for an appended app fact block, or
/// `"null"` if `senderSnapshot` or valid positive `sequence` is missing.
#export_name("buildAppFactInitialDeliveryPayloadJson")
pub fn build_app_fact_initial_delivery_payload_json(
  channel_id : String,
  message_id : String,
  body : String,
  committed_json : String,
  pub_evidence_json : String,
  from_json : String,
  app_metadata_json : String,
  work_fields_json : String,
  now_iso : String,
) -> String {
  let committed = match parse_json_obj(committed_json) {
    Some(m) => m
    None => return "null"
  }
  let seq = match obj_get_num(committed, "sequence") {
    Some(n) => n
    None => -1.0
  }
  if !is_safe_int_double(seq) || seq < 1.0 {
    return "null"
  }
  let out : Map[String, Json] = Map([])
  out.set("channelId", json_str(channel_id))
  out.set("messageId", json_str(message_id))
  out.set("sequence", json_num(seq))
  match parse_json_obj(pub_evidence_json) {
    Some(ev) => ev.each(fn(k, v) { out.set(k, v) })
    None => ()
  }
  out.set("body", json_str(body))
  match parse_json_obj(from_json) {
    Some(f) => out.set("from", json_obj(f))
    None => ()
  }
  let sent_at = match obj_get_str(committed, "committedAt") {
    Some(s) => s
    None => now_iso
  }
  out.set("sentAt", json_str(sent_at))
  out.set("clientMessageId", json_str(message_id))
  match obj_get_str(committed, "position") {
    Some(p) => out.set("position", json_str(p))
    None => ()
  }
  match obj_get_str(committed, "afterMessageId") {
    Some(a) => out.set("afterMessageId", json_str(a))
    None => ()
  }
  match parse_json_obj(app_metadata_json) {
    Some(am) => out.set("metadata", json_obj(am))
    None => ()
  }
  match parse_json_obj(work_fields_json) {
    Some(wf) => wf.each(fn(k, v) { out.set(k, v) })
    None => ()
  }
  stringify_json(json_obj(out))
}

///|
/// Plans `deliverDocumentPatchBatchSideEffects` post-commit entries,
/// substantive-edit escalation (`"first_message_edit"` | `"edit"` | `""`),
/// and tombstone block IDs to close.
#export_name("planDocumentPatchPostEffectsJson")
pub fn plan_document_patch_post_effects_json(
  channel_id : String,
  edits_json : String,
  tombstones_json : String,
  substantive_flags : FixedArray[Bool],
  woken_counts_json : String,
  actor_user_id : String?,
  now_iso : String,
) -> String {
  let edits = match parse_json_arr(edits_json) {
    Some(a) => a
    None => []
  }
  let tombstones = match parse_json_arr(tombstones_json) {
    Some(a) => a
    None => []
  }
  let woken_counts = match parse_json_obj(woken_counts_json) {
    Some(m) => m
    None => Map([])
  }
  let post_commits : Array[Json] = []
  let mut substantive_kind = ""
  for i = 0; i < edits.length(); i = i + 1 {
    let item = match edits[i] {
      Object(m) => m
      _ => continue
    }
    let msg = match obj_get_obj(item, "message") {
      Some(m) => m
      None => continue
    }
    let prev_body = match obj_get_str(item, "previousBody") {
      Some(s) => s
      None => ""
    }
    let body = match obj_get_str(msg, "body") {
      Some(s) => s
      None => ""
    }
    let seq = match obj_get_num(msg, "sequence") {
      Some(n) => n.to_int()
      None => -1
    }
    if i < substantive_flags.length() && substantive_flags[i] {
      if seq == 1 {
        substantive_kind = "first_message_edit"
      } else if substantive_kind.length() == 0 {
        substantive_kind = "edit"
      }
    }
    match (actor_user_id, obj_get_str(msg, "messageId")) {
      (Some(uid), Some(mid)) =>
        if uid.length() > 0 && body != prev_body {
          let ev = match obj_get_num(msg, "entityVersion") {
            Some(n) => n
            None => 1.0
          }
          let edited_at = match obj_get_str(msg, "editedAt") {
            Some(s) => s
            None => now_iso
          }
          let woken_cnt = match obj_get_num(woken_counts, mid) {
            Some(n) => n.to_int()
            None => 0
          }
          let entry : Map[String, Json] = Map([])
          entry.set("channelId", json_str(channel_id))
          entry.set("messageId", json_str(mid))
          entry.set("entityVersion", json_num(ev))
          entry.set("previousBody", json_str(prev_body))
          entry.set("body", json_str(body))
          entry.set("actorUserId", json_str(uid))
          entry.set("editedAt", json_str(edited_at))
          entry.set("launchRejections", json_arr([]))
          entry.set("wokenInstanceCount", json_int(woken_cnt))
          post_commits.push(json_obj(entry))
        }
      _ => ()
    }
  }
  let close_ids : Array[String] = []
  for i = 0; i < tombstones.length(); i = i + 1 {
    match tombstones[i] {
      Object(t) =>
        match obj_get_str(t, "messageId") {
          Some(mid) => close_ids.push(mid)
          None => ()
        }
      _ => ()
    }
  }
  let out : Map[String, Json] = Map([])
  out.set("substantivePatchEdit", json_str(substantive_kind))
  out.set("editPostCommits", json_arr(post_commits))
  out.set("closeBlockIds", json_str_array(close_ids))
  out.set("notifyExternalSync", json_bool(edits.length() > 0 || tombstones.length() > 0))
  stringify_json(json_obj(out))
}

///|
/// Builds the `workTarget` request payload for `messages.prepareAppend` when
/// `resolveWorkTarget` is true.
#export_name("buildPrepareAppendWorkTargetJson")
pub fn build_prepare_append_work_target_json(
  body : String,
  sender_kind : String,
  sender_id : String,
  run_proof_instance_id : String?,
  reply_to_message_id : String?,
) -> String {
  let out : Map[String, Json] = Map([])
  out.set("body", json_str(body))
  out.set("senderKind", json_str(sender_kind))
  match run_proof_instance_id {
    Some(iid) =>
      if iid.length() > 0 {
        out.set("senderInstanceId", json_str(iid))
      } else if sender_kind == "agent" {
        out.set("senderInstanceId", json_str(sender_id))
      }
    None =>
      if sender_kind == "agent" {
        out.set("senderInstanceId", json_str(sender_id))
      }
  }
  match reply_to_message_id {
    Some(r) => if r.length() > 0 { out.set("replyToMessageId", json_str(r)) }
    None => ()
  }
  stringify_json(json_obj(out))
}

///|
/// Determines whether `postgresMessageMutation` should retry on a
/// `message_version_conflict` error.
#export_name("shouldRetryMessageMutationConflict")
pub fn should_retry_message_mutation_conflict(
  explicit_expected_version : Bool,
  is_authority_error : Bool,
  error_code : String,
  attempt : Int,
  max_attempts : Int,
) -> Bool {
  !explicit_expected_version &&
  is_authority_error &&
  error_code == "message_version_conflict" &&
  attempt + 1 < max_attempts
}

///|
/// Classifies the final error code for `postgresMessageAppend` telemetry.
#export_name("classifyAppendCoordinationErrorCode")
pub fn classify_append_coordination_error_code(
  is_authority_error : Bool,
  authority_code : String,
  is_error : Bool,
  error_name : String,
) -> String {
  if is_authority_error {
    authority_code
  } else if is_error {
    error_name
  } else {
    "unknown"
  }
}

///|
/// Plans `maybeFanoutEditedChannelBlock` payload, or `"null"` when fanout
/// should be skipped.
#export_name("planBlockPlacementFanoutJson")
pub fn plan_block_placement_fanout_json(
  placements_enabled : Bool,
  fanout_space_id : String?,
  message_json : String,
  tombstone : String?,
  fallback_at : String?,
  now_iso : String,
) -> String {
  if !placements_enabled {
    return "null"
  }
  let space_id = match fanout_space_id {
    Some(s) => s
    None => return "null"
  }
  let msg = match parse_json_obj(message_json) {
    Some(m) => m
    None => return "null"
  }
  let block_id = match obj_get_str(msg, "messageId") {
    Some(s) => s
    None => return "null"
  }
  let entity_ver = match obj_get_num(msg, "entityVersion") {
    Some(n) => n
    None => return "null"
  }
  let updated_at = match obj_get_str(msg, "editedAt") {
    Some(s) => s
    None =>
      match fallback_at {
        Some(f) => f
        None => now_iso
      }
  }
  let out : Map[String, Json] = Map([])
  out.set("spaceId", json_str(space_id))
  out.set("blockId", json_str(block_id))
  out.set("entityVersion", json_num(entity_ver))
  match tombstone {
    Some(t) => if t.length() > 0 { out.set("tombstone", json_str(t)) }
    None =>
      match obj_get_str(msg, "body") {
        Some(b) => out.set("body", json_str(b))
        None => ()
      }
  }
  out.set("updatedAt", json_str(updated_at))
  stringify_json(json_obj(out))
}

///|
/// Plans `channelMessageCommand` external-edit DO routing decision and
/// computes the previous body for cursor-span calculation.
#export_name("planExternalEditRouteDecisionJson")
pub fn plan_external_edit_route_decision_json(
  family : String,
  has_message_id : Bool,
  has_body : Bool,
  write_route : String,
  has_expected_version : Bool,
  skip_yjs_sync : Bool,
  has_page_session : Bool,
  diff_previous_body : String?,
  base_body : String?,
) -> String {
  let should_route = family == "edit-message" &&
    has_message_id &&
    has_body &&
    (write_route == "route_through_do" ||
      (has_expected_version && !skip_yjs_sync && has_page_session))
  let routed_prev : String? = match diff_previous_body {
    Some(s) => Some(s)
    None => base_body
  }
  let out : Map[String, Json] = Map([])
  out.set("shouldRoute", json_bool(should_route))
  match routed_prev {
    Some(p) => out.set("routedPrevBody", json_str(p))
    None => ()
  }
  stringify_json(json_obj(out))
}

///|
/// Builds the `deliverTargetedAgentWorkMessage` payload with `WORK_TARGET_INSTANCE_KEY`
/// stamped onto sanitized metadata.
#export_name("buildTargetedAgentWorkPayloadJson")
pub fn build_targeted_agent_work_payload_json(
  channel_id : String,
  message_id : String,
  sequence : Double,
  body : String,
  from_json : String,
  sent_at : String,
  instance_id : String,
  sanitized_metadata_json : String,
) -> String {
  let meta = match parse_json_obj(sanitized_metadata_json) {
    Some(m) => copy_obj_map(m)
    None => Map([])
  }
  meta.set(WORK_TARGET_INSTANCE_KEY, json_str(instance_id))
  let out : Map[String, Json] = Map([])
  out.set("channelId", json_str(channel_id))
  out.set("messageId", json_str(message_id))
  out.set("sequence", json_num(sequence))
  out.set("body", json_str(body))
  match parse_json_obj(from_json) {
    Some(f) => out.set("from", json_obj(f))
    None => ()
  }
  out.set("sentAt", json_str(sent_at))
  out.set("clientMessageId", json_str(message_id))
  out.set("metadata", json_obj(meta))
  out.set("wakeSubscriberInstanceIds", json_arr([json_str(instance_id)]))
  out.set("wakeOnlyTargetedSubscribers", json_bool(true))
  out.set("recipientUserIds", json_arr([]))
  out.set("instances", json_bool(true))
  stringify_json(json_obj(out))
}
