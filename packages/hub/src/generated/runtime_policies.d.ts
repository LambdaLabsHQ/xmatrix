// Generated from packages/hub/mbt via `node scripts/verify-moonbit.mjs --write`. Do not edit by hand.
import type * as MoonBit from "./moonbit.d.ts";

export interface MbtAnalyticsPoint {
  readonly blobs: string[];
  readonly doubles: number[];
}

export interface MbtBackgroundAcquireResult {
  readonly granted: boolean;
  readonly retryAfterMs: number;
  readonly holders: MbtBackgroundPermitHolder[];
}

export interface MbtBackgroundAdmissionBudget {
  readonly stripes: number;
  readonly stripeLimit: number;
  readonly stripeMaintenanceLimit: number;
}

export interface MbtBackgroundPermitHolder {
  readonly holder: string;
  readonly lane: string;
  readonly expiresAt: number;
}

export interface MbtChannelOpenPhaseMetrics {
  readonly mode: string;
  readonly authParseWallMs: number;
  readonly historyWallMs: number;
  readonly bundleWallMs: number;
  readonly privateResultsWallMs: number;
  readonly privateRefsFirstWallMs: number;
  readonly privateObjectsWallMs: number;
  readonly privateRefsReauthWallMs: number;
  readonly editsAndPagesWallMs: number;
  readonly launchesWallMs: number;
  readonly memoryContextWallMs: number;
  readonly sidecarsWallMs: number;
  readonly revocationWallMs: number;
  readonly historyRowCount: number;
  readonly privateResultCount: number;
}

export interface MbtConnectorAppPolicyDbConfig {
  readonly ok: boolean;
  readonly error: string;
  readonly connectionString: string;
  readonly shardId: string;
  readonly applicationName: string;
  readonly hasConnectTimeoutMs: boolean;
  readonly connectTimeoutMs: number;
  readonly statementTimeoutMs: number;
  readonly transactionTimeoutMs: number;
  readonly lockTimeoutMs: number;
}

export interface MbtDeletionBlocker {
  readonly kind: string;
  readonly spaceId?: string | undefined;
  readonly name?: string | undefined;
  readonly hasMembers: boolean;
  readonly members: number;
}

export interface MbtDeletionBlockerFailure {
  readonly code: string;
  readonly status: number;
  readonly message: string;
}

export interface MbtDeletionOwnedSpace {
  readonly spaceId: string;
  readonly name: string;
  readonly members: number;
  readonly hasPaidSubscription: boolean;
  readonly hasPendingCheckout: boolean;
  readonly isPinned: boolean;
}

export interface MbtDeletionPolicyInput {
  readonly actorUserId: string;
  readonly targetUserId: string;
  readonly targetIsPlatformAdmin: boolean;
  readonly hasAuthUser: boolean;
  readonly authUserEmail?: string | undefined;
  readonly requestState?: string | undefined;
  readonly fencesCleared: boolean;
  readonly ownedSpaces: MbtDeletionOwnedSpace[];
  readonly memberships: MbtDeletionSpaceImpact[];
  readonly activeExecutions: number;
  readonly credentialCapacityExceeded: boolean;
  readonly overflow: boolean;
}

export interface MbtDeletionPreview {
  readonly userId: string;
  readonly email?: string | undefined;
  readonly eligible: boolean;
  readonly blockers: MbtDeletionBlocker[];
  readonly soloOwnedSpacesToClose: MbtDeletionSpaceImpact[];
  readonly membershipsToRemove: MbtDeletionSpaceImpact[];
}

export interface MbtDeletionSpaceImpact {
  readonly spaceId: string;
  readonly name: string;
}

export interface MbtInflateResult {
  readonly ok: boolean;
  readonly error: string;
  readonly data: Uint8Array;
  readonly end: number;
}

export interface MbtLightweightTextTaskSelection {
  readonly model?: string | undefined;
  readonly effort?: string | undefined;
}

export interface MbtLiveOverlayFields {
  readonly ok: boolean;
  readonly channelInstanceId: string;
  readonly agentName: string;
  readonly label: string;
  readonly connectedAt: string;
  readonly lastSeenAt: string;
  readonly status: string;
  readonly offlineReason?: string | undefined;
}

export interface MbtLiveOverlayInput {
  readonly sessionChannelInstanceId?: string | undefined;
  readonly existingChannelInstanceId?: string | undefined;
  readonly existingAgentName?: string | undefined;
  readonly sessionAgentName?: string | undefined;
  readonly existingLabel?: string | undefined;
  readonly existingConnectedAt?: string | undefined;
  readonly sessionConnectedAt: string;
  readonly sessionLastSeenAt: string;
  readonly nowIso: string;
  readonly inputStatus?: string | undefined;
  readonly runInstanceStatus?: string | undefined;
  readonly inputOfflineReason?: string | undefined;
}

