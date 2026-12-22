///|
fn first_non_empty_json_str(candidates : Array[Json?]) -> String? {
  for i = 0; i < candidates.length(); i = i + 1 {
    match candidates[i] {
      Some(String(s)) => {
        let t = trim_js(s)
        if t.length() > 0 {
          return Some(t)
        }
      }
      _ => ()
    }
  }
  None
}

///|
fn json_string_array_trimmed(j : Json?) -> Array[String] {
  let out : Array[String] = []
  match j {
    Some(Array(arr)) =>
      for i = 0; i < arr.length(); i = i + 1 {
        match arr[i] {
          String(s) => {
            let t = trim_js(s)
            if t.length() > 0 {
              out.push(t)
            }
          }
          _ => ()
        }
      }
    _ => ()
  }
  out
}

///|
fn json_obj_get_obj(m : Map[String, Json]?, key : String) -> Map[String, Json]? {
  match m {
    Some(obj) =>
      match obj.get(key) {
        Some(v) => json_as_plain_object(v)
        None => None
      }
    None => None
  }
}

///|
fn json_obj_get(m : Map[String, Json]?, key : String) -> Json? {
  match m {
    Some(obj) => obj.get(key)
    None => None
  }
}

///|
fn json_to_number_or_nan(j : Json?) -> Double {
  match j {
    Some(Number(n, ..)) => n
    Some(String(s)) => {
      let t = trim_js(s)
      if t.length() == 0 {
        return 0.0
      }
      let parsed : Json = @json.parse(t) catch { _ => Json::null() }
      match parsed {
        Number(n, ..) => n
        _ => 0.0 / 0.0
      }
    }
    Some(Null) => 0.0
    Some(True) => 1.0
    Some(False) => 0.0
    _ => 0.0 / 0.0
  }
}

///|
fn json_to_string_fallback(j : Json?, fallback : String) -> String {
  match j {
    None | Some(Null) => fallback
    Some(v) if json_is_sentinel_undefined(v) => fallback
    Some(String(s)) => s
    Some(Number(n, ..)) => n.to_string()
    Some(True) => "true"
    Some(False) => "false"
    _ => fallback
  }
}

///|
fn json_is_strict_true(j : Json?) -> Bool {
  match j {
    Some(True) => true
    _ => false
  }
}

