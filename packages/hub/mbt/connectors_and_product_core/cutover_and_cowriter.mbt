///|
/// Pure channel document storage cutover parity/decoding and PageCoWriter
/// state-machine planning (`channel-document-storage-cutover.ts` & `page-co-writer.ts`).

///|
pub fn cutover_is_retryable_pg_code(code : String, cause_code : String) -> Bool {
  let effective = if code.length() > 0 { code } else { cause_code }
  effective == "40P01" || effective == "40001"
}

///|
pub fn cutover_block_row_to_history_json(channel_id : String, row_json : String) -> String {
  let row = parse_json_obj(row_json).unwrap_or(Map([]))
  let block_id = json_str_opt(row, "blockId").unwrap_or("")
  let raw_atts = json_arr_opt(row, "attachments").unwrap_or([])
  let atts : Array[Json] = []
  for item in raw_atts {
    let copy : Map[String, Json] = Map([])
    let o = json_obj_or_empty(Some(item))
    o.each(fn(k, v) { copy[k] = v })
    let has_ch = match o.get("channelId") { Some(Json::String(_)) => true; _ => false }
    if !has_ch {
      copy["channelId"] = j_str(channel_id)
    }
    let has_mid = match o.get("messageId") { Some(Json::String(_)) => true; _ => false }
    if !has_mid {
      copy["messageId"] = j_str(block_id)
    }
    atts.push(j_obj(copy))
  }
  let block_kind = json_str_opt(row, "blockKind").unwrap_or("prose")
  let out : Map[String, Json] = Map([])
  out["messageId"] = j_str(block_id)
  match row.get("annotations") { Some(v) => out["annotations"] = v; None => () }
  match row.get("legacySequence") {
    Some(Json::Null) | None => ()
    Some(v) => out["sequence"] = v
  }
  out["position"] = row.get("position").unwrap_or(j_str(""))
  out["entityVersion"] = row.get("entityVersion").unwrap_or(j_int(1))
  out["authorKind"] = row.get("authorKind").unwrap_or(j_str("user"))
  out["messageKind"] = j_str(if block_kind == "prose" { "xmatrix.message.text" } else { block_kind })
  out["body"] = row.get("body").unwrap_or(j_str(""))
  out["recalledAt"] = row.get("archivedAt").unwrap_or(Json::null())
  out["attachments"] = j_arr(atts)
  out["hasAttachments"] = j_bool(atts.length() > 0)
  out["metadata"] = row.get("metadata").unwrap_or(j_obj(Map([])))
  to_json_str(j_obj(out))
}

///|
fn cutover_att_ids(o : Map[String, Json]) -> Array[String] {
  let out : Array[String] = []
  for item in json_arr_opt(o, "attachments").unwrap_or([]) {
    out.push(cell_text(json_obj_or_empty(Some(item)).get("id")))
  }
  out
}

///|
fn cutover_block_matches(expected : Map[String, Json], actual : Map[String, Json]) -> Bool {
  let exp_kind = json_str_opt(expected, "blockKind").unwrap_or("prose")
  let exp_body = json_str_opt(expected, "body").unwrap_or("")
  let exp_seq = expected.get("legacySequence").unwrap_or(Json::null())
  let act_seq = actual.get("legacySequence").unwrap_or(Json::null())
  let exp_id = json_str_opt(expected, "blockId").unwrap_or("")
  let act_id = json_str_opt(actual, "blockId").unwrap_or("")
  let exp_pos = json_str_opt(expected, "position").unwrap_or("")
  let act_pos = json_str_opt(actual, "position").unwrap_or("")
  let act_kind = json_str_opt(actual, "blockKind").unwrap_or("")
  let act_body = json_str_opt(actual, "body").unwrap_or("")
  let exp_ver = json_num_opt(expected, "entityVersion").unwrap_or(0.0)
  let act_ver = json_num_opt(actual, "entityVersion").unwrap_or(-1.0)
  if act_id != exp_id || act_pos != exp_pos || act_seq != exp_seq || act_kind != exp_kind || act_body != exp_body || act_ver != exp_ver {
    return false
  }
  let exp_atts = cutover_att_ids(expected)
  let act_atts = cutover_att_ids(actual)
  if act_atts.length() != exp_atts.length() { return false }
  for i = 0; i < exp_atts.length(); i = i + 1 {
    if act_atts[i] != exp_atts[i] { return false }
  }
  true
}

