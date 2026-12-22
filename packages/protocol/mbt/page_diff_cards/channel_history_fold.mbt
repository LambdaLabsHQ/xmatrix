///|
const MAX_FOLD_EXPANDED_HISTORY_LIMIT_MBT : Int = 100

///|
pub(all) struct RawOwnedPrivateConnectorMsg {
  message_id : String
  sender_kind : String
  recalled : Bool
  edited : Bool
  has_connector_invocation : Bool
  private_result_owner : String
  reply_to_id : String
  is_system_fact : Bool
  has_connector_receipt : Bool
  has_receipt_fixes : Bool
}

///|
pub(all) struct RawFoldRowInput {
  is_document_block : Bool
  recalled : Bool
  edited : Bool
  sender_kind : String
  activity_kind : String
  is_system_fact : Bool
  has_reply_to : Bool
  has_connector_receipt : Bool
  has_receipt_fixes : Bool
  pr_fact_event : String
  has_workflow_run_fact : Bool
  has_attachments : Bool
  has_thread_replies : Bool
  has_owned_connector_fixes : Bool
  has_provenance : Bool
  has_link_origin : Bool
  has_connector_invocation : Bool
  invocation_tail_blank : Bool
  has_connector_result_visibility : Bool
}

///|
pub(all) struct RawExplicitSubject {
  id : String?
  hard : Bool
}

///|
pub(all) struct RawFoldClassifiedEntry {
  kind : String
  actor : String?
  message_id : String?
  subject_id : String?
  subject_hard : Bool
}

///|
pub(all) struct RawPendingFoldTrace {
  trace_kind : String
  host_index : Int
  actor : String?
  has_explicit_subject : Bool
  has_next_same_actor : Bool
  has_next_fact : Bool
  has_prev_same_actor : Bool
  has_prev_fact : Bool
}

///|
pub(all) struct RawFoldSliceProjection {
  base_row_count : Int
  pending_traces : FixedArray[RawPendingFoldTrace]
}

///|
pub(all) struct RawFoldWindowBounds {
  target_visible_blocks : Int
  min_raw_rows : Int
  max_raw_rows : Int
  floor_index : Int
  initial_start : Int
}

///|
fn is_foldable_pr_event(ev : String) -> Bool {
  ev == "status" ||
  ev == "subscribed" ||
  ev == "ci_passed" ||
  ev == "ci_failed" ||
  ev == "merged" ||
  ev == "closed"
}

///|
#export_name("visibleOwnedPrivateConnectorResultIdsMbt")
pub fn visible_owned_private_connector_result_ids_mbt(
  messages : FixedArray[RawOwnedPrivateConnectorMsg],
  owner_user_id : String,
  has_max_ids : Bool,
  max_ids : Int,
) -> FixedArray[String] {
  if owner_user_id.length() == 0 ||
    messages.length() == 0 ||
    (has_max_ids && max_ids <= 0) {
    return FixedArray::from_array([])
  }
  let active_command_ids : Map[String, Bool] = Map([])
  let visible_ids : Array[String] = []
  let seen_visible : Map[String, Bool] = Map([])

  for i = 0; i < messages.length(); i = i + 1 {
    let msg = messages[i]
    let id = trim_js_ws(msg.message_id)
    if id.length() > 0 &&
      msg.sender_kind != "app" &&
      !msg.recalled &&
      !msg.edited &&
      msg.has_connector_invocation {
      active_command_ids.set(id, true)
    }

    if id.length() == 0 ||
      msg.sender_kind != "app" ||
      msg.recalled ||
      msg.private_result_owner != owner_user_id ||
      seen_visible.contains(id) {
      continue
    }

    let reply_to = trim_js_ws(msg.reply_to_id)
    let absorbed = reply_to.length() > 0 &&
      active_command_ids.contains(reply_to) &&
      msg.is_system_fact &&
      msg.has_connector_receipt &&
      !msg.has_receipt_fixes
    if absorbed {
      continue
    }

    seen_visible.set(id, true)
    visible_ids.push(id)
  }

  if has_max_ids && visible_ids.length() > max_ids {
    let start = visible_ids.length() - max_ids
    let out : Array[String] = []
    for i = start; i < visible_ids.length(); i = i + 1 {
      out.push(visible_ids[i])
    }
    return FixedArray::from_array(out)
  }
  FixedArray::from_array(visible_ids)
}

///|
#export_name("actorKeyMbt")
pub fn actor_key_mbt(
  sender_kind : String,
  identity_id : String,
  instance_id : String,
) -> String? {
  if identity_id.length() == 0 {
    return None
  }
  if sender_kind == "agent" {
    Some(identity_id + "#" + instance_id)
  } else {
    let kind_label = if sender_kind.length() > 0 { sender_kind } else { "user" }
    Some(kind_label + ":" + identity_id)
  }
}

