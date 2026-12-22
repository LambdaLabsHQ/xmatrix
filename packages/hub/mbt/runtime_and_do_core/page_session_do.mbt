///|
/// Effect-as-Data planners for `page-session-do.ts`:
/// - Route classification & request payload validation
/// - Principal conversion & block-view delivery targeting
/// - Dirty block shard inline-vs-chunked persistence & chunk deletion math
/// - Ticket & socket attachment normalization, rehydration loader resolution
/// - Commit refusal classification, settle/backoff retry, program retry, summary-due,
///   co-writer wake planning, and open-socket revalidation action planning.

///|
const PAGE_COMMIT_RETRY_BASE_MS : Int = 15000

///|
const PAGE_COMMIT_RETRY_MAX_ATTEMPTS : Int = 6

///|
const PAGE_PROGRAMS_RETRY_MS : Int = 30000

///|
const PAGE_PROGRAMS_RETRY_CAP_MS : Int = 900000

///|
const PAGE_SUMMARY_EXECUTION_MS : Double = 360000.0

///|
#export_name("pageSessionRouteRequest")
pub fn page_session_route_request(method_str : String, pathname : String) -> String {
  if str_starts_with(pathname, "/internal/channel-block/") || pathname == "/ws-channel-block" {
    return "channel_block"
  }
  if str_starts_with(pathname, "/internal/channel-doc/") || pathname == "/ws-channel-doc" {
    return "channel_doc"
  }
  if pathname == "/ws" {
    return "ws"
  }
  if method_str == "GET" && pathname == "/internal/presence" {
    return "presence"
  }
  if method_str != "POST" {
    return "not_found"
  }
  match pathname {
    "/internal/block-view-frame" => "block_view_frame"
    "/internal/block-shard-sync" => "block_shard_sync"
    "/internal/output" => "output"
    "/internal/ticket" => "ticket"
    "/internal/edit" => "edit"
    "/internal/seed" => "seed"
    "/internal/summary-ended" => "summary_ended"
    "/internal/view" => "view"
    "/internal/reload" => "reload"
    "/internal/co-write-undo" => "co_write_undo"
    "/internal/revalidate" => "revalidate"
    "/internal/remove" => "remove"
    "/internal/purge" => "purge"
    _ => "not_found"
  }
}

///|
#export_name("pagePrincipalFromSessionJson")
pub fn page_principal_from_session_json(principal_json : String) -> String {
  let obj = match parse_json_obj(principal_json) {
    Some(o) => o
    None => return "{}"
  }
  let kind = json_str_opt(obj, "kind").unwrap_or("user")
  let id = json_str_opt(obj, "id").unwrap_or("")
  let label = json_str_opt(obj, "label").unwrap_or("")
  let out : Map[String, Json] = Map([])
  if kind == "agent" {
    match obj.get("runProof") {
      Some(rp) if rp != Json::null() => {
        out["kind"] = j_str("agent")
        out["id"] = j_str(id)
        out["label"] = j_str(label)
        match json_nonempty_str(obj, "harness") {
          Some(h) => out["harness"] = j_str(h)
          None => ()
        }
        out["runProof"] = rp
        return to_json_str(j_obj(out))
      }
      _ => ()
    }
    match json_nonempty_str(obj, "ownerUserId") {
      Some(owner) => {
        out["kind"] = j_str("agent")
        out["id"] = j_str(id)
        out["label"] = j_str(label)
        match json_nonempty_str(obj, "harness") {
          Some(h) => out["harness"] = j_str(h)
          None => ()
        }
        out["ownerUserId"] = j_str(owner)
        return to_json_str(j_obj(out))
      }
      None => ()
    }
  }
  out["kind"] = j_str("user")
  out["id"] = j_str(id)
  out["label"] = j_str(label)
  match obj.get("application") {
    Some(app) if app != Json::null() && app != Json::boolean(false) => {
      match app {
        Json::String(s) if s.length() == 0 => ()
        _ => out["application"] = app
      }
    }
    _ => ()
  }
  if json_bool_or(obj, "system", false) {
    out["system"] = j_bool(true)
  }
  match json_str_opt(obj, "authorId") {
    Some(a) if a.length() > 0 => out["authorId"] = j_str(a)
    _ => ()
  }
  to_json_str(j_obj(out))
}

