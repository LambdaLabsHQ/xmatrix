///|
let evidence_limit : Int = 4

///|
let max_duration_ms : Double = 120000.0

///|
fn is_valid_evidence_operation(s : String) -> Bool {
  let len = s.length()
  if len < 1 || len > 120 || !is_ascii_lower(s.code_unit_at(0).to_int()) {
    return false
  }
  for i = 1; i < len; i = i + 1 {
    let c = s.code_unit_at(i).to_int()
    if !is_ascii_lower(c) &&
      !is_ascii_digit(c) &&
      c != 0x5F &&
      c != 0x2E &&
      c != 0x3A &&
      c != 0x2D {
      return false
    }
  }
  true
}

///|
fn is_valid_evidence_shard_id(s : String) -> Bool {
  let len = s.length()
  if len < 1 || len > 80 {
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
      c != 0x5F &&
      c != 0x2E &&
      c != 0x3A &&
      c != 0x2D {
      return false
    }
  }
  true
}

///|
fn is_valid_evidence_query_name(s : String) -> Bool {
  let len = s.length()
  if len < 1 || len > 160 || !is_ascii_lower(s.code_unit_at(0).to_int()) {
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
fn is_five_char_sqlstate(s : String) -> Bool {
  if s.length() != 5 {
    return false
  }
  for i = 0; i < 5; i = i + 1 {
    let c = s.code_unit_at(i).to_int()
    if !is_ascii_digit(c) && !is_ascii_upper(c) {
      return false
    }
  }
  true
}

///|
fn is_valid_evidence_code(code : String) -> Bool {
  is_evidence_code_exact(code) || is_five_char_sqlstate(code)
}

///|
fn is_valid_evidence_statement(s : String) -> Bool {
  s == "single_read" || s == "transaction"
}

///|
fn is_valid_evidence_phase(s : String) -> Bool {
  s == "pool_checkout" ||
  s == "begin" ||
  s == "sql" ||
  s == "commit" ||
  s == "rollback"
}

///|
fn is_valid_evidence_key(k : String) -> Bool {
  match k {
    "operation"
    | "shardId"
    | "statement"
    | "phase"
    | "queryName"
    | "code"
    | "durationMs"
    | "session"
    | "lockWait"
    | "queryWait"
    | "driverReason"
    | "retryAfterMs" => true
    _ => false
  }
}

///|
fn is_valid_bounded_duration(j : Json) -> Double? {
  match json_as_safe_int(j) {
    Some(n) if n >= 0.0 && n <= max_duration_ms => Some(n)
    _ => None
  }
}

///|
fn validate_session_json(j : Json) -> Json? {
  let obj = match json_as_plain_object(j) {
    Some(m) => m
    None => return None
  }
  let keys : FixedArray[String] = [
    "wallMs",
    "queueMs",
    "checkoutMs",
    "beginMs",
    "sqlMs",
    "sqlMaxMs",
    "commitMs",
    "roundTrips",
    "queries",
  ]
  if obj.length() != keys.length() {
    return None
  }
  let out : Map[String, Json] = Map([])
  for i = 0; i < keys.length(); i = i + 1 {
    let key = keys[i]
    match obj.get(key) {
      Some(val) =>
        match is_valid_bounded_duration(val) {
          Some(n) => out[key] = Json::number(n)
          None => return None
        }
      None => return None
    }
  }
  Some(Json::object(out))
}

///|
fn is_valid_lock_wait_state(s : String) -> Bool {
  s == "active" ||
  s == "idle in transaction" ||
  s == "idle in transaction (aborted)" ||
  s == "idle" ||
  s == "unknown"
}

///|
fn is_valid_lock_wait_type(s : String) -> Bool {
  match s {
    "Lock"
    | "Client"
    | "IO"
    | "IPC"
    | "LWLock"
    | "Timeout"
    | "Activity"
    | "BufferPin"
    | "none"
    | "other" => true
    _ => false
  }
}

///|
fn is_valid_lock_wait_owner(s : String) -> Bool {
  match s {
    "execution-report" | "runtime" | "message" | "launch" | "catalog" | "other" =>
      return true
    _ => ()
  }
  if !str_starts_with(s, "op:") {
    return false
  }
  let len = s.length()
  if len < 4 || len > 65 || !is_ascii_lower(s.code_unit_at(3).to_int()) {
    return false
  }
  for i = 4; i < len; i = i + 1 {
    let c = s.code_unit_at(i).to_int()
    if !is_ascii_lower(c) &&
      !is_ascii_digit(c) &&
      c != 0x5F &&
      c != 0x2E &&
      c != 0x3A &&
      c != 0x2D {
      return false
    }
  }
  true
}

///|
fn is_valid_content_lock_query(s : String) -> Bool {
  match s {
    "channel_capability_content_new_work_v3"
    | "channel_capability_content_terminalize_v3"
    | "content_authorize_user_v2"
    | "content_authorize_agent_v3"
    | "content_idempotency_read_v1"
    | "content_restricted_object_fence_v1"
    | "content_restricted_retirement_v1"
    | "content_intent_existing_v1"
    | "content_intent_gc_cancel_v1"
    | "content_intent_insert_v1"
    | "content_decision_intent_mark_v1"
    | "content_ref_existing_v1"
    | "content_ref_intent_lock_v1"
    | "content_object_insert_v1"
    | "content_object_lock_v1"
    | "content_ref_insert_v1"
    | "content_object_holders_v1"
    | "content_ref_owner_hold_v1"
    | "content_ref_intent_consume_v1"
    | "content_ref_gc_cancel_v1"
    | "storage_usage_meter_v1"
    | "storage_usage_open_v1"
    | "official_space_billing_mutex_v1"
    | "official_space_apple_pending_v1"
    | "official_space_seat_subscription_v1"
    | "official_space_seat_count_v1"
    | "content_head_advance_v1"
    | "content_outbox_v1"
    | "content_idempotency_write_v1"
    | "content_commit_batch_v1"
    | "unclassified" => true
    _ => false
  }
}

///|
fn validate_lock_wait_backend(j : Json) -> Json? {
  let obj = match json_as_plain_object(j) {
    Some(m) => m
    None => return None
  }
  let mut valid_keys = true
  obj.each(fn(k, _v) {
    match k {
      "state"
      | "wait"
      | "owner"
      | "ageMs"
      | "queryName"
      | "queryAgeMs"
      | "stateAgeMs" => ()
      _ => valid_keys = false
    }
  })
  if !valid_keys {
    return None
  }
  let state = match obj.get("state") {
    Some(String(s)) if is_valid_lock_wait_state(s) => s
    _ => return None
  }
  let wait = match obj.get("wait") {
    Some(String(s)) if is_valid_lock_wait_type(s) => s
    _ => return None
  }
  let owner = match obj.get("owner") {
    Some(String(s)) if is_valid_lock_wait_owner(s) => s
    _ => return None
  }
  let age_ms = match obj.get("ageMs") {
    Some(v) =>
      match is_valid_bounded_duration(v) {
        Some(n) => n
        None => return None
      }
    None => return None
  }
  let out : Map[String, Json] = Map([])
  out["state"] = Json::string(state)
  out["wait"] = Json::string(wait)
  out["owner"] = Json::string(owner)
  out["ageMs"] = Json::number(age_ms)
  match obj.get("queryName") {
    None => ()
    Some(v) if json_is_sentinel_undefined(v) => ()
    Some(String(s)) if is_valid_content_lock_query(s) =>
      out["queryName"] = Json::string(s)
    _ => return None
  }
  match obj.get("queryAgeMs") {
    None => ()
    Some(v) if json_is_sentinel_undefined(v) => ()
    Some(v) =>
      match is_valid_bounded_duration(v) {
        Some(n) => out["queryAgeMs"] = Json::number(n)
        None => return None
      }
  }
  match obj.get("stateAgeMs") {
    None => ()
    Some(v) if json_is_sentinel_undefined(v) => ()
    Some(v) =>
      match is_valid_bounded_duration(v) {
        Some(n) => out["stateAgeMs"] = Json::number(n)
        None => return None
      }
  }
  Some(Json::object(out))
}

///|
fn validate_postgres_lock_wait_json(j : Json) -> Json? {
  let obj = match json_as_plain_object(j) {
    Some(m) => m
    None => return None
  }
  let mut valid_keys = true
  obj.each(fn(k, _v) {
    if k != "status" && k != "waiter" && k != "blockers" {
      valid_keys = false
    }
  })
  if !valid_keys {
    return None
  }
  let status = match obj.get("status") {
    Some(String(s)) if s == "sampled" ||
      s == "missing" ||
      s == "busy" ||
      s == "capacity" ||
      s == "unavailable" => s
    _ => return None
  }
  let raw_blockers : Array[Json] = match obj.get("blockers") {
    None => []
    Some(v) if json_is_sentinel_undefined(v) => []
    Some(Array(arr)) => arr
    _ => return None
  }
  if raw_blockers.length() > evidence_limit {
    return None
  }
  let out : Map[String, Json] = Map([])
  out["status"] = Json::string(status)
  if status == "sampled" {
    match obj.get("waiter") {
      Some(w) =>
        match validate_lock_wait_backend(w) {
          Some(clean_w) => out["waiter"] = clean_w
          None => return None
        }
      None => return None
    }
  } else {
    match obj.get("waiter") {
      None => ()
      Some(v) if json_is_sentinel_undefined(v) => ()
      _ => return None
    }
    if raw_blockers.length() > 0 {
      return None
    }
  }
  let clean_blockers : Array[Json] = []
  for i = 0; i < raw_blockers.length(); i = i + 1 {
    match validate_lock_wait_backend(raw_blockers[i]) {
      Some(b) => clean_blockers.push(b)
      None => return None
    }
  }
  out["blockers"] = Json::array(clean_blockers)
  Some(Json::object(out))
}

///|
fn validate_single_evidence_item(j : Json) -> Json? {
  let obj = match json_as_plain_object(j) {
    Some(m) => m
    None => return None
  }
  let mut valid_keys = true
  obj.each(fn(k, _v) {
    if !is_valid_evidence_key(k) {
      valid_keys = false
    }
  })
  if !valid_keys {
    return None
  }
  let operation = match obj.get("operation") {
    Some(String(s)) if is_valid_evidence_operation(s) => s
    _ => return None
  }
  let shard_id = match obj.get("shardId") {
    Some(String(s)) if is_valid_evidence_shard_id(s) => s
    _ => return None
  }
  let statement = match obj.get("statement") {
    Some(String(s)) if is_valid_evidence_statement(s) => s
    _ => return None
  }
  let phase = match obj.get("phase") {
    Some(String(s)) if is_valid_evidence_phase(s) => s
    _ => return None
  }
  let query_name = match obj.get("queryName") {
    Some(String(s)) if is_valid_evidence_query_name(s) => s
    _ => return None
  }
  let code = match obj.get("code") {
    Some(String(s)) if is_valid_evidence_code(s) => s
    _ => return None
  }
  let duration_ms = match obj.get("durationMs") {
    Some(v) =>
      match is_valid_bounded_duration(v) {
        Some(n) => n
        None => return None
      }
    None => return None
  }

  let out : Map[String, Json] = Map([])
  out["operation"] = Json::string(operation)
  out["shardId"] = Json::string(shard_id)
  out["statement"] = Json::string(statement)
  out["phase"] = Json::string(phase)
  out["queryName"] = Json::string(query_name)
  out["code"] = Json::string(code)
  out["durationMs"] = Json::number(duration_ms)

  match obj.get("retryAfterMs") {
    None => ()
    Some(v) => {
      if code != "DATABASE_CIRCUIT_OPEN" || phase != "pool_checkout" {
        return None
      }
      match json_as_safe_int(v) {
        Some(n) if n >= 1.0 && n <= connectivity_max_cooldown_ms =>
          out["retryAfterMs"] = Json::number(n)
        _ => return None
      }
    }
  }
  match obj.get("driverReason") {
    None => ()
    Some(String(s)) if code == "CONNECTION_TERMINATED" &&
      is_valid_driver_termination_reason(s) =>
      out["driverReason"] = Json::string(s)
    _ => return None
  }
  match obj.get("session") {
    None => ()
    Some(v) =>
      match validate_session_json(v) {
        Some(s) => out["session"] = s
        None => return None
      }
  }
  match obj.get("lockWait") {
    None => ()
    Some(v) =>
      match validate_postgres_lock_wait_json(v) {
        Some(lw) => out["lockWait"] = lw
        None => return None
      }
  }
  match obj.get("queryWait") {
    None => ()
    Some(v) =>
      match validate_postgres_lock_wait_json(v) {
        Some(qw) => out["queryWait"] = qw
        None => return None
      }
  }
  Some(Json::object(out))
}

///|
fn validate_evidence_array(j : Json) -> Array[Json] {
  let arr = match j {
    Array(items) => items
    _ => return []
  }
  if arr.length() > evidence_limit {
    return []
  }
  let out : Array[Json] = []
  for i = 0; i < arr.length(); i = i + 1 {
    match validate_single_evidence_item(arr[i]) {
      Some(clean) => out.push(clean)
      None => return []
    }
  }
  out
}

///|
fn clamp_duration_double(v : Double) -> Double {
  if v != v {
    return -1.0
  }
  let rounded = v.round()
  if rounded < 0.0 {
    0.0
  } else if rounded > max_duration_ms {
    max_duration_ms
  } else {
    rounded
  }
}

///|
#export_name("parseDatabaseFailureEvidenceJson")
pub fn parse_database_failure_evidence_json(sentinel_json : String) -> String {
  let root = match json_unwrap_envelope(sentinel_json) {
    Some(v) => v
    None => return "[]"
  }
  Json::array(validate_evidence_array(root)).stringify()
}

///|
#export_name("normalizeDatabaseFailureEvidenceJson")
pub fn normalize_database_failure_evidence_json(
  sentinel_json : String,
  is_error : Bool,
  error_message : String,
  is_circuit_open : Bool,
  circuit_retry_after_ms : Double,
) -> String {
  let root = match json_unwrap_envelope(sentinel_json) {
    Some(v) => v
    None => return "[]"
  }
  let obj = match json_as_plain_object(root) {
    Some(m) => m
    None => return "[]"
  }
  let copy : Map[String, Json] = Map([])
  obj.each(fn(k, v) { copy[k] = v })

  let raw_code = match obj.get("code") {
    Some(String(s)) => ascii_to_upper(s)
    _ => return "[]"
  }
  let normalized_code = if is_valid_evidence_code(raw_code) {
    raw_code
  } else {
    "DATABASE_ERROR"
  }
  copy["code"] = Json::string(normalized_code)

  if raw_code == "CONNECTION_TERMINATED" && is_error {
    match driver_termination_reason_for_message(error_message) {
      Some(reason) => copy["driverReason"] = Json::string(reason)
      None => ()
    }
  }
  if is_circuit_open {
    copy["retryAfterMs"] = Json::number(circuit_retry_after_ms)
  }
  match obj.get("durationMs") {
    Some(Number(n, ..)) => copy["durationMs"] = Json::number(clamp_duration_double(n))
    _ => return "[]"
  }
  match obj.get("session") {
    None => ()
    Some(v) if json_is_sentinel_undefined(v) => copy.remove("session")
    Some(v) =>
      match json_as_plain_object(v) {
        Some(sess) => {
          let keys : FixedArray[String] = [
            "wallMs",
            "queueMs",
            "checkoutMs",
            "beginMs",
            "sqlMs",
            "sqlMaxMs",
            "commitMs",
            "roundTrips",
            "queries",
          ]
          let norm_sess : Map[String, Json] = Map([])
          for i = 0; i < keys.length(); i = i + 1 {
            let k = keys[i]
            match sess.get(k) {
              Some(Number(n, ..)) =>
                norm_sess[k] = Json::number(clamp_duration_double(n))
              _ => return "[]"
            }
          }
          copy["session"] = Json::object(norm_sess)
        }
        None => return "[]"
      }
  }
  match validate_single_evidence_item(Json::object(copy)) {
    Some(clean) => Json::array([clean]).stringify()
    None => "[]"
  }
}

///|
#export_name("encodeDatabaseFailureExtrasJson")
pub fn encode_database_failure_extras_json(attempts_json : String) -> String {
  let parsed = @json.parse(attempts_json) catch { _ => return "{}" }
  let arr = match parsed {
    Array(items) => items
    _ => return "{}"
  }
  if arr.length() == 0 {
    return "{}"
  }
  let extras : Map[String, Json] = Map([])
  extras["database_failure_attempts"] = Json::string(attempts_json)
  let cap = if arr.length() < evidence_limit {
    arr.length()
  } else {
    evidence_limit
  }
  for i = 0; i < cap; i = i + 1 {
    let slot = (i + 1).to_string()
    match arr[i] {
      Object(m) => {
        let core : Map[String, Json] = Map([])
        m.each(fn(k, v) {
          if k == "lockWait" {
            extras["database_lock_wait_" + slot] = Json::string(v.stringify())
          } else if k == "queryWait" {
            extras["database_read_wait_" + slot] = Json::string(v.stringify())
          } else {
            core[k] = v
          }
        })
        extras["database_failure_" + slot] = Json::string(
          Json::object(core).stringify(),
        )
      }
      _ => ()
    }
  }
  Json::object(extras).stringify()
}

///|
#export_name("parseDatabaseFailureExtrasJson")
pub fn parse_database_failure_extras_json(
  failure_slots : FixedArray[String],
  lock_wait_slots : FixedArray[String],
  read_wait_slots : FixedArray[String],
  legacy_attempts : String,
) -> String {
  let split : Array[Json] = []
  let slots = if failure_slots.length() < evidence_limit {
    failure_slots.length()
  } else {
    evidence_limit
  }
  for i = 0; i < slots; i = i + 1 {
    let raw = failure_slots[i]
    if raw.length() == 0 || raw.length() > 4096 {
      continue
    }
    let parsed = @json.parse(raw) catch { _ => continue }
    let entry_map = match json_as_plain_object(parsed) {
      Some(m) => m
      None => continue
    }
    let entry : Map[String, Json] = Map([])
    entry_map.each(fn(k, v) { entry[k] = v })
    if i < lock_wait_slots.length() {
      let raw_lock = lock_wait_slots[i]
      if raw_lock.length() > 0 && raw_lock.length() <= 4096 {
        let parsed_lock : Json? = Some(@json.parse(raw_lock)) catch {
          _ => None
        }
        match parsed_lock {
          Some(lj) =>
            match validate_postgres_lock_wait_json(lj) {
              Some(clean_lw) => entry["lockWait"] = clean_lw
              None => ()
            }
          None => ()
        }
      }
    }
    if i < read_wait_slots.length() {
      let raw_read = read_wait_slots[i]
      if raw_read.length() > 0 && raw_read.length() <= 4096 {
        let parsed_read : Json? = Some(@json.parse(raw_read)) catch {
          _ => None
        }
        match parsed_read {
          Some(rj) =>
            match validate_postgres_lock_wait_json(rj) {
              Some(clean_rw) => entry["queryWait"] = clean_rw
              None => ()
            }
          None => ()
        }
      }
    }
    match validate_single_evidence_item(Json::object(entry)) {
      Some(clean) => split.push(clean)
      None => ()
    }
  }
  if split.length() > 0 {
    return Json::array(split).stringify()
  }
  if legacy_attempts.length() > 0 && legacy_attempts.length() <= 8192 {
    let parsed_legacy = @json.parse(legacy_attempts) catch { _ => return "[]" }
    return Json::array(validate_evidence_array(parsed_legacy)).stringify()
  }
  "[]"
}
