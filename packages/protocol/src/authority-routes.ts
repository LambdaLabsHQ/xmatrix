import {
  buildCompletionRoute,
  buildGithubAppInstallRoute,
  buildSpaceAppConnectionsRoute,
  buildWebProxyAgentInstanceRoute,
  deriveHumanConnectionUrlFast,
  normalizeHubUrl as mbtNormalizeHubUrl,
  withRouteFast,
} from "#mbt/authority_mentions";
import {
  tailRoutesExpandTemplate,
  tailRoutesHubExtraCatalog,
  tailRoutesMaterializeStatic,
  tailRoutesSharedCatalog,
  tailRoutesWebProxyExtraCatalog,
} from "#mbt/protocol_tail";
import type { AppConnectorCompletionDynamicSource } from "./authority-runtime.js";

export const DEFAULT_HUB_URL = "https://xmatrix-hub.xmatrix.sh";
/** Where an app's Google or GitHub sign-in comes back to the Hub before the app gets its code. */
export const APP_SIGN_IN_FINISH_PATH = "/api/auth/app/finish";

type SharedStaticKey =
  | "connector_wecom_install_prepare" | "connector_oauth_complete" | "connector_dingtalk_install_prepare" | "connector_oauth_providers"
  | "me_profile" | "me_sessions" | "me_diagnostics" | "me_codex_voice"
  | "me_signup_source" | "me_session_revoke" | "me_sessions_revoke_others" | "account_deletion"
  | "account_deletion_status" | "account_deletion_cancel" | "account_deletion_leave" | "account_deletion_close"
  | "me_avatar" | "machine_daemons" | "machine_log_excerpts" | "agent_instances"
  | "push_config" | "push_devices" | "workspaces" | "status"
  | "spaces" | "space_deletions" | "personal_space" | "setup_intents"
  | "agent_environment_command" | "agent_environment_query" | "channels" | "channel_catalog_page"
  | "message_search" | "search_rerank" | "channel_catalog_resolve" | "channel_open"
  | "channel_tails" | "migrations_slack" | "slack_oauth_start" | "slack_oauth_approve"
  | "slack_oauth_token" | "migrations_notion_prepare" | "migrations_notion_discover" | "migrations_notion_import_batch"
  | "migrations_notion_sync_pages" | "migrations_notion_media" | "migrations_notion_oauth_start" | "migrations_notion_oauth_complete"
  | "observable_events" | "observable_onboarding_step" | "observable_startup_timing" | "observable_channel_switch_timing"
  | "observable_desktop_daemon_failure" | "assistant_memory" | "shared_memory";
type SharedP1Key =
  | "channel_connector_action_requests" | "space_app_connection_sentry_install" | "space_app_connection_wecom_install" | "space_app_connection_dingtalk_install"
  | "space_app_connection_gmail_notifications" | "space_app_connection_gmail_mailboxes" | "space_app_connection_stripe_accounts" | "space_app_connection_cloudflare_logins"
  | "space_app_connection_x_accounts" | "space_app_connection_google_picker" | "space_app_connection_teams_link" | "space_app_connection_googlechat_link"
  | "space_app_connection_github_installations" | "space_app_connection_feishu_link" | "space_app_connection_telegram_link" | "space_app_executions"
  | "space_launch_targets" | "space_launch_preview" | "space_member_permissions" | "machine_log_excerpt"
  | "space_codex_voice_status" | "space_codex_voice_actions" | "space_doc_ai_status" | "space_doc_ai_turns" | "space_norn_requests" | "space_admission_policy"
  | "push_device" | "space" | "space_restore" | "space_welcome"
  | "space_standby_prepare" | "space_standby_collaborator" | "setup_intent" | "setup_intent_approve"
  | "setup_intent_decline" | "space_billing" | "space_billing_redeem" | "space_billing_checkout"
  | "space_billing_credit_checkout" | "space_billing_credit_reconcile" | "space_billing_portal" | "space_billing_seats" | "space_billing_reconcile"
  | "space_billing_apple" | "space_billing_google_play" | "space_billing_apple_prepare" | "space_billing_google_play_prepare"
  | "space_billing_apple_reconcile" | "space_billing_google_play_reconcile" | "space_channel_about" | "space_locale_preference"
  | "space_channel_view_preference" | "space_members" | "space_invites" | "space_join"
  | "space_join_requests" | "channel_transfer_proposals" | "machine_rejoin" | "machine_name"
  | "machine_resource_history" | "machine_auto_assign" | "machine" | "space_channel_transfers"
  | "space_invite_emails" | "space_agent_registrations" | "space_agent_registration_command" | "space_agent_registration_query"
  | "space_harness_profile_command" | "space_invite" | "space_invite_accept" | "channel"
  | "channel_history" | "channel_outline" | "channel_evaluation_traces" | "channel_read"
  | "channel_join" | "channel_leave" | "channel_space_flows" | "channel_subscriptions"
  | "channel_messages" | "channel_agent_launches" | "channel_page_edits" | "channel_memory_cursor_trail"
  | "channel_connector_results" | "agent_launch_retry" | "channel_collaborators_reconcile" | "channel_document"
  | "channel_document_session" | "channel_document_comments" | "channel_document_transactions" | "channel_document_transactions_undo"
  | "trace_instance_events" | "channel_pending_cross_space_reads" | "channel_support_handoffs" | "channel_annotations"
  | "page_short_reader" | "channel_short_reader";
