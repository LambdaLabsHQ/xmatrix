///|
/// Effect-as-Data pure command builders, capability checks & validation for `postgres-machine-daemon-port.ts`.

///|
fn is_completion_event_type(t : String) -> Bool {
  t == "machine_spawn_result" ||
  t == "machine_stop_result" ||
  t == "machine_request_resolve_result" ||
  t == "machine_worktree_cleanup_result" ||
  t == "machine_recover_reply_result" ||
  t == "machine_quota_probe_result" ||
  t == "machine_harness_action_result" ||
  t == "machine_worktree_action_result" ||
  t == "machine_text_task_result" ||
  t == "machine_sleep_result" ||
  t == "machine_log_excerpt_result" ||
  t == "machine_codex_voice_result"
}

///|
fn is_run_lifecycle_replica_type(t : String) -> Bool {
  t == "machine_spawn_result" ||
  t == "machine_run_exited" ||
  t == "machine_stop_result"
}

///|
fn is_private_audit_field(k : String) -> Bool {
  k == "token" ||
  k == "userCode" ||
  k == "verificationUriComplete" ||
  k == "secretGrantId" ||
  k == "sdpOffer" ||
  k == "sdpAnswer"
}

///|
fn has_capability(caps : FixedArray[String], target : String) -> Bool {
  for c in caps {
    if c == target {
      return true
    }
  }
  false
}

///|
pub(all) struct MachineExecutePlan {
  route : String
  errorCode : String
  action : String
  isRunLifecycleReplica : Bool
}

///|
#export_name("planMachineExecuteRouteMbt")
pub fn plan_machine_execute_route(
  message_type : String,
  capabilities : FixedArray[String],
  probe_request_id : String,
  message_request_id : String,
  has_probe_epoch : Bool,
  probe_epoch : Int,
  session_epoch : Int,
) -> MachineExecutePlan {
  if message_type == "machine_activation_begin" {
    return {
      route: "activation",
      errorCode: "",
      action: "activation_begin",
      isRunLifecycleReplica: false,
    }
  }
  if message_type == "machine_activation_prepare" {
    return {
      route: "activation",
      errorCode: "",
      action: "activation_prepare",
      isRunLifecycleReplica: false,
    }
  }
  if message_type == "machine_activation_advance" {
    return {
      route: "activation",
      errorCode: "",
      action: "activation_advance",
      isRunLifecycleReplica: false,
    }
  }
  if message_type == "machine_command_lease_renew" {
    return {
      route: "lease_renew",
      errorCode: "",
      action: "renew",
      isRunLifecycleReplica: false,
    }
  }
  if message_type == "machine_command_admitted" {
    return {
      route: "command_admitted",
      errorCode: "",
      action: "renew",
      isRunLifecycleReplica: false,
    }
  }
  if message_type == "machine_harness_action_result" &&
    !has_capability(capabilities, "machine_harness_action_v1") {
    return {
      route: "error",
      errorCode: "machine_report_unsupported",
      action: "",
      isRunLifecycleReplica: false,
    }
  }
  if message_type == "machine_text_task_result" &&
    !has_capability(capabilities, "machine_text_task_v1") {
    return {
      route: "error",
      errorCode: "machine_report_unsupported",
      action: "",
      isRunLifecycleReplica: false,
    }
  }
  if message_type == "machine_sleep_result" &&
    !has_capability(capabilities, "machine_sleep_agent_v1") {
    return {
      route: "error",
      errorCode: "machine_report_unsupported",
      action: "",
      isRunLifecycleReplica: false,
    }
  }
  if message_type == "machine_log_excerpt_result" &&
    !has_capability(capabilities, "machine_log_excerpt_v1") {
    return {
      route: "error",
      errorCode: "machine_report_unsupported",
      action: "",
      isRunLifecycleReplica: false,
    }
  }
  if message_type == "machine_codex_voice_result" &&
    !has_capability(capabilities, "machine_codex_voice_v1") {
    return {
      route: "error",
      errorCode: "machine_report_unsupported",
      action: "",
      isRunLifecycleReplica: false,
    }
  }
  if message_type == "machine_worktree_action_result" &&
    !has_capability(capabilities, "machine_worktree_action_v1") {
    return {
      route: "error",
      errorCode: "machine_report_unsupported",
      action: "",
      isRunLifecycleReplica: false,
    }
  }
  if message_type == "machine_quota_probe_result" {
    if !has_capability(capabilities, "machine_quota_probe_v2") ||
      probe_request_id != message_request_id {
      return {
        route: "error",
        errorCode: "machine_report_unsupported",
        action: "",
        isRunLifecycleReplica: false,
      }
    }
    if !has_probe_epoch || probe_epoch != session_epoch {
      return {
        route: "error",
        errorCode: "machine_quota_probe_stale",
        action: "",
        isRunLifecycleReplica: false,
      }
    }
  }
  let action = if message_type == "unregister" {
    "unregister"
  } else if is_completion_event_type(message_type) {
    "complete"
  } else {
    "report"
  }
  {
    route: "dispatch",
    errorCode: "",
    action,
    isRunLifecycleReplica: is_run_lifecycle_replica_type(message_type),
  }
}

