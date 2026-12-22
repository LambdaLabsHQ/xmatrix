// Generated from apps/web/mbt via `node scripts/verify-moonbit.mjs --write`. Do not edit by hand.
import type * as MoonBit from "./moonbit.d.ts";

export interface MbtActiveLaunchField {
  readonly start: number;
  readonly end: number;
  readonly tokenEnd: number;
  readonly query: string;
}

export interface MbtActiveSlashCommand {
  readonly start: number;
  readonly end: number;
  readonly tokenEnd: number;
  readonly stage: string;
  readonly hasToken: boolean;
  readonly token: string;
  readonly query: string;
}

export interface MbtAdvanceSliceResult {
  readonly payload: MbtSliceSavePayload;
  readonly nextPageBody: string;
  readonly nextSlice: MbtMemorySectionSlice;
}

export interface MbtAttachmentPlace {
  readonly kind: string;
  readonly hashValue: string;
  readonly numValue: number;
}

export interface MbtBuiltSlashCommand {
  readonly id: string;
  readonly token: string;
  readonly label: string;
  readonly description?: string | undefined;
  readonly action?: string | undefined;
  readonly targetIndices: number[];
}

export interface MbtCommittedStandbySnapshot {
  readonly collaborator?: MbtStandbyCollaborator | undefined;
  readonly candidates: MbtStandbyCollaborator[];
  readonly preferredKey?: MbtStandbyCollaboratorKey | undefined;
  readonly hasReadyObservedAt: boolean;
  readonly readyObservedAt: number;
}

export interface MbtCompactPreviewResult {
  readonly text: string;
  readonly truncated: boolean;
}

export interface MbtCompactRichDiffResult {
  readonly docJson: string;
  readonly elidedChars: number;
}

export interface MbtDecodedStandbyCommit {
  readonly ok: boolean;
  readonly committed: MbtCommittedStandbySnapshot;
}

export interface MbtDesktopMachineDaemon {
  readonly userId: string;
  readonly machineId: string;
  readonly hostId: string;
  readonly status: string;
  readonly machineName: string;
  readonly name: string;
  readonly hasInventory: boolean;
  readonly installedCount: number;
}

export interface MbtDesktopSetupInput {
  readonly userId: string;
  readonly machineId: string;
  readonly hostId: string;
  readonly hostLabel: string;
  readonly hasHandoff: boolean;
  readonly handoffDaemon: string;
  readonly handoffActiveRuns: number;
  readonly supportsPreflight: boolean;
  readonly hasDaemonStatus: boolean;
  readonly daemonPhase: string;
  readonly daemonState: string;
  readonly daemonMessage: string;
  readonly daemonFailureDetail?: string | undefined;
  readonly hasDaemonExitCode: boolean;
  readonly daemonExitCode: number;
  readonly daemonErrorDetail: string;
  readonly bridgeSupportsDaemonStatus: boolean;
  readonly canStartDaemon: boolean;
  readonly canReconnect: boolean;
  readonly canRestart: boolean;
  readonly sessionSyncActive: boolean;
  readonly sessionSyncError: string;
  readonly sessionSyncOwnerUnconfirmed: boolean;
  readonly needsFirstSession: boolean;
  readonly needsSessionSync: boolean;
  readonly daemonsLoaded: boolean;
  readonly connectDelayed: boolean;
  readonly daemons: MbtDesktopMachineDaemon[];
}

export interface MbtDesktopSetupProgress {
  readonly steps: MbtDesktopSetupStep[];
  readonly inventoryReady: boolean;
  readonly noAgentsMachineName?: string | undefined;
  readonly machineName?: string | undefined;
  readonly shouldPollDaemons: boolean;
  readonly waitingForHubConnection: boolean;
  readonly ownerBusy: boolean;
  readonly ownerBusyActiveRuns: number;
  readonly shouldProbeSessionHandoff: boolean;
}

export interface MbtDesktopSetupStep {
  readonly id: string;
  readonly state: string;
  readonly title: string;
  readonly detail?: string | undefined;
  readonly hasActions: boolean;
  readonly actions: string[];
  readonly failureDetail?: string | undefined;
  readonly hasExitCode: boolean;
  readonly exitCode: number;
}

