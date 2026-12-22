///|
pub(all) struct RuntimeCursorResult {
  ok : Bool
  has_cursor : Bool
  ordinal : Double
  instance_id : String
}

///|
pub(all) struct RuntimeSimpleValidation {
  ok : Bool
  error_code : String?
  error_status : Int
  error_message : String?
}

///|
pub(all) struct IdleSleepDecision {
  action : String
  sleeps : Bool
}

///|
pub(all) struct PresentationReconcilePlan {
  action : String
}

///|
pub(all) struct InstanceTransitionPlan {
  ok : Bool
  action : String
  live_run : Bool
  expire_trace : Bool
  error_code : String?
  error_status : Int
  error_message : String?
}

///|
pub(all) struct ConnectInstancePlan {
  ok : Bool
  advance_run : Bool
  advance_launch : Bool
  error_code : String?
  error_status : Int
  error_message : String?
}

///|
pub(all) struct AgentLaunchUpdatePlan {
  action : String
  fail_run : Bool
  error_code : String?
  error_status : Int
  error_message : String?
  reason : String?
}

///|
pub(all) struct MutateRouteTargets {
  publish_run : Bool
  publish_instance : Bool
}

///|
pub(all) struct RebornTargetDecision {
  ok : Bool
  error_code : String?
  error_status : Int
  error_message : String?
}

///|
#export_name("isPresentationQuotaOutageCode")
pub fn is_presentation_quota_outage_code(code : String) -> Bool {
  let u = ascii_to_upper(code)
  u == "53300" || u == "57P03" || u == "DATABASE_CIRCUIT_OPEN"
}

///|
#export_name("parseRuntimeInstanceCursor")
pub fn parse_runtime_instance_cursor(
  raw : String?,
  is_string : Bool,
) -> RuntimeCursorResult {
  match raw {
    None => { ok: true, has_cursor: false, ordinal: 0.0, instance_id: "" }
    Some(s) => {
      if !is_string || s.length() == 0 {
        return { ok: false, has_cursor: false, ordinal: 0.0, instance_id: "" }
      }
      let arr = match parse_json_arr(s) {
        Some(a) => a
        None =>
          return { ok: false, has_cursor: false, ordinal: 0.0, instance_id: "" }
      }
      if arr.length() != 2 {
        return { ok: false, has_cursor: false, ordinal: 0.0, instance_id: "" }
      }
      let ord = match arr[0] {
        Number(n, ..) => n
        _ =>
          return { ok: false, has_cursor: false, ordinal: 0.0, instance_id: "" }
      }
      let iid = match arr[1] {
        String(v) => v
        _ =>
          return { ok: false, has_cursor: false, ordinal: 0.0, instance_id: "" }
      }
      if !is_safe_int(ord) || ord < 1.0 || iid.length() == 0 {
        return { ok: false, has_cursor: false, ordinal: 0.0, instance_id: "" }
      }
      { ok: true, has_cursor: true, ordinal: ord, instance_id: iid }
    }
  }
}

///|
#export_name("classifyStopReceiptPhase")
pub fn classify_stop_receipt_phase(
  status : String,
  run_metadata_json : String,
) -> String {
  let meta = parse_json_obj(run_metadata_json).unwrap_or(Map([]))
  match j_obj(meta, "daemonStopEvidence") {
    Some(ev) =>
      if j_num(ev, "schemaVersion") == Some(1.0) &&
        j_str_or(ev, "kind", "") == "stop_succeeded" {
        return "confirmed"
      }
    None => ()
  }
  if status == "stopping" || status == "starting" || status == "running" {
    "accepted"
  } else if status == "failed" {
    "failed"
  } else {
    "unconfirmed"
  }
}

///|
#export_name("isTypedRegistrationRejectionCode")
pub fn is_typed_registration_rejection_code(code : String) -> Bool {
  let len = code.length()
  if len < 3 || len > 80 {
    return false
  }
  let c0 = code.code_unit_at(0).to_int()
  if c0 < 0x61 || c0 > 0x7A {
    return false
  }
  for i = 1; i < len; i = i + 1 {
    let c = code.code_unit_at(i).to_int()
    if !((c >= 0x61 && c <= 0x7A) || is_ascii_digit(c) || c == 0x5F) {
      return false
    }
  }
  true
}

///|
#export_name("isDiagnosticOpaqueCode")
pub fn is_diagnostic_opaque_code(code : String) -> Bool {
  let len = code.length()
  if len < 1 || len > 80 {
    return false
  }
  let c0 = code.code_unit_at(0).to_int()
  if c0 < 0x61 || c0 > 0x7A {
    return false
  }
  for i = 1; i < len; i = i + 1 {
    let c = code.code_unit_at(i).to_int()
    if !((c >= 0x61 && c <= 0x7A) ||
      is_ascii_digit(c) ||
      c == 0x5F ||
      c == 0x2E ||
      c == 0x2D) {
      return false
    }
  }
  true
}