///|
#export_name("explicitSubjectMbt")
pub fn explicit_subject_mbt(
  activity_subject : String,
  meta_subject : String,
  after_id : String,
  parent_id : String,
) -> RawExplicitSubject {
  let act_s = trim_js_ws(activity_subject)
  if act_s.length() > 0 {
    return { id: Some(act_s), hard: true }
  }
  let meta_s = trim_js_ws(meta_subject)
  if meta_s.length() > 0 {
    return { id: Some(meta_s), hard: true }
  }
  let after_s = trim_js_ws(after_id)
  if after_s.length() > 0 {
    return { id: Some(after_s), hard: false }
  }
  let parent_s = trim_js_ws(parent_id)
  if parent_s.length() > 0 {
    return { id: Some(parent_s), hard: false }
  }
  { id: None, hard: false }
}

///|
#export_name("classifyFoldableHistoryRowMbt")
pub fn classify_foldable_history_row_mbt(input : RawFoldRowInput) -> String {
  if !input.is_document_block {
    return "zero"
  }
  if !input.recalled && input.activity_kind == "work" {
    return "work_trace"
  }
  if !input.recalled &&
    input.sender_kind == "app" &&
    input.is_system_fact &&
    input.has_reply_to &&
    input.has_connector_receipt &&
    !input.has_receipt_fixes {
    return "zero"
  }
  if !input.recalled {
    if input.activity_kind == "pull_request" {
      return "pr_activity"
    }
    if input.sender_kind == "app" {
      if is_foldable_pr_event(input.pr_fact_event) {
        return "pr_activity"
      }
      if input.has_workflow_run_fact {
        return "pr_activity"
      }
    }
  }
  if !input.recalled &&
    !input.edited &&
    input.sender_kind != "app" &&
    !input.has_attachments &&
    !input.has_thread_replies &&
    !input.has_owned_connector_fixes &&
    !input.has_provenance &&
    !input.has_link_origin &&
    input.has_connector_invocation &&
    (input.invocation_tail_blank || input.has_connector_result_visibility) {
    return if input.has_connector_result_visibility {
      "readonly_connector_trace"
    } else {
      "connector_call"
    }
  }
  "block"
}

///|
priv struct FoldProjectedRow {
  is_github_slip : Bool
  actor : String?
  member_ids : Array[String]
}

///|
priv struct FoldBufferedTrace {
  kind : String
  host_index : Int
  entry : RawFoldClassifiedEntry
}

///|
fn option_str_eq_nonempty(a : String?, b : String?) -> Bool {
  match (a, b) {
    (Some(x), Some(y)) => x.length() > 0 && x == y
    _ => false
  }
}

///|
#export_name("projectFoldSliceMbt")
pub fn project_fold_slice_mbt(
  entries : FixedArray[RawFoldClassifiedEntry],
  start_index : Int,
) -> RawFoldSliceProjection {
  let rows : Array[FoldProjectedRow] = []
  let pending : Array[FoldBufferedTrace] = []
  let mut in_slip = false
  let mut slip_members : Array[String] = []
  let mut in_conn = false
  let mut conn_actor : String? = None
  let mut conn_members : Array[String] = []

  let flush_slip = fn() {
    if !in_slip {
      return
    }
    rows.push({ is_github_slip: true, actor: None, member_ids: slip_members })
    in_slip = false
    slip_members = []
  }

  let flush_connectors = fn() {
    if !in_conn {
      return
    }
    rows.push({
      is_github_slip: false,
      actor: conn_actor,
      member_ids: conn_members,
    })
    in_conn = false
    conn_actor = None
    conn_members = []
  }

  let start = if start_index < 0 { 0 } else { start_index }
  for i = start; i < entries.length(); i = i + 1 {
    let entry = entries[i]
    if entry.kind == "zero" {
      continue
    }
    if entry.kind == "work_trace" {
      pending.push({ kind: "work", host_index: rows.length(), entry })
      continue
    }
    if entry.kind == "readonly_connector_trace" {
      pending.push({ kind: "connector", host_index: rows.length(), entry })
      continue
    }
    if entry.kind == "connector_call" {
      flush_slip()
      if in_conn && !option_str_eq_nonempty(entry.actor, conn_actor) {
        flush_connectors()
      }
      in_conn = true
      conn_actor = entry.actor
      match entry.message_id {
        Some(mid) => if mid.length() > 0 { conn_members.push(mid) }
        None => ()
      }
      continue
    }
    flush_connectors()
    if entry.kind == "pr_activity" {
      in_slip = true
      match entry.message_id {
        Some(mid) => if mid.length() > 0 { slip_members.push(mid) }
        None => ()
      }
      continue
    }
    flush_slip()
    let mids : Array[String] = []
    match entry.message_id {
      Some(mid) => if mid.length() > 0 { mids.push(mid) }
      None => ()
    }
    rows.push({ is_github_slip: false, actor: entry.actor, member_ids: mids })
  }
  flush_slip()
  flush_connectors()

  if pending.length() == 0 {
    return {
      base_row_count: rows.length(),
      pending_traces: FixedArray::from_array([]),
    }
  }

  let host_by_msg : Map[String, Int] = Map([])
  for i = 0; i < rows.length(); i = i + 1 {
    for mid in rows[i].member_ids {
      host_by_msg.set(mid, i)
    }
  }

  let out_traces : Array[RawPendingFoldTrace] = []
  for trace in pending {
    let has_next = trace.host_index < rows.length()
    let has_prev = trace.host_index > 0
    let trace_actor = trace.entry.actor
    let mut has_explicit_subject = false
    match trace.entry.subject_id {
      Some(sid) =>
        match host_by_msg.get(sid) {
          Some(idx) => {
            let candidate = rows[idx]
            has_explicit_subject = trace.entry.subject_hard ||
              candidate.is_github_slip ||
              option_str_eq_nonempty(trace_actor, candidate.actor)
          }
          None => ()
        }
      None => ()
    }
    let has_next_same_actor = has_next &&
      !rows[trace.host_index].is_github_slip &&
      option_str_eq_nonempty(trace_actor, rows[trace.host_index].actor)
    let has_next_fact = has_next && rows[trace.host_index].is_github_slip
    let has_prev_same_actor = has_prev &&
      !rows[trace.host_index - 1].is_github_slip &&
      option_str_eq_nonempty(trace_actor, rows[trace.host_index - 1].actor)
    let has_prev_fact = has_prev && rows[trace.host_index - 1].is_github_slip
    out_traces.push({
      trace_kind: trace.kind,
      host_index: trace.host_index,
      actor: trace_actor,
      has_explicit_subject,
      has_next_same_actor,
      has_next_fact,
      has_prev_same_actor,
      has_prev_fact,
    })
  }

  {
    base_row_count: rows.length(),
    pending_traces: FixedArray::from_array(out_traces),
  }
}

