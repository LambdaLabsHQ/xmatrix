///| Working cursor action formatting, opaque UUID filtering, vendor-preferred
/// ink color assignment, raw-Markdown-to-rendered HAST range alignment,
/// offscreen actor attribution, and collision-free horizontal layout for `@xmatrix/web`.

///|
pub(all) struct MbtCursorColorInput {
  actorKey : String
  isAgent : Bool
  isActive : Bool
  since : Double
  resolvedName : String
  actorName : String
  actorId : String
}

///|
pub(all) struct MbtCursorColorEntry {
  actorKey : String
  color : String
}

///|
pub(all) struct MbtInkRange {
  start : Int
  end : Int
}

///|
pub(all) struct MbtOffscreenActorInput {
  isEdited : Bool
  own : Bool
  senderKind : String
  senderId : String
  senderInstanceId : String
  author : String
  hasEditedBy : Bool
  editedByKind : String
  editedByUserId : String
  editedByIdentityId : String
  editedByInstanceId : String
  editedByLabel : String
  editedByAgentName : String
  currentUserIdentityId : String
}

///|
pub(all) struct MbtResolvedOffscreenActor {
  actorKey : String
  actorKind : String
  actorId : String
  name : String
  keepRowFace : Bool
}

///|
pub(all) struct MbtLayoutCursorEntry {
  key : String
  width : Double
  desiredX : Double
  priority : Int
}

///|
pub(all) struct MbtLayoutCursorOffset {
  key : String
  x : Int
}

///|
pub(all) struct MbtLayoutCursorResult {
  positioned : Bool
  offsets : FixedArray[MbtLayoutCursorOffset]
}

///|
pub(all) struct MbtOffscreenSortEntry {
  index : Int
  priority : Int
  since : Double
  actorKey : String
}

///|
pub(all) struct MbtEvictionReconcileResult {
  changed : Bool
  evictedIds : FixedArray[String]
}

///|
let working_cursor_palette : FixedArray[String] = [
  "#d46a3c", "#2563eb", "#059669", "#7c3aed", "#db2777", "#0891b2", "#d97706", "#e11d48",
]

///|
fn is_hex_digit_cu(c : UInt16) -> Bool {
  (c >= 48 && c <= 57) || (c >= 65 && c <= 70) || (c >= 97 && c <= 102)
}

///|
fn is_word_char_cu(c : UInt16) -> Bool {
  (c >= 48 && c <= 57) ||
  (c >= 65 && c <= 90) ||
  (c >= 97 && c <= 122) ||
  c == 95
}

///|
fn strip_leading_at_and_trim(value : String) -> String {
  let trimmed = trim_str(value)
  let len = trimmed.length()
  let mut i = 0
  while i < len && trimmed.code_unit_at(i) == 64 {
    i += 1
  }
  if i == 0 {
    trimmed
  } else {
    trimmed.unsafe_substring(start=i, end=len)
  }
}

///|
fn strip_user_prefix(value : String) -> String {
  if str_starts_with(value, "user:") {
    value.unsafe_substring(start=5, end=value.length())
  } else {
    value
  }
}

///|
fn has_prefix_word_ci(lower : String, prefix : String) -> Bool {
  let plen = prefix.length()
  if lower.length() < plen || !str_starts_with(lower, prefix) {
    return false
  }
  if lower.length() == plen {
    return true
  }
  !is_word_char_cu(lower.code_unit_at(plen))
}

///|
fn is_hex_run(s : String, start : Int, count : Int) -> Bool {
  if start + count > s.length() {
    return false
  }
  for i in 0..<count {
    if !is_hex_digit_cu(s.code_unit_at(start + i)) {
      return false
    }
  }
  true
}

///|
fn is_valid_opaque_tail(s : String, pos : Int) -> Bool {
  let len = s.length()
  if pos == len {
    return true
  }
  if s.code_unit_at(pos) != 58 || pos + 1 >= len {
    return false
  }
  for i in (pos + 1)..<len {
    if is_trace_ws(s.code_unit_at(i)) {
      return false
    }
  }
  true
}

