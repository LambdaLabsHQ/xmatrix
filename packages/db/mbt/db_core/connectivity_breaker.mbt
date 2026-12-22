///|
let connectivity_failure_threshold : Int = 5

///|
let connectivity_failure_window_ms : Double = 10000.0

///|
let connectivity_base_cooldown_ms : Double = 5000.0

///|
let connectivity_max_cooldown_ms : Double = 30000.0

///|
let connectivity_probe_lease_ms : Double = 20000.0

///|
let connectivity_probe_in_flight_retry_ms : Double = 1000.0

///|
pub(all) struct BreakerSnapshot {
  kind : String
  failures : Int
  streak_started_at : Double
  until : Double
  probe_deadline : Double
  opens : Int
  failure_count : Int
  has_last_failure : Bool
  last_failure_code : String
  last_failure_operation : String
  last_failure_query : String
  last_failure_at : Double
}

///|
pub(all) struct BreakerAdmitResult {
  admitted : Bool
  probe : Bool
  next_state : BreakerSnapshot
  rejection_state : String
  failure_code : String
  failure_operation : String
  failure_query : String
  failure_count : Int
  failure_age_ms : Double
  retry_after_ms : Double
}

///|
fn compute_backoff_cooldown(opens : Int) -> Double {
  let mut mult = 1.0
  for i = 0; i < opens; i = i + 1 {
    mult = mult * 2.0
  }
  let raw = connectivity_base_cooldown_ms * mult
  if raw > connectivity_max_cooldown_ms {
    connectivity_max_cooldown_ms
  } else {
    raw
  }
}

///|
fn open_breaker(snap : BreakerSnapshot, now : Double) -> BreakerSnapshot {
  let cooldown = compute_backoff_cooldown(snap.opens)
  let next_opens = if snap.opens + 1 > 8 { 8 } else { snap.opens + 1 }
  {
    kind: "open",
    failures: 0,
    streak_started_at: 0.0,
    until: now + cooldown,
    probe_deadline: 0.0,
    opens: next_opens,
    failure_count: snap.failure_count,
    has_last_failure: snap.has_last_failure,
    last_failure_code: snap.last_failure_code,
    last_failure_operation: snap.last_failure_operation,
    last_failure_query: snap.last_failure_query,
    last_failure_at: snap.last_failure_at,
  }
}

///|
fn build_rejection(
  snap : BreakerSnapshot,
  now : Double,
  raw_retry_after_ms : Double,
) -> BreakerAdmitResult {
  let ceiled = raw_retry_after_ms.ceil()
  let retry = if ceiled < 1.0 { 1.0 } else { ceiled }
  let age = if snap.has_last_failure {
    let diff = now - snap.last_failure_at
    if diff < 0.0 { 0.0 } else { diff }
  } else {
    0.0
  }
  {
    admitted: false,
    probe: false,
    next_state: snap,
    rejection_state: if snap.kind == "half_open" { "half_open" } else { "open" },
    failure_code: if snap.has_last_failure {
      snap.last_failure_code
    } else {
      "unknown"
    },
    failure_operation: if snap.has_last_failure {
      snap.last_failure_operation
    } else {
      "unknown"
    },
    failure_query: if snap.has_last_failure {
      snap.last_failure_query
    } else {
      "unknown"
    },
    failure_count: snap.failure_count,
    failure_age_ms: age,
    retry_after_ms: retry,
  }
}

///|
#export_name("connectivityBreakerInitial")
pub fn connectivity_breaker_initial() -> BreakerSnapshot {
  {
    kind: "closed",
    failures: 0,
    streak_started_at: 0.0,
    until: 0.0,
    probe_deadline: 0.0,
    opens: 0,
    failure_count: 0,
    has_last_failure: false,
    last_failure_code: "unknown",
    last_failure_operation: "unknown",
    last_failure_query: "unknown",
    last_failure_at: 0.0,
  }
}

