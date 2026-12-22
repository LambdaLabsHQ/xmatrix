///| Channel activity classification, Agent inbox wake routing, work-activity
/// JSON validation & line formatting, and command-result JSON merging for
/// `@xmatrix/protocol`.

///|
pub(all) struct MbtAgentInboxWakeSpec {
  wakeKind : String
  targetInstanceId : String?
  sourceBlockId : String?
}

///|
pub(all) struct MbtNormalizeActivityResult {
  ok : Bool
  errorReason : String
  diffStepLens : FixedArray[Int]
  valueJson : String
}

///|
#export_name("activityHarnessProgramId")
pub fn activity_harness_program_id(card_id : String) -> String {
  let full = "norn-harness:" + card_id
  if full.length() > 240 {
    slice_str(full, 0, 240)
  } else {
    full
  }
}

///|
#export_name("activityResolveMessageKind")
pub fn activity_resolve_message_kind(
  requested : String?,
  is_activity : Bool,
  is_quiet : Bool,
) -> String? {
  if is_activity {
    Some("xmatrix.activity")
  } else if is_quiet {
    Some("xmatrix.quiet")
  } else {
    requested
  }
}

///|
#export_name("activityIsAgentInstructionJson")
pub fn activity_is_agent_instruction_json(
  metadata_json : String,
  has_voice_handoff : Bool,
) -> Bool {
  let meta = match parse_sentinel_envelope(metadata_json) {
    Some(v) =>
      match json_as_obj(v) {
        Some(m) => m
        None => return false
      }
    None => return false
  }
  if has_voice_handoff {
    return true
  }
  if json_get_bool(meta, "xmatrixCollaboratorGoalSync") == Some(true) {
    return true
  }
  let is_sys_fact = json_get_str(meta, "xmatrixProvenance") == Some("system_fact")
  if is_sys_fact &&
    (json_obj_get(meta, "xmatrixConnectorReceiptWake") is Some(_) ||
      json_obj_get(meta, "xmatrixDocumentCommentWake") is Some(_)) {
    return true
  }
  let sys_notice = json_get_bool(meta, "xmatrixSystemNotice") == Some(true)
  let quiet = json_get_bool(meta, "xmatrixQuiet") == Some(true)
  if (sys_notice || quiet) && json_obj_get(meta, "xmatrixSettingsReady") is Some(_) {
    return true
  }
  if !sys_notice {
    return false
  }
  if json_obj_get(meta, "xmatrixSwitchContinuation") is Some(_) ||
    json_obj_get(meta, "xmatrixPageCoWrite") is Some(_) ||
    json_obj_get(meta, "xmatrixNornEndWake") is Some(_) {
    return true
  }
  match json_get_obj(meta, "xmatrixTurnRetry") {
    Some(retry) =>
      json_get_str(retry, "state") == Some("issued") &&
      json_get_num(retry, "version") == Some(1.0)
    None => false
  }
}

///|
fn is_word_char(c : Int) -> Bool {
  is_ascii_alnum(c) || c == 0x5F
}

///| O(n) check for `\bThe program finished:\s*Answered\(`
fn has_norn_answered_body(body : String) -> Bool {
  let needle = "The program finished:"
  let nlen = needle.length()
  let blen = body.length()
  if blen < nlen + 9 {
    return false
  }
  for i = 0; i <= blen - nlen; i = i + 1 {
    if i > 0 && is_word_char(body.code_unit_at(i - 1).to_int()) {
      continue
    }
    let mut matched = true
    for k = 0; k < nlen; k = k + 1 {
      if body.code_unit_at(i + k) != needle.code_unit_at(k) {
        matched = false
        break
      }
    }
    if matched {
      let mut j = i + nlen
      while j < blen && is_js_ws(body.code_unit_at(j).to_int()) {
        j = j + 1
      }
      if str_starts_with(slice_str(body, j, blen), "Answered(") {
        return true
      }
    }
  }
  false
}

///|
fn json_is_falsy(j : Json?) -> Bool {
  match j {
    None => true
    Some(Null) => true
    Some(False) => true
    Some(String(s)) => s.length() == 0
    Some(Number(n, ..)) => n == 0.0 || n != n
    _ => false
  }
}

///|
#export_name("activityIsSettledSystemTransitionJson")
pub fn activity_is_settled_system_transition_json(entry_json : String) -> Bool {
  let entry = match parse_sentinel_envelope(entry_json) {
    Some(v) =>
      match json_as_obj(v) {
        Some(m) => m
        None => return false
      }
    None => return false
  }
  let message_id = opt_str_or_empty(json_get_str(entry, "messageId"))
  let body = opt_str_or_empty(json_get_str(entry, "body"))
  if str_starts_with(message_id, "norn-end:") && has_norn_answered_body(body) {
    return true
  }
  let meta = match json_get_obj(entry, "metadata") {
    Some(m) => m
    None => return false
  }
  if json_get_bool(meta, "xmatrixSystemNotice") != Some(true) {
    return false
  }
  if json_get_str(meta, "source") == Some("machine_stop_result") &&
    json_get_str(meta, "stopOutcome") == Some("completed") &&
    json_get_bool(meta, "startupFailed") != Some(true) &&
    json_is_falsy(json_obj_get(meta, "stopCause")) {
    return true
  }
  if json_obj_get(meta, "xmatrixSettingsReady") is Some(_) ||
    str_starts_with(message_id, "settings-ready:") ||
    json_obj_get(meta, "xmatrixSwitchContinuation") is Some(_) ||
    json_obj_get(meta, "xmatrixTurnRetry") is Some(_) ||
    json_obj_get(meta, "xmatrixStallRecoveredAt") is Some(_) ||
    json_obj_get(meta, "xmatrixQuestionnaireState") is Some(_) ||
    json_get_str(meta, "kind") == Some("xmatrix.questionnaire.withdrawn") ||
    str_starts_with(message_id, "questionnaire-withdrawn:") {
    return true
  }
  false
}

