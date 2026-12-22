import {
  buildCompletionRoute,
  buildGithubAppInstallRoute,
  buildSpaceAppConnectionsRoute,
  buildWebProxyAgentInstanceRoute,
  deriveHumanConnectionUrlFast,
  expandRouteTemplate,
  normalizeHubUrl as mbtNormalizeHubUrl,
  withRouteFast,
} from "#mbt/authority_mentions";
import type { AppConnectorCompletionDynamicSource } from "./authority-runtime.js";

export const DEFAULT_HUB_URL = "https://xmatrix-hub.xmatrix.sh";

const r = (api: string, template: string, ...args: string[]): string =>
  expandRouteTemplate(api, template, args);

// Routes the Hub serves under `/api` and the web proxy forwards from `/api/xmatrix`.
function sharedApiRoutes<Api extends "/api" | "/api/xmatrix">(api: Api) {
  return {
    space_app_connection: (spaceId: string, providerId: string) =>
      r(api, "/spaces/{0}/app-connections/{1}", spaceId, providerId),
    space_app_connection_check: (spaceId: string, providerId: string) =>
      r(api, "/spaces/{0}/app-connections/{1}/check", spaceId, providerId),
    space_app_connection_credentials: (spaceId: string, providerId: string) =>
      r(api, "/spaces/{0}/app-connections/{1}/credentials", spaceId, providerId),
    channel_connector_action_requests: (channelId: string) =>
      r(api, "/channels/{0}/connector-action-requests", channelId),
    channel_connector_action_request: (channelId: string, requestId: string) =>
      r(api, "/channels/{0}/connector-action-requests/{1}", channelId, requestId),
    space_app_connection_policies: (spaceId: string, providerId: string) =>
      r(api, "/spaces/{0}/app-connections/{1}/policies", spaceId, providerId),
    space_app_connection_oauth_start: (spaceId: string, providerId: string) =>
      r(api, "/spaces/{0}/app-connections/{1}/oauth/start", spaceId, providerId),
    space_app_connection_sentry_install: (spaceId: string) =>
      r(api, "/spaces/{0}/app-connections/sentry/install", spaceId),
    space_app_connection_wecom_install: (spaceId: string) =>
      r(api, "/spaces/{0}/app-connections/wecom/install", spaceId),
    connector_wecom_install_prepare: `${api}/connectors/wecom/install/prepare` as const,
    connector_oauth_complete: `${api}/connectors/oauth/complete` as const,
    space_app_connection_dingtalk_install: (spaceId: string) =>
      r(api, "/spaces/{0}/app-connections/dingtalk/install", spaceId),
    connector_dingtalk_install_prepare: `${api}/connectors/dingtalk/install/prepare` as const,
    space_app_connection_gmail_notifications: (spaceId: string) =>
      r(api, "/spaces/{0}/app-connections/gmail/notifications", spaceId),
    space_app_connection_gmail_mailboxes: (spaceId: string) =>
      r(api, "/spaces/{0}/app-connections/gmail/mailboxes", spaceId),
    space_app_connection_stripe_accounts: (spaceId: string) =>
      r(api, "/spaces/{0}/app-connections/stripe/accounts", spaceId),
    space_app_connection_stripe_account: (spaceId: string, accountId: string) =>
      r(api, "/spaces/{0}/app-connections/stripe/accounts/{1}", spaceId, accountId),
    space_app_connection_cloudflare_logins: (spaceId: string) =>
      r(api, "/spaces/{0}/app-connections/cloudflare/logins", spaceId),
    space_app_connection_cloudflare_login: (spaceId: string, loginId: string) =>
      r(api, "/spaces/{0}/app-connections/cloudflare/logins/{1}", spaceId, loginId),
    space_app_connection_x_accounts: (spaceId: string) =>
      r(api, "/spaces/{0}/app-connections/x/accounts", spaceId),
    space_app_connection_x_account: (spaceId: string, accountId: string) =>
      r(api, "/spaces/{0}/app-connections/x/accounts/{1}", spaceId, accountId),
    space_app_connection_google_picker: (spaceId: string) =>
      r(api, "/spaces/{0}/app-connections/google/picker", spaceId),
    space_app_connection_teams_link: (spaceId: string) =>
      r(api, "/spaces/{0}/app-connections/teams/link", spaceId),
    space_app_connection_googlechat_link: (spaceId: string) =>
      r(api, "/spaces/{0}/app-connections/googlechat/link", spaceId),
    space_app_connection_github_installations: (spaceId: string) =>
      r(api, "/spaces/{0}/app-connections/github/installations", spaceId),
    space_app_connection_github_installation: (spaceId: string, installationId: string) =>
      r(api, "/spaces/{0}/app-connections/github/installations/{1}", spaceId, installationId),
    space_app_connection_feishu_link: (spaceId: string) =>
      r(api, "/spaces/{0}/app-connections/feishu/link", spaceId),
    space_app_connection_telegram_link: (spaceId: string) =>
      r(api, "/spaces/{0}/app-connections/telegram/link", spaceId),
    connector_oauth_providers: `${api}/connectors/oauth/providers` as const,
    space_app_connection_completion: (
      spaceId: string,
      providerId: string,
      source: AppConnectorCompletionDynamicSource,
      channelId: string,
      parent?: string
    ) => buildCompletionRoute(api, spaceId, providerId, source, channelId, parent ?? ""),
    space_app_executions: (spaceId: string) =>
      r(api, "/spaces/{0}/app-executions", spaceId),
    /** Runs a failed read again as the person asking, with its original result visibility. */
    space_app_execution_retry: (spaceId: string, executionId: string) =>
      r(api, "/spaces/{0}/app-executions/{1}/retry", spaceId, executionId),
    github_app_install: (
      spaceId: string,
      options?: { mode?: "add" | "manage" | "install" | "account"; installationId?: string }
    ) => buildGithubAppInstallRoute(api, spaceId, options?.mode ?? "", options?.installationId ?? ""),
    me_profile: `${api}/me/profile` as const,
    /** Where this person is signed in, and ending any of it. */
    me_sessions: `${api}/me/sessions` as const,
    /** This account's diagnostics consent: its signup regime, its explicit choice, and this request's regime. */
    me_diagnostics: `${api}/me/diagnostics` as const,
    /** This account's preselected Codex live voice name (or null for Codex's default voice). */
    me_codex_voice: `${api}/me/codex-voice` as const,
    /** Where a new account came from, recorded once (signup-source.ts). */
    me_signup_source: `${api}/me/signup-source` as const,
    me_session_revoke: `${api}/me/sessions/revoke` as const,
    me_sessions_revoke_others: `${api}/me/sessions/revoke-others` as const,
    account_deletion: `${api}/account-deletion` as const,
    channel_deletion: (spaceId: string, channelId: string) =>
      r(api, "/spaces/{0}/channels/{1}/deletion", spaceId, channelId),
    account_deletion_status: `${api}/account-deletion/status` as const,
    account_deletion_cancel: `${api}/account-deletion/cancel` as const,
    account_deletion_leave: `${api}/account-deletion/leave-space` as const,
    account_deletion_close: `${api}/account-deletion/close-space` as const,
    me_avatar: `${api}/me/avatar` as const,
    /** The Space's GitHub connector authorizes the repos; directories are the caller's own. */
    space_launch_targets: (spaceId: string) =>
      r(api, "/spaces/{0}/launch-targets", spaceId),
    /** Read-only Jev launch preview while composing a message in this Space. */
    space_launch_preview: (spaceId: string) =>
      r(api, "/spaces/{0}/launch-preview", spaceId),
    space_member_permissions: (spaceId: string) =>
      r(api, "/spaces/{0}/member-permissions", spaceId),
    machine_daemons: `${api}/machine-daemons` as const,
    /** The owner asks one of their Machines for a redacted tail of its daemon log, to preview for support. */
    machine_log_excerpts: `${api}/machine-daemons/log-excerpts` as const,
    machine_log_excerpt: (controlId: string) =>
      r(api, "/machine-daemons/log-excerpts/{0}", controlId),
    /** Live Codex voice availability and signaling for the signed-in owner's own Codex Machine in this Space. */
    space_codex_voice_status: (spaceId: string) =>
      r(api, "/spaces/{0}/voice/codex/status", spaceId),
    space_codex_voice_actions: (spaceId: string) =>
      r(api, "/spaces/{0}/voice/codex/actions", spaceId),
    space_codex_voice_action: (spaceId: string, controlId: string) =>
      r(api, "/spaces/{0}/voice/codex/actions/{1}", spaceId, controlId),
    agent_instances: `${api}/agent-instances` as const,
    /** The Norn program a message carries, for whoever can read its conversation: how it stands and what it does next. */
    space_norn_program: (spaceId: string, programId: string) =>
      r(api, "/spaces/{0}/norn-programs/{1}", spaceId, programId),
    /** A Norn request by its reference, for whoever can read its conversation: what a `request:<ref>` shows. */
    space_norn_request: (spaceId: string, requestRef: string) =>
      r(api, "/spaces/{0}/norn-requests/{1}", spaceId, requestRef),
    /** The open Norn requests the caller, a person, holds in a Space: what waits on them, for the Overview. */
    space_norn_requests: (spaceId: string) =>
      r(api, "/spaces/{0}/norn-requests", spaceId),
    /** The person a Norn request was delivered to answers it, from its card. */
    channel_norn_request_answer: (channelId: string, requestRef: string) =>
      r(api, "/channels/{0}/norn-requests/{1}/answer", channelId, requestRef),
    /** The person a Norn request was delivered to delegates it from its card, to someone who answers it for them. */
    channel_norn_request_delegate: (channelId: string, requestRef: string) =>
      r(api, "/channels/{0}/norn-requests/{1}/delegate", channelId, requestRef),
    /** The person who delegated a Norn request takes it back while it is open. */
    channel_norn_request_reclaim: (channelId: string, requestRef: string) =>
      r(api, "/channels/{0}/norn-requests/{1}/reclaim", channelId, requestRef),
    /** A person revises an already-settled Norn question card in place and wakes the asking Agent. */
    channel_norn_request_reopen: (channelId: string, requestRef: string) =>
      r(api, "/channels/{0}/norn-requests/{1}/reopen", channelId, requestRef),
    space_admission_policy: (spaceId: string) =>
      r(api, "/spaces/{0}/admission-policy", spaceId),
    /** A settings card's settings as its viewer sees them (GET), and one of them made on it (PUT). */
    channel_reply_recovery: (channelId: string, bindingId: string) =>
      r(api, "/channels/{0}/executions/{1}/recover-reply", channelId, bindingId),
    container_blocks: (spaceId: string, containerId: string) =>
      r(api, "/spaces/{0}/containers/{1}/blocks", spaceId, containerId),
    container_block: (spaceId: string, containerId: string, blockId: string) =>
      r(api, "/spaces/{0}/containers/{1}/blocks/{2}", spaceId, containerId, blockId),
    channel_settings_card: (channelId: string, messageId: string) =>
      r(api, "/channels/{0}/settings-cards/{1}", channelId, messageId),
    push_config: `${api}/push/config` as const,
    push_devices: `${api}/push/devices` as const,
    push_device: (deviceId: string) => r(api, "/push/devices/{0}", deviceId),
    workspaces: `${api}/workspaces` as const,
    status: `${api}/status` as const,
    spaces: `${api}/spaces` as const,
    space: (spaceId: string) => r(api, "/spaces/{0}", spaceId),
    space_restore: (spaceId: string) => r(api, "/spaces/{0}/restore", spaceId),
    space_welcome: (spaceId: string) => r(api, "/spaces/{0}/welcome", spaceId),
    space_standby_prepare: (spaceId: string) =>
      r(api, "/spaces/{0}/standby-collaborator/prepare", spaceId),
    space_standby_collaborator: (spaceId: string) =>
      r(api, "/spaces/{0}/standby-collaborator", spaceId),
    space_deletions: `${api}/space-deletions` as const,
    personal_space: `${api}/personal-space` as const,
    setup_intents: `${api}/setup-intents` as const,
    setup_intent: (intentId: string) => r(api, "/setup-intents/{0}", intentId),
    setup_intent_approve: (intentId: string) =>
      r(api, "/setup-intents/{0}/approve", intentId),
    setup_intent_decline: (intentId: string) =>
      r(api, "/setup-intents/{0}/decline", intentId),
    space_billing: (spaceId: string) => r(api, "/spaces/{0}/billing", spaceId),
    space_billing_redeem: (spaceId: string) =>
      r(api, "/spaces/{0}/billing/redeem", spaceId),
    space_billing_checkout: (spaceId: string) =>
      r(api, "/spaces/{0}/billing/checkout", spaceId),
    space_billing_credit_checkout: (spaceId: string) =>
      r(api, "/spaces/{0}/billing/credits/checkout", spaceId),
    space_billing_credit_reconcile: (spaceId: string) =>
      r(api, "/spaces/{0}/billing/credits/reconcile", spaceId),
    space_billing_portal: (spaceId: string) =>
      r(api, "/spaces/{0}/billing/portal", spaceId),
    space_billing_reconcile: (spaceId: string) =>
      r(api, "/spaces/{0}/billing/reconcile", spaceId),
    space_billing_apple: (spaceId: string) =>
      r(api, "/spaces/{0}/billing/apple", spaceId),
    space_billing_google_play: (spaceId: string) =>
      r(api, "/spaces/{0}/billing/google-play", spaceId),
    space_billing_apple_prepare: (spaceId: string) =>
      r(api, "/spaces/{0}/billing/apple/prepare", spaceId),
    space_billing_google_play_prepare: (spaceId: string) =>
      r(api, "/spaces/{0}/billing/google-play/prepare", spaceId),
    space_billing_apple_reconcile: (spaceId: string) =>
      r(api, "/spaces/{0}/billing/apple/reconcile", spaceId),
    space_billing_google_play_reconcile: (spaceId: string) =>
      r(api, "/spaces/{0}/billing/google-play/reconcile", spaceId),
    /** Starts an Agent session that refreshes one Channel About. */
    space_channel_about: (spaceId: string) =>
      r(api, "/spaces/{0}/channel-about", spaceId),
    space_locale_preference: (spaceId: string) =>
      r(api, "/spaces/{0}/locale-preference", spaceId),
    space_channel_view_preference: (spaceId: string) =>
      r(api, "/spaces/{0}/channel-view-preference", spaceId),
    space_members: (spaceId: string) => r(api, "/spaces/{0}/members", spaceId),
    space_member: (spaceId: string, userId: string) =>
      r(api, "/spaces/{0}/members/{1}", spaceId, userId),
    space_invites: (spaceId: string) => r(api, "/spaces/{0}/invites", spaceId),
    space_join: (spaceId: string) => r(api, "/spaces/{0}/join", spaceId),
    space_join_requests: (spaceId: string) =>
      r(api, "/spaces/{0}/join-requests", spaceId),
    channel_transfer_proposals: (channelId: string) =>
      r(api, "/channels/{0}/transfer-proposals", channelId),
    machine_rejoin: (machineId: string) =>
      r(api, "/machines/{0}/rejoin", machineId),
    machine_name: (machineId: string) =>
      r(api, "/machines/{0}/name", machineId),
    /** The owner reads one Machine's load history; `range` is one of 1h, 24h, 7d, 30d, 90d. */
    machine_resource_history: (machineId: string) =>
      r(api, "/machines/{0}/resource-history", machineId),
    machine_auto_assign: (machineId: string) =>
      r(api, "/machines/{0}/auto-assign", machineId),
    machine: (machineId: string) => r(api, "/machines/{0}", machineId),
    space_channel_transfers: (spaceId: string) =>
      r(api, "/spaces/{0}/channel-transfers", spaceId),
    channel_transfer_ack: (spaceId: string, proposalId: string) =>
      r(api, "/spaces/{0}/channel-transfers/{1}/ack", spaceId, proposalId),
    space_join_request_decide: (spaceId: string, requestId: string) =>
      r(api, "/spaces/{0}/join-requests/{1}/decide", spaceId, requestId),
    space_invite_emails: (spaceId: string) =>
      r(api, "/spaces/{0}/invite-emails", spaceId),
    space_app_connections: (spaceId: string, channelId?: string) =>
      buildSpaceAppConnectionsRoute(api, spaceId, channelId ?? ""),
    space_agent_registrations: (spaceId: string) =>
      r(api, "/spaces/{0}/agent-registrations", spaceId),
    space_agent_registration_command: (spaceId: string) =>
      r(api, "/spaces/{0}/agent-registrations/commands", spaceId),
    space_agent_registration_query: (spaceId: string) =>
      r(api, "/spaces/{0}/agent-registrations/query", spaceId),
    space_harness_profile_command: (spaceId: string) =>
      r(api, "/spaces/{0}/agent-registrations/profiles", spaceId),
    agent_environment_command: `${api}/agent-environments/commands` as const,
    agent_environment_query: `${api}/agent-environments/query` as const,
    space_invite: (token: string) => r(api, "/space-invites/{0}", token),
    space_invite_accept: (token: string) =>
      r(api, "/space-invites/{0}/accept", token),
    channels: `${api}/channels` as const,
    channel_catalog_page: `${api}/channels/page` as const,
    message_search: `${api}/messages/search` as const,
    search_rerank: `${api}/search/rerank` as const,
    channel_catalog_resolve: `${api}/channels/resolve` as const,
    channel_open: `${api}/channels/open` as const,
    channel_tails: `${api}/channels/tails` as const,
    channel: (channelId: string) => r(api, "/channels/{0}", channelId),
    channel_history: (channelId: string) =>
      r(api, "/channels/{0}/history", channelId),
    channel_outline: (channelId: string) =>
      r(api, "/channels/{0}/outline", channelId),
    channel_evaluation_traces: (channelId: string) =>
      r(api, "/channels/{0}/evaluation-traces", channelId),
    channel_read: (channelId: string) =>
      r(api, "/channels/{0}/read", channelId),
    channel_join: (channelId: string) =>
      r(api, "/channels/{0}/join", channelId),
    channel_leave: (channelId: string) =>
      r(api, "/channels/{0}/leave", channelId),
    channel_space_flows: (channelId: string) =>
      r(api, "/channels/{0}/space-flows", channelId),
    channel_subscriptions: (channelId: string) =>
      r(api, "/channels/{0}/subscriptions", channelId),
    channel_subscription: (channelId: string, relationId: string) =>
      r(api, "/channels/{0}/subscriptions/{1}", channelId, relationId),
    channel_messages: (channelId: string) =>
      r(api, "/channels/{0}/messages", channelId),
    channel_agent_launches: (channelId: string) =>
      r(api, "/channels/{0}/agent-launches/query", channelId),
    channel_quota_retry: (channelId: string, retryId: string) =>
      r(api, "/channels/{0}/quota-retries/{1}", channelId, retryId),
    channel_page_edits: (channelId: string) =>
      r(api, "/channels/{0}/page-edits/query", channelId),
    channel_memory_cursor_trail: (channelId: string) =>
      r(api, "/channels/{0}/memory-cursor-trail", channelId),
    channel_message_decision_evidence: (channelId: string, messageId: string) =>
      r(api, "/channels/{0}/messages/{1}/decision-evidence", channelId, messageId),
    channel_message_connector_result: (channelId: string, messageId: string) =>
      r(api, "/channels/{0}/messages/{1}/connector-result", channelId, messageId),
    channel_connector_results: (channelId: string) =>
      r(api, "/channels/{0}/connector-results/query", channelId),
    agent_launch_retry: (launchId: string) =>
      r(api, "/agent-launches/{0}/retry", launchId),
    channel_message_launch_anyway: (channelId: string, messageId: string) =>
      r(api, "/channels/{0}/messages/{1}/launch-anyway", channelId, messageId),
    channel_message_launch_choice: (channelId: string, messageId: string) =>
      r(api, "/channels/{0}/messages/{1}/launch-choice", channelId, messageId),
    channel_message: (channelId: string, messageId: string) =>
      r(api, "/channels/{0}/messages/{1}", channelId, messageId),
    channel_message_reactions: (channelId: string, messageId: string) =>
      r(api, "/channels/{0}/messages/{1}/reactions", channelId, messageId),
    channel_message_attachments: (channelId: string, messageId: string) =>
      r(api, "/channels/{0}/messages/{1}/attachments", channelId, messageId),
    channel_message_revisions: (channelId: string, messageId: string) =>
      r(api, "/channels/{0}/messages/{1}/revisions", channelId, messageId),
    channel_message_settled_ops: (channelId: string, messageId: string) =>
      r(api, "/channels/{0}/messages/{1}/settled-ops", channelId, messageId),
    channel_message_undo: (channelId: string, messageId: string) =>
      r(api, "/channels/{0}/messages/{1}/undo", channelId, messageId),
    channel_block_answer: (channelId: string, blockId: string) =>
      r(api, "/channels/{0}/blocks/{1}/answer", channelId, blockId),
    channel_block_yjs: (channelId: string, blockId: string) =>
      r(api, "/channels/{0}/blocks/{1}/yjs", channelId, blockId),
    channel_collaborators_reconcile: (channelId: string) =>
      r(api, "/channels/{0}/collaborators/reconcile", channelId),
    channel_document: (channelId: string) =>
      r(api, "/channels/{0}/document", channelId),
    channel_document_session: (channelId: string) =>
      r(api, "/channels/{0}/document/session", channelId),
    channel_document_media: (channelId: string, file: string) =>
      r(api, "/channels/{0}/document/media/{1}", channelId, file),
    channel_document_file: (channelId: string, file: string) =>
      r(api, "/channels/{0}/document/files/{1}", channelId, file),
    channel_document_comments: (channelId: string) =>
      r(api, "/channels/{0}/document/comments", channelId),
    channel_document_comment_attachment: (channelId: string, commentId: string, attachmentId: string) =>
      r(api, "/channels/{0}/document/comments/{1}/attachments/{2}", channelId, commentId, attachmentId),
    channel_document_comment: (channelId: string, commentId: string) =>
      r(api, "/channels/{0}/document/comments/{1}", channelId, commentId),
    channel_document_transactions: (channelId: string) =>
      r(api, "/channels/{0}/document/transactions", channelId),
    channel_document_transactions_undo: (channelId: string) =>
      r(api, "/channels/{0}/document/transactions/undo", channelId),
    migrations_slack: `${api}/migrations/slack` as const,
    slack_oauth_start: `${api}/migrations/slack/oauth/start` as const,
    slack_oauth_approve: `${api}/migrations/slack/oauth/approve` as const,
    slack_oauth_token: `${api}/migrations/slack/oauth/token` as const,
    migrations_notion_prepare: `${api}/migrations/notion/prepare` as const,
    migrations_notion_discover: `${api}/migrations/notion/discover` as const,
    migrations_notion_import_batch: `${api}/migrations/notion/import-batch` as const,
    migrations_notion_sync_pages: `${api}/migrations/notion/sync-pages` as const,
    migrations_notion_media: `${api}/migrations/notion/media` as const,
    migrations_notion_oauth_start: `${api}/migrations/notion/oauth/start` as const,
    migrations_notion_oauth_complete: `${api}/migrations/notion/oauth/complete` as const,
    page_file: (spaceId: string, pageId: string, file: string) =>
      r(api, "/spaces/{0}/pages/{1}/files/{2}", spaceId, pageId, file),
    observable_events: `${api}/observable/events` as const,
    trace_instance_events: (instanceId: string) =>
      r(api, "/trace/instances/{0}/events", instanceId),
    channel_pending_cross_space_reads: (channelId: string) =>
      r(api, "/channels/{0}/cross-space-read-grants/pending", channelId),
    cross_space_read_grant: (spaceId: string, grantId: string) =>
      r(api, "/spaces/{0}/cross-space-read-grants/{1}", spaceId, grantId),
    cross_space_read_grant_decision: (spaceId: string, grantId: string) =>
      r(api, "/spaces/{0}/cross-space-read-grants/{1}/decision", spaceId, grantId),
    channel_support_handoffs: (channelId: string) =>
      r(api, "/channels/{0}/support-handoffs", channelId),
    support_handoff: (spaceId: string, grantId: string) =>
      r(api, "/spaces/{0}/support-handoffs/{1}", spaceId, grantId),
    support_handoff_part: (spaceId: string, grantId: string, part: "messages" | "diagnostics" | "logs") =>
      r(api, "/spaces/{0}/support-handoffs/{1}/{!2}", spaceId, grantId, part),
    support_handoff_revoke: (spaceId: string, grantId: string) =>
      r(api, "/spaces/{0}/support-handoffs/{1}/revoke", spaceId, grantId),
    support_handoff_replies: (spaceId: string, grantId: string) =>
      r(api, "/spaces/{0}/support-handoffs/{1}/replies", spaceId, grantId),
    observable_onboarding_step: `${api}/observable/onboarding-step` as const,
    observable_startup_timing: `${api}/observable/startup-timing` as const,
    observable_channel_switch_timing: `${api}/observable/channel-switch-timing` as const,
    observable_desktop_daemon_failure: `${api}/observable/desktop-daemon-failure` as const,
    assistant_memory: `${api}/assistant-memory` as const,
    shared_memory: `${api}/shared-memory` as const,
    channel_annotations: (channelId: string) =>
      r(api, "/channels/{0}/annotations", channelId),
    share_resolve: (kind: "page" | "channel", publicId: string) =>
      r(api, "/share/resolve/{!0}/{1}", kind, publicId),
    page_short_reader: (publicId: string) =>
      r(api, "/pages/{0}/reader", publicId),
    page_short_reader_media: (publicId: string, file: string) =>
      r(api, "/pages/{0}/reader/media/{1}", publicId, file),
    channel_short_reader: (publicId: string) =>
      r(api, "/channels/{0}/reader", publicId),
  };
}

