// Generated from packages/core-mbt/mbt via `node scripts/verify-moonbit.mjs --write`. Do not edit by hand.
import type * as MoonBit from "./moonbit.d.ts";

export function working_presence_block_anchor_slot(has_explicit: MoonBit.Bool,
                                                   has_edit: MoonBit.Bool,
                                                   is_writing: MoonBit.Bool,
                                                   has_reply: MoonBit.Bool,
                                                   has_anchor: MoonBit.Bool,
                                                   has_work: MoonBit.Bool,
                                                   has_reply_to: MoonBit.Bool): MoonBit.Int;

export function working_presence_derived_verb(frame_state: MoonBit.Int,
                                              has_edit_id: MoonBit.Bool,
                                              has_anchor_id: MoonBit.Bool,
                                              has_reply_id: MoonBit.Bool): MoonBit.Int;

export function activity_work_diff_admits(step_diff_len: MoonBit.Int,
                                          prior_total_diff: MoonBit.Int,
                                          max_step_diff: MoonBit.Int,
                                          max_total_diff: MoonBit.Int): MoonBit.Bool;

export function activity_is_agent_context(provenance_code: MoonBit.Int): MoonBit.Bool;

export function turn_retry_terminal_action_state(prev_state: MoonBit.Int,
                                                 same_operation: MoonBit.Bool,
                                                 action_code: MoonBit.Int): MoonBit.Int;

export function turn_retry_next_attempt(next_state: MoonBit.Int,
                                        used: MoonBit.Int): MoonBit.Int;

export function turn_retry_failure_state(is_capacity: MoonBit.Bool,
                                         safe_to_continue: MoonBit.Bool,
                                         used: MoonBit.Int): MoonBit.Int;

export function turn_retry_is_active(state: MoonBit.Int): MoonBit.Bool;

export function turn_retry_delay_ms(used: MoonBit.Int): MoonBit.Int64;

export function ai_dual_pool_finalize_plan(from_trial: MoonBit.Int,
                                           from_included: MoonBit.Int,
                                           from_monthly_pack: MoonBit.Int,
                                           from_permanent_pack: MoonBit.Int,
                                           actual_credits_charged: MoonBit.Int,
                                           outcome_code: MoonBit.Int,
                                           same_utc_month: MoonBit.Bool): any;

export function ai_dual_pool_reserve_plan(is_business: MoonBit.Bool,
                                          tier_is_select: MoonBit.Bool,
                                          reserve_credits: MoonBit.Int,
                                          max_task_cap: MoonBit.Int,
                                          trial_remaining: MoonBit.Int,
                                          included_remaining: MoonBit.Int,
                                          monthly_pack_remaining: MoonBit.Int,
                                          permanent_pack_remaining: MoonBit.Int): any;

export function ai_dual_pool_snapshot(is_business: MoonBit.Bool,
                                      seats: MoonBit.Int,
                                      standard_per_seat: MoonBit.Int,
                                      select_per_seat: MoonBit.Int,
                                      stored_period_ym: MoonBit.Int,
                                      current_period_ym: MoonBit.Int,
                                      stored_standard_used: MoonBit.Int,
                                      stored_select_used: MoonBit.Int,
                                      stored_monthly_pack_balance: MoonBit.Int,
                                      stored_monthly_pack_used: MoonBit.Int,
                                      permanent_pack_balance: MoonBit.Int,
                                      stored_permanent_pack_used: MoonBit.Int,
                                      trial_limit: MoonBit.Int,
                                      trial_used: MoonBit.Int): any;

export function attention_live_frame_target_mode(has_structural_target: MoonBit.Bool,
                                                 has_working_presence_block: MoonBit.Bool,
                                                 has_attention_anchor: MoonBit.Bool,
                                                 wp_matches_work_block: MoonBit.Bool,
                                                 wp_matches_active_trigger: MoonBit.Bool,
                                                 is_writing_frame: MoonBit.Bool): MoonBit.Int;

export function attention_resolve_char_span_mode(has_input_offset: MoonBit.Bool,
                                                 same_resolved_block: MoonBit.Bool,
                                                 next_verb: MoonBit.Int): MoonBit.Int;

export function attention_is_presence_alive(is_user: MoonBit.Bool,
                                            now: MoonBit.Int64,
                                            since: MoonBit.Int64,
                                            ttl_ms: MoonBit.Int64): MoonBit.Bool;

export function attention_should_keep_channel_presence(verb: MoonBit.Int,
                                                       is_agent: MoonBit.Bool,
                                                       has_block: MoonBit.Bool): MoonBit.Bool;

export function attention_classify_locus_diff(has_prev: MoonBit.Bool,
                                              has_next: MoonBit.Bool,
                                              same_container: MoonBit.Bool): MoonBit.Int;

export function attention_leave_keeps_prev(has_prev: MoonBit.Bool,
                                           has_target_container: MoonBit.Bool,
                                           same_container: MoonBit.Bool): MoonBit.Bool;

export function attention_decide_rest(has_prev: MoonBit.Bool,
                                      has_input_container: MoonBit.Bool,
                                      same_container: MoonBit.Bool,
                                      allow_cross_container_return: MoonBit.Bool,
                                      has_resolved_actor: MoonBit.Bool,
                                      has_resolved_container: MoonBit.Bool,
                                      has_resolved_block: MoonBit.Bool): MoonBit.Int;

export function attention_decide_focus(has_prev: MoonBit.Bool,
                                       same_container: MoonBit.Bool,
                                       same_block: MoonBit.Bool,
                                       prev_verb: MoonBit.Int,
                                       prev_since: MoonBit.Int64,
                                       next_verb: MoonBit.Int,
                                       same_object: MoonBit.Bool,
                                       soft_read: MoonBit.Bool,
                                       has_resolved_block: MoonBit.Bool,
                                       has_explicit_since: MoonBit.Bool,
                                       explicit_since: MoonBit.Int64,
                                       now_ms: MoonBit.Int64): any;

export function attention_resolve_phase_since(has_explicit_since: MoonBit.Bool,
                                              explicit_since: MoonBit.Int64,
                                              has_prev: MoonBit.Bool,
                                              same_container: MoonBit.Bool,
                                              prev_verb: MoonBit.Int,
                                              next_verb: MoonBit.Int,
                                              same_object: MoonBit.Bool,
                                              prev_since: MoonBit.Int64,
                                              now_ms: MoonBit.Int64): MoonBit.Int64;

export function attention_clamp_since(raw_since: MoonBit.Int64,
                                      now_ms: MoonBit.Int64): MoonBit.Int64;

export function attention_is_busy_verb(verb: MoonBit.Int): MoonBit.Bool;

export function attention_is_active_verb(verb: MoonBit.Int): MoonBit.Bool;

export function cross_space_grant_decide(current_status: MoonBit.Int,
                                         action: MoonBit.Int,
                                         scope_matches: MoonBit.Bool,
                                         widens_channel_to_space: MoonBit.Bool): any;

export function cross_space_grant_effective_status(stored_status: MoonBit.Int,
                                                   is_expired: MoonBit.Bool): MoonBit.Int;

export function tombstone_mutation_gate(is_original_author: MoonBit.Bool,
                                        is_streaming: MoonBit.Bool,
                                        is_collaboratively_editable: MoonBit.Bool,
                                        actor_is_user: MoonBit.Bool,
                                        revisions_flag_enabled: MoonBit.Bool): any;

export function billing_prorate_seat_change(old_seats: MoonBit.Int,
                                            new_seats: MoonBit.Int,
                                            remaining_permille: MoonBit.Int,
                                            prior_included_withheld: MoonBit.Int,
                                            prior_grace_withheld: MoonBit.Int,
                                            credits_per_seat: MoonBit.Int,
                                            grace_per_seat: MoonBit.Int): any;

export function billing_effective_seat_allowance(seats: MoonBit.Int,
                                                 credits_per_seat: MoonBit.Int,
                                                 grace_per_seat: MoonBit.Int,
                                                 included_withheld: MoonBit.Int,
                                                 grace_withheld: MoonBit.Int): any;

export function block_resolve_reply_intent(has_edit: MoonBit.Bool,
                                           has_coalesced: MoonBit.Bool,
                                           has_under: MoonBit.Bool,
                                           has_after: MoonBit.Bool,
                                           has_default_under: MoonBit.Bool): MoonBit.Int;

export function block_resolve_one_level_parent(is_under: MoonBit.Bool,
                                               target_has_parent: MoonBit.Bool): any;

export function block_session_stream_abort_rollback_mode(unpersisted: MoonBit.Bool,
                                                         raw_eq_pre_stream: MoonBit.Bool,
                                                         human_edited_during_stream: MoonBit.Bool): MoonBit.Int;

export function block_session_stream_open_merge_mode(dirty: MoonBit.Bool,
                                                     unpersisted: MoonBit.Bool,
                                                     raw_eq_committed: MoonBit.Bool,
                                                     mode_is_append: MoonBit.Bool,
                                                     initial_non_empty: MoonBit.Bool): MoonBit.Int;

export function block_session_dormant_reload_action(has_persisted: MoonBit.Bool,
                                                    is_stale_version: MoonBit.Bool,
                                                    is_clean_body_drift: MoonBit.Bool): MoonBit.Int;

export function block_session_idle_settle_action(has_active_agent_stream: MoonBit.Bool,
                                                 active_clients: MoonBit.Int,
                                                 has_pending_edits: MoonBit.Bool,
                                                 has_unnotified_commit: MoonBit.Bool,
                                                 hibernate_if_idle: MoonBit.Bool): MoonBit.Int;

export function block_session_alarm_action(has_active_agent_stream: MoonBit.Bool,
                                           active_clients: MoonBit.Int,
                                           has_pending_edits: MoonBit.Bool,
                                           defer_empty: MoonBit.Bool,
                                           has_unnotified_commit: MoonBit.Bool,
                                           has_incomplete_decl: MoonBit.Bool): MoonBit.Int;

export function block_session_disconnect_plan(remaining_clients: MoonBit.Int,
                                              dirty: MoonBit.Bool,
                                              tombstoned: MoonBit.Bool,
                                              has_active_agent_stream: MoonBit.Bool): MoonBit.Int;

export function block_session_crdt_reconnect_action(has_synced_once: MoonBit.Bool,
                                                    has_server_epoch: MoonBit.Bool,
                                                    epoch_matches: MoonBit.Bool): MoonBit.Int;

export function block_session_pg_merge_mode(base_eq_current: MoonBit.Bool,
                                            incoming_eq_current: MoonBit.Bool,
                                            same_last_writer: MoonBit.Bool): MoonBit.Int;

export function block_session_external_submit_prefer(dirty: MoonBit.Bool,
                                                     local_eq_committed: MoonBit.Bool): MoonBit.Int;

export function block_session_write_route(has_live_editors: MoonBit.Bool,
                                          skip_yjs_sync: MoonBit.Bool,
                                          is_tombstone: MoonBit.Bool,
                                          has_expected_version: MoonBit.Bool): MoonBit.Int;

export function block_session_disconnect_action(remaining_clients: MoonBit.Int,
                                                dirty: MoonBit.Bool,
                                                tombstoned: MoonBit.Bool): MoonBit.Int;

export function block_session_external_edit_plan(session_active: MoonBit.Bool,
                                                 incoming_version: MoonBit.Int64,
                                                 current_version: MoonBit.Int64,
                                                 dirty: MoonBit.Bool,
                                                 local_eq_committed: MoonBit.Bool,
                                                 local_eq_incoming: MoonBit.Bool): MoonBit.Int;

