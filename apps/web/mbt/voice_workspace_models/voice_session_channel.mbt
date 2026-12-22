///| Pure handoff routing, summon parsing, transcript & speech formatting,
/// access/conflict guards, receipt evaluation, and live message observation
/// transitions for `VoiceSessionChannelBridge`.

///|
pub(all) struct MbtHandoffSurface {
  hasSurface : Bool
  kind : String
  id : String
}

///|
pub(all) struct MbtSummonLabels {
  agentLabel : String?
  machineLabel : String?
}

///|
#export_name("vscBuildHandoffSurface")
pub fn vsc_build_handoff_surface(
  mode : String,
  surface_kind : String,
  surface_id : String,
  surface_is_restricted : Bool,
  has_anchored_channel : Bool,
  anchored_channel_id : String,
) -> MbtHandoffSurface {
  if surface_kind != "channel" && surface_kind != "page" {
    return { hasSurface: false, kind: "", id: "" }
  }
  let id = vw_trim(surface_id)
  if id.length() == 0 || surface_is_restricted {
    return { hasSurface: false, kind: "", id: "" }
  }
  if mode == "channel" &&
    has_anchored_channel &&
    surface_kind == "channel" &&
    id == anchored_channel_id {
    return { hasSurface: false, kind: "", id: "" }
  }
  { hasSurface: true, kind: surface_kind, id }
}

///|
fn is_agent_handle_char(c : Int) -> Bool {
  vw_is_alnum(c) || c == 0x2E || c == 0x5F || c == 0x2D
}

///|
fn is_word_char(c : Int) -> Bool {
  vw_is_alnum(c) || c == 0x5F
}

///|
fn is_mention_boundary(c : Int) -> Bool {
  vw_is_ws(c) ||
  c == 0x28 ||
  c == 0x5B ||
  c == 0x7B ||
  c == 0x22 ||
  c == 0x27 ||
  c == 0x300C ||
  c == 0x300E ||
  c == 0xFF08
}

///|
#export_name("vscHasExplicitMention")
pub fn vsc_has_explicit_mention(task : String) -> Bool {
  let len = task.length()
  for i = 0; i < len; i = i + 1 {
    let c = task.code_unit_at(i).to_int()
    if c == 0x40 || c == 0xFF20 {
      let ok_before = i == 0 || is_mention_boundary(task.code_unit_at(i - 1).to_int())
      if ok_before && i + 1 < len && vw_is_alnum(task.code_unit_at(i + 1).to_int()) {
        return true
      }
    }
  }
  false
}

///|
#export_name("vscParseSummonLabels")
pub fn vsc_parse_summon_labels(summon : String) -> MbtSummonLabels {
  let trimmed = vw_trim(summon)
  if trimmed.length() == 0 {
    return { agentLabel: None, machineLabel: None }
  }
  let mut agent_label : String? = None
  if trimmed.code_unit_at(0).to_int() == 0x40 {
    let mut i = 1
    while i < trimmed.length() && is_agent_handle_char(trimmed.code_unit_at(i).to_int()) {
      i += 1
    }
    if i > 1 {
      let mut end = i
      if end + 1 < trimmed.length() && trimmed.code_unit_at(end).to_int() == 0x3A {
        let first_d = trimmed.code_unit_at(end + 1).to_int()
        if first_d >= 0x31 && first_d <= 0x39 {
          let mut j = end + 2
          while j < trimmed.length() && vw_is_digit(trimmed.code_unit_at(j).to_int()) {
            j += 1
          }
          end = j
        }
      }
      let cand = vw_slice(trimmed, 1, end)
      if cand != "auto" {
        agent_label = Some(cand)
      }
    }
  }

  let mut machine_label : String? = None
  let mut pos = 0
  while pos < trimmed.length() {
    let idx = vw_index_of(trimmed, "machine:", pos)
    if idx < 0 {
      break
    }
    let ok_boundary = idx == 0 || !is_word_char(trimmed.code_unit_at(idx - 1).to_int())
    if ok_boundary {
      let vstart = idx + 8
      if vstart < trimmed.length() {
        if trimmed.code_unit_at(vstart).to_int() == 0x22 {
          let close = vw_index_of(trimmed, "\"", vstart + 1)
          if close > vstart + 1 {
            let val = vw_trim(vw_slice(trimmed, vstart + 1, close))
            if val.length() > 0 {
              machine_label = Some(val)
            }
            break
          }
        }
        let mut vend = vstart
        while vend < trimmed.length() && !vw_is_ws(trimmed.code_unit_at(vend).to_int()) {
          vend += 1
        }
        if vend > vstart {
          let val = vw_trim(vw_slice(trimmed, vstart, vend))
          if val.length() > 0 {
            machine_label = Some(val)
          }
          break
        }
      }
    }
    pos = idx + 1
  }

  { agentLabel: agent_label, machineLabel: machine_label }
}

