///|
pub(all) struct WholeDocDiffBounds {
  lcp : Int
  lcs : Int
  prev_change_end : Int
  delta : Int
}

///|
#export_name("computeWholeDocDiffBounds")
pub fn compute_whole_doc_diff_bounds(
  prev_text : String,
  next_text : String,
) -> WholeDocDiffBounds {
  let prev_len = prev_text.length()
  let next_len = next_text.length()
  let min_len = min_int(prev_len, next_len)
  let mut lcp = 0
  while lcp < min_len && prev_text.code_unit_at(lcp) == next_text.code_unit_at(lcp) {
    lcp = lcp + 1
  }
  let mut lcs = 0
  let max_lcs = min_len - lcp
  while lcs < max_lcs &&
        prev_text.code_unit_at(prev_len - 1 - lcs) ==
        next_text.code_unit_at(next_len - 1 - lcs) {
    lcs = lcs + 1
  }
  { lcp, lcs, prev_change_end: prev_len - lcs, delta: next_len - prev_len }
}

///|
pub(all) struct MappedSpanResult {
  valid : Bool
  start : Int
  end : Int
}

///|
#export_name("mapSpanAcrossWholeDocDiff")
pub fn map_span_across_whole_doc_diff(
  prev_text : String,
  next_text : String,
  span_start : Int,
  span_end : Int,
  span_text : String,
) -> MappedSpanResult {
  let bounds = compute_whole_doc_diff_bounds(prev_text, next_text)
  if span_end <= bounds.lcp {
    if slice_str(next_text, span_start, span_end) == span_text {
      return { valid: true, start: span_start, end: span_end }
    }
    return { valid: false, start: 0, end: 0 }
  }
  if span_start >= bounds.prev_change_end {
    let next_start = span_start + bounds.delta
    let next_end = span_end + bounds.delta
    if next_start >= 0 && slice_str(next_text, next_start, next_end) == span_text {
      return { valid: true, start: next_start, end: next_end }
    }
    return { valid: false, start: 0, end: 0 }
  }
  { valid: false, start: 0, end: 0 }
}

///|
#export_name("mapCaretAcrossWholeDocDiff")
pub fn map_caret_across_whole_doc_diff(
  prev_text : String,
  next_text : String,
  pos : Int,
) -> Int {
  let clamped = clamp_int(pos, 0, prev_text.length())
  let bounds = compute_whole_doc_diff_bounds(prev_text, next_text)
  if clamped <= bounds.lcp {
    return clamped
  }
  if clamped >= bounds.prev_change_end {
    return clamp_int(clamped + bounds.delta, 0, next_text.length())
  }
  clamp_int(next_text.length() - bounds.lcs, 0, next_text.length())
}

///|
pub(all) struct BoundedDictationMatch {
  matched : Bool
  replace_start : Int
}

///|
#export_name("matchBoundedDictationReplacementStart")
pub fn match_bounded_dictation_replacement_start(
  pre_edit_text : String,
  flat_from : Int,
  flat_to : Int,
  min_replace_start : Int,
  data : String,
  observed : String,
) -> BoundedDictationMatch {
  if data.length() == 0 || flat_from != flat_to {
    return { matched: false, replace_start: 0 }
  }
  if min_replace_start < 0 || min_replace_start >= flat_from {
    return { matched: false, replace_start: 0 }
  }
  let tail = slice_str(pre_edit_text, flat_to, pre_edit_text.length())
  if !str_ends_with(observed, tail) {
    return { matched: false, replace_start: 0 }
  }
  let head_observed = slice_str(observed, 0, observed.length() - tail.length())
  if !str_ends_with(head_observed, data) {
    return { matched: false, replace_start: 0 }
  }
  let replace_start = head_observed.length() - data.length()
  if replace_start < min_replace_start || replace_start >= flat_from {
    return { matched: false, replace_start: 0 }
  }
  if slice_str(head_observed, 0, replace_start) !=
    slice_str(pre_edit_text, 0, replace_start) {
    return { matched: false, replace_start: 0 }
  }
  { matched: true, replace_start }
}

