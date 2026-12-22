// Generated from apps/web/mbt via `node scripts/verify-moonbit.mjs --write`. Do not edit by hand.
import type * as MoonBit from "./moonbit.d.ts";

export interface AnchoredCaretScrollPlan {
  readonly should_scroll: boolean;
  readonly next_scroll_top: number;
}

export interface AttachmentPlaceMapResult {
  readonly total_count: number;
  readonly ids: string[];
  readonly places: number[];
}

export interface AutoCommitTriggerCheck {
  readonly needs_at_check: boolean;
  readonly tail: string;
  readonly at_index: number;
  readonly has_ws_after_at: boolean;
}

export interface BeforeInputEnvelopePlan {
  readonly tamper_detected: boolean;
  readonly action: string;
  readonly ime_kind: string;
  readonly history_direction: string;
  readonly confirm_uncertain_first: boolean;
  readonly capture_insert: boolean;
}

export interface BeforeInputGuardPlan {
  readonly keep_dictation_span: boolean;
  readonly from_keydown: boolean;
}

export interface BlurCommitPlan {
  readonly action: string;
  readonly detach_after_blur: boolean;
}

export interface BoundedDictationMatch {
  readonly matched: boolean;
  readonly replace_start: number;
}

export interface BulletListUpdatePlan {
  readonly accept: boolean;
  readonly migrate_fold_key: boolean;
}

export interface ClickLinkActionPlan {
  readonly action: string;
}

export interface CommitFailurePlan {
  readonly clear_committed_once: boolean;
  readonly mark_opening_retry: boolean;
  readonly failure_action: string;
}

export interface CommitHydratedGuardPlan {
  readonly can_commit: boolean;
  readonly should_hydrate_bundle: boolean;
  readonly catalog_revision: number;
  readonly catalog_head_seq: number;
}

export interface CommitPrecheckPlan {
  readonly allowed: boolean;
  readonly close_after: boolean;
  readonly settle_persistent_after: boolean;
}

export interface CommitReceiptPlan {
  readonly is_opening_replay: boolean;
  readonly has_committed_id: boolean;
  readonly committed_id: string;
  readonly queued_close_clean: boolean;
  readonly has_block_id: boolean;
}

export interface CommitTransportRoutePlan {
  readonly route: string;
  readonly first_append: boolean;
  readonly append_through_document: boolean;
  readonly document_write: boolean;
  readonly should_queue_pending_confirm: boolean;
}

export interface ConfirmedDraftReportPlan {
  readonly should_emit: boolean;
  readonly body: string;
}

export interface CrdtCommittedEventPlan {
  readonly is_stale_notice: boolean;
  readonly land_new_baseline: boolean;
  readonly mark_post_commit_sync: boolean;
  readonly should_schedule_attach: boolean;
}

export interface CrdtErrorEventPlan {
  readonly ignore: boolean;
  readonly set_fallback: boolean;
  readonly schedule_auto_commit: boolean;
  readonly set_retryable_error: boolean;
}

export interface CrdtExternalSyncPlan {
  readonly land_current_as_baseline: boolean;
  readonly mark_post_commit_sync: boolean;
  readonly should_schedule_attach: boolean;
}

export interface CrdtFallbackEventPlan {
  readonly recreate_base_state: boolean;
  readonly schedule_auto_commit: boolean;
  readonly evict_and_destroy: boolean;
  readonly retry_ensure_session: boolean;
}

export interface CrdtFlushConfirmedPlan {
  readonly matches_inline: boolean;
  readonly land_in_flight: boolean;
  readonly schedule_auto_commit: boolean;
}

export interface CrdtScheduleGuardPlan {
  readonly is_lagging_version: boolean;
  readonly is_fresh_tail: boolean;
}

export interface CursorMeasureResult {
  readonly valid: boolean;
  readonly doc_x: number;
  readonly doc_y: number;
}

export interface CursorPublishSchedulePlan {
  readonly action: string;
  readonly delay_ms: number;
}

export interface DeferCommitImePlan {
  readonly should_defer: boolean;
  readonly next_close_after: boolean;
}

export interface DeleteInlineAtomPlan {
  readonly should_delete: boolean;
  readonly from: number;
  readonly to: number;
}

export interface DetachCrdtPlan {
  readonly should_detach: boolean;
  readonly pool_action: string;
  readonly drain_flush: boolean;
}