///|
#export_name("pageSessionPlanBlockViewDeliveryJson")
pub fn page_session_plan_block_view_delivery_json(
  frame_valid : Bool,
  frame_type : String,
  allowed_ids_json : String,
  sockets_json : String,
) -> String {
  let out : Map[String, Json] = Map([])
  if !frame_valid || (frame_type != "block_updated" && frame_type != "block_placement_changed") {
    out["ok"] = j_bool(false)
    out["targetIndices"] = j_arr([])
    return to_json_str(j_obj(out))
  }
  let allowed : Map[String, Bool] = Map([])
  match parse_json_arr(allowed_ids_json) {
    Some(arr) =>
      for item in arr {
        match item {
          Json::String(s) => {
            if trim_js(s).length() > 0 {
              allowed[s] = true
            }
          }
          _ => ()
        }
      }
    None => ()
  }
  let targets : Array[Json] = []
  match parse_json_arr(sockets_json) {
    Some(arr) =>
      for i = 0; i < arr.length(); i = i + 1 {
        match arr[i] {
          Json::Object(att) => {
            if json_bool_or(att, "coWriter", false) {
              continue
            }
            match json_obj_opt(att, "principal") {
              Some(p) => {
                if json_str_opt(p, "kind").unwrap_or("") == "user" {
                  let uid = json_str_opt(p, "id").unwrap_or("")
                  if allowed.contains(uid) {
                    targets.push(j_int(i))
                  }
                }
              }
              None => ()
            }
          }
          _ => ()
        }
      }
    None => ()
  }
  out["ok"] = j_bool(true)
  out["targetIndices"] = j_arr(targets)
  to_json_str(j_obj(out))
}

///|
#export_name("pageSessionPlanChunkCleanupJson")
pub fn page_session_plan_chunk_cleanup_json(
  prev_doc_count : Int,
  has_prev_doc_gen : Bool,
  prev_doc_gen : String,
  next_doc_count : Int,
  has_next_doc_gen : Bool,
  next_doc_gen : String,
  prev_base_count : Int,
  has_prev_base_gen : Bool,
  prev_base_gen : String,
  next_base_count : Int,
  has_next_base_gen : Bool,
  next_base_gen : String,
  prev_manifest_count : Int,
  has_prev_manifest_gen : Bool,
  prev_manifest_gen : String,
  next_manifest_count : Int,
  has_next_manifest_gen : Bool,
  next_manifest_gen : String,
) -> String {
  let doc_from = if has_next_doc_gen && (!has_prev_doc_gen || next_doc_gen != prev_doc_gen) {
    0
  } else {
    next_doc_count
  }
  let base_from = if has_next_base_gen && (!has_prev_base_gen || next_base_gen != prev_base_gen) {
    0
  } else {
    next_base_count
  }
  let manifest_from = if has_next_manifest_gen &&
    (!has_prev_manifest_gen || next_manifest_gen != prev_manifest_gen) {
    0
  } else {
    next_manifest_count
  }
  let out : Map[String, Json] = Map([])
  out["docDeleteFrom"] = j_int(doc_from)
  out["docPrevCount"] = j_int(prev_doc_count)
  out["baseDeleteFrom"] = j_int(base_from)
  out["basePrevCount"] = j_int(prev_base_count)
  out["manifestDeleteFrom"] = j_int(manifest_from)
  out["manifestPrevCount"] = j_int(prev_manifest_count)
  to_json_str(j_obj(out))
}

