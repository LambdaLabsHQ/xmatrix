///|
/// Effect-as-Data pure validation, frame filtering & delivery planning for `human-port.ts`.

///|
const CAP_PRESENCE_DIGEST : Int = 1

///|
const CAP_PRESENCE_COVERAGE : Int = 2

///|
const CAP_INSTANCE_RECORDS : Int = 4

///|
const CAP_BROWSER_READ : Int = 8

///|
const CAP_INSTANCE_LIVE : Int = 16

///|
const CAP_WORKING_PRESENCE : Int = 32

///|
const CAP_WORKING_PRESENCE_CHAR_SPAN : Int = 64

///|
const CAP_LIVE_BLOCK_DRAFT : Int = 128

///|
const CAP_BLOCK_STREAM : Int = 256

///|
#export_name("isMobileHumanPlatformMbt")
pub fn is_mobile_human_platform(platform : String) -> Bool {
  platform == "ios" || platform == "android"
}

///|
#export_name("isMobileGlobalAttentionEventMbt")
pub fn is_mobile_global_attention_event(event_type : String) -> Bool {
  event_type == "channel_mention" ||
  event_type == "channel_attention_updated" ||
  event_type == "agent_spawn_started" ||
  event_type == "agent_spawn_finished"
}

///|
#export_name("humanCompatibilityComponentMbt")
pub fn human_compatibility_component(client : String) -> String {
  let n = to_ascii_lower(trim_str(client))
  if n == "cli" || starts_with(n, "xmatrix-cli") {
    "cli"
  } else if n == "web" || n == "desktop" || n == "ios" || n == "android" {
    "app"
  } else {
    ""
  }
}

///|
#export_name("humanSessionAcceptsFrameMbt")
pub fn human_session_accepts_frame(
  caps_mask : Int,
  message_type : String,
) -> Bool {
  if message_type == "browser_read_requested" {
    (caps_mask & CAP_BROWSER_READ) != 0
  } else if message_type == "working_presence" {
    (caps_mask & CAP_WORKING_PRESENCE) != 0
  } else if message_type == "channel_live_block_draft" {
    (caps_mask & CAP_LIVE_BLOCK_DRAFT) != 0
  } else if message_type == "channel_block_state" {
    (caps_mask & CAP_BLOCK_STREAM) != 0
  } else if message_type == "instance_records" ||
    message_type == "instance_activity" {
    (caps_mask & CAP_INSTANCE_RECORDS) != 0
  } else {
    true
  }
}

///|
#export_name("humanLiveFrameDeliverableMbt")
pub fn human_live_frame_deliverable(
  has_focus : Bool,
  focused_channel_id : String,
  caps_mask : Int,
  frame_type : String,
  frame_channel_id : String,
) -> Bool {
  if !has_focus || frame_channel_id != focused_channel_id {
    return false
  }
  if frame_type == "instance_live" {
    (caps_mask & CAP_INSTANCE_LIVE) != 0
  } else if frame_type == "working_presence" {
    (caps_mask & CAP_WORKING_PRESENCE) != 0
  } else if frame_type == "channel_live_block_draft" {
    (caps_mask & CAP_LIVE_BLOCK_DRAFT) != 0
  } else if frame_type == "channel_block_state" {
    (caps_mask & CAP_BLOCK_STREAM) != 0
  } else {
    true
  }
}

