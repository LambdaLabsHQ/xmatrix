///|
/// Effect-as-Data planners for `relay-runtime.ts`:
/// - Request validation for all RelayRuntimeLive HTTP endpoints
/// - Committed-event envelope, recipient-set, and exact-key verification
/// - Human fanout response formatting & cell admission decisions

///|
const MAX_COMMITTED_EVENT_BYTES : Int = 65536

///|
const MAX_EVENT_RECIPIENTS : Int = 1000

///|
const TRACE_ACCESS_CHANNEL : String = "trace-access"

///|
const CHANNEL_CATALOG_CHANNEL : String = "space-channel-catalog"

///|
const WORKSPACE_RESOURCE_CHANNEL : String = "workspace-resource"

///|
#export_name("relayRuntimeAdmitCell")
pub fn relay_runtime_admit_cell(
  has_owner_cell : Bool,
  owner_cell : String,
  computed_owner_cell : String,
) -> String {
  if !has_owner_cell {
    "upgrade_required"
  } else if computed_owner_cell == owner_cell {
    "admitted"
  } else {
    "foreign_cell"
  }
}

///|
#export_name("relayRuntimeBoundedId")
pub fn relay_runtime_bounded_id(raw : String, max_len : Int) -> String {
  match bounded_id_str(raw, max_len) {
    Some(s) => s
    None => ""
  }
}

///|
fn json_bounded_id(m : Map[String, Json], key : String, max_len : Int) -> String? {
  match json_str_opt(m, key) {
    Some(s) => bounded_id_str(s, max_len)
    None => None
  }
}

///|
#export_name("relayRuntimeParseAgentPresenceQueryJson")
pub fn relay_runtime_parse_agent_presence_query_json(
  has_agent_id : Bool,
  raw_agent_id : String,
  has_run_id : Bool,
  raw_run_id : String,
  has_instance_id : Bool,
  raw_instance_id : String,
  has_channel_id : Bool,
  raw_channel_id : String,
) -> String {
  let out : Map[String, Json] = Map([])
  let agent_id = if has_agent_id { bounded_id_str(raw_agent_id, 200) } else { None }
  let run_id = if has_run_id { bounded_id_str(raw_run_id, 200) } else { None }
  let instance_id = if has_instance_id { bounded_id_str(raw_instance_id, 200) } else { None }
  let channel_id = if has_channel_id { bounded_id_str(raw_channel_id, 180) } else { None }
  let binding_requested = has_agent_id || has_run_id || has_instance_id
  if (binding_requested || has_channel_id) &&
    (channel_id is None || (binding_requested && (agent_id is None || run_id is None || instance_id is None))) {
    out["ok"] = j_bool(false)
    return to_json_str(j_obj(out))
  }
  out["ok"] = j_bool(true)
  if binding_requested {
    let f : Map[String, Json] = Map([])
    f["agentId"] = j_str(agent_id.unwrap_or(""))
    f["runId"] = j_str(run_id.unwrap_or(""))
    f["instanceId"] = j_str(instance_id.unwrap_or(""))
    f["channelId"] = j_str(channel_id.unwrap_or(""))
    out["filter"] = j_obj(f)
  } else {
    match channel_id {
      Some(cid) => {
        let f : Map[String, Json] = Map([])
        f["channelId"] = j_str(cid)
        out["filter"] = j_obj(f)
      }
      None => ()
    }
  }
  to_json_str(j_obj(out))
}

///|
#export_name("relayRuntimeValidateAgentTraceQueryJson")
pub fn relay_runtime_validate_agent_trace_query_json(
  raw_instance_id : String,
  max_events : Double,
  limit_cap : Int,
  has_order : Bool,
  order_val : String,
  has_since : Bool,
  since_valid : Bool,
  has_before : Bool,
  before_valid : Bool,
  has_wait_ms : Bool,
  wait_ms : Double,
  wait_cap : Int,
) -> String {
  let out : Map[String, Json] = Map([])
  let received_order = order_val == "received"
  let iid = bounded_id_str(raw_instance_id, 160)
  let bad = (has_order && !received_order) ||
    iid is None ||
    !is_safe_integer_double(max_events) ||
    max_events < 1.0 ||
    max_events > limit_cap.to_double() ||
    (has_since && !since_valid) ||
    (has_before && !before_valid) ||
    (has_wait_ms && (!is_safe_integer_double(wait_ms) || wait_ms < 0.0 || wait_ms > wait_cap.to_double()))
  out["ok"] = j_bool(!bad)
  if !bad {
    out["instanceId"] = j_str(iid.unwrap_or(""))
    out["receivedOrder"] = j_bool(received_order)
  }
  to_json_str(j_obj(out))
}

