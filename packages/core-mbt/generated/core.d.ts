// Generated from packages/core-mbt/mbt via `node scripts/verify-moonbit.mjs --write`. Do not edit by hand.
import type * as MoonBit from "./moonbit.d.ts";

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
                                      has_resolved_actor: MoonBit.Bool,
                                      has_resolved_container: MoonBit.Bool,
                                      has_resolved_block: MoonBit.Bool): MoonBit.Int;

export function attention_decide_focus(has_prev: MoonBit.Bool,
                                       same_container: MoonBit.Bool,
                                       same_block: MoonBit.Bool,
                                       prev_verb: MoonBit.Int,
                                       prev_since: MoonBit.Int64,
                                       next_verb: MoonBit.Int,
                                       soft_read: MoonBit.Bool,
                                       has_resolved_block: MoonBit.Bool,
                                       has_explicit_since: MoonBit.Bool,
                                       explicit_since: MoonBit.Int64,
                                       now_ms: MoonBit.Int64): any;

export function attention_resolve_continuous_since(has_explicit_since: MoonBit.Bool,
                                                   explicit_since: MoonBit.Int64,
                                                   has_prev: MoonBit.Bool,
                                                   same_container: MoonBit.Bool,
                                                   prev_verb: MoonBit.Int,
                                                   next_verb: MoonBit.Int,
                                                   prev_since: MoonBit.Int64,
                                                   now_ms: MoonBit.Int64): MoonBit.Int64;

export function attention_is_busy_verb(verb: MoonBit.Int): MoonBit.Bool;

export function attention_is_active_verb(verb: MoonBit.Int): MoonBit.Bool;

export function block_resolve_reply_intent(has_edit: MoonBit.Bool,
                                           has_coalesced: MoonBit.Bool,
                                           has_under: MoonBit.Bool,
                                           has_after: MoonBit.Bool,
                                           has_default_under: MoonBit.Bool): MoonBit.Int;

export function block_resolve_one_level_parent(is_under: MoonBit.Bool,
                                               target_has_parent: MoonBit.Bool): any;

export function draft_plan_mention_insert(draft_len: MoonBit.Int,
                                          cursor: MoonBit.Int,
                                          target_len: MoonBit.Int,
                                          needs_leading_space: MoonBit.Bool): any;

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

export function position_mid_digit(a: MoonBit.Int,
                                   b: MoonBit.Int): MoonBit.Int;

export function position_base62_rank(code: MoonBit.Int): MoonBit.Int;

export function position_clamp_max_len(requested: MoonBit.Int,
                                       hard_max: MoonBit.Int): MoonBit.Int;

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

export function tail_is_contiguous(live: MoonBit.Bool,
                                   claimed_epoch: MoonBit.Int64,
                                   current_epoch: MoonBit.Int64): MoonBit.Bool;

export function tail_claim_epoch(mark_epoch: MoonBit.Int64,
                                 current_epoch: MoonBit.Int64): MoonBit.Int64;

export function tail_begin_read_mark(live: MoonBit.Bool,
                                     current_epoch: MoonBit.Int64): MoonBit.Int64;

export function tail_next_drop_epoch(epoch: MoonBit.Int64): MoonBit.Int64;
