///|
test "attention: soft_read never downgrades busy same-block locus and cross-container switches evict" {
  let d = @core.attention_decide_focus(
    true, true, true, 4, 100L, 1, true, true, false, 0L, 200L,
  )
  assert_eq(d.action, 1)
  assert_eq(@core.attention_classify_locus_diff(true, true, false), 2)
  assert_eq(@core.attention_classify_locus_diff(true, true, true), 3)
  assert_eq(@core.attention_classify_locus_diff(true, false, false), 1)
  assert_eq(@core.attention_classify_locus_diff(false, false, false), 0)
  assert_eq(@core.attention_decide_rest(true, true, false, true, true, true), 1)
  assert_eq(@core.attention_decide_rest(true, true, true, true, true, false), 0)
}

///|
test "quota_handoff: I1-I7 refusal cause preservation, cache fence, and delta subset" {
  let explicit = @core.quota_classify_handoff_precheck(false, true, true)
  assert_eq(explicit.keep_source, true)
  assert_eq(explicit.refusal_code, 2)
  assert_eq(explicit.verify_quota, true)

  let auto = @core.quota_classify_handoff_precheck(false, true, false)
  assert_eq(auto.keep_source, true)
  assert_eq(auto.refusal_code, 1)
  assert_eq(auto.verify_quota, true)

  let usage = @core.quota_classify_handoff_precheck(true, true, true)
  assert_eq(usage.keep_source, false)
  assert_eq(usage.refusal_code, 0)

  assert_eq(@core.quota_daemon_cache_hit(false, true, false, true), false)
  assert_eq(@core.quota_daemon_cache_hit(true, true, true, true), false)
  assert_eq(@core.quota_daemon_probe_commit(false, true, true, 0), 2)
  assert_eq(@core.quota_daemon_probe_commit(false, true, true, 1), 0)
  assert_eq(@core.quota_daemon_probe_commit(true, true, false, 0), 1)
  assert_eq(
    @core.quota_can_reconcile_handoff_retry(true, 4L, 7L, true, 4L, 1L, 98),
    true,
  )
  assert_eq(
    @core.quota_can_reconcile_handoff_retry(true, 4L, 7L, true, 1L, 1L, 98),
    false,
  )

  let delta_init = @core.quota_detect_harness_account_delta(
    false, true, false, 0, 1, true, true,
  )
  assert_eq(delta_init.changed, false)
  assert_eq(delta_init.should_probe, false)
  let delta_denied = @core.quota_detect_harness_account_delta(
    true, true, true, 1, 1, true, false,
  )
  assert_eq(delta_denied.changed, true)
  assert_eq(delta_denied.should_probe, false)
}

///|
test "tail_contiguity: drop invalidates prior claims and stale begin marks" {
  let e0 = 0L
  let mark = @core.tail_begin_read_mark(true, e0)
  assert_eq(mark, 0L)
  let e1 = @core.tail_next_drop_epoch(e0)
  assert_eq(@core.tail_claim_epoch(mark, e1), -1L)
  assert_eq(@core.tail_is_contiguous(true, e0, e1), false)
  assert_eq(@core.tail_is_contiguous(true, e1, e1), true)
  assert_eq(@core.tail_is_contiguous(false, e1, e1), false)
}

///|
test "draft_algebra: send conservation and cursor bounds" {
  let prefix = @core.draft_plan_send_split(10, 8, true, 4, true)
  assert_eq(prefix.remaining_offset, 4)
  assert_eq(prefix.remaining_len, 6)
  assert_eq(prefix.remaining_cursor, 4)

  let diverged = @core.draft_plan_send_split(10, 99, true, 4, false)
  assert_eq(diverged.remaining_offset, 0)
  assert_eq(diverged.remaining_len, 10)
  assert_eq(diverged.remaining_cursor, 10)

  let full = @core.draft_plan_send_split(10, 5, false, 0, false)
  assert_eq(full.remaining_len, 0)
  assert_eq(full.remaining_cursor, 0)
}

///|
test "history_window: pinned protection and NaN/stale edit rejection" {
  let pinned = @core.history_plan_compaction(500, false, 100, true)
  assert_eq(pinned.drop_count, 0)
  assert_eq(pinned.kept_len, 500)
  assert_eq(pinned.next_has_older, false)

  let unpinned = @core.history_plan_compaction(150, false, 100, false)
  assert_eq(unpinned.drop_count, 50)
  assert_eq(unpinned.kept_len, 100)
  assert_eq(unpinned.next_has_older, true)

  assert_eq(@core.history_can_apply_edit(false, false, 0L, true, 100L), false)
  assert_eq(@core.history_can_apply_edit(false, true, 90L, true, 100L), false)
  assert_eq(@core.history_can_apply_edit(false, true, 100L, true, 100L), true)
  assert_eq(@core.history_can_apply_edit(true, true, 200L, true, 100L), false)
  assert_eq(@core.history_merge_recall_winner(true, false), 2)
}

///|
test "live_block_draft and message_position bounds" {
  assert_eq(@core.live_draft_valid_anchors(true, true, false, false), true)
  assert_eq(@core.live_draft_valid_anchors(true, true, true, false), false)
  assert_eq(@core.live_draft_valid_anchors(false, false, true, true), false)
  assert_eq(@core.live_draft_valid_offsets(5, 3, true, 1, true, 5), true)
  assert_eq(@core.live_draft_valid_offsets(5, 3, true, 4, true, 2), false)
  assert_eq(
    @core.live_draft_valid_timestamps(false, 100L, false, 0L, true, 200L),
    false,
  )
  assert_eq(@core.live_draft_is_expired(100L, 100L, false, 0L, 15000L), false)
  assert_eq(@core.live_draft_is_expired(15100L, 100L, false, 0L, 15000L), true)

  assert_eq(@core.position_base62_rank(48), 0)
  assert_eq(@core.position_base62_rank(65), 10)
  assert_eq(@core.position_base62_rank(97), 36)
  assert_eq(@core.position_base62_rank(47), -1)
  assert_eq(@core.position_mid_digit(0, 62), 1)
  assert_eq(@core.position_mid_digit(5, 6), -1)

  let under_child = @core.block_resolve_one_level_parent(true, true)
  assert_eq(under_child.resolved_parent_kind, 1)
  assert_eq(under_child.subtree_parent_kind, 1)
  let after_parent = @core.block_resolve_one_level_parent(false, false)
  assert_eq(after_parent.resolved_parent_kind, 0)
  assert_eq(after_parent.subtree_parent_kind, 2)
  assert_eq(@core.block_resolve_reply_intent(true, true, true, true, true), 0)
  assert_eq(@core.block_resolve_reply_intent(false, false, false, false, false), 5)
}
