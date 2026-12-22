// Generated from packages/hub/mbt via `node scripts/verify-moonbit.mjs --write`. Do not edit by hand.
import type * as MoonBit from "./moonbit.d.ts";

export interface RoutePlan {
  readonly ok: boolean;
  readonly status: number;
  readonly code: string;
  readonly error: string;
  readonly payload_json: string;
}

export function planDaemonControlResultPost(body_json: string, completed_json: string, is_spawn_route: boolean): string;

export function validateDaemonLeaseRenew(body_json: string): RoutePlan;

export function planDaemonControlPoll(wait_ms_raw: string, wait_mode_raw: string, reply_recovery_raw: string): string;

export function checkRunCheckoutBinding(run_json: string, channel_id: string, execution_key: string, machine_id: string): RoutePlan;

export function validateRunCheckoutRequest(channel_id: string, run_id: string, execution_key: string, repository: string): RoutePlan;

export function classifyGithubMintError(reason: string): RoutePlan;

export function planGithubRepoTokenRequest(channel_id: string, has_target: boolean, run_id: string, execution_key: string, legacy_enabled: boolean): RoutePlan;

export function parseMachineDaemonRepoBody(body_json: string): string;

export function validateMachineDaemonMigrationFence(body_json: string): RoutePlan;

export function normalizeEnrolledDaemonJson(daemon_json: string): RoutePlan;

export function validateMachineDaemonCredRequest(body_json: string, owner_id: string, host_id: string, host_name: string, hostname: string): RoutePlan;

export function validateLaunchPreviewRequest(body_json: string): RoutePlan;

export function formatRequestLocation(city: string, country: string): string;

export function classifyBetterAuthRouteError(kind: string, status: number, message: string, is_email_config_err: boolean, is_transient: boolean, email_config_code: string, user_mismatch_msg: string): string;

export function validateLoginEmailRequest(body_json: string): RoutePlan;

export function buildCliLoginRedirectUrl(app_origin: string, redirect_uri: string, state: string, hub_url: string): string;

export function buildRootHealthPayload(version_id_raw: string, tag_raw: string, hub_url: string, relay_url: string): string;

export function planChannelReadPostAck(payload_json: string, channel_id: string, user_id: string): string;

export function validateChannelReadAckBody(body_json: string): RoutePlan;

export function planAnnotationCreate(body_text: string, uuid_fallback: string): RoutePlan;

export function pickHistoryAttentionBlock(before_id: string, after_id: string, tail_id: string): string;

export function planChannelHistoryQuery(query_json: string): RoutePlan;

export function planChannelPatch(body_text: string): RoutePlan;

export function validateChannelTailsRequest(body_json: string): RoutePlan;

export function validateChannelOpenRequest(body_json: string): RoutePlan;

export function planChannelCreatePostSpace(body_json: string, effective_space_id: string, run_created_by_json: string): RoutePlan;

export function planChannelCreatePreSpace(body_text: string): RoutePlan;

export function parseChannelsListQuery(family_of_raw: string, find_raw: string): RoutePlan;

export function validateChannelViewPreferencePatch(body_json: string): RoutePlan;

export function validateLocalePreferencePatch(body_json: string): RoutePlan;

export function planCollaboratorReconcile(body_json: string, is_agent_run: boolean, uuid_fallback: string, single_write_code: string): RoutePlan;

export function resolveCollaboratorRequestId(body_json: string, uuid_fallback: string): string;

export function buildDocumentSessionTicketJson(input_json: string): string;

export function parsePositiveRevisionParam(raw: string): RoutePlan;

export function selectEditedHistoryBlockIds(messages_json: string): string[];

export function planDocumentCommentUpdateGuards(action: string, principal_kind: string, has_attachments: boolean, phase: string): RoutePlan;

export function buildDocumentCommentPayload(anchor_json: string, start_chunk_body_len: number, has_quote_override: boolean, quote_override: string, body_text: string, author_label: string, author_kind: string, now_iso: string): RoutePlan;

export function mergeAndSortDocumentCommentsJson(legacy_json: string, cross_source_json: string): string;

export function buildDocumentCursorPlanJson(anchor_json: string, verb_raw: string, object_raw: string): string;

export function validateLegacyLinkQuery(block_id_raw: string, seq_raw: string): RoutePlan;

export function validateDocumentSessionWsUpgrade(upgrade_header: string, protocol_header: string, scope_raw: string, prefix: string): RoutePlan;

export function validateDocumentSessionRequest(is_agent: boolean, raw_body_json: string, expected_fragment: string): RoutePlan;

export function planOrderedWindowQuery(has_limit: boolean, limit_val: number, max_chunks: number, has_before_pos: boolean, has_before_cursor: boolean): string;

export function parseDocumentGetQuery(query_json: string): RoutePlan;

export function buildAppendCommitPlanJson(input_json: string): string;

export function buildAppendCommandJson(input_json: string): string;

export function parsePositiveIntQuery(raw: string): number;

export function validateDeleteMessageQuery(permanent_param: string, expected_version_param: string): RoutePlan;

