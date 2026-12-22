///|
let co_write_open_code : Int = 0x27E6 // ⟦

///|
let co_write_close_code : Int = 0x27E7 // ⟧

///|
let co_write_header_max : Int = 1000

///|
pub(all) struct CoWriteParserState {
  buffer : String
  open : Bool
  fresh : Bool
}

///|
pub(all) struct RawCoWriteEvent {
  event_type : String // "start" | "text" | "end" | "pass"
  action : String
  quote : String
  text : String
}

///|
pub(all) struct CoWriteStepResult {
  state : CoWriteParserState
  events : FixedArray[RawCoWriteEvent]
}

///|
pub(all) struct RawCoWriteReply {
  reply_type : String // "write" | "started" | "delta" | "done" | "failed"
  turn : Double
  has_at_once : Bool
  at_once : Bool
  has_paced_at : Bool
  paced_at : Double
  text : String
  has_reason : Bool
  reason : String
}

///|
fn is_quote_pair(open_c : Int, close_c : Int) -> Bool {
  (open_c == 34 && close_c == 34) || // " "
  (open_c == 0x201C && close_c == 0x201D) || // “ ”
  (open_c == 39 && close_c == 39) || // ' '
  (open_c == 0x2018 && close_c == 0x2019) || // ‘ ’
  (open_c == 0x300C && close_c == 0x300D) || // 「 」
  (open_c == 0x300E && close_c == 0x300F) || // 『 』
  (open_c == 96 && close_c == 96) // ` `
}

///|
fn co_write_unquote(text : String) -> String {
  let value = trim_js_ws(text)
  let n = value.length()
  if n >= 2 &&
    is_quote_pair(
      value.code_unit_at(0).to_int(),
      value.code_unit_at(n - 1).to_int(),
    ) {
    value.unsafe_substring(start=1, end=n - 1)
  } else {
    value
  }
}

///|
fn match_header_action(trimmed : String) -> String? {
  let candidates : FixedArray[String] = [
    "after", "replace", "note", "pass", "end",
  ]
  let n = trimmed.length()
  for i = 0; i < candidates.length(); i = i + 1 {
    let act = candidates[i]
    let alen = act.length()
    if starts_with_at(trimmed, 0, act) &&
      (alen == n || is_js_ws_code(trimmed.code_unit_at(alen).to_int())) {
      return Some(act)
    }
  }
  None
}

///|
fn parse_co_write_header(text : String) -> (String, String)? {
  let trimmed = trim_js_ws(text)
  match match_header_action(trimmed) {
    None => None
    Some(action) => {
      let quote = co_write_unquote(
        trimmed.unsafe_substring(start=action.length(), end=trimmed.length()),
      )
      if (action == "after" || action == "replace" || action == "note") &&
        quote.length() == 0 {
        None
      } else {
        Some((action, quote))
      }
    }
  }
}

///|
fn strip_leading_blank_line(text : String) -> String {
  let n = text.length()
  let mut i = 0
  while i < n {
    let c = text.code_unit_at(i).to_int()
    if c == 32 || c == 9 {
      i = i + 1
    } else {
      break
    }
  }
  if i < n && text.code_unit_at(i).to_int() == 13 &&
    i + 1 < n && text.code_unit_at(i + 1).to_int() == 10 {
    return text.unsafe_substring(start=i + 2, end=n)
  }
  if i < n && text.code_unit_at(i).to_int() == 10 {
    return text.unsafe_substring(start=i + 1, end=n)
  }
  text
}

///|
fn is_only_spaces_or_tabs(s : String) -> Bool {
  let n = s.length()
  for i = 0; i < n; i = i + 1 {
    let c = s.code_unit_at(i).to_int()
    if c != 32 && c != 9 {
      return false
    }
  }
  true
}

///|
fn drain_co_write(
  init_buffer : String,
  init_open : Bool,
  init_fresh : Bool,
  is_final : Bool,
) -> (CoWriteParserState, Array[RawCoWriteEvent]) {
  let mut buffer = init_buffer
  let mut open = init_open
  let mut fresh = init_fresh
  let events : Array[RawCoWriteEvent] = []

  fn emit_text(raw : String) -> Unit {
    if !open || raw.length() == 0 {
      return
    }
    let mut chunk = raw
    if fresh {
      chunk = strip_leading_blank_line(chunk)
      if chunk.length() == 0 {
        return
      }
      fresh = false
    }
    events.push({ event_type: "text", action: "", quote: "", text: chunk })
  }

  while true {
    let at = index_of_code_unit(buffer, co_write_open_code, 0)
    if at < 0 {
      if fresh && !is_final && is_only_spaces_or_tabs(buffer) {
        return ({ buffer, open, fresh }, events)
      }
      emit_text(buffer)
      buffer = ""
      return ({ buffer, open, fresh }, events)
    }
    if at > 0 {
      emit_text(buffer.unsafe_substring(start=0, end=at))
      buffer = buffer.unsafe_substring(start=at, end=buffer.length())
    }
    let close = index_of_code_unit(buffer, co_write_close_code, 0)
    if close < 0 && !is_final && buffer.length() <= co_write_header_max {
      return ({ buffer, open, fresh }, events)
    }
    let marker = if close < 0 {
      None
    } else {
      parse_co_write_header(buffer.unsafe_substring(start=1, end=close))
    }
    match marker {
      None => {
        if close < 0 || buffer.length() > co_write_header_max {
          emit_text(buffer.unsafe_substring(start=0, end=1))
          buffer = buffer.unsafe_substring(start=1, end=buffer.length())
        } else {
          buffer = buffer.unsafe_substring(start=close + 1, end=buffer.length())
        }
        continue
      }
      Some((action, quote)) => {
        buffer = buffer.unsafe_substring(start=close + 1, end=buffer.length())
        if open {
          events.push({ event_type: "end", action: "", quote: "", text: "" })
        }
        open = false
        fresh = false
        if action == "pass" {
          events.push({ event_type: "pass", action: "", quote: "", text: "" })
        } else if action != "end" {
          events.push({ event_type: "start", action, quote, text: "" })
          open = true
          fresh = true
        }
      }
    }
  } nobreak { ({ buffer, open, fresh }, events) }
}

