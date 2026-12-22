///|
/// History window pagination, byte-budget selection, batch channel tail
/// trimming, and message search validation, matching, snippet formatting, and
/// scan budget planning for `postgres-message-authority.ts`.

///|
const MESSAGE_SEARCH_RESULT_LIMIT : Int = 80

///|
const MESSAGE_SEARCH_CANDIDATE_PAGE : Int = 1000

///|
const MESSAGE_SEARCH_FIRST_BUDGET : Int = 5000

///|
const MESSAGE_SEARCH_RESUME_BUDGET : Int = 20000

///|
const MESSAGE_SEARCH_SNIPPET_CHARS : Int = 160

///|
pub(all) struct MbtHistoryRequestPlan {
  ok : Bool
  errorCode : String
  errorStatus : Int
  errorMessage : String
  forward : Bool
  requestedLimit : Int
  expandCap : Int
  passExpandFoldedTo : Bool
}

///|
#export_name("planHistoryRequest")
pub fn plan_history_request(
  has_after_sequence : Bool,
  has_after_position : Bool,
  order : String?,
  has_limit : Bool,
  limit : Int,
  has_expand_folded_to : Bool,
  expand_folded_to : Double,
  max_fold_limit : Int,
) -> MbtHistoryRequestPlan {
  let forward = has_after_sequence || has_after_position
  let requested_limit = if has_limit { limit } else { 50 }
  if has_expand_folded_to {
    if !is_safe_int_double(expand_folded_to) ||
      expand_folded_to < 1.0 ||
      expand_folded_to > max_fold_limit.to_double() {
      return {
        ok: false,
        errorCode: "invalid_request",
        errorStatus: 400,
        errorMessage: "History fold scan limit is invalid",
        forward,
        requestedLimit: requested_limit,
        expandCap: requested_limit,
        passExpandFoldedTo: false,
      }
    }
  }
  let is_position_order = match order {
    Some("position") => true
    _ => false
  }
  let expand_cap = if !forward && is_position_order && has_expand_folded_to {
    let raw_expand = expand_folded_to.to_int()
    let floored = if raw_expand > requested_limit {
      raw_expand
    } else {
      requested_limit
    }
    if floored < max_fold_limit { floored } else { max_fold_limit }
  } else {
    requested_limit
  }
  {
    ok: true,
    errorCode: "",
    errorStatus: 200,
    errorMessage: "",
    forward,
    requestedLimit: requested_limit,
    expandCap: expand_cap,
    passExpandFoldedTo: expand_cap > requested_limit,
  }
}

///|
pub(all) struct MbtHistoryPageBudgetResult {
  ok : Bool
  errorCode : String
  errorStatus : Int
  errorMessage : String
  startIndex : Int
  endIndex : Int
  truncated : Bool
}

///|
/// Computes the contiguous `[startIndex, endIndex)` slice of `candidates` that
/// fits within `page_byte_budget` (`4 * 1024 * 1024` bytes), preserving
/// newest-first selection on backward reads and oldest-first on forward reads.
#export_name("selectHistoryPageByBudget")
pub fn select_history_page_by_budget(
  candidate_wire_bytes : FixedArray[Int],
  forward : Bool,
  page_byte_budget : Int,
) -> MbtHistoryPageBudgetResult {
  let n = candidate_wire_bytes.length()
  if n == 0 {
    return {
      ok: true,
      errorCode: "",
      errorStatus: 200,
      errorMessage: "",
      startIndex: 0,
      endIndex: 0,
      truncated: false,
    }
  }
  let mut page_bytes = 0
  let mut selected = 0
  if forward {
    for i = 0; i < n; i = i + 1 {
      let bytes = candidate_wire_bytes[i] + 512
      if page_bytes + bytes > page_byte_budget {
        if selected == 0 {
          return {
            ok: false,
            errorCode: "history_message_exceeds_page_budget",
            errorStatus: 413,
            errorMessage: "Message exceeds the history page byte budget",
            startIndex: 0,
            endIndex: 0,
            truncated: true,
          }
        }
        break
      }
      selected = selected + 1
      page_bytes = page_bytes + bytes
    }
    {
      ok: true,
      errorCode: "",
      errorStatus: 200,
      errorMessage: "",
      startIndex: 0,
      endIndex: selected,
      truncated: selected < n,
    }
  } else {
    let mut i = n - 1
    while i >= 0 {
      let bytes = candidate_wire_bytes[i] + 512
      if page_bytes + bytes > page_byte_budget {
        if selected == 0 {
          return {
            ok: false,
            errorCode: "history_message_exceeds_page_budget",
            errorStatus: 413,
            errorMessage: "Message exceeds the history page byte budget",
            startIndex: 0,
            endIndex: 0,
            truncated: true,
          }
        }
        break
      }
      selected = selected + 1
      page_bytes = page_bytes + bytes
      i = i - 1
    }
    {
      ok: true,
      errorCode: "",
      errorStatus: 200,
      errorMessage: "",
      startIndex: n - selected,
      endIndex: n,
      truncated: selected < n,
    }
  }
}