///|
#export_name("isValidRebornState")
pub fn is_valid_reborn_state(state : String) -> Bool {
  state == "waiting" ||
  state == "prepared" ||
  state == "spawned" ||
  state == "failed"
}

///|
#export_name("isValidRuntimeMutateKind")
pub fn is_valid_runtime_mutate_kind(kind : String) -> Bool {
  kind == "natural_key_reserve" ||
  kind == "run_transition" ||
  kind == "instance_handoff_fence" ||
  kind == "instance_transition" ||
  kind == "instance_connect"
}

///|
#export_name("resolveMutateRouteTargets")
pub fn resolve_mutate_route_targets(kind : String) -> MutateRouteTargets {
  if kind == "natural_key_reserve" {
    return { publish_run: false, publish_instance: false }
  }
  let pub_run = kind == "run_transition"
  let pub_inst = kind == "instance_handoff_fence" ||
    kind == "instance_transition" ||
    kind == "instance_connect"
  { publish_run: pub_run, publish_instance: pub_inst }
}

///|
#export_name("evaluateIdleSleepTransition")
pub fn evaluate_idle_sleep_transition(
  resting : Bool,
  run_status : String,
  resumable : Bool,
  has_stop_request : Bool,
  has_previous_idle_sleep : Bool,
) -> IdleSleepDecision {
  let sleeps = resting &&
    run_status == "running" &&
    resumable &&
    !has_stop_request
  if sleeps && has_previous_idle_sleep {
    return { action: "keep_existing", sleeps: true }
  }
  if !sleeps && !has_previous_idle_sleep {
    return { action: "noop_null", sleeps: false }
  }
  { action: "update", sleeps }
}

///|
#export_name("validateRecordRoutingRejectionsInput")
pub fn validate_record_routing_rejections_input(
  command_prefix : String,
  is_array : Bool,
  count : Int,
) -> RuntimeSimpleValidation {
  if command_prefix != "routing-preflight" &&
    command_prefix != "resting-wake-rejections" {
    return {
      ok: false,
      error_code: Some("invalid_runtime_request"),
      error_status: 400,
      error_message: Some("Invalid rejection command prefix"),
    }
  }
  if !is_array || count == 0 || count > 50 {
    return {
      ok: false,
      error_code: Some("invalid_runtime_request"),
      error_status: 400,
      error_message: Some("Invalid rejection count"),
    }
  }
  { ok: true, error_code: None, error_status: 200, error_message: None }
}

///|
#export_name("validateRoutingRejectionItem")
pub fn validate_routing_rejection_item(
  code : String,
  known_codes : FixedArray[String],
  source_mention : String,
) -> RuntimeSimpleValidation {
  if !fixed_str_contains(known_codes, code) &&
    !is_typed_registration_rejection_code(code) {
    return {
      ok: false,
      error_code: Some("invalid_runtime_request"),
      error_status: 400,
      error_message: Some("Invalid rejection code"),
    }
  }
  if !starts_with_at_sign(source_mention) {
    return {
      ok: false,
      error_code: Some("invalid_runtime_request"),
      error_status: 400,
      error_message: Some("Invalid source mention"),
    }
  }
  { ok: true, error_code: None, error_status: 200, error_message: None }
}

///|
#export_name("validatePresentationWriteInput")
pub fn validate_presentation_write_input(
  at_valid : Bool,
  has_status : Bool,
  is_live_status : Bool,
  has_expected_version : Bool,
  has_run_id : Bool,
  has_presence_seq : Bool,
) -> RuntimeSimpleValidation {
  if !at_valid {
    return {
      ok: false,
      error_code: Some("invalid_runtime_request"),
      error_status: 400,
      error_message: Some("at is invalid"),
    }
  }
  if has_status && !is_live_status {
    return {
      ok: false,
      error_code: Some("invalid_runtime_request"),
      error_status: 400,
      error_message: Some("status is invalid"),
    }
  }
  let any_ord = has_expected_version || has_run_id || has_presence_seq
  let all_ord = has_expected_version && has_run_id && has_presence_seq
  if any_ord && !all_ord {
    return {
      ok: false,
      error_code: Some("invalid_runtime_request"),
      error_status: 400,
      error_message: Some(
        "An ordered presentation needs expectedVersion, runId and presenceSequence together",
      ),
    }
  }
  { ok: true, error_code: None, error_status: 200, error_message: None }
}

