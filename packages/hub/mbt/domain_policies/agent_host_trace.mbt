///|
pub(all) struct MbtTraceCandidateInput {
  index : Int
  id : String
  timestamp : String
  epochNsStr : String
  channelId : String
  eventType : String
  isLlmTraceWithPayload : Bool
  hasTraceOrderField : Bool
  hasValidTraceOrder : Bool
  traceOrderStreamId : String
  traceOrderSequence : Int
  encodedBytes : Int
}

///|
pub(all) struct MbtTraceSanitizeInput {
  instanceIdMatches : Bool
  maxEventsValid : Bool
  maxEvents : Int
  availability : String
  complete : Bool
  rawEventCount : Int
  pagingHost : Bool
  hasHostNextCursor : Bool
  hostNextCursorValid : Bool
  hostNextCursor : String
  receivedOrder : Bool
  hasSince : Bool
  hasSinceOrder : Bool
  sinceOrderStreamId : String
  sinceOrderSequence : Int
  sinceEpochNsStr : String
  hasBefore : Bool
  hasBeforeOrder : Bool
  beforeOrderStreamId : String
  beforeOrderSequence : Int
  beforeEpochNsStr : String
  beforeId : String
  allowedChannelIds : FixedArray[String]
  deferChannelAuthorization : Bool
  candidates : FixedArray[MbtTraceCandidateInput]
}

///|
pub(all) struct MbtTraceSanitizeResult {
  valid : Bool
  availability : String
  complete : Bool
  selectedIndices : FixedArray[Int]
  hasNextCursor : Bool
  nextCursor : String
  useOldestEventCursor : Bool
  oldestSelectedIndex : Int
  reason : String?
}

///|
pub(all) struct MbtParsedLegacyTraceCursor {
  timestamp : String
  id : String
}

///|
#export_name("agentHostTraceWaitMs")
pub fn agent_host_trace_wait_ms(
  hasSince : Bool,
  hasBefore : Bool,
  hasWaitMs : Bool,
  waitMs : Double,
) -> Int {
  if !hasSince || hasBefore || !hasWaitMs || !is_safe_nonneg_int_double(waitMs) || waitMs <= 0.0 {
    return 0
  }
  if waitMs >= 25000.0 { 25000 } else { waitMs.to_int() }
}

///|
#export_name("agentHostTraceBudgetCanStart")
pub fn agent_host_trace_budget_can_start(
  requestExists : Bool,
  totalRequests : Int,
  instanceRequests : Int,
  totalWaiters : Int,
) -> Bool {
  !requestExists && totalRequests < 64 && instanceRequests < 8 && totalWaiters < 256
}

///|
#export_name("agentHostTraceBudgetCanJoin")
pub fn agent_host_trace_budget_can_join(
  requestExists : Bool,
  keyWaiters : Int,
  totalWaiters : Int,
) -> Bool {
  requestExists && keyWaiters < 16 && totalWaiters < 256
}

///|
#export_name("parseAgentHostTraceLegacyCursor")
pub fn parse_agent_host_trace_legacy_cursor(
  value : String,
) -> MbtParsedLegacyTraceCursor? {
  if value.length() > 240 {
    return None
  }
  let sep = str_index_of_char_from(value, 0x7C, 0)
  if sep < 0 {
    return None
  }
  let ts = slice_str(value, 0, sep)
  let id = slice_str(value, sep + 1, value.length())
  if ts.length() == 0 || id.length() == 0 || id.length() > 160 {
    return None
  }
  Some({ timestamp: ts, id })
}

///|
fn compare_decimal_bigint_strings(a : String, b : String) -> Int {
  let a_neg = str_starts_with(a, "-")
  let b_neg = str_starts_with(b, "-")
  if a_neg != b_neg {
    return if a_neg { -1 } else { 1 }
  }
  let aa = if a_neg { slice_str(a, 1, a.length()) } else { a }
  let bb = if b_neg { slice_str(b, 1, b.length()) } else { b }
  let cmp = if aa.length() != bb.length() {
    if aa.length() < bb.length() { -1 } else { 1 }
  } else {
    compare_strings_lex(aa, bb)
  }
  if a_neg { -cmp } else { cmp }
}