export function block_session_post_commit_reconcile_action(persisted_eq_body: MoonBit.Bool,
                                                           epoch_unchanged: MoonBit.Bool,
                                                           latest_eq_body: MoonBit.Bool,
                                                           latest_eq_persisted: MoonBit.Bool): MoonBit.Int;

export function block_session_post_commit_dirty(persisted_eq_body: MoonBit.Bool,
                                                reconciled_eq_persisted: MoonBit.Bool,
                                                epoch_unchanged: MoonBit.Bool,
                                                prior_dirty: MoonBit.Bool): MoonBit.Bool;

export function block_session_flush_action(body_eq_committed: MoonBit.Bool,
                                           unnotified_commit: MoonBit.Bool,
                                           has_selections: MoonBit.Bool,
                                           has_editor: MoonBit.Bool,
                                           body_blank: MoonBit.Bool,
                                           epoch_unchanged: MoonBit.Bool,
                                           allow_tombstone_empty: MoonBit.Bool,
                                           defer_empty_while_editing: MoonBit.Bool): MoonBit.Int;

export function block_session_should_refill_after_wait(dirty: MoonBit.Bool,
                                                       unnotified_commit: MoonBit.Bool,
                                                       has_selections: MoonBit.Bool): MoonBit.Bool;

export function block_stream_do_op_plan(has_active_stream: MoonBit.Bool,
                                        same_owner: MoonBit.Bool,
                                        op_kind: MoonBit.Int,
                                        seq_is_newer: MoonBit.Bool): MoonBit.Int;

export function block_stream_commit_version(current_entity: MoonBit.Int64,
                                            committed_entity: MoonBit.Int64): MoonBit.Int64;

export function block_stream_next_live_rev(current_live_rev: MoonBit.Int64): MoonBit.Int64;

export function block_stream_merge_action(has_local: MoonBit.Bool,
                                          version_cmp: MoonBit.Int,
                                          same_entity: MoonBit.Bool,
                                          incoming_is_delta: MoonBit.Bool,
                                          base_matches_local: MoonBit.Bool): MoonBit.Int;

export function block_stream_version_cmp(a_entity: MoonBit.Int64,
                                         a_live: MoonBit.Int64,
                                         b_entity: MoonBit.Int64,
                                         b_live: MoonBit.Int64): MoonBit.Int;

export function cache_evict_count(current_size: MoonBit.Int,
                                  max_entries: MoonBit.Int): MoonBit.Int;

export function cache_entry_alive(expires_at_ms: MoonBit.Int64,
                                  now_ms: MoonBit.Int64): MoonBit.Bool;

export function warmup_dispatch_count(eligible_count: MoonBit.Int,
                                      in_flight: MoonBit.Int,
                                      max_concurrency: MoonBit.Int,
                                      max_channels: MoonBit.Int): MoonBit.Int;

export function page_cache_admitted(owner_match: MoonBit.Bool,
                                    space_match: MoonBit.Bool,
                                    page_match: MoonBit.Bool,
                                    has_known_server_rev: MoonBit.Bool,
                                    cached_rev: MoonBit.Int,
                                    server_rev: MoonBit.Int): MoonBit.Bool;

export function space_catalog_cache_admitted(owner_match: MoonBit.Bool,
                                             space_match: MoonBit.Bool,
                                             channel_count: MoonBit.Int): MoonBit.Bool;

export function decide_channel_switch_read(force_refresh: MoonBit.Bool,
                                           has_manifest_gap: MoonBit.Bool,
                                           focus_answered: MoonBit.Bool,
                                           has_preload: MoonBit.Bool,
                                           has_painted_window: MoonBit.Bool,
                                           socket_will_serve: MoonBit.Bool): MoonBit.Int;

export function channel_about_write_supersedes(incoming_seq: MoonBit.Int,
                                               incoming_has_rev: MoonBit.Bool,
                                               incoming_rev: MoonBit.Int,
                                               existing_has_seq: MoonBit.Bool,
                                               existing_seq: MoonBit.Int,
                                               existing_has_rev: MoonBit.Bool,
                                               existing_rev: MoonBit.Int): MoonBit.Bool;

export function channel_about_watermark_staleness(has_summary: MoonBit.Bool,
                                                  has_source: MoonBit.Bool,
                                                  current_sequence: MoonBit.Int,
                                                  through_sequence: MoonBit.Int,
                                                  has_current_rev: MoonBit.Bool,
                                                  current_rev: MoonBit.Int,
                                                  has_through_rev: MoonBit.Bool,
                                                  through_rev: MoonBit.Int): any;

export function channel_about_name_decision(auto_name: MoonBit.Bool,
                                            auto_name_settled: MoonBit.Bool,
                                            force_name: MoonBit.Bool,
                                            through_sequence: MoonBit.Int): any;

export function channel_about_coalesce_schedule(now_ms: MoonBit.Int64,
                                                delay_ms: MoonBit.Int64,
                                                has_existing_dirty: MoonBit.Bool,
                                                existing_dirty_since_ms: MoonBit.Int64,
                                                max_wait_ms: MoonBit.Int64): any;

export function channel_about_trigger_delay_ms(event_kind: MoonBit.Int): MoonBit.Int64;

export function channel_doc_merge_span_bounds(total_chars: MoonBit.Int,
                                              span_start: MoonBit.Int,
                                              span_end: MoonBit.Int,
                                              patch_start: MoonBit.Int,
                                              patch_end: MoonBit.Int,
                                              rep_len: MoonBit.Int,
                                              has_prev_chunk: MoonBit.Bool,
                                              has_next_chunk: MoonBit.Bool): any;

export function channel_doc_window_token_matches(actual_rev: MoonBit.Int,
                                                 expected_rev: MoonBit.Int,
                                                 actual_total_chars: MoonBit.Int,
                                                 expected_total_chars: MoonBit.Int,
                                                 first_block_matches: MoonBit.Bool,
                                                 last_block_matches: MoonBit.Bool): MoonBit.Int;

export function channel_doc_directed_range(total_chars: MoonBit.Int,
                                           raw_anchor: MoonBit.Int,
                                           raw_focus: MoonBit.Int): any;

export function channel_doc_patch_chunk_slice(chunk_start: MoonBit.Int,
                                              chunk_len: MoonBit.Int,
                                              patch_start: MoonBit.Int,
                                              patch_end: MoonBit.Int): any;

export function channel_doc_local_offset(doc_offset: MoonBit.Int,
                                         chunk_start: MoonBit.Int,
                                         chunk_len: MoonBit.Int): MoonBit.Int;

export function channel_doc_clamp_char_span(body_len: MoonBit.Int,
                                            raw_start: MoonBit.Int,
                                            raw_end: MoonBit.Int): any;

export function channel_edit_code_block_collapsed(line_count: MoonBit.Int,
                                                  threshold: MoonBit.Int,
                                                  has_trace: MoonBit.Bool,
                                                  user_expanded: MoonBit.Bool,
                                                  caret_inside: MoonBit.Bool): MoonBit.Bool;

export function css_utilities_beat_base_prosemirror(pm_spec: MoonBit.Int,
                                                    pm_order: MoonBit.Int,
                                                    util_spec: MoonBit.Int,
                                                    util_order: MoonBit.Int): MoonBit.Bool;

export function css_edit_override_beats_prosemirror(pm_spec: MoonBit.Int,
                                                    pm_order: MoonBit.Int,
                                                    override_spec: MoonBit.Int,
                                                    override_order: MoonBit.Int): MoonBit.Bool;

export function channel_edit_seed_plan(is_writing_new: MoonBit.Bool,
                                       is_stream_active: MoonBit.Bool,
                                       is_smooth_draining: MoonBit.Bool,
                                       has_persisted_overlay: MoonBit.Bool,
                                       has_remote_draft: MoonBit.Bool,
                                       seed_differs_from_history: MoonBit.Bool): MoonBit.Int;

export function channel_edit_inline_code_ref_promoted(is_lone_ref: MoonBit.Bool,
                                                      is_request_ref: MoonBit.Bool,
                                                      caret_inside: MoonBit.Bool): MoonBit.Bool;

export function channel_edit_media_parity_delta(is_attachment_ref: MoonBit.Bool,
                                                is_video: MoonBit.Bool,
                                                has_url: MoonBit.Bool,
                                                load_failed: MoonBit.Bool): MoonBit.Int;

export function channel_edit_media_surface_state(editing: MoonBit.Bool,
                                                 is_attachment_ref: MoonBit.Bool,
                                                 is_video: MoonBit.Bool,
                                                 has_url: MoonBit.Bool,
                                                 load_failed: MoonBit.Bool): MoonBit.Int;

export function channel_edit_media_frame_mode(editing: MoonBit.Bool,
                                              is_attachment_ref: MoonBit.Bool,
                                              is_video: MoonBit.Bool): MoonBit.Int;

export function channel_edit_image_layout_mode(is_attachment_ref: MoonBit.Bool): MoonBit.Int;

export function channel_edit_focus_prevent_scroll(is_edit_mode: MoonBit.Bool,
                                                  has_pointer_coords: MoonBit.Bool): MoonBit.Bool;

export function channel_edit_tail_height_delta(channel_eligible: MoonBit.Bool,
                                               has_tail_draft_state: MoonBit.Bool,
                                               has_persisted_draft: MoonBit.Bool,
                                               empty_desktop_tail: MoonBit.Bool,
                                               inline_insert_active: MoonBit.Bool,
                                               tail_height: MoonBit.Int): MoonBit.Int;

export function channel_edit_tail_slot_open(channel_eligible: MoonBit.Bool,
                                            has_tail_draft_state: MoonBit.Bool,
                                            has_persisted_draft: MoonBit.Bool,
                                            empty_desktop_tail: MoonBit.Bool,
                                            inline_edit_active: MoonBit.Bool,
                                            inline_insert_active: MoonBit.Bool): MoonBit.Bool;

export function channel_edit_row_chrome_delta(has_card_body: MoonBit.Bool,
                                              e0: MoonBit.Bool,
                                              h0: MoonBit.Int,
                                              e1: MoonBit.Bool,
                                              h1: MoonBit.Int,
                                              e2: MoonBit.Bool,
                                              h2: MoonBit.Int,
                                              e3: MoonBit.Bool,
                                              h3: MoonBit.Int,
                                              e4: MoonBit.Bool,
                                              h4: MoonBit.Int,
                                              e5: MoonBit.Bool,
                                              h5: MoonBit.Int): MoonBit.Int;

export function channel_edit_row_slot_visible(slot_kind: MoonBit.Int,
                                              editing: MoonBit.Bool,
                                              has_card_body: MoonBit.Bool,
                                              slot_eligible: MoonBit.Bool): MoonBit.Bool;

export function channel_edit_stream_surface_mode(edit_requested: MoonBit.Bool,
                                                 editor_chunk_ready: MoonBit.Bool,
                                                 is_writing_new: MoonBit.Bool,
                                                 is_stream_active: MoonBit.Bool,
                                                 is_smooth_draining: MoonBit.Bool,
                                                 was_already_editing: MoonBit.Bool): MoonBit.Int;

export function opening_viewport_measure_needed(can_fill_older: MoonBit.Bool,
                                                has_measured_px: MoonBit.Bool,
                                                guaranteed_filled: MoonBit.Bool): MoonBit.Bool;

export function opening_shared_read_continue(lane_aborted: MoonBit.Bool,
                                             continue_lane: MoonBit.Bool,
                                             active_readers: MoonBit.Int): MoonBit.Int;

export function opening_bundle_doc_budget(edited_docs: MoonBit.Int,
                                          embed_docs: MoonBit.Int,
                                          inline_req_docs: MoonBit.Int,
                                          max_docs: MoonBit.Int): any;

