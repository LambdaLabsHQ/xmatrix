///|
pub(all) struct BilledAuthor {
  owner_user_id : String
  name : String
}

///|
#export_name("computeBilledAuthorJson")
pub fn compute_billed_author_json(
  sender_kind : String,
  sender_id : String,
  snapshot_json : String,
  run_owner_user_id : String?,
) -> BilledAuthor {
  if sender_kind == "user" {
    return { owner_user_id: sender_id, name: "" }
  }
  if sender_kind == "agent" {
    let snap = parse_json_obj(snapshot_json).unwrap_or(Map([]))
    let owner = match run_owner_user_id {
      Some(s) => s
      None => json_get_str(snap, "userId").unwrap_or("")
    }
    let agent_name = json_get_str(snap, "agentName").unwrap_or("")
    let name_str = if agent_name.length() > 0 {
      agent_name
    } else {
      let n = json_get_str(snap, "name").unwrap_or("")
      if n.length() > 0 { n } else { sender_id }
    }
    return {
      owner_user_id: slice_str(owner, 0, 300),
      name: slice_str(name_str, 0, 200),
    }
  }
  { owner_user_id: "", name: slice_str(sender_id, 0, 200) }
}

///|
#export_name("isBillableMessageKind")
pub fn is_billable_message_kind(
  sender_kind : String,
  message_kind : String,
  onboarding_kind : String,
) -> Bool {
  sender_kind != "system" &&
  !str_starts_with(message_kind, "xmatrix.system.") &&
  message_kind != onboarding_kind
}

///|
#export_name("decidePlacementTargetIds")
pub fn decide_placement_target_ids(
  has_after : Bool,
  has_under : Bool,
  require_one : Bool,
) -> GateError {
  if has_after && has_under {
    return gate_err(
      "invalid_command",
      400,
      "afterMessageId and underMessageId cannot both be set",
    )
  }
  if require_one && !has_after && !has_under {
    return gate_err(
      "invalid_command",
      400,
      "Exactly one of afterMessageId or underMessageId is required",
    )
  }
  gate_ok()
}

///|
#export_name("checkRecallUndoAuthor")
pub fn check_recall_undo_author(
  is_recalled : Bool,
  author_kind : String,
  author_id : String,
  principal_kind : String,
  principal_id : String,
) -> GateError {
  if is_recalled && (author_kind != principal_kind || author_id != principal_id) {
    gate_err(
      "forbidden",
      403,
      "Only the original author can undo a recalled block",
    )
  } else {
    gate_ok()
  }
}

///|
pub(all) struct MutableMessageAuthDecision {
  decision : String
  code : String
  status : Int32
  message : String
}

///|
#export_name("decideMutableMessageAuthorization")
pub fn decide_mutable_message_authorization(
  access : String,
  principal_kind : String,
  principal_id : String,
  author_kind : String,
  author_id : String,
  message_kind : String,
  is_human_read_only : Bool,
  is_dismissible_problem : Bool,
) -> MutableMessageAuthDecision {
  let allow = fn() -> MutableMessageAuthDecision {
    { decision: "allow", code: "", status: 200, message: "" }
  }
  let deny = fn(code : String, status : Int32, message : String) -> MutableMessageAuthDecision {
    { decision: "deny", code, status, message }
  }
  if access == "participant" {
    return allow()
  }
  if principal_kind == "user" && is_human_read_only {
    return deny("message_not_editable", 409, "This system guide is read-only")
  }
  if author_kind == principal_kind && author_id == principal_id {
    return allow()
  }
  let is_collaborative_prose = (author_kind == "user" || author_kind == "agent") &&
    message_kind == "xmatrix.message.text"
  if access == "coedit" {
    if principal_kind == "user" || principal_kind == "agent" {
      if is_collaborative_prose {
        return allow()
      }
      return deny(
        "message_not_editable",
        409,
        "System and app blocks cannot be edited collaboratively",
      )
    }
    return deny("forbidden", 403, "Principal cannot mutate this message")
  }
  if access == "coedit_or_admin" &&
    (((principal_kind == "user" || principal_kind == "agent") && is_collaborative_prose) ||
      (principal_kind == "user" && is_dismissible_problem)) {
    return allow()
  }
  if principal_kind == "user" {
    if access == "coedit_or_admin" {
      return {
        decision: "need_admin",
        code: "message_not_editable",
        status: 409,
        message: "System and app blocks cannot be removed collaboratively",
      }
    }
    return {
      decision: "need_admin",
      code: "forbidden",
      status: 403,
      message: "Principal cannot mutate this message",
    }
  }
  if access == "coedit_or_admin" {
    return deny(
      "message_not_editable",
      409,
      "System and app blocks cannot be removed collaboratively",
    )
  }
  deny("forbidden", 403, "Principal cannot mutate this message")
}

