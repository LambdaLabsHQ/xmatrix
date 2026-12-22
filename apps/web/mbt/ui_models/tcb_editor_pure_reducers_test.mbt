///|
test "tcb_reduce_ime_envelope_plan covers all composition phases and trusted/untrusted branches" {
  let start = @ui_models.tcb_reduce_ime_envelope_plan(
    "composition_start",
    true,
    false,
    "",
    "idle",
    "composing",
    false,
    "old",
    1,
    2,
    5,
    6,
    true,
  )
  assert_eq(start.next_candidate_text, "")
  assert_eq(start.next_target_from, 5)
  assert_eq(start.next_target_to, 6)
  assert_eq(start.next_focus_gesture, true)
  assert_eq(start.emit_insert, false)

  let upd = @ui_models.tcb_reduce_ime_envelope_plan(
    "composition_update",
    true,
    true,
    "nihao",
    "composing",
    "composing",
    false,
    "",
    5,
    6,
    9,
    10,
    false,
  )
  assert_eq(upd.next_candidate_text, "nihao")
  assert_eq(upd.next_target_from, 5)
  assert_eq(upd.next_target_to, 6)

  let untrusted_upd = @ui_models.tcb_reduce_ime_envelope_plan(
    "composition_update",
    false,
    true,
    "spoof",
    "composing",
    "composing",
    false,
    "nihao",
    5,
    6,
    9,
    10,
    false,
  )
  assert_eq(untrusted_upd.next_candidate_text, "nihao")

  let end_commit = @ui_models.tcb_reduce_ime_envelope_plan(
    "composition_end",
    true,
    true,
    "\u4F60\u597D",
    "composing",
    "idle",
    true,
    "nihao",
    5,
    6,
    5,
    6,
    false,
  )
  assert_eq(end_commit.next_candidate_text, "")
  assert_eq(end_commit.emit_insert, true)
  assert_eq(end_commit.insert_text, "\u4F60\u597D")

  let blur_commit = @ui_models.tcb_reduce_ime_envelope_plan(
    "blur",
    true,
    false,
    "",
    "composing",
    "idle",
    true,
    "cand",
    2,
    4,
    0,
    0,
    true,
  )
  assert_eq(blur_commit.next_focus_gesture, false)
  assert_eq(blur_commit.emit_insert, true)
  assert_eq(blur_commit.insert_text, "cand")

  let cancel = @ui_models.tcb_reduce_ime_envelope_plan(
    "composition_cancel",
    true,
    false,
    "",
    "composing",
    "idle",
    false,
    "cand",
    2,
    4,
    0,
    0,
    false,
  )
  assert_eq(cancel.next_candidate_text, "")
  assert_eq(cancel.emit_insert, false)
}

///|
test "tcb_analyze_stale_safe_completion covers noop, direct insert, pin_same, diverged, empty, overlap" {
  let noop = @ui_models.tcb_analyze_stale_safe_completion("hello", "he", "hello")
  assert_eq(noop.mode, "reject_noop")

  let direct = @ui_models.tcb_analyze_stale_safe_completion("a  b", "a  b", "a X b")
  assert_eq(direct.mode, "direct_insert")
  assert_eq(direct.start_pos, 2)
  assert_eq(direct.end_pos, 2)
  assert_eq(direct.replacement, "X")

  let pin_same = @ui_models.tcb_analyze_stale_safe_completion(
    "hi @anti tail",
    "hi @anti tail",
    "hi @antigravity tail",
  )
  assert_eq(pin_same.mode, "pin_same")
  assert_eq(pin_same.trigger_token, "@anti")
  assert_eq(pin_same.replacement, "@antigravity")

  let empty_trig = @ui_models.tcb_analyze_stale_safe_completion("other", "a  b", "a X b")
  assert_eq(empty_trig.mode, "reject_empty")

  let diverged = @ui_models.tcb_analyze_stale_safe_completion(
    "new prose \u3000@anti",
    "@anti",
    "@antigravity",
  )
  assert_eq(diverged.mode, "pin_diverged")
  assert_eq(diverged.item_deleted, false)
  assert_eq(diverged.first_item_matches, true)
  assert_eq(diverged.start_pos, 11)
  assert_eq(diverged.end_pos, 16)

  let deleted = @ui_models.tcb_analyze_stale_safe_completion("new prose", "@anti", "@antigravity")
  assert_eq(deleted.mode, "pin_diverged")
  assert_eq(deleted.item_deleted, true)
  assert_eq(deleted.first_item_matches, false)

  let overlap = @ui_models.tcb_analyze_stale_safe_completion("aaaa", "aaa", "aaab")
  assert_eq(overlap.mode, "pin_diverged")
  assert_eq(overlap.item_deleted, false)
  assert_eq(overlap.first_item_matches, false)

  let shrink = @ui_models.tcb_analyze_stale_safe_completion("abc", "abc", "")
  assert_eq(shrink.mode, "pin_same")
  assert_eq(shrink.replacement, "")

  let mid_token = @ui_models.tcb_analyze_stale_safe_completion(
    "lead aXbb tail",
    "lead aXbb tail",
    "lead aYYbb tail",
  )
  assert_eq(mid_token.mode, "pin_same")
  assert_eq(mid_token.trigger_token, "aXbb")
  assert_eq(mid_token.replacement, "aYYbb")
}

///|
test "tcb_prepare_semantic_ledger and tcb_ledger_context_matches cover all dispositions and bounds" {
  let prep = @ui_models.tcb_prepare_semantic_ledger(
    "op-2",
    Some("op-1"),
    Some("op-0"),
    ["op-0", "op-1", "op-2"],
    ["discarded_by_user", "applied", "rebased_and_applied"],
  )
  assert_eq(prep.existing_disp, "rebased_and_applied")
  assert_eq(prep.prev_disp, "applied")
  assert_eq(prep.predecessor_discarded, true)
  assert_eq(prep.higher_seq_settled, true)

  let empty_prep = @ui_models.tcb_prepare_semantic_ledger("op-1", None, None, [], [])
  assert_eq(empty_prep.existing_disp, "unsettled")
  assert_eq(empty_prep.prev_disp, "unsettled")
  assert_eq(empty_prep.predecessor_discarded, false)
  assert_eq(empty_prep.higher_seq_settled, false)

  let mismatch_len = @ui_models.tcb_prepare_semantic_ledger(
    "op-x",
    Some("op-1"),
    Some("op-1"),
    ["op-1", "op-2"],
    ["rejected_needs_rebase"],
  )
  assert_eq(mismatch_len.prev_disp, "rejected_needs_rebase")
  assert_eq(mismatch_len.predecessor_discarded, false)

  assert_eq(@ui_models.tcb_ledger_context_matches("xabc", 2, "a", "bc"), true)
  assert_eq(@ui_models.tcb_ledger_context_matches("xabc", -1, "", ""), false)
  assert_eq(@ui_models.tcb_ledger_context_matches("xabc", 10, "", ""), false)
  assert_eq(@ui_models.tcb_ledger_context_matches("xabc", 0, "a", "x"), false)
  assert_eq(@ui_models.tcb_ledger_context_matches("xabc", 0, "", "xa"), true)
}
