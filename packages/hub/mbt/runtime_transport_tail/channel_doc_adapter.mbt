///|
/// Effect-as-Data pure document adapter planning & comment projection helpers for `channel-document-adapter.ts`.

///|
const DOC_SEPARATOR_LEN : Int = 2

///|
const DOC_COMMENT_NAMESPACE : String = "xmatrix.doc_comment.v1"

///|
#export_name("deriveWindowTokenJson")
pub fn derive_window_token_json(
  has_token : Bool,
  content_revision : Int,
  first_chunk_id : String,
  last_chunk_id : String,
  total_chars : Int,
) -> String {
  ignore(has_token)
  let out : Map[String, Json] = Map([])
  out.set("contentRevision", j_int(content_revision))
  out.set(
    "firstBlockId",
    if first_chunk_id.length() > 0 { j_str(first_chunk_id) } else { Json::null() },
  )
  out.set(
    "lastBlockId",
    if last_chunk_id.length() > 0 { j_str(last_chunk_id) } else { Json::null() },
  )
  out.set("totalChars", j_int(total_chars))
  j_obj(out).stringify()
}

///|
fn strip_leading_newlines(s : String) -> String {
  let len = s.length()
  let mut i = 0
  while i < len && cu_at(s, i) == 0x0A {
    i = i + 1
  }
  sub_str(s, i, len)
}

///|
#export_name("planTailAppendValidationJson")
pub fn plan_tail_append_validation_json(
  edits_json : String,
  total_chars : Int,
) -> String {
  let arr = match parse_json_arr(edits_json) {
    Some(a) if a.length() > 0 => a
    _ =>
      return "{\"kind\":\"error\",\"code\":\"target_not_found\",\"error\":\"At least one range edit is required.\"}"
  }
  // Sort by (from, to, index)
  let indexed : Array[(Double, Double, Int, Map[String, Json])] = []
  for i = 0; i < arr.length(); i = i + 1 {
    match arr[i] {
      Object(m) => {
        let from_v = obj_num(m, "from").unwrap_or(0.0)
        let to_v = obj_num(m, "to").unwrap_or(0.0)
        indexed.push((from_v, to_v, i, m))
      }
      _ => ()
    }
  }
  indexed.sort_by(fn(a, b) {
    if a.0 != b.0 {
      if a.0 < b.0 { -1 } else { 1 }
    } else if a.1 != b.1 {
      if a.1 < b.1 { -1 } else { 1 }
    } else {
      a.2 - b.2
    }
  })
  let mut tail_idx = -1
  for i = 0; i < indexed.length(); i = i + 1 {
    if obj_bool_or(indexed[i].3, "appendAtTail", false) {
      tail_idx = i
      break
    }
  }
  if tail_idx < 0 {
    return "{\"kind\":\"no_tail\"}"
  }
  let last_i = indexed.length() - 1
  let tail = indexed[tail_idx].3
  let total_d = total_chars.to_double()
  let has_remove_atts = match obj_arr(tail, "removeAttachmentIds") {
    Some(a) => a.length() > 0
    None => false
  }
  let has_restore_atts = match obj_arr(tail, "restoreAttachments") {
    Some(a) => a.length() > 0
    None => false
  }
  if tail_idx != last_i ||
    indexed[tail_idx].0 != total_d ||
    indexed[tail_idx].1 != total_d ||
    has_remove_atts ||
    has_restore_atts {
    return "{\"kind\":\"error\",\"code\":\"window_mismatch\",\"error\":\"Append requires a single insertion at the document end.\"}"
  }
  match obj_str(tail, "expectedText") {
    Some(exp) if exp.length() > 0 =>
      return "{\"kind\":\"error\",\"code\":\"revision_conflict\",\"error\":\"Tail append expectedText must be empty.\"}"
    _ => ()
  }
  let appended_body = strip_leading_newlines(obj_str_or(tail, "insertText", ""))
  if trim_str(appended_body).length() == 0 {
    return "{\"kind\":\"error\",\"code\":\"target_not_found\",\"error\":\"Tail append requires non-empty text.\"}"
  }
  let prefix_edits : Array[Json] = []
  for i = 0; i < last_i; i = i + 1 {
    prefix_edits.push(j_obj(indexed[i].3))
  }
  let out : Map[String, Json] = Map([])
  out.set("kind", j_str("tail"))
  out.set("appendedBody", j_str(appended_body))
  out.set("prefixEdits", j_arr(prefix_edits))
  j_obj(out).stringify()
}