///|
#export_name("wcIsWaitingOnViewer")
pub fn wc_is_waiting_on_viewer(
  verb : String,
  waiting_kind : String,
  waiting_id : String,
  current_user_id : String,
) -> Bool {
  if verb != "waiting" || waiting_kind != "user" {
    return false
  }
  if waiting_id.length() == 0 {
    return true
  }
  current_user_id.length() > 0 && waiting_id == current_user_id
}

///|
#export_name("wcFormatAction")
pub fn wc_format_action(
  verb : String,
  object_text : String,
  waiting_kind : String,
  waiting_id : String,
  current_user_id : String,
) -> String {
  let obj = trim_str(object_text)
  let has_obj = obj.length() > 0
  match verb {
    "editing" => if has_obj { "正在改 · " + obj } else { "正在改" }
    "writing" => if has_obj { "正在写 · " + obj } else { "正在写" }
    "tool" => if has_obj { obj } else { "运行工具" }
    "thinking" => "思考中"
    "reading" => if has_obj { "在看 · " + obj } else { "在看" }
    "waiting" =>
      if wc_is_waiting_on_viewer(verb, waiting_kind, waiting_id, current_user_id) {
        if has_obj { "在等你 · " + obj } else { "在等你" }
      } else if waiting_kind == "ci" {
        if has_obj { "在等 " + obj } else { "在等 CI" }
      } else if waiting_kind == "agent" {
        if has_obj { "在等 " + obj } else { "在等同伴" }
      } else if waiting_kind == "user" {
        if has_obj { "在等他人 · " + obj } else { "在等他人" }
      } else if has_obj {
        "在等 " + obj
      } else {
        "等待中"
      }
    "idle" => "空闲"
    _ => if has_obj { "在干活 · " + obj } else { "在干活" }
  }
}

///|
#export_name("wcIsOpaqueActorId")
pub fn wc_is_opaque_actor_id(value : String) -> Bool {
  let trimmed = strip_leading_at_and_trim(value)
  if trimmed.length() == 0 {
    return true
  }
  let lower = to_lower_ascii(trimmed)
  let start = if str_starts_with(lower, "agent:") {
    6
  } else if str_starts_with(lower, "user:") {
    5
  } else {
    0
  }
  // 8-4-4-4-12 UUID (36 chars)
  if start + 36 <= lower.length() &&
    is_hex_run(lower, start, 8) &&
    lower.code_unit_at(start + 8) == 45 &&
    is_hex_run(lower, start + 9, 4) &&
    lower.code_unit_at(start + 13) == 45 &&
    is_hex_run(lower, start + 14, 4) &&
    lower.code_unit_at(start + 18) == 45 &&
    is_hex_run(lower, start + 19, 4) &&
    lower.code_unit_at(start + 23) == 45 &&
    is_hex_run(lower, start + 24, 12) &&
    is_valid_opaque_tail(lower, start + 36) {
    return true
  }
  // 32-char compact hex UUID
  if start + 32 <= lower.length() &&
    is_hex_run(lower, start, 32) &&
    is_valid_opaque_tail(lower, start + 32) {
    return true
  }
  false
}

///|
#export_name("wcCleanActorName")
pub fn wc_clean_actor_name(value : String) -> String? {
  let cleaned = strip_leading_at_and_trim(value)
  if cleaned.length() > 0 && !wc_is_opaque_actor_id(cleaned) {
    Some(cleaned)
  } else {
    None
  }
}

///|
#export_name("wcResolveActorDisplayName")
pub fn wc_resolve_actor_display_name(
  resolved_name : String,
  actor_name : String,
  actor_id : String,
  is_user : Bool,
) -> String {
  match wc_clean_actor_name(resolved_name) {
    Some(s) => return s
    None => ()
  }
  match wc_clean_actor_name(actor_name) {
    Some(s) => return s
    None => ()
  }
  match wc_clean_actor_name(actor_id) {
    Some(s) => return s
    None => ()
  }
  if is_user { "Member" } else { "Agent" }
}

