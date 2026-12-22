///| Pure cross-block selection & deletion planner for `apps/web/src/components/document/use-flow-selection-delete.ts`.

///|
pub fn fsd_resolve_row_message_id(body_attr : String, timeline_row_id : String) -> String {
  let trimmed = ce_trim(body_attr)
  if trimmed.length() > 0 {
    return trimmed
  }
  if ce_starts_with(timeline_row_id, "message:") {
    timeline_row_id.unsafe_substring(start=8, end=timeline_row_id.length())
  } else {
    timeline_row_id
  }
}

///|
pub fn fsd_restore_gesture_plan(input_json : String) -> String {
  let m = ce_parse_obj(input_json)
  let out : Map[String, Json] = Map([])
  let has_anchor = ce_bool(m, "hasAnchor", false)
  let has_new_index = ce_bool(m, "hasNewIndex", false)
  if !has_anchor || !has_new_index {
    out.set("restored", Json::boolean(false))
    return Json::object(out).stringify()
  }
  let anchor_row = ce_int(m, "anchorRowIndex", 0)
  let focus_row = ce_int(m, "focusRowIndex", anchor_row)
  let new_index = ce_int(m, "newAnchorIndex", 0)
  let shift = new_index - anchor_row
  let all_same = ce_bool(m, "allSpanRowsIdentical", false)
  if !all_same {
    out.set("restored", Json::boolean(false))
    return Json::object(out).stringify()
  }
  out.set("restored", Json::boolean(true))
  out.set("nextAnchorRowIndex", Json::number(new_index.to_double()))
  out.set("nextFocusRowIndex", Json::number((focus_row + shift).to_double()))
  Json::object(out).stringify()
}

///|
pub fn fsd_is_backwards_selection(
  anchor_row : Int,
  anchor_offset : Int,
  focus_row : Int,
  focus_offset : Int,
) -> Bool {
  if anchor_row < focus_row {
    false
  } else if anchor_row > focus_row {
    true
  } else {
    anchor_offset > focus_offset
  }
}

///|
pub fn fsd_row_covers_under_words_grid(
  row_index : Int,
  start_row : Int,
  end_row : Int,
  start_offset : Int,
  start_body_len : Int,
  start_in_grid : Bool,
  end_in_grid : Bool,
  single_row_grid : Bool,
) -> Bool {
  if single_row_grid {
    return row_index == start_row
  }
  if row_index > start_row && row_index < end_row {
    return true
  }
  if row_index == start_row && row_index < end_row {
    return start_in_grid || start_offset < start_body_len || start_body_len == 0
  }
  if row_index == end_row && row_index > start_row {
    return end_in_grid
  }
  false
}

///|
pub fn fsd_plan_cross_selection(input_json : String) -> String {
  let m = ce_parse_obj(input_json)
  let start_row = ce_int(m, "startRow", 0)
  let end_row = ce_int(m, "endRow", 0)
  let start_off = ce_int(m, "startOff", 0)
  let end_off = ce_int(m, "endOff", 0)
  let start_in_grid = ce_bool(m, "startInGrid", false)
  let end_in_grid = ce_bool(m, "endInGrid", false)
  let start_body_len = ce_int(m, "startBodyLen", 0)
  let single_row_grid = ce_bool(m, "singleRowAttachmentGrid", false)
  let rows = ce_arr(m, "rows")

  let out : Map[String, Json] = Map([])
  let mut projected = false
  let mut includes_media = false
  let mut exact = true
  let parts : Array[String] = []
  let row_plans : Array[Json] = []

  for item in rows {
    let r = match item {
      Object(o) => o
      _ => continue
    }
    let row_idx = ce_int(r, "rowIndex", 0)
    let is_start = row_idx == start_row
    let is_end = row_idx == end_row
    if ce_bool(r, "boundaryBodyMismatch", false) {
      out.set("kind", Json::string("null"))
      return Json::object(out).stringify()
    }
    if ce_bool(r, "isProjected", false) {
      if ce_bool(r, "snapshotMismatch", false) {
        out.set("kind", Json::string("null"))
        return Json::object(out).stringify()
      }
      let has_proj_frags = ce_bool(r, "hasProjectedFragments", false)
      let co_editable = ce_bool(r, "coEditable", false)
      if !has_proj_frags || !co_editable {
        exact = false
      }
      if ce_bool(r, "hasAttachments", false) {
        includes_media = true
      }
      let ptext = ce_str(r, "projectedSlice", "")
      if ptext.length() > 0 {
        parts.push(ptext)
      }
      projected = true
      let rp : Map[String, Json] = Map([])
      rp.set("kind", Json::string("projected"))
      rp.set("rowIndex", Json::number(row_idx.to_double()))
      rp.set("includeFragments", Json::boolean(has_proj_frags && co_editable))
      row_plans.push(Json::object(rp))
      continue
    }
    if ce_bool(r, "staleProjectedOrPage", false) || !ce_bool(r, "coEditable", false) || ce_str(r, "messageId", "").length() == 0 {
      out.set("kind", Json::string("null"))
      return Json::object(out).stringify()
    }
    let body = ce_str(r, "body", "")
    let slice_start = if is_start { start_off } else { 0 }
    let slice_end = if is_end { end_off } else { body.length() }
    let covers_grid = fsd_row_covers_under_words_grid(
      row_idx,
      start_row,
      end_row,
      start_off,
      start_body_len,
      start_in_grid,
      end_in_grid,
      single_row_grid,
    )
    let grid_count = if covers_grid { ce_int(r, "unplacedCount", 0) } else { 0 }
    if single_row_grid && (ce_trim(body).length() > 0 || grid_count == 0 || start_row != end_row) {
      out.set("kind", Json::string("null"))
      return Json::object(out).stringify()
    }
    if ce_bool(r, "mediaEdgeMismatch", false) {
      out.set("kind", Json::string("null"))
      return Json::object(out).stringify()
    }
    let selected = if slice_start >= 0 && slice_end >= slice_start && slice_end <= body.length() {
      body.unsafe_substring(start=slice_start, end=slice_end)
    } else {
      ""
    }
    let removed_count = ce_int(r, "removedInlineCount", 0) + grid_count
    if removed_count > 0 || ce_contains(selected, "](attachment:") || ce_contains(selected, "](xmatrix:channel-") {
      includes_media = true
    }
    if selected.length() > 0 {
      parts.push(selected)
    }
    let rp : Map[String, Json] = Map([])
    rp.set("kind", Json::string("flow"))
    rp.set("rowIndex", Json::number(row_idx.to_double()))
    rp.set("from", Json::number(slice_start.to_double()))
    rp.set("to", Json::number(slice_end.to_double()))
    rp.set("coversGrid", Json::boolean(covers_grid))
    row_plans.push(Json::object(rp))
  }

  let sb = StringBuilder()
  for i = 0; i < parts.length(); i = i + 1 {
    if i > 0 {
      sb.write_string("\n\n")
    }
    sb.write_string(parts[i])
  }
  out.set("kind", Json::string(if exact { "range" } else { "copy" }))
  out.set("projected", Json::boolean(projected))
  out.set("joinedParts", Json::string(sb.to_string()))
  out.set("includesMedia", Json::boolean(includes_media))
  out.set("rowPlans", Json::array(row_plans))
  Json::object(out).stringify()
}

