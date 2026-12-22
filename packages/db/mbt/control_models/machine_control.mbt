///|
pub(all) struct MachineActionFlags {
  valid : Bool
  is_daemon_record : Bool
  is_rehost : Bool
  is_retired_refused : Bool
  is_activation : Bool
  requires_epoch : Bool
  requires_registered_connect : Bool
  requires_registered_activation : Bool
  is_host_derived : Bool
  is_minted_upgrade_required : Bool
}

///|
pub(all) struct InlineLeaseDecision {
  eligible : Bool
  connection_epoch : Double
  lease_ms : Int
}

///|
pub(all) struct LeaseFenceResult {
  ok : Bool
  reason : String?
  message : String?
  command_type : String?
  has_timing : Bool
  lease_window_ms : Int
  lease_expired_for_ms : Int
  command_age_ms : Int
}

///|
pub(all) struct ExactResultCheck {
  ok : Bool
  reason : String?
  message : String?
}

///|
pub(all) struct ActivationBeginDecision {
  decision : String
  error_code : String?
  error_status : Int
  error_message : String?
}

///|
pub(all) struct ActivationPrepareDecision {
  decision : String
  adopted_run_ids : FixedArray[String]
  terminal_run_ids : FixedArray[String]
  receipt_id : String?
  error_code : String?
  error_status : Int
  error_message : String?
}

///|
pub(all) struct ActivationAdvanceDecision {
  decision : String
  next_phase : String
  needs_daemon_fence : Bool
  receipt_id : String
  receipt_column : String?
  error_code : String?
  error_status : Int
  error_message : String?
}

///|
pub(all) struct DaemonCommitPlan {
  skip_update : Bool
  status : String
  updates_metadata : Bool
  increment_epoch : Int
  ensure_machine_name : Bool
  replace_capabilities : Bool
  host_name : String?
  display_name : String?
}

///|
pub(all) struct ResourceHistoryBucketResult {
  minute_ms : FixedArray[Double]
  best_indices : FixedArray[Int]
}

///|
pub(all) struct TextTaskTargetBatch {
  owner_ids : FixedArray[String]
  machine_ids : FixedArray[String]
}

///|
pub(all) struct HarnessCapabilityCheck {
  query_name : String
  capability : String
  message : String
}

///|
pub(all) struct PreCommitDaemonDecision {
  decision : String
  host_id : String
  error_code : String?
  error_status : Int
  error_message : String?
}

///|
#export_name("utf8PrefixUpperBound")
pub fn utf8_prefix_upper_bound(prefix : String) -> String? {
  let len = prefix.length()
  let offsets : Array[Int] = []
  let cps : Array[Int] = []
  let mut i = 0
  while i < len {
    offsets.push(i)
    let c = prefix.code_unit_at(i).to_int()
    if c >= 0xD800 && c <= 0xDBFF && i + 1 < len {
      let next = prefix.code_unit_at(i + 1).to_int()
      if next >= 0xDC00 && next <= 0xDFFF {
        cps.push(0x10000 + ((c - 0xD800) << 10) + (next - 0xDC00))
        i = i + 2
        continue
      }
    }
    cps.push(c)
    i = i + 1
  }
  let mut idx = cps.length() - 1
  while idx >= 0 {
    let cp = cps[idx]
    if cp < 0x10FFFF {
      let next_cp = if cp == 0xD7FF { 0xE000 } else { cp + 1 }
      let buf = StringBuilder(capacity=len + 2)
      buf.write_string(slice_str(prefix, 0, offsets[idx]))
      buf.write_char(Int::unsafe_to_char(next_cp))
      return Some(buf.to_string())
    }
    idx = idx - 1
  }
  None
}

///|
#export_name("isFullSha256Hex")
pub fn is_full_sha256_hex(value : String) -> Bool {
  is_hex_lower_64(value)
}

///|
#export_name("isHostDerivedMachineId")
pub fn is_host_derived_machine_id(machine_id : String) -> Bool {
  str_starts_with(machine_id, "machine:") &&
  is_hex_lower_64(slice_str(machine_id, 8, machine_id.length()))
}

///|
fn is_minted_machine_id(machine_id : String) -> Bool {
  str_starts_with(machine_id, "machine:") &&
  is_uuid_36(slice_str(machine_id, 8, machine_id.length()))
}

///|
#export_name("classifyMachineAction")
pub fn classify_machine_action(
  action : String,
  machine_id : String,
) -> MachineActionFlags {
  let valid = match action {
    "enroll" | "connect" | "report" | "unregister" | "issue" | "issue_batch" |
    "claim" | "renew" | "complete" | "retry" | "failed-deliver" |
    "confirm-online" | "migration_preflight" | "migration_fence" |
    "recover_connect" | "activation_begin" | "activation_prepare" |
    "activation_advance" => true
    _ => false
  }
  let is_conn = action == "enroll" || action == "connect" || action == "recover_connect"
  let is_activation = match action {
    "migration_preflight" | "migration_fence" | "recover_connect" |
    "activation_begin" | "activation_prepare" | "activation_advance" => true
    _ => false
  }
  let requires_epoch = match action {
    "enroll" | "connect" | "issue" | "issue_batch" | "failed-deliver" |
    "recover_connect" | "migration_preflight" | "migration_fence" => false
    _ => valid
  }
  let requires_registered_connect = match action {
    "report" | "claim" | "renew" | "complete" | "retry" | "unregister" |
    "confirm-online" => true
    _ => false
  }
  let is_host_derived = is_host_derived_machine_id(machine_id)
  let is_minted_upgrade_required = is_minted_machine_id(machine_id) && is_conn
  {
    valid,
    is_daemon_record: is_conn,
    is_rehost: is_conn,
    is_retired_refused: is_conn,
    is_activation,
    requires_epoch,
    requires_registered_connect,
    requires_registered_activation: is_activation,
    is_host_derived,
    is_minted_upgrade_required,
  }
}

///|
#export_name("isValidMachineCommandType")
pub fn is_valid_machine_command_type(command_type : String) -> Bool {
  match command_type {
    "spawn" | "stop" | "cleanup" | "request_resolve" | "recover_reply" |
    "quota_probe" | "harness_action" | "worktree_action" | "text_task" |
    "sleep" | "log_excerpt" | "codex_voice" => true
    _ => false
  }
}

///|
fn machine_result_event_type(command_type : String) -> String? {
  match command_type {
    "spawn" => Some("machine_spawn_result")
    "stop" => Some("machine_stop_result")
    "recover_reply" => Some("machine_recover_reply_result")
    "quota_probe" => Some("machine_quota_probe_result")
    "harness_action" => Some("machine_harness_action_result")
    "worktree_action" => Some("machine_worktree_action_result")
    "text_task" => Some("machine_text_task_result")
    "sleep" => Some("machine_sleep_result")
    "log_excerpt" => Some("machine_log_excerpt_result")
    "codex_voice" => Some("machine_codex_voice_result")
    "cleanup" => Some("machine_worktree_cleanup_result")
    "request_resolve" => Some("machine_request_resolve_result")
    _ => None
  }
}

///|
#export_name("validateMachinePrincipal")
pub fn validate_machine_principal(
  action : String,
  owner_user_id : String,
  machine_id : String,
  principal_kind : String?,
  principal_id : String?,
  principal_owner_user_id : String?,
  principal_machine_id : String?,
  principal_host_id : String?,
) -> ControlGateResult {
  let kind = match principal_kind { Some(k) => k; None => "" }
  let pid = match principal_id { Some(id) => id; None => "" }
  if action == "issue" || action == "issue_batch" || action == "enroll" || action == "failed-deliver" {
    if kind != "user" || pid != owner_user_id {
      return gate_err("forbidden", 403, "Machine command requires the exact Human owner")
    }
    return gate_ok()
  }
  let p_owner = match principal_owner_user_id { Some(v) => v; None => "" }
  let p_machine = match principal_machine_id { Some(v) => v; None => "" }
  let p_host = match principal_host_id { Some(v) => v; None => "undefined" }
  let base_id = "machine-daemon:\{owner_user_id}:\{machine_id}"
  let hosted_id = "\{base_id}:\{p_host}"
  if kind != "machine" || p_owner != owner_user_id || p_machine != machine_id ||
     (pid != base_id && pid != hosted_id) {
    return gate_err("forbidden", 403, "Machine command requires the exact Machine principal")
  }
  gate_ok()
}