///|
/// Trims decoded batch channel tails newest-first under per-channel and
/// batch-wide wire-byte budgets, returning for each channel:
/// `{ channelId, keepStartIndex, keepCount, hasMore, omitChannel }`.
#export_name("planBatchTailByteTrimsJson")
pub fn plan_batch_tail_byte_trims_json(
  channels_json : String,
  per_channel_budget : Int,
  total_budget : Int,
) -> String {
  let channels = match parse_json_arr(channels_json) {
    Some(arr) => arr
    None => return "[]"
  }
  let plans : Array[Json] = []
  let mut total_bytes = 0
  for c = 0; c < channels.length(); c = c + 1 {
    let ch = match channels[c] {
      Object(m) => m
      _ => continue
    }
    let channel_id = match obj_get_str(ch, "channelId") {
      Some(s) => s
      None => continue
    }
    let base_has_more = obj_get_bool_or(ch, "hasMore", false)
    let sizes = match obj_get_arr(ch, "messageBytes") {
      Some(a) => a
      None => []
    }
    let n = sizes.length()
    let mut kept = 0
    let mut channel_bytes = 0
    let mut i = n - 1
    while i >= 0 {
      let msg_bytes = match sizes[i] {
        Number(v, ..) => v.to_int()
        _ => 0
      }
      let bytes = msg_bytes + 256
      let is_newest = kept == 0
      if (!is_newest && channel_bytes + bytes > per_channel_budget) ||
        total_bytes + bytes > total_budget {
        break
      }
      kept = kept + 1
      channel_bytes = channel_bytes + bytes
      total_bytes = total_bytes + bytes
      i = i - 1
    }
    let omit = n > 0 && kept == 0
    let entry : Map[String, Json] = Map([])
    entry.set("channelId", json_str(channel_id))
    entry.set("keepStartIndex", json_int(n - kept))
    entry.set("keepCount", json_int(kept))
    entry.set("hasMore", json_bool(base_has_more || kept < n))
    entry.set("omitChannel", json_bool(omit))
    plans.push(json_obj(entry))
  }
  stringify_json(json_arr(plans))
}

///|
pub(all) struct MbtBatchFoldPhase2Plan {
  shouldRunPhase2 : Bool
  remainingByteBudget : Int
  phase2TotalMaxBytes : Int
}

///|
#export_name("planBatchTailsFoldPhase2")
pub fn plan_batch_tails_fold_phase2(
  underfilled_count : Int,
  phase1_estimated_bytes : Int,
  total_byte_budget : Int,
) -> MbtBatchFoldPhase2Plan {
  let remaining = if total_byte_budget > phase1_estimated_bytes {
    total_byte_budget - phase1_estimated_bytes
  } else {
    0
  }
  let should_run = underfilled_count > 0 && remaining >= 32768
  let phase2_max = if remaining < total_byte_budget {
    remaining
  } else {
    total_byte_budget
  }
  {
    shouldRunPhase2: should_run,
    remainingByteBudget: remaining,
    phase2TotalMaxBytes: phase2_max,
  }
}

