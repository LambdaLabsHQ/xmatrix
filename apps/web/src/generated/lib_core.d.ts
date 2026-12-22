// Generated from apps/web/mbt via `node scripts/verify-moonbit.mjs --write`. Do not edit by hand.
import type * as MoonBit from "./moonbit.d.ts";

export interface MbtAttributedShareParams {
  readonly source: string;
  readonly medium: string;
  readonly content: string;
  readonly cleanHash: string;
}

export interface MbtCalcBlockData {
  readonly title?: string | undefined;
  readonly inputs: MbtCalcInputDef[];
  readonly outputs: MbtCalcOutputDef[];
}

export interface MbtCalcEvalResult {
  readonly ok: boolean;
  readonly value: number;
}

export interface MbtCalcInputDef {
  readonly name: string;
  readonly label: string;
  readonly defaultValue: number;
  readonly min: number;
  readonly max: number;
  readonly step: number;
}

export interface MbtCalcOutputDef {
  readonly name: string;
  readonly label: string;
  readonly expr: string;
  readonly unit?: string | undefined;
}

export interface MbtCalcVar {
  readonly name: string;
  readonly value: number;
}

export interface MbtChecklistBlockData {
  readonly title?: string | undefined;
  readonly items: MbtChecklistItemData[];
}

export interface MbtChecklistItemData {
  readonly text: string;
  readonly checked: boolean;
}

export interface MbtCompareBlockData {
  readonly title?: string | undefined;
  readonly headers: string[];
  readonly rows: readonly string[][];
}

export interface MbtConnectionStatus {
  readonly providerId: string;
  readonly status: string;
}

export interface MbtConnectorCategoryIndices {
  readonly title: string;
  readonly indices: number[];
}

export interface MbtConnectorGroupIndices {
  readonly title: string;
  readonly indices: number[];
  readonly hasCategories: boolean;
  readonly categories: MbtConnectorCategoryIndices[];
}

export interface MbtConnectorListItem {
  readonly id: string;
  readonly name: string;
  readonly status: string;
  readonly kind: string;
}

export interface MbtEvaluatedMeta {
  readonly kind: string;
  readonly typeLabel: string;
  readonly hasTotalItems: boolean;
  readonly totalItems: number;
}

export interface MbtFaqBlockData {
  readonly title?: string | undefined;
  readonly items: MbtFaqItemData[];
}

export interface MbtFaqItemData {
  readonly question: string;
  readonly answer: string;
}

export interface MbtGuideFrontMatter {
  readonly title: string;
  readonly description: string;
  readonly markdown: string;
}

export interface MbtGuideLinkRewrite {
  readonly basePath: string;
  readonly hash: string;
}

export interface MbtHeaderRequestInfo {
  readonly hasEffect: boolean;
  readonly effectAppName: string;
  readonly holder: string;
}

export interface MbtHeaderTraceEntry {
  readonly anchorLine: number;
  readonly status: string;
  readonly hasRequestIndex: boolean;
  readonly requestIndex: number;
}

export interface MbtHubHopResponseDecision {
  readonly outcome: string;
  readonly hasStatus: boolean;
  readonly status: number;
}

export interface MbtHubTransportAttemptInput {
  readonly hasWindow: boolean;
  readonly isStringInput: boolean;
  readonly hasNonStringBody: boolean;
  readonly hasApiPath: boolean;
  readonly methodName: string;
  readonly transport: string;
  readonly hasToken: boolean;
  readonly admitted: boolean;
  readonly isExtension: boolean;
  readonly edgeAvailable: boolean;
  readonly tokenExpired: boolean;
}

export interface MbtHubTransportPlan {
  readonly mode: string;
  readonly reason: string;
  readonly transport: string;
  readonly preRenew: boolean;
  readonly hops: string[];
}

export interface MbtHumanPacketState {
  frameCount: number;
  charCount: number;
  timerActive: boolean;
  disposed: boolean;
  readonly visibleOrder: unknown;
  readonly visibleSet: unknown;
}