///|
#export_name("shouldStoreMachineReplay")
pub fn should_store_machine_replay(
  replayable_is_false : Bool,
  action : String,
  event_type : String?,
  snapshot_complete_is_true : Bool,
) -> Bool {
  if !replayable_is_false {
    return true
  }
  if action == "confirm-online" {
    return false
  }
  match event_type {
    Some("machine_run_snapshot") => !(action == "report" && !snapshot_complete_is_true)
    _ => true
  }
}

///|
fn default_machine_inline_lease_ms(
  capabilities : FixedArray[String],
) -> Int {
  if fixed_contains_str(capabilities, "machine_spawn_inline_auth_v1") {
    60000
  } else if fixed_contains_str(capabilities, "machine_command_admission_ack_v1") {
    10000
  } else {
    30000
  }
}

///|
#export_name("decideInlineLeaseTarget")
pub fn decide_inline_lease_target(
  action : String,
  has_inline_claim : Bool,
  has_requested_epoch : Bool,
  requested_epoch : Double,
  has_requested_lease_ms : Bool,
  requested_lease_ms : Int,
  has_current : Bool,
  current_status : String?,
  current_epoch : Double,
  capabilities : FixedArray[String],
) -> InlineLeaseDecision {
  if action != "issue_batch" || !has_inline_claim || !has_current {
    return { eligible: false, connection_epoch: 0.0, lease_ms: 0 }
  }
  match current_status {
    Some("online") => ()
    _ => return { eligible: false, connection_epoch: 0.0, lease_ms: 0 }
  }
  let target_epoch = if has_requested_epoch { requested_epoch } else { current_epoch }
  if !is_safe_int(target_epoch) || target_epoch < 1.0 || target_epoch != current_epoch {
    return { eligible: false, connection_epoch: 0.0, lease_ms: 0 }
  }
  let lease_ms = if has_requested_lease_ms {
    requested_lease_ms
  } else {
    default_machine_inline_lease_ms(capabilities)
  }
  { eligible: true, connection_epoch: target_epoch, lease_ms }
}

///|
#export_name("decideMachinePreCommitGuard")
pub fn decide_machine_pre_commit_guard(
  action : String,
  has_current : Bool,
  current_owner_id : String?,
  current_machine_id : String?,
  current_hostname : String?,
  current_status : String?,
  current_epoch : Double,
  owner_user_id : String,
  machine_id : String,
  observed_host_id : String,
  host_derived : Bool,
  has_input_epoch : Bool,
  input_epoch : Double,
  has_existing_enrollment : Bool,
  enrollment_daemon_id : String?,
  enrollment_owner_id : String?,
  enrollment_action : String?,
  daemon_id : String,
  activation_phase : String?,
) -> PreCommitDaemonDecision {
  let mut host_id = observed_host_id
  if has_current && host_id.length() == 0 {
    host_id = match current_hostname { Some(h) => h; None => "" }
  }
  if has_current {
    let c_owner = match current_owner_id { Some(v) => v; None => "" }
    let c_machine = match current_machine_id { Some(v) => v; None => "" }
    if c_owner != owner_user_id || c_machine != machine_id {
      return {
        decision: "error",
        host_id,
        error_code: Some("machine_identity_conflict"),
        error_status: 409,
        error_message: Some("Machine Daemon identity is already bound"),
      }
    }
    let c_host = match current_hostname { Some(h) => h; None => "" }
    if host_derived && c_host != host_id {
      if action != "enroll" && action != "connect" && action != "recover_connect" {
        host_id = c_host
      }
    }
  }
  if action == "failed-deliver" {
    if !has_current {
      return {
        decision: "return_undeliverable",
        host_id,
        error_code: None,
        error_status: 200,
        error_message: None,
      }
    }
    if has_input_epoch && current_epoch != input_epoch {
      return {
        decision: "return_stale_failed_deliver",
        host_id,
        error_code: None,
        error_status: 200,
        error_message: None,
      }
    }
    return {
      decision: "commit_failed_deliver",
      host_id,
      error_code: None,
      error_status: 200,
      error_message: None,
    }
  }
  if has_existing_enrollment {
    let e_daemon = match enrollment_daemon_id { Some(v) => v; None => "" }
    let e_owner = match enrollment_owner_id { Some(v) => v; None => "" }
    let e_action = match enrollment_action { Some(v) => v; None => "" }
    if has_current && e_daemon == daemon_id && e_owner == owner_user_id && e_action == "enroll" {
      return {
        decision: "return_recovered_enrollment",
        host_id,
        error_code: None,
        error_status: 200,
        error_message: None,
      }
    }
    return {
      decision: "error",
      host_id,
      error_code: Some("idempotency_mismatch"),
      error_status: 409,
      error_message: Some("Machine Daemon enrollment exists without its exact idempotency result"),
    }
  }
  let flags = classify_machine_action(action, machine_id)
  if !has_current && flags.requires_registered_connect {
    return {
      decision: "error",
      host_id,
      error_code: Some("machine_daemon_not_registered"),
      error_status: 409,
      error_message: Some("Machine Daemon must connect before this operation"),
    }
  }
  if !has_current && flags.requires_registered_activation {
    return {
      decision: "error",
      host_id,
      error_code: Some("machine_daemon_not_registered"),
      error_status: 409,
      error_message: Some("Machine Daemon must enroll before activation"),
    }
  }
  if has_current && action == "connect" {
    match activation_phase {
      Some(p) if p != "stable_granted" && p != "aborted" =>
        return {
          decision: "error",
          host_id,
          error_code: Some("machine_daemon_activation_in_progress"),
          error_status: 409,
          error_message: Some("Machine Daemon connection cannot bypass an in-progress activation transaction"),
        }
      _ => ()
    }
  }
  if has_current && has_input_epoch &&
     action != "activation_prepare" && action != "activation_advance" &&
     current_epoch != input_epoch {
    return {
      decision: "error",
      host_id,
      error_code: Some("machine_daemon_stale_epoch"),
      error_status: 409,
      error_message: Some("Machine Daemon process was replaced by a newer connection"),
    }
  }
  if action == "confirm-online" {
    match current_status {
      Some("online") =>
        return {
          decision: "return_confirm_online",
          host_id,
          error_code: None,
          error_status: 200,
          error_message: None,
        }
      _ => ()
    }
  }
  {
    decision: "proceed",
    host_id,
    error_code: None,
    error_status: 200,
    error_message: None,
  }
}

///|
#export_name("activationMayClaimEpoch")
pub fn activation_may_claim_epoch(
  has_row : Bool,
  phase : String?,
  provisional_epoch : Double,
  connection_epoch : Double,
) -> Bool {
  if !has_row {
    return true
  }
  match phase {
    Some("aborted") => true
    Some("stable_granted") => connection_epoch >= provisional_epoch
    _ => false
  }
}

///|
#export_name("decideActivationBegin")
pub fn decide_activation_begin(
  artifact_sha256 : String,
  nonce_len : Int,
  has_existing : Bool,
  existing_tx_id : String?,
  existing_nonce_digest : String?,
  existing_artifact : String?,
  existing_source_epoch : Double,
  existing_phase : String?,
  tx_id : String,
  nonce_digest : String,
  source_epoch : Double,
  daemon_epoch : Double,
  rollback : Bool,
) -> ActivationBeginDecision {
  if !is_hex_lower_64(artifact_sha256) || nonce_len > 512 {
    return {
      decision: "error",
      error_code: Some("machine_activation_identity_invalid"),
      error_status: 400,
      error_message: Some("Machine Daemon activation evidence is invalid"),
    }
  }
  if has_existing {
    let e_tx = match existing_tx_id { Some(v) => v; None => "" }
    let e_nonce = match existing_nonce_digest { Some(v) => v; None => "" }
    let e_art = match existing_artifact { Some(v) => v; None => "" }
    if e_tx == tx_id && e_nonce == nonce_digest && e_art == artifact_sha256 &&
       existing_source_epoch == source_epoch {
      return {
        decision: "reuse",
        error_code: None,
        error_status: 200,
        error_message: None,
      }
    }
  }
  let existing_terminal = match existing_phase {
    Some("stable_granted") | Some("aborted") => true
    _ => false
  }
  if rollback {
    if !has_existing || existing_terminal {
      return {
        decision: "error",
        error_code: Some("machine_activation_rollback_unavailable"),
        error_status: 409,
        error_message: Some("Machine Daemon activation conflicts with authoritative state"),
      }
    }
  } else if has_existing && !existing_terminal {
    return {
      decision: "error",
      error_code: Some("machine_activation_conflict"),
      error_status: 409,
      error_message: Some("Machine Daemon activation conflicts with authoritative state"),
    }
  }
  if daemon_epoch != source_epoch {
    return {
      decision: "error",
      error_code: Some("machine_activation_source_epoch_mismatch"),
      error_status: 409,
      error_message: Some("Machine Daemon activation conflicts with authoritative state"),
    }
  }
  {
    decision: if has_existing { "replace_and_insert" } else { "insert" },
    error_code: None,
    error_status: 200,
    error_message: None,
  }
}

