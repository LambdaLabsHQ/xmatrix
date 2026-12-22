///|
/// Effect-as-Data planners for `norn-programs.ts`:
/// - Reply-to resolution & `say(...)` append command builder
/// - Single/multi-block start problem formatting & edit-sync diff planning
/// - Owed outside-event exponential retry backoff
/// - Delegate target validation (`@name` / `@agent:N`) & refusal messages
/// - Card settlement/delegation/reclaim/reopen note & resolution builders
/// - Harness report extraction & app-outcome reply classification

///|
const NORN_REQUEST_MESSAGE_KIND : String = "xmatrix.system.norn-request"

///|
#export_name("nornProgramReplyToId")
pub fn norn_program_reply_to_id(
  program_id : String,
  on_page : Bool,
  ask_prefix : String,
  harness_prefix : String,
  parsed_message_id : String,
) -> String {
  if on_page || str_starts_with(program_id, ask_prefix) || str_starts_with(program_id, harness_prefix) {
    ""
  } else {
    parsed_message_id
  }
}

///|
#export_name("nornProgramBuildSayPayloadJson")
pub fn norn_program_build_say_payload_json(input_json : String) -> String {
  let inp = match parse_json_obj(input_json) {
    Some(o) => o
    None => return "{}"
  }
  let msg_id = json_str_opt(inp, "messageId").unwrap_or("")
  let channel_id = json_str_opt(inp, "channelId").unwrap_or("")
  let body = json_str_opt(inp, "body").unwrap_or("")
  let authority = json_str_opt(inp, "authorityUserId").unwrap_or("")
  let reply_to = json_str_opt(inp, "replyTo").unwrap_or("")
  let only_instance = json_str_opt(inp, "onlyInstanceId").unwrap_or("")
  let quiet = json_bool_or(inp, "quiet", false)
  let card = json_obj_opt(inp, "card")
  let agent_card = json_obj_opt(inp, "agentCard")
  let waits_on = json_arr_opt(inp, "waitsOn")
  let answer_from = json_num_opt(inp, "answerFrom")
  let out : Map[String, Json] = Map([])
  out["commandId"] = j_str(slice_str("norn-message:" + msg_id, 0, 200))
  out["messageId"] = j_str(msg_id)
  out["channelId"] = j_str(channel_id)
  out["body"] = j_str(body)
  let principal : Map[String, Json] = Map([])
  principal["kind"] = j_str("user")
  principal["id"] = j_str(authority)
  out["principal"] = j_obj(principal)
  out["xmatrixAuthor"] = j_bool(true)
  if only_instance.length() == 0 && !quiet {
    out["launch"] = j_bool(true)
  }
  let card_holder_uid = match card {
    Some(c) => json_str_opt(c, "holderUserId").unwrap_or("")
    None => ""
  }
  if card is Some(_) && card_holder_uid.length() > 0 {
    out["messageKind"] = j_str(NORN_REQUEST_MESSAGE_KIND)
    out["waitsOnUserIds"] = j_arr([j_str(card_holder_uid)])
  } else {
    match waits_on {
      Some(w) if w.length() > 0 => out["waitsOnUserIds"] = j_arr(w)
      _ => ()
    }
  }
  let has_answer_from = match answer_from {
    Some(af) => af != 0.0
    None => false
  }
  if reply_to.length() > 0 || card is Some(_) || has_answer_from {
    let residual : Map[String, Json] = Map([])
    if reply_to.length() > 0 {
      residual["replyToMessageId"] = j_str(reply_to)
    }
    match card {
      Some(c) => {
        let app_meta : Map[String, Json] = Map([])
        app_meta["xmatrixProvenance"] = j_str("system_fact")
        app_meta["xmatrixSystemNotice"] = j_bool(true)
        app_meta["nornRequest"] = j_obj(c)
        residual["appMetadata"] = j_obj(app_meta)
      }
      None =>
        if has_answer_from {
          let app_meta : Map[String, Json] = Map([])
          app_meta["nornAnswerFrom"] = j_num(answer_from.unwrap_or(0.0))
          match agent_card {
            Some(ac) => app_meta["nornRequest"] = j_obj(ac)
            None => ()
          }
          residual["appMetadata"] = j_obj(app_meta)
        }
    }
    out["residual"] = j_obj(residual)
  }
  to_json_str(j_obj(out))
}

