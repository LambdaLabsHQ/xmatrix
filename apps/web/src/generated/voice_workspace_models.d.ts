// Generated from apps/web/mbt via `node scripts/verify-moonbit.mjs --write`. Do not edit by hand.
import type * as MoonBit from "./moonbit.d.ts";

export interface MbtAdminChangeResult {
  readonly hasValue: boolean;
  readonly value: number;
}

export interface MbtAdminPeriodBounds {
  readonly currentStart: number;
  readonly currentEnd: number;
  readonly hasPrevious: boolean;
  readonly prevStart: number;
  readonly prevEnd: number;
  readonly startDay: number;
  readonly endDay: number;
}

export interface MbtChannelStepResult {
  readonly active: boolean;
  readonly mode: string;
  readonly value: number;
  readonly velocity: number;
  readonly target: number;
}

export interface MbtEffectiveShareState {
  readonly publicId?: string | undefined;
  readonly publicSlug?: string | undefined;
  readonly published: boolean;
  readonly mode: string;
}

export interface MbtFormattedWatchUpdate {
  readonly dedupeKey: string;
  readonly shortLabel: string;
  readonly detailLine: string;
  readonly who: string;
  readonly haystack: string;
}

export interface MbtHandoffSurface {
  readonly hasSurface: boolean;
  readonly kind: string;
  readonly id: string;
}

export interface MbtImageKeyframe {
  readonly transform: string;
  readonly hasOpacity: boolean;
  readonly opacity: number;
}

export interface MbtInternalPathTarget {
  readonly matched: boolean;
  readonly spaceKey?: string | undefined;
  readonly channelKey: string;
}

export interface MbtMergeTracePlan {
  readonly replaceIndex: number;
  readonly capLength: number;
}

export interface MbtMotion {
  readonly value: number;
  readonly velocity: number;
}

export interface MbtMotionSample {
  readonly x: number;
  readonly y: number;
  readonly time: number;
}

export interface MbtPhaseSinceResult {
  readonly hasValue: boolean;
  readonly value: number;
}

export interface MbtPoint {
  readonly x: number;
  readonly y: number;
}

export interface MbtPollBatchResult {
  readonly batch: string[];
  readonly nextCursor: number;
}

export interface MbtProofSummaryLabels {
  readonly compactLabel: string;
  readonly fullLabel: string;
}

export interface MbtReleaseVelocityPlan {
  readonly isBurst: boolean;
  readonly dx: number;
  readonly dy: number;
  readonly vx: number;
  readonly vy: number;
}

export interface MbtResourceChangedPlan {
  readonly pollPages: boolean;
  readonly pollWaitingRequests: boolean;
}

export interface MbtRouteChannelTarget {
  readonly found: boolean;
  readonly channelId?: string | undefined;
  readonly routeToken?: string | undefined;
}

export interface MbtSpringTrackInput {
  readonly fromValue: number;
  readonly fromVelocity: number;
  readonly target: number;
  readonly response: number;
  readonly damping: number;
  readonly epsilon: number;
}

export interface MbtSummonLabels {
  readonly agentLabel?: string | undefined;
  readonly machineLabel?: string | undefined;
}

export interface MbtUnwatchReply {
  readonly statusLabel: string;
  readonly reply: string;
}

export interface MbtViewTransform {
  readonly scale: number;
  readonly x: number;
  readonly y: number;
}

export function clResolveChannelRouteIndex(channel_ids: readonly string[], channel_space_ids: readonly string[], channel_norm_ids: readonly string[], channel_norm_public_ids: readonly string[], channel_norm_route_keys: readonly string[], raw_key: string, decoded_key: string, normalized_key: string, filter_space_id: string): number;

export function clResolveCachedSpaceId(channel_space_ids: readonly string[], channel_norm_space_ids: readonly string[], raw_key: string, normalized_key: string): string | undefined;

export function clResolveSpaceRouteKey(space_ids: readonly string[], space_names: readonly string[], space_norm_ids: readonly string[], space_norm_keys: readonly string[], raw_key: string, normalized_key: string): string | undefined;

export function clParseInternalPath(segments: readonly string[], search_channel: string): MbtInternalPathTarget;

export function clRouteChannelTarget(raw_key: string, decoded_key: string): MbtRouteChannelTarget;

export function clRouteEntityTokenFromKey(key: string, prefix: string): string | undefined;

export function clExactChannelIdFromDecodedKey(decoded: string): string | undefined;

export function clChannelRouteKey(name: string, id: string): string;

