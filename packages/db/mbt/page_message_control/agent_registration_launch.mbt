///|
pub(all) struct AllowedModelsResult {
  disallowed : Bool
  models : FixedArray[String]
}

///|
pub(all) struct NornRetrySource {
  matched : Bool
  request_ref : String
  epoch : Double
}

///|
pub(all) struct LaunchSimpleValidation {
  ok : Bool
  error_code : String?
  error_status : Int
}

///|
pub(all) struct CommitFenceDecision {
  action : String
}

///|
pub(all) struct RecoverIntentDecision {
  action : String
}

///|
pub(all) struct RoutableLaunchPlan {
  routable : Bool
  workspace_references : FixedArray[String]
}

///|
pub(all) struct ReconnectingPartitionPlan {
  filter_to_ready : Bool
  offline_only : Bool
}

///|
#export_name("computeRegistrationAllowedModels")
pub fn compute_registration_allowed_models(
  routing_models : FixedArray[String],
  has_config_model : Bool,
  config_model : String,
  grant_models : FixedArray[String],
  policy_models : FixedArray[String],
) -> AllowedModelsResult {
  let seen : Map[String, Bool] = Map([])
  let declared : Array[String] = []
  for i = 0; i < routing_models.length(); i = i + 1 {
    let m = routing_models[i]
    if !seen.contains(m) {
      seen[m] = true
      declared.push(m)
    }
  }
  if has_config_model && config_model.length() > 0 && !seen.contains(config_model) {
    seen[config_model] = true
    declared.push(config_model)
  }
  let grant_set = str_set_from_fixed(grant_models)
  let policy_set = str_set_from_fixed(policy_models)
  let allowed : Array[String] = []
  for m in declared {
    if grant_set.contains(m) && policy_set.contains(m) {
      allowed.push(m)
    }
  }
  if declared.length() > 0 && allowed.length() == 0 {
    return { disallowed: true, models: [] }
  }
  { disallowed: false, models: fixed_from_array(allowed) }
}

///|
#export_name("parseNornRetrySourceMessageId")
pub fn parse_norn_retry_source_message_id(
  source_message_id : String,
) -> NornRetrySource {
  if !str_starts_with(source_message_id, "norn:") {
    return { matched: false, request_ref: "", epoch: 0.0 }
  }
  let rest = slice_str(source_message_id, 5, source_message_id.length())
  let mut colon = -1
  for i = 0; i < rest.length(); i = i + 1 {
    if rest.code_unit_at(i).to_int() == 0x3A {
      if colon >= 0 {
        return { matched: false, request_ref: "", epoch: 0.0 }
      }
      colon = i
    }
  }
  if colon <= 0 || colon >= rest.length() - 1 {
    return { matched: false, request_ref: "", epoch: 0.0 }
  }
  let req_ref = slice_str(rest, 0, colon)
  let ep_str = slice_str(rest, colon + 1, rest.length())
  if !is_positive_digits(ep_str) {
    return { matched: false, request_ref: "", epoch: 0.0 }
  }
  let epoch = parse_uint_str(ep_str)
  if !is_safe_int(epoch) || epoch < 1.0 {
    return { matched: false, request_ref: "", epoch: 0.0 }
  }
  { matched: true, request_ref: req_ref, epoch }
}

///|
#export_name("validateLaunchTextField")
pub fn validate_launch_text_field(
  value : String,
  is_string : Bool,
  maximum : Int,
) -> Bool {
  if !is_string || value.length() == 0 {
    return false
  }
  if value != trim_js(value) {
    return false
  }
  if utf8_byte_len(value) > maximum || has_ctrl_char(value) {
    return false
  }
  true
}

///|
#export_name("validateSelectedModelSelection")
pub fn validate_selected_model_selection(
  has_preferred_model : Bool,
  use_runtime_default : Bool,
  candidate_models_len : Int,
  supports_native_model : Bool,
  has_native_match : Bool,
  selected_model : String,
  has_model_resource : Bool,
  effective_model_in_candidate : Bool,
) -> Bool {
  if has_preferred_model &&
    (!use_runtime_default ||
    candidate_models_len > 0 ||
    !supports_native_model ||
    !has_native_match) {
    return false
  }
  if use_runtime_default {
    if selected_model.length() != 0 || has_model_resource {
      return false
    }
  } else if !effective_model_in_candidate {
    return false
  }
  true
}

