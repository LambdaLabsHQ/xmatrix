///|
pub(all) struct RawBlockStreamPlacement {
  afterMessageId : String?
  underMessageId : String?
  replyToMessageId : String?
}

///|
pub(all) struct RawBlockStreamPlacementResult {
  status : Int // 0 = undefined, 1 = invalid (null), 2 = valid
  placement : RawBlockStreamPlacement?
}

///|
pub(all) struct RawHumanChannelBlockState {
  channelId : String
  blockId : String
  entityVersion : Double
  liveRev : Double
  status : String
  body : String?
  hasBaseLiveRev : Bool
  baseLiveRev : Double
  append : String?
  hasFrom : Bool
  placement : RawBlockStreamPlacement?
  hasSince : Bool
  since : Double
}

///|
pub(all) struct RawAgentBlockStreamOpen {
  requestId : String?
  channelId : String
  blockId : String
  mode : String
  placement : RawBlockStreamPlacement?
  initialText : String?
  baseBody : String?
  hasExpectedEntityVersion : Bool
  expectedEntityVersion : Double
}

///|
pub(all) struct RawAgentBlockStreamDelta {
  channelId : String
  blockId : String
  seq : Double
  append : String
}

///|
pub(all) struct RawAgentBlockStreamClose {
  requestId : String
  channelId : String
  blockId : String
  finalBody : String?
  finalReplyExecutionId : String?
  hasLaunch : Bool
  launch : Bool
  hasWait : Bool
  wait : Bool
  hasReadThroughSequence : Bool
  readThroughSequence : Double
  hasMetadata : Bool
}

///|
pub(all) struct RawAgentBlockStreamAbort {
  requestId : String?
  channelId : String
  blockId : String
  reason : String?
}

///|
fn bs_bounded_id(v : Json?, max_bytes : Int) -> String? {
  match v {
    Some(String(s)) => {
      let trimmed = trim_js(s)
      if trimmed.length() > 0 && utf8_byte_length(trimmed) <= max_bytes {
        Some(trimmed)
      } else {
        None
      }
    }
    _ => None
  }
}

///|
fn bs_non_neg_safe_int(v : Json?) -> Double? {
  match v {
    Some(Number(n, ..)) => if is_non_neg_safe_int(n) { Some(n) } else { None }
    _ => None
  }
}

///|
fn parse_placement_json_val(v : Json?, id_max_chars : Int) -> RawBlockStreamPlacementResult {
  let obj = match v {
    None => return { status: 0, placement: None }
    Some(j) =>
      if is_undefined_sentinel(j) {
        return { status: 0, placement: None }
      } else {
        match is_plain_json_object(j) {
          Some(m) => m
          None => return { status: 1, placement: None }
        }
      }
  }
  let after_id : String? = match get_opt_defined(obj, "afterMessageId") {
    None => None
    Some(j) =>
      match bs_bounded_id(Some(j), id_max_chars) {
        Some(s) => Some(s)
        None => return { status: 1, placement: None }
      }
  }
  let under_id : String? = match get_opt_defined(obj, "underMessageId") {
    None => None
    Some(j) =>
      match bs_bounded_id(Some(j), id_max_chars) {
        Some(s) => Some(s)
        None => return { status: 1, placement: None }
      }
  }
  let reply_id : String? = match get_opt_defined(obj, "replyToMessageId") {
    None => None
    Some(j) =>
      match bs_bounded_id(Some(j), id_max_chars) {
        Some(s) => Some(s)
        None => return { status: 1, placement: None }
      }
  }
  if after_id is Some(_) && under_id is Some(_) {
    return { status: 1, placement: None }
  }
  if after_id is None && under_id is None && reply_id is None {
    return { status: 0, placement: None }
  }
  {
    status: 2,
    placement: Some({
      afterMessageId: after_id,
      underMessageId: under_id,
      replyToMessageId: reply_id,
    }),
  }
}

///|
#export_name("parseBlockStreamPlacementJson")
pub fn parse_block_stream_placement_json(
  raw : String,
  id_max_chars : Int,
) -> RawBlockStreamPlacementResult {
  match parse_sentinel_root(raw) {
    None => { status: 1, placement: None }
    Some(v) => parse_placement_json_val(Some(v), id_max_chars)
  }
}

///|
fn parse_stream_scope_json(
  raw : String,
  expected_type : String,
  channel_id_max : Int,
  id_max : Int,
) -> (Map[String, Json], String, String)? {
  let root = match parse_sentinel_root(raw) {
    Some(v) => v
    None => return None
  }
  let m = match is_plain_json_object(root) {
    Some(obj) => obj
    None => return None
  }
  match m.get("type") {
    Some(String(t)) => if t != expected_type { return None }
    _ => return None
  }
  let channel_id = match bs_bounded_id(m.get("channelId"), channel_id_max) {
    Some(s) => s
    None => return None
  }
  let block_id = match bs_bounded_id(m.get("blockId"), id_max) {
    Some(s) => s
    None => return None
  }
  Some((m, channel_id, block_id))
}

