///|
pub(all) struct MbtLaunchRejectionNotice {
  code : String
  hubBody : String
  sourceMention : String?
  sourceMessageId : String?
}

///|
pub(all) struct MbtSignInRequestNotice {
  body : String
  requestedBy : String
}

///|
let offline_machines_max : Int = 8

///|
let machine_agents_max : Int = 64

///|
let sign_in_requester_max : Int = 120

///|
let sign_in_reason_max : Int = 500

///|
let launch_failed_prefix : String = "Agent launch failed:"

///|
let no_launch_suffix : String = " No launch was allocated."

///|
#export_name("isMentionOnlyRejectionCore")
pub fn is_mention_only_rejection_core(code : String) -> Bool {
  code == "launch_not_requested" ||
  code == "summon_intent_reference" ||
  code == "summon_intent_explanation" ||
  code == "summon_intent_example"
}

///|
#export_name("isLaunchHintRejectionCore")
pub fn is_launch_hint_rejection_core(code : String) -> Bool {
  is_mention_only_rejection_core(code) ||
  code == "registration_machine_not_auto_assigned" ||
  code == "registration_machine_ambiguous"
}

///|
fn jev_failure_description(reason : String) -> String? {
  if reason == "invalid_answer" {
    Some("returned an invalid answer")
  } else if reason == "jev_aborted" {
    Some("timed out")
  } else if reason == "jev_invalid_input" {
    Some("rejected the evaluation request")
  } else if reason == "jev_customer_verification_required" {
    Some("requires provider account verification")
  } else if reason == "jev_auth_failed" {
    Some("failed provider authentication")
  } else if reason == "jev_permission_denied" {
    Some("was denied by the provider")
  } else if reason == "jev_rate_limited" {
    Some("was rate limited by the provider")
  } else if reason == "jev_evaluation_failed" {
    Some("failed at the provider")
  } else {
    None
  }
}

