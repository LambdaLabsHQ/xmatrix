#export_name("nornValueToEvaluatedValueJson")
pub fn norn_core__norn_value_to_evaluated_value_json(raw_value_json : String) -> String { @norn_core.norn_value_to_evaluated_value_json(raw_value_json) }
#export_name("summarizeNornValueShapeJson")
pub fn norn_core__summarize_norn_value_shape_json(reply_value_json : String) -> String { @norn_core.summarize_norn_value_shape_json(reply_value_json) }
#export_name("extractActionBindingsJson")
pub fn norn_core__extract_action_bindings_json(source : String) -> String { @norn_core.extract_action_bindings_json(source) }
#export_name("extractAppRequestEffectJson")
pub fn norn_core__extract_app_request_effect_json(request_json : String, app_name : String, has_binding : Bool, binding : String) -> String { @norn_core.extract_app_request_effect_json(request_json, app_name, has_binding, binding) }
#export_name("nornHostInterface")
pub fn norn_core__norn_host_interface() -> String { @norn_core.norn_host_interface() }
#export_name("reservedNornLibraryNames")
pub fn norn_core__reserved_norn_library_names() -> FixedArray[String] { @norn_core.reserved_norn_library_names() }
#export_name("nornBlockSource")
pub fn norn_core__norn_block_source(name : String, has_edition : Bool, edition : String) -> String { @norn_core.norn_block_source(name, has_edition, edition) }
#export_name("finalizeNornLibBlocksJson")
pub fn norn_core__finalize_norn_lib_blocks_json(raw_blocks_json : String) -> String { @norn_core.finalize_norn_lib_blocks_json(raw_blocks_json) }
#export_name("finalizeNornFactBlocksJson")
pub fn norn_core__finalize_norn_fact_blocks_json(raw_blocks_json : String) -> String { @norn_core.finalize_norn_fact_blocks_json(raw_blocks_json) }
#export_name("finalizeNornRunBlocksJson")
pub fn norn_core__finalize_norn_run_blocks_json(raw_blocks_json : String) -> String { @norn_core.finalize_norn_run_blocks_json(raw_blocks_json) }
#export_name("nornProgramsInJson")
pub fn norn_core__norn_programs_in_json(raw_blocks_json : String, max_programs : Int32) -> String { @norn_core.norn_programs_in_json(raw_blocks_json, max_programs) }
#export_name("pageFactsKeyJson")
pub fn norn_core__page_facts_key_json(fact_blocks_json : String) -> String { @norn_core.page_facts_key_json(fact_blocks_json) }
#export_name("collectSpaceLibrariesJson")
pub fn norn_core__collect_space_libraries_json(pages_blocks_json : String, has_override : Bool, override_page_id : String, override_blocks_json : String) -> String { @norn_core.collect_space_libraries_json(pages_blocks_json, has_override, override_page_id, override_blocks_json) }
#export_name("collectAstModuleRefsJson")
pub fn norn_core__collect_ast_module_refs_json(ast_json : String) -> String { @norn_core.collect_ast_module_refs_json(ast_json) }
#export_name("resolveProgramLibrariesJson")
pub fn norn_core__resolve_program_libraries_json(roots_json : String, catalog_json : String, catalog_refs_json : String, problems_json : String) -> String { @norn_core.resolve_program_libraries_json(roots_json, catalog_json, catalog_refs_json, problems_json) }
#export_name("isInstanceHolder")
pub fn norn_core__is_instance_holder(holder : String) -> Bool { @norn_core.is_instance_holder(holder) }
#export_name("isAgentHolder")
pub fn norn_core__is_agent_holder(holder : String, harness_mention_count : Int32) -> Bool { @norn_core.is_agent_holder(holder, harness_mention_count) }
#export_name("isPersonHolder")
pub fn norn_core__is_person_holder(holder : String, harness_mention_count : Int32) -> Bool { @norn_core.is_person_holder(holder, harness_mention_count) }
#export_name("nornRequestWordsJson")
pub fn norn_core__norn_request_words_json(request_json : String, app_display_name : String) -> String { @norn_core.norn_request_words_json(request_json, app_display_name) }
#export_name("nornActionAnswerJson")
pub fn norn_core__norn_action_answer_json(summary : String, has_url : Bool, url : String, has_data : Bool, data_json : String) -> String { @norn_core.norn_action_answer_json(summary, has_url, url, has_data, data_json) }
#export_name("nornAppRefusalStr")
pub fn norn_core__norn_app_refusal_str(request_json : String, specs_json : String) -> String { @norn_core.norn_app_refusal_str(request_json, specs_json) }
#export_name("summonConditionsJson")
pub fn norn_core__summon_conditions_json(conditions_json : String) -> String { @norn_core.summon_conditions_json(conditions_json) }
#export_name("nornDeliveryJson")
pub fn norn_core__norn_delivery_json(request_json : String, request_ref : String, request_ref_token : String, opts_json : String) -> String { @norn_core.norn_delivery_json(request_json, request_ref, request_ref_token, opts_json) }
#export_name("nornRequestCardJson")
pub fn norn_core__norn_request_card_json(request_json : String, request_ref : String, holder_json : String, asking_json : String) -> String { @norn_core.norn_request_card_json(request_json, request_ref, holder_json, asking_json) }
#export_name("nornAskingOtherwiseJson")
pub fn norn_core__norn_asking_otherwise_json(source : String, asked_with_command : Bool) -> String { @norn_core.norn_asking_otherwise_json(source, asked_with_command) }
#export_name("nornPersonBodyJson")
pub fn norn_core__norn_person_body_json(request_json : String, asking_json : String, delegation_json : String) -> String { @norn_core.norn_person_body_json(request_json, asking_json, delegation_json) }
#export_name("formatNornReplyValueStr")
pub fn norn_core__format_norn_reply_value_str(value_json : String) -> String { @norn_core.format_norn_reply_value_str(value_json) }
#export_name("formatNornReplyTextJson")
pub fn norn_core__format_norn_reply_text_json(reply_json : String, has_otherwise : Bool, otherwise : String, omit_private_read : Bool) -> String { @norn_core.format_norn_reply_text_json(reply_json, has_otherwise, otherwise, omit_private_read) }
#export_name("nornOutcomeTextStr")
pub fn norn_core__norn_outcome_text_str(holder : String, reply_json : String, has_otherwise : Bool, otherwise : String) -> String { @norn_core.norn_outcome_text_str(holder, reply_json, has_otherwise, otherwise) }
#export_name("nornRequestResolutionJson")
pub fn norn_core__norn_request_resolution_json(input_json : String) -> String { @norn_core.norn_request_resolution_json(input_json) }
#export_name("extractBodyBulletLinesJson")
pub fn norn_core__extract_body_bullet_lines_json(question : String) -> String { @norn_core.extract_body_bullet_lines_json(question) }
#export_name("nornQuestionBuildJson")
pub fn norn_core__norn_question_build_json(input_json : String) -> String { @norn_core.norn_question_build_json(input_json) }
#export_name("nornHarnessQuestionPromptJson")
pub fn norn_core__norn_harness_question_prompt_json(questions_json : String) -> String { @norn_core.norn_harness_question_prompt_json(questions_json) }
#export_name("nornHarnessQuestionBuildJson")
pub fn norn_core__norn_harness_question_build_json(who : String, questions_json : String, bridge_json : String) -> String { @norn_core.norn_harness_question_build_json(who, questions_json, bridge_json) }
#export_name("nornEndBodyStr")
pub fn norn_core__norn_end_body_str(ended_json : String, on_page : Bool) -> String { @norn_core.norn_end_body_str(ended_json, on_page) }
#export_name("nornEndDeliveryJson")
pub fn norn_core__norn_end_delivery_json(has_author_instance : Bool, author_instance_id : String, has_page : Bool, page_waits_on_json : String) -> String { @norn_core.norn_end_delivery_json(has_author_instance, author_instance_id, has_page, page_waits_on_json) }
#export_name("plainResultStr")
pub fn norn_core__plain_result_str(value_json : String) -> String { @norn_core.plain_result_str(value_json) }
#export_name("nornPageEndJson")
pub fn norn_core__norn_page_end_json(program_json : String, app_names_json : String) -> String { @norn_core.norn_page_end_json(program_json, app_names_json) }
#export_name("delegationRefusalStr")
pub fn norn_core__delegation_refusal_str(conditions_count : Int32, to : String, to_is_agent : Bool, to_is_person : Bool, to_is_instance : Bool) -> String { @norn_core.delegation_refusal_str(conditions_count, to, to_is_agent, to_is_person, to_is_instance) }
#export_name("compactNornSeenEventsJson")
pub fn norn_core__compact_norn_seen_events_json(seen_events_json : String, now_ms : Double, ttl_ms : Double, max_keys : Int32) -> String { @norn_core.compact_norn_seen_events_json(seen_events_json, now_ms, ttl_ms, max_keys) }
#export_name("nornStepPlanBranchesJson")
pub fn norn_core__norn_step_plan_branches_json(payload_json : String) -> String { @norn_core.norn_step_plan_branches_json(payload_json) }
#export_name("nornStepExtractV2CarryoverJson")
pub fn norn_core__norn_step_extract_v2_carryover_json(entries_json : String) -> String { @norn_core.norn_step_extract_v2_carryover_json(entries_json) }
#export_name("nornStepAbandonedReason")
pub fn norn_core__norn_step_abandoned_reason(is_app : Bool, verb : String, is_person : Bool, holder : String, handed_on : Bool) -> String { @norn_core.norn_step_abandoned_reason(is_app, verb, is_person, holder, handed_on) }
#export_name("isNornStreamJson")
pub fn norn_core__is_norn_stream_json(value_json : String) -> Bool { @norn_core.is_norn_stream_json(value_json) }
#export_name("matchesEventsStreamJson")
pub fn norn_core__matches_events_stream_json(stream_json : String, app : String, kind : String, has_source : Bool, source : String, has_subject : Bool, subject : String) -> Bool { @norn_core.matches_events_stream_json(stream_json, app, kind, has_source, source, has_subject, subject) }
#export_name("matchesGithubStreamJson")
pub fn norn_core__matches_github_stream_json(stream_json : String, kind : String, repository : String) -> Bool { @norn_core.matches_github_stream_json(stream_json, kind, repository) }
#export_name("matchesAppStreamJson")
pub fn norn_core__matches_app_stream_json(stream_json : String, provider : String, feature : String) -> Bool { @norn_core.matches_app_stream_json(stream_json, provider, feature) }
#export_name("buildConnectorEventManifestsJson")
pub fn norn_core__build_connector_event_manifests_json(provider_manifests_json : String) -> String { @norn_core.build_connector_event_manifests_json(provider_manifests_json) }
#export_name("nornActionStatementJson")
pub fn norn_core__norn_action_statement_json(app : String, action : String, input_json : String) -> String { @norn_core.norn_action_statement_json(app, action, input_json) }
#export_name("extractGmailEventDataJson")
pub fn norn_core__extract_gmail_event_data_json(message_id : String, mailbox_address : String, has_private_detail : Bool, private_detail : String) -> String { @norn_core.extract_gmail_event_data_json(message_id, mailbox_address, has_private_detail, private_detail) }
#export_name("nornGithubLibrary")
pub fn norn_core__norn_github_library() -> String { @norn_core.norn_github_library() }
#export_name("nornGmailLibrary")
pub fn norn_core__norn_gmail_library() -> String { @norn_core.norn_gmail_library() }
#export_name("nornXLibrary")
pub fn norn_core__norn_x_library() -> String { @norn_core.norn_x_library() }
#export_name("nornAppStoreConnectLibrary")
pub fn norn_core__norn_app_store_connect_library() -> String { @norn_core.norn_app_store_connect_library() }
#export_name("planSampleValueJson")
pub fn norn_core__plan_sample_value_json(form_json : String, definitions_json : String, depth : Int32) -> String { @norn_core.plan_sample_value_json(form_json, definitions_json, depth) }
#export_name("planRequestAnswersJson")
pub fn norn_core__plan_request_answers_json(request_json : String, action_specs_json : String, has_prepared_reply : Bool, prepared_reply_json : String) -> String { @norn_core.plan_request_answers_json(request_json, action_specs_json, has_prepared_reply, prepared_reply_json) }
#export_name("planStreamTextJson")
pub fn norn_core__plan_stream_text_json(stream_json : String) -> String { @norn_core.plan_stream_text_json(stream_json) }
#export_name("planWaitsBegunJson")
pub fn norn_core__plan_waits_begun_json(ledger_json : String) -> String { @norn_core.plan_waits_begun_json(ledger_json) }
#export_name("planRoundsHandledJson")
pub fn norn_core__plan_rounds_handled_json(ledger_json : String) -> String { @norn_core.plan_rounds_handled_json(ledger_json) }
#export_name("planSameFlowJson")
pub fn norn_core__plan_same_flow_json(steps_json : String) -> String { @norn_core.plan_same_flow_json(steps_json) }
#export_name("planPassBudget")
pub fn norn_core__plan_pass_budget(ledger_json_len : Int32) -> Int32 { @norn_core.plan_pass_budget(ledger_json_len) }
#export_name("planClassifyEndJson")
pub fn norn_core__plan_classify_end_json(status : String, has_error : Bool, error : String, has_result : Bool, result_json : String) -> String { @norn_core.plan_classify_end_json(status, has_error, error, has_result, result_json) }
#export_name("planBuildWaitStepJson")
pub fn norn_core__plan_build_wait_step_json(has_at : Bool, at_ms : Double, outside_streams_json : String) -> String { @norn_core.plan_build_wait_step_json(has_at, at_ms, outside_streams_json) }
#export_name("planBuildAskStepJson")
pub fn norn_core__plan_build_ask_step_json(request_json : String, app_display_name : String, is_open : Bool) -> String { @norn_core.plan_build_ask_step_json(request_json, app_display_name, is_open) }
#export_name("planFindLoopReturnJson")
pub fn norn_core__plan_find_loop_return_json(stood_json : String, waits_json : String, rounds : String, has_at : Bool, at_ms : Double) -> String { @norn_core.plan_find_loop_return_json(stood_json, waits_json, rounds, has_at, at_ms) }
#export_name("planGroupOutcomesJson")
pub fn norn_core__plan_group_outcomes_json(ways_json : String, outcomes_json : String) -> String { @norn_core.plan_group_outcomes_json(ways_json, outcomes_json) }
#export_name("resolveRequestBindingsFromTraceJson")
pub fn norn_core__resolve_request_bindings_from_trace_json(payload_json : String) -> String { @norn_core.resolve_request_bindings_from_trace_json(payload_json) }
#export_name("projectProgramTraceJson")
pub fn norn_core__project_program_trace_json(payload_json : String) -> String { @norn_core.project_program_trace_json(payload_json) }
#export_name("projectProgramTraceAndBindingsJson")
pub fn norn_core__project_program_trace_and_bindings_json(payload_json : String) -> String { @norn_core.project_program_trace_and_bindings_json(payload_json) }