///|
#export_name("nornProgramFormatStartProblems")
pub fn norn_program_format_start_problems(
  total : Int,
  partition_outcome : String,
  partition_started : Int,
  problems_json : String,
) -> String {
  let arr = parse_json_arr(problems_json).unwrap_or([])
  if total == 1 && arr.length() > 0 {
    match arr[0] {
      Json::Object(only) => {
        let text = json_str_opt(only, "text").unwrap_or("")
        if json_bool_or(only, "isCheckError", false) {
          return "The program was not started:\n\n```text\n" + text + "\n```"
        }
        return "The program was not started: " + text
      }
      _ => ()
    }
  }
  let details = StringBuilder()
  for i = 0; i < arr.length(); i = i + 1 {
    if i > 0 {
      details.write_string("\n\n")
    }
    match arr[i] {
      Json::Object(p) => {
        let idx = json_num_opt(p, "index").unwrap_or(0.0).to_int() + 1
        let name = json_str_opt(p, "name").unwrap_or("")
        let text = json_str_opt(p, "text").unwrap_or("")
        if json_bool_or(p, "isCheckError", false) {
          details.write_string(
            "- Block " + idx.to_string() + " (`" + name + "`):\n\n```text\n" + text + "\n```",
          )
        } else {
          details.write_string("- Block " + idx.to_string() + " (`" + name + "`): " + text)
        }
      }
      _ => ()
    }
  }
  let header = if partition_outcome == "partial_started" {
    let verb = if arr.length() == 1 { "was" } else { "were" }
    "Started " +
    partition_started.to_string() +
    " of " +
    total.to_string() +
    " programs; " +
    arr.length().to_string() +
    " " +
    verb +
    " not started:"
  } else {
    "None of the " + total.to_string() + " programs were started:"
  }
  header + "\n\n" + details.to_string()
}

///|
#export_name("nornProgramPlanSyncDiffJson")
pub fn norn_program_plan_sync_diff_json(
  prev_blocks_json : String,
  next_blocks_json : String,
) -> String {
  let prev_arr = parse_json_arr(prev_blocks_json).unwrap_or([])
  let next_arr = parse_json_arr(next_blocks_json).unwrap_or([])
  let prev_by_idx : Map[Int, Map[String, Json]] = Map([])
  for item in prev_arr {
    match item {
      Json::Object(b) => prev_by_idx[json_num_opt(b, "index").unwrap_or(-1.0).to_int()] = b
      _ => ()
    }
  }
  let next_set : Map[Int, Bool] = Map([])
  let changed_indices : Array[Json] = []
  for item in next_arr {
    match item {
      Json::Object(b) => {
        let idx = json_num_opt(b, "index").unwrap_or(-1.0).to_int()
        next_set[idx] = true
        let unchanged = match prev_by_idx.get(idx) {
          Some(prior) =>
            json_str_opt(prior, "problem") is None &&
            json_str_opt(b, "problem") is None &&
            json_str_opt(prior, "source").unwrap_or("") == json_str_opt(b, "source").unwrap_or("")
          None => false
        }
        if !unchanged {
          changed_indices.push(j_int(idx))
        }
      }
      _ => ()
    }
  }
  let remove_indices : Array[Json] = []
  for item in prev_arr {
    match item {
      Json::Object(b) => {
        let idx = json_num_opt(b, "index").unwrap_or(-1.0).to_int()
        if !next_set.contains(idx) {
          remove_indices.push(j_int(idx))
        }
      }
      _ => ()
    }
  }
  let out : Map[String, Json] = Map([])
  out["removeIndices"] = j_arr(remove_indices)
  out["changedIndices"] = j_arr(changed_indices)
  to_json_str(j_obj(out))
}

