///|
/// Verified Channel history book compaction & edit timestamp monotonicity algebra.
///
/// Proves:
///   - A pinned channel window is NEVER trimmed or evicted by compaction.
///   - Unpinned compaction satisfies conservation (`drop_count + kept_len == total_len`),
///     boundedness (`kept_len <= max_messages`), and `has_older` monotonicity.
///   - History live edits NEVER mutate recalled messages, NEVER accept invalid/missing
///     timestamps (fixing the `held > NaN === false` edge case), and NEVER roll back to
///     an older `editedAt`.
///   - Recall is strictly absorbing during history merge.

///|
pub(all) struct HistoryCompactionPlan {
  drop_count : Int
  kept_len : Int
  next_has_older : Bool
}

///|
#export_name("history_plan_compaction")
pub fn history_plan_compaction(
  total_len : Int,
  has_older : Bool,
  max_messages : Int,
  is_pinned : Bool,
) -> HistoryCompactionPlan where {
  proof_require: total_len >= 0,
  proof_require: max_messages >= 1,
  proof_ensure: res => res.drop_count >= 0 && res.kept_len >= 0,
  proof_ensure: res => res.drop_count + res.kept_len == total_len,
  proof_ensure: res => if is_pinned {
    res.drop_count == 0 &&
    res.kept_len == total_len &&
    res.next_has_older == has_older
  } else {
    res.kept_len <= max_messages &&
    res.next_has_older == (has_older || total_len > max_messages)
  },
} {
  if is_pinned || total_len <= max_messages {
    { drop_count: 0, kept_len: total_len, next_has_older: has_older }
  } else {
    {
      drop_count: total_len - max_messages,
      kept_len: max_messages,
      next_has_older: true,
    }
  }
}

///|
#export_name("history_should_retain_window")
pub fn history_should_retain_window(
  is_pinned : Bool,
  msg_count : Int,
  now : Int64,
  cached_at : Int64,
  max_age_ms : Int64,
) -> Bool where {
  proof_require: msg_count >= 0,
  proof_require: max_age_ms >= 0L,
  proof_ensure: res => if is_pinned {
    res
  } else if msg_count == 0 {
    !res
  } else {
    res == (now - cached_at <= max_age_ms)
  },
} {
  is_pinned || (msg_count > 0 && now - cached_at <= max_age_ms)
}

///|
/// Guard for applying a live `editedAt` update onto a held history message.
/// Rejects recalled messages, missing/invalid (`NaN`) edit timestamps, and stale edits.
#export_name("history_can_apply_edit")
pub fn history_can_apply_edit(
  held_recalled : Bool,
  edit_ts_valid : Bool,
  edit_ts : Int64,
  held_edit_ts_valid : Bool,
  held_edit_ts : Int64,
) -> Bool where {
  proof_ensure: res => if held_recalled {
    !res
  } else if !edit_ts_valid {
    !res
  } else if held_edit_ts_valid && held_edit_ts > edit_ts {
    !res
  } else {
    res
  },
} {
  if held_recalled || !edit_ts_valid {
    false
  } else if held_edit_ts_valid && held_edit_ts > edit_ts {
    false
  } else {
    true
  }
}

///|
/// Recall absorption law during history merge:
///   0 = normal merge (neither recalled)
///   1 = incoming is recalled (wins immediately)
///   2 = held is recalled (recall is final; stale non-recalled incoming cannot resurrect it)
#export_name("history_merge_recall_winner")
pub fn history_merge_recall_winner(
  held_recalled : Bool,
  incoming_recalled : Bool,
) -> Int where {
  proof_ensure: res => res >= 0 && res <= 2,
  proof_ensure: res => if incoming_recalled {
    res == 1
  } else if held_recalled {
    res == 2
  } else {
    res == 0
  },
} {
  if incoming_recalled {
    1
  } else if held_recalled {
    2
  } else {
    0
  }
}

///|
/// Resolves `hasOlderMessages` when merging messages into the channel history
/// book. When neither caller nor held cache specifies `hasOlder`, a window whose
/// earliest message is already sequence 1 (`<= 1`) is at genesis and CANNOT have
/// older messages (preventing phantom `older-history-loader` vertical shift on
/// newly created channels).
#export_name("history_resolve_has_older")
pub fn history_resolve_has_older(
  has_explicit : Bool,
  explicit_has_older : Bool,
  has_held : Bool,
  held_has_older : Bool,
  has_first_sequence : Bool,
  first_sequence : Int,
) -> Bool where {
  proof_ensure: res => if has_explicit {
    res == explicit_has_older
  } else if has_held {
    res == held_has_older
  } else if has_first_sequence && first_sequence <= 1 {
    !res
  } else {
    res
  },
} {
  if has_explicit {
    explicit_has_older
  } else if has_held {
    held_has_older
  } else if has_first_sequence && first_sequence <= 1 {
    false
  } else {
    true
  }
}