export function validateMoveMessageRequest(raw_body_json: string, query_expected_version: string, is_revert: boolean): RoutePlan;

export function validateBlockYjsWsUpgrade(upgrade_header: string, protocol_header: string, prefix: string): RoutePlan;

export function validateBlockYjsRequest(is_agent: boolean, body_json: string, expected_fragment: string): RoutePlan;

export function expandSettledOpIds(raw_params: readonly string[]): string[];

export function shapeMessageEditContentJson(payload_json: string, fallback_body: string): string;

export function validateMessageEditBody(body_json: string, principal_kind: string, has_raw_say_marker: boolean): RoutePlan;

export function planSpaceFlowSubscription(channel_id: string, has_forced_enabled: boolean, forced_enabled: boolean, body_json: string, default_source: string): RoutePlan;

export function validateAgentAppendIdentity(has_principal: boolean, principal_instance_id: string, body_instance_id: string, has_attributed_agent: boolean, has_raw_say_marker: boolean): RoutePlan;

export function resolveAttributedAgentRun(run_json: string, body_agent_name: string, body_instance_id: string, body_run_id: string, body_exec_key: string): RoutePlan;

export function validateAppendMessageGuards(body_json: string, has_principal: boolean): RoutePlan;

export function normalizeAppendMessageBody(raw_body_json: string, is_document: boolean): RoutePlan;

export function parsePlacementAnchorsJson(body_json: string, require_one: boolean): RoutePlan;

export function shapeInlineCrystallizeResponse(is_delegated: boolean, comment_summary_json: string, resolver: string, effective_launch: boolean, has_reply: boolean, reply_message_id: string, reply_sequence: number): string;

export function scopeCrystallizeFinalId(final_id: string, channel_id: string, run_channel_id: string): string;

export function shapeInlineThreadUpdateResponse(result_json: string, action: string, to_target: string): RoutePlan;

export function buildInlinePostCommitPlanJson(input_json: string): string;

export function buildInlineAppendCommandJson(input_json: string): string;

export function parseOptionalInlineRequestJson(raw_text: string, invalid_message: string): RoutePlan;

export function planInlineCommandOptions(has_run: boolean, has_final_id: boolean, final_id: string, has_raw_say_marker: boolean): RoutePlan;

export function planInlineMessagePrecheck(has_principal: boolean, has_instance_id: boolean, has_raw_say_marker: boolean, has_final_id: boolean, final_id: string): RoutePlan;

export function mergePageCommentAnchorJson(existing_anchor_json: string, located_json: string, has_yjs_positions: boolean, has_range: boolean): string;

export function validateUnlinkPageQuery(page_id: string, conversation_id: string): RoutePlan;

export function parseMemoryCursorTrailLimit(raw: string): number;

export function validatePageEditsQuery(body_json: string): RoutePlan;

export function validatePageCommentPatch(body_json: string): RoutePlan;

export function analyzePageCommentCreateAnchor(body_json: string): string;

export function buildPageAwarenessJson(page_id: string, head_revision: number, scope: string, order_json: string, updates_json: string, present_json: string, links_json: string, working_json: string): string;

export function validatePreReviewRequest(is_matching_run: boolean, body_json: string): RoutePlan;

export function validateRevisionMomentQuery(revision_raw: string, conversation_raw: string): RoutePlan;

export function filterSortPageChangesRevisions(revisions_json: string, since: number): string;

export function validatePageChangesQuery(since_raw: string): RoutePlan;

export function collectPageSubtreeIds(root_page_id: string, tree_pages_json: string): string[];

export function planPagePatchBody(body_json: string): string;

export function validatePageWsUpgrade(upgrade_header: string, protocol_header: string, prefix: string): RoutePlan;

export function planPageLiveTicketRequest(request_json: string, is_agent: boolean, can_edit: boolean, agent_suggest_only: boolean, expected_fragment: string): RoutePlan;

export function planPageGetQuery(query_json: string, run_channel_id: string): string;

export function validateLiveOverviewInitBody(body_json: string): RoutePlan;

export function validateLiveOverviewPutBody(body_json: string): RoutePlan;

export function validateDreamProposalStateBody(body_json: string): RoutePlan;

export function validateDreamRulesBody(body_json: string): RoutePlan;

export function validateOverviewBriefingBody(body_json: string): string;

export function validatePageOutputRequest(has_bound: boolean, bound_instance_id: string, bound_channel_id: string, param_channel_id: string, raw_text: string): RoutePlan;

export function buildPageFileHeadersJson(entry_file: string, entry_mime: string, content_hash: string, has_query_name: boolean, query_name: string, cache_control: string): string;

export function etagMatchesIfNoneMatch(has_range: boolean, if_none_match: string, content_hash: string): boolean;

export function checkPageMediaHolding(referenced: boolean, unsaved: boolean, held_for_page: boolean, held_by_open_page: boolean): boolean;

export function checkCrystallizeAudienceContainment(has_effectively_restricted: boolean, effectively_restricted: boolean, access_mode: string, channel_mode: string): RoutePlan;

export function parsePageErrorPayload(payload_json: string, status: number): RoutePlan;
