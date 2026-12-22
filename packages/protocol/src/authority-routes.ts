import { trimEnd } from "./field-validation.js";
import type { AppConnectorCompletionDynamicSource } from "./authority-runtime.js";

export const DEFAULT_HUB_URL = "https://xmatrix-hub.xmatrix.sh";

const enc = encodeURIComponent;

// Routes the Hub serves under `/api` and the web proxy forwards from `/api/xmatrix`.
function sharedApiRoutes<Api extends "/api" | "/api/xmatrix">(api: Api) {
  const sp = (spaceId: string, tail = "") => `${api}/spaces/${enc(spaceId)}${tail}`;
  const ch = (channelId: string, tail = "") => `${api}/channels/${enc(channelId)}${tail}`;
  const app = (spaceId: string, providerId: string, tail = "") =>
    sp(spaceId, `/app-connections/${enc(providerId)}${tail}`);
  const msg = (channelId: string, messageId: string, tail = "") =>
    ch(channelId, `/messages/${enc(messageId)}${tail}`);
  const req = (channelId: string, requestRef: string, tail = "") =>
    ch(channelId, `/norn-requests/${enc(requestRef)}${tail}`);
  const handoff = (spaceId: string, grantId: string, tail = "") =>
    sp(spaceId, `/support-handoffs/${enc(grantId)}${tail}`);

  return {
    space_app_connection: (spaceId: string, providerId: string) => app(spaceId, providerId),
    space_app_connection_check: (spaceId: string, providerId: string) => app(spaceId, providerId, "/check"),
    space_app_connection_credentials: (spaceId: string, providerId: string) => app(spaceId, providerId, "/credentials"),
    channel_connector_action_requests: (channelId: string) => ch(channelId, "/connector-action-requests"),
    channel_connector_action_request: (channelId: string, requestId: string) =>
      ch(channelId, `/connector-action-requests/${enc(requestId)}`),
    space_app_connection_policies: (spaceId: string, providerId: string) => app(spaceId, providerId, "/policies"),
    space_app_connection_oauth_start: (spaceId: string, providerId: string) => app(spaceId, providerId, "/oauth/start"),
    space_app_connection_sentry_install: (spaceId: string) => sp(spaceId, "/app-connections/sentry/install"),
    space_app_connection_wecom_install: (spaceId: string) => sp(spaceId, "/app-connections/wecom/install"),
    connector_wecom_install_prepare: `${api}/connectors/wecom/install/prepare` as const,
    connector_oauth_complete: `${api}/connectors/oauth/complete` as const,
    space_app_connection_dingtalk_install: (spaceId: string) => sp(spaceId, "/app-connections/dingtalk/install"),
    connector_dingtalk_install_prepare: `${api}/connectors/dingtalk/install/prepare` as const,
    space_app_connection_gmail_notifications: (spaceId: string) => sp(spaceId, "/app-connections/gmail/notifications"),
    space_app_connection_gmail_mailboxes: (spaceId: string) => sp(spaceId, "/app-connections/gmail/mailboxes"),
    space_app_connection_stripe_accounts: (spaceId: string) => sp(spaceId, "/app-connections/stripe/accounts"),
    space_app_connection_stripe_account: (spaceId: string, accountId: string) =>
      sp(spaceId, `/app-connections/stripe/accounts/${enc(accountId)}`),
    space_app_connection_cloudflare_logins: (spaceId: string) => sp(spaceId, "/app-connections/cloudflare/logins"),
    space_app_connection_cloudflare_login: (spaceId: string, loginId: string) =>
      sp(spaceId, `/app-connections/cloudflare/logins/${enc(loginId)}`),
    space_app_connection_x_accounts: (spaceId: string) => sp(spaceId, "/app-connections/x/accounts"),
    space_app_connection_x_account: (spaceId: string, accountId: string) =>
      sp(spaceId, `/app-connections/x/accounts/${enc(accountId)}`),
    space_app_connection_google_picker: (spaceId: string) => sp(spaceId, "/app-connections/google/picker"),
    space_app_connection_teams_link: (spaceId: string) => sp(spaceId, "/app-connections/teams/link"),
    space_app_connection_googlechat_link: (spaceId: string) => sp(spaceId, "/app-connections/googlechat/link"),
    space_app_connection_github_installations: (spaceId: string) => sp(spaceId, "/app-connections/github/installations"),
    space_app_connection_github_installation: (spaceId: string, installationId: string) =>
      sp(spaceId, `/app-connections/github/installations/${enc(installationId)}`),
    space_app_connection_feishu_link: (spaceId: string) => sp(spaceId, "/app-connections/feishu/link"),
    space_app_connection_telegram_link: (spaceId: string) => sp(spaceId, "/app-connections/telegram/link"),
    connector_oauth_providers: `${api}/connectors/oauth/providers` as const,
    space_app_connection_completion: (
      spaceId: string,
      providerId: string,
      source: AppConnectorCompletionDynamicSource,
      channelId: string,
      parent?: string,
    ) => app(spaceId, providerId, `/completion?source=${enc(source)}&channelId=${enc(channelId)}${parent ? `&parent=${enc(parent)}` : ""}`),
    space_app_executions: (spaceId: string) => sp(spaceId, "/app-executions"),
    /** Runs a failed read again as the person asking, with its original result visibility. */
    space_app_execution_retry: (spaceId: string, executionId: string) =>
      sp(spaceId, `/app-executions/${enc(executionId)}/retry`),
    github_app_install: (
      spaceId: string,
      options?: { mode?: "add" | "manage" | "install" | "account"; installationId?: string },
    ) => {
      const params = new URLSearchParams({ spaceId });
      if (options?.mode) params.set("mode", options.mode);
      if (options?.installationId) params.set("installationId", options.installationId);
      return `${api}/apps/github/install?${params.toString()}`;
    },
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
    channel_deletion: (spaceId: string, channelId: string) => sp(spaceId, `/channels/${enc(channelId)}/deletion`),
    account_deletion_status: `${api}/account-deletion/status` as const,
    account_deletion_cancel: `${api}/account-deletion/cancel` as const,
    account_deletion_leave: `${api}/account-deletion/leave-space` as const,
    account_deletion_close: `${api}/account-deletion/close-space` as const,
    me_avatar: `${api}/me/avatar` as const,
    /** The Space's GitHub connector authorizes the repos; directories are the caller's own. */
    space_launch_targets: (spaceId: string) => sp(spaceId, "/launch-targets"),
    /** Read-only Jev launch preview while composing a message in this Space. */
    space_launch_preview: (spaceId: string) => sp(spaceId, "/launch-preview"),
    space_member_permissions: (spaceId: string) => sp(spaceId, "/member-permissions"),
    machine_daemons: `${api}/machine-daemons` as const,
    /** The owner asks one of their Machines for a redacted tail of its daemon log, to preview for support. */
    machine_log_excerpts: `${api}/machine-daemons/log-excerpts` as const,
    machine_log_excerpt: (controlId: string) => `${api}/machine-daemons/log-excerpts/${enc(controlId)}`,
    /** Live Codex voice availability and signaling for the signed-in owner's own Codex Machine in this Space. */
    space_codex_voice_status: (spaceId: string) => sp(spaceId, "/voice/codex/status"),
    space_codex_voice_actions: (spaceId: string) => sp(spaceId, "/voice/codex/actions"),
    space_codex_voice_action: (spaceId: string, controlId: string) => sp(spaceId, `/voice/codex/actions/${enc(controlId)}`),
    agent_instances: `${api}/agent-instances` as const,
    /** The Norn program a message carries, for whoever can read its conversation: how it stands and what it does next. */
    space_norn_program: (spaceId: string, programId: string) => sp(spaceId, `/norn-programs/${enc(programId)}`),
    /** A Norn request by its reference, for whoever can read its conversation: what a `request:<ref>` shows. */
    space_norn_request: (spaceId: string, requestRef: string) => sp(spaceId, `/norn-requests/${enc(requestRef)}`),
    /** The open Norn requests the caller, a person, holds in a Space: what waits on them, for the Overview. */
    space_norn_requests: (spaceId: string) => sp(spaceId, "/norn-requests"),
    /** The person a Norn request was delivered to answers it, from its card. */
    channel_norn_request_answer: (channelId: string, requestRef: string) => req(channelId, requestRef, "/answer"),
    /** The person a Norn request was delivered to delegates it from its card, to someone who answers it for them. */
    channel_norn_request_delegate: (channelId: string, requestRef: string) => req(channelId, requestRef, "/delegate"),
    /** The person who delegated a Norn request takes it back while it is open. */
    channel_norn_request_reclaim: (channelId: string, requestRef: string) => req(channelId, requestRef, "/reclaim"),
    /** A person revises an already-settled Norn question card in place and wakes the asking Agent. */
    channel_norn_request_reopen: (channelId: string, requestRef: string) => req(channelId, requestRef, "/reopen"),
    space_admission_policy: (spaceId: string) => sp(spaceId, "/admission-policy"),
    /** A settings card's settings as its viewer sees them (GET), and one of them made on it (PUT). */
    channel_reply_recovery: (channelId: string, bindingId: string) =>
      ch(channelId, `/executions/${enc(bindingId)}/recover-reply`),
    container_blocks: (spaceId: string, containerId: string) => sp(spaceId, `/containers/${enc(containerId)}/blocks`),
    container_block: (spaceId: string, containerId: string, blockId: string) =>
      sp(spaceId, `/containers/${enc(containerId)}/blocks/${enc(blockId)}`),
    channel_settings_card: (channelId: string, messageId: string) => ch(channelId, `/settings-cards/${enc(messageId)}`),
    push_config: `${api}/push/config` as const,
    push_devices: `${api}/push/devices` as const,
    push_device: (deviceId: string) => `${api}/push/devices/${enc(deviceId)}`,
    workspaces: `${api}/workspaces` as const,
    status: `${api}/status` as const,
    spaces: `${api}/spaces` as const,
    space: (spaceId: string) => sp(spaceId),
    space_restore: (spaceId: string) => sp(spaceId, "/restore"),
    space_welcome: (spaceId: string) => sp(spaceId, "/welcome"),
    space_standby_prepare: (spaceId: string) => sp(spaceId, "/standby-collaborator/prepare"),
    space_standby_collaborator: (spaceId: string) => sp(spaceId, "/standby-collaborator"),
    space_deletions: `${api}/space-deletions` as const,
    personal_space: `${api}/personal-space` as const,
    setup_intents: `${api}/setup-intents` as const,
    setup_intent: (intentId: string) => `${api}/setup-intents/${enc(intentId)}`,
    setup_intent_approve: (intentId: string) => `${api}/setup-intents/${enc(intentId)}/approve`,
    setup_intent_decline: (intentId: string) => `${api}/setup-intents/${enc(intentId)}/decline`,
    space_billing: (spaceId: string) => sp(spaceId, "/billing"),
    space_billing_redeem: (spaceId: string) => sp(spaceId, "/billing/redeem"),
    space_billing_checkout: (spaceId: string) => sp(spaceId, "/billing/checkout"),
    space_billing_credit_checkout: (spaceId: string) => sp(spaceId, "/billing/credits/checkout"),
    space_billing_credit_reconcile: (spaceId: string) => sp(spaceId, "/billing/credits/reconcile"),
    space_billing_portal: (spaceId: string) => sp(spaceId, "/billing/portal"),
    space_billing_reconcile: (spaceId: string) => sp(spaceId, "/billing/reconcile"),
    space_billing_apple: (spaceId: string) => sp(spaceId, "/billing/apple"),
    space_billing_google_play: (spaceId: string) => sp(spaceId, "/billing/google-play"),
    space_billing_apple_prepare: (spaceId: string) => sp(spaceId, "/billing/apple/prepare"),
    space_billing_google_play_prepare: (spaceId: string) => sp(spaceId, "/billing/google-play/prepare"),
    space_billing_apple_reconcile: (spaceId: string) => sp(spaceId, "/billing/apple/reconcile"),
    space_billing_google_play_reconcile: (spaceId: string) => sp(spaceId, "/billing/google-play/reconcile"),
    /** Starts an Agent session that refreshes one Channel About. */
    space_channel_about: (spaceId: string) => sp(spaceId, "/channel-about"),
    space_locale_preference: (spaceId: string) => sp(spaceId, "/locale-preference"),
    space_channel_view_preference: (spaceId: string) => sp(spaceId, "/channel-view-preference"),
    space_members: (spaceId: string) => sp(spaceId, "/members"),
    space_member: (spaceId: string, userId: string) => sp(spaceId, `/members/${enc(userId)}`),
    space_invites: (spaceId: string) => sp(spaceId, "/invites"),
    space_join: (spaceId: string) => sp(spaceId, "/join"),
    space_join_requests: (spaceId: string) => sp(spaceId, "/join-requests"),
    channel_transfer_proposals: (channelId: string) => ch(channelId, "/transfer-proposals"),
    machine_rejoin: (machineId: string) => `${api}/machines/${enc(machineId)}/rejoin`,
    machine_name: (machineId: string) => `${api}/machines/${enc(machineId)}/name`,
    /** The owner reads one Machine's load history; `range` is one of 1h, 24h, 7d, 30d, 90d. */
    machine_resource_history: (machineId: string) => `${api}/machines/${enc(machineId)}/resource-history`,
    machine_auto_assign: (machineId: string) => `${api}/machines/${enc(machineId)}/auto-assign`,
    machine: (machineId: string) => `${api}/machines/${enc(machineId)}`,
    space_channel_transfers: (spaceId: string) => sp(spaceId, "/channel-transfers"),
    channel_transfer_ack: (spaceId: string, proposalId: string) => sp(spaceId, `/channel-transfers/${enc(proposalId)}/ack`),
    space_join_request_decide: (spaceId: string, requestId: string) => sp(spaceId, `/join-requests/${enc(requestId)}/decide`),
    space_invite_emails: (spaceId: string) => sp(spaceId, "/invite-emails"),
    space_app_connections: (spaceId: string, channelId?: string) =>
      sp(spaceId, `/app-connections${channelId ? `?channelId=${enc(channelId)}` : ""}`),
    space_agent_registrations: (spaceId: string) => sp(spaceId, "/agent-registrations"),
    space_agent_registration_command: (spaceId: string) => sp(spaceId, "/agent-registrations/commands"),
    space_agent_registration_query: (spaceId: string) => sp(spaceId, "/agent-registrations/query"),
    space_harness_profile_command: (spaceId: string) => sp(spaceId, "/agent-registrations/profiles"),
    agent_environment_command: `${api}/agent-environments/commands` as const,
    agent_environment_query: `${api}/agent-environments/query` as const,
    space_invite: (token: string) => `${api}/space-invites/${enc(token)}`,
    space_invite_accept: (token: string) => `${api}/space-invites/${enc(token)}/accept`,
    channels: `${api}/channels` as const,
    channel_catalog_page: `${api}/channels/page` as const,
    message_search: `${api}/messages/search` as const,
    search_rerank: `${api}/search/rerank` as const,
    channel_catalog_resolve: `${api}/channels/resolve` as const,
    channel_open: `${api}/channels/open` as const,
    channel_tails: `${api}/channels/tails` as const,
    channel: (channelId: string) => ch(channelId),
    channel_history: (channelId: string) => ch(channelId, "/history"),
    channel_outline: (channelId: string) => ch(channelId, "/outline"),
    channel_evaluation_traces: (channelId: string) => ch(channelId, "/evaluation-traces"),
    channel_read: (channelId: string) => ch(channelId, "/read"),
    channel_join: (channelId: string) => ch(channelId, "/join"),
    channel_leave: (channelId: string) => ch(channelId, "/leave"),
    channel_space_flows: (channelId: string) => ch(channelId, "/space-flows"),
    channel_subscriptions: (channelId: string) => ch(channelId, "/subscriptions"),
    channel_subscription: (channelId: string, relationId: string) => ch(channelId, `/subscriptions/${enc(relationId)}`),
    channel_messages: (channelId: string) => ch(channelId, "/messages"),
    channel_agent_launches: (channelId: string) => ch(channelId, "/agent-launches/query"),
    channel_quota_retry: (channelId: string, retryId: string) => ch(channelId, `/quota-retries/${enc(retryId)}`),
    channel_page_edits: (channelId: string) => ch(channelId, "/page-edits/query"),
    channel_memory_cursor_trail: (channelId: string) => ch(channelId, "/memory-cursor-trail"),
    channel_message_decision_evidence: (channelId: string, messageId: string) => msg(channelId, messageId, "/decision-evidence"),
    channel_message_connector_result: (channelId: string, messageId: string) => msg(channelId, messageId, "/connector-result"),
    channel_connector_results: (channelId: string) => ch(channelId, "/connector-results/query"),
    agent_launch_retry: (launchId: string) => `${api}/agent-launches/${enc(launchId)}/retry`,
    channel_message_launch_anyway: (channelId: string, messageId: string) => msg(channelId, messageId, "/launch-anyway"),
    channel_message_launch_choice: (channelId: string, messageId: string) => msg(channelId, messageId, "/launch-choice"),
    channel_message: (channelId: string, messageId: string) => msg(channelId, messageId),
    channel_message_reactions: (channelId: string, messageId: string) => msg(channelId, messageId, "/reactions"),
    channel_message_attachments: (channelId: string, messageId: string) => msg(channelId, messageId, "/attachments"),
    channel_message_revisions: (channelId: string, messageId: string) => msg(channelId, messageId, "/revisions"),
    channel_message_settled_ops: (channelId: string, messageId: string) => msg(channelId, messageId, "/settled-ops"),
    channel_message_undo: (channelId: string, messageId: string) => msg(channelId, messageId, "/undo"),
    channel_block_answer: (channelId: string, blockId: string) => ch(channelId, `/blocks/${enc(blockId)}/answer`),
    channel_block_yjs: (channelId: string, blockId: string) => ch(channelId, `/blocks/${enc(blockId)}/yjs`),
    channel_collaborators_reconcile: (channelId: string) => ch(channelId, "/collaborators/reconcile"),
    channel_document: (channelId: string) => ch(channelId, "/document"),
    channel_document_session: (channelId: string) => ch(channelId, "/document/session"),
    channel_document_media: (channelId: string, file: string) => ch(channelId, `/document/media/${enc(file)}`),
    channel_document_file: (channelId: string, file: string) => ch(channelId, `/document/files/${enc(file)}`),
    channel_document_comments: (channelId: string) => ch(channelId, "/document/comments"),
    channel_document_comment_attachment: (channelId: string, commentId: string, attachmentId: string) =>
      ch(channelId, `/document/comments/${enc(commentId)}/attachments/${enc(attachmentId)}`),
    channel_document_comment: (channelId: string, commentId: string) => ch(channelId, `/document/comments/${enc(commentId)}`),
    channel_document_transactions: (channelId: string) => ch(channelId, "/document/transactions"),
    channel_document_transactions_undo: (channelId: string) => ch(channelId, "/document/transactions/undo"),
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
    page_file: (spaceId: string, pageId: string, file: string) => sp(spaceId, `/pages/${enc(pageId)}/files/${enc(file)}`),
    observable_events: `${api}/observable/events` as const,
    trace_instance_events: (instanceId: string) => `${api}/trace/instances/${enc(instanceId)}/events`,
    channel_pending_cross_space_reads: (channelId: string) => ch(channelId, "/cross-space-read-grants/pending"),
    cross_space_read_grant: (spaceId: string, grantId: string) => sp(spaceId, `/cross-space-read-grants/${enc(grantId)}`),
    cross_space_read_grant_decision: (spaceId: string, grantId: string) =>
      sp(spaceId, `/cross-space-read-grants/${enc(grantId)}/decision`),
    channel_support_handoffs: (channelId: string) => ch(channelId, "/support-handoffs"),
    support_handoff: (spaceId: string, grantId: string) => handoff(spaceId, grantId),
    support_handoff_part: (spaceId: string, grantId: string, part: "messages" | "diagnostics" | "logs") =>
      handoff(spaceId, grantId, `/${part}`),
    support_handoff_revoke: (spaceId: string, grantId: string) => handoff(spaceId, grantId, "/revoke"),
    support_handoff_replies: (spaceId: string, grantId: string) => handoff(spaceId, grantId, "/replies"),
    observable_onboarding_step: `${api}/observable/onboarding-step` as const,
    observable_startup_timing: `${api}/observable/startup-timing` as const,
    observable_channel_switch_timing: `${api}/observable/channel-switch-timing` as const,
    observable_desktop_daemon_failure: `${api}/observable/desktop-daemon-failure` as const,
    assistant_memory: `${api}/assistant-memory` as const,
    shared_memory: `${api}/shared-memory` as const,
    channel_annotations: (channelId: string) => ch(channelId, "/annotations"),
    share_resolve: (kind: "page" | "channel", publicId: string) => `${api}/share/resolve/${kind}/${enc(publicId)}`,
    page_short_reader: (publicId: string) => `${api}/pages/${enc(publicId)}/reader`,
    page_short_reader_media: (publicId: string, file: string) => `${api}/pages/${enc(publicId)}/reader/media/${enc(file)}`,
    channel_short_reader: (publicId: string) => `${api}/channels/${enc(publicId)}/reader`,
  };
}