///|
#export_name("pageSessionPlanDirtyShardJson")
pub fn page_session_plan_dirty_shard_json(
  block_id : String,
  body_bytes_len : Int,
  update_bytes_len : Int,
  max_inline_bytes : Int,
  has_prev_chunk : Bool,
  prev_chunk_gen : String,
  prev_chunk_count : Int,
  new_chunk_gen : String,
) -> String {
  let out : Map[String, Json] = Map([])
  let needs_chunk = body_bytes_len + update_bytes_len > max_inline_bytes
  out["chunk"] = j_bool(needs_chunk)
  let delete_stale = if needs_chunk {
    has_prev_chunk && prev_chunk_count > 0 && prev_chunk_gen != new_chunk_gen
  } else {
    has_prev_chunk && prev_chunk_count > 0
  }
  out["deleteStale"] = j_bool(delete_stale)
  if delete_stale {
    out["staleGen"] = j_str(prev_chunk_gen)
    out["staleCount"] = j_int(prev_chunk_count)
  }
  out["blockId"] = j_str(block_id)
  to_json_str(j_obj(out))
}

///|
#export_name("pageSessionBuildTicketPayloadJson")
pub fn page_session_build_ticket_payload_json(body_json : String) -> String {
  let obj = match parse_json_obj(body_json) {
    Some(o) => o
    None => return "{}"
  }
  let out : Map[String, Json] = Map([])
  match obj.get("spaceId") {
    Some(v) => out["spaceId"] = v
    None => ()
  }
  match obj.get("pageId") {
    Some(v) => out["pageId"] = v
    None => ()
  }
  match obj.get("principal") {
    Some(v) => out["principal"] = v
    None => ()
  }
  out["canEdit"] = j_bool(json_bool_or(obj, "canEdit", false))
  let co_writer = json_bool_or(obj, "coWriter", false)
  let streams = json_bool_or(obj, "streams", false)
  let acknowledged = json_bool_or(obj, "acknowledged", false)
  let reports_start = json_bool_or(obj, "reportsStart", false)
  if co_writer {
    out["coWriter"] = j_bool(true)
    if streams {
      out["streams"] = j_bool(true)
    } else {
      if acknowledged {
        out["acknowledged"] = j_bool(true)
      }
      if reports_start {
        out["reportsStart"] = j_bool(true)
      }
    }
  }
  if acknowledged {
    match json_str_opt(obj, "initialInput") {
      Some(inp) => out["initialInput"] = j_str(inp)
      None => ()
    }
  }
  to_json_str(j_obj(out))
}

///|
#export_name("pageSessionBuildAttachmentJson")
pub fn page_session_build_attachment_json(connection_id : String, ticket_json : String) -> String {
  let obj = match parse_json_obj(ticket_json) {
    Some(o) => o
    None => return "{}"
  }
  let out : Map[String, Json] = Map([])
  out["connectionId"] = j_str(connection_id)
  match obj.get("spaceId") {
    Some(v) => out["spaceId"] = v
    None => ()
  }
  match obj.get("pageId") {
    Some(v) => out["pageId"] = v
    None => ()
  }
  match obj.get("principal") {
    Some(v) => out["principal"] = v
    None => ()
  }
  out["canEdit"] = j_bool(json_bool_or(obj, "canEdit", false))
  if json_bool_or(obj, "coWriter", false) {
    out["coWriter"] = j_bool(true)
  }
  if json_bool_or(obj, "streams", false) {
    out["streams"] = j_bool(true)
  }
  if json_bool_or(obj, "acknowledged", false) {
    out["acknowledged"] = j_bool(true)
  }
  if json_bool_or(obj, "reportsStart", false) {
    out["reportsStart"] = j_bool(true)
  }
  to_json_str(j_obj(out))
}

///|
#export_name("pageSessionValidateBlockShardSyncJson")
pub fn page_session_validate_block_shard_sync_json(body_json : String) -> String {
  let out : Map[String, Json] = Map([])
  let obj = match parse_json_obj(body_json) {
    Some(o) => o
    None => {
      out["ok"] = j_bool(false)
      return to_json_str(j_obj(out))
    }
  }
  let space_id = json_str_opt(obj, "spaceId").unwrap_or("")
  let page_id = json_str_opt(obj, "pageId").unwrap_or("")
  let block_id = json_str_opt(obj, "blockId").unwrap_or("")
  let has_ver = json_num_opt(obj, "entityVersion") is Some(_)
  let has_hash = json_str_opt(obj, "contentHash") is Some(_)
  let has_body = json_str_opt(obj, "body") is Some(_)
  if space_id.length() == 0 || page_id.length() == 0 || block_id.length() == 0 ||
    !has_ver || !has_hash || !has_body {
    out["ok"] = j_bool(false)
    return to_json_str(j_obj(out))
  }
  out["ok"] = j_bool(true)
  out["authorLabel"] = match json_str_opt(obj, "authorLabel") {
    Some(a) if a.length() > 0 => j_str(a)
    _ => j_str("external")
  }
  to_json_str(j_obj(out))
}

