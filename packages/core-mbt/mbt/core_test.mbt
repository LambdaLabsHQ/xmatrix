///|
test "attention: soft_read never downgrades busy same-block locus and phase transitions reset since" {
  let d = @core.attention_decide_focus(
    true, true, true, 4, 100L, 1, false, true, true, false, 0L, 200L,
  )
  assert_eq(d.action, 1)
  // reading -> thinking resets since to now_ms (delivery/startup never bleeds into Thinking)
  let read_to_think = @core.attention_decide_focus(
    true, true, true, 1, 100L, 2, false, false, true, false, 0L, 500L,
  )
  assert_eq(read_to_think.action, 3)
  assert_eq(read_to_think.since, 500L)
  // tool -> thinking resets since to now_ms
  let tool_to_think = @core.attention_decide_focus(
    true, true, true, 3, 100L, 2, false, false, true, false, 0L, 900L,
  )
  assert_eq(tool_to_think.since, 900L)
  // same tool enrichment preserves prev_since; switching tools resets to now_ms
  assert_eq(
    @core.attention_resolve_phase_since(false, 0L, true, true, 3, 3, true, 100L, 400L),
    100L,
  )
  assert_eq(
    @core.attention_resolve_phase_since(false, 0L, true, true, 3, 3, false, 100L, 400L),
    400L,
  )
  // explicit_since is clamped to [0, now_ms] and floored at reading prev_since
  assert_eq(
    @core.attention_resolve_phase_since(true, 9999L, false, false, 0, 2, false, 0L, 500L),
    500L,
  )
  assert_eq(
    @core.attention_resolve_phase_since(true, 50L, true, true, 1, 2, false, 300L, 500L),
    300L,
  )
  assert_eq(@core.attention_classify_locus_diff(true, true, false), 2)
  assert_eq(@core.attention_classify_locus_diff(true, true, true), 3)
  assert_eq(@core.attention_classify_locus_diff(true, false, false), 1)
  assert_eq(@core.attention_classify_locus_diff(false, false, false), 0)
  assert_eq(@core.attention_decide_rest(true, true, false, false, true, true, true), 1)
  assert_eq(@core.attention_decide_rest(true, true, false, true, true, true, true), 2)
  assert_eq(@core.attention_decide_rest(true, true, true, false, true, true, false), 0)
  assert_eq(@core.attention_decide_rest(true, true, true, false, true, true, true), 2)
  assert_eq(@core.attention_resolve_char_span_mode(true, false, 4), 1)
  assert_eq(@core.attention_resolve_char_span_mode(false, true, 4), 0)
  assert_eq(@core.attention_resolve_char_span_mode(false, true, 5), 0)
  assert_eq(@core.attention_resolve_char_span_mode(false, true, 2), 2)
  assert_eq(@core.attention_resolve_char_span_mode(false, false, 2), 0)
  assert_eq(@core.attention_live_frame_target_mode(true, true, true, true, true, false), 0)
  assert_eq(@core.attention_live_frame_target_mode(false, true, true, true, false, false), 1)
  assert_eq(@core.attention_live_frame_target_mode(false, true, true, false, true, false), 1)
  assert_eq(@core.attention_live_frame_target_mode(false, true, true, false, true, true), 0)
  assert_eq(@core.attention_live_frame_target_mode(false, false, true, false, false, false), 2)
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

  assert_eq(@core.cursor_is_offscreen_notable(0), false)
  assert_eq(@core.cursor_is_offscreen_notable(1), true)
  assert_eq(@core.cursor_is_offscreen_notable(4), true)
  assert_eq(@core.cursor_offscreen_priority(true, 1, false), 5)
  assert_eq(@core.cursor_viewport_bucket(0, 10, 20, 100), 0)
  assert_eq(@core.cursor_viewport_bucket(15, 50, 20, 100), 3)
  let span = @core.cursor_ink_span_bounds(20, 6, 5)
  assert_eq(span.span_start, 6)
  assert_eq(span.span_end, 15)
  assert_eq(@core.cursor_clamp_anchor_x(999, 40, 100), 60)
  let intersected = @core.cursor_intersect_span(10, 1000, 200, 648, 6)
  assert_eq(intersected.left, 206)
  assert_eq(intersected.right, 642)
  assert_eq(intersected.width, 436)
  let outer_bound = @core.cursor_intersect_span(250, 600, 200, 648, 6)
  assert_eq(outer_bound.left, 250)
  assert_eq(outer_bound.right, 600)
  assert_eq(outer_bound.width, 350)
  let collapsed = @core.cursor_intersect_span(100, 200, 300, 400, 6)
  assert_eq(collapsed.left, 306)
  assert_eq(collapsed.right, 306)
  assert_eq(collapsed.width, 0)
  assert_eq(@core.cursor_row_flag_limit(436, 1, 6), 436)
  assert_eq(@core.cursor_row_flag_limit(436, 2, 6), 215)
  assert_eq(@core.cursor_row_flag_limit(322, 3, 6), 103)
  assert_eq(@core.cursor_row_flag_limit(10, 3, 6), 0)
  assert_eq(@core.cursor_agent_placement_slot(false, true, true, true, true, true, true), 0)
  assert_eq(@core.cursor_agent_placement_slot(true, true, true, true, true, true, true), 1)
  assert_eq(@core.cursor_agent_placement_slot(true, false, true, true, true, true, true), 2)
  assert_eq(@core.cursor_agent_placement_slot(true, false, false, false, true, true, true), 3)
  assert_eq(@core.cursor_agent_placement_slot(true, false, false, false, false, true, true), 4)
  assert_eq(@core.cursor_agent_placement_slot(true, false, false, false, false, false, true), 5)
  assert_eq(@core.cursor_agent_placement_slot(true, false, false, false, false, false, false), 6)
  assert_eq(@core.cursor_fallback_block_choice(true, 1, true, 0, true), 1)
  assert_eq(@core.cursor_fallback_block_choice(true, 1, true, 2, true), 2)
  assert_eq(@core.cursor_fallback_block_choice(false, 0, true, 0, true), 2)
  assert_eq(@core.cursor_fallback_block_choice(false, 0, false, 0, true), 3)
  assert_eq(@core.cursor_fallback_block_choice(false, 0, false, 0, false), 0)

  let cl = @core.routing_clamp_observed_ms(130L, 100L, 60L)
  assert_eq(cl.valid, true)
  assert_eq(cl.observed_ms, 100L)
  assert_eq(@core.routing_clamp_observed_ms(200L, 100L, 60L).valid, false)
  let exp = @core.routing_window_expiry(100L, 200L, true, true, 5000L, 0, 900L, 10000L)
  assert_eq(exp.counts, true)
  assert_eq(exp.expires_ms, 5000L)
  assert_eq(@core.routing_resolve_headroom_bp(1, true, 0, true, 0, false, 100), 0)
  assert_eq(@core.routing_resolve_headroom_bp(1, true, 0, false, 10000, false, 100), 100)
  assert_eq(@core.routing_quota_verdict_state(true, 500L, 200L, 0), 2)

  assert_eq(@core.compat_compare_core(4L, 16L, 1L, 4L, 16L, 0L), 1)
  assert_eq(@core.compat_compare_prerelease_presence(false, true), 1)
  assert_eq(@core.compat_admit_client(true, true, true, 0), 0)
  assert_eq(@core.compat_admit_client(true, true, true, -1), 3)

  assert_eq(@core.pr_review_next_state(2, 0), 2)
  assert_eq(@core.pr_review_next_state(3, 3), 1)
  assert_eq(@core.pr_review_badge_kind(4, 3), 0)
  assert_eq(@core.pr_review_badge_kind(1, 2), 1)
  assert_eq(@core.pr_is_terminal_status(3), true)
  assert_eq(@core.pr_status_rank(5), 4)
}

///|
test "wave3: github fact, block session, quota probe, presence merge, launch ranking" {
  assert_eq(@core.gh_pr_is_settled(4), true)
  assert_eq(@core.gh_pr_next_state_ci_running(6), 6)
  assert_eq(@core.gh_pr_next_state_ci_settled(1, true), 2)
  assert_eq(@core.gh_pr_next_state_closed(6, false), 6)
  assert_eq(@core.gh_pr_ci_should_alert(true, false), true)
  assert_eq(@core.gh_pr_ci_should_alert(true, true), false)
  assert_eq(@core.gh_pr_effective_pending_count(4, 5), 0)
  assert_eq(@core.gh_pr_effective_review_state(1, 1, 2, 2), 3)
  assert_eq(@core.gh_workflow_group_state(2, 0, 1, 1), 2)
  assert_eq(@core.gh_workflow_is_terminal(2, true), false)

  assert_eq(@core.block_session_flush_action(true, false, false, true, false, true, false, false), 1)
  assert_eq(@core.block_session_flush_action(false, false, false, true, true, true, false, false), 2)
  assert_eq(@core.block_session_flush_action(false, false, false, true, true, true, true, false), 4)
  assert_eq(@core.block_session_flush_action(false, false, false, true, true, true, false, true), 0)
  assert_eq(@core.block_session_post_commit_reconcile_action(true, false, false, false), 0)
  assert_eq(@core.block_session_post_commit_reconcile_action(false, true, false, false), 1)
  assert_eq(@core.block_session_post_commit_reconcile_action(false, false, false, false), 2)
  assert_eq(@core.block_session_external_edit_plan(true, 2L, 1L, true, false, false), 3)
  assert_eq(@core.block_session_external_edit_plan(true, 1L, 1L, true, false, false), 1)
  assert_eq(@core.block_session_disconnect_action(1, true, false), 0)
  assert_eq(@core.block_session_disconnect_action(0, false, false), 1)
  assert_eq(@core.block_session_disconnect_action(0, true, false), 2)
  assert_eq(@core.block_session_disconnect_action(0, false, true), 3)
  assert_eq(@core.block_session_write_route(true, false, false, false), 1)
  assert_eq(@core.block_session_write_route(true, true, false, false), 0)
  assert_eq(@core.block_session_write_route(true, false, false, true), 0)
  assert_eq(@core.block_session_write_route(true, false, true, false), 2)
  assert_eq(@core.block_session_external_submit_prefer(true, false), 0)
  assert_eq(@core.block_session_external_submit_prefer(true, true), 1)
  assert_eq(@core.block_session_external_submit_prefer(false, false), 1)
  assert_eq(@core.block_session_pg_merge_mode(true, false, false), 0)
  assert_eq(@core.block_session_pg_merge_mode(false, false, true), 1)
  assert_eq(@core.block_session_pg_merge_mode(false, false, false), 2)
  assert_eq(@core.block_session_disconnect_plan(0, true, false, true), 0)
  assert_eq(@core.block_session_disconnect_plan(0, true, false, false), 2)
  assert_eq(@core.block_session_disconnect_plan(0, false, true, true), 3)
  assert_eq(@core.block_session_alarm_action(true, 0, true, false, false, false), 0)
  assert_eq(@core.block_session_alarm_action(false, 0, true, false, false, false), 2)
  assert_eq(@core.block_session_alarm_action(false, 1, true, false, false, false), 1)
  assert_eq(@core.block_session_alarm_action(false, 0, false, false, true, false), 4)
  assert_eq(@core.block_session_alarm_action(false, 0, false, false, false, false), 5)
  assert_eq(@core.block_session_idle_settle_action(true, 0, false, false, true), 2)
  assert_eq(@core.block_session_idle_settle_action(false, 0, false, false, true), 3)
  assert_eq(@core.block_session_idle_settle_action(false, 0, true, false, true), 0)
  assert_eq(@core.block_session_idle_settle_action(false, 0, false, true, true), 1)
  assert_eq(@core.block_session_dormant_reload_action(true, true, false), 1)
  assert_eq(@core.block_session_dormant_reload_action(true, false, false), 0)
  assert_eq(@core.block_session_dormant_reload_action(false, true, false), 2)
  assert_eq(@core.block_session_stream_open_merge_mode(true, false, false, false, false), 0)
  assert_eq(@core.block_session_stream_open_merge_mode(true, false, false, false, true), 1)
  assert_eq(@core.block_session_stream_open_merge_mode(false, false, true, false, false), 2)
  assert_eq(@core.block_session_stream_abort_rollback_mode(true, false, false), 0)
  assert_eq(@core.block_session_stream_abort_rollback_mode(false, true, false), 1)
  assert_eq(@core.block_session_stream_abort_rollback_mode(false, false, false), 2)
  assert_eq(@core.block_session_stream_abort_rollback_mode(false, false, true), 3)

  assert_eq(@core.quota_reset_matches(10000L, 11500L), true)
  assert_true(@core.quota_preserve_window(true, true, false, true))
  assert_true(@core.quota_preserve_window(true, false, true, false))
  assert_false(@core.quota_preserve_window(true, false, false, false))
  assert_false(@core.quota_preserve_window(true, false, true, true))
  assert_false(@core.quota_preserve_window(false, true, true, false))
  assert_eq(@core.quota_refusal_attribution_mode(false, 2, 2, true, 2), 3)
  assert_eq(@core.quota_future_skew_sec(5001L, 4000L), 2L)

  assert_eq(@core.presence_keep_earlier_ts(true, 1000L, false, 0L), true)
  assert_eq(@core.presence_keep_later_ts(true, 1000L, false, 0L), true)
  assert_eq(@core.run_transition_valid(0, 6), false)
  assert_eq(@core.run_transition_valid(1, 6), true)
  assert_eq(@core.run_transition_valid(3, 1), false)
  assert_eq(@core.mention_read_state(true, 2, true, true, true, 10L, 5L), 0)
  assert_eq(@core.mention_read_state(false, 0, true, true, true, 10L, 5L), 2)
  assert_eq(@core.member_read_cursor_advance(true, 10L, 4L), 10L)

  assert_eq(@core.launch_network_freshness_ppm(100L, 1000L, 5000L), 1000000L)
  assert_eq(@core.launch_network_freshness_ppm(9000L, 1000L, 5000L), 500000L)
  assert_eq(@core.launch_pareto_dominates(true, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2), false)
  assert_eq(@core.launch_pareto_dominates(true, 3, 2, 2, 2, 2, 2, 2, 2, 2, 2), true)
  assert_eq(@core.launch_tier_compare(false, false, true, false, false, false), -1)

  let explicit = @core.live_insert_commit_start(false)
  assert_eq(explicit.phase, 3)
  assert_eq(explicit.dismiss_editor_now, true)
  assert_eq(explicit.suppress_timeline_row, false)
  assert_eq(@core.live_insert_rendered_copies(explicit.phase, true), 1)
  let seamless = @core.live_insert_commit_start(true)
  assert_eq(seamless.phase, 1)
  assert_eq(seamless.dismiss_editor_now, false)
  assert_eq(seamless.suppress_timeline_row, true)
  assert_eq(@core.live_insert_rendered_copies(seamless.phase, true), 1)
  assert_eq(@core.live_insert_rendered_copies(2, true), 1)
  assert_eq(@core.live_insert_rendered_copies(3, true), 1)
  assert_eq(@core.live_insert_commit_resolved_action(true, false, false, false, true, true), 1)
  assert_eq(@core.live_insert_commit_resolved_action(true, false, false, true, true, true), 2)
  assert_eq(@core.live_insert_commit_resolved_action(true, false, false, false, false, true), 2)
  assert_eq(@core.live_insert_accepts_draft_change(true, false), false)
  assert_eq(@core.live_insert_accepts_draft_change(false, true), false)
  assert_eq(@core.live_insert_window_keydown_eligible(false, false, true, false), false)
  assert_eq(@core.live_insert_window_keydown_eligible(false, false, false, true), false)
  assert_eq(@core.live_insert_window_keydown_eligible(false, false, false, false), true)
  assert_eq(@core.live_insert_empty_should_dismiss(true, false, true, true), false)
  assert_eq(@core.live_insert_empty_should_dismiss(true, false, false, true), true)
  assert_eq(@core.live_insert_empty_should_dismiss(true, true, true, true), true)
  assert_eq(@core.live_insert_empty_should_dismiss(false, false, true, true), true)
}

///|
test "wave4: image viewer, cache admission, activity presence, page diff algebra" {
  assert_eq(@core.iv_max_zoom_milli(3000L), 8000L)
  assert_eq(@core.iv_max_zoom_milli(12000L), 12000L)
  assert_eq(@core.iv_double_tap_scale_milli(2000L, 3000L), 1000L)
  assert_eq(@core.iv_double_tap_scale_milli(1000L, 12000L), 4000L)
  assert_eq(@core.iv_swipe_direction(true, 0, 0, -1500L), 1)
  assert_eq(@core.iv_should_dismiss(220000L, -100000L, 800000L), false)
  assert_eq(@core.iv_should_dismiss(220000L, 220000L, 800000L), true)
  assert_eq(@core.iv_burst_velocity_milli(5000L), 0)
  assert_eq(@core.iv_burst_velocity_milli(-120000L), -8000)

  assert_eq(@core.cache_entry_alive(100L, 100L), false)
  assert_eq(@core.cache_entry_alive(101L, 100L), true)
  assert_eq(@core.cache_evict_count(5, 3), 2)

  assert_eq(@core.activity_is_agent_context(0), false)
  assert_eq(@core.activity_is_agent_context(1), true)
  assert_eq(@core.activity_work_diff_admits(4000, 20000, 4000, 24000), true)
  assert_eq(@core.activity_work_diff_admits(4001, 0, 4000, 24000), false)
  assert_eq(@core.working_presence_derived_verb(2, true, false, true), 3)
  assert_eq(@core.working_presence_block_anchor_slot(false, false, true, true, true, true, true), 3)

  assert_eq(@core.page_diff_align_budget_ok(50, 50), true)
  assert_eq(@core.page_diff_align_budget_ok(51, 50), false)
  assert_eq(@core.page_diff_block_words_ok(3000, 3000), true)
  assert_eq(@core.page_diff_word_share_meets_half(1, 2), true)
  assert_eq(@core.page_diff_should_bridge_kept(3, 5, 4), true)

  assert_eq(@core.page_pos_midpoint(0, 62), 31)
  assert_eq(@core.page_pos_midpoint(10, 11), -1)
  assert_eq(@core.retry_backoff_ms(1), 400)
  assert_eq(@core.retry_backoff_ms(2), 1200)
  assert_eq(@core.retry_backoff_ms(5), 1800)
  assert_eq(@core.retry_response_should_retry(false, false, 1, 3, true), true)
  assert_eq(@core.retry_response_should_retry(false, true, 1, 3, true), false)
  assert_eq(@core.retry_response_should_retry(false, false, 3, 3, true), false)
}

///|
test "wave5: selection range, launch intent" {
  let sp = @core.selection_normalize_span(3, 12, true, 10)
  assert_eq(sp.valid, true)
  assert_eq(sp.span_start, 3)
  assert_eq(sp.span_end, 10)
  assert_eq(@core.selection_normalize_span(5, 5, false, 0).valid, false)
  assert_eq(@core.reading_selection_phase(5500L, 6000L, 650L, false), 2)
  assert_eq(@core.reading_selection_phase(5500L, 6000L, 650L, true), 1)
  assert_eq(@core.reading_selection_phase(6000L, 6000L, 650L, false), 0)

  let sp_ok = @core.flow_block_selection_splice_bounds(12, 3, 9, 2)
  assert_eq(sp_ok.valid, true)
  assert_eq(sp_ok.start, 3)
  assert_eq(sp_ok.end, 9)
  assert_eq(sp_ok.next_len, 8)
  assert_eq(sp_ok.caret_offset, 5)
  let sp_clamp = @core.flow_block_selection_splice_bounds(5, -4, 99, 0)
  assert_eq(sp_clamp.valid, true)
  assert_eq(sp_clamp.start, 0)
  assert_eq(sp_clamp.end, 5)
  assert_eq(sp_clamp.next_len, 0)
  assert_eq(sp_clamp.caret_offset, 0)
  assert_eq(@core.flow_block_selection_splice_bounds(5, 6, 3, 1).valid, false)
  assert_eq(@core.flow_block_selection_splice_bounds(5, 2, -1, 0).valid, false)

  let cb_merge = @core.flow_cross_block_delete_plan(10, 4, 12, 5, true, false, 1)
  assert_eq(cb_merge.valid, true)
  assert_eq(cb_merge.should_merge, true)
  assert_eq(cb_merge.keep_first, true)
  assert_eq(cb_merge.keep_last, false)
  assert_eq(cb_merge.caret_in_first, true)
  assert_eq(cb_merge.caret_offset, 5)

  let cb_empty = @core.flow_cross_block_delete_plan(6, -2, 8, 20, false, false, 0)
  assert_eq(cb_empty.valid, true)
  assert_eq(cb_empty.should_merge, false)
  assert_eq(cb_empty.keep_first, false)
  assert_eq(cb_empty.keep_last, false)
  assert_eq(cb_empty.caret_in_first, false)
  assert_eq(cb_empty.caret_offset, 0)

  let cb_barrier = @core.flow_cross_block_delete_plan(10, 4, 12, 5, false, true, 0)
  assert_eq(cb_barrier.valid, true)
  assert_eq(cb_barrier.should_merge, false)
  assert_eq(cb_barrier.keep_first, true)
  assert_eq(cb_barrier.keep_last, true)
  assert_eq(cb_barrier.caret_in_first, true)
  assert_eq(cb_barrier.caret_offset, 4)

  let cb_barrier_empty_first = @core.flow_cross_block_delete_plan(10, 0, 12, 5, false, true, 0)
  assert_eq(cb_barrier_empty_first.valid, true)
  assert_eq(cb_barrier_empty_first.keep_first, false)
  assert_eq(cb_barrier_empty_first.keep_last, true)
  assert_eq(cb_barrier_empty_first.caret_in_first, false)
  assert_eq(cb_barrier_empty_first.caret_offset, 0)

  let cb_noop = @core.flow_cross_block_delete_plan(10, 15, 12, -3, false, false, 0)
  assert_eq(cb_noop.valid, false)
  assert_eq(cb_noop.first_start, 10)
  assert_eq(cb_noop.last_end, 0)

  assert_eq(@core.launch_preview_intent_mode(false, 1, false, false, 0, false, 10, false, false), 1)
  assert_eq(@core.launch_preview_intent_mode(false, 0, false, false, 0, true, 5, false, false), 2)
  assert_eq(@core.launch_preview_intent_mode(true, 1, false, false, 0, true, 5, false, false), 0)
  assert_eq(@core.launch_workspace_override_mode(true, true), 2)
}

///|
test "scroll_anchor: deviation conservation, vanishing-was fallback, and reading-anchor laws" {
  // Deferred iOS margin step preserves exact visual position without writing scrollBy.
  let deferred = @core.scroll_plan_deviation_step_x10(0, -10585, 138390, true)
  assert_eq(deferred.flushed, false)
  assert_eq(deferred.next_dev_x10, 10585)
  assert_eq(deferred.scroll_by_x10, 0)

  // Negative marginTop that would clip row 0 above scrollTop = 0 flushes atomically.
  let trap = @core.scroll_plan_deviation_step_x10(-2000, 6000, 5000, true)
  assert_eq(trap.flushed, true)
  assert_eq(trap.next_dev_x10, 0)
  assert_eq(trap.scroll_by_x10, 8000)

  // Positive marginTop that would exceed scrollTop flushes atomically instead of opening void.
  let void_guard = @core.scroll_plan_deviation_step_x10(2000, -6000, 5000, true)
  assert_eq(void_guard.flushed, true)
  assert_eq(void_guard.next_dev_x10, 0)
  assert_eq(void_guard.scroll_by_x10, -8000)

  // Vanishing-was fallback uses sizes.offsetTree instead of dropping to 0.
  assert_eq(
    @core.scroll_anchor_offset_delta_x10(true, 35, 128727, false, 0, true, 118142, 0),
    -10585,
  )
  assert_eq(
    @core.scroll_anchor_offset_delta_x10(true, 0, 0, false, 0, true, 1200, 0),
    0,
  )

  // iOS active touch scroll with layout shift refreshes anchor without writing scrollTop.
  let ios_touch = @core.scroll_plan_reading_compensate_x10(800, 0, true, false)
  assert_eq(ios_touch.action, 1)
  assert_eq(ios_touch.correction_x10, 0)
  assert_eq(ios_touch.capture_after, false)

  // Desktop layout shift compensates exact layout_delta_x10 without ever undoing user scroll.
  let layout_shift = @core.scroll_plan_reading_compensate_x10(1200, 300, false, false)
  assert_eq(layout_shift.action, 2)
  assert_eq(layout_shift.correction_x10, 1200)
  assert_eq(layout_shift.capture_after, true)

  // Zero layout shift with arbitrary user scroll never writes scrollTop.
  let pure_scroll = @core.scroll_plan_reading_compensate_x10(0, 1500, false, false)
  assert_eq(pure_scroll.action, 1)
  assert_eq(pure_scroll.correction_x10, 0)

  // Atomic virtualizer flush in compensate and onScroll settles with zero write.
  let atomic_comp = @core.scroll_plan_reading_compensate_x10(1200, 1200, false, false)
  assert_eq(atomic_comp.action, 3)
  assert_eq(atomic_comp.correction_x10, 0)

  let atomic_flush = @core.scroll_plan_reading_scroll_event_x10(-3600, -3600, false, false)
  assert_eq(atomic_flush.action, 3)
  assert_eq(atomic_flush.correction_x10, 0)

  // Non-wheel scroll coinciding with layout shift outside prepend advances anchor (never freezes).
  let non_wheel_with_shift = @core.scroll_plan_reading_scroll_event_x10(200, 2000, false, false)
  assert_eq(non_wheel_with_shift.action, 1)
  assert_eq(non_wheel_with_shift.correction_x10, 0)

  // Pending prepend with simultaneous scroll compensates ONLY layout_delta_x10.
  let prepend_scroll = @core.scroll_plan_reading_scroll_event_x10(24000, 1200, false, true)
  assert_eq(prepend_scroll.action, 2)
  assert_eq(prepend_scroll.correction_x10, 24000)

  // Pending prepend with zero layout shift follows user scroll with 0px write.
  let prepend_pure_scroll = @core.scroll_plan_reading_scroll_event_x10(0, 1200, false, true)
  assert_eq(prepend_pure_scroll.action, 1)
  assert_eq(prepend_pure_scroll.correction_x10, 0)
}

