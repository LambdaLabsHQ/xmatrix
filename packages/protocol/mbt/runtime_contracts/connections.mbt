///|
fn has_only_allowed_keys(
  m : Map[String, Json],
  allowed : FixedArray[String],
) -> Bool {
  for k, _ in m {
    let mut ok = false
    for i = 0; i < allowed.length(); i = i + 1 {
      if allowed[i] == k {
        ok = true
        break
      }
    }
    if !ok {
      return false
    }
  }
  true
}

///|
fn decode_pos_int_double(j : Json?) -> Double? {
  match j {
    Some(Number(d, ..)) =>
      if is_safe_int_double(d) && d >= 1.0 {
        Some(d)
      } else {
        None
      }
    _ => None
  }
}

///|
fn decode_str_bounded(
  j : Json?,
  max_len : Int,
  allow_empty : Bool,
) -> String? {
  match j {
    Some(String(s)) => {
      if max_len >= 0 && s.length() > max_len {
        return None
      }
      if !allow_empty && s.length() == 0 {
        return None
      }
      Some(s)
    }
    _ => None
  }
}

///|
fn decode_trace_bytes(j : Json?, max_bytes : Int) -> String? {
  match j {
    Some(String(s)) =>
      if s.length() > 0 && utf8_byte_len(s) <= max_bytes {
        Some(s)
      } else {
        None
      }
    _ => None
  }
}

///|
fn decode_opt_trace_bytes(
  m : Map[String, Json],
  key : String,
  max_bytes : Int,
) -> (Bool, String?) {
  match m.get(key) {
    None => (true, None)
    Some(v) =>
      if is_sentinel_kind(v, "u") {
        (true, None)
      } else {
        match decode_trace_bytes(Some(v), max_bytes) {
          Some(s) => (true, Some(s))
          None => (false, None)
        }
      }
  }
}

///|
fn decode_opt_iso(m : Map[String, Json], key : String) -> (Bool, String?) {
  match m.get(key) {
    None => (true, None)
    Some(v) =>
      if is_sentinel_kind(v, "u") {
        (true, None)
      } else {
        match v {
          String(s) =>
            match parse_rfc3339_instant(s) {
              Some(_) => (true, Some(s))
              None => (false, None)
            }
          _ => (false, None)
        }
      }
  }
}

///|
fn starts_with_http_scheme(s : String, case_insensitive : Bool) -> Bool {
  if case_insensitive {
    starts_with_ci_at(s, 0, "http://") || starts_with_ci_at(s, 0, "https://")
  } else {
    starts_with_at(s, 0, "http://") || starts_with_at(s, 0, "https://")
  }
}

///|
#export_name("parseBrowserReadAnswerJson")
pub fn parse_browser_read_answer_json(raw_json : String) -> String? {
  let m = match unwrap_sentinel_root(raw_json) {
    Some(j) =>
      match as_plain_obj(j) {
        Some(obj) => obj
        None => return None
      }
    None => return None
  }
  match m.get("refusal") {
    Some(String(r)) =>
      if r.length() <= 500 {
        let out : Map[String, Json] = Map([])
        out["refusal"] = Json::string(r)
        return Some(Json::object(out).stringify())
      } else {
        return None
      }
    _ => ()
  }
  let title = match decode_str_bounded(m.get("title"), 300, true) {
    Some(v) => v
    None => return None
  }
  let href = match decode_str_bounded(m.get("href"), 2000, false) {
    Some(v) =>
      if starts_with_http_scheme(v, false) {
        v
      } else {
        return None
      }
    None => return None
  }
  let text = match decode_str_bounded(m.get("text"), 200_000, true) {
    Some(v) => v
    None => return None
  }
  let out : Map[String, Json] = Map([])
  out["title"] = Json::string(title)
  out["href"] = Json::string(href)
  out["text"] = Json::string(text)
  match m.get("pages") {
    Some(Array(items)) => {
      let pages : Array[Json] = []
      let lim = if items.length() < 8 { items.length() } else { 8 }
      for i = 0; i < lim; i = i + 1 {
        match as_plain_obj(items[i]) {
          Some(pm) =>
            match get_opt_str(pm, "href") {
              Some(phref) =>
                if phref.length() <= 2000 && starts_with_http_scheme(phref, true) {
                  let ptitle = match get_opt_str(pm, "title") {
                    Some(t) => slice_str(trim_js(t), 0, 300)
                    None => ""
                  }
                  let po : Map[String, Json] = Map([])
                  po["title"] = Json::string(ptitle)
                  po["href"] = Json::string(phref)
                  pages.push(Json::object(po))
                }
              None => ()
            }
          None => ()
        }
      }
      if pages.length() > 0 {
        out["pages"] = Json::array(pages)
      }
    }
    _ => ()
  }
  Some(Json::object(out).stringify())
}

