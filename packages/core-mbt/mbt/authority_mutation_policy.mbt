///|
/// Formally verified Message Tombstone / Permanent Deletion authorization and
/// Cross-Space Read Grant lifecycle algebra.
///
/// Proved invariants (TM1-TM4, CS1-CS4) via Z3 (`moon prove`):
///   TM1. Non-author removal of a streaming block is ALWAYS rejected (`verdict = 2`).
///   TM2. Non-author removal of a non-prose block is ALWAYS rejected for non-users
///        (`verdict = 3`) and requires escalated author/admin access (`verdict = 1`) for users.
///   TM3. Original authors and collaborative prose removals pass with `coedit_or_admin` (`verdict = 0`).
///   TM4. Cross-author recall/delete ALWAYS records a block revision for auditability.
///   CS1. Pending or approved cross-Space grants past expiry evaluate to `expired` (4);
///        terminal statuses (`denied`, `revoked`, `expired`) are strictly immutable.
///   CS2. Revoke is idempotent on `revoked`, transitions `approved -> revoked`, and
///        rejects all other states (`reject_not_active`).
///   CS3. Approve/deny never reopen terminal grants, and approve NEVER widens a
///        `channel` scope request to `space` (`reject_scope_widening`).
///   CS4. Approve/deny idempotency holds iff status already matches target (and scope matches on approve).

///|
/// Tombstone mutation verdicts:
///   0 = allow_coedit_or_admin
///   1 = allow_author_escalated
///   2 = reject_streaming (HTTP 409 block_streaming)
///   3 = reject_not_editable (HTTP 409 message_not_editable)
pub(all) struct TombstoneMutationGate {
  verdict : Int
  record_block_revision : Bool
}

///|
#export_name("tombstone_mutation_gate")
pub fn tombstone_mutation_gate(
  is_original_author : Bool,
  is_streaming : Bool,
  is_collaboratively_editable : Bool,
  actor_is_user : Bool,
  revisions_flag_enabled : Bool,
) -> TombstoneMutationGate where {
  // TM1-TM3: Exact authorization & streaming fence partition.
  proof_ensure: res => if is_original_author {
    res.verdict == 0
  } else if is_streaming {
    res.verdict == 2
  } else if is_collaboratively_editable {
    res.verdict == 0
  } else if actor_is_user {
    res.verdict == 1
  } else {
    res.verdict == 3
  },
  // TM4: Cross-author removal ALWAYS persists a block revision.
  proof_ensure: res => res.record_block_revision == (revisions_flag_enabled ||
  !is_original_author),
} {
  let verdict = if is_original_author {
    0
  } else if is_streaming {
    2
  } else if is_collaboratively_editable {
    0
  } else if actor_is_user {
    1
  } else {
    3
  }
  let record_block_revision = revisions_flag_enabled || !is_original_author
  { verdict, record_block_revision }
}

///|
/// Cross-Space grant status codes:
///   0 = pending
///   1 = approved
///   2 = denied
///   3 = revoked
///   4 = expired
#export_name("cross_space_grant_effective_status")
pub fn cross_space_grant_effective_status(
  stored_status : Int,
  is_expired : Bool,
) -> Int where {
  proof_require: stored_status >= 0 && stored_status <= 4,
  // CS1: Open rows past expiry read as expired; terminal states never mutate.
  proof_ensure: eff => eff >= 0 &&
  eff <= 4 &&
  (if (stored_status == 0 || stored_status == 1) && is_expired {
    eff == 4
  } else {
    eff == stored_status
  }),
} {
  if (stored_status == 0 || stored_status == 1) && is_expired {
    4
  } else {
    stored_status
  }
}

///|
/// Cross-Space grant decision outcomes:
///   0 = idempotent
///   1 = apply
///   2 = reject_not_active (HTTP 409)
///   3 = reject_not_pending (HTTP 409)
///   4 = reject_scope_widening (HTTP 400)
pub(all) struct CrossSpaceGrantDecision {
  outcome : Int
  next_status : Int
}

///|
/// Action codes:
///   0 = approve
///   1 = deny
///   2 = revoke
#export_name("cross_space_grant_decide")
pub fn cross_space_grant_decide(
  current_status : Int,
  action : Int,
  scope_matches : Bool,
  widens_channel_to_space : Bool,
) -> CrossSpaceGrantDecision where {
  proof_require: current_status >= 0 &&
  current_status <= 4 &&
  action >= 0 &&
  action <= 2,
  // CS2: Revoke is idempotent on revoked, ends approved, rejects all other states.
  proof_ensure: res => action != 2 ||
  (if current_status == 3 {
    res.outcome == 0 && res.next_status == 3
  } else if current_status == 1 {
    res.outcome == 1 && res.next_status == 3
  } else {
    res.outcome == 2 && res.next_status == current_status
  }),
  // CS3: Deny is idempotent on denied, closes pending, never reopens approved/revoked/expired.
  proof_ensure: res => action != 1 ||
  (if current_status == 2 {
    res.outcome == 0 && res.next_status == 2
  } else if current_status == 0 {
    res.outcome == 1 && res.next_status == 2
  } else {
    res.outcome == 3 && res.next_status == current_status
  }),
  // CS4: Approve is idempotent on matching approved, never reopens terminal states, never widens channel -> space.
  proof_ensure: res => action != 0 ||
  (if current_status == 1 && scope_matches {
    res.outcome == 0 && res.next_status == 1
  } else if current_status != 0 {
    res.outcome == 3 && res.next_status == current_status
  } else if widens_channel_to_space {
    res.outcome == 4 && res.next_status == 0
  } else {
    res.outcome == 1 && res.next_status == 1
  }),
} {
  if action == 2 {
    if current_status == 3 {
      { outcome: 0, next_status: 3 }
    } else if current_status == 1 {
      { outcome: 1, next_status: 3 }
    } else {
      { outcome: 2, next_status: current_status }
    }
  } else if action == 1 {
    if current_status == 2 {
      { outcome: 0, next_status: 2 }
    } else if current_status == 0 {
      { outcome: 1, next_status: 2 }
    } else {
      { outcome: 3, next_status: current_status }
    }
  } else if current_status == 1 && scope_matches {
    { outcome: 0, next_status: 1 }
  } else if current_status != 0 {
    { outcome: 3, next_status: current_status }
  } else if widens_channel_to_space {
    { outcome: 4, next_status: 0 }
  } else {
    { outcome: 1, next_status: 1 }
  }
}