///|
#export_name("claimLeaseMsMbt")
pub fn claim_lease_ms(capabilities : FixedArray[String]) -> Int {
  if has_capability(capabilities, "machine_spawn_inline_auth_v1") {
    60000
  } else if has_capability(capabilities, "machine_command_admission_ack_v1") {
    10000
  } else {
    30000
  }
}

///|
#export_name("computeEffectiveClaimCommandTypesMbt")
pub fn compute_effective_claim_command_types(
  command_types : FixedArray[String],
  capabilities : FixedArray[String],
) -> FixedArray[String] {
  let gated : FixedArray[(String, String)] = [
    ("quota_probe", "machine_quota_probe_v2"),
    ("harness_action", "machine_harness_action_v1"),
    ("worktree_action", "machine_worktree_action_v1"),
    ("text_task", "machine_text_task_v1"),
    ("sleep", "machine_sleep_agent_v1"),
    ("log_excerpt", "machine_log_excerpt_v1"),
    ("codex_voice", "machine_codex_voice_v1"),
  ]
  let out : Array[String] = []
  let has_in_req : Map[String, Bool] = Map([])
  for t in command_types {
    has_in_req.set(t, true)
    let mut allowed = true
    for pair in gated {
      if pair.0 == t && !has_capability(capabilities, pair.1) {
        allowed = false
        break
      }
    }
    if allowed {
      out.push(t)
    }
  }
  if has_capability(capabilities, "reply_recovery_v1") &&
    !has_in_req.contains("recover_reply") {
    out.push("recover_reply")
  }
  for pair in gated {
    if has_capability(capabilities, pair.1) && !has_in_req.contains(pair.0) {
      out.push(pair.0)
    }
  }
  FixedArray::from_array(out)
}

///|
#export_name("redactAuditPayloadJson")
pub fn redact_audit_payload_json(message_json : String) -> String {
  let obj = parse_json_obj(message_json).unwrap_or(Map([]))
  let out : Map[String, Json] = Map([])
  for k, v in obj {
    if !is_private_audit_field(k) {
      out.set(k, v)
    }
  }
  j_obj(out).stringify()
}

///|
#export_name("routeIdentityKeyMbt")
pub fn route_identity_key(
  owner_user_id : String,
  machine_id : String,
  host_id : String,
) -> String {
  j_arr([j_str(owner_user_id), j_str(machine_id), j_str(host_id)]).stringify()
}

///|
#export_name("machineLeaseKeyMbt")
pub fn machine_lease_key(
  owner_user_id : String,
  machine_id : String,
  host_id : String,
  request_id : String,
) -> String {
  "\{route_identity_key(owner_user_id, machine_id, host_id)}\u{0000}\{request_id}"
}

