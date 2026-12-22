///|
/// Forwarding exports for xmatrix/hub_mbt/connectors_and_product_core.

///|
#export_name("appConnSenderSnapshotJson")
pub fn app_conn_sender_snapshot_json(provider_id : String, provider_name : String) -> String {
  @connectors_and_product_core.app_conn_sender_snapshot_json(provider_id, provider_name)
}

///|
#export_name("appConnRepoPath")
pub fn app_conn_repo_path(owner : String, repo : String) -> String {
  @connectors_and_product_core.app_conn_repo_path(owner, repo)
}

///|
#export_name("appConnContentsPath")
pub fn app_conn_contents_path(owner : String, repo : String, file_path : String, has_ref : Bool, ref_str : String) -> String {
  @connectors_and_product_core.app_conn_contents_path(owner, repo, file_path, has_ref, ref_str)
}

///|
#export_name("appConnBuildFetchUrl")
pub fn app_conn_build_fetch_url(api_base : String, path : String) -> String {
  @connectors_and_product_core.app_conn_build_fetch_url(api_base, path)
}

///|
#export_name("appConnExtractInstallationId")
pub fn app_conn_extract_installation_id(payload_json : String) -> String {
  @connectors_and_product_core.app_conn_extract_installation_id(payload_json)
}

///|
#export_name("appConnExtractTargetId")
pub fn app_conn_extract_target_id(payload_json : String) -> String {
  @connectors_and_product_core.app_conn_extract_target_id(payload_json)
}

///|
#export_name("appConnParseAccessTokenJson")
pub fn app_conn_parse_access_token_json(payload_json : String) -> String {
  @connectors_and_product_core.app_conn_parse_access_token_json(payload_json)
}

///|
#export_name("appConnCheckLinkerAdmin")
pub fn app_conn_check_linker_admin(perm_json : String, github_user_id : Double) -> Bool {
  @connectors_and_product_core.app_conn_check_linker_admin(perm_json, github_user_id)
}

///|
#export_name("appConnCheckAdminReposPageJson")
pub fn app_conn_check_admin_repos_page_json(payload_json : String) -> String {
  @connectors_and_product_core.app_conn_check_admin_repos_page_json(payload_json)
}

///|
#export_name("appConnCheckRepoProbeMatch")
pub fn app_conn_check_repo_probe_match(covered_json : String, owner : String, repo : String) -> Bool {
  @connectors_and_product_core.app_conn_check_repo_probe_match(covered_json, owner, repo)
}

///|
#export_name("appConnExtractPrFactsJson")
pub fn app_conn_extract_pr_facts_json(pull_json : String) -> String {
  @connectors_and_product_core.app_conn_extract_pr_facts_json(pull_json)
}

///|
#export_name("appConnBuildActionHttpJson")
pub fn app_conn_build_action_http_json(plan_json : String) -> String {
  @connectors_and_product_core.app_conn_build_action_http_json(plan_json)
}

///|
#export_name("appConnBuildJwtPartsJson")
pub fn app_conn_build_jwt_parts_json(app_id : String, now_sec : Double) -> String {
  @connectors_and_product_core.app_conn_build_jwt_parts_json(app_id, now_sec)
}

///|
#export_name("appConnValidateCompletionSource")
pub fn app_conn_validate_completion_source(provider_id : String, source : String, parent : String) -> String {
  @connectors_and_product_core.app_conn_validate_completion_source(provider_id, source, parent)
}

///|
#export_name("appConnBuildTokenRequestJson")
pub fn app_conn_build_token_request_json(repos_json : String, perms_json : String) -> String {
  @connectors_and_product_core.app_conn_build_token_request_json(repos_json, perms_json)
}

///|
#export_name("appConnBuildDelegatedPermsJson")
pub fn app_conn_build_delegated_perms_json(read_scope : String) -> String {
  @connectors_and_product_core.app_conn_build_delegated_perms_json(read_scope)
}

///|
#export_name("ascParseAnalyticsOptionsJson")
pub fn asc_parse_analytics_options_json(input : String) -> String {
  @connectors_and_product_core.asc_parse_analytics_options_json(input)
}

///|
#export_name("ascAllowedSegmentHost")
pub fn asc_allowed_segment_host(hostname : String) -> Bool {
  @connectors_and_product_core.asc_allowed_segment_host(hostname)
}

///|
#export_name("ascPickReportRequestIndex")
pub fn asc_pick_report_request_index(requests_json : String) -> Int {
  @connectors_and_product_core.asc_pick_report_request_index(requests_json)
}

///|
#export_name("ascSummarizeAnalyticsTsv")
pub fn asc_summarize_analytics_tsv(preset : String, tsv_chunks_json : String) -> String {
  @connectors_and_product_core.asc_summarize_analytics_tsv(preset, tsv_chunks_json)
}

///|
#export_name("ascFormatPerfMetricsJson")
pub fn asc_format_perf_metrics_json(app_name : String, metric_type : String, payload_json : String) -> String {
  @connectors_and_product_core.asc_format_perf_metrics_json(app_name, metric_type, payload_json)
}

///|
#export_name("ascParseProductsStatementJson")
pub fn asc_parse_products_statement_json(target : String, text : String) -> String {
  @connectors_and_product_core.asc_parse_products_statement_json(target, text)
}

///|
#export_name("ascExtractInflightVersionId")
pub fn asc_extract_inflight_version_id(message : String) -> String {
  @connectors_and_product_core.asc_extract_inflight_version_id(message)
}

///|
#export_name("ascSelectReadyProductsJson")
pub fn asc_select_ready_products_json(rows_json : String, app_name : String, products_str : String, singular : String, plural : String, list_action : String) -> String {
  @connectors_and_product_core.asc_select_ready_products_json(rows_json, app_name, products_str, singular, plural, list_action)
}

///|
#export_name("ascValidateSubCursorJson")
pub fn asc_validate_sub_cursor_json(decoded_json : String) -> String {
  @connectors_and_product_core.asc_validate_sub_cursor_json(decoded_json)
}

///|
#export_name("ascFormatSubscriptionsSummary")
pub fn asc_format_subscriptions_summary(app_name : String, rows_json : String, incomplete : Bool, cursor : String) -> String {
  @connectors_and_product_core.asc_format_subscriptions_summary(app_name, rows_json, incomplete, cursor)
}

///|
#export_name("ascIsValidVendor")
pub fn asc_is_valid_vendor(s : String) -> Bool {
  @connectors_and_product_core.asc_is_valid_vendor(s)
}

///|
#export_name("ascParseSalesOptionsJson")
pub fn asc_parse_sales_options_json(input : String, now_ms : Double) -> String {
  @connectors_and_product_core.asc_parse_sales_options_json(input, now_ms)
}