/** Where an app's Google or GitHub sign-in comes back to the Hub before the app gets its code. */
export const APP_SIGN_IN_FINISH_PATH = "/api/auth/app/finish";

export const HUB_ROUTES = {
  ...sharedApiRoutes("/api"),
  // These are Hub-only endpoints. There is no browser proxy for them.
  daemon_control: `/api/daemon/control` as const,
  daemon_control_result: `/api/daemon/control-result` as const,
  daemon_execution_report: `/api/daemon/executions/report` as const,
  automations: `/api/automations` as const,
  automation: (automationId: string) => r("/api", "/automations/{0}", automationId),
  automation_pause: (automationId: string) => r("/api", "/automations/{0}/pause", automationId),
  automation_resume: (automationId: string) => r("/api", "/automations/{0}/resume", automationId),
  relay_v2_client_projection_readiness: `/api/relay-v2/projection/readiness` as const,
  relay_v2_projection_manifest_bootstrap: `/api/relay-v2/projection/manifest/bootstrap` as const,
  relay_v2_projection_manifest_refresh: `/api/relay-v2/projection/manifest/refresh` as const,
  relay_v2_projection_redactions: `/api/relay-v2/projection/redactions` as const,
  relay_v2_projection_root_capability: `/api/relay-v2/projection/root-capability` as const,
  relay_v2_projection_object_capability: `/api/relay-v2/projection/object-capability` as const,
  relay_v2_private_r2: `/api/relay-v2/private-r2` as const,
  context_feed: `/api/context/feed` as const,
  login: "/api/auth/cli/login",
  otp_verify: "/api/auth/cli/otp-verify",
  device_start: "/api/auth/cli/device/start",
  device_approve: "/api/auth/cli/device/approve",
  device_token: "/api/auth/cli/device/token",
  /** What a waiting request says about itself; both of its codes name it. */
  device_describe: "/api/auth/cli/device/describe",
  /** The person in the browser says a waiting request is not theirs. */
  device_decline: "/api/auth/cli/device/decline",
  exchange_session: "/api/auth/cli/exchange-session",
  /** A signed-out app or terminal ends the session its refresh token names. */
  sign_out: "/api/auth/cli/sign-out",
  /** An app opens this in the system sign-in sheet or browser to sign in at Google or GitHub. */
  app_sign_in_start: "/api/auth/app/start",
  app_sign_in_finish: APP_SIGN_IN_FINISH_PATH,
  /** The app trades its one-time code and PKCE verifier for a session. */
  app_sign_in_token: "/api/auth/app/token",
  /** Silent Chrome extension sign-in from the browser's existing web session cookie. */
  extension_sign_in_session: "/api/auth/extension/session",
  /** Authenticated Web `/login` mints a one-time PKCE code for the Chrome extension. */
  extension_sign_in_authorize: "/api/auth/extension/authorize",
  refresh: "/api/auth/refresh",
  me: "/api/auth/me",
  /** Unauthenticated read; see human-avatar.ts for why a face is public. */
  human_avatar: (objectPath: string) => r("/api", "/avatars/{!0}", objectPath),
  /** The owner asks one of their Machines to install, update or reconfigure a harness. */
  machine_harness_actions: "/api/machine-daemons/harness-actions",
  machine_harness_action: (controlId: string) =>
    r("/api", "/machine-daemons/harness-actions/{0}", controlId),
  /** The owner's view saw a Machine's CLI behind: its daemon checks for an update now. */
  machine_cli_update_check: "/api/machine-daemons/cli-update-check",
  machine_worktree_actions: "/api/machine-daemons/worktree-actions",
  machine_worktree_action: (controlId: string) =>
    r("/api", "/machine-daemons/worktree-actions/{0}", controlId),
  machine_daemon_credentials: "/api/machine-daemon-credentials",
  machine_daemon_migration_fence: "/api/machine-daemon/migration-fence",
  machine_daemon_workspaces: "/api/machine-daemon/workspaces",
  machine_daemon_agent_run_token: "/api/machine-daemon/agent-runs/token",
  machine_daemon_github_repository_token: "/api/machine-daemon/github/repository-token",
  machine_daemon_run_checkout: "/api/machine-daemon/runs/checkout",
  /** Successor daemon requests a zero-storage E2EE rendezvous pipe when direct P2P TCP cannot connect. */
  machine_daemon_handoff_relay: "/api/machine-daemon/handoff-relay",
  /** Ephemeral zero-storage binary WebSocket pipe pairing sender and receiver daemons. */
  machine_daemon_handoff_pipe: "/ws/handoff-pipe",
  /** An Agent Run saves a credential it holds into its Space. */
  secrets: "/api/secrets",
  run_secrets: "/api/run-secrets",
  /** An Agent Run reads its Channel's connected apps and their commands. */
  connector_usage: "/api/connectors/usage",
  /** Synchronous private read; the authenticated calling Run alone gets its result. */
  connector_call: "/api/connectors/call",
  /** An Agent reads a page through its Human owner's browser (the Chrome extension's side panel). */
  browser_read: "/api/browser/read",
  /** The open Norn requests an Agent Run holds or waits on. */
  norn_requests: "/api/norn/requests",
  /** The Run that holds a Norn request answers it. */
  norn_request_answer: "/api/norn/requests/answer",
  /** The Run that holds a Norn request delegates it to someone who answers it for them. */
  norn_request_delegate: "/api/norn/requests/delegate",
  /** The Run whose Instance asked a question with a command calls it off. */
  norn_request_call_off: "/api/norn/requests/call-off",
  /** An Agent Run asks a person or an Agent something, as a Norn program it becomes the author of. */
  norn_request_ask: "/api/norn/requests/ask",
  space_secrets: (spaceId: string) => r("/api", "/spaces/{0}/secrets", spaceId),
  space_secret: (spaceId: string, secretRef: string) =>
    r("/api", "/spaces/{0}/secrets/{1}", spaceId, secretRef),
  secret_requests: "/api/secret-requests",
  secret_request_fulfill: "/api/secret-requests/fulfill",
  secret_request_status: "/api/secret-requests/status",
  /** An Agent Run asks a Machine's owner, on a card in its Channel, to sign a harness in there. */
  harness_sign_in_requests: "/api/harness-sign-in-requests",
  /** An Agent Run asks, on a card in its Channel, for settings only a person can make (docs/design/settings-cards.md). */
  settings_requests: "/api/settings-requests",
  settings_request_status: "/api/settings-requests/status",
  daemon_command_lease_renew: "/api/daemon/command-lease/renew",
  daemon_command_admit_authorize: "/api/daemon/command-admit-authorize",
  daemon_spawn_intents: "/api/daemon/spawn-intents",
  daemon_spawn_result: "/api/daemon/spawn-result",
  automation_cancel_execution: (automationId: string) =>
    r("/api", "/automations/{0}/cancel-execution", automationId),
  agent_instance: (spaceId: string, channelId: string, instanceId: string) =>
    r("/api", "/spaces/{0}/channels/{1}/agent-instances/{2}", spaceId, channelId, instanceId),
  setup_intent_machine: (intentId: string) =>
    r("/api", "/setup-intents/{0}/machine", intentId),
  stripe_billing_webhook: "/api/billing/stripe/webhook",
  /** What waits on the signed-in person, in every Space: the few Channels that have any, never the catalog. */
  channel_attention: "/api/channels/attention",
  slack_oauth_callback: "/api/migrations/slack/oauth/callback",
  cross_space_read_requests: "/api/cross-space-read/requests",
  observable_client_metrics: "/api/observable/client-metrics",
  agent_run_turn_timing: "/api/agent-runs/turn-timing",
  channel_annotation: (channelId: string, annotationId: string) =>
    r("/api", "/channels/{0}/annotations/{1}", channelId, annotationId),
  /** Pages (docs/design/pages-and-conversations.md): the tree and everything under one page. */
  space_pages: (spaceId: string, subpath = "") =>
    r("/api", "/spaces/{0}/pages{?!1}", spaceId, subpath),
  space_page_migration: (spaceId: string, subpath = "") =>
    r("/api", "/spaces/{0}/page-migration{?!1}", spaceId, subpath),
  space_governance: (spaceId: string, subpath = "") =>
    r("/api", "/spaces/{0}/governance{?!1}", spaceId, subpath),
  space_page_links: (spaceId: string, subpath = "") =>
    r("/api", "/spaces/{0}/page-links{?!1}", spaceId, subpath),
  /** The pictures of people and Agent Instances (faces.ts), read by id. */
  space_faces: (spaceId: string, subpath = "") =>
    r("/api", "/spaces/{0}/faces{?!1}", spaceId, subpath),
} as const;

