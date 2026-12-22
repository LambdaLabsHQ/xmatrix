// Generated from packages/hub/mbt via `node scripts/verify-moonbit.mjs --write`. Do not edit by hand.
import type * as MoonBit from "./moonbit.d.ts";

export interface AdminActivityWindowResult {
  readonly ok: boolean;
  readonly since: string;
  readonly before: string;
  readonly firstDay: string;
  readonly lastDay: string;
}

export interface AdminDayAfterResult {
  readonly ok: boolean;
  readonly date: string;
}

export interface AdminDayNumberResult {
  readonly ok: boolean;
  readonly day: number;
}

export interface ChunkSpanIndices {
  readonly startIdx: number;
  readonly endIdx: number;
}

export interface CoWriterAllowanceResult {
  readonly allowed: boolean;
  readonly nextAllowance: number;
  readonly nextReceived: number;
  readonly retryAfterMs: number;
}

export interface CoWriterBeginPlan {
  readonly status: string;
  readonly blockIndex: number;
  readonly message: string;
}

export interface UniqueTextSpanResult {
  readonly ok: boolean;
  readonly code: string;
  readonly start: number;
  readonly end: number;
  readonly matchCount: number;
}

export interface WindowTokenAlignmentPrep {
  readonly isEmptyToken: boolean;
  readonly validSubslice: boolean;
  readonly firstChunkIndex: number;
  readonly lastChunkIndex: number;
  readonly offsetShift: number;
  readonly actualTotalChars: number;
  readonly firstBlockMatches: boolean;
  readonly lastBlockMatches: boolean;
}

export function mergeAdminOverviewPartitionsJson(now: string, space_limit: number, user_limit: number, activity_days: number, partitions_json: string): string;

export function withSignupsJson(overview_json: string): string;

export function withActiveUsersJson(overview_json: string, user_days_json: string): string;

export function emptyAdminPlatformTotalsJson(): string;

export function adminDayAfterMbt(date: string): AdminDayAfterResult;

export function adminDayNumberMbt(date: string): AdminDayNumberResult;

export function adminActivityUtcWindowMbt(now_ms: number, days: number): AdminActivityWindowResult;

export function truncateCommentQuoteMbt(text: string): string;

export function planRangeEditsFinalizeJson(window_json: string, sorted_edits_json: string, inverse_edits_json: string, groups_json: string, single_slices_json: string): string;

export function planRangeEditsExpandStepJson(window_json: string, sorted_edits_json: string, groups_json: string, gi: number, expand_left: boolean, expand_right: boolean): string;

export function planRangeEditsPrepareJson(window_json: string, raw_edits_json: string, has_clear_proof_prefix: boolean, clear_proof_prefix: string): string;

export function planLocateDocumentAnchorJson(window_json: string, query_json: string, offset_shift: number, has_validated_token: boolean, slice_start: number, slice_end: number): string;

export function projectChannelDocumentWindowJson(channel_id: string, prepared_messages_json: string, has_older: boolean, has_history_head: boolean, history_head_seq: number, has_content_rev: boolean, content_rev: number): string;

export function findChunkIndicesForSpan(chunk_starts: readonly number[], chunk_ends: readonly number[], start_doc: number, end_doc: number): ChunkSpanIndices;

export function prepareWindowTokenAlignment(chunk_ids: readonly string[], chunk_starts: readonly number[], chunk_ends: readonly number[], total_chars: number, has_first_block: boolean, first_block_id: string, has_last_block: boolean, last_block_id: string): WindowTokenAlignmentPrep;

export function locateUniqueTextSpanMbt(text: string, needle: string, has_before: boolean, context_before: string, has_after: boolean, context_after: string): UniqueTextSpanResult;

export function isCollaborativeEditableChunkJson(chunk_sentinel_json: string, is_read_only_kind: boolean): boolean;

export function scanTransclusionCandidateLinesJson(body: string): string;

export function buildChannelDocumentHistoryJson(visible_messages_json: string, block_revisions_json: string): string;

export function parseDingTalkSyncHttpJson(source: string, suite_id: string, developer_corp_id: string, now: number): string;

export function dingtalkStructuredJsonMbt(source: string): string;

export function connectorOAuthFailureMetadataJson(extra_sentinel_json: string): string;

export function buildOAuthDiagnosticPayloadJson(provider_id: string, has_diagnostic: boolean, diagnostic_json: string): string;

export function diagnoseGoogleGrantValidationJson(provider_id: string, initial: boolean, primary_scope: string, payload_sentinel_json: string, allowed_scopes_json: string, required_scopes_json: string): string;

export function coWriterActionOutcomeMessage(kind: string, written_count: number, quote: string): string;

export function coWriterRefusalMessage(still_writing: boolean): string;

export function coWriterBuildTurnPromptJson(input_json: string): string;

export function coWriterPlanBeginAction(kind: string, quote: string, block_markdowns: readonly string[], typing_block_indices: readonly number[], typing_names: readonly string[]): CoWriterBeginPlan;

export function coWriterReplaceMarkdown(original: string, quote: string, text: string): string;

export function coWriterEvaluatePacedAllowance(allowance: number, allowance_at: number, now: number, burst_chars: number, chars_per_second: number, text: string, at: number, received: number): CoWriterAllowanceResult;

export function coWriterOccurrences(text: string, part: string): number;

export function coWriterShortened(text: string): string;

export function coWriterIsLocalImage(src: string): boolean;

export function parseReplStatementJson(target_raw: string, text: string, allow_account_prefix: boolean, is_graphql: boolean, extra_envelope_keys_json: string, require_intent: boolean, require_digest: boolean, allow_credentials_in_body: boolean): string;

export function parseModifierLineJson(line: string): string;

export function parseReplTargetJson(raw_target: string, allow_account_prefix: boolean): string;

export function sentryExceptionMechanismStr(value_sentinel_json: string): string;

export function sentryIssueMetadataJson(issue_sentinel_json: string): string;

export function sentryEventMetadataJson(event_sentinel_json: string, aux_json: string): string;