///|
#export_name("ascParseSubReportsJson")
pub fn asc_parse_sub_reports_json(target : String, text : String, now_ms : Double) -> String {
  @connectors_and_product_core.asc_parse_sub_reports_json(target, text, now_ms)
}

///|
#export_name("ascParseFinanceJson")
pub fn asc_parse_finance_json(target : String, text : String, now_ms : Double) -> String {
  @connectors_and_product_core.asc_parse_finance_json(target, text, now_ms)
}

///|
#export_name("ascSummarizeSalesReportsJson")
pub fn asc_summarize_sales_reports_json(frequency : String, periods_json : String, reports_json : String, has_app : Bool, app_id : String, app_sku : String) -> String {
  @connectors_and_product_core.asc_summarize_sales_reports_json(frequency, periods_json, reports_json, has_app, app_id, app_sku)
}

///|
#export_name("ascSummarizeSubscriptionTsv")
pub fn asc_summarize_subscription_tsv(kind : String, periods_json : String, reports_json : String, has_app_name : Bool, app_name : String) -> String {
  @connectors_and_product_core.asc_summarize_subscription_tsv(kind, periods_json, reports_json, has_app_name, app_name)
}

///|
#export_name("ascSummarizeFinanceTsv")
pub fn asc_summarize_finance_tsv(tsv : String) -> String {
  @connectors_and_product_core.asc_summarize_finance_tsv(tsv)
}

///|
#export_name("ascAnalyticsPresetJson")
pub fn asc_analytics_preset_json(report : String) -> String {
  @connectors_and_product_core.asc_analytics_preset_json(report)
}

///|
#export_name("ascParseEnableAnalyticsJson")
pub fn asc_parse_enable_analytics_json(target : String, text : String) -> String {
  @connectors_and_product_core.asc_parse_enable_analytics_json(target, text)
}

///|
#export_name("ascParseMetricsJson")
pub fn asc_parse_metrics_json(target : String, text : String) -> String {
  @connectors_and_product_core.asc_parse_metrics_json(target, text)
}

///|
#export_name("ascFormatAnalyticsListJson")
pub fn asc_format_analytics_list_json(app_bundle : String, requests_json : String, reports_json : String, incomplete : Bool) -> String {
  @connectors_and_product_core.asc_format_analytics_list_json(app_bundle, requests_json, reports_json, incomplete)
}

///|
#export_name("ascPlanNextSubCursorJson")
pub fn asc_plan_next_sub_cursor_json(pending_json : String, group_cursor : String) -> String {
  @connectors_and_product_core.asc_plan_next_sub_cursor_json(pending_json, group_cursor)
}

///|
#export_name("ascMapSubscriptionRowsJson")
pub fn asc_map_subscription_rows_json(group_id : String, group_name : String, rows_json : String) -> String {
  @connectors_and_product_core.asc_map_subscription_rows_json(group_id, group_name, rows_json)
}

///|
#export_name("ascBuildReadyPreviewJson")
pub fn asc_build_ready_preview_json(app_bundle : String, app_id : String, products_json : String, items_json : String, digest : String) -> String {
  @connectors_and_product_core.asc_build_ready_preview_json(app_bundle, app_id, products_json, items_json, digest)
}

///|
#export_name("ascParseCursorArgJson")
pub fn asc_parse_cursor_arg_json(raw_text : String) -> String {
  @connectors_and_product_core.asc_parse_cursor_arg_json(raw_text)
}

///|
#export_name("ascIsValidBundleId")
pub fn asc_is_valid_bundle_id(target : String) -> Bool {
  @connectors_and_product_core.asc_is_valid_bundle_id(target)
}

///|
#export_name("ascParseVersionRefJson")
pub fn asc_parse_version_ref_json(word : String) -> String {
  @connectors_and_product_core.asc_parse_version_ref_json(word)
}

///|
#export_name("ascParsePlatformRef")
pub fn asc_parse_platform_ref(word : String) -> String {
  @connectors_and_product_core.asc_parse_platform_ref(word)
}

///|
#export_name("ascCompareVersions")
pub fn asc_compare_versions(left : String, right : String) -> Int {
  @connectors_and_product_core.asc_compare_versions(left, right)
}

///|
#export_name("ascTextFieldProblemJson")
pub fn asc_text_field_problem_json(name : String, value_json : String, limit : Int) -> String {
  @connectors_and_product_core.asc_text_field_problem_json(name, value_json, limit)
}

///|
#export_name("ascParseAppVersionFieldsJson")
pub fn asc_parse_app_version_fields_json(target : String, text : String, usage : String, maximum : Int) -> String {
  @connectors_and_product_core.asc_parse_app_version_fields_json(target, text, usage, maximum)
}

///|
#export_name("ascParseAppVersionBuildJson")
pub fn asc_parse_app_version_build_json(target : String, text : String) -> String {
  @connectors_and_product_core.asc_parse_app_version_build_json(target, text)
}

///|
#export_name("ascParseReadActionJson")
pub fn asc_parse_read_action_json(action : String, target : String, text : String) -> String {
  @connectors_and_product_core.asc_parse_read_action_json(action, target, text)
}

///|
#export_name("ascFormatListAppsJson")
pub fn asc_format_list_apps_json(rows_json : String, incomplete : Bool, cursor : String) -> String {
  @connectors_and_product_core.asc_format_list_apps_json(rows_json, incomplete, cursor)
}

///|
#export_name("ascFormatBuildsLinesJson")
pub fn asc_format_builds_lines_json(rows_json : String, included_json : String) -> String {
  @connectors_and_product_core.asc_format_builds_lines_json(rows_json, included_json)
}

///|
#export_name("ascFormatStatusJson")
pub fn asc_format_status_json(app_name : String, versions_rows_json : String, versions_included_json : String, submissions_json : String, builds_lines_json : String) -> String {
  @connectors_and_product_core.asc_format_status_json(app_name, versions_rows_json, versions_included_json, submissions_json, builds_lines_json)
}

///|
#export_name("ascFormatReadVersionJson")
pub fn asc_format_read_version_json(app_name : String, version_str : String, platform : String, version_json : String, build_num : String, localizations_json : String, review_detail_json : String) -> String {
  @connectors_and_product_core.asc_format_read_version_json(app_name, version_str, platform, version_json, build_num, localizations_json, review_detail_json)
}

///|
#export_name("ascFormatReviewsJson")
pub fn asc_format_reviews_json(app_name : String, only : String, rows_json : String) -> String {
  @connectors_and_product_core.asc_format_reviews_json(app_name, only, rows_json)
}

