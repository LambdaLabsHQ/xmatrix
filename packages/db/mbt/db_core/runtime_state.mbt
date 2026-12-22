///|
fn is_invocation_phase(phase : String) -> Bool {
  match phase {
    "relay_register_retrying"
    | "channel_join_retrying"
    | "relay_auth_refresh_retrying"
    | "wrapper_startup_failed"
    | "turn_completed"
    | "turn_failed"
    | "turn_unknown"
    | "run_delivery_failed"
    | "runtime_starting"
    | "running"
    | "wrapper_starting"
    | "cwd_preparing"
    | "cwd_ready"
    | "auth_resolving"
    | "workspace_registering"
    | "relay_registering"
    | "relay_registered"
    | "channel_joined"
    | "runtime_ready"
    | "turn_running"
    | "turn_retrying"
    | "turn_interrupted" => true
    _ => false
  }
}

///|
fn is_startup_phase(phase : String) -> Bool {
  match phase {
    "wrapper_starting"
    | "cwd_preparing"
    | "cwd_ready"
    | "auth_resolving"
    | "workspace_registering"
    | "relay_registering"
    | "relay_registered"
    | "channel_joined"
    | "runtime_starting"
    | "runtime_ready"
    | "turn_running" => true
    _ => false
  }
}

///|
fn normalize_invocation_phase(value : String) -> String? {
  let mapped = match value {
    "codex_app_ready" | "zcode_app_ready" | "grok_app_ready" | "acp_app_ready" =>
      "runtime_ready"
    "codex_app_starting"
    | "zcode_app_starting"
    | "grok_app_starting"
    | "acp_app_starting" => "runtime_starting"
    _ => value
  }
  if is_invocation_phase(mapped) {
    Some(mapped)
  } else {
    None
  }
}

///|
fn is_valid_wrapper_version(s : String) -> Bool {
  let len = s.length()
  if len == 0 || len > 80 {
    return false
  }
  let mut i = 0
  // Three dot-separated decimal segments
  for seg = 0; seg < 3; seg = seg + 1 {
    if seg > 0 {
      if i >= len || s.code_unit_at(i).to_int() != 0x2E {
        return false
      }
      i = i + 1
    }
    let start = i
    while i < len && is_ascii_digit(s.code_unit_at(i).to_int()) {
      i = i + 1
    }
    if i == start {
      return false
    }
  }
  // Optional pre-release: -[0-9A-Za-z.-]+
  if i < len && s.code_unit_at(i).to_int() == 0x2D {
    i = i + 1
    let start = i
    while i < len {
      let c = s.code_unit_at(i).to_int()
      if is_ascii_alnum(c) || c == 0x2E || c == 0x2D {
        i = i + 1
      } else {
        break
      }
    }
    if i == start {
      return false
    }
  }
  // Optional build metadata: +[0-9A-Za-z.-]+
  if i < len && s.code_unit_at(i).to_int() == 0x2B {
    i = i + 1
    let start = i
    while i < len {
      let c = s.code_unit_at(i).to_int()
      if is_ascii_alnum(c) || c == 0x2E || c == 0x2D {
        i = i + 1
      } else {
        break
      }
    }
    if i == start {
      return false
    }
  }
  i == len
}

///|
fn is_js_word_char(c : Int) -> Bool {
  is_ascii_alnum(c) || c == 0x5F
}

///|
fn extract_diagnostic_id(s : String) -> String? {
  // \bdiag_[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b
  let total_len = 41
  let len = s.length()
  if len < total_len {
    return None
  }
  let limit = len - total_len
  for start = 0; start <= limit; start = start + 1 {
    if start > 0 && is_js_word_char(s.code_unit_at(start - 1).to_int()) {
      continue
    }
    if start + total_len < len &&
      is_js_word_char(s.code_unit_at(start + total_len).to_int()) {
      continue
    }
    if s.code_unit_at(start).to_int() != 0x64 ||
      s.code_unit_at(start + 1).to_int() != 0x69 ||
      s.code_unit_at(start + 2).to_int() != 0x61 ||
      s.code_unit_at(start + 3).to_int() != 0x67 ||
      s.code_unit_at(start + 4).to_int() != 0x5F {
      continue
    }
    let mut ok = true
    for k = 5; k < total_len; k = k + 1 {
      let c = s.code_unit_at(start + k).to_int()
      if k == 13 || k == 18 || k == 23 || k == 28 {
        if c != 0x2D {
          ok = false
          break
        }
      } else if !is_ascii_hex_lower(c) {
        ok = false
        break
      }
    }
    if ok {
      return Some(slice_str(s, start, start + total_len))
    }
  }
  None
}

