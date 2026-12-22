#export_name("adminHandleBackfillLimit")
pub fn runtime_contracts__admin_handle_backfill_limit(is_finite : Bool, value : Double) -> Int32 { @runtime_contracts.admin_handle_backfill_limit(is_finite, value) }
#export_name("adminOverviewRowLimit")
pub fn runtime_contracts__admin_overview_row_limit(is_finite : Bool, parsed : Double) -> Int32 { @runtime_contracts.admin_overview_row_limit(is_finite, parsed) }
#export_name("adminOverviewUserLimit")
pub fn runtime_contracts__admin_overview_user_limit(is_finite : Bool, parsed : Double) -> Int32 { @runtime_contracts.admin_overview_user_limit(is_finite, parsed) }
#export_name("adminOverviewActivityDays")
pub fn runtime_contracts__admin_overview_activity_days(is_finite : Bool, parsed : Double) -> Int32 { @runtime_contracts.admin_overview_activity_days(is_finite, parsed) }
#export_name("adminAuditLimit")
pub fn runtime_contracts__admin_audit_limit(is_finite : Bool, parsed : Double) -> Int32 { @runtime_contracts.admin_audit_limit(is_finite, parsed) }
#export_name("adminUserDetailHubRoute")
pub fn runtime_contracts__admin_user_detail_hub_route(user_id : String) -> String { @runtime_contracts.admin_user_detail_hub_route(user_id) }
#export_name("adminUserDetailWebRoute")
pub fn runtime_contracts__admin_user_detail_web_route(user_id : String) -> String { @runtime_contracts.admin_user_detail_web_route(user_id) }
#export_name("adminUserDeletionHubRoute")
pub fn runtime_contracts__admin_user_deletion_hub_route(user_id : String) -> String { @runtime_contracts.admin_user_deletion_hub_route(user_id) }
#export_name("adminUserDeletionWebRoute")
pub fn runtime_contracts__admin_user_deletion_web_route(user_id : String) -> String { @runtime_contracts.admin_user_deletion_web_route(user_id) }
#export_name("adminUserDeleteHubRoute")
pub fn runtime_contracts__admin_user_delete_hub_route(user_id : String) -> String { @runtime_contracts.admin_user_delete_hub_route(user_id) }
#export_name("adminUserDeleteWebRoute")
pub fn runtime_contracts__admin_user_delete_web_route(user_id : String) -> String { @runtime_contracts.admin_user_delete_web_route(user_id) }
#export_name("initAgentPresetsJson")
pub fn runtime_contracts__init_agent_presets_json(raw_json : String) -> Int32 { @runtime_contracts.init_agent_presets_json(raw_json) }
#export_name("refusedAgentHarnessId")
pub fn runtime_contracts__refused_agent_harness_id(runtime_or_type : String?) -> String? { @runtime_contracts.refused_agent_harness_id(runtime_or_type) }
#export_name("refusedAgentHarnessMessage")
pub fn runtime_contracts__refused_agent_harness_message(runtime_or_type : String?) -> String? { @runtime_contracts.refused_agent_harness_message(runtime_or_type) }
#export_name("agentPresetIndexById")
pub fn runtime_contracts__agent_preset_index_by_id(id : String?) -> Int32 { @runtime_contracts.agent_preset_index_by_id(id) }
#export_name("agentPresetIndexForLauncher")
pub fn runtime_contracts__agent_preset_index_for_launcher(runtime_or_type : String?) -> Int32 { @runtime_contracts.agent_preset_index_for_launcher(runtime_or_type) }
#export_name("agentLaunchExecutable")
pub fn runtime_contracts__agent_launch_executable(runtime : String) -> String { @runtime_contracts.agent_launch_executable(runtime) }
#export_name("normalizeAgentPresetRuntime")
pub fn runtime_contracts__normalize_agent_preset_runtime(runtime_or_type : String?) -> String? { @runtime_contracts.normalize_agent_preset_runtime(runtime_or_type) }
#export_name("agentAccessModesJson")
pub fn runtime_contracts__agent_access_modes_json(preset_json : String) -> FixedArray[String] { @runtime_contracts.agent_access_modes_json(preset_json) }
#export_name("registrationAccessAskCapability")
pub fn runtime_contracts__registration_access_ask_capability(backend : String?) -> String { @runtime_contracts.registration_access_ask_capability(backend) }
#export_name("agentAccessGrantJson")
pub fn runtime_contracts__agent_access_grant_json(preset_json : String, mode : String) -> String { @runtime_contracts.agent_access_grant_json(preset_json, mode) }
#export_name("agentHarnessSpecJson")
pub fn runtime_contracts__agent_harness_spec_json(preset_id : String?, runtime : String?) -> String? { @runtime_contracts.agent_harness_spec_json(preset_id, runtime) }
#export_name("resolveMachineSpawnHarnessJson")
pub fn runtime_contracts__resolve_machine_spawn_harness_json(command_json : String) -> String? { @runtime_contracts.resolve_machine_spawn_harness_json(command_json) }
#export_name("agentAvatarUrlFromMetadataJson")
pub fn runtime_contracts__agent_avatar_url_from_metadata_json(metadata_json : String, agent_type : String?) -> String? { @runtime_contracts.agent_avatar_url_from_metadata_json(metadata_json, agent_type) }
#export_name("isLiveAgentStatusJson")
pub fn runtime_contracts__is_live_agent_status_json(raw_json : String) -> Bool { @runtime_contracts.is_live_agent_status_json(raw_json) }
#export_name("isAgentStatusJson")
pub fn runtime_contracts__is_agent_status_json(raw_json : String) -> Bool { @runtime_contracts.is_agent_status_json(raw_json) }
#export_name("isAgentInstanceRestJson")
pub fn runtime_contracts__is_agent_instance_rest_json(raw_json : String) -> Bool { @runtime_contracts.is_agent_instance_rest_json(raw_json) }
#export_name("isAddressableAgentInstanceJson")
pub fn runtime_contracts__is_addressable_agent_instance_json(raw_json : String) -> Bool { @runtime_contracts.is_addressable_agent_instance_json(raw_json) }
#export_name("isAgentInstanceOfflineReasonJson")
pub fn runtime_contracts__is_agent_instance_offline_reason_json(raw_json : String) -> Bool { @runtime_contracts.is_agent_instance_offline_reason_json(raw_json) }
#export_name("isChannelResidentInstanceJson")
pub fn runtime_contracts__is_channel_resident_instance_json(raw_json : String) -> Bool { @runtime_contracts.is_channel_resident_instance_json(raw_json) }
#export_name("isAgentTurnFailureLifecycle")
pub fn runtime_contracts__is_agent_turn_failure_lifecycle(layer : String?, status : String?, reason : String?) -> Bool { @runtime_contracts.is_agent_turn_failure_lifecycle(layer, status, reason) }
#export_name("isAgentUsageLimitLifecycle")
pub fn runtime_contracts__is_agent_usage_limit_lifecycle(layer : String?, status : String?, reason : String?) -> Bool { @runtime_contracts.is_agent_usage_limit_lifecycle(layer, status, reason) }
#export_name("isHarnessCredentialRefusalError")
pub fn runtime_contracts__is_harness_credential_refusal_error(error : String?) -> Bool { @runtime_contracts.is_harness_credential_refusal_error(error) }
#export_name("isAccountBillingRefusalError")
pub fn runtime_contracts__is_account_billing_refusal_error(error : String?) -> Bool { @runtime_contracts.is_account_billing_refusal_error(error) }
#export_name("isScopedBillingRefusalError")
pub fn runtime_contracts__is_scoped_billing_refusal_error(error : String?) -> Bool { @runtime_contracts.is_scoped_billing_refusal_error(error) }
#export_name("agentUsageLimitFromError")
pub fn runtime_contracts__agent_usage_limit_from_error(error : String?) -> @runtime_contracts.UsageLimitResult { @runtime_contracts.agent_usage_limit_from_error(error) }
#export_name("boundAgentTurnFailureDetail")
pub fn runtime_contracts__bound_agent_turn_failure_detail(detail : String?) -> String { @runtime_contracts.bound_agent_turn_failure_detail(detail) }
#export_name("formatAgentTurnFailureNoticeBody")
pub fn runtime_contracts__format_agent_turn_failure_notice_body(agent_name : String, safe_detail : String, status_lines : FixedArray[String]) -> String { @runtime_contracts.format_agent_turn_failure_notice_body(agent_name, safe_detail, status_lines) }
#export_name("isActiveRunStatusJson")
pub fn runtime_contracts__is_active_run_status_json(raw_json : String) -> Bool { @runtime_contracts.is_active_run_status_json(raw_json) }
#export_name("isTerminalRunStatusJson")
pub fn runtime_contracts__is_terminal_run_status_json(raw_json : String) -> Bool { @runtime_contracts.is_terminal_run_status_json(raw_json) }
#export_name("isRunStatusJson")
pub fn runtime_contracts__is_run_status_json(raw_json : String) -> Bool { @runtime_contracts.is_run_status_json(raw_json) }
#export_name("isSpaceSecretAccessJson")
pub fn runtime_contracts__is_space_secret_access_json(raw_json : String) -> Bool { @runtime_contracts.is_space_secret_access_json(raw_json) }
#export_name("parseSecretRequestCardJson")
pub fn runtime_contracts__parse_secret_request_card_json(raw_json : String) -> String? { @runtime_contracts.parse_secret_request_card_json(raw_json) }
#export_name("parseSecretAccessRequestCardJson")
pub fn runtime_contracts__parse_secret_access_request_card_json(raw_json : String) -> String? { @runtime_contracts.parse_secret_access_request_card_json(raw_json) }
#export_name("mentionCommandCompletionSchemaJson")
pub fn runtime_contracts__mention_command_completion_schema_json() -> String { @runtime_contracts.mention_command_completion_schema_json() }
#export_name("agentInstanceCommandCompletionSchemaJson")
pub fn runtime_contracts__agent_instance_command_completion_schema_json() -> String { @runtime_contracts.agent_instance_command_completion_schema_json() }
#export_name("parseBrowserReadAnswerJson")
pub fn runtime_contracts__parse_browser_read_answer_json(raw_json : String) -> String? { @runtime_contracts.parse_browser_read_answer_json(raw_json) }
#export_name("parseTraceAccessGrantJson")
pub fn runtime_contracts__parse_trace_access_grant_json(raw_json : String) -> String? { @runtime_contracts.parse_trace_access_grant_json(raw_json) }
#export_name("parseHumanTraceAccessServerMessageJson")
pub fn runtime_contracts__parse_human_trace_access_server_message_json(raw_json : String) -> String? { @runtime_contracts.parse_human_trace_access_server_message_json(raw_json) }
#export_name("parseHumanChannelCatalogChangedMessageJson")
pub fn runtime_contracts__parse_human_channel_catalog_changed_message_json(raw_json : String) -> String? { @runtime_contracts.parse_human_channel_catalog_changed_message_json(raw_json) }
#export_name("parseHumanWorkspaceResourceChangedMessageJson")
pub fn runtime_contracts__parse_human_workspace_resource_changed_message_json(raw_json : String) -> String? { @runtime_contracts.parse_human_workspace_resource_changed_message_json(raw_json) }
#export_name("machineDaemonContractConstants")
pub fn runtime_contracts__machine_daemon_contract_constants() -> @runtime_contracts.MachineDaemonContractConstants { @runtime_contracts.machine_daemon_contract_constants() }
#export_name("agentInstanceContractConstants")
pub fn runtime_contracts__agent_instance_contract_constants() -> @runtime_contracts.AgentInstanceContractConstants { @runtime_contracts.agent_instance_contract_constants() }
#export_name("isCodeIdentifierListJson")
pub fn runtime_contracts__is_code_identifier_list_json(raw_json : String) -> Bool { @runtime_contracts.is_code_identifier_list_json(raw_json) }
#export_name("redactAppShellLocation")
pub fn runtime_contracts__redact_app_shell_location(location : String) -> String { @runtime_contracts.redact_app_shell_location(location) }
#export_name("scrubDiagnosticText")
pub fn runtime_contracts__scrub_diagnostic_text(text : String) -> String { @runtime_contracts.scrub_diagnostic_text(text) }
#export_name("clientErrorReportJson")
pub fn runtime_contracts__client_error_report_json(event_json : String, original_code : String?) -> String? { @runtime_contracts.client_error_report_json(event_json, original_code) }
#export_name("serverErrorReportJson")
pub fn runtime_contracts__server_error_report_json(event_json : String) -> String { @runtime_contracts.server_error_report_json(event_json) }