///|
#export_name("activityClassifyRecordSurface")
pub fn activity_classify_record_surface(
  is_agent_instruction : Bool,
  is_questionnaire_answer : Bool,
  is_norn_ask_program : Bool,
  is_settled_transition : Bool,
  is_retired_plan : Bool,
  has_channel_activity : Bool,
) -> String {
  if is_agent_instruction || is_questionnaire_answer || is_norn_ask_program {
    "agent_inbox_wake"
  } else if is_settled_transition || is_retired_plan {
    "settled_transition"
  } else if has_channel_activity {
    "execution_activity"
  } else {
    "document_block"
  }
}

///|
fn trim_opt_nonempty(v : String?) -> String? {
  match v {
    Some(s) => {
      let t = trim_js(s)
      if t.length() > 0 { Some(t) } else { None }
    }
    None => None
  }
}

///|
fn first_nonempty(a : String?, b : String?) -> String? {
  match trim_opt_nonempty(a) {
    Some(v) => Some(v)
    None => trim_opt_nonempty(b)
  }
}

///|
#export_name("activityExtractInboxWakeSpecJson")
pub fn activity_extract_inbox_wake_spec_json(
  input_json : String,
  is_agent_instruction : Bool,
) -> MbtAgentInboxWakeSpec? {
  if !is_agent_instruction {
    return None
  }
  let input = match parse_sentinel_envelope(input_json) {
    Some(v) =>
      match json_as_obj(v) {
        Some(m) => m
        None => return None
      }
    None => return None
  }
  let meta = match json_get_obj(input, "metadata") {
    Some(m) => m
    None => return None
  }
  if json_get_str(meta, "kind") == Some("xmatrix.questionnaire_answer.v1") {
    return None
  }
  let reply_to = json_get_str(input, "replyToMessageId")
  if json_obj_get(meta, "xmatrixSwitchContinuation") is Some(v) {
    let inst_id = match json_as_obj(v) {
      Some(o) => json_get_str(o, "instanceId")
      None => None
    }
    return Some({
      wakeKind: "switch-continuation",
      targetInstanceId: trim_opt_nonempty(inst_id),
      sourceBlockId: first_nonempty(json_get_str(meta, "sourceMessageId"), reply_to),
    })
  }
  if json_obj_get(meta, "xmatrixTurnRetry") is Some(v) {
    let inst_id = match json_as_obj(v) {
      Some(o) => json_get_str(o, "instanceId")
      None => None
    }
    return Some({
      wakeKind: "capacity-retry",
      targetInstanceId: trim_opt_nonempty(inst_id),
      sourceBlockId: trim_opt_nonempty(reply_to),
    })
  }
  if json_obj_get(meta, "xmatrixPageCoWrite") is Some(_) {
    return Some({
      wakeKind: "page-co-write",
      targetInstanceId: trim_opt_nonempty(json_get_str(meta, "xmatrixRequesterInstanceId")),
      sourceBlockId: trim_opt_nonempty(reply_to),
    })
  }
  if json_obj_get(meta, "xmatrixNornEndWake") is Some(_) {
    return Some({
      wakeKind: "norn-end-wake",
      targetInstanceId: first_nonempty(
        json_get_str(meta, "xmatrixOnlyInstanceId"),
        json_get_str(meta, "xmatrixRequesterInstanceId"),
      ),
      sourceBlockId: trim_opt_nonempty(reply_to),
    })
  }
  if json_obj_get(meta, "xmatrixConnectorReceiptWake") is Some(v) {
    let cmd_id = match json_as_obj(v) {
      Some(o) => json_get_str(o, "commandMessageId")
      None => None
    }
    return Some({
      wakeKind: "connector-receipt-wake",
      targetInstanceId: trim_opt_nonempty(json_get_str(meta, "xmatrixConnectorRequesterInstanceId")),
      sourceBlockId: first_nonempty(cmd_id, reply_to),
    })
  }
  if json_obj_get(meta, "xmatrixSettingsReady") is Some(v) {
    let card_id = match json_as_obj(v) {
      Some(o) => json_get_str(o, "cardMessageId")
      None => None
    }
    return Some({
      wakeKind: "settings-ready",
      targetInstanceId: first_nonempty(
        json_get_str(meta, "xmatrixRequesterInstanceId"),
        json_get_str(meta, "xmatrixConnectorRequesterInstanceId"),
      ),
      sourceBlockId: first_nonempty(card_id, reply_to),
    })
  }
  if json_obj_get(meta, "xmatrixDocumentCommentWake") is Some(v) {
    let (target_id, anchor_id) = match json_as_obj(v) {
      Some(o) => (json_get_str(o, "targetInstanceId"), json_get_str(o, "anchorBlockId"))
      None => (None, None)
    }
    return Some({
      wakeKind: "document-comment",
      targetInstanceId: first_nonempty(target_id, json_get_str(meta, "xmatrixRequesterInstanceId")),
      sourceBlockId: first_nonempty(anchor_id, reply_to),
    })
  }
  if json_get_bool(meta, "xmatrixCollaboratorGoalSync") == Some(true) {
    return Some({
      wakeKind: "collaborator-goal-sync",
      targetInstanceId: trim_opt_nonempty(json_get_str(meta, "xmatrixRequesterInstanceId")),
      sourceBlockId: trim_opt_nonempty(reply_to),
    })
  }
  None
}

