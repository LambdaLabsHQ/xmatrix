#export_name("atWebProxyPath")
pub fn relay_and_lib_models__at_web_proxy_path(hub_path : String) -> String { @relay_and_lib_models.at_web_proxy_path(hub_path) }
#export_name("atClassifyErrorPayload")
pub fn relay_and_lib_models__at_classify_error_payload(has_error_msg : Bool, error_msg : String, has_code : Bool, code : String, has_retryable : Bool, retryable_val : Bool, fallback : String, status : Int32) -> @relay_and_lib_models.MbtApiErrorPlan { @relay_and_lib_models.at_classify_error_payload(has_error_msg, error_msg, has_code, code, has_retryable, retryable_val, fallback, status) }
#export_name("atShouldFallbackDirectPut")
pub fn relay_and_lib_models__at_should_fallback_direct_put(is_api_error : Bool, status : Int32, code : String, direct_confirmed : Bool) -> Bool { @relay_and_lib_models.at_should_fallback_direct_put(is_api_error, status, code, direct_confirmed) }
#export_name("atHashProgressPercent")
pub fn relay_and_lib_models__at_hash_progress_percent(raw_percent : Double) -> Int32 { @relay_and_lib_models.at_hash_progress_percent(raw_percent) }
#export_name("atUploadProgressPercent")
pub fn relay_and_lib_models__at_upload_progress_percent(loaded_bytes : Double, total_bytes : Double) -> Int32 { @relay_and_lib_models.at_upload_progress_percent(loaded_bytes, total_bytes) }
#export_name("atPlanMultipartUpload")
pub fn relay_and_lib_models__at_plan_multipart_upload(file_size : Double, expected_part_bytes : Double, expected_part_count : Int32, status_part_bytes : Double, status_part_count : Double, status_uploaded_parts : Double, has_uploaded_part_numbers : Bool, uploaded_part_numbers : FixedArray[Double], parallel_parts_flag : Bool, hash_part_bytes : Double, hash_part_states_len : Int32, max_concurrency : Int32) -> @relay_and_lib_models.MbtMultipartPlan { @relay_and_lib_models.at_plan_multipart_upload(file_size, expected_part_bytes, expected_part_count, status_part_bytes, status_part_count, status_uploaded_parts, has_uploaded_part_numbers, uploaded_part_numbers, parallel_parts_flag, hash_part_bytes, hash_part_states_len, max_concurrency) }
#export_name("atDedupeAttachmentIndices")
pub fn relay_and_lib_models__at_dedupe_attachment_indices(attachment_ids : FixedArray[String]) -> FixedArray[Int32] { @relay_and_lib_models.at_dedupe_attachment_indices(attachment_ids) }
#export_name("atMediaCacheKey")
pub fn relay_and_lib_models__at_media_cache_key(channel_id : String, message_id : String, attachment_id : String) -> String { @relay_and_lib_models.at_media_cache_key(channel_id, message_id, attachment_id) }
#export_name("atMediaCacheLimits")
pub fn relay_and_lib_models__at_media_cache_limits(is_coarse_mobile : Bool) -> @relay_and_lib_models.MbtMediaCacheLimits { @relay_and_lib_models.at_media_cache_limits(is_coarse_mobile) }
#export_name("atShouldUseParallelDownload")
pub fn relay_and_lib_models__at_should_use_parallel_download(expected_size : Double, is_coarse_mobile : Bool) -> Bool { @relay_and_lib_models.at_should_use_parallel_download(expected_size, is_coarse_mobile) }
#export_name("atResolveStreamUrl")
pub fn relay_and_lib_models__at_resolve_stream_url(has_direct_origin : Bool, direct_origin : String, is_ios : Bool, hub_stream_path : String, web_stream_path : String, ticket : String) -> String { @relay_and_lib_models.at_resolve_stream_url(has_direct_origin, direct_origin, is_ios, hub_stream_path, web_stream_path, ticket) }
#export_name("atPlanParallelRanges")
pub fn relay_and_lib_models__at_plan_parallel_ranges(url : String, expected_size : Double, chunk_bytes_in : Double, concurrency_in : Int32) -> @relay_and_lib_models.MbtRangeDownloadPlan { @relay_and_lib_models.at_plan_parallel_ranges(url, expected_size, chunk_bytes_in, concurrency_in) }
#export_name("atClassifyRangeStatus")
pub fn relay_and_lib_models__at_classify_range_status(status : Int32, total_ranges : Int32, attempt : Int32, max_attempts : Int32) -> String { @relay_and_lib_models.at_classify_range_status(status, total_ranges, attempt, max_attempts) }
#export_name("atParseProductMediaHeaders")
pub fn relay_and_lib_models__at_parse_product_media_headers(hdr_id : String, hdr_name : String, hdr_content_type : String, hdr_version : Double, hdr_attachment_size : Double, hdr_content_length : Double, request_attachment_id : String, body_type : String, body_size : Double) -> @relay_and_lib_models.MbtParsedMediaHeaders { @relay_and_lib_models.at_parse_product_media_headers(hdr_id, hdr_name, hdr_content_type, hdr_version, hdr_attachment_size, hdr_content_length, request_attachment_id, body_type, body_size) }
#export_name("atCacheEvictionExcessCount")
pub fn relay_and_lib_models__at_cache_eviction_excess_count(key_count : Int32, is_coarse_mobile : Bool) -> Int32 { @relay_and_lib_models.at_cache_eviction_excess_count(key_count, is_coarse_mobile) }
#export_name("atValidateStreamTicket")
pub fn relay_and_lib_models__at_validate_stream_ticket(raw_ticket : String, expires_at_ms : Double, has_att_id : Bool, has_att_mime : Bool, att_size : Double) -> @relay_and_lib_models.MbtStreamTicketValidation { @relay_and_lib_models.at_validate_stream_ticket(raw_ticket, expires_at_ms, has_att_id, has_att_mime, att_size) }
#export_name("atIsClientHttpStatus")
pub fn relay_and_lib_models__at_is_client_http_status(has_status : Bool, status : Int32) -> Bool { @relay_and_lib_models.at_is_client_http_status(has_status, status) }
#export_name("arResolveAccountUrl")
pub fn relay_and_lib_models__ar_resolve_account_url(hub_url : String, auth_origin : String, through_app : Bool, has_window : Bool, window_origin : String, shares_site : Bool, native_auth_route : String, browser_auth_route : String) -> String { @relay_and_lib_models.ar_resolve_account_url(hub_url, auth_origin, through_app, has_window, window_origin, shares_site, native_auth_route, browser_auth_route) }
#export_name("arSignInStep")
pub fn relay_and_lib_models__ar_sign_in_step(two_factor_redirect : Bool) -> String { @relay_and_lib_models.ar_sign_in_step(two_factor_redirect) }
#export_name("arIsPasskeyCancelCode")
pub fn relay_and_lib_models__ar_is_passkey_cancel_code(code : String) -> Bool { @relay_and_lib_models.ar_is_passkey_cancel_code(code) }
#export_name("arEmailsMatch")
pub fn relay_and_lib_models__ar_emails_match(a : String, b : String) -> Bool { @relay_and_lib_models.ar_emails_match(a, b) }
#export_name("arExpiresAtSeconds")
pub fn relay_and_lib_models__ar_expires_at_seconds(epoch_ms : Double) -> Double { @relay_and_lib_models.ar_expires_at_seconds(epoch_ms) }
#export_name("arClassifySessionCheck")
pub fn relay_and_lib_models__ar_classify_session_check(has_user_id : Bool, has_user_email : Bool, has_jwt : Bool, through_app : Bool) -> String { @relay_and_lib_models.ar_classify_session_check(has_user_id, has_user_email, has_jwt, through_app) }
#export_name("arFilterOAuthPrompt")
pub fn relay_and_lib_models__ar_filter_oauth_prompt(raw_prompt : String) -> String { @relay_and_lib_models.ar_filter_oauth_prompt(raw_prompt) }
#export_name("arSplitOAuthScopes")
pub fn relay_and_lib_models__ar_split_oauth_scopes(raw : String) -> FixedArray[String] { @relay_and_lib_models.ar_split_oauth_scopes(raw) }
#export_name("arCompareReleaseVersions")
pub fn relay_and_lib_models__ar_compare_release_versions(left : String, right : String) -> Int32 { @relay_and_lib_models.ar_compare_release_versions(left, right) }
#export_name("arSelectLatestPublishedReleaseIndex")
pub fn relay_and_lib_models__ar_select_latest_published_release_index(tags : FixedArray[String], drafts : FixedArray[Bool], prereleases : FixedArray[Bool], eligibles : FixedArray[Bool], tag_prefix : String) -> Int32 { @relay_and_lib_models.ar_select_latest_published_release_index(tags, drafts, prereleases, eligibles, tag_prefix) }
#export_name("arParseStableWaveNumber")
pub fn relay_and_lib_models__ar_parse_stable_wave_number(version : String, ref_str : String) -> Int32 { @relay_and_lib_models.ar_parse_stable_wave_number(version, ref_str) }
#export_name("arSortStableWaveTags")
pub fn relay_and_lib_models__ar_sort_stable_wave_tags(version : String, refs : FixedArray[String]) -> FixedArray[String] { @relay_and_lib_models.ar_sort_stable_wave_tags(version, refs) }
#export_name("arHasCompleteDesktopMacAssets")
pub fn relay_and_lib_models__ar_has_complete_desktop_mac_assets(tag_name : String, asset_names : FixedArray[String]) -> Bool { @relay_and_lib_models.ar_has_complete_desktop_mac_assets(tag_name, asset_names) }
#export_name("arOrderedReleaseNoteFiles")
pub fn relay_and_lib_models__ar_ordered_release_note_files(present_files : FixedArray[String]) -> FixedArray[String] { @relay_and_lib_models.ar_ordered_release_note_files(present_files) }
#export_name("arAssembleAuthoredReleaseNotes")
pub fn relay_and_lib_models__ar_assemble_authored_release_notes(part_files : FixedArray[String], part_texts : FixedArray[String]) -> String { @relay_and_lib_models.ar_assemble_authored_release_notes(part_files, part_texts) }
#export_name("erIsVersionedStaticAssetPath")
pub fn relay_and_lib_models__er_is_versioned_static_asset_path(pathname : String) -> Bool { @relay_and_lib_models.er_is_versioned_static_asset_path(pathname) }
#export_name("erHasExpectedStaticAssetMime")
pub fn relay_and_lib_models__er_has_expected_static_asset_mime(pathname : String, content_type : String) -> Bool { @relay_and_lib_models.er_has_expected_static_asset_mime(pathname, content_type) }
#export_name("erClassifyAssetProbeResponse")
pub fn relay_and_lib_models__er_classify_asset_probe_response(http_status : Int32, response_ok : Bool, current_build_id : String, response_build_id : String, pathname : String, content_type : String) -> @relay_and_lib_models.MbtProbeAssetDecision { @relay_and_lib_models.er_classify_asset_probe_response(http_status, response_ok, current_build_id, response_build_id, pathname, content_type) }
#export_name("erClassifyLiveBuildPayload")
pub fn relay_and_lib_models__er_classify_live_build_payload(current_build_id : String, latest_build_id : String) -> String { @relay_and_lib_models.er_classify_live_build_payload(current_build_id, latest_build_id) }
#export_name("erClassifyResourceTag")
pub fn relay_and_lib_models__er_classify_resource_tag(raw_tag : String) -> @relay_and_lib_models.MbtResourceFailureSpec { @relay_and_lib_models.er_classify_resource_tag(raw_tag) }
#export_name("erIsScreenBoundaryEvent")
pub fn relay_and_lib_models__er_is_screen_boundary_event(has_boundary_mechanism : Bool, operation_tag : String) -> Bool { @relay_and_lib_models.er_is_screen_boundary_event(has_boundary_mechanism, operation_tag) }
#export_name("erShouldDropResourceByBuild")
pub fn relay_and_lib_models__er_should_drop_resource_by_build(build_status : String, versioned_asset : Bool) -> Bool { @relay_and_lib_models.er_should_drop_resource_by_build(build_status, versioned_asset) }
#export_name("erClassifyResourceProbeOutcome")
pub fn relay_and_lib_models__er_classify_resource_probe_outcome(probe_status : String) -> String { @relay_and_lib_models.er_classify_resource_probe_outcome(probe_status) }
#export_name("erShouldAcceptResourceError")
pub fn relay_and_lib_models__er_should_accept_resource_error(unloading : Bool, is_signed_in : Bool, is_online : Bool, report_count : Int32, has_last_sent : Bool, last_sent_at : Double, now_ms : Double) -> Bool { @relay_and_lib_models.er_should_accept_resource_error(unloading, is_signed_in, is_online, report_count, has_last_sent, last_sent_at, now_ms) }
#export_name("erNormalizeServiceWorkerError")
pub fn relay_and_lib_models__er_normalize_service_worker_error(raw_kind : String, raw_path : String) -> @relay_and_lib_models.MbtSwErrorNormalized { @relay_and_lib_models.er_normalize_service_worker_error(raw_kind, raw_path) }
#export_name("erClassifyDeliveryStatus")
pub fn relay_and_lib_models__er_classify_delivery_status(has_status : Bool, status_code : Int32) -> String { @relay_and_lib_models.er_classify_delivery_status(has_status, status_code) }
#export_name("erClampStackFrames")
pub fn relay_and_lib_models__er_clamp_stack_frames(count : Int32) -> Int32 { @relay_and_lib_models.er_clamp_stack_frames(count) }
#export_name("erIsRecentWindow")
pub fn relay_and_lib_models__er_is_recent_window(recorded_at : Double, now_ms : Double, window_ms : Double) -> Bool { @relay_and_lib_models.er_is_recent_window(recorded_at, now_ms, window_ms) }
#export_name("erDecideBoundaryDelivery")
pub fn relay_and_lib_models__er_decide_boundary_delivery(outcome : String) -> String { @relay_and_lib_models.er_decide_boundary_delivery(outcome) }
#export_name("eeIsAppConversationPath")
pub fn relay_and_lib_models__ee_is_app_conversation_path(path : String) -> Bool { @relay_and_lib_models.ee_is_app_conversation_path(path) }
#export_name("eeIsAppConversationOpenPath")
pub fn relay_and_lib_models__ee_is_app_conversation_open_path(path : String) -> Bool { @relay_and_lib_models.ee_is_app_conversation_open_path(path) }
#export_name("eeIsValidMessageId")
pub fn relay_and_lib_models__ee_is_valid_message_id(id : String) -> Bool { @relay_and_lib_models.ee_is_valid_message_id(id) }
#export_name("eeIsValidClientMessageId")
pub fn relay_and_lib_models__ee_is_valid_client_message_id(id : String) -> Bool { @relay_and_lib_models.ee_is_valid_client_message_id(id) }
#export_name("eeIsPlayBucket")
pub fn relay_and_lib_models__ee_is_play_bucket(s : String) -> Bool { @relay_and_lib_models.ee_is_play_bucket(s) }
#export_name("eeFormatEmbedTitle")
pub fn relay_and_lib_models__ee_format_embed_title(raw : String) -> String { @relay_and_lib_models.ee_format_embed_title(raw) }
#export_name("eeValidateUser")
pub fn relay_and_lib_models__ee_validate_user(has_id : Bool, id : String, has_email : Bool, email : String, has_name : Bool, name : String, has_avatar : Bool, avatar : String) -> @relay_and_lib_models.MbtEmbedUserResult { @relay_and_lib_models.ee_validate_user(has_id, id, has_email, email, has_name, name, has_avatar, avatar) }
#export_name("eeClassifySessionReply")
pub fn relay_and_lib_models__ee_classify_session_reply(msg_type : String, has_token : Bool, token_len : Int32) -> String { @relay_and_lib_models.ee_classify_session_reply(msg_type, has_token, token_len) }
#export_name("eeValidateOpenedChannel")
pub fn relay_and_lib_models__ee_validate_opened_channel(id : String, space_id : String, path : String, serialized_len : Int32) -> Bool { @relay_and_lib_models.ee_validate_opened_channel(id, space_id, path, serialized_len) }
#export_name("eeIsPlayConsoleUrl")
pub fn relay_and_lib_models__ee_is_play_console_url(protocol : String, hostname : String, pathname : String) -> Bool { @relay_and_lib_models.ee_is_play_console_url(protocol, hostname, pathname) }
#export_name("eeFilterPlayBuckets")
pub fn relay_and_lib_models__ee_filter_play_buckets(raw_buckets : FixedArray[String]) -> FixedArray[String] { @relay_and_lib_models.ee_filter_play_buckets(raw_buckets) }
#export_name("eeClampPendingSends")
pub fn relay_and_lib_models__ee_clamp_pending_sends(count : Double) -> Int32 { @relay_and_lib_models.ee_clamp_pending_sends(count) }
#export_name("eeClampContentHeight")
pub fn relay_and_lib_models__ee_clamp_content_height(height : Double) -> Int32 { @relay_and_lib_models.ee_clamp_content_height(height) }
#export_name("eeParsePositiveIntParam")
pub fn relay_and_lib_models__ee_parse_positive_int_param(raw : String) -> Int32 { @relay_and_lib_models.ee_parse_positive_int_param(raw) }
#export_name("eeIsPlainLeftClick")
pub fn relay_and_lib_models__ee_is_plain_left_click(button : Int32, meta_key : Bool, ctrl_key : Bool, shift_key : Bool, alt_key : Bool) -> Bool { @relay_and_lib_models.ee_is_plain_left_click(button, meta_key, ctrl_key, shift_key, alt_key) }
#export_name("eeBuildStageQuote")
pub fn relay_and_lib_models__ee_build_stage_quote(raw_text : String, clean_href : String, fallback_host : String, raw_label : String, has_html : Bool, raw_html : String, has_id : Bool, raw_id : Double, now_ms : Double) -> @relay_and_lib_models.MbtStageQuoteResult { @relay_and_lib_models.ee_build_stage_quote(raw_text, clean_href, fallback_host, raw_label, has_html, raw_html, has_id, raw_id, now_ms) }
#export_name("eeValidateStartConversation")
pub fn relay_and_lib_models__ee_validate_start_conversation(id : String, body : String, has_request_key : Bool, request_key : String, has_client_message_id : Bool, client_message_id : String, has_raw_question : Bool, raw_question_len : Int32, has_title : Bool, raw_title : String, has_space_id : Bool, space_id : String, has_label : Bool, raw_label : String) -> @relay_and_lib_models.MbtStartConvValidation { @relay_and_lib_models.ee_validate_start_conversation(id, body, has_request_key, request_key, has_client_message_id, client_message_id, has_raw_question, raw_question_len, has_title, raw_title, has_space_id, space_id, has_label, raw_label) }
#export_name("eeFilterRecentItems")
pub fn relay_and_lib_models__ee_filter_recent_items(paths : FixedArray[String], clean_hrefs : FixedArray[String], raw_titles : FixedArray[String]) -> FixedArray[@relay_and_lib_models.MbtRecentItem] { @relay_and_lib_models.ee_filter_recent_items(paths, clean_hrefs, raw_titles) }
#export_name("eeFilterBoundTabs")
pub fn relay_and_lib_models__ee_filter_bound_tabs(tab_ids : FixedArray[Double], clean_hrefs : FixedArray[String], raw_titles : FixedArray[String], currents : FixedArray[Bool], actives : FixedArray[Bool]) -> FixedArray[@relay_and_lib_models.MbtBoundTabItem] { @relay_and_lib_models.ee_filter_bound_tabs(tab_ids, clean_hrefs, raw_titles, currents, actives) }
#export_name("eeClassifyDeliverSignIn")
pub fn relay_and_lib_models__ee_classify_deliver_sign_in(has_last_error : Bool, last_error_msg : String, response_ok : Bool, has_resp_error : Bool, resp_error : String) -> @relay_and_lib_models.MbtDeliverSignInResult { @relay_and_lib_models.ee_classify_deliver_sign_in(has_last_error, last_error_msg, response_ok, has_resp_error, resp_error) }
#export_name("eeValidateEarlyInput")
pub fn relay_and_lib_models__ee_validate_early_input(text_len : Int32, want_focus : Bool, shell_composing : Bool, append_at_end : Bool) -> @relay_and_lib_models.MbtEarlyInputDecision { @relay_and_lib_models.ee_validate_early_input(text_len, want_focus, shell_composing, append_at_end) }
#export_name("mpParsePendingNotionSession")
pub fn relay_and_lib_models__mp_parse_pending_notion_session(raw : String, now_ms : Double) -> @relay_and_lib_models.MbtNotionSessionParsed { @relay_and_lib_models.mp_parse_pending_notion_session(raw, now_ms) }
#export_name("mpBuildWrapSourceKey")
pub fn relay_and_lib_models__mp_build_wrap_source_key(parent_page_id : String, wrap_in_root_title : String) -> String { @relay_and_lib_models.mp_build_wrap_source_key(parent_page_id, wrap_in_root_title) }
#export_name("mpFormatMigrationFinish")
pub fn relay_and_lib_models__mp_format_migration_finish(verb : String, failed_count : Int32, created : Int32, updated : Int32, skipped : Int32, unchanged : Int32) -> @relay_and_lib_models.MbtMigrationFinishSummary { @relay_and_lib_models.mp_format_migration_finish(verb, failed_count, created, updated, skipped, unchanged) }
#export_name("mpPlanExportBatchSizes")
pub fn relay_and_lib_models__mp_plan_export_batch_sizes(est_bytes : FixedArray[Int32], max_pages : Int32, max_bytes : Int32) -> FixedArray[Int32] { @relay_and_lib_models.mp_plan_export_batch_sizes(est_bytes, max_pages, max_bytes) }
#export_name("mpDefaultWorkspaceName")
pub fn relay_and_lib_models__mp_default_workspace_name(webkit_rel_path : String, file_name : String, fallback : String) -> String { @relay_and_lib_models.mp_default_workspace_name(webkit_rel_path, file_name, fallback) }
#export_name("mpShouldSkipImportPath")
pub fn relay_and_lib_models__mp_should_skip_import_path(clean_path : String) -> Bool { @relay_and_lib_models.mp_should_skip_import_path(clean_path) }
#export_name("mpIsImportTextPath")
pub fn relay_and_lib_models__mp_is_import_text_path(clean_path : String) -> Bool { @relay_and_lib_models.mp_is_import_text_path(clean_path) }
#export_name("mpPlanBucketEntryPaths")
pub fn relay_and_lib_models__mp_plan_bucket_entry_paths(bucket_is_zip : FixedArray[Bool], bucket_stems : FixedArray[String], bucket_counts : FixedArray[Int32], flat_paths : FixedArray[String]) -> FixedArray[String] { @relay_and_lib_models.mp_plan_bucket_entry_paths(bucket_is_zip, bucket_stems, bucket_counts, flat_paths) }
#export_name("mpPlanDocxMedia")
pub fn relay_and_lib_models__mp_plan_docx_media(clean_path : String, entry_paths : FixedArray[String]) -> @relay_and_lib_models.MbtDocxPathsPlan { @relay_and_lib_models.mp_plan_docx_media(clean_path, entry_paths) }
#export_name("mpOrderPageChildren")
pub fn relay_and_lib_models__mp_order_page_children(page_ids : FixedArray[String], parent_ids : FixedArray[String], positions : FixedArray[String]) -> FixedArray[Int32] { @relay_and_lib_models.mp_order_page_children(page_ids, parent_ids, positions) }
#export_name("mpSessionCanTransmitSync")
pub fn relay_and_lib_models__mp_session_can_transmit_sync(connected : Bool, awaiting_epoch_check : Bool, lineage_reset : Bool, access_revoked : Bool) -> Bool { @relay_and_lib_models.mp_session_can_transmit_sync(connected, awaiting_epoch_check, lineage_reset, access_revoked) }
#export_name("mpSessionCanPark")
pub fn relay_and_lib_models__mp_session_can_park(destroyed : Bool, leaving : Bool, access_revoked : Bool, lineage_reset : Bool, has_page_id : Bool, is_making : Bool, made_handoff_pending : Bool) -> Bool { @relay_and_lib_models.mp_session_can_park(destroyed, leaving, access_revoked, lineage_reset, has_page_id, is_making, made_handoff_pending) }
#export_name("mpSessionCloseAction")
pub fn relay_and_lib_models__mp_session_close_action(close_code : Int32, lineage_reset_code : Int32) -> String { @relay_and_lib_models.mp_session_close_action(close_code, lineage_reset_code) }
#export_name("mpSessionVerifiedEpochAction")
pub fn relay_and_lib_models__mp_session_verified_epoch_action(has_current_epoch : Bool, current_epoch : String, has_notice_epoch : Bool, notice_epoch : String) -> String { @relay_and_lib_models.mp_session_verified_epoch_action(has_current_epoch, current_epoch, has_notice_epoch, notice_epoch) }
#export_name("mpSessionUserChanged")
pub fn relay_and_lib_models__mp_session_user_changed(cur_id : String, cur_name : String, cur_color : String, next_id : String, next_name : String, next_color : String) -> Bool { @relay_and_lib_models.mp_session_user_changed(cur_id, cur_name, cur_color, next_id, next_name, next_color) }
#export_name("mpShouldRetryMake")
pub fn relay_and_lib_models__mp_should_retry_make(has_page_id : Bool, now_ms : Double, retry_at : Double) -> Bool { @relay_and_lib_models.mp_should_retry_make(has_page_id, now_ms, retry_at) }
#export_name("mpPlanDiscoveredChildren")
pub fn relay_and_lib_models__mp_plan_discovered_children(child_ids : FixedArray[String], child_titles : FixedArray[String], already_enqueued : FixedArray[Bool], current_queue_len : Int32, max_remaining : Int32, max_pages : Int32) -> @relay_and_lib_models.MbtDiscoveredChildrenPlan { @relay_and_lib_models.mp_plan_discovered_children(child_ids, child_titles, already_enqueued, current_queue_len, max_remaining, max_pages) }
#export_name("mpCheckImportLimits")
pub fn relay_and_lib_models__mp_check_import_limits(count : Int32, total_bytes : Double, max_entries : Int32, max_bytes : Double) -> String { @relay_and_lib_models.mp_check_import_limits(count, total_bytes, max_entries, max_bytes) }
#export_name("swPoolKey")
pub fn relay_and_lib_models__sw_pool_key(user_id : String, url : String, focus_key : String) -> String { @relay_and_lib_models.sw_pool_key(user_id, url, focus_key) }
#export_name("swNormalizeFocusKey")
pub fn relay_and_lib_models__sw_normalize_focus_key(has_focus : Bool, focus_key : String) -> String { @relay_and_lib_models.sw_normalize_focus_key(has_focus, focus_key) }
#export_name("swParseClientPrefix")
pub fn relay_and_lib_models__sw_parse_client_prefix(prefixed_id : String) -> @relay_and_lib_models.MbtClientPrefix { @relay_and_lib_models.sw_parse_client_prefix(prefixed_id) }
#export_name("swShouldImmediateIdleClose")
pub fn relay_and_lib_models__sw_should_immediate_idle_close(focus_key : String, auth_state : String, ready_state : Int32) -> Bool { @relay_and_lib_models.sw_should_immediate_idle_close(focus_key, auth_state, ready_state) }
#export_name("swShouldForceDestroyOnDetach")
pub fn relay_and_lib_models__sw_should_force_destroy_on_detach(code : Int32, remaining_clients : Int32, auth_state : String) -> Bool { @relay_and_lib_models.sw_should_force_destroy_on_detach(code, remaining_clients, auth_state) }
#export_name("swPlanFocusSwitch")
pub fn relay_and_lib_models__sw_plan_focus_switch(current_focus_key : String, next_focus_key : String, has_existing_target : Bool, current_client_count : Int32) -> String { @relay_and_lib_models.sw_plan_focus_switch(current_focus_key, next_focus_key, has_existing_target, current_client_count) }
#export_name("swClassifyServerFrame")
pub fn relay_and_lib_models__sw_classify_server_frame(frame_type : String, has_req_id : Bool, req_id : String, has_auth_req_id : Bool, auth_req_id : String, has_auth_user_id : Bool, auth_user_id : String, entry_user_id : String, has_mapped_request : Bool) -> @relay_and_lib_models.MbtServerFrameRoute { @relay_and_lib_models.sw_classify_server_frame(frame_type, has_req_id, req_id, has_auth_req_id, auth_req_id, has_auth_user_id, auth_user_id, entry_user_id, has_mapped_request) }
#export_name("swClassifyPingSend")
pub fn relay_and_lib_models__sw_classify_ping_send(ready_state : Int32, ping_in_flight : Bool, last_pong_at : Double, now_ms : Double) -> String { @relay_and_lib_models.sw_classify_ping_send(ready_state, ping_in_flight, last_pong_at, now_ms) }
#export_name("swSelectBrowserReadClient")
pub fn relay_and_lib_models__sw_select_browser_read_client(entry_user_id : String, client_closed : FixedArray[Bool], client_user_ids : FixedArray[String], client_roles : FixedArray[String], client_on_entry : FixedArray[Bool], client_has_entry : FixedArray[Bool]) -> Int32 { @relay_and_lib_models.sw_select_browser_read_client(entry_user_id, client_closed, client_user_ids, client_roles, client_on_entry, client_has_entry) }
#export_name("swFindExpiredTimestamps")
pub fn relay_and_lib_models__sw_find_expired_timestamps(timestamps : FixedArray[Double], now_ms : Double, ttl_ms : Double) -> FixedArray[Int32] { @relay_and_lib_models.sw_find_expired_timestamps(timestamps, now_ms, ttl_ms) }
#export_name("rsReconnectDelayMs")
pub fn relay_and_lib_models__rs_reconnect_delay_ms(attempt : Int32, base_ms : Double, max_ms : Double, random_val : Double) -> Double { @relay_and_lib_models.rs_reconnect_delay_ms(attempt, base_ms, max_ms, random_val) }
#export_name("rsPlanResumeAction")
pub fn relay_and_lib_models__rs_plan_resume_action(has_session : Bool, has_socket : Bool, suspended : Bool, ready_state : Int32, has_wake : Bool) -> String { @relay_and_lib_models.rs_plan_resume_action(has_session, has_socket, suspended, ready_state, has_wake) }
#export_name("rsCloseSocketAction")
pub fn relay_and_lib_models__rs_close_socket_action(has_dispose : Bool, ready_state : Int32) -> String { @relay_and_lib_models.rs_close_socket_action(has_dispose, ready_state) }
#export_name("wpSessionPoolBudget")
pub fn relay_and_lib_models__wp_session_pool_budget(is_mobile : Bool) -> @relay_and_lib_models.MbtWarmPoolBudget { @relay_and_lib_models.wp_session_pool_budget(is_mobile) }
#export_name("wpNormalizePoolConfig")
pub fn relay_and_lib_models__wp_normalize_pool_config(max_parked : Int32, idle_ttl_ms : Int32) -> @relay_and_lib_models.MbtWarmPoolBudget { @relay_and_lib_models.wp_normalize_pool_config(max_parked, idle_ttl_ms) }
#export_name("wpPlanLruEvictions")
pub fn relay_and_lib_models__wp_plan_lru_evictions(parked_keys : FixedArray[String], protected_key : String, max_parked : Int32) -> FixedArray[String] { @relay_and_lib_models.wp_plan_lru_evictions(parked_keys, protected_key, max_parked) }
#export_name("wpPlanAcquireAction")
pub fn relay_and_lib_models__wp_plan_acquire_action(has_active : Bool, active_reusable : Bool, has_parked : Bool, parked_reusable : Bool) -> String { @relay_and_lib_models.wp_plan_acquire_action(has_active, active_reusable, has_parked, parked_reusable) }
#export_name("wpPlanPrewarmAction")
pub fn relay_and_lib_models__wp_plan_prewarm_action(has_active : Bool, has_parked : Bool, parked_reusable : Bool) -> String { @relay_and_lib_models.wp_plan_prewarm_action(has_active, has_parked, parked_reusable) }
#export_name("swPlanPendingQueue")
pub fn relay_and_lib_models__sw_plan_pending_queue(existing_types : FixedArray[String], existing_channels : FixedArray[String], new_type : String, new_channel : String, max_len : Int32) -> @relay_and_lib_models.MbtPendingQueuePlan { @relay_and_lib_models.sw_plan_pending_queue(existing_types, existing_channels, new_type, new_channel, max_len) }
#export_name("swPlanLivenessClients")
pub fn relay_and_lib_models__sw_plan_liveness_clients(closed_flags : FixedArray[Bool], missed_pings : FixedArray[Int32]) -> FixedArray[String] { @relay_and_lib_models.sw_plan_liveness_clients(closed_flags, missed_pings) }
#export_name("tcDecideProvisionalAdmission")
pub fn relay_and_lib_models__tc_decide_provisional_admission(schema_version : Double, entry_user_id : String, entry_channel_id : String, applied_content_revision : Double, tail_sequence : Double, message_ids : FixedArray[String], sequences : FixedArray[Double], channel_id : String, user_id : String) -> @relay_and_lib_models.MbtTailAdmissionDecision { @relay_and_lib_models.tc_decide_provisional_admission(schema_version, entry_user_id, entry_channel_id, applied_content_revision, tail_sequence, message_ids, sequences, channel_id, user_id) }
#export_name("tcDecideAdmission")
pub fn relay_and_lib_models__tc_decide_admission(schema_version : Double, entry_user_id : String, entry_channel_id : String, applied_content_revision : Double, tail_sequence : Double, message_ids : FixedArray[String], sequences : FixedArray[Double], binding_channel_id : String, has_content_revision : Bool, binding_content_revision : Double, has_head_sequence : Bool, binding_head_sequence : Double, user_id : String) -> @relay_and_lib_models.MbtTailAdmissionDecision { @relay_and_lib_models.tc_decide_admission(schema_version, entry_user_id, entry_channel_id, applied_content_revision, tail_sequence, message_ids, sequences, binding_channel_id, has_content_revision, binding_content_revision, has_head_sequence, binding_head_sequence, user_id) }
#export_name("tcPlanMessageWindow")
pub fn relay_and_lib_models__tc_plan_message_window(content_revision : Double, message_ids : FixedArray[String], sequences : FixedArray[Double], encoded_item_bytes : FixedArray[Int32], message_limit : Int32, channel_budget_bytes : Int32) -> @relay_and_lib_models.MbtTailWindowPlan { @relay_and_lib_models.tc_plan_message_window(content_revision, message_ids, sequences, encoded_item_bytes, message_limit, channel_budget_bytes) }
#export_name("tcSelectOpenBundleTier")
pub fn relay_and_lib_models__tc_select_open_bundle_tier(full_bytes : Int32, without_traces_bytes : Int32, without_launches_bytes : Int32, budget_bytes : Int32) -> String { @relay_and_lib_models.tc_select_open_bundle_tier(full_bytes, without_traces_bytes, without_launches_bytes, budget_bytes) }
#export_name("tcPlanEviction")
pub fn relay_and_lib_models__tc_plan_eviction(channel_ids : FixedArray[String], encoded_bytes : FixedArray[Double], last_access_at : FixedArray[Double], total_budget_bytes : Double) -> FixedArray[String] { @relay_and_lib_models.tc_plan_eviction(channel_ids, encoded_bytes, last_access_at, total_budget_bytes) }
#export_name("tcPlanTrimKeysByTimestamp")
pub fn relay_and_lib_models__tc_plan_trim_keys_by_timestamp(keys : FixedArray[String], timestamps : FixedArray[Double], max_entries : Int32) -> FixedArray[String] { @relay_and_lib_models.tc_plan_trim_keys_by_timestamp(keys, timestamps, max_entries) }
#export_name("tcDbName")
pub fn relay_and_lib_models__tc_db_name(hub_origin : String, user_id : String, client_profile_id : String) -> String { @relay_and_lib_models.tc_db_name(hub_origin, user_id, client_profile_id) }
#export_name("tcPageDocKey")
pub fn relay_and_lib_models__tc_page_doc_key(space_id : String, page_id : String) -> String { @relay_and_lib_models.tc_page_doc_key(space_id, page_id) }
#export_name("tcPageRevisionKey")
pub fn relay_and_lib_models__tc_page_revision_key(space_id : String, page_id : String, revision : Int32) -> String { @relay_and_lib_models.tc_page_revision_key(space_id, page_id, revision) }
#export_name("tcSyncStartupCatalogKey")
pub fn relay_and_lib_models__tc_sync_startup_catalog_key(user_id : String, space_id : String) -> String { @relay_and_lib_models.tc_sync_startup_catalog_key(user_id, space_id) }
#export_name("tcSyncStartupTailKey")
pub fn relay_and_lib_models__tc_sync_startup_tail_key(user_id : String, channel_id : String) -> String { @relay_and_lib_models.tc_sync_startup_tail_key(user_id, channel_id) }
#export_name("tcCrossedEvictionBucket")
pub fn relay_and_lib_models__tc_crossed_eviction_bucket(prev_count : Int32, added : Int32, bucket_size : Int32) -> Bool { @relay_and_lib_models.tc_crossed_eviction_bucket(prev_count, added, bucket_size) }
#export_name("tcValidateSyncTailMirrorJson")
pub fn relay_and_lib_models__tc_validate_sync_tail_mirror_json(raw : String, user_id : String, channel_id : String) -> String { @relay_and_lib_models.tc_validate_sync_tail_mirror_json(raw, user_id, channel_id) }
#export_name("tcDedupeNonEmptyStrings")
pub fn relay_and_lib_models__tc_dedupe_non_empty_strings(items : FixedArray[String], max_items : Int32) -> FixedArray[String] { @relay_and_lib_models.tc_dedupe_non_empty_strings(items, max_items) }
#export_name("tcExtractMirrorTimestamp")
pub fn relay_and_lib_models__tc_extract_mirror_timestamp(raw : String) -> Double { @relay_and_lib_models.tc_extract_mirror_timestamp(raw) }
#export_name("tcFilterKeysByPrefix")
pub fn relay_and_lib_models__tc_filter_keys_by_prefix(keys : FixedArray[String], prefix : String) -> FixedArray[String] { @relay_and_lib_models.tc_filter_keys_by_prefix(keys, prefix) }
#export_name("tcPartitionCatalogBySpace")
pub fn relay_and_lib_models__tc_partition_catalog_by_space(channel_ids : FixedArray[String], space_ids : FixedArray[String], target_space_id : String) -> @relay_and_lib_models.MbtSpaceCatalogPartition { @relay_and_lib_models.tc_partition_catalog_by_space(channel_ids, space_ids, target_space_id) }
#export_name("tcDedupeRevisionRefIndices")
pub fn relay_and_lib_models__tc_dedupe_revision_ref_indices(page_ids : FixedArray[String], revisions : FixedArray[Double], max_items : Int32) -> FixedArray[Int32] { @relay_and_lib_models.tc_dedupe_revision_ref_indices(page_ids, revisions, max_items) }