///|
#export_name("sameHarnessParameterValuesJson")
pub fn same_harness_parameter_values_json(
  left_json : String,
  right_json : String,
) -> Bool {
  let left = parse_json_obj(left_json).unwrap_or(Map([]))
  let right = parse_json_obj(right_json).unwrap_or(Map([]))
  if left.length() != right.length() {
    return false
  }
  for k, v in left {
    match right.get(k) {
      Some(rv) => if v != rv { return false }
      None => return false
    }
  }
  true
}

///|
#export_name("validatePrepareLaunchRequest")
pub fn validate_prepare_launch_request(
  harness_refused : Bool,
  space_matches : Bool,
  req_harness_matches : Bool,
  selection_index : Double,
  has_use_runtime_default : Bool,
  use_runtime_default_is_true : Bool,
  has_req_model : Bool,
  has_model_resource : Bool,
  has_preferred_model : Bool,
  preferred_model_valid : Bool,
  has_oneshot : Bool,
) -> LaunchSimpleValidation {
  if harness_refused {
    return {
      ok: false,
      error_code: Some("registration_harness_refused"),
      error_status: 409,
    }
  }
  if !space_matches ||
    !req_harness_matches ||
    !is_safe_int(selection_index) ||
    selection_index < 0.0 ||
    selection_index >= 32.0 {
    return {
      ok: false,
      error_code: Some("invalid_registration_launch"),
      error_status: 400,
    }
  }
  if has_use_runtime_default && !use_runtime_default_is_true {
    return {
      ok: false,
      error_code: Some("invalid_registration_launch"),
      error_status: 400,
    }
  }
  let use_default = has_use_runtime_default && use_runtime_default_is_true
  if (!has_req_model && !use_default) ||
    (use_default && (has_req_model || has_model_resource)) {
    return {
      ok: false,
      error_code: Some("invalid_registration_launch"),
      error_status: 400,
    }
  }
  if has_preferred_model && (!use_default || !preferred_model_valid) {
    return {
      ok: false,
      error_code: Some("invalid_registration_launch"),
      error_status: 400,
    }
  }
  if has_oneshot {
    return {
      ok: false,
      error_code: Some("invalid_registration_launch"),
      error_status: 400,
    }
  }
  { ok: true, error_code: None, error_status: 200 }
}

///|
#export_name("isBareSummonBurst")
pub fn is_bare_summon_burst(
  summon_text : String?,
  has_source_message_id : Bool,
  has_quota_retry : Bool,
  has_handoff_source : Bool,
  has_launch_conditions : Bool,
  body : String,
) -> Bool {
  match summon_text {
    None => false
    Some(st) =>
      st.length() > 0 &&
      has_source_message_id &&
      !has_quota_retry &&
      !has_handoff_source &&
      !has_launch_conditions &&
      trim_js(body) == trim_js(st)
  }
}

///|
#export_name("validateLaunchConditionsMatch")
pub fn validate_launch_conditions_match(
  has_options_error : Bool,
  use_runtime_default : Bool,
  has_tag_model : Bool,
  written_model_preferred : Bool,
  has_tag_repo : Bool,
  expected_repo_ref : String,
  workspace_ref : String?,
  has_tag_pwd : Bool,
  has_tag_machine : Bool,
  machine_ok : Bool,
  has_tag_harness : Bool,
  canonical_tag_harness : String,
  key_harness : String,
  tag_model : String,
  req_model : String,
  model_resource : String,
  has_tag_effort : Bool,
  tag_effort : String,
  req_effort : String,
  params_match : Bool,
) -> Bool {
  if has_options_error {
    return false
  }
  if use_runtime_default && has_tag_model && !written_model_preferred {
    return false
  }
  let ws = workspace_ref.unwrap_or("")
  if has_tag_repo && ws != expected_repo_ref {
    return false
  }
  if has_tag_pwd && workspace_ref is None {
    return false
  }
  if has_tag_machine && !machine_ok {
    return false
  }
  if has_tag_harness && canonical_tag_harness != key_harness {
    return false
  }
  if has_tag_model &&
    tag_model != req_model &&
    tag_model != model_resource &&
    !written_model_preferred {
    return false
  }
  if has_tag_effort && tag_effort != req_effort {
    return false
  }
  params_match
}