///|
#export_name("parseReusableInstanceRowJson")
pub fn parse_reusable_instance_row_json(sentinel_json : String) -> String {
  let root = match json_unwrap_envelope(sentinel_json) {
    Some(v) => v
    None => return ""
  }
  let raw = match json_as_plain_object(root) {
    Some(m) => m
    None => return ""
  }
  let instance_id = match first_non_empty_json_str([raw.get("instance_id")]) {
    Some(v) => v
    None => return ""
  }
  let run_id = match first_non_empty_json_str([raw.get("run_id")]) {
    Some(v) => v
    None => return ""
  }
  let owner_user_id = match
    first_non_empty_json_str([raw.get("owner_user_id")]) {
    Some(v) => v
    None => return ""
  }
  let presentation = json_obj_get_obj(Some(raw), "presentation_json")
  let metadata = json_obj_get_obj(Some(raw), "metadata_json")
  let launch_conditions = json_obj_get_obj(metadata, "launchConditions")
  let routing_decision = json_obj_get_obj(metadata, "routingDecision")
  let routing_parameters = json_obj_get_obj(routing_decision, "parameters")
  let routing_selections = json_obj_get_obj(routing_parameters, "selections")
  let requested = json_obj_get_obj(Some(raw), "requested_json")
  let requested_workspaces = json_string_array_trimmed(
    json_obj_get(requested, "workspaces"),
  )
  let requested_models = json_string_array_trimmed(
    json_obj_get(requested, "models"),
  )
  let checked_out_repos = json_string_array_trimmed(
    json_obj_get(metadata, "checkedOutRepos"),
  )
  let harness = first_non_empty_json_str([
    raw.get("harness"),
    json_obj_get(metadata, "harness"),
  ])
  let agent_name = match
    first_non_empty_json_str([
      raw.get("display_name"),
      json_obj_get(metadata, "agentName"),
      match harness {
        Some(h) => Some(Json::string(h))
        None => None
      },
    ]) {
    Some(v) => v
    None => instance_id
  }
  let machine_id = first_non_empty_json_str([
    raw.get("machine_id"),
    raw.get("workspace_machine_id"),
  ])
  let workspace_ref : Json? = match json_obj_get(requested, "workspaceReference") {
    Some(String(s)) if str_starts_with(s, "repo:") => Some(Json::string(s))
    _ => None
  }
  let mut first_repo_ws : Json? = None
  for i = 0; i < requested_workspaces.length(); i = i + 1 {
    if str_starts_with(requested_workspaces[i], "repo:") {
      first_repo_ws = Some(Json::string(requested_workspaces[i]))
      break
    }
  }
  let last_checked_out : Json? = if checked_out_repos.length() > 0 {
    Some(Json::string(checked_out_repos[checked_out_repos.length() - 1]))
  } else {
    None
  }
  let repo = first_non_empty_json_str([
    json_obj_get(presentation, "repository"),
    json_obj_get(presentation, "repo"),
    json_obj_get(metadata, "remoteRepo"),
    json_obj_get(metadata, "checkoutRepo"),
    last_checked_out,
    json_obj_get(metadata, "repo"),
    json_obj_get(launch_conditions, "repo"),
    json_obj_get(requested, "repo"),
    workspace_ref,
    first_repo_ws,
  ])
  let first_req_model : Json? = if requested_models.length() > 0 {
    Some(Json::string(requested_models[0]))
  } else {
    None
  }
  let model = first_non_empty_json_str([
    json_obj_get(presentation, "model"),
    json_obj_get(metadata, "wakeRuntimeModel"),
    json_obj_get(metadata, "preferredRuntimeModel"),
    json_obj_get(metadata, "requestedRuntimeModel"),
    json_obj_get(metadata, "modelResource"),
    json_obj_get(metadata, "model"),
    json_obj_get(launch_conditions, "model"),
    json_obj_get(requested, "model"),
    first_req_model,
  ])
  let effort = first_non_empty_json_str([
    json_obj_get(presentation, "effort"),
    json_obj_get(metadata, "wakeRuntimeEffort"),
    json_obj_get(routing_selections, "effort"),
    json_obj_get(metadata, "effort"),
    json_obj_get(launch_conditions, "effort"),
    json_obj_get(requested, "effort"),
  ])
  let cid_raw = json_to_number_or_nan(raw.get("channel_instance_id"))
  let channel_instance_id = if is_safe_int_double(cid_raw) && cid_raw > 0.0 {
    cid_raw
  } else {
    1.0
  }
  let updated_raw = json_to_number_or_nan(raw.get("updated_at_ms"))
  let updated_at_ms = if is_finite_double(updated_raw) {
    updated_raw
  } else {
    0.0
  }
  let last_completed_ms : Json = match raw.get("last_completed_ms") {
    None | Some(Null) => Json::null()
    Some(v) if json_is_sentinel_undefined(v) => Json::null()
    Some(v) => {
      let n = json_to_number_or_nan(Some(v))
      if is_finite_double(n) { Json::number(n) } else { Json::null() }
    }
  }
  let out : Map[String, Json] = Map([])
  out["instanceId"] = Json::string(instance_id)
  out["runId"] = Json::string(run_id)
  out["channelInstanceId"] = Json::number(channel_instance_id)
  out["instanceStatus"] = Json::string(
    json_to_string_fallback(raw.get("instance_status"), "offline"),
  )
  out["restState"] = match first_non_empty_json_str([raw.get("rest_state")]) {
    Some(s) => Json::string(s)
    None => Json::null()
  }
  out["updatedAtMs"] = Json::number(updated_at_ms)
  out["ownerUserId"] = Json::string(owner_user_id)
  out["machineId"] = match machine_id {
    Some(s) => Json::string(s)
    None => Json::null()
  }
  out["harness"] = match harness {
    Some(s) => Json::string(s)
    None => Json::null()
  }
  out["agentName"] = Json::string(agent_name)
  out["workspaceCanonicalCwd"] = match
    first_non_empty_json_str([raw.get("workspace_canonical_cwd")]) {
    Some(s) => Json::string(s)
    None => Json::null()
  }
  out["repo"] = match repo {
    Some(s) => Json::string(s)
    None => Json::null()
  }
  if checked_out_repos.length() > 0 {
    let arr : Array[Json] = []
    for i = 0; i < checked_out_repos.length(); i = i + 1 {
      arr.push(Json::string(checked_out_repos[i]))
    }
    out["checkedOutRepos"] = Json::array(arr)
  }
  out["model"] = match model {
    Some(s) => Json::string(s)
    None => Json::null()
  }
  out["effort"] = match effort {
    Some(s) => Json::string(s)
    None => Json::null()
  }
  out["bindingSpaceId"] = match
    first_non_empty_json_str([raw.get("binding_space_id")]) {
    Some(s) => Json::string(s)
    None => Json::null()
  }
  out["grantState"] = match first_non_empty_json_str([raw.get("grant_state")]) {
    Some(s) => Json::string(s)
    None => Json::null()
  }
  out["policyState"] = match
    first_non_empty_json_str([raw.get("policy_state")]) {
    Some(s) => Json::string(s)
    None => Json::null()
  }
  out["ownerIsMember"] = Json::boolean(
    json_is_strict_true(raw.get("owner_is_member")),
  )
  out["callerMayLaunch"] = Json::boolean(
    json_is_strict_true(raw.get("caller_may_launch")),
  )
  out["executionFenceValid"] = Json::boolean(
    json_is_strict_true(raw.get("execution_fence_valid")),
  )
  out["hasActiveExec"] = Json::boolean(
    json_is_strict_true(raw.get("has_active_exec")),
  )
  out["lastCompletedMs"] = last_completed_ms
  out["isLiveEligible"] = Json::boolean(
    json_is_strict_true(raw.get("is_live_eligible")),
  )
  out["isRestingEligible"] = Json::boolean(
    json_is_strict_true(raw.get("is_resting_eligible")),
  )
  Json::object(out).stringify()
}