type SharedP2Key =
  | "space_app_connection" | "space_app_connection_check" | "space_app_connection_credentials" | "channel_connector_action_request"
  | "space_app_connection_policies" | "space_app_connection_oauth_start" | "space_app_connection_stripe_account" | "space_app_connection_cloudflare_login"
  | "space_app_connection_x_account" | "space_app_connection_github_installation" | "space_app_execution_retry" | "channel_deletion"
  | "space_codex_voice_action" | "space_norn_program" | "space_norn_request" | "channel_norn_request_answer"
  | "channel_norn_request_delegate" | "channel_norn_request_reclaim" | "channel_norn_request_reopen" | "channel_reply_recovery"
  | "container_blocks" | "channel_settings_card" | "space_member" | "channel_transfer_ack"
  | "space_join_request_decide" | "channel_subscription" | "channel_quota_retry" | "channel_message_decision_evidence"
  | "channel_message_connector_result" | "channel_message_launch_anyway" | "channel_message_launch_choice" | "channel_message"
  | "channel_message_reactions" | "channel_message_attachments" | "channel_message_revisions" | "channel_message_settled_ops"
  | "channel_message_undo" | "channel_block_answer" | "channel_block_yjs" | "channel_document_media"
  | "channel_document_file" | "channel_document_comment" | "cross_space_read_grant" | "cross_space_read_grant_decision"
  | "support_handoff" | "support_handoff_revoke" | "support_handoff_replies" | "page_short_reader_media";
type SharedP3Key =
  | "container_block" | "channel_document_comment_attachment" | "page_file";
type HubStaticKey =
  | "daemon_control" | "daemon_control_result" | "daemon_execution_report" | "automations"
  | "relay_v2_client_projection_readiness" | "relay_v2_projection_manifest_bootstrap" | "relay_v2_projection_manifest_refresh" | "relay_v2_projection_redactions"
  | "relay_v2_projection_root_capability" | "relay_v2_projection_object_capability" | "relay_v2_private_r2" | "context_feed"
  | "login" | "otp_verify" | "device_start" | "device_approve"
  | "device_token" | "device_describe" | "device_decline" | "exchange_session"
  | "sign_out" | "app_sign_in_start" | "app_sign_in_finish" | "app_sign_in_token"
  | "extension_sign_in_session" | "extension_sign_in_authorize" | "refresh" | "me"
  | "machine_harness_actions" | "machine_cli_update_check" | "machine_worktree_actions" | "machine_daemon_credentials"
  | "machine_daemon_migration_fence" | "machine_daemon_workspaces" | "machine_daemon_agent_run_token" | "machine_daemon_github_repository_token"
  | "machine_daemon_run_checkout" | "machine_daemon_handoff_relay" | "machine_daemon_handoff_pipe" | "secrets"
  | "run_secrets" | "connector_usage" | "connector_call" | "browser_read"
  | "norn_requests" | "norn_request_answer" | "norn_request_delegate" | "norn_request_call_off"
  | "norn_request_ask" | "secret_requests" | "secret_request_fulfill" | "secret_request_status"
  | "harness_sign_in_requests" | "settings_requests" | "settings_request_status" | "daemon_command_lease_renew"
  | "daemon_command_admit_authorize" | "daemon_spawn_intents" | "daemon_spawn_result" | "stripe_billing_webhook"
  | "channel_attention" | "slack_oauth_callback" | "cross_space_read_requests" | "observable_client_metrics"
  | "agent_run_turn_timing";
type HubP1Key =
  | "automation" | "automation_pause" | "automation_resume" | "human_avatar"
  | "machine_harness_action" | "machine_worktree_action" | "space_secrets" | "automation_cancel_execution"
  | "setup_intent_machine";
type HubP2Key =
  | "space_secret" | "channel_annotation";
type HubP3Key =
  | "agent_instance";
type WebStaticKey =
  | "login" | "otp_verify" | "cli_exchange_session" | "cli_device_start"
  | "cli_device_token" | "cli_device_approve" | "cli_device_describe" | "cli_device_decline"
  | "app_sign_in_token" | "extension_sign_in_authorize" | "native_session" | "native_auth"
  | "browser_auth" | "me" | "secret_request_fulfill" | "secret_request_status";
type WebP1Key =
  | "space_pages" | "space_page_links" | "space_faces" | "space_page_migration"
  | "space_governance";
type WebP2Key =
  | "space_page" | "space_page_history" | "space_page_recent_changes" | "space_page_read"
  | "space_page_live";