///|
fn static_preparation_rejection_entries() -> Array[(String, String)] {
  let out : Array[(String, String)] = [
    (
      "registration_parameter_unavailable",
      "No eligible harness advertises the requested parameter and value. No launch was allocated.",
    ),
    (
      "routing_selection_failed",
      "xMatrix could not select an environment. No launch was allocated.",
    ),
    (
      "routing_parameter_selection_failed",
      "Launch parameter selection failed. No launch was allocated.",
    ),
    (
      "routing_parameter_constraints_invalid",
      "Explicit parameters do not match the selected environment. No launch was allocated.",
    ),
    (
      "routing_parameter_models_empty",
      "No supported model/effort options remain for the selected environment and explicit parameters. No launch was allocated.",
    ),
    (
      "routing_parameter_workspaces_empty",
      "No authorized repository or directory options remain for the selected environment and explicit parameters. No launch was allocated.",
    ),
    (
      "routing_parameter_catalog_invalid",
      "The launch parameter catalog is invalid or exceeds its bound. No launch was allocated.",
    ),
    (
      "routing_parameter_catalog_unavailable",
      "The selected environment's launch parameter catalogs could not be read. No launch was allocated.",
    ),
    (
      "routing_parameter_invalid_answer",
      "xMatrix returned an invalid launch parameter answer. No launch was allocated.",
    ),
    (
      "routing_parameter_jev_aborted",
      "xMatrix timed out while choosing launch parameters. No launch was allocated.",
    ),
    (
      "routing_parameter_jev_invalid_input",
      "xMatrix rejected the launch parameter request. No launch was allocated.",
    ),
    (
      "routing_parameter_jev_customer_verification_required",
      "The routing model provider account verification is required. No launch was allocated.",
    ),
    (
      "routing_parameter_jev_auth_failed",
      "The routing model provider authentication failed. No launch was allocated.",
    ),
    (
      "routing_parameter_jev_permission_denied",
      "The routing model provider denied this request. No launch was allocated.",
    ),
    (
      "routing_parameter_jev_rate_limited",
      "The routing model provider rate limited this request. No launch was allocated.",
    ),
    (
      "routing_parameter_jev_evaluation_failed",
      "The routing model provider failed while choosing launch parameters. No launch was allocated.",
    ),
    (
      "routing_evidence_unavailable",
      "Decision evidence could not be stored. No launch was allocated.",
    ),
    (
      "registration_evidence_unavailable",
      "Registered decision evidence could not be stored. No launch was allocated.",
    ),
    (
      "registration_context_unavailable",
      "Authorized channel context could not be read. Selection did not start and no launch was allocated.",
    ),
    (
      "registration_environment_selection_failed",
      "xMatrix could not select a registered environment. No launch was allocated.",
    ),
    (
      "registration_parameter_selection_failed",
      "A registered environment was selected but parameter selection failed. No launch was allocated.",
    ),
    (
      "registration_selection_failed",
      "Registered environment or launch parameter selection failed. No launch was allocated.",
    ),
    (
      "registration_selection_unconfigured",
      "Routing is not configured for registered environments. No launch was allocated.",
    ),
    (
      "registration_selection_invalid",
      "xMatrix's selection no longer matches authorized launch resources. No launch was allocated.",
    ),
    (
      "registration_not_found",
      "No registered environment offers an authorized model and workspace for this invocation. No launch was allocated.",
    ),
    (
      "registration_candidates_limit",
      "Too many registered environments matched this invocation. No launch was allocated.",
    ),
    (
      "registration_machine_unavailable",
      "The requested machine does not run this Agent. See which Agents each machine runs on the Agents page or with xmatrix agent list. No launch was allocated.",
    ),
    (
      "registration_machine_ambiguous",
      "More than one person's machine has the requested name; ask for the machine through its owner's Agent. No launch was allocated.",
    ),
    (
      "registration_harness_unavailable",
      "No registered environment offers the requested harness with the other launch parameters. See which Agents each machine runs on the Agents page or with xmatrix agent list. No launch was allocated.",
    ),
    (
      "registration_harness_refused",
      "xMatrix explicitly refuses this harness for privacy and credential-boundary reasons (https://xmatrix.page/docs/agents#unsupported-harnesses). Choose another supported Agent instead. No launch was allocated.",
    ),
    (
      "registration_model_unavailable",
      "No registered environment offers the requested model with the other launch parameters. No launch was allocated.",
    ),
    (
      "registration_effort_unavailable",
      "No registered environment offers the requested reasoning effort with the other launch parameters. No launch was allocated.",
    ),
    (
      "registration_directory_unavailable",
      "The requested directory is not authorized for any environment matching the other launch parameters. No launch was allocated.",
    ),
    (
      "registration_quota_exhausted",
      "The matching agents have used up their provider account quota. Choose another Agent, or wait for the provider to reset the quota and send your message again. No launch was allocated.",
    ),
    (
      "registration_machine_not_auto_assigned",
      "Only machines their owners keep out of automatic assignment can run this; name one with machine:<name> to use it (xmatrix agent list marks them named only). No launch was allocated.",
    ),
  ]
  let jev_reasons : FixedArray[String] = [
    "invalid_answer", "jev_aborted", "jev_invalid_input", "jev_customer_verification_required",
    "jev_auth_failed", "jev_permission_denied", "jev_rate_limited", "jev_evaluation_failed",
  ]
  for phase in (["environment", "parameter"] : FixedArray[String]) {
    let target = if phase == "environment" {
      "a registered environment"
    } else {
      "launch parameters"
    }
    for reason in jev_reasons {
      match jev_failure_description(reason) {
        Some(desc) =>
          out.push(
            (
              "registration_" + phase + "_" + reason,
              "xMatrix " +
              desc +
              " while choosing " +
              target +
              ". No launch was allocated.",
            ),
          )
        None => ()
      }
    }
  }
  let mention_msg = "This message mentions the Agent without asking one to start. An Agent starts one with `⟦say launch⟧`. No launch was allocated."
  for code in (
    [
      "launch_not_requested", "summon_intent_reference", "summon_intent_explanation",
      "summon_intent_example",
    ] : FixedArray[String]) {
    out.push((code, mention_msg))
  }
  let tail : FixedArray[(String, String)] = [
    (
      "registration_runtime_unknown",
      "The registration declares no launch command and its harness has no Hub preset runtime. No launch was allocated.",
    ),
    (
      "registration_launch_rejected",
      "The registered summon could not satisfy its current configuration or authorization. No launch was allocated.",
    ),
    (
      "registration_workspace_or_daemon_unavailable",
      "The selected machine's daemon or registered workspace is unavailable for this launch. No launch was allocated.",
    ),
    (
      "registration_daemon_offline",
      "The computer this agent runs on is offline, so nothing was launched. Turn it on and open xMatrix there, then send your message again. No launch was allocated.",
    ),
    (
      "registration_harness_outdated",
      "The agent's program on that machine is too old for xMatrix. Update it there, then try again. No launch was allocated.",
    ),
    (
      "registration_workspace_not_configured",
      "The selected registration has no configured workspace for this launch. No launch was allocated.",
    ),
    (
      "registration_workspace_constraint_mismatch",
      "The selected workspace does not satisfy this invocation's repository or directory constraint. No launch was allocated.",
    ),
    (
      "registration_workspaces_limit",
      "Too many registered workspaces matched this invocation. No launch was allocated.",
    ),
    (
      "registration_invocation_target_mismatch",
      "The selected registration does not match the addressed Agent. No launch was allocated.",
    ),
    (
      "registration_source_changed",
      "The message changed before the launch was prepared. Send it again once you're done editing. No launch was allocated.",
    ),
    (
      "registration_environment_changed",
      "The selected computer changed before the launch was prepared. Send the message again with the computer you want. No launch was allocated.",
    ),
    (
      "registration_launch_changed",
      "This summon's setup changed while an earlier start for the same message was still preparing, so no new Agent was started. Send the message again with the setup you want. No launch was allocated.",
    ),
    (
      "registration_launch_aborted",
      "The launch was aborted before it could be prepared. No launch was allocated.",
    ),
    (
      "registration_launch_recovery_unavailable",
      "An earlier launch for this invocation could not be recovered. No launch was allocated.",
    ),
    (
      "invalid_registration_launch",
      "The registered launch request is invalid. No launch was allocated.",
    ),
    (
      "invalid_registration_repository",
      "The repository reference is invalid. No launch was allocated.",
    ),
    (
      "registration_repo_route_unavailable",
      "The selected machine does not have exactly one online daemon that can clone and launch this repository. No launch was allocated.",
    ),
    (
      "registration_managed_route_unavailable",
      "The selected machine does not have exactly one online daemon that can run a managed workspace. No launch was allocated.",
    ),
    (
      "registration_environment_ineligible",
      "The selected registered environment is disabled, outside its availability, or does not grant the selected model or capability. No launch was allocated.",
    ),
    (
      "registration_environment_missing",
      "The selected registration has no declared machine environment. No launch was allocated.",
    ),
    (
      "registration_not_granted",
      "The registration owner has not granted this Space or Channel use of the selected environment. No launch was allocated.",
    ),
    (
      "registration_disabled",
      "This Agent is disabled in this Space. Enable it in Space settings or choose another Agent. No launch was allocated.",
    ),
    (
      "registration_revoked",
      "The Agent owner revoked this Space's access to this Agent. Ask the owner to re-enable it or choose another Agent. No launch was allocated.",
    ),
    (
      "registration_membership",
      "The Agent owner is no longer a member of this Space. Choose another Agent. No launch was allocated.",
    ),
    (
      "registration_caller",
      "Your role in this Space cannot start this Agent. Choose an Agent you are allowed to start. No launch was allocated.",
    ),
    (
      "registration_resources",
      "This Agent's current Space or owner limits no longer allow the workspace or model it needs. No launch was allocated.",
    ),
    (
      "space_policy_exceeds_owner_grant",
      "The Space policy asks for more than the registration owner granted. No launch was allocated.",
    ),
    (
      "registration_resource_not_admitted",
      "A requested workspace, model, secret or capability is not admitted for the selected registration. No launch was allocated.",
    ),
    (
      "routing_no_eligible",
      "No eligible environment matched this summon. No launch was allocated.",
    ),
    (
      "routing_selection_unconfigured",
      "Environment selection is not configured on this deployment. No launch was allocated.",
    ),
    (
      "routing_quota_refresh_failed",
      "Environment availability refresh failed. No launch was allocated.",
    ),
    (
      "routing_candidates_failed",
      "The environment snapshot could not be read. No launch was allocated.",
    ),
    (
      "routing_syntax_invalid",
      "The summon parameters could not be parsed. No launch was allocated.",
    ),
    (
      "agent_execution_config_invalid",
      "The Agent runtime configuration needs attention before it can start.",
    ),
    (
      "machine_route_incomplete",
      "The Agent does not have a complete machine configuration.",
    ),
    (
      "machine_route_ambiguous",
      "The Agent machine selection is ambiguous.",
    ),
    (
      "workspace_required",
      "Choose an absolute working directory or a repository for this invocation.",
    ),
    (
      "workspace_syntax_invalid",
      "Use an absolute working directory or a repository reference. Quote paths that contain spaces.",
    ),
    (
      "workspace_ambiguous",
      "This directory matches more than one workspace.",
    ),
    (
      "workspace_unavailable",
      "This workspace is unavailable for the selected Agent.",
    ),
    (
      "workspace_not_found",
      "This directory is not registered for the selected Agent. Choose an available workspace.",
    ),
    (
      "idempotency_mismatch",
      "This invocation no longer matches its original request. No second Agent launch was started.",
    ),
  ]
  for entry in tail {
    out.push(entry)
  }
  out
}