///|
#export_name("evaluateCommitIntentFence")
pub fn evaluate_commit_intent_fence(
  row_exists : Bool,
  same_run_id : Bool,
  same_request_digest : Bool,
  row_state : String,
  has_source : Bool,
  same_source_revision : Bool,
  same_source_body_hash : Bool,
) -> CommitFenceDecision {
  if !row_exists ||
    !same_run_id ||
    !same_request_digest ||
    row_state == "aborted" ||
    (has_source && (!same_source_revision || !same_source_body_hash)) {
    return { action: "changed" }
  }
  if row_state == "committed" {
    return { action: "reused" }
  }
  { action: "commit" }
}

///|
#export_name("evaluateRecoverIntentRow")
pub fn evaluate_recover_intent_row(
  same_channel : Bool,
  same_source_msg : Bool,
  same_selection_index : Bool,
  same_body_hash : Bool,
  state : String,
  valid_request_obj : Bool,
) -> RecoverIntentDecision {
  if !same_channel ||
    !same_source_msg ||
    !same_selection_index ||
    !same_body_hash {
    return { action: "idempotency_mismatch" }
  }
  if state == "aborted" {
    return { action: "aborted" }
  }
  if !valid_request_obj {
    return { action: "unavailable" }
  }
  { action: "ok" }
}

///|
#export_name("computeAllowedSummonSkipCountsJson")
pub fn compute_allowed_summon_skip_counts_json(
  allowed_texts : FixedArray[String],
  selected_texts : FixedArray[String],
) -> String {
  let allowed_counts : Map[String, Int] = Map([])
  for i = 0; i < allowed_texts.length(); i = i + 1 {
    let key = ascii_to_lower(trim_js(allowed_texts[i]))
    if key.length() > 0 {
      allowed_counts[key] = allowed_counts.get(key).unwrap_or(0) + 1
    }
  }
  let selected_counts : Map[String, Int] = Map([])
  for i = 0; i < selected_texts.length(); i = i + 1 {
    let key = ascii_to_lower(trim_js(selected_texts[i]))
    if key.length() > 0 {
      selected_counts[key] = selected_counts.get(key).unwrap_or(0) + 1
    }
  }
  let skip : Map[String, Json] = Map([])
  for key, count in selected_counts {
    let excess = count - allowed_counts.get(key).unwrap_or(0)
    if excess > 0 {
      skip[key] = Json::number(excess.to_double())
    }
  }
  json_stringify_obj(skip)
}

///|
#export_name("evaluateCandidateSignedOut")
pub fn evaluate_candidate_signed_out(
  harness_login : String,
  has_inventory_observed_ms : Bool,
  inventory_observed_ms : Double,
  has_signed_out_at_ms : Bool,
  signed_out_at_ms : Double,
  has_replied_at_ms : Bool,
  replied_at_ms : Double,
) -> Bool {
  if harness_login == "signed_out" {
    return !(has_replied_at_ms &&
    has_inventory_observed_ms &&
    replied_at_ms > inventory_observed_ms)
  }
  if harness_login == "signed_in" &&
    has_inventory_observed_ms &&
    (!has_signed_out_at_ms || inventory_observed_ms >= signed_out_at_ms) {
    return false
  }
  has_signed_out_at_ms &&
  !(has_replied_at_ms && replied_at_ms > signed_out_at_ms)
}

///|
#export_name("evaluateAccountBillingRefusal")
pub fn evaluate_account_billing_refusal(
  is_billing_refusal_row : Bool,
  has_replied_at_ms : Bool,
  replied_at_ms : Double,
  has_fact_observed_ms : Bool,
  fact_observed_ms : Double,
) -> Bool {
  is_billing_refusal_row &&
  !(has_replied_at_ms &&
  has_fact_observed_ms &&
  replied_at_ms > fact_observed_ms)
}

///|
#export_name("evaluateRoutableLaunchPlan")
pub fn evaluate_routable_launch_plan(
  daemon_count : Int,
  runtime_default_only : Bool,
  supports_optional_model : Bool,
  workspace_references : FixedArray[String],
  registered_workspace_ids : FixedArray[String],
  managed_workspace : Bool,
  supports_managed : Bool,
) -> RoutableLaunchPlan {
  if daemon_count != 1 {
    return { routable: false, workspace_references: [] }
  }
  if runtime_default_only && !supports_optional_model {
    return { routable: false, workspace_references: [] }
  }
  let reg_set = str_set_from_fixed(registered_workspace_ids)
  let kept : Array[String] = []
  for i = 0; i < workspace_references.length(); i = i + 1 {
    let r = workspace_references[i]
    if str_starts_with(r, "repo:") || reg_set.contains(r) {
      kept.push(r)
    }
  }
  if kept.length() == 0 && !(managed_workspace && supports_managed) {
    return { routable: false, workspace_references: [] }
  }
  { routable: true, workspace_references: fixed_from_array(kept) }
}