export function clSpaceRouteKey(has_space: boolean, space_name: string, space_id: string, fallback_id: string): string;

export function clChannelTitle(name: string, id: string): string;

export function clSanitizeRouteSlug(value: string): string;

export function clEntityToken(id: string, prefix: string): string;

export function clEffectiveShareState(has_overlay: boolean, overlay_has_public_id: boolean, overlay_public_id: string, overlay_has_public_slug: boolean, overlay_public_slug_is_null: boolean, overlay_public_slug: string, overlay_has_published: boolean, overlay_published: boolean, overlay_has_mode: boolean, overlay_mode: string, base_has_public_id: boolean, base_public_id: string, base_has_public_slug: boolean, base_public_slug: string, base_published: boolean, base_mode: string): MbtEffectiveShareState;

export function clShareSnapshotTag(version_str: string, updated_at: string, mode: string, published: boolean, has_public_slug: boolean, public_slug: string): string;

export function fsdBuildMultiPlanJson(span_json: string, has_middle_barrier: boolean, valid: boolean, first_start: number, last_end: number, caret_offset: number, replacement: string): string;

export function fsdBuildSinglePlanJson(only_json: string, valid: boolean, start: number, end: number, caret_offset: number, replacement: string): string;

export function fsdPrepareSelectionJson(raw_slices_json: string, replacement_len: number): string;

export function ivmSampleOpacityKeyframes(track: MbtSpringTrackInput, duration: number, samples: number): number[];

export function ivmSampleImageKeyframes(x_track: MbtSpringTrackInput, y_track: MbtSpringTrackInput, scale_track: MbtSpringTrackInput, has_opacity: boolean, opacity_track: MbtSpringTrackInput, duration: number, samples: number): MbtImageKeyframe[];

export function ivmSpringDurationMs(tracks: readonly MbtSpringTrackInput[], max_ms: number): number;

export function ivmEvaluateSpring(from_value: number, from_velocity: number, target: number, elapsed: number, response: number, damping: number): MbtMotion;

export function ivmAdvanceChannel(value: number, velocity: number, mode: string, target: number, min_v: number, max_v: number, response: number, damping: number, epsilon: number, dt: number): MbtChannelStepResult;

export function ivmLandingVelocity(value: number, target: number, velocity: number, response: number): number;

export function ivmStepCoast(value: number, velocity: number, min_v: number, max_v: number, dt: number, response: number, damping: number): MbtMotion;

export function ivmStepSpring(value: number, velocity: number, target: number, dt: number, response: number, damping: number): MbtMotion;

export function ivmProject(velocity: number, deceleration_rate: number): number;

export function ivmReleaseVelocityPlan(samples: readonly MbtMotionSample[], window_ms: number): MbtReleaseVelocityPlan;

export function ivmThumbnailView(thumb_x: number, thumb_y: number, thumb_w: number, thumb_h: number, image_w: number, image_h: number): MbtViewTransform;

export function ivmElasticScale(scale: number, max_scale: number): number;

export function ivmElasticView(view_scale: number, view_x: number, view_y: number, image_w: number, image_h: number, vp_w: number, vp_h: number): MbtViewTransform;

export function ivmResist(value: number, min_v: number, max_v: number, dimension: number): number;

export function ivmRubberband(overshoot: number, dimension: number, constant: number): number;

export function ivmSettleView(view_scale: number, view_x: number, view_y: number, image_w: number, image_h: number, vp_w: number, vp_h: number, max_scale: number, anchor_x: number, anchor_y: number): MbtViewTransform;

export function ivmPinchView(start_scale: number, start_x: number, start_y: number, start_anchor_x: number, start_anchor_y: number, anchor_x: number, anchor_y: number, scale: number): MbtViewTransform;

export function ivmPanLimits(image_w: number, image_h: number, vp_w: number, vp_h: number, scale: number): MbtPoint;

export function ivmClamp(value: number, min_v: number, max_v: number): number;

export function ilFormatProgress(has_progress: boolean, label: string, detail: string): string | undefined;

export function ilResolvePhaseSince(has_progress: boolean, progress_state: string, progress_phase_since: number, progress_authoritative: boolean, has_working: boolean, working_is_active: boolean, working_verb: string, working_since: number): MbtPhaseSinceResult;

export function ilLiveLabel(has_entry: boolean, state: string, tool_name: string): string | undefined;

export function ilClearLiveWorkJson(worker_json: string, message_id: string, now: number): string;