export interface MbtInlineTraceEntryInput {
  readonly kind: string;
  readonly status: string;
  readonly hasRequest: boolean;
  readonly hasHits: boolean;
  readonly hits: number;
  readonly shape: string;
  readonly note: string;
  readonly isPrivate: boolean;
  readonly hasInlineText: boolean;
  readonly inlineText: string;
  readonly hasPreview: boolean;
  readonly previewKind: string;
}

export interface MbtInlineTraceRequestInput {
  readonly holder: string;
  readonly reply: string;
  readonly outcome: string;
  readonly hasDurationMs: boolean;
  readonly durationMs: number;
  readonly hasEffect: boolean;
  readonly effectMethod: string;
  readonly effectTarget: string;
  readonly effectAction: string;
  readonly effectShape: string;
  readonly effectPrivate: boolean;
  readonly effectAppName: string;
}

export interface MbtInlineTraceSummary {
  readonly primary: string;
  readonly shape?: string | undefined;
  readonly duration?: string | undefined;
  readonly hasHits: boolean;
  readonly hits: number;
  readonly isPrivate: boolean;
  readonly note?: string | undefined;
  readonly attachRequest: boolean;
  readonly inspectable: boolean;
}

export interface MbtKeyValue {
  readonly key: string;
  readonly value: string;
}

export interface MbtLineRangeOffsets {
  readonly from: number;
  readonly to: number;
  readonly anchorEnd: number;
}

export interface MbtMarkdownImageMatch {
  readonly alt: string;
  readonly rawUrl: string;
}

export interface MbtNonApiErrorDecision {
  readonly isDefect: boolean;
  readonly error: MbtUserFacingError;
}

export interface MbtOwnedCardCandidateInput {
  readonly text: string;
  readonly holder: string;
  readonly settled: boolean;
}

export interface MbtParsedConnectorReplCell {
  readonly provider: string;
  readonly action: string;
  readonly target: string;
  readonly modifiers: string;
  readonly bodyText: string;
  readonly bodyLanguage: string;
}

export interface MbtPersistCancelResult {
  readonly cancelChannelIds: string[];
  readonly cancelBatch: boolean;
}

export interface MbtPersistFlushResult {
  readonly cancelChannelIds: string[];
  readonly cancelBatch: boolean;
  readonly flushChannelIds: string[];
}

export interface MbtPersistHoldResult {
  readonly cancelChannelIds: string[];
  readonly cancelBatch: boolean;
  readonly hasDirty: boolean;
}

export interface MbtPersistQueueState {
  readonly debounceMs: number;
  readonly immediateTimers: unknown;
  readonly immediateOrder: unknown;
  readonly lastPersistAt: unknown;
  readonly backgroundDirty: unknown;
  readonly backgroundOrder: unknown;
  batchTimerActive: boolean;
}

export interface MbtPersistSchedulePlan {
  readonly action: string;
  readonly delayMs: number;
}

export interface MbtPollBlockData {
  readonly id: string;
  readonly question: string;
  readonly options: string[];
}

export interface MbtProblemCopyStatic {
  readonly stepsLabel: string;
  readonly detailsLabel: string;
  readonly noProviderDetail: string;
  readonly copy: string;
  readonly copied: string;
  readonly sendAgain: string;
  readonly sending: string;
  readonly resent: string;
  readonly resendFailed: string;
  readonly openMachine: string;
  readonly machineAutomaticTitle: string;
  readonly machineAutomaticReason: string;
  readonly machineAutomaticRetry: string;
  readonly machineSomeoneElses: string;
  readonly machineStepsLabel: string;
  readonly machineOpenApp: string;
  readonly machineOpenAppOrRun: string;
  readonly machineSendAgain: string;
  readonly machineWaiting: string;
  readonly daemonTryAgain: string;
  readonly daemonTryingAgain: string;
  readonly daemonPermTitle: string;
  readonly daemonPermExplanation: string;
  readonly daemonPermSteps: string[];
  readonly daemonFileInUseTitle: string;
  readonly daemonFileInUseExplanation: string;
  readonly daemonFileInUseSteps: string[];
  readonly daemonStoppedTitle: string;
  readonly daemonStoppedExplanation: string;
  readonly daemonStoppedSteps: string[];
  readonly turnUsageExplanation: string;
  readonly turnUsageSteps: string[];
  readonly turnRateExplanation: string;
  readonly turnRateSteps: string[];
  readonly turnRefusedExplanation: string;
  readonly turnRefusedSteps: string[];
  readonly turnStalledExplanation: string;
  readonly turnStalledSteps: string[];
  readonly turnUnreachableExplanation: string;
  readonly turnUnreachableSteps: string[];
  readonly turnExitedExplanation: string;
  readonly turnExitedSteps: string[];
  readonly turnNoStatusExplanation: string;
  readonly turnNoStatusSteps: string[];
  readonly turnUnknownExplanation: string;
  readonly turnUnknownSteps: string[];
  readonly turnContinueLabel: string;
  readonly stalledExplanation: string;
  readonly stalledStepsLabel: string;
  readonly stalledSteps: string[];
  readonly stalledStop: string;
  readonly stalledStopping: string;
  readonly stalledTrace: string;
  readonly stalledEndedLabel: string;
  readonly lifecycleStepsLabel: string;
  readonly lifecycleRawLabel: string;
}

