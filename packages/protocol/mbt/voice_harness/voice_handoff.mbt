///|
pub(all) struct MbtStreamingVoiceFinalPreview {
  kind : String
  text : String?
}

///|
let voice_final_max_length : Int = 600

///|
let voice_goodbye_max_length : Int = 80

///|
#export_name("isVoiceHandoffId")
pub fn is_voice_handoff_id(id : String) -> Bool {
  is_strict_uuid(id)
}

///|
#export_name("parseVoiceHandoffJson")
pub fn parse_voice_handoff_json(raw : String) -> String? {
  let root = match parse_sentinel_root(raw) {
    Some(v) => v
    None => return None
  }
  let obj = match as_plain_obj(root) {
    Some(m) => m
    None => return None
  }
  for k, _ in obj {
    if k != "callId" &&
      k != "voiceBlockId" &&
      k != "previousHandoffId" &&
      k != "surface" {
      return None
    }
  }
  let call_id = match obj_get(obj, "callId") {
    Some(String(s)) => if is_voice_reference(s) { s } else { return None }
    _ => return None
  }
  let voice_block_id = match obj_get(obj, "voiceBlockId") {
    Some(String(s)) => if is_voice_reference(s) { s } else { return None }
    _ => return None
  }
  let prev_handoff_id = match obj_get(obj, "previousHandoffId") {
    None => None
    Some(String(s)) => if is_voice_handoff_id(s) { Some(s) } else { return None }
    _ => return None
  }
  let surface : (String, String)? = match obj_get(obj, "surface") {
    None => None
    Some(s_json) => {
      let s_obj = match as_plain_obj(s_json) {
        Some(m) => m
        None => return None
      }
      if s_obj.length() != 2 {
        return None
      }
      let kind = match obj_get(s_obj, "kind") {
        Some(String(k)) =>
          if k == "page" || k == "channel" { k } else { return None }
        _ => return None
      }
      let id = match obj_get(s_obj, "id") {
        Some(String(v)) => if is_voice_reference(v) { v } else { return None }
        _ => return None
      }
      Some((kind, id))
    }
  }
  let buf = StringBuilder()
  buf.write_string("{\"callId\":")
  write_json_string(buf, call_id)
  buf.write_string(",\"voiceBlockId\":")
  write_json_string(buf, voice_block_id)
  match prev_handoff_id {
    Some(p) => {
      buf.write_string(",\"previousHandoffId\":")
      write_json_string(buf, p)
    }
    None => ()
  }
  match surface {
    Some((kind, id)) => {
      buf.write_string(",\"surface\":{\"kind\":")
      write_json_string(buf, kind)
      buf.write_string(",\"id\":")
      write_json_string(buf, id)
      buf.write_char('}')
    }
    None => ()
  }
  buf.write_char('}')
  Some(buf.to_string())
}

///|
#export_name("parseVoiceActionJson")
pub fn parse_voice_action_json(raw : String) -> String? {
  let root = match parse_sentinel_root(raw) {
    Some(v) => v
    None => return None
  }
  let obj = match as_plain_obj(root) {
    Some(m) => m
    None => return None
  }
  if obj.length() != 3 {
    return None
  }
  match obj_get(obj, "kind") {
    Some(String("end_call")) => ()
    _ => return None
  }
  let call_id = match obj_get(obj, "callId") {
    Some(String(s)) => if is_voice_reference(s) { s } else { return None }
    _ => return None
  }
  let handoff_id = match obj_get(obj, "handoffId") {
    Some(String(s)) => if is_voice_handoff_id(s) { s } else { return None }
    _ => return None
  }
  let buf = StringBuilder()
  buf.write_string("{\"kind\":\"end_call\",\"callId\":")
  write_json_string(buf, call_id)
  buf.write_string(",\"handoffId\":")
  write_json_string(buf, handoff_id)
  buf.write_char('}')
  Some(buf.to_string())
}

///|
fn skip_json_ws(text : String, start : Int) -> Int {
  let mut i = start
  while i < text.length() {
    let c = text.code_unit_at(i).to_int()
    if c == 32 || c == 9 || c == 10 || c == 13 {
      i = i + 1
    } else {
      break
    }
  }
  i
}

///|
fn hex_val(c : Int) -> Int {
  if c >= 0x30 && c <= 0x39 {
    c - 0x30
  } else if c >= 0x61 && c <= 0x66 {
    c - 0x61 + 10
  } else if c >= 0x41 && c <= 0x46 {
    c - 0x41 + 10
  } else {
    -1
  }
}

///|
priv enum StreamStrKind {
  Complete
  Partial
  Invalid
}

///|
priv struct StreamStrResult {
  kind : StreamStrKind
  units : Array[Int]
  next_index : Int
}

