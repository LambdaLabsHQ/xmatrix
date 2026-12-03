///|
/// Verified connection-scoped tail contiguity algebra.
///
/// Replaces object-identity mutation with a monotonic Int64 epoch counter:
///   - Every socket drop strictly increments `current_epoch`.
///   - A read started via `begin_read_mark(live, epoch)` captures `epoch` iff live, else `-1`.
///   - `claim_contiguity_epoch(mark, current)` succeeds iff `mark >= 0 && mark == current`.
///   - `is_tail_contiguous(live, claimed, current)` holds iff `live && claimed >= 0 && claimed == current`.

///|
#export_name("tail_next_drop_epoch")
pub fn tail_next_drop_epoch(epoch : Int64) -> Int64 where {
  proof_require: epoch >= 0L,
  proof_ensure: res => res > epoch && res >= 1L,
} {
  epoch + 1L
}

///|
#export_name("tail_begin_read_mark")
pub fn tail_begin_read_mark(live : Bool, current_epoch : Int64) -> Int64 where {
  proof_require: current_epoch >= 0L,
  proof_ensure: res => if live { res == current_epoch } else { res == -1L },
} {
  if live {
    current_epoch
  } else {
    -1L
  }
}

///|
/// Returns the epoch to store for the channel (`>= 0`) or `-1` to clear any claim.
#export_name("tail_claim_epoch")
pub fn tail_claim_epoch(mark_epoch : Int64, current_epoch : Int64) -> Int64 where {
  proof_require: current_epoch >= 0L,
  proof_ensure: res => if mark_epoch >= 0L && mark_epoch == current_epoch {
    res == current_epoch
  } else {
    res == -1L
  },
} {
  if mark_epoch >= 0L && mark_epoch == current_epoch {
    current_epoch
  } else {
    -1L
  }
}

///|
#export_name("tail_is_contiguous")
pub fn tail_is_contiguous(
  live : Bool,
  claimed_epoch : Int64,
  current_epoch : Int64,
) -> Bool where {
  proof_require: current_epoch >= 0L,
  // Law 1: Offline is never contiguous.
  proof_ensure: res => if !live { !res } else { true },
  // Law 2: Any drop strictly advances epoch, invalidating every prior claim.
  proof_ensure: res => if claimed_epoch < current_epoch { !res } else { true },
  // Law 3: Unrecorded / cleared channels (`-1`) are never contiguous.
  proof_ensure: res => if claimed_epoch < 0L { !res } else { true },
  // Law 4: Exact characterization.
  proof_ensure: res => res ==
    (live && claimed_epoch >= 0L && claimed_epoch == current_epoch),
} {
  live && claimed_epoch >= 0L && claimed_epoch == current_epoch
}