///|
let static_rejection_message_map : Map[String, String] = {
  let m : Map[String, String] = Map([])
  for entry in static_preparation_rejection_entries() {
    m[entry.0] = entry.1
  }
  m
}

///|
#export_name("preparationRejectionMessagesJson")
pub fn preparation_rejection_messages_json() -> String {
  let entries = static_preparation_rejection_entries()
  let buf = StringBuilder()
  buf.write_char('{')
  for i = 0; i < entries.length(); i = i + 1 {
    if i > 0 {
      buf.write_char(',')
    }
    write_json_string(buf, entries[i].0)
    buf.write_char(':')
    write_json_string(buf, entries[i].1)
  }
  buf.write_char('}')
  buf.to_string()
}

///|
fn decision_answer_issue_text(issue : String) -> String? {
  if issue == "answers_missing" {
    Some("was not returned")
  } else if issue == "answer_missing" {
    Some("was missing")
  } else if issue == "choice_missing" {
    Some("did not select an option")
  } else if issue == "choice_not_offered" {
    Some("selected an option that was not offered")
  } else if issue == "distribution_missing" {
    Some("had no probability distribution")
  } else if issue == "distribution_mismatch" {
    Some("did not cover the offered options")
  } else if issue == "distribution_invalid" {
    Some("had invalid probabilities")
  } else if issue == "choice_distribution_conflict" {
    Some("did not select its highest-probability option")
  } else if issue == "unexpected_answer" {
    Some("included an unexpected option")
  } else if issue == "score_invalid" {
    Some("did not give a score on the offered levels")
  } else {
    None
  }
}

///|
fn is_valid_question_key(s : String) -> Bool {
  let len = s.length()
  if len == 0 || len > 64 {
    return false
  }
  let c0 = s.code_unit_at(0).to_int()
  if !is_ascii_lower(c0) && !is_ascii_upper(c0) {
    return false
  }
  for i = 1; i < len; i = i + 1 {
    let c = s.code_unit_at(i).to_int()
    if !is_ascii_lower(c) &&
      !is_ascii_upper(c) &&
      !is_ascii_digit(c) &&
      c != 0x5F &&
      c != 0x2D {
      return false
    }
  }
  true
}

///|
fn parse_decision_answer_failure_from_json(j : Json) -> (String, String?)? {
  let obj = match as_plain_obj(j) {
    Some(m) => m
    None => return None
  }
  let issue = match obj_get(obj, "issue") {
    Some(String(s)) =>
      if decision_answer_issue_text(s) is Some(_) { s } else { return None }
    _ => return None
  }
  let qk = match obj_get(obj, "questionKey") {
    None => None
    Some(String(s)) => if is_valid_question_key(s) { Some(s) } else { return None }
    _ => return None
  }
  Some((issue, qk))
}

///|
#export_name("parseDecisionAnswerFailureJson")
pub fn parse_decision_answer_failure_json(raw : String) -> String? {
  let root = match parse_sentinel_root(raw) {
    Some(v) => v
    None => return None
  }
  let (issue, qk) = match parse_decision_answer_failure_from_json(root) {
    Some(pair) => pair
    None => return None
  }
  let buf = StringBuilder()
  buf.write_string("{\"issue\":")
  write_json_string(buf, issue)
  match qk {
    Some(k) => {
      buf.write_string(",\"questionKey\":")
      write_json_string(buf, k)
    }
    None => ()
  }
  buf.write_char('}')
  Some(buf.to_string())
}

