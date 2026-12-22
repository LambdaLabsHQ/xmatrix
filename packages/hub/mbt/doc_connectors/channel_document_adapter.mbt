///|
pub(all) struct UniqueTextSpanResult {
  ok : Bool
  code : String
  start : Int
  end : Int
  matchCount : Int
}

///|
pub(all) struct WindowTokenAlignmentPrep {
  isEmptyToken : Bool
  validSubslice : Bool
  firstChunkIndex : Int
  lastChunkIndex : Int
  offsetShift : Int
  actualTotalChars : Int
  firstBlockMatches : Bool
  lastBlockMatches : Bool
}

///|
pub(all) struct ChunkSpanIndices {
  startIdx : Int
  endIdx : Int
}

///|
fn is_fence_open_marker(line : String) -> (Int, Int)? {
  let len = line.length()
  let mut i = 0
  let mut ws = 0
  while i < len && ws < 3 && (cu_at(line, i) == 32 || cu_at(line, i) == 9) {
    i = i + 1
    ws = ws + 1
  }
  if i >= len {
    return None
  }
  let ch = cu_at(line, i)
  if ch != 96 && ch != 126 {
    return None
  }
  let start = i
  while i < len && cu_at(line, i) == ch {
    i = i + 1
  }
  let count = i - start
  if count >= 3 {
    Some((ch, count))
  } else {
    None
  }
}

///|
fn contains_page_colon_ci(s : String) -> Bool {
  let len = s.length()
  let mut i = 0
  while i + 5 <= len {
    let c0 = cu_at(s, i)
    if (c0 == 112 || c0 == 80) &&
      (cu_at(s, i + 1) == 97 || cu_at(s, i + 1) == 65) &&
      (cu_at(s, i + 2) == 103 || cu_at(s, i + 2) == 71) &&
      (cu_at(s, i + 3) == 101 || cu_at(s, i + 3) == 69) &&
      cu_at(s, i + 4) == 58 {
      return true
    }
    i = i + 1
  }
  false
}

///|
#export_name("scanTransclusionCandidateLinesJson")
pub fn scan_transclusion_candidate_lines_json(body : String) -> String {
  if !contains_page_colon_ci(body) {
    return "[]"
  }
  let out : Array[Json] = []
  let len = body.length()
  let mut fence_char = 0
  let mut fence_len = 0
  let mut offset = 0
  while offset <= len {
    let nl = index_of_char(body, 10, offset)
    let line_end = if nl < 0 { len } else { nl }
    let raw_line = sub_str(body, offset, line_end)
    let line = if raw_line.length() > 0 &&
      cu_at(raw_line, raw_line.length() - 1) == 13 {
      sub_str(raw_line, 0, raw_line.length() - 1)
    } else {
      raw_line
    }
    match is_fence_open_marker(line) {
      Some((ch, count)) =>
        if fence_char == 0 {
          fence_char = ch
          fence_len = count
        } else if ch == fence_char &&
          count >= fence_len &&
          js_trim(line).length() == count {
          fence_char = 0
          fence_len = 0
        }
      None =>
        if fence_char == 0 && contains_page_colon_ci(line) {
          let entry : Map[String, Json] = Map([])
          entry["offset"] = Json::number(offset.to_double())
          entry["line"] = Json::string(line)
          out.push(Json::object(entry))
        }
    }
    if nl < 0 {
      break
    }
    offset = nl + 1
  }
  Json::array(out).stringify()
}

///|
#export_name("isCollaborativeEditableChunkJson")
pub fn is_collaborative_editable_chunk_json(
  chunk_sentinel_json : String,
  is_read_only_kind : Bool,
) -> Bool {
  let chunk = match unwrap_sentinel_envelope(chunk_sentinel_json) {
    Some(v) => j_obj(v).unwrap_or(Map([]))
    None => return true
  }
  match j_get_str(chunk, "authorKind") {
    Some(ak) => if ak != "user" && ak != "agent" { return false }
    None => ()
  }
  match j_get_str(chunk, "messageKind") {
    Some(mk) =>
      if is_read_only_kind || mk != "xmatrix.message.text" {
        return false
      }
    None => ()
  }
  match j_get_obj(chunk, "metadata") {
    Some(meta) => {
      if j_get_str(meta, "provenance") == Some("system_fact") ||
        j_get_bool(meta, "isEvent") == Some(true) {
        return false
      }
      match meta.get("xmatrixQuestionnaire") {
        Some(Object(_)) => return false
        _ => ()
      }
    }
    None => ()
  }
  true
}

///|
#export_name("locateUniqueTextSpanMbt")
pub fn locate_unique_text_span_mbt(
  text : String,
  needle : String,
  has_before : Bool,
  context_before : String,
  has_after : Bool,
  context_after : String,
) -> UniqueTextSpanResult {
  let nlen = needle.length()
  if nlen == 0 {
    return { ok: false, code: "target_not_found", start: 0, end: 0, matchCount: 0 }
  }
  let tlen = text.length()
  let matches : Array[Int] = []
  let mut search_from = 0
  let blen = context_before.length()
  let alen = context_after.length()
  while search_from <= tlen - nlen {
    let idx = index_of_str(text, needle, search_from)
    if idx < 0 {
      break
    }
    let before_ok = if !has_before || blen == 0 {
      true
    } else {
      let bstart = if idx - blen > 0 { idx - blen } else { 0 }
      sub_str(text, bstart, idx) == context_before
    }
    let end_idx = idx + nlen
    let after_ok = if !has_after || alen == 0 {
      true
    } else {
      sub_str(text, end_idx, end_idx + alen) == context_after
    }
    if before_ok && after_ok {
      matches.push(idx)
      if matches.length() > 2 {
        break
      }
    }
    search_from = idx + 1
  }
  if matches.length() == 0 {
    return { ok: false, code: "target_not_found", start: 0, end: 0, matchCount: 0 }
  }
  if matches.length() > 1 {
    return {
      ok: false,
      code: "ambiguous_match",
      start: 0,
      end: 0,
      matchCount: matches.length(),
    }
  }
  let s = matches[0]
  { ok: true, code: "", start: s, end: s + nlen, matchCount: 1 }
}

///|
#export_name("prepareWindowTokenAlignment")
pub fn prepare_window_token_alignment(
  chunk_ids : FixedArray[String],
  chunk_starts : FixedArray[Int],
  chunk_ends : FixedArray[Int],
  total_chars : Int,
  has_first_block : Bool,
  first_block_id : String,
  has_last_block : Bool,
  last_block_id : String,
) -> WindowTokenAlignmentPrep {
  let n = chunk_ids.length()
  if !has_first_block && !has_last_block {
    return {
      isEmptyToken: true,
      validSubslice: n == 0,
      firstChunkIndex: 0,
      lastChunkIndex: -1,
      offsetShift: 0,
      actualTotalChars: total_chars,
      firstBlockMatches: n == 0,
      lastBlockMatches: n == 0,
    }
  }
  let mut first_idx = -1
  if has_first_block && first_block_id.length() > 0 {
    for i = 0; i < n; i = i + 1 {
      if chunk_ids[i] == first_block_id {
        first_idx = i
        break
      }
    }
  }
  let mut last_idx = -1
  if has_last_block && last_block_id.length() > 0 {
    for i = 0; i < n; i = i + 1 {
      if chunk_ids[i] == last_block_id {
        last_idx = i
        break
      }
    }
  }
  let valid_subslice = first_idx >= 0 && last_idx >= first_idx
  let subslice_chars = if valid_subslice {
    chunk_ends[last_idx] - chunk_starts[first_idx]
  } else {
    -1
  }
  {
    isEmptyToken: false,
    validSubslice: valid_subslice,
    firstChunkIndex: first_idx,
    lastChunkIndex: last_idx,
    offsetShift: if valid_subslice { chunk_starts[first_idx] } else { 0 },
    actualTotalChars: if valid_subslice { subslice_chars } else { total_chars },
    firstBlockMatches: valid_subslice && chunk_ids[first_idx] == first_block_id,
    lastBlockMatches: valid_subslice && chunk_ids[last_idx] == last_block_id,
  }
}

///|
#export_name("findChunkIndicesForSpan")
pub fn find_chunk_indices_for_span(
  chunk_starts : FixedArray[Int],
  chunk_ends : FixedArray[Int],
  start_doc : Int,
  end_doc : Int,
) -> ChunkSpanIndices {
  let n = chunk_starts.length()
  if n == 0 {
    return { startIdx: 0, endIdx: 0 }
  }
  let mut start_idx = 0
  for i = 0; i < n; i = i + 1 {
    if chunk_starts[i] <= start_doc {
      start_idx = i
    } else {
      break
    }
  }
  let mut end_idx = n - 1
  for j = start_idx; j < n; j = j + 1 {
    if end_doc <= chunk_ends[j] {
      end_idx = j
      break
    }
  }
  { startIdx: start_idx, endIdx: end_idx }
}