///|
fn parse_activation_run_id_array(
  m : Map[String, Json],
  field : String,
  max_limit : Int,
) -> (Array[String]?, ControlGateResult?) {
  let arr = match json_get_arr(m, field) {
    Some(a) => a
    None =>
      return (
        None,
        Some(gate_err("machine_activation_invalid", 400, "\{field} exceeds the bounded Run set")),
      )
  }
  if arr.length() > max_limit {
    return (
      None,
      Some(gate_err("machine_activation_invalid", 400, "\{field} exceeds the bounded Run set")),
    )
  }
  let out : Array[String] = []
  let seen : Map[String, Bool] = Map([])
  for i = 0; i < arr.length(); i = i + 1 {
    match arr[i] {
      String(s) => {
        let trimmed = trim_js(s)
        if trimmed.length() == 0 || utf8_byte_len(trimmed) > 200 {
          return (None, Some(gate_err("invalid_machine_command", 400, "\{field} is invalid")))
        }
        if seen.contains(trimmed) {
          return (
            None,
            Some(gate_err("machine_activation_invalid", 400, "\{field} contains duplicate Run ids")),
          )
        }
        seen[trimmed] = true
        out.push(trimmed)
      }
      _ => return (None, Some(gate_err("invalid_machine_command", 400, "\{field} is invalid")))
    }
  }
  (Some(out), None)
}

///|
fn same_str_set(left : Array[String], right : Array[String]) -> Bool {
  if left.length() != right.length() {
    return false
  }
  for i = 0; i < left.length(); i = i + 1 {
    if !arr_contains_str(right, left[i]) {
      return false
    }
  }
  true
}

///|
#export_name("decideActivationPrepare")
pub fn decide_activation_prepare(
  row_json : String,
  payload_json : String,
  connection_epoch : Double,
  max_limit : Int,
) -> ActivationPrepareDecision {
  let empty = FixedArray::from_array([])
  let err_decision = fn(code : String, status : Int, msg : String) -> ActivationPrepareDecision {
    {
      decision: "error",
      adopted_run_ids: empty,
      terminal_run_ids: empty,
      receipt_id: None,
      error_code: Some(code),
      error_status: status,
      error_message: Some(msg),
    }
  }
  let row = match parse_json_obj(row_json) {
    Some(r) => r
    None =>
      return err_decision(
        "machine_activation_identity_mismatch",
        409,
        "Machine Daemon activation conflicts with authoritative state",
      )
  }
  let payload = match parse_json_obj(payload_json) {
    Some(p) => p
    None =>
      return err_decision("invalid_machine_command", 400, "payload is invalid")
  }
  let row_tx = match json_get_str(row, "transaction_id") { Some(v) => v; None => "" }
  let row_art = match json_get_str(row, "artifact_sha256") { Some(v) => v; None => "" }
  let row_epoch = match json_get_num(row, "provisional_connection_epoch") { Some(v) => v; None => -1.0 }
  let p_tx = match json_get_str(payload, "transactionId") { Some(v) => v; None => "" }
  let p_art = match json_get_str(payload, "artifactSha256") { Some(v) => v; None => "" }
  if row_tx != p_tx || row_art != p_art || row_epoch != connection_epoch {
    return err_decision(
      "machine_activation_identity_mismatch",
      409,
      "Machine Daemon activation conflicts with authoritative state",
    )
  }
  let (expected_opt, exp_err) = parse_activation_run_id_array(payload, "expectedRunIds", max_limit)
  match exp_err {
    Some(e) =>
      return err_decision(
        match e.error_code { Some(c) => c; None => "machine_activation_invalid" },
        e.error_status,
        match e.error_message { Some(m) => m; None => "expectedRunIds is invalid" },
      )
    None => ()
  }
  let (adopted_opt, ado_err) = parse_activation_run_id_array(payload, "adoptedRunIds", max_limit)
  match ado_err {
    Some(e) =>
      return err_decision(
        match e.error_code { Some(c) => c; None => "machine_activation_invalid" },
        e.error_status,
        match e.error_message { Some(m) => m; None => "adoptedRunIds is invalid" },
      )
    None => ()
  }
  let (terminal_opt, term_err) = parse_activation_run_id_array(payload, "naturalTerminalRunIds", max_limit)
  match term_err {
    Some(e) =>
      return err_decision(
        match e.error_code { Some(c) => c; None => "machine_activation_invalid" },
        e.error_status,
        match e.error_message { Some(m) => m; None => "naturalTerminalRunIds is invalid" },
      )
    None => ()
  }
  let expected = expected_opt.unwrap()
  let adopted = adopted_opt.unwrap()
  let terminal = terminal_opt.unwrap()
  let combined : Array[String] = []
  for i = 0; i < adopted.length(); i = i + 1 {
    combined.push(adopted[i])
  }
  for i = 0; i < terminal.length(); i = i + 1 {
    combined.push(terminal[i])
  }
  let mut overlap = false
  for i = 0; i < adopted.length(); i = i + 1 {
    if arr_contains_str(terminal, adopted[i]) {
      overlap = true
      break
    }
  }
  let row_expected_ids : Array[String] = []
  match json_get_arr(row, "expected_run_ids_json") {
    Some(a) =>
      for i = 0; i < a.length(); i = i + 1 {
        match a[i] {
          String(s) => row_expected_ids.push(s)
          _ => ()
        }
      }
    None => ()
  }
  let run_set_digest = match json_get_str(payload, "runSetDigest") { Some(v) => v; None => "" }
  let row_expected_digest = match json_get_str(row, "expected_run_set_digest") { Some(v) => v; None => "" }
  if !is_hex_lower_64(run_set_digest) ||
     !same_str_set(expected, combined) ||
     overlap ||
     !same_str_set(expected, row_expected_ids) ||
     run_set_digest != row_expected_digest {
    return err_decision(
      "machine_activation_run_accounting_incomplete",
      400,
      "Machine Daemon activation evidence is invalid",
    )
  }
  // Validate adoptedRuns evidence array shape
  let adopted_runs = match json_get_arr(payload, "adoptedRuns") {
    Some(a) => a
    None =>
      return err_decision("machine_activation_invalid", 400, "payload.adoptedRuns is invalid")
  }
  if adopted_runs.length() != adopted.length() || adopted_runs.length() > max_limit {
    return err_decision(
      "machine_activation_run_evidence_conflict",
      409,
      "Adopted Run proof set does not match the accounted Run set",
    )
  }
  for i = 0; i < adopted_runs.length(); i = i + 1 {
    let entry = match adopted_runs[i] {
      Object(o) => o
      _ => return err_decision("invalid_machine_command", 400, "payload.adoptedRuns[] is invalid")
    }
    let rid = match json_get_nonempty_trimmed(entry, "runId") {
      Some(s) if utf8_byte_len(s) <= 200 => s
      _ => return err_decision("invalid_machine_command", 400, "adoptedRuns.runId is invalid")
    }
    let akh = match json_get_str(entry, "adoptionKeyHash") { Some(s) => s; None => "" }
    let exe_ok = match entry.get("executableSha256") {
      None | Some(Null) => true
      Some(String(s)) => is_hex_lower_64(s)
      _ => false
    }
    let nonce_ok = match json_get_str(entry, "wrapperNonce") {
      Some(s) => s.length() >= 32
      None => false
    }
    let birth_ok = match json_get_str(entry, "processBirthId") {
      Some(s) => is_digits_1_to_20(s)
      None => false
    }
    if !arr_contains_str(adopted, rid) || !is_hex_lower_64(akh) || !exe_ok || !nonce_ok || !birth_ok {
      return err_decision(
        "machine_activation_run_evidence_conflict",
        409,
        "Adopted Run proof set does not match the accounted Run set",
      )
    }
  }
  let phase = match json_get_str(row, "phase") { Some(v) => v; None => "" }
  let row_digest = match json_get_str(row, "run_set_digest") { Some(v) => v; None => "" }
  if phase == "activation_prepared" && row_digest == run_set_digest {
    return {
      decision: "idempotent",
      adopted_run_ids: FixedArray::from_array(adopted),
      terminal_run_ids: FixedArray::from_array(terminal),
      receipt_id: None,
      error_code: None,
      error_status: 200,
      error_message: None,
    }
  }
  if phase != "recovering" {
    return err_decision(
      "machine_activation_phase_conflict",
      409,
      "Machine Daemon activation conflicts with authoritative state",
    )
  }
  {
    decision: "prepare",
    adopted_run_ids: FixedArray::from_array(adopted),
    terminal_run_ids: FixedArray::from_array(terminal),
    receipt_id: Some("prepared:\{row_tx}:\{run_set_digest}"),
    error_code: None,
    error_status: 200,
    error_message: None,
  }
}