///|
#export_name("decidePresentationReconcile")
pub fn decide_presentation_reconcile(
  exact_xmin : Bool,
  superseded_or_applied : Bool,
  rolled_back : Bool,
) -> PresentationReconcilePlan {
  if exact_xmin {
    { action: "keep" }
  } else if superseded_or_applied {
    { action: "noop" }
  } else if rolled_back {
    { action: "retry" }
  } else {
    { action: "throw" }
  }
}

///|
#export_name("planHandoffFence")
pub fn plan_handoff_fence(
  has_deletion : Bool,
  has_existing_handoff : Bool,
  same_source_and_successor : Bool,
) -> RuntimeSimpleValidation {
  if has_deletion {
    return {
      ok: false,
      error_code: Some("conflict"),
      error_status: 409,
      error_message: Some("Agent Instance already has a delete fence"),
    }
  }
  if has_existing_handoff {
    if same_source_and_successor {
      return {
        ok: true,
        error_code: Some("idempotent"),
        error_status: 200,
        error_message: None,
      }
    }
    return {
      ok: false,
      error_code: Some("conflict"),
      error_status: 409,
      error_message: Some("Agent Instance was already handed off"),
    }
  }
  { ok: true, error_code: None, error_status: 200, error_message: None }
}

///|
#export_name("planInstanceTransition")
pub fn plan_instance_transition(
  version_matches : Bool,
  expected_run_matches : Bool,
  has_expected_run_id : Bool,
  expected_run_is_string : Bool,
  has_delete_phase : Bool,
  delete_phase : String,
  has_delete_control_id : Bool,
  delete_control_id_is_string : Bool,
  has_terminal : Bool,
  terminal : Bool,
  target_status : String,
  current_status : String,
  target_is_live : Bool,
  current_is_live : Bool,
  run_is_active : Bool,
  has_deletion : Bool,
  deletion_matches_commit : Bool,
) -> InstanceTransitionPlan {
  fn err(code : String, status : Int, msg : String) -> InstanceTransitionPlan {
    {
      ok: false,
      action: "",
      live_run: false,
      expire_trace: false,
      error_code: Some(code),
      error_status: status,
      error_message: Some(msg),
    }
  }

  if !version_matches {
    return err("conflict", 409, "Instance version changed")
  }
  if !expected_run_matches {
    return err("conflict", 409, "Instance no longer belongs to the expected Run")
  }
  let terminal_run_fence = terminal &&
    target_status == "offline" &&
    !has_delete_phase
  let has_delete_field = has_delete_phase ||
    (has_expected_run_id && !terminal_run_fence) ||
    has_delete_control_id
  let valid_phase = delete_phase == "prepare" || delete_phase == "commit"
  if has_delete_field &&
    (!valid_phase ||
    !expected_run_is_string ||
    !delete_control_id_is_string ||
    (delete_phase == "prepare" && has_terminal) ||
    (delete_phase == "commit" && !terminal)) {
    return err(
      "invalid_runtime_request",
      400,
      "Instance delete transition requires an exact phase, Run, control intent, and terminal contract",
    )
  }
  if has_deletion && !has_delete_phase {
    return err("conflict", 409, "A deleted or deleting Instance cannot transition")
  }
  if has_delete_phase && delete_phase == "prepare" {
    let same_lifecycle = target_status == current_status ||
      (target_is_live && current_is_live)
    if !same_lifecycle || has_deletion {
      return err("conflict", 409, "Instance changed before delete fencing")
    }
    return {
      ok: true,
      action: "prepare",
      live_run: run_is_active,
      expire_trace: false,
      error_code: None,
      error_status: 200,
      error_message: None,
    }
  }
  if has_delete_phase && delete_phase == "commit" && !deletion_matches_commit {
    return err("conflict", 409, "Instance delete commit does not match its fence")
  }
  if terminal && target_status != "offline" {
    return err("invalid_runtime_request", 400, "Terminal Instance status must be offline")
  }
  if !terminal && target_status != "offline" && !run_is_active {
    return err("conflict", 409, "A terminal Run cannot resume an Instance")
  }
  if !terminal && current_status == target_status {
    return err("conflict", 409, "Instance transition does not change status")
  }
  let is_commit = has_delete_phase && delete_phase == "commit"
  {
    ok: true,
    action: if is_commit { "commit" } else { "transition" },
    live_run: run_is_active,
    expire_trace: is_commit || terminal,
    error_code: None,
    error_status: 200,
    error_message: None,
  }
}

