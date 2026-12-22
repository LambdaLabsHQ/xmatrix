///|
fn is_valid_managed_ws_key(s : String) -> Bool {
  let len = s.length()
  if len < 1 || len > 128 {
    return false
  }
  for i = 0; i < len; i = i + 1 {
    let c = s.code_unit_at(i).to_int()
    if !is_ident_char(c) && c != 0x3A {
      return false
    }
  }
  true
}

///|
fn validate_reborn_text(
  v : Json?,
  code : String,
) -> Result[String, JsonGateResult] {
  match v {
    Some(String(s)) =>
      if s.length() == 0 || s != trim_js(s) || s.length() > 300 {
        Err(jgate_err(code, 400, code))
      } else {
        Ok(s)
      }
    _ => Err(jgate_err(code, 400, code))
  }
}

///|
#export_name("validateRebornBoundedText")
pub fn validate_reborn_bounded_text(
  value : String?,
  code : String,
) -> GateError {
  match value {
    Some(s) =>
      if s.length() > 0 && s == trim_js(s) && s.length() <= 300 {
        gate_ok()
      } else {
        gate_err(code, 400, code)
      }
    None => gate_err(code, 400, code)
  }
}

///|
#export_name("validateRetainedRepoPoolJson")
pub fn validate_retained_repo_pool_json(metadata_json : String) -> JsonGateResult {
  let metadata = match parse_json_obj(metadata_json) {
    Some(m) => m
    None => return jgate_ok("null")
  }
  match metadata.get("repoPool") {
    None => jgate_ok("null")
    Some(Object(pool)) => {
      for k, _ in pool {
        if k != "repoIdentity" && k != "repoKeyId" && k != "slotId" {
          return jgate_err("registration_reborn_repo_pool_invalid", 409, "registration_reborn_repo_pool_invalid")
        }
      }
      let repo_identity = match json_get_str(pool, "repoIdentity") {
        Some(s) => s
        None =>
          return jgate_err("registration_reborn_repo_pool_invalid", 409, "registration_reborn_repo_pool_invalid")
      }
      let trimmed = trim_js(repo_identity)
      let repo_key_id = json_get_str(pool, "repoKeyId").unwrap_or("")
      let slot_id = json_get_str(pool, "slotId").unwrap_or("")
      if trimmed.length() == 0 ||
        repo_identity.length() > 1000 ||
        has_control_char(repo_identity) ||
        !is_hex_lower_n(repo_key_id, 64) ||
        !is_hex_lower_n(slot_id, 32) {
        return jgate_err("registration_reborn_repo_pool_invalid", 409, "registration_reborn_repo_pool_invalid")
      }
      let out : Map[String, Json] = Map([])
      out["repoIdentity"] = jstr(trimmed)
      out["repoKeyId"] = jstr(repo_key_id)
      out["slotId"] = jstr(slot_id)
      jgate_ok(jobj(out).stringify())
    }
    Some(_) =>
      jgate_err("registration_reborn_repo_pool_invalid", 409, "registration_reborn_repo_pool_invalid")
  }
}