export interface DictationUpdatePlan {
  readonly has_span: boolean;
  readonly start: number;
  readonly end: number;
  readonly text: string;
}

export interface DispatchDocChangePlan {
  readonly route: string;
  readonly land_remote_baseline: boolean;
  readonly notify_user_engaged: boolean;
  readonly should_schedule_crdt_attach: boolean;
  readonly record_history: boolean;
  readonly update_picks_and_draft: boolean;
  readonly emit_after_local: boolean;
  readonly commit_task_toggle_pause: boolean;
}

export interface DispatchSelectionPlan {
  readonly update_mention: boolean;
  readonly emit_draft: boolean;
}

export interface EarlyInputInsertPlan {
  readonly insert_pos: number;
  readonly next_early_count: number;
  readonly selection_mode: string;
  readonly selection_pos: number;
}

export interface EmitDraftThrottlePlan {
  readonly action: string;
  readonly delay_ms: number;
}

export interface EscapeKeyPlan {
  readonly action: string;
}

export interface EvictCachedChannelPlan {
  readonly valid: boolean;
  readonly found_in_cache: boolean;
  readonly resolved_space_id: string;
}

export interface ImeInsertEffectPlan {
  readonly skip_duplicate: boolean;
  readonly tx_token: number;
  readonly next_dom_tx_token: number;
  readonly replace_from: number;
  readonly replace_to: number;
}

export interface ImeTransitionPlan {
  readonly next_update_seq: number;
  readonly has_session_tx_token: boolean;
  readonly session_tx_token: number;
  readonly next_dom_tx_token: number;
}

export interface InlineAttachmentSyncPlan {
  readonly removed_ids: string[];
  readonly restored_ids: string[];
  readonly changed: boolean;
}

export interface InsertTextTamperPlan {
  readonly tampered: boolean;
  readonly expected: string;
  readonly safe_from: number;
  readonly safe_to: number;
  readonly has_dictation_update: boolean;
  readonly dictation_start: number;
  readonly dictation_end: number;
  readonly dictation_text: string;
}

export interface KeyDownEnvelopePlan {
  readonly clear_envelope: boolean;
  readonly emit_focus_leave: boolean;
  readonly confirm_uncertain: boolean;
}

export interface LandCommandEnterPlan {
  readonly should_commit: boolean;
  readonly sends_message: boolean;
}

export interface LiveAnchorRebasePrecheck {
  readonly anchor_intact: boolean;
  readonly text_unchanged: boolean;
  readonly mapped_from: number;
  readonly mapped_to: number;
}

export interface LiveAnchorRebaseResult {
  readonly from: number;
  readonly to: number;
  readonly collapsed: boolean;
}

export interface MappedSpanResult {
  readonly valid: boolean;
  readonly start: number;
  readonly end: number;
}

export interface MountFocusPlan {
  readonly should_set_editor_view: boolean;
  readonly should_auto_focus: boolean;
}

export interface OutgoingUpsertMergePlan {
  readonly mode: string;
  readonly replace_index: number;
  readonly merged_status: string;
  readonly has_merged_error: boolean;
  readonly merged_error: string;
  readonly keep_existing_attachments: boolean;
}

export interface PasteLinkPlan {
  readonly should_link: boolean;
  readonly trimmed_url: string;
}

export interface PendingInputIdentityPlan {
  readonly kind: string;
  readonly session_id: number;
  readonly update_seq: number;
  readonly has_tx_token: boolean;
  readonly tx_token: number;
}

export interface PinnedCompletionClamp {
  readonly safe_from: number;
  readonly safe_to: number;
  readonly has_slice: boolean;
}

export interface PostHydrationUiPlan {
  readonly clear_loading: boolean;
  readonly bump_tick: boolean;
}

export interface PreAuthResetPlan {
  readonly clear_store_before_close: boolean;
  readonly close_page_store: boolean;
  readonly clear_cached_catalog: boolean;
}

export interface RemoteChangeDecoPlan {
  readonly kind: string;
  readonly from: number;
  readonly to: number;
  readonly client_id: number;
  readonly style: string;
  readonly is_agent: boolean;
}

export interface RemoteChangeExpiryPlan {
  readonly keep_indices: number[];
  readonly has_next_expiry: boolean;
  readonly next_expiry_delay_ms: number;
}