///|
#export_name("resolveHarnessUpdatePlatform")
pub fn resolve_harness_update_platform(platform : String) -> String? {
  if platform == "windows" || platform == "win32" {
    Some("windows")
  } else if platform == "macos" || platform == "darwin" || platform == "linux" {
    Some("unix")
  } else {
    None
  }
}

///|
#export_name("planReconnectingPartition")
pub fn plan_reconnecting_partition(
  offered_count : Int,
  waiting_count : Int,
  blocked_count : Int,
  dropped_other : Bool,
  all_blocked_offline : Bool,
) -> ReconnectingPartitionPlan {
  let ready_count = offered_count - waiting_count
  let filter_to_ready = ready_count > 0 && ready_count < offered_count
  let final_offered = if filter_to_ready { ready_count } else { offered_count }
  let final_blocked = if filter_to_ready {
    blocked_count + waiting_count
  } else {
    blocked_count
  }
  let offline_only = final_offered == 0 &&
    final_blocked > 0 &&
    !dropped_other &&
    all_blocked_offline
  { filter_to_ready, offline_only }
}

///|
#export_name("evaluateRecheckEditedByActor")
pub fn evaluate_recheck_edited_by_actor(
  targets_json : String,
  actor_user_id : String,
  body_hash : String,
  input_version : Double,
) -> Bool {
  let obj = match parse_json_obj(targets_json) {
    Some(m) => m
    None => return false
  }
  j_str_or(obj, "editorUserId", "") == actor_user_id &&
  j_str_or(obj, "bodyHash", "") == body_hash &&
  j_num(obj, "entityVersion") == Some(input_version)
}

///|
#export_name("buildMachineWorkspaceBatchJson")
pub fn build_machine_workspace_batch_json(candidates_json : String) -> String {
  let candidates = parse_json_arr(candidates_json).unwrap_or([])
  let order : Array[String] = []
  let owners : Map[String, String] = Map([])
  let machines : Map[String, String] = Map([])
  let refs_by_key : Map[String, Array[String]] = Map([])
  for item in candidates {
    match item {
      Object(m) => {
        let owner = j_str_or(m, "owner", "")
        let machine = j_str_or(m, "machine", "")
        let key = owner + "\u{0000}" + machine
        if !owners.contains(key) {
          owners[key] = owner
          machines[key] = machine
          refs_by_key[key] = []
          order.push(key)
        }
        let list = refs_by_key.get(key).unwrap()
        for r_item in j_arr(m, "refs").unwrap_or([]) {
          match r_item {
            String(r) =>
              if !array_str_contains(list, r) {
                list.push(r)
              }
            _ => ()
          }
        }
      }
      _ => ()
    }
  }
  let unique_machines : Array[Json] = []
  let workspace_requests : Array[Json] = []
  for key in order {
    let owner = owners.get(key).unwrap()
    let machine = machines.get(key).unwrap()
    let um : Map[String, Json] = Map([])
    um["owner"] = Json::string(owner)
    um["machine"] = Json::string(machine)
    unique_machines.push(Json::object(um))
    let refs = refs_by_key.get(key).unwrap()
    if refs.length() > 0 {
      let wr : Map[String, Json] = Map([])
      wr["owner"] = Json::string(owner)
      wr["machine"] = Json::string(machine)
      let r_arr : Array[Json] = []
      for r in refs {
        r_arr.push(Json::string(r))
      }
      wr["refs"] = Json::array(r_arr)
      workspace_requests.push(Json::object(wr))
    }
  }
  let res : Map[String, Json] = Map([])
  res["uniqueMachines"] = Json::array(unique_machines)
  res["workspaceRequests"] = Json::array(workspace_requests)
  json_stringify_obj(res)
}