export function opening_context_readiness(has_memory: MoonBit.Bool,
                                          edits_state: MoonBit.Int,
                                          missing_docs: MoonBit.Int,
                                          fetching_docs: MoonBit.Int,
                                          missing_revs: MoonBit.Int,
                                          fetching_revs: MoonBit.Int): MoonBit.Int;

export function pin_opening_required_version(same_visit: MoonBit.Bool,
                                             already_revealed: MoonBit.Bool,
                                             pinned_head: MoonBit.Int64,
                                             pinned_revision: MoonBit.Int64,
                                             live_head: MoonBit.Int64,
                                             live_revision: MoonBit.Int64): any;

export function decide_channel_frame(required_head: MoonBit.Int64,
                                     required_revision: MoonBit.Int64,
                                     has_history: MoonBit.Bool,
                                     head: MoonBit.Int64,
                                     revision: MoonBit.Int64,
                                     dependencies: MoonBit.Int,
                                     same_opening: MoonBit.Bool,
                                     viewport_ready: MoonBit.Bool,
                                     layout_pending: MoonBit.Bool,
                                     already_revealed: MoonBit.Bool): MoonBit.Int;

export function channel_frame_dependency_step(previous: MoonBit.Int,
                                              covered: MoonBit.Bool,
                                              required: MoonBit.Int64,
                                              received: MoonBit.Int64): MoonBit.Int;

export function load_verify_batch_row_cap(page_count: MoonBit.Int,
                                          max_blocks_per_page: MoonBit.Int,
                                          per_page_limit: MoonBit.Int,
                                          has_shared_row_cap: MoonBit.Bool,
                                          shared_row_cap: MoonBit.Int): MoonBit.Bool;

export function load_decide_quantile_budget(dag_lower_us: MoonBit.Int64,
                                            dag_upper_us: MoonBit.Int64,
                                            dag_viol_bps: MoonBit.Int,
                                            missing_sample_bps: MoonBit.Int,
                                            observed_total_us: MoonBit.Int64,
                                            modeled_total_us: MoonBit.Int64,
                                            target_us: MoonBit.Int64,
                                            max_viol_bps: MoonBit.Int): any;

export function load_compose_asymmetric_race(a_lower_us: MoonBit.Int64,
                                             a_upper_us: MoonBit.Int64,
                                             a_viol_bps: MoonBit.Int,
                                             f_lower_us: MoonBit.Int64,
                                             f_upper_us: MoonBit.Int64,
                                             f_viol_bps: MoonBit.Int,
                                             b_lower_us: MoonBit.Int64,
                                             b_upper_us: MoonBit.Int64,
                                             b_viol_bps: MoonBit.Int,
                                             preserves_complete_branch: MoonBit.Bool,
                                             max_viol_bps: MoonBit.Int): any;

export function load_compose_parallel_race(a_lower_us: MoonBit.Int64,
                                           a_upper_us: MoonBit.Int64,
                                           a_viol_bps: MoonBit.Int,
                                           b_lower_us: MoonBit.Int64,
                                           b_upper_us: MoonBit.Int64,
                                           b_viol_bps: MoonBit.Int,
                                           max_viol_bps: MoonBit.Int): any;

export function load_compose_parallel_all(a_lower_us: MoonBit.Int64,
                                          a_upper_us: MoonBit.Int64,
                                          a_viol_bps: MoonBit.Int,
                                          b_lower_us: MoonBit.Int64,
                                          b_upper_us: MoonBit.Int64,
                                          b_viol_bps: MoonBit.Int): any;

export function load_compose_serial(a_lower_us: MoonBit.Int64,
                                    a_upper_us: MoonBit.Int64,
                                    a_viol_bps: MoonBit.Int,
                                    b_lower_us: MoonBit.Int64,
                                    b_upper_us: MoonBit.Int64,
                                    b_viol_bps: MoonBit.Int): any;

export function load_stage_vsync_paint_bound(pre_paint_lower_us: MoonBit.Int64,
                                             pre_paint_upper_us: MoonBit.Int64,
                                             pre_paint_viol_bps: MoonBit.Int,
                                             vsync_period_us: MoonBit.Int64,
                                             paint_lower_us: MoonBit.Int64,
                                             paint_upper_us: MoonBit.Int64,
                                             paint_viol_bps: MoonBit.Int,
                                             max_viol_bps: MoonBit.Int): any;

export function load_stage_frame0_row_mount_bound(base_lower_us: MoonBit.Int64,
                                                  base_upper_us: MoonBit.Int64,
                                                  opening_rows: MoonBit.Int64,
                                                  passive_live_editor_row_us: MoonBit.Int64,
                                                  cold_markdown_row_us: MoonBit.Int64,
                                                  defers_passive_live_editor: MoonBit.Bool,
                                                  prewarmed_resting_ast: MoonBit.Bool,
                                                  base_viol_bps: MoonBit.Int): any;

export function load_stage_frame0_commit_bound(single_pass_lower_us: MoonBit.Int64,
                                               single_pass_upper_us: MoonBit.Int64,
                                               commit_passes: MoonBit.Int,
                                               unpooled_portal_row_us: MoonBit.Int64,
                                               opening_rows: MoonBit.Int64,
                                               sync_teardown_us: MoonBit.Int64,
                                               deferred_preempt_us: MoonBit.Int64,
                                               single_pass_viol_bps: MoonBit.Int): any;

export function load_stage_linear_bound(min_fixed_us: MoonBit.Int64,
                                        base_upper_us: MoonBit.Int64,
                                        queue_wait_us: MoonBit.Int64,
                                        per_item_us: MoonBit.Int64,
                                        item_count: MoonBit.Int64,
                                        per_kib_us: MoonBit.Int64,
                                        wire_kib: MoonBit.Int64,
                                        tail_viol_bps: MoonBit.Int): any;

export function compat_admit_client(identity_valid: MoonBit.Bool,
                                    protocol_matches: MoonBit.Bool,
                                    version_cmp_valid: MoonBit.Bool,
                                    version_cmp: MoonBit.Int): MoonBit.Int;

export function compat_compare_prerelease_presence(a_has_pre: MoonBit.Bool,
                                                   b_has_pre: MoonBit.Bool): MoonBit.Int;

export function compat_compare_core(a_maj: MoonBit.Int64,
                                    a_min: MoonBit.Int64,
                                    a_pat: MoonBit.Int64,
                                    b_maj: MoonBit.Int64,
                                    b_min: MoonBit.Int64,
                                    b_pat: MoonBit.Int64): MoonBit.Int;

export function collaborator_birthplace_target_match(has_exact_ordinal: MoonBit.Bool,
                                                     has_unbound_selection: MoonBit.Bool,
                                                     has_unique_unbound_agent: MoonBit.Bool): MoonBit.Int;

export function collaborator_birthplace_stop_outcome(target_found: MoonBit.Bool,
                                                     is_collaborator_fence: MoonBit.Bool,
                                                     has_remaining_declarations: MoonBit.Bool): MoonBit.Int;

export function collaborator_birthplace_edit_dispatch(is_human_author: MoonBit.Bool,
                                                      is_live_born_instance: MoonBit.Bool,
                                                      summon_removed: MoonBit.Bool,
                                                      identity_changed: MoonBit.Bool,
                                                      config_changed: MoonBit.Bool,
                                                      is_newly_added_summon: MoonBit.Bool): any;

export function collaborator_birthplace_sync_plan(origin: MoonBit.Int,
                                                  action_kind: MoonBit.Int,
                                                  action_succeeded: MoonBit.Bool,
                                                  has_birthplace: MoonBit.Bool): any;

export function connector_edit_should_replay(had_prev_connector: MoonBit.Bool,
                                             has_next_connector: MoonBit.Bool): MoonBit.Bool;

export function collaborator_inline_should_reconcile(is_human_author: MoonBit.Bool,
                                                     has_prev_blocks: MoonBit.Bool,
                                                     has_next_blocks: MoonBit.Bool,
                                                     blocks_equal: MoonBit.Bool): MoonBit.Bool;

export function collaborator_slot_transition(in_prev_scope: MoonBit.Bool,
                                             in_next_scope: MoonBit.Bool,
                                             has_ordinal: MoonBit.Bool,
                                             identity_changed: MoonBit.Bool,
                                             config_changed: MoonBit.Bool): MoonBit.Int;

export function comment_anchor_transform_edit(anchor_start: MoonBit.Int,
                                              anchor_end: MoonBit.Int,
                                              edit_start: MoonBit.Int,
                                              del_len: MoonBit.Int,
                                              ins_len: MoonBit.Int,
                                              old_len: MoonBit.Int): any;

export function comment_crystallize_transition(current_status: MoonBit.Int,
                                               caller_is_agent: MoonBit.Bool,
                                               mode: MoonBit.Int,
                                               has_peer_resolver: MoonBit.Bool,
                                               target_is_auto_or_unaddressed: MoonBit.Bool,
                                               has_target_channel: MoonBit.Bool): any;

export function comment_thread_visible_window(total_entries: MoonBit.Int,
                                              max_collapsed: MoonBit.Int,
                                              expanded: MoonBit.Bool): any;

export function comment_visual_line_compare(ref_top: MoonBit.Int,
                                            ref_bottom: MoonBit.Int,
                                            cand_top: MoonBit.Int,
                                            cand_bottom: MoonBit.Int,
                                            edge_tolerance: MoonBit.Int): MoonBit.Int;

export function comment_host_ownership_step(best_tier: MoonBit.Int,
                                            best_index: MoonBit.Int,
                                            cand_has_highlight: MoonBit.Bool,
                                            cand_has_raw_overlap: MoonBit.Bool,
                                            cand_index: MoonBit.Int): any;

export function comment_visual_line_slot_pos(can_split_block: MoonBit.Bool,
                                             anchor_end_pos: MoonBit.Int,
                                             line_end_pos: MoonBit.Int,
                                             block_end_pos: MoonBit.Int,
                                             block_after_pos: MoonBit.Int): any;

export function comment_inline_anchor_alignment(has_anchor: MoonBit.Bool,
                                                anchor_left: MoonBit.Int,
                                                anchor_right: MoonBit.Int,
                                                container_width: MoonBit.Int,
                                                card_width: MoonBit.Int,
                                                pointer_inset: MoonBit.Int): any;

export function comment_reply_placement_decision(root_has_parent: MoonBit.Bool,
                                                 confirmed_reply_count: MoonBit.Int): any;

export function comment_reply_order_cmp(a_has_seq: MoonBit.Bool,
                                        a_seq: MoonBit.Int64,
                                        a_has_time: MoonBit.Bool,
                                        a_time_ms: MoonBit.Int64,
                                        b_has_seq: MoonBit.Bool,
                                        b_seq: MoonBit.Int64,
                                        b_has_time: MoonBit.Bool,
                                        b_time_ms: MoonBit.Int64,
                                        id_cmp: MoonBit.Int): MoonBit.Int;

export function comment_mount_key_source(has_client_id: MoonBit.Bool,
                                         has_item_id: MoonBit.Bool,
                                         has_server_message_id: MoonBit.Bool): MoonBit.Int;

export function comment_composer_handoff_decision(has_active_composer: MoonBit.Bool,
                                                  composer_matches_row: MoonBit.Bool,
                                                  has_pending_client_id: MoonBit.Bool,
                                                  optimistic_thread_present: MoonBit.Bool,
                                                  can_edit: MoonBit.Bool,
                                                  can_reply: MoonBit.Bool,
                                                  has_server_message_id: MoonBit.Bool): any;

export function comment_timeline_hosting_decision(is_recalled: MoonBit.Bool,
                                                  has_stable_id: MoonBit.Bool,
                                                  has_server_message_id: MoonBit.Bool,
                                                  is_comment_root: MoonBit.Bool,
                                                  is_resolved: MoonBit.Bool,
                                                  has_target_anchor: MoonBit.Bool,
                                                  is_hosted_reply: MoonBit.Bool): any;

