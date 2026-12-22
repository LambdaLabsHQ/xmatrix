///|
let max_sdp_chars : Int = 65536

///|
let max_instructions_chars : Int = 12288

///|
let max_initial_items : Int = 32

///|
let max_initial_item_text_chars : Int = 4096

///|
let max_context_text_chars : Int = 8192

///|
let max_tool_result_chars : Int = 16384

///|
let max_dynamic_tools : Int = 24

///|
let max_tool_description_chars : Int = 1024

///|
let max_tool_schema_chars : Int = 4096

///|
let max_id_chars : Int = 128

///|
let max_error_chars : Int = 1024

///|
let max_poll_wait_ms : Double = 12000.0

///|
let max_events_per_poll : Int = 32

///|
let max_voice_catalog_entries : Int = 64

///|
let max_safe_int_double : Double = 9007199254740991.0

///|
fn is_codex_voice_action_str(s : String) -> Bool {
  s == "start" ||
  s == "append_context" ||
  s == "append_speech" ||
  s == "tool_result" ||
  s == "poll_events" ||
  s == "list_voices" ||
  s == "stop"
}

///|
fn is_codex_voice_role_str(s : String) -> Bool {
  s == "user" || s == "developer" || s == "assistant"
}

///|
fn is_codex_voice_result_status_str(s : String) -> Bool {
  s == "ready" ||
  s == "sent" ||
  s == "events" ||
  s == "voices" ||
  s == "stopped" ||
  s == "failed"
}

///|
fn is_codex_voice_event_kind_str(s : String) -> Bool {
  s == "user_done" ||
  s == "assistant_done" ||
  s == "delegation" ||
  s == "tool_call" ||
  s == "reasoning" ||
  s == "error" ||
  s == "closed"
}

///|
#export_name("isCodexVoiceName")
pub fn is_codex_voice_name(value : String) -> Bool {
  is_lower_slug(value, 32, true)
}

///|
fn is_codex_tool_name(value : String) -> Bool {
  is_lower_slug(value, 64, true)
}

///|
#export_name("isCodexVoiceRequestId")
pub fn is_codex_voice_request_id(value : String) -> Bool {
  str_starts_with(value, "voice:") && is_hex_dash_36(value, 6)
}

///|
#export_name("isCodexVoiceSessionId")
pub fn is_codex_voice_session_id(value : String) -> Bool {
  is_hex_dash_36(value, 0)
}

///|
fn bounded_non_empty_string_json(
  v : Json?,
  max_chars : Int,
  label : String,
) -> Result[String, String] {
  match v {
    Some(String(s)) =>
      if trim_js(s).length() > 0 && s.length() <= max_chars {
        Ok(s)
      } else {
        Err("Invalid Codex voice " + label)
      }
    _ => Err("Invalid Codex voice " + label)
  }
}

///|
fn parse_voice_role_json(v : Json?) -> Result[String, String] {
  match v {
    Some(String(s)) =>
      if is_codex_voice_role_str(s) {
        Ok(s)
      } else {
        Err("Invalid Codex voice role")
      }
    _ => Err("Invalid Codex voice role")
  }
}

///|
fn parse_non_neg_int_json(
  v : Json?,
  max_v : Double,
  label : String,
) -> Result[Int64, String] {
  match v {
    Some(j) =>
      match as_safe_int(j, 0.0, max_v) {
        Some(n) => Ok(n)
        None => Err("Invalid Codex voice " + label)
      }
    None => Err("Invalid Codex voice " + label)
  }
}

///|
fn parse_voice_name_json(v : Json?, label : String) -> Result[String, String] {
  match v {
    Some(String(s)) =>
      if is_codex_voice_name(s) {
        Ok(s)
      } else {
        Err("Invalid Codex " + label)
      }
    _ => Err("Invalid Codex " + label)
  }
}