///|
fn phase_error_code(phase : String) -> String? {
  match phase {
    "wrapper_startup_failed" => Some("runtime.startup_failed")
    "channel_join_retrying" => Some("relay.channel_join_retrying")
    "relay_register_retrying" => Some("relay.registration_retrying")
    "relay_auth_refresh_retrying" => Some("relay.credential_refresh_retrying")
    "turn_unknown" => Some("runtime.turn_outcome_unknown")
    "turn_failed" => Some("runtime.turn_failed")
    "run_delivery_failed" => Some("reply.delivery_failed")
    _ => None
  }
}

///|
fn is_bounded_progress_millis(ms : Double, observed_at_ms : Double) -> Bool {
  is_safe_int_double(ms) && ms > 0.0 && ms <= observed_at_ms + 300000.0
}

///|
#export_name("projectInvocationProgressJson")
pub fn project_invocation_progress_json(
  sentinel_json : String,
  observed_at : String,
  observed_at_ms : Double,
  has_task_execution : Bool,
  has_operation_failure : Bool,
  operation_failure_code : String?,
  operation_failure_diagnostic_id : String?,
) -> String {
  let root = match json_unwrap_envelope(sentinel_json) {
    Some(v) => v
    None => return ""
  }
  let item = match json_as_plain_object(root) {
    Some(m) => m
    None => return ""
  }
  let phase : String? = match item.get("statusPhase") {
    Some(String(s)) => normalize_invocation_phase(s)
    _ => None
  }
  let startup_steps : Array[Json] = []
  let seen_phases : Array[String] = []
  match item.get("startupSteps") {
    Some(Array(arr)) => {
      let cap = if arr.length() < 16 { arr.length() } else { 16 }
      for i = 0; i < cap; i = i + 1 {
        match json_as_plain_object(arr[i]) {
          Some(step) => {
            let key = match step.get("phase") {
              Some(String(p)) => normalize_invocation_phase(p)
              _ => None
            }
            match key {
              Some(k) if is_startup_phase(k) => {
                let mut dup = false
                for j = 0; j < seen_phases.length(); j = j + 1 {
                  if seen_phases[j] == k {
                    dup = true
                    break
                  }
                }
                if !dup {
                  match step.get("atMillis") {
                    Some(Number(at, ..)) if is_bounded_progress_millis(
                      at, observed_at_ms,
                    ) => {
                      seen_phases.push(k)
                      let step_obj : Map[String, Json] = Map([])
                      step_obj["phase"] = Json::string(k)
                      step_obj["at"] = Json::string(format_iso_utc_millis(at))
                      startup_steps.push(Json::object(step_obj))
                    }
                    _ => ()
                  }
                }
              }
              _ => ()
            }
          }
          None => ()
        }
      }
    }
    _ => ()
  }
  let wrapper_version : String? = match item.get("wrapperVersion") {
    Some(String(s)) if is_valid_wrapper_version(s) => Some(s)
    _ => None
  }
  let wrapper_ready_at : String? = match item.get("wrapperReadyAtMillis") {
    Some(Number(ms, ..)) if is_bounded_progress_millis(ms, observed_at_ms) =>
      Some(format_iso_utc_millis(ms))
    _ => None
  }
  if phase is None &&
    wrapper_ready_at is None &&
    startup_steps.length() == 0 &&
    !has_task_execution &&
    !has_operation_failure {
    return ""
  }
  let connection_retry : Json? = match item.get("connectionRetry") {
    Some(r) =>
      match json_as_plain_object(r) {
        Some(retry) =>
          match retry.get("attempt") {
            Some(Number(att, ..)) if is_safe_int_double(att) &&
              att >= 1.0 &&
              att <= 1000000.0 => {
              let out_retry : Map[String, Json] = Map([])
              out_retry["attempt"] = Json::number(att)
              match retry.get("kind") {
                Some(String(k)) if k == "registration" ||
                  k == "channel_join" ||
                  k == "credential_refresh" =>
                  out_retry["kind"] = Json::string(k)
                _ => ()
              }
              match retry.get("nextAttemptAtMillis") {
                Some(Number(next_ms, ..)) if is_bounded_progress_millis(
                  next_ms, observed_at_ms,
                ) =>
                  out_retry["nextAttemptAt"] = Json::string(
                    format_iso_utc_millis(next_ms),
                  )
                _ => ()
              }
              Some(Json::object(out_retry))
            }
            _ => None
          }
        None => None
      }
    None => None
  }
  let diagnostic_id : String? = match operation_failure_diagnostic_id {
    Some(d) => Some(d)
    None =>
      match item.get("runStatusDetail") {
        Some(String(detail)) => extract_diagnostic_id(detail)
        _ => None
      }
  }
  let error_code : String? = match operation_failure_code {
    Some(c) => Some(c)
    None =>
      match phase {
        Some(p) => phase_error_code(p)
        None => None
      }
  }
  let out : Map[String, Json] = Map([])
  match phase {
    Some(p) => out["phase"] = Json::string(p)
    None => ()
  }
  out["observedAt"] = Json::string(observed_at)
  match wrapper_version {
    Some(v) => out["wrapperVersion"] = Json::string(v)
    None => ()
  }
  if startup_steps.length() > 0 {
    out["startupSteps"] = Json::array(startup_steps)
  }
  match connection_retry {
    Some(cr) => out["connectionRetry"] = cr
    None => ()
  }
  match diagnostic_id {
    Some(d) => out["diagnosticId"] = Json::string(d)
    None => ()
  }
  match wrapper_ready_at {
    Some(w) => out["wrapperReadyAt"] = Json::string(w)
    None => ()
  }
  match error_code {
    Some(e) => out["errorCode"] = Json::string(e)
    None => ()
  }
  Json::object(out).stringify()
}

