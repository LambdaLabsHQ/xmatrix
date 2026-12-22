///|
#export_name("docResolveBlockKind")
pub fn doc_resolve_block_kind(
  has_list_item : Bool,
  item_checked_is_null : Bool,
  list_is_ordered : Bool,
  in_blockquote : Bool,
  parent_type_name : String,
  heading_level : Int,
) -> String {
  if has_list_item {
    if !item_checked_is_null {
      return "task"
    }
    return if list_is_ordered { "ordered" } else { "bullet" }
  }
  if in_blockquote {
    return "quote"
  }
  if parent_type_name == "heading" {
    if heading_level == 1 {
      return "h1"
    }
    if heading_level == 2 {
      return "h2"
    }
    return "h3"
  }
  if parent_type_name == "code_block" {
    return "code"
  }
  "paragraph"
}

///|
pub(all) struct SetBlockKindPlan {
  action : String
  heading_level : Int
  list_is_ordered : Bool
}

///|
#export_name("docPlanSetBlockKind")
pub fn doc_plan_set_block_kind(
  target_kind : String,
  current_kind : String,
) -> SetBlockKindPlan {
  let in_list = current_kind == "bullet" ||
    current_kind == "ordered" ||
    current_kind == "task"
  if target_kind == current_kind && target_kind != "paragraph" {
    if in_list {
      return { action: "lift_list_item", heading_level: 0, list_is_ordered: false }
    }
    if target_kind == "quote" {
      return { action: "lift_blockquote", heading_level: 0, list_is_ordered: false }
    }
    return { action: "set_paragraph", heading_level: 0, list_is_ordered: false }
  }
  if target_kind == "paragraph" {
    return {
      action: if in_list { "lift_list_item" } else { "set_paragraph" },
      heading_level: 0,
      list_is_ordered: false,
    }
  }
  if target_kind == "h1" {
    return { action: "set_heading", heading_level: 1, list_is_ordered: false }
  }
  if target_kind == "h2" {
    return { action: "set_heading", heading_level: 2, list_is_ordered: false }
  }
  if target_kind == "h3" {
    return { action: "set_heading", heading_level: 3, list_is_ordered: false }
  }
  if target_kind == "code" {
    return { action: "set_code", heading_level: 0, list_is_ordered: false }
  }
  if target_kind == "quote" {
    return { action: "wrap_blockquote", heading_level: 0, list_is_ordered: false }
  }
  if target_kind == "task" {
    return {
      action: if in_list { "set_task" } else { "wrap_task_list" },
      heading_level: 0,
      list_is_ordered: false,
    }
  }
  let list_is_ordered = target_kind == "ordered"
  {
    action: if in_list { "convert_list" } else { "wrap_list" },
    heading_level: 0,
    list_is_ordered,
  }
}

///|
pub(all) struct SetLinkPlan {
  action : String
  trimmed_href : String
}

///|
#export_name("docPlanSetLink")
pub fn doc_plan_set_link(href : String, selection_empty : Bool) -> SetLinkPlan {
  let trimmed = trim_js(href)
  if selection_empty {
    if trimmed.length() == 0 {
      return { action: "noop", trimmed_href: "" }
    }
    return { action: "insert_text_link", trimmed_href: trimmed }
  }
  if trimmed.length() > 0 {
    { action: "replace_mark", trimmed_href: trimmed }
  } else {
    { action: "remove_mark", trimmed_href: "" }
  }
}

///|
pub(all) struct PasteLinkPlan {
  should_link : Bool
  trimmed_url : String
}

///|
#export_name("docPlanPasteLink")
pub fn doc_plan_paste_link(
  raw_text : String,
  selection_empty : Bool,
  in_code : Bool,
) -> PasteLinkPlan {
  let trimmed = trim_js(raw_text)
  if selection_empty || in_code {
    return { should_link: false, trimmed_url: "" }
  }
  let is_http = str_starts_with(trimmed, "http://") && trimmed.length() > 7
  let is_https = str_starts_with(trimmed, "https://") && trimmed.length() > 8
  if (!is_http && !is_https) || str_has_ws(trimmed, 0) {
    return { should_link: false, trimmed_url: "" }
  }
  { should_link: true, trimmed_url: trimmed }
}

///|
pub(all) struct TaskShortcutPlan {
  matched : Bool
  checked : Bool
}