///|
test "collaborator_reconcile: pure slot transitions, inline guards, and connector replay" {
  // New slot without :N spawns; referencing an unknown :N fails closed.
  assert_eq(@core.collaborator_slot_transition(false, true, false, false, false), 1)
  assert_eq(@core.collaborator_slot_transition(false, true, true, false, false), 5)

  // Present in both scopes: identity change -> handoff; config change -> reconfigure; same -> noop.
  assert_eq(@core.collaborator_slot_transition(true, true, true, true, false), 3)
  assert_eq(@core.collaborator_slot_transition(true, true, true, true, true), 3)
  assert_eq(@core.collaborator_slot_transition(true, true, true, false, true), 2)
  assert_eq(@core.collaborator_slot_transition(true, true, true, false, false), 0)

  // Removing a previously declared slot stops it; absent in both is noop.
  assert_eq(@core.collaborator_slot_transition(true, false, true, false, false), 4)
  assert_eq(@core.collaborator_slot_transition(false, false, false, false, false), 0)

  // Inline block guard: human-only, non-empty, changed fences only.
  assert_eq(@core.collaborator_inline_should_reconcile(false, true, true, false), false)
  assert_eq(@core.collaborator_inline_should_reconcile(true, false, false, false), false)
  assert_eq(@core.collaborator_inline_should_reconcile(true, true, true, true), false)
  assert_eq(@core.collaborator_inline_should_reconcile(true, false, true, false), true)
  assert_eq(@core.collaborator_inline_should_reconcile(true, true, false, false), true)

  // Connector edit replay guard: never replays an already-settled connector block.
  assert_eq(@core.connector_edit_should_replay(true, true), false)
  assert_eq(@core.connector_edit_should_replay(true, false), false)
  assert_eq(@core.connector_edit_should_replay(false, false), false)
  assert_eq(@core.connector_edit_should_replay(false, true), true)
}

///|
test "problem_surface: primary_kind, code-shape guard, and non-leakage" {
  // Token classification: snake_case / UPPER / dotted / kebab are code-shaped.
  assert_eq(@core.problem_reason_is_code_shaped(21, true, true, false, false, false, false), true)
  assert_eq(@core.problem_reason_is_code_shaped(12, true, false, true, false, false, false), true)
  // Lowercase prose prefixes (`error: ...`, `git: ...`) are NOT swallowed.
  assert_eq(@core.problem_reason_is_code_shaped(5, true, false, false, true, true, false), false)
  // Known single-word catalog codes (`forbidden`, `timeout`) still match even with `: detail`.
  assert_eq(@core.problem_reason_is_code_shaped(9, true, false, false, true, true, true), true)
  // Bare lowercase word without colon is treated as code-shaped.
  assert_eq(@core.problem_reason_is_code_shaped(7, true, false, false, true, false, false), true)

  // Strict catalog precedence: launch (0) > startup (1) > reborn (2) > routing (3).
  let launch = @core.problem_surface_decide(true, true, true, true, true, true)
  assert_eq(launch.primary_kind, 0)
  assert_eq(launch.details_hold_code, true)

  let startup = @core.problem_surface_decide(false, true, true, true, true, true)
  assert_eq(startup.primary_kind, 1)
  assert_eq(startup.details_hold_code, true)

  let reborn = @core.problem_surface_decide(false, false, true, true, false, true)
  assert_eq(reborn.primary_kind, 2)
  assert_eq(reborn.details_hold_code, true)

  let routing = @core.problem_surface_decide(false, false, false, true, true, true)
  assert_eq(routing.primary_kind, 3)
  assert_eq(routing.details_hold_code, true)

  // Unknown code-shaped reason: generic (4), never prose (5), code in Details.
  let unknown_code = @core.problem_surface_decide(false, false, false, false, true, true)
  assert_eq(unknown_code.primary_kind, 4)
  assert_eq(unknown_code.details_hold_code, true)

  // Empty non-code input: generic (4), nothing in Details.
  let empty = @core.problem_surface_decide(false, false, false, false, false, false)
  assert_eq(empty.primary_kind, 4)
  assert_eq(empty.details_hold_code, false)

  // Free-form prose without a code shape: prose (5), nothing forced into Details.
  let prose = @core.problem_surface_decide(false, false, false, false, false, true)
  assert_eq(prose.primary_kind, 5)
  assert_eq(prose.details_hold_code, false)
}

///|
test "cache_switch_algebra: zero-delay uncached switch and fail-closed page/space caches" {
  // Uncached channel click NEVER waits in socket grace even when WS is live.
  assert_eq(@core.decide_channel_switch_read(false, false, false, false, false, true), 1)
  // Painted channel with live socket waits for WS grace instead of duplicating HTTP.
  assert_eq(@core.decide_channel_switch_read(false, false, false, false, true, true), 2)
  // Already-answered focus skips HTTP.
  assert_eq(@core.decide_channel_switch_read(false, false, true, false, true, true), 0)
  // Force refresh or manifest gap always starts HTTP immediately.
  assert_eq(@core.decide_channel_switch_read(true, false, true, false, true, true), 1)
  assert_eq(@core.decide_channel_switch_read(false, true, true, false, true, true), 1)
  // Fail-closed space catalog and page cache admission.
  assert_eq(@core.space_catalog_cache_admitted(true, true, 3), true)
  assert_eq(@core.space_catalog_cache_admitted(false, true, 3), false)
  assert_eq(@core.space_catalog_cache_admitted(true, true, 0), false)
  assert_eq(@core.page_cache_admitted(true, true, true, true, 5, 5), true)
  assert_eq(@core.page_cache_admitted(true, true, true, true, 4, 5), false)
  assert_eq(@core.page_cache_admitted(true, false, true, false, 5, 0), false)
  // Bounded warmup concurrency.
  assert_eq(@core.warmup_dispatch_count(10, 1, 3, 16), 2)
  assert_eq(@core.warmup_dispatch_count(10, 3, 3, 16), 0)
  assert_eq(@core.warmup_dispatch_count(1, 0, 3, 16), 1)
}

///|
test "live_insert & history_window: seamless first-block promotion and genesis has_older invariants" {
  // New conversation cancel activates an already-created channel rather than dropping it.
  assert_eq(@core.live_insert_new_conversation_cancel_action(false), 0)
  assert_eq(@core.live_insert_new_conversation_cancel_action(true), 1)

  // Timeline scope effect keeps initial promoted edit on mount, adopts pending on switch, clears otherwise.
  assert_eq(@core.live_insert_scope_edit_action(false, false), 0)
  assert_eq(@core.live_insert_scope_edit_action(false, true), 0)
  assert_eq(@core.live_insert_scope_edit_action(true, true), 1)
  assert_eq(@core.live_insert_scope_edit_action(true, false), 2)

  // Post-commit continuation never strands mid-commit typing or unmount snapshots.
  assert_eq(@core.live_insert_post_commit_action(false, false, false, false, false, true), 0)
  assert_eq(@core.live_insert_post_commit_action(false, true, false, true, false, true), 1)
  assert_eq(@core.live_insert_post_commit_action(false, false, false, true, false, true), 3)
  assert_eq(@core.live_insert_post_commit_action(false, false, false, false, true, true), 3)
  assert_eq(@core.live_insert_post_commit_action(true, false, true, true, false, true), 2)
  assert_eq(@core.live_insert_post_commit_action(true, false, true, true, false, false), 0)

  // Unmount flush preserves bound/edit blocks and captures in-flight commits, while skipping active IME preedit or unbound channel-switch drafts.
  assert_eq(@core.live_insert_unmount_flush_action(false, false, false, true, true, false, false), 1)
  assert_eq(@core.live_insert_unmount_flush_action(false, false, false, true, true, true, false), 2)
  assert_eq(@core.live_insert_unmount_flush_action(false, false, false, true, false, true, false), 2)
  assert_eq(@core.live_insert_unmount_flush_action(false, false, false, true, false, false, true), 1)
  assert_eq(@core.live_insert_unmount_flush_action(false, false, false, true, false, false, false), 0)
  assert_eq(@core.live_insert_unmount_flush_action(false, true, false, true, true, false, true), 0)

  // Sequence #1 at genesis never defaults hasOlderMessages to true.
  assert_eq(@core.history_resolve_has_older(false, false, false, false, true, 1), false)
  assert_eq(@core.history_resolve_has_older(false, false, false, false, true, 5), true)
  assert_eq(@core.history_resolve_has_older(false, false, false, false, false, 0), true)
  assert_eq(@core.history_resolve_has_older(false, false, true, false, true, 5), false)
  assert_eq(@core.history_resolve_has_older(true, true, true, false, true, 1), true)
}

///|
test "agent_turn_retry: schedule delays, retry caps, and terminal transitions" {
  assert_eq(@core.turn_retry_delay_ms(0), 5000L)
  assert_eq(@core.turn_retry_delay_ms(1), 15000L)
  assert_eq(@core.turn_retry_delay_ms(2), 30000L)
  assert_eq(@core.turn_retry_delay_ms(3), 0L)
  assert_eq(@core.turn_retry_is_active(0), true)
  assert_eq(@core.turn_retry_is_active(1), true)
  assert_eq(@core.turn_retry_is_active(4), false)

  // Non-capacity -> ineligible (7); unsafe -> unsafe (5); exhausted -> 4; else waiting (0)
  assert_eq(@core.turn_retry_failure_state(false, true, 0), 7)
  assert_eq(@core.turn_retry_failure_state(true, false, 0), 5)
  assert_eq(@core.turn_retry_failure_state(true, true, 3), 4)
  assert_eq(@core.turn_retry_failure_state(true, true, 1), 0)
  assert_eq(@core.turn_retry_next_attempt(0, 1), 2)
  assert_eq(@core.turn_retry_next_attempt(4, 3), 3)

  // Terminal action settles active matching operations only.
  assert_eq(@core.turn_retry_terminal_action_state(0, true, 0), 2)
  assert_eq(@core.turn_retry_terminal_action_state(1, true, 1), 3)
  assert_eq(@core.turn_retry_terminal_action_state(0, false, 0), 0)
  assert_eq(@core.turn_retry_terminal_action_state(4, true, 0), 4)
}

///|
test "space_policy: governance role preservation and Agent Run Space boundaries" {
  // Existing members keep their role regardless of open_participation or GitHub link.
  assert_eq(@core.space_governance_participation_decision(4, false, false), 0)
  assert_eq(@core.space_governance_participation_decision(2, true, false), 0)
  // Outsiders require open_participation first, then linked GitHub.
  assert_eq(@core.space_governance_participation_decision(0, false, true), 2)
  assert_eq(@core.space_governance_participation_decision(0, true, false), 3)
  assert_eq(@core.space_governance_participation_decision(0, true, true), 1)

  // Agent Runs only create Channels in their own Space and never move Channels across Spaces.
  assert_eq(@core.space_agent_run_channel_create_allowed(false, false), true)
  assert_eq(@core.space_agent_run_channel_create_allowed(true, true), true)
  assert_eq(@core.space_agent_run_channel_create_allowed(true, false), false)
  assert_eq(@core.space_agent_run_channel_move_allowed(true, true), false)
  assert_eq(@core.space_agent_run_channel_move_allowed(true, false), true)
  assert_eq(@core.space_agent_run_channel_move_allowed(false, true), true)
}

///|
test "hub_access_policy: platform admin, member creation, personal space, attribution, and content revision" {
  // Platform admin: Agent Runs are never admins; unset allowlist + no pinned Space grants nobody.
  assert_eq(@core.platform_admin_access_allowed(true, true, true, true), false)
  assert_eq(@core.platform_admin_access_allowed(false, true, false, false), true)
  assert_eq(@core.platform_admin_access_allowed(false, false, true, true), true)
  assert_eq(@core.platform_admin_access_allowed(false, false, true, false), false)
  assert_eq(@core.platform_admin_access_allowed(false, false, false, true), false)

  // Space member creation: non-owner always denied regardless of role; admins-only blocks members and agent runs.
  assert_eq(@core.space_member_creation_decision(false, 4, false, false), 1)
  assert_eq(@core.space_member_creation_decision(true, 2, false, true), 2)
  assert_eq(@core.space_member_creation_decision(true, 4, true, true), 2)
  assert_eq(@core.space_member_creation_decision(true, 3, false, true), 0)
  assert_eq(@core.space_member_creation_decision(true, 2, false, false), 0)

  // Personal Space: Agent Runs denied; existing Spaces return noop; zero Spaces create once.
  assert_eq(@core.personal_space_create_decision(true, 0), 0)
  assert_eq(@core.personal_space_create_decision(false, 1), 1)
  assert_eq(@core.personal_space_create_decision(false, 0), 2)

  // Run attribution and readThroughSequence validation.
  assert_eq(@core.run_attribution_identity_matches(false, false, false, false, false), true)
  assert_eq(@core.run_attribution_identity_matches(true, true, true, true, true), true)
  assert_eq(@core.run_attribution_identity_matches(true, true, true, false, true), false)
  assert_eq(@core.read_through_sequence_valid(false, false, -1L), true)
  assert_eq(@core.read_through_sequence_valid(true, true, 0L), true)
  assert_eq(@core.read_through_sequence_valid(true, true, -1L), false)

  // Content revision: read/append keep rev; edit/reaction/recall/hard_delete strictly increment.
  assert_eq(@core.content_revision_advance(5L, 0), 5L)
  assert_eq(@core.content_revision_advance(5L, 1), 5L)
  assert_eq(@core.content_revision_advance(5L, 2), 6L)
  assert_eq(@core.content_revision_advance(5L, 3), 6L)
  assert_eq(@core.content_revision_advance(5L, 4), 6L)
  assert_eq(@core.content_revision_advance(5L, 5), 6L)
}

///|
test "device_and_page_policy: device login, setup intent, page publish, and workspace target gates" {
  // Waiting device request: missing/expired/wrong-code all return 404 (no oracle); approved returns 409.
  assert_eq(@core.device_waiting_request_status(false, false, true, true), 404)
  assert_eq(@core.device_waiting_request_status(true, true, true, true), 404)
  assert_eq(@core.device_waiting_request_status(true, false, false, true), 404)
  assert_eq(@core.device_waiting_request_status(true, false, true, false), 409)
  assert_eq(@core.device_waiting_request_status(true, false, true, true), 200)

  // Approve gate: declined/expired -> 410, wrong code -> 403, wrong owner -> 404, other approver -> 409.
  assert_eq(@core.device_approve_gate_status(false, false, true, true, false), 404)
  assert_eq(@core.device_approve_gate_status(true, true, true, true, false), 410)
  assert_eq(@core.device_approve_gate_status(true, false, false, true, false), 403)
  assert_eq(@core.device_approve_gate_status(true, false, true, false, false), 404)
  assert_eq(@core.device_approve_gate_status(true, false, true, true, true), 409)
  assert_eq(@core.device_approve_gate_status(true, false, true, true, false), 200)

  // Setup intent attach & phase derivation.
  assert_eq(@core.setup_intent_attach_status(false, false), 404)
  assert_eq(@core.setup_intent_attach_status(true, true), 409)
  assert_eq(@core.setup_intent_attach_status(true, false), 200)
  assert_eq(@core.setup_intent_phase_code(false, false, false, false), 0)
  assert_eq(@core.setup_intent_phase_code(false, false, true, false), 1)
  assert_eq(@core.setup_intent_phase_code(false, false, true, true), 2)
  assert_eq(@core.setup_intent_phase_code(true, false, true, true), 2)
  assert_eq(@core.setup_intent_phase_code(true, true, true, true), 3)

  // Page publication & workspace owned-dir gates.
  assert_eq(@core.page_publish_gate_status(false, true, true, true), 403)
  assert_eq(@core.page_publish_gate_status(true, false, true, true), 404)
  assert_eq(@core.page_publish_gate_status(true, true, true, false), 409)
  assert_eq(@core.page_publish_gate_status(true, true, true, true), 200)
  assert_eq(@core.page_publish_gate_status(true, true, false, false), 200)
  assert_eq(@core.workspace_launch_target_allowed(true), false)
  assert_eq(@core.workspace_launch_target_allowed(false), true)
}

///|
test "page_and_github_policy: page section edit and embedded github file read gates" {
  // Page section edit gate:
  // - empty sectionId (whole-page/intro) never requires a heading line, only requires section_found
  assert_eq(@core.page_section_edit_gate(false, false, true), 0)
  assert_eq(@core.page_section_edit_gate(false, false, false), 2)
  assert_eq(@core.page_section_edit_gate(false, true, true), 0)
  // - named sectionId requires heading line (1 = 400) before checking existence (2 = 404)
  assert_eq(@core.page_section_edit_gate(true, false, true), 1)
  assert_eq(@core.page_section_edit_gate(true, false, false), 1)
  assert_eq(@core.page_section_edit_gate(true, true, false), 2)
  assert_eq(@core.page_section_edit_gate(true, true, true), 0)

  // Embedded GitHub file read gate:
  // 1 = invalid_ref (400), 2 = not_referenced (404), 3 = connection_required (409), 0 = allow
  assert_eq(@core.page_github_file_read_gate(false, false, false), 1)
  assert_eq(@core.page_github_file_read_gate(false, true, true), 1)
  assert_eq(@core.page_github_file_read_gate(true, false, true), 2)
  assert_eq(@core.page_github_file_read_gate(true, false, false), 2)
  assert_eq(@core.page_github_file_read_gate(true, true, false), 3)
  assert_eq(@core.page_github_file_read_gate(true, true, true), 0)
}

///|
test "collaborator_reconcile: birthplace loop-freedom and zero double-launch" {
  // 1) Birthplace sync plan: loop-freedom (doc_edit -> 0), non-recursion (!notify && !post_commit), transient purity (interrupt -> 0).
  let p_reconfig = @core.collaborator_birthplace_sync_plan(0, 2, true, true)
  assert_eq(p_reconfig.rewrite_mode, 1)
  assert_eq(p_reconfig.run_post_commit, false)

  let p_stop = @core.collaborator_birthplace_sync_plan(0, 4, true, true)
  assert_eq(p_stop.rewrite_mode, 2)
  assert_eq(p_stop.run_post_commit, false)

  let p_reborn = @core.collaborator_birthplace_sync_plan(0, 6, true, true)
  assert_eq(p_reborn.rewrite_mode, 0)

  let p_bind = @core.collaborator_birthplace_sync_plan(0, 7, true, true)
  assert_eq(p_bind.rewrite_mode, 3)
  assert_eq(p_bind.run_post_commit, false)

  assert_eq(@core.collaborator_birthplace_sync_plan(1, 2, true, true).rewrite_mode, 0)
  assert_eq(@core.collaborator_birthplace_sync_plan(0, 5, true, true).rewrite_mode, 0)
  assert_eq(@core.collaborator_birthplace_sync_plan(0, 1, true, true).rewrite_mode, 0)
  assert_eq(@core.collaborator_birthplace_sync_plan(0, 2, false, true).rewrite_mode, 0)
  assert_eq(@core.collaborator_birthplace_sync_plan(0, 2, true, false).rewrite_mode, 0)

  // 2) Birthplace edit dispatch: mutual exclusion between reconcile and new launch.
  let e_reconfig = @core.collaborator_birthplace_edit_dispatch(true, true, false, false, true, false)
  assert_eq(e_reconfig.reconcile_action, 2)
  assert_eq(e_reconfig.allow_new_launch, false)

  let e_handoff = @core.collaborator_birthplace_edit_dispatch(true, true, false, true, true, false)
  assert_eq(e_handoff.reconcile_action, 3)
  assert_eq(e_handoff.allow_new_launch, false)

  let e_stop = @core.collaborator_birthplace_edit_dispatch(true, true, true, false, false, false)
  assert_eq(e_stop.reconcile_action, 4)
  assert_eq(e_stop.allow_new_launch, false)

  let e_prose = @core.collaborator_birthplace_edit_dispatch(true, true, false, false, false, false)
  assert_eq(e_prose.reconcile_action, 0)
  assert_eq(e_prose.allow_new_launch, false)

  let e_added = @core.collaborator_birthplace_edit_dispatch(true, false, false, false, false, true)
  assert_eq(e_added.reconcile_action, 0)
  assert_eq(e_added.allow_new_launch, true)

  let e_agent = @core.collaborator_birthplace_edit_dispatch(false, true, false, false, true, false)
  assert_eq(e_agent.reconcile_action, 0)
  assert_eq(e_agent.allow_new_launch, false)
}

///|
test "live_media_buffer & ime promotion gate: zero media disappearance and safe CJK handoff" {
  // Single-owner rendered copies across all 4 phases (0=Uploading, 1=UploadedLocal, 2=Committing, 3=HandedOff).
  assert_eq(@core.live_media_rendered_copies(0, true, false), 1)
  assert_eq(@core.live_media_rendered_copies(1, true, false), 1)
  assert_eq(@core.live_media_rendered_copies(2, true, false), 1)
  assert_eq(@core.live_media_rendered_copies(2, true, true), 1)
  assert_eq(@core.live_media_rendered_copies(3, true, true), 1)
  assert_eq(@core.live_media_rendered_copies(3, false, true), 1)
  assert_eq(@core.live_media_rendered_copies(3, false, false), 0)

  // Seamless commit retains buffer (phase 2) and forbids premature clear; explicit commit hands off (phase 3).
  assert_eq(@core.live_media_commit_start_phase(false), 2)
  assert_eq(@core.live_media_commit_start_phase(true), 3)
  assert_eq(@core.live_media_should_clear_editor_buffer(false, false), false)
  assert_eq(@core.live_media_should_clear_editor_buffer(false, true), true)
  assert_eq(@core.live_media_should_clear_editor_buffer(true, false), true)

  // Blob URL revocation is strictly forbidden while editor or media store retains it.
  assert_eq(@core.live_media_can_revoke_local_url(true, false), false)
  assert_eq(@core.live_media_can_revoke_local_url(false, true), false)
  assert_eq(@core.live_media_can_revoke_local_url(true, true), false)
  assert_eq(@core.live_media_can_revoke_local_url(false, false), true)
}

///|
test "marked_channel_admission: tag-only body admission and fail-closed parser boundaries" {
  // LocalText (0), Status (1), InvalidMarker (2), UnclosedReply (3), EmptyReply (4),
  // ControlAction (5) are never admitted as Channel body, regardless of bare char count.
  for event_kind in 0..<6 {
    assert_eq(
      @core.marked_channel_body_admitted(event_kind, false, true, true, true, false, 90),
      false,
    )
    assert_eq(
      @core.marked_channel_body_admitted(event_kind, false, true, true, true, false, 5000),
      false,
    )
  }
  // Only ClosedBodyReply (6) with closed + valid target + non-empty + non-control + non-page-cowrite.
  assert_eq(@core.marked_channel_body_admitted(6, false, true, true, true, false, 0), true)
  assert_eq(@core.marked_channel_body_admitted(6, true, true, true, true, false, 0), false)
  assert_eq(@core.marked_channel_body_admitted(6, false, false, true, true, false, 0), false)
  assert_eq(@core.marked_channel_body_admitted(6, false, true, false, true, false, 0), false)
  assert_eq(@core.marked_channel_body_admitted(6, false, true, true, false, false, 0), false)
  assert_eq(@core.marked_channel_body_admitted(6, false, true, true, true, true, 0), false)

  // Live preview streams only local non-patch, non-control Doc/Say bodies outside page co-write.
  assert_eq(@core.marked_live_preview_admitted(0, true, false, false, false), false)
  assert_eq(@core.marked_live_preview_admitted(1, true, false, false, false), true)
  assert_eq(@core.marked_live_preview_admitted(2, true, false, false, false), true)
  assert_eq(@core.marked_live_preview_admitted(1, true, true, false, false), false)
  assert_eq(@core.marked_live_preview_admitted(1, true, false, true, false), false)
  assert_eq(@core.marked_live_preview_admitted(1, false, false, false, false), false)
  assert_eq(@core.marked_live_preview_admitted(1, true, false, false, true), false)
  assert_eq(@core.marked_live_preview_admitted(3, true, false, false, false), false)
  assert_eq(@core.marked_live_preview_admitted(4, true, false, false, false), false)

  // Backticks inside Status (3) never enter code mode; every non-newline boundary resets code to 0.
  assert_eq(@core.marked_parser_code_after_fence_char(3, 0, true, 1, false, 0, true), 0)
  assert_eq(@core.marked_parser_code_after_fence_char(3, 0, true, 3, true, 0, true), 0)
  assert_eq(@core.marked_parser_code_after_fence_char(0, 0, true, 1, false, 0, true), 1)
  assert_eq(@core.marked_parser_code_after_fence_char(0, 0, true, 3, true, 0, true), 2)
  for b in 0..<6 {
    assert_eq(@core.marked_parser_boundary_next_code(0, 1, b), 0)
    assert_eq(@core.marked_parser_boundary_next_code(0, 2, b), 0)
    assert_eq(@core.marked_parser_boundary_next_code(1, 2, b), 0)
  }
  assert_eq(@core.marked_parser_boundary_next_code(0, 1, 6), 0)
  assert_eq(@core.marked_parser_boundary_next_code(1, 2, 6), 2)

  // Boundary outcomes: never commit a body; unclosed Doc/Say aborts at tool/thinking/turn boundaries;
  // InvalidDoc closes on every boundary including UnquotedOpener (4); Status always flushes cursor-only.
  assert_eq(@core.marked_parser_boundary_outcome(0, 0), 0)
  assert_eq(@core.marked_parser_boundary_outcome(0, 2), 0)
  assert_eq(@core.marked_parser_boundary_outcome(1, 0), 2)
  assert_eq(@core.marked_parser_boundary_outcome(1, 1), 2)
  assert_eq(@core.marked_parser_boundary_outcome(1, 2), 2)
  assert_eq(@core.marked_parser_boundary_outcome(1, 3), 2)
  assert_eq(@core.marked_parser_boundary_outcome(1, 4), 0)
  assert_eq(@core.marked_parser_boundary_outcome(3, 0), 1)
  assert_eq(@core.marked_parser_boundary_outcome(3, 4), 1)
  assert_eq(@core.marked_parser_boundary_outcome(4, 0), 3)
  assert_eq(@core.marked_parser_boundary_outcome(4, 4), 3)
  assert_eq(@core.marked_parser_boundary_next_active(1, 0), 0)
  assert_eq(@core.marked_parser_boundary_next_active(1, 4), 1)
  assert_eq(@core.marked_parser_boundary_next_active(4, 4), 0)

  // Patch containment and universal turn-end bare-text rejection.
  assert_eq(@core.marked_patch_body_admitted(true, false, true), false)
  assert_eq(@core.marked_patch_body_admitted(true, true, true), true)
  assert_eq(@core.marked_patch_body_admitted(true, true, false), false)
  for outcome in 0..<4 {
    assert_eq(@core.marked_turn_end_bare_flush_admitted(outcome, 90, true), false)
    assert_eq(@core.marked_turn_end_bare_flush_admitted(outcome, 0, false), false)
  }
}