///|
fn compare_trace_keys(
  a_has_order : Bool,
  a_stream : String,
  a_seq : Int,
  a_ns : String,
  a_id : String,
  b_has_order : Bool,
  b_stream : String,
  b_seq : Int,
  b_ns : String,
  b_id : String,
) -> Int {
  if a_has_order && b_has_order {
    if a_stream != b_stream {
      return 0
    }
    return if a_seq < b_seq { -1 } else if a_seq > b_seq { 1 } else { 0 }
  }
  let ns_cmp = compare_decimal_bigint_strings(a_ns, b_ns)
  if ns_cmp != 0 {
    return ns_cmp
  }
  compare_strings_lex(a_id, b_id)
}

///|
fn invalid_trace_result() -> MbtTraceSanitizeResult {
  {
    valid: false,
    availability: "unavailable",
    complete: false,
    selectedIndices: [],
    hasNextCursor: false,
    nextCursor: "",
    useOldestEventCursor: false,
    oldestSelectedIndex: -1,
    reason: None,
  }
}

///|
fn trace_bounded_str(s : String, max_len : Int) -> String {
  let t = trim_js(s)
  if t.length() > 0 && t.length() <= max_len { t } else { "" }
}

///|
#export_name("sanitizeAgentHostTraceHistory")
pub fn sanitize_agent_host_trace_history(
  input : MbtTraceSanitizeInput,
) -> MbtTraceSanitizeResult {
  if !input.instanceIdMatches || !input.maxEventsValid || input.maxEvents < 1 {
    return invalid_trace_result()
  }
  if input.hasSince && !input.hasSinceOrder && input.sinceEpochNsStr.length() == 0 {
    return invalid_trace_result()
  }
  if input.hasBefore {
    let before_valid = if input.hasBeforeOrder {
      input.receivedOrder
    } else {
      input.beforeEpochNsStr.length() > 0 && input.beforeId.length() > 0
    }
    if !before_valid {
      return invalid_trace_result()
    }
  }
  if input.availability != "available" {
    if input.complete || input.rawEventCount != 0 {
      return invalid_trace_result()
    }
    if input.availability == "expired" {
      return {
        valid: true,
        availability: "expired",
        complete: false,
        selectedIndices: [],
        hasNextCursor: false,
        nextCursor: "",
        useOldestEventCursor: false,
        oldestSelectedIndex: -1,
        reason: Some("host_expired"),
      }
    }
    return {
      valid: true,
      availability: "unavailable",
      complete: false,
      selectedIndices: [],
      hasNextCursor: false,
      nextCursor: "",
      useOldestEventCursor: false,
      oldestSelectedIndex: -1,
      reason: Some("host_offline"),
    }
  }
  if input.hasBefore && !input.pagingHost {
    return {
      valid: true,
      availability: "available",
      complete: false,
      selectedIndices: [],
      hasNextCursor: false,
      nextCursor: "",
      useOldestEventCursor: false,
      oldestSelectedIndex: -1,
      reason: Some("host_paging_unsupported"),
    }
  }
  if input.hasHostNextCursor && !input.hostNextCursorValid {
    return invalid_trace_result()
  }
  if input.rawEventCount > 500 {
    return invalid_trace_result()
  }
  let allowed : Map[String, Bool] = Map([])
  for i = 0; i < input.allowedChannelIds.length(); i = i + 1 {
    allowed[input.allowedChannelIds[i]] = true
  }
  let accepted : Array[MbtTraceCandidateInput] = []
  let seen : Map[String, Bool] = Map([])
  let mut any_ordered = false
  for i = 0; i < input.candidates.length(); i = i + 1 {
    let c = input.candidates[i]
    let id = trace_bounded_str(c.id, 160)
    let ch = trace_bounded_str(c.channelId, 180)
    if id.length() == 0 || c.epochNsStr.length() == 0 || ch.length() == 0 || seen.contains(id) {
      continue
    }
    seen[id] = true
    if c.eventType != "event_published" ||
      (!input.deferChannelAuthorization && !allowed.contains(ch)) {
      continue
    }
    if input.hasSince && !input.hasSinceOrder {
      if compare_decimal_bigint_strings(c.epochNsStr, input.sinceEpochNsStr) < 0 {
        continue
      }
    }
    if input.receivedOrder && c.hasTraceOrderField && !c.hasValidTraceOrder {
      return invalid_trace_result()
    }
    let has_ord = input.receivedOrder && c.hasValidTraceOrder
    if input.hasSinceOrder {
      if !has_ord || c.traceOrderStreamId != input.sinceOrderStreamId ||
        c.traceOrderSequence < input.sinceOrderSequence {
        return invalid_trace_result()
      }
    }
    if input.hasBeforeOrder {
      if !has_ord || c.traceOrderStreamId != input.beforeOrderStreamId {
        return invalid_trace_result()
      }
    }
    if input.hasBefore {
      let cmp = compare_trace_keys(
        has_ord, c.traceOrderStreamId, c.traceOrderSequence, c.epochNsStr, id,
        input.hasBeforeOrder, input.beforeOrderStreamId, input.beforeOrderSequence,
        input.beforeEpochNsStr, input.beforeId,
      )
      if cmp >= 0 {
        continue
      }
    }
    if !c.isLlmTraceWithPayload {
      continue
    }
    if has_ord {
      any_ordered = true
    }
    accepted.push(c)
  }

  if any_ordered {
    let stream = accepted[0].traceOrderStreamId
    for i = 0; i < accepted.length(); i = i + 1 {
      let c = accepted[i]
      if !(input.receivedOrder && c.hasValidTraceOrder) ||
        c.traceOrderStreamId != stream ||
        (i > 0 && c.traceOrderSequence >= accepted[i - 1].traceOrderSequence) {
        return invalid_trace_result()
      }
    }
  } else {
    if input.hasSinceOrder || input.hasBeforeOrder {
      return invalid_trace_result()
    }
    // Insertion sort descending by (epochNs, id)
    for i = 1; i < accepted.length(); i = i + 1 {
      let key = accepted[i]
      let key_id = trace_bounded_str(key.id, 160)
      let mut j = i - 1
      while j >= 0 {
        let cur = accepted[j]
        let cur_id = trace_bounded_str(cur.id, 160)
        // We want descending order: key > cur means move cur right
        let cmp = compare_trace_keys(
          false, "", 0, key.epochNsStr, key_id,
          false, "", 0, cur.epochNsStr, cur_id,
        )
        if cmp > 0 {
          accepted[j + 1] = accepted[j]
          j = j - 1
        } else {
          break
        }
      }
      accepted[j + 1] = key
    }
  }

  let page_limit = if input.maxEvents < 500 { input.maxEvents } else { 500 }
  let max_bytes = 900 * 1024
  let selected : Array[Int] = []
  let mut encoded_bytes = 0
  let mut truncated = false
  let mut skipped = false
  for i = 0; i < accepted.length(); i = i + 1 {
    if selected.length() >= page_limit {
      truncated = true
      break
    }
    let size = accepted[i].encodedBytes
    if encoded_bytes + size > max_bytes {
      if selected.length() == 0 {
        skipped = true
        continue
      }
      truncated = true
      break
    }
    encoded_bytes = encoded_bytes + size
    selected.push(accepted[i].index)
  }
  let use_oldest = truncated && selected.length() > 0
  let oldest_idx = if use_oldest { selected[selected.length() - 1] } else { -1 }
  let is_complete = input.complete && !truncated && !skipped &&
    !input.hasHostNextCursor && selected.length() == input.rawEventCount
  {
    valid: true,
    availability: "available",
    complete: is_complete,
    selectedIndices: FixedArray::from_array(selected),
    hasNextCursor: !use_oldest && input.hasHostNextCursor,
    nextCursor: if !use_oldest && input.hasHostNextCursor { input.hostNextCursor } else { "" },
    useOldestEventCursor: use_oldest,
    oldestSelectedIndex: oldest_idx,
    reason: None,
  }
}
