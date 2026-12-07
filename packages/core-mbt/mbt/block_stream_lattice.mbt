// Formal Monotonic Semilattice & Single-Writer DO Stream Algebra for unified
// Agent + Human Channel block streaming (`block_stream_v1`).
// Proved universally by Z3 via `moon prove --deny-warn`.
//
// Core model (strictly unidirectional flow):
//   Writers (Human Yjs / Agent single stream) -> Single In-Memory DO Object
//   (`ChannelBlockSession`) -> (1) Live fanout `(entityVersion, liveRev)` to
//   viewers & co-editors + (2) Append-only checkpoint to PostgreSQL.
//
// Lexicographical version coordinate `(entity_version, live_rev)`:
//   - `entity_version == 0`: unpersisted brand-new block living in DO memory
//   - `entity_version >= 1`: PostgreSQL checkpointed revision
//   - `live_rev == 0`: persisted checkpoint state
//   - `live_rev >= 1`: live streaming delta or rollback within `entity_version`
//
// Merge action codes (`block_stream_merge_action`):
//   0 = ignore_stale     (incoming <= local; idempotent, never regresses)
//   1 = apply_full       (replace with authoritative full body)
//   2 = apply_delta      (contiguous same-entityVersion incremental append)
//   3 = gap_need_full    (non-contiguous delta; wait for full frame/checkpoint)
//
// Single-writer DO op codes (`op_kind` in `block_stream_do_op_plan`):
//   0 = open, 1 = delta, 2 = close, 3 = abort
// Single-writer DO plan codes:
//   0 = reject_conflict      (another writer owns the active stream)
//   1 = reject_not_open      (delta/close/abort without active stream)
//   2 = ignore_duplicate_seq (idempotent replay of `incoming_seq <= last_seq`)
//   3 = apply                (valid monotone transition)

///|
/// Strict lexicographical total order on `(entity_version, live_rev)`:
///   -1 if `a < b`, 0 if `a == b`, +1 if `a > b`.
///
/// Proved invariants (Z3):
///   - Reflexive (`a == b => 0`), bounded in `[-1, 1]`;
///   - Commit dominance: ANY persisted checkpoint `(V + 1, 0)` strictly
///     dominates EVERY streaming frame `(V, k)` for all `k >= 0`, eliminating
///     late-frame resurrection without `streamSegmentId` or TTL fences.
#export_name("block_stream_version_cmp")
pub fn block_stream_version_cmp(
  a_entity : Int64,
  a_live : Int64,
  b_entity : Int64,
  b_live : Int64,
) -> Int where {
  proof_require: a_entity >= 0L && a_live >= 0L && b_entity >= 0L && b_live >= 0L,
  proof_ensure: res => res >= -1 && res <= 1,
  proof_ensure: res => !(a_entity > b_entity) || res == 1,
  proof_ensure: res => !(a_entity < b_entity) || res == -1,
  proof_ensure: res => !(a_entity == b_entity && a_live > b_live) || res == 1,
  proof_ensure: res => !(a_entity == b_entity && a_live < b_live) || res == -1,
  proof_ensure: res => !(a_entity == b_entity && a_live == b_live) || res == 0,
} {
  if a_entity > b_entity {
    1
  } else if a_entity < b_entity {
    -1
  } else if a_live > b_live {
    1
  } else if a_live < b_live {
    -1
  } else {
    0
  }
}

///|
/// Monotonic join-semilattice merge action when a `channel_block_state`,
/// `channel_message_received`, or `channel_message_updated` frame arrives.
/// `version_cmp` is `block_stream_version_cmp(incoming, local)` in `[-1, 1]`.
///
/// Proved invariants (Z3):
///   1. Idempotency & non-regression: whenever `has_local && version_cmp <= 0`,
///      result is ALWAYS `0` (`ignore_stale`).
///   2. Commit & rollback dominance: any full-body frame strictly newer than
///      local (`!incoming_is_delta && (!has_local || version_cmp == 1)`) ALWAYS
///      yields `1` (`apply_full`).
///   3. Contiguous delta safety: `2` (`apply_delta`) is emitted ONLY when
///      `has_local && version_cmp == 1 && incoming_is_delta && same_entity && base_matches_local`.
///   4. Gap fail-closed: a non-contiguous delta NEVER corrupts the body (`3`).
#export_name("block_stream_merge_action")
pub fn block_stream_merge_action(
  has_local : Bool,
  version_cmp : Int,
  same_entity : Bool,
  incoming_is_delta : Bool,
  base_matches_local : Bool,
) -> Int where {
  proof_require: version_cmp >= -1 && version_cmp <= 1,
  proof_ensure: res => res >= 0 && res <= 3,
  proof_ensure: res => !(has_local && version_cmp <= 0) || res == 0,
  proof_ensure: res => !(!has_local && !incoming_is_delta) || res == 1,
  proof_ensure: res => !(!has_local && incoming_is_delta) || res == 3,
  proof_ensure: res => !(has_local && version_cmp == 1 && !incoming_is_delta) || res == 1,
  proof_ensure: res => !(res == 2) || (has_local && version_cmp == 1 && incoming_is_delta && same_entity && base_matches_local),
} {
  if has_local {
    if version_cmp <= 0 {
      0
    } else if !incoming_is_delta {
      1
    } else if same_entity && base_matches_local {
      2
    } else {
      3
    }
  } else if incoming_is_delta {
    3
  } else {
    1
  }
}

