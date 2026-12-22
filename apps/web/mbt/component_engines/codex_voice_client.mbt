///| Pure protocol, transport, batching & state-transition engine for `apps/web/src/components/voice/codex-voice-client.ts`.

///|
pub fn cvc_starts_conversation(kind : String) -> Bool {
  kind == "speech_started" ||
  kind == "turn_started" ||
  kind == "output_audio_started" ||
  kind == "user_delta" ||
  kind == "assistant_delta" ||
  kind == "user_done" ||
  kind == "assistant_done" ||
  kind == "delegation"
}

///|
pub fn cvc_parse_entity_version(has_msg : Bool, msg_v : Double, has_root : Bool, root_v : Double) -> Int {
  let raw = if has_msg { msg_v } else if has_root { root_v } else { -1.0 }
  if raw >= 1.0 && raw == raw && raw.floor() == raw && raw <= 2147483647.0 {
    raw.to_int()
  } else {
    -1
  }
}

///|
pub fn cvc_plan_catalog_error(raw_error : String, machine_name : String) -> String {
  if ce_contains(ce_lower(raw_error), "unsupported") {
    if machine_name.length() > 0 {
      "Update xMatrix CLI on " + machine_name + " to list available Codex voices."
    } else {
      "Update xMatrix CLI on your Codex machine to list available voices."
    }
  } else if raw_error.length() > 0 {
    raw_error
  } else {
    "Couldn't load available Codex voices"
  }
}

///|
pub fn cvc_build_send_message_payload(input_json : String) -> String {
  let m = ce_parse_obj(input_json)
  let out : Map[String, Json] = Map([])
  out.set("body", Json::string(ce_str(m, "body", "")))
  out.set("launch", Json::boolean(ce_bool(m, "launch", true)))
  let cmid = ce_trim(ce_str(m, "clientMessageId", ""))
  if cmid.length() > 0 {
    out.set("clientMessageId", Json::string(cmid))
  }
  let under = ce_str(m, "underMessageId", "")
  if under.length() > 0 && !ce_starts_with(under, "block-") {
    out.set("underMessageId", Json::string(under))
  }
  match m.get("metadata") {
    Some(Object(meta)) =>
      if meta.length() > 0 {
        out.set("metadata", Json::object(meta))
      }
    _ => ()
  }
  match m.get("fold") {
    Some(v) =>
      match v {
        Null => ()
        _ => out.set("fold", v)
      }
    None => ()
  }
  match m.get("voiceHandoff") {
    Some(v) =>
      match v {
        Null => ()
        _ => out.set("voiceHandoff", v)
      }
    None => ()
  }
  Json::object(out).stringify()
}

///|
pub fn cvc_build_patch_message_payload(input_json : String) -> String {
  let m = ce_parse_obj(input_json)
  let out : Map[String, Json] = Map([])
  out.set("voiceTranscript", Json::string(ce_str(m, "body", "")))
  match ce_opt_str(m, "baseBody") {
    Some(bb) => out.set("baseBody", Json::string(bb))
    None => ()
  }
  if ce_bool(m, "hasFold", false) {
    match m.get("fold") {
      Some(v) => out.set("fold", v)
      None => out.set("fold", Json::null())
    }
  }
  match ce_opt_num(m, "expectedEntityVersion") {
    Some(ev) =>
      if ev >= 1.0 && ev.floor() == ev {
        out.set("expectedEntityVersion", Json::number(ev))
      }
    None => ()
  }
  Json::object(out).stringify()
}

