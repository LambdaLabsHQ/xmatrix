// Generated from packages/protocol/mbt via `node scripts/verify-moonbit.mjs --write`. Do not edit by hand.
import type * as MoonBit from "./moonbit.d.ts";

export interface MbtAgentInboxWakeSpec {
  readonly wakeKind: string;
  readonly targetInstanceId?: string | undefined;
  readonly sourceBlockId?: string | undefined;
}

export interface MbtBilingualEntry {
  readonly code: string;
  readonly en: string;
  readonly zh: string;
}

export interface MbtBirthplaceDelta {
  readonly identityChanged: boolean;
  readonly configChanged: boolean;
  readonly modelChanged: boolean;
  readonly modelCleared: boolean;
  readonly effortChanged: boolean;
  readonly effortCleared: boolean;
  readonly goalChanged: boolean;
  readonly goalCleared: boolean;
}

export interface MbtBlockCommandDiffCore {
  readonly pending: MbtWrittenCommand[];
  readonly deleted: MbtWrittenCommand[];
  readonly hasPending: boolean;
  readonly hasDeleted: boolean;
  readonly projectedRaw: string;
  readonly needsTrimEnd: boolean;
  readonly needsIncompleteCheck: boolean;
}

export interface MbtBlockFlushDecision {
  readonly action: string;
  readonly useCurrentBody: boolean;
  readonly holdsCommands: boolean;
  readonly allowAutoSummon: boolean;
}

export interface MbtCollabFact {
  readonly agent: string;
  readonly hasOrdinal: boolean;
  readonly ordinal: number;
  readonly instanceId?: string | undefined;
  readonly machine?: string | undefined;
  readonly model?: string | undefined;
  readonly effort?: string | undefined;
  readonly repo?: string | undefined;
  readonly pwd?: string | undefined;
  readonly goal?: string | undefined;
  readonly parameters: MbtCollabParamEntry[];
  readonly hasSourceLine: boolean;
  readonly sourceLine: number;
}

export interface MbtCollabFenceSpan {
  readonly startLine: number;
  readonly endLine: number;
}

export interface MbtCollabParamEntry {
  readonly key: string;
  readonly value: string;
}

export interface MbtCollabParseError {
  readonly line: number;
  readonly text: string;
  readonly message: string;
}

export interface MbtCollabParseResult {
  readonly facts: MbtCollabFact[];
  readonly errors: MbtCollabParseError[];
}

export interface MbtCollabSelfParseResult {
  readonly isSelf: boolean;
  readonly machine?: string | undefined;
  readonly model?: string | undefined;
  readonly effort?: string | undefined;
  readonly repo?: string | undefined;
  readonly pwd?: string | undefined;
  readonly goal?: string | undefined;
  readonly errors: MbtCollabParseError[];
}

export interface MbtCollabSlotDelta {
  readonly identityChanged: boolean;
  readonly configChanged: boolean;
  readonly modelChanged: boolean;
  readonly modelCleared: boolean;
  readonly effortChanged: boolean;
  readonly effortCleared: boolean;
  readonly goalChanged: boolean;
}

export interface MbtDefaultCatalogIndices {
  readonly explicitDefaultIndex: number;
  readonly paramModelIndex: number;
}

export interface MbtHarnessLabelEntry {
  readonly key: string;
  readonly label: string;
}

export interface MbtJsonValidationResult {
  readonly ok: boolean;
  readonly errorMessage: string;
  readonly valueJson: string;
}

export interface MbtLocaleEntry {
  readonly code: string;
  readonly text: string;
}

export interface MbtMergeWindowEntry {
  readonly usedPercent: number;
  readonly refused: boolean;
  readonly preserve: boolean;
}

export interface MbtMergeWindowResult {
  readonly usedPercent: number;
  readonly refused: boolean;
}

export interface MbtNormalizeActivityResult {
  readonly ok: boolean;
  readonly errorReason: string;
  readonly diffStepLens: number[];
  readonly valueJson: string;
}

export interface MbtProbeParseResult {
  readonly ok: boolean;
  readonly isValidationError: boolean;
  readonly errorReason: string;
  readonly errorMessage: string;
  readonly hasFutureObservedMs: boolean;
  readonly futureObservedMs: number;
  readonly valueJson: string;
}

export interface MbtProblemRowEntry {
  readonly code: string;
  readonly en: MbtProblemWords;
  readonly zh: MbtProblemWords;
}

export interface MbtProblemWords {
  readonly title: string;
  readonly explanation: string;
  readonly steps: string[];
}