///|
fn validate_single_line_text(value : String, max_chars : Int) -> Bool {
  if value.length() == 0 || trim_js(value) != value {
    return false
  }
  if has_control_char(value) {
    return false
  }
  codepoint_count(value) <= max_chars
}

///|
#export_name("activityIsBoundedMultiLineDiff")
pub fn activity_is_bounded_multi_line_diff(value : String, max_chars : Int) -> Bool {
  if trim_js(value).length() == 0 {
    return false
  }
  let len = value.length()
  for i = 0; i < len; i = i + 1 {
    if is_disallowed_diff_control_char(value.code_unit_at(i).to_int()) {
      return false
    }
  }
  codepoint_count(value) <= max_chars
}

///|
fn parse_pull_request_url(url : String) -> (String, Int)? {
  let prefix = "https://github.com/"
  if !str_starts_with(url, prefix) {
    return None
  }
  let len = url.length()
  let owner_start = prefix.length()
  let slash1 = index_of_char(url, 0x2F, owner_start)
  if slash1 <= owner_start {
    return None
  }
  let owner = slice_str(url, owner_start, slash1)
  if owner.length() < 1 || owner.length() > 39 {
    return None
  }
  if !is_ascii_alnum(owner.code_unit_at(0).to_int()) {
    return None
  }
  for i = 1; i < owner.length(); i = i + 1 {
    let c = owner.code_unit_at(i).to_int()
    if !(is_ascii_alnum(c) || c == 0x2D) {
      return None
    }
  }
  let repo_start = slash1 + 1
  let slash2 = index_of_char(url, 0x2F, repo_start)
  if slash2 <= repo_start {
    return None
  }
  let repo = slice_str(url, repo_start, slash2)
  if repo.length() < 1 || repo.length() > 100 {
    return None
  }
  for i = 0; i < repo.length(); i = i + 1 {
    let c = repo.code_unit_at(i).to_int()
    if !(is_ascii_alnum(c) || c == 0x2E || c == 0x5F || c == 0x2D) {
      return None
    }
  }
  let pull_prefix = "/pull/"
  if !str_starts_with(slice_str(url, slash2, len), pull_prefix) {
    return None
  }
  let num_str = slice_str(url, slash2 + pull_prefix.length(), len)
  let num = parse_positive_int_digits(num_str, 9)
  if num <= 0 {
    return None
  }
  Some((owner + "/" + repo, num))
}

///|
fn norm_activity_err(reason : String) -> MbtNormalizeActivityResult {
  { ok: false, errorReason: reason, diffStepLens: [], valueJson: "" }
}