///|
#export_name("ascParseReleaseActionJson")
pub fn asc_parse_release_action_json(action : String, target : String, text : String) -> String {
  @connectors_and_product_core.asc_parse_release_action_json(action, target, text)
}

///|
#export_name("ascPlanPhasedMoveJson")
pub fn asc_plan_phased_move_json(app_name : String, version_str : String, has_current : Bool, current_state : String, current_day : String, target : String) -> String {
  @connectors_and_product_core.asc_plan_phased_move_json(app_name, version_str, has_current, current_state, current_day, target)
}

///|
#export_name("ascPlanCreateVersionJson")
pub fn asc_plan_create_version_json(app_name : String, version_str : String, rows_json : String) -> String {
  @connectors_and_product_core.asc_plan_create_version_json(app_name, version_str, rows_json)
}

///|
#export_name("ascCheckSetBuildJson")
pub fn asc_check_set_build_json(version_str : String, version_state : String, build_num : String, build_expired : Bool, processing_state : String, has_encryption_decl : Bool) -> String {
  @connectors_and_product_core.asc_check_set_build_json(version_str, version_state, build_num, build_expired, processing_state, has_encryption_decl)
}

///|
#export_name("ascParseListingActionJson")
pub fn asc_parse_listing_action_json(action : String, target : String, text : String) -> String {
  @connectors_and_product_core.asc_parse_listing_action_json(action, target, text)
}

///|
#export_name("ascSelectEditableInfoIndex")
pub fn asc_select_editable_info_index(rows_json : String) -> Int {
  @connectors_and_product_core.asc_select_editable_info_index(rows_json)
}

///|
#export_name("ascFormatReadAppJson")
pub fn asc_format_read_app_json(app_name : String, app_json : String, infos_rows_json : String, infos_included_json : String, price_lines_json : String, availability_json : String) -> String {
  @connectors_and_product_core.asc_format_read_app_json(app_name, app_json, infos_rows_json, infos_included_json, price_lines_json, availability_json)
}

///|
#export_name("ascPlanAvailabilityChangesJson")
pub fn asc_plan_availability_changes_json(territories_csv : String, known_json : String, current_json : String) -> String {
  @connectors_and_product_core.asc_plan_availability_changes_json(territories_csv, known_json, current_json)
}

///|
#export_name("ascBuildVersionPreviewJson")
pub fn asc_build_version_preview_json(app_name : String, app_bundle : String, app_id : String, platform : String, version_str : String, version_id : String, state : String, attached_build : String) -> String {
  @connectors_and_product_core.asc_build_version_preview_json(app_name, app_bundle, app_id, platform, version_str, version_id, state, attached_build)
}

///|
#export_name("ascCheckFrozenVersion")
pub fn asc_check_frozen_version(version_str : String, frozen_id : String, actual_id : String, frozen_state : String, actual_state : String) -> String {
  @connectors_and_product_core.asc_check_frozen_version(version_str, frozen_id, actual_id, frozen_state, actual_state)
}

///|
#export_name("ascPlanSubmitCheckJson")
pub fn asc_plan_submit_check_json(app_bundle : String, version_str : String, v_state : String, has_build : Bool, open_count : Int, open_state : String, item_version_ids_json : String, version_id : String) -> String {
  @connectors_and_product_core.asc_plan_submit_check_json(app_bundle, version_str, v_state, has_build, open_count, open_state, item_version_ids_json, version_id)
}

///|
#export_name("ascFormatMetadataSummary")
pub fn asc_format_metadata_summary(app_bundle : String, version_str : String, locale : String, changed_json : String, has_copyright : Bool) -> String {
  @connectors_and_product_core.asc_format_metadata_summary(app_bundle, version_str, locale, changed_json, has_copyright)
}

///|
#export_name("betterAuthIsSocialCallbackPath")
pub fn better_auth_is_social_callback_path(pathname : String) -> Bool {
  @connectors_and_product_core.better_auth_is_social_callback_path(pathname)
}

///|
#export_name("betterAuthClassifyErrorJson")
pub fn better_auth_classify_error_json(kind : String, status : Int, message : String, code : String) -> String {
  @connectors_and_product_core.better_auth_classify_error_json(kind, status, message, code)
}

///|
#export_name("betterAuthNormalizeHttpErrorJson")
pub fn better_auth_normalize_http_error_json(status : Int, payload_json : String) -> String {
  @connectors_and_product_core.better_auth_normalize_http_error_json(status, payload_json)
}

///|
#export_name("betterAuthAppleHookDecisionJson")
pub fn better_auth_apple_hook_decision_json(path : String, provider : String, has_id_token : Bool, param_id : String, app_origin : String) -> String {
  @connectors_and_product_core.better_auth_apple_hook_decision_json(path, provider, has_id_token, param_id, app_origin)
}

///|
#export_name("betterAuthDedupOriginsJson")
pub fn better_auth_dedup_origins_json(app_origins_json : String, browser_auth_base : String, hub_auth_origins_json : String) -> String {
  @connectors_and_product_core.better_auth_dedup_origins_json(app_origins_json, browser_auth_base, hub_auth_origins_json)
}

///|
#export_name("betterAuthValidateOtpResponseJson")
pub fn better_auth_validate_otp_response_json(payload_json : String, two_factor_code : String) -> String {
  @connectors_and_product_core.better_auth_validate_otp_response_json(payload_json, two_factor_code)
}

///|
#export_name("betterAuthValidateRefreshResponseJson")
pub fn better_auth_validate_refresh_response_json(payload_json : String, fallback_token : String) -> String {
  @connectors_and_product_core.better_auth_validate_refresh_response_json(payload_json, fallback_token)
}

///|
#export_name("betterAuthValidateCookieSessionJson")
pub fn better_auth_validate_cookie_session_json(payload_json : String) -> String {
  @connectors_and_product_core.better_auth_validate_cookie_session_json(payload_json)
}

///|
#export_name("betterAuthResolveExchangedUserJson")
pub fn better_auth_resolve_exchanged_user_json(user_json : String, has_existing : Bool, existing_json : String) -> String {
  @connectors_and_product_core.better_auth_resolve_exchanged_user_json(user_json, has_existing, existing_json)
}

///|
#export_name("betterAuthBuildLoginCodeEmailJson")
pub fn better_auth_build_login_code_email_json(email : String, code : String, login_url : String) -> String {
  @connectors_and_product_core.better_auth_build_login_code_email_json(email, code, login_url)
}

///|
#export_name("betterAuthBuildSocialProvidersJson")
pub fn better_auth_build_social_providers_json(google_id : String, google_secret : String, github_id : String, github_secret : String, apple_bundle_id : String) -> String {
  @connectors_and_product_core.better_auth_build_social_providers_json(google_id, google_secret, github_id, github_secret, apple_bundle_id)
}