///|
#export_name("tcbMatchesNativeDeletionText")
pub fn tcb_matches_native_deletion_text(
  pre_edit_text : String,
  after_doc_text : String,
  delete_start : Int,
) -> Bool {
  if delete_start < 0 {
    return false
  }
  let before = normalize_dom_spaces(pre_edit_text)
  let after = normalize_dom_spaces(after_doc_text)
  let removed = before.length() - after.length()
  if removed < 0 {
    return false
  }
  let reconstructed = slice_str(before, 0, delete_start) +
    slice_str(before, delete_start + removed, before.length())
  reconstructed == after
}

///|
pub(all) struct TokenPinApplyResult {
  active : Bool
  id : Int
  from : Int
  to : Int
  expected_trigger_text : String
  item_deleted : Bool
  first_item_matches : Bool
  next_seq : Int
}

///|
#export_name("tcbPlanTokenPinApply")
pub fn tcb_plan_token_pin_apply(
  has_prev : Bool,
  prev_id : Int,
  prev_from : Int,
  prev_to : Int,
  prev_expected : String,
  prev_deleted : Bool,
  prev_first_matches : Bool,
  meta_kind : String,
  meta_from : Int,
  meta_to : Int,
  meta_expected : String,
  next_seq : Int,
  doc_changed : Bool,
  start_deleted : Bool,
  start_pos : Int,
  end_deleted : Bool,
  end_pos : Int,
  first_char_end_deleted : Bool,
  first_char_end_pos : Int,
  first_char_now : String,
) -> TokenPinApplyResult {
  if meta_kind == "clear" {
    return {
      active: false,
      id: 0,
      from: 0,
      to: 0,
      expected_trigger_text: "",
      item_deleted: false,
      first_item_matches: false,
      next_seq,
    }
  }
  if meta_kind == "pin" {
    return {
      active: true,
      id: next_seq,
      from: meta_from,
      to: meta_to,
      expected_trigger_text: meta_expected,
      item_deleted: false,
      first_item_matches: true,
      next_seq: next_seq + 1,
    }
  }
  if !has_prev {
    return {
      active: false,
      id: 0,
      from: 0,
      to: 0,
      expected_trigger_text: "",
      item_deleted: false,
      first_item_matches: false,
      next_seq,
    }
  }
  if !doc_changed || prev_deleted {
    return {
      active: true,
      id: prev_id,
      from: prev_from,
      to: prev_to,
      expected_trigger_text: prev_expected,
      item_deleted: prev_deleted,
      first_item_matches: prev_first_matches,
      next_seq,
    }
  }
  let collapsed_or_deleted = start_deleted ||
    end_deleted ||
    first_char_end_deleted ||
    start_pos >= end_pos ||
    start_pos >= first_char_end_pos
  if collapsed_or_deleted {
    return {
      active: true,
      id: prev_id,
      from: max_int(0, start_pos),
      to: max_int(0, end_pos),
      expected_trigger_text: prev_expected,
      item_deleted: true,
      first_item_matches: false,
      next_seq,
    }
  }
  let first_char_matches = first_char_now == slice_str(prev_expected, 0, 1)
  {
    active: true,
    id: prev_id,
    from: start_pos,
    to: end_pos,
    expected_trigger_text: prev_expected,
    item_deleted: false,
    first_item_matches: prev_first_matches && first_char_matches,
    next_seq,
  }
}

///|
pub(all) struct BeforeInputGuardPlan {
  keep_dictation_span : Bool
  from_keydown : Bool
}

