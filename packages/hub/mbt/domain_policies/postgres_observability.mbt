///|
pub(all) struct MbtPostgresObservabilityPoint {
  blobs : FixedArray[String]
  doubles : FixedArray[Double]
}

///|
pub(all) struct MbtPostgresQueryPointInput {
  operation : String
  queryName : String
  shardId : String?
  outcome : String
  errorCode : String?
  durationMs : Double
  rowCount : Double
  resultBytes : Double
  slow : Bool
  version : String
  sampleRateRaw : String?
  sampled : Bool
  hasConnectivity : Bool
  connState : String
  connFailureCode : String?
  connFailureOperation : String
  connFailureQuery : String
  connRetryAfterMs : Double
  connFailureAgeMs : Double
  connFailureCount : Double
  evidenceCodes : FixedArray[String]
}

///|
pub(all) struct MbtPostgresSessionPointInput {
  operation : String
  shardId : String?
  outcome : String
  errorCode : String?
  wallMs : Double
  rows : Double
  nestedIn : String?
  version : String
  sampleRateRaw : String?
  sampled : Bool
  segments : FixedArray[Double]
  evidenceCodes : FixedArray[String]
}

///|
fn is_pg_operation_family(family : String) -> Bool {
  match family {
    "account-deletion" | "admin" | "agent" | "agent_inbox" | "agent-profile" |
    "app" | "assistant-memory" | "auth" | "automation" | "billing" |
    "billing-checkout" | "block_evaluation_trace" | "channel" |
    "channel-catalog" | "channel-purge" | "content" | "cross-space-read" |
    "decision" | "document" | "governance" | "human-profile" | "launch" |
    "machine" | "machine-control" | "machine-lifecycle" | "machine-request" |
    "membership" | "message" | "norn" | "page" | "postgres" |
    "preference-canary" | "projection-recovery" | "reborn" | "registration" |
    "reply-recovery" | "role" | "runtime" | "scheduler" | "secret-broker" |
    "secret-value" | "shared-memory" | "slack-oauth" | "space" |
    "space-invite" | "space-secret" | "space-join" | "space-join-request" |
    "space-placement" | "trace-access" | "transfer" | "user-preference" |
    "wake" | "workspace" => true
    _ => false
  }
}

///|
fn is_agent_launch_stage(stage : String) -> Bool {
  match stage {
    "message_commit_to_interpret" | "launch_resolve" | "launch_context" |
    "launch_decision" | "launch_prepare" | "directory_publish" |
    "command_issue" | "reverse_wake" | "daemon_claim" | "daemon_admit" |
    "daemon_spawn" | "instance_connect" | "first_reply_append" => true
    _ => false
  }
}