///|
pub(all) struct DecodedInvocationCursor {
  valid : Bool
  has_launch : Bool
  launch_ts : String
  launch_id : String
  has_rejection : Bool
  rejection_ts : String
  rejection_id : String
  rejection_ord : Int
  has_continuation : Bool
  continuation_ts : String
  continuation_id : String
  has_execution : Bool
  execution_ts : String
  execution_id : String
  has_target : Bool
  target_ts : String
  target_id : String
}

///|
fn invalid_decoded_cursor() -> DecodedInvocationCursor {
  {
    valid: false,
    has_launch: false,
    launch_ts: "",
    launch_id: "",
    has_rejection: false,
    rejection_ts: "",
    rejection_id: "",
    rejection_ord: 0,
    has_continuation: false,
    continuation_ts: "",
    continuation_id: "",
    has_execution: false,
    execution_ts: "",
    execution_id: "",
    has_target: false,
    target_ts: "",
    target_id: "",
  }
}

///|
fn parse_cursor_pair(j : Json) -> (Bool, Bool, String, String) {
  match j {
    Null => (true, false, "", "")
    Array(arr) => {
      if arr.length() != 2 {
        return (false, false, "", "")
      }
      match (arr[0], arr[1]) {
        (String(ts), String(id)) if ts.length() <= 100 &&
          id.length() > 0 &&
          id.length() <= 300 => (true, true, ts, id)
        _ => (false, false, "", "")
      }
    }
    _ => (false, false, "", "")
  }
}

///|
fn parse_cursor_triple(j : Json) -> (Bool, Bool, String, String, Int) {
  match j {
    Null => (true, false, "", "", 0)
    Array(arr) => {
      if arr.length() != 3 {
        return (false, false, "", "", 0)
      }
      match (arr[0], arr[1], arr[2]) {
        (String(ts), String(id), Number(ord, ..)) if ts.length() <= 100 &&
          id.length() > 0 &&
          id.length() <= 300 &&
          is_safe_int_double(ord) &&
          ord >= 1.0 &&
          ord <= 50.0 => (true, true, ts, id, ord.to_int())
        _ => (false, false, "", "", 0)
      }
    }
    _ => (false, false, "", "", 0)
  }
}