///|
#export_name("extractProbeChangedHarnessesJson")
pub fn extract_probe_changed_harnesses_json(
  result_json : String,
  now_iso : String,
) -> String {
  let obj = parse_json_obj(result_json).unwrap_or(Map([]))
  let seen : Map[String, Bool] = Map([])
  let harnesses : Array[Json] = []
  match obj_arr(obj, "registrationQuotaProbeHarnesses") {
    Some(arr) =>
      for item in arr {
        match item {
          String(s) if trim_str(s).length() > 0 && !seen.contains(s) => {
            seen.set(s, true)
            harnesses.push(j_str(s))
          }
          _ => ()
        }
      }
    None =>
      match obj_trimmed_nonempty(obj, "registrationQuotaProbeHarness") {
        Some(single) => harnesses.push(j_str(single))
        None => ()
      }
  }
  let read_after = match obj_obj(obj, "audit") {
    Some(audit) => obj_trimmed_nonempty(audit, "at").unwrap_or(now_iso)
    None => now_iso
  }
  let out : Map[String, Json] = Map([])
  out.set("harnesses", j_arr(harnesses))
  out.set("readAfter", j_str(read_after))
  j_obj(out).stringify()
}

///|
fn is_valid_activation_phase(phase : String) -> Bool {
  phase == "recovering" ||
  phase == "activation_prepared" ||
  phase == "active_fenced" ||
  phase == "active" ||
  phase == "stable_granted" ||
  phase == "aborted"
}

///|
#export_name("parseActivationReceiptJson")
pub fn parse_activation_receipt_json(
  value_json : String,
  request_id : String,
) -> String {
  let obj = match parse_json_obj(value_json) {
    Some(m) => m
    None => return "{\"ok\":false,\"error\":\"PostgreSQL returned invalid activation\"}"
  }
  let phase = match obj_trimmed_nonempty(obj, "phase") {
    Some(s) => s
    None => return "{\"ok\":false,\"error\":\"PostgreSQL returned invalid activation.phase\"}"
  }
  if !is_valid_activation_phase(phase) {
    return "{\"ok\":false,\"error\":\"PostgreSQL returned an invalid activation phase\"}"
  }
  let req_id = trim_str(request_id)
  if req_id.length() == 0 {
    return "{\"ok\":false,\"error\":\"PostgreSQL returned invalid requestId\"}"
  }
  let tx_id = match obj_trimmed_nonempty(obj, "transactionId") {
    Some(s) => s
    None =>
      return "{\"ok\":false,\"error\":\"PostgreSQL returned invalid activation.transactionId\"}"
  }
  let sha = match obj_trimmed_nonempty(obj, "artifactSha256") {
    Some(s) => s
    None =>
      return "{\"ok\":false,\"error\":\"PostgreSQL returned invalid activation.artifactSha256\"}"
  }
  let epoch = match obj_num(obj, "connectionEpoch") {
    Some(n) if is_safe_int_double(n) && n >= 1.0 => n
    _ =>
      return "{\"ok\":false,\"error\":\"PostgreSQL returned invalid activation.connectionEpoch\"}"
  }
  let receipt_id = match obj_trimmed_nonempty(obj, "receiptId") {
    Some(s) => s
    None =>
      return "{\"ok\":false,\"error\":\"PostgreSQL returned invalid activation.receiptId\"}"
  }
  let receipt : Map[String, Json] = Map([])
  receipt.set("type", j_str("machine_activation_receipt"))
  receipt.set("requestId", j_str(req_id))
  receipt.set("transactionId", j_str(tx_id))
  receipt.set("artifactSha256", j_str(sha))
  receipt.set("connectionEpoch", j_num(epoch))
  receipt.set("phase", j_str(phase))
  receipt.set("receiptId", j_str(receipt_id))

  match obj_trimmed_nonempty(obj, "runSetDigest") {
    Some(v) => receipt.set("runSetDigest", j_str(v))
    None => ()
  }
  match obj_get(obj, "expectedRunIds") {
    None => ()
    Some(Array(arr)) => {
      if arr.length() > 1000 {
        return "{\"ok\":false,\"error\":\"PostgreSQL returned invalid activation.expectedRunIds\"}"
      }
      let seen : Map[String, Bool] = Map([])
      let run_ids : Array[Json] = []
      for item in arr {
        match item {
          String(s) => {
            let t = trim_str(s)
            if t.length() == 0 {
              return "{\"ok\":false,\"error\":\"PostgreSQL returned invalid activation.expectedRunIds\"}"
            }
            if seen.contains(t) {
              return "{\"ok\":false,\"error\":\"PostgreSQL returned duplicate activation.expectedRunIds\"}"
            }
            seen.set(t, true)
            run_ids.push(j_str(t))
          }
          _ =>
            return "{\"ok\":false,\"error\":\"PostgreSQL returned invalid activation.expectedRunIds\"}"
        }
      }
      receipt.set("expectedRunIds", j_arr(run_ids))
    }
    _ =>
      return "{\"ok\":false,\"error\":\"PostgreSQL returned invalid activation.expectedRunIds\"}"
  }
  match obj_trimmed_nonempty(obj, "preparedReceiptId") {
    Some(v) => receipt.set("preparedReceiptId", j_str(v))
    None => ()
  }
  match obj_trimmed_nonempty(obj, "activeFencedReceiptId") {
    Some(v) => receipt.set("activeFencedReceiptId", j_str(v))
    None => ()
  }
  match obj_trimmed_nonempty(obj, "activeReceiptId") {
    Some(v) => receipt.set("activeReceiptId", j_str(v))
    None => ()
  }
  let out : Map[String, Json] = Map([])
  out.set("ok", j_bool(true))
  out.set("receipt", j_obj(receipt))
  j_obj(out).stringify()
}

