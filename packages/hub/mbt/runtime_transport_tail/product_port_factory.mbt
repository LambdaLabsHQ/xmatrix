///|
/// Effect-as-Data pure presence, quota, history & signal shaping for `production-product-port-factory.ts`.

///|
#export_name("isSupportedRuntimeSignalTypeMbt")
pub fn is_supported_runtime_signal_type(signal_type : String) -> Bool {
  signal_type == "client_network_sample" ||
  signal_type == "presence_update" ||
  signal_type == "agent_model_switch_result" ||
  signal_type == "agent_effort_switch_result" ||
  signal_type == "agent_turn_interrupt_result" ||
  signal_type == "agent_lifecycle" ||
  signal_type == "event_publish"
}

///|
#export_name("hasCurrentQuotaReadingMbt")
pub fn has_current_quota_reading(quota_state : String) -> Bool {
  quota_state == "observed"
}

///|
#export_name("planAudienceQuotaDecisionMbt")
pub fn plan_audience_quota_decision(
  has_registration : Bool,
  has_held : Bool,
  reported_at_ms : Double,
  quota_checked_through_ms : Double,
  held_read_at_ms : Double,
  now_ms : Double,
  ttl_ms : Double,
) -> String {
  if !has_registration {
    return "no_registration"
  }
  if has_held &&
    reported_at_ms <= quota_checked_through_ms &&
    now_ms - held_read_at_ms < ttl_ms {
    return "use_held"
  }
  "refresh"
}

///|
pub(all) struct PresenceShownStatus {
  status : String
  offlineReason : String
}

///|
#export_name("resolvePresenceShownStatusMbt")
pub fn resolve_presence_shown_status(
  reason : String,
  reported_status : String,
  has_machine_check : Bool,
  machine_is_reachable : Bool,
) -> PresenceShownStatus {
  if reason != "disconnect" && has_machine_check && !machine_is_reachable {
    { status: "offline", offlineReason: "machine_offline" }
  } else {
    { status: reported_status, offlineReason: "" }
  }
}

///|
#export_name("dedupeCappedOwnersMbt")
pub fn dedupe_capped_owners(
  owners : FixedArray[String],
  max_count : Int,
) -> FixedArray[String] {
  let seen : Map[String, Bool] = Map([])
  let out : Array[String] = []
  for o in owners {
    if out.length() >= max_count {
      break
    }
    if o.length() > 0 && !seen.contains(o) {
      seen.set(o, true)
      out.push(o)
    }
  }
  FixedArray::from_array(out)
}

///|
#export_name("normalizeControlResultJson")
pub fn normalize_control_result_json(result_json : String) -> String {
  let obj = parse_json_obj(result_json).unwrap_or(Map([]))
  let out : Map[String, Json] = Map([])
  match obj_str(obj, "value") {
    Some(s) if s.length() > 0 => out.set("value", j_str(s))
    _ => ()
  }
  match obj_str(obj, "error") {
    Some(s) if s.length() > 0 => out.set("error", j_str(s))
    _ => ()
  }
  if obj_bool_or(obj, "interruptedTurn", false) {
    out.set("interruptedTurn", j_bool(true))
  }
  if obj_bool_or(obj, "queued", false) {
    out.set("queued", j_bool(true))
  }
  match obj_str(obj, "interruptOutcome") {
    Some(s) if s.length() > 0 => out.set("interruptOutcome", j_str(s))
    _ => ()
  }
  match obj_str(obj, "executionId") {
    Some(s) if s.length() > 0 => out.set("executionId", j_str(s))
    _ => ()
  }
  j_obj(out).stringify()
}

///|
#export_name("buildAgentLifecycleOfflineFrameJson")
pub fn build_agent_lifecycle_offline_frame_json(
  agent_id : String,
  agent_name : String,
  channel_id : String,
  instance_id : String,
  channel_instance_id : String,
  now_iso : String,
) -> String {
  let out : Map[String, Json] = Map([])
  out.set("type", j_str("agent_lifecycle"))
  out.set("ts", j_str(now_iso))
  out.set("layer", j_str("transport"))
  out.set("status", j_str("offline"))
  out.set("reason", j_str("websocket_closed"))
  out.set("agentId", j_str(agent_id))
  out.set("agentName", j_str(agent_name))
  out.set("channelId", j_str(channel_id))
  out.set("instanceId", j_str(instance_id))
  out.set(
    "channelInstanceId",
    j_str(if channel_instance_id.length() > 0 { channel_instance_id } else { "1" }),
  )
  j_obj(out).stringify()
}