///|
#export_name("tcbPlanBeforeInputGuard")
pub fn tcb_plan_before_input_guard(
  input_type : String,
  prev_event_type : String,
  has_dictation_span : Bool,
) -> BeforeInputGuardPlan {
  let from_keydown = prev_event_type == "keydown"
  let is_dictation_rewrite = input_type == "insertText" ||
    input_type == "insertReplacementText" ||
    input_type == "insertCompositionText" ||
    (input_type == "deleteContentBackward" && has_dictation_span)
  { keep_dictation_span: !from_keydown && is_dictation_rewrite, from_keydown }
}

///|
pub(all) struct TrustedEventGuardPlan {
  action : String
  clear_dictation : Bool
  should_open_pending : Bool
  from_keydown : Bool
  is_composing : Bool
}

///|
#export_name("tcbPlanTrustedEventGuard")
pub fn tcb_plan_trusted_event_guard(
  event_type : String,
  has_pending : Bool,
  pending_event_type : String,
  before_input_consumed : Bool,
  event_is_composing : Bool,
) -> TrustedEventGuardPlan {
  if event_type == "keyup" || event_type == "pointerdown" {
    return {
      action: "close_only",
      clear_dictation: false,
      should_open_pending: false,
      from_keydown: false,
      is_composing: false,
    }
  }
  let terminal = event_type == "input" || event_type == "compositionend"
  let clear_dictation = event_type == "compositionend"
  if terminal && before_input_consumed {
    return {
      action: "close_only",
      clear_dictation,
      should_open_pending: false,
      from_keydown: false,
      is_composing: false,
    }
  }
  let should_open_pending = if event_type == "keydown" {
    true
  } else {
    !has_pending || pending_event_type != "beforeinput"
  }
  let from_keydown = event_type == "keydown" || pending_event_type == "keydown"
  let is_composing = event_is_composing || event_type == "compositionupdate"
  {
    action: if terminal { "flush_and_close" } else { "continue" },
    clear_dictation,
    should_open_pending,
    from_keydown,
    is_composing,
  }
}

///|
pub(all) struct InsertTextTamperPlan {
  tampered : Bool
  expected : String
  safe_from : Int
  safe_to : Int
  has_dictation_update : Bool
  dictation_start : Int
  dictation_end : Int
  dictation_text : String
}

///|
#export_name("tcbVerifyInsertTextGuard")
pub fn tcb_verify_insert_text_guard(
  pre_edit_text : String,
  observed_doc_text : String,
  data : String,
  flat_from : Int,
  flat_to : Int,
  sel_from : Int,
  sel_to : Int,
  doc_content_size : Int,
  has_explicit_range : Bool,
  is_composing : Bool,
  from_keydown : Bool,
  has_dictation_span : Bool,
  dictation_span_start : Int,
  dictation_span_end : Int,
) -> InsertTextTamperPlan {
  let expected = slice_str(pre_edit_text, 0, flat_from) +
    data +
    slice_str(pre_edit_text, flat_to, pre_edit_text.length())
  let can_use_session_fallback = !(has_explicit_range && flat_from < flat_to) &&
    flat_from == flat_to &&
    has_dictation_span &&
    dictation_span_end == flat_to
  let norm_observed = normalize_dom_spaces(observed_doc_text)
  let norm_expected = normalize_dom_spaces(expected)
  let mut matched = false
  let mut replace_start = 0
  if norm_observed == norm_expected {
    matched = true
    replace_start = flat_from
  } else if can_use_session_fallback {
    let session_expected = slice_str(pre_edit_text, 0, dictation_span_start) +
      data +
      slice_str(pre_edit_text, flat_to, pre_edit_text.length())
    if is_composing && norm_observed == normalize_dom_spaces(session_expected) {
      matched = true
      replace_start = dictation_span_start
    } else {
      let m = match_bounded_dictation_replacement_start(
        normalize_dom_spaces(pre_edit_text),
        flat_from,
        flat_to,
        dictation_span_start,
        normalize_dom_spaces(data),
        norm_observed,
      )
      if m.matched {
        matched = true
        replace_start = m.replace_start
      }
    }
  }
  if !matched {
    let safe_from = clamp_int(sel_from, 0, doc_content_size)
    let safe_to = clamp_int(sel_to, safe_from, doc_content_size)
    return {
      tampered: true,
      expected,
      safe_from,
      safe_to,
      has_dictation_update: false,
      dictation_start: 0,
      dictation_end: 0,
      dictation_text: "",
    }
  }
  if from_keydown {
    return {
      tampered: false,
      expected,
      safe_from: 0,
      safe_to: 0,
      has_dictation_update: false,
      dictation_start: 0,
      dictation_end: 0,
      dictation_text: "",
    }
  }
  let end = replace_start + data.length()
  let start = if has_dictation_span &&
    flat_from >= dictation_span_start &&
    flat_to <= dictation_span_end &&
    replace_start >= dictation_span_start {
    dictation_span_start
  } else {
    replace_start
  }
  {
    tampered: false,
    expected,
    safe_from: 0,
    safe_to: 0,
    has_dictation_update: true,
    dictation_start: start,
    dictation_end: end,
    dictation_text: slice_str(observed_doc_text, start, end),
  }
}