///|
fn is_valid_stored_attachment(rec : Map[String, Json]) -> Bool {
  match
    (
      j_get_str(rec, "id"),
      j_get_str(rec, "objectKey"),
      j_get_str(rec, "contentHash"),
      j_get_num(rec, "size"),
      j_get_str(rec, "mimeType"),
      j_get_str(rec, "name"),
    ) {
    (Some(id), Some(ok), Some(ch), Some(sz), Some(mt), Some(nm)) =>
      id.length() > 0 &&
      ok.length() > 0 &&
      ch.length() > 0 &&
      is_finite_double(sz) &&
      mt.length() > 0 &&
      nm.length() > 0
    _ => false
  }
}

///|
fn compare_msg_pos(pos_a : String, id_a : String, pos_b : String, id_b : String) -> Int {
  let c = compare_strings(pos_a, pos_b)
  if c != 0 { c } else { compare_strings(id_a, id_b) }
}

///|
#export_name("projectChannelDocumentWindowJson")
pub fn project_channel_document_window_json(
  channel_id : String,
  prepared_messages_json : String,
  has_older : Bool,
  has_history_head : Bool,
  history_head_seq : Double,
  has_content_rev : Bool,
  content_rev : Double,
) -> String {
  let messages = match parse_json_opt(prepared_messages_json) {
    Some(Array(a)) => a
    _ => []
  }
  let chunks : Array[Json] = []
  let blocks : Array[Json] = []
  let parts : Array[String] = []
  let mut cursor = 0
  let mut has_earliest_seq = false
  let mut earliest_seq = 0.0
  let mut earliest_pos : (String, String)? = None
  let mut latest_pos : (String, String)? = None
  let mut recalled_carrier : String? = None
  let mut first_chunk_id : String? = None
  let mut last_chunk_id : String? = None

  for item in messages {
    let msg = match item {
      Object(m) => m
      _ => continue
    }
    let message_id = j_get_str(msg, "messageId").unwrap_or("")
    match j_get_num(msg, "sequence") {
      Some(seq) =>
        if is_finite_double(seq) && seq > 0.0 {
          if !has_earliest_seq || seq < earliest_seq {
            has_earliest_seq = true
            earliest_seq = seq
          }
        }
      None => ()
    }
    match j_get_str(msg, "effectivePosition") {
      Some(pos) =>
        if message_id.length() > 0 {
          match earliest_pos {
            None => earliest_pos = Some((pos, message_id))
            Some((ep, eid)) =>
              if compare_msg_pos(pos, message_id, ep, eid) < 0 {
                earliest_pos = Some((pos, message_id))
              }
          }
          match latest_pos {
            None => latest_pos = Some((pos, message_id))
            Some((lp, lid)) =>
              if compare_msg_pos(pos, message_id, lp, lid) > 0 {
                latest_pos = Some((pos, message_id))
              }
          }
        }
      None => ()
    }
    let recalled = j_get_bool(msg, "isRecalled").unwrap_or(false)
    let deleted = j_get_bool(msg, "isDeleted").unwrap_or(false)
    let editable = j_get_bool(msg, "editable").unwrap_or(true)
    if recalled && !deleted && message_id.length() > 0 && editable {
      recalled_carrier = Some(message_id)
    }
    if j_get_bool(msg, "visible") != Some(true) {
      continue
    }
    if chunks.length() > 0 {
      parts.push("\n\n")
      cursor = cursor + 2
    }
    let body = j_get_str(msg, "body").unwrap_or("")
    let start = cursor
    let end = start + body.length()

    let raw_atts = j_get_arr(msg, "attachments").unwrap_or([])
    let norm_atts : Array[Json] = []
    let proj_atts : Array[Json] = []
    let media_refs = j_get_arr(msg, "attachmentMediaRefs").unwrap_or([])
    for ai = 0; ai < raw_atts.length(); ai = ai + 1 {
      match raw_atts[ai] {
        Object(am) =>
          if is_valid_stored_attachment(am) {
            norm_atts.push(Json::object(am))
            let slot = norm_atts.length()
            let pa : Map[String, Json] = Map([])
            pa["id"] = am.get("id").unwrap()
            pa["slot"] = Json::number(slot.to_double())
            pa["contentHash"] = am.get("contentHash").unwrap()
            pa["mimeType"] = am.get("mimeType").unwrap()
            pa["name"] = am.get("name").unwrap()
            pa["size"] = am.get("size").unwrap()
            if ai < media_refs.length() {
              if media_refs[ai] is String(mr) && mr.length() > 0 {
                pa["mediaRef"] = Json::string(mr)
              }
            }
            proj_atts.push(Json::object(pa))
          }
        _ => ()
      }
    }
    let has_attachments = j_get_bool(msg, "hasAttachments") == Some(true) ||
      raw_atts.length() > 0
    let transclusions = j_get_arr(msg, "transclusions").unwrap_or([])
    let entity_version : Double? = match j_get_num(msg, "entityVersion") {
      Some(ev) => if is_safe_int_double(ev) && ev > 0.0 { Some(ev) } else { None }
      None => None
    }

    let chunk_obj : Map[String, Json] = Map([])
    chunk_obj["chunkId"] = Json::string(message_id)
    match j_get_num(msg, "sequence") {
      Some(seq) => chunk_obj["sequence"] = Json::number(seq)
      None => ()
    }
    match entity_version {
      Some(ev) => chunk_obj["entityVersion"] = Json::number(ev)
      None => ()
    }
    chunk_obj["start"] = Json::number(start.to_double())
    chunk_obj["end"] = Json::number(end.to_double())
    chunk_obj["body"] = Json::string(body)
    chunk_obj["editable"] = Json::boolean(editable)
    match j_get_arr(msg, "annotations") {
      Some(anns) =>
        if anns.length() > 0 {
          chunk_obj["annotations"] = Json::array(anns)
        }
      None => ()
    }
    if norm_atts.length() > 0 {
      chunk_obj["attachments"] = Json::array(norm_atts)
    }
    if has_attachments {
      chunk_obj["hasAttachments"] = Json::boolean(true)
    }
    if transclusions.length() > 0 {
      chunk_obj["transclusions"] = Json::array(transclusions)
    }
    chunks.push(Json::object(chunk_obj))

    let block_obj : Map[String, Json] = Map([])
    block_obj["blockId"] = Json::string(message_id)
    block_obj["start"] = Json::number(start.to_double())
    block_obj["end"] = Json::number(end.to_double())
    match entity_version {
      Some(ev) => block_obj["entityVersion"] = Json::number(ev)
      None => ()
    }
    block_obj["editable"] = Json::boolean(editable)
    block_obj["hasAttachments"] = Json::boolean(has_attachments)
    if proj_atts.length() > 0 {
      block_obj["attachments"] = Json::array(proj_atts)
    }
    if transclusions.length() > 0 {
      if transclusions[0] is Object(tm) {
        let tr : Map[String, Json] = Map([])
        match j_get_str(tm, "pageId") {
          Some(pid) => tr["pageId"] = Json::string(pid)
          None => ()
        }
        match j_get_str(tm, "sectionSlug") {
          Some(ss) => if ss.length() > 0 { tr["sectionSlug"] = Json::string(ss) }
          None => ()
        }
        block_obj["transclusion"] = Json::object(tr)
      }
      block_obj["transclusions"] = Json::array(transclusions)
    }
    blocks.push(Json::object(block_obj))

    if first_chunk_id is None {
      first_chunk_id = Some(message_id)
    }
    last_chunk_id = Some(message_id)
    parts.push(body)
    cursor = end
  }

  let text = join_strings(parts, "")
  let resolved_rev = if has_content_rev &&
    is_safe_int_double(content_rev) &&
    content_rev >= 0.0 {
    content_rev
  } else {
    0.0
  }
  let win_token : Map[String, Json] = Map([])
  win_token["contentRevision"] = Json::number(resolved_rev)
  win_token["firstBlockId"] = match first_chunk_id {
    Some(id) => Json::string(id)
    None => Json::null()
  }
  win_token["lastBlockId"] = match last_chunk_id {
    Some(id) => Json::string(id)
    None => Json::null()
  }
  win_token["totalChars"] = Json::number(text.length().to_double())

  let view : Map[String, Json] = Map([])
  view["channelId"] = Json::string(channel_id)
  view["text"] = Json::string(text)
  view["totalChars"] = Json::number(text.length().to_double())
  view["hasOlder"] = Json::boolean(has_older)
  if has_older && has_earliest_seq {
    view["beforeCursor"] = Json::number(earliest_seq)
  }
  if has_older {
    match earliest_pos {
      Some((ep, eid)) => {
        view["beforePosition"] = Json::string(ep)
        view["beforeMessageId"] = Json::string(eid)
      }
      None => ()
    }
  }
  match earliest_pos {
    Some((ep, _)) => view["windowStartPosition"] = Json::string(ep)
    None => ()
  }
  match latest_pos {
    Some((lp, _)) => view["windowEndPosition"] = Json::string(lp)
    None => ()
  }
  if has_history_head &&
    is_safe_int_double(history_head_seq) &&
    history_head_seq >= 0.0 {
    view["historyHeadSequence"] = Json::number(history_head_seq)
  }
  view["contentRevision"] = Json::number(resolved_rev)
  view["windowToken"] = Json::object(win_token)
  view["blocks"] = Json::array(blocks)

  let out : Map[String, Json] = Map([])
  out["view"] = Json::object(view)
  out["chunks"] = Json::array(chunks)
  if chunks.length() == 0 {
    match recalled_carrier {
      Some(rc) => out["recalledCarrierBlockId"] = Json::string(rc)
      None => ()
    }
  }
  Json::object(out).stringify()
}