///|
#export_name("planConnectInstance")
pub fn plan_connect_instance(
  same_channel : Bool,
  run_status : String,
  valid_instance_status : Bool,
  has_launch_id : Bool,
  launch_state : String,
) -> ConnectInstancePlan {
  if !same_channel {
    return {
      ok: false,
      advance_run: false,
      advance_launch: false,
      error_code: Some("conflict"),
      error_status: 409,
      error_message: Some("Instance Channel changed before connection claim"),
    }
  }
  let live_run = run_status == "starting" || run_status == "running"
  if !live_run {
    return {
      ok: false,
      advance_run: false,
      advance_launch: false,
      error_code: Some("agent_run_not_live"),
      error_status: 409,
      error_message: Some("A terminal Run cannot connect an Instance"),
    }
  }
  if !valid_instance_status {
    return {
      ok: false,
      advance_run: false,
      advance_launch: false,
      error_code: Some("agent_instance_not_live"),
      error_status: 409,
      error_message: Some("Instance state cannot connect"),
    }
  }
  {
    ok: true,
    advance_run: run_status == "starting",
    advance_launch: has_launch_id && launch_state != "connected",
    error_code: None,
    error_status: 200,
    error_message: None,
  }
}

///|
#export_name("validateDiagnosticsInput")
pub fn validate_diagnostics_input(
  has_channel_id : Bool,
  has_run_id : Bool,
  limit : Double,
  has_source_message_ids : Bool,
  source_message_ids_is_array : Bool,
  source_message_ids_len : Int,
) -> RuntimeSimpleValidation {
  if has_channel_id == has_run_id {
    return {
      ok: false,
      error_code: Some("invalid_runtime_request"),
      error_status: 400,
      error_message: Some("Select exactly one Channel or Run"),
    }
  }
  if !is_safe_int(limit) || limit < 1.0 || limit > 100.0 {
    return {
      ok: false,
      error_code: Some("invalid_runtime_request"),
      error_status: 400,
      error_message: Some("Diagnostic message limit must be between 1 and 100"),
    }
  }
  if has_source_message_ids &&
    (!source_message_ids_is_array || source_message_ids_len > 100) {
    return {
      ok: false,
      error_code: Some("invalid_runtime_request"),
      error_status: 400,
      error_message: Some("Diagnostic source message count is invalid"),
    }
  }
  { ok: true, error_code: None, error_status: 200, error_message: None }
}

///|
#export_name("sanitizeDiagnosticsPageJson")
pub fn sanitize_diagnostics_page_json(
  page_json : String,
  run_id : String?,
) -> String {
  let page = parse_json_obj(page_json).unwrap_or(Map([]))
  let launches_out : Array[Json] = []
  for item in j_arr(page, "launches").unwrap_or([]) {
    match item {
      Object(m) => {
        match run_id {
          Some(rid) => if j_str_or(m, "runId", "") != rid { continue }
          None => ()
        }
        let safe : Map[String, Json] = Map([])
        for k, v in m {
          if k == "sourceMention" ||
            k == "errorMessage" ||
            k == "targetHarness" {
            continue
          }
          if k == "errorCode" || k == "errorStage" {
            match v {
              String(s) => if is_diagnostic_opaque_code(s) { safe[k] = v }
              _ => ()
            }
          } else {
            safe[k] = v
          }
        }
        launches_out.push(Json::object(safe))
      }
      _ => ()
    }
  }
  let rejections_out : Array[Json] = []
  if run_id is None {
    for item in j_arr(page, "rejections").unwrap_or([]) {
      match item {
        Object(m) => {
          let safe : Map[String, Json] = Map([])
          for k, v in m {
            if k != "sourceMention" {
              safe[k] = v
            }
          }
          rejections_out.push(Json::object(safe))
        }
        _ => ()
      }
    }
  }
  let continuations_out : Array[Json] = []
  for item in j_arr(page, "continuations").unwrap_or([]) {
    match item {
      Object(m) => {
        let safe : Map[String, Json] = Map([])
        for k, v in m {
          if k != "sourceMention" && k != "targetHarness" {
            safe[k] = v
          }
        }
        continuations_out.push(Json::object(safe))
      }
      _ => ()
    }
  }
  let targets_out : Array[Json] = []
  for item in j_arr(page, "targets").unwrap_or([]) {
    match item {
      Object(m) => {
        let safe : Map[String, Json] = Map([])
        for k, v in m {
          if k != "sourceBodyHash" && k != "sourceMention" {
            safe[k] = v
          }
        }
        targets_out.push(Json::object(safe))
      }
      _ => ()
    }
  }
  let executions_out : Array[Json] = []
  for item in j_arr(page, "executions").unwrap_or([]) {
    match item {
      Object(m) => {
        let safe : Map[String, Json] = Map([])
        for k, v in m {
          if k != "sourceBodyHash" {
            safe[k] = v
          }
        }
        executions_out.push(Json::object(safe))
      }
      _ => ()
    }
  }
  let res : Map[String, Json] = Map([])
  res["launches"] = Json::array(launches_out)
  res["rejections"] = Json::array(rejections_out)
  res["continuations"] = Json::array(continuations_out)
  res["targets"] = Json::array(targets_out)
  res["executions"] = Json::array(executions_out)
  json_stringify_obj(res)
}