/** Where an app's Google or GitHub sign-in comes back to the Hub before the app gets its code. */
export const APP_SIGN_IN_FINISH_PATH = "/api/auth/app/finish";

const hubSp = (spaceId: string, tail = "") => `/api/spaces/${enc(spaceId)}${tail}`;
const webSp = (spaceId: string, tail = "") => `/api/xmatrix/spaces/${enc(spaceId)}${tail}`;

export const HUB_ROUTES = {
  ...sharedApiRoutes("/api"),
  // These are Hub-only endpoints. There is no browser proxy for them.
  daemon_control: "/api/daemon/control" as const,
  daemon_control_result: "/api/daemon/control-result" as const,
  daemon_execution_report: "/api/daemon/executions/report" as const,
  automations: "/api/automations" as const,
  automation: (automationId: string) => `/api/automations/${enc(automationId)}`,
  automation_pause: (automationId: string) => `/api/automations/${enc(automationId)}/pause`,
  automation_resume: (automationId: string) => `/api/automations/${enc(automationId)}/resume`,
  relay_v2_client_projection_readiness: "/api/relay-v2/projection/readiness" as const,
  relay_v2_projection_manifest_bootstrap: "/api/relay-v2/projection/manifest/bootstrap" as const,
  relay_v2_projection_manifest_refresh: "/api/relay-v2/projection/manifest/refresh" as const,
  relay_v2_projection_redactions: "/api/relay-v2/projection/redactions" as const,
  relay_v2_projection_root_capability: "/api/relay-v2/projection/root-capability" as const,
  relay_v2_projection_object_capability: "/api/relay-v2/projection/object-capability" as const,
  relay_v2_private_r2: "/api/relay-v2/private-r2" as const,
  context_feed: "/api/context/feed" as const,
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
  human_avatar: (objectPath: string) => `/api/avatars/${objectPath}`,
  /** The owner asks one of their Machines to install, update or reconfigure a harness. */
  machine_harness_actions: "/api/machine-daemons/harness-actions",
  machine_harness_action: (controlId: string) => `/api/machine-daemons/harness-actions/${enc(controlId)}`,
  /** The owner's view saw a Machine's CLI behind: its daemon checks for an update now. */
  machine_cli_update_check: "/api/machine-daemons/cli-update-check",
  machine_worktree_actions: "/api/machine-daemons/worktree-actions",
  machine_worktree_action: (controlId: string) => `/api/machine-daemons/worktree-actions/${enc(controlId)}`,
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
  space_secrets: (spaceId: string) => hubSp(spaceId, "/secrets"),
  space_secret: (spaceId: string, secretRef: string) => hubSp(spaceId, `/secrets/${enc(secretRef)}`),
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
  automation_cancel_execution: (automationId: string) => `/api/automations/${enc(automationId)}/cancel-execution`,
  agent_instance: (spaceId: string, channelId: string, instanceId: string) =>
    hubSp(spaceId, `/channels/${enc(channelId)}/agent-instances/${enc(instanceId)}`),
  setup_intent_machine: (intentId: string) => `/api/setup-intents/${enc(intentId)}/machine`,
  stripe_billing_webhook: "/api/billing/stripe/webhook",
  /** What waits on the signed-in person, in every Space: the few Channels that have any, never the catalog. */
  channel_attention: "/api/channels/attention",
  slack_oauth_callback: "/api/migrations/slack/oauth/callback",
  cross_space_read_requests: "/api/cross-space-read/requests",
  observable_client_metrics: "/api/observable/client-metrics",
  agent_run_turn_timing: "/api/agent-runs/turn-timing",
  channel_annotation: (channelId: string, annotationId: string) =>
    `/api/channels/${enc(channelId)}/annotations/${enc(annotationId)}`,
  /** Pages (docs/design/pages-and-conversations.md): the tree and everything under one page. */
  space_pages: (spaceId: string, subpath = "") => hubSp(spaceId, `/pages${subpath ? `/${subpath}` : ""}`),
  space_page_migration: (spaceId: string, subpath = "") => hubSp(spaceId, `/page-migration${subpath ? `/${subpath}` : ""}`),
  space_governance: (spaceId: string, subpath = "") => hubSp(spaceId, `/governance${subpath ? `/${subpath}` : ""}`),
  space_page_links: (spaceId: string, subpath = "") => hubSp(spaceId, `/page-links${subpath ? `/${subpath}` : ""}`),
  /** The pictures of people and Agent Instances (faces.ts), read by id. */
  space_faces: (spaceId: string, subpath = "") => hubSp(spaceId, `/faces${subpath ? `/${subpath}` : ""}`),
} as const;