///|
#export_name("vscSelectBackingAgentIndexJson")
pub fn vsc_select_backing_agent_index_json(
  registrations_json : String,
  user_id : String,
  voice_machine_id : String,
) -> Int {
  if user_id.length() == 0 {
    return -1
  }
  let arr = match vw_parse_sentinel(registrations_json) {
    Some(Array(items)) => items
    _ => return -1
  }
  let mut best_tier = 99
  let mut best_idx = -1
  for i = 0; i < arr.length(); i = i + 1 {
    let m = match vw_as_obj(arr[i]) {
      Some(o) => o
      None => continue
    }
    if vw_get_str(m, "state") != Some("enabled") ||
      !vw_get_bool(m, "routingReady").unwrap_or(false) {
      continue
    }
    match vw_get_obj(m, "live") {
      Some(live) =>
        match vw_get_obj(live, "machine") {
          Some(mach) =>
            if vw_get_bool(mach, "online") == Some(false) {
              continue
            }
          None => ()
        }
      None => ()
    }
    let key = match vw_get_obj(m, "key") {
      Some(k) => k
      None => continue
    }
    if vw_get_str(key, "ownerUserId").unwrap_or("") != user_id {
      continue
    }
    let is_codex = vw_lower_ascii(vw_get_str(key, "harness").unwrap_or("")) == "codex"
    let on_machine = voice_machine_id.length() > 0 &&
      vw_get_str(key, "machineId").unwrap_or("") == voice_machine_id
    let tier = if on_machine && is_codex {
      0
    } else if on_machine {
      1
    } else if is_codex {
      2
    } else {
      3
    }
    if tier < best_tier {
      best_tier = tier
      best_idx = i
      if tier == 0 {
        break
      }
    }
  }
  best_idx
}

///|
fn extract_trailing_ordinal(instance_id : String) -> String? {
  let trimmed = vw_trim(instance_id)
  let colon = vw_last_index_of_cu(trimmed, 0x3A, trimmed.length() - 1)
  if colon < 0 || colon + 1 >= trimmed.length() {
    return None
  }
  let first = trimmed.code_unit_at(colon + 1).to_int()
  if first < 0x31 || first > 0x39 {
    return None
  }
  for i = colon + 2; i < trimmed.length(); i = i + 1 {
    if !vw_is_digit(trimmed.code_unit_at(i).to_int()) {
      return None
    }
  }
  Some(vw_slice(trimmed, colon + 1, trimmed.length()))
}

///|
fn has_any_ws(s : String) -> Bool {
  for i = 0; i < s.length(); i = i + 1 {
    if vw_is_ws(s.code_unit_at(i).to_int()) {
      return true
    }
  }
  false
}

///|
#export_name("vscSelectChannelActiveAgentSummonJson")
pub fn vsc_select_channel_active_agent_summon_json(messages_json : String) -> String? {
  let arr = match vw_parse_sentinel(messages_json) {
    Some(Array(items)) => items
    _ => return None
  }
  for i = arr.length() - 1; i >= 0; i = i - 1 {
    let m = match vw_as_obj(arr[i]) {
      Some(o) => o
      None => continue
    }
    if vw_get_bool(m, "isActivity").unwrap_or(false) || vw_get_str(m, "kind") != Some("agent") {
      continue
    }
    let agent_name = vw_get_str(m, "agentName").unwrap_or("")
    let author = vw_get_str(m, "author").unwrap_or("")
    let raw_name = vw_trim(if agent_name.length() > 0 { agent_name } else { author })
    if raw_name.length() == 0 || has_any_ws(raw_name) {
      continue
    }
    let inst = vw_get_str(m, "instanceId").unwrap_or("")
    return match extract_trailing_ordinal(inst) {
      Some(ord) => Some("@" + raw_name + ":" + ord)
      None => Some("@" + raw_name)
    }
  }
  None
}