///|
fn stored_detail_field(
  obj : Map[String, Json],
  key : String,
  max_len : Int,
) -> String? {
  match obj_get(obj, key) {
    Some(String(s)) =>
      if s.length() > 0 && s.length() <= max_len && !has_control_character(s) {
        Some(s)
      } else {
        None
      }
    _ => None
  }
}

///|
priv struct ParsedTooOld {
  program : String
  version : String
  minimum_version : String
  machine_name : String?
  update : String?
}

///|
fn parse_harness_too_old_from_json(j : Json) -> ParsedTooOld? {
  let obj = match as_plain_obj(j) {
    Some(m) => m
    None => return None
  }
  let program = match stored_detail_field(obj, "program", 80) {
    Some(s) => s
    None => return None
  }
  let version = match stored_detail_field(obj, "version", 80) {
    Some(s) => s
    None => return None
  }
  let minimum_version = match stored_detail_field(obj, "minimumVersion", 40) {
    Some(s) => s
    None => return None
  }
  let machine_name = match obj_get(obj, "machineName") {
    None => None
    Some(_) =>
      match stored_detail_field(obj, "machineName", 200) {
        Some(s) => Some(s)
        None => return None
      }
  }
  let update = match obj_get(obj, "update") {
    None => None
    Some(_) =>
      match stored_detail_field(obj, "update", 300) {
        Some(s) => Some(s)
        None => return None
      }
  }
  Some({ program, version, minimum_version, machine_name, update })
}

///|
fn write_too_old_json(buf : StringBuilder, t : ParsedTooOld) -> Unit {
  buf.write_string("{\"program\":")
  write_json_string(buf, t.program)
  buf.write_string(",\"version\":")
  write_json_string(buf, t.version)
  buf.write_string(",\"minimumVersion\":")
  write_json_string(buf, t.minimum_version)
  match t.machine_name {
    Some(s) => {
      buf.write_string(",\"machineName\":")
      write_json_string(buf, s)
    }
    None => ()
  }
  match t.update {
    Some(s) => {
      buf.write_string(",\"update\":")
      write_json_string(buf, s)
    }
    None => ()
  }
  buf.write_char('}')
}

///|
#export_name("parseHarnessTooOldJson")
pub fn parse_harness_too_old_json(raw : String) -> String? {
  let root = match parse_sentinel_root(raw) {
    Some(v) => v
    None => return None
  }
  let t = match parse_harness_too_old_from_json(root) {
    Some(v) => v
    None => return None
  }
  let buf = StringBuilder()
  write_too_old_json(buf, t)
  Some(buf.to_string())
}

///|
priv struct ParsedSignedOut {
  harness : String
  program : String
  machine_id : String
  machine_name : String?
}

///|
fn parse_harness_signed_out_from_json(j : Json) -> ParsedSignedOut? {
  let obj = match as_plain_obj(j) {
    Some(m) => m
    None => return None
  }
  let harness = match stored_detail_field(obj, "harness", 64) {
    Some(s) => if is_harness_id(s) { s } else { return None }
    None => return None
  }
  let program = match stored_detail_field(obj, "program", 80) {
    Some(s) => s
    None => return None
  }
  let machine_id = match stored_detail_field(obj, "machineId", 300) {
    Some(s) => s
    None => return None
  }
  let machine_name = match obj_get(obj, "machineName") {
    None => None
    Some(_) =>
      match stored_detail_field(obj, "machineName", 200) {
        Some(s) => Some(s)
        None => return None
      }
  }
  Some({ harness, program, machine_id, machine_name })
}

///|
fn write_signed_out_json(buf : StringBuilder, s : ParsedSignedOut) -> Unit {
  buf.write_string("{\"harness\":")
  write_json_string(buf, s.harness)
  buf.write_string(",\"program\":")
  write_json_string(buf, s.program)
  buf.write_string(",\"machineId\":")
  write_json_string(buf, s.machine_id)
  match s.machine_name {
    Some(mn) => {
      buf.write_string(",\"machineName\":")
      write_json_string(buf, mn)
    }
    None => ()
  }
  buf.write_char('}')
}

///|
#export_name("parseHarnessSignedOutJson")
pub fn parse_harness_signed_out_json(raw : String) -> String? {
  let root = match parse_sentinel_root(raw) {
    Some(v) => v
    None => return None
  }
  let s = match parse_harness_signed_out_from_json(root) {
    Some(v) => v
    None => return None
  }
  let buf = StringBuilder()
  write_signed_out_json(buf, s)
  Some(buf.to_string())
}

///|
fn parse_offline_machines_from_json(j : Json) -> Array[(String, String?)]? {
  let arr = match j {
    Array(a) => a
    _ => return None
  }
  if arr.length() == 0 || arr.length() > offline_machines_max {
    return None
  }
  let out : Array[(String, String?)] = []
  for item in arr {
    let obj = match as_plain_obj(item) {
      Some(m) => m
      None => return None
    }
    let machine_id = match stored_detail_field(obj, "machineId", 300) {
      Some(s) => s
      None => return None
    }
    let machine_name = match obj_get(obj, "machineName") {
      None => None
      Some(_) =>
        match stored_detail_field(obj, "machineName", 200) {
          Some(s) => Some(s)
          None => return None
        }
    }
    out.push((machine_id, machine_name))
  }
  Some(out)
}