///|
#export_name("buildPutMessageAnnotationJson")
pub fn build_put_message_annotation_json(
  has_previous : Bool,
  previous_version : Double,
  previous_created_at : String?,
  annotation_id : String,
  namespace_str : String,
  message_id : String,
  author_user_id : String,
  author_label : String,
  payload_json : String,
  now : String,
) -> String {
  let target : Map[String, Json] = Map([])
  target["kind"] = jstr("message")
  target["messageId"] = jstr(message_id)
  let out : Map[String, Json] = Map([])
  out["id"] = jstr(annotation_id)
  out["namespace"] = jstr(namespace_str)
  out["target"] = jobj(target)
  out["authorUserId"] = jstr(author_user_id)
  out["authorLabel"] = jstr(author_label)
  out["payload"] = parse_json_any(payload_json).unwrap_or(jnull())
  out["version"] = jnum(if has_previous { previous_version + 1.0 } else { 1.0 })
  out["createdAt"] = jstr(previous_created_at.unwrap_or(now))
  out["updatedAt"] = jstr(now)
  jobj(out).stringify()
}

///|
#export_name("parseLiveAudienceRowJson")
pub fn parse_live_audience_row_json(
  recipient_count : Double,
  recipient_user_ids_json : String,
  instance_owner_user_ids_json : String,
) -> JsonGateResult {
  if recipient_count > 10_000.0 {
    return jgate_err(
      "live_recipient_limit_exceeded",
      503,
      "Live recipients exceed 10000",
    )
  }
  let recipients : Array[Json] = []
  for item in parse_json_arr(recipient_user_ids_json).unwrap_or([]) {
    recipients.push(jstr(json_as_str(Some(item))))
  }
  let owners : Array[Json] = []
  for item in parse_json_arr(instance_owner_user_ids_json).unwrap_or([]) {
    owners.push(jstr(json_as_str(Some(item))))
  }
  if owners.length() > 512 {
    return jgate_err(
      "live_recipient_limit_exceeded",
      503,
      "Active Run owners exceed 512",
    )
  }
  let out : Map[String, Json] = Map([])
  out["recipientUserIds"] = jarr(recipients)
  out["instanceOwnerUserIds"] = jarr(owners)
  jgate_ok(jobj(out).stringify())
}

///|
#export_name("projectRemainingAttentionJson")
pub fn project_remaining_attention_json(
  channel_id : String,
  unread_count : Double,
  message_id : String?,
  kind : String?,
  timeline_sequence : Double,
  created_at_iso : String?,
  kinds : FixedArray[String],
) -> String? {
  if unread_count <= 0.0 {
    return None
  }
  let msg_id = match message_id {
    Some(s) => if s.length() > 0 { s } else { return None }
    None => return None
  }
  let at = match created_at_iso {
    Some(s) => if s.length() > 0 { s } else { return None }
    None => return None
  }
  let kind_set : Map[String, Bool] = Map([])
  for k in kinds {
    kind_set[k] = true
  }
  let triggers : Array[Json] = []
  for tk in ["broadcast", "mention", "reply"] {
    if kind_set.contains(tk) {
      triggers.push(jstr(tk))
    }
  }
  let out : Map[String, Json] = Map([])
  out["channelId"] = jstr(channel_id)
  out["unreadAttentionCount"] = jnum(unread_count)
  out["lastAttentionAt"] = jstr(at)
  out["lastMessageId"] = jstr(msg_id)
  out["lastMessageSequence"] = jnum(timeline_sequence)
  out["primaryTriggerKind"] = match kind {
    Some(s) => jstr(s)
    None => jnull()
  }
  out["triggerKinds"] = jarr(triggers)
  out["updatedAt"] = jstr(at)
  Some(jobj(out).stringify())
}

