// Generated from apps/web/mbt via `node scripts/verify-moonbit.mjs --write`. Do not edit by hand.
import type * as MoonBit from "./moonbit.d.ts";

export interface TcbImeEnvelopeDecision {
  readonly next_candidate_text: string;
  readonly next_target_from: number;
  readonly next_target_to: number;
  readonly next_focus_gesture: boolean;
  readonly emit_insert: boolean;
  readonly insert_text: string;
}

export interface TcbLedgerPrep {
  readonly existing_disp: string;
  readonly prev_disp: string;
  readonly predecessor_discarded: boolean;
  readonly higher_seq_settled: boolean;
}

export interface TcbStaleCompletionAnalysis {
  readonly mode: string;
  readonly item_deleted: boolean;
  readonly start_pos: number;
  readonly end_pos: number;
  readonly first_item_matches: boolean;
  readonly trigger_token: string;
  readonly replacement: string;
}

export function invocationMatchMessageLaunchesJson(input_json: string): string;

export function invocationLaunchInstanceOrdinal(instance_id: string | undefined): number;

export function invocationStartupDuration(times_ms: readonly number[]): string | undefined;

export function invocationLifecycleRefusalViewJson(bodies: readonly string[], first_sent_at: string | undefined, kind: string): string;

export function invocationControlNextStepJson(target: string, text: string, outcome_json: string | undefined, handoff_body: string | undefined): string | undefined;

export function invocationControlViewJson(invocation_json: string, outcome_json: string | undefined, notice_json: string | undefined, fresh: boolean): string;

export function invocationTurnInterruptViewJson(notices_json: string | undefined, fresh: boolean): string;

export function invocationStopViewJson(receipts_json: string, summary_phase: string, summary_accepted: number, fresh: boolean, unavailable: boolean, notices_json: string | undefined): string;

export function invocationHandoffSuccessorLaunchIndex(source_mentions: readonly string[], created_ats: readonly string[], mention_text: string, head_text: string | undefined): number;

export function invocationHandoffViewJson(record_json: string | undefined, auto: boolean, fresh: boolean, unavailable: boolean, failure_detail: string | undefined, reborn_failure_message: string | undefined): string;

export function invocationContinuationViewJson(record_json: string, unavailable: boolean, failure_detail: string | undefined, reborn_failure_message: string | undefined): string;

export function invocationSummonViewJson(launch_json: string, records_json: string, unavailable: boolean, failure_detail: string | undefined): string;

export function invocationFailureDescription(code: string): string;

export function invocationFailureStageLabel(stage: string): string;

export function invocationInstanceCallViewJson(input_json: string): string;

export function invocationWorkingFor(started_at_ms: number, now_ms: number): string;

export function invocationChipStatusJson(label: string, detail: string, animate: boolean): string;

export function mentionPlanComposerSpansJson(input_json: string): string;

export function mentionMergeInvocationTargetsJson(input_json: string): string;

export function mentionSplitSegmentsPlanJson(text_len: number, matches_json: string): string;

export function mentionDirectoryPartitionJson(by_token_keys: readonly string[], all_tokens: readonly string[], broadcast_names: readonly string[]): string;

export function mentionExtractWrittenLaunchToken(source_mention: string | undefined, instance_id: string): string | undefined;

export function mentionHasOrdinalSuffix(text: string): boolean;

export function mentionStatusSubjectId(target_id: string, target_kind: string): string;

export function mentionAgentSubjectId(id: string): string;

export function mentionChipLabel(text: string, target_label: string, token: string | undefined): string;

export function overviewRankLiveFlowCandidatesJson(channels_json: string, space_id: string, bound_channel_id: string | undefined): string;

export function overviewCanShowLiveControl(can_manage: boolean, enabled: boolean, has_channel_id: boolean, hostname: string | undefined): boolean;

export function overviewSystemStatusJson(input_json: string): string | undefined;

export function overviewSystemVisibleMachinesIndicesJson(machines_json: string, limit: number): string;

export function overviewSystemCellAttention(brief: string): string;

