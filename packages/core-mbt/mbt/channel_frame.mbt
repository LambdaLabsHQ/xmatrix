///|
/// Fold the evidence for visible rows only. A checked empty edit list is
/// covered. A missing answer is not. A covered answer must match the exact
/// snapshot that requested it, including when the answer is newer.
/// 0 = ready, 1 = incomplete, 2 = incompatible. -1L means no revision
/// supplied by the protocol. Values below -1L denote malformed input.
#export_name("channel_frame_dependency_step")
pub fn channel_frame_dependency_step(
  previous : Int,
  covered : Bool,
  required : Int64,
  received : Int64,
) -> Int where {
  proof_require: previous >= 0 && previous <= 2,
  proof_ensure: res => res >= previous && res <= 2,
  proof_ensure: res => if previous == 2 {
    res == 2
  } else if !covered {
    res == 1
  } else if required < -1L || received < -1L {
    res == 2
  } else if required == -1L || received == required {
    res == previous
  } else {
    res == 2
  },
} {
  if previous == 2 {
    2
  } else if !covered {
    1
  } else if required < -1L || received < -1L {
    2
  } else if required >= 0L && received != required {
    2
  } else {
    previous
  }
}

///|
/// An opening owns one publication. After publication normal live updates
/// take over. A completion for another visit cannot initiate a new read.
/// The history head and content revision are independent lower bounds:
/// appending advances the former, editing can advance only the latter.
/// 0 = wait, 1 = refresh stale data, 2 = publish, 3 = keep the published frame.
#export_name("decide_channel_frame")
pub fn decide_channel_frame(
  required_head : Int64,
  required_revision : Int64,
  has_history : Bool,
  head : Int64,
  revision : Int64,
  dependencies : Int,
  same_opening : Bool,
  viewport_ready : Bool,
  layout_pending : Bool,
  already_revealed : Bool,
) -> Int where {
  proof_require: dependencies >= 0 && dependencies <= 2,
  proof_ensure: res => res >= 0 && res <= 3,
  proof_ensure: res => (res == 3) == already_revealed,
  proof_ensure: res => if already_revealed || !same_opening || !has_history {
    res != 1
  } else {
    (res == 1) ==
    (required_head < -1L ||
    required_revision < -1L ||
    head < required_head ||
    revision < required_revision ||
    dependencies == 2)
  },
  proof_ensure: res => (res == 2) ==
    (!already_revealed &&
    same_opening &&
    has_history &&
    required_head >= -1L &&
    required_revision >= -1L &&
    head >= required_head &&
    revision >= required_revision &&
    dependencies == 0 &&
    viewport_ready &&
    !layout_pending),
} {
  if already_revealed {
    3
  } else if !same_opening || !has_history {
    0
  } else if required_head < -1L ||
    required_revision < -1L ||
    head < required_head ||
    revision < required_revision ||
    dependencies == 2 {
    1
  } else if dependencies == 1 || !viewport_ready || layout_pending {
    0
  } else {
    2
  }
}

///|
pub(all) struct PinnedOpeningVersion {
  head : Int64
  revision : Int64
}

///|
/// Pins the required lower-bound `(head, revision)` watermark for an opening
/// visit so active Agent / GitHub streaming (`R -> R+1 -> R+2...`) cannot turn
/// the pre-reveal frame gate into a moving-target livelock (#188).
/// `-1L` denotes an unknown / provisional watermark; once a concrete (`>= 0L`)
/// bound is recorded for the current visit, later live increments during the
/// same opening leave the pre-reveal target invariant until publication, after
/// which live incremental updates stream directly on screen.
#export_name("pin_opening_required_version")
pub fn pin_opening_required_version(
  same_visit : Bool,
  already_revealed : Bool,
  pinned_head : Int64,
  pinned_revision : Int64,
  live_head : Int64,
  live_revision : Int64,
) -> PinnedOpeningVersion where {
  proof_require: pinned_head >= -1L &&
    pinned_revision >= -1L &&
    live_head >= -1L &&
    live_revision >= -1L,
  proof_ensure: res => res.head >= -1L && res.revision >= -1L,
  proof_ensure: res => if !same_visit {
    res.head == live_head && res.revision == live_revision
  } else if already_revealed {
    res.head == pinned_head && res.revision == pinned_revision
  } else {
    res.head == (if pinned_head >= 0L { pinned_head } else { live_head }) &&
    res.revision ==
    (if pinned_revision >= 0L { pinned_revision } else { live_revision })
  },
  proof_ensure: res => if same_visit &&
    pinned_head >= 0L &&
    pinned_revision >= 0L {
    res.head == pinned_head && res.revision == pinned_revision
  } else {
    true
  },
} {
  if !same_visit {
    { head: live_head, revision: live_revision }
  } else if already_revealed {
    { head: pinned_head, revision: pinned_revision }
  } else {
    let next_head = if pinned_head >= 0L { pinned_head } else { live_head }
    let next_rev = if pinned_revision >= 0L {
      pinned_revision
    } else {
      live_revision
    }
    { head: next_head, revision: next_rev }
  }
}