///|
fn write_offline_machines_json(
  buf : StringBuilder,
  machines : Array[(String, String?)],
) -> Unit {
  buf.write_char('[')
  for i = 0; i < machines.length(); i = i + 1 {
    if i > 0 {
      buf.write_char(',')
    }
    buf.write_string("{\"machineId\":")
    write_json_string(buf, machines[i].0)
    match machines[i].1 {
      Some(mn) => {
        buf.write_string(",\"machineName\":")
        write_json_string(buf, mn)
      }
      None => ()
    }
    buf.write_char('}')
  }
  buf.write_char(']')
}

///|
#export_name("parseOfflineMachinesJson")
pub fn parse_offline_machines_json(raw : String) -> String? {
  let root = match parse_sentinel_root(raw) {
    Some(v) => v
    None => return None
  }
  let machines = match parse_offline_machines_from_json(root) {
    Some(v) => v
    None => return None
  }
  let buf = StringBuilder()
  write_offline_machines_json(buf, machines)
  Some(buf.to_string())
}

///|
fn parse_quota_exhausted_from_json(j : Json) -> (String, String, Double)? {
  let obj = match as_plain_obj(j) {
    Some(m) => m
    None => return None
  }
  let model = match stored_detail_field(obj, "model", 160) {
    Some(s) => s
    None => return None
  }
  let resets_at = match stored_detail_field(obj, "resetsAt", 64) {
    Some(s) => s
    None => return None
  }
  match parse_iso_ms(resets_at) {
    Some(ms) => Some((model, resets_at, ms))
    None => None
  }
}

///|
#export_name("parseQuotaExhaustedJson")
pub fn parse_quota_exhausted_json(raw : String) -> String? {
  let root = match parse_sentinel_root(raw) {
    Some(v) => v
    None => return None
  }
  let (model, resets_at, _) = match parse_quota_exhausted_from_json(root) {
    Some(v) => v
    None => return None
  }
  let buf = StringBuilder()
  buf.write_string("{\"model\":")
  write_json_string(buf, model)
  buf.write_string(",\"resetsAt\":")
  write_json_string(buf, resets_at)
  buf.write_char('}')
  Some(buf.to_string())
}

///|
fn is_machine_agent_harness_name(s : String) -> Bool {
  let len = s.length()
  if len == 0 || len > 64 {
    return false
  }
  let c0 = s.code_unit_at(0).to_int()
  if !is_ascii_lower(c0) && !is_ascii_digit(c0) {
    return false
  }
  for i = 1; i < len; i = i + 1 {
    let c = s.code_unit_at(i).to_int()
    if !is_ascii_lower(c) &&
      !is_ascii_digit(c) &&
      c != 0x2E &&
      c != 0x5F &&
      c != 0x2D {
      return false
    }
  }
  true
}

///|
fn parse_machine_agents_from_json(j : Json) -> (String, Array[String])? {
  let obj = match as_plain_obj(j) {
    Some(m) => m
    None => return None
  }
  let machine_name = match stored_detail_field(obj, "machineName", 200) {
    Some(s) => s
    None => return None
  }
  let arr = match obj_get(obj, "harnesses") {
    Some(Array(a)) => if a.length() <= machine_agents_max { a } else { return None }
    _ => return None
  }
  let harnesses : Array[String] = []
  for item in arr {
    match item {
      String(s) =>
        if is_machine_agent_harness_name(s) {
          harnesses.push(s)
        } else {
          return None
        }
      _ => return None
    }
  }
  Some((machine_name, harnesses))
}

///|
#export_name("parseMachineAgentsJson")
pub fn parse_machine_agents_json(raw : String) -> String? {
  let root = match parse_sentinel_root(raw) {
    Some(v) => v
    None => return None
  }
  let (machine_name, harnesses) = match parse_machine_agents_from_json(root) {
    Some(v) => v
    None => return None
  }
  let buf = StringBuilder()
  buf.write_string("{\"machineName\":")
  write_json_string(buf, machine_name)
  buf.write_string(",\"harnesses\":[")
  for i = 0; i < harnesses.length(); i = i + 1 {
    if i > 0 {
      buf.write_char(',')
    }
    write_json_string(buf, harnesses[i])
  }
  buf.write_string("]}")
  Some(buf.to_string())
}

///|
fn collect_offline_from_blocked(
  blocked : Array[Json],
  machine_tag : String?,
) -> Array[(String, String?)] {
  let seen : Map[String, Bool] = Map([])
  let out : Array[(String, String?)] = []
  for entry in blocked {
    if out.length() >= offline_machines_max {
      break
    }
    let obj = match as_plain_obj(entry) {
      Some(m) => m
      None => continue
    }
    match obj_get(obj, "reason") {
      Some(String("daemon_offline")) => ()
      _ => continue
    }
    let machine_id = match obj_get(obj, "machineId") {
      Some(String(s)) => s
      _ => continue
    }
    let machine_name = match obj_get(obj, "machineName") {
      Some(String(s)) => if s.length() > 0 { Some(s) } else { None }
      _ => None
    }
    let matches = match machine_tag {
      Some(tag) => machine_tag_selects(tag, machine_id, machine_name)
      None => true
    }
    if !matches || seen.contains(machine_id) {
      continue
    }
    seen[machine_id] = true
    out.push((machine_id, machine_name))
  }
  out
}

///|
#export_name("daemonOfflineRefusalJson")
pub fn daemon_offline_refusal_json(blocked_raw : String) -> String {
  let arr = match parse_sentinel_root(blocked_raw) {
    Some(Array(a)) => a
    _ => []
  }
  let offline = collect_offline_from_blocked(arr, None)
  let buf = StringBuilder()
  buf.write_string("{\"code\":\"registration_daemon_offline\"")
  if offline.length() > 0 {
    buf.write_string(",\"offline\":")
    write_offline_machines_json(buf, offline)
  }
  buf.write_char('}')
  buf.to_string()
}