///|
#export_name("verifyActivationDbEvidence")
pub fn verify_activation_db_evidence(
  adopted_run_ids : FixedArray[String],
  terminal_run_ids : FixedArray[String],
  routes_json : String,
  runs_json : String,
  evidence_json : String,
) -> ControlGateResult {
  let routes = match parse_json_arr(routes_json) {
    Some(a) => a
    None => []
  }
  let route_terminal : Map[String, Bool] = Map([])
  for i = 0; i < routes.length(); i = i + 1 {
    match routes[i] {
      Object(o) =>
        match json_get_str(o, "run_id") {
          Some(rid) => route_terminal[rid] = json_has_non_null(o, "terminal_at")
          None => ()
        }
      _ => ()
    }
  }
  for i = 0; i < adopted_run_ids.length(); i = i + 1 {
    match route_terminal.get(adopted_run_ids[i]) {
      Some(false) => ()
      _ =>
        return gate_err(
          "machine_activation_run_evidence_conflict",
          409,
          "Machine Daemon Run adoption evidence conflicts with authoritative lifecycle state",
        )
    }
  }
  for i = 0; i < terminal_run_ids.length(); i = i + 1 {
    match route_terminal.get(terminal_run_ids[i]) {
      Some(true) => ()
      _ =>
        return gate_err(
          "machine_activation_run_evidence_conflict",
          409,
          "Machine Daemon Run adoption evidence conflicts with authoritative lifecycle state",
        )
    }
  }
  if adopted_run_ids.length() == 0 {
    return gate_ok()
  }
  let runs = match parse_json_arr(runs_json) {
    Some(a) => a
    None => []
  }
  let continuity_by_run : Map[String, Map[String, Json]] = Map([])
  for i = 0; i < runs.length(); i = i + 1 {
    match runs[i] {
      Object(o) =>
        match json_get_str(o, "run_id") {
          Some(rid) =>
            match json_get_obj(o, "metadata_json") {
              Some(meta) =>
                match json_get_obj(meta, "continuity") {
                  Some(c) => continuity_by_run[rid] = c
                  None => ()
                }
              None => ()
            }
          None => ()
        }
      _ => ()
    }
  }
  let evidence = match parse_json_arr(evidence_json) {
    Some(a) => a
    None => []
  }
  let fields = ["adoptionKeyHash", "wrapperNonce", "processBirthId", "executableSha256"]
  for i = 0; i < evidence.length(); i = i + 1 {
    match evidence[i] {
      Object(ev) => {
        let rid = match json_get_str(ev, "runId") { Some(s) => s; None => "" }
        let bound = match continuity_by_run.get(rid) {
          Some(c) => c
          None => Map([])
        }
        for f = 0; f < fields.length(); f = f + 1 {
          let key = fields[f]
          let bval = match bound.get(key) { Some(Null) | None => None; Some(v) => Some(v) }
          let eval = match ev.get(key) { Some(Null) | None => None; Some(v) => Some(v) }
          let same = match (bval, eval) {
            (None, None) => true
            (Some(a), Some(b)) => a == b
            _ => false
          }
          if !same {
            return gate_err(
              "machine_activation_run_evidence_conflict",
              409,
              "Run challenge evidence does not match its Hub execution binding",
            )
          }
        }
      }
      _ => ()
    }
  }
  gate_ok()
}

///|
#export_name("decideActivationAdvance")
pub fn decide_activation_advance(
  row_json : String,
  payload_json : String,
  connection_epoch : Double,
) -> ActivationAdvanceDecision {
  let err_d = fn(code : String, status : Int, msg : String) -> ActivationAdvanceDecision {
    {
      decision: "error",
      next_phase: "",
      needs_daemon_fence: false,
      receipt_id: "",
      receipt_column: None,
      error_code: Some(code),
      error_status: status,
      error_message: Some(msg),
    }
  }
  let row = match parse_json_obj(row_json) {
    Some(r) => r
    None =>
      return err_d(
        "machine_activation_identity_mismatch",
        409,
        "Machine Daemon activation conflicts with authoritative state",
      )
  }
  let payload = match parse_json_obj(payload_json) {
    Some(p) => p
    None => return err_d("invalid_machine_command", 400, "payload is invalid")
  }
  let row_tx = match json_get_str(row, "transaction_id") { Some(v) => v; None => "" }
  let row_art = match json_get_str(row, "artifact_sha256") { Some(v) => v; None => "" }
  let row_epoch = match json_get_num(row, "provisional_connection_epoch") { Some(v) => v; None => -1.0 }
  let p_tx = match json_get_str(payload, "transactionId") { Some(v) => v; None => "" }
  let p_art = match json_get_str(payload, "artifactSha256") { Some(v) => v; None => "" }
  if row_tx != p_tx || row_art != p_art || row_epoch != connection_epoch {
    return err_d(
      "machine_activation_identity_mismatch",
      409,
      "Machine Daemon activation conflicts with authoritative state",
    )
  }
  let requested = match json_get_nonempty_trimmed(payload, "phase") {
    Some(s) if utf8_byte_len(s) <= 32 => s
    _ => return err_d("invalid_machine_command", 400, "phase is invalid")
  }
  let (next, expected_phase) = match requested {
    "active_fenced" => ("active_fenced", "activation_prepared")
    "active" => ("active", "active_fenced")
    "stable_granted" => ("stable_granted", "active")
    "abort" => ("aborted", "recovering")
    _ =>
      return err_d(
        "machine_activation_invalid",
        400,
        "Machine Daemon activation evidence is invalid",
      )
  }
  let row_phase = match json_get_str(row, "phase") { Some(v) => v; None => "" }
  if row_phase == next {
    return {
      decision: "idempotent",
      next_phase: next,
      needs_daemon_fence: false,
      receipt_id: "",
      receipt_column: None,
      error_code: None,
      error_status: 200,
      error_message: None,
    }
  }
  if row_phase != expected_phase {
    return err_d(
      "machine_activation_phase_conflict",
      409,
      "Machine Daemon activation conflicts with authoritative state",
    )
  }
  let receipt_column = match next {
    "active_fenced" => Some("active_fenced_receipt_id")
    "active" => Some("active_receipt_id")
    _ => None
  }
  {
    decision: "advance",
    next_phase: next,
    needs_daemon_fence: next == "active_fenced",
    receipt_id: "\{next}:\{row_tx}",
    receipt_column,
    error_code: None,
    error_status: 200,
    error_message: None,
  }
}