///|
fn preferred_working_cursor_slot(actor_key : String, actor_name : String) -> Int {
  let clean = to_lower_ascii(strip_leading_at_and_trim(actor_name))
  if has_prefix_word_ci(clean, "claude") {
    return 0
  }
  if has_prefix_word_ci(clean, "codex") ||
    has_prefix_word_ci(clean, "antigravity") {
    return 1
  }
  if has_prefix_word_ci(clean, "cursor") {
    return 2
  }
  if has_prefix_word_ci(clean, "gemini") {
    return 3
  }
  if has_prefix_word_ci(clean, "grok") {
    return 4
  }
  let mut hash : UInt = 0
  let len = actor_key.length()
  for i in 0..<len {
    hash = hash * 31U + actor_key.code_unit_at(i).to_uint()
  }
  (hash % working_cursor_palette.length().reinterpret_as_uint()).reinterpret_as_int()
}

///|
#export_name("wcResolveCursorColor")
pub fn wc_resolve_cursor_color(
  actor_key : String,
  actor_name : String,
) -> String {
  working_cursor_palette[preferred_working_cursor_slot(actor_key, actor_name)]
}

///|
#export_name("wcAssignCursorColors")
pub fn wc_assign_cursor_colors(
  records : FixedArray[MbtCursorColorInput],
) -> FixedArray[MbtCursorColorEntry] {
  let by_actor : Map[String, MbtCursorColorInput] = Map([])
  let keys : Array[String] = []
  for rec in records {
    if !rec.isActive && !rec.isAgent {
      continue
    }
    match by_actor.get(rec.actorKey) {
      Some(prev) =>
        if rec.since < prev.since {
          by_actor[rec.actorKey] = rec
        }
      None => {
        by_actor[rec.actorKey] = rec
        keys.push(rec.actorKey)
      }
    }
  }
  let ordered : Array[MbtCursorColorInput] = []
  for k in keys {
    match by_actor.get(k) {
      Some(v) => ordered.push(v)
      None => ()
    }
  }
  ordered.sort_by(fn(a, b) {
    if a.since < b.since {
      -1
    } else if a.since > b.since {
      1
    } else {
      lex_compare(a.actorKey, b.actorKey)
    }
  })
  let used : FixedArray[Bool] = FixedArray::make(
    working_cursor_palette.length(),
    false,
  )
  let out : Array[MbtCursorColorEntry] = []
  let palette_len = working_cursor_palette.length()
  for rec in ordered {
    let display = wc_resolve_actor_display_name(
      rec.resolvedName,
      rec.actorName,
      rec.actorId,
      !rec.isAgent,
    )
    let pref = preferred_working_cursor_slot(rec.actorKey, display)
    let mut chosen = pref
    for offset in 0..<palette_len {
      let cand = (pref + offset) % palette_len
      if !used[cand] {
        chosen = cand
        break
      }
    }
    used[chosen] = true
    out.push({ actorKey: rec.actorKey, color: working_cursor_palette[chosen] })
  }
  FixedArray::from_array(out)
}

///|
fn is_markdown_escapable(c : UInt16) -> Bool {
  match c {
    92
    | 96
    | 42
    | 95
    | 123
    | 125
    | 91
    | 93
    | 40
    | 41
    | 35
    | 43
    | 45
    | 46
    | 33
    | 126
    | 124
    | 60
    | 62 => true
    _ => false
  }
}

///|
fn skip_hws(s : String, start : Int) -> Int {
  let len = s.length()
  let mut i = start
  while i < len {
    let c = s.code_unit_at(i)
    if c == 32 || c == 9 {
      i += 1
    } else {
      break
    }
  }
  i
}

///|
/// Matches `^([ \t]*)(`{3,}|~{3,})[^\n]*(?:\n|$)` at `start`.
/// Returns `(fence_char, fence_len, end_idx)` or `(0, 0, -1)`.
fn match_code_fence_open(s : String, start : Int) -> (UInt16, Int, Int) {
  let len = s.length()
  let pos = skip_hws(s, start)
  if pos >= len {
    return (0, 0, -1)
  }
  let ch = s.code_unit_at(pos)
  if ch != 96 && ch != 126 {
    return (0, 0, -1)
  }
  let mut end_fence = pos
  while end_fence < len && s.code_unit_at(end_fence) == ch {
    end_fence += 1
  }
  let flen = end_fence - pos
  if flen < 3 {
    return (0, 0, -1)
  }
  let mut end_line = end_fence
  while end_line < len && s.code_unit_at(end_line) != 10 {
    end_line += 1
  }
  if end_line < len && s.code_unit_at(end_line) == 10 {
    end_line += 1
  }
  (ch, flen, end_line)
}

