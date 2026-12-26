///|
/// Product message projection, tombstone/move/patch result assembly, and
/// Markdown Table of Contents (h1–h3) outline projection for
/// `postgres-message-authority.ts`.

///|
fn edited_by_from_meta_map(meta : Map[String, Json]?) -> Map[String, Json]? {
  match meta {
    Some(m) => obj_get_obj(m, LAST_EDITED_BY_METADATA_KEY)
    None => None
  }
}

///|
/// Projects a single stored PostgreSQL message row + decoded payload + pre-evaluated
/// protocol helpers into the canonical product message JSON object.
pub fn project_product_message_json(input_json : String) -> String {
  let inp = match parse_json_obj(input_json) {
    Some(m) => m
    None => return "{}"
  }
  let msg = match obj_get_obj(inp, "message") {
    Some(m) => m
    None => return "{}"
  }
  let payload = obj_get_obj(inp, "payload")
  let rich = match obj_get_obj(inp, "rich") {
    Some(m) => m
    None => Map([])
  }
  let pub_evidence = obj_get_obj(inp, "publicationEvidence")
  let from_obj = obj_get_obj(inp, "from")
  let q_state = obj_get(inp, "questionnaireState")
  let cmd_result = obj_get(inp, "commandResult")
  let thread_obj = obj_get_obj(inp, "thread")
  let att_kinds = obj_get_arr(inp, "attachmentKinds")
  let sender_kind = match obj_get_str(msg, "senderKind") {
    Some(s) => if s.length() > 0 { s } else { "user" }
    None => "user"
  }
  let sender_id = match obj_get_str(msg, "senderId") {
    Some(s) => s
    None => ""
  }
  let is_recalled = obj_is_truthy(msg, "recalledAt")
  let is_deleted = obj_is_truthy(msg, "deletedAt")
  let out : Map[String, Json] = Map([])
  match msg.get("messageId") { Some(v) => out.set("messageId", v); None => () }
  match msg.get("channelId") { Some(v) => out.set("channelId", v); None => () }
  match msg.get("sequence") { Some(v) => out.set("sequence", v); None => () }
  match obj_get_str(msg, "position") {
    Some(pos) => if pos.length() > 0 { out.set("position", json_str(pos)) }
    None => ()
  }
  match obj_get_str(msg, "parentMessageId") {
    Some(pid) => if pid.length() > 0 { out.set("parentMessageId", json_str(pid)) }
    None => ()
  }
  match obj_get_str(rich, "afterMessageId") {
    Some(aid) => if aid.length() > 0 { out.set("afterMessageId", json_str(aid)) }
    None => ()
  }
  if payload is Some(_) {
    match pub_evidence {
      Some(ev) => ev.each(fn(k, v) { out.set(k, v) })
      None => ()
    }
  }
  match from_obj {
    Some(f) => out.set("from", json_obj(f))
    None => {
      let fallback_from : Map[String, Json] = Map([])
      fallback_from.set(
        "identityId",
        json_str(if sender_kind == "user" { "user:" + sender_id } else { sender_id }),
      )
      fallback_from.set("kind", json_str(sender_kind))
      fallback_from.set("label", json_str(sender_id))
      fallback_from.set(
        "userId",
        json_str(if sender_kind == "user" { sender_id } else { "" }),
      )
      fallback_from.set("email", json_str(""))
      out.set("from", json_obj(fallback_from))
    }
  }
  let payload_body = match payload {
    Some(p) =>
      match obj_get_str(p, "body") {
        Some(b) => b
        None => ""
      }
    None => ""
  }
  out.set("body", json_str(if is_recalled { "" } else { payload_body }))
  match msg.get("sentAt") { Some(v) => out.set("sentAt", v); None => () }
  let has_edited_at = obj_is_truthy(msg, "editedAt")
  let rich_app_meta = obj_get_obj(rich, "appMetadata")
  if has_edited_at && !is_recalled {
    match msg.get("editedAt") { Some(v) => out.set("editedAt", v); None => () }
    match payload {
      Some(p) =>
        match obj_get_obj(p, "residual") {
          Some(res) => {
            if !is_deleted {
              match obj_get_arr(res, "paragraphCoauthors") {
                Some(authors) => out.set("paragraphCoauthors", json_arr(authors))
                None => ()
              }
            }
            match obj_get_num(res, "editStart") {
              Some(es) =>
                if is_nonneg_safe_int(es) &&
                  es <= payload_body.length().to_double() {
                  out.set("editStart", json_num(es))
                }
              None => ()
            }
          }
          None => ()
        }
      None => ()
    }
    match edited_by_from_meta_map(rich_app_meta) {
      Some(eb) => out.set("editedBy", json_obj(eb))
      None => ()
    }
  }
  if obj_is_truthy(msg, "movedAt") && !is_recalled {
    match msg.get("movedAt") { Some(v) => out.set("movedAt", v); None => () }
  }
  if is_recalled {
    match msg.get("recalledAt") { Some(v) => out.set("recalledAt", v); None => () }
  }
  match payload {
    Some(p) => {
      match msg.get("messageKind") { Some(v) => out.set("messageKind", v); None => () }
      match msg.get("payloadSchemaVersion") {
        Some(v) => out.set("payloadSchemaVersion", v)
        None => ()
      }
      match p.get("senderSnapshot") {
        Some(v) => out.set("senderSnapshot", v)
        None => ()
      }
      if obj_has_key(p, "residual") {
        match p.get("residual") {
          Some(Object(res)) if (is_recalled || is_deleted) && res.contains("paragraphCoauthors") => {
            let visible = copy_obj_map(res)
            visible.remove("paragraphCoauthors")
            out.set("messageResidual", json_obj(visible))
          }
          Some(v) => out.set("messageResidual", v)
          None => ()
        }
      }
      if !is_recalled && !is_deleted {
        match msg.get("bodyHash") { Some(v) => out.set("bodyHash", v); None => () }
      }
      match msg.get("senderSnapshotDigest") {
        Some(v) => out.set("senderSnapshotDigest", v)
        None => ()
      }
      match msg.get("recordDigest") {
        Some(v) => out.set("recordDigest", v)
        None => ()
      }
    }
    None => ()
  }
  match msg.get("reactions") { Some(v) => out.set("reactions", v); None => () }
  match msg.get("annotations") { Some(v) => out.set("annotations", v); None => () }
  if !is_recalled {
    match q_state {
      Some(Null) | None => ()
      Some(v) => out.set("questionnaireState", v)
    }
    match cmd_result {
      Some(Null) | None => ()
      Some(v) => out.set("commandResult", v)
    }
  }
  if is_recalled || is_deleted {
    out.set("attachments", json_arr([]))
  } else {
    match obj_get_arr(msg, "attachments") {
      Some(atts) => {
        let enriched : Array[Json] = []
        for i = 0; i < atts.length(); i = i + 1 {
          match atts[i] {
            Object(am) => {
              let next_att = copy_obj_map(am)
              match msg.get("channelId") {
                Some(cid) => next_att.set("channelId", cid)
                None => ()
              }
              match msg.get("messageId") {
                Some(mid) => next_att.set("messageId", mid)
                None => ()
              }
              let kind_str = match att_kinds {
                Some(ks) =>
                  if i < ks.length() {
                    match ks[i] {
                      String(s) => s
                      _ => "file"
                    }
                  } else {
                    "file"
                  }
                None => "file"
              }
              next_att.set("kind", json_str(kind_str))
              enriched.push(json_obj(next_att))
            }
            other => enriched.push(other)
          }
        }
        out.set("attachments", json_arr(enriched))
      }
      None =>
        match msg.get("attachments") {
          Some(v) => out.set("attachments", v)
          None => ()
        }
    }
  }
  match obj_get_str(rich, "replyToMessageId") {
    Some(r) => if r.length() > 0 { out.set("replyToMessageId", json_str(r)) }
    None => ()
  }
  match rich_app_meta {
    Some(meta) => out.set("metadata", json_obj(meta))
    None => ()
  }
  match thread_obj {
    Some(t) => out.set("thread", json_obj(t))
    None => ()
  }
  stringify_json(json_obj(out))
}

