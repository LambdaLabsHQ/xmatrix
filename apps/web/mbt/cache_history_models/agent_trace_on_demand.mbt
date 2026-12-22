///| Pure request planning, response validation, merge planning, backoff math,
/// failure grace-window state machine, watermark selection, and status copy
/// for `agent-trace-on-demand.ts`.

///|
pub(all) struct MbtLiveSyncDelayResult {
  nextFailures : Int
  delayMs : Int
}

///|
pub(all) struct MbtTraceRequestPlan {
  instanceIds : FixedArray[String]
  omittedCount : Int
}

///|
pub(all) struct MbtBoundedReasonResult {
  valid : Bool
  hasReason : Bool
  reason : String
}

///|
pub(all) struct MbtTraceEnvelopeResult {
  valid : Bool
  errorMessage : String
  normalizedComplete : Bool
}

///|
pub(all) struct MbtMergedEventRef {
  responseIndex : Int
  eventIndex : Int
}

///|
pub(all) struct MbtMergedTracePlan {
  complete : Bool
  eventRefs : FixedArray[MbtMergedEventRef]
}

///|
pub(all) struct MbtTraceStatusCopy {
  title : String
  detail : String
}

///|
pub(all) struct MbtHeldTraceFailure {
  hold : Bool
  complete : Bool
  staleSince : Double
}

///|
pub(all) struct MbtOrderWatermarkResult {
  usePrior : Bool
  bestIndex : Int
}

///|
#export_name("atodLiveSyncDelayMs")
pub fn atod_live_sync_delay_ms(
  held : Bool,
  failed : Bool,
  refresh_interval_ms : Int,
  prev_failures : Int,
) -> MbtLiveSyncDelayResult {
  let failures = if failed { prev_failures + 1 } else { 0 }
  if failures > 0 {
    let shift = if failures > 20 { 20 } else { failures }
    let mult = 1 << shift
    let raw = refresh_interval_ms.to_int64() * mult.to_int64()
    let capped = if raw > 30000L { 30000 } else { raw.to_int() }
    return { nextFailures: failures, delayMs: capped }
  }
  { nextFailures: 0, delayMs: if held { 0 } else { refresh_interval_ms } }
}

///|
#export_name("atodIsExactInstanceId")
pub fn atod_is_exact_instance_id(value : String) -> Bool {
  let len = value.length()
  len > 0 && len <= 160 && trim_str(value) == value
}

///|
#export_name("atodBoundedReason")
pub fn atod_bounded_reason(
  has_value : Bool,
  is_string : Bool,
  value : String,
) -> MbtBoundedReasonResult {
  if !has_value {
    return { valid: true, hasReason: false, reason: "" }
  }
  if !is_string {
    return { valid: false, hasReason: false, reason: "" }
  }
  let trimmed = trim_str(value)
  if trimmed.length() > 0 && trimmed.length() <= 160 {
    { valid: true, hasReason: true, reason: trimmed }
  } else {
    { valid: false, hasReason: false, reason: "" }
  }
}

///|
#export_name("atodPlanHistoryRequests")
pub fn atod_plan_history_requests(
  candidates : FixedArray[String],
  max_instances : Int,
) -> MbtTraceRequestPlan {
  let seen : Map[String, Bool] = Map([])
  let unique : Array[String] = []
  for i = 0; i < candidates.length(); i = i + 1 {
    let id = candidates[i]
    if atod_is_exact_instance_id(id) && !seen.contains(id) {
      seen.set(id, true)
      unique.push(id)
    }
  }
  let take = if unique.length() < max_instances { unique.length() } else { max_instances }
  let out : Array[String] = []
  for i = 0; i < take; i = i + 1 {
    out.push(unique[i])
  }
  let omitted = if unique.length() > max_instances {
    unique.length() - max_instances
  } else {
    0
  }
  { instanceIds: FixedArray::from_array(out), omittedCount: omitted }
}

///|
#export_name("atodValidateBootstrapConfig")
pub fn atod_validate_bootstrap_config(
  limit : Double,
  head_limit : Double,
  wait_ms : Double,
  concurrency : Double,
  timeout_ms : Double,
) -> String? {
  if !is_safe_int_double(limit) || limit < 1.0 || limit > 500.0 {
    return Some("Agent trace event limit is invalid")
  }
  if !is_safe_int_double(head_limit) || head_limit < 1.0 || head_limit > limit {
    return Some("Agent trace event limit is invalid")
  }
  if !is_safe_int_double(concurrency) || concurrency < 1.0 || concurrency > 8.0 {
    return Some("Agent trace request concurrency is invalid")
  }
  if !is_safe_int_double(timeout_ms) || timeout_ms < 1.0 || timeout_ms > 60000.0 {
    return Some("Agent trace request timeout is invalid")
  }
  if !is_safe_int_double(wait_ms) || wait_ms < 0.0 || wait_ms > 25000.0 {
    return Some("Agent trace wait is invalid")
  }
  None
}