///|
let trace_grant_keys : FixedArray[String] = [
  "id",
  "ownerUserId",
  "ownerLabel",
  "viewerUserId",
  "viewerLabel",
  "agentId",
  "agentName",
  "instanceId",
  "channelId",
  "duration",
  "status",
  "reason",
  "requestedAt",
  "decidedAt",
  "expiresAt",
  "version",
]

///|
fn decode_trace_access_grant_obj(j : Json) -> (Json, String)? {
  let m = match as_plain_obj(j) {
    Some(obj) => obj
    None => return None
  }
  if !has_only_allowed_keys(m, trace_grant_keys) {
    return None
  }
  let id = match decode_trace_bytes(m.get("id"), 200) {
    Some(v) => v
    None => return None
  }
  let owner_user_id = match decode_trace_bytes(m.get("ownerUserId"), 200) {
    Some(v) => v
    None => return None
  }
  let (ok_ol, owner_label) = decode_opt_trace_bytes(m, "ownerLabel", 800)
  if !ok_ol {
    return None
  }
  let viewer_user_id = match decode_trace_bytes(m.get("viewerUserId"), 200) {
    Some(v) => v
    None => return None
  }
  if owner_user_id == viewer_user_id {
    return None
  }
  let (ok_vl, viewer_label) = decode_opt_trace_bytes(m, "viewerLabel", 800)
  if !ok_vl {
    return None
  }
  let agent_id = match decode_trace_bytes(m.get("agentId"), 200) {
    Some(v) => v
    None => return None
  }
  let (ok_an, agent_name) = decode_opt_trace_bytes(m, "agentName", 800)
  if !ok_an {
    return None
  }
  let (ok_ii, instance_id) = decode_opt_trace_bytes(m, "instanceId", 200)
  if !ok_ii {
    return None
  }
  let (ok_ci, channel_id) = decode_opt_trace_bytes(m, "channelId", 180)
  if !ok_ci {
    return None
  }
  let duration = match get_opt_str(m, "duration") {
    Some("permanent" | "channel" | "once" as d) => d
    _ => return None
  }
  let status = match get_opt_str(m, "status") {
    Some("pending" | "approved" | "denied" | "revoked" | "expired" as st) => st
    _ => return None
  }
  let (ok_rs, reason) = decode_opt_trace_bytes(m, "reason", 2000)
  if !ok_rs {
    return None
  }
  let requested_at_str = match get_opt_str(m, "requestedAt") {
    Some(s) => s
    None => return None
  }
  let requested_ns = match parse_rfc3339_instant(requested_at_str) {
    Some(v) => v
    None => return None
  }
  let (ok_dec, decided_at_str) = decode_opt_iso(m, "decidedAt")
  if !ok_dec {
    return None
  }
  let (ok_exp, expires_at_str) = decode_opt_iso(m, "expiresAt")
  if !ok_exp {
    return None
  }
  let version = match decode_pos_int_double(m.get("version")) {
    Some(v) => v
    None => return None
  }
  if status == "pending" {
    if decided_at_str is Some(_) {
      return None
    }
  } else if status != "expired" && decided_at_str is None {
    return None
  }
  let expires_ns = match expires_at_str {
    Some(s) => parse_rfc3339_instant(s)
    None => None
  }
  let decided_ns = match decided_at_str {
    Some(s) => parse_rfc3339_instant(s)
    None => None
  }
  match expires_ns {
    Some(exp) => {
      let c = cmp_rfc3339_instant(exp, requested_ns)
      if c < 0 || (c == 0 && status != "expired") {
        return None
      }
    }
    None => ()
  }
  match decided_ns {
    Some(dec) => {
      if cmp_rfc3339_instant(dec, requested_ns) < 0 {
        return None
      }
      match expires_ns {
        Some(exp) =>
          if status != "expired" && cmp_rfc3339_instant(dec, exp) >= 0 {
            return None
          }
        None => ()
      }
    }
    None => ()
  }
  let out : Map[String, Json] = Map([])
  out["id"] = Json::string(id)
  out["ownerUserId"] = Json::string(owner_user_id)
  match owner_label {
    Some(v) => out["ownerLabel"] = Json::string(v)
    None => ()
  }
  out["viewerUserId"] = Json::string(viewer_user_id)
  match viewer_label {
    Some(v) => out["viewerLabel"] = Json::string(v)
    None => ()
  }
  out["agentId"] = Json::string(agent_id)
  match agent_name {
    Some(v) => out["agentName"] = Json::string(v)
    None => ()
  }
  match instance_id {
    Some(v) => out["instanceId"] = Json::string(v)
    None => ()
  }
  match channel_id {
    Some(v) => out["channelId"] = Json::string(v)
    None => ()
  }
  out["duration"] = Json::string(duration)
  out["status"] = Json::string(status)
  match reason {
    Some(v) => out["reason"] = Json::string(v)
    None => ()
  }
  out["requestedAt"] = Json::string(requested_at_str)
  match decided_at_str {
    Some(v) => out["decidedAt"] = Json::string(v)
    None => ()
  }
  match expires_at_str {
    Some(v) => out["expiresAt"] = Json::string(v)
    None => ()
  }
  out["version"] = Json::number(version)
  Some((Json::object(out), status))
}