export interface MbtDesktopSetupStrings {
  readonly signInTitle: string;
  readonly serviceTitle: string;
  readonly connectTitle: string;
  readonly scanTitle: string;
  readonly thisComputer: string;
  readonly ownerBusyDetail: string;
  readonly ownerUnconfirmed: string;
  readonly machineNameRequired: string;
  readonly switchDelayed: string;
  readonly switchingAccount: string;
  readonly savingSession: string;
  readonly installingCli: string;
  readonly checkingService: string;
  readonly waitingForService: string;
  readonly spawningDaemon: string;
  readonly restartingService: string;
  readonly startingLaunchAgent: string;
  readonly startingWindowsTask: string;
  readonly startingSystemd: string;
  readonly startingService: string;
  readonly serviceStopped: string;
  readonly cliMissing: string;
  readonly checkingConnection: string;
  readonly connectingDelayed: string;
  readonly connectingHost: string;
  readonly scanningHost: string;
}

export interface MbtDiffFocusEntry {
  readonly blockId: string;
  readonly kind: string;
  readonly plainText: string;
}

export interface MbtDowngradedStandbySnapshot {
  readonly collaborator?: MbtStandbyCollaborator | undefined;
  readonly candidates: MbtStandbyCollaborator[];
}

export interface MbtDraftStandbyPanelState {
  readonly kind: string;
  readonly collaborator?: MbtStandbyCollaborator | undefined;
  readonly candidates: MbtStandbyCollaborator[];
  readonly canSwitch: boolean;
  readonly manualOnlyOnlineCount: number;
  readonly offlineCount: number;
  readonly registeredCount: number;
  readonly enabledCount: number;
}

export interface MbtEarliestMsResult {
  readonly hasValue: boolean;
  readonly value: number;
}

export interface MbtEditedGlimpseInput {
  readonly blockId: string;
  readonly section: string;
  readonly kind: string;
  readonly lineText: string;
}

export interface MbtEditedMemorySliceTarget {
  readonly blockId: string;
  readonly sectionTitle?: string | undefined;
  readonly focusTexts: string[];
  readonly hasNonRemoval: boolean;
}

export interface MbtFlowMemoryAssignResult {
  readonly headerIndices: number[];
  readonly buckets: MbtFlowMemoryBucket[];
}

export interface MbtFlowMemoryBucket {
  readonly messageId: string;
  readonly entryIndices: number[];
}

export interface MbtFlowMemoryEntryInput {
  readonly pageId: string;
  readonly blockId: string;
  readonly hasQuote: boolean;
  readonly hasLinkTimeMs: boolean;
  readonly linkTimeMs: number;
  readonly embeddedKey: string;
}

export interface MbtLaunchCandidateFilterInput {
  readonly id: string;
  readonly name: string;
  readonly description: string;
  readonly launchField: string;
  readonly hasHarnessTag: boolean;
  readonly tagValue: string;
  readonly hasTagValue: boolean;
  readonly paramValuesJson: string;
}

export interface MbtLaunchCompletionEdit {
  readonly value: string;
  readonly cursor: number;
}

export interface MbtMemorySectionSlice {
  readonly sectionId?: string | undefined;
  readonly sectionTitle?: string | undefined;
  readonly headingLine?: string | undefined;
  readonly headingIncludedInEdit: boolean;
  readonly markdown: string;
  readonly editableMarkdown: string;
  readonly sectionStart: number;
  readonly sectionEnd: number;
  readonly sliceStart: number;
  readonly sliceEnd: number;
  readonly omittedBefore: number;
  readonly omittedAfter: number;
  readonly isPartialPage: boolean;
  readonly isEmptyBody: boolean;
}

export interface MbtOptimisticSwitchResult {
  readonly nextKey: MbtStandbyCollaboratorKey;
  readonly collaborator: MbtStandbyCollaborator;
  readonly candidates: MbtStandbyCollaborator[];
}

export interface MbtPageJsonToHastResult {
  readonly hastJson: string;
  readonly picturedNumbers: number[];
  readonly picturedHashes: string[];
  readonly nornRunCount: number;
}

export interface MbtParsedStandbyResponse {
  readonly ok: boolean;
  readonly kind: string;
  readonly collaborator?: MbtStandbyCollaborator | undefined;
  readonly candidates: MbtStandbyCollaborator[];
}

export interface MbtPendingSummonSpan {
  readonly start: number;
  readonly end: number;
}

export interface MbtRawSlashOption {
  readonly token: string;
  readonly label: string;
  readonly description?: string | undefined;
  readonly action?: string | undefined;
  readonly targetIndex: number;
}

export interface MbtScopedStandbyView {
  readonly scopeKey: string;
  readonly collaborator?: MbtStandbyCollaborator | undefined;
  readonly candidates: MbtStandbyCollaborator[];
  readonly loading: boolean;
  readonly switching: boolean;
  readonly error: boolean;
  readonly switchError: boolean;
  readonly loaded: boolean;
}

