///|
pub(all) struct ClientDefectReportMbt {
  action : String
  name : String
  code : String?
  stack : String
}

///|
let client_defect_actions_table : FixedArray[String] = [
  "Couldn't accept the invite",
  "Couldn't add local directory",
  "Couldn't add the agent to this Space",
  "Couldn't answer the app's request",
  "Couldn't answer the connection request",
  "Couldn't apply this revision",
  "Couldn't approve the terminal sign-in",
  "Couldn't attach the file",
  "Couldn't cancel deletion",
  "Couldn't change automatic assignment",
  "Couldn't change notifications",
  "Couldn't change the GitHub account",
  "Couldn't change these secrets",
  "Couldn't change two-step verification",
  "Couldn't change who can join",
  "Couldn't change who can read this page",
  "Couldn't change who edits this page",
  "Couldn't check deletion requirements",
  "Couldn't check deletion status",
  "Couldn't check the app",
  "Couldn't check whether this app is up to date",
  "Couldn't complete the purchase",
  "Couldn't confirm the recovery",
  "Couldn't confirm the transfer",
  "Couldn't connect the app",
  "Couldn't create the Space",
  "Couldn't create the invite code",
  "Couldn't create the page",
  "Couldn't decide this request",
  "Couldn't decline the sign-in",
  "Couldn't delegate the request",
  "Couldn't delete secret",
  "Couldn't delete the account",
  "Couldn't delete the Space",
  "Couldn't delete the evaluator lineage",
  "Couldn't delete this page",
  "Couldn't delete your account",
  "Couldn't disable the agent",
  "Couldn't disconnect the app",
  "Couldn't discover local agents",
  "Couldn't hand the session to your terminal",
  "Couldn't hand this conversation to support",
  "Couldn't import workspace",
  "Couldn't install xMatrix update",
  "Couldn't issue the Pro code",
  "Couldn't join this Space",
  "Couldn't leave the Space",
  "Couldn't link the room",
  "Couldn't start Codex Voice",
  "Couldn't load Codex voices",
  "Couldn't load App Store products",
  "Couldn't load Automations",
  "Couldn't load GitHub accounts",
  "Couldn't load Google Play subscriptions",
  "Couldn't load app actions",
  "Couldn't load app connections",
  "Couldn't load apps",
  "Couldn't load channels",
  "Couldn't load earlier messages",
  "Couldn't load launch targets",
  "Couldn't load messages",
  "Couldn't load platform data",
  "Couldn't load registered locations",
  "Couldn't load routing decisions",
  "Couldn't load secrets",
  "Couldn't load the agent list",
  "Couldn't load the credentials",
  "Couldn't load this access request",
  "Couldn't load this agent",
  "Couldn't load this file",
  "Couldn't load this secret request",
  "Couldn't load transfer proposals",
  "Couldn't load your Spaces",
  "Couldn't load your workspace",
  "Couldn't move this Space to pages",
  "Couldn't move this page",
  "Couldn't name this machine",
  "Couldn't open the thread",
  "Couldn't open this channel link",
  "Couldn't open this invite",
  "Couldn't open this page link",
  "Couldn't prepare a setup command",
  "Couldn't prepare the message",
  "Couldn't propose the move",
  "Couldn't read the app's request",
  "Couldn't read the settings on this card",
  "Couldn't read this machine's name",
  "Couldn't read this support handoff",
  "Couldn't read your daemon logs",
  "Couldn't record your decision",
  "Couldn't redeem the Pro code",
  "Couldn't refresh the local daemon session",
  "Couldn't remove local directory",
  "Couldn't remove the Machine",
  "Couldn't remove the app",
  "Couldn't remove your photo",
  "Couldn't rename the Machine",
  "Couldn't rename the Space",
  "Couldn't rename the channel",
  "Couldn't rename the page",
  "Couldn't request the sign-in",
  "Couldn't request the sign-out",
  "Couldn't request the summary",
  "Couldn't restart the Agent",
  "Couldn't restore the Space",
  "Couldn't restore the purchase",
  "Couldn't run it again",
  "Couldn't run the Automation",
  "Couldn't save secret",
  "Couldn't save setup status",
  "Couldn't save the app settings",
  "Couldn't save the credentials",
  "Couldn't save the harness switch",
  "Couldn't save the secret",
  "Couldn't save the setting",
  "Couldn't send that to the machine",
  "Couldn't send the answer to the person",
  "Couldn't send the invite",
  "Couldn't send the message",
  "Couldn't send the question",
  "Couldn't send the request to the Agent",
  "Couldn't send your answer",
  "Couldn't share this page",
  "Couldn't show this screen",
  "Couldn't sign in to the service",
  "Couldn't sign you in",
  "Couldn't start drafting pages",
  "Couldn't start the Agent",
  "Couldn't start the conversation",
  "Couldn't stop sharing this page",
  "Couldn't stop the Agent",
  "Couldn't switch environments",
  "Couldn't take the request back",
  "Couldn't undo the Agent's change",
  "Couldn't update member permissions",
  "Couldn't update the Automation",
  "Couldn't update the agent",
  "Couldn't update the member",
  "Couldn't update the message",
  "Couldn't update your photo",
  "Couldn't update your profile",
  "Couldn't upload the file",
  "Couldn't use that folder",
  "Couldn't withdraw support access",
  "That didn't work",
]