///|
#export_name("validateContinuationInputJson")
pub fn validate_continuation_input_json(raw_json : String) -> JsonGateResult {
  let raw = match parse_json_obj(raw_json) {
    Some(m) => m
    None => return jgate_err("invalid_registration_reborn", 400, "invalid_registration_reborn")
  }
  match raw.get("preferredRuntimeModel") {
    None => ()
    Some(String(p)) =>
      if p != trim_js(p) || p.length() > 160 || has_control_char(p) {
        return jgate_err("invalid_registration_reborn", 400, "invalid_registration_reborn")
      }
    Some(_) =>
      return jgate_err("invalid_registration_reborn", 400, "invalid_registration_reborn")
  }
  let command_id = match validate_reborn_text(raw.get("commandId"), "invalid_registration_reborn") {
    Ok(s) => s
    Err(e) => return e
  }
  let actor_user_id = match validate_reborn_text(raw.get("actorUserId"), "invalid_registration_reborn") {
    Ok(s) => s
    Err(e) => return e
  }
  let channel_id = match validate_reborn_text(raw.get("channelId"), "invalid_registration_reborn") {
    Ok(s) => s
    Err(e) => return e
  }
  let source_message_id = match validate_reborn_text(raw.get("sourceMessageId"), "invalid_registration_reborn") {
    Ok(s) => s
    Err(e) => return e
  }
  let source_instance_id = match validate_reborn_text(raw.get("sourceInstanceId"), "invalid_registration_reborn") {
    Ok(s) => s
    Err(e) => return e
  }
  let out : Map[String, Json] = Map([])
  out["commandId"] = jstr(command_id)
  out["actorUserId"] = jstr(actor_user_id)
  out["channelId"] = jstr(channel_id)
  out["sourceMessageId"] = jstr(source_message_id)
  out["sourceInstanceId"] = jstr(source_instance_id)
  match raw.get("declarationRequestId") {
    None => ()
    Some(v) =>
      match validate_reborn_text(Some(v), "invalid_registration_reborn") {
        Ok(s) => out["declarationRequestId"] = jstr(s)
        Err(e) => return e
      }
  }
  match json_get_str(raw, "sourceMention") {
    Some(s) => out["sourceMention"] = jstr(s)
    None => ()
  }
  let prompt = match json_get_str(raw, "prompt") {
    Some(s) => slice_str(s, 0, 65536)
    None => ""
  }
  out["prompt"] = jstr(prompt)
  match raw.get("quotaRetry") {
    Some(Null) | None => ()
    Some(qr) => out["quotaRetry"] = qr
  }
  match json_get_str(raw, "preferredRuntimeModel") {
    Some(p) => out["preferredRuntimeModel"] = jstr(p)
    None => ()
  }
  jgate_ok(jobj(out).stringify())
}

///|
#export_name("autoHandoffSuccessorOrderJson")
pub fn auto_handoff_successor_order_json(candidates_json : String) -> FixedArray[String] {
  let candidates = parse_json_arr(candidates_json).unwrap_or([])
  let filtered : Array[(String, Double)] = []
  for item in candidates {
    let m = match item {
      Object(o) => o
      _ => continue
    }
    if json_get_bool(m, "sharesSourcePool") {
      continue
    }
    let pace = json_get_num(m, "quotaPace").unwrap_or(1.0)
    if pace > 0.0 {
      filtered.push((json_as_str(m.get("harness")), pace))
    }
  }
  filtered.sort_by(fn(a, b) {
    if b.1 > a.1 {
      1
    } else if b.1 < a.1 {
      -1
    } else if a.0 < b.0 {
      -1
    } else if a.0 > b.0 {
      1
    } else {
      0
    }
  })
  FixedArray::from_array(filtered.map(fn(p) { p.0 }))
}

///|
#export_name("validateHandoffPreconditions")
pub fn validate_handoff_preconditions(
  same_harness : Bool,
  routed_as : String?,
) -> GateError {
  if same_harness {
    return gate_err("handoff_same_agent", 409, "handoff_same_agent")
  }
  match routed_as {
    Some(r) =>
      if str_starts_with(r, "management_") || r == "direct_conversation" {
        return gate_err(
          "handoff_source_not_transferable",
          409,
          "handoff_source_not_transferable",
        )
      }
    None => ()
  }
  gate_ok()
}

///|
#export_name("validateManagedWorkspaceRoute")
pub fn validate_managed_workspace_route(
  managed_key : String,
  canonical_cwd : String?,
) -> GateError {
  let expected_cwd = ".xmatrix-management/" + managed_key
  if !is_valid_managed_ws_key(managed_key) || canonical_cwd != Some(expected_cwd) {
    gate_err("reborn_source_changed", 409, "reborn_source_changed")
  } else {
    gate_ok()
  }
}

