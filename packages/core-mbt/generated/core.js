// Generated from packages/core-mbt/mbt via `node scripts/verify-moonbit.mjs --write`. Do not edit by hand.
function _M0TP27xmatrix4core13FenceScanStep(param0, param1, param2, param3, param4, param5) {
  this.next_open_kind = param0;
  this.next_open_len = param1;
  this.next_active_start = param2;
  this.emitted_span = param3;
  this.span_start = param4;
  this.span_end = param5;
}
function _M0TP27xmatrix4core26StartupFailureWakeDecision(param0, param1) {
  this.next_rest_state = param0;
  this.allow_auto_wake = param1;
}
function _M0TP27xmatrix4core22UnansweredStartVerdict(param0, param1) {
  this.verdict = param0;
  this.emit_notice = param1;
}
function _M0TP27xmatrix4core23NormalizedSelectionSpan(param0, param1, param2) {
  this.valid = param0;
  this.span_start = param1;
  this.span_end = param2;
}
function _M0TP27xmatrix4core27ScrollReadingCompensatePlan(param0, param1, param2) {
  this.action = param0;
  this.correction_x10 = param1;
  this.capture_after = param2;
}
function _M0TP27xmatrix4core28ScrollReadingScrollEventPlan(param0, param1) {
  this.action = param0;
  this.correction_x10 = param1;
}
function _M0TP27xmatrix4core19ClampedObservedTime(param0, param1) {
  this.valid = param0;
  this.observed_ms = param1;
}
function _M0TP27xmatrix4core24QuotaRetryChoiceDecision(param0, param1, param2, param3) {
  this.next_state = param0;
  this.http_status = param1;
  this.schedule_check = param2;
  this.reconcile_dispatch = param3;
}
function _M0TP27xmatrix4core18QuotaRecoveryRoute(param0, param1, param2, param3, param4) {
  this.route_code = param0;
  this.emit_handoff = param1;
  this.stop_source_first = param2;
  this.allow_source_wake = param3;
  this.auto_schedule = param4;
}
function _M0TP27xmatrix4core23HandoffPrecheckDecision(param0, param1, param2) {
  this.keep_source = param0;
  this.refusal_code = param1;
  this.verify_quota = param2;
}
function _M0TP27xmatrix4core14ProblemSurface(param0, param1) {
  this.primary_kind = param0;
  this.details_hold_code = param1;
}
function _M0TP27xmatrix4core22NornAnswerGateDecision(param0, param1) {
  this.admitted = param0;
  this.http_status = param1;
}
function _M0TP27xmatrix4core23MobileDockTabSwitchPlan(param0, param1, param2) {
  this.start_slide_immediately = param0;
  this.async_mount_during_slide = param1;
  this.wait_for_render_before_slide = param2;
}
function _M0TP27xmatrix4core20LiveInsertCommitPlan(param0, param1, param2, param3) {
  this.phase = param0;
  this.dismiss_editor_now = param1;
  this.suppress_timeline_row = param2;
  this.silent_pending = param3;
}
function _M0TP27xmatrix4core24TargetedDeliveryDecision(param0, param1, param2, param3) {
  this.status = param0;
  this.try_resting_wake = param1;
  this.try_fresh_fallback = param2;
  this.report_delivery_failed = param3;
}
function _M0TP27xmatrix4core24MentionAddressResolution(param0, param1, param2) {
  this.resolution_kind = param0;
  this.highlight = param1;
  this.borrow_read_cursor = param2;
}
function _M0TP27xmatrix4core22DesktopUpdaterInitStep(param0, param1, param2, param3, param4) {
  this.next_init_phase = param0;
  this.should_run_setup = param1;
  this.wait_in_flight = param2;
  this.next_status = param3;
  this.status_changed = param4;
}
function _M0TP27xmatrix4core17CommentMappedSpan(param0, param1, param2) {
  this.hit = param0;
  this.span_start = param1;
  this.span_end = param2;
}
function _M0TP27xmatrix4core21PageCommentTransition(param0, param1, param2, param3, param4) {
  this.allowed = param0;
  this.next_status = param1;
  this.creates_channel = param2;
  this.notifies_ai = param3;
  this.stamps_resolved = param4;
}
function _M0TP27xmatrix4core28ReadSelectionTriggerDecision(param0, param1, param2, param3) {
  this.should_show = param0;
  this.use_passage_scope = param1;
  this.passage_start = param2;
  this.passage_end = param3;
}
function _M0TP27xmatrix4core23CommentAnchorSpanChoice(param0, param1) {
  this.source_kind = param0;
  this.match_index = param1;
}
function _M0TP27xmatrix4core24CommentBlockSlotDecision(param0, param1) {
  this.should_emit = param0;
  this.reason = param1;
}
function _M0TP27xmatrix4core21CommentReplyPlacement(param0, param1) {
  this.mode = param0;
  this.anchor_kind = param1;
}
function _M0TP27xmatrix4core28CommentInlineAnchorAlignment(param0, param1, param2) {
  this.card_left = param0;
  this.pointer_left = param1;
  this.show_pointer = param2;
}
function _M0TP27xmatrix4core26CommentCrystallizeDecision(param0, param1, param2, param3, param4, param5) {
  this.allowed = param0;
  this.reject_code = param1;
  this.next_status = param2;
  this.posts_trigger_message = param3;
  this.needs_launch = param4;
  this.selects_peer_resolver = param5;
}
function _M0TP27xmatrix4core22BirthplaceEditDispatch(param0, param1) {
  this.reconcile_action = param0;
  this.allow_new_launch = param1;
}
function _M0TP27xmatrix4core25ChannelDocChunkPatchSlice(param0, param1, param2) {
  this.role = param0;
  this.local_start = param1;
  this.local_end = param2;
}
function _M0TP27xmatrix4core24ChannelAboutNameDecision(param0, param1, param2) {
  this.generate_name = param0;
  this.preserve_existing_name = param1;
  this.settle_after_write = param2;
}
function _M0TP27xmatrix4core21OneLevelPlacementPlan(param0, param1) {
  this.resolved_parent_kind = param0;
  this.subtree_parent_kind = param1;
}
function _M0TP27xmatrix4core23CrossSpaceGrantDecision(param0, param1) {
  this.outcome = param0;
  this.next_status = param1;
}
function _M0TP27xmatrix4core13AiReservePlan(param0, param1, param2, param3, param4, param5, param6, param7) {
  this.allowed = param0;
  this.reject_code = param1;
  this.pool_code = param2;
  this.from_trial = param3;
  this.from_included = param4;
  this.from_monthly_pack = param5;
  this.from_permanent_pack = param6;
  this.remaining_after = param7;
}
function _M0TP27xmatrix4core14FenceLineParse(param0, param1, param2, param3, param4) {
  this.kind = param0;
  this.marker_len = param1;
  this.info_start = param2;
  this.info_end = param3;
  this.is_close_only = param4;
}
function _M0TP27xmatrix4core10SpanBounds(param0, param1) {
  this.span_start = param0;
  this.span_end = param1;
}
function _M0TP27xmatrix4core19StoppedCommentParse(param0, param1, param2, param3) {
  this.matched = param0;
  this.indent_end = param1;
  this.body_start = param2;
  this.body_end = param3;
}
function _M0TP27xmatrix4core19MarkdownBracketSpan(param0, param1, param2, param3, param4) {
  this.found = param0;
  this.span_start = param1;
  this.label_start = param2;
  this.label_end = param3;
  this.span_end = param4;
}
function _M0TP27xmatrix4core17TableCellUnitStep(param0, param1) {
  this.code_units = param0;
  this.display_width = param1;
}
function _M0TP27xmatrix4core18DraftSendSplitPlan(param0, param1, param2) {
  this.remaining_offset = param0;
  this.remaining_len = param1;
  this.remaining_cursor = param2;
}
function _M0TP27xmatrix4core11IfcDocState(param0, param1, param2, param3, param4, param5, param6, param7, param8, param9, param10, param11) {
  this.authored_body_hash = param0;
  this.pending_op_count = param1;
  this.active_ticket_id = param2;
  this.committed_body_hash = param3;
  this.committed_version = param4;
  this.settled_op_count = param5;
  this.preview_body_hash = param6;
  this.warmup_version = param7;
  this.acked_hint_seq = param8;
  this.runtime_chip_tag = param9;
  this.low_branch_flag = param10;
  this.ime_candidate_hash = param11;
}
function _M0TP27xmatrix4core14IfcStepOutcome(param0, param1, param2, param3, param4) {
  this.next = param0;
  this.write_plan_kind = param1;
  this.plan_body_hash = param2;
  this.plan_version = param3;
  this.plan_settled_count = param4;
}
function _M0TP27xmatrix4core10IfcImeStep(param0, param1, param2, param3, param4) {
  this.next_phase = param0;
  this.next_session_id = param1;
  this.next_session_committed = param2;
  this.next_has_candidate = param3;
  this.emit_write = param4;
}
function $oob() {
  throw new Error("Index out of bounds");
}
function _M0TP27xmatrix4core18TrailingBadgeMatch(param0, param1) {
  this.matched = param0;
  this.trimmed_end = param1;
}
function _M0TP27xmatrix4core13TokenScanStep(param0, param1, param2, param3) {
  this.found = param0;
  this.token_start = param1;
  this.token_end = param2;
  this.next_index = param3;
}
function _M0TP27xmatrix4core19LocalCursorLayoutX2(param0, param1, param2, param3, param4, param5, param6) {
  this.visible = param0;
  this.bar_left_x2 = param1;
  this.bar_top_x2 = param2;
  this.bar_height_x2 = param3;
  this.pill_left_x2 = param4;
  this.pill_top_x2 = param5;
  this.placement = param6;
}
function _M0TP27xmatrix4core17StartupNoticePlan(param0, param1, param2) {
  this.target = param0;
  this.dedupe_scope = param1;
  this.post_channel_message = param2;
}
function _M0TP27xmatrix4core25FlowSelectionSpliceBounds(param0, param1, param2, param3, param4) {
  this.valid = param0;
  this.start = param1;
  this.end = param2;
  this.next_len = param3;
  this.caret_offset = param4;
}
function _M0TP27xmatrix4core24FlowCrossBlockDeletePlan(param0, param1, param2, param3, param4, param5, param6, param7) {
  this.valid = param0;
  this.first_start = param1;
  this.last_end = param2;
  this.should_merge = param3;
  this.keep_first = param4;
  this.keep_last = param5;
  this.caret_in_first = param6;
  this.caret_offset = param7;
}
function _M0TP27xmatrix4core19ScrollDeviationPlan(param0, param1, param2) {
  this.next_dev_x10 = param0;
  this.scroll_by_x10 = param1;
  this.flushed = param2;
}
function _M0TP27xmatrix4core17QuotaWindowExpiry(param0, param1) {
  this.counts = param0;
  this.expires_ms = param1;
}
function _M0TP27xmatrix4core19TopSpacerAnchorPlan(param0, param1, param2, param3, param4) {
  this.top_spacer_after_x10 = param0;
  this.scroll_top_after_x10 = param1;
  this.anchor_viewport_y_before_x10 = param2;
  this.anchor_viewport_y_after_x10 = param3;
  this.spacer_retained = param4;
}
function _M0TP27xmatrix4core19BlockRevealDecision(param0, param1, param2, param3) {
  this.action = param0;
  this.allow_layout_mutation = param1;
  this.is_real_block_write = param2;
  this.next_revealed = param3;
}
function _M0TP27xmatrix4core26ColdStartListPaintDecision(param0, param1, param2, param3) {
  this.source = param0;
  this.render_mode = param1;
  this.show_skeleton = param2;
  this.confirmed = param3;
}
function _M0TP27xmatrix4core28ColdStartOpenBundleAdmission(param0, param1, param2, param3) {
  this.admit_channel_metadata = param0;
  this.admit_window_sidecars = param1;
  this.admit_immutable_revisions = param2;
  this.admit_page_documents = param3;
}
function _M0TP27xmatrix4core26QuotaRetryReadinessVerdict(param0, param1) {
  this.ready = param0;
  this.doorbell = param1;
}
class $PanicError extends Error {}
function $panic(message) {
  throw new $PanicError(message);
}
function _M0TP27xmatrix4core19HarnessAccountDelta(param0, param1) {
  this.changed = param0;
  this.should_probe = param1;
}
function _M0TP27xmatrix4core23NornMultiBlockPartition(param0, param1, param2) {
  this.started = param0;
  this.failed = param1;
  this.outcome = param2;
}
function _M0TP27xmatrix4core15MobileDockState(param0, param1, param2, param3, param4) {
  this.native_dock_visible = param0;
  this.web_dock_mounted = param1;
  this.web_transition_dock_mounted = param2;
  this.web_dock_painted = param3;
  this.dual_dock_conflict = param4;
}
function _M0TP27xmatrix4core22MemorySliceFocusWindow(param0, param1, param2, param3) {
  this.start_block = param0;
  this.end_block = param1;
  this.omitted_before = param2;
  this.omitted_after = param3;
}
function _M0TP27xmatrix4core21IosThermalRuntimePlan(param0, param1, param2, param3, param4, param5, param6, param7, param8) {
  this.effective_clock_ms = param0;
  this.allow_http_history_poll = param1;
  this.allow_composer_hint_rotation = param2;
  this.stream_coalesce_ms = param3;
  this.ws_packet_coalesce_ms = param4;
  this.hub_presence_digest_ms = param5;
  this.allow_background_prefetch = param6;
  this.allow_backdrop_blur = param7;
  this.allow_decorative_idle_animation = param8;
}
function _M0TP27xmatrix4core19HubMobileFanoutPlan(param0, param1, param2, param3) {
  this.deliver_unfocused_presence = param0;
  this.deliver_message_update = param1;
  this.deliver_observable_event = param2;
  this.digest_interval_ms = param3;
}
function _M0TP27xmatrix4core21HistoryCompactionPlan(param0, param1, param2) {
  this.drop_count = param0;
  this.kept_len = param1;
  this.next_has_older = param2;
}
function _M0TP27xmatrix4core21FreeAllowanceSnapshot(param0, param1, param2, param3) {
  this.used = param0;
  this.remaining = param1;
  this.exhausted = param2;
  this.warning_level = param3;
}
function _M0TP27xmatrix4core20FreeUsageAttribution(param0, param1) {
  this.this_space_used = param0;
  this.other_spaces_used = param1;
}
function _M0TP27xmatrix4core16EvalTraceMetrics(param0, param1, param2, param3, param4) {
  this.duration_ms = param0;
  this.action_count = param1;
  this.turn_count = param2;
  this.added_lines = param3;
  this.removed_lines = param4;
}
function _M0TP27xmatrix4core24DocumentWorkDeliveryPlan(param0, param1, param2, param3, param4, param5, param6) {
  this.live_audience = param0;
  this.resting_audience = param1;
  this.deliver_passive_live = param2;
  this.persist_inbox = param3;
  this.dispatch_summons = param4;
  this.strip_excerpt = param5;
  this.notify_humans = param6;
}
function _M0TP27xmatrix4core28DesktopUpdaterCheckAdmission(param0, param1, param2) {
  this.decision = param0;
  this.show_manual_notice = param1;
  this.next_checking = param2;
}
function _M0TP27xmatrix4core23DesktopUpdaterEventStep(param0, param1, param2, param3, param4) {
  this.next_status = param0;
  this.next_manual_check = param1;
  this.next_manual_download = param2;
  this.show_recovery_dialog = param3;
  this.notify_user = param4;
}
function _M0TP27xmatrix4core18DaemonSpawnOutcome(param0, param1) {
  this.run_status = param0;
  this.launch_state = param1;
}
function _M0TP27xmatrix4core21InstanceDeletionFence(param0, param1, param2) {
  this.allow_reborn = param0;
  this.access_allowed = param1;
  this.process_may_still_run = param2;
}
function _M0TP27xmatrix4core7InkSpan(param0, param1) {
  this.span_start = param0;
  this.span_end = param1;
}
function _M0TP27xmatrix4core20CursorHorizontalSpan(param0, param1, param2) {
  this.left = param0;
  this.right = param1;
  this.width = param2;
}
function _M0TP27xmatrix4core20CommentSlotPlacement(param0, param1, param2, param3) {
  this.mode = param0;
  this.widget_pos = param1;
  this.highlight_from = param2;
  this.highlight_to = param3;
}
function _M0TP27xmatrix4core28SelectionToolbarCapabilities(param0, param1, param2, param3) {
  this.show_toolbar = param0;
  this.show_formatting = param1;
  this.show_comment = param2;
  this.hide_local_cursor_flag = param3;
}
function _M0TP27xmatrix4core29SelectionBarVerticalPlacement(param0, param1) {
  this.place_below = param0;
  this.top_px = param1;
}
function _M0TP27xmatrix4core17InlineCodeRawSpan(param0, param1, param2) {
  this.valid = param0;
  this.inner_start = param1;
  this.inner_end = param2;
}
function _M0TP27xmatrix4core30CommentTimelineHostingDecision(param0, param1, param2, param3) {
  this.render_in_inline_slot = param0;
  this.filter_from_main_timeline = param1;
  this.render_orphan_fallback = param2;
  this.mutations_ready = param3;
}
function _M0TP27xmatrix4core30CommentComposerHandoffDecision(param0, param1, param2, param3, param4, param5) {
  this.show_draft_composer = param0;
  this.clear_composer_state = param1;
  this.show_thread_chrome = param2;
  this.show_reply_bar = param3;
  this.enable_server_actions = param4;
  this.enable_reply_submit = param5;
}
function _M0TP27xmatrix4core21CommentVisualLineSlot(param0, param1) {
  this.split_inline = param0;
  this.slot_pos = param1;
}
function _M0TP27xmatrix4core20CommentHostOwnership(param0, param1) {
  this.tier = param0;
  this.host_index = param1;
}
function _M0TP27xmatrix4core19CommentThreadWindow(param0, param1, param2) {
  this.visible_start = param0;
  this.visible_count = param1;
  this.hidden_count = param2;
}
function _M0TP27xmatrix4core28CommentAnchorTransformResult(param0, param1, param2) {
  this.status = param0;
  this.next_start = param1;
  this.next_end = param2;
}
function _M0TP27xmatrix4core18BirthplaceSyncPlan(param0, param1) {
  this.rewrite_mode = param0;
  this.run_post_commit = param1;
}
function _M0TP27xmatrix4core14LoadStageBound(param0, param1, param2) {
  this.lower_us = param0;
  this.upper_us = param1;
  this.tail_viol_bps = param2;
}
function _M0TP27xmatrix4core18LoadBudgetDecision(param0, param1, param2, param3, param4) {
  this.verdict = param0;
  this.lower_us = param1;
  this.upper_us = param2;
  this.total_viol_bps = param3;
  this.unaccounted_us = param4;
}
function _M0TP27xmatrix4core20PinnedOpeningVersion(param0, param1) {
  this.head = param0;
  this.revision = param1;
}
function _M0TP27xmatrix4core16OpeningDocBudget(param0, param1, param2, param3) {
  this.take_edited = param0;
  this.take_embeds = param1;
  this.take_inline_reqs = param2;
  this.total = param3;
}
function _M0TP27xmatrix4core18ChannelDocCharSpan(param0, param1) {
  this.span_start = param0;
  this.span_end = param1;
}
function _M0TP27xmatrix4core23ChannelDocDirectedRange(param0, param1, param2, param3, param4) {
  this.clamped_anchor = param0;
  this.clamped_focus = param1;
  this.range_start = param2;
  this.range_end = param3;
  this.is_backwards = param4;
}
function _M0TP27xmatrix4core19ChannelDocMergePlan(param0, param1, param2, param3, param4, param5) {
  this.merged_len = param0;
  this.expand_left = param1;
  this.expand_right = param2;
  this.applied_start = param3;
  this.applied_end = param4;
  this.next_total_chars = param5;
}
function _M0TP27xmatrix4core28ChannelAboutScheduleDecision(param0, param1) {
  this.dirty_since_ms = param0;
  this.due_at_ms = param1;
}
function _M0TP27xmatrix4core21ChannelAboutStaleness(param0, param1, param2) {
  this.behind = param0;
  this.newer_messages = param1;
  this.edited_since = param2;
}
function _M0TP27xmatrix4core19SeatCreditAllowance(param0, param1) {
  this.included = param0;
  this.grace = param1;
}
function _M0TP27xmatrix4core19SeatProrationResult(param0, param1, param2, param3) {
  this.next_included_withheld = param0;
  this.next_grace_withheld = param1;
  this.added_included = param2;
  this.added_grace = param3;
}
function _M0TP27xmatrix4core21TombstoneMutationGate(param0, param1) {
  this.verdict = param0;
  this.record_block_revision = param1;
}
function _M0TP27xmatrix4core22AttentionFocusDecision(param0, param1, param2) {
  this.action = param0;
  this.since = param1;
  this.keep_waiting_on = param2;
}
function _M0TP27xmatrix4core18AiDualPoolSnapshot(param0, param1, param2, param3, param4, param5, param6, param7, param8, param9, param10, param11, param12) {
  this.standard_included = param0;
  this.standard_used = param1;
  this.standard_remaining = param2;
  this.select_included = param3;
  this.select_used = param4;
  this.select_remaining = param5;
  this.monthly_pack_balance = param6;
  this.monthly_pack_used = param7;
  this.permanent_pack_balance = param8;
  this.permanent_pack_used = param9;
  this.trial_limit = param10;
  this.trial_used = param11;
  this.trial_remaining = param12;
}
function _M0TP27xmatrix4core14AiFinalizePlan(param0, param1, param2, param3, param4, param5, param6) {
  this.settled_credits = param0;
  this.refunded_credits = param1;
  this.refund_to_permanent = param2;
  this.refund_to_monthly_pack = param3;
  this.refund_to_included = param4;
  this.refund_to_trial = param5;
  this.expired_forfeited_refund = param6;
}
var _M0FP27xmatrix4core25collaborator__fence__stepN6recordS158 = new _M0TP27xmatrix4core13FenceScanStep(0, 0, -1, false, 0, 0);
var _M0FP27xmatrix4core25collaborator__fence__stepN6recordS159 = new _M0TP27xmatrix4core13FenceScanStep(0, 0, -1, false, 0, 0);
var _M0FP27xmatrix4core28startup__failure__wake__gateN6recordS451 = new _M0TP27xmatrix4core26StartupFailureWakeDecision(3, false);
var _M0FP27xmatrix4core26unanswered__start__verdictN6recordS454 = new _M0TP27xmatrix4core22UnansweredStartVerdict(0, false);
var _M0FP27xmatrix4core26unanswered__start__verdictN6recordS455 = new _M0TP27xmatrix4core22UnansweredStartVerdict(2, true);
var _M0FP27xmatrix4core26unanswered__start__verdictN6recordS456 = new _M0TP27xmatrix4core22UnansweredStartVerdict(1, false);
var _M0FP27xmatrix4core26selection__normalize__spanN6recordS466 = new _M0TP27xmatrix4core23NormalizedSelectionSpan(false, 0, 0);
var _M0FP27xmatrix4core26selection__normalize__spanN6recordS467 = new _M0TP27xmatrix4core23NormalizedSelectionSpan(false, 0, 0);
var _M0FP27xmatrix4core38scroll__plan__reading__compensate__x10N6recordS522 = new _M0TP27xmatrix4core27ScrollReadingCompensatePlan(3, 0, false);
var _M0FP27xmatrix4core41scroll__plan__reading__scroll__event__x10N6recordS530 = new _M0TP27xmatrix4core28ScrollReadingScrollEventPlan(0, 0);
var _M0FP27xmatrix4core41scroll__plan__reading__scroll__event__x10N6recordS531 = new _M0TP27xmatrix4core28ScrollReadingScrollEventPlan(3, 0);
var _M0FP27xmatrix4core41scroll__plan__reading__scroll__event__x10N6recordS532 = new _M0TP27xmatrix4core28ScrollReadingScrollEventPlan(1, 0);
var _M0FP27xmatrix4core28routing__clamp__observed__msN6recordS539 = new _M0TP27xmatrix4core19ClampedObservedTime(false, 0n);
var _M0FP27xmatrix4core28quota__retry__decide__choiceN6recordS629 = new _M0TP27xmatrix4core24QuotaRetryChoiceDecision(4, 202, false, false);
var _M0FP27xmatrix4core28quota__retry__decide__choiceN6recordS630 = new _M0TP27xmatrix4core24QuotaRetryChoiceDecision(2, 202, false, true);
var _M0FP27xmatrix4core28quota__retry__decide__choiceN6recordS631 = new _M0TP27xmatrix4core24QuotaRetryChoiceDecision(1, 202, true, false);
var _M0FP27xmatrix4core22quota__recovery__routeN6recordS639 = new _M0TP27xmatrix4core18QuotaRecoveryRoute(0, false, true, false, false);
var _M0FP27xmatrix4core22quota__recovery__routeN6recordS640 = new _M0TP27xmatrix4core18QuotaRecoveryRoute(2, false, false, false, false);
var _M0FP27xmatrix4core34quota__classify__handoff__precheckN6recordS661 = new _M0TP27xmatrix4core23HandoffPrecheckDecision(false, 0, false);
var _M0FP27xmatrix4core24problem__surface__decideN6recordS701 = new _M0TP27xmatrix4core14ProblemSurface(0, true);
var _M0FP27xmatrix4core24problem__surface__decideN6recordS702 = new _M0TP27xmatrix4core14ProblemSurface(1, true);
var _M0FP27xmatrix4core24problem__surface__decideN6recordS703 = new _M0TP27xmatrix4core14ProblemSurface(2, true);
var _M0FP27xmatrix4core24problem__surface__decideN6recordS704 = new _M0TP27xmatrix4core14ProblemSurface(3, true);
var _M0FP27xmatrix4core24problem__surface__decideN6recordS705 = new _M0TP27xmatrix4core14ProblemSurface(5, false);
var _M0FP27xmatrix4core18norn__answer__gateN6recordS765 = new _M0TP27xmatrix4core22NornAnswerGateDecision(false, 403);
var _M0FP27xmatrix4core18norn__answer__gateN6recordS766 = new _M0TP27xmatrix4core22NornAnswerGateDecision(true, 200);
var _M0FP27xmatrix4core33mobile__dock__tab__switch__policyN6recordS813 = new _M0TP27xmatrix4core23MobileDockTabSwitchPlan(false, false, false);
var _M0FP27xmatrix4core33mobile__dock__tab__switch__policyN6recordS814 = new _M0TP27xmatrix4core23MobileDockTabSwitchPlan(false, false, true);
var _M0FP27xmatrix4core27live__insert__commit__startN6recordS964 = new _M0TP27xmatrix4core20LiveInsertCommitPlan(1, false, true, true);
var _M0FP27xmatrix4core27live__insert__commit__startN6recordS965 = new _M0TP27xmatrix4core20LiveInsertCommitPlan(3, true, false, false);
var _M0FP27xmatrix4core35decide__targeted__delivery__outcomeN6recordS1232 = new _M0TP27xmatrix4core24TargetedDeliveryDecision(5, false, false, true);
var _M0FP27xmatrix4core35decide__targeted__delivery__outcomeN6recordS1233 = new _M0TP27xmatrix4core24TargetedDeliveryDecision(0, false, false, false);
var _M0FP27xmatrix4core35decide__targeted__delivery__outcomeN6recordS1234 = new _M0TP27xmatrix4core24TargetedDeliveryDecision(1, true, false, false);
var _M0FP27xmatrix4core35decide__targeted__delivery__outcomeN6recordS1235 = new _M0TP27xmatrix4core24TargetedDeliveryDecision(2, false, false, false);
var _M0FP27xmatrix4core35decide__targeted__delivery__outcomeN6recordS1236 = new _M0TP27xmatrix4core24TargetedDeliveryDecision(3, false, true, false);
var _M0FP27xmatrix4core35decide__targeted__delivery__outcomeN6recordS1237 = new _M0TP27xmatrix4core24TargetedDeliveryDecision(4, false, false, true);
var _M0FP27xmatrix4core33resolve__mention__address__policyN6recordS1243 = new _M0TP27xmatrix4core24MentionAddressResolution(0, false, false);
var _M0FP27xmatrix4core33resolve__mention__address__policyN6recordS1244 = new _M0TP27xmatrix4core24MentionAddressResolution(1, true, true);
var _M0FP27xmatrix4core33resolve__mention__address__policyN6recordS1245 = new _M0TP27xmatrix4core24MentionAddressResolution(3, true, true);
var _M0FP27xmatrix4core33resolve__mention__address__policyN6recordS1246 = new _M0TP27xmatrix4core24MentionAddressResolution(4, true, false);
var _M0FP27xmatrix4core33resolve__mention__address__policyN6recordS1247 = new _M0TP27xmatrix4core24MentionAddressResolution(0, false, false);
var _M0FP27xmatrix4core33resolve__mention__address__policyN6recordS1248 = new _M0TP27xmatrix4core24MentionAddressResolution(3, true, true);
var _M0FP27xmatrix4core33resolve__mention__address__policyN6recordS1249 = new _M0TP27xmatrix4core24MentionAddressResolution(2, true, true);
var _M0FP27xmatrix4core33resolve__mention__address__policyN6recordS1250 = new _M0TP27xmatrix4core24MentionAddressResolution(4, true, false);
var _M0FP27xmatrix4core33resolve__mention__address__policyN6recordS1251 = new _M0TP27xmatrix4core24MentionAddressResolution(0, false, false);
var _M0FP27xmatrix4core28desktop__updater__init__stepN6recordS1285 = new _M0TP27xmatrix4core22DesktopUpdaterInitStep(3, false, false, 8, true);
var _M0FP27xmatrix4core29comment__ast__run__map__rangeN6recordS1364 = new _M0TP27xmatrix4core17CommentMappedSpan(false, 0n, 0n);
var _M0FP27xmatrix4core25page__comment__transitionN6recordS1394 = new _M0TP27xmatrix4core21PageCommentTransition(false, 1, false, false, false);
var _M0FP27xmatrix4core25page__comment__transitionN6recordS1395 = new _M0TP27xmatrix4core21PageCommentTransition(true, 2, false, false, true);
var _M0FP27xmatrix4core25page__comment__transitionN6recordS1396 = new _M0TP27xmatrix4core21PageCommentTransition(true, 1, false, true, false);
var _M0FP27xmatrix4core25page__comment__transitionN6recordS1397 = new _M0TP27xmatrix4core21PageCommentTransition(true, 2, false, false, true);
var _M0FP27xmatrix4core25page__comment__transitionN6recordS1398 = new _M0TP27xmatrix4core21PageCommentTransition(true, 2, false, false, true);
var _M0FP27xmatrix4core25page__comment__transitionN6recordS1399 = new _M0TP27xmatrix4core21PageCommentTransition(true, 0, false, false, false);
var _M0FP27xmatrix4core34read__selection__trigger__decisionN6recordS1416 = new _M0TP27xmatrix4core28ReadSelectionTriggerDecision(false, false, 0, -1);
var _M0FP27xmatrix4core34read__selection__trigger__decisionN6recordS1417 = new _M0TP27xmatrix4core28ReadSelectionTriggerDecision(true, false, 0, -1);
var _M0FP27xmatrix4core30resolve__comment__anchor__spanN6recordS1431 = new _M0TP27xmatrix4core23CommentAnchorSpanChoice(0, 0);
var _M0FP27xmatrix4core30comment__block__slot__decisionN6recordS1440 = new _M0TP27xmatrix4core24CommentBlockSlotDecision(true, 1);
var _M0FP27xmatrix4core30comment__block__slot__decisionN6recordS1441 = new _M0TP27xmatrix4core24CommentBlockSlotDecision(true, 2);
var _M0FP27xmatrix4core30comment__block__slot__decisionN6recordS1442 = new _M0TP27xmatrix4core24CommentBlockSlotDecision(false, 0);
var _M0FP27xmatrix4core35comment__reply__placement__decisionN6recordS1477 = new _M0TP27xmatrix4core21CommentReplyPlacement(2, 1);
var _M0FP27xmatrix4core35comment__reply__placement__decisionN6recordS1478 = new _M0TP27xmatrix4core21CommentReplyPlacement(1, 0);
var _M0FP27xmatrix4core35comment__reply__placement__decisionN6recordS1479 = new _M0TP27xmatrix4core21CommentReplyPlacement(2, 0);
var _M0FP27xmatrix4core34comment__inline__anchor__alignmentN6recordS1482 = new _M0TP27xmatrix4core28CommentInlineAnchorAlignment(0, 0, false);
var _M0FP27xmatrix4core32comment__crystallize__transitionN6recordS1525 = new _M0TP27xmatrix4core26CommentCrystallizeDecision(false, 1, 1, false, false, false);
var _M0FP27xmatrix4core32comment__crystallize__transitionN6recordS1526 = new _M0TP27xmatrix4core26CommentCrystallizeDecision(false, 2, 2, false, false, false);
var _M0FP27xmatrix4core32comment__crystallize__transitionN6recordS1527 = new _M0TP27xmatrix4core26CommentCrystallizeDecision(true, 0, 1, false, false, false);
var _M0FP27xmatrix4core32comment__crystallize__transitionN6recordS1528 = new _M0TP27xmatrix4core26CommentCrystallizeDecision(false, 3, 0, false, false, false);
var _M0FP27xmatrix4core32comment__crystallize__transitionN6recordS1529 = new _M0TP27xmatrix4core26CommentCrystallizeDecision(false, 4, 0, false, false, false);
var _M0FP27xmatrix4core40collaborator__birthplace__edit__dispatchN6recordS1561 = new _M0TP27xmatrix4core22BirthplaceEditDispatch(0, false);
var _M0FP27xmatrix4core40collaborator__birthplace__edit__dispatchN6recordS1562 = new _M0TP27xmatrix4core22BirthplaceEditDispatch(0, true);
var _M0FP27xmatrix4core40collaborator__birthplace__edit__dispatchN6recordS1563 = new _M0TP27xmatrix4core22BirthplaceEditDispatch(0, false);
var _M0FP27xmatrix4core40collaborator__birthplace__edit__dispatchN6recordS1564 = new _M0TP27xmatrix4core22BirthplaceEditDispatch(4, false);
var _M0FP27xmatrix4core40collaborator__birthplace__edit__dispatchN6recordS1565 = new _M0TP27xmatrix4core22BirthplaceEditDispatch(3, false);
var _M0FP27xmatrix4core40collaborator__birthplace__edit__dispatchN6recordS1566 = new _M0TP27xmatrix4core22BirthplaceEditDispatch(2, false);
var _M0FP27xmatrix4core40collaborator__birthplace__edit__dispatchN6recordS1567 = new _M0TP27xmatrix4core22BirthplaceEditDispatch(0, false);
var _M0FP27xmatrix4core33channel__doc__patch__chunk__sliceN6recordS1830 = new _M0TP27xmatrix4core25ChannelDocChunkPatchSlice(0, 0, 0);
var _M0FP27xmatrix4core33channel__doc__patch__chunk__sliceN6recordS1831 = new _M0TP27xmatrix4core25ChannelDocChunkPatchSlice(0, 0, 0);
var _M0FP27xmatrix4core30channel__about__name__decisionN6recordS1875 = new _M0TP27xmatrix4core24ChannelAboutNameDecision(false, false, false);
var _M0FP27xmatrix4core34block__resolve__one__level__parentN6recordS2008 = new _M0TP27xmatrix4core21OneLevelPlacementPlan(1, 0);
var _M0FP27xmatrix4core34block__resolve__one__level__parentN6recordS2009 = new _M0TP27xmatrix4core21OneLevelPlacementPlan(0, 2);
var _M0FP27xmatrix4core27cross__space__grant__decideN6recordS2056 = new _M0TP27xmatrix4core23CrossSpaceGrantDecision(0, 3);
var _M0FP27xmatrix4core27cross__space__grant__decideN6recordS2057 = new _M0TP27xmatrix4core23CrossSpaceGrantDecision(1, 3);
var _M0FP27xmatrix4core27cross__space__grant__decideN6recordS2058 = new _M0TP27xmatrix4core23CrossSpaceGrantDecision(0, 2);
var _M0FP27xmatrix4core27cross__space__grant__decideN6recordS2059 = new _M0TP27xmatrix4core23CrossSpaceGrantDecision(1, 2);
var _M0FP27xmatrix4core27cross__space__grant__decideN6recordS2060 = new _M0TP27xmatrix4core23CrossSpaceGrantDecision(0, 1);
var _M0FP27xmatrix4core27cross__space__grant__decideN6recordS2061 = new _M0TP27xmatrix4core23CrossSpaceGrantDecision(4, 0);
var _M0FP27xmatrix4core27cross__space__grant__decideN6recordS2062 = new _M0TP27xmatrix4core23CrossSpaceGrantDecision(1, 1);
var _M0FP27xmatrix4core29ai__dual__pool__reserve__planN6recordS2151 = new _M0TP27xmatrix4core13AiReservePlan(false, 1, 2, 0, 0, 0, 0, 0);
var _M0FP27xmatrix4core24parse__fence__info__tailN6recordS128 = new _M0TP27xmatrix4core14FenceLineParse(0, 0, 0, 0, false);
var _M0FP27xmatrix4core28markdown__parse__fence__lineN6recordS143 = new _M0TP27xmatrix4core14FenceLineParse(0, 0, 0, 0, false);
var _M0FP27xmatrix4core28markdown__parse__fence__lineN6recordS144 = new _M0TP27xmatrix4core14FenceLineParse(0, 0, 0, 0, false);
var _M0FP27xmatrix4core28markdown__parse__fence__lineN6recordS145 = new _M0TP27xmatrix4core14FenceLineParse(0, 0, 0, 0, false);
var _M0FP27xmatrix4core35scan__trailing__field__prefix__wordN6recordS217 = new _M0TP27xmatrix4core10SpanBounds(0, 0);
var _M0FP27xmatrix4core35scan__trailing__field__prefix__wordN6recordS218 = new _M0TP27xmatrix4core10SpanBounds(0, 0);
var _M0FP27xmatrix4core35scan__trailing__field__prefix__wordN6recordS219 = new _M0TP27xmatrix4core10SpanBounds(0, 0);
var _M0FP27xmatrix4core40find__trailing__condition__summon__fieldN6recordS238 = new _M0TP27xmatrix4core10SpanBounds(0, 0);
var _M0FP27xmatrix4core40find__trailing__condition__summon__fieldN6recordS239 = new _M0TP27xmatrix4core10SpanBounds(0, 0);
var _M0FP27xmatrix4core40find__trailing__condition__summon__fieldN6recordS240 = new _M0TP27xmatrix4core10SpanBounds(0, 0);
var _M0FP27xmatrix4core40find__trailing__condition__summon__fieldN6recordS241 = new _M0TP27xmatrix4core10SpanBounds(0, 0);
var _M0FP27xmatrix4core40find__trailing__condition__summon__fieldN6recordS242 = new _M0TP27xmatrix4core10SpanBounds(0, 0);
var _M0FP27xmatrix4core37parse__stopped__collaborator__commentN6recordS259 = new _M0TP27xmatrix4core19StoppedCommentParse(false, 0, 0, 0);
var _M0FP27xmatrix4core37parse__stopped__collaborator__commentN6recordS260 = new _M0TP27xmatrix4core19StoppedCommentParse(false, 0, 0, 0);
var _M0FP27xmatrix4core37parse__stopped__collaborator__commentN6recordS261 = new _M0TP27xmatrix4core19StoppedCommentParse(false, 0, 0, 0);
var _M0FP27xmatrix4core37parse__stopped__collaborator__commentN6recordS262 = new _M0TP27xmatrix4core19StoppedCommentParse(false, 0, 0, 0);
var _M0FP27xmatrix4core31markdown__next__bracket__targetN6recordS293 = new _M0TP27xmatrix4core19MarkdownBracketSpan(false, 0, 0, 0, 0);
var _M0FP27xmatrix4core31markdown__next__bracket__targetN6recordS294 = new _M0TP27xmatrix4core19MarkdownBracketSpan(false, 0, 0, 0, 0);
var _M0FP27xmatrix4core31markdown__next__bracket__targetN6recordS295 = new _M0TP27xmatrix4core19MarkdownBracketSpan(false, 0, 0, 0, 0);
var _M0FP27xmatrix4core31markdown__next__bracket__targetN6recordS296 = new _M0TP27xmatrix4core19MarkdownBracketSpan(false, 0, 0, 0, 0);
var _M0FP27xmatrix4core27table__cell__classify__unitN6recordS399 = new _M0TP27xmatrix4core17TableCellUnitStep(2, 1);
var _M0FP27xmatrix4core24draft__plan__send__splitN6recordS1202 = new _M0TP27xmatrix4core18DraftSendSplitPlan(0, 0, 0);
function _M0FP27xmatrix4core29ifc__dsl__apply__authored__op(s, op_body_hash, op_commit_now) {
  const next_pending = op_commit_now ? s.pending_op_count : s.pending_op_count + 1 | 0;
  const next_version = op_commit_now ? BigInt.asUintN(64, s.committed_version + 1n) : s.committed_version;
  const next_committed_hash = op_commit_now ? op_body_hash : s.committed_body_hash;
  const next_settled = op_commit_now ? s.settled_op_count + 1 | 0 : s.settled_op_count;
  const next = new _M0TP27xmatrix4core11IfcDocState(op_body_hash, next_pending, s.active_ticket_id, next_committed_hash, next_version, next_settled, s.preview_body_hash, s.warmup_version, s.acked_hint_seq, s.runtime_chip_tag, s.low_branch_flag, s.ime_candidate_hash);
  return new _M0TP27xmatrix4core14IfcStepOutcome(next, op_commit_now ? 1 : 0, op_commit_now ? op_body_hash : 0n, op_commit_now ? next_version : 0n, op_commit_now ? next_settled : 0);
}
function _M0FP27xmatrix4core40ifc__dsl__ni__apply__authored__op__holds(s1, s2, op_body_hash, op_commit_now) {
  const o1 = _M0FP27xmatrix4core29ifc__dsl__apply__authored__op(s1, op_body_hash, op_commit_now);
  const o2 = _M0FP27xmatrix4core29ifc__dsl__apply__authored__op(s2, op_body_hash, op_commit_now);
  return BigInt.asUintN(64, o1.next.authored_body_hash) === BigInt.asUintN(64, o2.next.authored_body_hash) && (o1.next.pending_op_count === o2.next.pending_op_count && (BigInt.asUintN(64, o1.next.active_ticket_id) === BigInt.asUintN(64, o2.next.active_ticket_id) && (BigInt.asUintN(64, o1.next.committed_body_hash) === BigInt.asUintN(64, o2.next.committed_body_hash) && (BigInt.asUintN(64, o1.next.committed_version) === BigInt.asUintN(64, o2.next.committed_version) && (o1.next.settled_op_count === o2.next.settled_op_count && (o1.write_plan_kind === o2.write_plan_kind && (BigInt.asUintN(64, o1.plan_body_hash) === BigInt.asUintN(64, o2.plan_body_hash) && (BigInt.asUintN(64, o1.plan_version) === BigInt.asUintN(64, o2.plan_version) && o1.plan_settled_count === o2.plan_settled_count))))))));
}
function _M0FP27xmatrix4core37ifc__dsl__apply__verified__checkpoint(s, checkpoint_body_hash, checkpoint_version, checkpoint_settled_count) {
  const advance = BigInt.asIntN(64, checkpoint_version) > BigInt.asIntN(64, s.committed_version);
  const next_committed_hash = advance ? checkpoint_body_hash : s.committed_body_hash;
  const next_committed_version = advance ? checkpoint_version : s.committed_version;
  const next_settled = advance ? checkpoint_settled_count : s.settled_op_count;
  const next = new _M0TP27xmatrix4core11IfcDocState(s.authored_body_hash, s.pending_op_count, s.active_ticket_id, next_committed_hash, next_committed_version, next_settled, s.preview_body_hash, s.warmup_version, s.acked_hint_seq, s.runtime_chip_tag, s.low_branch_flag, s.ime_candidate_hash);
  return new _M0TP27xmatrix4core14IfcStepOutcome(next, 0, 0n, 0n, 0);
}
function _M0FP27xmatrix4core48ifc__dsl__ni__apply__verified__checkpoint__holds(s1, s2, checkpoint_body_hash, checkpoint_version, checkpoint_settled_count) {
  const o1 = _M0FP27xmatrix4core37ifc__dsl__apply__verified__checkpoint(s1, checkpoint_body_hash, checkpoint_version, checkpoint_settled_count);
  const o2 = _M0FP27xmatrix4core37ifc__dsl__apply__verified__checkpoint(s2, checkpoint_body_hash, checkpoint_version, checkpoint_settled_count);
  return BigInt.asUintN(64, o1.next.authored_body_hash) === BigInt.asUintN(64, o2.next.authored_body_hash) && (o1.next.pending_op_count === o2.next.pending_op_count && (BigInt.asUintN(64, o1.next.active_ticket_id) === BigInt.asUintN(64, o2.next.active_ticket_id) && (BigInt.asUintN(64, o1.next.committed_body_hash) === BigInt.asUintN(64, o2.next.committed_body_hash) && (BigInt.asUintN(64, o1.next.committed_version) === BigInt.asUintN(64, o2.next.committed_version) && (o1.next.settled_op_count === o2.next.settled_op_count && (o1.write_plan_kind === o2.write_plan_kind && (BigInt.asUintN(64, o1.plan_body_hash) === BigInt.asUintN(64, o2.plan_body_hash) && (BigInt.asUintN(64, o1.plan_version) === BigInt.asUintN(64, o2.plan_version) && o1.plan_settled_count === o2.plan_settled_count))))))));
}
function _M0FP27xmatrix4core33ifc__dsl__ingest__history__warmup(s, page_body_hash, page_version) {
  const take_page = BigInt.asIntN(64, page_version) > BigInt.asIntN(64, s.warmup_version);
  const next_preview = take_page ? page_body_hash : s.preview_body_hash;
  const next_warmup_ver = take_page ? page_version : s.warmup_version;
  const next = new _M0TP27xmatrix4core11IfcDocState(s.authored_body_hash, s.pending_op_count, s.active_ticket_id, s.committed_body_hash, s.committed_version, s.settled_op_count, next_preview, next_warmup_ver, s.acked_hint_seq, s.runtime_chip_tag, s.low_branch_flag, s.ime_candidate_hash);
  return new _M0TP27xmatrix4core14IfcStepOutcome(next, 0, 0n, 0n, 0);
}
function _M0FP27xmatrix4core44ifc__dsl__ni__ingest__history__warmup__holds(s1, s2, page_body_hash_a, page_version_a, page_body_hash_b, page_version_b) {
  const o1 = _M0FP27xmatrix4core33ifc__dsl__ingest__history__warmup(s1, page_body_hash_a, page_version_a);
  const o2 = _M0FP27xmatrix4core33ifc__dsl__ingest__history__warmup(s2, page_body_hash_b, page_version_b);
  return BigInt.asUintN(64, o1.next.authored_body_hash) === BigInt.asUintN(64, o2.next.authored_body_hash) && (o1.next.pending_op_count === o2.next.pending_op_count && (BigInt.asUintN(64, o1.next.active_ticket_id) === BigInt.asUintN(64, o2.next.active_ticket_id) && (BigInt.asUintN(64, o1.next.committed_body_hash) === BigInt.asUintN(64, o2.next.committed_body_hash) && (BigInt.asUintN(64, o1.next.committed_version) === BigInt.asUintN(64, o2.next.committed_version) && (o1.next.settled_op_count === o2.next.settled_op_count && (o1.write_plan_kind === o2.write_plan_kind && (BigInt.asUintN(64, o1.plan_body_hash) === BigInt.asUintN(64, o2.plan_body_hash) && (BigInt.asUintN(64, o1.plan_version) === BigInt.asUintN(64, o2.plan_version) && o1.plan_settled_count === o2.plan_settled_count))))))));
}
function _M0FP27xmatrix4core34ifc__dsl__ingest__persistence__ack(s, ack_seq) {
  const next_ack = BigInt.asIntN(64, ack_seq) > BigInt.asIntN(64, s.acked_hint_seq) ? ack_seq : s.acked_hint_seq;
  const next = new _M0TP27xmatrix4core11IfcDocState(s.authored_body_hash, s.pending_op_count, s.active_ticket_id, s.committed_body_hash, s.committed_version, s.settled_op_count, s.preview_body_hash, s.warmup_version, next_ack, s.runtime_chip_tag, s.low_branch_flag, s.ime_candidate_hash);
  return new _M0TP27xmatrix4core14IfcStepOutcome(next, 0, 0n, 0n, 0);
}
function _M0FP27xmatrix4core45ifc__dsl__ni__ingest__persistence__ack__holds(s1, s2, ack_seq_a, ack_seq_b) {
  const o1 = _M0FP27xmatrix4core34ifc__dsl__ingest__persistence__ack(s1, ack_seq_a);
  const o2 = _M0FP27xmatrix4core34ifc__dsl__ingest__persistence__ack(s2, ack_seq_b);
  return BigInt.asUintN(64, o1.next.authored_body_hash) === BigInt.asUintN(64, o2.next.authored_body_hash) && (o1.next.pending_op_count === o2.next.pending_op_count && (BigInt.asUintN(64, o1.next.active_ticket_id) === BigInt.asUintN(64, o2.next.active_ticket_id) && (BigInt.asUintN(64, o1.next.committed_body_hash) === BigInt.asUintN(64, o2.next.committed_body_hash) && (BigInt.asUintN(64, o1.next.committed_version) === BigInt.asUintN(64, o2.next.committed_version) && (o1.next.settled_op_count === o2.next.settled_op_count && (o1.write_plan_kind === o2.write_plan_kind && (BigInt.asUintN(64, o1.plan_body_hash) === BigInt.asUintN(64, o2.plan_body_hash) && (BigInt.asUintN(64, o1.plan_version) === BigInt.asUintN(64, o2.plan_version) && o1.plan_settled_count === o2.plan_settled_count))))))));
}
function _M0FP27xmatrix4core37ifc__dsl__ingest__runtime__projection(s, chip_tag, branch_flag, candidate_hash) {
  const next = new _M0TP27xmatrix4core11IfcDocState(s.authored_body_hash, s.pending_op_count, s.active_ticket_id, s.committed_body_hash, s.committed_version, s.settled_op_count, s.preview_body_hash, s.warmup_version, s.acked_hint_seq, chip_tag, branch_flag, candidate_hash);
  return new _M0TP27xmatrix4core14IfcStepOutcome(next, 0, 0n, 0n, 0);
}
function _M0FP27xmatrix4core48ifc__dsl__ni__ingest__runtime__projection__holds(s1, s2, chip_tag_a, branch_flag_a, candidate_hash_a, chip_tag_b, branch_flag_b, candidate_hash_b) {
  const o1 = _M0FP27xmatrix4core37ifc__dsl__ingest__runtime__projection(s1, chip_tag_a, branch_flag_a, candidate_hash_a);
  const o2 = _M0FP27xmatrix4core37ifc__dsl__ingest__runtime__projection(s2, chip_tag_b, branch_flag_b, candidate_hash_b);
  return BigInt.asUintN(64, o1.next.authored_body_hash) === BigInt.asUintN(64, o2.next.authored_body_hash) && (o1.next.pending_op_count === o2.next.pending_op_count && (BigInt.asUintN(64, o1.next.active_ticket_id) === BigInt.asUintN(64, o2.next.active_ticket_id) && (BigInt.asUintN(64, o1.next.committed_body_hash) === BigInt.asUintN(64, o2.next.committed_body_hash) && (BigInt.asUintN(64, o1.next.committed_version) === BigInt.asUintN(64, o2.next.committed_version) && (o1.next.settled_op_count === o2.next.settled_op_count && (o1.write_plan_kind === o2.write_plan_kind && (BigInt.asUintN(64, o1.plan_body_hash) === BigInt.asUintN(64, o2.plan_body_hash) && (BigInt.asUintN(64, o1.plan_version) === BigInt.asUintN(64, o2.plan_version) && o1.plan_settled_count === o2.plan_settled_count))))))));
}
function _M0FP27xmatrix4core26ifc__op__fifo__can__commit(has_prev, prev_disposition) {
  return !has_prev ? true : prev_disposition === 1 || (prev_disposition === 2 || prev_disposition === 3);
}
function _M0FP27xmatrix4core33ifc__op__ledger__replay__decision(op_disposition, higher_seq_settled, undo_occurred_later) {
  return op_disposition === 1 || op_disposition === 2 ? 0 : op_disposition === 3 ? 1 : 2;
}
function _M0FP27xmatrix4core24ifc__rebase__insert__pos(local_pos, remote_pos, remote_len) {
  return remote_pos <= local_pos ? local_pos + remote_len | 0 : local_pos;
}
function _M0FP27xmatrix4core30ifc__resolve__anchor__decision(predecessor_discarded, anchor_item_live, has_causal_diff, context_unique_and_matched, target_span_overlapped) {
  return predecessor_discarded || (!anchor_item_live || target_span_overlapped) ? 2 : !has_causal_diff ? 1 : !context_unique_and_matched ? 2 : 0;
}
function _M0FP27xmatrix4core31ifc__live__anchor__rebase__mode(is_selection, anchor_intact, text_unchanged) {
  return is_selection && (anchor_intact && text_unchanged) ? 1 : 0;
}
function _M0FP27xmatrix4core26ifc__native__delete__start(before, after, start, target_end, backward) {
  if (after < 0 || (after > before || (start < 0 || (target_end < start || target_end > before)))) {
    return -1;
  } else {
    const removed = before - after | 0;
    return start < target_end ? ((target_end - start | 0) === removed ? start : -1) : backward ? (removed <= start ? start - removed | 0 : -1) : start <= after ? start : -1;
  }
}
function _M0FP27xmatrix4core31ifc__validate__live__token__pin(item_deleted, start_pos, end_pos, first_item_matches, trigger_text_matches) {
  return item_deleted ? 1 : start_pos >= end_pos ? 2 : !first_item_matches ? 3 : !trigger_text_matches ? 4 : 0;
}
function _M0FP27xmatrix4core16ifc__ime__reduce(prev_phase, session_id, session_committed, has_candidate, event_kind, is_trusted, is_composing, has_data, has_user_focus_gesture) {
  if (event_kind === 0) {
    return !is_trusted ? new _M0TP27xmatrix4core10IfcImeStep(prev_phase, session_id, session_committed, has_candidate, false) : prev_phase === 2 && (has_candidate && !session_committed) ? new _M0TP27xmatrix4core10IfcImeStep(1, session_id + 1 | 0, false, false, true) : new _M0TP27xmatrix4core10IfcImeStep(1, session_id + 1 | 0, false, false, false);
  } else {
    if (event_kind === 1) {
      return !is_trusted ? new _M0TP27xmatrix4core10IfcImeStep(prev_phase, session_id, session_committed, has_candidate, false) : new _M0TP27xmatrix4core10IfcImeStep(1, session_id, session_committed, has_data, false);
    } else {
      if (event_kind === 2) {
        if (prev_phase === 0) {
          return new _M0TP27xmatrix4core10IfcImeStep(0, session_id, session_committed, false, false);
        } else {
          if (is_trusted) {
            const should_commit = has_candidate && (has_data && !session_committed);
            return new _M0TP27xmatrix4core10IfcImeStep(0, session_id, session_committed || should_commit, false, should_commit);
          } else {
            return new _M0TP27xmatrix4core10IfcImeStep(has_candidate && has_data ? 2 : 0, session_id, session_committed, has_candidate && has_data, false);
          }
        }
      } else {
        return event_kind === 3 ? new _M0TP27xmatrix4core10IfcImeStep(0, session_id, false, false, false) : event_kind === 4 ? (is_trusted && (!is_composing && (prev_phase === 2 && (has_candidate && !session_committed))) ? new _M0TP27xmatrix4core10IfcImeStep(0, session_id, true, false, true) : new _M0TP27xmatrix4core10IfcImeStep(prev_phase, session_id, session_committed, has_candidate, false)) : is_trusted && (has_user_focus_gesture && (prev_phase === 2 && (has_candidate && !session_committed))) ? new _M0TP27xmatrix4core10IfcImeStep(0, session_id, true, false, true) : new _M0TP27xmatrix4core10IfcImeStep(prev_phase, session_id, session_committed, has_candidate, false);
      }
    }
  }
}
function _M0FP27xmatrix4core34ifc__history__row__merge__decision(held_recalled, incoming_recalled, held_version, incoming_version, held_edited_at, incoming_edited_at) {
  return held_recalled && !incoming_recalled ? 0 : !held_recalled && incoming_recalled ? 1 : BigInt.asIntN(64, incoming_version) > BigInt.asIntN(64, held_version) ? 1 : BigInt.asIntN(64, incoming_version) < BigInt.asIntN(64, held_version) ? 0 : BigInt.asIntN(64, incoming_edited_at) > BigInt.asIntN(64, held_edited_at) ? 1 : 0;
}
function _M0FP27xmatrix4core39ifc__stream__persisted__merge__decision(has_local, local_entity, local_live, has_explicit_entity, incoming_entity, is_tombstone) {
  return is_tombstone ? 1 : !has_local ? 1 : !has_explicit_entity ? (BigInt.asIntN(64, local_entity) >= BigInt.asIntN(64, 1n) ? 0 : 1) : BigInt.asIntN(64, incoming_entity) > BigInt.asIntN(64, local_entity) ? 1 : BigInt.asUintN(64, incoming_entity) === BigInt.asUintN(64, local_entity) && BigInt.asUintN(64, local_live) === BigInt.asUintN(64, 0n) ? 1 : 0;
}
function _M0FP27xmatrix4core24is__horizontal__ws__code(c) {
  return c === 9 || (c === 32 || (c === 160 || (c === 5760 || (c >= 8192 && c <= 8202 || (c === 8239 || (c === 8287 || c === 12288))))));
}
function _M0FP27xmatrix4core16is__js__ws__code(c) {
  return _M0FP27xmatrix4core24is__horizontal__ws__code(c) || (c === 10 || (c === 11 || (c === 12 || (c === 13 || (c === 8232 || (c === 8233 || c === 65279))))));
}
function _M0FP27xmatrix4core23is__norn__answer__delim(c, allow_newline, allow_ideographic_comma) {
  return c === 44 || (c === 65292 || (c === 59 || (c === 65307 || (allow_newline && c === 10 || allow_ideographic_comma && c === 12289))));
}
function _M0FP27xmatrix4core26is__recommended__ascii__at(codes, start) {
  const _p = start >>> 0 < codes.length ? codes[start] : $oob();
  if ((_p >= 65 && _p <= 90 ? _p + 32 | 0 : _p) === 114) {
    let _tmp;
    const _tmp$2 = start + 1 | 0;
    const _p$2 = _tmp$2 >>> 0 < codes.length ? codes[_tmp$2] : $oob();
    if ((_p$2 >= 65 && _p$2 <= 90 ? _p$2 + 32 | 0 : _p$2) === 101) {
      let _tmp$3;
      const _tmp$4 = start + 2 | 0;
      const _p$3 = _tmp$4 >>> 0 < codes.length ? codes[_tmp$4] : $oob();
      if ((_p$3 >= 65 && _p$3 <= 90 ? _p$3 + 32 | 0 : _p$3) === 99) {
        let _tmp$5;
        const _tmp$6 = start + 3 | 0;
        const _p$4 = _tmp$6 >>> 0 < codes.length ? codes[_tmp$6] : $oob();
        if ((_p$4 >= 65 && _p$4 <= 90 ? _p$4 + 32 | 0 : _p$4) === 111) {
          let _tmp$7;
          const _tmp$8 = start + 4 | 0;
          const _p$5 = _tmp$8 >>> 0 < codes.length ? codes[_tmp$8] : $oob();
          if ((_p$5 >= 65 && _p$5 <= 90 ? _p$5 + 32 | 0 : _p$5) === 109) {
            let _tmp$9;
            const _tmp$10 = start + 5 | 0;
            const _p$6 = _tmp$10 >>> 0 < codes.length ? codes[_tmp$10] : $oob();
            if ((_p$6 >= 65 && _p$6 <= 90 ? _p$6 + 32 | 0 : _p$6) === 109) {
              let _tmp$11;
              const _tmp$12 = start + 6 | 0;
              const _p$7 = _tmp$12 >>> 0 < codes.length ? codes[_tmp$12] : $oob();
              if ((_p$7 >= 65 && _p$7 <= 90 ? _p$7 + 32 | 0 : _p$7) === 101) {
                let _tmp$13;
                const _tmp$14 = start + 7 | 0;
                const _p$8 = _tmp$14 >>> 0 < codes.length ? codes[_tmp$14] : $oob();
                if ((_p$8 >= 65 && _p$8 <= 90 ? _p$8 + 32 | 0 : _p$8) === 110) {
                  let _tmp$15;
                  const _tmp$16 = start + 8 | 0;
                  const _p$9 = _tmp$16 >>> 0 < codes.length ? codes[_tmp$16] : $oob();
                  if ((_p$9 >= 65 && _p$9 <= 90 ? _p$9 + 32 | 0 : _p$9) === 100) {
                    let _tmp$17;
                    const _tmp$18 = start + 9 | 0;
                    const _p$10 = _tmp$18 >>> 0 < codes.length ? codes[_tmp$18] : $oob();
                    if ((_p$10 >= 65 && _p$10 <= 90 ? _p$10 + 32 | 0 : _p$10) === 101) {
                      const _tmp$19 = start + 10 | 0;
                      const _p$11 = _tmp$19 >>> 0 < codes.length ? codes[_tmp$19] : $oob();
                      _tmp$17 = (_p$11 >= 65 && _p$11 <= 90 ? _p$11 + 32 | 0 : _p$11) === 100;
                    } else {
                      _tmp$17 = false;
                    }
                    _tmp$15 = _tmp$17;
                  } else {
                    _tmp$15 = false;
                  }
                  _tmp$13 = _tmp$15;
                } else {
                  _tmp$13 = false;
                }
                _tmp$11 = _tmp$13;
              } else {
                _tmp$11 = false;
              }
              _tmp$9 = _tmp$11;
            } else {
              _tmp$9 = false;
            }
            _tmp$7 = _tmp$9;
          } else {
            _tmp$7 = false;
          }
          _tmp$5 = _tmp$7;
        } else {
          _tmp$5 = false;
        }
        _tmp$3 = _tmp$5;
      } else {
        _tmp$3 = false;
      }
      _tmp = _tmp$3;
    } else {
      _tmp = false;
    }
    return _tmp;
  } else {
    return false;
  }
}
function _M0FP27xmatrix4core24parse__fence__info__tail(codes, kind, marker_len, after_marker) {
  const len = codes.length;
  let has_backtick;
  if (kind === 1) {
    let _tmp = after_marker;
    while (true) {
      const j = _tmp;
      if (j < len) {
        if ((j >>> 0 < codes.length ? codes[j] : $oob()) === 96) {
          has_backtick = true;
          break;
        }
        _tmp = j + 1 | 0;
        continue;
      } else {
        has_backtick = false;
        break;
      }
    }
  } else {
    has_backtick = false;
  }
  if (has_backtick) {
    return _M0FP27xmatrix4core24parse__fence__info__tailN6recordS128;
  } else {
    let info_start;
    let _tmp = after_marker;
    while (true) {
      const j = _tmp;
      if (j < len) {
        if (!_M0FP27xmatrix4core16is__js__ws__code(j >>> 0 < codes.length ? codes[j] : $oob())) {
          info_start = j;
          break;
        }
        _tmp = j + 1 | 0;
        continue;
      } else {
        info_start = j;
        break;
      }
    }
    if (info_start >= len) {
      return new _M0TP27xmatrix4core14FenceLineParse(kind, marker_len, after_marker, after_marker, true);
    } else {
      let info_end;
      let _tmp$2 = 0;
      while (true) {
        const offset = _tmp$2;
        if (offset < (len - info_start | 0)) {
          const _tmp$3 = (len - 1 | 0) - offset | 0;
          if (!_M0FP27xmatrix4core16is__js__ws__code(_tmp$3 >>> 0 < codes.length ? codes[_tmp$3] : $oob())) {
            info_end = len - offset | 0;
            break;
          }
          _tmp$2 = offset + 1 | 0;
          continue;
        } else {
          info_end = info_start;
          break;
        }
      }
      return new _M0TP27xmatrix4core14FenceLineParse(kind, marker_len, info_start, info_end, false);
    }
  }
}
function _M0FP27xmatrix4core28markdown__parse__fence__line(codes) {
  const len = codes.length;
  const indent_limit = len < 3 ? len : 3;
  let marker_start;
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < indent_limit) {
      if (!_M0FP27xmatrix4core16is__js__ws__code(i >>> 0 < codes.length ? codes[i] : $oob())) {
        marker_start = i;
        break;
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      marker_start = i;
      break;
    }
  }
  if (marker_start >= len) {
    return _M0FP27xmatrix4core28markdown__parse__fence__lineN6recordS143;
  } else {
    const ch = marker_start >>> 0 < codes.length ? codes[marker_start] : $oob();
    const kind = ch === 96 ? 1 : ch === 126 ? 2 : 0;
    if (kind === 0) {
      return _M0FP27xmatrix4core28markdown__parse__fence__lineN6recordS144;
    } else {
      let after_marker;
      let _tmp$2 = marker_start;
      while (true) {
        const i = _tmp$2;
        if (i < len) {
          if ((i >>> 0 < codes.length ? codes[i] : $oob()) !== ch) {
            after_marker = i;
            break;
          }
          _tmp$2 = i + 1 | 0;
          continue;
        } else {
          after_marker = i;
          break;
        }
      }
      const marker_len = after_marker - marker_start | 0;
      return marker_len < 3 ? _M0FP27xmatrix4core28markdown__parse__fence__lineN6recordS145 : _M0FP27xmatrix4core24parse__fence__info__tail(codes, kind, marker_len, after_marker);
    }
  }
}
function _M0FP27xmatrix4core25collaborator__fence__step(open_kind, open_len, active_start, line_index, line_kind, line_marker_len, line_is_close_only, line_is_collab_info) {
  return open_kind === 0 ? (line_kind === 0 ? _M0FP27xmatrix4core25collaborator__fence__stepN6recordS158 : new _M0TP27xmatrix4core13FenceScanStep(line_kind, line_marker_len, line_is_collab_info ? line_index : -1, false, 0, 0)) : line_is_close_only && (line_kind === open_kind && line_marker_len >= open_len) ? (active_start >= 0 ? new _M0TP27xmatrix4core13FenceScanStep(0, 0, -1, true, active_start, line_index) : _M0FP27xmatrix4core25collaborator__fence__stepN6recordS159) : new _M0TP27xmatrix4core13FenceScanStep(open_kind, open_len, active_start, false, 0, 0);
}
function _M0FP27xmatrix4core28trim__horizontal__ws__bounds(codes) {
  const len = codes.length;
  let span_start;
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < len) {
      if (!_M0FP27xmatrix4core24is__horizontal__ws__code(i >>> 0 < codes.length ? codes[i] : $oob())) {
        span_start = i;
        break;
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      span_start = i;
      break;
    }
  }
  let span_end;
  let _tmp$2 = 0;
  while (true) {
    const offset = _tmp$2;
    if (offset < (len - span_start | 0)) {
      const _tmp$3 = (len - 1 | 0) - offset | 0;
      if (!_M0FP27xmatrix4core24is__horizontal__ws__code(_tmp$3 >>> 0 < codes.length ? codes[_tmp$3] : $oob())) {
        span_end = len - offset | 0;
        break;
      }
      _tmp$2 = offset + 1 | 0;
      continue;
    } else {
      span_end = span_start;
      break;
    }
  }
  return new _M0TP27xmatrix4core10SpanBounds(span_start, span_end);
}
function _M0FP27xmatrix4core39norn__strip__trailing__recommended__end(codes) {
  const len = codes.length;
  let badge_start_cjk;
  if (len >= 4) {
    const _tmp = len - 1 | 0;
    const close = _tmp >>> 0 < codes.length ? codes[_tmp] : $oob();
    const _tmp$2 = len - 4 | 0;
    const open = _tmp$2 >>> 0 < codes.length ? codes[_tmp$2] : $oob();
    const matched_brackets = open === 91 && close === 93 || open === 40 && close === 41;
    let _tmp$3;
    if (matched_brackets) {
      let _tmp$4;
      const _tmp$5 = len - 3 | 0;
      if ((_tmp$5 >>> 0 < codes.length ? codes[_tmp$5] : $oob()) === 25512) {
        const _tmp$6 = len - 2 | 0;
        _tmp$4 = (_tmp$6 >>> 0 < codes.length ? codes[_tmp$6] : $oob()) === 33616;
      } else {
        _tmp$4 = false;
      }
      _tmp$3 = _tmp$4;
    } else {
      _tmp$3 = false;
    }
    if (_tmp$3) {
      badge_start_cjk = len - 4 | 0;
    } else {
      badge_start_cjk = -1;
    }
  } else {
    badge_start_cjk = -1;
  }
  let badge_start;
  if (badge_start_cjk !== -1) {
    badge_start = badge_start_cjk;
  } else {
    if (len >= 13) {
      const _tmp = len - 1 | 0;
      const close = _tmp >>> 0 < codes.length ? codes[_tmp] : $oob();
      const _tmp$2 = len - 13 | 0;
      const open = _tmp$2 >>> 0 < codes.length ? codes[_tmp$2] : $oob();
      const matched_brackets = open === 91 && close === 93 || open === 40 && close === 41;
      badge_start = matched_brackets && _M0FP27xmatrix4core26is__recommended__ascii__at(codes, len - 12 | 0) ? len - 13 | 0 : -1;
    } else {
      badge_start = -1;
    }
  }
  if (badge_start === -1) {
    return new _M0TP27xmatrix4core18TrailingBadgeMatch(false, len);
  } else {
    let trimmed_end;
    let _tmp = 0;
    while (true) {
      const offset = _tmp;
      if (offset < badge_start) {
        const _tmp$2 = (badge_start - 1 | 0) - offset | 0;
        if (!_M0FP27xmatrix4core16is__js__ws__code(_tmp$2 >>> 0 < codes.length ? codes[_tmp$2] : $oob())) {
          trimmed_end = badge_start - offset | 0;
          break;
        }
        _tmp = offset + 1 | 0;
        continue;
      } else {
        trimmed_end = 0;
        break;
      }
    }
    return new _M0TP27xmatrix4core18TrailingBadgeMatch(true, trimmed_end);
  }
}
function _M0FP27xmatrix4core24norn__split__next__token(codes, start, allow_newline, allow_ideographic_comma) {
  const len = codes.length;
  let token_start;
  let _tmp = start;
  while (true) {
    const i = _tmp;
    if (i < len) {
      const c = i >>> 0 < codes.length ? codes[i] : $oob();
      if (!_M0FP27xmatrix4core16is__js__ws__code(c) && !_M0FP27xmatrix4core23is__norn__answer__delim(c, allow_newline, allow_ideographic_comma)) {
        token_start = i;
        break;
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      token_start = i;
      break;
    }
  }
  if (token_start >= len) {
    return new _M0TP27xmatrix4core13TokenScanStep(false, len, len, len);
  } else {
    let _tmp$2 = token_start + 1 | 0;
    let _tmp$3 = token_start + 1 | 0;
    while (true) {
      const j = _tmp$2;
      const token_end = _tmp$3;
      if (j < len) {
        const c = j >>> 0 < codes.length ? codes[j] : $oob();
        if (_M0FP27xmatrix4core23is__norn__answer__delim(c, allow_newline, allow_ideographic_comma)) {
          return new _M0TP27xmatrix4core13TokenScanStep(true, token_start, token_end, j + 1 | 0);
        }
        const next_end = !_M0FP27xmatrix4core16is__js__ws__code(c) ? j + 1 | 0 : token_end;
        _tmp$2 = j + 1 | 0;
        _tmp$3 = next_end;
        continue;
      } else {
        return new _M0TP27xmatrix4core13TokenScanStep(true, token_start, token_end, len);
      }
    }
  }
}
function _M0FP27xmatrix4core23is__ascii__letter__code(c) {
  return c >= 65 && c <= 90 || c >= 97 && c <= 122;
}
function _M0FP27xmatrix4core27is__field__word__tail__code(c) {
  return _M0FP27xmatrix4core23is__ascii__letter__code(c) || (c >= 48 && c <= 57 || (c === 95 || (c === 46 || c === 45)));
}
function _M0FP27xmatrix4core24is__handoff__literal__at(codes, start) {
  if ((start >>> 0 < codes.length ? codes[start] : $oob()) === 58) {
    let _tmp;
    const _tmp$2 = start + 1 | 0;
    if ((_tmp$2 >>> 0 < codes.length ? codes[_tmp$2] : $oob()) === 104) {
      let _tmp$3;
      const _tmp$4 = start + 2 | 0;
      if ((_tmp$4 >>> 0 < codes.length ? codes[_tmp$4] : $oob()) === 97) {
        let _tmp$5;
        const _tmp$6 = start + 3 | 0;
        if ((_tmp$6 >>> 0 < codes.length ? codes[_tmp$6] : $oob()) === 110) {
          let _tmp$7;
          const _tmp$8 = start + 4 | 0;
          if ((_tmp$8 >>> 0 < codes.length ? codes[_tmp$8] : $oob()) === 100) {
            let _tmp$9;
            const _tmp$10 = start + 5 | 0;
            if ((_tmp$10 >>> 0 < codes.length ? codes[_tmp$10] : $oob()) === 111) {
              let _tmp$11;
              const _tmp$12 = start + 6 | 0;
              if ((_tmp$12 >>> 0 < codes.length ? codes[_tmp$12] : $oob()) === 102) {
                let _tmp$13;
                const _tmp$14 = start + 7 | 0;
                if ((_tmp$14 >>> 0 < codes.length ? codes[_tmp$14] : $oob()) === 102) {
                  const _tmp$15 = start + 8 | 0;
                  _tmp$13 = (_tmp$15 >>> 0 < codes.length ? codes[_tmp$15] : $oob()) === 58;
                } else {
                  _tmp$13 = false;
                }
                _tmp$11 = _tmp$13;
              } else {
                _tmp$11 = false;
              }
              _tmp$9 = _tmp$11;
            } else {
              _tmp$9 = false;
            }
            _tmp$7 = _tmp$9;
          } else {
            _tmp$7 = false;
          }
          _tmp$5 = _tmp$7;
        } else {
          _tmp$5 = false;
        }
        _tmp$3 = _tmp$5;
      } else {
        _tmp$3 = false;
      }
      _tmp = _tmp$3;
    } else {
      _tmp = false;
    }
    return _tmp;
  } else {
    return false;
  }
}
function _M0FP27xmatrix4core35match__handoff__suffix__from__colon(codes, colon_idx) {
  const len = codes.length;
  if ((colon_idx + 1 | 0) >= len) {
    return false;
  } else {
    const _tmp = colon_idx + 1 | 0;
    const first_digit = _tmp >>> 0 < codes.length ? codes[_tmp] : $oob();
    if (first_digit < 49 || first_digit > 57) {
      return false;
    } else {
      let after_digits;
      let _tmp$2 = colon_idx + 2 | 0;
      while (true) {
        const d = _tmp$2;
        if (d < len) {
          const c = d >>> 0 < codes.length ? codes[d] : $oob();
          if (c < 48 || c > 57) {
            after_digits = d;
            break;
          }
          _tmp$2 = d + 1 | 0;
          continue;
        } else {
          after_digits = d;
          break;
        }
      }
      if ((after_digits + 9 | 0) > len) {
        return false;
      } else {
        if (!_M0FP27xmatrix4core24is__handoff__literal__at(codes, after_digits)) {
          return false;
        } else {
          if ((after_digits + 9 | 0) === len) {
            return true;
          } else {
            const _tmp$3 = after_digits + 9 | 0;
            const _p = _tmp$3 >>> 0 < codes.length ? codes[_tmp$3] : $oob();
            return _p === 64 || _p === 65312;
          }
        }
      }
    }
  }
}
function _M0FP27xmatrix4core35scan__trailing__field__prefix__word(codes) {
  const len = codes.length;
  let word_start;
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < len) {
      if (!_M0FP27xmatrix4core24is__horizontal__ws__code(i >>> 0 < codes.length ? codes[i] : $oob())) {
        word_start = i;
        break;
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      word_start = i;
      break;
    }
  }
  if (word_start === 0 || word_start >= len) {
    return _M0FP27xmatrix4core35scan__trailing__field__prefix__wordN6recordS217;
  } else {
    if (!_M0FP27xmatrix4core23is__ascii__letter__code(word_start >>> 0 < codes.length ? codes[word_start] : $oob())) {
      return _M0FP27xmatrix4core35scan__trailing__field__prefix__wordN6recordS218;
    } else {
      let all_valid;
      let _tmp$2 = word_start + 1 | 0;
      while (true) {
        const j = _tmp$2;
        if (j < len) {
          if (!_M0FP27xmatrix4core27is__field__word__tail__code(j >>> 0 < codes.length ? codes[j] : $oob())) {
            all_valid = false;
            break;
          }
          _tmp$2 = j + 1 | 0;
          continue;
        } else {
          all_valid = true;
          break;
        }
      }
      return all_valid ? new _M0TP27xmatrix4core10SpanBounds(word_start, len) : _M0FP27xmatrix4core35scan__trailing__field__prefix__wordN6recordS219;
    }
  }
}
function _M0FP27xmatrix4core34has__trailing__handoff__incomplete(codes) {
  const len = codes.length;
  if (len === 0) {
    return false;
  } else {
    let ws_end;
    let _tmp = 0;
    while (true) {
      const offset = _tmp;
      if (offset < len) {
        const _tmp$2 = (len - 1 | 0) - offset | 0;
        if (_M0FP27xmatrix4core16is__js__ws__code(_tmp$2 >>> 0 < codes.length ? codes[_tmp$2] : $oob())) {
          ws_end = len - offset | 0;
          break;
        }
        _tmp = offset + 1 | 0;
        continue;
      } else {
        ws_end = 0;
        break;
      }
    }
    let _tmp$2 = ws_end;
    let _tmp$3 = false;
    let _tmp$4 = -1;
    while (true) {
      const i = _tmp$2;
      const has_at = _tmp$3;
      const at_pos = _tmp$4;
      if (i < len) {
        const c = i >>> 0 < codes.length ? codes[i] : $oob();
        if (c === 58) {
          if (has_at && (i > (at_pos + 1 | 0) && _M0FP27xmatrix4core35match__handoff__suffix__from__colon(codes, i))) {
            return true;
          } else {
            _tmp$2 = i + 1 | 0;
            _tmp$3 = false;
            _tmp$4 = -1;
            continue;
          }
        } else {
          let _tmp$5;
          if (!has_at) {
            let _tmp$6;
            if (c === 64 || c === 65312) {
              let _tmp$7;
              if (i === ws_end) {
                _tmp$7 = true;
              } else {
                const _tmp$8 = i - 1 | 0;
                const _p = _tmp$8 >>> 0 < codes.length ? codes[_tmp$8] : $oob();
                _tmp$7 = _p === 40 || (_p === 91 || _p === 123);
              }
              _tmp$6 = _tmp$7;
            } else {
              _tmp$6 = false;
            }
            _tmp$5 = _tmp$6;
          } else {
            _tmp$5 = false;
          }
          if (_tmp$5) {
            _tmp$2 = i + 1 | 0;
            _tmp$3 = true;
            _tmp$4 = i;
            continue;
          } else {
            _tmp$2 = i + 1 | 0;
            continue;
          }
        }
      } else {
        return false;
      }
    }
  }
}
function _M0FP27xmatrix4core40find__trailing__condition__summon__field(codes) {
  const len = codes.length;
  if (len < 3) {
    return _M0FP27xmatrix4core40find__trailing__condition__summon__fieldN6recordS238;
  } else {
    let colon_pos;
    const _tmp = len - 1 | 0;
    if ((_tmp >>> 0 < codes.length ? codes[_tmp] : $oob()) === 58) {
      colon_pos = len - 1 | 0;
    } else {
      let _tmp$2 = 0;
      let _tmp$3 = false;
      while (true) {
        const offset = _tmp$2;
        const quote_run_odd = _tmp$3;
        if (offset < len) {
          const idx = (len - 1 | 0) - offset | 0;
          const c = idx >>> 0 < codes.length ? codes[idx] : $oob();
          if (c === 34) {
            _tmp$2 = offset + 1 | 0;
            _tmp$3 = !quote_run_odd;
            continue;
          } else {
            if (quote_run_odd) {
              if (c === 58) {
                colon_pos = idx;
                break;
              } else {
                colon_pos = -1;
                break;
              }
            } else {
              _tmp$2 = offset + 1 | 0;
              _tmp$3 = false;
              continue;
            }
          }
        } else {
          colon_pos = -1;
          break;
        }
      }
    }
    if (colon_pos < 2) {
      return _M0FP27xmatrix4core40find__trailing__condition__summon__fieldN6recordS239;
    } else {
      let field_start;
      let _tmp$2 = 0;
      while (true) {
        const offset = _tmp$2;
        if (offset < colon_pos) {
          const idx = (colon_pos - 1 | 0) - offset | 0;
          if (!_M0FP27xmatrix4core27is__field__word__tail__code(idx >>> 0 < codes.length ? codes[idx] : $oob())) {
            field_start = idx + 1 | 0;
            break;
          }
          _tmp$2 = offset + 1 | 0;
          continue;
        } else {
          field_start = 0;
          break;
        }
      }
      if (field_start === 0 || field_start >= colon_pos) {
        return _M0FP27xmatrix4core40find__trailing__condition__summon__fieldN6recordS240;
      } else {
        const _tmp$3 = field_start - 1 | 0;
        const _p = _tmp$3 >>> 0 < codes.length ? codes[_tmp$3] : $oob();
        if (!(_p === 64 || _p === 65312)) {
          return _M0FP27xmatrix4core40find__trailing__condition__summon__fieldN6recordS241;
        } else {
          const at_idx = field_start - 1 | 0;
          let boundary_ok;
          if (at_idx === 0) {
            boundary_ok = true;
          } else {
            let _tmp$4;
            const _tmp$5 = at_idx - 1 | 0;
            if (_M0FP27xmatrix4core16is__js__ws__code(_tmp$5 >>> 0 < codes.length ? codes[_tmp$5] : $oob())) {
              _tmp$4 = true;
            } else {
              const _tmp$6 = at_idx - 1 | 0;
              const _p$2 = _tmp$6 >>> 0 < codes.length ? codes[_tmp$6] : $oob();
              _tmp$4 = _p$2 === 40 || (_p$2 === 91 || _p$2 === 123);
            }
            boundary_ok = _tmp$4;
          }
          return boundary_ok ? new _M0TP27xmatrix4core10SpanBounds(field_start, colon_pos) : _M0FP27xmatrix4core40find__trailing__condition__summon__fieldN6recordS242;
        }
      }
    }
  }
}
function _M0FP27xmatrix4core22is__stopped__ascii__at(codes, start) {
  const _p = start >>> 0 < codes.length ? codes[start] : $oob();
  if ((_p >= 65 && _p <= 90 ? _p + 32 | 0 : _p) === 115) {
    let _tmp;
    const _tmp$2 = start + 1 | 0;
    const _p$2 = _tmp$2 >>> 0 < codes.length ? codes[_tmp$2] : $oob();
    if ((_p$2 >= 65 && _p$2 <= 90 ? _p$2 + 32 | 0 : _p$2) === 116) {
      let _tmp$3;
      const _tmp$4 = start + 2 | 0;
      const _p$3 = _tmp$4 >>> 0 < codes.length ? codes[_tmp$4] : $oob();
      if ((_p$3 >= 65 && _p$3 <= 90 ? _p$3 + 32 | 0 : _p$3) === 111) {
        let _tmp$5;
        const _tmp$6 = start + 3 | 0;
        const _p$4 = _tmp$6 >>> 0 < codes.length ? codes[_tmp$6] : $oob();
        if ((_p$4 >= 65 && _p$4 <= 90 ? _p$4 + 32 | 0 : _p$4) === 112) {
          let _tmp$7;
          const _tmp$8 = start + 4 | 0;
          const _p$5 = _tmp$8 >>> 0 < codes.length ? codes[_tmp$8] : $oob();
          if ((_p$5 >= 65 && _p$5 <= 90 ? _p$5 + 32 | 0 : _p$5) === 112) {
            let _tmp$9;
            const _tmp$10 = start + 5 | 0;
            const _p$6 = _tmp$10 >>> 0 < codes.length ? codes[_tmp$10] : $oob();
            if ((_p$6 >= 65 && _p$6 <= 90 ? _p$6 + 32 | 0 : _p$6) === 101) {
              const _tmp$11 = start + 6 | 0;
              const _p$7 = _tmp$11 >>> 0 < codes.length ? codes[_tmp$11] : $oob();
              _tmp$9 = (_p$7 >= 65 && _p$7 <= 90 ? _p$7 + 32 | 0 : _p$7) === 100;
            } else {
              _tmp$9 = false;
            }
            _tmp$7 = _tmp$9;
          } else {
            _tmp$7 = false;
          }
          _tmp$5 = _tmp$7;
        } else {
          _tmp$5 = false;
        }
        _tmp$3 = _tmp$5;
      } else {
        _tmp$3 = false;
      }
      _tmp = _tmp$3;
    } else {
      _tmp = false;
    }
    return _tmp;
  } else {
    return false;
  }
}
function _M0FP27xmatrix4core37parse__stopped__collaborator__comment(codes) {
  const len = codes.length;
  let indent_end;
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < len) {
      if (!_M0FP27xmatrix4core16is__js__ws__code(i >>> 0 < codes.length ? codes[i] : $oob())) {
        indent_end = i;
        break;
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      indent_end = i;
      break;
    }
  }
  if (indent_end >= len || (indent_end >>> 0 < codes.length ? codes[indent_end] : $oob()) !== 35) {
    return _M0FP27xmatrix4core37parse__stopped__collaborator__commentN6recordS259;
  } else {
    let word_start;
    let _tmp$2 = indent_end + 1 | 0;
    while (true) {
      const i = _tmp$2;
      if (i < len) {
        if (!_M0FP27xmatrix4core16is__js__ws__code(i >>> 0 < codes.length ? codes[i] : $oob())) {
          word_start = i;
          break;
        }
        _tmp$2 = i + 1 | 0;
        continue;
      } else {
        word_start = i;
        break;
      }
    }
    if ((word_start + 7 | 0) >= len || !_M0FP27xmatrix4core22is__stopped__ascii__at(codes, word_start)) {
      return _M0FP27xmatrix4core37parse__stopped__collaborator__commentN6recordS260;
    } else {
      const after_word = word_start + 7 | 0;
      let body_start;
      let _tmp$3 = after_word;
      while (true) {
        const i = _tmp$3;
        if (i < len) {
          if (!_M0FP27xmatrix4core16is__js__ws__code(i >>> 0 < codes.length ? codes[i] : $oob())) {
            body_start = i;
            break;
          }
          _tmp$3 = i + 1 | 0;
          continue;
        } else {
          body_start = i;
          break;
        }
      }
      if (body_start === after_word || (body_start + 1 | 0) >= len) {
        return _M0FP27xmatrix4core37parse__stopped__collaborator__commentN6recordS261;
      } else {
        let _tmp$4;
        const _p = body_start >>> 0 < codes.length ? codes[body_start] : $oob();
        if (!(_p === 64 || _p === 65312)) {
          _tmp$4 = true;
        } else {
          const _tmp$5 = body_start + 1 | 0;
          _tmp$4 = _M0FP27xmatrix4core16is__js__ws__code(_tmp$5 >>> 0 < codes.length ? codes[_tmp$5] : $oob());
        }
        if (_tmp$4) {
          return _M0FP27xmatrix4core37parse__stopped__collaborator__commentN6recordS262;
        } else {
          const min_end = body_start + 2 | 0;
          let body_end;
          let _tmp$5 = 0;
          while (true) {
            const offset = _tmp$5;
            if (offset < (len - min_end | 0)) {
              const _tmp$6 = (len - 1 | 0) - offset | 0;
              if (!_M0FP27xmatrix4core16is__js__ws__code(_tmp$6 >>> 0 < codes.length ? codes[_tmp$6] : $oob())) {
                body_end = len - offset | 0;
                break;
              }
              _tmp$5 = offset + 1 | 0;
              continue;
            } else {
              body_end = min_end;
              break;
            }
          }
          return new _M0TP27xmatrix4core19StoppedCommentParse(true, indent_end, body_start, body_end);
        }
      }
    }
  }
}
function _M0FP27xmatrix4core21is__ascii__word__code(c) {
  return _M0FP27xmatrix4core23is__ascii__letter__code(c) || (c >= 48 && c <= 57 || c === 95);
}
function _M0FP27xmatrix4core16find__code__from(codes, from, target) {
  const len = codes.length;
  let _tmp = from;
  while (true) {
    const i = _tmp;
    if (i < len) {
      if ((i >>> 0 < codes.length ? codes[i] : $oob()) === target) {
        return i;
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      return -1;
    }
  }
}
function _M0FP27xmatrix4core27find__bracket__prefix__from(codes, from, is_image) {
  const len = codes.length;
  if (is_image) {
    if ((from + 1 | 0) >= len) {
      return -1;
    } else {
      const limit = len - 1 | 0;
      let _tmp = from;
      while (true) {
        const i = _tmp;
        if (i < limit) {
          let _tmp$2;
          if ((i >>> 0 < codes.length ? codes[i] : $oob()) === 33) {
            const _tmp$3 = i + 1 | 0;
            _tmp$2 = (_tmp$3 >>> 0 < codes.length ? codes[_tmp$3] : $oob()) === 91;
          } else {
            _tmp$2 = false;
          }
          if (_tmp$2) {
            return i;
          }
          _tmp = i + 1 | 0;
          continue;
        } else {
          return -1;
        }
      }
    }
  } else {
    return _M0FP27xmatrix4core16find__code__from(codes, from, 91);
  }
}
function _M0FP27xmatrix4core31markdown__next__bracket__target(codes, start, is_image, allow_empty_label) {
  const len = codes.length;
  const prefix_len = is_image ? 2 : 1;
  let _tmp = start;
  let _tmp$2 = -1;
  let _tmp$3 = -1;
  while (true) {
    const scan = _tmp;
    const close_b = _tmp$2;
    const close_p = _tmp$3;
    if (scan < len) {
      const hit = _M0FP27xmatrix4core27find__bracket__prefix__from(codes, scan, is_image);
      if (hit === -1) {
        return _M0FP27xmatrix4core31markdown__next__bracket__targetN6recordS293;
      }
      const label_start = hit + prefix_len | 0;
      const next_b = close_b < label_start ? _M0FP27xmatrix4core16find__code__from(codes, label_start, 93) : close_b;
      if (next_b === -1) {
        return _M0FP27xmatrix4core31markdown__next__bracket__targetN6recordS294;
      }
      const label_ok = allow_empty_label || next_b > label_start;
      let _tmp$4;
      if (label_ok) {
        let _tmp$5;
        if ((next_b + 1 | 0) < len) {
          const _tmp$6 = next_b + 1 | 0;
          _tmp$5 = (_tmp$6 >>> 0 < codes.length ? codes[_tmp$6] : $oob()) === 40;
        } else {
          _tmp$5 = false;
        }
        _tmp$4 = _tmp$5;
      } else {
        _tmp$4 = false;
      }
      if (_tmp$4) {
        const url_start = next_b + 2 | 0;
        const next_p = close_p < url_start ? _M0FP27xmatrix4core16find__code__from(codes, url_start, 41) : close_p;
        if (next_p === -1) {
          return _M0FP27xmatrix4core31markdown__next__bracket__targetN6recordS295;
        }
        if (next_p > url_start) {
          return new _M0TP27xmatrix4core19MarkdownBracketSpan(true, hit, label_start, next_b, next_p + 1 | 0);
        }
        _tmp = label_start;
        _tmp$2 = next_b;
        _tmp$3 = next_p;
        continue;
      } else {
        _tmp = label_start;
        _tmp$2 = next_b;
        continue;
      }
    } else {
      return _M0FP27xmatrix4core31markdown__next__bracket__targetN6recordS296;
    }
  }
}
function _M0FP27xmatrix4core20has__norn__run__line(codes) {
  const len = codes.length;
  let found;
  let _tmp = 0;
  let _tmp$2 = false;
  while (true) {
    const i = _tmp;
    const seen_norn = _tmp$2;
    if (i < len) {
      const c = i >>> 0 < codes.length ? codes[i] : $oob();
      if (c === 10) {
        _tmp = i + 1 | 0;
        _tmp$2 = false;
        continue;
      }
      let at_word_start;
      if (i === 0) {
        at_word_start = true;
      } else {
        const _tmp$3 = i - 1 | 0;
        at_word_start = !_M0FP27xmatrix4core21is__ascii__word__code(_tmp$3 >>> 0 < codes.length ? codes[_tmp$3] : $oob());
      }
      let _tmp$3;
      if (at_word_start) {
        let _tmp$4;
        if (!seen_norn) {
          let _tmp$5;
          if ((i + 4 | 0) <= len) {
            let _tmp$6;
            if ((i >>> 0 < codes.length ? codes[i] : $oob()) === 110) {
              let _tmp$7;
              const _tmp$8 = i + 1 | 0;
              if ((_tmp$8 >>> 0 < codes.length ? codes[_tmp$8] : $oob()) === 111) {
                let _tmp$9;
                const _tmp$10 = i + 2 | 0;
                if ((_tmp$10 >>> 0 < codes.length ? codes[_tmp$10] : $oob()) === 114) {
                  let _tmp$11;
                  const _tmp$12 = i + 3 | 0;
                  if ((_tmp$12 >>> 0 < codes.length ? codes[_tmp$12] : $oob()) === 110) {
                    let _tmp$13;
                    if ((i + 4 | 0) === len) {
                      _tmp$13 = true;
                    } else {
                      const _tmp$14 = i + 4 | 0;
                      _tmp$13 = !_M0FP27xmatrix4core21is__ascii__word__code(_tmp$14 >>> 0 < codes.length ? codes[_tmp$14] : $oob());
                    }
                    _tmp$11 = _tmp$13;
                  } else {
                    _tmp$11 = false;
                  }
                  _tmp$9 = _tmp$11;
                } else {
                  _tmp$9 = false;
                }
                _tmp$7 = _tmp$9;
              } else {
                _tmp$7 = false;
              }
              _tmp$6 = _tmp$7;
            } else {
              _tmp$6 = false;
            }
            _tmp$5 = _tmp$6;
          } else {
            _tmp$5 = false;
          }
          _tmp$4 = _tmp$5;
        } else {
          _tmp$4 = false;
        }
        _tmp$3 = _tmp$4;
      } else {
        _tmp$3 = false;
      }
      if (_tmp$3) {
        _tmp = i + 1 | 0;
        _tmp$2 = true;
        continue;
      } else {
        let _tmp$4;
        if (at_word_start) {
          let _tmp$5;
          if (seen_norn) {
            let _tmp$6;
            if ((i + 3 | 0) <= len) {
              let _tmp$7;
              if ((i >>> 0 < codes.length ? codes[i] : $oob()) === 114) {
                let _tmp$8;
                const _tmp$9 = i + 1 | 0;
                if ((_tmp$9 >>> 0 < codes.length ? codes[_tmp$9] : $oob()) === 117) {
                  let _tmp$10;
                  const _tmp$11 = i + 2 | 0;
                  if ((_tmp$11 >>> 0 < codes.length ? codes[_tmp$11] : $oob()) === 110) {
                    let _tmp$12;
                    if ((i + 3 | 0) === len) {
                      _tmp$12 = true;
                    } else {
                      const _tmp$13 = i + 3 | 0;
                      _tmp$12 = !_M0FP27xmatrix4core21is__ascii__word__code(_tmp$13 >>> 0 < codes.length ? codes[_tmp$13] : $oob());
                    }
                    _tmp$10 = _tmp$12;
                  } else {
                    _tmp$10 = false;
                  }
                  _tmp$8 = _tmp$10;
                } else {
                  _tmp$8 = false;
                }
                _tmp$7 = _tmp$8;
              } else {
                _tmp$7 = false;
              }
              _tmp$6 = _tmp$7;
            } else {
              _tmp$6 = false;
            }
            _tmp$5 = _tmp$6;
          } else {
            _tmp$5 = false;
          }
          _tmp$4 = _tmp$5;
        } else {
          _tmp$4 = false;
        }
        if (_tmp$4) {
          found = true;
          break;
        } else {
          _tmp = i + 1 | 0;
          continue;
        }
      }
    } else {
      found = false;
      break;
    }
  }
  return len >= 4 && found;
}
function _M0FP27xmatrix4core27is__hash__block__prev__code(c) {
  return _M0FP27xmatrix4core21is__ascii__word__code(c) || (c === 38 || (c === 47 || (c === 35 || (c === 65283 || c === 58))));
}
function _M0FP27xmatrix4core34has__trailing__incomplete__trigger(codes) {
  const len = codes.length;
  if (len === 0) {
    return false;
  } else {
    const _tmp = len - 1 | 0;
    const last = _tmp >>> 0 < codes.length ? codes[_tmp] : $oob();
    let trailing_hash;
    if (last === 35 || last === 65283) {
      let _tmp$2;
      if (len === 1) {
        _tmp$2 = true;
      } else {
        const _tmp$3 = len - 2 | 0;
        _tmp$2 = !_M0FP27xmatrix4core27is__hash__block__prev__code(_tmp$3 >>> 0 < codes.length ? codes[_tmp$3] : $oob());
      }
      trailing_hash = _tmp$2;
    } else {
      trailing_hash = false;
    }
    let trailing_wiki;
    if (len >= 2) {
      let _tmp$2;
      let _tmp$3;
      let _tmp$4;
      const _tmp$5 = len - 2 | 0;
      if ((_tmp$5 >>> 0 < codes.length ? codes[_tmp$5] : $oob()) === 91) {
        _tmp$4 = last === 91;
      } else {
        _tmp$4 = false;
      }
      if (_tmp$4) {
        _tmp$3 = true;
      } else {
        let _tmp$6;
        const _tmp$7 = len - 2 | 0;
        if ((_tmp$7 >>> 0 < codes.length ? codes[_tmp$7] : $oob()) === 12304) {
          _tmp$6 = last === 12304;
        } else {
          _tmp$6 = false;
        }
        _tmp$3 = _tmp$6;
      }
      if (_tmp$3) {
        let _tmp$6;
        if (len === 2) {
          _tmp$6 = true;
        } else {
          const _tmp$7 = len - 3 | 0;
          _tmp$6 = _M0FP27xmatrix4core16is__js__ws__code(_tmp$7 >>> 0 < codes.length ? codes[_tmp$7] : $oob());
        }
        _tmp$2 = _tmp$6;
      } else {
        _tmp$2 = false;
      }
      trailing_wiki = _tmp$2;
    } else {
      trailing_wiki = false;
    }
    if (trailing_hash || trailing_wiki) {
      return true;
    } else {
      if (last === 47) {
        let slash_ok;
        let _tmp$2 = 0;
        while (true) {
          const offset = _tmp$2;
          if (offset < (len - 1 | 0)) {
            const _tmp$3 = (len - 2 | 0) - offset | 0;
            const c = _tmp$3 >>> 0 < codes.length ? codes[_tmp$3] : $oob();
            if (c === 10) {
              slash_ok = true;
              break;
            }
            if (c !== 32 && c !== 9) {
              slash_ok = false;
              break;
            }
            _tmp$2 = offset + 1 | 0;
            continue;
          } else {
            slash_ok = true;
            break;
          }
        }
        if (slash_ok) {
          return true;
        } else {
          let tok_start;
          let _tmp$3 = 0;
          while (true) {
            const offset = _tmp$3;
            if (offset < len) {
              const _tmp$4 = (len - 1 | 0) - offset | 0;
              if (_M0FP27xmatrix4core16is__js__ws__code(_tmp$4 >>> 0 < codes.length ? codes[_tmp$4] : $oob())) {
                tok_start = len - offset | 0;
                break;
              }
              _tmp$3 = offset + 1 | 0;
              continue;
            } else {
              tok_start = 0;
              break;
            }
          }
          if (tok_start < len) {
            const _p = tok_start >>> 0 < codes.length ? codes[tok_start] : $oob();
            return _p === 64 || _p === 65312;
          } else {
            return false;
          }
        }
      } else {
        let tok_start;
        let _tmp$2 = 0;
        while (true) {
          const offset = _tmp$2;
          if (offset < len) {
            const _tmp$3 = (len - 1 | 0) - offset | 0;
            if (_M0FP27xmatrix4core16is__js__ws__code(_tmp$3 >>> 0 < codes.length ? codes[_tmp$3] : $oob())) {
              tok_start = len - offset | 0;
              break;
            }
            _tmp$2 = offset + 1 | 0;
            continue;
          } else {
            tok_start = 0;
            break;
          }
        }
        if (tok_start < len) {
          const _p = tok_start >>> 0 < codes.length ? codes[tok_start] : $oob();
          return _p === 64 || _p === 65312;
        } else {
          return false;
        }
      }
    }
  }
}
function _M0FP27xmatrix4core24matches__trailing__class(c, mode) {
  return mode === 1 ? c === 32 || c === 9 : mode === 2 ? c === 10 : _M0FP27xmatrix4core16is__js__ws__code(c);
}
function _M0FP27xmatrix4core33trim__trailing__class__end__index(codes, mode) {
  const len = codes.length;
  let _tmp = 0;
  while (true) {
    const offset = _tmp;
    if (offset < len) {
      const _tmp$2 = (len - 1 | 0) - offset | 0;
      if (!_M0FP27xmatrix4core24matches__trailing__class(_tmp$2 >>> 0 < codes.length ? codes[_tmp$2] : $oob(), mode)) {
        return len - offset | 0;
      }
      _tmp = offset + 1 | 0;
      continue;
    } else {
      return 0;
    }
  }
}
function _M0FP27xmatrix4core24trim__js__ws__end__index(codes) {
  return _M0FP27xmatrix4core33trim__trailing__class__end__index(codes, 0);
}
function _M0FP27xmatrix4core25trim__outer__code__bounds(codes, target) {
  const len = codes.length;
  let span_start;
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < len) {
      if ((i >>> 0 < codes.length ? codes[i] : $oob()) !== target) {
        span_start = i;
        break;
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      span_start = len;
      break;
    }
  }
  let span_end;
  let _tmp$2 = 0;
  while (true) {
    const offset = _tmp$2;
    if (offset < (len - span_start | 0)) {
      const _tmp$3 = (len - 1 | 0) - offset | 0;
      if ((_tmp$3 >>> 0 < codes.length ? codes[_tmp$3] : $oob()) !== target) {
        span_end = len - offset | 0;
        break;
      }
      _tmp$2 = offset + 1 | 0;
      continue;
    } else {
      span_end = span_start;
      break;
    }
  }
  return new _M0TP27xmatrix4core10SpanBounds(span_start, span_end);
}
function _M0FP27xmatrix4core33trim__trailing__codes__end__index(codes, code_a, code_b) {
  const len = codes.length;
  let _tmp = 0;
  while (true) {
    const offset = _tmp;
    if (offset < len) {
      const _tmp$2 = (len - 1 | 0) - offset | 0;
      const c = _tmp$2 >>> 0 < codes.length ? codes[_tmp$2] : $oob();
      if (c !== code_a && c !== code_b) {
        return len - offset | 0;
      }
      _tmp = offset + 1 | 0;
      continue;
    } else {
      return 0;
    }
  }
}
function _M0FP27xmatrix4core27task__checkbox__replacement(source, item_start, item_end, marker, was_checked) {
  if (item_start < 0 || (item_end > source.length || item_start >= item_end)) {
    return -1;
  } else {
    if (marker <= item_start || marker >= (item_end - 1 | 0)) {
      return -1;
    } else {
      let _tmp;
      const _tmp$2 = marker - 1 | 0;
      if ((_tmp$2 >>> 0 < source.length ? source[_tmp$2] : $oob()) !== 91) {
        _tmp = true;
      } else {
        const _tmp$3 = marker + 1 | 0;
        _tmp = (_tmp$3 >>> 0 < source.length ? source[_tmp$3] : $oob()) !== 93;
      }
      if (_tmp) {
        return -1;
      } else {
        const mark = marker >>> 0 < source.length ? source[marker] : $oob();
        return was_checked ? (mark === 88 || mark === 120 ? 32 : -1) : mark === 32 ? 120 : -1;
      }
    }
  }
}
function _M0FP27xmatrix4core23tail__next__drop__epoch(epoch) {
  return BigInt.asUintN(64, epoch + 1n);
}
function _M0FP27xmatrix4core23tail__begin__read__mark(live, current_epoch) {
  return live ? current_epoch : 18446744073709551615n;
}
function _M0FP27xmatrix4core18tail__claim__epoch(mark_epoch, current_epoch) {
  return BigInt.asIntN(64, mark_epoch) >= BigInt.asIntN(64, 0n) && BigInt.asUintN(64, mark_epoch) === BigInt.asUintN(64, current_epoch) ? current_epoch : 18446744073709551615n;
}
function _M0FP27xmatrix4core20tail__is__contiguous(live, claimed_epoch, current_epoch) {
  return live && (BigInt.asIntN(64, claimed_epoch) >= BigInt.asIntN(64, 0n) && BigInt.asUintN(64, claimed_epoch) === BigInt.asUintN(64, current_epoch));
}
function _M0FP27xmatrix4core29table__max__scroll__left__x10(scroll_width_x10, client_width_x10) {
  return scroll_width_x10 <= client_width_x10 ? 0 : scroll_width_x10 - client_width_x10 | 0;
}
function _M0FP27xmatrix4core31table__clamp__scroll__left__x10(desired_x10, scroll_width_x10, client_width_x10) {
  const max_scroll = scroll_width_x10 <= client_width_x10 ? 0 : scroll_width_x10 - client_width_x10 | 0;
  return desired_x10 <= 0 ? 0 : desired_x10 >= max_scroll ? max_scroll : desired_x10;
}
function _M0FP27xmatrix4core37table__can__scroll__horizontally__x10(scroll_width_x10, client_width_x10, tolerance_x10) {
  return scroll_width_x10 > (client_width_x10 + tolerance_x10 | 0);
}
function _M0FP27xmatrix4core33table__reveal__caret__scroll__x10(scroll_left_x10, client_width_x10, scroll_width_x10, caret_left_x10, caret_right_x10, margin_x10) {
  const max_scroll = scroll_width_x10 <= client_width_x10 ? 0 : scroll_width_x10 - client_width_x10 | 0;
  if (max_scroll === 0) {
    return 0;
  } else {
    const clamped = _M0FP27xmatrix4core31table__clamp__scroll__left__x10(scroll_left_x10, scroll_width_x10, client_width_x10);
    const half_w = client_width_x10 / 2 | 0;
    const eff_margin = margin_x10 > half_w ? half_w : margin_x10;
    const vis_left = clamped + eff_margin | 0;
    const vis_right = (clamped + client_width_x10 | 0) - eff_margin | 0;
    return caret_left_x10 < vis_left ? _M0FP27xmatrix4core31table__clamp__scroll__left__x10(caret_left_x10 - eff_margin | 0, scroll_width_x10, client_width_x10) : caret_right_x10 > vis_right ? _M0FP27xmatrix4core31table__clamp__scroll__left__x10((caret_right_x10 - client_width_x10 | 0) + eff_margin | 0, scroll_width_x10, client_width_x10) : clamped;
  }
}
function _M0FP27xmatrix4core32table__scroll__wrapper__tabindex(editable) {
  return editable ? -1 : 0;
}
function _M0FP27xmatrix4core24table__cell__char__width(code) {
  return code >= 11904 && code <= 40959 || (code >= 44032 && code <= 55215 || code >= 65280 && code <= 65519) ? 2 : 1;
}
function _M0FP27xmatrix4core24table__cell__code__width(code) {
  return code >= 0 ? _M0FP27xmatrix4core24table__cell__char__width(code) : 1;
}
function _M0FP27xmatrix4core27table__cell__classify__unit(code, next_code, has_next) {
  return has_next && (code >= 55296 && (code <= 56319 && (next_code >= 56320 && next_code <= 57343))) ? _M0FP27xmatrix4core27table__cell__classify__unitN6recordS399 : new _M0TP27xmatrix4core17TableCellUnitStep(1, _M0FP27xmatrix4core24table__cell__code__width(code));
}
function _M0FP27xmatrix4core29table__cell__is__short__codes(codes, max_width) {
  const len = codes.length;
  let span_start;
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < len) {
      if (!_M0FP27xmatrix4core16is__js__ws__code(i >>> 0 < codes.length ? codes[i] : $oob())) {
        span_start = i;
        break;
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      span_start = i;
      break;
    }
  }
  let span_end;
  let _tmp$2 = 0;
  while (true) {
    const offset = _tmp$2;
    if (offset < (len - span_start | 0)) {
      const _tmp$3 = (len - 1 | 0) - offset | 0;
      if (!_M0FP27xmatrix4core16is__js__ws__code(_tmp$3 >>> 0 < codes.length ? codes[_tmp$3] : $oob())) {
        span_end = len - offset | 0;
        break;
      }
      _tmp$2 = offset + 1 | 0;
      continue;
    } else {
      span_end = span_start;
      break;
    }
  }
  let _tmp$3 = span_start;
  let _tmp$4 = 0;
  while (true) {
    const idx = _tmp$3;
    const width = _tmp$4;
    if (idx < span_end) {
      const c = idx >>> 0 < codes.length ? codes[idx] : $oob();
      const has_next = (idx + 1 | 0) < span_end;
      let next_c;
      if (has_next) {
        const _tmp$5 = idx + 1 | 0;
        next_c = _tmp$5 >>> 0 < codes.length ? codes[_tmp$5] : $oob();
      } else {
        next_c = 0;
      }
      const unit = _M0FP27xmatrix4core27table__cell__classify__unit(c, next_c, has_next);
      const _p = unit.display_width;
      if (!((width + _p | 0) <= max_width)) {
        return false;
      }
      _tmp$3 = idx + unit.code_units | 0;
      _tmp$4 = width + unit.display_width | 0;
      continue;
    } else {
      return true;
    }
  }
}
function _M0FP27xmatrix4core27local__cursor__should__show(focused, editable) {
  return focused && editable;
}
function _M0FP27xmatrix4core33local__cursor__use__custom__caret(focused, editable, composing, fine_pointer) {
  return focused && (editable && (!composing && fine_pointer));
}
function _M0FP27xmatrix4core25local__cursor__layout__x2(caret_left_x4, caret_top_x2, caret_height_x2, container_width_x2, pill_width_x2, line_height_x2, available_above_x2, has_clip_x, clip_left_x2, clip_right_x2) {
  const bar_height_x2 = caret_height_x2 > 32 ? caret_height_x2 : 32;
  const bar_left_x2 = caret_left_x4 >= 5 ? (caret_left_x4 - 4 | 0) / 2 | 0 : 0;
  const active_clip = has_clip_x && clip_right_x2 > clip_left_x2;
  if (active_clip && (caret_left_x4 < ((Math.imul(clip_left_x2, 2) | 0) - 4 | 0) || caret_left_x4 > ((Math.imul(clip_right_x2, 2) | 0) + 4 | 0))) {
    return new _M0TP27xmatrix4core19LocalCursorLayoutX2(false, bar_left_x2, caret_top_x2, bar_height_x2, 0, caret_top_x2, 0);
  } else {
    const eff_pill_width_x2 = pill_width_x2 > 0 ? pill_width_x2 : 176;
    const bound_left_x2 = active_clip && clip_left_x2 > 0 ? clip_left_x2 : 0;
    const bound_right_x2 = active_clip ? (container_width_x2 > 0 && container_width_x2 < clip_right_x2 ? container_width_x2 : clip_right_x2) : container_width_x2;
    const desired = bar_left_x2 + 13 | 0;
    const limit = bound_right_x2 - eff_pill_width_x2 | 0;
    const pill_left_x2 = desired < bound_left_x2 || limit <= bound_left_x2 ? bound_left_x2 : desired > limit ? limit : desired;
    const rise = 24 + ((line_height_x2 - bar_height_x2 | 0) / 2 | 0) | 0;
    const above = available_above_x2 >= rise;
    return new _M0TP27xmatrix4core19LocalCursorLayoutX2(true, bar_left_x2, caret_top_x2, bar_height_x2, pill_left_x2, above ? caret_top_x2 - rise | 0 : (caret_top_x2 + bar_height_x2 | 0) + 6 | 0, above ? 1 : 2);
  }
}
function _M0FP27xmatrix4core21startup__notice__plan(has_source_message, is_held_session) {
  return new _M0TP27xmatrix4core17StartupNoticePlan(has_source_message ? 1 : 0, is_held_session ? 1 : 0, !has_source_message);
}
function _M0FP27xmatrix4core28startup__failure__wake__gate(is_wrapper_startup_failed, prior_rest_state) {
  return is_wrapper_startup_failed ? _M0FP27xmatrix4core28startup__failure__wake__gateN6recordS451 : new _M0TP27xmatrix4core26StartupFailureWakeDecision(prior_rest_state, prior_rest_state === 1 || prior_rest_state === 2);
}
function _M0FP27xmatrix4core26unanswered__start__verdict(attempts, agent_connected) {
  return agent_connected ? _M0FP27xmatrix4core26unanswered__start__verdictN6recordS454 : attempts >= 3 ? _M0FP27xmatrix4core26unanswered__start__verdictN6recordS455 : _M0FP27xmatrix4core26unanswered__start__verdictN6recordS456;
}
function _M0FP27xmatrix4core42space__governance__participation__decision(existing_role_code, open_participation, has_github) {
  return existing_role_code > 0 ? 0 : !open_participation ? 2 : !has_github ? 3 : 1;
}
function _M0FP27xmatrix4core43space__agent__run__channel__create__allowed(has_requested_space, same_space) {
  return !has_requested_space || same_space;
}
function _M0FP27xmatrix4core41space__agent__run__channel__move__allowed(is_agent_run, has_space_patch) {
  return !(is_agent_run && has_space_patch);
}
function _M0FP27xmatrix4core26selection__normalize__span(raw_start, raw_end, has_max, max_len) {
  const lo = raw_start < 0 ? 0 : raw_start;
  const hi = raw_end < 0 ? 0 : raw_end;
  if (lo >= hi) {
    return _M0FP27xmatrix4core26selection__normalize__spanN6recordS466;
  } else {
    if (has_max) {
      const cl_lo = lo > max_len ? max_len : lo;
      const cl_hi = hi > max_len ? max_len : hi;
      return cl_lo >= cl_hi ? _M0FP27xmatrix4core26selection__normalize__spanN6recordS467 : new _M0TP27xmatrix4core23NormalizedSelectionSpan(true, cl_lo, cl_hi);
    } else {
      return new _M0TP27xmatrix4core23NormalizedSelectionSpan(true, lo, hi);
    }
  }
}
function _M0FP27xmatrix4core25reading__selection__phase(elapsed_ms, duration_ms, fade_ms, reduced_motion) {
  if (BigInt.asIntN(64, elapsed_ms) < BigInt.asIntN(64, 0n) || BigInt.asIntN(64, elapsed_ms) >= BigInt.asIntN(64, duration_ms)) {
    return 0;
  } else {
    if (!reduced_motion && BigInt.asIntN(64, fade_ms) > BigInt.asIntN(64, 0n)) {
      const fade_start = BigInt.asIntN(64, duration_ms) > BigInt.asIntN(64, fade_ms) ? BigInt.asUintN(64, duration_ms - fade_ms) : 0n;
      return BigInt.asIntN(64, elapsed_ms) >= BigInt.asIntN(64, fade_start) ? 2 : 1;
    } else {
      return 1;
    }
  }
}
function _M0FP27xmatrix4core38flow__block__selection__splice__bounds(body_len, raw_start, raw_end, replacement_len) {
  const lo = raw_start < 0 ? 0 : raw_start > body_len ? body_len : raw_start;
  const hi = raw_end < 0 ? 0 : raw_end > body_len ? body_len : raw_end;
  if (lo >= hi) {
    return new _M0TP27xmatrix4core25FlowSelectionSpliceBounds(false, 0, 0, body_len, 0);
  } else {
    const next_len = (body_len - (hi - lo | 0) | 0) + replacement_len | 0;
    return new _M0TP27xmatrix4core25FlowSelectionSpliceBounds(true, lo, hi, next_len, lo + replacement_len | 0);
  }
}
function _M0FP27xmatrix4core32flow__cross__block__delete__plan(first_len, raw_first_start, last_len, raw_last_end, has_middle_editable, has_middle_barrier, replacement_len) {
  const f_start = raw_first_start < 0 ? 0 : raw_first_start > first_len ? first_len : raw_first_start;
  const l_end = raw_last_end < 0 ? 0 : raw_last_end > last_len ? last_len : raw_last_end;
  const has_change = f_start < first_len || (l_end > 0 || has_middle_editable);
  if (!has_change) {
    return new _M0TP27xmatrix4core24FlowCrossBlockDeletePlan(false, f_start, l_end, false, false, false, false, 0);
  } else {
    if (has_middle_barrier) {
      const first_next = f_start + replacement_len | 0;
      const last_suffix = last_len - l_end | 0;
      const keep_first = first_next > 0;
      const keep_last = last_suffix > 0;
      return new _M0TP27xmatrix4core24FlowCrossBlockDeletePlan(true, f_start, l_end, false, keep_first, keep_last, keep_first, keep_first ? first_next : 0);
    } else {
      const last_suffix = last_len - l_end | 0;
      const merged_len = (f_start + replacement_len | 0) + last_suffix | 0;
      const keep_first = merged_len > 0;
      return new _M0TP27xmatrix4core24FlowCrossBlockDeletePlan(true, f_start, l_end, keep_first && last_suffix > 0, keep_first, false, keep_first, keep_first ? f_start + replacement_len | 0 : 0);
    }
  }
}
function _M0FP27xmatrix4core34scroll__plan__deviation__step__x10(prev_dev_x10, offset_delta_x10, scroll_top_x10, defer_to_margin) {
  const next = prev_dev_x10 - offset_delta_x10 | 0;
  const would_trap_top = next < 0 && (scroll_top_x10 + next | 0) <= 0;
  const would_open_void = next > 0 && (scroll_top_x10 - next | 0) < 0;
  return defer_to_margin && (!would_trap_top && !would_open_void) ? new _M0TP27xmatrix4core19ScrollDeviationPlan(next, 0, false) : new _M0TP27xmatrix4core19ScrollDeviationPlan(0, offset_delta_x10 - prev_dev_x10 | 0, true);
}
function _M0FP27xmatrix4core34scroll__anchor__offset__delta__x10(same_total_count, was_index, was_offset_x10, in_rendered_slice, rendered_offset_x10, has_tree_offset, tree_offset_x10, last_jump_x10) {
  if (!same_total_count || was_index <= 0) {
    return 0;
  } else {
    const now_offset_x10 = in_rendered_slice ? rendered_offset_x10 : has_tree_offset ? tree_offset_x10 : was_offset_x10;
    const raw = now_offset_x10 - was_offset_x10 | 0;
    return raw === 0 ? 0 : raw + last_jump_x10 | 0;
  }
}
function _M0FP27xmatrix4core38scroll__plan__reading__compensate__x10(layout_delta_x10, scroll_delta_x10, block_write_during_scroll, pending_prepend) {
  const scroll_moved = scroll_delta_x10 <= -5 || scroll_delta_x10 >= 5;
  const layout_shifted = layout_delta_x10 <= -5 || layout_delta_x10 >= 5;
  if (block_write_during_scroll) {
    return new _M0TP27xmatrix4core27ScrollReadingCompensatePlan(scroll_moved || layout_shifted ? 1 : 0, 0, false);
  } else {
    if (!layout_shifted) {
      return new _M0TP27xmatrix4core27ScrollReadingCompensatePlan(!pending_prepend && scroll_moved ? 1 : 0, 0, false);
    } else {
      const diff = scroll_delta_x10 - layout_delta_x10 | 0;
      return !pending_prepend && (scroll_moved && (diff >= -20 && diff <= 20)) ? _M0FP27xmatrix4core38scroll__plan__reading__compensate__x10N6recordS522 : new _M0TP27xmatrix4core27ScrollReadingCompensatePlan(2, layout_delta_x10, !pending_prepend && scroll_moved);
    }
  }
}
function _M0FP27xmatrix4core41scroll__plan__reading__scroll__event__x10(layout_delta_x10, scroll_delta_x10, block_write_during_scroll, pending_prepend) {
  if (scroll_delta_x10 > -5 && scroll_delta_x10 < 5) {
    return _M0FP27xmatrix4core41scroll__plan__reading__scroll__event__x10N6recordS530;
  } else {
    const layout_shifted = layout_delta_x10 <= -5 || layout_delta_x10 >= 5;
    const diff = scroll_delta_x10 - layout_delta_x10 | 0;
    return !block_write_during_scroll && (layout_shifted && (diff >= -20 && diff <= 20)) ? _M0FP27xmatrix4core41scroll__plan__reading__scroll__event__x10N6recordS531 : pending_prepend && (!block_write_during_scroll && layout_shifted) ? new _M0TP27xmatrix4core28ScrollReadingScrollEventPlan(2, layout_delta_x10) : _M0FP27xmatrix4core41scroll__plan__reading__scroll__event__x10N6recordS532;
  }
}
function _M0FP27xmatrix4core28routing__clamp__observed__ms(observed_ms, now_ms, max_skew_ms) {
  return BigInt.asIntN(64, observed_ms) > BigInt.asIntN(64, BigInt.asUintN(64, now_ms + max_skew_ms)) ? _M0FP27xmatrix4core28routing__clamp__observed__msN6recordS539 : BigInt.asIntN(64, observed_ms) > BigInt.asIntN(64, now_ms) ? new _M0TP27xmatrix4core19ClampedObservedTime(true, now_ms) : new _M0TP27xmatrix4core19ClampedObservedTime(true, observed_ms);
}
function _M0FP27xmatrix4core23routing__window__expiry(observed_ms, now_ms, is_exhausted, has_reset, reset_ms, allowed_code, normal_max_age_ms, exhausted_max_age_ms) {
  if (has_reset && BigInt.asIntN(64, reset_ms) <= BigInt.asIntN(64, now_ms)) {
    return new _M0TP27xmatrix4core17QuotaWindowExpiry(false, reset_ms);
  } else {
    const reset_after_obs = has_reset && BigInt.asIntN(64, reset_ms) > BigInt.asIntN(64, observed_ms);
    const max_age = is_exhausted && (reset_after_obs && allowed_code !== 1) ? exhausted_max_age_ms : normal_max_age_ms;
    const cap = BigInt.asUintN(64, observed_ms + max_age);
    const expires_ms = reset_after_obs && BigInt.asIntN(64, reset_ms) < BigInt.asIntN(64, cap) ? reset_ms : cap;
    return new _M0TP27xmatrix4core17QuotaWindowExpiry(BigInt.asIntN(64, expires_ms) > BigInt.asIntN(64, now_ms), expires_ms);
  }
}
function _M0FP27xmatrix4core30routing__resolve__headroom__bp(allowed_code, has_account, account_min_bp, has_scoped, scoped_min_bp, has_hold, served_floor_bp) {
  if (allowed_code === 2 || has_hold) {
    return 0;
  } else {
    const acct = !has_account ? 10000 : allowed_code === 1 && account_min_bp < served_floor_bp ? served_floor_bp : account_min_bp;
    const scoped = has_scoped ? scoped_min_bp : 10000;
    return acct < scoped ? acct : scoped;
  }
}
function _M0FP27xmatrix4core30routing__quota__verdict__state(has_obs, expires_ms, now_ms, value_bp) {
  return !has_obs || BigInt.asIntN(64, expires_ms) <= BigInt.asIntN(64, now_ms) ? 0 : value_bp > 0 ? 1 : 2;
}
function _M0FP27xmatrix4core19page__pos__midpoint(a, b) {
  return (b - a | 0) > 1 ? (a + b | 0) / 2 | 0 : -1;
}
function _M0FP27xmatrix4core18retry__backoff__ms(attempt) {
  return attempt === 1 ? 400 : attempt === 2 ? 1200 : 1800;
}
function _M0FP27xmatrix4core30retry__response__should__retry(ok, defers_retry, attempt, max_attempts, is_transient) {
  return !ok && (!defers_retry && (attempt < max_attempts && is_transient));
}
function _M0FP27xmatrix4core40timeline__top__spacer__anchor__step__x10(viewport_height_x10, content_height_before_x10, top_spacer_before_x10, scroll_top_before_x10, anchor_doc_top_before_x10, prepended_height_x10, has_older_after, already_revealed, user_driving_scroll) {
  const anchor_before = (top_spacer_before_x10 + anchor_doc_top_before_x10 | 0) - scroll_top_before_x10 | 0;
  const content_after = content_height_before_x10 + prepended_height_x10 | 0;
  const free_space = has_older_after && content_after < viewport_height_x10 ? viewport_height_x10 - content_after | 0 : 0;
  const remaining = top_spacer_before_x10 - prepended_height_x10 | 0;
  const top_spacer_after = !already_revealed || remaining >= free_space ? free_space : remaining > 0 ? remaining : 0;
  let scroll_top_after;
  if (!already_revealed || user_driving_scroll) {
    scroll_top_after = scroll_top_before_x10;
  } else {
    if (top_spacer_before_x10 > 0) {
      const absorbed = prepended_height_x10 < top_spacer_before_x10 ? prepended_height_x10 : top_spacer_before_x10;
      scroll_top_after = scroll_top_before_x10 + (prepended_height_x10 - absorbed | 0) | 0;
    } else {
      scroll_top_after = content_height_before_x10 >= viewport_height_x10 ? scroll_top_before_x10 + prepended_height_x10 | 0 : content_after > viewport_height_x10 ? scroll_top_before_x10 + (content_after - viewport_height_x10 | 0) | 0 : scroll_top_before_x10;
    }
  }
  const anchor_after = ((top_spacer_after + anchor_doc_top_before_x10 | 0) + prepended_height_x10 | 0) - scroll_top_after | 0;
  return new _M0TP27xmatrix4core19TopSpacerAnchorPlan(top_spacer_after, scroll_top_after, anchor_before, anchor_after, top_spacer_after > 0);
}
function _M0FP27xmatrix4core30channel__block__reveal__policy(already_revealed, layout_deps_ready, dep_failed_or_timed_out, is_collapsed_detail, revealed_block_version, incoming_block_version, revealed_stream_progress, incoming_stream_progress, is_manual_retry) {
  const is_real_block_write = incoming_block_version > revealed_block_version || incoming_block_version === revealed_block_version && incoming_stream_progress > revealed_stream_progress;
  const action = !already_revealed ? (layout_deps_ready || is_collapsed_detail ? 1 : dep_failed_or_timed_out ? 2 : 0) : !is_real_block_write && !is_manual_retry ? 3 : layout_deps_ready || is_collapsed_detail ? 1 : dep_failed_or_timed_out ? 2 : 3;
  const allow_layout_mutation = action === 1 || action === 2;
  const next_revealed = already_revealed || allow_layout_mutation;
  return new _M0TP27xmatrix4core19BlockRevealDecision(action, allow_layout_mutation, is_real_block_write, next_revealed);
}
function _M0FP27xmatrix4core32cold__start__list__paint__policy(live_loaded, live_count, has_held_rows, held_count, cached_count, loading_or_auth_pending, skeleton_delay_elapsed, virtual_scroll_root_ready, direct_row_limit) {
  const source = live_loaded ? (live_count > 0 ? 0 : 3) : has_held_rows ? (held_count > 0 ? 1 : 3) : cached_count > 0 ? 2 : loading_or_auth_pending && skeleton_delay_elapsed ? 5 : 4;
  const active_count = source === 0 ? live_count : source === 1 ? held_count : source === 2 ? cached_count : 0;
  const render_mode = active_count === 0 ? 0 : active_count <= direct_row_limit ? 1 : virtual_scroll_root_ready ? 3 : 2;
  return new _M0TP27xmatrix4core26ColdStartListPaintDecision(source, render_mode, source === 5, live_loaded || has_held_rows);
}
function _M0FP27xmatrix4core36cold__start__open__bundle__admission(owner_match, channel_match, space_match, entry_revision, bundle_revision, catalog_revision, entry_tail_seq, bundle_tail_seq, catalog_head_seq) {
  const base_ok = owner_match && (channel_match && (space_match && (entry_revision === catalog_revision && (bundle_revision === entry_revision && entry_tail_seq <= catalog_head_seq))));
  const exact_tail = base_ok && (entry_tail_seq === catalog_head_seq && bundle_tail_seq === entry_tail_seq);
  return new _M0TP27xmatrix4core28ColdStartOpenBundleAdmission(base_ok, exact_tail, base_ok, base_ok);
}
function _M0FP27xmatrix4core28quota__retry__decide__choice(state, action) {
  return state === 3 || state === 2 && action === 2 ? new _M0TP27xmatrix4core24QuotaRetryChoiceDecision(state, 409, false, false) : state === 4 ? new _M0TP27xmatrix4core24QuotaRetryChoiceDecision(4, action === 1 ? 202 : 409, false, false) : action === 1 ? _M0FP27xmatrix4core28quota__retry__decide__choiceN6recordS629 : state === 2 ? _M0FP27xmatrix4core28quota__retry__decide__choiceN6recordS630 : _M0FP27xmatrix4core28quota__retry__decide__choiceN6recordS631;
}
function _M0FP27xmatrix4core33quota__retry__evaluate__readiness(quota_open, newer_than_fence, model_used_up, account_open, hold_expired) {
  return new _M0TP27xmatrix4core26QuotaRetryReadinessVerdict(quota_open && newer_than_fence, !(model_used_up && account_open));
}
function _M0FP27xmatrix4core22quota__recovery__route(is_model_scoped, has_alt_model, has_successor, source_sleeping) {
  return is_model_scoped && has_alt_model ? _M0FP27xmatrix4core22quota__recovery__routeN6recordS639 : has_successor ? new _M0TP27xmatrix4core18QuotaRecoveryRoute(1, !source_sleeping, true, false, false) : _M0FP27xmatrix4core22quota__recovery__routeN6recordS640;
}
function _M0FP27xmatrix4core21quota__reset__matches(window_reset_ms, refusal_reset_ms) {
  const diff = BigInt.asIntN(64, window_reset_ms) >= BigInt.asIntN(64, refusal_reset_ms) ? BigInt.asUintN(64, window_reset_ms - refusal_reset_ms) : BigInt.asUintN(64, refusal_reset_ms - window_reset_ms);
  return BigInt.asIntN(64, diff) <= BigInt.asIntN(64, 2000n);
}
function _M0FP27xmatrix4core23quota__preserve__window(same_window, same_time, refused, fresh_probe) {
  return same_window && (same_time || refused && !fresh_probe);
}
function _M0FP27xmatrix4core33quota__refusal__attribution__mode(wanted_unresolved, candidate_count, used_up_count, has_account_used_up, distinct_used_up_scopes) {
  return wanted_unresolved || candidate_count === 0 ? 0 : candidate_count === 1 ? 1 : used_up_count === 1 ? 2 : used_up_count > 1 && has_account_used_up ? 3 : used_up_count > 1 && distinct_used_up_scopes === 1 ? 4 : 0;
}
function _M0FP27xmatrix4core24quota__future__skew__sec(observed_ms, now_ms) {
  if (BigInt.asIntN(64, observed_ms) <= BigInt.asIntN(64, now_ms)) {
    return 0n;
  } else {
    const diff = BigInt.asUintN(64, observed_ms - now_ms);
    if (1000n === 0n) {
      $panic();
    }
    const sec = BigInt.asUintN(64, BigInt.asIntN(64, BigInt.asUintN(64, diff + 999n)) / BigInt.asIntN(64, 1000n));
    return BigInt.asIntN(64, sec) > BigInt.asIntN(64, 604800n) ? 604800n : sec;
  }
}
function _M0FP27xmatrix4core34quota__classify__handoff__precheck(is_usage_limit, is_quota_exhausted, has_explicit_placement) {
  if (is_usage_limit) {
    return _M0FP27xmatrix4core34quota__classify__handoff__precheckN6recordS661;
  } else {
    if (is_quota_exhausted) {
      const code = has_explicit_placement ? 2 : 1;
      return new _M0TP27xmatrix4core23HandoffPrecheckDecision(true, code, true);
    } else {
      const code = has_explicit_placement ? 3 : 4;
      return new _M0TP27xmatrix4core23HandoffPrecheckDecision(true, code, false);
    }
  }
}
function _M0FP27xmatrix4core38quota__detect__harness__account__delta(prev_has_acct, next_has_acct, accts_differ, prev_login, next_login, next_installed, next_quota_permitted) {
  const switched_account = prev_has_acct && (next_has_acct && accts_differ);
  const signed_out = prev_login === 1 && next_login === 2;
  const signed_back_in = prev_login === 2 && next_login === 1;
  const changed = switched_account || (signed_out || signed_back_in);
  const should_probe = changed && (next_installed && (next_login !== 2 && next_quota_permitted));
  return new _M0TP27xmatrix4core19HarnessAccountDelta(changed, should_probe);
}
function _M0FP27xmatrix4core25quota__daemon__cache__hit(force, has_cached, keys_match, fresh) {
  return !force && (has_cached && (keys_match && fresh));
}
function _M0FP27xmatrix4core28quota__daemon__probe__commit(keys_match, gens_match, force, attempt) {
  return keys_match && gens_match ? 1 : gens_match && (!keys_match && (force && attempt === 0)) ? 2 : 0;
}
function _M0FP27xmatrix4core37quota__can__reconcile__handoff__retry(is_verifying, now, verify_until, has_obs, obs_at, fence_at, remaining) {
  return is_verifying && (BigInt.asIntN(64, now) <= BigInt.asIntN(64, verify_until) && (has_obs && (BigInt.asIntN(64, obs_at) > BigInt.asIntN(64, fence_at) && remaining > 0)));
}
function _M0FP27xmatrix4core33problem__reason__is__code__shaped(len, all_token_chars, has_separator, is_upper_code, is_lower_word, has_colon_detail, is_known_code) {
  return is_known_code ? true : len < 2 || (len > 80 || !all_token_chars) ? false : has_separator || is_upper_code ? true : !has_colon_detail && is_lower_word;
}
function _M0FP27xmatrix4core24problem__surface__decide(has_launch_words, has_startup_words, has_reborn_words, has_routing_words, reason_is_code_shaped, has_prose) {
  return has_launch_words ? _M0FP27xmatrix4core24problem__surface__decideN6recordS701 : has_startup_words ? _M0FP27xmatrix4core24problem__surface__decideN6recordS702 : has_reborn_words ? _M0FP27xmatrix4core24problem__surface__decideN6recordS703 : has_routing_words ? _M0FP27xmatrix4core24problem__surface__decideN6recordS704 : reason_is_code_shaped || !has_prose ? new _M0TP27xmatrix4core14ProblemSurface(4, reason_is_code_shaped) : _M0FP27xmatrix4core24problem__surface__decideN6recordS705;
}
function _M0FP27xmatrix4core25presence__report__applies(update_offline_no_rest, current_last_seen_valid, current_last_seen_ms, update_last_seen_valid, update_last_seen_ms) {
  if (update_offline_no_rest) {
    return true;
  } else {
    const cur = current_last_seen_valid ? current_last_seen_ms : 0n;
    const upd = update_last_seen_valid ? update_last_seen_ms : 0n;
    return BigInt.asIntN(64, upd) >= BigInt.asIntN(64, cur);
  }
}
function _M0FP27xmatrix4core27presence__keep__earlier__ts(current_valid, current_ms, update_valid, update_ms) {
  return current_valid && !update_valid ? true : !current_valid && update_valid ? false : !current_valid && !update_valid ? true : BigInt.asIntN(64, current_ms) <= BigInt.asIntN(64, update_ms);
}
function _M0FP27xmatrix4core25presence__keep__later__ts(current_valid, current_ms, update_valid, update_ms) {
  return current_valid && !update_valid ? true : !current_valid && update_valid ? false : !current_valid && !update_valid ? true : BigInt.asIntN(64, current_ms) >= BigInt.asIntN(64, update_ms);
}
function _M0FP27xmatrix4core22run__transition__valid(from_status, to_status) {
  return from_status === 0 ? to_status >= 1 && to_status <= 5 : from_status === 1 ? to_status >= 2 && to_status <= 6 : from_status === 2 ? to_status >= 3 && to_status <= 5 : false;
}
function _M0FP27xmatrix4core20mention__read__state(unresolved, server_state, has_msg_seq, has_member_map, has_member_seq, member_seq, msg_seq) {
  return unresolved ? 0 : server_state > 0 ? server_state : !has_msg_seq || !has_member_map ? 0 : !has_member_seq ? 1 : BigInt.asIntN(64, member_seq) >= BigInt.asIntN(64, msg_seq) ? 2 : 1;
}
function _M0FP27xmatrix4core29member__read__cursor__advance(has_prior, prior_seq, incoming_seq) {
  return has_prior && BigInt.asIntN(64, prior_seq) > BigInt.asIntN(64, incoming_seq) ? prior_seq : incoming_seq;
}
function _M0FP27xmatrix4core23pr__review__next__state(prev_state, verdict_code) {
  return verdict_code === 1 ? 3 : verdict_code === 2 ? 2 : verdict_code === 3 ? 1 : prev_state;
}
function _M0FP27xmatrix4core23pr__review__badge__kind(review_state, pending_count) {
  return review_state === 4 ? 0 : pending_count > 0 ? 1 : review_state === 1 ? 2 : review_state === 2 ? 3 : 4;
}
function _M0FP27xmatrix4core24pr__is__terminal__status(status_code) {
  return status_code >= 3 && status_code <= 5;
}
function _M0FP27xmatrix4core16pr__status__rank(status_code) {
  return status_code === 0 ? 1 : status_code === 1 || status_code === 2 ? 2 : status_code === 3 || status_code === 4 ? 3 : 4;
}
function _M0FP27xmatrix4core34pr__slip__collapsed__prefix__count(total_count, visible_tail) {
  return total_count >= (visible_tail + 2 | 0) ? total_count - visible_tail | 0 : 0;
}
function _M0FP27xmatrix4core35pr__slip__tail__visible__row__count(total_count, visible_tail, expanded) {
  return expanded || total_count < (visible_tail + 2 | 0) ? total_count : visible_tail + 1 | 0;
}
function _M0FP27xmatrix4core29page__diff__align__budget__ok(removed_len, added_len) {
  return removed_len > 0 && (added_len > 0 && (Math.imul(removed_len, added_len) | 0) <= 2500);
}
function _M0FP27xmatrix4core28page__diff__block__words__ok(a_len, b_len) {
  return (a_len + b_len | 0) <= 6000;
}
function _M0FP27xmatrix4core36page__diff__word__share__meets__half(shared_count, min_len) {
  return min_len === 0 || (Math.imul(shared_count, 2) | 0) >= min_len;
}
function _M0FP27xmatrix4core32page__diff__should__bridge__kept(kept_ink, before_max_ink, after_max_ink) {
  return kept_ink <= 3 && (kept_ink < before_max_ink && kept_ink < after_max_ink);
}
function _M0FP27xmatrix4core25page__section__edit__gate(has_section_id, has_heading_line, section_found) {
  return has_section_id && !has_heading_line ? 1 : !section_found ? 2 : 0;
}
function _M0FP27xmatrix4core30page__github__file__read__gate(has_valid_ref, is_referenced, has_configured_connection) {
  return !has_valid_ref ? 1 : !is_referenced ? 2 : !has_configured_connection ? 3 : 0;
}
function _M0FP27xmatrix4core18norn__answer__gate(holder_is_run, caller_is_run, caller_matches_holder, state) {
  const kind_mismatch = holder_is_run && !caller_is_run || !holder_is_run && caller_is_run;
  return kind_mismatch || !caller_matches_holder ? _M0FP27xmatrix4core18norn__answer__gateN6recordS765 : state !== 0 ? new _M0TP27xmatrix4core22NornAnswerGateDecision(false, caller_is_run ? 409 : 404) : _M0FP27xmatrix4core18norn__answer__gateN6recordS766;
}
function _M0FP27xmatrix4core25norn__question__ask__gate(verb, distinct_options) {
  return verb !== 2 || distinct_options >= 2;
}
function _M0FP27xmatrix4core29norn__multi__block__partition(total_runnable, failed_count) {
  const started = total_runnable - failed_count | 0;
  const outcome = started === 0 ? 0 : failed_count > 0 ? 1 : 2;
  return new _M0TP27xmatrix4core23NornMultiBlockPartition(started, failed_count, outcome);
}
function _M0FP27xmatrix4core26norn__broke__handoff__gate(prior_handoffs, killed_by_user) {
  return killed_by_user || prior_handoffs >= 1 ? 0 : 1;
}
function _M0FP27xmatrix4core21mobile__dock__resolve(shell_kind, phase, companion, signed_in, ios_css_hides_web_dock) {
  const is_ios = shell_kind === 1;
  const native_dock_visible = !is_ios ? false : phase === 0 ? true : phase === 1 ? !companion : phase === 2 || phase === 4 ? !companion && signed_in : false;
  const web_dock_mounted = phase === 0 ? true : is_ios || companion ? false : phase === 1 ? true : phase === 2 ? signed_in : false;
  const web_transition_dock_mounted = !is_ios && (!companion && (signed_in && phase === 4));
  const suppressed_by_ios_css = is_ios && ios_css_hides_web_dock;
  const web_dock_painted = (web_dock_mounted || web_transition_dock_mounted) && !suppressed_by_ios_css;
  const dual_dock_conflict = native_dock_visible && web_dock_painted;
  return new _M0TP27xmatrix4core15MobileDockState(native_dock_visible, web_dock_mounted, web_transition_dock_mounted, web_dock_painted, dual_dock_conflict);
}
function _M0FP27xmatrix4core22css__cascade__priority(layer, important, spec, order) {
  const tier = important ? 10 + (5 - layer | 0) | 0 : layer;
  return ((Math.imul(tier, 100000000) | 0) + (Math.imul(spec, 10000) | 0) | 0) + order | 0;
}
function _M0FP27xmatrix4core40mobile__dock__ios__css__beats__web__rule(web_layer, web_important, web_spec, web_order, ios_spec, ios_order) {
  return _M0FP27xmatrix4core22css__cascade__priority(4, true, ios_spec, ios_order) > _M0FP27xmatrix4core22css__cascade__priority(web_layer, web_important, web_spec, web_order);
}
function _M0FP27xmatrix4core39mobile__dock__transition__is__exclusive(shell_kind, phase_from, companion_from, signed_in_from, phase_to, companion_to, signed_in_to, ios_css_hides_web_dock) {
  const before = _M0FP27xmatrix4core21mobile__dock__resolve(shell_kind, phase_from, companion_from, signed_in_from, ios_css_hides_web_dock);
  const after = _M0FP27xmatrix4core21mobile__dock__resolve(shell_kind, phase_to, companion_to, signed_in_to, ios_css_hides_web_dock);
  return !before.dual_dock_conflict && !after.dual_dock_conflict;
}
function _M0FP27xmatrix4core33mobile__dock__tab__switch__policy(tab_root_showing, same_slot, reduced_motion, target_mounted) {
  return same_slot || reduced_motion ? _M0FP27xmatrix4core33mobile__dock__tab__switch__policyN6recordS813 : tab_root_showing ? new _M0TP27xmatrix4core23MobileDockTabSwitchPlan(true, !target_mounted, false) : _M0FP27xmatrix4core33mobile__dock__tab__switch__policyN6recordS814;
}
function _M0FP27xmatrix4core25position__clamp__max__len(requested, hard_max) {
  return requested < 1 ? 1 : requested > hard_max ? hard_max : requested;
}
function _M0FP27xmatrix4core22position__base62__rank(code) {
  return code >= 48 && code <= 57 ? code - 48 | 0 : code >= 65 && code <= 90 ? (code - 65 | 0) + 10 | 0 : code >= 97 && code <= 122 ? (code - 97 | 0) + 36 | 0 : -1;
}
function _M0FP27xmatrix4core20position__mid__digit(a, b) {
  return (b - a | 0) > 1 ? a + 1 | 0 : -1;
}
function _M0FP27xmatrix4core34memory__transclusion__render__mode(depth, is_same_container, can_read_home) {
  return !can_read_home ? 0 : depth >= 1 || is_same_container ? 1 : 2;
}
function _M0FP27xmatrix4core37memory__transclusion__edit__authority(can_edit_home, is_agent, agent_suggest_only) {
  return !can_edit_home ? 0 : is_agent && agent_suggest_only ? 1 : 2;
}
function _M0FP27xmatrix4core37memory__transclusion__unplace__effect(is_home_container, can_write_host) {
  return is_home_container || !can_write_host ? 0 : 1;
}
function _M0FP27xmatrix4core33memory__transclusion__slice__mode(depth, is_same_container, can_read_home, has_scoped_slice) {
  return !can_read_home ? 0 : depth >= 1 || (is_same_container || !has_scoped_slice) ? 1 : 2;
}
function _M0FP27xmatrix4core28memory__slice__focus__window(block_count, focus_start, focus_end, context_blocks, max_blocks) {
  if (block_count <= max_blocks) {
    return new _M0TP27xmatrix4core22MemorySliceFocusWindow(0, block_count - 1 | 0, 0, 0);
  } else {
    const focus_len = (focus_end - focus_start | 0) + 1 | 0;
    if (focus_len >= max_blocks) {
      const end_block = (focus_start + max_blocks | 0) - 1 | 0;
      return new _M0TP27xmatrix4core22MemorySliceFocusWindow(focus_start, end_block, focus_start, (block_count - 1 | 0) - end_block | 0);
    } else {
      const extra = max_blocks - focus_len | 0;
      const half_extra = extra / 2 | 0;
      const want_before = context_blocks < half_extra ? context_blocks : half_extra;
      const raw_start = focus_start > want_before ? focus_start - want_before | 0 : 0;
      const used_before = focus_start - raw_start | 0;
      const remain_after = extra - used_before | 0;
      const want_after = context_blocks < remain_after ? context_blocks : remain_after;
      const raw_end = (focus_end + want_after | 0) < (block_count - 1 | 0) ? focus_end + want_after | 0 : block_count - 1 | 0;
      const used_after = raw_end - focus_end | 0;
      const reclaim_budget = (extra - used_before | 0) - used_after | 0;
      const need_more_before = context_blocks - used_before | 0;
      const reclaim_before = reclaim_budget < need_more_before ? reclaim_budget : need_more_before;
      const start_block = reclaim_before > 0 ? (raw_start > reclaim_before ? raw_start - reclaim_before | 0 : 0) : raw_start;
      return new _M0TP27xmatrix4core22MemorySliceFocusWindow(start_block, raw_end, start_block, (block_count - 1 | 0) - raw_end | 0);
    }
  }
}
function _M0FP27xmatrix4core31memory__organizer__write__guard(flow_is_closed, target_is_open, target_is_governance, target_agent_suggest_only, target_can_edit) {
  return !target_can_edit ? 0 : flow_is_closed && target_is_open ? 1 : target_is_governance || target_agent_suggest_only ? 2 : 3;
}
function _M0FP27xmatrix4core35memory__organizer__run__eligibility(has_new_messages, quiet_elapsed_ms, quiet_threshold_ms, cooldown_elapsed_ms, cooldown_ms, has_in_flight, has_active_agent, watermark_current) {
  return watermark_current || !has_new_messages ? 0 : has_in_flight ? 1 : has_active_agent || BigInt.asIntN(64, quiet_elapsed_ms) < BigInt.asIntN(64, quiet_threshold_ms) ? 2 : BigInt.asIntN(64, cooldown_elapsed_ms) < BigInt.asIntN(64, cooldown_ms) ? 3 : 4;
}
function _M0FP27xmatrix4core31memory__organizer__action__gate(action_kind, has_target_page, has_section_updates, has_title, has_non_empty_body) {
  return action_kind === 0 ? 0 : action_kind === 1 ? (has_target_page ? 2 : 1) : action_kind === 2 ? (has_title && has_non_empty_body ? 3 : 1) : has_section_updates ? 4 : 1;
}
function _M0FP27xmatrix4core32memory__organizer__create__guard(has_parent_id, parent_valid_and_compatible, space_has_hierarchy, has_duplicate_page) {
  return has_parent_id && !parent_valid_and_compatible ? 0 : !has_parent_id && space_has_hierarchy ? 1 : has_duplicate_page ? 2 : 3;
}
function _M0FP27xmatrix4core33memory__dream__schedule__decision(has_pages, tree_changed, elapsed_since_last_ms, min_interval_ms, has_in_flight, manual_trigger, failed_attempts, max_attempts, retry_backoff_elapsed) {
  return !has_pages ? 0 : has_in_flight ? 1 : manual_trigger ? 5 : !tree_changed ? 2 : failed_attempts >= max_attempts && !retry_backoff_elapsed ? 4 : BigInt.asIntN(64, elapsed_since_last_ms) < BigInt.asIntN(64, min_interval_ms) ? 3 : 5;
}
function _M0FP27xmatrix4core30memory__dream__proposal__guard(proposal_kind, target_can_edit, target_is_governance, target_agent_suggest_only, target_is_restricted, dream_scope_is_open, target_has_children, target_has_running_programs, target_is_truly_empty, parent_access_widens) {
  return !target_can_edit ? 0 : dream_scope_is_open && target_is_restricted ? 1 : proposal_kind === 2 && parent_access_widens ? 1 : proposal_kind === 0 ? (!target_is_truly_empty || (target_has_children || target_has_running_programs) ? 2 : target_is_governance || target_agent_suggest_only ? 3 : 4) : proposal_kind === 3 || (target_is_governance || target_agent_suggest_only) ? 3 : 4;
}
function _M0FP27xmatrix4core36memory__norn__auto__retire__decision(is_page_program, state_completed, has_stop_or_error, source_matches, is_governance, agent_suggest_only, elapsed_ms, grace_ms) {
  return !is_page_program || (!state_completed || (has_stop_or_error || (!source_matches || BigInt.asIntN(64, elapsed_ms) < BigInt.asIntN(64, grace_ms)))) ? 0 : is_governance || agent_suggest_only ? 1 : 2;
}
function _M0FP27xmatrix4core37memory__page__write__budget__decision(principal_is_agent, page_net_grew, page_after_over_hard, page_growth_significant, section_hard_growth, soft_warn) {
  return !principal_is_agent ? 0 : section_hard_growth || page_net_grew && (page_after_over_hard && page_growth_significant) ? 2 : soft_warn ? 1 : 0;
}
function _M0FP27xmatrix4core31marked__channel__body__admitted(event_kind, is_page_cowrite, is_closed, has_valid_target, has_non_empty_body, is_control, bare_char_count) {
  return event_kind === 6 && (!is_page_cowrite && (is_closed && (has_valid_target && (has_non_empty_body && !is_control))));
}
function _M0FP27xmatrix4core31marked__live__preview__admitted(active_kind, targets_local_channel, is_patch, is_control, is_page_cowrite) {
  return (active_kind === 1 || active_kind === 2) && (targets_local_channel && (!is_patch && (!is_control && !is_page_cowrite)));
}
function _M0FP27xmatrix4core40marked__parser__code__after__fence__char(active_kind, code_state, is_backtick, run_len, at_line_start, open_len, same_mark) {
  return active_kind === 3 || active_kind === 4 ? 0 : code_state === 0 ? (at_line_start && run_len >= 3 ? 2 : is_backtick ? 1 : 0) : code_state === 1 ? (is_backtick && run_len === open_len ? 0 : 1) : at_line_start && (same_mark && run_len >= open_len) ? 0 : 2;
}
function _M0FP27xmatrix4core36marked__parser__boundary__next__code(active_kind, code_state, boundary_kind) {
  return boundary_kind !== 6 ? 0 : active_kind === 3 || (active_kind === 4 || code_state === 1) ? 0 : code_state;
}
function _M0FP27xmatrix4core33marked__parser__boundary__outcome(active_kind, boundary_kind) {
  return active_kind === 0 ? 0 : active_kind === 3 ? 1 : active_kind === 4 ? 3 : boundary_kind === 4 ? 0 : 2;
}
function _M0FP27xmatrix4core38marked__parser__boundary__next__active(active_kind, boundary_kind) {
  return (active_kind === 1 || active_kind === 2) && boundary_kind === 4 ? active_kind : 0;
}
function _M0FP27xmatrix4core29marked__patch__body__admitted(is_patch, patch_applied, has_non_empty_result) {
  return is_patch ? patch_applied && has_non_empty_result : has_non_empty_result;
}
function _M0FP27xmatrix4core40marked__turn__end__bare__flush__admitted(turn_outcome, bare_non_ws_chars, has_paragraph_break) {
  return false;
}
function _M0FP27xmatrix4core25live__media__editor__owns(phase, editor_mounted) {
  return editor_mounted && phase <= 2;
}
function _M0FP27xmatrix4core27live__media__timeline__owns(phase, editor_mounted, timeline_has_attachment) {
  return timeline_has_attachment && !(editor_mounted && phase <= 2);
}
function _M0FP27xmatrix4core29live__media__rendered__copies(phase, editor_mounted, timeline_has_attachment) {
  const editor_copies = editor_mounted && phase <= 2 ? 1 : 0;
  const timeline_copies = _M0FP27xmatrix4core27live__media__timeline__owns(phase, editor_mounted, timeline_has_attachment) ? 1 : 0;
  return editor_copies + timeline_copies | 0;
}
function _M0FP27xmatrix4core33live__media__commit__start__phase(dismiss_editor_now) {
  return dismiss_editor_now ? 3 : 2;
}
function _M0FP27xmatrix4core42live__media__should__clear__editor__buffer(dismiss_editor_now, commit_succeeded) {
  return dismiss_editor_now || commit_succeeded;
}
function _M0FP27xmatrix4core36live__media__can__revoke__local__url(retained_in_editor, seeded_in_store) {
  return !retained_in_editor && !seeded_in_store;
}
function _M0FP27xmatrix4core27live__insert__shows__editor(phase) {
  return phase >= 0 && phase <= 2;
}
function _M0FP27xmatrix4core39live__insert__suppresses__timeline__row(phase) {
  return phase >= 0 && phase <= 2;
}
function _M0FP27xmatrix4core30live__insert__rendered__copies(phase, timeline_has_row) {
  const editor_copies = phase >= 0 && phase <= 2 ? 1 : 0;
  const timeline_copies = timeline_has_row && !(phase >= 0 && phase <= 2) ? 1 : 0;
  return editor_copies + timeline_copies | 0;
}
function _M0FP27xmatrix4core27live__insert__commit__start(seamless_bind) {
  return seamless_bind ? _M0FP27xmatrix4core27live__insert__commit__startN6recordS964 : _M0FP27xmatrix4core27live__insert__commit__startN6recordS965;
}
function _M0FP27xmatrix4core38live__insert__commit__resolved__action(is_insert, close_after, dismissed, queued_close_after, has_block_id, has_bind_handler) {
  return !is_insert || (close_after || dismissed) ? 0 : queued_close_after || (!has_block_id || !has_bind_handler) ? 2 : 1;
}
function _M0FP27xmatrix4core36live__insert__accepts__draft__change(dismissed, bound) {
  return !dismissed && !bound;
}
function _M0FP27xmatrix4core39live__insert__window__keydown__eligible(tail_open, inline_active, promoting_handoff, draft_surface_open) {
  return !tail_open && (!inline_active && (!promoting_handoff && !draft_surface_open));
}
function _M0FP27xmatrix4core36live__insert__empty__should__dismiss(is_insert, is_bound_insert, starts_conversation, close_after) {
  return is_insert && (!is_bound_insert && starts_conversation) ? false : close_after;
}
function _M0FP27xmatrix4core47live__insert__new__conversation__cancel__action(has_created_channel) {
  return has_created_channel ? 1 : 0;
}
function _M0FP27xmatrix4core33live__insert__scope__edit__action(scope_changed, has_pending_edit) {
  return !scope_changed ? 0 : has_pending_edit ? 1 : 2;
}
function _M0FP27xmatrix4core34live__insert__post__commit__action(dismissed, has_queued_commit, has_unmount_snapshot, doc_diverged, has_unsent_attachments, has_bound_or_edit_target) {
  return dismissed ? (!has_unmount_snapshot ? 0 : has_bound_or_edit_target ? 2 : 0) : has_queued_commit ? 1 : doc_diverged ? 3 : has_unsent_attachments ? 3 : 0;
}
function _M0FP27xmatrix4core36live__insert__unmount__flush__action(dismissed, active_ime_composing, uploading, has_dirty_content, is_bound_or_edit, committing, should_commit_on_unmount) {
  return dismissed ? 0 : active_ime_composing ? 0 : uploading ? 0 : !has_dirty_content ? 0 : committing ? 2 : is_bound_or_edit || should_commit_on_unmount ? 1 : 0;
}
function _M0FP27xmatrix4core27live__draft__valid__offsets(body_len, caret, has_sel_start, sel_start, has_sel_end, sel_end) {
  return caret < 0 || caret > body_len ? false : !has_sel_start && !has_sel_end ? true : has_sel_start && has_sel_end ? sel_start >= 0 && (sel_end >= sel_start && sel_end <= body_len) : false;
}
function _M0FP27xmatrix4core27live__draft__valid__anchors(is_edit, has_block, has_after, has_under) {
  return is_edit ? has_block && (!has_after && !has_under) : !has_block && !(has_after && has_under);
}
function _M0FP27xmatrix4core30live__draft__valid__timestamps(active, updated_at, has_created, created_at, has_expires, expires_at) {
  return BigInt.asIntN(64, updated_at) < BigInt.asIntN(64, 0n) ? false : has_created && (BigInt.asIntN(64, created_at) < BigInt.asIntN(64, 0n) || BigInt.asIntN(64, created_at) > BigInt.asIntN(64, updated_at)) ? false : !(has_expires && (!active || BigInt.asIntN(64, expires_at) < BigInt.asIntN(64, updated_at)));
}
function _M0FP27xmatrix4core30live__draft__effective__expiry(updated_at, has_expires, expires_at, ttl_ms) {
  return has_expires ? expires_at : BigInt.asUintN(64, updated_at + ttl_ms);
}
function _M0FP27xmatrix4core24live__draft__is__expired(now, updated_at, has_expires, expires_at, ttl_ms) {
  return BigInt.asIntN(64, now) >= BigInt.asIntN(64, has_expires ? expires_at : BigInt.asUintN(64, updated_at + ttl_ms));
}
function _M0FP27xmatrix4core31launch__network__freshness__ppm(age_ms, fresh_ms, decay_span_ms) {
  if (BigInt.asIntN(64, age_ms) <= BigInt.asIntN(64, fresh_ms)) {
    return 1000000n;
  } else {
    const overdue = BigInt.asUintN(64, age_ms - fresh_ms);
    if (BigInt.asIntN(64, overdue) >= BigInt.asIntN(64, decay_span_ms)) {
      return 500000n;
    } else {
      if (decay_span_ms === 0n) {
        $panic();
      }
      const drop = BigInt.asUintN(64, BigInt.asIntN(64, BigInt.asUintN(64, overdue * 500000n)) / BigInt.asIntN(64, decay_span_ms));
      const res = BigInt.asUintN(64, 1000000n - drop);
      return BigInt.asIntN(64, res) < BigInt.asIntN(64, 500000n) ? 500000n : BigInt.asIntN(64, res) > BigInt.asIntN(64, 1000000n) ? 1000000n : res;
    }
  }
}
function _M0FP27xmatrix4core25launch__pareto__dominates(same_tier, a0, a1, a2, a3, a4, b0, b1, b2, b3, b4) {
  return !same_tier ? false : a0 >= b0 && (a1 >= b1 && (a2 >= b2 && (a3 >= b3 && a4 >= b4))) ? a0 > b0 || (a1 > b1 || (a2 > b2 || (a3 > b3 || a4 > b4))) : false;
}
function _M0FP27xmatrix4core21launch__tier__compare(a_tripped, a_quota_out, a_frontier, b_tripped, b_quota_out, b_frontier) {
  return !a_tripped && b_tripped ? -1 : a_tripped && !b_tripped ? 1 : !a_quota_out && b_quota_out ? -1 : a_quota_out && !b_quota_out ? 1 : a_frontier && !b_frontier ? -1 : !a_frontier && b_frontier ? 1 : 0;
}
function _M0FP27xmatrix4core29launch__preview__intent__mode(blocked_syntax, launch_count, summon_has_error, summon_incomplete_no_history, mention_count, starts_or_empty, trimmed_len, has_trailing_mention, has_plain_at) {
  return blocked_syntax ? 0 : launch_count === 1 ? (summon_has_error || summon_incomplete_no_history ? 0 : 1) : launch_count > 1 || mention_count > 0 ? 0 : !starts_or_empty || (trimmed_len < 2 || (has_trailing_mention || has_plain_at)) ? 0 : 2;
}
function _M0FP27xmatrix4core33launch__workspace__override__mode(has_repo_override, has_pwd_override) {
  return has_pwd_override ? 2 : has_repo_override ? 1 : 0;
}
function _M0FP27xmatrix4core29ios__thermal__runtime__policy(is_ios, ws_push_live, pane_active, requested_clock_ms) {
  const effective_clock_ms = !pane_active ? 0 : is_ios && requested_clock_ms < 5000 ? 5000 : requested_clock_ms;
  return new _M0TP27xmatrix4core21IosThermalRuntimePlan(effective_clock_ms, !ws_push_live && pane_active, !is_ios && pane_active, is_ios ? 100 : 16, is_ios ? 100 : 16, is_ios ? 5000 : 1000, !is_ios && pane_active, !is_ios, !is_ios && pane_active);
}
function _M0FP27xmatrix4core32ios__hub__mobile__fanout__policy(is_mobile, has_focused_channel, same_channel, is_edit_only_update, is_user_attention_event) {
  return new _M0TP27xmatrix4core19HubMobileFanoutPlan(!(is_mobile && has_focused_channel), !(is_mobile && (is_edit_only_update && !same_channel)), !is_mobile || (!has_focused_channel || (same_channel || is_user_attention_event)), is_mobile ? 5000 : 1000);
}
function _M0FP27xmatrix4core20iv__max__zoom__milli(natural_scale_milli) {
  return BigInt.asIntN(64, natural_scale_milli) > BigInt.asIntN(64, 8000n) ? natural_scale_milli : 8000n;
}
function _M0FP27xmatrix4core29iv__double__tap__scale__milli(current_scale_milli, natural_scale_milli) {
  return BigInt.asIntN(64, current_scale_milli) > BigInt.asIntN(64, 1010n) ? 1000n : BigInt.asIntN(64, natural_scale_milli) < BigInt.asIntN(64, 2000n) ? 2000n : BigInt.asIntN(64, natural_scale_milli) > BigInt.asIntN(64, 4000n) ? 4000n : natural_scale_milli;
}
function _M0FP27xmatrix4core20iv__swipe__direction(page_width_positive, shown_page, projected_page, vel_milli) {
  if (!page_width_positive) {
    return 0;
  } else {
    const raw = BigInt.asIntN(64, vel_milli) >= BigInt.asIntN(64, 250n) ? shown_page + 1 | 0 : BigInt.asIntN(64, vel_milli) <= BigInt.asIntN(64, 18446744073709551366n) ? shown_page - 1 | 0 : projected_page;
    const page = raw < -1 ? -1 : raw > 1 ? 1 : raw;
    return page === 0 ? 0 : page < 0 ? 1 : -1;
  }
}
function _M0FP27xmatrix4core19iv__should__dismiss(offset_milli, projected_milli, viewport_height_milli) {
  if (BigInt.asIntN(64, viewport_height_milli) <= BigInt.asIntN(64, 0n) || BigInt.asUintN(64, offset_milli) === BigInt.asUintN(64, 0n)) {
    return false;
  } else {
    const same_sign = BigInt.asIntN(64, offset_milli) > BigInt.asIntN(64, 0n) && BigInt.asIntN(64, projected_milli) > BigInt.asIntN(64, 0n) || BigInt.asIntN(64, offset_milli) < BigInt.asIntN(64, 0n) && BigInt.asIntN(64, projected_milli) < BigInt.asIntN(64, 0n);
    if (!same_sign) {
      return false;
    } else {
      const abs_proj = BigInt.asIntN(64, projected_milli) >= BigInt.asIntN(64, 0n) ? projected_milli : BigInt.asUintN(64, -projected_milli);
      return BigInt.asIntN(64, BigInt.asUintN(64, abs_proj * 100n)) > BigInt.asIntN(64, BigInt.asUintN(64, viewport_height_milli * 22n));
    }
  }
}
function _M0FP27xmatrix4core26iv__burst__velocity__milli(delta_milli) {
  return BigInt.asIntN(64, delta_milli) >= BigInt.asIntN(64, 10000n) ? 8000 : BigInt.asIntN(64, delta_milli) <= BigInt.asIntN(64, 18446744073709541616n) ? -8000 : 0;
}
function _M0FP27xmatrix4core32platform__admin__access__allowed(is_agent_run, email_in_allowlist, has_pinned_space, is_pinned_space_member) {
  return is_agent_run ? false : email_in_allowlist ? true : has_pinned_space && is_pinned_space_member;
}
function _M0FP27xmatrix4core33space__member__creation__decision(is_machine_owner, role_code, by_agent, policy_admins_only) {
  return !is_machine_owner ? 1 : !policy_admins_only ? 0 : by_agent ? 2 : role_code < 3 ? 2 : 0;
}
function _M0FP27xmatrix4core33personal__space__create__decision(is_agent_run, existing_space_count) {
  return is_agent_run ? 0 : existing_space_count > 0 ? 1 : 2;
}
function _M0FP27xmatrix4core35run__attribution__identity__matches(has_principal, agent_match, run_match, exec_key_match, instance_match) {
  return !has_principal || agent_match && (run_match && (exec_key_match && instance_match));
}
function _M0FP27xmatrix4core30read__through__sequence__valid(has_value, is_safe_int, seq) {
  return !has_value || is_safe_int && BigInt.asIntN(64, seq) >= BigInt.asIntN(64, 0n);
}
function _M0FP27xmatrix4core26content__revision__advance(prev_rev, mutation_kind) {
  return mutation_kind <= 1 ? prev_rev : BigInt.asUintN(64, prev_rev + 1n);
}
function _M0FP27xmatrix4core25history__plan__compaction(total_len, has_older, max_messages, is_pinned) {
  return is_pinned || total_len <= max_messages ? new _M0TP27xmatrix4core21HistoryCompactionPlan(0, total_len, has_older) : new _M0TP27xmatrix4core21HistoryCompactionPlan(total_len - max_messages | 0, max_messages, true);
}
function _M0FP27xmatrix4core31history__should__retain__window(is_pinned, msg_count, now, cached_at, max_age_ms) {
  return is_pinned || msg_count > 0 && BigInt.asIntN(64, BigInt.asUintN(64, now - cached_at)) <= BigInt.asIntN(64, max_age_ms);
}
function _M0FP27xmatrix4core25history__can__apply__edit(held_recalled, edit_ts_valid, edit_ts, held_edit_ts_valid, held_edit_ts) {
  return held_recalled || !edit_ts_valid ? false : !(held_edit_ts_valid && BigInt.asIntN(64, held_edit_ts) > BigInt.asIntN(64, edit_ts));
}
function _M0FP27xmatrix4core30history__merge__recall__winner(held_recalled, incoming_recalled) {
  return incoming_recalled ? 1 : held_recalled ? 2 : 0;
}
function _M0FP27xmatrix4core28history__resolve__has__older(has_explicit, explicit_has_older, has_held, held_has_older, has_first_sequence, first_sequence) {
  return has_explicit ? explicit_has_older : has_held ? held_has_older : !(has_first_sequence && first_sequence <= 1);
}
function _M0FP27xmatrix4core19gh__pr__is__settled(state) {
  return state >= 4;
}
function _M0FP27xmatrix4core32gh__pr__next__state__ci__running(prior) {
  return prior >= 4 ? prior : 1;
}
function _M0FP27xmatrix4core32gh__pr__next__state__ci__settled(prior, failed) {
  return prior >= 4 ? prior : failed ? 2 : 3;
}
function _M0FP27xmatrix4core27gh__pr__next__state__closed(prior, merged) {
  return prior === 6 ? 6 : merged ? 4 : 5;
}
function _M0FP27xmatrix4core25gh__pr__ci__should__alert(failed, same_sha) {
  return failed && !same_sha;
}
function _M0FP27xmatrix4core24gh__pr__ci__is__terminal(failed, same_sha) {
  return !failed || !same_sha;
}
function _M0FP27xmatrix4core33gh__pr__effective__pending__count(pr_state, raw_pending) {
  return pr_state >= 4 ? 0 : raw_pending;
}
function _M0FP27xmatrix4core32gh__pr__effective__review__state(pr_state, prior_review, pending_count, explicit_review) {
  return pr_state >= 4 ? prior_review : pending_count > 0 ? 3 : explicit_review > 0 ? explicit_review : prior_review === 3 ? 1 : prior_review;
}
function _M0FP27xmatrix4core26gh__workflow__group__state(active_count, running_count, failed_count, passed_count) {
  return active_count === 0 ? 3 : running_count > 0 ? 0 : failed_count > 0 ? 2 : passed_count > 0 ? 1 : 3;
}
function _M0FP27xmatrix4core27gh__workflow__should__alert(is_failed, same_key) {
  return is_failed && !same_key;
}
function _M0FP27xmatrix4core26gh__workflow__is__terminal(status, same_key) {
  return status === 1 || status === 3 ? true : status === 2 ? !same_key : false;
}
function _M0FP27xmatrix4core25free__allowance__snapshot(stored_period_ym, current_period_ym, stored_used, monthly_limit) {
  const used = stored_period_ym < current_period_ym ? 0 : stored_used;
  const remaining = used >= monthly_limit ? 0 : monthly_limit - used | 0;
  const exhausted = remaining === 0;
  const warning_level = remaining === 0 ? 2 : (Math.imul(remaining, 5) | 0) <= monthly_limit ? 1 : 0;
  return new _M0TP27xmatrix4core21FreeAllowanceSnapshot(used, remaining, exhausted, warning_level);
}
function _M0FP27xmatrix4core31free__usage__attribution__split(account_used, space_itemized_used) {
  const other_spaces_used = space_itemized_used <= account_used ? account_used - space_itemized_used | 0 : 0;
  return new _M0TP27xmatrix4core20FreeUsageAttribution(space_itemized_used, other_spaces_used);
}
function _M0FP27xmatrix4core25eval__trace__monoid__fold(a_duration_ms, a_actions, a_turns, a_added, a_removed, b_duration_ms, b_actions, b_turns, b_added, b_removed) {
  const d1 = BigInt.asIntN(64, a_duration_ms) < BigInt.asIntN(64, 0n) ? 0n : BigInt.asIntN(64, a_duration_ms) > BigInt.asIntN(64, 86400000000n) ? 86400000000n : a_duration_ms;
  const d2 = BigInt.asIntN(64, b_duration_ms) < BigInt.asIntN(64, 0n) ? 0n : BigInt.asIntN(64, b_duration_ms) > BigInt.asIntN(64, 86400000000n) ? 86400000000n : b_duration_ms;
  const c1 = a_actions < 0 ? 0 : a_actions > 1000000000 ? 1000000000 : a_actions;
  const c2 = b_actions < 0 ? 0 : b_actions > 1000000000 ? 1000000000 : b_actions;
  const t1 = a_turns < 0 ? 0 : a_turns > 1000000000 ? 1000000000 : a_turns;
  const t2 = b_turns < 0 ? 0 : b_turns > 1000000000 ? 1000000000 : b_turns;
  const add1 = a_added < 0 ? 0 : a_added > 1000000000 ? 1000000000 : a_added;
  const add2 = b_added < 0 ? 0 : b_added > 1000000000 ? 1000000000 : b_added;
  const rem1 = a_removed < 0 ? 0 : a_removed > 1000000000 ? 1000000000 : a_removed;
  const rem2 = b_removed < 0 ? 0 : b_removed > 1000000000 ? 1000000000 : b_removed;
  const _p = BigInt.asUintN(64, 86400000000n - d1);
  const _tmp = BigInt.asIntN(64, d2) > BigInt.asIntN(64, _p) ? 86400000000n : BigInt.asUintN(64, d1 + d2);
  const _p$2 = 1000000000 - c1 | 0;
  const _tmp$2 = c2 > _p$2 ? 1000000000 : c1 + c2 | 0;
  const _p$3 = 1000000000 - t1 | 0;
  const _tmp$3 = t2 > _p$3 ? 1000000000 : t1 + t2 | 0;
  const _p$4 = 1000000000 - add1 | 0;
  const _tmp$4 = add2 > _p$4 ? 1000000000 : add1 + add2 | 0;
  const _p$5 = 1000000000 - rem1 | 0;
  return new _M0TP27xmatrix4core16EvalTraceMetrics(_tmp, _tmp$2, _tmp$3, _tmp$4, rem2 > _p$5 ? 1000000000 : rem1 + rem2 | 0);
}
function _M0FP27xmatrix4core25eval__trace__attach__slot(has_explicit_subject, has_next_same_actor, has_next_fact, has_prev_same_actor, has_prev_fact) {
  return has_explicit_subject ? 1 : has_next_same_actor ? 2 : has_next_fact ? 3 : has_prev_same_actor ? 4 : has_prev_fact ? 5 : 0;
}
function _M0FP27xmatrix4core26eval__trace__surface__mode(is_running, has_active_cursor_for_actor, has_subject_block) {
  return is_running && has_active_cursor_for_actor ? 0 : has_subject_block ? 1 : 2;
}
function _M0FP27xmatrix4core20draft__clamp__cursor(cursor, text_len) {
  return cursor < 0 ? 0 : cursor > text_len ? text_len : cursor;
}
function _M0FP27xmatrix4core24draft__plan__send__split(draft_len, cursor, has_snapshot, snapshot_len, is_prefix) {
  const clamped = cursor < 0 ? 0 : cursor > draft_len ? draft_len : cursor;
  if (!has_snapshot) {
    return _M0FP27xmatrix4core24draft__plan__send__splitN6recordS1202;
  } else {
    if (is_prefix) {
      const rem_len = draft_len - snapshot_len | 0;
      const rem_cursor = clamped > snapshot_len ? clamped - snapshot_len | 0 : 0;
      return new _M0TP27xmatrix4core18DraftSendSplitPlan(snapshot_len, rem_len, rem_cursor);
    } else {
      return new _M0TP27xmatrix4core18DraftSendSplitPlan(0, draft_len, clamped);
    }
  }
}
function _M0FP27xmatrix4core39draft__should__clear__reply__on__recall(has_reply_target, same_message_id) {
  return has_reply_target && same_message_id;
}
function _M0FP27xmatrix4core37draft__normalize__write__target__mode(has_reply_target, mode_code) {
  return !has_reply_target ? 0 : mode_code === 1 || mode_code === 2 ? mode_code : 0;
}
function _M0FP27xmatrix4core30plan__document__work__delivery(surface, actor_kind, is_crystallize, is_lifecycle_control, has_broadcast, has_exact_target, has_new_summon, has_explicit_source_flows, is_source_flow, cross_source_restricted) {
  const is_page = surface >= 3;
  const is_comment = surface === 2 || surface === 4;
  const live_audience = is_lifecycle_control ? 0 : is_crystallize ? (has_exact_target ? 1 : 0) : has_broadcast ? 2 : has_exact_target ? 1 : has_new_summon || actor_kind === 1 ? 0 : !is_page ? 2 : has_explicit_source_flows ? (is_source_flow ? 2 : 0) : 2;
  const resting_audience = is_lifecycle_control ? 0 : is_crystallize ? (has_exact_target ? 1 : 0) : is_page && actor_kind === 1 ? 0 : has_broadcast ? 2 : has_exact_target ? 1 : has_new_summon || actor_kind === 1 ? 0 : !is_page ? 2 : has_explicit_source_flows ? (is_source_flow ? 2 : 0) : 0;
  const persist_inbox = is_comment ? live_audience > 0 || resting_audience > 0 : false;
  const dispatch_summons = !has_new_summon || is_lifecycle_control ? false : actor_kind === 0 || is_crystallize;
  const notify_humans = actor_kind === 2 ? false : surface === 0 || (surface === 2 || surface === 4);
  return new _M0TP27xmatrix4core24DocumentWorkDeliveryPlan(live_audience, resting_audience, is_page, persist_inbox, dispatch_summons, cross_source_restricted, notify_humans);
}
function _M0FP27xmatrix4core35decide__targeted__delivery__outcome(receipt_verified, live_confirmed, resting_attempted, resting_woken, allow_fresh_fallback) {
  return !receipt_verified ? _M0FP27xmatrix4core35decide__targeted__delivery__outcomeN6recordS1232 : live_confirmed ? _M0FP27xmatrix4core35decide__targeted__delivery__outcomeN6recordS1233 : !resting_attempted ? _M0FP27xmatrix4core35decide__targeted__delivery__outcomeN6recordS1234 : resting_woken ? _M0FP27xmatrix4core35decide__targeted__delivery__outcomeN6recordS1235 : allow_fresh_fallback ? _M0FP27xmatrix4core35decide__targeted__delivery__outcomeN6recordS1236 : _M0FP27xmatrix4core35decide__targeted__delivery__outcomeN6recordS1237;
}
function _M0FP27xmatrix4core33resolve__mention__address__policy(is_operational, has_ordinal, exact_instance_exists, same_name_count, has_message_scoped_target, is_bare_capability) {
  return !is_operational ? _M0FP27xmatrix4core33resolve__mention__address__policyN6recordS1243 : has_ordinal ? (exact_instance_exists ? _M0FP27xmatrix4core33resolve__mention__address__policyN6recordS1244 : has_message_scoped_target ? _M0FP27xmatrix4core33resolve__mention__address__policyN6recordS1245 : same_name_count === 1 ? _M0FP27xmatrix4core33resolve__mention__address__policyN6recordS1246 : _M0FP27xmatrix4core33resolve__mention__address__policyN6recordS1247) : has_message_scoped_target ? _M0FP27xmatrix4core33resolve__mention__address__policyN6recordS1248 : same_name_count === 1 ? _M0FP27xmatrix4core33resolve__mention__address__policyN6recordS1249 : is_bare_capability ? _M0FP27xmatrix4core33resolve__mention__address__policyN6recordS1250 : _M0FP27xmatrix4core33resolve__mention__address__policyN6recordS1251;
}
function _M0FP27xmatrix4core21document__flush__plan(stale, covered_edit, edit_only, append_only, edits, tail, same_tail) {
  return stale ? (edit_only && (!append_only && covered_edit) ? 1 : append_only && (!edit_only && (tail && same_tail)) ? 3 : 0) : tail && !edit_only ? (edits && !append_only ? 4 : 3) : append_only ? 0 : edits ? 2 : 1;
}
function _M0FP27xmatrix4core32device__waiting__request__status(session_exists, expired, code_matches, is_pending) {
  return !session_exists ? 404 : expired ? 404 : !code_matches ? 404 : !is_pending ? 409 : 200;
}
function _M0FP27xmatrix4core29device__approve__gate__status(session_exists, expired, code_matches, owner_matches, other_user_approved) {
  return !session_exists ? 404 : expired ? 410 : !code_matches ? 403 : !owner_matches ? 404 : other_user_approved ? 409 : 200;
}
function _M0FP27xmatrix4core29setup__intent__attach__status(intent_exists, has_pending_terminal) {
  return !intent_exists ? 404 : has_pending_terminal ? 409 : 200;
}
function _M0FP27xmatrix4core26setup__intent__phase__code(has_machine, daemon_found, has_terminal, terminal_approved) {
  return has_machine ? (daemon_found ? 3 : 2) : !has_terminal ? 0 : terminal_approved ? 2 : 1;
}
function _M0FP27xmatrix4core27page__publish__gate__status(is_admin_or_owner, page_exists, requested_publish, open_to_every_member) {
  return !is_admin_or_owner ? 403 : !page_exists ? 404 : requested_publish ? (open_to_every_member ? 200 : 409) : 200;
}
function _M0FP27xmatrix4core34workspace__launch__target__allowed(is_xmatrix_owned_dir) {
  return !is_xmatrix_owned_dir;
}
function _M0FP27xmatrix4core28desktop__updater__init__step(init_phase, event, checks_enabled, is_quitting, current_status) {
  return event === 0 ? (init_phase === 0 ? (!checks_enabled ? _M0FP27xmatrix4core28desktop__updater__init__stepN6recordS1285 : is_quitting ? new _M0TP27xmatrix4core22DesktopUpdaterInitStep(0, false, false, current_status, false) : new _M0TP27xmatrix4core22DesktopUpdaterInitStep(1, true, false, current_status, false)) : init_phase === 1 ? new _M0TP27xmatrix4core22DesktopUpdaterInitStep(1, false, true, current_status, false) : new _M0TP27xmatrix4core22DesktopUpdaterInitStep(init_phase, false, false, current_status, false)) : event === 1 ? (is_quitting ? new _M0TP27xmatrix4core22DesktopUpdaterInitStep(0, false, false, current_status, false) : new _M0TP27xmatrix4core22DesktopUpdaterInitStep(2, false, false, current_status, current_status === 0)) : new _M0TP27xmatrix4core22DesktopUpdaterInitStep(0, false, false, current_status, false);
}
function _M0FP27xmatrix4core34desktop__updater__check__admission(checks_enabled, current_status, checking_in_flight, manual_check) {
  const decision = !checks_enabled ? 1 : current_status === 4 ? 2 : current_status === 3 ? 3 : current_status === 2 ? 4 : checking_in_flight ? 5 : 0;
  return new _M0TP27xmatrix4core28DesktopUpdaterCheckAdmission(decision, manual_check && decision !== 0, decision === 0 || decision === 5);
}
function _M0FP27xmatrix4core29desktop__updater__event__step(event, manual_check, manual_download, current_status) {
  return event === 0 ? new _M0TP27xmatrix4core23DesktopUpdaterEventStep(3, false, manual_check, false, manual_check) : event === 1 ? new _M0TP27xmatrix4core23DesktopUpdaterEventStep(6, false, false, false, manual_check) : event === 2 ? new _M0TP27xmatrix4core23DesktopUpdaterEventStep(4, false, manual_download, false, manual_download) : event === 3 ? new _M0TP27xmatrix4core23DesktopUpdaterEventStep(7, false, false, manual_check || (manual_download || current_status === 5), false) : new _M0TP27xmatrix4core23DesktopUpdaterEventStep(current_status === 4 ? 5 : current_status, manual_check, manual_download, false, false);
}
function _M0FP27xmatrix4core30default__model__catalog__index(explicit_default_idx, param_model_idx, catalog_len, allow_param_fallback) {
  return explicit_default_idx >= 0 ? explicit_default_idx : allow_param_fallback && param_model_idx >= 0 ? param_model_idx : -1;
}
function _M0FP27xmatrix4core32default__model__backfill__source(has_explicit_tag, use_runtime_default, has_written_model, supports_native_model, has_authoritative_default, catalog_len, has_param_model) {
  return has_explicit_tag ? 0 : has_written_model ? 1 : !use_runtime_default || !supports_native_model ? 0 : has_authoritative_default ? 2 : catalog_len <= 1 && has_param_model ? 3 : 0;
}
function _M0FP27xmatrix4core22daemon__spawn__outcome(spawn_ok, recoverable_failure, run_stopping, run_terminal) {
  const run_status = run_terminal ? 0 : spawn_ok ? (run_stopping ? 0 : 1) : recoverable_failure ? 0 : 2;
  const launch_state = spawn_ok ? 0 : recoverable_failure ? 1 : 2;
  return new _M0TP27xmatrix4core18DaemonSpawnOutcome(run_status, launch_state);
}
function _M0FP27xmatrix4core25instance__deletion__fence(is_deleted, has_stop_failure) {
  return new _M0TP27xmatrix4core21InstanceDeletionFence(!is_deleted, !is_deleted, has_stop_failure);
}
function _M0FP27xmatrix4core27reborn__reuse__session__key(is_deleted, has_prior_session_key, continuity_compatible) {
  return !is_deleted && (has_prior_session_key && continuity_compatible);
}
function _M0FP27xmatrix4core30cursor__is__offscreen__notable(verb) {
  return verb !== 0;
}
function _M0FP27xmatrix4core27cursor__offscreen__priority(waiting_on_viewer, verb, active) {
  return waiting_on_viewer ? 5 : verb === 4 || verb === 5 ? 4 : verb === 2 || verb === 3 ? 3 : active ? 2 : 1;
}
function _M0FP27xmatrix4core24cursor__viewport__bucket(top, bottom, vp_top, vp_bottom) {
  return bottom < vp_top ? 0 : top > vp_bottom ? 2 : top < (vp_top - 2 | 0) && bottom > (vp_top + 4 | 0) ? 3 : 1;
}
function _M0FP27xmatrix4core25cursor__ink__span__bounds(cur_len, prefix, suffix) {
  const span_start = prefix >= 4 ? prefix : 0;
  const span_end = suffix >= 4 && (cur_len - suffix | 0) >= span_start ? cur_len - suffix | 0 : cur_len;
  return new _M0TP27xmatrix4core7InkSpan(span_start, span_end);
}
function _M0FP27xmatrix4core24cursor__clamp__anchor__x(desired, width, avail_width) {
  const max_x = avail_width > width ? avail_width - width | 0 : 0;
  return desired < 0 ? 0 : desired > max_x ? max_x : desired;
}
function _M0FP27xmatrix4core23cursor__intersect__span(outer_left, outer_right, inner_left, inner_right, inset) {
  const inner_start = inner_left + inset | 0;
  const inner_end = inner_right - inset | 0;
  const left = inner_start > outer_left ? inner_start : outer_left;
  const raw_right = inner_end < outer_right ? inner_end : outer_right;
  return raw_right > left ? new _M0TP27xmatrix4core20CursorHorizontalSpan(left, raw_right, raw_right - left | 0) : new _M0TP27xmatrix4core20CursorHorizontalSpan(left, left, 0);
}
function _M0FP27xmatrix4core24cursor__row__flag__limit(avail_width, count, gap) {
  const total_gap = Math.imul(gap, count - 1 | 0) | 0;
  return total_gap >= avail_width ? 0 : (avail_width - total_gap | 0) / count | 0;
}
function _M0FP27xmatrix4core30cursor__agent__placement__slot(is_online, is_active, has_target_page, has_comment_host, has_resolved_host_block, is_unloaded_older_block, has_last_host_block) {
  return !is_online ? 0 : is_active && has_target_page ? 1 : has_comment_host ? 2 : has_resolved_host_block ? 3 : is_unloaded_older_block ? 4 : has_last_host_block ? 5 : 6;
}
function _M0FP27xmatrix4core31cursor__fallback__block__choice(has_last_authored, last_authored_idx, has_active_msg, active_msg_idx, has_last_host) {
  return has_last_authored && has_active_msg ? (last_authored_idx >= active_msg_idx ? 1 : 2) : has_last_authored ? 1 : has_active_msg ? 2 : has_last_host ? 3 : 0;
}
function _M0FP27xmatrix4core29comment__ast__run__map__range(raw_start, raw_end, run_raw_start, run_raw_end, run_rendered_start, run_rendered_end) {
  const text_len = BigInt.asUintN(64, run_rendered_end - run_rendered_start);
  const raw_len = BigInt.asUintN(64, run_raw_end - run_raw_start);
  if (BigInt.asIntN(64, raw_end) <= BigInt.asIntN(64, raw_start) || (BigInt.asIntN(64, text_len) <= BigInt.asIntN(64, 0n) || (BigInt.asIntN(64, raw_len) <= BigInt.asIntN(64, 0n) || (BigInt.asIntN(64, run_raw_end) <= BigInt.asIntN(64, raw_start) || BigInt.asIntN(64, run_raw_start) >= BigInt.asIntN(64, raw_end))))) {
    return _M0FP27xmatrix4core29comment__ast__run__map__rangeN6recordS1364;
  } else {
    const overlap_start = BigInt.asIntN(64, raw_start) > BigInt.asIntN(64, run_raw_start) ? raw_start : run_raw_start;
    const overlap_end = BigInt.asIntN(64, raw_end) < BigInt.asIntN(64, run_raw_end) ? raw_end : run_raw_end;
    const raw_local_start = BigInt.asUintN(64, overlap_start - run_raw_start);
    const raw_local_end = BigInt.asUintN(64, overlap_end - run_raw_start);
    let unclamped_start;
    if (BigInt.asIntN(64, overlap_start) <= BigInt.asIntN(64, run_raw_start)) {
      unclamped_start = 0n;
    } else {
      if (BigInt.asUintN(64, raw_len) === BigInt.asUintN(64, text_len)) {
        unclamped_start = raw_local_start;
      } else {
        if (raw_len === 0n) {
          $panic();
        }
        unclamped_start = BigInt.asUintN(64, BigInt.asIntN(64, BigInt.asUintN(64, raw_local_start * text_len)) / BigInt.asIntN(64, raw_len));
      }
    }
    const local_start = BigInt.asIntN(64, unclamped_start) < BigInt.asIntN(64, 0n) ? 0n : BigInt.asIntN(64, unclamped_start) >= BigInt.asIntN(64, text_len) ? BigInt.asUintN(64, text_len - 1n) : unclamped_start;
    let unclamped_end;
    if (BigInt.asIntN(64, overlap_end) >= BigInt.asIntN(64, run_raw_end)) {
      unclamped_end = text_len;
    } else {
      if (BigInt.asUintN(64, raw_len) === BigInt.asUintN(64, text_len)) {
        unclamped_end = raw_local_end;
      } else {
        if (raw_len === 0n) {
          $panic();
        }
        unclamped_end = BigInt.asUintN(64, BigInt.asIntN(64, BigInt.asUintN(64, BigInt.asUintN(64, BigInt.asUintN(64, raw_local_end * text_len) + raw_len) - 1n)) / BigInt.asIntN(64, raw_len));
      }
    }
    const local_end = BigInt.asIntN(64, unclamped_end) <= BigInt.asIntN(64, local_start) ? BigInt.asUintN(64, local_start + 1n) : BigInt.asIntN(64, unclamped_end) > BigInt.asIntN(64, text_len) ? text_len : unclamped_end;
    return new _M0TP27xmatrix4core17CommentMappedSpan(true, BigInt.asUintN(64, run_rendered_start + local_start), BigInt.asUintN(64, run_rendered_start + local_end));
  }
}
function _M0FP27xmatrix4core34comment__pick__nearest__occurrence(target_start, best_start, candidate_start) {
  const dist_best = best_start >= target_start ? best_start - target_start | 0 : target_start - best_start | 0;
  const dist_cand = candidate_start >= target_start ? candidate_start - target_start | 0 : target_start - candidate_start | 0;
  return dist_cand < dist_best ? true : dist_cand === dist_best && candidate_start < best_start;
}
function _M0FP27xmatrix4core34comment__slot__placement__decision(has_inline_range, from_pos, to_pos, in_textblock, textblock_after, doc_end) {
  return has_inline_range && (in_textblock && (from_pos < to_pos && to_pos <= doc_end)) ? new _M0TP27xmatrix4core20CommentSlotPlacement(1, textblock_after, from_pos, to_pos) : new _M0TP27xmatrix4core20CommentSlotPlacement(2, doc_end, 0, 0);
}
function _M0FP27xmatrix4core25page__comment__transition(current_status, action, can_edit, has_ai_target, already_promoted) {
  return action === 0 ? new _M0TP27xmatrix4core21PageCommentTransition(true, current_status, false, false, current_status === 2) : action === 1 ? new _M0TP27xmatrix4core21PageCommentTransition(true, current_status, !already_promoted, false, current_status === 2) : !can_edit ? new _M0TP27xmatrix4core21PageCommentTransition(false, current_status, false, false, current_status === 2) : action === 2 ? (current_status === 1 ? _M0FP27xmatrix4core25page__comment__transitionN6recordS1394 : current_status === 2 ? _M0FP27xmatrix4core25page__comment__transitionN6recordS1395 : has_ai_target ? _M0FP27xmatrix4core25page__comment__transitionN6recordS1396 : _M0FP27xmatrix4core25page__comment__transitionN6recordS1397) : action === 3 ? _M0FP27xmatrix4core25page__comment__transitionN6recordS1398 : _M0FP27xmatrix4core25page__comment__transitionN6recordS1399;
}
function _M0FP27xmatrix4core32selection__toolbar__capabilities(has_non_empty_selection, has_focus, is_composing, has_active_draft, code_context, can_edit, can_comment, quote_len) {
  const active = has_non_empty_selection && (has_focus && (!is_composing && !has_active_draft));
  const formatting = active && (can_edit && code_context !== 2);
  const comment = active && (can_comment && quote_len > 0);
  return new _M0TP27xmatrix4core28SelectionToolbarCapabilities(formatting || comment, formatting, comment, formatting || comment);
}
function _M0FP27xmatrix4core34read__selection__trigger__decision(enabled, in_excluded_node, same_host, quote_len, has_rect, has_passage_attrs, raw_passage_start, raw_passage_end) {
  return !enabled || (in_excluded_node || (!same_host || (!has_rect || (quote_len < 1 || quote_len > 400)))) ? _M0FP27xmatrix4core34read__selection__trigger__decisionN6recordS1416 : has_passage_attrs && (raw_passage_start >= 0 && raw_passage_end > raw_passage_start) ? new _M0TP27xmatrix4core28ReadSelectionTriggerDecision(true, true, raw_passage_start, raw_passage_end) : _M0FP27xmatrix4core34read__selection__trigger__decisionN6recordS1417;
}
function _M0FP27xmatrix4core35selection__bar__vertical__placement(selection_top_viewport, selection_top_local, selection_bottom_local, clearance_px, gap_px) {
  return selection_top_viewport < clearance_px ? new _M0TP27xmatrix4core29SelectionBarVerticalPlacement(true, selection_bottom_local + gap_px | 0) : new _M0TP27xmatrix4core29SelectionBarVerticalPlacement(false, selection_top_local - gap_px | 0);
}
function _M0FP27xmatrix4core30resolve__comment__anchor__span(passage_match_count, fallback_match_count, raw_occurrence) {
  if (passage_match_count > 0) {
    const idx = raw_occurrence < passage_match_count ? raw_occurrence : passage_match_count - 1 | 0;
    return new _M0TP27xmatrix4core23CommentAnchorSpanChoice(1, idx);
  } else {
    if (fallback_match_count > 0) {
      const idx = raw_occurrence < fallback_match_count ? raw_occurrence : fallback_match_count - 1 | 0;
      return new _M0TP27xmatrix4core23CommentAnchorSpanChoice(2, idx);
    } else {
      return _M0FP27xmatrix4core30resolve__comment__anchor__spanN6recordS1431;
    }
  }
}
function _M0FP27xmatrix4core32comment__inline__code__raw__span(elem_raw_start, elem_raw_end, delimiter_len) {
  return elem_raw_end <= elem_raw_start ? new _M0TP27xmatrix4core17InlineCodeRawSpan(false, elem_raw_start, elem_raw_start) : ((elem_raw_start + delimiter_len | 0) + delimiter_len | 0) < elem_raw_end ? new _M0TP27xmatrix4core17InlineCodeRawSpan(true, elem_raw_start + delimiter_len | 0, elem_raw_end - delimiter_len | 0) : new _M0TP27xmatrix4core17InlineCodeRawSpan(true, elem_raw_start, elem_raw_end);
}
function _M0FP27xmatrix4core30comment__block__slot__decision(anchor_raw_start, anchor_raw_end, block_has_highlighted_span, block_has_pos, block_raw_start, block_raw_end) {
  return block_has_highlighted_span ? _M0FP27xmatrix4core30comment__block__slot__decisionN6recordS1440 : block_has_pos && (anchor_raw_start < anchor_raw_end && (block_raw_start < block_raw_end && (anchor_raw_start < block_raw_end && anchor_raw_end > block_raw_start))) ? _M0FP27xmatrix4core30comment__block__slot__decisionN6recordS1441 : _M0FP27xmatrix4core30comment__block__slot__decisionN6recordS1442;
}
function _M0FP27xmatrix4core36comment__timeline__hosting__decision(is_recalled, has_stable_id, has_server_message_id, is_comment_root, is_resolved, has_target_anchor, is_hosted_reply) {
  return is_recalled || !has_stable_id ? new _M0TP27xmatrix4core30CommentTimelineHostingDecision(false, false, false, has_server_message_id) : is_comment_root ? (is_resolved ? new _M0TP27xmatrix4core30CommentTimelineHostingDecision(false, true, false, has_server_message_id) : has_target_anchor ? new _M0TP27xmatrix4core30CommentTimelineHostingDecision(true, true, false, has_server_message_id) : new _M0TP27xmatrix4core30CommentTimelineHostingDecision(false, false, true, has_server_message_id)) : is_hosted_reply ? new _M0TP27xmatrix4core30CommentTimelineHostingDecision(false, true, false, has_server_message_id) : new _M0TP27xmatrix4core30CommentTimelineHostingDecision(false, false, false, has_server_message_id);
}
function _M0FP27xmatrix4core36comment__composer__handoff__decision(has_active_composer, composer_matches_row, has_pending_client_id, optimistic_thread_present, can_edit, can_reply, has_server_message_id) {
  const settled = has_active_composer && (has_pending_client_id && optimistic_thread_present);
  const show_draft = has_active_composer && (composer_matches_row && !settled);
  return new _M0TP27xmatrix4core30CommentComposerHandoffDecision(show_draft, settled, can_edit, can_edit && can_reply, can_edit && has_server_message_id, can_edit && (can_reply && has_server_message_id));
}
function _M0FP27xmatrix4core27comment__mount__key__source(has_client_id, has_item_id, has_server_message_id) {
  return has_client_id ? 1 : has_item_id ? 2 : has_server_message_id ? 3 : 0;
}
function _M0FP27xmatrix4core26comment__reply__order__cmp(a_has_seq, a_seq, a_has_time, a_time_ms, b_has_seq, b_seq, b_has_time, b_time_ms, id_cmp) {
  return a_has_seq && !b_has_seq ? -1 : !a_has_seq && b_has_seq ? 1 : a_has_seq && BigInt.asIntN(64, a_seq) < BigInt.asIntN(64, b_seq) ? -1 : a_has_seq && BigInt.asIntN(64, a_seq) > BigInt.asIntN(64, b_seq) ? 1 : a_has_time && !b_has_time ? -1 : !a_has_time && b_has_time ? 1 : a_has_time && BigInt.asIntN(64, a_time_ms) < BigInt.asIntN(64, b_time_ms) ? -1 : a_has_time && BigInt.asIntN(64, a_time_ms) > BigInt.asIntN(64, b_time_ms) ? 1 : id_cmp;
}
function _M0FP27xmatrix4core35comment__reply__placement__decision(root_has_parent, confirmed_reply_count) {
  return confirmed_reply_count > 0 ? _M0FP27xmatrix4core35comment__reply__placement__decisionN6recordS1477 : !root_has_parent ? _M0FP27xmatrix4core35comment__reply__placement__decisionN6recordS1478 : _M0FP27xmatrix4core35comment__reply__placement__decisionN6recordS1479;
}
function _M0FP27xmatrix4core34comment__inline__anchor__alignment(has_anchor, anchor_left, anchor_right, container_width, card_width, pointer_inset) {
  if (!has_anchor || (anchor_right <= anchor_left || (container_width <= 0 || card_width <= 0))) {
    return _M0FP27xmatrix4core34comment__inline__anchor__alignmentN6recordS1482;
  } else {
    const eff_card = card_width > container_width ? container_width : card_width;
    const max_left = container_width - eff_card | 0;
    const clamped_anchor_left = anchor_left < 0 ? 0 : anchor_left > container_width ? container_width : anchor_left;
    const clamped_anchor_right = anchor_right < clamped_anchor_left ? clamped_anchor_left : anchor_right > container_width ? container_width : anchor_right;
    const card_left = clamped_anchor_left > max_left ? max_left : clamped_anchor_left;
    if (eff_card < (Math.imul(pointer_inset, 2) | 0)) {
      return new _M0TP27xmatrix4core28CommentInlineAnchorAlignment(card_left, 0, false);
    } else {
      const anchor_center = (clamped_anchor_left + clamped_anchor_right | 0) / 2 | 0;
      const raw_pointer = anchor_center - card_left | 0;
      const max_pointer = eff_card - pointer_inset | 0;
      const pointer_left = raw_pointer < pointer_inset ? pointer_inset : raw_pointer > max_pointer ? max_pointer : raw_pointer;
      return new _M0TP27xmatrix4core28CommentInlineAnchorAlignment(card_left, pointer_left, true);
    }
  }
}
function _M0FP27xmatrix4core32comment__visual__line__slot__pos(can_split_block, anchor_end_pos, line_end_pos, block_end_pos, block_after_pos) {
  return can_split_block && (line_end_pos >= anchor_end_pos && line_end_pos < block_end_pos) ? new _M0TP27xmatrix4core21CommentVisualLineSlot(true, line_end_pos) : new _M0TP27xmatrix4core21CommentVisualLineSlot(false, block_after_pos);
}
function _M0FP27xmatrix4core30comment__host__ownership__step(best_tier, best_index, cand_has_highlight, cand_has_raw_overlap, cand_index) {
  const cand_tier = cand_has_highlight ? 2 : cand_has_raw_overlap ? 1 : 0;
  return cand_tier > best_tier || cand_tier > 0 && (cand_tier === best_tier && cand_index >= best_index) ? new _M0TP27xmatrix4core20CommentHostOwnership(cand_tier, cand_index) : new _M0TP27xmatrix4core20CommentHostOwnership(best_tier, best_index);
}
function _M0FP27xmatrix4core30comment__visual__line__compare(ref_top, ref_bottom, cand_top, cand_bottom, edge_tolerance) {
  const ref_h = ref_bottom - ref_top | 0;
  const cand_h = cand_bottom - cand_top | 0;
  const min_h = ref_h < cand_h ? ref_h : cand_h;
  const ref_mid2 = ref_top + ref_bottom | 0;
  const cand_mid2 = cand_top + cand_bottom | 0;
  const scaled_sep = (Math.imul(min_h, 6) | 0) / 5 | 0;
  const min_sep2 = scaled_sep > 12 ? scaled_sep : 12;
  return cand_mid2 > ref_mid2 && (cand_top >= (ref_bottom - edge_tolerance | 0) && cand_bottom > ref_bottom || (Math.imul(cand_top, 2) | 0) >= ref_mid2 && (cand_mid2 - ref_mid2 | 0) > min_sep2) ? 1 : ref_mid2 > cand_mid2 && (ref_top >= (cand_bottom - edge_tolerance | 0) && ref_bottom > cand_bottom || (Math.imul(ref_top, 2) | 0) >= cand_mid2 && (ref_mid2 - cand_mid2 | 0) > min_sep2) ? -1 : 0;
}
function _M0FP27xmatrix4core32comment__thread__visible__window(total_entries, max_collapsed, expanded) {
  if (expanded || total_entries <= max_collapsed) {
    return new _M0TP27xmatrix4core19CommentThreadWindow(0, total_entries, 0);
  } else {
    const hidden = total_entries - max_collapsed | 0;
    return new _M0TP27xmatrix4core19CommentThreadWindow(hidden, max_collapsed, hidden);
  }
}
function _M0FP27xmatrix4core32comment__crystallize__transition(current_status, caller_is_agent, mode, has_peer_resolver, target_is_auto_or_unaddressed, has_target_channel) {
  return current_status === 1 ? _M0FP27xmatrix4core32comment__crystallize__transitionN6recordS1525 : current_status === 2 ? _M0FP27xmatrix4core32comment__crystallize__transitionN6recordS1526 : mode === 2 ? (caller_is_agent ? _M0FP27xmatrix4core32comment__crystallize__transitionN6recordS1527 : _M0FP27xmatrix4core32comment__crystallize__transitionN6recordS1528) : !has_target_channel ? _M0FP27xmatrix4core32comment__crystallize__transitionN6recordS1529 : mode === 0 ? new _M0TP27xmatrix4core26CommentCrystallizeDecision(true, 0, 1, true, !has_peer_resolver, has_peer_resolver) : new _M0TP27xmatrix4core26CommentCrystallizeDecision(true, 0, 1, true, target_is_auto_or_unaddressed, false);
}
function _M0FP27xmatrix4core32comment__anchor__transform__edit(anchor_start, anchor_end, edit_start, del_len, ins_len, old_len) {
  const edit_end = edit_start + del_len | 0;
  const delta = ins_len - del_len | 0;
  if (edit_end <= anchor_start) {
    return new _M0TP27xmatrix4core28CommentAnchorTransformResult(0, anchor_start + delta | 0, anchor_end + delta | 0);
  } else {
    if (edit_start >= anchor_end) {
      return new _M0TP27xmatrix4core28CommentAnchorTransformResult(0, anchor_start, anchor_end);
    } else {
      if (edit_start >= anchor_start && edit_end <= anchor_end) {
        const next_end = anchor_end + delta | 0;
        return next_end > anchor_start ? new _M0TP27xmatrix4core28CommentAnchorTransformResult(1, anchor_start, next_end) : new _M0TP27xmatrix4core28CommentAnchorTransformResult(2, edit_start, edit_start);
      } else {
        return edit_start <= anchor_start && edit_end >= anchor_end ? (ins_len > 0 ? new _M0TP27xmatrix4core28CommentAnchorTransformResult(1, edit_start, edit_start + ins_len | 0) : new _M0TP27xmatrix4core28CommentAnchorTransformResult(2, edit_start, edit_start)) : edit_start < anchor_start ? new _M0TP27xmatrix4core28CommentAnchorTransformResult(1, edit_start + ins_len | 0, anchor_end + delta | 0) : new _M0TP27xmatrix4core28CommentAnchorTransformResult(1, anchor_start, edit_start);
      }
    }
  }
}
function _M0FP27xmatrix4core30collaborator__slot__transition(in_prev_scope, in_next_scope, has_ordinal, identity_changed, config_changed) {
  return !in_prev_scope && !in_next_scope ? 0 : in_prev_scope && !in_next_scope ? 4 : !in_prev_scope && in_next_scope ? (has_ordinal ? 5 : 1) : identity_changed ? 3 : config_changed ? 2 : 0;
}
function _M0FP27xmatrix4core39collaborator__inline__should__reconcile(is_human_author, has_prev_blocks, has_next_blocks, blocks_equal) {
  return is_human_author && ((has_prev_blocks || has_next_blocks) && !blocks_equal);
}
function _M0FP27xmatrix4core31connector__edit__should__replay(had_prev_connector, has_next_connector) {
  return !had_prev_connector && has_next_connector;
}
function _M0FP27xmatrix4core36collaborator__birthplace__sync__plan(origin, action_kind, action_succeeded, has_birthplace) {
  const rewrite_mode = origin !== 0 || (!action_succeeded || !has_birthplace) ? 0 : action_kind === 2 || action_kind === 3 ? 1 : action_kind === 4 ? 2 : action_kind === 7 ? 3 : 0;
  return new _M0TP27xmatrix4core18BirthplaceSyncPlan(rewrite_mode, false);
}
function _M0FP27xmatrix4core40collaborator__birthplace__edit__dispatch(is_human_author, is_live_born_instance, summon_removed, identity_changed, config_changed, is_newly_added_summon) {
  return !is_human_author ? _M0FP27xmatrix4core40collaborator__birthplace__edit__dispatchN6recordS1561 : is_newly_added_summon ? _M0FP27xmatrix4core40collaborator__birthplace__edit__dispatchN6recordS1562 : !is_live_born_instance ? _M0FP27xmatrix4core40collaborator__birthplace__edit__dispatchN6recordS1563 : summon_removed ? _M0FP27xmatrix4core40collaborator__birthplace__edit__dispatchN6recordS1564 : identity_changed ? _M0FP27xmatrix4core40collaborator__birthplace__edit__dispatchN6recordS1565 : config_changed ? _M0FP27xmatrix4core40collaborator__birthplace__edit__dispatchN6recordS1566 : _M0FP27xmatrix4core40collaborator__birthplace__edit__dispatchN6recordS1567;
}
function _M0FP27xmatrix4core39collaborator__birthplace__stop__outcome(target_found, is_collaborator_fence, has_remaining_declarations) {
  return !target_found ? 0 : is_collaborator_fence && !has_remaining_declarations ? 2 : 1;
}
function _M0FP27xmatrix4core39collaborator__birthplace__target__match(has_exact_ordinal, has_unbound_selection, has_unique_unbound_agent) {
  return has_exact_ordinal ? 1 : has_unbound_selection ? 2 : has_unique_unbound_agent ? 3 : 0;
}
function _M0FP27xmatrix4core21compat__compare__core(a_maj, a_min, a_pat, b_maj, b_min, b_pat) {
  return BigInt.asIntN(64, a_maj) < BigInt.asIntN(64, b_maj) ? -1 : BigInt.asIntN(64, a_maj) > BigInt.asIntN(64, b_maj) ? 1 : BigInt.asIntN(64, a_min) < BigInt.asIntN(64, b_min) ? -1 : BigInt.asIntN(64, a_min) > BigInt.asIntN(64, b_min) ? 1 : BigInt.asIntN(64, a_pat) < BigInt.asIntN(64, b_pat) ? -1 : BigInt.asIntN(64, a_pat) > BigInt.asIntN(64, b_pat) ? 1 : 0;
}
function _M0FP27xmatrix4core37compat__compare__prerelease__presence(a_has_pre, b_has_pre) {
  return !a_has_pre && b_has_pre ? 1 : a_has_pre && !b_has_pre ? -1 : 0;
}
function _M0FP27xmatrix4core21compat__admit__client(identity_valid, protocol_matches, version_cmp_valid, version_cmp) {
  return !identity_valid ? 1 : !protocol_matches ? 2 : !version_cmp_valid || version_cmp < 0 ? 3 : 0;
}
function _M0FP27xmatrix4core26load__stage__linear__bound(min_fixed_us, base_upper_us, queue_wait_us, per_item_us, item_count, per_kib_us, wire_kib, tail_viol_bps) {
  const upper = BigInt.asUintN(64, BigInt.asUintN(64, BigInt.asUintN(64, base_upper_us + queue_wait_us) + BigInt.asUintN(64, per_item_us * item_count)) + BigInt.asUintN(64, per_kib_us * wire_kib));
  return new _M0TP27xmatrix4core14LoadStageBound(min_fixed_us, upper, tail_viol_bps);
}
function _M0FP27xmatrix4core34load__stage__frame0__commit__bound(single_pass_lower_us, single_pass_upper_us, commit_passes, unpooled_portal_row_us, opening_rows, sync_teardown_us, deferred_preempt_us, single_pass_viol_bps) {
  const lower_commits = commit_passes === 1 ? single_pass_lower_us : commit_passes === 2 ? BigInt.asUintN(64, single_pass_lower_us * 2n) : commit_passes === 3 ? BigInt.asUintN(64, single_pass_lower_us * 3n) : BigInt.asUintN(64, single_pass_lower_us * 4n);
  const upper_commits = commit_passes === 1 ? single_pass_upper_us : commit_passes === 2 ? BigInt.asUintN(64, single_pass_upper_us * 2n) : commit_passes === 3 ? BigInt.asUintN(64, single_pass_upper_us * 3n) : BigInt.asUintN(64, single_pass_upper_us * 4n);
  const lower = BigInt.asUintN(64, BigInt.asUintN(64, lower_commits + sync_teardown_us) + deferred_preempt_us);
  const upper = BigInt.asUintN(64, BigInt.asUintN(64, BigInt.asUintN(64, upper_commits + BigInt.asUintN(64, unpooled_portal_row_us * opening_rows)) + sync_teardown_us) + deferred_preempt_us);
  const raw_viol = Math.imul(single_pass_viol_bps, commit_passes) | 0;
  const viol = raw_viol > 10000 ? 10000 : raw_viol;
  return new _M0TP27xmatrix4core14LoadStageBound(lower, upper, viol);
}
function _M0FP27xmatrix4core38load__stage__frame0__row__mount__bound(base_lower_us, base_upper_us, opening_rows, passive_live_editor_row_us, cold_markdown_row_us, defers_passive_live_editor, prewarmed_resting_ast, base_viol_bps) {
  const editor_cost = defers_passive_live_editor ? 0n : BigInt.asUintN(64, passive_live_editor_row_us * opening_rows);
  const ast_cost = prewarmed_resting_ast ? 0n : BigInt.asUintN(64, cold_markdown_row_us * opening_rows);
  return new _M0TP27xmatrix4core14LoadStageBound(BigInt.asUintN(64, base_lower_us + editor_cost), BigInt.asUintN(64, BigInt.asUintN(64, base_upper_us + editor_cost) + ast_cost), base_viol_bps);
}
function _M0FP27xmatrix4core32load__stage__vsync__paint__bound(pre_paint_lower_us, pre_paint_upper_us, pre_paint_viol_bps, vsync_period_us, paint_lower_us, paint_upper_us, paint_viol_bps, max_viol_bps) {
  const sum_bps = pre_paint_viol_bps + paint_viol_bps | 0;
  const viol = sum_bps > 10000 ? 10000 : sum_bps;
  if (BigInt.asUintN(64, vsync_period_us) === BigInt.asUintN(64, 0n)) {
    return new _M0TP27xmatrix4core14LoadStageBound(BigInt.asUintN(64, pre_paint_lower_us + paint_lower_us), BigInt.asUintN(64, pre_paint_upper_us + paint_upper_us), viol);
  } else {
    if (max_viol_bps >= 5000) {
      if (2n === 0n) {
        $panic();
      }
      const half = BigInt.asUintN(64, BigInt.asIntN(64, vsync_period_us) / BigInt.asIntN(64, 2n));
      let lower;
      if (BigInt.asIntN(64, pre_paint_lower_us) > BigInt.asIntN(64, BigInt.asUintN(64, half + vsync_period_us))) {
        const v3 = BigInt.asUintN(64, BigInt.asUintN(64, half + BigInt.asUintN(64, vsync_period_us * 2n)) + paint_lower_us);
        const raw = BigInt.asUintN(64, pre_paint_lower_us + paint_lower_us);
        lower = BigInt.asIntN(64, v3) >= BigInt.asIntN(64, raw) ? v3 : raw;
      } else {
        lower = BigInt.asIntN(64, pre_paint_lower_us) > BigInt.asIntN(64, half) ? BigInt.asUintN(64, BigInt.asUintN(64, half + vsync_period_us) + paint_lower_us) : BigInt.asUintN(64, pre_paint_lower_us + paint_lower_us);
      }
      const upper = BigInt.asIntN(64, pre_paint_upper_us) <= BigInt.asIntN(64, half) ? BigInt.asUintN(64, vsync_period_us + paint_upper_us) : BigInt.asIntN(64, pre_paint_upper_us) <= BigInt.asIntN(64, BigInt.asUintN(64, half + vsync_period_us)) ? BigInt.asUintN(64, BigInt.asUintN(64, vsync_period_us * 2n) + paint_upper_us) : BigInt.asUintN(64, BigInt.asUintN(64, pre_paint_upper_us + vsync_period_us) + paint_upper_us);
      return new _M0TP27xmatrix4core14LoadStageBound(lower, upper, viol);
    } else {
      return new _M0TP27xmatrix4core14LoadStageBound(BigInt.asUintN(64, pre_paint_lower_us + paint_lower_us), BigInt.asUintN(64, BigInt.asUintN(64, pre_paint_upper_us + vsync_period_us) + paint_upper_us), viol);
    }
  }
}
function _M0FP27xmatrix4core21load__compose__serial(a_lower_us, a_upper_us, a_viol_bps, b_lower_us, b_upper_us, b_viol_bps) {
  const sum_bps = a_viol_bps + b_viol_bps | 0;
  const viol = sum_bps > 10000 ? 10000 : sum_bps;
  return new _M0TP27xmatrix4core14LoadStageBound(BigInt.asUintN(64, a_lower_us + b_lower_us), BigInt.asUintN(64, a_upper_us + b_upper_us), viol);
}
function _M0FP27xmatrix4core28load__compose__parallel__all(a_lower_us, a_upper_us, a_viol_bps, b_lower_us, b_upper_us, b_viol_bps) {
  const lower = BigInt.asIntN(64, a_lower_us) >= BigInt.asIntN(64, b_lower_us) ? a_lower_us : b_lower_us;
  const upper = BigInt.asIntN(64, a_upper_us) >= BigInt.asIntN(64, b_upper_us) ? a_upper_us : b_upper_us;
  const sum_bps = a_viol_bps + b_viol_bps | 0;
  const viol = sum_bps > 10000 ? 10000 : sum_bps;
  return new _M0TP27xmatrix4core14LoadStageBound(lower, upper, viol);
}
function _M0FP27xmatrix4core29load__compose__parallel__race(a_lower_us, a_upper_us, a_viol_bps, b_lower_us, b_upper_us, b_viol_bps, max_viol_bps) {
  const lower = BigInt.asIntN(64, a_lower_us) <= BigInt.asIntN(64, b_lower_us) ? a_lower_us : b_lower_us;
  if (a_viol_bps <= max_viol_bps && b_viol_bps <= max_viol_bps) {
    return BigInt.asIntN(64, a_upper_us) < BigInt.asIntN(64, b_upper_us) || BigInt.asUintN(64, a_upper_us) === BigInt.asUintN(64, b_upper_us) && a_viol_bps <= b_viol_bps ? new _M0TP27xmatrix4core14LoadStageBound(lower, a_upper_us, a_viol_bps) : new _M0TP27xmatrix4core14LoadStageBound(lower, b_upper_us, b_viol_bps);
  } else {
    if (a_viol_bps <= max_viol_bps) {
      return new _M0TP27xmatrix4core14LoadStageBound(lower, a_upper_us, a_viol_bps);
    } else {
      if (b_viol_bps <= max_viol_bps) {
        return new _M0TP27xmatrix4core14LoadStageBound(lower, b_upper_us, b_viol_bps);
      } else {
        const upper = BigInt.asIntN(64, a_upper_us) >= BigInt.asIntN(64, b_upper_us) ? a_upper_us : b_upper_us;
        const viol = a_viol_bps <= b_viol_bps ? a_viol_bps : b_viol_bps;
        return new _M0TP27xmatrix4core14LoadStageBound(lower, upper, viol);
      }
    }
  }
}
function _M0FP27xmatrix4core31load__compose__asymmetric__race(a_lower_us, a_upper_us, a_viol_bps, f_lower_us, f_upper_us, f_viol_bps, b_lower_us, b_upper_us, b_viol_bps, preserves_complete_branch, max_viol_bps) {
  const serial_af = _M0FP27xmatrix4core21load__compose__serial(a_lower_us, a_upper_us, a_viol_bps, f_lower_us, f_upper_us, f_viol_bps);
  return !preserves_complete_branch ? serial_af : _M0FP27xmatrix4core29load__compose__parallel__race(serial_af.lower_us, serial_af.upper_us, serial_af.tail_viol_bps, b_lower_us, b_upper_us, b_viol_bps, max_viol_bps);
}
function _M0FP27xmatrix4core30load__decide__quantile__budget(dag_lower_us, dag_upper_us, dag_viol_bps, missing_sample_bps, observed_total_us, modeled_total_us, target_us, max_viol_bps) {
  const unaccounted = BigInt.asIntN(64, observed_total_us) > BigInt.asIntN(64, modeled_total_us) ? BigInt.asUintN(64, observed_total_us - modeled_total_us) : 0n;
  const effective_upper = BigInt.asUintN(64, dag_upper_us + unaccounted);
  const sum_bps = dag_viol_bps + missing_sample_bps | 0;
  const total_bps = sum_bps > 10000 ? 10000 : sum_bps;
  const verdict = BigInt.asIntN(64, dag_lower_us) > BigInt.asIntN(64, target_us) ? 2 : BigInt.asUintN(64, unaccounted) === BigInt.asUintN(64, 0n) && (BigInt.asIntN(64, effective_upper) <= BigInt.asIntN(64, target_us) && total_bps <= max_viol_bps) ? 0 : 1;
  return new _M0TP27xmatrix4core18LoadBudgetDecision(verdict, dag_lower_us, effective_upper, total_bps, unaccounted);
}
function _M0FP27xmatrix4core29load__verify__batch__row__cap(page_count, max_blocks_per_page, per_page_limit, has_shared_row_cap, shared_row_cap) {
  return per_page_limit < max_blocks_per_page ? false : !has_shared_row_cap ? true : shared_row_cap >= (Math.imul(page_count, max_blocks_per_page) | 0);
}
function _M0FP27xmatrix4core32channel__frame__dependency__step(previous, covered, required, received) {
  return previous === 2 ? 2 : !covered ? 1 : BigInt.asIntN(64, required) < BigInt.asIntN(64, 18446744073709551615n) || BigInt.asIntN(64, received) < BigInt.asIntN(64, 18446744073709551615n) ? 2 : BigInt.asIntN(64, required) >= BigInt.asIntN(64, 0n) && BigInt.asUintN(64, received) !== BigInt.asUintN(64, required) ? 2 : previous;
}
function _M0FP27xmatrix4core22decide__channel__frame(required_head, required_revision, has_history, head, revision, dependencies, same_opening, viewport_ready, layout_pending, already_revealed) {
  return already_revealed ? 3 : !same_opening || !has_history ? 0 : BigInt.asIntN(64, required_head) < BigInt.asIntN(64, 18446744073709551615n) || (BigInt.asIntN(64, required_revision) < BigInt.asIntN(64, 18446744073709551615n) || (BigInt.asIntN(64, head) < BigInt.asIntN(64, required_head) || (BigInt.asIntN(64, revision) < BigInt.asIntN(64, required_revision) || dependencies === 2))) ? 1 : dependencies === 1 || (!viewport_ready || layout_pending) ? 0 : 2;
}
function _M0FP27xmatrix4core31pin__opening__required__version(same_visit, already_revealed, pinned_head, pinned_revision, live_head, live_revision) {
  if (!same_visit) {
    return new _M0TP27xmatrix4core20PinnedOpeningVersion(live_head, live_revision);
  } else {
    if (already_revealed) {
      return new _M0TP27xmatrix4core20PinnedOpeningVersion(pinned_head, pinned_revision);
    } else {
      const next_head = BigInt.asIntN(64, pinned_head) >= BigInt.asIntN(64, 0n) ? pinned_head : live_head;
      const next_rev = BigInt.asIntN(64, pinned_revision) >= BigInt.asIntN(64, 0n) ? pinned_revision : live_revision;
      return new _M0TP27xmatrix4core20PinnedOpeningVersion(next_head, next_rev);
    }
  }
}
function _M0FP27xmatrix4core27opening__context__readiness(has_memory, edits_state, missing_docs, fetching_docs, missing_revs, fetching_revs) {
  return !has_memory || (edits_state === 2 || (missing_docs > 0 || missing_revs > 0)) ? 2 : edits_state === 1 || (fetching_docs > 0 || fetching_revs > 0) ? 1 : 0;
}
function _M0FP27xmatrix4core28opening__bundle__doc__budget(edited_docs, embed_docs, inline_req_docs, max_docs) {
  const take_edited = edited_docs < max_docs ? edited_docs : max_docs;
  const rem1 = max_docs - take_edited | 0;
  const take_embeds = embed_docs < rem1 ? embed_docs : rem1;
  const rem2 = rem1 - take_embeds | 0;
  const take_inline_reqs = inline_req_docs < rem2 ? inline_req_docs : rem2;
  return new _M0TP27xmatrix4core16OpeningDocBudget(take_edited, take_embeds, take_inline_reqs, (take_edited + take_embeds | 0) + take_inline_reqs | 0);
}
function _M0FP27xmatrix4core31opening__shared__read__continue(lane_aborted, continue_lane, active_readers) {
  return !lane_aborted && continue_lane ? 1 : lane_aborted && active_readers === 0 ? 2 : 0;
}
function _M0FP27xmatrix4core34opening__viewport__measure__needed(can_fill_older, has_measured_px, guaranteed_filled) {
  return can_fill_older && (!has_measured_px && !guaranteed_filled);
}
function _M0FP27xmatrix4core36channel__edit__stream__surface__mode(edit_requested, editor_chunk_ready, is_writing_new, is_stream_active, is_smooth_draining, was_already_editing) {
  return !edit_requested || !editor_chunk_ready ? 0 : is_writing_new ? 0 : (is_stream_active || is_smooth_draining) && !was_already_editing ? 0 : 1;
}
function _M0FP27xmatrix4core33channel__edit__row__slot__visible(slot_kind, editing, has_card_body, slot_eligible) {
  return slot_kind === 5 ? has_card_body && slot_eligible : slot_eligible;
}
function _M0FP27xmatrix4core33channel__edit__row__chrome__delta(has_card_body, e0, h0, e1, h1, e2, h2, e3, h3, e4, h4, e5, h5) {
  const read_h = (((((e0 ? h0 : 0) + (e1 ? h1 : 0) | 0) + (e2 ? h2 : 0) | 0) + (e3 ? h3 : 0) | 0) + (e4 ? h4 : 0) | 0) + (has_card_body && e5 ? h5 : 0) | 0;
  const edit_h = (((((e0 ? h0 : 0) + (e1 ? h1 : 0) | 0) + (e2 ? h2 : 0) | 0) + (e3 ? h3 : 0) | 0) + (e4 ? h4 : 0) | 0) + (has_card_body && e5 ? h5 : 0) | 0;
  return edit_h - read_h | 0;
}
function _M0FP27xmatrix4core31channel__edit__tail__slot__open(channel_eligible, has_tail_draft_state, has_persisted_draft, empty_desktop_tail, inline_edit_active, inline_insert_active) {
  return !channel_eligible || inline_insert_active ? false : has_tail_draft_state || (has_persisted_draft || empty_desktop_tail);
}
function _M0FP27xmatrix4core34channel__edit__tail__height__delta(channel_eligible, has_tail_draft_state, has_persisted_draft, empty_desktop_tail, inline_insert_active, tail_height) {
  const read_tail = (!channel_eligible || inline_insert_active ? false : has_tail_draft_state || (has_persisted_draft || empty_desktop_tail)) ? tail_height : 0;
  const edit_tail = (!channel_eligible || inline_insert_active ? false : has_tail_draft_state || (has_persisted_draft || empty_desktop_tail)) ? tail_height : 0;
  return edit_tail - read_tail | 0;
}
function _M0FP27xmatrix4core37channel__edit__focus__prevent__scroll(is_edit_mode, has_pointer_coords) {
  return is_edit_mode || has_pointer_coords;
}
function _M0FP27xmatrix4core34channel__edit__image__layout__mode(is_attachment_ref) {
  return is_attachment_ref ? 1 : 0;
}
function _M0FP27xmatrix4core33channel__edit__media__frame__mode(editing, is_attachment_ref, is_video) {
  return !is_attachment_ref ? 0 : is_video ? 2 : 1;
}
function _M0FP27xmatrix4core36channel__edit__media__surface__state(editing, is_attachment_ref, is_video, has_url, load_failed) {
  return has_url ? 0 : !is_attachment_ref ? 4 : load_failed ? 1 : is_video ? 2 : 3;
}
function _M0FP27xmatrix4core35channel__edit__media__parity__delta(is_attachment_ref, is_video, has_url, load_failed) {
  const read_frame = !is_attachment_ref ? 0 : is_video ? 2 : 1;
  const edit_frame = !is_attachment_ref ? 0 : is_video ? 2 : 1;
  const read_state = has_url ? 0 : !is_attachment_ref ? 4 : load_failed ? 1 : is_video ? 2 : 3;
  const edit_state = has_url ? 0 : !is_attachment_ref ? 4 : load_failed ? 1 : is_video ? 2 : 3;
  return (edit_frame === read_frame ? 0 : 1) + (edit_state === read_state ? 0 : 1) | 0;
}
function _M0FP27xmatrix4core42channel__edit__inline__code__ref__promoted(is_lone_ref, is_request_ref, caret_inside) {
  return is_lone_ref && (!is_request_ref && !caret_inside);
}
function _M0FP27xmatrix4core25channel__edit__seed__plan(is_writing_new, is_stream_active, is_smooth_draining, has_persisted_overlay, has_remote_draft, seed_differs_from_history) {
  return is_writing_new || (is_stream_active || is_smooth_draining) ? 0 : has_persisted_overlay && seed_differs_from_history ? 2 : has_remote_draft && seed_differs_from_history ? 3 : 1;
}
function _M0FP27xmatrix4core39css__edit__override__beats__prosemirror(pm_spec, pm_order, override_spec, override_order) {
  return _M0FP27xmatrix4core22css__cascade__priority(4, false, override_spec, override_order) > _M0FP27xmatrix4core22css__cascade__priority(4, false, pm_spec, pm_order);
}
function _M0FP27xmatrix4core39css__utilities__beat__base__prosemirror(pm_spec, pm_order, util_spec, util_order) {
  return _M0FP27xmatrix4core22css__cascade__priority(3, false, util_spec, util_order) > _M0FP27xmatrix4core22css__cascade__priority(1, false, pm_spec, pm_order);
}
function _M0FP27xmatrix4core37channel__edit__code__block__collapsed(line_count, threshold, has_trace, user_expanded, caret_inside) {
  return !has_trace && (line_count > threshold && (!user_expanded && !caret_inside));
}
function _M0FP27xmatrix4core31channel__doc__clamp__char__span(body_len, raw_start, raw_end) {
  const span_start = raw_start < 0 ? 0 : raw_start > body_len ? body_len : raw_start;
  const span_end = raw_end < span_start ? span_start : raw_end > body_len ? body_len : raw_end;
  return new _M0TP27xmatrix4core18ChannelDocCharSpan(span_start, span_end);
}
function _M0FP27xmatrix4core27channel__doc__local__offset(doc_offset, chunk_start, chunk_len) {
  const chunk_end = chunk_start + chunk_len | 0;
  return doc_offset < chunk_start ? 0 : doc_offset > chunk_end ? chunk_len : doc_offset - chunk_start | 0;
}
function _M0FP27xmatrix4core33channel__doc__patch__chunk__slice(chunk_start, chunk_len, patch_start, patch_end) {
  const chunk_end = chunk_start + chunk_len | 0;
  if (patch_start === patch_end) {
    if (patch_start >= chunk_start && patch_start <= chunk_end) {
      const local_pos = patch_start - chunk_start | 0;
      return new _M0TP27xmatrix4core25ChannelDocChunkPatchSlice(1, local_pos, local_pos);
    } else {
      return _M0FP27xmatrix4core33channel__doc__patch__chunk__sliceN6recordS1830;
    }
  } else {
    return patch_end < chunk_start || patch_start > chunk_end ? _M0FP27xmatrix4core33channel__doc__patch__chunk__sliceN6recordS1831 : patch_start >= chunk_start && patch_end <= chunk_end ? new _M0TP27xmatrix4core25ChannelDocChunkPatchSlice(1, patch_start - chunk_start | 0, patch_end - chunk_start | 0) : patch_start >= chunk_start && patch_end > chunk_end ? new _M0TP27xmatrix4core25ChannelDocChunkPatchSlice(2, patch_start - chunk_start | 0, chunk_len) : patch_start < chunk_start && patch_end > chunk_end ? new _M0TP27xmatrix4core25ChannelDocChunkPatchSlice(3, 0, chunk_len) : new _M0TP27xmatrix4core25ChannelDocChunkPatchSlice(4, 0, patch_end - chunk_start | 0);
  }
}
function _M0FP27xmatrix4core29channel__doc__directed__range(total_chars, raw_anchor, raw_focus) {
  const clamped_anchor = raw_anchor < 0 ? 0 : raw_anchor > total_chars ? total_chars : raw_anchor;
  const clamped_focus = raw_focus < 0 ? 0 : raw_focus > total_chars ? total_chars : raw_focus;
  const is_backwards = clamped_anchor > clamped_focus;
  const range_start = is_backwards ? clamped_focus : clamped_anchor;
  const range_end = is_backwards ? clamped_anchor : clamped_focus;
  return new _M0TP27xmatrix4core23ChannelDocDirectedRange(clamped_anchor, clamped_focus, range_start, range_end, is_backwards);
}
function _M0FP27xmatrix4core36channel__doc__window__token__matches(actual_rev, expected_rev, actual_total_chars, expected_total_chars, first_block_matches, last_block_matches) {
  return actual_rev !== expected_rev ? 1 : actual_total_chars !== expected_total_chars || (!first_block_matches || !last_block_matches) ? 2 : 0;
}
function _M0FP27xmatrix4core33channel__doc__merge__span__bounds(total_chars, span_start, span_end, patch_start, patch_end, rep_len, has_prev_chunk, has_next_chunk) {
  const merged_len = ((patch_start - span_start | 0) + rep_len | 0) + (span_end - patch_end | 0) | 0;
  const expand_left = merged_len === 0 && has_prev_chunk;
  const expand_right = merged_len === 0 && (!has_prev_chunk && has_next_chunk);
  const applied_end = patch_start + rep_len | 0;
  const next_total_chars = (total_chars - (patch_end - patch_start | 0) | 0) + rep_len | 0;
  return new _M0TP27xmatrix4core19ChannelDocMergePlan(merged_len, expand_left, expand_right, patch_start, applied_end, next_total_chars);
}
function _M0FP27xmatrix4core34channel__about__trigger__delay__ms(event_kind) {
  return event_kind === 0 ? 6000n : event_kind === 1 ? 8000n : event_kind === 2 ? 6000n : event_kind === 3 ? 18000n : 25000n;
}
function _M0FP27xmatrix4core34channel__about__coalesce__schedule(now_ms, delay_ms, has_existing_dirty, existing_dirty_since_ms, max_wait_ms) {
  const dirty_since_ms = has_existing_dirty ? existing_dirty_since_ms : now_ms;
  const candidate_due = BigInt.asUintN(64, now_ms + delay_ms);
  const cap = BigInt.asUintN(64, dirty_since_ms + max_wait_ms);
  const due_at_ms = BigInt.asIntN(64, candidate_due) <= BigInt.asIntN(64, cap) ? candidate_due : cap;
  return new _M0TP27xmatrix4core28ChannelAboutScheduleDecision(dirty_since_ms, due_at_ms);
}
function _M0FP27xmatrix4core30channel__about__name__decision(auto_name, auto_name_settled, force_name, through_sequence) {
  if (!auto_name) {
    return _M0FP27xmatrix4core30channel__about__name__decisionN6recordS1875;
  } else {
    const settle_after_write = through_sequence >= 2;
    const preserve_existing_name = auto_name_settled && !force_name;
    return new _M0TP27xmatrix4core24ChannelAboutNameDecision(true, preserve_existing_name, settle_after_write);
  }
}
function _M0FP27xmatrix4core36channel__about__watermark__staleness(has_summary, has_source, current_sequence, through_sequence, has_current_rev, current_rev, has_through_rev, through_rev) {
  const newer_messages = has_source && (through_sequence > 0 && current_sequence > through_sequence) ? current_sequence - through_sequence | 0 : 0;
  const edited_since = has_source && (has_current_rev && (has_through_rev && current_rev > through_rev));
  const rev_ahead = has_current_rev && current_rev > (has_through_rev ? through_rev : 0);
  const behind = current_sequence < 1 ? false : !has_summary || (!has_source || (current_sequence > through_sequence || rev_ahead));
  return new _M0TP27xmatrix4core21ChannelAboutStaleness(behind, newer_messages, edited_since);
}
function _M0FP27xmatrix4core33channel__about__write__supersedes(incoming_seq, incoming_has_rev, incoming_rev, existing_has_seq, existing_seq, existing_has_rev, existing_rev) {
  return !existing_has_seq || incoming_seq > existing_seq ? true : incoming_seq < existing_seq ? false : incoming_has_rev && incoming_rev > (existing_has_rev ? existing_rev : 0);
}
function _M0FP27xmatrix4core29decide__channel__switch__read(force_refresh, has_manifest_gap, focus_answered, has_preload, has_painted_window, socket_will_serve) {
  return force_refresh || has_manifest_gap ? 1 : focus_answered ? 0 : !has_preload && (has_painted_window && socket_will_serve) ? 2 : 1;
}
function _M0FP27xmatrix4core31space__catalog__cache__admitted(owner_match, space_match, channel_count) {
  return owner_match && (space_match && channel_count > 0);
}
function _M0FP27xmatrix4core21page__cache__admitted(owner_match, space_match, page_match, has_known_server_rev, cached_rev, server_rev) {
  return !owner_match || (!space_match || !page_match) ? false : !(has_known_server_rev && cached_rev < server_rev);
}
function _M0FP27xmatrix4core23warmup__dispatch__count(eligible_count, in_flight, max_concurrency, max_channels) {
  if (in_flight >= max_concurrency) {
    return 0;
  } else {
    const free = max_concurrency - in_flight | 0;
    const capped_by_eligible = eligible_count < free ? eligible_count : free;
    return capped_by_eligible < max_channels ? capped_by_eligible : max_channels;
  }
}
function _M0FP27xmatrix4core19cache__entry__alive(expires_at_ms, now_ms) {
  return BigInt.asIntN(64, expires_at_ms) > BigInt.asIntN(64, now_ms);
}
function _M0FP27xmatrix4core19cache__evict__count(current_size, max_entries) {
  return current_size > max_entries ? current_size - max_entries | 0 : 0;
}
function _M0FP27xmatrix4core27block__stream__version__cmp(a_entity, a_live, b_entity, b_live) {
  return BigInt.asIntN(64, a_entity) > BigInt.asIntN(64, b_entity) ? 1 : BigInt.asIntN(64, a_entity) < BigInt.asIntN(64, b_entity) ? -1 : BigInt.asIntN(64, a_live) > BigInt.asIntN(64, b_live) ? 1 : BigInt.asIntN(64, a_live) < BigInt.asIntN(64, b_live) ? -1 : 0;
}
function _M0FP27xmatrix4core28block__stream__merge__action(has_local, version_cmp, same_entity, incoming_is_delta, base_matches_local) {
  return has_local ? (version_cmp <= 0 ? 0 : !incoming_is_delta ? 1 : same_entity && base_matches_local ? 2 : 3) : incoming_is_delta ? 3 : 1;
}
function _M0FP27xmatrix4core30block__stream__next__live__rev(current_live_rev) {
  return BigInt.asUintN(64, current_live_rev + 1n);
}
function _M0FP27xmatrix4core30block__stream__commit__version(current_entity, committed_entity) {
  return BigInt.asIntN(64, committed_entity) > BigInt.asIntN(64, current_entity) ? committed_entity : BigInt.asUintN(64, current_entity + 1n);
}
function _M0FP27xmatrix4core27block__stream__do__op__plan(has_active_stream, same_owner, op_kind, seq_is_newer) {
  return has_active_stream && !same_owner ? 0 : op_kind === 0 ? 3 : !has_active_stream ? 1 : op_kind === 1 ? (!seq_is_newer ? 2 : 3) : 3;
}
function _M0FP27xmatrix4core43block__session__should__refill__after__wait(dirty, unnotified_commit, has_selections) {
  return dirty || (unnotified_commit || has_selections);
}
function _M0FP27xmatrix4core29block__session__flush__action(body_eq_committed, unnotified_commit, has_selections, has_editor, body_blank, epoch_unchanged, allow_tombstone_empty, defer_empty_while_editing) {
  return body_eq_committed && (!unnotified_commit && !has_selections) ? (epoch_unchanged ? 1 : 0) : !has_editor ? 0 : body_blank ? (allow_tombstone_empty ? 4 : defer_empty_while_editing ? 0 : 2) : 3;
}
function _M0FP27xmatrix4core35block__session__post__commit__dirty(persisted_eq_body, reconciled_eq_persisted, epoch_unchanged, prior_dirty) {
  return !persisted_eq_body ? !reconciled_eq_persisted : epoch_unchanged ? false : prior_dirty;
}
function _M0FP27xmatrix4core47block__session__post__commit__reconcile__action(persisted_eq_body, epoch_unchanged, latest_eq_body, latest_eq_persisted) {
  return persisted_eq_body || latest_eq_persisted ? 0 : epoch_unchanged || latest_eq_body ? 1 : 2;
}
function _M0FP27xmatrix4core36block__session__external__edit__plan(session_active, incoming_version, current_version, dirty, local_eq_committed, local_eq_incoming) {
  return !session_active ? 0 : BigInt.asIntN(64, incoming_version) <= BigInt.asIntN(64, current_version) ? 1 : !dirty || (local_eq_committed || local_eq_incoming) ? 2 : 3;
}
function _M0FP27xmatrix4core34block__session__disconnect__action(remaining_clients, dirty, tombstoned) {
  return tombstoned ? 3 : remaining_clients > 0 ? 0 : dirty ? 2 : 1;
}
function _M0FP27xmatrix4core28block__session__write__route(has_live_editors, skip_yjs_sync, is_tombstone, has_expected_version) {
  return is_tombstone ? 2 : !skip_yjs_sync && (!has_expected_version && has_live_editors) ? 1 : 0;
}
function _M0FP27xmatrix4core40block__session__external__submit__prefer(dirty, local_eq_committed) {
  return dirty && !local_eq_committed ? 0 : 1;
}
function _M0FP27xmatrix4core31block__session__pg__merge__mode(base_eq_current, incoming_eq_current, same_last_writer) {
  return base_eq_current || incoming_eq_current ? 0 : same_last_writer ? 1 : 2;
}
function _M0FP27xmatrix4core39block__session__crdt__reconnect__action(has_synced_once, has_server_epoch, epoch_matches) {
  return !has_synced_once ? 0 : has_server_epoch && epoch_matches ? 0 : 1;
}
function _M0FP27xmatrix4core32block__session__disconnect__plan(remaining_clients, dirty, tombstoned, has_active_agent_stream) {
  return tombstoned ? 3 : remaining_clients > 0 || has_active_agent_stream ? 0 : dirty ? 2 : 1;
}
function _M0FP27xmatrix4core29block__session__alarm__action(has_active_agent_stream, active_clients, has_pending_edits, defer_empty, has_unnotified_commit, has_incomplete_decl) {
  return has_active_agent_stream ? 0 : has_pending_edits && !defer_empty ? (active_clients > 0 ? 1 : 2) : !has_pending_edits && (has_unnotified_commit && !has_incomplete_decl) ? (active_clients > 0 ? 3 : 4) : active_clients === 0 ? 5 : 0;
}
function _M0FP27xmatrix4core36block__session__idle__settle__action(has_active_agent_stream, active_clients, has_pending_edits, has_unnotified_commit, hibernate_if_idle) {
  return has_pending_edits ? 0 : has_unnotified_commit ? 1 : hibernate_if_idle && (active_clients === 0 && !has_active_agent_stream) ? 3 : 2;
}
function _M0FP27xmatrix4core39block__session__dormant__reload__action(has_persisted, is_stale_version, is_clean_body_drift) {
  return !has_persisted ? 2 : is_stale_version || is_clean_body_drift ? 1 : 0;
}
function _M0FP27xmatrix4core41block__session__stream__open__merge__mode(dirty, unpersisted, raw_eq_committed, mode_is_append, initial_non_empty) {
  return dirty && (!unpersisted && !raw_eq_committed) ? (mode_is_append || initial_non_empty ? 1 : 0) : 2;
}
function _M0FP27xmatrix4core45block__session__stream__abort__rollback__mode(unpersisted, raw_eq_pre_stream, human_edited_during_stream) {
  return unpersisted ? 0 : raw_eq_pre_stream ? 1 : human_edited_during_stream ? 3 : 2;
}
function _M0FP27xmatrix4core34block__resolve__one__level__parent(is_under, target_has_parent) {
  if (is_under) {
    const kind = target_has_parent ? 1 : 2;
    return new _M0TP27xmatrix4core21OneLevelPlacementPlan(kind, kind);
  } else {
    return target_has_parent ? _M0FP27xmatrix4core34block__resolve__one__level__parentN6recordS2008 : _M0FP27xmatrix4core34block__resolve__one__level__parentN6recordS2009;
  }
}
function _M0FP27xmatrix4core29block__resolve__reply__intent(has_edit, has_coalesced, has_under, has_after, has_default_under) {
  return has_edit ? 0 : has_coalesced ? 1 : has_under ? 2 : has_after ? 3 : has_default_under ? 4 : 5;
}
function _M0FP27xmatrix4core35billing__effective__seat__allowance(seats, credits_per_seat, grace_per_seat, included_withheld, grace_withheld) {
  const raw_included = Math.imul(seats, credits_per_seat) | 0;
  const raw_grace = Math.imul(seats, grace_per_seat) | 0;
  const included = included_withheld >= raw_included ? 0 : raw_included - included_withheld | 0;
  const grace = grace_withheld >= raw_grace ? 0 : raw_grace - grace_withheld | 0;
  return new _M0TP27xmatrix4core19SeatCreditAllowance(included, grace);
}
function _M0FP27xmatrix4core30billing__prorate__seat__change(old_seats, new_seats, remaining_permille, prior_included_withheld, prior_grace_withheld, credits_per_seat, grace_per_seat) {
  if (new_seats > old_seats) {
    const delta = new_seats - old_seats | 0;
    const delta_inc = Math.imul(delta, credits_per_seat) | 0;
    const delta_grc = Math.imul(delta, grace_per_seat) | 0;
    const old_raw_inc = Math.imul(old_seats, credits_per_seat) | 0;
    const old_raw_grc = Math.imul(old_seats, grace_per_seat) | 0;
    const prior_inc = prior_included_withheld > old_raw_inc ? old_raw_inc : prior_included_withheld;
    const prior_grc = prior_grace_withheld > old_raw_grc ? old_raw_grc : prior_grace_withheld;
    const added_included = (Math.imul(delta_inc, remaining_permille) | 0) / 1000 | 0;
    const added_grace = (Math.imul(delta_grc, remaining_permille) | 0) / 1000 | 0;
    return new _M0TP27xmatrix4core19SeatProrationResult(prior_inc + (delta_inc - added_included | 0) | 0, prior_grc + (delta_grc - added_grace | 0) | 0, added_included, added_grace);
  } else {
    const new_raw_inc = Math.imul(new_seats, credits_per_seat) | 0;
    const new_raw_grc = Math.imul(new_seats, grace_per_seat) | 0;
    const next_included_withheld = prior_included_withheld > new_raw_inc ? new_raw_inc : prior_included_withheld;
    const next_grace_withheld = prior_grace_withheld > new_raw_grc ? new_raw_grc : prior_grace_withheld;
    return new _M0TP27xmatrix4core19SeatProrationResult(next_included_withheld, next_grace_withheld, 0, 0);
  }
}
function _M0FP27xmatrix4core25tombstone__mutation__gate(is_original_author, is_streaming, is_collaboratively_editable, actor_is_user, revisions_flag_enabled) {
  const verdict = is_original_author ? 0 : is_streaming ? 2 : is_collaboratively_editable ? 0 : actor_is_user ? 1 : 3;
  const record_block_revision = revisions_flag_enabled || !is_original_author;
  return new _M0TP27xmatrix4core21TombstoneMutationGate(verdict, record_block_revision);
}
function _M0FP27xmatrix4core38cross__space__grant__effective__status(stored_status, is_expired) {
  return (stored_status === 0 || stored_status === 1) && is_expired ? 4 : stored_status;
}
function _M0FP27xmatrix4core27cross__space__grant__decide(current_status, action, scope_matches, widens_channel_to_space) {
  return action === 2 ? (current_status === 3 ? _M0FP27xmatrix4core27cross__space__grant__decideN6recordS2056 : current_status === 1 ? _M0FP27xmatrix4core27cross__space__grant__decideN6recordS2057 : new _M0TP27xmatrix4core23CrossSpaceGrantDecision(2, current_status)) : action === 1 ? (current_status === 2 ? _M0FP27xmatrix4core27cross__space__grant__decideN6recordS2058 : current_status === 0 ? _M0FP27xmatrix4core27cross__space__grant__decideN6recordS2059 : new _M0TP27xmatrix4core23CrossSpaceGrantDecision(3, current_status)) : current_status === 1 && scope_matches ? _M0FP27xmatrix4core27cross__space__grant__decideN6recordS2060 : current_status !== 0 ? new _M0TP27xmatrix4core23CrossSpaceGrantDecision(3, current_status) : widens_channel_to_space ? _M0FP27xmatrix4core27cross__space__grant__decideN6recordS2061 : _M0FP27xmatrix4core27cross__space__grant__decideN6recordS2062;
}
function _M0FP27xmatrix4core27attention__is__active__verb(verb) {
  return verb !== 0;
}
function _M0FP27xmatrix4core25attention__is__busy__verb(verb) {
  return verb >= 3 && verb <= 6;
}
function _M0FP27xmatrix4core23attention__clamp__since(raw_since, now_ms) {
  return BigInt.asIntN(64, raw_since) < BigInt.asIntN(64, 0n) ? 0n : BigInt.asIntN(64, raw_since) > BigInt.asIntN(64, now_ms) ? now_ms : raw_since;
}
function _M0FP27xmatrix4core32attention__resolve__phase__since(has_explicit_since, explicit_since, has_prev, same_container, prev_verb, next_verb, same_object, prev_since, now_ms) {
  if (has_explicit_since) {
    const clamped = BigInt.asIntN(64, explicit_since) < BigInt.asIntN(64, 0n) ? 0n : BigInt.asIntN(64, explicit_since) > BigInt.asIntN(64, now_ms) ? now_ms : explicit_since;
    if (has_prev && (same_container && (prev_verb === 1 && (next_verb !== 1 && next_verb !== 6)))) {
      const floor = BigInt.asIntN(64, prev_since) < BigInt.asIntN(64, 0n) ? 0n : BigInt.asIntN(64, prev_since) > BigInt.asIntN(64, now_ms) ? now_ms : prev_since;
      return BigInt.asIntN(64, clamped) < BigInt.asIntN(64, floor) ? floor : clamped;
    } else {
      return clamped;
    }
  } else {
    return !has_prev || (!same_container || (prev_verb === 0 || (next_verb === 0 || (prev_verb !== next_verb || next_verb === 3 && !same_object)))) ? now_ms : prev_since;
  }
}
function _M0FP27xmatrix4core24attention__decide__focus(has_prev, same_container, same_block, prev_verb, prev_since, next_verb, same_object, soft_read, has_resolved_block, has_explicit_since, explicit_since, now_ms) {
  const prev_busy = prev_verb >= 3 && prev_verb <= 6;
  if (soft_read && (next_verb === 1 && (has_prev && (same_container && (same_block && prev_busy))))) {
    return new _M0TP27xmatrix4core22AttentionFocusDecision(1, prev_since, false);
  } else {
    if (next_verb === 0) {
      if (!has_resolved_block) {
        return new _M0TP27xmatrix4core22AttentionFocusDecision(0, now_ms, false);
      } else {
        const s = has_explicit_since ? (BigInt.asIntN(64, explicit_since) < BigInt.asIntN(64, 0n) ? 0n : BigInt.asIntN(64, explicit_since) > BigInt.asIntN(64, now_ms) ? now_ms : explicit_since) : now_ms;
        return new _M0TP27xmatrix4core22AttentionFocusDecision(2, s, false);
      }
    } else {
      const s = _M0FP27xmatrix4core32attention__resolve__phase__since(has_explicit_since, explicit_since, has_prev, same_container, prev_verb, next_verb, same_object, prev_since, now_ms);
      return new _M0TP27xmatrix4core22AttentionFocusDecision(3, s, next_verb === 6);
    }
  }
}
function _M0FP27xmatrix4core23attention__decide__rest(has_prev, has_input_container, same_container, allow_cross_container_return, has_resolved_actor, has_resolved_container, has_resolved_block) {
  return has_input_container && (has_prev && (!same_container && !allow_cross_container_return)) ? 1 : !has_resolved_actor || (!has_resolved_container || !has_resolved_block) ? 0 : 2;
}
function _M0FP27xmatrix4core29attention__leave__keeps__prev(has_prev, has_target_container, same_container) {
  return has_prev && (has_target_container && !same_container);
}
function _M0FP27xmatrix4core32attention__classify__locus__diff(has_prev, has_next, same_container) {
  return !has_prev && !has_next ? 0 : has_prev && !has_next ? 1 : has_prev && (has_next && !same_container) ? 2 : 3;
}
function _M0FP27xmatrix4core42attention__should__keep__channel__presence(verb, is_agent, has_block) {
  return verb !== 0 || is_agent && has_block;
}
function _M0FP27xmatrix4core30attention__is__presence__alive(is_user, now, since, ttl_ms) {
  return !is_user ? true : BigInt.asIntN(64, BigInt.asUintN(64, now - since)) < BigInt.asIntN(64, ttl_ms);
}
function _M0FP27xmatrix4core36attention__resolve__char__span__mode(has_input_offset, same_resolved_block, next_verb) {
  return has_input_offset ? 1 : !same_resolved_block || (next_verb === 4 || next_verb === 5) ? 0 : 2;
}
function _M0FP27xmatrix4core36attention__live__frame__target__mode(has_structural_target, has_working_presence_block, has_attention_anchor, wp_matches_work_block, wp_matches_active_trigger, is_writing_frame) {
  return has_structural_target ? 0 : has_working_presence_block ? (has_attention_anchor && wp_matches_work_block || has_attention_anchor && (!is_writing_frame && wp_matches_active_trigger) ? 1 : 0) : 2;
}
function _M0FP27xmatrix4core24ai__dual__pool__snapshot(is_business, seats, standard_per_seat, select_per_seat, stored_period_ym, current_period_ym, stored_standard_used, stored_select_used, stored_monthly_pack_balance, stored_monthly_pack_used, permanent_pack_balance, stored_permanent_pack_used, trial_limit, trial_used) {
  const rollover = stored_period_ym < current_period_ym;
  const standard_included = is_business ? Math.imul(seats, standard_per_seat) | 0 : 0;
  const select_included = is_business ? Math.imul(seats, select_per_seat) | 0 : 0;
  const standard_used = rollover ? 0 : stored_standard_used;
  const select_used = rollover ? 0 : stored_select_used;
  const monthly_pack_balance = rollover ? 0 : stored_monthly_pack_balance;
  const monthly_pack_used = rollover ? 0 : stored_monthly_pack_used;
  const permanent_pack_used = rollover ? 0 : stored_permanent_pack_used;
  const standard_remaining = standard_used >= standard_included ? 0 : standard_included - standard_used | 0;
  const select_remaining = select_used >= select_included ? 0 : select_included - select_used | 0;
  const trial_remaining = trial_used >= trial_limit ? 0 : trial_limit - trial_used | 0;
  return new _M0TP27xmatrix4core18AiDualPoolSnapshot(standard_included, standard_used, standard_remaining, select_included, select_used, select_remaining, monthly_pack_balance, monthly_pack_used, permanent_pack_balance, permanent_pack_used, trial_limit, trial_used, trial_remaining);
}
function _M0FP27xmatrix4core29ai__dual__pool__reserve__plan(is_business, tier_is_select, reserve_credits, max_task_cap, trial_remaining, included_remaining, monthly_pack_remaining, permanent_pack_remaining) {
  if (!is_business) {
    return tier_is_select ? _M0FP27xmatrix4core29ai__dual__pool__reserve__planN6recordS2151 : trial_remaining < reserve_credits ? new _M0TP27xmatrix4core13AiReservePlan(false, 2, 0, 0, 0, 0, 0, trial_remaining) : new _M0TP27xmatrix4core13AiReservePlan(true, 0, 0, reserve_credits, 0, 0, 0, trial_remaining - reserve_credits | 0);
  } else {
    const available = (included_remaining + monthly_pack_remaining | 0) + permanent_pack_remaining | 0;
    if (available < reserve_credits) {
      return new _M0TP27xmatrix4core13AiReservePlan(false, 3, tier_is_select ? 2 : 1, 0, 0, 0, 0, available);
    } else {
      const from_included = included_remaining >= reserve_credits ? reserve_credits : included_remaining;
      const rem1 = reserve_credits - from_included | 0;
      const from_monthly_pack = monthly_pack_remaining >= rem1 ? rem1 : monthly_pack_remaining;
      const from_permanent_pack = rem1 - from_monthly_pack | 0;
      const pool_code = from_included > 0 ? (tier_is_select ? 2 : 1) : 3;
      return new _M0TP27xmatrix4core13AiReservePlan(true, 0, pool_code, 0, from_included, from_monthly_pack, from_permanent_pack, available - reserve_credits | 0);
    }
  }
}
function _M0FP27xmatrix4core30ai__dual__pool__finalize__plan(from_trial, from_included, from_monthly_pack, from_permanent_pack, actual_credits_charged, outcome_code, same_utc_month) {
  const reserved = ((from_trial + from_included | 0) + from_monthly_pack | 0) + from_permanent_pack | 0;
  const settled_credits = outcome_code === 1 ? 0 : outcome_code === 2 ? reserved : actual_credits_charged >= reserved ? reserved : actual_credits_charged;
  const refund_due = reserved - settled_credits | 0;
  const refund_to_permanent = refund_due >= from_permanent_pack ? from_permanent_pack : refund_due;
  const rem1 = refund_due - refund_to_permanent | 0;
  const raw_monthly = rem1 >= from_monthly_pack ? from_monthly_pack : rem1;
  const rem2 = rem1 - raw_monthly | 0;
  const raw_included = rem2 >= from_included ? from_included : rem2;
  const rem3 = rem2 - raw_included | 0;
  const refund_to_trial = rem3 >= from_trial ? from_trial : rem3;
  const refund_to_monthly_pack = same_utc_month ? raw_monthly : 0;
  const refund_to_included = same_utc_month ? raw_included : 0;
  const expired_forfeited_refund = same_utc_month ? 0 : raw_monthly + raw_included | 0;
  const refunded_credits = ((refund_to_permanent + refund_to_monthly_pack | 0) + refund_to_included | 0) + refund_to_trial | 0;
  return new _M0TP27xmatrix4core14AiFinalizePlan(settled_credits, refunded_credits, refund_to_permanent, refund_to_monthly_pack, refund_to_included, refund_to_trial, expired_forfeited_refund);
}
function _M0FP27xmatrix4core22turn__retry__delay__ms(used) {
  return used === 0 ? 5000n : used === 1 ? 15000n : used === 2 ? 30000n : 0n;
}
function _M0FP27xmatrix4core23turn__retry__is__active(state) {
  return state === 0 || state === 1;
}
function _M0FP27xmatrix4core27turn__retry__failure__state(is_capacity, safe_to_continue, used) {
  return !is_capacity ? 7 : !safe_to_continue ? 5 : used >= 3 ? 4 : 0;
}
function _M0FP27xmatrix4core26turn__retry__next__attempt(next_state, used) {
  return next_state === 0 ? used + 1 | 0 : used;
}
function _M0FP27xmatrix4core36turn__retry__terminal__action__state(prev_state, same_operation, action_code) {
  return !same_operation ? prev_state : prev_state !== 0 && prev_state !== 1 ? prev_state : action_code === 0 ? 2 : 3;
}
function _M0FP27xmatrix4core28activity__is__agent__context(provenance_code) {
  return provenance_code === 1 || provenance_code === 2;
}
function _M0FP27xmatrix4core28activity__work__diff__admits(step_diff_len, prior_total_diff, max_step_diff, max_total_diff) {
  return step_diff_len <= max_step_diff && (prior_total_diff + step_diff_len | 0) <= max_total_diff;
}
function _M0FP27xmatrix4core32working__presence__derived__verb(frame_state, has_edit_id, has_anchor_id, has_reply_id) {
  return frame_state === 3 ? 4 : frame_state === 2 ? (has_edit_id || has_anchor_id && !has_reply_id ? 3 : 2) : frame_state === 1 ? 1 : 0;
}
function _M0FP27xmatrix4core38working__presence__block__anchor__slot(has_explicit, has_edit, is_writing, has_reply, has_anchor, has_work, has_reply_to) {
  return has_explicit ? 1 : has_edit ? 2 : is_writing && has_reply ? 3 : has_anchor ? 4 : has_reply ? 5 : has_work ? 6 : has_reply_to ? 7 : 0;
}
export { _M0FP27xmatrix4core29ifc__dsl__apply__authored__op as ifc_dsl_apply_authored_op, _M0FP27xmatrix4core40ifc__dsl__ni__apply__authored__op__holds as ifc_dsl_ni_apply_authored_op_holds, _M0FP27xmatrix4core37ifc__dsl__apply__verified__checkpoint as ifc_dsl_apply_verified_checkpoint, _M0FP27xmatrix4core48ifc__dsl__ni__apply__verified__checkpoint__holds as ifc_dsl_ni_apply_verified_checkpoint_holds, _M0FP27xmatrix4core33ifc__dsl__ingest__history__warmup as ifc_dsl_ingest_history_warmup, _M0FP27xmatrix4core44ifc__dsl__ni__ingest__history__warmup__holds as ifc_dsl_ni_ingest_history_warmup_holds, _M0FP27xmatrix4core34ifc__dsl__ingest__persistence__ack as ifc_dsl_ingest_persistence_ack, _M0FP27xmatrix4core45ifc__dsl__ni__ingest__persistence__ack__holds as ifc_dsl_ni_ingest_persistence_ack_holds, _M0FP27xmatrix4core37ifc__dsl__ingest__runtime__projection as ifc_dsl_ingest_runtime_projection, _M0FP27xmatrix4core48ifc__dsl__ni__ingest__runtime__projection__holds as ifc_dsl_ni_ingest_runtime_projection_holds, _M0FP27xmatrix4core26ifc__op__fifo__can__commit as ifc_op_fifo_can_commit, _M0FP27xmatrix4core33ifc__op__ledger__replay__decision as ifc_op_ledger_replay_decision, _M0FP27xmatrix4core24ifc__rebase__insert__pos as ifc_rebase_insert_pos, _M0FP27xmatrix4core30ifc__resolve__anchor__decision as ifc_resolve_anchor_decision, _M0FP27xmatrix4core31ifc__live__anchor__rebase__mode as ifc_live_anchor_rebase_mode, _M0FP27xmatrix4core26ifc__native__delete__start as ifc_native_delete_start, _M0FP27xmatrix4core31ifc__validate__live__token__pin as ifc_validate_live_token_pin, _M0FP27xmatrix4core16ifc__ime__reduce as ifc_ime_reduce, _M0FP27xmatrix4core34ifc__history__row__merge__decision as ifc_history_row_merge_decision, _M0FP27xmatrix4core39ifc__stream__persisted__merge__decision as ifc_stream_persisted_merge_decision, _M0FP27xmatrix4core28markdown__parse__fence__line as markdown_parse_fence_line, _M0FP27xmatrix4core25collaborator__fence__step as collaborator_fence_step, _M0FP27xmatrix4core28trim__horizontal__ws__bounds as trim_horizontal_ws_bounds, _M0FP27xmatrix4core39norn__strip__trailing__recommended__end as norn_strip_trailing_recommended_end, _M0FP27xmatrix4core24norn__split__next__token as norn_split_next_token, _M0FP27xmatrix4core35scan__trailing__field__prefix__word as scan_trailing_field_prefix_word, _M0FP27xmatrix4core34has__trailing__handoff__incomplete as has_trailing_handoff_incomplete, _M0FP27xmatrix4core40find__trailing__condition__summon__field as find_trailing_condition_summon_field, _M0FP27xmatrix4core37parse__stopped__collaborator__comment as parse_stopped_collaborator_comment, _M0FP27xmatrix4core31markdown__next__bracket__target as markdown_next_bracket_target, _M0FP27xmatrix4core20has__norn__run__line as has_norn_run_line, _M0FP27xmatrix4core34has__trailing__incomplete__trigger as has_trailing_incomplete_trigger, _M0FP27xmatrix4core33trim__trailing__class__end__index as trim_trailing_class_end_index, _M0FP27xmatrix4core24trim__js__ws__end__index as trim_js_ws_end_index, _M0FP27xmatrix4core25trim__outer__code__bounds as trim_outer_code_bounds, _M0FP27xmatrix4core33trim__trailing__codes__end__index as trim_trailing_codes_end_index, _M0FP27xmatrix4core27task__checkbox__replacement as task_checkbox_replacement, _M0FP27xmatrix4core23tail__next__drop__epoch as tail_next_drop_epoch, _M0FP27xmatrix4core23tail__begin__read__mark as tail_begin_read_mark, _M0FP27xmatrix4core18tail__claim__epoch as tail_claim_epoch, _M0FP27xmatrix4core20tail__is__contiguous as tail_is_contiguous, _M0FP27xmatrix4core29table__max__scroll__left__x10 as table_max_scroll_left_x10, _M0FP27xmatrix4core31table__clamp__scroll__left__x10 as table_clamp_scroll_left_x10, _M0FP27xmatrix4core37table__can__scroll__horizontally__x10 as table_can_scroll_horizontally_x10, _M0FP27xmatrix4core33table__reveal__caret__scroll__x10 as table_reveal_caret_scroll_x10, _M0FP27xmatrix4core32table__scroll__wrapper__tabindex as table_scroll_wrapper_tabindex, _M0FP27xmatrix4core24table__cell__char__width as table_cell_char_width, _M0FP27xmatrix4core29table__cell__is__short__codes as table_cell_is_short_codes, _M0FP27xmatrix4core27local__cursor__should__show as local_cursor_should_show, _M0FP27xmatrix4core33local__cursor__use__custom__caret as local_cursor_use_custom_caret, _M0FP27xmatrix4core25local__cursor__layout__x2 as local_cursor_layout_x2, _M0FP27xmatrix4core21startup__notice__plan as startup_notice_plan, _M0FP27xmatrix4core28startup__failure__wake__gate as startup_failure_wake_gate, _M0FP27xmatrix4core26unanswered__start__verdict as unanswered_start_verdict, _M0FP27xmatrix4core42space__governance__participation__decision as space_governance_participation_decision, _M0FP27xmatrix4core43space__agent__run__channel__create__allowed as space_agent_run_channel_create_allowed, _M0FP27xmatrix4core41space__agent__run__channel__move__allowed as space_agent_run_channel_move_allowed, _M0FP27xmatrix4core26selection__normalize__span as selection_normalize_span, _M0FP27xmatrix4core25reading__selection__phase as reading_selection_phase, _M0FP27xmatrix4core38flow__block__selection__splice__bounds as flow_block_selection_splice_bounds, _M0FP27xmatrix4core32flow__cross__block__delete__plan as flow_cross_block_delete_plan, _M0FP27xmatrix4core34scroll__plan__deviation__step__x10 as scroll_plan_deviation_step_x10, _M0FP27xmatrix4core34scroll__anchor__offset__delta__x10 as scroll_anchor_offset_delta_x10, _M0FP27xmatrix4core38scroll__plan__reading__compensate__x10 as scroll_plan_reading_compensate_x10, _M0FP27xmatrix4core41scroll__plan__reading__scroll__event__x10 as scroll_plan_reading_scroll_event_x10, _M0FP27xmatrix4core28routing__clamp__observed__ms as routing_clamp_observed_ms, _M0FP27xmatrix4core23routing__window__expiry as routing_window_expiry, _M0FP27xmatrix4core30routing__resolve__headroom__bp as routing_resolve_headroom_bp, _M0FP27xmatrix4core30routing__quota__verdict__state as routing_quota_verdict_state, _M0FP27xmatrix4core19page__pos__midpoint as page_pos_midpoint, _M0FP27xmatrix4core18retry__backoff__ms as retry_backoff_ms, _M0FP27xmatrix4core30retry__response__should__retry as retry_response_should_retry, _M0FP27xmatrix4core40timeline__top__spacer__anchor__step__x10 as timeline_top_spacer_anchor_step_x10, _M0FP27xmatrix4core30channel__block__reveal__policy as channel_block_reveal_policy, _M0FP27xmatrix4core32cold__start__list__paint__policy as cold_start_list_paint_policy, _M0FP27xmatrix4core36cold__start__open__bundle__admission as cold_start_open_bundle_admission, _M0FP27xmatrix4core28quota__retry__decide__choice as quota_retry_decide_choice, _M0FP27xmatrix4core33quota__retry__evaluate__readiness as quota_retry_evaluate_readiness, _M0FP27xmatrix4core22quota__recovery__route as quota_recovery_route, _M0FP27xmatrix4core21quota__reset__matches as quota_reset_matches, _M0FP27xmatrix4core23quota__preserve__window as quota_preserve_window, _M0FP27xmatrix4core33quota__refusal__attribution__mode as quota_refusal_attribution_mode, _M0FP27xmatrix4core24quota__future__skew__sec as quota_future_skew_sec, _M0FP27xmatrix4core34quota__classify__handoff__precheck as quota_classify_handoff_precheck, _M0FP27xmatrix4core38quota__detect__harness__account__delta as quota_detect_harness_account_delta, _M0FP27xmatrix4core25quota__daemon__cache__hit as quota_daemon_cache_hit, _M0FP27xmatrix4core28quota__daemon__probe__commit as quota_daemon_probe_commit, _M0FP27xmatrix4core37quota__can__reconcile__handoff__retry as quota_can_reconcile_handoff_retry, _M0FP27xmatrix4core33problem__reason__is__code__shaped as problem_reason_is_code_shaped, _M0FP27xmatrix4core24problem__surface__decide as problem_surface_decide, _M0FP27xmatrix4core25presence__report__applies as presence_report_applies, _M0FP27xmatrix4core27presence__keep__earlier__ts as presence_keep_earlier_ts, _M0FP27xmatrix4core25presence__keep__later__ts as presence_keep_later_ts, _M0FP27xmatrix4core22run__transition__valid as run_transition_valid, _M0FP27xmatrix4core20mention__read__state as mention_read_state, _M0FP27xmatrix4core29member__read__cursor__advance as member_read_cursor_advance, _M0FP27xmatrix4core23pr__review__next__state as pr_review_next_state, _M0FP27xmatrix4core23pr__review__badge__kind as pr_review_badge_kind, _M0FP27xmatrix4core24pr__is__terminal__status as pr_is_terminal_status, _M0FP27xmatrix4core16pr__status__rank as pr_status_rank, _M0FP27xmatrix4core34pr__slip__collapsed__prefix__count as pr_slip_collapsed_prefix_count, _M0FP27xmatrix4core35pr__slip__tail__visible__row__count as pr_slip_tail_visible_row_count, _M0FP27xmatrix4core29page__diff__align__budget__ok as page_diff_align_budget_ok, _M0FP27xmatrix4core28page__diff__block__words__ok as page_diff_block_words_ok, _M0FP27xmatrix4core36page__diff__word__share__meets__half as page_diff_word_share_meets_half, _M0FP27xmatrix4core32page__diff__should__bridge__kept as page_diff_should_bridge_kept, _M0FP27xmatrix4core25page__section__edit__gate as page_section_edit_gate, _M0FP27xmatrix4core30page__github__file__read__gate as page_github_file_read_gate, _M0FP27xmatrix4core18norn__answer__gate as norn_answer_gate, _M0FP27xmatrix4core25norn__question__ask__gate as norn_question_ask_gate, _M0FP27xmatrix4core29norn__multi__block__partition as norn_multi_block_partition, _M0FP27xmatrix4core26norn__broke__handoff__gate as norn_broke_handoff_gate, _M0FP27xmatrix4core21mobile__dock__resolve as mobile_dock_resolve, _M0FP27xmatrix4core22css__cascade__priority as css_cascade_priority, _M0FP27xmatrix4core40mobile__dock__ios__css__beats__web__rule as mobile_dock_ios_css_beats_web_rule, _M0FP27xmatrix4core39mobile__dock__transition__is__exclusive as mobile_dock_transition_is_exclusive, _M0FP27xmatrix4core33mobile__dock__tab__switch__policy as mobile_dock_tab_switch_policy, _M0FP27xmatrix4core25position__clamp__max__len as position_clamp_max_len, _M0FP27xmatrix4core22position__base62__rank as position_base62_rank, _M0FP27xmatrix4core20position__mid__digit as position_mid_digit, _M0FP27xmatrix4core34memory__transclusion__render__mode as memory_transclusion_render_mode, _M0FP27xmatrix4core37memory__transclusion__edit__authority as memory_transclusion_edit_authority, _M0FP27xmatrix4core37memory__transclusion__unplace__effect as memory_transclusion_unplace_effect, _M0FP27xmatrix4core33memory__transclusion__slice__mode as memory_transclusion_slice_mode, _M0FP27xmatrix4core28memory__slice__focus__window as memory_slice_focus_window, _M0FP27xmatrix4core31memory__organizer__write__guard as memory_organizer_write_guard, _M0FP27xmatrix4core35memory__organizer__run__eligibility as memory_organizer_run_eligibility, _M0FP27xmatrix4core31memory__organizer__action__gate as memory_organizer_action_gate, _M0FP27xmatrix4core32memory__organizer__create__guard as memory_organizer_create_guard, _M0FP27xmatrix4core33memory__dream__schedule__decision as memory_dream_schedule_decision, _M0FP27xmatrix4core30memory__dream__proposal__guard as memory_dream_proposal_guard, _M0FP27xmatrix4core36memory__norn__auto__retire__decision as memory_norn_auto_retire_decision, _M0FP27xmatrix4core37memory__page__write__budget__decision as memory_page_write_budget_decision, _M0FP27xmatrix4core31marked__channel__body__admitted as marked_channel_body_admitted, _M0FP27xmatrix4core31marked__live__preview__admitted as marked_live_preview_admitted, _M0FP27xmatrix4core40marked__parser__code__after__fence__char as marked_parser_code_after_fence_char, _M0FP27xmatrix4core36marked__parser__boundary__next__code as marked_parser_boundary_next_code, _M0FP27xmatrix4core33marked__parser__boundary__outcome as marked_parser_boundary_outcome, _M0FP27xmatrix4core38marked__parser__boundary__next__active as marked_parser_boundary_next_active, _M0FP27xmatrix4core29marked__patch__body__admitted as marked_patch_body_admitted, _M0FP27xmatrix4core40marked__turn__end__bare__flush__admitted as marked_turn_end_bare_flush_admitted, _M0FP27xmatrix4core25live__media__editor__owns as live_media_editor_owns, _M0FP27xmatrix4core27live__media__timeline__owns as live_media_timeline_owns, _M0FP27xmatrix4core29live__media__rendered__copies as live_media_rendered_copies, _M0FP27xmatrix4core33live__media__commit__start__phase as live_media_commit_start_phase, _M0FP27xmatrix4core42live__media__should__clear__editor__buffer as live_media_should_clear_editor_buffer, _M0FP27xmatrix4core36live__media__can__revoke__local__url as live_media_can_revoke_local_url, _M0FP27xmatrix4core27live__insert__shows__editor as live_insert_shows_editor, _M0FP27xmatrix4core39live__insert__suppresses__timeline__row as live_insert_suppresses_timeline_row, _M0FP27xmatrix4core30live__insert__rendered__copies as live_insert_rendered_copies, _M0FP27xmatrix4core27live__insert__commit__start as live_insert_commit_start, _M0FP27xmatrix4core38live__insert__commit__resolved__action as live_insert_commit_resolved_action, _M0FP27xmatrix4core36live__insert__accepts__draft__change as live_insert_accepts_draft_change, _M0FP27xmatrix4core39live__insert__window__keydown__eligible as live_insert_window_keydown_eligible, _M0FP27xmatrix4core36live__insert__empty__should__dismiss as live_insert_empty_should_dismiss, _M0FP27xmatrix4core47live__insert__new__conversation__cancel__action as live_insert_new_conversation_cancel_action, _M0FP27xmatrix4core33live__insert__scope__edit__action as live_insert_scope_edit_action, _M0FP27xmatrix4core34live__insert__post__commit__action as live_insert_post_commit_action, _M0FP27xmatrix4core36live__insert__unmount__flush__action as live_insert_unmount_flush_action, _M0FP27xmatrix4core27live__draft__valid__offsets as live_draft_valid_offsets, _M0FP27xmatrix4core27live__draft__valid__anchors as live_draft_valid_anchors, _M0FP27xmatrix4core30live__draft__valid__timestamps as live_draft_valid_timestamps, _M0FP27xmatrix4core30live__draft__effective__expiry as live_draft_effective_expiry, _M0FP27xmatrix4core24live__draft__is__expired as live_draft_is_expired, _M0FP27xmatrix4core31launch__network__freshness__ppm as launch_network_freshness_ppm, _M0FP27xmatrix4core25launch__pareto__dominates as launch_pareto_dominates, _M0FP27xmatrix4core21launch__tier__compare as launch_tier_compare, _M0FP27xmatrix4core29launch__preview__intent__mode as launch_preview_intent_mode, _M0FP27xmatrix4core33launch__workspace__override__mode as launch_workspace_override_mode, _M0FP27xmatrix4core29ios__thermal__runtime__policy as ios_thermal_runtime_policy, _M0FP27xmatrix4core32ios__hub__mobile__fanout__policy as ios_hub_mobile_fanout_policy, _M0FP27xmatrix4core20iv__max__zoom__milli as iv_max_zoom_milli, _M0FP27xmatrix4core29iv__double__tap__scale__milli as iv_double_tap_scale_milli, _M0FP27xmatrix4core20iv__swipe__direction as iv_swipe_direction, _M0FP27xmatrix4core19iv__should__dismiss as iv_should_dismiss, _M0FP27xmatrix4core26iv__burst__velocity__milli as iv_burst_velocity_milli, _M0FP27xmatrix4core32platform__admin__access__allowed as platform_admin_access_allowed, _M0FP27xmatrix4core33space__member__creation__decision as space_member_creation_decision, _M0FP27xmatrix4core33personal__space__create__decision as personal_space_create_decision, _M0FP27xmatrix4core35run__attribution__identity__matches as run_attribution_identity_matches, _M0FP27xmatrix4core30read__through__sequence__valid as read_through_sequence_valid, _M0FP27xmatrix4core26content__revision__advance as content_revision_advance, _M0FP27xmatrix4core25history__plan__compaction as history_plan_compaction, _M0FP27xmatrix4core31history__should__retain__window as history_should_retain_window, _M0FP27xmatrix4core25history__can__apply__edit as history_can_apply_edit, _M0FP27xmatrix4core30history__merge__recall__winner as history_merge_recall_winner, _M0FP27xmatrix4core28history__resolve__has__older as history_resolve_has_older, _M0FP27xmatrix4core19gh__pr__is__settled as gh_pr_is_settled, _M0FP27xmatrix4core32gh__pr__next__state__ci__running as gh_pr_next_state_ci_running, _M0FP27xmatrix4core32gh__pr__next__state__ci__settled as gh_pr_next_state_ci_settled, _M0FP27xmatrix4core27gh__pr__next__state__closed as gh_pr_next_state_closed, _M0FP27xmatrix4core25gh__pr__ci__should__alert as gh_pr_ci_should_alert, _M0FP27xmatrix4core24gh__pr__ci__is__terminal as gh_pr_ci_is_terminal, _M0FP27xmatrix4core33gh__pr__effective__pending__count as gh_pr_effective_pending_count, _M0FP27xmatrix4core32gh__pr__effective__review__state as gh_pr_effective_review_state, _M0FP27xmatrix4core26gh__workflow__group__state as gh_workflow_group_state, _M0FP27xmatrix4core27gh__workflow__should__alert as gh_workflow_should_alert, _M0FP27xmatrix4core26gh__workflow__is__terminal as gh_workflow_is_terminal, _M0FP27xmatrix4core25free__allowance__snapshot as free_allowance_snapshot, _M0FP27xmatrix4core31free__usage__attribution__split as free_usage_attribution_split, _M0FP27xmatrix4core25eval__trace__monoid__fold as eval_trace_monoid_fold, _M0FP27xmatrix4core25eval__trace__attach__slot as eval_trace_attach_slot, _M0FP27xmatrix4core26eval__trace__surface__mode as eval_trace_surface_mode, _M0FP27xmatrix4core20draft__clamp__cursor as draft_clamp_cursor, _M0FP27xmatrix4core24draft__plan__send__split as draft_plan_send_split, _M0FP27xmatrix4core39draft__should__clear__reply__on__recall as draft_should_clear_reply_on_recall, _M0FP27xmatrix4core37draft__normalize__write__target__mode as draft_normalize_write_target_mode, _M0FP27xmatrix4core30plan__document__work__delivery as plan_document_work_delivery, _M0FP27xmatrix4core35decide__targeted__delivery__outcome as decide_targeted_delivery_outcome, _M0FP27xmatrix4core33resolve__mention__address__policy as resolve_mention_address_policy, _M0FP27xmatrix4core21document__flush__plan as document_flush_plan, _M0FP27xmatrix4core32device__waiting__request__status as device_waiting_request_status, _M0FP27xmatrix4core29device__approve__gate__status as device_approve_gate_status, _M0FP27xmatrix4core29setup__intent__attach__status as setup_intent_attach_status, _M0FP27xmatrix4core26setup__intent__phase__code as setup_intent_phase_code, _M0FP27xmatrix4core27page__publish__gate__status as page_publish_gate_status, _M0FP27xmatrix4core34workspace__launch__target__allowed as workspace_launch_target_allowed, _M0FP27xmatrix4core28desktop__updater__init__step as desktop_updater_init_step, _M0FP27xmatrix4core34desktop__updater__check__admission as desktop_updater_check_admission, _M0FP27xmatrix4core29desktop__updater__event__step as desktop_updater_event_step, _M0FP27xmatrix4core30default__model__catalog__index as default_model_catalog_index, _M0FP27xmatrix4core32default__model__backfill__source as default_model_backfill_source, _M0FP27xmatrix4core22daemon__spawn__outcome as daemon_spawn_outcome, _M0FP27xmatrix4core25instance__deletion__fence as instance_deletion_fence, _M0FP27xmatrix4core27reborn__reuse__session__key as reborn_reuse_session_key, _M0FP27xmatrix4core30cursor__is__offscreen__notable as cursor_is_offscreen_notable, _M0FP27xmatrix4core27cursor__offscreen__priority as cursor_offscreen_priority, _M0FP27xmatrix4core24cursor__viewport__bucket as cursor_viewport_bucket, _M0FP27xmatrix4core25cursor__ink__span__bounds as cursor_ink_span_bounds, _M0FP27xmatrix4core24cursor__clamp__anchor__x as cursor_clamp_anchor_x, _M0FP27xmatrix4core23cursor__intersect__span as cursor_intersect_span, _M0FP27xmatrix4core24cursor__row__flag__limit as cursor_row_flag_limit, _M0FP27xmatrix4core30cursor__agent__placement__slot as cursor_agent_placement_slot, _M0FP27xmatrix4core31cursor__fallback__block__choice as cursor_fallback_block_choice, _M0FP27xmatrix4core29comment__ast__run__map__range as comment_ast_run_map_range, _M0FP27xmatrix4core34comment__pick__nearest__occurrence as comment_pick_nearest_occurrence, _M0FP27xmatrix4core34comment__slot__placement__decision as comment_slot_placement_decision, _M0FP27xmatrix4core25page__comment__transition as page_comment_transition, _M0FP27xmatrix4core32selection__toolbar__capabilities as selection_toolbar_capabilities, _M0FP27xmatrix4core34read__selection__trigger__decision as read_selection_trigger_decision, _M0FP27xmatrix4core35selection__bar__vertical__placement as selection_bar_vertical_placement, _M0FP27xmatrix4core30resolve__comment__anchor__span as resolve_comment_anchor_span, _M0FP27xmatrix4core32comment__inline__code__raw__span as comment_inline_code_raw_span, _M0FP27xmatrix4core30comment__block__slot__decision as comment_block_slot_decision, _M0FP27xmatrix4core36comment__timeline__hosting__decision as comment_timeline_hosting_decision, _M0FP27xmatrix4core36comment__composer__handoff__decision as comment_composer_handoff_decision, _M0FP27xmatrix4core27comment__mount__key__source as comment_mount_key_source, _M0FP27xmatrix4core26comment__reply__order__cmp as comment_reply_order_cmp, _M0FP27xmatrix4core35comment__reply__placement__decision as comment_reply_placement_decision, _M0FP27xmatrix4core34comment__inline__anchor__alignment as comment_inline_anchor_alignment, _M0FP27xmatrix4core32comment__visual__line__slot__pos as comment_visual_line_slot_pos, _M0FP27xmatrix4core30comment__host__ownership__step as comment_host_ownership_step, _M0FP27xmatrix4core30comment__visual__line__compare as comment_visual_line_compare, _M0FP27xmatrix4core32comment__thread__visible__window as comment_thread_visible_window, _M0FP27xmatrix4core32comment__crystallize__transition as comment_crystallize_transition, _M0FP27xmatrix4core32comment__anchor__transform__edit as comment_anchor_transform_edit, _M0FP27xmatrix4core30collaborator__slot__transition as collaborator_slot_transition, _M0FP27xmatrix4core39collaborator__inline__should__reconcile as collaborator_inline_should_reconcile, _M0FP27xmatrix4core31connector__edit__should__replay as connector_edit_should_replay, _M0FP27xmatrix4core36collaborator__birthplace__sync__plan as collaborator_birthplace_sync_plan, _M0FP27xmatrix4core40collaborator__birthplace__edit__dispatch as collaborator_birthplace_edit_dispatch, _M0FP27xmatrix4core39collaborator__birthplace__stop__outcome as collaborator_birthplace_stop_outcome, _M0FP27xmatrix4core39collaborator__birthplace__target__match as collaborator_birthplace_target_match, _M0FP27xmatrix4core21compat__compare__core as compat_compare_core, _M0FP27xmatrix4core37compat__compare__prerelease__presence as compat_compare_prerelease_presence, _M0FP27xmatrix4core21compat__admit__client as compat_admit_client, _M0FP27xmatrix4core26load__stage__linear__bound as load_stage_linear_bound, _M0FP27xmatrix4core34load__stage__frame0__commit__bound as load_stage_frame0_commit_bound, _M0FP27xmatrix4core38load__stage__frame0__row__mount__bound as load_stage_frame0_row_mount_bound, _M0FP27xmatrix4core32load__stage__vsync__paint__bound as load_stage_vsync_paint_bound, _M0FP27xmatrix4core21load__compose__serial as load_compose_serial, _M0FP27xmatrix4core28load__compose__parallel__all as load_compose_parallel_all, _M0FP27xmatrix4core29load__compose__parallel__race as load_compose_parallel_race, _M0FP27xmatrix4core31load__compose__asymmetric__race as load_compose_asymmetric_race, _M0FP27xmatrix4core30load__decide__quantile__budget as load_decide_quantile_budget, _M0FP27xmatrix4core29load__verify__batch__row__cap as load_verify_batch_row_cap, _M0FP27xmatrix4core32channel__frame__dependency__step as channel_frame_dependency_step, _M0FP27xmatrix4core22decide__channel__frame as decide_channel_frame, _M0FP27xmatrix4core31pin__opening__required__version as pin_opening_required_version, _M0FP27xmatrix4core27opening__context__readiness as opening_context_readiness, _M0FP27xmatrix4core28opening__bundle__doc__budget as opening_bundle_doc_budget, _M0FP27xmatrix4core31opening__shared__read__continue as opening_shared_read_continue, _M0FP27xmatrix4core34opening__viewport__measure__needed as opening_viewport_measure_needed, _M0FP27xmatrix4core36channel__edit__stream__surface__mode as channel_edit_stream_surface_mode, _M0FP27xmatrix4core33channel__edit__row__slot__visible as channel_edit_row_slot_visible, _M0FP27xmatrix4core33channel__edit__row__chrome__delta as channel_edit_row_chrome_delta, _M0FP27xmatrix4core31channel__edit__tail__slot__open as channel_edit_tail_slot_open, _M0FP27xmatrix4core34channel__edit__tail__height__delta as channel_edit_tail_height_delta, _M0FP27xmatrix4core37channel__edit__focus__prevent__scroll as channel_edit_focus_prevent_scroll, _M0FP27xmatrix4core34channel__edit__image__layout__mode as channel_edit_image_layout_mode, _M0FP27xmatrix4core33channel__edit__media__frame__mode as channel_edit_media_frame_mode, _M0FP27xmatrix4core36channel__edit__media__surface__state as channel_edit_media_surface_state, _M0FP27xmatrix4core35channel__edit__media__parity__delta as channel_edit_media_parity_delta, _M0FP27xmatrix4core42channel__edit__inline__code__ref__promoted as channel_edit_inline_code_ref_promoted, _M0FP27xmatrix4core25channel__edit__seed__plan as channel_edit_seed_plan, _M0FP27xmatrix4core39css__edit__override__beats__prosemirror as css_edit_override_beats_prosemirror, _M0FP27xmatrix4core39css__utilities__beat__base__prosemirror as css_utilities_beat_base_prosemirror, _M0FP27xmatrix4core37channel__edit__code__block__collapsed as channel_edit_code_block_collapsed, _M0FP27xmatrix4core31channel__doc__clamp__char__span as channel_doc_clamp_char_span, _M0FP27xmatrix4core27channel__doc__local__offset as channel_doc_local_offset, _M0FP27xmatrix4core33channel__doc__patch__chunk__slice as channel_doc_patch_chunk_slice, _M0FP27xmatrix4core29channel__doc__directed__range as channel_doc_directed_range, _M0FP27xmatrix4core36channel__doc__window__token__matches as channel_doc_window_token_matches, _M0FP27xmatrix4core33channel__doc__merge__span__bounds as channel_doc_merge_span_bounds, _M0FP27xmatrix4core34channel__about__trigger__delay__ms as channel_about_trigger_delay_ms, _M0FP27xmatrix4core34channel__about__coalesce__schedule as channel_about_coalesce_schedule, _M0FP27xmatrix4core30channel__about__name__decision as channel_about_name_decision, _M0FP27xmatrix4core36channel__about__watermark__staleness as channel_about_watermark_staleness, _M0FP27xmatrix4core33channel__about__write__supersedes as channel_about_write_supersedes, _M0FP27xmatrix4core29decide__channel__switch__read as decide_channel_switch_read, _M0FP27xmatrix4core31space__catalog__cache__admitted as space_catalog_cache_admitted, _M0FP27xmatrix4core21page__cache__admitted as page_cache_admitted, _M0FP27xmatrix4core23warmup__dispatch__count as warmup_dispatch_count, _M0FP27xmatrix4core19cache__entry__alive as cache_entry_alive, _M0FP27xmatrix4core19cache__evict__count as cache_evict_count, _M0FP27xmatrix4core27block__stream__version__cmp as block_stream_version_cmp, _M0FP27xmatrix4core28block__stream__merge__action as block_stream_merge_action, _M0FP27xmatrix4core30block__stream__next__live__rev as block_stream_next_live_rev, _M0FP27xmatrix4core30block__stream__commit__version as block_stream_commit_version, _M0FP27xmatrix4core27block__stream__do__op__plan as block_stream_do_op_plan, _M0FP27xmatrix4core43block__session__should__refill__after__wait as block_session_should_refill_after_wait, _M0FP27xmatrix4core29block__session__flush__action as block_session_flush_action, _M0FP27xmatrix4core35block__session__post__commit__dirty as block_session_post_commit_dirty, _M0FP27xmatrix4core47block__session__post__commit__reconcile__action as block_session_post_commit_reconcile_action, _M0FP27xmatrix4core36block__session__external__edit__plan as block_session_external_edit_plan, _M0FP27xmatrix4core34block__session__disconnect__action as block_session_disconnect_action, _M0FP27xmatrix4core28block__session__write__route as block_session_write_route, _M0FP27xmatrix4core40block__session__external__submit__prefer as block_session_external_submit_prefer, _M0FP27xmatrix4core31block__session__pg__merge__mode as block_session_pg_merge_mode, _M0FP27xmatrix4core39block__session__crdt__reconnect__action as block_session_crdt_reconnect_action, _M0FP27xmatrix4core32block__session__disconnect__plan as block_session_disconnect_plan, _M0FP27xmatrix4core29block__session__alarm__action as block_session_alarm_action, _M0FP27xmatrix4core36block__session__idle__settle__action as block_session_idle_settle_action, _M0FP27xmatrix4core39block__session__dormant__reload__action as block_session_dormant_reload_action, _M0FP27xmatrix4core41block__session__stream__open__merge__mode as block_session_stream_open_merge_mode, _M0FP27xmatrix4core45block__session__stream__abort__rollback__mode as block_session_stream_abort_rollback_mode, _M0FP27xmatrix4core34block__resolve__one__level__parent as block_resolve_one_level_parent, _M0FP27xmatrix4core29block__resolve__reply__intent as block_resolve_reply_intent, _M0FP27xmatrix4core35billing__effective__seat__allowance as billing_effective_seat_allowance, _M0FP27xmatrix4core30billing__prorate__seat__change as billing_prorate_seat_change, _M0FP27xmatrix4core25tombstone__mutation__gate as tombstone_mutation_gate, _M0FP27xmatrix4core38cross__space__grant__effective__status as cross_space_grant_effective_status, _M0FP27xmatrix4core27cross__space__grant__decide as cross_space_grant_decide, _M0FP27xmatrix4core27attention__is__active__verb as attention_is_active_verb, _M0FP27xmatrix4core25attention__is__busy__verb as attention_is_busy_verb, _M0FP27xmatrix4core23attention__clamp__since as attention_clamp_since, _M0FP27xmatrix4core32attention__resolve__phase__since as attention_resolve_phase_since, _M0FP27xmatrix4core24attention__decide__focus as attention_decide_focus, _M0FP27xmatrix4core23attention__decide__rest as attention_decide_rest, _M0FP27xmatrix4core29attention__leave__keeps__prev as attention_leave_keeps_prev, _M0FP27xmatrix4core32attention__classify__locus__diff as attention_classify_locus_diff, _M0FP27xmatrix4core42attention__should__keep__channel__presence as attention_should_keep_channel_presence, _M0FP27xmatrix4core30attention__is__presence__alive as attention_is_presence_alive, _M0FP27xmatrix4core36attention__resolve__char__span__mode as attention_resolve_char_span_mode, _M0FP27xmatrix4core36attention__live__frame__target__mode as attention_live_frame_target_mode, _M0FP27xmatrix4core24ai__dual__pool__snapshot as ai_dual_pool_snapshot, _M0FP27xmatrix4core29ai__dual__pool__reserve__plan as ai_dual_pool_reserve_plan, _M0FP27xmatrix4core30ai__dual__pool__finalize__plan as ai_dual_pool_finalize_plan, _M0FP27xmatrix4core22turn__retry__delay__ms as turn_retry_delay_ms, _M0FP27xmatrix4core23turn__retry__is__active as turn_retry_is_active, _M0FP27xmatrix4core27turn__retry__failure__state as turn_retry_failure_state, _M0FP27xmatrix4core26turn__retry__next__attempt as turn_retry_next_attempt, _M0FP27xmatrix4core36turn__retry__terminal__action__state as turn_retry_terminal_action_state, _M0FP27xmatrix4core28activity__is__agent__context as activity_is_agent_context, _M0FP27xmatrix4core28activity__work__diff__admits as activity_work_diff_admits, _M0FP27xmatrix4core32working__presence__derived__verb as working_presence_derived_verb, _M0FP27xmatrix4core38working__presence__block__anchor__slot as working_presence_block_anchor_slot }
