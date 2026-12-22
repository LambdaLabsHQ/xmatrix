// Generated from packages/protocol/mbt via `node scripts/verify-moonbit.mjs --write`. Do not edit by hand.
import type * as MoonBit from "./moonbit.d.ts";

export interface RawAlignPair {
  readonly removed_index: number;
  readonly added_index: number;
}

export interface RawClassifiedCrystallizeTarget {
  readonly ok: boolean;
  readonly mode: string;
  readonly resolver_name?: string | undefined;
  readonly is_auto: boolean;
  readonly error: string;
}

export interface RawCommentAuthor {
  readonly sender_kind: string;
  readonly sender_instance_id: string;
  readonly author: string;
}

export interface RawCommentReplyOrderInput {
  readonly a_has_seq: boolean;
  readonly a_seq: number;
  readonly a_has_time: boolean;
  readonly a_time_ms: number;
  readonly b_has_seq: boolean;
  readonly b_seq: number;
  readonly b_has_time: boolean;
  readonly b_time_ms: number;
  readonly id_cmp: number;
}

export interface RawDiffKeyHunk {
  readonly start1: number;
  readonly len1: number;
  readonly start2: number;
  readonly len2: number;
}

export interface RawExplicitSubject {
  readonly id?: string | undefined;
  readonly hard: boolean;
}

export interface RawFinalizedWordMerge {
  readonly content_json: string;
  readonly alike: number;
}

export interface RawFoldClassifiedEntry {
  readonly kind: string;
  readonly actor?: string | undefined;
  readonly message_id?: string | undefined;
  readonly subject_id?: string | undefined;
  readonly subject_hard: boolean;
}

export interface RawFoldRowInput {
  readonly is_document_block: boolean;
  readonly recalled: boolean;
  readonly edited: boolean;
  readonly sender_kind: string;
  readonly activity_kind: string;
  readonly is_system_fact: boolean;
  readonly has_reply_to: boolean;
  readonly has_connector_receipt: boolean;
  readonly has_receipt_fixes: boolean;
  readonly pr_fact_event: string;
  readonly has_workflow_run_fact: boolean;
  readonly has_attachments: boolean;
  readonly has_thread_replies: boolean;
  readonly has_owned_connector_fixes: boolean;
  readonly has_provenance: boolean;
  readonly has_link_origin: boolean;
  readonly has_connector_invocation: boolean;
  readonly invocation_tail_blank: boolean;
  readonly has_connector_result_visibility: boolean;
}

export interface RawFoldSliceProjection {
  readonly base_row_count: number;
  readonly pending_traces: RawPendingFoldTrace[];
}

export interface RawFoldWindowBounds {
  readonly target_visible_blocks: number;
  readonly min_raw_rows: number;
  readonly max_raw_rows: number;
  readonly floor_index: number;
  readonly initial_start: number;
}

export interface RawGitHubFileRef {
  readonly repository: string;
  readonly path: string;
  readonly ref_name?: string | undefined;
}

export interface RawListedAgent {
  readonly name: string;
  readonly status: string;
  readonly is_live: boolean;
}

export interface RawMarkdownLine {
  readonly line: string;
  readonly offset: number;
  readonly end: number;
  readonly prose: boolean;
}

export interface RawNornFormAnswerPlanEntry {
  readonly question_id: string;
  readonly values: string[];
  readonly needs_multi_split: boolean;
  readonly raw_value: string;
  readonly allow_newline: boolean;
}

export interface RawNornFormQuestionKey {
  readonly id: string;
  readonly label: string;
  readonly header: string;
  readonly is_multiple: boolean;
}

export interface RawNornOption {
  readonly value: string;
  readonly label: string;
  readonly description?: string | undefined;
  readonly preview?: string | undefined;
  readonly recommended: boolean;
  readonly takes_words: boolean;
}

export interface RawNornOptionLeading {
  readonly rest: string;
  readonly recommended: boolean;
}

export interface RawNornOptionSplit {
  readonly value: string;
  readonly label: string;
  readonly has_eq: boolean;
  readonly description?: string | undefined;
  readonly recommended: boolean;
}