export function comment_block_slot_decision(anchor_raw_start: MoonBit.Int,
                                            anchor_raw_end: MoonBit.Int,
                                            block_has_highlighted_span: MoonBit.Bool,
                                            block_has_pos: MoonBit.Bool,
                                            block_raw_start: MoonBit.Int,
                                            block_raw_end: MoonBit.Int): any;

export function comment_inline_code_raw_span(elem_raw_start: MoonBit.Int,
                                             elem_raw_end: MoonBit.Int,
                                             delimiter_len: MoonBit.Int): any;

export function resolve_comment_anchor_span(passage_match_count: MoonBit.Int,
                                            fallback_match_count: MoonBit.Int,
                                            raw_occurrence: MoonBit.Int): any;

export function selection_bar_vertical_placement(selection_top_viewport: MoonBit.Int,
                                                 selection_top_local: MoonBit.Int,
                                                 selection_bottom_local: MoonBit.Int,
                                                 clearance_px: MoonBit.Int,
                                                 gap_px: MoonBit.Int): any;

export function read_selection_trigger_decision(enabled: MoonBit.Bool,
                                                in_excluded_node: MoonBit.Bool,
                                                same_host: MoonBit.Bool,
                                                quote_len: MoonBit.Int,
                                                has_rect: MoonBit.Bool,
                                                has_passage_attrs: MoonBit.Bool,
                                                raw_passage_start: MoonBit.Int,
                                                raw_passage_end: MoonBit.Int): any;

export function selection_toolbar_capabilities(has_non_empty_selection: MoonBit.Bool,
                                               has_focus: MoonBit.Bool,
                                               is_composing: MoonBit.Bool,
                                               has_active_draft: MoonBit.Bool,
                                               code_context: MoonBit.Int,
                                               can_edit: MoonBit.Bool,
                                               can_comment: MoonBit.Bool,
                                               quote_len: MoonBit.Int): any;

export function page_comment_transition(current_status: MoonBit.Int,
                                        action: MoonBit.Int,
                                        can_edit: MoonBit.Bool,
                                        has_ai_target: MoonBit.Bool,
                                        already_promoted: MoonBit.Bool): any;

export function comment_slot_placement_decision(has_inline_range: MoonBit.Bool,
                                                from_pos: MoonBit.Int,
                                                to_pos: MoonBit.Int,
                                                in_textblock: MoonBit.Bool,
                                                textblock_after: MoonBit.Int,
                                                doc_end: MoonBit.Int): any;

export function comment_pick_nearest_occurrence(target_start: MoonBit.Int,
                                                best_start: MoonBit.Int,
                                                candidate_start: MoonBit.Int): MoonBit.Bool;

export function comment_ast_run_map_range(raw_start: MoonBit.Int64,
                                          raw_end: MoonBit.Int64,
                                          run_raw_start: MoonBit.Int64,
                                          run_raw_end: MoonBit.Int64,
                                          run_rendered_start: MoonBit.Int64,
                                          run_rendered_end: MoonBit.Int64): any;

export function cursor_fallback_block_choice(has_last_authored: MoonBit.Bool,
                                             last_authored_idx: MoonBit.Int,
                                             has_active_msg: MoonBit.Bool,
                                             active_msg_idx: MoonBit.Int,
                                             has_last_host: MoonBit.Bool): MoonBit.Int;

export function cursor_agent_placement_slot(is_online: MoonBit.Bool,
                                            is_active: MoonBit.Bool,
                                            has_target_page: MoonBit.Bool,
                                            has_comment_host: MoonBit.Bool,
                                            has_resolved_host_block: MoonBit.Bool,
                                            is_unloaded_older_block: MoonBit.Bool,
                                            has_last_host_block: MoonBit.Bool): MoonBit.Int;

export function cursor_row_flag_limit(avail_width: MoonBit.Int,
                                      count: MoonBit.Int,
                                      gap: MoonBit.Int): MoonBit.Int;

export function cursor_intersect_span(outer_left: MoonBit.Int,
                                      outer_right: MoonBit.Int,
                                      inner_left: MoonBit.Int,
                                      inner_right: MoonBit.Int,
                                      inset: MoonBit.Int): any;

export function cursor_clamp_anchor_x(desired: MoonBit.Int,
                                      width: MoonBit.Int,
                                      avail_width: MoonBit.Int): MoonBit.Int;

export function cursor_ink_span_bounds(cur_len: MoonBit.Int,
                                       prefix: MoonBit.Int,
                                       suffix: MoonBit.Int): any;

export function cursor_viewport_bucket(top: MoonBit.Int,
                                       bottom: MoonBit.Int,
                                       vp_top: MoonBit.Int,
                                       vp_bottom: MoonBit.Int): MoonBit.Int;

export function cursor_offscreen_priority(waiting_on_viewer: MoonBit.Bool,
                                          verb: MoonBit.Int,
                                          active: MoonBit.Bool): MoonBit.Int;

export function cursor_is_offscreen_notable(verb: MoonBit.Int): MoonBit.Bool;

export function reborn_reuse_session_key(is_deleted: MoonBit.Bool,
                                         has_prior_session_key: MoonBit.Bool,
                                         continuity_compatible: MoonBit.Bool): MoonBit.Bool;

export function instance_deletion_fence(is_deleted: MoonBit.Bool,
                                        has_stop_failure: MoonBit.Bool): any;

export function daemon_spawn_outcome(spawn_ok: MoonBit.Bool,
                                     recoverable_failure: MoonBit.Bool,
                                     run_stopping: MoonBit.Bool,
                                     run_terminal: MoonBit.Bool): any;

export function default_model_backfill_source(has_explicit_tag: MoonBit.Bool,
                                              use_runtime_default: MoonBit.Bool,
                                              has_written_model: MoonBit.Bool,
                                              supports_native_model: MoonBit.Bool,
                                              has_authoritative_default: MoonBit.Bool,
                                              catalog_len: MoonBit.Int,
                                              has_param_model: MoonBit.Bool): MoonBit.Int;

export function default_model_catalog_index(explicit_default_idx: MoonBit.Int,
                                            param_model_idx: MoonBit.Int,
                                            catalog_len: MoonBit.Int,
                                            allow_param_fallback: MoonBit.Bool): MoonBit.Int;

export function desktop_updater_event_step(event: MoonBit.Int,
                                           manual_check: MoonBit.Bool,
                                           manual_download: MoonBit.Bool,
                                           current_status: MoonBit.Int): any;

export function desktop_updater_check_admission(checks_enabled: MoonBit.Bool,
                                                current_status: MoonBit.Int,
                                                checking_in_flight: MoonBit.Bool,
                                                manual_check: MoonBit.Bool): any;

export function desktop_updater_init_step(init_phase: MoonBit.Int,
                                          event: MoonBit.Int,
                                          checks_enabled: MoonBit.Bool,
                                          is_quitting: MoonBit.Bool,
                                          current_status: MoonBit.Int): any;

export function workspace_launch_target_allowed(is_xmatrix_owned_dir: MoonBit.Bool): MoonBit.Bool;

export function page_publish_gate_status(is_admin_or_owner: MoonBit.Bool,
                                         page_exists: MoonBit.Bool,
                                         requested_publish: MoonBit.Bool,
                                         open_to_every_member: MoonBit.Bool): MoonBit.Int;

export function setup_intent_phase_code(has_machine: MoonBit.Bool,
                                        daemon_found: MoonBit.Bool,
                                        has_terminal: MoonBit.Bool,
                                        terminal_approved: MoonBit.Bool): MoonBit.Int;

export function setup_intent_attach_status(intent_exists: MoonBit.Bool,
                                           has_pending_terminal: MoonBit.Bool): MoonBit.Int;

export function device_approve_gate_status(session_exists: MoonBit.Bool,
                                           expired: MoonBit.Bool,
                                           code_matches: MoonBit.Bool,
                                           owner_matches: MoonBit.Bool,
                                           other_user_approved: MoonBit.Bool): MoonBit.Int;

export function device_waiting_request_status(session_exists: MoonBit.Bool,
                                              expired: MoonBit.Bool,
                                              code_matches: MoonBit.Bool,
                                              is_pending: MoonBit.Bool): MoonBit.Int;

export function document_flush_plan(stale: MoonBit.Bool,
                                    covered_edit: MoonBit.Bool,
                                    edit_only: MoonBit.Bool,
                                    append_only: MoonBit.Bool,
                                    edits: MoonBit.Bool,
                                    tail: MoonBit.Bool,
                                    same_tail: MoonBit.Bool): MoonBit.Int;

export function resolve_mention_address_policy(is_operational: MoonBit.Bool,
                                               has_ordinal: MoonBit.Bool,
                                               exact_instance_exists: MoonBit.Bool,
                                               same_name_count: MoonBit.Int,
                                               has_message_scoped_target: MoonBit.Bool,
                                               is_bare_capability: MoonBit.Bool): any;

export function decide_targeted_delivery_outcome(receipt_verified: MoonBit.Bool,
                                                 live_confirmed: MoonBit.Bool,
                                                 resting_attempted: MoonBit.Bool,
                                                 resting_woken: MoonBit.Bool,
                                                 allow_fresh_fallback: MoonBit.Bool): any;

export function plan_document_work_delivery(surface: MoonBit.Int,
                                            actor_kind: MoonBit.Int,
                                            is_crystallize: MoonBit.Bool,
                                            is_lifecycle_control: MoonBit.Bool,
                                            has_broadcast: MoonBit.Bool,
                                            has_exact_target: MoonBit.Bool,
                                            has_new_summon: MoonBit.Bool,
                                            has_explicit_source_flows: MoonBit.Bool,
                                            is_source_flow: MoonBit.Bool,
                                            cross_source_restricted: MoonBit.Bool): any;

export function draft_normalize_write_target_mode(has_reply_target: MoonBit.Bool,
                                                  mode_code: MoonBit.Int): MoonBit.Int;

export function draft_should_clear_reply_on_recall(has_reply_target: MoonBit.Bool,
                                                   same_message_id: MoonBit.Bool): MoonBit.Bool;

export function draft_plan_send_split(draft_len: MoonBit.Int,
                                      cursor: MoonBit.Int,
                                      has_snapshot: MoonBit.Bool,
                                      snapshot_len: MoonBit.Int,
                                      is_prefix: MoonBit.Bool): any;

export function draft_clamp_cursor(cursor: MoonBit.Int,
                                   text_len: MoonBit.Int): MoonBit.Int;

export function eval_trace_surface_mode(is_running: MoonBit.Bool,
                                        has_active_cursor_for_actor: MoonBit.Bool,
                                        has_subject_block: MoonBit.Bool): MoonBit.Int;

export function eval_trace_attach_slot(has_explicit_subject: MoonBit.Bool,
                                       has_next_same_actor: MoonBit.Bool,
                                       has_next_fact: MoonBit.Bool,
                                       has_prev_same_actor: MoonBit.Bool,
                                       has_prev_fact: MoonBit.Bool): MoonBit.Int;

export function eval_trace_monoid_fold(a_duration_ms: MoonBit.Int64,
                                       a_actions: MoonBit.Int,
                                       a_turns: MoonBit.Int,
                                       a_added: MoonBit.Int,
                                       a_removed: MoonBit.Int,
                                       b_duration_ms: MoonBit.Int64,
                                       b_actions: MoonBit.Int,
                                       b_turns: MoonBit.Int,
                                       b_added: MoonBit.Int,
                                       b_removed: MoonBit.Int): any;