///|
/// Validates a `threadSummary` shape (channelId, updatedAt, non-negative safe
/// integer replyCount) and caps replies to 2.
pub fn validate_product_thread_summary_json(summary_json : String) -> String {
  let summary = match parse_json_obj(summary_json) {
    Some(m) => m
    None => return "null"
  }
  let channel_id = match obj_get_str(summary, "channelId") {
    Some(s) => s
    None => ""
  }
  let updated_at = match obj_get_str(summary, "updatedAt") {
    Some(s) => s
    None => ""
  }
  let reply_count = match obj_get_num(summary, "replyCount") {
    Some(n) => n
    None => -1.0
  }
  if channel_id.length() == 0 ||
    updated_at.length() == 0 ||
    !is_nonneg_safe_int(reply_count) {
    return "null"
  }
  let valid_replies : Array[Json] = []
  match obj_get_arr(summary, "replies") {
    Some(arr) =>
      for i = 0; i < arr.length() && valid_replies.length() < 2; i = i + 1 {
        match arr[i] {
          Object(_) => valid_replies.push(arr[i])
          _ => ()
        }
      }
    None => ()
  }
  let out : Map[String, Json] = Map([])
  out.set("channelId", json_str(channel_id))
  out.set("updatedAt", json_str(updated_at))
  out.set("replyCount", json_num(reply_count))
  out.set("replies", json_arr(valid_replies))
  stringify_json(json_obj(out))
}

