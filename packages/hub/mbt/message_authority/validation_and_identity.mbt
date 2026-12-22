///|
/// Message validation, principal normalization, collaborative editability gates,
/// sender snapshot & presentation construction, and HTTP/authority failure
/// classification for `postgres-message-authority.ts`.

///|
const WORK_TARGET_INSTANCE_KEY : String = "xmatrixWorkTargetInstanceId"

///|
const BROWSER_PAGE_METADATA_KEY : String = "browserPage"

///|
const LAST_EDITED_BY_METADATA_KEY : String = "xmatrixLastEditedBy"

///|
const BLOCK_FOLD_METADATA_KEY : String = "xmatrixFold"

///|
const XMATRIX_SYSTEM_AUTHOR_ID : String = "xmatrix"

///|
const CHANNEL_ACTIVITY_MESSAGE_KIND : String = "xmatrix.activity"

///|
const CHANNEL_QUIET_MESSAGE_KIND : String = "xmatrix.quiet"

///|
const CHANNEL_ACTIVITY_PROVENANCE : String = "activity"

///|
const HARNESS_QUESTIONNAIRE_KIND : String = "xmatrix.questionnaire.v1"

///|
fn is_coedit_allowed_xmatrix_key(key : String) -> Bool {
  key == WORK_TARGET_INSTANCE_KEY ||
  key == BROWSER_PAGE_METADATA_KEY ||
  key == LAST_EDITED_BY_METADATA_KEY
}

///|
fn is_coedit_forbidden_key(key : String) -> Bool {
  key == "crossChannelReply" ||
  key == "questionnaire" ||
  key == "humanActionCard" ||
  key == "nornRequest" ||
  key == "workActivity"
}

///|
fn is_norn_ask_program_message_id(message_id : String) -> Bool {
  starts_with_str(message_id, "norn-ask:") ||
  starts_with_str(message_id, "norn-end:norn-ask:")
}

///|
fn is_streaming_block_meta_map(meta : Map[String, Json]) -> Bool {
  if obj_has_key(meta, "xmatrixLiveWork") {
    match meta.get("xmatrixLiveWork") {
      Some(Null) => ()
      Some(_) => return true
      None => ()
    }
  }
  if obj_get_bool_or(meta, "xmatrixStreaming", false) {
    return true
  }
  match obj_get_obj(meta, "xmatrixActivity") {
    Some(act) =>
      match obj_get_str(act, "kind") {
        Some("work") => obj_get_bool_or(act, "inProgress", false)
        _ => false
      }
    None => false
  }
}

///|
#export_name("isStreamingBlockMetadataJson")
pub fn is_streaming_block_metadata_json(app_metadata_json : String) -> Bool {
  match parse_json_obj(app_metadata_json) {
    Some(meta) => is_streaming_block_meta_map(meta)
    None => false
  }
}

///|
fn is_collaboratively_editable_internal(
  message_id : String,
  sender_kind : String,
  message_kind : String,
  meta : Map[String, Json]?,
) -> Bool {
  if (sender_kind != "user" && sender_kind != "agent") ||
    message_kind != "xmatrix.message.text" {
    return false
  }
  if starts_with_str(message_id, "thread-root:") ||
    starts_with_str(message_id, "app:") ||
    is_norn_ask_program_message_id(message_id) {
    return false
  }
  match meta {
    Some(m) => {
      let mut allowed = true
      m.each(fn(key, _) {
        if is_coedit_forbidden_key(key) {
          allowed = false
        } else if starts_with_ci(key, "xmatrix") &&
          !is_coedit_allowed_xmatrix_key(key) {
          allowed = false
        }
      })
      allowed
    }
    None => true
  }
}

///|
#export_name("isCollaborativelyEditableBlock")
pub fn is_collaboratively_editable_block(
  message_id : String,
  sender_kind : String,
  message_kind : String,
  app_metadata_json : String,
) -> Bool {
  is_collaboratively_editable_internal(
    message_id,
    sender_kind,
    message_kind,
    parse_json_obj(app_metadata_json),
  )
}

///|
#export_name("validateBoundedText")
pub fn validate_bounded_text(
  raw : String,
  has_string : Bool,
  field : String,
  maximum_bytes : Int,
) -> MbtAuthorityDecision {
  if !has_string {
    return err_decision("invalid_command", 400, field + " is invalid")
  }
  let normalized = trim_js(raw)
  if normalized.length() == 0 || utf8_byte_len(normalized) > maximum_bytes {
    return err_decision("invalid_command", 400, field + " is invalid")
  }
  ok_decision(stringify_json(json_str(normalized)))
}

