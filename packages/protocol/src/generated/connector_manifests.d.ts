// Generated from packages/protocol/mbt via `node scripts/verify-moonbit.mjs --write`. Do not edit by hand.
import type * as MoonBit from "./moonbit.d.ts";

export interface MbtCompletionArgument {
  readonly id: string;
  readonly label: string;
  readonly source: string;
  readonly trailingDelimiter?: string | undefined;
  readonly next?: MbtCompletionLeafArgument | undefined;
}

export interface MbtCompletionLeafArgument {
  readonly id: string;
  readonly label: string;
  readonly source: string;
  readonly trailingDelimiter?: string | undefined;
}

export interface MbtConnectorAction {
  readonly id: string;
  readonly label: string;
  readonly description: string;
  readonly requiredCapabilities?: readonly string[] | undefined;
  readonly effect?: string | undefined;
  readonly resultPreview?: string | undefined;
  readonly usage?: string | undefined;
  readonly completion?: MbtConnectorActionCompletion | undefined;
}

export interface MbtConnectorActionCompletion {
  readonly trailingDelimiter?: string | undefined;
  readonly arguments?: MbtCompletionArgument | undefined;
}

export interface MbtConnectorAuth {
  readonly authType: string;
  readonly scopes: string[];
  readonly secretRefs: string[];
  readonly capabilities?: readonly MbtConnectorAuthCapability[] | undefined;
}

export interface MbtConnectorAuthCapability {
  readonly id: string;
  readonly label: string;
  readonly description: string;
  readonly scopes: string[];
}

export interface MbtConnectorCredential {
  readonly id: string;
  readonly label: string;
  readonly description: string;
  readonly generated: boolean;
  readonly managed: boolean;
  readonly required: boolean;
  readonly signIn?: string | undefined;
  readonly plain: boolean;
  readonly verify?: string | undefined;
}

export interface MbtConnectorEventFeature {
  readonly id: string;
  readonly label: string;
  readonly description: string;
}

export interface MbtConnectorEventSource {
  readonly label: string;
  readonly description: string;
  readonly pattern: string;
  readonly placeholder: string;
}

export interface MbtConnectorEvents {
  readonly ingressDisabled: boolean;
  readonly singleSource?: string | undefined;
  readonly source: MbtConnectorEventSource;
  readonly features: MbtConnectorEventFeature[];
  readonly defaultFeatures: string[];
}

export interface MbtConnectorManifest {
  readonly id: string;
  readonly builtIn: boolean;
  readonly name: string;
  readonly kind: string;
  readonly status: string;
  readonly description: string;
  readonly defaultPermission?: string | undefined;
  readonly resultRetentionDays?: number | undefined;
  readonly resultPreview?: string | undefined;
  readonly auth: MbtConnectorAuth;
  readonly connectionMetadata?: readonly MbtConnectorMetadataField[] | undefined;
  readonly oauth?: MbtConnectorOAuth | undefined;
  readonly credentials?: readonly MbtConnectorCredential[] | undefined;
  readonly events?: MbtConnectorEvents | undefined;
  readonly actions: MbtConnectorAction[];
}

export interface MbtConnectorMetadataField {
  readonly id: string;
  readonly label: string;
  readonly description: string;
  readonly required: boolean;
  readonly placeholder?: string | undefined;
  readonly pattern?: string | undefined;
  readonly valueType?: string | undefined;
  readonly maxItems?: number | undefined;
  readonly itemMaxLength?: number | undefined;
}

export interface MbtConnectorOAuth {
  readonly authorizeUrl: string;
  readonly tokenUrl: string;
  readonly scopes: string[];
  readonly scopeSeparator?: string | undefined;
  readonly tokenRequest?: string | undefined;
  readonly clientAuth?: string | undefined;
  readonly pkce?: string | undefined;
  readonly stateLimit?: number | undefined;
  readonly tokenField: string;
  readonly extraAuthorizeParams?: readonly MbtStringPair[] | undefined;
  readonly flow?: string | undefined;
}

export interface MbtConnectorReceiptEntry {
  readonly subject: string;
  readonly status?: string | undefined;
  readonly detail: string;
  readonly isPrivate: boolean;
}