///|
fn is_pg_query_name(s : String) -> Bool {
  let len = s.length()
  if len < 1 || len > 96 || !is_ascii_lower(s.code_unit_at(0).to_int()) {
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
fn is_pg_operation_name(s : String) -> Bool {
  let len = s.length()
  if len < 1 || len > 120 || !is_ascii_lower(s.code_unit_at(0).to_int()) {
    return false
  }
  for i = 1; i < len; i = i + 1 {
    let c = s.code_unit_at(i).to_int()
    if !is_ascii_lower(c) && !is_ascii_digit(c) &&
      c != 0x5F && c != 0x2E && c != 0x3A && c != 0x2D {
      return false
    }
  }
  true
}

///|
fn is_pg_shard_id(s : String) -> Bool {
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
    if !is_ascii_lower(c) && !is_ascii_digit(c) &&
      c != 0x5F && c != 0x2E && c != 0x3A && c != 0x2D {
      return false
    }
  }
  true
}

///|
fn is_pg_sqlstate(s : String) -> Bool {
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
fn pg_safe_error_code(value : String?, evidence_codes : FixedArray[String]) -> String {
  match value {
    None => "DATABASE_ERROR"
    Some(raw) => {
      let norm = ascii_to_upper(trim_js(raw))
      if norm.length() == 0 {
        return "DATABASE_ERROR"
      }
      if is_pg_sqlstate(norm) {
        return norm
      }
      for i = 0; i < evidence_codes.length(); i = i + 1 {
        if evidence_codes[i] == norm {
          return norm
        }
      }
      "DATABASE_ERROR"
    }
  }
}

///|
fn pg_safe_row_count(v : Double) -> Double {
  if is_safe_nonneg_int_double(v) { v } else { 0.0 }
}

///|
fn pg_safe_duration(v : Double) -> Double {
  if is_finite_double(v) && v >= 0.0 { v } else { 0.0 }
}

///|
fn pg_first_dot_segment(s : String) -> String {
  let dot = str_index_of_char_from(s, 0x2E, 0)
  if dot < 0 { s } else { slice_str(s, 0, dot) }
}

///|
fn pg_operation_stage(value : String) -> String {
  if value == "postgres.readiness" {
    return "postgres.readiness"
  }
  if str_starts_with(value, "channel-catalog.page") ||
    str_starts_with(value, "channel-catalog.attention") {
    return "postgres.catalog"
  }
  if str_starts_with(value, "channel-catalog.resolve") {
    return "postgres.resolve"
  }
  if str_starts_with(value, "message.history") {
    return "postgres.history"
  }
  if str_starts_with(value, "channel.direct-find") {
    return "postgres.direct"
  }
  if str_starts_with(value, "message.") {
    return "postgres.message"
  }
  if str_starts_with(value, "agent-profile.launch.") ||
    str_starts_with(value, "runtime.summon") ||
    str_starts_with(value, "runtime.agent-launch") ||
    str_starts_with(value, "launch.") {
    return "postgres.launch"
  }
  if str_starts_with(value, "runtime.instance_connect") {
    return "postgres.instance-connect"
  }
  if str_starts_with(value, "runtime.machine-lifecycle") {
    return "postgres.machine-lifecycle"
  }
  if str_starts_with(value, "runtime.") {
    return "postgres.runtime"
  }
  if str_starts_with(value, "machine.") || str_starts_with(value, "machine-control.") {
    return "postgres.machine"
  }
  let family = pg_first_dot_segment(value)
  if is_pg_operation_family(family) { "postgres." + family } else { "other" }
}

///|
fn pg_query_stage(raw_op : String, op : String, qname : String) -> String {
  if op == "postgres.readiness" && qname == "postgres_health_v1" {
    return "postgres_health_v1"
  }
  match qname {
    "database_phase_pool_checkout_v1" => return "phase.pool_checkout"
    "database_phase_begin_v1" => return "phase.begin"
    "database_phase_configure_v1" => return "phase.configure"
    "database_phase_commit_v1" => return "phase.commit"
    "database_phase_rollback_v1" => return "phase.rollback"
    _ => ()
  }
  if str_starts_with(raw_op, "agent-profile.launch.") {
    return "launch_resolve"
  }
  if str_starts_with(raw_op, "runtime.summon") {
    if str_starts_with(qname, "runtime_summon_v2_profiles_exact_") ||
      str_starts_with(qname, "runtime_summon_v2_workspaces_exact_") {
      return "launch_resolve"
    }
    return "launch_prepare"
  }
  if str_starts_with(raw_op, "launch.directory-publish") ||
    str_starts_with(raw_op, "launch.directory_publish.") {
    return "directory_publish"
  }
  if raw_op == "machine-control.issue" || raw_op == "machine-control.issue_batch" {
    return "command_issue"
  }
  if raw_op == "machine-control.claim" {
    return "daemon_claim"
  }
  if str_starts_with(raw_op, "runtime.machine-lifecycle.machine_spawn_result") {
    return "daemon_spawn"
  }
  if str_starts_with(raw_op, "runtime.instance_connect") {
    return "instance_connect"
  }
  if op == "postgres.catalog" && str_starts_with(qname, "channel_catalog_") {
    return "catalog.sql"
  }
  if op == "postgres.resolve" && str_starts_with(qname, "channel_catalog_") {
    return "resolve.sql"
  }
  if op == "postgres.history" && str_starts_with(qname, "message_") {
    return "history.sql"
  }
  if op == "postgres.message" && str_starts_with(qname, "message_") {
    return "message.sql"
  }
  if op == "postgres.direct" && str_starts_with(qname, "channel_direct_") {
    return "direct.sql"
  }
  if op == "postgres.launch" &&
    (str_starts_with(qname, "runtime_summon_") ||
     str_starts_with(qname, "runtime_agent_launch_") ||
     str_starts_with(qname, "agent_launch_")) {
    return "launch.sql"
  }
  if op == "postgres.instance-connect" && str_starts_with(qname, "runtime_instance_connect_") {
    return "instance_connect.sql"
  }
  if op == "postgres.machine-lifecycle" && str_starts_with(qname, "machine_lifecycle_") {
    return "machine_lifecycle.sql"
  }
  if op == "postgres.runtime" && str_starts_with(qname, "runtime_") {
    return "runtime.sql"
  }
  if op == "postgres.machine" && str_starts_with(qname, "machine_") {
    return "machine.sql"
  }
  if op == "other" { "other" } else { "sql" }
}

///|
fn pg_operation_name(value : String) -> String {
  if is_pg_operation_name(value) && is_pg_operation_family(pg_first_dot_segment(value)) {
    value
  } else {
    "other"
  }
}

///|
fn pg_shard(value : String?) -> String {
  match value {
    Some(v) => if is_pg_shard_id(v) { v } else { "other" }
    None => "other"
  }
}

///|
fn pg_version(raw : String) -> String {
  let t = trim_js(raw)
  if t.length() == 0 { "unknown" } else { slice_str(t, 0, 40) }
}

///|
#export_name("postgresSampleRate")
pub fn postgres_sample_rate(raw : String?, fallback : Int) -> Int {
  match raw {
    None => fallback
    Some(s) => {
      let t = trim_js(s)
      let parsed = parse_nonneg_int(t)
      if parsed >= 1 && parsed <= 10000 { parsed } else { fallback }
    }
  }
}

///|
fn pg_retention(rate : Int, outcome : String, slow : Bool, sampled : Bool) -> (String, Double)? {
  if outcome != "ok" {
    return Some(("error", 1.0))
  }
  if slow {
    return Some(("slow", 1.0))
  }
  if rate == 1 {
    return Some(("all", 1.0))
  }
  if sampled { Some(("sampled", rate.to_double())) } else { None }
}

///|
#export_name("buildPostgresQueryPoint")
pub fn build_postgres_query_point(
  input : MbtPostgresQueryPointInput,
) -> MbtPostgresObservabilityPoint? {
  let operation = pg_operation_stage(input.operation)
  let stage = pg_query_stage(input.operation, operation, input.queryName)
  let outcome = if input.outcome == "ok" || input.outcome == "error" || input.outcome == "row_limit" {
    input.outcome
  } else {
    "error"
  }
  let rate = postgres_sample_rate(input.sampleRateRaw, 10)
  let (reason, weight) = match pg_retention(rate, outcome, input.slow, input.sampled) {
    Some(r) => r
    None => return None
  }
  let err_code = match input.errorCode {
    Some(ec) => if ec.length() > 0 { pg_safe_error_code(Some(ec), input.evidenceCodes) } else { "none" }
    None => "none"
  }
  let blobs : Array[String] = [
    "query",
    operation,
    stage,
    pg_shard(input.shardId),
    outcome,
    err_code,
    pg_version(input.version),
    "cache_disabled",
    if is_pg_query_name(input.queryName) { input.queryName } else { "other" },
    reason,
    pg_operation_name(input.operation),
  ]
  let doubles : Array[Double] = [
    pg_safe_duration(input.durationMs),
    pg_safe_row_count(input.rowCount),
    if input.slow { 1.0 } else { 0.0 },
    weight,
    pg_safe_row_count(input.resultBytes),
  ]
  if input.hasConnectivity {
    let cstate = if input.connState == "open" || input.connState == "half_open" {
      input.connState
    } else {
      "other"
    }
    blobs.push(cstate)
    blobs.push(pg_safe_error_code(input.connFailureCode, input.evidenceCodes))
    blobs.push(pg_operation_name(input.connFailureOperation))
    blobs.push(if is_pg_query_name(input.connFailureQuery) { input.connFailureQuery } else { "other" })
    doubles.push(pg_safe_duration(input.connRetryAfterMs))
    doubles.push(pg_safe_duration(input.connFailureAgeMs))
    doubles.push(pg_safe_row_count(input.connFailureCount))
  }
  Some({
    blobs: to_fixed_array(blobs),
    doubles: FixedArray::from_array(doubles),
  })
}

///|
#export_name("buildPostgresSessionPoint")
pub fn build_postgres_session_point(
  input : MbtPostgresSessionPointInput,
) -> MbtPostgresObservabilityPoint? {
  let wall_ms = pg_safe_duration(input.wallMs)
  let slow = wall_ms >= 500.0
  let outcome = if input.outcome == "ok" || input.outcome == "rollback" {
    input.outcome
  } else {
    "error"
  }
  let has_nested = match input.nestedIn {
    Some(n) => n.length() > 0
    None => false
  }
  let (reason, weight) = if has_nested {
    ("nested", 1.0)
  } else {
    let rate = postgres_sample_rate(input.sampleRateRaw, 1)
    let ret_outcome = if outcome == "error" { "error" } else { "ok" }
    match pg_retention(rate, ret_outcome, slow, input.sampled) {
      Some(r) => r
      None => return None
    }
  }
  let err_code = match input.errorCode {
    Some(ec) => if ec.length() > 0 { pg_safe_error_code(Some(ec), input.evidenceCodes) } else { "none" }
    None => "none"
  }
  let nested_blob = match input.nestedIn {
    Some(n) => if n.length() > 0 { pg_operation_name(n) } else { "none" }
    None => "none"
  }
  let blobs : Array[String] = [
    "session",
    pg_operation_stage(input.operation),
    "session",
    pg_shard(input.shardId),
    outcome,
    err_code,
    pg_version(input.version),
    "cache_disabled",
    "none",
    reason,
    pg_operation_name(input.operation),
    nested_blob,
  ]
  let doubles : Array[Double] = [
    wall_ms,
    pg_safe_row_count(input.rows),
    if slow { 1.0 } else { 0.0 },
    weight,
  ]
  for i = 0; i < input.segments.length(); i = i + 1 {
    let val = input.segments[i]
    // Indices 8..11 are roundTrips, transactions, queries, resultBytes (counts)
    if i >= 8 && i <= 11 {
      doubles.push(pg_safe_row_count(val))
    } else {
      doubles.push(pg_safe_duration(val))
    }
  }
  Some({
    blobs: to_fixed_array(blobs),
    doubles: FixedArray::from_array(doubles),
  })
}

///|
#export_name("buildPostgresReadinessPoint")
pub fn build_postgres_readiness_point(
  shardId : String,
  outcome : String,
  durationMs : Double,
  errorCode : String?,
  version : String,
  evidenceCodes : FixedArray[String],
) -> MbtPostgresObservabilityPoint {
  let err_code = match errorCode {
    Some(ec) => if ec.length() > 0 { pg_safe_error_code(Some(ec), evidenceCodes) } else { "none" }
    None => "none"
  }
  {
    blobs: [
      "readiness",
      "postgres.readiness",
      "none",
      if is_pg_shard_id(shardId) { shardId } else { "other" },
      outcome,
      err_code,
      pg_version(version),
      "cache_disabled",
      "none",
      "all",
      "none",
    ],
    doubles: [pg_safe_duration(durationMs), 0.0, 0.0, 1.0],
  }
}

///|
#export_name("buildAgentLaunchStagePoint")
pub fn build_agent_launch_stage_point(
  stage : String,
  outcome : String,
  durationMs : Double,
  shardId : String?,
  errorCode : String?,
  version : String,
  evidenceCodes : FixedArray[String],
) -> MbtPostgresObservabilityPoint? {
  if !is_agent_launch_stage(stage) {
    return None
  }
  let err_code = match errorCode {
    Some(ec) => if ec.length() > 0 { pg_safe_error_code(Some(ec), evidenceCodes) } else { "none" }
    None => "none"
  }
  Some({
    blobs: [
      "agent_launch_stage",
      "postgres.launch",
      stage,
      pg_shard(shardId),
      outcome,
      err_code,
      pg_version(version),
      "cache_disabled",
      "none",
      "all",
      "none",
    ],
    doubles: [pg_safe_duration(durationMs), 0.0, 0.0, 1.0],
  })
}