export function overviewSystemHarnessShortName(harness: string): string;

export function overviewBriefingDiscussionPlanJson(window_label: string, part_label: string | undefined, page_ids: readonly string[], readable_ids: readonly string[]): string;

export function overviewTreeKey(head_revs: readonly number[], summary_revs: readonly number[]): string;

export function overviewDigestSignalsJson(input_json: string, limit: number): string;

export function overviewAttentionKeyJson(channels_json: string): string;

export function overviewWaitsIndicesJson(channels_json: string, requests_json: string): string;

export function overviewNeedsOrderJson(request_refs: readonly string[], request_ats: readonly string[], request_ms: readonly number[], wait_ids: readonly string[], wait_ats: readonly string[], wait_ms: readonly number[]): string;

export function overviewKeptOrderJson(current_keys: readonly string[], handled_keys: readonly string[], handled_afters: readonly (string | undefined)[]): string;

export function overviewNeedsByAgeIndicesJson(at_ms: readonly number[], now_ms: number): string;

export function overviewSeenThroughIndex(has_seen: boolean, seen_ms: number, created_at_ms: readonly number[]): number;

export function overviewChangesIndicesJson(updated_at_ms: readonly number[], has_seen: boolean, seen_ms: number, now_ms: number): string;

export function overviewListsIndicesJson(results_json: string, handled_json: string): string;

export function overviewResultKey(page_id: string, revision: number): string;

export function overviewIsVirtualPageId(page_id: string | undefined): boolean;

export function tcbLedgerContextMatches(current_doc: string, transformed_pos: number, left_ctx: string, right_ctx: string): boolean;

export function tcbPrepareSemanticLedger(op_id: string, prev_op_id: string | undefined, depends_on_op_id: string | undefined, settled_ids: readonly string[], settled_disps: readonly string[]): TcbLedgerPrep;

export function tcbAnalyzeStaleSafeCompletion(current_doc: string, base_draft: string, proposed_next: string): TcbStaleCompletionAnalysis;

export function tcbReduceImeEnvelopePlan(kind: string, is_trusted: boolean, has_data: boolean, data: string, prev_phase: string, next_phase: string, emit_write: boolean, prev_candidate: string, prev_from: number, prev_to: number, event_from: number, event_to: number, prev_focus_gesture: boolean): TcbImeEnvelopeDecision;

export function timelineFoldPlanJson(input_json: string): string;

export function timelineFormatPrStatusLabel(status: string, release_label: string | undefined): string;

export function timelineParseWorkflowPrEventJson(run_names: string, body: string, run_commit_sha: string | undefined, fallback_sha: string | undefined, is_running_or_handed_off: boolean, verdict: string | undefined, known_by_num_json: string, known_by_sha_json: string): string | undefined;

export function timelineParsePrRefFromTextJson(text: string): string | undefined;

export function timelineExtractCommitSha(candidates: readonly string[], body: string): string | undefined;

export function timelinePrReviewBadgeCopyJson(badge_kind: string, pending_count: number): string | undefined;

export function timelinePrFactKey(repository: string, number: number): string;

export function voiceFormatDiagnosticsSummaryJson(snapshot_json: string): string;

export function voiceCollectorReduceSampleJson(agg_json: string, sample_json: string, max_samples: number, current_samples_len: number): string;

export function voiceCollectorReduceEventJson(agg_json: string, kind: string, tag: string | undefined, has_value: boolean, value: number, started_at_ms: number, at_ms: number, max_events: number, current_events_len: number): string;

export function voiceSamplePeerStatsJson(entries_json: string, seq: number, elapsed_ms: number, at_ms: number, local_track_id: string | undefined, previous_json: string | undefined): string;

export function voiceClassifySidebandEvent(kind: string): string | undefined;

export function voiceClassifyDataChannelEventJson(raw: string): string | undefined;

export function voiceExtractTrackSettingsJson(raw_json: string, content_hint: string | undefined): string;

export function voiceNormalizePeerStateTag(raw: string | undefined): string | undefined;
