// Generated from packages/protocol/mbt via `node scripts/verify-moonbit.mjs --write`. Do not edit by hand.
import type * as MoonBit from "./moonbit.d.ts";

export interface AssignConditionResultMbt {
  readonly ok: boolean;
  readonly field: string;
  readonly error: string;
  readonly tagsJson: string;
}

export interface ClientDefectReportMbt {
  readonly action: string;
  readonly name: string;
  readonly code?: string | undefined;
  readonly stack: string;
}

export interface GitHubRepoRefMbt {
  readonly owner: string;
  readonly repo: string;
}

export interface HubTransportRouteEntry {
  readonly httpMethod: string;
  readonly transport: string;
  readonly path: string;
}

export interface ParsedHandoffInstanceMentionMbt {
  readonly target: string;
  readonly sourceAgentName: string;
  readonly channelInstanceId: number;
  readonly successorName: string;
}

export interface TagValidationResultMbt {
  readonly ok: boolean;
  readonly error: string;
  readonly normalizedJson: string;
}

export function formatHandoffMentionJson(source_address: string, tags_json: string, direct_harness_id: string, has_harness_tag: boolean, condition_first: boolean): string;

export function formatAutoLaunchMentionJson(tags_json: string, direct_harness_id: string): string;

export function assignConditionFieldJson(raw_key: string, raw_value: string, tags_json: string): AssignConditionResultMbt;

export function parseAutoLaunchTagsJson(raw_envelope: string, has_resolved_harness: boolean, resolved_harness: string): TagValidationResultMbt;

export function validateAutoLaunchTagsJson(tags_json: string, has_resolved_harness: boolean, resolved_harness: string): TagValidationResultMbt;

export function checkTrailingConditionError(slice: string): string | undefined;

export function autoLaunchSummonPrefixLen(text: string): number;

export function isConditionSummonText(text: string): boolean;

export function decodeConditionValue(source: string): string;

export function quoteConditionValue(value: string): string;

export function machineTagSelects(tag: string, machine_id: string, has_name: boolean, machine_name: string): boolean;

export function machineMentionValue(machine_id: string, machine_name: string): string;

export function machineLaunchTagValue(machine_id: string): string;

export function launchReusePolicy(reuse: string): string | undefined;

export function hasReuseSugarSuffix(text: string): boolean;

export function parseHandoffInstanceTarget(raw: string): ParsedHandoffInstanceMentionMbt | undefined;

export function isAutoHandoffSuccessor(value: string): boolean;

export function isHandoffSuccessorName(value: string): boolean;

export function isAgentName(value: string): boolean;

export function githubRepositoryReference(value: string): GitHubRepoRefMbt | undefined;

export function repoSummonReference(value: string): string | undefined;

export function isAbsoluteLocalPath(value: string): boolean;

export function agentInvocationTailLength(tail: string): number;

export function withRouteFast(base_url: string, route: string): string | undefined;

export function deriveHumanConnectionUrlFast(hub_url: string): string | undefined;

export function normalizeHubUrl(input: string): string;

export function appSignInFinishPath(): string;

export function defaultHubUrl(): string;

export function buildWebProxyAgentInstanceRoute(space_id: string, channel_id: string, instance_id: string): string;

export function buildSpaceAppConnectionsRoute(api: string, space_id: string, channel_id: string): string;

export function buildGithubAppInstallRoute(api: string, space_id: string, mode: string, installation_id: string): string;

export function buildCompletionRoute(api: string, space_id: string, provider_id: string, source: string, channel_id: string, parent: string): string;

export function expandRouteTemplate(prefix: string, template: string, args: readonly string[]): string;

export function encodeFormComponent(input: string): string;

export function encodeUriComponent(input: string): string;

export function parseClientDefectReportJson(raw: string): ClientDefectReportMbt | undefined;

export function clientDefectAction(value: string): string | undefined;

export function directHubMethods(pathname: string): string[];

export function isEdgeHubRouteAllowed(http_method: string, pathname: string): boolean;

export function hubTransport(http_method: string, pathname: string): string | undefined;

export function matchesHubTransportSegment(segment: string, actual: string): boolean;

export function webProxyHubPath(url: string): string | undefined;

export function hubTransportRoutes(): HubTransportRouteEntry[];

export function parseLaunchParameterEvidenceJson(raw: string): string | undefined;
