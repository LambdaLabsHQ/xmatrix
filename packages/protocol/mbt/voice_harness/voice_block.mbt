///|
pub(all) struct MbtVoiceBlockPlacementDecision {
  action : String
  segmentIndex : Int?
  messageId : String?
  sealMessageId : String?
  nextSegmentIndex : Int?
  underMessageId : String?
  reason : String?
}

///|
let voice_transcript_header : String = "**Voice transcript**"

///|
let max_vb_call_id_chars : Int = 128

///|
let max_vb_anchor_id_chars : Int = 160

///|
let max_vb_participant_chars : Int = 80

///|
fn valid_iso_timestamp_json(v : Json?) -> String? {
  match v {
    Some(String(s)) => {
      let trimmed = trim_js(s)
      if trimmed.length() > 0 && parse_iso_ms(trimmed) is Some(_) {
        Some(trimmed)
      } else {
        None
      }
    }
    _ => None
  }
}

///|
priv struct VoiceBlockMeta {
  call_id : String
  mode : String
  segment_index : Int64
  started_at : String
  sealed_at : String?
  anchor_message_id : String?
  participant_name : String?
}

///|
fn normalize_voice_block_meta_from_json(j : Json) -> VoiceBlockMeta? {
  let obj = match as_plain_obj(j) {
    Some(m) => m
    None => return None
  }
  let call_id = match obj_get(obj, "callId") {
    Some(String(s)) =>
      match sanitize_single_line(s, max_vb_call_id_chars) {
        Some(v) => v
        None => return None
      }
    _ => return None
  }
  let mode = match obj_get(obj, "mode") {
    Some(String("channel")) => "channel"
    _ => "global"
  }
  let segment_index : Int64 = match obj_get(obj, "segmentIndex") {
    Some(n_json) =>
      match as_safe_int(n_json, 1.0, 9007199254740991.0) {
        Some(n) => n
        None => 1L
      }
    None => 1L
  }
  let started_at = match valid_iso_timestamp_json(obj_get(obj, "startedAt")) {
    Some(s) => s
    None => return None
  }
  let sealed_at = valid_iso_timestamp_json(obj_get(obj, "sealedAt"))
  let anchor_message_id = match obj_get(obj, "anchorMessageId") {
    Some(String(s)) => sanitize_single_line(s, max_vb_anchor_id_chars)
    _ => None
  }
  let participant_name = match obj_get(obj, "participantName") {
    Some(String(s)) => sanitize_single_line(s, max_vb_participant_chars)
    _ => None
  }
  Some({
    call_id,
    mode,
    segment_index,
    started_at,
    sealed_at,
    anchor_message_id,
    participant_name,
  })
}

///|
fn write_voice_block_meta(buf : StringBuilder, m : VoiceBlockMeta) -> Unit {
  buf.write_string("{\"callId\":")
  write_json_string(buf, m.call_id)
  buf.write_string(",\"mode\":")
  write_json_string(buf, m.mode)
  buf.write_string(",\"segmentIndex\":")
  buf.write_string(m.segment_index.to_string())
  buf.write_string(",\"startedAt\":")
  write_json_string(buf, m.started_at)
  match m.sealed_at {
    Some(s) => {
      buf.write_string(",\"sealedAt\":")
      write_json_string(buf, s)
    }
    None => ()
  }
  match m.anchor_message_id {
    Some(s) => {
      buf.write_string(",\"anchorMessageId\":")
      write_json_string(buf, s)
    }
    None => ()
  }
  match m.participant_name {
    Some(s) => {
      buf.write_string(",\"participantName\":")
      write_json_string(buf, s)
    }
    None => ()
  }
  buf.write_char('}')
}

