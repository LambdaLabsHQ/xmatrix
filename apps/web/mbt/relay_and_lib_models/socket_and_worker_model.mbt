///| Pure socket pooling, frame routing, reconnect backoff, and warm LRU session pool
///| models for `human-shared-socket-worker.ts`, `reconnecting-socket.ts`, and
///| `warm-session-lru-pool.ts`.

///|
pub fn sw_pool_key(user_id : String, url : String, focus_key : String) -> String {
  user_id + "\u0000" + url + "\u0000" + focus_key
}

///|
pub fn sw_normalize_focus_key(has_focus : Bool, focus_key : String) -> String {
  if !has_focus {
    return "__default__"
  }
  let t = rlm_trim(focus_key)
  if t.length() > 0 { t } else { "__default__" }
}

///|
pub(all) struct MbtClientPrefix {
  valid : Bool
  client_id : String
  original_request_id : String
}

///|
pub fn sw_parse_client_prefix(prefixed_id : String) -> MbtClientPrefix {
  let sep = rlm_index_of(prefixed_id, ":", 0)
  if sep <= 1 || prefixed_id.code_unit_at(0).to_int() != 99 {
    return { valid: false, client_id: "", original_request_id: "" }
  }
  for i = 1; i < sep; i = i + 1 {
    let cu = prefixed_id.code_unit_at(i).to_int()
    if cu < 48 || cu > 57 {
      return { valid: false, client_id: "", original_request_id: "" }
    }
  }
  {
    valid: true,
    client_id: prefixed_id.unsafe_substring(start=0, end=sep),
    original_request_id: prefixed_id.unsafe_substring(start=sep + 1, end=prefixed_id.length()),
  }
}

///|
pub fn sw_should_immediate_idle_close(focus_key : String, auth_state : String, ready_state : Int) -> Bool {
  focus_key == "__default__" || auth_state != "authenticated" || ready_state != 1
}

///|
pub fn sw_should_force_destroy_on_detach(code : Int, remaining_clients : Int, auth_state : String) -> Bool {
  code == 4000 && (remaining_clients == 0 || auth_state != "authenticated")
}

///|
pub fn sw_plan_focus_switch(
  current_focus_key : String,
  next_focus_key : String,
  has_existing_target : Bool,
  current_client_count : Int,
) -> String {
  if current_focus_key == next_focus_key {
    "noop"
  } else if !has_existing_target && current_client_count == 1 {
    "rekey_in_place"
  } else {
    "move_to_target"
  }
}

///|
pub(all) struct MbtServerFrameRoute {
  action : String
  client_id : String
  original_request_id : String
  read_id : String
}

///|
pub fn sw_classify_server_frame(
  frame_type : String,
  has_req_id : Bool,
  req_id : String,
  has_auth_req_id : Bool,
  auth_req_id : String,
  has_auth_user_id : Bool,
  auth_user_id : String,
  entry_user_id : String,
  has_mapped_request : Bool,
) -> MbtServerFrameRoute {
  if has_auth_req_id && has_req_id && req_id == auth_req_id {
    if frame_type == "human_connected" {
      if has_auth_user_id && auth_user_id.length() > 0 && auth_user_id != entry_user_id {
        return { action: "auth_user_mismatch", client_id: "", original_request_id: "", read_id: "" }
      }
      return { action: "auth_connected", client_id: "", original_request_id: "", read_id: "" }
    }
    if frame_type == "agent_list" {
      return { action: "auth_agent_list", client_id: "", original_request_id: "", read_id: "" }
    }
    if frame_type == "error" {
      return { action: "auth_error", client_id: "", original_request_id: "", read_id: "" }
    }
  }
  if frame_type == "pong" {
    return { action: "pong", client_id: "", original_request_id: "", read_id: "" }
  }
  if has_req_id && req_id.length() > 0 {
    if has_mapped_request {
      return { action: "mapped_reply", client_id: "", original_request_id: "", read_id: "" }
    }
    let prefix = sw_parse_client_prefix(req_id)
    if prefix.valid {
      return {
        action: "prefixed_reply",
        client_id: prefix.client_id,
        original_request_id: prefix.original_request_id,
        read_id: "",
      }
    }
  }
  if frame_type == "browser_read_requested" {
    return {
      action: "browser_read",
      client_id: "",
      original_request_id: "",
      read_id: if has_req_id { req_id } else { "" },
    }
  }
  { action: "broadcast", client_id: "", original_request_id: "", read_id: "" }
}

///|
pub fn sw_classify_ping_send(
  ready_state : Int,
  ping_in_flight : Bool,
  last_pong_at : Double,
  now_ms : Double,
) -> String {
  if ready_state != 1 {
    "ignore"
  } else if !ping_in_flight && last_pong_at > 0.0 && now_ms - last_pong_at < 2000.0 {
    "coalesced_pong"
  } else if !ping_in_flight {
    "send_ping"
  } else {
    "wait_in_flight"
  }
}

///|
pub fn sw_select_browser_read_client(
  entry_user_id : String,
  client_closed : FixedArray[Bool],
  client_user_ids : FixedArray[String],
  client_roles : FixedArray[String],
  client_on_entry : FixedArray[Bool],
  client_has_entry : FixedArray[Bool],
) -> Int {
  let n = client_closed.length()
  // Tier 0: panel on this entry; 1: any on this entry; 2: panel in pool; 3: any in pool
  let mut best_tier = 4
  let mut best_idx = -1
  for i = 0; i < n; i = i + 1 {
    if client_closed[i] || client_user_ids[i] != entry_user_id {
      continue
    }
    let is_panel = client_roles[i] == "panel"
    let tier = if client_on_entry[i] {
      if is_panel { 0 } else { 1 }
    } else if client_has_entry[i] {
      if is_panel { 2 } else { 3 }
    } else {
      4
    }
    if tier < best_tier {
      best_tier = tier
      best_idx = i
      if best_tier == 0 {
        break
      }
    }
  }
  best_idx
}

