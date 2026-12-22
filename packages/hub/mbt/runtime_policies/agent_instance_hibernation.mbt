///|
const HIB_MAX_ATTACHMENT_BYTES : Int = 16384

///|
const HIB_MAX_FIELD_BYTES : Int = 512

///|
const HIB_MAX_AGE_MS : Double = 900000.0

///|
const HIB_RESTORE_GRACE_MS : Double = 604800000.0

///|
fn hib_varint_bytes(n : Int) -> Int {
  let mut bytes = 1
  let mut v = n.reinterpret_as_uint()
  while v >= 0x80U {
    v = v >> 7
    bytes = bytes + 1
  }
  bytes
}

///|
fn hib_v8_string_max_bytes(s : String) -> Int {
  let len = s.length()
  let mut has_two_byte = false
  for i = 0; i < len; i = i + 1 {
    if cu_at(s, i) > 0xFF {
      has_two_byte = true
      break
    }
  }
  if !has_two_byte {
    1 + hib_varint_bytes(len) + len
  } else {
    let byte_len = len * 2
    2 + hib_varint_bytes(byte_len) + byte_len
  }
}

///|
fn hib_v8_value_max_bytes(j : Json) -> Int {
  match j {
    Null | True | False => 1
    Number(_, ..) => 9
    String(s) => hib_v8_string_max_bytes(s)
    Array(arr) => {
      let len = arr.length()
      let mut total = 1 + hib_varint_bytes(len)
      for i = 0; i < len; i = i + 1 {
        total = total + hib_v8_value_max_bytes(arr[i])
        if total > HIB_MAX_ATTACHMENT_BYTES {
          return total
        }
      }
      total + 1 + hib_varint_bytes(0) + hib_varint_bytes(len)
    }
    Object(m) => {
      let mut total = 1
      let mut count = 0
      for k, v in m {
        count = count + 1
        total = total + hib_v8_string_max_bytes(k) + hib_v8_value_max_bytes(v)
        if total > HIB_MAX_ATTACHMENT_BYTES {
          return total
        }
      }
      total + 1 + hib_varint_bytes(count)
    }
  }
}

///|
fn hib_is_bounded_json(j : Json, serialized : String) -> Bool {
  utf8_byte_length(serialized) <= HIB_MAX_ATTACHMENT_BYTES &&
  2 + hib_v8_value_max_bytes(j) <= HIB_MAX_ATTACHMENT_BYTES
}

///|
fn hib_has_only_keys(m : Map[String, Json], allowed : FixedArray[String]) -> Bool {
  for k, _ in m {
    let mut found = false
    for i = 0; i < allowed.length(); i = i + 1 {
      if allowed[i] == k {
        found = true
        break
      }
    }
    if !found {
      return false
    }
  }
  true
}

///|
fn hib_has_exact_keys(m : Map[String, Json], keys : FixedArray[String]) -> Bool {
  m.length() == keys.length() && hib_has_only_keys(m, keys)
}

///|
fn hib_has_all_keys(m : Map[String, Json], required : FixedArray[String]) -> Bool {
  for i = 0; i < required.length(); i = i + 1 {
    if !m.contains(required[i]) {
      return false
    }
  }
  true
}

///|
fn hib_bounded_string(j : Json?, max_bytes : Int) -> String? {
  match j {
    Some(String(s)) =>
      if s.length() > 0 && utf8_byte_length(s) <= max_bytes {
        Some(s)
      } else {
        None
      }
    _ => None
  }
}

///|
fn hib_valid_date(j : Json?) -> String? {
  match j {
    Some(String(s)) =>
      if is_finite_double(parse_iso_timestamp_ms(s)) {
        Some(s)
      } else {
        None
      }
    _ => None
  }
}

///|
fn hib_valid_expiry(j : Json?, now_ms : Double) -> String? {
  match j {
    Some(String(s)) => {
      let exp = parse_iso_timestamp_ms(s)
      if is_finite_double(exp) &&
         exp > now_ms - HIB_RESTORE_GRACE_MS &&
         exp <= now_ms + HIB_MAX_AGE_MS + 1000.0 {
        Some(s)
      } else {
        None
      }
    }
    _ => None
  }
}