///|
#export_name("relayRuntimeValidateTurnRetryJson")
pub fn relay_runtime_validate_turn_retry_json(body_json : String) -> Bool {
  let payload = match parse_json_obj(body_json) {
    Some(o) => o
    None => return false
  }
  for key in ["runId", "instanceId", "ownerUserId", "channelId"] {
    if json_bounded_id(payload, key, 300) is None {
      return false
    }
  }
  let message = match json_obj_opt(payload, "message") {
    Some(m) => m
    None => return false
  }
  if json_str_opt(message, "type").unwrap_or("") != "agent_turn_retry_decision" ||
    json_str_opt(message, "action").unwrap_or("") != "stop" {
    return false
  }
  for key in ["requestId", "operationId", "threadId", "turnId", "attemptToken"] {
    if json_bounded_id(message, key, 160) is None {
      return false
    }
  }
  !message.contains("input")
}

///|
#export_name("relayRuntimeValidateSwitchContinuationJson")
pub fn relay_runtime_validate_switch_continuation_json(body_json : String) -> String {
  let out : Map[String, Json] = Map([])
  let payload = match parse_json_obj(body_json) {
    Some(o) => o
    None => {
      out["ok"] = j_bool(false)
      return to_json_str(j_obj(out))
    }
  }
  let cid = json_bounded_id(payload, "channelId", 180)
  let iid = json_bounded_id(payload, "instanceId", 200)
  let prompt = match json_str_opt(payload, "prompt") {
    Some(p) if p.length() > 0 && p.length() <= 4000 => Some(p)
    _ => None
  }
  let req_ids : Array[Json] = []
  let mut ids_ok = false
  match json_arr_opt(payload, "requestIds") {
    Some(arr) if arr.length() > 0 && arr.length() <= 16 => {
      ids_ok = true
      for item in arr {
        match item {
          Json::String(s) =>
            match bounded_id_str(s, 200) {
              Some(b) => req_ids.push(j_str(b))
              None => ids_ok = false
            }
          _ => ids_ok = false
        }
      }
    }
    _ => ()
  }
  if cid is None || iid is None || prompt is None || !ids_ok {
    out["ok"] = j_bool(false)
    return to_json_str(j_obj(out))
  }
  out["ok"] = j_bool(true)
  let req : Map[String, Json] = Map([])
  req["channelId"] = j_str(cid.unwrap_or(""))
  req["instanceId"] = j_str(iid.unwrap_or(""))
  req["requestIds"] = j_arr(req_ids)
  req["prompt"] = j_str(prompt.unwrap_or(""))
  out["payload"] = j_obj(req)
  to_json_str(j_obj(out))
}