///|
#export_name("activityNormalizeJson")
pub fn activity_normalize_json(value_json : String) -> MbtNormalizeActivityResult {
  let input = match parse_sentinel_envelope(value_json) {
    Some(v) =>
      match json_as_obj(v) {
        Some(m) => m
        None => return norm_activity_err("activity")
      }
    None => return norm_activity_err("activity")
  }
  let kind = match json_get_str(input, "kind") {
    Some(k) => k
    None => return norm_activity_err("kind")
  }
  if kind == "plan" {
    return norm_activity_err("plan_retired")
  }
  if kind == "pull_request" {
    if !json_obj_only_keys(input, ["kind", "repository", "number", "url"]) {
      return norm_activity_err("pull_request_fields")
    }
    let url = match json_get_str(input, "url") {
      Some(u) => u
      None => return norm_activity_err("pull_request_url")
    }
    let (repo, num) = match parse_pull_request_url(url) {
      Some(p) => p
      None => return norm_activity_err("pull_request_url")
    }
    match json_obj_get(input, "repository") {
      Some(r) => if json_as_str(r) != Some(repo) { return norm_activity_err("pull_request_mismatch") }
      None => ()
    }
    match json_obj_get(input, "number") {
      Some(n) => if json_as_num(n) != Some(num.to_double()) { return norm_activity_err("pull_request_mismatch") }
      None => ()
    }
    let out : Map[String, Json] = Map([
      ("kind", Json::string("pull_request")),
      ("repository", Json::string(repo)),
      ("number", Json::number(num.to_double())),
      ("url", Json::string(url)),
    ])
    return { ok: true, errorReason: "", diffStepLens: [], valueJson: Json::object(out).stringify() }
  }
  if kind == "work" {
    if !json_obj_only_keys(input, [
      "kind", "startedAt", "endedAt", "steps", "inProgress",
      "evaluationId", "turnId", "subjectBlockId",
    ]) {
      return norm_activity_err("work_fields")
    }
    let in_progress = match json_obj_get(input, "inProgress") {
      None => false
      Some(True) => true
      _ => return norm_activity_err("work_in_progress")
    }
    let eval_id : String? = match json_obj_get(input, "evaluationId") {
      None => None
      Some(String(s)) =>
        if validate_single_line_text(s, 300) { Some(s) }
        else { return norm_activity_err("work_evaluation_id") }
      _ => return norm_activity_err("work_evaluation_id")
    }
    let turn_id : String? = match json_obj_get(input, "turnId") {
      None => None
      Some(String(s)) =>
        if validate_single_line_text(s, 300) { Some(s) }
        else { return norm_activity_err("work_turn_id") }
      _ => return norm_activity_err("work_turn_id")
    }
    let subj_id : String? = match json_obj_get(input, "subjectBlockId") {
      None => None
      Some(String(s)) =>
        if validate_single_line_text(s, 300) { Some(s) }
        else { return norm_activity_err("work_subject_block_id") }
      _ => return norm_activity_err("work_subject_block_id")
    }
    let started_str = match json_get_str(input, "startedAt") {
      Some(s) => s
      None => return norm_activity_err("work_timestamps")
    }
    let ended_str = match json_get_str(input, "endedAt") {
      Some(s) => s
      None => return norm_activity_err("work_timestamps")
    }
    let started_t = match parse_rfc3339_instant(started_str) {
      Some(t) => t
      None => return norm_activity_err("work_timestamps")
    }
    let ended_t = match parse_rfc3339_instant(ended_str) {
      Some(t) => t
      None => return norm_activity_err("work_timestamps")
    }
    if cmp_rfc3339(ended_t, started_t) < 0 {
      return norm_activity_err("work_timestamps")
    }
    let raw_steps = match json_get_arr(input, "steps") {
      Some(a) => if a.length() <= 50 { a } else { return norm_activity_err("work_steps") }
      None => return norm_activity_err("work_steps")
    }
    let clean_steps : Array[Json] = []
    let diff_lens : Array[Int] = []
    for i = 0; i < raw_steps.length(); i = i + 1 {
      let step = match json_as_obj(raw_steps[i]) {
        Some(m) => m
        None => return norm_activity_err("work_step")
      }
      if !json_obj_only_keys(step, ["tool", "detail", "diff", "at"]) {
        return norm_activity_err("work_step_fields")
      }
      let tool = match json_get_str(step, "tool") {
        Some(t) =>
          if validate_single_line_text(t, 80) { t }
          else { return norm_activity_err("work_step_tool") }
        None => return norm_activity_err("work_step_tool")
      }
      let detail : String? = match json_obj_get(step, "detail") {
        None => None
        Some(String(d)) =>
          if validate_single_line_text(d, 160) { Some(d) }
          else { return norm_activity_err("work_step_detail") }
        _ => return norm_activity_err("work_step_detail")
      }
      let diff : String? = match json_obj_get(step, "diff") {
        None => None
        Some(String(d)) =>
          if activity_is_bounded_multi_line_diff(d, 4000) {
            diff_lens.push(codepoint_count(d))
            Some(d)
          } else {
            return norm_activity_err("work_step_diff")
          }
        _ => return norm_activity_err("work_step_diff")
      }
      let at_str = match json_get_str(step, "at") {
        Some(a) =>
          match parse_rfc3339_instant(a) {
            Some(_) => a
            None => return norm_activity_err("work_step_at")
          }
        None => return norm_activity_err("work_step_at")
      }
      let step_obj : Map[String, Json] = Map([("tool", Json::string(tool))])
      match detail {
        Some(d) => step_obj.set("detail", Json::string(d))
        None => ()
      }
      match diff {
        Some(d) => step_obj.set("diff", Json::string(d))
        None => ()
      }
      step_obj.set("at", Json::string(at_str))
      clean_steps.push(Json::object(step_obj))
    }
    let out : Map[String, Json] = Map([
      ("kind", Json::string("work")),
      ("startedAt", Json::string(started_str)),
      ("endedAt", Json::string(ended_str)),
      ("steps", Json::array(clean_steps)),
    ])
    if in_progress { out.set("inProgress", Json::boolean(true)) }
    match eval_id { Some(v) => out.set("evaluationId", Json::string(v)); None => () }
    match turn_id { Some(v) => out.set("turnId", Json::string(v)); None => () }
    match subj_id { Some(v) => out.set("subjectBlockId", Json::string(v)); None => () }
    return {
      ok: true,
      errorReason: "",
      diffStepLens: FixedArray::from_array(diff_lens),
      valueJson: Json::object(out).stringify(),
    }
  }
  norm_activity_err("kind")
}

///|
fn strip_at_signs(s : String) -> String {
  let len = s.length()
  let buf = StringBuilder()
  let mut changed = false
  for i = 0; i < len; i = i + 1 {
    let c = s.code_unit_at(i).to_int()
    if c == 0x40 || c == 0xFF20 {
      changed = true
    } else {
      buf.write_string(slice_str(s, i, i + 1))
    }
  }
  if changed { buf.to_string() } else { s }
}

///|
fn format_work_duration_ms(diff_ms : Double) -> String {
  if diff_ms <= 0.0 {
    return "1s"
  }
  let rounded = (diff_ms / 1000.0 + 0.5).floor().to_int()
  let total_seconds = if rounded < 1 { 1 } else { rounded }
  if total_seconds < 60 {
    return total_seconds.to_string() + "s"
  }
  let minutes = total_seconds / 60
  let seconds = total_seconds % 60
  if seconds == 0 {
    minutes.to_string() + "m"
  } else {
    minutes.to_string() + "m " + seconds.to_string() + "s"
  }
}