///|
pub fn cutover_verify_full_blocks_parity_json(
  expected_blocks_json : String,
  verified_blocks_json : String,
) -> String {
  let raw_expected = parse_json_arr(expected_blocks_json).unwrap_or([])
  let expected_active : Array[Map[String, Json]] = []
  for item in raw_expected {
    let o = json_obj_or_empty(Some(item))
    match o.get("archivedAt") {
      Some(Json::Null) => expected_active.push(o)
      _ => ()
    }
  }
  let verified = parse_json_arr(verified_blocks_json).unwrap_or([])
  if verified.length() != expected_active.length() {
    return err_json("Channel cutover parity mismatch: expected " + expected_active.length().to_string() + " active blocks, found " + verified.length().to_string())
  }
  for i = 0; i < expected_active.length(); i = i + 1 {
    let exp = expected_active[i]
    let act = json_obj_or_empty(Some(verified[i]))
    if !cutover_block_matches(exp, act) {
      let exp_id = json_str_opt(exp, "blockId").unwrap_or("")
      let act_id = json_str_opt(act, "blockId").unwrap_or("")
      return err_json("Channel cutover block parity mismatch at index " + i.to_string() + " (expected " + exp_id + ", actual " + act_id + ")")
    }
  }
  ok_json(Map([]))
}

///|
pub fn cutover_verify_persisted_batch_json(
  expected_json : String,
  persisted_json : String,
  allow_superseded : Bool,
) -> String {
  let expected = parse_json_arr(expected_json).unwrap_or([])
  let persisted = parse_json_arr(persisted_json).unwrap_or([])
  let by_id : Map[String, Map[String, Json]] = Map([])
  for item in persisted {
    let o = json_obj_or_empty(Some(item))
    let id = json_str_opt(o, "blockId").unwrap_or("")
    if id.length() > 0 { by_id[id] = o }
  }
  for item in expected {
    let exp = json_obj_or_empty(Some(item))
    let id = json_str_opt(exp, "blockId").unwrap_or("")
    match by_id.get(id) {
      None =>
        if !allow_superseded {
          return err_json("Channel cutover block parity mismatch: missing persisted block " + id)
        }
      Some(act) =>
        if !cutover_block_matches(exp, act) {
          return err_json("Channel cutover block parity mismatch for " + id)
        }
    }
  }
  ok_json(Map([]))
}

///|
pub fn cutover_verify_window_parity(
  cutover_text : String,
  legacy_text : String,
  cutover_chars : Int,
  legacy_chars : Int,
  cutover_chunks_len : Int,
  legacy_chunks_len : Int,
  cutover_token_json : String,
  legacy_token_json : String,
) -> String {
  if cutover_text != legacy_text ||
    cutover_chars != legacy_chars ||
    cutover_chunks_len != legacy_chunks_len ||
    cutover_token_json != legacy_token_json {
    return "Channel cutover full-document projection parity mismatch"
  }
  ""
}