///|
#export_name("connectivityBreakerAdmit")
pub fn connectivity_breaker_admit(
  snap : BreakerSnapshot,
  now : Double,
) -> BreakerAdmitResult {
  if snap.kind == "closed" {
    return {
      admitted: true,
      probe: false,
      next_state: snap,
      rejection_state: "",
      failure_code: "",
      failure_operation: "",
      failure_query: "",
      failure_count: 0,
      failure_age_ms: 0.0,
      retry_after_ms: 0.0,
    }
  }
  if snap.kind == "open" && now < snap.until {
    return build_rejection(snap, now, snap.until - now)
  }
  if snap.kind == "half_open" && now < snap.probe_deadline {
    return build_rejection(snap, now, connectivity_probe_in_flight_retry_ms)
  }
  let next : BreakerSnapshot = {
    kind: "half_open",
    failures: 0,
    streak_started_at: 0.0,
    until: 0.0,
    probe_deadline: now + connectivity_probe_lease_ms,
    opens: snap.opens,
    failure_count: snap.failure_count,
    has_last_failure: snap.has_last_failure,
    last_failure_code: snap.last_failure_code,
    last_failure_operation: snap.last_failure_operation,
    last_failure_query: snap.last_failure_query,
    last_failure_at: snap.last_failure_at,
  }
  {
    admitted: true,
    probe: true,
    next_state: next,
    rejection_state: "",
    failure_code: "",
    failure_operation: "",
    failure_query: "",
    failure_count: 0,
    failure_age_ms: 0.0,
    retry_after_ms: 0.0,
  }
}

///|
#export_name("connectivityBreakerSuccess")
pub fn connectivity_breaker_success() -> BreakerSnapshot {
  connectivity_breaker_initial()
}

///|
#export_name("connectivityBreakerFailure")
pub fn connectivity_breaker_failure(
  snap : BreakerSnapshot,
  now : Double,
  code : String,
  operation : String,
  query_name : String,
) -> BreakerSnapshot {
  if snap.kind == "open" {
    return snap
  }
  if snap.kind == "half_open" {
    let updated : BreakerSnapshot = {
      kind: snap.kind,
      failures: snap.failures,
      streak_started_at: snap.streak_started_at,
      until: snap.until,
      probe_deadline: snap.probe_deadline,
      opens: snap.opens,
      failure_count: snap.failure_count + 1,
      has_last_failure: true,
      last_failure_code: code,
      last_failure_operation: operation,
      last_failure_query: query_name,
      last_failure_at: now,
    }
    return open_breaker(updated, now)
  }
  let fresh = snap.failures == 0 ||
    now - snap.streak_started_at > connectivity_failure_window_ms
  let failures = if fresh { 1 } else { snap.failures + 1 }
  let streak_started_at = if fresh { now } else { snap.streak_started_at }
  let updated : BreakerSnapshot = {
    kind: "closed",
    failures,
    streak_started_at,
    until: 0.0,
    probe_deadline: 0.0,
    opens: snap.opens,
    failure_count: failures,
    has_last_failure: true,
    last_failure_code: code,
    last_failure_operation: operation,
    last_failure_query: query_name,
    last_failure_at: now,
  }
  if failures >= connectivity_failure_threshold {
    open_breaker(updated, now)
  } else {
    updated
  }
}

///|
#export_name("connectivityBreakerReleaseProbe")
pub fn connectivity_breaker_release_probe(
  snap : BreakerSnapshot,
  now : Double,
) -> BreakerSnapshot {
  if snap.kind != "half_open" {
    return snap
  }
  {
    kind: "open",
    failures: 0,
    streak_started_at: 0.0,
    until: now,
    probe_deadline: 0.0,
    opens: snap.opens,
    failure_count: snap.failure_count,
    has_last_failure: snap.has_last_failure,
    last_failure_code: snap.last_failure_code,
    last_failure_operation: snap.last_failure_operation,
    last_failure_query: snap.last_failure_query,
    last_failure_at: snap.last_failure_at,
  }
}