///|
#export_name("planTailAppendFinalJson")
pub fn plan_tail_append_final_json(
  appended_body : String,
  window_total_chars : Int,
  window_has_chunks : Bool,
  has_prefix : Bool,
  prefix_json : String,
) -> String {
  let prefix = if has_prefix {
    parse_json_obj(prefix_json)
  } else {
    None
  }
  let before = match prefix {
    Some(p) => obj_safe_int(p, "totalChars").unwrap_or(window_total_chars)
    None => window_total_chars
  }
  let need_sep = match prefix {
    Some(p) => !obj_bool_or(p, "clearsEntireWindow", false)
    None => window_has_chunks
  }
  let sep = if need_sep { "\n\n" } else { "" }
  let applied_start = before + sep.length()
  let applied_end = applied_start + appended_body.length()
  let ops : Array[Json] = match prefix {
    Some(p) =>
      match obj_arr(p, "operations") {
        Some(a) => a.copy()
        None => []
      }
    None => []
  }
  let append_op : Map[String, Json] = Map([])
  append_op.set("kind", j_str("append"))
  append_op.set("body", j_str(appended_body))
  ops.push(j_obj(append_op))

  let inv : Array[Json] = match prefix {
    Some(p) =>
      match obj_arr(p, "inverseEdits") {
        Some(a) => a.copy()
        None => []
      }
    None => []
  }
  let tail_inv : Map[String, Json] = Map([])
  tail_inv.set("from", j_int(before))
  tail_inv.set("to", j_int(applied_end))
  tail_inv.set("expectedText", j_str("\{sep}\{appended_body}"))
  tail_inv.set("restoreText", j_str(""))
  inv.push(j_obj(tail_inv))

  let fwd : Array[Json] = match prefix {
    Some(p) => obj_arr(p, "forwardEdits").unwrap_or([])
    None => []
  }
  let final_start = match prefix {
    Some(p) => obj_safe_int(p, "appliedStart").unwrap_or(applied_start)
    None => applied_start
  }
  let out : Map[String, Json] = Map([])
  out.set("ok", j_bool(true))
  out.set("mode", j_str(if has_prefix { "replace_range" } else { "append" }))
  out.set("operations", j_arr(ops))
  out.set("appliedStart", j_int(final_start))
  out.set("appliedEnd", j_int(applied_end))
  out.set("totalChars", j_int(applied_end))
  out.set("forwardEdits", j_arr(fwd))
  out.set("inverseEdits", j_arr(inv))
  j_obj(out).stringify()
}

///|
#export_name("planChannelDocPatchPrelimJson")
pub fn plan_channel_doc_patch_prelim_json(
  has_expected_rev : Bool,
  expected_rev : Int,
  has_actual_rev : Bool,
  actual_rev : Int,
  mode : String,
  total_chars : Int,
  append_text : String,
) -> String {
  if has_expected_rev && has_actual_rev && expected_rev != actual_rev {
    return "{\"kind\":\"error\",\"code\":\"revision_conflict\",\"error\":\"Document revision changed since you read it.\",\"matchCount\":0}"
  }
  if mode == "append" {
    let sep_len = if total_chars > 0 { DOC_SEPARATOR_LEN } else { 0 }
    let applied_start = total_chars + sep_len
    let applied_end = applied_start + append_text.length()
    let op : Map[String, Json] = Map([])
    op.set("kind", j_str("append"))
    op.set("body", j_str(append_text))
    let plan : Map[String, Json] = Map([])
    plan.set("ok", j_bool(true))
    plan.set("mode", j_str("append"))
    plan.set("operations", j_arr([j_obj(op)]))
    plan.set("appliedStart", j_int(applied_start))
    plan.set("appliedEnd", j_int(applied_end))
    plan.set("totalChars", j_int(applied_end))
    let out : Map[String, Json] = Map([])
    out.set("kind", j_str("done"))
    out.set("plan", j_obj(plan))
    return j_obj(out).stringify()
  }
  "{\"kind\":\"continue\"}"
}