export interface MbtProviderUsageExtract {
  readonly ok: boolean;
  readonly hasRawObserved: boolean;
  readonly rawObservedMs: number;
  readonly hasScopedObserved: boolean;
  readonly rawScopedObservedMs: number;
  readonly hasAllowed: boolean;
  readonly allowed: boolean;
  readonly hasQuotaUsagesNonEmpty: boolean;
  readonly accountWindows: MbtRawQuotaWindow[];
  readonly scopedWindows: MbtRawQuotaWindow[];
  readonly allNamedScopedWindows: MbtRawQuotaWindow[];
  readonly holds: MbtQuotaWindowReading[];
}

export interface MbtQuotaExpirySummary {
  readonly hasAccount: boolean;
  readonly accountMinBp: number;
  readonly hasScoped: boolean;
  readonly scopedMinBp: number;
  readonly hasHold: boolean;
  readonly expires: number;
}

export interface MbtQuotaWindowReading {
  readonly remaining: number;
  readonly expires: number;
}

export interface MbtRawQuotaWindow {
  readonly percent: number;
  readonly hasResetMs: boolean;
  readonly resetMs: number;
}

export interface MbtRefusalAttributionSummary {
  readonly wantedUnresolved: boolean;
  readonly candidateCount: number;
  readonly usedUpCount: number;
  readonly hasAccountUsedUp: boolean;
  readonly distinctUsedUpScopes: number;
  readonly soleCandidateIsAccount: boolean;
  readonly soleCandidateIndex: number;
  readonly soleCandidateScope: string;
  readonly firstUsedUpIsAccount: boolean;
  readonly firstUsedUpIndex: number;
  readonly firstUsedUpScope: string;
  readonly accountUsedUpIndex: number;
}

export interface MbtRefusalCandidateInput {
  readonly isAccount: boolean;
  readonly index: number;
  readonly scope: string;
  readonly usedPercent: number;
  readonly resetMatches: boolean;
}

export interface MbtRoutingDecisionCopy {
  readonly verdict: string;
  readonly rule: string;
}

export interface MbtRoutingEffortOption {
  readonly value: string;
  readonly description: string;
}

export interface MbtRoutingModelOption {
  readonly model: string;
  readonly description: string;
  readonly efforts: MbtRoutingEffortOption[];
  readonly defaultEffort?: string | undefined;
  readonly names?: readonly string[] | undefined;
  readonly isDefault: boolean;
  readonly quotaScopes?: readonly string[] | undefined;
}

export interface MbtSpanOffset {
  readonly start: number;
  readonly end: number;
}

export interface MbtStoredFailureReason {
  readonly code: string;
  readonly detail?: string | undefined;
  readonly hasColonDetail: boolean;
  readonly allTokenChars: boolean;
  readonly hasSeparator: boolean;
  readonly isUpperCode: boolean;
  readonly isLowerWord: boolean;
}

export interface MbtUnboundSpanCandidate {
  readonly harness?: string | undefined;
  readonly tagHarness?: string | undefined;
  readonly isAuto: boolean;
  readonly isCondition: boolean;
}

export interface MbtWrittenCommand {
  readonly kind: string;
  readonly start: number;
  readonly end: number;
  readonly key: string;
}

export function routingComputeQuotaExpirySummary(allowed_is_true: boolean, account: readonly MbtQuotaWindowReading[], scoped: readonly MbtQuotaWindowReading[], holds: readonly MbtQuotaWindowReading[]): MbtQuotaExpirySummary;

export function routingExtractProviderUsageJson(usage_json: string, now: number, has_model_scopes: boolean, model_scopes: readonly string[], ignore_billing_holds: boolean): MbtProviderUsageExtract;

export function routingQuotaScopeConstrains(scope: string | undefined, model_quota_scopes: readonly string[] | undefined): boolean;

export function routingQuotaResetTimeJson(value_json: string): number;

export function routingParseRequirementsJson(value_json: string): MbtJsonValidationResult;

export function routingParseDeclarationJson(row_json: string): MbtJsonValidationResult;

export function routingParsePresentedDecisionJson(value_json: string): string | undefined;

export function routingDecisionCopyJson(source: string, rows_json: string, failure_code: string | undefined, known_harnesses: readonly MbtHarnessLabelEntry[]): MbtRoutingDecisionCopy;

export function routingIsValidFailureCodeShape(value: string): boolean;

export function routingFailureText(code: string | undefined): string;

export function routingLookupFailureText(code: string): string | undefined;

export function routingFailureTextEntries(): MbtLocaleEntry[];

export function routingQuotaText(has_remaining: boolean, remaining: number, quota_assumed: boolean): string;

