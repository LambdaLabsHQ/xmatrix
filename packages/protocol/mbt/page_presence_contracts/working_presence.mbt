///|
pub(all) struct CommonAffixResult {
  prefix : Int
  suffix : Int
}

///|
#export_name("workingPresenceActorKey")
pub fn working_presence_actor_key(kind : String, id : String) -> String {
  kind + ":" + id
}

///|
fn is_working_presence_verb(s : String) -> Bool {
  let len = s.length()
  if len == 0 || len > 32 {
    return false
  }
  if !is_ascii_lower(s.code_unit_at(0).to_int()) {
    return false
  }
  for i = 1; i < len; i = i + 1 {
    let c = s.code_unit_at(i).to_int()
    if !(is_ascii_lower(c) || is_ascii_digit(c) || c == 0x5F || c == 0x2D) {
      return false
    }
  }
  true
}

///|
fn wp_bounded_id(j : Json?) -> String? {
  match j {
    Some(String(s)) => {
      let trimmed = trim_js(s)
      if trimmed.length() == 0 ||
        trimmed != s ||
        trimmed.length() > 200 ||
        has_unicode_cc(trimmed) {
        None
      } else {
        Some(trimmed)
      }
    }
    _ => None
  }
}

///|
fn wp_bounded_single_line(j : Json?, max_chars : Int) -> String? {
  match j {
    Some(String(s)) => {
      let trimmed = trim_js(s)
      if trimmed.length() == 0 ||
        trimmed != s ||
        codepoint_count(trimmed) > max_chars ||
        has_unicode_cc(trimmed) {
        None
      } else {
        Some(trimmed)
      }
    }
    _ => None
  }
}

///|
fn wp_parse_waiting_on(j : Json) -> Json? {
  let m = match as_plain_obj(j) {
    Some(obj) => obj
    None => return None
  }
  let kind = match get_opt_str(m, "kind") {
    Some("user" | "agent" | "ci" | "external" as k) => k
    _ => return None
  }
  let out : Map[String, Json] = Map([])
  out["kind"] = Json::string(kind)
  let raw_id = m.get("id")
  if !is_undef_or_null(raw_id) {
    match wp_bounded_id(raw_id) {
      Some(id) => out["id"] = Json::string(id)
      None => return None
    }
  }
  Some(Json::object(out))
}

///|
fn wp_parse_input_obj(m : Map[String, Json]) -> Map[String, Json]? {
  let verb = match get_opt_str(m, "verb") {
    Some(v) => if is_working_presence_verb(v) { v } else { return None }
    None => return None
  }
  let out : Map[String, Json] = Map([])
  out["verb"] = Json::string(verb)

  let raw_block = m.get("blockId")
  if !is_undef_or_null(raw_block) {
    match wp_bounded_id(raw_block) {
      Some(id) => out["blockId"] = Json::string(id)
      None => return None
    }
  }
  let raw_target = m.get("targetPageId")
  if !is_undef_or_null(raw_target) {
    match wp_bounded_id(raw_target) {
      Some(id) => out["targetPageId"] = Json::string(id)
      None => return None
    }
  }
  let mut has_offset = false
  let mut offset_val = 0.0
  let raw_off = m.get("charOffset")
  if !is_undef_or_null(raw_off) {
    match raw_off {
      Some(Number(d, ..)) =>
        if is_safe_int_double(d) && d >= 0.0 && d <= 10000000.0 {
          has_offset = true
          offset_val = d
          out["charOffset"] = Json::number(d)
        } else {
          return None
        }
      _ => return None
    }
  }
  let raw_end = m.get("charEnd")
  if !is_undef_or_null(raw_end) {
    match raw_end {
      Some(Number(d, ..)) =>
        if is_safe_int_double(d) &&
          d >= 0.0 &&
          d <= 10000000.0 &&
          (!has_offset || d >= offset_val) {
          out["charEnd"] = Json::number(d)
        } else {
          return None
        }
      _ => return None
    }
  }
  let raw_obj = m.get("object")
  if !is_undef_or_null(raw_obj) {
    match wp_bounded_single_line(raw_obj, 160) {
      Some(s) => out["object"] = Json::string(s)
      None => return None
    }
  }
  let raw_wo = m.get("waitingOn")
  if !is_undef_or_null(raw_wo) {
    match raw_wo {
      Some(wj) =>
        match wp_parse_waiting_on(wj) {
          Some(wo) => out["waitingOn"] = wo
          None => return None
        }
      None => return None
    }
  }
  let raw_since = m.get("since")
  if !is_undef_or_null(raw_since) {
    match raw_since {
      Some(Number(d, ..)) =>
        if is_safe_int_double(d) && d >= 0.0 {
          out["since"] = Json::number(d)
        } else {
          return None
        }
      _ => return None
    }
  }
  Some(out)
}

