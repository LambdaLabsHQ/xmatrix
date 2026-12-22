///|
/// Effect-as-Data pure routing, transition & fanout planners for `relay-runtime-product-adapter.ts`.

///|
#export_name("isRelayRuntimeProductConnectPathMbt")
pub fn is_relay_runtime_product_connect_path(path : String) -> Bool {
  path == "/internal/product-connect/human" ||
  path == "/internal/product-connect/agent-instance" ||
  path == "/internal/product-connect/machine-daemon"
}

///|
#export_name("isProductHibernationAttachmentDomainMbt")
pub fn is_product_hibernation_attachment_domain(domain : String) -> Bool {
  domain == "human" || domain == "agent_instance" || domain == "machine_daemon"
}

///|
pub(all) struct ProductFetchRoutePlan {
  status : Int
  domainKind : String
  error : String
}

///|
#export_name("planProductFetchRouteMbt")
pub fn plan_product_fetch_route(
  http_method : String,
  path : String,
  upgrade_header : String,
) -> ProductFetchRoutePlan {
  let kind = if http_method != "GET" {
    ""
  } else if path == "/internal/product-connect/human" {
    "human"
  } else if path == "/internal/product-connect/agent-instance" {
    "agent"
  } else if path == "/internal/product-connect/machine-daemon" {
    "daemon"
  } else {
    ""
  }
  if kind.length() == 0 {
    return { status: 404, domainKind: "", error: "Not found" }
  }
  if to_ascii_lower(upgrade_header) != "websocket" {
    return { status: 426, domainKind: "", error: "Expected WebSocket upgrade" }
  }
  { status: 101, domainKind: kind, error: "" }
}

///|
#export_name("formatAgentActorNameMbt")
pub fn format_agent_actor_name(
  agent_name : String,
  channel_instance_id : String,
) -> String {
  if agent_name.length() == 0 {
    ""
  } else {
    let cid = if channel_instance_id.length() > 0 {
      channel_instance_id
    } else {
      "1"
    }
    "\{agent_name}:\{cid}"
  }
}

///|
#export_name("planAgentPresenceLiveOutputActionMbt")
pub fn plan_agent_presence_live_output_action(
  reason : String,
  status : String,
  previous_status : String,
  has_waiting : Bool,
  has_current_verb : Bool,
  current_verb : String,
  has_active_message_id : Bool,
) -> String {
  if reason == "disconnect" || status == "offline" {
    return "clear_by_instance"
  }
  if has_waiting {
    return "resolve_waiting"
  }
  if status == "idle" {
    if previous_status == "busy" ||
      (has_current_verb && current_verb != "reading" && current_verb != "idle") {
      return "clear_resting"
    }
    if !has_current_verb && has_active_message_id {
      return "seed_resting"
    }
    return "noop"
  }
  if (reason == "connect" || status == "online") && has_active_message_id {
    return "seed_resting"
  }
  "noop"
}

///|
#export_name("buildClientNetworkSampleEventJson")
pub fn build_client_network_sample_event_json(
  owner_user_id : String,
  agent_id : String,
  agent_name : String,
  instance_id : String,
  message_json : String,
  event_id : String,
  now_iso : String,
) -> String {
  let msg = parse_json_obj(message_json).unwrap_or(Map([]))
  let meta : Map[String, Json] = Map([])
  let fields : FixedArray[String] = [
    "clientKind", "mode", "networkState", "result", "reconnectAttempt",
    "lastServerActivityAgeMs", "reason", "latencyMs", "entryCount",
  ]
  for f in fields {
    match obj_get(msg, f) {
      Some(v) => meta.set(f, v)
      None => ()
    }
  }
  meta.set("instanceId", j_str(instance_id))
  let ev : Map[String, Json] = Map([])
  ev.set("id", j_str(event_id))
  ev.set("type", j_str("client_network_sample"))
  ev.set("workspaceUserId", j_str(owner_user_id))
  ev.set("agentId", j_str(agent_id))
  ev.set("agentName", j_str(agent_name))
  match obj_get(msg, "channelId") {
    Some(v) => ev.set("channelId", v)
    None => ()
  }
  ev.set("metadata", j_obj(meta))
  ev.set("timestamp", j_str(now_iso))
  let out : Map[String, Json] = Map([])
  out.set("type", j_str("observable_event"))
  out.set("event", j_obj(ev))
  j_obj(out).stringify()
}