///|
#export_name("normalizeVoiceBlockMetadataJson")
pub fn normalize_voice_block_metadata_json(raw : String) -> String? {
  let root = match parse_sentinel_root(raw) {
    Some(v) => v
    None => return None
  }
  let meta = match normalize_voice_block_meta_from_json(root) {
    Some(m) => m
    None => return None
  }
  let buf = StringBuilder()
  write_voice_block_meta(buf, meta)
  Some(buf.to_string())
}

///|
fn voice_block_meta_from_raw(raw : String) -> VoiceBlockMeta? {
  match parse_sentinel_root(raw) {
    Some(v) => normalize_voice_block_meta_from_json(v)
    None => None
  }
}

///|
fn has_voice_transcript_header(body : String) -> Bool {
  let trimmed = trim_start_js(body)
  let hlen = voice_transcript_header.length()
  if !str_starts_with(trimmed, voice_transcript_header) {
    return false
  }
  let tlen = trimmed.length()
  if tlen == hlen {
    return true
  }
  let next = trimmed.code_unit_at(hlen).to_int()
  if next == 0x0A {
    return true
  }
  next == 0x0D && hlen + 1 < tlen && trimmed.code_unit_at(hlen + 1).to_int() == 0x0A
}

///|
#export_name("isVoiceTranscriptBlockJson")
pub fn is_voice_transcript_block_json(
  has_body : Bool,
  body : String,
  voice_block_raw : String,
) -> Bool {
  if voice_block_meta_from_raw(voice_block_raw) is Some(_) {
    return true
  }
  has_body && has_voice_transcript_header(body)
}

///|
fn is_omitted_turns_line(line : String) -> Bool {
  // /^-\s+_…\s*earlier turns omitted_$/iu
  let len = line.length()
  if len < 2 || line.code_unit_at(0).to_int() != 0x2D {
    return false
  }
  let mut i = 1
  while i < len && is_js_ws(line.code_unit_at(i).to_int()) {
    i = i + 1
  }
  if i == 1 || i + 2 > len {
    return false
  }
  if line.code_unit_at(i).to_int() != 0x5F ||
    line.code_unit_at(i + 1).to_int() != 0x2026 {
    return false
  }
  i = i + 2
  while i < len && is_js_ws(line.code_unit_at(i).to_int()) {
    i = i + 1
  }
  let rest = to_ascii_lower(slice_str(line, i, len))
  rest == "earlier turns omitted_"
}

///|
fn parse_turn_line(line : String) -> (String, String)? {
  // /^-\s+\*\*([^*]+)\*\*:\s*(.+)$/u
  let len = line.length()
  if len < 7 || line.code_unit_at(0).to_int() != 0x2D {
    return None
  }
  let mut i = 1
  while i < len && is_js_ws(line.code_unit_at(i).to_int()) {
    i = i + 1
  }
  if i == 1 || i + 2 > len {
    return None
  }
  if line.code_unit_at(i).to_int() != 0x2A ||
    line.code_unit_at(i + 1).to_int() != 0x2A {
    return None
  }
  i = i + 2
  let speaker_start = i
  while i < len && line.code_unit_at(i).to_int() != 0x2A {
    i = i + 1
  }
  if i == speaker_start || i + 3 > len {
    return None
  }
  if line.code_unit_at(i).to_int() != 0x2A ||
    line.code_unit_at(i + 1).to_int() != 0x2A ||
    line.code_unit_at(i + 2).to_int() != 0x3A {
    return None
  }
  let speaker_raw = slice_str(line, speaker_start, i)
  i = i + 3
  while i < len && is_js_ws(line.code_unit_at(i).to_int()) {
    i = i + 1
  }
  if i >= len {
    return None
  }
  // Ensure text segment contains no raw \r (matching JS regex `.+`)
  for k = i; k < len; k = k + 1 {
    let c = line.code_unit_at(k).to_int()
    if c == 0x0D || c == 0x2028 || c == 0x2029 {
      return None
    }
  }
  Some((trim_js(speaker_raw), trim_js(slice_str(line, i, len))))
}