export function routingChoiceIdentity(label: string | undefined, harness: string, machine_label: string | undefined, machine_id: string, owner_label: string | undefined, known_harnesses: readonly MbtHarnessLabelEntry[]): string;

export function routingExclusionText(reasons: readonly string[]): string;

export function routingHarnessLabel(harness: string, known: readonly MbtHarnessLabelEntry[]): string;

export function routingBoundedLabel(value: string): string | undefined;

export function routingParseMachineResourcesJson(value_json: string, now: number, has_network: boolean): string | undefined;

export function routingHostObservedRequirements(required: readonly string[]): string[];

export function routingModelOptionsJson(cleaned_json: string): string;

export function routingDefaultCatalogIndices(catalog: readonly MbtRoutingModelOption[], parameter_model: string | undefined): MbtDefaultCatalogIndices;

export function routingModelWrittenName(option: MbtRoutingModelOption, catalog: readonly MbtRoutingModelOption[]): string;

export function routingModelEffortOptions(catalog: readonly MbtRoutingModelOption[], current_model: string | undefined): string[];

export function routingModelOptionNamed(model: string, names: readonly string[] | undefined, written: string): boolean;

export function activityMergeCommandResultJson(result_json: string, annotation_id: string, payload_json: string, norn_resolution_json: string | undefined, single_fixes_json: string | undefined, list_fixes_json: string | undefined): string;

export function activityMergeCommandResultsJson(held_json: string, incoming_json: string): string;

export function activityIsReservedMetadataKey(key: string): boolean;

export function activityFormatLineJson(activity_json: string): string;

export function activityNormalizeJson(value_json: string): MbtNormalizeActivityResult;

export function activityIsBoundedMultiLineDiff(value: string, max_chars: number): boolean;

export function activityExtractInboxWakeSpecJson(input_json: string, is_agent_instruction: boolean): MbtAgentInboxWakeSpec | undefined;

export function activityClassifyRecordSurface(is_agent_instruction: boolean, is_questionnaire_answer: boolean, is_norn_ask_program: boolean, is_settled_transition: boolean, is_retired_plan: boolean, has_channel_activity: boolean): string;

export function activityIsSettledSystemTransitionJson(entry_json: string): boolean;

export function activityIsAgentInstructionJson(metadata_json: string, has_voice_handoff: boolean): boolean;

export function activityResolveMessageKind(requested: string | undefined, is_activity: boolean, is_quiet: boolean): string | undefined;

export function activityHarnessProgramId(card_id: string): string;

export function collabCommandsSignatureEqual(prev_keys: readonly string[], next_keys: readonly string[]): boolean;

export function collabResolveBlockFlushDecision(reason: string, current_markdown: string, has_incomplete: boolean, has_draft_changes: boolean, has_non_shortcut_body: boolean, non_shortcut_body: string): MbtBlockFlushDecision;

export function collabDiffBlockCommandsCore(landed_markdown: string, current_markdown: string, landed: readonly MbtWrittenCommand[], current: readonly MbtWrittenCommand[]): MbtBlockCommandDiffCore;

export function collabPendingBlockCommands(landed: readonly MbtWrittenCommand[], current: readonly MbtWrittenCommand[]): MbtWrittenCommand[];

export function collabSortCommandsByStart(commands: readonly MbtWrittenCommand[]): MbtWrittenCommand[];

export function collabLineStartOffsets(markdown: string, lines: readonly string[]): number[];

export function collabComputeTypedCommandEnd(markdown: string, end: number, has_error: boolean, has_trailing_prefix_word: boolean, auto_launch_fields: readonly string[]): number;

export function collabScanTrailingErrorFields(markdown: string, after_offset: number, auto_launch_fields: readonly string[]): number;

export function collabScanIncompleteConditionCandidates(markdown: string): MbtSpanOffset[];

export function collabScanImmediateIncompleteFieldLength(markdown: string, after_offset: number): number;

export function collabScanIncompleteFieldTokenEnd(markdown: string, field_start: number): number;

export function collabIsLaunchFieldPrefixWord(word: string, auto_launch_fields: readonly string[]): boolean;

export function collabIsConditionSummonPrefixField(field: string): boolean;

export function collabLocateUnboundBirthplaceSpan(spans: readonly MbtUnboundSpanCandidate[], has_selection_index: boolean, selection_index: number, agent_name: string | undefined): number;

export function collabNormalizeAgentName(raw: string): string;

export function collabParsePositiveOrdinal(raw: string | undefined): number;