///|
test "text_scan: O(n) collaborator fence parser, state step, horizontal ws, and norn card scanners" {
  // 1) Opening backtick fence with leading spaces and trimmed info string: "  ``` collaborators "
  let open_codes : FixedArray[Int] = [
    0x20, 0x20, 0x60, 0x60, 0x60, 0x20, 0x63, 0x6F, 0x6C, 0x20,
  ]
  let open_parse = @core.markdown_parse_fence_line(open_codes)
  assert_eq(open_parse.kind, 1)
  assert_eq(open_parse.marker_len, 3)
  assert_eq(open_parse.info_start, 6)
  assert_eq(open_parse.info_end, 9)
  assert_eq(open_parse.is_close_only, false)

  // Backtick fence whose info string contains another backtick is rejected.
  let bad_bt : FixedArray[Int] = [0x60, 0x60, 0x60, 0x61, 0x60]
  assert_eq(@core.markdown_parse_fence_line(bad_bt).kind, 0)

  // Closing fence line: "````  "
  let close_codes : FixedArray[Int] = [0x60, 0x60, 0x60, 0x60, 0x20, 0x09]
  let close_parse = @core.markdown_parse_fence_line(close_codes)
  assert_eq(close_parse.kind, 1)
  assert_eq(close_parse.marker_len, 4)
  assert_eq(close_parse.is_close_only, true)

  // Fence state transitions: open -> ignore shorter/different close -> emit span on valid close.
  let s1 = @core.collaborator_fence_step(0, 0, -1, 2, 1, 4, false, true)
  assert_eq(s1.next_open_kind, 1)
  assert_eq(s1.next_open_len, 4)
  assert_eq(s1.next_active_start, 2)
  assert_eq(s1.emitted_span, false)

  let s2 = @core.collaborator_fence_step(1, 4, 2, 3, 1, 3, true, false)
  assert_eq(s2.next_open_kind, 1)
  assert_eq(s2.emitted_span, false)

  let s3 = @core.collaborator_fence_step(1, 4, 2, 4, 1, 4, true, false)
  assert_eq(s3.next_open_kind, 0)
  assert_eq(s3.emitted_span, true)
  assert_eq(s3.span_start, 2)
  assert_eq(s3.span_end, 4)

  // Non-collaborator fence never emits a span when closed.
  let non_collab = @core.collaborator_fence_step(1, 3, -1, 5, 1, 3, true, false)
  assert_eq(non_collab.next_open_kind, 0)
  assert_eq(non_collab.emitted_span, false)

  // 2) Horizontal whitespace bounds preserve newlines, trim tabs and Unicode Zs (0x3000).
  let hws : FixedArray[Int] = [0x0009, 0x3000, 0x0041, 0x000A, 0x0020]
  let bounds = @core.trim_horizontal_ws_bounds(hws)
  assert_eq(bounds.span_start, 2)
  assert_eq(bounds.span_end, 4)

  // 3) Trailing [推荐] and (Recommended) detection + preceding whitespace trim.
  let rec_cjk : FixedArray[Int] = [0x0041, 0x0020, 0x0009, 0x005B, 0x63A8, 0x8350, 0x005D]
  let m1 = @core.norn_strip_trailing_recommended_end(rec_cjk)
  assert_eq(m1.matched, true)
  assert_eq(m1.trimmed_end, 1)

  let no_rec : FixedArray[Int] = [0x0009, 0x0009, 0x0078]
  let m2 = @core.norn_strip_trailing_recommended_end(no_rec)
  assert_eq(m2.matched, false)
  assert_eq(m2.trimmed_end, 3)

  // 4) Norn answer token splitting with CJK comma and ideographic comma.
  let ans : FixedArray[Int] = [0x0020, 0x0041, 0x0020, 0xFF0C, 0x0009, 0x0042, 0x3001, 0x0043]
  let t1 = @core.norn_split_next_token(ans, 0, true, true)
  assert_eq(t1.found, true)
  assert_eq(t1.token_start, 1)
  assert_eq(t1.token_end, 2)
  let t2 = @core.norn_split_next_token(ans, t1.next_index, true, true)
  assert_eq(t2.found, true)
  assert_eq(t2.token_start, 5)
  assert_eq(t2.token_end, 6)
  let t3 = @core.norn_split_next_token(ans, t2.next_index, true, true)
  assert_eq(t3.found, true)
  assert_eq(t3.token_start, 7)
  assert_eq(t3.token_end, 8)
  let t4 = @core.norn_split_next_token(ans, t3.next_index, true, true)
  assert_eq(t4.found, false)

  // 5) Trailing field prefix word, incomplete handoff, and condition summon prefix (#135-#137).
  let fw_ok : FixedArray[Int] = [0x0009, 0x006D, 0x006F] // "\tmo"
  let fw = @core.scan_trailing_field_prefix_word(fw_ok)
  assert_eq(fw.span_start, 1)
  assert_eq(fw.span_end, 3)
  let fw_bad : FixedArray[Int] = [0x0009, 0x006D, 0x0021] // "\tm!"
  assert_eq(@core.scan_trailing_field_prefix_word(fw_bad).span_end, 0)

  // "@a:1:handoff:@" -> true; "@a:1:handoff:x" -> false
  let ho_ok : FixedArray[Int] = [
    0x40, 0x61, 0x3A, 0x31, 0x3A, 0x68, 0x61, 0x6E, 0x64, 0x6F, 0x66, 0x66, 0x3A, 0x40,
  ]
  assert_eq(@core.has_trailing_handoff_incomplete(ho_ok), true)
  let ho_bad : FixedArray[Int] = [
    0x40, 0x61, 0x3A, 0x31, 0x3A, 0x68, 0x61, 0x6E, 0x64, 0x6F, 0x66, 0x66, 0x3A, 0x78,
  ]
  assert_eq(@core.has_trailing_handoff_incomplete(ho_bad), false)

  // '@pwd:"a""b' -> field "pwd" [1..4]; '@pwd:""' -> closed quote, no match
  let cond_open : FixedArray[Int] = [
    0x40, 0x70, 0x77, 0x64, 0x3A, 0x22, 0x61, 0x22, 0x22, 0x62,
  ]
  let cf = @core.find_trailing_condition_summon_field(cond_open)
  assert_eq(cf.span_start, 1)
  assert_eq(cf.span_end, 4)
  let cond_closed : FixedArray[Int] = [0x40, 0x70, 0x77, 0x64, 0x3A, 0x22, 0x22]
  assert_eq(@core.find_trailing_condition_summon_field(cond_closed).span_end, 0)

  // 6) Stopped collaborator comment parser (#138): "  # stopped @a:1  "
  let stopped_ok : FixedArray[Int] = [
    0x20, 0x20, 0x23, 0x20, 0x73, 0x74, 0x6F, 0x70, 0x70, 0x65, 0x64, 0x20, 0x40, 0x61, 0x3A, 0x31, 0x20,
  ]
  let sc = @core.parse_stopped_collaborator_comment(stopped_ok)
  assert_eq(sc.matched, true)
  assert_eq(sc.indent_end, 2)
  assert_eq(sc.body_start, 12)
  assert_eq(sc.body_end, 16)
  // Missing target after '@': "# stopped @" -> false
  let stopped_bad : FixedArray[Int] = [
    0x23, 0x20, 0x73, 0x74, 0x6F, 0x70, 0x70, 0x65, 0x64, 0x20, 0x40,
  ]
  assert_eq(@core.parse_stopped_collaborator_comment(stopped_bad).matched, false)

  // 7) Markdown image/link bracket scanner (#124/#139): "a![x](u)b"
  let img_ok : FixedArray[Int] = [0x61, 0x21, 0x5B, 0x78, 0x5D, 0x28, 0x75, 0x29, 0x62]
  let im = @core.markdown_next_bracket_target(img_ok, 0, true, true)
  assert_eq(im.found, true)
  assert_eq(im.span_start, 1)
  assert_eq(im.label_start, 3)
  assert_eq(im.label_end, 4)
  assert_eq(im.span_end, 8)
  // Empty URL "![]()" is skipped
  let img_empty : FixedArray[Int] = [0x21, 0x5B, 0x5D, 0x28, 0x29]
  assert_eq(@core.markdown_next_bracket_target(img_empty, 0, true, true).found, false)

  // 8) Single-line `norn ... run` word scanner
  let nr_ok : FixedArray[Int] = [0x6E, 0x6F, 0x72, 0x6E, 0x20, 0x72, 0x75, 0x6E] // "norn run"
  assert_eq(@core.has_norn_run_line(nr_ok), true)
  let nr_split : FixedArray[Int] = [0x6E, 0x6F, 0x72, 0x6E, 0x0A, 0x72, 0x75, 0x6E] // "norn\nrun"
  assert_eq(@core.has_norn_run_line(nr_split), false)

  // 9) Trailing incomplete triggers & trailing JS whitespace index
  let trig_at : FixedArray[Int] = [0x68, 0x69, 0x20, 0x40, 0x63] // "hi @c"
  assert_eq(@core.has_trailing_incomplete_trigger(trig_at), true)
  let trig_mail : FixedArray[Int] = [0x61, 0x40, 0x62] // "a@b"
  assert_eq(@core.has_trailing_incomplete_trigger(trig_mail), false)
  let trig_hash : FixedArray[Int] = [0x68, 0x69, 0x20, 0x23] // "hi #"
  assert_eq(@core.has_trailing_incomplete_trigger(trig_hash), true)
  let trig_slash : FixedArray[Int] = [0x61, 0x0A, 0x20, 0x2F] // "a\n /"
  assert_eq(@core.has_trailing_incomplete_trigger(trig_slash), true)
  let ws_tail : FixedArray[Int] = [0x61, 0x20, 0x0A, 0x09] // "a \n\t"
  assert_eq(@core.trim_js_ws_end_index(ws_tail), 1)
  assert_eq(@core.trim_trailing_class_end_index(ws_tail, 1), 3) // stops at '\n'
  let lf_tail : FixedArray[Int] = [0x61, 0x20, 0x0A, 0x0A] // "a \n\n"
  assert_eq(@core.trim_trailing_class_end_index(lf_tail, 2), 2) // strips trailing '\n's
  let hyphens : FixedArray[Int] = [0x2D, 0x2D, 0x61, 0x2D, 0x62, 0x2D] // "--a-b-"
  let hb = @core.trim_outer_code_bounds(hyphens, 0x2D)
  assert_eq(hb.span_start, 2)
  assert_eq(hb.span_end, 5)
  let only_hyphens : FixedArray[Int] = [0x2D, 0x2D]
  let oh = @core.trim_outer_code_bounds(only_hyphens, 0x2D)
  assert_eq(oh.span_start, 2)
  assert_eq(oh.span_end, 2)
  let slashes : FixedArray[Int] = [0x61, 0x2F, 0x5C, 0x2F] // "a/\/"
  assert_eq(@core.trim_trailing_codes_end_index(slashes, 0x2F, 0x5C), 1)
}

///|
test "channel_edit_layout: zero-collapse surface, chrome conservation, tail preservation, and CSS cascade" {
  // Never collapses to a loading stub while chunk is loading, and locks streaming blocks in Read unless already editing.
  assert_eq(@core.channel_edit_stream_surface_mode(false, false, false, false, false, false), 0)
  assert_eq(@core.channel_edit_stream_surface_mode(true, false, false, false, false, false), 0)
  assert_eq(@core.channel_edit_stream_surface_mode(true, true, true, false, false, false), 0)
  assert_eq(@core.channel_edit_stream_surface_mode(true, true, true, false, false, true), 0)
  assert_eq(@core.channel_edit_stream_surface_mode(true, true, false, true, false, false), 0)
  assert_eq(@core.channel_edit_stream_surface_mode(true, true, false, false, true, false), 0)
  assert_eq(@core.channel_edit_stream_surface_mode(true, true, false, true, false, true), 1)
  assert_eq(@core.channel_edit_stream_surface_mode(true, true, false, false, false, false), 1)
  // Edit-entry seed plan refuses active streams and seeds persisted overlays cleanly.
  assert_eq(@core.channel_edit_seed_plan(true, false, false, true, false, true), 0)
  assert_eq(@core.channel_edit_seed_plan(false, true, false, false, true, true), 0)
  assert_eq(@core.channel_edit_seed_plan(false, false, true, true, false, true), 0)
  assert_eq(@core.channel_edit_seed_plan(false, false, false, true, false, true), 2)
  assert_eq(@core.channel_edit_seed_plan(false, false, false, false, true, true), 3)
  assert_eq(@core.channel_edit_seed_plan(false, false, false, true, false, false), 1)

  // Every row sibling slot has identical visibility across read and edit modes.
  assert_eq(@core.channel_edit_row_slot_visible(0, true, false, true), true)
  assert_eq(@core.channel_edit_row_slot_visible(0, false, false, true), true)
  assert_eq(@core.channel_edit_row_slot_visible(5, true, false, true), false)
  assert_eq(@core.channel_edit_row_slot_visible(5, false, false, true), false)
  assert_eq(@core.channel_edit_row_slot_visible(5, true, true, true), true)
  assert_eq(@core.channel_edit_row_chrome_delta(false, true, 21, true, 28, true, 24, true, 32, true, 28, true, 30), 0)

  // Inline block edit never unmounts an open tail draft slot.
  assert_eq(@core.channel_edit_tail_slot_open(true, true, false, false, true, false), true)
  assert_eq(@core.channel_edit_tail_slot_open(true, true, false, false, false, true), false)
  assert_eq(@core.channel_edit_tail_height_delta(true, true, false, false, false, 58), 0)

  // Focus scroll prevention, image mode, inline code refs, mention hints.
  assert_eq(@core.channel_edit_focus_prevent_scroll(true, false), true)
  assert_eq(@core.channel_edit_focus_prevent_scroll(false, true), true)
  assert_eq(@core.channel_edit_focus_prevent_scroll(false, false), false)
  assert_eq(@core.channel_edit_image_layout_mode(false), 0)
  assert_eq(@core.channel_edit_image_layout_mode(true), 1)
  assert_eq(@core.channel_edit_media_frame_mode(false, false, false), 0)
  assert_eq(@core.channel_edit_media_frame_mode(true, false, true), 0)
  assert_eq(@core.channel_edit_media_frame_mode(false, true, false), 1)
  assert_eq(@core.channel_edit_media_frame_mode(true, true, false), 1)
  assert_eq(@core.channel_edit_media_frame_mode(false, true, true), 2)
  assert_eq(@core.channel_edit_media_frame_mode(true, true, true), 2)
  assert_eq(@core.channel_edit_media_surface_state(false, true, true, true, false), 0)
  assert_eq(@core.channel_edit_media_surface_state(true, true, true, false, true), 1)
  assert_eq(@core.channel_edit_media_surface_state(false, true, true, false, false), 2)
  assert_eq(@core.channel_edit_media_surface_state(true, true, true, false, false), 2)
  assert_eq(@core.channel_edit_media_surface_state(false, true, false, false, false), 3)
  assert_eq(@core.channel_edit_media_surface_state(true, true, false, false, false), 3)
  assert_eq(@core.channel_edit_media_surface_state(true, false, false, false, false), 4)
  assert_eq(@core.channel_edit_media_parity_delta(true, true, false, false), 0)
  assert_eq(@core.channel_edit_media_parity_delta(true, false, false, true), 0)
  assert_eq(@core.channel_edit_media_parity_delta(false, false, false, false), 0)
  assert_eq(@core.channel_edit_inline_code_ref_promoted(true, false, false), true)
  assert_eq(@core.channel_edit_inline_code_ref_promoted(true, false, true), false)
  assert_eq(@core.channel_edit_inline_code_ref_promoted(true, true, false), false)

  // Long code blocks (>26 lines) collapse identically across Read and Edit unless traced, expanded, or caret-focused.
  assert_eq(@core.channel_edit_code_block_collapsed(34, 26, false, false, false), true)
  assert_eq(@core.channel_edit_code_block_collapsed(26, 26, false, false, false), false)
  assert_eq(@core.channel_edit_code_block_collapsed(34, 26, true, false, false), false)
  assert_eq(@core.channel_edit_code_block_collapsed(34, 26, false, true, false), false)
  assert_eq(@core.channel_edit_code_block_collapsed(34, 26, false, false, true), false)

  // CSS Cascade Level 5: unlayered beats @layer utilities; @layer utilities beats @layer base; !important reverses layer order.
  assert_true(@core.css_cascade_priority(4, false, 101, 1) > @core.css_cascade_priority(3, false, 300, 999))
  assert_true(@core.css_cascade_priority(3, true, 100, 1) > @core.css_cascade_priority(4, true, 999, 999))
  assert_eq(@core.css_edit_override_beats_prosemirror(101, 100, 301, 200), true)
  assert_eq(@core.css_utilities_beat_base_prosemirror(9999, 9999, 0, 0), true)
}

///|
test "table_scroll_and_cursor: scroll bounds, caret reveal idempotence, short cells, and cursor horizontal clip" {
  // 1) Horizontal scrollport bounds & clamp
  assert_eq(@core.table_max_scroll_left_x10(7600, 7600), 0)
  assert_eq(@core.table_max_scroll_left_x10(9400, 7600), 1800)
  assert_eq(@core.table_clamp_scroll_left_x10(-50, 9400, 7600), 0)
  assert_eq(@core.table_clamp_scroll_left_x10(1200, 9400, 7600), 1200)
  assert_eq(@core.table_clamp_scroll_left_x10(2500, 9400, 7600), 1800)
  assert_eq(@core.table_can_scroll_horizontally_x10(7610, 7600, 10), false)
  assert_eq(@core.table_can_scroll_horizontally_x10(7611, 7600, 10), true)

  // 2) Caret reveal stays idempotent when caret is visible, reveals off-left/off-right carets
  assert_eq(@core.table_reveal_caret_scroll_x10(600, 7600, 9400, 1000, 1020, 240), 600)
  assert_eq(@core.table_reveal_caret_scroll_x10(1200, 7600, 9400, 900, 920, 240), 660)
  assert_eq(@core.table_reveal_caret_scroll_x10(0, 7600, 9400, 8200, 8220, 240), 860)
  assert_eq(@core.table_reveal_caret_scroll_x10(500, 7600, 7600, 100, 120, 240), 0)

  // 3) Editable wrapper omits tabIndex (-1); read-only wrapper keeps tabIndex=0
  assert_eq(@core.table_scroll_wrapper_tabindex(true), -1)
  assert_eq(@core.table_scroll_wrapper_tabindex(false), 0)

  // 4) Short cell classifier: CJK/Hangul counts 2, ASCII counts 1, trims outer whitespace
  assert_eq(@core.table_cell_char_width(0x41), 1)
  assert_eq(@core.table_cell_char_width(0x4E2D), 2) // '中'
  assert_eq(@core.table_cell_char_width(0xAC00), 2) // '가' (first Hangul syllable)
  let hangul_over_14 : FixedArray[Int] = [
    0xAC00, 0xB098, 0xB2E4, 0xB77C, 0xB9C8, 0xBC14, 0xC0AC, 0x61, // "가나다라마바사a" -> 7*2 + 1 = 15 > 14
  ]
  assert_eq(@core.table_cell_is_short_codes(hangul_over_14, 14), false)
  let short_cjk : FixedArray[Int] = [0x20, 0x31, 0x30, 0x2F, 0x32, 0x38, 0x20, 0x4E09, 0x20] // " 10/28 三 " -> 8 <= 14
  assert_eq(@core.table_cell_is_short_codes(short_cjk, 14), true)
  // Exact inclusive boundary: 7 CJK chars = width 14 == max_width (14) MUST stay short (true).
  let exact_14_cjk : FixedArray[Int] = [
    0x4E00, 0x4E8C, 0x4E09, 0x56DB, 0x4E94, 0x516D, 0x4E03, // 7 CJK chars = 14 == 14
  ]
  assert_eq(@core.table_cell_is_short_codes(exact_14_cjk, 14), true)
  assert_eq(@core.table_cell_is_short_codes(exact_14_cjk, 13), false)
  let long_cjk : FixedArray[Int] = [
    0x4E00, 0x4E8C, 0x4E09, 0x56DB, 0x4E94, 0x516D, 0x4E03, 0x516B, // 8 CJK chars = 16 > 14
  ]
  assert_eq(@core.table_cell_is_short_codes(long_cjk, 14), false)
  // Valid UTF-16 surrogate pair at exact low-surrogate lower bound (0xD83D 0xDC00 = "🐀")
  // consumes 2 code units and contributes width 1: "一二三四五六a🐀" = 6*2 + 1 + 1 = 14.
  let surrogate_exact_14 : FixedArray[Int] = [
    0x4E00, 0x4E8C, 0x4E09, 0x56DB, 0x4E94, 0x516D, 0x61, 0xD83D, 0xDC00,
  ]
  assert_eq(@core.table_cell_is_short_codes(surrogate_exact_14, 13), false)
  assert_eq(@core.table_cell_is_short_codes(surrogate_exact_14, 14), true)
  assert_eq(@core.table_cell_is_short_codes(surrogate_exact_14, 15), true)
  // Leading & trailing U+2000 (EN QUAD) are trimmed while interior U+2000 is preserved as width 1.
  let en_quad_outer_14 : FixedArray[Int] = [
    0x2000, 0x4E00, 0x4E8C, 0x4E09, 0x56DB, 0x4E94, 0x516D, 0x4E03, 0x2000,
  ]
  assert_eq(@core.table_cell_is_short_codes(en_quad_outer_14, 13), false)
  assert_eq(@core.table_cell_is_short_codes(en_quad_outer_14, 14), true)
  assert_eq(@core.table_cell_is_short_codes(en_quad_outer_14, 15), true)
  let en_quad_inner_15 : FixedArray[Int] = [
    0x4E00, 0x4E8C, 0x4E09, 0x56DB, 0x4E94, 0x516D, 0x2000, 0x4E03,
  ]
  assert_eq(@core.table_cell_is_short_codes(en_quad_inner_15, 14), false)
  assert_eq(@core.table_cell_is_short_codes(en_quad_inner_15, 15), true)

  // 5) Local cursor layout parity + horizontal scrollport clipping
  assert_eq(@core.local_cursor_should_show(true, true), true)
  assert_eq(@core.local_cursor_should_show(false, true), false)
  assert_eq(@core.local_cursor_use_custom_caret(true, true, false, true), true)
  assert_eq(@core.local_cursor_use_custom_caret(true, true, true, true), false)

  // Floating placement (28px line) at caretLeft=180 (x4=720), top=32 (x2=64), height=22 (x2=44)
  let floating = @core.local_cursor_layout_x2(720, 64, 44, 1360, 172, 56, 240, false, 0, 0)
  assert_eq(floating.visible, true)
  assert_eq(floating.placement, 1)
  assert_eq(floating.bar_left_x2, 358)
  assert_eq(floating.pill_left_x2, 371)
  assert_eq(floating.pill_top_x2, 34)

  let at_top = @core.local_cursor_layout_x2(8, 4, 24, 160, 0, 40, 4, false, 0, 0)
  assert_eq(at_top.placement, 2)
  assert_eq(at_top.pill_top_x2, 42)

  // Caret scrolled past right edge of table scrollport [0..760] (x2: 0..1520) hides cursor
  let clipped_right = @core.local_cursor_layout_x2(3200, 64, 44, 1520, 172, 56, 240, true, 0, 1520)
  assert_eq(clipped_right.visible, false)

  // Caret scrolled past left edge of table scrollport hides cursor
  let clipped_left = @core.local_cursor_layout_x2(-40, 64, 44, 1520, 172, 56, 240, true, 0, 1520)
  assert_eq(clipped_left.visible, false)

  // Caret near right edge of table scrollport lifts above and clamps pill inside scrollport
  let near_edge = @core.local_cursor_layout_x2(2880, 96, 44, 1600, 192, 56, 160, true, 0, 1520)
  assert_eq(near_edge.visible, true)
  assert_eq(near_edge.placement, 1)
  assert_eq(near_edge.pill_left_x2, 1328)
}