///|
#export_name("planAgentLaunchUpdate")
pub fn plan_agent_launch_update(
  current_state : String,
  target_state : String,
  has_admitted_at : Bool,
  has_spawned_at : Bool,
  retryable : Bool,
  has_run_id : Bool,
) -> AgentLaunchUpdatePlan {
  let late_evidence = (target_state == "admitted" &&
    (current_state == "spawned" || current_state == "connected")) ||
    (target_state == "spawned" && current_state == "connected")
  if late_evidence {
    let already = if target_state == "admitted" {
      has_admitted_at
    } else {
      has_spawned_at
    }
    return {
      action: if already { "noop" } else { "late_evidence" },
      fail_run: false,
      error_code: None,
      error_status: 200,
      error_message: None,
      reason: None,
    }
  }
  let allowed = match current_state {
    "prepared" =>
      target_state == "queued" ||
      target_state == "admitted" ||
      target_state == "spawned" ||
      target_state == "connected" ||
      target_state == "failed" ||
      target_state == "cancelled"
    "queued" =>
      target_state == "admitted" ||
      target_state == "spawned" ||
      target_state == "connected" ||
      target_state == "failed" ||
      target_state == "cancelled"
    "admitted" =>
      target_state == "spawned" ||
      target_state == "connected" ||
      target_state == "failed" ||
      target_state == "cancelled"
    "spawned" =>
      target_state == "connected" ||
      target_state == "failed" ||
      target_state == "cancelled"
    "failed" => target_state == "prepared" || target_state == "cancelled"
    _ => false
  }
  if !allowed {
    if current_state == target_state {
      return {
        action: "noop",
        fail_run: false,
        error_code: None,
        error_status: 200,
        error_message: None,
        reason: None,
      }
    }
    return {
      action: "conflict",
      fail_run: false,
      error_code: Some("launch_transition_conflict"),
      error_status: 409,
      error_message: Some(
        "Invalid Agent Launch transition " +
        current_state +
        " -> " +
        target_state,
      ),
      reason: Some(current_state + "_to_" + target_state),
    }
  }
  {
    action: "update",
    fail_run: target_state == "failed" && !retryable && has_run_id,
    error_code: None,
    error_status: 200,
    error_message: None,
    reason: None,
  }
}

///|
#export_name("isAgentLaunchRetryEligible")
pub fn is_agent_launch_retry_eligible(
  state : String,
  retryable : Bool,
  run_status : String,
  error_stage : String,
) -> Bool {
  if state != "failed" || !retryable || run_status != "starting" {
    return false
  }
  error_stage == "launch_prepare" ||
  error_stage == "directory_publish" ||
  error_stage == "command_issue" ||
  error_stage == "reverse_wake" ||
  error_stage == "daemon_claim" ||
  error_stage == "daemon_admit" ||
  error_stage == "daemon_spawn"
}

///|
#export_name("evaluateRebornTargetSelection")
pub fn evaluate_reborn_target_selection(
  authorized : Bool,
  target_count : Int,
  has_deletion : Bool,
) -> RebornTargetDecision {
  if !authorized {
    return {
      ok: false,
      error_code: Some("channel_not_found"),
      error_status: 404,
      error_message: Some("Channel not found"),
    }
  }
  if target_count > 1 {
    return {
      ok: false,
      error_code: Some("ambiguous_agent_name"),
      error_status: 409,
      error_message: Some(
        "Select an Agent by owner and machine to identify this Instance",
      ),
    }
  }
  if target_count == 0 {
    return {
      ok: false,
      error_code: Some("instance_not_found"),
      error_status: 404,
      error_message: Some("Agent Instance not found in channel"),
    }
  }
  if has_deletion {
    return {
      ok: false,
      error_code: Some("instance_not_found"),
      error_status: 404,
      error_message: Some("Agent Instance was deleted or is being deleted"),
    }
  }
  { ok: true, error_code: None, error_status: 200, error_message: None }
}