export interface MbtGitHubPullRequestFactCheck {
  readonly name: string;
  readonly url?: string | undefined;
}

export interface MbtGitHubPullRequestLatestCi {
  readonly sha: string;
  readonly state: string;
  readonly failed?: readonly MbtGitHubPullRequestFactCheck[] | undefined;
  readonly more: number;
}

export interface MbtGitHubPullRequestPendingReview {
  readonly actor: string;
  readonly summary: string;
  readonly path?: string | undefined;
  readonly line: number;
  readonly url?: string | undefined;
}

export interface MbtGitHubPullRequestStatusFact {
  readonly repository: string;
  readonly number: number;
  readonly url: string;
  readonly state: string;
  readonly title?: string | undefined;
  readonly reviewState?: string | undefined;
  readonly latestCi?: MbtGitHubPullRequestLatestCi | undefined;
  readonly releaseLabel?: string | undefined;
  readonly actor?: string | undefined;
  readonly pendingReviews?: readonly MbtGitHubPullRequestPendingReview[] | undefined;
}

export interface MbtStringPair {
  readonly key: string;
  readonly value: string;
}

export function connectorFixSettled(remedyKind: string, remedyField: string | undefined, hasConnection: boolean, status: string, lastCheckedAt: string | undefined, hasCredentialFields: boolean, credentialFields: readonly string[], askedAt: string): boolean;

export function settingAddressFixJson(address: string): string | undefined;

export function settingAddress(providerId: string, remedyKind: string, remedyField: string | undefined): string;

export function connectorReceiptFixesOfJson(metadataJson: string): string;

export function proposedValueJson(rawJson: string): string | undefined;

export function proposedValueStr(value: string): string | undefined;

export function connectorReceiptPreview(preview: string): string | undefined;

export function parseConnectorReceipt(body: string): readonly MbtConnectorReceiptEntry[] | undefined;

export function connectorReceiptBody(lines: readonly string[]): string;

export function appResultRetentionNotice(appId: string): string | undefined;

export function appResultRetentionDays(appId: string): number | undefined;

export function connectorReceiptMessageId(executionMessageId: string, appId: string): string;

export function googleIdentityScopes(): string[];

export function parseLegacyGitHubWorkflowRunBodyJson(body: string): string | undefined;

export function githubWorkflowRunFactOfJson(metadataJson: string): string | undefined;

export function formatGitHubWorkflowRunFactJson(factJson: string): string | undefined;

export function githubWorkflowRunEntryStatusLabel(status: string, verdict: string | undefined, replacedByRunId: number): string;

export function githubWorkflowRunGroupStateLabel(state: string): string;

export function githubStandaloneRunBlockMessageId(runId: number, channelId: string): string;

export function githubCommitRunBlockMessageId(repository: string, commitSha: string, channelId: string): string;

export function normalizeGitHubWorkflowRunName(name: string): string;

export function githubPullRequestFactOfJson(metadataJson: string): string | undefined;

export function formatGitHubPullRequestStatusBody(fact: MbtGitHubPullRequestStatusFact): string;

export function githubPullRequestStatusLabel(state: string, reviewState: string | undefined, releaseLabel: string | undefined, pendingCount: number): string;

export function githubPullRequestBlockMessageId(repository: string, number: number, channelId: string): string;

export function connectorResultPreviewOf(providerId: string, actionId: string): string;

export function spaceConnectorManifest(): MbtConnectorManifest;

export function appConnectorProviderManifests(): MbtConnectorManifest[];

export function eventConnectorManifests(): MbtConnectorManifest[];

export function githubRequiredCapabilities(features: readonly string[]): string[];

export function githubRepositoryFeatureLabel(feature: string): string | undefined;

export function githubDefaultRepositoryFeatures(): string[];

export function githubRepositoryFeatures(): string[];

export function normalizeSentryPublicIntegrationScopesJson(rawJson: string): string | undefined;

export function sentryPublicIntegrationProjectAdminScopes(): string[];

export function sentryPublicIntegrationProjectWriteScopes(): string[];

export function sentryPublicIntegrationScopes(): string[];