///|
pub fn cvc_build_machine_candidates(input_json : String) -> String {
  let m = ce_parse_obj(input_json)
  let primary_id = ce_str(m, "machineId", "")
  let primary_name = ce_str(m, "machineName", primary_id)
  let seen : Map[String, Bool] = Map([])
  let ordered : Array[Json] = []
  for item in ce_arr(m, "machineCandidates") {
    let c = match item {
      Object(o) => o
      _ => continue
    }
    let cid = ce_str(c, "machineId", "")
    if cid.length() == 0 || seen.contains(cid) {
      continue
    }
    seen.set(cid, true)
    let entry : Map[String, Json] = Map([])
    entry.set("machineId", Json::string(cid))
    entry.set("machineName", Json::string(ce_str(c, "machineName", cid)))
    ordered.push(Json::object(entry))
  }
  if !seen.contains(primary_id) {
    let head : Map[String, Json] = Map([])
    head.set("machineId", Json::string(primary_id))
    head.set("machineName", Json::string(primary_name))
    let combined : Array[Json] = [Json::object(head)]
    for item in ordered {
      combined.push(item)
    }
    return Json::array(combined).stringify()
  }
  Json::array(ordered).stringify()
}

///|
pub fn cvc_is_peer_connected(dc_state : String, conn_state : String, ice_state : String) -> Bool {
  dc_state == "open" || conn_state == "connected" || ice_state == "connected" || ice_state == "completed"
}

///|
pub fn cvc_is_peer_failed(conn_state : String, ice_state : String) -> Bool {
  conn_state == "failed" || conn_state == "closed" || ice_state == "failed" || ice_state == "closed"
}

///|
pub fn cvc_plan_disconnect_state(conn_state : String, ice_state : String) -> String {
  if cvc_is_peer_failed(conn_state, ice_state) {
    "end"
  } else if conn_state == "disconnected" || ice_state == "disconnected" {
    "arm_timer"
  } else {
    "clear_timer"
  }
}

///|
pub fn cvc_plan_server_event(kind : String, peer_connected : Bool) -> String {
  let out : Map[String, Json] = Map([])
  let ignored = kind == "ignore"
  out.set("sawEvent", Json::boolean(!ignored))
  out.set("startsConversation", Json::boolean(!ignored && cvc_starts_conversation(kind)))
  out.set("ackContext", Json::boolean(kind == "context_appended"))
  let is_voice_activity = kind == "speech_started" || kind == "output_audio_started" || kind == "output_audio_stopped"
  out.set("emitVoiceActivity", Json::boolean(is_voice_activity))
  let error_action = if kind == "error" {
    if peer_connected { "transcript" } else { "state_error" }
  } else {
    "none"
  }
  out.set("errorAction", Json::string(error_action))
  Json::object(out).stringify()
}

///|
pub fn cvc_plan_sideband_outcome(input_json : String) -> String {
  let m = ce_parse_obj(input_json)
  let status = ce_str(m, "status", "")
  let mut next_seq = ce_int(m, "currentSeq", 0)
  let out : Map[String, Json] = Map([])
  if status == "events" {
    let server_next = ce_int(m, "nextSeq", -1)
    if server_next > next_seq {
      next_seq = server_next
    }
    let actions : Array[Json] = []
    let mut started = false
    let mut closed = false
    for item in ce_arr(m, "events") {
      let ev = match item {
        Object(o) => o
        _ => continue
      }
      let kind = ce_str(ev, "kind", "")
      let seq = ce_int(ev, "seq", 0)
      if seq > next_seq {
        next_seq = seq
      }
      if cvc_starts_conversation(kind) {
        started = true
      }
      let a : Map[String, Json] = Map([])
      a.set("kind", Json::string(kind))
      a.set("seq", Json::number(seq.to_double()))
      a.set("text", Json::string(ce_str(ev, "text", "")))
      let item_id = ce_str(ev, "itemId", "")
      let tool = ce_str(ev, "tool", "")
      if kind == "delegation" {
        let resolved_id = if item_id.length() > 0 { item_id } else { "sideband-" + seq.to_string() }
        a.set("resolvedItemId", Json::string(resolved_id))
        a.set("dedupKey", Json::string(if resolved_id.length() > 0 { resolved_id } else { "text:" + ce_str(ev, "text", "") }))
      } else if kind == "tool_call" {
        a.set("resolvedItemId", Json::string(item_id))
        a.set("tool", Json::string(tool))
      }
      actions.push(Json::object(a))
      if kind == "closed" {
        closed = true
        break
      }
    }
    out.set("control", Json::string(if closed { "stop_remote_closed" } else { "continue" }))
    out.set("nextSeq", Json::number(next_seq.to_double()))
    out.set("startedConversation", Json::boolean(started))
    out.set("actions", Json::array(actions))
    return Json::object(out).stringify()
  }
  if status == "failed" {
    let msg = ce_lower(ce_str(m, "error", ""))
    if ce_contains(msg, "unsupported") || ce_contains(msg, "unknown") {
      out.set("control", Json::string("exit"))
      return Json::object(out).stringify()
    }
    if ce_contains(msg, "no longer active") || ce_contains(msg, "closed") {
      out.set("control", Json::string("stop_remote_closed"))
      return Json::object(out).stringify()
    }
  }
  out.set("control", Json::string("failure"))
  Json::object(out).stringify()
}