///|
#export_name("parseVoiceTranscriptBlockJson")
pub fn parse_voice_transcript_block_json(
  has_body : Bool,
  body : String,
  voice_block_raw : String,
) -> String? {
  let meta = voice_block_meta_from_raw(voice_block_raw)
  let is_block = meta is Some(_) || (has_body && has_voice_transcript_header(body))
  if !is_block {
    return None
  }
  let src = if has_body { body } else { "" }
  let slen = src.length()
  let turns : Array[(String, String, String)] = []
  let mut omitted_earlier = false
  let mut line_start = 0
  let mut i = 0
  while i <= slen {
    let is_end = i == slen
    let is_nl = !is_end && src.code_unit_at(i).to_int() == 0x0A
    if is_end || is_nl {
      let line_end = if is_nl &&
        i > line_start &&
        src.code_unit_at(i - 1).to_int() == 0x0D {
        i - 1
      } else {
        i
      }
      let line = trim_js(slice_str(src, line_start, line_end))
      if line.length() > 0 && line != voice_transcript_header {
        if is_omitted_turns_line(line) {
          omitted_earlier = true
        } else {
          match parse_turn_line(line) {
            Some((speaker, text)) =>
              if text.length() > 0 {
                let lower = to_ascii_lower(speaker)
                let role = if lower == "voice" || lower == "assistant" {
                  "assistant"
                } else {
                  "user"
                }
                turns.push((role, speaker, text))
              }
            None =>
              if turns.length() > 0 {
                let last_idx = turns.length() - 1
                let prev = turns[last_idx]
                turns[last_idx] = (prev.0, prev.1, prev.2 + "\n" + line)
              }
          }
        }
      }
      line_start = i + 1
    }
    i = i + 1
  }
  let buf = StringBuilder()
  buf.write_string("{\"turns\":[")
  for idx = 0; idx < turns.length(); idx = idx + 1 {
    if idx > 0 {
      buf.write_char(',')
    }
    let t = turns[idx]
    buf.write_string("{\"role\":")
    write_json_string(buf, t.0)
    buf.write_string(",\"speaker\":")
    write_json_string(buf, t.1)
    buf.write_string(",\"text\":")
    write_json_string(buf, t.2)
    buf.write_char('}')
  }
  buf.write_string("],\"omittedEarlier\":")
  buf.write_string(if omitted_earlier { "true" } else { "false" })
  match meta {
    Some(m) => {
      buf.write_string(",\"metadata\":")
      write_voice_block_meta(buf, m)
    }
    None => ()
  }
  buf.write_char('}')
  Some(buf.to_string())
}

///|
#export_name("formatVoiceDuration")
pub fn format_voice_duration(duration_ms : Double) -> String {
  let floored = if duration_ms.is_nan() || duration_ms <= 0.0 {
    0L
  } else {
    (duration_ms / 1000.0).floor().to_int64()
  }
  let total_seconds = if floored < 0L { 0L } else { floored }
  if total_seconds < 60L {
    return total_seconds.to_string() + "s"
  }
  let minutes = total_seconds / 60L
  let seconds = total_seconds % 60L
  if minutes < 60L {
    return if seconds > 0L {
      minutes.to_string() + "m " + seconds.to_string() + "s"
    } else {
      minutes.to_string() + "m"
    }
  }
  let hours = minutes / 60L
  let rem_minutes = (minutes % 60L).to_int()
  if rem_minutes > 0 {
    hours.to_string() + "h " + pad_digits(rem_minutes, 2) + "m"
  } else {
    hours.to_string() + "h"
  }
}