///|
#export_name("docPlanTaskShortcut")
pub fn doc_plan_task_shortcut(
  in_list_item : Bool,
  already_checked : Bool,
  text_content : String,
  parent_offset : Int,
) -> TaskShortcutPlan {
  if !in_list_item || already_checked || parent_offset != 4 {
    return { matched: false, checked: false }
  }
  if str_starts_with(text_content, "[ ] ") {
    return { matched: true, checked: false }
  }
  if str_starts_with(text_content, "[x] ") {
    return { matched: true, checked: true }
  }
  { matched: false, checked: false }
}

///|
pub(all) struct DeleteInlineAtomPlan {
  should_delete : Bool
  from : Int
  to : Int
}

///|
#export_name("docPlanDeleteAdjacentInlineAtom")
pub fn doc_plan_delete_adjacent_inline_atom(
  selection_empty : Bool,
  has_node : Bool,
  is_inline : Bool,
  is_atom : Bool,
  is_text : Bool,
  pos : Int,
  node_size : Int,
  backward : Bool,
) -> DeleteInlineAtomPlan {
  if !selection_empty || !has_node || !is_inline || !is_atom || is_text {
    return { should_delete: false, from: 0, to: 0 }
  }
  let start = if backward { pos - node_size } else { pos }
  { should_delete: true, from: start, to: start + node_size }
}

///|
#export_name("docNormalizeTaskPreview")
pub fn doc_normalize_task_preview(text : String) -> String {
  let len = text.length()
  let buf = StringBuilder()
  let mut in_ws = false
  let mut emitted = 0
  let mut started = false
  for i = 0; i < len && emitted < 140; i = i + 1 {
    let c = text.code_unit_at(i).to_int()
    if is_js_ws(c) {
      if started {
        in_ws = true
      }
    } else {
      if in_ws {
        buf.write_char(' ')
        emitted = emitted + 1
        in_ws = false
        if emitted >= 140 {
          break
        }
      }
      started = true
      buf.write_string(slice_str(text, i, i + 1))
      emitted = emitted + 1
    }
  }
  buf.to_string()
}

///|
#export_name("docResolveTaskPreviewText")
pub fn doc_resolve_task_preview_text(
  has_active : Bool,
  active_index : Int,
  states_checked : FixedArray[Int],
  previews : FixedArray[String],
) -> String {
  let n = previews.length()
  if n == 0 {
    return ""
  }
  if has_active && active_index >= 0 && active_index < n {
    return previews[active_index]
  }
  for i = 0; i < states_checked.length() && i < n; i = i + 1 {
    if states_checked[i] == 0 {
      return previews[i]
    }
  }
  previews[0]
}

///|
#export_name("docHasRemoteAwarenessChange")
pub fn doc_has_remote_awareness_change(
  added : FixedArray[Int],
  updated : FixedArray[Int],
  removed : FixedArray[Int],
  own_client_id : Int,
) -> Bool {
  for i = 0; i < added.length(); i = i + 1 {
    if added[i] != own_client_id {
      return true
    }
  }
  for i = 0; i < updated.length(); i = i + 1 {
    if updated[i] != own_client_id {
      return true
    }
  }
  for i = 0; i < removed.length(); i = i + 1 {
    if removed[i] != own_client_id {
      return true
    }
  }
  false
}

///|
fn is_valid_hex6_color(color : String) -> Bool {
  if color.length() != 7 || color.code_unit_at(0).to_int() != 0x23 {
    return false
  }
  for i = 1; i < 7; i = i + 1 {
    if !is_ascii_hex(color.code_unit_at(i).to_int()) {
      return false
    }
  }
  true
}

///|
pub(all) struct SharedYjsCursorDecoPlan {
  valid : Bool
  needs_user_patch : Bool
  color : String
  name : String
  head : Int
  has_selection : Bool
  sel_from : Int
  sel_to : Int
}