///|
#export_name("formatLocateTextErrorMbt")
pub fn format_locate_text_error(code : String) -> String {
  if code == "ambiguous_match" {
    "Target text matched multiple places in the document; include more context so the edit is unambiguous."
  } else {
    "Target text was not found in the current document window."
  }
}

///|
#export_name("buildDocumentCommentViewJson")
pub fn build_document_comment_view_json(
  id : String,
  chunk_start : Int,
  start_span_start : Int,
  start_span_end : Int,
  payload_json : String,
  has_end_chunk : Bool,
  end_chunk_id : String,
  end_chunk_start : Int,
  end_clamped_end : Int,
  start_block_id : String,
) -> String {
  let payload = parse_json_obj(payload_json).unwrap_or(Map([]))
  let mut doc_end = chunk_start + start_span_end
  let mut resolved_end_block = start_block_id
  let mut resolved_end_offset = start_span_end
  if has_end_chunk {
    let candidate_end = end_chunk_start + end_clamped_end
    if candidate_end >= chunk_start + start_span_start {
      doc_end = candidate_end
      resolved_end_block = end_chunk_id
      resolved_end_offset = end_clamped_end
    }
  }
  let out : Map[String, Json] = Map([])
  out.set("id", j_str(id))
  out.set("docStart", j_int(chunk_start + start_span_start))
  out.set("docEnd", j_int(doc_end))
  if start_block_id.length() > 0 {
    out.set("startBlockId", j_str(start_block_id))
    out.set("startCharOffset", j_int(start_span_start))
  }
  if resolved_end_block.length() > 0 {
    out.set("endBlockId", j_str(resolved_end_block))
    out.set("endCharOffset", j_int(resolved_end_offset))
  }
  match obj_get(payload, "passage") {
    Some(v) =>
      match v {
        Null => ()
        _ => out.set("passage", v)
      }
    None => ()
  }
  out.set("quote", obj_get(payload, "quote").unwrap_or(j_str("")))
  out.set("body", obj_get(payload, "body").unwrap_or(j_str("")))
  out.set("status", obj_get(payload, "status").unwrap_or(j_str("open")))
  out.set("authorLabel", obj_get(payload, "authorLabel").unwrap_or(j_str("")))
  out.set("authorKind", obj_get(payload, "authorKind").unwrap_or(j_str("user")))
  match obj_str(payload, "authorInstanceId") {
    Some(s) if s.length() > 0 => out.set("authorInstanceId", j_str(s))
    _ => ()
  }
  out.set("createdAt", obj_get(payload, "createdAt").unwrap_or(j_str("")))
  match obj_str(payload, "resolvedAt") {
    Some(s) if s.length() > 0 => out.set("resolvedAt", j_str(s))
    _ => ()
  }
  match obj_str(payload, "resolvedBy") {
    Some(s) if s.length() > 0 => out.set("resolvedBy", j_str(s))
    _ => ()
  }
  out.set("replies", obj_get(payload, "replies").unwrap_or(j_arr([])))
  j_obj(out).stringify()
}

///|
#export_name("extractRawCommentAnnotationsJson")
pub fn extract_raw_comment_annotations_json(chunks_json : String) -> String {
  let chunks = parse_json_arr(chunks_json).unwrap_or([])
  let out : Array[Json] = []
  for c in chunks {
    match c {
      Object(cm) => {
        let chunk_id = obj_str_or(cm, "chunkId", "")
        let chunk_start = obj_safe_int(cm, "start").unwrap_or(0)
        let chunk_len = obj_safe_int(cm, "bodyLength").unwrap_or(0)
        match obj_arr(cm, "annotations") {
          Some(anns) =>
            for raw in anns {
              match raw {
                Object(am) => {
                  if obj_str_or(am, "namespace", "") != DOC_COMMENT_NAMESPACE {
                    continue
                  }
                  let id = trim_str(obj_str_or(am, "id", ""))
                  if id.length() == 0 {
                    continue
                  }
                  let item : Map[String, Json] = Map([])
                  item.set("chunkId", j_str(chunk_id))
                  item.set("chunkStart", j_int(chunk_start))
                  item.set("chunkLength", j_int(chunk_len))
                  match obj_num(am, "version") {
                    Some(v) => item.set("version", j_num(v))
                    None => ()
                  }
                  item.set("id", j_str(id))
                  item.set("rawPayload", obj_get(am, "payload").unwrap_or(Json::null()))
                  out.push(j_obj(item))
                }
                _ => ()
              }
            }
          None => ()
        }
      }
      _ => ()
    }
  }
  j_arr(out).stringify()
}