export interface Render1BootPlan {
  readonly should_check: boolean;
  readonly boot_target_id: string;
  readonly boot_key: string;
}

export interface SetBlockKindPlan {
  readonly action: string;
  readonly heading_level: number;
  readonly list_is_ordered: boolean;
}

export interface SetLinkPlan {
  readonly action: string;
  readonly trimmed_href: string;
}

export interface SharedYjsCursorDecoPlan {
  readonly valid: boolean;
  readonly needs_user_patch: boolean;
  readonly color: string;
  readonly name: string;
  readonly head: number;
  readonly has_selection: boolean;
  readonly sel_from: number;
  readonly sel_to: number;
}

export interface StagedAppendImePlan {
  readonly should_consume: boolean;
  readonly combined: string;
}

export interface SyncStartupBootPlan {
  readonly should_run: boolean;
  readonly boot_target_id: string;
}

export interface TaskShortcutPlan {
  readonly matched: boolean;
  readonly checked: boolean;
}

export interface TokenPinApplyResult {
  readonly active: boolean;
  readonly id: number;
  readonly from: number;
  readonly to: number;
  readonly expected_trigger_text: string;
  readonly item_deleted: boolean;
  readonly first_item_matches: boolean;
  readonly next_seq: number;
}

export interface TrustedEventGuardPlan {
  readonly action: string;
  readonly clear_dictation: boolean;
  readonly should_open_pending: boolean;
  readonly from_keydown: boolean;
  readonly is_composing: boolean;
}

export interface UnmountDirtyPlan {
  readonly untouched_clean: boolean;
  readonly active_ime_composing: boolean;
  readonly should_flush_dom_observer: boolean;
  readonly is_bound_or_edit: boolean;
  readonly cleared_body: boolean;
  readonly clears_caption: boolean;
  readonly has_empty_delete_on_unmount: boolean;
  readonly has_dirty_on_unmount: boolean;
}

export interface UnmountTeardownPlan {
  readonly defer_view_destroy: boolean;
  readonly stop_dom_observer: boolean;
  readonly crdt_action: string;
  readonly drain_flush: boolean;
}

export interface UploadCompletePlan {
  readonly reuse_preview_url: boolean;
  readonly should_remove_inline: boolean;
  readonly revoke_uploaded_blob: boolean;
  readonly fallback_alt: string;
}

export interface VerifyDomBatchPlan {
  readonly outcome: string;
  readonly expected_text: string;
}

export interface ViewKeyDownPlan {
  readonly is_plain_enter: boolean;
  readonly can_settle_ime_shortcut: boolean;
}

export interface WholeDocDiffBounds {
  readonly lcp: number;
  readonly lcs: number;
  readonly prev_change_end: number;
  readonly delta: number;
}

export function docPlanBulletListUpdate(same_type: boolean, prev_is_task: boolean, next_is_task: boolean, prev_nested: boolean, next_nested: boolean, prev_show_header: boolean, next_show_header: boolean, prev_fold_key: string, next_fold_key: string, collapsed: boolean): BulletListUpdatePlan;

export function docComputeCursorDocCoords(rect_width: number, rect_height: number, rect_left: number, rect_top: number, has_scroll_el: boolean, host_left: number, host_top: number, scroll_left: number, scroll_top: number, win_scroll_x: number, win_scroll_y: number): CursorMeasureResult;

export function docPlanSharedYjsCursorApply(is_change_origin: boolean, awareness_updated: boolean, doc_changed: boolean): string;

export function docPlanRemoteChangeExpiry(ages_ms: readonly number[], remote_change_ms: number): RemoteChangeExpiryPlan;

export function docPlanRemoteChangeDeco(age_ms: number, remote_change_ms: number, color: string, is_agent: boolean, client_id: number, is_node: boolean, has_from: boolean, from_pos: number, has_to: boolean, to_pos: number, doc_size: number, has_words: boolean, words_from: number, words_to: number, has_non_text_node: boolean, node_size: number): RemoteChangeDecoPlan;

export function docPlanCursorGlidePrune(anchor_client_ids: readonly number[], anchor_ages_ms: readonly number[], seen_client_ids: readonly number[], awareness_client_ids: readonly number[], max_age_ms: number): number[];

export function docIsLiveCursorActivity(activity: string, is_idle: boolean): boolean;