///|
#export_name("projectBirthplaceFromRowJson")
pub fn project_birthplace_from_row_json(row_json : String) -> String? {
  let row = match parse_json_obj(row_json) {
    Some(m) => m
    None => return None
  }
  let iid = match j_str(row, "instance_id") {
    Some(s) => s
    None => return None
  }
  let src = match j_str(row, "source_message_id") {
    Some(s) => trim_js(s)
    None => return None
  }
  if src.length() == 0 {
    return None
  }
  let out : Map[String, Json] = Map([])
  out["instanceId"] = Json::string(iid)
  out["sourceMessageId"] = Json::string(src)
  match row.get("selection_index") {
    Some(Number(n, ..)) =>
      if is_safe_int(n) && n >= 0.0 {
        out["selectionIndex"] = Json::number(n)
      }
    Some(String(s)) =>
      if is_nonneg_digits(s) {
        out["selectionIndex"] = Json::number(parse_uint_str(s))
      }
    _ => ()
  }
  match j_str(row, "agent_name") {
    Some(s) => {
      let t = trim_js(s)
      if t.length() > 0 {
        out["agentName"] = Json::string(t)
      }
    }
    None => ()
  }
  match row.get("channel_instance_id") {
    Some(Number(n, ..)) =>
      if is_safe_int(n) && n >= 1.0 {
        out["ordinal"] = Json::number(n)
      }
    Some(String(s)) =>
      if is_positive_digits(s) {
        out["ordinal"] = Json::number(parse_uint_str(s))
      }
    _ => ()
  }
  Some(json_stringify_obj(out))
}

///|
#export_name("resolveEffectiveBirthplaceInstanceId")
pub fn resolve_effective_birthplace_instance_id(
  channel_id : String,
  instance_id : String?,
  has_ordinal : Bool,
  ordinal : Double,
) -> String? {
  match instance_id {
    Some(s) => {
      let t = trim_js(s)
      if t.length() > 0 {
        return Some(t)
      }
    }
    None => ()
  }
  if has_ordinal && is_safe_int(ordinal) && ordinal >= 1.0 {
    return Some(channel_id + ":" + ordinal.trunc().to_int().to_string())
  }
  None
}

///|
#export_name("projectKillTargetsPageJson")
pub fn project_kill_targets_page_json(
  rows_json : String,
  limit : Int,
  include_handoff_fields : Bool,
) -> String {
  let rows = parse_json_arr(rows_json).unwrap_or([])
  let matched : Array[Map[String, Json]] = []
  for item in rows {
    match item {
      Object(m) =>
        match m.get("instance_id") {
          Some(String(s)) => if s.length() > 0 { matched.push(m) }
          _ => ()
        }
      _ => ()
    }
  }
  let cap = if matched.length() < limit { matched.length() } else { limit }
  let targets : Array[Json] = []
  for i = 0; i < cap; i = i + 1 {
    let row = matched[i]
    let meta = j_obj(row, "metadata_json").unwrap_or(Map([]))
    let stop_req = j_obj(meta, "stopRequest")
    let iid = j_str_or(row, "instance_id", "")
    let aname = j_str_or(row, "agent_name", "")
    let ord = j_num(row, "channel_instance_id").unwrap_or(0.0).trunc().to_int()
    let t : Map[String, Json] = Map([])
    t["instanceId"] = Json::string(iid)
    t["runId"] = Json::string(j_str_or(row, "run_id", ""))
    t["agentId"] = Json::string(iid)
    t["agentName"] = Json::string(aname)
    t["mentionTarget"] = Json::string(aname + ":" + ord.to_string())
    t["ownerUserId"] = Json::string(j_str_or(row, "owner_user_id", ""))
    t["machineOwnerUserId"] = Json::string(
      j_str_or(row, "machine_owner_user_id", ""),
    )
    t["machineId"] = Json::string(j_str_or(meta, "machineId", ""))
    let host = match j_str(meta, "hostname") {
      Some(h) => h
      None => j_str_or(meta, "hostId", "")
    }
    t["hostId"] = Json::string(host)
    match j_str(meta, "executionKey") {
      Some(ek) => t["executionKey"] = Json::string(ek)
      None => ()
    }
    if include_handoff_fields {
      match meta.get("resumeSessionKey") {
        Some(v) =>
          match v {
            Null => ()
            _ => t["resumeSessionKey"] = v
          }
        None => ()
      }
      match meta.get("repoPool") {
        Some(v) =>
          match v {
            Null => ()
            _ => t["repoPool"] = v
          }
        None => ()
      }
    }
    match j_str(meta, "routedAs") {
      Some(ra) => t["routedAs"] = Json::string(ra)
      None => ()
    }
    match stop_req {
      Some(sr) =>
        match j_str(sr, "sourceMessageId") {
          Some(smid) => t["stopRequestSourceMessageId"] = Json::string(smid)
          None => ()
        }
      None => ()
    }
    targets.push(Json::object(t))
  }
  let cursor : Json = if matched.length() > limit && cap > 0 {
    let last = matched[cap - 1]
    let pair : Array[Json] = [
      Json::number(j_num(last, "channel_instance_id").unwrap_or(0.0)),
      Json::string(j_str_or(last, "instance_id", "")),
    ]
    Json::string(json_stringify_arr(pair))
  } else {
    Json::null()
  }
  let res : Map[String, Json] = Map([])
  res["targets"] = Json::array(targets)
  res["cursor"] = cursor
  json_stringify_obj(res)
}