///|
/// Builds the canonical tombstone product message for recall/delete fanout.
pub fn build_tombstone_product_message_json(
  candidate_json : String,
  from_json : String,
  input_json : String,
) -> String {
  let candidate = match parse_json_obj(candidate_json) {
    Some(m) => m
    None => Map([])
  }
  let inp = match parse_json_obj(input_json) {
    Some(m) => m
    None => Map([])
  }
  let out : Map[String, Json] = Map([])
  match inp.get("messageId") { Some(v) => out.set("messageId", v); None => () }
  match inp.get("channelId") { Some(v) => out.set("channelId", v); None => () }
  match inp.get("sequence") { Some(v) => out.set("sequence", v); None => () }
  match inp.get("entityVersion") {
    Some(v) => out.set("entityVersion", v)
    None => ()
  }
  match obj_get_str(candidate, "position") {
    Some(pos) => if pos.length() > 0 { out.set("position", json_str(pos)) }
    None => ()
  }
  match obj_get_str(candidate, "parentMessageId") {
    Some(pid) => if pid.length() > 0 { out.set("parentMessageId", json_str(pid)) }
    None => ()
  }
  match parse_json_safe(from_json) {
    Some(f) => out.set("from", f)
    None => ()
  }
  out.set("body", json_str(""))
  match candidate.get("sentAt") { Some(v) => out.set("sentAt", v); None => () }
  let kind = match obj_get_str(inp, "kind") {
    Some(k) => k
    None => "recall"
  }
  if kind == "delete" {
    match inp.get("deletedAt") { Some(v) => out.set("deletedAt", v); None => () }
  } else {
    match inp.get("recalledAt") { Some(v) => out.set("recalledAt", v); None => () }
  }
  stringify_json(json_obj(out))
}