///|
#export_name("decodeInvocationPageCursorStruct")
pub fn decode_invocation_page_cursor_struct(
  raw : String,
  scope : String,
) -> DecodedInvocationCursor {
  if raw.length() > 2000 {
    return invalid_decoded_cursor()
  }
  let parsed = @json.parse(raw) catch { _ => return invalid_decoded_cursor() }
  let obj = match parsed {
    Object(m) => m
    _ => return invalid_decoded_cursor()
  }
  match obj.get("version") {
    Some(Number(v, ..)) if v == 1.0 => ()
    _ => return invalid_decoded_cursor()
  }
  match obj.get("scope") {
    Some(String(s)) if s == scope => ()
    _ => return invalid_decoded_cursor()
  }
  let (launch_ok, has_launch, launch_ts, launch_id) = match obj.get("launch") {
    Some(v) => parse_cursor_pair(v)
    None => return invalid_decoded_cursor()
  }
  if !launch_ok {
    return invalid_decoded_cursor()
  }
  let (rej_ok, has_rejection, rejection_ts, rejection_id, rejection_ord) = match
    obj.get("rejection") {
    Some(v) => parse_cursor_triple(v)
    None => return invalid_decoded_cursor()
  }
  if !rej_ok {
    return invalid_decoded_cursor()
  }
  let (cont_ok, has_continuation, continuation_ts, continuation_id) = match
    obj.get("continuation") {
    None => (true, false, "", "")
    Some(v) => parse_cursor_pair(v)
  }
  if !cont_ok {
    return invalid_decoded_cursor()
  }
  let (exec_ok, has_execution, execution_ts, execution_id) = match
    obj.get("execution") {
    None => (true, false, "", "")
    Some(v) => parse_cursor_pair(v)
  }
  if !exec_ok {
    return invalid_decoded_cursor()
  }
  let (tgt_ok, has_target, target_ts, target_id) = match obj.get("target") {
    None => (true, false, "", "")
    Some(v) => parse_cursor_pair(v)
  }
  if !tgt_ok {
    return invalid_decoded_cursor()
  }
  if !has_launch &&
    !has_rejection &&
    !has_continuation &&
    !has_execution &&
    !has_target {
    return invalid_decoded_cursor()
  }
  {
    valid: true,
    has_launch,
    launch_ts,
    launch_id,
    has_rejection,
    rejection_ts,
    rejection_id,
    rejection_ord,
    has_continuation,
    continuation_ts,
    continuation_id,
    has_execution,
    execution_ts,
    execution_id,
    has_target,
    target_ts,
    target_id,
  }
}

///|
#export_name("encodeInvocationPageCursorFields")
pub fn encode_invocation_page_cursor_fields(
  scope : String,
  has_launch : Bool,
  launch_ts : String,
  launch_id : String,
  has_rejection : Bool,
  rejection_ts : String,
  rejection_id : String,
  rejection_ord : Int,
  has_continuation : Bool,
  continuation_ts : String,
  continuation_id : String,
  has_execution : Bool,
  execution_ts : String,
  execution_id : String,
  has_target : Bool,
  target_ts : String,
  target_id : String,
) -> String? {
  if !has_launch &&
    !has_rejection &&
    !has_continuation &&
    !has_execution &&
    !has_target {
    return None
  }
  let obj : Map[String, Json] = Map([])
  obj["version"] = json_number_int(1)
  obj["scope"] = Json::string(scope)
  obj["launch"] = if has_launch {
    Json::array([Json::string(launch_ts), Json::string(launch_id)])
  } else {
    Json::null()
  }
  obj["rejection"] = if has_rejection {
    Json::array([
      Json::string(rejection_ts),
      Json::string(rejection_id),
      json_number_int(rejection_ord),
    ])
  } else {
    Json::null()
  }
  obj["continuation"] = if has_continuation {
    Json::array([Json::string(continuation_ts), Json::string(continuation_id)])
  } else {
    Json::null()
  }
  obj["execution"] = if has_execution {
    Json::array([Json::string(execution_ts), Json::string(execution_id)])
  } else {
    Json::null()
  }
  obj["target"] = if has_target {
    Json::array([Json::string(target_ts), Json::string(target_id)])
  } else {
    Json::null()
  }
  Some(Json::object(obj).stringify())
}