export interface MbtSectionProseBlock {
  readonly start: number;
  readonly end: number;
  readonly text: string;
}

export interface MbtSlashCompletionEdit {
  readonly value: string;
  readonly cursor: number;
}

export interface MbtSlashFilterCommandInput {
  readonly id: string;
  readonly label: string;
  readonly description?: string | undefined;
}

export interface MbtSlashFilterTargetInput {
  readonly mention: string;
  readonly label: string;
  readonly isLocal: boolean;
}

export interface MbtSlashTargetSortKey {
  readonly instanceId: string;
  readonly isLocal: boolean;
  readonly statusRank: number;
  readonly mention: string;
}

export interface MbtSliceSavePayload {
  readonly sectionId?: string | undefined;
  readonly body: string;
}

export interface MbtSliceWindowPrep {
  readonly ready: boolean;
  readonly isEmptyBody: boolean;
  readonly emptySlice?: MbtMemorySectionSlice | undefined;
  readonly proseBlocks: MbtSectionProseBlock[];
  readonly headingLine?: string | undefined;
  readonly blockCount: number;
  readonly focusStart: number;
  readonly focusEnd: number;
  readonly contextBlocks: number;
  readonly maxBlocks: number;
}

export interface MbtSpaceAgentCatalogSnapshot {
  readonly kind: string;
  readonly registeredCount: number;
  readonly enabledCount: number;
  readonly onlineEnabledCount: number;
  readonly manualOnlyOnlineCount: number;
}

export interface MbtStabilizedStreamingLinks {
  readonly text: string;
  readonly stabilized: boolean;
}

export interface MbtStandbyCollaborator {
  readonly ownerUserId: string;
  readonly machineId: string;
  readonly harness: string;
  readonly agentName: string;
  readonly standbyState: string;
  readonly warmCapable: boolean;
  readonly spaceId?: string | undefined;
  readonly machineName?: string | undefined;
  readonly model?: string | undefined;
  readonly effort?: string | undefined;
}

export interface MbtStandbyCollaboratorHint {
  readonly ownerUserId: string;
  readonly machineId: string;
  readonly harness: string;
  readonly agentName: string;
  readonly model?: string | undefined;
  readonly effort?: string | undefined;
}

export interface MbtStandbyCollaboratorKey {
  readonly ownerUserId: string;
  readonly machineId: string;
  readonly harness: string;
}

export interface MbtStandbyQuerySnapshot {
  readonly kind: string;
  readonly collaborator?: MbtStandbyCollaborator | undefined;
  readonly candidates: MbtStandbyCollaborator[];
}

export interface MbtStandbyRegistrationFact {
  readonly state: string;
  readonly machineOnline: boolean;
  readonly hasAutoAssignFalse: boolean;
}

export interface MbtSummonSpan {
  readonly start: number;
  readonly end: number;
  readonly hasError: boolean;
}

export interface MbtTextRange {
  readonly start: number;
  readonly end: number;
}

export interface MbtTimedFlowMemoryMessage {
  readonly id: string;
  readonly hasSentAtMs: boolean;
  readonly sentAtMs: number;
  readonly hasEditedAtMs: boolean;
  readonly editedAtMs: number;
  readonly isAgent: boolean;
  readonly senderInstanceId: string;
  readonly canOwnMemory: boolean;
}

export interface MbtWrapAndHostsResult {
  readonly treeJson: string;
  readonly highlighted: boolean;
  readonly hostsJson: string;
}

export function alcIsSummonAlreadyLanded(summon_start: number, summon_end: number, pending_summons: readonly MbtPendingSummonSpan[]): boolean;

export function alcCompleteLaunchFragment(body: string, active_start: number, active_token_end: number, has_summon: boolean, summon_start: number, has_picked_harness: boolean, has_conditions: boolean, formatted_canonical: string): MbtLaunchCompletionEdit;

export function alcSummonConditionIndices(candidates: readonly MbtLaunchCandidateFilterInput[], query: string): number[];

export function alcSummonStartIndices(candidates: readonly MbtLaunchCandidateFilterInput[]): number[];

export function alcInterleaveFieldIndices(keys: readonly string[]): number[];

export function alcLaunchFieldCandidateIndices(candidates: readonly MbtLaunchCandidateFilterInput[], query: string): number[];

export function alcFilterLaunchCandidateIndices(candidates: readonly MbtLaunchCandidateFilterInput[], query: string): number[];

export function alcLaunchFieldPrefix(word: string): boolean;