///|
pub(all) struct ReusableCandidateInput {
  index : Int
  excluded : Bool
  binding_space_id : String?
  owner_is_member : Bool
  caller_may_launch : Bool
  grant_state : String?
  policy_state : String?
  execution_fence_valid : Bool
  owner_user_id : String
  machine_id : String?
  canonical_harness : String?
  machine_tag_matches : Bool
  normalized_repo : String?
  normalized_checked_out_repos : FixedArray[String]
  workspace_canonical_cwd : String?
  model : String?
  effort : String?
  instance_status : String
  has_active_exec : Bool
  is_live_eligible : Bool
  is_resting_eligible : Bool
  resting_machine_online : Bool
  has_last_completed_ms : Bool
  last_completed_ms : Double
  updated_at_ms : Double
  channel_instance_id : Int
}

///|
pub(all) struct ReusableSelectionResult {
  found : Bool
  selected_index : Int
  mode : String
}

///|
#export_name("selectReusableChannelInstanceCandidate")
pub fn select_reusable_channel_instance_candidate(
  candidates : FixedArray[ReusableCandidateInput],
  policy_is_any : Bool,
  space_id : String?,
  target_owner_user_id : String?,
  target_machine_id : String?,
  target_harness : String?,
  has_tag_machine : Bool,
  requested_repo : String?,
  requested_pwd : String?,
  requested_model : String?,
  requested_effort : String?,
) -> ReusableSelectionResult {
  let norm_pwd = match requested_pwd {
    Some(p) => {
      let t = trim_js(p)
      if t.length() > 0 { Some(t) } else { None }
    }
    None => None
  }
  let norm_model = match requested_model {
    Some(m) => {
      let t = ascii_to_lower(trim_js(m))
      if t.length() > 0 { Some(t) } else { None }
    }
    None => None
  }
  let norm_effort = match requested_effort {
    Some(e) => {
      let t = ascii_to_lower(trim_js(e))
      if t.length() > 0 { Some(t) } else { None }
    }
    None => None
  }

  let mut best_found = false
  let mut best_rank = 99
  let mut best_done = -1.0
  let mut best_updated = 0.0
  let mut best_cid = 0
  let mut best_index = -1
  let mut best_mode = ""

  for i = 0; i < candidates.length(); i = i + 1 {
    let row = candidates[i]
    if row.excluded {
      continue
    }
    let bsid = match row.binding_space_id {
      Some(s) if s.length() > 0 => s
      _ => continue
    }
    match space_id {
      Some(sid) if sid.length() > 0 && bsid != sid => continue
      _ => ()
    }
    if !row.owner_is_member ||
      !row.caller_may_launch ||
      !row.execution_fence_valid {
      continue
    }
    match row.grant_state {
      Some("active") => ()
      _ => continue
    }
    match row.policy_state {
      Some("enabled") => ()
      _ => continue
    }
    match target_owner_user_id {
      Some(o) if o.length() > 0 && row.owner_user_id != o => continue
      _ => ()
    }
    match target_machine_id {
      Some(m) if m.length() > 0 =>
        match row.machine_id {
          Some(rm) if rm == m => ()
          _ => continue
        }
      _ => ()
    }
    match target_harness {
      Some(th) if th.length() > 0 =>
        match row.canonical_harness {
          Some(rh) if rh == th => ()
          _ => continue
        }
      _ => ()
    }
    if has_tag_machine && !row.machine_tag_matches {
      continue
    }
    match requested_repo {
      Some(rr) if rr.length() > 0 => {
        let primary_ok = match row.normalized_repo {
          Some(r) => r == rr
          None => false
        }
        let mut checked_ok = false
        if !primary_ok {
          for j = 0; j < row.normalized_checked_out_repos.length(); j = j + 1 {
            if row.normalized_checked_out_repos[j] == rr {
              checked_ok = true
              break
            }
          }
        }
        if !primary_ok && !checked_ok {
          continue
        }
      }
      _ => ()
    }
    match norm_pwd {
      Some(p) =>
        match row.workspace_canonical_cwd {
          Some(cwd) if cwd == p => ()
          _ => continue
        }
      None => ()
    }
    match norm_model {
      Some(m) =>
        match row.model {
          Some(rm) if ascii_to_lower(trim_js(rm)) == m => ()
          _ => continue
        }
      None => ()
    }
    match norm_effort {
      Some(e) =>
        match row.effort {
          Some(re) if ascii_to_lower(trim_js(re)) == e => ()
          _ => continue
        }
      None => ()
    }

    let is_live_idle = row.is_live_eligible &&
      (row.instance_status == "online" || row.instance_status == "idle") &&
      !row.has_active_exec
    let is_resting = row.is_resting_eligible && row.resting_machine_online
    let is_live_busy = row.is_live_eligible && !is_live_idle

    let (eligible, rank, mode) = if is_live_idle {
      (true, 0, "live")
    } else if is_resting {
      (true, 1, "resting")
    } else if policy_is_any && is_live_busy {
      (true, 2, "live")
    } else {
      (false, 99, "")
    }
    if !eligible {
      continue
    }
    let done = if row.has_last_completed_ms {
      row.last_completed_ms
    } else {
      -1.0
    }
    let better = if !best_found {
      true
    } else if rank != best_rank {
      rank < best_rank
    } else if done != best_done {
      done > best_done
    } else if row.updated_at_ms != best_updated {
      row.updated_at_ms > best_updated
    } else {
      row.channel_instance_id > best_cid
    }
    if better {
      best_found = true
      best_rank = rank
      best_done = done
      best_updated = row.updated_at_ms
      best_cid = row.channel_instance_id
      best_index = row.index
      best_mode = mode
    }
  }
  { found: best_found, selected_index: best_index, mode: best_mode }
}
