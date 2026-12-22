// Generated from packages/protocol/mbt via `node scripts/verify-moonbit.mjs --write`. Do not edit by hand.
import type * as MoonBit from "./moonbit.d.ts";

export interface BlockPlacementInsertTarget {
  readonly found: boolean;
  readonly target_index: number;
  readonly has_target_parent: boolean;
  readonly target_parent: string;
  readonly has_target_pos: boolean;
  readonly target_pos: string;
}

export interface BlockPlacementScanResult {
  readonly lo_index: number;
  readonly lo_block_id?: string | undefined;
  readonly lo_position?: string | undefined;
  readonly hi_position?: string | undefined;
  readonly has_hi_index: boolean;
  readonly insert_index: number;
  readonly needs_between: boolean;
}

export interface CommonAffixResult {
  readonly prefix: number;
  readonly suffix: number;
}

export interface CompiledLoadPlanResult {
  readonly ok: boolean;
  readonly error_msg: string;
  readonly ops_json: string;
  readonly result_reg: number;
}

export interface ParsedPublicShareSegment {
  readonly public_id: string;
  readonly slug?: string | undefined;
}

export interface ShareCandidateSpan {
  readonly raw: string;
  readonly start: number;
  readonly end: number;
  readonly is_relative: boolean;
}

export interface UnescapePreprocessResult {
  readonly lines: string[];
  readonly escaped_indices: number[];
}

export function buildAttentionDiffEventsJson(prev_json: string, next_json: string, next_at: number, diff_kind: string): string;

export function finalizeAttentionLocusJson(prev_json: string, input_json: string, prepared_json: string, emit_verb: string, since: number, keep_waiting_on: boolean, char_span_mode: string): string;

export function prepareAttentionStepJson(prev_json: string, input_json: string): string;

export function locusToWorkingPresenceRecordJson(locus_json: string): string;

export function sameAttentionLocusJson(a_json: string, b_json: string): boolean;

export function scanInsertPlacementBounds(ordered_json: string, target_index: number, target_pos: string | undefined, subtree_parent_id: string | undefined, excluded: readonly string[], lo_position_override: string | undefined): BlockPlacementScanResult;

export function findInsertPlacementTarget(ordered_json: string, target_id: string, excluded: readonly string[]): BlockPlacementInsertTarget;

export function resolveAppendPlacementJson(ordered_json: string, excluded: readonly string[]): string;

export function compareBlockOrderCore(pos_a: string | undefined, pos_b: string | undefined, id_a: string, id_b: string, writing_a: boolean, writing_b: boolean, has_ms_a: boolean, ms_a: number, has_ms_b: boolean, ms_b: number): number;

export function effectiveBlockPosition(position: string | undefined, has_seq: boolean, seq: number): string | undefined;

export function normalizeHubOpenTimingsUsJson(timings_json: string): number[];

export function compileChannelLoadPlanDagJson(plan_name: string, spec_json: string, options_json: string): CompiledLoadPlanResult;

export function literalMentionSourceOffsetsJson(raw: string, rendered: string, decoded_refs_json: string): string | undefined;

export function resolveAstCloseBoundaryPos(body: string, end: number, close_keys: readonly number[], close_vals: readonly number[]): number;

export function resolveAstOpenBoundaryPos(body: string, start: number, open_keys: readonly number[], open_vals: readonly number[]): number;

export function isOperationalMentionStart(start: number, range_starts: readonly number[], range_ends: readonly number[]): boolean;

export function extractOperationalContextFromAstJson(body: string, ast_json: string, launch_ranges_json: string): string;

export function mergeLaunchRangesOnlyJson(launch_ranges_json: string): string;

export function canHaveMarkdownLiteralOrEmphasis(body: string): boolean;

export function measurePageWriteBudgetFromSizesJson(before_page_chars: number, after_page_chars: number, before_sections_json: string, after_sections_json: string): string;

export function pageProseLengthInRangeFromBlocksJson(blocks_json: string, norm_len: number, start: number, end: number): number;

export function listPageNornRunNamesFromBlocksJson(blocks_json: string): string[];

export function normalizePageMarkdownLf(markdown: string): string;

export function splitPageMarkdownToBlocksJson(normalized: string, children_json: string, sections_json: string): string;

export function planPageDocHunksFlat(raw_hunks_flat: readonly number[], now_pos: readonly number[], now_size: readonly number[], prefix_pos: number, max_hunks: number): number[];

export function pageDocBuildWordHunkChangesJson(a_texts: readonly string[], b_texts: readonly string[], b_froms: readonly number[], b_tos: readonly number[], b_seps: readonly boolean[], merged_hunks_flat: readonly number[]): string;

export function pageDocMergeWordHunksFlat(raw_hunks_flat: readonly number[], prefix: number, b_sep: readonly boolean[], b_texts: readonly string[]): number[];

export function pageDocTrimCommonStringSpan(a: readonly string[], b: readonly string[]): CommonAffixResult;

export function pageDocRemovedTextFromTokens(texts: readonly string[]): string;

export function pageDocBlockAtIndex(positions: readonly number[], pos: number): number;

export function canSerializeTopLevelBlocksIndependently(type_names: readonly string[]): boolean;

export function pageDocPreprocessUnescapeLines(lines: readonly string[]): UnescapePreprocessResult;

export function pageDocSpanStarts(lines: readonly string[], run_start: number, run_end: number): number[];

export function pageDocRunAllowsLocal(lines: readonly string[], start: number, end: number): boolean;

export function pageDocBlockKey(line: string): string;

export function pageDocIsMarkupEscapeAt(line: string, at: number): boolean;

export function pageDocDropAllUnprotectedEscapes(line: string): string;

export function pageDocDropPlainEscapes(line: string): string;

export function pageDocIsOffsetProtected(spans_flat: readonly number[], offset: number): boolean;

export function pageDocProtectedInlineSpansFlat(line: string): number[];

export function pageDocLineRunsFlat(lines: readonly string[]): number[];

export function planPreserveLiveEmptyParagraphs(before_empty: readonly boolean[], target_empty: readonly boolean[], before_keys: readonly string[], target_keys: readonly string[]): number[];

export function computePageSourceTextSpans(source: string, node_type: string, start_pos: number, end_pos: number, text: string, fenced: boolean, decoded_refs_json: string): number[];

export function pageDocOriginalOffsets(markdown: string): number[];

export function scanShareShortLinkCandidates(text: string, kind: string): ShareCandidateSpan[];

export function parsePublicShareSegment(raw_segment: string): ParsedPublicShareSegment | undefined;

export function formatPublicShareSegment(public_id: string, normalized_slug: string | undefined): string;

export function slugHasAsciiLetter(slug: string): boolean;

export function canDerivePublicSlugFromTitle(title: string): boolean;

export function collapsePublicSlugFromNfkd(nfkd: string): string;

export function isValidPublicShareIdJson(raw_json: string): boolean;

export function commonAffixLengths(before: string, after: string): CommonAffixResult;

export function workingPresenceFromLiveFrameJson(frame_json: string, has_fallback_since: boolean, fallback_since: number, actor_name: string | undefined, verb: string, active: boolean, slot: string): string;

export function workingPresenceFromRuntimeWaitingJson(actor_json: string, waiting_json: string, options_json: string): string;

export function parseWorkingPresenceRecordJson(raw_json: string): string | undefined;

export function parseWorkingPresenceInputJson(raw_json: string): string | undefined;

export function workingPresenceActorKey(kind: string, id: string): string;