///|
#export_name("planResumeModelSelectionJson")
pub fn plan_resume_model_selection_json(
  use_runtime_default : Bool,
  requested_runtime_model : String?,
  model_resource : String?,
  preferred_runtime_model : String?,
  original_runtime_model : String?,
  switched : String?,
  returning : Bool,
  model_aliases_json : String,
  has_managed : Bool,
  managed_key : String?,
  source_managed_key : String?,
  source_canonical_cwd : String?,
  has_remote_repo : Bool,
) -> JsonGateResult {
  let declared = if use_runtime_default {
    ""
  } else {
    requested_runtime_model.unwrap_or("")
  }
  if declared.length() > 0 && switched == Some("") {
    return jgate_err("registration_model_unavailable", 409, "registration_model_unavailable")
  }
  let aliases = parse_json_obj(model_aliases_json).unwrap_or(Map([]))
  let model = match switched {
    Some(sw) =>
      if declared.length() > 0 && sw.length() > 0 {
        json_get_str(aliases, sw).unwrap_or(sw)
      } else {
        declared
      }
    None => declared
  }
  let resolved_model_resource : String? = if model.length() > 0 {
    match switched {
      Some(sw) =>
        if declared.length() > 0 && sw.length() > 0 {
          Some(sw)
        } else {
          match model_resource {
            Some(mr) => Some(mr)
            None => Some(model)
          }
        }
      None =>
        match model_resource {
          Some(mr) => Some(mr)
          None => Some(model)
        }
    }
  } else {
    None
  }
  let resolved_preferred : String? = if model.length() > 0 {
    None
  } else {
    match switched {
      None => preferred_runtime_model
      Some(sw) => if sw.length() > 0 { Some(sw) } else { None }
    }
  }
  let moved : String? = match switched {
    None => original_runtime_model
    Some(_) =>
      if returning {
        None
      } else {
        match original_runtime_model {
          Some(orig) => Some(orig)
          None =>
            if declared.length() > 0 {
              match model_resource {
                Some(mr) => Some(mr)
                None => Some(declared)
              }
            } else {
              Some(preferred_runtime_model.unwrap_or(""))
            }
        }
      }
  }
  let resolved_original : String? = if moved == switched { None } else { moved }
  if has_managed {
    let mk = managed_key.unwrap_or("")
    if source_managed_key != Some(mk) ||
      source_canonical_cwd != Some(".xmatrix-management/" + mk) ||
      has_remote_repo {
      return jgate_err("reborn_source_changed", 409, "reborn_source_changed")
    }
  }
  let out : Map[String, Json] = Map([])
  out["model"] = jstr(model)
  match resolved_model_resource {
    Some(v) => out["modelResource"] = jstr(v)
    None => ()
  }
  match resolved_preferred {
    Some(v) => out["preferredRuntimeModel"] = jstr(v)
    None => ()
  }
  match resolved_original {
    Some(v) => out["originalRuntimeModel"] = jstr(v)
    None => ()
  }
  jgate_ok(jobj(out).stringify())
}