///|
/// Matches `^[ \t]*(`{3,}|~{3,})[ \t]*(?:\n|$)` at `start`.
fn match_code_fence_close(
  s : String,
  start : Int,
  fence_char : UInt16,
  fence_len : Int,
) -> Int {
  let len = s.length()
  let pos = skip_hws(s, start)
  if pos >= len || s.code_unit_at(pos) != fence_char {
    return -1
  }
  let mut end_fence = pos
  while end_fence < len && s.code_unit_at(end_fence) == fence_char {
    end_fence += 1
  }
  if end_fence - pos < fence_len {
    return -1
  }
  let after_ws = skip_hws(s, end_fence)
  if after_ws == len {
    return after_ws
  }
  if s.code_unit_at(after_ws) == 10 {
    return after_ws + 1
  }
  -1
}

///|
/// Matches `^[ \t]*#{1,6}[ \t]+` at `start`.
fn match_heading_prefix(s : String, start : Int) -> Int {
  let len = s.length()
  let pos = skip_hws(s, start)
  let mut hashes = pos
  while hashes < len && s.code_unit_at(hashes) == 35 {
    hashes += 1
  }
  let count = hashes - pos
  if count < 1 || count > 6 {
    return -1
  }
  let after_ws = skip_hws(s, hashes)
  if after_ws > hashes {
    after_ws
  } else {
    -1
  }
}

///|
/// Matches `^[ \t]*(?:>[ \t]*|(?:[-*+]|\d+[.)])[ \t]+(?:\[[ xX]\][ \t]+)?)` at `start`.
fn match_container_prefix(s : String, start : Int) -> Int {
  let len = s.length()
  let pos = skip_hws(s, start)
  if pos >= len {
    return -1
  }
  let c = s.code_unit_at(pos)
  if c == 62 {
    return skip_hws(s, pos + 1)
  }
  let after_marker = if c == 45 || c == 42 || c == 43 {
    pos + 1
  } else if c >= 48 && c <= 57 {
    let mut d = pos
    while d < len && s.code_unit_at(d) >= 48 && s.code_unit_at(d) <= 57 {
      d += 1
    }
    if d < len && (s.code_unit_at(d) == 46 || s.code_unit_at(d) == 41) {
      d + 1
    } else {
      return -1
    }
  } else {
    return -1
  }
  let after_ws = skip_hws(s, after_marker)
  if after_ws == after_marker {
    return -1
  }
  // Optional task checkbox: `\[[ xX]\][ \t]+`
  if after_ws + 3 <= len &&
    s.code_unit_at(after_ws) == 91 &&
    (
      s.code_unit_at(after_ws + 1) == 32 ||
      s.code_unit_at(after_ws + 1) == 120 ||
      s.code_unit_at(after_ws + 1) == 88
    ) &&
    s.code_unit_at(after_ws + 2) == 93 {
    let after_cb = skip_hws(s, after_ws + 3)
    if after_cb > after_ws + 3 {
      return after_cb
    }
  }
  after_ws
}

///|
fn skip_markdown_link_dest_forward(
  raw : String,
  idx : Int,
  limit : Int,
) -> Int {
  let len = raw.length()
  if idx + 1 >= len ||
    raw.code_unit_at(idx) != 93 ||
    raw.code_unit_at(idx + 1) != 40 {
    return -1
  }
  let mut pos = idx + 2
  let mut depth = 1
  while pos < len && depth > 0 {
    let ch = raw.code_unit_at(pos)
    if ch == 92 && pos + 1 < len {
      pos += 2
      continue
    }
    if ch == 10 {
      return -1
    }
    if ch == 40 {
      depth += 1
    } else if ch == 41 {
      depth -= 1
    }
    pos += 1
  }
  if depth != 0 {
    return -1
  }
  if pos <= limit { pos } else { limit }
}

