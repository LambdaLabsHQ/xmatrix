#export_name("agentHostTraceWaitMs")
pub fn domain_policies__agent_host_trace_wait_ms(hasSince : Bool, hasBefore : Bool, hasWaitMs : Bool, waitMs : Double) -> Int32 { @domain_policies.agent_host_trace_wait_ms(hasSince, hasBefore, hasWaitMs, waitMs) }
#export_name("agentHostTraceBudgetCanStart")
pub fn domain_policies__agent_host_trace_budget_can_start(requestExists : Bool, totalRequests : Int32, instanceRequests : Int32, totalWaiters : Int32) -> Bool { @domain_policies.agent_host_trace_budget_can_start(requestExists, totalRequests, instanceRequests, totalWaiters) }
#export_name("agentHostTraceBudgetCanJoin")
pub fn domain_policies__agent_host_trace_budget_can_join(requestExists : Bool, keyWaiters : Int32, totalWaiters : Int32) -> Bool { @domain_policies.agent_host_trace_budget_can_join(requestExists, keyWaiters, totalWaiters) }
#export_name("parseAgentHostTraceLegacyCursor")
pub fn domain_policies__parse_agent_host_trace_legacy_cursor(value : String) -> @domain_policies.MbtParsedLegacyTraceCursor? { @domain_policies.parse_agent_host_trace_legacy_cursor(value) }
#export_name("sanitizeAgentHostTraceHistory")
pub fn domain_policies__sanitize_agent_host_trace_history(input : @domain_policies.MbtTraceSanitizeInput) -> @domain_policies.MbtTraceSanitizeResult { @domain_policies.sanitize_agent_host_trace_history(input) }
#export_name("hasNewUnresolvedAttachmentRef")
pub fn domain_policies__has_new_unresolved_attachment_ref(committedBody : String, liveBody : String) -> Bool { @domain_policies.has_new_unresolved_attachment_ref(committedBody, liveBody) }
#export_name("reconcileUnresolvedAttachmentRefs")
pub fn domain_policies__reconcile_unresolved_attachment_refs(baseBody : String, localBody : String, incomingBody : String) -> String { @domain_policies.reconcile_unresolved_attachment_refs(baseBody, localBody, incomingBody) }
#export_name("canonicalizeAttachmentRefsByList")
pub fn domain_policies__canonicalize_attachment_refs_by_list(body : String, attachmentIds : FixedArray[String]) -> String { @domain_policies.canonicalize_attachment_refs_by_list(body, attachmentIds) }
#export_name("remapAttachmentSlotRefs")
pub fn domain_policies__remap_attachment_slot_refs(body : String, oldSlots : FixedArray[Int32], newSlots : FixedArray[Int32], start : Int32, end : Int32) -> String { @domain_policies.remap_attachment_slot_refs(body, oldSlots, newSlots, start, end) }
#export_name("workTargetMetadataValue")
pub fn domain_policies__work_target_metadata_value(mode : String, targetInstanceId : String?) -> String { @domain_policies.work_target_metadata_value(mode, targetInstanceId) }
#export_name("workTargetInstanceIdOf")
pub fn domain_policies__work_target_instance_id_of(raw : String?) -> String? { @domain_policies.work_target_instance_id_of(raw) }
#export_name("effectiveEditMentionScope")
pub fn domain_policies__effective_edit_mention_scope(nextBody : String, hasPreviousBody : Bool, prevHasBroadcast : Bool, nextHasBroadcast : Bool, prevExactTokens : FixedArray[String], nextExactTokens : FixedArray[String], authorKind : String?) -> @domain_policies.MbtEditMentionScope { @domain_policies.effective_edit_mention_scope(nextBody, hasPreviousBody, prevHasBroadcast, nextHasBroadcast, prevExactTokens, nextExactTokens, authorKind) }
#export_name("canonicalEditWakeMentionScope")
pub fn domain_policies__canonical_edit_wake_mention_scope(hasBroadcast : Bool, hasExact : Bool, exactTokens : FixedArray[String]) -> String { @domain_policies.canonical_edit_wake_mention_scope(hasBroadcast, hasExact, exactTokens) }
#export_name("addedSummonTexts")
pub fn domain_policies__added_summon_texts(previousSummons : FixedArray[String], nextSummons : FixedArray[String]) -> FixedArray[String] { @domain_policies.added_summon_texts(previousSummons, nextSummons) }
#export_name("shouldResolveDefaultWorkTarget")
pub fn domain_policies__should_resolve_default_work_target(input : @domain_policies.MbtDefaultWorkTargetInput) -> Bool { @domain_policies.should_resolve_default_work_target(input) }
#export_name("isStructuralContextMessage")
pub fn domain_policies__is_structural_context_message(hasContainerKind : Bool, containerKind : String, messageId : String, hasConnectorResultVisibility : Bool, isAgentContext : Bool) -> Bool { @domain_policies.is_structural_context_message(hasContainerKind, containerKind, messageId, hasConnectorResultVisibility, isAgentContext) }
#export_name("channelMessageDeliveryIntent")
pub fn domain_policies__channel_message_delivery_intent(isStructuralContext : Bool, hasAutoLaunch : Bool, hasReuseHarness : Bool) -> String { @domain_policies.channel_message_delivery_intent(isStructuralContext, hasAutoLaunch, hasReuseHarness) }
#export_name("agentChannelMessageDeliveryIntent")
pub fn domain_policies__agent_channel_message_delivery_intent(input : @domain_policies.MbtAgentDeliveryIntentInput) -> String { @domain_policies.agent_channel_message_delivery_intent(input) }
#export_name("agentChannelMessageRequestsInterrupt")
pub fn domain_policies__agent_channel_message_requests_interrupt(senderKind : String, deliveryIntent : String) -> Bool { @domain_policies.agent_channel_message_requests_interrupt(senderKind, deliveryIntent) }
#export_name("agentChannelMessageMaySteer")
pub fn domain_policies__agent_channel_message_may_steer(requestsInterrupt : Bool, addressesRecipient : Bool) -> Bool { @domain_policies.agent_channel_message_may_steer(requestsInterrupt, addressesRecipient) }
#export_name("agentEditedMessageShouldWake")
pub fn domain_policies__agent_edited_message_should_wake(input : @domain_policies.MbtEditedWakeInput) -> Bool { @domain_policies.agent_edited_message_should_wake(input) }
#export_name("agentEditedMessageMaySteer")
pub fn domain_policies__agent_edited_message_may_steer(senderKind : String, addressesRecipient : Bool) -> Bool { @domain_policies.agent_edited_message_may_steer(senderKind, addressesRecipient) }
#export_name("normalizeChannelMessageFields")
pub fn domain_policies__normalize_channel_message_fields(input : @domain_policies.MbtChannelMessageFieldsInput) -> @domain_policies.MbtChannelMessageFieldsResult? { @domain_policies.normalize_channel_message_fields(input) }
#export_name("commitGroupShaForWorkflowRun")
pub fn domain_policies__commit_group_sha_for_workflow_run(headSha : String?, headBranch : String?, defaultBranch : String?, displayTitle : String?, event : String?, hasPullRequests : Bool) -> String? { @domain_policies.commit_group_sha_for_workflow_run(headSha, headBranch, defaultBranch, displayTitle, event, hasPullRequests) }
#export_name("githubSubscriptionBlockToken")
pub fn domain_policies__github_subscription_block_token(messageId : String?) -> String? { @domain_policies.github_subscription_block_token(messageId) }
#export_name("githubSubscriptionBlockMessageId")
pub fn domain_policies__github_subscription_block_message_id(stored : FixedArray[String]) -> String? { @domain_policies.github_subscription_block_message_id(stored) }
#export_name("workflowRunConclusionStatus")
pub fn domain_policies__workflow_run_conclusion_status(conclusion : String) -> String { @domain_policies.workflow_run_conclusion_status(conclusion) }
#export_name("preparePrStatusTransition")
pub fn domain_policies__prepare_pr_status_transition(priorJson : String?, updateJson : String) -> @domain_policies.MbtPrTransitionPrep { @domain_policies.prepare_pr_status_transition(priorJson, updateJson) }
#export_name("finalizePrStatusTransition")
pub fn domain_policies__finalize_pr_status_transition(draftFactJson : String, nextState : String, hasPendingReviewsUpdate : Bool, effectivePendingCount : Int32, nextReviewState : String?, shouldAlertFailure : Bool, alertSha : String) -> String { @domain_policies.finalize_pr_status_transition(draftFactJson, nextState, hasPendingReviewsUpdate, effectivePendingCount, nextReviewState, shouldAlertFailure, alertSha) }
#export_name("prepareWorkflowRunGroupTransition")
pub fn domain_policies__prepare_workflow_run_group_transition(priorJson : String?, updateJson : String) -> @domain_policies.MbtWorkflowGroupPrep { @domain_policies.prepare_workflow_run_group_transition(priorJson, updateJson) }
#export_name("finalizeWorkflowRunGroupTransition")
pub fn domain_policies__finalize_workflow_run_group_transition(draftFactJson : String, groupState : String, shouldAlertFailure : Bool, failureKey : String) -> String { @domain_policies.finalize_workflow_run_group_transition(draftFactJson, groupState, shouldAlertFailure, failureKey) }
#export_name("githubIssueSourceRef")
pub fn domain_policies__github_issue_source_ref(repository : String, number : Int32) -> String { @domain_policies.github_issue_source_ref(repository, number) }
#export_name("githubRepositoryIsPublic")
pub fn domain_policies__github_repository_is_public(hasPrivate : Bool, isPrivate : Bool, visibility : String) -> Bool { @domain_policies.github_repository_is_public(hasPrivate, isPrivate, visibility) }
#export_name("githubWebhookRepositoryIdentity")
pub fn domain_policies__github_webhook_repository_identity(ownerLogin : String, ownerName : String, repoName : String, htmlUrl : String) -> @domain_policies.MbtGitHubRepoIdentity? { @domain_policies.github_webhook_repository_identity(ownerLogin, ownerName, repoName, htmlUrl) }
#export_name("githubSubscriptionSelectionFromCommand")
pub fn domain_policies__github_subscription_selection_from_command(body : String) -> @domain_policies.MbtGitHubSubscriptionSelection { @domain_policies.github_subscription_selection_from_command(body) }
#export_name("githubIssueUnsubscribeFeaturesFromCommand")
pub fn domain_policies__github_issue_unsubscribe_features_from_command(body : String) -> FixedArray[String] { @domain_policies.github_issue_unsubscribe_features_from_command(body) }
#export_name("githubSubscriptionExceptions")
pub fn domain_policies__github_subscription_exceptions(stored : FixedArray[String]) -> FixedArray[String] { @domain_policies.github_subscription_exceptions(stored) }
#export_name("githubSubscriptionSubscriberToken")
pub fn domain_policies__github_subscription_subscriber_token(instanceId : String?) -> String? { @domain_policies.github_subscription_subscriber_token(instanceId) }
#export_name("githubSubscriptionSubscribers")
pub fn domain_policies__github_subscription_subscribers(stored : FixedArray[String]) -> FixedArray[String] { @domain_policies.github_subscription_subscribers(stored) }
#export_name("withGitHubSubscriptionSubscribers")
pub fn domain_policies__with_github_subscription_subscribers(features : FixedArray[String], instanceIds : FixedArray[String]) -> FixedArray[String] { @domain_policies.with_github_subscription_subscribers(features, instanceIds) }
#export_name("githubSubscriptionAnchorToken")
pub fn domain_policies__github_subscription_anchor_token(underMessageId : String?, afterMessageId : String?) -> String? { @domain_policies.github_subscription_anchor_token(underMessageId, afterMessageId) }
#export_name("githubSubscriptionAnchor")
pub fn domain_policies__github_subscription_anchor(stored : FixedArray[String]) -> @domain_policies.MbtGitHubSubscriptionAnchor? { @domain_policies.github_subscription_anchor(stored) }
#export_name("withGitHubSubscriptionAnchor")
pub fn domain_policies__with_github_subscription_anchor(features : FixedArray[String], underMessageId : String?, afterMessageId : String?) -> FixedArray[String] { @domain_policies.with_github_subscription_anchor(features, underMessageId, afterMessageId) }
#export_name("nextGitHubRepositoryFeatures")
pub fn domain_policies__next_github_repository_features(current : FixedArray[String], requested : FixedArray[String], action : String, requestedExceptions : FixedArray[String]) -> FixedArray[String] { @domain_policies.next_github_repository_features(current, requested, action, requestedExceptions) }
#export_name("githubDeliveryExcepted")
pub fn domain_policies__github_delivery_excepted(payloadJson : String, exceptions : FixedArray[String]) -> Bool { @domain_policies.github_delivery_excepted(payloadJson, exceptions) }
#export_name("githubFeatureForWebhookEvent")
pub fn domain_policies__github_feature_for_webhook_event(event : String, refType : String) -> String? { @domain_policies.github_feature_for_webhook_event(event, refType) }
#export_name("githubWebhookMessageBody")
pub fn domain_policies__github_webhook_message_body(event : String, payloadJson : String, owner : String, repo : String, repoUrl : String) -> String { @domain_policies.github_webhook_message_body(event, payloadJson, owner, repo, repoUrl) }
#export_name("githubRepositoryWebhookEventSpec")
pub fn domain_policies__github_repository_webhook_event_spec(event : String, payloadJson : String, owner : String, repo : String, repoUrl : String) -> @domain_policies.MbtGitHubWebhookEventSpec? { @domain_policies.github_repository_webhook_event_spec(event, payloadJson, owner, repo, repoUrl) }
#export_name("visibleHumanUserIds")
pub fn domain_policies__visible_human_user_ids(visibleHumanMemberIds : FixedArray[String]) -> FixedArray[String] { @domain_policies.visible_human_user_ids(visibleHumanMemberIds) }
#export_name("filterOnlineHumanUserIds")
pub fn domain_policies__filter_online_human_user_ids(memberIds : FixedArray[String], onlineUserIds : FixedArray[String]) -> FixedArray[String] { @domain_policies.filter_online_human_user_ids(memberIds, onlineUserIds) }
#export_name("buildHumanMemberPresenceForChannel")
pub fn domain_policies__build_human_member_presence_for_channel(visibleHumanMemberIds : FixedArray[String], sessions : FixedArray[@domain_policies.MbtLiveHumanSession], channelId : String) -> FixedArray[@domain_policies.MbtHumanMemberPresence] { @domain_policies.build_human_member_presence_for_channel(visibleHumanMemberIds, sessions, channelId) }
#export_name("buildEncodedHumanPresenceIndex")
pub fn domain_policies__build_encoded_human_presence_index(sessions : FixedArray[@domain_policies.MbtLiveHumanSession]) -> FixedArray[@domain_policies.MbtHumanMemberPresence] { @domain_policies.build_encoded_human_presence_index(sessions) }
#export_name("isMemoryOrganizerExcludedChannel")
pub fn domain_policies__is_memory_organizer_excluded_channel(createdBy : String?, spaceDreamScope : String?) -> Bool { @domain_policies.is_memory_organizer_excluded_channel(createdBy, spaceDreamScope) }
#export_name("buildMemoryOrganizerRequestId")
pub fn domain_policies__build_memory_organizer_request_id(channelId : String, spaceId : String, throughSequence : Double, throughContentRevision : Double, targetPageId : String?, nonce : String?, fallbackUuid : String, retry : Bool) -> String { @domain_policies.build_memory_organizer_request_id(channelId, spaceId, throughSequence, throughContentRevision, targetPageId, nonce, fallbackUuid, retry) }
#export_name("memoryOrganizerRequest")
pub fn domain_policies__memory_organizer_request(requestId : String) -> @domain_policies.MbtParsedMemoryOrganizerRequest? { @domain_policies.memory_organizer_request(requestId) }
#export_name("extractJsonObjectString")
pub fn domain_policies__extract_json_object_string(raw : String) -> String? { @domain_policies.extract_json_object_string(raw) }
#export_name("prepareMemoryOrganizerAnswer")
pub fn domain_policies__prepare_memory_organizer_answer(raw : String) -> @domain_policies.MbtPreparedTriageAnswer? { @domain_policies.prepare_memory_organizer_answer(raw) }
#export_name("prepareMemoryOrganizerReconcileAnswer")
pub fn domain_policies__prepare_memory_organizer_reconcile_answer(raw : String) -> @domain_policies.MbtPreparedReconcileAnswer? { @domain_policies.prepare_memory_organizer_reconcile_answer(raw) }
#export_name("normalizeMemoryOrganizerTitle")
pub fn domain_policies__normalize_memory_organizer_title(title : String) -> String { @domain_policies.normalize_memory_organizer_title(title) }
#export_name("prepareMemoryOrganizerCreate")
pub fn domain_policies__prepare_memory_organizer_create(flowMode : String?, parentPageId : String?, title : String, treePages : FixedArray[@domain_policies.MbtMemoryTreePage], linkedPages : FixedArray[@domain_policies.MbtMemoryLinkedPage], hasFlowFirstActivityMs : Bool, flowFirstActivityMs : Double) -> @domain_policies.MbtPreparedCreateCheck { @domain_policies.prepare_memory_organizer_create(flowMode, parentPageId, title, treePages, linkedPages, hasFlowFirstActivityMs, flowFirstActivityMs) }
#export_name("formatMemoryOrganizerTree")
pub fn domain_policies__format_memory_organizer_tree(pages : FixedArray[@domain_policies.MbtMemoryTreePage], maxBytes : Int32, maxPages : Int32) -> String { @domain_policies.format_memory_organizer_tree(pages, maxBytes, maxPages) }
#export_name("formatPageForReconcile")
pub fn domain_policies__format_page_for_reconcile(pageId : String, title : String, accessMode : String, body : String, outline : FixedArray[@domain_policies.MbtReconcileOutlineItem], blocks : FixedArray[@domain_policies.MbtReconcileBlockItem], maxBytes : Int32) -> String { @domain_policies.format_page_for_reconcile(pageId, title, accessMode, body, outline, blocks, maxBytes) }
#export_name("findMatchingMemorySectionBlock")
pub fn domain_policies__find_matching_memory_section_block(blockIds : FixedArray[String], blockDepths : FixedArray[Int32], blockTitles : FixedArray[String], sectionId : String, sectionBody : String?) -> @domain_policies.MbtMatchedSectionBlock? { @domain_policies.find_matching_memory_section_block(blockIds, blockDepths, blockTitles, sectionId, sectionBody) }
#export_name("removePageSectionSlice")
pub fn domain_policies__remove_page_section_slice(markdown : String, start : Int32, end : Int32, depth : Int32) -> String? { @domain_policies.remove_page_section_slice(markdown, start, end, depth) }
#export_name("isH1MarkdownBody")
pub fn domain_policies__is_h1_markdown_body(body : String) -> Bool { @domain_policies.is_h1_markdown_body(body) }
#export_name("appendH2MemorySection")
pub fn domain_policies__append_h2_memory_section(current : String, body : String) -> String? { @domain_policies.append_h2_memory_section(current, body) }
#export_name("flowActivityWindow")
pub fn domain_policies__flow_activity_window(sentAts : FixedArray[String], editedAts : FixedArray[String]) -> @domain_policies.MbtFlowActivityWindow { @domain_policies.flow_activity_window(sentAts, editedAts) }
#export_name("postgresSampleRate")
pub fn domain_policies__postgres_sample_rate(raw : String?, fallback : Int32) -> Int32 { @domain_policies.postgres_sample_rate(raw, fallback) }
#export_name("buildPostgresQueryPoint")
pub fn domain_policies__build_postgres_query_point(input : @domain_policies.MbtPostgresQueryPointInput) -> @domain_policies.MbtPostgresObservabilityPoint? { @domain_policies.build_postgres_query_point(input) }
#export_name("buildPostgresSessionPoint")
pub fn domain_policies__build_postgres_session_point(input : @domain_policies.MbtPostgresSessionPointInput) -> @domain_policies.MbtPostgresObservabilityPoint? { @domain_policies.build_postgres_session_point(input) }
#export_name("buildPostgresReadinessPoint")
pub fn domain_policies__build_postgres_readiness_point(shardId : String, outcome : String, durationMs : Double, errorCode : String?, version : String, evidenceCodes : FixedArray[String]) -> @domain_policies.MbtPostgresObservabilityPoint { @domain_policies.build_postgres_readiness_point(shardId, outcome, durationMs, errorCode, version, evidenceCodes) }
#export_name("buildAgentLaunchStagePoint")
pub fn domain_policies__build_agent_launch_stage_point(stage : String, outcome : String, durationMs : Double, shardId : String?, errorCode : String?, version : String, evidenceCodes : FixedArray[String]) -> @domain_policies.MbtPostgresObservabilityPoint? { @domain_policies.build_agent_launch_stage_point(stage, outcome, durationMs, shardId, errorCode, version, evidenceCodes) }
#export_name("compileXArticleMarkdown")
pub fn domain_policies__compile_x_article_markdown(input : @domain_policies.MbtCompileXArticleInput) -> @domain_policies.MbtCompileXArticleResult { @domain_policies.compile_x_article_markdown(input) }
#export_name("githubWebhookIssueNumbersJson")
pub fn domain_policies__github_webhook_issue_numbers_json(event : String, payloadJson : String) -> String { @domain_policies.github_webhook_issue_numbers_json(event, payloadJson) }
#export_name("githubPullRequestClosed")
pub fn domain_policies__github_pull_request_closed(event : String, action : String) -> Bool { @domain_policies.github_pull_request_closed(event, action) }
#export_name("githubSettledCheckSuiteSha")
pub fn domain_policies__github_settled_check_suite_sha(event : String, payloadJson : String) -> String? { @domain_policies.github_settled_check_suite_sha(event, payloadJson) }
#export_name("githubPullRequestRunningCiSha")
pub fn domain_policies__github_pull_request_running_ci_sha(event : String, payloadJson : String) -> String? { @domain_policies.github_pull_request_running_ci_sha(event, payloadJson) }
#export_name("githubPullRequestRunningCiStartedAt")
pub fn domain_policies__github_pull_request_running_ci_started_at(event : String, payloadJson : String) -> String? { @domain_policies.github_pull_request_running_ci_started_at(event, payloadJson) }
#export_name("githubPullRequestEventByAuthor")
pub fn domain_policies__github_pull_request_event_by_author(event : String, payloadJson : String) -> Bool { @domain_policies.github_pull_request_event_by_author(event, payloadJson) }
#export_name("summarizeReviewText")
pub fn domain_policies__summarize_review_text(raw : String, fallback : String) -> String { @domain_policies.summarize_review_text(raw, fallback) }
#export_name("githubPullRequestEventMessageJson")
pub fn domain_policies__github_pull_request_event_message_json(event : String, payloadJson : String, owner : String, repo : String, repoUrl : String, number : Int, verdictJson : String) -> String { @domain_policies.github_pull_request_event_message_json(event, payloadJson, owner, repo, repoUrl, number, verdictJson) }