///|
#export_name("projectPostgresRunJson")
pub fn project_postgres_run_json(row_json : String) -> String {
  let row = parse_json_obj(row_json).unwrap_or(Map([]))
  let body = j_obj(row, "metadata_json").unwrap_or(Map([]))
  let out : Map[String, Json] = Map([])
  let rid = j_str_or(row, "run_id", "")
  out["id"] = Json::string(rid)
  out["runId"] = Json::string(rid)
  out["ownerUserId"] = Json::string(j_str_or(row, "owner_user_id", ""))
  out["channelId"] = Json::string(j_str_or(row, "channel_id", ""))
  match (j_str(row, "workspace_machine_id"), j_str(row, "workspace_canonical_cwd")) {
    (Some(m), Some(c)) =>
      if m.length() > 0 && c.length() > 0 {
        let ws : Map[String, Json] = Map([])
        ws["machineId"] = Json::string(m)
        ws["canonicalCwd"] = Json::string(c)
        out["workspace"] = Json::object(ws)
      }
    _ => ()
  }
  out["status"] = Json::string(j_str_or(row, "status", ""))
  out["version"] = Json::number(j_num(row, "version").unwrap_or(0.0))
  out["metadata"] = Json::object(body)
  match j_str(body, "terminalError") {
    Some(e) => {
      let t = trim_js(e)
      if t.length() > 0 {
        out["error"] = Json::string(t)
      }
    }
    None => ()
  }
  match j_str(row, "instance_id") {
    Some(s) => if s.length() > 0 { out["instanceId"] = Json::string(s) }
    None => ()
  }
  match j_str(row, "instance_status") {
    Some(s) => if s.length() > 0 { out["instanceStatus"] = Json::string(s) }
    None => ()
  }
  match j_num(row, "instance_version") {
    Some(n) => out["instanceVersion"] = Json::number(n)
    None => ()
  }
  match j_num(row, "instance_channel_instance_id") {
    Some(n) => if n > 0.0 { out["channelInstanceId"] = Json::number(n) }
    None => ()
  }
  match j_str(row, "created_at") {
    Some(s) => if s.length() > 0 { out["createdAt"] = Json::string(s) }
    None => ()
  }
  match j_str(row, "updated_at") {
    Some(s) => if s.length() > 0 { out["updatedAt"] = Json::string(s) }
    None => ()
  }
  match j_str(row, "finished_at") {
    Some(s) => if s.length() > 0 { out["finishedAt"] = Json::string(s) }
    None => ()
  }
  json_stringify_obj(out)
}

///|
#export_name("projectSerializedInstanceJson")
pub fn project_serialized_instance_json(row_json : String) -> String {
  let row = parse_json_obj(row_json).unwrap_or(Map([]))
  let out : Map[String, Json] = Map([])
  let iid = j_str_or(row, "instance_id", "")
  out["id"] = Json::string(iid)
  out["instanceId"] = Json::string(iid)
  out["runId"] = Json::string(j_str_or(row, "run_id", ""))
  out["channelId"] = Json::string(j_str_or(row, "channel_id", ""))
  out["channelInstanceId"] = Json::number(
    j_num(row, "channel_instance_id").unwrap_or(0.0),
  )
  match (j_str(row, "workspace_machine_id"), j_str(row, "workspace_canonical_cwd")) {
    (Some(m), Some(c)) =>
      if m.length() > 0 && c.length() > 0 {
        let ws : Map[String, Json] = Map([])
        ws["machineId"] = Json::string(m)
        ws["canonicalCwd"] = Json::string(c)
        out["workspace"] = Json::object(ws)
      }
    _ => ()
  }
  out["status"] = Json::string(j_str_or(row, "status", ""))
  out["version"] = Json::number(j_num(row, "version").unwrap_or(0.0))
  match j_str(row, "run_status") {
    Some(s) => if s.length() > 0 { out["runStatus"] = Json::string(s) }
    None => ()
  }
  if j_bool(row, "has_run_metadata") {
    out["runMetadata"] = Json::object(
      j_obj(row, "run_metadata_json").unwrap_or(Map([])),
    )
  }
  match j_str(row, "agent_name") {
    Some(s) => if s.length() > 0 { out["agentName"] = Json::string(s) }
    None => ()
  }
  match j_str(row, "agent_harness") {
    Some(s) => if s.length() > 0 { out["agentHarness"] = Json::string(s) }
    None => ()
  }
  match j_str(row, "created_at") {
    Some(s) => if s.length() > 0 { out["createdAt"] = Json::string(s) }
    None => ()
  }
  match j_str(row, "updated_at") {
    Some(s) => if s.length() > 0 { out["updatedAt"] = Json::string(s) }
    None => ()
  }
  json_stringify_obj(out)
}

