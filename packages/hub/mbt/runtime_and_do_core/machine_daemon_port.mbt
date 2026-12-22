///|
/// Effect-as-Data planners for `runtime-transport/machine-daemon-port.ts`:
/// - Route identity matching, canonical route keys, and offline-persistence policy
/// - Connect credential binding validation and session construction
/// - Recency-based rehydration and sole-owner route conflict resolution
/// - Silent edge-heartbeat eviction planning & standby slot aggregation
/// - Inbound dispatch gating and post-execute transition planning
/// - Pre-leased command delivery gating & catalog heal throttling

///|
const MD_CLOSE_FAILED_DELIVER : Int = 4004

///|
const MD_CLOSE_SILENT_HEARTBEAT : Int = 4005

///|
#export_name("machineDaemonSameRouteIdentity")
pub fn machine_daemon_same_route_identity(
  left_owner : String,
  left_machine : String,
  right_owner : String,
  right_machine : String,
) -> Bool {
  left_owner == right_owner && left_machine == right_machine
}

///|
#export_name("machineDaemonRouteKey")
pub fn machine_daemon_route_key(owner_user_id : String, machine_id : String) -> String {
  to_json_str(j_arr([j_str(owner_user_id), j_str(machine_id)]))
}

///|
#export_name("machineDaemonShouldPersistOffline")
pub fn machine_daemon_should_persist_offline(close_code : Int, remaining_owners : Int) -> Bool {
  (close_code == MD_CLOSE_FAILED_DELIVER || close_code == MD_CLOSE_SILENT_HEARTBEAT) &&
  remaining_owners == 0
}

///|
#export_name("machineDaemonCompareRecency")
pub fn machine_daemon_compare_recency(
  left_seen_ms : Double,
  left_conn_ms : Double,
  right_seen_ms : Double,
  right_conn_ms : Double,
) -> Int {
  if left_seen_ms != right_seen_ms {
    if left_seen_ms < right_seen_ms { -1 } else { 1 }
  } else if left_conn_ms != right_conn_ms {
    if left_conn_ms < right_conn_ms { -1 } else { 1 }
  } else {
    0
  }
}

///|
#export_name("machineDaemonValidateConnectBinding")
pub fn machine_daemon_validate_connect_binding(
  msg_token : String,
  msg_display_name : String,
  msg_machine_id : String,
  principal_owner_id : String,
  principal_owner_email : String,
  principal_machine_id : String,
  daemon_user_id : String,
  daemon_email : String,
  daemon_machine_id : String,
) -> Bool {
  trim_js(msg_token).length() > 0 &&
  trim_js(msg_display_name).length() > 0 &&
  trim_js(msg_machine_id) == principal_machine_id &&
  daemon_user_id == principal_owner_id &&
  daemon_email == principal_owner_email &&
  daemon_machine_id == principal_machine_id
}

///|
#export_name("machineDaemonCleanCapabilitiesJson")
pub fn machine_daemon_clean_capabilities_json(caps_json : String) -> String {
  let seen : Map[String, Bool] = Map([])
  let items : Array[String] = []
  match parse_json_arr(caps_json) {
    Some(arr) =>
      for entry in arr {
        match entry {
          Json::String(s) => {
            let clean = trim_js(s)
            if clean.length() > 0 && !seen.contains(clean) {
              seen[clean] = true
              items.push(clean)
            }
          }
          _ => ()
        }
      }
    None => ()
  }
  items.sort()
  to_json_str(j_arr(items.map(fn(s) { j_str(s) })))
}

///|
#export_name("machineDaemonPlanCatalogHealJson")
pub fn machine_daemon_plan_catalog_heal_json(
  has_confirm : Bool,
  has_session : Bool,
  has_activation_phase : Bool,
  has_not_before : Bool,
  not_before_ms : Double,
  now_ms : Double,
  interval_ms : Double,
) -> String {
  let out : Map[String, Json] = Map([])
  if !has_confirm || !has_session || has_activation_phase {
    out["shouldHeal"] = j_bool(false)
    return to_json_str(j_obj(out))
  }
  if has_not_before && not_before_ms > now_ms {
    out["shouldHeal"] = j_bool(false)
    return to_json_str(j_obj(out))
  }
  out["shouldHeal"] = j_bool(true)
  out["nextNotBeforeMs"] = j_num(now_ms + interval_ms)
  to_json_str(j_obj(out))
}