///|
let client_defect_actions_set : Map[String, Bool] = build_client_defect_actions_set()

///|
fn build_client_defect_actions_set() -> Map[String, Bool] {
  let set : Map[String, Bool] = Map([])
  for i = 0; i < client_defect_actions_table.length(); i = i + 1 {
    set.set(client_defect_actions_table[i], true)
  }
  set
}

///|
#export_name("clientDefectAction")
pub fn client_defect_action(value : String) -> String? {
  if client_defect_actions_set.contains(value) {
    Some(value)
  } else {
    None
  }
}

///|
fn is_diag_code(s : String) -> Bool {
  let len = s.length()
  if len == 0 || len > 64 {
    return false
  }
  for i = 0; i < len; i = i + 1 {
    let c = s.code_unit_at(i).to_int()
    if !(is_ascii_lower(c) || is_ascii_digit(c) || c == 0x5F || c == 0x2D) {
      return false
    }
  }
  true
}

///|
fn is_diag_error_class(s : String) -> Bool {
  let len = s.length()
  if len == 0 || len > 80 {
    return false
  }
  let c0 = s.code_unit_at(0).to_int()
  if !(is_ascii_alpha(c0) || c0 == 0x5F || c0 == 0x24) {
    return false
  }
  for i = 1; i < len; i = i + 1 {
    let c = s.code_unit_at(i).to_int()
    if !(is_ascii_alnum(c) || c == 0x5F || c == 0x24 || c == 0x2E) {
      return false
    }
  }
  true
}

///|
fn is_frame_name_char(c : Int) -> Bool {
  is_ascii_alnum(c) ||
  c == 0x5F ||
  c == 0x24 ||
  c == 0x2E ||
  c == 0x3C ||
  c == 0x3E ||
  c == 0x5B ||
  c == 0x5D ||
  c == 0x2F ||
  c == 0x2A ||
  c == 0x40 ||
  c == 0x2D
}

///|
fn is_valid_frame_name(s : String, start : Int, end : Int) -> Bool {
  let mut pos = start
  let mut seg1 = 0
  while pos < end && is_frame_name_char(s.code_unit_at(pos).to_int()) {
    seg1 = seg1 + 1
    pos = pos + 1
  }
  if seg1 < 1 || seg1 > 120 {
    return false
  }
  if pos == end {
    return true
  }
  if s.code_unit_at(pos).to_int() != 0x20 {
    return false
  }
  pos = pos + 1
  let mut seg2 = 0
  while pos < end && is_frame_name_char(s.code_unit_at(pos).to_int()) {
    seg2 = seg2 + 1
    pos = pos + 1
  }
  seg2 >= 1 && seg2 <= 120 && pos == end
}

///|
fn is_frame_loc_forbidden(c : Int) -> Bool {
  is_js_ws(c) ||
  c == 0x22 ||
  c == 0x27 ||
  c == 0x60 ||
  c == 0x3C ||
  c == 0x3E ||
  c == 0x28 ||
  c == 0x29 ||
  c == 0x3F ||
  c == 0x23
}