///|
fn validate_principal_map(
  input : Map[String, Json],
) -> Result[Map[String, Json], MbtAuthorityDecision] {
  let kind = match obj_get_str(input, "kind") {
    Some("user") => "user"
    Some("agent") => "agent"
    _ =>
      return Err(
        err_decision("invalid_principal", 400, "principal is invalid"),
      )
  }
  let id = match validate_bounded_text_opt(input.get("id"), "principal.id", 300) {
    Ok(v) => v
    Err(e) => return Err(e)
  }
  let out : Map[String, Json] = Map([])
  out.set("kind", json_str(kind))
  out.set("id", json_str(id))
  if kind == "agent" {
    match input.get("writeProof") {
      None | Some(Null) | Some(False) => ()
      Some(Object(proof)) => {
        let run_id = match
          validate_bounded_text_opt(proof.get("runId"), "runId", 300) {
          Ok(v) => v
          Err(e) => return Err(e)
        }
        let instance_id = match
          validate_bounded_text_opt(proof.get("instanceId"), "instanceId", 300) {
          Ok(v) => v
          Err(e) => return Err(e)
        }
        let exec_key = match
          validate_bounded_text_opt(
            proof.get("executionKey"),
            "executionKey",
            300,
          ) {
          Ok(v) => v
          Err(e) => return Err(e)
        }
        let p_out : Map[String, Json] = Map([])
        p_out.set("runId", json_str(run_id))
        p_out.set("instanceId", json_str(instance_id))
        p_out.set("executionKey", json_str(exec_key))
        out.set("writeProof", json_obj(p_out))
      }
      Some(_) =>
        return Err(
          err_decision("invalid_command", 400, "writeProof is invalid"),
        )
    }
  }
  Ok(out)
}

///|
#export_name("validatePrincipalJson")
pub fn validate_principal_json(input_json : String) -> MbtAuthorityDecision {
  let input = match parse_json_obj(input_json) {
    Some(m) => m
    None =>
      return err_decision("invalid_command", 400, "principal is invalid")
  }
  match validate_principal_map(input) {
    Ok(p) => ok_decision(stringify_json(json_obj(p)))
    Err(e) => e
  }
}

///|
#export_name("buildImportedSenderSnapshotJson")
pub fn build_imported_sender_snapshot_json(
  author_json : String,
  sender_id : String,
) -> MbtAuthorityDecision {
  let author = match parse_json_obj(author_json) {
    Some(m) => m
    None =>
      return err_decision("invalid_command", 400, "importedAuthor.name is invalid")
  }
  let name = match
    validate_bounded_text_opt(author.get("name"), "importedAuthor.name", 300) {
    Ok(v) => v
    Err(e) => return e
  }
  let out : Map[String, Json] = Map([])
  out.set("identityId", json_str("user:" + sender_id))
  out.set("kind", json_str("user"))
  out.set("userId", json_str(sender_id))
  out.set("label", json_str(name))
  out.set("name", json_str(name))
  let email = match obj_get_str(author, "email") {
    Some(e) => e
    None => ""
  }
  out.set("email", json_str(email))
  match obj_get_str(author, "avatarUrl") {
    Some(av) =>
      if av.length() > 0 {
        out.set("avatarUrl", json_str(av))
      }
    None => ()
  }
  ok_decision(stringify_json(json_obj(out)))
}

///|
fn pick_agent_presentation(
  input : Map[String, Json],
  resolved_model_label : String?,
) -> Map[String, Json] {
  let picked : Map[String, Json] = Map([])
  let keys = ["goal", "gitBranch", "model", "effort", "statusChips"]
  for i = 0; i < keys.length(); i = i + 1 {
    let k = keys[i]
    match input.get(k) {
      Some(v) => picked.set(k, v)
      None => ()
    }
  }
  match (obj_get_str(picked, "model"), obj_get_arr(input, "models")) {
    (Some(model_tag), Some(_)) => {
      let label_raw = match resolved_model_label {
        Some(l) => l
        None => model_tag
      }
      let label = slice_str(label_raw, 0, 128)
      let chips : Array[Json] = []
      match obj_get_arr(picked, "statusChips") {
        Some(existing) =>
          for i = 0; i < existing.length(); i = i + 1 {
            chips.push(existing[i])
          }
        None => ()
      }
      let mut found_idx = -1
      for i = 0; i < chips.length(); i = i + 1 {
        match chips[i] {
          Object(cm) =>
            match obj_get_str(cm, "id") {
              Some(cid) =>
                if ascii_lower(cid) == "model" {
                  found_idx = i
                  break
                }
              None => ()
            }
          _ => ()
        }
      }
      if found_idx >= 0 {
        match chips[found_idx] {
          Object(cm) => {
            let next_chip = copy_obj_map(cm)
            next_chip.set("value", json_str(label))
            chips[found_idx] = json_obj(next_chip)
          }
          _ => ()
        }
      } else {
        let chip : Map[String, Json] = Map([])
        chip.set("id", json_str("model"))
        chip.set("label", json_str("Model"))
        chip.set("value", json_str(label))
        chips.push(json_obj(chip))
      }
      picked.set("statusChips", json_arr(chips))
    }
    _ => ()
  }
  picked
}