///|
fn read_streaming_json_string(text : String, start : Int) -> StreamStrResult {
  let len = text.length()
  if start >= len || text.code_unit_at(start).to_int() != 34 {
    return { kind: Invalid, units: [], next_index: start }
  }
  let mut i = start + 1
  let out : Array[Int] = []
  while i < len {
    let cu = text.code_unit_at(i).to_int()
    if cu == 34 {
      return { kind: Complete, units: out, next_index: i + 1 }
    }
    if cu == 92 {
      if i + 1 >= len {
        return { kind: Partial, units: out, next_index: len }
      }
      let esc = text.code_unit_at(i + 1).to_int()
      if esc == 34 || esc == 92 || esc == 47 {
        out.push(esc)
        i = i + 2
      } else if esc == 98 {
        out.push(8)
        i = i + 2
      } else if esc == 102 {
        out.push(12)
        i = i + 2
      } else if esc == 110 {
        out.push(10)
        i = i + 2
      } else if esc == 114 {
        out.push(13)
        i = i + 2
      } else if esc == 116 {
        out.push(9)
        i = i + 2
      } else if esc == 117 {
        if i + 6 > len {
          for k = i + 2; k < len; k = k + 1 {
            if !is_ascii_hex(text.code_unit_at(k).to_int()) {
              return { kind: Invalid, units: [], next_index: i }
            }
          }
          return { kind: Partial, units: out, next_index: len }
        }
        let h0 = hex_val(text.code_unit_at(i + 2).to_int())
        let h1 = hex_val(text.code_unit_at(i + 3).to_int())
        let h2 = hex_val(text.code_unit_at(i + 4).to_int())
        let h3 = hex_val(text.code_unit_at(i + 5).to_int())
        if h0 < 0 || h1 < 0 || h2 < 0 || h3 < 0 {
          return { kind: Invalid, units: [], next_index: i }
        }
        out.push((h0 << 12) | (h1 << 8) | (h2 << 4) | h3)
        i = i + 6
      } else {
        return { kind: Invalid, units: [], next_index: i }
      }
      continue
    }
    if cu < 0x20 {
      return { kind: Invalid, units: [], next_index: i }
    }
    out.push(cu)
    i = i + 1
  }
  { kind: Partial, units: out, next_index: len }
}

///|
fn units_to_ascii_string(units : Array[Int]) -> String? {
  let buf = StringBuilder()
  for u in units {
    if u >= 0x80 {
      return None
    }
    buf.write_char(Int::unsafe_to_char(u))
  }
  Some(buf.to_string())
}

///|
fn is_goodbye_forbidden_cp(cp : Int) -> Bool {
  // Explicit forbidden delimiters/mentions
  if cp == 0x0040 ||
    cp == 0xFF20 ||
    cp == 0x005B ||
    cp == 0x005D ||
    cp == 0x27E6 ||
    cp == 0x27E7 {
    return true
  }
  // Unicode General Category C (Cc, Cf, Cs, Co)
  if cp <= 0x001F || (cp >= 0x007F && cp <= 0x009F) {
    return true
  }
  if cp == 0x00AD ||
    (cp >= 0x0600 && cp <= 0x0605) ||
    cp == 0x061C ||
    cp == 0x06DD ||
    cp == 0x070F ||
    cp == 0x0890 ||
    cp == 0x0891 ||
    cp == 0x08E2 ||
    cp == 0x180E ||
    (cp >= 0x200B && cp <= 0x200F) ||
    (cp >= 0x202A && cp <= 0x202E) ||
    (cp >= 0x2060 && cp <= 0x206F) ||
    cp == 0xFEFF ||
    (cp >= 0xFFF9 && cp <= 0xFFFB) {
    return true
  }
  if (cp >= 0xD800 && cp <= 0xDFFF) || (cp >= 0xE000 && cp <= 0xF8FF) {
    return true
  }
  if (cp >= 0xF0000 && cp <= 0xFFFFD) || (cp >= 0x100000 && cp <= 0x10FFFD) {
    return true
  }
  if (cp >= 0xE0001 && cp <= 0xE007F) ||
    cp == 0x110BD ||
    cp == 0x110CD ||
    (cp >= 0x13430 && cp <= 0x1343F) ||
    (cp >= 0x1BCA0 && cp <= 0x1BCA3) ||
    (cp >= 0x1D173 && cp <= 0x1D17A) {
    return true
  }
  false
}