export interface MbtLiveRunFieldEntry {
  readonly field: string;
  readonly snapshotPresent: boolean;
  readonly proofPresent: boolean;
  readonly equal: boolean;
  readonly statusValue: string;
}

export interface MbtMessageCoordinationDurations {
  readonly routeMs: number;
  readonly prepareMs: number;
  readonly reserveMs: number;
  readonly encodeMs: number;
  readonly appendMs: number;
  readonly confirmMs: number;
  readonly totalMs: number;
}

export interface MbtOkfFrontmatterSplit {
  readonly frontmatter?: string | undefined;
  readonly body: string;
}

export interface MbtOkfIndexEntry {
  readonly name: string;
  readonly title: string;
  readonly description?: string | undefined;
  readonly directory: boolean;
}

export interface MbtOkfPageConcept {
  readonly pageId: string;
  readonly title: string;
  readonly revision: number;
  readonly body: string;
  readonly actor: string;
  readonly createdAt: string;
  readonly resource: string;
}

export interface MbtSelectApplyResult {
  readonly isUndefined: boolean;
  readonly valueJson: string;
}

export interface MbtSelectParseResult {
  readonly ok: boolean;
  readonly error: string;
  readonly projectionJson: string;
}

export interface MbtSerializeAgentFields {
  readonly channelInstanceId: string;
  readonly label: string;
  readonly status: string;
  readonly offlineReason?: string | undefined;
}

export interface MbtSerializeAgentFieldsInput {
  readonly agentName: string;
  readonly sessionChannelInstanceId?: string | undefined;
  readonly inputStatus?: string | undefined;
  readonly runInstanceStatus: string;
  readonly inputOfflineReason?: string | undefined;
}

export interface MbtSlowCoordinationLog {
  readonly shouldLog: boolean;
  readonly isWarn: boolean;
  readonly errorCode: string;
  readonly routeMs: number;
  readonly prepareMs: number;
  readonly reserveMs: number;
  readonly encodeMs: number;
  readonly appendMs: number;
  readonly confirmMs: number;
  readonly totalMs: number;
}

export interface MbtTextTaskHarnessParam {
  readonly id: string;
  readonly category?: string | undefined;
  readonly options: string[];
}

export interface MbtTextTaskModelOption {
  readonly model: string;
  readonly names: string[];
  readonly description?: string | undefined;
  readonly efforts: string[];
  readonly isDefault: boolean;
  readonly allowed: boolean;
}

export function adminUserDeletionBlockerFailure(kind: string, spaceId: string | undefined, name: string | undefined): MbtDeletionBlockerFailure;

export function buildAdminUserDeletionPreview(input: MbtDeletionPolicyInput): MbtDeletionPreview;

export function parseAgentInstanceHibernationAttachmentJson(valueJson: string, nowMs: number, normalizedClientPlatform: string | undefined, hasClientPlatform: boolean, normalizedClientReleaseChannel: string | undefined, hasClientReleaseChannel: boolean, isLiveInstanceStatus: boolean, hasPresentation: boolean, sanitizedPresentationJson: string | undefined): string | undefined;

export function sanitizeRunLaunchContextWatermarkJson(valueJson: string): string | undefined;

export function computeSerializeAgentFields(input: MbtSerializeAgentFieldsInput): MbtSerializeAgentFields;

export function computeLiveOverlayFields(input: MbtLiveOverlayInput): MbtLiveOverlayFields;

export function earliestIsoTimestamp(values: readonly string[], fallbackNowIso: string): string;

export function buildApprovalPreviewJson(intent: string | undefined, httpMethod: string, reqPath: string, account: string | undefined, digest: string | undefined, hasBefore: boolean, beforeJson: string, hasBody: boolean, bodyJson: string): string;

export function describeResourceDiffJson(httpMethod: string, hasBefore: boolean, beforeJson: string, hasBody: boolean, bodyJson: string): string;

export function scrubConnectorSecretsJson(valueJson: string, depth: number): string;

export function hasSecretKeyNameJson(valueJson: string, depth: number): boolean;

export function findForbiddenObjectKeyJson(valueJson: string, depth: number): string | undefined;

export function isConnectorSecretKey(key: string): boolean;

export function selectLightweightTextTaskOptions(catalog: readonly MbtTextTaskModelOption[], parameters: readonly MbtTextTaskHarnessParam[], parameterModel: string | undefined): MbtLightweightTextTaskSelection;

export function isSubstantiveChannelEdit(previousBody: string, nextBody: string, hasSequence: boolean, sequence: number): boolean;

export function parseHumanChannelLiveDeliveryJson(valueJson: string, updateJson: string, positionValid: boolean, pubEvidenceJson: string): string | undefined;

export function parseAgentChannelLiveDeliveryJson(valueJson: string, updateJson: string, positionValid: boolean, pubEvidenceJson: string): string | undefined;

