///|
test "tcb whole-doc diff, span mapping, caret mapping, and bounded dictation" {
  let b = compute_whole_doc_diff_bounds("hello world", "hello brave world")
  assert_eq(b.lcp, 6)
  assert_eq(b.lcs, 5)
  assert_eq(b.prev_change_end, 6)
  assert_eq(b.delta, 6)

  // Span before lcp (matching and mismatching)
  let s1 = map_span_across_whole_doc_diff("abc def", "abc XYZ def", 0, 3, "abc")
  assert_eq(s1.valid, true)
  assert_eq(s1.start, 0)
  assert_eq(s1.end, 3)
  let s1_bad = map_span_across_whole_doc_diff("abc def", "abc XYZ def", 0, 3, "wrong")
  assert_eq(s1_bad.valid, false)

  // Span after prev_change_end (matching and mismatching)
  let s2 = map_span_across_whole_doc_diff("abc def", "abc XYZ def", 4, 7, "def")
  assert_eq(s2.valid, true)
  assert_eq(s2.start, 8)
  assert_eq(s2.end, 11)
  let s2_bad = map_span_across_whole_doc_diff("abc def", "abc XYZ def", 4, 7, "nope")
  assert_eq(s2_bad.valid, false)

  // Overlapping span
  let s3 = map_span_across_whole_doc_diff("abcdef", "abXYef", 1, 5, "bcde")
  assert_eq(s3.valid, false)

  // Caret mapping before/inside/after
  assert_eq(map_caret_across_whole_doc_diff("abcdef", "abXYef", 1), 1)
  assert_eq(map_caret_across_whole_doc_diff("abcdef", "abXYef", 3), 4)
  assert_eq(map_caret_across_whole_doc_diff("abcdef", "abXYef", 5), 5)

  // Bounded dictation replacement
  assert_eq(match_bounded_dictation_replacement_start("abc", 3, 3, 0, "", "abc").matched, false)
  assert_eq(match_bounded_dictation_replacement_start("abc", 1, 3, 0, "x", "ax").matched, false)
  assert_eq(match_bounded_dictation_replacement_start("abc", 3, 3, 3, "x", "abx").matched, false)
  assert_eq(match_bounded_dictation_replacement_start("abc!", 3, 3, 1, "x", "abx?").matched, false)
  assert_eq(match_bounded_dictation_replacement_start("abc!", 3, 3, 1, "x", "aby!").matched, false)
  assert_eq(match_bounded_dictation_replacement_start("abc!", 3, 3, 2, "xy", "axy!").matched, false)
  assert_eq(match_bounded_dictation_replacement_start("abc!", 3, 3, 1, "x", "Zbx!").matched, false)
  let dm = match_bounded_dictation_replacement_start("prefix还发现!", 9, 9, 6, "嗨", "prefix嗨!")
  assert_eq(dm.matched, true)
  assert_eq(dm.replace_start, 6)

  // Native deletion matching
  assert_eq(tcb_matches_native_deletion_text("abc", "ab", -1), false)
  assert_eq(tcb_matches_native_deletion_text("ab", "abc", 0), false)
  assert_eq(tcb_matches_native_deletion_text("a\u00A0bc", "a c", 2), true)
  assert_eq(tcb_matches_native_deletion_text("abc", "ax", 1), false)
}