///|
/// Builds the moved product update payload, stripping any stale `afterMessageId`
/// and attaching `entityVersion`, new `afterMessageId`, and `movedBy`.
pub fn build_moved_product_update_json(
  product_json : String,
  entity_version_json : String,
  actor_snapshot_json : String,
  after_message_id : String?,
) -> String {
  let prod = match parse_json_obj(product_json) {
    Some(m) => copy_obj_map(m)
    None => return "null"
  }
  prod.remove("afterMessageId")
  match parse_json_safe(entity_version_json) {
    Some(ev) => prod.set("entityVersion", ev)
    None => ()
  }
  match after_message_id {
    Some(aid) => if aid.length() > 0 { prod.set("afterMessageId", json_str(aid)) }
    None => ()
  }
  match parse_json_obj(actor_snapshot_json) {
    Some(snap) => prod.set("movedBy", json_obj(snap))
    None => ()
  }
  stringify_json(json_obj(prod))
}

///|
/// Pure Markdown outline scanner & projector for `projectMessageOutlineCandidates`.
/// Input: JSON array of pre-decoded candidate records:
/// `[{ messageId, timelineSequence, position?, authorKind, messageKind,
///     body, isRetiredPlan, isOutlineEligible }]`
/// Scans lines tracking fenced code blocks (backticks/tildes) across messages,
/// extracting ATX h1–h3 headings and stripping inline Markdown formatting.
pub fn project_message_outline_entries_json(candidates_json : String) -> String {
  let candidates = match parse_json_arr(candidates_json) {
    Some(arr) => arr
    None => return "[]"
  }
  let entries : Array[Json] = []
  let mut active_fence_char = 0
  let mut active_fence_len = 0
  for idx = 0; idx < candidates.length(); idx = idx + 1 {
    let cand = match candidates[idx] {
      Object(m) => m
      _ => continue
    }
    let author_kind = match obj_get_str(cand, "authorKind") {
      Some(s) => s
      None => ""
    }
    let msg_kind = match obj_get_str(cand, "messageKind") {
      Some(s) => s
      None => ""
    }
    if author_kind == "system" ||
      msg_kind == "event" ||
      msg_kind == CHANNEL_ACTIVITY_MESSAGE_KIND ||
      msg_kind == CHANNEL_QUIET_MESSAGE_KIND {
      continue
    }
    let body = match obj_get_str(cand, "body") {
      Some(s) => s
      None => ""
    }
    if body.length() == 0 {
      continue
    }
    if obj_get_bool_or(cand, "isRetiredPlan", false) {
      continue
    }
    if !obj_get_bool_or(cand, "isOutlineEligible", true) {
      continue
    }
    let message_id = match obj_get_str(cand, "messageId") {
      Some(s) => s
      None => ""
    }
    let seq = match cand.get("timelineSequence") {
      Some(v) => v
      None => json_int(0)
    }
    let position = obj_get_str(cand, "position")
    let mut heading_index = 0
    let mut offset = 0
    let blen = body.length()
    while offset <= blen {
      let nl = index_of_str(body, "\n", offset)
      let line_end = if nl == -1 { blen } else { nl }
      let raw_line = slice_str(body, offset, line_end)
      let line = if raw_line.length() > 0 &&
        cu_at(raw_line, raw_line.length() - 1) == 0x0D {
        slice_str(raw_line, 0, raw_line.length() - 1)
      } else {
        raw_line
      }
      // Track fenced code blocks (up to 3 leading spaces + >=3 backticks or tildes)
      let (f_char, f_len, f_rest) = parse_fence_line(line)
      if active_fence_char != 0 {
        if f_char == active_fence_char &&
          f_len >= active_fence_len &&
          trim_js(f_rest).length() == 0 {
          active_fence_char = 0
          active_fence_len = 0
        }
      } else if f_char != 0 {
        // Backtick info string cannot contain backticks per CommonMark
        if f_char != 0x60 || index_of_str(f_rest, "`", 0) == -1 {
          active_fence_char = f_char
          active_fence_len = f_len
        }
      } else {
        let (level, raw_title) = parse_atx_heading(line)
        if level >= 1 && level <= 3 {
          let title = strip_outline_heading_markdown(raw_title)
          if title.length() > 0 {
            let entry : Map[String, Json] = Map([])
            entry.set("level", json_int(level))
            entry.set("title", json_str(title))
            entry.set("messageId", json_str(message_id))
            entry.set("sequence", seq)
            match position {
              Some(p) => if p.length() > 0 { entry.set("position", json_str(p)) }
              None => ()
            }
            entry.set("headingIndexInMessage", json_int(heading_index))
            entries.push(json_obj(entry))
            heading_index = heading_index + 1
          }
        }
      }
      if nl == -1 {
        break
      }
      offset = nl + 1
    }
  }
  stringify_json(json_arr(entries))
}