///|
fn sanitize_watermark_val(j : Json) -> Json? {
  let m = match j {
    Object(obj) => obj
    _ => return None
  }
  let allowed : FixedArray[String] = [
    "snapshotAt", "contentRevision", "snapshotFromSequence", "editedVersions",
  ]
  if !hib_has_only_keys(m, allowed) {
    return None
  }
  let snapshot_at = match hib_valid_date(m.get("snapshotAt")) {
    Some(s) => s
    None => return None
  }
  let out : Map[String, Json] = Map([])
  out["snapshotAt"] = Json::string(snapshot_at)
  match m.get("contentRevision") {
    None => ()
    Some(Number(n, ..)) =>
      if is_safe_nonneg_int_double(n) {
        out["contentRevision"] = Json::number(n)
      } else {
        return None
      }
    _ => return None
  }
  match m.get("snapshotFromSequence") {
    None => ()
    Some(Number(n, ..)) =>
      if is_safe_nonneg_int_double(n) {
        out["snapshotFromSequence"] = Json::number(n)
      } else {
        return None
      }
    _ => return None
  }
  match m.get("editedVersions") {
    None => ()
    Some(Object(em)) => {
      if em.length() > 256 {
        return None
      }
      let clean : Map[String, Json] = Map([])
      for id, ver in em {
        if id.length() == 0 || utf8_byte_length(id) > 300 {
          return None
        }
        match ver {
          Number(n, ..) =>
            if is_safe_pos_int_double(n) {
              clean[id] = Json::number(n)
            } else {
              return None
            }
          _ => return None
        }
      }
      if clean.length() > 0 {
        out["editedVersions"] = Json::object(clean)
      }
    }
    _ => return None
  }
  Some(Json::object(out))
}

///|
#export_name("sanitizeRunLaunchContextWatermarkJson")
pub fn sanitize_run_launch_context_watermark_json(valueJson : String) -> String? {
  match parse_json_opt(valueJson) {
    Some(j) =>
      match sanitize_watermark_val(j) {
        Some(out) => Some(compact_json_stringify(out))
        None => None
      }
    None => None
  }
}