///|
#export_name("betterAuthValidateRedirectUrl")
pub fn better_auth_validate_redirect_url(payload_json : String) -> String {
  @connectors_and_product_core.better_auth_validate_redirect_url(payload_json)
}

///|
#export_name("betterAuthValidateJwtToken")
pub fn better_auth_validate_jwt_token(payload_json : String) -> String {
  @connectors_and_product_core.better_auth_validate_jwt_token(payload_json)
}

///|
#export_name("betterAuthSessionExchangeMetaJson")
pub fn better_auth_session_exchange_meta_json(now_ms : Double, user_name : String, user_email : String) -> String {
  @connectors_and_product_core.better_auth_session_exchange_meta_json(now_ms, user_name, user_email)
}

///|
#export_name("cutoverIsRetryablePgCode")
pub fn cutover_is_retryable_pg_code(code : String, cause_code : String) -> Bool {
  @connectors_and_product_core.cutover_is_retryable_pg_code(code, cause_code)
}

///|
#export_name("cutoverBlockRowToHistoryJson")
pub fn cutover_block_row_to_history_json(channel_id : String, row_json : String) -> String {
  @connectors_and_product_core.cutover_block_row_to_history_json(channel_id, row_json)
}

///|
#export_name("cutoverVerifyFullBlocksParityJson")
pub fn cutover_verify_full_blocks_parity_json(expected_blocks_json : String, verified_blocks_json : String) -> String {
  @connectors_and_product_core.cutover_verify_full_blocks_parity_json(expected_blocks_json, verified_blocks_json)
}

///|
#export_name("cutoverVerifyPersistedBatchJson")
pub fn cutover_verify_persisted_batch_json(expected_json : String, persisted_json : String, allow_superseded : Bool) -> String {
  @connectors_and_product_core.cutover_verify_persisted_batch_json(expected_json, persisted_json, allow_superseded)
}

///|
#export_name("cutoverVerifyWindowParity")
pub fn cutover_verify_window_parity(cutover_text : String, legacy_text : String, cutover_chars : Int, legacy_chars : Int, cutover_chunks_len : Int, legacy_chunks_len : Int, cutover_token_json : String, legacy_token_json : String) -> String {
  @connectors_and_product_core.cutover_verify_window_parity(cutover_text, legacy_text, cutover_chars, legacy_chars, cutover_chunks_len, legacy_chunks_len, cutover_token_json, legacy_token_json)
}

///|
#export_name("cutoverNormalizeLegacyRowJson")
pub fn cutover_normalize_legacy_row_json(raw_row_json : String, msg_json : String, computed_position : String) -> String {
  @connectors_and_product_core.cutover_normalize_legacy_row_json(raw_row_json, msg_json, computed_position)
}

///|
#export_name("cutoverCheckSelectionEarlierPage")
pub fn cutover_check_selection_earlier_page(storage_mode : String, earlier_count : Int, earlier_rev : Double, head_rev : Double, earlier_seq : Double, head_seq : Double, last_block_id : String, edge_block_id : String, total_bytes : Int, max_bytes : Int) -> String {
  @connectors_and_product_core.cutover_check_selection_earlier_page(storage_mode, earlier_count, earlier_rev, head_rev, earlier_seq, head_seq, last_block_id, edge_block_id, total_bytes, max_bytes)
}

///|
#export_name("cowriterTurnTimeoutMs")
pub fn cowriter_turn_timeout_ms(reports_start : Bool, streams : Bool, started : Bool, turn_ms : Int, queue_ms : Int) -> Int {
  @connectors_and_product_core.cowriter_turn_timeout_ms(reports_start, streams, started, turn_ms, queue_ms)
}

///|
#export_name("cowriterStallMessage")
pub fn cowriter_stall_message(streams : Bool) -> String {
  @connectors_and_product_core.cowriter_stall_message(streams)
}

///|
#export_name("cowriterPauseWaitMs")
pub fn cowriter_pause_wait_ms(unheard_since : Double, now_ms : Double, pause_ms : Double, keep_up_ms : Double) -> Double {
  @connectors_and_product_core.cowriter_pause_wait_ms(unheard_since, now_ms, pause_ms, keep_up_ms)
}

///|
#export_name("cowriterRefreshWaitMs")
pub fn cowriter_refresh_wait_ms(asked_at : Double, now_ms : Double, keep_up_ms : Double) -> Double {
  @connectors_and_product_core.cowriter_refresh_wait_ms(asked_at, now_ms, keep_up_ms)
}

///|
#export_name("cowriterWriteWaitMs")
pub fn cowriter_write_wait_ms(last_write : Double, now_ms : Double, write_every_ms : Double) -> Double {
  @connectors_and_product_core.cowriter_write_wait_ms(last_write, now_ms, write_every_ms)
}

///|
#export_name("cowriterPlanReceiveJson")
pub fn cowriter_plan_receive_json(ended : Bool, writable : Bool, streams : Bool, has_turn : Bool, turn_stopped : Bool, turn_sent : Bool, turn_started : Bool, turn_is_active : Bool, reply_type : String, has_paced : Bool, paced_at : Double, turn_received : Double) -> String {
  @connectors_and_product_core.cowriter_plan_receive_json(ended, writable, streams, has_turn, turn_stopped, turn_sent, turn_started, turn_is_active, reply_type, has_paced, paced_at, turn_received)
}

///|
#export_name("cowriterPlanUndoActivity")
pub fn cowriter_plan_undo_activity(has_active : Bool, target_is_writing : Bool) -> String {
  @connectors_and_product_core.cowriter_plan_undo_activity(has_active, target_is_writing)
}

///|
#export_name("cowriterCaretConflictName")
pub fn cowriter_caret_conflict_name(caret_indices_json : String, caret_names_json : String, region_from : Int, written_len : Int) -> String {
  @connectors_and_product_core.cowriter_caret_conflict_name(caret_indices_json, caret_names_json, region_from, written_len)
}

///|
#export_name("cowriterPlanShowStateJson")
pub fn cowriter_plan_show_state_json(activity : String, shown_activity : String, activity_since : Double, now_ms : Double, stalled : Bool, has_last : Bool, active_writing_undoable : Bool) -> String {
  @connectors_and_product_core.cowriter_plan_show_state_json(activity, shown_activity, activity_since, now_ms, stalled, has_last, active_writing_undoable)
}

///|
#export_name("cowriterPlanOwnAction")
pub fn cowriter_plan_own_action(ended : Bool, streams : Bool, writable : Bool, has_active : Bool, active_sent : Bool, active_id : Double, waiting_contains : Bool, id : Double) -> String {
  @connectors_and_product_core.cowriter_plan_own_action(ended, streams, writable, has_active, active_sent, active_id, waiting_contains, id)
}