///|
#export_name("parseHumanConnectDeviceJson")
pub fn parse_human_connect_device_json(device_json : String) -> String {
  let device = parse_json_obj(device_json).unwrap_or(Map([]))
  let out : Map[String, Json] = Map([])
  let client = trim_str(obj_str_or(device, "client", ""))
  let label = trim_str(obj_str_or(device, "label", ""))
  let version = trim_str(obj_str_or(device, "version", ""))
  if client.length() > 0 {
    out.set("deviceClient", j_str(client))
  }
  if label.length() > 0 {
    out.set("deviceLabel", j_str(label))
  }
  if version.length() > 0 {
    out.set("clientVersion", j_str(version))
  }
  match obj_num(device, "protocolVersion") {
    Some(n) if is_safe_int_double(n) => out.set("clientProtocolVersion", j_num(n))
    _ => ()
  }
  let mut mask = 0
  match obj_arr(device, "capabilities") {
    Some(caps) =>
      for c in caps {
        match c {
          String(s) =>
            if s == "presence_digest" {
              mask = mask | CAP_PRESENCE_DIGEST
              out.set("presenceDigest", j_bool(true))
            } else if s == "presence_coverage_v1" {
              mask = mask | CAP_PRESENCE_COVERAGE
              out.set("presenceCoverage", j_bool(true))
            } else if s == "instance_records_v1" {
              mask = mask | CAP_INSTANCE_RECORDS
              out.set("instanceRecords", j_bool(true))
            } else if s == "browser_read_v1" {
              mask = mask | CAP_BROWSER_READ
              out.set("browserRead", j_bool(true))
            } else if s == "instance_live_v1" {
              mask = mask | CAP_INSTANCE_LIVE
              out.set("instanceLive", j_bool(true))
            } else if s == "working_presence_v1" {
              mask = mask | CAP_WORKING_PRESENCE
              out.set("workingPresence", j_bool(true))
            } else if s == "working_presence_char_span_v1" {
              mask = mask | CAP_WORKING_PRESENCE_CHAR_SPAN
              out.set("workingPresenceCharSpan", j_bool(true))
            } else if s == "live_block_draft_v1" {
              mask = mask | CAP_LIVE_BLOCK_DRAFT
              out.set("liveBlockDraft", j_bool(true))
            } else if s == "block_stream_v1" {
              mask = mask | CAP_BLOCK_STREAM
              out.set("blockStream", j_bool(true))
            }
          _ => ()
        }
      }
    None => ()
  }
  out.set("capsMask", j_int(mask))
  j_obj(out).stringify()
}

///|
#export_name("refusedClientFieldsJson")
pub fn refused_client_fields_json(device_json : String) -> String {
  let device = match parse_json_obj(device_json) {
    Some(m) => m
    None => return "{}"
  }
  let out : Map[String, Json] = Map([])
  let keys : FixedArray[String] = ["client", "version", "platform", "protocolVersion"]
  for k in keys {
    match obj_get(device, k) {
      Some(String(s)) => out.set(k, j_str(sub_str(s, 0, 64)))
      Some(Number(n, ..)) => out.set(k, j_str(sub_str(n.to_string(), 0, 64)))
      _ => ()
    }
  }
  j_obj(out).stringify()
}

///|
#export_name("validateHumanAuthenticationMbt")
pub fn validate_human_authentication(
  token : String,
  connected_type : String,
  user_id : String,
  connected_user_id : String,
  message_request_id : String,
  connected_request_id : String,
) -> Bool {
  trim_str(token).length() > 0 &&
  connected_type == "human_connected" &&
  user_id.length() > 0 &&
  connected_user_id == user_id &&
  connected_request_id == message_request_id
}

///|
pub(all) struct FocusChannelValidation {
  ok : Bool
  error : String
}

///|
#export_name("validateFocusChannelMessageJson")
pub fn validate_focus_channel_message_json(msg_json : String) -> FocusChannelValidation {
  let obj = parse_json_obj(msg_json).unwrap_or(Map([]))
  match obj_get(obj, "channelId") {
    Some(Null) => ()
    Some(String(s)) if trim_str(s).length() > 0 => ()
    _ =>
      return { ok: false, error: "channelId must be a non-empty string or null" }
  }
  match obj_get(obj, "historyLimit") {
    None => ()
    Some(Number(n, ..)) if is_safe_int_double(n) && n >= 1.0 && n <= 50.0 => ()
    _ =>
      return {
        ok: false,
        error: "historyLimit must be an integer between 1 and 50",
      }
  }
  match obj_get(obj, "order") {
    None => ()
    Some(String(s)) if s == "sequence" || s == "position" => ()
    _ => return { ok: false, error: "order must be sequence or position" }
  }
  match obj_get(obj, "knownContentRevision") {
    None => ()
    Some(Number(n, ..)) if is_safe_int_double(n) && n >= 0.0 => ()
    _ =>
      return {
        ok: false,
        error: "knownContentRevision must be a non-negative safe integer",
      }
  }
  match obj_get(obj, "knownHeadSequence") {
    None => ()
    Some(Number(n, ..)) if is_safe_int_double(n) && n >= 0.0 => ()
    _ =>
      return {
        ok: false,
        error: "knownHeadSequence must be a non-negative safe integer",
      }
  }
  { ok: true, error: "" }
}