///|
test "quota_retry_machine_startup_failure_and_norn_request_policy" {
  // QR1-QR2: cancelled cannot be reopened by stale wait; offered -> waiting schedules.
  let stale = @core.quota_retry_decide_choice(4, 0)
  assert_eq(stale.next_state, 4)
  assert_eq(stale.http_status, 409)
  assert_eq(stale.schedule_check, false)
  let opted = @core.quota_retry_decide_choice(0, 0)
  assert_eq(opted.next_state, 1)
  assert_eq(opted.http_status, 202)
  assert_eq(opted.schedule_check, true)
  let check = @core.quota_retry_decide_choice(1, 2)
  assert_eq(check.schedule_check, true)
  assert_eq(@core.quota_retry_decide_choice(2, 2).http_status, 409)
  // QR3: expired hold alone never becomes ready.
  let expired_hold = @core.quota_retry_evaluate_readiness(false, false, true, true, true)
  assert_eq(expired_hold.ready, false)
  assert_eq(expired_hold.doorbell, false)
  let confirmed = @core.quota_retry_evaluate_readiness(true, true, false, true, false)
  assert_eq(confirmed.ready, true)
  assert_eq(confirmed.doorbell, true)
  // QR4-QR5: model-scoped alt model emits no handoff; sleeping handoff stops source first.
  let model_route = @core.quota_recovery_route(true, true, true, false)
  assert_eq(model_route.route_code, 0)
  assert_eq(model_route.emit_handoff, false)
  let sleeping_route = @core.quota_recovery_route(false, false, true, true)
  assert_eq(sleeping_route.route_code, 1)
  assert_eq(sleeping_route.stop_source_first, true)
  assert_eq(sleeping_route.allow_source_wake, false)
  // SF1-SF3: summoned chip placement, wake_failed fence, connected-agent immunity.
  let chip = @core.startup_notice_plan(true, true)
  assert_eq(chip.target, 1)
  assert_eq(chip.dedupe_scope, 1)
  assert_eq(chip.post_channel_message, false)
  let wake = @core.startup_failure_wake_gate(true, 1)
  assert_eq(wake.next_rest_state, 3)
  assert_eq(wake.allow_auto_wake, false)
  let connected = @core.unanswered_start_verdict(5, true)
  assert_eq(connected.verdict, 0)
  assert_eq(connected.emit_notice, false)
  let silent = @core.unanswered_start_verdict(3, false)
  assert_eq(silent.verdict, 2)
  assert_eq(silent.emit_notice, true)
  // NR1-NR4: authority partition, choose options, multi-block, broke handoff.
  let wrong_kind = @core.norn_answer_gate(true, false, true, 0)
  assert_eq(wrong_kind.admitted, false)
  assert_eq(wrong_kind.http_status, 403)
  let ok_run = @core.norn_answer_gate(true, true, true, 0)
  assert_eq(ok_run.admitted, true)
  assert_eq(ok_run.http_status, 200)
  assert_eq(@core.norn_question_ask_gate(2, 1), false)
  assert_eq(@core.norn_question_ask_gate(2, 2), true)
  let partial = @core.norn_multi_block_partition(2, 1)
  assert_eq(partial.started, 1)
  assert_eq(partial.outcome, 1)
  assert_eq(@core.norn_broke_handoff_gate(0, true), 0)
  assert_eq(@core.norn_broke_handoff_gate(0, false), 1)
  assert_eq(@core.norn_broke_handoff_gate(1, false), 0)
  // DL1-DL6: stop-fence supremacy, recoverable spawn retry, owner-delete permanence, session continuity.
  let late_ok = @core.daemon_spawn_outcome(true, false, true, false)
  assert_eq(late_ok.run_status, 0)
  assert_eq(late_ok.launch_state, 0)
  let rec = @core.daemon_spawn_outcome(false, true, false, false)
  assert_eq(rec.run_status, 0)
  assert_eq(rec.launch_state, 1)
  let hard = @core.daemon_spawn_outcome(false, false, false, false)
  assert_eq(hard.run_status, 2)
  assert_eq(hard.launch_state, 2)
  let del = @core.instance_deletion_fence(true, true)
  assert_eq(del.allow_reborn, false)
  assert_eq(del.access_allowed, false)
  assert_eq(del.process_may_still_run, true)
  assert_eq(@core.reborn_reuse_session_key(false, true, true), true)
  assert_eq(@core.reborn_reuse_session_key(true, true, true), false)
  // TM1-TM4: tombstone streaming fence, non-prose escalation, and cross-author revision durability.
  let tm_stream = @core.tombstone_mutation_gate(false, true, true, true, false)
  assert_eq(tm_stream.verdict, 2)
  assert_eq(tm_stream.record_block_revision, true)
  let tm_agent_card = @core.tombstone_mutation_gate(false, false, false, false, false)
  assert_eq(tm_agent_card.verdict, 3)
  let tm_user_card = @core.tombstone_mutation_gate(false, false, false, true, false)
  assert_eq(tm_user_card.verdict, 1)
  assert_eq(tm_user_card.record_block_revision, true)
  // CS1-CS4: cross-Space grant expiry, revoke fence, and no scope widening.
  assert_eq(@core.cross_space_grant_effective_status(1, true), 4)
  assert_eq(@core.cross_space_grant_effective_status(2, true), 2)
  let cs_widen = @core.cross_space_grant_decide(0, 0, false, true)
  assert_eq(cs_widen.outcome, 4)
  let cs_narrow = @core.cross_space_grant_decide(0, 0, false, false)
  assert_eq(cs_narrow.outcome, 1)
  assert_eq(cs_narrow.next_status, 1)
  let cs_revoke = @core.cross_space_grant_decide(1, 2, true, false)
  assert_eq(cs_revoke.outcome, 1)
  assert_eq(cs_revoke.next_status, 3)

  // Blockless continuous-document coordinate & cross-chunk patch invariants.
  let span_ok = @core.channel_doc_clamp_char_span(20, 4, 12)
  assert_eq(span_ok.span_start, 4)
  assert_eq(span_ok.span_end, 12)
  let span_clamped = @core.channel_doc_clamp_char_span(10, -3, 99)
  assert_eq(span_clamped.span_start, 0)
  assert_eq(span_clamped.span_end, 10)
  let span_inverted = @core.channel_doc_clamp_char_span(10, 7, 3)
  assert_eq(span_inverted.span_start, 7)
  assert_eq(span_inverted.span_end, 7)
  assert_eq(@core.channel_doc_local_offset(14, 10, 8), 4)
  assert_eq(@core.channel_doc_local_offset(5, 10, 8), 0)
  assert_eq(@core.channel_doc_local_offset(30, 10, 8), 8)

  // Three chunks: [0..10], [12..22], [24..34] with sep=2; patch [6..28) spans all 3.
  let s_single = @core.channel_doc_patch_chunk_slice(0, 10, 2, 7)
  assert_eq(s_single.role, 1)
  assert_eq(s_single.local_start, 2)
  assert_eq(s_single.local_end, 7)
  let s_first = @core.channel_doc_patch_chunk_slice(0, 10, 6, 28)
  assert_eq(s_first.role, 2)
  assert_eq(s_first.local_start, 6)
  assert_eq(s_first.local_end, 10)
  let s_mid = @core.channel_doc_patch_chunk_slice(12, 10, 6, 28)
  assert_eq(s_mid.role, 3)
  assert_eq(s_mid.local_start, 0)
  assert_eq(s_mid.local_end, 10)
  let s_last = @core.channel_doc_patch_chunk_slice(24, 10, 6, 28)
  assert_eq(s_last.role, 4)
  assert_eq(s_last.local_start, 0)
  assert_eq(s_last.local_end, 4)
  let s_untouched = @core.channel_doc_patch_chunk_slice(36, 10, 6, 28)
  assert_eq(s_untouched.role, 0)

  // Directed range, window-pinned token guard, and partition-invariant merge bounds.
  let dir_fwd = @core.channel_doc_directed_range(20, 3, 11)
  assert_eq(dir_fwd.range_start, 3)
  assert_eq(dir_fwd.range_end, 11)
  assert_eq(dir_fwd.is_backwards, false)
  let dir_bwd = @core.channel_doc_directed_range(20, 15, 4)
  assert_eq(dir_bwd.range_start, 4)
  assert_eq(dir_bwd.range_end, 15)
  assert_eq(dir_bwd.is_backwards, true)
  let dir_clamp = @core.channel_doc_directed_range(10, -2, 25)
  assert_eq(dir_clamp.clamped_anchor, 0)
  assert_eq(dir_clamp.clamped_focus, 10)

  assert_eq(@core.channel_doc_window_token_matches(12, 12, 80, 80, true, true), 0)
  assert_eq(@core.channel_doc_window_token_matches(13, 12, 80, 80, true, true), 1)
  assert_eq(@core.channel_doc_window_token_matches(12, 12, 200, 80, true, true), 2)
  assert_eq(@core.channel_doc_window_token_matches(12, 12, 80, 80, false, true), 2)
  assert_eq(@core.channel_doc_window_token_matches(12, 12, 80, 80, true, false), 2)

  let m_keep = @core.channel_doc_merge_span_bounds(6, 0, 6, 1, 5, 1, false, false)
  assert_eq(m_keep.merged_len, 3)
  assert_eq(m_keep.expand_left, false)
  assert_eq(m_keep.expand_right, false)
  assert_eq(m_keep.next_total_chars, 3)
  let m_left = @core.channel_doc_merge_span_bounds(6, 4, 6, 4, 6, 0, true, false)
  assert_eq(m_left.merged_len, 0)
  assert_eq(m_left.expand_left, true)
  assert_eq(m_left.expand_right, false)
  assert_eq(m_left.next_total_chars, 4)
  let m_right = @core.channel_doc_merge_span_bounds(6, 0, 2, 0, 2, 0, false, true)
  assert_eq(m_right.merged_len, 0)
  assert_eq(m_right.expand_left, false)
  assert_eq(m_right.expand_right, true)
  assert_eq(m_right.next_total_chars, 4)
  let m_all = @core.channel_doc_merge_span_bounds(6, 0, 6, 0, 6, 0, false, false)
  assert_eq(m_all.merged_len, 0)
  assert_eq(m_all.expand_left, false)
  assert_eq(m_all.expand_right, false)
  assert_eq(m_all.next_total_chars, 0)
}

///|
test "default model boundary: authoritative isDefault always beats earlier parameterModel and multi-model backfill never lies" {
  // Authoritative isDefault at index 1 beats earlier parameterModel at index 0.
  assert_eq(@core.default_model_catalog_index(1, 0, 2, true), 1)
  assert_eq(@core.default_model_catalog_index(1, 0, 2, false), 1)
  // Missing isDefault: allowed fallback uses param_model_idx; disallowed yields -1.
  assert_eq(@core.default_model_catalog_index(-1, 0, 2, true), 0)
  assert_eq(@core.default_model_catalog_index(-1, 0, 2, false), -1)
  assert_eq(@core.default_model_catalog_index(-1, -1, 0, true), -1)

  // Explicit model tag never backfills.
  assert_eq(@core.default_model_backfill_source(true, true, false, true, true, 4, true), 0)
  // Written/preferred model always uses written source (1).
  assert_eq(@core.default_model_backfill_source(false, true, true, true, true, 4, true), 1)
  // Runtime default with authoritative isDefault uses authoritative_default (2).
  assert_eq(@core.default_model_backfill_source(false, true, false, true, true, 4, true), 2)
  // Multi-model harness without authoritative isDefault NEVER fabricates from parameterModel (0).
  assert_eq(@core.default_model_backfill_source(false, true, false, true, false, 4, true), 0)
  // Single-model / catalog-less harness may still surface parameterModel (3).
  assert_eq(@core.default_model_backfill_source(false, true, false, true, false, 1, true), 3)
  assert_eq(@core.default_model_backfill_source(false, true, false, true, false, 0, true), 3)
  // Without native model support, runtime default omits backfill (0).
  assert_eq(@core.default_model_backfill_source(false, true, false, false, true, 4, true), 0)
}

///|
test "comment anchor algebra: AST run projection, nearest occurrence, slot conservation, and Page comment lifecycle" {
  // 1. Exact 1:1 offset preservation on unescaped prose.
  let exact = @core.comment_ast_run_map_range(12L, 18L, 10L, 25L, 4L, 19L)
  assert_eq(exact.hit, true)
  assert_eq(exact.span_start, 6L)
  assert_eq(exact.span_end, 12L)

  // Extreme compression (100 raw chars -> 1 rendered char) NEVER collapses to empty.
  let compressed = @core.comment_ast_run_map_range(95L, 100L, 0L, 100L, 10L, 11L)
  assert_eq(compressed.hit, true)
  assert_eq(compressed.span_start, 10L)
  assert_eq(compressed.span_end, 11L)

  // Disjoint raw span cleanly misses.
  let miss = @core.comment_ast_run_map_range(0L, 5L, 10L, 20L, 0L, 10L)
  assert_eq(miss.hit, false)
  assert_eq(miss.span_start, 0L)
  assert_eq(miss.span_end, 0L)

  // 2. Nearest occurrence disambiguation with deterministic earlier tie-break.
  assert_eq(@core.comment_pick_nearest_occurrence(50, 10, 45), true)
  assert_eq(@core.comment_pick_nearest_occurrence(50, 45, 10), false)
  assert_eq(@core.comment_pick_nearest_occurrence(50, 60, 40), true)
  assert_eq(@core.comment_pick_nearest_occurrence(50, 40, 60), false)
  assert_eq(@core.comment_pick_nearest_occurrence(50, 40, 40), false)

  // 3. Slot conservation: valid textblock match stays inline; missing/invalid falls back to doc_end.
  let inline_slot = @core.comment_slot_placement_decision(true, 4, 12, true, 18, 40)
  assert_eq(inline_slot.mode, 1)
  assert_eq(inline_slot.widget_pos, 18)
  assert_eq(inline_slot.highlight_from, 4)
  assert_eq(inline_slot.highlight_to, 12)

  let fallback_slot = @core.comment_slot_placement_decision(false, 0, 0, false, 0, 40)
  assert_eq(fallback_slot.mode, 2)
  assert_eq(fallback_slot.widget_pos, 40)

  // 4. Page comment lifecycle: reply never creates Channel; only unpromoted promote creates Channel; edit gate enforced.
  let reply = @core.page_comment_transition(0, 0, false, true, false)
  assert_eq(reply.allowed, true)
  assert_eq(reply.next_status, 0)
  assert_eq(reply.creates_channel, false)

  let promote_new = @core.page_comment_transition(0, 1, false, false, false)
  assert_eq(promote_new.allowed, true)
  assert_eq(promote_new.creates_channel, true)

  let promote_existing = @core.page_comment_transition(0, 1, false, false, true)
  assert_eq(promote_existing.allowed, true)
  assert_eq(promote_existing.creates_channel, false)

  let viewer_resolve = @core.page_comment_transition(0, 2, false, false, false)
  assert_eq(viewer_resolve.allowed, false)
  assert_eq(viewer_resolve.next_status, 0)

  let direct_resolve = @core.page_comment_transition(0, 2, true, false, false)
  assert_eq(direct_resolve.allowed, true)
  assert_eq(direct_resolve.next_status, 2)
  assert_eq(direct_resolve.notifies_ai, false)
  assert_eq(direct_resolve.creates_channel, false)
  assert_eq(direct_resolve.stamps_resolved, true)

  let ai_resolve = @core.page_comment_transition(0, 2, true, true, false)
  assert_eq(ai_resolve.allowed, true)
  assert_eq(ai_resolve.next_status, 1)
  assert_eq(ai_resolve.notifies_ai, true)
  assert_eq(ai_resolve.creates_channel, false)
  assert_eq(ai_resolve.stamps_resolved, false)

  let force_resolve = @core.page_comment_transition(1, 3, true, true, true)
  assert_eq(force_resolve.allowed, true)
  assert_eq(force_resolve.next_status, 2)
  assert_eq(force_resolve.notifies_ai, false)
  assert_eq(force_resolve.stamps_resolved, true)

  // 4b. Comment anchor transform algebra: every overlap geometry + survival/deletion biconditional.
  let before_shift = @core.comment_anchor_transform_edit(85, 137, 10, 5, 12, 200)
  assert_eq(before_shift.status, 0)
  assert_eq(before_shift.next_start, 92)
  assert_eq(before_shift.next_end, 144)

  let after_untouched = @core.comment_anchor_transform_edit(85, 137, 150, 10, 2, 200)
  assert_eq(after_untouched.status, 0)
  assert_eq(after_untouched.next_start, 85)
  assert_eq(after_untouched.next_end, 137)

  // Partial suffix deletion inside anchor (Daniel repro: delete `（Key deepseek-v4.1-flash）`).
  let partial_del = @core.comment_anchor_transform_edit(85, 137, 109, 28, 0, 200)
  assert_eq(partial_del.status, 1)
  assert_eq(partial_del.next_start, 85)
  assert_eq(partial_del.next_end, 109)

  // Exact full replacement keeps anchor pinned to replacement span.
  let exact_replace = @core.comment_anchor_transform_edit(10, 20, 10, 10, 6, 50)
  assert_eq(exact_replace.status, 1)
  assert_eq(exact_replace.next_start, 10)
  assert_eq(exact_replace.next_end, 16)

  // Exact full deletion with zero replacement degrades to deleted.
  let exact_del = @core.comment_anchor_transform_edit(10, 20, 10, 10, 0, 50)
  assert_eq(exact_del.status, 2)
  assert_eq(exact_del.next_start, 10)
  assert_eq(exact_del.next_end, 10)

  // Enclosing replacement pins to new text; enclosing pure deletion degrades to deleted.
  let enclosing_replace = @core.comment_anchor_transform_edit(10, 20, 5, 25, 8, 50)
  assert_eq(enclosing_replace.status, 1)
  assert_eq(enclosing_replace.next_start, 5)
  assert_eq(enclosing_replace.next_end, 13)

  let enclosing_del = @core.comment_anchor_transform_edit(10, 20, 5, 25, 0, 50)
  assert_eq(enclosing_del.status, 2)
  assert_eq(enclosing_del.next_start, 5)
  assert_eq(enclosing_del.next_end, 5)

  // Left-edge and right-edge partial overlaps keep the surviving sub-span non-empty.
  let left_overlap = @core.comment_anchor_transform_edit(10, 20, 5, 8, 4, 50)
  assert_eq(left_overlap.status, 1)
  assert_eq(left_overlap.next_start, 9)
  assert_eq(left_overlap.next_end, 16)

  let right_overlap = @core.comment_anchor_transform_edit(10, 20, 16, 10, 3, 50)
  assert_eq(right_overlap.status, 1)
  assert_eq(right_overlap.next_start, 10)
  assert_eq(right_overlap.next_end, 16)

  // 5. Selection toolbar capabilities: exhaustive editor matrix.
  let inline_code_sel = @core.selection_toolbar_capabilities(
    true, true, false, false, 1, true, true, 1,
  )
  assert_eq(inline_code_sel.show_toolbar, true)
  assert_eq(inline_code_sel.show_formatting, true)
  assert_eq(inline_code_sel.show_comment, true)
  assert_eq(inline_code_sel.hide_local_cursor_flag, true)

  let fenced_code_sel = @core.selection_toolbar_capabilities(
    true, true, false, false, 2, true, true, 1,
  )
  assert_eq(fenced_code_sel.show_toolbar, true)
  assert_eq(fenced_code_sel.show_formatting, false)
  assert_eq(fenced_code_sel.show_comment, true)
  assert_eq(fenced_code_sel.hide_local_cursor_flag, true)

  // A single visible character is sufficient in both editors.
  let single_sel = @core.selection_toolbar_capabilities(
    true, true, false, false, 0, true, true, 1,
  )
  assert_eq(single_sel.show_formatting, true)
  assert_eq(single_sel.show_comment, true)
  let blank_sel = @core.selection_toolbar_capabilities(
    true, true, false, false, 0, true, true, 0,
  )
  assert_eq(blank_sel.show_comment, false)
  let no_target = @core.selection_toolbar_capabilities(
    true, true, false, false, 0, true, false, 1,
  )
  assert_eq(no_target.show_comment, false)

  let unfocused_sel = @core.selection_toolbar_capabilities(
    true, false, false, false, 0, true, true, 1,
  )
  assert_eq(unfocused_sel.show_toolbar, false)
  assert_eq(unfocused_sel.hide_local_cursor_flag, false)

  // 7. Read-only selection trigger & passage-bounds fallback.
  let read_with_passage = @core.read_selection_trigger_decision(
    true, false, true, 1, true, true, 5, 40,
  )
  assert_eq(read_with_passage.should_show, true)
  assert_eq(read_with_passage.use_passage_scope, true)
  assert_eq(read_with_passage.passage_start, 5)
  assert_eq(read_with_passage.passage_end, 40)

  let read_missing_passage = @core.read_selection_trigger_decision(
    true, false, true, 10, true, false, -1, -1,
  )
  assert_eq(read_missing_passage.should_show, true)
  assert_eq(read_missing_passage.use_passage_scope, false)
  assert_eq(read_missing_passage.passage_start, 0)
  assert_eq(read_missing_passage.passage_end, -1)

  let read_in_prosemirror = @core.read_selection_trigger_decision(
    true, true, true, 10, true, true, 0, 20,
  )
  assert_eq(read_in_prosemirror.should_show, false)

  // 8. Vertical toolbar placement: flip below near top edge, stay above otherwise.
  let near_top = @core.selection_bar_vertical_placement(24, 4, 26, 56, 6)
  assert_eq(near_top.place_below, true)
  assert_eq(near_top.top_px, 32)

  let mid_page = @core.selection_bar_vertical_placement(200, 120, 142, 56, 6)
  assert_eq(mid_page.place_below, false)
  assert_eq(mid_page.top_px, 114)

  // 9. Comment anchor span choice: passage priority, clamped occurrence, full-body fallback.
  let from_passage = @core.resolve_comment_anchor_span(2, 0, 5)
  assert_eq(from_passage.source_kind, 1)
  assert_eq(from_passage.match_index, 1)

  let from_fallback = @core.resolve_comment_anchor_span(0, 3, 1)
  assert_eq(from_fallback.source_kind, 2)
  assert_eq(from_fallback.match_index, 1)

  let no_match = @core.resolve_comment_anchor_span(0, 0, 0)
  assert_eq(no_match.source_kind, 0)

  // 10. Inline code raw span & exact AST leaf-block slot placement.
  let single_tick = @core.comment_inline_code_raw_span(10, 24, 1)
  assert_eq(single_tick.valid, true)
  assert_eq(single_tick.inner_start, 11)
  assert_eq(single_tick.inner_end, 23)

  let double_tick = @core.comment_inline_code_raw_span(10, 20, 2)
  assert_eq(double_tick.valid, true)
  assert_eq(double_tick.inner_start, 12)
  assert_eq(double_tick.inner_end, 18)

  let by_highlight = @core.comment_block_slot_decision(50, 60, true, false, 0, 0)
  assert_eq(by_highlight.should_emit, true)
  assert_eq(by_highlight.reason, 1)

  let by_overlap = @core.comment_block_slot_decision(50, 60, false, true, 40, 90)
  assert_eq(by_overlap.should_emit, true)
  assert_eq(by_overlap.reason, 2)

  let disjoint = @core.comment_block_slot_decision(50, 60, false, true, 90, 140)
  assert_eq(disjoint.should_emit, false)
  assert_eq(disjoint.reason, 0)

  // 11. Optimistic == persisted comment hosting invariance & zero-timeline-escape.
  let pending_root = @core.comment_timeline_hosting_decision(
    false, true, false, true, false, true, false,
  )
  let persisted_root = @core.comment_timeline_hosting_decision(
    false, true, true, true, false, true, false,
  )
  assert_eq(pending_root.render_in_inline_slot, true)
  assert_eq(pending_root.filter_from_main_timeline, true)
  assert_eq(pending_root.render_orphan_fallback, false)
  assert_eq(pending_root.render_in_inline_slot, persisted_root.render_in_inline_slot)
  assert_eq(pending_root.filter_from_main_timeline, persisted_root.filter_from_main_timeline)

  let pending_reply = @core.comment_timeline_hosting_decision(
    false, true, false, false, false, false, true,
  )
  assert_eq(pending_reply.filter_from_main_timeline, true)
  assert_eq(pending_reply.render_in_inline_slot, false)
  assert_eq(pending_reply.render_orphan_fallback, false)

  let orphan_root = @core.comment_timeline_hosting_decision(
    false, true, true, true, false, false, false,
  )
  assert_eq(orphan_root.render_orphan_fallback, true)
  assert_eq(orphan_root.filter_from_main_timeline, false)
  assert_eq(orphan_root.render_in_inline_slot, false)

  let resolved_root = @core.comment_timeline_hosting_decision(
    false, true, true, true, true, true, false,
  )
  assert_eq(resolved_root.filter_from_main_timeline, true)
  assert_eq(resolved_root.render_in_inline_slot, false)
  assert_eq(resolved_root.render_orphan_fallback, false)

  // 12. Atomic composer handoff + optimistic/persisted layout chrome parity.
  let drafting = @core.comment_composer_handoff_decision(true, true, false, false, true, true, false)
  assert_eq(drafting.show_draft_composer, true)
  assert_eq(drafting.clear_composer_state, false)

  let optimistic_landed = @core.comment_composer_handoff_decision(true, true, true, true, true, true, false)
  assert_eq(optimistic_landed.show_draft_composer, false)
  assert_eq(optimistic_landed.clear_composer_state, true)
  assert_eq(optimistic_landed.show_thread_chrome, true)
  assert_eq(optimistic_landed.show_reply_bar, true)
  assert_eq(optimistic_landed.enable_server_actions, false)
  assert_eq(optimistic_landed.enable_reply_submit, false)

  let persisted_card = @core.comment_composer_handoff_decision(false, false, false, false, true, true, true)
  assert_eq(persisted_card.show_thread_chrome, optimistic_landed.show_thread_chrome)
  assert_eq(persisted_card.show_reply_bar, optimistic_landed.show_reply_bar)
  assert_eq(persisted_card.enable_server_actions, true)
  assert_eq(persisted_card.enable_reply_submit, true)

  // 13. Mount key stability: clientMessageId wins identically before and after server ack.
  assert_eq(@core.comment_mount_key_source(true, true, false), 1)
  assert_eq(@core.comment_mount_key_source(true, true, true), 1)
  assert_eq(@core.comment_mount_key_source(false, true, true), 2)
  assert_eq(@core.comment_mount_key_source(false, false, true), 3)
  // 14. Comment thread reply order comparator: sequence monotonicity, confirmed-before-pending even under clock skew, deterministic tie-break.
  assert_eq(@core.comment_reply_order_cmp(true, 6L, true, 1000L, true, 7L, true, 2000L, 1), -1)
  assert_eq(@core.comment_reply_order_cmp(true, 7L, true, 2000L, true, 6L, true, 1000L, -1), 1)
  // Confirmed reply precedes pending/writing reply even when local client clock lags behind server clock.
  assert_eq(@core.comment_reply_order_cmp(true, 6L, true, 5000L, false, 0L, true, 1000L, 1), -1)
  assert_eq(@core.comment_reply_order_cmp(false, 0L, true, 1000L, true, 6L, true, 5000L, -1), 1)
  // Two unsequenced replies (pending or annotation) order by timestamp ascending, then id tie-break.
  assert_eq(@core.comment_reply_order_cmp(false, 0L, true, 1000L, false, 0L, true, 2000L, 1), -1)
  assert_eq(@core.comment_reply_order_cmp(false, 0L, true, 2000L, false, 0L, true, 2000L, -1), -1)
  assert_eq(@core.comment_reply_order_cmp(false, 0L, false, 0L, false, 0L, false, 0L, 0), 0)

  // 15. Comment reply placement decision: append after last confirmed reply whenever one exists; else under top-level root or after child root.
  let first_on_top = @core.comment_reply_placement_decision(false, 0)
  assert_eq(first_on_top.mode, 1)
  assert_eq(first_on_top.anchor_kind, 0)

  let first_on_child = @core.comment_reply_placement_decision(true, 0)
  assert_eq(first_on_child.mode, 2)
  assert_eq(first_on_child.anchor_kind, 0)

  let followup_on_child = @core.comment_reply_placement_decision(true, 1)
  assert_eq(followup_on_child.mode, 2)
  assert_eq(followup_on_child.anchor_kind, 1)

  let followup_on_top = @core.comment_reply_placement_decision(false, 2)
  assert_eq(followup_on_top.mode, 2)
  assert_eq(followup_on_top.anchor_kind, 1)

  // 13. Inline comment horizontal anchor alignment & visual-line slot decision.
  let exact_left = @core.comment_inline_anchor_alignment(true, 120, 200, 760, 448, 18)
  assert_eq(exact_left.card_left, 120)
  assert_eq(exact_left.pointer_left, 40)
  assert_eq(exact_left.show_pointer, true)

  // Highlight near right edge: card clamps flush right (760 - 448 = 312), pointer tracks center (717 - 312 = 405).
  let clamped_right = @core.comment_inline_anchor_alignment(true, 680, 754, 760, 448, 18)
  assert_eq(clamped_right.card_left, 312)
  assert_eq(clamped_right.pointer_left, 405)
  assert_eq(clamped_right.show_pointer, true)

  // Narrow viewport (container < card): card_left = 0, pointer stays within [18, 340 - 18].
  let narrow = @core.comment_inline_anchor_alignment(true, 260, 320, 340, 448, 18)
  assert_eq(narrow.card_left, 0)
  assert_eq(narrow.pointer_left, 290)
  assert_eq(narrow.show_pointer, true)

  // Unanchored fallback: card_left = 0, no pointer.
  let unanchored = @core.comment_inline_anchor_alignment(false, 200, 260, 760, 448, 18)
  assert_eq(unanchored.card_left, 0)
  assert_eq(unanchored.pointer_left, 0)
  assert_eq(unanchored.show_pointer, false)

  // Visual-line slot decision: mid-paragraph line end splits inline; last line mounts after block.
  let mid_line = @core.comment_visual_line_slot_pos(true, 79, 112, 118, 120)
  assert_eq(mid_line.split_inline, true)
  assert_eq(mid_line.slot_pos, 112)

  let last_line = @core.comment_visual_line_slot_pos(true, 112, 118, 118, 120)
  assert_eq(last_line.split_inline, false)
  assert_eq(last_line.slot_pos, 120)

  let non_splittable = @core.comment_visual_line_slot_pos(false, 20, 40, 100, 102)
  assert_eq(non_splittable.split_inline, false)
  assert_eq(non_splittable.slot_pos, 102)

  // 14. Two-phase leaf-host ownership precedence & visual-line band comparison.
  let raw_first = @core.comment_host_ownership_step(0, -1, false, true, 0)
  assert_eq(raw_first.tier, 1)
  assert_eq(raw_first.host_index, 0)
  // Later highlighted leaf strictly beats earlier raw-overlap ancestor/sibling.
  let highlight_wins = @core.comment_host_ownership_step(
    raw_first.tier,
    raw_first.host_index,
    true,
    false,
    2,
  )
  assert_eq(highlight_wins.tier, 2)
  assert_eq(highlight_wins.host_index, 2)
  // Subsequent raw-overlap block never overrides highlight ownership.
  let raw_ignored = @core.comment_host_ownership_step(
    highlight_wins.tier,
    highlight_wins.host_index,
    false,
    true,
    5,
  )
  assert_eq(raw_ignored.tier, 2)
  assert_eq(raw_ignored.host_index, 2)
  // Multi-block highlight anchors to its final highlighted block.
  let last_highlight = @core.comment_host_ownership_step(
    highlight_wins.tier,
    highlight_wins.host_index,
    true,
    true,
    4,
  )
  assert_eq(last_highlight.tier, 2)
  assert_eq(last_highlight.host_index, 4)

  // Same visual line across prose + inline code + superscript; strict separation across lines.
  assert_eq(@core.comment_visual_line_compare(100, 119, 101, 118, 2), 0)
  assert_eq(@core.comment_visual_line_compare(100, 119, 96, 109, 2), 0)
  assert_eq(@core.comment_visual_line_compare(100, 119, 124, 143, 2), 1)
  assert_eq(@core.comment_visual_line_compare(124, 143, 100, 119, 2), -1)
  // Tall inline emoji on line 1 slightly overlapping line 2 top still classifies line 2 as subsequent.
  assert_eq(@core.comment_visual_line_compare(98, 126, 124, 143, 2), 1)

  // Bounded inline comment thread window (default last 2 entries; full when expanded).
  let w_zero = @core.comment_thread_visible_window(0, 2, false)
  assert_eq(w_zero.visible_start, 0)
  assert_eq(w_zero.visible_count, 0)
  assert_eq(w_zero.hidden_count, 0)
  let w_two = @core.comment_thread_visible_window(2, 2, false)
  assert_eq(w_two.visible_start, 0)
  assert_eq(w_two.visible_count, 2)
  assert_eq(w_two.hidden_count, 0)
  let w_five = @core.comment_thread_visible_window(5, 2, false)
  assert_eq(w_five.visible_start, 3)
  assert_eq(w_five.visible_count, 2)
  assert_eq(w_five.hidden_count, 3)
  let w_five_exp = @core.comment_thread_visible_window(5, 2, true)
  assert_eq(w_five_exp.visible_start, 0)
  assert_eq(w_five_exp.visible_count, 5)
  assert_eq(w_five_exp.hidden_count, 0)
}