export function free_usage_attribution_split(account_used: MoonBit.Int,
                                             space_itemized_used: MoonBit.Int): any;

export function free_allowance_snapshot(stored_period_ym: MoonBit.Int,
                                        current_period_ym: MoonBit.Int,
                                        stored_used: MoonBit.Int,
                                        monthly_limit: MoonBit.Int): any;

export function gh_workflow_is_terminal(status: MoonBit.Int,
                                        same_key: MoonBit.Bool): MoonBit.Bool;

export function gh_workflow_should_alert(is_failed: MoonBit.Bool,
                                         same_key: MoonBit.Bool): MoonBit.Bool;

export function gh_workflow_group_state(active_count: MoonBit.Int,
                                        running_count: MoonBit.Int,
                                        failed_count: MoonBit.Int,
                                        passed_count: MoonBit.Int): MoonBit.Int;

export function gh_pr_effective_review_state(pr_state: MoonBit.Int,
                                             prior_review: MoonBit.Int,
                                             pending_count: MoonBit.Int,
                                             explicit_review: MoonBit.Int): MoonBit.Int;

export function gh_pr_effective_pending_count(pr_state: MoonBit.Int,
                                              raw_pending: MoonBit.Int): MoonBit.Int;

export function gh_pr_ci_is_terminal(failed: MoonBit.Bool,
                                     same_sha: MoonBit.Bool): MoonBit.Bool;

export function gh_pr_ci_should_alert(failed: MoonBit.Bool,
                                      same_sha: MoonBit.Bool): MoonBit.Bool;

export function gh_pr_next_state_closed(prior: MoonBit.Int,
                                        merged: MoonBit.Bool): MoonBit.Int;

export function gh_pr_next_state_ci_settled(prior: MoonBit.Int,
                                            failed: MoonBit.Bool): MoonBit.Int;

export function gh_pr_next_state_ci_running(prior: MoonBit.Int): MoonBit.Int;

export function gh_pr_is_settled(state: MoonBit.Int): MoonBit.Bool;

export function history_resolve_has_older(has_explicit: MoonBit.Bool,
                                          explicit_has_older: MoonBit.Bool,
                                          has_held: MoonBit.Bool,
                                          held_has_older: MoonBit.Bool,
                                          has_first_sequence: MoonBit.Bool,
                                          first_sequence: MoonBit.Int): MoonBit.Bool;

export function history_merge_recall_winner(held_recalled: MoonBit.Bool,
                                            incoming_recalled: MoonBit.Bool): MoonBit.Int;

export function history_can_apply_edit(held_recalled: MoonBit.Bool,
                                       edit_ts_valid: MoonBit.Bool,
                                       edit_ts: MoonBit.Int64,
                                       held_edit_ts_valid: MoonBit.Bool,
                                       held_edit_ts: MoonBit.Int64): MoonBit.Bool;

export function history_should_retain_window(is_pinned: MoonBit.Bool,
                                             msg_count: MoonBit.Int,
                                             now: MoonBit.Int64,
                                             cached_at: MoonBit.Int64,
                                             max_age_ms: MoonBit.Int64): MoonBit.Bool;

export function history_plan_compaction(total_len: MoonBit.Int,
                                        has_older: MoonBit.Bool,
                                        max_messages: MoonBit.Int,
                                        is_pinned: MoonBit.Bool): any;

export function content_revision_advance(prev_rev: MoonBit.Int64,
                                         mutation_kind: MoonBit.Int): MoonBit.Int64;

export function read_through_sequence_valid(has_value: MoonBit.Bool,
                                            is_safe_int: MoonBit.Bool,
                                            seq: MoonBit.Int64): MoonBit.Bool;

export function run_attribution_identity_matches(has_principal: MoonBit.Bool,
                                                 agent_match: MoonBit.Bool,
                                                 run_match: MoonBit.Bool,
                                                 exec_key_match: MoonBit.Bool,
                                                 instance_match: MoonBit.Bool): MoonBit.Bool;

export function personal_space_create_decision(is_agent_run: MoonBit.Bool,
                                               existing_space_count: MoonBit.Int): MoonBit.Int;

export function space_member_creation_decision(is_machine_owner: MoonBit.Bool,
                                               role_code: MoonBit.Int,
                                               by_agent: MoonBit.Bool,
                                               policy_admins_only: MoonBit.Bool): MoonBit.Int;

export function platform_admin_access_allowed(is_agent_run: MoonBit.Bool,
                                              email_in_allowlist: MoonBit.Bool,
                                              has_pinned_space: MoonBit.Bool,
                                              is_pinned_space_member: MoonBit.Bool): MoonBit.Bool;

export function iv_burst_velocity_milli(delta_milli: MoonBit.Int64): MoonBit.Int;

export function iv_should_dismiss(offset_milli: MoonBit.Int64,
                                  projected_milli: MoonBit.Int64,
                                  viewport_height_milli: MoonBit.Int64): MoonBit.Bool;

export function iv_swipe_direction(page_width_positive: MoonBit.Bool,
                                   shown_page: MoonBit.Int,
                                   projected_page: MoonBit.Int,
                                   vel_milli: MoonBit.Int64): MoonBit.Int;

export function iv_double_tap_scale_milli(current_scale_milli: MoonBit.Int64,
                                          natural_scale_milli: MoonBit.Int64): MoonBit.Int64;

export function iv_max_zoom_milli(natural_scale_milli: MoonBit.Int64): MoonBit.Int64;

export function ios_hub_mobile_fanout_policy(is_mobile: MoonBit.Bool,
                                             has_focused_channel: MoonBit.Bool,
                                             same_channel: MoonBit.Bool,
                                             is_edit_only_update: MoonBit.Bool,
                                             is_user_attention_event: MoonBit.Bool): any;

export function ios_thermal_runtime_policy(is_ios: MoonBit.Bool,
                                           ws_push_live: MoonBit.Bool,
                                           pane_active: MoonBit.Bool,
                                           requested_clock_ms: MoonBit.Int): any;

export function launch_workspace_override_mode(has_repo_override: MoonBit.Bool,
                                               has_pwd_override: MoonBit.Bool): MoonBit.Int;

export function launch_preview_intent_mode(blocked_syntax: MoonBit.Bool,
                                           launch_count: MoonBit.Int,
                                           summon_has_error: MoonBit.Bool,
                                           summon_incomplete_no_history: MoonBit.Bool,
                                           mention_count: MoonBit.Int,
                                           starts_or_empty: MoonBit.Bool,
                                           trimmed_len: MoonBit.Int,
                                           has_trailing_mention: MoonBit.Bool,
                                           has_plain_at: MoonBit.Bool): MoonBit.Int;

export function launch_tier_compare(a_tripped: MoonBit.Bool,
                                    a_quota_out: MoonBit.Bool,
                                    a_frontier: MoonBit.Bool,
                                    b_tripped: MoonBit.Bool,
                                    b_quota_out: MoonBit.Bool,
                                    b_frontier: MoonBit.Bool): MoonBit.Int;

export function launch_pareto_dominates(same_tier: MoonBit.Bool,
                                        a0: MoonBit.Int,
                                        a1: MoonBit.Int,
                                        a2: MoonBit.Int,
                                        a3: MoonBit.Int,
                                        a4: MoonBit.Int,
                                        b0: MoonBit.Int,
                                        b1: MoonBit.Int,
                                        b2: MoonBit.Int,
                                        b3: MoonBit.Int,
                                        b4: MoonBit.Int): MoonBit.Bool;

export function launch_network_freshness_ppm(age_ms: MoonBit.Int64,
                                             fresh_ms: MoonBit.Int64,
                                             decay_span_ms: MoonBit.Int64): MoonBit.Int64;

export function live_draft_is_expired(now: MoonBit.Int64,
                                      updated_at: MoonBit.Int64,
                                      has_expires: MoonBit.Bool,
                                      expires_at: MoonBit.Int64,
                                      ttl_ms: MoonBit.Int64): MoonBit.Bool;

export function live_draft_effective_expiry(updated_at: MoonBit.Int64,
                                            has_expires: MoonBit.Bool,
                                            expires_at: MoonBit.Int64,
                                            ttl_ms: MoonBit.Int64): MoonBit.Int64;

export function live_draft_valid_timestamps(active: MoonBit.Bool,
                                            updated_at: MoonBit.Int64,
                                            has_created: MoonBit.Bool,
                                            created_at: MoonBit.Int64,
                                            has_expires: MoonBit.Bool,
                                            expires_at: MoonBit.Int64): MoonBit.Bool;

export function live_draft_valid_anchors(is_edit: MoonBit.Bool,
                                         has_block: MoonBit.Bool,
                                         has_after: MoonBit.Bool,
                                         has_under: MoonBit.Bool): MoonBit.Bool;

export function live_draft_valid_offsets(body_len: MoonBit.Int,
                                         caret: MoonBit.Int,
                                         has_sel_start: MoonBit.Bool,
                                         sel_start: MoonBit.Int,
                                         has_sel_end: MoonBit.Bool,
                                         sel_end: MoonBit.Int): MoonBit.Bool;

export function live_insert_unmount_flush_action(dismissed: MoonBit.Bool,
                                                 active_ime_composing: MoonBit.Bool,
                                                 uploading: MoonBit.Bool,
                                                 has_dirty_content: MoonBit.Bool,
                                                 is_bound_or_edit: MoonBit.Bool,
                                                 committing: MoonBit.Bool,
                                                 should_commit_on_unmount: MoonBit.Bool): MoonBit.Int;

export function live_insert_post_commit_action(dismissed: MoonBit.Bool,
                                               has_queued_commit: MoonBit.Bool,
                                               has_unmount_snapshot: MoonBit.Bool,
                                               doc_diverged: MoonBit.Bool,
                                               has_unsent_attachments: MoonBit.Bool,
                                               has_bound_or_edit_target: MoonBit.Bool): MoonBit.Int;

export function live_insert_scope_edit_action(scope_changed: MoonBit.Bool,
                                              has_pending_edit: MoonBit.Bool): MoonBit.Int;

export function live_insert_new_conversation_cancel_action(has_created_channel: MoonBit.Bool): MoonBit.Int;

export function live_insert_empty_should_dismiss(is_insert: MoonBit.Bool,
                                                 is_bound_insert: MoonBit.Bool,
                                                 starts_conversation: MoonBit.Bool,
                                                 close_after: MoonBit.Bool): MoonBit.Bool;

export function live_insert_window_keydown_eligible(tail_open: MoonBit.Bool,
                                                    inline_active: MoonBit.Bool,
                                                    promoting_handoff: MoonBit.Bool,
                                                    draft_surface_open: MoonBit.Bool): MoonBit.Bool;

export function live_insert_accepts_draft_change(dismissed: MoonBit.Bool,
                                                 bound: MoonBit.Bool): MoonBit.Bool;

export function live_insert_commit_resolved_action(is_insert: MoonBit.Bool,
                                                   close_after: MoonBit.Bool,
                                                   dismissed: MoonBit.Bool,
                                                   queued_close_after: MoonBit.Bool,
                                                   has_block_id: MoonBit.Bool,
                                                   has_bind_handler: MoonBit.Bool): MoonBit.Int;

export function live_insert_commit_start(seamless_bind: MoonBit.Bool): any;

export function live_insert_rendered_copies(phase: MoonBit.Int,
                                            timeline_has_row: MoonBit.Bool): MoonBit.Int;

export function live_insert_suppresses_timeline_row(phase: MoonBit.Int): MoonBit.Bool;

export function live_insert_shows_editor(phase: MoonBit.Int): MoonBit.Bool;

export function live_media_can_revoke_local_url(retained_in_editor: MoonBit.Bool,
                                                seeded_in_store: MoonBit.Bool): MoonBit.Bool;