///|
#export_name("validateHumanChannelIdMbt")
pub fn validate_human_channel_id(raw : String) -> String {
  let t = trim_str(raw)
  if t.length() > 0 && t.length() <= 180 {
    t
  } else {
    ""
  }
}

///|
pub(all) struct ConnectFailureClosePlan {
  action : String
  closeCode : Int
  reason : String
}

///|
#export_name("planHumanConnectFailureCloseMbt")
pub fn plan_human_connect_failure_close(
  failure_code : String,
  auth_invalid_code : String,
  auth_required_close_code : Int,
  has_session : Bool,
) -> ConnectFailureClosePlan {
  if failure_code == auth_invalid_code {
    {
      action: "hold_auth_invalid",
      closeCode: auth_required_close_code,
      reason: "Sign in again",
    }
  } else if failure_code == "human_rate_limited" {
    { action: "hold", closeCode: 1013, reason: "Try again later" }
  } else if !has_session {
    { action: "close", closeCode: 1013, reason: "Try again later" }
  } else {
    { action: "none", closeCode: 0, reason: "" }
  }
}

///|
#export_name("planHumanChannelDeliveryFrameJson")
pub fn plan_human_channel_delivery_frame_json(
  input_json : String,
  message_json : String,
  is_valid_update : Bool,
  recipient_user_id : String,
) -> String {
  let input = match parse_json_obj(input_json) {
    Some(m) => m
    None => return "{\"ok\":false}"
  }
  let message = match parse_json_obj(message_json) {
    Some(m) => m
    None => return "{\"ok\":false}"
  }
  let mut has_recipient = false
  match obj_arr(input, "recipientUserIds") {
    Some(arr) =>
      for item in arr {
        match item {
          String(s) if trim_str(s).length() > 0 => {
            has_recipient = true
            break
          }
          _ => ()
        }
      }
    None => ()
  }
  if !has_recipient {
    return "{\"ok\":false}"
  }
  let delivery_kind = obj_str_or(input, "deliveryKind", "")
  let out : Map[String, Json] = Map([])
  if delivery_kind == "update" {
    if !is_valid_update {
      return "{\"ok\":false}"
    }
    let frame : Map[String, Json] = Map([])
    frame.set("type", j_str("channel_message_updated"))
    frame.set("channelId", j_str(obj_str_or(message, "channelId", "")))
    frame.set("message", j_obj(message))
    match obj_obj(input, "contentAuthority") {
      Some(ca) =>
        match (obj_num(ca, "protocolVersion"), obj_num(ca, "contentRevision")) {
          (Some(pv), Some(rev)) if pv == 1.0 && is_safe_int_double(rev) && rev >= 0.0 => {
            let ca_out : Map[String, Json] = Map([])
            ca_out.set("protocolVersion", j_int(1))
            ca_out.set("contentRevision", j_num(rev))
            frame.set("contentAuthority", j_obj(ca_out))
          }
          _ => ()
        }
      None => ()
    }
    let has_deleted = obj_str_or(message, "deletedAt", "").length() > 0
    let has_recalled = obj_str_or(message, "recalledAt", "").length() > 0
    out.set("ok", j_bool(true))
    out.set("frame", j_obj(frame))
    out.set("isEditOnlyUpdate", j_bool(!has_deleted && !has_recalled))
    return j_obj(out).stringify()
  }

  let frame : Map[String, Json] = Map([])
  frame.set("type", j_str("channel_message_received"))
  frame.set("message", j_obj(message))
  let client_msg_id = trim_str(obj_str_or(input, "clientMessageId", ""))
  if client_msg_id.length() > 0 {
    frame.set("clientMessageId", j_str(client_msg_id))
  }
  if recipient_user_id.length() > 0 {
    match obj_arr(input, "recipientNotifications") {
      Some(notifs) =>
        for item in notifs {
          match item {
            Object(nm) if obj_str_or(nm, "userId", "") == recipient_user_id => {
              match obj_get(nm, "notification") {
                Some(nval) =>
                  match nval {
                    Null => ()
                    _ => frame.set("notification", nval)
                  }
                None => ()
              }
              break
            }
            _ => ()
          }
        }
      None => ()
    }
  }
  out.set("ok", j_bool(true))
  out.set("frame", j_obj(frame))
  out.set("isEditOnlyUpdate", j_bool(false))
  j_obj(out).stringify()
}

