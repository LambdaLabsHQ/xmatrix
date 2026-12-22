#export_name("asc_validate_credentials")
pub fn connectors_core__asc_validate_credentials(key_id_raw : String, issuer_id_raw : String, has_private_key : Bool) -> @connectors_core.PlanResult { @connectors_core.asc_validate_credentials(key_id_raw, issuer_id_raw, has_private_key) }
#export_name("asc_build_jwt_unsigned")
pub fn connectors_core__asc_build_jwt_unsigned(key_id : String, issuer_id : String, now_seconds : Int32) -> String { @connectors_core.asc_build_jwt_unsigned(key_id, issuer_id, now_seconds) }
#export_name("asc_parse_resource")
pub fn connectors_core__asc_parse_resource(raw_json : String) -> String { @connectors_core.asc_parse_resource(raw_json) }
#export_name("asc_related_id")
pub fn connectors_core__asc_related_id(row_json : String, name : String) -> String { @connectors_core.asc_related_id(row_json, name) }
#export_name("asc_related_ids")
pub fn connectors_core__asc_related_ids(row_json : String, name : String) -> FixedArray[String] { @connectors_core.asc_related_ids(row_json, name) }
#export_name("asc_validate_relationship_snapshot")
pub fn connectors_core__asc_validate_relationship_snapshot(raw_json : String) -> @connectors_core.PlanResult { @connectors_core.asc_validate_relationship_snapshot(raw_json) }
#export_name("asc_format_problem")
pub fn connectors_core__asc_format_problem(payload_json : String, quiet : Bool) -> String { @connectors_core.asc_format_problem(payload_json, quiet) }
#export_name("asc_encode_cursor")
pub fn connectors_core__asc_encode_cursor(search : String) -> String { @connectors_core.asc_encode_cursor(search) }
#export_name("asc_decode_cursor")
pub fn connectors_core__asc_decode_cursor(cursor : String) -> @connectors_core.PlanResult { @connectors_core.asc_decode_cursor(cursor) }
#export_name("asc_format_error_message")
pub fn connectors_core__asc_format_error_message(status : Int32, problem : String, fallback : String, is_report : Bool) -> String { @connectors_core.asc_format_error_message(status, problem, fallback, is_report) }
#export_name("asc_freeze_app_input")
pub fn connectors_core__asc_freeze_app_input(app_json : String, input_json : String, extra_preview_json : String) -> String { @connectors_core.asc_freeze_app_input(app_json, input_json, extra_preview_json) }
#export_name("asc_plan_webhook_sync")
pub fn connectors_core__asc_plan_webhook_sync(input_json : String) -> @connectors_core.PlanResult { @connectors_core.asc_plan_webhook_sync(input_json) }
#export_name("asc_validate_url_parts")
pub fn connectors_core__asc_validate_url_parts(expected_origin : String, actual_origin : String, pathname : String, has_userinfo_or_hash : Bool, require_version : Bool, page_label : String) -> @connectors_core.PlanResult { @connectors_core.asc_validate_url_parts(expected_origin, actual_origin, pathname, has_userinfo_or_hash, require_version, page_label) }
#export_name("asc_process_page_response")
pub fn connectors_core__asc_process_page_response(response_json : String, max_page_size : Int32, page_label : String) -> @connectors_core.PlanResult { @connectors_core.asc_process_page_response(response_json, max_page_size, page_label) }
#export_name("cf_split_account")
pub fn connectors_core__cf_split_account(value : String) -> String { @connectors_core.cf_split_account(value) }
#export_name("cf_read_only_sql")
pub fn connectors_core__cf_read_only_sql(sql : String) -> String { @connectors_core.cf_read_only_sql(sql) }
#export_name("cf_check_api_payload")
pub fn connectors_core__cf_check_api_payload(payload_json : String) -> @connectors_core.PlanResult { @connectors_core.cf_check_api_payload(payload_json) }
#export_name("cf_select_target")
pub fn connectors_core__cf_select_target(input_json : String) -> @connectors_core.PlanResult { @connectors_core.cf_select_target(input_json) }
#export_name("cf_format_grant_refusal")
pub fn connectors_core__cf_format_grant_refusal(input_json : String) -> String { @connectors_core.cf_format_grant_refusal(input_json) }
#export_name("cf_parse_action")
pub fn connectors_core__cf_parse_action(action : String, target : String, text : String) -> @connectors_core.PlanResult { @connectors_core.cf_parse_action(action, target, text) }
#export_name("cf_put_dns_content")
pub fn connectors_core__cf_put_dns_content(dns_type : String, raw : String) -> @connectors_core.PlanResult { @connectors_core.cf_put_dns_content(dns_type, raw) }
#export_name("cf_build_query_logs_body")
pub fn connectors_core__cf_build_query_logs_body(script : String, level : String, minutes : Int32, now_ms : Double) -> String { @connectors_core.cf_build_query_logs_body(script, level, minutes, now_ms) }
#export_name("cf_format_query_logs")
pub fn connectors_core__cf_format_query_logs(script : String, account : String, level : String, minutes : Int32, result_json : String) -> String { @connectors_core.cf_format_query_logs(script, account, level, minutes, result_json) }
#export_name("cf_parse_deployments")
pub fn connectors_core__cf_parse_deployments(result_json : String) -> String { @connectors_core.cf_parse_deployments(result_json) }
#export_name("cf_format_deployments")
pub fn connectors_core__cf_format_deployments(script : String, account : String, deployments_json : String) -> String { @connectors_core.cf_format_deployments(script, account, deployments_json) }
#export_name("cf_format_d1_query")
pub fn connectors_core__cf_format_d1_query(input_json : String) -> String { @connectors_core.cf_format_d1_query(input_json) }
#export_name("cf_dns_plan_change")
pub fn connectors_core__cf_dns_plan_change(input_json : String) -> @connectors_core.PlanResult { @connectors_core.cf_dns_plan_change(input_json) }
#export_name("cf_dns_confirm_result")
pub fn connectors_core__cf_dns_confirm_result(input_json : String) -> @connectors_core.PlanResult { @connectors_core.cf_dns_confirm_result(input_json) }
#export_name("cf_setting_plan_change")
pub fn connectors_core__cf_setting_plan_change(input_json : String) -> @connectors_core.PlanResult { @connectors_core.cf_setting_plan_change(input_json) }
#export_name("cf_format_list_response")
pub fn connectors_core__cf_format_list_response(kind : String, input_json : String) -> String { @connectors_core.cf_format_list_response(kind, input_json) }
#export_name("cf_format_domain_check")
pub fn connectors_core__cf_format_domain_check(domain : String, row_json : String) -> String { @connectors_core.cf_format_domain_check(domain, row_json) }
#export_name("cf_plan_register_domain")
pub fn connectors_core__cf_plan_register_domain(domain : String, row_json : String) -> @connectors_core.PlanResult { @connectors_core.cf_plan_register_domain(domain, row_json) }
#export_name("cf_format_register_domain")
pub fn connectors_core__cf_format_register_domain(domain : String, cost : String, renewal : String, currency : String, created_json : String) -> @connectors_core.PlanResult { @connectors_core.cf_format_register_domain(domain, cost, renewal, currency, created_json) }
#export_name("cf_format_send_email_result")
pub fn connectors_core__cf_format_send_email_result(from : String, to : String, sent_json : String) -> @connectors_core.PlanResult { @connectors_core.cf_format_send_email_result(from, to, sent_json) }
#export_name("cf_zone_suffixes")
pub fn connectors_core__cf_zone_suffixes(hostname : String) -> FixedArray[String] { @connectors_core.cf_zone_suffixes(hostname) }
#export_name("cf_verify_exact_zone")
pub fn connectors_core__cf_verify_exact_zone(domain : String, account : String, zones_json : String) -> @connectors_core.PlanResult { @connectors_core.cf_verify_exact_zone(domain, account, zones_json) }
#export_name("cf_plan_rollback")
pub fn connectors_core__cf_plan_rollback(script : String, account : String, input_version : String, reason : String, deployments_json : String) -> @connectors_core.PlanResult { @connectors_core.cf_plan_rollback(script, account, input_version, reason, deployments_json) }
#export_name("cf_plan_put_dns")
pub fn connectors_core__cf_plan_put_dns(input_json : String) -> @connectors_core.PlanResult { @connectors_core.cf_plan_put_dns(input_json) }
#export_name("cf_setting_confirm_result")
pub fn connectors_core__cf_setting_confirm_result(zone_name : String, setting : String, value : String, changed : Bool, response_json : String) -> @connectors_core.PlanResult { @connectors_core.cf_setting_confirm_result(zone_name, setting, value, changed, response_json) }
#export_name("cf_check_alert_type")
pub fn connectors_core__cf_check_alert_type(alert_type : String, groups_json : String) -> String { @connectors_core.cf_check_alert_type(alert_type, groups_json) }
#export_name("cf_plan_policy_sync")
pub fn connectors_core__cf_plan_policy_sync(alert_type : String, space_id : String, hook_id : String, policies_json : String) -> String { @connectors_core.cf_plan_policy_sync(alert_type, space_id, hook_id, policies_json) }
#export_name("cmd_resolve_action_policy")
pub fn connectors_core__cmd_resolve_action_policy(has_manifest : Bool, effect : String, db_mode : String, default_permission : String) -> String { @connectors_core.cmd_resolve_action_policy(has_manifest, effect, db_mode, default_permission) }
#export_name("cmd_action_refusal")
pub fn connectors_core__cmd_action_refusal(action_id : String, mode : String) -> String { @connectors_core.cmd_action_refusal(action_id, mode) }
#export_name("cmd_action_authority_failure")
pub fn connectors_core__cmd_action_authority_failure(error_code : String, error_message : String, slack_workspace_taken_code : String) -> String { @connectors_core.cmd_action_authority_failure(error_code, error_message, slack_workspace_taken_code) }
#export_name("cmd_approval_receipt")
pub fn connectors_core__cmd_approval_receipt(name : String, action_id : String, request_id : String, status : String) -> String { @connectors_core.cmd_approval_receipt(name, action_id, request_id, status) }
#export_name("cmd_action_preview")
pub fn connectors_core__cmd_action_preview(provider_id : String, action_id : String, prepared_json : String, target : String, text : String) -> String { @connectors_core.cmd_action_preview(provider_id, action_id, prepared_json, target, text) }
#export_name("cmd_check_missing_credentials")
pub fn connectors_core__cmd_check_missing_credentials(provider_name : String, requires_json : String, credentials_json : String, declared_fields_json : String) -> @connectors_core.PlanResult { @connectors_core.cmd_check_missing_credentials(provider_name, requires_json, credentials_json, declared_fields_json) }
#export_name("cmd_format_queued_receipt")
pub fn connectors_core__cmd_format_queued_receipt(manifest_name : String, action_id : String, request_id : String) -> String { @connectors_core.cmd_format_queued_receipt(manifest_name, action_id, request_id) }
#export_name("cmd_format_call_outcome")
pub fn connectors_core__cmd_format_call_outcome(visibility : String, ok : Bool, summary : String, url : String, is_provider_err : Bool, error_status : Int32, is_remedy : Bool, error_msg : String, private_mask : String) -> @connectors_core.PlanResult { @connectors_core.cmd_format_call_outcome(visibility, ok, summary, url, is_provider_err, error_status, is_remedy, error_msg, private_mask) }
#export_name("gcp_mon_parse_create_uptime_check")
pub fn connectors_core__gcp_mon_parse_create_uptime_check(project : String, raw_json : String) -> @connectors_core.PlanResult { @connectors_core.gcp_mon_parse_create_uptime_check(project, raw_json) }
#export_name("gcp_mon_parse_update_uptime_check")
pub fn connectors_core__gcp_mon_parse_update_uptime_check(project : String, id : String, raw_json : String) -> @connectors_core.PlanResult { @connectors_core.gcp_mon_parse_update_uptime_check(project, id, raw_json) }
#export_name("gcp_mon_merge_update_uptime_check")
pub fn connectors_core__gcp_mon_merge_update_uptime_check(current_json : String, patch_json : String) -> @connectors_core.PlanResult { @connectors_core.gcp_mon_merge_update_uptime_check(current_json, patch_json) }
#export_name("gcp_mon_parse_create_notification_channel")
pub fn connectors_core__gcp_mon_parse_create_notification_channel(project : String, raw_json : String) -> @connectors_core.PlanResult { @connectors_core.gcp_mon_parse_create_notification_channel(project, raw_json) }
#export_name("gcp_mon_parse_alert_policy")
pub fn connectors_core__gcp_mon_parse_alert_policy(project : String, id : String, raw_json : String, is_update : Bool) -> @connectors_core.PlanResult { @connectors_core.gcp_mon_parse_alert_policy(project, id, raw_json, is_update) }
#export_name("gcp_mon_redact_url")
pub fn connectors_core__gcp_mon_redact_url(raw : String) -> String { @connectors_core.gcp_mon_redact_url(raw) }
#export_name("gcp_mon_format_list_row")
pub fn connectors_core__gcp_mon_format_list_row(resource : String, row_json : String) -> String { @connectors_core.gcp_mon_format_list_row(resource, row_json) }
#export_name("gmail_validate_path")
pub fn connectors_core__gmail_validate_path(method_name : String, path : String, upload : Bool) -> @connectors_core.PlanResult { @connectors_core.gmail_validate_path(method_name, path, upload) }
#export_name("gmail_decode_entities")
pub fn connectors_core__gmail_decode_entities(value : String) -> String { @connectors_core.gmail_decode_entities(value) }
#export_name("gmail_html_to_text")
pub fn connectors_core__gmail_html_to_text(html : String) -> String { @connectors_core.gmail_html_to_text(html) }
#export_name("gmail_plain_stands_in_for_html")
pub fn connectors_core__gmail_plain_stands_in_for_html(plain : String, html : String) -> Bool { @connectors_core.gmail_plain_stands_in_for_html(plain, html) }
#export_name("gmail_extract_links")
pub fn connectors_core__gmail_extract_links(plain : String, html : String) -> String { @connectors_core.gmail_extract_links(plain, html) }
#export_name("gmail_extract_bodies")
pub fn connectors_core__gmail_extract_bodies(payload_json : String) -> String { @connectors_core.gmail_extract_bodies(payload_json) }
#export_name("gmail_find_external_bodies")
pub fn connectors_core__gmail_find_external_bodies(payload_json : String) -> String { @connectors_core.gmail_find_external_bodies(payload_json) }
#export_name("gmail_format_message_text")
pub fn connectors_core__gmail_format_message_text(message_json : String, id : String, mailbox : String) -> @connectors_core.PlanResult { @connectors_core.gmail_format_message_text(message_json, id, mailbox) }
#export_name("gmail_format_message_line")
pub fn connectors_core__gmail_format_message_line(message_json : String) -> String { @connectors_core.gmail_format_message_line(message_json) }
#export_name("gmail_build_from_header")
pub fn connectors_core__gmail_build_from_header(address : String, name : String) -> String { @connectors_core.gmail_build_from_header(address, name) }
#export_name("gmail_build_raw_message")
pub fn connectors_core__gmail_build_raw_message(headers_json : String, body : String) -> String { @connectors_core.gmail_build_raw_message(headers_json, body) }
#export_name("gmail_file_headers")
pub fn connectors_core__gmail_file_headers(name : String, mime_type : String) -> FixedArray[String] { @connectors_core.gmail_file_headers(name, mime_type) }
#export_name("gmail_parse_action")
pub fn connectors_core__gmail_parse_action(action : String, target : String, text : String) -> @connectors_core.PlanResult { @connectors_core.gmail_parse_action(action, target, text) }
#export_name("gmail_preview_json")
pub fn connectors_core__gmail_preview_json(prepared_json : String) -> String { @connectors_core.gmail_preview_json(prepared_json) }
#export_name("gmail_parse_send_as_aliases")
pub fn connectors_core__gmail_parse_send_as_aliases(listed_json : String, mailbox_address : String) -> @connectors_core.PlanResult { @connectors_core.gmail_parse_send_as_aliases(listed_json, mailbox_address) }
#export_name("gmail_plan_reply_headers")
pub fn connectors_core__gmail_plan_reply_headers(input_json : String) -> @connectors_core.PlanResult { @connectors_core.gmail_plan_reply_headers(input_json) }
#export_name("gmail_summarize_draft")
pub fn connectors_core__gmail_summarize_draft(draft_json : String) -> @connectors_core.PlanResult { @connectors_core.gmail_summarize_draft(draft_json) }
#export_name("gmail_extract_sender_address")
pub fn connectors_core__gmail_extract_sender_address(from : String, mailbox_address : String) -> String { @connectors_core.gmail_extract_sender_address(from, mailbox_address) }
#export_name("gmail_resolve_sending_identity")
pub fn connectors_core__gmail_resolve_sending_identity(input_json : String) -> @connectors_core.PlanResult { @connectors_core.gmail_resolve_sending_identity(input_json) }
#export_name("gmail_format_list_summary")
pub fn connectors_core__gmail_format_list_summary(kind : String, query : String, several : Bool, lines_json : String) -> String { @connectors_core.gmail_format_list_summary(kind, query, several, lines_json) }
#export_name("gmail_format_receipt")
pub fn connectors_core__gmail_format_receipt(action : String, input_json : String, sent_id : String) -> String { @connectors_core.gmail_format_receipt(action, input_json, sent_id) }
#export_name("admob_valid_app_id")
pub fn connectors_core__admob_valid_app_id(value : String) -> Bool { @connectors_core.admob_valid_app_id(value) }
#export_name("admob_valid_ad_unit_id")
pub fn connectors_core__admob_valid_ad_unit_id(value : String) -> Bool { @connectors_core.admob_valid_ad_unit_id(value) }
#export_name("admob_parse_report_options")
pub fn connectors_core__admob_parse_report_options(input : String) -> @connectors_core.PlanResult { @connectors_core.admob_parse_report_options(input) }
#export_name("admob_report_metrics")
pub fn connectors_core__admob_report_metrics(options_json : String) -> FixedArray[String] { @connectors_core.admob_report_metrics(options_json) }
#export_name("admob_build_report_body")
pub fn connectors_core__admob_build_report_body(options_json : String, start : String, end : String, time_zone : String) -> String { @connectors_core.admob_build_report_body(options_json, start, end, time_zone) }
#export_name("admob_format_micros")
pub fn connectors_core__admob_format_micros(raw : String) -> String { @connectors_core.admob_format_micros(raw) }
#export_name("admob_parse_list_adunits")
pub fn connectors_core__admob_parse_list_adunits(raw : String) -> @connectors_core.PlanResult { @connectors_core.admob_parse_list_adunits(raw) }
#export_name("admob_format_accounts")
pub fn connectors_core__admob_format_accounts(result_json : String) -> @connectors_core.PlanResult { @connectors_core.admob_format_accounts(result_json) }
#export_name("admob_format_apps")
pub fn connectors_core__admob_format_apps(account : String, result_json : String) -> @connectors_core.PlanResult { @connectors_core.admob_format_apps(account, result_json) }
#export_name("admob_format_adunits")
pub fn connectors_core__admob_format_adunits(account : String, app_filter : String, result_json : String) -> @connectors_core.PlanResult { @connectors_core.admob_format_adunits(account, app_filter, result_json) }
#export_name("admob_format_report")
pub fn connectors_core__admob_format_report(input_json : String) -> @connectors_core.PlanResult { @connectors_core.admob_format_report(input_json) }
#export_name("gplay_normalize_reports_bucket")
pub fn connectors_core__gplay_normalize_reports_bucket(raw : String) -> String { @connectors_core.gplay_normalize_reports_bucket(raw) }
#export_name("gplay_vital_spec_info")
pub fn connectors_core__gplay_vital_spec_info(metric : String) -> @connectors_core.PlanResult { @connectors_core.gplay_vital_spec_info(metric) }
#export_name("gplay_parse_vitals_options")
pub fn connectors_core__gplay_parse_vitals_options(input : String) -> @connectors_core.PlanResult { @connectors_core.gplay_parse_vitals_options(input) }
#export_name("gplay_parse_action")
pub fn connectors_core__gplay_parse_action(action : String, target : String, text : String, now_ms : Double) -> @connectors_core.PlanResult { @connectors_core.gplay_parse_action(action, target, text, now_ms) }
#export_name("gplay_build_vital_query")
pub fn connectors_core__gplay_build_vital_query(metric : String, metadata_json : String, days : Int32, by_dim : String, overview : Bool, now_ms : Double) -> String { @connectors_core.gplay_build_vital_query(metric, metadata_json, days, by_dim, overview, now_ms) }
#export_name("gplay_format_vitals_overview")
pub fn connectors_core__gplay_format_vitals_overview(input_json : String) -> String { @connectors_core.gplay_format_vitals_overview(input_json) }
#export_name("gplay_format_vitals_metric")
pub fn connectors_core__gplay_format_vitals_metric(input_json : String) -> String { @connectors_core.gplay_format_vitals_metric(input_json) }
#export_name("gplay_build_error_issues_query")
pub fn connectors_core__gplay_build_error_issues_query(days : Int32, limit : Int32, issue_type : String, now_ms : Double) -> String { @connectors_core.gplay_build_error_issues_query(days, limit, issue_type, now_ms) }
#export_name("gplay_format_error_issues")
pub fn connectors_core__gplay_format_error_issues(package_name : String, days : Int32, response_json : String) -> String { @connectors_core.gplay_format_error_issues(package_name, days, response_json) }
#export_name("gplay_format_anomalies")
pub fn connectors_core__gplay_format_anomalies(package_name : String, response_json : String) -> String { @connectors_core.gplay_format_anomalies(package_name, response_json) }
#export_name("gplay_format_reviews")
pub fn connectors_core__gplay_format_reviews(package_name : String, unanswered : Bool, response_json : String) -> String { @connectors_core.gplay_format_reviews(package_name, unanswered, response_json) }
#export_name("gplay_format_voided_purchases")
pub fn connectors_core__gplay_format_voided_purchases(package_name : String, days : Int32, response_json : String) -> String { @connectors_core.gplay_format_voided_purchases(package_name, days, response_json) }
#export_name("gplay_parse_service_account")
pub fn connectors_core__gplay_parse_service_account(raw : String) -> @connectors_core.PlanResult { @connectors_core.gplay_parse_service_account(raw) }
#export_name("gplay_parse_csv_rows")
pub fn connectors_core__gplay_parse_csv_rows(csv : String, max_rows : Int32) -> String { @connectors_core.gplay_parse_csv_rows(csv, max_rows) }
#export_name("gplay_summarize_play_csv")
pub fn connectors_core__gplay_summarize_play_csv(csv_text : String, max_rows : Int32) -> String { @connectors_core.gplay_summarize_play_csv(csv_text, max_rows) }
#export_name("gplay_storage_refused_error")
pub fn connectors_core__gplay_storage_refused_error(input_json : String) -> @connectors_core.PlanResult { @connectors_core.gplay_storage_refused_error(input_json) }
#export_name("gplay_plan_store_reports")
pub fn connectors_core__gplay_plan_store_reports(input_json : String) -> @connectors_core.PlanResult { @connectors_core.gplay_plan_store_reports(input_json) }
#export_name("gplay_format_store_reports_list")
pub fn connectors_core__gplay_format_store_reports_list(package_name : String, bucket : String, listed_json : String) -> String { @connectors_core.gplay_format_store_reports_list(package_name, bucket, listed_json) }
#export_name("graphql_classify_document")
pub fn connectors_core__graphql_classify_document(source : String, operation_name : String) -> @connectors_core.PlanResult { @connectors_core.graphql_classify_document(source, operation_name) }
#export_name("graphql_parse_schema_target")
pub fn connectors_core__graphql_parse_schema_target(provider_id : String, target : String, text : String) -> @connectors_core.PlanResult { @connectors_core.graphql_parse_schema_target(provider_id, target, text) }
#export_name("graphql_format_schema_overview")
pub fn connectors_core__graphql_format_schema_overview(provider_id : String, provider_name : String, schema_overview : String, recipes_json : String) -> String { @connectors_core.graphql_format_schema_overview(provider_id, provider_name, schema_overview, recipes_json) }
#export_name("graphql_format_plan_summary")
pub fn connectors_core__graphql_format_plan_summary(input_json : String) -> String { @connectors_core.graphql_format_plan_summary(input_json) }
#export_name("graphql_check_mutation_response")
pub fn connectors_core__graphql_check_mutation_response(provider_name : String, root_fields_json : String, data_json : String) -> @connectors_core.PlanResult { @connectors_core.graphql_check_mutation_response(provider_name, root_fields_json, data_json) }
#export_name("graphql_validate_extract")
pub fn connectors_core__graphql_validate_extract(input_json : String) -> @connectors_core.PlanResult { @connectors_core.graphql_validate_extract(input_json) }
#export_name("oauth_google_grant_info")
pub fn connectors_core__oauth_google_grant_info(provider_id : String) -> @connectors_core.PlanResult { @connectors_core.oauth_google_grant_info(provider_id) }
#export_name("oauth_shared_client_prefix")
pub fn connectors_core__oauth_shared_client_prefix(provider_id : String) -> String { @connectors_core.oauth_shared_client_prefix(provider_id) }
#export_name("oauth_additional_scopes")
pub fn connectors_core__oauth_additional_scopes(provider_id : String, storage_scope : Bool, cf_zone_scope : Bool) -> FixedArray[String] { @connectors_core.oauth_additional_scopes(provider_id, storage_scope, cf_zone_scope) }
#export_name("oauth_should_forget_on_disconnect")
pub fn connectors_core__oauth_should_forget_on_disconnect(provider_id : String, flow : String) -> Bool { @connectors_core.oauth_should_forget_on_disconnect(provider_id, flow) }
#export_name("oauth_validate_bitbucket_grant")
pub fn connectors_core__oauth_validate_bitbucket_grant(payload_json : String, initial : Bool) -> @connectors_core.PlanResult { @connectors_core.oauth_validate_bitbucket_grant(payload_json, initial) }
#export_name("oauth_build_authorize_claims")
pub fn connectors_core__oauth_build_authorize_claims(input_json : String) -> String { @connectors_core.oauth_build_authorize_claims(input_json) }
#export_name("oauth_validate_verified_state_claims")
pub fn connectors_core__oauth_validate_verified_state_claims(input_json : String) -> @connectors_core.PlanResult { @connectors_core.oauth_validate_verified_state_claims(input_json) }
#export_name("oauth_describe_google_token_error")
pub fn connectors_core__oauth_describe_google_token_error(provider_id : String, payload_json : String) -> String { @connectors_core.oauth_describe_google_token_error(provider_id, payload_json) }
#export_name("oauth_build_token_fields")
pub fn connectors_core__oauth_build_token_fields(input_json : String) -> @connectors_core.PlanResult { @connectors_core.oauth_build_token_fields(input_json) }
#export_name("oauth_extract_provider_context")
pub fn connectors_core__oauth_extract_provider_context(provider_id : String, response_json : String) -> String { @connectors_core.oauth_extract_provider_context(provider_id, response_json) }
#export_name("oauth_validate_routed_installation")
pub fn connectors_core__oauth_validate_routed_installation(provider_id : String, payload_json : String) -> @connectors_core.PlanResult { @connectors_core.oauth_validate_routed_installation(provider_id, payload_json) }
#export_name("oauth_plan_refresh_check")
pub fn connectors_core__oauth_plan_refresh_check(input_json : String) -> @connectors_core.PlanResult { @connectors_core.oauth_plan_refresh_check(input_json) }
#export_name("oauth_build_authorize_params")
pub fn connectors_core__oauth_build_authorize_params(input_json : String) -> String { @connectors_core.oauth_build_authorize_params(input_json) }
#export_name("oauth_check_token_payload")
pub fn connectors_core__oauth_check_token_payload(provider_id : String, provider_name : String, payload_json : String) -> @connectors_core.PlanResult { @connectors_core.oauth_check_token_payload(provider_id, provider_name, payload_json) }
#export_name("sentry_is_group_id")
pub fn connectors_core__sentry_is_group_id(s : String) -> Bool { @connectors_core.sentry_is_group_id(s) }
#export_name("sentry_parse_action")
pub fn connectors_core__sentry_parse_action(action : String, target : String, text : String) -> @connectors_core.PlanResult { @connectors_core.sentry_parse_action(action, target, text) }
#export_name("sentry_extract_exception_context")
pub fn connectors_core__sentry_extract_exception_context(entries_json : String, mechanisms_json : String) -> @connectors_core.PlanResult { @connectors_core.sentry_extract_exception_context(entries_json, mechanisms_json) }
#export_name("sentry_validate_issue_event")
pub fn connectors_core__sentry_validate_issue_event(issue_id : String, input_issue : String, issue_json : String, event_json : String) -> @connectors_core.PlanResult { @connectors_core.sentry_validate_issue_event(issue_id, input_issue, issue_json, event_json) }
#export_name("sentry_format_issue_list")
pub fn connectors_core__sentry_format_issue_list(project : String, search : String, items_json : String) -> @connectors_core.PlanResult { @connectors_core.sentry_format_issue_list(project, search, items_json) }
#export_name("sentry_format_project_list")
pub fn connectors_core__sentry_format_project_list(organization : String, items_json : String) -> @connectors_core.PlanResult { @connectors_core.sentry_format_project_list(organization, items_json) }
#export_name("sentry_select_public_dsn")
pub fn connectors_core__sentry_select_public_dsn(items_json : String, allow_http : Bool, project_slug : String) -> @connectors_core.PlanResult { @connectors_core.sentry_select_public_dsn(items_json, allow_http, project_slug) }
#export_name("sentry_select_team")
pub fn connectors_core__sentry_select_team(items_json : String, org_slug : String) -> @connectors_core.PlanResult { @connectors_core.sentry_select_team(items_json, org_slug) }
#export_name("sentry_validate_created_project")
pub fn connectors_core__sentry_validate_created_project(created_json : String, expected_slug : String, fallback_name : String) -> @connectors_core.PlanResult { @connectors_core.sentry_validate_created_project(created_json, expected_slug, fallback_name) }
#export_name("x_ads_parse_action")
pub fn connectors_core__x_ads_parse_action(action : String, target : String, text : String) -> @connectors_core.PlanResult { @connectors_core.x_ads_parse_action(action, target, text) }
#export_name("x_ads_resolve_window")
pub fn connectors_core__x_ads_resolve_window(input_json : String, now_ms : Double) -> @connectors_core.PlanResult { @connectors_core.x_ads_resolve_window(input_json, now_ms) }
#export_name("x_ads_format_accounts")
pub fn connectors_core__x_ads_format_accounts(username : String, payload_json : String) -> String { @connectors_core.x_ads_format_accounts(username, payload_json) }
#export_name("x_ads_format_campaigns")
pub fn connectors_core__x_ads_format_campaigns(username : String, ads_account_id : String, limit_in : Int32, payload_json : String) -> String { @connectors_core.x_ads_format_campaigns(username, ads_account_id, limit_in, payload_json) }
#export_name("x_ads_format_funding")
pub fn connectors_core__x_ads_format_funding(username : String, ads_account_id : String, limit_in : Int32, payload_json : String) -> String { @connectors_core.x_ads_format_funding(username, ads_account_id, limit_in, payload_json) }
#export_name("x_ads_extract_entity_meta")
pub fn connectors_core__x_ads_extract_entity_meta(listed_json : String) -> String { @connectors_core.x_ads_extract_entity_meta(listed_json) }
#export_name("x_ads_format_stats_report")
pub fn connectors_core__x_ads_format_stats_report(input_json : String) -> String { @connectors_core.x_ads_format_stats_report(input_json) }
#export_name("x_media_parse_action")
pub fn connectors_core__x_media_parse_action(action : String, target : String, text : String) -> @connectors_core.PlanResult { @connectors_core.x_media_parse_action(action, target, text) }
#export_name("x_media_format_upload_summary")
pub fn connectors_core__x_media_format_upload_summary(input_json : String) -> String { @connectors_core.x_media_format_upload_summary(input_json) }
#export_name("x_media_format_publish_summary")
pub fn connectors_core__x_media_format_publish_summary(input_json : String) -> String { @connectors_core.x_media_format_publish_summary(input_json) }
#export_name("x_media_format_thread_summary")
pub fn connectors_core__x_media_format_thread_summary(input_json : String) -> String { @connectors_core.x_media_format_thread_summary(input_json) }
#export_name("x_media_format_thread_partial_error")
pub fn connectors_core__x_media_format_thread_partial_error(input_json : String) -> String { @connectors_core.x_media_format_thread_partial_error(input_json) }
#export_name("x_media_format_status_summary")
pub fn connectors_core__x_media_format_status_summary(username : String, account_id : String, media_id : String, state : String, check_after_seconds : Int32) -> String { @connectors_core.x_media_format_status_summary(username, account_id, media_id, state, check_after_seconds) }
