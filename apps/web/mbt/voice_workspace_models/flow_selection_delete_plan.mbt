///| Pure single-block and cross-block Flow selection deletion/cut/replace
/// planning (clamping, boundary trimming, barrier isolation, attachment
/// preservation, and mutation-op synthesis). Works together with Z3-proved
/// `@xmatrix/core-mbt` bounds/merge invariants called by the TS wrapper.

///|
priv struct FlowSlice {
  block_id : String
  body : String
  editable : Bool
  has_attachments : Bool
  delete_attachments : Bool
  start_offset : Int
  end_offset : Int
}

///|
fn parse_flow_slice(j : Json) -> FlowSlice? {
  let m = match vw_as_obj(j) {
    Some(o) => o
    None => return None
  }
  let block_id = vw_get_str(m, "blockId").unwrap_or("")
  let body = vw_get_str(m, "body").unwrap_or("")
  let editable = vw_get_bool(m, "editable").unwrap_or(false)
  let has_attachments = vw_get_bool(m, "hasAttachments").unwrap_or(false)
  let delete_attachments = vw_get_bool(m, "deleteAttachments").unwrap_or(false)
  let raw_start = vw_get_num(m, "startOffset").unwrap_or(0.0).to_int()
  let raw_end = vw_get_num(m, "endOffset").unwrap_or(0.0).to_int()
  let blen = body.length()
  let start_offset = if raw_start < 0 { 0 } else if raw_start > blen { blen } else { raw_start }
  let end_clamped = if raw_end > blen { blen } else { raw_end }
  let end_offset = if end_clamped < start_offset { start_offset } else { end_clamped }
  Some({
    block_id,
    body,
    editable,
    has_attachments,
    delete_attachments,
    start_offset,
    end_offset,
  })
}

///|
fn slice_to_json(s : FlowSlice) -> Json {
  let m : Map[String, Json] = Map([])
  m["blockId"] = Json::string(s.block_id)
  m["body"] = Json::string(s.body)
  m["editable"] = Json::boolean(s.editable)
  m["hasAttachments"] = Json::boolean(s.has_attachments)
  m["deleteAttachments"] = Json::boolean(s.delete_attachments)
  m["startOffset"] = Json::number(s.start_offset.to_double())
  m["endOffset"] = Json::number(s.end_offset.to_double())
  Json::object(m)
}

///|
fn is_touched_slice(s : FlowSlice) -> Bool {
  s.start_offset < s.end_offset || (s.has_attachments && s.delete_attachments)
}

///|
fn preserves_attachments(s : FlowSlice) -> Bool {
  s.has_attachments && !s.delete_attachments
}

///|
fn make_edit_op(block_id : String, base_body : String, next_body : String) -> Json {
  let m : Map[String, Json] = Map([])
  m["kind"] = Json::string("edit")
  m["blockId"] = Json::string(block_id)
  m["baseBody"] = Json::string(base_body)
  m["nextBody"] = Json::string(next_body)
  Json::object(m)
}

///|
fn make_recall_op(block_id : String) -> Json {
  let m : Map[String, Json] = Map([])
  m["kind"] = Json::string("recall")
  m["blockId"] = Json::string(block_id)
  Json::object(m)
}

///|
fn clear_or_recall_op(s : FlowSlice) -> Json {
  if preserves_attachments(s) {
    make_edit_op(s.block_id, s.body, "")
  } else {
    make_recall_op(s.block_id)
  }
}

///|
fn make_plan_json(
  ops : Array[Json],
  cut_markdown : String,
  focus_block_id : String?,
  focus_caret_offset : Int,
  focus_body_override : String?,
  moved_suffix_from : String?,
) -> String {
  let m : Map[String, Json] = Map([])
  m["ops"] = Json::array(ops)
  m["cutMarkdown"] = Json::string(cut_markdown)
  m["focusBlockId"] = vw_json_opt_str(focus_block_id)
  m["focusCaretOffset"] = Json::number(focus_caret_offset.to_double())
  match focus_body_override {
    Some(b) => m["focusBodyOverride"] = Json::string(b)
    None => ()
  }
  match moved_suffix_from {
    Some(id) => m["movedSuffixFrom"] = Json::string(id)
    None => ()
  }
  Json::object(m).stringify()
}