///|
test "collaborator birthplace stop outcome surgical algebra and target match precedence" {
  // Exhaustively verify all 8 truth-table combinations for surgical stop outcome (never deletes block).
  let bools : FixedArray[Bool] = [false, true]
  for i = 0; i < 2; i = i + 1 {
    let found = bools[i]
    for j = 0; j < 2; j = j + 1 {
      let is_fence = bools[j]
      for k = 0; k < 2; k = k + 1 {
        let has_rem = bools[k]
        let out = @core.collaborator_birthplace_stop_outcome(
          found,
          is_fence,
          has_rem,
        )
        assert_true(out >= 0 && out <= 2)
        if !found {
          assert_eq(out, 0)
        } else if !is_fence {
          assert_eq(out, 1)
        } else if has_rem {
          assert_eq(out, 1)
        } else {
          assert_eq(out, 2)
        }
      }
    }
  }
  // Concrete surgical stop scenarios:
  assert_eq(@core.collaborator_birthplace_stop_outcome(false, false, false), 0)
  assert_eq(@core.collaborator_birthplace_stop_outcome(true, false, false), 1)
  assert_eq(@core.collaborator_birthplace_stop_outcome(true, true, true), 1)
  assert_eq(@core.collaborator_birthplace_stop_outcome(true, true, false), 2)

  // Exhaustively verify exact `:N` ordinal precedence over positional selection_index.
  assert_eq(@core.collaborator_birthplace_target_match(true, true, true), 1)
  assert_eq(@core.collaborator_birthplace_target_match(true, false, false), 1)
  assert_eq(@core.collaborator_birthplace_target_match(false, true, true), 2)
  assert_eq(@core.collaborator_birthplace_target_match(false, false, true), 3)
  assert_eq(@core.collaborator_birthplace_target_match(false, false, false), 0)
}

///|
test "channel_about_policy: trigger delays, debounce max-wait cap, title settling, and watermark staleness" {
  // Event delays
  assert_eq(@core.channel_about_trigger_delay_ms(0), 6000L)
  assert_eq(@core.channel_about_trigger_delay_ms(1), 8000L)
  assert_eq(@core.channel_about_trigger_delay_ms(2), 6000L)
  assert_eq(@core.channel_about_trigger_delay_ms(3), 18000L)
  assert_eq(@core.channel_about_trigger_delay_ms(4), 25000L)

  // Schedule coalescing + max-wait starvation bound
  let first = @core.channel_about_coalesce_schedule(10000L, 18000L, false, 0L, 180000L)
  assert_eq(first.dirty_since_ms, 10000L)
  assert_eq(first.due_at_ms, 28000L)
  let pushed = @core.channel_about_coalesce_schedule(50000L, 18000L, true, 10000L, 180000L)
  assert_eq(pushed.dirty_since_ms, 10000L)
  assert_eq(pushed.due_at_ms, 68000L)
  let capped = @core.channel_about_coalesce_schedule(185000L, 18000L, true, 10000L, 180000L)
  assert_eq(capped.dirty_since_ms, 10000L)
  assert_eq(capped.due_at_ms, 190000L)

  // Exhaustive title-naming & evolution matrix
  let bools = [false, true]
  let seqs = [0, 1, 2, 5]
  for auto_name in bools {
    for settled in bools {
      for force in bools {
        for seq in seqs {
          let dec = @core.channel_about_name_decision(auto_name, settled, force, seq)
          if !auto_name {
            assert_eq(dec.generate_name, false)
            assert_eq(dec.preserve_existing_name, false)
            assert_eq(dec.settle_after_write, false)
          } else {
            assert_eq(dec.generate_name, true)
            assert_eq(dec.preserve_existing_name, settled && !force)
            assert_eq(dec.settle_after_write, seq >= 2)
          }
        }
      }
    }
  }

  // Watermark staleness: empty, missing summary, newer messages, in-place edits, current
  let empty = @core.channel_about_watermark_staleness(false, false, 0, 0, false, 0, false, 0)
  assert_eq(empty.behind, false)
  assert_eq(empty.newer_messages, 0)
  assert_eq(empty.edited_since, false)

  let edited = @core.channel_about_watermark_staleness(true, true, 3, 3, true, 9, true, 7)
  assert_eq(edited.behind, true)
  assert_eq(edited.newer_messages, 0)
  assert_eq(edited.edited_since, true)

  let newer = @core.channel_about_watermark_staleness(true, true, 5, 2, true, 10, true, 10)
  assert_eq(newer.behind, true)
  assert_eq(newer.newer_messages, 3)
  assert_eq(newer.edited_since, false)

  let current = @core.channel_about_watermark_staleness(true, true, 5, 5, true, 10, true, 10)
  assert_eq(current.behind, false)
  assert_eq(current.newer_messages, 0)
  assert_eq(current.edited_since, false)

  // Monotonic superseding
  assert_eq(@core.channel_about_write_supersedes(1, false, 0, false, 0, false, 0), true)
  assert_eq(@core.channel_about_write_supersedes(2, true, 5, true, 3, true, 4), false)
  assert_eq(@core.channel_about_write_supersedes(3, true, 6, true, 3, true, 5), true)
  assert_eq(@core.channel_about_write_supersedes(3, true, 5, true, 3, true, 5), false)
  assert_eq(@core.channel_about_write_supersedes(3, false, 0, true, 3, false, 0), false)
  assert_eq(@core.channel_about_write_supersedes(4, false, 0, true, 3, true, 9), true)
}

///|
test "block_stream_lattice: Z3-proved monotonic semilattice & single-writer DO ops" {
  // Commit dominance: persisted (V+1, 0) strictly dominates any streaming (V, k)
  assert_eq(@core.block_stream_version_cmp(1L, 0L, 0L, 999L), 1)
  assert_eq(@core.block_stream_version_cmp(0L, 999L, 1L, 0L), -1)
  assert_eq(@core.block_stream_version_cmp(3L, 2L, 3L, 1L), 1)
  assert_eq(@core.block_stream_version_cmp(3L, 2L, 3L, 2L), 0)

  // Merge actions: 0=ignore_stale, 1=apply_full, 2=apply_delta, 3=gap_need_full
  assert_eq(@core.block_stream_merge_action(false, 1, false, false, false), 1)
  assert_eq(@core.block_stream_merge_action(false, 1, false, true, false), 3)
  assert_eq(@core.block_stream_merge_action(true, 1, true, true, true), 2)
  assert_eq(@core.block_stream_merge_action(true, 1, true, true, false), 3)
  // Late streaming frame (0, 5) after persisted commit (1, 0) has version_cmp == -1 -> rejected without fences
  assert_eq(@core.block_stream_merge_action(true, -1, false, false, false), 0)
  assert_eq(@core.block_stream_merge_action(true, -1, false, true, false), 0)
  // Persisted commit (1, 0) always overwrites streaming (0, 5)
  assert_eq(@core.block_stream_merge_action(true, 1, false, false, false), 1)
  // Rollback/abandon (0, 6) overwrites (0, 5)
  assert_eq(@core.block_stream_merge_action(true, 1, true, false, false), 1)

  // Monotone counters
  assert_eq(@core.block_stream_next_live_rev(0L), 1L)
  assert_eq(@core.block_stream_commit_version(0L, 1L), 1L)
  assert_eq(@core.block_stream_commit_version(3L, 3L), 4L)

  // Single-writer DO ops: 0=reject_conflict, 1=reject_not_open, 2=ignore_dup, 3=apply
  assert_eq(@core.block_stream_do_op_plan(false, false, 0, false), 3)
  assert_eq(@core.block_stream_do_op_plan(false, false, 1, true), 1)
  assert_eq(@core.block_stream_do_op_plan(true, false, 0, false), 0)
  assert_eq(@core.block_stream_do_op_plan(true, false, 1, true), 0)
  assert_eq(@core.block_stream_do_op_plan(true, true, 1, false), 2)
  assert_eq(@core.block_stream_do_op_plan(true, true, 1, true), 3)
  assert_eq(@core.block_stream_do_op_plan(true, true, 2, false), 3)
  assert_eq(@core.block_stream_do_op_plan(true, true, 3, false), 3)
}

test "memory transclusion invariants" {
  // Render mode: 0=unavailable, 1=chip_only, 2=live_window
  assert_eq(@core.memory_transclusion_render_mode(0, false, false), 0)
  assert_eq(@core.memory_transclusion_render_mode(0, false, true), 2)
  assert_eq(@core.memory_transclusion_render_mode(1, false, true), 1)
  assert_eq(@core.memory_transclusion_render_mode(2, false, true), 1)
  assert_eq(@core.memory_transclusion_render_mode(0, true, true), 1)

  // Edit authority: 0=read_only, 1=suggest_only, 2=direct_edit
  assert_eq(@core.memory_transclusion_edit_authority(false, false, false), 0)
  assert_eq(@core.memory_transclusion_edit_authority(false, true, false), 0)
  assert_eq(@core.memory_transclusion_edit_authority(true, true, true), 1)
  assert_eq(@core.memory_transclusion_edit_authority(true, false, true), 2)
  assert_eq(@core.memory_transclusion_edit_authority(true, true, false), 2)

  // Unplace effect: 0=deny, 1=remove_window_only
  assert_eq(@core.memory_transclusion_unplace_effect(true, true), 0)
  assert_eq(@core.memory_transclusion_unplace_effect(false, false), 0)
  assert_eq(@core.memory_transclusion_unplace_effect(false, true), 1)

  // Scoped slice mode: 0=unavailable, 1=chip_only (incl. unscoped), 2=live_slice
  assert_eq(@core.memory_transclusion_slice_mode(0, false, false, true), 0)
  assert_eq(@core.memory_transclusion_slice_mode(0, false, true, false), 1)
  assert_eq(@core.memory_transclusion_slice_mode(1, false, true, true), 1)
  assert_eq(@core.memory_transclusion_slice_mode(0, true, true, true), 1)
  assert_eq(@core.memory_transclusion_slice_mode(0, false, true, true), 2)

  // Focus window bounds & partition conservation
  let small = @core.memory_slice_focus_window(4, 1, 2, 1, 6)
  assert_eq(small.start_block, 0)
  assert_eq(small.end_block, 3)
  assert_eq(small.omitted_before, 0)
  assert_eq(small.omitted_after, 0)

  let mid = @core.memory_slice_focus_window(20, 12, 13, 1, 6)
  assert_eq(mid.start_block, 11)
  assert_eq(mid.end_block, 14)
  assert_eq(mid.omitted_before, 11)
  assert_eq(mid.omitted_after, 5)

  let lead = @core.memory_slice_focus_window(20, 0, 0, 6, 6)
  assert_eq(lead.start_block, 0)
  assert_eq(lead.end_block, 5)
  assert_eq(lead.omitted_before, 0)
  assert_eq(lead.omitted_after, 14)

  let tail = @core.memory_slice_focus_window(20, 19, 19, 2, 6)
  assert_eq(tail.start_block, 17)
  assert_eq(tail.end_block, 19)
  assert_eq(tail.omitted_before, 17)
  assert_eq(tail.omitted_after, 0)

  let wide_focus = @core.memory_slice_focus_window(20, 4, 15, 1, 6)
  assert_eq(wide_focus.start_block, 4)
  assert_eq(wide_focus.end_block, 9)
  assert_eq(wide_focus.omitted_before, 4)
  assert_eq(wide_focus.omitted_after, 10)
}

test "memory organizer guardrails and scheduling" {
  // Write guard: 0=block_unauthorized, 1=block_exposure_widening, 2=suggest_only, 3=allow_direct
  assert_eq(@core.memory_organizer_write_guard(false, true, false, false, false), 0)
  assert_eq(@core.memory_organizer_write_guard(true, true, false, false, true), 1)
  assert_eq(@core.memory_organizer_write_guard(false, true, true, false, true), 2)
  assert_eq(@core.memory_organizer_write_guard(false, true, false, true, true), 2)
  assert_eq(@core.memory_organizer_write_guard(true, false, false, false, true), 3)
  assert_eq(@core.memory_organizer_write_guard(false, true, false, false, true), 3)

  // Eligibility: 0=skip_already_current, 1=defer_in_flight, 2=defer_active_churn, 3=defer_cooldown, 4=run_organizer
  assert_eq(@core.memory_organizer_run_eligibility(false, 60000L, 30000L, 60000L, 30000L, false, false, false), 0)
  assert_eq(@core.memory_organizer_run_eligibility(true, 60000L, 30000L, 60000L, 30000L, false, false, true), 0)
  assert_eq(@core.memory_organizer_run_eligibility(true, 60000L, 30000L, 60000L, 30000L, true, false, false), 1)
  assert_eq(@core.memory_organizer_run_eligibility(true, 60000L, 30000L, 60000L, 30000L, false, true, false), 2)
  assert_eq(@core.memory_organizer_run_eligibility(true, 5000L, 30000L, 60000L, 30000L, false, false, false), 2)
  assert_eq(@core.memory_organizer_run_eligibility(true, 30000L, 30000L, 10000L, 30000L, false, false, false), 3)
  assert_eq(@core.memory_organizer_run_eligibility(true, 30000L, 30000L, 30000L, 30000L, false, false, false), 4)

  // Action gate: 0=noop_skip, 1=reject_invalid, 2=reconcile_page, 3=apply_create_page, 4=apply_reconcile_sections
  assert_eq(@core.memory_organizer_action_gate(0, false, false, false, false), 0)
  assert_eq(@core.memory_organizer_action_gate(1, true, false, false, false), 2)
  assert_eq(@core.memory_organizer_action_gate(1, false, false, false, false), 1)
  assert_eq(@core.memory_organizer_action_gate(2, false, false, true, true), 3)
  assert_eq(@core.memory_organizer_action_gate(2, false, false, false, true), 1)
  assert_eq(@core.memory_organizer_action_gate(3, false, true, false, false), 4)
  assert_eq(@core.memory_organizer_action_gate(3, false, false, false, false), 1)

  // Create guard: 0=block_invalid_parent, 1=block_root_drift, 2=block_duplicate_page, 3=allow_create
  assert_eq(@core.memory_organizer_create_guard(true, false, true, false), 0)
  assert_eq(@core.memory_organizer_create_guard(false, false, true, false), 1)
  assert_eq(@core.memory_organizer_create_guard(true, true, true, true), 2)
  assert_eq(@core.memory_organizer_create_guard(true, true, true, false), 3)
  assert_eq(@core.memory_organizer_create_guard(false, false, false, false), 3)
}

test "mobile dock exclusivity prevents dual docks across every lifecycle phase" {
  // Pre-fix counterexample: iOS SSR pre-hydration without CSS suppression paints BOTH docks.
  let buggy = @core.mobile_dock_resolve(1, 0, false, false, false)
  assert_eq(buggy.native_dock_visible, true)
  assert_eq(buggy.web_dock_mounted, true)
  assert_eq(buggy.web_dock_painted, true)
  assert_eq(buggy.dual_dock_conflict, true)

  // Fixed: with pre-paint iOS CSS suppression, SSR pre-hydration paints ONLY native dock.
  let fixed_ssr = @core.mobile_dock_resolve(1, 0, false, false, true)
  assert_eq(fixed_ssr.native_dock_visible, true)
  assert_eq(fixed_ssr.web_dock_mounted, true)
  assert_eq(fixed_ssr.web_dock_painted, false)
  assert_eq(fixed_ssr.dual_dock_conflict, false)

  // Hydrated iOS tab root shows native dock and does not mount Web dock.
  let ios_root = @core.mobile_dock_resolve(1, 2, false, true, true)
  assert_eq(ios_root.native_dock_visible, true)
  assert_eq(ios_root.web_dock_mounted, false)
  assert_eq(ios_root.web_dock_painted, false)
  assert_eq(ios_root.dual_dock_conflict, false)

  // Pushed screen and unauthenticated gate hide both docks.
  let ios_pushed = @core.mobile_dock_resolve(1, 3, false, true, true)
  assert_eq(ios_pushed.native_dock_visible, false)
  assert_eq(ios_pushed.web_dock_painted, false)

  // Mobile web browser keeps Web dock visible on tab root and during back-swipe.
  let web_root = @core.mobile_dock_resolve(0, 2, false, true, true)
  assert_eq(web_root.native_dock_visible, false)
  assert_eq(web_root.web_dock_mounted, true)
  assert_eq(web_root.web_dock_painted, true)
  let web_swipe = @core.mobile_dock_resolve(0, 4, false, true, true)
  assert_eq(web_swipe.web_transition_dock_mounted, true)
  assert_eq(web_swipe.web_dock_painted, true)

  // CSS cascade dominance: unlayered !important iOS hide rule (spec 810) beats
  // existing unlayered !important Web dock rules (spec 700).
  assert_eq(@core.mobile_dock_ios_css_beats_web_rule(4, true, 700, 2672, 810, 2780), true)
  assert_eq(@core.mobile_dock_ios_css_beats_web_rule(3, false, 900, 349, 901, 2780), true)

  // Transitions preserve mutual exclusion across SSR -> loading -> root -> pushed -> swipe.
  assert_eq(@core.mobile_dock_transition_is_exclusive(1, 0, false, false, 2, false, true, true), true)
  assert_eq(@core.mobile_dock_transition_is_exclusive(1, 3, false, true, 4, false, true, true), true)

  // Unconditional immediate dock slide: unmounted first visit slides at 0ms and mounts asynchronously.
  let first_visit = @core.mobile_dock_tab_switch_policy(true, false, false, false)
  assert_eq(first_visit.start_slide_immediately, true)
  assert_eq(first_visit.async_mount_during_slide, true)
  assert_eq(first_visit.wait_for_render_before_slide, false)

  let cached_visit = @core.mobile_dock_tab_switch_policy(true, false, false, true)
  assert_eq(cached_visit.start_slide_immediately, true)
  assert_eq(cached_visit.async_mount_during_slide, false)
  assert_eq(cached_visit.wait_for_render_before_slide, false)

  let child_exit = @core.mobile_dock_tab_switch_policy(false, false, false, true)
  assert_eq(child_exit.start_slide_immediately, false)
  assert_eq(child_exit.wait_for_render_before_slide, true)
}

test "iOS thermal runtime policy caps clocks, blur, idle animations, bandwidth, and redundant HTTP polling" {
  // Active iOS pane with live WS push: zero blur, zero idle anim, zero HTTP poll,
  // zero background prefetch, 5s clock floor, 100ms stream/WS coalesce, 5s Hub digest.
  let ios_live = @core.ios_thermal_runtime_policy(true, true, true, 1000)
  assert_eq(ios_live.effective_clock_ms, 5000)
  assert_eq(ios_live.allow_http_history_poll, false)
  assert_eq(ios_live.allow_composer_hint_rotation, false)
  assert_eq(ios_live.stream_coalesce_ms, 100)
  assert_eq(ios_live.ws_packet_coalesce_ms, 100)
  assert_eq(ios_live.hub_presence_digest_ms, 5000)
  assert_eq(ios_live.allow_background_prefetch, false)
  assert_eq(ios_live.allow_backdrop_blur, false)
  assert_eq(ios_live.allow_decorative_idle_animation, false)

  // iOS with WS down allows fallback HTTP history poll while active, still enforces thermal caps.
  let ios_offline = @core.ios_thermal_runtime_policy(true, false, true, 30000)
  assert_eq(ios_offline.effective_clock_ms, 30000)
  assert_eq(ios_offline.allow_http_history_poll, true)
  assert_eq(ios_offline.allow_background_prefetch, false)

  // Inactive pane suspends all clocks, polling, prefetches, and animations on every platform.
  let inactive = @core.ios_thermal_runtime_policy(false, false, false, 1000)
  assert_eq(inactive.effective_clock_ms, 0)
  assert_eq(inactive.allow_http_history_poll, false)
  assert_eq(inactive.allow_composer_hint_rotation, false)
  assert_eq(inactive.allow_background_prefetch, false)
  assert_eq(inactive.allow_decorative_idle_animation, false)

  // Active desktop/browser preserves full clock cadence and visual effects, still skips HTTP poll when WS is live.
  let desktop = @core.ios_thermal_runtime_policy(false, true, true, 1000)
  assert_eq(desktop.effective_clock_ms, 1000)
  assert_eq(desktop.allow_http_history_poll, false)
  assert_eq(desktop.allow_composer_hint_rotation, true)
  assert_eq(desktop.allow_background_prefetch, true)
  assert_eq(desktop.allow_backdrop_blur, true)
  assert_eq(desktop.stream_coalesce_ms, 16)
  assert_eq(desktop.ws_packet_coalesce_ms, 16)
  assert_eq(desktop.hub_presence_digest_ms, 1000)

  // Hub mobile fanout: focused mobile drops unfocused presence, unfocused edit bodies,
  // and unfocused non-attention events, while keeping focused channel and direct mentions.
  let mobile_focused_other = @core.ios_hub_mobile_fanout_policy(true, true, false, true, false)
  assert_eq(mobile_focused_other.deliver_unfocused_presence, false)
  assert_eq(mobile_focused_other.deliver_message_update, false)
  assert_eq(mobile_focused_other.deliver_observable_event, false)
  assert_eq(mobile_focused_other.digest_interval_ms, 5000)

  let mobile_focused_same = @core.ios_hub_mobile_fanout_policy(true, true, true, true, false)
  assert_eq(mobile_focused_same.deliver_message_update, true)
  assert_eq(mobile_focused_same.deliver_observable_event, true)

  let mobile_mention = @core.ios_hub_mobile_fanout_policy(true, true, false, false, true)
  assert_eq(mobile_mention.deliver_observable_event, true)
  assert_eq(mobile_mention.deliver_message_update, true)

  let desktop_other = @core.ios_hub_mobile_fanout_policy(false, true, false, true, false)
  assert_eq(desktop_other.deliver_unfocused_presence, true)
  assert_eq(desktop_other.deliver_message_update, true)
  assert_eq(desktop_other.deliver_observable_event, true)
  assert_eq(desktop_other.digest_interval_ms, 1000)
}