///|
fn parse_initial_items_json(
  v : Json?,
) -> Result[Array[(String, String)]?, String] {
  match v {
    None => Ok(None)
    Some(Array(entries)) => {
      if entries.length() > max_initial_items {
        return Err("Invalid Codex voice initialItems")
      }
      let out : Array[(String, String)] = []
      for entry in entries {
        let item = match as_plain_obj(entry) {
          Some(m) => m
          None => return Err("Invalid Codex voice initial item")
        }
        let role = match parse_voice_role_json(obj_get(item, "role")) {
          Ok(r) => r
          Err(e) => return Err(e)
        }
        let text = match
          bounded_non_empty_string_json(
            obj_get(item, "text"),
            max_initial_item_text_chars,
            "initial item text",
          ) {
          Ok(t) => t
          Err(e) => return Err(e)
        }
        out.push((role, text))
      }
      Ok(Some(out))
    }
    _ => Err("Invalid Codex voice initialItems")
  }
}

///|
fn parse_dynamic_tools_json(
  v : Json?,
) -> Result[Array[(String, String, String)]?, String] {
  match v {
    None => Ok(None)
    Some(Array(entries)) => {
      if entries.length() > max_dynamic_tools {
        return Err("Invalid Codex voice dynamicTools")
      }
      let seen : Map[String, Bool] = Map([])
      let out : Array[(String, String, String)] = []
      for entry in entries {
        let item = match as_plain_obj(entry) {
          Some(m) => m
          None => return Err("Invalid Codex voice dynamic tool")
        }
        let name = match obj_get(item, "name") {
          Some(String(s)) =>
            if is_codex_tool_name(s) && !seen.contains(s) {
              seen[s] = true
              s
            } else {
              return Err("Invalid Codex voice dynamic tool name")
            }
          _ => return Err("Invalid Codex voice dynamic tool name")
        }
        let desc = match
          bounded_non_empty_string_json(
            obj_get(item, "description"),
            max_tool_description_chars,
            "dynamic tool description",
          ) {
          Ok(d) => d
          Err(e) => return Err(e)
        }
        let schema_str = match obj_get(item, "inputSchema") {
          Some(schema_json) =>
            match as_plain_obj(schema_json) {
              Some(_) => {
                let s = json_stringify_js(schema_json)
                if s.length() > max_tool_schema_chars {
                  return Err("Invalid Codex voice dynamic tool schema")
                }
                s
              }
              None => return Err("Invalid Codex voice dynamic tool schema")
            }
          None => return Err("Invalid Codex voice dynamic tool schema")
        }
        out.push((name, desc, schema_str))
      }
      Ok(Some(out))
    }
    _ => Err("Invalid Codex voice dynamicTools")
  }
}

///|
fn parse_voice_events_json(
  v : Json,
) -> Result[Array[(Int64, String, String, String?, String?)], String] {
  match v {
    Array(entries) => {
      if entries.length() > max_events_per_poll {
        return Err("Invalid Codex voice events")
      }
      let out : Array[(Int64, String, String, String?, String?)] = []
      for entry in entries {
        let item = match as_plain_obj(entry) {
          Some(m) => m
          None => return Err("Invalid Codex voice event")
        }
        let kind = match obj_get(item, "kind") {
          Some(String(s)) =>
            if is_codex_voice_event_kind_str(s) {
              s
            } else {
              return Err("Invalid Codex voice event kind")
            }
          _ => return Err("Invalid Codex voice event kind")
        }
        let seq = match
          parse_non_neg_int_json(
            obj_get(item, "seq"),
            max_safe_int_double,
            "event seq",
          ) {
          Ok(n) => n
          Err(e) => return Err(e)
        }
        let text = match
          bounded_non_empty_string_json(
            obj_get(item, "text"),
            max_context_text_chars,
            "event text",
          ) {
          Ok(t) => t
          Err(e) => return Err(e)
        }
        let item_id = match obj_get(item, "itemId") {
          None => None
          Some(j) =>
            match
              bounded_non_empty_string_json(
                Some(j),
                max_id_chars,
                "event itemId",
              ) {
              Ok(id) => Some(id)
              Err(e) => return Err(e)
            }
        }
        let tool = match obj_get(item, "tool") {
          None => None
          Some(String(s)) =>
            if is_codex_tool_name(s) {
              Some(s)
            } else {
              return Err("Invalid Codex voice event tool")
            }
          _ => return Err("Invalid Codex voice event tool")
        }
        out.push((seq, kind, text, item_id, tool))
      }
      Ok(out)
    }
    _ => Err("Invalid Codex voice events")
  }
}