///|
pub(all) struct DictationUpdatePlan {
  has_span : Bool
  start : Int
  end : Int
  text : String
}

///|
#export_name("tcbPlanNonInsertDictationSpan")
pub fn tcb_plan_non_insert_dictation_span(
  input_type : String,
  has_data : Bool,
  data : String,
  pre_edit_text : String,
  next_text : String,
  flat_from : Int,
  flat_to : Int,
  has_dictation_span : Bool,
  span_start : Int,
  span_end : Int,
) -> DictationUpdatePlan {
  if input_type == "insertCompositionText" && has_data {
    let start = if has_dictation_span &&
      flat_from >= span_start &&
      flat_to <= span_end {
      span_start
    } else {
      flat_from
    }
    let end = min_int(next_text.length(), flat_from + data.length())
    if end >= start {
      return {
        has_span: true,
        start,
        end,
        text: slice_str(next_text, start, end),
      }
    }
    return { has_span: false, start: 0, end: 0, text: "" }
  }
  if input_type == "deleteContentBackward" && has_dictation_span {
    let deleted = pre_edit_text.length() - next_text.length()
    let next_end = span_end - deleted
    let in_span = deleted > 0 &&
      flat_to <= span_end &&
      flat_to - deleted >= span_start
    if in_span {
      return {
        has_span: true,
        start: span_start,
        end: next_end,
        text: slice_str(next_text, span_start, next_end),
      }
    }
  }
  { has_span: false, start: 0, end: 0, text: "" }
}

///|
#export_name("tcbShouldTagCompositionIdentity")
pub fn tcb_should_tag_composition_identity(
  has_composition_meta : Bool,
  input_type : String,
  has_active_ime : Bool,
  is_composing : Bool,
) -> Bool {
  has_composition_meta ||
  input_type == "insertCompositionText" ||
  (
    has_active_ime &&
    (
      is_composing ||
      input_type == "compositionupdate" ||
      input_type == "compositionend" ||
      input_type == "input"
    )
  )
}

///|
#export_name("tcbHasLineBreak")
pub fn tcb_has_line_break(text : String) -> Bool {
  str_contains_char(text, 0x0A) || str_contains_char(text, 0x0D)
}

///|
pub(all) struct LiveAnchorRebasePrecheck {
  anchor_intact : Bool
  text_unchanged : Bool
  mapped_from : Int
  mapped_to : Int
}