///|
#export_name("activityFormatLineJson")
pub fn activity_format_line_json(activity_json : String) -> String {
  let obj = match parse_sentinel_envelope(activity_json) {
    Some(v) =>
      match json_as_obj(v) {
        Some(m) => m
        None => return ""
      }
    None => return ""
  }
  if json_get_str(obj, "kind") == Some("pull_request") {
    let repo = opt_str_or_empty(json_get_str(obj, "repository"))
    let num = match json_get_num(obj, "number") { Some(n) => n.to_int(); None => 0 }
    return strip_at_signs("↗ Opened pull request " + repo + "#" + num.to_string())
  }
  let started = match json_get_str(obj, "startedAt") { Some(s) => parse_rfc3339_instant(s); None => None }
  let ended = match json_get_str(obj, "endedAt") { Some(s) => parse_rfc3339_instant(s); None => None }
  let diff_ms = match (started, ended) {
    (Some(s), Some(e)) =>
      if cmp_rfc3339(e, s) > 0 {
        let frac_diff_ms = ((e.1 - s.1) / 1000000).to_double()
        (e.0 - s.0) + frac_diff_ms
      } else {
        0.0
      }
    _ => 0.0
  }
  let duration = format_work_duration_ms(diff_ms)
  let steps = match json_get_arr(obj, "steps") { Some(a) => a; None => [] }
  let count = steps.length()
  if count == 0 {
    return strip_at_signs("Worked for " + duration)
  }
  let paths : Array[String] = []
  let mut unnamed = 0
  for i = 0; i < count; i = i + 1 {
    match json_as_obj(steps[i]) {
      Some(step) => {
        let diff = opt_str_or_empty(json_get_str(step, "diff"))
        if diff.length() == 0 {
          continue
        }
        let detail = opt_str_or_empty(json_get_str(step, "detail"))
        if detail.length() > 0 {
          let mut seen = false
          for k = 0; k < paths.length(); k = k + 1 {
            if paths[k] == detail {
              seen = true
              break
            }
          }
          if !seen {
            paths.push(detail)
          }
        } else {
          unnamed = unnamed + 1
        }
      }
      None => ()
    }
  }
  let files = paths.length() + unnamed
  let action_word = if count == 1 { "action" } else { "actions" }
  let file_part = if files > 0 {
    let file_word = if files == 1 { "file" } else { "files" }
    " · " + files.to_string() + " " + file_word
  } else {
    ""
  }
  strip_at_signs(
    "Worked for " + duration + " · " + count.to_string() + " " + action_word + file_part,
  )
}

///|
#export_name("activityIsReservedMetadataKey")
pub fn activity_is_reserved_metadata_key(key : String) -> Bool {
  if key == "crossChannelReply" || key == "appMentions" || key == "nornRequest" {
    return true
  }
  if key.length() < 7 {
    return false
  }
  to_ascii_lower(slice_str(key, 0, 7)) == "xmatrix"
}

///|
fn is_valid_ordinal_str(s : String) -> Bool {
  let len = s.length()
  if len == 0 {
    return false
  }
  let first = s.code_unit_at(0).to_int()
  if first < 0x31 || first > 0x39 {
    return false
  }
  for i = 1; i < len; i = i + 1 {
    if !is_ascii_digit(s.code_unit_at(i).to_int()) {
      return false
    }
  }
  true
}

///|
fn merge_keyed_json_array(
  held_arr : Array[Json]?,
  inc_arr : Array[Json]?,
  key_fn : (Map[String, Json]) -> (String, String, String),
) -> Json {
  let combined : Array[(String, String, String, Json)] = []
  let ingest = fn(arr : Array[Json]?) {
    match arr {
      Some(items) =>
        for i = 0; i < items.length(); i = i + 1 {
          match json_as_obj(items[i]) {
            Some(obj) => {
              let (k, at, tie) = key_fn(obj)
              let mut found = -1
              for j = 0; j < combined.length(); j = j + 1 {
                if combined[j].0 == k {
                  found = j
                  break
                }
              }
              if found == -1 {
                combined.push((k, at, tie, items[i]))
              } else if at >= combined[found].1 {
                combined[found] = (k, at, tie, items[i])
              }
            }
            None => ()
          }
        }
      None => ()
    }
  }
  ingest(held_arr)
  ingest(inc_arr)
  let n = combined.length()
  for i = 1; i < n; i = i + 1 {
    let cur = combined[i]
    let mut j = i - 1
    while j >= 0 &&
      (combined[j].1 > cur.1 ||
        (combined[j].1 == cur.1 && combined[j].2 > cur.2)) {
      combined[j + 1] = combined[j]
      j = j - 1
    }
    combined[j + 1] = cur
  }
  Json::array(combined.map(fn(item) { item.3 }))
}