///|
#export_name("buildDispatchedInferredConditionsJson")
pub fn build_dispatched_inferred_conditions_json(
  selection_index : Int,
  has_tag_harness : Bool,
  has_tag_machine : Bool,
  has_tag_effort : Bool,
  has_tag_repo : Bool,
  has_tag_pwd : Bool,
  harness : String,
  machine_id : String,
  machine_name : String?,
  resolved_model : String?,
  selected_effort : String?,
  workspace_repo : String?,
  workspace_cwd : String?,
) -> String? {
  let resolved_machine : String? = if !has_tag_machine {
    match machine_name {
      Some(mn) => if mn.length() > 0 { Some(mn) } else { Some(machine_id) }
      None => Some(machine_id)
    }
  } else {
    None
  }
  let resolved_effort : String? = if !has_tag_effort {
    match selected_effort {
      Some(e) => if e.length() > 0 { Some(e) } else { None }
      None => None
    }
  } else {
    None
  }
  let resolved_repo : String? = if !has_tag_repo && !has_tag_pwd {
    match workspace_repo {
      Some(r) => if r.length() > 0 { Some(r) } else { None }
      None => None
    }
  } else {
    None
  }
  let resolved_pwd : String? = if !has_tag_repo &&
    !has_tag_pwd &&
    resolved_repo is None {
    match workspace_cwd {
      Some(c) => if c.length() > 0 { Some(c) } else { None }
      None => None
    }
  } else {
    None
  }
  let has_inferred = (!has_tag_harness && harness.length() > 0) ||
    resolved_machine is Some(_) ||
    resolved_model is Some(_) ||
    resolved_effort is Some(_) ||
    resolved_repo is Some(_) ||
    resolved_pwd is Some(_)
  if !has_inferred {
    return None
  }
  let out : Map[String, Json] = Map([])
  out["selectionIndex"] = Json::number(selection_index.to_double())
  out["agent"] = Json::string(harness)
  match resolved_machine {
    Some(m) => out["machine"] = Json::string(m)
    None => ()
  }
  match resolved_model {
    Some(m) => if m.length() > 0 { out["model"] = Json::string(m) }
    None => ()
  }
  match resolved_effort {
    Some(e) => out["effort"] = Json::string(e)
    None => ()
  }
  match resolved_repo {
    Some(r) => out["repo"] = Json::string(r)
    None => ()
  }
  match resolved_pwd {
    Some(p) => out["pwd"] = Json::string(p)
    None => ()
  }
  Some(json_stringify_obj(out))
}

///|
#export_name("projectCandidateWorkspacesJson")
pub fn project_candidate_workspaces_json(
  workspace_references : FixedArray[String],
  valid_repo_refs : FixedArray[String],
  repo_descriptions_json : String,
  directories_json : String,
  machine_id : String,
) -> String {
  let valid_repos = str_set_from_fixed(valid_repo_refs)
  let descs = parse_json_obj(repo_descriptions_json).unwrap_or(Map([]))
  let out : Array[Json] = []
  for i = 0; i < workspace_references.length(); i = i + 1 {
    let r = workspace_references[i]
    if str_starts_with(r, "repo:") {
      let repo = slice_str(r, 5, r.length())
      if valid_repos.contains(repo) {
        let desc = match j_str(descs, repo) {
          Some(d) =>
            if d.length() > 0 { d } else { "Authorized registered repository" }
          None => "Authorized registered repository"
        }
        let w : Map[String, Json] = Map([])
        w["reference"] = Json::string(r)
        w["repo"] = Json::string(repo)
        w["description"] = Json::string(desc)
        w["machineId"] = Json::string(machine_id)
        out.push(Json::object(w))
      }
    }
  }
  for item in parse_json_arr(directories_json).unwrap_or([]) {
    match item {
      Object(row) => {
        let meta = j_obj(row, "metadata_json").unwrap_or(Map([]))
        let desc = match j_str(meta, "displayName") {
          Some(d) => slice_str(d, 0, 500)
          None => "Registered workspace"
        }
        let w : Map[String, Json] = Map([])
        w["reference"] = Json::string(j_str_or(row, "workspace_id", ""))
        w["canonicalCwd"] = Json::string(j_str_or(row, "canonical_cwd", ""))
        w["machineId"] = Json::string(machine_id)
        w["description"] = Json::string(desc)
        out.push(Json::object(w))
      }
      _ => ()
    }
  }
  json_stringify_arr(out)
}