///|
#export_name("cowriterFormatLocalImageRefusal")
pub fn cowriter_format_local_image_refusal(src : String) -> String {
  @connectors_and_product_core.cowriter_format_local_image_refusal(src)
}

///|
#export_name("cowriterFormatFailedAnswer")
pub fn cowriter_format_failed_answer(reason : String) -> String {
  @connectors_and_product_core.cowriter_format_failed_answer(reason)
}

///|
#export_name("linearParseActionJson")
pub fn linear_parse_action_json(action : String, target : String, text : String) -> String {
  @connectors_and_product_core.linear_parse_action_json(action, target, text)
}

///|
#export_name("linearBuildSearchQueryJson")
pub fn linear_build_search_query_json(target : String, options_json : String) -> String {
  @connectors_and_product_core.linear_build_search_query_json(target, options_json)
}

///|
#export_name("linearFormatReadIssueJson")
pub fn linear_format_read_issue_json(input_issue : String, data_json : String) -> String {
  @connectors_and_product_core.linear_format_read_issue_json(input_issue, data_json)
}

///|
#export_name("googleParseDocumentTargetJson")
pub fn google_parse_document_target_json(target : String) -> String {
  @connectors_and_product_core.google_parse_document_target_json(target)
}

///|
#export_name("googleParseActionJson")
pub fn google_parse_action_json(action : String, target : String, text : String) -> String {
  @connectors_and_product_core.google_parse_action_json(action, target, text)
}

///|
#export_name("googleDocumentExcerptJson")
pub fn google_document_excerpt_json(doc_json : String, has_tab : Bool, tab_id : String) -> String {
  @connectors_and_product_core.google_document_excerpt_json(doc_json, has_tab, tab_id)
}

///|
#export_name("googleFormatListFilesJson")
pub fn google_format_list_files_json(result_json : String, is_mcp : Bool) -> String {
  @connectors_and_product_core.google_format_list_files_json(result_json, is_mcp)
}

///|
#export_name("googleVerifyAppendConfirmed")
pub fn google_verify_append_confirmed(result_json : String, doc_id : String, is_mcp : Bool) -> Bool {
  @connectors_and_product_core.google_verify_append_confirmed(result_json, doc_id, is_mcp)
}

///|
#export_name("googleIsValidFileId")
pub fn google_is_valid_file_id(value : String) -> Bool {
  @connectors_and_product_core.google_is_valid_file_id(value)
}

///|
#export_name("gaParseProperty")
pub fn ga_parse_property(target : String) -> String {
  @connectors_and_product_core.ga_parse_property(target)
}

///|
#export_name("gaIsDataPath")
pub fn ga_is_data_path(path : String) -> Bool {
  @connectors_and_product_core.ga_is_data_path(path)
}

///|
#export_name("gaParseReportOptionsJson")
pub fn ga_parse_report_options_json(input : String, now_ms : Double) -> String {
  @connectors_and_product_core.ga_parse_report_options_json(input, now_ms)
}

///|
#export_name("gaBuildReportBodyJson")
pub fn ga_build_report_body_json(options_json : String) -> String {
  @connectors_and_product_core.ga_build_report_body_json(options_json)
}

///|
#export_name("gaFormatPropertiesJson")
pub fn ga_format_properties_json(result_json : String) -> String {
  @connectors_and_product_core.ga_format_properties_json(result_json)
}

///|
#export_name("gaFormatReportJson")
pub fn ga_format_report_json(property : String, options_json : String, result_json : String) -> String {
  @connectors_and_product_core.ga_format_report_json(property, options_json, result_json)
}

///|
#export_name("memoryOrgTriageInstruction")
pub fn memory_org_triage_instruction(language : String, space_has_hierarchy : Bool) -> String {
  @connectors_and_product_core.memory_org_triage_instruction(language, space_has_hierarchy)
}

///|
#export_name("memoryOrgReconcileInstruction")
pub fn memory_org_reconcile_instruction(language : String) -> String {
  @connectors_and_product_core.memory_org_reconcile_instruction(language)
}

///|
#export_name("memoryOrgFitRecentLines")
pub fn memory_org_fit_recent_lines(header : String, lines_json : String, max_bytes : Int) -> String {
  @connectors_and_product_core.memory_org_fit_recent_lines(header, lines_json, max_bytes)
}

///|
#export_name("memoryOrgFormatFlowMessagesJson")
pub fn memory_org_format_flow_messages_json(messages_json : String, max_chars : Int) -> String {
  @connectors_and_product_core.memory_org_format_flow_messages_json(messages_json, max_chars)
}

///|
#export_name("memoryOrgBuildTriageHeaderJson")
pub fn memory_org_build_triage_header_json(channel_name : String, channel_mode : String, linked_pages_json : String, tree_text : String) -> String {
  @connectors_and_product_core.memory_org_build_triage_header_json(channel_name, channel_mode, linked_pages_json, tree_text)
}

///|
#export_name("memoryOrgPlanEligibilityOutcomeJson")
pub fn memory_org_plan_eligibility_outcome_json(eligibility : String, quiet_threshold_ms : Double, quiet_elapsed_ms : Double, cooldown_ms : Double, cooldown_elapsed_ms : Double, has_active_agent : Bool, in_flight_defer_ms : Double, active_agent_defer_ms : Double) -> String {
  @connectors_and_product_core.memory_org_plan_eligibility_outcome_json(eligibility, quiet_threshold_ms, quiet_elapsed_ms, cooldown_ms, cooldown_elapsed_ms, has_active_agent, in_flight_defer_ms, active_agent_defer_ms)
}

///|
#export_name("memoryOrgFilterVisiblePagesJson")
pub fn memory_org_filter_visible_pages_json(flow_mode : String, pages_json : String, read_only_ids_json : String, is_linked : Bool) -> String {
  @connectors_and_product_core.memory_org_filter_visible_pages_json(flow_mode, pages_json, read_only_ids_json, is_linked)
}

///|
#export_name("memoryOrgOrderMachineIndicesJson")
pub fn memory_org_order_machine_indices_json(candidates_json : String, preferred_owner : String, preferred_machine : String) -> String {
  @connectors_and_product_core.memory_org_order_machine_indices_json(candidates_json, preferred_owner, preferred_machine)
}

///|
#export_name("memoryOrgBuildInitialAccessJson")
pub fn memory_org_build_initial_access_json(access_mode : String, owner_user_id : String, visible_member_ids_json : String) -> String {
  @connectors_and_product_core.memory_org_build_initial_access_json(access_mode, owner_user_id, visible_member_ids_json)
}