///|
#export_name("vscFormatTranscriptBlockJson")
pub fn vsc_format_transcript_block_json(turns_json : String, max_chars : Int) -> String {
  let header = "**Voice transcript**"
  let arr = match vw_parse_sentinel(turns_json) {
    Some(Array(items)) => items
    _ => return header
  }
  let lines : Array[String] = []
  for item in arr {
    match vw_as_obj(item) {
      Some(m) => {
        let cleaned = vw_collapse_ws(vw_get_str(m, "text").unwrap_or(""))
        if cleaned.length() > 0 {
          let role = vw_get_str(m, "role").unwrap_or("")
          let who = if role == "user" { "You" } else { "Voice" }
          lines.push("- **" + who + "**: " + cleaned)
        }
      }
      None => ()
    }
  }
  if lines.length() == 0 {
    return header
  }
  let full = header + "\n\n" + vw_join(lines, "\n")
  if full.length() <= max_chars {
    return full
  }
  let kept_rev : Array[String] = []
  let mut total = header.length() + 34
  for i = lines.length() - 1; i >= 0; i = i - 1 {
    let line = lines[i]
    if total + line.length() + 1 > max_chars && kept_rev.length() > 0 {
      break
    }
    kept_rev.push(line)
    total += line.length() + 1
  }
  kept_rev.rev_in_place()
  header + "\n\n- _… earlier turns omitted_\n" + vw_join(kept_rev, "\n")
}

///|
#export_name("vscFormatChannelTaskBody")
pub fn vsc_format_channel_task_body(summon : String, task : String) -> String {
  let intent = vw_trim(task)
  let clean_summon = vw_trim(summon)
  if clean_summon.length() > 0 {
    clean_summon + "\n\n" + intent
  } else {
    intent
  }
}

///|
#export_name("vscStripCodeFences")
pub fn vsc_strip_code_fences(raw_body : String) -> String {
  let buf = StringBuilder()
  let len = raw_body.length()
  let mut pos = 0
  while pos < len {
    let open = vw_index_of(raw_body, "```", pos)
    if open < 0 {
      buf.write_string(vw_slice(raw_body, pos, len))
      break
    }
    let close = vw_index_of(raw_body, "```", open + 3)
    if close < 0 {
      buf.write_string(vw_slice(raw_body, pos, len))
      break
    }
    buf.write_string(vw_slice(raw_body, pos, open))
    buf.write_string(" [code omitted] ")
    pos = close + 3
  }
  buf.to_string()
}

///|
fn is_md_decor_char(c : Int) -> Bool {
  c == 0x2A || c == 0x5F || c == 0x60 || c == 0x7E || c == 0x3E
}

///|
#export_name("vscCleanSpeechText")
pub fn vsc_clean_speech_text(unwrapped_text : String, max_chars : Int) -> String {
  // 1. Strip leading markdown headings `^#{1,6}\s+` per line
  let step1 = StringBuilder()
  let len = unwrapped_text.length()
  let mut i = 0
  let mut at_line_start = true
  while i < len {
    if at_line_start && unwrapped_text.code_unit_at(i).to_int() == 0x23 {
      let mut h = i
      while h < len && h - i < 6 && unwrapped_text.code_unit_at(h).to_int() == 0x23 {
        h += 1
      }
      if h < len && vw_is_ws(unwrapped_text.code_unit_at(h).to_int()) {
        let mut ws_end = h
        while ws_end < len && vw_is_ws(unwrapped_text.code_unit_at(ws_end).to_int()) {
          ws_end += 1
        }
        i = ws_end
        at_line_start = i > 0 && unwrapped_text.code_unit_at(i - 1).to_int() == 0x0A
        continue
      }
    }
    let c = unwrapped_text.code_unit_at(i).to_int()
    if !is_md_decor_char(c) {
      step1.write_string(vw_slice(unwrapped_text, i, i + 1))
    }
    at_line_start = c == 0x0A
    i += 1
  }
  // 2. Replace \r?\n+ with " ", collapse \s{2,} to " ", trim
  let s1 = step1.to_string()
  let step2 = StringBuilder()
  let s1len = s1.length()
  let mut j = 0
  while j < s1len {
    let c = s1.code_unit_at(j).to_int()
    if c == 0x0A || (c == 0x0D && j + 1 < s1len && s1.code_unit_at(j + 1).to_int() == 0x0A) {
      if c == 0x0D {
        j += 1
      }
      while j < s1len && s1.code_unit_at(j).to_int() == 0x0A {
        j += 1
      }
      step2.write_char(' ')
    } else {
      step2.write_string(vw_slice(s1, j, j + 1))
      j += 1
    }
  }
  let s2 = step2.to_string()
  let step3 = StringBuilder()
  let s2len = s2.length()
  let mut k = 0
  while k < s2len {
    let c = s2.code_unit_at(k).to_int()
    if vw_is_ws(c) {
      let mut m = k + 1
      while m < s2len && vw_is_ws(s2.code_unit_at(m).to_int()) {
        m += 1
      }
      if m - k >= 2 {
        step3.write_char(' ')
      } else {
        step3.write_string(vw_slice(s2, k, k + 1))
      }
      k = m
    } else {
      step3.write_string(vw_slice(s2, k, k + 1))
      k += 1
    }
  }
  let stripped = vw_trim(step3.to_string())
  if stripped.length() == 0 {
    return ""
  }
  if stripped.length() <= max_chars {
    stripped
  } else {
    vw_trim_end(vw_slice(stripped, 0, max_chars - 1)) + "…"
  }
}