///|
#export_name("buildContinuationSpawnWorkspaceJson")
pub fn build_continuation_spawn_workspace_json(
  source_json : String,
  owner_user_id : String,
  machine_id : String,
  host_id : String,
  has_managed : Bool,
  managed_key : String?,
  workspace_display_name : String?,
  at : String,
) -> String {
  let source = parse_json_obj(source_json).unwrap_or(Map([]))
  let out : Map[String, Json] = Map([])
  let ws : Map[String, Json] = Map([])
  ws["ownerUserId"] = jstr(owner_user_id)
  ws["machineId"] = jstr(machine_id)
  if host_id.length() > 0 {
    ws["hostname"] = jstr(host_id)
  }
  ws["hostId"] = jstr(host_id)
  ws["visibility"] = jstr("private")
  ws["createdAt"] = jstr(at)
  ws["updatedAt"] = jstr(at)
  ws["lastSeenAt"] = jstr(at)
  if has_managed {
    let mk = managed_key.unwrap_or("")
    out["managementSpaceId"] = jstr(mk)
    ws["managedKey"] = jstr(mk)
    match source.get("canonicalCwd") {
      Some(v) => ws["canonicalCwd"] = v
      None => ()
    }
    ws["displayName"] = jstr("xMatrix")
    let meta : Map[String, Json] = Map([])
    meta["managedWorkspaceKey"] = jstr(mk)
    meta["syntheticManagedWorkspace"] = jbool(true)
    ws["metadata"] = jobj(meta)
    out["workspace"] = jobj(ws)
    return jobj(out).stringify()
  }
  match json_is_truthy_str(source.get("remoteRepo")) {
    Some(repo) => {
      out["remoteRepo"] = jstr(repo)
      out["runWorktree"] = jbool(true)
      match json_get_obj(source, "repoPool") {
        Some(pool) =>
          for k, v in pool {
            out[k] = v
          }
        None => ()
      }
      let mk = json_as_str(source.get("managedWorkspaceKey"))
      match source.get("managedWorkspaceKey") {
        Some(v) => ws["managedKey"] = v
        None => ()
      }
      ws["canonicalCwd"] = jstr(".xmatrix-management/" + mk)
      ws["displayName"] = jstr(repo)
    }
    None => {
      match source.get("canonicalCwd") {
        Some(v) => ws["canonicalCwd"] = v
        None => ()
      }
      ws["displayName"] = jstr(workspace_display_name.unwrap_or("Workspace"))
    }
  }
  out["workspace"] = jobj(ws)
  jobj(out).stringify()
}

///|
#export_name("projectPredecessorRowJson")
pub fn project_predecessor_row_json(
  row_json : String,
  placement_space_id : String,
  channel_id : String,
  instance_id : String,
) -> JsonGateResult {
  let row = match parse_json_obj(row_json) {
    Some(m) => m
    None => return jgate_err("instance_not_found", 404, "instance_not_found")
  }
  let b_space = json_as_str(row.get("b_space"))
  if b_space != placement_space_id {
    return jgate_err("registration_reborn_unregistered", 409, "registration_reborn_unregistered")
  }
  let metadata = json_get_obj(row, "metadata_json").unwrap_or(Map([]))
  let pool_res = validate_retained_repo_pool_json(jobj(metadata).stringify())
  if !pool_res.ok {
    return pool_res
  }
  let key : Map[String, Json] = Map([])
  key["spaceId"] = jstr(b_space)
  key["ownerUserId"] = jstr(json_as_str(row.get("b_owner")))
  key["machineId"] = jstr(json_as_str(row.get("b_machine")))
  key["harness"] = jstr(json_as_str(row.get("b_harness")))
  let owner_user_id = json_as_str(row.get("owner_user_id"))
  let resume_session_key = match json_get_str(metadata, "resumeSessionKey") {
    Some(s) => s
    None => "resume:" + owner_user_id + ":" + channel_id + ":" + instance_id
  }
  let use_default = json_get_bool(metadata, "useRuntimeDefaultModel")
  let out : Map[String, Json] = Map([])
  out["key"] = jobj(key)
  out["runId"] = jstr(json_as_str(row.get("run_id")))
  out["channelInstanceId"] = jnum(json_as_num(row.get("channel_instance_id")).unwrap_or(0.0))
  out["resumeSessionKey"] = jstr(resume_session_key)
  match json_is_truthy_str(row.get("workspace_canonical_cwd")) {
    Some(s) => out["canonicalCwd"] = jstr(s)
    None => ()
  }
  match json_get_nonempty_trimmed(row, "instance_model") {
    Some(_) => out["instanceModel"] = jstr(json_get_str(row, "instance_model").unwrap_or(""))
    None => ()
  }
  match row.get("instance_models") {
    Some(v) => out["instanceModels"] = v
    None => ()
  }
  out["useRuntimeDefaultModel"] = jbool(use_default)
  match json_get_str(metadata, "requestedRuntimeModel") {
    Some(s) => out["requestedRuntimeModel"] = jstr(s)
    None => ()
  }
  if use_default {
    match json_get_str(metadata, "preferredRuntimeModel") {
      Some(s) => out["preferredRuntimeModel"] = jstr(s)
      None => ()
    }
  }
  match json_get_str(metadata, "originalRuntimeModel") {
    Some(s) => out["originalRuntimeModel"] = jstr(s)
    None => ()
  }
  match json_is_truthy_str(metadata.get("wakeRuntimeModel")) {
    Some(s) => out["wakeRuntimeModel"] = jstr(s)
    None => ()
  }
  match json_is_truthy_str(metadata.get("wakeRuntimeEffort")) {
    Some(s) => out["wakeRuntimeEffort"] = jstr(s)
    None => ()
  }
  match json_get_str(metadata, "modelResource") {
    Some(s) => out["modelResource"] = jstr(s)
    None => ()
  }
  match json_get_str(metadata, "hostname") {
    Some(s) => out["hostname"] = jstr(s)
    None => ()
  }
  match json_get_str(metadata, "hostId") {
    Some(s) => out["hostId"] = jstr(s)
    None => ()
  }
  match json_get_str(metadata, "managedWorkspaceKey") {
    Some(s) => out["managedWorkspaceKey"] = jstr(s)
    None => ()
  }
  let checked_out : Array[Json] = []
  match json_get_arr(metadata, "checkedOutRepos") {
    Some(arr) =>
      for entry in arr {
        if checked_out.length() >= 32 {
          break
        }
        match entry {
          String(s) =>
            if trim_js(s).length() > 0 && s.length() <= 300 {
              checked_out.push(jstr(s))
            }
          _ => ()
        }
      }
    None => ()
  }
  out["checkedOutRepos"] = jarr(checked_out)
  match json_get_str(metadata, "remoteRepo") {
    Some(s) => out["remoteRepo"] = jstr(s)
    None => ()
  }
  match json_get_str(metadata, "routedAs") {
    Some(s) => out["routedAs"] = jstr(s)
    None => ()
  }
  match json_get_str(metadata, "agentName") {
    Some(s) => out["agentName"] = jstr(s)
    None => ()
  }
  let handed_off = metadata.contains("instanceHandoff") || metadata.contains("instanceDeletion")
  out["handedOff"] = jbool(handed_off)
  match json_get_obj(metadata, "instanceHandoff") {
    Some(ih) =>
      match json_get_str(ih, "successorInstanceId") {
        Some(s) => out["handoffSuccessorInstanceId"] = jstr(s)
        None => ()
      }
    None => ()
  }
  if pool_res.json != "null" {
    match parse_json_obj(pool_res.json) {
      Some(p) => out["repoPool"] = jobj(p)
      None => ()
    }
  }
  jgate_ok(jobj(out).stringify())
}