export interface RawOwnedPrivateConnectorMsg {
  readonly message_id: string;
  readonly sender_kind: string;
  readonly recalled: boolean;
  readonly edited: boolean;
  readonly has_connector_invocation: boolean;
  readonly private_result_owner: string;
  readonly reply_to_id: string;
  readonly is_system_fact: boolean;
  readonly has_connector_receipt: boolean;
  readonly has_receipt_fixes: boolean;
}

export interface RawPageBlock {
  readonly id: string;
  readonly title: string;
  readonly depth: number;
  readonly start: number;
  readonly end: number;
}

export interface RawPageChangeGist {
  readonly block_id?: string | undefined;
  readonly gist?: string | undefined;
}

export interface RawPageConvergingMergeResult {
  readonly text: string;
  readonly overlaps: number;
}

export interface RawPageDocDiffSection {
  readonly title: string;
  readonly index: number;
}

export interface RawPageEditGlimpse {
  readonly block_id: string;
  readonly section: string;
  readonly kind: string;
  readonly segments: RawPageEditSegment[];
  readonly replaced_text?: string | undefined;
}

export interface RawPageEditSegment {
  readonly text: string;
  readonly change?: string | undefined;
}

export interface RawPageEditWindow {
  readonly prefix: number;
  readonly suffix: number;
}

export interface RawPageFileAttachment {
  readonly file: string;
  readonly content_hash: string;
  readonly mime_type: string;
}

export interface RawPageLineDiffPart {
  readonly kind: string;
  readonly lines: string[];
}

export interface RawPageMedia {
  readonly file: string;
  readonly content_hash: string;
  readonly mime_type: string;
  readonly video: boolean;
}

export interface RawPageMergeResult {
  readonly ok: boolean;
  readonly text: string;
  readonly conflicts: number;
}

export interface RawPageOutlineEntry {
  readonly id: string;
  readonly title: string;
  readonly depth: number;
  readonly chars: number;
}

export interface RawPageReferenceSpan {
  readonly page_id: string;
  readonly block_id?: string | undefined;
  readonly has_revision: boolean;
  readonly revision: number;
  readonly start: number;
  readonly end: number;
  readonly text: string;
}

export interface RawPageSection {
  readonly start: number;
  readonly end: number;
  readonly title: string;
  readonly depth: number;
}

export interface RawPageTitleLine {
  readonly title: string;
  readonly start: number;
  readonly end: number;
}

export interface RawParsedInlineComment {
  readonly target_message_id: string;
  readonly quote: string;
  readonly has_range: boolean;
  readonly range_start: number;
  readonly range_end: number;
  readonly status: string;
  readonly content: string;
}

export interface RawPendingFoldTrace {
  readonly trace_kind: string;
  readonly host_index: number;
  readonly actor?: string | undefined;
  readonly has_explicit_subject: boolean;
  readonly has_next_same_actor: boolean;
  readonly has_next_fact: boolean;
  readonly has_prev_same_actor: boolean;
  readonly has_prev_fact: boolean;
}

export interface RawPreparedWordMerge {
  readonly old_middle_len: number;
  readonly new_middle_len: number;
  readonly span_is_kept: boolean[];
  readonly span_kept_ink: number[];
  readonly span_taken_ink: number[];
  readonly span_put_ink: number[];
}

export interface RawResolverCandidate {
  readonly id: string;
  readonly label: string;
  readonly agent_name: string;
  readonly status: string;
  readonly is_addressable: boolean;
  readonly is_live: boolean;
}

export interface RawRichDiffPlan {
  readonly plan_json: string;
  readonly remaining_count: number;
  readonly candidate_count: number;
}

export interface RawSharedWordsStats {
  readonly is_matching_table_row: boolean;
  readonly shared: number;
  readonly min_len: number;
  readonly both: number;
  readonly same_worded_type: boolean;
}

export function shouldAbsorbSmallHeadMbt(absorb_flag: boolean, start_index: number, floor_index: number, initial_start: number, target_visible: number, full_visible: number): boolean;

export function absorbConnectorStretchStartMbt(entries: readonly RawFoldClassifiedEntry[], start_index: number, floor_index: number): number;

export function foldWindowBoundsMbt(total_len: number, target_visible: number, has_min_raw: boolean, min_raw: number, has_max_raw: boolean, max_raw: number): RawFoldWindowBounds;