///|
test "tcb token pin, input guard, dictation span, and anchor rebase" {
  let cleared = tcb_plan_token_pin_apply(true, 1, 1, 4, "@cl", false, true, "clear", 0, 0, "", 2, false, false, 0, false, 0, false, 0, "")
  assert_eq(cleared.active, false)

  let pinned = tcb_plan_token_pin_apply(false, 0, 0, 0, "", false, false, "pin", 2, 5, "@cl", 1, false, false, 0, false, 0, false, 0, "")
  assert_eq(pinned.active, true)
  assert_eq(pinned.id, 1)
  assert_eq(pinned.next_seq, 2)

  let none_prev = tcb_plan_token_pin_apply(false, 0, 0, 0, "", false, false, "", 0, 0, "", 1, true, false, 0, false, 0, false, 0, "")
  assert_eq(none_prev.active, false)

  let unchanged = tcb_plan_token_pin_apply(true, 1, 2, 5, "@cl", false, true, "", 0, 0, "", 2, false, false, 0, false, 0, false, 0, "")
  assert_eq(unchanged.from, 2)

  let deleted = tcb_plan_token_pin_apply(true, 1, 2, 5, "@cl", false, true, "", 0, 0, "", 2, true, true, 2, false, 5, false, 3, "@")
  assert_eq(deleted.item_deleted, true)
  assert_eq(deleted.first_item_matches, false)

  let shifted = tcb_plan_token_pin_apply(true, 1, 2, 5, "@cl", false, true, "", 0, 0, "", 2, true, false, 4, false, 7, false, 5, "@")
  assert_eq(shifted.item_deleted, false)
  assert_eq(shifted.first_item_matches, true)
  assert_eq(shifted.from, 4)

  // BeforeInput & TrustedEvent guards
  let bi1 = tcb_plan_before_input_guard("insertText", "keydown", true)
  assert_eq(bi1.keep_dictation_span, false)
  assert_eq(bi1.from_keydown, true)
  let bi2 = tcb_plan_before_input_guard("deleteContentBackward", "", true)
  assert_eq(bi2.keep_dictation_span, true)

  let te1 = tcb_plan_trusted_event_guard("keyup", false, "", false, false)
  assert_eq(te1.action, "close_only")
  let te2 = tcb_plan_trusted_event_guard("compositionend", true, "beforeinput", true, false)
  assert_eq(te2.action, "close_only")
  assert_eq(te2.clear_dictation, true)
  let te3 = tcb_plan_trusted_event_guard("keydown", true, "beforeinput", false, false)
  assert_eq(te3.action, "continue")
  assert_eq(te3.should_open_pending, true)
  let te4 = tcb_plan_trusted_event_guard("input", true, "beforeinput", false, false)
  assert_eq(te4.action, "flush_and_close")
  assert_eq(te4.should_open_pending, false)

  // InsertText tamper verification
  let ok_kd = tcb_verify_insert_text_guard("ab", "abx", "x", 2, 2, 3, 3, 4, false, false, true, false, 0, 0)
  assert_eq(ok_kd.tampered, false)
  assert_eq(ok_kd.has_dictation_update, false)

  let ok_dict = tcb_verify_insert_text_guard("abhi", "abbye", "bye", 4, 4, 5, 5, 6, false, true, false, true, 2, 4)
  assert_eq(ok_dict.tampered, false)
  assert_eq(ok_dict.has_dictation_update, true)
  assert_eq(ok_dict.dictation_start, 2)
  assert_eq(ok_dict.dictation_text, "bye")

  let ok_bounded = tcb_verify_insert_text_guard("abhi!", "abZ!", "Z", 4, 4, 5, 5, 6, false, false, false, true, 2, 4)
  assert_eq(ok_bounded.tampered, false)
  assert_eq(ok_bounded.dictation_text, "Z")

  let ok_new_span = tcb_verify_insert_text_guard("ab", "abx", "x", 2, 2, 3, 3, 4, false, false, false, false, 0, 0)
  assert_eq(ok_new_span.dictation_start, 2)
  assert_eq(ok_new_span.dictation_end, 3)

  let tampered = tcb_verify_insert_text_guard("ab", "ROGUE", "x", 2, 2, 3, 3, 4, false, false, false, false, 0, 0)
  assert_eq(tampered.tampered, true)
  assert_eq(tampered.safe_from, 3)

  // Non-insert dictation span
  let comp1 = tcb_plan_non_insert_dictation_span("insertCompositionText", true, "ni", "ab", "abni", 2, 2, true, 1, 2)
  assert_eq(comp1.has_span, true)
  assert_eq(comp1.start, 1)
  let comp2 = tcb_plan_non_insert_dictation_span("insertCompositionText", true, "ni", "ab", "abni", 2, 2, false, 0, 0)
  assert_eq(comp2.start, 2)
  let comp3 = tcb_plan_non_insert_dictation_span("insertCompositionText", true, "", "ab", "", 2, 2, false, 0, 0)
  assert_eq(comp3.has_span, false)
  let del_ok = tcb_plan_non_insert_dictation_span("deleteContentBackward", false, "", "abni", "abn", 4, 4, true, 2, 4)
  assert_eq(del_ok.has_span, true)
  assert_eq(del_ok.text, "n")
  let del_out = tcb_plan_non_insert_dictation_span("deleteContentBackward", false, "", "abni", "abn", 1, 1, true, 2, 4)
  assert_eq(del_out.has_span, false)

  assert_eq(tcb_should_tag_composition_identity(false, "input", true, false), true)
  assert_eq(tcb_should_tag_composition_identity(false, "insertText", false, false), false)
  assert_eq(tcb_has_line_break("a\nb"), true)
  assert_eq(tcb_has_line_break("a\rb"), true)
  assert_eq(tcb_has_line_break("ab"), false)

  // Anchor rebase precheck & resolve
  let r1 = tcb_plan_live_anchor_rebase_precheck(false, false, 2, 5, 2, 5, "abc", "abc", "xabcy", "xabcy", 1, 4)
  assert_eq(r1.anchor_intact, true)
  assert_eq(r1.text_unchanged, true)
  let r2 = tcb_plan_live_anchor_rebase_precheck(true, false, 0, 0, 0, 0, "", "", "abc def", "abc XYZ def", 4, 7)
  assert_eq(r2.anchor_intact, true)
  assert_eq(r2.mapped_from, 8)
  let r3 = tcb_plan_live_anchor_rebase_precheck(true, true, 0, 0, 0, 0, "", "", "abcdef", "abXYef", 2, 4)
  assert_eq(r3.anchor_intact, false)
  assert_eq(r3.mapped_from, 2)

  let rr1 = tcb_resolve_live_anchor_rebase("replace_intact_selection", true, 2, 5, "a", "a", 2)
  assert_eq(rr1.collapsed, false)
  let rr2 = tcb_resolve_live_anchor_rebase("collapse_to_caret", true, 2, 5, "a", "a", 2)
  assert_eq(rr2.collapsed, true)
  assert_eq(rr2.from, 2)
  let rr3 = tcb_resolve_live_anchor_rebase("collapse_to_caret", false, 0, 0, "abcdef", "abXYef", 3)
  assert_eq(rr3.collapsed, true)
  assert_eq(rr3.from, 4)
}