export function ilApplyFrameJson(held_json: string, frame_json: string, now: number, tool_diff_max_chars: number): string;

export function ilIsValidFrameJson(raw_json: string, append_max_chars: number): boolean;

export function mctProjectJson(input_json: string): string;

export function paNiceCeiling(value: number): number;

export function paBucketGroupsJson(dates: readonly string[], max_bars: number): string;

export function paWeeklyRetentionJson(users_json: string, today: number, cohorts: number): string;

export function paActivationFunnelJson(users_json: string, has_user_access: boolean, start_day: number, end_day: number): string;

export function paRegisteredSeriesJson(points_json: string, registered: number): string;

export function paFormatPercent(has_share: boolean, share: number): string;

export function paFormatChange(has_change: boolean, change: number): string | undefined;

export function paChange(has_current: boolean, current: number, has_previous: boolean, previous: number): MbtAdminChangeResult;

export function paPeriodFiguresJson(points_json: string, users_json: string, start_day: number, end_day: number): string;

export function paActivePeopleJson(users_json: string, start_day: number, end_day: number): number;

export function paRecentActiveDays(active_days: readonly number[], today: number, span: number): number;

export function paPeriodBoundsJson(activity_json: string, range_key: string): MbtAdminPeriodBounds;

export function paFirstActiveDateJson(activity_json: string): string | undefined;

export function paRangeDays(key: string): number;

export function paFormatAdminDay(date: string): string;

export function paDateOf(day: number): string;

export function paDayNumber(date: string): number;

export function ptmBuildSummaryLabels(total_turns: number, total_duration_ms: number, total_actions: number, total_reads: number, actor_labels: readonly string[], actor_lines: readonly string[]): MbtProofSummaryLabels;

export function ptmFormatActorProofLine(turn_count: number, duration_ms: number, action_count: number, reads_total: number, reads_detail_label: string): string;

export function ptmPlanActorGroupsJson(input_json: string): string;

export function ptmPlanMergeTrace(existing_ids: readonly string[], incoming_id: string): MbtMergeTracePlan;

export function ptmResolveExplicitSubjectBlockId(activity_subject: string, meta_subject: string, parent_message_id: string, after_message_id: string): string | undefined;

export function ptmActorKey(sender_instance_id: string, sender_kind: string, sender_id: string, author: string): string;

export function ptmFormatDuration(total_ms: number): string;

export function svcFormatToolReadResult(label: string, blocks: readonly string[]): string;

export function svcResolveVoiceTargetIndex(query: string, ids: readonly string[], names: readonly string[], strip_hash: boolean): number;

export function svcDiffPageDocument(has_previous: boolean, previous_text: string, next_text: string, page_title: string): string | undefined;

export function svcFormatPageContent(page_id: string, page_title: string, markdown: string, token_budget: number, max_item_chars: number): string[];

export function svcFormatChannelContentJson(input_json: string): string[];

export function svcFormatSpaceDirectoryJson(input_json: string): string;

export function svcToMessageEntryJson(msg_json: string, include_author_user_id: boolean, is_activity: boolean): string;

export function svcEstimateRealtimeTokens(text: string): number;

export function svdPlanSendStageJson(active_surface_kind: string, active_surface_id: string, active_surface_title: string, active_channel_id: string, focused_block_id: string, directive_text: string, channels_json: string): string;

export function svdFormatUnwatchReply(removed_labels: readonly string[], remaining: number): MbtUnwatchReply;

export function svdFormatWatchStartedReply(label: string, id: string, mode: string): string;

export function svdPlanWatchDirectiveJson(target_text: string, has_watcher: boolean, voice_channel_id: string, channels_json: string, pages_json: string): string;

export function svcIsOpenVoicePage(access_mode: string): boolean;

export function svcIsOpenVoiceChannel(mode: string): boolean;

export function svdIsCurrentChannelAlias(target: string): boolean;

export function svwBuildAnnouncementJson(input_json: string): string;

export function svwCheckResourceChanged(scope: string, resource: string): MbtResourceChangedPlan;

export function svwFormatWaitingRequestUpdate(req_id: string, channel_name: string, page_name: string, title: string): MbtFormattedWatchUpdate;

export function svwFormatOverviewUpdate(page_id: string, title: string, rev: number, authors: readonly string[], text: string): MbtFormattedWatchUpdate;

export function svwFormatPageUpdate(page_id: string, title: string, has_rev: boolean, rev: number, diff: string): MbtFormattedWatchUpdate;