///|
pub(all) struct MbtSearchQueryPlan {
  ok : Bool
  errorCode : String
  errorStatus : Int
  errorMessage : String
  needle : String
  budget : Int
  resultLimit : Int
  candidatePageSize : Int
}

///|
#export_name("planMessageSearchQuery")
pub fn plan_message_search_query(
  query : String,
  has_channel_id : Bool,
  has_from : Bool,
  has_resume_token : Bool,
) -> MbtSearchQueryPlan {
  let needle = ascii_lower(trim_js(query))
  if (needle.length() == 0 && !has_channel_id && !has_from) ||
    needle.length() > 200 {
    return {
      ok: false,
      errorCode: "invalid_request",
      errorStatus: 400,
      errorMessage: "Search query is invalid",
      needle: "",
      budget: 0,
      resultLimit: MESSAGE_SEARCH_RESULT_LIMIT,
      candidatePageSize: MESSAGE_SEARCH_CANDIDATE_PAGE,
    }
  }
  let budget = if has_resume_token {
    MESSAGE_SEARCH_RESUME_BUDGET
  } else {
    MESSAGE_SEARCH_FIRST_BUDGET
  }
  {
    ok: true,
    errorCode: "",
    errorStatus: 200,
    errorMessage: "",
    needle,
    budget,
    resultLimit: MESSAGE_SEARCH_RESULT_LIMIT,
    candidatePageSize: MESSAGE_SEARCH_CANDIDATE_PAGE,
  }
}

///|
fn build_search_snippet(text : String, at : Int, length : Int) -> String {
  let raw_half = (MESSAGE_SEARCH_SNIPPET_CHARS - length) / 2
  let half = if raw_half > 0 { raw_half } else { 0 }
  let start = if at - half > 0 { at - half } else { 0 }
  let raw_end = start + MESSAGE_SEARCH_SNIPPET_CHARS
  let end = if raw_end < text.length() { raw_end } else { text.length() }
  let prefix = if start > 0 { "…" } else { "" }
  let suffix = if end < text.length() { "…" } else { "" }
  prefix + collapse_ws_to_space(slice_str(text, start, end)) + suffix
}

///|
fn extract_search_sender_label(snapshot : Map[String, Json]?) -> String {
  match snapshot {
    Some(s) => {
      let keys = ["label", "name", "agentName"]
      for i = 0; i < keys.length(); i = i + 1 {
        match obj_get_str(s, keys[i]) {
          Some(v) => if trim_js(v).length() > 0 { return v }
          None => ()
        }
      }
      ""
    }
    None => ""
  }
}

///|
fn search_agent_name_matches_map(
  snapshot : Map[String, Json]?,
  wanted_lower : String,
) -> Bool {
  match snapshot {
    Some(s) => {
      let keys = ["agentName", "name"]
      for i = 0; i < keys.length(); i = i + 1 {
        match obj_get_str(s, keys[i]) {
          Some(v) => if ascii_lower(v) == wanted_lower { return true }
          None => ()
        }
      }
      false
    }
    None => false
  }
}