test "unidirectional ifc dsl non-interference, op ledger, rebase, pin, ime, history gates" {
  let s1 : @core.IfcDocState = {
    authored_body_hash: 101L,
    pending_op_count: 1,
    active_ticket_id: 7L,
    committed_body_hash: 99L,
    committed_version: 4L,
    settled_op_count: 3,
    preview_body_hash: 111L,
    warmup_version: 2L,
    acked_hint_seq: 1L,
    runtime_chip_tag: 1,
    low_branch_flag: false,
    ime_candidate_hash: 0L,
  }
  let s2 : @core.IfcDocState = {
    authored_body_hash: 101L,
    pending_op_count: 1,
    active_ticket_id: 7L,
    committed_body_hash: 99L,
    committed_version: 4L,
    settled_op_count: 3,
    preview_body_hash: 999L,
    warmup_version: 50L,
    acked_hint_seq: 88L,
    runtime_chip_tag: 9,
    low_branch_flag: true,
    ime_candidate_hash: 777L,
  }
  // Auto-generated Goguen-Meseguer inductive lemmas for EVERY DSL reducer
  assert_eq(@core.ifc_dsl_ni_apply_authored_op_holds(s1, s2, 202L, true), true)
  assert_eq(@core.ifc_dsl_ni_apply_authored_op_holds(s1, s2, 202L, false), true)
  assert_eq(@core.ifc_dsl_ni_apply_verified_checkpoint_holds(s1, s2, 303L, 8L, 6), true)
  assert_eq(@core.ifc_dsl_ni_ingest_history_warmup_holds(s1, s2, 11L, 1L, 99L, 9L), true)
  assert_eq(@core.ifc_dsl_ni_ingest_persistence_ack_holds(s1, s2, 5L, 50L), true)
  assert_eq(@core.ifc_dsl_ni_ingest_runtime_projection_holds(s1, s2, 1, false, 10L, 9, true, 90L), true)

  // U1: FIFO + exact OpId ledger (no frontier hole, permanent Applied across Undo)
  assert_eq(@core.ifc_op_fifo_can_commit(true, 4), false)
  assert_eq(@core.ifc_op_fifo_can_commit(true, 1), true)
  assert_eq(@core.ifc_op_fifo_can_commit(true, 3), true)
  assert_eq(@core.ifc_op_ledger_replay_decision(1, true, true), 0)
  assert_eq(@core.ifc_op_ledger_replay_decision(4, true, false), 2)
  assert_eq(@core.ifc_op_ledger_replay_decision(0, true, false), 2)

  // U2: Cross-base OT rebase ("abc" + Insert(1,"L") over Insert(0,"x") -> 2) & orphaned predecessor
  assert_eq(@core.ifc_rebase_insert_pos(1, 0, 1), 2)
  assert_eq(@core.ifc_rebase_insert_pos(1, 3, 1), 1)
  assert_eq(@core.ifc_resolve_anchor_decision(true, true, true, true, false), 2)
  assert_eq(@core.ifc_resolve_anchor_decision(false, false, true, true, false), 2)
  assert_eq(@core.ifc_resolve_anchor_decision(false, true, true, true, false), 0)
  // Live CRDT collaborative anchor rebase: never quarantines; collapses touched selections to caret
  assert_eq(@core.ifc_live_anchor_rebase_mode(false, true, true), 0)
  assert_eq(@core.ifc_live_anchor_rebase_mode(false, false, false), 0)
  assert_eq(@core.ifc_live_anchor_rebase_mode(true, false, true), 0)
  assert_eq(@core.ifc_live_anchor_rebase_mode(true, true, false), 0)
  assert_eq(@core.ifc_live_anchor_rebase_mode(true, true, true), 1)

  // U3: 4-part LiveTokenPin rejects deleted token collapse (0..0)
  assert_eq(@core.ifc_validate_live_token_pin(true, 0, 0, true, true), 1)
  assert_eq(@core.ifc_validate_live_token_pin(false, 0, 0, true, true), 2)
  assert_eq(@core.ifc_validate_live_token_pin(false, 2, 8, false, true), 3)
  assert_eq(@core.ifc_validate_live_token_pin(false, 2, 8, true, false), 4)
  assert_eq(@core.ifc_validate_live_token_pin(false, 2, 8, true, true), 0)

  // U4: Pure IME reducer (untrusted compositionend -> UncertainCandidate, programmatic blur -> no write, cancel -> Idle)
  let c0 = @core.ifc_ime_reduce(0, 0, false, false, 0, true, true, false, false)
  assert_eq(c0.next_phase, 1)
  assert_eq(c0.emit_write, false)
  let c1 = @core.ifc_ime_reduce(c0.next_phase, c0.next_session_id, c0.next_session_committed, c0.next_has_candidate, 1, true, true, true, false)
  assert_eq(c1.next_phase, 1)
  assert_eq(c1.emit_write, false)
  // Fake or Blink untrusted compositionend -> UncertainCandidate, ZERO write
  let c2 = @core.ifc_ime_reduce(c1.next_phase, c1.next_session_id, c1.next_session_committed, c1.next_has_candidate, 2, false, false, true, false)
  assert_eq(c2.next_phase, 2)
  assert_eq(c2.emit_write, false)
  // Programmatic editor.blur() without user focus gesture -> ZERO write
  let c2_blur = @core.ifc_ime_reduce(c2.next_phase, c2.next_session_id, c2.next_session_committed, c2.next_has_candidate, 5, true, false, false, false)
  assert_eq(c2_blur.next_phase, 2)
  assert_eq(c2_blur.emit_write, false)
  // Cancel -> Idle, ZERO write
  let c3_cancel = @core.ifc_ime_reduce(c2.next_phase, c2.next_session_id, c2.next_session_committed, c2.next_has_candidate, 3, true, false, false, false)
  assert_eq(c3_cancel.next_phase, 0)
  assert_eq(c3_cancel.emit_write, false)
  // Independent trusted non-composing input confirms UncertainCandidate ONCE
  let c3_confirm = @core.ifc_ime_reduce(c2.next_phase, c2.next_session_id, c2.next_session_committed, c2.next_has_candidate, 4, true, false, false, false)
  assert_eq(c3_confirm.emit_write, true)
  assert_eq(c3_confirm.next_session_committed, true)
  // Replay confirm on already-committed session -> ZERO write
  let c4_dup = @core.ifc_ime_reduce(c3_confirm.next_phase, c3_confirm.next_session_id, c3_confirm.next_session_committed, true, 4, true, false, false, false)
  assert_eq(c4_dup.emit_write, false)

  // U5: History warmup & versionless stream-store gates
  assert_eq(@core.ifc_history_row_merge_decision(true, false, 5L, 4L, 100L, 200L), 0)
  assert_eq(@core.ifc_history_row_merge_decision(false, false, 5L, 4L, 100L, 200L), 0)
  assert_eq(@core.ifc_history_row_merge_decision(false, false, 4L, 5L, 100L, 200L), 1)
  assert_eq(@core.ifc_stream_persisted_merge_decision(true, 4L, 1L, false, 0L, false), 0)
  assert_eq(@core.ifc_stream_persisted_merge_decision(true, 4L, 1L, true, 5L, false), 1)

  // Direct witnesses for all 5 generated IFC DSL reducers
  let r1 = @core.ifc_dsl_apply_authored_op(s1, 404L, true)
  assert_eq(r1.write_plan_kind, 1)
  assert_eq(r1.next.authored_body_hash, 404L)
  let r2 = @core.ifc_dsl_apply_verified_checkpoint(s1, 505L, 9L, 7)
  assert_eq(r2.write_plan_kind, 0)
  assert_eq(r2.next.committed_version, 9L)
  let r3 = @core.ifc_dsl_ingest_history_warmup(s1, 12L, 3L)
  assert_eq(r3.write_plan_kind, 0)
  let r4 = @core.ifc_dsl_ingest_persistence_ack(s1, 6L)
  assert_eq(r4.write_plan_kind, 0)
  let r5 = @core.ifc_dsl_ingest_runtime_projection(s1, 2, true, 20L)
  assert_eq(r5.write_plan_kind, 0)
}

///|
test "formal_witness_eval_trace_memory_anti_bloat_and_dream_policy" {
  // eval_trace.mbt: monoid identity, saturation, causal attachment, surface exclusivity
  let folded = @core.eval_trace_monoid_fold(100L, 2, 1, 10, 3, 250L, 4, 2, 5, 1)
  assert_eq(folded.duration_ms, 350L)
  assert_eq(folded.action_count, 6)
  assert_eq(folded.turn_count, 3)
  assert_eq(folded.added_lines, 15)
  assert_eq(folded.removed_lines, 4)
  let clamped = @core.eval_trace_monoid_fold(-5L, -1, -1, -1, -1, 90_000_000_000L, 2_000_000_000, 1, 1, 1)
  assert_eq(clamped.duration_ms, 86_400_000_000L)
  assert_eq(clamped.action_count, 1_000_000_000)
  let sat = @core.eval_trace_monoid_fold(80_000_000_000L, 900_000_000, 1, 0, 0, 80_000_000_000L, 900_000_000, 0, 0, 0)
  assert_eq(sat.duration_ms, 86_400_000_000L)
  assert_eq(sat.action_count, 1_000_000_000)
  assert_eq(@core.eval_trace_attach_slot(true, true, true, true, true), 1)
  assert_eq(@core.eval_trace_attach_slot(false, true, true, true, true), 2)
  assert_eq(@core.eval_trace_attach_slot(false, false, true, true, true), 3)
  assert_eq(@core.eval_trace_attach_slot(false, false, false, true, true), 4)
  assert_eq(@core.eval_trace_attach_slot(false, false, false, false, true), 5)
  assert_eq(@core.eval_trace_attach_slot(false, false, false, false, false), 0)
  assert_eq(@core.eval_trace_surface_mode(true, true, true), 0)
  assert_eq(@core.eval_trace_surface_mode(false, true, true), 1)
  assert_eq(@core.eval_trace_surface_mode(false, false, false), 2)

  // memory_anti_bloat.mbt: one-shot Norn auto-retire & page write budget
  assert_eq(@core.memory_norn_auto_retire_decision(false, true, false, true, false, false, 90_000_000L, 86_400_000L), 0)
  assert_eq(@core.memory_norn_auto_retire_decision(true, true, false, true, false, false, 1000L, 86_400_000L), 0)
  assert_eq(@core.memory_norn_auto_retire_decision(true, true, false, true, true, false, 90_000_000L, 86_400_000L), 1)
  assert_eq(@core.memory_norn_auto_retire_decision(true, true, false, true, false, true, 90_000_000L, 86_400_000L), 1)
  assert_eq(@core.memory_norn_auto_retire_decision(true, true, false, true, false, false, 90_000_000L, 86_400_000L), 2)
  assert_eq(@core.memory_page_write_budget_decision(false, true, true, true, true, true), 0)
  assert_eq(@core.memory_page_write_budget_decision(true, true, true, true, false, false), 2)
  assert_eq(@core.memory_page_write_budget_decision(true, false, false, false, true, false), 2)
  assert_eq(@core.memory_page_write_budget_decision(true, true, false, false, false, true), 1)
  assert_eq(@core.memory_page_write_budget_decision(true, false, false, false, false, false), 0)

  // memory_dream_policy.mbt: scheduling & proposal apply guardrails
  assert_eq(@core.memory_dream_schedule_decision(false, true, 1000L, 100L, false, false, 0, 3, true), 0)
  assert_eq(@core.memory_dream_schedule_decision(true, true, 1000L, 100L, true, true, 0, 3, true), 1)
  assert_eq(@core.memory_dream_schedule_decision(true, false, 10L, 100L, false, true, 3, 3, false), 5)
  assert_eq(@core.memory_dream_schedule_decision(true, false, 1000L, 100L, false, false, 0, 3, true), 2)
  assert_eq(@core.memory_dream_schedule_decision(true, true, 1000L, 100L, false, false, 3, 3, false), 4)
  assert_eq(@core.memory_dream_schedule_decision(true, true, 50L, 100L, false, false, 0, 3, true), 3)
  assert_eq(@core.memory_dream_schedule_decision(true, true, 1000L, 100L, false, false, 0, 3, true), 5)
  assert_eq(@core.memory_dream_proposal_guard(0, false, false, false, false, true, false, false, true, false), 0)
  assert_eq(@core.memory_dream_proposal_guard(0, true, false, false, true, true, false, false, true, false), 1)
  assert_eq(@core.memory_dream_proposal_guard(2, true, false, false, false, false, false, false, false, true), 1)
  assert_eq(@core.memory_dream_proposal_guard(0, true, false, false, false, true, true, false, true, false), 2)
  assert_eq(@core.memory_dream_proposal_guard(0, true, true, false, false, true, false, false, true, false), 3)
  assert_eq(@core.memory_dream_proposal_guard(0, true, false, false, false, true, false, false, true, false), 4)
  assert_eq(@core.memory_dream_proposal_guard(3, true, false, false, false, true, false, false, false, false), 3)
  assert_eq(@core.memory_dream_proposal_guard(1, true, false, false, false, true, false, false, false, false), 4)
}

///|
test "formal_witness_remaining_public_core_functions" {
  // attention.mbt remaining public functions
  assert_eq(@core.attention_is_active_verb(0), false)
  assert_eq(@core.attention_is_active_verb(2), true)
  assert_eq(@core.attention_is_busy_verb(2), false)
  assert_eq(@core.attention_is_busy_verb(4), true)
  assert_eq(@core.attention_clamp_since(-10L, 100L), 0L)
  assert_eq(@core.attention_clamp_since(500L, 100L), 100L)
  assert_eq(@core.attention_clamp_since(40L, 100L), 40L)
  assert_eq(@core.attention_leave_keeps_prev(true, true, false), true)
  assert_eq(@core.attention_leave_keeps_prev(true, true, true), false)
  assert_eq(@core.attention_should_keep_channel_presence(0, true, false), false)
  assert_eq(@core.attention_should_keep_channel_presence(0, true, true), true)
  assert_eq(@core.attention_should_keep_channel_presence(4, true, true), true)
  assert_eq(@core.attention_is_presence_alive(true, 1000L, 500L, 600L), true)
  assert_eq(@core.attention_is_presence_alive(true, 2000L, 500L, 600L), false)
  assert_eq(@core.attention_is_presence_alive(false, 2000L, 500L, 600L), true)

  // block_session.mbt remaining public functions
  assert_eq(@core.block_session_should_refill_after_wait(true, false, false), true)
  assert_eq(@core.block_session_should_refill_after_wait(false, false, false), false)
  assert_eq(@core.block_session_should_refill_after_wait(false, true, false), true)
  assert_eq(@core.block_session_flush_action(true, true, false, true, false, true, false, false), 3)
  assert_eq(@core.block_session_post_commit_dirty(true, true, true, true), false)
  assert_eq(@core.block_session_post_commit_dirty(false, false, true, true), true)
  assert_eq(@core.block_session_post_commit_dirty(true, true, false, true), true)
  assert_eq(@core.block_session_crdt_reconnect_action(false, true, true), 0)
  assert_eq(@core.block_session_crdt_reconnect_action(true, true, true), 0)
  assert_eq(@core.block_session_crdt_reconnect_action(true, true, false), 1)

  // draft_algebra.mbt remaining public functions
  assert_eq(@core.draft_clamp_cursor(-3, 10), 0)
  assert_eq(@core.draft_clamp_cursor(15, 10), 10)
  assert_eq(@core.draft_clamp_cursor(5, 10), 5)
  assert_eq(@core.draft_should_clear_reply_on_recall(true, true), true)
  assert_eq(@core.draft_should_clear_reply_on_recall(true, false), false)
  assert_eq(@core.draft_normalize_write_target_mode(false, 1), 0)
  assert_eq(@core.draft_normalize_write_target_mode(true, 2), 2)
  assert_eq(@core.draft_normalize_write_target_mode(true, 9), 0)

  // github_fact, history_window, live_block_draft, live_insert_owner, live_media_buffer
  assert_eq(@core.gh_pr_ci_is_terminal(true, true), false)
  assert_eq(@core.gh_pr_ci_is_terminal(false, true), true)
  assert_eq(@core.gh_workflow_should_alert(true, false), true)
  assert_eq(@core.gh_workflow_should_alert(true, true), false)
  assert_eq(@core.history_should_retain_window(true, 0, 5000L, 0L, 100L), true)
  assert_eq(@core.history_should_retain_window(false, 3, 50L, 0L, 100L), true)
  assert_eq(@core.history_should_retain_window(false, 3, 500L, 0L, 100L), false)
  assert_eq(@core.live_draft_effective_expiry(1000L, true, 5000L, 600L), 5000L)
  assert_eq(@core.live_draft_effective_expiry(1000L, false, 0L, 600L), 1600L)
  assert_eq(@core.live_insert_shows_editor(1), true)
  assert_eq(@core.live_insert_shows_editor(3), false)
  assert_eq(@core.live_insert_suppresses_timeline_row(1), true)
  assert_eq(@core.live_insert_suppresses_timeline_row(3), false)
  assert_eq(@core.live_media_editor_owns(1, true), true)
  assert_eq(@core.live_media_editor_owns(3, true), false)
  assert_eq(@core.live_media_timeline_owns(3, true, true), true)
  assert_eq(@core.live_media_timeline_owns(1, true, true), false)

  // message_position, pr_lifecycle, presence_merge
  assert_eq(@core.position_clamp_max_len(100, 64), 64)
  assert_eq(@core.position_clamp_max_len(-5, 64), 1)
  assert_eq(@core.pr_slip_collapsed_prefix_count(10, 3), 7)
  assert_eq(@core.pr_slip_collapsed_prefix_count(2, 3), 0)
  assert_eq(@core.pr_slip_tail_visible_row_count(10, 3, false), 4)
  assert_eq(@core.pr_slip_tail_visible_row_count(2, 3, false), 2)
  assert_eq(@core.pr_slip_tail_visible_row_count(10, 3, true), 10)
  assert_eq(@core.presence_report_applies(false, true, 1000L, true, 500L), false)
  assert_eq(@core.presence_report_applies(false, true, 1000L, true, 1500L), true)
}

///|
test "desktop_updater_lifecycle covers singleflight, failure recovery, check admission, and manual context" {
  // Init disabled
  let disabled = @core.desktop_updater_init_step(0, 0, false, false, 0)
  assert_eq(disabled.next_init_phase, 3)
  assert_eq(disabled.should_run_setup, false)
  assert_eq(disabled.wait_in_flight, false)
  assert_eq(disabled.next_status, 8)
  assert_eq(disabled.status_changed, true)

  // Init begin while quitting stays uninit
  let quitting_begin = @core.desktop_updater_init_step(0, 0, true, true, 0)
  assert_eq(quitting_begin.next_init_phase, 0)
  assert_eq(quitting_begin.should_run_setup, false)

  // Init begin normal -> initializing; concurrent begin waits
  let begin = @core.desktop_updater_init_step(0, 0, true, false, 0)
  assert_eq(begin.next_init_phase, 1)
  assert_eq(begin.should_run_setup, true)
  let concurrent = @core.desktop_updater_init_step(1, 0, true, false, 1)
  assert_eq(concurrent.next_init_phase, 1)
  assert_eq(concurrent.should_run_setup, false)
  assert_eq(concurrent.wait_in_flight, true)

  // Begin when already ready/disabled is a no-op
  let already_ready = @core.desktop_updater_init_step(2, 0, true, false, 0)
  assert_eq(already_ready.next_init_phase, 2)
  assert_eq(already_ready.should_run_setup, false)
  assert_eq(already_ready.wait_in_flight, false)

  // Init succeeded while idle updates idle message; while checking preserves checking
  let ok_idle = @core.desktop_updater_init_step(1, 1, true, false, 0)
  assert_eq(ok_idle.next_init_phase, 2)
  assert_eq(ok_idle.status_changed, true)
  let ok_checking = @core.desktop_updater_init_step(1, 1, true, false, 1)
  assert_eq(ok_checking.next_init_phase, 2)
  assert_eq(ok_checking.next_status, 1)
  assert_eq(ok_checking.status_changed, false)
  let ok_quitting = @core.desktop_updater_init_step(1, 1, true, true, 0)
  assert_eq(ok_quitting.next_init_phase, 0)
  assert_eq(ok_quitting.status_changed, false)

  // Init failed / aborted resets to uninit so retry succeeds
  let failed = @core.desktop_updater_init_step(1, 2, true, false, 1)
  assert_eq(failed.next_init_phase, 0)
  assert_eq(failed.status_changed, false)
  let aborted = @core.desktop_updater_init_step(1, 3, true, true, 0)
  assert_eq(aborted.next_init_phase, 0)

  // Check admission precedence
  assert_eq(@core.desktop_updater_check_admission(false, 0, false, true).decision, 1)
  assert_eq(@core.desktop_updater_check_admission(true, 4, false, true).decision, 2)
  assert_eq(@core.desktop_updater_check_admission(true, 3, false, true).decision, 3)
  assert_eq(@core.desktop_updater_check_admission(true, 2, false, true).decision, 4)
  let dup = @core.desktop_updater_check_admission(true, 1, true, true)
  assert_eq(dup.decision, 5)
  assert_eq(dup.show_manual_notice, true)
  assert_eq(dup.next_checking, true)
  let admit = @core.desktop_updater_check_admission(true, 0, false, false)
  assert_eq(admit.decision, 0)
  assert_eq(admit.show_manual_notice, false)
  assert_eq(admit.next_checking, true)

  // Event transitions and manual recovery preservation
  let avail = @core.desktop_updater_event_step(0, true, false, 1)
  assert_eq(avail.next_status, 3)
  assert_eq(avail.next_manual_check, false)
  assert_eq(avail.next_manual_download, true)
  assert_eq(avail.notify_user, true)

  let not_avail = @core.desktop_updater_event_step(1, true, true, 1)
  assert_eq(not_avail.next_status, 6)
  assert_eq(not_avail.next_manual_download, false)
  assert_eq(not_avail.notify_user, true)

  let downloaded = @core.desktop_updater_event_step(2, false, true, 3)
  assert_eq(downloaded.next_status, 4)
  assert_eq(downloaded.next_manual_download, true)
  assert_eq(downloaded.notify_user, true)

  let err_recovery = @core.desktop_updater_event_step(3, false, true, 4)
  assert_eq(err_recovery.next_status, 7)
  assert_eq(err_recovery.show_recovery_dialog, true)
  assert_eq(err_recovery.next_manual_download, false)
  let err_quiet = @core.desktop_updater_event_step(3, false, false, 1)
  assert_eq(err_quiet.show_recovery_dialog, false)
  let err_installing = @core.desktop_updater_event_step(3, false, false, 5)
  assert_eq(err_installing.show_recovery_dialog, true)

  let install_ok = @core.desktop_updater_event_step(4, false, true, 4)
  assert_eq(install_ok.next_status, 5)
  assert_eq(install_ok.next_manual_download, true)
  let install_noop = @core.desktop_updater_event_step(4, false, false, 0)
  assert_eq(install_noop.next_status, 0)
}

