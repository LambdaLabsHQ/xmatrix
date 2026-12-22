// Generated from packages/protocol/mbt via `node scripts/verify-moonbit.mjs --write`. Do not edit by hand.
import type * as MoonBit from "./moonbit.d.ts";

export interface AgentInstanceContractConstants {
  readonly connect_join_channel_capability: string;
  readonly join_edit_catchup_capability: string;
  readonly inbox_frame_capability: string;
  readonly inbox_document_comment_capability: string;
  readonly inbox_ack_capability: string;
  readonly live_output_states: string[];
}

export interface AgentPresetRecord {
  readonly id: string;
  readonly runtime: string;
  readonly agent_type: string;
  readonly avatar_url: string;
  readonly backend: string;
  readonly default_args: unknown;
  readonly has_acp_args: boolean;
  readonly acp_args: unknown;
  readonly launcher_names: unknown;
  readonly classic_config_dirs: unknown;
  readonly install_hint: string;
  readonly full_args: unknown;
  readonly full_env: unknown;
  readonly full_session: unknown;
}

export interface MachineDaemonContractConstants {
  readonly spawn_inline_auth_capability: string;
  readonly spawn_inline_launch_context_capability: string;
  readonly sleep_capability: string;
  readonly cli_release_capability: string;
  readonly cli_update_check_capability: string;
  readonly cli_update_check_coalesce_ms: number;
}

export interface UsageLimitResult {
  readonly matched: boolean;
  readonly has_resets_at: boolean;
  readonly resets_at: string;
}

export function adminUserDeleteWebRoute(user_id: string): string;

export function adminUserDeleteHubRoute(user_id: string): string;

export function adminUserDeletionWebRoute(user_id: string): string;

export function adminUserDeletionHubRoute(user_id: string): string;

export function adminUserDetailWebRoute(user_id: string): string;

export function adminUserDetailHubRoute(user_id: string): string;

export function adminAuditLimit(is_finite: boolean, parsed: number): number;

export function adminOverviewActivityDays(is_finite: boolean, parsed: number): number;

export function adminOverviewUserLimit(is_finite: boolean, parsed: number): number;

export function adminOverviewRowLimit(is_finite: boolean, parsed: number): number;

export function adminHandleBackfillLimit(is_finite: boolean, value: number): number;

export function resolveMachineSpawnHarnessJson(command_json: string): string | undefined;

export function agentHarnessSpecJson(preset_id: string | undefined, runtime: string | undefined): string | undefined;

export function agentAccessGrantJson(preset_json: string, mode: string): string;

export function registrationAccessAskCapability(backend: string | undefined): string;

export function agentAccessModesJson(preset_json: string): string[];

export function normalizeAgentPresetRuntime(runtime_or_type: string | undefined): string | undefined;

export function agentLaunchExecutable(runtime: string): string;

export function agentPresetIndexForLauncher(runtime_or_type: string | undefined): number;

export function agentPresetIndexById(id: string | undefined): number;

export function refusedAgentHarnessMessage(runtime_or_type: string | undefined): string | undefined;

export function refusedAgentHarnessId(runtime_or_type: string | undefined): string | undefined;

export function initAgentPresetsJson(raw_json: string): number;

export function agentInstanceCommandCompletionSchemaJson(): string;

export function mentionCommandCompletionSchemaJson(): string;

export function parseSecretAccessRequestCardJson(raw_json: string): string | undefined;

export function parseSecretRequestCardJson(raw_json: string): string | undefined;

export function isSpaceSecretAccessJson(raw_json: string): boolean;

export function isRunStatusJson(raw_json: string): boolean;

export function isTerminalRunStatusJson(raw_json: string): boolean;

export function isActiveRunStatusJson(raw_json: string): boolean;

export function formatAgentTurnFailureNoticeBody(agent_name: string, safe_detail: string, status_lines: readonly string[]): string;

export function boundAgentTurnFailureDetail(detail: string | undefined): string;

export function agentUsageLimitFromError(error: string | undefined): UsageLimitResult;

export function isScopedBillingRefusalError(error: string | undefined): boolean;

export function isAccountBillingRefusalError(error: string | undefined): boolean;

export function isHarnessCredentialRefusalError(error: string | undefined): boolean;

export function isAgentUsageLimitLifecycle(layer: string | undefined, status: string | undefined, reason: string | undefined): boolean;

export function isAgentTurnFailureLifecycle(layer: string | undefined, status: string | undefined, reason: string | undefined): boolean;

export function isChannelResidentInstanceJson(raw_json: string): boolean;

export function isAgentInstanceOfflineReasonJson(raw_json: string): boolean;

export function isAddressableAgentInstanceJson(raw_json: string): boolean;

export function isAgentInstanceRestJson(raw_json: string): boolean;

export function isAgentStatusJson(raw_json: string): boolean;

export function isLiveAgentStatusJson(raw_json: string): boolean;

export function agentAvatarUrlFromMetadataJson(metadata_json: string, agent_type: string | undefined): string | undefined;

export function agentInstanceContractConstants(): AgentInstanceContractConstants;

export function machineDaemonContractConstants(): MachineDaemonContractConstants;

export function parseHumanWorkspaceResourceChangedMessageJson(raw_json: string): string | undefined;

export function parseHumanChannelCatalogChangedMessageJson(raw_json: string): string | undefined;

export function parseHumanTraceAccessServerMessageJson(raw_json: string): string | undefined;

export function parseTraceAccessGrantJson(raw_json: string): string | undefined;

export function parseBrowserReadAnswerJson(raw_json: string): string | undefined;

export function serverErrorReportJson(event_json: string): string;

export function clientErrorReportJson(event_json: string, original_code: string | undefined): string | undefined;

export function scrubDiagnosticText(text: string): string;

export function redactAppShellLocation(location: string): string;

export function isCodeIdentifierListJson(raw_json: string): boolean;
