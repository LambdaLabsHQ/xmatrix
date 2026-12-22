#export_name("planGitHubConnectorActionJson")
pub fn routes_orchestration__plan_github_connector_action_json(input_json : String) -> String { @routes_orchestration.plan_github_connector_action_json(input_json) }
#export_name("githubConnectionInstallationIds")
pub fn routes_orchestration__github_connection_installation_ids(metadata_json : String) -> FixedArray[String] { @routes_orchestration.github_connection_installation_ids(metadata_json) }
#export_name("githubConnectionHasInstallation")
pub fn routes_orchestration__github_connection_has_installation(metadata_json : String, installation_id : String) -> Bool { @routes_orchestration.github_connection_has_installation(metadata_json, installation_id) }
#export_name("githubInstallationCapabilities")
pub fn routes_orchestration__github_installation_capabilities(payload_json : String) -> FixedArray[String] { @routes_orchestration.github_installation_capabilities(payload_json) }
#export_name("githubAuthHasCapability")
pub fn routes_orchestration__github_auth_has_capability(auth_caps : FixedArray[String], conn_caps : FixedArray[String], conn_scopes : FixedArray[String], capability : String) -> Bool { @routes_orchestration.github_auth_has_capability(auth_caps, conn_caps, conn_scopes, capability) }
#export_name("githubConnectorTerminalFailureJson")
pub fn routes_orchestration__github_connector_terminal_failure_json(error_message : String, has_error : Bool, has_repo : Bool, repo_owner : String, repo_name : String) -> String { @routes_orchestration.github_connector_terminal_failure_json(error_message, has_error, has_repo, repo_owner, repo_name) }
#export_name("isGitHubRateLimited")
pub fn routes_orchestration__is_github_rate_limited(ratelimit_remaining : String, has_retry_after : Bool, body_text : String) -> Bool { @routes_orchestration.is_github_rate_limited(ratelimit_remaining, has_retry_after, body_text) }
#export_name("classifyGitHubFileAuthError")
pub fn routes_orchestration__classify_github_file_auth_error(error_message : String) -> String { @routes_orchestration.classify_github_file_auth_error(error_message) }
#export_name("buildGitHubInstallUrlPlanJson")
pub fn routes_orchestration__build_github_install_url_plan_json(app_slug : String, state : String, mode : String, installation_id : String) -> String { @routes_orchestration.build_github_install_url_plan_json(app_slug, state, mode, installation_id) }
#export_name("buildSpaceLaunchRepoCacheKeyUrl")
pub fn routes_orchestration__build_space_launch_repo_cache_key_url(hub_url : String, connection_id : String, metadata_json : String, github_links_json : String, version : Int32) -> String? { @routes_orchestration.build_space_launch_repo_cache_key_url(hub_url, connection_id, metadata_json, github_links_json, version) }
#export_name("normalizeGitHubInstallationAccountJson")
pub fn routes_orchestration__normalize_github_installation_account_json(payload_json : String) -> String? { @routes_orchestration.normalize_github_installation_account_json(payload_json) }
#export_name("normalizeGitHubIssueSnapshotJson")
pub fn routes_orchestration__normalize_github_issue_snapshot_json(ref_json : String, issue_json : String, pull_json : String, files_json : String, comments_json : String) -> String { @routes_orchestration.normalize_github_issue_snapshot_json(ref_json, issue_json, pull_json, files_json, comments_json) }
#export_name("normalizeGitHubCreatedIssueJson")
pub fn routes_orchestration__normalize_github_created_issue_json(owner : String, repo : String, fallback_title : String, payload_json : String) -> String { @routes_orchestration.normalize_github_created_issue_json(owner, repo, fallback_title, payload_json) }
#export_name("normalizeGitHubUpdatedIssueJson")
pub fn routes_orchestration__normalize_github_updated_issue_json(fetched_issue_json : String, target_state : String, payload_json : String) -> String { @routes_orchestration.normalize_github_updated_issue_json(fetched_issue_json, target_state, payload_json) }
#export_name("normalizeGitHubCommentJson")
pub fn routes_orchestration__normalize_github_comment_json(payload_json : String) -> String { @routes_orchestration.normalize_github_comment_json(payload_json) }
#export_name("normalizeGitHubReviewJson")
pub fn routes_orchestration__normalize_github_review_json(payload_json : String) -> String { @routes_orchestration.normalize_github_review_json(payload_json) }
#export_name("normalizeGitHubMergeJson")
pub fn routes_orchestration__normalize_github_merge_json(fetched_issue_json : String, merge_method : String, payload_json : String) -> String { @routes_orchestration.normalize_github_merge_json(fetched_issue_json, merge_method, payload_json) }
#export_name("normalizeGitHubPullRequestForReviewJson")
pub fn routes_orchestration__normalize_github_pull_request_for_review_json(pr_number : Int32, pull_json : String, files_json : String, checks_json : String, open_prs_json : String, repository_public : Bool) -> String { @routes_orchestration.normalize_github_pull_request_for_review_json(pr_number, pull_json, files_json, checks_json, open_prs_json, repository_public) }
#export_name("normalizeGitHubWorkflowRunJson")
pub fn routes_orchestration__normalize_github_workflow_run_json(payload_json : String) -> String { @routes_orchestration.normalize_github_workflow_run_json(payload_json) }
#export_name("normalizeGitHubWorkflowRunsListJson")
pub fn routes_orchestration__normalize_github_workflow_runs_list_json(payload_json : String) -> String { @routes_orchestration.normalize_github_workflow_runs_list_json(payload_json) }
#export_name("evaluateGitHubCommitCheckSuitesJson")
pub fn routes_orchestration__evaluate_github_commit_check_suites_json(head_sha : String, pull_json : String, suites_json : String) -> String { @routes_orchestration.evaluate_github_commit_check_suites_json(head_sha, pull_json, suites_json) }
#export_name("evaluateGitHubCommitCheckVerdictJson")
pub fn routes_orchestration__evaluate_github_commit_check_verdict_json(suite_eval_json : String, suite_runs_by_id_json : String, runs_json : String) -> String { @routes_orchestration.evaluate_github_commit_check_verdict_json(suite_eval_json, suite_runs_by_id_json, runs_json) }
#export_name("selectGitHubImportMarkdownPaths")
pub fn routes_orchestration__select_github_import_markdown_paths(tree_json : String, readme_path : String) -> FixedArray[String] { @routes_orchestration.select_github_import_markdown_paths(tree_json, readme_path) }
#export_name("normalizeGitHubImportOpenIssuesJson")
pub fn routes_orchestration__normalize_github_import_open_issues_json(issues_json : String) -> String { @routes_orchestration.normalize_github_import_open_issues_json(issues_json) }
#export_name("normalizeGitHubInstallationReposPageJson")
pub fn routes_orchestration__normalize_github_installation_repos_page_json(payload_json : String) -> String { @routes_orchestration.normalize_github_installation_repos_page_json(payload_json) }
#export_name("projectGitHubRepositoriesJson")
pub fn routes_orchestration__project_github_repositories_json(repos_json : String, mode : String, parent : String) -> String { @routes_orchestration.project_github_repositories_json(repos_json, mode, parent) }
#export_name("extractPemKeySpecJson")
pub fn routes_orchestration__extract_pem_key_spec_json(pem : String) -> String { @routes_orchestration.extract_pem_key_spec_json(pem) }
#export_name("wrapPkcs1RsaPrivateKeyInPkcs8")
pub fn routes_orchestration__wrap_pkcs1_rsa_private_key_in_pkcs8(pkcs1 : Bytes) -> Bytes { @routes_orchestration.wrap_pkcs1_rsa_private_key_in_pkcs8(pkcs1) }
#export_name("buildGitHubCheckRunPayloadJson")
pub fn routes_orchestration__build_github_check_run_payload_json(name : String, head_sha : String, conclusion : String, title : String, summary : String, details_url : String) -> String { @routes_orchestration.build_github_check_run_payload_json(name, head_sha, conclusion, title, summary, details_url) }
#export_name("planGitHubAdministeredAccountsJson")
pub fn routes_orchestration__plan_github_administered_accounts_json(user_json : String, accounts_json : String) -> String { @routes_orchestration.plan_github_administered_accounts_json(user_json, accounts_json) }
#export_name("mergeGitHubInstallationReposJson")
pub fn routes_orchestration__merge_github_installation_repos_json(lists_json : String) -> String { @routes_orchestration.merge_github_installation_repos_json(lists_json) }
#export_name("normalizeGitHubFileResponseJson")
pub fn routes_orchestration__normalize_github_file_response_json(owner : String, repo : String, file_path : String, has_ref : Bool, ref_val : String, payload_json : String, has_text : Bool, decoded_text : String, text_limit : Int32) -> String { @routes_orchestration.normalize_github_file_response_json(owner, repo, file_path, has_ref, ref_val, payload_json, has_text, decoded_text, text_limit) }
#export_name("buildHandoffBirthplaceUpdateModeJson")
pub fn routes_orchestration__build_handoff_birthplace_update_mode_json(to_json : String) -> String { @routes_orchestration.build_handoff_birthplace_update_mode_json(to_json) }
#export_name("buildBirthplaceLiveInstancesJson")
pub fn routes_orchestration__build_birthplace_live_instances_json(born_json : String, facts_json : String) -> String { @routes_orchestration.build_birthplace_live_instances_json(born_json, facts_json) }
#export_name("buildBirthplaceDeleteStopActionsJson")
pub fn routes_orchestration__build_birthplace_delete_stop_actions_json(born_json : String, facts_json : String) -> String { @routes_orchestration.build_birthplace_delete_stop_actions_json(born_json, facts_json) }
#export_name("planDirectCollaboratorActionJson")
pub fn routes_orchestration__plan_direct_collaborator_action_json(action_json : String, facts_json : String, has_stop_all : Bool, has_interrupt : Bool, has_reborn : Bool) -> String { @routes_orchestration.plan_direct_collaborator_action_json(action_json, facts_json, has_stop_all, has_interrupt, has_reborn) }
#export_name("planStopAllBirthplaceSyncsJson")
pub fn routes_orchestration__plan_stop_all_birthplace_syncs_json(results_json : String, facts_json : String) -> String { @routes_orchestration.plan_stop_all_birthplace_syncs_json(results_json, facts_json) }
#export_name("planSelfScopeDiffInputsJson")
pub fn routes_orchestration__plan_self_scope_diff_inputs_json(self_instance_id : String, facts_json : String, settings_json : String) -> String { @routes_orchestration.plan_self_scope_diff_inputs_json(self_instance_id, facts_json, settings_json) }
#export_name("buildCollaboratorMachinesJson")
pub fn routes_orchestration__build_collaborator_machines_json(daemons_json : String) -> String { @routes_orchestration.build_collaborator_machines_json(daemons_json) }
#export_name("planCollaboratorSpawnJson")
pub fn routes_orchestration__plan_collaborator_spawn_json(spec_json : String, request_id : String, index : Int32) -> String { @routes_orchestration.plan_collaborator_spawn_json(spec_json, request_id, index) }
#export_name("normalizeSwitchControlOutcomeJson")
pub fn routes_orchestration__normalize_switch_control_outcome_json(target : String, kind : String, value : String, outcome_json : String) -> String { @routes_orchestration.normalize_switch_control_outcome_json(target, kind, value, outcome_json) }
#export_name("planCollaboratorHandoffJson")
pub fn routes_orchestration__plan_collaborator_handoff_json(target : String, ordinal : Int32, request_id : String, source_message_id : String, to_json : String, source_json : String, birthplace_source_message_id : String, successor_harness : String) -> String { @routes_orchestration.plan_collaborator_handoff_json(target, ordinal, request_id, source_message_id, to_json, source_json, birthplace_source_message_id, successor_harness) }
#export_name("selectCollaboratorStopTargetJson")
pub fn routes_orchestration__select_collaborator_stop_target_json(target : String, ordinal : Int32, has_ordinal : Bool, instance_id : String, channel_id : String, live_targets_json : String) -> String { @routes_orchestration.select_collaborator_stop_target_json(target, ordinal, has_ordinal, instance_id, channel_id, live_targets_json) }
#export_name("normalizeInterruptOutcomeJson")
pub fn routes_orchestration__normalize_interrupt_outcome_json(target : String, resolved_id : String, outcome_json : String) -> String { @routes_orchestration.normalize_interrupt_outcome_json(target, resolved_id, outcome_json) }
#export_name("stripCollaboratorOrdinalSuffix")
pub fn routes_orchestration__strip_collaborator_ordinal_suffix(target : String) -> String { @routes_orchestration.strip_collaborator_ordinal_suffix(target) }
#export_name("buildReconfigureEffectsJson")
pub fn routes_orchestration__build_reconfigure_effects_json(input_json : String) -> String { @routes_orchestration.build_reconfigure_effects_json(input_json) }
#export_name("statusForAnchorError")
pub fn routes_orchestration__status_for_anchor_error(code : String) -> Int32 { @routes_orchestration.status_for_anchor_error(code) }
#export_name("normalizeAuthorityFailureJson")
pub fn routes_orchestration__normalize_authority_failure_json(kind : String, status : Int32, code : String, message : String) -> String { @routes_orchestration.normalize_authority_failure_json(kind, status, code, message) }
#export_name("documentActorSnapshotJson")
pub fn routes_orchestration__document_actor_snapshot_json(actor_json : String) -> String { @routes_orchestration.document_actor_snapshot_json(actor_json) }
#export_name("planDocumentTransactionPrepJson")
pub fn routes_orchestration__plan_document_transaction_prep_json(input_json : String) -> String { @routes_orchestration.plan_document_transaction_prep_json(input_json) }
#export_name("validateFlowSpanOffsetsJson")
pub fn routes_orchestration__validate_flow_span_offsets_json(input_json : String) -> String { @routes_orchestration.validate_flow_span_offsets_json(input_json) }
#export_name("applyPageRangeEditsJson")
pub fn routes_orchestration__apply_page_range_edits_json(input_json : String) -> String { @routes_orchestration.apply_page_range_edits_json(input_json) }
#export_name("planFlowPostCommitRawMessagesJson")
pub fn routes_orchestration__plan_flow_post_commit_raw_messages_json(input_json : String) -> String { @routes_orchestration.plan_flow_post_commit_raw_messages_json(input_json) }
#export_name("planFlowChangedChunksJson")
pub fn routes_orchestration__plan_flow_changed_chunks_json(prior_chunks_json : String, next_chunks_json : String, forward_edits_json : String) -> String { @routes_orchestration.plan_flow_changed_chunks_json(prior_chunks_json, next_chunks_json, forward_edits_json) }
#export_name("normalizeUndoTransactionSpansJson")
pub fn routes_orchestration__normalize_undo_transaction_spans_json(request_json : String) -> String { @routes_orchestration.normalize_undo_transaction_spans_json(request_json) }
#export_name("formatUnifiedPatchResponseJson")
pub fn routes_orchestration__format_unified_patch_response_json(mode : String, tx_response_json : String) -> String { @routes_orchestration.format_unified_patch_response_json(mode, tx_response_json) }
#export_name("buildFlowReceiptAndInversesJson")
pub fn routes_orchestration__build_flow_receipt_and_inverses_json(input_json : String) -> String { @routes_orchestration.build_flow_receipt_and_inverses_json(input_json) }
#export_name("fitRoutingStateToInputBudgetJson")
pub fn routes_orchestration__fit_routing_state_to_input_budget_json(state_json : String, questions_json : String, max_bytes : Int32) -> String? { @routes_orchestration.fit_routing_state_to_input_budget_json(state_json, questions_json, max_bytes) }
#export_name("computeModelPairsJson")
pub fn routes_orchestration__compute_model_pairs_json(candidate_json : String, tags_json : String) -> String { @routes_orchestration.compute_model_pairs_json(candidate_json, tags_json) }
#export_name("usesRuntimeDefaultsJson")
pub fn routes_orchestration__uses_runtime_defaults_json(candidate_json : String, tags_json : String) -> Bool { @routes_orchestration.uses_runtime_defaults_json(candidate_json, tags_json) }
#export_name("selectQuotaRecoveryModelJson")
pub fn routes_orchestration__select_quota_recovery_model_json(facts_json : String, used_up_json : String, exhausted_by_model_json : String) -> String? { @routes_orchestration.select_quota_recovery_model_json(facts_json, used_up_json, exhausted_by_model_json) }
#export_name("computeEnvironmentHeadroom")
pub fn routes_orchestration__compute_environment_headroom(has_load : Bool, load0 : Double, has_cores : Bool, cores : Double, has_cpu_usage : Bool, cpu_usage : Double, has_mem : Bool, mem_avail : Double, mem_total : Double, quota_pace : Double) -> @routes_orchestration.HeadroomResult { @routes_orchestration.compute_environment_headroom(has_load, load0, has_cores, cores, has_cpu_usage, cpu_usage, has_mem, mem_avail, mem_total, quota_pace) }
#export_name("weighJointRankingJson")
pub fn routes_orchestration__weigh_joint_ranking_json(input_json : String) -> String { @routes_orchestration.weigh_joint_ranking_json(input_json) }
#export_name("compareJointRankingTieBreak")
pub fn routes_orchestration__compare_joint_ranking_tie_break(l_s0 : Double, l_s1 : Double, l_s2 : Double, l_s3 : Double, l_net : Double, l_quota : Double, l_transfer : Double, l_utility : Double, l_out : Double, l_idx : Int32, r_s0 : Double, r_s1 : Double, r_s2 : Double, r_s3 : Double, r_net : Double, r_quota : Double, r_transfer : Double, r_utility : Double, r_out : Double, r_idx : Int32) -> Double { @routes_orchestration.compare_joint_ranking_tie_break(l_s0, l_s1, l_s2, l_s3, l_net, l_quota, l_transfer, l_utility, l_out, l_idx, r_s0, r_s1, r_s2, r_s3, r_net, r_quota, r_transfer, r_utility, r_out, r_idx) }
#export_name("planFirstResponderOptionsJson")
pub fn routes_orchestration__plan_first_responder_options_json(candidate_json : String, allowed_pairs_json : String) -> String { @routes_orchestration.plan_first_responder_options_json(candidate_json, allowed_pairs_json) }
#export_name("planLaunchWorkspacesAndWavesJson")
pub fn routes_orchestration__plan_launch_workspaces_and_waves_json(input_json : String) -> String { @routes_orchestration.plan_launch_workspaces_and_waves_json(input_json) }
#export_name("buildPlacementEvidenceRankingJson")
pub fn routes_orchestration__build_placement_evidence_ranking_json(ranking_json : String, chosen_index : Int32) -> String { @routes_orchestration.build_placement_evidence_ranking_json(ranking_json, chosen_index) }
#export_name("planLaunchCandidateNarrowingJson")
pub fn routes_orchestration__plan_launch_candidate_narrowing_json(input_json : String) -> String { @routes_orchestration.plan_launch_candidate_narrowing_json(input_json) }
#export_name("partitionAutomaticTextTaskIndicesJson")
pub fn routes_orchestration__partition_automatic_text_task_indices_json(input_json : String) -> String { @routes_orchestration.partition_automatic_text_task_indices_json(input_json) }
#export_name("planDispatchRejectionsJson")
pub fn routes_orchestration__plan_dispatch_rejections_json(rejected_json : String, known_codes_json : String, has_quota_retry : Bool, now_iso : String) -> String { @routes_orchestration.plan_dispatch_rejections_json(rejected_json, known_codes_json, has_quota_retry, now_iso) }
#export_name("buildAutoSummonTagsJson")
pub fn routes_orchestration__build_auto_summon_tags_json(selection_json : String) -> String { @routes_orchestration.build_auto_summon_tags_json(selection_json) }
#export_name("classifyAutoSummonPreviewError")
pub fn routes_orchestration__classify_auto_summon_preview_error(code : String, status : Int32, prefer_fast_reply : Bool, has_offline : Bool) -> String { @routes_orchestration.classify_auto_summon_preview_error(code, status, prefer_fast_reply, has_offline) }
#export_name("planAddressedRestingWakeRejectionsJson")
pub fn routes_orchestration__plan_addressed_resting_wake_rejections_json(matched_pairs_json : String, known_codes_json : String) -> String { @routes_orchestration.plan_addressed_resting_wake_rejections_json(matched_pairs_json, known_codes_json) }
#export_name("buildDroppedWakeModelNoteJson")
pub fn routes_orchestration__build_dropped_wake_model_note_json(instance_id : String, model : String, resets_at_ms : Double) -> String { @routes_orchestration.build_dropped_wake_model_note_json(instance_id, model, resets_at_ms) }
#export_name("selectMachineWakePromptJson")
pub fn routes_orchestration__select_machine_wake_prompt_json(rows_json : String, instance_id : String, awaiting_message_id : String) -> String? { @routes_orchestration.select_machine_wake_prompt_json(rows_json, instance_id, awaiting_message_id) }
#export_name("needsHashedMessageCommandId")
pub fn routes_orchestration__needs_hashed_message_command_id(prefix : String, message_id : String) -> Bool { @routes_orchestration.needs_hashed_message_command_id(prefix, message_id) }
#export_name("buildLaunchCommandKey")
pub fn routes_orchestration__build_launch_command_key(message_id : String, has_source_revision : Bool, source_revision : Int32) -> String { @routes_orchestration.build_launch_command_key(message_id, has_source_revision, source_revision) }
#export_name("extractWaitingInstancesPageJson")
pub fn routes_orchestration__extract_waiting_instances_page_json(rows_json : String, owner_user_id : String, limit : Int32) -> String { @routes_orchestration.extract_waiting_instances_page_json(rows_json, owner_user_id, limit) }
#export_name("buildReuseResultEntryJson")
pub fn routes_orchestration__build_reuse_result_entry_json(confirmed_reused_json : String) -> String { @routes_orchestration.build_reuse_result_entry_json(confirmed_reused_json) }
#export_name("planReuseFallbackStepJson")
pub fn routes_orchestration__plan_reuse_fallback_step_json(fallback_json : String, attempted_ids_json : String) -> String { @routes_orchestration.plan_reuse_fallback_step_json(fallback_json, attempted_ids_json) }
#export_name("extractFirstMessageBodyJson")
pub fn routes_orchestration__extract_first_message_body_json(messages_json : String, message_id : String, target_sequence : Int32) -> String? { @routes_orchestration.extract_first_message_body_json(messages_json, message_id, target_sequence) }
#export_name("extractReuseEnvelopeJson")
pub fn routes_orchestration__extract_reuse_envelope_json(messages_json : String, message_id : String, fallback_iso : String) -> String? { @routes_orchestration.extract_reuse_envelope_json(messages_json, message_id, fallback_iso) }
