///| Transient instance live work-progress frame validation, state reduction,
/// stretch finalization, phase-clock resolution, and cursor label formatting.

///|
pub(all) struct MbtPhaseSinceResult {
  hasValue : Bool
  value : Double
}

///|
let live_work_steps_max : Int = 50

///|
let live_tool_detail_max_chars : Int = 160

///|
fn is_live_output_state(s : String) -> Bool {
  s == "thinking" || s == "writing" || s == "tool" || s == "idle"
}

///|
fn check_opt_str_field(m : Map[String, Json], key : String) -> Bool {
  match m.get(key) {
    None => true
    Some(String(_)) => true
    Some(v) => vw_is_undef_sentinel(v)
  }
}

///|
fn check_opt_nonneg_int_field(m : Map[String, Json], key : String) -> Bool {
  match m.get(key) {
    None => true
    Some(Number(n, ..)) => vw_is_safe_nonneg_int(n)
    Some(v) => vw_is_undef_sentinel(v)
  }
}

///|
#export_name("ilIsValidFrameJson")
pub fn il_is_valid_frame_json(raw_json : String, append_max_chars : Int) -> Bool {
  let root = match vw_parse_sentinel(raw_json) {
    Some(v) => v
    None => return false
  }
  let m = match vw_as_obj(root) {
    Some(o) => o
    None => return false
  }
  if vw_get_str(m, "type") != Some("instance_live") {
    return false
  }
  match vw_get_str(m, "instanceId") {
    Some(s) if s.length() > 0 => ()
    _ => return false
  }
  match vw_get_str(m, "channelId") {
    Some(s) if s.length() > 0 => ()
    _ => return false
  }
  match vw_get_str(m, "segmentId") {
    Some(s) if s.length() > 0 => ()
    _ => return false
  }
  match m.get("seq") {
    Some(Number(n, ..)) if vw_is_safe_int(n) => ()
    _ => return false
  }
  match vw_get_str(m, "state") {
    Some(st) if is_live_output_state(st) => ()
    _ => return false
  }
  if !check_opt_str_field(m, "append") {
    return false
  }
  match vw_get_str(m, "append") {
    Some(a) if a.length() > append_max_chars => return false
    _ => ()
  }
  if !check_opt_str_field(m, "toolName") ||
    !check_opt_str_field(m, "toolDetail") ||
    !check_opt_str_field(m, "toolDiff") ||
    !check_opt_str_field(m, "workMessageId") ||
    !check_opt_str_field(m, "anchorMessageId") ||
    !check_opt_nonneg_int_field(m, "phaseSince") {
    return false
  }
  true
}

///|
fn non_empty_opt_str(m : Map[String, Json], key : String) -> String? {
  match vw_get_str(m, key) {
    Some(s) if s.length() > 0 => Some(s)
    _ => None
  }
}