export function alcMatchLaunchFieldCandidate(body: string, cursor: number): MbtActiveLaunchField | undefined;

export function alcSelectSummonAtCompletion(body: string, token_start: number, summons: readonly MbtSummonSpan[]): number;

export function alcHasLeadingHorizontalSpace(text: string): boolean;

export function csEmitInlineCommentSlotsJson(tree_json: string, ids_by_host_json: string, unowned_ids_json: string, split_plans_json: string): string;

export function csCollectSplittableHostAnchorEndsJson(tree_json: string, ids_by_host_json: string): string;

export function csWrapSelectionsAndCollectHostsJson(tree_json: string, mapped_ranges_json: string): MbtWrapAndHostsResult;

export function csExtractRunsAndCodeSpansJson(tree_json: string, raw_source: string | undefined): string;

export function csCollectVisibleHastTextJson(node_json: string): string;

export function csSliceHastTextNodeJson(node_json: string, text: string, from: number, to: number): string;

export function csNormalizeRawOffsetForLf(raw: string, offset: number): number;

export function csExtractReadingFocusRange(body: string, actor_name: string): MbtTextRange | undefined;

export function csCommentAnchorStyle(color: string, active: boolean): string;

export function csSelectionBackground(color: string, alpha: number): string;

export function dspDeriveSetupProgress(input: MbtDesktopSetupInput, strings: MbtDesktopSetupStrings): MbtDesktopSetupProgress;

export function dspInferDaemonPhase(has_status: boolean, phase: string, state: string, message: string): string | undefined;

export function dspPollIntervalMs(elapsed_ms: number): number;

export function dspStripVersionPrefix(version: string): string;

export function dssProjectScopedView(view: MbtScopedStandbyView, scope_key: string, will_fetch: boolean): MbtScopedStandbyView;

export function dssCreateEmptyScopedView(scope_key: string, loading: boolean): MbtScopedStandbyView;

export function dssDecodeStandbyCommitJson(raw_json: string, requested_preferred: MbtStandbyCollaboratorKey | undefined, now_ms: number): MbtDecodedStandbyCommit;

export function dssApplyOptimisticSwitch(candidate: MbtStandbyCollaborator, candidates: readonly MbtStandbyCollaborator[]): MbtOptimisticSwitchResult;

export function dssResolveCommittedRollback(committed: MbtCommittedStandbySnapshot, now_ms: number, ttl_ms: number): MbtCommittedStandbySnapshot;

export function dssDowngradeExpiredReady(collaborator: MbtStandbyCollaborator | undefined, candidates: readonly MbtStandbyCollaborator[]): MbtDowngradedStandbySnapshot;

export function dssIsReadyExpired(has_ready_observed_at: boolean, ready_observed_at: number, now_ms: number, ttl_ms: number): boolean;

export function dssSnapshotHasReadySlot(collaborator: MbtStandbyCollaborator | undefined, candidates: readonly MbtStandbyCollaborator[]): boolean;

export function dssResolvePanelState(standby: MbtStandbyQuerySnapshot, catalog: MbtSpaceAgentCatalogSnapshot, allow_switch: boolean): MbtDraftStandbyPanelState;

export function dssProjectCollaboratorHint(collaborator: MbtStandbyCollaborator | undefined): MbtStandbyCollaboratorHint | undefined;

export function dssBuildStandbyQuerySnapshot(collaborator: MbtStandbyCollaborator | undefined, candidates: readonly MbtStandbyCollaborator[], loading: boolean, error: boolean, loaded: boolean): MbtStandbyQuerySnapshot;

export function dssSummarizeRegistrations(is_success: boolean, is_error: boolean, registrations: readonly MbtStandbyRegistrationFact[]): MbtSpaceAgentCatalogSnapshot;

export function dssParseResponseJson(raw_json: string): MbtParsedStandbyResponse;

export function dssCollaboratorKeyOf(collaborator: MbtStandbyCollaborator): MbtStandbyCollaboratorKey;

export function flmAssignEntries(entries: readonly MbtFlowMemoryEntryInput[], timed: readonly MbtTimedFlowMemoryMessage[], edited_page_ids: readonly string[], referenced_page_ids: readonly string[], embedded_section_keys: readonly string[], exclude_page_id: string | undefined, has_older_messages: boolean): MbtFlowMemoryAssignResult;

export function flmResolveOwnerMessageId(has_timestamp: boolean, timestamp_ms: number, timed: readonly MbtTimedFlowMemoryMessage[], last_message_id: string | undefined, actor_kind: string, actor_id: string, has_older_messages: boolean, has_explicit_window_start: boolean, has_window_start_ms: boolean, window_start_ms: number): string | undefined;