///|
#export_name("ascOpsValidateEnvelopeJson")
pub fn asc_ops_validate_envelope_json(known_op : Bool, text : String, max_input : Int) -> String {
  @connectors_and_product_core.asc_ops_validate_envelope_json(known_op, text, max_input)
}

///|
#export_name("ascOpsStableSnapshotJson")
pub fn asc_ops_stable_snapshot_json(before_json : String) -> String {
  @connectors_and_product_core.asc_ops_stable_snapshot_json(before_json)
}

///|
#export_name("ascOpsParseSchemaJson")
pub fn asc_ops_parse_schema_json(target : String, text : String) -> String {
  @connectors_and_product_core.asc_ops_parse_schema_json(target, text)
}

///|
#export_name("ascOpsFilterRowsJson")
pub fn asc_ops_filter_rows_json(search : String, entries_json : String) -> String {
  @connectors_and_product_core.asc_ops_filter_rows_json(search, entries_json)
}

///|
#export_name("gplayIsValidEditId")
pub fn gplay_is_valid_edit_id(s : String) -> Bool {
  @connectors_and_product_core.gplay_is_valid_edit_id(s)
}

///|
#export_name("gplayParseActionJson")
pub fn gplay_parse_action_json(action : String, target : String, text : String) -> String {
  @connectors_and_product_core.gplay_parse_action_json(action, target, text)
}

///|
#export_name("gplayProcessRegionPricesJson")
pub fn gplay_process_region_prices_json(region : String, price_json : String, converted_json : String) -> String {
  @connectors_and_product_core.gplay_process_region_prices_json(region, price_json, converted_json)
}

///|
#export_name("gplayProjectTracksJson")
pub fn gplay_project_tracks_json(is_edit : Bool, data_json : String) -> String {
  @connectors_and_product_core.gplay_project_tracks_json(is_edit, data_json)
}

///|
#export_name("gplayProjectBasePlansJson")
pub fn gplay_project_base_plans_json(region : String, subscription_json : String) -> String {
  @connectors_and_product_core.gplay_project_base_plans_json(region, subscription_json)
}

///|
#export_name("gplayOpsValidateEnvelopeJson")
pub fn gplay_ops_validate_envelope_json(target : String, known_op : Bool, text : String, max_input : Int, extra_keys_json : String) -> String {
  @connectors_and_product_core.gplay_ops_validate_envelope_json(target, known_op, text, max_input, extra_keys_json)
}

///|
#export_name("gplayOpsParseSchemaJson")
pub fn gplay_ops_parse_schema_json(target : String, text : String) -> String {
  @connectors_and_product_core.gplay_ops_parse_schema_json(target, text)
}

///|
#export_name("gplayOpsAllowsMissingSnapshot")
pub fn gplay_ops_allows_missing_snapshot(method_str : String, query_json : String) -> Bool {
  @connectors_and_product_core.gplay_ops_allows_missing_snapshot(method_str, query_json)
}

///|
#export_name("gplayOpsValidateUploadJson")
pub fn gplay_ops_validate_upload_json(has_size : Bool, size : Double, max_size : Double, content_type : String, accept_json : String) -> String {
  @connectors_and_product_core.gplay_ops_validate_upload_json(has_size, size, max_size, content_type, accept_json)
}

///|
#export_name("gplayOpsFilterRowsJson")
pub fn gplay_ops_filter_rows_json(search : String, entries_json : String) -> String {
  @connectors_and_product_core.gplay_ops_filter_rows_json(search, entries_json)
}

///|
#export_name("gplayOpsPlanBindingMessage")
pub fn gplay_ops_plan_binding_message(has_snapshot : Bool, snapshot_id : String, before_is_null : Bool) -> String {
  @connectors_and_product_core.gplay_ops_plan_binding_message(has_snapshot, snapshot_id, before_is_null)
}

///|
#export_name("gplayOpsParseUploadError")
pub fn gplay_ops_parse_upload_error(status : Int, body : String) -> String {
  @connectors_and_product_core.gplay_ops_parse_upload_error(status, body)
}

///|
#export_name("ascOpsValidateCatalogSnapshotJson")
pub fn asc_ops_validate_catalog_snapshot_json(snapshot_json : String) -> Bool {
  @connectors_and_product_core.asc_ops_validate_catalog_snapshot_json(snapshot_json)
}

///|
#export_name("postCommitChannelAboutEvent")
pub fn post_commit_channel_about_event(has_seq : Bool, seq : Double, is_final_reply : Bool) -> String {
  @connectors_and_product_core.post_commit_channel_about_event(has_seq, seq, is_final_reply)
}

///|
#export_name("postCommitPublicErrorCode")
pub fn post_commit_public_error_code(raw_code : String) -> String {
  @connectors_and_product_core.post_commit_public_error_code(raw_code)
}

///|
#export_name("postCommitUnconfirmedLaunchNotice")
pub fn post_commit_unconfirmed_launch_notice(diagnostic_id : String, has_db : Bool, db_attempts : Int, db_definite : Bool, has_refusal : Bool, refusal_msg : String, error_code : String) -> String {
  @connectors_and_product_core.post_commit_unconfirmed_launch_notice(diagnostic_id, has_db, db_attempts, db_definite, has_refusal, refusal_msg, error_code)
}

///|
#export_name("postCommitControlFinishesBeforeResponse")
pub fn post_commit_control_finishes_before_response(refused : String, has_stop : Bool, has_interrupt : Bool, has_block_revision : Bool, controls_len : Int, collab_blocks_len : Int, launches_len : Int, reborn_len : Int, handoff_len : Int, is_x_durable : Bool) -> Bool {
  @connectors_and_product_core.post_commit_control_finishes_before_response(refused, has_stop, has_interrupt, has_block_revision, controls_len, collab_blocks_len, launches_len, reborn_len, handoff_len, is_x_durable)
}

///|
#export_name("postCommitWakesRestingInstances")
pub fn post_commit_wakes_resting_instances(has_refused : Bool, has_stop : Bool, has_interrupt : Bool, has_block_revision : Bool, controls_len : Int, collab_whole_message : Bool, launches_len : Int, reborn_len : Int, handoff_len : Int) -> Bool {
  @connectors_and_product_core.post_commit_wakes_resting_instances(has_refused, has_stop, has_interrupt, has_block_revision, controls_len, collab_whole_message, launches_len, reborn_len, handoff_len)
}