///|
#export_name("prepareDaemonCommitPlan")
pub fn prepare_daemon_commit_plan(
  action : String,
  has_current : Bool,
  current_status : String?,
  has_capabilities : Bool,
  observed_hostname : String?,
  display_name : String?,
) -> DaemonCommitPlan {
  let status = if action == "connect" || action == "confirm-online" {
    "online"
  } else if action == "unregister" || action == "failed-deliver" {
    "offline"
  } else if has_current {
    match current_status { Some(s) => s; None => "enrolled" }
  } else {
    "enrolled"
  }
  let projects = action == "connect" || action == "confirm-online" ||
    action == "unregister" || action == "failed-deliver" || action == "enroll"
  let skip_update = has_current && !projects
  let updates_metadata = !has_current || action == "enroll" || action == "connect"
  let host_name = match observed_hostname {
    Some(s) => {
      let t = trim_js(s)
      if t.length() > 0 && utf8_byte_len(t) <= 160 { Some(t) } else { None }
    }
    None => None
  }
  let clean_display = match display_name {
    Some(s) => {
      let t = trim_js(s)
      if t.length() > 0 { Some(t) } else { None }
    }
    None => None
  }
  {
    skip_update,
    status,
    updates_metadata,
    increment_epoch: if action == "connect" { 1 } else { 0 },
    ensure_machine_name: action == "enroll" || action == "connect",
    replace_capabilities: action == "connect" || (updates_metadata && has_capabilities),
    host_name,
    display_name: clean_display,
  }
}

///|
#export_name("requiredHarnessCapabilities")
pub fn required_harness_capabilities(
  preset_id : String,
  action : String,
  is_login_action : Bool,
  is_quota_access_action : Bool,
) -> FixedArray[HarnessCapabilityCheck] {
  let out : Array[HarnessCapabilityCheck] = []
  if preset_id == "cursor" && action == "update" {
    out.push({
      query_name: "machine_harness_cursor_launcher_v2",
      capability: "machine_harness_cursor_launcher_v1",
      message: "Update this machine's daemon before updating Cursor",
    })
  }
  if action == "uninstall" {
    out.push({
      query_name: "machine_harness_uninstall_v2",
      capability: "machine_harness_uninstall_v1",
      message: "Update this machine's daemon before uninstalling harnesses",
    })
  }
  if action == "login_start_account" {
    out.push({
      query_name: "machine_harness_login_account_v1",
      capability: "machine_harness_login_account_v1",
      message: "Update this machine's daemon to connect the harness account",
    })
  }
  if is_login_action {
    out.push({
      query_name: "machine_harness_login_v1",
      capability: "machine_harness_login_v1",
      message: "Update this machine's daemon before signing in to harnesses from here",
    })
  }
  if action == "logout" {
    out.push({
      query_name: "machine_harness_logout_v1",
      capability: "machine_harness_logout_v1",
      message: "Update this machine's daemon before signing out harnesses from here",
    })
  }
  if is_quota_access_action {
    out.push({
      query_name: "machine_harness_quota_access_v1",
      capability: "machine_harness_quota_access_v1",
      message: "Update this machine's daemon before allowing it to read a harness's sign-in for its quota",
    })
  }
  if action == "quota_reset" {
    out.push({
      query_name: "machine_harness_quota_reset_v1",
      capability: "machine_harness_quota_reset_v1",
      message: "Update this machine's daemon before resetting quota from here",
    })
  }
  if action == "check" {
    out.push({
      query_name: "machine_harness_check_v1",
      capability: "machine_harness_check_v1",
      message: "Update this machine's daemon before checking a harness's sign-in from here",
    })
  }
  if action == "release" {
    out.push({
      query_name: "machine_harness_release_v1",
      capability: "machine_harness_release_v1",
      message: "This machine's daemon cannot receive harness releases yet",
    })
  }
  out.push({
    query_name: "machine_harness_action_daemon_v2",
    capability: "machine_harness_action_v1",
    message: "The Machine is offline or its xMatrix daemon cannot manage harnesses yet",
  })
  FixedArray::from_array(out)
}

///|
#export_name("validateIssueSleepOrRecoverPayload")
pub fn validate_issue_sleep_or_recover_payload(
  command_type : String,
  payload_json : String,
) -> ControlGateResult {
  let payload = match parse_json_obj(payload_json) {
    Some(p) => p
    None => return gate_err("invalid_machine_command", 400, "payload is invalid")
  }
  if command_type == "sleep" {
    let type_ok = match json_get_str(payload, "type") {
      Some("machine_sleep_agent") => true
      _ => false
    }
    let req_fields = ["runId", "executionKey", "instanceId"]
    let mut fields_ok = true
    for i = 0; i < req_fields.length(); i = i + 1 {
      match json_get_nonempty_trimmed(payload, req_fields[i]) {
        Some(_) => ()
        None => fields_ok = false
      }
    }
    let idle_ok = match json_get_num(payload, "idleForMillis") {
      Some(n) => is_safe_int(n) && n >= 0.0
      None => false
    }
    let allowed = ["type", "requestId", "runId", "executionKey", "instanceId", "idleForMillis"]
    let mut keys_ok = true
    for k, _ in payload {
      if !arr_contains_str(allowed, k) {
        keys_ok = false
      }
    }
    if !type_ok || !fields_ok || !idle_ok || !keys_ok {
      return gate_err("invalid_sleep_command", 400, "Sleep command is invalid")
    }
    return gate_ok()
  }
  if command_type == "recover_reply" {
    let req = ["runId", "instanceId", "executionKey", "channelId", "executionId"]
    for i = 0; i < req.length(); i = i + 1 {
      match json_get_nonempty_trimmed(payload, req[i]) {
        Some(s) if utf8_byte_len(s) <= 300 => ()
        _ => return gate_err("invalid_machine_command", 400, "payload.\{req[i]} is invalid")
      }
    }
    let allowed = [
      "type", "requestId", "runId", "instanceId", "executionKey", "channelId",
      "executionId", "messageId", "relayLease",
    ]
    for k, _ in payload {
      if !arr_contains_str(allowed, k) {
        return gate_err("invalid_machine_command", 400, "Recovery command has unsupported fields")
      }
    }
    match json_get_str(payload, "type") {
      Some("machine_recover_reply") => ()
      _ => return gate_err("invalid_machine_command", 400, "Recovery command type is invalid")
    }
  }
  gate_ok()
}

///|
#export_name("evaluateMachineLeaseFence")
pub fn evaluate_machine_lease_fence(
  action : String,
  fence : String,
  connection_epoch : Double,
  lease_daemon_epoch_matches : Bool,
  lease_owner : String,
  lease_generation : Double,
  entity_version : Double,
  cmd_status : String,
  cmd_lease_owner : String?,
  cmd_lease_gen : Double,
  cmd_version : Double,
  cmd_lease_live : Bool,
  cmd_type : String,
  lease_until_ms : Double,
  updated_at_ms : Double,
  created_at_ms : Double,
  observed_at_ms : Double,
  skew_ms : Double,
) -> LeaseFenceResult {
  if fence == "live" && !lease_daemon_epoch_matches {
    return {
      ok: false,
      reason: Some("\{action}.epoch"),
      message: Some("Machine lease belongs to another Daemon epoch"),
      command_type: None,
      has_timing: false,
      lease_window_ms: 0,
      lease_expired_for_ms: 0,
      command_age_ms: 0,
    }
  }
  let mut stale : String? = if cmd_status != "leased" {
    Some("status")
  } else if cmd_lease_owner != Some(lease_owner) {
    Some("owner")
  } else if cmd_lease_gen != lease_generation {
    Some("generation")
  } else if cmd_version != entity_version {
    Some("version")
  } else if fence == "live" && !cmd_lease_live {
    Some("expired")
  } else {
    None
  }
  if stale == Some("expired") && cmd_type != "quota_probe" {
    let late = observed_at_ms - lease_until_ms
    if is_finite(late) && late >= 0.0 && late < skew_ms {
      stale = None
    }
  }
  match stale {
    None =>
      {
        ok: true,
        reason: None,
        message: None,
        command_type: None,
        has_timing: false,
        lease_window_ms: 0,
        lease_expired_for_ms: 0,
        command_age_ms: 0,
      }
    Some(s) => {
      let clamp = fn(ms : Double, max_val : Double) -> Int {
        let r = (ms + 0.5).floor()
        let v = if r < 0.0 { 0.0 } else if r > max_val { max_val } else { r }
        v.to_int()
      }
      let has_timing = s == "expired" &&
        is_finite(lease_until_ms) &&
        is_finite(updated_at_ms) &&
        is_finite(created_at_ms) &&
        is_finite(observed_at_ms)
      let lease_window_ms = if has_timing {
        clamp(lease_until_ms - updated_at_ms, 60000.0)
      } else {
        0
      }
      let lease_expired_for_ms = if has_timing {
        clamp(observed_at_ms - lease_until_ms, 86400000.0)
      } else {
        0
      }
      let command_age_ms = if has_timing {
        clamp(observed_at_ms - created_at_ms, 86400000.0)
      } else {
        0
      }
      let _ = connection_epoch
      {
        ok: false,
        reason: Some("\{action}.\{s}"),
        message: Some("Machine command lease is stale"),
        command_type: Some(cmd_type),
        has_timing,
        lease_window_ms,
        lease_expired_for_ms,
        command_age_ms,
      }
    }
  }
}