///|
#export_name("relayRuntimeValidateInboxWakeJson")
pub fn relay_runtime_validate_inbox_wake_json(body_json : String) -> String {
  let out : Map[String, Json] = Map([])
  let payload = match parse_json_obj(body_json) {
    Some(o) => o
    None => {
      out["ok"] = j_bool(false)
      return to_json_str(j_obj(out))
    }
  }
  let cid = json_bounded_id(payload, "channelId", 180)
  let iid = json_bounded_id(payload, "instanceId", 300)
  let wake = json_obj_opt(payload, "wake")
  let (wake_ok, inbox_id, wake_kind, source_block_id, wake_payload) = match wake {
    Some(w) => {
      let ok_type = json_str_opt(w, "type").unwrap_or("") == "agent_inbox_wake"
      let ok_cid = match cid {
        Some(c) => json_str_opt(w, "channelId").unwrap_or("") == c
        None => false
      }
      let ibid = if ok_type { json_bounded_id(w, "inboxId", 300) } else { None }
      let wk = json_bounded_id(w, "wakeKind", 160)
      let has_sb = w.contains("sourceBlockId")
      let sb = if has_sb { json_bounded_id(w, "sourceBlockId", 300) } else { None }
      let sb_ok = !has_sb || sb is Some(_)
      let wp = json_obj_opt(w, "payload")
      let wp_ok = match wp {
        Some(wp_obj) => to_json_str(j_obj(wp_obj)).length() <= 512 * 1024
        None => false
      }
      (ok_type && ok_cid && ibid is Some(_) && wk is Some(_) && sb_ok && wp_ok, ibid, wk, sb, wp)
    }
    None => (false, None, None, None, None)
  }
  if cid is None || iid is None || !wake_ok {
    out["ok"] = j_bool(false)
    return to_json_str(j_obj(out))
  }
  out["ok"] = j_bool(true)
  let wake_out : Map[String, Json] = Map([])
  wake_out["type"] = j_str("agent_inbox_wake")
  wake_out["channelId"] = j_str(cid.unwrap_or(""))
  wake_out["inboxId"] = j_str(inbox_id.unwrap_or(""))
  wake_out["wakeKind"] = j_str(wake_kind.unwrap_or(""))
  match source_block_id {
    Some(sb) => wake_out["sourceBlockId"] = j_str(sb)
    None => ()
  }
  match wake_payload {
    Some(wp) => wake_out["payload"] = j_obj(wp)
    None => ()
  }
  let res : Map[String, Json] = Map([])
  res["channelId"] = j_str(cid.unwrap_or(""))
  res["instanceId"] = j_str(iid.unwrap_or(""))
  res["wake"] = j_obj(wake_out)
  out["payload"] = j_obj(res)
  to_json_str(j_obj(out))
}

///|
#export_name("relayRuntimeValidateControlSwitchJson")
pub fn relay_runtime_validate_control_switch_json(body_json : String) -> String {
  let out : Map[String, Json] = Map([])
  let payload = match parse_json_obj(body_json) {
    Some(o) => o
    None => {
      out["ok"] = j_bool(false)
      return to_json_str(j_obj(out))
    }
  }
  let cid = json_bounded_id(payload, "channelId", 180)
  let target = json_bounded_id(payload, "target", 200)
  let kind = json_str_opt(payload, "kind").unwrap_or("")
  let has_val = payload.contains("value")
  let val = if has_val { json_bounded_id(payload, "value", 128) } else { None }
  if cid is None || target is None || (kind != "model" && kind != "effort") || (has_val && val is None) {
    out["ok"] = j_bool(false)
    return to_json_str(j_obj(out))
  }
  let req : Map[String, Json] = Map([])
  req["channelId"] = j_str(cid.unwrap_or(""))
  req["target"] = j_str(target.unwrap_or(""))
  req["kind"] = j_str(kind)
  match val {
    Some(v) => req["value"] = j_str(v)
    None => ()
  }
  match json_arr_opt(payload, "reportedModels") {
    Some(rm) => req["reportedModels"] = j_arr(rm)
    None => ()
  }
  if json_bool_opt(payload, "awaitStarting") == Some(true) {
    req["awaitStarting"] = j_bool(true)
  }
  if json_bool_opt(payload, "includeSwitchReceipt") == Some(true) {
    req["includeSwitchReceipt"] = j_bool(true)
  }
  out["ok"] = j_bool(true)
  out["payload"] = j_obj(req)
  to_json_str(j_obj(out))
}

///|
#export_name("relayRuntimeValidateTurnInterruptJson")
pub fn relay_runtime_validate_turn_interrupt_json(body_json : String) -> String {
  let out : Map[String, Json] = Map([])
  let payload = match parse_json_obj(body_json) {
    Some(o) => o
    None => {
      out["ok"] = j_bool(false)
      return to_json_str(j_obj(out))
    }
  }
  let cid = json_bounded_id(payload, "channelId", 180)
  let ids : Array[Json] = []
  match json_arr_opt(payload, "instanceIds") {
    Some(arr) =>
      for item in arr {
        if ids.length() >= 200 {
          break
        }
        match item {
          Json::String(s) =>
            match bounded_id_str(s, 200) {
              Some(b) => ids.push(j_str(b))
              None => ()
            }
          _ => ()
        }
      }
    None => ()
  }
  if cid is None || ids.length() == 0 {
    out["ok"] = j_bool(false)
    return to_json_str(j_obj(out))
  }
  let req : Map[String, Json] = Map([])
  req["channelId"] = j_str(cid.unwrap_or(""))
  req["instanceIds"] = j_arr(ids)
  match json_nonempty_str(payload, "reason") {
    Some(r) => req["reason"] = j_str(slice_str(r, 0, 500))
    None => ()
  }
  out["ok"] = j_bool(true)
  out["payload"] = j_obj(req)
  to_json_str(j_obj(out))
}