test "region window render: top spacer conservation and per-block reveal isolation" {
  // 1) Initial under-filled screen with older history anchors tail at bottom via top spacer
  let init_under = @core.timeline_top_spacer_anchor_step_x10(
    8000, 3000, 0, 0, 1000, 0, true, false, false,
  )
  assert_eq(init_under.top_spacer_after_x10, 5000)
  assert_eq(init_under.scroll_top_after_x10, 0)
  assert_eq(init_under.spacer_retained, true)

  // 2) Short conversation confirmed no older history before first reveal stays top-aligned
  let init_short = @core.timeline_top_spacer_anchor_step_x10(
    8000, 3000, 0, 0, 1000, 0, false, false, false,
  )
  assert_eq(init_short.top_spacer_after_x10, 0)
  assert_eq(init_short.spacer_retained, false)

  // 3) Only a pending page may occupy the last 80px of the viewport.
  let pending = @core.timeline_top_spacer_anchor_step_x10(
    8000, 3000, 5000, 0, 1000, 4200, true, true, false,
  )
  assert_eq(pending.top_spacer_after_x10, 800)
  assert_eq(pending.anchor_viewport_y_after_x10, 6000)
  let last_page_under = @core.timeline_top_spacer_anchor_step_x10(
    8000, 3000, 5000, 0, 1000, 4200, false, true, false,
  )
  assert_eq(last_page_under.top_spacer_after_x10, 0)
  assert_eq(last_page_under.scroll_top_after_x10, 0)
  assert_eq(last_page_under.anchor_viewport_y_after_x10, 5200)
  assert_eq(last_page_under.spacer_retained, false)
  // Growth below the anchor, or a smaller viewport, cannot make the reserve scrollable.
  let growing_reply = @core.timeline_top_spacer_anchor_step_x10(
    8000, 7400, 5000, 0, 1000, 0, true, true, false,
  )
  assert_eq(growing_reply.top_spacer_after_x10, 600)
  assert_eq(growing_reply.scroll_top_after_x10, 0)
  let resized = @core.timeline_top_spacer_anchor_step_x10(
    2400, 3000, 5000, 0, 1000, 0, true, true, true,
  )
  assert_eq(resized.top_spacer_after_x10, 0)

  // 4) Cross-threshold overflow from under-filled (500px spacer, 700px prepend => 0 spacer + 200px scrollTop, 0px drift)
  let cross_overflow = @core.timeline_top_spacer_anchor_step_x10(
    8000, 3000, 5000, 0, 1000, 7000, true, true, false,
  )
  assert_eq(cross_overflow.top_spacer_after_x10, 0)
  assert_eq(cross_overflow.scroll_top_after_x10, 2000)
  assert_eq(cross_overflow.anchor_viewport_y_after_x10, cross_overflow.anchor_viewport_y_before_x10)
  assert_eq(cross_overflow.spacer_retained, false)

  // 5) Full-height prepend: pure scrollTop compensation, 0px drift
  let full_prepend = @core.timeline_top_spacer_anchor_step_x10(
    8000, 12000, 0, 1500, 2500, 4200, true, true, false,
  )
  assert_eq(full_prepend.top_spacer_after_x10, 0)
  assert_eq(full_prepend.scroll_top_after_x10, 5700)
  assert_eq(full_prepend.anchor_viewport_y_after_x10, full_prepend.anchor_viewport_y_before_x10)

  // 6) User scrolling yields scrollTop (both with spacer and without)
  let user_scroll_spacer = @core.timeline_top_spacer_anchor_step_x10(
    8000, 3000, 5000, 100, 1000, 7000, true, true, true,
  )
  assert_eq(user_scroll_spacer.scroll_top_after_x10, 100)
  let user_scroll_full = @core.timeline_top_spacer_anchor_step_x10(
    8000, 12000, 0, 1500, 2500, 4200, true, true, true,
  )
  assert_eq(user_scroll_full.scroll_top_after_x10, 1500)

  // 7) Short revealed conversation with no spacer growing past vs under viewport
  let short_overflow = @core.timeline_top_spacer_anchor_step_x10(
    8000, 3000, 0, 0, 1000, 6000, false, true, false,
  )
  assert_eq(short_overflow.scroll_top_after_x10, 1000)
  let short_still_under = @core.timeline_top_spacer_anchor_step_x10(
    8000, 3000, 0, 0, 1000, 2000, false, true, false,
  )
  assert_eq(short_still_under.scroll_top_after_x10, 0)

  // 8) Per-block reveal policy: hold -> reveal_final / reveal_failed / collapsed
  let hold = @core.channel_block_reveal_policy(false, false, false, false, 1, 1, 0, 0, false)
  assert_eq(hold.action, 0)
  assert_eq(hold.allow_layout_mutation, false)
  assert_eq(hold.next_revealed, false)

  let ready = @core.channel_block_reveal_policy(false, true, false, false, 1, 1, 0, 0, false)
  assert_eq(ready.action, 1)
  assert_eq(ready.allow_layout_mutation, true)
  assert_eq(ready.next_revealed, true)

  let collapsed = @core.channel_block_reveal_policy(false, false, false, true, 1, 1, 0, 0, false)
  assert_eq(collapsed.action, 1)

  let failed = @core.channel_block_reveal_policy(false, false, true, false, 1, 1, 0, 0, false)
  assert_eq(failed.action, 2)
  assert_eq(failed.next_revealed, true)

  // 9) Late async arrival for Block A while Block B streams (same version & stream progress on A) => frozen!
  let late_a = @core.channel_block_reveal_policy(true, true, false, false, 3, 3, 120, 120, false)
  assert_eq(late_a.action, 3)
  assert_eq(late_a.allow_layout_mutation, false)
  assert_eq(late_a.is_real_block_write, false)

  // 10) Real AI stream progress on Block B (same version, higher stream_progress) => allowed!
  let stream_b = @core.channel_block_reveal_policy(true, true, false, false, 3, 3, 120, 165, false)
  assert_eq(stream_b.action, 1)
  assert_eq(stream_b.allow_layout_mutation, true)
  assert_eq(stream_b.is_real_block_write, true)

  // 11) Real version bump with failed/pending dep & manual retry exit
  let bump_failed = @core.channel_block_reveal_policy(true, false, true, false, 3, 4, 0, 0, false)
  assert_eq(bump_failed.action, 2)
  let bump_pending = @core.channel_block_reveal_policy(true, false, false, false, 3, 4, 0, 0, false)
  assert_eq(bump_pending.action, 3)
  let manual_retry = @core.channel_block_reveal_policy(true, true, false, false, 3, 3, 0, 0, true)
  assert_eq(manual_retry.action, 1)
  assert_eq(manual_retry.allow_layout_mutation, true)
}

///|
test "cold_start_list_paint_policy: zero frame-0 skeleton flash, zero blank virtual frame, monotonic live takeover" {
  // Frame 0 while cache is resolving: wait silently, never flash skeleton
  let wait0 = @core.cold_start_list_paint_policy(false, 0, false, 0, 0, true, false, false, 40)
  assert_eq(wait0.source, 4)
  assert_eq(wait0.show_skeleton, false)
  assert_eq(wait0.render_mode, 0)

  // After skeleton delay with still no cache: show skeleton
  let skel = @core.cold_start_list_paint_policy(false, 0, false, 0, 0, true, true, false, 40)
  assert_eq(skel.source, 5)
  assert_eq(skel.show_skeleton, true)

  // Cached large list BEFORE scrollRoot attaches: DirectFirstScreen (2), NEVER None (0)!
  let cached_large = @core.cold_start_list_paint_policy(false, 0, false, 0, 80, true, true, false, 40)
  assert_eq(cached_large.source, 2)
  assert_eq(cached_large.render_mode, 2)
  assert_eq(cached_large.show_skeleton, false)

  // Once scrollRoot attaches: VirtualList (3)
  let cached_virt = @core.cold_start_list_paint_policy(false, 0, false, 0, 80, true, true, true, 40)
  assert_eq(cached_virt.source, 2)
  assert_eq(cached_virt.render_mode, 3)

  // Held rows during Space refresh
  let held = @core.cold_start_list_paint_policy(false, 0, true, 12, 80, true, true, true, 40)
  assert_eq(held.source, 1)
  assert_eq(held.render_mode, 1)
  assert_eq(held.confirmed, true)

  let held_empty = @core.cold_start_list_paint_policy(false, 0, true, 0, 80, true, true, true, 40)
  assert_eq(held_empty.source, 3)
  assert_eq(held_empty.render_mode, 0)

  // Authoritative live rows take over monotonically
  let live = @core.cold_start_list_paint_policy(true, 10, true, 12, 80, false, true, true, 40)
  assert_eq(live.source, 0)
  assert_eq(live.render_mode, 1)
  assert_eq(live.confirmed, true)

  let live_empty = @core.cold_start_list_paint_policy(true, 0, true, 12, 80, false, true, true, 40)
  assert_eq(live_empty.source, 3)
  assert_eq(live_empty.render_mode, 0)
  assert_eq(live_empty.show_skeleton, false)
}

///|
test "comment_crystallize_transition: fail-closed status, peer/auto launch conservation, and self mode" {
  let already_resolving = @core.comment_crystallize_transition(1, true, 0, true, false, true)
  assert_eq(already_resolving.allowed, false)
  assert_eq(already_resolving.reject_code, 1)
  assert_eq(already_resolving.posts_trigger_message, false)

  let already_resolved = @core.comment_crystallize_transition(2, true, 0, true, false, true)
  assert_eq(already_resolved.allowed, false)
  assert_eq(already_resolved.reject_code, 2)

  let self_human = @core.comment_crystallize_transition(0, false, 2, false, false, true)
  assert_eq(self_human.allowed, false)
  assert_eq(self_human.reject_code, 3)

  let self_agent = @core.comment_crystallize_transition(0, true, 2, false, false, false)
  assert_eq(self_agent.allowed, true)
  assert_eq(self_agent.next_status, 1)
  assert_eq(self_agent.posts_trigger_message, false)
  assert_eq(self_agent.needs_launch, false)

  let no_channel = @core.comment_crystallize_transition(0, true, 0, true, false, false)
  assert_eq(no_channel.allowed, false)
  assert_eq(no_channel.reject_code, 4)

  let auto_with_peer = @core.comment_crystallize_transition(0, true, 0, true, false, true)
  assert_eq(auto_with_peer.allowed, true)
  assert_eq(auto_with_peer.posts_trigger_message, true)
  assert_eq(auto_with_peer.selects_peer_resolver, true)
  assert_eq(auto_with_peer.needs_launch, false)

  let auto_without_peer = @core.comment_crystallize_transition(0, true, 0, false, false, true)
  assert_eq(auto_without_peer.allowed, true)
  assert_eq(auto_without_peer.posts_trigger_message, true)
  assert_eq(auto_without_peer.selects_peer_resolver, false)
  assert_eq(auto_without_peer.needs_launch, true)

  let explicit_peer = @core.comment_crystallize_transition(0, true, 1, false, false, true)
  assert_eq(explicit_peer.allowed, true)
  assert_eq(explicit_peer.needs_launch, false)

  let explicit_auto = @core.comment_crystallize_transition(0, true, 1, false, true, true)
  assert_eq(explicit_auto.allowed, true)
  assert_eq(explicit_auto.needs_launch, true)
}

///|
test "task marker edits stay inside the selected source item and check its old state" {
  let source : FixedArray[Int] = [45, 32, 91, 32, 93, 10, 45, 32, 91, 88, 93]
  assert_eq(@core.task_checkbox_replacement(source, 0, 5, 3, false), 120)
  assert_eq(@core.task_checkbox_replacement(source, 6, 11, 9, true), 32)
  assert_eq(@core.task_checkbox_replacement(source, 6, 11, 9, false), -1)
  assert_eq(@core.task_checkbox_replacement(source, 0, 5, 3, true), -1)
  assert_eq(@core.task_checkbox_replacement(source, 0, 5, 9, true), -1)
  assert_eq(@core.task_checkbox_replacement(source, 6, 11, 3, false), -1)
  assert_eq(@core.task_checkbox_replacement(source, -1, 5, 3, false), -1)
  assert_eq(@core.task_checkbox_replacement(source, 0, 12, 3, false), -1)
  assert_eq(@core.task_checkbox_replacement(source, 6, 5, 3, false), -1)
  // The marker is visible but one of its brackets belongs to another span.
  assert_eq(@core.task_checkbox_replacement(source, 3, 5, 3, false), -1)
  assert_eq(@core.task_checkbox_replacement(source, 0, 4, 3, false), -1)
  assert_eq(@core.task_checkbox_replacement(source, 0, 5, 1, false), -1)
  assert_eq(@core.task_checkbox_replacement([91, 120, 93], 0, 3, 1, true), 32)
  assert_eq(@core.task_checkbox_replacement([91, 33, 93], 0, 3, 1, false), -1)
  assert_eq(@core.task_checkbox_replacement([91, 32, 41], 0, 3, 1, false), -1)
}

///|
test "frame dependencies retain incompatible and missing evidence across rows" {
  assert_eq(@core.channel_frame_dependency_step(0, true, 0L, 0L), 0)
  assert_eq(@core.channel_frame_dependency_step(0, true, -1L, -1L), 0)
  let missing = @core.channel_frame_dependency_step(0, false, 3L, -1L)
  assert_eq(missing, 1)
  assert_eq(@core.channel_frame_dependency_step(missing, true, 3L, 3L), 1)
  let stale = @core.channel_frame_dependency_step(missing, true, 3L, 2L)
  assert_eq(stale, 2)
  assert_eq(@core.channel_frame_dependency_step(stale, false, 3L, 3L), 2)
  assert_eq(@core.channel_frame_dependency_step(0, true, 3L, 4L), 2)
  assert_eq(@core.channel_frame_dependency_step(0, true, 3L, -1L), 2)
  assert_eq(@core.channel_frame_dependency_step(0, true, -2L, 0L), 2)
  assert_eq(@core.channel_frame_dependency_step(0, true, 1L, -2L), 2)
}

///|
test "frame requires the right visit, both watermarks, visible data and layout" {
  assert_eq(@core.decide_channel_frame(81L, 2L, true, 81L, 2L, 0, true, true, false, false), 2)
  assert_eq(@core.decide_channel_frame(81L, 2L, true, 80L, 2L, 0, true, true, false, false), 1)
  assert_eq(@core.decide_channel_frame(81L, 2L, true, 81L, 1L, 0, true, true, false, false), 1)
  assert_eq(@core.decide_channel_frame(81L, 2L, true, 81L, 2L, 2, true, true, false, false), 1)
  assert_eq(@core.decide_channel_frame(81L, 2L, true, 81L, 2L, 1, true, true, false, false), 0)
  assert_eq(@core.decide_channel_frame(81L, 2L, true, 81L, 2L, 0, false, true, false, false), 0)
  assert_eq(@core.decide_channel_frame(81L, 2L, false, -1L, -1L, 0, true, true, false, false), 0)
  assert_eq(@core.decide_channel_frame(81L, 2L, true, 81L, 2L, 0, true, false, false, false), 0)
  assert_eq(@core.decide_channel_frame(81L, 2L, true, 81L, 2L, 0, true, true, true, false), 0)
  assert_eq(@core.decide_channel_frame(81L, 2L, true, 80L, 1L, 2, true, false, true, true), 3)
  assert_eq(@core.decide_channel_frame(-2L, 2L, true, 81L, 2L, 0, true, true, false, false), 1)
  assert_eq(@core.decide_channel_frame(81L, -2L, true, 81L, 2L, 0, true, true, false, false), 1)
}

///|
test "cold_start_open_bundle_admission enforces fail-closed revision and exact-tail sidecar rules" {
  let exact = @core.cold_start_open_bundle_admission(true, true, true, 7, 7, 7, 120, 120, 120)
  assert_eq(exact.admit_channel_metadata, true)
  assert_eq(exact.admit_window_sidecars, true)
  assert_eq(exact.admit_immutable_revisions, true)
  assert_eq(exact.admit_page_documents, true)

  let appended = @core.cold_start_open_bundle_admission(true, true, true, 7, 7, 7, 120, 120, 125)
  assert_eq(appended.admit_channel_metadata, true)
  assert_eq(appended.admit_window_sidecars, false)
  assert_eq(appended.admit_immutable_revisions, true)
  assert_eq(appended.admit_page_documents, true)

  let rev_moved = @core.cold_start_open_bundle_admission(true, true, true, 7, 7, 8, 120, 120, 120)
  assert_eq(rev_moved.admit_channel_metadata, false)
  assert_eq(rev_moved.admit_window_sidecars, false)
  assert_eq(rev_moved.admit_immutable_revisions, false)
  assert_eq(rev_moved.admit_page_documents, false)

  let wrong_owner = @core.cold_start_open_bundle_admission(false, true, true, 7, 7, 7, 120, 120, 120)
  assert_eq(wrong_owner.admit_channel_metadata, false)
  assert_eq(wrong_owner.admit_window_sidecars, false)

  let bundle_rev_mismatch = @core.cold_start_open_bundle_admission(true, true, true, 7, 6, 7, 120, 120, 120)
  assert_eq(bundle_rev_mismatch.admit_channel_metadata, false)
  assert_eq(bundle_rev_mismatch.admit_window_sidecars, false)
}

///|
test "native deletion preserves the target or a directional caret" {
  assert_eq(@core.ifc_native_delete_start(8, 4, 5, 5, true), 1)
  assert_eq(@core.ifc_native_delete_start(8, 4, 1, 1, false), 1)
  assert_eq(@core.ifc_native_delete_start(8, 4, 1, 5, true), 1)
  assert_eq(@core.ifc_native_delete_start(8, 8, 3, 3, true), 3)
  assert_eq(@core.ifc_native_delete_start(8, 3, 1, 5, true), -1)
  assert_eq(@core.ifc_native_delete_start(8, 3, 4, 4, true), -1)
  assert_eq(@core.ifc_native_delete_start(8, 3, 4, 4, false), -1)
  assert_eq(@core.ifc_native_delete_start(8, 9, 4, 4, true), -1)
  assert_eq(@core.ifc_native_delete_start(8, 4, 7, 9, true), -1)
}

///|
test "channel_load_cost algebra enforces union-bound P95, correlation-free races, unaccounted gaps, and batch row caps" {
  let stage_a = @core.load_stage_linear_bound(2000L, 4000L, 1000L, 250L, 20L, 10L, 30L, 150)
  assert_eq(stage_a.lower_us, 2000L)
  assert_eq(stage_a.upper_us, 10300L)
  assert_eq(stage_a.tail_viol_bps, 150)

  // Counterexample from #164: two serial stages each 10 ms at P95 (500 bps = 5% slow)
  // have combined union-bound violation 1,000 bps (10% > 5% P95 budget) -> UNVERIFIED_GAP!
  let serial_two_p95 = @core.load_compose_serial(5000L, 10000L, 500, 5000L, 10000L, 500)
  assert_eq(serial_two_p95.lower_us, 10000L)
  assert_eq(serial_two_p95.upper_us, 20000L)
  assert_eq(serial_two_p95.tail_viol_bps, 1000)
  let gap_from_tail = @core.load_decide_quantile_budget(
    serial_two_p95.lower_us,
    serial_two_p95.upper_us,
    serial_two_p95.tail_viol_bps,
    0,
    20000L,
    20000L,
    50000L,
    500,
  )
  assert_eq(gap_from_tail.verdict, 1)

  // Saturation of union-bound bps at 10,000
  let saturated = @core.load_compose_serial(1000L, 2000L, 7000, 1000L, 2000L, 6000)
  assert_eq(saturated.tail_viol_bps, 10000)

  // Parallel all-required composition
  let par_all1 = @core.load_compose_parallel_all(10000L, 22000L, 100, 8000L, 18000L, 150)
  assert_eq(par_all1.lower_us, 10000L)
  assert_eq(par_all1.upper_us, 22000L)
  assert_eq(par_all1.tail_viol_bps, 250)
  let par_all2 = @core.load_compose_parallel_all(4000L, 9000L, 6000, 12000L, 25000L, 5500)
  assert_eq(par_all2.lower_us, 12000L)
  assert_eq(par_all2.upper_us, 25000L)
  assert_eq(par_all2.tail_viol_bps, 10000)

  // Parallel race (local cache ready vs slow network; tie-break; one-branch; neither-branch)
  let race_cache_wins = @core.load_compose_parallel_race(3000L, 18000L, 100, 54000L, 160000L, 200, 500)
  assert_eq(race_cache_wins.lower_us, 3000L)
  assert_eq(race_cache_wins.upper_us, 18000L)
  assert_eq(race_cache_wins.tail_viol_bps, 100)

  let race_b_faster = @core.load_compose_parallel_race(20000L, 35000L, 200, 15000L, 25000L, 150, 500)
  assert_eq(race_b_faster.upper_us, 25000L)
  let race_tie_a = @core.load_compose_parallel_race(10000L, 20000L, 100, 10000L, 20000L, 200, 500)
  assert_eq(race_tie_a.tail_viol_bps, 100)
  let race_tie_b = @core.load_compose_parallel_race(10000L, 20000L, 300, 10000L, 20000L, 120, 500)
  assert_eq(race_tie_b.tail_viol_bps, 120)
  let race_only_a = @core.load_compose_parallel_race(5000L, 22000L, 200, 50000L, 90000L, 900, 500)
  assert_eq(race_only_a.upper_us, 22000L)
  let race_only_b = @core.load_compose_parallel_race(50000L, 90000L, 900, 5000L, 24000L, 250, 500)
  assert_eq(race_only_b.upper_us, 24000L)
  let race_neither1 = @core.load_compose_parallel_race(10000L, 80000L, 700, 12000L, 60000L, 900, 500)
  assert_eq(race_neither1.upper_us, 80000L)
  assert_eq(race_neither1.tail_viol_bps, 700)
  let race_neither2 = @core.load_compose_parallel_race(15000L, 40000L, 950, 10000L, 95000L, 650, 500)
  assert_eq(race_neither2.upper_us, 95000L)
  assert_eq(race_neither2.tail_viol_bps, 650)

  // Budget verdicts: Verified (0), UnverifiedGap from unaccounted 3,010 ms (#166) (1), Infeasible cold network (2)
  let verified = @core.load_decide_quantile_budget(4000L, 28000L, 200, 50, 26000L, 26000L, 50000L, 500)
  assert_eq(verified.verdict, 0)
  assert_eq(verified.unaccounted_us, 0L)

  let unmodeled_gap = @core.load_decide_quantile_budget(4000L, 25000L, 100, 0, 3224000L, 214000L, 50000L, 500)
  assert_eq(unmodeled_gap.verdict, 1)
  assert_eq(unmodeled_gap.unaccounted_us, 3010000L)

  let over_bps = @core.load_decide_quantile_budget(4000L, 25000L, 6000, 6000, 20000L, 25000L, 50000L, 500)
  assert_eq(over_bps.verdict, 1)
  assert_eq(over_bps.total_viol_bps, 10000)

  let infeasible_net = @core.load_decide_quantile_budget(54000L, 158000L, 200, 0, 158000L, 158000L, 50000L, 500)
  assert_eq(infeasible_net.verdict, 2)

  // Cross-component batch row-cap verification (kills 16 * 2000 > 10000 and per_page < 2000)
  assert_eq(@core.load_verify_batch_row_cap(16, 2000, 2000, true, 10000), false)
  assert_eq(@core.load_verify_batch_row_cap(16, 2000, 1000, false, 0), false)
  assert_eq(@core.load_verify_batch_row_cap(16, 2000, 2000, false, 0), true)
  assert_eq(@core.load_verify_batch_row_cap(16, 2000, 2000, true, 32000), true)

  // Counterexample #188-A: asymmetric WS bare-messages vs HTTP preload openBundle race
  let dropped_bundle = @core.load_compose_asymmetric_race(
    18000L, 483000L, 150, 54000L, 3200000L, 300, 36000L, 600000L, 200, false, 500,
  )
  assert_eq(dropped_bundle.lower_us, 72000L)
  assert_eq(dropped_bundle.upper_us, 3683000L)
  assert_eq(dropped_bundle.tail_viol_bps, 450)
  let preserved_bundle = @core.load_compose_asymmetric_race(
    18000L, 483000L, 150, 54000L, 3200000L, 300, 36000L, 600000L, 200, true, 500,
  )
  assert_eq(preserved_bundle.lower_us, 36000L)
  assert_eq(preserved_bundle.upper_us, 600000L)
  assert_eq(preserved_bundle.tail_viol_bps, 200)

  // Counterexample #188-C: pinned opening watermark stops active-streaming revision livelock
  let pin_entry = @core.pin_opening_required_version(false, false, -1L, -1L, 140L, 500L)
  assert_eq(pin_entry.head, 140L)
  assert_eq(pin_entry.revision, 500L)
  let pin_streaming = @core.pin_opening_required_version(true, false, pin_entry.head, pin_entry.revision, 145L, 512L)
  assert_eq(pin_streaming.head, 140L)
  assert_eq(pin_streaming.revision, 500L)
  assert_eq(@core.decide_channel_frame(pin_streaming.head, pin_streaming.revision, true, 140L, 500L, 0, true, true, false, false), 2)
  let pin_from_provisional = @core.pin_opening_required_version(true, false, -1L, -1L, 140L, 500L)
  assert_eq(pin_from_provisional.head, 140L)
  assert_eq(pin_from_provisional.revision, 500L)
  let pin_after_reveal = @core.pin_opening_required_version(true, true, 140L, 500L, 150L, 520L)
  assert_eq(pin_after_reveal.head, 140L)
  assert_eq(pin_after_reveal.revision, 500L)

  // Opening-context readiness trichotomy
  assert_eq(@core.opening_context_readiness(true, 0, 0, 0, 0, 0), 0)
  assert_eq(@core.opening_context_readiness(false, 0, 0, 0, 0, 0), 2)
  assert_eq(@core.opening_context_readiness(true, 2, 0, 0, 0, 0), 2)
  assert_eq(@core.opening_context_readiness(true, 0, 1, 0, 0, 0), 2)
  assert_eq(@core.opening_context_readiness(true, 0, 0, 0, 1, 0), 2)
  assert_eq(@core.opening_context_readiness(true, 1, 0, 0, 0, 0), 1)
  assert_eq(@core.opening_context_readiness(true, 0, 0, 2, 0, 0), 1)
  assert_eq(@core.opening_context_readiness(true, 0, 0, 0, 0, 3), 1)
  assert_eq(@core.opening_context_readiness(true, 1, 1, 1, 0, 1), 2)

  // Priority-ordered opening bundle doc budget conservation
  let b_all = @core.opening_bundle_doc_budget(2, 3, 4, 12)
  assert_eq(b_all.take_edited, 2)
  assert_eq(b_all.take_embeds, 3)
  assert_eq(b_all.take_inline_reqs, 4)
  assert_eq(b_all.total, 9)
  let b_cap_edited = @core.opening_bundle_doc_budget(10, 4, 4, 6)
  assert_eq(b_cap_edited.take_edited, 6)
  assert_eq(b_cap_edited.take_embeds, 0)
  assert_eq(b_cap_edited.take_inline_reqs, 0)
  assert_eq(b_cap_edited.total, 6)
  let b_cap_embed = @core.opening_bundle_doc_budget(2, 5, 4, 5)
  assert_eq(b_cap_embed.take_edited, 2)
  assert_eq(b_cap_embed.take_embeds, 3)
  assert_eq(b_cap_embed.take_inline_reqs, 0)
  assert_eq(b_cap_embed.total, 5)
  let b_cap_inline = @core.opening_bundle_doc_budget(2, 2, 6, 7)
  assert_eq(b_cap_inline.take_edited, 2)
  assert_eq(b_cap_inline.take_embeds, 2)
  assert_eq(b_cap_inline.take_inline_reqs, 3)
  assert_eq(b_cap_inline.total, 7)

  // Shared-read ownership across background lane exit vs active foreground readers
  assert_eq(@core.opening_shared_read_continue(false, true, 1), 1)
  assert_eq(@core.opening_shared_read_continue(false, false, 0), 0)
  assert_eq(@core.opening_shared_read_continue(true, true, 1), 0)
  assert_eq(@core.opening_shared_read_continue(true, false, 0), 2)

  // Counterexample #204: 3x pre-paint React commit amplification + unpooled portal listeners + sync EditorView.destroy + MessageChannel preempt
  let single_commit = @core.load_stage_frame0_commit_bound(2000L, 14600L, 1, 0L, 25L, 0L, 0L, 150)
  assert_eq(single_commit.lower_us, 2000L)
  assert_eq(single_commit.upper_us, 14600L)
  assert_eq(single_commit.tail_viol_bps, 150)
  let double_commit = @core.load_stage_frame0_commit_bound(2000L, 14600L, 2, 0L, 25L, 0L, 12100L, 150)
  assert_eq(double_commit.upper_us, 41300L)
  let amplified_commit = @core.load_stage_frame0_commit_bound(2000L, 14600L, 3, 140L, 25L, 4000L, 12100L, 150)
  assert_eq(amplified_commit.lower_us, 22100L)
  assert_eq(amplified_commit.upper_us, 63400L)
  assert_eq(amplified_commit.tail_viol_bps, 450)
  let quad_commit = @core.load_stage_frame0_commit_bound(2000L, 14600L, 4, 0L, 0L, 0L, 0L, 3000)
  assert_eq(quad_commit.upper_us, 58400L)
  assert_eq(quad_commit.tail_viol_bps, 10000)

  // Counterexample #204-VSync: 60Hz VSync quantization (16,667 us) proves pre-paint commit > 8.33 ms misses VSync #1
  let vsync_fast_p50 = @core.load_stage_vsync_paint_bound(1900L, 8220L, 250, 16667L, 2000L, 8580L, 100, 5000)
  assert_eq(vsync_fast_p50.lower_us, 3900L)
  assert_eq(vsync_fast_p50.upper_us, 25247L)
  assert_eq(vsync_fast_p50.tail_viol_bps, 350)
  let vsync_missed1_p50 = @core.load_stage_vsync_paint_bound(10000L, 15000L, 250, 16667L, 2000L, 8580L, 100, 5000)
  assert_eq(vsync_missed1_p50.lower_us, 27000L)
  assert_eq(vsync_missed1_p50.upper_us, 41914L)
  let vsync_missed2_p50 = @core.load_stage_vsync_paint_bound(25600L, 28000L, 250, 16667L, 2000L, 8580L, 100, 5000)
  assert_eq(vsync_missed2_p50.lower_us, 43667L)
  assert_eq(vsync_missed2_p50.upper_us, 53247L)
  let vsync_fast_p95 = @core.load_stage_vsync_paint_bound(1900L, 12510L, 250, 16667L, 2000L, 9700L, 100, 500)
  assert_eq(vsync_fast_p95.lower_us, 3900L)
  assert_eq(vsync_fast_p95.upper_us, 38877L)
  let vsync_off = @core.load_stage_vsync_paint_bound(1900L, 8220L, 9950, 0L, 2000L, 8580L, 100, 500)
  assert_eq(vsync_off.upper_us, 16800L)
  assert_eq(vsync_off.tail_viol_bps, 10000)

  // Counterexample #188-rich (CEGAR v3.3): passive ProseMirror LiveBlockEditor mount on Frame 0 (23 rows * 3200 us = 73.6 ms)
  let deferred_rich = @core.load_stage_frame0_row_mount_bound(1500L, 6680L, 23L, 3200L, 700L, true, true, 150)
  assert_eq(deferred_rich.lower_us, 1500L)
  assert_eq(deferred_rich.upper_us, 6680L)
  assert_eq(deferred_rich.tail_viol_bps, 150)
  let cold_ast_rich = @core.load_stage_frame0_row_mount_bound(1500L, 6680L, 23L, 3200L, 700L, true, false, 150)
  assert_eq(cold_ast_rich.lower_us, 1500L)
  assert_eq(cold_ast_rich.upper_us, 22780L)
  let eager_editor_rich = @core.load_stage_frame0_row_mount_bound(1500L, 6680L, 23L, 3200L, 700L, false, false, 150)
  assert_eq(eager_editor_rich.lower_us, 75100L)
  assert_eq(eager_editor_rich.upper_us, 96380L)
}