///|
#export_name("deriveVoiceBlockSummaryCore")
pub fn derive_voice_block_summary_core(
  roles : FixedArray[String],
  texts : FixedArray[String],
  has_segment_index : Bool,
  segment_index : Int,
  has_duration_ms : Bool,
  duration_ms : Double,
  max_excerpt_chars : Int,
) -> String {
  let count = if roles.length() < texts.length() {
    roles.length()
  } else {
    texts.length()
  }
  let mut first_user : String? = None
  let mut first_any : String? = None
  for i = 0; i < count; i = i + 1 {
    let t = texts[i]
    if trim_js(t).length() > 0 {
      if first_any is None {
        first_any = Some(t)
      }
      if first_user is None && roles[i] == "user" {
        first_user = Some(t)
      }
    }
  }
  let chosen = match first_user {
    Some(t) => Some(t)
    None => first_any
  }
  let excerpt = match chosen {
    Some(t) =>
      match sanitize_single_line(t, max_excerpt_chars) {
        Some(s) => s
        None => "Voice transcript"
      }
    None => "Voice transcript"
  }
  let parts : Array[String] = []
  if has_segment_index && segment_index > 1 {
    parts.push("Part " + segment_index.to_string())
  }
  parts.push(excerpt)
  if has_duration_ms && !duration_ms.is_nan() && duration_ms >= 5000.0 {
    parts.push(format_voice_duration(duration_ms))
  } else if count > 0 {
    parts.push(
      if count == 1 { "1 turn" } else { count.to_string() + " turns" },
    )
  }
  let buf = StringBuilder()
  for i = 0; i < parts.length(); i = i + 1 {
    if i > 0 {
      buf.write_string(" · ")
    }
    buf.write_string(parts[i])
  }
  buf.to_string()
}

///|
#export_name("decideVoiceBlockPlacementCore")
pub fn decide_voice_block_placement_core(
  has_active : Bool,
  active_message_id : String,
  active_segment_index : Int,
  active_last_turn_at : Double,
  active_anchor_raw : String?,
  external_write : Bool,
  explicit_anchor_raw : String?,
  now_ms : Double,
  silence_split_ms : Double,
) -> MbtVoiceBlockPlacementDecision {
  let explicit_anchor : String? = match explicit_anchor_raw {
    Some(s) => {
      let t = trim_js(s)
      if t.length() > 0 { Some(t) } else { None }
    }
    None => None
  }
  if !has_active {
    return {
      action: "create_new",
      segmentIndex: Some(1),
      messageId: None,
      sealMessageId: None,
      nextSegmentIndex: None,
      underMessageId: explicit_anchor,
      reason: None,
    }
  }
  let active_anchor : String? = match active_anchor_raw {
    Some(s) => {
      let t = trim_js(s)
      if t.length() > 0 { Some(t) } else { None }
    }
    None => None
  }
  match explicit_anchor {
    Some(ea) => {
      let changed = match active_anchor {
        Some(aa) => ea != aa
        None => true
      }
      if changed {
        return {
          action: "seal_and_create",
          segmentIndex: None,
          messageId: None,
          sealMessageId: Some(active_message_id),
          nextSegmentIndex: Some(active_segment_index + 1),
          underMessageId: Some(ea),
          reason: Some("anchor_changed"),
        }
      }
    }
    None => ()
  }
  if external_write {
    return {
      action: "seal_and_create",
      segmentIndex: None,
      messageId: None,
      sealMessageId: Some(active_message_id),
      nextSegmentIndex: Some(active_segment_index + 1),
      underMessageId: explicit_anchor,
      reason: Some("external_write"),
    }
  }
  if silence_split_ms > 0.0 && now_ms - active_last_turn_at >= silence_split_ms {
    return {
      action: "seal_and_create",
      segmentIndex: None,
      messageId: None,
      sealMessageId: Some(active_message_id),
      nextSegmentIndex: Some(active_segment_index + 1),
      underMessageId: explicit_anchor,
      reason: Some("silence_gap"),
    }
  }
  {
    action: "update_in_place",
    segmentIndex: None,
    messageId: Some(active_message_id),
    sealMessageId: None,
    nextSegmentIndex: None,
    underMessageId: None,
    reason: None,
  }
}