export interface MbtProxyMethodMeta {
  readonly methodName: string;
  readonly hasBodyFlag: boolean;
  readonly bodyFlag: boolean;
  readonly binaryBody: boolean;
  readonly fixedBody?: string | undefined;
  readonly requestHeaders: string[];
  readonly streamResponse: boolean;
  readonly responseHeaders: string[];
  readonly skipAuthorization: boolean;
  readonly hasMethodTarget: boolean;
}

export interface MbtProxyRouteMeta {
  readonly routeId: number;
  readonly pattern: string;
  readonly methods: MbtProxyMethodMeta[];
  readonly hasStaticTarget: boolean;
  readonly staticTarget: string;
  readonly webOnly: MbtKeyValue[];
}

export interface MbtProxyTargetResolution {
  readonly ok: boolean;
  readonly route: string;
  readonly errorStatus: number;
  readonly errorMessage: string;
}

export interface MbtPublicPageAuthor {
  readonly kind: string;
  readonly label: string;
}

export interface MbtReceiptBodyResult {
  readonly header?: string | undefined;
  readonly kind: string;
  readonly strippedText: string;
  readonly tsvHeaders: string[];
  readonly tsvRows: readonly string[][];
}

export interface MbtRelativeTimeParts {
  readonly valid: boolean;
  readonly value: number;
  readonly unit: string;
}

export interface MbtTabularRowShape {
  readonly keys: string[];
  readonly scalarFlags: boolean[];
}

export interface MbtTraceHeaderStamp {
  readonly tone: string;
  readonly label: string;
}

export interface MbtTraceSpanInput {
  readonly startLine: number;
  readonly endLine: number;
  readonly anchorLine: number;
  readonly status: string;
}

export interface MbtTracedLineRowPlan {
  readonly lineNumber: number;
  readonly rawText: string;
  readonly highlightedHtml?: string | undefined;
  readonly hasEntry: boolean;
  readonly entryIndex: number;
  readonly spanStatus?: string | undefined;
}

export interface MbtUserFacingError {
  readonly message: string;
  readonly retryable: boolean;
  readonly requiresSignIn: boolean;
  readonly reference?: string | undefined;
  readonly report?: string | undefined;
}

export interface MbtXIntentPlan {
  readonly text: string;
  readonly content: string;
}

export function groupConnectorIndices(connectors: readonly MbtConnectorListItem[], connections: readonly MbtConnectionStatus[]): MbtConnectorGroupIndices[];

export function orderConnectorIndices(connectors: readonly MbtConnectorListItem[], connections: readonly MbtConnectionStatus[]): number[];

export function getConnectorAgentUseCases(provider_id: string): string[];

export function rewriteGuideLinkHref(href: string): MbtGuideLinkRewrite | undefined;

export function resolveGuideSlugFile(slug: readonly string[]): string | undefined;

export function extractGuideBodyAfterHeading(markdown: string, title_start: number): string;

export function parseGuideFrontMatter(raw: string): MbtGuideFrontMatter | undefined;

export function guideBasePath(file: string): string;

export function parseConnectorReceiptBody(body: string): MbtReceiptBodyResult;

