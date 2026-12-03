///|
/// Verified Composer `DraftBook` pure algebra.
///
/// Proves:
///   - Cursor clamping is total (`0 <= cursor <= text_len`) and idempotent.
///   - Send conservation split (`plan_send_split`): never drops user text typed mid-send
///     and always keeps `remaining_cursor` in `[0, remaining_len]`.
///   - Recall clears `replyTarget` if and only if the recalled message IS the reply target.
///   - `writeTargetMode` never dangles when `replyTarget` is absent.
///   - Mention insertion preserves total text length and bounds `next_cursor`.

///|
#export_name("draft_clamp_cursor")
pub fn draft_clamp_cursor(cursor : Int, text_len : Int) -> Int where {
  proof_require: text_len >= 0,
  proof_ensure: res => res >= 0 && res <= text_len,
  proof_ensure: res => if cursor >= 0 && cursor <= text_len {
    res == cursor
  } else {
    true
  },
} {
  if cursor < 0 {
    0
  } else if cursor > text_len {
    text_len
  } else {
    cursor
  }
}

///|
pub(all) struct DraftSendSplitPlan {
  remaining_offset : Int
  remaining_len : Int
  remaining_cursor : Int
}

///|
#export_name("draft_plan_send_split")
pub fn draft_plan_send_split(
  draft_len : Int,
  cursor : Int,
  has_snapshot : Bool,
  snapshot_len : Int,
  is_prefix : Bool,
) -> DraftSendSplitPlan where {
  proof_require: draft_len >= 0,
  proof_require: snapshot_len >= 0,
  proof_require: if is_prefix { snapshot_len <= draft_len } else { true },
  proof_ensure: res => res.remaining_offset >= 0 && res.remaining_len >= 0,
  // Send conservation: when snapshot exists, `remaining_offset + remaining_len == draft_len`.
  proof_ensure: res => res.remaining_offset + res.remaining_len ==
    (if !has_snapshot { 0 } else { draft_len }),
  // Non-prefix mid-send edits are preserved in full rather than truncated.
  proof_ensure: res => if has_snapshot && !is_prefix {
    res.remaining_offset == 0 && res.remaining_len == draft_len
  } else {
    true
  },
  // Remaining cursor always stays within `[0, remaining_len]`.
  proof_ensure: res => res.remaining_cursor >= 0 &&
    res.remaining_cursor <= res.remaining_len,
} {
  let clamped = draft_clamp_cursor(cursor, draft_len)
  if !has_snapshot {
    { remaining_offset: 0, remaining_len: 0, remaining_cursor: 0 }
  } else if is_prefix {
    let rem_len = draft_len - snapshot_len
    let rem_cursor = if clamped > snapshot_len {
      clamped - snapshot_len
    } else {
      0
    }
    {
      remaining_offset: snapshot_len,
      remaining_len: rem_len,
      remaining_cursor: rem_cursor,
    }
  } else {
    { remaining_offset: 0, remaining_len: draft_len, remaining_cursor: clamped }
  }
}

///|
#export_name("draft_should_clear_reply_on_recall")
pub fn draft_should_clear_reply_on_recall(
  has_reply_target : Bool,
  same_message_id : Bool,
) -> Bool where {
  proof_ensure: res => res == (has_reply_target && same_message_id),
} {
  has_reply_target && same_message_id
}

///|
/// Mode codes: 0 = null, 1 = "reply", 2 = "under".
#export_name("draft_normalize_write_target_mode")
pub fn draft_normalize_write_target_mode(
  has_reply_target : Bool,
  mode_code : Int,
) -> Int where {
  proof_ensure: res => res >= 0 && res <= 2,
  proof_ensure: res => if !has_reply_target { res == 0 } else { true },
} {
  if !has_reply_target {
    0
  } else if mode_code == 1 || mode_code == 2 {
    mode_code
  } else {
    0
  }
}

///|
pub(all) struct DraftMentionInsertPlan {
  split_at : Int
  next_cursor : Int
}

///|
#export_name("draft_plan_mention_insert")
pub fn draft_plan_mention_insert(
  draft_len : Int,
  cursor : Int,
  target_len : Int,
  needs_leading_space : Bool,
) -> DraftMentionInsertPlan where {
  proof_require: draft_len >= 0,
  proof_require: target_len >= 1,
  proof_ensure: res => res.split_at >= 0 && res.split_at <= draft_len,
  proof_ensure: res => res.next_cursor ==
    res.split_at + (if needs_leading_space { 1 } else { 0 }) + 1 + target_len + 1,
  proof_ensure: res => res.next_cursor > res.split_at,
} {
  let split_at = draft_clamp_cursor(cursor, draft_len)
  let lead = if needs_leading_space { 1 } else { 0 }
  let inserted_len = lead + 1 + target_len + 1
  { split_at, next_cursor: split_at + inserted_len }
}
