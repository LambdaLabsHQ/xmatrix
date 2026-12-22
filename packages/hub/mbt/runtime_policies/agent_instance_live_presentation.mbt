///|
pub(all) struct MbtLiveOverlayInput {
  sessionChannelInstanceId : String?
  existingChannelInstanceId : String?
  existingAgentName : String?
  sessionAgentName : String?
  existingLabel : String?
  existingConnectedAt : String?
  sessionConnectedAt : String
  sessionLastSeenAt : String
  nowIso : String
  inputStatus : String?
  runInstanceStatus : String?
  inputOfflineReason : String?
}

///|
pub(all) struct MbtLiveOverlayFields {
  ok : Bool
  channelInstanceId : String
  agentName : String
  label : String
  connectedAt : String
  lastSeenAt : String
  status : String
  offlineReason : String?
}

///|
pub(all) struct MbtSerializeAgentFieldsInput {
  agentName : String
  sessionChannelInstanceId : String?
  inputStatus : String?
  runInstanceStatus : String
  inputOfflineReason : String?
}

///|
pub(all) struct MbtSerializeAgentFields {
  channelInstanceId : String
  label : String
  status : String
  offlineReason : String?
}

///|
fn non_empty_str_opt(v : String?) -> String? {
  match v {
    Some(s) => if s.length() > 0 { Some(s) } else { None }
    None => None
  }
}

///|
#export_name("earliestIsoTimestamp")
pub fn earliest_iso_timestamp(
  values : FixedArray[String],
  fallbackNowIso : String,
) -> String {
  let mut earliest : String? = None
  let mut earliest_ms = 1.0 / 0.0
  let mut first_non_empty : String? = None
  for i = 0; i < values.length(); i = i + 1 {
    let val = values[i]
    if val.length() == 0 {
      continue
    }
    match first_non_empty {
      None => first_non_empty = Some(val)
      Some(_) => ()
    }
    let ms = parse_iso_timestamp_ms(val)
    if !is_finite_double(ms) || ms >= earliest_ms {
      continue
    }
    earliest_ms = ms
    earliest = Some(val)
  }
  match earliest {
    Some(e) => e
    None =>
      match first_non_empty {
        Some(f) => f
        None => fallbackNowIso
      }
  }
}

///|
#export_name("computeLiveOverlayFields")
pub fn compute_live_overlay_fields(
  input : MbtLiveOverlayInput,
) -> MbtLiveOverlayFields {
  let channel_instance_id = match non_empty_str_opt(input.sessionChannelInstanceId) {
    Some(v) => v
    None =>
      match non_empty_str_opt(input.existingChannelInstanceId) {
        Some(v) => v
        None => ""
      }
  }
  if channel_instance_id.length() == 0 {
    return {
      ok: false,
      channelInstanceId: "",
      agentName: "",
      label: "",
      connectedAt: "",
      lastSeenAt: "",
      status: "",
      offlineReason: None,
    }
  }
  let agent_name = match non_empty_str_opt(input.existingAgentName) {
    Some(v) => v
    None =>
      match non_empty_str_opt(input.sessionAgentName) {
        Some(v) => v
        None => "Agent"
      }
  }
  let label = match non_empty_str_opt(input.existingLabel) {
    Some(v) => v
    None => {
      let prefix = match non_empty_str_opt(input.sessionAgentName) {
        Some(v) => v
        None => "agent"
      }
      prefix + ":" + channel_instance_id
    }
  }
  let ts_candidates : FixedArray[String] = [
    match input.existingConnectedAt {
      Some(s) => s
      None => ""
    },
    input.sessionConnectedAt,
    input.nowIso,
  ]
  let connected_at = earliest_iso_timestamp(ts_candidates, input.nowIso)
  let last_seen_at = if input.sessionLastSeenAt.length() > 0 {
    input.sessionLastSeenAt
  } else {
    input.nowIso
  }
  let status = match non_empty_str_opt(input.inputStatus) {
    Some(s) => s
    None =>
      match non_empty_str_opt(input.runInstanceStatus) {
        Some(s) => s
        None => "online"
      }
  }
  let offline_reason = if status == "offline" {
    input.inputOfflineReason
  } else {
    None
  }
  {
    ok: true,
    channelInstanceId: channel_instance_id,
    agentName: agent_name,
    label,
    connectedAt: connected_at,
    lastSeenAt: last_seen_at,
    status,
    offlineReason: offline_reason,
  }
}

///|
#export_name("computeSerializeAgentFields")
pub fn compute_serialize_agent_fields(
  input : MbtSerializeAgentFieldsInput,
) -> MbtSerializeAgentFields {
  let channel_instance_id = match non_empty_str_opt(input.sessionChannelInstanceId) {
    Some(v) => v
    None => "1"
  }
  let status = match input.inputStatus {
    Some(s) => s
    None => input.runInstanceStatus
  }
  let offline_reason = if status == "offline" {
    non_empty_str_opt(input.inputOfflineReason)
  } else {
    None
  }
  let name_part = if input.agentName.length() > 0 {
    input.agentName
  } else {
    "agent"
  }
  {
    channelInstanceId: channel_instance_id,
    label: name_part + ":" + channel_instance_id,
    status,
    offlineReason: offline_reason,
  }
}