export function formatCompactFlatRecordSummary(keys: readonly string[], previews: readonly string[]): string;

export function formatScalarPreviewArray(length: number): string;

export function formatScalarPreviewObjectKeys(keys: readonly string[]): string;

export function formatScalarPreviewString(value: string): string;

export function computeTabularColumns(rows: readonly MbtTabularRowShape[]): readonly string[] | undefined;

export function classifyEvaluatedMeta(js_type: string, is_null_or_undef: boolean, is_array: boolean, is_integer: boolean, item_or_key_count: number): MbtEvaluatedMeta;

export function parseConnectorReplCell(body: string, provider: string, action: string, start: number, command_end: number, has_target: boolean, target_start: number, target_end: number): MbtParsedConnectorReplCell | undefined;

export function decideHubHopResponse(hop: string, status: number, has_edge_proxy_marker: boolean, is_extension: boolean, renewed_after_401: boolean): MbtHubHopResponseDecision;

export function decideHubHopError(transport: string, aborted: boolean): string;

export function decideHubRenewalOutcome(result: string): string;

export function planHubTransportAttempt(input: MbtHubTransportAttemptInput): MbtHubTransportPlan;

export function humanPacketDispose(state: MbtHumanPacketState): boolean;

export function humanPacketTake(state: MbtHumanPacketState): boolean;

export function humanPacketPush(state: MbtHumanPacketState, is_json: boolean, frame_type: string, block_id: string, status: string, has_live_rev: boolean, live_rev: number, has_visible_text: boolean, char_len: number): string;

export function createHumanPacketState(): MbtHumanPacketState;

export function resolveHumanPacketMs(has_explicit: boolean, explicit_ms: number, is_mobile: boolean): number;

export function isDeferredHumanFrame(frame_type: string, status: string, has_live_rev: boolean, live_rev: number, has_visible_text: boolean): boolean;

export function parsePollBlock(raw: string): MbtPollBlockData | undefined;

export function parseCalcBlock(raw: string): MbtCalcBlockData | undefined;

export function evaluateCalcFormula(expr: string, vars: readonly MbtCalcVar[]): MbtCalcEvalResult;

export function parseChecklistBlock(raw: string): MbtChecklistBlockData | undefined;

export function parseCompareBlock(raw: string): MbtCompareBlockData | undefined;

export function matchOwnedCardIndexForRequest(want_text: string, want_holder: string, status: string, candidates: readonly MbtOwnedCardCandidateInput[]): number;

export function summarizeTraceHeader(state: string, has_duration_ms: boolean, duration_ms: number, trace: readonly MbtHeaderTraceEntry[], requests: readonly MbtHeaderRequestInfo[]): MbtTraceHeaderStamp | undefined;

export function formatInlineTraceSummary(entry: MbtInlineTraceEntryInput, req: MbtInlineTraceRequestInput | undefined): MbtInlineTraceSummary | undefined;

export function formatDurationMs(has_ms: boolean, ms: number): string | undefined;

export function lineRangeOffsets(source: string, start_line: number, end_line: number): MbtLineRangeOffsets | undefined;

export function buildTracedLineRows(source: string, highlighted_html: string | undefined, trace: readonly MbtTraceSpanInput[]): MbtTracedLineRowPlan[];

export function splitHighlightedHtmlLines(html: string): string[];

export function formatStalledTurnSettledSummary(locale: string, has_agent: boolean, agent: string, has_minutes: boolean, minutes: number, count: number): string;

export function formatStalledTurnTitle(locale: string, has_agent: boolean, agent: string, has_minutes: boolean, minutes: number, has_turns: boolean, turns: number): string;

export function formatProblemCount(locale: string, kind: string, count: number): string;

export function formatProblemTemplate(locale: string, kind: string, arg: string): string;

export function getProblemCopyStatic(locale: string): MbtProblemCopyStatic;

export function computeRelativeTimeParts(has_then: boolean, then_ms: number, now_ms: number): MbtRelativeTimeParts;

export function persistQueueCancelTimers(state: MbtPersistQueueState): MbtPersistCancelResult;