///|
fn is_valid_frame_location(s : String, start : Int, end : Int) -> Bool {
  let loc = slice_str(s, start, end)
  if loc == "<unknown>" || loc == "<anonymous>" || loc == "native" {
    return true
  }
  // [a-z][a-z0-9+.-]*://[^\s"'`<>()?#]{1,400}
  if start >= end || !is_ascii_lower(s.code_unit_at(start).to_int()) {
    return false
  }
  let mut pos = start + 1
  while pos < end {
    let c = s.code_unit_at(pos).to_int()
    if is_ascii_lower(c) ||
      is_ascii_digit(c) ||
      c == 0x2B ||
      c == 0x2E ||
      c == 0x2D {
      pos = pos + 1
    } else {
      break
    }
  }
  if pos + 3 > end ||
    s.code_unit_at(pos).to_int() != 0x3A ||
    s.code_unit_at(pos + 1).to_int() != 0x2F ||
    s.code_unit_at(pos + 2).to_int() != 0x2F {
    return false
  }
  pos = pos + 3
  let mut cp_count = 0
  while pos < end {
    let c = s.code_unit_at(pos).to_int()
    if is_frame_loc_forbidden(c) {
      return false
    }
    if c >= 0xD800 && c <= 0xDBFF && pos + 1 < end {
      let lo = s.code_unit_at(pos + 1).to_int()
      if lo >= 0xDC00 && lo <= 0xDFFF {
        pos = pos + 2
        cp_count = cp_count + 1
        continue
      }
    }
    pos = pos + 1
    cp_count = cp_count + 1
  }
  cp_count >= 1 && cp_count <= 400
}

///|
fn is_valid_stack_frame(line : String) -> Bool {
  let len = line.length()
  if !line.has_prefix("    at ") || len < 14 {
    return false
  }
  if line.code_unit_at(len - 1).to_int() != 0x29 {
    return false
  }
  // Parse trailing :digits:digits before closing ')'
  let mut pos = len - 1
  let col_end = pos
  while pos > 7 && is_ascii_digit(line.code_unit_at(pos - 1).to_int()) {
    pos = pos - 1
  }
  let col_len = col_end - pos
  if col_len < 1 || col_len > 9 || pos <= 7 ||
    line.code_unit_at(pos - 1).to_int() != 0x3A {
    return false
  }
  pos = pos - 1
  let line_end = pos
  while pos > 7 && is_ascii_digit(line.code_unit_at(pos - 1).to_int()) {
    pos = pos - 1
  }
  let line_len = line_end - pos
  if line_len < 1 || line_len > 9 || pos <= 7 ||
    line.code_unit_at(pos - 1).to_int() != 0x3A {
    return false
  }
  let loc_end = pos - 1
  // Find " (" separating frame name from location
  let mut open_paren = -1
  for i = 7; i + 1 < loc_end; i = i + 1 {
    if line.code_unit_at(i).to_int() == 0x20 &&
      line.code_unit_at(i + 1).to_int() == 0x28 {
      open_paren = i
      break
    }
  }
  if open_paren < 0 {
    return false
  }
  is_valid_frame_name(line, 7, open_paren) &&
  is_valid_frame_location(line, open_paren + 2, loc_end)
}

///|
fn is_valid_defect_stack(stack : String) -> Bool {
  if stack.length() == 0 {
    return true
  }
  let len = stack.length()
  let mut count = 0
  let mut start = 0
  for i = 0; i <= len; i = i + 1 {
    if i == len || stack.code_unit_at(i).to_int() == 0x0A {
      count = count + 1
      if count > 15 {
        return false
      }
      if !is_valid_stack_frame(slice_str(stack, start, i)) {
        return false
      }
      start = i + 1
    }
  }
  true
}

///|
#export_name("parseClientDefectReportJson")
pub fn parse_client_defect_report_json(raw : String) -> ClientDefectReportMbt? {
  let root = match unwrap_sentinel_envelope(raw) {
    Some(v) => v
    None => return None
  }
  let map = match is_plain_json_object(root) {
    Some(m) => m
    None => return None
  }
  let mut valid_keys = true
  map.each(fn(k, _v) {
    if k != "action" && k != "name" && k != "code" && k != "stack" {
      valid_keys = false
    }
  })
  if !valid_keys {
    return None
  }
  let action = match map.get("action") {
    Some(String(s)) =>
      match client_defect_action(s) {
        Some(valid) => valid
        None => return None
      }
    _ => return None
  }
  let name = match map.get("name") {
    Some(String(s)) => if is_diag_error_class(s) { s } else { return None }
    _ => return None
  }
  let code : String? = match map.get("code") {
    None => None
    Some(v) =>
      if is_undefined_sentinel(v) {
        None
      } else {
        match v {
          String(s) => if is_diag_code(s) { Some(s) } else { return None }
          _ => return None
        }
      }
  }
  let stack = match map.get("stack") {
    Some(String(s)) => if is_valid_defect_stack(s) { s } else { return None }
    _ => return None
  }
  Some({ action, name, code, stack })
}