///|
#export_name("postCommitPlanRejectionNoticesJson")
pub fn post_commit_plan_rejection_notices_json(items_json : String, agentless : Bool, sender_kind : String, message_id : String, quota_retry_kind : String, machine_offline_kind : String, launch_rejection_kind : String) -> String {
  @connectors_and_product_core.post_commit_plan_rejection_notices_json(items_json, agentless, sender_kind, message_id, quota_retry_kind, machine_offline_kind, launch_rejection_kind)
}

///|
#export_name("postCommitPlanLaunchGateJson")
pub fn post_commit_plan_launch_gate_json(input_json : String) -> String {
  @connectors_and_product_core.post_commit_plan_launch_gate_json(input_json)
}

///|
#export_name("postCommitPlanRestingWakeJson")
pub fn post_commit_plan_resting_wake_json(wakes_resting : Bool, has_work_target : Bool, work_target_mode : String, target_instance_id : String, message_id : String) -> String {
  @connectors_and_product_core.post_commit_plan_resting_wake_json(wakes_resting, has_work_target, work_target_mode, target_instance_id, message_id)
}

///|
#export_name("postCommitPlanPostLaunchFallbackJson")
pub fn post_commit_plan_post_launch_fallback_json(input_json : String) -> String {
  @connectors_and_product_core.post_commit_plan_post_launch_fallback_json(input_json)
}

///|
#export_name("postCommitBuildNornRefusalWakeJson")
pub fn post_commit_build_norn_refusal_wake_json(message_id : String, committed_at : String, sender_kind : String, sender_instance_id : String, requester_key : String) -> String {
  @connectors_and_product_core.post_commit_build_norn_refusal_wake_json(message_id, committed_at, sender_kind, sender_instance_id, requester_key)
}

///|
#export_name("postCommitBuildFirstSummonCmdJson")
pub fn post_commit_build_first_summon_cmd_json(channel_id : String, message_id : String, summon_message_id : String, actor_user_id : String, harness : String, declaration : String) -> String {
  @connectors_and_product_core.post_commit_build_first_summon_cmd_json(channel_id, message_id, summon_message_id, actor_user_id, harness, declaration)
}

///|
#export_name("postCommitDiffStringArraysJson")
pub fn post_commit_diff_string_arrays_json(prev_json : String, next_json : String) -> String {
  @connectors_and_product_core.post_commit_diff_string_arrays_json(prev_json, next_json)
}

///|
#export_name("postCommitPlanMessageDispatchJson")
pub fn post_commit_plan_message_dispatch_json(input_json : String) -> String {
  @connectors_and_product_core.post_commit_plan_message_dispatch_json(input_json)
}

///|
#export_name("postCommitPlanEditDispatchJson")
pub fn post_commit_plan_edit_dispatch_json(input_json : String) -> String {
  @connectors_and_product_core.post_commit_plan_edit_dispatch_json(input_json)
}

///|
#export_name("r2ValidateContentType")
pub fn r2_validate_content_type(raw_header : String) -> Bool {
  @connectors_and_product_core.r2_validate_content_type(raw_header)
}

///|
#export_name("r2ValidateContentLength")
pub fn r2_validate_content_length(has_header : Bool, raw_header : String, max_bytes : Int) -> Bool {
  @connectors_and_product_core.r2_validate_content_length(has_header, raw_header, max_bytes)
}

///|
#export_name("r2ValidateProductMediaRequestJson")
pub fn r2_validate_product_media_request_json(body_json : String, has_required_channel : Bool, required_channel_id : String) -> String {
  @connectors_and_product_core.r2_validate_product_media_request_json(body_json, has_required_channel, required_channel_id)
}

///|
#export_name("r2ValidateAuthorityResponseJson")
pub fn r2_validate_authority_response_json(ok : Bool, status : Int, payload_json : String, channel_id : String, message_id : String, attachment_id : String, has_expected_scope : Bool, expected_scope : String) -> String {
  @connectors_and_product_core.r2_validate_authority_response_json(ok, status, payload_json, channel_id, message_id, attachment_id, has_expected_scope, expected_scope)
}

///|
#export_name("r2AttachmentContentDisposition")
pub fn r2_attachment_content_disposition(name : String) -> String {
  @connectors_and_product_core.r2_attachment_content_disposition(name)
}

///|
#export_name("r2BareMimeType")
pub fn r2_bare_mime_type(raw : String) -> String {
  @connectors_and_product_core.r2_bare_mime_type(raw)
}

///|
#export_name("r2BuildProductMediaHeadersJson")
pub fn r2_build_product_media_headers_json(att_id : String, att_name : String, bare_mime : String, is_safe_inline : Bool, is_safe_attachment_only : Bool, att_version : Double, att_size : Double, content_hash : String, download : Bool) -> String {
  @connectors_and_product_core.r2_build_product_media_headers_json(att_id, att_name, bare_mime, is_safe_inline, is_safe_attachment_only, att_version, att_size, content_hash, download)
}

///|
#export_name("r2ValidateStreamTicketClaimsJson")
pub fn r2_validate_stream_ticket_claims_json(payload_json : String) -> String {
  @connectors_and_product_core.r2_validate_stream_ticket_claims_json(payload_json)
}

///|
#export_name("r2MatchesIfNoneMatch")
pub fn r2_matches_if_none_match(header : String, etag : String) -> Bool {
  @connectors_and_product_core.r2_matches_if_none_match(header, etag)
}

///|
#export_name("r2PlanStreamCacheAndConditionalJson")
pub fn r2_plan_stream_cache_and_conditional_json(method_str : String, force_download : Bool, expires_at_sec : Double, now_sec : Double, has_range : Bool, inm_header : String, etag : String) -> String {
  @connectors_and_product_core.r2_plan_stream_cache_and_conditional_json(method_str, force_download, expires_at_sec, now_sec, has_range, inm_header, etag)
}

///|
#export_name("r2ValidateStoredObjectMetadata")
pub fn r2_validate_stored_object_metadata(has_object : Bool, size : Double, has_native_sha : Bool, native_sha : String, has_custom_sha : Bool, custom_sha : String, etag : String, expected_bytes : Double, expected_hash : String) -> Bool {
  @connectors_and_product_core.r2_validate_stored_object_metadata(has_object, size, has_native_sha, native_sha, has_custom_sha, custom_sha, etag, expected_bytes, expected_hash)
}

///|
#export_name("r2IsValidSigningSecret")
pub fn r2_is_valid_signing_secret(secret : String) -> Bool {
  @connectors_and_product_core.r2_is_valid_signing_secret(secret)
}

///|
#export_name("notionNormalizeId")
pub fn notion_normalize_id(raw : String) -> String {
  @connectors_and_product_core.notion_normalize_id(raw)
}