///|
#export_name("tcbPlanLiveAnchorRebasePrecheck")
pub fn tcb_plan_live_anchor_rebase_precheck(
  start_deleted : Bool,
  end_deleted : Bool,
  start_pos : Int,
  end_pos : Int,
  flat_mapped_from : Int,
  flat_mapped_to : Int,
  prev_slice : String,
  next_slice : String,
  prev_text : String,
  next_text : String,
  prev_from : Int,
  prev_to : Int,
) -> LiveAnchorRebasePrecheck {
  let raw_intact = !start_deleted && !end_deleted && start_pos < end_pos
  if raw_intact {
    return {
      anchor_intact: true,
      text_unchanged: next_slice == prev_slice,
      mapped_from: flat_mapped_from,
      mapped_to: max_int(flat_mapped_from, flat_mapped_to),
    }
  }
  let prev_slice_text = slice_str(prev_text, prev_from, prev_to)
  let diff_span = map_span_across_whole_doc_diff(
    prev_text,
    next_text,
    prev_from,
    prev_to,
    prev_slice_text,
  )
  if diff_span.valid {
    return {
      anchor_intact: true,
      text_unchanged: true,
      mapped_from: diff_span.start,
      mapped_to: diff_span.end,
    }
  }
  let caret = map_caret_across_whole_doc_diff(prev_text, next_text, prev_from)
  {
    anchor_intact: false,
    text_unchanged: false,
    mapped_from: caret,
    mapped_to: caret,
  }
}

///|
pub(all) struct LiveAnchorRebaseResult {
  from : Int
  to : Int
  collapsed : Bool
}

///|
#export_name("tcbResolveLiveAnchorRebase")
pub fn tcb_resolve_live_anchor_rebase(
  mode : String,
  anchor_intact : Bool,
  mapped_from : Int,
  mapped_to : Int,
  prev_text : String,
  next_text : String,
  prev_from : Int,
) -> LiveAnchorRebaseResult {
  if mode == "replace_intact_selection" {
    return { from: mapped_from, to: mapped_to, collapsed: false }
  }
  let caret = if anchor_intact {
    mapped_from
  } else {
    map_caret_across_whole_doc_diff(prev_text, next_text, prev_from)
  }
  { from: caret, to: caret, collapsed: true }
}

///|
pub(all) struct ImeTransitionPlan {
  next_update_seq : Int
  has_session_tx_token : Bool
  session_tx_token : Int
  next_dom_tx_token : Int
}

///|
#export_name("tcbPlanImeStateTransition")
pub fn tcb_plan_ime_state_transition(
  prev_session_id : Int,
  prev_candidate : String,
  next_phase : String,
  next_session_id : Int,
  next_candidate : String,
  prev_update_seq : Int,
  has_prev_tx_token : Bool,
  prev_tx_token : Int,
  next_dom_tx_token : Int,
) -> ImeTransitionPlan {
  if next_phase == "idle" {
    return {
      next_update_seq: 0,
      has_session_tx_token: false,
      session_tx_token: 0,
      next_dom_tx_token,
    }
  }
  if next_session_id != prev_session_id {
    return {
      next_update_seq: if next_candidate.length() > 0 { 1 } else { 0 },
      has_session_tx_token: true,
      session_tx_token: next_dom_tx_token,
      next_dom_tx_token: next_dom_tx_token + 1,
    }
  }
  if next_candidate.length() > 0 && next_candidate != prev_candidate {
    return {
      next_update_seq: prev_update_seq + 1,
      has_session_tx_token: true,
      session_tx_token: next_dom_tx_token,
      next_dom_tx_token: next_dom_tx_token + 1,
    }
  }
  {
    next_update_seq: prev_update_seq,
    has_session_tx_token: has_prev_tx_token,
    session_tx_token: prev_tx_token,
    next_dom_tx_token,
  }
}

///|
pub(all) struct ImeInsertEffectPlan {
  skip_duplicate : Bool
  tx_token : Int
  next_dom_tx_token : Int
  replace_from : Int
  replace_to : Int
}