///|
#export_name("planHumanCommitDraftClearJson")
pub fn plan_human_commit_draft_clear_json(input_json : String) -> String {
  let obj = parse_json_obj(input_json).unwrap_or(Map([]))
  let channel_id = trim_str(obj_str_or(obj, "channelId", ""))
  if channel_id.length() == 0 {
    return "{\"clear\":false}"
  }
  let delivery_kind = obj_str_or(obj, "deliveryKind", "")
  if delivery_kind == "update" {
    let msg_id = match obj_str(obj, "messageId") {
      Some(s) => s
      None => return "{\"clear\":false}"
    }
    let actor = match obj_obj(obj, "editedBy") {
      Some(m) => Some(m)
      None => obj_obj(obj, "from")
    }
    match actor {
      Some(a) if obj_str_or(a, "kind", "") == "user" => {
        let uid = trim_str(obj_str_or(a, "userId", ""))
        if uid.length() == 0 {
          return "{\"clear\":false}"
        }
        let target : Map[String, Json] = Map([])
        target.set("mode", j_str("edit"))
        target.set("blockId", j_str(msg_id))
        let out : Map[String, Json] = Map([])
        out.set("clear", j_bool(true))
        out.set("channelId", j_str(channel_id))
        out.set("userId", j_str(uid))
        out.set("target", j_obj(target))
        return j_obj(out).stringify()
      }
      _ => return "{\"clear\":false}"
    }
  }
  match obj_obj(obj, "from") {
    Some(sender) if obj_str_or(sender, "kind", "") == "user" => {
      let uid = trim_str(obj_str_or(sender, "userId", ""))
      if uid.length() == 0 {
        return "{\"clear\":false}"
      }
      let target : Map[String, Json] = Map([])
      target.set("mode", j_str("insert"))
      match obj_str(obj, "afterMessageId") {
        Some(v) => target.set("afterBlockId", j_str(v))
        None => ()
      }
      match obj_str(obj, "parentMessageId") {
        Some(v) => target.set("underBlockId", j_str(v))
        None => ()
      }
      let out : Map[String, Json] = Map([])
      out.set("clear", j_bool(true))
      out.set("channelId", j_str(channel_id))
      out.set("userId", j_str(uid))
      out.set("target", j_obj(target))
      j_obj(out).stringify()
    }
    _ => "{\"clear\":false}"
  }
}

///|
#export_name("planWatchGrantFlagsMbt")
pub fn plan_watch_grant_flags(
  has_cells : Bool,
  all_owners_local : Bool,
  has_direct_send : Bool,
  skip_local_replay : Bool,
) -> FixedArray[Bool] {
  let local_only = !has_cells || all_owners_local
  let skip_deliver = has_direct_send || skip_local_replay
  let direct_replay = has_direct_send && !skip_local_replay
  [local_only, skip_deliver, direct_replay]
}

///|
#export_name("extractOfflineInstanceRecordIdsMbt")
pub fn extract_offline_instance_record_ids(records_json : String) -> FixedArray[String] {
  let arr = parse_json_arr(records_json).unwrap_or([])
  let out : Array[String] = []
  for item in arr {
    match item {
      Object(m) => {
        let status = obj_str_or(m, "status", "")
        let is_live = status == "online" || status == "busy" || status == "idle"
        if !is_live {
          let id = obj_str_or(m, "id", "")
          if id.length() > 0 {
            out.push(id)
          }
        }
      }
      _ => ()
    }
  }
  FixedArray::from_array(out)
}

///|
#export_name("planChannelAgentPresenceDeliveryJson")
pub fn plan_channel_agent_presence_delivery_json(
  has_card : Bool,
  has_channel : Bool,
  has_lifecycle : Bool,
  has_observable : Bool,
  recipients_json : String,
) -> String {
  let arr = parse_json_arr(recipients_json).unwrap_or([])
  let out : Array[Json] = []
  for item in arr {
    match item {
      Object(r) => {
        let uid = obj_str_or(r, "userId", "")
        let digest = obj_bool_or(r, "digest", false)
        let want_card = has_card && obj_bool_or(r, "card", false)
        let want_channel = has_channel && obj_bool_or(r, "channel", false)
        let mut want_lifecycle = false
        let mut want_observable = false
        match obj_arr(r, "immediate") {
          Some(imms) =>
            for im in imms {
              match im {
                String(s) if s == "lifecycle" => want_lifecycle = has_lifecycle
                String(s) if s == "observable" => want_observable = has_observable
                _ => ()
              }
            }
          None => ()
        }
        let step : Map[String, Json] = Map([])
        step.set("userId", j_str(uid))
        step.set("digest", j_bool(digest))
        step.set("sendCard", j_bool(want_card))
        step.set("sendChannel", j_bool(want_channel))
        step.set("sendLifecycle", j_bool(want_lifecycle))
        step.set("sendObservable", j_bool(want_observable))
        out.push(j_obj(step))
      }
      _ => ()
    }
  }
  j_arr(out).stringify()
}

///|
#export_name("planRecordAgentAttentionJson")
pub fn plan_record_agent_attention_json(
  delivery_json : String,
  live_agent_name : String,
  live_channel_instance_id : String,
  live_channel_id : String,
) -> String {
  let d = parse_json_obj(delivery_json).unwrap_or(Map([]))
  let formatted = format_agent_actor_name(live_agent_name, live_channel_instance_id)
  let actor_name = if formatted.length() > 0 {
    formatted
  } else {
    obj_str_or(d, "actorName", "")
  }
  let actor : Map[String, Json] = Map([])
  actor.set("instanceId", obj_get(d, "instanceId").unwrap_or(j_str("")))
  actor.set("containerKind", obj_get(d, "containerKind").unwrap_or(j_str("")))
  actor.set("containerId", obj_get(d, "containerId").unwrap_or(j_str("")))
  if live_channel_id.length() > 0 {
    actor.set("hostChannelId", j_str(live_channel_id))
  }
  if actor_name.length() > 0 {
    actor.set("actorName", j_str(actor_name))
  }
  let upd : Map[String, Json] = Map([])
  for k in (["blockId", "charOffset", "charEnd", "verb", "source", "object"] : FixedArray[String]) {
    match obj_get(d, k) {
      Some(v) => upd.set(k, v)
      None => ()
    }
  }
  let out : Map[String, Json] = Map([])
  out.set("actor", j_obj(actor))
  out.set("update", j_obj(upd))
  j_obj(out).stringify()
}