export function docPlanLocalCursorPublishSchedule(immediate: boolean, elapsed_ms: number, coalesce_ms: number, has_timer: boolean): CursorPublishSchedulePlan;

export function docPlanSharedYjsCursorDeco(has_color: boolean, color_is_string: boolean, raw_color: string, has_name: boolean, raw_name: string, client_id: number, has_anchor: boolean, anchor_pos: number, has_head: boolean, head_pos: number, maxsize: number): SharedYjsCursorDecoPlan;

export function docHasRemoteAwarenessChange(added: readonly number[], updated: readonly number[], removed: readonly number[], own_client_id: number): boolean;

export function docResolveTaskPreviewText(has_active: boolean, active_index: number, states_checked: readonly number[], previews: readonly string[]): string;

export function docNormalizeTaskPreview(text: string): string;

export function docPlanDeleteAdjacentInlineAtom(selection_empty: boolean, has_node: boolean, is_inline: boolean, is_atom: boolean, is_text: boolean, pos: number, node_size: number, backward: boolean): DeleteInlineAtomPlan;

export function docPlanTaskShortcut(in_list_item: boolean, already_checked: boolean, text_content: string, parent_offset: number): TaskShortcutPlan;

export function docPlanPasteLink(raw_text: string, selection_empty: boolean, in_code: boolean): PasteLinkPlan;

export function docPlanSetLink(href: string, selection_empty: boolean): SetLinkPlan;

export function docPlanSetBlockKind(target_kind: string, current_kind: string): SetBlockKindPlan;

export function docResolveBlockKind(has_list_item: boolean, item_checked_is_null: boolean, list_is_ordered: boolean, in_blockquote: boolean, parent_type_name: string, heading_level: number): string;

export function sessionCanFlushUnmountSnapshot(snapshot_md: string, baseline_md: string, remaining_att_count: number, clears_caption: boolean): boolean;

export function sessionPlanDeferCommitIme(reason: string, close_after: boolean, prev_close_after: boolean): DeferCommitImePlan;

export function sessionPlanEscapeEditing(dropped_pending: boolean, has_user_doc_change: boolean, current_md: string, baseline_md: string, persistent: boolean): string;

export function sessionCanAutoCommitPrecheck(dismissed: boolean, is_destroyed: boolean, opening_retry: boolean, same_failed_doc: boolean, write_in_flight: boolean, ime_busy: boolean, uploading_count: number, picker_open: boolean, crdt_active: boolean, has_pending_flush: boolean): boolean;

export function sessionPlanCommitFailure(mode: string, has_bound_block: boolean, append_through_doc: boolean, starts_conversation: boolean, should_close_after: boolean): CommitFailurePlan;

export function sessionPlanCommitReceipt(mode: string, is_bound_insert: boolean, has_opening: boolean, receipt_block_id: string, opening_body: string, built_body: string, starts_conversation: boolean, has_queued_close: boolean, current_md: string, is_destroyed: boolean): CommitReceiptPlan;

export function sessionCanResumeConfirmation(has_pending: boolean, same_binding: boolean, crdt_active: boolean, dismissed: boolean, is_destroyed: boolean, editable: boolean, has_focus: boolean, ime_busy: boolean, same_before_doc: boolean, doc_eq: boolean, same_landed: boolean): boolean;

export function sessionPlanBlurCommit(dismissed: boolean, is_destroyed: boolean, has_open_draft_image: boolean, inside_surface: boolean, keep_open: boolean, attachment_picker_open: boolean, uploading_count: number, persistent_edit: boolean, has_focus: boolean, restore_focus: boolean, has_user_doc_change: boolean): BlurCommitPlan;

export function sessionPlanUnmountTeardown(has_window_raf: boolean, has_crdt_session: boolean, pending_revoke_count: number, untouched_clean: boolean, has_media_el: boolean, has_user_doc_change: boolean, skip_park: boolean, has_pool: boolean, has_channel_id: boolean, has_block_id: boolean, has_token: boolean, crdt_fallback: boolean, can_park: boolean, flushed_before_destroy: boolean, has_pending_flush: boolean): UnmountTeardownPlan;