///|
fn resolve_endpoint_offset(
  chunks : Array[Map[String, Json]],
  has_older : Bool,
  endpoint : Map[String, Json],
  offset_shift : Int,
  has_validated_token : Bool,
  slice_start : Int,
  slice_end : Int,
) -> Result[Int, (String, String)] {
  let mismatch_err = (
    "window_mismatch", "Endpoint disagrees with the read window.",
  )
  match j_get_str(endpoint, "blockId") {
    Some(block_id) => {
      let mut found : Map[String, Json]? = None
      for c in chunks {
        if j_get_str(c, "chunkId") == Some(block_id) {
          found = Some(c)
          break
        }
      }
      let chunk = match found {
        Some(c) => c
        None =>
          return Err(
            (
              "target_not_found",
              "Block " + block_id + " is not in the active document window.",
            ),
          )
      }
      let local_d = j_get_num(endpoint, "charOffset").unwrap_or(0.0)
      let body_len = j_get_str(chunk, "body").unwrap_or("").length()
      let c_start = j_get_num(chunk, "start").unwrap_or(0.0).to_int()
      let c_end = j_get_num(chunk, "end").unwrap_or(0.0).to_int()
      if !is_safe_int_double(local_d) ||
        local_d < 0.0 ||
        local_d > body_len.to_double() ||
        c_start < slice_start ||
        c_end > slice_end {
        return Err(mismatch_err)
      }
      let doc_offset = c_start + local_d.to_int()
      match j_get_num(endpoint, "docOffset") {
        Some(doff) =>
          if offset_shift.to_double() + doff != doc_offset.to_double() {
            return Err(mismatch_err)
          }
        None => ()
      }
      Ok(doc_offset)
    }
    None =>
      match j_get_num(endpoint, "docOffset") {
        Some(doff) => {
          if has_older && !has_validated_token {
            return Err(
              (
                "window_mismatch",
                "Window-relative docOffset on a partial document requires windowToken or blockId.",
              ),
            )
          }
          let shifted = offset_shift.to_double() + doff
          if !is_safe_int_double(shifted) ||
            shifted < slice_start.to_double() ||
            shifted > slice_end.to_double() {
            return Err(mismatch_err)
          }
          Ok(shifted.to_int())
        }
        None =>
          Err(
            (
              "target_not_found",
              "Document endpoint is missing blockId or docOffset.",
            ),
          )
      }
  }
}

///|
#export_name("planLocateDocumentAnchorJson")
pub fn plan_locate_document_anchor_json(
  window_json : String,
  query_json : String,
  offset_shift : Int,
  has_validated_token : Bool,
  slice_start : Int,
  slice_end : Int,
) -> String {
  let err_resp = fn(code : String, msg : String) -> String {
    let m : Map[String, Json] = Map([])
    m["ok"] = Json::boolean(false)
    m["code"] = Json::string(code)
    m["error"] = Json::string(msg)
    Json::object(m).stringify()
  }
  let win = match parse_json_opt(window_json) {
    Some(Object(m)) => m
    _ => return err_resp("target_not_found", "Document has no visible content yet.")
  }
  let chunks_arr = j_get_arr(win, "chunks").unwrap_or([])
  if chunks_arr.length() == 0 {
    return err_resp("target_not_found", "Document has no visible content yet.")
  }
  let chunks : Array[Map[String, Json]] = []
  for c in chunks_arr {
    if c is Object(cm) {
      chunks.push(cm)
    }
  }
  let view = j_get_obj(win, "view").unwrap_or(Map([]))
  let doc_text = j_get_str(view, "text").unwrap_or("")
  let has_older = j_get_bool(view, "hasOlder").unwrap_or(false)
  let query = match parse_json_opt(query_json) {
    Some(Object(m)) => m
    _ => Map([])
  }

  let range_opt : Map[String, Json]? = match j_get_obj(query, "range") {
    Some(r) => Some(r)
    None =>
      match j_get_str(query, "startBlockId") {
        Some(sbid) => {
          let sco = j_get_num(query, "startCharOffset").unwrap_or(0.0)
          let ebid = j_get_str(query, "endBlockId").unwrap_or(sbid)
          let eco = j_get_num(query, "endCharOffset").unwrap_or(sco)
          let anchor_ep : Map[String, Json] = Map([])
          anchor_ep["blockId"] = Json::string(sbid)
          anchor_ep["charOffset"] = Json::number(sco)
          let focus_ep : Map[String, Json] = Map([])
          focus_ep["blockId"] = Json::string(ebid)
          focus_ep["charOffset"] = Json::number(eco)
          let r : Map[String, Json] = Map([])
          r["anchor"] = Json::object(anchor_ep)
          r["focus"] = Json::object(focus_ep)
          Some(r)
        }
        None => None
      }
  }

  match range_opt {
    Some(range) => {
      let anchor_ep = j_get_obj(range, "anchor").unwrap_or(Map([]))
      let focus_ep = j_get_obj(range, "focus").unwrap_or(Map([]))
      let a = match
        resolve_endpoint_offset(
          chunks, has_older, anchor_ep, offset_shift, has_validated_token, slice_start,
          slice_end,
        ) {
        Ok(v) => v
        Err((code, msg)) => return err_resp(code, msg)
      }
      let b = match
        resolve_endpoint_offset(
          chunks, has_older, focus_ep, offset_shift, has_validated_token, slice_start,
          slice_end,
        ) {
        Ok(v) => v
        Err((code, msg)) => return err_resp(code, msg)
      }
      let quotes : Array[Json] = []
      match j_get_str(range, "quote") {
        Some(q) => quotes.push(Json::string(q))
        None => ()
      }
      match j_get_str(query, "quote") {
        Some(q) => quotes.push(Json::string(q))
        None => ()
      }
      let out : Map[String, Json] = Map([])
      out["ok"] = Json::boolean(true)
      out["clamp"] = Json::boolean(false)
      out["rawAnchorDoc"] = Json::number(a.to_double())
      out["rawFocusDoc"] = Json::number(b.to_double())
      out["expectedQuotes"] = Json::array(quotes)
      out["quoteConflictMsg"] = Json::string(
        "Selected passage changed since it was read.",
      )
      return Json::object(out).stringify()
    }
    None => ()
  }

  let has_doc_offset = match query.get("docOffset") {
    Some(Number(_)) => true
    _ => false
  }
  match (j_get_str(query, "quote"), has_doc_offset) {
    (Some(quote), false) => {
      let target_text = sub_str(doc_text, slice_start, slice_end)
      let cb = j_get_str(query, "contextBefore")
      let ca = j_get_str(query, "contextAfter")
      let found = locate_unique_text_span_mbt(
        target_text,
        quote,
        cb is Some(_),
        cb.unwrap_or(""),
        ca is Some(_),
        ca.unwrap_or(""),
      )
      if !found.ok {
        let msg = if found.code == "ambiguous_match" {
          "Quote matches multiple passages in the document; include more surrounding text."
        } else {
          "Quote was not found in the current document window."
        }
        return err_resp(found.code, msg)
      }
      let out : Map[String, Json] = Map([])
      out["ok"] = Json::boolean(true)
      out["clamp"] = Json::boolean(false)
      out["rawAnchorDoc"] = Json::number((slice_start + found.start).to_double())
      out["rawFocusDoc"] = Json::number((slice_start + found.end).to_double())
      out["expectedQuotes"] = Json::array([])
      out["quoteConflictMsg"] = Json::string("")
      return Json::object(out).stringify()
    }
    _ => ()
  }

  if has_older && !has_validated_token {
    return err_resp(
      "window_mismatch",
      "Bare docOffset on a paginated document window requires windowToken so offsets never bind to the wrong passage.",
    )
  }
  let q_off = j_get_num(query, "docOffset").unwrap_or(0.0).to_int()
  let q_end = j_get_num(query, "docEnd").unwrap_or(q_off.to_double()).to_int()
  let raw_start = offset_shift + q_off
  let raw_end = offset_shift + q_end
  if has_validated_token &&
    (raw_start < slice_start || raw_end > slice_end || raw_end < raw_start) {
    return err_resp(
      "window_mismatch", "Document offsets exceed the validated windowToken bounds.",
    )
  }
  let quotes : Array[Json] = []
  match j_get_str(query, "quote") {
    Some(q) => quotes.push(Json::string(q))
    None => ()
  }
  let out : Map[String, Json] = Map([])
  out["ok"] = Json::boolean(true)
  out["clamp"] = Json::boolean(true)
  out["rawAnchorDoc"] = Json::number(raw_start.to_double())
  out["rawFocusDoc"] = Json::number(raw_end.to_double())
  out["expectedQuotes"] = Json::array(quotes)
  out["quoteConflictMsg"] = Json::string(
    "Passage at requested offset does not match expected quote.",
  )
  Json::object(out).stringify()
}

