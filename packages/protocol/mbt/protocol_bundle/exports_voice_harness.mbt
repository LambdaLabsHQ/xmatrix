#export_name("isCodexVoiceName")
pub fn voice_harness__is_codex_voice_name(value : String) -> Bool { @voice_harness.is_codex_voice_name(value) }
#export_name("isCodexVoiceRequestId")
pub fn voice_harness__is_codex_voice_request_id(value : String) -> Bool { @voice_harness.is_codex_voice_request_id(value) }
#export_name("isCodexVoiceSessionId")
pub fn voice_harness__is_codex_voice_session_id(value : String) -> Bool { @voice_harness.is_codex_voice_session_id(value) }
#export_name("parseCodexVoicePreferenceJson")
pub fn voice_harness__parse_codex_voice_preference_json(raw : String) -> @voice_harness.MbtJsonParseResult { @voice_harness.parse_codex_voice_preference_json(raw) }
#export_name("parseCodexVoiceRequestJson")
pub fn voice_harness__parse_codex_voice_request_json(raw : String) -> @voice_harness.MbtJsonParseResult { @voice_harness.parse_codex_voice_request_json(raw) }
#export_name("parseCodexVoiceResultJson")
pub fn voice_harness__parse_codex_voice_result_json(raw : String, has_expected : Bool, expected_session_id : String, expected_action : String) -> @voice_harness.MbtJsonParseResult { @voice_harness.parse_codex_voice_result_json(raw, has_expected, expected_session_id, expected_action) }
#export_name("harnessItemObservedAtCore")
pub fn voice_harness__harness_item_observed_at_core(captured_at : String, observed_at : String?) -> Double { @voice_harness.harness_item_observed_at_core(captured_at, observed_at) }
#export_name("parseHarnessInventoryJson")
pub fn voice_harness__parse_harness_inventory_json(raw : String, shielded_surrogates : Bool) -> String? { @voice_harness.parse_harness_inventory_json(raw, shielded_surrogates) }
#export_name("validHarnessLoginCode")
pub fn voice_harness__valid_harness_login_code(value : String) -> Bool { @voice_harness.valid_harness_login_code(value) }
#export_name("parseHarnessActionRequestJson")
pub fn voice_harness__parse_harness_action_request_json(raw : String) -> @voice_harness.MbtJsonParseResult { @voice_harness.parse_harness_action_request_json(raw) }
#export_name("harnessOutputTail")
pub fn voice_harness__harness_output_tail(value : String) -> String { @voice_harness.harness_output_tail(value) }
#export_name("parseHarnessActionResultJson")
pub fn voice_harness__parse_harness_action_result_json(raw : String, issued_preset_id : String, issued_action : String, shielded_surrogates : Bool) -> @voice_harness.MbtJsonParseResult { @voice_harness.parse_harness_action_result_json(raw, issued_preset_id, issued_action, shielded_surrogates) }
#export_name("harnessActionAvailableCore")
pub fn voice_harness__harness_action_available_core(has_install : Bool, has_update : Bool, has_uninstall : Bool, has_login : Bool, has_account_login : Bool, has_logout : Bool, quota_read : String, quota_reset : Bool, auto_update_behavior : String, has_auto_update_controls : Bool, action : String) -> Bool { @voice_harness.harness_action_available_core(has_install, has_update, has_uninstall, has_login, has_account_login, has_logout, quota_read, quota_reset, auto_update_behavior, has_auto_update_controls, action) }
#export_name("compareHarnessVersions")
pub fn voice_harness__compare_harness_versions(left : String, right : String) -> Int32? { @voice_harness.compare_harness_versions(left, right) }
#export_name("harnessTooOldCore")
pub fn voice_harness__harness_too_old_core(min_program : String, min_version : String, version : String) -> @voice_harness.MbtHarnessTooOld? { @voice_harness.harness_too_old_core(min_program, min_version, version) }
#export_name("harnessDisplayVersion")
pub fn voice_harness__harness_display_version(version : String) -> String { @voice_harness.harness_display_version(version) }
#export_name("harnessTooOldSentenceCore")
pub fn voice_harness__harness_too_old_sentence_core(program : String, version : String, minimum_version : String, machine_name : String?) -> String { @voice_harness.harness_too_old_sentence_core(program, version, minimum_version, machine_name) }
#export_name("harnessCommandLabelCore")
pub fn voice_harness__harness_command_label_core(command : String, args : FixedArray[String]) -> String { @voice_harness.harness_command_label_core(command, args) }
#export_name("harnessCommandLineCore")
pub fn voice_harness__harness_command_line_core(command : String, args : FixedArray[String]) -> String { @voice_harness.harness_command_line_core(command, args) }
#export_name("isMentionOnlyRejectionCore")
pub fn voice_harness__is_mention_only_rejection_core(code : String) -> Bool { @voice_harness.is_mention_only_rejection_core(code) }
#export_name("isLaunchHintRejectionCore")
pub fn voice_harness__is_launch_hint_rejection_core(code : String) -> Bool { @voice_harness.is_launch_hint_rejection_core(code) }
#export_name("preparationRejectionMessagesJson")
pub fn voice_harness__preparation_rejection_messages_json() -> String { @voice_harness.preparation_rejection_messages_json() }
#export_name("parseDecisionAnswerFailureJson")
pub fn voice_harness__parse_decision_answer_failure_json(raw : String) -> String? { @voice_harness.parse_decision_answer_failure_json(raw) }
#export_name("parseHarnessTooOldJson")
pub fn voice_harness__parse_harness_too_old_json(raw : String) -> String? { @voice_harness.parse_harness_too_old_json(raw) }
#export_name("parseHarnessSignedOutJson")
pub fn voice_harness__parse_harness_signed_out_json(raw : String) -> String? { @voice_harness.parse_harness_signed_out_json(raw) }
#export_name("parseOfflineMachinesJson")
pub fn voice_harness__parse_offline_machines_json(raw : String) -> String? { @voice_harness.parse_offline_machines_json(raw) }
#export_name("parseQuotaExhaustedJson")
pub fn voice_harness__parse_quota_exhausted_json(raw : String) -> String? { @voice_harness.parse_quota_exhausted_json(raw) }
#export_name("parseMachineAgentsJson")
pub fn voice_harness__parse_machine_agents_json(raw : String) -> String? { @voice_harness.parse_machine_agents_json(raw) }
#export_name("daemonOfflineRefusalJson")
pub fn voice_harness__daemon_offline_refusal_json(blocked_raw : String) -> String { @voice_harness.daemon_offline_refusal_json(blocked_raw) }
#export_name("launchRefusalJson")
pub fn voice_harness__launch_refusal_json(code : String, machine_tag : String?, blocked_raw : String) -> String { @voice_harness.launch_refusal_json(code, machine_tag, blocked_raw) }
#export_name("machineOfflineNoticeOfJson")
pub fn voice_harness__machine_offline_notice_of_json(raw : String) -> String? { @voice_harness.machine_offline_notice_of_json(raw) }
#export_name("launchRejectionNoticeOfCore")
pub fn voice_harness__launch_rejection_notice_of_core(kind : String?, is_exact_launch_kind : Bool, code_field : String?, source_mention : String?, source_message_id : String?, body : String?) -> @voice_harness.MbtLaunchRejectionNotice? { @voice_harness.launch_rejection_notice_of_core(kind, is_exact_launch_kind, code_field, source_mention, source_message_id, body) }
#export_name("harnessSignedOutSentenceCore")
pub fn voice_harness__harness_signed_out_sentence_core(program : String, machine_name : String?) -> String { @voice_harness.harness_signed_out_sentence_core(program, machine_name) }
#export_name("harnessSignedOutNoticeOfJson")
pub fn voice_harness__harness_signed_out_notice_of_json(raw : String) -> String? { @voice_harness.harness_signed_out_notice_of_json(raw) }
#export_name("harnessSignInRequestNoticeCore")
pub fn voice_harness__harness_sign_in_request_notice_core(program : String, machine_name : String?, agent_name_raw : String, reason_raw : String?) -> @voice_harness.MbtSignInRequestNotice { @voice_harness.harness_sign_in_request_notice_core(program, machine_name, agent_name_raw, reason_raw) }
#export_name("preparationRejectionMessageJson")
pub fn voice_harness__preparation_rejection_message_json(code : String, has_detail : Bool, detail_raw : String) -> String? { @voice_harness.preparation_rejection_message_json(code, has_detail, detail_raw) }
#export_name("rejectionCause")
pub fn voice_harness__rejection_cause(message : String) -> String { @voice_harness.rejection_cause(message) }
#export_name("preparationFailureSummaryJson")
pub fn voice_harness__preparation_failure_summary_json(code : String, has_detail : Bool, detail_raw : String) -> String? { @voice_harness.preparation_failure_summary_json(code, has_detail, detail_raw) }
#export_name("parameterFailureCodeFromDecisionRecordJson")
pub fn voice_harness__parameter_failure_code_from_decision_record_json(raw : String) -> String? { @voice_harness.parameter_failure_code_from_decision_record_json(raw) }
#export_name("normalizeVoiceBlockMetadataJson")
pub fn voice_harness__normalize_voice_block_metadata_json(raw : String) -> String? { @voice_harness.normalize_voice_block_metadata_json(raw) }
#export_name("isVoiceTranscriptBlockJson")
pub fn voice_harness__is_voice_transcript_block_json(has_body : Bool, body : String, voice_block_raw : String) -> Bool { @voice_harness.is_voice_transcript_block_json(has_body, body, voice_block_raw) }
#export_name("parseVoiceTranscriptBlockJson")
pub fn voice_harness__parse_voice_transcript_block_json(has_body : Bool, body : String, voice_block_raw : String) -> String? { @voice_harness.parse_voice_transcript_block_json(has_body, body, voice_block_raw) }
#export_name("formatVoiceDuration")
pub fn voice_harness__format_voice_duration(duration_ms : Double) -> String { @voice_harness.format_voice_duration(duration_ms) }
#export_name("deriveVoiceBlockSummaryCore")
pub fn voice_harness__derive_voice_block_summary_core(roles : FixedArray[String], texts : FixedArray[String], has_segment_index : Bool, segment_index : Int32, has_duration_ms : Bool, duration_ms : Double, max_excerpt_chars : Int32) -> String { @voice_harness.derive_voice_block_summary_core(roles, texts, has_segment_index, segment_index, has_duration_ms, duration_ms, max_excerpt_chars) }
#export_name("decideVoiceBlockPlacementCore")
pub fn voice_harness__decide_voice_block_placement_core(has_active : Bool, active_message_id : String, active_segment_index : Int32, active_last_turn_at : Double, active_anchor_raw : String?, external_write : Bool, explicit_anchor_raw : String?, now_ms : Double, silence_split_ms : Double) -> @voice_harness.MbtVoiceBlockPlacementDecision { @voice_harness.decide_voice_block_placement_core(has_active, active_message_id, active_segment_index, active_last_turn_at, active_anchor_raw, external_write, explicit_anchor_raw, now_ms, silence_split_ms) }
#export_name("isVoiceHandoffId")
pub fn voice_harness__is_voice_handoff_id(id : String) -> Bool { @voice_harness.is_voice_handoff_id(id) }
#export_name("parseVoiceHandoffJson")
pub fn voice_harness__parse_voice_handoff_json(raw : String) -> String? { @voice_harness.parse_voice_handoff_json(raw) }
#export_name("parseVoiceActionJson")
pub fn voice_harness__parse_voice_action_json(raw : String) -> String? { @voice_harness.parse_voice_action_json(raw) }
#export_name("projectStreamingVoiceFinalBody")
pub fn voice_harness__project_streaming_voice_final_body(body : String) -> @voice_harness.MbtStreamingVoiceFinalPreview { @voice_harness.project_streaming_voice_final_body(body) }