///|
#export_name("pageSessionClassifyCommitError")
pub fn page_session_classify_commit_error(
  is_page_control_error : Bool,
  status : Int,
  code : String,
) -> String {
  if !is_page_control_error {
    return "transient"
  }
  let should_broadcast = code == "credits_exhausted" ||
    code == "payment_required" ||
    code == "billing_grace_read_only" ||
    code == "page_body_too_large"
  if code == "page_revision_conflict" {
    return "conflict"
  }
  if should_broadcast {
    return "broadcast_refusal"
  }
  let permanent = status < 500 && status != 408 && status != 429
  if permanent {
    "permanent"
  } else {
    "transient"
  }
}

///|
#export_name("pageSessionPlanSettleJson")
pub fn page_session_plan_settle_json(
  socket_count : Int,
  has_pending_edits : Bool,
  retry_transient : Bool,
  retries : Int,
  has_programs_due : Bool,
) -> String {
  let out : Map[String, Json] = Map([])
  if socket_count > 0 {
    out["action"] = j_str("noop")
    return to_json_str(j_obj(out))
  }
  if has_pending_edits && retry_transient && retries < PAGE_COMMIT_RETRY_MAX_ATTEMPTS {
    out["action"] = j_str("schedule_retry")
    out["nextRetries"] = j_int(retries + 1)
    out["delayMs"] = j_int(PAGE_COMMIT_RETRY_BASE_MS * pow2_int(int_max(0, retries)))
    return to_json_str(j_obj(out))
  }
  out["action"] = j_str("clear_retries")
  out["deleteAlarm"] = j_bool(!has_programs_due)
  to_json_str(j_obj(out))
}

///|
#export_name("pageSessionProgramsRetryDelayMs")
pub fn page_session_programs_retry_delay_ms(attempt : Int) -> Int {
  let exp = int_min(int_max(0, attempt), 6)
  int_min(PAGE_PROGRAMS_RETRY_MS * pow2_int(exp), PAGE_PROGRAMS_RETRY_CAP_MS)
}

///|
#export_name("pageSessionPlanSummaryDueJson")
pub fn page_session_plan_summary_due_json(
  has_identity : Bool,
  has_people : Bool,
  has_last : Bool,
  last_ended : Bool,
  last_started_at : Double,
  last_revision : Double,
  now_ms : Double,
) -> String {
  let out : Map[String, Json] = Map([])
  if !has_identity || has_people {
    out["shouldStart"] = j_bool(false)
    return to_json_str(j_obj(out))
  }
  if has_last && !last_ended && now_ms - last_started_at < PAGE_SUMMARY_EXECUTION_MS {
    out["shouldStart"] = j_bool(false)
    return to_json_str(j_obj(out))
  }
  out["shouldStart"] = j_bool(true)
  out["hasTriedRevision"] = j_bool(has_last)
  if has_last {
    out["triedRevision"] = j_num(last_revision)
  }
  to_json_str(j_obj(out))
}

///|
#export_name("pageSessionPlanWakeMissingJson")
pub fn page_session_plan_wake_missing_json(
  connected_json : String,
  waking_json : String,
  due_json : String,
) -> String {
  let connected : Map[String, Bool] = Map([])
  match parse_json_arr(connected_json) {
    Some(arr) =>
      for item in arr {
        match item {
          Json::String(s) => connected[s] = true
          _ => ()
        }
      }
    None => ()
  }
  let waking : Map[String, Bool] = Map([])
  match parse_json_arr(waking_json) {
    Some(arr) =>
      for item in arr {
        match item {
          Json::String(s) =>
            if !connected.contains(s) {
              waking[s] = true
            }
          _ => ()
        }
      }
    None => ()
  }
  let to_wake : Array[Json] = []
  match parse_json_arr(due_json) {
    Some(arr) =>
      for item in arr {
        match item {
          Json::Object(co) => {
            let cid = json_str_opt(co, "conversationId").unwrap_or("")
            if cid.length() == 0 || connected.contains(cid) || waking.contains(cid) {
              continue
            }
            waking[cid] = true
            to_wake.push(item)
          }
          _ => ()
        }
      }
    None => ()
  }
  to_json_str(j_arr(to_wake))
}