///|
#export_name("relayRuntimeValidateObservableEventJson")
pub fn relay_runtime_validate_observable_event_json(
  is_channel : Bool,
  body_json : String,
) -> String {
  let out : Map[String, Json] = Map([])
  let body = match parse_json_obj(body_json) {
    Some(o) => o
    None => {
      out["ok"] = j_bool(false)
      return to_json_str(j_obj(out))
    }
  }
  let event_ok = match json_obj_opt(body, "event") {
    Some(ev) => json_str_opt(ev, "type") is Some(_) && json_str_opt(ev, "id") is Some(_)
    None => false
  }
  if !event_ok {
    out["ok"] = j_bool(false)
    return to_json_str(j_obj(out))
  }
  if !is_channel {
    match json_nonempty_str(body, "userId") {
      Some(uid) => {
        out["ok"] = j_bool(true)
        out["userId"] = j_str(uid)
        return to_json_str(j_obj(out))
      }
      None => {
        out["ok"] = j_bool(false)
        return to_json_str(j_obj(out))
      }
    }
  }
  let raw_ids = match json_arr_opt(body, "recipientUserIds") {
    Some(arr) if arr.length() <= MAX_EVENT_RECIPIENTS => arr
    _ => {
      out["ok"] = j_bool(false)
      return to_json_str(j_obj(out))
    }
  }
  let seen : Map[String, Bool] = Map([])
  let unique : Array[Json] = []
  for item in raw_ids {
    match item {
      Json::String(s) if trim_js(s).length() > 0 =>
        if !seen.contains(s) {
          seen[s] = true
          unique.push(j_str(s))
        }
      _ => {
        out["ok"] = j_bool(false)
        return to_json_str(j_obj(out))
      }
    }
  }
  out["ok"] = j_bool(true)
  out["recipientUserIds"] = j_arr(unique)
  to_json_str(j_obj(out))
}