///|
#export_name("ilApplyFrameJson")
pub fn il_apply_frame_json(
  held_json : String,
  frame_json : String,
  now : Double,
  tool_diff_max_chars : Int,
) -> String {
  let held_opt = match vw_parse_sentinel(held_json) {
    Some(v) => vw_as_obj(v)
    None => None
  }
  let frame = match vw_parse_sentinel(frame_json) {
    Some(v) =>
      match vw_as_obj(v) {
        Some(o) => o
        None => return "{\"action\":\"noop\"}"
      }
    None => return "{\"action\":\"noop\"}"
  }
  let frame_state = vw_get_str(frame, "state").unwrap_or("")
  if frame_state == "idle" {
    return match held_opt {
      Some(_) => "{\"action\":\"delete\"}"
      None => "{\"action\":\"noop\"}"
    }
  }

  let frame_seg = vw_get_str(frame, "segmentId").unwrap_or("")
  let frame_tool_name = vw_get_str(frame, "toolName")
  let same_segment = match held_opt {
    Some(h) => vw_get_str(h, "segmentId") == Some(frame_seg)
    None => false
  }
  let named = non_empty_opt_str(frame, "workMessageId")
  let held_work_msg = match held_opt {
    Some(h) => non_empty_opt_str(h, "workMessageId")
    None => None
  }
  let held_work_ended = match held_opt {
    Some(h) => non_empty_opt_str(h, "workEnded")
    None => None
  }
  let new_stretch = match named {
    Some(nm) => held_work_msg != Some(nm) && held_work_ended != Some(nm)
    None => false
  }
  let work_since = match held_opt {
    Some(h) if !new_stretch => vw_get_num(h, "workSince").unwrap_or(now)
    _ => now
  }
  let tool_detail : String? = match vw_get_str(frame, "toolDetail") {
    Some(raw) => {
      let trimmed = vw_trim(raw)
      if trimmed.length() > 0 {
        Some(vw_slice(trimmed, 0, live_tool_detail_max_chars))
      } else {
        None
      }
    }
    None => None
  }
  let tool_diff : String? = if frame_state == "tool" {
    match vw_get_str(frame, "toolDiff") {
      Some(raw) if vw_trim(raw).length() > 0 => Some(vw_slice(raw, 0, tool_diff_max_chars))
      _ => None
    }
  } else {
    None
  }
  let work_msg_id : String? = if new_stretch { named } else { held_work_msg }
  let anchor_msg_id : String? = match non_empty_opt_str(frame, "anchorMessageId") {
    Some(a) => Some(a)
    None =>
      if new_stretch {
        None
      } else {
        match held_opt {
          Some(h) => non_empty_opt_str(h, "anchorMessageId")
          None => None
        }
      }
  }
  let work_ended : String? = if new_stretch { None } else { held_work_ended }

  let before : Array[Json] = match held_opt {
    Some(h) if !new_stretch =>
      match vw_get_arr(h, "steps") {
        Some(arr) => arr.copy()
        None => []
      }
    _ => []
  }
  let last_obj : Map[String, Json]? = if before.length() > 0 {
    vw_as_obj(before[before.length() - 1])
  } else {
    None
  }
  let last_detail : String? = match last_obj {
    Some(lo) => non_empty_opt_str(lo, "detail")
    None => None
  }
  let last_diff : String? = match last_obj {
    Some(lo) => non_empty_opt_str(lo, "diff")
    None => None
  }

  let held_state = match held_opt {
    Some(h) => vw_get_str(h, "state").unwrap_or("")
    None => ""
  }
  let held_tool_name = match held_opt {
    Some(h) => vw_get_str(h, "toolName")
    None => None
  }
  let target_changes = frame_state == "tool" &&
    held_state == "tool" &&
    same_segment &&
    held_tool_name == frame_tool_name &&
    (match (last_detail, tool_detail) {
      (Some(ld), Some(td)) => ld != td
      _ => false
    })
  let same_phase = match held_opt {
    Some(_) =>
      !new_stretch &&
      held_state == frame_state &&
      (frame_state != "tool" || (held_tool_name == frame_tool_name && !target_changes))
    None => false
  }
  let incoming_phase_since : Double? = match frame.get("phaseSince") {
    Some(Number(n, ..)) if vw_is_safe_nonneg_int(n) => Some(n)
    _ => None
  }
  let held_auth = match held_opt {
    Some(h) => vw_get_bool(h, "authoritativePhaseSince").unwrap_or(false)
    None => false
  }
  let authoritative_phase_since = incoming_phase_since != None || (same_phase && held_auth)
  let phase_since = match incoming_phase_since {
    Some(ps) => ps
    None =>
      if same_phase {
        match held_opt {
          Some(h) => vw_get_num(h, "phaseSince").unwrap_or(now)
          None => now
        }
      } else {
        now
      }
  }
  let tool_begins = frame_state == "tool" &&
    (held_state != "tool" || !same_segment || held_tool_name != frame_tool_name || target_changes)
  let base_actions = match held_opt {
    Some(h) if !new_stretch => vw_get_num(h, "actions").unwrap_or(0.0).to_int()
    _ => 0
  }
  let actions = base_actions + (if tool_begins { 1 } else { 0 })

  let mut steps_unchanged = false
  let steps : Array[Json] = if tool_begins {
    let step : Map[String, Json] = Map([])
    let tname = match frame_tool_name {
      Some(s) if s.length() > 0 => s
      _ => "tool"
    }
    step["tool"] = Json::string(tname)
    match tool_detail {
      Some(td) => step["detail"] = Json::string(td)
      None => ()
    }
    match tool_diff {
      Some(df) => step["diff"] = Json::string(df)
      None => ()
    }
    step["at"] = Json::number(now)
    before.push(Json::object(step))
    if before.length() > live_work_steps_max {
      let trimmed : Array[Json] = []
      let start = before.length() - live_work_steps_max
      for i = start; i < before.length(); i = i + 1 {
        trimmed.push(before[i])
      }
      trimmed
    } else {
      before
    }
  } else {
    let should_enrich = frame_state == "tool" &&
      last_obj != None &&
      (
        (match tool_detail {
          Some(td) => last_detail != Some(td)
          None => false
        }) ||
        (match tool_diff {
          Some(df) => last_diff != Some(df)
          None => false
        })
      )
    if should_enrich {
      match last_obj {
        Some(lo) => {
          let merged : Map[String, Json] = Map([])
          for k, v in lo {
            merged[k] = v
          }
          match tool_detail {
            Some(td) => merged["detail"] = Json::string(td)
            None => ()
          }
          match tool_diff {
            Some(df) => merged["diff"] = Json::string(df)
            None => ()
          }
          before[before.length() - 1] = Json::object(merged)
        }
        None => ()
      }
    } else if held_opt != None && !new_stretch {
      steps_unchanged = true
    }
    before
  }

  let entry : Map[String, Json] = Map([])
  entry["instanceId"] = Json::string(vw_get_str(frame, "instanceId").unwrap_or(""))
  entry["channelId"] = Json::string(vw_get_str(frame, "channelId").unwrap_or(""))
  entry["seq"] = Json::number(vw_get_num(frame, "seq").unwrap_or(0.0))
  entry["segmentId"] = Json::string(frame_seg)
  entry["state"] = Json::string(frame_state)
  entry["phaseSince"] = Json::number(phase_since)
  entry["authoritativePhaseSince"] = Json::boolean(authoritative_phase_since)
  entry["workSince"] = Json::number(work_since)
  entry["actions"] = Json::number(actions.to_double())
  entry["steps"] = Json::array(steps)
  match work_msg_id {
    Some(id) => entry["workMessageId"] = Json::string(id)
    None => ()
  }
  match anchor_msg_id {
    Some(id) => entry["anchorMessageId"] = Json::string(id)
    None => ()
  }
  match work_ended {
    Some(id) => entry["workEnded"] = Json::string(id)
    None => ()
  }
  if frame_state == "tool" {
    match frame_tool_name {
      Some(tn) if tn.length() > 0 => entry["toolName"] = Json::string(tn)
      _ => ()
    }
    match tool_detail {
      Some(td) => entry["toolDetail"] = Json::string(td)
      None => ()
    }
  }
  match tool_diff {
    Some(df) => entry["toolDiff"] = Json::string(df)
    None => ()
  }
  let res : Map[String, Json] = Map([])
  res["action"] = Json::string("set")
  res["stepsUnchanged"] = Json::boolean(steps_unchanged)
  res["entry"] = Json::object(entry)
  Json::object(res).stringify()
}