///|
#export_name("pageSessionPlanRevalidateKeysJson")
pub fn page_session_plan_revalidate_keys_json(sockets_json : String) -> String {
  let seen : Map[String, Bool] = Map([])
  let checks : Array[Json] = []
  let socket_keys : Array[Json] = []
  match parse_json_arr(sockets_json) {
    Some(arr) =>
      for i = 0; i < arr.length(); i = i + 1 {
        match arr[i] {
          Json::Object(att) => {
            match json_obj_opt(att, "principal") {
              Some(p) => {
                let kind = json_str_opt(p, "kind").unwrap_or("")
                let id = json_str_opt(p, "id").unwrap_or("")
                let run_id = match json_obj_opt(p, "runProof") {
                  Some(rp) => json_str_opt(rp, "runId").unwrap_or("")
                  None => ""
                }
                let key = kind + ":" + id + ":" + run_id
                socket_keys.push(j_str(key))
                if !seen.contains(key) {
                  seen[key] = true
                  let c : Map[String, Json] = Map([])
                  c["key"] = j_str(key)
                  c["socketIndex"] = j_int(i)
                  checks.push(j_obj(c))
                }
              }
              None => socket_keys.push(j_str(""))
            }
          }
          _ => socket_keys.push(j_str(""))
        }
      }
    None => ()
  }
  let out : Map[String, Json] = Map([])
  out["checks"] = j_arr(checks)
  out["socketKeys"] = j_arr(socket_keys)
  to_json_str(j_obj(out))
}

///|
#export_name("pageSessionPlanRevalidateActionsJson")
pub fn page_session_plan_revalidate_actions_json(
  sockets_json : String,
  socket_keys_json : String,
  verdicts_json : String,
) -> String {
  let verdicts = match parse_json_obj(verdicts_json) {
    Some(m) => m
    None => return "[]"
  }
  let keys = parse_json_arr(socket_keys_json).unwrap_or([])
  let sockets = parse_json_arr(sockets_json).unwrap_or([])
  let actions : Array[Json] = []
  let count = int_min(sockets.length(), keys.length())
  for i = 0; i < count; i = i + 1 {
    let key = match keys[i] {
      Json::String(s) => s
      _ => ""
    }
    if key.length() == 0 {
      continue
    }
    let verdict = match verdicts.get(key) {
      Some(Json::Object(v)) => v
      _ => continue
    }
    let att = match sockets[i] {
      Json::Object(a) => a
      _ => continue
    }
    let can_read = json_bool_or(verdict, "canRead", false)
    let can_edit = json_bool_or(verdict, "canEdit", false)
    let conn_id = json_str_opt(att, "connectionId").unwrap_or("")
    if !can_read {
      let act : Map[String, Json] = Map([])
      act["kind"] = j_str("revoke")
      act["socketIndex"] = j_int(i)
      act["connectionId"] = j_str(conn_id)
      actions.push(j_obj(act))
    } else if can_edit != json_bool_or(att, "canEdit", false) {
      let act : Map[String, Json] = Map([])
      act["kind"] = j_str("update_can_edit")
      act["socketIndex"] = j_int(i)
      act["connectionId"] = j_str(conn_id)
      act["canEdit"] = j_bool(can_edit)
      actions.push(j_obj(act))
    }
  }
  to_json_str(j_arr(actions))
}