///|
#export_name("docPlanSharedYjsCursorDeco")
pub fn doc_plan_shared_yjs_cursor_deco(
  has_color : Bool,
  color_is_string : Bool,
  raw_color : String,
  has_name : Bool,
  raw_name : String,
  client_id : Int,
  has_anchor : Bool,
  anchor_pos : Int,
  has_head : Bool,
  head_pos : Int,
  maxsize : Int,
) -> SharedYjsCursorDecoPlan {
  if !has_anchor || !has_head {
    return {
      valid: false,
      needs_user_patch: false,
      color: "",
      name: "",
      head: 0,
      has_selection: false,
      sel_from: 0,
      sel_to: 0,
    }
  }
  let needs_user_patch = !has_color || !has_name
  let color = if !has_color {
    "#ffa500"
  } else if color_is_string && is_valid_hex6_color(raw_color) {
    raw_color
  } else {
    raw_color
  }
  let name = if has_name { raw_name } else { "User: " + client_id.to_string() }
  let clamped_anchor = min_int(anchor_pos, maxsize)
  let clamped_head = min_int(head_pos, maxsize)
  let sel_from = min_int(clamped_anchor, clamped_head)
  let sel_to = max_int(clamped_anchor, clamped_head)
  {
    valid: true,
    needs_user_patch,
    color,
    name,
    head: clamped_head,
    has_selection: sel_to > sel_from,
    sel_from,
    sel_to,
  }
}

///|
pub(all) struct CursorPublishSchedulePlan {
  action : String
  delay_ms : Int
}

///|
#export_name("docPlanLocalCursorPublishSchedule")
pub fn doc_plan_local_cursor_publish_schedule(
  immediate : Bool,
  elapsed_ms : Int,
  coalesce_ms : Int,
  has_timer : Bool,
) -> CursorPublishSchedulePlan {
  if immediate || elapsed_ms >= coalesce_ms {
    return { action: "publish_now", delay_ms: 0 }
  }
  if !has_timer {
    return { action: "schedule_timer", delay_ms: coalesce_ms - elapsed_ms }
  }
  { action: "noop", delay_ms: 0 }
}

///|
#export_name("docIsLiveCursorActivity")
pub fn doc_is_live_cursor_activity(activity : String, is_idle : Bool) -> Bool {
  !is_idle &&
  (activity == "editing" || activity == "writing" || activity == "thinking")
}

///|
#export_name("docPlanCursorGlidePrune")
pub fn doc_plan_cursor_glide_prune(
  anchor_client_ids : FixedArray[Int],
  anchor_ages_ms : FixedArray[Int],
  seen_client_ids : FixedArray[Int],
  awareness_client_ids : FixedArray[Int],
  max_age_ms : Int,
) -> FixedArray[Int] {
  let n = min_int(anchor_client_ids.length(), anchor_ages_ms.length())
  let mut count = 0
  for i = 0; i < n; i = i + 1 {
    let cid = anchor_client_ids[i]
    if !fixed_int_contains(seen_client_ids, cid) &&
      (
        !fixed_int_contains(awareness_client_ids, cid) ||
        anchor_ages_ms[i] > max_age_ms
      ) {
      count = count + 1
    }
  }
  let out = FixedArray::make(count, 0)
  let mut idx = 0
  for i = 0; i < n; i = i + 1 {
    let cid = anchor_client_ids[i]
    if !fixed_int_contains(seen_client_ids, cid) &&
      (
        !fixed_int_contains(awareness_client_ids, cid) ||
        anchor_ages_ms[i] > max_age_ms
      ) {
      out[idx] = cid
      idx = idx + 1
    }
  }
  out
}

///|
pub(all) struct RemoteChangeDecoPlan {
  kind : String
  from : Int
  to : Int
  client_id : Int
  style : String
  is_agent : Bool
}

///|
#export_name("docPlanRemoteChangeDeco")
pub fn doc_plan_remote_change_deco(
  age_ms : Int,
  remote_change_ms : Int,
  color : String,
  is_agent : Bool,
  client_id : Int,
  is_node : Bool,
  has_from : Bool,
  from_pos : Int,
  has_to : Bool,
  to_pos : Int,
  doc_size : Int,
  has_words : Bool,
  words_from : Int,
  words_to : Int,
  has_non_text_node : Bool,
  node_size : Int,
) -> RemoteChangeDecoPlan {
  if age_ms >= remote_change_ms || color.length() == 0 || !has_from || from_pos >= doc_size {
    return { kind: "none", from: 0, to: 0, client_id: 0, style: "", is_agent: false }
  }
  let delay = max_int(0, age_ms)
  let style = "--page-change-color: " +
    color +
    "; --page-words-delay: -" +
    delay.to_string() +
    "ms"
  if is_node {
    if has_words {
      return { kind: "inline", from: words_from, to: words_to, client_id, style, is_agent }
    }
    if has_non_text_node {
      return {
        kind: "node",
        from: from_pos,
        to: from_pos + node_size,
        client_id,
        style,
        is_agent,
      }
    }
    return { kind: "none", from: 0, to: 0, client_id: 0, style: "", is_agent: false }
  }
  if has_to && to_pos > from_pos && to_pos <= doc_size {
    return { kind: "inline", from: from_pos, to: to_pos, client_id, style, is_agent }
  }
  { kind: "none", from: 0, to: 0, client_id: 0, style: "", is_agent: false }
}