///|
fn parse_voice_catalog_json(v : Json) -> Result[Array[String], String] {
  match v {
    Array(entries) => {
      if entries.length() > max_voice_catalog_entries {
        return Err("Invalid Codex voice catalog")
      }
      let seen : Map[String, Bool] = Map([])
      let out : Array[String] = []
      for entry in entries {
        let voice = match parse_voice_name_json(Some(entry), "voice name") {
          Ok(name) => name
          Err(e) => return Err(e)
        }
        if !seen.contains(voice) {
          seen[voice] = true
          out.push(voice)
        }
      }
      Ok(out)
    }
    _ => Err("Invalid Codex voice catalog")
  }
}

///|
#export_name("parseCodexVoicePreferenceJson")
pub fn parse_codex_voice_preference_json(raw : String) -> MbtJsonParseResult {
  let root = match parse_sentinel_root(raw) {
    Some(v) => v
    None => return { ok: false, value: "Invalid Codex voice preference" }
  }
  let input = match as_plain_obj(root) {
    Some(m) => m
    None => return { ok: false, value: "Invalid Codex voice preference" }
  }
  match input.get("voice") {
    None => { ok: false, value: "Invalid Codex voice preference" }
    Some(Null) => { ok: true, value: "{\"voice\":null}" }
    Some(v) =>
      match parse_voice_name_json(Some(v), "voice name") {
        Ok(name) => {
          let buf = StringBuilder()
          buf.write_string("{\"voice\":")
          write_json_string(buf, name)
          buf.write_char('}')
          { ok: true, value: buf.to_string() }
        }
        Err(e) => { ok: false, value: e }
      }
  }
}