export function persistQueuePurgeChannel(state: MbtPersistQueueState, channel_id: string): boolean;

export function persistQueuePurgeAll(state: MbtPersistQueueState): MbtPersistCancelResult;

export function persistQueueFlushPending(state: MbtPersistQueueState, has_store: boolean): MbtPersistFlushResult;

export function persistQueueHoldTimers(state: MbtPersistQueueState): MbtPersistHoldResult;

export function persistQueueRecordPersisted(state: MbtPersistQueueState, channel_id: string, stamp_ms: number): void;

export function persistQueueOnBatchTimerFired(state: MbtPersistQueueState, has_store: boolean): string[];

export function persistQueueOnImmediateTimerFired(state: MbtPersistQueueState, channel_id: string): void;

export function persistQueueSchedule(state: MbtPersistQueueState, channel_id: string, immediate: boolean, now_ms: number, has_store: boolean): MbtPersistSchedulePlan;

export function persistQueueShouldDeleteMissing(has_known_key_state: number): boolean;

export function createPersistQueueState(debounce_ms: number): MbtPersistQueueState;

export function buildPublicPageJsonLd(title: string, description: string, canonical_url: string, published_at: string, updated_at: string, language: string, og_image_url: string, authors: readonly MbtPublicPageAuthor[], site_origin: string, body: string): string;

export function extractPublicPageFaqs(body: string): MbtFaqItemData[];

export function parseFaqBlock(raw: string): MbtFaqBlockData | undefined;

export function isEligibleExternalOgImageUrl(raw_url: string): boolean;

export function extractPublicPageImageMatches(body: string): MbtMarkdownImageMatch[];

export function buildPublicPageOgCardPath(kind: string, public_id: string, head_revision: number, has_updated_ms: boolean, updated_ms: number): string;

export function publicPageMediaRoute(space_id: string, page_id: string, public_id: string, file: string): string;

export function publicPageLegacyCanonicalPath(space_id: string, page_id: string, kind: string): string;

export function shouldRedirectNonPublicReader(request_host_header: string, app_host: string, app_origin: string, site_host: string, site_origin: string, is_legacy: boolean): boolean;

export function extractRequestHost(x_forwarded_host: string, host_header: string): string;

export function publicPageLanguage(title: string, body: string): string;

export function publicPageDescription(has_summary: boolean, summary: string, fallback_summary: string): string;

export function finalizePublicPageSummaryParagraph(without_images: string): string;

export function extractPublicPageSummaryCandidates(body: string): string[];

export function buildPublicSignupPath(kind: string, public_id_or_target_id: string): string;

export function buildPublicOgPreviewPath(origin: string, kind: string, public_id: string): string | undefined;

export function computeXIntentPlan(title: string, quote: string, explicit_content: string): MbtXIntentPlan;

export function computeAttributedShareParams(source: string, medium: string, content: string, section_hash: string): MbtAttributedShareParams;

export function shouldDeliverBroadcastEvent(has_valid_type: boolean, event_type: string, event_sender_id: string, target_sender_id: string, self_sender_id: string): boolean;

export function formatFallbackBroadcastSenderId(now_ms: number, random_chunk: string): string;

export function broadcastChannelName(hub_origin: string, user_id: string, client_profile_id: string): string;

export function classifyNonApiError(action: string, specific: string, is_ios_client: boolean, is_error_instance: boolean, error_name: string, error_message: string, is_send_deadline: boolean): MbtNonApiErrorDecision;

export function formatUserFacingProblem(problem_message: string, specific: string, retryable: boolean, requires_sign_in: boolean): MbtUserFacingError;

export function classifyApiError(status: number, code: string, message: string, persistent: boolean, transient: boolean, hub_reference: string, specific: string): MbtUserFacingError;

export function isSessionEndedMessage(message: string): boolean;

export function isAbortErrorName(name: string): boolean;

export function resolveXMatrixProxyTarget(route_id: number, method_name: string, params: readonly MbtKeyValue[], query: readonly MbtKeyValue[], raw_search: string, rest: readonly string[]): MbtProxyTargetResolution;

export function getXMatrixProxyRouteMeta(pattern: string): MbtProxyRouteMeta | undefined;