///|
fn prepare_single(only : FlowSlice, replacement_len : Int) -> String {
  if !only.editable {
    return "{\"kind\":\"none\"}"
  }
  if only.body.length() == 0 && only.has_attachments && only.delete_attachments {
    if replacement_len > 0 {
      return "{\"kind\":\"none\"}"
    }
    let m : Map[String, Json] = Map([])
    m["kind"] = Json::string("direct")
    m["plan"] = Json::object({
      "ops": Json::array([make_recall_op(only.block_id)]),
      "cutMarkdown": Json::string(""),
      "focusBlockId": Json::null(),
      "focusCaretOffset": Json::number(0.0),
    })
    return Json::object(m).stringify()
  }
  let m : Map[String, Json] = Map([])
  m["kind"] = Json::string("single")
  m["only"] = slice_to_json(only)
  m["bodyLen"] = Json::number(only.body.length().to_double())
  m["rawStart"] = Json::number(only.start_offset.to_double())
  m["rawEnd"] = Json::number(only.end_offset.to_double())
  Json::object(m).stringify()
}

///|
#export_name("fsdPrepareSelectionJson")
pub fn fsd_prepare_selection_json(raw_slices_json : String, replacement_len : Int) -> String {
  let raw_arr = match vw_parse_sentinel(raw_slices_json) {
    Some(Array(arr)) => arr
    _ => return "{\"kind\":\"none\"}"
  }
  let clamped : Array[FlowSlice] = []
  for item in raw_arr {
    match parse_flow_slice(item) {
      Some(s) => clamped.push(s)
      None => ()
    }
  }
  if clamped.length() == 0 {
    return "{\"kind\":\"none\"}"
  }
  let mut first_idx = 0
  while first_idx < clamped.length() && !is_touched_slice(clamped[first_idx]) {
    first_idx += 1
  }
  let mut last_idx = clamped.length() - 1
  while last_idx >= first_idx && !is_touched_slice(clamped[last_idx]) {
    last_idx -= 1
  }
  if first_idx > last_idx {
    return "{\"kind\":\"none\"}"
  }
  let effective : Array[FlowSlice] = []
  let mut any_editable = false
  for i = first_idx; i <= last_idx; i = i + 1 {
    if clamped[i].editable {
      any_editable = true
    }
    effective.push(clamped[i])
  }
  if !any_editable {
    return "{\"kind\":\"none\"}"
  }
  if effective.length() == 1 {
    return prepare_single(effective[0], replacement_len)
  }
  let mut first_ed = 0
  while first_ed < effective.length() && !effective[first_ed].editable {
    first_ed += 1
  }
  let mut last_ed = effective.length() - 1
  while last_ed >= first_ed && !effective[last_ed].editable {
    last_ed -= 1
  }
  if first_ed > last_ed {
    return "{\"kind\":\"none\"}"
  }
  if first_ed == last_ed {
    let only = effective[first_ed]
    if !is_touched_slice(only) {
      return "{\"kind\":\"none\"}"
    }
    return prepare_single(only, replacement_len)
  }
  let span : Array[Json] = []
  let mut has_middle_barrier = false
  let mut has_middle_editable = false
  for i = first_ed; i <= last_ed; i = i + 1 {
    let s = effective[i]
    span.push(slice_to_json(s))
    if i > first_ed && i < last_ed {
      if s.editable {
        has_middle_editable = true
      } else {
        has_middle_barrier = true
      }
    }
  }
  let first = effective[first_ed]
  let last = effective[last_ed]
  let m : Map[String, Json] = Map([])
  m["kind"] = Json::string("multi")
  m["span"] = Json::array(span)
  m["firstLen"] = Json::number(first.body.length().to_double())
  m["rawFirstStart"] = Json::number(first.start_offset.to_double())
  m["lastLen"] = Json::number(last.body.length().to_double())
  m["rawLastEnd"] = Json::number(last.end_offset.to_double())
  m["hasMiddleEditable"] = Json::boolean(has_middle_editable)
  m["hasMiddleBarrier"] = Json::boolean(has_middle_barrier)
  Json::object(m).stringify()
}

///|
#export_name("fsdBuildSinglePlanJson")
pub fn fsd_build_single_plan_json(
  only_json : String,
  valid : Bool,
  start : Int,
  end : Int,
  caret_offset : Int,
  replacement : String,
) -> String {
  if !valid {
    return "null"
  }
  let only = match vw_parse_sentinel(only_json) {
    Some(v) =>
      match parse_flow_slice(v) {
        Some(s) => s
        None => return "null"
      }
    None => return "null"
  }
  let cut_md = vw_slice(only.body, start, end)
  let next_body = vw_slice(only.body, 0, start) +
    replacement +
    vw_slice(only.body, end, only.body.length())
  if vw_trim(next_body).length() == 0 && !preserves_attachments(only) {
    return make_plan_json([make_recall_op(only.block_id)], cut_md, None, 0, None, None)
  }
  make_plan_json(
    [make_edit_op(only.block_id, only.body, next_body)],
    cut_md,
    Some(only.block_id),
    caret_offset,
    Some(next_body),
    None,
  )
}