///|
#export_name("relayRuntimeValidateMachineControlJson")
pub fn relay_runtime_validate_machine_control_json(kind : String, body_json : String) -> String {
  let out : Map[String, Json] = Map([])
  let body = match parse_json_obj(body_json) {
    Some(o) => o
    None => {
      out["ok"] = j_bool(false)
      return to_json_str(j_obj(out))
    }
  }
  let host_id = json_bounded_id(body, "hostId", 160).unwrap_or("")
  match kind {
    "claim" => {
      let owner = json_bounded_id(body, "ownerUserId", 160)
      let machine = json_bounded_id(body, "machineId", 160)
      if owner is None || machine is None {
        out["ok"] = j_bool(false)
      } else {
        out["ok"] = j_bool(true)
        out["ownerUserId"] = j_str(owner.unwrap_or(""))
        out["machineId"] = j_str(machine.unwrap_or(""))
        out["hostId"] = j_str(host_id)
      }
    }
    "deliver" => {
      let owner = json_bounded_id(body, "ownerUserId", 200)
      let machine = json_bounded_id(body, "machineId", 160)
      let epoch = json_safe_int_opt(body, "connectionEpoch")
      let cmds_ok = match json_arr_opt(body, "commands") {
        Some(arr) if arr.length() >= 1 && arr.length() <= 5 => {
          let mut all_obj = true
          for item in arr {
            match item {
              Json::Object(_) => ()
              _ => all_obj = false
            }
          }
          all_obj
        }
        _ => false
      }
      if owner is None || machine is None || epoch is None || epoch.unwrap_or(0.0) < 1.0 || !cmds_ok {
        out["ok"] = j_bool(false)
      } else {
        out["ok"] = j_bool(true)
        out["ownerUserId"] = j_str(owner.unwrap_or(""))
        out["machineId"] = j_str(machine.unwrap_or(""))
        out["hostId"] = j_str(host_id)
        out["connectionEpoch"] = j_num(epoch.unwrap_or(1.0))
      }
    }
    "wait" => {
      let owner = json_bounded_id(body, "ownerUserId", 160)
      let machine = json_bounded_id(body, "machineId", 160)
      let wait_ms = json_safe_int_opt(body, "waitMs")
      let wait_ok = match wait_ms {
        Some(w) => w >= 1.0 && w <= 25000.0
        None => false
      }
      if owner is None || machine is None || !wait_ok {
        out["ok"] = j_bool(false)
      } else {
        out["ok"] = j_bool(true)
        out["ownerUserId"] = j_str(owner.unwrap_or(""))
        out["machineId"] = j_str(machine.unwrap_or(""))
        out["hostId"] = j_str(host_id)
        out["waitMs"] = j_num(wait_ms.unwrap_or(1.0))
      }
    }
    "cli_update" => {
      let owner = json_bounded_id(body, "ownerUserId", 160)
      let machine = json_bounded_id(body, "machineId", 160)
      let req_id = json_bounded_id(body, "requestId", 160)
      if owner is None || machine is None || req_id is None {
        out["ok"] = j_bool(false)
      } else {
        out["ok"] = j_bool(true)
        out["ownerUserId"] = j_str(owner.unwrap_or(""))
        out["machineId"] = j_str(machine.unwrap_or(""))
        out["hostId"] = j_str(host_id)
        out["requestId"] = j_str(req_id.unwrap_or(""))
      }
    }
    "standby_status" => {
      let owner = json_bounded_id(body, "ownerUserId", 160)
      if owner is None {
        out["ok"] = j_bool(false)
      } else {
        out["ok"] = j_bool(true)
        out["ownerUserId"] = j_str(owner.unwrap_or(""))
        match json_arr_opt(body, "machineIds") {
          Some(arr) => {
            let ids : Array[Json] = []
            for item in arr {
              match item {
                Json::String(s) if trim_js(s).length() > 0 && s.length() <= 160 => ids.push(j_str(s))
                _ => ()
              }
            }
            out["machineIds"] = j_arr(ids)
          }
          None => ()
        }
      }
    }
    "warm_standby" => {
      let owner = json_bounded_id(body, "ownerUserId", 160)
      let machine = json_bounded_id(body, "machineId", 160)
      let cmd_ok = match json_obj_opt(body, "command") {
        Some(c) => json_str_opt(c, "type").unwrap_or("") == "machine_warm_standby"
        None => false
      }
      if owner is None || machine is None || !cmd_ok {
        out["ok"] = j_bool(false)
      } else {
        out["ok"] = j_bool(true)
        out["ownerUserId"] = j_str(owner.unwrap_or(""))
        out["machineId"] = j_str(machine.unwrap_or(""))
        out["hostId"] = j_str(host_id)
      }
    }
    "handoff_relay" => {
      let owner = json_bounded_id(body, "ownerUserId", 160)
      let machine = json_bounded_id(body, "machineId", 160)
      let transfer_id = json_bounded_id(body, "transferId", 128)
      let pipe_path = json_bounded_id(body, "pipePath", 512)
      let pipe_token = json_bounded_id(body, "pipeToken", 256)
      if owner is None || machine is None || transfer_id is None || pipe_path is None || pipe_token is None {
        out["ok"] = j_bool(false)
      } else {
        out["ok"] = j_bool(true)
        out["ownerUserId"] = j_str(owner.unwrap_or(""))
        out["machineId"] = j_str(machine.unwrap_or(""))
        out["hostId"] = j_str(host_id)
        out["transferId"] = j_str(transfer_id.unwrap_or(""))
        out["pipePath"] = j_str(pipe_path.unwrap_or(""))
        out["pipeToken"] = j_str(pipe_token.unwrap_or(""))
      }
    }
    "browser_read_wait" => {
      let ok = json_str_opt(body, "ownerUserId") is Some(_) &&
        json_str_opt(body, "requestId") is Some(_) &&
        json_str_opt(body, "channelId") is Some(_) &&
        json_str_opt(body, "target") is Some(_) &&
        json_str_opt(body, "agentName") is Some(_)
      out["ok"] = j_bool(ok)
    }
    _ => out["ok"] = j_bool(false)
  }
  to_json_str(j_obj(out))
}