///|
#export_name("notionValidatePrepareInputJson")
pub fn notion_validate_prepare_input_json(mode : String, space_name : String, import_key : String, space_id : String) -> String {
  @connectors_and_product_core.notion_validate_prepare_input_json(mode, space_name, import_key, space_id)
}

///|
#export_name("notionCheckPlannedBudgetJson")
pub fn notion_check_planned_budget_json(existing_count : Int, already_imported : Int, max_pages : Int, has_planned : Bool, planned_total : Double) -> String {
  @connectors_and_product_core.notion_check_planned_budget_json(existing_count, already_imported, max_pages, has_planned, planned_total)
}

///|
#export_name("notionParseDiscoveredWorkspaceJson")
pub fn notion_parse_discovered_workspace_json(has_cursor : Bool, me_json : String, session_ws_name : String, search_json : String, titles_json : String) -> String {
  @connectors_and_product_core.notion_parse_discovered_workspace_json(has_cursor, me_json, session_ws_name, search_json, titles_json)
}

///|
#export_name("notionFormatMediaReplacement")
pub fn notion_format_media_replacement(kind : String, source_type : String, label : String, url : String, inline_image : Bool, filename : String, failed : Bool) -> String {
  @connectors_and_product_core.notion_format_media_replacement(kind, source_type, label, url, inline_image, filename, failed)
}

///|
#export_name("notionExtractReloadPageIdsJson")
pub fn notion_extract_reload_page_ids_json(pages_json : String) -> String {
  @connectors_and_product_core.notion_extract_reload_page_ids_json(pages_json)
}

///|
#export_name("notionClassifySyncError")
pub fn notion_classify_sync_error(is_provider_err : Bool, status : Int, message : String) -> String {
  @connectors_and_product_core.notion_classify_sync_error(is_provider_err, status, message)
}

///|
#export_name("notionBlockNeedsChildren")
pub fn notion_block_needs_children(block_type : String, has_children : Bool, block_id : String) -> Bool {
  @connectors_and_product_core.notion_block_needs_children(block_type, has_children, block_id)
}

///|
#export_name("notionResolveTokenPlanJson")
pub fn notion_resolve_token_plan_json(import_session : String, source_space_id : String, notion_token : String) -> String {
  @connectors_and_product_core.notion_resolve_token_plan_json(import_session, source_space_id, notion_token)
}

///|
#export_name("notionValidateSyncInputJson")
pub fn notion_validate_sync_input_json(target_space_id : String, items_len : Int, max_items : Int) -> String {
  @connectors_and_product_core.notion_validate_sync_input_json(target_space_id, items_len, max_items)
}

///|
#export_name("r2BuildStreamTicketMediaJson")
pub fn r2_build_stream_ticket_media_json(channel_id : String, message_id : String, att_json : String, obj_json : String) -> String {
  @connectors_and_product_core.r2_build_stream_ticket_media_json(channel_id, message_id, att_json, obj_json)
}

///|
#export_name("xIsValidPostText")
pub fn x_is_valid_post_text(value : String) -> Bool {
  @connectors_and_product_core.x_is_valid_post_text(value)
}

///|
#export_name("xIsValidId")
pub fn x_is_valid_id(value : String) -> Bool {
  @connectors_and_product_core.x_is_valid_id(value)
}

///|
#export_name("xValidateAccountsJson")
pub fn x_validate_accounts_json(values_json : String) -> Bool {
  @connectors_and_product_core.x_validate_accounts_json(values_json)
}

///|
#export_name("xFilterRetiredAccountsJson")
pub fn x_filter_retired_accounts_json(values_json : String) -> String {
  @connectors_and_product_core.x_filter_retired_accounts_json(values_json)
}

///|
#export_name("xResolveAccountJson")
pub fn x_resolve_account_json(active_json : String, retired_json : String, account_selector : String) -> String {
  @connectors_and_product_core.x_resolve_account_json(active_json, retired_json, account_selector)
}

///|
#export_name("xVerifyFrozenAccountJson")
pub fn x_verify_frozen_account_json(active_json : String, account_id : String, account_generation : String, account_username : String) -> String {
  @connectors_and_product_core.x_verify_frozen_account_json(active_json, account_id, account_generation, account_username)
}

///|
#export_name("xParseActionJson")
pub fn x_parse_action_json(action : String, target : String, text : String) -> String {
  @connectors_and_product_core.x_parse_action_json(action, target, text)
}

///|
#export_name("xParseResponsePostJson")
pub fn x_parse_response_post_json(payload_json : String) -> String {
  @connectors_and_product_core.x_parse_response_post_json(payload_json)
}

///|
#export_name("xFormatAccountsSummaryJson")
pub fn x_format_accounts_summary_json(active_json : String, retired_json : String) -> String {
  @connectors_and_product_core.x_format_accounts_summary_json(active_json, retired_json)
}

///|
#export_name("xFormatReadPostJson")
pub fn x_format_read_post_json(expected_post_id : String, account_id : String, account_username : String, payload_json : String) -> String {
  @connectors_and_product_core.x_format_read_post_json(expected_post_id, account_id, account_username, payload_json)
}

///|
#export_name("xFormatTimelineJson")
pub fn x_format_timeline_json(account_id : String, account_username : String, payload_json : String) -> String {
  @connectors_and_product_core.x_format_timeline_json(account_id, account_username, payload_json)
}

///|
#export_name("xVerifyDeleteResponse")
pub fn x_verify_delete_response(payload_json : String) -> Bool {
  @connectors_and_product_core.x_verify_delete_response(payload_json)
}

///|
#export_name("xArticleParseStatementJson")
pub fn x_article_parse_statement_json(action : String, target : String, text : String) -> String {
  @connectors_and_product_core.x_article_parse_statement_json(action, target, text)
}

///|
#export_name("xArticleValidateCategoryForAllow")
pub fn x_article_validate_category_for_allow(category : String, allow : String, label : String) -> String {
  @connectors_and_product_core.x_article_validate_category_for_allow(category, allow, label)
}

///|
#export_name("xArticleParseResponseFieldJson")
pub fn x_article_parse_response_field_json(payload_json : String, field : String) -> String {
  @connectors_and_product_core.x_article_parse_response_field_json(payload_json, field)
}

///|
#export_name("xArticleReadFrozenMediaJson")
pub fn x_article_read_frozen_media_json(has_frozen_media : Bool, frozen_media_json : String, has_frozen_images : Bool, frozen_images_json : String) -> String {
  @connectors_and_product_core.x_article_read_frozen_media_json(has_frozen_media, frozen_media_json, has_frozen_images, frozen_images_json)
}

///|
#export_name("xArticleIsValidId19")
pub fn x_article_is_valid_id19(value : String) -> Bool {
  @connectors_and_product_core.x_article_is_valid_id19(value)
}