///|
fn is_canonical_att_place(ref_str : String) -> Bool {
  let len = ref_str.length()
  if len == 0 {
    return false
  }
  let first = cu_at(ref_str, 0)
  if first < 49 || first > 57 {
    return false
  }
  for i = 1; i < len; i = i + 1 {
    if !is_ascii_digit(cu_at(ref_str, i)) {
      return false
    }
  }
  true
}

///|
priv struct AttRefMatch {
  start : Int
  end : Int
  alt : String
  ref_str : String
  is_canonical : Bool
}

///|
fn is_fence_close_line(line : String, fence_char : Int, fence_len : Int) -> Bool {
  let len = line.length()
  let mut i = 0
  let mut ws = 0
  while i < len && ws < 3 && is_js_space(cu_at(line, i)) {
    i = i + 1
    ws = ws + 1
  }
  let mut count = 0
  while i < len && cu_at(line, i) == fence_char {
    i = i + 1
    count = count + 1
  }
  if count < fence_len {
    return false
  }
  while i < len && is_js_space(cu_at(line, i)) {
    i = i + 1
  }
  i == len
}

///|
fn parse_fence_open_att(line : String) -> (Int, Int)? {
  let len = line.length()
  let mut i = 0
  let mut ws = 0
  while i < len && ws < 3 && is_js_space(cu_at(line, i)) {
    i = i + 1
    ws = ws + 1
  }
  if i >= len {
    return None
  }
  let ch = cu_at(line, i)
  if ch != 96 && ch != 126 {
    return None
  }
  let start = i
  while i < len && cu_at(line, i) == ch {
    i = i + 1
  }
  let count = i - start
  if count < 3 {
    return None
  }
  if ch == 96 {
    for j = i; j < len; j = j + 1 {
      if cu_at(line, j) == 96 {
        return None
      }
    }
  }
  Some((ch, count))
}

///|
fn find_attachment_ref_matches(markdown : String) -> Array[AttRefMatch] {
  if index_of_str(markdown, "](attachment:", 0) < 0 {
    return []
  }
  let matches : Array[AttRefMatch] = []
  let len = markdown.length()
  let mut offset = 0
  let mut fence_char = 0
  let mut fence_len = 0

  while offset <= len {
    let nl = index_of_char(markdown, 10, offset)
    let line_end = if nl < 0 { len } else { nl }
    let line = sub_str(markdown, offset, line_end)
    let line_start = offset
    let line_len = line.length()

    if fence_len > 0 {
      if is_fence_close_line(line, fence_char, fence_len) {
        fence_char = 0
        fence_len = 0
      }
      if nl < 0 {
        break
      }
      offset = nl + 1
      continue
    }

    match parse_fence_open_att(line) {
      Some((ch, count)) => {
        fence_char = ch
        fence_len = count
        if nl < 0 {
          break
        }
        offset = nl + 1
        continue
      }
      None => ()
    }

    if index_of_str(line, "](attachment:", 0) >= 0 {
      let code_spans : Array[(Int, Int)] = []
      let mut cur = 0
      while cur < line_len {
        if cu_at(line, cur) == 96 {
          let mut ticks = 1
          while cur + ticks < line_len && cu_at(line, cur + ticks) == 96 {
            ticks = ticks + 1
          }
          let mut search_from = cur + ticks
          let mut closed_at = -1
          while search_from <= line_len - ticks {
            let mut found = -1
            for s = search_from; s <= line_len - ticks; s = s + 1 {
              let mut eq = true
              for k = 0; k < ticks; k = k + 1 {
                if cu_at(line, s + k) != 96 {
                  eq = false
                  break
                }
              }
              if eq {
                found = s
                break
              }
            }
            if found < 0 {
              break
            }
            let prev_tick = found > 0 && cu_at(line, found - 1) == 96
            let next_tick = found + ticks < line_len &&
              cu_at(line, found + ticks) == 96
            if !prev_tick && !next_tick {
              closed_at = found + ticks
              break
            }
            search_from = found + 1
          }
          if closed_at > 0 {
            code_spans.push((cur, closed_at))
            cur = closed_at
            continue
          }
          cur = cur + ticks
          continue
        }
        cur = cur + 1
      }

      let in_code_span = fn(idx : Int) -> Bool {
        for sp in code_spans {
          if idx >= sp.0 && idx < sp.1 {
            return true
          }
        }
        false
      }

      let mut pos = 0
      while pos < line_len {
        if cu_at(line, pos) == 33 &&
          pos + 1 < line_len &&
          cu_at(line, pos + 1) == 91 {
          let alt_start = pos + 2
          let mut j = alt_start
          let mut closed_bracket = false
          while j < line_len {
            let cj = cu_at(line, j)
            if cj == 92 && j + 1 < line_len && cu_at(line, j + 1) != 10 {
              j = j + 2
              continue
            }
            if cj == 93 {
              closed_bracket = true
              break
            }
            if cj == 10 {
              break
            }
            j = j + 1
          }
          if closed_bracket && starts_with_at(line, j, "](attachment:") {
            let ref_start = j + 13
            let mut r = ref_start
            while r < line_len {
              let cr = cu_at(line, r)
              if is_js_space(cr) || cr == 40 || cr == 41 {
                break
              }
              r = r + 1
            }
            if r > ref_start && r < line_len && cu_at(line, r) == 41 {
              if !in_code_span(pos) {
                let alt = sub_str(line, alt_start, j)
                let ref_str = sub_str(line, ref_start, r)
                matches.push({
                  start: line_start + pos,
                  end: line_start + r + 1,
                  alt,
                  ref_str,
                  is_canonical: is_canonical_att_place(ref_str),
                })
              }
              pos = r + 1
              continue
            }
          }
        }
        pos = pos + 1
      }
    }

    if nl < 0 {
      break
    }
    offset = nl + 1
  }
  matches
}

///|
fn remap_att_slot_refs_internal(
  body : String,
  slot_map : Map[Int, Int],
  start : Int,
  end : Int,
) -> String {
  let slice = sub_str(body, start, end)
  if index_of_str(slice, "](attachment:", 0) < 0 || slot_map.length() == 0 {
    return slice
  }
  let matches = find_attachment_ref_matches(body)
  let sb = StringBuilder()
  let mut cursor = 0
  let mut any = false
  for m in matches {
    if !m.is_canonical || m.start < start || m.end > end {
      continue
    }
    match parse_int64_strict(m.ref_str) {
      Some(old_i64) => {
        let old_slot = old_i64.to_int()
        match slot_map.get(old_slot) {
          Some(new_slot) =>
            if new_slot != old_slot {
              let rel_start = m.start - start
              let rel_end = m.end - start
              if rel_start >= cursor {
                sb.write_string(sub_str(slice, cursor, rel_start))
                sb.write_string("![" + m.alt + "](attachment:" + new_slot.to_string() + ")")
                cursor = rel_end
                any = true
              }
            }
          None => ()
        }
      }
      None => ()
    }
  }
  if !any {
    return slice
  }
  sb.write_string(sub_str(slice, cursor, slice.length()))
  sb.to_string()
}