export function sessionPlanUnmountDirty(has_user_doc_change: boolean, baseline_md: string, current_md: string, is_destroyed: boolean, had_focus_since_mount: boolean, doc_child_count: number, first_child_is_textblock: boolean, first_child_content_size: number, doc_text_len: number, dom_text_len: number, attached_count: number, unsent_count: number, unplaced_existing_count: number, pending_blur_commit: boolean, has_deferred_ime: boolean, view_has_focus: boolean, guard_composing: boolean, view_composing: boolean, mode: string, has_bound_block: boolean, can_delete_empty: boolean): UnmountDirtyPlan;

export function sessionPlanAutoCommitTriggerCheck(raw: string, has_trailing_incomplete: boolean, any_completion_open: boolean): AutoCommitTriggerCheck;

export function sessionPlanCommitTransportRoute(append_at_tail: boolean, is_bound_insert: boolean, mode: string, addressed: boolean, has_crdt_session: boolean, has_append_fn: boolean, crdt_attached: boolean, crdt_fallback: boolean, session_fallback: boolean, has_on_attach_attachments: boolean, is_crdt_active: boolean, has_pending_shortcut_commands: boolean, shortcut_matches_raw: boolean): CommitTransportRoutePlan;

export function sessionShouldRecordCommandLanding(holds_commands: boolean, suppress_auto_summon: boolean, has_incomplete_commands: boolean, has_pending_shortcut_commands: boolean, landed_body: string): boolean;

export function sessionPlanCommitPrecheck(dismissed: boolean, uploading_count: number, is_destroyed: boolean, opening_commit_needs_retry: boolean, reason: string, request_close_after: boolean, persistent_edit: boolean): CommitPrecheckPlan;

export function sessionIsPositiveDecimalRef(ref_str: string): boolean;

export function sessionBuildAttachmentPlaceMap(existing_ids: readonly string[], committed_places: readonly number[], committed_ids: readonly string[], new_ids: readonly string[]): AttachmentPlaceMapResult;

export function sessionPlanEmitDraftThrottle(suppress_presence: boolean, active: boolean, immediate: boolean, selection_only: boolean, elapsed_ms: number, normal_throttle_ms: number, selection_throttle_ms: number, has_timer: boolean): EmitDraftThrottlePlan;

export function sessionPlanEarlyInputInsert(append_at_end: boolean, start_pos: number, end_pos: number, sel_from: number, sel_to: number, early_inserted_count: number, text_len: number, should_focus: boolean): EarlyInputInsertPlan;

export function sessionPlanConfirmedDraftReport(dismissed: boolean, is_destroyed: boolean, mode: string, has_bound_block: boolean, committed_once: boolean, ime_busy: boolean, has_callback: boolean, raw_md: string, staged_lead: string): ConfirmedDraftReportPlan;

export function sessionPlanStagedAppendAfterIme(pending_append: string, has_anchor: boolean, anchor_md: string, now_md: string): StagedAppendImePlan;

export function sessionCombineStagedAppend(base_md: string, append_md: string, trailing_text: string): string;

export function viewPlanCrdtFlushConfirmed(op_id: string, inline_flush_id: string, has_in_flight_flush: boolean, has_user_doc_change: boolean): CrdtFlushConfirmedPlan;

export function viewPlanCrdtClosedAction(has_access_error: boolean, persistent_edit: boolean): string;

export function viewPlanMentionMenuRoute(completion_enabled: boolean, ime_busy: boolean, sel_empty: boolean, in_code: boolean, popover_open: boolean, completion_open: boolean, may_activate: boolean): string;

export function viewPlanDetachCrdtIdle(persistent_edit: boolean, is_destroyed: boolean, has_session: boolean, has_focus: boolean, has_user_doc_change: boolean, write_in_flight: boolean, has_pool: boolean, has_channel_id: boolean, has_block_id: boolean, has_token: boolean, can_park: boolean, flushed_before_destroy: boolean, has_pending_flush: boolean): DetachCrdtPlan;

export function viewPlanInitialDraftEmit(suppress_presence: boolean, persistent_edit: boolean, auto_focus_not_false: boolean, mode: string, has_user_doc_change: boolean, current_md: string): boolean;

export function viewPlanMountFocus(auto_focus_not_false: boolean, mode: string, active_is_other_editable: boolean, persistent_edit: boolean, has_comments: boolean, has_focus_request: boolean): MountFocusPlan;