///|
#export_name("parseWorkingPresenceInputJson")
pub fn parse_working_presence_input_json(raw_json : String) -> String? {
  let m = match unwrap_sentinel_root(raw_json) {
    Some(j) =>
      match as_plain_obj(j) {
        Some(obj) => obj
        None => return None
      }
    None => return None
  }
  match wp_parse_input_obj(m) {
    Some(out) => Some(Json::object(out).stringify())
    None => None
  }
}

///|
#export_name("parseWorkingPresenceRecordJson")
pub fn parse_working_presence_record_json(raw_json : String) -> String? {
  let m = match unwrap_sentinel_root(raw_json) {
    Some(j) =>
      match as_plain_obj(j) {
        Some(obj) => obj
        None => return None
      }
    None => return None
  }
  let actor_m = match m.get("actor") {
    Some(aj) =>
      match as_plain_obj(aj) {
        Some(obj) => obj
        None => return None
      }
    None => return None
  }
  let kind = match get_opt_str(actor_m, "kind") {
    Some("agent" | "user" as k) => k
    _ => return None
  }
  let valid_id = match wp_bounded_id(actor_m.get("id")) {
    Some(v) => v
    None => return None
  }
  let actor_out : Map[String, Json] = Map([])
  actor_out["kind"] = Json::string(kind)
  actor_out["id"] = Json::string(valid_id)
  let raw_name = actor_m.get("name")
  if !is_undef_or_null(raw_name) {
    match wp_bounded_single_line(raw_name, 120) {
      Some(nm) => actor_out["name"] = Json::string(nm)
      None => return None
    }
  }
  let input = match wp_parse_input_obj(m) {
    Some(v) => v
    None => return None
  }
  if !input.contains("since") {
    return None
  }
  input["actor"] = Json::object(actor_out)
  Some(Json::object(input).stringify())
}

///|
fn looks_like_ci_label(label : String) -> Bool {
  let lower = to_ascii_lower(label)
  let slen = lower.length()
  for word in ["ci", "github", "workflow", "actions", "checks", "check"] {
    let wlen = word.length()
    let mut pos = find_sub(lower, word, 0)
    while pos >= 0 {
      let left_ok = pos == 0 || !is_ascii_word(lower.code_unit_at(pos - 1).to_int())
      let right_ok = pos + wlen == slen ||
        !is_ascii_word(lower.code_unit_at(pos + wlen).to_int())
      if left_ok && right_ok {
        return true
      }
      pos = find_sub(lower, word, pos + 1)
    }
  }
  false
}