///|
#export_name("parseTraceAccessGrantJson")
pub fn parse_trace_access_grant_json(raw_json : String) -> String? {
  match unwrap_sentinel_root(raw_json) {
    Some(j) =>
      match decode_trace_access_grant_obj(j) {
        Some((obj, _)) => Some(obj.stringify())
        None => None
      }
    None => None
  }
}

///|
#export_name("parseHumanTraceAccessServerMessageJson")
pub fn parse_human_trace_access_server_message_json(raw_json : String) -> String? {
  let m = match unwrap_sentinel_root(raw_json) {
    Some(j) =>
      match as_plain_obj(j) {
        Some(obj) => obj
        None => return None
      }
    None => return None
  }
  if !has_only_allowed_keys(m, ["type", "grant"]) {
    return None
  }
  let msg_type = match get_opt_str(m, "type") {
    Some("trace_access_requested" | "trace_access_updated" as t) => t
    _ => return None
  }
  let grant_json = match m.get("grant") {
    Some(gj) => gj
    None => return None
  }
  let (decoded_grant, status) = match decode_trace_access_grant_obj(grant_json) {
    Some(v) => v
    None => return None
  }
  let ok = if msg_type == "trace_access_requested" {
    status == "pending"
  } else {
    status != "pending"
  }
  if !ok {
    return None
  }
  let out : Map[String, Json] = Map([])
  out["type"] = Json::string(msg_type)
  out["grant"] = decoded_grant
  Some(Json::object(out).stringify())
}