///|
#export_name("extractRecipientUserIdsMbt")
pub fn extract_recipient_user_ids(raw_json : String) -> FixedArray[String] {
  let arr = parse_json_arr(raw_json).unwrap_or([])
  let seen : Map[String, Bool] = Map([])
  let out : Array[String] = []
  for item in arr {
    match item {
      String(s) => {
        let t = trim_str(s)
        if t.length() > 0 && !seen.contains(t) {
          seen.set(t, true)
          out.push(t)
        }
      }
      _ => ()
    }
  }
  FixedArray::from_array(out)
}

///|
#export_name("planHumanLiveBlockDraftErrorMbt")
pub fn plan_human_live_block_draft_error(outcome : String) -> String {
  if outcome == "not_found" {
    "Channel not found"
  } else if outcome == "forbidden" {
    "Write access is required to edit this Channel"
  } else {
    ""
  }
}

///|
#export_name("planDeliverToUserActivitySplitJson")
pub fn plan_deliver_to_user_activity_split_json(
  activities_json : String,
  has_focus : Bool,
  focused_channel_id : String,
) -> String {
  let arr = parse_json_arr(activities_json).unwrap_or([])
  let focused : Array[Json] = []
  let unfocused : Array[Json] = []
  for item in arr {
    match item {
      Object(m) => {
        let ch = obj_str_or(m, "channelId", "")
        if has_focus && ch == focused_channel_id {
          focused.push(item)
        } else {
          unfocused.push(item)
        }
      }
      _ => ()
    }
  }
  let out : Map[String, Json] = Map([])
  out.set("focused", j_arr(focused))
  out.set("unfocused", j_arr(unfocused))
  j_obj(out).stringify()
}

///|
#export_name("planHumanDeliverRecordsFilterJson")
pub fn plan_human_deliver_records_filter_json(
  records_json : String,
  has_focus : Bool,
  focused_channel_id : String,
) -> String {
  let arr = parse_json_arr(records_json).unwrap_or([])
  let focused : Array[Json] = []
  for item in arr {
    match item {
      Object(m) =>
        if has_focus && obj_str_or(m, "channelId", "") == focused_channel_id {
          focused.push(item)
        }
      _ => ()
    }
  }
  let out : Map[String, Json] = Map([])
  out.set("empty", j_bool(focused.length() == 0))
  out.set("unchanged", j_bool(focused.length() == arr.length()))
  out.set("records", j_arr(focused))
  j_obj(out).stringify()
}

///|
#export_name("buildHumanRuntimeSessionJson")
pub fn build_human_runtime_session_json(
  user_json : String,
  now_iso : String,
  device_json : String,
  platform : String,
  release_channel : String,
) -> String {
  let parsed_dev = parse_json_obj(parse_human_connect_device_json(device_json)).unwrap_or(
    Map([]),
  )
  parsed_dev.remove("capsMask")
  parsed_dev.set("user", parse_json_opt(user_json).unwrap_or(j_obj(Map([]))))
  parsed_dev.set("connectedAt", j_str(now_iso))
  parsed_dev.set("lastSeenAt", j_str(now_iso))
  parsed_dev.set("focusedChannelId", Json::null())
  if platform.length() > 0 {
    parsed_dev.set("platform", j_str(platform))
  }
  if release_channel.length() > 0 {
    parsed_dev.set("releaseChannel", j_str(release_channel))
  }
  j_obj(parsed_dev).stringify()
}