export function collabBirthplaceDeltaFields(summon_removed: boolean, inst_agent: string, inst_machine: string | undefined, inst_model: string | undefined, inst_effort: string | undefined, inst_repo: string | undefined, inst_pwd: string | undefined, inst_goal: string | undefined, prev_harness: string | undefined, prev_machine: string | undefined, prev_model: string | undefined, prev_effort: string | undefined, prev_repo: string | undefined, prev_pwd: string | undefined, prev_goal: string | undefined, next_harness: string | undefined, next_machine: string | undefined, next_model: string | undefined, next_effort: string | undefined, next_repo: string | undefined, next_pwd: string | undefined, next_goal: string | undefined): MbtBirthplaceDelta;

export function collabSlotDeltaFields(prev_agent: string, prev_machine: string | undefined, prev_model: string | undefined, prev_effort: string | undefined, prev_repo: string | undefined, prev_pwd: string | undefined, prev_goal: string | undefined, next_agent: string, next_machine: string | undefined, next_model: string | undefined, next_effort: string | undefined, next_repo: string | undefined, next_pwd: string | undefined, next_goal: string | undefined, prev_decl_model: string | undefined, prev_decl_effort: string | undefined): MbtCollabSlotDelta;

export function collabExtractFenceBlocks(lines: readonly string[], spans: readonly MbtCollabFenceSpan[]): string[];

export function collabStripFenceSpans(lines: readonly string[], spans: readonly MbtCollabFenceSpan[]): string;

export function collabIsNornFenceInfo(info: string): boolean;

export function collabIsCollaboratorFenceInfo(info: string): boolean;

export function collabSpawnSignature(fact: MbtCollabFact): string;

export function collabFormatDeclaration(facts: readonly MbtCollabFact[]): string;

export function collabParseSelfReconcile(text: string, scope: string, allowed_fields: readonly string[]): MbtCollabSelfParseResult;

export function collabParseDeclaration(text: string): MbtCollabParseResult;

export function problemGenericCause(family: string, locale: string): string;

export function problemRoutingCause(code: string, locale: string): string | undefined;

export function problemRebornCauseZh(code: string): string | undefined;

export function problemStartupCause(code: string, locale: string): string | undefined;

export function problemWakeExtraCause(code: string, locale: string): string | undefined;

export function problemParseStoredFailureReason(raw: string): MbtStoredFailureReason;

export function problemLaunchRejectionWords(code: string, locale: string, fallback_cause: string | undefined): MbtProblemWords;

export function problemLaunchRejectionCauseZh(code: string): string | undefined;

export function problemStartupFailureWords(code: string, locale: string, agent: string, machine: string | undefined): MbtProblemWords;

export function problemLifecycleRefusalCode(code: string | undefined, body: string): string | undefined;

export function problemLifecycleRefusalWords(kind: string, code: string, locale: string, source: string, successor: string | undefined): MbtProblemWords;

export function problemOtherHandoff(source: string, successor: string | undefined): string;

export function problemLifecycleRefusalRowKey(kind: string, code: string): string;

export function problemFillTemplate(template: string, keys: readonly string[], values: readonly string[]): string;

export function problemRoutingFailureCauses(): MbtBilingualEntry[];

export function problemRebornFailureCausesZh(): MbtLocaleEntry[];

export function problemPermanentWakeRefusalCodes(): string[];

export function problemWakeExtraCauses(): MbtBilingualEntry[];

export function problemLaunchRejectionCausesZh(): MbtLocaleEntry[];

export function problemStartupFailures(): MbtProblemRowEntry[];

export function problemRebornRefusals(): MbtProblemRowEntry[];

export function problemHandoffRefusals(): MbtProblemRowEntry[];

export function quotaProbeParseResponseJson(value_json: string, expected_json: string, now: number): MbtProbeParseResult;

export function quotaProbeParseRequestJson(value_json: string): MbtProbeParseResult;

export function quotaProbeWindowMatchSameBucket(old_label: string | undefined, new_label: string | undefined, old_scope: string | undefined, new_scope: string | undefined): boolean;

export function quotaProbeMergeWindowHighWater(incoming_percent: number, incoming_refused: boolean, previous: readonly MbtMergeWindowEntry[]): MbtMergeWindowResult;

export function quotaProbeAnalyzeRefusalCandidates(items: readonly MbtRefusalCandidateInput[], wanted_scope: string | undefined): MbtRefusalAttributionSummary;

export function quotaProbePaceJson(remaining_percent: number, windows_json: string, now: number, has_scopes: boolean, scopes: readonly string[]): number;

export function quotaProbeWindowLengthMs(label: string | undefined): number;

export function quotaProbeReadWindowsJson(value_json: string, now: number, stored: boolean): string;

export function quotaProbeFromPreScopeCursorJson(usage_json: string, harness: string): string | undefined;