export function live_media_should_clear_editor_buffer(dismiss_editor_now: MoonBit.Bool,
                                                      commit_succeeded: MoonBit.Bool): MoonBit.Bool;

export function live_media_commit_start_phase(dismiss_editor_now: MoonBit.Bool): MoonBit.Int;

export function live_media_rendered_copies(phase: MoonBit.Int,
                                           editor_mounted: MoonBit.Bool,
                                           timeline_has_attachment: MoonBit.Bool): MoonBit.Int;

export function live_media_timeline_owns(phase: MoonBit.Int,
                                         editor_mounted: MoonBit.Bool,
                                         timeline_has_attachment: MoonBit.Bool): MoonBit.Bool;

export function live_media_editor_owns(phase: MoonBit.Int,
                                       editor_mounted: MoonBit.Bool): MoonBit.Bool;

export function marked_turn_end_bare_flush_admitted(turn_outcome: MoonBit.Int,
                                                    bare_non_ws_chars: MoonBit.Int,
                                                    has_paragraph_break: MoonBit.Bool): MoonBit.Bool;

export function marked_patch_body_admitted(is_patch: MoonBit.Bool,
                                           patch_applied: MoonBit.Bool,
                                           has_non_empty_result: MoonBit.Bool): MoonBit.Bool;

export function marked_parser_boundary_next_active(active_kind: MoonBit.Int,
                                                   boundary_kind: MoonBit.Int): MoonBit.Int;

export function marked_parser_boundary_outcome(active_kind: MoonBit.Int,
                                               boundary_kind: MoonBit.Int): MoonBit.Int;

export function marked_parser_boundary_next_code(active_kind: MoonBit.Int,
                                                 code_state: MoonBit.Int,
                                                 boundary_kind: MoonBit.Int): MoonBit.Int;

export function marked_parser_code_after_fence_char(active_kind: MoonBit.Int,
                                                    code_state: MoonBit.Int,
                                                    is_backtick: MoonBit.Bool,
                                                    run_len: MoonBit.Int,
                                                    at_line_start: MoonBit.Bool,
                                                    open_len: MoonBit.Int,
                                                    same_mark: MoonBit.Bool): MoonBit.Int;

export function marked_live_preview_admitted(active_kind: MoonBit.Int,
                                             targets_local_channel: MoonBit.Bool,
                                             is_patch: MoonBit.Bool,
                                             is_control: MoonBit.Bool,
                                             is_page_cowrite: MoonBit.Bool): MoonBit.Bool;

export function marked_channel_body_admitted(event_kind: MoonBit.Int,
                                             is_page_cowrite: MoonBit.Bool,
                                             is_closed: MoonBit.Bool,
                                             has_valid_target: MoonBit.Bool,
                                             has_non_empty_body: MoonBit.Bool,
                                             is_control: MoonBit.Bool,
                                             bare_char_count: MoonBit.Int): MoonBit.Bool;

export function memory_page_write_budget_decision(principal_is_agent: MoonBit.Bool,
                                                  page_net_grew: MoonBit.Bool,
                                                  page_after_over_hard: MoonBit.Bool,
                                                  page_growth_significant: MoonBit.Bool,
                                                  section_hard_growth: MoonBit.Bool,
                                                  soft_warn: MoonBit.Bool): MoonBit.Int;

export function memory_norn_auto_retire_decision(is_page_program: MoonBit.Bool,
                                                 state_completed: MoonBit.Bool,
                                                 has_stop_or_error: MoonBit.Bool,
                                                 source_matches: MoonBit.Bool,
                                                 is_governance: MoonBit.Bool,
                                                 agent_suggest_only: MoonBit.Bool,
                                                 elapsed_ms: MoonBit.Int64,
                                                 grace_ms: MoonBit.Int64): MoonBit.Int;

export function memory_dream_proposal_guard(proposal_kind: MoonBit.Int,
                                            target_can_edit: MoonBit.Bool,
                                            target_is_governance: MoonBit.Bool,
                                            target_agent_suggest_only: MoonBit.Bool,
                                            target_is_restricted: MoonBit.Bool,
                                            dream_scope_is_open: MoonBit.Bool,
                                            target_has_children: MoonBit.Bool,
                                            target_has_running_programs: MoonBit.Bool,
                                            target_is_truly_empty: MoonBit.Bool,
                                            parent_access_widens: MoonBit.Bool): MoonBit.Int;

export function memory_dream_schedule_decision(has_pages: MoonBit.Bool,
                                               tree_changed: MoonBit.Bool,
                                               elapsed_since_last_ms: MoonBit.Int64,
                                               min_interval_ms: MoonBit.Int64,
                                               has_in_flight: MoonBit.Bool,
                                               manual_trigger: MoonBit.Bool,
                                               failed_attempts: MoonBit.Int,
                                               max_attempts: MoonBit.Int,
                                               retry_backoff_elapsed: MoonBit.Bool): MoonBit.Int;

export function memory_organizer_create_guard(has_parent_id: MoonBit.Bool,
                                              parent_valid_and_compatible: MoonBit.Bool,
                                              space_has_hierarchy: MoonBit.Bool,
                                              has_duplicate_page: MoonBit.Bool): MoonBit.Int;

export function memory_organizer_action_gate(action_kind: MoonBit.Int,
                                             has_target_page: MoonBit.Bool,
                                             has_section_updates: MoonBit.Bool,
                                             has_title: MoonBit.Bool,
                                             has_non_empty_body: MoonBit.Bool): MoonBit.Int;

export function memory_organizer_run_eligibility(has_new_messages: MoonBit.Bool,
                                                 quiet_elapsed_ms: MoonBit.Int64,
                                                 quiet_threshold_ms: MoonBit.Int64,
                                                 cooldown_elapsed_ms: MoonBit.Int64,
                                                 cooldown_ms: MoonBit.Int64,
                                                 has_in_flight: MoonBit.Bool,
                                                 has_active_agent: MoonBit.Bool,
                                                 watermark_current: MoonBit.Bool): MoonBit.Int;

export function memory_organizer_write_guard(flow_is_closed: MoonBit.Bool,
                                             target_is_open: MoonBit.Bool,
                                             target_is_governance: MoonBit.Bool,
                                             target_agent_suggest_only: MoonBit.Bool,
                                             target_can_edit: MoonBit.Bool): MoonBit.Int;

export function memory_slice_focus_window(block_count: MoonBit.Int,
                                          focus_start: MoonBit.Int,
                                          focus_end: MoonBit.Int,
                                          context_blocks: MoonBit.Int,
                                          max_blocks: MoonBit.Int): any;

export function memory_transclusion_slice_mode(depth: MoonBit.Int,
                                               is_same_container: MoonBit.Bool,
                                               can_read_home: MoonBit.Bool,
                                               has_scoped_slice: MoonBit.Bool): MoonBit.Int;

export function memory_transclusion_unplace_effect(is_home_container: MoonBit.Bool,
                                                   can_write_host: MoonBit.Bool): MoonBit.Int;

export function memory_transclusion_edit_authority(can_edit_home: MoonBit.Bool,
                                                   is_agent: MoonBit.Bool,
                                                   agent_suggest_only: MoonBit.Bool): MoonBit.Int;

export function memory_transclusion_render_mode(depth: MoonBit.Int,
                                                is_same_container: MoonBit.Bool,
                                                can_read_home: MoonBit.Bool): MoonBit.Int;

export function position_mid_digit(a: MoonBit.Int,
                                   b: MoonBit.Int): MoonBit.Int;

export function position_base62_rank(code: MoonBit.Int): MoonBit.Int;

export function position_clamp_max_len(requested: MoonBit.Int,
                                       hard_max: MoonBit.Int): MoonBit.Int;

export function mobile_dock_tab_switch_policy(tab_root_showing: MoonBit.Bool,
                                              same_slot: MoonBit.Bool,
                                              reduced_motion: MoonBit.Bool,
                                              target_mounted: MoonBit.Bool): any;

export function mobile_dock_transition_is_exclusive(shell_kind: MoonBit.Int,
                                                    phase_from: MoonBit.Int,
                                                    companion_from: MoonBit.Bool,
                                                    signed_in_from: MoonBit.Bool,
                                                    phase_to: MoonBit.Int,
                                                    companion_to: MoonBit.Bool,
                                                    signed_in_to: MoonBit.Bool,
                                                    ios_css_hides_web_dock: MoonBit.Bool): MoonBit.Bool;

export function mobile_dock_ios_css_beats_web_rule(web_layer: MoonBit.Int,
                                                   web_important: MoonBit.Bool,
                                                   web_spec: MoonBit.Int,
                                                   web_order: MoonBit.Int,
                                                   ios_spec: MoonBit.Int,
                                                   ios_order: MoonBit.Int): MoonBit.Bool;

export function css_cascade_priority(layer: MoonBit.Int,
                                     important: MoonBit.Bool,
                                     spec: MoonBit.Int,
                                     order: MoonBit.Int): MoonBit.Int;

export function mobile_dock_resolve(shell_kind: MoonBit.Int,
                                    phase: MoonBit.Int,
                                    companion: MoonBit.Bool,
                                    signed_in: MoonBit.Bool,
                                    ios_css_hides_web_dock: MoonBit.Bool): any;

export function norn_broke_handoff_gate(prior_handoffs: MoonBit.Int,
                                        killed_by_user: MoonBit.Bool): MoonBit.Int;

export function norn_multi_block_partition(total_runnable: MoonBit.Int,
                                           failed_count: MoonBit.Int): any;

export function norn_question_ask_gate(verb: MoonBit.Int,
                                       distinct_options: MoonBit.Int): MoonBit.Bool;

export function norn_answer_gate(holder_is_run: MoonBit.Bool,
                                 caller_is_run: MoonBit.Bool,
                                 caller_matches_holder: MoonBit.Bool,
                                 state: MoonBit.Int): any;

export function page_github_file_read_gate(has_valid_ref: MoonBit.Bool,
                                           is_referenced: MoonBit.Bool,
                                           has_configured_connection: MoonBit.Bool): MoonBit.Int;

export function page_section_edit_gate(has_section_id: MoonBit.Bool,
                                       has_heading_line: MoonBit.Bool,
                                       section_found: MoonBit.Bool): MoonBit.Int;

export function page_diff_should_bridge_kept(kept_ink: MoonBit.Int,
                                             before_max_ink: MoonBit.Int,
                                             after_max_ink: MoonBit.Int): MoonBit.Bool;

export function page_diff_word_share_meets_half(shared_count: MoonBit.Int,
                                                min_len: MoonBit.Int): MoonBit.Bool;

export function page_diff_block_words_ok(a_len: MoonBit.Int,
                                         b_len: MoonBit.Int): MoonBit.Bool;

export function page_diff_align_budget_ok(removed_len: MoonBit.Int,
                                          added_len: MoonBit.Int): MoonBit.Bool;

export function pr_slip_tail_visible_row_count(total_count: MoonBit.Int,
                                               visible_tail: MoonBit.Int,
                                               expanded: MoonBit.Bool): MoonBit.Int;

export function pr_slip_collapsed_prefix_count(total_count: MoonBit.Int,
                                               visible_tail: MoonBit.Int): MoonBit.Int;

export function pr_status_rank(status_code: MoonBit.Int): MoonBit.Int;

export function pr_is_terminal_status(status_code: MoonBit.Int): MoonBit.Bool;

export function pr_review_badge_kind(review_state: MoonBit.Int,
                                     pending_count: MoonBit.Int): MoonBit.Int;

export function pr_review_next_state(prev_state: MoonBit.Int,
                                     verdict_code: MoonBit.Int): MoonBit.Int;