///|
#export_name("machineDaemonPlanEvictSilentJson")
pub fn machine_daemon_plan_evict_silent_json(
  candidates_json : String,
  now_ms : Double,
  silence_ms : Double,
) -> String {
  let evict : Array[Json] = []
  match parse_json_arr(candidates_json) {
    Some(arr) =>
      for item in arr {
        match item {
          Json::Object(c) => {
            if json_bool_or(c, "skip", false) {
              continue
            }
            let answered = json_num_opt(c, "answeredMs").unwrap_or(0.0)
            let connected = json_num_opt(c, "connectedMs").unwrap_or(0.0)
            let last = double_max(answered, connected)
            if now_ms - last > silence_ms {
              match json_num_opt(c, "index") {
                Some(idx) => evict.push(j_num(idx))
                None => ()
              }
            }
          }
          _ => ()
        }
      }
    None => ()
  }
  to_json_str(j_arr(evict))
}

///|
#export_name("machineDaemonPlanRehydrateRouteJson")
pub fn machine_daemon_plan_rehydrate_route_json(
  incoming_seen_ms : Double,
  incoming_conn_ms : Double,
  peers_json : String,
) -> String {
  let out : Map[String, Json] = Map([])
  let mut has_newest = false
  let mut newest_seen = 0.0
  let mut newest_conn = 0.0
  match parse_json_arr(peers_json) {
    Some(arr) =>
      for item in arr {
        match item {
          Json::Object(p) => {
            let s = json_num_opt(p, "seenMs").unwrap_or(0.0)
            let c = json_num_opt(p, "connMs").unwrap_or(0.0)
            if !has_newest || machine_daemon_compare_recency(s, c, newest_seen, newest_conn) > 0 {
              has_newest = true
              newest_seen = s
              newest_conn = c
            }
          }
          _ => ()
        }
      }
    None => ()
  }
  let drop_incoming = has_newest &&
    machine_daemon_compare_recency(newest_seen, newest_conn, incoming_seen_ms, incoming_conn_ms) > 0
  out["action"] = j_str(if drop_incoming { "evict_incoming" } else { "install_incoming" })
  to_json_str(j_obj(out))
}

///|
#export_name("machineDaemonPlanResolveSoleRouteJson")
pub fn machine_daemon_plan_resolve_sole_route_json(candidates_json : String) -> String {
  let out : Map[String, Json] = Map([])
  let arr = parse_json_arr(candidates_json).unwrap_or([])
  let n = arr.length()
  if n == 0 {
    out["matched"] = j_int(0)
    out["healed"] = j_bool(false)
    out["winnerIndex"] = j_int(-1)
    out["evictIndices"] = j_arr([])
    return to_json_str(j_obj(out))
  }
  if n == 1 {
    let idx = match arr[0] {
      Json::Object(o) => json_num_opt(o, "index").unwrap_or(0.0).to_int()
      _ => 0
    }
    out["matched"] = j_int(1)
    out["healed"] = j_bool(false)
    out["winnerIndex"] = j_int(idx)
    out["evictIndices"] = j_arr([])
    return to_json_str(j_obj(out))
  }
  let mut best_pos = 0
  let mut best_seen = 0.0
  let mut best_conn = 0.0
  for i = 0; i < n; i = i + 1 {
    match arr[i] {
      Json::Object(o) => {
        let s = json_num_opt(o, "seenMs").unwrap_or(0.0)
        let c = json_num_opt(o, "connMs").unwrap_or(0.0)
        if i == 0 || machine_daemon_compare_recency(s, c, best_seen, best_conn) > 0 {
          best_pos = i
          best_seen = s
          best_conn = c
        }
      }
      _ => ()
    }
  }
  let winner_idx = match arr[best_pos] {
    Json::Object(o) => json_num_opt(o, "index").unwrap_or(0.0).to_int()
    _ => 0
  }
  let evict : Array[Json] = []
  for i = 0; i < n; i = i + 1 {
    if i == best_pos {
      continue
    }
    match arr[i] {
      Json::Object(o) =>
        match json_num_opt(o, "index") {
          Some(idx) => evict.push(j_num(idx))
          None => ()
        }
      _ => ()
    }
  }
  out["matched"] = j_int(n)
  out["healed"] = j_bool(true)
  out["winnerIndex"] = j_int(winner_idx)
  out["evictIndices"] = j_arr(evict)
  to_json_str(j_obj(out))
}