///|
fn decode_trimmed_goodbye(
  units : Array[Int],
  is_partial : Bool,
) -> (Bool, String) {
  let mut end = units.length()
  if is_partial && end > 0 {
    let last = units[end - 1]
    if last >= 0xD800 && last <= 0xDBFF {
      end = end - 1
    }
  }
  let mut start = 0
  while start < end && is_js_ws(units[start]) {
    start = start + 1
  }
  while end > start && is_js_ws(units[end - 1]) {
    end = end - 1
  }
  let trimmed_len = end - start
  if trimmed_len > voice_goodbye_max_length {
    return (false, "")
  }
  if trimmed_len == 0 {
    return (is_partial, "")
  }
  let buf = StringBuilder()
  let mut i = start
  while i < end {
    let u = units[i]
    if u >= 0xD800 && u <= 0xDBFF {
      if i + 1 < end {
        let lo = units[i + 1]
        if lo >= 0xDC00 && lo <= 0xDFFF {
          let cp = 0x10000 + ((u - 0xD800) << 10) + (lo - 0xDC00)
          if is_goodbye_forbidden_cp(cp) {
            return (false, "")
          }
          buf.write_char(Int::unsafe_to_char(cp))
          i = i + 2
          continue
        }
      }
      // Unpaired high surrogate -> \p{Cs} is forbidden
      return (false, "")
    }
    if u >= 0xDC00 && u <= 0xDFFF {
      // Unpaired low surrogate -> \p{Cs} is forbidden
      return (false, "")
    }
    if is_goodbye_forbidden_cp(u) {
      return (false, "")
    }
    buf.write_char(Int::unsafe_to_char(u))
    i = i + 1
  }
  (true, buf.to_string())
}

///|
priv enum KeyReadResult {
  Key(String, Int)
  KeyPartial
  KeyInvalid
}

///|
fn read_object_key_and_colon(
  text : String,
  start : Int,
  allowed : FixedArray[String],
  seen : Map[String, Bool],
) -> KeyReadResult {
  let key = read_streaming_json_string(text, start)
  match key.kind {
    Invalid => KeyInvalid
    Partial => {
      let partial = match units_to_ascii_string(key.units) {
        Some(s) => s
        None => return KeyInvalid
      }
      for cand in allowed {
        if !seen.contains(cand) && str_starts_with(cand, partial) {
          return KeyPartial
        }
      }
      KeyInvalid
    }
    Complete => {
      let key_str = match units_to_ascii_string(key.units) {
        Some(s) => s
        None => return KeyInvalid
      }
      let mut is_allowed = false
      for cand in allowed {
        if cand == key_str {
          is_allowed = true
          break
        }
      }
      if !is_allowed || seen.contains(key_str) {
        return KeyInvalid
      }
      seen[key_str] = true
      let mut i = skip_json_ws(text, key.next_index)
      if i >= text.length() {
        return KeyPartial
      }
      if text.code_unit_at(i).to_int() != 58 {
        return KeyInvalid
      }
      i = skip_json_ws(text, i + 1)
      if i >= text.length() {
        return KeyPartial
      }
      Key(key_str, i)
    }
  }
}

///|
priv enum AdvanceResult {
  AdvContinue(Int)
  AdvClosed(Int)
  AdvPartial
  AdvInvalid
}

///|
fn advance_object_after_value(
  text : String,
  index : Int,
  seen_count : Int,
  expected_count : Int,
) -> AdvanceResult {
  let i = skip_json_ws(text, index)
  if i >= text.length() {
    return AdvPartial
  }
  let sep = text.code_unit_at(i).to_int()
  if sep == 44 {
    if seen_count >= expected_count {
      return AdvInvalid
    }
    let next = skip_json_ws(text, i + 1)
    if next >= text.length() {
      AdvPartial
    } else {
      AdvContinue(next)
    }
  } else if sep == 125 {
    if seen_count == expected_count {
      AdvClosed(i + 1)
    } else {
      AdvInvalid
    }
  } else {
    AdvInvalid
  }
}

///|
fn is_reference_prefix(s : String) -> Bool {
  if s.length() > 128 {
    return false
  }
  for i = 0; i < s.length(); i = i + 1 {
    if !is_voice_reference_char(s.code_unit_at(i).to_int()) {
      return false
    }
  }
  true
}

///|
fn is_uuid_prefix(s : String) -> Bool {
  if s.length() > 36 {
    return false
  }
  for i = 0; i < s.length(); i = i + 1 {
    let c = s.code_unit_at(i).to_int()
    if !is_ascii_lower_hex(c) && c != 0x2D {
      return false
    }
  }
  true
}