export function flmEarliestMessageMs(timed: readonly MbtTimedFlowMemoryMessage[]): MbtEarliestMsResult;

export function mdmShouldAwaitRevisionSummary(activity: string, has_doc: boolean, has_revision_result: boolean, summary_revision: number, head_revision: number, has_created_ms: boolean, created_ms: number, now_ms: number): boolean;

export function mdmFormatFoldedTextPreview(text: string, max_chars: number): string;

export function mdmShouldFoldRemovedRichDiff(kind: string, plain_text: string): boolean;

export function mdmClipRichDiffPreviewDocJson(doc_json: string, lead_chars: number): string;

export function mdmCompactRichDiffDocJson(doc_json: string, min_line_chars: number, lead_context: number, tail_context: number, bridge_side: number, min_saved_chars: number): MbtCompactRichDiffResult;

export function msmCompactPreviewText(markdown: string): MbtCompactPreviewResult;

export function msmStripRedundantLeadingHeading(markdown: string, page_title: string, section_title: string | undefined): string;

export function msmExtractEditedSlices(glimpses: readonly MbtEditedGlimpseInput[]): MbtEditedMemorySliceTarget[];

export function msmReconcileSlice(server_body: string, expected_page_body: string, next_slice: MbtMemorySectionSlice, has_sec: boolean, sec_start: number, sec_end: number): MbtMemorySectionSlice | undefined;

export function msmAdvanceSliceAfterSave(page_body: string, slice: MbtMemorySectionSlice, edited_text: string): MbtAdvanceSliceResult;

export function msmBuildSavePayload(page_body: string, slice: MbtMemorySectionSlice, edited_text: string): MbtSliceSavePayload;

export function msmFormatSectionForSave(heading_line: string | undefined, edited_text: string): string;

export function msmFinalizeSectionSlice(body: string, is_preamble: boolean, block_id: string, block_title: string, block_start: number, section_start: number, section_end: number, heading_line: string | undefined, prose_blocks: readonly MbtSectionProseBlock[], start_block: number, end_block: number, omitted_before: number, omitted_after: number): MbtMemorySectionSlice;

export function msmPrepareSectionSlice(body: string, is_preamble: boolean, block_id: string, block_title: string, block_depth: number, block_start: number, block_end: number, section_start: number, section_end: number, focus_texts: readonly string[], has_max_blocks: boolean, max_blocks: number, has_context_blocks: boolean, context_blocks: number): MbtSliceWindowPrep;

export function msmResolveDiffFocusTexts(entries: readonly MbtDiffFocusEntry[], has_target_section: boolean, target_section_id: string, has_clicked_index: boolean, clicked_index: number): string[];

export function msmFindMemoryProseBlockRange(markdown: string, query_text: string): MbtTextRange | undefined;

export function msmSplitSectionProseBlocks(full_body: string, body_start: number, body_end: number): MbtSectionProseBlock[];

export function msmNormalizeMemoryMatchText(text: string): string;

export function pdhPageJsonToHastJson(doc_json: string, allow_pending_streaming_link: boolean, initial_norn_run_count: number, media_hashes_json: string, valid_github_urls_json: string, lone_ref_urls_json: string, norn_run_infos_json: string): MbtPageJsonToHastResult;

export function pdhIsAttachmentPictureRowJson(node_json: string, media_hashes_json: string): boolean;

export function pdhMessageUrlTransform(url: string, is_media_hash: boolean, is_valid_github_ref: boolean): string;

export function pdhAttachmentPlaceFromSrc(src: string, media_hash: string | undefined): MbtAttachmentPlace;

export function scCompleteSlashCommandTarget(draft: string, cursor: number, token: string, mention: string): MbtSlashCompletionEdit;

export function scCompleteSlashCommandToken(draft: string, cursor: number, token: string): MbtSlashCompletionEdit;

export function scFilterSlashTargetIndices(targets: readonly MbtSlashFilterTargetInput[], query: string): number[];

export function scFilterSlashCommandIndices(commands: readonly MbtSlashFilterCommandInput[], query: string): number[];

export function scBuildSlashCommands(targets: readonly MbtSlashTargetSortKey[], options: readonly MbtRawSlashOption[]): MbtBuiltSlashCommand[];

export function scFindActiveSlashCommand(draft: string, cursor: number): MbtActiveSlashCommand | undefined;

export function scNormalizeSlashToken(token: string): string;

export function stabilizeStreamingMarkdownLinks(markdown: string): MbtStabilizedStreamingLinks;