///|
/// Advances the single-writer DO's in-memory `live_rev` strictly monotonically.
#export_name("block_stream_next_live_rev")
pub fn block_stream_next_live_rev(current_live_rev : Int64) -> Int64 where {
  proof_require: current_live_rev >= 0L && current_live_rev < 9007199254740990L,
  proof_ensure: res => res == current_live_rev + 1L && res > current_live_rev,
} {
  current_live_rev + 1L
}

///|
/// Computes the next committed `entity_version` after a DO checkpoint persists
/// to PostgreSQL. Proves strict advance (`res > current_entity`) so the
/// persisted coordinate `(res, 0)` strictly dominates every prior `(current_entity, k)`.
#export_name("block_stream_commit_version")
pub fn block_stream_commit_version(
  current_entity : Int64,
  committed_entity : Int64,
) -> Int64 where {
  proof_require: current_entity >= 0L && current_entity < 9007199254740990L,
  proof_require: committed_entity >= 0L && committed_entity <= 9007199254740990L,
  proof_ensure: res => res > current_entity && res >= committed_entity,
} {
  if committed_entity > current_entity {
    committed_entity
  } else {
    current_entity + 1L
  }
}

///|
/// Single-writer DO admission and idempotency plan for Agent stream operations
/// (`0 = open`, `1 = delta`, `2 = close`, `3 = abort`).
///
/// Proved invariants (Z3):
///   1. Exclusive writer: an active stream owned by another Agent ALWAYS
///      rejects (`0 = reject_conflict`), preventing interleaved corruption.
///   2. Fail-closed lifecycle: `delta`, `close`, and `abort` with no active
///      stream ALWAYS reject (`1 = reject_not_open`).
///   3. Idempotent delta replay: a `delta` with `!seq_is_newer` (`incoming_seq <= last_seq`)
///      ALWAYS returns `2` (`ignore_duplicate_seq`).
///   4. Monotone progress: a fresh `delta`, `open`, `close`, or `abort` by the
///      owning writer returns `3` (`apply`).
#export_name("block_stream_do_op_plan")
pub fn block_stream_do_op_plan(
  has_active_stream : Bool,
  same_owner : Bool,
  op_kind : Int,
  seq_is_newer : Bool,
) -> Int where {
  proof_require: op_kind >= 0 && op_kind <= 3,
  proof_ensure: res => res >= 0 && res <= 3,
  proof_ensure: res => !(has_active_stream && !same_owner) || res == 0,
  proof_ensure: res => !(op_kind == 0 && !has_active_stream) || res == 3,
  proof_ensure: res => !(op_kind == 0 && same_owner) || res == 3,
  proof_ensure: res => !(op_kind != 0 && !has_active_stream) || res == 1,
  proof_ensure: res => !(op_kind == 1 && has_active_stream && same_owner && !seq_is_newer) || res == 2,
  proof_ensure: res => !(op_kind == 1 && has_active_stream && same_owner && seq_is_newer) || res == 3,
  proof_ensure: res => !(op_kind == 2 && has_active_stream && same_owner) || res == 3,
  proof_ensure: res => !(op_kind == 3 && has_active_stream && same_owner) || res == 3,
} {
  if has_active_stream && !same_owner {
    0
  } else if op_kind == 0 {
    3
  } else if !has_active_stream {
    1
  } else if op_kind == 1 {
    if !seq_is_newer {
      2
    } else {
      3
    }
  } else {
    3
  }
}