///|
#export_name("classifySwitchTargetState")
pub fn classify_switch_target_state(
  run_status : String,
  rest_state : String?,
) -> String {
  if run_status == "starting" {
    "starting"
  } else if run_status == "running" || run_status == "stopping" {
    "running"
  } else if rest_state == Some("sleeping") || rest_state == Some("interrupted") {
    "asleep"
  } else {
    "stopped"
  }
}

///|
#export_name("validateWakeEffortValue")
pub fn validate_wake_effort_value(effort : String) -> GateError {
  let trimmed = trim_js(effort)
  if trimmed.length() == 0 || trimmed.length() > 80 || has_control_char(trimmed) {
    gate_err("invalid_registration_reborn", 400, "invalid_registration_reborn")
  } else {
    gate_ok()
  }
}

///|
#export_name("parsePendingSwitchReceiptJson")
pub fn parse_pending_switch_receipt_json(
  entry_json : String,
  fallback_selected : String,
) -> String? {
  let entry = match parse_json_obj(entry_json) {
    Some(m) => m
    None => return None
  }
  let source_msg = match json_get_str(entry, "sourceMessageId") {
    Some(s) => s
    None => return None
  }
  let target = match json_get_str(entry, "target") {
    Some(s) => s
    None => return None
  }
  let kind = if json_get_str(entry, "kind") == Some("effort") {
    "effort"
  } else {
    "model"
  }
  let selected = json_get_str(entry, "selected").unwrap_or(fallback_selected)
  let out : Map[String, Json] = Map([])
  out["sourceMessageId"] = jstr(source_msg)
  out["target"] = jstr(target)
  out["kind"] = jstr(kind)
  out["selected"] = jstr(selected)
  match json_get_str(entry, "previousValue") {
    Some(pv) => out["previousValue"] = jstr(pv)
    None => ()
  }
  Some(jobj(out).stringify())
}