///|
/// Pure candidate matcher for `matchMessageSearchCandidate`.
/// Accepts pre-decoded candidate JSON `{ messageId, channelId, entityVersion,
/// searchRankSequence, timelineSequence, sentAt, body, bodyLower,
/// senderSnapshot, attachmentNames, attachmentNamesLower }`.
/// Returns `"null"` if no match, or the serialized `MessageSearchHit` JSON.
#export_name("matchSearchCandidateJson")
pub fn match_search_candidate_json(
  candidate_json : String,
  needle_lower : String,
  agent_name_lower : String?,
) -> String {
  let cand = match parse_json_obj(candidate_json) {
    Some(m) => m
    None => return "null"
  }
  let snapshot = obj_get_obj(cand, "senderSnapshot")
  let sender_label = extract_search_sender_label(snapshot)
  match agent_name_lower {
    Some(wanted) => {
      // Also allow pre-lowercased snapshot fields if non-ASCII case folding was applied by TS
      let matched = match obj_get_bool(cand, "agentNameMatched") {
        Some(b) => b
        None => search_agent_name_matches_map(snapshot, wanted)
      }
      if !matched {
        return "null"
      }
    }
    None => ()
  }
  let body = match obj_get_str(cand, "body") {
    Some(b) => b
    None => ""
  }
  let body_lower = match obj_get_str(cand, "bodyLower") {
    Some(b) => b
    None => ascii_lower(body)
  }
  let body_at = index_of_str(body_lower, needle_lower, 0)
  let mut attachment_name = ""
  if body_at < 0 {
    let att_names = obj_get_arr(cand, "attachmentNames")
    let att_lowers = obj_get_arr(cand, "attachmentNamesLower")
    match att_names {
      Some(names) =>
        for i = 0; i < names.length(); i = i + 1 {
          let name = match names[i] {
            String(s) => s
            _ => continue
          }
          let name_lower = match att_lowers {
            Some(lowers) =>
              if i < lowers.length() {
                match lowers[i] {
                  String(s) => s
                  _ => ascii_lower(name)
                }
              } else {
                ascii_lower(name)
              }
            None => ascii_lower(name)
          }
          if index_of_str(name_lower, needle_lower, 0) >= 0 {
            attachment_name = name
            break
          }
        }
      None => ()
    }
  }
  let sender_at = if body_at < 0 && attachment_name.length() == 0 {
    let label_lower = match obj_get_str(cand, "senderLabelLower") {
      Some(s) => s
      None => ascii_lower(sender_label)
    }
    index_of_str(label_lower, needle_lower, 0)
  } else {
    -1
  }
  if body_at < 0 && attachment_name.length() == 0 && sender_at < 0 {
    return "null"
  }
  let field = if body_at >= 0 {
    "body"
  } else if attachment_name.length() > 0 {
    "attachment"
  } else {
    "sender"
  }
  let field_priority = if body_at >= 0 {
    0
  } else if attachment_name.length() > 0 {
    1
  } else {
    2
  }
  let snippet = if body_at >= 0 {
    build_search_snippet(body, body_at, needle_lower.length())
  } else if attachment_name.length() > 0 {
    attachment_name
  } else {
    build_search_snippet(body, 0, 0)
  }
  let out : Map[String, Json] = Map([])
  out.set("kind", json_str("message"))
  match cand.get("messageId") {
    Some(mid) => {
      out.set("entityId", mid)
      out.set("messageId", mid)
    }
    None => ()
  }
  match cand.get("entityVersion") {
    Some(v) => out.set("entityVersion", v)
    None => ()
  }
  out.set("matchTier", json_str("verified_substring"))
  out.set("field", json_str(field))
  out.set("fieldPriority", json_int(field_priority))
  match cand.get("searchRankSequence") {
    Some(v) => out.set("searchRankSeq", v)
    None => ()
  }
  out.set("snippet", json_str(snippet))
  match cand.get("channelId") { Some(v) => out.set("channelId", v); None => () }
  match cand.get("timelineSequence") {
    Some(v) => out.set("timelineSequence", v)
    None => ()
  }
  out.set("senderLabel", json_str(sender_label))
  match cand.get("sentAt") { Some(v) => out.set("sentAt", v); None => () }
  stringify_json(json_obj(out))
}

///|
pub(all) struct MbtSearchStepDecision {
  continueScan : Bool
  nextRequested : Int
  execution : String
}

///|
#export_name("planSearchLoopStep")
pub fn plan_search_loop_step(
  scanned : Int,
  budget : Int,
  result_count : Int,
  result_limit : Int,
  candidate_page_size : Int,
  last_batch_count : Int,
  last_requested : Int,
  is_initial : Bool,
) -> MbtSearchStepDecision {
  if !is_initial &&
    result_count < result_limit &&
    last_batch_count < last_requested {
    return { continueScan: false, nextRequested: 0, execution: "proven" }
  }
  if scanned >= budget || result_count >= result_limit {
    return {
      continueScan: false,
      nextRequested: 0,
      execution: "budget_exhausted",
    }
  }
  let rem = budget - scanned
  let next_req = if candidate_page_size < rem {
    candidate_page_size
  } else {
    rem
  }
  { continueScan: true, nextRequested: next_req, execution: "continue" }
}