///|
#export_name("parseHumanChannelBlockStateJson")
pub fn parse_human_channel_block_state_json(
  raw : String,
  delta_max_chars : Int,
  body_max_bytes : Int,
  id_max_chars : Int,
  channel_id_max_chars : Int,
) -> RawHumanChannelBlockState? {
  let (m, channel_id, block_id) = match
    parse_stream_scope_json(raw, "channel_block_state", channel_id_max_chars, id_max_chars) {
    Some(scope) => scope
    None => return None
  }
  let entity_version = match bs_non_neg_safe_int(m.get("entityVersion")) {
    Some(n) => n
    None => return None
  }
  let live_rev = match bs_non_neg_safe_int(m.get("liveRev")) {
    Some(n) => n
    None => return None
  }
  let status = match m.get("status") {
    Some(String(s)) =>
      if s == "streaming" || s == "persisted" || s == "abandoned" {
        s
      } else {
        return None
      }
    _ => return None
  }
  let body : String? = match m.get("body") {
    Some(String(s)) =>
      if utf8_byte_length(s) > body_max_bytes {
        return None
      } else {
        Some(s)
      }
    _ => None
  }
  let append : String? = match m.get("append") {
    Some(String(s)) =>
      if s.length() > delta_max_chars {
        return None
      } else {
        Some(s)
      }
    _ => None
  }
  let (has_base_live_rev, base_live_rev) : (Bool, Double) = if append is Some(_) {
    match bs_non_neg_safe_int(m.get("baseLiveRev")) {
      Some(n) => (true, n)
      None => return None
    }
  } else {
    (false, 0.0)
  }
  if body is None && append is None && status != "abandoned" {
    return None
  }
  let pl_res = parse_placement_json_val(m.get("placement"), id_max_chars)
  if pl_res.status == 1 {
    return None
  }
  let (has_since, since) : (Bool, Double) = match get_opt_defined(m, "since") {
    None => (false, 0.0)
    Some(Number(n, ..)) =>
      if !n.is_nan() && !n.is_inf() && n >= 0.0 {
        (true, n.trunc())
      } else {
        return None
      }
    _ => return None
  }
  let has_from = match get_opt_defined(m, "from") {
    None => false
    Some(j) =>
      match is_plain_json_object(j) {
        Some(fm) =>
          match fm.get("kind") {
            Some(String(_)) => true
            _ => return None
          }
        None => return None
      }
  }
  Some({
    channelId: channel_id,
    blockId: block_id,
    entityVersion: entity_version,
    liveRev: live_rev,
    status,
    body,
    hasBaseLiveRev: has_base_live_rev,
    baseLiveRev: base_live_rev,
    append,
    hasFrom: has_from,
    placement: pl_res.placement,
    hasSince: has_since,
    since,
  })
}

///|
#export_name("parseAgentBlockStreamOpenJson")
pub fn parse_agent_block_stream_open_json(
  raw : String,
  body_max_bytes : Int,
  id_max_chars : Int,
  channel_id_max_chars : Int,
) -> RawAgentBlockStreamOpen? {
  let (m, channel_id, block_id) = match
    parse_stream_scope_json(raw, "block_stream_open", channel_id_max_chars, id_max_chars) {
    Some(scope) => scope
    None => return None
  }
  let mode = match m.get("mode") {
    Some(String(s)) =>
      if s == "create" || s == "replace" || s == "append" {
        s
      } else {
        return None
      }
    _ => return None
  }
  let pl_res = parse_placement_json_val(m.get("placement"), id_max_chars)
  if pl_res.status == 1 {
    return None
  }
  let request_id : String? = match get_opt_defined(m, "requestId") {
    None => None
    Some(j) =>
      match bs_bounded_id(Some(j), 200) {
        Some(s) => Some(s)
        None => return None
      }
  }
  let initial_text : String? = match get_opt_defined(m, "initialText") {
    None => None
    Some(String(s)) =>
      if utf8_byte_length(s) > body_max_bytes {
        return None
      } else {
        Some(s)
      }
    _ => return None
  }
  let base_body : String? = match get_opt_defined(m, "baseBody") {
    None => None
    Some(String(s)) =>
      if utf8_byte_length(s) > body_max_bytes {
        return None
      } else {
        Some(s)
      }
    _ => return None
  }
  let (has_expected_ev, expected_entity_version) : (Bool, Double) = match
    get_opt_defined(m, "expectedEntityVersion") {
    None => (false, 0.0)
    Some(Number(n, ..)) => if is_pos_safe_int(n) { (true, n) } else { return None }
    _ => return None
  }
  Some({
    requestId: request_id,
    channelId: channel_id,
    blockId: block_id,
    mode,
    placement: pl_res.placement,
    initialText: initial_text,
    baseBody: base_body,
    hasExpectedEntityVersion: has_expected_ev,
    expectedEntityVersion: expected_entity_version,
  })
}