///|
fn skip_markdown_link_dest_backward(
  raw : String,
  idx : Int,
  floor : Int,
) -> Int {
  if idx < 2 || raw.code_unit_at(idx) != 41 {
    return -1
  }
  let mut pos = idx - 1
  let mut depth = 1
  while pos >= floor && depth > 0 {
    let ch = raw.code_unit_at(pos)
    if ch == 10 {
      return -1
    }
    if ch == 41 {
      depth += 1
    } else if ch == 40 {
      depth -= 1
    }
    pos -= 1
  }
  if depth != 0 || pos < floor || raw.code_unit_at(pos) != 93 {
    return -1
  }
  pos - 1
}

///|
#export_name("wcMapRawRangeToRendered")
pub fn wc_map_raw_range_to_rendered(
  raw_text : String,
  rendered_text : String,
  raw_start : Int,
  raw_end : Int,
) -> MbtInkRange {
  let raw_len = raw_text.length()
  let ren_len = rendered_text.length()
  if raw_start <= 0 && raw_end >= raw_len {
    return { start: 0, end: ren_len }
  }
  let mut r = 0
  let mut v = 0
  let mut line_start = true
  let mut fence_char : UInt16 = 0
  let mut fence_len = 0
  let mut inline_code_ticks = 0
  let clamped_start = if raw_start < 0 {
    0
  } else if raw_start > raw_len {
    raw_len
  } else {
    raw_start
  }
  while r < clamped_start && v < ren_len {
    if line_start && inline_code_ticks == 0 {
      if fence_len > 0 {
        let next_r = match_code_fence_close(raw_text, r, fence_char, fence_len)
        if next_r >= 0 {
          if next_r > clamped_start {
            break
          }
          r = next_r
          fence_char = 0
          fence_len = 0
          line_start = true
          continue
        }
      } else {
        let (fch, flen, fend) = match_code_fence_open(raw_text, r)
        if fend >= 0 {
          if fend > clamped_start {
            break
          }
          r = fend
          fence_char = fch
          fence_len = flen
          line_start = true
          continue
        }
        let hend = match_heading_prefix(raw_text, r)
        if hend >= 0 {
          if hend > clamped_start {
            break
          }
          r = hend
          line_start = false
          continue
        }
        let cend = match_container_prefix(raw_text, r)
        if cend >= 0 {
          if cend > clamped_start {
            break
          }
          r = cend
          continue
        }
      }
    }
    let rc = raw_text.code_unit_at(r)
    if fence_len == 0 {
      if rc == 96 {
        let mut tick_end = r
        while tick_end < raw_len && raw_text.code_unit_at(tick_end) == 96 {
          tick_end += 1
        }
        let tick_count = tick_end - r
        if inline_code_ticks == 0 {
          inline_code_ticks = tick_count
          r = if tick_end < clamped_start { tick_end } else { clamped_start }
          line_start = false
          continue
        }
        if tick_count == inline_code_ticks {
          inline_code_ticks = 0
          r = if tick_end < clamped_start { tick_end } else { clamped_start }
          line_start = false
          continue
        }
      }
      if inline_code_ticks == 0 {
        if rc == 92 &&
          r + 1 < clamped_start &&
          is_markdown_escapable(raw_text.code_unit_at(r + 1)) {
          r += 1
          line_start = false
          continue
        }
        if rc == 93 {
          let after_link = skip_markdown_link_dest_forward(
            raw_text, r, clamped_start,
          )
          if after_link >= 0 {
            r = after_link
            line_start = false
            continue
          }
        }
      }
    }
    if rc == rendered_text.code_unit_at(v) {
      r += 1
      v += 1
      line_start = rc == 10
    } else if rendered_text.code_unit_at(v) == 10 && rc != 10 {
      v += 1
    } else {
      r += 1
      line_start = rc == 10
    }
  }
  let start = v
  let clamped_end = if raw_end < clamped_start {
    clamped_start
  } else if raw_end > raw_len {
    raw_len
  } else {
    raw_end
  }
  if clamped_end >= raw_len {
    return { start, end: ren_len }
  }
  let mut rb = raw_len - 1
  let mut vb = ren_len - 1
  while rb >= clamped_end && vb >= start {
    let rbc = raw_text.code_unit_at(rb)
    if rbc == 41 {
      let before_link = skip_markdown_link_dest_backward(
        raw_text, rb, clamped_end,
      )
      if before_link >= clamped_end - 1 {
        rb = before_link
        continue
      }
    }
    if rbc == rendered_text.code_unit_at(vb) {
      rb -= 1
      vb -= 1
    } else if rendered_text.code_unit_at(vb) == 10 && rbc != 10 {
      vb -= 1
    } else {
      rb -= 1
    }
  }
  let end = if vb + 1 > start { vb + 1 } else { start }
  { start, end }
}