///|
#export_name("parseCodexVoiceRequestJson")
pub fn parse_codex_voice_request_json(raw : String) -> MbtJsonParseResult {
  let root = match parse_sentinel_root(raw) {
    Some(v) => v
    None => return { ok: false, value: "Invalid Codex voice request identity" }
  }
  let input = match as_plain_obj(root) {
    Some(m) => m
    None => return { ok: false, value: "Invalid Codex voice request identity" }
  }
  let request_id = match obj_get(input, "requestId") {
    Some(String(s)) =>
      if is_codex_voice_request_id(s) {
        s
      } else {
        return { ok: false, value: "Invalid Codex voice request identity" }
      }
    _ => return { ok: false, value: "Invalid Codex voice request identity" }
  }
  let session_id = match obj_get(input, "sessionId") {
    Some(String(s)) =>
      if is_codex_voice_session_id(s) {
        s
      } else {
        return { ok: false, value: "Invalid Codex voice request identity" }
      }
    _ => return { ok: false, value: "Invalid Codex voice request identity" }
  }
  let action = match obj_get(input, "action") {
    Some(String(s)) => s
    _ => return { ok: false, value: "Invalid Codex voice action" }
  }
  let buf = StringBuilder()
  buf.write_string("{\"requestId\":")
  write_json_string(buf, request_id)
  buf.write_string(",\"sessionId\":")
  write_json_string(buf, session_id)
  buf.write_string(",\"action\":")
  write_json_string(buf, action)

  if action == "start" {
    let sdp_offer = match
      bounded_non_empty_string_json(
        obj_get(input, "sdpOffer"),
        max_sdp_chars,
        "sdpOffer",
      ) {
      Ok(s) => s
      Err(e) => return { ok: false, value: e }
    }
    let voice = match obj_get(input, "voice") {
      None => None
      Some(v) =>
        match parse_voice_name_json(Some(v), "voice name") {
          Ok(s) => Some(s)
          Err(e) => return { ok: false, value: e }
        }
    }
    let instructions = match obj_get(input, "instructions") {
      None => None
      Some(v) =>
        match
          bounded_non_empty_string_json(
            Some(v),
            max_instructions_chars,
            "instructions",
          ) {
          Ok(s) => Some(s)
          Err(e) => return { ok: false, value: e }
        }
    }
    let brain_instructions = match obj_get(input, "brainInstructions") {
      None => None
      Some(v) =>
        match
          bounded_non_empty_string_json(
            Some(v),
            max_instructions_chars,
            "brainInstructions",
          ) {
          Ok(s) => Some(s)
          Err(e) => return { ok: false, value: e }
        }
    }
    let initial_items = match
      parse_initial_items_json(obj_get(input, "initialItems")) {
      Ok(items) => items
      Err(e) => return { ok: false, value: e }
    }
    let dynamic_tools = match
      parse_dynamic_tools_json(obj_get(input, "dynamicTools")) {
      Ok(tools) => tools
      Err(e) => return { ok: false, value: e }
    }
    buf.write_string(",\"sdpOffer\":")
    write_json_string(buf, sdp_offer)
    match voice {
      Some(v) => {
        buf.write_string(",\"voice\":")
        write_json_string(buf, v)
      }
      None => ()
    }
    match instructions {
      Some(s) => {
        buf.write_string(",\"instructions\":")
        write_json_string(buf, s)
      }
      None => ()
    }
    match brain_instructions {
      Some(s) => {
        buf.write_string(",\"brainInstructions\":")
        write_json_string(buf, s)
      }
      None => ()
    }
    match initial_items {
      Some(items) =>
        if items.length() > 0 {
          buf.write_string(",\"initialItems\":[")
          for i = 0; i < items.length(); i = i + 1 {
            if i > 0 {
              buf.write_char(',')
            }
            buf.write_string("{\"role\":")
            write_json_string(buf, items[i].0)
            buf.write_string(",\"text\":")
            write_json_string(buf, items[i].1)
            buf.write_char('}')
          }
          buf.write_char(']')
        }
      None => ()
    }
    match dynamic_tools {
      Some(tools) =>
        if tools.length() > 0 {
          buf.write_string(",\"dynamicTools\":[")
          for i = 0; i < tools.length(); i = i + 1 {
            if i > 0 {
              buf.write_char(',')
            }
            buf.write_string("{\"name\":")
            write_json_string(buf, tools[i].0)
            buf.write_string(",\"description\":")
            write_json_string(buf, tools[i].1)
            buf.write_string(",\"inputSchema\":")
            buf.write_string(tools[i].2)
            buf.write_char('}')
          }
          buf.write_char(']')
        }
      None => ()
    }
    buf.write_char('}')
    return { ok: true, value: buf.to_string() }
  }

  if action == "append_context" {
    let role = match parse_voice_role_json(obj_get(input, "role")) {
      Ok(r) => r
      Err(e) => return { ok: false, value: e }
    }
    let text = match
      bounded_non_empty_string_json(
        obj_get(input, "text"),
        max_context_text_chars,
        "text",
      ) {
      Ok(t) => t
      Err(e) => return { ok: false, value: e }
    }
    buf.write_string(",\"role\":")
    write_json_string(buf, role)
    buf.write_string(",\"text\":")
    write_json_string(buf, text)
    buf.write_char('}')
    return { ok: true, value: buf.to_string() }
  }

  if action == "append_speech" {
    let text = match
      bounded_non_empty_string_json(
        obj_get(input, "text"),
        max_context_text_chars,
        "speech text",
      ) {
      Ok(t) => t
      Err(e) => return { ok: false, value: e }
    }
    buf.write_string(",\"text\":")
    write_json_string(buf, text)
    buf.write_char('}')
    return { ok: true, value: buf.to_string() }
  }

  if action == "tool_result" {
    let success = match obj_get(input, "success") {
      Some(True) => true
      Some(False) => false
      _ => return { ok: false, value: "Invalid Codex voice tool_result success" }
    }
    let call_id = match
      bounded_non_empty_string_json(
        obj_get(input, "callId"),
        max_id_chars,
        "callId",
      ) {
      Ok(s) => s
      Err(e) => return { ok: false, value: e }
    }
    let text = match
      bounded_non_empty_string_json(
        obj_get(input, "text"),
        max_tool_result_chars,
        "tool_result text",
      ) {
      Ok(s) => s
      Err(e) => return { ok: false, value: e }
    }
    buf.write_string(",\"callId\":")
    write_json_string(buf, call_id)
    buf.write_string(",\"success\":")
    buf.write_string(if success { "true" } else { "false" })
    buf.write_string(",\"text\":")
    write_json_string(buf, text)
    buf.write_char('}')
    return { ok: true, value: buf.to_string() }
  }

  if action == "poll_events" {
    let raw_after_seq = match obj_get(input, "afterSeq") {
      None => Json::number(0.0)
      Some(Null) => Json::number(0.0)
      Some(v) => v
    }
    let after_seq = match
      parse_non_neg_int_json(
        Some(raw_after_seq),
        max_safe_int_double,
        "afterSeq",
      ) {
      Ok(n) => n
      Err(e) => return { ok: false, value: e }
    }
    let wait_ms = match obj_get(input, "waitMs") {
      None => None
      Some(v) =>
        match parse_non_neg_int_json(Some(v), max_poll_wait_ms, "waitMs") {
          Ok(n) => Some(n)
          Err(e) => return { ok: false, value: e }
        }
    }
    buf.write_string(",\"afterSeq\":")
    buf.write_string(after_seq.to_string())
    match wait_ms {
      Some(w) => {
        buf.write_string(",\"waitMs\":")
        buf.write_string(w.to_string())
      }
      None => ()
    }
    buf.write_char('}')
    return { ok: true, value: buf.to_string() }
  }

  if action == "list_voices" || action == "stop" {
    buf.write_char('}')
    return { ok: true, value: buf.to_string() }
  }

  { ok: false, value: "Invalid Codex voice action" }
}