///|
#export_name("parseAgentInstanceHibernationAttachmentJson")
pub fn parse_agent_instance_hibernation_attachment_json(
  valueJson : String,
  nowMs : Double,
  normalizedClientPlatform : String?,
  hasClientPlatform : Bool,
  normalizedClientReleaseChannel : String?,
  hasClientReleaseChannel : Bool,
  isLiveInstanceStatus : Bool,
  hasPresentation : Bool,
  sanitizedPresentationJson : String?,
) -> String? {
  let root = match parse_json_opt(valueJson) {
    Some(j) => j
    None => return None
  }
  let root_m = match root {
    Object(m) => m
    _ => return None
  }
  let root_keys : FixedArray[String] = ["version", "domain", "expiresAt", "session"]
  if !hib_has_exact_keys(root_m, root_keys) {
    return None
  }
  match root_m.get("version") {
    Some(Number(n, ..)) => if n != 1.0 { return None }
    _ => return None
  }
  match root_m.get("domain") {
    Some(String("agent_instance")) => ()
    _ => return None
  }
  let expires_at = match hib_valid_expiry(root_m.get("expiresAt"), nowMs) {
    Some(s) => s
    None => return None
  }
  if !hib_is_bounded_json(root, valueJson) {
    return None
  }
  let session_m = match root_m.get("session") {
    Some(Object(m)) => m
    _ => return None
  }
  let session_allowed : FixedArray[String] = [
    "principal", "run", "connectedAt", "lastSeenAt", "clientVersion",
    "clientPlatform", "clientReleaseChannel", "clientProtocolVersion",
    "clientCapabilities", "presentation",
  ]
  let session_req : FixedArray[String] = [
    "principal", "run", "connectedAt", "lastSeenAt",
  ]
  if !hib_has_only_keys(session_m, session_allowed) ||
     !hib_has_all_keys(session_m, session_req) {
    return None
  }
  let connected_at = match hib_valid_date(session_m.get("connectedAt")) {
    Some(s) => s
    None => return None
  }
  let last_seen_at = match hib_valid_date(session_m.get("lastSeenAt")) {
    Some(s) => s
    None => return None
  }
  let client_version : String? = match session_m.get("clientVersion") {
    None => None
    Some(v) =>
      match hib_bounded_string(Some(v), 64) {
        Some(s) => Some(s)
        None => return None
      }
  }
  if hasClientPlatform && normalizedClientPlatform is None {
    return None
  }
  if hasClientReleaseChannel && normalizedClientReleaseChannel is None {
    return None
  }
  let client_protocol_version : Double? = match session_m.get("clientProtocolVersion") {
    None => None
    Some(Number(n, ..)) =>
      if is_safe_pos_int_double(n) {
        Some(n)
      } else {
        return None
      }
    _ => return None
  }
  let client_caps : Array[Json]? = match session_m.get("clientCapabilities") {
    None => None
    Some(Array(arr)) => {
      if arr.length() > 100 {
        return None
      }
      let out : Array[Json] = []
      for i = 0; i < arr.length(); i = i + 1 {
        match hib_bounded_string(Some(arr[i]), 100) {
          Some(s) => out.push(Json::string(s))
          None => return None
        }
      }
      Some(out)
    }
    _ => return None
  }

  let principal_m = match session_m.get("principal") {
    Some(Object(m)) => m
    _ => return None
  }
  let run_m = match session_m.get("run") {
    Some(Object(m)) => m
    _ => return None
  }
  let principal_req : FixedArray[String] = [
    "ownerUserId", "agentId", "agentName", "spaceId", "runId", "executionKey",
    "channelId", "machineId",
  ]
  let principal_allowed : FixedArray[String] = [
    "ownerUserId", "agentId", "agentName", "spaceId", "runId", "executionKey",
    "channelId", "machineId", "hostId", "runKind", "channelWriteAllowed",
  ]
  let run_req : FixedArray[String] = [
    "runId", "agentId", "instanceId", "executionKey", "channelId", "machineId",
    "status", "instanceStatus",
  ]
  let run_allowed : FixedArray[String] = [
    "runId", "agentId", "instanceId", "executionKey", "channelId", "machineId",
    "status", "instanceStatus", "hostId", "kind", "channelDeliveryEnabled",
    "channelInstanceId", "cwd", "repository", "connectionVersion",
    "presenceSequence", "initialJoinSince", "initialJoinWatermark",
  ]
  if !hib_has_only_keys(principal_m, principal_allowed) ||
     !hib_has_all_keys(principal_m, principal_req) ||
     !hib_has_only_keys(run_m, run_allowed) ||
     !hib_has_all_keys(run_m, run_req) {
    return None
  }
  let p_vals : Map[String, String] = Map([])
  for i = 0; i < principal_req.length(); i = i + 1 {
    let k = principal_req[i]
    match hib_bounded_string(principal_m.get(k), HIB_MAX_FIELD_BYTES) {
      Some(s) => p_vals[k] = s
      None => return None
    }
  }
  let r_vals : Map[String, String] = Map([])
  for i = 0; i < 6; i = i + 1 {
    let k = run_req[i]
    match hib_bounded_string(run_m.get(k), HIB_MAX_FIELD_BYTES) {
      Some(s) => r_vals[k] = s
      None => return None
    }
  }
  let p_host_id = match principal_m.get("hostId") {
    None => ""
    Some(String("")) => ""
    Some(v) =>
      match hib_bounded_string(Some(v), 160) {
        Some(s) => s
        None => return None
      }
  }
  let r_host_id = match run_m.get("hostId") {
    None => ""
    Some(String("")) => ""
    Some(v) =>
      match hib_bounded_string(Some(v), 160) {
        Some(s) => s
        None => return None
      }
  }
  match run_m.get("channelDeliveryEnabled") {
    None | Some(True) => ()
    _ => return None
  }
  let r_channel_instance_id : String? = match run_m.get("channelInstanceId") {
    None => None
    Some(v) =>
      match hib_bounded_string(Some(v), HIB_MAX_FIELD_BYTES) {
        Some(s) => Some(s)
        None => return None
      }
  }
  let r_cwd : String? = match run_m.get("cwd") {
    None => None
    Some(v) =>
      match hib_bounded_string(Some(v), 2048) {
        Some(s) => Some(s)
        None => return None
      }
  }
  let r_repo : String? = match run_m.get("repository") {
    None => None
    Some(v) =>
      match hib_bounded_string(Some(v), 2048) {
        Some(s) => Some(s)
        None => return None
      }
  }
  let r_conn_ver : Double? = match run_m.get("connectionVersion") {
    None => None
    Some(Number(n, ..)) =>
      if is_safe_pos_int_double(n) {
        Some(n)
      } else {
        return None
      }
    _ => return None
  }
  let r_pres_seq : Double? = match run_m.get("presenceSequence") {
    None => None
    Some(Number(n, ..)) =>
      if is_safe_pos_int_double(n) {
        Some(n)
      } else {
        return None
      }
    _ => return None
  }
  let r_join_since : String? = match run_m.get("initialJoinSince") {
    None => None
    Some(v) =>
      match hib_valid_date(Some(v)) {
        Some(s) => Some(s)
        None => return None
      }
  }
  let r_watermark : Json? = match run_m.get("initialJoinWatermark") {
    None => None
    Some(v) =>
      match sanitize_watermark_val(v) {
        Some(w) => Some(w)
        None => return None
      }
  }
  match run_m.get("kind") {
    None | Some(String("channel-instance")) => ()
    _ => return None
  }
  match principal_m.get("runKind") {
    None | Some(String("channel-instance")) => ()
    _ => return None
  }
  match principal_m.get("channelWriteAllowed") {
    None | Some(True) => ()
    _ => return None
  }
  let run_status = match run_m.get("status") {
    Some(String("starting")) => "starting"
    Some(String("running")) => "running"
    _ => return None
  }
  if !isLiveInstanceStatus {
    return None
  }
  let run_instance_status = match run_m.get("instanceStatus") {
    Some(String(s)) => s
    _ => return None
  }
  if r_vals["runId"] != p_vals["runId"] ||
     r_vals["agentId"] != p_vals["agentId"] ||
     r_vals["executionKey"] != p_vals["executionKey"] ||
     r_vals["channelId"] != p_vals["channelId"] ||
     r_vals["machineId"] != p_vals["machineId"] {
    return None
  }

  let presentation_json : Json? = if hasPresentation {
    match sanitizedPresentationJson {
      Some(ps) =>
        match parse_json_opt(ps) {
          Some(pj) => Some(pj)
          None => return None
        }
      None => return None
    }
  } else {
    None
  }

  let principal_out : Map[String, Json] = Map([])
  for i = 0; i < principal_req.length(); i = i + 1 {
    let k = principal_req[i]
    principal_out[k] = Json::string(p_vals[k])
  }
  principal_out["hostId"] = Json::string(p_host_id)

  let run_out : Map[String, Json] = Map([])
  run_out["runId"] = Json::string(r_vals["runId"])
  run_out["agentId"] = Json::string(r_vals["agentId"])
  run_out["instanceId"] = Json::string(r_vals["instanceId"])
  run_out["executionKey"] = Json::string(r_vals["executionKey"])
  run_out["channelId"] = Json::string(r_vals["channelId"])
  run_out["machineId"] = Json::string(r_vals["machineId"])
  run_out["hostId"] = Json::string(r_host_id)
  run_out["status"] = Json::string(run_status)
  run_out["instanceStatus"] = Json::string(run_instance_status)
  match r_conn_ver {
    Some(n) => run_out["connectionVersion"] = Json::number(n)
    None => ()
  }
  match r_pres_seq {
    Some(n) => run_out["presenceSequence"] = Json::number(n)
    None => ()
  }
  match r_channel_instance_id {
    Some(s) => run_out["channelInstanceId"] = Json::string(s)
    None => ()
  }
  match r_cwd {
    Some(s) => run_out["cwd"] = Json::string(s)
    None => ()
  }
  match r_repo {
    Some(s) => run_out["repository"] = Json::string(s)
    None => ()
  }
  match r_join_since {
    Some(s) => run_out["initialJoinSince"] = Json::string(s)
    None => ()
  }
  match r_watermark {
    Some(w) => run_out["initialJoinWatermark"] = w
    None => ()
  }

  let session_out : Map[String, Json] = Map([])
  session_out["principal"] = Json::object(principal_out)
  session_out["run"] = Json::object(run_out)
  session_out["connectedAt"] = Json::string(connected_at)
  session_out["lastSeenAt"] = Json::string(last_seen_at)
  match client_version {
    Some(s) => session_out["clientVersion"] = Json::string(s)
    None => ()
  }
  match client_protocol_version {
    Some(n) => session_out["clientProtocolVersion"] = Json::number(n)
    None => ()
  }
  match normalizedClientPlatform {
    Some(s) => if s.length() > 0 { session_out["clientPlatform"] = Json::string(s) }
    None => ()
  }
  match normalizedClientReleaseChannel {
    Some(s) => if s.length() > 0 { session_out["clientReleaseChannel"] = Json::string(s) }
    None => ()
  }
  match client_caps {
    Some(c) => session_out["clientCapabilities"] = Json::array(c)
    None => ()
  }
  match presentation_json {
    Some(p) => session_out["presentation"] = p
    None => ()
  }

  let parsed_out : Map[String, Json] = Map([])
  parsed_out["version"] = Json::number(1.0)
  parsed_out["domain"] = Json::string("agent_instance")
  parsed_out["expiresAt"] = Json::string(expires_at)
  parsed_out["session"] = Json::object(session_out)
  let parsed_json = Json::object(parsed_out)
  let serialized = compact_json_stringify(parsed_json)
  if hib_is_bounded_json(parsed_json, serialized) {
    Some(serialized)
  } else {
    None
  }
}
