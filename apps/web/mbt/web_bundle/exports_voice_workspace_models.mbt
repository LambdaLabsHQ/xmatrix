#export_name("clShareSnapshotTag")
pub fn voice_workspace_models__cl_share_snapshot_tag(version_str : String, updated_at : String, mode : String, published : Bool, has_public_slug : Bool, public_slug : String) -> String { @voice_workspace_models.cl_share_snapshot_tag(version_str, updated_at, mode, published, has_public_slug, public_slug) }
#export_name("clEffectiveShareState")
pub fn voice_workspace_models__cl_effective_share_state(has_overlay : Bool, overlay_has_public_id : Bool, overlay_public_id : String, overlay_has_public_slug : Bool, overlay_public_slug_is_null : Bool, overlay_public_slug : String, overlay_has_published : Bool, overlay_published : Bool, overlay_has_mode : Bool, overlay_mode : String, base_has_public_id : Bool, base_public_id : String, base_has_public_slug : Bool, base_public_slug : String, base_published : Bool, base_mode : String) -> @voice_workspace_models.MbtEffectiveShareState { @voice_workspace_models.cl_effective_share_state(has_overlay, overlay_has_public_id, overlay_public_id, overlay_has_public_slug, overlay_public_slug_is_null, overlay_public_slug, overlay_has_published, overlay_published, overlay_has_mode, overlay_mode, base_has_public_id, base_public_id, base_has_public_slug, base_public_slug, base_published, base_mode) }
#export_name("clEntityToken")
pub fn voice_workspace_models__cl_entity_token(id : String, prefix : String) -> String { @voice_workspace_models.cl_entity_token(id, prefix) }
#export_name("clSanitizeRouteSlug")
pub fn voice_workspace_models__cl_sanitize_route_slug(value : String) -> String { @voice_workspace_models.cl_sanitize_route_slug(value) }
#export_name("clChannelTitle")
pub fn voice_workspace_models__cl_channel_title(name : String, id : String) -> String { @voice_workspace_models.cl_channel_title(name, id) }
#export_name("clSpaceRouteKey")
pub fn voice_workspace_models__cl_space_route_key(has_space : Bool, space_name : String, space_id : String, fallback_id : String) -> String { @voice_workspace_models.cl_space_route_key(has_space, space_name, space_id, fallback_id) }
#export_name("clChannelRouteKey")
pub fn voice_workspace_models__cl_channel_route_key(name : String, id : String) -> String { @voice_workspace_models.cl_channel_route_key(name, id) }
#export_name("clExactChannelIdFromDecodedKey")
pub fn voice_workspace_models__cl_exact_channel_id_from_decoded_key(decoded : String) -> String? { @voice_workspace_models.cl_exact_channel_id_from_decoded_key(decoded) }
#export_name("clRouteEntityTokenFromKey")
pub fn voice_workspace_models__cl_route_entity_token_from_key(key : String, prefix : String) -> String? { @voice_workspace_models.cl_route_entity_token_from_key(key, prefix) }
#export_name("clRouteChannelTarget")
pub fn voice_workspace_models__cl_route_channel_target(raw_key : String, decoded_key : String) -> @voice_workspace_models.MbtRouteChannelTarget { @voice_workspace_models.cl_route_channel_target(raw_key, decoded_key) }
#export_name("clParseInternalPath")
pub fn voice_workspace_models__cl_parse_internal_path(segments : FixedArray[String], search_channel : String) -> @voice_workspace_models.MbtInternalPathTarget { @voice_workspace_models.cl_parse_internal_path(segments, search_channel) }
#export_name("clResolveSpaceRouteKey")
pub fn voice_workspace_models__cl_resolve_space_route_key(space_ids : FixedArray[String], space_names : FixedArray[String], space_norm_ids : FixedArray[String], space_norm_keys : FixedArray[String], raw_key : String, normalized_key : String) -> String? { @voice_workspace_models.cl_resolve_space_route_key(space_ids, space_names, space_norm_ids, space_norm_keys, raw_key, normalized_key) }
#export_name("clResolveCachedSpaceId")
pub fn voice_workspace_models__cl_resolve_cached_space_id(channel_space_ids : FixedArray[String], channel_norm_space_ids : FixedArray[String], raw_key : String, normalized_key : String) -> String? { @voice_workspace_models.cl_resolve_cached_space_id(channel_space_ids, channel_norm_space_ids, raw_key, normalized_key) }
#export_name("clResolveChannelRouteIndex")
pub fn voice_workspace_models__cl_resolve_channel_route_index(channel_ids : FixedArray[String], channel_space_ids : FixedArray[String], channel_norm_ids : FixedArray[String], channel_norm_public_ids : FixedArray[String], channel_norm_route_keys : FixedArray[String], raw_key : String, decoded_key : String, normalized_key : String, filter_space_id : String) -> Int32 { @voice_workspace_models.cl_resolve_channel_route_index(channel_ids, channel_space_ids, channel_norm_ids, channel_norm_public_ids, channel_norm_route_keys, raw_key, decoded_key, normalized_key, filter_space_id) }
#export_name("fsdPrepareSelectionJson")
pub fn voice_workspace_models__fsd_prepare_selection_json(raw_slices_json : String, replacement_len : Int32) -> String { @voice_workspace_models.fsd_prepare_selection_json(raw_slices_json, replacement_len) }
#export_name("fsdBuildSinglePlanJson")
pub fn voice_workspace_models__fsd_build_single_plan_json(only_json : String, valid : Bool, start : Int32, end : Int32, caret_offset : Int32, replacement : String) -> String { @voice_workspace_models.fsd_build_single_plan_json(only_json, valid, start, end, caret_offset, replacement) }
#export_name("fsdBuildMultiPlanJson")
pub fn voice_workspace_models__fsd_build_multi_plan_json(span_json : String, has_middle_barrier : Bool, valid : Bool, first_start : Int32, last_end : Int32, caret_offset : Int32, replacement : String) -> String { @voice_workspace_models.fsd_build_multi_plan_json(span_json, has_middle_barrier, valid, first_start, last_end, caret_offset, replacement) }
#export_name("ivmClamp")
pub fn voice_workspace_models__ivm_clamp(value : Double, min_v : Double, max_v : Double) -> Double { @voice_workspace_models.ivm_clamp(value, min_v, max_v) }
#export_name("ivmPanLimits")
pub fn voice_workspace_models__ivm_pan_limits(image_w : Double, image_h : Double, vp_w : Double, vp_h : Double, scale : Double) -> @voice_workspace_models.MbtPoint { @voice_workspace_models.ivm_pan_limits(image_w, image_h, vp_w, vp_h, scale) }
#export_name("ivmPinchView")
pub fn voice_workspace_models__ivm_pinch_view(start_scale : Double, start_x : Double, start_y : Double, start_anchor_x : Double, start_anchor_y : Double, anchor_x : Double, anchor_y : Double, scale : Double) -> @voice_workspace_models.MbtViewTransform { @voice_workspace_models.ivm_pinch_view(start_scale, start_x, start_y, start_anchor_x, start_anchor_y, anchor_x, anchor_y, scale) }
#export_name("ivmSettleView")
pub fn voice_workspace_models__ivm_settle_view(view_scale : Double, view_x : Double, view_y : Double, image_w : Double, image_h : Double, vp_w : Double, vp_h : Double, max_scale : Double, anchor_x : Double, anchor_y : Double) -> @voice_workspace_models.MbtViewTransform { @voice_workspace_models.ivm_settle_view(view_scale, view_x, view_y, image_w, image_h, vp_w, vp_h, max_scale, anchor_x, anchor_y) }
#export_name("ivmRubberband")
pub fn voice_workspace_models__ivm_rubberband(overshoot : Double, dimension : Double, constant : Double) -> Double { @voice_workspace_models.ivm_rubberband(overshoot, dimension, constant) }
#export_name("ivmResist")
pub fn voice_workspace_models__ivm_resist(value : Double, min_v : Double, max_v : Double, dimension : Double) -> Double { @voice_workspace_models.ivm_resist(value, min_v, max_v, dimension) }
#export_name("ivmElasticView")
pub fn voice_workspace_models__ivm_elastic_view(view_scale : Double, view_x : Double, view_y : Double, image_w : Double, image_h : Double, vp_w : Double, vp_h : Double) -> @voice_workspace_models.MbtViewTransform { @voice_workspace_models.ivm_elastic_view(view_scale, view_x, view_y, image_w, image_h, vp_w, vp_h) }
#export_name("ivmElasticScale")
pub fn voice_workspace_models__ivm_elastic_scale(scale : Double, max_scale : Double) -> Double { @voice_workspace_models.ivm_elastic_scale(scale, max_scale) }
#export_name("ivmThumbnailView")
pub fn voice_workspace_models__ivm_thumbnail_view(thumb_x : Double, thumb_y : Double, thumb_w : Double, thumb_h : Double, image_w : Double, image_h : Double) -> @voice_workspace_models.MbtViewTransform { @voice_workspace_models.ivm_thumbnail_view(thumb_x, thumb_y, thumb_w, thumb_h, image_w, image_h) }
#export_name("ivmReleaseVelocityPlan")
pub fn voice_workspace_models__ivm_release_velocity_plan(samples : FixedArray[@voice_workspace_models.MbtMotionSample], window_ms : Double) -> @voice_workspace_models.MbtReleaseVelocityPlan { @voice_workspace_models.ivm_release_velocity_plan(samples, window_ms) }
#export_name("ivmProject")
pub fn voice_workspace_models__ivm_project(velocity : Double, deceleration_rate : Double) -> Double { @voice_workspace_models.ivm_project(velocity, deceleration_rate) }
#export_name("ivmStepSpring")
pub fn voice_workspace_models__ivm_step_spring(value : Double, velocity : Double, target : Double, dt : Double, response : Double, damping : Double) -> @voice_workspace_models.MbtMotion { @voice_workspace_models.ivm_step_spring(value, velocity, target, dt, response, damping) }
#export_name("ivmStepCoast")
pub fn voice_workspace_models__ivm_step_coast(value : Double, velocity : Double, min_v : Double, max_v : Double, dt : Double, response : Double, damping : Double) -> @voice_workspace_models.MbtMotion { @voice_workspace_models.ivm_step_coast(value, velocity, min_v, max_v, dt, response, damping) }
#export_name("ivmLandingVelocity")
pub fn voice_workspace_models__ivm_landing_velocity(value : Double, target : Double, velocity : Double, response : Double) -> Double { @voice_workspace_models.ivm_landing_velocity(value, target, velocity, response) }
#export_name("ivmAdvanceChannel")
pub fn voice_workspace_models__ivm_advance_channel(value : Double, velocity : Double, mode : String, target : Double, min_v : Double, max_v : Double, response : Double, damping : Double, epsilon : Double, dt : Double) -> @voice_workspace_models.MbtChannelStepResult { @voice_workspace_models.ivm_advance_channel(value, velocity, mode, target, min_v, max_v, response, damping, epsilon, dt) }
#export_name("ivmEvaluateSpring")
pub fn voice_workspace_models__ivm_evaluate_spring(from_value : Double, from_velocity : Double, target : Double, elapsed : Double, response : Double, damping : Double) -> @voice_workspace_models.MbtMotion { @voice_workspace_models.ivm_evaluate_spring(from_value, from_velocity, target, elapsed, response, damping) }
#export_name("ivmSpringDurationMs")
pub fn voice_workspace_models__ivm_spring_duration_ms(tracks : FixedArray[@voice_workspace_models.MbtSpringTrackInput], max_ms : Double) -> Double { @voice_workspace_models.ivm_spring_duration_ms(tracks, max_ms) }
#export_name("ivmSampleImageKeyframes")
pub fn voice_workspace_models__ivm_sample_image_keyframes(x_track : @voice_workspace_models.MbtSpringTrackInput, y_track : @voice_workspace_models.MbtSpringTrackInput, scale_track : @voice_workspace_models.MbtSpringTrackInput, has_opacity : Bool, opacity_track : @voice_workspace_models.MbtSpringTrackInput, duration : Double, samples : Int32) -> FixedArray[@voice_workspace_models.MbtImageKeyframe] { @voice_workspace_models.ivm_sample_image_keyframes(x_track, y_track, scale_track, has_opacity, opacity_track, duration, samples) }
#export_name("ivmSampleOpacityKeyframes")
pub fn voice_workspace_models__ivm_sample_opacity_keyframes(track : @voice_workspace_models.MbtSpringTrackInput, duration : Double, samples : Int32) -> FixedArray[Double] { @voice_workspace_models.ivm_sample_opacity_keyframes(track, duration, samples) }
#export_name("ilIsValidFrameJson")
pub fn voice_workspace_models__il_is_valid_frame_json(raw_json : String, append_max_chars : Int32) -> Bool { @voice_workspace_models.il_is_valid_frame_json(raw_json, append_max_chars) }
#export_name("ilApplyFrameJson")
pub fn voice_workspace_models__il_apply_frame_json(held_json : String, frame_json : String, now : Double, tool_diff_max_chars : Int32) -> String { @voice_workspace_models.il_apply_frame_json(held_json, frame_json, now, tool_diff_max_chars) }
#export_name("ilClearLiveWorkJson")
pub fn voice_workspace_models__il_clear_live_work_json(worker_json : String, message_id : String, now : Double) -> String { @voice_workspace_models.il_clear_live_work_json(worker_json, message_id, now) }
#export_name("ilLiveLabel")
pub fn voice_workspace_models__il_live_label(has_entry : Bool, state : String, tool_name : String) -> String? { @voice_workspace_models.il_live_label(has_entry, state, tool_name) }
#export_name("ilResolvePhaseSince")
pub fn voice_workspace_models__il_resolve_phase_since(has_progress : Bool, progress_state : String, progress_phase_since : Double, progress_authoritative : Bool, has_working : Bool, working_is_active : Bool, working_verb : String, working_since : Double) -> @voice_workspace_models.MbtPhaseSinceResult { @voice_workspace_models.il_resolve_phase_since(has_progress, progress_state, progress_phase_since, progress_authoritative, has_working, working_is_active, working_verb, working_since) }
#export_name("ilFormatProgress")
pub fn voice_workspace_models__il_format_progress(has_progress : Bool, label : String, detail : String) -> String? { @voice_workspace_models.il_format_progress(has_progress, label, detail) }
#export_name("mctProjectJson")
pub fn voice_workspace_models__mct_project_json(input_json : String) -> String { @voice_workspace_models.mct_project_json(input_json) }
#export_name("paDayNumber")
pub fn voice_workspace_models__pa_day_number(date : String) -> Int32 { @voice_workspace_models.pa_day_number(date) }
#export_name("paDateOf")
pub fn voice_workspace_models__pa_date_of(day : Int32) -> String { @voice_workspace_models.pa_date_of(day) }
#export_name("paFormatAdminDay")
pub fn voice_workspace_models__pa_format_admin_day(date : String) -> String { @voice_workspace_models.pa_format_admin_day(date) }
#export_name("paRangeDays")
pub fn voice_workspace_models__pa_range_days(key : String) -> Int32 { @voice_workspace_models.pa_range_days(key) }
#export_name("paFirstActiveDateJson")
pub fn voice_workspace_models__pa_first_active_date_json(activity_json : String) -> String? { @voice_workspace_models.pa_first_active_date_json(activity_json) }
#export_name("paPeriodBoundsJson")
pub fn voice_workspace_models__pa_period_bounds_json(activity_json : String, range_key : String) -> @voice_workspace_models.MbtAdminPeriodBounds { @voice_workspace_models.pa_period_bounds_json(activity_json, range_key) }
#export_name("paRecentActiveDays")
pub fn voice_workspace_models__pa_recent_active_days(active_days : FixedArray[Int32], today : Int32, span : Int32) -> Int32 { @voice_workspace_models.pa_recent_active_days(active_days, today, span) }
#export_name("paActivePeopleJson")
pub fn voice_workspace_models__pa_active_people_json(users_json : String, start_day : Int32, end_day : Int32) -> Int32 { @voice_workspace_models.pa_active_people_json(users_json, start_day, end_day) }
#export_name("paPeriodFiguresJson")
pub fn voice_workspace_models__pa_period_figures_json(points_json : String, users_json : String, start_day : Int32, end_day : Int32) -> String { @voice_workspace_models.pa_period_figures_json(points_json, users_json, start_day, end_day) }
#export_name("paChange")
pub fn voice_workspace_models__pa_change(has_current : Bool, current : Double, has_previous : Bool, previous : Double) -> @voice_workspace_models.MbtAdminChangeResult { @voice_workspace_models.pa_change(has_current, current, has_previous, previous) }
#export_name("paFormatChange")
pub fn voice_workspace_models__pa_format_change(has_change : Bool, change : Double) -> String? { @voice_workspace_models.pa_format_change(has_change, change) }
#export_name("paFormatPercent")
pub fn voice_workspace_models__pa_format_percent(has_share : Bool, share : Double) -> String { @voice_workspace_models.pa_format_percent(has_share, share) }
#export_name("paRegisteredSeriesJson")
pub fn voice_workspace_models__pa_registered_series_json(points_json : String, registered : Double) -> String { @voice_workspace_models.pa_registered_series_json(points_json, registered) }
#export_name("paActivationFunnelJson")
pub fn voice_workspace_models__pa_activation_funnel_json(users_json : String, has_user_access : Bool, start_day : Int32, end_day : Int32) -> String { @voice_workspace_models.pa_activation_funnel_json(users_json, has_user_access, start_day, end_day) }
#export_name("paWeeklyRetentionJson")
pub fn voice_workspace_models__pa_weekly_retention_json(users_json : String, today : Int32, cohorts : Int32) -> String { @voice_workspace_models.pa_weekly_retention_json(users_json, today, cohorts) }
#export_name("paBucketGroupsJson")
pub fn voice_workspace_models__pa_bucket_groups_json(dates : FixedArray[String], max_bars : Int32) -> String { @voice_workspace_models.pa_bucket_groups_json(dates, max_bars) }
#export_name("paNiceCeiling")
pub fn voice_workspace_models__pa_nice_ceiling(value : Double) -> Double { @voice_workspace_models.pa_nice_ceiling(value) }
#export_name("ptmFormatDuration")
pub fn voice_workspace_models__ptm_format_duration(total_ms : Double) -> String { @voice_workspace_models.ptm_format_duration(total_ms) }
#export_name("ptmActorKey")
pub fn voice_workspace_models__ptm_actor_key(sender_instance_id : String, sender_kind : String, sender_id : String, author : String) -> String { @voice_workspace_models.ptm_actor_key(sender_instance_id, sender_kind, sender_id, author) }
#export_name("ptmResolveExplicitSubjectBlockId")
pub fn voice_workspace_models__ptm_resolve_explicit_subject_block_id(activity_subject : String, meta_subject : String, parent_message_id : String, after_message_id : String) -> String? { @voice_workspace_models.ptm_resolve_explicit_subject_block_id(activity_subject, meta_subject, parent_message_id, after_message_id) }
#export_name("ptmPlanMergeTrace")
pub fn voice_workspace_models__ptm_plan_merge_trace(existing_ids : FixedArray[String], incoming_id : String) -> @voice_workspace_models.MbtMergeTracePlan { @voice_workspace_models.ptm_plan_merge_trace(existing_ids, incoming_id) }
#export_name("ptmPlanActorGroupsJson")
pub fn voice_workspace_models__ptm_plan_actor_groups_json(input_json : String) -> String { @voice_workspace_models.ptm_plan_actor_groups_json(input_json) }
#export_name("ptmFormatActorProofLine")
pub fn voice_workspace_models__ptm_format_actor_proof_line(turn_count : Int32, duration_ms : Double, action_count : Int32, reads_total : Int32, reads_detail_label : String) -> String { @voice_workspace_models.ptm_format_actor_proof_line(turn_count, duration_ms, action_count, reads_total, reads_detail_label) }
#export_name("ptmBuildSummaryLabels")
pub fn voice_workspace_models__ptm_build_summary_labels(total_turns : Int32, total_duration_ms : Double, total_actions : Int32, total_reads : Int32, actor_labels : FixedArray[String], actor_lines : FixedArray[String]) -> @voice_workspace_models.MbtProofSummaryLabels { @voice_workspace_models.ptm_build_summary_labels(total_turns, total_duration_ms, total_actions, total_reads, actor_labels, actor_lines) }
#export_name("svcIsOpenVoicePage")
pub fn voice_workspace_models__svc_is_open_voice_page(access_mode : String) -> Bool { @voice_workspace_models.svc_is_open_voice_page(access_mode) }
#export_name("svcIsOpenVoiceChannel")
pub fn voice_workspace_models__svc_is_open_voice_channel(mode : String) -> Bool { @voice_workspace_models.svc_is_open_voice_channel(mode) }
#export_name("svcEstimateRealtimeTokens")
pub fn voice_workspace_models__svc_estimate_realtime_tokens(text : String) -> Int32 { @voice_workspace_models.svc_estimate_realtime_tokens(text) }
#export_name("svcToMessageEntryJson")
pub fn voice_workspace_models__svc_to_message_entry_json(msg_json : String, include_author_user_id : Bool, is_activity : Bool) -> String { @voice_workspace_models.svc_to_message_entry_json(msg_json, include_author_user_id, is_activity) }
#export_name("svcFormatSpaceDirectoryJson")
pub fn voice_workspace_models__svc_format_space_directory_json(input_json : String) -> String { @voice_workspace_models.svc_format_space_directory_json(input_json) }
#export_name("svcFormatChannelContentJson")
pub fn voice_workspace_models__svc_format_channel_content_json(input_json : String) -> FixedArray[String] { @voice_workspace_models.svc_format_channel_content_json(input_json) }
#export_name("svcFormatPageContent")
pub fn voice_workspace_models__svc_format_page_content(page_id : String, page_title : String, markdown : String, token_budget : Int32, max_item_chars : Int32) -> FixedArray[String] { @voice_workspace_models.svc_format_page_content(page_id, page_title, markdown, token_budget, max_item_chars) }
#export_name("svcDiffPageDocument")
pub fn voice_workspace_models__svc_diff_page_document(has_previous : Bool, previous_text : String, next_text : String, page_title : String) -> String? { @voice_workspace_models.svc_diff_page_document(has_previous, previous_text, next_text, page_title) }
#export_name("svcResolveVoiceTargetIndex")
pub fn voice_workspace_models__svc_resolve_voice_target_index(query : String, ids : FixedArray[String], names : FixedArray[String], strip_hash : Bool) -> Int32 { @voice_workspace_models.svc_resolve_voice_target_index(query, ids, names, strip_hash) }
#export_name("svcFormatToolReadResult")
pub fn voice_workspace_models__svc_format_tool_read_result(label : String, blocks : FixedArray[String]) -> String { @voice_workspace_models.svc_format_tool_read_result(label, blocks) }
#export_name("svdIsCurrentChannelAlias")
pub fn voice_workspace_models__svd_is_current_channel_alias(target : String) -> Bool { @voice_workspace_models.svd_is_current_channel_alias(target) }
#export_name("svdPlanWatchDirectiveJson")
pub fn voice_workspace_models__svd_plan_watch_directive_json(target_text : String, has_watcher : Bool, voice_channel_id : String, channels_json : String, pages_json : String) -> String { @voice_workspace_models.svd_plan_watch_directive_json(target_text, has_watcher, voice_channel_id, channels_json, pages_json) }
#export_name("svdFormatWatchStartedReply")
pub fn voice_workspace_models__svd_format_watch_started_reply(label : String, id : String, mode : String) -> String { @voice_workspace_models.svd_format_watch_started_reply(label, id, mode) }
#export_name("svdFormatUnwatchReply")
pub fn voice_workspace_models__svd_format_unwatch_reply(removed_labels : FixedArray[String], remaining : Int32) -> @voice_workspace_models.MbtUnwatchReply { @voice_workspace_models.svd_format_unwatch_reply(removed_labels, remaining) }
#export_name("svdPlanSendStageJson")
pub fn voice_workspace_models__svd_plan_send_stage_json(active_surface_kind : String, active_surface_id : String, active_surface_title : String, active_channel_id : String, focused_block_id : String, directive_text : String, channels_json : String) -> String { @voice_workspace_models.svd_plan_send_stage_json(active_surface_kind, active_surface_id, active_surface_title, active_channel_id, focused_block_id, directive_text, channels_json) }
#export_name("svwNormalizeBody")
pub fn voice_workspace_models__svw_normalize_body(raw : String) -> String { @voice_workspace_models.svw_normalize_body(raw) }
#export_name("svwNormalizeTokenList")
pub fn voice_workspace_models__svw_normalize_token_list(values : FixedArray[String]) -> FixedArray[String] { @voice_workspace_models.svw_normalize_token_list(values) }
#export_name("svwClampIntervalSeconds")
pub fn voice_workspace_models__svw_clamp_interval_seconds(mode : String, has_raw : Bool, raw : Double) -> Int32 { @voice_workspace_models.svw_clamp_interval_seconds(mode, has_raw, raw) }
#export_name("svwDescribeWatchTargets")
pub fn voice_workspace_models__svw_describe_watch_targets(scope : String, channel_display_names : FixedArray[String], page_display_titles : FixedArray[String]) -> FixedArray[String] { @voice_workspace_models.svw_describe_watch_targets(scope, channel_display_names, page_display_titles) }
#export_name("svwBuildWatchLabel")
pub fn voice_workspace_models__svw_build_watch_label(custom_label : String, targets : FixedArray[String]) -> String { @voice_workspace_models.svw_build_watch_label(custom_label, targets) }
#export_name("svwMatchesWatchFilters")
pub fn voice_workspace_models__svw_matches_watch_filters(authors : FixedArray[String], keywords : FixedArray[String], candidate_author : String, haystack : String) -> Bool { @voice_workspace_models.svw_matches_watch_filters(authors, keywords, candidate_author, haystack) }
#export_name("svwIsRemoveAllTarget")
pub fn voice_workspace_models__svw_is_remove_all_target(target : String) -> Bool { @voice_workspace_models.svw_is_remove_all_target(target) }
#export_name("svwMatchesRemoveTarget")
pub fn voice_workspace_models__svw_matches_remove_target(target : String, watch_id : String, label : String, channel_ids : FixedArray[String], channel_names : FixedArray[String], page_ids : FixedArray[String], page_titles : FixedArray[String]) -> Bool { @voice_workspace_models.svw_matches_remove_target(target, watch_id, label, channel_ids, channel_names, page_ids, page_titles) }
#export_name("svwSelectPollBatch")
pub fn voice_workspace_models__svw_select_poll_batch(candidate_ids : FixedArray[String], cursor : Int32, limit : Int32) -> @voice_workspace_models.MbtPollBatchResult { @voice_workspace_models.svw_select_poll_batch(candidate_ids, cursor, limit) }
#export_name("svwFormatChannelUpdate")
pub fn voice_workspace_models__svw_format_channel_update(channel_id : String, channel_name : String, msg_id : String, has_seq : Bool, seq : Int32, author : String, normalized : String, is_edit : Bool) -> @voice_workspace_models.MbtFormattedWatchUpdate { @voice_workspace_models.svw_format_channel_update(channel_id, channel_name, msg_id, has_seq, seq, author, normalized, is_edit) }
#export_name("svwFormatPageUpdate")
pub fn voice_workspace_models__svw_format_page_update(page_id : String, title : String, has_rev : Bool, rev : Int32, diff : String) -> @voice_workspace_models.MbtFormattedWatchUpdate { @voice_workspace_models.svw_format_page_update(page_id, title, has_rev, rev, diff) }
#export_name("svwFormatOverviewUpdate")
pub fn voice_workspace_models__svw_format_overview_update(page_id : String, title : String, rev : Int32, authors : FixedArray[String], text : String) -> @voice_workspace_models.MbtFormattedWatchUpdate { @voice_workspace_models.svw_format_overview_update(page_id, title, rev, authors, text) }
#export_name("svwFormatWaitingRequestUpdate")
pub fn voice_workspace_models__svw_format_waiting_request_update(req_id : String, channel_name : String, page_name : String, title : String) -> @voice_workspace_models.MbtFormattedWatchUpdate { @voice_workspace_models.svw_format_waiting_request_update(req_id, channel_name, page_name, title) }
#export_name("svwCheckResourceChanged")
pub fn voice_workspace_models__svw_check_resource_changed(scope : String, resource : String) -> @voice_workspace_models.MbtResourceChangedPlan { @voice_workspace_models.svw_check_resource_changed(scope, resource) }
#export_name("svwBuildAnnouncementJson")
pub fn voice_workspace_models__svw_build_announcement_json(input_json : String) -> String { @voice_workspace_models.svw_build_announcement_json(input_json) }
#export_name("vscBuildHandoffSurface")
pub fn voice_workspace_models__vsc_build_handoff_surface(mode : String, surface_kind : String, surface_id : String, surface_is_restricted : Bool, has_anchored_channel : Bool, anchored_channel_id : String) -> @voice_workspace_models.MbtHandoffSurface { @voice_workspace_models.vsc_build_handoff_surface(mode, surface_kind, surface_id, surface_is_restricted, has_anchored_channel, anchored_channel_id) }
#export_name("vscHasExplicitMention")
pub fn voice_workspace_models__vsc_has_explicit_mention(task : String) -> Bool { @voice_workspace_models.vsc_has_explicit_mention(task) }
#export_name("vscParseSummonLabels")
pub fn voice_workspace_models__vsc_parse_summon_labels(summon : String) -> @voice_workspace_models.MbtSummonLabels { @voice_workspace_models.vsc_parse_summon_labels(summon) }
#export_name("vscSelectBackingAgentIndexJson")
pub fn voice_workspace_models__vsc_select_backing_agent_index_json(registrations_json : String, user_id : String, voice_machine_id : String) -> Int32 { @voice_workspace_models.vsc_select_backing_agent_index_json(registrations_json, user_id, voice_machine_id) }
#export_name("vscSelectChannelActiveAgentSummonJson")
pub fn voice_workspace_models__vsc_select_channel_active_agent_summon_json(messages_json : String) -> String? { @voice_workspace_models.vsc_select_channel_active_agent_summon_json(messages_json) }
#export_name("vscFormatTranscriptBlockJson")
pub fn voice_workspace_models__vsc_format_transcript_block_json(turns_json : String, max_chars : Int32) -> String { @voice_workspace_models.vsc_format_transcript_block_json(turns_json, max_chars) }
#export_name("vscFormatChannelTaskBody")
pub fn voice_workspace_models__vsc_format_channel_task_body(summon : String, task : String) -> String { @voice_workspace_models.vsc_format_channel_task_body(summon, task) }
#export_name("vscStripCodeFences")
pub fn voice_workspace_models__vsc_strip_code_fences(raw_body : String) -> String { @voice_workspace_models.vsc_strip_code_fences(raw_body) }
#export_name("vscCleanSpeechText")
pub fn voice_workspace_models__vsc_clean_speech_text(unwrapped_text : String, max_chars : Int32) -> String { @voice_workspace_models.vsc_clean_speech_text(unwrapped_text, max_chars) }
#export_name("vscIsTargetChannelWriteAllowed")
pub fn voice_workspace_models__vsc_is_target_channel_write_allowed(mode : String, channel_is_restricted : Bool, open_write_allowed : Bool) -> Bool { @voice_workspace_models.vsc_is_target_channel_write_allowed(mode, channel_is_restricted, open_write_allowed) }
#export_name("vscIsBlockedByRestricted")
pub fn voice_workspace_models__vsc_is_blocked_by_restricted(mode : String, channel_is_restricted : Bool, open_write_allowed : Bool, surface_is_restricted : Bool) -> Bool { @voice_workspace_models.vsc_is_blocked_by_restricted(mode, channel_is_restricted, open_write_allowed, surface_is_restricted) }
#export_name("vscIsConflictError")
pub fn voice_workspace_models__vsc_is_conflict_error(status : Int32, code : String) -> Bool { @voice_workspace_models.vsc_is_conflict_error(status, code) }
#export_name("vscShouldBufferOpeningGreeting")
pub fn voice_workspace_models__vsc_should_buffer_opening_greeting(role : String, has_user_spoken : Bool, has_transcript_msg_id : Bool, mode : String, has_channel : Bool, has_ensure_promise : Bool) -> Bool { @voice_workspace_models.vsc_should_buffer_opening_greeting(role, has_user_spoken, has_transcript_msg_id, mode, has_channel, has_ensure_promise) }
#export_name("vscSupersedeHandoffIndices")
pub fn voice_workspace_models__vsc_supersede_handoff_indices(handoff_ids : FixedArray[String], statuses : FixedArray[String], except_handoff_id : String) -> FixedArray[Int32] { @voice_workspace_models.vsc_supersede_handoff_indices(handoff_ids, statuses, except_handoff_id) }
#export_name("vscEvaluateReceiptJson")
pub fn voice_workspace_models__vsc_evaluate_receipt_json(receipt_json : String, task_id : String, call_id : String, has_voice_action : Bool, voice_action_kind : String, voice_action_call_id : String, voice_action_handoff_id : String) -> String { @voice_workspace_models.vsc_evaluate_receipt_json(receipt_json, task_id, call_id, has_voice_action, voice_action_kind, voice_action_call_id, voice_action_handoff_id) }
#export_name("vscClassifyObservedMessageJson")
pub fn voice_workspace_models__vsc_classify_observed_message_json(input_json : String) -> String { @voice_workspace_models.vsc_classify_observed_message_json(input_json) }
#export_name("wspIsOlderThan")
pub fn voice_workspace_models__wsp_is_older_than(parsed_time_ms : Double, now_ms : Double, max_age_ms : Double) -> Bool { @voice_workspace_models.wsp_is_older_than(parsed_time_ms, now_ms, max_age_ms) }
#export_name("wspIsMachineOffline")
pub fn voice_workspace_models__wsp_is_machine_offline(status : String, offline_reason : String) -> Bool { @voice_workspace_models.wsp_is_machine_offline(status, offline_reason) }
#export_name("wspPresenceDisplayStatus")
pub fn voice_workspace_models__wsp_presence_display_status(status : String, rest : String, offline_reason : String) -> String { @voice_workspace_models.wsp_presence_display_status(status, rest, offline_reason) }
#export_name("wspPresenceStatusLabel")
pub fn voice_workspace_models__wsp_presence_status_label(status : String, rest : String, activity : String, offline_reason : String) -> String { @voice_workspace_models.wsp_presence_status_label(status, rest, activity, offline_reason) }
#export_name("wspAgentInstancePresenceLabel")
pub fn voice_workspace_models__wsp_agent_instance_presence_label(status : String, rest : String, activity : String, offline_reason : String, usage_limit_severity : String) -> String { @voice_workspace_models.wsp_agent_instance_presence_label(status, rest, activity, offline_reason, usage_limit_severity) }
#export_name("wspIsTraceDeltaPhase")
pub fn voice_workspace_models__wsp_is_trace_delta_phase(phase : String) -> Bool { @voice_workspace_models.wsp_is_trace_delta_phase(phase) }
#export_name("wspIsAgentTraceEvent")
pub fn voice_workspace_models__wsp_is_agent_trace_event(event_channel_id : String, event_instance_id : String, event_agent_id : String, event_target_agent_id : String, event_agent_name : String, target_channel_id : String, target_instance_scoped : Bool, target_instance_ids : FixedArray[String], target_exact_instance_ids : FixedArray[String], target_id : String, target_name : String, ignore_instance_scope : Bool) -> Bool { @voice_workspace_models.wsp_is_agent_trace_event(event_channel_id, event_instance_id, event_agent_id, event_target_agent_id, event_agent_name, target_channel_id, target_instance_scoped, target_instance_ids, target_exact_instance_ids, target_id, target_name, ignore_instance_scope) }
#export_name("wspSortWorkEventIndices")
pub fn voice_workspace_models__wsp_sort_work_event_indices(is_work_flags : FixedArray[Bool], timestamps : FixedArray[Double]) -> FixedArray[Int32] { @voice_workspace_models.wsp_sort_work_event_indices(is_work_flags, timestamps) }
#export_name("wspAgentInstanceDisplayStatus")
pub fn voice_workspace_models__wsp_agent_instance_display_status(has_instance : Bool, inst_status : String, inst_rest : String, inst_offline_reason : String, is_live_status : Bool, runtime_waiting : Bool, runtime_retrying : Bool, fallback_status : String, has_agent_id : Bool, latest_phase : String) -> String { @voice_workspace_models.wsp_agent_instance_display_status(has_instance, inst_status, inst_rest, inst_offline_reason, is_live_status, runtime_waiting, runtime_retrying, fallback_status, has_agent_id, latest_phase) }
#export_name("wspPartitionChannelEventIndicesJson")
pub fn voice_workspace_models__wsp_partition_channel_event_indices_json(event_channel_ids : FixedArray[String], wanted_channel_ids : FixedArray[String]) -> String { @voice_workspace_models.wsp_partition_channel_event_indices_json(event_channel_ids, wanted_channel_ids) }