///|
fn parse_bounded_recipients(payload : Map[String, Json]) -> (String, Array[String], Int) {
  if !payload.contains("recipientPrincipalIds") {
    return ("absent", [], 0)
  }
  let arr = match json_arr_opt(payload, "recipientPrincipalIds") {
    Some(a) if a.length() <= MAX_EVENT_RECIPIENTS => a
    _ => return ("invalid", [], 0)
  }
  let seen : Map[String, Bool] = Map([])
  let unique : Array[String] = []
  for item in arr {
    match item {
      Json::String(s) =>
        match bounded_principal_id_str(s) {
          Some(b) =>
            if !seen.contains(b) {
              seen[b] = true
              unique.push(b)
            }
          None => return ("invalid", [], 0)
        }
      _ => return ("invalid", [], 0)
    }
  }
  if unique.length() == 0 {
    return ("invalid", [], 0)
  }
  ("ok", unique, arr.length())
}

///|
#export_name("relayRuntimePlanCommittedEventJson")
pub fn relay_runtime_plan_committed_event_json(
  byte_length : Int,
  payload_json : String,
  has_catalog_event : Bool,
  catalog_revision : Double,
  has_workspace_event : Bool,
  workspace_revision : Double,
  workspace_resource_safe : String,
  has_trace_event : Bool,
  trace_version : Double,
  trace_owner_id : String,
  trace_viewer_id : String,
) -> String {
  let out : Map[String, Json] = Map([])
  if byte_length == 0 || byte_length > MAX_COMMITTED_EVENT_BYTES {
    out["action"] = j_str("error")
    out["status"] = j_int(413)
    out["error"] = j_str("Committed event exceeds runtime frame budget")
    return to_json_str(j_obj(out))
  }
  let payload = match parse_json_obj(payload_json) {
    Some(o) => o
    None => {
      out["action"] = j_str("error")
      out["status"] = j_int(400)
      out["error"] = j_str("Invalid committed event")
      return to_json_str(j_obj(out))
    }
  }
  let channel_id = json_bounded_id(payload, "channelId", 160)
  let change_seq = json_safe_int_opt(payload, "changeSeq")
  let event_type = match json_obj_opt(payload, "event") {
    Some(ev) => json_str_opt(ev, "type").unwrap_or("")
    None => ""
  }
  let claimed_catalog = event_type == "space_channel_catalog_changed"
  let claimed_workspace = event_type == "workspace_resource_changed"
  let claimed_trace = event_type == "trace_access_requested" || event_type == "trace_access_updated"
  if channel_id is None || change_seq is None || change_seq.unwrap_or(-1.0) < 0.0 {
    out["action"] = j_str("error")
    out["status"] = j_int(400)
    out["error"] = j_str("Invalid committed event envelope")
    return to_json_str(j_obj(out))
  }
  if claimed_trace && !has_trace_event {
    out["action"] = j_str("error")
    out["status"] = j_int(400)
    out["error"] = j_str("Invalid trace access committed event")
    return to_json_str(j_obj(out))
  }
  if claimed_catalog && !has_catalog_event {
    out["action"] = j_str("error")
    out["status"] = j_int(400)
    out["error"] = j_str("Invalid Channel catalog committed event")
    return to_json_str(j_obj(out))
  }
  if claimed_workspace && !has_workspace_event {
    out["action"] = j_str("reject_workspace")
    out["reason"] = j_str("message")
    out["resource"] = j_str(workspace_resource_safe)
    return to_json_str(j_obj(out))
  }
  let (rec_status, recipients, raw_rec_len) = parse_bounded_recipients(payload)
  if rec_status == "invalid" {
    if has_workspace_event {
      out["action"] = j_str("reject_workspace")
      out["reason"] = j_str("recipients")
      out["resource"] = j_str(workspace_resource_safe)
      return to_json_str(j_obj(out))
    }
    out["action"] = j_str("error")
    out["status"] = j_int(400)
    out["error"] = j_str("Invalid committed event recipients")
    return to_json_str(j_obj(out))
  }
  let cid = channel_id.unwrap_or("")
  let seq = change_seq.unwrap_or(-1.0)
  let exact_envelope = is_exact_keys(payload, [
    "channelId", "changeSeq", "event", "recipientPrincipalIds",
  ])
  if has_catalog_event {
    if !exact_envelope || cid != CHANNEL_CATALOG_CHANNEL || seq != catalog_revision ||
      rec_status != "ok" || recipients.length() == 0 {
      out["action"] = j_str("error")
      out["status"] = j_int(400)
      out["error"] = j_str("Invalid Channel catalog committed event")
      return to_json_str(j_obj(out))
    }
    out["action"] = j_str("publish_catalog")
    out["recipients"] = j_arr(recipients.map(fn(s) { j_str(s) }))
    return to_json_str(j_obj(out))
  }
  if has_workspace_event {
    if !exact_envelope {
      out["action"] = j_str("reject_workspace")
      out["reason"] = j_str("envelope")
      out["resource"] = j_str(workspace_resource_safe)
      return to_json_str(j_obj(out))
    }
    if cid != WORKSPACE_RESOURCE_CHANNEL {
      out["action"] = j_str("reject_workspace")
      out["reason"] = j_str("channel")
      out["resource"] = j_str(workspace_resource_safe)
      return to_json_str(j_obj(out))
    }
    if seq != workspace_revision {
      out["action"] = j_str("reject_workspace")
      out["reason"] = j_str("revision")
      out["resource"] = j_str(workspace_resource_safe)
      return to_json_str(j_obj(out))
    }
    if rec_status != "ok" || recipients.length() == 0 {
      out["action"] = j_str("reject_workspace")
      out["reason"] = j_str("recipients")
      out["resource"] = j_str(workspace_resource_safe)
      return to_json_str(j_obj(out))
    }
    out["action"] = j_str("publish_workspace")
    out["recipients"] = j_arr(recipients.map(fn(s) { j_str(s) }))
    return to_json_str(j_obj(out))
  }
  if has_trace_event {
    let expected : Array[String] = if trace_owner_id == trace_viewer_id {
      [trace_owner_id]
    } else {
      [trace_owner_id, trace_viewer_id]
    }
    let same_set = recipients.length() == expected.length() &&
      recipients.iter().all(fn(r) { str_array_contains(expected, r) })
    if !exact_envelope || cid != TRACE_ACCESS_CHANNEL || seq != trace_version ||
      rec_status != "ok" || raw_rec_len != recipients.length() || !same_set {
      out["action"] = j_str("error")
      out["status"] = j_int(400)
      out["error"] = j_str("Invalid trace access committed event")
      return to_json_str(j_obj(out))
    }
    out["action"] = j_str("publish_trace")
    return to_json_str(j_obj(out))
  }
  out["action"] = j_str("error")
  out["status"] = j_int(400)
  out["error"] = j_str("Unsupported committed event")
  to_json_str(j_obj(out))
}

///|
#export_name("relayRuntimePlanHumanFanoutJson")
pub fn relay_runtime_plan_human_fanout_json(
  label : String,
  accepted : Bool,
  reason : String,
  delivered : Int,
  failed : Int,
  fail_on_partial : Bool,
) -> String {
  let out : Map[String, Json] = Map([])
  let body : Map[String, Json] = Map([])
  if !accepted {
    out["status"] = j_int(if reason == "fanout_limit" { 429 } else { 400 })
    body["error"] = j_str(label + " fanout rejected: " + reason)
    out["body"] = j_obj(body)
    return to_json_str(j_obj(out))
  }
  if fail_on_partial && failed > 0 {
    out["status"] = j_int(503)
    body["error"] = j_str(label + " fanout did not reach every matched Human session")
  } else {
    out["status"] = j_int(200)
  }
  body["delivered"] = j_int(delivered)
  body["productHumanDelivered"] = j_int(delivered)
  body["productHumanFailed"] = j_int(failed)
  out["body"] = j_obj(body)
  to_json_str(j_obj(out))
}