///|
#export_name("coWriteParserInit")
pub fn co_write_parser_init() -> CoWriteParserState {
  { buffer: "", open: false, fresh: false }
}

///|
#export_name("coWriteParserPush")
pub fn co_write_parser_push(
  state : CoWriteParserState,
  text : String,
) -> CoWriteStepResult {
  let (next_state, events) = drain_co_write(
    state.buffer + text,
    state.open,
    state.fresh,
    false,
  )
  { state: next_state, events: FixedArray::from_array(events) }
}

///|
#export_name("coWriteParserFinish")
pub fn co_write_parser_finish(state : CoWriteParserState) -> CoWriteStepResult {
  let (next_state, events) = drain_co_write(
    state.buffer,
    state.open,
    state.fresh,
    true,
  )
  if next_state.open {
    events.push({ event_type: "end", action: "", quote: "", text: "" })
  }
  {
    state: { buffer: "", open: false, fresh: next_state.fresh },
    events: FixedArray::from_array(events),
  }
}

///|
fn is_js_safe_integer(d : Double) -> Bool {
  if d.is_nan() || d.is_inf() {
    return false
  }
  d == d.trunc() && d >= -9007199254740991.0 && d <= 9007199254740991.0
}

///|
#export_name("parsePageCoWriteReplyJson")
pub fn parse_page_co_write_reply_json(raw_json : String) -> RawCoWriteReply? {
  if raw_json.length() == 0 {
    return None
  }
  let parsed : Result[Json, Unit] = try Ok(@json.parse(raw_json)) catch {
    _ => Err(())
  }
  let root = match parsed {
    Ok(Object(m)) => m
    _ => return None
  }
  let reply = match root.get("v") {
    Some(Object(m)) => m
    _ => return None
  }
  let turn = match reply.get("turn") {
    Some(Number(n, ..)) => if is_js_safe_integer(n) { n } else { return None }
    _ => return None
  }
  let reply_type = match reply.get("type") {
    Some(String(s)) => s
    _ => return None
  }
  if reply_type == "write" {
    let at_once = match reply.get("atOnce") {
      Some(True) => true
      _ => false
    }
    return Some({
      reply_type: "write",
      turn,
      has_at_once: at_once,
      at_once,
      has_paced_at: false,
      paced_at: 0.0,
      text: "",
      has_reason: false,
      reason: "",
    })
  }
  if reply_type == "started" {
    return Some({
      reply_type: "started",
      turn,
      has_at_once: false,
      at_once: false,
      has_paced_at: false,
      paced_at: 0.0,
      text: "",
      has_reason: false,
      reason: "",
    })
  }
  let (has_paced_at, paced_at) = match reply.get("paced") {
    Some(Object(pm)) =>
      match pm.get("at") {
        Some(Number(at_val, ..)) =>
          if is_js_safe_integer(at_val) && at_val >= 0.0 {
            (true, at_val)
          } else {
            (false, 0.0)
          }
        _ => (false, 0.0)
      }
    _ => (false, 0.0)
  }
  if reply_type == "delta" {
    let text = match reply.get("text") {
      Some(String(s)) => s
      _ => return None
    }
    return Some({
      reply_type: "delta",
      turn,
      has_at_once: false,
      at_once: false,
      has_paced_at,
      paced_at,
      text,
      has_reason: false,
      reason: "",
    })
  }
  if reply_type == "done" {
    return Some({
      reply_type: "done",
      turn,
      has_at_once: false,
      at_once: false,
      has_paced_at,
      paced_at,
      text: "",
      has_reason: false,
      reason: "",
    })
  }
  if reply_type == "failed" {
    let (has_reason, reason) = match reply.get("reason") {
      Some(String(s)) => {
        let clipped = if s.length() > 300 {
          s.unsafe_substring(start=0, end=300)
        } else {
          s
        }
        (true, clipped)
      }
      _ => (false, "")
    }
    return Some({
      reply_type: "failed",
      turn,
      has_at_once: false,
      at_once: false,
      has_paced_at,
      paced_at,
      text: "",
      has_reason,
      reason,
    })
  }
  None
}