export function countFoldVisibleRowsMbt(base_row_count: number, pending_traces: readonly RawPendingFoldTrace[], is_unanchored: readonly boolean[]): number;

export function projectFoldSliceMbt(entries: readonly RawFoldClassifiedEntry[], start_index: number): RawFoldSliceProjection;

export function classifyFoldableHistoryRowMbt(input: RawFoldRowInput): string;

export function explicitSubjectMbt(activity_subject: string, meta_subject: string, after_id: string, parent_id: string): RawExplicitSubject;

export function actorKeyMbt(sender_kind: string, identity_id: string, instance_id: string): string | undefined;

export function visibleOwnedPrivateConnectorResultIdsMbt(messages: readonly RawOwnedPrivateConnectorMsg[], owner_user_id: string, has_max_ids: boolean, max_ids: number): string[];

export function parseCrystallizeRequestJsonMbt(raw_json: string, disallow_self: boolean, allow_channel_id: boolean): string | undefined;

export function classifyCrystallizeTargetMbt(has_raw: boolean, raw_to: string): RawClassifiedCrystallizeTarget;

export function formatPageDiscussionResolveMessageMbt(page_id: string, block_id: string, quote: string, link_id: string, resolver_agent_name: string, note: string): string;

export function formatPageCommentResolveMessageMbt(page_id: string, block_id: string, quote: string, comment_id: string, body: string, reply_authors: readonly string[], reply_bodies: readonly string[], resolver_agent_name: string, note: string): string;

export function formatChannelCommentResolveMessageMbt(comment_message_id: string, target_message_id: string, quote: string, resolver_agent_name: string, note: string): string;

export function selectPageDiscussionResolverMbt(candidates: readonly RawResolverCandidate[], listed: readonly RawListedAgent[], exclude_instance_id: string): string | undefined;

export function selectCommentResolverAgentMbt(candidates: readonly RawResolverCandidate[], thread_messages: readonly RawCommentAuthor[], has_target: boolean, target_sender_kind: string, target_sender_instance_id: string, target_author: string, exclude_instance_id: string): string | undefined;

export function parseChannelInlineCommentUpdateRequestJsonMbt(raw_json: string): string | undefined;

export function parseChannelInlineCommentReplyRequestJsonMbt(raw_json: string): string | undefined;

export function parseChannelInlineCommentCreateRequestJsonMbt(raw_json: string): string | undefined;

export function prepareCommentReplyOrderMbt(a_id: string, a_writing: boolean, a_has_seq: boolean, a_seq: number, a_has_time: boolean, a_time_ms: number, b_id: string, b_writing: boolean, b_has_seq: boolean, b_seq: number, b_has_time: boolean, b_time_ms: number): RawCommentReplyOrderInput;

export function withInlineCommentAnchorMbt(raw_body: string, has_quote: boolean, quote: string, has_range: boolean, range_start: number, range_end: number, clear_range: boolean): string;

export function withInlineCommentStatusMbt(raw_body: string, status: string): string;

export function formatInlineCommentBlockMbt(target_message_id: string, quote: string, has_range: boolean, range_start: number, range_end: number, status: string, content: string): string;

export function parseInlineCommentBlockMbt(body: string): RawParsedInlineComment | undefined;

export function sanitizeInlineCommentQuoteMbt(raw: string): string;

export function nornMatchSelectedPartsMbt(parts: readonly string[], option_values: readonly string[], option_labels: readonly string[]): string[];

export function nornInferSelectedSingleMbt(answer_text: string, option_values: readonly string[], option_labels: readonly string[]): string | undefined;

export function nornFormAnswersPlanMbt(answer_text: string, questions: readonly RawNornFormQuestionKey[], explicit_keys: readonly string[], explicit_vals: readonly readonly string[][]): RawNornFormAnswerPlanEntry[];

export function parseNornRequestCardMetadataJsonMbt(raw_json: string): string | undefined;

export function parseNornRequestResolutionJsonMbt(raw_json: string): string | undefined;

export function parseNornCardPresentationMbt(source: string): string | undefined;

export function serializeNornCardPresentationJsonMbt(raw_json: string): string | undefined;

export function normalizeNornCardPresentationJsonMbt(raw_json: string): string | undefined;