///|
#export_name("validateRenewExpectedJson")
pub fn validate_renew_expected_json(
  expected_json : String,
  issued_json : String,
) -> ControlGateResult {
  let expected = match parse_json_obj(expected_json) {
    Some(o) => o
    None => return gate_err("invalid_machine_command", 400, "expected is invalid")
  }
  let issued = match parse_json_obj(issued_json) {
    Some(o) => o
    None => return gate_err("invalid_machine_command", 400, "issuedPayload is invalid")
  }
  let issued_ws = match json_get_obj(issued, "workspace") {
    Some(o) => o
    None => return gate_err("invalid_machine_command", 400, "issuedPayload.workspace is invalid")
  }
  let exp_has_launch = json_has_non_null(expected, "launchId")
  let iss_has_launch = json_has_non_null(issued, "launchId")
  if exp_has_launch != iss_has_launch {
    return gate_err("machine_command_payload_mismatch", 409, "Machine command launchId does not match")
  }
  if exp_has_launch {
    let e_lid = match json_get_nonempty_trimmed(expected, "launchId") {
      Some(s) if utf8_byte_len(s) <= 300 => s
      _ => return gate_err("invalid_machine_command", 400, "expected.launchId is invalid")
    }
    let i_lid = match json_get_nonempty_trimmed(issued, "launchId") {
      Some(s) if utf8_byte_len(s) <= 300 => s
      _ => return gate_err("invalid_machine_command", 400, "issuedPayload.launchId is invalid")
    }
    if e_lid != i_lid {
      return gate_err("machine_command_payload_mismatch", 409, "Machine command launchId does not match")
    }
  }
  let fields = ["spaceId", "runId", "instanceId", "executionKey", "channelId"]
  for i = 0; i < fields.length(); i = i + 1 {
    let field = fields[i]
    let e_val = match json_get_nonempty_trimmed(expected, field) {
      Some(s) if utf8_byte_len(s) <= 300 => s
      _ => return gate_err("invalid_machine_command", 400, "expected.\{field} is invalid")
    }
    let i_val = match json_get_nonempty_trimmed(issued, field) {
      Some(s) if utf8_byte_len(s) <= 300 => s
      _ => return gate_err("invalid_machine_command", 400, "issuedPayload.\{field} is invalid")
    }
    if e_val != i_val {
      return gate_err("machine_command_payload_mismatch", 409, "Machine command \{field} does not match")
    }
  }
  let e_agent = match json_get_nonempty_trimmed(expected, "agentId") {
    Some(s) if utf8_byte_len(s) <= 300 => s
    _ => return gate_err("invalid_machine_command", 400, "expected.agentId is invalid")
  }
  let i_agent = match json_get_nonempty_trimmed(issued, "identityId") {
    Some(s) if utf8_byte_len(s) <= 300 => s
    _ => return gate_err("invalid_machine_command", 400, "issuedPayload.identityId is invalid")
  }
  let e_cwd = match json_get_nonempty_trimmed(expected, "workspaceCanonicalCwd") {
    Some(s) if utf8_byte_len(s) <= 4000 => s
    _ => return gate_err("invalid_machine_command", 400, "expected.workspaceCanonicalCwd is invalid")
  }
  let i_cwd = match json_get_nonempty_trimmed(issued_ws, "canonicalCwd") {
    Some(s) if utf8_byte_len(s) <= 4000 => s
    _ => return gate_err("invalid_machine_command", 400, "issuedPayload.workspace.canonicalCwd is invalid")
  }
  if e_agent != i_agent || e_cwd != i_cwd {
    return gate_err("machine_command_payload_mismatch", 409, "Machine command spawn authority does not match")
  }
  gate_ok()
}

///|
#export_name("validateExactCommandResultJson")
pub fn validate_exact_command_result_json(
  command_type : String,
  issued_json : String,
  event_type : String,
  payload_json : String,
  control_id : String,
  phase : String,
  allowed_keys : FixedArray[String],
  parsed_message : String?,
) -> ExactResultCheck {
  let fail = fn(msg : String, check : String) -> ExactResultCheck {
    { ok: false, reason: Some("\{phase}.\{check}"), message: Some(msg) }
  }
  if machine_result_event_type(command_type) != Some(event_type) {
    return fail("Machine result does not match the leased command", "type")
  }
  let payload = match parse_json_obj(payload_json) {
    Some(o) => o
    None => return fail("Machine result does not match the leased command", "request_id")
  }
  let issued = match parse_json_obj(issued_json) {
    Some(o) => o
    None => Map([])
  }
  if json_get_str(payload, "requestId") != Some(control_id) {
    return fail("Machine result does not match the leased command", "request_id")
  }
  if allowed_keys.length() > 0 {
    for k, _ in payload {
      if !fixed_contains_str(allowed_keys, k) {
        let msg = match parsed_message { Some(m) => m; None => "Machine result differs from the issued command" }
        let check = if command_type == "quota_probe" { "quota_probe.envelope" } else { command_type }
        return fail(msg, check)
      }
    }
  }
  if command_type == "sleep" {
    let slept_ok = match payload.get("slept") {
      Some(True) | Some(False) => true
      _ => false
    }
    let reason_ok = match payload.get("reason") {
      None => true
      Some(String("not_idle")) | Some(String("not_running")) | Some(String("not_resumable")) => true
      _ => false
    }
    let sleep_keys = ["type", "requestId", "runId", "executionKey", "instanceId", "slept", "reason", "relayLease"]
    let mut keys_ok = true
    for k, _ in payload {
      if !arr_contains_str(sleep_keys, k) {
        keys_ok = false
      }
    }
    if !slept_ok || !reason_ok || !keys_ok {
      return fail("Sleep result differs from the issued command", "sleep")
    }
  }
  if command_type == "recover_reply" {
    match json_get_obj(payload, "result") {
      None => return fail("Recovery result differs from the selected reply", "recover_reply")
      Some(res) =>
        if json_get_str(res, "status") == Some("committed") {
          match issued.get("messageId") {
            Some(iss_mid) =>
              if res.get("messageId") != Some(iss_mid) {
                return fail("Recovery result differs from the selected reply", "recover_reply")
              }
            None => ()
          }
        }
    }
  }
  let identity_fields : Array[String] = if command_type == "spawn" {
    ["launchId", "runId", "executionKey", "instanceId", "channelId", "agentName", "identityId"]
  } else {
    [
      "runId", "executionKey", "agentId", "instanceId", "resumeSessionKey",
      "daemonRequestId", "repoIdentity", "repoKeyId", "slotId", "worktreeDisposition",
    ]
  }
  if command_type == "recover_reply" {
    identity_fields.push("channelId")
    identity_fields.push("executionId")
  }
  for i = 0; i < identity_fields.length(); i = i + 1 {
    let field = identity_fields[i]
    match issued.get(field) {
      None => ()
      Some(iss_val) =>
        match payload.get(field) {
          None =>
            return fail(
              "Machine result target differs from the issued command",
              "target.\{snake_case_ascii(field)}.missing",
            )
          Some(pay_val) =>
            if pay_val != iss_val {
              return fail(
                "Machine result target differs from the issued command",
                "target.\{snake_case_ascii(field)}",
              )
            }
        }
    }
  }
  { ok: true, reason: None, message: None }
}

///|
#export_name("validateCommandStatusMatchJson")
pub fn validate_command_status_match_json(
  row_command_type : String,
  expected_command_type : String,
  payload_json : String,
  expected_json : String,
) -> Bool {
  if row_command_type != expected_command_type {
    return false
  }
  let payload = match parse_json_obj(payload_json) {
    Some(o) => o
    None => return false
  }
  let expected = match parse_json_obj(expected_json) {
    Some(o) => o
    None => return true
  }
  for k, v in expected {
    if payload.get(k) != Some(v) {
      return false
    }
  }
  true
}