///|
fn validate_streaming_voice_action_object(
  text : String,
  start : Int,
) -> (StreamStrKind, Int) {
  let len = text.length()
  if start >= len || text.code_unit_at(start).to_int() != 123 {
    return (Invalid, start)
  }
  let mut i = skip_json_ws(text, start + 1)
  if i >= len {
    return (Partial, i)
  }
  let action_keys : FixedArray[String] = ["kind", "callId", "handoffId"]
  let seen : Map[String, Bool] = Map([])
  while i < len {
    if text.code_unit_at(i).to_int() == 125 {
      return if seen.length() == 3 { (Complete, i + 1) } else { (Invalid, i) }
    }
    let (key, val_start) = match
      read_object_key_and_colon(text, i, action_keys, seen) {
      Key(k, vs) => (k, vs)
      KeyPartial => return (Partial, len)
      KeyInvalid => return (Invalid, len)
    }
    let val = read_streaming_json_string(text, val_start)
    match val.kind {
      Invalid => return (Invalid, val_start)
      _ => ()
    }
    let val_str = match units_to_ascii_string(val.units) {
      Some(s) => s
      None => return (Invalid, val_start)
    }
    let is_complete = match val.kind {
      Complete => true
      _ => false
    }
    if key == "kind" {
      let ok = if is_complete {
        val_str == "end_call"
      } else {
        str_starts_with("end_call", val_str)
      }
      if !ok {
        return (Invalid, val_start)
      }
    } else if key == "callId" {
      let ok = if is_complete {
        is_voice_reference(val_str)
      } else {
        is_reference_prefix(val_str)
      }
      if !ok {
        return (Invalid, val_start)
      }
    } else {
      let ok = if is_complete {
        is_voice_handoff_id(val_str)
      } else {
        is_uuid_prefix(val_str)
      }
      if !ok {
        return (Invalid, val_start)
      }
    }
    if !is_complete {
      return (Partial, val.next_index)
    }
    match advance_object_after_value(text, val.next_index, seen.length(), 3) {
      AdvContinue(next_idx) => i = next_idx
      AdvClosed(next_idx) => return (Complete, next_idx)
      AdvPartial => return (Partial, len)
      AdvInvalid => return (Invalid, len)
    }
  }
  (Partial, i)
}

///|
#export_name("projectStreamingVoiceFinalBody")
pub fn project_streaming_voice_final_body(
  body : String,
) -> MbtStreamingVoiceFinalPreview {
  let len = body.length()
  if len == 0 || len > voice_final_max_length {
    return { kind: "passthrough", text: None }
  }
  let mut i = skip_json_ws(body, 0)
  if i >= len || body.code_unit_at(i).to_int() != 123 {
    return { kind: "passthrough", text: None }
  }
  i = skip_json_ws(body, i + 1)
  if i >= len {
    return { kind: "suppressed", text: None }
  }
  let top_keys : FixedArray[String] = ["voiceAction", "goodbye"]
  let seen : Map[String, Bool] = Map([])
  let mut goodbye_text : String? = None

  let make_preview = fn(g : String?) -> MbtStreamingVoiceFinalPreview {
    match g {
      Some(t) =>
        if t.length() > 0 {
          { kind: "goodbye", text: Some(t) }
        } else {
          { kind: "suppressed", text: None }
        }
      None => { kind: "suppressed", text: None }
    }
  }
  let finish_closed = fn(
    after_idx : Int,
    g : String?,
  ) -> MbtStreamingVoiceFinalPreview {
    match g {
      Some(t) =>
        if seen.length() == 2 &&
          t.length() > 0 &&
          skip_json_ws(body, after_idx) == len {
          { kind: "goodbye", text: Some(t) }
        } else {
          { kind: "passthrough", text: None }
        }
      None => { kind: "passthrough", text: None }
    }
  }

  while i < len {
    if body.code_unit_at(i).to_int() == 125 {
      return finish_closed(i + 1, goodbye_text)
    }
    let (key, val_start) = match
      read_object_key_and_colon(body, i, top_keys, seen) {
      Key(k, vs) => (k, vs)
      KeyPartial => return make_preview(goodbye_text)
      KeyInvalid => return { kind: "passthrough", text: None }
    }
    if key == "voiceAction" {
      let (akind, next_idx) = validate_streaming_voice_action_object(
        body,
        val_start,
      )
      match akind {
        Invalid => return { kind: "passthrough", text: None }
        Partial => return make_preview(goodbye_text)
        Complete => i = next_idx
      }
    } else {
      let val = read_streaming_json_string(body, val_start)
      match val.kind {
        Invalid => return { kind: "passthrough", text: None }
        _ => ()
      }
      let is_partial = match val.kind {
        Partial => true
        _ => false
      }
      let (ok, candidate) = decode_trimmed_goodbye(val.units, is_partial)
      if !ok {
        return { kind: "passthrough", text: None }
      }
      if candidate.length() > 0 {
        goodbye_text = Some(candidate)
      }
      if is_partial {
        return make_preview(goodbye_text)
      }
      i = val.next_index
    }
    match advance_object_after_value(body, i, seen.length(), 2) {
      AdvContinue(next_idx) => i = next_idx
      AdvClosed(next_idx) => return finish_closed(next_idx, goodbye_text)
      AdvPartial => return make_preview(goodbye_text)
      AdvInvalid => return { kind: "passthrough", text: None }
    }
  }
  make_preview(goodbye_text)
}