///|
fn is_valid_agent_status(s : String) -> Bool {
  s == "online" || s == "busy" || s == "idle" || s == "offline"
}

///|
#export_name("parseSerializedDaemonJson")
pub fn parse_serialized_daemon_json(value_json : String) -> String {
  let obj = match parse_json_obj(value_json) {
    Some(m) => m
    None => return "{\"ok\":false,\"error\":\"PostgreSQL returned invalid daemon\"}"
  }
  let id = match obj_trimmed_nonempty(obj, "id") {
    Some(s) => s
    None => return "{\"ok\":false,\"error\":\"PostgreSQL returned invalid daemon.id\"}"
  }
  let user_id = match obj_trimmed_nonempty(obj, "userId") {
    Some(s) => s
    None => return "{\"ok\":false,\"error\":\"PostgreSQL returned invalid daemon.userId\"}"
  }
  let email = match obj_trimmed_nonempty(obj, "email") {
    Some(s) => s
    None => return "{\"ok\":false,\"error\":\"PostgreSQL returned invalid daemon.email\"}"
  }
  let name = match obj_trimmed_nonempty(obj, "name") {
    Some(s) => s
    None => return "{\"ok\":false,\"error\":\"PostgreSQL returned invalid daemon.name\"}"
  }
  let last_seen = match obj_trimmed_nonempty(obj, "lastSeenAt") {
    Some(s) => s
    None =>
      return "{\"ok\":false,\"error\":\"PostgreSQL returned invalid daemon.lastSeenAt\"}"
  }
  let status = match obj_trimmed_nonempty(obj, "status") {
    Some(s) => s
    None =>
      return "{\"ok\":false,\"error\":\"PostgreSQL returned invalid daemon.status\"}"
  }
  if !is_valid_agent_status(status) {
    return "{\"ok\":false,\"error\":\"PostgreSQL returned an invalid daemon.status\"}"
  }
  let meta = match obj_obj(obj, "metadata") {
    Some(m) => clone_map(m)
    None => Map([])
  }
  let daemon : Map[String, Json] = Map([])
  daemon.set("id", j_str(id))
  daemon.set("userId", j_str(user_id))
  daemon.set("email", j_str(email))
  daemon.set("name", j_str(name))
  daemon.set("status", j_str(status))
  match obj_trimmed_nonempty(obj, "machineId") {
    Some(v) => {
      meta.set("machineId", j_str(v))
      daemon.set("machineId", j_str(v))
    }
    None => ()
  }
  match obj_trimmed_nonempty(obj, "hostId") {
    Some(v) => {
      meta.set("hostId", j_str(v))
      daemon.set("hostId", j_str(v))
    }
    None => ()
  }
  match obj_trimmed_nonempty(obj, "hostName") {
    Some(v) => {
      meta.set("hostName", j_str(v))
      daemon.set("hostName", j_str(v))
    }
    None => ()
  }
  match obj_trimmed_nonempty(obj, "hostname") {
    Some(v) => {
      meta.set("hostname", j_str(v))
      daemon.set("hostname", j_str(v))
    }
    None => ()
  }
  daemon.set("metadata", j_obj(meta))
  daemon.set(
    "connectedAt",
    j_str(obj_trimmed_nonempty(obj, "firstSeenAt").unwrap_or(last_seen)),
  )
  daemon.set("lastSeenAt", j_str(last_seen))
  match obj_num(obj, "activeRuns") {
    Some(n) if is_safe_int_double(n) && n >= 0.0 => daemon.set("activeRuns", j_num(n))
    _ => ()
  }
  let out : Map[String, Json] = Map([])
  out.set("ok", j_bool(true))
  out.set("daemon", j_obj(daemon))
  j_obj(out).stringify()
}