///|
#export_name("buildMessageLiveRoutingJson")
pub fn build_message_live_routing_json(
  channel_id : String,
  audience_json : String,
  attention_json : String,
  summaries_json : String,
  open_questions_json : String,
  has_open_questions : Bool,
) -> String {
  let aud = parse_json_obj(audience_json).unwrap_or(Map([]))
  let recipient_ids = json_get_arr(aud, "recipientUserIds").unwrap_or([])
  let owner_ids = json_get_arr(aud, "instanceOwnerUserIds").unwrap_or([])
  let recipient_set : Map[String, Bool] = Map([])
  for item in recipient_ids {
    recipient_set[json_as_str(Some(item))] = true
  }
  let summary_map : Map[String, Json] = Map([])
  for val in parse_json_arr(summaries_json).unwrap_or([]) {
    let s = match val {
      Object(o) => o
      _ => continue
    }
    let subj = json_as_str(s.get("subject_id"))
    let at = json_as_str(s.get("created_at"))
    let kind_set : Map[String, Bool] = Map([])
    for kv in json_get_arr(s, "kinds").unwrap_or([]) {
      kind_set[json_as_str(Some(kv))] = true
    }
    let triggers : Array[Json] = []
    for tk in ["broadcast", "mention", "reply"] {
      if kind_set.contains(tk) {
        triggers.push(jstr(tk))
      }
    }
    let entry : Map[String, Json] = Map([])
    entry["channelId"] = jstr(channel_id)
    entry["unreadAttentionCount"] = jnum(json_as_num(s.get("unread_count")).unwrap_or(0.0))
    entry["lastAttentionAt"] = jstr(at)
    entry["lastMessageId"] = jstr(json_as_str(s.get("message_id")))
    entry["lastMessageSequence"] = jnum(json_as_num(s.get("timeline_sequence")).unwrap_or(0.0))
    entry["primaryTriggerKind"] = s.get("kind").unwrap_or(jnull())
    entry["triggerKinds"] = jarr(triggers)
    entry["updatedAt"] = jstr(at)
    summary_map[subj] = jobj(entry)
  }
  let notif_by_user : Map[String, Json] = Map([])
  let user_order : Array[String] = []
  for val in parse_json_arr(attention_json).unwrap_or([]) {
    let item = match val {
      Object(o) => o
      _ => continue
    }
    let subj = json_as_str(item.get("subject_id"))
    if !str_starts_with(subj, "user:") {
      continue
    }
    let uid = slice_str(subj, 5, subj.length())
    if !recipient_set.contains(uid) {
      continue
    }
    if !notif_by_user.contains(uid) {
      user_order.push(uid)
    }
    let notif : Map[String, Json] = Map([])
    notif["reason"] = item.get("kind").unwrap_or(jnull())
    match summary_map.get(subj) {
      Some(att_sum) => notif["attention"] = att_sum
      None => ()
    }
    let rec : Map[String, Json] = Map([])
    rec["userId"] = jstr(uid)
    rec["notification"] = jobj(notif)
    notif_by_user[uid] = jobj(rec)
  }
  let notifications : Array[Json] = []
  for uid in user_order {
    match notif_by_user.get(uid) {
      Some(v) => notifications.push(v)
      None => ()
    }
  }
  let out : Map[String, Json] = Map([])
  out["recipientUserIds"] = jarr(recipient_ids)
  out["recipientNotifications"] = jarr(notifications)
  out["instanceOwnerUserIds"] = jarr(owner_ids)
  if has_open_questions && owner_ids.length() > 0 {
    let grouped = group_norn_open_question_cards_json(open_questions_json)
    match parse_json_obj(grouped) {
      Some(g) => out["openQuestionsByInstance"] = jobj(g)
      None => ()
    }
  }
  jobj(out).stringify()
}