///|
#export_name("countFoldVisibleRowsMbt")
pub fn count_fold_visible_rows_mbt(
  base_row_count : Int,
  pending_traces : FixedArray[RawPendingFoldTrace],
  is_unanchored : FixedArray[Bool],
) -> Int {
  let slot_order : Array[Int] = []
  let buckets : Map[Int, Array[RawPendingFoldTrace]] = Map([])
  let n = min_int(pending_traces.length(), is_unanchored.length())
  for i = 0; i < n; i = i + 1 {
    if !is_unanchored[i] {
      continue
    }
    let tr = pending_traces[i]
    match buckets.get(tr.host_index) {
      Some(arr) => arr.push(tr)
      None => {
        slot_order.push(tr.host_index)
        buckets.set(tr.host_index, [tr])
      }
    }
  }
  let mut extra = 0
  for slot in slot_order {
    match buckets.get(slot) {
      None => ()
      Some(traces) => {
        let mut active_kind = ""
        let mut active_actor : String? = None
        for tr in traces {
          if active_kind != tr.trace_kind ||
            !option_str_eq_nonempty(tr.actor, active_actor) {
            extra = extra + 1
          }
          active_kind = tr.trace_kind
          active_actor = tr.actor
        }
      }
    }
  }
  base_row_count + extra
}

///|
#export_name("foldWindowBoundsMbt")
pub fn fold_window_bounds_mbt(
  total_len : Int,
  target_visible : Int,
  has_min_raw : Bool,
  min_raw : Int,
  has_max_raw : Bool,
  max_raw : Int,
) -> RawFoldWindowBounds {
  let tv = max_int(1, target_visible)
  let mr = max_int(1, if has_min_raw { min_raw } else { tv })
  let xr = max_int(
    mr,
    if has_max_raw { max_raw } else { MAX_FOLD_EXPANDED_HISTORY_LIMIT_MBT },
  )
  let floor_index = max_int(0, total_len - xr)
  let initial_start = max_int(floor_index, total_len - mr)
  {
    target_visible_blocks: tv,
    min_raw_rows: mr,
    max_raw_rows: xr,
    floor_index,
    initial_start,
  }
}

///|
fn is_connector_like_kind(kind : String) -> Bool {
  kind == "connector_call" || kind == "readonly_connector_trace"
}

///|
#export_name("absorbConnectorStretchStartMbt")
pub fn absorb_connector_stretch_start_mbt(
  entries : FixedArray[RawFoldClassifiedEntry],
  start_index : Int,
  floor_index : Int,
) -> Int {
  let mut idx = start_index
  while idx > floor_index {
    let boundary = entries[idx]
    if !is_connector_like_kind(boundary.kind) {
      break
    }
    let next_older = entries[idx - 1]
    if next_older.kind == "zero" ||
      (
        is_connector_like_kind(next_older.kind) &&
        option_str_eq_nonempty(boundary.actor, next_older.actor)
      ) {
      idx = idx - 1
      continue
    }
    break
  }
  idx
}

///|
#export_name("shouldAbsorbSmallHeadMbt")
pub fn should_absorb_small_head_mbt(
  absorb_flag : Bool,
  start_index : Int,
  floor_index : Int,
  initial_start : Int,
  target_visible : Int,
  full_visible : Int,
) -> Bool {
  absorb_flag &&
  start_index > floor_index &&
  floor_index == 0 &&
  start_index < initial_start &&
  start_index <= target_visible &&
  full_visible <= target_visible * 2
}