export function member_read_cursor_advance(has_prior: MoonBit.Bool,
                                           prior_seq: MoonBit.Int64,
                                           incoming_seq: MoonBit.Int64): MoonBit.Int64;

export function mention_read_state(unresolved: MoonBit.Bool,
                                   server_state: MoonBit.Int,
                                   has_msg_seq: MoonBit.Bool,
                                   has_member_map: MoonBit.Bool,
                                   has_member_seq: MoonBit.Bool,
                                   member_seq: MoonBit.Int64,
                                   msg_seq: MoonBit.Int64): MoonBit.Int;

export function run_transition_valid(from_status: MoonBit.Int,
                                     to_status: MoonBit.Int): MoonBit.Bool;

export function presence_keep_later_ts(current_valid: MoonBit.Bool,
                                       current_ms: MoonBit.Int64,
                                       update_valid: MoonBit.Bool,
                                       update_ms: MoonBit.Int64): MoonBit.Bool;

export function presence_keep_earlier_ts(current_valid: MoonBit.Bool,
                                         current_ms: MoonBit.Int64,
                                         update_valid: MoonBit.Bool,
                                         update_ms: MoonBit.Int64): MoonBit.Bool;

export function presence_report_applies(update_offline_no_rest: MoonBit.Bool,
                                        current_last_seen_valid: MoonBit.Bool,
                                        current_last_seen_ms: MoonBit.Int64,
                                        update_last_seen_valid: MoonBit.Bool,
                                        update_last_seen_ms: MoonBit.Int64): MoonBit.Bool;

export function problem_surface_decide(has_launch_words: MoonBit.Bool,
                                       has_startup_words: MoonBit.Bool,
                                       has_reborn_words: MoonBit.Bool,
                                       has_routing_words: MoonBit.Bool,
                                       reason_is_code_shaped: MoonBit.Bool,
                                       has_prose: MoonBit.Bool): any;

export function problem_reason_is_code_shaped(len: MoonBit.Int,
                                              all_token_chars: MoonBit.Bool,
                                              has_separator: MoonBit.Bool,
                                              is_upper_code: MoonBit.Bool,
                                              is_lower_word: MoonBit.Bool,
                                              has_colon_detail: MoonBit.Bool,
                                              is_known_code: MoonBit.Bool): MoonBit.Bool;

export function quota_can_reconcile_handoff_retry(is_verifying: MoonBit.Bool,
                                                  now: MoonBit.Int64,
                                                  verify_until: MoonBit.Int64,
                                                  has_obs: MoonBit.Bool,
                                                  obs_at: MoonBit.Int64,
                                                  fence_at: MoonBit.Int64,
                                                  remaining: MoonBit.Int): MoonBit.Bool;

export function quota_daemon_probe_commit(keys_match: MoonBit.Bool,
                                          gens_match: MoonBit.Bool,
                                          force: MoonBit.Bool,
                                          attempt: MoonBit.Int): MoonBit.Int;

export function quota_daemon_cache_hit(force: MoonBit.Bool,
                                       has_cached: MoonBit.Bool,
                                       keys_match: MoonBit.Bool,
                                       fresh: MoonBit.Bool): MoonBit.Bool;

export function quota_detect_harness_account_delta(prev_has_acct: MoonBit.Bool,
                                                   next_has_acct: MoonBit.Bool,
                                                   accts_differ: MoonBit.Bool,
                                                   prev_login: MoonBit.Int,
                                                   next_login: MoonBit.Int,
                                                   next_installed: MoonBit.Bool,
                                                   next_quota_permitted: MoonBit.Bool): any;

export function quota_classify_handoff_precheck(is_usage_limit: MoonBit.Bool,
                                                is_quota_exhausted: MoonBit.Bool,
                                                has_explicit_placement: MoonBit.Bool): any;

export function quota_future_skew_sec(observed_ms: MoonBit.Int64,
                                      now_ms: MoonBit.Int64): MoonBit.Int64;

export function quota_refusal_attribution_mode(wanted_unresolved: MoonBit.Bool,
                                               candidate_count: MoonBit.Int,
                                               used_up_count: MoonBit.Int,
                                               has_account_used_up: MoonBit.Bool,
                                               distinct_used_up_scopes: MoonBit.Int): MoonBit.Int;

export function quota_preserve_window(same_window: MoonBit.Bool,
                                      same_time: MoonBit.Bool,
                                      refused: MoonBit.Bool,
                                      fresh_probe: MoonBit.Bool): MoonBit.Bool;

export function quota_reset_matches(window_reset_ms: MoonBit.Int64,
                                    refusal_reset_ms: MoonBit.Int64): MoonBit.Bool;

export function quota_recovery_route(is_model_scoped: MoonBit.Bool,
                                     has_alt_model: MoonBit.Bool,
                                     has_successor: MoonBit.Bool,
                                     source_sleeping: MoonBit.Bool): any;

export function quota_retry_evaluate_readiness(quota_open: MoonBit.Bool,
                                               newer_than_fence: MoonBit.Bool,
                                               model_used_up: MoonBit.Bool,
                                               account_open: MoonBit.Bool,
                                               hold_expired: MoonBit.Bool): any;

export function quota_retry_decide_choice(state: MoonBit.Int,
                                          action: MoonBit.Int): any;

export function cold_start_open_bundle_admission(owner_match: MoonBit.Bool,
                                                 channel_match: MoonBit.Bool,
                                                 space_match: MoonBit.Bool,
                                                 entry_revision: MoonBit.Int,
                                                 bundle_revision: MoonBit.Int,
                                                 catalog_revision: MoonBit.Int,
                                                 entry_tail_seq: MoonBit.Int,
                                                 bundle_tail_seq: MoonBit.Int,
                                                 catalog_head_seq: MoonBit.Int): any;

export function cold_start_list_paint_policy(live_loaded: MoonBit.Bool,
                                             live_count: MoonBit.Int,
                                             has_held_rows: MoonBit.Bool,
                                             held_count: MoonBit.Int,
                                             cached_count: MoonBit.Int,
                                             loading_or_auth_pending: MoonBit.Bool,
                                             skeleton_delay_elapsed: MoonBit.Bool,
                                             virtual_scroll_root_ready: MoonBit.Bool,
                                             direct_row_limit: MoonBit.Int): any;

export function channel_block_reveal_policy(already_revealed: MoonBit.Bool,
                                            layout_deps_ready: MoonBit.Bool,
                                            dep_failed_or_timed_out: MoonBit.Bool,
                                            is_collapsed_detail: MoonBit.Bool,
                                            revealed_block_version: MoonBit.Int,
                                            incoming_block_version: MoonBit.Int,
                                            revealed_stream_progress: MoonBit.Int,
                                            incoming_stream_progress: MoonBit.Int,
                                            is_manual_retry: MoonBit.Bool): any;

export function timeline_top_spacer_anchor_step_x10(viewport_height_x10: MoonBit.Int,
                                                    content_height_before_x10: MoonBit.Int,
                                                    top_spacer_before_x10: MoonBit.Int,
                                                    scroll_top_before_x10: MoonBit.Int,
                                                    anchor_doc_top_before_x10: MoonBit.Int,
                                                    prepended_height_x10: MoonBit.Int,
                                                    has_older_after: MoonBit.Bool,
                                                    already_revealed: MoonBit.Bool,
                                                    user_driving_scroll: MoonBit.Bool): any;

export function retry_response_should_retry(ok: MoonBit.Bool,
                                            defers_retry: MoonBit.Bool,
                                            attempt: MoonBit.Int,
                                            max_attempts: MoonBit.Int,
                                            is_transient: MoonBit.Bool): MoonBit.Bool;

export function retry_backoff_ms(attempt: MoonBit.Int): MoonBit.Int;

export function page_pos_midpoint(a: MoonBit.Int,
                                  b: MoonBit.Int): MoonBit.Int;

export function routing_quota_verdict_state(has_obs: MoonBit.Bool,
                                            expires_ms: MoonBit.Int64,
                                            now_ms: MoonBit.Int64,
                                            value_bp: MoonBit.Int): MoonBit.Int;

export function routing_resolve_headroom_bp(allowed_code: MoonBit.Int,
                                            has_account: MoonBit.Bool,
                                            account_min_bp: MoonBit.Int,
                                            has_scoped: MoonBit.Bool,
                                            scoped_min_bp: MoonBit.Int,
                                            has_hold: MoonBit.Bool,
                                            served_floor_bp: MoonBit.Int): MoonBit.Int;

export function routing_window_expiry(observed_ms: MoonBit.Int64,
                                      now_ms: MoonBit.Int64,
                                      is_exhausted: MoonBit.Bool,
                                      has_reset: MoonBit.Bool,
                                      reset_ms: MoonBit.Int64,
                                      allowed_code: MoonBit.Int,
                                      normal_max_age_ms: MoonBit.Int64,
                                      exhausted_max_age_ms: MoonBit.Int64): any;

export function routing_clamp_observed_ms(observed_ms: MoonBit.Int64,
                                          now_ms: MoonBit.Int64,
                                          max_skew_ms: MoonBit.Int64): any;

export function scroll_plan_reading_scroll_event_x10(layout_delta_x10: MoonBit.Int,
                                                     scroll_delta_x10: MoonBit.Int,
                                                     block_write_during_scroll: MoonBit.Bool,
                                                     pending_prepend: MoonBit.Bool): any;

export function scroll_plan_reading_compensate_x10(layout_delta_x10: MoonBit.Int,
                                                   scroll_delta_x10: MoonBit.Int,
                                                   block_write_during_scroll: MoonBit.Bool,
                                                   pending_prepend: MoonBit.Bool): any;

export function scroll_anchor_offset_delta_x10(same_total_count: MoonBit.Bool,
                                               was_index: MoonBit.Int,
                                               was_offset_x10: MoonBit.Int,
                                               in_rendered_slice: MoonBit.Bool,
                                               rendered_offset_x10: MoonBit.Int,
                                               has_tree_offset: MoonBit.Bool,
                                               tree_offset_x10: MoonBit.Int,
                                               last_jump_x10: MoonBit.Int): MoonBit.Int;

export function scroll_plan_deviation_step_x10(prev_dev_x10: MoonBit.Int,
                                               offset_delta_x10: MoonBit.Int,
                                               scroll_top_x10: MoonBit.Int,
                                               defer_to_margin: MoonBit.Bool): any;

export function flow_cross_block_delete_plan(first_len: MoonBit.Int,
                                             raw_first_start: MoonBit.Int,
                                             last_len: MoonBit.Int,
                                             raw_last_end: MoonBit.Int,
                                             has_middle_editable: MoonBit.Bool,
                                             has_middle_barrier: MoonBit.Bool,
                                             replacement_len: MoonBit.Int): any;

export function flow_block_selection_splice_bounds(body_len: MoonBit.Int,
                                                   raw_start: MoonBit.Int,
                                                   raw_end: MoonBit.Int,
                                                   replacement_len: MoonBit.Int): any;

export function reading_selection_phase(elapsed_ms: MoonBit.Int64,
                                        duration_ms: MoonBit.Int64,
                                        fade_ms: MoonBit.Int64,
                                        reduced_motion: MoonBit.Bool): MoonBit.Int;

export function selection_normalize_span(raw_start: MoonBit.Int,
                                         raw_end: MoonBit.Int,
                                         has_max: MoonBit.Bool,
                                         max_len: MoonBit.Int): any;

export function space_agent_run_channel_move_allowed(is_agent_run: MoonBit.Bool,
                                                     has_space_patch: MoonBit.Bool): MoonBit.Bool;

