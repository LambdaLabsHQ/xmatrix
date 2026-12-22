#export_name("routingModelOptionNamed")
pub fn collab_routing__routing_model_option_named(model : String, names : FixedArray[String]?, written : String) -> Bool { @collab_routing.routing_model_option_named(model, names, written) }
#export_name("routingModelEffortOptions")
pub fn collab_routing__routing_model_effort_options(catalog : FixedArray[@collab_routing.MbtRoutingModelOption], current_model : String?) -> FixedArray[String] { @collab_routing.routing_model_effort_options(catalog, current_model) }
#export_name("routingModelWrittenName")
pub fn collab_routing__routing_model_written_name(option : @collab_routing.MbtRoutingModelOption, catalog : FixedArray[@collab_routing.MbtRoutingModelOption]) -> String { @collab_routing.routing_model_written_name(option, catalog) }
#export_name("routingDefaultCatalogIndices")
pub fn collab_routing__routing_default_catalog_indices(catalog : FixedArray[@collab_routing.MbtRoutingModelOption], parameter_model : String?) -> @collab_routing.MbtDefaultCatalogIndices { @collab_routing.routing_default_catalog_indices(catalog, parameter_model) }
#export_name("routingModelOptionsJson")
pub fn collab_routing__routing_model_options_json(cleaned_json : String) -> String { @collab_routing.routing_model_options_json(cleaned_json) }
#export_name("routingHostObservedRequirements")
pub fn collab_routing__routing_host_observed_requirements(required : FixedArray[String]) -> FixedArray[String] { @collab_routing.routing_host_observed_requirements(required) }
#export_name("routingParseMachineResourcesJson")
pub fn collab_routing__routing_parse_machine_resources_json(value_json : String, now : Double, has_network : Bool) -> String? { @collab_routing.routing_parse_machine_resources_json(value_json, now, has_network) }
#export_name("routingBoundedLabel")
pub fn collab_routing__routing_bounded_label(value : String) -> String? { @collab_routing.routing_bounded_label(value) }
#export_name("routingHarnessLabel")
pub fn collab_routing__routing_harness_label(harness : String, known : FixedArray[@collab_routing.MbtHarnessLabelEntry]) -> String { @collab_routing.routing_harness_label(harness, known) }
#export_name("routingExclusionText")
pub fn collab_routing__routing_exclusion_text(reasons : FixedArray[String]) -> String { @collab_routing.routing_exclusion_text(reasons) }
#export_name("routingChoiceIdentity")
pub fn collab_routing__routing_choice_identity(label : String?, harness : String, machine_label : String?, machine_id : String, owner_label : String?, known_harnesses : FixedArray[@collab_routing.MbtHarnessLabelEntry]) -> String { @collab_routing.routing_choice_identity(label, harness, machine_label, machine_id, owner_label, known_harnesses) }
#export_name("routingQuotaText")
pub fn collab_routing__routing_quota_text(has_remaining : Bool, remaining : Double, quota_assumed : Bool) -> String { @collab_routing.routing_quota_text(has_remaining, remaining, quota_assumed) }
#export_name("routingFailureTextEntries")
pub fn collab_routing__routing_failure_text_entries() -> FixedArray[@collab_routing.MbtLocaleEntry] { @collab_routing.routing_failure_text_entries() }
#export_name("routingLookupFailureText")
pub fn collab_routing__routing_lookup_failure_text(code : String) -> String? { @collab_routing.routing_lookup_failure_text(code) }
#export_name("routingFailureText")
pub fn collab_routing__routing_failure_text(code : String?) -> String { @collab_routing.routing_failure_text(code) }
#export_name("routingIsValidFailureCodeShape")
pub fn collab_routing__routing_is_valid_failure_code_shape(value : String) -> Bool { @collab_routing.routing_is_valid_failure_code_shape(value) }
#export_name("routingDecisionCopyJson")
pub fn collab_routing__routing_decision_copy_json(source : String, rows_json : String, failure_code : String?, known_harnesses : FixedArray[@collab_routing.MbtHarnessLabelEntry]) -> @collab_routing.MbtRoutingDecisionCopy { @collab_routing.routing_decision_copy_json(source, rows_json, failure_code, known_harnesses) }
#export_name("routingParsePresentedDecisionJson")
pub fn collab_routing__routing_parse_presented_decision_json(value_json : String) -> String? { @collab_routing.routing_parse_presented_decision_json(value_json) }
#export_name("routingParseDeclarationJson")
pub fn collab_routing__routing_parse_declaration_json(row_json : String) -> @collab_routing.MbtJsonValidationResult { @collab_routing.routing_parse_declaration_json(row_json) }
#export_name("routingParseRequirementsJson")
pub fn collab_routing__routing_parse_requirements_json(value_json : String) -> @collab_routing.MbtJsonValidationResult { @collab_routing.routing_parse_requirements_json(value_json) }
#export_name("routingQuotaResetTimeJson")
pub fn collab_routing__routing_quota_reset_time_json(value_json : String) -> Double { @collab_routing.routing_quota_reset_time_json(value_json) }
#export_name("routingQuotaScopeConstrains")
pub fn collab_routing__routing_quota_scope_constrains(scope : String?, model_quota_scopes : FixedArray[String]?) -> Bool { @collab_routing.routing_quota_scope_constrains(scope, model_quota_scopes) }
#export_name("routingExtractProviderUsageJson")
pub fn collab_routing__routing_extract_provider_usage_json(usage_json : String, now : Double, has_model_scopes : Bool, model_scopes : FixedArray[String], ignore_billing_holds : Bool) -> @collab_routing.MbtProviderUsageExtract { @collab_routing.routing_extract_provider_usage_json(usage_json, now, has_model_scopes, model_scopes, ignore_billing_holds) }
#export_name("routingComputeQuotaExpirySummary")
pub fn collab_routing__routing_compute_quota_expiry_summary(allowed_is_true : Bool, account : FixedArray[@collab_routing.MbtQuotaWindowReading], scoped : FixedArray[@collab_routing.MbtQuotaWindowReading], holds : FixedArray[@collab_routing.MbtQuotaWindowReading]) -> @collab_routing.MbtQuotaExpirySummary { @collab_routing.routing_compute_quota_expiry_summary(allowed_is_true, account, scoped, holds) }
#export_name("activityHarnessProgramId")
pub fn collab_routing__activity_harness_program_id(card_id : String) -> String { @collab_routing.activity_harness_program_id(card_id) }
#export_name("activityResolveMessageKind")
pub fn collab_routing__activity_resolve_message_kind(requested : String?, is_activity : Bool, is_quiet : Bool) -> String? { @collab_routing.activity_resolve_message_kind(requested, is_activity, is_quiet) }
#export_name("activityIsAgentInstructionJson")
pub fn collab_routing__activity_is_agent_instruction_json(metadata_json : String, has_voice_handoff : Bool) -> Bool { @collab_routing.activity_is_agent_instruction_json(metadata_json, has_voice_handoff) }
#export_name("activityIsSettledSystemTransitionJson")
pub fn collab_routing__activity_is_settled_system_transition_json(entry_json : String) -> Bool { @collab_routing.activity_is_settled_system_transition_json(entry_json) }
#export_name("activityClassifyRecordSurface")
pub fn collab_routing__activity_classify_record_surface(is_agent_instruction : Bool, is_questionnaire_answer : Bool, is_norn_ask_program : Bool, is_settled_transition : Bool, is_retired_plan : Bool, has_channel_activity : Bool) -> String { @collab_routing.activity_classify_record_surface(is_agent_instruction, is_questionnaire_answer, is_norn_ask_program, is_settled_transition, is_retired_plan, has_channel_activity) }
#export_name("activityExtractInboxWakeSpecJson")
pub fn collab_routing__activity_extract_inbox_wake_spec_json(input_json : String, is_agent_instruction : Bool) -> @collab_routing.MbtAgentInboxWakeSpec? { @collab_routing.activity_extract_inbox_wake_spec_json(input_json, is_agent_instruction) }
#export_name("activityIsBoundedMultiLineDiff")
pub fn collab_routing__activity_is_bounded_multi_line_diff(value : String, max_chars : Int32) -> Bool { @collab_routing.activity_is_bounded_multi_line_diff(value, max_chars) }
#export_name("activityNormalizeJson")
pub fn collab_routing__activity_normalize_json(value_json : String) -> @collab_routing.MbtNormalizeActivityResult { @collab_routing.activity_normalize_json(value_json) }
#export_name("activityFormatLineJson")
pub fn collab_routing__activity_format_line_json(activity_json : String) -> String { @collab_routing.activity_format_line_json(activity_json) }
#export_name("activityIsReservedMetadataKey")
pub fn collab_routing__activity_is_reserved_metadata_key(key : String) -> Bool { @collab_routing.activity_is_reserved_metadata_key(key) }
#export_name("activityMergeCommandResultsJson")
pub fn collab_routing__activity_merge_command_results_json(held_json : String, incoming_json : String) -> String { @collab_routing.activity_merge_command_results_json(held_json, incoming_json) }
#export_name("activityMergeCommandResultJson")
pub fn collab_routing__activity_merge_command_result_json(result_json : String, annotation_id : String, payload_json : String, norn_resolution_json : String?, single_fixes_json : String?, list_fixes_json : String?) -> String { @collab_routing.activity_merge_command_result_json(result_json, annotation_id, payload_json, norn_resolution_json, single_fixes_json, list_fixes_json) }
#export_name("collabParseDeclaration")
pub fn collab_routing__collab_parse_declaration(text : String) -> @collab_routing.MbtCollabParseResult { @collab_routing.collab_parse_declaration(text) }
#export_name("collabParseSelfReconcile")
pub fn collab_routing__collab_parse_self_reconcile(text : String, scope : String, allowed_fields : FixedArray[String]) -> @collab_routing.MbtCollabSelfParseResult { @collab_routing.collab_parse_self_reconcile(text, scope, allowed_fields) }
#export_name("collabFormatDeclaration")
pub fn collab_routing__collab_format_declaration(facts : FixedArray[@collab_routing.MbtCollabFact]) -> String { @collab_routing.collab_format_declaration(facts) }
#export_name("collabSpawnSignature")
pub fn collab_routing__collab_spawn_signature(fact : @collab_routing.MbtCollabFact) -> String { @collab_routing.collab_spawn_signature(fact) }
#export_name("collabIsCollaboratorFenceInfo")
pub fn collab_routing__collab_is_collaborator_fence_info(info : String) -> Bool { @collab_routing.collab_is_collaborator_fence_info(info) }
#export_name("collabIsNornFenceInfo")
pub fn collab_routing__collab_is_norn_fence_info(info : String) -> Bool { @collab_routing.collab_is_norn_fence_info(info) }
#export_name("collabStripFenceSpans")
pub fn collab_routing__collab_strip_fence_spans(lines : FixedArray[String], spans : FixedArray[@collab_routing.MbtCollabFenceSpan]) -> String { @collab_routing.collab_strip_fence_spans(lines, spans) }
#export_name("collabExtractFenceBlocks")
pub fn collab_routing__collab_extract_fence_blocks(lines : FixedArray[String], spans : FixedArray[@collab_routing.MbtCollabFenceSpan]) -> FixedArray[String] { @collab_routing.collab_extract_fence_blocks(lines, spans) }
#export_name("collabSlotDeltaFields")
pub fn collab_routing__collab_slot_delta_fields(prev_agent : String, prev_machine : String?, prev_model : String?, prev_effort : String?, prev_repo : String?, prev_pwd : String?, prev_goal : String?, next_agent : String, next_machine : String?, next_model : String?, next_effort : String?, next_repo : String?, next_pwd : String?, next_goal : String?, prev_decl_model : String?, prev_decl_effort : String?) -> @collab_routing.MbtCollabSlotDelta { @collab_routing.collab_slot_delta_fields(prev_agent, prev_machine, prev_model, prev_effort, prev_repo, prev_pwd, prev_goal, next_agent, next_machine, next_model, next_effort, next_repo, next_pwd, next_goal, prev_decl_model, prev_decl_effort) }
#export_name("collabBirthplaceDeltaFields")
pub fn collab_routing__collab_birthplace_delta_fields(summon_removed : Bool, inst_agent : String, inst_machine : String?, inst_model : String?, inst_effort : String?, inst_repo : String?, inst_pwd : String?, inst_goal : String?, prev_harness : String?, prev_machine : String?, prev_model : String?, prev_effort : String?, prev_repo : String?, prev_pwd : String?, prev_goal : String?, next_harness : String?, next_machine : String?, next_model : String?, next_effort : String?, next_repo : String?, next_pwd : String?, next_goal : String?) -> @collab_routing.MbtBirthplaceDelta { @collab_routing.collab_birthplace_delta_fields(summon_removed, inst_agent, inst_machine, inst_model, inst_effort, inst_repo, inst_pwd, inst_goal, prev_harness, prev_machine, prev_model, prev_effort, prev_repo, prev_pwd, prev_goal, next_harness, next_machine, next_model, next_effort, next_repo, next_pwd, next_goal) }
#export_name("collabParsePositiveOrdinal")
pub fn collab_routing__collab_parse_positive_ordinal(raw : String?) -> Int32 { @collab_routing.collab_parse_positive_ordinal(raw) }
#export_name("collabNormalizeAgentName")
pub fn collab_routing__collab_normalize_agent_name(raw : String) -> String { @collab_routing.collab_normalize_agent_name(raw) }
#export_name("collabLocateUnboundBirthplaceSpan")
pub fn collab_routing__collab_locate_unbound_birthplace_span(spans : FixedArray[@collab_routing.MbtUnboundSpanCandidate], has_selection_index : Bool, selection_index : Int32, agent_name : String?) -> Int32 { @collab_routing.collab_locate_unbound_birthplace_span(spans, has_selection_index, selection_index, agent_name) }
#export_name("collabIsConditionSummonPrefixField")
pub fn collab_routing__collab_is_condition_summon_prefix_field(field : String) -> Bool { @collab_routing.collab_is_condition_summon_prefix_field(field) }
#export_name("collabIsLaunchFieldPrefixWord")
pub fn collab_routing__collab_is_launch_field_prefix_word(word : String, auto_launch_fields : FixedArray[String]) -> Bool { @collab_routing.collab_is_launch_field_prefix_word(word, auto_launch_fields) }
#export_name("collabScanIncompleteFieldTokenEnd")
pub fn collab_routing__collab_scan_incomplete_field_token_end(markdown : String, field_start : Int32) -> Int32 { @collab_routing.collab_scan_incomplete_field_token_end(markdown, field_start) }
#export_name("collabScanImmediateIncompleteFieldLength")
pub fn collab_routing__collab_scan_immediate_incomplete_field_length(markdown : String, after_offset : Int32) -> Int32 { @collab_routing.collab_scan_immediate_incomplete_field_length(markdown, after_offset) }
#export_name("collabScanIncompleteConditionCandidates")
pub fn collab_routing__collab_scan_incomplete_condition_candidates(markdown : String) -> FixedArray[@collab_routing.MbtSpanOffset] { @collab_routing.collab_scan_incomplete_condition_candidates(markdown) }
#export_name("collabScanTrailingErrorFields")
pub fn collab_routing__collab_scan_trailing_error_fields(markdown : String, after_offset : Int32, auto_launch_fields : FixedArray[String]) -> Int32 { @collab_routing.collab_scan_trailing_error_fields(markdown, after_offset, auto_launch_fields) }
#export_name("collabComputeTypedCommandEnd")
pub fn collab_routing__collab_compute_typed_command_end(markdown : String, end : Int32, has_error : Bool, has_trailing_prefix_word : Bool, auto_launch_fields : FixedArray[String]) -> Int32 { @collab_routing.collab_compute_typed_command_end(markdown, end, has_error, has_trailing_prefix_word, auto_launch_fields) }
#export_name("collabLineStartOffsets")
pub fn collab_routing__collab_line_start_offsets(markdown : String, lines : FixedArray[String]) -> FixedArray[Int32] { @collab_routing.collab_line_start_offsets(markdown, lines) }
#export_name("collabSortCommandsByStart")
pub fn collab_routing__collab_sort_commands_by_start(commands : FixedArray[@collab_routing.MbtWrittenCommand]) -> FixedArray[@collab_routing.MbtWrittenCommand] { @collab_routing.collab_sort_commands_by_start(commands) }
#export_name("collabPendingBlockCommands")
pub fn collab_routing__collab_pending_block_commands(landed : FixedArray[@collab_routing.MbtWrittenCommand], current : FixedArray[@collab_routing.MbtWrittenCommand]) -> FixedArray[@collab_routing.MbtWrittenCommand] { @collab_routing.collab_pending_block_commands(landed, current) }
#export_name("collabDiffBlockCommandsCore")
pub fn collab_routing__collab_diff_block_commands_core(landed_markdown : String, current_markdown : String, landed : FixedArray[@collab_routing.MbtWrittenCommand], current : FixedArray[@collab_routing.MbtWrittenCommand]) -> @collab_routing.MbtBlockCommandDiffCore { @collab_routing.collab_diff_block_commands_core(landed_markdown, current_markdown, landed, current) }
#export_name("collabResolveBlockFlushDecision")
pub fn collab_routing__collab_resolve_block_flush_decision(reason : String, current_markdown : String, has_incomplete : Bool, has_draft_changes : Bool, has_non_shortcut_body : Bool, non_shortcut_body : String) -> @collab_routing.MbtBlockFlushDecision { @collab_routing.collab_resolve_block_flush_decision(reason, current_markdown, has_incomplete, has_draft_changes, has_non_shortcut_body, non_shortcut_body) }
#export_name("collabCommandsSignatureEqual")
pub fn collab_routing__collab_commands_signature_equal(prev_keys : FixedArray[String], next_keys : FixedArray[String]) -> Bool { @collab_routing.collab_commands_signature_equal(prev_keys, next_keys) }
#export_name("problemHandoffRefusals")
pub fn collab_routing__problem_handoff_refusals() -> FixedArray[@collab_routing.MbtProblemRowEntry] { @collab_routing.problem_handoff_refusals() }
#export_name("problemRebornRefusals")
pub fn collab_routing__problem_reborn_refusals() -> FixedArray[@collab_routing.MbtProblemRowEntry] { @collab_routing.problem_reborn_refusals() }
#export_name("problemStartupFailures")
pub fn collab_routing__problem_startup_failures() -> FixedArray[@collab_routing.MbtProblemRowEntry] { @collab_routing.problem_startup_failures() }
#export_name("problemLaunchRejectionCausesZh")
pub fn collab_routing__problem_launch_rejection_causes_zh() -> FixedArray[@collab_routing.MbtLocaleEntry] { @collab_routing.problem_launch_rejection_causes_zh() }
#export_name("problemWakeExtraCauses")
pub fn collab_routing__problem_wake_extra_causes() -> FixedArray[@collab_routing.MbtBilingualEntry] { @collab_routing.problem_wake_extra_causes() }
#export_name("problemPermanentWakeRefusalCodes")
pub fn collab_routing__problem_permanent_wake_refusal_codes() -> FixedArray[String] { @collab_routing.problem_permanent_wake_refusal_codes() }
#export_name("problemRebornFailureCausesZh")
pub fn collab_routing__problem_reborn_failure_causes_zh() -> FixedArray[@collab_routing.MbtLocaleEntry] { @collab_routing.problem_reborn_failure_causes_zh() }
#export_name("problemRoutingFailureCauses")
pub fn collab_routing__problem_routing_failure_causes() -> FixedArray[@collab_routing.MbtBilingualEntry] { @collab_routing.problem_routing_failure_causes() }
#export_name("problemFillTemplate")
pub fn collab_routing__problem_fill_template(template : String, keys : FixedArray[String], values : FixedArray[String]) -> String { @collab_routing.problem_fill_template(template, keys, values) }
#export_name("problemLifecycleRefusalRowKey")
pub fn collab_routing__problem_lifecycle_refusal_row_key(kind : String, code : String) -> String { @collab_routing.problem_lifecycle_refusal_row_key(kind, code) }
#export_name("problemOtherHandoff")
pub fn collab_routing__problem_other_handoff(source : String, successor : String?) -> String { @collab_routing.problem_other_handoff(source, successor) }
#export_name("problemLifecycleRefusalWords")
pub fn collab_routing__problem_lifecycle_refusal_words(kind : String, code : String, locale : String, source : String, successor : String?) -> @collab_routing.MbtProblemWords { @collab_routing.problem_lifecycle_refusal_words(kind, code, locale, source, successor) }
#export_name("problemLifecycleRefusalCode")
pub fn collab_routing__problem_lifecycle_refusal_code(code : String?, body : String) -> String? { @collab_routing.problem_lifecycle_refusal_code(code, body) }
#export_name("problemStartupFailureWords")
pub fn collab_routing__problem_startup_failure_words(code : String, locale : String, agent : String, machine : String?) -> @collab_routing.MbtProblemWords { @collab_routing.problem_startup_failure_words(code, locale, agent, machine) }
#export_name("problemLaunchRejectionCauseZh")
pub fn collab_routing__problem_launch_rejection_cause_zh(code : String) -> String? { @collab_routing.problem_launch_rejection_cause_zh(code) }
#export_name("problemLaunchRejectionWords")
pub fn collab_routing__problem_launch_rejection_words(code : String, locale : String, fallback_cause : String?) -> @collab_routing.MbtProblemWords { @collab_routing.problem_launch_rejection_words(code, locale, fallback_cause) }
#export_name("problemParseStoredFailureReason")
pub fn collab_routing__problem_parse_stored_failure_reason(raw : String) -> @collab_routing.MbtStoredFailureReason { @collab_routing.problem_parse_stored_failure_reason(raw) }
#export_name("problemWakeExtraCause")
pub fn collab_routing__problem_wake_extra_cause(code : String, locale : String) -> String? { @collab_routing.problem_wake_extra_cause(code, locale) }
#export_name("problemStartupCause")
pub fn collab_routing__problem_startup_cause(code : String, locale : String) -> String? { @collab_routing.problem_startup_cause(code, locale) }
#export_name("problemRebornCauseZh")
pub fn collab_routing__problem_reborn_cause_zh(code : String) -> String? { @collab_routing.problem_reborn_cause_zh(code) }
#export_name("problemRoutingCause")
pub fn collab_routing__problem_routing_cause(code : String, locale : String) -> String? { @collab_routing.problem_routing_cause(code, locale) }
#export_name("problemGenericCause")
pub fn collab_routing__problem_generic_cause(family : String, locale : String) -> String { @collab_routing.problem_generic_cause(family, locale) }
#export_name("quotaProbeFromPreScopeCursorJson")
pub fn collab_routing__quota_probe_from_pre_scope_cursor_json(usage_json : String, harness : String) -> String? { @collab_routing.quota_probe_from_pre_scope_cursor_json(usage_json, harness) }
#export_name("quotaProbeReadWindowsJson")
pub fn collab_routing__quota_probe_read_windows_json(value_json : String, now : Double, stored : Bool) -> String { @collab_routing.quota_probe_read_windows_json(value_json, now, stored) }
#export_name("quotaProbeWindowLengthMs")
pub fn collab_routing__quota_probe_window_length_ms(label : String?) -> Double { @collab_routing.quota_probe_window_length_ms(label) }
#export_name("quotaProbePaceJson")
pub fn collab_routing__quota_probe_pace_json(remaining_percent : Double, windows_json : String, now : Double, has_scopes : Bool, scopes : FixedArray[String]) -> Double { @collab_routing.quota_probe_pace_json(remaining_percent, windows_json, now, has_scopes, scopes) }
#export_name("quotaProbeAnalyzeRefusalCandidates")
pub fn collab_routing__quota_probe_analyze_refusal_candidates(items : FixedArray[@collab_routing.MbtRefusalCandidateInput], wanted_scope : String?) -> @collab_routing.MbtRefusalAttributionSummary { @collab_routing.quota_probe_analyze_refusal_candidates(items, wanted_scope) }
#export_name("quotaProbeMergeWindowHighWater")
pub fn collab_routing__quota_probe_merge_window_high_water(incoming_percent : Double, incoming_refused : Bool, previous : FixedArray[@collab_routing.MbtMergeWindowEntry]) -> @collab_routing.MbtMergeWindowResult { @collab_routing.quota_probe_merge_window_high_water(incoming_percent, incoming_refused, previous) }
#export_name("quotaProbeWindowMatchSameBucket")
pub fn collab_routing__quota_probe_window_match_same_bucket(old_label : String?, new_label : String?, old_scope : String?, new_scope : String?) -> Bool { @collab_routing.quota_probe_window_match_same_bucket(old_label, new_label, old_scope, new_scope) }
#export_name("quotaProbeParseRequestJson")
pub fn collab_routing__quota_probe_parse_request_json(value_json : String) -> @collab_routing.MbtProbeParseResult { @collab_routing.quota_probe_parse_request_json(value_json) }
#export_name("quotaProbeParseResponseJson")
pub fn collab_routing__quota_probe_parse_response_json(value_json : String, expected_json : String, now : Double) -> @collab_routing.MbtProbeParseResult { @collab_routing.quota_probe_parse_response_json(value_json, expected_json, now) }