///|
#export_name("machineDaemonPlanStandbySlotsJson")
pub fn machine_daemon_plan_standby_slots_json(
  sessions_json : String,
  owner_user_id : String,
  filter_ids_json : String,
) -> String {
  let has_filter = match parse_json_arr(filter_ids_json) {
    Some(arr) => arr.length() > 0
    None => false
  }
  let filter_set : Map[String, Bool] = Map([])
  if has_filter {
    match parse_json_arr(filter_ids_json) {
      Some(arr) =>
        for item in arr {
          match item {
            Json::String(s) => filter_set[s] = true
            _ => ()
          }
        }
      None => ()
    }
  }
  let best_epoch : Map[String, Double] = Map([])
  let best_entry : Map[String, Json] = Map([])
  match parse_json_arr(sessions_json) {
    Some(arr) =>
      for item in arr {
        match item {
          Json::Object(s) => {
            if json_bool_or(s, "hasActivationPhase", false) || !json_bool_or(s, "isOpen", false) {
              continue
            }
            if json_str_opt(s, "ownerUserId").unwrap_or("") != owner_user_id {
              continue
            }
            let mid = json_str_opt(s, "machineId").unwrap_or("")
            if has_filter && !filter_set.contains(mid) {
              continue
            }
            let epoch = json_num_opt(s, "connectionEpoch").unwrap_or(0.0)
            match best_epoch.get(mid) {
              Some(prev) if prev > epoch => continue
              _ => ()
            }
            best_epoch[mid] = epoch
            let entry : Map[String, Json] = Map([])
            entry["warmCapable"] = j_bool(json_bool_or(s, "warmCapable", false))
            entry["slots"] = match s.get("slots") {
              Some(Json::Array(sl)) => j_arr(sl)
              _ => j_arr([])
            }
            best_entry[mid] = j_obj(entry)
          }
          _ => ()
        }
      }
    None => ()
  }
  to_json_str(j_obj(best_entry))
}

///|
#export_name("machineDaemonPlanDispatchGateJson")
pub fn machine_daemon_plan_dispatch_gate_json(
  has_activation_phase : Bool,
  msg_type : String,
) -> String {
  let out : Map[String, Json] = Map([])
  let is_act = msg_type == "machine_activation_prepare" || msg_type == "machine_activation_advance"
  if has_activation_phase && !is_act {
    out["action"] = j_str("error")
    out["code"] = j_str("machine_activation_fenced")
  } else if !has_activation_phase && is_act {
    out["action"] = j_str("error")
    out["code"] = j_str("machine_activation_context_required")
  } else if msg_type == "machine_standby_status" {
    out["action"] = j_str("standby_status")
  } else {
    out["action"] = j_str("execute")
    out["needsDeferredCompletion"] = j_bool(msg_type == "machine_text_task_result")
  }
  to_json_str(j_obj(out))
}

///|
#export_name("machineDaemonPlanDispatchPostJson")
pub fn machine_daemon_plan_dispatch_post_json(
  delivered : Bool,
  msg_type : String,
  snapshot_complete : Bool,
  msg_ok : Bool,
  msg_instance_id : String,
  has_receipt : Bool,
  receipt_phase : String,
  had_activation_phase : Bool,
) -> String {
  let out : Map[String, Json] = Map([])
  let mut activation_after = had_activation_phase
  let mut install_sole_and_catchup = false
  let mut set_phase = ""
  let mut clear_phase = false
  if delivered && has_receipt {
    set_phase = receipt_phase
    activation_after = true
    if receipt_phase == "stable_granted" || receipt_phase == "aborted" {
      clear_phase = true
      activation_after = false
      install_sole_and_catchup = true
    }
  }
  let remove_socket = msg_type == "unregister"
  let catchup_after = !remove_socket &&
    delivered &&
    !activation_after &&
    (msg_type == "machine_run_exited" ||
      msg_type == "machine_stop_result" ||
      (msg_type == "machine_run_snapshot" && snapshot_complete))
  let confirmed_stop = if msg_type == "machine_stop_result" && msg_ok {
    trim_js(msg_instance_id)
  } else {
    ""
  }
  out["setPhase"] = j_str(set_phase)
  out["clearPhase"] = j_bool(clear_phase)
  out["installSoleAndCatchup"] = j_bool(install_sole_and_catchup)
  out["removeSocket"] = j_bool(remove_socket)
  out["catchupAfter"] = j_bool(catchup_after)
  out["confirmedStopInstanceId"] = j_str(confirmed_stop)
  to_json_str(j_obj(out))
}

///|
#export_name("machineDaemonPlanDeliverPreparedGate")
pub fn machine_daemon_plan_deliver_prepared_gate(
  has_owner : Bool,
  socket_open : Bool,
  session_epoch : Double,
  input_epoch : Double,
) -> String {
  if !has_owner {
    "no_owner"
  } else if !socket_open {
    "evict_closed"
  } else if session_epoch != input_epoch {
    "epoch_mismatch"
  } else {
    "proceed"
  }
}