///|
pub fn cutover_normalize_legacy_row_json(
  raw_row_json : String,
  msg_json : String,
  computed_position : String,
) -> String {
  let raw_row = parse_json_obj(raw_row_json).unwrap_or(Map([]))
  let msg = parse_json_obj(msg_json).unwrap_or(Map([]))
  let block_id = json_str_opt(msg, "messageId").unwrap_or("")
  if block_id.length() == 0 {
    return err_json("skip")
  }
  let seq = match json_num_opt(msg, "sequence") {
    Some(n) if n == n => j_num(n)
    _ => Json::null()
  }
  let from_obj = json_obj_or_empty(msg.get("from"))
  let raw_author_kind = match raw_row.get("senderKind") {
    Some(v) if v != Json::null() => cell_text(Some(v))
    _ => match from_obj.get("kind") { Some(v) if v != Json::null() => cell_text(Some(v)); _ => "user" }
  }
  let author_kind = if raw_author_kind == "agent" || raw_author_kind == "app" || raw_author_kind == "system" {
    raw_author_kind
  } else {
    "user"
  }
  let author_id = match raw_row.get("senderId") {
    Some(v) if v != Json::null() => cell_text(Some(v))
    _ => match from_obj.get("id") {
      Some(v) if v != Json::null() => cell_text(Some(v))
      _ => match from_obj.get("userId") { Some(v) if v != Json::null() => cell_text(Some(v)); _ => "unknown" }
    }
  }
  let raw_kind = match json_str_opt(raw_row, "messageKind") {
    Some(s) => s
    None => json_str_opt(msg, "messageKind").unwrap_or("xmatrix.message.text")
  }
  let attachments = json_arr_opt(msg, "attachments").unwrap_or([])
  let metadata = json_obj_or_empty(msg.get("metadata"))
  let archived_at : Json = match json_str_opt(msg, "recalledAt") {
    Some(s) => j_str(s)
    None => match json_str_opt(msg, "deletedAt") { Some(s) => j_str(s); None => Json::null() }
  }
  let ver_raw = match json_num_opt(raw_row, "entityVersion") {
    Some(n) => n
    None => json_num_opt(msg, "entityVersion").unwrap_or(1.0)
  }
  let entity_ver = double_max(1.0, ver_raw)
  let source_updated_at : Json = match json_str_opt(raw_row, "updatedAt") {
    Some(s) => j_str(s)
    None => Json::null()
  }
  let block : Map[String, Json] = Map([])
  block["blockId"] = j_str(block_id)
  block["position"] = j_str(computed_position)
  block["legacySequence"] = seq
  block["blockKind"] = j_str(if raw_kind == "xmatrix.message.text" { "prose" } else { raw_kind })
  block["body"] = j_str(json_str_opt(msg, "body").unwrap_or(""))
  block["entityVersion"] = j_num(entity_ver)
  block["authorKind"] = j_str(author_kind)
  block["authorId"] = j_str(author_id)
  block["attachments"] = j_arr(attachments)
  block["metadata"] = j_obj(metadata)
  block["archivedAt"] = archived_at
  block["sourceUpdatedAt"] = source_updated_at
  let out : Map[String, Json] = Map([])
  out["block"] = j_obj(block)
  out["authorId"] = j_str(author_id)
  ok_json(out)
}

///|
pub fn cutover_check_selection_earlier_page(
  storage_mode : String,
  earlier_count : Int,
  earlier_rev : Double,
  head_rev : Double,
  earlier_seq : Double,
  head_seq : Double,
  last_block_id : String,
  edge_block_id : String,
  total_bytes : Int,
  max_bytes : Int,
) -> String {
  if storage_mode != "document" ||
    earlier_count == 0 ||
    earlier_rev != head_rev ||
    earlier_seq != head_seq ||
    last_block_id == edge_block_id {
    return "window_mismatch"
  }
  if total_bytes > max_bytes {
    return "document_range_too_large"
  }
  "ok"
}

///|
// --- PageCoWriter state & timing helpers ---

pub fn cowriter_turn_timeout_ms(
  reports_start : Bool,
  streams : Bool,
  started : Bool,
  turn_ms : Int,
  queue_ms : Int,
) -> Int {
  if reports_start && !streams && !started { queue_ms } else { turn_ms }
}

///|
pub fn cowriter_stall_message(streams : Bool) -> String {
  if streams {
    "Nothing more came for two minutes, so what you were writing ended there."
  } else {
    "Your last answer went quiet and was given up."
  }
}

///|
pub fn cowriter_pause_wait_ms(
  unheard_since : Double,
  now_ms : Double,
  pause_ms : Double,
  keep_up_ms : Double,
) -> Double {
  double_min(pause_ms, double_max(0.0, unheard_since + keep_up_ms - now_ms))
}

///|
pub fn cowriter_refresh_wait_ms(
  asked_at : Double,
  now_ms : Double,
  keep_up_ms : Double,
) -> Double {
  asked_at + keep_up_ms - now_ms
}

///|
pub fn cowriter_write_wait_ms(
  last_write : Double,
  now_ms : Double,
  write_every_ms : Double,
) -> Double {
  last_write + write_every_ms - now_ms
}

