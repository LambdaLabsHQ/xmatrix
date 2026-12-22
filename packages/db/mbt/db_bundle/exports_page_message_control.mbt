#export_name("computeRegistrationAllowedModels")
pub fn page_message_control__compute_registration_allowed_models(routing_models : FixedArray[String], has_config_model : Bool, config_model : String, grant_models : FixedArray[String], policy_models : FixedArray[String]) -> @page_message_control.AllowedModelsResult { @page_message_control.compute_registration_allowed_models(routing_models, has_config_model, config_model, grant_models, policy_models) }
#export_name("parseNornRetrySourceMessageId")
pub fn page_message_control__parse_norn_retry_source_message_id(source_message_id : String) -> @page_message_control.NornRetrySource { @page_message_control.parse_norn_retry_source_message_id(source_message_id) }
#export_name("validateLaunchTextField")
pub fn page_message_control__validate_launch_text_field(value : String, is_string : Bool, maximum : Int32) -> Bool { @page_message_control.validate_launch_text_field(value, is_string, maximum) }
#export_name("validateSelectedModelSelection")
pub fn page_message_control__validate_selected_model_selection(has_preferred_model : Bool, use_runtime_default : Bool, candidate_models_len : Int32, supports_native_model : Bool, has_native_match : Bool, selected_model : String, has_model_resource : Bool, effective_model_in_candidate : Bool) -> Bool { @page_message_control.validate_selected_model_selection(has_preferred_model, use_runtime_default, candidate_models_len, supports_native_model, has_native_match, selected_model, has_model_resource, effective_model_in_candidate) }
#export_name("sameHarnessParameterValuesJson")
pub fn page_message_control__same_harness_parameter_values_json(left_json : String, right_json : String) -> Bool { @page_message_control.same_harness_parameter_values_json(left_json, right_json) }
#export_name("validatePrepareLaunchRequest")
pub fn page_message_control__validate_prepare_launch_request(harness_refused : Bool, space_matches : Bool, req_harness_matches : Bool, selection_index : Double, has_use_runtime_default : Bool, use_runtime_default_is_true : Bool, has_req_model : Bool, has_model_resource : Bool, has_preferred_model : Bool, preferred_model_valid : Bool, has_oneshot : Bool) -> @page_message_control.LaunchSimpleValidation { @page_message_control.validate_prepare_launch_request(harness_refused, space_matches, req_harness_matches, selection_index, has_use_runtime_default, use_runtime_default_is_true, has_req_model, has_model_resource, has_preferred_model, preferred_model_valid, has_oneshot) }
#export_name("isBareSummonBurst")
pub fn page_message_control__is_bare_summon_burst(summon_text : String?, has_source_message_id : Bool, has_quota_retry : Bool, has_handoff_source : Bool, has_launch_conditions : Bool, body : String) -> Bool { @page_message_control.is_bare_summon_burst(summon_text, has_source_message_id, has_quota_retry, has_handoff_source, has_launch_conditions, body) }
#export_name("validateLaunchConditionsMatch")
pub fn page_message_control__validate_launch_conditions_match(has_options_error : Bool, use_runtime_default : Bool, has_tag_model : Bool, written_model_preferred : Bool, has_tag_repo : Bool, expected_repo_ref : String, workspace_ref : String?, has_tag_pwd : Bool, has_tag_machine : Bool, machine_ok : Bool, has_tag_harness : Bool, canonical_tag_harness : String, key_harness : String, tag_model : String, req_model : String, model_resource : String, has_tag_effort : Bool, tag_effort : String, req_effort : String, params_match : Bool) -> Bool { @page_message_control.validate_launch_conditions_match(has_options_error, use_runtime_default, has_tag_model, written_model_preferred, has_tag_repo, expected_repo_ref, workspace_ref, has_tag_pwd, has_tag_machine, machine_ok, has_tag_harness, canonical_tag_harness, key_harness, tag_model, req_model, model_resource, has_tag_effort, tag_effort, req_effort, params_match) }
#export_name("evaluateCommitIntentFence")
pub fn page_message_control__evaluate_commit_intent_fence(row_exists : Bool, same_run_id : Bool, same_request_digest : Bool, row_state : String, has_source : Bool, same_source_revision : Bool, same_source_body_hash : Bool) -> @page_message_control.CommitFenceDecision { @page_message_control.evaluate_commit_intent_fence(row_exists, same_run_id, same_request_digest, row_state, has_source, same_source_revision, same_source_body_hash) }
#export_name("evaluateRecoverIntentRow")
pub fn page_message_control__evaluate_recover_intent_row(same_channel : Bool, same_source_msg : Bool, same_selection_index : Bool, same_body_hash : Bool, state : String, valid_request_obj : Bool) -> @page_message_control.RecoverIntentDecision { @page_message_control.evaluate_recover_intent_row(same_channel, same_source_msg, same_selection_index, same_body_hash, state, valid_request_obj) }
#export_name("computeAllowedSummonSkipCountsJson")
pub fn page_message_control__compute_allowed_summon_skip_counts_json(allowed_texts : FixedArray[String], selected_texts : FixedArray[String]) -> String { @page_message_control.compute_allowed_summon_skip_counts_json(allowed_texts, selected_texts) }
#export_name("evaluateCandidateSignedOut")
pub fn page_message_control__evaluate_candidate_signed_out(harness_login : String, has_inventory_observed_ms : Bool, inventory_observed_ms : Double, has_signed_out_at_ms : Bool, signed_out_at_ms : Double, has_replied_at_ms : Bool, replied_at_ms : Double) -> Bool { @page_message_control.evaluate_candidate_signed_out(harness_login, has_inventory_observed_ms, inventory_observed_ms, has_signed_out_at_ms, signed_out_at_ms, has_replied_at_ms, replied_at_ms) }
#export_name("evaluateAccountBillingRefusal")
pub fn page_message_control__evaluate_account_billing_refusal(is_billing_refusal_row : Bool, has_replied_at_ms : Bool, replied_at_ms : Double, has_fact_observed_ms : Bool, fact_observed_ms : Double) -> Bool { @page_message_control.evaluate_account_billing_refusal(is_billing_refusal_row, has_replied_at_ms, replied_at_ms, has_fact_observed_ms, fact_observed_ms) }
#export_name("evaluateRoutableLaunchPlan")
pub fn page_message_control__evaluate_routable_launch_plan(daemon_count : Int32, runtime_default_only : Bool, supports_optional_model : Bool, workspace_references : FixedArray[String], registered_workspace_ids : FixedArray[String], managed_workspace : Bool, supports_managed : Bool) -> @page_message_control.RoutableLaunchPlan { @page_message_control.evaluate_routable_launch_plan(daemon_count, runtime_default_only, supports_optional_model, workspace_references, registered_workspace_ids, managed_workspace, supports_managed) }
#export_name("resolveHarnessUpdatePlatform")
pub fn page_message_control__resolve_harness_update_platform(platform : String) -> String? { @page_message_control.resolve_harness_update_platform(platform) }
#export_name("planReconnectingPartition")
pub fn page_message_control__plan_reconnecting_partition(offered_count : Int32, waiting_count : Int32, blocked_count : Int32, dropped_other : Bool, all_blocked_offline : Bool) -> @page_message_control.ReconnectingPartitionPlan { @page_message_control.plan_reconnecting_partition(offered_count, waiting_count, blocked_count, dropped_other, all_blocked_offline) }
#export_name("evaluateRecheckEditedByActor")
pub fn page_message_control__evaluate_recheck_edited_by_actor(targets_json : String, actor_user_id : String, body_hash : String, input_version : Double) -> Bool { @page_message_control.evaluate_recheck_edited_by_actor(targets_json, actor_user_id, body_hash, input_version) }
#export_name("buildMachineWorkspaceBatchJson")
pub fn page_message_control__build_machine_workspace_batch_json(candidates_json : String) -> String { @page_message_control.build_machine_workspace_batch_json(candidates_json) }
#export_name("buildDispatchedInferredConditionsJson")
pub fn page_message_control__build_dispatched_inferred_conditions_json(selection_index : Int32, has_tag_harness : Bool, has_tag_machine : Bool, has_tag_effort : Bool, has_tag_repo : Bool, has_tag_pwd : Bool, harness : String, machine_id : String, machine_name : String?, resolved_model : String?, selected_effort : String?, workspace_repo : String?, workspace_cwd : String?) -> String? { @page_message_control.build_dispatched_inferred_conditions_json(selection_index, has_tag_harness, has_tag_machine, has_tag_effort, has_tag_repo, has_tag_pwd, harness, machine_id, machine_name, resolved_model, selected_effort, workspace_repo, workspace_cwd) }
#export_name("projectCandidateWorkspacesJson")
pub fn page_message_control__project_candidate_workspaces_json(workspace_references : FixedArray[String], valid_repo_refs : FixedArray[String], repo_descriptions_json : String, directories_json : String, machine_id : String) -> String { @page_message_control.project_candidate_workspaces_json(workspace_references, valid_repo_refs, repo_descriptions_json, directories_json, machine_id) }
#export_name("planDocumentPatchBatchOrder")
pub fn page_message_control__plan_document_patch_batch_order(message_ids : FixedArray[String]) -> @page_message_control.PatchBatchOrderPlan { @page_message_control.plan_document_patch_batch_order(message_ids) }
#export_name("checkLockedPatchCandidate")
pub fn page_message_control__check_locked_patch_candidate(op_kind : String, candidate_version : Double, expected_version : Double, has_recalled_at : Bool, has_payload_bundle : Bool) -> @page_message_control.LockedPatchCandidateCheck { @page_message_control.check_locked_patch_candidate(op_kind, candidate_version, expected_version, has_recalled_at, has_payload_bundle) }
#export_name("planReactionMutationJson")
pub fn page_message_control__plan_reaction_mutation_json(reactions_json : String, emoji : String, reactor_label : String, principal_kind : String, principal_id : String, message_id : String, channel_id : String) -> @page_message_control.ReactionMutationPlan { @page_message_control.plan_reaction_mutation_json(reactions_json, emoji, reactor_label, principal_kind, principal_id, message_id, channel_id) }
#export_name("planAnnotationMutationJson")
pub fn page_message_control__plan_annotation_mutation_json(kind : String, action : String, principal_kind : String, annotations_json : String, annotation_id : String, expected_annotation_version : Double, doc_comment_namespace : String, existing_ns_reserved : Bool, incoming_ns_reserved : Bool) -> @page_message_control.AnnotationMutationPlan { @page_message_control.plan_annotation_mutation_json(kind, action, principal_kind, annotations_json, annotation_id, expected_annotation_version, doc_comment_namespace, existing_ns_reserved, incoming_ns_reserved) }
#export_name("planAttachmentMutationJson")
pub fn page_message_control__plan_attachment_mutation_json(action : String, attachments_json : String, remove_attachment_id : String, sealed_json : String, sealed_is_array : Bool) -> @page_message_control.AttachmentMutationPlan { @page_message_control.plan_attachment_mutation_json(action, attachments_json, remove_attachment_id, sealed_json, sealed_is_array) }
#export_name("decideQuestionnaireSettlement")
pub fn page_message_control__decide_questionnaire_settlement(has_candidate : Bool, has_asked_by : Bool, asked_by_instance_id : String, author_kind : String, author_id : String, already_settled : Bool, settlement_state : String, has_route : Bool) -> @page_message_control.QuestionnaireSettleDecision { @page_message_control.decide_questionnaire_settlement(has_candidate, has_asked_by, asked_by_instance_id, author_kind, author_id, already_settled, settlement_state, has_route) }
#export_name("planSenderSnapshotRepairs")
pub fn page_message_control__plan_sender_snapshot_repairs(principal_kind : String, message_ids : FixedArray[String]) -> @page_message_control.SenderRepairPlan { @page_message_control.plan_sender_snapshot_repairs(principal_kind, message_ids) }
#export_name("verifyLockedSenderRepairCandidatesJson")
pub fn page_message_control__verify_locked_sender_repair_candidates_json(repairs_json : String, rows_json : String, agent_id : String) -> Bool { @page_message_control.verify_locked_sender_repair_candidates_json(repairs_json, rows_json, agent_id) }
#export_name("planAcknowledgeSequence")
pub fn page_message_control__plan_acknowledge_sequence(has_sequence : Bool, requested_sequence : Double, has_message_id : Bool, message_found : Bool, message_sequence : Double, has_fresh_ink_update : Bool, committed_sequence : Double) -> @page_message_control.AcknowledgeSequencePlan { @page_message_control.plan_acknowledge_sequence(has_sequence, requested_sequence, has_message_id, message_found, message_sequence, has_fresh_ink_update, committed_sequence) }
#export_name("filterValidSha256Hashes")
pub fn page_message_control__filter_valid_sha256_hashes(hashes : FixedArray[String], cap : Int32) -> FixedArray[String] { @page_message_control.filter_valid_sha256_hashes(hashes, cap) }
#export_name("projectInlineMediaSizesJson")
pub fn page_message_control__project_inline_media_sizes_json(rows_json : String) -> String { @page_message_control.project_inline_media_sizes_json(rows_json) }
#export_name("validateAttachmentAuthorityRow")
pub fn page_message_control__validate_attachment_authority_row(source_channel_id : String?, source_mode : String?, object_key : String?, content_hash : String?, has_encoded_bytes : Bool, encoded_bytes : Double, is_inline_media : Bool, expected_inline_hash : String, has_mime_and_name : Bool, has_version : Bool, version : Double, channel_id : String, message_id : String, channel_metadata_json : String) -> @page_message_control.AttachmentAuthorityValidation { @page_message_control.validate_attachment_authority_row(source_channel_id, source_mode, object_key, content_hash, has_encoded_bytes, encoded_bytes, is_inline_media, expected_inline_hash, has_mime_and_name, has_version, version, channel_id, message_id, channel_metadata_json) }
#export_name("validateSearchCandidatesInput")
pub fn page_message_control__validate_search_candidates_input(principal_kind : String, limit : Double, max_limit : Int32, has_author_kind : Bool, author_kind : String) -> @page_message_control.SearchCandidatesValidation { @page_message_control.validate_search_candidates_input(principal_kind, limit, max_limit, has_author_kind, author_kind) }
#export_name("planMessageHistoryQuery")
pub fn page_message_control__plan_message_history_query(order : String, raw_limit : Double, max_history_page : Int32, has_before : Bool, before_time_valid : Bool, has_before_seq : Bool, has_after_seq : Bool, has_before_pos : Bool, has_after_pos : Bool, has_before_msg_id : Bool, has_after_msg_id : Bool, has_message_id : Bool, has_doc_endpoints : Bool, has_author_kind : Bool, author_kind : String, has_expand_folded_to : Bool, expand_folded_to : Double, positions_valid : Bool) -> @page_message_control.MessageHistoryQueryPlan { @page_message_control.plan_message_history_query(order, raw_limit, max_history_page, has_before, before_time_valid, has_before_seq, has_after_seq, has_before_pos, has_after_pos, has_before_msg_id, has_after_msg_id, has_message_id, has_doc_endpoints, has_author_kind, author_kind, has_expand_folded_to, expand_folded_to, positions_valid) }
#export_name("validateSetPageSummary")
pub fn page_message_control__validate_set_page_summary(summary : String, base_revision : Double) -> @page_message_control.PageSummaryValidation { @page_message_control.validate_set_page_summary(summary, base_revision) }
#export_name("validateRecordPageSummary")
pub fn page_message_control__validate_record_page_summary(summary : String, revision : Double, has_result : Bool, result_kind : String, result_text : String, allowed_kinds : FixedArray[String]) -> @page_message_control.PageSummaryValidation { @page_message_control.validate_record_page_summary(summary, revision, has_result, result_kind, result_text, allowed_kinds) }
#export_name("computeSummaryResultFromRevision")
pub fn page_message_control__compute_summary_result_from_revision(previous_revision : String?, revision : Double) -> Double { @page_message_control.compute_summary_result_from_revision(previous_revision, revision) }
#export_name("clampPageListLimit")
pub fn page_message_control__clamp_page_list_limit(raw_limit : Double, has_limit : Bool, default_val : Int32, min_val : Int32, max_val : Int32) -> Int32 { @page_message_control.clamp_page_list_limit(raw_limit, has_limit, default_val, min_val, max_val) }
#export_name("validateHumanRevisionAction")
pub fn page_message_control__validate_human_revision_action(principal_kind : String, human_error_code : String, revision : Double, trunc_first : Bool, invalid_msg : String) -> @page_message_control.PageRevisionValidation { @page_message_control.validate_human_revision_action(principal_kind, human_error_code, revision, trunc_first, invalid_msg) }
#export_name("filterPersonalRestrictedPagesJson")
pub fn page_message_control__filter_personal_restricted_pages_json(rows_json : String, cutoff_ms : Double, limit : Int32, max_depth : Int32, unnamed_title : String) -> String { @page_message_control.filter_personal_restricted_pages_json(rows_json, cutoff_ms, limit, max_depth, unnamed_title) }
#export_name("planBriefingChangesJson")
pub fn page_message_control__plan_briefing_changes_json(tree_json : String, spans_json : String, allowed_page_ids : FixedArray[String], has_allowed_filter : Bool, unnamed_title : String) -> String { @page_message_control.plan_briefing_changes_json(tree_json, spans_json, allowed_page_ids, has_allowed_filter, unnamed_title) }
#export_name("planDreamSnapshotSelectionJson")
pub fn page_message_control__plan_dream_snapshot_selection_json(tree_json : String, max_pages : Int32, max_depth : Int32) -> String { @page_message_control.plan_dream_snapshot_selection_json(tree_json, max_pages, max_depth) }
#export_name("collectSpentOneShotPrograms")
pub fn page_message_control__collect_spent_one_shot_programs(terminal_names : FixedArray[String], present_names : FixedArray[String]) -> FixedArray[String] { @page_message_control.collect_spent_one_shot_programs(terminal_names, present_names) }
#export_name("evaluatePullRequestPagePlan")
pub fn page_message_control__evaluate_pull_request_page_plan(pages_json : String, page_id : String, block_id : String?, max_depth : Int32) -> @page_message_control.PullRequestPagePlan { @page_message_control.evaluate_pull_request_page_plan(pages_json, page_id, block_id, max_depth) }
#export_name("resolveSharedReadAudience")
pub fn page_message_control__resolve_shared_read_audience(rows_json : String, page_id : String, member_page_ids : FixedArray[String], guest_page_ids : FixedArray[String], max_depth : Int32) -> @page_message_control.SharedReadAudiencePlan { @page_message_control.resolve_shared_read_audience(rows_json, page_id, member_page_ids, guest_page_ids, max_depth) }
#export_name("decideResolveByPublicId")
pub fn page_message_control__decide_resolve_by_public_id(rows_json : String, target_id : String, route_public_id : String, is_member_reader : Bool, guest_page_ids : FixedArray[String], max_depth : Int32) -> @page_message_control.ResolvePublicIdDecision { @page_message_control.decide_resolve_by_public_id(rows_json, target_id, route_public_id, is_member_reader, guest_page_ids, max_depth) }
#export_name("projectPageSharingJson")
pub fn page_message_control__project_page_sharing_json(tree_json : String, page_id : String, people_json : String, guests_json : String, max_depth : Int32, unnamed_title : String) -> String? { @page_message_control.project_page_sharing_json(tree_json, page_id, people_json, guests_json, max_depth, unnamed_title) }
#export_name("validateGuestEmailsBatch")
pub fn page_message_control__validate_guest_emails_batch(raw_emails : FixedArray[String], is_array : Bool, max_per_request : Int32) -> @page_message_control.GuestEmailBatchValidation { @page_message_control.validate_guest_emails_batch(raw_emails, is_array, max_per_request) }
#export_name("isValidPageLinkSource")
pub fn page_message_control__is_valid_page_link_source(source : String) -> Bool { @page_message_control.is_valid_page_link_source(source) }
#export_name("filterLinkReferenceIds")
pub fn page_message_control__filter_link_reference_ids(page_ids : FixedArray[String], short_page_ids : FixedArray[String]) -> @page_message_control.LinkReferenceFilterResult { @page_message_control.filter_link_reference_ids(page_ids, short_page_ids) }
#export_name("mergeUniqueCappedIds")
pub fn page_message_control__merge_unique_capped_ids(first : FixedArray[String], second : FixedArray[String], cap : Int32) -> FixedArray[String] { @page_message_control.merge_unique_capped_ids(first, second, cap) }
#export_name("validatePageLinksQuery")
pub fn page_message_control__validate_page_links_query(has_page_id : Bool, has_conversation_id : Bool) -> @page_message_control.PageLinksQueryValidation { @page_message_control.validate_page_links_query(has_page_id, has_conversation_id) }
#export_name("planCommentUpdateGuard")
pub fn page_message_control__plan_comment_update_guard(has_status : Bool, principal_kind : String, has_run_proof : Bool) -> @page_message_control.CommentUpdateGuardPlan { @page_message_control.plan_comment_update_guard(has_status, principal_kind, has_run_proof) }
#export_name("projectPublicHistoryRevisionsJson")
pub fn page_message_control__project_public_history_revisions_json(head_revision : Double, rows_json : String) -> String { @page_message_control.project_public_history_revisions_json(head_revision, rows_json) }
#export_name("assembleAgentsOnPagesJson")
pub fn page_message_control__assemble_agents_on_pages_json(rows_json : String, open_discussions_json : String, readable_ids : FixedArray[String], presence_json : String) -> String { @page_message_control.assemble_agents_on_pages_json(rows_json, open_discussions_json, readable_ids, presence_json) }
#export_name("planConversationPages")
pub fn page_message_control__plan_conversation_pages(accessible_page_ids : FixedArray[String], link_page_ids : FixedArray[String], link_sources : FixedArray[String], max_pages : Int32) -> @page_message_control.ConversationPagesPlan { @page_message_control.plan_conversation_pages(accessible_page_ids, link_page_ids, link_sources, max_pages) }
#export_name("checkBracketedEditWindowMatch")
pub fn page_message_control__check_bracketed_edit_window_match(prev_revision : Double, prev_ids : FixedArray[String], next_revision : Double, next_ids : FixedArray[String]) -> Bool { @page_message_control.check_bracketed_edit_window_match(prev_revision, prev_ids, next_revision, next_ids) }
#export_name("planOpenBundlePrefetch")
pub fn page_message_control__plan_open_bundle_prefetch(edited_ids : FixedArray[String], accessible_tree_ids : FixedArray[String], prefetched_row_page_ids : FixedArray[String], max_edit_revisions : Int32) -> @page_message_control.OpenBundlePrefetchPlan { @page_message_control.plan_open_bundle_prefetch(edited_ids, accessible_tree_ids, prefetched_row_page_ids, max_edit_revisions) }
#export_name("validateHumanReadActor")
pub fn page_message_control__validate_human_read_actor(principal_id : String, principal_label : String?, role : String?, channel_authorized : Bool) -> @page_message_control.HumanReadActorPlan { @page_message_control.validate_human_read_actor(principal_id, principal_label, role, channel_authorized) }
#export_name("decidePageAccessQuery")
pub fn page_message_control__decide_page_access_query(principal_kind : String, has_run_proof : Bool, write : Bool) -> @page_message_control.PageAccessQueryPlan { @page_message_control.decide_page_access_query(principal_kind, has_run_proof, write) }
#export_name("validatePageSearchQuery")
pub fn page_message_control__validate_page_search_query(raw : String) -> String? { @page_message_control.validate_page_search_query(raw) }
#export_name("mergeSearchCandidatesJson")
pub fn page_message_control__merge_search_candidates_json(sql_rows_json : String, extra_rows_json : String, limit : Int32) -> String { @page_message_control.merge_search_candidates_json(sql_rows_json, extra_rows_json, limit) }
#export_name("filterNornTaggedBlockBodiesJson")
pub fn page_message_control__filter_norn_tagged_block_bodies_json(sql_rows_json : String, extra_bodies_json : String, keyword : String) -> String { @page_message_control.filter_norn_tagged_block_bodies_json(sql_rows_json, extra_bodies_json, keyword) }
#export_name("validatePageCreateAccess")
pub fn page_message_control__validate_page_create_access(access_mode : String, has_parent : Bool, actor_role : String, root_count : Int32) -> @page_message_control.PageDocumentValidation { @page_message_control.validate_page_create_access(access_mode, has_parent, actor_role, root_count) }
#export_name("planCommitEdit")
pub fn page_message_control__plan_commit_edit(conversation_ids : FixedArray[String], block_ids : FixedArray[String], base_revision : Double, head_revision : Double, kind : String, is_agent : Bool, agent_suggest_only : Bool) -> @page_message_control.CommitEditPlan { @page_message_control.plan_commit_edit(conversation_ids, block_ids, base_revision, head_revision, kind, is_agent, agent_suggest_only) }
#export_name("planCommitStorageMode")
pub fn page_message_control__plan_commit_storage_mode(is_suggestion : Bool, blocks_enabled : Bool, current_storage_mode : String, head_check_ok : Bool, head_check_reason : String, next_check_ok : Bool, next_check_reason : String, mirror_revisions : Bool) -> @page_message_control.CommitStorageModePlan { @page_message_control.plan_commit_storage_mode(is_suggestion, blocks_enabled, current_storage_mode, head_check_ok, head_check_reason, next_check_ok, next_check_reason, mirror_revisions) }
#export_name("planCommitEditTrailEntriesJson")
pub fn page_message_control__plan_commit_edit_trail_entries_json(space_id : String, page_id : String, conversation_ids : FixedArray[String], blocks : FixedArray[String], actor_kind : String, actor_id : String, actor_name : String, revision : Double, base_revision : Double, now : String) -> String { @page_message_control.plan_commit_edit_trail_entries_json(space_id, page_id, conversation_ids, blocks, actor_kind, actor_id, actor_name, revision, base_revision, now) }
#export_name("planPromoteRevision")
pub fn page_message_control__plan_promote_revision(is_agent : Bool, agent_suggest_only : Bool, has_source : Bool, source_kind : String, storage_mode : String) -> @page_message_control.PromotePolicyPlan { @page_message_control.plan_promote_revision(is_agent, agent_suggest_only, has_source, source_kind, storage_mode) }
#export_name("collectBlameNamedRevisions")
pub fn page_message_control__collect_blame_named_revisions(runs : FixedArray[Double]) -> FixedArray[String] { @page_message_control.collect_blame_named_revisions(runs) }
#export_name("collectBlameConversationIds")
pub fn page_message_control__collect_blame_conversation_ids(revisions_conv_ids_json : String, max_conversations : Int32) -> FixedArray[String] { @page_message_control.collect_blame_conversation_ids(revisions_conv_ids_json, max_conversations) }
#export_name("validatePageUpdateInput")
pub fn page_message_control__validate_page_update_input(has_before : Bool, has_after : Bool, has_parent : Bool, parent_is_null : Bool, has_access_mode : Bool, has_access_list : Bool, access_list_len : Int32, actor_role : String, effective_access_mode : String) -> @page_message_control.PageUpdateValidation { @page_message_control.validate_page_update_input(has_before, has_after, has_parent, parent_is_null, has_access_mode, has_access_list, access_list_len, actor_role, effective_access_mode) }
#export_name("checkPageMoveCycle")
pub fn page_message_control__check_page_move_cycle(ancestor_ids : FixedArray[String], page_id : String, max_depth : Int32) -> @page_message_control.PageDocumentValidation { @page_message_control.check_page_move_cycle(ancestor_ids, page_id, max_depth) }
#export_name("planPagePublishTransition")
pub fn page_message_control__plan_page_publish_transition(gate_status : Int32, row_exists : Bool, currently_published : Bool, current_public_history : Bool, has_current_public_slug : Bool, has_requested_published : Bool, requested_published : Bool, has_requested_public_history : Bool, requested_public_history : Bool, has_slug_update : Bool) -> @page_message_control.PagePublishPlan { @page_message_control.plan_page_publish_transition(gate_status, row_exists, currently_published, current_public_history, has_current_public_slug, has_requested_published, requested_published, has_requested_public_history, requested_public_history, has_slug_update) }
#export_name("isPresentationQuotaOutageCode")
pub fn page_message_control__is_presentation_quota_outage_code(code : String) -> Bool { @page_message_control.is_presentation_quota_outage_code(code) }
#export_name("parseRuntimeInstanceCursor")
pub fn page_message_control__parse_runtime_instance_cursor(raw : String?, is_string : Bool) -> @page_message_control.RuntimeCursorResult { @page_message_control.parse_runtime_instance_cursor(raw, is_string) }
#export_name("classifyStopReceiptPhase")
pub fn page_message_control__classify_stop_receipt_phase(status : String, run_metadata_json : String) -> String { @page_message_control.classify_stop_receipt_phase(status, run_metadata_json) }
#export_name("isTypedRegistrationRejectionCode")
pub fn page_message_control__is_typed_registration_rejection_code(code : String) -> Bool { @page_message_control.is_typed_registration_rejection_code(code) }
#export_name("isDiagnosticOpaqueCode")
pub fn page_message_control__is_diagnostic_opaque_code(code : String) -> Bool { @page_message_control.is_diagnostic_opaque_code(code) }
#export_name("isValidRebornState")
pub fn page_message_control__is_valid_reborn_state(state : String) -> Bool { @page_message_control.is_valid_reborn_state(state) }
#export_name("isValidRuntimeMutateKind")
pub fn page_message_control__is_valid_runtime_mutate_kind(kind : String) -> Bool { @page_message_control.is_valid_runtime_mutate_kind(kind) }
#export_name("resolveMutateRouteTargets")
pub fn page_message_control__resolve_mutate_route_targets(kind : String) -> @page_message_control.MutateRouteTargets { @page_message_control.resolve_mutate_route_targets(kind) }
#export_name("evaluateIdleSleepTransition")
pub fn page_message_control__evaluate_idle_sleep_transition(resting : Bool, run_status : String, resumable : Bool, has_stop_request : Bool, has_previous_idle_sleep : Bool) -> @page_message_control.IdleSleepDecision { @page_message_control.evaluate_idle_sleep_transition(resting, run_status, resumable, has_stop_request, has_previous_idle_sleep) }
#export_name("validateRecordRoutingRejectionsInput")
pub fn page_message_control__validate_record_routing_rejections_input(command_prefix : String, is_array : Bool, count : Int32) -> @page_message_control.RuntimeSimpleValidation { @page_message_control.validate_record_routing_rejections_input(command_prefix, is_array, count) }
#export_name("validateRoutingRejectionItem")
pub fn page_message_control__validate_routing_rejection_item(code : String, known_codes : FixedArray[String], source_mention : String) -> @page_message_control.RuntimeSimpleValidation { @page_message_control.validate_routing_rejection_item(code, known_codes, source_mention) }
#export_name("validatePresentationWriteInput")
pub fn page_message_control__validate_presentation_write_input(at_valid : Bool, has_status : Bool, is_live_status : Bool, has_expected_version : Bool, has_run_id : Bool, has_presence_seq : Bool) -> @page_message_control.RuntimeSimpleValidation { @page_message_control.validate_presentation_write_input(at_valid, has_status, is_live_status, has_expected_version, has_run_id, has_presence_seq) }
#export_name("decidePresentationReconcile")
pub fn page_message_control__decide_presentation_reconcile(exact_xmin : Bool, superseded_or_applied : Bool, rolled_back : Bool) -> @page_message_control.PresentationReconcilePlan { @page_message_control.decide_presentation_reconcile(exact_xmin, superseded_or_applied, rolled_back) }
#export_name("planHandoffFence")
pub fn page_message_control__plan_handoff_fence(has_deletion : Bool, has_existing_handoff : Bool, same_source_and_successor : Bool) -> @page_message_control.RuntimeSimpleValidation { @page_message_control.plan_handoff_fence(has_deletion, has_existing_handoff, same_source_and_successor) }
#export_name("planInstanceTransition")
pub fn page_message_control__plan_instance_transition(version_matches : Bool, expected_run_matches : Bool, has_expected_run_id : Bool, expected_run_is_string : Bool, has_delete_phase : Bool, delete_phase : String, has_delete_control_id : Bool, delete_control_id_is_string : Bool, has_terminal : Bool, terminal : Bool, target_status : String, current_status : String, target_is_live : Bool, current_is_live : Bool, run_is_active : Bool, has_deletion : Bool, deletion_matches_commit : Bool) -> @page_message_control.InstanceTransitionPlan { @page_message_control.plan_instance_transition(version_matches, expected_run_matches, has_expected_run_id, expected_run_is_string, has_delete_phase, delete_phase, has_delete_control_id, delete_control_id_is_string, has_terminal, terminal, target_status, current_status, target_is_live, current_is_live, run_is_active, has_deletion, deletion_matches_commit) }
#export_name("planConnectInstance")
pub fn page_message_control__plan_connect_instance(same_channel : Bool, run_status : String, valid_instance_status : Bool, has_launch_id : Bool, launch_state : String) -> @page_message_control.ConnectInstancePlan { @page_message_control.plan_connect_instance(same_channel, run_status, valid_instance_status, has_launch_id, launch_state) }
#export_name("validateDiagnosticsInput")
pub fn page_message_control__validate_diagnostics_input(has_channel_id : Bool, has_run_id : Bool, limit : Double, has_source_message_ids : Bool, source_message_ids_is_array : Bool, source_message_ids_len : Int32) -> @page_message_control.RuntimeSimpleValidation { @page_message_control.validate_diagnostics_input(has_channel_id, has_run_id, limit, has_source_message_ids, source_message_ids_is_array, source_message_ids_len) }
#export_name("sanitizeDiagnosticsPageJson")
pub fn page_message_control__sanitize_diagnostics_page_json(page_json : String, run_id : String?) -> String { @page_message_control.sanitize_diagnostics_page_json(page_json, run_id) }
#export_name("planAgentLaunchUpdate")
pub fn page_message_control__plan_agent_launch_update(current_state : String, target_state : String, has_admitted_at : Bool, has_spawned_at : Bool, retryable : Bool, has_run_id : Bool) -> @page_message_control.AgentLaunchUpdatePlan { @page_message_control.plan_agent_launch_update(current_state, target_state, has_admitted_at, has_spawned_at, retryable, has_run_id) }
#export_name("isAgentLaunchRetryEligible")
pub fn page_message_control__is_agent_launch_retry_eligible(state : String, retryable : Bool, run_status : String, error_stage : String) -> Bool { @page_message_control.is_agent_launch_retry_eligible(state, retryable, run_status, error_stage) }
#export_name("evaluateRebornTargetSelection")
pub fn page_message_control__evaluate_reborn_target_selection(authorized : Bool, target_count : Int32, has_deletion : Bool) -> @page_message_control.RebornTargetDecision { @page_message_control.evaluate_reborn_target_selection(authorized, target_count, has_deletion) }
#export_name("projectBirthplaceFromRowJson")
pub fn page_message_control__project_birthplace_from_row_json(row_json : String) -> String? { @page_message_control.project_birthplace_from_row_json(row_json) }
#export_name("resolveEffectiveBirthplaceInstanceId")
pub fn page_message_control__resolve_effective_birthplace_instance_id(channel_id : String, instance_id : String?, has_ordinal : Bool, ordinal : Double) -> String? { @page_message_control.resolve_effective_birthplace_instance_id(channel_id, instance_id, has_ordinal, ordinal) }
#export_name("projectKillTargetsPageJson")
pub fn page_message_control__project_kill_targets_page_json(rows_json : String, limit : Int32, include_handoff_fields : Bool) -> String { @page_message_control.project_kill_targets_page_json(rows_json, limit, include_handoff_fields) }
#export_name("projectPostgresRunJson")
pub fn page_message_control__project_postgres_run_json(row_json : String) -> String { @page_message_control.project_postgres_run_json(row_json) }
#export_name("projectSerializedInstanceJson")
pub fn page_message_control__project_serialized_instance_json(row_json : String) -> String { @page_message_control.project_serialized_instance_json(row_json) }
#export_name("projectAgentStopJson")
pub fn page_message_control__project_agent_stop_json(row_json : String, target_harness : String?) -> String? { @page_message_control.project_agent_stop_json(row_json, target_harness) }
#export_name("validateTargetModelName")
pub fn page_message_control__validate_target_model_name(model : String?) -> String? { @page_message_control.validate_target_model_name(model) }
#export_name("checkPredecessorTerminalAndHandoff")
pub fn page_message_control__check_predecessor_terminal_and_handoff(prev_meta_json : String, source_kind : String, source_run_id : String, source_instance_id : String, source_message_id : String, target_instance_id : String) -> String { @page_message_control.check_predecessor_terminal_and_handoff(prev_meta_json, source_kind, source_run_id, source_instance_id, source_message_id, target_instance_id) }