///|
#export_name("validateTerminalInstanceIdsJson")
pub fn validate_terminal_instance_ids_json(result_json : String) -> String {
  let obj = parse_json_obj(result_json).unwrap_or(Map([]))
  match obj_get(obj, "terminalInstanceIds") {
    None => "{\"ok\":true,\"ids\":[]}"
    Some(Array(arr)) => {
      if arr.length() > 10000 {
        return "{\"ok\":false,\"error\":\"Invalid authoritative terminal Instance list\"}"
      }
      let ids : Array[Json] = []
      for item in arr {
        match item {
          String(s) if s.length() > 0 && s.length() <= 300 => ids.push(j_str(s))
          _ =>
            return "{\"ok\":false,\"error\":\"Invalid authoritative terminal Instance list\"}"
        }
      }
      let out : Map[String, Json] = Map([])
      out.set("ok", j_bool(true))
      out.set("ids", j_arr(ids))
      j_obj(out).stringify()
    }
    _ => "{\"ok\":false,\"error\":\"Invalid authoritative terminal Instance list\"}"
  }
}

///|
#export_name("planSnapshotChannelsJson")
pub fn plan_snapshot_channels_json(
  result_json : String,
  active_channels : FixedArray[String],
  snapshot_complete : Bool,
  has_causal : Bool,
  causal_epoch : Int,
  causal_seq : Int,
  request_id : String,
  fallback_uuid : String,
) -> String {
  let obj = parse_json_obj(result_json).unwrap_or(Map([]))
  let seen : Map[String, Bool] = Map([])
  let channels : Array[Json] = []
  match obj_arr(obj, "runLifecycleChannelIds") {
    Some(arr) =>
      for item in arr {
        match item {
          String(ch) if !seen.contains(ch) => {
            seen.set(ch, true)
            channels.push(j_str(ch))
          }
          _ => ()
        }
      }
    None => ()
  }
  if snapshot_complete {
    for ch in active_channels {
      if !seen.contains(ch) {
        seen.set(ch, true)
        channels.push(j_str(ch))
      }
    }
  }
  let identity = if has_causal {
    "\{causal_epoch}:\{causal_seq}"
  } else if request_id.length() > 0 {
    request_id
  } else {
    fallback_uuid
  }
  let out : Map[String, Json] = Map([])
  out.set("channels", j_arr(channels))
  out.set("snapshotIdentity", j_str(identity))
  j_obj(out).stringify()
}

///|
#export_name("planPostExecuteAckJson")
pub fn plan_post_execute_ack_json(
  message_type : String,
  action : String,
  request_id : String,
  run_id : String,
  channel_id : String,
  snapshot_complete : Bool,
  request_notice_message_id : String,
) -> String {
  if message_type == "machine_request_notice" {
    let mid = trim_str(request_notice_message_id)
    if mid.length() == 0 {
      return "{\"kind\":\"error\",\"error\":\"PostgreSQL returned invalid requestNoticeMessageId\"}"
    }
    let reply : Map[String, Json] = Map([])
    reply.set("type", j_str("machine_request_notice_accepted"))
    reply.set("requestId", j_str(request_id))
    reply.set("channelId", j_str(channel_id))
    reply.set("messageId", j_str(mid))
    let out : Map[String, Json] = Map([])
    out.set("kind", j_str("reply"))
    out.set("reply", j_obj(reply))
    return j_obj(out).stringify()
  }
  if action == "complete" && request_id.length() > 0 {
    let reply : Map[String, Json] = Map([])
    reply.set("type", j_str("machine_command_completion_acked"))
    reply.set("requestId", j_str(request_id))
    reply.set("controlId", j_str(request_id))
    let out : Map[String, Json] = Map([])
    out.set("kind", j_str("reply"))
    out.set("reply", j_obj(reply))
    return j_obj(out).stringify()
  }
  if message_type == "machine_run_exited" &&
    request_id.length() > 0 &&
    run_id.length() > 0 {
    let reply : Map[String, Json] = Map([])
    reply.set("type", j_str("machine_run_report_acked"))
    reply.set("requestId", j_str(request_id))
    reply.set("runId", j_str(run_id))
    let out : Map[String, Json] = Map([])
    out.set("kind", j_str("reply"))
    out.set("reply", j_obj(reply))
    return j_obj(out).stringify()
  }
  if message_type == "machine_run_snapshot" && !snapshot_complete {
    return "{\"kind\":\"reply\",\"reply\":{\"type\":\"machine_run_snapshot_acked\"}}"
  }
  if message_type == "unregister" {
    let reply : Map[String, Json] = Map([])
    reply.set("type", j_str("unregistered"))
    if request_id.length() > 0 {
      reply.set("requestId", j_str(request_id))
    }
    let out : Map[String, Json] = Map([])
    out.set("kind", j_str("reply"))
    out.set("reply", j_obj(reply))
    return j_obj(out).stringify()
  }
  "{\"kind\":\"none\"}"
}