///|
pub fn fsd_plan_key_down(input_json : String) -> String {
  let m = ce_parse_obj(input_json)
  let out : Map[String, Json] = Map([])
  let trusted = ce_bool(m, "isTrusted", false)
  let prevented = ce_bool(m, "defaultPrevented", false)
  let composing = ce_bool(m, "isComposing", false)
  let key = ce_str(m, "key", "")
  let excluded = ce_bool(m, "excluded", false)
  if !trusted || prevented || composing || key == "Process" || excluded {
    out.set("action", Json::string("ignore"))
    return Json::object(out).stringify()
  }
  let shift = ce_bool(m, "shiftKey", false)
  let alt = ce_bool(m, "altKey", false)
  let ctrl = ce_bool(m, "ctrlKey", false)
  let meta = ce_bool(m, "metaKey", false)
  let has_active_cross = ce_bool(m, "hasActiveCross", false)
  let is_receiver_target = ce_bool(m, "isReceiverTarget", false)
  let receiver_has_value = ce_bool(m, "receiverHasValue", false)
  let has_clipboard = ce_bool(m, "hasClipboard", false)
  let repeat = ce_bool(m, "repeat", false)

  if shift && !alt && !ctrl && !meta && (key == "ArrowLeft" || key == "ArrowRight") {
    out.set("action", Json::string("extend"))
    out.set("forward", Json::boolean(key == "ArrowRight"))
    return Json::object(out).stringify()
  }
  if has_active_cross && key == "Tab" {
    out.set("action", Json::string("clear"))
    out.set("prevent", Json::boolean(false))
    return Json::object(out).stringify()
  }
  if has_active_cross && key == "Escape" {
    out.set("action", Json::string("clear"))
    out.set("prevent", Json::boolean(true))
    return Json::object(out).stringify()
  }
  if has_active_cross && is_receiver_target && (receiver_has_value || (!meta && !ctrl && key.length() == 1)) {
    out.set("action", Json::string("ignore"))
    return Json::object(out).stringify()
  }
  if meta || ctrl || alt {
    if !has_active_cross || alt || shift || meta == ctrl {
      out.set("action", Json::string("ignore"))
      return Json::object(out).stringify()
    }
    let lk = ce_lower(key)
    if (lk == "c" || lk == "x") && has_clipboard {
      out.set("action", Json::string("clipboard"))
      out.set("cut", Json::boolean(lk == "x"))
      out.set("run", Json::boolean(!repeat))
      return Json::object(out).stringify()
    }
    out.set("action", Json::string("ignore"))
    return Json::object(out).stringify()
  }
  if key == "Backspace" || key == "Delete" {
    out.set("action", Json::string("edit"))
    out.set("replacement", Json::string(""))
    return Json::object(out).stringify()
  }
  if key.length() == 1 {
    out.set("action", Json::string("edit"))
    out.set("replacement", Json::string(key))
    return Json::object(out).stringify()
  }
  out.set("action", Json::string("ignore"))
  Json::object(out).stringify()
}

///|
pub fn fsd_should_delete_slice_attachments(
  has_attachments : Bool,
  all_inline : Bool,
  grid_touched : Bool,
  body_empty_trimmed : Bool,
  start_offset : Int,
  end_offset : Int,
  body_len : Int,
) -> Bool {
  has_attachments && (all_inline || (grid_touched && (body_empty_trimmed || (start_offset == 0 && end_offset >= body_len))))
}

///|
pub fn fsd_is_transferable(
  has_cut_markdown : Bool,
  single_row_attachment_grid : Bool,
  cut : Bool,
  is_range : Bool,
  includes_media : Bool,
  recalls_with_attachments : Bool,
) -> Bool {
  if !has_cut_markdown || single_row_attachment_grid {
    return false
  }
  if cut && (if is_range { includes_media } else { recalls_with_attachments }) {
    return false
  }
  true
}