///|
pub fn sw_find_expired_timestamps(
  timestamps : FixedArray[Double],
  now_ms : Double,
  ttl_ms : Double,
) -> FixedArray[Int] {
  let expired : Array[Int] = []
  for i = 0; i < timestamps.length(); i = i + 1 {
    if now_ms - timestamps[i] >= ttl_ms {
      expired.push(i)
    }
  }
  rlm_to_fixed_int(expired)
}

///|
pub fn rs_reconnect_delay_ms(
  attempt : Int,
  base_ms : Double,
  max_ms : Double,
  random_val : Double,
) -> Double {
  let exp = if attempt < 0 { 0 } else if attempt > 16 { 16 } else { attempt }
  let mut factor = 1.0
  for i = 0; i < exp; i = i + 1 {
    factor *= 2.0
  }
  let raw = base_ms * factor
  let ceiling = if max_ms < raw { max_ms } else { raw }
  ceiling / 2.0 + random_val * (ceiling / 2.0)
}

///|
pub fn rs_plan_resume_action(
  has_session : Bool,
  has_socket : Bool,
  suspended : Bool,
  ready_state : Int,
  has_wake : Bool,
) -> String {
  if !has_session {
    "none"
  } else if has_socket && suspended {
    "replace"
  } else if has_socket && ready_state == 1 {
    "probe"
  } else if !has_socket && has_wake {
    "replace"
  } else {
    "none"
  }
}

///|
pub fn rs_close_socket_action(has_dispose : Bool, ready_state : Int) -> String {
  if has_dispose {
    "dispose"
  } else if ready_state == 0 {
    "close_on_open"
  } else if ready_state == 1 {
    "close_now"
  } else {
    "none"
  }
}

///|
pub(all) struct MbtWarmPoolBudget {
  max_parked : Int
  idle_ttl_ms : Int
}

///|
pub fn wp_session_pool_budget(is_mobile : Bool) -> MbtWarmPoolBudget {
  if is_mobile {
    { max_parked: 2, idle_ttl_ms: 30000 }
  } else {
    { max_parked: 6, idle_ttl_ms: 120000 }
  }
}

///|
pub fn wp_normalize_pool_config(max_parked : Int, idle_ttl_ms : Int) -> MbtWarmPoolBudget {
  {
    max_parked: if max_parked < 1 { 1 } else { max_parked },
    idle_ttl_ms: if idle_ttl_ms < 1000 { 1000 } else { idle_ttl_ms },
  }
}

///|
pub fn wp_plan_lru_evictions(
  parked_keys : FixedArray[String],
  protected_key : String,
  max_parked : Int,
) -> FixedArray[String] {
  let n = parked_keys.length()
  if n <= max_parked {
    return []
  }
  let evict : Array[String] = []
  let mut remaining = n
  for i = 0; i < n; i = i + 1 {
    if remaining <= max_parked {
      break
    }
    let k = parked_keys[i]
    if k == protected_key {
      break
    }
    evict.push(k)
    remaining -= 1
  }
  rlm_to_fixed_str(evict)
}

///|
pub fn wp_plan_acquire_action(
  has_active : Bool,
  active_reusable : Bool,
  has_parked : Bool,
  parked_reusable : Bool,
) -> String {
  if has_active && active_reusable {
    "reuse_active"
  } else if has_parked && parked_reusable {
    if has_active { "discard_active_reuse_parked" } else { "reuse_parked" }
  } else if has_active && has_parked {
    "discard_both_create"
  } else if has_active {
    "discard_active_create"
  } else if has_parked {
    "discard_parked_create"
  } else {
    "create_fresh"
  }
}

///|
pub fn wp_plan_prewarm_action(
  has_active : Bool,
  has_parked : Bool,
  parked_reusable : Bool,
) -> String {
  if has_active {
    "noop"
  } else if has_parked && parked_reusable {
    "touch"
  } else if has_parked {
    "evict_and_park"
  } else {
    "park"
  }
}

///|
pub(all) struct MbtPendingQueuePlan {
  remove_index : Int
  should_push : Bool
}

///|
pub fn sw_plan_pending_queue(
  existing_types : FixedArray[String],
  existing_channels : FixedArray[String],
  new_type : String,
  new_channel : String,
  max_len : Int,
) -> MbtPendingQueuePlan {
  let mut remove_idx = -1
  if new_type == "user_watch_channel_live" && new_channel.length() > 0 {
    for i = 0; i < existing_types.length(); i = i + 1 {
      if existing_types[i] == "user_watch_channel_live" && existing_channels[i] == new_channel {
        remove_idx = i
        break
      }
    }
  }
  let next_len = if remove_idx >= 0 { existing_types.length() - 1 } else { existing_types.length() }
  { remove_index: remove_idx, should_push: next_len < max_len }
}

///|
pub fn sw_plan_liveness_clients(
  closed_flags : FixedArray[Bool],
  missed_pings : FixedArray[Int],
) -> FixedArray[String] {
  FixedArray::makei(closed_flags.length(), fn(i) {
    if closed_flags[i] {
      "skip"
    } else if missed_pings[i] >= 2 {
      "evict"
    } else {
      "ping"
    }
  })
}