///|
#export_name("launchRefusalJson")
pub fn launch_refusal_json(
  code : String,
  machine_tag : String?,
  blocked_raw : String,
) -> String {
  let tag_opt : String? = match machine_tag {
    Some(t) => if t.length() > 0 { Some(t) } else { None }
    None => None
  }
  let make_code_only = fn() -> String {
    let buf = StringBuilder()
    buf.write_string("{\"code\":")
    write_json_string(buf, code)
    buf.write_char('}')
    buf.to_string()
  }
  if code != "registration_machine_unavailable" && code != "registration_not_found" {
    return make_code_only()
  }
  let blocked = match parse_sentinel_root(blocked_raw) {
    Some(Array(a)) => a
    _ => []
  }
  for entry in blocked {
    let obj = match as_plain_obj(entry) {
      Some(m) => m
      None => continue
    }
    match obj_get(obj, "reason") {
      Some(String("harness_outdated")) => ()
      _ => continue
    }
    let machine_id = match obj_get(obj, "machineId") {
      Some(String(s)) => s
      _ => continue
    }
    let machine_name = match obj_get(obj, "machineName") {
      Some(String(s)) => Some(s)
      _ => None
    }
    let matches = match tag_opt {
      Some(tag) => machine_tag_selects(tag, machine_id, machine_name)
      None => true
    }
    if matches {
      match obj_get(obj, "tooOld") {
        Some(too_old_json) => {
          let buf = StringBuilder()
          buf.write_string("{\"code\":\"registration_harness_outdated\",\"tooOld\":")
          write_json_value(buf, too_old_json)
          buf.write_char('}')
          return buf.to_string()
        }
        None => ()
      }
    }
  }
  match tag_opt {
    None => make_code_only()
    Some(_) => {
      let offline = collect_offline_from_blocked(blocked, tag_opt)
      if offline.length() > 0 {
        let buf = StringBuilder()
        buf.write_string("{\"code\":\"registration_daemon_offline\",\"offline\":")
        write_offline_machines_json(buf, offline)
        buf.write_char('}')
        buf.to_string()
      } else {
        make_code_only()
      }
    }
  }
}

///|
fn valid_refused_summon(
  source_mention : String?,
  source_message_id : String?,
) -> (String, String)? {
  let mention = match source_mention {
    Some(s) => {
      if s.length() == 0 || s.length() > 4500 {
        return None
      }
      let c0 = s.code_unit_at(0).to_int()
      if c0 != 0x40 && c0 != 0xFF20 {
        return None
      }
      s
    }
    None => return None
  }
  let msg_id = match source_message_id {
    Some(s) =>
      if s.length() > 0 && s.length() <= 300 { s } else { return None }
    None => return None
  }
  Some((mention, msg_id))
}

///|
fn refused_summon_from_obj(obj : Map[String, Json]) -> (String, String)? {
  let mention = match obj_get(obj, "sourceMention") {
    Some(String(s)) => Some(s)
    _ => None
  }
  let msg_id = match obj_get(obj, "sourceMessageId") {
    Some(String(s)) => Some(s)
    _ => None
  }
  valid_refused_summon(mention, msg_id)
}

///|
fn write_summon_field(
  buf : StringBuilder,
  summon : (String, String)?,
) -> Unit {
  match summon {
    Some((mention, msg_id)) => {
      buf.write_string(",\"summon\":{\"sourceMention\":")
      write_json_string(buf, mention)
      buf.write_string(",\"sourceMessageId\":")
      write_json_string(buf, msg_id)
      buf.write_char('}')
    }
    None => ()
  }
}

///|
#export_name("machineOfflineNoticeOfJson")
pub fn machine_offline_notice_of_json(raw : String) -> String? {
  let root = match parse_sentinel_root(raw) {
    Some(v) => v
    None => return None
  }
  let obj = match as_plain_obj(root) {
    Some(m) => m
    None => return None
  }
  match obj_get(obj, "kind") {
    Some(String("xmatrix.machine-offline.v1")) => ()
    _ => return None
  }
  let offline = match obj_get(obj, "offline") {
    Some(v) =>
      match parse_offline_machines_from_json(v) {
        Some(m) => m
        None => return None
      }
    None => return None
  }
  let summon = refused_summon_from_obj(obj)
  let buf = StringBuilder()
  buf.write_string("{\"offline\":")
  write_offline_machines_json(buf, offline)
  write_summon_field(buf, summon)
  buf.write_char('}')
  Some(buf.to_string())
}

///|
fn is_launch_failure_code(s : String) -> Bool {
  let len = s.length()
  if len == 0 || len > 80 {
    return false
  }
  if !is_ascii_lower(s.code_unit_at(0).to_int()) {
    return false
  }
  for i = 1; i < len; i = i + 1 {
    let c = s.code_unit_at(i).to_int()
    if !is_ascii_lower(c) && !is_ascii_digit(c) && c != 0x5F {
      return false
    }
  }
  true
}

///|
fn is_specialized_launch_notice_code(code : String) -> Bool {
  code == "registration_daemon_offline" || code == "registration_quota_exhausted"
}

///|
fn is_specialized_launch_notice_kind(kind : String) -> Bool {
  kind == "xmatrix.machine-offline.v1" ||
  kind == "xmatrix.harness-signed-out.v1" ||
  kind == "xmatrix.quota-retry-offer"
}