///|
#export_name("tcbPlanImeInsertEffect")
pub fn tcb_plan_ime_insert_effect(
  has_session_tx_token : Bool,
  session_tx_token : Int,
  next_dom_tx_token : Int,
  has_applied : Bool,
  applied_update_seq : Int,
  applied_from : Int,
  applied_to : Int,
  ime_update_seq : Int,
  effect_from : Int,
  effect_to : Int,
) -> ImeInsertEffectPlan {
  let tx_token = if has_session_tx_token {
    session_tx_token
  } else {
    next_dom_tx_token
  }
  let updated_next = if has_session_tx_token {
    next_dom_tx_token
  } else {
    next_dom_tx_token + 1
  }
  let skip_duplicate = has_applied &&
    applied_update_seq > 0 &&
    applied_update_seq == ime_update_seq
  {
    skip_duplicate,
    tx_token,
    next_dom_tx_token: updated_next,
    replace_from: if has_applied { applied_from } else { effect_from },
    replace_to: if has_applied { applied_to } else { effect_to },
  }
}

///|
pub(all) struct BeforeInputEnvelopePlan {
  tamper_detected : Bool
  action : String
  ime_kind : String
  history_direction : String
  confirm_uncertain_first : Bool
  capture_insert : Bool
}

///|
#export_name("tcbPlanBeforeInputEnvelope")
pub fn tcb_plan_before_input_envelope(
  phase : String,
  is_composing : Bool,
  is_trusted : Bool,
  input_type : String,
  data : String,
  dom_text : String,
  auth_text : String,
) -> BeforeInputEnvelopePlan {
  let tamper_detected = phase == "idle" &&
    !is_composing &&
    normalize_dom_spaces(dom_text) != normalize_dom_spaces(auth_text)
  if !is_trusted {
    return {
      tamper_detected,
      action: "ignore",
      ime_kind: "",
      history_direction: "",
      confirm_uncertain_first: false,
      capture_insert: false,
    }
  }
  if input_type == "historyUndo" || input_type == "historyRedo" {
    return {
      tamper_detected,
      action: "history",
      ime_kind: "history_intent",
      history_direction: if input_type == "historyUndo" { "undo" } else { "redo" },
      confirm_uncertain_first: false,
      capture_insert: false,
    }
  }
  if input_type == "insertCompositionText" || input_type == "deleteCompositionText" {
    let ime_kind = if input_type == "deleteCompositionText" || data.length() == 0 {
      "composition_cancel"
    } else {
      "composition_update"
    }
    return {
      tamper_detected,
      action: "composition",
      ime_kind,
      history_direction: "",
      confirm_uncertain_first: false,
      capture_insert: false,
    }
  }
  let confirm_uncertain_first = !is_composing && phase == "uncertain_candidate"
  let capture_insert = !is_composing &&
    (
      input_type == "insertText" ||
      input_type == "insertReplacementText" ||
      input_type == "insertFromPaste"
    )
  {
    tamper_detected,
    action: if capture_insert { "capture_insert" } else { "clear_envelope" },
    ime_kind: "",
    history_direction: "",
    confirm_uncertain_first,
    capture_insert,
  }
}

///|
pub(all) struct KeyDownEnvelopePlan {
  clear_envelope : Bool
  emit_focus_leave : Bool
  confirm_uncertain : Bool
}

///|
#export_name("tcbPlanKeyDownEnvelope")
pub fn tcb_plan_keydown_envelope(
  meta_key : Bool,
  ctrl_key : Bool,
  key : String,
  is_composing : Bool,
  phase : String,
) -> KeyDownEnvelopePlan {
  let clear_envelope = meta_key ||
    ctrl_key ||
    key == "Backspace" ||
    key == "Delete" ||
    key == "Escape"
  let emit_focus_leave = key == "Tab"
  let confirm_uncertain = !is_composing && phase == "uncertain_candidate"
  { clear_envelope, emit_focus_leave, confirm_uncertain }
}

///|
pub(all) struct VerifyDomBatchPlan {
  outcome : String
  expected_text : String
}