///|
pub(all) struct ZeroSpanEditTransform {
  nextStart : Int
  nextEnd : Int
  touched : Bool
}

///|
#export_name("transformZeroSpanCommentEditMbt")
pub fn transform_zero_span_comment_edit(
  pos : Int,
  undo : Bool,
  is_detached : Bool,
  edit_from : Int,
  del_len : Int,
  ins_len : Int,
  expected_matches_quote : Bool,
) -> ZeroSpanEditTransform {
  if undo && !is_detached && del_len == 0 && edit_from == pos && expected_matches_quote {
    { nextStart: pos, nextEnd: pos + ins_len, touched: true }
  } else if edit_from < pos {
    let shifted = pos - del_len
    let base = if edit_from > shifted { edit_from } else { shifted }
    let next = base + ins_len
    { nextStart: next, nextEnd: next, touched: false }
  } else {
    { nextStart: pos, nextEnd: pos, touched: false }
  }
}

///|
#export_name("isEnclosingRewriteEditMbt")
pub fn is_enclosing_rewrite_edit(
  start : Int,
  end : Int,
  edit_from : Int,
  del_len : Int,
  ins_len : Int,
) -> Bool {
  ins_len > 0 &&
  del_len > 0 &&
  edit_from < end &&
  edit_from + del_len > start &&
  (edit_from < start || edit_from + del_len > end)
}

///|
#export_name("planWindowTokenAlignVerdictJson")
pub fn plan_window_token_align_verdict_json(
  verdict : String,
  is_empty_token : Bool,
  valid_subslice : Bool,
  offset_shift : Int,
  first_chunk_index : Int,
  last_chunk_index : Int,
) -> String {
  if verdict == "revision_conflict" {
    return "{\"ok\":false,\"code\":\"revision_conflict\",\"error\":\"Document revision changed since window was read.\"}"
  }
  if is_empty_token {
    if verdict != "match" {
      return "{\"ok\":false,\"code\":\"window_mismatch\",\"error\":\"Document window is no longer empty.\"}"
    }
    return "{\"ok\":true,\"offsetShift\":0,\"firstChunkIndex\":0,\"lastChunkIndex\":-1}"
  }
  if verdict != "match" || !valid_subslice {
    return "{\"ok\":false,\"code\":\"window_mismatch\",\"error\":\"Document offsets belong to a different window slice; refresh the document window and retry.\"}"
  }
  let out : Map[String, Json] = Map([])
  out.set("ok", j_bool(true))
  out.set("offsetShift", j_int(offset_shift))
  out.set("firstChunkIndex", j_int(first_chunk_index))
  out.set("lastChunkIndex", j_int(last_chunk_index))
  j_obj(out).stringify()
}

///|
#export_name("planWholeBlockConflictMbt")
pub fn plan_whole_block_conflict(
  has_block : Bool,
  block_body : String,
  quote : String,
  has_quote : Bool,
  anchor_doc_start : Int,
  block_start : Int,
  anchor_doc_end : Int,
  block_end : Int,
  focus_block_id : String,
  block_chunk_id : String,
) -> Bool {
  !has_block ||
  !has_quote ||
  block_body != quote ||
  anchor_doc_start != block_start ||
  anchor_doc_end != block_end ||
  focus_block_id != block_chunk_id
}

