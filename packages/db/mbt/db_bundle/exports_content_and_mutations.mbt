#export_name("normalizeAppStringArrayJson")
pub fn content_and_mutations__normalize_app_string_array_json(raw_json : String, has_value : Bool, field : String, fallback_json : String) -> @content_and_mutations.JsonGateResult { @content_and_mutations.normalize_app_string_array_json(raw_json, has_value, field, fallback_json) }
#export_name("appendAppMetadataListsJson")
pub fn content_and_mutations__append_app_metadata_lists_json(metadata_json : String, append_json : String, has_append : Bool) -> @content_and_mutations.JsonGateResult { @content_and_mutations.append_app_metadata_lists_json(metadata_json, append_json, has_append) }
#export_name("parseAppPageCursor")
pub fn content_and_mutations__parse_app_page_cursor(raw : String?, arity : Int32) -> FixedArray[String]? { @content_and_mutations.parse_app_page_cursor(raw, arity) }
#export_name("checkAppSpaceRole")
pub fn content_and_mutations__check_app_space_role(role : String?, write : Bool, use_app : Bool) -> Bool { @content_and_mutations.check_app_space_role(role, write, use_app) }
#export_name("normalizeGithubSourceKind")
pub fn content_and_mutations__normalize_github_source_kind(kind : String?) -> String { @content_and_mutations.normalize_github_source_kind(kind) }
#export_name("validateAppLimit")
pub fn content_and_mutations__validate_app_limit(limit : Double, max_limit : Int32) -> @content_and_mutations.GateError { @content_and_mutations.validate_app_limit(limit, max_limit) }
#export_name("validateAppGithubCatalogInvalidation")
pub fn content_and_mutations__validate_app_github_catalog_invalidation(installation_id : String, limit : Double) -> @content_and_mutations.GateError { @content_and_mutations.validate_app_github_catalog_invalidation(installation_id, limit) }
#export_name("validateAppGithubLinksRecord")
pub fn content_and_mutations__validate_app_github_links_record(github_user_id : Double, installation_ids_json : String) -> @content_and_mutations.JsonGateResult { @content_and_mutations.validate_app_github_links_record(github_user_id, installation_ids_json) }
#export_name("extractGithubInstallationIdsJson")
pub fn content_and_mutations__extract_github_installation_ids_json(metadata_json : String) -> FixedArray[String] { @content_and_mutations.extract_github_installation_ids_json(metadata_json) }
#export_name("collectGithubInstallationsTouched")
pub fn content_and_mutations__collect_github_installations_touched(provider_id : String, metadata_jsons : FixedArray[String]) -> FixedArray[String] { @content_and_mutations.collect_github_installations_touched(provider_id, metadata_jsons) }
#export_name("validateAppOauthEventRoute")
pub fn content_and_mutations__validate_app_oauth_event_route(provider_id : String, limit : Double) -> @content_and_mutations.GateError { @content_and_mutations.validate_app_oauth_event_route(provider_id, limit) }
#export_name("validateAppVercelEventRoute")
pub fn content_and_mutations__validate_app_vercel_event_route(scope : String, limit : Double) -> @content_and_mutations.GateError { @content_and_mutations.validate_app_vercel_event_route(scope, limit) }
#export_name("validateAppRetirement")
pub fn content_and_mutations__validate_app_retirement(kind : String, installation_id : String, limit : Double, event_scope_id : String?) -> @content_and_mutations.GateError { @content_and_mutations.validate_app_retirement(kind, installation_id, limit, event_scope_id) }
#export_name("validateAppConnectorEventRouteJson")
pub fn content_and_mutations__validate_app_connector_event_route_json(connection_id : String, bindings_json : String) -> @content_and_mutations.ConnectorEventRoutePlan { @content_and_mutations.validate_app_connector_event_route_json(connection_id, bindings_json) }
#export_name("normalizeAppSpaceFeedRefs")
pub fn content_and_mutations__normalize_app_space_feed_refs(refs : FixedArray[String], limit : Double) -> @content_and_mutations.SpaceFeedRefsPlan { @content_and_mutations.normalize_app_space_feed_refs(refs, limit) }
#export_name("planAppUpsertJson")
pub fn content_and_mutations__plan_app_upsert_json(provider_json : String, body_json : String, current_json : String, has_current : Bool) -> @content_and_mutations.JsonGateResult { @content_and_mutations.plan_app_upsert_json(provider_json, body_json, current_json, has_current) }
#export_name("planAppPutRelationJson")
pub fn content_and_mutations__plan_app_put_relation_json(connection_id : String, channel_id : String, source_kind : String, source_ref : String, features_json : String, has_features : Bool, existing_relation_id : String?, existing_features_json : String, existing_version : Double) -> @content_and_mutations.JsonGateResult { @content_and_mutations.plan_app_put_relation_json(connection_id, channel_id, source_kind, source_ref, features_json, has_features, existing_relation_id, existing_features_json, existing_version) }
#export_name("validateAppFinalizeExecution")
pub fn content_and_mutations__validate_app_finalize_execution(expected_version : Double, current_version : Double, dispatch_state : String, status : String, remedy : String?) -> @content_and_mutations.GateError { @content_and_mutations.validate_app_finalize_execution(expected_version, current_version, dispatch_state, status, remedy) }
#export_name("validateAppExecutionVisibility")
pub fn content_and_mutations__validate_app_execution_visibility(value : String?) -> @content_and_mutations.GateError { @content_and_mutations.validate_app_execution_visibility(value) }
#export_name("projectAppExecutionViewJson")
pub fn content_and_mutations__project_app_execution_view_json(row_json : String, id : String, created_at : String, updated_at : String) -> String { @content_and_mutations.project_app_execution_view_json(row_json, id, created_at, updated_at) }
#export_name("projectAppConnectionViewsJson")
pub fn content_and_mutations__project_app_connection_views_json(input_json : String) -> String { @content_and_mutations.project_app_connection_views_json(input_json) }
#export_name("projectAppRelationJson")
pub fn content_and_mutations__project_app_relation_json(row_json : String, created_at : String, updated_at : String) -> String { @content_and_mutations.project_app_relation_json(row_json, created_at, updated_at) }
#export_name("projectAppGithubSubscriptionRoutesJson")
pub fn content_and_mutations__project_app_github_subscription_routes_json(rows_json : String, installation_id : String) -> String { @content_and_mutations.project_app_github_subscription_routes_json(rows_json, installation_id) }
#export_name("projectAppOauthEventConnectionsJson")
pub fn content_and_mutations__project_app_oauth_event_connections_json(rows_json : String) -> String { @content_and_mutations.project_app_oauth_event_connections_json(rows_json) }
#export_name("projectAppConnectorEventRoutesJson")
pub fn content_and_mutations__project_app_connector_event_routes_json(rows_json : String) -> String { @content_and_mutations.project_app_connector_event_routes_json(rows_json) }
#export_name("parseContentBasicScope")
pub fn content_and_mutations__parse_content_basic_scope(scope_id : String) -> @content_and_mutations.ContentBasicScope { @content_and_mutations.parse_content_basic_scope(scope_id) }
#export_name("validateCreateContentIntentWindow")
pub fn content_and_mutations__validate_create_content_intent_window(expires_ms : Double, now_ms : Double, max_ttl_ms : Double, purpose : String?, has_reader_user : Bool) -> @content_and_mutations.GateError { @content_and_mutations.validate_create_content_intent_window(expires_ms, now_ms, max_ttl_ms, purpose, has_reader_user) }
#export_name("checkExistingContentIntentMatch")
pub fn content_and_mutations__check_existing_content_intent_match(row_space_id : String, expected_space_id : String, row_scope_id : String, expected_scope_id : String, row_content_hash : String, expected_content_hash : String, row_object_key : String, expected_object_key : String, row_purpose : String?, expected_purpose : String?, row_encoded_bytes : Double, expected_encoded_bytes : Double, row_status : String, row_expires_iso : String, expected_expires_iso : String) -> @content_and_mutations.GateError { @content_and_mutations.check_existing_content_intent_match(row_space_id, expected_space_id, row_scope_id, expected_scope_id, row_content_hash, expected_content_hash, row_object_key, expected_object_key, row_purpose, expected_purpose, row_encoded_bytes, expected_encoded_bytes, row_status, row_expires_iso, expected_expires_iso) }
#export_name("serializeContentIntentJson")
pub fn content_and_mutations__serialize_content_intent_json(row_json : String, created_at : String, expires_at : String, sha256_hex : String?) -> String { @content_and_mutations.serialize_content_intent_json(row_json, created_at, expires_at, sha256_hex) }
#export_name("serializeContentRefJson")
pub fn content_and_mutations__serialize_content_ref_json(row_json : String, created_at : String) -> String { @content_and_mutations.serialize_content_ref_json(row_json, created_at) }
#export_name("checkHeldOwnerRefJson")
pub fn content_and_mutations__check_held_owner_ref_json(row_count : Int32, row_json : String, created_at : String, expected_scope_id : String, expected_object_key : String, expected_checksum : String, expected_bytes : Double) -> @content_and_mutations.JsonGateResult { @content_and_mutations.check_held_owner_ref_json(row_count, row_json, created_at, expected_scope_id, expected_object_key, expected_checksum, expected_bytes) }
#export_name("checkPrivateRecordAccess")
pub fn content_and_mutations__check_private_record_access(kind : String, is_intent : Bool) -> @content_and_mutations.GateError { @content_and_mutations.check_private_record_access(kind, is_intent) }
#export_name("validateMultipartBegin")
pub fn content_and_mutations__validate_multipart_begin(part_bytes : Double, min_part_bytes : Double, encoded_bytes : Double, max_parts : Double) -> @content_and_mutations.GateError { @content_and_mutations.validate_multipart_begin(part_bytes, min_part_bytes, encoded_bytes, max_parts) }
#export_name("decideMultipartPartParallel")
pub fn content_and_mutations__decide_multipart_part_parallel(row_upload_id : String?, upload_id : String, encoded_bytes : Double, part_bytes : Double, part_number : Double, existing_parts_json : String, etag : String, in_state : String, sha256_state : String) -> @content_and_mutations.MultipartPartDecision { @content_and_mutations.decide_multipart_part_parallel(row_upload_id, upload_id, encoded_bytes, part_bytes, part_number, existing_parts_json, etag, in_state, sha256_state) }
#export_name("decideMultipartPartSequential")
pub fn content_and_mutations__decide_multipart_part_sequential(row_upload_id : String?, upload_id : String, etags : FixedArray[String], part_number : Double, etag : String) -> @content_and_mutations.MultipartPartDecision { @content_and_mutations.decide_multipart_part_sequential(row_upload_id, upload_id, etags, part_number, etag) }
#export_name("validateCommitRefPreflight")
pub fn content_and_mutations__validate_commit_ref_preflight(verified_ms : Double, now_ms : Double, object_key : String, canonical_key : String) -> @content_and_mutations.GateError { @content_and_mutations.validate_commit_ref_preflight(verified_ms, now_ms, object_key, canonical_key) }
#export_name("validateCommitRefIntentAndObject")
pub fn content_and_mutations__validate_commit_ref_intent_and_object(has_intent : Bool, intent_status : String, intent_expires_ms : Double, now_ms : Double, intent_version : Double, expected_intent_version : Double, scope_covers : Bool, intent_object_key : String, expected_object_key : String, intent_checksum : String, expected_checksum : String, intent_bytes : Double, expected_bytes : Double) -> @content_and_mutations.GateError { @content_and_mutations.validate_commit_ref_intent_and_object(has_intent, intent_status, intent_expires_ms, now_ms, intent_version, expected_intent_version, scope_covers, intent_object_key, expected_object_key, intent_checksum, expected_checksum, intent_bytes, expected_bytes) }
#export_name("validateContentObjectImmutability")
pub fn content_and_mutations__validate_content_object_immutability(has_row : Bool, object_kind : String, storage_key : String, expected_key : String, checksum : String, expected_checksum : String, byte_length : Double, expected_bytes : Double, direct_child_count : Double) -> @content_and_mutations.GateError { @content_and_mutations.validate_content_object_immutability(has_row, object_kind, storage_key, expected_key, checksum, expected_checksum, byte_length, expected_bytes, direct_child_count) }
#export_name("parseClaimDecisionObjectKey")
pub fn content_and_mutations__parse_claim_decision_object_key(object_key : String) -> @content_and_mutations.ClaimDecisionKeyParts { @content_and_mutations.parse_claim_decision_object_key(object_key) }
#export_name("computeGcNotBeforeMs")
pub fn content_and_mutations__compute_gc_not_before_ms(requested_ms : Double, now_ms : Double, gc_safety_ms : Double, row_gc_not_before_ms : Double) -> Double { @content_and_mutations.compute_gc_not_before_ms(requested_ms, now_ms, gc_safety_ms, row_gc_not_before_ms) }
#export_name("computeNextAppResultsExpiryMs")
pub fn content_and_mutations__compute_next_app_results_expiry_ms(now_ms : Double, cutoff_ms : Double, oldest_ms : Double) -> Double { @content_and_mutations.compute_next_app_results_expiry_ms(now_ms, cutoff_ms, oldest_ms) }
#export_name("classifyAttachmentKind")
pub fn content_and_mutations__classify_attachment_kind(mime_type : String) -> String { @content_and_mutations.classify_attachment_kind(mime_type) }
#export_name("validateSealedAttachmentDescriptorJson")
pub fn content_and_mutations__validate_sealed_attachment_descriptor_json(existing_json : String, attachment_id : String, channel_id : String, message_id : String, actor_user_id : String, name : String, mime_type : String) -> @content_and_mutations.GateError { @content_and_mutations.validate_sealed_attachment_descriptor_json(existing_json, attachment_id, channel_id, message_id, actor_user_id, name, mime_type) }
#export_name("validateExistingRefForCommit")
pub fn content_and_mutations__validate_existing_ref_for_commit(row_count : Int32, row_root_set_id : String, expected_scope_id : String, row_owner_kind : String, expected_owner_kind : String, row_owner_id : String, expected_owner_id : String, row_storage_key : String, expected_object_key : String, row_checksum : String, expected_checksum : String, row_bytes : Double, expected_bytes : Double) -> @content_and_mutations.GateError { @content_and_mutations.validate_existing_ref_for_commit(row_count, row_root_set_id, expected_scope_id, row_owner_kind, expected_owner_kind, row_owner_id, expected_owner_id, row_storage_key, expected_object_key, row_checksum, expected_checksum, row_bytes, expected_bytes) }
#export_name("buildExpireRestrictedRefsTargetsJson")
pub fn content_and_mutations__build_expire_restricted_refs_targets_json(rows_json : String, now_iso : String, now_ms : Double, gc_safety_ms : Double, is_decision : Bool) -> String { @content_and_mutations.build_expire_restricted_refs_targets_json(rows_json, now_iso, now_ms, gc_safety_ms, is_decision) }
#export_name("computeCutoverChunkRanges")
pub fn content_and_mutations__compute_cutover_chunk_ranges(item_byte_lengths : FixedArray[Int32], max_rows : Int32, max_bytes : Int32) -> FixedArray[@content_and_mutations.CutoverChunkRange] { @content_and_mutations.compute_cutover_chunk_ranges(item_byte_lengths, max_rows, max_bytes) }
#export_name("computeCutoverCursorPos")
pub fn content_and_mutations__compute_cutover_cursor_pos(position : String?, timeline_sequence : String) -> String { @content_and_mutations.compute_cutover_cursor_pos(position, timeline_sequence) }
#export_name("selectDocumentBlocksReadPlan")
pub fn content_and_mutations__select_document_blocks_read_plan(limit : Double, has_endpoints : Bool, has_before_sequence : Bool, has_before_position : Bool, has_before_block_id : Bool, has_after_position : Bool, has_after_block_id : Bool) -> @content_and_mutations.DocumentBlocksReadPlan { @content_and_mutations.select_document_blocks_read_plan(limit, has_endpoints, has_before_sequence, has_before_position, has_before_block_id, has_after_position, has_after_block_id) }
#export_name("decideCutoverConfirm")
pub fn content_and_mutations__decide_cutover_confirm(has_row : Bool, storage_mode : String, has_content_revision : Bool, content_revision : Double, has_cutover_revision : Bool, cutover_revision : Double, current_xmin : String, expected_xmin : String, expected_revision : Double) -> @content_and_mutations.CutoverConfirmDecision { @content_and_mutations.decide_cutover_confirm(has_row, storage_mode, has_content_revision, content_revision, has_cutover_revision, cutover_revision, current_xmin, expected_xmin, expected_revision) }
#export_name("mapDocumentCommentRowJson")
pub fn content_and_mutations__map_document_comment_row_json(row_json : String, created_at : String, updated_at : String) -> String { @content_and_mutations.map_document_comment_row_json(row_json, created_at, updated_at) }
#export_name("mapDocumentBlockRowJson")
pub fn content_and_mutations__map_document_block_row_json(row_json : String, archived_at : String?, created_at : String, updated_at : String) -> String { @content_and_mutations.map_document_block_row_json(row_json, archived_at, created_at, updated_at) }
#export_name("extractAttachmentPresentationResidualJson")
pub fn content_and_mutations__extract_attachment_presentation_residual_json(att_json : String) -> String? { @content_and_mutations.extract_attachment_presentation_residual_json(att_json) }
#export_name("prepareDocumentCommentPayloadJson")
pub fn content_and_mutations__prepare_document_comment_payload_json(payload_json : String, native_doc : Bool) -> String { @content_and_mutations.prepare_document_comment_payload_json(payload_json, native_doc) }
#export_name("validateCutoverHeadAndParity")
pub fn content_and_mutations__validate_cutover_head_and_parity(has_head : Bool, storage_mode : String, head_revision : Double, expected_revision : Double, drifted_count : Double, orphan_count : Double) -> @content_and_mutations.GateError { @content_and_mutations.validate_cutover_head_and_parity(has_head, storage_mode, head_revision, expected_revision, drifted_count, orphan_count) }
#export_name("buildFlowCommentMoveBatchJson")
pub fn content_and_mutations__build_flow_comment_move_batch_json(changes_json : String) -> String { @content_and_mutations.build_flow_comment_move_batch_json(changes_json) }
#export_name("validateAppendSenderAndFinalReply")
pub fn content_and_mutations__validate_append_sender_and_final_reply(sender_kind : String, sender_id : String, principal_kind : String, principal_id : String, has_run_proof : Bool, final_reply_exec_id : String?) -> @content_and_mutations.GateError { @content_and_mutations.validate_append_sender_and_final_reply(sender_kind, sender_id, principal_kind, principal_id, has_run_proof, final_reply_exec_id) }
#export_name("validateAppendAttentionTargetsJson")
pub fn content_and_mutations__validate_append_attention_targets_json(targets_json : String, max_targets : Int32) -> @content_and_mutations.JsonGateResult { @content_and_mutations.validate_append_attention_targets_json(targets_json, max_targets) }
#export_name("validateDingtalkEffectAppend")
pub fn content_and_mutations__validate_dingtalk_effect_append(principal_kind : String, sender_kind : String, sender_id : String, has_run_proof : Bool, has_final_reply : Bool, has_invocation_selections : Bool, has_attachments : Bool, has_reply_to : Bool, has_attention_targets : Bool, message_kind : String, message_id : String, command_id : String) -> @content_and_mutations.GateError { @content_and_mutations.validate_dingtalk_effect_append(principal_kind, sender_kind, sender_id, has_run_proof, has_final_reply, has_invocation_selections, has_attachments, has_reply_to, has_attention_targets, message_kind, message_id, command_id) }
#export_name("checkSequenceReservation")
pub fn content_and_mutations__check_sequence_reservation(channel_id : String, res_channel_id : String?, res_sequence : Double, expected_sequence : Double, res_state : String?, res_fact_digest : String?, expected_record_digest : String) -> @content_and_mutations.GateError { @content_and_mutations.check_sequence_reservation(channel_id, res_channel_id, res_sequence, expected_sequence, res_state, res_fact_digest, expected_record_digest) }
#export_name("evaluateAgentAppendMembershipJson")
pub fn content_and_mutations__evaluate_agent_append_membership_json(members_json : String, owner_user_id : String, actor_user_id : String) -> @content_and_mutations.AgentAppendMembership { @content_and_mutations.evaluate_agent_append_membership_json(members_json, owner_user_id, actor_user_id) }
#export_name("validateCrossChannelAgentAppend")
pub fn content_and_mutations__validate_cross_channel_agent_append(key_space_id : String, space_id : String, has_execution_cancellation : Bool, source_agent_ok : Bool, source_owner_ok : Bool, target_agent_ok : Bool, target_owner_ok : Bool) -> @content_and_mutations.CrossChannelAgentDecision { @content_and_mutations.validate_cross_channel_agent_append(key_space_id, space_id, has_execution_cancellation, source_agent_ok, source_owner_ok, target_agent_ok, target_owner_ok) }
#export_name("canCertifyMessageAsk")
pub fn content_and_mutations__can_certify_message_ask(certify : Bool, sender_kind : String, message_kind : String, principal_kind : String, principal_id : String, sender_id : String, has_attention_body : Bool, attention_body : String, has_invocation_targets : Bool, has_user_attention : Bool, has_attachments : Bool) -> Bool { @content_and_mutations.can_certify_message_ask(certify, sender_kind, message_kind, principal_kind, principal_id, sender_id, has_attention_body, attention_body, has_invocation_targets, has_user_attention, has_attachments) }
#export_name("projectSenderIdentityRowJson")
pub fn content_and_mutations__project_sender_identity_row_json(kind : String, row_json : String, has_row : Bool) -> @content_and_mutations.JsonGateResult { @content_and_mutations.project_sender_identity_row_json(kind, row_json, has_row) }
#export_name("projectThreadRootRowJson")
pub fn content_and_mutations__project_thread_root_row_json(row_json : String, has_row : Bool, sent_at : String?, edited_at : String?) -> @content_and_mutations.JsonGateResult { @content_and_mutations.project_thread_root_row_json(row_json, has_row, sent_at, edited_at) }
#export_name("validateHttpAppendReceiptJson")
pub fn content_and_mutations__validate_http_append_receipt_json(row_json : String, space_id : String, channel_id : String, message_id : String, principal_id : String, has_run_proof : Bool, run_proof_instance_id : String?, expected_body_hash : String?, observed_at : String) -> @content_and_mutations.JsonGateResult { @content_and_mutations.validate_http_append_receipt_json(row_json, space_id, channel_id, message_id, principal_id, has_run_proof, run_proof_instance_id, expected_body_hash, observed_at) }
#export_name("decideMoveMessagePrechecks")
pub fn content_and_mutations__decide_move_message_prechecks(message_id : String, target_id : String, mode : String, child_ids : FixedArray[String], has_resolved_parent : Bool) -> @content_and_mutations.GateError { @content_and_mutations.decide_move_message_prechecks(message_id, target_id, mode, child_ids, has_resolved_parent) }
#export_name("clampMessageMoveListLimit")
pub fn content_and_mutations__clamp_message_move_list_limit(limit : Double, has_limit : Bool) -> Int32 { @content_and_mutations.clamp_message_move_list_limit(limit, has_limit) }
#export_name("computeBilledAuthorJson")
pub fn content_and_mutations__compute_billed_author_json(sender_kind : String, sender_id : String, snapshot_json : String, run_owner_user_id : String?) -> @content_and_mutations.BilledAuthor { @content_and_mutations.compute_billed_author_json(sender_kind, sender_id, snapshot_json, run_owner_user_id) }
#export_name("isBillableMessageKind")
pub fn content_and_mutations__is_billable_message_kind(sender_kind : String, message_kind : String, onboarding_kind : String) -> Bool { @content_and_mutations.is_billable_message_kind(sender_kind, message_kind, onboarding_kind) }
#export_name("decidePlacementTargetIds")
pub fn content_and_mutations__decide_placement_target_ids(has_after : Bool, has_under : Bool, require_one : Bool) -> @content_and_mutations.GateError { @content_and_mutations.decide_placement_target_ids(has_after, has_under, require_one) }
#export_name("checkRecallUndoAuthor")
pub fn content_and_mutations__check_recall_undo_author(is_recalled : Bool, author_kind : String, author_id : String, principal_kind : String, principal_id : String) -> @content_and_mutations.GateError { @content_and_mutations.check_recall_undo_author(is_recalled, author_kind, author_id, principal_kind, principal_id) }
#export_name("decideMutableMessageAuthorization")
pub fn content_and_mutations__decide_mutable_message_authorization(access : String, principal_kind : String, principal_id : String, author_kind : String, author_id : String, message_kind : String, is_human_read_only : Bool, is_dismissible_problem : Bool) -> @content_and_mutations.MutableMessageAuthDecision { @content_and_mutations.decide_mutable_message_authorization(access, principal_kind, principal_id, author_kind, author_id, message_kind, is_human_read_only, is_dismissible_problem) }
#export_name("buildPutMessageAnnotationJson")
pub fn content_and_mutations__build_put_message_annotation_json(has_previous : Bool, previous_version : Double, previous_created_at : String?, annotation_id : String, namespace_str : String, message_id : String, author_user_id : String, author_label : String, payload_json : String, now : String) -> String { @content_and_mutations.build_put_message_annotation_json(has_previous, previous_version, previous_created_at, annotation_id, namespace_str, message_id, author_user_id, author_label, payload_json, now) }
#export_name("parseLiveAudienceRowJson")
pub fn content_and_mutations__parse_live_audience_row_json(recipient_count : Double, recipient_user_ids_json : String, instance_owner_user_ids_json : String) -> @content_and_mutations.JsonGateResult { @content_and_mutations.parse_live_audience_row_json(recipient_count, recipient_user_ids_json, instance_owner_user_ids_json) }
#export_name("projectRemainingAttentionJson")
pub fn content_and_mutations__project_remaining_attention_json(channel_id : String, unread_count : Double, message_id : String?, kind : String?, timeline_sequence : Double, created_at_iso : String?, kinds : FixedArray[String]) -> String? { @content_and_mutations.project_remaining_attention_json(channel_id, unread_count, message_id, kind, timeline_sequence, created_at_iso, kinds) }
#export_name("buildMessageLiveRoutingJson")
pub fn content_and_mutations__build_message_live_routing_json(channel_id : String, audience_json : String, attention_json : String, summaries_json : String, open_questions_json : String, has_open_questions : Bool) -> String { @content_and_mutations.build_message_live_routing_json(channel_id, audience_json, attention_json, summaries_json, open_questions_json, has_open_questions) }
#export_name("extractAttachmentNamesJson")
pub fn content_and_mutations__extract_attachment_names_json(value_json : String) -> FixedArray[String] { @content_and_mutations.extract_attachment_names_json(value_json) }
#export_name("validateActiveMessagePlacement")
pub fn content_and_mutations__validate_active_message_placement(space_id : String, placement_space_id : String, state : String, shard_id : String?) -> @content_and_mutations.GateError { @content_and_mutations.validate_active_message_placement(space_id, placement_space_id, state, shard_id) }
#export_name("validateSuppliedMessagePlacement")
pub fn content_and_mutations__validate_supplied_message_placement(space_id : String, supplied_space_id : String, placement_epoch : Double) -> @content_and_mutations.GateError { @content_and_mutations.validate_supplied_message_placement(space_id, supplied_space_id, placement_epoch) }
#export_name("buildReplierPresentationJson")
pub fn content_and_mutations__build_replier_presentation_json(snapshot_json : String, has_registration : Bool, registration_json : String) -> String { @content_and_mutations.build_replier_presentation_json(snapshot_json, has_registration, registration_json) }
#export_name("nornDeliveryMessageId")
pub fn content_and_mutations__norn_delivery_message_id(request_ref : String, epoch : Double) -> String { @content_and_mutations.norn_delivery_message_id(request_ref, epoch) }
#export_name("clampNornRescheduleDelayMs")
pub fn content_and_mutations__clamp_norn_reschedule_delay_ms(delay_ms : Double) -> Int32 { @content_and_mutations.clamp_norn_reschedule_delay_ms(delay_ms) }
#export_name("clampNornWaitingLimit")
pub fn content_and_mutations__clamp_norn_waiting_limit(limit : Double) -> Int32 { @content_and_mutations.clamp_norn_waiting_limit(limit) }
#export_name("normalizeNornPersonMention")
pub fn content_and_mutations__normalize_norn_person_mention(label : String?) -> String? { @content_and_mutations.normalize_norn_person_mention(label) }
#export_name("projectNornRequestRowsJson")
pub fn content_and_mutations__project_norn_request_rows_json(rows_json : String) -> String { @content_and_mutations.project_norn_request_rows_json(rows_json) }
#export_name("prepareNornPassWriteJson")
pub fn content_and_mutations__prepare_norn_pass_write_json(write_json : String, existing_request_ids : FixedArray[String]) -> String { @content_and_mutations.prepare_norn_pass_write_json(write_json, existing_request_ids) }
#export_name("projectNornChannelWorkJson")
pub fn content_and_mutations__project_norn_channel_work_json(input_json : String) -> String { @content_and_mutations.project_norn_channel_work_json(input_json) }
#export_name("projectNornHeldRequestJson")
pub fn content_and_mutations__project_norn_held_request_json(row_json : String, has_row : Bool) -> @content_and_mutations.JsonGateResult { @content_and_mutations.project_norn_held_request_json(row_json, has_row) }
#export_name("groupNornOpenQuestionCardsJson")
pub fn content_and_mutations__group_norn_open_question_cards_json(rows_json : String) -> String { @content_and_mutations.group_norn_open_question_cards_json(rows_json) }
#export_name("prepareNornEventDeliveriesEnqueueJson")
pub fn content_and_mutations__prepare_norn_event_deliveries_enqueue_json(deliveries_json : String) -> String { @content_and_mutations.prepare_norn_event_deliveries_enqueue_json(deliveries_json) }
#export_name("projectNornHoldingProgramsJson")
pub fn content_and_mutations__project_norn_holding_programs_json(rows_json : String, source_prefix : String) -> String { @content_and_mutations.project_norn_holding_programs_json(rows_json, source_prefix) }
#export_name("projectNornPageProgramsJson")
pub fn content_and_mutations__project_norn_page_programs_json(rows_json : String) -> String { @content_and_mutations.project_norn_page_programs_json(rows_json) }
#export_name("projectNornWaitingProgramsJson")
pub fn content_and_mutations__project_norn_waiting_programs_json(rows_json : String) -> String { @content_and_mutations.project_norn_waiting_programs_json(rows_json) }
#export_name("projectNornRetirablePageProgramsJson")
pub fn content_and_mutations__project_norn_retirable_page_programs_json(rows_json : String) -> String { @content_and_mutations.project_norn_retirable_page_programs_json(rows_json) }
#export_name("projectNornPersonRequestsJson")
pub fn content_and_mutations__project_norn_person_requests_json(rows_json : String) -> String { @content_and_mutations.project_norn_person_requests_json(rows_json) }
#export_name("projectNornOpenRequestsJson")
pub fn content_and_mutations__project_norn_open_requests_json(rows_json : String) -> String { @content_and_mutations.project_norn_open_requests_json(rows_json) }
#export_name("mapPageBlockKind")
pub fn content_and_mutations__map_page_block_kind(node_type : String, has_norn_kind : Bool) -> String { @content_and_mutations.map_page_block_kind(node_type, has_norn_kind) }
#export_name("boundPageHeadingSlug")
pub fn content_and_mutations__bound_page_heading_slug(slug : String?) -> String? { @content_and_mutations.bound_page_heading_slug(slug) }
#export_name("checkPageBlocksLimits")
pub fn content_and_mutations__check_page_blocks_limits(block_count : Int32, max_blocks : Int32, bodies : FixedArray[String], max_bytes : Int32) -> String? { @content_and_mutations.check_page_blocks_limits(block_count, max_blocks, bodies, max_bytes) }
#export_name("planPageBlockMatchingJson")
pub fn content_and_mutations__plan_page_block_matching_json(existing_json : String, incoming_json : String) -> String { @content_and_mutations.plan_page_block_matching_json(existing_json, incoming_json) }
#export_name("finalizePageBlockDiffJson")
pub fn content_and_mutations__finalize_page_block_diff_json(existing_json : String, incoming_json : String, matching_json : String, positions : FixedArray[String], allocated_ids : FixedArray[String]) -> String { @content_and_mutations.finalize_page_block_diff_json(existing_json, incoming_json, matching_json, positions, allocated_ids) }
#export_name("buildActiveBlocksAfterDiffJson")
pub fn content_and_mutations__build_active_blocks_after_diff_json(existing_json : String, plan_json : String, next_local_seq : Double) -> String { @content_and_mutations.build_active_blocks_after_diff_json(existing_json, plan_json, next_local_seq) }
#export_name("resolvePrimaryPageAuthorJson")
pub fn content_and_mutations__resolve_primary_page_author_json(authors_json : String) -> @content_and_mutations.PagePrimaryAuthor { @content_and_mutations.resolve_primary_page_author_json(authors_json) }
#export_name("buildPageBlockPreviewJson")
pub fn content_and_mutations__build_page_block_preview_json(body : String) -> String { @content_and_mutations.build_page_block_preview_json(body) }
#export_name("extractPageManifestPairsJson")
pub fn content_and_mutations__extract_page_manifest_pairs_json(order_json : String, revisions_json : String) -> String { @content_and_mutations.extract_page_manifest_pairs_json(order_json, revisions_json) }
#export_name("mapStoredPageBlockRowsJson")
pub fn content_and_mutations__map_stored_page_block_rows_json(rows_json : String) -> String { @content_and_mutations.map_stored_page_block_rows_json(rows_json) }
#export_name("buildPageCreatedColumnsJson")
pub fn content_and_mutations__build_page_created_columns_json(created_json : String, next_timeline_seq : Double, next_local_seq : Double) -> String { @content_and_mutations.build_page_created_columns_json(created_json, next_timeline_seq, next_local_seq) }
#export_name("buildPageContainerManifestJson")
pub fn content_and_mutations__build_page_container_manifest_json(ordered_blocks_json : String, changed_block_ids : FixedArray[String], max_blocks : Int32) -> String { @content_and_mutations.build_page_container_manifest_json(ordered_blocks_json, changed_block_ids, max_blocks) }
#export_name("validateRebornBoundedText")
pub fn content_and_mutations__validate_reborn_bounded_text(value : String?, code : String) -> @content_and_mutations.GateError { @content_and_mutations.validate_reborn_bounded_text(value, code) }
#export_name("validateRetainedRepoPoolJson")
pub fn content_and_mutations__validate_retained_repo_pool_json(metadata_json : String) -> @content_and_mutations.JsonGateResult { @content_and_mutations.validate_retained_repo_pool_json(metadata_json) }
#export_name("validateContinuationInputJson")
pub fn content_and_mutations__validate_continuation_input_json(raw_json : String) -> @content_and_mutations.JsonGateResult { @content_and_mutations.validate_continuation_input_json(raw_json) }
#export_name("autoHandoffSuccessorOrderJson")
pub fn content_and_mutations__auto_handoff_successor_order_json(candidates_json : String) -> FixedArray[String] { @content_and_mutations.auto_handoff_successor_order_json(candidates_json) }
#export_name("validateHandoffPreconditions")
pub fn content_and_mutations__validate_handoff_preconditions(same_harness : Bool, routed_as : String?) -> @content_and_mutations.GateError { @content_and_mutations.validate_handoff_preconditions(same_harness, routed_as) }
#export_name("validateManagedWorkspaceRoute")
pub fn content_and_mutations__validate_managed_workspace_route(managed_key : String, canonical_cwd : String?) -> @content_and_mutations.GateError { @content_and_mutations.validate_managed_workspace_route(managed_key, canonical_cwd) }
#export_name("planResumeModelSelectionJson")
pub fn content_and_mutations__plan_resume_model_selection_json(use_runtime_default : Bool, requested_runtime_model : String?, model_resource : String?, preferred_runtime_model : String?, original_runtime_model : String?, switched : String?, returning : Bool, model_aliases_json : String, has_managed : Bool, managed_key : String?, source_managed_key : String?, source_canonical_cwd : String?, has_remote_repo : Bool) -> @content_and_mutations.JsonGateResult { @content_and_mutations.plan_resume_model_selection_json(use_runtime_default, requested_runtime_model, model_resource, preferred_runtime_model, original_runtime_model, switched, returning, model_aliases_json, has_managed, managed_key, source_managed_key, source_canonical_cwd, has_remote_repo) }
#export_name("buildContinuationSpawnWorkspaceJson")
pub fn content_and_mutations__build_continuation_spawn_workspace_json(source_json : String, owner_user_id : String, machine_id : String, host_id : String, has_managed : Bool, managed_key : String?, workspace_display_name : String?, at : String) -> String { @content_and_mutations.build_continuation_spawn_workspace_json(source_json, owner_user_id, machine_id, host_id, has_managed, managed_key, workspace_display_name, at) }
#export_name("projectPredecessorRowJson")
pub fn content_and_mutations__project_predecessor_row_json(row_json : String, placement_space_id : String, channel_id : String, instance_id : String) -> @content_and_mutations.JsonGateResult { @content_and_mutations.project_predecessor_row_json(row_json, placement_space_id, channel_id, instance_id) }
#export_name("classifySwitchTargetState")
pub fn content_and_mutations__classify_switch_target_state(run_status : String, rest_state : String?) -> String { @content_and_mutations.classify_switch_target_state(run_status, rest_state) }
#export_name("validateWakeEffortValue")
pub fn content_and_mutations__validate_wake_effort_value(effort : String) -> @content_and_mutations.GateError { @content_and_mutations.validate_wake_effort_value(effort) }
#export_name("parsePendingSwitchReceiptJson")
pub fn content_and_mutations__parse_pending_switch_receipt_json(entry_json : String, fallback_selected : String) -> String? { @content_and_mutations.parse_pending_switch_receipt_json(entry_json, fallback_selected) }
#export_name("isCandidateSignedOut")
pub fn content_and_mutations__is_candidate_signed_out(harness_login : String?, run_signed_out : Bool, has_run_signed_out_ms : Bool, run_signed_out_ms : Double, has_item_observed_ms : Bool, item_observed_ms : Double) -> Bool { @content_and_mutations.is_candidate_signed_out(harness_login, run_signed_out, has_run_signed_out_ms, run_signed_out_ms, has_item_observed_ms, item_observed_ms) }
#export_name("buildWakeRefusedIdentityJson")
pub fn content_and_mutations__build_wake_refused_identity_json(ordinal : Double, display_name : String?, harness : String?, agent_name : String?, instance_id : String) -> String { @content_and_mutations.build_wake_refused_identity_json(ordinal, display_name, harness, agent_name, instance_id) }
#export_name("buildActivePendingChoiceJson")
pub fn content_and_mutations__build_active_pending_choice_json(kind : String, selected : String, source_message_id : String?, has_receipt : Bool, switch_request_id : String?, receipt_source_msg_id : String?, receipt_target : String?, receipt_previous_value : String?) -> String? { @content_and_mutations.build_active_pending_choice_json(kind, selected, source_message_id, has_receipt, switch_request_id, receipt_source_msg_id, receipt_target, receipt_previous_value) }
#export_name("buildResumeSuccessorMetadataJson")
pub fn content_and_mutations__build_resume_successor_metadata_json(input_json : String) -> String { @content_and_mutations.build_resume_successor_metadata_json(input_json) }
#export_name("mergeSuccessorSpawnPayloadJson")
pub fn content_and_mutations__merge_successor_spawn_payload_json(current_payload_json : String, registration_binding_json : String, runtime_model : String?) -> String { @content_and_mutations.merge_successor_spawn_payload_json(current_payload_json, registration_binding_json, runtime_model) }
