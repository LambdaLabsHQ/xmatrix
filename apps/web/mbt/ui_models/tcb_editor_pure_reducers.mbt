///|
pub(all) struct TcbImeEnvelopeDecision {
  next_candidate_text : String
  next_target_from : Int
  next_target_to : Int
  next_focus_gesture : Bool
  emit_insert : Bool
  insert_text : String
}

///|
#export_name("tcbReduceImeEnvelopePlan")
pub fn tcb_reduce_ime_envelope_plan(
  kind : String,
  is_trusted : Bool,
  has_data : Bool,
  data : String,
  prev_phase : String,
  next_phase : String,
  emit_write : Bool,
  prev_candidate : String,
  prev_from : Int,
  prev_to : Int,
  event_from : Int,
  event_to : Int,
  prev_focus_gesture : Bool,
) -> TcbImeEnvelopeDecision {
  let next_candidate_text = if kind == "composition_cancel" ||
    kind == "composition_start" {
    ""
  } else if kind == "composition_update" && is_trusted {
    data
  } else if next_phase == "idle" {
    ""
  } else {
    prev_candidate
  }
  let starts_new_session = (kind == "composition_start" || prev_phase == "idle") &&
    is_trusted
  let next_target_from = if starts_new_session { event_from } else { prev_from }
  let next_target_to = if starts_new_session { event_to } else { prev_to }
  let committed_text = if kind == "composition_end" && is_trusted && has_data {
    data
  } else {
    prev_candidate
  }
  let emit_insert = emit_write && committed_text.length() > 0
  let next_focus_gesture = if kind == "blur" {
    false
  } else {
    prev_focus_gesture
  }
  {
    next_candidate_text,
    next_target_from,
    next_target_to,
    next_focus_gesture,
    emit_insert,
    insert_text: if emit_insert { committed_text } else { "" },
  }
}

///|
pub(all) struct TcbStaleCompletionAnalysis {
  mode : String
  item_deleted : Bool
  start_pos : Int
  end_pos : Int
  first_item_matches : Bool
  trigger_token : String
  replacement : String
}

///|
fn common_prefix_len_iter(a : String, b : String) -> Int {
  let limit = if a.length() < b.length() { a.length() } else { b.length() }
  let mut i = 0
  while i < limit && a.code_unit_at(i) == b.code_unit_at(i) {
    i = i + 1
  }
  i
}

///|
fn common_suffix_len_iter(a : String, b : String, prefix_len : Int) -> Int {
  let alen = a.length()
  let blen = b.length()
  let max_a = alen - prefix_len
  let max_b = blen - prefix_len
  let max_suffix = if max_a < max_b { max_a } else { max_b }
  if max_suffix <= 0 {
    return 0
  }
  let mut s = 0
  while s < max_suffix &&
        a.code_unit_at(alen - 1 - s) == b.code_unit_at(blen - 1 - s) {
    s = s + 1
  }
  s
}

///|
fn token_start_backward_iter(text : String, idx : Int) -> Int {
  let mut pos = if idx > text.length() { text.length() } else { idx }
  while pos > 0 && !is_js_ws(text.code_unit_at(pos - 1).to_int()) {
    pos = pos - 1
  }
  pos
}

///|
fn token_end_forward_iter(text : String, idx : Int) -> Int {
  let len = text.length()
  let mut pos = if idx < 0 { 0 } else { idx }
  while pos < len && !is_js_ws(text.code_unit_at(pos).to_int()) {
    pos = pos + 1
  }
  pos
}