///|
#export_name("normalizeTextTaskTargets")
pub fn normalize_text_task_targets(
  owner_ids : FixedArray[String],
  machine_ids : FixedArray[String],
  max_targets : Int,
) -> TextTaskTargetBatch {
  let seen : Map[String, Bool] = Map([])
  let out_owners : Array[String] = []
  let out_machines : Array[String] = []
  let count = if owner_ids.length() < machine_ids.length() {
    owner_ids.length()
  } else {
    machine_ids.length()
  }
  for i = 0; i < count && out_owners.length() < max_targets; i = i + 1 {
    let key = "\{owner_ids[i]}\u{0000}\{machine_ids[i]}"
    if seen.contains(key) {
      continue
    }
    seen[key] = true
    out_owners.push(owner_ids[i])
    out_machines.push(machine_ids[i])
  }
  {
    owner_ids: FixedArray::from_array(out_owners),
    machine_ids: FixedArray::from_array(out_machines),
  }
}

///|
#export_name("deduplicateResourceHistoryBuckets")
pub fn deduplicate_resource_history_buckets(
  observed_ms : FixedArray[Double],
) -> ResourceHistoryBucketResult {
  let best_idx_by_min : Map[Int64, Int] = Map([])
  let best_obs_by_min : Map[Int64, Double] = Map([])
  let minutes : Array[Int64] = []
  for i = 0; i < observed_ms.length(); i = i + 1 {
    let obs = observed_ms[i]
    if !is_finite(obs) {
      continue
    }
    let obs_i64 = obs.to_int64()
    let rem = (obs_i64 % 60000L + 60000L) % 60000L
    let minute = obs_i64 - rem
    match best_obs_by_min.get(minute) {
      None => {
        minutes.push(minute)
        best_obs_by_min[minute] = obs
        best_idx_by_min[minute] = i
      }
      Some(prev) =>
        if prev <= obs {
          best_obs_by_min[minute] = obs
          best_idx_by_min[minute] = i
        }
    }
  }
  minutes.sort_by(fn(a, b) { if a < b { -1 } else if a > b { 1 } else { 0 } })
  let out_min : Array[Double] = []
  let out_idx : Array[Int] = []
  for i = 0; i < minutes.length(); i = i + 1 {
    let m = minutes[i]
    out_min.push(m.to_double())
    out_idx.push(best_idx_by_min[m])
  }
  {
    minute_ms: FixedArray::from_array(out_min),
    best_indices: FixedArray::from_array(out_idx),
  }
}

///|
#export_name("projectActivationReceiptJson")
pub fn project_activation_receipt_json(
  row_json : String,
  explicit_receipt_id : String?,
) -> String {
  let row = match parse_json_obj(row_json) {
    Some(o) => o
    None => return "{}"
  }
  let tx_id = match json_get_str(row, "transaction_id") { Some(s) => s; None => "" }
  let phase = match json_get_str(row, "phase") { Some(s) => s; None => "" }
  let id = match explicit_receipt_id {
    Some(s) => s
    None =>
      if phase == "activation_prepared" {
        match json_get_nonempty_trimmed(row, "prepared_receipt_id") {
          Some(s) => s
          None => "\{phase}:\{tx_id}"
        }
      } else if phase == "active_fenced" {
        match json_get_nonempty_trimmed(row, "active_fenced_receipt_id") {
          Some(s) => s
          None => "\{phase}:\{tx_id}"
        }
      } else if phase == "active" {
        match json_get_nonempty_trimmed(row, "active_receipt_id") {
          Some(s) => s
          None => "\{phase}:\{tx_id}"
        }
      } else {
        "\{phase}:\{tx_id}"
      }
  }
  let out : Map[String, Json] = Map([
    ("transactionId", Json::string(tx_id)),
    ("artifactSha256", Json::string(match json_get_str(row, "artifact_sha256") { Some(s) => s; None => "" })),
    ("connectionEpoch", Json::number(match json_get_num(row, "provisional_connection_epoch") { Some(n) => n; None => 0.0 })),
    ("phase", Json::string(phase)),
    ("receiptId", Json::string(id)),
  ])
  if phase == "recovering" {
    out["runSetDigest"] = Json::string(match json_get_str(row, "expected_run_set_digest") { Some(s) => s; None => "" })
    let expected_arr = match json_get_arr(row, "expected_run_ids_json") { Some(a) => a; None => [] }
    out["expectedRunIds"] = Json::array(expected_arr)
  } else {
    match json_get_nonempty_trimmed(row, "run_set_digest") {
      Some(s) => out["runSetDigest"] = Json::string(s)
      None => ()
    }
  }
  let opt_keys = [
    ("prepared_receipt_id", "preparedReceiptId"),
    ("active_fenced_receipt_id", "activeFencedReceiptId"),
    ("active_receipt_id", "activeReceiptId"),
  ]
  for i = 0; i < opt_keys.length(); i = i + 1 {
    let (src_k, dst_k) = opt_keys[i]
    match json_get_nonempty_trimmed(row, src_k) {
      Some(s) => out[dst_k] = Json::string(s)
      None => ()
    }
  }
  Json::object(out).stringify()
}

///|
#export_name("mergeDaemonCommitMetadataJson")
pub fn merge_daemon_commit_metadata_json(
  updates_metadata : Bool,
  input_metadata_json : String?,
  existing_metadata_json : String?,
  parsed_input_harnesses_json : String?,
  parsed_existing_harnesses_json : String?,
  input_harnesses_captured_ms : Double,
  existing_harnesses_captured_ms : Double,
) -> String {
  let body : Map[String, Json] = if updates_metadata {
    match input_metadata_json {
      Some(raw) => match parse_json_obj(raw) { Some(o) => o; None => Map([]) }
      None => Map([])
    }
  } else {
    Map([])
  }
  let existing : Map[String, Json]? = match existing_metadata_json {
    Some(raw) => parse_json_obj(raw)
    None => None
  }
  body.remove("opencodeSignedInAt")
  let had_input_harnesses = body.contains("harnesses")
  let has_existing_harnesses = match parsed_existing_harnesses_json {
    Some(s) if s.length() > 0 => true
    _ => false
  }
  let existing_harnesses_val : Json? = match parsed_existing_harnesses_json {
    Some(raw) if raw.length() > 0 =>
      match (@json.parse(raw) catch { _ => Json::null() }) {
        Null => None
        v => Some(v)
      }
    _ => None
  }
  let input_harnesses_val : Json? = match parsed_input_harnesses_json {
    Some(raw) if raw.length() > 0 =>
      match (@json.parse(raw) catch { _ => Json::null() }) {
        Null => None
        v => Some(v)
      }
    _ => None
  }
  match existing {
    Some(ex) =>
      if body.length() > 0 {
        match ex.get("opencodeSignedInAt") {
          Some(v) if v != Json::null() && v != Json::string("") && v != Json::boolean(false) =>
            body["opencodeSignedInAt"] = v
          _ => ()
        }
      }
    None => ()
  }
  if had_input_harnesses {
    match input_harnesses_val {
      Some(ih) =>
        match existing_harnesses_val {
          Some(eh) if existing_harnesses_captured_ms >= input_harnesses_captured_ms =>
            body["harnesses"] = eh
          _ => body["harnesses"] = ih
        }
      None =>
        match existing_harnesses_val {
          Some(eh) => body["harnesses"] = eh
          None => body.remove("harnesses")
        }
    }
  } else if has_existing_harnesses && body.length() > 0 {
    match existing_harnesses_val {
      Some(eh) => body["harnesses"] = eh
      None => ()
    }
  }
  if !body.contains("machineResources") && body.length() > 0 {
    match existing {
      Some(ex) =>
        match ex.get("machineResources") {
          Some(v) if v != Json::null() => body["machineResources"] = v
          _ => ()
        }
      None => ()
    }
  }
  Json::object(body).stringify()
}