///|
fn merge_command_results_maps(
  held : Map[String, Json]?,
  incoming : Map[String, Json],
) -> Map[String, Json] {
  let out : Map[String, Json] = Map([])
  match held {
    Some(h) =>
      for k, v in h {
        if !json_is_undefined(v) {
          out.set(k, v)
        }
      }
    None => ()
  }
  for k, v in incoming {
    if !json_is_undefined(v) {
      out.set(k, v)
    }
  }
  let held_prob = match held { Some(h) => json_get_obj(h, "problem"); None => None }
  let inc_prob = json_get_obj(incoming, "problem")
  match (held_prob, inc_prob) {
    (Some(hp), Some(ip)) => {
      let hc = match json_get_num(hp, "count") { Some(c) => c; None => 0.0 }
      let ic = match json_get_num(ip, "count") { Some(c) => c; None => 0.0 }
      let later = if ic >= hc { ip } else { hp }
      let merged : Map[String, Json] = Map([])
      for k, v in later {
        if !json_is_undefined(v) { merged.set(k, v) }
      }
      let retry_id = match json_get_str(hp, "retryId") {
        Some(r) => if r.length() > 0 { Some(r) } else { json_get_str(ip, "retryId") }
        None => json_get_str(ip, "retryId")
      }
      match retry_id {
        Some(r) => if r.length() > 0 { merged.set("retryId", Json::string(r)) }
        None => ()
      }
      out.set("problem", Json::object(merged))
    }
    _ => ()
  }
  let held_notes = match held { Some(h) => json_get_arr(h, "notes"); None => None }
  let inc_notes = json_get_arr(incoming, "notes")
  if held_notes is Some(_) || inc_notes is Some(_) {
    out.set("notes", merge_keyed_json_array(held_notes, inc_notes, fn(o) {
      let id = opt_str_or_empty(json_get_str(o, "id"))
      let at = opt_str_or_empty(json_get_str(o, "at"))
      (id, at, id)
    }))
  }
  let held_int = match held { Some(h) => json_get_arr(h, "interrupts"); None => None }
  let inc_int = json_get_arr(incoming, "interrupts")
  if held_int is Some(_) || inc_int is Some(_) {
    out.set("interrupts", merge_keyed_json_array(held_int, inc_int, fn(o) {
      let id = opt_str_or_empty(json_get_str(o, "instanceId"))
      let at = opt_str_or_empty(json_get_str(o, "at"))
      (id, at, id)
    }))
  }
  let held_rec = match held { Some(h) => json_get_arr(h, "connectorReceipts"); None => None }
  let inc_rec = json_get_arr(incoming, "connectorReceipts")
  if held_rec is Some(_) || inc_rec is Some(_) {
    out.set("connectorReceipts", merge_keyed_json_array(held_rec, inc_rec, fn(o) {
      let id = opt_str_or_empty(json_get_str(o, "id"))
      let at = opt_str_or_empty(json_get_str(o, "at"))
      (id, at, id)
    }))
  }
  let held_reu = match held { Some(h) => json_get_arr(h, "reusedInstances"); None => None }
  let inc_reu = json_get_arr(incoming, "reusedInstances")
  if held_reu is Some(_) || inc_reu is Some(_) {
    out.set("reusedInstances", merge_keyed_json_array(held_reu, inc_reu, fn(o) {
      let sm = opt_str_or_empty(json_get_str(o, "sourceMention"))
      let id = opt_str_or_empty(json_get_str(o, "instanceId"))
      let at = opt_str_or_empty(json_get_str(o, "at"))
      (sm + "\u0000" + id, at, id)
    }))
  }
  out
}

///|
#export_name("activityMergeCommandResultsJson")
pub fn activity_merge_command_results_json(
  held_json : String,
  incoming_json : String,
) -> String {
  let held = match parse_sentinel_envelope(held_json) {
    Some(v) => json_as_obj(v)
    None => None
  }
  let incoming = match parse_sentinel_envelope(incoming_json) {
    Some(v) =>
      match json_as_obj(v) {
        Some(m) => m
        None => Map([])
      }
    None => Map([])
  }
  Json::object(merge_command_results_maps(held, incoming)).stringify()
}

///|
fn parse_connector_receipt_json(
  raw : Json,
  fixes_override : Json?,
) -> Json? {
  let entry = match json_as_obj(raw) { Some(m) => m; None => return None }
  let id = trim_js(opt_str_or_empty(json_get_str(entry, "id")))
  let app_id = trim_js(opt_str_or_empty(json_get_str(entry, "appId")))
  let app_name = trim_js(opt_str_or_empty(json_get_str(entry, "appName")))
  let body = opt_str_or_empty(json_get_str(entry, "body"))
  let at = trim_js(opt_str_or_empty(json_get_str(entry, "at")))
  if id.length() == 0 || id.length() > 240 ||
    app_id.length() == 0 || app_id.length() > 80 ||
    app_name.length() == 0 || app_name.length() > 160 ||
    body.length() == 0 || at.length() == 0 {
    return None
  }
  let out : Map[String, Json] = Map([
    ("id", Json::string(id)),
    ("appId", Json::string(app_id)),
    ("appName", Json::string(app_name)),
    ("body", Json::string(body)),
  ])
  match json_get_arr(entry, "entries") {
    Some(items) => {
      let clean_entries : Array[Json] = []
      for i = 0; i < items.length(); i = i + 1 {
        match json_as_obj(items[i]) {
          Some(item) => {
            let subj_raw = opt_str_or_empty(json_get_str(item, "subject"))
            let subj = if subj_raw.length() > 240 { slice_str(subj_raw, 0, 240) } else { subj_raw }
            let det_raw = opt_str_or_empty(json_get_str(item, "detail"))
            let det = if det_raw.length() > 16000 { slice_str(det_raw, 0, 16000) } else { det_raw }
            let e_obj : Map[String, Json] = Map([("subject", Json::string(subj))])
            match json_get_str(item, "status") {
              Some(s) =>
                if s == "completed" || s == "failed" || s == "blocked" ||
                  s == "denied" || s == "queued" || s == "ignored" {
                  e_obj.set("status", Json::string(s))
                }
              None => ()
            }
            e_obj.set("detail", Json::string(det))
            e_obj.set("private", Json::boolean(json_get_bool(item, "private") == Some(true)))
            clean_entries.push(Json::object(e_obj))
          }
          None => ()
        }
      }
      if clean_entries.length() > 0 {
        out.set("entries", Json::array(clean_entries))
      }
    }
    None => ()
  }
  out.set("at", Json::string(at))
  let priv_owner = trim_js(opt_str_or_empty(json_get_str(entry, "privateOwnerUserId")))
  if priv_owner.length() > 0 && priv_owner.length() <= 200 {
    out.set("privateOwnerUserId", Json::string(priv_owner))
  }
  match fixes_override {
    Some(Array(arr)) =>
      if arr.length() > 0 {
        out.set("fixes", Json::array(arr))
      }
    _ => ()
  }
  Some(Json::object(out))
}

