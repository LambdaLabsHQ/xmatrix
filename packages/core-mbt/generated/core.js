// Generated from packages/core-mbt/mbt via `node scripts/verify-moonbit.mjs --write`. Do not edit by hand.
function _M0TP27xmatrix4core19ClampedObservedTime(param0, param1) {
  this.valid = param0;
  this.observed_ms = param1;
}
function _M0TP27xmatrix4core23HandoffPrecheckDecision(param0, param1, param2) {
  this.keep_source = param0;
  this.refusal_code = param1;
  this.verify_quota = param2;
}
function _M0TP27xmatrix4core21OneLevelPlacementPlan(param0, param1) {
  this.resolved_parent_kind = param0;
  this.subtree_parent_kind = param1;
}
function _M0TP27xmatrix4core18DraftSendSplitPlan(param0, param1, param2) {
  this.remaining_offset = param0;
  this.remaining_len = param1;
  this.remaining_cursor = param2;
}
function _M0TP27xmatrix4core17QuotaWindowExpiry(param0, param1) {
  this.counts = param0;
  this.expires_ms = param1;
}
function _M0TP27xmatrix4core19HarnessAccountDelta(param0, param1) {
  this.changed = param0;
  this.should_probe = param1;
}
function _M0TP27xmatrix4core21HistoryCompactionPlan(param0, param1, param2) {
  this.drop_count = param0;
  this.kept_len = param1;
  this.next_has_older = param2;
}
function _M0TP27xmatrix4core22DraftMentionInsertPlan(param0, param1) {
  this.split_at = param0;
  this.next_cursor = param1;
}
function _M0TP27xmatrix4core7InkSpan(param0, param1) {
  this.span_start = param0;
  this.span_end = param1;
}
function _M0TP27xmatrix4core22AttentionFocusDecision(param0, param1, param2) {
  this.action = param0;
  this.since = param1;
  this.keep_waiting_on = param2;
}
var _M0FP27xmatrix4core28routing__clamp__observed__msN6recordS11 = new _M0TP27xmatrix4core19ClampedObservedTime(false, 0n);
var _M0FP27xmatrix4core34quota__classify__handoff__precheckN6recordS40 = new _M0TP27xmatrix4core23HandoffPrecheckDecision(false, 0, false);
var _M0FP27xmatrix4core34block__resolve__one__level__parentN6recordS177 = new _M0TP27xmatrix4core21OneLevelPlacementPlan(1, 0);
var _M0FP27xmatrix4core34block__resolve__one__level__parentN6recordS178 = new _M0TP27xmatrix4core21OneLevelPlacementPlan(0, 2);
var _M0FP27xmatrix4core24draft__plan__send__splitN6recordS127 = new _M0TP27xmatrix4core18DraftSendSplitPlan(0, 0, 0);
function _M0FP27xmatrix4core23tail__next__drop__epoch(epoch) {
  return BigInt.asUintN(64, epoch + 1n);
}
function _M0FP27xmatrix4core23tail__begin__read__mark(live, current_epoch) {
  return live ? current_epoch : 18446744073709551615n;
}
function _M0FP27xmatrix4core18tail__claim__epoch(mark_epoch, current_epoch) {
  return BigInt.asIntN(64, mark_epoch) >= BigInt.asIntN(64, 0n) && BigInt.asUintN(64, mark_epoch) === BigInt.asUintN(64, current_epoch) ? current_epoch : 18446744073709551615n;
}
function _M0FP27xmatrix4core20tail__is__contiguous(live, claimed_epoch, current_epoch) {
  return live && (BigInt.asIntN(64, claimed_epoch) >= BigInt.asIntN(64, 0n) && BigInt.asUintN(64, claimed_epoch) === BigInt.asUintN(64, current_epoch));
}
function _M0FP27xmatrix4core40scroll__bounded__layout__correction__x10(doc_top_delta_x10, relative_drift_x10) {
  return doc_top_delta_x10 > -5 && doc_top_delta_x10 < 5 ? 0 : doc_top_delta_x10 > 0 ? (relative_drift_x10 <= 0 ? 0 : relative_drift_x10 < doc_top_delta_x10 ? relative_drift_x10 : doc_top_delta_x10) : relative_drift_x10 >= 0 ? 0 : relative_drift_x10 > doc_top_delta_x10 ? relative_drift_x10 : doc_top_delta_x10;
}
function _M0FP27xmatrix4core28routing__clamp__observed__ms(observed_ms, now_ms, max_skew_ms) {
  return BigInt.asIntN(64, observed_ms) > BigInt.asIntN(64, BigInt.asUintN(64, now_ms + max_skew_ms)) ? _M0FP27xmatrix4core28routing__clamp__observed__msN6recordS11 : BigInt.asIntN(64, observed_ms) > BigInt.asIntN(64, now_ms) ? new _M0TP27xmatrix4core19ClampedObservedTime(true, now_ms) : new _M0TP27xmatrix4core19ClampedObservedTime(true, observed_ms);
}
function _M0FP27xmatrix4core23routing__window__expiry(observed_ms, now_ms, is_exhausted, has_reset, reset_ms, allowed_code, normal_max_age_ms, exhausted_max_age_ms) {
  if (has_reset && BigInt.asIntN(64, reset_ms) <= BigInt.asIntN(64, now_ms)) {
    return new _M0TP27xmatrix4core17QuotaWindowExpiry(false, reset_ms);
  } else {
    const reset_after_obs = has_reset && BigInt.asIntN(64, reset_ms) > BigInt.asIntN(64, observed_ms);
    const max_age = is_exhausted && (reset_after_obs && allowed_code !== 1) ? exhausted_max_age_ms : normal_max_age_ms;
    const cap = BigInt.asUintN(64, observed_ms + max_age);
    const expires_ms = reset_after_obs && BigInt.asIntN(64, reset_ms) < BigInt.asIntN(64, cap) ? reset_ms : cap;
    return new _M0TP27xmatrix4core17QuotaWindowExpiry(BigInt.asIntN(64, expires_ms) > BigInt.asIntN(64, now_ms), expires_ms);
  }
}
function _M0FP27xmatrix4core30routing__resolve__headroom__bp(allowed_code, has_account, account_min_bp, has_scoped, scoped_min_bp, has_hold, served_floor_bp) {
  if (allowed_code === 2 || has_hold) {
    return 0;
  } else {
    const acct = !has_account ? 10000 : allowed_code === 1 && account_min_bp < served_floor_bp ? served_floor_bp : account_min_bp;
    const scoped = has_scoped ? scoped_min_bp : 10000;
    return acct < scoped ? acct : scoped;
  }
}
function _M0FP27xmatrix4core30routing__quota__verdict__state(has_obs, expires_ms, now_ms, value_bp) {
  return !has_obs || BigInt.asIntN(64, expires_ms) <= BigInt.asIntN(64, now_ms) ? 0 : value_bp > 0 ? 1 : 2;
}
function _M0FP27xmatrix4core34quota__classify__handoff__precheck(is_usage_limit, is_quota_exhausted, has_explicit_placement) {
  if (is_usage_limit) {
    return _M0FP27xmatrix4core34quota__classify__handoff__precheckN6recordS40;
  } else {
    if (is_quota_exhausted) {
      const code = has_explicit_placement ? 2 : 1;
      return new _M0TP27xmatrix4core23HandoffPrecheckDecision(true, code, true);
    } else {
      const code = has_explicit_placement ? 3 : 4;
      return new _M0TP27xmatrix4core23HandoffPrecheckDecision(true, code, false);
    }
  }
}
function _M0FP27xmatrix4core38quota__detect__harness__account__delta(prev_has_acct, next_has_acct, accts_differ, prev_login, next_login, next_installed, next_quota_permitted) {
  const switched_account = prev_has_acct && (next_has_acct && accts_differ);
  const signed_out = prev_login === 1 && next_login === 2;
  const signed_back_in = prev_login === 2 && next_login === 1;
  const changed = switched_account || (signed_out || signed_back_in);
  const should_probe = changed && (next_installed && (next_login !== 2 && next_quota_permitted));
  return new _M0TP27xmatrix4core19HarnessAccountDelta(changed, should_probe);
}
function _M0FP27xmatrix4core25quota__daemon__cache__hit(force, has_cached, keys_match, fresh) {
  return !force && (has_cached && (keys_match && fresh));
}
function _M0FP27xmatrix4core28quota__daemon__probe__commit(keys_match, gens_match, force, attempt) {
  return keys_match && gens_match ? 1 : gens_match && (!keys_match && (force && attempt === 0)) ? 2 : 0;
}
function _M0FP27xmatrix4core37quota__can__reconcile__handoff__retry(is_verifying, now, verify_until, has_obs, obs_at, fence_at, remaining) {
  return is_verifying && (BigInt.asIntN(64, now) <= BigInt.asIntN(64, verify_until) && (has_obs && (BigInt.asIntN(64, obs_at) > BigInt.asIntN(64, fence_at) && remaining > 0)));
}
function _M0FP27xmatrix4core23pr__review__next__state(prev_state, verdict_code) {
  return verdict_code === 1 ? 3 : verdict_code === 2 ? 2 : verdict_code === 3 ? 1 : prev_state;
}
function _M0FP27xmatrix4core23pr__review__badge__kind(review_state, pending_count) {
  return review_state === 4 ? 0 : pending_count > 0 ? 1 : review_state === 1 ? 2 : review_state === 2 ? 3 : 4;
}
function _M0FP27xmatrix4core24pr__is__terminal__status(status_code) {
  return status_code >= 3 && status_code <= 5;
}
function _M0FP27xmatrix4core16pr__status__rank(status_code) {
  return status_code === 0 ? 1 : status_code === 1 || status_code === 2 ? 2 : status_code === 3 || status_code === 4 ? 3 : 4;
}
function _M0FP27xmatrix4core25position__clamp__max__len(requested, hard_max) {
  return requested < 1 ? 1 : requested > hard_max ? hard_max : requested;
}
function _M0FP27xmatrix4core22position__base62__rank(code) {
  return code >= 48 && code <= 57 ? code - 48 | 0 : code >= 65 && code <= 90 ? (code - 65 | 0) + 10 | 0 : code >= 97 && code <= 122 ? (code - 97 | 0) + 36 | 0 : -1;
}
function _M0FP27xmatrix4core20position__mid__digit(a, b) {
  return (b - a | 0) > 1 ? a + 1 | 0 : -1;
}
function _M0FP27xmatrix4core27live__draft__valid__offsets(body_len, caret, has_sel_start, sel_start, has_sel_end, sel_end) {
  return caret < 0 || caret > body_len ? false : !has_sel_start && !has_sel_end ? true : has_sel_start && has_sel_end ? sel_start >= 0 && (sel_end >= sel_start && sel_end <= body_len) : false;
}
function _M0FP27xmatrix4core27live__draft__valid__anchors(is_edit, has_block, has_after, has_under) {
  return is_edit ? has_block && (!has_after && !has_under) : !has_block && !(has_after && has_under);
}
function _M0FP27xmatrix4core30live__draft__valid__timestamps(active, updated_at, has_created, created_at, has_expires, expires_at) {
  return BigInt.asIntN(64, updated_at) < BigInt.asIntN(64, 0n) ? false : has_created && (BigInt.asIntN(64, created_at) < BigInt.asIntN(64, 0n) || BigInt.asIntN(64, created_at) > BigInt.asIntN(64, updated_at)) ? false : !(has_expires && (!active || BigInt.asIntN(64, expires_at) < BigInt.asIntN(64, updated_at)));
}
function _M0FP27xmatrix4core30live__draft__effective__expiry(updated_at, has_expires, expires_at, ttl_ms) {
  return has_expires ? expires_at : BigInt.asUintN(64, updated_at + ttl_ms);
}
function _M0FP27xmatrix4core24live__draft__is__expired(now, updated_at, has_expires, expires_at, ttl_ms) {
  return BigInt.asIntN(64, now) >= BigInt.asIntN(64, has_expires ? expires_at : BigInt.asUintN(64, updated_at + ttl_ms));
}
function _M0FP27xmatrix4core25history__plan__compaction(total_len, has_older, max_messages, is_pinned) {
  return is_pinned || total_len <= max_messages ? new _M0TP27xmatrix4core21HistoryCompactionPlan(0, total_len, has_older) : new _M0TP27xmatrix4core21HistoryCompactionPlan(total_len - max_messages | 0, max_messages, true);
}
function _M0FP27xmatrix4core31history__should__retain__window(is_pinned, msg_count, now, cached_at, max_age_ms) {
  return is_pinned || msg_count > 0 && BigInt.asIntN(64, BigInt.asUintN(64, now - cached_at)) <= BigInt.asIntN(64, max_age_ms);
}
function _M0FP27xmatrix4core25history__can__apply__edit(held_recalled, edit_ts_valid, edit_ts, held_edit_ts_valid, held_edit_ts) {
  return held_recalled || !edit_ts_valid ? false : !(held_edit_ts_valid && BigInt.asIntN(64, held_edit_ts) > BigInt.asIntN(64, edit_ts));
}
function _M0FP27xmatrix4core30history__merge__recall__winner(held_recalled, incoming_recalled) {
  return incoming_recalled ? 1 : held_recalled ? 2 : 0;
}
function _M0FP27xmatrix4core20draft__clamp__cursor(cursor, text_len) {
  return cursor < 0 ? 0 : cursor > text_len ? text_len : cursor;
}
function _M0FP27xmatrix4core24draft__plan__send__split(draft_len, cursor, has_snapshot, snapshot_len, is_prefix) {
  const clamped = cursor < 0 ? 0 : cursor > draft_len ? draft_len : cursor;
  if (!has_snapshot) {
    return _M0FP27xmatrix4core24draft__plan__send__splitN6recordS127;
  } else {
    if (is_prefix) {
      const rem_len = draft_len - snapshot_len | 0;
      const rem_cursor = clamped > snapshot_len ? clamped - snapshot_len | 0 : 0;
      return new _M0TP27xmatrix4core18DraftSendSplitPlan(snapshot_len, rem_len, rem_cursor);
    } else {
      return new _M0TP27xmatrix4core18DraftSendSplitPlan(0, draft_len, clamped);
    }
  }
}
function _M0FP27xmatrix4core39draft__should__clear__reply__on__recall(has_reply_target, same_message_id) {
  return has_reply_target && same_message_id;
}
function _M0FP27xmatrix4core37draft__normalize__write__target__mode(has_reply_target, mode_code) {
  return !has_reply_target ? 0 : mode_code === 1 || mode_code === 2 ? mode_code : 0;
}
function _M0FP27xmatrix4core28draft__plan__mention__insert(draft_len, cursor, target_len, needs_leading_space) {
  const split_at = cursor < 0 ? 0 : cursor > draft_len ? draft_len : cursor;
  const lead = needs_leading_space ? 1 : 0;
  const inserted_len = ((lead + 1 | 0) + target_len | 0) + 1 | 0;
  return new _M0TP27xmatrix4core22DraftMentionInsertPlan(split_at, split_at + inserted_len | 0);
}
function _M0FP27xmatrix4core30cursor__is__offscreen__notable(verb, is_user) {
  return verb !== 0 && !(is_user && verb === 1);
}
function _M0FP27xmatrix4core27cursor__offscreen__priority(waiting_on_viewer, verb, active) {
  return waiting_on_viewer ? 5 : verb === 4 || verb === 5 ? 4 : verb === 2 || verb === 3 ? 3 : active ? 2 : 1;
}
function _M0FP27xmatrix4core24cursor__viewport__bucket(top, bottom, vp_top, vp_bottom) {
  return bottom < vp_top ? 0 : top > vp_bottom ? 2 : top < (vp_top - 2 | 0) && bottom > (vp_top + 4 | 0) ? 3 : 1;
}
function _M0FP27xmatrix4core25cursor__ink__span__bounds(cur_len, prefix, suffix) {
  const span_start = prefix >= 4 ? prefix : 0;
  const span_end = suffix >= 4 && (cur_len - suffix | 0) >= span_start ? cur_len - suffix | 0 : cur_len;
  return new _M0TP27xmatrix4core7InkSpan(span_start, span_end);
}
function _M0FP27xmatrix4core24cursor__clamp__anchor__x(desired, width, avail_width) {
  const max_x = avail_width > width ? avail_width - width | 0 : 0;
  return desired < 0 ? 0 : desired > max_x ? max_x : desired;
}
function _M0FP27xmatrix4core21compat__compare__core(a_maj, a_min, a_pat, b_maj, b_min, b_pat) {
  return BigInt.asIntN(64, a_maj) < BigInt.asIntN(64, b_maj) ? -1 : BigInt.asIntN(64, a_maj) > BigInt.asIntN(64, b_maj) ? 1 : BigInt.asIntN(64, a_min) < BigInt.asIntN(64, b_min) ? -1 : BigInt.asIntN(64, a_min) > BigInt.asIntN(64, b_min) ? 1 : BigInt.asIntN(64, a_pat) < BigInt.asIntN(64, b_pat) ? -1 : BigInt.asIntN(64, a_pat) > BigInt.asIntN(64, b_pat) ? 1 : 0;
}
function _M0FP27xmatrix4core37compat__compare__prerelease__presence(a_has_pre, b_has_pre) {
  return !a_has_pre && b_has_pre ? 1 : a_has_pre && !b_has_pre ? -1 : 0;
}
function _M0FP27xmatrix4core21compat__admit__client(identity_valid, protocol_matches, version_cmp_valid, version_cmp) {
  return !identity_valid ? 1 : !protocol_matches ? 2 : !version_cmp_valid || version_cmp < 0 ? 3 : 0;
}
function _M0FP27xmatrix4core34block__resolve__one__level__parent(is_under, target_has_parent) {
  if (is_under) {
    const kind = target_has_parent ? 1 : 2;
    return new _M0TP27xmatrix4core21OneLevelPlacementPlan(kind, kind);
  } else {
    return target_has_parent ? _M0FP27xmatrix4core34block__resolve__one__level__parentN6recordS177 : _M0FP27xmatrix4core34block__resolve__one__level__parentN6recordS178;
  }
}
function _M0FP27xmatrix4core29block__resolve__reply__intent(has_edit, has_coalesced, has_under, has_after, has_default_under) {
  return has_edit ? 0 : has_coalesced ? 1 : has_under ? 2 : has_after ? 3 : has_default_under ? 4 : 5;
}
function _M0FP27xmatrix4core27attention__is__active__verb(verb) {
  return verb !== 0;
}
function _M0FP27xmatrix4core25attention__is__busy__verb(verb) {
  return verb >= 3 && verb <= 6;
}
function _M0FP27xmatrix4core37attention__resolve__continuous__since(has_explicit_since, explicit_since, has_prev, same_container, prev_verb, next_verb, prev_since, now_ms) {
  return has_explicit_since ? explicit_since : !has_prev || (!same_container || (prev_verb === 0 || next_verb === 0)) ? now_ms : prev_verb === 6 && next_verb !== 6 || prev_verb !== 6 && next_verb === 6 ? now_ms : prev_since;
}
function _M0FP27xmatrix4core24attention__decide__focus(has_prev, same_container, same_block, prev_verb, prev_since, next_verb, soft_read, has_resolved_block, has_explicit_since, explicit_since, now_ms) {
  const prev_busy = prev_verb >= 3 && prev_verb <= 6;
  if (soft_read && (next_verb === 1 && (has_prev && (same_container && (same_block && prev_busy))))) {
    return new _M0TP27xmatrix4core22AttentionFocusDecision(1, prev_since, false);
  } else {
    if (next_verb === 0) {
      if (!has_resolved_block) {
        return new _M0TP27xmatrix4core22AttentionFocusDecision(0, now_ms, false);
      } else {
        const s = has_explicit_since ? explicit_since : now_ms;
        return new _M0TP27xmatrix4core22AttentionFocusDecision(2, s, false);
      }
    } else {
      const s = _M0FP27xmatrix4core37attention__resolve__continuous__since(has_explicit_since, explicit_since, has_prev, same_container, prev_verb, next_verb, prev_since, now_ms);
      return new _M0TP27xmatrix4core22AttentionFocusDecision(3, s, next_verb === 6);
    }
  }
}
function _M0FP27xmatrix4core23attention__decide__rest(has_prev, has_input_container, same_container, has_resolved_actor, has_resolved_container, has_resolved_block) {
  return has_input_container && (has_prev && !same_container) ? 1 : !has_resolved_actor || (!has_resolved_container || !has_resolved_block) ? 0 : 2;
}
function _M0FP27xmatrix4core29attention__leave__keeps__prev(has_prev, has_target_container, same_container) {
  return has_prev && (has_target_container && !same_container);
}
function _M0FP27xmatrix4core32attention__classify__locus__diff(has_prev, has_next, same_container) {
  return !has_prev && !has_next ? 0 : has_prev && !has_next ? 1 : has_prev && (has_next && !same_container) ? 2 : 3;
}
function _M0FP27xmatrix4core42attention__should__keep__channel__presence(verb, is_agent, has_block) {
  return verb !== 0 || is_agent && has_block;
}
function _M0FP27xmatrix4core30attention__is__presence__alive(is_user, now, since, ttl_ms) {
  return !is_user ? true : BigInt.asIntN(64, BigInt.asUintN(64, now - since)) < BigInt.asIntN(64, ttl_ms);
}
export { _M0FP27xmatrix4core23tail__next__drop__epoch as tail_next_drop_epoch, _M0FP27xmatrix4core23tail__begin__read__mark as tail_begin_read_mark, _M0FP27xmatrix4core18tail__claim__epoch as tail_claim_epoch, _M0FP27xmatrix4core20tail__is__contiguous as tail_is_contiguous, _M0FP27xmatrix4core40scroll__bounded__layout__correction__x10 as scroll_bounded_layout_correction_x10, _M0FP27xmatrix4core28routing__clamp__observed__ms as routing_clamp_observed_ms, _M0FP27xmatrix4core23routing__window__expiry as routing_window_expiry, _M0FP27xmatrix4core30routing__resolve__headroom__bp as routing_resolve_headroom_bp, _M0FP27xmatrix4core30routing__quota__verdict__state as routing_quota_verdict_state, _M0FP27xmatrix4core34quota__classify__handoff__precheck as quota_classify_handoff_precheck, _M0FP27xmatrix4core38quota__detect__harness__account__delta as quota_detect_harness_account_delta, _M0FP27xmatrix4core25quota__daemon__cache__hit as quota_daemon_cache_hit, _M0FP27xmatrix4core28quota__daemon__probe__commit as quota_daemon_probe_commit, _M0FP27xmatrix4core37quota__can__reconcile__handoff__retry as quota_can_reconcile_handoff_retry, _M0FP27xmatrix4core23pr__review__next__state as pr_review_next_state, _M0FP27xmatrix4core23pr__review__badge__kind as pr_review_badge_kind, _M0FP27xmatrix4core24pr__is__terminal__status as pr_is_terminal_status, _M0FP27xmatrix4core16pr__status__rank as pr_status_rank, _M0FP27xmatrix4core25position__clamp__max__len as position_clamp_max_len, _M0FP27xmatrix4core22position__base62__rank as position_base62_rank, _M0FP27xmatrix4core20position__mid__digit as position_mid_digit, _M0FP27xmatrix4core27live__draft__valid__offsets as live_draft_valid_offsets, _M0FP27xmatrix4core27live__draft__valid__anchors as live_draft_valid_anchors, _M0FP27xmatrix4core30live__draft__valid__timestamps as live_draft_valid_timestamps, _M0FP27xmatrix4core30live__draft__effective__expiry as live_draft_effective_expiry, _M0FP27xmatrix4core24live__draft__is__expired as live_draft_is_expired, _M0FP27xmatrix4core25history__plan__compaction as history_plan_compaction, _M0FP27xmatrix4core31history__should__retain__window as history_should_retain_window, _M0FP27xmatrix4core25history__can__apply__edit as history_can_apply_edit, _M0FP27xmatrix4core30history__merge__recall__winner as history_merge_recall_winner, _M0FP27xmatrix4core20draft__clamp__cursor as draft_clamp_cursor, _M0FP27xmatrix4core24draft__plan__send__split as draft_plan_send_split, _M0FP27xmatrix4core39draft__should__clear__reply__on__recall as draft_should_clear_reply_on_recall, _M0FP27xmatrix4core37draft__normalize__write__target__mode as draft_normalize_write_target_mode, _M0FP27xmatrix4core28draft__plan__mention__insert as draft_plan_mention_insert, _M0FP27xmatrix4core30cursor__is__offscreen__notable as cursor_is_offscreen_notable, _M0FP27xmatrix4core27cursor__offscreen__priority as cursor_offscreen_priority, _M0FP27xmatrix4core24cursor__viewport__bucket as cursor_viewport_bucket, _M0FP27xmatrix4core25cursor__ink__span__bounds as cursor_ink_span_bounds, _M0FP27xmatrix4core24cursor__clamp__anchor__x as cursor_clamp_anchor_x, _M0FP27xmatrix4core21compat__compare__core as compat_compare_core, _M0FP27xmatrix4core37compat__compare__prerelease__presence as compat_compare_prerelease_presence, _M0FP27xmatrix4core21compat__admit__client as compat_admit_client, _M0FP27xmatrix4core34block__resolve__one__level__parent as block_resolve_one_level_parent, _M0FP27xmatrix4core29block__resolve__reply__intent as block_resolve_reply_intent, _M0FP27xmatrix4core27attention__is__active__verb as attention_is_active_verb, _M0FP27xmatrix4core25attention__is__busy__verb as attention_is_busy_verb, _M0FP27xmatrix4core37attention__resolve__continuous__since as attention_resolve_continuous_since, _M0FP27xmatrix4core24attention__decide__focus as attention_decide_focus, _M0FP27xmatrix4core23attention__decide__rest as attention_decide_rest, _M0FP27xmatrix4core29attention__leave__keeps__prev as attention_leave_keeps_prev, _M0FP27xmatrix4core32attention__classify__locus__diff as attention_classify_locus_diff, _M0FP27xmatrix4core42attention__should__keep__channel__presence as attention_should_keep_channel_presence, _M0FP27xmatrix4core30attention__is__presence__alive as attention_is_presence_alive }