///|
test "document flush scope and coverage" {
  assert_eq(@core.document_flush_plan(true, false, false, true, true, true, true), 3)
  assert_eq(@core.document_flush_plan(true, false, false, true, true, true, false), 0)
  assert_eq(@core.document_flush_plan(true, false, true, false, true, true, true), 0)
  assert_eq(@core.document_flush_plan(true, false, true, false, true, true, false), 0)
  assert_eq(@core.document_flush_plan(true, true, true, false, false, true, false), 1)
  assert_eq(@core.document_flush_plan(false, false, true, false, true, true, false), 2)
  assert_eq(@core.document_flush_plan(false, false, false, true, true, true, false), 3)
  assert_eq(@core.document_flush_plan(false, false, false, false, true, true, false), 4)
  assert_eq(@core.document_flush_plan(false, false, false, true, true, false, false), 0)
  assert_eq(@core.document_flush_plan(false, false, true, false, false, true, false), 1)
}

///|
test "document work delivery, targeted receipt exclusivity, and mention resolution algebras" {
  // 1. Human unmentioned Flow comment matches Flow edit audience + persists inbox
  let edit_unmentioned = @core.plan_document_work_delivery(1, 0, false, false, false, false, false, false, false, false)
  let comment_unmentioned = @core.plan_document_work_delivery(2, 0, false, false, false, false, false, false, false, false)
  assert_eq(edit_unmentioned.live_audience, 2)
  assert_eq(edit_unmentioned.resting_audience, 2)
  assert_eq(edit_unmentioned.persist_inbox, false)
  assert_eq(comment_unmentioned.live_audience, 2)
  assert_eq(comment_unmentioned.resting_audience, 2)
  assert_eq(comment_unmentioned.persist_inbox, true)
  assert_eq(comment_unmentioned.notify_humans, true)

  // Lifecycle control, crystallize, broadcast, exact, summon, agent actor, cross-source, and page surfaces
  let lifecycle = @core.plan_document_work_delivery(1, 0, false, true, false, false, false, false, false, false)
  assert_eq(lifecycle.live_audience, 0)
  assert_eq(lifecycle.resting_audience, 0)
  let cryst_target = @core.plan_document_work_delivery(2, 0, true, false, false, true, false, false, false, true)
  assert_eq(cryst_target.live_audience, 1)
  assert_eq(cryst_target.resting_audience, 1)
  assert_eq(cryst_target.strip_excerpt, true)
  assert_eq(cryst_target.persist_inbox, true)
  let cryst_auto = @core.plan_document_work_delivery(2, 1, true, false, false, false, true, false, false, false)
  assert_eq(cryst_auto.live_audience, 0)
  assert_eq(cryst_auto.resting_audience, 0)
  assert_eq(cryst_auto.dispatch_summons, true)
  let broadcast_channel = @core.plan_document_work_delivery(2, 0, false, false, true, false, false, false, false, false)
  assert_eq(broadcast_channel.live_audience, 2)
  assert_eq(broadcast_channel.resting_audience, 2)
  let exact_channel = @core.plan_document_work_delivery(2, 0, false, false, false, true, false, false, false, false)
  assert_eq(exact_channel.live_audience, 1)
  assert_eq(exact_channel.resting_audience, 1)
  let summon_only = @core.plan_document_work_delivery(0, 0, false, false, false, false, true, false, false, false)
  assert_eq(summon_only.live_audience, 0)
  assert_eq(summon_only.dispatch_summons, true)
  assert_eq(summon_only.notify_humans, true)
  let agent_comment = @core.plan_document_work_delivery(2, 1, false, false, false, false, false, false, false, false)
  assert_eq(agent_comment.live_audience, 0)
  assert_eq(agent_comment.resting_audience, 0)
  assert_eq(agent_comment.persist_inbox, false)

  // Page edit/comment surfaces (source flow vs linked flow vs standalone vs agent)
  let page_source = @core.plan_document_work_delivery(3, 0, false, false, false, false, false, true, true, false)
  assert_eq(page_source.live_audience, 2)
  assert_eq(page_source.resting_audience, 2)
  assert_eq(page_source.deliver_passive_live, true)
  let page_other_linked = @core.plan_document_work_delivery(3, 0, false, false, false, false, false, true, false, false)
  assert_eq(page_other_linked.live_audience, 0)
  assert_eq(page_other_linked.resting_audience, 0)
  let page_standalone = @core.plan_document_work_delivery(4, 0, false, false, false, false, false, false, false, false)
  assert_eq(page_standalone.live_audience, 2)
  assert_eq(page_standalone.resting_audience, 0)
  assert_eq(page_standalone.persist_inbox, true)
  let page_agent_broadcast = @core.plan_document_work_delivery(3, 1, false, false, true, false, false, false, false, false)
  assert_eq(page_agent_broadcast.live_audience, 2)
  assert_eq(page_agent_broadcast.resting_audience, 0)
  let page_agent_exact = @core.plan_document_work_delivery(3, 1, false, false, false, true, false, false, false, false)
  assert_eq(page_agent_exact.live_audience, 1)
  assert_eq(page_agent_exact.resting_audience, 0)
  let system_append = @core.plan_document_work_delivery(0, 2, false, false, false, false, false, false, false, false)
  assert_eq(system_append.notify_humans, false)

  // Relational theorem witness: Flow comment & Flow edit parity
  assert_eq(@core.flow_comment_edit_parity_holds(false, false, false, false, false), true)
  assert_eq(@core.flow_comment_edit_parity_holds(false, false, true, false, true), true)

  // 2. Targeted delivery exclusivity & unverified receipt safety
  let unverified = @core.decide_targeted_delivery_outcome(false, false, false, false, true)
  assert_eq(unverified.status, 5)
  assert_eq(unverified.try_resting_wake, false)
  assert_eq(unverified.try_fresh_fallback, false)
  assert_eq(unverified.report_delivery_failed, true)
  let live_ok = @core.decide_targeted_delivery_outcome(true, true, false, false, true)
  assert_eq(live_ok.status, 0)
  assert_eq(live_ok.try_resting_wake, false)
  assert_eq(live_ok.try_fresh_fallback, false)
  assert_eq(live_ok.report_delivery_failed, false)
  let need_wake = @core.decide_targeted_delivery_outcome(true, false, false, false, true)
  assert_eq(need_wake.status, 1)
  assert_eq(need_wake.try_resting_wake, true)
  let woken_ok = @core.decide_targeted_delivery_outcome(true, false, true, true, true)
  assert_eq(woken_ok.status, 2)
  assert_eq(woken_ok.report_delivery_failed, false)
  let fresh_fb = @core.decide_targeted_delivery_outcome(true, false, true, false, true)
  assert_eq(fresh_fb.status, 3)
  assert_eq(fresh_fb.try_fresh_fallback, true)
  let hard_fail = @core.decide_targeted_delivery_outcome(true, false, true, false, false)
  assert_eq(hard_fail.status, 4)
  assert_eq(hard_fail.report_delivery_failed, true)
  assert_eq(@core.targeted_live_exclusivity_holds(false, false, true), true)

  // 3. Instance-first mention resolution policy
  let non_op = @core.resolve_mention_address_policy(false, true, true, 3, true, true)
  assert_eq(non_op.resolution_kind, 0)
  assert_eq(non_op.highlight, false)
  let exact_multi = @core.resolve_mention_address_policy(true, true, true, 3, false, false)
  assert_eq(exact_multi.resolution_kind, 1)
  assert_eq(exact_multi.highlight, true)
  assert_eq(exact_multi.borrow_read_cursor, true)
  let ord_unique = @core.resolve_mention_address_policy(true, true, false, 1, false, false)
  assert_eq(ord_unique.resolution_kind, 4)
  assert_eq(ord_unique.borrow_read_cursor, false)
  let ord_msg = @core.resolve_mention_address_policy(true, true, false, 2, true, false)
  assert_eq(ord_msg.resolution_kind, 3)
  let ord_miss = @core.resolve_mention_address_policy(true, true, false, 2, false, true)
  assert_eq(ord_miss.resolution_kind, 0)
  let bare_msg = @core.resolve_mention_address_policy(true, false, false, 2, true, true)
  assert_eq(bare_msg.resolution_kind, 3)
  let bare_unique = @core.resolve_mention_address_policy(true, false, false, 1, false, false)
  assert_eq(bare_unique.resolution_kind, 2)
  let bare_cap = @core.resolve_mention_address_policy(true, false, false, 2, false, true)
  assert_eq(bare_cap.resolution_kind, 4)
  assert_eq(bare_cap.highlight, true)
  assert_eq(bare_cap.borrow_read_cursor, false)
  let bare_unknown = @core.resolve_mention_address_policy(true, false, false, 0, false, false)
  assert_eq(bare_unknown.resolution_kind, 0)
  assert_eq(@core.ordinal_mention_conflict_immunity_holds(3, false, false), true)
}

///|
test "free monthly collaboration credits snapshot and cross-space attribution" {
  // Prior UTC month resets cleanly to 0 used and full limit.
  let rolled = @core.free_allowance_snapshot(202611, 202612, 500, 500)
  assert_eq(rolled.used, 0)
  assert_eq(rolled.remaining, 500)
  assert_eq(rolled.exhausted, false)
  assert_eq(rolled.warning_level, 0)

  // Missing row (period 0) also starts fresh.
  let fresh = @core.free_allowance_snapshot(0, 202612, 0, 500)
  assert_eq(fresh.used, 0)
  assert_eq(fresh.remaining, 500)
  assert_eq(fresh.warning_level, 0)

  // Healthy (> 20% remaining).
  let healthy = @core.free_allowance_snapshot(202612, 202612, 399, 500)
  assert_eq(healthy.used, 399)
  assert_eq(healthy.remaining, 101)
  assert_eq(healthy.exhausted, false)
  assert_eq(healthy.warning_level, 0)

  // Low warning boundary (exactly 20% remaining: 100 * 5 <= 500).
  let low = @core.free_allowance_snapshot(202612, 202612, 400, 500)
  assert_eq(low.used, 400)
  assert_eq(low.remaining, 100)
  assert_eq(low.exhausted, false)
  assert_eq(low.warning_level, 1)

  // Exhausted at and above limit.
  let full = @core.free_allowance_snapshot(202612, 202612, 500, 500)
  assert_eq(full.remaining, 0)
  assert_eq(full.exhausted, true)
  assert_eq(full.warning_level, 2)
  let over = @core.free_allowance_snapshot(202612, 202612, 520, 500)
  assert_eq(over.remaining, 0)
  assert_eq(over.exhausted, true)
  assert_eq(over.warning_level, 2)

  // Attribution split conserves total across Spaces and clamps read skew.
  let split = @core.free_usage_attribution_split(120, 45)
  assert_eq(split.this_space_used, 45)
  assert_eq(split.other_spaces_used, 75)
  let skewed = @core.free_usage_attribution_split(10, 15)
  assert_eq(skewed.this_space_used, 15)
  assert_eq(skewed.other_spaces_used, 0)
}

///|
test "billing_proration: mid-month seat expansion conservation and clamping" {
  // Effective allowance subtracts withholding and clamps at zero.
  let eff_normal = @core.billing_effective_seat_allowance(3, 5000, 2500, 4000, 2000)
  assert_eq(eff_normal.included, 11000)
  assert_eq(eff_normal.grace, 5500)
  let eff_clamped = @core.billing_effective_seat_allowance(1, 5000, 2500, 9999, 9999)
  assert_eq(eff_clamped.included, 0)
  assert_eq(eff_clamped.grace, 0)

  // Mid-month increase: 1 -> 3 seats with 50% of UTC month left grants +5000 included, +2500 grace.
  let mid_inc = @core.billing_prorate_seat_change(1, 3, 500, 0, 0, 5000, 2500)
  assert_eq(mid_inc.added_included, 5000)
  assert_eq(mid_inc.added_grace, 2500)
  assert_eq(mid_inc.next_included_withheld, 5000)
  assert_eq(mid_inc.next_grace_withheld, 2500)

  // Increase with over-large prior withholding clamps prior before adding unearned delta.
  let clamped_inc = @core.billing_prorate_seat_change(1, 2, 200, 9000, 5000, 5000, 2500)
  assert_eq(clamped_inc.added_included, 1000)
  assert_eq(clamped_inc.added_grace, 500)
  assert_eq(clamped_inc.next_included_withheld, 9000)
  assert_eq(clamped_inc.next_grace_withheld, 4500)

  // Decrease or unchanged seat count adds 0 and clamps withholding to new raw cap.
  let dec_keep = @core.billing_prorate_seat_change(3, 2, 500, 2000, 1000, 5000, 2500)
  assert_eq(dec_keep.added_included, 0)
  assert_eq(dec_keep.added_grace, 0)
  assert_eq(dec_keep.next_included_withheld, 2000)
  assert_eq(dec_keep.next_grace_withheld, 1000)
  let dec_clamp = @core.billing_prorate_seat_change(3, 1, 500, 12000, 6000, 5000, 2500)
  assert_eq(dec_clamp.added_included, 0)
  assert_eq(dec_clamp.added_grace, 0)
  assert_eq(dec_clamp.next_included_withheld, 5000)
  assert_eq(dec_clamp.next_grace_withheld, 2500)
}

///|
test "ai_dual_pool_snapshot covers rollover, same-month, non-business, and clamped bounds" {
  let rollover = @core.ai_dual_pool_snapshot(
    true, 2, 1500, 500, 202611, 202612, 900, 300, 600, 400, 1200, 100, 50, 35,
  )
  assert_eq(rollover.standard_included, 3000)
  assert_eq(rollover.standard_used, 0)
  assert_eq(rollover.standard_remaining, 3000)
  assert_eq(rollover.select_included, 1000)
  assert_eq(rollover.select_used, 0)
  assert_eq(rollover.select_remaining, 1000)
  assert_eq(rollover.monthly_pack_balance, 0)
  assert_eq(rollover.monthly_pack_used, 0)
  assert_eq(rollover.permanent_pack_balance, 1200)
  assert_eq(rollover.permanent_pack_used, 0)
  assert_eq(rollover.trial_remaining, 15)

  let same_month = @core.ai_dual_pool_snapshot(
    true, 1, 1500, 500, 202612, 202612, 1600, 550, 400, 600, 800, 200, 50, 60,
  )
  assert_eq(same_month.standard_remaining, 0)
  assert_eq(same_month.select_remaining, 0)
  assert_eq(same_month.monthly_pack_balance, 400)
  assert_eq(same_month.monthly_pack_used, 600)
  assert_eq(same_month.permanent_pack_used, 200)
  assert_eq(same_month.trial_remaining, 0)

  let non_business = @core.ai_dual_pool_snapshot(
    false, 1, 1500, 500, 202612, 202612, 100, 50, 0, 0, 0, 0, 50, 10,
  )
  assert_eq(non_business.standard_included, 0)
  assert_eq(non_business.select_included, 0)
  assert_eq(non_business.trial_remaining, 40)
}

///|
test "ai_dual_pool_reserve_plan covers every allow and reject branch" {
  let denied_select = @core.ai_dual_pool_reserve_plan(
    false, true, 10, 250, 50, 0, 0, 0,
  )
  assert_eq(denied_select.allowed, false)
  assert_eq(denied_select.reject_code, 1)

  let denied_trial = @core.ai_dual_pool_reserve_plan(
    false, false, 20, 250, 10, 0, 0, 0,
  )
  assert_eq(denied_trial.allowed, false)
  assert_eq(denied_trial.reject_code, 2)
  assert_eq(denied_trial.remaining_after, 10)

  let ok_trial = @core.ai_dual_pool_reserve_plan(
    false, false, 20, 250, 50, 0, 0, 0,
  )
  assert_eq(ok_trial.allowed, true)
  assert_eq(ok_trial.pool_code, 0)
  assert_eq(ok_trial.from_trial, 20)
  assert_eq(ok_trial.remaining_after, 30)

  let denied_biz_auto = @core.ai_dual_pool_reserve_plan(
    true, false, 200, 250, 0, 50, 40, 30,
  )
  assert_eq(denied_biz_auto.allowed, false)
  assert_eq(denied_biz_auto.reject_code, 3)
  assert_eq(denied_biz_auto.pool_code, 1)
  assert_eq(denied_biz_auto.remaining_after, 120)

  let denied_biz_select = @core.ai_dual_pool_reserve_plan(
    true, true, 200, 250, 0, 50, 40, 30,
  )
  assert_eq(denied_biz_select.allowed, false)
  assert_eq(denied_biz_select.reject_code, 3)
  assert_eq(denied_biz_select.pool_code, 2)

  let included_only_select = @core.ai_dual_pool_reserve_plan(
    true, true, 50, 250, 0, 100, 60, 200,
  )
  assert_eq(included_only_select.allowed, true)
  assert_eq(included_only_select.pool_code, 2)
  assert_eq(included_only_select.from_included, 50)
  assert_eq(included_only_select.from_monthly_pack, 0)
  assert_eq(included_only_select.from_permanent_pack, 0)

  let monthly_covers = @core.ai_dual_pool_reserve_plan(
    true, false, 80, 250, 0, 30, 100, 200,
  )
  assert_eq(monthly_covers.allowed, true)
  assert_eq(monthly_covers.pool_code, 1)
  assert_eq(monthly_covers.from_included, 30)
  assert_eq(monthly_covers.from_monthly_pack, 50)
  assert_eq(monthly_covers.from_permanent_pack, 0)

  let waterfall = @core.ai_dual_pool_reserve_plan(
    true, false, 150, 250, 0, 40, 60, 200,
  )
  assert_eq(waterfall.allowed, true)
  assert_eq(waterfall.pool_code, 1)
  assert_eq(waterfall.from_included, 40)
  assert_eq(waterfall.from_monthly_pack, 60)
  assert_eq(waterfall.from_permanent_pack, 50)
  assert_eq(waterfall.remaining_after, 150)

  let shared_only = @core.ai_dual_pool_reserve_plan(
    true, true, 80, 250, 0, 0, 30, 100,
  )
  assert_eq(shared_only.allowed, true)
  assert_eq(shared_only.pool_code, 3)
  assert_eq(shared_only.from_included, 0)
  assert_eq(shared_only.from_monthly_pack, 30)
  assert_eq(shared_only.from_permanent_pack, 50)
}

///|
test "ai_dual_pool_finalize_plan covers every settlement, refund, and rollover branch" {
  let capped = @core.ai_dual_pool_finalize_plan(0, 40, 60, 50, 999, 0, true)
  assert_eq(capped.settled_credits, 150)
  assert_eq(capped.refunded_credits, 0)

  let partial_perm = @core.ai_dual_pool_finalize_plan(0, 40, 60, 50, 130, 0, true)
  assert_eq(partial_perm.settled_credits, 130)
  assert_eq(partial_perm.refund_to_permanent, 20)
  assert_eq(partial_perm.refund_to_monthly_pack, 0)
  assert_eq(partial_perm.refund_to_included, 0)

  let partial_monthly = @core.ai_dual_pool_finalize_plan(
    0, 40, 60, 50, 80, 0, true,
  )
  assert_eq(partial_monthly.settled_credits, 80)
  assert_eq(partial_monthly.refund_to_permanent, 50)
  assert_eq(partial_monthly.refund_to_monthly_pack, 20)
  assert_eq(partial_monthly.refund_to_included, 0)

  let same_month = @core.ai_dual_pool_finalize_plan(0, 40, 60, 50, 30, 0, true)
  assert_eq(same_month.settled_credits, 30)
  assert_eq(same_month.refunded_credits, 120)
  assert_eq(same_month.refund_to_permanent, 50)
  assert_eq(same_month.refund_to_monthly_pack, 60)
  assert_eq(same_month.refund_to_included, 10)
  assert_eq(same_month.expired_forfeited_refund, 0)

  let cross_month = @core.ai_dual_pool_finalize_plan(0, 40, 60, 50, 30, 0, false)
  assert_eq(cross_month.settled_credits, 30)
  assert_eq(cross_month.refund_to_permanent, 50)
  assert_eq(cross_month.refund_to_monthly_pack, 0)
  assert_eq(cross_month.refund_to_included, 0)
  assert_eq(cross_month.refunded_credits, 50)
  assert_eq(cross_month.expired_forfeited_refund, 70)

  let ambiguous = @core.ai_dual_pool_finalize_plan(20, 0, 0, 0, 0, 2, true)
  assert_eq(ambiguous.settled_credits, 20)
  assert_eq(ambiguous.refunded_credits, 0)

  let partial_trial = @core.ai_dual_pool_finalize_plan(20, 0, 0, 0, 8, 0, true)
  assert_eq(partial_trial.settled_credits, 8)
  assert_eq(partial_trial.refund_to_trial, 12)

  let failed_trial = @core.ai_dual_pool_finalize_plan(20, 0, 0, 0, 15, 1, false)
  assert_eq(failed_trial.settled_credits, 0)
  assert_eq(failed_trial.refund_to_trial, 20)
  assert_eq(failed_trial.refunded_credits, 20)
}

///|
test "opening_viewport_measure_needed witnesses" {
  assert_eq(@core.opening_viewport_measure_needed(true, false, false), true)
  assert_eq(@core.opening_viewport_measure_needed(true, false, true), false)
  assert_eq(@core.opening_viewport_measure_needed(true, true, false), false)
  assert_eq(@core.opening_viewport_measure_needed(false, false, false), false)
}