///|
#export_name("isCandidateSignedOut")
pub fn is_candidate_signed_out(
  harness_login : String?,
  run_signed_out : Bool,
  has_run_signed_out_ms : Bool,
  run_signed_out_ms : Double,
  has_item_observed_ms : Bool,
  item_observed_ms : Double,
) -> Bool {
  let signed_in_after_failure = harness_login == Some("signed_in") &&
    has_item_observed_ms &&
    (!has_run_signed_out_ms || item_observed_ms >= run_signed_out_ms)
  harness_login == Some("signed_out") || (run_signed_out && !signed_in_after_failure)
}

///|
#export_name("buildWakeRefusedIdentityJson")
pub fn build_wake_refused_identity_json(
  ordinal : Double,
  display_name : String?,
  harness : String?,
  agent_name : String?,
  instance_id : String,
) -> String {
  let out : Map[String, Json] = Map([])
  if is_safe_int(ordinal) && ordinal > 0.0 {
    out["channelInstanceId"] = jnum(ordinal)
  }
  let raw_names : Array[String] = []
  for opt in [display_name, harness, agent_name, Some(instance_id)] {
    match opt {
      Some(s) => if trim_js(s).length() > 0 { raw_names.push(s) }
      None => ()
    }
  }
  let names = dedupe_preserve_order(raw_names)
  if names.length() > 0 {
    out["names"] = jarr(names.map(jstr))
  }
  jobj(out).stringify()
}

///|
#export_name("buildActivePendingChoiceJson")
pub fn build_active_pending_choice_json(
  kind : String,
  selected : String,
  source_message_id : String?,
  has_receipt : Bool,
  switch_request_id : String?,
  receipt_source_msg_id : String?,
  receipt_target : String?,
  receipt_previous_value : String?,
) -> String? {
  let sel = slice_str(trim_js(selected), 0, 160)
  if sel.length() == 0 || has_control_char(sel) {
    return None
  }
  let choice : Map[String, Json] = Map([])
  if kind == "model" {
    choice["wakeRuntimeModel"] = jstr(sel)
    match source_message_id {
      Some(s) =>
        if s.length() > 0 {
          choice["wakeRuntimeModelSource"] = jstr(slice_str(s, 0, 200))
        }
      None => ()
    }
  } else {
    choice["wakeRuntimeEffort"] = jstr(sel)
  }
  let out : Map[String, Json] = Map([])
  out["choice"] = jobj(choice)
  if has_receipt {
    let req_id = slice_str(switch_request_id.unwrap_or(""), 0, 200)
    let entry : Map[String, Json] = Map([])
    entry["sourceMessageId"] = jstr(slice_str(receipt_source_msg_id.unwrap_or(""), 0, 200))
    entry["target"] = jstr(slice_str(receipt_target.unwrap_or(""), 0, 160))
    entry["kind"] = jstr(kind)
    entry["selected"] = jstr(sel)
    match receipt_previous_value {
      Some(pv) =>
        if pv.length() > 0 {
          entry["previousValue"] = jstr(slice_str(pv, 0, 160))
        }
      None => ()
    }
    let patch : Map[String, Json] = Map([])
    patch[req_id] = jobj(entry)
    out["receiptPatch"] = jobj(patch)
  }
  Some(jobj(out).stringify())
}