///|
#export_name("nornProgramEventRetryDelayMs")
pub fn norn_program_event_retry_delay_ms(attempts : Int) -> Int {
  let exp = int_min(int_max(0, attempts), 6)
  int_min(60000, 1000 * pow2_int(exp))
}

///|
fn is_valid_delegate_mention(s : String) -> Bool {
  let len = s.length()
  if len < 2 || s.code_unit_at(0).to_int() != 0x40 {
    return false
  }
  let mut colon = -1
  for i = 1; i < len; i = i + 1 {
    let cu = s.code_unit_at(i).to_int()
    if cu == 0x3A {
      colon = i
      break
    }
    if is_js_ws(cu) || cu == 0x40 || cu == 0x28 || cu == 0x29 {
      return false
    }
  }
  if colon < 0 {
    let name_len = len - 1
    return name_len >= 1 && name_len <= 80
  }
  let name_len = colon - 1
  if name_len < 1 || name_len > 80 {
    return false
  }
  let suffix_len = len - colon - 1
  if suffix_len < 1 || suffix_len > 9 {
    return false
  }
  let first = s.code_unit_at(colon + 1).to_int()
  if first < 0x31 || first > 0x39 {
    return false
  }
  for i = colon + 2; i < len; i = i + 1 {
    let cu = s.code_unit_at(i).to_int()
    if cu < 0x30 || cu > 0x39 {
      return false
    }
  }
  true
}

///|
#export_name("nornProgramValidateDelegateSyntaxJson")
pub fn norn_program_validate_delegate_syntax_json(raw_to : String) -> String {
  let to = trim_js(raw_to)
  let out : Map[String, Json] = Map([])
  out["to"] = j_str(to)
  if !is_valid_delegate_mention(to) {
    out["ok"] = j_bool(false)
    out["refusal"] = j_str(
      "Name one participant: a person here, an Agent such as @claude, or an Instance here such as @claude:2",
    )
  } else {
    out["ok"] = j_bool(true)
  }
  to_json_str(j_obj(out))
}

///|
#export_name("nornProgramDelegateTargetRefusal")
pub fn norn_program_delegate_target_refusal(
  to : String,
  is_person : Bool,
  people_count : Int,
  first_person_id : String,
  delegator_is_person : Bool,
  delegator_user_id : String,
  is_instance : Bool,
  has_instance_at : Bool,
  is_agent : Bool,
) -> String {
  if is_person {
    if people_count != 1 {
      if people_count > 1 {
        "More than one person here is named " + to
      } else {
        "Nobody named " + to + " can read this conversation"
      }
    } else if delegator_is_person && first_person_id == delegator_user_id {
      "The request is yours already"
    } else {
      ""
    }
  } else if is_instance {
    if !has_instance_at {
      to + " is not an Instance of yours, or of the program's authority, that takes messages in this conversation"
    } else {
      ""
    }
  } else if !is_agent {
    "This host cannot deliver a request to " + to
  } else {
    ""
  }
}

///|
#export_name("nornProgramBuildReopenPlanJson")
pub fn norn_program_build_reopen_plan_json(
  author_mention : String,
  request_ref : String,
  actor_label : String,
  has_previous_text : Bool,
  previous_text : String,
  answer : String,
  has_reason : Bool,
  reason : String,
  base_resolution_json : String,
  selected_values_json : String,
) -> String {
  let res = parse_json_obj(base_resolution_json).unwrap_or(Map([]))
  match parse_json_arr(selected_values_json) {
    Some(arr) if arr.length() > 0 => res["selectedValues"] = j_arr(arr)
    _ => ()
  }
  res["revised"] = j_bool(true)
  if has_previous_text && previous_text.length() > 0 {
    res["previousText"] = j_str(previous_text)
  }
  let out : Map[String, Json] = Map([])
  out["resolution"] = j_obj(res)
  out["noteText"] = j_str(actor_label + " revised: " + answer)
  if author_mention.length() > 0 {
    let lines = StringBuilder()
    lines.write_string(
      author_mention +
      " [xMatrix spec revised] Request `request:" +
      request_ref +
      "` was revised in place by " +
      actor_label +
      ".",
    )
    if has_previous_text && previous_text.length() > 0 {
      lines.write_string("\nPrevious: " + previous_text)
    }
    lines.write_string("\nUpdated: " + answer)
    if has_reason && reason.length() > 0 {
      lines.write_string("\nReason: " + reason)
    }
    lines.write_string("\nReconcile downstream work to match the updated decision.")
    out["reviseBody"] = j_str(lines.to_string())
  }
  to_json_str(j_obj(out))
}