///|
priv struct PlanChunk {
  chunk_id : String
  start : Int
  end : Int
  body : String
  editable : Bool
  has_attachments : Bool
  attachments : Array[Map[String, Json]]
}

///|
priv struct PlanEdit {
  orig_index : Int
  from : Int
  to : Int
  insert_text : String
  expected_text : String?
  remove_att_ids : Array[String]
  restore_atts : Array[Map[String, Json]]
  raw_json : Json
}

///|
priv struct PlanInvEdit {
  mut from : Int
  mut to : Int
  expected_text : String
  mut restore_text : String
  mut remove_att_ids : Array[String]?
  mut restore_atts : Array[Map[String, Json]]?
}

///|
priv struct PlanGroup {
  mut first_idx : Int
  mut last_idx : Int
  edits : Array[Int] // indices into sorted_edits
  mut merged_body : String
  mut first_edit_offset : Int
}

///|
priv struct GroupAttPlan {
  kept : Array[Map[String, Json]]
  removed : Array[Map[String, Json]]
  restored : Array[Map[String, Json]]
  before_maps : Array[(Int, Map[Int, Int])]
  after_maps : Array[(Int, Map[Int, Int])]
  any_touched : Bool
}

///|
fn parse_plan_chunks(arr : Array[Json]) -> Array[PlanChunk] {
  let out : Array[PlanChunk] = []
  for item in arr {
    if item is Object(cm) {
      let atts : Array[Map[String, Json]] = []
      for a in j_get_arr(cm, "attachments").unwrap_or([]) {
        if a is Object(am) {
          atts.push(am)
        }
      }
      out.push({
        chunk_id: j_get_str(cm, "chunkId").unwrap_or(""),
        start: j_get_num(cm, "start").unwrap_or(0.0).to_int(),
        end: j_get_num(cm, "end").unwrap_or(0.0).to_int(),
        body: j_get_str(cm, "body").unwrap_or(""),
        editable: j_get_bool(cm, "editable").unwrap_or(true),
        has_attachments: j_get_bool(cm, "hasAttachments").unwrap_or(false),
        attachments: atts,
      })
    }
  }
  out
}

///|
fn parse_plan_edits(arr : Array[Json]) -> Array[PlanEdit] {
  let out : Array[PlanEdit] = []
  for i = 0; i < arr.length(); i = i + 1 {
    if arr[i] is Object(em) {
      let rem_ids : Array[String] = []
      for r in j_get_arr(em, "removeAttachmentIds").unwrap_or([]) {
        if r is String(s) {
          rem_ids.push(s)
        }
      }
      let res_atts : Array[Map[String, Json]] = []
      for a in j_get_arr(em, "restoreAttachments").unwrap_or([]) {
        if a is Object(am) {
          res_atts.push(am)
        }
      }
      out.push({
        orig_index: i,
        from: j_get_num(em, "from").unwrap_or(0.0).to_int(),
        to: j_get_num(em, "to").unwrap_or(0.0).to_int(),
        insert_text: j_get_str(em, "insertText").unwrap_or(""),
        expected_text: j_get_str(em, "expectedText"),
        remove_att_ids: rem_ids,
        restore_atts: res_atts,
        raw_json: arr[i],
      })
    }
  }
  out
}

///|
fn read_remapped_slice(
  doc_text : String,
  chunks : Array[PlanChunk],
  from : Int,
  to : Int,
  maps : Array[(Int, Map[Int, Int])],
) -> String {
  if maps.length() == 0 {
    return sub_str(doc_text, from, to)
  }
  let sb = StringBuilder()
  let mut cursor = from
  for pair in maps {
    let idx = pair.0
    let map = pair.1
    let ch = chunks[idx]
    let s = if from > ch.start { from } else { ch.start }
    let e = if to < ch.end { to } else { ch.end }
    if s >= e {
      continue
    }
    sb.write_string(sub_str(doc_text, cursor, s))
    sb.write_string(
      remap_att_slot_refs_internal(ch.body, map, s - ch.start, e - ch.start),
    )
    cursor = e
  }
  sb.write_string(sub_str(doc_text, cursor, to))
  sb.to_string()
}

///|
fn compute_group_att_plan(
  chunks : Array[PlanChunk],
  first : Int,
  last : Int,
  sorted_edits : Array[PlanEdit],
  edit_indices : Array[Int],
) -> GroupAttPlan? {
  let remove_set : Map[String, Bool] = Map([])
  let restored : Array[Map[String, Json]] = []
  for ei in edit_indices {
    let e = sorted_edits[ei]
    for id in e.remove_att_ids {
      remove_set[id] = true
    }
    for ra in e.restore_atts {
      restored.push(ra)
    }
  }
  restored.sort_by(fn(a, b) {
    let sa = j_get_num(a, "slot")
    let sb = j_get_num(b, "slot")
    match (sa, sb) {
      (Some(x), Some(y)) => if x < y { -1 } else if x > y { 1 } else { 0 }
      (Some(_), None) => -1
      (None, Some(_)) => 1
      (None, None) => 0
    }
  })

  let removed : Array[Map[String, Json]] = []
  let kept : Array[Map[String, Json]] = []
  let before_maps : Array[(Int, Map[Int, Int])] = []
  let mut slot = 0

  for i = first; i <= last; i = i + 1 {
    let ch = chunks[i]
    if ch.attachments.length() == 0 {
      continue
    }
    let orig_map : Map[Int, Int] = Map([])
    for j = 0; j < ch.attachments.length(); j = j + 1 {
      let att = ch.attachments[j]
      slot = slot + 1
      orig_map[j + 1] = slot
      let aid = j_get_str(att, "id").unwrap_or("")
      if remove_set.contains(aid) {
        remove_set.remove(aid)
        let rem_entry = clone_json_map(att)
        rem_entry["blockId"] = Json::string(ch.chunk_id)
        rem_entry["slot"] = Json::number(slot.to_double())
        removed.push(rem_entry)
      } else {
        kept.push(att)
      }
    }
    before_maps.push((i, orig_map))
  }
  if remove_set.length() > 0 {
    return None
  }

  for ra in restored {
    let aid = j_get_str(ra, "id").unwrap_or("")
    for k in kept {
      if j_get_str(k, "id") == Some(aid) {
        return None
      }
    }
    let pos_opt = j_get_num(ra, "slot")
    let insert_idx = match pos_opt {
      Some(p) => {
        let pi = p.to_int()
        if pi > 0 {
          if pi > kept.length() + 1 {
            return None
          }
          pi - 1
        } else {
          kept.length()
        }
      }
      None => kept.length()
    }
    let clean = clone_json_map(ra)
    clean.remove("blockId")
    clean.remove("slot")
    kept.insert(insert_idx, clean)
  }

  let slots : Map[String, Int] = Map([])
  for i = 0; i < kept.length(); i = i + 1 {
    slots[j_get_str(kept[i], "id").unwrap_or("")] = i + 1
  }

  let after_maps : Array[(Int, Map[Int, Int])] = []
  for pair in before_maps {
    let ci = pair.0
    let ch = chunks[ci]
    let amap : Map[Int, Int] = Map([])
    for j = 0; j < ch.attachments.length(); j = j + 1 {
      let aid = j_get_str(ch.attachments[j], "id").unwrap_or("")
      match slots.get(aid) {
        Some(target) => if target != j + 1 { amap[j + 1] = target }
        None => ()
      }
    }
    if amap.length() > 0 {
      after_maps.push((ci, amap))
    }
  }

  let any_touched = removed.length() > 0 ||
    restored.length() > 0 ||
    after_maps.length() > 0
  Some({ kept, removed, restored, before_maps, after_maps, any_touched })
}

///|
fn compute_group_body_internal(
  doc_text : String,
  chunks : Array[PlanChunk],
  first_idx : Int,
  last_idx : Int,
  sorted_edits : Array[PlanEdit],
  edit_indices : Array[Int],
  maps : Array[(Int, Map[Int, Int])],
) -> (String, Int) {
  let span_start = chunks[first_idx].start
  let span_end = chunks[last_idx].end
  let mut cursor = span_start
  let sb = StringBuilder()
  let mut first_edit_caret = 0
  for idx = 0; idx < edit_indices.length(); idx = idx + 1 {
    let e = sorted_edits[edit_indices[idx]]
    sb.write_string(read_remapped_slice(doc_text, chunks, cursor, e.from, maps))
    sb.write_string(e.insert_text)
    if idx == 0 {
      first_edit_caret = sb.to_string().length()
    }
    cursor = e.to
  }
  sb.write_string(read_remapped_slice(doc_text, chunks, cursor, span_end, maps))
  (sb.to_string(), first_edit_caret)
}