///|
#export_name("workingPresenceFromRuntimeWaitingJson")
pub fn working_presence_from_runtime_waiting_json(
  actor_json : String,
  waiting_json : String,
  options_json : String,
) -> String {
  let actor = match unwrap_sentinel_root(actor_json) {
    Some(j) => j
    None => Json::empty_object()
  }
  let wm = match unwrap_sentinel_root(waiting_json) {
    Some(j) =>
      match as_plain_obj(j) {
        Some(obj) => obj
        None => Map([])
      }
    None => Map([])
  }
  let om : Map[String, Json] = match unwrap_sentinel_root(options_json) {
    Some(j) =>
      match as_plain_obj(j) {
        Some(obj) => obj
        None => Map([])
      }
    None => Map([])
  }
  let opt_obj = match get_opt_str(om, "object") {
    Some(s) => {
      let t = trim_js(s)
      if t.length() > 0 { Some(t) } else { None }
    }
    None => None
  }
  let w_label = match get_opt_str(wm, "label") {
    Some(s) => {
      let t = trim_js(s)
      if t.length() > 0 { Some(t) } else { None }
    }
    None => None
  }
  let bg_label : String? = match get_opt_str(wm, "kind") {
    Some("background") =>
      match wm.get("count") {
        Some(Number(d, ..)) =>
          if d > 0.0 {
            let n = d.to_int()
            let suffix = if n == 1 { " background task" } else { " background tasks" }
            Some(n.to_string() + suffix)
          } else {
            None
          }
        _ => None
      }
    _ => None
  }
  let raw_label = match opt_obj {
    Some(v) => Some(v)
    None =>
      match w_label {
        Some(v) => Some(v)
        None => bg_label
      }
  }
  let waiting_on : Json = match om.get("waitingOn") {
    Some(wj) =>
      if is_undef_or_null(Some(wj)) {
        let wo : Map[String, Json] = Map([])
        let is_ci = match raw_label {
          Some(l) => looks_like_ci_label(l)
          None => false
        }
        wo["kind"] = Json::string(if is_ci { "ci" } else { "external" })
        Json::object(wo)
      } else {
        wj
      }
    None => {
      let wo : Map[String, Json] = Map([])
      let is_ci = match raw_label {
        Some(l) => looks_like_ci_label(l)
        None => false
      }
      wo["kind"] = Json::string(if is_ci { "ci" } else { "external" })
      Json::object(wo)
    }
  }
  let out : Map[String, Json] = Map([])
  out["actor"] = actor
  out["verb"] = Json::string("waiting")
  out["waitingOn"] = waiting_on
  match wm.get("sinceMillis") {
    Some(Number(d, ..)) => out["since"] = Json::number(d)
    _ => ()
  }
  match wp_bounded_id(om.get("blockId")) {
    Some(bid) => out["blockId"] = Json::string(bid)
    None => ()
  }
  match raw_label {
    Some(l) => out["object"] = Json::string(codepoint_slice(l, 160))
    None => ()
  }
  Json::object(out).stringify()
}