///|
pub fn cvc_plan_opening_reminder_tick(input_json : String) -> String {
  let m = ce_parse_obj(input_json)
  let out : Map[String, Json] = Map([])
  if ce_bool(m, "aborted", false) ||
     ce_bool(m, "closed", false) ||
     ce_bool(m, "disconnecting", false) ||
     ce_bool(m, "conversationStarted", false) ||
     !ce_bool(m, "hasContextAck", false) {
    out.set("action", Json::string("noop"))
    return Json::object(out).stringify()
  }
  let now = ce_num(m, "now", 0.0)
  let sent_at = ce_num(m, "sentAt", 0.0)
  let ack_at = ce_num(m, "lastContextAckAt", 0.0)
  let speech_at = ce_num(m, "speechAvailableAt", 0.0)
  let expiry_ms = ce_num(m, "expiryMs", 6000.0)
  if ack_at < sent_at {
    out.set("action", Json::string("noop"))
    return Json::object(out).stringify()
  }
  let ready_at = ack_at + 3000.0
  if ce_max(ready_at, now) > sent_at + expiry_ms {
    out.set("action", Json::string("noop"))
    return Json::object(out).stringify()
  }
  if ready_at > now {
    out.set("action", Json::string("reschedule"))
    out.set("delayMs", Json::number(ready_at - now))
    return Json::object(out).stringify()
  }
  if speech_at > now {
    out.set("action", Json::string("noop"))
    return Json::object(out).stringify()
  }
  out.set("action", Json::string("send"))
  Json::object(out).stringify()
}

///|
pub fn cvc_plan_context_batch(
  pending_role : String,
  next_role : String,
  pending_chars : Int,
  added_chars : Int,
  max_chars : Int,
) -> String {
  let flush_before = pending_role.length() > 0 && (pending_role != next_role || pending_chars + added_chars > max_chars)
  let next_chars = if flush_before { added_chars } else { pending_chars + added_chars }
  let flush_after = next_chars >= max_chars
  let out : Map[String, Json] = Map([])
  out.set("flushBefore", Json::boolean(flush_before))
  out.set("flushAfter", Json::boolean(flush_after))
  out.set("nextChars", Json::number(next_chars.to_double()))
  Json::object(out).stringify()
}

///|
pub fn cvc_should_fallback_speak_to_context(
  status : String,
  raw_error : String,
  is_opening : Bool,
  conversation_started : Bool,
) -> String {
  if status != "failed" {
    return "done"
  }
  if is_opening && conversation_started {
    return "return_null"
  }
  let msg = ce_lower(raw_error)
  if ce_contains(msg, "unsupported") || ce_contains(msg, "unknown") || ce_contains(msg, "invalid codex voice action") {
    "fallback_context"
  } else {
    "done"
  }
}
