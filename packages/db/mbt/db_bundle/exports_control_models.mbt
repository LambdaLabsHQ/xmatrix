#export_name("validateBlockBoundedText")
pub fn control_models__validate_block_bounded_text(value : String, max_len : Int32) -> String? { @control_models.validate_block_bounded_text(value, max_len) }
#export_name("normalizeBlockRole")
pub fn control_models__normalize_block_role(has_role : Bool, role : String?, container_kind : String) -> String? { @control_models.normalize_block_role(has_role, role, container_kind) }
#export_name("normalizeBlockContainerKind")
pub fn control_models__normalize_block_container_kind(value : String?) -> String { @control_models.normalize_block_container_kind(value) }
#export_name("normalizeUnifiedBlockKind")
pub fn control_models__normalize_unified_block_kind(value : String?, container_kind : String) -> String { @control_models.normalize_unified_block_kind(value, container_kind) }
#export_name("normalizeBlockAuthorKind")
pub fn control_models__normalize_block_author_kind(value : String?) -> String { @control_models.normalize_block_author_kind(value) }
#export_name("normalizeBlockHeadingSlug")
pub fn control_models__normalize_block_heading_slug(value : String?) -> String? { @control_models.normalize_block_heading_slug(value) }
#export_name("extractBlockBodyText")
pub fn control_models__extract_block_body_text(head_revision_body : String?, preview_body : String?, preview_body_preview : String?) -> String { @control_models.extract_block_body_text(head_revision_body, preview_body, preview_body_preview) }
#export_name("decideBlockActorRef")
pub fn control_models__decide_block_actor_ref(principal_kind : String, principal_id : String?, principal_label : String?) -> @control_models.BlockActorDecision { @control_models.decide_block_actor_ref(principal_kind, principal_id, principal_label) }
#export_name("clampBlockQueryLimit")
pub fn control_models__clamp_block_query_limit(has_limit : Bool, limit : Double, default_limit : Int32, max_limit : Int32) -> Int32 { @control_models.clamp_block_query_limit(has_limit, limit, default_limit, max_limit) }
#export_name("parseBlockSearchTerms")
pub fn control_models__parse_block_search_terms(query : String, max_terms : Int32) -> FixedArray[String] { @control_models.parse_block_search_terms(query, max_terms) }
#export_name("filterBlockSearchIndices")
pub fn control_models__filter_block_search_indices(bodies : FixedArray[String], terms : FixedArray[String], limit : Int32) -> FixedArray[Int32] { @control_models.filter_block_search_indices(bodies, terms, limit) }
#export_name("evaluateTransferExposureWidening")
pub fn control_models__evaluate_transfer_exposure_widening(from_level : String, from_kind : String, to_level : String, to_kind : String, to_published : Bool, to_has_guests : Bool, from_grantees : FixedArray[String], to_grantees : FixedArray[String]) -> @control_models.ExposureWideningResult { @control_models.evaluate_transfer_exposure_widening(from_level, from_kind, to_level, to_kind, to_published, to_has_guests, from_grantees, to_grantees) }
#export_name("classifyPageExposureProfile")
pub fn control_models__classify_page_exposure_profile(is_open : Bool, is_published : Bool, has_nearest_restricted : Bool, grant_keys : FixedArray[String], guest_emails : FixedArray[String]) -> @control_models.ExposureProfileResult { @control_models.classify_page_exposure_profile(is_open, is_published, has_nearest_restricted, grant_keys, guest_emails) }
#export_name("resolvePageRestrictionChain")
pub fn control_models__resolve_page_restriction_chain(page_ids : FixedArray[String], parent_page_ids : FixedArray[String], access_modes : FixedArray[String], target_page_id : String) -> @control_models.PageRestrictionChainResult { @control_models.resolve_page_restriction_chain(page_ids, parent_page_ids, access_modes, target_page_id) }
#export_name("decidePlaceBlockPolicy")
pub fn control_models__decide_place_block_policy(home_can_read : Bool, target_can_read : Bool, target_can_write : Bool, is_same_as_home : Bool, already_active : Bool, active_count : Int32, max_cross_placements : Int32) -> @control_models.ControlGateResult { @control_models.decide_place_block_policy(home_can_read, target_can_read, target_can_write, is_same_as_home, already_active, active_count, max_cross_placements) }
#export_name("decideTransferHomeAccess")
pub fn control_models__decide_transfer_home_access(old_can_read : Bool, old_can_write : Bool, new_can_read : Bool, new_can_write : Bool, is_same_container : Bool) -> @control_models.TransferAccessDecision { @control_models.decide_transfer_home_access(old_can_read, old_can_write, new_can_read, new_can_write, is_same_container) }
#export_name("decideTransferHomeWideningAndCap")
pub fn control_models__decide_transfer_home_widening_and_cap(widens : Bool, reason : String?, from_level : String, to_level : String, old_is_admin : Bool, confirmed : Bool, keep_in_old_home : Bool, active_count : Int32, old_has_row : Bool, max_cross_placements : Int32) -> @control_models.ControlGateResult { @control_models.decide_transfer_home_widening_and_cap(widens, reason, from_level, to_level, old_is_admin, confirmed, keep_in_old_home, active_count, old_has_row, max_cross_placements) }
#export_name("decideEditBlockContentPolicy")
pub fn control_models__decide_edit_block_content_policy(view_can_read : Bool, home_can_read : Bool, is_home_container : Bool, is_placed_in_view : Bool, home_can_write : Bool, home_container_id : String, home_container_kind : String, block_kind : String, author_kind : String, author_id : String, actor_kind : String, actor_id : String, has_expected_version : Bool, expected_version : Double, current_version : Double, principal_kind : String, agent_suggest_only : Bool) -> @control_models.EditBlockPolicyDecision { @control_models.decide_edit_block_content_policy(view_can_read, home_can_read, is_home_container, is_placed_in_view, home_can_write, home_container_id, home_container_kind, block_kind, author_kind, author_id, actor_kind, actor_id, has_expected_version, expected_version, current_version, principal_kind, agent_suggest_only) }
#export_name("decideContainerPosition")
pub fn control_models__decide_container_position(after_block_id : String?, under_block_id : String?, local_sequence : Double, max_pos : String?, tail_pos : String, target_found : Bool, target_pos : String?, target_parent_id : String?, target_block_id_row : String?, between_pos : String?) -> @control_models.ContainerPositionDecision { @control_models.decide_container_position(after_block_id, under_block_id, local_sequence, max_pos, tail_pos, target_found, target_pos, target_parent_id, target_block_id_row, between_pos) }
#export_name("intersectUserIds")
pub fn control_models__intersect_user_ids(left : FixedArray[String], right : FixedArray[String]) -> FixedArray[String] { @control_models.intersect_user_ids(left, right) }
#export_name("projectPlacementRowJson")
pub fn control_models__project_placement_row_json(row_json : String, placed_at_iso : String, updated_at_iso : String, removed_at_iso : String?) -> String { @control_models.project_placement_row_json(row_json, placed_at_iso, updated_at_iso, removed_at_iso) }
#export_name("projectEventRowJson")
pub fn control_models__project_event_row_json(row_json : String, occurred_at_iso : String) -> String { @control_models.project_event_row_json(row_json, occurred_at_iso) }
#export_name("projectAuthorizedBlocksJson")
pub fn control_models__project_authorized_blocks_json(rows_json : String, container_can_write : Bool, home_access_json : String, principal_kind : String, principal_id : String?) -> String { @control_models.project_authorized_blocks_json(rows_json, container_can_write, home_access_json, principal_kind, principal_id) }
#export_name("utf8PrefixUpperBound")
pub fn control_models__utf8_prefix_upper_bound(prefix : String) -> String? { @control_models.utf8_prefix_upper_bound(prefix) }
#export_name("isFullSha256Hex")
pub fn control_models__is_full_sha256_hex(value : String) -> Bool { @control_models.is_full_sha256_hex(value) }
#export_name("isHostDerivedMachineId")
pub fn control_models__is_host_derived_machine_id(machine_id : String) -> Bool { @control_models.is_host_derived_machine_id(machine_id) }
#export_name("classifyMachineAction")
pub fn control_models__classify_machine_action(action : String, machine_id : String) -> @control_models.MachineActionFlags { @control_models.classify_machine_action(action, machine_id) }
#export_name("isValidMachineCommandType")
pub fn control_models__is_valid_machine_command_type(command_type : String) -> Bool { @control_models.is_valid_machine_command_type(command_type) }
#export_name("validateMachinePrincipal")
pub fn control_models__validate_machine_principal(action : String, owner_user_id : String, machine_id : String, principal_kind : String?, principal_id : String?, principal_owner_user_id : String?, principal_machine_id : String?, principal_host_id : String?) -> @control_models.ControlGateResult { @control_models.validate_machine_principal(action, owner_user_id, machine_id, principal_kind, principal_id, principal_owner_user_id, principal_machine_id, principal_host_id) }
#export_name("shouldStoreMachineReplay")
pub fn control_models__should_store_machine_replay(replayable_is_false : Bool, action : String, event_type : String?, snapshot_complete_is_true : Bool) -> Bool { @control_models.should_store_machine_replay(replayable_is_false, action, event_type, snapshot_complete_is_true) }
#export_name("decideInlineLeaseTarget")
pub fn control_models__decide_inline_lease_target(action : String, has_inline_claim : Bool, has_requested_epoch : Bool, requested_epoch : Double, has_requested_lease_ms : Bool, requested_lease_ms : Int32, has_current : Bool, current_status : String?, current_epoch : Double, capabilities : FixedArray[String]) -> @control_models.InlineLeaseDecision { @control_models.decide_inline_lease_target(action, has_inline_claim, has_requested_epoch, requested_epoch, has_requested_lease_ms, requested_lease_ms, has_current, current_status, current_epoch, capabilities) }
#export_name("decideMachinePreCommitGuard")
pub fn control_models__decide_machine_pre_commit_guard(action : String, has_current : Bool, current_owner_id : String?, current_machine_id : String?, current_hostname : String?, current_status : String?, current_epoch : Double, owner_user_id : String, machine_id : String, observed_host_id : String, host_derived : Bool, has_input_epoch : Bool, input_epoch : Double, has_existing_enrollment : Bool, enrollment_daemon_id : String?, enrollment_owner_id : String?, enrollment_action : String?, daemon_id : String, activation_phase : String?) -> @control_models.PreCommitDaemonDecision { @control_models.decide_machine_pre_commit_guard(action, has_current, current_owner_id, current_machine_id, current_hostname, current_status, current_epoch, owner_user_id, machine_id, observed_host_id, host_derived, has_input_epoch, input_epoch, has_existing_enrollment, enrollment_daemon_id, enrollment_owner_id, enrollment_action, daemon_id, activation_phase) }
#export_name("activationMayClaimEpoch")
pub fn control_models__activation_may_claim_epoch(has_row : Bool, phase : String?, provisional_epoch : Double, connection_epoch : Double) -> Bool { @control_models.activation_may_claim_epoch(has_row, phase, provisional_epoch, connection_epoch) }
#export_name("decideActivationBegin")
pub fn control_models__decide_activation_begin(artifact_sha256 : String, nonce_len : Int32, has_existing : Bool, existing_tx_id : String?, existing_nonce_digest : String?, existing_artifact : String?, existing_source_epoch : Double, existing_phase : String?, tx_id : String, nonce_digest : String, source_epoch : Double, daemon_epoch : Double, rollback : Bool) -> @control_models.ActivationBeginDecision { @control_models.decide_activation_begin(artifact_sha256, nonce_len, has_existing, existing_tx_id, existing_nonce_digest, existing_artifact, existing_source_epoch, existing_phase, tx_id, nonce_digest, source_epoch, daemon_epoch, rollback) }
#export_name("decideActivationPrepare")
pub fn control_models__decide_activation_prepare(row_json : String, payload_json : String, connection_epoch : Double, max_limit : Int32) -> @control_models.ActivationPrepareDecision { @control_models.decide_activation_prepare(row_json, payload_json, connection_epoch, max_limit) }
#export_name("verifyActivationDbEvidence")
pub fn control_models__verify_activation_db_evidence(adopted_run_ids : FixedArray[String], terminal_run_ids : FixedArray[String], routes_json : String, runs_json : String, evidence_json : String) -> @control_models.ControlGateResult { @control_models.verify_activation_db_evidence(adopted_run_ids, terminal_run_ids, routes_json, runs_json, evidence_json) }
#export_name("decideActivationAdvance")
pub fn control_models__decide_activation_advance(row_json : String, payload_json : String, connection_epoch : Double) -> @control_models.ActivationAdvanceDecision { @control_models.decide_activation_advance(row_json, payload_json, connection_epoch) }
#export_name("prepareDaemonCommitPlan")
pub fn control_models__prepare_daemon_commit_plan(action : String, has_current : Bool, current_status : String?, has_capabilities : Bool, observed_hostname : String?, display_name : String?) -> @control_models.DaemonCommitPlan { @control_models.prepare_daemon_commit_plan(action, has_current, current_status, has_capabilities, observed_hostname, display_name) }
#export_name("requiredHarnessCapabilities")
pub fn control_models__required_harness_capabilities(preset_id : String, action : String, is_login_action : Bool, is_quota_access_action : Bool) -> FixedArray[@control_models.HarnessCapabilityCheck] { @control_models.required_harness_capabilities(preset_id, action, is_login_action, is_quota_access_action) }
#export_name("validateIssueSleepOrRecoverPayload")
pub fn control_models__validate_issue_sleep_or_recover_payload(command_type : String, payload_json : String) -> @control_models.ControlGateResult { @control_models.validate_issue_sleep_or_recover_payload(command_type, payload_json) }
#export_name("evaluateMachineLeaseFence")
pub fn control_models__evaluate_machine_lease_fence(action : String, fence : String, connection_epoch : Double, lease_daemon_epoch_matches : Bool, lease_owner : String, lease_generation : Double, entity_version : Double, cmd_status : String, cmd_lease_owner : String?, cmd_lease_gen : Double, cmd_version : Double, cmd_lease_live : Bool, cmd_type : String, lease_until_ms : Double, updated_at_ms : Double, created_at_ms : Double, observed_at_ms : Double, skew_ms : Double) -> @control_models.LeaseFenceResult { @control_models.evaluate_machine_lease_fence(action, fence, connection_epoch, lease_daemon_epoch_matches, lease_owner, lease_generation, entity_version, cmd_status, cmd_lease_owner, cmd_lease_gen, cmd_version, cmd_lease_live, cmd_type, lease_until_ms, updated_at_ms, created_at_ms, observed_at_ms, skew_ms) }
#export_name("validateRenewExpectedJson")
pub fn control_models__validate_renew_expected_json(expected_json : String, issued_json : String) -> @control_models.ControlGateResult { @control_models.validate_renew_expected_json(expected_json, issued_json) }
#export_name("validateExactCommandResultJson")
pub fn control_models__validate_exact_command_result_json(command_type : String, issued_json : String, event_type : String, payload_json : String, control_id : String, phase : String, allowed_keys : FixedArray[String], parsed_message : String?) -> @control_models.ExactResultCheck { @control_models.validate_exact_command_result_json(command_type, issued_json, event_type, payload_json, control_id, phase, allowed_keys, parsed_message) }
#export_name("validateCommandStatusMatchJson")
pub fn control_models__validate_command_status_match_json(row_command_type : String, expected_command_type : String, payload_json : String, expected_json : String) -> Bool { @control_models.validate_command_status_match_json(row_command_type, expected_command_type, payload_json, expected_json) }
#export_name("normalizeTextTaskTargets")
pub fn control_models__normalize_text_task_targets(owner_ids : FixedArray[String], machine_ids : FixedArray[String], max_targets : Int32) -> @control_models.TextTaskTargetBatch { @control_models.normalize_text_task_targets(owner_ids, machine_ids, max_targets) }
#export_name("deduplicateResourceHistoryBuckets")
pub fn control_models__deduplicate_resource_history_buckets(observed_ms : FixedArray[Double]) -> @control_models.ResourceHistoryBucketResult { @control_models.deduplicate_resource_history_buckets(observed_ms) }
#export_name("projectActivationReceiptJson")
pub fn control_models__project_activation_receipt_json(row_json : String, explicit_receipt_id : String?) -> String { @control_models.project_activation_receipt_json(row_json, explicit_receipt_id) }
#export_name("mergeDaemonCommitMetadataJson")
pub fn control_models__merge_daemon_commit_metadata_json(updates_metadata : Bool, input_metadata_json : String?, existing_metadata_json : String?, parsed_input_harnesses_json : String?, parsed_existing_harnesses_json : String?, input_harnesses_captured_ms : Double, existing_harnesses_captured_ms : Double) -> String { @control_models.merge_daemon_commit_metadata_json(updates_metadata, input_metadata_json, existing_metadata_json, parsed_input_harnesses_json, parsed_existing_harnesses_json, input_harnesses_captured_ms, existing_harnesses_captured_ms) }
#export_name("projectDaemonRowJson")
pub fn control_models__project_daemon_row_json(row_json : String, created_at_iso : String, updated_at_iso : String, unanswered_since_iso : String?, codex_voice_failed_at_iso : String?) -> String { @control_models.project_daemon_row_json(row_json, created_at_iso, updated_at_iso, unanswered_since_iso, codex_voice_failed_at_iso) }
#export_name("buildUnansweredSpawnReportsJson")
pub fn control_models__build_unanswered_spawn_reports_json(rows_json : String, owner_user_id : String, owner_email : String, machine_id : String, host_id : String, connection_epoch : Double, spawn_detail : String) -> @control_models.UnansweredSpawnReportsResult { @control_models.build_unanswered_spawn_reports_json(rows_json, owner_user_id, owner_email, machine_id, host_id, connection_epoch, spawn_detail) }
#export_name("planMachineSnapshotRoutes")
pub fn control_models__plan_machine_snapshot_routes(runs_json : String, received_ms : Double, has_captured_ms : Bool, captured_ms : Double, window_ms : Double) -> @control_models.SnapshotRoutesPlan { @control_models.plan_machine_snapshot_routes(runs_json, received_ms, has_captured_ms, captured_ms, window_ms) }
#export_name("validateMachineStatusBatchIds")
pub fn control_models__validate_machine_status_batch_ids(control_ids : FixedArray[String], max_batch : Int32) -> @control_models.ControlGateResult { @control_models.validate_machine_status_batch_ids(control_ids, max_batch) }
#export_name("validateMachineIssueBatchUniqueness")
pub fn control_models__validate_machine_issue_batch_uniqueness(control_ids : FixedArray[String], run_ids : FixedArray[String], max_batch : Int32) -> @control_models.ControlGateResult { @control_models.validate_machine_issue_batch_uniqueness(control_ids, run_ids, max_batch) }
#export_name("validateSpacePageLimit")
pub fn control_models__validate_space_page_limit(has_value : Bool, value : Double, max_page : Int32) -> @control_models.SpacePageLimitResult { @control_models.validate_space_page_limit(has_value, value, max_page) }
#export_name("validateSpaceExpectedVersion")
pub fn control_models__validate_space_expected_version(has_value : Bool, value : Double, minimum : Int32) -> @control_models.ControlGateResult { @control_models.validate_space_expected_version(has_value, value, minimum) }
#export_name("computeChannelNameStorageKey")
pub fn control_models__compute_channel_name_storage_key(portable_name : String, channel_id : String) -> String { @control_models.compute_channel_name_storage_key(portable_name, channel_id) }
#export_name("validateSpaceInviteLimits")
pub fn control_models__validate_space_invite_limits(has_expires : Bool, expires_in_hours : Double, has_max_uses : Bool, max_uses : Double) -> @control_models.ControlGateResult { @control_models.validate_space_invite_limits(has_expires, expires_in_hours, has_max_uses, max_uses) }
#export_name("validateMetadataHistoryBounds")
pub fn control_models__validate_metadata_history_bounds(has_before : Bool, before_rev : Double, has_rev : Bool, rev : Double, limit : Double) -> @control_models.ControlGateResult { @control_models.validate_metadata_history_bounds(has_before, before_rev, has_rev, rev, limit) }
#export_name("normalizeSpaceFlowLimit")
pub fn control_models__normalize_space_flow_limit(has_limit : Bool, limit : Double, default_val : Int32, max_val : Int32) -> Int32 { @control_models.normalize_space_flow_limit(has_limit, limit, default_val, max_val) }
#export_name("decideSpaceMutationPolicy")
pub fn control_models__decide_space_mutation_policy(kind : String, has_expected_version : Bool, expected_version_input : Double, current_version : Double, actor_role : String?, has_closure : Bool, closure_mode : String?, current_owner_id : String, actor_user_id : String, has_other_members : Bool, scheduled_state : String?, scheduled_owner_id : String?) -> @control_models.SpaceMutationPolicyDecision { @control_models.decide_space_mutation_policy(kind, has_expected_version, expected_version_input, current_version, actor_role, has_closure, closure_mode, current_owner_id, actor_user_id, has_other_members, scheduled_state, scheduled_owner_id) }
#export_name("collectSortedUniqueIds")
pub fn control_models__collect_sorted_unique_ids(owner_id : String, member_ids : FixedArray[String]) -> FixedArray[String] { @control_models.collect_sorted_unique_ids(owner_id, member_ids) }
#export_name("decideSpaceRestorePolicy")
pub fn control_models__decide_space_restore_policy(has_deletion : Bool, deletion_owner_id : String?, deletion_state : String?, actor_user_id : String, required_user_ids : FixedArray[String], prefetched_user_ids : FixedArray[String], deleted_account_ids : FixedArray[String]) -> @control_models.SpaceRestoreDecision { @control_models.decide_space_restore_policy(has_deletion, deletion_owner_id, deletion_state, actor_user_id, required_user_ids, prefetched_user_ids, deleted_account_ids) }
#export_name("mergeSpaceDeletionsJson")
pub fn control_models__merge_space_deletions_json(per_shard_json : String) -> String { @control_models.merge_space_deletions_json(per_shard_json) }
#export_name("decideMemberCreationPolicy")
pub fn control_models__decide_member_creation_policy(agent_input : String?, auto_input : String?, has_expected : Bool, expected_input : Double, has_current : Bool, current_agent : String?, current_auto : String?, current_version : Double) -> @control_models.MemberCreationPolicyDecision { @control_models.decide_member_creation_policy(agent_input, auto_input, has_expected, expected_input, has_current, current_agent, current_auto, current_version) }
#export_name("decideSpaceMemberMutation")
pub fn control_models__decide_space_member_mutation(kind : String, actor_user_id : String, target_user_id : String, has_expected : Bool, expected_input : Double, has_current : Bool, current_role : String?, current_version : Double, reads_only_current : Bool, reads_only_next : Bool) -> @control_models.SpaceMemberMutationDecision { @control_models.decide_space_member_mutation(kind, actor_user_id, target_user_id, has_expected, expected_input, has_current, current_role, current_version, reads_only_current, reads_only_next) }
#export_name("decideChannelAccessMutation")
pub fn control_models__decide_channel_access_mutation(kind : String, actor_user_id : String, subject_kind : String, subject_id : String, has_channel : Bool, channel_mode : String?, actor_role : String?, has_subject : Bool, has_grant : Bool, grant_version : Double, has_expected : Bool, expected_input : Double) -> @control_models.ChannelAccessMutationDecision { @control_models.decide_channel_access_mutation(kind, actor_user_id, subject_kind, subject_id, has_channel, channel_mode, actor_role, has_subject, has_grant, grant_version, has_expected, expected_input) }
#export_name("decideAcceptSpaceInvite")
pub fn control_models__decide_accept_space_invite(invite_status : String, has_expires_at : Bool, expires_at_ms : Double, now_ms : Double, has_max_uses : Bool, max_uses : Double, use_count : Double, accepted_by_user_id : String?, actor_user_id : String, requires_approval : Bool, has_member : Bool, has_profile_fields : Bool) -> @control_models.AcceptSpaceInviteDecision { @control_models.decide_accept_space_invite(invite_status, has_expires_at, expires_at_ms, now_ms, has_max_uses, max_uses, use_count, accepted_by_user_id, actor_user_id, requires_approval, has_member, has_profile_fields) }
#export_name("decideJoinOpenSpace")
pub fn control_models__decide_join_open_space(has_space : Bool, deletion_pending : Bool, join_policy : String?, has_existing_member : Bool) -> @control_models.JoinOpenSpaceDecision { @control_models.decide_join_open_space(has_space, deletion_pending, join_policy, has_existing_member) }
#export_name("decideChannelConfigurePreflight")
pub fn control_models__decide_channel_configure_preflight(has_root : Bool, root_mode : String?, root_version : Double, has_expected_version : Bool, expected_version_input : Double, actor_role : String?, has_summary_author : Bool, has_transfer : Bool, has_mode : Bool, has_topic : Bool, has_space_id : Bool, has_restore_rev : Bool, restore_rev : Double, has_name : Bool, automatic_name : Bool, has_summary : Bool, has_expected_rev : Bool, expected_rev : Double, current_metadata_rev : Double) -> @control_models.ControlGateResult { @control_models.decide_channel_configure_preflight(has_root, root_mode, root_version, has_expected_version, expected_version_input, actor_role, has_summary_author, has_transfer, has_mode, has_topic, has_space_id, has_restore_rev, restore_rev, has_name, automatic_name, has_summary, has_expected_rev, expected_rev, current_metadata_rev) }
#export_name("applyChannelMetadataPatchJson")
pub fn control_models__apply_channel_metadata_patch_json(root_name : String, root_metadata_json : String, patch_json : String, restored_row_json : String?, at : String) -> @control_models.ChannelMetadataPatchResult { @control_models.apply_channel_metadata_patch_json(root_name, root_metadata_json, patch_json, restored_row_json, at) }
#export_name("verifyMoveTreeSnapshot")
pub fn control_models__verify_move_tree_snapshot(actual_ids : FixedArray[String], actual_versions : FixedArray[Double], expected_ids : FixedArray[String], expected_versions : FixedArray[Double]) -> Bool { @control_models.verify_move_tree_snapshot(actual_ids, actual_versions, expected_ids, expected_versions) }
#export_name("decideTransferProposalReplay")
pub fn control_models__decide_transfer_proposal_replay(has_existing : Bool, existing_channel_id : String?, existing_target_space_id : String?, existing_has_parent : Bool, existing_created_by_id : String?, existing_created_by_kind : String?, channel_id : String, target_space_id : String, principal_kind : String, principal_id : String) -> @control_models.TransferProposalReplayDecision { @control_models.decide_transfer_proposal_replay(has_existing, existing_channel_id, existing_target_space_id, existing_has_parent, existing_created_by_id, existing_created_by_kind, channel_id, target_space_id, principal_kind, principal_id) }
#export_name("decideMembershipRoutePayload")
pub fn control_models__decide_membership_route_payload(has_source : Bool, commit_sequence : Double, head_updated_at : String?, role : String?, has_membership_version : Bool, membership_version : Double, membership_updated_at : String?) -> @control_models.MembershipRoutePayload { @control_models.decide_membership_route_payload(has_source, commit_sequence, head_updated_at, role, has_membership_version, membership_version, membership_updated_at) }
#export_name("buildArchiveStopTargetsJson")
pub fn control_models__build_archive_stop_targets_json(live_rows_json : String) -> String { @control_models.build_archive_stop_targets_json(live_rows_json) }
#export_name("serializeSpaceJson")
pub fn control_models__serialize_space_json(row_json : String, members_json : String, agent_creation_policy : String?, automation_creation_policy : String?, has_pending_count : Bool, pending_count : Double) -> String { @control_models.serialize_space_json(row_json, members_json, agent_creation_policy, automation_creation_policy, has_pending_count, pending_count) }
#export_name("partitionChannelPublicRoutesJson")
pub fn control_models__partition_channel_public_routes_json(rows_json : String) -> String { @control_models.partition_channel_public_routes_json(rows_json) }
#export_name("extractDeletedChannelVersionsJson")
pub fn control_models__extract_deleted_channel_versions_json(deleted_ids : FixedArray[String], projection_mutations_json : String, fallback_version : Double) -> String { @control_models.extract_deleted_channel_versions_json(deleted_ids, projection_mutations_json, fallback_version) }
#export_name("serializeChannelJson")
pub fn control_models__serialize_channel_json(identity_json : String, metadata_json : String?, created_by : String?, mode : String, visibility_scope_id : String, history_head_sequence : Double, content_revision : Double, visible_human_ids : FixedArray[String], member_presence_json : String, created_at_iso : String, updated_at_iso : String) -> @control_models.SerializeChannelResult { @control_models.serialize_channel_json(identity_json, metadata_json, created_by, mode, visibility_scope_id, history_head_sequence, content_revision, visible_human_ids, member_presence_json, created_at_iso, updated_at_iso) }
#export_name("decideCreateChannelChecks")
pub fn control_models__decide_create_channel_checks(has_check : Bool, has_space : Bool, channel_exists : Bool, role : String?, requested_metadata_json : String?, principal_id : String) -> @control_models.CreateChannelChecksDecision { @control_models.decide_create_channel_checks(has_check, has_space, channel_exists, role, requested_metadata_json, principal_id) }
#export_name("decideCrossSpaceTransferGate")
pub fn control_models__decide_cross_space_transfer_gate(has_proposal : Bool, proposal_status : String?, proposal_channel_id : String?, proposal_space_id : String?, proposal_target_space_id : String?, has_outbound : Bool, has_inbound : Bool, channel_id : String, root_space_id : String, target_space_id : String, actor_is_snapshot_admin : Bool, has_move_tree : Bool, move_tree_len : Int32) -> @control_models.ControlGateResult { @control_models.decide_cross_space_transfer_gate(has_proposal, proposal_status, proposal_channel_id, proposal_space_id, proposal_target_space_id, has_outbound, has_inbound, channel_id, root_space_id, target_space_id, actor_is_snapshot_admin, has_move_tree, move_tree_len) }
#export_name("projectJoinRequestsPageJson")
pub fn control_models__project_join_requests_page_json(rows_json : String, space_id : String, limit : Int32) -> String { @control_models.project_join_requests_page_json(rows_json, space_id, limit) }
#export_name("projectSpaceFlowsJson")
pub fn control_models__project_space_flows_json(rows_json : String, include_null_summary : Bool) -> String { @control_models.project_space_flows_json(rows_json, include_null_summary) }
