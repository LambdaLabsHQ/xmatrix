// Generated from packages/core-mbt/mbt via `node scripts/verify-moonbit.mjs --write`. Do not edit by hand.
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
function _M0TP27xmatrix4core22AttentionFocusDecision(param0, param1, param2) {
  this.action = param0;
  this.since = param1;
  this.keep_waiting_on = param2;
}
var _M0FP27xmatrix4core34quota__classify__handoff__precheckN6recordS9 = new _M0TP27xmatrix4core23HandoffPrecheckDecision(false, 0, false);
var _M0FP27xmatrix4core34block__resolve__one__level__parentN6recordS110 = new _M0TP27xmatrix4core21OneLevelPlacementPlan(1, 0);
var _M0FP27xmatrix4core34block__resolve__one__level__parentN6recordS111 = new _M0TP27xmatrix4core21OneLevelPlacementPlan(0, 2);
var _M0FP27xmatrix4core24draft__plan__send__splitN6recordS90 = new _M0TP27xmatrix4core18DraftSendSplitPlan(0, 0, 0);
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
function _M0FP27xmatrix4core34quota__classify__handoff__precheck(is_usage_limit, is_quota_exhausted, has_explicit_placement) {
  if (is_usage_limit) {
    return _M0FP27xmatrix4core34quota__classify__handoff__precheckN6recordS9;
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
    return _M0FP27xmatrix4core24draft__plan__send__splitN6recordS90;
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
function _M0FP27xmatrix4core34block__resolve__one__level__parent(is_under, target_has_parent) {
  if (is_under) {
    const kind = target_has_parent ? 1 : 2;
    return new _M0TP27xmatrix4core21OneLevelPlacementPlan(kind, kind);
  } else {
    return target_has_parent ? _M0FP27xmatrix4core34block__resolve__one__level__parentN6recordS110 : _M0FP27xmatrix4core34block__resolve__one__level__parentN6recordS111;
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
export { _M0FP27xmatrix4core23tail__next__drop__epoch as tail_next_drop_epoch, _M0FP27xmatrix4core23tail__begin__read__mark as tail_begin_read_mark, _M0FP27xmatrix4core18tail__claim__epoch as tail_claim_epoch, _M0FP27xmatrix4core20tail__is__contiguous as tail_is_contiguous, _M0FP27xmatrix4core34quota__classify__handoff__precheck as quota_classify_handoff_precheck, _M0FP27xmatrix4core38quota__detect__harness__account__delta as quota_detect_harness_account_delta, _M0FP27xmatrix4core25quota__daemon__cache__hit as quota_daemon_cache_hit, _M0FP27xmatrix4core28quota__daemon__probe__commit as quota_daemon_probe_commit, _M0FP27xmatrix4core37quota__can__reconcile__handoff__retry as quota_can_reconcile_handoff_retry, _M0FP27xmatrix4core25position__clamp__max__len as position_clamp_max_len, _M0FP27xmatrix4core22position__base62__rank as position_base62_rank, _M0FP27xmatrix4core20position__mid__digit as position_mid_digit, _M0FP27xmatrix4core27live__draft__valid__offsets as live_draft_valid_offsets, _M0FP27xmatrix4core27live__draft__valid__anchors as live_draft_valid_anchors, _M0FP27xmatrix4core30live__draft__valid__timestamps as live_draft_valid_timestamps, _M0FP27xmatrix4core30live__draft__effective__expiry as live_draft_effective_expiry, _M0FP27xmatrix4core24live__draft__is__expired as live_draft_is_expired, _M0FP27xmatrix4core25history__plan__compaction as history_plan_compaction, _M0FP27xmatrix4core31history__should__retain__window as history_should_retain_window, _M0FP27xmatrix4core25history__can__apply__edit as history_can_apply_edit, _M0FP27xmatrix4core30history__merge__recall__winner as history_merge_recall_winner, _M0FP27xmatrix4core20draft__clamp__cursor as draft_clamp_cursor, _M0FP27xmatrix4core24draft__plan__send__split as draft_plan_send_split, _M0FP27xmatrix4core39draft__should__clear__reply__on__recall as draft_should_clear_reply_on_recall, _M0FP27xmatrix4core37draft__normalize__write__target__mode as draft_normalize_write_target_mode, _M0FP27xmatrix4core28draft__plan__mention__insert as draft_plan_mention_insert, _M0FP27xmatrix4core34block__resolve__one__level__parent as block_resolve_one_level_parent, _M0FP27xmatrix4core29block__resolve__reply__intent as block_resolve_reply_intent, _M0FP27xmatrix4core27attention__is__active__verb as attention_is_active_verb, _M0FP27xmatrix4core25attention__is__busy__verb as attention_is_busy_verb, _M0FP27xmatrix4core37attention__resolve__continuous__since as attention_resolve_continuous_since, _M0FP27xmatrix4core24attention__decide__focus as attention_decide_focus, _M0FP27xmatrix4core23attention__decide__rest as attention_decide_rest, _M0FP27xmatrix4core29attention__leave__keeps__prev as attention_leave_keeps_prev, _M0FP27xmatrix4core32attention__classify__locus__diff as attention_classify_locus_diff, _M0FP27xmatrix4core42attention__should__keep__channel__presence as attention_should_keep_channel_presence, _M0FP27xmatrix4core30attention__is__presence__alive as attention_is_presence_alive }