///|
fn group_has_opaque_att(chunks : Array[PlanChunk], first : Int, last : Int) -> Bool {
  for c = first; c <= last; c = c + 1 {
    if chunks[c].has_attachments && chunks[c].attachments.length() == 0 {
      return true
    }
  }
  false
}

///|
fn find_expand_candidate(
  chunks : Array[PlanChunk],
  groups : Array[PlanGroup],
  sorted_edits : Array[PlanEdit],
  total_chars : Int,
) -> Json? {
  for gi = 0; gi < groups.length(); gi = gi + 1 {
    let g = groups[gi]
    let surviving_len = match
      compute_group_att_plan(
        chunks, g.first_idx, g.last_idx, sorted_edits, g.edits,
      ) {
      Some(p) => p.kept.length()
      None => 0
    }
    let keeps_att = surviving_len > 0 ||
      group_has_opaque_att(chunks, g.first_idx, g.last_idx)
    if g.merged_body.length() > 0 || keeps_att {
      continue
    }
    let has_prev = g.first_idx > 0 && chunks[g.first_idx - 1].editable
    let has_next = g.last_idx + 1 < chunks.length() &&
      chunks[g.last_idx + 1].editable
    if !has_prev && !has_next {
      continue
    }
    let patch_start = if g.edits.length() == 1 {
      sorted_edits[g.edits[0]].from
    } else {
      chunks[g.first_idx].start
    }
    let patch_end = if g.edits.length() == 1 {
      sorted_edits[g.edits[0]].to
    } else {
      chunks[g.last_idx].end
    }
    let cand : Map[String, Json] = Map([])
    cand["gi"] = Json::number(gi.to_double())
    cand["totalChars"] = Json::number(total_chars.to_double())
    cand["spanStart"] = Json::number(chunks[g.first_idx].start.to_double())
    cand["spanEnd"] = Json::number(chunks[g.last_idx].end.to_double())
    cand["patchStart"] = Json::number(patch_start.to_double())
    cand["patchEnd"] = Json::number(patch_end.to_double())
    cand["hasPrevChunk"] = Json::boolean(has_prev)
    cand["hasNextChunk"] = Json::boolean(has_next)
    return Some(Json::object(cand))
  }
  None
}

///|
fn encode_groups_state(groups : Array[PlanGroup]) -> Json {
  let out : Array[Json] = []
  for g in groups {
    let gm : Map[String, Json] = Map([])
    gm["firstIdx"] = Json::number(g.first_idx.to_double())
    gm["lastIdx"] = Json::number(g.last_idx.to_double())
    let eds : Array[Json] = []
    for ei in g.edits {
      eds.push(Json::number(ei.to_double()))
    }
    gm["edits"] = Json::array(eds)
    gm["mergedBody"] = Json::string(g.merged_body)
    gm["firstEditOffset"] = Json::number(g.first_edit_offset.to_double())
    out.push(Json::object(gm))
  }
  Json::array(out)
}

///|
fn decode_groups_state(arr : Array[Json]) -> Array[PlanGroup] {
  let out : Array[PlanGroup] = []
  for item in arr {
    if item is Object(gm) {
      let eds : Array[Int] = []
      for ei in j_get_arr(gm, "edits").unwrap_or([]) {
        if ei is Number(n, ..) {
          eds.push(n.to_int())
        }
      }
      out.push({
        first_idx: j_get_num(gm, "firstIdx").unwrap_or(0.0).to_int(),
        last_idx: j_get_num(gm, "lastIdx").unwrap_or(0.0).to_int(),
        edits: eds,
        merged_body: j_get_str(gm, "mergedBody").unwrap_or(""),
        first_edit_offset: j_get_num(gm, "firstEditOffset").unwrap_or(0.0).to_int(),
      })
    }
  }
  out
}

///|
fn plan_err_json(code : String, msg : String) -> String {
  let out : Map[String, Json] = Map([])
  out["stage"] = Json::string("done")
  let plan : Map[String, Json] = Map([])
  plan["ok"] = Json::boolean(false)
  plan["code"] = Json::string(code)
  plan["error"] = Json::string(msg)
  plan["matchCount"] = Json::number(0.0)
  out["plan"] = Json::object(plan)
  Json::object(out).stringify()
}

///|
#export_name("planRangeEditsPrepareJson")
pub fn plan_range_edits_prepare_json(
  window_json : String,
  raw_edits_json : String,
  has_clear_proof_prefix : Bool,
  clear_proof_prefix : String,
) -> String {
  let raw_arr = match parse_json_opt(raw_edits_json) {
    Some(Array(a)) => a
    _ => []
  }
  if raw_arr.length() == 0 {
    return plan_err_json(
      "target_not_found", "At least one range edit is required.",
    )
  }
  let win = match parse_json_opt(window_json) {
    Some(Object(m)) => m
    _ => return plan_err_json("target_not_found", "Document window is empty.")
  }
  let view = j_get_obj(win, "view").unwrap_or(Map([]))
  let doc_text = j_get_str(view, "text").unwrap_or("")
  let total_chars = j_get_num(view, "totalChars").unwrap_or(0.0).to_int()
  let chunks = parse_plan_chunks(j_get_arr(win, "chunks").unwrap_or([]))

  let sorted = parse_plan_edits(raw_arr)
  sorted.sort_by(fn(a, b) {
    if a.from != b.from {
      a.from - b.from
    } else if a.to != b.to {
      a.to - b.to
    } else {
      a.orig_index - b.orig_index
    }
  })

  // Empty-window restore/insert
  if chunks.length() == 0 {
    if sorted.length() != 1 || sorted[0].from != 0 || sorted[0].to != 0 {
      return plan_err_json("target_not_found", "Document window is empty.")
    }
    let only = sorted[0]
    match only.expected_text {
      Some(exp) =>
        if exp.length() > 0 {
          return plan_err_json(
            "revision_conflict", "Expected non-empty text in an empty document.",
          )
        }
      None => ()
    }
    let restored_atts : Array[Json] = []
    let restored_ids : Array[Json] = []
    for a in only.restore_atts {
      let item : Map[String, Json] = Map([])
      for field in ["id", "objectKey", "contentHash", "size", "mimeType", "name"] {
        match a.get(field) {
          Some(v) => item[field] = v
          None => ()
        }
      }
      restored_atts.push(Json::object(item))
      match j_get_str(a, "id") {
        Some(id) => restored_ids.push(Json::string(id))
        None => ()
      }
    }
    let ops : Array[Json] = []
    if only.insert_text.length() > 0 || restored_atts.length() > 0 {
      match j_get_str(win, "recalledCarrierBlockId") {
        Some(rc) =>
          if has_clear_proof_prefix && clear_proof_prefix.length() > 0 {
            let op : Map[String, Json] = Map([])
            op["kind"] = Json::string("restore")
            op["chunkId"] = Json::string(rc)
            op["nextBody"] = Json::string(only.insert_text)
            op["transactionClearProofOpId"] = Json::string(
              clear_proof_prefix + ":" + rc,
            )
            if restored_atts.length() > 0 {
              op["nextAttachments"] = Json::array(restored_atts)
            }
            ops.push(Json::object(op))
          } else {
            let op : Map[String, Json] = Map([])
            op["kind"] = Json::string("append")
            op["body"] = Json::string(only.insert_text)
            ops.push(Json::object(op))
          }
        None => {
          let op : Map[String, Json] = Map([])
          op["kind"] = Json::string("append")
          op["body"] = Json::string(only.insert_text)
          ops.push(Json::object(op))
        }
      }
    }
    let inv : Map[String, Json] = Map([])
    inv["from"] = Json::number(0.0)
    inv["to"] = Json::number(only.insert_text.length().to_double())
    inv["expectedText"] = Json::string(only.insert_text)
    inv["restoreText"] = Json::string("")
    if restored_ids.length() > 0 {
      inv["removeAttachmentIds"] = Json::array(restored_ids)
    }
    let plan : Map[String, Json] = Map([])
    plan["ok"] = Json::boolean(true)
    plan["mode"] = Json::string("replace_range")
    plan["operations"] = Json::array(ops)
    plan["appliedStart"] = Json::number(0.0)
    plan["appliedEnd"] = Json::number(only.insert_text.length().to_double())
    plan["totalChars"] = Json::number(only.insert_text.length().to_double())
    plan["inverseEdits"] = Json::array([Json::object(inv)])
    let out : Map[String, Json] = Map([])
    out["stage"] = Json::string("done")
    out["plan"] = Json::object(plan)
    return Json::object(out).stringify()
  }

  let mut check_cursor = 0
  let mut projected_out = 0
  let inv_list : Array[Json] = []
  for e in sorted {
    if e.from < 0 || e.to < e.from || e.to > total_chars {
      return plan_err_json(
        "window_mismatch", "Edit range is out of bounds for document window.",
      )
    }
    if e.from < check_cursor {
      return plan_err_json(
        "overlapping_spans",
        "Overlapping edit spans on the same document are refused.",
      )
    }
    let actual_slice = sub_str(doc_text, e.from, e.to)
    match e.expected_text {
      Some(exp) =>
        if actual_slice != exp {
          return plan_err_json(
            "revision_conflict",
            "Document text changed inside the selected range.",
          )
        }
      None => ()
    }
    projected_out = projected_out + (e.from - check_cursor)
    let inv : Map[String, Json] = Map([])
    inv["from"] = Json::number(projected_out.to_double())
    inv["to"] = Json::number((projected_out + e.insert_text.length()).to_double())
    inv["expectedText"] = Json::string(e.insert_text)
    inv["restoreText"] = Json::string(actual_slice)
    inv_list.push(Json::object(inv))
    projected_out = projected_out + e.insert_text.length()
    check_cursor = e.to
  }

  let groups : Array[PlanGroup] = []
  for ei = 0; ei < sorted.length(); ei = ei + 1 {
    let e = sorted[ei]
    let mut first_idx = 0
    for i = 0; i < chunks.length(); i = i + 1 {
      if chunks[i].start <= e.from {
        first_idx = i
      } else {
        break
      }
    }
    let mut last_idx = chunks.length() - 1
    for j = first_idx; j < chunks.length(); j = j + 1 {
      if e.to <= chunks[j].end {
        last_idx = j
        break
      }
    }
    for c = first_idx; c <= last_idx; c = c + 1 {
      if !chunks[c].editable {
        return plan_err_json(
          "document_readonly",
          "Selected range spans a read-only block that cannot be modified.",
        )
      }
    }
    let glen = groups.length()
    if glen > 0 && first_idx <= groups[glen - 1].last_idx {
      let prev = groups[glen - 1]
      if last_idx > prev.last_idx {
        prev.last_idx = last_idx
      }
      prev.edits.push(ei)
    } else {
      groups.push({
        first_idx,
        last_idx,
        edits: [ei],
        merged_body: "",
        first_edit_offset: 0,
      })
    }
  }

  for g in groups {
    let (mb, fo) = compute_group_body_internal(
      doc_text, chunks, g.first_idx, g.last_idx, sorted, g.edits, [],
    )
    g.merged_body = mb
    g.first_edit_offset = fo
  }

  let sorted_json : Array[Json] = []
  for e in sorted {
    sorted_json.push(e.raw_json)
  }

  let out : Map[String, Json] = Map([])
  out["stage"] = Json::string("groups")
  out["sortedEdits"] = Json::array(sorted_json)
  out["inverseEdits"] = Json::array(inv_list)
  out["groups"] = encode_groups_state(groups)
  match find_expand_candidate(chunks, groups, sorted, total_chars) {
    Some(cand) => out["expandCandidate"] = cand
    None => ()
  }
  Json::object(out).stringify()
}