///|
#export_name("buildAgentDisconnectedObservableJson")
pub fn build_agent_disconnected_observable_json(
  event_id : String,
  owner_user_id : String,
  agent_id : String,
  agent_name : String,
  channel_id : String,
  instance_id : String,
  now_iso : String,
) -> String {
  let meta : Map[String, Json] = Map([])
  meta.set("reason", j_str("websocket_closed"))
  meta.set("instanceId", j_str(instance_id))
  let ev : Map[String, Json] = Map([])
  ev.set("id", j_str(event_id))
  ev.set("type", j_str("agent_disconnected"))
  ev.set("workspaceUserId", j_str(owner_user_id))
  ev.set("agentId", j_str(agent_id))
  ev.set("agentName", j_str(agent_name))
  ev.set("channelId", j_str(channel_id))
  ev.set("metadata", j_obj(meta))
  ev.set("timestamp", j_str(now_iso))
  let out : Map[String, Json] = Map([])
  out.set("type", j_str("observable_event"))
  out.set("event", j_obj(ev))
  j_obj(out).stringify()
}

///|
#export_name("buildLiveAgentSignalMessageJson")
pub fn build_live_agent_signal_message_json(
  session_json : String,
  message_json : String,
  now_iso : String,
  fallback_event_id : String,
  has_valid_timestamp : Bool,
) -> String {
  let session = parse_json_obj(session_json).unwrap_or(Map([]))
  let msg = parse_json_obj(message_json).unwrap_or(Map([]))
  let principal = obj_obj(session, "principal").unwrap_or(Map([]))
  let run = obj_obj(session, "run").unwrap_or(Map([]))
  let msg_type = obj_str_or(msg, "type", "")

  if msg_type == "agent_lifecycle" {
    let out : Map[String, Json] = Map([])
    out.set("type", j_str("agent_lifecycle"))
    let ch = match obj_str(msg, "channelId") {
      Some(s) => s
      None => obj_str_or(principal, "channelId", "")
    }
    out.set("channelId", j_str(ch))
    out.set("agentId", j_str(obj_str_or(principal, "agentId", "")))
    out.set("instanceId", j_str(obj_str_or(run, "instanceId", "")))
    out.set("agentName", j_str(obj_str_or(principal, "agentName", "")))
    for k in (["layer", "status", "reason", "detail", "snapshot"] : FixedArray[String]) {
      match obj_get(msg, k) {
        Some(v) => out.set(k, v)
        None => ()
      }
    }
    out.set("ts", j_str(obj_str_or(msg, "ts", now_iso)))
    return j_obj(out).stringify()
  }

  if msg_type == "event_publish" {
    let ch = obj_str_or(msg, "channelId", "")
    let raw_payload = match obj_obj(msg, "payload") {
      Some(m) => clone_map(m)
      None => Map([])
    }
    let agent_rec = match obj_obj(raw_payload, "agent") {
      Some(m) => clone_map(m)
      None => Map([])
    }
    let ch_inst_id = obj_str_or(run, "channelInstanceId", "")
    let inst_id = obj_str_or(run, "instanceId", "")
    agent_rec.set("id", j_str(obj_str_or(principal, "agentId", "")))
    agent_rec.set("name", j_str(obj_str_or(principal, "agentName", "")))
    agent_rec.set("instanceId", j_str(inst_id))
    agent_rec.set(
      "channelInstanceId",
      j_str(if ch_inst_id.length() > 0 { ch_inst_id } else { "1" }),
    )
    agent_rec.set("runtimeInstanceId", j_str(inst_id))
    raw_payload.set("channelId", j_str(ch))
    raw_payload.set("agent", j_obj(agent_rec))

    let raw_ev_id = trim_str(obj_str_or(msg, "eventId", ""))
    let ev_id = if raw_ev_id.length() > 0 && raw_ev_id.length() <= 160 {
      raw_ev_id
    } else {
      fallback_event_id
    }
    let ts = if has_valid_timestamp {
      obj_str_or(msg, "timestamp", now_iso)
    } else {
      now_iso
    }
    let meta : Map[String, Json] = Map([])
    meta.set("eventType", obj_get(msg, "eventType").unwrap_or(j_str("")))
    meta.set("payload", j_obj(raw_payload))
    let ev : Map[String, Json] = Map([])
    ev.set("id", j_str(ev_id))
    ev.set("type", j_str("event_published"))
    ev.set("workspaceUserId", j_str(obj_str_or(principal, "ownerUserId", "")))
    ev.set("agentId", j_str(obj_str_or(principal, "agentId", "")))
    ev.set("agentName", j_str(obj_str_or(principal, "agentName", "")))
    ev.set("channelId", j_str(ch))
    ev.set("metadata", j_obj(meta))
    ev.set("timestamp", j_str(ts))
    let out : Map[String, Json] = Map([])
    out.set("type", j_str("observable_event"))
    out.set("event", j_obj(ev))
    return j_obj(out).stringify()
  }
  "null"
}