///|
test "tcb ime envelope transitions, effects, beforeinput, keydown, and verifyDomBatch" {
  let t1 = tcb_plan_ime_state_transition(1, "a", "idle", 1, "", 1, true, 5, 6)
  assert_eq(t1.next_update_seq, 0)
  assert_eq(t1.has_session_tx_token, false)

  let t2 = tcb_plan_ime_state_transition(1, "", "composing", 2, "ni", 0, false, 0, 10)
  assert_eq(t2.next_update_seq, 1)
  assert_eq(t2.session_tx_token, 10)
  let t2b = tcb_plan_ime_state_transition(1, "", "composing", 2, "", 0, false, 0, 10)
  assert_eq(t2b.next_update_seq, 0)

  let t3 = tcb_plan_ime_state_transition(2, "ni", "composing", 2, "你", 1, true, 10, 11)
  assert_eq(t3.next_update_seq, 2)
  assert_eq(t3.session_tx_token, 11)

  let t4 = tcb_plan_ime_state_transition(2, "你", "composing", 2, "你", 2, true, 11, 12)
  assert_eq(t4.next_update_seq, 2)
  assert_eq(t4.session_tx_token, 11)

  // IME insert effect plan
  let e1 = tcb_plan_ime_insert_effect(true, 10, 12, true, 2, 3, 5, 2, 1, 2)
  assert_eq(e1.skip_duplicate, true)
  assert_eq(e1.replace_from, 3)
  let e2 = tcb_plan_ime_insert_effect(false, 0, 12, false, 0, 0, 0, 2, 1, 2)
  assert_eq(e2.skip_duplicate, false)
  assert_eq(e2.tx_token, 12)
  assert_eq(e2.next_dom_tx_token, 13)
  assert_eq(e2.replace_from, 1)

  // BeforeInput envelope
  let bi_untrusted = tcb_plan_before_input_envelope("idle", false, false, "insertText", "a", "bad", "good")
  assert_eq(bi_untrusted.tamper_detected, true)
  assert_eq(bi_untrusted.action, "ignore")
  let bi_undo = tcb_plan_before_input_envelope("idle", false, true, "historyUndo", "", "a", "a")
  assert_eq(bi_undo.history_direction, "undo")
  let bi_redo = tcb_plan_before_input_envelope("idle", false, true, "historyRedo", "", "a", "a")
  assert_eq(bi_redo.history_direction, "redo")
  let bi_comp = tcb_plan_before_input_envelope("composing", true, true, "insertCompositionText", "ni", "a", "a")
  assert_eq(bi_comp.ime_kind, "composition_update")
  let bi_comp_cancel = tcb_plan_before_input_envelope("composing", true, true, "deleteCompositionText", "", "a", "a")
  assert_eq(bi_comp_cancel.ime_kind, "composition_cancel")
  let bi_ins = tcb_plan_before_input_envelope("uncertain_candidate", false, true, "insertText", "x", "a", "a")
  assert_eq(bi_ins.confirm_uncertain_first, true)
  assert_eq(bi_ins.capture_insert, true)
  let bi_clr = tcb_plan_before_input_envelope("idle", false, true, "deleteContentBackward", "", "a", "a")
  assert_eq(bi_clr.action, "clear_envelope")

  // KeyDown envelope
  let kd = tcb_plan_keydown_envelope(false, false, "Tab", false, "uncertain_candidate")
  assert_eq(kd.clear_envelope, false)
  assert_eq(kd.emit_focus_leave, true)
  assert_eq(kd.confirm_uncertain, true)
  let kd2 = tcb_plan_keydown_envelope(true, false, "z", false, "idle")
  assert_eq(kd2.clear_envelope, true)

  // VerifyDomBatch
  assert_eq(tcb_plan_verify_dom_batch("a\u00A0b", "a b", false, false, false, false, "", 0, 0, "").outcome, "clean")
  assert_eq(tcb_plan_verify_dom_batch("bad", "good", false, false, false, false, "", 0, 0, "").outcome, "tamper_reconcile")
  assert_eq(tcb_plan_verify_dom_batch("bad", "good", true, false, false, true, "good", 4, 4, "x").outcome, "idempotent_reconcile")
  assert_eq(tcb_plan_verify_dom_batch("goodx", "good", true, false, false, false, "good", 4, 4, "x").outcome, "apply_expected")
  let v_tamper = tcb_plan_verify_dom_batch("evil", "good", true, false, false, false, "good", 4, 4, "x")
  assert_eq(v_tamper.outcome, "tamper_apply_and_reconcile")
  assert_eq(v_tamper.expected_text, "goodx")

  // Pending input identity, textInput ack, inputSettled, nativeCommitTimer, clamp
  let pi_ime = tcb_plan_pending_input_identity("composing", 3, 2, true, 9, false, false, 0)
  assert_eq(pi_ime.kind, "ime")
  assert_eq(pi_ime.tx_token, 9)
  let pi_tx = tcb_plan_pending_input_identity("idle", 0, 0, false, 0, true, false, 7)
  assert_eq(pi_tx.kind, "tx")
  assert_eq(pi_tx.tx_token, 7)
  assert_eq(tcb_plan_pending_input_identity("idle", 0, 0, false, 0, false, false, 0).kind, "none")

  assert_eq(tcb_plan_text_input_ack(true, true, "composing", "你", "你"), true)
  assert_eq(tcb_plan_text_input_ack(false, true, "composing", "你", "你"), false)
  assert_eq(tcb_plan_input_settled_confirm(true, true, true, true, "insertCompositionText", "你", "你"), true)
  assert_eq(tcb_plan_input_settled_confirm(false, false, true, true, "insertCompositionText", "你", "你"), false)
  assert_eq(tcb_plan_native_commit_timer("uncertain_candidate", true, true, 2, 2), true)
  assert_eq(tcb_plan_native_commit_timer("idle", true, true, 2, 2), false)

  let cl = tcb_clamp_pinned_completion_range(10, -2, 25)
  assert_eq(cl.safe_from, 0)
  assert_eq(cl.safe_to, 10)
  assert_eq(cl.has_slice, true)
}