///|
pub fn cowriter_plan_receive_json(
  ended : Bool,
  writable : Bool,
  streams : Bool,
  has_turn : Bool,
  turn_stopped : Bool,
  turn_sent : Bool,
  turn_started : Bool,
  turn_is_active : Bool,
  reply_type : String,
  has_paced : Bool,
  paced_at : Double,
  turn_received : Double,
) -> String {
  let out : Map[String, Json] = Map([])
  if reply_type == "write" {
    out["action"] = j_str("own")
    out["accepted"] = j_bool(true)
    return to_json_str(j_obj(out))
  }
  if ended || !writable || !has_turn || turn_stopped || turn_sent {
    out["action"] = j_str("reject")
    out["accepted"] = j_bool(false)
    return to_json_str(j_obj(out))
  }
  if reply_type == "started" {
    if streams {
      out["action"] = j_str("reject")
      out["accepted"] = j_bool(false)
      return to_json_str(j_obj(out))
    }
    out["action"] = j_str("started")
    out["accepted"] = j_bool(true)
    out["awaitTurn"] = j_bool(!turn_started && turn_is_active)
    return to_json_str(j_obj(out))
  }
  if reply_type == "delta" {
    out["action"] = j_str("delta")
    out["accepted"] = j_bool(true)
    out["checkPaced"] = j_bool(has_paced)
    out["awaitTurn"] = j_bool(turn_is_active)
    out["step"] = j_bool(turn_is_active)
    return to_json_str(j_obj(out))
  }
  if has_paced && paced_at != turn_received {
    out["action"] = j_str("limited")
    out["accepted"] = j_bool(false)
    return to_json_str(j_obj(out))
  }
  out["action"] = j_str("finish")
  out["accepted"] = j_bool(true)
  out["failed"] = j_bool(reply_type == "failed")
  out["clearTurnTimer"] = j_bool(turn_is_active)
  out["step"] = j_bool(turn_is_active)
  to_json_str(j_obj(out))
}

///|
pub fn cowriter_plan_undo_activity(has_active : Bool, target_is_writing : Bool) -> String {
  if has_active { "thinking" } else if target_is_writing { "waiting" } else { "watching" }
}

///|
pub fn cowriter_caret_conflict_name(
  caret_indices_json : String,
  caret_names_json : String,
  region_from : Int,
  written_len : Int,
) -> String {
  let indices = parse_json_arr(caret_indices_json).unwrap_or([])
  let names = parse_json_arr(caret_names_json).unwrap_or([])
  let n = int_min(indices.length(), names.length())
  for i = 0; i < n; i = i + 1 {
    let idx = match indices[i] { Json::Number(v, ..) => v.to_int(); _ => -1 }
    if idx >= region_from && idx < region_from + written_len {
      return match names[i] { Json::String(s) => s; _ => "" }
    }
  }
  ""
}

///|
pub fn cowriter_plan_show_state_json(
  activity : String,
  shown_activity : String,
  activity_since : Double,
  now_ms : Double,
  stalled : Bool,
  has_last : Bool,
  active_writing_undoable : Bool,
) -> String {
  let next_since = if activity != shown_activity { now_ms } else { activity_since }
  let next_stalled = if activity == "writing" { false } else { stalled }
  let out : Map[String, Json] = Map([])
  out["shownActivity"] = j_str(activity)
  out["activitySince"] = j_num(next_since)
  out["stalled"] = j_bool(next_stalled)
  out["undoable"] = j_bool(has_last || active_writing_undoable)
  to_json_str(j_obj(out))
}

///|
pub fn cowriter_plan_own_action(
  ended : Bool,
  streams : Bool,
  writable : Bool,
  has_active : Bool,
  active_sent : Bool,
  active_id : Double,
  waiting_contains : Bool,
  id : Double,
) -> String {
  let sending = has_active && !active_sent
  if ended || !streams || !writable || (sending && active_id != id) {
    return "refuse"
  }
  if (has_active && active_id == id) || waiting_contains {
    return "ignore"
  }
  if has_active { "queue" } else { "activate" }
}

///|
pub fn cowriter_format_local_image_refusal(src : String) -> String {
  let clipped = if src.length() > 300 { slice_str(src, 0, 300) } else { src }
  "Images of local files do not go into pages; paste the image into the editor: " + clipped
}

///|
pub fn cowriter_format_failed_answer(reason : String) -> String {
  "Your last answer failed" + (if reason.length() > 0 { ": " + reason } else { "" }) + "."
}