///|
#export_name("pageSessionPlanRehydrateLoaderJson")
pub fn page_session_plan_rehydrate_loader_json(
  has_first_principal : Bool,
  has_arg_principal : Bool,
  persisted_json : String,
  socket_count : Int,
) -> String {
  let out : Map[String, Json] = Map([])
  let persisted = parse_json_obj(persisted_json)
  let has_persisted = persisted is Some(_)
  let mut doc_count = 0
  let mut base_count = 0
  let mut manifest_count = 0
  let mut has_persisted_editor = false
  match persisted {
    Some(p) => {
      doc_count = json_num_opt(p, "docChunkCount").unwrap_or(0.0).to_int()
      base_count = json_num_opt(p, "baseBodyChunkCount").unwrap_or(0.0).to_int()
      manifest_count = json_num_opt(p, "blockManifestChunkCount").unwrap_or(0.0).to_int()
      match json_str_opt(p, "docChunkGen") {
        Some(g) => out["docChunkGen"] = j_str(g)
        None => ()
      }
      match json_str_opt(p, "baseBodyChunkGen") {
        Some(g) => out["baseBodyChunkGen"] = j_str(g)
        None => ()
      }
      match json_str_opt(p, "blockManifestChunkGen") {
        Some(g) => out["blockManifestChunkGen"] = j_str(g)
        None => ()
      }
      match json_arr_opt(p, "editors") {
        Some(eds) if eds.length() > 0 => {
          match eds[eds.length() - 1] {
            Json::Object(last) =>
              if last.contains("principal") {
                has_persisted_editor = true
              }
            _ => ()
          }
        }
        _ => ()
      }
    }
    None => ()
  }
  out["docChunkCount"] = j_int(doc_count)
  out["baseBodyChunkCount"] = j_int(base_count)
  out["blockManifestChunkCount"] = j_int(manifest_count)
  let loader_source = if has_first_principal {
    "first_socket"
  } else if has_arg_principal {
    "arg"
  } else if has_persisted_editor {
    "persisted_editor"
  } else if has_persisted {
    "system_rehydrate"
  } else {
    "none"
  }
  out["loaderSource"] = j_str(loader_source)
  out["shouldLoad"] = j_bool(loader_source != "none" && (has_persisted || socket_count > 0))
  to_json_str(j_obj(out))
}

///|
#export_name("pageSessionPlanEditScheduleNoteJson")
pub fn page_session_plan_edit_schedule_note_json(
  has_programs_problem : Bool,
  programs_problem : String,
  has_programs_found : Bool,
  found_key : String,
  synced_key : String,
  has_synced_key : Bool,
) -> String {
  let out : Map[String, Json] = Map([])
  if has_programs_problem {
    out["action"] = j_str("push_problem")
    out["source"] = j_str("```norn run")
    out["problem"] = j_str(
      "The page's programs could not be brought up to date just now (" +
      programs_problem +
      "). xMatrix tries again by itself; check with xmatrix page read.",
    )
    return to_json_str(j_obj(out))
  }
  if has_programs_found && has_synced_key && found_key == synced_key {
    out["action"] = j_str("push_found")
    return to_json_str(j_obj(out))
  }
  out["action"] = j_str("none")
  to_json_str(j_obj(out))
}

///|
#export_name("pageSessionPlanCommitPostJson")
pub fn page_session_plan_commit_post_json(
  revision_kind : String,
  facts_changed : Bool,
  reanchored_count : Int,
  edited_blocks_count : Int,
  principal_kind : String,
  principal_system : Bool,
  has_previous_body : Bool,
  from_live_socket : Bool,
  conversation_ids_count : Int,
) -> String {
  let out : Map[String, Json] = Map([])
  let is_commit = revision_kind != "suggestion"
  let deliver_agents = is_commit &&
    (principal_kind == "user" || principal_kind == "agent") &&
    has_previous_body &&
    !principal_system
  out["syncPrograms"] = j_bool(is_commit)
  out["syncFacts"] = j_bool(is_commit && facts_changed)
  out["notifyComments"] = j_bool(is_commit && reanchored_count > 0)
  out["fanoutBlocks"] = j_bool(is_commit && edited_blocks_count > 0)
  out["deliverAgents"] = j_bool(deliver_agents)
  out["awaitAgents"] = j_bool(deliver_agents && !from_live_socket && conversation_ids_count > 0)
  to_json_str(j_obj(out))
}