///|
fn parse_launch_failed_body_code(body : String) -> (String, String)? {
  // Strict single-pass O(n) parser; never backtracks.
  let trimmed = trim_js(body)
  let tlen = trimmed.length()
  let plen = launch_failed_prefix.length()
  if tlen <= plen + 4 ||
    !str_starts_with(trimmed, launch_failed_prefix) ||
    trimmed.code_unit_at(tlen - 1).to_int() != 0x29 {
    return None
  }
  let mut open_paren = -1
  let mut i = tlen - 2
  while i > plen {
    if trimmed.code_unit_at(i).to_int() == 0x28 {
      open_paren = i
      break
    }
    i = i - 1
  }
  if open_paren <= plen {
    return None
  }
  let code = slice_str(trimmed, open_paren + 1, tlen - 1)
  if !is_launch_failure_code(code) {
    return None
  }
  let middle_len = open_paren - plen
  if middle_len < 3 ||
    !is_js_ws(trimmed.code_unit_at(plen).to_int()) ||
    !is_js_ws(trimmed.code_unit_at(open_paren - 1).to_int()) {
    return None
  }
  Some((code, trimmed))
}

///|
#export_name("launchRejectionNoticeOfCore")
pub fn launch_rejection_notice_of_core(
  kind : String?,
  is_exact_launch_kind : Bool,
  code_field : String?,
  source_mention : String?,
  source_message_id : String?,
  body : String?,
) -> MbtLaunchRejectionNotice? {
  match kind {
    Some(k) => if is_specialized_launch_notice_kind(k) { return None }
    None => ()
  }
  if is_exact_launch_kind {
    let code = match code_field {
      Some(s) => trim_js(s)
      None => ""
    }
    if !is_launch_failure_code(code) || is_specialized_launch_notice_code(code) {
      return None
    }
    let hub_body = match body {
      Some(b) => {
        let t = trim_js(b)
        if t.length() > 0 { t } else { "Agent launch failed: (" + code + ")" }
      }
      None => "Agent launch failed: (" + code + ")"
    }
    let summon = valid_refused_summon(source_mention, source_message_id)
    return Some({
      code,
      hubBody: hub_body,
      sourceMention: match summon {
        Some((m, _)) => Some(m)
        None => None
      },
      sourceMessageId: match summon {
        Some((_, id)) => Some(id)
        None => None
      },
    })
  }
  let (code, trimmed_body) = match body {
    Some(b) =>
      match parse_launch_failed_body_code(b) {
        Some(pair) => pair
        None => return None
      }
    None => return None
  }
  if is_specialized_launch_notice_code(code) {
    return None
  }
  let summon = valid_refused_summon(source_mention, source_message_id)
  Some({
    code,
    hubBody: trimmed_body,
    sourceMention: match summon {
      Some((m, _)) => Some(m)
      None => None
    },
    sourceMessageId: match summon {
      Some((_, id)) => Some(id)
      None => None
    },
  })
}

///|
#export_name("harnessSignedOutSentenceCore")
pub fn harness_signed_out_sentence_core(
  program : String,
  machine_name : String?,
) -> String {
  let loc = match machine_name {
    Some(m) => if m.length() > 0 { " on " + m } else { "" }
    None => ""
  }
  program + loc + " is not signed in, so it can't take work."
}

///|
#export_name("harnessSignedOutNoticeOfJson")
pub fn harness_signed_out_notice_of_json(raw : String) -> String? {
  let root = match parse_sentinel_root(raw) {
    Some(v) => v
    None => return None
  }
  let obj = match as_plain_obj(root) {
    Some(m) => m
    None => return None
  }
  match obj_get(obj, "kind") {
    Some(String("xmatrix.harness-signed-out.v1")) => ()
    _ => return None
  }
  let signed_out = match obj_get(obj, "signedOut") {
    Some(v) =>
      match parse_harness_signed_out_from_json(v) {
        Some(s) => s
        None => return None
      }
    None => return None
  }
  let summon = refused_summon_from_obj(obj)
  let requested_by = match obj_get(obj, "requestedBy") {
    Some(String(s)) => {
      let t = trim_js(s)
      if t.length() > 0 &&
        t.length() <= sign_in_requester_max &&
        !has_control_character(t) {
        Some(t)
      } else {
        None
      }
    }
    _ => None
  }
  let buf = StringBuilder()
  buf.write_string("{\"signedOut\":")
  write_signed_out_json(buf, signed_out)
  write_summon_field(buf, summon)
  match requested_by {
    Some(rb) => {
      buf.write_string(",\"requestedBy\":")
      write_json_string(buf, rb)
    }
    None => ()
  }
  buf.write_char('}')
  Some(buf.to_string())
}

///|
#export_name("harnessSignInRequestNoticeCore")
pub fn harness_sign_in_request_notice_core(
  program : String,
  machine_name : String?,
  agent_name_raw : String,
  reason_raw : String?,
) -> MbtSignInRequestNotice {
  let cleaned_name = trim_js(replace_control_characters(agent_name_raw, "", false))
  let clipped_name = slice_str(cleaned_name, 0, sign_in_requester_max)
  let agent_name = if clipped_name.length() > 0 { clipped_name } else { "An Agent" }
  let reason = match reason_raw {
    Some(r) =>
      slice_str(
        trim_js(replace_control_characters(r, "", false)),
        0,
        sign_in_reason_max,
      )
    None => ""
  }
  let loc = match machine_name {
    Some(m) => if m.length() > 0 { " on " + m } else { "" }
    None => ""
  }
  let tail = if reason.length() > 0 { ": " + reason } else { "." }
  let body = "**" +
    agent_name +
    "** asks to sign in " +
    program +
    loc +
    tail +
    "\n\nThe machine's owner signs it in on this card."
  { body, requestedBy: agent_name }
}