///|
fn is_valid_agent_name(s : String) -> Bool {
  let len = s.length()
  if len < 1 || len > 128 {
    return false
  }
  if !is_ascii_alnum(s.code_unit_at(0).to_int()) {
    return false
  }
  for i = 1; i < len; i = i + 1 {
    let c = s.code_unit_at(i).to_int()
    if !is_ascii_alnum(c) && c != 0x2E && c != 0x5F && c != 0x3A && c != 0x2D {
      return false
    }
  }
  true
}

///|
fn bounded_nonempty_utf8(value : String?, max_bytes : Int) -> String? {
  match value {
    Some(s) if s.length() > 0 && utf8_byte_length(s) <= max_bytes => Some(s)
    _ => None
  }
}

///|
#export_name("resolveContinuationMachineConstraint")
pub fn resolve_continuation_machine_constraint(
  machine_id : String?,
  has_source_message_id : Bool,
  has_selection_machine : Bool,
  selection_has_error : Bool,
  has_conditions_machine : Bool,
) -> String? {
  match machine_id {
    Some(mid) => {
      let explicit = has_source_message_id &&
        has_selection_machine &&
        !selection_has_error
      if explicit || has_conditions_machine {
        Some(mid)
      } else {
        None
      }
    }
    None => None
  }
}

///|
#export_name("stripContinuationMentionPrefix")
pub fn strip_continuation_mention_prefix(source_mention : String) -> String? {
  if source_mention.length() == 0 {
    return None
  }
  let c0 = source_mention.code_unit_at(0).to_int()
  if c0 == 0x40 || c0 == 0xFF20 {
    Some(slice_str(source_mention, 1, source_mention.length()))
  } else {
    None
  }
}

///|
#export_name("validateContinuationSourceFields")
pub fn validate_continuation_source_fields(
  has_schema_version : Bool,
  schema_version : Double,
  kind : String?,
  source_message_id : String?,
  source_mention : String?,
  source_instance_id : String?,
  source_run_id : String?,
  target_instance_id : String?,
  source_name : String?,
  has_source_ordinal : Bool,
  source_ordinal : Double,
  has_source_message_version : Bool,
  source_message_version : Double,
  handoff_source_agent_name : String?,
  has_handoff_ordinal : Bool,
  handoff_ordinal : Double,
) -> Bool {
  if !has_schema_version || schema_version != 1.0 {
    return false
  }
  let k = match kind {
    Some(s) if s == "reborn" || s == "handoff" => s
    _ => return false
  }
  let _msg_id = match bounded_nonempty_utf8(source_message_id, 300) {
    Some(v) => v
    None => return false
  }
  let raw_mention = match bounded_nonempty_utf8(source_mention, 4500) {
    Some(v) => v
    None => return false
  }
  let inst_id = match bounded_nonempty_utf8(source_instance_id, 300) {
    Some(v) => v
    None => return false
  }
  let _run_id = match bounded_nonempty_utf8(source_run_id, 300) {
    Some(v) => v
    None => return false
  }
  let target_id = match bounded_nonempty_utf8(target_instance_id, 300) {
    Some(v) => v
    None => return false
  }
  let name = match bounded_nonempty_utf8(source_name, 128) {
    Some(v) if is_valid_agent_name(v) => v
    _ => return false
  }
  if !has_source_ordinal ||
    !is_safe_int_double(source_ordinal) ||
    source_ordinal < 1.0 {
    return false
  }
  if !has_source_message_version ||
    !is_safe_int_double(source_message_version) ||
    source_message_version < 1.0 {
    return false
  }
  let mention = match strip_continuation_mention_prefix(raw_mention) {
    Some(m) => m
    None => return false
  }
  if k == "reborn" {
    if target_id != inst_id {
      return false
    }
    let ord_str = source_ordinal.to_int64().to_string()
    let mention_lower = ascii_to_lower(mention)
    let name_base = ascii_to_lower(name) + ":" + ord_str
    let inst_base = ascii_to_lower(inst_id) + ":" + ord_str
    mention_lower == name_base ||
    mention_lower == name_base + ":reborn" ||
    mention_lower == inst_base ||
    mention_lower == inst_base + ":reborn"
  } else {
    if target_id == inst_id || !has_handoff_ordinal || handoff_ordinal != source_ordinal {
      return false
    }
    match handoff_source_agent_name {
      Some(agent) => {
        let agent_lower = ascii_to_lower(agent)
        agent_lower == ascii_to_lower(name) ||
        agent_lower == ascii_to_lower(inst_id)
      }
      None => false
    }
  }
}