///|
#export_name("buildAgentSenderPresentationJson")
pub fn build_agent_sender_presentation_json(
  value_json : String,
  resolved_model_label : String?,
) -> String {
  match parse_json_obj(value_json) {
    Some(input) =>
      stringify_json(json_obj(pick_agent_presentation(input, resolved_model_label)))
    None => "{}"
  }
}

///|
#export_name("buildPostgresSenderSnapshotJson")
pub fn build_postgres_sender_snapshot_json(
  identity_json : String,
  run_identity_json : String,
  avatar_url : String?,
  resolved_model_label : String?,
) -> String {
  let identity = match parse_json_obj(identity_json) {
    Some(m) => m
    None => return "{}"
  }
  let kind = match obj_get_str(identity, "kind") {
    Some(k) => k
    None => "user"
  }
  let id = match obj_get_str(identity, "id") {
    Some(v) => v
    None => ""
  }
  let identity_id = if kind == "user" { "user:" + id } else { id }
  if kind == "user" {
    let out : Map[String, Json] = Map([])
    out.set("identityId", json_str(identity_id))
    out.set("kind", json_str("user"))
    out.set("userId", json_str(id))
    match obj_get_str(identity, "displayName") {
      Some(dn) => if dn.length() > 0 { out.set("label", json_str(dn)) }
      None => ()
    }
    match obj_get_str(identity, "email") {
      Some(em) => if em.length() > 0 { out.set("email", json_str(em)) }
      None => ()
    }
    match obj_get_str(identity, "avatarUrl") {
      Some(av) => if av.length() > 0 { out.set("avatarUrl", json_str(av)) }
      None => ()
    }
    match identity.get("version") {
      Some(v) => out.set("catalogVersion", v)
      None => ()
    }
    return stringify_json(json_obj(out))
  }
  let run_identity = parse_json_obj(run_identity_json)
  let presentation = match run_identity {
    Some(ri) =>
      match obj_get_obj(ri, "presentation") {
        Some(pm) => pick_agent_presentation(pm, resolved_model_label)
        None => Map([])
      }
    None => Map([])
  }
  let out = copy_obj_map(presentation)
  let status_chips : Array[Json] = match obj_get_arr(presentation, "statusChips") {
    Some(arr) => arr
    None => []
  }
  match run_identity {
    Some(ri) =>
      match obj_get_str(ri, "repository") {
        Some(repo) =>
          if repo.length() > 0 {
            let next_chips : Array[Json] = []
            let repo_chip : Map[String, Json] = Map([])
            repo_chip.set("id", json_str("repo"))
            repo_chip.set("label", json_str("Repository"))
            repo_chip.set("value", json_str(repo))
            next_chips.push(json_obj(repo_chip))
            for i = 0; i < status_chips.length(); i = i + 1 {
              match status_chips[i] {
                Object(cm) =>
                  match obj_get_str(cm, "id") {
                    Some(cid) =>
                      if ascii_lower(cid) != "repo" {
                        next_chips.push(status_chips[i])
                      }
                    None => ()
                  }
                _ => ()
              }
            }
            out.set("statusChips", json_arr(next_chips))
          }
        None => ()
      }
    None => ()
  }
  let name = match obj_get_str(identity, "name") {
    Some(v) => v
    None => ""
  }
  let channel_instance_id : String? = match run_identity {
    Some(ri) =>
      match ri.get("channelInstanceId") {
        Some(String(s)) => Some(s)
        Some(Number(n, ..)) =>
          if is_safe_int_double(n) {
            Some(n.to_int().to_string())
          } else {
            Some(n.to_string())
          }
        _ => None
      }
    None => None
  }
  let instance_label : String? = match channel_instance_id {
    Some(cid) => if cid.length() > 0 { Some(name + ":" + cid) } else { None }
    None => None
  }
  out.set("identityId", json_str(identity_id))
  out.set("kind", json_str("agent"))
  out.set("agentId", json_str(id))
  out.set(
    "label",
    json_str(match instance_label { Some(il) => il; None => name }),
  )
  out.set("name", json_str(name))
  out.set("agentName", json_str(name))
  match identity.get("runtime") {
    Some(rt) => out.set("runtime", rt)
    None => ()
  }
  match identity.get("ownerUserId") {
    Some(ou) => out.set("userId", ou)
    None => ()
  }
  match run_identity {
    Some(ri) => {
      match ri.get("registration") {
        Some(reg) => out.set("registration", reg)
        None => ()
      }
      match ri.get("instanceId") {
        Some(iid) => out.set("instanceId", iid)
        None => ()
      }
      match channel_instance_id {
        Some(cid) => out.set("channelInstanceId", json_str(cid))
        None => ()
      }
      match instance_label {
        Some(il) => out.set("instanceLabel", json_str(il))
        None => ()
      }
      match obj_get_obj(ri, "origin") {
        Some(origin) => {
          match origin.get("channelId") {
            Some(oc) => out.set("originChannelId", oc)
            None => ()
          }
          match obj_get_str(origin, "messageId") {
            Some(om) => if om.length() > 0 { out.set("originMessageId", json_str(om)) }
            None => ()
          }
        }
        None => ()
      }
    }
    None => ()
  }
  match obj_get_str(identity, "ownerEmail") {
    Some(em) => if em.length() > 0 { out.set("email", json_str(em)) }
    None => ()
  }
  match avatar_url {
    Some(av) => if av.length() > 0 { out.set("avatarUrl", json_str(av)) }
    None => ()
  }
  match identity.get("version") {
    Some(v) => out.set("profileVersion", v)
    None => ()
  }
  stringify_json(json_obj(out))
}