///|
#export_name("parseAgentBlockStreamDeltaJson")
pub fn parse_agent_block_stream_delta_json(
  raw : String,
  delta_max_chars : Int,
  id_max_chars : Int,
  channel_id_max_chars : Int,
) -> RawAgentBlockStreamDelta? {
  let (m, channel_id, block_id) = match
    parse_stream_scope_json(raw, "block_stream_delta", channel_id_max_chars, id_max_chars) {
    Some(scope) => scope
    None => return None
  }
  let seq = match m.get("seq") {
    Some(Number(n, ..)) => if is_pos_safe_int(n) { n } else { return None }
    _ => return None
  }
  let append = match m.get("append") {
    Some(String(s)) =>
      if s.length() > 0 && s.length() <= delta_max_chars {
        s
      } else {
        return None
      }
    _ => return None
  }
  Some({ channelId: channel_id, blockId: block_id, seq, append })
}

///|
#export_name("parseAgentBlockStreamCloseJson")
pub fn parse_agent_block_stream_close_json(
  raw : String,
  body_max_bytes : Int,
  id_max_chars : Int,
  channel_id_max_chars : Int,
) -> RawAgentBlockStreamClose? {
  let (m, channel_id, block_id) = match
    parse_stream_scope_json(raw, "block_stream_close", channel_id_max_chars, id_max_chars) {
    Some(scope) => scope
    None => return None
  }
  let request_id = match bs_bounded_id(m.get("requestId"), 200) {
    Some(s) => s
    None => return None
  }
  let final_body : String? = match get_opt_defined(m, "finalBody") {
    None => None
    Some(String(s)) =>
      if utf8_byte_length(s) > body_max_bytes {
        return None
      } else {
        Some(s)
      }
    _ => return None
  }
  let final_reply_execution_id : String? = match get_opt_defined(m, "finalReplyExecutionId") {
    None => None
    Some(j) =>
      match bs_bounded_id(Some(j), 200) {
        Some(s) => Some(s)
        None => return None
      }
  }
  let (has_launch, launch) : (Bool, Bool) = match get_opt_defined(m, "launch") {
    None => (false, false)
    Some(True) => (true, true)
    Some(False) => (true, false)
    _ => return None
  }
  let (has_wait, wait) : (Bool, Bool) = match get_opt_defined(m, "wait") {
    None => (false, false)
    Some(True) => (true, true)
    Some(False) => (true, false)
    _ => return None
  }
  let (has_rts, read_through_sequence) : (Bool, Double) = match
    get_opt_defined(m, "readThroughSequence") {
    None => (false, 0.0)
    Some(Number(n, ..)) => if is_non_neg_safe_int(n) { (true, n) } else { return None }
    _ => return None
  }
  let has_metadata = match get_opt_defined(m, "metadata") {
    None => false
    Some(j) =>
      match is_plain_json_object(j) {
        Some(_) => true
        None => return None
      }
  }
  Some({
    requestId: request_id,
    channelId: channel_id,
    blockId: block_id,
    finalBody: final_body,
    finalReplyExecutionId: final_reply_execution_id,
    hasLaunch: has_launch,
    launch,
    hasWait: has_wait,
    wait,
    hasReadThroughSequence: has_rts,
    readThroughSequence: read_through_sequence,
    hasMetadata: has_metadata,
  })
}

///|
#export_name("parseAgentBlockStreamAbortJson")
pub fn parse_agent_block_stream_abort_json(
  raw : String,
  id_max_chars : Int,
  channel_id_max_chars : Int,
  reason_max_chars : Int,
) -> RawAgentBlockStreamAbort? {
  let (m, channel_id, block_id) = match
    parse_stream_scope_json(raw, "block_stream_abort", channel_id_max_chars, id_max_chars) {
    Some(scope) => scope
    None => return None
  }
  let request_id : String? = match get_opt_defined(m, "requestId") {
    None => None
    Some(j) =>
      match bs_bounded_id(Some(j), 200) {
        Some(s) => Some(s)
        None => return None
      }
  }
  let reason : String? = match get_opt_defined(m, "reason") {
    None => None
    Some(String(s)) =>
      if s.length() > reason_max_chars {
        return None
      } else {
        let trimmed = trim_js(s)
        if trimmed.length() > 0 { Some(trimmed) } else { None }
      }
    _ => return None
  }
  Some({ requestId: request_id, channelId: channel_id, blockId: block_id, reason })
}