///|
#export_name("buildCommentMoveResultJson")
pub fn build_comment_move_result_json(
  id : String,
  has_version : Bool,
  version : Int,
  chunk_id : String,
  payload_json : String,
  point_start_chunk_id : String,
  point_start_char_offset : Int,
  point_char_end : Int,
  point_end_chunk_id : String,
  point_end_char_offset : Int,
  start_eq_end : Bool,
  same_block : Bool,
  next_quote : String,
  has_passage : Bool,
  passage_json : String,
) -> String {
  let payload = parse_json_obj(payload_json).unwrap_or(Map([]))
  let char_end = if start_eq_end { point_start_char_offset } else { point_char_end }
  let anchor : Map[String, Json] = Map([])
  if has_passage {
    match parse_json_opt(passage_json) {
      Some(pv) => anchor.set("passage", pv)
      None => ()
    }
  }
  anchor.set("charStart", j_int(point_start_char_offset))
  anchor.set("charEnd", j_int(char_end))
  if !same_block {
    anchor.set("endChunkId", j_str(point_end_chunk_id))
    anchor.set("endCharOffset", j_int(point_end_char_offset))
  }
  anchor.set("quote", j_str(next_quote))

  let prev_end_chunk = obj_str_or(payload, "endChunkId", "")
  let prev_end_offset = obj_safe_int(payload, "endCharOffset")
  let next_end_chunk = if !same_block { point_end_chunk_id } else { "" }
  let same_end_chunk = prev_end_chunk == next_end_chunk
  let same_end_offset = if !same_block {
    match prev_end_offset {
      Some(v) => v == point_end_char_offset
      None => false
    }
  } else {
    prev_end_offset is None
  }
  let prev_passage_str = match obj_get(payload, "passage") {
    Some(v) => v.stringify()
    None => ""
  }
  let next_passage_str = if has_passage {
    match parse_json_opt(passage_json) {
      Some(v) => v.stringify()
      None => ""
    }
  } else {
    ""
  }
  if chunk_id == point_start_chunk_id &&
    obj_safe_int(payload, "charStart").unwrap_or(-1) == point_start_char_offset &&
    obj_safe_int(payload, "charEnd").unwrap_or(-1) == char_end &&
    same_end_chunk &&
    same_end_offset &&
    obj_str_or(payload, "quote", "") == next_quote &&
    prev_passage_str == next_passage_str {
    return "{\"changed\":false}"
  }

  let move_obj : Map[String, Json] = Map([])
  move_obj.set("id", j_str(id))
  move_obj.set("previousBlockId", j_str(chunk_id))
  move_obj.set("blockId", j_str(point_start_chunk_id))
  move_obj.set("anchor", j_obj(anchor))
  if has_version {
    move_obj.set("expectedVersion", j_int(version))
  }
  let out : Map[String, Json] = Map([])
  out.set("changed", j_bool(true))
  out.set("move", j_obj(move_obj))
  j_obj(out).stringify()
}

///|
#export_name("buildResolvedAnchorJson")
pub fn build_resolved_anchor_json(
  start_chunk_id : String,
  start_char_offset : Int,
  end_chunk_id : String,
  end_char_offset : Int,
  doc_start : Int,
  doc_end : Int,
  backwards : Bool,
  single_chunk : Bool,
  text : String,
  window_token_json : String,
  char_end : Int,
) -> String {
  let out : Map[String, Json] = Map([])
  out.set("startChunkId", j_str(start_chunk_id))
  out.set("startCharOffset", j_int(start_char_offset))
  out.set("endChunkId", j_str(end_chunk_id))
  out.set("endCharOffset", j_int(end_char_offset))
  out.set("docStart", j_int(doc_start))
  out.set("docEnd", j_int(doc_end))
  out.set("backwards", j_bool(backwards))
  out.set("singleChunk", j_bool(single_chunk))
  out.set("text", j_str(text))
  out.set("windowToken", parse_json_opt(window_token_json).unwrap_or(j_obj(Map([]))))
  out.set("chunkId", j_str(start_chunk_id))
  out.set("charOffset", j_int(start_char_offset))
  out.set("charEnd", j_int(char_end))
  out.set("docOffset", j_int(doc_start))
  j_obj(out).stringify()
}
