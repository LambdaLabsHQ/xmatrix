#export_name("buildAdminUserDeletionPreview")
pub fn runtime_policies__build_admin_user_deletion_preview(input : @runtime_policies.MbtDeletionPolicyInput) -> @runtime_policies.MbtDeletionPreview { @runtime_policies.build_admin_user_deletion_preview(input) }
#export_name("adminUserDeletionBlockerFailure")
pub fn runtime_policies__admin_user_deletion_blocker_failure(kind : String, spaceId : String?, name : String?) -> @runtime_policies.MbtDeletionBlockerFailure { @runtime_policies.admin_user_deletion_blocker_failure(kind, spaceId, name) }
#export_name("sanitizeRunLaunchContextWatermarkJson")
pub fn runtime_policies__sanitize_run_launch_context_watermark_json(valueJson : String) -> String? { @runtime_policies.sanitize_run_launch_context_watermark_json(valueJson) }
#export_name("parseAgentInstanceHibernationAttachmentJson")
pub fn runtime_policies__parse_agent_instance_hibernation_attachment_json(valueJson : String, nowMs : Double, normalizedClientPlatform : String?, hasClientPlatform : Bool, normalizedClientReleaseChannel : String?, hasClientReleaseChannel : Bool, isLiveInstanceStatus : Bool, hasPresentation : Bool, sanitizedPresentationJson : String?) -> String? { @runtime_policies.parse_agent_instance_hibernation_attachment_json(valueJson, nowMs, normalizedClientPlatform, hasClientPlatform, normalizedClientReleaseChannel, hasClientReleaseChannel, isLiveInstanceStatus, hasPresentation, sanitizedPresentationJson) }
#export_name("earliestIsoTimestamp")
pub fn runtime_policies__earliest_iso_timestamp(values : FixedArray[String], fallbackNowIso : String) -> String { @runtime_policies.earliest_iso_timestamp(values, fallbackNowIso) }
#export_name("computeLiveOverlayFields")
pub fn runtime_policies__compute_live_overlay_fields(input : @runtime_policies.MbtLiveOverlayInput) -> @runtime_policies.MbtLiveOverlayFields { @runtime_policies.compute_live_overlay_fields(input) }
#export_name("computeSerializeAgentFields")
pub fn runtime_policies__compute_serialize_agent_fields(input : @runtime_policies.MbtSerializeAgentFieldsInput) -> @runtime_policies.MbtSerializeAgentFields { @runtime_policies.compute_serialize_agent_fields(input) }
#export_name("isForbiddenObjectKey")
pub fn runtime_policies__is_forbidden_object_key(key : String) -> Bool { @runtime_policies.is_forbidden_object_key(key) }
#export_name("isConnectorSecretKey")
pub fn runtime_policies__is_connector_secret_key(key : String) -> Bool { @runtime_policies.is_connector_secret_key(key) }
#export_name("findForbiddenObjectKeyJson")
pub fn runtime_policies__find_forbidden_object_key_json(valueJson : String, depth : Int32) -> String? { @runtime_policies.find_forbidden_object_key_json(valueJson, depth) }
#export_name("hasSecretKeyNameJson")
pub fn runtime_policies__has_secret_key_name_json(valueJson : String, depth : Int32) -> Bool { @runtime_policies.has_secret_key_name_json(valueJson, depth) }
#export_name("scrubConnectorSecretsJson")
pub fn runtime_policies__scrub_connector_secrets_json(valueJson : String, depth : Int32) -> String { @runtime_policies.scrub_connector_secrets_json(valueJson, depth) }
#export_name("describeResourceDiffJson")
pub fn runtime_policies__describe_resource_diff_json(httpMethod : String, hasBefore : Bool, beforeJson : String, hasBody : Bool, bodyJson : String) -> String { @runtime_policies.describe_resource_diff_json(httpMethod, hasBefore, beforeJson, hasBody, bodyJson) }
#export_name("buildApprovalPreviewJson")
pub fn runtime_policies__build_approval_preview_json(intent : String?, httpMethod : String, reqPath : String, account : String?, digest : String?, hasBefore : Bool, beforeJson : String, hasBody : Bool, bodyJson : String) -> String { @runtime_policies.build_approval_preview_json(intent, httpMethod, reqPath, account, digest, hasBefore, beforeJson, hasBody, bodyJson) }
#export_name("isSubstantiveChannelEdit")
pub fn runtime_policies__is_substantive_channel_edit(previousBody : String, nextBody : String, hasSequence : Bool, sequence : Int32) -> Bool { @runtime_policies.is_substantive_channel_edit(previousBody, nextBody, hasSequence, sequence) }
#export_name("selectLightweightTextTaskOptions")
pub fn runtime_policies__select_lightweight_text_task_options(catalog : FixedArray[@runtime_policies.MbtTextTaskModelOption], parameters : FixedArray[@runtime_policies.MbtTextTaskHarnessParam], parameterModel : String?) -> @runtime_policies.MbtLightweightTextTaskSelection { @runtime_policies.select_lightweight_text_task_options(catalog, parameters, parameterModel) }
#export_name("parseAgentChannelLiveDeliveryJson")
pub fn runtime_policies__parse_agent_channel_live_delivery_json(valueJson : String, updateJson : String, positionValid : Bool, pubEvidenceJson : String) -> String? { @runtime_policies.parse_agent_channel_live_delivery_json(valueJson, updateJson, positionValid, pubEvidenceJson) }
#export_name("parseHumanChannelLiveDeliveryJson")
pub fn runtime_policies__parse_human_channel_live_delivery_json(valueJson : String, updateJson : String, positionValid : Bool, pubEvidenceJson : String) -> String? { @runtime_policies.parse_human_channel_live_delivery_json(valueJson, updateJson, positionValid, pubEvidenceJson) }
#export_name("createChannelOpenPhaseMetrics")
pub fn runtime_policies__create_channel_open_phase_metrics(mode : String) -> @runtime_policies.MbtChannelOpenPhaseMetrics { @runtime_policies.create_channel_open_phase_metrics(mode) }
#export_name("buildChannelOpenObservationPoint")
pub fn runtime_policies__build_channel_open_observation_point(outcomeRaw : String, versionRaw : String?, totalWallMs : Double, unaccountedWallMs : Double, metrics : @runtime_policies.MbtChannelOpenPhaseMetrics) -> @runtime_policies.MbtAnalyticsPoint { @runtime_policies.build_channel_open_observation_point(outcomeRaw, versionRaw, totalWallMs, unaccountedWallMs, metrics) }
#export_name("encodeConnectorSecretBase64Url")
pub fn runtime_policies__encode_connector_secret_base64url(bytes : Bytes) -> String { @runtime_policies.encode_connector_secret_base64url(bytes) }
#export_name("buildConnectorIngressUrl")
pub fn runtime_policies__build_connector_ingress_url(origin : String, providerId : String, spaceId : String, ingressKey : String) -> String { @runtime_policies.build_connector_ingress_url(origin, providerId, spaceId, ingressKey) }
#export_name("connectorAppPolicyDbConfig")
pub fn runtime_policies__connector_app_policy_db_config(connectionString : String?, shardIdRaw : String?, receipt : Bool) -> @runtime_policies.MbtConnectorAppPolicyDbConfig { @runtime_policies.connector_app_policy_db_config(connectionString, shardIdRaw, receipt) }
#export_name("isLiveRunStatus")
pub fn runtime_policies__is_live_run_status(status : String) -> Bool { @runtime_policies.is_live_run_status(status) }
#export_name("liveRunAdmissionMismatches")
pub fn runtime_policies__live_run_admission_mismatches(entries : FixedArray[@runtime_policies.MbtLiveRunFieldEntry]) -> FixedArray[String] { @runtime_policies.live_run_admission_mismatches(entries) }
#export_name("formatLiveRunAdmissionMismatch")
pub fn runtime_policies__format_live_run_admission_mismatch(prefix : String, entries : FixedArray[@runtime_policies.MbtLiveRunFieldEntry]) -> String? { @runtime_policies.format_live_run_admission_mismatch(prefix, entries) }
#export_name("isRecoverableLaunchFailure")
pub fn runtime_policies__is_recoverable_launch_failure(detail : String) -> Bool { @runtime_policies.is_recoverable_launch_failure(detail) }
#export_name("isOpenApiSecretKey")
pub fn runtime_policies__is_openapi_secret_key(key : String) -> Bool { @runtime_policies.is_openapi_secret_key(key) }
#export_name("validateOpenApiNoSecretsJson")
pub fn runtime_policies__validate_openapi_no_secrets_json(valueJson : String, message : String, depth : Int32) -> String? { @runtime_policies.validate_openapi_no_secrets_json(valueJson, message, depth) }
#export_name("stripOpenApiSecretsJson")
pub fn runtime_policies__strip_openapi_secrets_json(valueJson : String, stripReviewDetails : Bool, depth : Int32) -> String { @runtime_policies.strip_openapi_secrets_json(valueJson, stripReviewDetails, depth) }
#export_name("formatOpenApiOutputText")
pub fn runtime_policies__format_openapi_output_text(hasValue : Bool, cleanedJson : String, emptyFallback : String) -> String { @runtime_policies.format_openapi_output_text(hasValue, cleanedJson, emptyFallback) }
#export_name("splitOpenApiSchemaSelector")
pub fn runtime_policies__split_openapi_schema_selector(selector : String?) -> FixedArray[String] { @runtime_policies.split_openapi_schema_selector(selector) }
#export_name("formatOpenApiOperationList")
pub fn runtime_policies__format_openapi_operation_list(header : String, lines : FixedArray[String], narrowHint : String, limit : Int32) -> String { @runtime_policies.format_openapi_operation_list(header, lines, narrowHint, limit) }
#export_name("inflateAt")
pub fn runtime_policies__inflate_at(input : Bytes, start : Int32) -> @runtime_policies.MbtInflateResult { @runtime_policies.inflate_at(input, start) }
#export_name("okfIsReservedFile")
pub fn runtime_policies__okf_is_reserved_file(path : String) -> Bool { @runtime_policies.okf_is_reserved_file(path) }
#export_name("okfAgentNameSlugRaw")
pub fn runtime_policies__okf_agent_name_slug_raw(normalizedLabel : String) -> String { @runtime_policies.okf_agent_name_slug_raw(normalizedLabel) }
#export_name("okfFormatActor")
pub fn runtime_policies__okf_format_actor(kind : String, id : String, trimmedAgentName : String) -> String { @runtime_policies.okf_format_actor(kind, id, trimmedAgentName) }
#export_name("okfPageDescription")
pub fn runtime_policies__okf_page_description(body : String) -> String? { @runtime_policies.okf_page_description(body) }
#export_name("okfLinkPages")
pub fn runtime_policies__okf_link_pages(body : String, fileKeys : FixedArray[String], fileVals : FixedArray[String]) -> String { @runtime_policies.okf_link_pages(body, fileKeys, fileVals) }
#export_name("okfResolveBundlePath")
pub fn runtime_policies__okf_resolve_bundle_path(fromFile : String, link : String) -> String? { @runtime_policies.okf_resolve_bundle_path(fromFile, link) }
#export_name("okfUnlinkPages")
pub fn runtime_policies__okf_unlink_pages(body : String, file : String, pageKeys : FixedArray[String], pageVals : FixedArray[String]) -> String { @runtime_policies.okf_unlink_pages(body, file, pageKeys, pageVals) }
#export_name("okfConceptDocument")
pub fn runtime_policies__okf_concept_document(page : @runtime_policies.MbtOkfPageConcept, fileKeys : FixedArray[String], fileVals : FixedArray[String]) -> String { @runtime_policies.okf_concept_document(page, fileKeys, fileVals) }
#export_name("okfSplitFrontmatter")
pub fn runtime_policies__okf_split_frontmatter(text : String) -> @runtime_policies.MbtOkfFrontmatterSplit { @runtime_policies.okf_split_frontmatter(text) }
#export_name("okfFrontmatterTitle")
pub fn runtime_policies__okf_frontmatter_title(frontmatter : String?) -> String? { @runtime_policies.okf_frontmatter_title(frontmatter) }
#export_name("okfIndexDocument")
pub fn runtime_policies__okf_index_document(heading : String, entries : FixedArray[@runtime_policies.MbtOkfIndexEntry], root : Bool) -> String { @runtime_policies.okf_index_document(heading, entries, root) }
#export_name("postgresAdminOverviewRolledFactsSql")
pub fn runtime_policies__postgres_admin_overview_rolled_facts_sql(activityGroupsSql : String) -> String { @runtime_policies.postgres_admin_overview_rolled_facts_sql(activityGroupsSql) }
#export_name("postgresAdminOverviewUnrolledFactsSql")
pub fn runtime_policies__postgres_admin_overview_unrolled_facts_sql(activityGroupsSql : String) -> String { @runtime_policies.postgres_admin_overview_unrolled_facts_sql(activityGroupsSql) }
#export_name("buildPostgresAdminOverviewQuery")
pub fn runtime_policies__build_postgres_admin_overview_query(facts : String) -> String { @runtime_policies.build_postgres_admin_overview_query(facts) }
#export_name("postgresAdminOverviewStateQuery")
pub fn runtime_policies__postgres_admin_overview_state_query() -> String { @runtime_policies.postgres_admin_overview_state_query() }
#export_name("admissionRetryDelayMs")
pub fn runtime_policies__admission_retry_delay_ms(retryAfterMs : Double, consecutiveRefusals : Int32, random : Double) -> Double { @runtime_policies.admission_retry_delay_ms(retryAfterMs, consecutiveRefusals, random) }
#export_name("backgroundAdmissionBudget")
pub fn runtime_policies__background_admission_budget(passLimitRaw : String?, stripesRaw : String?) -> @runtime_policies.MbtBackgroundAdmissionBudget { @runtime_policies.background_admission_budget(passLimitRaw, stripesRaw) }
#export_name("admissionStripe")
pub fn runtime_policies__admission_stripe(channelId : String, stripes : Int32) -> Int32 { @runtime_policies.admission_stripe(channelId, stripes) }
#export_name("backgroundAdmissionAcquire")
pub fn runtime_policies__background_admission_acquire(holders : FixedArray[@runtime_policies.MbtBackgroundPermitHolder], limit : Int32, maintenanceLimit : Int32, leaseMs : Double, holder : String, lane : String, now : Double) -> @runtime_policies.MbtBackgroundAcquireResult { @runtime_policies.background_admission_acquire(holders, limit, maintenanceLimit, leaseMs, holder, lane, now) }
#export_name("coordinationSampleRate")
pub fn runtime_policies__coordination_sample_rate(raw : String?) -> Int32 { @runtime_policies.coordination_sample_rate(raw) }
#export_name("coordinationSlowMs")
pub fn runtime_policies__coordination_slow_ms(raw : String?) -> Int32 { @runtime_policies.coordination_slow_ms(raw) }
#export_name("buildMessageCoordinationPoint")
pub fn runtime_policies__build_message_coordination_point(outcome : String, errorCode : String?, durations : @runtime_policies.MbtMessageCoordinationDurations, versionRaw : String?, sampleRateRaw : String?, slowMsRaw : String?, sampled : Bool) -> @runtime_policies.MbtAnalyticsPoint? { @runtime_policies.build_message_coordination_point(outcome, errorCode, durations, versionRaw, sampleRateRaw, slowMsRaw, sampled) }
#export_name("buildChannelReservationCleanupPoint")
pub fn runtime_policies__build_channel_reservation_cleanup_point(outcome : String, deleted : Double, remaining : Double, oldestAgeMs : Double, durationMs : Double, versionRaw : String?) -> @runtime_policies.MbtAnalyticsPoint { @runtime_policies.build_channel_reservation_cleanup_point(outcome, deleted, remaining, oldestAgeMs, durationMs, versionRaw) }
#export_name("buildAgentLaunchCoordinatorPoint")
pub fn runtime_policies__build_agent_launch_coordinator_point(outcome : String, preparedToWakeMs : Double, wakeToClaimMs : Double, claimBatchSize : Double, eligibleCount : Double, oldestEligibleAgeMs : Double, maintainMs : Double, versionRaw : String?) -> @runtime_policies.MbtAnalyticsPoint { @runtime_policies.build_agent_launch_coordinator_point(outcome, preparedToWakeMs, wakeToClaimMs, claimBatchSize, eligibleCount, oldestEligibleAgeMs, maintainMs, versionRaw) }
#export_name("buildSlowMessageCoordinationLog")
pub fn runtime_policies__build_slow_message_coordination_log(outcome : String, errorCode : String?, durations : @runtime_policies.MbtMessageCoordinationDurations) -> @runtime_policies.MbtSlowCoordinationLog { @runtime_policies.build_slow_message_coordination_log(outcome, errorCode, durations) }
#export_name("parseSelectProjectionJson")
pub fn runtime_policies__parse_select_projection_json(expression : String) -> @runtime_policies.MbtSelectParseResult { @runtime_policies.parse_select_projection_json(expression) }
#export_name("applySelectProjectionJson")
pub fn runtime_policies__apply_select_projection_json(valueJson : String, projectionJson : String) -> @runtime_policies.MbtSelectApplyResult { @runtime_policies.apply_select_projection_json(valueJson, projectionJson) }