///|
fn parse_fence_line(line : String) -> (Int, Int, String) {
  let len = line.length()
  let mut i = 0
  let mut spaces = 0
  while i < len && cu_at(line, i) == 0x20 && spaces < 3 {
    i = i + 1
    spaces = spaces + 1
  }
  if i >= len {
    return (0, 0, "")
  }
  let ch = cu_at(line, i)
  if ch != 0x60 && ch != 0x7E {
    return (0, 0, "")
  }
  let mut run = 0
  while i < len && cu_at(line, i) == ch {
    i = i + 1
    run = run + 1
  }
  if run < 3 {
    return (0, 0, "")
  }
  (ch, run, slice_str(line, i, len))
}

///|
fn parse_atx_heading(line : String) -> (Int, String) {
  let len = line.length()
  let mut i = 0
  let mut spaces = 0
  while i < len && cu_at(line, i) == 0x20 && spaces < 3 {
    i = i + 1
    spaces = spaces + 1
  }
  let mut level = 0
  while i < len && cu_at(line, i) == 0x23 {
    i = i + 1
    level = level + 1
  }
  if level < 1 || level > 6 {
    return (0, "")
  }
  if i < len && cu_at(line, i) != 0x20 && cu_at(line, i) != 0x09 {
    return (0, "")
  }
  let mut content = trim_js(slice_str(line, i, len))
  // Strip optional CommonMark closing `#` sequence preceded by whitespace
  let clen = content.length()
  if clen > 0 && cu_at(content, clen - 1) == 0x23 {
    let mut end = clen
    while end > 0 && cu_at(content, end - 1) == 0x23 {
      end = end - 1
    }
    if end == 0 {
      content = ""
    } else if cu_at(content, end - 1) == 0x20 || cu_at(content, end - 1) == 0x09 {
      content = trim_js(slice_str(content, 0, end))
    }
  }
  (level, content)
}

///|
fn strip_outline_heading_markdown(raw : String) -> String {
  let len = raw.length()
  let sb = StringBuilder()
  let mut i = 0
  while i < len {
    let c = cu_at(raw, i)
    // Inline markdown image/link: ![alt](url) or [label](url)
    if (c == 0x21 && i + 1 < len && cu_at(raw, i + 1) == 0x5B) || c == 0x5B {
      let bracket_start = if c == 0x21 { i + 1 } else { i }
      let close_bracket = index_of_str(raw, "]", bracket_start + 1)
      if close_bracket > bracket_start &&
        close_bracket + 1 < len &&
        cu_at(raw, close_bracket + 1) == 0x28 {
        let close_paren = index_of_str(raw, ")", close_bracket + 2)
        if close_paren > close_bracket + 1 {
          sb.write_string(slice_str(raw, bracket_start + 1, close_bracket))
          i = close_paren + 1
          continue
        }
      }
    }
    // Strip inline code backticks, bold/italic/strikethrough markers
    if c == 0x60 || c == 0x2A || c == 0x5F || c == 0x7E {
      i = i + 1
      continue
    }
    sb.write_string(slice_str(raw, i, i + 1))
    i = i + 1
  }
  trim_js(collapse_ws_to_space(sb.to_string()))
}