///|
fn normalize_sender_obj(entry : Map[String, Json]) -> Json {
  let out = clone_map(entry)
  let from = match obj_obj(entry, "from") {
    Some(m) => clone_map(m)
    None => Map([])
  }
  let kind = obj_str_or(from, "kind", "user")
  let user_id = match obj_str(from, "userId") {
    Some(s) if trim_str(s).length() > 0 => s
    _ =>
      match obj_str(from, "identityId") {
        Some(id) =>
          if starts_with(id, "user:") {
            sub_str(id, 5, id.length())
          } else {
            id
          }
        None => "unknown"
      }
  }
  let label = match obj_str(from, "label") {
    Some(s) if trim_str(s).length() > 0 => s
    _ =>
      match obj_str(from, "name") {
        Some(s) if trim_str(s).length() > 0 => s
        _ => user_id
      }
  }
  let email = match obj_str(from, "email") {
    Some(s) if trim_str(s).length() > 0 => s
    _ => "\{user_id}@xmatrix.local"
  }
  from.set("kind", j_str(kind))
  from.set("userId", j_str(user_id))
  from.set("label", j_str(label))
  from.set("email", j_str(email))
  out.set("from", j_obj(from))
  j_obj(out)
}

///|
#export_name("normalizePresentableSenderJson")
pub fn normalize_presentable_sender_json(entry_json : String) -> String {
  let entry = parse_json_obj(entry_json).unwrap_or(Map([]))
  normalize_sender_obj(entry).stringify()
}

///|
#export_name("normalizeAgentChannelHistoryJson")
pub fn normalize_agent_channel_history_json(payload_json : String) -> String {
  let payload = parse_json_obj(payload_json).unwrap_or(Map([]))
  let raw_msgs = obj_arr(payload, "messages").unwrap_or([])
  let msgs : Array[Json] = []
  let mut head_from_msgs = 0.0
  for item in raw_msgs {
    match item {
      Object(m) => {
        match obj_num(m, "sequence") {
          Some(n) if !n.is_nan() && !n.is_inf() && n > head_from_msgs =>
            head_from_msgs = n
          _ => ()
        }
        msgs.push(normalize_sender_obj(m))
      }
      _ => ()
    }
  }
  let head_seq = match obj_num(payload, "historyHeadSequence") {
    Some(n) if !n.is_nan() && !n.is_inf() && n > 0.0 => n
    Some(_) => 0.0
    None => head_from_msgs
  }
  let acked_seq = match obj_num(payload, "principalAckedSequence") {
    Some(n) if !n.is_nan() && !n.is_inf() && n > 0.0 => n
    _ => 0.0
  }
  let out : Map[String, Json] = Map([])
  out.set("messages", j_arr(msgs))
  out.set("headSequence", j_num(head_seq))
  out.set("ackedSequence", j_num(acked_seq))
  match obj_obj(payload, "contentAuthority") {
    Some(ca) =>
      match obj_num(ca, "contentRevision") {
        Some(r) if is_safe_int_double(r) && r >= 0.0 =>
          out.set("contentRevision", j_num(r))
        _ => ()
      }
    None => ()
  }
  j_obj(out).stringify()
}