export function viewPlanDispatchSelection(is_init: boolean, is_sync: boolean, ime_busy: boolean, persistent_edit: boolean, has_focus: boolean, has_user_doc_change: boolean): DispatchSelectionPlan;

export function viewPlanBackspaceGuard(mode: string, write_in_flight: boolean, uploading_count: number, attached_count: number): boolean;

export function viewPlanLandCommandOnEnter(inline_count: number, has_deleted_command: boolean, holds_editing_command: boolean, write_in_flight: boolean, queued_shortcut_body: string, trimmed_text: string, mode: string, has_bound_block: boolean, has_edit_bound_block: boolean): LandCommandEnterPlan;

export function viewPlanKeyDown(ime_busy: boolean, key: string, shift_key: boolean, ctrl_key: boolean, alt_key: boolean, meta_key: boolean, is_trusted: boolean, event_phase_is_none: boolean): ViewKeyDownPlan;

export function viewPlanAnchoredCaretScroll(landed_top: number, anchor_viewport_top: number, current_scroll_top: number): AnchoredCaretScrollPlan;

export function viewPlanClickLink(has_download_url: boolean, is_persistent_edit: boolean, is_cross_doc_intent: boolean, has_anchor_in_dom: boolean, button: number, selection_collapsed: boolean, protocol: string): ClickLinkActionPlan;

export function viewPlanDispatchDocChange(is_remote_yjs_change: boolean, is_attachment_rewrite: boolean, is_crdt_reconcile: boolean, is_idle_refresh: boolean, is_external: boolean, is_sync: boolean, is_undo: boolean, is_task_toggle: boolean, has_user_doc_change: boolean, crdt_attached: boolean, pending_crdt_attach: boolean, crdt_fallback: boolean, crdt_synced: boolean, ime_busy: boolean, has_focus: boolean): DispatchDocChangePlan;

export function viewPlanCrdtErrorEvent(has_op_id: boolean, op_id: string, inline_flush_id: string, crdt_attached: boolean, has_user_doc_change: boolean): CrdtErrorEventPlan;

export function viewPlanCrdtFallbackEvent(was_attached: boolean, reason: string, view_has_focus: boolean, has_user_doc_change: boolean, mode: string, has_bound_block: boolean): CrdtFallbackEventPlan;

export function viewPlanCrdtExternalSyncEvent(crdt_attached: boolean, has_user_doc_change: boolean, has_local_http_commit: boolean, synced_fragment_md: string, last_confirmed_body: string, pending_crdt_attach: boolean): CrdtExternalSyncPlan;

export function viewPlanCrdtCommittedEvent(has_local_http_commit: boolean, has_received_post_commit_sync: boolean, event_body: string, prev_confirmed_body: string, has_user_doc_change: boolean, current_md: string, baseline_md: string, crdt_attached: boolean, pending_crdt_attach: boolean, baseline_pending_count: number, event_pending_count: number): CrdtCommittedEventPlan;

export function viewPlanCrdtScheduleGuard(expected_version: number, entity_version: number, synced_md: string, current_md: string, append_at_tail: boolean, has_bound_block: boolean, has_user_doc_change: boolean, fragment_len: number): CrdtScheduleGuardPlan;

export function viewCanMountCrdtFrameZero(synced: boolean, fallback: boolean, expected_version: number, entity_version: number, fragment_len: number, initial_dirty: boolean, has_initial_baseline: boolean): boolean;

export function viewPlanCrdtUserDisplayName(user_name: string, user_email: string): string;

export function viewBuildInvocationScopeKey(has_scope: boolean, sequence: number, launches: number, rejections: number, continuations: number, stops: number, controls: number, notices: number, interrupts: number, launch_status_unavailable: boolean, editable: boolean): string;

export function viewPlanVerticalNavIndex(current_index: number, count: number, is_down: boolean): number;

export function viewPlanEscapeKey(ime_busy: boolean, has_armed_delete: boolean, completion_enabled: boolean, completion_open: boolean, mention_open: boolean, mode: string, has_bound_block: boolean, has_content: boolean, has_attachments: boolean): EscapeKeyPlan;

export function viewShouldPasteTransferFiles(file_names: readonly string[], file_types: readonly string[], plain_text: string): boolean;

export function viewPlanInlineAttachmentSync(attached_ids: readonly string[], attached_is_media: readonly boolean[], inline_image_ids: readonly string[], known_uploaded_ids: readonly string[], committed_ids: readonly string[]): InlineAttachmentSyncPlan;