export function space_agent_run_channel_create_allowed(has_requested_space: MoonBit.Bool,
                                                       same_space: MoonBit.Bool): MoonBit.Bool;

export function space_governance_participation_decision(existing_role_code: MoonBit.Int,
                                                        open_participation: MoonBit.Bool,
                                                        has_github: MoonBit.Bool): MoonBit.Int;

export function unanswered_start_verdict(attempts: MoonBit.Int,
                                         agent_connected: MoonBit.Bool): any;

export function startup_failure_wake_gate(is_wrapper_startup_failed: MoonBit.Bool,
                                          prior_rest_state: MoonBit.Int): any;

export function startup_notice_plan(has_source_message: MoonBit.Bool,
                                    is_held_session: MoonBit.Bool): any;

export function local_cursor_layout_x2(caret_left_x4: MoonBit.Int,
                                       caret_top_x2: MoonBit.Int,
                                       caret_height_x2: MoonBit.Int,
                                       container_width_x2: MoonBit.Int,
                                       pill_width_x2: MoonBit.Int,
                                       line_height_x2: MoonBit.Int,
                                       available_above_x2: MoonBit.Int,
                                       has_clip_x: MoonBit.Bool,
                                       clip_left_x2: MoonBit.Int,
                                       clip_right_x2: MoonBit.Int): any;

export function local_cursor_use_custom_caret(focused: MoonBit.Bool,
                                              editable: MoonBit.Bool,
                                              composing: MoonBit.Bool,
                                              fine_pointer: MoonBit.Bool): MoonBit.Bool;

export function local_cursor_should_show(focused: MoonBit.Bool,
                                         editable: MoonBit.Bool): MoonBit.Bool;

export function table_cell_is_short_codes(codes: MoonBit.FixedArray<MoonBit.Int>,
                                          max_width: MoonBit.Int): MoonBit.Bool;

export function table_cell_char_width(code: MoonBit.Int): MoonBit.Int;

export function table_scroll_wrapper_tabindex(editable: MoonBit.Bool): MoonBit.Int;

export function table_reveal_caret_scroll_x10(scroll_left_x10: MoonBit.Int,
                                              client_width_x10: MoonBit.Int,
                                              scroll_width_x10: MoonBit.Int,
                                              caret_left_x10: MoonBit.Int,
                                              caret_right_x10: MoonBit.Int,
                                              margin_x10: MoonBit.Int): MoonBit.Int;

export function table_can_scroll_horizontally_x10(scroll_width_x10: MoonBit.Int,
                                                  client_width_x10: MoonBit.Int,
                                                  tolerance_x10: MoonBit.Int): MoonBit.Bool;

export function table_clamp_scroll_left_x10(desired_x10: MoonBit.Int,
                                            scroll_width_x10: MoonBit.Int,
                                            client_width_x10: MoonBit.Int): MoonBit.Int;

export function table_max_scroll_left_x10(scroll_width_x10: MoonBit.Int,
                                          client_width_x10: MoonBit.Int): MoonBit.Int;

export function tail_is_contiguous(live: MoonBit.Bool,
                                   claimed_epoch: MoonBit.Int64,
                                   current_epoch: MoonBit.Int64): MoonBit.Bool;

export function tail_claim_epoch(mark_epoch: MoonBit.Int64,
                                 current_epoch: MoonBit.Int64): MoonBit.Int64;

export function tail_begin_read_mark(live: MoonBit.Bool,
                                     current_epoch: MoonBit.Int64): MoonBit.Int64;

export function tail_next_drop_epoch(epoch: MoonBit.Int64): MoonBit.Int64;

export function task_checkbox_replacement(source: MoonBit.FixedArray<MoonBit.Int>,
                                          item_start: MoonBit.Int,
                                          item_end: MoonBit.Int,
                                          marker: MoonBit.Int,
                                          was_checked: MoonBit.Bool): MoonBit.Int;

export function trim_trailing_codes_end_index(codes: MoonBit.FixedArray<MoonBit.Int>,
                                              code_a: MoonBit.Int,
                                              code_b: MoonBit.Int): MoonBit.Int;

export function trim_outer_code_bounds(codes: MoonBit.FixedArray<MoonBit.Int>,
                                       target: MoonBit.Int): any;

export function trim_js_ws_end_index(codes: MoonBit.FixedArray<MoonBit.Int>): MoonBit.Int;

export function trim_trailing_class_end_index(codes: MoonBit.FixedArray<MoonBit.Int>,
                                              mode: MoonBit.Int): MoonBit.Int;

export function has_trailing_incomplete_trigger(codes: MoonBit.FixedArray<MoonBit.Int>): MoonBit.Bool;

export function has_norn_run_line(codes: MoonBit.FixedArray<MoonBit.Int>): MoonBit.Bool;

export function markdown_next_bracket_target(codes: MoonBit.FixedArray<MoonBit.Int>,
                                             start: MoonBit.Int,
                                             is_image: MoonBit.Bool,
                                             allow_empty_label: MoonBit.Bool): any;

export function parse_stopped_collaborator_comment(codes: MoonBit.FixedArray<MoonBit.Int>): any;

export function find_trailing_condition_summon_field(codes: MoonBit.FixedArray<MoonBit.Int>): any;

export function has_trailing_handoff_incomplete(codes: MoonBit.FixedArray<MoonBit.Int>): MoonBit.Bool;

export function scan_trailing_field_prefix_word(codes: MoonBit.FixedArray<MoonBit.Int>): any;

export function norn_split_next_token(codes: MoonBit.FixedArray<MoonBit.Int>,
                                      start: MoonBit.Int,
                                      allow_newline: MoonBit.Bool,
                                      allow_ideographic_comma: MoonBit.Bool): any;

export function norn_strip_trailing_recommended_end(codes: MoonBit.FixedArray<MoonBit.Int>): any;

export function trim_horizontal_ws_bounds(codes: MoonBit.FixedArray<MoonBit.Int>): any;

export function collaborator_fence_step(open_kind: MoonBit.Int,
                                        open_len: MoonBit.Int,
                                        active_start: MoonBit.Int,
                                        line_index: MoonBit.Int,
                                        line_kind: MoonBit.Int,
                                        line_marker_len: MoonBit.Int,
                                        line_is_close_only: MoonBit.Bool,
                                        line_is_collab_info: MoonBit.Bool): any;

export function markdown_parse_fence_line(codes: MoonBit.FixedArray<MoonBit.Int>): any;

export function ifc_stream_persisted_merge_decision(has_local: MoonBit.Bool,
                                                    local_entity: MoonBit.Int64,
                                                    local_live: MoonBit.Int64,
                                                    has_explicit_entity: MoonBit.Bool,
                                                    incoming_entity: MoonBit.Int64,
                                                    is_tombstone: MoonBit.Bool): MoonBit.Int;

export function ifc_history_row_merge_decision(held_recalled: MoonBit.Bool,
                                               incoming_recalled: MoonBit.Bool,
                                               held_version: MoonBit.Int64,
                                               incoming_version: MoonBit.Int64,
                                               held_edited_at: MoonBit.Int64,
                                               incoming_edited_at: MoonBit.Int64): MoonBit.Int;

export function ifc_ime_reduce(prev_phase: MoonBit.Int,
                               session_id: MoonBit.Int,
                               session_committed: MoonBit.Bool,
                               has_candidate: MoonBit.Bool,
                               event_kind: MoonBit.Int,
                               is_trusted: MoonBit.Bool,
                               is_composing: MoonBit.Bool,
                               has_data: MoonBit.Bool,
                               has_user_focus_gesture: MoonBit.Bool): any;

export function ifc_validate_live_token_pin(item_deleted: MoonBit.Bool,
                                            start_pos: MoonBit.Int,
                                            end_pos: MoonBit.Int,
                                            first_item_matches: MoonBit.Bool,
                                            trigger_text_matches: MoonBit.Bool): MoonBit.Int;

export function ifc_native_delete_start(before: MoonBit.Int,
                                        after: MoonBit.Int,
                                        start: MoonBit.Int,
                                        target_end: MoonBit.Int,
                                        backward: MoonBit.Bool): MoonBit.Int;

export function ifc_live_anchor_rebase_mode(is_selection: MoonBit.Bool,
                                            anchor_intact: MoonBit.Bool,
                                            text_unchanged: MoonBit.Bool): MoonBit.Int;

export function ifc_resolve_anchor_decision(predecessor_discarded: MoonBit.Bool,
                                            anchor_item_live: MoonBit.Bool,
                                            has_causal_diff: MoonBit.Bool,
                                            context_unique_and_matched: MoonBit.Bool,
                                            target_span_overlapped: MoonBit.Bool): MoonBit.Int;

export function ifc_rebase_insert_pos(local_pos: MoonBit.Int,
                                      remote_pos: MoonBit.Int,
                                      remote_len: MoonBit.Int): MoonBit.Int;

export function ifc_op_ledger_replay_decision(op_disposition: MoonBit.Int,
                                              higher_seq_settled: MoonBit.Bool,
                                              undo_occurred_later: MoonBit.Bool): MoonBit.Int;

export function ifc_op_fifo_can_commit(has_prev: MoonBit.Bool,
                                       prev_disposition: MoonBit.Int): MoonBit.Bool;

export function ifc_dsl_ni_ingest_runtime_projection_holds(s1: any,
                                                           s2: any,
                                                           chip_tag_a: MoonBit.Int,
                                                           branch_flag_a: MoonBit.Bool,
                                                           candidate_hash_a: MoonBit.Int64,
                                                           chip_tag_b: MoonBit.Int,
                                                           branch_flag_b: MoonBit.Bool,
                                                           candidate_hash_b: MoonBit.Int64): MoonBit.Bool;

export function ifc_dsl_ingest_runtime_projection(s: any,
                                                  chip_tag: MoonBit.Int,
                                                  branch_flag: MoonBit.Bool,
                                                  candidate_hash: MoonBit.Int64): any;

export function ifc_dsl_ni_ingest_persistence_ack_holds(s1: any,
                                                        s2: any,
                                                        ack_seq_a: MoonBit.Int64,
                                                        ack_seq_b: MoonBit.Int64): MoonBit.Bool;

export function ifc_dsl_ingest_persistence_ack(s: any,
                                               ack_seq: MoonBit.Int64): any;

export function ifc_dsl_ni_ingest_history_warmup_holds(s1: any,
                                                       s2: any,
                                                       page_body_hash_a: MoonBit.Int64,
                                                       page_version_a: MoonBit.Int64,
                                                       page_body_hash_b: MoonBit.Int64,
                                                       page_version_b: MoonBit.Int64): MoonBit.Bool;

export function ifc_dsl_ingest_history_warmup(s: any,
                                              page_body_hash: MoonBit.Int64,
                                              page_version: MoonBit.Int64): any;

export function ifc_dsl_ni_apply_verified_checkpoint_holds(s1: any,
                                                           s2: any,
                                                           checkpoint_body_hash: MoonBit.Int64,
                                                           checkpoint_version: MoonBit.Int64,
                                                           checkpoint_settled_count: MoonBit.Int): MoonBit.Bool;

export function ifc_dsl_apply_verified_checkpoint(s: any,
                                                  checkpoint_body_hash: MoonBit.Int64,
                                                  checkpoint_version: MoonBit.Int64,
                                                  checkpoint_settled_count: MoonBit.Int): any;

export function ifc_dsl_ni_apply_authored_op_holds(s1: any,
                                                   s2: any,
                                                   op_body_hash: MoonBit.Int64,
                                                   op_commit_now: MoonBit.Bool): MoonBit.Bool;

export function ifc_dsl_apply_authored_op(s: any,
                                          op_body_hash: MoonBit.Int64,
                                          op_commit_now: MoonBit.Bool): any;