///|
#export_name("parseHumanChannelCatalogChangedMessageJson")
pub fn parse_human_channel_catalog_changed_message_json(
  raw_json : String,
) -> String? {
  let m = match unwrap_sentinel_root(raw_json) {
    Some(j) =>
      match as_plain_obj(j) {
        Some(obj) => obj
        None => return None
      }
    None => return None
  }
  if !has_only_allowed_keys(m, ["type", "spaceId", "revision"]) {
    return None
  }
  match get_opt_str(m, "type") {
    Some("space_channel_catalog_changed") => ()
    _ => return None
  }
  let space_id = match decode_str_bounded(m.get("spaceId"), 200, false) {
    Some(v) => v
    None => return None
  }
  let rev = match decode_pos_int_double(m.get("revision")) {
    Some(v) => v
    None => return None
  }
  let out : Map[String, Json] = Map([])
  out["type"] = Json::string("space_channel_catalog_changed")
  out["spaceId"] = Json::string(space_id)
  out["revision"] = Json::number(rev)
  Some(Json::object(out).stringify())
}

///|
#export_name("parseHumanWorkspaceResourceChangedMessageJson")
pub fn parse_human_workspace_resource_changed_message_json(
  raw_json : String,
) -> String? {
  let m = match unwrap_sentinel_root(raw_json) {
    Some(j) =>
      match as_plain_obj(j) {
        Some(obj) => obj
        None => return None
      }
    None => return None
  }
  if !has_only_allowed_keys(m, ["type", "spaceId", "resource", "channelId", "revision"]) {
    return None
  }
  match get_opt_str(m, "type") {
    Some("workspace_resource_changed") => ()
    _ => return None
  }
  let space_id = match decode_str_bounded(m.get("spaceId"), 200, false) {
    Some(v) => v
    None => return None
  }
  let resource = match get_opt_str(m, "resource") {
    Some(
      "channel_transfers" | "cross_space_reads" | "connector_action_requests" | "launch_targets" | "page_comments" as r
    ) => r
    _ => return None
  }
  let channel_id : String? = match m.get("channelId") {
    None => None
    Some(v) =>
      if is_sentinel_kind(v, "u") {
        None
      } else {
        match decode_str_bounded(Some(v), 200, false) {
          Some(s) => Some(s)
          None => return None
        }
      }
  }
  let rev = match decode_pos_int_double(m.get("revision")) {
    Some(v) => v
    None => return None
  }
  let out : Map[String, Json] = Map([])
  out["type"] = Json::string("workspace_resource_changed")
  out["spaceId"] = Json::string(space_id)
  out["resource"] = Json::string(resource)
  match channel_id {
    Some(cid) => out["channelId"] = Json::string(cid)
    None => ()
  }
  out["revision"] = Json::number(rev)
  Some(Json::object(out).stringify())
}

///|
pub(all) struct MachineDaemonContractConstants {
  spawn_inline_auth_capability : String
  spawn_inline_launch_context_capability : String
  sleep_capability : String
  cli_release_capability : String
  cli_update_check_capability : String
  cli_update_check_coalesce_ms : Int
}

///|
#export_name("machineDaemonContractConstants")
pub fn machine_daemon_contract_constants() -> MachineDaemonContractConstants {
  {
    spawn_inline_auth_capability: "machine_spawn_inline_auth_v1",
    spawn_inline_launch_context_capability: "machine_spawn_inline_launch_context_v1",
    sleep_capability: "machine_sleep_agent_v1",
    cli_release_capability: "machine_cli_release_v1",
    cli_update_check_capability: "machine_cli_update_check_v1",
    cli_update_check_coalesce_ms: 60000,
  }
}

///|
pub(all) struct AgentInstanceContractConstants {
  connect_join_channel_capability : String
  join_edit_catchup_capability : String
  inbox_frame_capability : String
  inbox_document_comment_capability : String
  inbox_ack_capability : String
  live_output_states : FixedArray[String]
}

///|
#export_name("agentInstanceContractConstants")
pub fn agent_instance_contract_constants() -> AgentInstanceContractConstants {
  {
    connect_join_channel_capability: "connect_join_channel_v1",
    join_edit_catchup_capability: "join_edit_catchup_v1",
    inbox_frame_capability: "agent_inbox_frame",
    inbox_document_comment_capability: "agent_inbox_document_comment_v1",
    inbox_ack_capability: "agent_inbox_ack",
    live_output_states: ["thinking", "writing", "tool", "idle"],
  }
}