///|
#export_name("planFastPresenceRecipientsJson")
pub fn plan_fast_presence_recipients_json(
  owner_user_id : String,
  viewers : FixedArray[String],
) -> String {
  let seen : Map[String, Bool] = Map([])
  let user_ids : Array[Json] = []
  let recipients : Array[Json] = []
  let add = fn(uid : String) {
    if !seen.contains(uid) {
      seen.set(uid, true)
      user_ids.push(j_str(uid))
      let r : Map[String, Json] = Map([])
      r.set("userId", j_str(uid))
      r.set("digest", j_bool(true))
      r.set("card", j_bool(true))
      r.set("channel", j_bool(false))
      r.set("immediate", j_arr([]))
      recipients.push(j_obj(r))
    }
  }
  add(owner_user_id)
  for v in viewers {
    add(v)
  }
  let out : Map[String, Json] = Map([])
  out.set("userIds", j_arr(user_ids))
  out.set("recipients", j_arr(recipients))
  j_obj(out).stringify()
}

///|
#export_name("planFullPresenceRecipientsJson")
pub fn plan_full_presence_recipients_json(
  visible_user_ids : FixedArray[String],
  owner_user_id : String,
  reason : String,
  has_enhanced_presence : Bool,
  has_lifecycle : Bool,
) -> String {
  let items : Array[Json] = []
  for uid in visible_user_ids {
    let is_owner = uid == owner_user_id
    let send_card = has_enhanced_presence && !is_owner
    let send_facts = !is_owner
    let is_update = reason == "update"
    let send_lifecycle = !is_update && reason == "disconnect" && !is_owner && has_lifecycle
    let immediate : Array[Json] = if send_lifecycle { [j_str("lifecycle")] } else { [] }
    let rec : Map[String, Json] = Map([])
    rec.set("userId", j_str(uid))
    rec.set("digest", j_bool(is_update))
    rec.set("card", j_bool(send_card))
    rec.set("channel", j_bool(true))
    rec.set("immediate", j_arr(immediate))
    let item : Map[String, Json] = Map([])
    item.set("userId", j_str(uid))
    item.set("sendFacts", j_bool(send_facts))
    item.set("sendCard", j_bool(send_card))
    item.set("sendLifecycle", j_bool(send_lifecycle))
    item.set("isUpdate", j_bool(is_update))
    item.set("recipient", j_obj(rec))
    items.push(j_obj(item))
  }
  j_arr(items).stringify()
}

///|
#export_name("normalizeEditedSinceEntriesJson")
pub fn normalize_edited_since_entries_json(entries_json : String) -> String {
  let arr = parse_json_arr(entries_json).unwrap_or([])
  let out : Array[Json] = []
  for item in arr {
    match item {
      Object(em) => {
        let entry : Map[String, Json] = Map([])
        let msg = match obj_obj(em, "message") {
          Some(m) => normalize_sender_obj(m)
          None => j_obj(Map([]))
        }
        entry.set("message", msg)
        for k in (["notifyAgentsMaxVersion", "notifyMentionScope", "notifyingEdits"] : FixedArray[String]) {
          match obj_get(em, k) {
            Some(v) => entry.set(k, v)
            None => ()
          }
        }
        out.push(j_obj(entry))
      }
      _ => ()
    }
  }
  j_arr(out).stringify()
}

///|
#export_name("planDisconnectPresenceJson")
pub fn plan_disconnect_presence_json(
  event_id : String,
  owner_user_id : String,
  agent_id : String,
  agent_name : String,
  channel_id : String,
  instance_id : String,
  channel_instance_id : String,
  now_iso : String,
) -> String {
  let out : Map[String, Json] = Map([])
  out.set(
    "lifecycle",
    parse_json_opt(
      build_agent_lifecycle_offline_frame_json(
        agent_id, agent_name, channel_id, instance_id, channel_instance_id, now_iso,
      ),
    ).unwrap_or(j_obj(Map([]))),
  )
  out.set(
    "observable",
    parse_json_opt(
      build_agent_disconnected_observable_json(
        event_id, owner_user_id, agent_id, agent_name, channel_id, instance_id, now_iso,
      ),
    ).unwrap_or(j_obj(Map([]))),
  )
  let rec : Map[String, Json] = Map([])
  rec.set("userId", j_str(owner_user_id))
  rec.set("digest", j_bool(false))
  rec.set("card", j_bool(false))
  rec.set("channel", j_bool(false))
  rec.set("immediate", j_arr([j_str("lifecycle"), j_str("observable")]))
  out.set("ownerRecipient", j_obj(rec))
  j_obj(out).stringify()
}