///|
#export_name("tcbPlanVerifyDomBatch")
pub fn tcb_plan_verify_dom_batch(
  observed_dom_text : String,
  auth_text : String,
  has_env : Bool,
  default_prevented : Bool,
  already_applied : Bool,
  idempotent_skip : Bool,
  pre_edit_text : String,
  sel_start : Int,
  sel_end : Int,
  insert_str : String,
) -> VerifyDomBatchPlan {
  if normalize_dom_spaces(observed_dom_text) == normalize_dom_spaces(auth_text) {
    return { outcome: "clean", expected_text: auth_text }
  }
  if !has_env || default_prevented || already_applied {
    return { outcome: "tamper_reconcile", expected_text: auth_text }
  }
  if idempotent_skip {
    return { outcome: "idempotent_reconcile", expected_text: auth_text }
  }
  let expected_text = slice_str(pre_edit_text, 0, sel_start) +
    insert_str +
    slice_str(pre_edit_text, sel_end, pre_edit_text.length())
  if normalize_dom_spaces(observed_dom_text) == normalize_dom_spaces(expected_text) {
    return { outcome: "apply_expected", expected_text }
  }
  { outcome: "tamper_apply_and_reconcile", expected_text }
}

///|
pub(all) struct PendingInputIdentityPlan {
  kind : String
  session_id : Int
  update_seq : Int
  has_tx_token : Bool
  tx_token : Int
}

///|
#export_name("tcbPlanPendingInputIdentity")
pub fn tcb_plan_pending_input_identity(
  phase : String,
  session_id : Int,
  update_seq : Int,
  has_session_tx : Bool,
  session_tx : Int,
  has_env : Bool,
  env_default_prevented : Bool,
  env_tx_token : Int,
) -> PendingInputIdentityPlan {
  if phase == "composing" || phase == "uncertain_candidate" {
    return {
      kind: "ime",
      session_id,
      update_seq,
      has_tx_token: has_session_tx,
      tx_token: session_tx,
    }
  }
  if has_env && !env_default_prevented {
    return {
      kind: "tx",
      session_id: 0,
      update_seq: 0,
      has_tx_token: true,
      tx_token: env_tx_token,
    }
  }
  {
    kind: "none",
    session_id: 0,
    update_seq: 0,
    has_tx_token: false,
    tx_token: 0,
  }
}

///|
#export_name("tcbPlanTextInputAck")
pub fn tcb_plan_text_input_ack(
  is_trusted : Bool,
  is_same_dom : Bool,
  phase : String,
  data : String,
  candidate_text : String,
) -> Bool {
  is_trusted &&
  is_same_dom &&
  phase == "composing" &&
  data.length() > 0 &&
  data == candidate_text
}

///|
#export_name("tcbPlanInputSettledConfirm")
pub fn tcb_plan_input_settled_confirm(
  has_token : Bool,
  token_matches : Bool,
  is_trusted : Bool,
  is_same_dom : Bool,
  input_type : String,
  data : String,
  candidate_text : String,
) -> Bool {
  has_token &&
  token_matches &&
  is_trusted &&
  is_same_dom &&
  input_type == "insertCompositionText" &&
  data == candidate_text
}

///|
#export_name("tcbPlanNativeCommitTimer")
pub fn tcb_plan_native_commit_timer(
  phase : String,
  token_matches : Bool,
  has_applied : Bool,
  applied_seq : Int,
  candidate_seq : Int,
) -> Bool {
  phase == "uncertain_candidate" &&
  token_matches &&
  has_applied &&
  applied_seq == candidate_seq
}

///|
pub(all) struct PinnedCompletionClamp {
  safe_from : Int
  safe_to : Int
  has_slice : Bool
}

///|
#export_name("tcbClampPinnedCompletionRange")
pub fn tcb_clamp_pinned_completion_range(
  doc_size : Int,
  start_pos : Int,
  end_pos : Int,
) -> PinnedCompletionClamp {
  let safe_from = clamp_int(start_pos, 0, doc_size)
  let safe_to = clamp_int(end_pos, 0, doc_size)
  { safe_from, safe_to, has_slice: safe_from < safe_to }
}