///|
#export_name("buildMachineConnectCommandJson")
pub fn build_machine_connect_command_json(
  command_id : String,
  action : String,
  principal_json : String,
  command_principal_json : String,
  message_json : String,
) -> String {
  let p = parse_json_obj(principal_json).unwrap_or(Map([]))
  let msg = parse_json_obj(message_json).unwrap_or(Map([]))
  let out : Map[String, Json] = Map([])
  out.set("commandId", j_str(command_id))
  out.set("action", j_str(action))
  out.set("ownerUserId", j_str(obj_str_or(p, "ownerUserId", "")))
  out.set("ownerEmail", j_str(obj_str_or(p, "ownerEmail", "")))
  out.set("machineId", j_str(obj_str_or(p, "machineId", "")))
  out.set("hostId", j_str(obj_str_or(p, "hostId", "")))
  match obj_get(p, "hostName") {
    Some(v) => out.set("hostName", v)
    None => ()
  }
  match obj_get(msg, "hostname") {
    Some(v) => out.set("hostname", v)
    None => ()
  }
  match obj_get(msg, "displayName") {
    Some(v) => out.set("displayName", v)
    None => ()
  }
  out.set("capabilities", obj_get(msg, "capabilities").unwrap_or(j_arr([])))
  out.set("metadata", obj_get(msg, "machineMetadata").unwrap_or(j_obj(Map([]))))
  let payload : Map[String, Json] = Map([])
  payload.set("type", j_str("machine_daemon_connect"))
  match obj_get(msg, "requestId") {
    Some(v) => payload.set("requestId", v)
    None => ()
  }
  out.set("payload", j_obj(payload))
  match obj_get(msg, "activation") {
    Some(v) => out.set("activation", v)
    None => ()
  }
  match parse_json_opt(command_principal_json) {
    Some(cp) => out.set("principal", cp)
    None => ()
  }
  j_obj(out).stringify()
}