///|
#export_name("tcbAnalyzeStaleSafeCompletion")
pub fn tcb_analyze_stale_safe_completion(
  current_doc : String,
  base_draft : String,
  proposed_next : String,
) -> TcbStaleCompletionAnalysis {
  if current_doc == proposed_next {
    return {
      mode: "reject_noop",
      item_deleted: false,
      start_pos: 0,
      end_pos: 0,
      first_item_matches: false,
      trigger_token: "",
      replacement: "",
    }
  }
  let raw_prefix = common_prefix_len_iter(base_draft, proposed_next)
  let raw_suffix = common_suffix_len_iter(base_draft, proposed_next, raw_prefix)
  let raw_base_old_end = base_draft.length() - raw_suffix
  let token_start = token_start_backward_iter(base_draft, raw_prefix)
  let token_end = token_end_forward_iter(base_draft, raw_base_old_end)
  let next_token_end = proposed_next.length() - (base_draft.length() - token_end)
  let trigger_token = slice_str(base_draft, token_start, token_end)
  let rep_end = if next_token_end > token_start {
    next_token_end
  } else {
    token_start
  }
  let replacement = slice_str(proposed_next, token_start, rep_end)

  if current_doc == base_draft {
    if token_start == token_end {
      return {
        mode: "direct_insert",
        item_deleted: false,
        start_pos: raw_prefix,
        end_pos: raw_base_old_end,
        first_item_matches: true,
        trigger_token: "",
        replacement: slice_str(
          proposed_next,
          raw_prefix,
          proposed_next.length() - raw_suffix,
        ),
      }
    }
    return {
      mode: "pin_same",
      item_deleted: false,
      start_pos: token_start,
      end_pos: token_end,
      first_item_matches: true,
      trigger_token,
      replacement,
    }
  }

  if trigger_token.length() == 0 {
    return {
      mode: "reject_empty",
      item_deleted: false,
      start_pos: 0,
      end_pos: 0,
      first_item_matches: false,
      trigger_token: "",
      replacement: "",
    }
  }
  let first_idx = str_index_of(current_doc, trigger_token, 0)
  let uniquely_matched = first_idx >= 0 &&
    str_index_of(current_doc, trigger_token, first_idx + 1) < 0
  let start_pos = if uniquely_matched { first_idx } else { 0 }
  let end_pos = if uniquely_matched {
    first_idx + trigger_token.length()
  } else {
    0
  }
  {
    mode: "pin_diverged",
    item_deleted: first_idx < 0,
    start_pos,
    end_pos,
    first_item_matches: uniquely_matched,
    trigger_token,
    replacement,
  }
}

///|
pub(all) struct TcbLedgerPrep {
  existing_disp : String
  prev_disp : String
  predecessor_discarded : Bool
  higher_seq_settled : Bool
}

///|
#export_name("tcbPrepareSemanticLedger")
pub fn tcb_prepare_semantic_ledger(
  op_id : String,
  prev_op_id : String?,
  depends_on_op_id : String?,
  settled_ids : FixedArray[String],
  settled_disps : FixedArray[String],
) -> TcbLedgerPrep {
  let n = if settled_ids.length() < settled_disps.length() {
    settled_ids.length()
  } else {
    settled_disps.length()
  }
  let mut existing_disp = "unsettled"
  let mut prev_disp = "unsettled"
  let mut predecessor_discarded = false
  let mut higher_seq_settled = false
  for i = 0; i < n; i = i + 1 {
    let id = settled_ids[i]
    let disp = settled_disps[i]
    if disp == "applied" || disp == "rebased_and_applied" {
      higher_seq_settled = true
    }
    if id == op_id && existing_disp == "unsettled" {
      existing_disp = disp
    }
    match prev_op_id {
      Some(pid) => if id == pid && prev_disp == "unsettled" { prev_disp = disp }
      None => ()
    }
    match depends_on_op_id {
      Some(did) =>
        if id == did && disp == "discarded_by_user" {
          predecessor_discarded = true
        }
      None => ()
    }
  }
  { existing_disp, prev_disp, predecessor_discarded, higher_seq_settled }
}

///|
#export_name("tcbLedgerContextMatches")
pub fn tcb_ledger_context_matches(
  current_doc : String,
  transformed_pos : Int,
  left_ctx : String,
  right_ctx : String,
) -> Bool {
  if transformed_pos < 0 || transformed_pos > current_doc.length() {
    return false
  }
  let left_slice = if transformed_pos >= left_ctx.length() {
    slice_str(current_doc, transformed_pos - left_ctx.length(), transformed_pos)
  } else {
    ""
  }
  let right_slice = slice_str(
    current_doc,
    transformed_pos,
    transformed_pos + right_ctx.length(),
  )
  left_slice == left_ctx && right_slice == right_ctx
}
