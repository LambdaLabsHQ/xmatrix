///|
pub(all) struct CutoverChunkRange {
  start : Int32
  end : Int32
}

///|
#export_name("computeCutoverChunkRanges")
pub fn compute_cutover_chunk_ranges(
  item_byte_lengths : FixedArray[Int32],
  max_rows : Int32,
  max_bytes : Int32,
) -> FixedArray[CutoverChunkRange] {
  let ranges : Array[CutoverChunkRange] = []
  let n = item_byte_lengths.length()
  let mut start = 0
  let mut count = 0
  let mut current_bytes = 2
  let row_cap = max_rows.to_int()
  let byte_cap = max_bytes.to_int()
  for i = 0; i < n; i = i + 1 {
    let item_bytes = item_byte_lengths[i].to_int() + 1
    if count > 0 && (count >= row_cap || current_bytes + item_bytes > byte_cap) {
      ranges.push({ start, end: i })
      start = i
      count = 0
      current_bytes = 2
    }
    count = count + 1
    current_bytes = current_bytes + item_bytes
  }
  if count > 0 {
    ranges.push({ start, end: n })
  }
  FixedArray::from_array(ranges)
}

///|
#export_name("computeCutoverCursorPos")
pub fn compute_cutover_cursor_pos(
  position : String?,
  timeline_sequence : String,
) -> String {
  match position {
    Some(p) => if p.length() > 0 { return p }
    None => ()
  }
  let len = timeline_sequence.length()
  if len >= 19 {
    timeline_sequence
  } else {
    let buf = StringBuilder(capacity=19)
    for _i = 0; _i < 19 - len; _i = _i + 1 {
      buf.write_char('0')
    }
    buf.write_string(timeline_sequence)
    buf.to_string()
  }
}

///|
pub(all) struct DocumentBlocksReadPlan {
  mode : String
  query_name : String
  forward : Bool
  fetch_limit : Int32
}

///|
#export_name("selectDocumentBlocksReadPlan")
pub fn select_document_blocks_read_plan(
  limit : Double,
  has_endpoints : Bool,
  has_before_sequence : Bool,
  has_before_position : Bool,
  has_before_block_id : Bool,
  has_after_position : Bool,
  has_after_block_id : Bool,
) -> DocumentBlocksReadPlan {
  let trunc_limit = if limit == limit { limit.trunc().to_int() } else { 1 }
  let clamped = if trunc_limit < 1 {
    1
  } else if trunc_limit > 200 {
    200
  } else {
    trunc_limit
  }
  let fetch_limit = clamped + 1
  if has_endpoints {
    {
      mode: "endpoints",
      query_name: "channel_document_blocks_read_endpoints_v2",
      forward: false,
      fetch_limit,
    }
  } else if has_before_sequence {
    {
      mode: "before_seq",
      query_name: "channel_document_blocks_read_before_seq_v2",
      forward: false,
      fetch_limit,
    }
  } else if has_before_position && has_before_block_id {
    {
      mode: "before_pair",
      query_name: "channel_document_blocks_read_before_pair_v3",
      forward: false,
      fetch_limit,
    }
  } else if has_before_position {
    {
      mode: "before_pos",
      query_name: "channel_document_blocks_read_before_pos_v3",
      forward: false,
      fetch_limit,
    }
  } else if has_after_position && has_after_block_id {
    {
      mode: "after_pair",
      query_name: "channel_document_blocks_read_after_pair_v2",
      forward: true,
      fetch_limit,
    }
  } else if has_after_position {
    {
      mode: "after_pos",
      query_name: "channel_document_blocks_read_after_pos_v2",
      forward: true,
      fetch_limit,
    }
  } else {
    {
      mode: "tail",
      query_name: "channel_document_blocks_read_tail_v3",
      forward: false,
      fetch_limit,
    }
  }
}

///|
pub(all) struct CutoverConfirmDecision {
  confirmed : Bool
  content_revision : Double
}