///|
#export_name("stripCallerOriginJson")
pub fn strip_caller_origin_json(snapshot_json : String) -> MbtAuthorityDecision {
  let m = match parse_json_obj(snapshot_json) {
    Some(obj) => obj
    None =>
      return err_decision("invalid_command", 400, "senderSnapshot is invalid")
  }
  let out = copy_obj_map(m)
  out.remove("originChannelId")
  out.remove("originMessageId")
  ok_decision(stringify_json(json_obj(out)))
}

///|
pub(all) struct MbtFailureClassification {
  status : Int
  error : String
  code : String
  retryable : Bool
  outage : Bool
  reported : Bool
  shouldReportConflict : Bool
  shouldCaptureDiagnostic : Bool
  includeDetails : Bool
  reason : String?
}

///|
#export_name("classifyPostgresMessageFailure")
pub fn classify_postgres_message_failure(
  is_authority_error : Bool,
  is_content_control_error : Bool,
  is_space_control_error : Bool,
  has_error_status : Bool,
  error_status : Int,
  error_message : String,
  error_code : String,
  error_retryable : Bool,
  has_details : Bool,
  error_reason : String?,
  is_transaction_conflict : Bool,
  is_retryable_postgres : Bool,
  tx_conflict_error : String,
  tx_conflict_code : String,
) -> MbtFailureClassification {
  let is_direct_domain_err = is_authority_error ||
    is_content_control_error ||
    (is_space_control_error &&
      has_error_status &&
      (error_status < 500 || error_retryable))
  if is_direct_domain_err {
    let reason = match error_reason {
      Some(r) => if r.length() > 0 { Some(r) } else { None }
      None => None
    }
    return {
      status: error_status,
      error: error_message,
      code: error_code,
      retryable: error_retryable,
      outage: error_retryable && error_status == 503,
      reported: false,
      shouldReportConflict: false,
      shouldCaptureDiagnostic: false,
      includeDetails: is_authority_error && has_details,
      reason: if is_authority_error { reason } else { None },
    }
  }
  if is_transaction_conflict {
    return {
      status: 503,
      error: tx_conflict_error,
      code: tx_conflict_code,
      retryable: true,
      outage: true,
      reported: true,
      shouldReportConflict: true,
      shouldCaptureDiagnostic: false,
      includeDetails: false,
      reason: None,
    }
  }
  if is_retryable_postgres {
    return {
      status: 503,
      error: "PostgreSQL message authority is unavailable",
      code: "postgres_message_authority_unavailable",
      retryable: true,
      outage: true,
      reported: true,
      shouldReportConflict: false,
      shouldCaptureDiagnostic: true,
      includeDetails: false,
      reason: None,
    }
  }
  {
    status: 500,
    error: "PostgreSQL message request failed",
    code: "postgres_message_authority_internal_error",
    retryable: false,
    outage: false,
    reported: true,
    shouldReportConflict: false,
    shouldCaptureDiagnostic: true,
    includeDetails: false,
    reason: None,
  }
}

///|
#export_name("isStaleChannelRoute")
pub fn is_stale_channel_route(
  is_placement_stale_error : Bool,
  has_status : Bool,
  status : Int,
  code : String?,
) -> Bool {
  if is_placement_stale_error {
    return true
  }
  if has_status && status == 404 {
    return true
  }
  match code {
    Some("space_placement_unavailable") => true
    _ => false
  }
}

///|
#export_name("buildBoundedRequestId")
pub fn build_bounded_request_id(
  prefix : String,
  id : String,
  max_len : Int,
) -> String {
  let full = prefix + ":" + id
  if full.length() <= max_len {
    full
  } else {
    slice_str(full, 0, max_len)
  }
}