///|
#export_name("wcFormatElapsed")
pub fn wc_format_elapsed(since : Double, now : Double) -> String {
  let diff_sec = ((now - since) / 1000.0).floor().to_int()
  let total_seconds = if diff_sec > 0 { diff_sec } else { 0 }
  if total_seconds < 60 {
    return total_seconds.to_string() + "s"
  }
  let total_minutes = total_seconds / 60
  let seconds = total_seconds % 60
  if total_minutes < 60 {
    return if seconds > 0 {
      total_minutes.to_string() + "m " + seconds.to_string() + "s"
    } else {
      total_minutes.to_string() + "m"
    }
  }
  let hours = total_minutes / 60
  let minutes = total_minutes % 60
  if minutes > 0 {
    hours.to_string() + "h " + minutes.to_string() + "m"
  } else {
    hours.to_string() + "h"
  }
}

///|
#export_name("wcResolveRecentOffscreenActor")
pub fn wc_resolve_recent_offscreen_actor(
  input : MbtOffscreenActorInput,
) -> MbtResolvedOffscreenActor? {
  let viewer_user_id = strip_user_prefix(input.currentUserIdentityId)
  if input.isEdited && input.hasEditedBy {
    if input.editedByKind == "agent" {
      let actor_id = trim_str(
        first_non_empty([
          input.editedByInstanceId,
          input.editedByIdentityId,
          input.editedByAgentName,
          input.editedByLabel,
          input.senderInstanceId,
          input.senderId,
          input.author,
        ]),
      )
      if actor_id.length() == 0 {
        return None
      }
      let name = trim_str(
        first_non_empty([
          input.editedByLabel,
          input.editedByAgentName,
          input.author,
          "Agent",
        ]),
      )
      let same_author = input.senderKind == "agent" &&
        (input.senderInstanceId == actor_id || input.senderId == actor_id)
      return Some({
        actorKey: "agent:" + actor_id,
        actorKind: "agent",
        actorId: actor_id,
        name,
        keepRowFace: same_author,
      })
    }
    if input.editedByKind == "user" {
      let editor_raw = first_non_empty([
        input.editedByUserId,
        input.editedByIdentityId,
      ])
      let editor_id = trim_str(strip_user_prefix(editor_raw))
      if editor_id.length() > 0 &&
        viewer_user_id.length() > 0 &&
        editor_id == viewer_user_id {
        return None
      }
      let actor_id = first_non_empty([
        editor_id,
        trim_str(input.editedByLabel),
        input.author,
      ])
      if actor_id.length() == 0 {
        return None
      }
      let name = trim_str(
        first_non_empty([input.editedByLabel, input.author, "Member"]),
      )
      let same_author = input.senderKind == "user" &&
        strip_user_prefix(input.senderId) == actor_id
      return Some({
        actorKey: "user:" + actor_id,
        actorKind: "user",
        actorId: actor_id,
        name,
        keepRowFace: same_author,
      })
    }
  }
  if input.own {
    return None
  }
  if input.senderKind != "user" && input.senderKind != "agent" {
    return None
  }
  if input.senderKind == "user" {
    let sender_id = strip_user_prefix(input.senderId)
    if sender_id.length() > 0 &&
      viewer_user_id.length() > 0 &&
      sender_id == viewer_user_id {
      return None
    }
  }
  let actor_id = if input.senderKind == "agent" {
    first_non_empty([input.senderInstanceId, input.senderId, input.author])
  } else {
    first_non_empty([strip_user_prefix(input.senderId), input.author])
  }
  if actor_id.length() == 0 {
    return None
  }
  Some({
    actorKey: input.senderKind + ":" + actor_id,
    actorKind: input.senderKind,
    actorId: actor_id,
    name: input.author,
    keepRowFace: true,
  })
}

