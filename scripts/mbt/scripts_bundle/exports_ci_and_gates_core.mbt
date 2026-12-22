#export_name("ciExtractRingLinksNameJson")
pub fn ci_and_gates_core__ci_extract_ring_links_name_json(cargo_lock : String) -> String { @ci_and_gates_core.ci_extract_ring_links_name_json(cargo_lock) }
#export_name("ciBuildStagePlanJson")
pub fn ci_and_gates_core__ci_build_stage_plan_json(input_json : String) -> String { @ci_and_gates_core.ci_build_stage_plan_json(input_json) }
#export_name("dualDecodeSourceMapTriples")
pub fn ci_and_gates_core__dual_decode_source_map_triples(mappings : String, line_lengths : FixedArray[Int32], has_target_source : Bool, target_source_idx : Int32) -> FixedArray[Int32] { @ci_and_gates_core.dual_decode_source_map_triples(mappings, line_lengths, has_target_source, target_source_idx) }
#export_name("dualComputeMoonBitMask")
pub fn ci_and_gates_core__dual_compute_moonbit_mask(source_text : String, mapped_lines : FixedArray[Int32]) -> FixedArray[Int32] { @ci_and_gates_core.dual_compute_moonbit_mask(source_text, mapped_lines) }
#export_name("dualProjectDirectCoverageJson")
pub fn ci_and_gates_core__dual_project_direct_coverage_json(line_lengths : FixedArray[Int32], dumps_json : String) -> String { @ci_and_gates_core.dual_project_direct_coverage_json(line_lengths, dumps_json) }
#export_name("dualProjectSourceMappedJson")
pub fn ci_and_gates_core__dual_project_source_mapped_json(mappings : String, line_lengths : FixedArray[Int32], has_target_source : Bool, target_source_idx : Int32, orig_line_counts : FixedArray[Int32], dumps_json : String) -> String { @ci_and_gates_core.dual_project_source_mapped_json(mappings, line_lengths, has_target_source, target_source_idx, orig_line_counts, dumps_json) }
#export_name("dualIsBytePreservingStripTypes")
pub fn ci_and_gates_core__dual_is_byte_preserving_strip_types(url : String, raw_len : Int32, dumps_json : String) -> Bool { @ci_and_gates_core.dual_is_byte_preserving_strip_types(url, raw_len, dumps_json) }
#export_name("dualComputeSuperimposedJson")
pub fn ci_and_gates_core__dual_compute_superimposed_json(formal_json : String, unit_json : String) -> String { @ci_and_gates_core.dual_compute_superimposed_json(formal_json, unit_json) }
#export_name("dualFormatMarkdownReport")
pub fn ci_and_gates_core__dual_format_markdown_report(report_json : String) -> String { @ci_and_gates_core.dual_format_markdown_report(report_json) }
#export_name("dualEvaluateRatchetJson")
pub fn ci_and_gates_core__dual_evaluate_ratchet_json(report_json : String, ratchet_json : String, mode : String, is_partial_subset : Bool, formal_failures_json : String) -> String { @ci_and_gates_core.dual_evaluate_ratchet_json(report_json, ratchet_json, mode, is_partial_subset, formal_failures_json) }
#export_name("dualParseCliArgsJson")
pub fn ci_and_gates_core__dual_parse_cli_args_json(argv : FixedArray[String], fast_suites : FixedArray[String], full_suites : FixedArray[String]) -> String { @ci_and_gates_core.dual_parse_cli_args_json(argv, fast_suites, full_suites) }
#export_name("formalIsVendoredThirdPartyPath")
pub fn ci_and_gates_core__formal_is_vendored_third_party_path(full_path : String) -> Bool { @ci_and_gates_core.formal_is_vendored_third_party_path(full_path) }
#export_name("formalCountExecutableSloc")
pub fn ci_and_gates_core__formal_count_executable_sloc(source : String) -> Int32 { @ci_and_gates_core.formal_count_executable_sloc(source) }
#export_name("formalParsePackageJson")
pub fn ci_and_gates_core__formal_parse_package_json(files_json : String) -> String { @ci_and_gates_core.formal_parse_package_json(files_json) }
#export_name("formalBuildVacuityQueriesJson")
pub fn ci_and_gates_core__formal_build_vacuity_queries_json(parsed_json : String) -> String { @ci_and_gates_core.formal_build_vacuity_queries_json(parsed_json) }
#export_name("formalParseZ3VacuityOutputJson")
pub fn ci_and_gates_core__formal_parse_z3_vacuity_output_json(query_ids : FixedArray[String], z3_stdout : String, constrained_count : Int32, skipped : FixedArray[String]) -> String { @ci_and_gates_core.formal_parse_z3_vacuity_output_json(query_ids, z3_stdout, constrained_count, skipped) }
#export_name("formalAnalyzeContractCompletenessJson")
pub fn ci_and_gates_core__formal_analyze_contract_completeness_json(parsed_json : String, test_source : String) -> String { @ci_and_gates_core.formal_analyze_contract_completeness_json(parsed_json, test_source) }
#export_name("formalParseMoonCoverageSummaryJson")
pub fn ci_and_gates_core__formal_parse_moon_coverage_summary_json(raw_text : String) -> String { @ci_and_gates_core.formal_parse_moon_coverage_summary_json(raw_text) }
#export_name("formalEvaluateRatchetJson")
pub fn ci_and_gates_core__formal_evaluate_ratchet_json(report_json : String, ratchet_json : String, require_z3 : Bool, require_prove : Bool) -> String { @ci_and_gates_core.formal_evaluate_ratchet_json(report_json, ratchet_json, require_z3, require_prove) }
#export_name("formalFormatHumanReport")
pub fn ci_and_gates_core__formal_format_human_report(report_json : String) -> String { @ci_and_gates_core.formal_format_human_report(report_json) }
#export_name("fmutGenerateMutantsJson")
pub fn ci_and_gates_core__fmut_generate_mutants_json(file_name : String, source : String) -> String { @ci_and_gates_core.fmut_generate_mutants_json(file_name, source) }
#export_name("fmutSelectStratifiedMutantsJson")
pub fn ci_and_gates_core__fmut_select_stratified_mutants_json(all_mutants_json : String, max_samples : Int32) -> String { @ci_and_gates_core.fmut_select_stratified_mutants_json(all_mutants_json, max_samples) }
#export_name("fmutClassifyMutationProofJson")
pub fn ci_and_gates_core__fmut_classify_mutation_proof_json(evidence_json : String, has_target_fn : Bool, target_fn_name : String) -> String { @ci_and_gates_core.fmut_classify_mutation_proof_json(evidence_json, has_target_fn, target_fn_name) }
#export_name("fmutComputeModuleClosure")
pub fn ci_and_gates_core__fmut_compute_module_closure(target_file : String, files_json : String, fn_owners_json : String) -> FixedArray[String] { @ci_and_gates_core.fmut_compute_module_closure(target_file, files_json, fn_owners_json) }
#export_name("fmutHasWitnessAssertionFailure")
pub fn ci_and_gates_core__fmut_has_witness_assertion_failure(exit_code : Int32, combined : String) -> Bool { @ci_and_gates_core.fmut_has_witness_assertion_failure(exit_code, combined) }
#export_name("fmutIsProverToolError")
pub fn ci_and_gates_core__fmut_is_prover_tool_error(stdout : String, stderr : String) -> Bool { @ci_and_gates_core.fmut_is_prover_tool_error(stdout, stderr) }
#export_name("fmutParseCliArgsJson")
pub fn ci_and_gates_core__fmut_parse_cli_args_json(argv : FixedArray[String], default_jobs : Int32) -> String { @ci_and_gates_core.fmut_parse_cli_args_json(argv, default_jobs) }
#export_name("hmDetectChangedPresetsJson")
pub fn ci_and_gates_core__hm_detect_changed_presets_json(before_json : String, after_json : String) -> String { @ci_and_gates_core.hm_detect_changed_presets_json(before_json, after_json) }
#export_name("hmShardListJson")
pub fn ci_and_gates_core__hm_shard_list_json(items : FixedArray[String], shard_count : Int32) -> String { @ci_and_gates_core.hm_shard_list_json(items, shard_count) }
#export_name("hmBuildCleanSandboxEnvJson")
pub fn ci_and_gates_core__hm_build_clean_sandbox_env_json(sandbox_dir : String, platform : String, base_env_json : String, clean_path : Bool) -> String { @ci_and_gates_core.hm_build_clean_sandbox_env_json(sandbox_dir, platform, base_env_json, clean_path) }
#export_name("hmParseCliArgsJson")
pub fn ci_and_gates_core__hm_parse_cli_args_json(argv : FixedArray[String]) -> String { @ci_and_gates_core.hm_parse_cli_args_json(argv) }
#export_name("hmBuildPlanJson")
pub fn ci_and_gates_core__hm_build_plan_json(input_json : String) -> String { @ci_and_gates_core.hm_build_plan_json(input_json) }
#export_name("hmRenderMatrixMarkdown")
pub fn ci_and_gates_core__hm_render_matrix_markdown(shard_reports_json : String) -> String { @ci_and_gates_core.hm_render_matrix_markdown(shard_reports_json) }
#export_name("hwpGetWritePortPoliciesJson")
pub fn ci_and_gates_core__hwp_get_write_port_policies_json() -> String { @ci_and_gates_core.hwp_get_write_port_policies_json() }
#export_name("hwpEvaluateAccessEventsJson")
pub fn ci_and_gates_core__hwp_evaluate_access_events_json(events_json : String) -> String { @ci_and_gates_core.hwp_evaluate_access_events_json(events_json) }
#export_name("hwpResolveCacheDirJson")
pub fn ci_and_gates_core__hwp_resolve_cache_dir_json(raw_val : String, home : String) -> String { @ci_and_gates_core.hwp_resolve_cache_dir_json(raw_val, home) }
#export_name("hwpResolveCacheModeJson")
pub fn ci_and_gates_core__hwp_resolve_cache_mode_json(raw_val : String) -> String { @ci_and_gates_core.hwp_resolve_cache_mode_json(raw_val) }
#export_name("hwpEvaluateCacheMetaJson")
pub fn ci_and_gates_core__hwp_evaluate_cache_meta_json(cache_mode : String, has_build_info : Bool, has_meta : Bool, raw_meta : String, schema_version : Int32, ts_version : String, hub_dir : String, cache_dir : String, config_fingerprint : String) -> String { @ci_and_gates_core.hwp_evaluate_cache_meta_json(cache_mode, has_build_info, has_meta, raw_meta, schema_version, ts_version, hub_dir, cache_dir, config_fingerprint) }
#export_name("compileIfcDslJson")
pub fn ci_and_gates_core__compile_ifc_dsl_json(source : String) -> String { @ci_and_gates_core.compile_ifc_dsl_json(source) }
#export_name("pgrNormalizeAssetPath")
pub fn ci_and_gates_core__pgr_normalize_asset_path(asset_path : String, is_win : Bool) -> String { @ci_and_gates_core.pgr_normalize_asset_path(asset_path, is_win) }
#export_name("pgrIsUpdateManifestAsset")
pub fn ci_and_gates_core__pgr_is_update_manifest_asset(name : String) -> Bool { @ci_and_gates_core.pgr_is_update_manifest_asset(name) }
#export_name("pgrShouldRetryStatus")
pub fn ci_and_gates_core__pgr_should_retry_status(status : Int32) -> Bool { @ci_and_gates_core.pgr_should_retry_status(status) }
#export_name("pgrShouldRetryError")
pub fn ci_and_gates_core__pgr_should_retry_error(retryable : Bool, name : String, code : String, is_type_error : Bool, message : String) -> Bool { @ci_and_gates_core.pgr_should_retry_error(retryable, name, code, is_type_error, message) }
#export_name("pgrParseCurlStatusResponseJson")
pub fn ci_and_gates_core__pgr_parse_curl_status_response_json(output : String) -> String { @ci_and_gates_core.pgr_parse_curl_status_response_json(output) }
#export_name("pgrBuildCurlApiArgsJson")
pub fn ci_and_gates_core__pgr_build_curl_api_args_json(url : String, method_name : String, timeout_seconds : Int32, headers_json : String, has_body : Bool, body : String) -> String { @ci_and_gates_core.pgr_build_curl_api_args_json(url, method_name, timeout_seconds, headers_json, has_body, body) }
#export_name("pgrIsAlreadyExists422")
pub fn ci_and_gates_core__pgr_is_already_exists_422(status : Int32, body : String) -> Bool { @ci_and_gates_core.pgr_is_already_exists_422(status, body) }
#export_name("pgrFindMissingAssets")
pub fn ci_and_gates_core__pgr_find_missing_assets(expected_names : FixedArray[String], actual_names : FixedArray[String]) -> FixedArray[String] { @ci_and_gates_core.pgr_find_missing_assets(expected_names, actual_names) }
#export_name("pgrParseEnvConfigJson")
pub fn ci_and_gates_core__pgr_parse_env_config_json(env_json : String, is_win : Bool, immutable_tag : Bool) -> String { @ci_and_gates_core.pgr_parse_env_config_json(env_json, is_win, immutable_tag) }
#export_name("r2NormalizePrefixJson")
pub fn ci_and_gates_core__r2_normalize_prefix_json(value : String) -> String { @ci_and_gates_core.r2_normalize_prefix_json(value) }
#export_name("r2NormalizeRelativeObjectNameJson")
pub fn ci_and_gates_core__r2_normalize_relative_object_name_json(value : String) -> String { @ci_and_gates_core.r2_normalize_relative_object_name_json(value) }
#export_name("r2ContentType")
pub fn ci_and_gates_core__r2_content_type(name : String) -> String { @ci_and_gates_core.r2_content_type(name) }
#export_name("r2IsMissingObjectOutput")
pub fn ci_and_gates_core__r2_is_missing_object_output(stdout : String, stderr : String) -> Bool { @ci_and_gates_core.r2_is_missing_object_output(stdout, stderr) }
#export_name("r2RedactReleaseEvidence")
pub fn ci_and_gates_core__r2_redact_release_evidence(text : String) -> String { @ci_and_gates_core.r2_redact_release_evidence(text) }
#export_name("r2FormatDownloadFailure")
pub fn ci_and_gates_core__r2_format_download_failure(phase : String, bucket : String, key : String, stdout : String, stderr : String) -> String { @ci_and_gates_core.r2_format_download_failure(phase, bucket, key, stdout, stderr) }
#export_name("r2ResolveS3ConfigJson")
pub fn ci_and_gates_core__r2_resolve_s3_config_json(account_id_raw : String, access_key_raw : String, secret_key_raw : String) -> String { @ci_and_gates_core.r2_resolve_s3_config_json(account_id_raw, access_key_raw, secret_key_raw) }
#export_name("r2UploadTimeoutMs")
pub fn ci_and_gates_core__r2_upload_timeout_ms(size : Double) -> Double { @ci_and_gates_core.r2_upload_timeout_ms(size) }
#export_name("r2ReleasePartPrefixJson")
pub fn ci_and_gates_core__r2_release_part_prefix_json(prefix : String, part_raw : String, run_id : String, attempt : String) -> String { @ci_and_gates_core.r2_release_part_prefix_json(prefix, part_raw, run_id, attempt) }
#export_name("r2ValidateManifestJson")
pub fn ci_and_gates_core__r2_validate_manifest_json(manifest_json : String, bucket : String, prefix : String) -> String { @ci_and_gates_core.r2_validate_manifest_json(manifest_json, bucket, prefix) }
#export_name("r2BuildChecksumsText")
pub fn ci_and_gates_core__r2_build_checksums_text(files_json : String) -> String { @ci_and_gates_core.r2_build_checksums_text(files_json) }
#export_name("r2ReleaseChannelOf")
pub fn ci_and_gates_core__r2_release_channel_of(tag : String) -> String { @ci_and_gates_core.r2_release_channel_of(tag) }
#export_name("r2ValidateChannelPublishJson")
pub fn ci_and_gates_core__r2_validate_channel_publish_json(manifest_component : String, manifest_tag : String, component : String, channel : String, has_current : Bool, current_tag : String) -> String { @ci_and_gates_core.r2_validate_channel_publish_json(manifest_component, manifest_tag, component, channel, has_current, current_tag) }
#export_name("r2ParseCliArgsJson")
pub fn ci_and_gates_core__r2_parse_cli_args_json(argv : FixedArray[String]) -> String { @ci_and_gates_core.r2_parse_cli_args_json(argv) }
#export_name("releaseTrainNormalizeScopeJson")
pub fn ci_and_gates_core__release_train_normalize_scope_json(requested : String, channel : String) -> String { @ci_and_gates_core.release_train_normalize_scope_json(requested, channel) }
#export_name("releaseTrainCodeqlLanguagesJson")
pub fn ci_and_gates_core__release_train_codeql_languages_json(scope : FixedArray[String], channel : String) -> String { @ci_and_gates_core.release_train_codeql_languages_json(scope, channel) }
#export_name("releaseTrainCodeqlAnalysesJson")
pub fn ci_and_gates_core__release_train_codeql_analyses_json(scope : FixedArray[String], channel : String) -> String { @ci_and_gates_core.release_train_codeql_analyses_json(scope, channel) }
#export_name("releaseTrainNormalizeIosReleaseTypeJson")
pub fn ci_and_gates_core__release_train_normalize_ios_release_type_json(value : String, scope : FixedArray[String]) -> String { @ci_and_gates_core.release_train_normalize_ios_release_type_json(value, scope) }
#export_name("releaseTrainIntentRefJson")
pub fn ci_and_gates_core__release_train_intent_ref_json(run_id : String, scope : FixedArray[String], stable_json : String) -> String { @ci_and_gates_core.release_train_intent_ref_json(run_id, scope, stable_json) }
#export_name("releaseTrainInflightRefJson")
pub fn ci_and_gates_core__release_train_inflight_ref_json(tag : String, run_id : String, scope : FixedArray[String], stable_json : String) -> String { @ci_and_gates_core.release_train_inflight_ref_json(tag, run_id, scope, stable_json) }
#export_name("releaseTrainParseIntentRefJson")
pub fn ci_and_gates_core__release_train_parse_intent_ref_json(ref_name : String, sha : String) -> String { @ci_and_gates_core.release_train_parse_intent_ref_json(ref_name, sha) }
#export_name("releaseTrainBumpVersionJson")
pub fn ci_and_gates_core__release_train_bump_version_json(version : String, bump : String) -> String { @ci_and_gates_core.release_train_bump_version_json(version, bump) }
#export_name("releaseTrainStableWaveTagsJson")
pub fn ci_and_gates_core__release_train_stable_wave_tags_json(tag_names : FixedArray[String], version : String) -> String { @ci_and_gates_core.release_train_stable_wave_tags_json(tag_names, version) }
#export_name("releaseTrainNextBetaVersion")
pub fn ci_and_gates_core__release_train_next_beta_version(tag_names : FixedArray[String], main_version : String) -> String { @ci_and_gates_core.release_train_next_beta_version(tag_names, main_version) }
#export_name("releaseTrainStableVersionJson")
pub fn ci_and_gates_core__release_train_stable_version_json(tag_names : FixedArray[String], candidate : String, bump : String) -> String { @ci_and_gates_core.release_train_stable_version_json(tag_names, candidate, bump) }
#export_name("releaseTrainStableWaveTargetJson")
pub fn ci_and_gates_core__release_train_stable_wave_target_json(tag_names : FixedArray[String], candidate : String, bump : String, scope : FixedArray[String], existing_waves_json : String) -> String { @ci_and_gates_core.release_train_stable_wave_target_json(tag_names, candidate, bump, scope, existing_waves_json) }
#export_name("releaseTrainStableBaseline")
pub fn ci_and_gates_core__release_train_stable_baseline(tag_names : FixedArray[String]) -> String { @ci_and_gates_core.release_train_stable_baseline(tag_names) }
#export_name("releaseTrainShipHubAloneJson")
pub fn ci_and_gates_core__release_train_ship_hub_alone_json(eligible_json : String) -> String { @ci_and_gates_core.release_train_ship_hub_alone_json(eligible_json) }
#export_name("releaseTrainParseTagAnnotationJson")
pub fn ci_and_gates_core__release_train_parse_tag_annotation_json(tag : String, commit : String, message : String) -> String { @ci_and_gates_core.release_train_parse_tag_annotation_json(tag, commit, message) }
#export_name("releaseTrainReconcileJson")
pub fn ci_and_gates_core__release_train_reconcile_json(input_json : String) -> String { @ci_and_gates_core.release_train_reconcile_json(input_json) }
#export_name("sbdParseServerBetaScopeJson")
pub fn ci_and_gates_core__sbd_parse_server_beta_scope_json(requested : String) -> String { @ci_and_gates_core.sbd_parse_server_beta_scope_json(requested) }
#export_name("sbdRequiredLedgerJobsJson")
pub fn ci_and_gates_core__sbd_required_ledger_jobs_json(requested : String, hub_suite_job : String) -> String { @ci_and_gates_core.sbd_required_ledger_jobs_json(requested, hub_suite_job) }
#export_name("sbdServerBetaTagMessageJson")
pub fn ci_and_gates_core__sbd_server_beta_tag_message_json(tag : String, scope_csv : String, sha : String, run_id : String, request_ref : String) -> String { @ci_and_gates_core.sbd_server_beta_tag_message_json(tag, scope_csv, sha, run_id, request_ref) }
#export_name("sbdBuildReceiptJson")
pub fn ci_and_gates_core__sbd_build_receipt_json(input_json : String) -> String { @ci_and_gates_core.sbd_build_receipt_json(input_json) }
#export_name("sbdIsValidSentryDsn")
pub fn ci_and_gates_core__sbd_is_valid_sentry_dsn(dsn : String) -> Bool { @ci_and_gates_core.sbd_is_valid_sentry_dsn(dsn) }
#export_name("sbdIsClaimRaceError")
pub fn ci_and_gates_core__sbd_is_claim_race_error(msg : String) -> Bool { @ci_and_gates_core.sbd_is_claim_race_error(msg) }
#export_name("sbdFormatReleaseNotes")
pub fn ci_and_gates_core__sbd_format_release_notes(scope_text : String, deploy_sha : String, tag : String, server_url : String, repository : String, run_id : String) -> String { @ci_and_gates_core.sbd_format_release_notes(scope_text, deploy_sha, tag, server_url, repository, run_id) }
#export_name("sbdFormatStepSummary")
pub fn ci_and_gates_core__sbd_format_step_summary(tag : String, deploy_sha : String, scope_csv : String, timings_json : String) -> String { @ci_and_gates_core.sbd_format_step_summary(tag, deploy_sha, scope_csv, timings_json) }
#export_name("uifcEvaluatePurityJson")
pub fn ci_and_gates_core__uifc_evaluate_purity_json(input_json : String) -> String { @ci_and_gates_core.uifc_evaluate_purity_json(input_json) }
#export_name("uifcSelectWebProgramFiles")
pub fn ci_and_gates_core__uifc_select_web_program_files(input_json : String) -> FixedArray[String] { @ci_and_gates_core.uifc_select_web_program_files(input_json) }
#export_name("uifcEvaluateEditorHubBoundariesJson")
pub fn ci_and_gates_core__uifc_evaluate_editor_hub_boundaries_json(facts_json : String) -> String { @ci_and_gates_core.uifc_evaluate_editor_hub_boundaries_json(facts_json) }
#export_name("uifcClassifyWriteCapMethod")
pub fn ci_and_gates_core__uifc_classify_write_cap_method(method_name : String, is_write_cap_recv : Bool, is_pm_tx_recv : Bool, is_yjs_recv : Bool, is_bracket : Bool) -> String { @ci_and_gates_core.uifc_classify_write_cap_method(method_name, is_write_cap_recv, is_pm_tx_recv, is_yjs_recv, is_bracket) }
#export_name("uifcCheckIsWriteCapFn")
pub fn ci_and_gates_core__uifc_check_is_write_cap_fn(name : String) -> Bool { @ci_and_gates_core.uifc_check_is_write_cap_fn(name) }
#export_name("uifcCheckIsStaticWriteMethod")
pub fn ci_and_gates_core__uifc_check_is_static_write_method(name : String) -> Bool { @ci_and_gates_core.uifc_check_is_static_write_method(name) }
#export_name("uifcSolveIfcDataflowJson")
pub fn ci_and_gates_core__uifc_solve_ifc_dataflow_json(input_json : String) -> String { @ci_and_gates_core.uifc_solve_ifc_dataflow_json(input_json) }