export function viewPlanUploadComplete(has_pending_live: boolean, has_uploaded: boolean, aborted: boolean, dismissed: boolean, kind: string, has_preview_url: boolean, preview_url: string, uploaded_url: string): UploadCompletePlan;

export function viewDefaultUploadName(file_name: string, kind: string): string;

export function tailHasPageBundleRefs(has_space_id: boolean, doc_id_count: number, rev_ref_count: number): boolean;

export function tailPlanCandidateAdmissionAction(decision: string, has_existing: boolean, existing_provisional: boolean): string;

export function tailPlanCatalogSyncAction(live_channels_len: number, has_authoritative: boolean, has_requested_space: boolean, requested_space_len: number, cached_catalog_len: number): string;

export function tailPlanEvictCachedChannel(channel_id: string, explicit_space_id: string, cached_channel_ids: readonly string[], cached_space_ids: readonly string[]): EvictCachedChannelPlan;

export function tailPlanPostHydrationUi(hydrated: boolean, selected_channel_id: string, history_channel_id: string, selected_is_provisional: boolean, selected_message_count: number): PostHydrationUiPlan;

export function tailPlanCommitHydratedGuard(has_current_held: boolean, current_held_provisional: boolean, active_user_id: string, target_user_id: string, has_current_channel: boolean, has_current_rev: boolean, current_rev: number, entry_rev: number, has_catalog_head_seq: boolean, catalog_head_seq: number, entry_tail_seq: number): CommitHydratedGuardPlan;

export function tailPlanStaleStampInvalidations(stamp_channel_ids: readonly string[], stamp_revs: readonly number[], has_resolved_channel: readonly boolean[], has_resolved_rev: readonly boolean[], resolved_revs: readonly number[]): string[];

export function tailPlanOutgoingUpsertMerge(existing_ids: readonly string[], existing_statuses: readonly string[], existing_errors: readonly string[], existing_has_attachments: readonly boolean[], incoming_id: string, incoming_status: string, incoming_error: string): OutgoingUpsertMergePlan;

export function tailFilterNewPeerOutgoingIndices(incoming_user_ids: readonly string[], incoming_client_ids: readonly string[], target_user_id: string, confirmed_ids: readonly string[], existing_ids: readonly string[]): number[];

export function tailShouldApplyPeerSnapshotMessages(local_has_rev: boolean, local_rev: number, peer_has_rev: boolean, peer_rev: number, message_count: number): boolean;

export function tailSelectSnapshotPreloadIndices(channel_ids: readonly string[], cached_ats: readonly number[], eligible: readonly boolean[], current_selected_id: string, max_count: number): number[];

export function tailComputeMaxSequence(sequences: readonly number[]): number;

export function tailPlanPreAuthReset(has_prev_store: boolean, prev_user_id: string, next_user_id: string, last_catalog_user_id: string): PreAuthResetPlan;

export function tailPlanRender1Boot(has_mobile_fixture: boolean, has_window: boolean, sync_user_id: string, selected_channel_id: string, opening_channel_id: string, resolved_opening_id: string, prev_boot_key: string, in_history_book: boolean): Render1BootPlan;

export function tailPlanSyncStartupBoot(has_mobile_fixture: boolean, has_window: boolean, view: string, sync_user_id: string, opening_channel_id: string, catalog_ids: readonly string[], resolved_opening_id: string): SyncStartupBootPlan;

export function tcbClampPinnedCompletionRange(doc_size: number, start_pos: number, end_pos: number): PinnedCompletionClamp;

export function tcbPlanNativeCommitTimer(phase: string, token_matches: boolean, has_applied: boolean, applied_seq: number, candidate_seq: number): boolean;

export function tcbPlanInputSettledConfirm(has_token: boolean, token_matches: boolean, is_trusted: boolean, is_same_dom: boolean, input_type: string, data: string, candidate_text: string): boolean;

export function tcbPlanTextInputAck(is_trusted: boolean, is_same_dom: boolean, phase: string, data: string, candidate_text: string): boolean;

export function tcbPlanPendingInputIdentity(phase: string, session_id: number, update_seq: number, has_session_tx: boolean, session_tx: number, has_env: boolean, env_default_prevented: boolean, env_tx_token: number): PendingInputIdentityPlan;