///|
#export_name("isResumableChannelRun")
pub fn is_resumable_channel_run(
  resume_session_key : String?,
  has_instance_deletion : Bool,
  has_instance_handoff : Bool,
  routed_as : String?,
  has_automation_id : Bool,
) -> Bool {
  match resume_session_key {
    Some(k) if trim_js(k).length() > 0 => ()
    _ => return false
  }
  if has_instance_deletion || has_instance_handoff {
    return false
  }
  match routed_as {
    Some(r) if str_starts_with(r, "management_") => return false
    _ => ()
  }
  !has_automation_id
}

///|
#export_name("computeRunEndRestState")
pub fn compute_run_end_rest_state(
  resumable : Bool,
  has_stop_request : Bool,
  previous_run_status : String,
  next_run_status : String,
  rest_reason : String?,
  run_id : String?,
  status_phase_before_ready : Bool,
  wrapper_startup_failed : Bool,
) -> String? {
  if !resumable {
    return None
  }
  if previous_run_status == "stopping" ||
    has_stop_request ||
    next_run_status == "stopped" {
    return Some("stopped")
  }
  if wrapper_startup_failed && next_run_status == "exited" {
    return Some("wake_failed")
  }
  if previous_run_status != "running" || next_run_status != "exited" {
    return None
  }
  match run_id {
    Some(id) if str_ends_with(id, "#1") && status_phase_before_ready =>
      return None
    _ => ()
  }
  match rest_reason {
    Some(r) if r == "sleeping" => Some("sleeping")
    _ => Some("interrupted")
  }
}

///|
#export_name("publicRuntimeErrorCode")
pub fn public_runtime_error_code(value : String) -> String? {
  let len = value.length()
  if len < 1 || len > 80 || !is_ascii_lower(value.code_unit_at(0).to_int()) {
    return None
  }
  for i = 1; i < len; i = i + 1 {
    let c = value.code_unit_at(i).to_int()
    if !is_ascii_lower(c) &&
      !is_ascii_digit(c) &&
      c != 0x5F &&
      c != 0x2E &&
      c != 0x2D {
      return None
    }
  }
  Some(value)
}

///|
#export_name("isSpawnFailureCode")
pub fn is_spawn_failure_code(code : String) -> Bool {
  code == "daemon_spawn_failed" || code == "machine_spawn_failed"
}

///|
#export_name("resolvePublicLaunchFailureCode")
pub fn resolve_public_launch_failure_code(
  code : String?,
  startup_failure_code : String?,
) -> String? {
  match startup_failure_code {
    Some(fc) if fc != "startup_failed" => return Some(fc)
    _ => ()
  }
  match code {
    Some(c) => public_runtime_error_code(c)
    None => None
  }
}

///|
#export_name("resolvePublicLaunchFailureMessage")
pub fn resolve_public_launch_failure_message(
  code : String?,
  startup_failure_summary : String?,
) -> String {
  match startup_failure_summary {
    Some(summary) => return summary
    None => ()
  }
  match code {
    Some("machine_command_missing") =>
      "The startup command is unavailable. Refresh the invocation before requesting another start."
    Some("daemon_spawn_failed") | Some("machine_spawn_failed") =>
      "The machine could not start the agent process. Inspect the recorded startup steps and machine diagnostics."
    Some("directory_publish_unavailable") =>
      "Startup routing could not be confirmed. The launch may already exist; refresh its status before retrying."
    Some("postgres_runtime_unavailable") =>
      "The startup service is temporarily unavailable. Refresh status before retrying."
    Some("transaction_conflict") =>
      "Startup met a conflicting change. Refresh status before retrying."
    Some("runtime_transaction_retry_exhausted") =>
      "Startup could not acquire its required state after bounded retries. Refresh status before retrying."
    Some("runtime_sql_contract_error") =>
      "The startup service encountered an internal error. Use the diagnostic reference to investigate."
    Some("machine_offline") =>
      "The selected machine is offline. Reconnect it and check the original invocation."
    Some("machine_reconnect_expired") =>
      "The machine did not reconnect in time, so the agent was not started. Summon it again once the machine is online."
    _ =>
      "Startup failed. Inspect the recorded steps and diagnostic reference before retrying."
  }
}