///|
pub(all) struct RemoteChangeExpiryPlan {
  keep_indices : FixedArray[Int]
  has_next_expiry : Bool
  next_expiry_delay_ms : Int
}

///|
#export_name("docPlanRemoteChangeExpiry")
pub fn doc_plan_remote_change_expiry(
  ages_ms : FixedArray[Int],
  remote_change_ms : Int,
) -> RemoteChangeExpiryPlan {
  let n = ages_ms.length()
  let mut keep_count = 0
  let mut has_min = false
  let mut min_remaining = 0
  for i = 0; i < n; i = i + 1 {
    if ages_ms[i] < remote_change_ms {
      keep_count = keep_count + 1
      let rem = remote_change_ms - ages_ms[i]
      if rem > 0 && (!has_min || rem < min_remaining) {
        has_min = true
        min_remaining = rem
      }
    }
  }
  let keep = FixedArray::make(keep_count, 0)
  let mut k = 0
  for i = 0; i < n; i = i + 1 {
    if ages_ms[i] < remote_change_ms {
      keep[k] = i
      k = k + 1
    }
  }
  {
    keep_indices: keep,
    has_next_expiry: has_min,
    next_expiry_delay_ms: if has_min { min_remaining + 20 } else { 0 },
  }
}

///|
#export_name("docPlanSharedYjsCursorApply")
pub fn doc_plan_shared_yjs_cursor_apply(
  is_change_origin : Bool,
  awareness_updated : Bool,
  doc_changed : Bool,
) -> String {
  if is_change_origin || awareness_updated {
    "rebuild"
  } else if doc_changed {
    "map"
  } else {
    "keep"
  }
}

///|
pub(all) struct CursorMeasureResult {
  valid : Bool
  doc_x : Double
  doc_y : Double
}

///|
#export_name("docComputeCursorDocCoords")
pub fn doc_compute_cursor_doc_coords(
  rect_width : Double,
  rect_height : Double,
  rect_left : Double,
  rect_top : Double,
  has_scroll_el : Bool,
  host_left : Double,
  host_top : Double,
  scroll_left : Double,
  scroll_top : Double,
  win_scroll_x : Double,
  win_scroll_y : Double,
) -> CursorMeasureResult {
  if rect_width == 0.0 && rect_height == 0.0 {
    return { valid: false, doc_x: 0.0, doc_y: 0.0 }
  }
  if has_scroll_el {
    return {
      valid: true,
      doc_x: rect_left - host_left + scroll_left,
      doc_y: rect_top - host_top + scroll_top,
    }
  }
  { valid: true, doc_x: rect_left + win_scroll_x, doc_y: rect_top + win_scroll_y }
}

///|
pub(all) struct BulletListUpdatePlan {
  accept : Bool
  migrate_fold_key : Bool
}

///|
#export_name("docPlanBulletListUpdate")
pub fn doc_plan_bullet_list_update(
  same_type : Bool,
  prev_is_task : Bool,
  next_is_task : Bool,
  prev_nested : Bool,
  next_nested : Bool,
  prev_show_header : Bool,
  next_show_header : Bool,
  prev_fold_key : String,
  next_fold_key : String,
  collapsed : Bool,
) -> BulletListUpdatePlan {
  if !same_type ||
    next_is_task != prev_is_task ||
    next_nested != prev_nested ||
    next_show_header != prev_show_header {
    return { accept: false, migrate_fold_key: false }
  }
  let migrate_fold_key = next_is_task &&
    !next_nested &&
    collapsed &&
    next_fold_key != prev_fold_key
  { accept: true, migrate_fold_key }
}