///|
fn format_english_list(items : Array[String]) -> String {
  let n = items.length()
  if n == 0 {
    return ""
  }
  if n == 1 {
    return items[0]
  }
  let buf = StringBuilder()
  for i = 0; i < n - 1; i = i + 1 {
    if i > 0 {
      buf.write_string(", ")
    }
    buf.write_string(items[i])
  }
  buf.write_string(" and ")
  buf.write_string(items[n - 1])
  buf.to_string()
}

///|
fn daemon_offline_message(offline : Array[(String, String?)]) -> String {
  let names : Array[String] = []
  for item in offline {
    match item.1 {
      Some(n) => if n.length() > 0 { names.push(n) }
      None => ()
    }
  }
  let lead = if names.length() == 0 {
    "The computer this agent runs on is"
  } else if names.length() == 1 {
    names[0] + " is"
  } else {
    format_english_list(names) + " are"
  }
  lead +
  " offline, so nothing was launched. Turn it on and open xMatrix there (the desktop app, or `xmatrix setup daemon` in a terminal), then send your message again. No launch was allocated."
}

///|
fn machine_agents_message(
  machine_name : String,
  harnesses : Array[String],
) -> String {
  let middle = if harnesses.length() > 0 {
    "It runs " + format_english_list(harnesses) + "; mention one of those"
  } else {
    "It runs no Agent in this Space"
  }
  machine_name +
  " does not run this Agent. " +
  middle +
  ", or see every machine's Agents on the Agents page or with xmatrix agent list. No launch was allocated."
}

///|
fn quota_exhausted_message(model : String, ms : Double) -> String {
  let at = format_utc_yyyy_mm_dd_hh_mm(ms)
  "The provider quota for " +
  model +
  " is used up until " +
  at +
  " UTC. Choose another model or Agent, or wait for the reset and send your message again. No launch was allocated."
}

///|
fn harness_too_old_message(t : ParsedTooOld) -> String {
  let where_str = match t.machine_name {
    Some(m) => if m.length() > 0 { "there" } else { "on that computer" }
    None => "on that computer"
  }
  let action = match t.update {
    Some(u) =>
      if u.length() > 0 {
        "Run \"" + u + "\" " + where_str
      } else {
        "Update it " + where_str
      }
    None => "Update it " + where_str
  }
  harness_too_old_sentence_core(
    t.program,
    t.version,
    t.minimum_version,
    t.machine_name,
  ) +
  " " +
  action +
  ", then try again. No launch was allocated."
}

///|
#export_name("preparationRejectionMessageJson")
pub fn preparation_rejection_message_json(
  code : String,
  has_detail : Bool,
  detail_raw : String,
) -> String? {
  let detail_root : Json? = if has_detail {
    parse_sentinel_root(detail_raw)
  } else {
    None
  }
  match detail_root {
    Some(dj) => {
      if code == "routing_parameter_invalid_answer" {
        match parse_decision_answer_failure_from_json(dj) {
          Some((issue, qk)) => {
            let subject = match qk {
              Some(k) => "\"" + k + "\" answer"
              None => "parameter answer"
            }
            match decision_answer_issue_text(issue) {
              Some(text) =>
                return Some(
                  "xMatrix's " + subject + " " + text + ". No launch was allocated.",
                )
              None => ()
            }
          }
          None => ()
        }
      } else if code == "registration_harness_outdated" {
        match parse_harness_too_old_from_json(dj) {
          Some(t) => return Some(harness_too_old_message(t))
          None => ()
        }
      } else if code == "registration_daemon_offline" {
        match parse_offline_machines_from_json(dj) {
          Some(off) => return Some(daemon_offline_message(off))
          None => ()
        }
      } else if code == "registration_machine_unavailable" {
        match parse_machine_agents_from_json(dj) {
          Some((mn, hs)) => return Some(machine_agents_message(mn, hs))
          None => ()
        }
      } else if code == "registration_quota_exhausted" {
        match parse_quota_exhausted_from_json(dj) {
          Some((model, _, ms)) => return Some(quota_exhausted_message(model, ms))
          None => ()
        }
      }
    }
    None => ()
  }
  static_rejection_message_map.get(code)
}

///|
#export_name("rejectionCause")
pub fn rejection_cause(message : String) -> String {
  if str_ends_with(message, no_launch_suffix) {
    slice_str(message, 0, message.length() - no_launch_suffix.length())
  } else {
    message
  }
}

///|
#export_name("preparationFailureSummaryJson")
pub fn preparation_failure_summary_json(
  code : String,
  has_detail : Bool,
  detail_raw : String,
) -> String? {
  match preparation_rejection_message_json(code, has_detail, detail_raw) {
    Some(msg) => Some(rejection_cause(msg))
    None => None
  }
}

///|
#export_name("parameterFailureCodeFromDecisionRecordJson")
pub fn parameter_failure_code_from_decision_record_json(
  raw : String,
) -> String? {
  let root = match parse_sentinel_root(raw) {
    Some(v) => v
    None => return None
  }
  let obj = match as_plain_obj(root) {
    Some(m) => m
    None => return None
  }
  match obj_get(obj, "status") {
    Some(String("failed")) => ()
    _ => return None
  }
  let reason = match obj_get(obj, "reason") {
    Some(String(s)) => s
    _ => return None
  }
  if reason == "invalid_answer" {
    return Some("routing_parameter_invalid_answer")
  }
  if reason == "timeout" {
    return Some("routing_parameter_jev_aborted")
  }
  if reason != "provider_error" {
    return None
  }
  match obj_get(obj, "code") {
    Some(String(c)) =>
      if str_starts_with(c, "jev_") && c != "jev_aborted" {
        let full = "routing_parameter_" + c
        if static_rejection_message_map.contains(full) {
          return Some(full)
        }
      }
    _ => ()
  }
  Some("routing_parameter_jev_evaluation_failed")
}