///|
#export_name("buildMachineSessionCommandJson")
pub fn build_machine_session_command_json(
  command_id : String,
  action : String,
  session_json : String,
  command_principal_json : String,
  has_message : Bool,
  message_json : String,
  has_relay_lease : Bool,
  relay_lease_json : String,
) -> String {
  let s = parse_json_obj(session_json).unwrap_or(Map([]))
  let p = obj_obj(s, "principal").unwrap_or(Map([]))
  let msg_obj = if has_message { parse_json_obj(message_json) } else { None }
  let request_id = match msg_obj {
    Some(m) => obj_str(m, "requestId")
    None => None
  }
  if action == "complete" && request_id is None {
    return "{\"ok\":false,\"error\":\"A leased Machine Daemon command result requires requestId\"}"
  }
  let payload : Map[String, Json] = Map([])
  match msg_obj {
    Some(m) =>
      for k, v in m {
        if !is_private_audit_field(k) {
          payload.set(k, v)
        }
      }
    None => ()
  }
  let cmd : Map[String, Json] = Map([])
  cmd.set("commandId", j_str(command_id))
  if request_id is None {
    cmd.set("replayable", j_bool(false))
  }
  cmd.set("action", j_str(action))
  if action == "complete" {
    cmd.set("controlId", j_str(request_id.unwrap()))
    let ok_val = match obj_bool(payload, "ok") {
      Some(false) => false
      _ => true
    }
    cmd.set("success", j_bool(ok_val))
    if has_relay_lease {
      match parse_json_opt(relay_lease_json) {
        Some(rl) => cmd.set("relayLease", rl)
        None => ()
      }
    }
  } else if action == "renew" && has_relay_lease {
    match parse_json_opt(relay_lease_json) {
      Some(rl) => cmd.set("relayLease", rl)
      None => ()
    }
  }
  if action != "renew" {
    match msg_obj {
      Some(m) =>
        match obj_str(m, "type") {
          Some(t) => cmd.set("eventType", j_str(t))
          None => ()
        }
      None => ()
    }
  }
  cmd.set("ownerUserId", j_str(obj_str_or(p, "ownerUserId", "")))
  cmd.set("ownerEmail", j_str(obj_str_or(p, "ownerEmail", "")))
  cmd.set("machineId", j_str(obj_str_or(p, "machineId", "")))
  cmd.set("hostId", j_str(obj_str_or(p, "hostId", "")))
  match obj_get(p, "hostName") {
    Some(v) => cmd.set("hostName", v)
    None => ()
  }
  match obj_get(s, "connectionEpoch") {
    Some(v) => cmd.set("connectionEpoch", v)
    None => ()
  }
  match obj_get(s, "displayName") {
    Some(v) => cmd.set("displayName", v)
    None => ()
  }
  cmd.set("capabilities", obj_get(s, "capabilities").unwrap_or(j_arr([])))
  cmd.set("metadata", obj_get(s, "machineMetadata").unwrap_or(j_obj(Map([]))))
  cmd.set("payload", j_obj(payload))
  match parse_json_opt(command_principal_json) {
    Some(cp) => cmd.set("principal", cp)
    None => ()
  }
  let out : Map[String, Json] = Map([])
  out.set("ok", j_bool(true))
  out.set("command", j_obj(cmd))
  j_obj(out).stringify()
}

///|
#export_name("planPositiveIntOrFallbackMbt")
pub fn plan_positive_int_or_fallback(
  has_value : Bool,
  value : Double,
  fallback : Int,
) -> Int {
  if has_value && is_safe_int_double(value) && value >= 1.0 && value <= 2147483647.0 {
    value.to_int()
  } else {
    fallback
  }
}

///|
#export_name("buildSpawnLaunchUpdateJson")
pub fn build_spawn_launch_update_json(
  launch_id : String,
  channel_id : String,
  owner_user_id : String,
  ok : Bool,
  spawned_at : String,
  now_iso : String,
  error_message : String,
  retryable : Bool,
) -> String {
  let out : Map[String, Json] = Map([])
  out.set("launchId", j_str(launch_id))
  out.set("channelId", j_str(channel_id))
  out.set("actorUserId", j_str(owner_user_id))
  out.set("state", j_str(if ok { "spawned" } else { "failed" }))
  out.set("at", j_str(if ok { spawned_at } else { now_iso }))
  if !ok {
    out.set("errorStage", j_str("daemon_spawn"))
    out.set("errorCode", j_str("daemon_spawn_failed"))
    if error_message.length() > 0 {
      out.set("errorMessage", j_str(error_message))
    }
    out.set("retryable", j_bool(retryable))
  }
  j_obj(out).stringify()
}

///|
#export_name("planRunLifecyclePostActionMbt")
pub fn plan_run_lifecycle_post_action(
  terminal_recorded : Bool,
  has_channel_id : Bool,
  has_run_id : Bool,
  is_replica_type : Bool,
  message_type : String,
  stop_purpose : String,
) -> String {
  if terminal_recorded {
    return "wake_terminal"
  }
  if !has_channel_id || !has_run_id || !is_replica_type {
    return "none"
  }
  if message_type == "machine_stop_result" &&
    stop_purpose == "reborn-predecessor" {
    "replica_reborn"
  } else if message_type == "machine_stop_result" {
    "replica_reg_stop"
  } else if message_type == "machine_run_exited" {
    "replica_exited"
  } else {
    "replica_only"
  }
}