///|
#export_name("decideCutoverConfirm")
pub fn decide_cutover_confirm(
  has_row : Bool,
  storage_mode : String,
  has_content_revision : Bool,
  content_revision : Double,
  has_cutover_revision : Bool,
  cutover_revision : Double,
  current_xmin : String,
  expected_xmin : String,
  expected_revision : Double,
) -> CutoverConfirmDecision {
  if !has_row || storage_mode != "document" {
    return { confirmed: false, content_revision: 0.0 }
  }
  let cur_rev = if has_content_revision {
    content_revision
  } else {
    expected_revision
  }
  let xmin_match = expected_xmin.length() > 0 && current_xmin == expected_xmin
  let rev_match = has_cutover_revision && cutover_revision == expected_revision
  if xmin_match || rev_match || cur_rev >= expected_revision {
    { confirmed: true, content_revision: cur_rev }
  } else {
    { confirmed: false, content_revision: 0.0 }
  }
}

///|
#export_name("mapDocumentCommentRowJson")
pub fn map_document_comment_row_json(
  row_json : String,
  created_at : String,
  updated_at : String,
) -> String {
  let row = parse_json_obj(row_json).unwrap_or(Map([]))
  let out : Map[String, Json] = Map([])
  out["commentId"] = jstr(json_as_str(row.get("comment_id")))
  out["channelId"] = jstr(json_as_str(row.get("channel_id")))
  out["anchorBlockId"] = match json_is_truthy_str(row.get("anchor_block_id")) {
    Some(s) => jstr(s)
    None => jnull()
  }
  out["endBlockId"] = match json_is_truthy_str(row.get("end_block_id")) {
    Some(s) => jstr(s)
    None => jnull()
  }
  let cross_source = json_get_bool(row, "cross_source")
  let payload_anchor_doc = match json_get_obj(row, "payload_json") {
    Some(p) => json_get_str(p, "anchorKind") == Some("document")
    None => false
  }
  out["native"] = jbool(cross_source || payload_anchor_doc)
  out["crossSource"] = jbool(cross_source)
  out["sourceSpans"] = match row.get("source_spans_json") {
    Some(Array(a)) => jarr(a)
    _ => jarr([])
  }
  let restricted : Array[Json] = []
  match row.get("restricted_page_ids") {
    Some(Array(a)) =>
      for item in a {
        restricted.push(jstr(json_as_str(Some(item))))
      }
    _ => ()
  }
  out["restrictedPageIds"] = jarr(restricted)
  out["payload"] = row.get("payload_json").unwrap_or(jnull())
  let status_raw = json_get_str(row, "status").unwrap_or("")
  let status = if status_raw == "resolved" {
    "resolved"
  } else if status_raw == "resolving" {
    "resolving"
  } else {
    "open"
  }
  out["status"] = jstr(status)
  out["authorUserId"] = jstr(json_as_str(row.get("author_user_id")))
  out["authorLabel"] = jstr(json_as_str(row.get("author_label")))
  out["version"] = jnum(json_as_num(row.get("version")).unwrap_or(0.0))
  out["createdAt"] = jstr(created_at)
  out["updatedAt"] = jstr(updated_at)
  jobj(out).stringify()
}

///|
#export_name("mapDocumentBlockRowJson")
pub fn map_document_block_row_json(
  row_json : String,
  archived_at : String?,
  created_at : String,
  updated_at : String,
) -> String {
  let row = parse_json_obj(row_json).unwrap_or(Map([]))
  let out : Map[String, Json] = Map([])
  out["blockId"] = jstr(json_as_str(row.get("block_id")))
  out["position"] = jstr(json_as_str(row.get("position")))
  out["legacySequence"] = match json_as_num(row.get("legacy_sequence")) {
    Some(n) => jnum(n)
    None => jnull()
  }
  out["blockKind"] = jstr(json_as_str(row.get("block_kind")))
  match row.get("annotations") {
    Some(Array(a)) => out["annotations"] = jarr(a)
    _ => ()
  }
  out["body"] = jstr(json_as_str(row.get("body")))
  out["entityVersion"] = jnum(json_as_num(row.get("entity_version")).unwrap_or(0.0))
  out["authorKind"] = jstr(json_as_str(row.get("author_kind")))
  out["authorId"] = jstr(json_as_str(row.get("author_id")))
  out["attachments"] = match row.get("attachments_json") {
    Some(Array(a)) => jarr(a)
    _ => jarr([])
  }
  out["metadata"] = match row.get("metadata_json") {
    Some(Object(m)) => jobj(m)
    _ => jobj(Map([]))
  }
  out["archivedAt"] = match archived_at {
    Some(s) => jstr(s)
    None => jnull()
  }
  out["createdAt"] = jstr(created_at)
  out["updatedAt"] = jstr(updated_at)
  jobj(out).stringify()
}