///|
#export_name("extractAttachmentNamesJson")
pub fn extract_attachment_names_json(value_json : String) -> FixedArray[String] {
  let arr = match parse_json_arr(value_json) {
    Some(a) => a
    None => return FixedArray::from_array([])
  }
  let out : Array[String] = []
  for item in arr {
    match item {
      Object(o) =>
        match json_get_nonempty_trimmed(o, "name") {
          Some(_) => out.push(json_get_str(o, "name").unwrap_or(""))
          None => ()
        }
      _ => ()
    }
  }
  FixedArray::from_array(out)
}

///|
#export_name("validateActiveMessagePlacement")
pub fn validate_active_message_placement(
  space_id : String,
  placement_space_id : String,
  state : String,
  shard_id : String?,
) -> GateError {
  let has_shard = match shard_id {
    Some(s) => s.length() > 0
    None => false
  }
  if placement_space_id != space_id || state != "active" || !has_shard {
    gate_err(
      "space_placement_unavailable",
      503,
      "Space placement is unavailable",
      retryable=true,
    )
  } else {
    gate_ok()
  }
}

///|
#export_name("validateSuppliedMessagePlacement")
pub fn validate_supplied_message_placement(
  space_id : String,
  supplied_space_id : String,
  placement_epoch : Double,
) -> GateError {
  if supplied_space_id != space_id ||
    !is_safe_int(placement_epoch) ||
    placement_epoch < 1.0 {
    gate_err(
      "space_placement_unavailable",
      503,
      "Space placement is unavailable",
      retryable=true,
    )
  } else {
    gate_ok()
  }
}

///|
#export_name("buildReplierPresentationJson")
pub fn build_replier_presentation_json(
  snapshot_json : String,
  has_registration : Bool,
  registration_json : String,
) -> String {
  let snap = parse_json_obj(snapshot_json).unwrap_or(Map([]))
  let is_agent = json_get_str(snap, "kind") == Some("agent")
  let out : Map[String, Json] = Map([])
  if is_agent && has_registration {
    match parse_json_any(registration_json) {
      Some(r) => out["registration"] = r
      None => ()
    }
  }
  out["kind"] = jstr(if is_agent { "agent" } else { "user" })
  let label = match json_get_nonempty_trimmed(snap, "label") {
    Some(_) => json_get_str(snap, "label").unwrap_or("Someone")
    None =>
      match json_get_nonempty_trimmed(snap, "name") {
        Some(_) => json_get_str(snap, "name").unwrap_or("Someone")
        None =>
          match json_get_nonempty_trimmed(snap, "agentName") {
            Some(_) => json_get_str(snap, "agentName").unwrap_or("Someone")
            None => "Someone"
          }
      }
  }
  out["label"] = jstr(label)
  match json_get_nonempty_trimmed(snap, "avatarUrl") {
    Some(_) => out["avatarUrl"] = jstr(json_get_str(snap, "avatarUrl").unwrap_or(""))
    None => ()
  }
  if is_agent {
    match (json_get_nonempty_trimmed(snap, "agentId"), json_get_nonempty_trimmed(snap, "instanceId")) {
      (Some(_), Some(_)) => {
        out["agentId"] = jstr(json_get_str(snap, "agentId").unwrap_or(""))
        out["instanceId"] = jstr(json_get_str(snap, "instanceId").unwrap_or(""))
      }
      _ => ()
    }
  }
  jobj(out).stringify()
}