type SharedApiRoutes =
  & Record<SharedStaticKey, string>
  & Record<SharedP1Key, (a: string) => string>
  & Record<SharedP2Key, (a: string, b: string) => string>
  & Record<SharedP3Key, (a: string, b: string, c: string) => string>
  & {
    space_app_connection_completion: (
      spaceId: string,
      providerId: string,
      source: AppConnectorCompletionDynamicSource,
      channelId: string,
      parent?: string,
    ) => string;
    github_app_install: (
      spaceId: string,
      options?: { mode?: "add" | "manage" | "install" | "account"; installationId?: string },
    ) => string;
    space_app_connections: (spaceId: string, channelId?: string) => string;
    support_handoff_part: (spaceId: string, grantId: string, part: "messages" | "diagnostics" | "logs") => string;
    share_resolve: (kind: "page" | "channel", publicId: string) => string;
  };

type HubRoutes = SharedApiRoutes
  & Record<HubStaticKey, string>
  & Record<HubP1Key, (a: string) => string>
  & Record<HubP2Key, (a: string, b: string) => string>
  & Record<HubP3Key, (a: string, b: string, c: string) => string>
  & {
    space_pages: (spaceId: string, subpath?: string) => string;
    space_page_migration: (spaceId: string, subpath?: string) => string;
    space_governance: (spaceId: string, subpath?: string) => string;
    space_page_links: (spaceId: string, subpath?: string) => string;
    space_faces: (spaceId: string, subpath?: string) => string;
  };

type WebProxyRoutes = SharedApiRoutes
  & Record<WebStaticKey, string>
  & Record<WebP1Key, (a: string) => string>
  & Record<WebP2Key, (a: string, b: string) => string>
  & {
    space_page_promote: (spaceId: string, pageId: string, revision: number) => string;
    space_secrets: (spaceId: string, secretRef?: string) => string;
    agent_instance: (spaceId: string, channelId: string, instanceId: string) => string;
  };

function routeTemplateArity(template: string): number {
  let arity = 0;
  for (const match of template.matchAll(/\{[?!]*(\d+)\}/gu)) {
    arity = Math.max(arity, Number(match[1]) + 1);
  }
  return arity;
}

function compileRouteBuilder(
  api: string,
  template: string,
): (...args: readonly unknown[]) => string {
  const expand = (...args: readonly unknown[]) =>
    tailRoutesExpandTemplate(api, template, args.map((a) => (a === undefined ? "" : String(a))));
  switch (routeTemplateArity(template)) {
    case 0: return () => expand();
    case 1: return (a: unknown) => expand(a);
    case 2: return (a: unknown, b: unknown) => expand(a, b);
    case 3: return (a: unknown, b: unknown, c: unknown) => expand(a, b, c);
    case 4: return (a: unknown, b: unknown, c: unknown, d: unknown) => expand(a, b, c, d);
    case 5: return (a: unknown, b: unknown, c: unknown, d: unknown, e: unknown) => expand(a, b, c, d, e);
    default: return expand;
  }
}

function materializeCatalog(
  api: string,
  entries: ReadonlyArray<{ readonly key: string; readonly template: string; readonly is_static: boolean; readonly is_absolute: boolean }>,
): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const entry of entries) {
    out[entry.key] = entry.is_static
      ? tailRoutesMaterializeStatic(api, entry)
      : compileRouteBuilder(api, entry.template);
  }
  return out;
}

function sharedApiRoutes(api: "/api" | "/api/xmatrix"): SharedApiRoutes {
  return {
    ...materializeCatalog(api, tailRoutesSharedCatalog()),
    space_app_connection_completion: (
      spaceId: string,
      providerId: string,
      source: AppConnectorCompletionDynamicSource,
      channelId: string,
      parent?: string,
    ) => buildCompletionRoute(api, spaceId, providerId, source, channelId, parent ?? ""),
    github_app_install: (
      spaceId: string,
      options?: { mode?: "add" | "manage" | "install" | "account"; installationId?: string },
    ) => buildGithubAppInstallRoute(api, spaceId, options?.mode ?? "", options?.installationId ?? ""),
    space_app_connections: (spaceId: string, channelId?: string) =>
      buildSpaceAppConnectionsRoute(api, spaceId, channelId ?? ""),
  } as SharedApiRoutes;
}

export const HUB_ROUTES: Readonly<HubRoutes> = {
  ...sharedApiRoutes("/api"),
  ...materializeCatalog("/api", tailRoutesHubExtraCatalog()),
} as HubRoutes;

export const WEB_PROXY_ROUTES: Readonly<WebProxyRoutes> = {
  ...sharedApiRoutes("/api/xmatrix"),
  ...materializeCatalog("/api/xmatrix", tailRoutesWebProxyExtraCatalog()),
  agent_instance: (spaceId: string, channelId: string, instanceId: string) =>
    buildWebProxyAgentInstanceRoute(spaceId, channelId, instanceId),
} as WebProxyRoutes;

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