export const WEB_PROXY_ROUTES = {
  ...sharedApiRoutes("/api/xmatrix"),
  space_pages: (spaceId: string) => r("/api/xmatrix", "/spaces/{0}/pages", spaceId),
  space_page: (spaceId: string, pageId: string) =>
    r("/api/xmatrix", "/spaces/{0}/pages/{1}", spaceId, pageId),
  space_page_history: (spaceId: string, pageId: string) =>
    r("/api/xmatrix", "/spaces/{0}/pages/{1}/history", spaceId, pageId),
  space_page_recent_changes: (spaceId: string, pageId: string) =>
    r("/api/xmatrix", "/spaces/{0}/pages/{1}/recent-changes", spaceId, pageId),
  space_page_read: (spaceId: string, pageId: string) =>
    r("/api/xmatrix", "/spaces/{0}/pages/{1}/read", spaceId, pageId),
  space_page_live: (spaceId: string, pageId: string) =>
    r("/api/xmatrix", "/spaces/{0}/pages/{1}/live", spaceId, pageId),
  space_page_promote: (spaceId: string, pageId: string, revision: number) =>
    r("/api/xmatrix", "/spaces/{0}/pages/{1}/revisions/{!2}/promote", spaceId, pageId, String(revision)),
  space_page_links: (spaceId: string) => r("/api/xmatrix", "/spaces/{0}/page-links", spaceId),
  space_faces: (spaceId: string) => r("/api/xmatrix", "/spaces/{0}/faces", spaceId),
  space_page_migration: (spaceId: string) =>
    r("/api/xmatrix", "/spaces/{0}/page-migration", spaceId),
  space_governance: (spaceId: string) => r("/api/xmatrix", "/spaces/{0}/governance", spaceId),
  login: "/api/xmatrix/login",
  otp_verify: "/api/xmatrix/otp-verify",
  cli_exchange_session: "/api/xmatrix/cli/exchange-session",
  cli_device_start: "/api/xmatrix/cli/device/start",
  cli_device_token: "/api/xmatrix/cli/device/token",
  cli_device_approve: "/api/xmatrix/cli/device/approve",
  cli_device_describe: "/api/xmatrix/cli/device/describe",
  cli_device_decline: "/api/xmatrix/cli/device/decline",
  app_sign_in_token: "/api/xmatrix/app-sign-in/token",
  extension_sign_in_authorize: "/api/xmatrix/extension-sign-in/authorize",
  native_session: "/api/xmatrix/native-session",
  /** A native app page's account calls, sent on with the app's own session cookie. */
  native_auth: "/api/xmatrix/native-auth",
  /** A browser page's Better Auth calls, proxied same-origin so mobile WKWebView keeps session cookies. */
  browser_auth: "/api/xmatrix/browser-auth",
  me: "/api/xmatrix/me",
  space_secrets: (spaceId: string, secretRef?: string) =>
    r("/api/xmatrix", "/spaces/{0}/secrets{?1}", spaceId, secretRef ?? ""),
  secret_request_fulfill: "/api/secret-requests/fulfill",
  secret_request_status: "/api/secret-requests/status",
  agent_instance: (spaceId: string, channelId: string, instanceId: string) =>
    buildWebProxyAgentInstanceRoute(spaceId, channelId, instanceId),
} as const;

export function normalizeHubUrl(input?: string | null): string {
  return mbtNormalizeHubUrl(input ?? "");
}

export function deriveHumanConnectionUrl(hubUrl: string): string {
  const fast = deriveHumanConnectionUrlFast(hubUrl);
  if (fast !== undefined) return fast;
  const normalizedHubUrl = normalizeHubUrl(hubUrl);
  const url = new URL(normalizedHubUrl);
  url.protocol = url.protocol === "https:" ? "wss:" : "ws:";
  url.pathname = "/ws/humans";
  url.search = "";
  url.hash = "";
  return url.toString().replace(/\/$/, "");
}

export function withRoute(baseUrl: string, route: string): string {
  const fast = withRouteFast(baseUrl, route);
  if (fast !== undefined) return fast;
  return new URL(route, `${normalizeHubUrl(baseUrl)}/`).toString();
}
