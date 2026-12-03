///|
/// Verified Channel transient live block draft validation & TTL expiry algebra.
///
/// Proves:
///   - Caret and optional selection offsets stay strictly within `[0, body_len]` with `start <= end`.
///   - Anchor exclusivity: `edit` requires `blockId` and forbids insert anchors;
///     `insert` forbids `blockId` and forbids setting both `afterBlockId` and `underBlockId`.
///   - Timestamp invariants: `0 <= createdAt <= updatedAt <= expiresAt`, and inactive drafts
///     never carry `expiresAt`.
///   - TTL expiry monotonicity: effective expiry is always `>= updatedAt`, and `now < updatedAt`
///     is never expired.

///|
#export_name("live_draft_valid_offsets")
pub fn live_draft_valid_offsets(
  body_len : Int,
  caret : Int,
  has_sel_start : Bool,
  sel_start : Int,
  has_sel_end : Bool,
  sel_end : Int,
) -> Bool where {
  proof_require: body_len >= 0,
  proof_ensure: res => if caret < 0 || caret > body_len {
    !res
  } else if !has_sel_start && !has_sel_end {
    res
  } else if !(has_sel_start && has_sel_end) {
    !res
  } else {
    res == (sel_start >= 0 && sel_end >= sel_start && sel_end <= body_len)
  },
} {
  if caret < 0 || caret > body_len {
    false
  } else if !has_sel_start && !has_sel_end {
    true
  } else if has_sel_start && has_sel_end {
    sel_start >= 0 && sel_end >= sel_start && sel_end <= body_len
  } else {
    false
  }
}

///|
#export_name("live_draft_valid_anchors")
pub fn live_draft_valid_anchors(
  is_edit : Bool,
  has_block : Bool,
  has_after : Bool,
  has_under : Bool,
) -> Bool where {
  proof_ensure: res => if is_edit {
    res == (has_block && !has_after && !has_under)
  } else {
    res == (!has_block && !(has_after && has_under))
  },
} {
  if is_edit {
    has_block && !has_after && !has_under
  } else {
    !has_block && !(has_after && has_under)
  }
}

///|
#export_name("live_draft_valid_timestamps")
pub fn live_draft_valid_timestamps(
  active : Bool,
  updated_at : Int64,
  has_created : Bool,
  created_at : Int64,
  has_expires : Bool,
  expires_at : Int64,
) -> Bool where {
  proof_ensure: res => if updated_at < 0L {
    !res
  } else if !active && has_expires {
    !res
  } else if has_created && created_at < 0L {
    !res
  } else if has_created && created_at > updated_at {
    !res
  } else if has_expires && expires_at < updated_at {
    !res
  } else {
    res
  },
} {
  if updated_at < 0L {
    false
  } else if has_created && (created_at < 0L || created_at > updated_at) {
    false
  } else if has_expires && (!active || expires_at < updated_at) {
    false
  } else {
    true
  }
}

///|
#export_name("live_draft_effective_expiry")
pub fn live_draft_effective_expiry(
  updated_at : Int64,
  has_expires : Bool,
  expires_at : Int64,
  ttl_ms : Int64,
) -> Int64 where {
  proof_require: updated_at >= 0L,
  proof_require: ttl_ms > 0L,
  proof_require: if has_expires { expires_at >= updated_at } else { true },
  proof_ensure: res => res >= updated_at,
} {
  if has_expires {
    expires_at
  } else {
    updated_at + ttl_ms
  }
}

///|
#export_name("live_draft_is_expired")
pub fn live_draft_is_expired(
  now : Int64,
  updated_at : Int64,
  has_expires : Bool,
  expires_at : Int64,
  ttl_ms : Int64,
) -> Bool where {
  proof_require: updated_at >= 0L,
  proof_require: ttl_ms > 0L,
  proof_require: if has_expires { expires_at >= updated_at } else { true },
  proof_ensure: res => if now < updated_at { !res } else { true },
} {
  now >= live_draft_effective_expiry(updated_at, has_expires, expires_at, ttl_ms)
}