///|
#export_name("planRangeEditsExpandStepJson")
pub fn plan_range_edits_expand_step_json(
  window_json : String,
  sorted_edits_json : String,
  groups_json : String,
  gi : Int,
  expand_left : Bool,
  expand_right : Bool,
) -> String {
  let win = match parse_json_opt(window_json) {
    Some(Object(m)) => m
    _ => return "{}"
  }
  let view = j_get_obj(win, "view").unwrap_or(Map([]))
  let doc_text = j_get_str(view, "text").unwrap_or("")
  let total_chars = j_get_num(view, "totalChars").unwrap_or(0.0).to_int()
  let chunks = parse_plan_chunks(j_get_arr(win, "chunks").unwrap_or([]))
  let sorted = parse_plan_edits(
    match parse_json_opt(sorted_edits_json) {
      Some(Array(a)) => a
      _ => []
    },
  )
  let groups = decode_groups_state(
    match parse_json_opt(groups_json) {
      Some(Array(a)) => a
      _ => []
    },
  )

  if gi >= 0 && gi < groups.length() {
    let g = groups[gi]
    if expand_left {
      let new_first = g.first_idx - 1
      if gi > 0 && groups[gi - 1].last_idx >= new_first {
        let prev = groups[gi - 1]
        for ei in g.edits {
          prev.edits.push(ei)
        }
        prev.last_idx = g.last_idx
        let (mb, fo) = compute_group_body_internal(
          doc_text, chunks, prev.first_idx, prev.last_idx, sorted, prev.edits,
          [],
        )
        prev.merged_body = mb
        prev.first_edit_offset = fo
        let _ = groups.remove(gi)
      } else {
        g.first_idx = new_first
        let (mb, fo) = compute_group_body_internal(
          doc_text, chunks, g.first_idx, g.last_idx, sorted, g.edits, [],
        )
        g.merged_body = mb
        g.first_edit_offset = fo
      }
    } else if expand_right {
      let new_last = g.last_idx + 1
      if gi + 1 < groups.length() && groups[gi + 1].first_idx <= new_last {
        let next = groups[gi + 1]
        for ei in next.edits {
          g.edits.push(ei)
        }
        g.last_idx = next.last_idx
        let (mb, fo) = compute_group_body_internal(
          doc_text, chunks, g.first_idx, g.last_idx, sorted, g.edits, [],
        )
        g.merged_body = mb
        g.first_edit_offset = fo
        let _ = groups.remove(gi + 1)
      } else {
        g.last_idx = new_last
        let (mb, fo) = compute_group_body_internal(
          doc_text, chunks, g.first_idx, g.last_idx, sorted, g.edits, [],
        )
        g.merged_body = mb
        g.first_edit_offset = fo
      }
    }
  }

  let out : Map[String, Json] = Map([])
  out["groups"] = encode_groups_state(groups)
  match find_expand_candidate(chunks, groups, sorted, total_chars) {
    Some(cand) => out["expandCandidate"] = cand
    None => ()
  }
  Json::object(out).stringify()
}