///|
#export_name("vscIsTargetChannelWriteAllowed")
pub fn vsc_is_target_channel_write_allowed(
  mode : String,
  channel_is_restricted : Bool,
  open_write_allowed : Bool,
) -> Bool {
  (mode == "channel" && channel_is_restricted) || open_write_allowed
}

///|
#export_name("vscIsBlockedByRestricted")
pub fn vsc_is_blocked_by_restricted(
  mode : String,
  channel_is_restricted : Bool,
  open_write_allowed : Bool,
  surface_is_restricted : Bool,
) -> Bool {
  if mode == "channel" {
    !vsc_is_target_channel_write_allowed(mode, channel_is_restricted, open_write_allowed)
  } else {
    !open_write_allowed || surface_is_restricted
  }
}

///|
#export_name("vscIsConflictError")
pub fn vsc_is_conflict_error(status : Int, code : String) -> Bool {
  status == 409 || code == "message_version_conflict" || code == "message_edit_conflict"
}

///|
#export_name("vscShouldBufferOpeningGreeting")
pub fn vsc_should_buffer_opening_greeting(
  role : String,
  has_user_spoken : Bool,
  has_transcript_msg_id : Bool,
  mode : String,
  has_channel : Bool,
  has_ensure_promise : Bool,
) -> Bool {
  role == "assistant" &&
  !has_user_spoken &&
  !has_transcript_msg_id &&
  (mode == "channel" || (!has_channel && !has_ensure_promise))
}

///|
#export_name("vscSupersedeHandoffIndices")
pub fn vsc_supersede_handoff_indices(
  handoff_ids : FixedArray[String],
  statuses : FixedArray[String],
  except_handoff_id : String,
) -> FixedArray[Int] {
  let out : Array[Int] = []
  for i = 0; i < handoff_ids.length(); i = i + 1 {
    let st = statuses[i]
    if handoff_ids[i] != except_handoff_id &&
      (st == "dispatched" || st == "running" || st == "needs_input") {
      out.push(i)
    }
  }
  FixedArray::makei(out.length(), fn(i) { out[i] })
}

///|
#export_name("vscEvaluateReceiptJson")
pub fn vsc_evaluate_receipt_json(
  receipt_json : String,
  task_id : String,
  call_id : String,
  has_voice_action : Bool,
  voice_action_kind : String,
  voice_action_call_id : String,
  voice_action_handoff_id : String,
) -> String {
  let m = match vw_parse_sentinel(receipt_json) {
    Some(v) =>
      match vw_as_obj(v) {
        Some(o) => o
        None => return "{\"kind\":\"noop\"}"
      }
    None => return "{\"kind\":\"noop\"}"
  }
  let agent_raw = vw_trim(vw_get_str(m, "agentName").unwrap_or(""))
  let harness_raw = vw_trim(vw_get_str(m, "targetHarness").unwrap_or(""))
  let receipt_agent = if agent_raw.length() > 0 { agent_raw } else { harness_raw }
  let receipt_machine = vw_trim(vw_get_str(m, "hostName").unwrap_or(""))
  let receipt_phase = vw_trim(vw_get_str(m, "phase").unwrap_or(""))
  let exec_state = vw_get_str(m, "executionState").unwrap_or("")
  let launch_state = vw_get_str(m, "launchState").unwrap_or("")
  let err_raw = vw_get_str(m, "errorMessage").unwrap_or("")
  let final_id = vw_get_str(m, "finalReplyMessageId").unwrap_or("")

  let out : Map[String, Json] = Map([])
  if receipt_agent.length() > 0 {
    out["agentLabel"] = Json::string(receipt_agent)
  }
  if receipt_machine.length() > 0 {
    out["machineLabel"] = Json::string(receipt_machine)
  }
  if receipt_phase.length() > 0 {
    out["phaseLabel"] = Json::string(receipt_phase)
  }

  if final_id.length() == 0 {
    if exec_state == "failed" || launch_state == "failed" || err_raw.length() > 0 {
      out["kind"] = Json::string("failed")
      let trimmed_err = vw_trim(err_raw)
      out["errorMessage"] = Json::string(
        if trimmed_err.length() > 0 { trimmed_err } else { "Voice Agent execution failed" },
      )
      return Json::object(out).stringify()
    }
    let next_status = if exec_state == "running" ||
      launch_state == "connected" ||
      launch_state == "spawned" {
      "running"
    } else {
      ""
    }
    if next_status.length() > 0 ||
      receipt_agent.length() > 0 ||
      receipt_machine.length() > 0 ||
      receipt_phase.length() > 0 {
      out["kind"] = Json::string("progress")
      if next_status.length() > 0 {
        out["status"] = Json::string(next_status)
      }
      return Json::object(out).stringify()
    }
    return "{\"kind\":\"noop\"}"
  }

  let still_active = exec_state == "accepted" || exec_state == "running"
  if still_active && has_voice_action && voice_action_handoff_id != task_id {
    return "{\"kind\":\"ignore_stale_action\"}"
  }
  let should_end_call = has_voice_action &&
    voice_action_kind == "end_call" &&
    voice_action_call_id == call_id &&
    voice_action_handoff_id == task_id
  out["kind"] = Json::string("complete")
  out["finalReplyMessageId"] = Json::string(final_id)
  out["shouldEndCall"] = Json::boolean(should_end_call)
  Json::object(out).stringify()
}