///|
#export_name("nornProgramBuildCardNoteJson")
pub fn norn_program_build_card_note_json(
  kind : String,
  actor_kind : String,
  actor_label : String,
  actor_id : String,
  text : String,
  target_ref : String,
  prefix : String,
) -> String {
  let out : Map[String, Json] = Map([])
  let res : Map[String, Json] = Map([])
  match kind {
    "given_back" => {
      out["text"] = j_str("Given back to " + slice_str(target_ref, 1, target_ref.length()) + ": " + text)
      res["status"] = j_str("given_back")
      res["actorKind"] = j_str(actor_kind)
      res["actorLabel"] = j_str(actor_label)
      res["actorId"] = j_str(actor_id)
      res["delegatedBy"] = j_str(target_ref)
      res["text"] = j_str(text)
    }
    "delegated" => {
      let suffix = if text.length() > 0 { ": " + text } else { "" }
      out["text"] = j_str(prefix + slice_str(target_ref, 1, target_ref.length()) + suffix)
      res["status"] = j_str("delegated")
      res["actorKind"] = j_str("person")
      res["actorLabel"] = j_str("Delegated")
      res["actorId"] = j_str(actor_id)
      res["delegatedTo"] = j_str(target_ref)
      if text.length() > 0 {
        res["text"] = j_str(text)
      }
    }
    _ => {
      let msg = "Taken back by the one who delegated it to you."
      out["text"] = j_str(msg)
      res["status"] = j_str("revoked")
      res["actorKind"] = j_str("person")
      res["actorLabel"] = j_str("Delegator")
      res["actorId"] = j_str(actor_id)
      res["text"] = j_str(msg)
    }
  }
  out["nornResolution"] = j_obj(res)
  to_json_str(j_obj(out))
}

///|
#export_name("nornProgramExtractHarnessAnswerJson")
pub fn norn_program_extract_harness_answer_json(ended_json : String) -> String {
  let out : Map[String, Json] = Map([])
  let ended = match parse_json_obj(ended_json) {
    Some(o) => o
    None => {
      out["ok"] = j_bool(false)
      return to_json_str(j_obj(out))
    }
  }
  if json_str_opt(ended, "status").unwrap_or("") != "completed" {
    out["ok"] = j_bool(false)
    return to_json_str(j_obj(out))
  }
  let res = match json_obj_opt(ended, "result") {
    Some(r) => r
    None => {
      out["ok"] = j_bool(false)
      return to_json_str(j_obj(out))
    }
  }
  if json_str_opt(res, "type").unwrap_or("") != "variant" ||
    json_str_opt(res, "name").unwrap_or("") != "Answered" {
    out["ok"] = j_bool(false)
    return to_json_str(j_obj(out))
  }
  match json_arr_opt(res, "args") {
    Some(args) if args.length() > 0 =>
      match args[0] {
        Json::Object(a0) if json_str_opt(a0, "type").unwrap_or("") == "string" =>
          match json_str_opt(a0, "value") {
            Some(v) => {
              out["ok"] = j_bool(true)
              out["answerText"] = j_str(v)
              return to_json_str(j_obj(out))
            }
            None => ()
          }
        _ => ()
      }
    _ => ()
  }
  out["ok"] = j_bool(false)
  to_json_str(j_obj(out))
}