///|
#export_name("atodValidateResponseEnvelope")
pub fn atod_validate_response_envelope(
  expected_instance_id : String,
  limit : Double,
  is_plain_record : Bool,
  availability : String,
  complete_is_bool : Bool,
  complete : Bool,
  cursor_is_null : Bool,
  events_is_array : Bool,
  events_len : Int,
  reason_valid : Bool,
  has_next_cursor : Bool,
  next_cursor_is_string : Bool,
  next_cursor : String,
) -> MbtTraceEnvelopeResult {
  if !atod_is_exact_instance_id(expected_instance_id) {
    return {
      valid: false,
      errorMessage: "Agent trace instance id is invalid",
      normalizedComplete: false,
    }
  }
  if !is_safe_int_double(limit) || limit < 1.0 || limit > 500.0 {
    return {
      valid: false,
      errorMessage: "Agent trace event limit is invalid",
      normalizedComplete: false,
    }
  }
  if !is_plain_record {
    return {
      valid: false,
      errorMessage: "Agent host trace response is invalid",
      normalizedComplete: false,
    }
  }
  if availability != "available" &&
    availability != "unavailable" &&
    availability != "expired" {
    return {
      valid: false,
      errorMessage: "Agent host trace availability is invalid",
      normalizedComplete: false,
    }
  }
  if !complete_is_bool || !cursor_is_null || !events_is_array {
    return {
      valid: false,
      errorMessage: "Agent host trace response is incomplete",
      normalizedComplete: false,
    }
  }
  if !reason_valid {
    return {
      valid: false,
      errorMessage: "Agent host trace reason is invalid",
      normalizedComplete: false,
    }
  }
  if has_next_cursor &&
    (!next_cursor_is_string || next_cursor.length() == 0 || next_cursor.length() > 240) {
    return {
      valid: false,
      errorMessage: "Agent host trace cursor is invalid",
      normalizedComplete: false,
    }
  }
  if availability != "available" {
    if complete || events_len != 0 {
      return {
        valid: false,
        errorMessage: "Unavailable Agent host trace cannot claim retained history",
        normalizedComplete: false,
      }
    }
    return { valid: true, errorMessage: "", normalizedComplete: false }
  }
  if events_len.to_double() > limit {
    return {
      valid: false,
      errorMessage: "Agent host trace response exceeds the requested bound",
      normalizedComplete: false,
    }
  }
  {
    valid: true,
    errorMessage: "",
    normalizedComplete: complete && !has_next_cursor,
  }
}

///|
#export_name("atodMergeHistoryResponsesPlan")
pub fn atod_merge_history_responses_plan(
  requested_ids : FixedArray[String],
  resp_instance_ids : FixedArray[String],
  resp_availabilities : FixedArray[String],
  resp_completes : FixedArray[Bool],
  resp_event_ids : FixedArray[FixedArray[String]],
) -> MbtMergedTracePlan {
  let req_seen : Map[String, Bool] = Map([])
  let requested : Array[String] = []
  for i = 0; i < requested_ids.length(); i = i + 1 {
    let id = requested_ids[i]
    if atod_is_exact_instance_id(id) && !req_seen.contains(id) {
      req_seen.set(id, true)
      requested.push(id)
    }
  }
  let by_instance : Map[String, Int] = Map([])
  let mut duplicate_response = false
  for i = 0; i < resp_instance_ids.length(); i = i + 1 {
    let iid = resp_instance_ids[i]
    if !req_seen.contains(iid) {
      continue
    }
    if by_instance.contains(iid) {
      duplicate_response = true
    }
    by_instance.set(iid, i)
  }

  let seen_events : Map[String, Bool] = Map([])
  let event_refs : Array[MbtMergedEventRef] = []
  let mut all_complete = requested.length() > 0 &&
    !duplicate_response &&
    by_instance.length() == requested.length()

  for i = 0; i < requested.length(); i = i + 1 {
    let iid = requested[i]
    match by_instance.get(iid) {
      Some(r_idx) => {
        let avail = if r_idx < resp_availabilities.length() {
          resp_availabilities[r_idx]
        } else {
          ""
        }
        let comp = r_idx < resp_completes.length() && resp_completes[r_idx]
        if avail != "available" {
          all_complete = false
          continue
        }
        if !comp {
          all_complete = false
        }
        if r_idx < resp_event_ids.length() {
          let evs = resp_event_ids[r_idx]
          for e_idx = 0; e_idx < evs.length(); e_idx = e_idx + 1 {
            let eid = evs[e_idx]
            if !seen_events.contains(eid) {
              seen_events.set(eid, true)
              event_refs.push({ responseIndex: r_idx, eventIndex: e_idx })
            }
          }
        }
      }
      None => all_complete = false
    }
  }

  { complete: all_complete, eventRefs: FixedArray::from_array(event_refs) }
}