///|
#export_name("vscClassifyObservedMessageJson")
pub fn vsc_classify_observed_message_json(input_json : String) -> String {
  let root = match vw_parse_sentinel(input_json) {
    Some(v) =>
      match vw_as_obj(v) {
        Some(o) => o
        None => return "{\"kind\":\"ignore\"}"
      }
    None => return "{\"kind\":\"ignore\"}"
  }
  let is_activity = vw_get_bool(root, "isActivity").unwrap_or(false)
  let is_own_id = vw_get_bool(root, "isOwnMessageId").unwrap_or(false)
  if is_own_id || is_activity {
    return "{\"kind\":\"ignore\"}"
  }
  let has_transcript_id = vw_get_bool(root, "hasTranscriptId").unwrap_or(false)
  let has_transcript_seq = vw_get_bool(root, "hasTranscriptSeq").unwrap_or(false)
  let transcript_seq = vw_get_num(root, "transcriptSeq").unwrap_or(0.0)
  let has_msg_seq = vw_get_bool(root, "hasMessageSeq").unwrap_or(false)
  let msg_seq = vw_get_num(root, "messageSeq").unwrap_or(0.0)
  if has_transcript_id && has_transcript_seq && has_msg_seq && msg_seq <= transcript_seq {
    return "{\"kind\":\"ignore\"}"
  }
  let body = vw_trim(vw_get_str(root, "body").unwrap_or(""))
  if body.length() == 0 {
    return "{\"kind\":\"ignore\"}"
  }

  let msg_id = vw_get_str(root, "messageId").unwrap_or("")
  let transcript_id = vw_get_str(root, "transcriptId").unwrap_or("")
  let change = vw_get_str(root, "change").unwrap_or("created")
  let mode = vw_get_str(root, "mode").unwrap_or("global")
  let is_own_message = vw_get_bool(root, "isOwnMessage").unwrap_or(false)
  let already_synced_same = vw_get_bool(root, "alreadySyncedSameBody").unwrap_or(false)
  let already_announced_same = vw_get_bool(root, "alreadyAnnouncedSameBody").unwrap_or(false)
  let has_pending_task = vw_get_bool(root, "hasPendingTask").unwrap_or(false)
  let is_norn_card = vw_get_bool(root, "isNornCard").unwrap_or(false) ||
    vw_starts_with(msg_id, "norn:")
  let msg_kind = vw_get_str(root, "messageKind").unwrap_or("")

  let mark_external_write = change == "created" && has_transcript_id && msg_id != transcript_id
  let sync_channel_doc = mode == "channel" && !is_own_message && !already_synced_same

  let out : Map[String, Json] = Map([])
  out["body"] = Json::string(body)
  out["markExternalWrite"] = Json::boolean(mark_external_write)
  out["syncChannelDoc"] = Json::boolean(sync_channel_doc)

  if is_own_message {
    out["kind"] = Json::string("own")
    return Json::object(out).stringify()
  }
  if is_norn_card {
    out["kind"] = Json::string(if already_announced_same { "noop" } else { "norn_question" })
    return Json::object(out).stringify()
  }
  if msg_kind != "agent" {
    out["kind"] = Json::string("noop")
    return Json::object(out).stringify()
  }
  out["recordObservedAgent"] = Json::boolean(true)
  if already_announced_same || !has_pending_task {
    out["kind"] = Json::string("agent_recorded_only")
  } else {
    out["kind"] = Json::string("agent_progress")
  }
  Json::object(out).stringify()
}