///|
#export_name("projectAgentStopJson")
pub fn project_agent_stop_json(
  row_json : String,
  target_harness : String?,
) -> String? {
  let row = match parse_json_obj(row_json) {
    Some(m) => m
    None => return None
  }
  let meta = j_obj(row, "metadata_json").unwrap_or(Map([]))
  let req = match j_obj(meta, "stopRequest") {
    Some(r) => r
    None => return None
  }
  let src_msg = match j_str(req, "sourceMessageId") {
    Some(s) => if s.length() > 0 { s } else { return None }
    None => return None
  }
  let req_at = match j_str(row, "requested_at") {
    Some(s) => if s.length() > 0 { s } else { return None }
    None => return None
  }
  let rid = j_str_or(row, "run_id", "")
  let phase = classify_stop_receipt_phase(
    j_str_or(row, "status", ""),
    json_stringify_obj(meta),
  )
  let out : Map[String, Json] = Map([])
  out["stopId"] = Json::string(slice_str(src_msg + ":" + rid, 0, 300))
  out["channelId"] = Json::string(j_str_or(row, "channel_id", ""))
  out["sourceMessageId"] = Json::string(src_msg)
  out["runId"] = Json::string(rid)
  let tname = j_str_or(row, "target_name", "")
  out["targetName"] = Json::string(
    slice_str(if tname.length() > 0 { tname } else { "Agent" }, 0, 80),
  )
  match target_harness {
    Some(h) => if h.length() > 0 { out["targetHarness"] = Json::string(h) }
    None => ()
  }
  let ord_str = j_str_or(row, "channel_instance_id_str", "")
  if is_positive_digits(ord_str) {
    out["instanceOrdinal"] = Json::string(ord_str)
  }
  match j_str(row, "machine_name") {
    Some(mn) => {
      let t = trim_js(mn)
      if t.length() > 0 {
        out["machineName"] = Json::string(slice_str(t, 0, 120))
      }
    }
    None => ()
  }
  out["phase"] = Json::string(phase)
  out["requestedAt"] = Json::string(req_at)
  if phase == "confirmed" {
    match j_str(row, "confirmed_at") {
      Some(ca) => if ca.length() > 0 { out["confirmedAt"] = Json::string(ca) }
      None => ()
    }
  }
  Some(json_stringify_obj(out))
}

///|
#export_name("validateTargetModelName")
pub fn validate_target_model_name(model : String?) -> String? {
  match model {
    None => None
    Some(s) =>
      if trim_js(s).length() > 0 && s.length() <= 160 && !has_ctrl_char(s) {
        Some(s)
      } else {
        None
      }
  }
}

///|
#export_name("checkPredecessorTerminalAndHandoff")
pub fn check_predecessor_terminal_and_handoff(
  prev_meta_json : String,
  source_kind : String,
  source_run_id : String,
  source_instance_id : String,
  source_message_id : String,
  target_instance_id : String,
) -> String {
  let prev = parse_json_obj(prev_meta_json).unwrap_or(Map([]))
  let out : Map[String, Json] = Map([])
  match j_obj(prev, "daemonTerminalEvidence") {
    Some(t) => {
      let kind = j_str_or(t, "kind", "")
      if j_num(t, "schemaVersion") == Some(1.0) &&
        j_str_or(t, "runId", "") == source_run_id &&
        (kind == "run_exited" || kind == "stop_succeeded") {
        match j_str(t, "completedAt") {
          Some(at) => out["terminalAt"] = Json::string(at)
          None => ()
        }
      }
    }
    None => ()
  }
  if source_kind == "handoff" {
    match j_obj(prev, "instanceHandoff") {
      Some(h) =>
        if j_num(h, "schemaVersion") == Some(1.0) &&
          j_str_or(h, "runId", "") == source_run_id &&
          j_str_or(h, "instanceId", "") == source_instance_id &&
          j_str_or(h, "sourceMessageId", "") == source_message_id &&
          j_str_or(h, "successorInstanceId", "") == target_instance_id {
          match j_str(h, "transferredAt") {
            Some(at) => out["handoffAt"] = Json::string(at)
            None => ()
          }
        }
      None => ()
    }
  }
  json_stringify_obj(out)
}