///|
#export_name("projectDaemonRowJson")
pub fn project_daemon_row_json(
  row_json : String,
  created_at_iso : String,
  updated_at_iso : String,
  unanswered_since_iso : String?,
  codex_voice_failed_at_iso : String?,
) -> String {
  let row = match parse_json_obj(row_json) {
    Some(o) => o
    None => return "{}"
  }
  let host = json_get_nonempty_trimmed(row, "hostname")
  let host_str = match host { Some(h) => h; None => "" }
  let status = match json_get_str(row, "status") { Some(s) => s; None => "" }
  let online = status == "online"
  let display = match json_get_nonempty_trimmed(row, "display_name") {
    Some(d) => d
    None => "xmatrix-daemon-\{host_str}"
  }
  let caps = match json_get_arr(row, "capabilities_json") { Some(a) => a; None => [] }
  let meta = match json_get_obj(row, "metadata_json") { Some(m) => m; None => Map([]) }
  let out : Map[String, Json] = Map([
    ("id", Json::string(match json_get_str(row, "daemon_id") { Some(s) => s; None => "" })),
    ("userId", Json::string(match json_get_str(row, "owner_user_id") { Some(s) => s; None => "" })),
    ("email", Json::string(match json_get_str(row, "owner_email") { Some(s) => s; None => "" })),
    ("name", Json::string(display)),
    ("status", Json::string(status)),
    ("machineId", Json::string(match json_get_str(row, "machine_id") { Some(s) => s; None => "" })),
    ("hostId", Json::string(host_str)),
    ("capabilities", Json::array(caps)),
    ("metadata", Json::object(meta)),
    ("version", Json::number(match json_get_num(row, "version") { Some(n) => n; None => 0.0 })),
    ("connectedAt", Json::string(created_at_iso)),
    ("firstSeenAt", Json::string(created_at_iso)),
    ("lastSeenAt", Json::string(updated_at_iso)),
  ])
  match host {
    Some(h) => {
      out["hostName"] = Json::string(h)
      out["hostname"] = Json::string(h)
    }
    None => ()
  }
  match json_get_nonempty_trimmed(row, "machine_name") {
    Some(mn) => out["machineName"] = Json::string(mn)
    None => ()
  }
  match json_get_nonempty_trimmed(row, "parent_machine_id") {
    Some(pm) => out["parentMachineId"] = Json::string(pm)
    None => ()
  }
  match row.get("auto_assign") {
    Some(False) => out["autoAssign"] = Json::boolean(false)
    _ => ()
  }
  match json_get_num(row, "active_runs") {
    Some(n) if is_finite(n) => out["activeRuns"] = Json::number(n)
    _ => ()
  }
  if online {
    match unanswered_since_iso {
      Some(s) => out["unansweredSince"] = Json::string(s)
      None => ()
    }
    match codex_voice_failed_at_iso {
      Some(s) => out["codexVoiceFailedAt"] = Json::string(s)
      None => ()
    }
  }
  Json::object(out).stringify()
}

///|
pub(all) struct UnansweredSpawnReportsResult {
  reports_json : String
  channel_ids : FixedArray[String]
}

///|
#export_name("buildUnansweredSpawnReportsJson")
pub fn build_unanswered_spawn_reports_json(
  rows_json : String,
  owner_user_id : String,
  owner_email : String,
  machine_id : String,
  host_id : String,
  connection_epoch : Double,
  spawn_detail : String,
) -> UnansweredSpawnReportsResult {
  let rows = match parse_json_arr(rows_json) { Some(a) => a; None => [] }
  let reports : Array[Json] = []
  let seen_ch : Map[String, Bool] = Map([])
  let ch_ids : Array[String] = []
  for i = 0; i < rows.length(); i = i + 1 {
    match rows[i] {
      Object(row) => {
        if json_get_str(row, "command_type") != Some("spawn") {
          continue
        }
        let issued = match json_get_obj(row, "payload_json") { Some(o) => o; None => continue }
        let launch_id = match json_get_str(issued, "launchId") { Some(s) => s; None => continue }
        let run_id = match json_get_str(issued, "runId") { Some(s) if s.length() > 0 => s; _ => continue }
        let channel_id = match json_get_str(issued, "channelId") { Some(s) if s.length() > 0 => s; _ => continue }
        let cmd_id = match json_get_str(row, "command_id") { Some(s) => s; None => "" }
        let payload : Map[String, Json] = Map([
          ("type", Json::string("machine_spawn_result")),
          ("requestId", Json::string(cmd_id)),
          ("runId", Json::string(run_id)),
          ("channelId", Json::string(channel_id)),
          ("launchId", Json::string(launch_id)),
          ("ok", Json::boolean(false)),
          ("unanswered", Json::boolean(true)),
          ("error", Json::string(spawn_detail)),
        ])
        match json_get_str(issued, "executionKey") {
          Some(ek) => payload["executionKey"] = Json::string(ek)
          None => ()
        }
        match json_get_str(issued, "instanceId") {
          Some(iid) => payload["instanceId"] = Json::string(iid)
          None => ()
        }
        reports.push(Json::object(Map([
          ("runId", Json::string(run_id)),
          ("eventType", Json::string("machine_spawn_result")),
          ("ownerUserId", Json::string(owner_user_id)),
          ("ownerEmail", Json::string(owner_email)),
          ("machineId", Json::string(machine_id)),
          ("hostId", Json::string(host_id)),
          ("channelId", Json::string(channel_id)),
          ("connectionEpoch", Json::number(connection_epoch)),
          ("requestId", Json::string(cmd_id)),
          ("payload", Json::object(payload)),
        ])))
        if !seen_ch.contains(channel_id) {
          seen_ch[channel_id] = true
          ch_ids.push(channel_id)
        }
      }
      _ => ()
    }
  }
  {
    reports_json: Json::array(reports).stringify(),
    channel_ids: FixedArray::from_array(ch_ids),
  }
}

///|
pub(all) struct SnapshotRoutesPlan {
  reported_run_ids : FixedArray[String]
  reconcile_from_ms : Double
}

///|
#export_name("planMachineSnapshotRoutes")
pub fn plan_machine_snapshot_routes(
  runs_json : String,
  received_ms : Double,
  has_captured_ms : Bool,
  captured_ms : Double,
  window_ms : Double,
) -> SnapshotRoutesPlan {
  let runs = match parse_json_arr(runs_json) { Some(a) => a; None => [] }
  let ids : Array[String] = []
  for i = 0; i < runs.length(); i = i + 1 {
    match runs[i] {
      Object(item) =>
        match json_get_nonempty_trimmed(item, "runId") {
          Some(rid) => ids.push(rid)
          None => ()
        }
      _ => ()
    }
  }
  let base_ms = if has_captured_ms && is_finite(captured_ms) && captured_ms < received_ms {
    captured_ms
  } else {
    received_ms
  }
  {
    reported_run_ids: FixedArray::from_array(ids),
    reconcile_from_ms: base_ms - window_ms,
  }
}

///|
#export_name("validateMachineStatusBatchIds")
pub fn validate_machine_status_batch_ids(
  control_ids : FixedArray[String],
  max_batch : Int,
) -> ControlGateResult {
  if control_ids.length() < 1 || control_ids.length() > max_batch {
    return gate_err("invalid_machine_command", 400, "Machine status batch must contain one to \{max_batch} commands")
  }
  let seen : Map[String, Bool] = Map([])
  for i = 0; i < control_ids.length(); i = i + 1 {
    let id = control_ids[i]
    if seen.contains(id) {
      return gate_err("invalid_machine_command", 400, "Machine status batch contains duplicate commands")
    }
    seen[id] = true
  }
  gate_ok()
}

///|
#export_name("validateMachineIssueBatchUniqueness")
pub fn validate_machine_issue_batch_uniqueness(
  control_ids : FixedArray[String],
  run_ids : FixedArray[String],
  max_batch : Int,
) -> ControlGateResult {
  if control_ids.length() < 1 || control_ids.length() > max_batch {
    return gate_err("invalid_machine_command", 400, "Machine command batch must contain one to \{max_batch} commands")
  }
  let seen_c : Map[String, Bool] = Map([])
  let seen_r : Map[String, Bool] = Map([])
  for i = 0; i < control_ids.length(); i = i + 1 {
    if seen_c.contains(control_ids[i]) || seen_r.contains(run_ids[i]) {
      return gate_err("invalid_machine_command", 400, "Machine command batch contains duplicate identities")
    }
    seen_c[control_ids[i]] = true
    seen_r[run_ids[i]] = true
  }
  gate_ok()
}