///|
#export_name("parseCodexVoiceResultJson")
pub fn parse_codex_voice_result_json(
  raw : String,
  has_expected : Bool,
  expected_session_id : String,
  expected_action : String,
) -> MbtJsonParseResult {
  let root = match parse_sentinel_root(raw) {
    Some(v) => v
    None => return { ok: false, value: "Invalid Codex voice result" }
  }
  let input = match as_plain_obj(root) {
    Some(m) => m
    None => return { ok: false, value: "Invalid Codex voice result" }
  }
  let session_id = match obj_get(input, "sessionId") {
    Some(String(s)) =>
      if is_codex_voice_session_id(s) {
        s
      } else {
        return { ok: false, value: "Invalid Codex voice result" }
      }
    _ => return { ok: false, value: "Invalid Codex voice result" }
  }
  let action = match obj_get(input, "action") {
    Some(String(s)) =>
      if is_codex_voice_action_str(s) {
        s
      } else {
        return { ok: false, value: "Invalid Codex voice result action" }
      }
    _ => return { ok: false, value: "Invalid Codex voice result action" }
  }
  if has_expected &&
    (session_id != expected_session_id || action != expected_action) {
    return {
      ok: false,
      value: "Codex voice result does not match the issued request",
    }
  }
  let status = match obj_get(input, "status") {
    Some(String(s)) =>
      if is_codex_voice_result_status_str(s) {
        s
      } else {
        return { ok: false, value: "Invalid Codex voice result status" }
      }
    _ => return { ok: false, value: "Invalid Codex voice result status" }
  }
  let sdp_answer = match obj_get(input, "sdpAnswer") {
    None => None
    Some(v) =>
      match bounded_non_empty_string_json(Some(v), max_sdp_chars, "sdpAnswer") {
        Ok(s) => Some(s)
        Err(e) => return { ok: false, value: e }
      }
  }
  let thread_id = match obj_get(input, "threadId") {
    None => None
    Some(v) =>
      match bounded_non_empty_string_json(Some(v), max_id_chars, "threadId") {
        Ok(s) => Some(s)
        Err(e) => return { ok: false, value: e }
      }
  }
  let realtime_session_id = match obj_get(input, "realtimeSessionId") {
    None => None
    Some(v) =>
      match
        bounded_non_empty_string_json(
          Some(v),
          max_id_chars,
          "realtimeSessionId",
        ) {
        Ok(s) => Some(s)
        Err(e) => return { ok: false, value: e }
      }
  }
  let events = match obj_get(input, "events") {
    None => None
    Some(v) =>
      match parse_voice_events_json(v) {
        Ok(ev) => Some(ev)
        Err(e) => return { ok: false, value: e }
      }
  }
  let next_seq = match obj_get(input, "nextSeq") {
    None => None
    Some(v) =>
      match parse_non_neg_int_json(Some(v), max_safe_int_double, "nextSeq") {
        Ok(n) => Some(n)
        Err(e) => return { ok: false, value: e }
      }
  }
  let voices = match obj_get(input, "voices") {
    None => None
    Some(v) =>
      match parse_voice_catalog_json(v) {
        Ok(vs) => Some(vs)
        Err(e) => return { ok: false, value: e }
      }
  }
  let default_voice = match obj_get(input, "defaultVoice") {
    None => None
    Some(v) =>
      match parse_voice_name_json(Some(v), "defaultVoice") {
        Ok(s) => Some(s)
        Err(e) => return { ok: false, value: e }
      }
  }
  let error_text = match obj_get(input, "error") {
    None => None
    Some(v) =>
      match bounded_non_empty_string_json(Some(v), max_error_chars, "error") {
        Ok(s) => Some(s)
        Err(e) => return { ok: false, value: e }
      }
  }

  if status == "ready" && (action != "start" || sdp_answer is None) {
    return {
      ok: false,
      value: "Ready Codex voice result requires start action and sdpAnswer",
    }
  }
  if status == "sent" &&
    action != "append_context" &&
    action != "append_speech" &&
    action != "tool_result" {
    return {
      ok: false,
      value: "Sent Codex voice result requires append_context, append_speech, or tool_result action",
    }
  }
  if status == "events" &&
    (action != "poll_events" || events is None || next_seq is None) {
    return {
      ok: false,
      value: "Events Codex voice result requires poll_events action, events, and nextSeq",
    }
  }
  if status == "voices" && (action != "list_voices" || voices is None) {
    return {
      ok: false,
      value: "Voices Codex voice result requires list_voices action and voices",
    }
  }
  if status == "stopped" && action != "stop" {
    return { ok: false, value: "Stopped Codex voice result requires stop action" }
  }
  if status == "failed" && error_text is None {
    return { ok: false, value: "Failed Codex voice result requires error" }
  }

  let buf = StringBuilder()
  buf.write_string("{\"sessionId\":")
  write_json_string(buf, session_id)
  buf.write_string(",\"action\":")
  write_json_string(buf, action)
  buf.write_string(",\"status\":")
  write_json_string(buf, status)
  match sdp_answer {
    Some(s) => {
      buf.write_string(",\"sdpAnswer\":")
      write_json_string(buf, s)
    }
    None => ()
  }
  match thread_id {
    Some(s) => {
      buf.write_string(",\"threadId\":")
      write_json_string(buf, s)
    }
    None => ()
  }
  match realtime_session_id {
    Some(s) => {
      buf.write_string(",\"realtimeSessionId\":")
      write_json_string(buf, s)
    }
    None => ()
  }
  match events {
    Some(evs) => {
      buf.write_string(",\"events\":[")
      for i = 0; i < evs.length(); i = i + 1 {
        if i > 0 {
          buf.write_char(',')
        }
        let ev = evs[i]
        buf.write_string("{\"seq\":")
        buf.write_string(ev.0.to_string())
        buf.write_string(",\"kind\":")
        write_json_string(buf, ev.1)
        buf.write_string(",\"text\":")
        write_json_string(buf, ev.2)
        match ev.3 {
          Some(id) => {
            buf.write_string(",\"itemId\":")
            write_json_string(buf, id)
          }
          None => ()
        }
        match ev.4 {
          Some(tl) => {
            buf.write_string(",\"tool\":")
            write_json_string(buf, tl)
          }
          None => ()
        }
        buf.write_char('}')
      }
      buf.write_char(']')
    }
    None => ()
  }
  match next_seq {
    Some(n) => {
      buf.write_string(",\"nextSeq\":")
      buf.write_string(n.to_string())
    }
    None => ()
  }
  match voices {
    Some(vs) => {
      buf.write_string(",\"voices\":[")
      for i = 0; i < vs.length(); i = i + 1 {
        if i > 0 {
          buf.write_char(',')
        }
        write_json_string(buf, vs[i])
      }
      buf.write_char(']')
    }
    None => ()
  }
  match default_voice {
    Some(v) => {
      buf.write_string(",\"defaultVoice\":")
      write_json_string(buf, v)
    }
    None => ()
  }
  match error_text {
    Some(e) => {
      buf.write_string(",\"error\":")
      write_json_string(buf, e)
    }
    None => ()
  }
  buf.write_char('}')
  { ok: true, value: buf.to_string() }
}