///|
#export_name("workingPresenceFromLiveFrameJson")
pub fn working_presence_from_live_frame_json(
  frame_json : String,
  has_fallback_since : Bool,
  fallback_since : Double,
  actor_name : String?,
  verb : String,
  active : Bool,
  slot : String,
) -> String {
  let fm = match unwrap_sentinel_root(frame_json) {
    Some(j) =>
      match as_plain_obj(j) {
        Some(obj) => obj
        None => Map([])
      }
    None => Map([])
  }
  let explicit : Map[String, Json]? = match fm.get("workingPresence") {
    Some(ej) => as_plain_obj(ej)
    None => None
  }
  let block_id : String? = match slot {
    "explicit" =>
      match explicit {
        Some(em) => get_opt_str(em, "blockId")
        None => None
      }
    "edit" => get_opt_str(fm, "editMessageId")
    "reply_writing" | "reply" => get_opt_str(fm, "replyMessageId")
    "anchor" => get_opt_str(fm, "anchorMessageId")
    "work" => get_opt_str(fm, "workMessageId")
    "reply_to" => get_opt_str(fm, "replyToMessageId")
    _ => None
  }
  let derived_obj : String? = match get_opt_str(fm, "state") {
    Some("tool") => {
      let parts : Array[String] = []
      match get_opt_str(fm, "toolName") {
        Some(s) => if s.length() > 0 { parts.push(s) }
        None => ()
      }
      match get_opt_str(fm, "toolDetail") {
        Some(s) => if s.length() > 0 { parts.push(s) }
        None => ()
      }
      if parts.length() == 0 {
        None
      } else if parts.length() == 1 {
        Some(parts[0])
      } else {
        Some(parts[0] + " · " + parts[1])
      }
    }
    _ => None
  }
  let explicit_obj = match explicit {
    Some(em) => get_opt_str(em, "object")
    None => None
  }
  let raw_obj = if active {
    match explicit_obj {
      Some(s) => Some(s)
      None => derived_obj
    }
  } else {
    None
  }
  let bounded_obj : String? = match raw_obj {
    Some(s) => {
      let t = trim_js(s)
      if t.length() > 0 { Some(codepoint_slice(t, 160)) } else { None }
    }
    None => None
  }
  let actor_out : Map[String, Json] = Map([])
  actor_out["kind"] = Json::string("agent")
  actor_out["id"] = Json::string(
    match get_opt_str(fm, "instanceId") {
      Some(v) => v
      None => ""
    },
  )
  match actor_name {
    Some(nm) => if nm.length() > 0 { actor_out["name"] = Json::string(nm) }
    None => ()
  }
  let explicit_since : Double? = match explicit {
    Some(em) =>
      match em.get("since") {
        Some(Number(d, ..)) => Some(d)
        _ => None
      }
    None => None
  }
  let out : Map[String, Json] = Map([])
  out["actor"] = Json::object(actor_out)
  out["verb"] = Json::string(verb)
  match explicit_since {
    Some(d) => out["since"] = Json::number(d)
    None =>
      if has_fallback_since &&
        fallback_since == fallback_since &&
        fallback_since != (1.0 / 0.0) &&
        fallback_since != (-1.0 / 0.0) {
        out["since"] = Json::number(fallback_since)
      }
  }
  match block_id {
    Some(b) => if b.length() > 0 { out["blockId"] = Json::string(b) }
    None => ()
  }
  match explicit {
    Some(em) => {
      match em.get("charOffset") {
        Some(Number(d, ..)) => out["charOffset"] = Json::number(d)
        _ => ()
      }
      match em.get("charEnd") {
        Some(Number(d, ..)) => out["charEnd"] = Json::number(d)
        _ => ()
      }
      if active && verb == "waiting" {
        match em.get("waitingOn") {
          Some(wj) =>
            if !is_undef_or_null(Some(wj)) {
              out["waitingOn"] = wj
            }
          None => ()
        }
      }
    }
    None => ()
  }
  match bounded_obj {
    Some(o) => out["object"] = Json::string(o)
    None => ()
  }
  Json::object(out).stringify()
}

///|
#export_name("commonAffixLengths")
pub fn common_affix_lengths(before : String, after : String) -> CommonAffixResult {
  let blen = before.length()
  let alen = after.length()
  let min_len = if blen < alen { blen } else { alen }
  let mut prefix = 0
  while prefix < min_len && before.code_unit_at(prefix) == after.code_unit_at(prefix) {
    prefix = prefix + 1
  }
  if prefix > 0 && prefix < alen {
    let code = after.code_unit_at(prefix).to_int()
    if code >= 0xDC00 && code <= 0xDFFF {
      prefix = prefix - 1
    }
  }
  let mut suffix = 0
  let max_suffix = min_len - prefix
  while suffix < max_suffix &&
        before.code_unit_at(blen - 1 - suffix) ==
        after.code_unit_at(alen - 1 - suffix) {
    suffix = suffix + 1
  }
  if suffix > 0 && alen - suffix < alen {
    let code = after.code_unit_at(alen - suffix).to_int()
    if code >= 0xDC00 && code <= 0xDFFF {
      suffix = suffix - 1
    }
  }
  { prefix, suffix }
}
