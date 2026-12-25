#export_name("ssMergeChannelHighWater")
pub fn shell_state__ss_merge_channel_high_water(input : @shell_state.MbtHighWaterMergeInput) -> @shell_state.MbtHighWaterMergeResult { @shell_state.ss_merge_channel_high_water(input) }
#export_name("ssPlanPreloadChannelHistory")
pub fn shell_state__ss_plan_preload_channel_history(input : @shell_state.MbtPreloadPlanInput) -> @shell_state.MbtPreloadPlan { @shell_state.ss_plan_preload_channel_history(input) }
#export_name("ssPlanSidecarApplication")
pub fn shell_state__ss_plan_sidecar_application(input : @shell_state.MbtSidecarApplyInput) -> @shell_state.MbtSidecarApplyPlan { @shell_state.ss_plan_sidecar_application(input) }
#export_name("ssPlanHistoryQueryScope")
pub fn shell_state__ss_plan_history_query_scope(input : @shell_state.MbtHistoryQueryScopeInput) -> @shell_state.MbtHistoryQueryScopePlan { @shell_state.ss_plan_history_query_scope(input) }
#export_name("ssPlanAuthoritativeHeadUpdate")
pub fn shell_state__ss_plan_authoritative_head_update(input : @shell_state.MbtAuthoritativeHeadUpdateInput) -> @shell_state.MbtAuthoritativeHeadUpdateResult { @shell_state.ss_plan_authoritative_head_update(input) }
#export_name("ssPlanHistoryPagePostProcess")
pub fn shell_state__ss_plan_history_page_post_process(input : @shell_state.MbtHistoryPagePostProcessInput) -> @shell_state.MbtHistoryPagePostProcessPlan { @shell_state.ss_plan_history_page_post_process(input) }
#export_name("ssPlanHistoryClearOrInvalidate")
pub fn shell_state__ss_plan_history_clear_or_invalidate(input : @shell_state.MbtHistoryClearOrInvalidateInput) -> @shell_state.MbtHistoryClearOrInvalidatePlan { @shell_state.ss_plan_history_clear_or_invalidate(input) }
#export_name("ssPlanSidecarInvalidationOnRevision")
pub fn shell_state__ss_plan_sidecar_invalidation_on_revision(input : @shell_state.MbtRevisionSidecarInvalidationInput) -> @shell_state.MbtRevisionSidecarInvalidationPlan { @shell_state.ss_plan_sidecar_invalidation_on_revision(input) }
#export_name("ssPlanApplyChannelHistory")
pub fn shell_state__ss_plan_apply_channel_history(input : @shell_state.MbtApplyChannelHistoryInput) -> @shell_state.MbtApplyChannelHistoryPlan { @shell_state.ss_plan_apply_channel_history(input) }
#export_name("ssPlanChannelSummarySync")
pub fn shell_state__ss_plan_channel_summary_sync(input : @shell_state.MbtChannelSummarySyncInput) -> @shell_state.MbtChannelSummarySyncPlan { @shell_state.ss_plan_channel_summary_sync(input) }
#export_name("ssPlanApplyFocusHistory")
pub fn shell_state__ss_plan_apply_focus_history(input : @shell_state.MbtApplyFocusHistoryInput) -> @shell_state.MbtApplyFocusHistoryPlan { @shell_state.ss_plan_apply_focus_history(input) }
#export_name("ssPlanHeadCatchUpStep")
pub fn shell_state__ss_plan_head_catch_up_step(input : @shell_state.MbtHeadCatchUpStepInput) -> @shell_state.MbtHeadCatchUpStepPlan { @shell_state.ss_plan_head_catch_up_step(input) }
#export_name("ssShouldRevalidateOnMergeRevision")
pub fn shell_state__ss_should_revalidate_on_merge_revision(input : @shell_state.MbtMergeHistoryRevisionCheckInput) -> Bool { @shell_state.ss_should_revalidate_on_merge_revision(input) }
#export_name("ssPlanChannelSwitchIntent")
pub fn shell_state__ss_plan_channel_switch_intent(input : @shell_state.MbtSwitchIntentInput) -> @shell_state.MbtSwitchIntentPlan { @shell_state.ss_plan_channel_switch_intent(input) }
#export_name("ssPlanSwitchCheckpointArm")
pub fn shell_state__ss_plan_switch_checkpoint_arm(input : @shell_state.MbtSwitchCheckpointInput) -> @shell_state.MbtSwitchCheckpointPlan { @shell_state.ss_plan_switch_checkpoint_arm(input) }
#export_name("ssPlanSwitchStalledStage")
pub fn shell_state__ss_plan_switch_stalled_stage(input : @shell_state.MbtSwitchStalledStageInput) -> @shell_state.MbtSwitchStalledStageResult { @shell_state.ss_plan_switch_stalled_stage(input) }
#export_name("ssPlanChannelSwitchComplete")
pub fn shell_state__ss_plan_channel_switch_complete(input : @shell_state.MbtSwitchCompleteInput) -> @shell_state.MbtSwitchCompletePlan { @shell_state.ss_plan_channel_switch_complete(input) }
#export_name("ssComputeSwitchApproxCount")
pub fn shell_state__ss_compute_switch_approx_count(input : @shell_state.MbtSwitchApproxCountInput) -> Double { @shell_state.ss_compute_switch_approx_count(input) }
#export_name("ssDeriveOpeningFrameState")
pub fn shell_state__ss_derive_opening_frame_state(input : @shell_state.MbtOpeningFrameStateInput) -> @shell_state.MbtOpeningFrameState { @shell_state.ss_derive_opening_frame_state(input) }
#export_name("ssPlanPointerRowIntent")
pub fn shell_state__ss_plan_pointer_row_intent(input : @shell_state.MbtPointerRowIntentInput) -> @shell_state.MbtPointerRowIntentPlan { @shell_state.ss_plan_pointer_row_intent(input) }
#export_name("ssCanStageFastFrame0Switch")
pub fn shell_state__ss_can_stage_fast_frame0_switch(input : @shell_state.MbtFastSwitchEligibilityInput) -> Bool { @shell_state.ss_can_stage_fast_frame0_switch(input) }
#export_name("ssFastSwitchTargetMatchesTail")
pub fn shell_state__ss_fast_switch_target_matches_tail(input : @shell_state.MbtFastSwitchTargetMatchInput) -> Bool { @shell_state.ss_fast_switch_target_matches_tail(input) }
#export_name("ssPlanChannelNavigation")
pub fn shell_state__ss_plan_channel_navigation(input : @shell_state.MbtChannelNavigationPlanInput) -> @shell_state.MbtChannelNavigationPlan { @shell_state.ss_plan_channel_navigation(input) }
#export_name("ssFindStaleProvisionalChannels")
pub fn shell_state__ss_find_stale_provisional_channels(spaceId : String, cachedRows : FixedArray[@shell_state.MbtStaleProvisionalCatalogRow], authoritativeChannelIds : FixedArray[String]) -> FixedArray[String] { @shell_state.ss_find_stale_provisional_channels(spaceId, cachedRows, authoritativeChannelIds) }
#export_name("ssPlanForgetDeletedChannel")
pub fn shell_state__ss_plan_forget_deleted_channel(input : @shell_state.MbtForgetDeletedChannelInput) -> @shell_state.MbtForgetDeletedChannelPlan { @shell_state.ss_plan_forget_deleted_channel(input) }
#export_name("ssPlanPurgeRevokedSpace")
pub fn shell_state__ss_plan_purge_revoked_space(input : @shell_state.MbtPurgeRevokedSpaceInput) -> @shell_state.MbtPurgeRevokedSpacePlan { @shell_state.ss_plan_purge_revoked_space(input) }
#export_name("ssShouldClearSelectionOnProvisionalRevoke")
pub fn shell_state__ss_should_clear_selection_on_provisional_revoke(input : @shell_state.MbtRevokeProvisionalChannelInput) -> Bool { @shell_state.ss_should_clear_selection_on_provisional_revoke(input) }
#export_name("ssCanPrepareFastChannelSwitch")
pub fn shell_state__ss_can_prepare_fast_channel_switch(input : @shell_state.MbtPrepareFastSwitchInput) -> Bool { @shell_state.ss_can_prepare_fast_channel_switch(input) }
#export_name("ssIsLifecycleControlBlocked")
pub fn shell_state__ss_is_lifecycle_control_blocked(input : @shell_state.MbtLifecycleGuardInput) -> Bool { @shell_state.ss_is_lifecycle_control_blocked(input) }
#export_name("ssPlanStopAgentInstance")
pub fn shell_state__ss_plan_stop_agent_instance(input : @shell_state.MbtStopAgentPlanInput) -> @shell_state.MbtStopAgentPlan { @shell_state.ss_plan_stop_agent_instance(input) }
#export_name("ssPlanInterruptAgentInstance")
pub fn shell_state__ss_plan_interrupt_agent_instance(input : @shell_state.MbtInterruptAgentPlanInput) -> @shell_state.MbtInterruptAgentPlan { @shell_state.ss_plan_interrupt_agent_instance(input) }
#export_name("ssPlanRebornAgentInstance")
pub fn shell_state__ss_plan_reborn_agent_instance(input : @shell_state.MbtRebornAgentPlanInput) -> @shell_state.MbtRebornAgentPlan { @shell_state.ss_plan_reborn_agent_instance(input) }
#export_name("ssPlanHandoffAgentInstance")
pub fn shell_state__ss_plan_handoff_agent_instance(input : @shell_state.MbtHandoffAgentPlanInput) -> @shell_state.MbtHandoffAgentPlan { @shell_state.ss_plan_handoff_agent_instance(input) }
#export_name("ssPlanRebornMessageSender")
pub fn shell_state__ss_plan_reborn_message_sender(input : @shell_state.MbtRebornSenderPlanInput) -> @shell_state.MbtRebornSenderPlan { @shell_state.ss_plan_reborn_message_sender(input) }
#export_name("ssEvaluateCollaboratorReconcile")
pub fn shell_state__ss_evaluate_collaborator_reconcile(input : @shell_state.MbtReconcileEvalInput) -> @shell_state.MbtReconcileEvalResult { @shell_state.ss_evaluate_collaborator_reconcile(input) }
#export_name("ssResolveLiveTraceActivity")
pub fn shell_state__ss_resolve_live_trace_activity(input : @shell_state.MbtLiveTraceActivityInput) -> String? { @shell_state.ss_resolve_live_trace_activity(input) }
#export_name("ssCheckOpenAgentCreate")
pub fn shell_state__ss_check_open_agent_create(input : @shell_state.MbtOpenAgentCreateGuardInput) -> @shell_state.MbtOpenAgentCreateGuardResult { @shell_state.ss_check_open_agent_create(input) }
#export_name("ssValidateSaveAgentConfig")
pub fn shell_state__ss_validate_save_agent_config(input : @shell_state.MbtSaveAgentConfigValidateInput) -> @shell_state.MbtSaveAgentConfigValidation { @shell_state.ss_validate_save_agent_config(input) }
#export_name("ssComputeWindowTitle")
pub fn shell_state__ss_compute_window_title(view : String, hasSelectedChannel : Bool, selectedChannelTitle : String, viewLabel : String) -> String { @shell_state.ss_compute_window_title(view, hasSelectedChannel, selectedChannelTitle, viewLabel) }
#export_name("ssComputeDesktopFrameClass")
pub fn shell_state__ss_compute_desktop_frame_class(platform : String?, isFullScreen : Bool) -> String? { @shell_state.ss_compute_desktop_frame_class(platform, isFullScreen) }
#export_name("ssComputeLocalSetupReady")
pub fn shell_state__ss_compute_local_setup_ready(input : @shell_state.MbtLocalSetupReadyInput) -> Bool { @shell_state.ss_compute_local_setup_ready(input) }
#export_name("ssSumChannelMentionCounts")
pub fn shell_state__ss_sum_channel_mention_counts(counts : FixedArray[Int32]) -> Int32 { @shell_state.ss_sum_channel_mention_counts(counts) }
#export_name("ssSelectDesktopNotificationEventIndex")
pub fn shell_state__ss_select_desktop_notification_event_index(input : @shell_state.MbtDesktopNotifSelectInput) -> @shell_state.MbtDesktopNotifSelectResult { @shell_state.ss_select_desktop_notification_event_index(input) }
#export_name("ssFormatDesktopNotificationBody")
pub fn shell_state__ss_format_desktop_notification_body(agentName : String?, eventLabel : String) -> String { @shell_state.ss_format_desktop_notification_body(agentName, eventLabel) }
#export_name("ssShouldStartDesktopCliSessionSync")
pub fn shell_state__ss_should_start_desktop_cli_session_sync(input : @shell_state.MbtCliSessionSyncGuardInput) -> Bool { @shell_state.ss_should_start_desktop_cli_session_sync(input) }
#export_name("ssPlanDesktopCliSessionSavedStep")
pub fn shell_state__ss_plan_desktop_cli_session_saved_step(input : @shell_state.MbtCliSessionSavedStepInput) -> @shell_state.MbtCliSessionSavedStepPlan { @shell_state.ss_plan_desktop_cli_session_saved_step(input) }
#export_name("ssCanReconnectDesktopMachine")
pub fn shell_state__ss_can_reconnect_desktop_machine(input : @shell_state.MbtReconnectPrecheckInput) -> Bool { @shell_state.ss_can_reconnect_desktop_machine(input) }
#export_name("ssShouldForceReplaceDesktopOwner")
pub fn shell_state__ss_should_force_replace_desktop_owner(input : @shell_state.MbtReconnectOwnerSwitchInput) -> Bool { @shell_state.ss_should_force_replace_desktop_owner(input) }
#export_name("ssPlanReconnectPostSave")
pub fn shell_state__ss_plan_reconnect_post_save(input : @shell_state.MbtReconnectPostSaveInput) -> @shell_state.MbtReconnectPostSavePlan { @shell_state.ss_plan_reconnect_post_save(input) }
#export_name("ssResolveReconnectHostnameFallback")
pub fn shell_state__ss_resolve_reconnect_hostname_fallback(input : @shell_state.MbtReconnectHostnameFallbackInput) -> @shell_state.MbtReconnectHostnameFallbackPlan { @shell_state.ss_resolve_reconnect_hostname_fallback(input) }
#export_name("ssCheckAddLocalWorkspace")
pub fn shell_state__ss_check_add_local_workspace(input : @shell_state.MbtAddLocalWorkspaceGuardInput) -> @shell_state.MbtLocalActionGuardResult { @shell_state.ss_check_add_local_workspace(input) }
#export_name("ssCheckDesktopDaemonStart")
pub fn shell_state__ss_check_desktop_daemon_start(input : @shell_state.MbtDaemonStartGuardInput) -> @shell_state.MbtDaemonStartGuardPlan { @shell_state.ss_check_desktop_daemon_start(input) }
#export_name("ssCheckAccountUnchanged")
pub fn shell_state__ss_check_account_unchanged(sessionUserId : String, currentUserId : String?, currentAccessToken : String?, expectedToken : String) -> Bool { @shell_state.ss_check_account_unchanged(sessionUserId, currentUserId, currentAccessToken, expectedToken) }
#export_name("ssShouldCheckLocalRuntime")
pub fn shell_state__ss_should_check_local_runtime(hasDesktopBridge : Bool, localActionBusy : Bool, loadingDiscoveries : Bool) -> Bool { @shell_state.ss_should_check_local_runtime(hasDesktopBridge, localActionBusy, loadingDiscoveries) }
#export_name("ssPlanDesktopNotificationReply")
pub fn shell_state__ss_plan_desktop_notification_reply(hasToken : Bool, channelId : String, body : String) -> Bool { @shell_state.ss_plan_desktop_notification_reply(hasToken, channelId, body) }
#export_name("ssPlanSendChannelMessage")
pub fn shell_state__ss_plan_send_channel_message(input : @shell_state.MbtSendChannelGuardInput) -> @shell_state.MbtSendChannelPlan { @shell_state.ss_plan_send_channel_message(input) }
#export_name("ssPlanDeliverOutgoingMessage")
pub fn shell_state__ss_plan_deliver_outgoing_message(input : @shell_state.MbtDeliverOutgoingInput) -> @shell_state.MbtDeliverOutgoingPlan { @shell_state.ss_plan_deliver_outgoing_message(input) }
#export_name("ssAdvanceChannelWatermark")
pub fn shell_state__ss_advance_channel_watermark(input : @shell_state.MbtOutgoingWatermarkInput) -> @shell_state.MbtOutgoingWatermarkResult { @shell_state.ss_advance_channel_watermark(input) }
#export_name("ssSelectConnectorResultChannelIndex")
pub fn shell_state__ss_select_connector_result_channel_index(candidates : FixedArray[@shell_state.MbtConnectorResultChannelCandidate]) -> Int32 { @shell_state.ss_select_connector_result_channel_index(candidates) }
#export_name("ssPlanOutgoingSendFailure")
pub fn shell_state__ss_plan_outgoing_send_failure(input : @shell_state.MbtOutgoingSendFailureInput) -> @shell_state.MbtOutgoingSendFailurePlan { @shell_state.ss_plan_outgoing_send_failure(input) }
#export_name("ssPlanResolveUnsentMessage")
pub fn shell_state__ss_plan_resolve_unsent_message(input : @shell_state.MbtResolveUnsentInput) -> @shell_state.MbtResolveUnsentPlan { @shell_state.ss_plan_resolve_unsent_message(input) }
#export_name("ssShouldStageExtensionPendingMessage")
pub fn shell_state__ss_should_stage_extension_pending_message(input : @shell_state.MbtExtensionPendingCheckInput) -> Bool { @shell_state.ss_should_stage_extension_pending_message(input) }
#export_name("ssFilterNewEditAttachments")
pub fn shell_state__ss_filter_new_edit_attachments(candidates : FixedArray[@shell_state.MbtAttachmentIdentity], existing : FixedArray[@shell_state.MbtAttachmentIdentity]) -> FixedArray[Int32] { @shell_state.ss_filter_new_edit_attachments(candidates, existing) }
#export_name("ssResolveEditAttachmentRef")
pub fn shell_state__ss_resolve_edit_attachment_ref(input : @shell_state.MbtAttachmentRefResolveInput) -> @shell_state.MbtAttachmentRefResolveResult { @shell_state.ss_resolve_edit_attachment_ref(input) }
#export_name("ssPlanEditMessage")
pub fn shell_state__ss_plan_edit_message(input : @shell_state.MbtEditMessagePlanInput) -> @shell_state.MbtEditMessagePlan { @shell_state.ss_plan_edit_message(input) }
#export_name("ssReconcileCommittedAttachments")
pub fn shell_state__ss_reconcile_committed_attachments(items : FixedArray[@shell_state.MbtReconcileAttachmentItem], committed : FixedArray[@shell_state.MbtCommittedAttachmentRef]) -> FixedArray[@shell_state.MbtReconciledAttachmentMeta] { @shell_state.ss_reconcile_committed_attachments(items, committed) }
#export_name("ssCanChangeMessage")
pub fn shell_state__ss_can_change_message(input : @shell_state.MbtChangeMessageGuardInput) -> Bool { @shell_state.ss_can_change_message(input) }
#export_name("ssShouldOptimisticallyPatchQuestionnaire")
pub fn shell_state__ss_should_optimistically_patch_questionnaire(input : @shell_state.MbtQuestionnairePatchCheckInput) -> Bool { @shell_state.ss_should_optimistically_patch_questionnaire(input) }
#export_name("ssIsPermanentOutboxRefusal")
pub fn shell_state__ss_is_permanent_outbox_refusal(isApiError : Bool, status : Int32) -> Bool { @shell_state.ss_is_permanent_outbox_refusal(isApiError, status) }
#export_name("ssShouldRunEditPictureNormalization")
pub fn shell_state__ss_should_run_edit_picture_normalization(newAttachmentCount : Int32, body : String) -> Bool { @shell_state.ss_should_run_edit_picture_normalization(newAttachmentCount, body) }
#export_name("ssBuildEmbedChannelPath")
pub fn shell_state__ss_build_embed_channel_path(spaceId : String, channelId : String) -> String { @shell_state.ss_build_embed_channel_path(spaceId, channelId) }
#export_name("ssBuildHistoryPreloadKey")
pub fn shell_state__ss_build_history_preload_key(userId : String?, accessToken : String, channelId : String) -> String { @shell_state.ss_build_history_preload_key(userId, accessToken, channelId) }
#export_name("ssBuildStringTupleKey")
pub fn shell_state__ss_build_string_tuple_key(parts : FixedArray[String]) -> String { @shell_state.ss_build_string_tuple_key(parts) }
#export_name("ssPlanWorkspaceRefetchInterval")
pub fn shell_state__ss_plan_workspace_refetch_interval(input : @shell_state.MbtWorkspaceRefetchIntervalInput) -> @shell_state.MbtWorkspaceRefetchIntervalResult { @shell_state.ss_plan_workspace_refetch_interval(input) }
#export_name("ssDiffObservedChannelReadSequences")
pub fn shell_state__ss_diff_observed_channel_read_sequences(channels : FixedArray[@shell_state.MbtChannelReadSeqEntry], observed : FixedArray[@shell_state.MbtObservedReadSeqEntry]) -> FixedArray[@shell_state.MbtChannelReadSeqUpdate] { @shell_state.ss_diff_observed_channel_read_sequences(channels, observed) }
#export_name("ssCollectEventViewChannelIds")
pub fn shell_state__ss_collect_event_view_channel_ids(eventChannelIds : FixedArray[String]) -> FixedArray[String] { @shell_state.ss_collect_event_view_channel_ids(eventChannelIds) }
#export_name("ssCollectAgentSenderIds")
pub fn shell_state__ss_collect_agent_sender_ids(senderIds : FixedArray[String]) -> FixedArray[String] { @shell_state.ss_collect_agent_sender_ids(senderIds) }
#export_name("ssProjectRenderableOutgoing")
pub fn shell_state__ss_project_renderable_outgoing(outgoing : FixedArray[@shell_state.MbtOutgoingFilterItem], authorized : FixedArray[@shell_state.MbtAuthorizedHistoryItem]) -> FixedArray[@shell_state.MbtRenderableOutgoingMatch] { @shell_state.ss_project_renderable_outgoing(outgoing, authorized) }
#export_name("ssBuildAgentRegistrationCommandJson")
pub fn shell_state__ss_build_agent_registration_command_json(input : @shell_state.MbtRegistrationCommandBuildInput) -> String { @shell_state.ss_build_agent_registration_command_json(input) }
#export_name("ssBuildCollaboratorActionJson")
pub fn shell_state__ss_build_collaborator_action_json(input : @shell_state.MbtCollaboratorActionPayloadInput) -> String { @shell_state.ss_build_collaborator_action_json(input) }
#export_name("ssPlanDismissProblemMessage")
pub fn shell_state__ss_plan_dismiss_problem_message(input : @shell_state.MbtDismissProblemPlanInput) -> @shell_state.MbtDismissProblemPlan { @shell_state.ss_plan_dismiss_problem_message(input) }
#export_name("ssIsDismissRecallTolerableError")
pub fn shell_state__ss_is_dismiss_recall_tolerable_error(isApiError : Bool, status : Int32) -> Bool { @shell_state.ss_is_dismiss_recall_tolerable_error(isApiError, status) }
#export_name("ssPlanInstallDesktopCliResult")
pub fn shell_state__ss_plan_install_desktop_cli_result(input : @shell_state.MbtInstallDesktopCliResultInput) -> @shell_state.MbtInstallDesktopCliResultPlan { @shell_state.ss_plan_install_desktop_cli_result(input) }
#export_name("ssPlanDeleteSpace")
pub fn shell_state__ss_plan_delete_space(input : @shell_state.MbtSpaceDeletePlanInput) -> @shell_state.MbtSpaceDeletePlan { @shell_state.ss_plan_delete_space(input) }
#export_name("ssBuildSpaceChannelsPath")
pub fn shell_state__ss_build_space_channels_path(spacePath : String) -> String { @shell_state.ss_build_space_channels_path(spacePath) }
#export_name("ssBuildSpacePagesPath")
pub fn shell_state__ss_build_space_pages_path(spacePath : String) -> String { @shell_state.ss_build_space_pages_path(spacePath) }
#export_name("ssPlanTimelineAssemblyMode")
pub fn shell_state__ss_plan_timeline_assembly_mode(input : @shell_state.MbtTimelineFastPathCheckInput) -> @shell_state.MbtTimelineFastPathPlan { @shell_state.ss_plan_timeline_assembly_mode(input) }
#export_name("ssShouldFallbackRecallAfterCrdtError")
pub fn shell_state__ss_should_fallback_recall_after_crdt_error(input : @shell_state.MbtRecallCrdtErrorInput) -> Bool { @shell_state.ss_should_fallback_recall_after_crdt_error(input) }
#export_name("ssShouldRequestLiveChannelSnapshot")
pub fn shell_state__ss_should_request_live_channel_snapshot(input : @shell_state.MbtLiveRequestCompleteInput) -> Bool { @shell_state.ss_should_request_live_channel_snapshot(input) }
#export_name("ssPlanStartupGate")
pub fn shell_state__ss_plan_startup_gate(input : @shell_state.MbtStartupGateInput) -> @shell_state.MbtStartupGatePlan { @shell_state.ss_plan_startup_gate(input) }
#export_name("ssPlanFocusDispatch")
pub fn shell_state__ss_plan_focus_dispatch(input : @shell_state.MbtFocusDispatchInput) -> @shell_state.MbtFocusDispatchPlan { @shell_state.ss_plan_focus_dispatch(input) }
#export_name("ssPlanWorkspaceLoad")
pub fn shell_state__ss_plan_workspace_load(input : @shell_state.MbtWorkspaceLoadPlanInput) -> @shell_state.MbtWorkspaceLoadPlan { @shell_state.ss_plan_workspace_load(input) }
#export_name("ssPlanRouteSelectionChange")
pub fn shell_state__ss_plan_route_selection_change(input : @shell_state.MbtRouteSelectionDiffInput) -> @shell_state.MbtRouteSelectionDiffPlan { @shell_state.ss_plan_route_selection_change(input) }
#export_name("ssPlanLastConversationReopen")
pub fn shell_state__ss_plan_last_conversation_reopen(input : @shell_state.MbtLastConversationReopenInput) -> @shell_state.MbtLastConversationReopenPlan { @shell_state.ss_plan_last_conversation_reopen(input) }
#export_name("ssPlanReopenedConversationFallback")
pub fn shell_state__ss_plan_reopened_conversation_fallback(input : @shell_state.MbtReopenedFallbackInput) -> @shell_state.MbtReopenedFallbackPlan { @shell_state.ss_plan_reopened_conversation_fallback(input) }
#export_name("ssPlanWorkingSpaceRedirect")
pub fn shell_state__ss_plan_working_space_redirect(input : @shell_state.MbtWorkingSpaceRedirectInput) -> @shell_state.MbtWorkingSpaceRedirectPlan { @shell_state.ss_plan_working_space_redirect(input) }
#export_name("ssPlanCanonicalPathSync")
pub fn shell_state__ss_plan_canonical_path_sync(input : @shell_state.MbtCanonicalPathSyncInput) -> @shell_state.MbtCanonicalPathSyncPlan { @shell_state.ss_plan_canonical_path_sync(input) }
#export_name("ssViewPreservesReturnLocation")
pub fn shell_state__ss_view_preserves_return_location(view : String) -> Bool { @shell_state.ss_view_preserves_return_location(view) }
#export_name("ssShouldAutoOpenDesktopSetup")
pub fn shell_state__ss_should_auto_open_desktop_setup(input : @shell_state.MbtDesktopSetupAutoOpenInput) -> Bool { @shell_state.ss_should_auto_open_desktop_setup(input) }
#export_name("ssAuditRevokedSpaces")
pub fn shell_state__ss_audit_revoked_spaces(input : @shell_state.MbtRevokedSpacesAuditInput) -> @shell_state.MbtRevokedSpacesAuditResult { @shell_state.ss_audit_revoked_spaces(input) }
#export_name("ssIsHistoryCacheShown")
pub fn shell_state__ss_is_history_cache_shown(input : @shell_state.MbtHistoryCacheShownInput) -> Bool { @shell_state.ss_is_history_cache_shown(input) }
#export_name("ssPlanAgentTraceChannelReconcile")
pub fn shell_state__ss_plan_agent_trace_channel_reconcile(input : @shell_state.MbtAgentTraceReconcileInput) -> @shell_state.MbtAgentTraceReconcilePlan { @shell_state.ss_plan_agent_trace_channel_reconcile(input) }
#export_name("ssPlanAgentTraceInvalidate")
pub fn shell_state__ss_plan_agent_trace_invalidate(input : @shell_state.MbtAgentTraceInvalidateInput) -> @shell_state.MbtAgentTraceInvalidatePlan { @shell_state.ss_plan_agent_trace_invalidate(input) }
#export_name("ssCanPrewarmOlderHistory")
pub fn shell_state__ss_can_prewarm_older_history(input : @shell_state.MbtOlderPrefetchEligibilityInput) -> Bool { @shell_state.ss_can_prewarm_older_history(input) }
#export_name("ssDeriveEmbedDisplayState")
pub fn shell_state__ss_derive_embed_display_state(input : @shell_state.MbtEmbedDisplayStateInput) -> @shell_state.MbtEmbedDisplayState { @shell_state.ss_derive_embed_display_state(input) }
#export_name("ssPlanAppViewChange")
pub fn shell_state__ss_plan_app_view_change(input : @shell_state.MbtAppViewChangeInput) -> @shell_state.MbtAppViewChangePlan { @shell_state.ss_plan_app_view_change(input) }
#export_name("ssPlanOpenHumanProfile")
pub fn shell_state__ss_plan_open_human_profile(input : @shell_state.MbtOpenHumanProfileInput) -> @shell_state.MbtOpenHumanProfilePlan { @shell_state.ss_plan_open_human_profile(input) }
#export_name("ssPlanRemoteHistoryApply")
pub fn shell_state__ss_plan_remote_history_apply(input : @shell_state.MbtRemoteHistoryApplyInput) -> @shell_state.MbtRemoteHistoryApplyPlan { @shell_state.ss_plan_remote_history_apply(input) }
#export_name("ssBuildSpacePreferredLanguageMetadataJson")
pub fn shell_state__ss_build_space_preferred_language_metadata_json(hasToken : Bool, hasSpace : Bool, existingMetadataJson : String, language : String) -> @shell_state.MbtSpaceLanguagePatchResult { @shell_state.ss_build_space_preferred_language_metadata_json(hasToken, hasSpace, existingMetadataJson, language) }
#export_name("ssPlanRenameEntity")
pub fn shell_state__ss_plan_rename_entity(input : @shell_state.MbtRenameEntityInput) -> @shell_state.MbtRenameEntityPlan { @shell_state.ss_plan_rename_entity(input) }
#export_name("ssValidateAdministeredMember")
pub fn shell_state__ss_validate_administered_member(input : @shell_state.MbtAdministeredMemberInput) -> @shell_state.MbtAdministeredMemberResult { @shell_state.ss_validate_administered_member(input) }
#export_name("ssValidateInviteSpaceMembers")
pub fn shell_state__ss_validate_invite_space_members(input : @shell_state.MbtInviteSpaceMembersInput) -> @shell_state.MbtAdministeredMemberResult { @shell_state.ss_validate_invite_space_members(input) }
#export_name("ssPlanCreateSpace")
pub fn shell_state__ss_plan_create_space(input : @shell_state.MbtCreateSpacePlanInput) -> @shell_state.MbtCreateSpacePlan { @shell_state.ss_plan_create_space(input) }
#export_name("ssPlanStartBlankSpace")
pub fn shell_state__ss_plan_start_blank_space(hasToken : Bool, creatingSpace : Bool, nameOverride : String?) -> @shell_state.MbtStartBlankSpacePlan { @shell_state.ss_plan_start_blank_space(hasToken, creatingSpace, nameOverride) }
#export_name("ssPlanInternalAppLink")
pub fn shell_state__ss_plan_internal_app_link(input : @shell_state.MbtInternalLinkRouteInput) -> @shell_state.MbtInternalLinkRoutePlan { @shell_state.ss_plan_internal_app_link(input) }
#export_name("ssPlanInternalChannelLinkResolution")
pub fn shell_state__ss_plan_internal_channel_link_resolution(input : @shell_state.MbtInternalChannelLinkPlanInput) -> @shell_state.MbtInternalChannelLinkPlan { @shell_state.ss_plan_internal_channel_link_resolution(input) }
#export_name("ssPlanCreateNewConversation")
pub fn shell_state__ss_plan_create_new_conversation(input : @shell_state.MbtCreateNewConversationInput) -> @shell_state.MbtCreateNewConversationPlan { @shell_state.ss_plan_create_new_conversation(input) }
#export_name("ssPlanEmbedStartConversation")
pub fn shell_state__ss_plan_embed_start_conversation(input : @shell_state.MbtEmbedStartPlanInput) -> @shell_state.MbtEmbedStartPlan { @shell_state.ss_plan_embed_start_conversation(input) }
#export_name("ssPlanEmbedOpenPath")
pub fn shell_state__ss_plan_embed_open_path(path : String) -> @shell_state.MbtEmbedOpenPlan { @shell_state.ss_plan_embed_open_path(path) }
#export_name("ssCanUpdateChannelVisibility")
pub fn shell_state__ss_can_update_channel_visibility(input : @shell_state.MbtChannelVisibilityGuardInput) -> Bool { @shell_state.ss_can_update_channel_visibility(input) }
#export_name("ssShouldSeedEmptyCreatedChannel")
pub fn shell_state__ss_should_seed_empty_created_channel(input : @shell_state.MbtCreateReceiptSeedInput) -> Bool { @shell_state.ss_should_seed_empty_created_channel(input) }
#export_name("ssPlanBeginConversationRecovery")
pub fn shell_state__ss_plan_begin_conversation_recovery(input : @shell_state.MbtBeginConversationRecoverInput) -> @shell_state.MbtBeginConversationRecoverPlan { @shell_state.ss_plan_begin_conversation_recovery(input) }
#export_name("ssResolveReferencedChannelIndices")
pub fn shell_state__ss_resolve_referenced_channel_indices(targetId : String?, messages : FixedArray[@shell_state.MbtMessageLinkSource], allChannels : FixedArray[@shell_state.MbtChannelRefCandidate]) -> FixedArray[Int32] { @shell_state.ss_resolve_referenced_channel_indices(targetId, messages, allChannels) }
#export_name("ssPlanTimelineScrollPositionChange")
pub fn shell_state__ss_plan_timeline_scroll_position_change(input : @shell_state.MbtTimelineScrollPosInput) -> @shell_state.MbtTimelineScrollPosPlan { @shell_state.ss_plan_timeline_scroll_position_change(input) }
#export_name("ssShouldHoldTimelineBottom")
pub fn shell_state__ss_should_hold_timeline_bottom(input : @shell_state.MbtHoldBottomInput) -> Bool { @shell_state.ss_should_hold_timeline_bottom(input) }
#export_name("ssPlanTimelineLayoutPreJump")
pub fn shell_state__ss_plan_timeline_layout_pre_jump(input : @shell_state.MbtTimelineLayoutPreJumpInput) -> @shell_state.MbtTimelineLayoutPreJumpPlan { @shell_state.ss_plan_timeline_layout_pre_jump(input) }
#export_name("ssPlanTimelineJumpOutcome")
pub fn shell_state__ss_plan_timeline_jump_outcome(input : @shell_state.MbtTimelineJumpOutcomeInput) -> @shell_state.MbtTimelineJumpOutcomePlan { @shell_state.ss_plan_timeline_jump_outcome(input) }
#export_name("ssPlanTimelineTailScroll")
pub fn shell_state__ss_plan_timeline_tail_scroll(input : @shell_state.MbtTimelineTailScrollInput) -> @shell_state.MbtTimelineTailScrollPlan { @shell_state.ss_plan_timeline_tail_scroll(input) }
#export_name("ssPlanTimelineUnsentAction")
pub fn shell_state__ss_plan_timeline_unsent_action(input : @shell_state.MbtUnsentActionInput) -> @shell_state.MbtUnsentActionPlan { @shell_state.ss_plan_timeline_unsent_action(input) }
#export_name("ssPlanThreadRootContext")
pub fn shell_state__ss_plan_thread_root_context(input : @shell_state.MbtThreadRootContextGuardInput) -> @shell_state.MbtThreadRootContextGuardPlan { @shell_state.ss_plan_thread_root_context(input) }
#export_name("ssPlanTimelineRowOverlay")
pub fn shell_state__ss_plan_timeline_row_overlay(input : @shell_state.MbtLocalSaveOverlayInput) -> @shell_state.MbtLocalSaveOverlayResult { @shell_state.ss_plan_timeline_row_overlay(input) }
#export_name("ssPlanOlderHistoryLoad")
pub fn shell_state__ss_plan_older_history_load(input : @shell_state.MbtOlderHistoryLoadGuardInput) -> @shell_state.MbtOlderHistoryLoadPlan { @shell_state.ss_plan_older_history_load(input) }
#export_name("ssPlanOlderPageCommit")
pub fn shell_state__ss_plan_older_page_commit(input : @shell_state.MbtOlderPageCommitInput) -> @shell_state.MbtOlderPageCommitPlan { @shell_state.ss_plan_older_page_commit(input) }
#export_name("ssPlanJumpSeek")
pub fn shell_state__ss_plan_jump_seek(input : @shell_state.MbtJumpSeekGuardInput) -> @shell_state.MbtJumpSeekPlan { @shell_state.ss_plan_jump_seek(input) }