///|
#export_name("fsdBuildMultiPlanJson")
pub fn fsd_build_multi_plan_json(
  span_json : String,
  has_middle_barrier : Bool,
  valid : Bool,
  first_start : Int,
  last_end : Int,
  caret_offset : Int,
  replacement : String,
) -> String {
  let raw_arr = match vw_parse_sentinel(span_json) {
    Some(Array(arr)) => arr
    _ => return "null"
  }
  let span : Array[FlowSlice] = []
  for item in raw_arr {
    match parse_flow_slice(item) {
      Some(s) => span.push(s)
      None => ()
    }
  }
  if span.length() < 2 {
    return "null"
  }
  if !valid {
    if replacement.length() > 0 {
      return "null"
    }
    let ops : Array[Json] = []
    for item in span {
      if item.editable && item.has_attachments && item.delete_attachments {
        ops.push(make_recall_op(item.block_id))
      }
    }
    if ops.length() == 0 {
      return "null"
    }
    return make_plan_json(ops, "", None, 0, None, None)
  }

  let first = span[0]
  let last = span[span.length() - 1]
  let cut_parts : Array[String] = []
  let first_cut = vw_slice(first.body, first_start, first.body.length())
  if first_cut.length() > 0 {
    cut_parts.push(first_cut)
  }
  for i = 1; i < span.length() - 1; i = i + 1 {
    let mid = span[i]
    if mid.editable && vw_trim(mid.body).length() > 0 {
      cut_parts.push(mid.body)
    }
  }
  let last_cut = vw_slice(last.body, 0, last_end)
  if last_cut.length() > 0 {
    cut_parts.push(last_cut)
  }
  let cut_md = vw_join(cut_parts, "\n\n")

  let ops : Array[Json] = []
  let prefix = vw_slice(first.body, 0, first_start)
  let suffix = vw_slice(last.body, last_end, last.body.length())

  if !has_middle_barrier {
    let merged_body = prefix + replacement + suffix
    if vw_trim(merged_body).length() == 0 && !preserves_attachments(first) {
      ops.push(make_recall_op(first.block_id))
      for i = 1; i < span.length() - 1; i = i + 1 {
        ops.push(clear_or_recall_op(span[i]))
      }
      ops.push(clear_or_recall_op(last))
      return make_plan_json(ops, cut_md, None, 0, None, None)
    }
    if first.has_attachments && first.delete_attachments && vw_trim(prefix).length() == 0 {
      let next_last_body = replacement + suffix
      ops.push(make_recall_op(first.block_id))
      for i = 1; i < span.length() - 1; i = i + 1 {
        ops.push(clear_or_recall_op(span[i]))
      }
      ops.push(make_edit_op(last.block_id, last.body, next_last_body))
      return make_plan_json(
        ops,
        cut_md,
        Some(last.block_id),
        replacement.length(),
        Some(next_last_body),
        None,
      )
    }
    ops.push(make_edit_op(first.block_id, first.body, merged_body))
    for i = 1; i < span.length() - 1; i = i + 1 {
      ops.push(clear_or_recall_op(span[i]))
    }
    ops.push(clear_or_recall_op(last))
    let moved_from : String? = if vw_trim(suffix).length() > 0 { Some(last.block_id) } else { None }
    return make_plan_json(
      ops,
      cut_md,
      Some(first.block_id),
      caret_offset,
      Some(merged_body),
      moved_from,
    )
  }

  let first_next_body = prefix + replacement
  let mut focus_block_id : String? = None
  let mut focus_caret = 0
  let mut focus_body : String? = None

  if vw_trim(first_next_body).length() == 0 && !preserves_attachments(first) {
    ops.push(make_recall_op(first.block_id))
  } else {
    ops.push(make_edit_op(first.block_id, first.body, first_next_body))
    focus_block_id = Some(first.block_id)
    focus_caret = caret_offset
    focus_body = Some(first_next_body)
  }
  for i = 1; i < span.length() - 1; i = i + 1 {
    let mid = span[i]
    if mid.editable {
      ops.push(clear_or_recall_op(mid))
    }
  }
  if vw_trim(suffix).length() == 0 && !preserves_attachments(last) {
    ops.push(make_recall_op(last.block_id))
  } else {
    ops.push(make_edit_op(last.block_id, last.body, suffix))
    if focus_block_id == None {
      focus_block_id = Some(last.block_id)
      focus_caret = 0
      focus_body = Some(suffix)
    }
  }
  make_plan_json(ops, cut_md, focus_block_id, focus_caret, focus_body, None)
}