export function tcbPlanVerifyDomBatch(observed_dom_text: string, auth_text: string, has_env: boolean, default_prevented: boolean, already_applied: boolean, idempotent_skip: boolean, pre_edit_text: string, sel_start: number, sel_end: number, insert_str: string): VerifyDomBatchPlan;

export function tcbPlanKeyDownEnvelope(meta_key: boolean, ctrl_key: boolean, key: string, is_composing: boolean, phase: string): KeyDownEnvelopePlan;

export function tcbPlanBeforeInputEnvelope(phase: string, is_composing: boolean, is_trusted: boolean, input_type: string, data: string, dom_text: string, auth_text: string): BeforeInputEnvelopePlan;

export function tcbPlanImeInsertEffect(has_session_tx_token: boolean, session_tx_token: number, next_dom_tx_token: number, has_applied: boolean, applied_update_seq: number, applied_from: number, applied_to: number, ime_update_seq: number, effect_from: number, effect_to: number): ImeInsertEffectPlan;

export function tcbPlanImeStateTransition(prev_session_id: number, prev_candidate: string, next_phase: string, next_session_id: number, next_candidate: string, prev_update_seq: number, has_prev_tx_token: boolean, prev_tx_token: number, next_dom_tx_token: number): ImeTransitionPlan;

export function tcbResolveLiveAnchorRebase(mode: string, anchor_intact: boolean, mapped_from: number, mapped_to: number, prev_text: string, next_text: string, prev_from: number): LiveAnchorRebaseResult;

export function tcbPlanLiveAnchorRebasePrecheck(start_deleted: boolean, end_deleted: boolean, start_pos: number, end_pos: number, flat_mapped_from: number, flat_mapped_to: number, prev_slice: string, next_slice: string, prev_text: string, next_text: string, prev_from: number, prev_to: number): LiveAnchorRebasePrecheck;

export function tcbHasLineBreak(text: string): boolean;

export function tcbShouldTagCompositionIdentity(has_composition_meta: boolean, input_type: string, has_active_ime: boolean, is_composing: boolean): boolean;

export function tcbPlanNonInsertDictationSpan(input_type: string, has_data: boolean, data: string, pre_edit_text: string, next_text: string, flat_from: number, flat_to: number, has_dictation_span: boolean, span_start: number, span_end: number): DictationUpdatePlan;

export function tcbVerifyInsertTextGuard(pre_edit_text: string, observed_doc_text: string, data: string, flat_from: number, flat_to: number, sel_from: number, sel_to: number, doc_content_size: number, has_explicit_range: boolean, is_composing: boolean, from_keydown: boolean, has_dictation_span: boolean, dictation_span_start: number, dictation_span_end: number): InsertTextTamperPlan;

export function tcbPlanTrustedEventGuard(event_type: string, has_pending: boolean, pending_event_type: string, before_input_consumed: boolean, event_is_composing: boolean): TrustedEventGuardPlan;

export function tcbPlanBeforeInputGuard(input_type: string, prev_event_type: string, has_dictation_span: boolean): BeforeInputGuardPlan;

export function tcbPlanTokenPinApply(has_prev: boolean, prev_id: number, prev_from: number, prev_to: number, prev_expected: string, prev_deleted: boolean, prev_first_matches: boolean, meta_kind: string, meta_from: number, meta_to: number, meta_expected: string, next_seq: number, doc_changed: boolean, start_deleted: boolean, start_pos: number, end_deleted: boolean, end_pos: number, first_char_end_deleted: boolean, first_char_end_pos: number, first_char_now: string): TokenPinApplyResult;

export function tcbMatchesNativeDeletionText(pre_edit_text: string, after_doc_text: string, delete_start: number): boolean;

export function normalizeDomSpaces(text: string): string;

export function matchBoundedDictationReplacementStart(pre_edit_text: string, flat_from: number, flat_to: number, min_replace_start: number, data: string, observed: string): BoundedDictationMatch;

export function mapCaretAcrossWholeDocDiff(prev_text: string, next_text: string, pos: number): number;

export function mapSpanAcrossWholeDocDiff(prev_text: string, next_text: string, span_start: number, span_end: number, span_text: string): MappedSpanResult;

export function computeWholeDocDiffBounds(prev_text: string, next_text: string): WholeDocDiffBounds;