export const WEB_PROXY_ROUTES = {
  ...sharedApiRoutes("/api/xmatrix"),
  space_pages: (spaceId: string) => webSp(spaceId, "/pages"),
  space_page: (spaceId: string, pageId: string) => webSp(spaceId, `/pages/${enc(pageId)}`),
  space_page_history: (spaceId: string, pageId: string) => webSp(spaceId, `/pages/${enc(pageId)}/history`),
  space_page_recent_changes: (spaceId: string, pageId: string) => webSp(spaceId, `/pages/${enc(pageId)}/recent-changes`),
  space_page_read: (spaceId: string, pageId: string) => webSp(spaceId, `/pages/${enc(pageId)}/read`),
  space_page_live: (spaceId: string, pageId: string) => webSp(spaceId, `/pages/${enc(pageId)}/live`),
  space_page_promote: (spaceId: string, pageId: string, revision: number) =>
    webSp(spaceId, `/pages/${enc(pageId)}/revisions/${revision}/promote`),
  space_page_links: (spaceId: string) => webSp(spaceId, "/page-links"),
  space_faces: (spaceId: string) => webSp(spaceId, "/faces"),
  space_page_migration: (spaceId: string) => webSp(spaceId, "/page-migration"),
  space_governance: (spaceId: string) => webSp(spaceId, "/governance"),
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
  space_secrets: (spaceId: string, secretRef?: string) => webSp(spaceId, `/secrets${secretRef ? `/${enc(secretRef)}` : ""}`),
  secret_request_fulfill: "/api/secret-requests/fulfill",
  secret_request_status: "/api/secret-requests/status",
  agent_instance: (spaceId: string, channelId: string, instanceId: string) =>
    `/api/xmatrix/agent-instances/${enc(instanceId)}?spaceId=${enc(spaceId)}&channelId=${enc(channelId)}`,
} as const;

export function normalizeHubUrl(input?: string | null): string {
  const value = trimEnd((input || DEFAULT_HUB_URL).trim(), "/");
  if (value.startsWith("ws://")) {
    return `http://${value.slice("ws://".length)}`.replace(/\/ws$/, "");
  }

  if (value.startsWith("wss://")) {
    return `https://${value.slice("wss://".length)}`.replace(/\/ws$/, "");
  }

  return value.replace(/\/ws$/, "");
}

function deriveConnectionUrl(hubUrl: string, pathname: string): string {
  const normalizedHubUrl = normalizeHubUrl(hubUrl);
  const url = new URL(normalizedHubUrl);
  url.protocol = url.protocol === "https:" ? "wss:" : "ws:";
  url.pathname = pathname;
  url.search = "";
  url.hash = "";
  return url.toString().replace(/\/$/, "");
}

export function deriveHumanConnectionUrl(hubUrl: string): string {
  return deriveConnectionUrl(hubUrl, "/ws/humans");
}

export function withRoute(baseUrl: string, route: string): string {
  return new URL(route, `${normalizeHubUrl(baseUrl)}/`).toString();
}