///|
#export_name("planRangeEditsFinalizeJson")
pub fn plan_range_edits_finalize_json(
  window_json : String,
  sorted_edits_json : String,
  inverse_edits_json : String,
  groups_json : String,
  single_slices_json : String,
) -> String {
  let win = match parse_json_opt(window_json) {
    Some(Object(m)) => m
    _ => return plan_err_json("target_not_found", "Document window is empty.")
  }
  let view = j_get_obj(win, "view").unwrap_or(Map([]))
  let doc_text = j_get_str(view, "text").unwrap_or("")
  let total_chars = j_get_num(view, "totalChars").unwrap_or(0.0).to_int()
  let chunks = parse_plan_chunks(j_get_arr(win, "chunks").unwrap_or([]))
  let sorted = parse_plan_edits(
    match parse_json_opt(sorted_edits_json) {
      Some(Array(a)) => a
      _ => []
    },
  )
  let groups = decode_groups_state(
    match parse_json_opt(groups_json) {
      Some(Array(a)) => a
      _ => []
    },
  )

  let inv_raw = match parse_json_opt(inverse_edits_json) {
    Some(Array(a)) => a
    _ => []
  }
  let invs : Array[PlanInvEdit] = []
  for item in inv_raw {
    if item is Object(im) {
      invs.push({
        from: j_get_num(im, "from").unwrap_or(0.0).to_int(),
        to: j_get_num(im, "to").unwrap_or(0.0).to_int(),
        expected_text: j_get_str(im, "expectedText").unwrap_or(""),
        restore_text: j_get_str(im, "restoreText").unwrap_or(""),
        remove_att_ids: None,
        restore_atts: None,
      })
    }
  }

  let single_slices : Map[Int, (Int, Int)] = Map([])
  match parse_json_opt(single_slices_json) {
    Some(Object(sm)) =>
      for k, v in sm {
        match (parse_int64_strict(k), v) {
          (Some(gi_i64), Object(vm)) => {
            let ls = j_get_num(vm, "localStart").unwrap_or(0.0).to_int()
            let le = j_get_num(vm, "localEnd").unwrap_or(0.0).to_int()
            single_slices[gi_i64.to_int()] = (ls, le)
          }
          _ => ()
        }
      }
    _ => ()
  }

  let operations : Array[Json] = []
  let mut clears_entire = false
  let mut cleared_anchor : String? = None
  let mut slot_delta = 0
  let mut caret_chunk_id : String? = None
  let mut caret_body_len = 0
  let mut caret_offset = 0
  let mut caret_doc_pos = 0

  for gi = 0; gi < groups.length(); gi = gi + 1 {
    let g = groups[gi]
    let first_chunk = chunks[g.first_idx]
    let att_plan = match
      compute_group_att_plan(
        chunks, g.first_idx, g.last_idx, sorted, g.edits,
      ) {
      Some(p) => p
      None =>
        return plan_err_json(
          "revision_conflict", "Selected attachments changed.",
        )
    }

    let mut cursor = first_chunk.start
    for j = 0; j < g.edits.length(); j = j + 1 {
      let ei = g.edits[j]
      let edit = sorted[ei]
      let inv = invs[ei]
      slot_delta = slot_delta +
        read_remapped_slice(
          doc_text, chunks, cursor, edit.from, att_plan.after_maps,
        ).length() -
        (edit.from - cursor)
      inv.from = inv.from + slot_delta
      inv.to = inv.to + slot_delta
      inv.restore_text = read_remapped_slice(
        doc_text, chunks, edit.from, edit.to, att_plan.before_maps,
      )
      if j == 0 && att_plan.removed.length() > 0 {
        inv.restore_atts = Some(att_plan.removed)
      }
      if j == 0 && att_plan.restored.length() > 0 {
        let rids : Array[String] = []
        for ra in att_plan.restored {
          rids.push(j_get_str(ra, "id").unwrap_or(""))
        }
        inv.remove_att_ids = Some(rids)
      }
      cursor = edit.to
    }
    let span_end = chunks[g.last_idx].end
    slot_delta = slot_delta +
      read_remapped_slice(
        doc_text, chunks, cursor, span_end, att_plan.after_maps,
      ).length() -
      (span_end - cursor)

    let group_retains_att = att_plan.kept.length() > 0 ||
      group_has_opaque_att(chunks, g.first_idx, g.last_idx)

    let (final_body, first_edit_off) = if att_plan.after_maps.length() > 0 {
      compute_group_body_internal(
        doc_text, chunks, g.first_idx, g.last_idx, sorted, g.edits,
        att_plan.after_maps,
      )
    } else if g.first_idx == g.last_idx && g.edits.length() == 1 {
      match single_slices.get(gi) {
        Some((ls, le)) => {
          let only = sorted[g.edits[0]]
          let prefix = sub_str(first_chunk.body, 0, ls)
          let suffix = sub_str(first_chunk.body, le, first_chunk.body.length())
          (prefix + only.insert_text + suffix, prefix.length() + only.insert_text.length())
        }
        None => (g.merged_body, g.first_edit_offset)
      }
    } else {
      (g.merged_body, g.first_edit_offset)
    }

    if final_body.length() == 0 && !group_retains_att {
      if g.first_idx == 0 && g.last_idx == chunks.length() - 1 {
        clears_entire = true
        cleared_anchor = Some(first_chunk.chunk_id)
      }
      for c = g.first_idx; c <= g.last_idx; c = c + 1 {
        let ch = chunks[c]
        let op : Map[String, Json] = Map([])
        op["kind"] = Json::string("recall")
        op["chunkId"] = Json::string(ch.chunk_id)
        if ch.has_attachments {
          op["clearAttachments"] = Json::boolean(true)
        }
        operations.push(Json::object(op))
      }
      continue
    }

    let carrier_atts_changed = att_plan.any_touched ||
      att_plan.kept.length() != first_chunk.attachments.length()
    if final_body != first_chunk.body || carrier_atts_changed {
      let op : Map[String, Json] = Map([])
      op["kind"] = Json::string("edit")
      op["chunkId"] = Json::string(first_chunk.chunk_id)
      op["previousBody"] = Json::string(first_chunk.body)
      op["nextBody"] = Json::string(final_body)
      if carrier_atts_changed {
        let ka : Array[Json] = []
        for a in att_plan.kept {
          ka.push(Json::object(a))
        }
        op["nextAttachments"] = Json::array(ka)
      }
      operations.push(Json::object(op))
    }

    if gi == 0 && final_body.length() > 0 {
      caret_chunk_id = Some(first_chunk.chunk_id)
      caret_body_len = final_body.length()
      caret_offset = first_edit_off
      caret_doc_pos = invs[0].to
    }

    for c = g.first_idx + 1; c <= g.last_idx; c = c + 1 {
      let sub = chunks[c]
      let has_opaque_sub = sub.has_attachments && sub.attachments.length() == 0
      if has_opaque_sub {
        let op : Map[String, Json] = Map([])
        op["kind"] = Json::string("edit")
        op["chunkId"] = Json::string(sub.chunk_id)
        op["previousBody"] = Json::string(sub.body)
        op["nextBody"] = Json::string("")
        operations.push(Json::object(op))
      } else {
        let op : Map[String, Json] = Map([])
        op["kind"] = Json::string("recall")
        op["chunkId"] = Json::string(sub.chunk_id)
        if sub.has_attachments {
          op["clearAttachments"] = Json::boolean(true)
        }
        operations.push(Json::object(op))
      }
    }
  }

  let mut total_delta = slot_delta
  for e in sorted {
    total_delta = total_delta + e.insert_text.length() - (e.to - e.from)
  }
  let next_total_raw = total_chars + total_delta
  let next_total_chars = if next_total_raw > 0 { next_total_raw } else { 0 }

  let invs_out : Array[Json] = []
  for inv in invs {
    let im : Map[String, Json] = Map([])
    im["from"] = Json::number(inv.from.to_double())
    im["to"] = Json::number(inv.to.to_double())
    im["expectedText"] = Json::string(inv.expected_text)
    im["restoreText"] = Json::string(inv.restore_text)
    match inv.remove_att_ids {
      Some(rids) => {
        let arr : Array[Json] = []
        for id in rids {
          arr.push(Json::string(id))
        }
        im["removeAttachmentIds"] = Json::array(arr)
      }
      None => ()
    }
    match inv.restore_atts {
      Some(ratts) => {
        let arr : Array[Json] = []
        for a in ratts {
          arr.push(Json::object(a))
        }
        im["restoreAttachments"] = Json::array(arr)
      }
      None => ()
    }
    invs_out.push(Json::object(im))
  }

  let sorted_out : Array[Json] = []
  for e in sorted {
    sorted_out.push(e.raw_json)
  }

  let plan : Map[String, Json] = Map([])
  plan["ok"] = Json::boolean(true)
  plan["mode"] = Json::string("replace_range")
  plan["operations"] = Json::array(operations)
  plan["appliedStart"] = Json::number(invs[0].from.to_double())
  plan["appliedEnd"] = Json::number(invs[0].to.to_double())
  plan["totalChars"] = Json::number(next_total_chars.to_double())
  if clears_entire {
    plan["clearsEntireWindow"] = Json::boolean(true)
  }
  match cleared_anchor {
    Some(ca) => plan["clearedAnchorBlockId"] = Json::string(ca)
    None => ()
  }
  plan["forwardEdits"] = Json::array(sorted_out)
  plan["inverseEdits"] = Json::array(invs_out)

  let out : Map[String, Json] = Map([])
  out["stage"] = Json::string("done")
  out["plan"] = Json::object(plan)
  match caret_chunk_id {
    Some(cid) => {
      let cc : Map[String, Json] = Map([])
      cc["chunkId"] = Json::string(cid)
      cc["bodyLength"] = Json::number(caret_body_len.to_double())
      cc["offset"] = Json::number(caret_offset.to_double())
      cc["docPos"] = Json::number(caret_doc_pos.to_double())
      out["caretCandidate"] = Json::object(cc)
    }
    None => ()
  }
  Json::object(out).stringify()
}

///|
#export_name("truncateCommentQuoteMbt")
pub fn truncate_comment_quote_mbt(text : String) -> String {
  let sliced = if text.length() > 4000 { sub_str(text, 0, 4000) } else { text }
  let slen = sliced.length()
  if slen > 0 {
    let last = cu_at(sliced, slen - 1)
    if last >= 0xD800 && last <= 0xDBFF {
      return sub_str(sliced, 0, slen - 1)
    }
  }
  sliced
}