export function nornOptionFinalizeMbt(value: string, label: string, has_eq: boolean, description: string | undefined, recommended: boolean, label_rec_matched: boolean, label_rec_text: string): RawNornOption | undefined;

export function nornOptionSplitPartsMbt(text: string, recommended: boolean): RawNornOptionSplit;

export function nornOptionStripLeadingMbt(raw: string): RawNornOptionLeading | undefined;

export function finishRichDiffReconcileJsonMbt(plan_json: string, allow_rewrite_pairing: boolean): string;

export function extractRichDiffRawJsonMbt(diff_doc_json: string, before_md: string, after_md: string): RawRichDiffPlan;

export function extractDiffSectionsJsonMbt(content_json: string): RawPageDocDiffSection[];

export function finalizeWordMergeJsonMbt(was_json: string, is_json: string, bridge_span_indices: readonly number[], bridge_decisions: readonly boolean[]): RawFinalizedWordMerge | undefined;

export function prepareWordMergeJsonMbt(was_json: string, is_json: string): RawPreparedWordMerge;

export function alignFromScoresMbt(removed_len: number, added_len: number, scores: readonly number[]): RawAlignPair[];

export function sharedWordsStatsJsonMbt(was_json: string, is_json: string): RawSharedWordsStats;

export function diffKeyIndicesMbt(old_keys: readonly string[], new_keys: readonly string[]): RawDiffKeyHunk[];

export function pageDiffNodePlainTextJsonMbt(node_json: string, include_deleted: boolean): string;

export function isDuplicatedFullPageCorruptionMbt(base: string, live: string): boolean;

export function isSha256HexMbt(s: string): boolean;

export function parseHashDotExtMbt(file: string): RawPageMedia | undefined;

export function extractSchemeHashFilesMbt(markdown: string, scheme: string): string[];

export function pageFileReferenceMbt(scheme: string, content_hash: string, mime_type: string, filename: string, ext_from_mime_helper: string): string | undefined;

export function pageFileEntryMbt(file: string): RawPageFileAttachment | undefined;

export function extractGitHubFileRawLinksMbt(markdown: string): string[];

export function validateGitHubFileRefMbt(owner: string, repo: string, path_parts: readonly string[], ref_name: string | undefined): RawGitHubFileRef | undefined;

export function pageReferenceSpansMbt(text: string): RawPageReferenceSpan[];

export function pageReferenceTokenMbt(page_id: string, block_id: string): string;

export function pageReferencesInMbt(body: string): string[];

export function pageEditGlimpsesMbt(before: string, after: string): RawPageEditGlimpse[];

export function topicsAlikeMbt(a_topic: string, b_topic: string): boolean;

export function leadTopicMbt(text: string): string;

export function pageEditWindowMbt(a: readonly string[], b: readonly string[]): RawPageEditWindow;

export function pageChangeGistMbt(before: string, after: string): RawPageChangeGist;

export function pageLineDiffMbt(before: string, after: string): RawPageLineDiffPart[];

export function mergePageConvergingMbt(base: string, ours: string, theirs: string, prefer_ours: boolean): RawPageConvergingMergeResult;

export function mergePageWordsMbt(base: string, ours: string, theirs: string, prefer_mode: number): RawPageMergeResult;

export function mergePageTextMbt(base: string, ours: string, theirs: string): RawPageMergeResult;

export function pageChangedBlocksMbt(before: string, after: string): string[];

export function pageBlockAtMbt(markdown: string, offset: number): string;

export function replacePageSectionAtMbt(markdown: string, sec_start: number, sec_end: number, tail_start_in_slice: number, text: string): string;

export function pageOutlineMbt(markdown: string): RawPageOutlineEntry[];

export function pageSectionMbt(markdown: string, id: string): RawPageSection | undefined;

export function pageRemovedSectionsMbt(before: string, after: string): string[];

export function pageBlocksMbt(markdown: string): RawPageBlock[];

export function sanitizePageTitleMbt(raw: string, stripped: string): string | undefined;

export function pageTitleLineMbt(markdown: string): RawPageTitleLine | undefined;

export function pageHeadingSlugMbt(text: string): string;

export function markdownLinesMbt(markdown: string): RawMarkdownLine[];