export function buildChannelOpenObservationPoint(outcomeRaw: string, versionRaw: string | undefined, totalWallMs: number, unaccountedWallMs: number, metrics: MbtChannelOpenPhaseMetrics): MbtAnalyticsPoint;

export function createChannelOpenPhaseMetrics(mode: string): MbtChannelOpenPhaseMetrics;

export function connectorAppPolicyDbConfig(connectionString: string | undefined, shardIdRaw: string | undefined, receipt: boolean): MbtConnectorAppPolicyDbConfig;

export function buildConnectorIngressUrl(origin: string, providerId: string, spaceId: string, ingressKey: string): string;

export function encodeConnectorSecretBase64Url(bytes: Uint8Array): string;

export function isRecoverableLaunchFailure(detail: string): boolean;

export function formatLiveRunAdmissionMismatch(prefix: string, entries: readonly MbtLiveRunFieldEntry[]): string | undefined;

export function liveRunAdmissionMismatches(entries: readonly MbtLiveRunFieldEntry[]): string[];

export function isLiveRunStatus(status: string): boolean;

export function formatOpenApiOperationList(header: string, lines: readonly string[], narrowHint: string, limit: number): string;

export function splitOpenApiSchemaSelector(selector: string | undefined): string[];

export function formatOpenApiOutputText(hasValue: boolean, cleanedJson: string, emptyFallback: string): string;

export function stripOpenApiSecretsJson(valueJson: string, stripReviewDetails: boolean, depth: number): string;

export function validateOpenApiNoSecretsJson(valueJson: string, message: string, depth: number): string | undefined;

export function isForbiddenObjectKey(key: string): boolean;

export function isOpenApiSecretKey(key: string): boolean;

export function inflateAt(input: Uint8Array, start: number): MbtInflateResult;

export function okfIndexDocument(heading: string, entries: readonly MbtOkfIndexEntry[], root: boolean): string;

export function okfFrontmatterTitle(frontmatter: string | undefined): string | undefined;

export function okfSplitFrontmatter(text: string): MbtOkfFrontmatterSplit;

export function okfConceptDocument(page: MbtOkfPageConcept, fileKeys: readonly string[], fileVals: readonly string[]): string;

export function okfUnlinkPages(body: string, file: string, pageKeys: readonly string[], pageVals: readonly string[]): string;

export function okfResolveBundlePath(fromFile: string, link: string): string | undefined;

export function okfLinkPages(body: string, fileKeys: readonly string[], fileVals: readonly string[]): string;

export function okfPageDescription(body: string): string | undefined;

export function okfFormatActor(kind: string, id: string, trimmedAgentName: string): string;

export function okfAgentNameSlugRaw(normalizedLabel: string): string;

export function okfIsReservedFile(path: string): boolean;

export function postgresAdminOverviewStateQuery(): string;

export function buildPostgresAdminOverviewQuery(facts: string): string;

export function postgresAdminOverviewUnrolledFactsSql(activityGroupsSql: string): string;

export function postgresAdminOverviewRolledFactsSql(activityGroupsSql: string): string;

export function backgroundAdmissionAcquire(holders: readonly MbtBackgroundPermitHolder[], limit: number, maintenanceLimit: number, leaseMs: number, holder: string, lane: string, now: number): MbtBackgroundAcquireResult;

export function admissionStripe(channelId: string, stripes: number): number;

export function backgroundAdmissionBudget(passLimitRaw: string | undefined, stripesRaw: string | undefined): MbtBackgroundAdmissionBudget;

export function admissionRetryDelayMs(retryAfterMs: number, consecutiveRefusals: number, random: number): number;

export function buildSlowMessageCoordinationLog(outcome: string, errorCode: string | undefined, durations: MbtMessageCoordinationDurations): MbtSlowCoordinationLog;

export function buildAgentLaunchCoordinatorPoint(outcome: string, preparedToWakeMs: number, wakeToClaimMs: number, claimBatchSize: number, eligibleCount: number, oldestEligibleAgeMs: number, maintainMs: number, versionRaw: string | undefined): MbtAnalyticsPoint;

export function buildChannelReservationCleanupPoint(outcome: string, deleted: number, remaining: number, oldestAgeMs: number, durationMs: number, versionRaw: string | undefined): MbtAnalyticsPoint;

export function buildMessageCoordinationPoint(outcome: string, errorCode: string | undefined, durations: MbtMessageCoordinationDurations, versionRaw: string | undefined, sampleRateRaw: string | undefined, slowMsRaw: string | undefined, sampled: boolean): MbtAnalyticsPoint | undefined;

export function coordinationSlowMs(raw: string | undefined): number;

export function coordinationSampleRate(raw: string | undefined): number;

export function applySelectProjectionJson(valueJson: string, projectionJson: string): MbtSelectApplyResult;

export function parseSelectProjectionJson(expression: string): MbtSelectParseResult;