///|
#export_name("extractAttachmentPresentationResidualJson")
pub fn extract_attachment_presentation_residual_json(att_json : String) -> String? {
  let att = match parse_json_obj(att_json) {
    Some(m) => m
    None => return None
  }
  let keys = ["durationMs", "width", "height", "transcodingStatus"]
  let residual : Map[String, Json] = Map([])
  for key in keys {
    match att.get(key) {
      Some(v) => residual[key] = v
      None => ()
    }
  }
  if residual.is_empty() {
    None
  } else {
    Some(jobj(residual).stringify())
  }
}

///|
#export_name("prepareDocumentCommentPayloadJson")
pub fn prepare_document_comment_payload_json(
  payload_json : String,
  native_doc : Bool,
) -> String {
  if !native_doc {
    return payload_json
  }
  match parse_json_obj(payload_json) {
    Some(m) => {
      let copy : Map[String, Json] = Map([])
      for k, v in m {
        copy[k] = v
      }
      copy["anchorKind"] = jstr("document")
      jobj(copy).stringify()
    }
    None => payload_json
  }
}

///|
#export_name("validateCutoverHeadAndParity")
pub fn validate_cutover_head_and_parity(
  has_head : Bool,
  storage_mode : String,
  head_revision : Double,
  expected_revision : Double,
  drifted_count : Double,
  orphan_count : Double,
) -> GateError {
  if !has_head || storage_mode != "document" || head_revision != expected_revision {
    return gate_err(
      "revision_conflict",
      409,
      "Channel document head revision did not match locked cutover revision.",
    )
  }
  if drifted_count != 0.0 || orphan_count != 0.0 {
    return gate_err(
      "cutover_parity_mismatch",
      500,
      "Channel cutover parity mismatch: drifted=" +
      drifted_count.to_int64().to_string() +
      ", orphans=" +
      orphan_count.to_int64().to_string(),
    )
  }
  gate_ok()
}

///|
#export_name("buildFlowCommentMoveBatchJson")
pub fn build_flow_comment_move_batch_json(changes_json : String) -> String {
  let changes = parse_json_arr(changes_json).unwrap_or([])
  let comment_ids : Array[Json] = []
  let block_ids : Array[Json] = []
  let end_block_ids : Array[Json] = []
  let anchor_jsons : Array[Json] = []
  let expected_versions : Array[Json] = []
  for val in changes {
    let c = match val {
      Object(o) => o
      _ => continue
    }
    let bid = json_as_str(c.get("blockId"))
    let anchor = json_get_obj(c, "anchor").unwrap_or(Map([]))
    let end_bid = json_get_str(anchor, "endChunkId").unwrap_or(bid)
    comment_ids.push(jstr(json_as_str(c.get("id"))))
    block_ids.push(jstr(bid))
    end_block_ids.push(jstr(end_bid))
    anchor_jsons.push(jstr(jobj(anchor).stringify()))
    expected_versions.push(jnum(json_as_num(c.get("expectedVersion")).unwrap_or(0.0)))
  }
  let out : Map[String, Json] = Map([])
  out["commentIds"] = jarr(comment_ids)
  out["blockIds"] = jarr(block_ids)
  out["endBlockIds"] = jarr(end_block_ids)
  out["anchorJsons"] = jarr(anchor_jsons)
  out["expectedVersions"] = jarr(expected_versions)
  jobj(out).stringify()
}
