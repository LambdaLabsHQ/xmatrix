#export_name("connectorReceiptMessageId")
pub fn connector_manifests__connector_receipt_message_id(executionMessageId : String, appId : String) -> String { @connector_manifests.connector_receipt_message_id(executionMessageId, appId) }
#export_name("appResultRetentionDays")
pub fn connector_manifests__app_result_retention_days(appId : String) -> Int32? { @connector_manifests.app_result_retention_days(appId) }
#export_name("appResultRetentionNotice")
pub fn connector_manifests__app_result_retention_notice(appId : String) -> String? { @connector_manifests.app_result_retention_notice(appId) }
#export_name("connectorReceiptBody")
pub fn connector_manifests__connector_receipt_body(lines : FixedArray[String]) -> String { @connector_manifests.connector_receipt_body(lines) }
#export_name("parseConnectorReceipt")
pub fn connector_manifests__parse_connector_receipt(body : String) -> FixedArray[@connector_manifests.MbtConnectorReceiptEntry]? { @connector_manifests.parse_connector_receipt(body) }
#export_name("connectorReceiptPreview")
pub fn connector_manifests__connector_receipt_preview(preview : String) -> String? { @connector_manifests.connector_receipt_preview(preview) }
#export_name("proposedValueStr")
pub fn connector_manifests__proposed_value_str(value : String) -> String? { @connector_manifests.proposed_value_str(value) }
#export_name("proposedValueJson")
pub fn connector_manifests__proposed_value_json(rawJson : String) -> String? { @connector_manifests.proposed_value_json(rawJson) }
#export_name("connectorReceiptFixesOfJson")
pub fn connector_manifests__connector_receipt_fixes_of_json(metadataJson : String) -> String { @connector_manifests.connector_receipt_fixes_of_json(metadataJson) }
#export_name("settingAddress")
pub fn connector_manifests__setting_address(providerId : String, remedyKind : String, remedyField : String?) -> String { @connector_manifests.setting_address(providerId, remedyKind, remedyField) }
#export_name("settingAddressFixJson")
pub fn connector_manifests__setting_address_fix_json(address : String) -> String? { @connector_manifests.setting_address_fix_json(address) }
#export_name("connectorFixSettled")
pub fn connector_manifests__connector_fix_settled(remedyKind : String, remedyField : String?, hasConnection : Bool, status : String, lastCheckedAt : String?, hasCredentialFields : Bool, credentialFields : FixedArray[String], askedAt : String) -> Bool { @connector_manifests.connector_fix_settled(remedyKind, remedyField, hasConnection, status, lastCheckedAt, hasCredentialFields, credentialFields, askedAt) }
#export_name("googleIdentityScopes")
pub fn connector_manifests__google_identity_scopes() -> FixedArray[String] { @connector_manifests.google_identity_scopes() }
#export_name("githubPullRequestBlockMessageId")
pub fn connector_manifests__github_pull_request_block_message_id(repository : String, number : Double, channelId : String) -> String { @connector_manifests.github_pull_request_block_message_id(repository, number, channelId) }
#export_name("githubPullRequestStatusLabel")
pub fn connector_manifests__github_pull_request_status_label(state : String, reviewState : String?, releaseLabel : String?, pendingCount : Int32) -> String { @connector_manifests.github_pull_request_status_label(state, reviewState, releaseLabel, pendingCount) }
#export_name("formatGitHubPullRequestStatusBody")
pub fn connector_manifests__format_github_pull_request_status_body(fact : @connector_manifests.MbtGitHubPullRequestStatusFact) -> String { @connector_manifests.format_github_pull_request_status_body(fact) }
#export_name("githubPullRequestFactOfJson")
pub fn connector_manifests__github_pull_request_fact_of_json(metadataJson : String) -> String? { @connector_manifests.github_pull_request_fact_of_json(metadataJson) }
#export_name("normalizeGitHubWorkflowRunName")
pub fn connector_manifests__normalize_github_workflow_run_name(name : String) -> String { @connector_manifests.normalize_github_workflow_run_name(name) }
#export_name("githubCommitRunBlockMessageId")
pub fn connector_manifests__github_commit_run_block_message_id(repository : String, commitSha : String, channelId : String) -> String { @connector_manifests.github_commit_run_block_message_id(repository, commitSha, channelId) }
#export_name("githubStandaloneRunBlockMessageId")
pub fn connector_manifests__github_standalone_run_block_message_id(runId : Double, channelId : String) -> String { @connector_manifests.github_standalone_run_block_message_id(runId, channelId) }
#export_name("githubWorkflowRunGroupStateLabel")
pub fn connector_manifests__github_workflow_run_group_state_label(state : String) -> String { @connector_manifests.github_workflow_run_group_state_label(state) }
#export_name("githubWorkflowRunEntryStatusLabel")
pub fn connector_manifests__github_workflow_run_entry_status_label(status : String, verdict : String?, replacedByRunId : Double) -> String { @connector_manifests.github_workflow_run_entry_status_label(status, verdict, replacedByRunId) }
#export_name("formatGitHubWorkflowRunFactJson")
pub fn connector_manifests__format_github_workflow_run_fact_json(factJson : String) -> String? { @connector_manifests.format_github_workflow_run_fact_json(factJson) }
#export_name("githubWorkflowRunFactOfJson")
pub fn connector_manifests__github_workflow_run_fact_of_json(metadataJson : String) -> String? { @connector_manifests.github_workflow_run_fact_of_json(metadataJson) }
#export_name("parseLegacyGitHubWorkflowRunBodyJson")
pub fn connector_manifests__parse_legacy_github_workflow_run_body_json(body : String) -> String? { @connector_manifests.parse_legacy_github_workflow_run_body_json(body) }
#export_name("sentryPublicIntegrationScopes")
pub fn connector_manifests__sentry_public_integration_scopes() -> FixedArray[String] { @connector_manifests.sentry_public_integration_scopes() }
#export_name("sentryPublicIntegrationProjectWriteScopes")
pub fn connector_manifests__sentry_public_integration_project_write_scopes() -> FixedArray[String] { @connector_manifests.sentry_public_integration_project_write_scopes() }
#export_name("sentryPublicIntegrationProjectAdminScopes")
pub fn connector_manifests__sentry_public_integration_project_admin_scopes() -> FixedArray[String] { @connector_manifests.sentry_public_integration_project_admin_scopes() }
#export_name("normalizeSentryPublicIntegrationScopesJson")
pub fn connector_manifests__normalize_sentry_public_integration_scopes_json(rawJson : String) -> String? { @connector_manifests.normalize_sentry_public_integration_scopes_json(rawJson) }
#export_name("githubRepositoryFeatures")
pub fn connector_manifests__github_repository_features() -> FixedArray[String] { @connector_manifests.github_repository_features() }
#export_name("githubDefaultRepositoryFeatures")
pub fn connector_manifests__github_default_repository_features() -> FixedArray[String] { @connector_manifests.github_default_repository_features() }
#export_name("githubRepositoryFeatureLabel")
pub fn connector_manifests__github_repository_feature_label(feature : String) -> String? { @connector_manifests.github_repository_feature_label(feature) }
#export_name("githubRequiredCapabilities")
pub fn connector_manifests__github_required_capabilities(features : FixedArray[String]) -> FixedArray[String] { @connector_manifests.github_required_capabilities(features) }
#export_name("eventConnectorManifests")
pub fn connector_manifests__event_connector_manifests() -> FixedArray[@connector_manifests.MbtConnectorManifest] { @connector_manifests.event_connector_manifests() }
#export_name("appConnectorProviderManifests")
pub fn connector_manifests__app_connector_provider_manifests() -> FixedArray[@connector_manifests.MbtConnectorManifest] { @connector_manifests.app_connector_provider_manifests() }
#export_name("spaceConnectorManifest")
pub fn connector_manifests__space_connector_manifest() -> @connector_manifests.MbtConnectorManifest { @connector_manifests.space_connector_manifest() }
#export_name("connectorResultPreviewOf")
pub fn connector_manifests__connector_result_preview_of(providerId : String, actionId : String) -> String { @connector_manifests.connector_result_preview_of(providerId, actionId) }