///|
#export_name("buildResumeSuccessorMetadataJson")
pub fn build_resume_successor_metadata_json(input_json : String) -> String {
  let root = parse_json_obj(input_json).unwrap_or(Map([]))
  let model = json_get_str(root, "model").unwrap_or("")
  let host_id = json_get_str(root, "hostId").unwrap_or("")
  let meta : Map[String, Json] = Map([])
  meta["machineId"] = root.get("machineId").unwrap_or(jstr(""))
  if host_id.length() > 0 {
    meta["hostname"] = jstr(host_id)
  }
  meta["hostId"] = jstr(host_id)
  meta["executionKey"] = root.get("executionKey").unwrap_or(jstr(""))
  match root.get("resumeSessionKey") {
    Some(String(s)) => meta["resumeSessionKey"] = jstr(s)
    _ => ()
  }
  meta["spawnControlId"] = root.get("spawnControlId").unwrap_or(jstr(""))
  meta["resumeInstanceId"] = root.get("sourceInstanceId").unwrap_or(jstr(""))
  meta["identityKind"] = jstr("instance")
  meta["agentName"] = root.get("displayName").unwrap_or(jstr(""))
  meta["summonedByUserId"] = root.get("actorUserId").unwrap_or(jstr(""))
  meta["sourceMessageId"] = root.get("sourceMessageId").unwrap_or(jstr(""))
  meta["useRuntimeDefaultModel"] = jbool(model.length() == 0)
  meta["requestedRuntimeModel"] = if model.length() > 0 { jstr(model) } else { jnull() }
  meta["modelResource"] = match json_get_str(root, "modelResource") {
    Some(v) => jstr(v)
    None => jnull()
  }
  match json_is_truthy_str(root.get("preferredRuntimeModel")) {
    Some(v) => meta["preferredRuntimeModel"] = jstr(v)
    None => ()
  }
  match json_get_str(root, "originalRuntimeModel") {
    Some(v) => meta["originalRuntimeModel"] = jstr(v)
    None => ()
  }
  if json_get_bool(root, "handedOff") {
    meta["resumeAfterHandoff"] = jbool(true)
  }
  let mk = json_is_truthy_str(root.get("managedWorkspaceKey"))
  let remote_repo = json_is_truthy_str(root.get("remoteRepo"))
  match mk {
    Some(v) => {
      meta["managedWorkspaceKey"] = jstr(v)
      if remote_repo is None {
        let repos = json_get_arr(root, "checkedOutRepos").unwrap_or([])
        if repos.length() > 0 {
          meta["checkedOutRepos"] = jarr(repos)
        }
      }
    }
    None => ()
  }
  match remote_repo {
    Some(v) => {
      meta["remoteRepo"] = jstr(v)
      meta["runWorktree"] = jbool(true)
    }
    None => ()
  }
  let ctx : Map[String, Json] = Map([])
  if model.length() > 0 {
    ctx["requestedModel"] = jstr(model)
  } else {
    match json_is_truthy_str(root.get("preferredRuntimeModel")) {
      Some(v) => ctx["preferredModel"] = jstr(v)
      None => ()
    }
  }
  match json_is_truthy_str(root.get("wakeRuntimeEffort")) {
    Some(v) => ctx["requestedEffort"] = jstr(v)
    None => ()
  }
  let out : Map[String, Json] = Map([])
  out["runMetadata"] = jobj(meta)
  out["context"] = jobj(ctx)
  jobj(out).stringify()
}

///|
#export_name("mergeSuccessorSpawnPayloadJson")
pub fn merge_successor_spawn_payload_json(
  current_payload_json : String,
  registration_binding_json : String,
  runtime_model : String?,
) -> String {
  let cur = parse_json_obj(current_payload_json).unwrap_or(Map([]))
  let out : Map[String, Json] = Map([])
  for k, v in cur {
    out[k] = v
  }
  match parse_json_any(registration_binding_json) {
    Some(reg) => out["registration"] = reg
    None => ()
  }
  let cur_ctx = json_get_obj(cur, "context").unwrap_or(Map([]))
  let ctx : Map[String, Json] = Map([])
  for k, v in cur_ctx {
    ctx[k] = v
  }
  match cur_ctx.get("requestedModel") {
    Some(String(_)) =>
      match runtime_model {
        Some(rm) => ctx["requestedModel"] = jstr(rm)
        None => ctx.remove("requestedModel")
      }
    _ => ()
  }
  out["context"] = jobj(ctx)
  jobj(out).stringify()
}
