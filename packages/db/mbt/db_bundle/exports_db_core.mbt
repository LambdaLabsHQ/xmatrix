#export_name("validateCommandText")
pub fn db_core__validate_command_text(value : String, maximum : Int32) -> String? { @db_core.validate_command_text(value, maximum) }
#export_name("validateCommandInteger")
pub fn db_core__validate_command_integer(value : Double, minimum : Double, maximum : Double) -> Bool { @db_core.validate_command_integer(value, minimum, maximum) }
#export_name("validateCommandPositive")
pub fn db_core__validate_command_positive(value : Double, maximum : Double) -> Bool { @db_core.validate_command_positive(value, maximum) }
#export_name("validateCommandNonnegative")
pub fn db_core__validate_command_nonnegative(value : Double) -> Bool { @db_core.validate_command_nonnegative(value) }
#export_name("validateCommandHexDigest")
pub fn db_core__validate_command_hex_digest(value : String) -> String? { @db_core.validate_command_hex_digest(value) }
#export_name("isValidCommandPrincipalKind")
pub fn db_core__is_valid_command_principal_kind(kind : String) -> Bool { @db_core.is_valid_command_principal_kind(kind) }
#export_name("stripRepoPrefix")
pub fn db_core__strip_repo_prefix(reference : String) -> String { @db_core.strip_repo_prefix(reference) }
#export_name("trimRepositoryCatalog")
pub fn db_core__trim_repository_catalog(repositories : FixedArray[String], has_descriptions : Bool, desc_keys : FixedArray[String], desc_values : FixedArray[String]) -> @db_core.TrimmedRepositoryCatalog { @db_core.trim_repository_catalog(repositories, has_descriptions, desc_keys, desc_values) }
#export_name("normalizeRegistrationSpaceState")
pub fn db_core__normalize_registration_space_state(stored : String?) -> String? { @db_core.normalize_registration_space_state(stored) }
#export_name("effectiveExecutionRevision")
pub fn db_core__effective_execution_revision(revision : Double, has_execution_revision : Bool, execution_revision : Double) -> Double { @db_core.effective_execution_revision(revision, has_execution_revision, execution_revision) }
#export_name("registrationKeyValuesArray")
pub fn db_core__registration_key_values_array(space_id : String, owner_user_id : String, machine_id : String, harness : String) -> FixedArray[String] { @db_core.registration_key_values_array(space_id, owner_user_id, machine_id, harness) }
#export_name("checkDirectoryPlacementMatch")
pub fn db_core__check_directory_placement_match(row_shard_id : String, row_placement_epoch : Double, expected_shard_id : String, expected_placement_epoch : Double, stale_message : String) -> String? { @db_core.check_directory_placement_match(row_shard_id, row_placement_epoch, expected_shard_id, expected_placement_epoch, stale_message) }
#export_name("checkDirectoryCacheMode")
pub fn db_core__check_directory_cache_mode(cache_mode : String, directory_name : String) -> String? { @db_core.check_directory_cache_mode(cache_mode, directory_name) }
#export_name("isBeforeOpenCodeSignIn")
pub fn db_core__is_before_opencode_sign_in(harness : String, has_observed : Bool, observed_ms : Double, has_signed_in : Bool, signed_in_ms : Double) -> Bool { @db_core.is_before_opencode_sign_in(harness, has_observed, observed_ms, has_signed_in, signed_in_ms) }
#export_name("isInventoryModelCatalogEligible")
pub fn db_core__is_inventory_model_catalog_eligible(harness : String, env_enabled : Bool, has_inventory : Bool, item_installed : Bool, has_model_ids : Bool, has_launch : Bool, launch_runtime : String, item_path : String, launch_backend : String, runtime_args_len : Int32, acp_args_len : Int32, acp_arg0 : String) -> Bool { @db_core.is_inventory_model_catalog_eligible(harness, env_enabled, has_inventory, item_installed, has_model_ids, has_launch, launch_runtime, item_path, launch_backend, runtime_args_len, acp_args_len, acp_arg0) }
#export_name("connectivityBreakerInitial")
pub fn db_core__connectivity_breaker_initial() -> @db_core.BreakerSnapshot { @db_core.connectivity_breaker_initial() }
#export_name("connectivityBreakerAdmit")
pub fn db_core__connectivity_breaker_admit(snap : @db_core.BreakerSnapshot, now : Double) -> @db_core.BreakerAdmitResult { @db_core.connectivity_breaker_admit(snap, now) }
#export_name("connectivityBreakerSuccess")
pub fn db_core__connectivity_breaker_success() -> @db_core.BreakerSnapshot { @db_core.connectivity_breaker_success() }
#export_name("connectivityBreakerFailure")
pub fn db_core__connectivity_breaker_failure(snap : @db_core.BreakerSnapshot, now : Double, code : String, operation : String, query_name : String) -> @db_core.BreakerSnapshot { @db_core.connectivity_breaker_failure(snap, now, code, operation, query_name) }
#export_name("connectivityBreakerReleaseProbe")
pub fn db_core__connectivity_breaker_release_probe(snap : @db_core.BreakerSnapshot, now : Double) -> @db_core.BreakerSnapshot { @db_core.connectivity_breaker_release_probe(snap, now) }
#export_name("databaseDriverErrorSpecs")
pub fn db_core__database_driver_error_specs() -> FixedArray[@db_core.DatabaseDriverMessageSpecRow] { @db_core.database_driver_error_specs() }
#export_name("databaseFailureCodeTables")
pub fn db_core__database_failure_code_tables() -> @db_core.DatabaseFailureCodeTables { @db_core.database_failure_code_tables() }
#export_name("isSqlstateClass08")
pub fn db_core__is_sqlstate_class_08(code : String) -> Bool { @db_core.is_sqlstate_class_08(code) }
#export_name("isDatabaseConnectivityCode")
pub fn db_core__is_database_connectivity_code(code : String) -> Bool { @db_core.is_database_connectivity_code(code) }
#export_name("isDatabaseTransportCode")
pub fn db_core__is_database_transport_code(code : String) -> Bool { @db_core.is_database_transport_code(code) }
#export_name("isDatabaseRetryableEvidenceCode")
pub fn db_core__is_database_retryable_evidence_code(code : String) -> Bool { @db_core.is_database_retryable_evidence_code(code) }
#export_name("classifyHyperdriveProviderReasonFields")
pub fn db_core__classify_hyperdrive_provider_reason_fields(is_error : Bool, supplied_code : String?, message : String) -> String? { @db_core.classify_hyperdrive_provider_reason_fields(is_error, supplied_code, message) }
#export_name("isRetryablePlainDatabaseDriverMessage")
pub fn db_core__is_retryable_plain_database_driver_message(message : String) -> Bool { @db_core.is_retryable_plain_database_driver_message(message) }
#export_name("classifyDatabaseErrorCodeFields")
pub fn db_core__classify_database_error_code_fields(is_error : Bool, supplied_code : String?, message : String, fallback : String) -> String { @db_core.classify_database_error_code_fields(is_error, supplied_code, message, fallback) }
#export_name("parseDatabaseFailureEvidenceJson")
pub fn db_core__parse_database_failure_evidence_json(sentinel_json : String) -> String { @db_core.parse_database_failure_evidence_json(sentinel_json) }
#export_name("normalizeDatabaseFailureEvidenceJson")
pub fn db_core__normalize_database_failure_evidence_json(sentinel_json : String, is_error : Bool, error_message : String, is_circuit_open : Bool, circuit_retry_after_ms : Double) -> String { @db_core.normalize_database_failure_evidence_json(sentinel_json, is_error, error_message, is_circuit_open, circuit_retry_after_ms) }
#export_name("encodeDatabaseFailureExtrasJson")
pub fn db_core__encode_database_failure_extras_json(attempts_json : String) -> String { @db_core.encode_database_failure_extras_json(attempts_json) }
#export_name("parseDatabaseFailureExtrasJson")
pub fn db_core__parse_database_failure_extras_json(failure_slots : FixedArray[String], lock_wait_slots : FixedArray[String], read_wait_slots : FixedArray[String], legacy_attempts : String) -> String { @db_core.parse_database_failure_extras_json(failure_slots, lock_wait_slots, read_wait_slots, legacy_attempts) }
#export_name("defaultBlockRevisionRetentionPolicy")
pub fn db_core__default_block_revision_retention_policy() -> @db_core.BlockRevisionRetentionPolicyData { @db_core.default_block_revision_retention_policy() }
#export_name("encodeStoredMessagePreview")
pub fn db_core__encode_stored_message_preview(body_preview : String, snapshot_sentinel_json : String, has_shielded_surrogates : Bool) -> @db_core.StoredMessagePreviewResult { @db_core.encode_stored_message_preview(body_preview, snapshot_sentinel_json, has_shielded_surrogates) }
#export_name("classifyReadMessagePreview")
pub fn db_core__classify_read_message_preview(is_nullish : Bool, is_plain_obj : Bool, has_string_body : Bool, has_plain_snapshot : Bool) -> Int32 { @db_core.classify_read_message_preview(is_nullish, is_plain_obj, has_string_body, has_plain_snapshot) }
#export_name("resolveMessageRowScalars")
pub fn db_core__resolve_message_row_scalars(timeline_seq_num : Double, position : String?, parent_message_id : String?, entity_version_num : Double, has_record_encoded_bytes : Bool, record_encoded_bytes_num : Double) -> @db_core.MessageRowScalars { @db_core.resolve_message_row_scalars(timeline_seq_num, position, parent_message_id, entity_version_num, has_record_encoded_bytes, record_encoded_bytes_num) }
#export_name("resolveChannelCreator")
pub fn db_core__resolve_channel_creator(xmatrix_created_by : String?, created_by : String?, fallback : String?) -> String? { @db_core.resolve_channel_creator(xmatrix_created_by, created_by, fallback) }
#export_name("resolveChannelPublished")
pub fn db_core__resolve_channel_published(mode : String, has_published_at : Bool) -> Bool { @db_core.resolve_channel_published(mode, has_published_at) }
#export_name("clampRecentChangesLimit")
pub fn db_core__clamp_recent_changes_limit(has_raw : Bool, raw : Double) -> Int32 { @db_core.clamp_recent_changes_limit(has_raw, raw) }
#export_name("baseRevisionForChange")
pub fn db_core__base_revision_for_change(revision : Int32, has_based_on : Bool, based_on : Int32) -> @db_core.BaseRevisionResult { @db_core.base_revision_for_change(revision, has_based_on, based_on) }
#export_name("summarizePageChangeGlimpses")
pub fn db_core__summarize_page_change_glimpses(kinds : FixedArray[String], max_glimpses : Int32) -> @db_core.PageChangeGlimpseSummary { @db_core.summarize_page_change_glimpses(kinds, max_glimpses) }
#export_name("parseReusableInstanceRowJson")
pub fn db_core__parse_reusable_instance_row_json(sentinel_json : String) -> String { @db_core.parse_reusable_instance_row_json(sentinel_json) }
#export_name("selectReusableChannelInstanceCandidate")
pub fn db_core__select_reusable_channel_instance_candidate(candidates : FixedArray[@db_core.ReusableCandidateInput], policy_is_any : Bool, space_id : String?, target_owner_user_id : String?, target_machine_id : String?, target_harness : String?, has_tag_machine : Bool, requested_repo : String?, requested_pwd : String?, requested_model : String?, requested_effort : String?) -> @db_core.ReusableSelectionResult { @db_core.select_reusable_channel_instance_candidate(candidates, policy_is_any, space_id, target_owner_user_id, target_machine_id, target_harness, has_tag_machine, requested_repo, requested_pwd, requested_model, requested_effort) }
#export_name("projectInvocationProgressJson")
pub fn db_core__project_invocation_progress_json(sentinel_json : String, observed_at : String, observed_at_ms : Double, has_task_execution : Bool, has_operation_failure : Bool, operation_failure_code : String?, operation_failure_diagnostic_id : String?) -> String { @db_core.project_invocation_progress_json(sentinel_json, observed_at, observed_at_ms, has_task_execution, has_operation_failure, operation_failure_code, operation_failure_diagnostic_id) }
#export_name("decodeInvocationPageCursorStruct")
pub fn db_core__decode_invocation_page_cursor_struct(raw : String, scope : String) -> @db_core.DecodedInvocationCursor { @db_core.decode_invocation_page_cursor_struct(raw, scope) }
#export_name("encodeInvocationPageCursorFields")
pub fn db_core__encode_invocation_page_cursor_fields(scope : String, has_launch : Bool, launch_ts : String, launch_id : String, has_rejection : Bool, rejection_ts : String, rejection_id : String, rejection_ord : Int32, has_continuation : Bool, continuation_ts : String, continuation_id : String, has_execution : Bool, execution_ts : String, execution_id : String, has_target : Bool, target_ts : String, target_id : String) -> String? { @db_core.encode_invocation_page_cursor_fields(scope, has_launch, launch_ts, launch_id, has_rejection, rejection_ts, rejection_id, rejection_ord, has_continuation, continuation_ts, continuation_id, has_execution, execution_ts, execution_id, has_target, target_ts, target_id) }
#export_name("resolveContinuationMachineConstraint")
pub fn db_core__resolve_continuation_machine_constraint(machine_id : String?, has_source_message_id : Bool, has_selection_machine : Bool, selection_has_error : Bool, has_conditions_machine : Bool) -> String? { @db_core.resolve_continuation_machine_constraint(machine_id, has_source_message_id, has_selection_machine, selection_has_error, has_conditions_machine) }
#export_name("stripContinuationMentionPrefix")
pub fn db_core__strip_continuation_mention_prefix(source_mention : String) -> String? { @db_core.strip_continuation_mention_prefix(source_mention) }
#export_name("validateContinuationSourceFields")
pub fn db_core__validate_continuation_source_fields(has_schema_version : Bool, schema_version : Double, kind : String?, source_message_id : String?, source_mention : String?, source_instance_id : String?, source_run_id : String?, target_instance_id : String?, source_name : String?, has_source_ordinal : Bool, source_ordinal : Double, has_source_message_version : Bool, source_message_version : Double, handoff_source_agent_name : String?, has_handoff_ordinal : Bool, handoff_ordinal : Double) -> Bool { @db_core.validate_continuation_source_fields(has_schema_version, schema_version, kind, source_message_id, source_mention, source_instance_id, source_run_id, target_instance_id, source_name, has_source_ordinal, source_ordinal, has_source_message_version, source_message_version, handoff_source_agent_name, has_handoff_ordinal, handoff_ordinal) }
#export_name("isResumableChannelRun")
pub fn db_core__is_resumable_channel_run(resume_session_key : String?, has_instance_deletion : Bool, has_instance_handoff : Bool, routed_as : String?, has_automation_id : Bool) -> Bool { @db_core.is_resumable_channel_run(resume_session_key, has_instance_deletion, has_instance_handoff, routed_as, has_automation_id) }
#export_name("computeRunEndRestState")
pub fn db_core__compute_run_end_rest_state(resumable : Bool, has_stop_request : Bool, previous_run_status : String, next_run_status : String, rest_reason : String?, run_id : String?, status_phase_before_ready : Bool, wrapper_startup_failed : Bool) -> String? { @db_core.compute_run_end_rest_state(resumable, has_stop_request, previous_run_status, next_run_status, rest_reason, run_id, status_phase_before_ready, wrapper_startup_failed) }
#export_name("publicRuntimeErrorCode")
pub fn db_core__public_runtime_error_code(value : String) -> String? { @db_core.public_runtime_error_code(value) }
#export_name("isSpawnFailureCode")
pub fn db_core__is_spawn_failure_code(code : String) -> Bool { @db_core.is_spawn_failure_code(code) }
#export_name("resolvePublicLaunchFailureCode")
pub fn db_core__resolve_public_launch_failure_code(code : String?, startup_failure_code : String?) -> String? { @db_core.resolve_public_launch_failure_code(code, startup_failure_code) }
#export_name("resolvePublicLaunchFailureMessage")
pub fn db_core__resolve_public_launch_failure_message(code : String?, startup_failure_summary : String?) -> String { @db_core.resolve_public_launch_failure_message(code, startup_failure_summary) }