///|
#export_name("atodStatusCopy")
pub fn atod_status_copy(
  phase : String,
  complete : Bool,
  has_next_cursor : Bool,
  has_stale_since : Bool,
  reason : String,
) -> MbtTraceStatusCopy? {
  if phase == "loading" || has_stale_since {
    return None
  }
  if phase == "available" && (complete || has_next_cursor) {
    return None
  }
  let retry_no_fallback = "Sync retries while this detail stays open; Hub and R2 provide no fallback history."
  if phase == "available" {
    return Some({
      title: "Only recent trace history is available",
      detail: "The Agent host has no earlier page: older steps fell outside its retention window, or the host predates trace paging (update it with xmatrix update). Live sync continues while this detail stays open.",
    })
  }
  if phase == "expired" {
    return Some({
      title: "Local trace retention expired",
      detail: "This instance no longer retains the requested history. Hub and R2 do not keep a fallback trace copy.",
    })
  }
  if phase == "unavailable" {
    if reason.contains("timeout") {
      return Some({
        title: "Agent host timed out",
        detail: "The exact Agent host did not answer the latest live-sync request. \{retry_no_fallback}",
      })
    }
    if reason == "host_overloaded" {
      return Some({
        title: "Agent host is busy",
        detail: "Too many trace reads are open for this instance right now. \{retry_no_fallback}",
      })
    }
    if reason == "host_offline" {
      return Some({
        title: "Agent host is offline",
        detail: "Local trace history is unavailable until the exact Agent host can answer. \{retry_no_fallback}",
      })
    }
    return Some({
      title: "Agent host could not read its trace",
      detail: "The Agent host is connected but did not return this instance's trace history. \{retry_no_fallback}",
    })
  }
  if phase == "error" {
    if reason == "trace_access_denied" || reason == "http_403" {
      return Some({
        title: "You cannot view this trace",
        detail: "A trace is visible to the Agent's owner and to people who can read its Channel in the owner's Space. Previously loaded history for this instance was cleared.",
      })
    }
    if reason == "http_401" {
      return Some({
        title: "Your session expired",
        detail: "Sign in again to reload this trace. Previously loaded history for this instance was cleared.",
      })
    }
  }
  Some({
    title: "Agent host trace request failed",
    detail: "No history was accepted. Live sync will retry while this detail stays open.",
  })
}

///|
#export_name("atodHoldReadThroughFailure")
pub fn atod_hold_read_through_failure(
  has_prev : Bool,
  prev_phase : String,
  prev_complete : Bool,
  prev_has_stale_since : Bool,
  prev_stale_since : Double,
  next_phase : String,
  next_reason : String,
  now : Double,
  grace_ms : Double,
) -> MbtHeldTraceFailure {
  if !has_prev || prev_phase != "available" {
    return { hold: false, complete: false, staleSince: 0.0 }
  }
  let is_auth_failure = next_reason == "trace_access_denied" ||
    next_reason == "http_401" ||
    next_reason == "http_403"
  let transient = next_phase == "unavailable" ||
    (next_phase == "error" && !is_auth_failure)
  if !transient {
    return { hold: false, complete: false, staleSince: 0.0 }
  }
  let stale_since = if prev_has_stale_since { prev_stale_since } else { now }
  if now - stale_since >= grace_ms {
    return { hold: false, complete: false, staleSince: 0.0 }
  }
  { hold: true, complete: prev_complete, staleSince: stale_since }
}

///|
#export_name("atodOlderPageErrorCopy")
pub fn atod_older_page_error_copy(phase : String, reason : String) -> String {
  if reason == "host_paging_unsupported" {
    return "This Agent host predates trace paging. Update it with xmatrix update to load earlier steps."
  }
  if reason == "trace_access_denied" || reason == "http_403" {
    return "You can no longer view this trace."
  }
  if phase == "expired" {
    return "This instance no longer retains its trace history."
  }
  if phase == "unavailable" || reason.contains("timeout") {
    return "The Agent host did not answer. Try again."
  }
  "Earlier trace could not be loaded. Try again."
}

///|
#export_name("atodBoundedHttpFailureCode")
pub fn atod_bounded_http_failure_code(
  has_code : Bool,
  raw_code : String,
  status : Int,
) -> String {
  if has_code {
    let trimmed = trim_str(raw_code)
    if trimmed.length() > 0 && trimmed.length() <= 120 {
      return trimmed
    }
  }
  "http_\{status}"
}

///|
#export_name("atodPickNewestOrderWatermark")
pub fn atod_pick_newest_order_watermark(
  stream_ids : FixedArray[String],
  sequences : FixedArray[Double],
  has_prior : Bool,
  prior_stream_id : String,
  prior_sequence : Double,
) -> MbtOrderWatermarkResult {
  let n = if stream_ids.length() < sequences.length() {
    stream_ids.length()
  } else {
    sequences.length()
  }
  let mut best_idx = -1
  let mut best_seq = -1.0
  for i = 0; i < n; i = i + 1 {
    if stream_ids[i].length() == 0 {
      continue
    }
    if best_idx < 0 || sequences[i] > best_seq {
      best_idx = i
      best_seq = sequences[i]
    }
  }
  if best_idx < 0 {
    return { usePrior: false, bestIndex: -1 }
  }
  if has_prior && prior_stream_id == stream_ids[best_idx] && prior_sequence > best_seq {
    return { usePrior: true, bestIndex: best_idx }
  }
  { usePrior: false, bestIndex: best_idx }
}