///|
#export_name("ilClearLiveWorkJson")
pub fn il_clear_live_work_json(
  worker_json : String,
  message_id : String,
  now : Double,
) -> String {
  let worker = match vw_parse_sentinel(worker_json) {
    Some(v) =>
      match vw_as_obj(v) {
        Some(o) => o
        None => return "null"
      }
    None => return "null"
  }
  let next : Map[String, Json] = Map([])
  for k, v in worker {
    if k != "workMessageId" && k != "toolDetail" && k != "toolDiff" {
      next[k] = v
    }
  }
  next["workSince"] = Json::number(now)
  next["actions"] = Json::number(0.0)
  next["steps"] = Json::array([])
  next["workEnded"] = Json::string(message_id)
  Json::object(next).stringify()
}

///|
#export_name("ilLiveLabel")
pub fn il_live_label(has_entry : Bool, state : String, tool_name : String) -> String? {
  if !has_entry {
    return None
  }
  match state {
    "thinking" => Some("Thinking")
    "writing" => Some("Writing")
    "tool" => Some(if tool_name.length() > 0 { tool_name } else { "Using a tool" })
    _ => None
  }
}

///|
fn live_state_matches_verb(state : String, verb : String) -> Bool {
  if state == "writing" {
    verb == "writing" || verb == "editing"
  } else {
    state == verb
  }
}

///|
#export_name("ilResolvePhaseSince")
pub fn il_resolve_phase_since(
  has_progress : Bool,
  progress_state : String,
  progress_phase_since : Double,
  progress_authoritative : Bool,
  has_working : Bool,
  working_is_active : Bool,
  working_verb : String,
  working_since : Double,
) -> MbtPhaseSinceResult {
  if has_progress && progress_authoritative {
    return { hasValue: true, value: progress_phase_since }
  }
  if has_working && working_is_active {
    if !has_progress || live_state_matches_verb(progress_state, working_verb) {
      return { hasValue: true, value: working_since }
    }
  }
  if has_progress {
    { hasValue: true, value: progress_phase_since }
  } else {
    { hasValue: false, value: 0.0 }
  }
}

///|
#export_name("ilFormatProgress")
pub fn il_format_progress(
  has_progress : Bool,
  label : String,
  detail : String,
) -> String? {
  if !has_progress {
    return None
  }
  let trimmed_detail = vw_trim(detail)
  if trimmed_detail.length() > 0 && vw_lower_ascii(vw_trim(label)) == "status" {
    return Some(trimmed_detail)
  }
  if trimmed_detail.length() > 0 {
    Some(label + " · " + trimmed_detail)
  } else {
    Some(label)
  }
}