///|
#export_name("activityMergeCommandResultJson")
pub fn activity_merge_command_result_json(
  result_json : String,
  annotation_id : String,
  payload_json : String,
  norn_resolution_json : String?,
  single_fixes_json : String?,
  list_fixes_json : String?,
) -> String {
  let held = match parse_sentinel_envelope(result_json) {
    Some(v) => json_as_obj(v)
    None => None
  }
  let value = match parse_sentinel_envelope(payload_json) {
    Some(v) =>
      match json_as_obj(v) {
        Some(m) => m
        None => Map([])
      }
    None => Map([])
  }
  let next : Map[String, Json] = Map([])
  // problem
  match json_get_obj(value, "problem") {
    Some(prob) =>
      match json_get_num(prob, "count") {
        Some(c) =>
          if is_safe_int_double(c) && c > 0.0 {
            let p_obj : Map[String, Json] = Map([("count", Json::number(c))])
            match json_get_arr(prob, "references") {
              Some(refs) => {
                let start = if refs.length() > 16 { refs.length() - 16 } else { 0 }
                let kept : Array[Json] = []
                for i = start; i < refs.length(); i = i + 1 {
                  match json_as_str(refs[i]) {
                    Some(s) => if s.length() <= 200 { kept.push(Json::string(s)) }
                    None => ()
                  }
                }
                p_obj.set("references", Json::array(kept))
              }
              None => ()
            }
            match json_get_str(prob, "retryId") {
              Some(r) => if is_hex64(r) { p_obj.set("retryId", Json::string(r)) }
              None => ()
            }
            next.set("problem", Json::object(p_obj))
          }
        None => ()
      }
    None => ()
  }
  // controls
  match json_get_arr(value, "controls") {
    Some(ctrls) => {
      let mut all_ok = true
      for i = 0; i < ctrls.length(); i = i + 1 {
        match json_as_obj(ctrls[i]) {
          Some(item) => if json_get_str(item, "status") is None { all_ok = false; break }
          None => { all_ok = false; break }
        }
      }
      if all_ok {
        next.set("controls", Json::array(ctrls))
      }
    }
    None => ()
  }
  // note
  match json_get_obj(value, "note") {
    Some(note) => {
      let at = json_get_str(note, "at")
      let text = json_get_str(note, "text")
      let cleared = json_get_bool(note, "cleared") == Some(true)
      let has_text = match text { Some(t) => t.length() > 0; None => false }
      if annotation_id.length() > 0 && at is Some(at_str) && (has_text || cleared) {
        let n_obj : Map[String, Json] = Map([
          ("id", Json::string(annotation_id)),
          ("text", Json::string(if cleared { "" } else { opt_str_or_empty(text) })),
          ("at", Json::string(at_str)),
        ])
        match json_get_str(note, "stopOutcome") {
          Some("stopped") => n_obj.set("stopOutcome", Json::string("stopped"))
          Some("not_stopped") => n_obj.set("stopOutcome", Json::string("not_stopped"))
          _ => ()
        }
        match json_get_arr(note, "outcomes") {
          Some(raw_outcomes) => {
            let parsed_outcomes : Array[Json] = []
            for i = 0; i < raw_outcomes.length(); i = i + 1 {
              match json_as_obj(raw_outcomes[i]) {
                Some(entry) =>
                  match json_get_str(entry, "status") {
                    Some(st) =>
                      if st == "interrupted" || st == "idle" || st == "unsupported" ||
                        st == "error" || st == "no_instance" {
                        let o_obj : Map[String, Json] = Map([("status", Json::string(st))])
                        let iid = trim_js(opt_str_or_empty(json_get_str(entry, "instanceId")))
                        if iid.length() > 0 && iid.length() <= 200 {
                          o_obj.set("instanceId", Json::string(iid))
                        }
                        let mt = trim_js(opt_str_or_empty(json_get_str(entry, "mentionTarget")))
                        if mt.length() > 0 && mt.length() <= 200 {
                          o_obj.set("mentionTarget", Json::string(mt))
                        }
                        parsed_outcomes.push(Json::object(o_obj))
                      }
                    None => ()
                  }
                None => ()
              }
            }
            if parsed_outcomes.length() > 0 {
              n_obj.set("outcomes", Json::array(parsed_outcomes))
            }
          }
          None => ()
        }
        match json_get_str(note, "runId") {
          Some(rid) => if rid.length() > 0 && rid.length() <= 200 { n_obj.set("runId", Json::string(rid)) }
          None => ()
        }
        match json_get_str(note, "code") {
          Some(c) => if is_lower_snake_code(c, 80) { n_obj.set("code", Json::string(c)) }
          None => ()
        }
        match norn_resolution_json {
          Some(nr_raw) =>
            match parse_sentinel_envelope(nr_raw) {
              Some(nr_val) => if !json_is_undefined(nr_val) { n_obj.set("nornResolution", nr_val) }
              None => ()
            }
          None => ()
        }
        if cleared {
          n_obj.set("cleared", Json::boolean(true))
        }
        next.set("notes", Json::array([Json::object(n_obj)]))
      }
    }
    None => ()
  }
  // interrupts
  match json_get_arr(value, "interrupts") {
    Some(raw_ints) => {
      let parsed : Array[Json] = []
      for i = 0; i < raw_ints.length(); i = i + 1 {
        match json_as_obj(raw_ints[i]) {
          Some(entry) => {
            let iid = trim_js(opt_str_or_empty(json_get_str(entry, "instanceId")))
            let aname = trim_js(opt_str_or_empty(json_get_str(entry, "agentName")))
            let at = trim_js(opt_str_or_empty(json_get_str(entry, "at")))
            if iid.length() == 0 || iid.length() > 200 ||
              aname.length() == 0 || aname.length() > 160 || at.length() == 0 {
              continue
            }
            let o : Map[String, Json] = Map([
              ("instanceId", Json::string(iid)),
              ("agentName", Json::string(aname)),
            ])
            let ord = trim_js(opt_str_or_empty(json_get_str(entry, "channelInstanceId")))
            if is_valid_ordinal_str(ord) {
              o.set("channelInstanceId", Json::string(ord))
            }
            o.set("at", Json::string(at))
            parsed.push(Json::object(o))
          }
          None => ()
        }
      }
      if parsed.length() > 0 {
        next.set("interrupts", Json::array(parsed))
      }
    }
    None => ()
  }
  // connectorReceipt / connectorReceipts
  let combined_receipts : Array[Json] = []
  let single_fixes = match single_fixes_json {
    Some(s) => parse_sentinel_envelope(s)
    None => None
  }
  match json_obj_get(value, "connectorReceipt") {
    Some(raw_rec) =>
      match parse_connector_receipt_json(raw_rec, single_fixes) {
        Some(r) => combined_receipts.push(r)
        None => ()
      }
    None => ()
  }
  let list_fixes = match list_fixes_json {
    Some(s) =>
      match parse_sentinel_envelope(s) {
        Some(Array(a)) => Some(a)
        _ => None
      }
    None => None
  }
  match json_get_arr(value, "connectorReceipts") {
    Some(raw_list) =>
      for i = 0; i < raw_list.length(); i = i + 1 {
        let fx = match list_fixes {
          Some(a) => if i < a.length() { Some(a[i]) } else { None }
          None => None
        }
        match parse_connector_receipt_json(raw_list[i], fx) {
          Some(r) => combined_receipts.push(r)
          None => ()
        }
      }
    None => ()
  }
  if combined_receipts.length() > 0 {
    next.set("connectorReceipts", Json::array(combined_receipts))
  }
  // reusedInstances
  match json_get_arr(value, "reusedInstances") {
    Some(raw_reused) => {
      let parsed : Array[Json] = []
      for i = 0; i < raw_reused.length(); i = i + 1 {
        match json_as_obj(raw_reused[i]) {
          Some(entry) => {
            let sm = trim_js(opt_str_or_empty(json_get_str(entry, "sourceMention")))
            let iid = trim_js(opt_str_or_empty(json_get_str(entry, "instanceId")))
            let aname = trim_js(opt_str_or_empty(json_get_str(entry, "agentName")))
            let at = trim_js(opt_str_or_empty(json_get_str(entry, "at")))
            let mode = opt_str_or_empty(json_get_str(entry, "mode"))
            if sm.length() == 0 || sm.length() > 400 ||
              iid.length() == 0 || iid.length() > 200 ||
              aname.length() == 0 || aname.length() > 160 ||
              at.length() == 0 || (mode != "live" && mode != "resting") {
              continue
            }
            let o : Map[String, Json] = Map([
              ("sourceMention", Json::string(sm)),
              ("instanceId", Json::string(iid)),
              ("agentName", Json::string(aname)),
            ])
            let h = trim_js(opt_str_or_empty(json_get_str(entry, "harness")))
            if h.length() > 0 && h.length() <= 80 {
              o.set("harness", Json::string(h))
            }
            let ord = match json_obj_get(entry, "channelInstanceId") {
              Some(String(s)) => trim_js(s)
              Some(Number(n, ..)) =>
                if is_safe_int_double(n) && n >= 1.0 { n.to_int().to_string() } else { "" }
              _ => ""
            }
            if is_valid_ordinal_str(ord) {
              o.set("channelInstanceId", Json::string(ord))
            }
            o.set("mode", Json::string(mode))
            o.set("at", Json::string(at))
            parsed.push(Json::object(o))
          }
          None => ()
        }
      }
      if parsed.length() > 0 {
        next.set("reusedInstances", Json::array(parsed))
      }
    }
    None => ()
  }
  Json::object(merge_command_results_maps(held, next)).stringify()
}