///|
priv struct MutableLayoutEntry {
  key : String
  width : Double
  desiredX : Double
  priority : Int
  mut x : Double
}

///|
#export_name("wcLayoutOffscreenCursorOffsets")
pub fn wc_layout_offscreen_cursor_offsets(
  entries : FixedArray[MbtLayoutCursorEntry],
  available_width : Double,
  gap : Double,
) -> MbtLayoutCursorResult {
  let n = entries.length()
  if n == 0 {
    return { positioned: true, offsets: FixedArray::from_array([]) }
  }
  let mut total_needed = gap * (n - 1).to_double()
  for e in entries {
    total_needed += e.width
  }
  if available_width <= 0.0 || total_needed > available_width {
    return { positioned: false, offsets: FixedArray::from_array([]) }
  }
  let items : Array[MutableLayoutEntry] = []
  for e in entries {
    items.push({
      key: e.key,
      width: e.width,
      desiredX: e.desiredX,
      priority: e.priority,
      x: e.desiredX,
    })
  }
  items.sort_by(fn(a, b) {
    if a.desiredX < b.desiredX {
      -1
    } else if a.desiredX > b.desiredX {
      1
    } else {
      a.priority.compare(b.priority)
    }
  })
  // Pass 1: push right to eliminate overlaps.
  for i in 1..<n {
    let prev = items[i - 1]
    let cur = items[i]
    let min_x = prev.x + prev.width + gap
    if cur.x < min_x {
      cur.x = min_x
    }
  }
  // Pass 2: pull left if the right tail overflowed availableWidth.
  let last = items[n - 1]
  if last.x + last.width > available_width {
    let clamped = available_width - last.width
    last.x = if clamped > 0.0 { clamped } else { 0.0 }
    let mut i = n - 2
    while i >= 0 {
      let cur = items[i]
      let next = items[i + 1]
      let max_x = next.x - cur.width - gap
      if cur.x > max_x {
        cur.x = if max_x > 0.0 { max_x } else { 0.0 }
      }
      i -= 1
    }
  }
  let offsets : Array[MbtLayoutCursorOffset] = []
  for item in items {
    offsets.push({ key: item.key, x: (item.x + 0.5).floor().to_int() })
  }
  { positioned: true, offsets: FixedArray::from_array(offsets) }
}

///|
#export_name("wcSortOffscreenItems")
pub fn wc_sort_offscreen_items(
  items : FixedArray[MbtOffscreenSortEntry],
) -> FixedArray[Int] {
  let arr : Array[MbtOffscreenSortEntry] = []
  for item in items {
    arr.push(item)
  }
  arr.sort_by(fn(a, b) {
    let prio = b.priority.compare(a.priority)
    if prio != 0 {
      return prio
    }
    if b.since < a.since {
      return -1
    }
    if b.since > a.since {
      return 1
    }
    lex_compare(a.actorKey, b.actorKey)
  })
  let indices : Array[Int] = []
  for item in arr {
    indices.push(item.index)
  }
  FixedArray::from_array(indices)
}

///|
#export_name("wcReconcileEvictions")
pub fn wc_reconcile_evictions(
  current_evicted : FixedArray[String],
  has_prev_ids : Bool,
  prev_ids : FixedArray[String],
  next_ids : FixedArray[String],
) -> MbtEvictionReconcileResult {
  if current_evicted.length() == 0 {
    return { changed: false, evictedIds: FixedArray::from_array([]) }
  }
  let prev_set : Map[String, Bool] = Map([])
  for id in prev_ids {
    prev_set[id] = true
  }
  let next_set : Map[String, Bool] = Map([])
  for id in next_ids {
    next_set[id] = true
  }
  let mut changed = false
  let kept : Array[String] = []
  for id in current_evicted {
    let in_next = next_set.contains(id)
    let rejoined = in_next && has_prev_ids && !prev_set.contains(id)
    if !in_next || rejoined {
      changed = true
    } else {
      kept.push(id)
    }
  }
  { changed, evictedIds: FixedArray::from_array(kept) }
}