export function svwFormatChannelUpdate(channel_id: string, channel_name: string, msg_id: string, has_seq: boolean, seq: number, author: string, normalized: string, is_edit: boolean): MbtFormattedWatchUpdate;

export function svwSelectPollBatch(candidate_ids: readonly string[], cursor: number, limit: number): MbtPollBatchResult;

export function svwMatchesRemoveTarget(target: string, watch_id: string, label: string, channel_ids: readonly string[], channel_names: readonly string[], page_ids: readonly string[], page_titles: readonly string[]): boolean;

export function svwIsRemoveAllTarget(target: string): boolean;

export function svwMatchesWatchFilters(authors: readonly string[], keywords: readonly string[], candidate_author: string, haystack: string): boolean;

export function svwBuildWatchLabel(custom_label: string, targets: readonly string[]): string;

export function svwDescribeWatchTargets(scope: string, channel_display_names: readonly string[], page_display_titles: readonly string[]): string[];

export function svwClampIntervalSeconds(mode: string, has_raw: boolean, raw: number): number;

export function svwNormalizeTokenList(values: readonly string[]): string[];

export function svwNormalizeBody(raw: string): string;

export function vscClassifyObservedMessageJson(input_json: string): string;

export function vscEvaluateReceiptJson(receipt_json: string, task_id: string, call_id: string, has_voice_action: boolean, voice_action_kind: string, voice_action_call_id: string, voice_action_handoff_id: string): string;

export function vscSupersedeHandoffIndices(handoff_ids: readonly string[], statuses: readonly string[], except_handoff_id: string): number[];

export function vscShouldBufferOpeningGreeting(role: string, has_user_spoken: boolean, has_transcript_msg_id: boolean, mode: string, has_channel: boolean, has_ensure_promise: boolean): boolean;

export function vscIsConflictError(status: number, code: string): boolean;

export function vscIsBlockedByRestricted(mode: string, channel_is_restricted: boolean, open_write_allowed: boolean, surface_is_restricted: boolean): boolean;

export function vscIsTargetChannelWriteAllowed(mode: string, channel_is_restricted: boolean, open_write_allowed: boolean): boolean;

export function vscCleanSpeechText(unwrapped_text: string, max_chars: number): string;

export function vscStripCodeFences(raw_body: string): string;

export function vscFormatChannelTaskBody(summon: string, task: string): string;

export function vscFormatTranscriptBlockJson(turns_json: string, max_chars: number): string;

export function vscSelectChannelActiveAgentSummonJson(messages_json: string): string | undefined;

export function vscSelectBackingAgentIndexJson(registrations_json: string, user_id: string, voice_machine_id: string): number;

export function vscParseSummonLabels(summon: string): MbtSummonLabels;

export function vscHasExplicitMention(task: string): boolean;

export function vscBuildHandoffSurface(mode: string, surface_kind: string, surface_id: string, surface_is_restricted: boolean, has_anchored_channel: boolean, anchored_channel_id: string): MbtHandoffSurface;

export function wspPartitionChannelEventIndicesJson(event_channel_ids: readonly string[], wanted_channel_ids: readonly string[]): string;

export function wspAgentInstanceDisplayStatus(has_instance: boolean, inst_status: string, inst_rest: string, inst_offline_reason: string, is_live_status: boolean, runtime_waiting: boolean, runtime_retrying: boolean, fallback_status: string, has_agent_id: boolean, latest_phase: string): string;

export function wspSortWorkEventIndices(is_work_flags: readonly boolean[], timestamps: readonly number[]): number[];

export function wspIsAgentTraceEvent(event_channel_id: string, event_instance_id: string, event_agent_id: string, event_target_agent_id: string, event_agent_name: string, target_channel_id: string, target_instance_scoped: boolean, target_instance_ids: readonly string[], target_exact_instance_ids: readonly string[], target_id: string, target_name: string, ignore_instance_scope: boolean): boolean;

export function wspIsTraceDeltaPhase(phase: string): boolean;

export function wspAgentInstancePresenceLabel(status: string, rest: string, activity: string, offline_reason: string, usage_limit_severity: string): string;

export function wspPresenceStatusLabel(status: string, rest: string, activity: string, offline_reason: string): string;

export function wspPresenceDisplayStatus(status: string, rest: string, offline_reason: string): string;

export function wspIsMachineOffline(status: string, offline_reason: string): boolean;

export function wspIsOlderThan(parsed_time_ms: number, now_ms: number, max_age_ms: number): boolean;
